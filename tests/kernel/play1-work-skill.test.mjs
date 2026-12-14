// 做工练艺 v1 单测：原语 craft、练习律、做工菜单。真实引擎、真实菜单与事务，不 mock（写码方自补，不作验收依据）。
// 期望值按数据行手算（配方：4 件燕麦 × 0.5 kg → 5 件燕麦粉 × 0.4 kg，120 分钟；两条做活曲线、练习曲线、来源 rate 与 gapCurve），不抄引擎输出。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readWorld, init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { openAccount, parseAccount, post, lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { reachable } from '../../server-plugin/rules/item/craft.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { residentsOf } from '../../server-plugin/rules/gen/residents.mjs';
import { siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { rustedStored, skillValue } from '../../server-plugin/rules/skill/skill.mjs';
import { drawByKey } from '../../server-plugin/rules/gen/sample.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { express } from '../support/express.mjs';
import { bootRaw, replayRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { standsUntil } from '../support/offer-window.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const RAW = readWorld();
const SKILL = 'skill_life_0_core';
const RECIPE = 'recipe_pound_oat_meal';
const OATS = 'res_oats';
const FLOUR = 'res_oat_flour';
const KITCHENS = ['bld_lq_kitchen', 'bld_sb_kitchen', 'bld_wt_kitchen', 'bld_yp_kitchen'];
const ruleRow = (doc, key) => RAW.tableDocs[doc].rows.find((r) => r.key === key).value;
const CURVE = ruleRow('skill', 'practiceCurve');
const TIME_CURVE = ruleRow('crafting', 'masteryTimeCurve');
const SOURCE = RAW.vocabDoc.families.learn_source.entries.lsrc_practice;
const FAIL_CURVE = ruleRow('crafting', 'gapFailCurve');
const SPILL_CURVE = ruleRow('crafting', 'skillYieldCurve');
const BANDS = ruleRow('crafting', 'confidenceBands');
const kgOf = (item) => tableOfKind(RAW, 'item').rows[item].massKg;
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r));

/** 分段线性插值（手算用；出域取端点）。 */
function lerp(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
}
/** 手算练习后的存储值：曲线反查已练小时 → 加 分钟 ÷ 60 × rate × 难度折扣（难度 = 配方 skillMin 0）→ 新存储值。 */
const expectAfter = (from, minutes) => lerp(CURVE, lerp(CURVE.map(([h, s]) => [s, h]), from) + (minutes / 60) * SOURCE.rate * lerp(SOURCE.gapCurve, from));
/** 同上，难度 = diff（技能分）：难度折扣按 起点 − 难度 查来源 gapCurve。 */
const expectAfterAt = (from, minutes, diff) => lerp(CURVE, lerp(CURVE.map(([h, s]) => [s, h]), from) + (minutes / 60) * SOURCE.rate * lerp(SOURCE.gapCurve, from - diff));
const near = (a, b, what, eps = 0.05) => assert.ok(Math.abs(a - b) < eps, `${what}: ${a} vs ${b}`);

const accts = (g, who, res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res && a.balance > 0);
const sumOf = (g, who, res) => accts(g, who, res).reduce((s, a) => s + a.balance, 0);
/** 手上这两种实物合计的质量（万分之一 kg 取整，防浮点尾数）。 */
const massOf = (g, who) => Math.round((sumOf(g, who, OATS) * kgOf('item_oats') + sumOf(g, who, FLOUR) * kgOf('item_oat_flour')) * 1e4);
const menuEntry = (g, who, act) => g.menu(who).affordances.find((a) => a.act === act);
const skillNow = (g, who) => Number(skillValue(g.engine, g.state, who, SKILL).value);
const zoneOfWho = (g, who) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', who, 'pos').value);

/**
 * 挨个开放地点 × 出身 × 落脚处经真实菜单开局，找第一个农事读数为 0、且走得到本村共用灶房的新手（找一次，之后照同一选择开局）。
 * @type {{species: number, origin: number, place: number, lodge: number} | undefined}
 */
