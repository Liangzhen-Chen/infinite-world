// 收口四：可供性 = 准入（系统性根因 12-11 病根 5、D1；李白 12-12 规约、12-13 裁定）。
// 不变量：菜单给玩家列出的每一个可执行动作、每一组经级联放行的候选，按菜单给的默认量提交，写者必接——不许「菜单亮着能点，点下去写者才拒」。
// 与此时此地有关、写者此刻拒了的，不进可执行清单，带写者的原拒因进「此刻做不了」（unavailable）；外地的、无关的两边都不列。
// 真实宿主与真实开局，不 mock、不改数据。地点、人、货一律从菜单与此处投影里现找，不写任何地名、人名、物名；前提用生产入口造（walk / move / stow / take 原语、账本取用、要约）。
// 「提交必成」的核法：对菜单的每一组候选，在状态副本上走玩家入口的同一段——意图收窄（engine.resolveIntent）加开工（kernel startActivity：零耗时的当场落账，有耗时的做开工准入与试写），不动本局。
import test from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { inHand, isLoose, isMedium, lotSpot, openAccount, post, stockTakeRule } from '../../server-plugin/rules/economy/ledger.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { ownedCount } from '../../server-plugin/rules/economy/surplus.mjs';
import { receivingAccount } from '../../server-plugin/rules/economy/trade.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { knownPlaces } from '../../server-plugin/rules/social/observer.mjs';
import { drawnAt, drawnRoom, sourceHere, vesselOf } from '../../server-plugin/rules/place/resource-field.mjs';
import { startHost, view, saveAt, loadAt } from '../support/wire-host.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

// 动作行与引擎词表的代号（不是世界里的地名、人名、物名）。
const ACT = Object.freeze({ wait: 'act_wait', sleep: 'act_sleep', walk: 'act_walk', take: 'act_take_stock', sip: 'act_ingest_stock', eat: 'act_ingest', put: 'act_stow_put', pick: 'act_stow_pick', craft: 'act_craft', post: 'act_offer_post', accept: 'act_offer_accept', counter: 'act_offer_counter' });
/** 一个槽的候选多于这个数时，只试头、中、尾三个（挂单想要的货是全部实物资源，逐个开工太慢；头中尾足以抓住整类漏筛）。 */
const SPREAD_FROM = 12;
/** 这些拒因说的是「东西不在这儿」「这儿不是干这个的地方」：属于外地、无关，不该出现在「此刻做不了」里。 */
const ELSEWHERE = Object.freeze(['why_not_same_place', 'why_not_within_reach', 'why_already_there', 'why_road_uncharted', 'why_too_far', 'why_method_unfit', 'why_cannot_draw', 'why_missing_tool', 'why_no_source_here']);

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

const ok = (/** @type {any} */ r) => assert.equal(r.ok, true, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));
const card = (/** @type {any} */ g, /** @type {string} */ act) => g.menu(null).affordances.find((/** @type {any} */ a) => a.act === act);
const blocked = (/** @type {any} */ g, /** @type {string} */ act) => g.menu(null).unavailable.filter((/** @type {any} */ u) => u.act === act);
const whys = (/** @type {any} */ g, /** @type {string} */ act) => blocked(g, act).map((/** @type {any} */ u) => u.facts.reason);
const spot = (/** @type {any} */ g, /** @type {string} */ id) => placeOf(g.engine, g.state, id);
/** 存放方向的词表代号：按条目的 handler 字段找（不写代号）。 */
const direction = (/** @type {any} */ g, /** @type {string} */ handler) => {
  const entries = g.engine.vocab.families.stow_direction.entries;
  return String(Object.keys(entries).sort().find((k) => entries[k].handler === handler));
};
const stow = (/** @type {any} */ g, /** @type {string} */ actor, /** @type {string} */ account, /** @type {number} */ qty, /** @type {string} */ handler) => g.submitProposal({ effects: [{ op: 'stow', actor, account, qty, direction: direction(g, handler) }] });
/** 走过去：真实的 walk 原语。 */
const walk = (/** @type {any} */ g, /** @type {string} */ who, /** @type {string} */ to) => {
  ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: to }] }));
  assert.equal(spot(g, who), to, `前提：走到了 ${to}`);
};
/** 摆位：只写位置的 move 原语（不花时间、不经离场通知）。 */
const move = (/** @type {any} */ g, /** @type {string} */ subject, /** @type {string} */ to) => {
  ok(g.submitProposal({ effects: [{ op: 'move', subject, to }] }));
  assert.equal(spot(g, subject), to, `前提：${subject} 到了 ${to}`);
};

