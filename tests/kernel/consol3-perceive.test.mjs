// 收口三：统一此处投影 perceive（盲审 12-10 Q1-1b、系统性根因 12-11 病根 1；总纲 6.1 黄金原语五、G-08；李白 12-11 收口三裁定）。
// 「站在这里看得见什么」只由 social/observer.mjs#perceive 一处算：view 的 scene 现给眼前的；别处只给上次亲见的（recalled、self.stored 的 seenAgo），不读别处的真值。
// 真实宿主与真实开局，不 mock、不改数据。前提用生产入口造（walk / move / stow / take 提案、账本取用与损耗、要约、终止协议），期望值按造出来的前提手算，不抄实现的输出。
// 眼前的取用点（scene.sources）按唯一判法列（place/resource-field.mjs#drawPointsAt；李白 12-12 裁定）：人在其中的取用设施，加脚下所属的存量单元（镇地面的柴、土）；每行带取用点 place。
// 约定：玩家的移动一律用真实的 walk 原语（启程那一刻看一眼、到场看一眼）；居民的摆位用只写位置的 move 原语（它不经离场通知，所以不撤单、不看最后一眼）。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { lotSpot, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { cancelOffer, postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { householdOf, marketOf, meetAtHome } from '../../server-plugin/rules/economy/surplus.mjs';
import { demandAt } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { ordersSeen } from '../../server-plugin/rules/act/work-mind.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { ASPECT, TALK, VIA, keyedAspect, recall, witness } from '../../server-plugin/rules/social/knowing.mjs';
import { placeOf, zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { believedEmpty, marketBelief, observe, perceive } from '../../server-plugin/rules/social/observer.mjs';
import { adjacentByRoad } from '../../server-plugin/rules/travel/routes.mjs';
import { terminate } from '../../server-plugin/rules/lifecycle/terminate.mjs';
import { startHost, view, saveAt, loadAt } from '../support/wire-host.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { standsUntil } from '../support/offer-window.mjs';

const WELL = 'bld_well_bs';
const WATER = { stockResource: 'res_mat_water', product: 'res_water' };
const POT = 'res_cooking_pot';
const JAR = 'res_clay_pot';
const COIN = 'res_coin_civic';
const OATS = 'res_oats';
/** 镇地面上的两种散装固体存量（存量代号、账上的存量资源、取出来的产物）。 */
const CLAY = { stock: 'mat_potter_clay', stockResource: 'res_mat_potter_clay', product: 'res_clay' };
const OAK = { stock: 'mat_oak', stockResource: 'res_mat_oak', product: 'res_wood' };

/** @type {import('playwright-core').Browser} */
let browser;
before(async () => { browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' }); });
after(async () => { await browser.close(); });

/** 开一局并选好来历。 @param {string} tag */
async function opened(tag) {
  const root = testTempRoot(tag);
  const h = await startHost({ saveRoot: root });
  const g = h.world;
  const a = g.menu(null).affordances.find((/** @type {any} */ x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((/** @type {any} */ _, /** @type {number} */ i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  const who = g.menu(null).self.subject;
  return { ...h, g, who, residents: Object.keys(g.state.minds).sort(), done: async () => { await h.close(); removeTempRoot(root); } };
}

const now = (g) => clockMinute(g.engine, g.state);
const spot = (g, id) => placeOf(g.engine, g.state, id);
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));
/** 居民摆位：只写位置的 move 原语（不花时间、不经离场通知）。 */
const move = (g, subject, to) => {
  ok(g.submitProposal({ effects: [{ op: 'move', subject, to }] }));
  assert.equal(spot(g, subject), to, `前提：${subject} 到了 ${to}`);
};
/** 玩家走路：真实的 walk 原语（花真实的步行分钟；启程看一眼、到场看一眼）。返回启程的时刻。 */
const walk = (g, who, to) => {
  const left = now(g);
  ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: to }] }));
  assert.equal(spot(g, who), to, `前提：${who} 走到了 ${to}`);
  return left;
};
const seen = (g) => g.menu(null);
const scene = (g) => seen(g).scene;
const peopleIds = (s) => s.people.map((/** @type {any} */ p) => p.id);
/** 一张（资源，件数串）表里某种资源的件数合计。 */
const qtyOf = (rows, resource, field = 'qty') => rows.filter((/** @type {any} */ r) => r.resource === resource).reduce((/** @type {bigint} */ n, /** @type {any} */ r) => n + BigInt(r[field]), 0n);
/** 眼前的取用点余量里这口井的那几行。 */
const atWell = (g) => scene(g).sources.filter((/** @type {any} */ s) => s.place === WELL);
/** 井水的一行（眼前的取用点余量）。 */
const waterRow = (qty) => ({ place: WELL, stock: 'mat_water', product: 'res_water', qty: String(qty) });
const waterAt = (g) => ({ unit: String(dim(g.engine, g.state, 'place', WELL, 'accessStock').value), ...WATER });
const wellLeft = (g) => stockTakeAvailable(g.engine, g.state, waterAt(g));
/** 账本唯一取用入口从井里取 qty 件记到 holder 名下（不推时钟）。 */
const draw = (g, holder, qty) => ok(runTransaction(g.engine, g.state, (tx) => postStockTake(g.engine, g.state, { ...waterAt(g), qty, holder, reason: 'verb_take' }, tx)));
/** 经账本给一批货（开局来源）。返回账户串。 */
const give = (g, holder, resource, qty) => {
  let account = '';
  ok(runTransaction(g.engine, g.state, (tx) => {
    account = openAccount(g.engine, g.state, holder, { kind: resource }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  }));
  return account;
};
/** 本人随身、数量为正、放得下的一样东西放下一件（put 提案真的接受才算）。返回放下的资源。 */
const putDown = (g, who, skip = []) => {
  for (const a of accountsOf(g.engine, g.state, who).filter((x) => x.balance > 0 && !skip.includes(x.resource) && lotSpot(g.engine, g.state, x.account) === null)) {
    const r = g.submitProposal({ effects: [{ op: 'stow', actor: who, account: a.account, qty: 1, direction: 'stowdir_put' }] });
    if (r.ok === true) return a.resource;
  }
  throw new Error('前提：本人随身应有放得下的东西');
};
/** who 当场拿一枚铜钱求购 qty 只陶罐（真实的挂单入口 postOffer）；to 给了就只向那一个人求购（定向单），不给就是摆给大家的。返回挂出的单。 */
const bidJars = (g, who, coin, qty, to = null) => {
  let offer;
  ok(runTransaction(g.engine, g.state, (tx) => {
    const wantTo = openAccount(g.engine, g.state, who, { kind: JAR }, 'purpose_general', tx);
    offer = postOffer(g.engine, g.state, { from: coin, qty: 1, wantTo, wantQty: qty, counterparty: to, expiresAtMinute: now(g) + 1000 }, tx);
  }));
  return offer;
};
/** 居民 id 站在 market 上看见有人求购几只陶罐（居民看市集的生产读口 trade-mind.mjs#demandAt）。 */
const jarsWanted = (g, id, market) => {
  const seen = demandAt(g.engine, g.state, id, market, now(g));
  assert.notEqual(seen, null, `前提：${id} 站在市集上`);
  return seen.get(JAR) ?? 0n;
};
/** 居民 id 看过市集之后记着有人要几只陶罐（备货的输入，生产读口 work-mind.mjs#ordersSeen；原来什么都不记着）；没记即 undefined。 */
const jarsNoted = (g, id, market) => ordersSeen(g.engine, g.state, id, market, now(g), needCourses(g.engine, g.state, id, now(g)), {})[JAR];
/** 此处投影里 id 眼前摆着的单：[代号, 挂单人在不在场]。 */
const offersBefore = (g, id) => perceive(g.engine, g.state, id, now(g)).offers.map((x) => [x.offer.id, x.makerHere]);
/** 手上没事的居民里的一位陶匠与两位别的居民（都挪到 market 上）。 */
const marketCast = (g, residents, market) => {
  const idle = residents.filter((r) => g.state.activities?.[r] === undefined);
  const crafty = (/** @type {string} */ r) => g.state.skills?.[r]?.skill_craft_pottery !== undefined;
  const potter = idle.find(crafty);
  const [buyer, friend] = idle.filter((r) => !crafty(r));
  assert.ok(potter !== undefined && buyer !== undefined && friend !== undefined, '前提：有一位手上没事的陶匠和两位手上没事的别的居民');
  for (const id of [buyer, friend, potter]) move(g, id, market);
  return { potter, buyer, friend };
};
/** 本聚落驻地大路直通的邻近聚落驻地。 */
const neighbourSeat = (g, from) => {
  const org = governorOf(g.engine, g.state, from).org;
  const seats = adjacentByRoad(g.engine, String(dim(g.engine, g.state, 'org', org, 'seat').value));
  assert.ok(seats.length > 0, '前提：有大路直通的邻镇');
  return String(seats[0]);
};
/** 玩家经菜单打水（真实入口；人须在井边）。 */
const takeWater = (g) => {
  const take = g.menu(null).affordances.find((/** @type {any} */ x) => x.act === 'act_take_stock');
  return g.act({ act: take.act, slots: { point: take.slots.point.indexOf(WELL), stock: take.slots.stock.indexOf('mat_water'), method: take.slots.method.indexOf('hmethod_draw_liquid') }, numbers: { minutes: 1 } });
};
/** 身上三张表恒一致：随身加存放，恰是名下账户里余额为正的实物（不丢、不双份）。 */
const consistent = (v, label) => {
  const physical = new Set(v.measures.map((/** @type {any} */ m) => m.resource));
  const key = (/** @type {any} */ a) => `${a.resource}:${a.purpose}:${a.balance}`;
  assert.deepEqual([...v.self.carried, ...v.self.stored].map(key).sort(), v.self.accounts.filter((/** @type {any} */ a) => physical.has(a.resource) && BigInt(a.balance) > 0n).map(key).sort(), `${label}：随身 + 存放 = 账户`);
};
/** 回包里本人某种资源的合计（随身 + 存放）。 */
const heldInView = (v, resource) => qtyOf(v.self.carried, resource, 'balance') + qtyOf(v.self.stored, resource, 'balance');
/** 账上本人某种资源的合计（真值）。 */
const heldInLedger = (g, who, resource) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === resource).reduce((n, a) => n + BigInt(a.balance), 0n);