let noviceSlots;
async function novice(tag) {
  const dir = root(tag);
  const open = () => init(express.Router(), { saveRoot: dir });
  const start = (g, slots) => g.act({ act: 'act_choose_origin', slots }).ok;
  if (noviceSlots === undefined) {
    const a = menuEntry(await open(), null, 'act_choose_origin');
    for (let place = 0; noviceSlots === undefined && place < a.slots.place.length; place++) {
      let g = await open();
      for (let origin = 0; noviceSlots === undefined && origin < a.slots.origin.length; origin++) {
        for (let lodge = 0; lodge < a.slots.lodge.length; lodge++) {
          const slots = { species: 0, origin, place, lodge };
          if (!start(g, slots)) continue;
          const who = controlledEntities(g.engine, g.state)[0];
          if (skillNow(g, who) === 0 && kitchenFrom(g, who) !== undefined) noviceSlots = slots;
          else g = await open();
          break;
        }
      }
    }
    assert.ok(noviceSlots, '前提：有农事读数为 0 且走得到灶房的开局');
  }
  const g = await open();
  assert.ok(start(g, noviceSlots));
  return { g, who: controlledEntities(g.engine, g.state)[0], dir };
}
/** 取第一个来历、第一个出生地、第一个被接受的落脚处开局。 */
function spawnFirst(g) {
  const a = menuEntry(g, null, 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, lodge) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge } }).ok), '前提：有可用落脚处');
  return controlledEntities(g.engine, g.state)[0];
}
const kitchenFrom = (g, who) => menuEntry(g, who, 'act_walk')?.slots.place.find((p) => KITCHENS.includes(p));

function pickOats(g, who, qty) {
  const a = menuEntry(g, who, 'act_stow_pick');
  ok(g.act({ act: 'act_stow_pick', slots: { goods: a.slots.goods.indexOf(OATS) }, numbers: { qty } }));
}
function walkTo(g, who, place) {
  const a = menuEntry(g, who, 'act_walk');
  ok(g.act({ act: 'act_walk', slots: { place: a.slots.place.indexOf(place) }, numbers: {} }));
  assert.equal(zoneOfWho(g, who), place);
}
const craft = (g, batches) => g.act({ act: 'act_craft', targets: { recipe: RECIPE }, numbers: { batches } });
const craftFx = (actor, batches = 1) => ({ effects: [{ op: 'craft', actor, recipe: RECIPE, batches }] });
/** 真实 post 造前提：开局日经 src_genesis 给一批货；返回账户串。 */
function grant(g, who, resource, qty) {
  let account = '';
  ok(runTransaction(g.engine, g.state, (tx) => {
    account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  }));
  return account;
}

