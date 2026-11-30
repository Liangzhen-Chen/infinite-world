// 卡 chore/cloud-test（全量测试上云工作流）黑盒验收。出题方 haiku-orca-test-cloud，依据卷十二:163（提交关口 pre_commit）、卷十二:108（门禁是拦，不是报）。
// B1 工作流换代（亮圳 2026-11-30 08:10 批准方案甲）：cloud-test.yml 已删，它的用例与 CLAUDE.md「运行位置」旧行用例随之删除。
// 保留三件事：①计时名单有效且 ci.yml 读它；②ci.yml 合入闸门没放宽；③CLAUDE.md 篇幅上限。
// 仓库没有 YAML 解析库：按行与缩进解析，不新装依赖。ci.yml 的「原版」钉在提交 4d56bfab4，不读会移动的 origin/master。
// 只测文件文本，不跑工作流；合入后这些断言长期成立。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PINNED = '4d56bfab4';
const CI = join(ROOT, '.github/workflows/ci.yml');
const CLAUDE = join(ROOT, 'CLAUDE.md');

const norm = (s) => s.replace(/\r\n/g, '\n');
const indentOf = (l) => l.length - l.trimStart().length;
const isNoise = (l) => l.trim() === '' || l.trimStart().startsWith('#');
const pinnedCi = norm(execFileSync('git', ['show', `${PINNED}:.github/workflows/ci.yml`], { cwd: ROOT, encoding: 'utf8' }));

// 文件不存在时测试直接红，不在模块加载时就崩。
function readOrFail(path) {
  assert.ok(existsSync(path), `缺文件：${path.slice(ROOT.length + 1)}`);
  return norm(readFileSync(path, 'utf8'));
}

// 顶层键的子行（不含键行本身）；没有该键返回 null。
function topBlock(text, key) {
  const lines = norm(text).split('\n');
  const start = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (start < 0) return null;
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (isNoise(l)) continue;
    if (indentOf(l) === 0) break;
    out.push(l);
  }
  return out;
}

// 缩进为 indent 的键 -> { head: 键后同行的值, lines: 更深缩进的子行 }。
function childBlocks(lines, indent) {
  const out = new Map();
  let cur = null;
  for (const l of lines) {
    if (isNoise(l)) continue;
    const ind = indentOf(l);
    if (ind === indent) {
      const m = /^\s*([A-Za-z_'"][\w'"-]*):(.*)$/.exec(l);
      if (m) {
        cur = m[1].replace(/['"]/g, '');
        out.set(cur, { head: m[2].trim(), lines: [] });
        continue;
      }
    }
    if (cur !== null && ind > indent) out.get(cur).lines.push(l);
  }
  return out;
}

// 去注释、空行、行尾空白后的代码行（比对与禁词扫描用）。
const codeLines = (text) => norm(text).split('\n').map((l) => l.trimEnd()).filter((l) => !isNoise(l));

// ---------- ① 计时名单 ----------

test('计时名单 tests/timing-tests.txt 存在，且每个非注释路径都是仓库内真实文件；ci.yml 读它', () => {
  const list = readOrFail(join(ROOT, 'tests/timing-tests.txt'));
  const paths = list.split('\n').map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));
  assert.ok(paths.length > 0, '计时名单没有任何路径');
  const missing = paths.filter((p) => !existsSync(join(ROOT, p)));
  assert.deepEqual(missing, [], `计时名单里有不存在的路径：${missing.join('、')}`);
  assert.ok(readOrFail(CI).includes('tests/timing-tests.txt'), 'ci.yml 未读计时名单');
});

// ---------- ② ci.yml 合入闸门一点没放宽 ----------

test('ci.yml 的触发器只有 push、pull_request、schedule 三个（schedule 只给全量 job 用，SLIM-1B-A 改）', () => {
  const text = readOrFail(CI);
  const on = topBlock(text, 'on');
  assert.ok(on, 'ci.yml 缺 on:');
  assert.deepEqual([...childBlocks(on, 2).keys()].sort(), ['pull_request', 'push', 'schedule']);
});

test('ci.yml 的 push 只在 master 触发（裁砍双跑，李白 11-29 01:15）：branches 恰为 [master]，不再有 branches-ignore', () => {
  const text = readOrFail(CI);
  const push = childBlocks(topBlock(text, 'on'), 2).get('push');
  assert.ok(push, 'ci.yml 缺 push');
  const kids = childBlocks(push.lines, 4);
  assert.deepEqual([...kids.keys()], ['branches'], 'push 下只许有 branches');
  const br = kids.get('branches');
  const vals = [br.head, ...br.lines].join(' ')
    .replace(/[[\]]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^-$/, '').replace(/^['"]|['"],?$/g, '').replace(/,$/, ''))
    .filter(Boolean);
  assert.deepEqual(vals, ['master']);
});

test('ci.yml 的 pull_request 触发与原版逐字相同（键行与子项）', () => {
  const text = readOrFail(CI);
  assert.ok(codeLines(text).includes('  pull_request:'), 'pull_request 键行须与原版相同');
  const now = childBlocks(topBlock(text, 'on'), 2).get('pull_request');
  const old = childBlocks(topBlock(pinnedCi, 'on'), 2).get('pull_request');
  assert.ok(now && old, '缺 pull_request');
  assert.deepEqual(codeLines(now.lines.join('\n')), codeLines(old.lines.join('\n')));
});

// ---------- ③ CLAUDE.md ----------

test('CLAUDE.md 全文不超过 80 行', () => {
  const lines = readOrFail(CLAUDE).replace(/\n$/, '').split('\n');
  assert.ok(lines.length <= 80, `CLAUDE.md 共 ${lines.length} 行`);
});