test('1. 井快见底时离开：别处只给上次亲见的余量（带多久之前看见的），别人再取它也不变；回到现场立刻是真实值；取空后离开记得的是 0', async () => {
  const h = await opened('p3-source-');
  try {
    const { g, who, residents } = h;
    const home = spot(g, who);
    assert.deepEqual(atWell(g), [], '人在落脚处：远处的井不在眼前');
    assert.deepEqual(seen(g).recalled.sources, [], '还没去过井边：不记得任何余量（常住的人只知道那里有井）');
    walk(g, who, WELL);
    draw(g, residents[0], wellLeft(g) - 50000);
    // 离开前的那一刻亲见的数（启程即看一眼）。
    const left = wellLeft(g);
    assert.deepEqual(atWell(g), [waterRow(left)]);
    assert.deepEqual(seen(g).recalled.sources, [], '人就在井边：这口井在眼前，不在「记得的别处」里');
    const leftAt = walk(g, who, home);
    const recalled = () => seen(g).recalled.sources.filter((/** @type {any} */ r) => r.place === WELL);
    assert.deepEqual(atWell(g), [], '回到落脚处：井不在眼前');
    assert.deepEqual(recalled(), [{ place: WELL, stock: 'mat_water', product: 'res_water', qty: String(left), seenAgo: now(g) - leftAt }], '别处的井：上次亲见的余量与那是多久之前');
    // 人不在场时别人把井取到只剩两件：本人没看见，记得的不变。
    draw(g, residents[0], wellLeft(g) - 2);
    assert.equal(wellLeft(g), 2, '前提：井里真的只剩两件');
    assert.deepEqual(recalled(), [{ place: WELL, stock: 'mat_water', product: 'res_water', qty: String(left), seenAgo: now(g) - leftAt }], '没看见的变化不反映');
    // 回到现场：立刻是真实值，不再是记得的。
    walk(g, who, WELL);
    const backAt = now(g);
    const real = wellLeft(g);
    assert.notEqual(real, left, '前提：真值与离开时不同');
    assert.deepEqual(atWell(g), [waterRow(real)], '到场即现看');
    assert.deepEqual(recalled(), []);
    // 取空（见底）后离开：记得的是 0。
    if (real > 0) draw(g, residents[0], real);
    assert.deepEqual(atWell(g), [waterRow(0)], '见底归零，不出负数不留旧值');
    const dryAt = walk(g, who, home);
    const dry = recalled();
    assert.deepEqual(dry.map((/** @type {any} */ r) => [r.place, r.stock, r.product, r.qty]), [[WELL, 'mat_water', 'res_water', '0']], '离开后记得井已经空了');
    // 「多久之前」从看见这个数的那一刻算：最晚是启程那一眼，最早是这次到场那一眼（到场时已经空了的话）。
    assert.ok(dry[0].seenAgo >= now(g) - dryAt && dry[0].seenAgo <= now(g) - backAt, `seenAgo ${dry[0].seenAgo}`);
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  } finally { await h.done(); }
});

