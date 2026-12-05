// 盲审 Q1 止血单回归（李白 12-04 批）：真实引擎、真实菜单与事务，不 mock 世界数据。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { init } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { isMedium } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { lotSpot, openAccount, post, physicalItemOf } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { resourceOfItem } from '../../server-plugin/rules/social/outfit.mjs';
import { holdingsOf } from '../../server-plugin/rules/social/holdings.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { practice } from '../../server-plugin/rules/skill/learn.mjs';
import { craftCost } from '../../server-plugin/rules/item/craft.mjs';
import { skillValue } from '../../server-plugin/rules/skill/skill.mjs';
import { terminated } from '../../server-plugin/rules/body/action-capacity.mjs';
import { unslowedPieces } from '../../server-plugin/rules/travel/trip.mjs';
import { roadBetween } from '../../server-plugin/rules/travel/routes.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { createRouterCaps } from '../../server-plugin/rules/transport/router-caps.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const json = (rel) => JSON.parse(readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8'));
const ITEMS = json('world/ontology/dimensions/item.json').rows;
const LABELS = json('world/i18n/labels.zh.json');
const ORIGINS = json('world/ontology/dimensions/_vocab.json');
const COINS = ['res_coin_civic', 'res_coin_coast', 'res_coin_wrap'];
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r));

const CURVE = json('world/rules/tables/skill.json').rows.find((r) => r.key === 'practiceCurve').value;
const SOURCE = json('world/ontology/dimensions/_vocab.json').families.learn_source.entries.lsrc_practice;
/** 分段线性插值（手算用；出域取端点）。 */
function lerp(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
}
/** 手算练习后的存储值（难度 = 配方 skillMin 0）。 */
const afterPractice = (from, minutes) => lerp(CURVE, lerp(CURVE.map(([h, v]) => [v, h]), from) + (minutes / 60) * SOURCE.rate * lerp(SOURCE.gapCurve, from));

async function boot() {
  const saveRoot = testTempRoot('q1-audit-'); ROOTS.push(saveRoot);
  const g = await init(express.Router(), { saveRoot });
  ok(g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } }));
  return { g, who: controlledEntities(g.engine, g.state)[0] };
}
const zoneOf = (g, who) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', who, 'pos').value);
const entry = (g, who, act) => g.menu(who).affordances.find((a) => a.act === act);
const pickFrom = (g, who, act, resource, numbers) => {
  const a = entry(g, who, act);
  const at = a?.slots.goods.indexOf(resource) ?? -1;
  assert.ok(at >= 0, `${act} 菜单应列出 ${resource}: ${JSON.stringify(a?.slots)}`);
  return g.act({ act, slots: { goods: at }, numbers });
};

test('交换媒介只认三种铜钱；全部物品里干粮、面包、手杖、蜂蜡等一律不是', async () => {
  const { g } = await boot();
  const media = Object.keys(ITEMS).map((item) => resourceOfItem(g.engine, item)).filter((r) => isMedium(g.engine, r));
  assert.deepEqual(media.sort(), COINS);
  for (const item of ['item_ration', 'item_bread', 'item_staff', 'item_beeswax']) assert.equal(isMedium(g.engine, resourceOfItem(g.engine, item)), false, item);
});

test('开局起始食品有材料且能吃：每个发起始物的出身都带干粮，干粮能减此人的饿', async () => {
  const entries = [];
  const walk = (o) => { if (o && typeof o === 'object') { if (Array.isArray(o.startingItems)) entries.push(o); Object.values(o).forEach(walk); } };
  walk(ORIGINS);
  assert.ok(entries.length > 0);
  assert.ok(entries.every((e) => e.startingItems.some((x) => x.item === 'item_ration')));
  const { g, who } = await boot();
  assert.ok(ITEMS.item_ration.material.length > 0);
  assert.equal(Math.round(ITEMS.item_ration.material.reduce((s, m) => s + m.share, 0) * 100), 100);
  assert.equal(g.advance(720).ok, true);
  const courses = needCourses(g.engine, g.state, who, clockMinute(g.engine, g.state));
  for (const item of ['item_ration', 'item_bread', 'item_oat_flatbread', 'item_milk', 'item_salt_fish']) {
    assert.ok(courses.some((c) => pieceRelief(g.engine, g.state, who, item, c) > 0n), item);
  }
});

