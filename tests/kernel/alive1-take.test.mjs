// ALIVE-1 PR-A 第 3 步单测：take 原语写者、动作 act_take_stock、候选、步速与往返、化身器具（接口稿 §4–§6；写码方自补，不作验收依据）。
// 真实引擎、真实事务，不 mock；期望值按规则手算（旁注），不抄仓库此刻的输出。数据夹具：raw-boot 在内存里改世界数据副本，仓库文件不动。
// 手算前提（P6–P12、数据行）：一件水 0.25 kg、水 1 kg/L；锅 3 L / 4.5 kg、陶罐 1.5 L / 2.25 kg（每件 min(⌊L ÷ 0.25⌋, ⌊kg ÷ 0.25⌋)）：锅 12、陶罐 6，化身 1 锅 + 2 罐 = 24 件；
// 取量速率 10 kg/min = 40 件/分钟；D = 4000 件/m3；含水层各 8,000 m3，河 2,384,304,000 m3；行走 82.02 m/min（species_human speedBase 82.02 × gaits.walk 1 × 行走能力 1 × 负重系数）。
// 取用必须到场（李白 12-11 收口三裁定 a，依亮圳 11-30 授权改准）：要打水先用真实的步行原语走到井边（花真实的步行分钟），取用只花投入的分钟；人不在跟前直接取一律被拒。
import { fileURLToPath } from 'node:url';
import { ownerOfPlace } from '../support/governor-of-data.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { holdersOf } from '../../server-plugin/rules/social/holdings.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { moveSpeedOf, loadOf } from '../../server-plugin/rules/body/load.mjs';
import { localWalk } from '../../server-plugin/rules/travel/trip.mjs';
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
/** 菜单此刻列出的、带取用设施的取用点（人就在跟前才列；脚下没有任何可取的东西时取用动作不在菜单里，即空）。 */
const pointOf = (g) => (takeMenu(g)?.slots.point ?? []).filter((p) => tableOfKindRows(g, 'place')[p].accessStock !== undefined);
/** 用真实的步行原语走到 place（花真实的步行分钟）；返回走了几分钟。 */
const walkTo = (g, who, place) => { const r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place }] }); assert.equal(r.ok, true, `${place} ${JSON.stringify(r)}`); return r.advancedMinutes; };
/** 人不在取用点跟前（菜单没列它）就走过去，已在跟前不走；返回走了几分钟。 */
const goTo = (g, who, point) => (pointOf(g).includes(point) ? 0 : walkTo(g, who, point));
const act = (g, point, minutes) => { const m = takeMenu(g); return g.act({ act: 'act_take_stock', slots: { point: m.slots.point.indexOf(point), stock: m.slots.stock.indexOf('mat_water'), method: 0 }, numbers: { minutes } }); };
const prop = (who, over = {}) => ({ effects: [{ op: 'take', actor: who, place: over.place, stock: STOCK, method: METHOD, effortMinutes: 1, ...over.p }] });
const pieces = (g, who) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === PRODUCT).reduce((s, a) => s + a.balance, 0);
const snap = (g) => JSON.stringify({ s: g.state, c: clockMinute(g.engine, g.state) });
const unitOf = (g, point) => dim(g.engine, g.state, 'place', point, 'accessStock').value;
const stockOf = (g, unit) => Object.values(g.state.accounts[unit].purpose_stock_reserve.res_mat_water).reduce((a, b) => a + Number(b), 0);
/** 手算单程步行分钟：⌈d ÷ 速度⌉，d 是起点到离它最近的足迹格的直线距离（米，cellM 1），速度取 82.02（负重比低于 0.5，速度系数 1）。 */
function walkMinutesTo(pos, cells, speed = 82.02) {
  const d = Math.min(...cells.map((c) => Math.hypot(c.x - pos.x, c.y - pos.y)));
  const t = d / speed;
  assert.ok(Math.abs(t - Math.round(t)) > 1e-6, '手算值离整数太近，换个前提');
  return Math.ceil(t);
}

