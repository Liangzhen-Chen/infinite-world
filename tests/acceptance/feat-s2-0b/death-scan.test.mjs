// S2-0b（死亡与玩家入口）黑盒验收，本文件覆盖卡文第 12 条（扫描式）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-s20b。
// 依据：卷二:552（终止协议由规则层提案调用）、卷二:585（terminated 写者）、卷四:874（以个体为对象的 terminate 只由 death.mjs 调）、卷四:879–:880（die 写终端状态实例）、卷二:540（terminated 谓词只在 action-capacity.mjs）。
// 扫描范围：server-plugin 下全部 .mjs 的代码行（去掉注释行）。不认具体 id 以外的文件名约定之外的东西；物种 id 从 world/ontology/dimensions/species.json 读。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';
import { writeUnderTempRoot } from '../../accept/temp-root.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SRC = join(ROOT, 'server-plugin');
const DIM_DIR = join(ROOT, 'world/ontology/dimensions');

function walk(/** @type {string} */ dir) {
  const out = [];
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith('.mjs')) out.push(p);
  }
  return out.sort();
}

// 每个文件的代码行（去掉以 // 或 * 或 /* 开头的注释行，并去掉行尾 // 之后的注释）。可对任一 server-plugin 根（如隔离副本）取。
const filesOf = (/** @type {string} */ src) => walk(src).map((p) => ({
  rel: relative(src, p).split(sep).join('/'),
  lines: readFileSync(p, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^(\/\/|\*|\/\*)/.test(l))
    .map((l) => l.replace(/\/\/.*$/, '')),
}));
const FILES = filesOf(SRC);

/**
 * 终止类状态的写调用点（按状态类别判，卷二十一 / 卷四 §4.8：终止类实例只经 die 写入）：
 * 调用 addStatus（定义处 status.mjs 除外）且代码里引用终止类状态的规则键 terminalStatus 的文件。
 * 这一类写入只许出现在死亡流程（rules/body/death.mjs）；需要类等其他状态的 addStatus 调用不计入。
 */
function terminalWriters(/** @type {{rel: string, lines: string[]}[]} */ files) {
  return files
    .filter((f) => f.rel !== 'rules/status/status.mjs')
    .filter((f) => f.lines.some((l) => /\baddStatus\s*\(/.test(l)) && f.lines.some((l) => /terminalStatus/.test(l)))
    .map((f) => f.rel);
}

/** 含某正则代码行的文件（相对 server-plugin，/ 分隔），按名排序。 */
function filesWith(/** @type {RegExp} */ re, /** @type {(rel: string) => boolean} */ skip = () => false) {
  return FILES.filter((f) => !skip(f.rel) && f.lines.some((l) => re.test(l))).map((f) => f.rel);
}

test('12a. 写终止类状态实例（addStatus 写 rules.death.terminalStatus 所指行）的调用点只在死亡流程 rules/body/death.mjs 的 die', () => {
  const hits = terminalWriters(FILES);
  assert.deepEqual(hits, ['rules/body/death.mjs']);
});

test('12f. 反例（隔离副本）：在死亡流程外的文件里写终止类状态，12a 的扫描必须红', () => withIsolatedRepo(async (copy) => {
  // 副本里在需要类的写入文件（rules/status/need.mjs）末尾追加一处对终止类状态行的 addStatus 写入。
  const target = join(copy, 'server-plugin/rules/status/need.mjs');
  const injected = [
    '',
    '// 反例注入（隔离副本）：死亡流程外写终止类状态。',
    "import { ruleValue as __rv } from '../load/registry.mjs';",
    "const __terminal = __rv(engine.docData, 'death', 'terminalStatus');",
    'addStatus(engine, state, subjectId, __terminal, __terminal, tx);',
    '',
  ].join('\n');
  writeUnderTempRoot(dirname(copy), `repo/server-plugin/rules/status/${basename(target)}`, readFileSync(target, 'utf8') + injected);
  const hits = terminalWriters(filesOf(join(copy, 'server-plugin')));
  assert.ok(hits.some((f) => f !== 'rules/body/death.mjs'), `扫描应判出死亡流程外的终止类写入，实得 ${JSON.stringify(hits)}`);
}));

test('12b. 以个体为对象调 terminate 的只有 rules/body/death.mjs', () => {
  const hits = filesWith(/\bterminate\s*\(/, (rel) => rel === 'rules/lifecycle/terminate.mjs');
  assert.deepEqual(hits, ['rules/body/death.mjs']);
});

test('12c. state.terminated 的写者只有 rules/lifecycle/terminate.mjs（写路径经 writePath/txSet 落在 P.terminated）', () => {
  const hits = FILES.filter((f) => f.lines.some((l) => /(writePath|txSet)\s*\(.*P\.terminated\s*\(/.test(l) || /writePath\s*\(\s*state\s*,\s*markPath/.test(l))).map((f) => f.rel);
  assert.deepEqual(hits, ['rules/lifecycle/terminate.mjs']);
});

test('12d. 读 terminal 字段的只有 rules/body/action-capacity.mjs', () => {
  const hits = filesWith(/\bterminal\b/, (rel) => rel === 'rules/body/action-capacity.mjs');
  assert.deepEqual(hits, []);
});

test('12e. 规则层代码里不出现物种 id 的字面比较（id 从 species 表读，不写死）', async () => {
  const { readFileSync: rf } = await import('node:fs');
  const species = JSON.parse(rf(join(DIM_DIR, 'species.json'), 'utf8'));
  const ids = Object.keys(species.rows);
  assert.ok(ids.length > 0, '物种表应有行');
  const rulesFiles = FILES.filter((f) => f.rel.startsWith('rules/'));
  for (const id of ids) {
    const re = new RegExp(`['"\`]${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"\`]`);
    const hits = rulesFiles.filter((f) => f.lines.some((l) => re.test(l))).map((f) => f.rel);
    assert.deepEqual(hits, [], `规则层不得出现物种 id ${id} 的字面量`);
  }
});
