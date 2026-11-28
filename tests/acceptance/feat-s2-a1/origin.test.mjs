// S2-A1 黑盒验收 第 2、4、6、8、10 条：选来历触发物化（同一笔事务）、家户边、掌管一致、门②、零 mock 链路。
// 依据 卷十:494 R10-3.7 ①、卷十:558 R10-4.10、卷十八:712 R18-2.9、卷二十七:418 R27-2.6。出题方：Claude Haiku 5.5，标识 haiku-orca-test-a1。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  STAGE, FOCUS, OTHER, FOCUS_COUNTY, HOUSEHOLDS, membersOf, headOf, homeOf, siteOf, posOf, materialized,
  freshWorld, chooseFocusOrigin, hasFootprint, canon, siteOfHome, cleanup, edgesOf, edgesFrom, governorOfState, RESIDES_KIND, HEAD_KIND, MEMBER_KIND,
  ownerOfPlace, ORGS, isOk, ROOT, PLACES,
} from './support.mjs';

after(cleanup);

// 落位函数（landCell）现行支持的地点种类，从数据推出（李白 22:05 裁甲，不写死空集）：
// 建筑（挂 comp_facility）须有生成锚点 anchor（卷五:496 足迹由锚点定）；区域须有生成的 targetAreaM2（卷五:501 区域足迹按面积目标生长）。
// 其余种类 landCell 不支持，住在那里的居民落不了位，应进缺口清单。
const PLACE_GENERATED = JSON.parse(readFileSync(join(ROOT, 'world/ontology/dimensions/place.json'), 'utf8')).generated;
const landableHome = (placeId) => (hasFootprint(placeId)
  ? typeof PLACE_GENERATED[placeId]?.anchor === 'object'
  : typeof (PLACES[placeId]?.targetAreaM2 ?? PLACE_GENERATED[placeId]?.targetAreaM2) === 'number');

test('2. 陇渠每个站点：residentsOf = 住处可落位且 pos 可读者 ∪ residentGapsOf，两者不相交；gaps 集合 = 数据推出的、落位函数现行不能落位的居民', async () => {
  assert.ok(FOCUS.length > 0 && OTHER.length > 0, '数据应同时含落脚郡与其他郡的居民');
  const { world } = await freshWorld();
  const { r } = await chooseFocusOrigin(world);
  assert.equal(isOk(r), true, '选来历应成功');
  assert.equal(typeof world.views?.residentGapsOf, 'function', 'residentGapsOf 应经 world.views 取证（写码方已定）');
  const sites = [...new Set(FOCUS.map((id) => siteOf(id)))].sort();
  for (const site of sites) {
    const all = [...world.views.residentsOf(site)];
    const gaps = [...world.views.residentGapsOf(site)];
    const wantGaps = FOCUS.filter((id) => siteOf(id) === site && !landableHome(homeOf(id))).sort();
    assert.deepEqual(gaps, wantGaps, 'gaps 应恰为数据推出的、落位函数现行不能落位的居民（升序）');
    const built = all.filter((id) => !gaps.includes(id));
    for (const id of built) {
      assert.ok(landableHome(homeOf(id)), '不在 gaps 的居民住处应是落位函数现行能落位的地点种类');
      assert.notEqual(posOf(world, id), undefined, '有足迹的居民 pos 应可读');
    }
    for (const id of gaps) assert.equal(posOf(world, id), undefined, 'gaps 里的居民 pos 应读不到');
    assert.deepEqual([...all].sort(), [...new Set([...built, ...gaps])].sort(), 'residentsOf 应等于两部分并集（不相交）');
  }
});

test('2b. 阶段只在落脚郡的站点上记入 genDone：居民所在站点含 gstage_residents，其他郡站点不含', async () => {
  const { world } = await freshWorld();
  const { r } = await chooseFocusOrigin(world);
  assert.equal(isOk(r), true);
  for (const id of FOCUS) assert.ok(materialized(world, siteOf(id)).includes(STAGE), `${siteOf(id)} 应已物化 ${STAGE}`);
  for (const id of OTHER) assert.ok(!materialized(world, siteOf(id)).includes(STAGE), `${siteOf(id)} 不应已物化 ${STAGE}`);
});

