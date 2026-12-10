// ALIVE-1 PR-A 第 3 步单测：take 原语写者、动作 act_take_stock、候选、步速与往返、化身器具（接口稿 §4–§6；写码方自补，不作验收依据）。
// 真实引擎、真实事务，不 mock；期望值按规则手算（旁注），不抄仓库此刻的输出。数据夹具：raw-boot 在内存里改世界数据副本，仓库文件不动。
// 手算前提（P6–P12、数据行）：一件水 0.25 kg、水 1 kg/L；锅 3 L / 4.5 kg、陶罐 1.5 L / 2.25 kg（每件 min(⌊L ÷ 0.25⌋, ⌊kg ÷ 0.25⌋)）：锅 12、陶罐 6，化身 1 锅 + 2 罐 = 24 件；
// 取量速率 10 kg/min = 40 件/分钟；D = 4000 件/m3；含水层各 8,000 m3，河 2,384,304,000 m3；行走 82.02 m/min（species_human speedBase 82.02 × gaits.walk 1 × 行走能力 1 × 负重系数）。
import { fileURLToPath } from 'node:url';
import { ownerOfPlace } from '../support/governor-of-data.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { openAccount } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { moveSpeedOf, loadOf } from '../../server-plugin/rules/body/load.mjs';
import { localTrip } from '../../server-plugin/rules/travel/trip.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { express } from '../support/express.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { newcomerReserve, reserveLeft, homeKitReserve } from '../support/newcomer-reserve.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const STOCK = 'mat_water';
const METHOD = 'hmethod_draw_liquid';
const PRODUCT = 'res_water';
const clone = (v) => JSON.parse(JSON.stringify(v));

/** 选来历时本测试自己选中、服务端接受的落脚处（world 实例 → 地点 id）；选来历的落位效果把化身放到所选落脚处（_effects.json eff_place_avatar 的 to = slot.lodge）。 */
const LODGE = new WeakMap();
/** 选来历：place 槽取第 placeIdx 个出生地，落脚处取第一个被接受的（记进 LODGE）；返回化身 id。 */
function spawn(g, placeIdx, originIdx = 0) {
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  for (let lodge = 0; lodge < a.slots.lodge.length; lodge++) {
    const r = g.act({ act: a.act, slots: { species: 0, origin: originIdx, place: placeIdx, lodge } });
    if (r.ok) { LODGE.set(g, a.slots.lodge[lodge]); return Object.keys(g.state.created).find((id) => g.state.created[id].kind === 'person'); }
  }
  throw new Error(`no lodge accepted for place ${placeIdx}`);
}
async function boot(tag, placeIdx = 0, originIdx = 0) {
  const dir = root(tag);
  const g = await init(express.Router(), { saveRoot: dir });
  return { g, who: spawn(g, placeIdx, originIdx), dir };
}
const takeMenu = (g) => g.menu(null).affordances.find((a) => a.act === 'act_take_stock');
/** 菜单里与化身同一聚落的取用点（place 候选里统治组织相同的那一个）。 */
const pointOf = (g, who) => {
  const org = governorOf(g.engine, g.state, zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', who, 'pos').value)).org;
  return takeMenu(g).slots.point.find((p) => governorOf(g.engine, g.state, p)?.org === org);
};
const act = (g, point, minutes) => { const m = takeMenu(g); return g.act({ act: 'act_take_stock', slots: { point: m.slots.point.indexOf(point), stock: m.slots.stock.indexOf('mat_water'), method: 0 }, numbers: { minutes } }); };
const prop = (who, over = {}) => ({ effects: [{ op: 'take', actor: who, place: over.place, stock: STOCK, method: METHOD, effortMinutes: 1, ...over.p }] });
const pieces = (g, who) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === PRODUCT).reduce((s, a) => s + a.balance, 0);
const snap = (g) => JSON.stringify({ s: g.state, c: clockMinute(g.engine, g.state) });
const unitOf = (g, point) => dim(g.engine, g.state, 'place', point, 'accessStock').value;
const stockOf = (g, unit) => Object.values(g.state.accounts[unit].purpose_stock_reserve.res_mat_water).reduce((a, b) => a + Number(b), 0);
/** 手算往返分钟：⌈2 d ÷ 速度⌉，d 是起点到离它最近的足迹格的直线距离（米，cellM 1），去回速度都取 82.02（负重比低于 0.5，速度系数 1）。 */
function tripMinutes(pos, cells) {
  const d = Math.min(...cells.map((c) => Math.hypot(c.x - pos.x, c.y - pos.y)));
  const t = (2 * d) / 82.02;
  assert.ok(Math.abs(t - Math.round(t)) > 1e-6, '手算值离整数太近，换个前提');
  return Math.ceil(t);
}

