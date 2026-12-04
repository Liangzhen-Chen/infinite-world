// S2-HH1 单测：摄入律与营养读口（卷二十一 R21-4.3、R21-4.3b、R21-4.4、:300、A21-5.I；卷四 T-4；卷三乙 :634、:1771；卷三乙 Q-32 重标）。写码方自补，不作验收依据。
// 期望值从世界数据现算（材料行、食性条目、需要条目、规则表），不抄仓库计数；物品按材料构成从数据里挑，不写物品代号。
// 前提由真实入口产生：init 开局、选来历建化身、world.advance 推进；摄入事件由测试在一笔事务里直调 onConsumed（主会话 Q5 甲：发事件的写者同事务直调，生产写者是 rules/status/ingest.mjs）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import * as plugin from '../../server-plugin/index.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { mergeOwners, shardDirOf } from '../../server-plugin/rules/load/registry-shards.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { statusStageModifiers } from '../../server-plugin/rules/status/stage-mods.mjs';
import { onConsumed } from '../../server-plugin/rules/status/intake.mjs';
import { edibleShareOf, supplyOf } from '../../server-plugin/rules/body/edible.mjs';

const ROOT = new URL('../../', import.meta.url);
const ONT = new URL('world/ontology/', ROOT);
const json = (f) => JSON.parse(readFileSync(new URL(f, ONT), 'utf8'));
const dirs = [];
after(() => { for (const d of dirs) removeTempRoot(d); });
const tmp = (tag) => { const d = testTempRoot(tag); dirs.push(d); return d; };

// ---- 世界数据现算的量 ----
const rule = (file, key) => json(`../rules/tables/${file}`).rows.find((r) => r.key === key).value;
const HEALTH = { tick: rule('health.json', 'tickMinutes'), verbs: rule('health.json', 'statusVerbs') };
const INTAKE = rule('body.json', 'intake').supply;
const VOCAB = json('dimensions/_vocab.json').families;
const NEEDS = VOCAB.body_need.entries;
const DIETS = VOCAB.diet.entries;
const MATS = json('dimensions/material.json').rows;
const ITEMS = json('dimensions/item.json').rows;
const SPECIES = json('dimensions/species.json').rows;
const UNITS = json('dimensions/_units.json');
const si = (id) => UNITS.units.find((u) => u.id === id).si;
const MIN_PER_DAY = si('day') / si('minute');
const needBySupply = (dimKey) => Object.entries(NEEDS).find(([, e]) => e.supplyDim === dimKey);
const [FOOD_ID, FOOD] = needBySupply('energyDensity');
const [WATER_ID, WATER] = needBySupply('hydration');
const RESERVE = NEEDS[FOOD.overflowTo];
const classesOf = (m) => MATS[m].classes ?? [];
// 物品按材料构成挑：份全是挂可食类、不挂可饮类的材料（吃的）；份里有可饮材料且无可食类（喝的）。都取代号序第一个。
const edibleClass = 'comp_edible';
const drinkClass = /has (\S+)/.exec(INTAKE.hydration.gateRX)[1];
const pickItem = (ok) => Object.keys(ITEMS).sort().find((k) => Array.isArray(ITEMS[k].material) && ITEMS[k].material.length > 0 && ITEMS[k].material.every((p) => MATS[p.materialRef] && ok(classesOf(p.materialRef))));
const FOOD_ITEM = pickItem((c) => c.includes(edibleClass) && !c.includes(drinkClass));
const DRINK_ITEM = pickItem((c) => c.includes(drinkClass) && !c.includes(edibleClass)) ?? pickItem((c) => c.includes(drinkClass));
const INEDIBLE_ITEM = pickItem((c) => !c.includes(edibleClass) && !c.includes(drinkClass));

