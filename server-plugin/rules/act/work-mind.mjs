// 居民应单做工 v1（李白 12-02 裁定及“意图记忆选甲”）。只在本人一条需要都没感觉到时由 act/mind.mjs#decide 调。
// 接单：同地 open 求购单要的货，是某张配方的产出；原料随身或就在眼前，工具随身、眼前有或同聚落某处固定配着；买主此刻在场；
//   单子剩下的时间严格多于预计往返加做工；耗料、出货、交割合起来之后卖得掉（trade-mind.mjs#maySell，与应单同一守卫：自家仍够本人的安全边际）。合条件的几张里，折成同一种媒介后每分钟报酬最高的一张（同应单排序，trade-mind.mjs#byWorth）。
// 做单：每次只走一步（拿起原料、走到有工具处、做工、走回挂单处），下一步按当时的状态重新推；交割就是 sellSurplus 应单。
//   记忆是 minds.<本人>.job = 接单那一刻看见的这张单的快照（Job：单号、序号、挂单处、对方给什么要什么、到期时刻；收口五，李白 12-13）：人离开挂单处去取料、做工时只凭这份快照，
//   不去翻账簿（G-08：那张单后来成没成交、撤没撤、续没续，不在场看不见）；回到挂单处经此处投影（social/observer.mjs#perceive）重看，单还摆着就照眼前的更新快照，不在了或任一条件不再满足即忘掉。
//   交货不必多留一件：手上的现货连同这一批的期望良品够整张单就接、就交，自家够不够用由同一守卫（trade-mind.mjs#maySell）判，不另设「必须多做一件」的门槛。
// 备货赶集（李白 12-03 城乡回流①追加裁定）：人在市集上亲眼见到别人求购、本人又做得出的货（有配方且值得试（期望良品为正）、本聚落有原料堆与配齐器具的地点），
//   记进 minds.<本人>.orders（资源 → 见到的未满足件数）；集日带着这种货到了市集、已经没人求购即忘掉。只在没有感觉到的需要时备货：缺料先拿自家放着的，
//   再去原料堆取（take），到作坊一批一批做（craft），够交货且自家仍不缺就停；背不动即停。赶集与成交走 mind.mjs 的上市与 trade-mind.mjs 的应单。
// 零技能直取（李白 12-06 线 2 裁定）：没有配方也行——本聚落的原料堆上直接取得到的货（柴火、陶土、熟了的田里的粮食等，按堆与 take 的取用方法读，不要技能）就算成品，备货赶集同一条路径：
//   记下见到的求购、去堆上取到够交货、集日带去应单；工钱仍是买主的出价（trade-mind.mjs#bidTotal），这里不设任何价与工时。
//   原料堆（野生的柴、农田里的庄稼同一条规则）只凭本人知道的：知道有哪些堆是开局先验与去过的（知情库，social/observer.mjs），空没空、熟没熟、剩多少都是到场看见或听说的，
//   记得已取空（没熟、收光）且还没忘的不去，忘了就再去看一眼（李白 12-07 线 6 裁定 3）；走到了才发现变了，再改记。
// 接下的单（minds.<本人>.job）还作不作数：站在挂单处才看得见成没成交、撤没撤（此处投影里还摆着即作数）；不在场只按快照里记得的到期判（G-08）。
// 手艺不到门槛也可以试（线 9，李白 12-07）：值不值得试只看本人按此刻读数做一批的期望良品（item/craft.mjs#craftCost 的 expected，定点）——
//   期望良品 = 全做成时的成品件数 × (1 − 失败率)，按整件向下取；不大于 0（失败率到 1，或扣掉洒落、按成算后一批期望不足 1 件）即不试，不空跑。接单按期望良品凑够交货的批数，做坏了下一步按手上实有的再推。
//   不另设风险偏好：赔料与否由耗料、出货、交割合起来的守卫（trade-mind.mjs#maySell）判，与熟手同一条。
// 不认任何配方、物品、工具、场所代号：全按配方表与设施类型表读。
import { KernelError } from '../../kernel/errors.mjs';
import { fixedScale } from '../../kernel/det-math.mjs';
import { activityOf } from '../../kernel/transaction.mjs';
import { ruleValue } from '../load/registry.mjs';
import { craftCost, fixedToolsAt, hasTool, inputGroups, outputRows, reachable } from '../item/craft.mjs';
import { saleStock } from '../economy/trade.mjs';
import { accountsOf, isHeapProduct, isSpendable, lotSpot, parseAccount, physicalItemOf, vocabEntry, countNumber, minQty, qtyOf, readQty } from '../economy/ledger.mjs';
import { byWorth, demandAt, goodsSpare, maySell, stallsOf, keptForUse } from '../economy/trade-mind.mjs';
import { householdOf, marketDay, ownedCount } from '../economy/surplus.mjs';
import { governorOf, placesOf } from '../polity/govern.mjs';
import { householdAccounts } from '../place/reach.mjs';
import { advanceCeiling, drawnAt, gatherHere } from '../place/resource-field.mjs';
import { placeOf } from '../place/zone.mjs';
import { believedDraws, hereDrawn, homePlaceOf, knownPlaces, offersStanding, perceive, spotOf } from '../social/observer.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { resourceOfItem } from '../social/outfit.mjs';
import { needCourses } from '../status/need.mjs';
import { skillValue } from '../skill/skill.mjs';
import { walkMinutes } from '../travel/walk.mjs';
import { unslowedPieces } from '../travel/trip.mjs';