test('1. 真实流程：选来历 → 走到井边 → 菜单打水（取用点候选 = 人在跟前的取用设施 + 脚下存量单元；取用对象与方法 = 知道的取用点接着的材料与方法）：取 24 件（容器装满）、水源余数 24、时间 = 手算单程步行 + 投入 1 分钟；再取被拒（装满）且状态不变；存读档复演 saveDigest 一致；守恒', async () => {
  const { g, who, dir } = await boot('take-flow-');
  const m = takeMenu(g);
  const withAccess = Object.keys(tableOfKindRows(g, 'place')).filter((id) => tableOfKindRows(g, 'place')[id].accessStock !== undefined).sort();
  // 李白 12-06 批（线 5 B3）、12-11 收口三裁定 a：带 accessStock 的点只列人就在跟前的；本聚落的井人没走到也不列，别的聚落的井更不列（planTake 以不在场拒）。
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
  // 收口四（李白 12-13 批）：取用对象、方法与取用点联动，只列人此刻所在的取用点真有、做得了的；人还在落脚处，此处取用点只有脚下的镇地面（井没走到，井水与取水法不列）。
  const knownPoints = ['loc_bs'];
  const held = knownPoints.flatMap((p) => {
    const row = placeRow(p);
    if (row.accessStock !== undefined) return kinds.filter(([, k]) => typeof placeRow(row.accessStock)[k.unitField] === 'string').map(([kind, k]) => ({ kind, material: placeRow(row.accessStock)[k.unitField] }));
    return (row.classes ?? []).includes(tract) ? kinds.filter(([, k]) => loose(k) && typeof row[k.unitField] === 'string').map(([kind, k]) => ({ kind, material: row[k.unitField] })) : [];
  });
  const { sink } = doc.tableDocs.economyLedger.rows.find((r) => r.key === 'stockTake').value;
  const res = doc.vocabDoc.families.resource.entries;
  const takeable = new Set(doc.tableDocs.economyResources.rows.filter((r) => res[r.key]?.material && (r.value.sinks ?? []).includes(sink)).map((r) => res[r.key].material));
  const stocks = [...new Set(held.map((h) => h.material).filter((x) => takeable.has(x)))];
  const methods = doc.tableDocs.harvestMethods.rows.filter((r) => r.value.stockKinds.some((k) => held.some((h) => h.kind === k)));
  assert.deepEqual([m.slots.stock.length, m.slots.method.length], [stocks.length, methods.length]);
  assert.deepEqual([...m.slots.stock].sort(), stocks.sort(), '取用对象 = 此处取用点接着的可取材料');
  // 人还在落脚处：取用点候选只有人此刻站在其中的存量单元（镇地面，有土、柴可取）；本聚落的井没走到不列，别的聚落的井不列。
  assert.deepEqual([...m.slots.point], ['loc_bs']);
  assert.deepEqual(local.filter((id) => m.slots.point.includes(id)), [], '没走到跟前的井不得出现在菜单里');
  assert.deepEqual(foreign.filter((id) => m.slots.point.includes(id)), [], '别的聚落的井不得出现在菜单里');
  // 李白 12-06 批 G、收口四（李白 12-13 批）：取用对象与取用法按代号序精确列出——脚下地表的橡木柴、陶土；挖掘、拾柴。水与取水法要走到井边才列（见下）。
  // 线 2（#126）的农田作物燕麦籽粒（stk_crop，mat_oat）与收割法 hmethod_reap：开局落脚的白石镇没有粮田，外村的农田开局时一概未知（主观知情，
  // 亮圳 12-07 a 项方案一、李白 12-07 批），所以开局菜单不列；走到有粮田的地方才列（见文件末「走到粮田」一条）。严格等值，不放宽。
  assert.deepEqual([...m.slots.stock], ['mat_oak', 'mat_potter_clay']);
  assert.deepEqual([...m.slots.method], ['hmethod_excavate', 'hmethod_gather_wood']);
  assert.deepEqual({ ...m.numbers.minutes }, { min: 1, max: 480, unit: 'minute' });
  const point = 'bld_well_bs';
  assert.ok(local.includes(point), '前提：白石镇的井是本聚落带设施的取用点');
  const pos = dim(g.engine, g.state, 'person', who, 'pos').value;
  const t0 = clockMinute(g.engine, g.state);
  // 走到井边：真实步行，分钟 = 手算单程；到了菜单才列这口井（连同脚下的镇地面），别处的井仍不列。
  const walked = walkTo(g, who, point);
  assert.equal(walked, walkMinutesTo(pos, g.engine.bake.footprints.cellsOf(point)), '步行时间 = 手算单程');
  assert.deepEqual([...takeMenu(g).slots.point], [point, 'loc_bs']);
  assert.deepEqual(pointOf(g), [point]);
  // 到了井边：水与取水法才出现，连同脚下镇地面的柴、土。
  assert.deepEqual([...takeMenu(g).slots.stock], ['mat_oak', 'mat_potter_clay', STOCK]);
  assert.deepEqual([...takeMenu(g).slots.method], [METHOD, 'hmethod_excavate', 'hmethod_gather_wood']);
  const r = act(g, point, 1);
  assert.equal(r.ok, true, JSON.stringify(r));
  // 取量：min(8000×4000 件可取, 1 分钟 × 10 kg ÷ 0.25 kg = 40 件, 容器 12 + 6 + 6 = 24 件) = 24。
  assert.equal(pieces(g, who), 6000);
  assert.equal(r.advancedMinutes, 1, '取用时间 = 投入 1 分钟（人已在井边，不含走路）');
  assert.equal(clockMinute(g.engine, g.state) - t0, walked + 1, '总时间 = 步行 + 投入');
  const unit = unitOf(g, point);
  assert.equal(g.state.stockRemainders[unit][PRODUCT], '0', '水按毫升 1:1 扣水源，没有余数');
  assert.equal(stockOf(g, unit), 8000000000 - 6000, '取多少毫升扣多少毫升');
  for (const other of ['loc_water_aquifer_liquan', 'loc_water_aquifer_sangban', 'loc_water_aquifer_weiting', 'loc_water_aquifer_yupo', 'loc_water_river_dahe']) assert.equal(g.state.stockRemainders[other], undefined, `${other} 没被动过`);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 装满后再取：容器没地方 E-ACT-PRECONDITION，状态不变。
  // 收口四（李白 12-13 批）：容器满了，取水不进可执行菜单，「此刻做不了」里带取用写者的原因；同一件事直接交取用写者，照原样被拒。
  assert.equal(takeMenu(g)?.slots.stock.includes(STOCK) ?? false, false, '装满后取水不进可执行菜单');
  assert.ok(g.menu(null).unavailable.some((u) => u.act === 'act_take_stock' && u.facts.reason === 'why_no_container'), JSON.stringify(g.menu(null).unavailable));
  const before = snap(g);
  const again = g.submitProposal(prop(who, { place: point }));
  assert.deepEqual([again.ok, again.code], [false, 'E-ACT-PRECONDITION']);
  assert.equal(snap(g), before);
  const saved = saveSlot(g);
  const rep = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(rep.saveDigest, saved.saveDigest);
  assert.equal(rep.state.stockRemainders[unit][PRODUCT], '0');
});

