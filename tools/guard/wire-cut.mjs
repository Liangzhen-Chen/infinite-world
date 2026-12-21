// 两个副本各自从原始 world 冷启动，必须命中指定步骤和真实错误。
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { ROOT, removeTempRoot, writeUnderTempRoot } from '../../tests/support/temp-root.mjs';
import { copyRepo } from '../../tests/support/wire-host.mjs';

const smoke = 'tests/e2e/vertical-slice-smoke.test.mjs';
const { rows } = JSON.parse(readFileSync(join(ROOT, 'tests/e2e/wire-cuts.json'), 'utf8'));
const causes = new Map([['act-wait-row', 'E-ACT-UNKNOWN'], ['eff-pass-time-output', 'unknown primitive time_cut']]);
assert.deepEqual(rows.map(row => row.id).sort(), [...causes.keys()].sort());
for (const row of rows) {
  const { repo, root } = copyRepo();
  try {
    for (const name of [smoke, 'tests/accept/temp-root.mjs', 'tests/support']) {
      cpSync(join(ROOT, name), join(repo, name), { recursive: true });
    }
    const source = readFileSync(join(repo, row.file), 'utf8');
    assert.equal(source.split(row.find).length, 2, row.id);
    writeUnderTempRoot(root, join('repo', row.file), source.replace(row.find, row.replace));
    const result = spawnSync(process.execPath, ['--test', '--test-reporter=spec', smoke], {
      cwd: repo, encoding: 'utf8', env: { ...process.env, NODE_PATH: join(ROOT, 'node_modules') },
    });
    if (result.error) throw result.error;
    const log = result.stdout + result.stderr;
    assert.equal(result.status, 1, log);
    assert.ok(log.includes(`停在第 ${row.step}/6 步`) && log.includes(causes.get(row.id)), log);
    console.log(row.id, row.step, causes.get(row.id));
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally { removeTempRoot(root); }
}