test('2. 走到邻镇：眼前的人和物换成邻镇的；家里的粮在我离开后少了，外地视图不实时变化，走回家才看到真数', async () => {
  const h = await opened('p3-travel-');
  try {
    const { g, who, residents: [a, b] } = h;
    const home = spot(g, who);
    const away = neighbourSeat(g, home);
    move(g, a, home);
    const atHome = seen(g);
    assert.ok(peopleIds(atHome.scene).includes(a), '眼前有同处的人');
    assert.ok(atHome.self.stored.length > 0 && atHome.self.stored.every((/** @type {any} */ s) => s.place === home && s.seenAgo === undefined), '前提：开局存放的东西在落脚处，现看的不带 seenAgo');
    consistent(atHome, '在家');
    const oatsAtHome = qtyOf(atHome.self.stored, OATS, 'balance');
    assert.ok(oatsAtHome > 10n, '前提：家里放着燕麦');
    // 自己放着的东西眼前看得见，标着是自己的；不出任何账户串与别人的归属代号。
    assert.equal(qtyOf(atHome.scene.goods.filter((/** @type {any} */ r) => r.mine), OATS), oatsAtHome, '眼前地上自己的燕麦 = 存放栏的燕麦');
    for (const row of atHome.scene.goods) assert.deepEqual(Object.keys(row).sort(), ['mine', 'qty', 'resource']);

    const leftAt = walk(g, who, away);
    move(g, b, away);
    const there = seen(g);
    assert.ok(peopleIds(there.scene).includes(b), '邻镇眼前的人');
    assert.equal(peopleIds(there.scene).includes(a), false, '原处的人不再出现');
    assert.equal(qtyOf(there.scene.goods, OATS), 0n, '家里的燕麦不在邻镇的眼前');
    // 走远了：原处脚下那片地的柴、土与原处的井都不在邻镇的眼前，只凭记得的（带着多久之前看见的）。
    const homePoints = new Set(atHome.scene.sources.map((/** @type {any} */ s) => s.place));
    assert.ok(homePoints.size > 0, '前提：在家时眼前有脚下那片地的柴、土');
    assert.equal(there.scene.sources.some((/** @type {any} */ s) => homePoints.has(s.place) || s.place === WELL), false, '原处的取用点不在邻镇的眼前');
    const farGround = there.recalled.sources.filter((/** @type {any} */ r) => homePoints.has(r.place));
    assert.deepEqual(farGround.map((/** @type {any} */ r) => [r.place, r.stock, r.product, r.qty]).sort(), atHome.scene.sources.map((/** @type {any} */ s) => [s.place, s.stock, s.product, s.qty]).sort(), '原处脚下的柴、土：只给离开时看见的数');
    for (const r of farGround) assert.ok(r.seenAgo >= now(g) - leftAt, `带着多久之前看见的：${r.seenAgo}`);
    // 家里的存放：只给离家时亲见的数与那是多久之前。
    const remembered = there.self.stored.filter((/** @type {any} */ s) => s.place === home);
    assert.equal(qtyOf(remembered, OATS, 'balance'), oatsAtHome, '外地：家里的燕麦按离家时看见的给');
    for (const s of remembered) assert.equal(s.seenAgo, now(g) - leftAt, '带着「多久之前看见的」');
    consistent(there, '在外地');
    // 人不在家时家里的燕麦少了（经账本记入损耗去处）：没看见，外地视图不变。
    const lot = accountsOf(g.engine, g.state, who).find((x) => x.resource === OATS && x.balance > 10 && lotSpot(g.engine, g.state, x.account) !== null);
    const onBooks = heldInLedger(g, who, OATS);
    ok(runTransaction(g.engine, g.state, (tx) => post(g.engine, g.state, { legs: [{ account: lot.account, delta: -10 }, { sink: 'sink_loss', resource: OATS, qty: 10 }], reason: 'verb_take' }, tx)));
    assert.equal(heldInLedger(g, who, OATS), onBooks - 10n, '前提：账上真的少了十件');
    const after = seen(g);
    assert.equal(qtyOf(after.self.stored.filter((/** @type {any} */ s) => s.place === home), OATS, 'balance'), oatsAtHome, '外地视图不实时变化');
    assert.equal(heldInView(after, OATS), heldInView(there, OATS), '身上的账也按知道的给，不漏真值');
    consistent(after, '家里变了之后');
    // 在邻镇放下一件：眼前地上多一件自己的；家里的没跟过来。
    const brought = putDown(g, who);
    const laid = seen(g);
    assert.equal(qtyOf(laid.scene.goods.filter((/** @type {any} */ r) => r.mine), brought), qtyOf(there.scene.goods.filter((/** @type {any} */ r) => r.mine), brought) + 1n, '邻镇地上的东西');
    consistent(laid, '在邻镇放下之后');
    // 走回家：立刻是真数，不带 seenAgo；邻镇放下的那件改成记得的。
    walk(g, who, home);
    const back = seen(g);
    assert.equal(qtyOf(back.self.stored.filter((/** @type {any} */ s) => s.place === home), OATS, 'balance'), oatsAtHome - 10n, '到家即现看');
    assert.ok(back.self.stored.filter((/** @type {any} */ s) => s.place === home).every((/** @type {any} */ s) => s.seenAgo === undefined));
    assert.ok(back.self.stored.some((/** @type {any} */ s) => s.place === away && s.resource === brought && typeof s.seenAgo === 'number'), '邻镇放下的那件只凭记得');
    consistent(back, '回到家');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  } finally { await h.done(); }
});