test('1. 菜单与一批：住处不列做工，灶房列出；缺料带原因拒；有料则 -4 燕麦 +5 粉、质量相等、耗时与技能增长按曲线手算；一批新手不洒', async () => {
  const { g, who } = await novice('work-craft-one-');
  assert.equal(menuEntry(g, who, 'act_craft'), undefined, '住处没有石臼，不列做工');
  assert.equal(g.menu(who).unavailable.some((u) => u.act === 'act_craft'), false, '住处没有石臼：做工与此处无关，也不进「此刻做不了」（收口四）');
  const kitchen = kitchenFrom(g, who);
  walkTo(g, who, kitchen);
  // 收口四（李白 12-13 批）：灶房有石臼但缺料，做工不进可执行菜单，「此刻做不了」里带做工写者的原因与所缺的量；同一件事直接交做工写者，照原样被拒。
  assert.equal(menuEntry(g, who, 'act_craft'), undefined, '缺料：做工不进可执行菜单');
  const lacking = g.menu(who).unavailable.find((u) => u.act === 'act_craft');
  assert.deepEqual([lacking?.slots.recipe, lacking?.facts.reason, lacking?.facts.want], [RECIPE, 'why_missing_input', 2000], JSON.stringify(g.menu(who).unavailable));
  const bare = g.submitProposal(craftFx(who));
  assert.deepEqual([bare.ok, bare.facts?.reason, bare.facts?.want], [false, 'why_missing_input', 2000], JSON.stringify(bare));
  const home = menuEntry(g, who, 'act_walk').slots.place;
  assert.ok(home.length > 0);
  const lodge = lotSpot(g.engine, g.state, accts(g, who, OATS)[0].account);
  walkTo(g, who, zoneAt(g.engine, g.state, lodge));
  pickOats(g, who, 2000);
  walkTo(g, who, kitchen);
  const oats = sumOf(g, who, OATS);
  const mass = massOf(g, who);
  const from = rustedStored(g.engine, g.state, who, SKILL);
  const minutes = Math.ceil(120 * lerp(TIME_CURVE, skillNow(g, who)));
  assert.equal(minutes, 240, '前提：读数 0，耗时 2 倍');
  const r = craft(g, 1);
  ok(r);
  assert.equal(r.advancedMinutes, minutes);
  assert.equal(sumOf(g, who, OATS), oats - 2000);
  assert.equal(sumOf(g, who, FLOUR), 2000);
  // 同一洒落公式：产出 2000 件（2 kg），⌊2000 × 0.1⌋ = 200 件洒在脚下新批次，手里剩 1800。
  const dropped = accts(g, who, FLOUR).filter((a) => lotSpot(g.engine, g.state, a.account) !== null);
  assert.deepEqual(dropped.map((a) => a.balance), [200]);
  assert.deepEqual({ ...lotSpot(g.engine, g.state, dropped[0].account) }, { ...dim(g.engine, g.state, 'person', who, 'pos').value });
  assert.equal(accts(g, who, FLOUR).filter((a) => lotSpot(g.engine, g.state, a.account) === null).reduce((s, a) => s + a.balance, 0), 1800);
  assert.equal(sumOf(g, who, FLOUR), 2000);
  assert.equal(massOf(g, who), mass, '质量守恒');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  near(g.state.skills[who][SKILL].stored, expectAfter(from, 120), '练习增长按配方标准工时（120 分钟 × 1 批）');
});

test('2. 两批新手洒 1 件落在脚下新批次，总件数与质量守恒；超时限拒；同版本存读档一致', async () => {
  const { g, who, dir } = await novice('work-craft-two-');
  pickOats(g, who, 6000);
  walkTo(g, who, kitchenFrom(g, who));
  const long = craft(g, 3);
  assert.deepEqual([long.ok, long.facts?.reason, long.facts?.minutes, long.facts?.limit], [false, 'why_too_long', 720, 480], JSON.stringify(long));
  const oats = sumOf(g, who, OATS);
  const mass = massOf(g, who);
  const r = craft(g, 2);
  ok(r);
  assert.equal(r.advancedMinutes, 480);
  assert.equal(sumOf(g, who, OATS), oats - 4000);
  assert.equal(sumOf(g, who, FLOUR), 4000);
  const spilled = accts(g, who, FLOUR).filter((a) => lotSpot(g.engine, g.state, a.account) !== null);
  assert.deepEqual(spilled.map((a) => a.balance), [400]);
  assert.deepEqual({ ...lotSpot(g.engine, g.state, spilled[0].account) }, { ...dim(g.engine, g.state, 'person', who, 'pos').value });
  assert.equal(massOf(g, who), mass);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const saved = saveSlot(g);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: dir })).saveDigest, saved.saveDigest);
});