test('1. 真实流程：选来历 → 菜单打水（候选 = 本聚落取用点 + 脚下存量单元 / 知道的取用点接着的材料与方法）：取 24 件（容器装满）、水源余数 24、时间 = 1 + 手算往返；再取被拒（装满）且状态不变；存读档复演 saveDigest 一致；守恒', async () => {
  const { g, who, dir } = await boot('take-flow-');
  const m = takeMenu(g);
  const withAccess = Object.keys(tableOfKindRows(g, 'place')).filter((id) => tableOfKindRows(g, 'place')[id].accessStock !== undefined).sort();
  // 李白 12-06 批（线 5 B3）：带 accessStock 的点只列人走得到一趟往返的——人所在聚落的；别的聚落的井不列（planTake 的 localTrip 本来就拒）。
  // 归属从 world/ 数据手算（governor-of-data.mjs#ownerOfPlace），开局人在白石镇（loc_bs），不调实现。
  const DATA_ROOT = fileURLToPath(new URL('../../', import.meta.url));
  const town = ownerOfPlace(DATA_ROOT, 'loc_bs');
  assert.ok(town !== null && g.menu(null).here.chain.includes('loc_bs'), '前提：开局人在白石镇');
  const local = withAccess.filter((id) => ownerOfPlace(DATA_ROOT, id) === town);
  const foreign = withAccess.filter((id) => !local.includes(id));
  assert.ok(local.length > 0 && foreign.length > 0, '前提：世界里既有本聚落的取用点，也有别的聚落的');
  // 取用对象与方法只按化身知道的、菜单列出的这几处取用点手算（主观知情：不知道的地方接着什么不列，亮圳 12-07 a 项方案一、李白 12-07 线 6 裁定）：
  // 带设施的点看它接的存量单元，脚下的镇地面看它装着的散装固体；材料须能取用（资源条目 material + 去处含 stockTake.sink），方法须做得了其中某个存量种类。
  const doc = g.engine.docData;
  const placeRow = (id) => tableOfKindRows(g, 'place')[id];
  const kinds = Object.entries(doc.vocabDoc.families.stock_kind.entries);
  const loose = (k) => doc.vocabDoc.families.matter.entries[k.matter]?.needsContainer === false;
  const tract = doc.tableDocs.gen.rows.find((r) => r.key === 'roleTract').value;
  const held = [...m.slots.point].flatMap((p) => {
    const row = placeRow(p);
    if (row.accessStock !== undefined) return kinds.filter(([, k]) => typeof placeRow(row.accessStock)[k.unitField] === 'string').map(([kind, k]) => ({ kind, material: placeRow(row.accessStock)[k.unitField] }));
    return (row.classes ?? []).includes(tract) ? kinds.filter(([, k]) => loose(k) && typeof row[k.unitField] === 'string').map(([kind, k]) => ({ kind, material: row[k.unitField] })) : [];
  });
  const { sink } = doc.tableDocs.economyLedger.rows.find((r) => r.key === 'stockTake').value;
  const res = doc.vocabDoc.families.resource.entries;
  const takeable = new Set(doc.tableDocs.economyResources.rows.filter((r) => res[r.key]?.material && (r.value.sinks ?? []).includes(sink)).map((r) => res[r.key].material));
  const stocks = [...new Set(held.map((h) => h.material).filter((x) => takeable.has(x)))];
  const methods = doc.tableDocs.harvestMethods.rows.filter((r) => r.value.stockKinds.some((k) => held.some((h) => h.kind === k)));
  assert.deepEqual([m.slots.point.length, m.slots.stock.length, m.slots.method.length], [local.length + 1, stocks.length, methods.length]);
  assert.deepEqual([...m.slots.stock].sort(), stocks.sort(), '取用对象 = 知道的这几处取用点接着的可取材料');
  // 带设施的本聚落取用点，另加人此刻站在其中的存量单元（开局落脚处所在的镇地面，有土、柴可取）。
  assert.deepEqual([...m.slots.point], [...local, 'loc_bs'].sort());
  assert.deepEqual(foreign.filter((id) => m.slots.point.includes(id)), [], '别的聚落的井不得出现在菜单里');
  // 李白 12-06 批 G：取用对象与取用法按代号序精确列出——水，另加地表的橡木柴、陶土；取水法，另加挖掘、拾柴。
  // 线 2（#126）的农田作物燕麦籽粒（stk_crop，mat_oat）与收割法 hmethod_reap：开局落脚的白石镇没有粮田，外村的农田开局时一概未知（主观知情，
  // 亮圳 12-07 a 项方案一、李白 12-07 批），所以开局菜单不列；走到有粮田的地方才列（见文件末「走到粮田」一条）。严格等值，不放宽。
  assert.deepEqual([...m.slots.stock], ['mat_oak', 'mat_potter_clay', STOCK]);
  assert.deepEqual([...m.slots.method], [METHOD, 'hmethod_excavate', 'hmethod_gather_wood']);
  assert.deepEqual({ ...m.numbers.minutes }, { min: 1, max: 480, unit: 'minute' });
  const point = pointOf(g, who);
  assert.equal(point, 'bld_well_bs');
  const pos = dim(g.engine, g.state, 'person', who, 'pos').value;
  const t0 = clockMinute(g.engine, g.state);
  const r = act(g, point, 1);
  assert.equal(r.ok, true, JSON.stringify(r));
  // 取量：min(8000×4000 件可取, 1 分钟 × 10 kg ÷ 0.25 kg = 40 件, 容器 12 + 6 + 6 = 24 件) = 24。
  assert.equal(pieces(g, who), 6000);
  const trip = tripMinutes(pos, g.engine.bake.footprints.cellsOf(point));
  assert.equal(r.advancedMinutes, 1 + trip, '时间 = 投入 1 分钟 + 往返');
  assert.equal(clockMinute(g.engine, g.state) - t0, 1 + trip);
  const unit = unitOf(g, point);
  assert.equal(g.state.stockRemainders[unit][PRODUCT], '0', '水按毫升 1:1 扣水源，没有余数');
  assert.equal(stockOf(g, unit), 8000000000 - 6000, '取多少毫升扣多少毫升');
  for (const other of ['loc_water_aquifer_liquan', 'loc_water_aquifer_sangban', 'loc_water_aquifer_weiting', 'loc_water_aquifer_yupo', 'loc_water_river_dahe']) assert.equal(g.state.stockRemainders[other], undefined, `${other} 没被动过`);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 装满后再取：容器没地方 E-ACT-PRECONDITION，状态不变。
  const before = snap(g);
  const again = act(g, point, 1);
  assert.deepEqual([again.ok, again.code], [false, 'E-ACT-PRECONDITION']);
  assert.equal(snap(g), before);
  const saved = saveSlot(g);
  const rep = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(rep.saveDigest, saved.saveDigest);
  assert.equal(rep.state.stockRemainders[unit][PRODUCT], '0');
});