test('3. 人走了、单还摆着：回包标明挂单人不在场；人回来即不标；此处投影带真实的在场标记；记行情只算挂单人在场的单', async () => {
  const h = await opened('p3-offer-');
  try {
    const { g, who, residents: [a] } = h;
    const home = spot(g, who);
    const away = neighbourSeat(g, home);
    move(g, a, home);
    const jar = give(g, a, JAR, 1);
    const coin = give(g, a, COIN, 5);
    let offer;
    ok(runTransaction(g.engine, g.state, (tx) => { offer = postOffer(g.engine, g.state, { from: jar, qty: 1, wantTo: coin, wantQty: 3, expiresAtMinute: standsUntil(g) }, tx); }));
    const rowOf = () => seen(g).offers.find((/** @type {any} */ o) => o.id === offer.id);
    assert.ok(rowOf(), '同处的人摆的单看得见');
    assert.equal(Object.hasOwn(rowOf(), 'makerAway'), false, '挂单人在场：不标');
    assert.deepEqual(perceive(g.engine, g.state, who, now(g)).offers.map((x) => [x.offer.id, x.makerHere]), [[offer.id, true]]);
    // 看一眼记行情（写知情的同一个入口）：挂单人在场，记下这张卖单（一只罐）。
    const look = () => ok(runTransaction(g.engine, g.state, (tx) => observe(g.engine, g.state, who, now(g), false, tx)));
    const asks = () => [...(marketBelief(g.engine, g.state, who, home, now(g))?.asks ?? [])].map(([resource, n]) => [resource, String(n)]);
    look();
    assert.deepEqual(asks(), [[JAR, '1']], '挂单人在场：这张卖单记进行情');
    // 挂单人被挪走（只写位置的 move 原语不经离场通知，单还摆着）：标明不在场。
    move(g, a, away);
    assert.equal(rowOf()?.makerAway, true, '人走了单还在：标明挂单人不在场');
    assert.deepEqual(perceive(g.engine, g.state, who, now(g)).offers.map((x) => [x.offer.id, x.makerHere]), [[offer.id, false]]);
    assert.equal(peopleIds(scene(g)).includes(a), false, '眼前的人里没有他');
    // 再看一眼：摊前没人的单不算行情（原来记着有、现在没有在场的了，改记一次「没有了」）。
    look();
    assert.deepEqual(asks(), [], '挂单人不在场：不记进行情');
    move(g, a, home);
    assert.equal(Object.hasOwn(rowOf(), 'makerAway'), false, '人回来了：不标');
  } finally { await h.done(); }
});

test('4. 连续取、放、拿，再存档读档：眼前的物与身上的物始终一致，不丢、不双份；读档后眼前、记得的、身上逐项相同', async () => {
  const h = await opened('p3-save-');
  try {
    const { g, who, base, residents } = h;
    walk(g, who, WELL);
    move(g, residents[0], WELL);
    const same = (label) => {
      const v = seen(g);
      consistent(v, label);
      for (const resource of ['res_water', POT, JAR]) {
        assert.equal(heldInView(v, resource), heldInLedger(g, who, resource), `${label}：${resource} 身上与账上一致`);
        assert.equal(qtyOf(v.scene.goods.filter((/** @type {any} */ r) => r.mine), resource), qtyOf(v.self.stored.filter((/** @type {any} */ s) => s.place === WELL), resource, 'balance'), `${label}：${resource} 眼前地上自己的 = 存放在这儿的`);
      }
      return v;
    };
    same('到井边');
    ok(takeWater(g));
    const full = heldInLedger(g, who, 'res_water');
    assert.ok(full > 0n, '前提：打到了水');
    same('打水后');
    // 连着放下、拿起、再放下一口装着水的锅：水跟着锅走，件数一件不多一件不少。
    const pot = () => accountsOf(g.engine, g.state, who).find((x) => x.resource === POT && x.balance > 0).account;
    for (const [direction, label] of [['stowdir_put', '放下锅'], ['stowdir_pick', '拿起锅'], ['stowdir_put', '再放下锅']]) {
      ok(g.submitProposal({ effects: [{ op: 'stow', actor: who, account: pot(), qty: 1, direction }] }));
      const v = same(label);
      assert.equal(heldInView(v, 'res_water'), full, `${label}：水不丢、不双份`);
    }
    const laid = seen(g);
    assert.ok(qtyOf(laid.scene.goods.filter((/** @type {any} */ r) => r.mine), POT) === 1n && qtyOf(laid.scene.goods.filter((/** @type {any} */ r) => r.mine), 'res_water') > 0n, '锅与锅里的水都在眼前地上');
    // 存档 → 再走几步（世界变了）→ 读档：回包的眼前、记得的别处、身上，与存档那一刻逐项相同。
    const atSave = (await view(base)).json;
    assert.equal(atSave.result, 'ok', JSON.stringify(atSave));
    assert.equal((await saveAt(base, 1)).json.result, 'ok');
    ok(g.act({ act: 'act_wait', numbers: { minutes: 7 } }));
    draw(g, residents[0], 3);
    assert.notDeepEqual((await view(base)).json.scene, atSave.scene, '前提：存档之后世界变了');
    assert.equal((await loadAt(base, 1)).json.result, 'ok');
    const loaded = (await view(base)).json;
    assert.deepEqual({ scene: loaded.scene, recalled: loaded.recalled, self: loaded.self, offers: loaded.offers, here: loaded.here }, { scene: atSave.scene, recalled: atSave.recalled, self: atSave.self, offers: atSave.offers, here: atSave.here });
    consistent(loaded, '读档后');
  } finally { await h.done(); }
});

test('5. 线上回包：别处的人、别处的货与归属、别处的单一律不出现；人不在井边打水被拒', async () => {
  const h = await opened('p3-leak-');
  try {
    const { g, who, base, residents } = h;
    const home = spot(g, who);
    const [near, seller] = residents;
    move(g, near, home);
    // 别处（井边）有人摆着一张单；别处各家放着各家的货。
    move(g, seller, WELL);
    const jar = give(g, seller, JAR, 1);
    const coin = give(g, seller, COIN, 5);
    let offer;
    ok(runTransaction(g.engine, g.state, (tx) => { offer = postOffer(g.engine, g.state, { from: jar, qty: 1, wantTo: coin, wantQty: 3, expiresAtMinute: standsUntil(g) }, tx); }));
    const far = residents.filter((id) => spot(g, id) !== home);
    const houses = [...new Set(residents.map((id) => householdOf(g.engine, g.state, id).house).filter((x) => typeof x === 'string'))];
    assert.ok(far.length > 0 && houses.length > 0 && home !== WELL, '前提：有人在别处、别处有家户的货，本人不在井边');
    const reply = (await view(base)).json;
    assert.equal(reply.result, 'ok', JSON.stringify(reply));
    assert.ok(peopleIds(reply.scene).includes(near), '同处的人在回包里');
    const text = JSON.stringify(reply);
    for (const id of far) assert.equal(text.includes(`"${id}"`), false, `${id} 在别处`);
    for (const house of houses) assert.equal(text.includes(`"${house}"`), false, `家户 ${house} 的归属代号不下发`);
    assert.equal(text.includes(`"${offer.id}"`), false, '别处的单不下发');
    assert.deepEqual(reply.scene.sources.filter((/** @type {any} */ s) => s.place === WELL), [], '井在别处：它的余量不下发');
    assert.deepEqual(reply.recalled.sources, [], '没去看过：也没有记得的余量');
    // 眼前地上的东西恰是这一处的：按账上此处的批次手算（资源，是不是本人的）合计；别处的货不在内。
    const want = new Map();
    for (const holder of Object.keys(g.state.accounts)) {
      for (const x of accountsOf(g.engine, g.state, holder)) {
        const at = lotSpot(g.engine, g.state, x.account);
        if (x.balance <= 0 || at === null || zoneAt(g.engine, g.state, at) !== home || !reply.measures.some((/** @type {any} */ m) => m.resource === x.resource)) continue;
        const key = `${x.resource}:${holder === who}`;
        want.set(key, (want.get(key) ?? 0n) + BigInt(x.balance));
      }
    }
    assert.deepEqual(reply.scene.goods.map((/** @type {any} */ r) => `${r.resource}:${r.mine}=${r.qty}`).sort(), [...want].map(([k, n]) => `${k}=${n}`).sort());
    // 人不在井边打水：菜单不列这口井，直接提案被拒（不在同一处），状态与时钟不变。
    const take = g.menu(null).affordances.find((/** @type {any} */ x) => x.act === 'act_take_stock');
    assert.equal((take?.slots.point ?? []).includes(WELL), false, '不在跟前的井不列');
    const snap = JSON.stringify(g.state);
    const r = g.submitProposal({ effects: [{ op: 'take', actor: who, place: WELL, stock: 'mat_water', method: 'hmethod_draw_liquid', effortMinutes: 1 }] });
    assert.deepEqual([r.ok, r.code, r.facts?.reason, r.advancedMinutes], [false, 'E-ACT-PRECONDITION', 'why_not_same_place', 0]);
    assert.equal(JSON.stringify(g.state), snap, '被拒不动账、不走时钟');
  } finally { await h.done(); }
});