test('做工中途读数下降：开工时准入的活照原计划结算，按实际耗时练习', async () => {
  const { g, who } = await boot();
  const SKILL = 'skill_life_0_core';
  const read = () => Number(skillValue(g.engine, g.state, who, SKILL).value);
  ok(runTransaction(g.engine, g.state, (tx) => { practice(g.engine, g.state, { subject: who, skill: SKILL, source: 'lsrc_practice', minutes: 60000, difficulty: 100 }, tx); }));
  // 到备着石臼的共用灶房，燕麦经账本给到身上。
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: 'bld_lq_kitchen' }] }));
  ok(runTransaction(g.engine, g.state, (tx) => {
    const account = openAccount(g.engine, g.state, who, { kind: 'res_oats' }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_oats', qty: 16000 }, { account, delta: 16000 }], reason: 'verb_grant' }, tx);
  }));
  // 不喝水等到快要掉档的时候开工。
  const parched = () => g.state.statuses?.[who]?.status_thirsty?.severity ?? 0;
  for (let i = 0; i < 800 && parched() < 0.47; i++) assert.equal(g.advance(10).ok, true);
  assert.ok(parched() >= 0.47 && parched() < 0.5, `前提：开工时还没掉档 ${parched()}`);
  const before = read();
  // 取总上限内做得下的最大批数：耗时按开工读数算。
  const minutesOf = (n) => craftCost(g.engine, 'recipe_pound_oat_meal', before, n).minutes;
  let batches = 1;
  while (batches < 8 && minutesOf(batches + 1) <= 480) batches++;
  const trained = Number(g.state.skills[who][SKILL].stored);
  const r = g.act({ act: 'act_craft', targets: { recipe: 'recipe_pound_oat_meal' }, numbers: { batches } });
  ok(r);
  assert.equal(r.advancedMinutes, minutesOf(batches), '按开工时的计划走完');
  assert.ok(parched() >= 0.5 && read() < before, `前提：做工期间掉了档、读数下降 ${before} -> ${read()} ${parched()}`);
  assert.ok(craftCost(g.engine, 'recipe_pound_oat_meal', read(), batches).minutes > r.advancedMinutes, '前提：按到期读数重算会更久');
  assert.equal(accountsOf(g.engine, g.state, who).filter((a) => a.resource === 'res_oat_flour').reduce((s, a) => s + a.balance, 0), 2000 * batches);
  const expected = afterPractice(trained, r.advancedMinutes);
  assert.ok(Math.abs(Number(g.state.skills[who][SKILL].stored) - expected) < 0.05, `练习按实际分钟 ${g.state.skills[who][SKILL].stored} vs ${expected}`);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('身毁重塑：住处边保留；拾回旧身衣物、穿上、脱下、回住处存放', async () => {
  const { g, who } = await boot();
  const kinds = () => holdingsOf(g.engine, g.state, who).map((e) => e.kind);
  const lodging = holdingsOf(g.engine, g.state, who).find((e) => e.kind === 'hk_lodges').subject;
  const spawn = zoneOf(g, who);
  assert.ok(kinds().includes('hk_wearing'));
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: 'loc_water_river_dahe' }] }));
  ok(g.submitProposal({ effects: [{ op: 'destroy', entity: who }] }));
  assert.ok(kinds().includes('hk_lodges'), '住处不随身毁关闭');
  assert.equal(kinds().includes('hk_wearing'), false, '衣物留在尸地');
  for (let i = 0; i < 800 && terminated(g.engine, g.state, who).ok; i++) assert.equal(g.advance(360).ok, true);
  assert.equal(terminated(g.engine, g.state, who).ok, false);
  ok(pickFrom(g, who, 'act_stow_pick', 'res_clothes', { qty: 1 }));
  ok(pickFrom(g, who, 'act_stow_wear', 'res_clothes', {}));
  assert.ok(kinds().includes('hk_wearing'));
  assert.equal(entry(g, who, 'act_stow_wear')?.slots.goods.includes('res_clothes') ?? false, false, '穿着的不再能穿');
  ok(pickFrom(g, who, 'act_stow_doff', 'res_clothes', {}));
  assert.equal(kinds().includes('hk_wearing'), false);
  assert.equal(holdingsOf(g.engine, g.state, who).find((e) => e.kind === 'hk_lodges').subject, lodging);
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: spawn }] }));
  ok(pickFrom(g, who, 'act_stow_put', 'res_clothes', { qty: 1 }));
  assert.ok(accountsOf(g.engine, g.state, who).some((a) => a.resource === 'res_clothes' && a.balance === 1 && lotSpot(g.engine, g.state, a.account) !== null));
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('够不着的自己残骸拾不回：离开尸地后菜单不列，直接提交也被拒、账不动', async () => {
  const { g, who } = await boot();
  const spawn = zoneOf(g, who);
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: 'loc_water_river_dahe' }] }));
  ok(g.submitProposal({ effects: [{ op: 'destroy', entity: who }] }));
  for (let i = 0; i < 800 && terminated(g.engine, g.state, who).ok; i++) assert.equal(g.advance(360).ok, true);
  const left = () => Object.keys(g.state.accounts).filter((h) => h !== who).flatMap((h) => accountsOf(g.engine, g.state, h))
    .filter((a) => a.resource === 'res_clothes' && a.balance > 0 && lotSpot(g.engine, g.state, a.account) !== null);
  const [remains] = left();
  assert.ok(remains, '前提：旧身衣物留在尸地');
  assert.ok(entry(g, who, 'act_stow_pick').slots.goods.includes('res_clothes'), '前提：在尸地够得着');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: spawn }] }));
  assert.notEqual(zoneOf(g, who), 'loc_water_river_dahe');
  assert.equal(entry(g, who, 'act_stow_pick')?.slots.goods.includes('res_clothes') ?? false, false);
  const r = g.submitProposal({ effects: [{ op: 'stow', actor: who, account: remains.account, qty: 1, direction: 'stowdir_pick' }] });
  assert.deepEqual([r.ok, r.code], [false, 'E-ACT-PRECONDITION'], JSON.stringify(r));
  assert.deepEqual(left().map((a) => [a.account, a.balance]), [[remains.account, remains.balance]]);
});