/** 世界里某 kind 的数据行（来自引擎登记的表）。 */
function tableOfKindRows(g, kind) { return g.engine.registry.tables.get(kind).rows; }

test('2. 五处水源与河湾：每个聚落的化身从自己那口井（河湾从码头取河水）取 24 件，只有自己那一处水源有余数 24，其余不动；河湾的水是大河的账', async () => {
  const wells = { 0: 'bld_well_bs', 1: 'bld_well_liquan', 2: 'bld_well_sangban', 3: 'bld_well_weiting', 4: 'bld_well_yupo', 5: 'loc_hw_dock' };
  for (const [idx, point] of Object.entries(wells)) {
    const { g, who } = await boot(`take-src-${idx}-`, Number(idx));
    assert.equal(pointOf(g, who), point);
    const r = act(g, point, 1);
    assert.equal(r.ok, true, `${point} ${JSON.stringify(r)}`);
    assert.equal(pieces(g, who), 6000);
    const unit = unitOf(g, point);
    const touched = Object.keys(g.state.stockRemainders);
    assert.deepEqual(touched, [unit], `${point}: 只有 ${unit} 记了余数`);
    assert.equal(g.state.stockRemainders[unit][PRODUCT], '0');
    assert.equal(r.advancedMinutes >= 1 + (idx === '5' ? 0 : 1), true);
    if (idx === '5') assert.equal(unit, 'loc_water_river_dahe');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  }
});