test('6. 中途变化：别人在井边打水、走开、死去，东西放下又拿起，下一次看立即反映；人按 id 升序、不含本人', async () => {
  const h = await opened('p3-change-');
  try {
    const { g, who, residents } = h;
    walk(g, who, WELL);
    const [a, b] = residents.filter((r) => g.state.activities?.[r] === undefined);
    assert.ok(a !== undefined && b !== undefined, '前提：有两位手上没事的居民');
    move(g, a, WELL);
    move(g, b, WELL);
    const ids = peopleIds(scene(g));
    assert.ok(ids.includes(a) && ids.includes(b));
    assert.equal(ids.includes(who), false);
    assert.deepEqual(ids, [...ids].sort());
    // 居民真的打一次水（活动到期落账）：余量照账上少了。
    give(g, a, POT, 1);
    const had = wellLeft(g);
    ok(startActivity(g.engine, g.state, { actor: a, effects: [{ op: 'take', actor: a, place: WELL, stock: 'mat_water', method: 'hmethod_draw_liquid', effortMinutes: 1 }] }, a));
    assert.deepEqual(atWell(g), [waterRow(had)], '开工还没到期：余量没动');
    ok(g.advance(g.state.activities[a].due - now(g)));
    const left = wellLeft(g);
    assert.ok(left < had, '前提：他真的取走了水');
    assert.deepEqual(atWell(g), [waterRow(left)], '别人取了水：下一次看立即反映');
    // 打水的人走开后别人又取：照样立即反映；走开的人不在眼前。
    move(g, a, neighbourSeat(g, WELL));
    assert.equal(peopleIds(scene(g)).includes(a), false, '走开即不见');
    draw(g, b, 3);
    assert.deepEqual(atWell(g), [waterRow(wellLeft(g))]);
    assert.deepEqual(scene(g), scene(g), '连续刷新一致');
    move(g, a, WELL);
    assert.ok(peopleIds(scene(g)).includes(a), '回来即看见');
    ok(runTransaction(g.engine, g.state, (tx) => terminate(g.state, b, 'verb_death_event', null, tx)));
    assert.equal(peopleIds(scene(g)).includes(b), false, '已终止的不算在场的人');
    // 自己的东西放下又拿起。
    const mine = (resource) => qtyOf(scene(g).goods.filter((/** @type {any} */ r) => r.mine), resource);
    const dropped = putDown(g, who);
    assert.equal(mine(dropped), 1n);
    const lying = accountsOf(g.engine, g.state, who).filter((x) => x.resource === dropped && x.balance > 0 && lotSpot(g.engine, g.state, x.account) !== null);
    assert.ok(lying.some((x) => g.submitProposal({ effects: [{ op: 'stow', actor: who, account: x.account, qty: 1, direction: 'stowdir_pick' }] }).ok === true), '前提：拿得回来');
    assert.equal(mine(dropped), 0n, '拿走即减');
  } finally { await h.done(); }
});

test('7. 眼前的设施与集日：站在井边看得出这是水井；集日是人人知道的日子，离下一次开集的分钟按规则表手算', async () => {
  const h = await opened('p3-facility-');
  try {
    const { g, who } = h;
    walk(g, who, WELL);
    const v = seen(g);
    assert.equal(v.scene.facility, String(dim(g.engine, g.state, 'place', WELL, 'intendedType').value));
    const { periodDays, openMinute, closeMinute } = g.engine.docData.tableDocs.economyLedger.rows.find((/** @type {any} */ r) => r.key === 'marketDay').value;
    const { day, minuteOfDay, minute } = v.now;
    const held = day >= periodDays && day % periodDays === 0;
    const open = held && minuteOfDay >= openMinute && minuteOfDay < closeMinute;
    const nextDay = held && minuteOfDay < openMinute ? day : (Math.floor(day / periodDays) + 1) * periodDays;
    assert.deepEqual(v.scene.marketDay, { open, opensIn: open ? null : nextDay * 1440 + openMinute - minute, closesIn: open ? closeMinute - minuteOfDay : null });
  } finally { await h.done(); }
});

