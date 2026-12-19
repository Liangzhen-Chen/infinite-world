// S2-G4a 区域归属黑盒验收：村里的建筑上，「此刻」不因归属未知而缺季节与天气；我在哪的地点链含该村（卷五:499 规则 12 zoneAt 的区域回落）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-g4a/出题.md。
// 只经 index.mjs#init 的世界、开局菜单、menu(化身) 的 here 与 now、move 提案取证，不调内部函数。
// 注：站在建筑外、同一区格内的位置（草案 §5 G4a 第 4 条的主体）在 G4a 黑盒里取不到（落位只到建筑格，区域落格随 G4b），见出题.md 未取证节。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

test('4a. 开局落在村里的建筑上：menu(化身).here.chain 含该村（建筑 → 逐级祖先，数据推出），「此刻」不带 zone_unknown', async () => {
  const { world } = await S.bootAt(S.ROOT);
  const { avatar, village } = await S.startInVillage(world);
  const menu = world.menu(avatar);
  assert.ok(menu.here, '落位后 here 应非空');
  assert.ok(menu.here.chain.includes(village), `here.chain 应含所在村 ${village}（卷五:499 zoneAt 的地点链）`);
  assert.equal(S.nowOf(world, avatar).gaps.includes(S.ZONE_GAP), false, '在村里的建筑上，「此刻」的 gaps 不应含 zone_unknown');
});

test('4b. 化身 move 到同一开局候选里的另一栋建筑后，here 随之更新，「此刻」仍不带 zone_unknown', async () => {
  const { world } = await S.bootAt(S.ROOT);
  const { avatar, lodge, offer } = await S.startInVillage(world);
  const other = offer.find((x) => x !== lodge && S.isBuilding(x));
  assert.ok(other, '前提：落脚处候选至少两栋建筑');
  const r = await world.submitProposal({ effects: [{ op: 'move', to: other, subject: avatar }] });
  assert.equal(r?.ok === true || r?.result === 'ok', true, `move 到建筑应成功：${JSON.stringify(r)}`);
  assert.equal(world.menu(avatar).here.place, other, 'move 后 here.place 应为目标建筑');
  assert.equal(S.nowOf(world, avatar).gaps.includes(S.ZONE_GAP), false, 'move 后「此刻」的 gaps 不应含 zone_unknown');
});