// 食性 eats 的最小求值（卷四 §4.7.5 数据行用到的三种写法：classes has、== 本源成分、比较；腐坏进度按 0）。
function eatsHolds(text, mat) {
  return text.split(' and ').every((clause) => {
    let m = /^material\.classes has (\S+)$/.exec(clause);
    if (m) return classesOf(mat).includes(m[1]);
    m = /^material\.(\w+) == (\S+)$/.exec(clause);
    if (m) return MATS[mat][m[1]] === m[2];
    m = /^(material\.(\w+)|lot\.spoilage) (<=|>=) ([0-9.]+)$/.exec(clause);
    if (m) { const v = m[2] ? MATS[mat][m[2]] : 0; return m[3] === '<=' ? v <= Number(m[4]) : v >= Number(m[4]); }
    throw new Error(`eats clause not handled by the test: ${clause}`);
  });
}
// 一条食性对一份材料的利用比例（卷四 §2.4）：bySubstance[本源成分] 或 other；fiberPenalty 扣纤维。null 即查不到。
function asmOf(entry, mat) {
  const s = MATS[mat].substance;
  const raw = s && Object.hasOwn(entry.assimilation.bySubstance, s) ? entry.assimilation.bySubstance[s] : entry.assimilation.other;
  if (raw === null || raw === undefined) return null;
  return entry.fiberPenalty == null ? raw : Math.min(1, Math.max(0, raw - entry.fiberPenalty * MATS[mat].fiberContent));
}
const best = (vs) => { const k = vs.filter((v) => v !== null); return k.length ? Math.max(...k) : null; };
/** 四位定点乘法：两数各取到 1e-4，积向零截到 1e-4。 */
const mul4 = (a, b) => Number((BigInt(Math.round(a * 1e4)) * BigInt(Math.round(b * 1e4))) / 10000n) / 1e4;
/** 手算供给（R21-4.3、T-4、卷三乙 :1771、:634）：{饱腹: 兆焦, 渴: 升}。 */
function handSupply(speciesId, item, m) {
  const diets = SPECIES[speciesId].diet.map((d) => DIETS[d]);
  let food = 0, water = 0;
  for (const { materialRef: mat, share: w } of ITEMS[item].material) {
    const M = MATS[mat];
    const fa = best(diets.filter((d) => eatsHolds(d.eats, mat)).map((d) => asmOf(d, mat)));
    // 每千克供给是规则表的 perKgRX，经 kernel/rx.mjs 四位定点求值：逐次乘法截到 1e-4（rules.body.intake.supply.energyDensity）。
    if (fa !== null) food += m * w * mul4(mul4(M.edibleFraction, 1 - M.moisture), M.energyDensity) * fa;
    if (classesOf(mat).includes(drinkClass)) {
      const wa = best(diets.map((d) => asmOf(d, mat)));
      const conv = UNITS.conversions.find((c) => c.from === 'fraction' && c.to === 'L_per_kg').divideBy;
      if (wa !== null) water += m * w * (M.moisture / conv) * wa;
    }
  }
  return { food, water };
}

