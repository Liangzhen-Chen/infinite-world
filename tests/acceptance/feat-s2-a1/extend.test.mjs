// S2-A1 黑盒验收 第 12 条：扩展性。依据 卷十:493 R10-3.6（首批阶段靠 gstage 行与 after 先后图，入口不改）。
// 出题方：Claude Haiku 5.5，标识 haiku-orca-test-a1。口径：只在加载用的数据副本里加一条阶段行，不往 world/ 写。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE, FOCUS, siteOf, copyFixture, editJson, bootFixture, cleanup, freshWorld, chooseFocusOrigin, materialized, isOk, canon, propsOf } from './support.mjs';

after(cleanup);

test('12. 扩展：副本里加一条 after: [gstage_residents] 的阶段行，选来历后两阶段都记入 genDone，且居民状态与无该行时逐位相同（不重复建人）', async () => {
  const probe = 'gstage_probe_a1';
  const fx = copyFixture();
  editJson(fx, 'world/ontology/dimensions/_vocab.json', (doc) => {
    doc.families.gstage.entries[probe] = {
      phase: 'expand', scope: 'site', after: [STAGE], before: [], generator: 'gen/residents.mjs',
      whenRX: null, writesKinds: [], writesFamilies: [], basis: '测试夹具：只在副本里加载，不进 world/（原则三.2）',
    };
  });
  const { world: wp } = await bootFixture(fx);
  const { r } = await chooseFocusOrigin(wp);
  assert.equal(isOk(r), true, '加了阶段行后选来历应仍成功');
  const { world: wc } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(wc)).r), true);
  for (const id of FOCUS) {
    const site = siteOf(id);
    assert.ok(materialized(wp, site).includes(STAGE), `${site} 应物化 ${STAGE}`);
    assert.ok(materialized(wp, site).includes(probe), `${site} 应物化测试阶段 ${probe}`);
    assert.equal(canon(propsOf(wp, id)), canon(propsOf(wc, id)), `${id} 加阶段行后偏离行应与原来相同`);
  }
});