test('3. 随身带着石臼即在住处也列出做工（不按场所代号判；内存副本里给出身起始物加一只石臼）', () => {
  const MORTAR = 'item_stone_mortar';
  const g = bootRaw((raw) => {
    for (const o of Object.values(raw.vocabDoc.families.origin.entries)) o.startingItems.push({ item: MORTAR, n: 1 });
    raw.tableDocs.economyLedger.rows.find((r) => r.key === 'budget').value.res_stone_mortar = { src_genesis: { activeFromDay: 0, activeToDay: 0, limit: null } };
  }, root('work-craft-carried-'));
  const who = spawnFirst(g);
  assert.equal(sumOf(g, who, 'res_stone_mortar'), 1, '前提：随身带着一只石臼');
  assert.deepEqual([...menuEntry(g, who, 'act_craft').slots.recipe], [RECIPE]);
});

test('4. 居民走同一原语（没有化身限定）；同地别人放着的燕麦不取用', async () => {
  const { g, who } = await novice('work-craft-resident-');
  const kitchen = kitchenFrom(g, who);
  walkTo(g, who, kitchen);
  /** @type {readonly string[]} */
  let residents = [];
  ok(runTransaction(g.engine, g.state, (tx) => { residents = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, kitchen), tx); }));
  const [npc] = residents;
  assert.ok(npc !== undefined, '前提：本站点有居民');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: npc, to: kitchen }] }));
  // 居民的 4 件燕麦放在灶房地上：同地，但不是化身本人或本户的。
  const held = grant(g, npc, OATS, 2000);
  let placed = '';
  ok(runTransaction(g.engine, g.state, (tx) => {
    placed = openAccount(g.engine, g.state, npc, { kind: OATS }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ account: held, delta: -2000 }, { account: placed, delta: 2000, lot: { splitFrom: parseAccount(g.engine, held).key, spot: { ...dim(g.engine, g.state, 'person', who, 'pos').value } } }], reason: 'verb_stow' }, tx);
  }));
  const theirs = sumOf(g, npc, OATS);
  const refusedTake = g.submitProposal(craftFx(who));
  assert.deepEqual([refusedTake.ok, refusedTake.facts?.reason], [false, 'why_missing_input'], JSON.stringify(refusedTake));
  assert.equal(sumOf(g, npc, OATS), theirs);
  const flour = sumOf(g, npc, FLOUR);
  grant(g, npc, OATS, 2000);
  const before = sumOf(g, npc, OATS);
  const from = rustedStored(g.engine, g.state, npc, SKILL);
  ok(g.submitProposal(craftFx(npc)));
  assert.equal(sumOf(g, npc, OATS), before - 2000);
  assert.equal(sumOf(g, npc, FLOUR), flour + 2000);
  assert.ok(g.state.skills[npc][SKILL].stored > from);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5. 不能零耗时练技能：learn 原语没有写者，被拒且不写技能', async () => {
  const { g, who } = await novice('work-craft-learn-');
  const snap = JSON.stringify(g.state.skills ?? null);
  assert.equal(g.submitProposal({ effects: [{ op: 'learn', subject: who, skill: SKILL, source: 'lsrc_practice', minutes: 100000 }] }).ok, false);
  assert.equal(JSON.stringify(g.state.skills ?? null), snap);
});

test('6. 坏配方开局即拒：产出多一件（质量不守恒）、填了工具磨损', () => {
  const row = (raw) => tableOfKind(raw, 'recipe').rows[RECIPE];
  assert.throws(() => bootRaw((raw) => { row(raw).outputs[0].qty.value = 6; }, root('work-craft-mass-')), { code: 'E-DIM-STRUCT-FIELD' });
  assert.throws(() => bootRaw((raw) => { row(raw).toolWear = 0.1; }, root('work-craft-wear-')), { code: 'E-ACT-WRITER-NOT-READY' });
});

/**
 * 手算做坏几批（线 9）：失败率 p = 失败曲线(读数 − 门槛)；第 i 批取规则登记的确定性抽签（流 craft、点 craft_batch、对象 [人, 配方]、时刻 = 开工分钟 + i、[0,1] 均匀），
 * 均匀数 < p 即坏。抽签原语按登记口径调用，判定式在这里手写，不读引擎的计划。
 */