test('3. 直接提案同样走 take：跨聚落（在白石取桑坂的井）被拒 E-ACT-PRECONDITION，状态不变；传 intent 或 spot、投入分钟 0 被拒 E-EFF-PARAM；投入加往返超上限被拒 E-ACT-PRECONDITION；没有的方法与不是存量的材料被拒', async () => {
  const { g, who } = await boot('take-reject-');
  const before = snap(g);
  const code = (p) => { const r = g.submitProposal(p); assert.equal(snap(g), before, JSON.stringify(p)); return r.code; };
  assert.equal(code(prop(who, { place: 'bld_well_sangban' })), 'E-ACT-PRECONDITION', '跨聚落');
  assert.equal(code(prop(who, { place: 'loc_hw_dock' })), 'E-ACT-PRECONDITION', '河湾码头在另一聚落');
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { intent: { parts: [] } } })), 'E-EFF-PARAM');
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { spot: null } })), 'E-EFF-PARAM');
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { effortMinutes: 0 } })), 'E-EFF-PARAM');
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { effortMinutes: 1441 } })), 'E-ACT-PRECONDITION', '投入本身就超过各类别最大值 1440：世界内原因');
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { method: 'hmethod_nonexistent' } })), 'E-DIM-REF-MISSING');
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { stock: 'species_chicken' } })), 'E-ACT-PRECONDITION', '这口井没有这个存量');
  assert.equal(code(prop(who, { place: 'loc_bs' })), 'E-ACT-PRECONDITION', '本身不是存量单元也没有 accessStock 的地点');
  // 直接填存量单元：化身不在那里（在白石，水层是地下的存量单元）被拒；
  assert.equal(code(prop(who, { place: 'loc_water_aquifer_bs' })), 'E-ACT-PRECONDITION');
  // 直接提案的总时间（投入 + 手算往返）上限 1440：多一分钟拒绝，恰好等于就成功；提案自带的 maxMinutes 收紧上限，放宽到 1440 以上是参数错。
  const trip = tripMinutes(dim(g.engine, g.state, 'person', who, 'pos').value, g.engine.bake.footprints.cellsOf('bld_well_bs'));
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { effortMinutes: 1441 - trip } })), 'E-ACT-PRECONDITION', '总时间超 1440');
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { effortMinutes: 1, maxMinutes: trip } })), 'E-ACT-PRECONDITION', '自带上限不够走这趟');
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { maxMinutes: 1441 } })), 'E-EFF-PARAM');
  assert.equal(g.submitProposal(prop(who, { place: 'bld_well_bs', p: { effortMinutes: 1440 - trip } })).ok, true);
  assert.equal(pieces(g, who), 6000);
});

