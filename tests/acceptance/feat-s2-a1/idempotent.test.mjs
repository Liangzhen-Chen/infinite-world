// S2-A1 黑盒验收 第 5 条（幂等部分）：物化后再推进时间，居民的物化维度、身份边、阶段记录逐字节不变，没有重复边（位置朝向随 ALIVE-1 自主行动变化，见下）。
// 依据 卷十:493 R10-3.6（已在集合里的阶段直接返回，不重做）。出题方：Claude Haiku 5.5，标识 haiku-orca-test-a1。
// 口径：卷文里的 move 触发在 world/actions 中尚无对应动作（只有 act_choose_origin、act_wait），故用时间推进代替再次触发，见出题.md 说明。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { FOCUS, RESIDES_KIND, HEAD_KIND, MEMBER_KIND, STAGE, siteOf, freshWorld, chooseFocusOrigin, cleanup, edgesOf, edgesFrom, canon, posOf, materialized, isOk, } from './support.mjs';

after(cleanup);

// ALIVE-1（PR #81）起居民自主吃喝：推进一天里他们会走路打水、提起住处器具，故 props 的 pos/facing（身体朝向与位置）
// 与 hk_carrying（随身携带边）是活人行动的正常结果，不属物化产物。实查（origin/master 827dc7b50，推进 1440 分钟）：
// props 只有 pos/facing 变、genDone 不变、holdings 只多出 hk_carrying 边，常住/户主/成员边一条不增不减不改。
// 故这里对物化产物（除运动学两项外的全部 props、genDone、常住/户主/成员身份边）仍做逐字节不变断言，只不再把活人当雕像冻结位置与朝向。
const MOTION = new Set(['pos', 'facing']);
const IDENTITY_KINDS = new Set([RESIDES_KIND, HEAD_KIND, MEMBER_KIND]);
const snapshot = (world) => canon({
  props: FOCUS.map((id) => {
    const p = world.state.created?.[id]?.props;
    return p === undefined ? null : Object.fromEntries(Object.entries(p).filter(([k]) => !MOTION.has(k)));
  }),
  genDone: FOCUS.map((id) => [siteOf(id), materialized(world, siteOf(id))]),
  holdings: FOCUS.map((id) => Object.entries(world.state.holdings?.[id] ?? {}).filter(([, e]) => IDENTITY_KINDS.has(e.kind))),
});

test('5. 幂等：物化后再推进一天，物化产物（除位置朝向外的居民维度、常住/户主/成员边）与阶段记录逐字节不变；每人仍恰一条常住边，每家仍恰一条户主边', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  const before = snapshot(world);
  assert.ok(FOCUS.every((id) => posOf(world, id) !== undefined), '前提：物化居民都有位置');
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