/** 一个数值槽在这组候选下的默认量：菜单给了默认量（suggest）且在上下限里就用它，否则取下限——界面预填的就是这个数。 */
function defaultNumber(/** @type {any} */ a, /** @type {string} */ name, /** @type {any} */ spec, /** @type {Record<string, number>} */ slots) {
  const sg = a.suggest?.[name];
  const v = sg === undefined ? null : sg.values[slots[sg.by[0]]]?.[sg.by.length > 1 ? slots[sg.by[1]] : 0];
  return typeof v === 'number' && v >= spec.min && v <= spec.max ? v : spec.min;
}

/** 一条菜单项经级联放行的各组候选（槽 → 候选编号）与各数值槽的默认量。父槽在前逐层取：子槽只取级联表里对所选父候选放行的那些。 */
function combosOf(/** @type {any} */ a) {
  const names = Object.keys(a.slots);
  const parent = (/** @type {string} */ n) => a.cascade?.[n]?.by ?? null;
  /** @type {string[]} */
  const order = [];
  while (order.length < names.length) {
    const ready = names.filter((n) => !order.includes(n) && (parent(n) === null || order.includes(parent(n))));
    assert.ok(ready.length > 0, `${a.act} 的级联成环`);
    order.push(...ready);
  }
  const spread = (/** @type {number[]} */ list) => (list.length <= SPREAD_FROM ? list : [list[0], list[Math.floor(list.length / 2)], list[list.length - 1]]);
  /** @type {Array<Record<string, number>>} */
  const picks = [];
  const descend = (/** @type {number} */ depth, /** @type {Record<string, number>} */ chosen) => {
    if (depth === order.length) { picks.push(chosen); return; }
    const n = order[depth];
    const all = a.slots[n].map((/** @type {unknown} */ _, /** @type {number} */ k) => k);
    const allowed = parent(n) === null ? all : a.cascade[n].allow[chosen[parent(n)]];
    for (const k of spread(allowed)) descend(depth + 1, { ...chosen, [n]: k });
  };
  descend(0, {});
  return picks.map((slots) => ({ slots, numbers: Object.fromEntries(Object.entries(a.numbers).map(([name, spec]) => [name, defaultNumber(a, name, spec, slots)])) }));
}

/**
 * 核心不变量：此刻菜单列出的每一条、每一组候选，按默认量提交都开得了工（见文件头的核法）。返回试了几组。
 * @param {any} g @param {string} who @param {string} label
 */
function listedWorks(g, who, label) {
  let tried = 0;
  for (const a of g.menu(null).affordances) {
    const picks = combosOf(a);
    assert.ok(picks.length > 0, `${label}：${a.act} 列在菜单里却一组候选也没有`);
    for (const pick of picks) {
      const copy = structuredClone(g.state);
      const plan = g.engine.resolveIntent(copy, { act: a.act, actor: who, slots: pick.slots, numbers: pick.numbers });
      assert.equal(plan.ok, true, `${label}：菜单列出的 ${a.act} ${JSON.stringify(pick)} 收窄即被拒 ${JSON.stringify(plan)}`);
      // 只是等时间过去的提案不带行动者（不占活动），没有开工这一步。
      if (typeof plan.proposal.actor === 'string') {
        const started = startActivity(g.engine, copy, plan.proposal, plan.proposal.actor);
        assert.equal(started.ok, true, `${label}：菜单列出的 ${a.act} ${JSON.stringify(pick)} 点下去被写者拒：${started.code} ${JSON.stringify(started.facts ?? {})}`);
      }
      tried += 1;
    }
  }
  assert.ok(tried > 0, `${label}：菜单是空的`);
  return tried;
}

/** 「此刻做不了」清单的形状：每项带写者的拒收码；世界内的拒绝必带原因代号；不出账户串；外地、无关的拒因不该在里面。 */
function unavailableSane(/** @type {any} */ g, /** @type {string} */ who, /** @type {string} */ label) {
  const v = g.menu(null);
  for (const u of v.unavailable) {
    const told = u.code === 'E-ACT-CAPACITY' || u.code === 'E-ACT-BUSY' || (u.code === 'E-ACT-PRECONDITION' && typeof u.facts.reason === 'string');
    assert.ok(told, `${label}：这一项没有说得出的原因 ${JSON.stringify(u)}`);
    assert.equal(ELSEWHERE.includes(u.facts.reason), false, `${label}：外地、无关的不该进「此刻做不了」 ${JSON.stringify(u)}`);
    assert.equal(JSON.stringify(u).includes(`${who}/`), false, `${label}：线上不出账户串`);
  }
}