test('4. 同一提案连续两个 take：第二个按本事务的最新状态重算，容器已满即整笔拒绝（不超装、不超取），第一个也不落地，时间也不推进', async () => {
  const { g, who } = await boot('take-two-');
  const before = snap(g);
  const r = g.submitProposal({ effects: [prop(who, { place: 'bld_well_bs' }).effects[0], prop(who, { place: 'bld_well_bs' }).effects[0]] });
  assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, 'E-ACT-PRECONDITION', 0]);
  assert.equal(snap(g), before, '整笔回滚：件数、余数、时钟都没动');
  // 对照：单个 take 同一状态下成功，取 24 件。
  assert.equal(g.submitProposal(prop(who, { place: 'bld_well_bs' })).ok, true);
  assert.equal(pieces(g, who), 6000);
  // 还剩地方、但不够原计划：副本里速率改成 4 kg/min，1 分钟取 16 件（4 ÷ 0.25）；两个 take 各计划 16 件，第二个写入时只剩 24 − 16 = 8 件的地方，整笔拒绝。
  const g2 = bootRaw((raw) => { raw.tableDocs.harvestMethods.rows[0].value.rateKgPerMinute = 4; }, root('take-two-part-'));
  const who2 = spawn(g2, 0);
  const before2 = snap(g2);
  const one = prop(who2, { place: 'bld_well_bs' }).effects[0];
  const r2 = g2.submitProposal({ effects: [one, one] });
  assert.deepEqual([r2.ok, r2.code, r2.advancedMinutes], [false, 'E-ACT-PRECONDITION', 0]);
  assert.equal(snap(g2), before2, '整笔回滚');
  assert.equal(g2.submitProposal({ effects: [one] }).ok, true);
  assert.equal(pieces(g2, who2), 4000, '前提：单个 take 取 4000 件，之后还剩 2000 件的地方');
  // 写入阶段才发现不够：解析按提案时的状态各算 24，所以两个都过解析；证明靠上面整笔拒绝而不是解析拒绝（件数与时间同源，见 resource-field.mjs 文件头）。
});

test('5. 带背包的出身：布袋盛不了液体（holdsLiquid 假）被跳过不报错，容量仍是 24 件；没有 holdsLiquid 的容器行同样跳过', async () => {
  const g0 = await init(express.Router(), { saveRoot: root('take-bag0-') });
  const cands = g0.menu(null).affordances[0].slots.origin;
  const ents = Object(Object(g0.engine.vocab).families).origin.entries;
  const idx = cands.findIndex((c) => (ents[dim(g0.engine, g0.state, 'person', c, 'origin').value].startingItems || []).some((s) => s.item === 'item_bag'));
  assert.ok(idx >= 0, '数据里有带背包的出身');
  const { g, who } = await boot('take-bag-', 0, idx);
  assert.ok(accountsOf(g.engine, g.state, who).some((a) => a.resource === 'res_bag'));
  assert.equal(g.submitProposal(prop(who, { place: 'bld_well_bs' })).ok, true);
  assert.equal(pieces(g, who), 6000, '背包不算盛水容量');
});

test('6. 缺容器数据：用到的字段（maxLoadKg）读不到即 E-DIM-UNKNOWN-READ，不跳过这件容器；步态缺 drivenBy、缺行走能力同样报读不到；状态都不变', async () => {
  const cases = [
    { name: '罐缺 maxLoadKg', f: (/** @type {any} */ raw) => { delete tableOfKind(raw, 'item').rows.item_clay_pot.maxLoadKg; } },
    { name: '锅缺 volumeCapacity', f: (/** @type {any} */ raw) => { delete tableOfKind(raw, 'item').rows.item_cooking_pot.volumeCapacity; } },
    { name: '行走步态缺 drivenBy', f: (/** @type {any} */ raw) => { delete raw.vocabDoc.families.gait.entries.gait_walk.drivenBy; } },
  ];
  for (const { name, f } of cases) {
    const g = bootRaw(f, root('take-bad-'));
    const who = spawn(g, 0);
    const before = snap(g);
    const r = g.submitProposal(prop(who, { place: 'bld_well_bs' }));
    assert.deepEqual([name, r.ok, r.code], [name, false, 'E-DIM-UNKNOWN-READ']);
    assert.equal(snap(g), before, name);
  }
});