async function opened(tag) {
  const g = await plugin.init(express.Router(), { saveRoot: tmp(tag) });
  const r = await g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const av = Object.keys(g.state.created).find((k) => g.state.created[k].kind === 'person');
  return { g, av };
}
const clock = (g) => g.state.clock.minute;
const sevOf = (g, av, status) => g.state.statuses?.[av]?.[status]?.severity ?? 0;
const consume = (g, av, item, massKg) => runTransaction(g.engine, g.state, (tx) => onConsumed(g.engine, g.state, { payload: { subject: av, item, lot: null, massKg, route: null, cause: 'act', at: clock(g) } }, tx));
/** R = D0 × reserveDays：饱腹 reserveDaysRX 为常数；储备 = fatKg × fatSatietyPerKg（R21-4.6）；渴 = 系数 × massKg。 */
const R = {
  food: (g, av) => g.views.metabolismOf(av).food.base * FOOD.needRatio * Number(FOOD.reserveDaysRX),
  reserve: (g, av) => g.views.metabolismOf(av).fatKg.value * rule('health.json', 'fatSatietyPerKg'),
  water: (g, av) => Number(/\*\s*([0-9.]+)\s*\//.exec(WATER.reserveDaysRX)[1]) * g.views.bodyView(av).massKg.value,
};

test('数据前提：挑得出吃的、喝的、不可食的物品；需要条目 supplyDim 各有 rules.body.intake 读法', () => {
  assert.ok(FOOD_ITEM && DRINK_ITEM && INEDIBLE_ITEM, JSON.stringify({ FOOD_ITEM, DRINK_ITEM, INEDIBLE_ITEM }));
  for (const e of Object.values(NEEDS)) if (e.supplyDim) assert.ok(Object.hasOwn(INTAKE, e.supplyDim), e.supplyDim);
});

test('可食份额（卷四 T-4）：吃的物品 share 为可食份之和、各份利用比例按食性 × 本源成分；不可食物品 share 0、parts 空', async () => {
  const { g, av } = await opened('hh1-share-');
  const sp = g.state.created[av].props.species;
  const r = edibleShareOf(g.engine, g.state, sp, FOOD_ITEM);
  const diets = SPECIES[sp].diet.map((d) => DIETS[d]);
  const want = ITEMS[FOOD_ITEM].material.filter((p) => best(diets.filter((d) => eatsHolds(d.eats, p.materialRef)).map((d) => asmOf(d, p.materialRef))) !== null);
  assert.equal(r.share.known, true);
  assert.ok(Math.abs(r.share.value - want.reduce((a, p) => a + p.share, 0)) < 1e-8);
  for (const p of r.parts) assert.ok(Math.abs(p.assimilation - best(diets.map((d) => (eatsHolds(d.eats, p.material) ? asmOf(d, p.material) : null)))) < 1e-8);
  const z = edibleShareOf(g.engine, g.state, sp, INEDIBLE_ITEM);
  assert.deepEqual([z.share.value, z.parts.length], [0, 0]);
});

test('补给等式（R21-4.3）：饱腹 s > 0 时吃 m 千克，s 当刻减 供给 ÷ R，供给按材料手算；没减到 0 时储备行不变', async () => {
  const { g, av } = await opened('hh1-eq-');
  assert.equal(g.advance(HEALTH.tick * 2).ok, true);
  const s0 = sevOf(g, av, FOOD.status);
  assert.ok(s0 > 0 && s0 < 1, String(s0));
  const sp = g.state.created[av].props.species;
  const perKg = handSupply(sp, FOOD_ITEM, 1).food;
  const m = Math.round(((s0 * R.food(g, av)) / perKg / 2) * 1000) / 1000; // 约减一半
  const sup = supplyOf(g.engine, g.state, av, FOOD_ITEM, m);
  assert.ok(Math.abs(sup.get(FOOD_ID) - handSupply(sp, FOOD_ITEM, m).food) < 1e-5, JSON.stringify([...sup]));
  const res0 = sevOf(g, av, RESERVE.status);
  const tx = consume(g, av, FOOD_ITEM, m);
  assert.equal(tx.ok, true, JSON.stringify(tx));
  assert.ok(Math.abs(sevOf(g, av, FOOD.status) - (s0 - handSupply(sp, FOOD_ITEM, m).food / R.food(g, av))) < 1e-6, String(sevOf(g, av, FOOD.status)));
  assert.equal(sevOf(g, av, RESERVE.status), res0);
});

test('转存（R21-4.4）：饱腹减到 0 后的盈余 × storeEfficiency 折到储备；储备也减到 0 时两行都结案、不另记过量（excess 为空）', async () => {
  const { g, av } = await opened('hh1-store-');
  assert.equal(g.advance(2 * MIN_PER_DAY).ok, true);
  const [s0, r0] = [sevOf(g, av, FOOD.status), sevOf(g, av, RESERVE.status)];
  assert.ok(s0 > 0 && r0 > 0, JSON.stringify([s0, r0]));
  const sp = g.state.created[av].props.species;
  const perKg = handSupply(sp, FOOD_ITEM, 1).food;
  // 盈余折算后只减掉储备的一半：q_left × eff = r0 × R_res ÷ 2。
  const qLeft = (r0 * R.reserve(g, av)) / 2 / FOOD.storeEfficiency;
  const m = Math.round(((s0 * R.food(g, av) + qLeft) / perKg) * 1000) / 1000;
  const q = handSupply(sp, FOOD_ITEM, m).food;
  const before = Object.keys(g.state.statuses[av]).sort();
  assert.equal(consume(g, av, FOOD_ITEM, m).ok, true);
  assert.equal(sevOf(g, av, FOOD.status), 0);
  const want = r0 - ((q - s0 * R.food(g, av)) * FOOD.storeEfficiency) / R.reserve(g, av);
  assert.ok(Math.abs(sevOf(g, av, RESERVE.status) - want) < 1e-6, JSON.stringify([sevOf(g, av, RESERVE.status), want]));
  // 再吃一大份：储备减到 0 结案；没有 excess，过量不记（状态实例只少不多）。
  const tx = consume(g, av, FOOD_ITEM, m * 4);
  assert.equal(tx.ok, true);
  assert.equal(sevOf(g, av, RESERVE.status), 0);
  const after = Object.keys(g.state.statuses?.[av] ?? {}).sort();
  assert.ok(after.every((k) => before.includes(k)) && !after.includes(RESERVE.status), JSON.stringify(after));
  assert.ok(tx.events.some((e) => e.verb === HEALTH.verbs.removed && e.payload.status === RESERVE.status));
});

test('饮水（卷三乙 :634、主会话 Q8 甲）：喝可饮物品，渴行减 m × 份额 × hydration × 利用比例 ÷ R，hydration 按 moisture 派生折升', async () => {
  const { g, av } = await opened('hh1-water-');
  assert.equal(g.advance(HEALTH.tick * 2).ok, true);
  const w0 = sevOf(g, av, WATER.status);
  assert.ok(w0 > 0);
  const sp = g.state.created[av].props.species;
  const perKg = handSupply(sp, DRINK_ITEM, 1).water;
  assert.ok(perKg > 0);
  const m = Math.round(((w0 * R.water(g, av)) / perKg / 2) * 1000) / 1000;
  assert.ok(Math.abs(supplyOf(g.engine, g.state, av, DRINK_ITEM, m).get(WATER_ID) - handSupply(sp, DRINK_ITEM, m).water) < 1e-5);
  assert.equal(consume(g, av, DRINK_ITEM, m).ok, true);
  assert.ok(Math.abs(sevOf(g, av, WATER.status) - (w0 - handSupply(sp, DRINK_ITEM, m).water / R.water(g, av))) < 1e-6);
});

test('单通道（R21-4.3b、A21-4.S ②）：亏空行写函数只有 need.mjs 调（death.mjs 只写终止类实例）；onConsumed 只发需要换档类动词', async () => {
  const dir = new URL('server-plugin/', ROOT);
  const files = [];
  const walk = (u) => { for (const e of readdirSync(u, { withFileTypes: true })) { if (e.isDirectory()) walk(new URL(`${e.name}/`, u)); else if (e.name.endsWith('.mjs')) files.push(new URL(e.name, u)); } };
  walk(dir);
  const writers = files.filter((f) => /\bsetSeverity\s*\(/.test(readFileSync(f, 'utf8'))).map((f) => f.pathname.split('/server-plugin/')[1]).sort();
  assert.deepEqual(writers, ['rules/status/need.mjs', 'rules/status/status.mjs']);
  assert.doesNotMatch(readFileSync(new URL('rules/status/intake.mjs', dir), 'utf8'), /from '\.\/status\.mjs'/);
  const { g, av } = await opened('hh1-chan-');
  assert.equal(g.advance(2 * MIN_PER_DAY).ok, true);
  const tx = consume(g, av, FOOD_ITEM, 3);
  const allowed = new Set(Object.values(HEALTH.verbs));
  assert.ok(tx.events.length > 0 && tx.events.every((e) => allowed.has(e.verb)), JSON.stringify(tx.events.map((e) => e.verb)));
});

test('分段等价（卷二十一 A21-5.I 确定部分）：同刻把 m 拆成两半分两次摄入，各亏空行严重度与一次摄入相同（差不超过定点末位两格）', async () => {
  const a = await opened('hh1-split-a-');
  const b = await opened('hh1-split-b-');
  for (const x of [a, b]) assert.equal(x.g.advance(2 * MIN_PER_DAY).ok, true);
  assert.equal(canonical(a.g.state), canonical(b.g.state));
  const m = 2.4;
  assert.equal(consume(a.g, a.av, FOOD_ITEM, m).ok, true);
  assert.equal(runTransaction(b.g.engine, b.g.state, (tx) => {
    for (const part of [m / 2, m / 2]) onConsumed(b.g.engine, b.g.state, { payload: { subject: b.av, item: FOOD_ITEM, lot: null, massKg: part, route: null, cause: 'act', at: clock(b.g) } }, tx);
  }).ok, true);
  for (const st of new Set([...Object.keys(a.g.state.statuses?.[a.av] ?? {}), ...Object.keys(b.g.state.statuses?.[b.av] ?? {})])) {
    assert.ok(Math.abs(sevOf(a.g, a.av, st) - sevOf(b.g, b.av, st)) <= 2e-8, `${st}: ${sevOf(a.g, a.av, st)} vs ${sevOf(b.g, b.av, st)}`);
  }
});

function ownersOf() {
  const main = 'world/ontology/state-owners.json';
  const dir = new URL(`${shardDirOf(main)}/`, ROOT);
  const names = existsSync(dir) ? readdirSync(dir).sort() : [];
  const shards = names.map((n) => ({ file: `${shardDirOf(main)}/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return JSON.parse(JSON.stringify(mergeOwners({ file: main, doc: json('state-owners.json') }, shards).doc));
}
function rawWorld() {
  const dir = new URL('dimensions/', ONT);
  const registryRows = json('../rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))),
    namedStructsDoc: json('named-structs.json'), owners: ownersOf(), registryRows,
    tableDocs: Object.fromEntries(registryRows.map((r) => [r.code, json(`../rules/${r.file}`)])),
    digestExclude: json('../rules/tables/digest-exclude.json').paths, primitivesDoc: json('primitives.json'),
    vocabDoc: json('dimensions/_vocab.json'), unitsDoc: json('dimensions/_units.json'), distributionsDoc: json('dimensions/_distributions.json'),
  };
}
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('world/bake/grid-w0.json', ROOT), 'utf8')) });
const mount = (raw) => mountKernel(raw, { digestCap: createDigestCap(), saveRoot: pathToFileURL(join(tmp('hh1-raw-'), '/')), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([statusStageModifiers]), bakes: BAKES });
const docOf = (raw, kind) => raw.dimensionDocs.find((d) => d.kind === kind);
/** 不开局选来历的裸装配世界（没有居民安置，只有一个由人物模板建的成年人）：致死链只走本人。 */
function bareWorld(raw) {
  const sp = Object.keys(docOf(raw, 'species').rows).find((k) => docOf(raw, 'species').rows[k].metabolismMult > 0);
  docOf(raw, 'person').rows = { creature_tpl_hh1: { species: sp } };
  const w = mount(raw);
  const yrs = docOf(raw, 'species').rows[sp].maturityYears;
  const minPerYear = MIN_PER_DAY * (rule('astro.json', 'yearDays').num / rule('astro.json', 'yearDays').den);
  assert.equal(w.submitProposal({ effects: [{ op: 'create', kind: 'person', template: 'creature_tpl_hh1', facts: { adultMassKg: 60, birthMinute: w.state.clock.minute - Math.ceil(yrs * minPerYear) } }] }).ok, true);
  const id = Object.keys(w.state.created).find((k) => w.state.created[k].template === 'creature_tpl_hh1');
  return { w, id };
}

test('死者不写（卷二十一 :300）：主体按 N1 照实致死后再调 onConsumed，state 逐位不变、不发事件', () => {
  const { w, id } = bareWorld(rawWorld());
  for (let i = 0; i < 120 && w.state.terminated?.[id] === undefined; i++) assert.equal(w.advance(MIN_PER_DAY / 2).ok, true);
  assert.notEqual(w.state.terminated?.[id], undefined);
  const before = canonical(w.state);
  const tx = runTransaction(w.engine, w.state, (t) => onConsumed(w.engine, w.state, { payload: { subject: id, item: FOOD_ITEM, lot: null, massKg: 1, route: null, cause: 'act', at: w.state.clock.minute } }, t));
  assert.equal(tx.ok, true, JSON.stringify(tx));
  assert.equal(tx.events.length, 0);
  assert.equal(canonical(w.state), before);
});
