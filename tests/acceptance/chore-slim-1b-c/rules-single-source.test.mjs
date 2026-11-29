// SLIM-1B-C 黑盒验收 ① 规矩只一份：CLAUDE.md ≤60 行；docs/派活卡头规矩.md 已删；AGENTS.md ≤3 行且指向 CLAUDE.md。
// ③ 作废机制不再出现：CLAUDE.md 与 tools/accept/card-rules.md 不含已删机制的名字。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-c。依据：卷十二:108（见 出题.md）。
// 只读仓库文件判定，不跑子进程，不依赖写码实现的细节。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

// 行数按 wc -l 的口径计：末尾换行不多算一行。
function countLines(text) {
  const lines = text.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines.length;
}

function read(rel) {
  return readFileSync(ROOT + rel, 'utf8');
}

// 已作废的机制名（卷十二:108 与 SLIM-1B-C 卡文「作废机制」）。出现即视为旧机制仍在。
const RETIRED = ['check-push-archive', 'pre-push.mjs', 'card-archive.mjs', 'commit-msg', '四层门禁', '每块先做门禁'];

test('CLAUDE.md 行数 ≤60', () => {
  const lines = countLines(read('CLAUDE.md'));
  assert.ok(lines <= 60, `CLAUDE.md 有 ${lines} 行，超过 60`);
});

test('docs/派活卡头规矩.md 已删除，规矩不再有第二份来源', () => {
  assert.equal(existsSync(ROOT + 'docs/派活卡头规矩.md'), false, 'docs/派活卡头规矩.md 仍存在');
});

test('AGENTS.md 不超过 3 行，且指向 CLAUDE.md', () => {
  const text = read('AGENTS.md');
  const lines = countLines(text);
  assert.ok(lines <= 3, `AGENTS.md 有 ${lines} 行，超过 3`);
  assert.match(text, /CLAUDE\.md/, 'AGENTS.md 未指向 CLAUDE.md');
});

test('CLAUDE.md 不含已作废机制的名字（check-push-archive、pre-push.mjs、card-archive.mjs、commit-msg、四层门禁、每块先做门禁）', () => {
  const text = read('CLAUDE.md');
  const hit = RETIRED.filter((name) => text.includes(name));
  assert.deepEqual(hit, [], `CLAUDE.md 仍含作废机制：${hit.join('、')}`);
});

test('tools/accept/card-rules.md 不含已作废机制的名字', () => {
  const text = read('tools/accept/card-rules.md');
  const hit = RETIRED.filter((name) => text.includes(name));
  assert.deepEqual(hit, [], `card-rules.md 仍含作废机制：${hit.join('、')}`);
});
