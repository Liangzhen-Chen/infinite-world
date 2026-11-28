// S2-M1a 单测：估值（卷三乙 §4.16 V-1 ②、V-2、V-3、V-4、V-5、V-8）、价格四角色路由（卷六 §4.21）、批次属性 costBasis（卷六 §4.2 规则 5 :421）与开局起始物批次成本。
// 写码方自补，不作验收依据。期望值按卷文公式在测试里用同一套定点算术手算，数据取世界数据或测试副本（改材料、成色、用途行），不抄仓库基线读数；世界数据经测试副本改动，不改 world/。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testTempRoot } from '../accept/temp-root.mjs';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { mergeOwners } from '../../server-plugin/rules/load/registry-shards.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { createEntity } from '../../server-plugin/kernel/storage.mjs';
import { fixedUnits, fixedMultiply, fixedDivide, fixedToNumber, fixedCurveAt, fixedScale } from '../../server-plugin/kernel/det-math.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { valuation } from '../../server-plugin/rules/economy/valuation.mjs';
import { priceFor } from '../../server-plugin/rules/economy/price.mjs';
import { post, openAccount, lotCostBasis } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';

const W = new URL('../../world/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, W), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
const VOCAB = json('ontology/dimensions/_vocab.json').families;
const rowOf = (file, key) => json(`rules/tables/${file}`).rows.find((r) => r.key === key).value;
const VAL = (k) => rowOf('valuation.json', k);
const OUTFIT = rowOf('social.json', 'outfit');
const ACCOUNT = json('rules/tables/economy/ledger.json').rows.find((r) => r.key === 'account').value;
const ITEM_DOC = json('ontology/dimensions/item.json');
const MAT_ROWS = json('ontology/dimensions/material.json').rows;
const PUSE = VOCAB.puse.entries;
// 用途行按字段挑（不抄代号）：估值角色不含稀缺项的、成交角色含稀缺项的。
const puseWhere = (pred) => Object.keys(PUSE).sort().find((k) => pred(PUSE[k]));
const WORTH = puseWhere((r) => r.role === 'prole_worth' && r.includesScarcity === false);
const TRADE = puseWhere((r) => r.role === 'prole_trade' && r.includesScarcity === true);

function owners() {
  const dir = new URL('ontology/state-owners.d/', W);
  const names = existsSync(dir) ? readdirSync(dir).sort() : [];
  const shards = names.map((n) => ({ file: `world/ontology/state-owners.d/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return mergeOwners({ file: 'world/ontology/state-owners.json', doc: json('ontology/state-owners.json') }, shards).doc;
}
function rawWorld() {
  const dims = new URL('ontology/dimensions/', W);
  const acts = new URL('actions/', W);
  const registryRows = json('rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dims).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dims), 'utf8'))),
    namedStructsDoc: json('ontology/named-structs.json'),
    owners: clone(owners()),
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
const persons = (g) => Object.keys(g.state.created).filter((id) => g.state.created[id].kind === 'person');
const itemRows = (raw) => raw.dimensionDocs.find((d) => d.kind === 'item').rows;
const matRows = (raw) => raw.dimensionDocs.find((d) => d.kind === 'material').rows;
function spawn(g, index = 0) {
  const a = g.menu(null).affordances[0];
  const r = g.act({ act: a.act, slots: { species: 0, origin: index, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return persons(g)[0];
}

// 卷三乙 V-1 ②：massKg × Σ(share × valueMult) × unitValue（M-1 sum 口径；定点，同内核算术）。
function handBase(item, mats) {
  const agg = item.material.reduce((acc, e) => acc + fixedMultiply(fixedUnits(e.share), fixedUnits(mats[e.materialRef].valueMult)), 0n);
  return fixedMultiply(fixedMultiply(fixedUnits(item.massKg), agg), fixedUnits(VAL('unitValue')));
}
const curveAt = (curve, x) => fixedCurveAt(curve.map(([a, b]) => [fixedUnits(a), fixedUnits(b)]), fixedUnits(x));
// 有材料、有质量的物品模板（按代号序第一件；配方表 0 行时走 V-1 ②）。
const PRICED = Object.keys(ITEM_DOC.rows).sort().find((k) => Array.isArray(ITEM_DOC.rows[k].material) && typeof ITEM_DOC.rows[k].massKg === 'number'
  && ITEM_DOC.rows[k].material.every((e) => typeof MAT_ROWS[e.materialRef].valueMult === 'number'));
const UNPRICED = Object.keys(ITEM_DOC.rows).sort().find((k) => !Object.hasOwn(ITEM_DOC.rows[k], 'material'));
const product = (explain) => explain.reduce((acc, t) => fixedMultiply(acc, fixedUnits(t.factor)), fixedUnits(1));

test('1 估值手算：模板 = massKg × 聚合 valueMult × unitValue；批次 = 件数 × 单件；改材料倍率与换材料，估值随数据变；explain 连乘等于结果', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('m1a-val-'));
  const item = itemRows(raw)[PRICED];
  const v = valuation(g.engine, g.state, PRICED, {});
  assert.equal(v.value.known, true);
  assert.equal(v.value.value, fixedToNumber(handBase(item, matRows(raw))));
  assert.equal(fixedToNumber(product(v.explain)), v.value.value);
  assert.ok(v.value.gaps.includes('decoration_unbuilt'), 'V-3 装饰项未建：判不适用并记缺口');
  const batch = valuation(g.engine, g.state, { item: PRICED, qty: 3 }, {});
  assert.equal(batch.value.value, fixedToNumber(fixedMultiply(handBase(item, matRows(raw)), fixedUnits(3))));
  assert.equal(fixedToNumber(product(batch.explain)), batch.value.value);
  // 改材料倍率：第一份材料的 valueMult 加倍。
  const raw2 = clone(raw);
  const ref = item.material[0].materialRef;
  matRows(raw2)[ref].valueMult = MAT_ROWS[ref].valueMult * 2 + 1;
  const g2 = mountKernel(raw2, caps('m1a-val-mult-'));
  const v2 = valuation(g2.engine, g2.state, PRICED, {});
  assert.equal(v2.value.value, fixedToNumber(handBase(itemRows(raw2)[PRICED], matRows(raw2))));
  assert.notEqual(v2.value.value, v.value.value);
  // 换材料：整件改成另一种 valueMult 不同的材料。
  const raw3 = clone(raw);
  const other = Object.keys(MAT_ROWS).sort().find((k) => typeof MAT_ROWS[k].valueMult === 'number' && MAT_ROWS[k].valueMult !== MAT_ROWS[ref].valueMult);
  itemRows(raw3)[PRICED].material = [{ group: item.material[0].group, materialRef: other, share: 1 }];
  const g3 = mountKernel(raw3, caps('m1a-val-swap-'));
  assert.equal(valuation(g3.engine, g3.state, PRICED, {}).value.value, fixedToNumber(handBase(itemRows(raw3)[PRICED], matRows(raw3))));
});

test('2 成色与新鲜（V-3）：实例 durability、spoilage 查 conditionCurve、freshnessCurve 相乘；改成色，估值随之变；纯函数逐位相同', () => {
  const raw = rawWorld();
  const g = mountKernel(raw, caps('m1a-cond-'));
  const prefix = g.engine.registry.kindIds.get('item').idPrefix[0];
  const mk = (id, props) => assert.equal(runTransaction(g.engine, g.state, (tx) => createEntity(g.state, id, 'item', props, tx, PRICED)).ok, true);
  mk(`${prefix}m1a_a`, { durability: 0.5 });
  mk(`${prefix}m1a_b`, { durability: 0.25, spoilage: 0.4 });
  const base = handBase(itemRows(raw)[PRICED], matRows(raw));
  const a = valuation(g.engine, g.state, `${prefix}m1a_a`, {});
  assert.equal(a.value.value, fixedToNumber(fixedMultiply(base, curveAt(VAL('conditionCurve'), 0.5))));
  const b = valuation(g.engine, g.state, `${prefix}m1a_b`, {});
  assert.equal(b.value.value, fixedToNumber(fixedMultiply(fixedMultiply(base, curveAt(VAL('conditionCurve'), 0.25)), curveAt(VAL('freshnessCurve'), 0.4))));
  assert.equal(fixedToNumber(product(b.explain)), b.value.value);
  assert.notEqual(a.value.value, b.value.value);
  const digest = JSON.stringify(g.state);
  assert.deepEqual(valuation(g.engine, g.state, `${prefix}m1a_b`, {}), b);
  assert.equal(JSON.stringify(g.state), digest, 'V-7 纯函数：不写状态');
});

test('3 估不出如实未知（V-8）：没有材料的物品 value 未知、缺口 material、不是 0；未登记估值器的种类未知；先问用途：不给或给非 puse 代号即拒', () => {
  const g = mountKernel(rawWorld(), caps('m1a-unknown-'));
  const u = valuation(g.engine, g.state, UNPRICED, {});
  assert.equal(u.value.known, false);
  assert.equal(u.value.value, null);
  assert.deepEqual(u.value.gaps, ['material']);
  const p = priceFor(g.engine, g.state, WORTH, UNPRICED, {});
  assert.equal(p.known, false);
  assert.equal(p.value, null);
  const person = Object.keys(json('ontology/dimensions/person.json').rows).sort()[0];
  const other = valuation(g.engine, g.state, person, {});
  assert.equal(other.value.known, false);
  assert.deepEqual(other.value.gaps, ['valuer_unregistered']);
  assert.throws(() => priceFor(g.engine, g.state, undefined, PRICED, {}), (e) => Object(e).code === 'E-DIM-REF-MISSING');
  assert.throws(() => priceFor(g.engine, g.state, OUTFIT.purpose, PRICED, {}), (e) => Object(e).code === 'E-DIM-REF-MISSING');
});

test('4 四角色分派：估值角色不随供给变；成交角色乘一次稀缺项 lookup(scarcityCurve, S ÷ (D × scarcityHorizonDays))，S 增大单调不升；未传供给不乘记缺口；term、gate、急售曲线如实未知；加一条用途行不改代码即可用', () => {
  const raw = rawWorld();
  const role = (r) => Object.keys(raw.vocabDoc.families.prole.entries).find((k) => k === r);
  raw.vocabDoc.families.puse.entries.puse_m1a_term = { ...PUSE[WORTH], role: role('prole_term') };
  raw.vocabDoc.families.puse.entries.puse_m1a_gate = { ...PUSE[WORTH], role: role('prole_gate') };
  raw.vocabDoc.families.puse.entries.puse_m1a_liq = { ...PUSE[TRADE], liquidationCurveKey: 'curve_m1a' };
  raw.vocabDoc.families.puse.entries.puse_m1a_worth_scarce = { ...PUSE[WORTH], includesScarcity: true };
  const g = mountKernel(raw, caps('m1a-route-'));
  const base = handBase(itemRows(raw)[PRICED], matRows(raw));
  const horizon = fixedUnits(VAL('scarcityHorizonDays'));
  const scarce = (s, d) => fixedCurveAt(VAL('scarcityCurve').map(([x, y]) => [fixedUnits(x), fixedUnits(y)]), fixedDivide(fixedUnits(s), fixedMultiply(fixedUnits(d), horizon)));
  const worth = priceFor(g.engine, g.state, WORTH, PRICED, { supply: 5, demandPerDay: 2 });
  assert.equal(worth.role, 'prole_worth');
  assert.equal(worth.value, fixedToNumber(base));
  assert.equal(priceFor(g.engine, g.state, WORTH, PRICED, { supply: 500, demandPerDay: 2 }).value, worth.value);
  const trade = priceFor(g.engine, g.state, TRADE, PRICED, { supply: 5, demandPerDay: 2 });
  assert.equal(trade.role, 'prole_trade');
  assert.equal(trade.value, fixedToNumber(fixedMultiply(base, scarce(5, 2))));
  assert.equal(fixedToNumber(product(trade.explain)), trade.value);
  let last = Infinity;
  for (const s of [0, 10, 30, 60, 120]) {
    const v = priceFor(g.engine, g.state, TRADE, PRICED, { supply: s, demandPerDay: 2 }).value;
    assert.ok(v <= last, `supply ${s}`);
    last = v;
  }
  const noSupply = priceFor(g.engine, g.state, TRADE, PRICED, {});
  assert.equal(noSupply.value, fixedToNumber(base));
  assert.ok(noSupply.gaps.includes('supply'));
  assert.ok(priceFor(g.engine, g.state, TRADE, PRICED, { supply: 5, demandPerDay: 0 }).gaps.includes('demandPerDay'));
  for (const code of ['puse_m1a_term', 'puse_m1a_gate', 'puse_m1a_liq']) {
    const f = priceFor(g.engine, g.state, code, PRICED, { supply: 5, demandPerDay: 2 });
    assert.equal(f.known, false, code);
    assert.equal(f.value, null, code);
    assert.equal(f.gaps.length, 1, code);
  }
  assert.equal(priceFor(g.engine, g.state, 'puse_m1a_worth_scarce', PRICED, { supply: 5, demandPerDay: 2 }).value, trade.value);
});

/** 个体名下新开一个批次账户（散货资源取起始物的一种），返回 {text, key}。 */
function lotAccount(g, holder, resource) {
  const r = runTransaction(g.engine, g.state, (tx) => openAccount(g.engine, g.state, holder, { kind: resource }, OUTFIT.purpose, tx));
  assert.equal(r.ok, true, JSON.stringify(r));
  return { text: r.value, key: r.value.split(ACCOUNT.sep)[3] };
}

test('5 costBasis：入账写、合并原值相加、拆分 floor(cb × 拆出 ÷ 原数量) 末份取差且两边之和等于原值、不带成本的货混入即未知；各拒绝码', async () => {
  const g = await init(express.Router(), { saveRoot: testTempRoot('m1a-lots-') });
  const a = spawn(g, 0);
  const resource = g.views.accountsOf(a).find((x) => x.key.startsWith(ACCOUNT.lotPrefix)).resource;
  const run = (legs) => runTransaction(g.engine, g.state, (tx) => post(g.engine, g.state, { legs, reason: OUTFIT.reason }, tx));
  const src = (qty) => ({ source: OUTFIT.source, resource, qty });
  const A = lotAccount(g, a, resource);
  assert.equal(run([src(10), { account: A.text, delta: 10, lot: { attrs: { costBasis: 100 } } }]).ok, true);
  assert.deepEqual(lotCostBasis(g.engine, g.state, A.text), { known: true, value: 100, gaps: [] });
  assert.equal(run([src(5), { account: A.text, delta: 5, lot: { attrs: { costBasis: 37 } } }]).ok, true);
  assert.equal(lotCostBasis(g.engine, g.state, A.text).value, 137);
  assert.equal(run([src(1), { account: A.text, delta: 1 }]).ok, true);
  assert.deepEqual(lotCostBasis(g.engine, g.state, A.text), { known: false, value: null, gaps: ['costBasis'] });
  // 拆分：10 件 cb 101，出 7（拆 3、拆 4），留 3。
  const B = lotAccount(g, a, resource);
  const C = lotAccount(g, a, resource);
  const D = lotAccount(g, a, resource);
  assert.equal(run([src(10), { account: B.text, delta: 10, lot: { attrs: { costBasis: 101 } } }]).ok, true);
  assert.equal(run([{ account: B.text, delta: -7 }, { account: C.text, delta: 3, lot: { splitFrom: B.key } }, { account: D.text, delta: 4, lot: { splitFrom: B.key } }]).ok, true);
  const cb = (x) => lotCostBasis(g.engine, g.state, x.text).value;
  assert.equal(cb(C), Math.floor((101 * 3) / 10));
  assert.equal(cb(D), Math.floor((101 * 4) / 10));
  assert.equal(cb(B), 101 - cb(C) - cb(D));
  assert.equal(cb(B) + cb(C) + cb(D), 101);
  // 合并：从 C 再拆 1 件并进 D（D 原值加拆出值）。
  const dBefore = cb(D);
  const cBefore = cb(C);
  assert.equal(run([{ account: C.text, delta: -1 }, { account: D.text, delta: 1, lot: { splitFrom: C.key } }]).ok, true);
  assert.equal(cb(D) - dBefore, Math.floor(cBefore / 3));
  assert.equal(cb(C) + cb(D), cBefore + dBefore);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 拒绝码（卷三乙 :287–:290）。
  const E = lotAccount(g, a, resource);
  assert.equal(run([{ account: B.text, delta: -1, lot: { attrs: {} } }, { account: E.text, delta: 1 }]).code, 'E-DIM-STRUCT-FIELD');
  assert.equal(run([src(1), { account: E.text, delta: 1, lot: { attrs: { qty: 1 } } }]).code, 'E-DIM-STRUCT-FIELD');
  assert.equal(run([src(1), { account: E.text, delta: 1, lot: { attrs: { costBasis: -1 } } }]).code, 'E-DIM-DOMAIN-RANGE');
  assert.equal(run([src(1), { account: E.text, delta: 1, lot: { attrs: { costBasis: 1 }, splitFrom: B.key } }]).code, 'E-DIM-STRUCT-FIELD');
  assert.equal(run([src(1), { account: E.text, delta: 1, lot: { splitFrom: B.key } }]).code, 'E-DIM-STRUCT-FIELD');
  assert.equal(run([{ account: B.text, delta: -1 }, { account: E.text, delta: 2, lot: { splitFrom: B.key } }, src(1)]).code, 'E-LEDGER-UNBALANCED');
  assert.equal(run([src(1), { account: E.text, delta: 1, lot: { splitFrom: '' } }]).code, 'E-DIM-ID-FORMAT');
});

test('6 开局起始物批次带 costBasis：估得出 = floor(估值角色的值 × 数量)，估不出即未知照常入账；补材料的测试副本里起始散货的成本按手算；存档读档复演摘要一致', async () => {
  // 真实世界：每个起始物批次，成本与 priceFor(costPurpose) 同口径（估不出即未知，入账照常）。
  const dir = testTempRoot('m1a-genesis-');
  const g = await init(express.Router(), { saveRoot: dir });
  const a = spawn(g, 0);
  const lots = g.views.accountsOf(a).filter((x) => x.key.startsWith(ACCOUNT.lotPrefix) || x.key.startsWith(ACCOUNT.instanceLotPrefix));
  assert.ok(lots.length > 0);
  for (const x of lots) {
    const item = VOCAB.resource.entries[x.resource][OUTFIT.resourceItemField];
    const subject = x.key.startsWith(ACCOUNT.instanceLotPrefix) ? x.key.slice(ACCOUNT.instanceLotPrefix.length) : item;
    const p = priceFor(g.engine, g.state, OUTFIT.costPurpose, { item: subject, qty: x.balance }, { scope: null });
    const c = lotCostBasis(g.engine, g.state, x.account);
    if (p.known) assert.equal(c.value, Number(fixedUnits(p.value) / fixedScale()), x.account);
    else assert.deepEqual(c, { known: false, value: null, gaps: ['costBasis'] }, x.account);
  }
  const saved = saveSlot(g);
  const r = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(r.saveDigest, saved.saveDigest);
  assert.deepEqual(r.state.stockLots, g.state.stockLots);
  // 测试副本：给 0 号来历的第一件散货起始物补材料（取有价物品的材料），开局后该批次成本 = floor(massKg × 聚合 × unitValue × n)。
  const raw = rawWorld();
  const g0 = mountKernel(clone(raw), caps('m1a-genesis-probe-'));
  const origin = dim(g0.engine, g0.state, 'person', spawn(g0, 0), OUTFIT.originDimension).value;
  const instanced = json('rules/tables/items.json').rows.find((r2) => r2.key === 'instancedComponents').value;
  const bulk = raw.vocabDoc.families.origin.entries[origin][OUTFIT.itemsField].find((x) => !(itemRows(raw)[x.item].classes || []).some((c) => instanced.includes(c)));
  assert.ok(bulk, 'origin 0 has a bulk starting item');
  itemRows(raw)[bulk.item].material = clone(itemRows(raw)[PRICED].material);
  const g1 = mountKernel(raw, caps('m1a-genesis-mat-'));
  const a1 = spawn(g1, 0);
  const res = Object.keys(VOCAB.resource.entries).find((k) => VOCAB.resource.entries[k][OUTFIT.resourceItemField] === bulk.item);
  const acct = g1.views.accountsOf(a1).find((x) => x.resource === res && x.key.startsWith(ACCOUNT.lotPrefix));
  const want = fixedMultiply(handBase(itemRows(raw)[bulk.item], matRows(raw)), fixedUnits(bulk.n)) / fixedScale();
  assert.deepEqual(lotCostBasis(g1.engine, g1.state, acct.account), { known: true, value: Number(want), gaps: [] });
});
