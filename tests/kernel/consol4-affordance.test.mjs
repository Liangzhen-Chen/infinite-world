// 收口四：可供性 = 准入（系统性根因 12-11 病根 5、D1；李白 12-12 规约、12-13 裁定）。
// 不变量：菜单给玩家列出的每一个可执行动作、每一组经级联放行的候选，按菜单给的默认量提交，写者必接——不许「菜单亮着能点，点下去写者才拒」。
// 与此时此地有关、写者此刻拒了的，不进可执行清单，带写者的原拒因进「此刻做不了」（unavailable）；外地的、无关的两边都不列。
// 真实宿主与真实开局，不 mock、不改数据。地点、人、货一律从菜单与此处投影里现找，不写任何地名、人名、物名；前提用生产入口造（walk / move / stow / take 原语、账本取用、要约）。
// 「提交必成」的核法：对菜单的每一组候选，走玩家入口的同一段——意图收窄（engine.resolveIntent，只读，照本局读）加开工（kernel startActivity：零耗时的当场落账，
// 有耗时的做开工准入与试写）。开工落在本局状态的一份副本上，不动本局；每交一组，把这一组写过的地方照本局还原，下一组仍从本局此刻出发（见 listedWorks）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { invalidateTop, stateIndex } from '../../server-plugin/kernel/memo.mjs';
import { handlesOp, isBusy, runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { FAM, LEDGER, inHand, isLoose, isMedium, isSpendable, lotSpot, openAccount, parseAccount, physicalItemOf, post, stockTakeRule } from '../../server-plugin/rules/economy/ledger.mjs';
import { acceptOffer, deliverable, offerOrNull, offersInView, postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { householdOf, ownedCount } from '../../server-plugin/rules/economy/surplus.mjs';
import { receivingAccount } from '../../server-plugin/rules/economy/trade.mjs';
import { goodsSpare, maySell } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { menuOf } from '../../server-plugin/rules/act/catalog.mjs';
import { homeKnown, homePlaceOf, knownPlaces, knownSupplies, marketBelief, marketHere, observe, priceBeliefs, supplies } from '../../server-plugin/rules/social/observer.mjs';
import { drawnAt, drawnRoom, sourceHere, vesselOf } from '../../server-plugin/rules/place/resource-field.mjs';
import { startHost, view, saveAt, loadAt } from '../support/wire-host.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { STANDS, standsUntil } from '../support/offer-window.mjs';

// 动作行与引擎词表的代号（不是世界里的地名、人名、物名）。
const ACT = Object.freeze({ wait: 'act_wait', sleep: 'act_sleep', walk: 'act_walk', take: 'act_take_stock', sip: 'act_ingest_stock', eat: 'act_ingest', put: 'act_stow_put', pick: 'act_stow_pick', craft: 'act_craft', post: 'act_offer_post', accept: 'act_offer_accept', counter: 'act_offer_counter' });
/**
 * 一条菜单项经级联放行的组合不超过这个数时，逐组全部实交。超过的（现有数据里只有挂单：出物 × 想要的货，全部实物资源，一次几千组）
 * 改为：每个槽的每个候选至少实交一次（coveringOf），不按位置抽样、不漏任何一个候选；组合这一层另由数据核全（见用例 1 的挂单级联表：
 * 对每一种出物，放行的想要的货恰是全部候选去掉与出物同种的——数据里 want 槽的范围筛选就这一条联动 resource.differs.goods——同种的直接交写者也被拒）。
 */
const EVERY_COMBO = 256;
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
  return { ...h, g, who, root, residents: Object.keys(g.state.minds).sort(), done: async () => { await h.close(); removeTempRoot(root); } };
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
  /** @type {Array<Record<string, number>>} */
  const all = [];
  const descend = (/** @type {number} */ depth, /** @type {Record<string, number>} */ chosen) => {
    if (depth === order.length) { all.push(chosen); return; }
    const n = order[depth];
    const every = a.slots[n].map((/** @type {unknown} */ _, /** @type {number} */ k) => k);
    const allowed = parent(n) === null ? every : a.cascade[n].allow[chosen[parent(n)]];
    for (const k of allowed) descend(depth + 1, { ...chosen, [n]: k });
  };
  descend(0, {});
  const picks = all.length <= EVERY_COMBO ? all : coveringOf(all, names);
  return picks.map((slots) => ({ slots, numbers: Object.fromEntries(Object.entries(a.numbers).map(([name, spec]) => [name, defaultNumber(a, name, spec, slots)])) }));
}

const gcd = (/** @type {number} */ x, /** @type {number} */ y) => { while (y !== 0) [x, y] = [y, x % y]; return x; };

/**
 * 组合太多时取的一个子集：经级联放行的每个槽的每个候选，至少出现在其中一组里（一个不漏）。取法是确定的：按与总数互质的固定步长把全部组合恰好各看一遍
 * （步长约为总数的 0.618 倍，相邻两步落在不同的父候选上，父子搭配轮着换，不是都配第一个父候选），凡带来一个还没交过的（槽, 候选）的那一组就留下。
 * @param {Array<Record<string, number>>} all @param {string[]} names @returns {Array<Record<string, number>>}
 */
function coveringOf(all, names) {
  let step = Math.max(1, Math.floor(all.length * 0.618));
  while (gcd(step, all.length) !== 1) step += 1;
  /** @type {Set<string>} */
  const met = new Set();
  /** @type {Array<Record<string, number>>} */
  const kept = [];
  for (let n = 0, i = 0; n < all.length; n += 1, i = (i + step) % all.length) {
    const keys = names.map((s) => `${s}:${all[i][s]}`);
    if (keys.every((k) => met.has(k))) continue;
    for (const k of keys) met.add(k);
    kept.push(all[i]);
  }
  for (const pick of all) for (const s of names) assert.ok(met.has(`${s}:${pick[s]}`), `候选 ${s}:${pick[s]} 没有被任何一组带到`);
  return kept;
}

/** 本文件在内核增量索引里记账用的索引名（见 writtenSince）。 */
const WRITTEN = 'tests/kernel/consol4-affordance.test.mjs#written';

/**
 * 这份状态自上次问过之后写过哪些地方：顶层键 → 写过的二级键；整个顶层键都得重看的（头一次问、新冒出来的顶层键、整键失效过、记账积压被丢）记 null。
 * 不猜、不逐项比：问的是内核自己的记账——每笔写入（writePath、deleteMatch、createEntity）与每次撤回都按「顶层键, 二级键」记一笔，
 * 增量索引（kernel/memo.mjs#stateIndex）取用时逐个交出来。seen 记着各顶层键上次问到第几笔。
 * @param {any} state @param {Map<string, number>} seen @returns {Map<string, Set<string> | null>}
 */
function writtenSince(state, seen) {
  /** @type {Map<string, Set<string> | null>} */
  const out = new Map();
  for (const top of Object.keys(state)) {
    let fresh = false;
    const log = stateIndex(state, WRITTEN, top, () => { fresh = true; return /** @type {string[]} */ ([]); }, (list, sub) => { list.push(sub); });
    const from = fresh ? 0 : seen.get(top) ?? 0;
    seen.set(top, log.length);
    if (fresh) out.set(top, null);
    else if (log.length > from) out.set(top, new Set(log.slice(from)));
  }
  return out;
}

/**
 * 把副本上写过的地方照本局还原：写过的二级键整枝换回本局的拷贝（本局没有的删掉），整键要重看的整键换回；换完按同一范围作废副本的读数缓存
 * （内核写状态后自己调的那一个 invalidateTop——这里的还原不经事务，要自己补这一步，否则事务里按新值建的缓存会留着）。
 * @param {any} copy @param {any} real @param {Map<string, Set<string> | null>} written
 */
function putBack(copy, real, written) {
  for (const [top, subs] of written) {
    const from = real[top];
    if (subs === null || from === null || typeof from !== 'object' || Array.isArray(from)) {
      if (Object.hasOwn(real, top)) copy[top] = structuredClone(from); else delete copy[top];
      invalidateTop(copy, top);
      continue;
    }
    for (const sub of subs) {
      if (Object.hasOwn(from, sub)) copy[top][sub] = structuredClone(from[sub]); else delete copy[top][sub];
      invalidateTop(copy, top, sub);
    }
  }
}

/**
 * 核心不变量：此刻菜单列出的每一条、每一组候选，按默认量提交都开得了工（见文件头的核法）。返回试了几组。
 * 隔离：整份状态只在进来时拷一次。意图收窄只读，直接照本局读；开工落在副本上，交完一组就把这一组写过的地方照本局还原（writtenSince、putBack），
 * 不为每一组重拷整份状态。全部交完再把副本与本局逐个顶层键整份比一遍：还原若有一处不净（内核记账之外的写入、还原漏了哪一枝），这里必红——
 * 后面的候选即使在不净的副本上交过，也不会让这条测试变绿。
 * @param {any} g @param {string} who @param {string} label
 */
function listedWorks(g, who, label) {
  let tried = 0;
  const copy = structuredClone(g.state);
  /** @type {Map<string, number>} */
  const seen = new Map();
  writtenSince(copy, seen); // 头一次问只是立账，还什么都没写。
  for (const a of g.menu(null).affordances) {
    const picks = combosOf(a);
    assert.ok(picks.length > 0, `${label}：${a.act} 列在菜单里却一组候选也没有`);
    for (const pick of picks) {
      const plan = g.engine.resolveIntent(g.state, { act: a.act, actor: who, slots: pick.slots, numbers: pick.numbers });
      assert.equal(plan.ok, true, `${label}：菜单列出的 ${a.act} ${JSON.stringify(pick)} 收窄即被拒 ${JSON.stringify(plan)}`);
      // 只是等时间过去的提案不带行动者（不占活动），没有开工这一步。
      if (typeof plan.proposal.actor === 'string') {
        const started = startActivity(g.engine, copy, plan.proposal, plan.proposal.actor);
        assert.equal(started.ok, true, `${label}：菜单列出的 ${a.act} ${JSON.stringify(pick)} 点下去被写者拒：${started.code} ${JSON.stringify(started.facts ?? {})}`);
        putBack(copy, g.state, writtenSince(copy, seen));
        writtenSince(copy, seen); // 还原时作废缓存，内核也记了账；那不是新的写入，问一遍清掉。
      }
      tried += 1;
    }
  }
  assert.ok(tried > 0, `${label}：菜单是空的`);
  const unclean = [...new Set([...Object.keys(copy), ...Object.keys(g.state)])].filter((top) => !isDeepStrictEqual(copy[top], g.state[top]));
  assert.deepEqual(unclean, [], `${label}：交完全部候选后，副本的这些顶层键与本局不一致（还原不净）`);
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
    // 挂单两个槽的搭配由数据定（want 槽的范围筛选 tf_resource_physical 里随出物联动的读数只有 resource.differs.goods）：对每一种出物，级联放行的想要的货
    // 恰是全部候选去掉与出物同种的——逐个出物把整张级联表核全（组合这一层不靠抽样）；同种的一对直接交挂单写者，照样被拒。
    const postCard = card(g, ACT.post);
    assert.ok(postCard && postCard.slots.goods.length > 0 && postCard.cascade?.want?.by === 'goods', '前提：有货可挂单，想要的货随出物联动');
    postCard.slots.goods.forEach((/** @type {string} */ give, /** @type {number} */ i) => {
      const others = postCard.slots.want.flatMap((/** @type {string} */ r, /** @type {number} */ k) => (r === give ? [] : [k]));
      assert.deepEqual(postCard.cascade.want.allow[i], others, `挂单：出物 ${give} 时放行的想要的货应是全部候选去掉 ${give} 自己`);
    });
    const [mine] = inHand(g.engine, g.state, who, (x) => postCard.slots.goods.includes(x.resource));
    const same = g.submitProposal({ effects: [{ op: 'offer.post', from: mine.account, qty: 1, wantResource: mine.resource, wantQty: 1, minutes: STANDS }] });
    assert.deepEqual([same.ok, same.code], [false, 'E-EFF-PARAM'], '拿一种货换同一种货：菜单不放行，直接交写者也被拒');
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
    ok(runTransaction(g.engine, g.state, (tx) => { posted = postOffer(g.engine, g.state, { from: lot.account, qty: 5, wantTo: receivingAccount(g.engine, g.state, pay.account, seller), wantQty: 1, expiresAtMinute: standsUntil(g) }, tx); }));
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

test('5. 手上有活动（在忙）：可执行清单为空，闲时能点的每个动作都在「此刻做不了」里写明正忙，点等待也被拒（菜单与提交同读内核一处「正忙」）；活动做完菜单恢复', async () => {
  const h = await opened('c4-busy-');
  try {
    const { g, who } = h;
    const idleActs = g.menu(null).affordances.map((/** @type {any} */ a) => String(a.act));
    assert.ok(idleActs.length > 0, '前提：闲着的时候有事可做');
    assert.equal(isBusy(g.engine, g.state, who), false, '前提：内核看他手上没事');
    ok(startActivity(g.engine, g.state, { actor: who, effects: [{ op: 'time', minutes: 5 }] }, who));
    const busy = g.menu(null);
    assert.deepEqual([...busy.affordances], [], '在忙：没有可点的动作');
    assert.ok(busy.unavailable.length > 0 && busy.unavailable.every((/** @type {any} */ u) => u.code === 'E-ACT-BUSY'), JSON.stringify(busy.unavailable));
    // 正忙拒的是这个人的一切新提案（不看动作）：闲时列出的每一条，此刻都在「此刻做不了」里写明正忙，一条不漏。
    const told = new Set(busy.unavailable.map((/** @type {any} */ u) => String(u.act)));
    assert.deepEqual(idleActs.filter((act) => !told.has(act)), [], '闲时能点的每一个动作，在忙时都写明正忙');
    assert.equal(g.act({ act: ACT.wait, numbers: { minutes: 1 } }).code, 'E-ACT-BUSY', '在忙时点等待：写者拒，与菜单一致');
    assert.equal(isBusy(g.engine, g.state, who), true, '菜单与提交拒的都是内核判的这一处正忙');
    ok(g.advance(5));
    assert.equal(isBusy(g.engine, g.state, who), false, '活动做完：内核判不忙');
    const idle = g.menu(null);
    assert.ok(idle.affordances.length > 0 && idle.unavailable.every((/** @type {any} */ u) => u.code !== 'E-ACT-BUSY'), '活动做完：菜单恢复');
    listedWorks(g, who, '活动做完');
  } finally { await h.done(); }
});

test('6. 存档读档：读档后线上的可执行清单与「此刻做不了」清单，与存档那一刻逐项相同；旁边居民眼里的行情（marketHere）读档前后逐项一致', async () => {
  const h = await opened('c4-save-');
  try {
    const { g, who, base, residents, root } = h;
    const E = g.engine;
    const well = facilityOf(g);
    walk(g, who, well);
    // 摆出一个市面，全走记进输入日志的入口（玩家的菜单动作与提案），读档才复演得出这一局：一个居民摆到玩家身边看行情；
    // 玩家挂三张单——卖甲货 2 件、拿 1 枚钱求购乙货 2 件、把丙货全数挂卖后又放下 1 件（这张交不出了，不算行情）。
    const watcher = residents.find((id) => g.state.activities?.[id] === undefined);
    assert.ok(watcher, '前提：有一个手上没有活动的居民');
    move(g, watcher, well);
    /** 这个居民此刻眼里的行情：卖货与求购各按货排好的（货, 件数）。 */
    const eyes = (/** @type {any} */ engine, /** @type {any} */ state) => {
      const m = marketHere(engine, state, watcher, clockMinute(engine, state));
      return { asks: [...m.asks].sort(), bids: [...m.bids].sort() };
    };
    /** 一份（货, 件数）上再加 n 件 r。 */
    const plus = (/** @type {Array<[string, bigint]>} */ pairs, /** @type {string} */ r, /** @type {bigint} */ n) => {
      const m = new Map(pairs);
      m.set(r, (m.get(r) ?? 0n) + n);
      return [...m].sort();
    };
    const before = eyes(E, g.state);
    const posting = card(g, ACT.post);
    const [pay] = inHand(E, g.state, who, (a) => isMedium(E, a.resource));
    assert.ok(posting && pay, '前提：玩家随身有钱、有货可挂');
    const coin = pay.resource;
    const single = (/** @type {string} */ r) => posting.slots.goods.filter((/** @type {string} */ x) => x === r).length === 1;
    assert.ok(single(coin) && posting.slots.want.includes(coin), '前提：钱只此一批，挂得出、也求得着');
    const wares = inHand(E, g.state, who, (a) => !isMedium(E, a.resource) && single(a.resource));
    const plenty = wares.find((a) => a.balance >= 2n);
    const other = wares.find((a) => a.resource !== plenty?.resource);
    const wanted = posting.slots.want.find((/** @type {string} */ r) => !isMedium(E, r) && r !== plenty?.resource && r !== other?.resource);
    assert.ok(plenty && other && wanted, '前提：随身有一种不止一件的货、另一种货，和一种可求购的别的货');
    ok(g.act({ act: ACT.post, targets: { goods: plenty.resource, want: coin }, numbers: { qty: 2, wantQty: 1, minutes: STANDS } }));
    ok(g.act({ act: ACT.post, targets: { goods: coin, want: wanted }, numbers: { qty: 1, wantQty: 2, minutes: STANDS } }));
    ok(g.act({ act: ACT.post, targets: { goods: other.resource, want: coin }, numbers: { qty: Number(other.balance), wantQty: 1, minutes: STANDS } }));
    ok(stow(g, who, other.account, 1, 'put'));
    const market = eyes(E, g.state);
    assert.deepEqual(market, { asks: plus(before.asks, plenty.resource, 2n), bids: plus(before.bids, wanted, 2n) }, '存档前：居民眼里多了 2 件甲货的供应、2 件乙货的求购；交不出的丙货不算');
    const minute = clockMinute(E, g.state);
    const atSave = (await view(base)).json;
    assert.equal(atSave.result, 'ok', JSON.stringify(atSave));
    assert.ok(atSave.menu.length > 0 && Array.isArray(atSave.unavailable), '线上回包带可执行清单与「此刻做不了」清单');
    assert.equal((await saveAt(base, 1)).json.result, 'ok');
    ok(g.act({ act: ACT.wait, numbers: { minutes: 240 } }));
    // 读档复演出的那一局（内核入口：读槽、照输入日志复演）：时刻回到存档那一分钟，同一个居民眼里的行情逐项一致。
    const back = replay_apply(loadSlot({ slot: 1 }, { saveRoot: root }));
    assert.equal(clockMinute(back.engine, back.state), minute, '读档复演回到存档那一分钟');
    assert.deepEqual(eyes(back.engine, back.state), market, '读档后：居民眼里的行情与存档那一刻逐项一致');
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

/** 经开局来源给 holder 入账 qty 件 resource（随身的一批新散货），返回账户串；这种货给不了即 null。 */
function grant(/** @type {any} */ g, /** @type {string} */ holder, /** @type {string} */ resource, /** @type {number} */ qty) {
  let account = '';
  const r = runTransaction(g.engine, g.state, (tx) => {
    account = openAccount(g.engine, g.state, holder, { kind: resource }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  });
  return r.ok === true ? account : null;
}
/** 一个账户里的 qty 件没了（吃了、用了、被拿走了：账本的损耗去处），可以落在任何一份状态上。 */
const gone = (/** @type {any} */ engine, /** @type {any} */ state, /** @type {string} */ account, /** @type {number} */ qty, /** @type {string} */ resource) =>
  ok(runTransaction(engine, state, (tx) => post(engine, state, { legs: [{ account, delta: -qty }, { sink: 'sink_loss', resource, qty }], reason: 'verb_take' }, tx)));
/** 一个人名下某种货此刻真有几件（各户合计）。 */
const heldBy = (/** @type {any} */ g, /** @type {string} */ id, /** @type {string} */ resource) => accountsOf(g.engine, g.state, id).filter((a) => a.resource === resource).reduce((n, a) => n + a.balance, 0);

test('9. 缺货的单不是行情（居民的行情与玩家的应单候选同一处预核）：摊主挂卖后把货吃光、人还在摊前——旁人眼前的行情、比价、记下的行情里都没有这张单；货补上立刻又算；旁边另一个摊照常算', async () => {
  const h = await opened('c4-market-');
  try {
    const { g, who, residents } = h;
    const E = g.engine;
    const here = spot(g, who);
    const now = () => clockMinute(E, g.state);
    const [seller, rival, watcher] = residents.filter((id) => g.state.activities?.[id] === undefined);
    assert.ok(watcher, '前提：有三个手上没有活动的居民');
    for (const id of [seller, rival, watcher]) move(g, id, here);
    const [pay] = inHand(E, g.state, who, (a) => isMedium(E, a.resource));
    assert.ok(pay, '前提：玩家随身有钱');
    const coin = pay.resource;
    // 一种两个摊主原来都没有的货（挂单后手上有几件全由这里给的定；从玩家挂单卡「想要的货」里挑：实物、换得了主），经开局来源给摊主 5 件、给旁边的摊主 3 件。
    const pool = (card(g, ACT.post)?.slots.want ?? []).filter((/** @type {string} */ r) => !isMedium(E, r) && heldBy(g, seller, r) === 0 && heldBy(g, rival, r) === 0);
    let stall = '';
    const goods = pool.find((/** @type {string} */ r) => { const account = grant(g, seller, r, 5); if (account !== null) stall = account; return account !== null; });
    assert.ok(goods, '前提：有一种两个摊主原来都没有、换得了主的货经开局来源给得了居民');
    const side = grant(g, rival, goods, 3);
    assert.ok(side, '前提：同一种货也给得了旁边的摊主');
    // 旁人（另一个居民）眼前的行情、比价，与他看一眼之后记下的行情；玩家这一边是挂单视野与应单候选。
    const asksOf = (/** @type {string} */ id) => marketHere(E, g.state, id, now()).asks.get(goods) ?? 0n;
    const priced = (/** @type {string} */ id) => priceBeliefs(E, g.state, id, goods, coin, now()).asks.map((a) => a.offer);
    const noted = (/** @type {string} */ id) => {
      ok(runTransaction(E, g.state, (tx) => observe(E, g.state, id, now(), false, tx)));
      return marketBelief(E, g.state, id, here, now())?.asks.get(goods) ?? 0n;
    };
    const seen = (/** @type {string} */ id) => g.menu(null).offers.find((/** @type {any} */ o) => o.id === id);
    const listed = (/** @type {string} */ id) => card(g, ACT.accept)?.slots.offer.includes(id) ?? false;
    const ask = (/** @type {string} */ maker, /** @type {string} */ from, /** @type {number} */ qty) => {
      let id = '';
      ok(runTransaction(E, g.state, (tx) => { id = postOffer(E, g.state, { from, qty, wantTo: receivingAccount(E, g.state, pay.account, maker), wantQty: 1, expiresAtMinute: standsUntil(g) }, tx).id; }));
      return id;
    };
    const minute = now();
    const before = asksOf(watcher);
    // 摊主挂卖 5 件：是眼前的供应、眼前的价，记下来也是；玩家应得了。
    const first = ask(seller, stall, 5);
    assert.equal(asksOf(watcher), before + 5n, '挂卖 5 件：旁人眼前的供应多 5 件');
    assert.ok(priced(watcher).includes(first), '这张单是眼前的价');
    assert.equal(noted(watcher), before + 5n, '看一眼记下的行情里有这 5 件');
    assert.deepEqual([listed(first), seen(first)?.makerCannot], [true, undefined], '玩家应得了这张单');
    // 摊主把 5 件全吃光，人还站在摊前，单还摆着：这张单谁也应不了——旁人眼里它不再是供应、不是眼前的价，再看一眼记下的也没有它；玩家那边同一条拒因。
    gone(E, g.state, stall, 5, goods);
    assert.deepEqual([spot(g, seller), heldBy(g, seller, goods), seen(first)?.makerAway], [here, 0, undefined], '前提：货没了，人还在摊前，单还摆着');
    assert.equal(asksOf(watcher), before, '货吃光了：这张单不是眼前的供应');
    assert.equal(priced(watcher).includes(first), false, '也不是眼前的价');
    assert.equal(noted(watcher), before, '再看一眼：记下的行情里没有这 5 件了');
    assert.equal(asksOf(who), before, '换一个人看（玩家这个角色）也一样');
    assert.deepEqual([listed(first), seen(first)?.makerCannot?.facts.reason], [false, 'why_maker_not_enough'], '玩家应不了它，视野写明摊主货不够——与旁人的行情是同一处预核');
    // 同一分钟里货又补上：立刻又是供应（缓存不留过期读）。再吃光，又不是。
    ok(runTransaction(E, g.state, (tx) => post(E, g.state, { legs: [{ source: 'src_genesis', resource: goods, qty: 5 }, { account: stall, delta: 5 }], reason: 'verb_grant' }, tx)));
    assert.equal(asksOf(watcher), before + 5n, '货补上：立刻又是眼前的供应');
    assert.deepEqual([priced(watcher).includes(first), listed(first)], [true, true], '又是眼前的价，玩家又应得了');
    gone(E, g.state, stall, 5, goods);
    assert.equal(asksOf(watcher), before, '再吃光：又不是了');
    // 旁边另一个摊主挂卖 3 件同一种货：他的照常算，缺货的那张照旧不算。
    const second = ask(rival, String(side), 3);
    assert.equal(asksOf(watcher), before + 3n, '两个摊：只有交得出的那 3 件是供应');
    assert.deepEqual([priced(watcher).includes(first), priced(watcher).includes(second)], [false, true], '眼前的价只有交得出的那一张');
    assert.equal(noted(watcher), before + 3n, '记下的行情也只有那 3 件');
    assert.deepEqual([listed(first), listed(second)], [false, true], '玩家的应单候选是同一份');
    assert.equal(now(), minute, '前提：这几步都在同一分钟里');
    listedWorks(g, who, '两个摊、一个缺货');
    // 这里不接存读档：居民的入账与挂单是用规则函数直接造的前提，不在输入日志里，读档复演不出这一局（读档会照实拒收）；行情是从状态现算的，不另存。
  } finally { await h.done(); }
});

test('10. 别处的自家货只凭记得（居民与玩家界面同一份读法）：人在外头时家里那批货被拿光，他知道的「住处能补什么」、自家存量的估计都不变；不记得的就是不知道；回到家亲眼看见才改；非食用的余货只数伸手拿得到的', async () => {
  const h = await opened('c4-twin-');
  try {
    const { g, who, residents } = h;
    const E = g.engine;
    const now = () => clockMinute(E, g.state);
    const minute = now();
    const resources = Object.keys(E.vocab.families[FAM.resource].entries).sort().filter((r) => physicalItemOf(E, r) !== null);
    const needs = E.needs.rows.map((/** @type {any} */ r) => String(r.id));
    // 找一个在自己住处的居民、一条需要、一种货：按代号排在这种货前面、也能补这条需要的，他与他家名下一件都没有（照账本的真数核；开局后没过时间，
    // 他在家里看见的、记得的就是此刻的真数），这种货他与他家也没有——所以只要他知道自己有它，「住处能补这条需要的」头一样就是它。经开局来源给他 5 件（随身）。
    /** @type {{id: string, home: string, need: string, food: string, lot: string, had: bigint} | null} */
    let found = null;
    for (const id of residents.filter((x) => g.state.activities?.[x] === undefined)) {
      const home = homePlaceOf(E, g.state, id);
      if (home === null) continue;
      if (spot(g, id) !== home && (g.submitProposal({ effects: [{ op: 'move', subject: id, to: home }] }).ok !== true || spot(g, id) !== home)) continue;
      const { house } = householdOf(E, g.state, id);
      const has = (/** @type {string} */ r) => heldBy(g, id, r) !== 0 || (house !== null && heldBy(g, house, r) !== 0);
      for (const need of needs) {
        // 按代号从前往后看能补这条需要的货：碰到他或他家已有的就停（它排在前头，后面的轮不上）；没有的就试着给，给得了的头一样就是要找的。
        for (const food of resources) {
          if (!supplies(E, g.state, id, food, need)) continue;
          if (has(food)) break;
          if (isMedium(E, food)) continue;
          const had = ownedCount(E, g.state, id, food);
          const lot = grant(g, id, food, 5);
          if (lot !== null) { found = { id, home, need, food, lot, had }; break; }
        }
        if (found !== null) break;
      }
      if (found !== null) break;
    }
    assert.ok(found, '前提：有一个在家的居民，和一种给得了他、排在它前面能补同一条需要的货他家一件都没有的货');
    const { id, home, need, food, had } = found;
    const item = physicalItemOf(E, food);
    const helps = (/** @type {any} */ state) => homeKnown(E, state, id, now())[home]?.[need]?.item;
    const elsewhere = String([spot(g, who), facilityOf(g)].find((p) => p !== home));
    /** 只差「那一批货没了」的孪生世界：本局状态的副本上，把那一户的 5 件记进损耗。 */
    const twin = (/** @type {string} */ account, /** @type {string} */ resource) => {
      const copy = structuredClone(g.state);
      gone(E, copy, account, 5, resource);
      return copy;
    };
    const sameMind = (/** @type {any} */ other, /** @type {string} */ label) => {
      assert.deepEqual(homeKnown(E, other, id, now()), homeKnown(E, g.state, id, now()), `${label}：他知道的「住处能补什么」两个世界一模一样`);
      assert.deepEqual(knownSupplies(E, other, id, now()), knownSupplies(E, g.state, id, now()), `${label}：他记得的各处能补什么两个世界一模一样`);
      assert.equal(ownedCount(E, other, id, food), ownedCount(E, g.state, id, food), `${label}：自家存量的估计两个世界一样`);
    };
    // 随身带着：自知。放到住处脚下：就在眼前，照现看。
    assert.deepEqual([helps(g.state), ownedCount(E, g.state, id, food)], [item, had + 5n], '随身带着 5 件：知道自己有它');
    ok(stow(g, id, found.lot, 5, 'put'));
    const laid = accountsOf(E, g.state, id).find((a) => a.resource === food && a.balance > 0 && lotSpot(E, g.state, a.account) !== null);
    assert.deepEqual([laid?.balance, heldBy(g, id, food)], [5, 5], '前提：5 件都放在了住处，身上一件不剩');
    assert.deepEqual([helps(g.state), ownedCount(E, g.state, id, food)], [item, had + 5n], '放在住处脚下：就在眼前，照现看');
    // 一、没看过那一眼就到了外头（摆位，不经离场那一眼）：不记得家里有它，就是不知道——不去翻账本。远处那批货在不在，他知道的都一样。
    move(g, id, elsewhere);
    assert.notEqual(helps(g.state), item, '人在外头、不记得：不知道住处有它');
    // 人在外头时的自家存量估计（家人的近况此刻凭记得，与在家现看的未必同数，所以外头的几次只在外头之间比）：此刻不含那 5 件。
    const unaware = ownedCount(E, g.state, id, food);
    sameMind(twin(laid.account, food), '不记得');
    // 二、回家看一眼再出门：记得家里有 5 件。远处那批货被拿光了（孪生世界），他没看见，知道的一点不变。
    move(g, id, home);
    ok(runTransaction(E, g.state, (tx) => observe(E, g.state, id, now(), true, tx)));
    move(g, id, elsewhere);
    assert.deepEqual([helps(g.state), ownedCount(E, g.state, id, food)], [item, unaware + 5n], '看过一眼再出门：记得家里有它，估计里多了记得的那 5 件');
    const emptied = twin(laid.account, food);
    assert.equal(accountsOf(E, emptied, id).filter((a) => a.resource === food).reduce((n, a) => n + a.balance, 0), 0, '前提：孪生世界里那批货真的没了');
    sameMind(emptied, '记得');
    assert.equal(helps(emptied), item, '家里那批被拿光了、他没看见：还照记得的想');
    // 三、本局里那批真被拿光了：同一分钟再问，还是照记得的；回到家亲眼看见没有了，这才改。
    gone(E, g.state, laid.account, 5, food);
    assert.deepEqual([helps(g.state), ownedCount(E, g.state, id, food)], [item, unaware + 5n], '真被拿光了、人还在外头：照旧凭记得');
    move(g, id, home);
    assert.notEqual(helps(g.state), item, '回到家亲眼看见没有了：这才知道');
    assert.equal(ownedCount(E, g.state, id, food), had, '自家存量的估计也跟着改');
    // 四、同一类读口：非食用的余货（挑去集市卖的）只数伸手拿得到的。一种他家原来没有、哪条需要都不补的散货，给 5 件：
    // 在家带着、放在脚下都是 5 件富余（原来一件没有、没有要留的）；看一眼出门之后伸手拿不到，是 0 件——家里那批还在不在，都是 0 件。
    const courses = needCourses(E, g.state, id, now());
    const cloth = resources.find((r) => !isMedium(E, r) && needs.every((n) => !supplies(E, g.state, id, r, n)) && ownedCount(E, g.state, id, r) === 0n && heldBy(g, id, r) === 0 && grant(g, id, r, 5) !== null);
    assert.ok(cloth, '前提：有一种他家原来没有、哪条需要都不补的散货给得了他');
    assert.equal(goodsSpare(E, g.state, id, cloth, courses), 5n, '在家随身带着 5 件：都是富余');
    const carried = accountsOf(E, g.state, id).find((a) => a.resource === cloth && a.balance > 0);
    ok(stow(g, id, carried.account, 5, 'put'));
    const down = accountsOf(E, g.state, id).find((a) => a.resource === cloth && a.balance > 0 && lotSpot(E, g.state, a.account) !== null);
    assert.equal(down?.balance, 5, '前提：5 件都放在了住处');
    assert.equal(goodsSpare(E, g.state, id, cloth, courses), 5n, '放在住处脚下：伸手拿得到，仍是 5 件富余');
    ok(runTransaction(E, g.state, (tx) => observe(E, g.state, id, now(), true, tx)));
    move(g, id, elsewhere);
    assert.equal(ownedCount(E, g.state, id, cloth), 5n, '前提：出门后还记得家里有这 5 件');
    assert.equal(goodsSpare(E, g.state, id, cloth, courses), 0n, '人在外头：伸手拿不到，不算手边的富余');
    assert.equal(goodsSpare(E, twin(down.account, cloth), id, cloth, courses), 0n, '家里那批被拿光了的孪生世界里也一样');
    // 五、同一类读口：没见过价的货，卖方的底价照「把它买回来肯掏多少钱」定（trade-mind.mjs#buyBack），钱数是本人知道的——放在家里的钱凭记得，不读真值。
    // 回家，经开局来源再给他 60 枚钱，连同原有的全放在住处，看一眼出门。有人出钱要那 5 件布：底价 = min(W, ⌈W × 5 ÷ n⌉)，W 是他记得的可支配的钱
    // （本局里账上的真数与记得的一样），n = max(记得的自家存量 5 件, 安全边际天数)；天数随人浮动，只知道在规则给的上下限之间
    // （rules.economyLedger.sellBuffer.days，下限不小于 5 时 n 就是天数）。所以出价低于 ⌈5W ÷ 上限⌉ 的必不肯卖，不低于 ⌈5W ÷ 下限⌉ 的必肯卖。
    // 远处那些钱全没了的孪生世界里，他没看见，肯不肯卖一模一样。
    move(g, id, home);
    const [purse] = inHand(E, g.state, who, (a) => isMedium(E, a.resource));
    assert.ok(purse, '前提：玩家随身有钱（借它认是哪种钱）');
    const coin = purse.resource;
    assert.ok(grant(g, id, coin, 60), '前提：钱经开局来源给得了他');
    for (const a of accountsOf(E, g.state, id).filter((x) => x.resource === coin && x.balance > 0 && lotSpot(E, g.state, x.account) === null)) ok(stow(g, id, a.account, a.balance, 'put'));
    const coins = accountsOf(E, g.state, id).filter((x) => x.resource === coin && x.balance > 0);
    assert.ok(coins.length > 0 && coins.every((x) => lotSpot(E, g.state, x.account) !== null), '前提：他的钱全放在了住处，身上一枚不剩');
    const W = coins.filter((x) => isSpendable(E, x.purpose)).reduce((n, x) => n + x.balance, 0);
    ok(runTransaction(E, g.state, (tx) => observe(E, g.state, id, now(), true, tx)));
    move(g, id, elsewhere);
    assert.equal(ownedCount(E, g.state, id, cloth), 5n, '前提：出门后记得家里有那 5 件布');
    const [daysLo, daysHi] = Object(ruleValue(E.docData, LEDGER, 'sellBuffer')).days;
    const low = Math.ceil((5 * W) / daysHi) - 1;
    const high = Math.ceil((5 * W) / daysLo);
    assert.ok(daysLo >= 5 && daysHi >= daysLo && low >= 1 && high <= W, `前提：天数下限不小于 5，两个出价都在 1 与他的钱数之间 ${JSON.stringify({ W, daysLo, daysHi, low, high })}`);
    // 出价的人：另一户的一个居民，摆到他身边，经开局来源给够两张单的钱，开一户收布。
    const kin = householdOf(E, g.state, id).members;
    const bidder = residents.find((x) => !kin.includes(x) && g.state.activities?.[x] === undefined);
    assert.ok(bidder, '前提：有另一户的、手上没有活动的居民');
    move(g, bidder, elsewhere);
    const money = grant(g, bidder, coin, low + high);
    const into = grant(g, bidder, cloth, 1);
    assert.ok(money && into, '前提：钱与布都给得了出价的人');
    const bid = (/** @type {number} */ price) => {
      /** @type {any} */
      let o = null;
      ok(runTransaction(E, g.state, (tx) => { o = postOffer(E, g.state, { from: money, qty: price, wantTo: into, wantQty: 5, expiresAtMinute: standsUntil(g) }, tx); }));
      return o;
    };
    const cheap = bid(low);
    const fair = bid(high);
    /** 这张求购单他肯不肯应（应单守卫，与居民应单同一处：trade-mind.mjs#maySell）。 */
    const sells = (/** @type {any} */ state, /** @type {any} */ o) => maySell(E, state, id, o, new Map([[String(o.want.resource), -BigInt(o.want.qty)]]), needCourses(E, state, id, now()), now());
    assert.deepEqual([sells(g.state, cheap), sells(g.state, fair)], [false, true], `本局：出价 ${low} 枚不肯卖，出价 ${high} 枚肯卖`);
    const broke = structuredClone(g.state);
    for (const x of coins) gone(E, broke, x.account, x.balance, coin);
    assert.equal(accountsOf(E, broke, id).filter((x) => x.resource === coin).reduce((n, x) => n + x.balance, 0), 0, '前提：孪生世界里他放在家里的钱全没了');
    assert.deepEqual([sells(broke, cheap), sells(broke, fair)], [false, true], '家里的钱全没了、他没看见：肯不肯卖一模一样（不读远处钱的真数）');
    assert.equal(now(), minute, '前提：这几步都在同一分钟里');
  } finally { await h.done(); }
});

test('11. 自己挂的单交不出也标原因（挂单人自己、旁人、居民的行情同一处预核）：玩家把一种干粮全数挂卖，放下一件——自己眼前的单标「先拿起」，旁人看到同一条，居民行情不算；拿起即消；存档后吃掉一件——标「数量不够」；补回即消；换户补货（整批放下、另买一件进了另一批、再拿起并进那一批，单上记的户空了）照样交得出并成交；读档后自己与旁人看到的与存档那一刻逐项一致', async () => {
  const h = await opened('c4-own-');
  try {
    const { g, who, base, residents, root } = h;
    const E = g.engine;
    const now = () => clockMinute(E, g.state);
    walk(g, who, facilityOf(g));
    // 全走记进输入日志的入口（菜单动作与提案），读档才复演得出：一个居民摆到玩家身边，看玩家的单。
    const watcher = residents.find((id) => g.state.activities?.[id] === undefined);
    assert.ok(watcher, '前提：有一个手上没有活动的居民');
    move(g, watcher, spot(g, who));
    const posting = card(g, ACT.post);
    const eating = card(g, ACT.eat);
    const [pay] = inHand(E, g.state, who, (a) => isMedium(E, a.resource));
    assert.ok(posting && eating && pay, '前提：玩家随身有钱、有货可挂、有东西可吃');
    const single = (/** @type {string} */ r) => posting.slots.goods.filter((/** @type {string} */ x) => x === r).length === 1;
    // 随身的一种吃得了的货，只此一批、至少三件（放下一件、再吃掉一件后随身那一批仍在，补回的就进这一批）。
    const food = inHand(E, g.state, who, (a) => !isMedium(E, a.resource) && single(a.resource) && eating.slots.goods.includes(a.resource) && a.balance >= 3n)[0];
    assert.ok(food, '前提：随身有一种只此一批、至少三件、吃得了的货');
    const n = Number(food.balance);
    /** 某人此刻挂单视野里的这张单。 */
    const rowOf = (/** @type {any} */ engine, /** @type {any} */ state, /** @type {string} */ id, /** @type {string} */ offer) => (offersInView(engine, state, id) ?? []).find((/** @type {any} */ o) => o.id === offer);
    const asks = () => marketHere(E, g.state, watcher, now()).asks.get(food.resource) ?? 0n;
    const before = asks();
    ok(g.act({ act: ACT.post, targets: { goods: food.resource, want: pay.resource }, numbers: { qty: n, wantQty: 1, minutes: STANDS } }));
    const id = String(g.state.tradeOffers.offers.find((/** @type {any} */ o) => o.maker === who && o.give.resource === food.resource)?.id);
    const mineNow = () => rowOf(E, g.state, who, id);
    const theirsNow = () => rowOf(E, g.state, watcher, id);
    assert.deepEqual([mineNow()?.mine, mineNow()?.makerCannot, theirsNow()?.mine, theirsNow()?.makerCannot], [true, undefined, false, undefined], '全数挂出、货都在手上：自己与旁人眼前都是好好的一张单');
    assert.equal(asks(), before + BigInt(n), `居民行情里多了这 ${n} 件`);
    // 放下一件：随身少一件、脚下有一件——自己眼前的单写明「先拿起」；旁人看到的是同一条；居民行情不再算它。
    ok(stow(g, who, food.account, 1, 'put'));
    assert.deepEqual([mineNow()?.makerAway, mineNow()?.makerCannot?.code, mineNow()?.makerCannot?.facts.reason], [undefined, 'E-ACT-PRECONDITION', 'why_maker_put_down'], '放下一件：自己挂的单标明交不出、先拿起');
    assert.deepEqual(theirsNow()?.makerCannot, mineNow().makerCannot, '旁人眼里是同一条原因');
    assert.equal(asks(), before, '交不出的单不是居民行情');
    // 拿起来：原因即消，行情又算。
    const down = () => accountsOf(E, g.state, who).find((a) => a.resource === food.resource && a.balance > 0 && lotSpot(E, g.state, a.account) !== null);
    ok(stow(g, who, String(down()?.account), 1, 'pick'));
    assert.deepEqual([mineNow()?.makerCannot, theirsNow()?.makerCannot, asks()], [undefined, undefined, before + BigInt(n)], '拿起来：自己、旁人眼前都不再标，行情又算');
    // 再放下一件，存档：线上回包（网页读的就是它）里「我的挂单」带着这条原因。
    ok(stow(g, who, food.account, 1, 'put'));
    const atSave = (await view(base)).json;
    assert.equal(atSave.result, 'ok', JSON.stringify(atSave));
    const wireRow = (/** @type {any} */ v) => v.offers.find((/** @type {any} */ o) => o.id === id);
    assert.deepEqual([wireRow(atSave)?.mine, wireRow(atSave)?.makerCannot?.facts.reason], [true, 'why_maker_put_down'], '线上回包：我的挂单写明先拿起');
    const savedMine = mineNow();
    const savedTheirs = theirsNow();
    assert.equal((await saveAt(base, 1)).json.result, 'ok');
    // 存档后吃掉随身的一件（吃喝写者的提案，点明是随身那一批：手上与脚下各有一批同种货，按货名点是两可的，菜单按候选编号区分）：
    // 手上 n - 2、脚下 1，合计也不够 n——写明「数量不够」，旁人同一条。
    ok(g.submitProposal({ effects: [{ op: 'ingest', actor: who, account: food.account, qty: 1 }] }));
    assert.equal(heldBy(g, who, food.resource), n - 1, '前提：吃掉了一件');
    assert.deepEqual([mineNow()?.makerCannot?.facts.reason, theirsNow()?.makerCannot?.facts.reason], ['why_maker_not_enough', 'why_maker_not_enough'], '吃掉一件：自己与旁人眼前都写明数量不够');
    ok(stow(g, who, String(down()?.account), 1, 'pick'));
    assert.equal(mineNow()?.makerCannot?.facts.reason, 'why_maker_not_enough', '把放下的拿起来也还差一件');
    // 补回一件（经开局来源入账到同一批）：原因即消。
    ok(runTransaction(E, g.state, (tx) => post(E, g.state, { legs: [{ source: 'src_genesis', resource: food.resource, qty: 1 }, { account: food.account, delta: 1 }], reason: 'verb_grant' }, tx)));
    assert.deepEqual([heldBy(g, who, food.resource), mineNow()?.makerCannot, theirsNow()?.makerCannot], [n, undefined, undefined], '补回一件：自己与旁人眼前都不再标');
    // 换户补货（李白 R4 裁定）：单上记的出物户（food.account）不改，货却换进了别的批次——单子照样交得出、照样成交（每次用时重找他随身的那一户，offers.mjs#giveLot）。
    const carried = () => inHand(E, g.state, who, (a) => a.resource === food.resource);
    // ① 随身那一批整批放下：手上一件没有、脚下 n 件——写明「先拿起」，旁人同一条，居民行情不算。
    ok(stow(g, who, food.account, n, 'put'));
    assert.deepEqual([carried().length, mineNow()?.makerCannot?.facts.reason, theirsNow()?.makerCannot?.facts.reason, asks()], [0, 'why_maker_put_down', 'why_maker_put_down', before], '整批放下：手上没有，先拿起');
    // ② 另买一件：给旁边的居民经开局来源入账一件同种货（他的货是前提），他经挂单原语卖；玩家从菜单应单买下——手上没有同种货，买到的进另一户，不是单上记的那一户。
    const purpose = parseAccount(E, food.account).purpose;
    const watcherFood = heldBy(g, watcher, food.resource);
    const lot = { account: '' };
    ok(runTransaction(E, g.state, (tx) => {
      lot.account = openAccount(E, g.state, watcher, { kind: food.resource }, purpose, tx);
      post(E, g.state, { legs: [{ source: 'src_genesis', resource: food.resource, qty: 1 }, { account: lot.account, delta: 1 }], reason: 'verb_grant' }, tx);
    }));
    /** @type {{id: string}} */
    let sold = { id: '' };
    ok(runTransaction(E, g.state, (tx) => { sold = postOffer(E, g.state, { from: lot.account, qty: 1, wantTo: receivingAccount(E, g.state, pay.account, watcher), wantQty: 1, expiresAtMinute: standsUntil(g) }, tx); }));
    ok(g.act({ act: ACT.accept, targets: { offer: sold.id } }));
    const [bought] = carried();
    assert.deepEqual([carried().length, bought?.balance, bought?.account === food.account], [1, 1n, false], '买到的一件在手上，进的是另一户');
    assert.deepEqual([mineNow()?.makerCannot?.facts.reason, theirsNow()?.makerCannot?.facts.reason], ['why_maker_put_down', 'why_maker_put_down'], '手上 1 件、脚下 n 件：仍是先拿起');
    // ③ 把放下的整批拿起：并进手上新买的那一批，单上记的那一户空了——照样交得出：自己、旁人都不再标，行情又算。
    const ground = accountsOf(E, g.state, who).filter((a) => a.resource === food.resource && a.balance > 0 && lotSpot(E, g.state, a.account) !== null);
    assert.equal(ground.length, 1, '前提：脚下只有放下的那一批');
    ok(stow(g, who, ground[0].account, ground[0].balance, 'pick'));
    assert.deepEqual(carried().map((a) => [a.account, a.balance]), [[bought.account, BigInt(n + 1)]], '拿起的并进手上那一批');
    assert.equal(accountsOf(E, g.state, who).find((a) => a.account === food.account)?.balance ?? 0, 0, '单上记的那一户已空');
    assert.deepEqual([mineNow()?.makerCannot, theirsNow()?.makerCannot, asks()], [undefined, undefined, before + BigInt(n)], '换了户照样交得出：自己、旁人都不再标，行情又算');
    // ④ 成交：居民用刚收到的钱应这张单——走居民自己应单的那条路（trade-mind.mjs：先问 deliverable，再在本人事务里 acceptOffer；
    // 玩家的 offer.accept 原语只签玩家受控的那一腿，不能替居民应单）。n 件从换过的那一户交出，玩家收回一份钱，单子收走。
    const [paying] = inHand(E, g.state, watcher, (a) => a.resource === pay.resource);
    assert.ok(paying, '前提：居民手上有刚收到的钱');
    const coin = heldBy(g, who, pay.resource);
    const standingOffer = offerOrNull(E, g.state, id);
    assert.ok(standingOffer, '前提：这张单还在');
    assert.equal(deliverable(E, g.state, standingOffer), true, '居民应单前的预判：换了户照样交得出');
    ok(runTransaction(E, g.state, (tx) => { acceptOffer(E, g.state, { offer: id, from: paying.account }, tx); }));
    assert.deepEqual([heldBy(g, who, food.resource), heldBy(g, watcher, food.resource), heldBy(g, who, pay.resource), mineNow()], [1, watcherFood + n, coin + 1, undefined], '成交：n 件交给居民，钱到手，单子收走');
    // 读档复演出的那一局：自己与旁人眼里的这张单，与存档那一刻逐项一致；线上回包也一样。
    const back = replay_apply(loadSlot({ slot: 1 }, { saveRoot: root }));
    assert.deepEqual([rowOf(back.engine, back.state, who, id), rowOf(back.engine, back.state, watcher, id)], [savedMine, savedTheirs], '读档后：自己、旁人看到的这张单与存档那一刻逐项一致');
    assert.equal((await loadAt(base, 1)).json.result, 'ok');
    assert.deepEqual(wireRow((await view(base)).json), wireRow(atSave), '读档后：线上回包里的我的挂单与存档那一刻逐项一致');
  } finally { await h.done(); }
});

test('12. 缺写者不静默放行（菜单准入与提交走同一个内核入口 kernel/transaction.mjs#admitProposal → resolve）：菜单里某条动作的原语临时没有处理函数——菜单显式报 E-EFF-PRIMITIVE，不把它悄悄列出；同一提案直接开工同样报 E-EFF-PRIMITIVE；装回即照常列出', async () => {
  const h = await opened('c4-writer-');
  try {
    const { g, who } = h;
    const E = g.engine;
    // 从菜单现找一条可执行项：它收窄出的提案带行动者，其中有一个原语不是内核内置、由规则层写者处理。
    /** @type {{act: string, op: string, proposal: any} | null} */
    let found = null;
    for (const a of g.menu(null).affordances) {
      const [pick] = combosOf(a);
      const plan = E.resolveIntent(g.state, { act: a.act, actor: who, slots: pick.slots, numbers: pick.numbers });
      assert.equal(plan.ok, true, `菜单列出的 ${a.act} 收窄即被拒 ${JSON.stringify(plan)}`);
      const op = plan.proposal.effects.map((/** @type {any} */ e) => String(e.op)).find((/** @type {string} */ o) => !handlesOp(o) && E.primitiveWriters.has(o));
      if (op !== undefined && typeof plan.proposal.actor === 'string') { found = { act: String(a.act), op, proposal: plan.proposal }; break; }
    }
    assert.ok(found, '前提：菜单里有一条动作的原语由规则层写者处理');
    const { act, op, proposal } = found;
    const writer = E.primitiveWriters.get(op);
    E.primitiveWriters.delete(op);
    try {
      // 新拷一份状态再投影（不读本局已有的菜单缓存）。
      assert.throws(() => menuOf(E, structuredClone(g.state), who), (/** @type {any} */ e) => e?.code === 'E-EFF-PRIMITIVE', `缺 ${op} 的写者：菜单显式报错，不把 ${act} 静默列出`);
      const started = startActivity(E, structuredClone(g.state), proposal, who);
      assert.deepEqual([started.ok, started.code], [false, 'E-EFF-PRIMITIVE'], '同一提案直接开工：内核同样拒收');
    } finally { E.primitiveWriters.set(op, writer); }
    assert.ok(menuOf(E, structuredClone(g.state), who).affordances.some((a) => a.act === act), `写者装回：${act} 照常列出`);
  } finally { await h.done(); }
});
