// S2-A1 黑盒验收 第 9 条：复演一致。依据 卷二十七:740（复演）、CLAUDE.md §2 确定性边界。出题方：Claude Haiku 5.5，标识 haiku-orca-test-a1。
// 口径与 tests/acceptance/feat-s1-3c/replay-avatar.test.mjs 同形：选来历 → 推进 → 存槽 → 读档 → replay_apply。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { FOCUS, OTHER, freshWorld, chooseFocusOrigin, cleanup, canon, propsOf, isOk, loadSlot, replay_apply, siteOf, materialized, STAGE } from './support.mjs';

after(cleanup);

test('9. 复演一致：选来历 → 推进 60 分钟 → 存槽 → 读档 replay_apply，saveDigest 相同；居民偏离行、阶段记录、边逐位相同；其他郡仍未物化', async () => {
  const { world, saveRoot } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  world.advance(60);
  const manifest = world.save(0);
  assert.equal(typeof manifest.saveDigest, 'string', '存档清单应带 saveDigest');

  const back = replay_apply(loadSlot({ slot: 0 }, { saveRoot }));
  assert.equal(back.saveDigest, manifest.saveDigest, '复演后的 saveDigest 应与存前相同');
  for (const id of FOCUS) {
    assert.equal(canon(propsOf(back, id)), canon(propsOf(world, id)), `${id} 复演后偏离行应逐位相同`);
    assert.equal(canon(back.state.holdings?.[id] ?? null), canon(world.state.holdings?.[id] ?? null), `${id} 复演后边应相同`);
  }
  for (const id of FOCUS) assert.ok(materialized(back, siteOf(id)).includes(STAGE), `${id} 所在站点复演后仍已物化`);
  for (const id of OTHER) assert.equal(back.state.created?.[id], undefined, `其他郡的 ${id} 复演后仍不应物化`);
});

test('9b. 两次同种子开局 + 选来历，居民采样值逐字节相同（与 3c 同口径，用存读档路径再验一次）', async () => {
  const a = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(a.world)).r), true);
  a.world.save(0);
  const again = replay_apply(loadSlot({ slot: 0 }, { saveRoot: a.saveRoot }));
  for (const id of FOCUS) assert.equal(canon(propsOf(again, id)), canon(propsOf(a.world, id)), `${id} 逐字节相同`);
});
