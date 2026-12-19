// S2-G4b1 存读档复演黑盒验收：落到区域地点后存槽读档，saveDigest 逐字节一致、落点逐位相同（卷二:550；卷二十七 R27-4.13 :570 区格基底不进存档）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4b1。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-g4b1/出题.md。
// 流程：开局 → move 到村 → 推进 60 分钟 → 存槽 → replay_apply 读档复演。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

test('7a. 落到村后存读档复演：saveDigest 逐字节一致，复演后整份 state 与化身落点逐位相同（卷二:550）', async () => {
  const { world, saveRoot } = await S.bootAt(S.ROOT);
  const { avatar, village } = await S.startInVillage(world);
  const landed = await S.landAndRead(world, avatar, village);
  const adv = await world.advance(60);
  assert.equal(S.isOkResult(adv), true, `推进 60 分钟应成功：${JSON.stringify(adv)}`);
  const manifest = world.save(0);
  assert.equal(typeof manifest.saveDigest, 'string', '存档清单应带 saveDigest');
  const mod = await S.modOf(S.ROOT);
  const back = mod.replay_apply(await mod.loadSlot({ slot: 0 }, { saveRoot }));
  assert.equal(back.saveDigest, manifest.saveDigest, '复演后的 saveDigest 应与存前逐字节相同');
  assert.equal(S.canon(back.state), S.canon(world.state), '复演后整份 state 应逐位相同（键序不计）');
  assert.equal(S.canon(back.state.created[avatar].props.pos), S.canon(S.posOf(world, avatar)), '复演后化身落点应与存前逐位相同');
  assert.ok(landed.pos, '落地时应有落点');
});