/** 世界里某 kind 的数据行（来自引擎登记的表）。 */
function tableOfKindRows(g, kind) { return g.engine.registry.tables.get(kind).rows; }

test('2. 五处水源与河湾：每个聚落的化身走到自己那口井（河湾走到码头取河水）取 24 件，只有自己那一处水源有余数 24，其余不动；河湾的水是大河的账', async () => {
  const wells = { 0: 'bld_well_bs', 1: 'bld_well_liquan', 2: 'bld_well_sangban', 3: 'bld_well_weiting', 4: 'bld_well_yupo', 5: 'loc_hw_dock' };
  for (const [idx, point] of Object.entries(wells)) {
    const { g, who } = await boot(`take-src-${idx}-`, Number(idx));
    // 走到跟前菜单才列这个取用点，且带设施的候选只有它（人在哪口井边就只列哪口）。
    const walked = goTo(g, who, point);
    assert.deepEqual(pointOf(g), [point]);
    const r = act(g, point, 1);
    assert.equal(r.ok, true, `${point} ${JSON.stringify(r)}`);
    assert.equal(r.advancedMinutes, 1, '取用只花投入的 1 分钟');
    assert.equal(pieces(g, who), 6000);
    const unit = unitOf(g, point);
    const touched = Object.keys(g.state.stockRemainders);
    assert.deepEqual(touched, [unit], `${point}: 只有 ${unit} 记了余数`);
    assert.equal(g.state.stockRemainders[unit][PRODUCT], '0');
    assert.equal(walked + r.advancedMinutes >= 1 + (idx === '5' ? 0 : 1), true, '步行 + 取用的总时间');
    if (idx === '5') assert.equal(unit, 'loc_water_river_dahe');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  }
});

