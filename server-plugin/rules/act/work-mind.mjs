// 居民应单做工 v1（李白 12-02 裁定及“意图记忆选甲”）。只在本人一条需要都没感觉到时由 act/mind.mjs#decide 调。
// 接单：同地 open 求购单要的货，是某张配方的产出；原料随身或就在眼前，工具随身、眼前有或同聚落某处固定配着；买主此刻在场；
//   单子不过期，或剩下的时间严格多于预计往返加做工；交割后卖得掉（trade-mind.mjs#maySell，与应单同一守卫），
//   消耗掉原料后自家（本人加家户）那种原料能撑的天数也不少于买主买后的天数。合条件的几张里，每分钟报价最高的一张（同应单排序，不折价）。
// 做单：每次只走一步（拿起原料、走到有工具处、做工、走回挂单处），下一步按当时的状态重新推；交割就是 sellSurplus 应单。
//   记忆只有 minds.<本人>.job = 要约 id；单子不在了或任一条件不再满足即忘掉。
// 不认任何配方、物品、工具、场所代号：全按配方表与设施类型表读。
import { KernelError } from '../../kernel/errors.mjs';
import { ruleValue } from '../load/registry.mjs';
import { craftCost, fixedToolsAt, hasTool, inputGroups, outputRows, reachable } from '../item/craft.mjs';
import { accountsOf, isSpendable, lotSpot, parseAccount, physicalItemOf, vocabEntry } from '../economy/ledger.mjs';
import { offerHere, offerOrNull, offersFacing } from '../economy/offers.mjs';
import { daysOf, buyerDays, maySell } from '../economy/trade-mind.mjs';
import { governorOf } from '../polity/govern.mjs';
import { householdAccounts } from '../place/reach.mjs';
import { advanceCeiling } from '../place/resource-field.mjs';
import { placeOf } from '../place/zone.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { resourceOfItem } from '../social/outfit.mjs';
import { skillValue } from '../skill/skill.mjs';
import { walkMinutes } from '../travel/walk.mjs';

/** @typedef {import('../economy/trade-mind.mjs').TradeMindEngine & import('../item/craft.mjs').CraftEngine} WorkEngine */
/** @typedef {import('../economy/offers.mjs').Offer} Offer */
/** @typedef {import('../status/need.mjs').NeedCourse} Course */
/** 一步：做哪张单、原语、做完整张单预计还要几分钟、报价件数。 @typedef {{offer: string, effects: Array<Record<string, unknown>>, minutes: number, pay: number, seq: number}} Step */

/** 拿起的方向条目代号（stow_direction 里 handler 为 pick 的那条）。 @param {WorkEngine} engine @returns {string} */
export function pickDirection(engine) {
  const entries = Object(Object(Object(Object(engine.vocab).families).stow_direction).entries);
  return String(Object.keys(entries).sort().find((k) => Object(vocabEntry(engine, 'stow_direction', k)).handler === 'pick'));
}

/** 这张单对本人还作数：open、未到期、别人挂的、公开或定向给本人。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string} offer @param {number} at @returns {boolean} */
export function jobStands(engine, state, id, offer, at) {
  const o = offerOrNull(engine, state, offer);
  return o !== null && o.status === 'open' && o.maker !== id && (o.counterparty === null || o.counterparty === id) && (o.expiresAtMinute === null || o.expiresAtMinute > at);
}

/** 走到 place 要几分钟：已在那儿 0，走不过去 null。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string} place @returns {number | null} */
function minutesTo(engine, state, id, place) {
  if (placeOf(engine, state, id) === place) return 0;
  try { return walkMinutes(engine, state, id, place); } catch (e) {
    if (e instanceof KernelError && (e.code === 'E-ACT-PRECONDITION' || e.code === 'E-ACT-CAPACITY')) return null;
    throw e;
  }
}

/** 这些账户里某物品的件数。 @param {ReadonlyArray<{item: string, balance: number}>} xs @param {string} item */
const countOf = (xs, item) => xs.filter((a) => a.item === item).reduce((n, a) => n + a.balance, 0);

/** 账户串 → 物品与余额（非实物略去）。 @param {WorkEngine} engine @param {object} state @param {readonly string[]} accounts */
function lotsOf(engine, state, accounts) {
  return accounts.flatMap((account) => {
    const { holder, resource } = parseAccount(engine, account);
    const item = physicalItemOf(engine, resource);
    const balance = accountsOf(engine, state, holder).find((a) => a.account === account)?.balance ?? 0;
    return item === null || balance < 1 ? [] : [{ account, item, balance }];
  });
}