/** 取用卡三个槽联动：对每个取用点，级联放行的存量对象都是眼前这一处真有的（此处投影 scene.sources 同一份）；方法随存量对象联动。 */
function takeLinked(/** @type {any} */ g, /** @type {string} */ label) {
  const v = g.menu(null);
  const a = v.affordances.find((/** @type {any} */ x) => x.act === ACT.take);
  if (a === undefined) return;
  assert.deepEqual([a.cascade?.stock?.by, a.cascade?.method?.by], ['point', 'stock'], `${label}：取用对象随取用点、方法随取用对象联动`);
  a.slots.point.forEach((/** @type {string} */ place, /** @type {number} */ i) => {
    const here = v.scene.sources.filter((/** @type {any} */ s) => s.place === place).map((/** @type {any} */ s) => s.stock);
    const listed = a.cascade.stock.allow[i].map((/** @type {number} */ k) => a.slots.stock[k]);
    assert.ok(listed.length > 0, `${label}：${place} 列在取用点里却没有可取的对象`);
    for (const stock of listed) assert.ok(here.includes(stock), `${label}：${place} 的取用对象里有这一处没有的 ${stock}`);
  });
  for (const allow of a.cascade.method.allow) assert.ok(allow.length > 0, `${label}：列出的取用对象都有做得了它的方法`);
}

/** 眼前每个还有余量的取用点：要么在取用卡里能取，要么「此刻做不了」里说明了为什么取不了——不许菜单一声不响地漏掉脚下的柴、土。 */
function sourcesAccounted(/** @type {any} */ g, /** @type {string} */ label) {
  const v = g.menu(null);
  const take = v.affordances.find((/** @type {any} */ x) => x.act === ACT.take);
  const places = new Set(v.scene.sources.filter((/** @type {any} */ s) => BigInt(s.qty) > 0n).map((/** @type {any} */ s) => String(s.place)));
  for (const place of places) {
    const can = take?.slots.point.includes(place) === true;
    const explained = v.unavailable.some((/** @type {any} */ u) => u.act === ACT.take && (u.slots.point === place || u.slots.point === undefined));
    assert.ok(can || explained, `${label}：眼前的取用点 ${place} 有余量，菜单里既不能取也没说为什么`);
  }
}

/** 本聚落里带取用设施、走得到的一处（井）：步行候选里地点行带 accessStock 的。 */
function facilityOf(/** @type {any} */ g) {
  const rows = g.engine.registry.tables.get('place').rows;
  const well = card(g, ACT.walk).slots.place.find((/** @type {string} */ p) => rows[p]?.accessStock !== undefined);
  assert.ok(well, '前提：步行候选里有带取用设施的地点');
  return String(well);
}

