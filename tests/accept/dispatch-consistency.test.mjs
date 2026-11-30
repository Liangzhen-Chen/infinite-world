// CLAUDE.md 篇幅与叠层自检。B1 工作流换代（亮圳 2026-11-30 08:10 批准方案甲）：tools/dispatch/ 已删，派卡模型与预算的 3 条一致性用例随之删除。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CLAUDE = readFileSync(fileURLToPath(new URL('../../CLAUDE.md', import.meta.url)), 'utf8');
const CLAUDE_LINES = (() => {
  const lines = CLAUDE.replace(/\r\n/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
})();

test('CLAUDE.md 不超过 60 行（规矩 <=60 行）', () => {
  assert.ok(CLAUDE_LINES.length <= 60, `CLAUDE.md 有 ${CLAUDE_LINES.length} 行`);
});

test('CLAUDE.md 不含叠层过时标记', () => {
  for (const word of ['已过期', '取代下条']) assert.ok(!CLAUDE.includes(word), `CLAUDE.md 不该含「${word}」`);
});
