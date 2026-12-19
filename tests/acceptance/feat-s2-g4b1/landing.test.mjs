// S2-G4b1 区域落格与「此刻」黑盒验收：move 到村后 zoneAt 给该村、层号为区格地表层号（卷五:505、:501 规则 14）；此刻带出地形类与海拔，类型合卷文（卷五:670、:659）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4b1。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-g4b1/出题.md。
// 只经 index.mjs#init、menu 的 here 与 now、world.submitProposal 的 move 取证。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

test('4a. move 把化身落到村：menu 的 here.place（zoneAt）等于该村，落点层号 pos.z 等于区格地表层号 floor(h ÷ storeyM)（卷五:505、:501）', async () => {
  const { world } = await S.bootAt(S.ROOT);
  const { avatar, village } = await S.startInVillage(world);
  const landed = await S.landAndRead(world, avatar, village);
  assert.equal(S.hereOf(world, avatar)?.place, village, `落到村后 zoneAt（here.place）应为该村 ${village}`);
  assert.equal(landed.pos.z, Math.floor(landed.elev / S.ruleValue('storeyM')), '落点层号应等于该区格地表层号（地表高 ÷ storeyM 向下取整）');
});

test('4b. 落到村后「此刻」的季节与天气不缺归属（zone_unknown 不在缺口里）：村的区格已有归属（卷五:499、卷五:505）', async () => {
  const { world } = await S.bootAt(S.ROOT);
  const { avatar, village } = await S.startInVillage(world);
  await S.landAndRead(world, avatar, village);
  assert.equal(S.nowOf(world, avatar).gaps.includes(S.ZONE_GAP), false, '落到村的区格后，「此刻」的 gaps 不应含 zone_unknown');
});

test('5a. 「此刻」带出所在区格的地形类与海拔：地形类是 cellclass 词表代号；海拔是有限米制数，在地表高取值域内，且与再次读取的公开读数一致（卷五:670、:659 规则 8）', async () => {
  const { world } = await S.bootAt(S.ROOT);
  const { avatar, village } = await S.startInVillage(world);
  const landed = await S.landAndRead(world, avatar, village);
  assert.ok(Object.keys(S.CELLCLASS).includes(landed.cls), `此刻的地形类应是 cellclass 代号之一，实际 ${landed.cls}`);
  assert.ok(Number.isFinite(landed.elev), `此刻的海拔应为有限数（米），实际 ${landed.elev}`);
  assert.ok(landed.elev >= S.ruleValue('surfaceElevationMinM') && landed.elev <= S.ruleValue('surfaceElevationMaxM'), `此刻的海拔应在地表高取值域 [${S.ruleValue('surfaceElevationMinM')}, ${S.ruleValue('surfaceElevationMaxM')}] 内，实际 ${landed.elev}`);
  // 精度：卷文与规则表未声明海拔的小数位数（定点换算的精度），这里不断言截断位数，只要求再次读取的公开读数逐位一致。
  const again = S.elevationOf(S.nowOf(world, avatar));
  assert.equal(again, landed.elev, `再次读取「此刻」的海拔应与落地时一致：${again} ≠ ${landed.elev}`);
});