test('1. 开局在住处：菜单列出的每一项、每一组候选按默认量提交都开得了工；取用三槽联动；脚下有余量的取用点不漏；无关的不进「此刻做不了」；睡觉要么能睡、要么写明不困', async () => {
  const h = await opened('c4-home-');
  try {
    const { g, who } = h;
    listedWorks(g, who, '住处');
    unavailableSane(g, who, '住处');
    takeLinked(g, '住处');
    sourcesAccounted(g, '住处');
    const v = g.menu(null);
    assert.ok(v.scene.sources.some((/** @type {any} */ s) => BigInt(s.qty) > 0n), '前提：住处脚下有散装固体可取');
    assert.ok(v.scene.goods.some((/** @type {any} */ r) => r.mine), '前提：住处脚下放着自己的货');
    // 放在地上的货不是挂单的出物：既不进挂单候选，也不以「先拿起」进「此刻做不了」（要卖先拿起，拿起有自己的动作）。
    const lying = new Set(accountsOf(g.engine, g.state, who).filter((a) => a.balance > 0 && lotSpot(g.engine, g.state, a.account) !== null).map((a) => a.resource));
    const carried = new Set(accountsOf(g.engine, g.state, who).filter((a) => a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null).map((a) => a.resource));
    for (const resource of card(g, ACT.post)?.slots.goods ?? []) assert.ok(carried.has(resource), `挂单出物 ${resource} 不是随身的`);
    assert.equal(whys(g, ACT.post).includes('why_already_put_down'), false, '地上的货不以「先拿起」出现在挂单的做不了里');
    assert.ok([...lying].some((r) => !carried.has(r)), '前提：有只放在地上、身上没有的货');
    // 睡觉：能睡就在可执行清单里，不困就在「此刻做不了」里写明，两者恰居其一。
    const sleepy = card(g, ACT.sleep) !== undefined;
    assert.notEqual(sleepy, whys(g, ACT.sleep).includes('why_not_tired'), JSON.stringify(blocked(g, ACT.sleep)));
    if (!sleepy) assert.equal(g.act({ act: ACT.sleep }).ok, false, '不困时睡觉交不出去');
    // 连做两次：放下一件随身的货之后，它不再是放下候选（已经放下了），成了拿起候选。
    const put = card(g, ACT.put);
    assert.ok(put && put.slots.goods.length > 0, '前提：有随身的货可放下');
    const once = put.slots.goods.find((/** @type {string} */ r) => put.slots.goods.filter((/** @type {string} */ x) => x === r).length === 1 && !lying.has(r));
    assert.ok(once, '前提：有一种只此一批、地上没有的随身货');
    ok(g.act({ act: ACT.put, targets: { goods: once }, numbers: { qty: 1 } }));
    assert.equal(card(g, ACT.pick).slots.goods.includes(once), true, '放下之后进了拿起候选');
    listedWorks(g, who, '放下一件之后');
  } finally { await h.done(); }
});