test('7. 没实现的存量种类：条目 taker 空或没有物态，拒绝 E-ACT-PRECONDITION 带世界内原因；方法行引用没登记的种类由数据校验拒绝，状态不变；按条目与行的数据判，不按水或资源 id', async () => {
  const cases = [
    { name: '种类条目没有取法', f: (/** @type {any} */ raw) => { raw.vocabDoc.families.stock_kind.entries.stk_liquid.taker = null; } },
    { name: '方法行引用没登记的种类（数据校验拒绝）', want: 'E-DIM-DOMAIN-RANGE', f: (/** @type {any} */ raw) => { raw.tableDocs.harvestMethods.rows[0].value.stockKinds = ['stk_other']; } },
    { name: '种类条目没有物态', f: (/** @type {any} */ raw) => { raw.vocabDoc.families.stock_kind.entries.stk_liquid.matter = null; } },
  ];
  for (const { name, f, want = 'E-ACT-PRECONDITION' } of cases) {
    const g = bootRaw(f, root('take-kind-'));
    const who = spawn(g, 0);
    const before = snap(g);
    const r = g.submitProposal(prop(who, { place: 'bld_well_bs' }));
    assert.deepEqual([name, r.ok, r.code], [name, false, want]);
    assert.equal(snap(g), before, name);
  }
});

test('8. moveSpeedOf 手算：空载 82.02 m/min（负重比 0.2077 < 0.5，系数 1）；回程多带 11 kg 时比值 (4.725+11)÷22.7483=0.6913，系数 = 1 − (0.6913−0.5)÷0.5×0.3 = 0.8852，速度 72.61；负重压到 2 倍以上走不动（0）；读不到即未知', async () => {
  const { g, who } = await boot('take-speed-');
  const load = loadOf(g.engine, g.state, who);
  assert.equal(load.carriedKg.value, 4.725, '衣 + 锅 1.5 + 陶罐 0.6 × 2 + 手杖与口粮的质量');
  // 手算（每步截到第四位）：开局已成年（D8 开局年龄进一），成长系数 1，体重 71.437；承载曲线 (70, 25)→(500, 95) 得 25 + 1.437 × 70 ÷ 430 = 25.2339；力量 9.0158 折 0.9015；乘积 22.7483。
  assert.equal(load.loadCapacityKg.value, 22.7483);
  assert.equal(moveSpeedOf(g.engine, g.state, who, 'gait_walk').value, 82.02);
  const ratio = (4.725 + 11) / 22.7483;
  const want = 82.02 * (1 - ((ratio - 0.5) / 0.5) * 0.3);
  const loaded = moveSpeedOf(g.engine, g.state, who, 'gait_walk', { extraKg: 11 });
  assert.ok(Math.abs(loaded.value - want) < 0.01, `${loaded.value} vs ${want}`);
  assert.equal(moveSpeedOf(g.engine, g.state, who, 'gait_walk', { extraKg: 100 }).value, 0);
  assert.equal(moveSpeedOf(g.engine, g.state, who, 'gait_fly').value, 0, '人类不会飞（gaits.fly 为空）：确知的 0');
  const unknown = moveSpeedOf(g.engine, g.state, who, 'gait_swim');
  assert.deepEqual([unknown.known, unknown.value], [false, null], '步态条目没有 drivenBy：未知，不拿 1 顶替');
  assert.throws(() => moveSpeedOf(g.engine, g.state, who, 'gait_walk', { extraKg: -1 }), { code: 'E-EFF-PARAM' });
});