/** @typedef {import('../economy/trade-mind.mjs').TradeMindEngine & import('../item/craft.mjs').CraftEngine} WorkEngine */
/** @typedef {import('../economy/offers.mjs').Offer} Offer */
/** @typedef {import('../status/need.mjs').NeedCourse} Course */
/**
 * 接下的一张求购单的快照（见文件头）：接单那一刻（与每次回到挂单处时）本人看见的——单号 id、序号 seq、挂单处 place、对方给什么 give、要什么 want、到期时刻 expiresAtMinute。
 * 字段名同要约里的这几项，眼前的单（Offer）可以直接当它用；不带挂单人与账户串（做单用不着，也不该凭它去查别人）。
 * @typedef {Readonly<{id: string, seq: number, place: string | null, give: Readonly<{resource: string, qty: bigint}>, want: Readonly<{resource: string, qty: bigint}>, expiresAtMinute: number}>} Job
 */
/** 一步：做哪张单（offer 单号，job 这张单此刻看见的快照——接下来记进 minds.<本人>.job）、整单估算 effects、此趟实际开工 next、预计剩余分钟、报价。 @typedef {{offer: string, job: Job, effects: Array<Record<string, unknown>>, next: Array<Record<string, unknown>>, minutes: number, give: {resource: string, qty: bigint}, seq: number}} Step */

/** 眼前的一张单 → 接单快照（只留 Job 的几项）。 @param {Job} o @returns {Job} */
const jobFrom = (o) => Object.freeze({ id: o.id, seq: o.seq, place: o.place, give: Object.freeze({ resource: o.give.resource, qty: o.give.qty }), want: Object.freeze({ resource: o.want.resource, qty: o.want.qty }), expiresAtMinute: o.expiresAtMinute });

/** 接单快照 → 存进状态的记录（件数记十进制串；minds.<本人>.job，写者 act/mind.mjs）。 @param {Job} job */
export const jobRecord = (job) => ({ id: job.id, seq: job.seq, place: job.place, give: { resource: job.give.resource, qty: String(job.give.qty) }, want: { resource: job.want.resource, qty: String(job.want.qty) }, expiresAtMinute: job.expiresAtMinute });

/**
 * 状态里的记录 → 接单快照；没有记录（undefined）为 null。记录缺项、类型不对即数据坏了，直接报错（不拿默认值凑）。
 * @param {unknown} v @returns {Job | null}
 */
export function jobOf(v) {
  if (v === undefined) return null;
  const r = Object(v);
  const leg = (/** @type {unknown} */ x, /** @type {string} */ what) => {
    const l = Object(x);
    if (typeof l.resource !== 'string') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `minds job ${what}: resource must be a string`);
    return Object.freeze({ resource: l.resource, qty: readQty(l.qty, `minds job ${what}`) });
  };
  if (typeof r.id !== 'string' || !Number.isSafeInteger(r.seq) || !(r.place === null || typeof r.place === 'string') || !Number.isSafeInteger(r.expiresAtMinute)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `minds job ${JSON.stringify(v)}: needs id, seq, place and expiresAtMinute`);
  return Object.freeze({ id: r.id, seq: r.seq, place: r.place, give: leg(r.give, 'give'), want: leg(r.want, 'want'), expiresAtMinute: r.expiresAtMinute });
}

/**
 * 本人此刻就站在这张单的挂单处时，眼前还摆着的这张单（此处投影：对本人摆着、还作数；挂单人在不在场另由应单与做单的下一步管）；不在挂单处、已不摆着为 null。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {Job} job @param {number} at @returns {Job | null}
 */
function jobSeen(engine, state, id, job, at) {
  if (job.place === null || spotOf(engine, state, id) !== job.place) return null;
  return perceive(engine, state, id, at)?.offers.find((x) => x.offer.id === job.id && x.offer.maker !== id)?.offer ?? null;
}

/** 拿起的方向条目代号（stow_direction 里 handler 为 pick 的那条）。 @param {WorkEngine} engine @returns {string} */
export function pickDirection(engine) {
  const entries = Object(Object(Object(Object(engine.vocab).families).stow_direction).entries);
  return String(Object.keys(entries).sort().find((k) => Object(vocabEntry(engine, 'stow_direction', k)).handler === 'pick'));
}

/** 放下的方向条目代号（stow_direction 里 handler 为 put 的那条）。 @param {WorkEngine} engine @returns {string} */
export function putDirection(engine) {
  const entries = Object(Object(Object(Object(engine.vocab).families).stow_direction).entries);
  return String(Object.keys(entries).sort().find((k) => Object(vocabEntry(engine, 'stow_direction', k)).handler === 'put'));
}