test('2. 井边：没有容器时取水不进可执行清单、写明没有容器，就地喝照常；拿起一件容器后取水立刻能点；井打空后取水与就地喝都消失并写明原因', async () => {
  const h = await opened('c4-well-');
  try {
    const { g, who, residents } = h;
    const well = facilityOf(g);
    walk(g, who, well);
    const liquid = drawnAt(g.engine, g.state, well).find((d) => d.matter.needsContainer);
    assert.ok(liquid, '前提：这处设施取得出要容器装的东西');
    const full = card(g, ACT.take);
    assert.ok(full?.slots.stock.includes(liquid.stock), '前提：带着容器到井边，取水在可执行清单里');
    const method = full.slots.method[full.cascade.method.allow[full.slots.stock.indexOf(liquid.stock)][0]];
    listedWorks(g, who, '井边带着容器');
    takeLinked(g, '井边带着容器');
    // 把随身的容器全放下。
    const vessels = accountsOf(g.engine, g.state, who).filter((a) => a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null && vesselOf(g.engine, g.state, a.account) !== null);
    assert.ok(vessels.length > 0, '前提：开局随身有容器');
    for (const a of vessels) ok(stow(g, who, a.account, a.balance, 'put'));
    assert.equal(drawnRoom(g.engine, g.state, who, liquid), 0, '前提：身上再没有装得下它的地方');
    assert.equal(card(g, ACT.take)?.slots.stock.includes(liquid.stock) ?? false, false, '空手：取水不进可执行清单');
    const noRoom = blocked(g, ACT.take).find((/** @type {any} */ u) => u.slots.stock === liquid.stock);
    assert.equal(noRoom?.facts.reason, 'why_no_container', JSON.stringify(blocked(g, ACT.take)));
    assert.equal(noRoom.slots.point, well, '做不了的那一项指明是哪个取用点');
    assert.ok(card(g, ACT.sip)?.slots.point.includes(well), '就地喝不用容器，照常能点');
    const direct = g.submitProposal({ effects: [{ op: 'take', actor: who, place: well, stock: liquid.stock, method, effortMinutes: 1 }] });
    assert.deepEqual([direct.ok, direct.code, direct.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_no_container'], '同一件事直接交取用写者：照样被拒，拒因就是菜单写的那条');
    listedWorks(g, who, '井边空手');
    unavailableSane(g, who, '井边空手');
    sourcesAccounted(g, '井边空手');
    // 拿起一件容器：取水立刻回到可执行清单。
    const laid = accountsOf(g.engine, g.state, who).find((a) => a.balance > 0 && lotSpot(g.engine, g.state, a.account) !== null && vesselOf(g.engine, g.state, a.account) !== null);
    assert.ok(laid, '前提：容器放在了井边');
    ok(stow(g, who, laid.account, 1, 'pick'));
    assert.ok(drawnRoom(g.engine, g.state, who, liquid) > 0, '前提：拿起的容器装得下');
    assert.ok(card(g, ACT.take)?.slots.stock.includes(liquid.stock), '拿起容器后取水立刻能点');
    assert.equal(whys(g, ACT.take).includes('why_no_container'), false);
    listedWorks(g, who, '井边拿起一件容器');
    // 别人把井打空（账本唯一取用入口）：取水、就地喝都不进可执行清单，各自写明原因。
    const src = sourceHere(g.engine, g.state, who, well, liquid.stock);
    const left = stockTakeAvailable(g.engine, g.state, { unit: src.unit, stockResource: src.stockResource, product: src.product });
    ok(runTransaction(g.engine, g.state, (tx) => postStockTake(g.engine, g.state, { unit: src.unit, stockResource: src.stockResource, product: src.product, qty: left, holder: residents[0], reason: stockTakeRule(g.engine).reason }, tx)));
    assert.equal(stockTakeAvailable(g.engine, g.state, { unit: src.unit, stockResource: src.stockResource, product: src.product }), 0, '前提：井真的空了');
    assert.equal(card(g, ACT.take)?.slots.stock.includes(liquid.stock) ?? false, false, '井空了：取水不进可执行清单');
    assert.ok(whys(g, ACT.take).includes('why_source_dry'), JSON.stringify(blocked(g, ACT.take)));
    assert.equal(card(g, ACT.sip)?.slots.stock.includes(liquid.stock) ?? false, false, '井空了：就地喝也不进可执行清单');
    assert.ok(whys(g, ACT.sip).includes('why_source_short'), JSON.stringify(blocked(g, ACT.sip)));
    listedWorks(g, who, '井空了');
  } finally { await h.done(); }
});

test('3. 人不在家：吃喝、拿起、放下、挂单的候选只来自随身的与脚下的，家里的货不列；直接提案动家里的货照样被写者拒；回到家候选恢复', async () => {
  const h = await opened('c4-away-');
  try {
    const { g, who } = h;
    const home = spot(g, who);
    const stored = accountsOf(g.engine, g.state, who).filter((a) => a.balance > 0 && lotSpot(g.engine, g.state, a.account) !== null);
    assert.ok(stored.length > 0, '前提：住处放着自己的货');
    const atHome = card(g, ACT.pick).slots.goods;
    for (const a of stored) assert.ok(atHome.includes(a.resource), `在家：${a.resource} 是拿起候选`);
    const elsewhere = facilityOf(g);
    assert.notEqual(elsewhere, home, '前提：井不在住处');
    walk(g, who, elsewhere);
    const v = g.menu(null);
    const near = new Set([...v.self.carried.map((/** @type {any} */ r) => r.resource), ...v.scene.goods.map((/** @type {any} */ r) => r.resource)]);
    for (const act of [ACT.pick, ACT.eat, ACT.put, ACT.post]) {
      for (const resource of v.affordances.find((/** @type {any} */ a) => a.act === act)?.slots.goods ?? []) assert.ok(near.has(resource), `离家：${act} 的候选 ${resource} 既不在身上也不在脚下`);
    }
    const onlyHome = stored.filter((a) => !near.has(a.resource));
    assert.ok(onlyHome.length > 0, '前提：有只放在家里、身上与脚下都没有的货');
    for (const a of onlyHome) assert.equal(card(g, ACT.pick)?.slots.goods.includes(a.resource) ?? false, false, `离家：家里的 ${a.resource} 不进拿起候选`);
    const far = stow(g, who, onlyHome[0].account, 1, 'pick');
    assert.deepEqual([far.ok, far.code, far.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_not_same_place'], '同一件事直接交存放写者：照样被拒，拒因不变');
    listedWorks(g, who, '离家');
    unavailableSane(g, who, '离家');
    walk(g, who, home);
    for (const a of stored) assert.ok(card(g, ACT.pick).slots.goods.includes(a.resource), `回到家：${a.resource} 又是拿起候选`);
  } finally { await h.done(); }
});

test('4. 应单候选与挂单视野同一份预核：挂单人把货放下（交不出）或走开，这张单不进应单候选、视野标明原因；货拿回来、人回来，候选立即恢复并成交', async () => {
  const h = await opened('c4-offer-');
  try {
    const { g, who, residents } = h;
    const here = spot(g, who);
    const seller = residents.find((id) => g.state.activities?.[id] === undefined);
    assert.ok(seller, '前提：有一个手上没有活动的居民');
    move(g, seller, here);
    // 玩家随身的钱（交换媒介）与一种随身散货；给居民经开局来源入账同一种散货，由他挂单卖给玩家。
    const [pay] = inHand(g.engine, g.state, who, (a) => isMedium(g.engine, a.resource));
    assert.ok(pay, '前提：玩家随身有钱');
    const wares = inHand(g.engine, g.state, who, (a) => !isMedium(g.engine, a.resource) && isLoose(g.engine, a.account));
    const lot = { account: '' };
    const sold = wares.find((w) => runTransaction(g.engine, g.state, (tx) => {
      lot.account = openAccount(g.engine, g.state, seller, { kind: w.resource }, 'purpose_general', tx);
      post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: w.resource, qty: 5 }, { account: lot.account, delta: 5 }], reason: 'verb_grant' }, tx);
    }).ok === true);
    assert.ok(sold, '前提：有一种散货经开局来源给得了居民');
    const had = accountsOf(g.engine, g.state, who).filter((a) => a.resource === sold.resource).reduce((n, a) => n + a.balance, 0);
    /** @type {{id: string}} */
    let posted = { id: '' };
    ok(runTransaction(g.engine, g.state, (tx) => { posted = postOffer(g.engine, g.state, { from: lot.account, qty: 5, wantTo: receivingAccount(g.engine, g.state, pay.account, seller), wantQty: 1 }, tx); }));
    const id = posted.id;
    const seen = () => g.menu(null).offers.find((/** @type {any} */ o) => o.id === id);
    const listed = (/** @type {string} */ act) => card(g, act)?.slots.offer.includes(id) ?? false;
    // 一切正常：在应单、还价候选里；视野不带任何做不了的标记。
    assert.deepEqual([listed(ACT.accept), listed(ACT.counter)], [true, true], '当面、交得出、付得起：能应也能还价');
    assert.deepEqual([seen()?.makerAway, seen()?.makerCannot, seen()?.cannot], [undefined, undefined, undefined]);
    listedWorks(g, who, '摊前');
    // 挂单人把货放下两件（手上只剩三件，交不出五件）。
    ok(stow(g, seller, lot.account, 2, 'put'));
    assert.equal(listed(ACT.accept), false, '挂单方交不出：不进应单候选');
    assert.equal(seen()?.makerCannot?.code, 'E-ACT-PRECONDITION', JSON.stringify(seen()));
    assert.equal(typeof seen().makerCannot.facts.reason, 'string', '视野标明挂单方交不出的原因');
    assert.equal(blocked(g, ACT.accept).find((/** @type {any} */ u) => u.slots.offer === id)?.facts.reason, seen().makerCannot.facts.reason, '「此刻做不了」与视野是同一条拒因');
    assert.equal(listed(ACT.counter), true, '货不够仍可以还价（还个少的数）');
    const refused = g.submitProposal({ effects: [{ op: 'offer.accept', offer: id, from: pay.account }] });
    assert.deepEqual([refused.ok, refused.code, refused.facts?.reason], [false, 'E-ACT-PRECONDITION', seen().makerCannot.facts.reason], '同一件事直接交应单写者：照样被拒，拒因就是视野标的那条');
    listedWorks(g, who, '挂单方交不出');
    // 货拿回来：候选立即恢复。
    const down = accountsOf(g.engine, g.state, seller).find((a) => a.resource === sold.resource && a.balance > 0 && lotSpot(g.engine, g.state, a.account) !== null);
    ok(stow(g, seller, down.account, down.balance, 'pick'));
    assert.equal(listed(ACT.accept), true, '货补足：应单候选立即恢复');
    assert.equal(seen()?.makerCannot, undefined);
    // 挂单人走开：单还摆着，标 makerAway；不进应单、还价候选；「此刻做不了」写明摊主不在。
    const off = facilityOf(g);
    assert.notEqual(off, here, '前提：井不在此处');
    move(g, seller, off);
    assert.equal(seen()?.makerAway, true, '人走开：视野标明摊主不在');
    assert.deepEqual([listed(ACT.accept), listed(ACT.counter)], [false, false], '人走开：不进应单、还价候选');
    assert.ok(whys(g, ACT.accept).includes('why_maker_away'), JSON.stringify(blocked(g, ACT.accept)));
    listedWorks(g, who, '摊主走开');
    // 人回来：候选恢复，应单成交，货到手、钱付出。
    move(g, seller, here);
    assert.deepEqual([listed(ACT.accept), seen()?.makerAway], [true, undefined], '人回来：应单候选恢复');
    ok(g.act({ act: ACT.accept, targets: { offer: id } }));
    assert.equal(accountsOf(g.engine, g.state, who).filter((a) => a.resource === sold.resource).reduce((n, a) => n + a.balance, 0), had + 5, '成交：五件货到手');
    assert.equal(seen(), undefined, '成交后单子收走');
  } finally { await h.done(); }
});