test('9. localTrip：同一聚落内往返 = ⌈2 d ÷ 82.02⌉（手算）；已在取用点里为 0；无主或跨聚落 E-ACT-PRECONDITION；负重走不动被拒；返回的是分钟整数', async () => {
  const { g, who } = await boot('take-trip-');
  const pos = dim(g.engine, g.state, 'person', who, 'pos').value;
  const cells = g.engine.bake.footprints.cellsOf('bld_well_bs');
  assert.equal(localTrip(g.engine, g.state, { subject: who, place: 'bld_well_bs', returnExtraKg: 6 }), tripMinutes(pos, cells));
  assert.equal(localTrip(g.engine, g.state, { subject: who, place: LODGE.get(g), returnExtraKg: 6 }), 0, '化身就在选定的落脚建筑里：距离按 0');
  assert.throws(() => localTrip(g.engine, g.state, { subject: who, place: 'bld_well_sangban', returnExtraKg: 6 }), { code: 'E-ACT-PRECONDITION' });
  assert.throws(() => localTrip(g.engine, g.state, { subject: who, place: 'loc_world', returnExtraKg: 6 }), { code: 'E-ACT-PRECONDITION' }, '世界根没有统治组织');
  assert.throws(() => localTrip(g.engine, g.state, { subject: who, place: 'bld_well_bs', returnExtraKg: 100 }), { code: 'E-ACT-PRECONDITION' }, '回程 100 kg 走不动');
});

test('10. 化身器具走通用起始物流程：1 锅 + 2 陶罐记在化身名下（实例批次各 1 件），不按出身分；起始物账目守恒（src_genesis 累计 = 外来者储备 + 住处器具储备）', async () => {
  const g0 = await init(express.Router(), { saveRoot: root('take-kit0-') });
  const n = g0.menu(null).affordances[0].slots.origin.length;
  for (const originIdx of [0, 1, Math.floor(n / 2), n - 1]) {
    const { g, who } = await boot(`take-kit-${originIdx}-`, 0, originIdx);
    const held = accountsOf(g.engine, g.state, who);
    assert.equal(held.filter((a) => a.resource === 'res_cooking_pot').reduce((s, a) => s + a.balance, 0), 1, `origin ${originIdx}`);
    assert.equal(held.filter((a) => a.resource === 'res_clay_pot').reduce((s, a) => s + a.balance, 0), 2);
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
    // 开局来源只在第 0 日存未物化储备（李白 12-01 裁定 msg_a03e2621465d；12-02 批甲）：累计 = 外来者储备（化身那份从中划拨）+ 全部住处器具储备（住处份数 × 每份件数，从人物表与 starter_kit 推）。
    const R = newcomerReserve();
    const home = homeKitReserve();
    assert.ok(home.res_cooking_pot > 0 && home.res_clay_pot > 0);
    assert.equal(Number(g.state.ledgerTotals.res_cooking_pot.src_genesis.cumulative), R.res_cooking_pot + home.res_cooking_pot);
    assert.equal(Number(g.state.ledgerTotals.res_clay_pot.src_genesis.cumulative), R.res_clay_pot + home.res_clay_pot);
    assert.equal(reserveLeft(g.state, 'res_cooking_pot'), R.res_cooking_pot - 1);
    assert.equal(reserveLeft(g.state, 'res_clay_pot'), R.res_clay_pot - 2);
  }
});

test('11. 回程带水重：副本里把速度曲线改陡（负重比 0.25 到 0.5 之间系数从 1 降到 0.5），24 件水 6 kg 使回程变慢；往返分钟 = ⌈d÷82.02 + d÷v回⌉，v回 = 82.02 × 回程系数（手算），比去回同速多一分钟', async () => {
  const g = bootRaw((raw) => { raw.tableDocs.body.rows.find((r) => r.key === 'carry').value.speedCurve = [[0, 1], [0.25, 1], [0.5, 0.5], [2, 0]]; }, root('take-heavy-'));
  const who = spawn(g, 0);
  const pos = dim(g.engine, g.state, 'person', who, 'pos').value;
  const cells = g.engine.bake.footprints.cellsOf('bld_well_bs');
  const d = Math.min(...cells.map((c) => Math.hypot(c.x - pos.x, c.y - pos.y)));
  // 去程比值 4.725 ÷ 22.7483 = 0.2077 < 0.25，系数 1；回程 (4.725 + 24 × 0.25) ÷ 22.7483 = 0.4715，系数 = 1 − (0.4715 − 0.25) ÷ 0.25 × 0.5 = 0.557。
  const back = 82.02 * (1 - ((10.725 / 22.7483 - 0.25) / 0.25) * 0.5);
  const t = d / 82.02 + d / back;
  assert.ok(Math.abs(t - Math.round(t)) > 1e-3, '手算值离整数太近，换个前提');
  assert.ok(Math.ceil(t) > Math.ceil((2 * d) / 82.02), '前提：回程变慢使整分钟数比同速多');
  const r = g.submitProposal(prop(who, { place: 'bld_well_bs' }));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.advancedMinutes, 1 + Math.ceil(t));
});