test('3. 直接提案同样走 take：站在住处（同聚落、不在井边）取本镇的井被拒 E-ACT-PRECONDITION（不在场），走到井边后跨聚落（取桑坂的井）照拒，状态不变；传 intent 或 spot、投入分钟 0 被拒 E-EFF-PARAM；投入超上限被拒 E-ACT-PRECONDITION；没有的方法与不是存量的材料被拒', async () => {
  const { g, who } = await boot('take-reject-');
  // 反例（李白 12-11 批复的硬守门）：人在自己落脚处，与井同一聚落但不在井边，直接提案取这口井——必须被拒、带「不在同一处」的事实，状态与时钟不变（不替人走路、不隔空取）。
  assert.notEqual(g.menu(null).here.place, 'bld_well_bs', '前提：开局人不在井边');
  const atHome = snap(g);
  const far = g.submitProposal(prop(who, { place: 'bld_well_bs' }));
  assert.deepEqual([far.ok, far.code, far.facts?.reason, far.advancedMinutes], [false, 'E-ACT-PRECONDITION', 'why_not_same_place', 0]);
  assert.equal(snap(g), atHome, '被拒不改状态与时钟');
  assert.equal(pieces(g, who), 0, '一件水也没到手');
  // 走到井边再试下面各条：拒因是各条自己的，不是「不在场」。
  walkTo(g, who, 'bld_well_bs');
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
  // 直接提案的时间上限 1440（人已在井边，时间 = 投入）：多一分钟拒绝（上面 1441 一条），恰好等于就成功；提案自带的 maxMinutes 收紧上限，放宽到 1440 以上是参数错。
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { effortMinutes: 2, maxMinutes: 1 } })), 'E-ACT-PRECONDITION', '自带上限不够这回的投入');
  assert.equal(code(prop(who, { place: 'bld_well_bs', p: { maxMinutes: 1441 } })), 'E-EFF-PARAM');
  const full = g.submitProposal(prop(who, { place: 'bld_well_bs', p: { effortMinutes: 1440 } }));
  assert.deepEqual([full.ok, full.advancedMinutes], [true, 1440], '投入恰好等于上限即成功，时间 = 投入');
  assert.equal(pieces(g, who), 6000);
});

test('4. 同一提案连续两个 take：第二个按本事务的最新状态重算，容器已满即整笔拒绝（不超装、不超取），第一个也不落地，时间也不推进', async () => {
  const { g, who } = await boot('take-two-');
  walkTo(g, who, 'bld_well_bs');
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
  walkTo(g2, who2, 'bld_well_bs');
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
  walkTo(g, who, 'bld_well_bs');
  assert.equal(g.submitProposal(prop(who, { place: 'bld_well_bs' })).ok, true);
  assert.equal(pieces(g, who), 6000, '背包不算盛水容量');
});