function expectFailed(g, who, recipe, s, skillMin, batches, minute) {
  const p = lerp(FAIL_CURVE, s - skillMin);
  const seed = Number(g.state.genesis.worldSeed);
  let failed = 0;
  for (let i = 0; i < batches; i++) if (Number(drawByKey('craft', 'craft_batch', g.engine, seed, [who, recipe], minute + i, { dist: 'uniform', min: 0, max: 1 })) < p) failed++;
  return { p, failed };
}
/** 内存副本：出身起始物加一只石臼（不按场所判工具），燕麦配方门槛改成 skillMin；开局第 0 日给 batches 批燕麦。 */
function mortarWorld(tag, skillMin, batches) {
  const MORTAR = 'item_stone_mortar';
  const g = bootRaw((raw) => {
    for (const o of Object.values(raw.vocabDoc.families.origin.entries)) o.startingItems.push({ item: MORTAR, n: 1 });
    raw.tableDocs.economyLedger.rows.find((r) => r.key === 'budget').value.res_stone_mortar = { src_genesis: { activeFromDay: 0, activeToDay: 0, limit: null } };
    tableOfKind(raw, 'recipe').rows[RECIPE].skillMin = skillMin;
  }, root(tag));
  const who = spawnFirst(g);
  grant(g, who, OATS, 2000 * batches);
  return { g, who };
}

test('7. 低于门槛也许动手（线 9 去硬门槛）：逐批按失败曲线与确定性抽签成败；坏批原料整批损耗（产物无残料）、账本守恒；做坏照样按标准工时涨熟练度', () => {
  const BATCHES = 8;
  const SKILL_MIN = 150;
  const { g, who } = mortarWorld('work-craft-low-', SKILL_MIN, BATCHES);
  const s = skillNow(g, who);
  assert.ok(s < SKILL_MIN, `前提：读数 ${s} 低于门槛 ${SKILL_MIN}`);
  const { p, failed } = expectFailed(g, who, RECIPE, s, SKILL_MIN, BATCHES, clockMinute(g.engine, g.state));
  assert.ok(p > 0 && failed > 0 && failed < BATCHES, `前提：失败率 ${p}，${BATCHES} 批里有坏有成（坏 ${failed}）`);
  const oats = sumOf(g, who, OATS);
  const flour = sumOf(g, who, FLOUR);
  const mass = massOf(g, who);
  const from = rustedStored(g.engine, g.state, who, SKILL);
  ok(g.submitProposal(craftFx(who, BATCHES)));
  assert.equal(sumOf(g, who, OATS), oats - 2000 * BATCHES, '做坏的批次原料照扣');
  const made = 2000 * (BATCHES - failed);
  assert.equal(sumOf(g, who, FLOUR) - flour, made, '只有做成的批次出粉');
  const spilled = Math.floor(made * lerp(SPILL_CURVE, s));
  const dropped = accts(g, who, FLOUR).filter((a) => lotSpot(g.engine, g.state, a.account) !== null).reduce((t, a) => t + a.balance, 0);
  assert.equal(dropped, spilled, '洒落只按做成的件数算');
  assert.equal(mass - massOf(g, who), Math.round(2000 * failed * kgOf('item_oats') * 1e4), '手上少掉的质量恰是坏批的原料（整批损耗）');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  near(g.state.skills[who][SKILL].stored, expectAfterAt(from, 120 * BATCHES, SKILL_MIN), '练习按全部批次的标准工时算（做坏也练），难度 = 门槛');
});