test('5. 手上有活动（在忙）：可执行清单为空，每个动作都在「此刻做不了」里写明正忙，点等待也被拒；活动做完菜单恢复', async () => {
  const h = await opened('c4-busy-');
  try {
    const { g, who } = h;
    assert.ok(g.menu(null).affordances.length > 0, '前提：闲着的时候有事可做');
    ok(startActivity(g.engine, g.state, { actor: who, effects: [{ op: 'time', minutes: 5 }] }, who));
    const busy = g.menu(null);
    assert.deepEqual([...busy.affordances], [], '在忙：没有可点的动作');
    assert.ok(busy.unavailable.length > 0 && busy.unavailable.every((/** @type {any} */ u) => u.code === 'E-ACT-BUSY'), JSON.stringify(busy.unavailable));
    assert.equal(g.act({ act: ACT.wait, numbers: { minutes: 1 } }).code, 'E-ACT-BUSY', '在忙时点等待：写者拒，与菜单一致');
    ok(g.advance(5));
    const idle = g.menu(null);
    assert.ok(idle.affordances.length > 0 && idle.unavailable.every((/** @type {any} */ u) => u.code !== 'E-ACT-BUSY'), '活动做完：菜单恢复');
    listedWorks(g, who, '活动做完');
  } finally { await h.done(); }
});