test('12. 转走的容器不再盛水：经 transfer 原语把锅、罐的实例批次转给别人（名下余额归 0、账户键还在），能装的件数按剩下的容器手算（锅 12、罐各 6）；全部转走后打水被拒 E-ACT-PRECONDITION，状态不变', async () => {
  const POT = 'res_cooking_pot';
  const JAR = 'res_clay_pot';
  for (const { gone, want } of [{ gone: [POT], want: 3000 }, { gone: [JAR], want: 4500 }, { gone: [POT, JAR], want: 1500 }, { gone: [POT, JAR, JAR], want: 0 }]) {
    const { g, who } = await boot(`take-moved-${gone.length}-${want}-`);
    // 移交实物要同处（ALIVE-1，李白 12-01 批乙6）：挑一个已落地的真实居民，用正式 move 走到化身这里。
    const other = [...g.engine.registry.idIndex].find(([id, k]) => k === 'person' && id !== who && g.state.created[id]?.props?.pos !== undefined)[0];
    const joined = g.submitProposal({ effects: [{ op: 'move', subject: other, to: g.menu(null).here.place }] });
    assert.equal(joined.ok, true, JSON.stringify(joined));
    for (const res of gone) {
      const from = accountsOf(g.engine, g.state, who).find((a) => a.resource === res && a.balance === 1);
      let to = '';
      const opened = runTransaction(g.engine, g.state, (tx) => { to = openAccount(g.engine, g.state, other, { kind: res, key: from.key }, from.purpose, tx); });
      assert.equal(opened.ok, true, JSON.stringify(opened));
      const moved = g.submitProposal({ effects: [{ op: 'transfer', from: from.account, to, qty: 1 }] });
      assert.equal(moved.ok, true, JSON.stringify(moved));
      assert.equal(accountsOf(g.engine, g.state, who).find((a) => a.account === from.account).balance, 0, '前提：余额归 0，账户键还在');
    }
    const before = snap(g);
    const r = g.submitProposal(prop(who, { place: 'bld_well_bs' }));
    if (want === 0) {
      assert.deepEqual([r.ok, r.code], [false, 'E-ACT-PRECONDITION']);
      assert.equal(snap(g), before);
    } else {
      assert.equal(r.ok, true, JSON.stringify(r));
      assert.equal(pieces(g, who), want, `转走 ${gone.join('、')}`);
    }
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  }
});

test('走到粮田：化身经真实的 move 落到有粮田的地方，菜单的取用对象与取用法里才出现燕麦籽粒与收割法（主观知情：亲到才知道）', async () => {
  const { g, who } = await boot('take-field-');
  const before = takeMenu(g);
  assert.equal(before.slots.stock.includes('mat_oat') || before.slots.method.includes('hmethod_reap'), false, '前提：开局在白石镇，菜单里没有燕麦与收割');
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: who, to: 'loc_hw_fields' }] }).ok, true);
  const m = takeMenu(g);
  assert.equal(m.slots.stock.filter((x) => x === 'mat_oat').length, 1, '取用对象里出现燕麦籽粒');
  assert.equal(m.slots.method.filter((x) => x === 'hmethod_reap').length, 1, '取用法里出现收割');
});