test('8. 达到门槛失败率归零：同样多批一批不坏、全数出粉（与去门槛前一致）', () => {
  const BATCHES = 8;
  const { g, who } = mortarWorld('work-craft-at-min-', 0, BATCHES);
  const s = skillNow(g, who);
  assert.ok(s >= 0, '前提：读数不低于门槛 0');
  assert.equal(expectFailed(g, who, RECIPE, s, 0, BATCHES, clockMinute(g.engine, g.state)).p, 0, '前提：曲线在差距 ≥ 0 处为 0');
  const flour = sumOf(g, who, FLOUR);
  ok(g.submitProposal(craftFx(who, BATCHES)));
  assert.equal(sumOf(g, who, FLOUR) - flour, 2000 * BATCHES);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('9. 产物有 breaksInto 的配方做坏碎成残料落在脚下，按质量守恒（真实烧陶配方）；同版本存读档复演一致', () => {
  const POT = 'recipe_fire_clay_pot';
  const BATCHES = 10;
  const dir = root('work-craft-pot-');
  const budget = (raw, res) => { raw.tableDocs.economyLedger.rows.find((r) => r.key === 'budget').value[res] = { src_genesis: { activeFromDay: 0, activeToDay: 0, limit: null } }; };
  const mutate = (raw) => { for (const res of ['res_clay', 'res_wood', 'res_pottery_wheel']) budget(raw, res); };
  const g = bootRaw(mutate, dir);
  const who = spawnFirst(g);
  const row = tableOfKind(RAW, 'recipe').rows[POT];
  const pot = tableOfKind(RAW, 'item').rows.item_clay_pot;
  const sherds = Math.round(pot.massKg / kgOf(pot.breaksInto));
  assert.equal(Math.round(sherds * kgOf(pot.breaksInto) * 1e4), Math.round(pot.massKg * 1e4), '前提：一只罐整碎成残片');
  const s = Number(skillValue(g.engine, g.state, who, row.skill).value);
  assert.ok(s < row.skillMin, `前提：制陶读数 ${s} 低于门槛 ${row.skillMin}`);
  grant(g, who, 'res_clay', 4 * BATCHES);
  grant(g, who, 'res_wood', BATCHES);
  grant(g, who, 'res_pottery_wheel', 1);
  const { failed } = expectFailed(g, who, POT, s, row.skillMin, BATCHES, clockMinute(g.engine, g.state));
  assert.ok(failed > 0, '前提：至少坏一批');
  const before = { clay: sumOf(g, who, 'res_clay'), wood: sumOf(g, who, 'res_wood'), pots: sumOf(g, who, 'res_clay_pot'), bits: sumOf(g, who, 'res_potsherd') };
  ok(g.submitProposal({ effects: [{ op: 'craft', actor: who, recipe: POT, batches: BATCHES }] }));
  assert.equal(before.clay - sumOf(g, who, 'res_clay'), 4 * BATCHES);
  assert.equal(before.wood - sumOf(g, who, 'res_wood'), BATCHES);
  const pots = sumOf(g, who, 'res_clay_pot') - before.pots;
  const bits = sumOf(g, who, 'res_potsherd') - before.bits;
  assert.equal(pots, 5 * (BATCHES - failed), '做成的批次每批 5 只');
  assert.equal(bits, 5 * failed * sherds, '坏批每只罐碎成整数片');
  const down = accts(g, who, 'res_potsherd').filter((a) => lotSpot(g.engine, g.state, a.account) !== null);
  assert.equal(down.reduce((t, a) => t + a.balance, 0), bits, '残片全落在脚下');
  assert.deepEqual({ ...lotSpot(g.engine, g.state, down[0].account) }, { ...dim(g.engine, g.state, 'person', who, 'pos').value });
  // 质量账：每批投入 (4 × 陶土 + 1 × 柴) × yield 0.5，做成与做坏同样出这么重（成罐或碎片）。
  const kept = Math.round((4 * kgOf('item_clay') + kgOf('item_wood')) * row.yield * BATCHES * 1e4);
  assert.equal(Math.round((pots * pot.massKg + bits * kgOf(pot.breaksInto)) * 1e4), kept);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const saved = g.save(0);
  const rep = replayRaw(mutate, dir, 0);
  assert.equal(rep.saveDigest, saved.saveDigest, '复演里同一时刻抽签，成败与残料逐位一致');
});

/** 拉一个本站点的居民到 who 身边（真实 move 原语）。 */
function neighbour(g, who) {
  const here = zoneOfWho(g, who);
  /** @type {readonly string[]} */
  let residents = [];
  ok(runTransaction(g.engine, g.state, (tx) => { residents = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, here), tx); }));
  const [npc] = residents;
  assert.ok(npc !== undefined, '前提：本站点有居民');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: npc, to: here }] }));
  return npc;
}