test('4. 家户：每个家户恰一条户主边（户主 = 成员里 birthMinute 最小、相等取 id 最小）；其余成员一条成员边；每个居民恰一条常住边指向 homePlace', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  const st = world.state;
  const homes = HOUSEHOLDS.filter((h) => membersOf(h).some((m) => FOCUS.includes(m)));
  assert.ok(homes.length > 0, '落脚郡应有家户');
  for (const org of homes) {
    const heads = edgesOf(st, HEAD_KIND).filter((e) => e.subject === org);
    assert.equal(heads.length, 1, `家户 ${org} 应恰一条户主边`);
    assert.equal(heads[0].holder, headOf(org), `家户 ${org} 的户主应为全序第一位`);
    for (const m of membersOf(org)) {
      if (m === headOf(org)) continue;
      const ms = edgesFrom(st, m, MEMBER_KIND).filter((e) => e.subject === org);
      assert.equal(ms.length, 1, `${m} 应恰一条指向 ${org} 的成员边`);
    }
  }
  for (const id of FOCUS) {
    const res = edgesFrom(st, id, RESIDES_KIND);
    assert.equal(res.length, 1, `${id} 应恰一条常住边`);
    assert.equal(res[0].subject, homeOf(id), `${id} 的常住边应指向 homePlace`);
  }
});

test('6. 掌管一致：每个物化居民所在地的 governorOf（读统治边）等于它按数据算出的统治组织；坊里的居民算进镇', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  for (const id of FOCUS) {
    const gov = governorOfState(world.state, homeOf(id));
    assert.ok(gov, `${homeOf(id)} 应有统治组织`);
    assert.equal(gov, ownerOfPlace(ROOT, homeOf(id)), `${id} 的 governorOf 应与数据归属一致`);
    assert.equal(ORGS[gov].seat, siteOf(id), `${id} 的站点应是其统治组织的 seat`);
  }
});

/** 运行期收窄错误文本：对象带 code 或 message 字串时取之，否则用 String()。 */
const errorTextOf = (e) => {
  if (typeof e === 'object' && e !== null && 'code' in e && typeof e.code === 'string') return e.code;
  if (e instanceof Error) return e.message;
  return String(e);
};

test('8. residentsOf（经 world.views）：已物化站点返回常住居民 id 升序；未物化站点抛 E-GEN-NOT-MATERIALIZED，且 state 逐字节不变。门②（先物化再返回）不在本验收，见出题.md 说明', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  assert.equal(typeof world.views?.residentsOf, 'function', 'residentsOf 应经 world.views 取证（主会话已确认）');
  const doneSite = siteOf(FOCUS[0]);
  const got = world.views.residentsOf(doneSite);
  const want = FOCUS.filter((id) => siteOf(id) === doneSite).sort();
  assert.deepEqual([...got], want, '已物化站点应返回该站点居民 id，升序');
  assert.deepEqual([...got], [...got].sort(), '返回值应为升序');

  const site = siteOfHome(OTHER[0]);
  assert.ok(!materialized(world, site).includes(STAGE), '前提：该站点尚未物化');
  const before = canon(world.state);
  assert.throws(() => world.views.residentsOf(site), (e) => errorTextOf(e).includes('E-GEN-NOT-MATERIALIZED'), '未物化站点应抛 E-GEN-NOT-MATERIALIZED');
  assert.equal(canon(world.state), before, '抛错的调用不得写 state');
});

test('10. 零 mock 链路：选来历后，落脚处所在站点的居民中，至少一人有 pos 且有常住边指向其 homePlace', async () => {
  const { world } = await freshWorld();
  const { r, lodge } = await chooseFocusOrigin(world);
  assert.equal(isOk(r), true);
  const seat = ORGS[ownerOfPlace(ROOT, lodge)]?.seat ?? null;
  assert.ok(seat, '落脚处应属于一个统治组织');
  const here = FOCUS.filter((id) => siteOf(id) === seat);
  assert.ok(here.length > 0, '落脚处所在站点应有居民');
  const ok = here.filter((id) => posOf(world, id) !== undefined && edgesFrom(world.state, id, RESIDES_KIND).some((e) => e.subject === homeOf(id)));
  assert.ok(ok.length > 0, '至少一名居民应同时有 pos 与常住边');
});