/** 本人名下可支配的账户串。 @param {WorkEngine} engine @param {object} state @param {string} id */
const ownAccounts = (engine, state, id) => accountsOf(engine, state, id).filter((a) => a.balance > 0 && isSpendable(engine, a.purpose)).map((a) => a.account);

/** 去哪儿做：眼前工具齐就在这儿；否则挂单处所在聚落里固定配齐工具、走得到的地点中最近的。 @param {WorkEngine} engine @param {object} state @param {string} id @param {Offer} o @param {ReturnType<typeof inputGroups>} tools @param {ReadonlyArray<{item: string, balance: number}>} pool @param {ReadonlyArray<{item: string, balance: number}>} carried */
function workplace(engine, state, id, o, tools, pool, carried) {
  const fits = (/** @type {ReadonlyArray<{item: string, balance: number}>} */ have, /** @type {readonly string[]} */ fixed) => tools.every((g) => g.some((t) => t.items.some((it) => hasTool(have, fixed, it, t.qty))));
  const here = placeOf(engine, state, id);
  if (here !== null && fits(pool, fixedToolsAt(engine, state, here))) return { place: here, minutes: 0 };
  const town = governorOf(engine, state, String(o.place))?.org;
  if (town === undefined) return null;
  return engine.bake.placeTree.byLevel
    .filter((p) => fits(carried, fixedToolsAt(engine, state, p)) && governorOf(engine, state, p)?.org === town)
    .flatMap((place) => {
      const minutes = minutesTo(engine, state, id, place);
      return minutes === null ? [] : [{ place, minutes }];
    })
    .sort((a, b) => a.minutes - b.minutes || (a.place < b.place ? -1 : 1))[0] ?? null;
}

/** 按这张配方做这张单的下一步；做不成即 null。 @param {WorkEngine} engine @param {object} state @param {string} id @param {Offer} o @param {string} recipe @param {ReadonlyArray<Course>} courses @param {number} at @returns {Step | null} */
function craftStep(engine, state, id, o, recipe, courses, at) {
  const skill = String(dim(engine, null, 'recipe', recipe, 'skill').value);
  const read = skillValue(engine, state, id, skill);
  if (!read.known || Number(read.value) < Number(dim(engine, null, 'recipe', recipe, 'skillMin').value)) return null;
  const pool = reachable(engine, state, id);
  const carried = pool.filter((a) => lotSpot(engine, state, a.account) === null);
  const goods = String(physicalItemOf(engine, o.want.resource));
  const groups = inputGroups(engine, recipe);
  const used = groups.filter((g) => g.every((x) => x.consumed));
  const home = lotsOf(engine, state, [...ownAccounts(engine, state, id), ...householdAccounts(engine, state, id)]);
  const buyer = buyerDays(engine, state, o, at);
  if (buyer === null || used.length === 0) return null;
  // 从一批起往上找：交得出（一个账户够数、卖后还剩）且守卫过的最少批数；原料不够或超过一次提案的时长上限即做不成。
  for (let batches = 1; ; batches += 1) {
    const cost = craftCost(engine, recipe, Number(read.value), batches);
    if (cost.minutes > advanceCeiling(engine)) return null;
    /** @type {Array<{item: string, qty: number}>} */
    const need = [];
    for (const g of used) {
      const hit = g.flatMap((x) => x.items.map((item) => ({ item, qty: x.qty * batches }))).find((x) => countOf(pool, x.item) >= x.qty);
      if (hit === undefined) return null;
      need.push(hit);
    }
    const out = cost.outputs.find((x) => x.item === goods);
    const kept = out === undefined ? 0 : out.made - out.spilled;
    const rest = countOf(carried, goods) + kept - o.want.qty;
    if (kept < o.want.qty || rest < 1 || !maySell(engine, state, id, o, rest, courses, at)) continue;
    const spared = need.every(({ item, qty }) => {
      const days = daysOf(engine, state, id, resourceOfItem(engine, item), countOf(home, item) - qty, courses);
      return days === null || days >= buyer;
    });
    if (!spared) return null;
    const tools = groups.filter((g) => g.every((x) => !x.consumed));
    const spot = workplace(engine, state, id, o, tools, pool, carried);
    if (spot === null) return null;
    const away = spot.minutes > 0;
    // 返程：现在就在挂单处则照去程估；已经在做工处则从这儿现算。
    const back = placeOf(engine, state, id) === o.place ? spot.minutes : minutesTo(engine, state, id, String(o.place));
    if (back === null) return null;
    const { minutes: stow } = Object(ruleValue(engine.docData, 'social', 'stow'));
    const short = away ? need.find(({ item, qty }) => countOf(carried, item) < qty) : undefined;
    const step = (/** @type {Array<Record<string, unknown>>} */ effects) => ({ offer: o.id, effects, minutes: spot.minutes + cost.minutes + back + (short === undefined ? 0 : Number(stow)), pay: o.give.qty, seq: o.seq });
    if (short !== undefined) {
      const from = pool.find((a) => a.item === short.item && lotSpot(engine, state, a.account) !== null);
      if (from === undefined) return null;
      const qty = Math.min(from.balance, short.qty - countOf(carried, short.item));
      return step([{ op: 'stow', actor: id, account: from.account, qty, direction: pickDirection(engine) }, { op: 'time', minutes: Number(stow) }]);
    }
    if (away) return step([{ op: 'walk', actor: id, place: spot.place }]);
    return step([{ op: 'craft', actor: id, recipe, batches, maxMinutes: advanceCeiling(engine) }]);
  }
}