test('8. 定向求购的旁观者：甲只向乙求购陶罐，在场的丙（陶匠）和玩家都看不见这张单——眼前的投影、回包、看有人要什么、记着的求购里都没有它，丙拿主意也不据此备货；乙看得见。甲再挂一张公开的，旁观的人才看见、才记下', async () => {
  const h = await opened('p3-directed-');
  try {
    const { g, who, residents } = h;
    const market = marketOf(g.engine, g.state, who);
    assert.ok(market !== null, '前提：本镇有市集');
    walk(g, who, market);
    const { potter, buyer, friend } = marketCast(g, residents, market);
    assert.equal(jarsWanted(g, potter, market), 0n, '前提：市集上还没有人求购陶罐');
    const coin = give(g, buyer, COIN, 5);
    // 甲只向乙求购 2 只陶罐。
    const directed = bidJars(g, buyer, coin, 2, friend);
    assert.deepEqual(offersBefore(g, friend).filter(([id]) => id === directed.id), [[directed.id, true]], '乙：冲他来的单看得见');
    assert.deepEqual(offersBefore(g, potter).filter(([id]) => id === directed.id), [], '丙：定向给别人的单不在眼前的投影里');
    assert.equal(seen(g).offers.some((/** @type {any} */ o) => o.id === directed.id), false, '玩家同是旁观的第三者：回包里也没有这张单');
    assert.equal(jarsWanted(g, friend, market), 2n, '乙看见有人要 2 只');
    assert.equal(jarsWanted(g, potter, market), 0n, '丙看不见这张单：不算有人要陶罐');
    assert.equal(jarsWanted(g, buyer, market), 0n, '甲自己挂的单不算「别人要」');
    assert.equal(jarsNoted(g, potter, market), undefined, '丙记着的求购里没有它');
    // 对照：同一个人再挂一张摆给大家的（连挂两次），旁观的人只看见公开的这一张；乙两张都看得见。
    const open = bidJars(g, buyer, coin, 3);
    assert.deepEqual(offersBefore(g, potter).filter(([id]) => id === directed.id || id === open.id), [[open.id, true]]);
    assert.equal(seen(g).offers.some((/** @type {any} */ o) => o.id === open.id), true, '玩家看得见公开的这张');
    assert.equal(seen(g).offers.some((/** @type {any} */ o) => o.id === directed.id), false);
    assert.equal(jarsWanted(g, potter, market), 3n, '丙只算公开的 3 只');
    assert.equal(jarsWanted(g, friend, market), 5n, '乙两张都算：2 + 3');
    assert.equal(jarsNoted(g, potter, market), '3', '看得见的求购才记下来备货');
    // 公开的那张撤掉，场上只剩定向给乙的那张。丙真的拿一回主意（生产入口）：知情库里不记有人要陶罐（备货只照记着的求购做），也没把这张单接下来做。
    ok(runTransaction(g.engine, g.state, (tx) => { cancelOffer(g.engine, g.state, { offer: open.id, by: buyer }, tx); }));
    assert.equal(jarsWanted(g, potter, market), 0n, '撤掉之后丙眼前又没有人要陶罐');
    assert.equal(jarsWanted(g, friend, market), 2n, '乙眼前还有定向给他的那张');
    decide(g.engine, g.state, potter, now(g));
    const noted = recall(g.engine, g.state, potter, market, ASPECT.orders, now(g));
    assert.equal(noted === null ? undefined : Object(noted.v)[JAR], undefined, '丙拿过主意：没记下有人要陶罐');
    assert.notEqual(g.state.minds?.[potter]?.job?.id, directed.id, '也没把看不见的单接下来做');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  } finally { await h.done(); }
});

test('9. 挂单人走开、单没撤：摊前没人的求购不算有人要——在场的人看有人要什么、记着的求购都不算它；人回来了才又算；连挂两张、撤掉一张，件数跟着变', async () => {
  const h = await opened('p3-absent-');
  try {
    const { g, who, residents } = h;
    const market = marketOf(g.engine, g.state, who);
    assert.ok(market !== null, '前提：本镇有市集');
    const away = neighbourSeat(g, spot(g, who));
    const { potter, buyer } = marketCast(g, residents, market);
    assert.equal(jarsWanted(g, potter, market), 0n, '前提：市集上还没有人求购陶罐');
    const coin = give(g, buyer, COIN, 5);
    // 连挂两张摆给大家的求购：2 只、3 只。
    const first = bidJars(g, buyer, coin, 2);
    const second = bidJars(g, buyer, coin, 3);
    assert.equal(jarsWanted(g, potter, market), 5n, '挂单人在场：两张都算，2 + 3');
    assert.equal(jarsNoted(g, potter, market), '5', '陶匠记下有人要 5 只');
    // 挂单人被挪走（只写位置的 move 原语不经离场通知，两张单都还摆着）。
    move(g, buyer, away);
    assert.deepEqual(offersBefore(g, potter).filter(([id]) => id === first.id || id === second.id), [[first.id, false], [second.id, false]], '前提：单还摆着，挂单人不在场');
    assert.equal(jarsWanted(g, potter, market), 0n, '摊前没人：不算有人要');
    assert.equal(jarsNoted(g, potter, market), undefined, '也不记下来备货');
    // 人回来了：又算；当面撤掉一张，只剩另一张的件数。
    move(g, buyer, market);
    assert.equal(jarsWanted(g, potter, market), 5n, '人回来了：照旧算');
    ok(runTransaction(g.engine, g.state, (tx) => { cancelOffer(g.engine, g.state, { offer: first.id, by: buyer }, tx); }));
    assert.equal(jarsWanted(g, potter, market), 3n, '撤掉 2 只的那张：只剩 3 只');
    assert.equal(jarsNoted(g, potter, market), '3');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  } finally { await h.done(); }
});

test('10. 井里只剩半份水时打水：取到的就是剩下的那些（不是整份、不被拒），井见底归零，眼前与身上的数一致；再打被拒（井干了）且状态不变；走开后记得井是空的', async () => {
  const h = await opened('p3-half-');
  try {
    const { g, who, residents } = h;
    const home = spot(g, who);
    walk(g, who, WELL);
    // 手算：这个来历随身 1 口锅（盛 12 件水）加 2 只陶罐（各 6 件），装满是 24 件（同 alive1-take 用例 1）；井里只留半份 12 件。
    const half = 12;
    draw(g, residents[0], wellLeft(g) - half);
    assert.equal(wellLeft(g), half, '前提：井里只剩半份');
    assert.deepEqual(atWell(g), [waterRow(half)], '眼前看得见只剩这些');
    const had = heldInLedger(g, who, 'res_water');
    const t0 = now(g);
    ok(takeWater(g));
    assert.equal(heldInLedger(g, who, 'res_water') - had, BigInt(half), '取到的恰是剩下的半份');
    assert.equal(now(g) - t0, 1, '人就在井边：只花投入的 1 分钟');
    assert.equal(wellLeft(g), 0, '井见底');
    const v = seen(g);
    assert.deepEqual(v.scene.sources.filter((/** @type {any} */ s) => s.place === WELL), [waterRow(0)], '眼前的余量归零，不出负数、不留旧值');
    consistent(v, '半份水打完');
    assert.equal(heldInView(v, 'res_water'), heldInLedger(g, who, 'res_water'), '回包里身上的水 = 账上的水');
    // 再打一次：井干了，被拒，不动账、不走时钟。
    const snap = JSON.stringify(g.state);
    const r = g.submitProposal({ effects: [{ op: 'take', actor: who, place: WELL, stock: 'mat_water', method: 'hmethod_draw_liquid', effortMinutes: 1 }] });
    assert.deepEqual([r.ok, r.code, r.facts?.reason, r.advancedMinutes], [false, 'E-ACT-PRECONDITION', 'why_source_dry', 0]);
    assert.equal(JSON.stringify(g.state), snap, '被拒不动账、不走时钟');
    // 走开后：记得的是 0，不是走之前某个旧数。
    walk(g, who, home);
    assert.deepEqual(seen(g).recalled.sources.filter((/** @type {any} */ x) => x.place === WELL).map((/** @type {any} */ x) => [x.stock, x.qty]), [['mat_water', '0']], '走开后记得井已经空了');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  } finally { await h.done(); }
});

