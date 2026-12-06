// 做工练艺 v1 单测：原语 craft、练习律、做工菜单。真实引擎、真实菜单与事务，不 mock（写码方自补，不作验收依据）。
// 期望值按数据行手算（配方：4 件燕麦 × 0.5 kg → 5 件燕麦粉 × 0.4 kg，120 分钟；两条做活曲线、练习曲线、来源 rate 与 gapCurve），不抄引擎输出。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readWorld, init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { openAccount, parseAccount, post, lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { residentsOf } from '../../server-plugin/rules/gen/residents.mjs';
import { siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { rustedStored, skillValue } from '../../server-plugin/rules/skill/skill.mjs';
import { express } from '../support/express.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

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
  const kitchen = kitchenFrom(g, who);
  walkTo(g, who, kitchen);
  assert.deepEqual([...menuEntry(g, who, 'act_craft').slots.recipe], [RECIPE]);
  const bare = craft(g, 1);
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

test('7. 技能不足照列，提交时带原因拒（内存副本里把门槛调到 100）', () => {
  const g = bootRaw((raw) => { tableOfKind(raw, 'recipe').rows[RECIPE].skillMin = 100; }, root('work-craft-skill-'));
  const who = spawnFirst(g);
  assert.ok(skillNow(g, who) < 100, '前提：开局读数不到 100');
  const out = g.submitProposal(craftFx(who));
  assert.deepEqual([out.ok, out.facts?.reason, out.facts?.want], [false, 'why_below_skill', 100], JSON.stringify(out));
});