test('6. 存档读档：读档后线上的可执行清单与「此刻做不了」清单，与存档那一刻逐项相同', async () => {
  const h = await opened('c4-save-');
  try {
    const { g, who, base } = h;
    walk(g, who, facilityOf(g));
    const atSave = (await view(base)).json;
    assert.equal(atSave.result, 'ok', JSON.stringify(atSave));
    assert.ok(atSave.menu.length > 0 && Array.isArray(atSave.unavailable), '线上回包带可执行清单与「此刻做不了」清单');
    assert.equal((await saveAt(base, 1)).json.result, 'ok');
    ok(g.act({ act: ACT.wait, numbers: { minutes: 240 } }));
    assert.equal((await loadAt(base, 1)).json.result, 'ok');
    const loaded = (await view(base)).json;
    assert.deepEqual({ menu: loaded.menu, unavailable: loaded.unavailable }, { menu: atSave.menu, unavailable: atSave.unavailable });
  } finally { await h.done(); }
});

/**
 * 取用必须到场（李白 12-11 收口三裁定 a）：按地点数据，凡带取用设施而人不在其中的地点（不在他所在的地点链上），取用与就地吃喝的可执行清单里不该有它，
 * 「此刻做不了」里也不该有它（外地、无关的两边都不列）。期望只由数据与人此刻站在哪儿推出，不看菜单给了什么。
 * @param {any} g @param {string} who @param {string} label @returns {string[]} 此刻不在跟前的取用设施
 */
function remoteFacilitiesAbsent(g, who, label) {
  const rows = g.engine.registry.tables.get('place').rows;
  const here = spot(g, who);
  const chain = [here, ...g.engine.bake.placeTree.ancestorsOf(here)];
  const remote = Object.keys(rows).filter((p) => rows[p].accessStock !== undefined && !chain.includes(p)).sort();
  const v = g.menu(null);
  for (const act of [ACT.take, ACT.sip]) {
    const points = v.affordances.find((/** @type {any} */ a) => a.act === act)?.slots.point ?? [];
    const told = v.unavailable.filter((/** @type {any} */ u) => u.act === act).flatMap((/** @type {any} */ u) => Object.values(u.slots));
    for (const p of remote) {
      assert.equal(points.includes(p), false, `${label}：人不在 ${p} 跟前，它不该是 ${act} 的取用点候选`);
      assert.equal(told.includes(p), false, `${label}：人不在 ${p} 跟前，它也不该进 ${act} 的「此刻做不了」`);
    }
  }
  return remote;
}

