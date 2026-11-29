// SLIM-1B-C 黑盒验收 ④ 拼卡头仍可用：tools/dispatch/compose-card.mjs 的拼卡头函数（按导出名 composeCard 找）
// 对一段卡文拼出的卡头取自 CLAUDE.md 当前内容；派卡脚本不再读已删的 docs/派活卡头规矩.md。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-c。依据：卷十二:108（见 出题.md）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { composeCard } from '../../../tools/dispatch/compose-card.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const claude = readFileSync(ROOT + 'CLAUDE.md', 'utf8');
const header = claude.replace(/\n+$/, '');

const CARD = '# 卡：测试卡\n\n## 目标\n只为验证拼接。\n\n## 验收\nnode --test x.test.mjs';

test('composeCard 是导出函数', () => {
  assert.equal(typeof composeCard, 'function');
});

test('拼出的卡头以 CLAUDE.md 当前内容开头，卡文原样跟在后面', () => {
  const out = composeCard(claude, CARD);
  assert.ok(out.startsWith(header), '拼出的卡头不是 CLAUDE.md 当前内容');
  assert.ok(out.includes(CARD), '卡文未原样出现在拼接结果中');
});

test('卡文自带与 CLAUDE.md 逐字相同的卡头时，卡头只出现一次', () => {
  const out = composeCard(claude, `${header}\n\n${CARD}`);
  assert.equal(out.split(header).length - 1, 1, '卡头被重复拼接');
  assert.ok(out.endsWith(CARD), '卡文末尾丢失');
});

test('派卡脚本与拼卡脚本不再读取已删的 docs/派活卡头规矩.md', () => {
  for (const rel of ['tools/dispatch/dispatch.mjs', 'tools/dispatch/compose-card.mjs']) {
    const code = readFileSync(ROOT + rel, 'utf8');
    assert.doesNotMatch(code, /派活卡头规矩\.md/, `${rel} 仍引用 docs/派活卡头规矩.md`);
  }
});
