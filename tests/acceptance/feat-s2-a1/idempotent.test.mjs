// S2-A1 黑盒验收 第 5 条（幂等部分）：物化后再推进时间，居民的位置、边、阶段记录逐字节不变，没有重复边。
// 依据 卷十:493 R10-3.6（已在集合里的阶段直接返回，不重做）。出题方：Claude Haiku 5.5，标识 haiku-orca-test-a1。
// 口径：卷文里的 move 触发在 world/actions 中尚无对应动作（只有 act_choose_origin、act_wait），故用时间推进代替再次触发，见出题.md 说明。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { FOCUS, RESIDES_KIND, HEAD_KIND, MEMBER_KIND, STAGE, siteOf, freshWorld, chooseFocusOrigin, cleanup, edgesOf, edgesFrom, canon, posOf, materialized, isOk, } from './support.mjs';

after(cleanup);

const snapshot = (world) => canon({
  pos: FOCUS.map((id) => posOf(world, id)),
  props: FOCUS.map((id) => world.state.created?.[id]?.props),
  genDone: FOCUS.map((id) => [siteOf(id), materialized(world, siteOf(id))]),
  holdings: FOCUS.map((id) => world.state.holdings?.[id] ?? null),
});

test('5. 幂等：物化后再推进一天，居民状态与阶段记录逐字节不变；每人仍恰一条常住边，每家仍恰一条户主边', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  const before = snapshot(world);
  world.advance(1440);
  assert.equal(snapshot(world), before, '推进后物化结果应逐字节不变');
  for (const id of FOCUS) {
    assert.equal(edgesFrom(world.state, id, RESIDES_KIND).length, 1, `${id} 的常住边不应重复`);
    assert.ok(materialized(world, siteOf(id)).includes(STAGE), `${siteOf(id)} 的 ${STAGE} 应仍记在 genDone 里`);
  }
  const heads = edgesOf(world.state, HEAD_KIND).length;
  const members = edgesOf(world.state, MEMBER_KIND).length;
  assert.ok(heads > 0 && members >= 0, '户主边应存在');
  assert.equal(heads, new Set(edgesOf(world.state, HEAD_KIND).map((e) => e.subject)).size, '每家只能有一条户主边');
});

test('5b. 幂等：物化后再经 world.views.residentsOf 请求同一已物化站点，整个 state 逐字节不变', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  world.advance(1440);
  const site = siteOf(FOCUS[0]);
  assert.ok(materialized(world, site).includes(STAGE), '前提：该站点已物化');
  assert.equal(typeof world.views?.residentsOf, 'function', 'residentsOf 应经 world.views 取证（主会话已确认）');
  const before = canon(world.state);
  const got = world.views.residentsOf(site);
  assert.ok(Array.isArray(got) || got instanceof Set, 'residentsOf 应返回居民集合');
  assert.equal(canon(world.state), before, '已物化站点再请求，state 应逐字节不变');
});