test('身上与存放只列有余额的账户；持有物带模板行；需要都有中文名', async () => {
  const { g, who } = await boot();
  const self = g.menu(who).self;
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const a of accountsOf(g.engine, g.state, who).filter((x) => physicalItemOf(g.engine, x.resource) === 'item_ration' && x.balance > 0)) {
      post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: a.resource, qty: a.balance }], reason: 'verb_grant' }, tx);
    }
  }));
  const now = g.menu(who).self;
  assert.ok(self.carried.some((a) => a.resource === 'res_ration'));
  assert.equal(now.carried.some((a) => a.resource === 'res_ration'), false);
  assert.ok([...now.carried, ...now.stored].every((a) => Number(a.balance) > 0));
  assert.ok(now.holdings.some((h) => h.kind === 'hk_wearing' && h.template === 'item_clothes'), JSON.stringify(now.holdings));
  assert.ok(now.needs.length > 0);
  for (const n of now.needs) assert.ok(LABELS[n.need]?.label, n.need);
});

test('不变慢件数：全背得动时恰为上限（1..10）', async () => {
  const { g, who } = await boot();
  for (let max = 1; max <= 10; max++) assert.equal(unslowedPieces(g.engine, g.state, who, 0.001, max), max);
  assert.equal(unslowedPieces(g.engine, g.state, who, 10000, 10), 0);
  // 超过 32 位的上限（料堆可取件数可以很大）：不增负重时恰为上限。
  for (const max of [2 ** 31, 2 ** 32 + 5, Number.MAX_SAFE_INTEGER]) assert.equal(unslowedPieces(g.engine, g.state, who, 0, max), max);
});

test('路网结果按季节状态复用：过了一天、季节没变，仍是同一份', async () => {
  const { g } = await boot();
  const routes = json('world/geo/routes.json');
  const row = (Array.isArray(routes) ? routes : routes.rows).find((r) => r.modes.includes('walk') && g.engine.bake.placeTree.parentOf.has(r.from) && g.engine.bake.placeTree.parentOf.has(r.to));
  const first = roadBetween(g.engine, g.state, row.from, row.to);
  assert.equal(g.advance(1440).ok, true);
  assert.equal(roadBetween(g.engine, g.state, row.from, row.to).path, first.path);
});

test('入口兜底回包自己抛错时不产生未处理的拒绝', async () => {
  let route;
  const { requestCap } = createRouterCaps({ post: (_path, f) => { route = f; } });
  requestCap.on('input', () => {});
  const leaked = [];
  const catchLeak = (e) => leaked.push(e);
  process.on('unhandledRejection', catchLeak);
  try {
    const req = Object.assign(Readable.from([]), { headers: {} });
    const broken = () => { throw new Error('socket gone'); };
    route(req, { set: broken, send: broken, status: broken, json: broken });
    await new Promise((resolve) => setTimeout(resolve, 200));
  } finally { process.off('unhandledRejection', catchLeak); }
  assert.deepEqual(leaked, []);
});