/**
 * 同在一处的家里人这会儿正伸手去拿的货（当面看得见）：账户 → 他们合起来要拿几件。挑拿起目标时按剩下的算（一堆粮各舀各的，单件的锅罐让给先伸手的）；拿不拿得到仍由 stow 核。只在有放着的候选时调。
 * 阶段性简化（总纲 1.3.3）：只看同户成员，因为放着的货目前只有同户能互拿（reach.mjs#mayTakeFrom）；退场条件：开放非同户的公共拾取时改查「同处人物索引」，不退回扫全部活动表。
 * @param {WorkEngine} engine @param {object} state @param {string} id @returns {Map<string, bigint>}
 */
export function pickingInPlace(engine, state, id) {
  // 同在一处的人：此处投影里眼前的人（social/observer.mjs#perceive，与给玩家看的同一份）。
  const here = perceive(engine, state, id, clockMinute(engine, state))?.people ?? [];
  const direction = pickDirection(engine);
  /** @type {Map<string, bigint>} */
  const out = new Map();
  for (const m of householdOf(engine, state, id).members.filter((x) => here.includes(x))) {
    for (const e of activityOf(engine, state, m)?.effects ?? []) {
      if (Object(e).op !== 'stow' || Object(e).direction !== direction) continue;
      const account = String(Object(e).account);
      out.set(account, (out.get(account) ?? 0n) + (qtyOf(Object(e).qty) ?? 0n));
    }
  }
  return out;
}

/**
 * 接下的这张单对本人还作数：站在挂单处时看眼前——它还摆在那儿（此处投影：对本人摆着、还作数）才算；不在场只按快照里记得的到期判（成没成交、撤没撤看不见，G-08；不翻账簿）。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {Job} job @param {number} at @returns {boolean}
 */
export function jobStands(engine, state, id, job, at) {
  if (job.place !== null && spotOf(engine, state, id) === job.place) return jobSeen(engine, state, id, job, at) !== null;
  return job.expiresAtMinute > at;
}

/** 走到 place 要几分钟：已在那儿 0，走不过去 null。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string} place @returns {number | null} */
function minutesTo(engine, state, id, place) {
  if (placeOf(engine, state, id) === place) return 0;
  try { return walkMinutes(engine, state, id, place); } catch (e) {
    if (e instanceof KernelError && (e.code === 'E-ACT-PRECONDITION' || e.code === 'E-ACT-CAPACITY')) return null;
    throw e;
  }
}

/** 这些账户里某物品的件数。 @param {ReadonlyArray<{item: string, balance: bigint}>} xs @param {string} item */
const countOf = (xs, item) => xs.filter((a) => a.item === item).reduce((n, a) => n + a.balance, 0n);

/** 账户串 → 物品与余额（非实物略去）。 @param {WorkEngine} engine @param {object} state @param {readonly string[]} accounts */
function lotsOf(engine, state, accounts) {
  return accounts.flatMap((account) => {
    const { holder, resource } = parseAccount(engine, account);
    const item = physicalItemOf(engine, resource);
    const balance = accountsOf(engine, state, holder).find((a) => a.account === account)?.balance ?? 0n;
    return item === null || balance < 1n ? [] : [{ account, item, balance }];
  });
}

/** 本人名下可支配的账户串。 @param {WorkEngine} engine @param {object} state @param {string} id */
const ownAccounts = (engine, state, id) => accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose)).map((a) => a.account);

/** 去哪儿做：眼前工具齐就在这儿；否则聚落 town 里本人知道的、固定配齐工具、走得到的地点中最近的。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string | undefined} town @param {ReturnType<typeof inputGroups>} tools @param {ReadonlyArray<{item: string, balance: bigint}>} pool @param {ReadonlyArray<{item: string, balance: bigint}>} carried */
function workplace(engine, state, id, town, tools, pool, carried) {
  const fits = (/** @type {ReadonlyArray<{item: string, balance: bigint}>} */ have, /** @type {readonly string[]} */ fixed) => tools.every((g) => g.some((t) => t.items.some((it) => hasTool(have, fixed, it, t.qty))));
  const here = placeOf(engine, state, id);
  if (here !== null && fits(pool, fixedToolsAt(engine, state, here))) return { place: here, minutes: 0 };
  if (town === undefined) return null;
  return knownIn(engine, state, id, town)
    .filter((p) => fits(carried, fixedToolsAt(engine, state, p)))
    .flatMap((place) => {
      const minutes = minutesTo(engine, state, id, place);
      return minutes === null ? [] : [{ place, minutes }];
    })
    .sort((a, b) => a.minutes - b.minutes || (a.place < b.place ? -1 : 1))[0] ?? null;
}

/**
 * 整单报价。按每趟上限和实际工时取整，良品期望在各趟扣洒落后相加，最后折成整件。
 * 只试一趟的批数，满趟次数按缺口除出，末趟做到刚够交货。
 * @param {WorkEngine} engine @param {string} recipe @param {number} s @param {string} goods @param {bigint} missing
 */