test('7. 别处的井：认得、但人不在跟前的取用设施，既不进可执行清单，也不进「此刻做不了」；眼前这口照常能取', async () => {
  const h = await opened('c4-remote-');
  try {
    const { g, who } = h;
    const home = spot(g, who);
    const well = facilityOf(g);
    const rows = g.engine.registry.tables.get('place').rows;
    const liquids = (/** @type {string} */ p) => drawnAt(g.engine, g.state, p).filter((d) => d.matter.needsContainer).map((d) => d.stock);
    // 世界里另一处取得出同一种水、有落脚处的取用设施（别的聚落的井）：先把人摆过去亲眼见一回（见过才认得），再摆回本镇的井边。
    const other = Object.keys(rows).sort().find((p) => p !== well && rows[p].accessStock !== undefined && g.engine.bake.footprints.cellsOf(p).length > 0 && liquids(p).some((s) => liquids(well).includes(s)));
    assert.ok(other, '前提：世界里还有另一处取得出同一种水的取用设施');
    move(g, who, other);
    move(g, who, well);
    assert.ok(knownPlaces(g.engine, g.state, who, clockMinute(g.engine, g.state)).includes(other), '前提：到过之后认得那口别处的井');
    // 人在本镇的井边：这口井能取（随身带着容器）；别处那口认得的井两份清单里都没有。
    assert.ok(remoteFacilitiesAbsent(g, who, '在本镇井边').includes(other), '前提：别处那口井此刻不在跟前');
    assert.ok(card(g, ACT.take)?.slots.point.includes(well), '眼前这口井照常是取用点');
    listedWorks(g, who, '认得别处的井、人在本镇井边');
    unavailableSane(g, who, '认得别处的井、人在本镇井边');
    // 回到住处：两口井都认得、都不在跟前，两份清单里都没有；脚下的柴、土照常能取。
    move(g, who, home);
    const away = remoteFacilitiesAbsent(g, who, '在住处');
    assert.ok(away.includes(other) && away.includes(well), '前提：两口井此刻都不在跟前');
    sourcesAccounted(g, '认得两口井、人在住处');
    unavailableSane(g, who, '认得两口井、人在住处');
  } finally { await h.done(); }
});

test('8. 居民自知的自家存量（按分钟缓存）不留过期读：同一分钟里手上的货多了，估计立刻多；放到脚下（就在眼前）仍算在内', async () => {
  const h = await opened('c4-stock-');
  try {
    const { g, who, residents } = h;
    const npc = residents.find((id) => g.state.activities?.[id] === undefined);
    assert.ok(npc, '前提：有一个手上没有活动的居民');
    const minute = clockMinute(g.engine, g.state);
    // 玩家随身的一种散货，经开局来源给居民入账 5 件。入账之前先问一遍他的自家存量（这一分钟的数已经算过、缓存着）。
    const wares = inHand(g.engine, g.state, who, (a) => !isMedium(g.engine, a.resource) && isLoose(g.engine, a.account));
    const lot = { account: '' };
    let before = 0n;
    const given = wares.find((w) => {
      const had = ownedCount(g.engine, g.state, npc, w.resource);
      const granted = runTransaction(g.engine, g.state, (tx) => {
        lot.account = openAccount(g.engine, g.state, npc, { kind: w.resource }, 'purpose_general', tx);
        post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: w.resource, qty: 5 }, { account: lot.account, delta: 5 }], reason: 'verb_grant' }, tx);
      }).ok === true;
      if (granted) before = had;
      return granted;
    });
    assert.ok(given, '前提：有一种散货经开局来源给得了居民');
    assert.equal(ownedCount(g.engine, g.state, npc, given.resource), before + 5n, '同一分钟里入账 5 件：自家存量立刻多 5 件，不读过期的缓存');
    ok(stow(g, npc, lot.account, 2, 'put'));
    assert.equal(ownedCount(g.engine, g.state, npc, given.resource), before + 5n, '把其中 2 件放到脚下：就在眼前，照现看，仍是自己的');
    assert.equal(clockMinute(g.engine, g.state), minute, '前提：这几步都在同一分钟里');
  } finally { await h.done(); }
});
