// S2-R1a 黑盒验收第 4 条：开局 → 推进 → 存槽读档 replay_apply，saveDigest 逐字节一致，「此刻」两项不变。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-r1a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-r1a/出题.md。流程与 S2-T1 复演口径相同（卷二:550、草案 §5 第 4 条）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';
import { freshZeroWorld, zeroLoader } from '../../support/zero-metabolism.mjs';

after(S.cleanup);

test('4. 开局 → 推进到夏至附近 → 存槽 0 → 读档复演：saveDigest 逐字节相同；复演后 now.daylightMinutes、now.loadRatio、now.speedFactor 与复演前相同', async () => {
  const { world, saveRoot } = await freshZeroWorld();
  const { loadSlot, replay_apply } = await zeroLoader();
  const { avatar } = await S.startIn(world, 0);
  await S.advanceTo(world, S.dayStartOfPhase(S.SOLSTICE_PHASE.summer, world.state.clock.minute));
  const before = S.readNow(world, avatar);
  assert.equal(Number.isInteger(before.daylightMinutes), true, `前提：复演前 now.daylightMinutes 应为整数，实得 ${before.daylightMinutes}（否则复演比较无意义）`);
  assert.equal(typeof before.loadRatio, 'number', `前提：复演前 now.loadRatio 应为数，实得 ${before.loadRatio}`);
  assert.equal(typeof before.speedFactor, 'number', `前提：复演前 now.speedFactor 应为数，实得 ${before.speedFactor}`);
  const saved = world.save(0);
  const back = replay_apply(loadSlot({ slot: 0 }, { saveRoot }));
  assert.equal(back.saveDigest, saved.saveDigest, '复演后 saveDigest 应与存前相同（逐字节）');
  const after = S.readNow(back, avatar);
  assert.deepEqual(after, before, '复演后「此刻」的日照与负重比应与复演前相同');
});
