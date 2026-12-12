// S2-A1 单测：模拟单元与模拟层（simUnitOf、simTierOf）、站点物化（requireMaterialized 递归与幂等、触发①只对个体层单元）、居民安置（户主全序、常住边、落位缺口）、门②。
// 写码方自补，不作验收依据。期望值都从测试读到的世界数据副本推算（单元级别、住处、家户、出生时刻），或先改测试副本再断言；不抄仓库基线计数。世界数据只经测试副本改动，不改 world/。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testTempRoot } from '../accept/temp-root.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { mergeOwners, shardDirOf } from '../../server-plugin/rules/load/registry-shards.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { holdersOf, holdingsOf } from '../../server-plugin/rules/social/holdings.mjs';
import { simUnitOf, simTierOf, individualUnits, unitAlong } from '../../server-plugin/rules/sim/sim-tiers.mjs';
import { requireMaterialized, materialized, sitesOf, siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { residentsOf, householdOrder } from '../../server-plugin/rules/gen/residents.mjs';
import { accountsOf } from '../../server-plugin/rules/economy/ledger.mjs';

const W = new URL('../../world/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, W), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));

/** state-owners = 主文件与分片的合并（只调生产入口 shardDirOf、mergeOwners）。 */
function owners() {
  const main = 'world/ontology/state-owners.json';
  const dir = new URL(`../../${shardDirOf(main)}/`, import.meta.url);
  const names = existsSync(dir) ? readdirSync(dir).sort() : [];
  const shards = names.map((n) => ({ file: `${shardDirOf(main)}/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return clone(mergeOwners({ file: main, doc: json('ontology/state-owners.json') }, shards).doc);
}
function rawWorld() {
  const dims = new URL('ontology/dimensions/', W);
  const acts = new URL('actions/', W);
  const registryRows = json('rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dims).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dims), 'utf8'))),
    namedStructsDoc: json('ontology/named-structs.json'),
    owners: owners(),
    registryRows,
    tableDocs: Object.fromEntries(registryRows.map((r) => [r.code, json(`rules/${r.file}`)])),
    digestExclude: json('rules/tables/digest-exclude.json').paths,
    primitivesDoc: json('ontology/primitives.json'),
    vocabDoc: json('ontology/dimensions/_vocab.json'),
    unitsDoc: json('ontology/dimensions/_units.json'),
    distributionsDoc: json('ontology/dimensions/_distributions.json'),
    effectsDoc: json('ontology/dimensions/_effects.json'),
    actionDocs: readdirSync(acts).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, acts), 'utf8'))),
  };
}
// 区域足迹烘焙产物（S2-G4a：mountKernel 的 caps.bakes 必填，同 index.mjs#capsOf 读 world/bake/grid-w0.json）。
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('../../world/bake/grid-w0.json', import.meta.url), 'utf8')) });
const caps = (tag) => ({ digestCap: createDigestCap(), saveRoot: pathToFileURL(join(testTempRoot(tag), '/')), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([]), bakes: BAKES });

// 测试副本里的数据读法。
const ruleRow = (raw, code, key) => raw.tableDocs[code].rows.find((r) => r.key === key);
const rule = (raw, code, key) => ruleRow(raw, code, key).value;
const docOf = (raw, kind) => raw.dimensionDocs.find((d) => d.kind === kind);
const places = (raw) => docOf(raw, 'place').rows;
const persons = (raw) => docOf(raw, 'person').rows;
/** 地点的单元（手算：沿 parent 取第一个 regionLevel 等于 unitAdminLevel 的；测试只用落在郡里的地点）。 */
function unitByData(raw, id) {
  const level = rule(raw, 'simTiers', 'unitAdminLevel');
  for (let at = id; at; at = places(raw)[at].parent) if (places(raw)[at].regionLevel === level) return at;
  return null;
}
/** 住处在该单元的手写居民（升序）。 */
const authoredIn = (raw, unit) => Object.keys(persons(raw)).filter((id) => typeof persons(raw)[id].homePlace === 'string' && unitByData(raw, persons(raw)[id].homePlace) === unit).sort();

/** 开局并选来历（落脚处取菜单候选里第 lodgeIdx 个），返回局与化身。 */
function chooseOrigin(raw, tag, lodgeIdx = 0) {
  const g = mountKernel(raw, caps(tag));
  const lodge = g.menu(null).affordances.find((a) => a.act === 'act_choose_origin').slots.lodge[lodgeIdx];
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: lodgeIdx } });
  assert.equal(r.ok, true, `act_choose_origin rejected: ${r.code}`);
  const [avatar] = controlledEntities(g.engine, g.state);
  return { g, avatar, lodge };
}

test('1 开局一步不物化：无玩家控制实体时没有个体层单元，genDone 为空，手写居民没有位置', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('a1-open'));
  assert.deepEqual(individualUnits(g.engine, g.state), []);
  assert.equal(g.state.genDone, undefined);
  const someone = Object.keys(persons(raw)).find((id) => typeof persons(raw)[id].homePlace === 'string');
  assert.equal(g.state.created?.[someone], undefined);
  const unit = unitByData(raw, persons(raw)[someone].homePlace);
  const stat = Object.keys(raw.vocabDoc.families.simtier.entries).find((k) => raw.vocabDoc.families.simtier.entries[k].rank === 2);
  assert.equal(simTierOf(g.engine, g.state, unit), stat);
});

test('2 选来历触发物化：化身所在单元为个体层、其余为统计层；单元内每个站点做了居民安置，其余单元不动；居民落到住处、开常住边与家户边', () => {
  const raw = rawWorld();
  const { g, avatar, lodge } = chooseOrigin(clone(raw), 'a1-choose');
  const { engine, state } = g;
  const unit = simUnitOf(engine, state, avatar);
  assert.equal(unit, unitByData(raw, lodge));
  const fam = raw.vocabDoc.families.simtier.entries;
  const tierOfRank = (n) => Object.keys(fam).find((k) => fam[k].rank === n);
  assert.equal(simTierOf(engine, state, unit), tierOfRank(0));
  assert.deepEqual(individualUnits(engine, state), [unit]);
  const stage = rule(raw, 'gen', 'residentsStage');
  for (const site of sitesOf(engine, state, unit)) assert.ok(materialized(engine, state, site).includes(stage), `${site} not materialized`);

  const mine = authoredIn(raw, unit);
  assert.ok(mine.length > 0, 'test world needs authored residents in the avatar unit');
  const resides = rule(raw, 'gen', 'residesKind');
  // S2-G4b1 区域落格建成后（rules/place/zone.mjs#landCell 落建筑足迹与区域足迹），可落位 = 住处有建筑足迹或是区域行（前提随之改，原为「有建筑足迹」）。
  const landable = (/** @type {string} */ home) => engine.bake.footprints.cellsOf(home).length > 0 || engine.bake.regions.geometryOf(home) !== null;
  const head = rule(raw, 'gen', 'householdHeadKind');
  const member = rule(raw, 'gen', 'householdMemberKind');
  for (const id of mine) {
    const row = persons(raw)[id];
    const edges = holdingsOf(engine, state, id, resides);
    assert.deepEqual(edges.map((e) => e.subject), [row.homePlace], `${id} resides`);
    assert.equal(g.engine.registry.tables.get('person').rows[id].birthMinute, row.birthMinute);
    assert.equal(state.created[id].props.pos !== undefined, landable(row.homePlace), `${id}: pos written iff the home is landable (building or region footprint)`);
  }
  // 户主：成员按 birthMinute 再按 id 的第一位（卷十八 R18-2.9），手算自测试副本。
  const houses = new Map();
  for (const id of mine) if (typeof persons(raw)[id].household === 'string') houses.set(persons(raw)[id].household, [...(houses.get(persons(raw)[id].household) || []), id]);
  for (const [house, ms] of houses) {
    const sorted = [...ms].sort((a, b) => (persons(raw)[a].birthMinute - persons(raw)[b].birthMinute) || (a < b ? -1 : 1));
    assert.deepEqual(holdersOf(engine, state, house, head).map((e) => e.holder), [sorted[0]], `${house} head`);
    assert.deepEqual(holdersOf(engine, state, house, member).map((e) => e.holder).sort(), sorted.slice(1).sort(), `${house} members`);
  }
  // 其余单元：手写居民没有行状态，所在站点没物化，视图拒读。
  const elsewhere = Object.keys(persons(raw)).filter((id) => typeof persons(raw)[id].homePlace === 'string' && !mine.includes(id));
  assert.ok(elsewhere.length > 0, 'test world needs authored residents outside the avatar unit');
  const other = elsewhere[0];
  assert.equal(state.created[other], undefined);
  const otherSite = siteOf(engine, state, persons(raw)[other].homePlace);
  assert.deepEqual(materialized(engine, state, otherSite), []);
  assert.throws(() => g.views.residentsOf(otherSite), { code: 'E-GEN-NOT-MATERIALIZED' });
  assert.equal(simTierOf(engine, state, unitByData(raw, persons(raw)[other].homePlace)), tierOfRank(2));
  // 视图：本单元站点的常住居民 = 住处归该站点的手写居民；没有位置的进缺口视图。
  const site = siteOf(engine, state, persons(raw)[mine[0]].homePlace);
  const expect = mine.filter((id) => siteOf(engine, state, persons(raw)[id].homePlace) === site);
  assert.deepEqual([...g.views.residentsOf(site)], expect);
  assert.deepEqual([...g.views.residentGapsOf(site)], expect.filter((id) => !landable(persons(raw)[id].homePlace)));

  // 幂等：再请求一次居民安置、化身再落位一次，状态逐字节不变（genDone、持有边都不变）。
  const snap = canonical(state);
  const r = runTransaction(engine, state, (tx) => { requireMaterialized(engine, state, site, stage, tx); });
  assert.equal(r.ok, true);
  assert.equal(canonical(state), snap);

  // 门②：未物化的站点经 residentsOf（带事务）先物化再返回；返回的人住处都归该站点。
  let got = null;
  const r2 = runTransaction(engine, state, (tx) => { got = residentsOf(engine, state, otherSite, tx); });
  assert.equal(r2.ok, true, String(r2.code));
  assert.ok(materialized(engine, state, otherSite).includes(stage));
  const otherExpect = elsewhere.filter((id) => unitByData(raw, persons(raw)[id].homePlace) === unitByData(raw, persons(raw)[other].homePlace)
    && siteOf(engine, state, persons(raw)[id].homePlace) === otherSite);
  assert.deepEqual([...got], otherExpect);
});

test('3 requireMaterialized：先递归 after 里的 expand 阶段；阶段不是 expand 即 E-GEN-ROW-INVALID；成环即 E-GEN-STAGE-CYCLE；未登记即 E-GEN-STAGE-UNKNOWN', () => {
  const raw = clone(rawWorld());
  const fam = raw.vocabDoc.families.gstage.entries;
  const stage = rule(raw, 'gen', 'residentsStage');
  // 夹具阶段：排在居民安置之后，生成器不存在（阶段函数未登记）。
  fam.gstage_probe_after = { after: [stage], before: [], basis: 'test', generator: 'gen/probe-none.mjs', phase: 'expand', scope: 'site', whenRX: null, writesFamilies: [], writesKinds: [] };
  fam.gstage_probe_loop = { after: ['gstage_probe_loop'], before: [], basis: 'test', generator: 'gen/probe-none.mjs', phase: 'expand', scope: 'site', whenRX: null, writesFamilies: [], writesKinds: [] };
  const g = mountKernel(raw, caps('a1-recur'));
  const { engine, state } = g;
  const someone = Object.keys(persons(raw)).find((id) => typeof persons(raw)[id].homePlace === 'string');
  const site = siteOf(engine, state, persons(raw)[someone].homePlace);
  let seen = null;
  const r = runTransaction(engine, state, (tx) => {
    try { requireMaterialized(engine, state, site, 'gstage_probe_after', tx); } catch (e) { seen = { code: e.code, done: [...materialized(engine, state, site)] }; }
  });
  assert.equal(r.ok, true);
  assert.equal(seen.code, 'E-ACT-WRITER-NOT-READY');
  assert.deepEqual(seen.done, [stage], 'the after-stage ran before the probe stage was tried');
  const worldgenStage = Object.keys(fam).find((k) => fam[k].phase !== 'expand');
  for (const [s, code] of [[worldgenStage, 'E-GEN-ROW-INVALID'], ['gstage_probe_loop', 'E-GEN-STAGE-CYCLE'], ['gstage_no_such', 'E-GEN-STAGE-UNKNOWN']]) {
    const x = runTransaction(engine, state, (tx) => { requireMaterialized(engine, state, site, s, tx); });
    assert.equal(x.code, code, s);
  }
});

test('4 sim-tiers 表：跳数取值域只收 0（改成 1 加载即拒）；ruleSharedAncestorLevel 非空时与锚同属该级的单元为规则层', () => {
  const bad = clone(rawWorld());
  ruleRow(bad, 'simTiers', 'individualMaxHops').value = 1;
  assert.throws(() => mountKernel(bad, caps('a1-hops')), { code: 'E-DIM-DOMAIN-RANGE' });
  const raw = clone(rawWorld());
  const province = Object.keys(raw.vocabDoc.families.juris.entries).find((k) => raw.vocabDoc.families.juris.entries[k].rank === raw.vocabDoc.families.juris.entries[rule(raw, 'simTiers', 'unitAdminLevel')].rank + 1);
  ruleRow(raw, 'simTiers', 'ruleSharedAncestorLevel').value = province;
  const { g, avatar } = chooseOrigin(raw, 'a1-shared');
  const unit = simUnitOf(g.engine, g.state, avatar);
  const provinceOf = (u) => { for (let at = u; at; at = places(raw)[at].parent) if (places(raw)[at].regionLevel === province) return at; return null; };
  const level = rule(raw, 'simTiers', 'unitAdminLevel');
  const units = Object.keys(places(raw)).filter((p) => places(raw)[p].regionLevel === level && p !== unit);
  const sibling = units.find((u) => provinceOf(u) === provinceOf(unit));
  const far = units.find((u) => provinceOf(u) !== provinceOf(unit));
  assert.ok(sibling && far, 'test world needs a same-province county and another-province county');
  const fam = raw.vocabDoc.families.simtier.entries;
  const tierOfRank = (n) => Object.keys(fam).find((k) => fam[k].rank === n);
  assert.equal(simTierOf(g.engine, g.state, sibling), tierOfRank(1));
  assert.equal(simTierOf(g.engine, g.state, far), tierOfRank(2));
});

test('5 unitAlong（R27-1.1）：取第一个层级等于单元级的节点；没有时停在层级更高的祖先或根之前', () => {
  const rank = { a: 1, b: 2, c: 3 };
  const rankOf = (l) => rank[l];
  const lv = (m) => (id) => m[id];
  assert.equal(unitAlong(['x', 'u', 'p', 'r'], lv({ u: 'a', p: 'b', r: 'c' }), rankOf, 'a'), 'u');
  assert.equal(unitAlong(['x', 'y', 'p', 'r'], lv({ p: 'b', r: 'c' }), rankOf, 'a'), 'y');
  assert.equal(unitAlong(['x', 'y', 'r'], lv({}), rankOf, 'a'), 'y');
  assert.equal(unitAlong(['r'], lv({}), rankOf, 'a'), 'r');
});

test('6 householdOrder：按出生时刻早者在前，同刻按 id（卷十八 R18-2.9）', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('a1-order'));
  const rows = persons(raw);
  const house = Object.values(rows).map((r) => r.household).find((h, i, a) => typeof h === 'string' && a.indexOf(h) !== a.lastIndexOf(h));
  const ms = Object.keys(rows).filter((id) => rows[id].household === house);
  const want = [...ms].sort((a, b) => (rows[a].birthMinute - rows[b].birthMinute) || (a < b ? -1 : 1));
  assert.deepEqual(householdOrder(g.engine, g.state, [...ms].reverse()), want);
});

test('7 居民安置每人只做一次：测试副本加一条生成器同指居民安置的 expand 阶段行，选来历照成、两阶段都记入 genDone；除 genDone 外整个 state 与没有该行的世界逐字节相同（不重开边、不重发钱粮器具、不多铸、不多建实例）', () => {
  const raw = rawWorld();
  const stage = rule(raw, 'gen', 'residentsStage');
  const probe = 'gstage_probe_again';
  const withRow = clone(raw);
  const fam = withRow.vocabDoc.families.gstage.entries;
  // 夹具阶段：排在居民安置之后，生成器就是居民安置那一行的（同一站点上阶段函数跑第二遍）。
  fam[probe] = { after: [stage], before: [], basis: 'test', generator: fam[stage].generator, phase: 'expand', scope: 'site', whenRX: null, writesFamilies: [], writesKinds: [] };
  const { g: again, avatar } = chooseOrigin(withRow, 'a1-again');
  const { g: once } = chooseOrigin(clone(raw), 'a1-once');
  const unit = simUnitOf(again.engine, again.state, avatar);
  const sites = sitesOf(again.engine, again.state, unit);
  assert.ok(sites.length > 0, 'test world needs a site in the avatar unit');
  for (const site of sites) {
    const base = [...materialized(once.engine, once.state, site)];
    assert.ok(base.includes(stage) && !base.includes(probe), `${site}: control world ran the residents stage only`);
    assert.deepEqual([...materialized(again.engine, again.state, site)], [...base, probe].sort(), `${site}: both stages recorded`);
  }
  // 前提：这个单元里确有人安置下来、住处确有入了账的东西（不然「不重发」无从谈起）。
  const mine = authoredIn(raw, unit);
  assert.ok(mine.length > 0, 'test world needs authored residents in the avatar unit');
  assert.ok(Object.keys(once.state.stockLots ?? {}).length > 0, 'control world has provisioned lots');
  // 每人恰一条常住边（第二遍不重开）。
  const resides = rule(raw, 'gen', 'residesKind');
  for (const id of mine) assert.equal(holdingsOf(again.engine, again.state, id, resides).length, 1, `${id} resides edges`);
  // 除阶段记录外，第二遍一个字不写：实体与偏离行、持有边与边序号、账户与批次序号、来源累计、批次属性、居民记录全都相同。
  const keys = Object.keys(once.state).sort();
  assert.deepEqual(Object.keys(again.state).sort(), keys);
  for (const key of keys) {
    if (key === 'genDone') continue;
    assert.equal(canonical(again.state[key]), canonical(once.state[key]), `state.${key} differs when the residents stage runs twice on a site`);
  }
});

test('8 属性被改过的居民照样安置：开局后先经 fact.set 改一位还没安置的居民的寿限（留下偏离行），再选来历进入其郡，他恰有一条常住边、有位置、名下有钱、家里有粮与器具，改的寿限留着', () => {
  const raw = rawWorld();
  // 对照世界（不改属性）：定出化身所在单元，并挑一位「有家户且同户不止一人、落了位、自己名下有钱、家户名下有东西」的居民——期望从对照世界读，不抄数。
  const { g: plain, avatar } = chooseOrigin(clone(raw), 'a1-plain');
  const unit = simUnitOf(plain.engine, plain.state, avatar);
  const mine = authoredIn(raw, unit);
  const houseOf = (id) => persons(raw)[id].household;
  const held = (g, holder) => accountsOf(g.engine, g.state, holder).filter((a) => a.balance > 0n).map((a) => a.resource).sort();
  const target = mine.find((id) => typeof houseOf(id) === 'string' && mine.filter((m) => houseOf(m) === houseOf(id)).length > 1
    && plain.state.created?.[id]?.props?.pos !== undefined && held(plain, id).length > 0 && held(plain, houseOf(id)).length > 0);
  assert.ok(target, 'test world needs a housed resident with a position, own money and household stores in the avatar unit');
  const house = houseOf(target);
  const resides = rule(raw, 'gen', 'residesKind');

  const g = mountKernel(clone(raw), caps('a1-preset'));
  const { engine, state } = g;
  assert.equal(state.created?.[target], undefined, 'premise: not settled yet, no deviation row');
  const set = g.submitProposal({ effects: [{ op: 'fact.set', entity: target, field: 'lifespanYears', value: 80 }] });
  assert.equal(set.ok, true, `fact.set rejected: ${set.code}`);
  assert.equal(Number(state.created[target].props.lifespanYears), 80, 'premise: the deviation row is there before settling');
  assert.deepEqual(holdingsOf(engine, state, target, resides), [], 'premise: still no home edge');
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, `act_choose_origin rejected: ${r.code}`);
  assert.equal(simUnitOf(engine, state, controlledEntities(engine, state)[0]), unit, 'premise: same unit as the control world');

  const edges = holdingsOf(engine, state, target, resides);
  assert.equal(edges.length, 1, `${target} resides edges`);
  assert.equal(edges[0].subject, persons(raw)[target].homePlace);
  assert.deepEqual(state.created[target].props.pos, plain.state.created[target].props.pos, `${target} stands where the control world put him`);
  assert.deepEqual(held(g, target), held(plain, target), `${target} own money`);
  assert.deepEqual(held(g, house), held(plain, house), `${house} stores at home`);
  assert.equal(Number(state.created[target].props.lifespanYears), 80, 'the changed lifespan is kept, not resampled');
  // 同户的人与本单元其余居民也都各有一条常住边（没有因为他被跳过或重做）。
  for (const id of mine) assert.equal(holdingsOf(engine, state, id, resides).length, 1, `${id} resides edges`);
  assert.deepEqual([...g.views.residentsOf(siteOf(engine, state, persons(raw)[target].homePlace))], [...plain.views.residentsOf(siteOf(plain.engine, plain.state, persons(raw)[target].homePlace))]);
});