function production(engine, recipe, s, goods, missing) {
  const limit = advanceCeiling(engine, 'craft');
  const need = (missing > 0n ? missing : 1n) * fixedScale();
  const choices = [];
  for (let n = 1; ; n += 1) {
    const cost = craftCost(engine, recipe, s, n);
    if (cost.minutes > limit) break;
    const good = cost.outputs.find((x) => x.item === goods)?.expected ?? 0n;
    if (good < fixedScale()) return null;
    choices.push({ n, good, minutes: cost.minutes });
    if (good >= need) break;
  }
  const full = choices.at(-1);
  if (full === undefined) return null;
  const trips = (need - 1n) / full.good;
  const made = trips * full.good;
  const last = choices.find((x) => made + x.good >= need);
  if (last === undefined) return null;
  const minutes = Number(trips) * full.minutes + last.minutes;
  const batches = Number(trips) * full.n + last.n;
  if (!Number.isSafeInteger(minutes) || !Number.isSafeInteger(batches)) return null;
  return { batches, first: Math.min(full.n, batches), limit, minutes, kept: (made + last.good) / fixedScale() };
}

/** 按这张配方做这张单的下一步；做不成即 null。 @param {WorkEngine} engine @param {object} state @param {string} id @param {Job} o @param {string} recipe @param {ReadonlyArray<Course>} courses @param {number} at @returns {Step | null} */
function craftStep(engine, state, id, o, recipe, courses, at) {
  const goods = String(physicalItemOf(engine, o.want.resource));
  const s = skillOf(engine, state, id, recipe);
  if (s === null) return null;
  const pool = reachable(engine, state, id);
  const carried = pool.filter((a) => lotSpot(engine, state, a.account) === null);
  const groups = inputGroups(engine, recipe);
  const used = groups.filter((g) => g.every((x) => x.consumed));
  if (used.length === 0) return null;
  const run = production(engine, recipe, s, goods, o.want.qty - countOf(carried, goods));
  if (run === null || run.minutes >= o.expiresAtMinute - at) return null;
  const { batches, first, limit, minutes, kept } = run;
  /** @type {Array<{item: string, qty: number}>} */
  const need = [];
  for (const g of used) {
    const hit = g.flatMap((x) => x.items.map((item) => ({ item, qty: x.qty * batches }))).find((x) => countOf(pool, x.item) >= x.qty);
    if (hit === undefined) return null;
    need.push(hit);
  }
  /** 耗料、出货、交割合起来的增减。 @type {Map<string, bigint>} */
  const change = new Map([[o.want.resource, kept - o.want.qty]]);
  for (const { item, qty } of need) { const r = resourceOfItem(engine, item); change.set(r, (change.get(r) ?? 0n) - BigInt(qty)); }
  if (!maySell(engine, state, id, o, change, courses, at, minutes)) return null;
  const tools = groups.filter((g) => g.every((x) => !x.consumed));
  const spot = workplace(engine, state, id, governorOf(engine, state, String(o.place))?.org, tools, pool, carried);
  if (spot === null) return null;
  const away = spot.minutes > 0;
  // 返程：现在就在挂单处则照去程估；已经在做工处则从这儿现算。
  const back = placeOf(engine, state, id) === o.place ? spot.minutes : minutesTo(engine, state, id, String(o.place));
  if (back === null) return null;
  const { minutes: stow } = Object(ruleValue(engine.docData, 'social', 'stow'));
  // 每个待取的批次都要花时间。只取第一批，下一次决策再核实余额与别人正在拿的量。
  const pickups = [];
  if (away) {
    const reached = pickingInPlace(engine, state, id);
    for (const { item, qty } of need) {
      let missing = BigInt(qty) - countOf(carried, item);
      for (const a of pool) {
        if (missing <= 0n) break;
        if (a.item !== item || lotSpot(engine, state, a.account) === null) continue;
        const take = minQty(missing, a.balance - (reached.get(a.account) ?? 0n));
        if (take <= 0n) continue;
        pickups.push({ account: a.account, qty: countNumber(take) });
        missing -= take;
      }
      if (missing > 0n) return null;
    }
  }
  const step = (/** @type {Array<Record<string, unknown>>} */ effects) => ({ offer: o.id, job: jobFrom(o), effects, next: effects, minutes: spot.minutes + minutes + back + pickups.length * Number(stow), give: o.give, seq: o.seq });
  if (pickups.length > 0) return step([{ op: 'stow', actor: id, ...pickups[0], direction: pickDirection(engine) }, { op: 'time', minutes: Number(stow) }]);
  if (away) return step([{ op: 'walk', actor: id, place: spot.place }]);
  // 整单报价沿用通用提案的描述。只有 next 送去开工，下一趟按实际成品和当时的身体重新算。
  const order = { op: 'craft', actor: id, recipe, batches, maxMinutes: advanceCeiling(engine) };
  return { ...step([order]), next: [{ ...order, batches: first, maxMinutes: limit }] };
}

