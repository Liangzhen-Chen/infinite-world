// S2-A1 黑盒验收 第 7 条：分层。依据 卷二十七:278 R27-1.1（单元 = 第一个 unitAdminLevel 祖先）、卷二十七:141–:145（sim-tiers 四键）、卷二十七:418 R27-2.6。
// 出题方：Claude Haiku 5.5，标识 haiku-orca-test-a1。口径：simUnitOf/simTierOf 不经公开入口，故只验可观察的两点：数据取值域与加载拒收。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { SIM, PLACES, copyFixture, editJson, bootFixture, cleanup, FOCUS } from './support.mjs';

after(cleanup);

test('7a. sim-tiers 表四键齐全，且 unitAdminLevel 指向数据里存在的行政层级（郡级地点至少一处）', () => {
  for (const k of ['unitAdminLevel', 'individualMaxHops', 'ruleMaxHops', 'ruleSharedAncestorLevel']) {
    assert.ok(Object.hasOwn(SIM, k), `sim-tiers 表应登记 ${k}（卷二十七:141–:145）`);
  }
  assert.equal(typeof SIM.unitAdminLevel, 'string');
  const counties = Object.values(PLACES).filter((p) => p.regionLevel === SIM.unitAdminLevel);
  assert.ok(counties.length > 0, '应有地点的 regionLevel 等于 unitAdminLevel');
});

test('7b. 取值域只收 0：individualMaxHops 改成 1 时加载即拒（邻接未建，卷二十七 C4 勘误）', async () => {
  const fx = copyFixture();
  editJson(fx, 'world/rules/tables/sim-tiers.json', (doc) => {
    const row = doc.rows.find((r) => r.key === 'individualMaxHops');
    assert.ok(row, '副本的 sim-tiers 应有 individualMaxHops 行');
    row.value = 1;
  });
  await assert.rejects(() => bootFixture(fx), '跳数取 1 时加载应被拒');
});

test('7c. 对照：未改数据的副本能加载，且落脚郡居民数大于 0（分层口径在真数据上成立）', async () => {
  const fx = copyFixture();
  const { world } = await bootFixture(fx);
  assert.ok(world, '未改数据的副本应能开局');
  assert.ok(FOCUS.length > 0);
});
