import { fileURLToPath } from 'node:url';

const cleanup = ['close-host', 'remove-root'];
export const saveCases = {
  smoke: {
    name: '零 mock 端到端烟测：宿主路由 6 步闭环（存读档经 menu 路由，replay 验 状态摘要）',
    file: 'tests/e2e/vertical-slice-smoke.test.mjs',
    phases: ['prepare', 'host', 'opening-view', 'initial-save', 'create', 'advance',
      'reject-invalid-time', 'save-export', 'check-player', 'check-residents', 'check-clock',
      'pre-load-change', 'load', 'write-readback', 'resume', 'save-resumed', 'import',
      'load-import', 'reject-tamper', ...cleanup],
  },
  import: {
    name: 'public save import and continued play',
    file: 'tests/diagnostic/public-save-evidence.test.mjs',
    phases: ['prepare', 'host', 'create', 'source-export', 'diverge', 'import', 'load-import',
      'resume', 'save-resumed', 'diverge-again', 'load-resumed', 'resume-again', ...cleanup],
  },
  bytes: {
    name: 'same-slot public save exports match byte for byte',
    file: 'tests/diagnostic/public-save-evidence.test.mjs',
    phases: ['prepare', 'host', 'create', 'source-export', 'diverge', 'replace-target',
      'restore-source', 'rewrite-target', 'compare', ...cleanup],
  },
};

// Only checked-in source locations can leave the reporter. Stack and message stay in memory.
const files = Object.entries({
  smoke: saveCases.smoke.file,
  public: saveCases.import.file,
  wire: 'tests/support/wire-host.mjs',
  temp: 'tests/support/temp-root.mjs',
  bridge: 'engine-rs/bridge.mjs',
  offline: 'engine-rs/offline/save.mjs',
  evidence: 'tests/support/save-evidence.mjs',
}).map(([name, path]) => {
  const url = new URL(`../../${path}`, import.meta.url);
  return { name, locations: [url.href, fileURLToPath(url)] };
});

export function failureDetails(error) {
  let site = 'none:0';
  let difference = 'exception';
  const seen = new Set();
  for (let current = error; current instanceof Error && !seen.has(current); current = current.cause) {
    seen.add(current);
    if (current.code === 'ERR_ASSERTION') {
      const { actual, expected } = current;
      difference = typeof actual === typeof expected ? 'value' : 'type';
      if ((typeof actual === 'string' && typeof expected === 'string') ||
          (Array.isArray(actual) && Array.isArray(expected)) ||
          (Buffer.isBuffer(actual) && Buffer.isBuffer(expected))) {
        if (actual.length !== expected.length) difference = 'length';
      }
    }
    const header = `${String(current)}\n`;
    if (typeof current.stack !== 'string' || !current.stack.startsWith(header)) continue;
    for (const frame of current.stack.slice(header.length).split('\n')) {
      const suffix = /:([1-9]\d{0,4}):[1-9]\d*\)?$/.exec(frame);
      if (!frame.startsWith('    at ') || !suffix) continue;
      const prefix = frame.slice(0, suffix.index);
      const file = files.find(({ locations }) => locations.some(location =>
        prefix === `    at ${location}` || prefix.endsWith(` (${location}`)));
      if (!file) continue;
      site = `${file.name}:${suffix[1]}`;
      break;
    }
  }
  return { site, difference };
}

export function observeSaveCase(id, body) {
  return async t => {
    const enabled = process.env.SAVE_EVIDENCE_CASE === id;
    const { phases } = saveCases[id];
    let active = 0;
    let last = 0;
    const emit = line => process.stdout.write(`SVE ${line}\n`);
    const finish = () => {
      if (!active) return;
      last = active;
      active = 0;
      emit(`ok ${last}`);
    };
    const next = phase => {
      if (!enabled) return;
      finish();
      active = phases.indexOf(phase) + 1;
      if (!active) throw new Error('unknown save evidence phase');
      emit(`begin ${active}`);
    };
    const run = async (phase, fn) => {
      try {
        next(phase);
        await fn();
        finish();
      } catch (error) {
        if (enabled) {
          const { site, difference } = failureDetails(error);
          emit(`error ${active} ${last} ${site} ${difference}`);
        }
        active = 0;
        throw error;
      }
    };
    const evidence = {
      enabled,
      next,
      cleanup: fn => run('close-host', fn),
      difference(sameLength, count) {
        if (enabled) emit(`bytes ${sameLength ? 'same' : 'different'} ${count === 0 ? 'zero' : count === 1 ? 'one' : 'many'}`);
      },
    };
    if (enabled) process.stderr.write('SVE stderr-probe\n');
    await run('prepare', () => body(t, evidence));
  };
}