/** 这张单的下一步：手里已经交得出（随身一户够整张单的数，恰好够也算）就走回挂单处；否则按配方表找一张能做出所求之物的配方。做不下去即 null。 @param {WorkEngine} engine @param {object} state @param {string} id @param {Job} o @param {ReadonlyArray<Course>} courses @param {number} at @param {boolean} taken 已经接下的单（手里有现货时才走回去；没接的现货单归应单管） @returns {Step | null} */
function stepFor(engine, state, id, o, courses, at, taken) {
  const goods = physicalItemOf(engine, o.want.resource);
  if (goods === null || o.place === null) return null;
  const carried = lotsOf(engine, state, ownAccounts(engine, state, id).filter((a) => lotSpot(engine, state, a) === null));
  if (carried.some((a) => a.item === goods && a.balance >= o.want.qty)) {
    // 已在挂单处还没交割掉（买主不在等），不再守着。
    const minutes = taken && maySell(engine, state, id, o, new Map([[o.want.resource, -o.want.qty]]), courses, at) ? minutesTo(engine, state, id, o.place) : null;
    const effects = [{ op: 'walk', actor: id, place: o.place }];
    return minutes === null || minutes === 0 ? null : { offer: o.id, job: jobFrom(o), effects, next: effects, minutes, give: o.give, seq: o.seq };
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
 * 此刻做工的一步（见文件头）：有接下的单就推它的下一步——人在挂单处照眼前还摆着的那张推（快照随之更新，如对方续了期），不在场照快照推，不翻账簿；没有就在同地求购单里挑。没有可做的即 null。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {Job | null} job @param {ReadonlyArray<Course>} courses @param {number} at @returns {Step | null}
 */
export function workStep(engine, state, id, job, courses, at) {
  const inTime = (/** @type {Job} */ o, /** @type {Step | null} */ s) => (s !== null && o.expiresAtMinute - at > s.minutes ? s : null);
  if (job !== null) {
    const o = jobSeen(engine, state, id, job, at) ?? job;
    return inTime(o, stepFor(engine, state, id, o, courses, at, true));
  }
  // 眼前作数的单（social/observer.mjs#offersStanding，与应单、看有人要什么同一处判）：对本人摆着、别人摆给大家看的、挂单人在场的。
  const able = offersStanding(engine, state, id, at)
    .flatMap((o) => inTime(o, stepFor(engine, state, id, o, courses, at, false)) ?? [])
    .map((step) => ({ step, give: step.give, per: BigInt(step.minutes), seq: step.seq }));
  return able.sort(byWorth(engine, state, id, at, able))[0]?.step ?? null;
}

/**
 * 备料范围取常住聚落。无常住处就用落脚的聚落，仍只找本人认识的地方（knownIn）。
 * 总纲 §1.3.3，李白 #152 R3 裁定。gen/residents.mjs 目前仅给有住处的居民建心智，缺住处的分支用于防止读取空维度。
 * 待流浪或外来居民接入自主决策时，将防御用例换成生产入口的全链路验证。
 * @param {WorkEngine} engine @param {object} state @param {string} id @returns {string | undefined}
 */
function homeTown(engine, state, id) {
  const base = homePlaceOf(engine, state, id) ?? placeOf(engine, state, id);
  return base === null ? undefined : governorOf(engine, state, base)?.org;
}

/** 本人知道的本聚落地点（知情库里还记得的，见 social/observer.mjs#knownPlaces；开局先验含本聚落公共地标）。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string} town @returns {string[]} */
function knownIn(engine, state, id, town) {
  const mine = new Set(placesOf(engine, state, town));
  return knownPlaces(engine, state, id, clockMinute(engine, state)).filter((p) => mine.has(p));
}

/**
 * 备料范围内本人知道、认为取得到这种物品的原料堆（走得到的，按路上分钟、地点代号排）。记得已取空（没熟、收光）且还没忘的不算（见文件头）。
 * 堆是本人此刻的此处取用点之一（social/observer.mjs#hereDrawn，唯一判法：脚下所属的存量单元）即已经够得着，路上 0 分钟，不必先挪到那片地的某一格再取（与玩家的取用卡同一处判；李白 12-12 裁定）。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {string} town @param {string} item */
function sourcesOf(engine, state, id, town, item) {
  const product = resourceOfItem(engine, item);
  const at = clockMinute(engine, state);
  const here = hereDrawn(engine, state, id);
  return knownIn(engine, state, id, town).flatMap((place) => {
    const d = believedDraws(engine, state, id, place, at).find((x) => x.product === product && !x.matter.needsContainer);
    const minutes = d === undefined ? null : here.includes(place) ? 0 : minutesTo(engine, state, id, place);
    return d === undefined || minutes === null ? [] : [{ place, d, minutes }];
  }).sort((a, b) => a.minutes - b.minutes || (a.place < b.place ? -1 : 1));
}

/**
 * 本人做得出这种货的配方：值得试（期望良品为正，见文件头）、消耗的每组原料在本聚落有堆可取、要的器具本聚落有地方配齐或手边就有。没有即 null。只读。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {string} resource @returns {string | null}
 */
function recipeFor(engine, state, id, resource) {
  const goods = physicalItemOf(engine, resource);
  const town = homeTown(engine, state, id);
  if (goods === null || town === undefined) return null;
  // 先按配方数据筛出产这种货的（便宜），再核本人值不值得试（贵，每张都要读技能与身体）。
  return allRecipes(engine).filter((recipe) => outputRows(engine, recipe).some((x) => x.item === goods)).filter((recipe) => mayTry(engine, state, id, recipe, goods)).find((recipe) => {
    const groups = inputGroups(engine, recipe);
    const used = groups.filter((g) => g.every((x) => x.consumed));
    // 先按登记数据筛（原料得是能从堆上取的货），再去本聚落找堆：大多数配方一步就排除了，不必逐地点找。
    const heaped = (/** @type {string} */ item) => isHeapProduct(engine, resourceOfItem(engine, item)) && sourcesOf(engine, state, id, town, item).length > 0;
    if (used.length === 0 || !used.every((g) => g.some((x) => x.items.some(heaped)))) return false;
    const pool = reachable(engine, state, id);
    return workplace(engine, state, id, town, groups.filter((g) => g.every((x) => !x.consumed)), pool, pool.filter((a) => lotSpot(engine, state, a.account) === null)) !== null;
  }) ?? null;
}

/** 全部配方代号（代号序）。 @param {WorkEngine} engine @returns {string[]} */
const allRecipes = (engine) => Object.keys(Object(Object(engine.registry.tables.get('recipe')).rows)).sort();

/** 活单要交的货和可用配方的工具、原料。只看本人记着的单。 @param {WorkEngine} engine @param {Job | null} job @param {string} resource */
export function jobUses(engine, job, resource) {
  if (job === null) return false;
  const want = physicalItemOf(engine, job.want.resource);
  const item = physicalItemOf(engine, resource);
  return resource === job.want.resource || (item !== null && allRecipes(engine).some((recipe) =>
    outputRows(engine, recipe).some((o) => o.item === want) && inputGroups(engine, recipe).some((g) => g.some((o) => o.items.includes(item)))));
}

/** 本人此刻在这张配方所要技能上的读数；读不出即 null。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string} recipe @returns {number | null} */
function skillOf(engine, state, id, recipe) {
  const read = skillValue(engine, state, id, String(dim(engine, null, 'recipe', recipe, 'skill').value));
  return read.known ? Number(read.value) : null;
}

/** 读数 s 的人做一批、这种产物的期望良品整件数（craft.mjs#craftCost 的定点 expected 向下取整，同一处算）；配方不出这种货为 0。 @param {WorkEngine} engine @param {string} recipe @param {number} s @param {string} item @returns {bigint} */
const goodPerBatch = (engine, recipe, s, item) => (craftCost(engine, recipe, s, 1).outputs.find((x) => x.item === item)?.expected ?? 0n) / fixedScale();

/** 本人值不值得试这张配方（见文件头）：读得出技能，且做一批某样产物的期望良品为正。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string} recipe @param {string} [item] 只看这种产物；缺省看任一产物 @returns {boolean} */
function mayTry(engine, state, id, recipe, item) {
  const s = skillOf(engine, state, id, recipe);
  return s !== null && craftCost(engine, recipe, s, 1).minutes <= advanceCeiling(engine, 'craft') && outputRows(engine, recipe).some((x) => (item === undefined || x.item === item) && goodPerBatch(engine, recipe, s, x.item) > 0n);
}

/** 本人值得试的配方（代号序）。 @param {WorkEngine} engine @param {object} state @param {string} id @returns {string[]} */
const skilled = (engine, state, id) => allRecipes(engine).filter((recipe) => mayTry(engine, state, id, recipe));

/**
 * 本人是不是真有手艺可接活的人：有值得试的配方，而且那张配方此刻做得成（原料本聚落有堆可取、器具配得齐，recipeFor）。只会从堆上直取的不算手艺人（另见 canGather）。
 * 集日没事时值不值得专程去市集看看，由 act/mind.mjs#craftVisit 分层判，手艺人是其中一种。
 * @param {WorkEngine} engine @param {object} state @param {string} id @returns {boolean}
 */
export const hasCraft = (engine, state, id) => skilled(engine, state, id).some((recipe) => outputRows(engine, recipe).some((x) => recipeFor(engine, state, id, resourceOfItem(engine, x.item)) !== null));

/**
 * 这种货本人供不供得上：有做得成的配方，或本聚落堆上直接取得到（零技能直取）。看到求购记不记（ordersSeen）与听说有人求购值不值得去（act/mind.mjs#craftVisit）同用这一处。
 * 不看本人有没有钱：接不接活从不按贫富拦人。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {string} resource @returns {boolean}
 */
export const canSupply = (engine, state, id, resource) => recipeFor(engine, state, id, resource) !== null || gatherable(engine, state, id, resource);

/** 本聚落堆上直接取得到的这种货（零技能直取，见文件头）：登记的取用产物、散装固体、本聚落有这样的堆。只读，不读还剩多少。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string} resource @returns {boolean} */
function gatherable(engine, state, id, resource) {
  const goods = physicalItemOf(engine, resource);
  const town = homeTown(engine, state, id);
  return goods !== null && town !== undefined && isHeapProduct(engine, resource) && sourcesOf(engine, state, id, town, goods).length > 0;
}

/**
 * 备料范围内有本人知道的、可直取的堆（有力气就能干的零活）。只说「干得了」，不看本人手上有没有钱：见到求购接不接（ordersSeen、workStep）从不按贫富拦人
 * （收口五，李白 12-13）。没有求购时值不值得专程去集上碰运气是另一回事，由 act/mind.mjs#craftVisit 分层判（李白 12-14 R4）。
 * @param {WorkEngine} engine @param {object} state @param {string} id @returns {boolean}
 */
export function canGather(engine, state, id) {
  const town = homeTown(engine, state, id);
  return town !== undefined && knownIn(engine, state, id, town).some((place) => drawnAt(engine, state, place).some((d) => !d.matter.needsContainer));
}

/**
 * 零技能直取的下一步：去本聚落最近的堆（走不到、没有堆即 null），到了就取到够交货（shortOf：够数、交出后还剩、自家仍不缺）。堆空了取不出即 null。只读。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {string} resource @param {bigint} qty @returns {Array<Record<string, unknown>> | null}
 */
function gatherStep(engine, state, id, resource, qty, courses) {
  const goods = physicalItemOf(engine, resource);
  const town = homeTown(engine, state, id);
  if (goods === null || town === undefined || !isHeapProduct(engine, resource)) return null;
  const from = sourcesOf(engine, state, id, town, goods)[0];
  if (from === undefined) return null;
  if (from.minutes > 0) return [{ op: 'walk', actor: id, place: from.place }];
  // 堆就在眼前（此处取用点）：看此处投影里它还剩几件（social/observer.mjs#perceive 的 sources），空了（没熟或已取空）不再算还差几件。
  const left = perceive(engine, state, id, clockMinute(engine, state))?.sources.find((x) => x.place === from.place && x.stock === from.d.stock)?.qty ?? 0n;
  if (left < 1n) return null;
  const want = shortOf(engine, state, id, resource, qty, courses);
  const take = want < 1n ? null : gatherHere(engine, state, id, from.place, from.d, countNumber(want));
  return take === null ? null : [take.effect];
}

function carriedForSale(engine, state, id, resource) {
  return accountsOf(engine, state, id).filter((a) => a.resource === resource && a.balance > 0n && isSpendable(engine, a.purpose)
    && lotSpot(engine, state, a.account) === null && saleStock(engine, state, a.account)).reduce((n, a) => n + a.balance, 0n);
}

/** 要交 qty 件这种货还差几件：随身的散货够数、自家仍不缺（交出后不少于记着的原有件数）两条各差多少里大的一个；不大于 0 即够。恰好够数就是够，不另多备一件。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string} resource @param {bigint} qty @returns {bigint} */
function shortOf(engine, state, id, resource, qty, courses) {
  const bulk = carriedForSale(engine, state, id, resource);
  const own = qty + keptForUse(engine, state, id, resource, String(physicalItemOf(engine, resource)), courses) - ownedCount(engine, state, id, resource);
  return qty - bulk > own ? qty - bulk : own;
}

/**
 * 看过市集之后本人记着的未满足求购（见文件头）。不在市集上原样返回。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {string} market @param {number} at @param {ReadonlyArray<Course>} courses @param {Readonly<Record<string, string>>} before @returns {Record<string, string>}
 */
export function ordersSeen(engine, state, id, market, at, courses, before) {
  /** @type {Record<string, string>} */
  const next = { ...before };
  const seen = demandAt(engine, state, id, market, at);
  if (seen === null) return next;
  if (marketDay(engine, at).open) {
    for (const resource of Object.keys(before)) if (!seen.has(resource) && goodsSpare(engine, state, id, resource, courses) > 0n) delete next[resource];
  }
  for (const [resource, qty] of seen) if (canSupply(engine, state, id, resource) || goodsSpare(engine, state, id, resource, courses) > 0n) next[resource] = String(qty);
  return next;
}

/**
 * 只为本人愿意接、能按时交的第一张单估耗材。已有的替代品也留用，lacksOf 按库存扣减后才求购。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {Readonly<Record<string,string>>} orders @param {ReadonlyArray<Course>} courses
 */
export function materialNeeds(engine, state, id, orders, courses) {
  /** @type {Map<string,bigint>} */
  const required = new Map();
  for (const resource of Object.keys(orders).sort()) {
    const keep = keptForUse(engine, state, id, resource, String(physicalItemOf(engine, resource)), courses);
    if (ownedCount(engine, state, id, resource) >= keep + readQty(orders[resource], resource)) continue;
    const recipe = recipeFor(engine, state, id, resource);
    if (recipe === null) continue;
    // 旧行情只支持自己备货。求料前先核眼前这张单能不能做完、送回。
    const at = clockMinute(engine, state);
    const s = skillOf(engine, state, id, recipe);
    if (s === null) continue;
    const groups = inputGroups(engine, recipe);
    const pool = reachable(engine, state, id);
    const carried = pool.filter((a) => lotSpot(engine, state, a.account) === null);
    const spot = workplace(engine, state, id, governorOf(engine, state, String(placeOf(engine, state, id)))?.org,
      groups.filter((g) => g.every((x) => !x.consumed)), pool, carried);
    const goods = String(physicalItemOf(engine, resource));
    if (spot === null) continue;
    const have = countOf(carried, goods);
    let batches = 0;
    for (const o of offersStanding(engine, state, id, at)) {
      if (o.want.resource !== resource || o.want.qty <= have) continue;
      const run = production(engine, recipe, s, goods, o.want.qty - have);
      if (run === null || run.minutes + spot.minutes * 2 >= o.expiresAtMinute - at) continue;
      if (!maySell(engine, state, id, o, new Map([[resource, run.kept - o.want.qty]]), courses, at, run.minutes)) continue;
      batches = run.batches;
      break;
    }
    if (batches === 0) continue;
    for (const group of groups.filter((g) => g.every((x) => x.consumed))) {
      const options = group.flatMap((o) => o.items.map((item) => ({ item, qty: BigInt(o.qty) * BigInt(batches) })));
      const first = options.find((o) => ownedCount(engine, state, id, resourceOfItem(engine, o.item)) >= o.qty)
        ?? options.find((o) => isHeapProduct(engine, resourceOfItem(engine, o.item)));
      if (first) required.set(first.item, (required.get(first.item) ?? 0n) + first.qty);
    }
    break;
  }
  return required;
}

/**
 * 为记着的求购备货的下一步（见文件头）；够了、做不了或背不动为 null。
 * @param {WorkEngine} engine @param {object} state @param {string} id @param {Readonly<Record<string, string>>} orders @param {ReadonlyArray<Course>} [courses] @returns {Array<Record<string, unknown>> | null}
 */
export function supplyStep(engine, state, id, orders, courses = needCourses(engine, state, id, clockMinute(engine, state))) {
  for (const resource of Object.keys(orders).sort()) {
    const short = shortOf(engine, state, id, resource, readQty(orders[resource], `minds.orders.${resource}`), courses);
    if (short <= 0n) continue;
    const spare = goodsSpare(engine, state, id, resource, courses);
    if (spare > 0n && stallsOf(engine, state, id, clockMinute(engine, state)).some((s) => Object.hasOwn(s, resource) && readQty(s[resource], resource) >= spare)) continue;
    const goods = String(physicalItemOf(engine, resource));
    const mass = Number(dim(engine, null, 'item', goods, 'massKg').value);
    if (unslowedPieces(engine, state, id, mass, 1) < 1) continue;
    // 取回卸下的非食用余货。家用口粮由 sellTrip 按全户储备另算，不抵采集量。
    // 余量含已在手的待售件。只取还差的份额，不能靠取放反复占用同一份余量。
    const left = spare > 0n ? spare - carriedForSale(engine, state, id, resource) : 0n;
    const lying = left > 0n ? reachable(engine, state, id).filter((a) => a.item === goods && lotSpot(engine, state, a.account) !== null && saleStock(engine, state, a.account)) : [];
    if (lying.length > 0) {
      const picking = pickingInPlace(engine, state, id);
      for (const a of lying) {
        const rem = a.balance - (picking.get(a.account) ?? 0n);
        if (rem <= 0n) continue;
        const qty = unslowedPieces(engine, state, id, mass, countNumber(minQty(left, minQty(rem, short))));
        if (qty > 0) return [{ op: 'stow', actor: id, account: a.account, qty, direction: pickDirection(engine) },
          { op: 'time', minutes: Number(Object(ruleValue(engine.docData, 'social', 'stow')).minutes) }];
      }
    }
    const recipe = recipeFor(engine, state, id, resource);
    const effects = recipe === null ? gatherStep(engine, state, id, resource, readQty(orders[resource], `minds.orders.${resource}`), courses) : batchStep(engine, state, id, recipe);
    if (effects !== null) return effects;
  }
  return null;
}

/** 做一批的下一步：缺的原料先拿起自家放着的，没有就去原料堆取；齐了到配齐器具的地点做。做不了为 null。 @param {WorkEngine} engine @param {object} state @param {string} id @param {string} recipe @returns {Array<Record<string, unknown>> | null} */
function batchStep(engine, state, id, recipe) {
  const town = homeTown(engine, state, id);
  if (town === undefined) return null;
  const pool = reachable(engine, state, id);
  const carried = pool.filter((a) => lotSpot(engine, state, a.account) === null);
  const groups = inputGroups(engine, recipe);
  for (const g of groups.filter((x) => x.every((o) => o.consumed))) {
    if (g.some((x) => x.items.some((item) => countOf(carried, item) >= x.qty))) continue;
    for (const { items, qty } of g) {
      for (const item of items) {
        const short = BigInt(qty) - countOf(carried, item);
        const lying = pool.filter((a) => a.item === item && lotSpot(engine, state, a.account) !== null);
        const reached = lying.length === 0 ? new Map() : pickingInPlace(engine, state, id);
        const stored = lying.map((a) => ({ account: a.account, rem: a.balance - (reached.get(a.account) ?? 0n) })).find((a) => a.rem > 0n);
        if (stored !== undefined) {
          const { minutes } = Object(ruleValue(engine.docData, 'social', 'stow'));
          return [{ op: 'stow', actor: id, account: stored.account, qty: countNumber(minQty(stored.rem, short)), direction: pickDirection(engine) }, { op: 'time', minutes: Number(minutes) }];
        }
        const from = sourcesOf(engine, state, id, town, item)[0];
        if (from === undefined) continue;
        if (from.minutes > 0) return [{ op: 'walk', actor: id, place: from.place }];
        const take = gatherHere(engine, state, id, from.place, from.d, countNumber(short));
        if (take !== null) return [take.effect];
      }
    }
    return null;
  }
  const spot = workplace(engine, state, id, town, groups.filter((g) => g.every((x) => !x.consumed)), pool, carried);
  if (spot === null) return null;
  if (spot.minutes > 0) return [{ op: 'walk', actor: id, place: spot.place }];
  return [{ op: 'craft', actor: id, recipe, batches: 1, maxMinutes: advanceCeiling(engine, 'craft') }];
}