/** who 手边够得着的燕麦（本人及本户手边，与做工取料同一口径）。 */
const oatsAtHand = (g, who) => reachable(g.engine, g.state, who).filter((a) => a.item === 'item_oats').reduce((t, a) => t + Number(a.balance), 0);
/** 别人（to）把 who 手边的燕麦拿走到只剩 keep 件（真实 post，账本守恒）。 */
function leaveOats(g, who, to, keep) {
  ok(runTransaction(g.engine, g.state, (tx) => {
    const into = openAccount(g.engine, g.state, to, { kind: OATS }, 'purpose_general', tx);
    let extra = BigInt(oatsAtHand(g, who) - keep);
    for (const a of reachable(g.engine, g.state, who).filter((x) => x.item === 'item_oats')) {
      const q = a.balance < extra ? a.balance : extra;
      if (q > 0n) post(g.engine, g.state, { legs: [{ account: a.account, delta: -q }, { account: into, delta: q }], reason: 'verb_stow' }, tx);
      extra -= q;
    }
  }));
  assert.equal(oatsAtHand(g, who), keep, `前提：手边剩 ${keep} 件`);
}

test('10. 到期少了料按手上实有的做最多的批数（开工须全额；李白 12-08 Q1-4）：4 批开工、途中被拿走一批燕麦，到期只做得成的批数；练习按做了的批数', () => {
  const { g, who } = mortarWorld('work-craft-partial-', 0, 4);
  const npc = neighbour(g, who);
  const flour = sumOf(g, who, FLOUR);
  const from = rustedStored(g.engine, g.state, who, SKILL);
  ok(startActivity(g.engine, g.state, { actor: who, effects: [craftFx(who, 4).effects[0]] }, who));
  // 途中别人把手边（本人及本户，与取料同一口径）的燕麦拿走到只剩 3000 件：够 1 批（每批 2000）不够 2 批。
  leaveOats(g, who, npc, 3000);
  const left = 3000;
  const n = 1;
  ok(g.advance(g.state.activities[who].due - clockMinute(g.engine, g.state)));
  assert.equal(left - oatsAtHand(g, who), 2000 * n, '只扣做得成的批数的料');
  assert.equal(sumOf(g, who, FLOUR) - flour, 2000 * n, '出这几批的粉');
  near(g.state.skills[who][SKILL].stored, expectAfterAt(from, 120 * n, 0), '练习按做成的批数的标准工时');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('10b. 到期一批的料都不够即作废：不扣料、不出货、不练', () => {
  const { g, who } = mortarWorld('work-craft-none-', 0, 1);
  const npc = neighbour(g, who);
  const flour = sumOf(g, who, FLOUR);
  const skill = JSON.stringify(g.state.skills?.[who] ?? null);
  ok(startActivity(g.engine, g.state, { actor: who, effects: [craftFx(who, 1).effects[0]] }, who));
  ok(runTransaction(g.engine, g.state, (tx) => {
    const to = openAccount(g.engine, g.state, npc, { kind: OATS }, 'purpose_general', tx);
    for (const a of reachable(g.engine, g.state, who).filter((x) => x.item === 'item_oats')) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { account: to, delta: a.balance }], reason: 'verb_stow' }, tx);
  }));
  const left = oatsAtHand(g, who);
  assert.equal(left, 0, '前提：手边的燕麦全被拿走');
  g.advance(g.state.activities[who].due - clockMinute(g.engine, g.state));
  assert.equal(oatsAtHand(g, who), left);
  assert.equal(sumOf(g, who, FLOUR), flour);
  assert.equal(JSON.stringify(g.state.skills?.[who] ?? null), skill);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('11. 两次做工的粉并进同一户随身散货（ledger.mjs#carriedBulk，李白 12-08 Q1-1），凑得够一张比一批多的求购单并成交', () => {
  const { g, who } = mortarWorld('work-craft-bulk-', 0, 2);
  const npc = neighbour(g, who);
  const coin = grant(g, npc, 'res_coin_civic', 1);
  const had = accts(g, who, FLOUR).filter((a) => lotSpot(g.engine, g.state, a.account) === null).reduce((t, a) => t + a.balance, 0);
  // 每次做工按开工时的读数洒落（第一次练过之后读数会涨，第二次洒得少些）。
  const each = [];
  for (let i = 0; i < 2; i++) {
    each.push(2000 - Math.floor(2000 * lerp(SPILL_CURVE, skillNow(g, who))));
    ok(g.submitProposal(craftFx(who, 1)));
  }
  const made = each[0] + each[1];
  const carried = accts(g, who, FLOUR).filter((a) => lotSpot(g.engine, g.state, a.account) === null);
  assert.deepEqual(carried.map((a) => a.balance), [had + made], '随身的粉只有一户（原有的加两次做成的）');
  const want = Math.max(...each) + 1;
  let offer;
  ok(runTransaction(g.engine, g.state, (tx) => {
    const wantTo = openAccount(g.engine, g.state, npc, { kind: FLOUR }, 'purpose_general', tx);
    offer = postOffer(g.engine, g.state, { from: coin, qty: 1, wantTo, wantQty: want, expiresAtMinute: standsUntil(g) }, tx);
  }));
  const before = [sumOf(g, who, FLOUR), sumOf(g, npc, FLOUR)];
  ok(g.submitProposal({ effects: [{ op: 'offer.accept', offer: offer.id, from: carried[0].account }] }));
  assert.deepEqual([sumOf(g, who, FLOUR), sumOf(g, npc, FLOUR)], [before[0] - want, before[1] + want], '比一批多的单当面交得出');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('12. 菜单给配方候选附做一批的预计分钟与把握档（本人读数；只给档代号，不给百分比）', () => {
  for (const { skillMin, tag } of [{ skillMin: 0, tag: 'work-craft-hint-a-' }, { skillMin: 150, tag: 'work-craft-hint-b-' }]) {
    const { g, who } = mortarWorld(tag, skillMin, 1);
    const s = skillNow(g, who);
    const entry = menuEntry(g, who, 'act_craft');
    const at = [...entry.slots.recipe].indexOf(RECIPE);
    const p = lerp(FAIL_CURVE, s - skillMin);
    const band = BANDS.find((b) => p <= b.upTo + 1e-9);
    assert.deepEqual(entry.notes.recipe[at], { minutes: Math.ceil(120 * lerp(TIME_CURVE, s)), sure: band.label }, `门槛 ${skillMin}，读数 ${s}，失败率 ${p}`);
  }
});

test('13. 开工须备齐全部批数的料：2 批只够 1 批（3000 件）即带原因拒、什么都不动；同样的料开 1 批照做', () => {
  const { g, who } = mortarWorld('work-craft-short-', 0, 1);
  leaveOats(g, who, neighbour(g, who), 3000);
  const flour = sumOf(g, who, FLOUR);
  const before = JSON.stringify(g.state.accounts);
  const short = g.submitProposal(craftFx(who, 2));
  assert.deepEqual([short.ok, short.facts?.reason, short.facts?.want], [false, 'why_missing_input', 4000], JSON.stringify(short));
  assert.equal(JSON.stringify(g.state.accounts), before, '被拒不动账');
  assert.equal(g.state.activities?.[who], undefined, '没有开工');
  ok(g.submitProposal(craftFx(who, 1)));
  assert.equal(oatsAtHand(g, who), 1000);
  assert.equal(sumOf(g, who, FLOUR) - flour, 2000);
});
