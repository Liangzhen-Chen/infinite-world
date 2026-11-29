// feat/alive-1b 验收 第 5 条：754 名居民开局后推进 1 天，推进段耗时 ≤ 200 ms（卷二十一:293 整拍；卷二十:505）。
// 出题方：Claude Haiku 5.5（haiku-orca-test-alive-1b）。只计推进段（act_wait 一次往返），不计开局与存档。计时名单：tests/timing-tests.txt（串行跑）。
// 数字 754 与 200 来自本卡卡文（李白/亮圳裁定），不在卷文内；卷文出处见 出题.md。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';
import { bootOpened, waitMinutes, snapshot, personsOf } from './support.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

test('第 5 条：754 名居民开局后推进 1 天，推进段 ≤ 200 ms', async () => {
  const root = testTempRoot('alive1b-perf-');
  ROOTS.push(root);
  const h = await bootOpened(root);
  try {
    const pkg = await snapshot(h.base, 0);
    const n = personsOf(pkg).size;
    assert.equal(n, 754, `开局居民应为 754 人（卷文卡 754 人基准），实为 ${n}`);
    const t0 = performance.now();
    await waitMinutes(h.base, 1440);
    const ms = performance.now() - t0;
    assert.ok(ms <= 200, `754 名居民推进 1 天耗时 ${ms.toFixed(1)} ms，超过 200 ms`);
  } finally {
    await h.close();
  }
});