test('6. 缺容器数据：用到的字段（maxLoadKg）读不到即 E-DIM-UNKNOWN-READ，不跳过这件容器；步态缺 drivenBy、缺行走能力同样报读不到（读它的是走路：走不到井边）；状态都不变', async () => {
  // 容器数据在取用时读：先走到井边，取用被拒。步态数据在走路时读（取用不再替人算往返）：走向井边那一步即被拒。
  const cases = [
    { name: '罐缺 maxLoadKg', walks: true, f: (/** @type {any} */ raw) => { delete tableOfKind(raw, 'item').rows.item_clay_pot.maxLoadKg; } },
    { name: '锅缺 volumeCapacity', walks: true, f: (/** @type {any} */ raw) => { delete tableOfKind(raw, 'item').rows.item_cooking_pot.volumeCapacity; } },
    { name: '行走步态缺 drivenBy', walks: false, f: (/** @type {any} */ raw) => { delete raw.vocabDoc.families.gait.entries.gait_walk.drivenBy; } },
  ];
  for (const { name, walks, f } of cases) {
    const g = bootRaw(f, root('take-bad-'));
    const who = spawn(g, 0);
    if (walks) walkTo(g, who, 'bld_well_bs');
    const before = snap(g);
    const r = g.submitProposal(walks ? prop(who, { place: 'bld_well_bs' }) : { effects: [{ op: 'walk', actor: who, place: 'bld_well_bs' }] });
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
    walkTo(g, who, 'bld_well_bs');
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

test('9. localWalk：同一聚落内单程 = ⌈d ÷ 82.02⌉（手算）；已在那个地点里为 0；无主 E-ACT-PRECONDITION；身上的负重走不动被拒；返回的是分钟整数。人不在井边打水被拒（同村的井、外村桑坂的井都一样）；路网不通的外村走不过去', async () => {
  const { g, who } = await boot('take-trip-');
  const pos = dim(g.engine, g.state, 'person', who, 'pos').value;
  const cells = g.engine.bake.footprints.cellsOf('bld_well_bs');
  const oneWay = localWalk(g.engine, g.state, { subject: who, place: 'bld_well_bs' });
  assert.equal(oneWay, walkMinutesTo(pos, cells));
  assert.equal(Number.isInteger(oneWay), true, '返回的是分钟整数');
  assert.equal(localWalk(g.engine, g.state, { subject: who, place: LODGE.get(g) }), 0, '化身就在选定的落脚建筑里：距离按 0');
  assert.throws(() => localWalk(g.engine, g.state, { subject: who, place: 'loc_world' }), { code: 'E-ACT-PRECONDITION' }, '世界根没有统治组织');
  // 人不在井边打水被拒：同村的井（同一聚落、没走到）与外村桑坂的井，都是「不在同一处」，状态与时钟不变。取用不替人走路（原 localTrip 的往返已撤）。
  const before = snap(g);
  for (const well of ['bld_well_bs', 'bld_well_sangban']) {
    const r = g.submitProposal(prop(who, { place: well }));
    assert.deepEqual([well, r.ok, r.code, r.facts?.reason], [well, false, 'E-ACT-PRECONDITION', 'why_not_same_place']);
    assert.equal(snap(g), before, `${well} 被拒不改状态`);
  }
  // 身上的负重走不动：副本里把速度曲线改成负重比 0.1 起即为 0（化身开局负重比 4.725 ÷ 22.7483 = 0.2077），步速为 0，走不过去。
  const heavy = bootRaw((raw) => { raw.tableDocs.body.rows.find((r) => r.key === 'carry').value.speedCurve = [[0, 1], [0.1, 0], [2, 0]]; }, root('take-trip-heavy-'));
  const slow = spawn(heavy, 0);
  assert.equal(moveSpeedOf(heavy.engine, heavy.state, slow, 'gait_walk').value, 0, '前提：这份负重下步速为 0');
  assert.throws(() => localWalk(heavy.engine, heavy.state, { subject: slow, place: 'bld_well_bs' }), { code: 'E-ACT-PRECONDITION' }, '背着这些走不动');
  const stuck = snap(heavy);
  const refused = heavy.submitProposal({ effects: [{ op: 'walk', actor: slow, place: 'bld_well_bs' }] });
  assert.deepEqual([refused.ok, refused.code, refused.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_overloaded']);
  assert.equal(snap(heavy), stuck, '走不动：状态与时钟不变');
  // 收口四：超重时步行不进可执行菜单，「此刻做不了」里只有一项、写明超重（不逐个目的地重复）；放下照常能点，放下了才走得动。
  const stuckMenu = heavy.menu(null);
  assert.equal(stuckMenu.affordances.some((a) => a.act === 'act_walk'), false, '超重：步行不进可执行菜单（去包着自己的上级地点也走不动）');
  assert.deepEqual(stuckMenu.unavailable.filter((u) => u.act === 'act_walk').map((u) => [u.facts.reason, Object.keys(u.slots).length]), [['why_overloaded', 0]]);
  assert.ok(stuckMenu.affordances.some((a) => a.act === 'act_stow_put'), '超重：放下照常能点');
  // 路网不通：正常世界里走得到外村桑坂的井（前提）；副本里拿掉通到本聚落驻地的全部路，去桑坂即被拒（没有可走的路），状态不变。
  assert.ok(localWalk(g.engine, g.state, { subject: who, place: 'bld_well_sangban' }) > oneWay, '前提：路通时走得到外村，比去本村的井远');
  const seat = g.engine.registry.tables.get('org').rows[governorOf(g.engine, g.state, 'bld_well_bs').org].seat;
  const cut = bootRaw((raw) => { raw.tableDocs.routes = raw.tableDocs.routes.filter((r) => r.from !== seat && r.to !== seat); }, root('take-trip-cut-'));
  const lone = spawn(cut, 0);
  assert.throws(() => localWalk(cut.engine, cut.state, { subject: lone, place: 'bld_well_sangban' }), { code: 'E-ACT-PRECONDITION' }, '没有路');
  const marooned = snap(cut);
  const noRoad = cut.submitProposal({ effects: [{ op: 'walk', actor: lone, place: 'bld_well_sangban' }] });
  assert.deepEqual([noRoad.ok, noRoad.code, noRoad.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_road_uncharted']);
  assert.equal(snap(cut), marooned, '没有路：状态与时钟不变');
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

test('11. 回程带水重：副本里把速度曲线改陡（负重比 0.25 到 0.5 之间系数从 1 降到 0.2），轻装走到井边按 82.02 算；打满 24 件水（6 kg）后带水走回落脚处变慢：返程分钟 = ⌈d回 ÷ v回⌉，v回 = 82.02 × 回程系数（手算），比空手走同一段多', async () => {
  const g = bootRaw((raw) => { raw.tableDocs.body.rows.find((r) => r.key === 'carry').value.speedCurve = [[0, 1], [0.25, 1], [0.5, 0.2], [2, 0]]; }, root('take-heavy-'));
  const who = spawn(g, 0);
  const pos = dim(g.engine, g.state, 'person', who, 'pos').value;
  // 去程轻装：比值 4.725 ÷ 22.7483 = 0.2077 < 0.25，系数 1，按 82.02 走。
  const out = walkTo(g, who, 'bld_well_bs');
  assert.equal(out, walkMinutesTo(pos, g.engine.bake.footprints.cellsOf('bld_well_bs')), '去程 = 手算单程（轻装）');
  const r = g.submitProposal(prop(who, { place: 'bld_well_bs' }));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.advancedMinutes, 1, '打水只花投入的 1 分钟');
  assert.equal(pieces(g, who), 6000, '前提：打满 24 件');
  // 回程带水：比值 (4.725 + 24 × 0.25) ÷ 22.7483 = 0.4715，系数 = 1 − (0.4715 − 0.25) ÷ 0.25 × 0.8 = 0.2913。
  const back = 82.02 * (1 - ((10.725 / 22.7483 - 0.25) / 0.25) * 0.8);
  const atWell = dim(g.engine, g.state, 'person', who, 'pos').value;
  const homeCells = g.engine.bake.footprints.cellsOf(LODGE.get(g));
  const loaded = walkMinutesTo(atWell, homeCells, back);
  assert.ok(loaded > walkMinutesTo(atWell, homeCells), '前提：带水变慢使回程整分钟数比空手多');
  assert.equal(walkTo(g, who, LODGE.get(g)), loaded, '回程 = 手算（带着 6 kg 水的步速）');
});

test('12. 放下的容器不再盛水：经真实的 stow 把锅、罐逐件放下（装在随身包里的先取出来；放下后这一件不再随身），能装的件数按剩下的容器手算（锅 12、罐各 6）；全部放下后打水被拒 E-ACT-PRECONDITION，状态不变', async () => {
  const POT = 'res_cooking_pot';
  const JAR = 'res_clay_pot';
  for (const { gone, want } of [{ gone: [POT], want: 3000 }, { gone: [JAR], want: 4500 }, { gone: [POT, JAR], want: 1500 }, { gone: [POT, JAR, JAR], want: 0 }]) {
    const { g, who } = await boot(`take-moved-${gone.length}-${want}-`);
    // 移交实物要同处（ALIVE-1，李白 12-01 批乙6）：挑一个已落地的真实居民，用正式 move 走到化身这里。
    const other = [...g.engine.registry.idIndex].find(([id, k]) => k === 'person' && id !== who && g.state.created[id]?.props?.pos !== undefined)[0];
    const joined = g.submitProposal({ effects: [{ op: 'move', subject: other, to: g.menu(null).here.place }] });
    assert.equal(joined.ok, true, JSON.stringify(joined));
    // 挂着持有边的逐件物不经 transfer 转手（PR #151：转让与成交同一套交割守卫），容器少下来走真实的存放：逐件放下（stow 的 put），装在随身包里的先取出来（takeout）。
    const stowDir = (handler) => { const e = Object(g.engine.vocab).families.stow_direction.entries; return Object.keys(e).sort().find((k) => e[k].handler === handler); };
    const stowOne = (account, handler) => g.submitProposal({ effects: [{ op: 'stow', actor: who, account, qty: 1, direction: stowDir(handler) }] });
    const instanceOf = (key) => key.slice(String(Object(ruleValue(g.engine.docData, 'economyLedger', 'account')).instanceLotPrefix).length);
    for (const res of gone) {
      const from = accountsOf(g.engine, g.state, who).find((a) => a.resource === res && a.balance === 1 && lotSpot(g.engine, g.state, a.account) === null);
      if (holdersOf(g.engine, g.state, instanceOf(from.key)).some((e) => e.holder !== who)) {
        const out = stowOne(from.account, 'takeout');
        assert.equal(out.ok, true, JSON.stringify(out));
      }
      const put = stowOne(from.account, 'put');
      assert.equal(put.ok, true, JSON.stringify(put));
      assert.deepEqual([lotSpot(g.engine, g.state, from.account) !== null, holdersOf(g.engine, g.state, instanceOf(from.key)).length], [true, 0], '前提：这只容器放下了（有落点、不再挂随身的边），不再随身');
    }
    walkTo(g, who, 'bld_well_bs');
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
  assert.equal(g.menu(null).unavailable.some((u) => u.act === 'act_take_stock' && u.slots.stock === 'mat_oat'), false, '前提：没到粮田，「此刻做不了」里也没有燕麦');
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: who, to: 'loc_hw_fields' }] }).ok, true);
  // 收口四（李白 12-13 批）：开局是春分，田里的燕麦还在休眠、没有成熟（rules/place/regrowth.mjs：成熟当天才把整季产量入账，收割只取账上存量；开局进度为 0），
  // 所以到了粮田：眼前看得见燕麦、余量是 0；收割不进可执行菜单；「此刻做不了」里恰有一项，写明是燕麦、收割法与取用写者的原因；同一件事直交取用写者，照原样被拒。
  const seen = g.menu(null);
  assert.equal(seen.scene.sources.find((s) => s.stock === 'mat_oat')?.qty, '0', '到了粮田看得见燕麦，此刻还没熟，余量为 0');
  assert.equal((takeMenu(g)?.slots.stock ?? []).includes('mat_oat'), false, '还没熟：燕麦不进可执行的取用对象');
  const told = seen.unavailable.filter((u) => u.act === 'act_take_stock' && u.slots.stock === 'mat_oat');
  assert.deepEqual(told.map((u) => [u.slots.method, u.facts.reason]), [['hmethod_reap', 'why_source_dry']], JSON.stringify(seen.unavailable));
  const direct = g.submitProposal({ effects: [{ op: 'take', actor: who, place: told[0].slots.point, stock: 'mat_oat', method: 'hmethod_reap', effortMinutes: 1 }] });
  assert.deepEqual([direct.ok, direct.code, direct.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_source_dry']);
});