test('11. 脚下的柴和土：人在屋里、在井边，眼前都看得到脚下这片地（所属存量单元）的柴、土余量，与取用卡的取用点是同一批；在屋里就取得到、取几件眼前少几件；别人取空后归零、再取被拒；同在这片地上的居民当场知道堆空了；走到邻镇就不在眼前，只凭记得的', async () => {
  const h = await opened('p3-ground-');
  try {
    const { g, who, residents } = h;
    const home = spot(g, who);
    const tree = g.engine.bake.placeTree;
    const takeCard = () => g.menu(null).affordances.find((/** @type {any} */ x) => x.act === 'act_take_stock');
    const pointsSeen = () => [...new Set(scene(g).sources.map((/** @type {any} */ s) => s.place))].sort();
    // 取用卡在屋里列出的取用点（写者与菜单的在场判法）：恰一处，是落脚处所属的那片地。
    const [ground, ...more] = takeCard().slots.point;
    assert.ok(ground !== undefined && more.length === 0 && tree.ancestorsOf(home).includes(ground), '前提：在屋里取用卡只列脚下所属的那片地');
    const left = (/** @type {typeof CLAY} */ heap) => stockTakeAvailable(g.engine, g.state, { unit: ground, stockResource: heap.stockResource, product: heap.product });
    const rowOf = (/** @type {typeof CLAY} */ heap) => ({ place: ground, stock: heap.stock, product: heap.product, qty: String(left(heap)) });
    const underfoot = () => scene(g).sources.filter((/** @type {any} */ s) => s.place === ground).sort((/** @type {any} */ a, /** @type {any} */ b) => (a.stock < b.stock ? -1 : 1));
    // 手算：陶土堆 40 m³ × 1800 kg/m³、每件 1 kg = 72000 件（同 econ-pot-chain-rules 文件头）。
    assert.equal(left(CLAY), 72000, '前提：开局土堆是满的');
    assert.ok(left(OAK) > 0, '前提：柴堆里有柴');
    // 人在屋里：眼前就是脚下这片地的柴、土，没有远处的井。
    assert.deepEqual(scene(g).sources.map((/** @type {any} */ s) => [s.place, s.stock, s.product, s.qty]).sort(), [rowOf(OAK), rowOf(CLAY)].map((r) => [r.place, r.stock, r.product, r.qty]).sort(), '屋里：眼前是脚下这片地的柴、土余量');
    assert.equal(underfoot().find((/** @type {any} */ s) => s.stock === CLAY.stock).qty, '72000');
    assert.deepEqual(pointsSeen(), [...takeCard().slots.point].sort(), '屋里：眼前的取用点与取用卡的取用点候选是同一批');
    // 在屋里就取得到：挖 4 件土，人没挪窝，眼前少 4 件，身上多 4 件。
    const had = heldInLedger(g, who, CLAY.product);
    const dig = () => g.submitProposal({ effects: [{ op: 'take', actor: who, place: ground, stock: CLAY.stock, method: 'hmethod_excavate', effortMinutes: 1, maxQty: '4' }] });
    ok(dig());
    assert.equal(spot(g, who), home, '人还在屋里');
    assert.equal(heldInLedger(g, who, CLAY.product) - had, 4n, '挖到 4 件');
    assert.equal(underfoot().find((/** @type {any} */ s) => s.stock === CLAY.stock).qty, String(72000 - 4), '眼前的土少了 4 件');
    // 走到井边：多出井水，脚下的柴、土照样在眼前；与取用卡的取用点候选（水井 + 这片地）是同一批。
    walk(g, who, WELL);
    assert.deepEqual(atWell(g), [waterRow(wellLeft(g))], '井边：井水的余量');
    assert.deepEqual(underfoot(), [rowOf(OAK), rowOf(CLAY)], '井边：脚下这片地的柴、土照样在眼前');
    assert.equal(scene(g).sources.length, 3);
    assert.deepEqual(pointsSeen(), [...takeCard().slots.point].sort(), '井边：眼前的取用点与取用卡的取用点候选是同一批');
    // 别人把土堆取空（账本唯一取用入口）：眼前归零（这一行还在），柴不受影响；再取被拒，不动账、不走时钟。
    ok(runTransaction(g.engine, g.state, (tx) => postStockTake(g.engine, g.state, { unit: ground, stockResource: CLAY.stockResource, product: CLAY.product, qty: left(CLAY), holder: residents[0], reason: 'verb_take' }, tx)));
    assert.equal(left(CLAY), 0, '前提：土堆真的空了');
    const oakSeen = String(left(OAK));
    assert.deepEqual(underfoot().map((/** @type {any} */ s) => [s.stock, s.qty]), [[OAK.stock, oakSeen], [CLAY.stock, '0']], '取空归零，不出负数、不留旧值');
    const snap = JSON.stringify(g.state);
    const r = dig();
    assert.deepEqual([r.ok, r.code, r.facts?.reason, r.advancedMinutes], [false, 'E-ACT-PRECONDITION', 'why_source_dry', 0]);
    assert.equal(JSON.stringify(g.state), snap, '被拒不动账、不走时钟');
    // 居民同一判法：站在这片地上任何一处的居民当场知道土堆空了、柴还有；不在这片地上、也没见过的人不知道（不知道不算空）。
    const onGround = (/** @type {string} */ id) => { const at = spot(g, id); return at !== null && [at, ...tree.ancestorsOf(at)].includes(ground); };
    const near = residents.find((id) => id !== residents[0] && onGround(id));
    const far = residents.find((id) => spot(g, id) !== null && !onGround(id));
    assert.ok(near !== undefined && far !== undefined, '前提：有居民在这片地上，也有居民在别处');
    assert.equal(believedEmpty(g.engine, g.state, near, ground, CLAY.stock, now(g)), true, '同在这片地上的居民：看得见土堆空了');
    assert.equal(believedEmpty(g.engine, g.state, near, ground, OAK.stock, now(g)), false, '柴还有');
    assert.equal(believedEmpty(g.engine, g.state, far, ground, CLAY.stock, now(g)), false, '别处的居民没看见：不当它空');
    // 走到邻镇：这片地的柴、土与那口井都不在眼前，只凭离开时看见的（土是 0）。
    walk(g, who, neighbourSeat(g, home));
    assert.equal(scene(g).sources.some((/** @type {any} */ s) => s.place === ground || s.place === WELL), false, '走远了：不在眼前');
    assert.deepEqual(seen(g).recalled.sources.filter((/** @type {any} */ x) => x.place === ground).map((/** @type {any} */ x) => [x.stock, x.qty]).sort(), [[OAK.stock, oakSeen], [CLAY.stock, '0']], '记得离开时看见的余量');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  } finally { await h.done(); }
});