/** 这张单的下一步：手里已经交得出就走回挂单处；否则按配方表找一张能做出所求之物的配方。做不下去即 null。 @param {WorkEngine} engine @param {object} state @param {string} id @param {Offer} o @param {ReadonlyArray<Course>} courses @param {number} at @param {boolean} taken 已经接下的单（手里有现货时才走回去；没接的现货单归应单管） @returns {Step | null} */
function stepFor(engine, state, id, o, courses, at, taken) {
  const goods = physicalItemOf(engine, o.want.resource);
  if (goods === null || o.place === null) return null;
  const carried = lotsOf(engine, state, ownAccounts(engine, state, id).filter((a) => lotSpot(engine, state, a) === null));
  const rest = countOf(carried, goods) - o.want.qty;
  if (rest >= 1 && carried.some((a) => a.item === goods && a.balance >= o.want.qty)) {
    // 已在挂单处还没交割掉（买主不在等），不再守着。
    const minutes = taken && maySell(engine, state, id, o, rest, courses, at) ? minutesTo(engine, state, id, o.place) : null;
    return minutes === null || minutes === 0 ? null : { offer: o.id, effects: [{ op: 'walk', actor: id, place: o.place }], minutes, pay: o.give.qty, seq: o.seq };
  }
  const recipes = Object.keys(Object(Object(engine.registry.tables.get('recipe')).rows)).sort();
  for (const recipe of recipes) {
    if (!outputRows(engine, recipe).some((x) => x.item === goods)) continue;
    const step = craftStep(engine, state, id, o, recipe, courses, at);
    if (step !== null) return step;
  }
  return null;
}

/**
 * 此刻做工的一步（见文件头）：有接下的单就推它的下一步；没有就在同地求购单里挑。没有可做的即 null。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {string | null} job @param {ReadonlyArray<Course>} courses @param {number} at @returns {Step | null}
 */
export function workStep(engine, state, id, job, courses, at) {
  const inTime = (/** @type {Offer} */ o, /** @type {Step | null} */ s) => (s !== null && (o.expiresAtMinute === null || o.expiresAtMinute - at > s.minutes) ? s : null);
  if (job !== null) {
    const o = offerOrNull(engine, state, job);
    return o === null ? null : inTime(o, stepFor(engine, state, id, o, courses, at, true));
  }
  return offersFacing(engine, state, id)
    .filter((o) => o.maker !== id && offerHere(engine, state, id, o) && offerHere(engine, state, o.maker, o))
    .flatMap((o) => inTime(o, stepFor(engine, state, id, o, courses, at, false)) ?? [])
    .sort((a, b) => {
      const x = BigInt(a.pay) * BigInt(b.minutes);
      const y = BigInt(b.pay) * BigInt(a.minutes);
      return x > y ? -1 : x < y ? 1 : a.seq - b.seq;
    })[0] ?? null;
}
