// 规矩清尾（chore/s2-gov2）黑盒验收：卡头、CLAUDE.md 的文本一致性。
// 出题方 haiku-orca-test-gov2，依据卷十二:108（门禁是拦不是报，判据不放宽）与卷十二:163（提交关口 pre_commit）。
// 只读文件文本断言；不新装依赖；不抄当前行号与条数（上限取规矩本身的数字）。
// SLIM-1B-A 删去验卡档案自检命令（check-push-archive）的三条，理由见 docs/卡档案/chore-slim-1b-a/出题.md 说明第 3 条；其余保留。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { ROOT } from '../../accept/temp-root.mjs';

const CLAUDE = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8');
const lines = (text) => text.split(/\r?\n/);

// SLIM-1B-C：卡头已并入 CLAUDE.md，原 50 行上限改为 CLAUDE.md ≤60（SLIM-1B-C 卡文「必须保留的底线」与 出题.md 说明）。
test('规矩正文不超过 60 行（卡头已并入 CLAUDE.md，SLIM-1B-C；卷十二:163 提交关口）', () => {
  assert.ok(lines(CLAUDE.replace(/\n$/, '')).length <= 60, 'CLAUDE.md 行数超过 60');
});

test('CLAUDE.md 不超过 80 行（CLAUDE.md 标题写明 <=80 行）', () => {
  assert.ok(lines(CLAUDE.replace(/\n$/, '')).length <= 80, 'CLAUDE.md 行数超过 80');
});

test('CLAUDE.md 写了登记分片目录 state-owners.d/ 与 entry-registry.d/（卷十二:108；卡头已并入 CLAUDE.md，SLIM-1B-C）', () => {
  assert.ok(CLAUDE.includes('state-owners.d/'), 'CLAUDE.md 缺 state-owners.d/');
  assert.ok(CLAUDE.includes('entry-registry.d/'), 'CLAUDE.md 缺 entry-registry.d/');
});

test('CLAUDE.md 删文件闸门与 K1126-WTDEL 一致：提到已合卡工作树目录可删并引裁定号（卷十二:108）', () => {
  // B1 工作流换代（亮圳 2026-11-30 08:10 批准方案甲）：闸门与例外分成两处写，按新结构分别核。
  assert.match(CLAUDE, /只有亮圳本人可批[\s\S]*删除仓库历史文件/, 'CLAUDE.md 没有「删除仓库历史文件只有亮圳本人可批」的闸门');
  const row = lines(CLAUDE).filter((l) => l.includes('K1126-WTDEL')).join('\n');
  assert.ok(row, '例外条没引 K1126-WTDEL');
  assert.ok(/只删目录，不删分支/.test(row), '例外条没写只删目录、不删分支');
  assert.ok(/工作树/.test(row), '删文件闸门条没提工作树目录');
  assert.ok(/合入|已合/.test(row), '删文件闸门条没写已合卡这一前提');
  assert.ok(/亮圳/.test(row), '删文件闸门条丢了其他删除须亮圳同意');
});