test('12. 家人在家碰面转述存货：只说家户名下的存货面，各人自己名下放着的货不替他记一份', async () => {
  const h = await opened('p3-kin-');
  try {
    const { g, residents } = h;
    const homeOf = (/** @type {string} */ id) => String(dim(g.engine, g.state, 'person', id, 'homePlace').value);
    const idle = residents.filter((r) => g.state.activities?.[r] === undefined);
    const a = idle.find((r) => {
      const { house, members } = householdOf(g.engine, g.state, r);
      return typeof house === 'string' && members.some((m) => m !== r && idle.includes(m) && homeOf(m) === homeOf(r));
    });
    assert.ok(a !== undefined, '前提：有一户同住一处、手上都没事的两个人');
    const { house, members } = householdOf(g.engine, g.state, a);
    const b = members.find((m) => m !== a && idle.includes(m) && homeOf(m) === homeOf(a));
    for (const id of [a, b]) move(g, id, homeOf(a));
    // a 在别处（井边）见过的两样：家户名下放着的 5 件燕麦、他自己名下放着的 3 件燕麦（经知情库唯一写者记下，同观察写入的形状：资源 → 用途 → 件数串）。
    const ofHouse = keyedAspect(ASPECT.goods, house);
    const ofSelf = keyedAspect(ASPECT.goods, a);
    const houseGoods = { [OATS]: { purpose_general: '5' } };
    ok(runTransaction(g.engine, g.state, (tx) => {
      witness(g.engine, g.state, a, WELL, ofHouse, houseGoods, now(g), VIA.saw, false, tx);
      witness(g.engine, g.state, a, WELL, ofSelf, { [OATS]: { purpose_general: '3' } }, now(g), VIA.saw, false, tx);
    }));
    assert.equal(recall(g.engine, g.state, b, WELL, ofHouse, now(g)), null, '前提：b 还不知道井边放着家里的货');
    assert.ok(TALK.kin.has(ASPECT.goods), '前提：家人之间转述存货面');
    // 在家碰面（生产入口：到家时互相转述见闻）。
    ok(runTransaction(g.engine, g.state, (tx) => meetAtHome(g.engine, g.state, a, now(g), false, tx)));
    const heard = recall(g.engine, g.state, b, WELL, ofHouse, now(g));
    assert.deepEqual([heard?.v, heard?.via, heard?.from], [houseGoods, VIA.told, a], '家户名下的存货：听家人说了');
    assert.equal(recall(g.engine, g.state, b, WELL, ofSelf, now(g)), null, 'a 自己名下的货：b 不替他记一份');
    assert.notEqual(recall(g.engine, g.state, a, WELL, ofSelf, now(g)), null, 'a 自己还记得');
  } finally { await h.done(); }
});

test('网页“眼前”一栏：真实回包画出来全是显示名（不露代号），余量按计量带单位；记得的别处取用点也画出来', async () => {
  const h = await opened('p3-client-');
  try {
    const { g, who, base, residents } = h;
    const home = spot(g, who);
    walk(g, who, WELL);
    move(g, residents[0], WELL);
    const source = (/** @type {string} */ path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    const layout = JSON.parse(source('client/layout.json'));
    const files = { 'layout.json': layout, [layout.i18n.locales]: JSON.parse(source(`world/${layout.i18n.locales}`)), [layout.i18n.labels.zh]: JSON.parse(source(`world/${layout.i18n.labels.zh}`)) };
    const origin = 'http://client.test/';
    /** 把一份真实回包交给真实的客户端代码画出来。 @param {unknown} reply */
    const drawn = async (reply) => {
      const page = await browser.newPage();
      await page.route(`${origin}**`, (route) => {
        const name = route.request().url().slice(origin.length);
        if (name === '') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body></body>' });
        return name.endsWith('.mjs') ? route.fulfill({ contentType: 'text/javascript', body: source(`client/${name}`) }) : route.fulfill({ status: 404 });
      });
      await page.goto(origin);
      await page.evaluate(async ({ data, view: v }) => {
        const net = {
          getJson: async (/** @type {string} */ path) => data[path],
          post: async () => ({ wireBody: null, bytes: JSON.stringify(v) }),
          decode: (/** @type {string} */ text) => text,
        };
        const dom = { root: () => document.body, el: (/** @type {string} */ tag) => document.createElement(tag), setTitle: () => {} };
        const url = '/app.mjs';
        await (await import(url)).mount({ net, dom, files: {} });
      }, { data: files, view: reply });
      return page;
    };
    const atWell = await drawn((await view(base)).json);
    const block = atWell.locator('#uitok_blk_scene');
    assert.equal(await block.locator('.untranslated').count(), 0);
    assert.ok(await block.locator(`[data-code="${residents[0]}"]`).count() > 0, '同处的人按名字列出');
    assert.ok(await block.locator('ul[data-code="uitok_fld_sources"] [data-code="uitok_unit_l"], ul[data-code="uitok_fld_sources"] [data-code="uitok_unit_ml"]').count() > 0, '水的余量带体积单位');
    assert.equal(await atWell.locator('dd[data-path="scene.facility"]').textContent(), files[layout.i18n.labels.zh].fac_well.label, '此刻一栏写明这里是水井');
    await atWell.close();
    // 走回落脚处：记得的别处取用点画在眼前一栏里，带「多少分钟前看见的」。
    walk(g, who, home);
    const reply = (await view(base)).json;
    assert.equal(reply.recalled.sources.length, 1, '前提：记得井边的余量');
    const atHome = await drawn(reply);
    const recalled = atHome.locator('#uitok_blk_scene ul[data-code="uitok_fld_recalled_sources"]');
    assert.equal(await recalled.locator(`li[data-code="${WELL}"]`).count(), 1, '记得的那口井一行');
    assert.equal(await recalled.locator('[data-code="uitok_fld_seen_ago"]').count(), 1, '带着多少分钟前看见的');
    assert.equal(await atHome.locator('#uitok_blk_scene .untranslated').count(), 0);
    await atHome.close();
  } finally { await h.done(); }
});
