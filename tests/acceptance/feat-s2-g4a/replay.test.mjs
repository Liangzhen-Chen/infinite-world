// S2-G4a 存读档复演黑盒验收：复演一致（卷二:550），存档摘要与烘焙产物无关（卷二十七:570 R27-4.13）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-g4a/出题.md。
// 流程：开局落在村里建筑 → 推进 60 分钟 → 存槽 → 读档 replay_apply。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';

after(S.cleanup);

const isOk = (r) => r?.ok === true || r?.result === 'ok';

test('3a. 存读档复演：saveDigest 逐字节一致，复演后整份 state 逐位相同（卷二:550）', async () => {
  const { world, saveRoot } = await S.bootAt(S.ROOT);
  await S.startInVillage(world);
  const adv = await world.advance(60);
  assert.equal(isOk(adv), true, `推进 60 分钟应成功：${JSON.stringify(adv)}`);
  const manifest = world.save(0);
  assert.equal(typeof manifest.saveDigest, 'string', '存档清单应带 saveDigest');
  const mod = await S.modOf(S.ROOT);
  const back = mod.replay_apply(await mod.loadSlot({ slot: 0 }, { saveRoot }));
  assert.equal(back.saveDigest, manifest.saveDigest, '复演后的 saveDigest 应与存前逐字节相同');
  assert.equal(S.canon(back.state), S.canon(world.state), '复演后整份 state 应逐位相同（键序不计）');
});

test('3b. 存档摘要与产物无关：烘焙产物从空重建后，同一存档用重建后的装配复演，saveDigest 仍逐字节相同（卷二十七:570）', () => withIsolatedRepo(async (copy) => {
  S.dropBake(copy);
  // 隔离副本没有 --check 之外的产物比对入口，这里只要求重建成功、产物非空。
  const b0 = S.runBuild(copy);
  assert.equal(b0.status, 0, `首次重建应成功：${b0.out}`);
  const { world, saveRoot } = await S.bootAt(copy);
  await S.startInVillage(world);
  const adv = await world.advance(60);
  assert.equal(isOk(adv), true, `推进 60 分钟应成功：${JSON.stringify(adv)}`);
  const manifest = world.save(0);
  S.dropBake(copy);
  assert.equal(S.runBuild(copy).status, 0, '从空再次重建应成功');
  await S.bootAt(copy, saveRoot); // 重建后的装配能开局（读档前的装配校验）
  const mod = await S.modOf(copy);
  const back = mod.replay_apply(await mod.loadSlot({ slot: 0 }, { saveRoot }));
  assert.equal(back.saveDigest, manifest.saveDigest, '产物从空重建后复演的 saveDigest 应与存前逐字节相同');
}));
