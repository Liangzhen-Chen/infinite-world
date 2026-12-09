// 居民凭自身客观余缺挂单、应单、撤单（ALIVE-1 经济内在驱动 v1；统一底层设计总纲 5.3 第 5 条、6.3；李白 12-02 批方案全甲与三条守卫）。
// 只在本人拿主意那一刻（act/mind.mjs#decide）看同一地点（whereOf 的所在地点）上的 open 要约，经 offers.mjs 的 postOffer / acceptOffer / cancelOffer 在本人事务里做，
// 与玩家的 offer.* 原语同一本账簿、同一交割入口（bilateralTrade），不认谁是化身。不设任何价格、加成、配额或天数常数：
// ① 求购：某条感觉到的需要手边与记得的地方都补不了，就挂一张求购单：要 q 件 = 刚好填平此刻亏空的件数（严重度 ÷ 每件能减的严重度，向上取整），
//    钱从本人一个可支配的交换媒介账户出（见 isMedium；自己名下余额最多的那一户），出多少见 bidTotal：参照亲历与眼前的价，随这条需要此刻的严重度 s（致死线为 1）递进。
//    v1 只拿交换媒介出价，不拿锅、罐、衣物等有物理用途的器物以物易物（李白 12-02：免得把生存器具换掉）。
//    到期 = 本人下一次拿主意的后一分钟（手上的事做完或下一次醒来；拿主意那一刻单子还开着，好续期；走路到了就换了位置，那时撤掉）。
//    再拿主意时 (地点, 付款账户, q, 出价) 没变就原号续期、不重挂（李白守卫 1；卖单同），变了先撤再挂；需要缓过来就撤。每人每种所需物至多一张。
// ② 应求购单（卖）：本人此刻感觉不到这种货能补的任何一条需要（严重度严格低于本人的感知点 urge.mjs#perceivedAt8；李白 12-02 批），且扣掉同户已挂出的卖单量后自家仍够吃到本人的安全边际（surplus.mjs；不读买方任何私事）；
//    对方给的须值得收（worthTaking：交换媒介够最低保留价，别的东西须是本户真缺的），多张单子按折成同一种媒介后的每件报酬从高到低（byWorth），平手按要约序号。
// ④ 挂卖单：只在市集上、只照本人亲自成交过的价（reconcileAsks）；没有成交史不自己造价。
// ③ 应卖单（买）：①的镜像：需要补不了时，同地有卖单给出能补它的货、要的是交换媒介且本人付得起、且每件要价不高于本人此刻的每件出价，就按每件要价从低到高应单。
// 交出去的只能是随身的批次：放在某处的货（lotSpot 有值，如住处地上的家户存粮）账本一律不许隔空转手，先拿起来才卖得了（ledger.mjs#transfer）。
// 严重度与每件能减多少全按 status/need.mjs#needCourses 与 ingest.mjs#pieceRelief 现算。
// ⑤ 缺件求购（李白 12-03 城乡回流①）：亲历用坏的器物（wants.<本人>.<物品> = 坏之前自家几件，rules/item/wear.mjs）缺几件现算；缺件者只在市集上挂求购单、应卖单，
//    紧迫度 s = 缺的件数 ÷ 原有件数，预算分摊基数 n = max(缺的件数, ⌈本人安全边际天数⌉)，出价仍是 bidTotal。
// ⑥ 非食用实物也能卖：不是交换媒介、卖后自家仍不缺（不少于记着的原有件数）的散货批次；用过的逐件器具（实例批次）不卖。
import { KernelError } from '../../kernel/errors.mjs';
import { readPath, kindOfEntity, matchPaths } from '../../kernel/storage.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { runTransaction } from '../../kernel/transaction.mjs';
import { fixedDivide8, fixedMultiply8, fixedUnits8 } from '../../kernel/det-math.mjs';
import { ruleValue, worldMemo } from '../load/registry.mjs';
import { terminated } from '../body/action-capacity.mjs';
import { pieceRelief } from '../status/ingest.mjs';
import { perceivedAt8 } from '../status/urge.mjs';
import { resourceOfItem } from '../social/outfit.mjs';
import { believedDraws, knownPlaces, spotOf } from '../social/observer.mjs';
import { HOLDING_INPUTS } from '../social/holdings.mjs';
import { drawInputs } from '../place/resource-field.mjs';
import { ASPECT, recallAll, textsOf } from '../social/knowing.mjs';
import { accountsOf, carriedBulk, isMedium, isPiece, isSpendable, lotSpot, openAccount, parseAccount, physicalItemOf, minQty, countNumber, readQty } from './ledger.mjs';
import { tradeRecords, tradeWindow, whereOf } from './trade.mjs';
import { inputGroups, outputRows } from '../item/craft.mjs';
import { minuteMemo, minutesPerDay } from '../time_env/calendar.mjs';
import { bufferDays8, householdDaily, householdView, kinCourses, ownedCount, pantryOf } from './surplus.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { postOffer, cancelOffer, renewOffer, acceptOffer, openBook, deliverable, liveOffers } from './offers.mjs';

/** @typedef {import('../act/mind.mjs').MindEngine & import('./offers.mjs').OfferEngine} TradeMindEngine */
/** @typedef {import('../status/need.mjs').NeedCourse} Course */
/** @typedef {import('./offers.mjs').Offer} Offer */
/** 缺着的一种器物：缺 q 件，s = q ÷ 原有件数，预算分摊基数 n。 @typedef {{resource: string, q: bigint, s: bigint, n: bigint}} Lack */
/** 一张想挂的求购单（n = 撑过本人安全边际要几件，purse = 这次能动用的钱）。 @typedef {{resource: string, q: bigint, s: bigint, n: bigint, purse: bigint, pay: {account: string, balance: bigint}}} Bid */

const OPEN = 'open';
// 读不出对方身体（不是有身体需要的主体）、写者拒绝时，不当作零、不应单。
const UNREADABLE = Object.freeze(['E-DIM-UNKNOWN-READ', 'E-DIM-REF-MISSING', 'E-DIM-STRUCT-FIELD']);

/** 世界或身体读不出的即 null，别的错照抛。 @template T @param {() => T} f @returns {T | null} */
function readable(f) {
  try { return f(); } catch (e) {
    if (e instanceof KernelError && UNREADABLE.includes(e.code)) return null;
    throw e;
  }
}

/** ⌈a ÷ b⌉（b > 0）。 @param {bigint} a @param {bigint} b */
const ceilDiv = (a, b) => (a + b - 1n) / b;

/** 账簿里的全部要约（没写过即空）。 @param {TradeMindEngine} engine @param {object} state @returns {readonly Offer[]} */
const bookOffers = (engine, state) => openBook(engine, state);

/** 此刻还能应的 open 要约（在 place、未到期），按序号。 @param {TradeMindEngine} engine @param {object} state @param {string | null} place @param {number} at @returns {readonly Offer[]} */
function openAt(engine, state, place, at) {
  return place === null ? [] : liveOffers(engine, state, at).filter((o) => o.place === place);
}

/** 这种货对这个人能补的各条需要（每件能减的严重度 > 0）与每件的量。 @param {TradeMindEngine} engine @param {object} state @param {string} who @param {string} resource @param {ReadonlyArray<Course>} courses */
function reliefOf(engine, state, who, resource, courses) {
  const item = physicalItemOf(engine, resource);
  if (item === null) return [];
  return courses.flatMap((c) => {
    const piece = pieceRelief(engine, state, who, item, c);
    return piece > 0n ? [{ c, piece }] : [];
  });
}

/** 交换媒介判定在 ledger.mjs#isMedium（知情观察与家户自述也用，放在账本一处）。 */
export { isMedium };

/**
 * 本人知道的自家挂着、还没成交的卖单里要交出几件 resource（卖单 = 交出的不是交换媒介）：withSelf 为真连本人自己的（现读）；家人的只凭本人知道的（surplus.mjs#householdView）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource @param {number} at @param {boolean} withSelf @returns {bigint}
 */
function committed(engine, state, id, resource, at, withSelf) {
  if (isMedium(engine, resource)) return 0n;
  const own = withSelf ? liveOffers(engine, state, at).filter((o) => o.maker === id && o.give.resource === resource).reduce((n, o) => n + o.give.qty, 0n) : 0n;
  return householdView(engine, state, id, at).kin.reduce((n, k) => n + readQty(k.report?.give[resource] ?? '0', `${k.id}.give`), own);
}

/**
 * 本人在成交观测窗口（trade.mjs#tradeWindow）里拿 coin 卖出 resource 的合计：总件数、总钱数与最近一次卖出的时刻；没卖过即 null。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {string} coin @returns {{qty: bigint, price: bigint, last: number} | null}
 */
function ownSales(engine, state, id, at, resource, coin) {
  const from = at - tradeWindow(engine);
  /** @type {{qty: bigint, price: bigint, last: number} | null} */
  let sum = null;
  for (const r of tradeRecords(engine, state)) {
    if (r.atMinute <= from) continue;
    const goods = r.legs.find((l) => l.resource === resource && l.giver === id);
    const money = r.legs.find((l) => l.resource === coin && l.giver !== id);
    if (goods === undefined || money === undefined) continue;
    sum = { qty: (sum?.qty ?? 0n) + goods.qty, price: (sum?.price ?? 0n) + money.qty, last: Math.max(sum?.last ?? r.atMinute, r.atMinute) };
  }
  return sum;
}

/** 做 qty 件 resource 要耗掉的原料里有参照价的合计（几张配方取最省的；不是做出来的或原料都没有参照价为 0）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {bigint} qty @param {string} coin @returns {bigint} */
function materialCost(engine, state, id, at, resource, qty, coin) {
  const item = physicalItemOf(engine, resource);
  const recipes = Object.keys(Object(Object(engine.registry.tables.get('recipe')).rows)).sort();
  const costs = recipes.flatMap((recipe) => {
    const out = outputRows(engine, recipe).find((x) => x.item === item);
    if (out === undefined) return [];
    const batch = inputGroups(engine, recipe).reduce((sum, group) => {
      const priced = group.filter((x) => x.consumed).flatMap((x) => x.items.flatMap((input) => {
        const total = referenceTotal(engine, state, id, at, resourceOfItem(engine, input), coin, BigInt(x.qty));
        return total === null ? [] : [total];
      }));
      return priced.length === 0 ? sum : sum + priced.reduce(minQty);
    }, 0n);
    return [ceilDiv(batch * qty, BigInt(out.qty))];
  });
  return costs.length === 0 ? 0n : costs.reduce(minQty);
}

/**
 * 本人卖 qty 件 resource 至少要收几枚 coin（李白 #122 裁定）：本人窗口内的成交量加权均价（总钱数 ÷ 总件数），距最近一次卖出每过满一天按 1 / (1 + 天数) 折让
 * （有新成交即归零；只看真实成交，不看拒过几次），再与眼前别人同货卖单里的最低价两者取低；家里有人记着这样货扑空过（minds.<本人>.stall）即不再守这个价。
 * 有耗材的不低于有参照价的耗材合计（不随天数折让）；至少 1。不设任何价格常数。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {bigint} qty @param {string} coin @returns {bigint}
 */
function reserveTotal(engine, state, id, at, resource, qty, coin) {
  const stalled = stallsOf(engine, state, id, at).some((s) => Object.hasOwn(s, resource));
  const asks = openAt(engine, state, whereOf(engine, state, id)?.[0] ?? null, at)
    .filter((o) => o.maker !== id && o.give.resource === resource && o.want.resource === coin).map((o) => ({ qty: o.give.qty, price: o.want.qty }));
  const own = ownSales(engine, state, id, at, resource, coin);
  const age = own === null ? 0 : Math.floor((at - own.last) / minutesPerDay(engine));
  const seen = stalled ? [] : [...asks, ...(own === null ? [] : [{ qty: own.qty * BigInt(1 + age), price: own.price }])];
  const history = seen.length === 0 ? 0n : seen.map((r) => ceilDiv(r.price * qty, r.qty)).reduce(minQty);
  const floor = [history, materialCost(engine, state, id, at, resource, qty, coin)].reduce((a, b) => (a > b ? a : b));
  return floor > 1n ? floor : 1n;
}

/**
 * 对方给的东西值不值得收（见文件头 ②）：交换媒介要够本人的最低保留价；别的东西须是本人缺着的器物，或本户存量够不到安全边际、
 * 本人又不能在记得的取用点白取的吃用之物，且换进的够吃天数不少于换出的天数与做工要花的天数。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Offer} o @param {ReadonlyMap<string, bigint>} change @param {number} at @param {number} minutes @returns {boolean}
 */
function worthTaking(engine, state, id, o, change, at, minutes) {
  const pay = o.give.resource;
  if (isMedium(engine, pay)) return o.give.qty >= reserveTotal(engine, state, id, at, o.want.resource, o.want.qty, pay);
  const item = physicalItemOf(engine, pay);
  if (item === null) return false;
  if (lacksOf(engine, state, id).some((l) => l.resource === pay)) return true;
  const pantry = pantryOf(engine, state, id, at);
  if (!pantry.short(pay) || freeFor(engine, state, id, at).has(item)) return false;
  const work = fixedDivide8(BigInt(fixedUnits8(minutes)), BigInt(fixedUnits8(minutesPerDay(engine))));
  const spent = [...change].reduce((most, [resource, n]) => {
    const d = n < 0n ? pantry.lasts(resource, -n) : 0n;
    return d > most ? d : most;
  }, work);
  return pantry.lasts(pay, o.give.qty) >= spent;
}

/**
 * 几张求购单按报酬高低排（卖方、接单工匠同一处）：报酬先按本人的参照价折成同一种交换媒介，再比每单位 per（件数或分钟）；
 * 折不出的排在后面，只在同一种支付物之间比数量；平手按要约序号。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<{give: {resource: string, qty: bigint}, per: bigint, seq: number}>} xs
 * @returns {(a: {give: {resource: string, qty: bigint}, per: bigint, seq: number}, b: {give: {resource: string, qty: bigint}, per: bigint, seq: number}) => number}
 */
export function byWorth(engine, state, id, at, xs) {
  const coin = xs.map((x) => x.give.resource).filter((r) => isMedium(engine, r)).sort()[0];
  /** @param {{resource: string, qty: bigint}} give @returns {[bigint, bigint] | null} */
  const worth = (give) => {
    if (coin === undefined) return null;
    if (give.resource === coin) return [give.qty, 1n];
    const ref = referencePrice(engine, state, id, at, give.resource, coin);
    return ref === null ? null : [ref.price * give.qty, ref.qty];
  };
  const desc = (/** @type {bigint} */ x, /** @type {bigint} */ y) => (x > y ? -1 : x < y ? 1 : 0);
  return (a, b) => {
    const [x, y] = [worth(a.give), worth(b.give)];
    if (x !== null && y !== null) return desc(x[0] * y[1] * b.per, y[0] * x[1] * a.per) || a.seq - b.seq;
    if (x !== null || y !== null) return x !== null ? -1 : 1;
    if (a.give.resource !== b.give.resource) return a.give.resource < b.give.resource ? -1 : 1;
    return desc(a.give.qty * b.per, b.give.qty * a.per) || a.seq - b.seq;
  };
}

/**
 * 应求购单的守卫（见文件头 ②）：对方给的值得收、自己没感觉到这种货能补的需要、买方还在、扣掉同户已挂出的卖单量并照 change 变动后自家仍够边际。
 * 应单与居民接单做工（rules/act/work-mind.mjs，minutes = 做工要花的分钟）同一处判。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Offer} o @param {ReadonlyMap<string, bigint>} change @param {ReadonlyArray<Course>} courses @param {number} at @param {number} [minutes] @returns {boolean}
 */
export function maySell(engine, state, id, o, change, courses, at, minutes = 0) {
  const mine = reliefOf(engine, state, id, o.want.resource, courses);
  if (terminated(engine, state, o.maker).ok || !worthTaking(engine, state, id, o, change, at, minutes)) return false;
  const net = new Map([...change].map(([resource, n]) => [resource, n < 0n ? n - committed(engine, state, id, resource, at, true) : n]));
  if (mine.length > 0) {
    if (mine.some(({ c }) => c.s >= (perceivedAt8(engine, state, id, c.row) ?? 0n) && c.s > 0n)) return false;
  } else {
    // 非食用实物（见文件头 ⑥）：卖后自家仍不缺。
    const item = physicalItemOf(engine, o.want.resource);
    if (item === null || isMedium(engine, o.want.resource)) return false;
    if (ownedCount(engine, state, id, o.want.resource) + (net.get(o.want.resource) ?? 0n) < wantsOf(engine, state, id, item)) return false;
  }
  return pantryOf(engine, state, id, at).keeps(net);
}

/**
 * 本户记着这种器物原有几件：坏的事按各人亲历记（wants.<本人>），原有件数是一户一份，取本人与本人知道的家人记得的最大数（都没坏过即 0；家人的见 surplus.mjs#householdView）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} item @returns {bigint}
 */
export const wantsOf = (engine, state, id, item) => BigInt(Math.max(Number(readPath(state, engine.P.wants(id, item)) ?? 0),
  ...householdView(engine, state, id, clockMinute(engine, state)).kin.map((k) => Number(k.report?.wants[item] ?? 0))));

/** 本人知道的同户别人还开着的求购单里要这种货几件（自家人去买着的，不再重复缺；见 householdView）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource @returns {bigint} */
function sought(engine, state, id, resource) {
  return householdView(engine, state, id, clockMinute(engine, state)).kin.reduce((n, k) => n + readQty(k.report?.want[resource] ?? '0', `${k.id}.want`), 0n);
}

/** 本人与本人知道的家人记着的扑空（挑去没卖掉的货：资源 → 余量串），各一份。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @returns {Array<Record<string, string>>} */
export function stallsOf(engine, state, id, at) {
  const own = recallAll(engine, state, id, ASPECT.stall, at).map((x) => textsOf(x.fact.v));
  return [...own, ...householdView(engine, state, id, at).kin.flatMap((k) => (k.report === null ? [] : [k.report.stall]))];
}

/**
 * 本人此刻缺着的器物（见文件头 ⑤）。缺件按户算：记着的原有件数（wantsOf）减自家现有，再减同户别人开着的求购件数。只读。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @returns {Lack[]}
 */
export function lacksOf(engine, state, id) {
  const kin = householdView(engine, state, id, clockMinute(engine, state)).kin;
  const items = new Set([...matchPaths(engine, state, engine.P.wants(id, id).pattern, { 0: id }).map(({ keys }) => String(keys[1])), ...kin.flatMap((k) => Object.keys(k.report?.wants ?? {}))]);
  return [...items].sort().flatMap((item) => {
    const resource = resourceOfItem(engine, item);
    const keep = wantsOf(engine, state, id, item);
    const q = keep - ownedCount(engine, state, id, resource) - sought(engine, state, id, resource);
    if (q <= 0n) return [];
    const days = ceilDiv(bufferDays8(engine, state, id), BigInt(fixedUnits8(1)));
    return [{ resource, q, s: fixedDivide8(BigInt(fixedUnits8(countNumber(q))), BigInt(fixedUnits8(countNumber(keep)))), n: q > days ? q : days }];
  });
}

/**
 * 自家超出要留的非食用实物件数（能吃用的归 surplus.mjs#pantryOf；交换媒介与用过的器具不算）：随身散货里，超出记着的原有件数的部分。只读。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource @param {ReadonlyArray<Course>} courses @returns {bigint}
 */
export function goodsSpare(engine, state, id, resource, courses) {
  const item = physicalItemOf(engine, resource);
  if (item === null || reliefOf(engine, state, id, resource, courses).length > 0 || isMedium(engine, resource)) return 0n;
  const bulk = accountsOf(engine, state, id).filter((a) => a.resource === resource && isSpendable(engine, a.purpose) && !isPiece(engine, a.account)).reduce((n, a) => n + a.balance, 0n);
  const over = ownedCount(engine, state, id, resource) - wantsOf(engine, state, id, item);
  return over <= 0n ? 0n : minQty(bulk, over);
}

/** 余额。 @param {ReadonlyArray<{account: string, balance: bigint}>} xs @param {string} resource @param {TradeMindEngine} engine */
const stockOf = (engine, xs, resource) => xs.filter((x) => parseAccount(engine, x.account).resource === resource).reduce((n, x) => n + x.balance, 0n);

/** 手边账户串 → {account, balance}（余额现读）。 @param {TradeMindEngine} engine @param {object} state @param {readonly string[]} hand */
function balancesOf(engine, state, hand) {
  return hand.flatMap((account) => {
    const holder = parseAccount(engine, account).holder;
    const hit = accountsOf(engine, state, holder).find((a) => a.account === account);
    return hit === undefined || hit.balance <= 0n ? [] : [{ account, balance: hit.balance }];
  });
}

/** 事务发出、要记进日志的事件。 @typedef {ReturnType<typeof runTransaction>['events']} Events */

/** 记进日志的事件。 @typedef {Readonly<{verb: string, payload: object, targets: readonly string[]}>} TradeEvent */

/** 在一个事务里做一件挂、撤、应；写者拒绝即 false。成了的事件收进 events（由 decide 交给日志）。 @param {TradeMindEngine} engine @param {object} state @param {TradeEvent[]} events @param {(tx: unknown) => void} f */
function attempt(engine, state, events, f) {
  const r = runTransaction(engine, state, f);
  if (r.ok) events.push(...(r.events ?? []));
  return r.ok === true;
}

/**
 * 卖：本人此刻手边有、而同地有人求购的货，按 ② 的条件应单，一张接一张直到没有合条件的。返回买到货的人（按成交先后；当面交割，他们此刻知道自己有了货）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {() => string[]} handOf @param {ReadonlyArray<Course>} courses @param {TradeEvent[]} [events] @returns {string[]}
 */
export function sellSurplus(engine, state, id, at, handOf, courses, events = []) {
  if (!bookOffers(engine, state).some((o) => o.status === OPEN && o.maker !== id)) return [];
  const place = whereOf(engine, state, id)?.[0] ?? null;
  /** @type {string[]} */
  const sold = [];
  for (;;) {
    const hand = balancesOf(engine, state, handOf());
    const asks = openAt(engine, state, place, at).filter((o) => deliverable(engine, state, o) && o.maker !== id && (o.counterparty === null || o.counterparty === id) && stockOf(engine, hand, o.want.resource) >= o.want.qty);
    const able = asks.filter((o) => maySell(engine, state, id, o, new Map([[o.want.resource, -o.want.qty]]), courses, at)).map((o) => ({ o, give: o.give, per: o.want.qty, seq: o.seq }));
    const fits = able.sort(byWorth(engine, state, id, at, able)).map((x) => x.o);
    const done = fits.find((o) => {
      const from = hand.filter((x) => parseAccount(engine, x.account).resource === o.want.resource && x.balance >= o.want.qty && !isPiece(engine, x.account) && lotSpot(engine, state, x.account) === null)
        .sort((a, b) => richer(a, b))[0];
      return from !== undefined && attempt(engine, state, events, (tx) => { acceptOffer(engine, state, { offer: o.id, from: from.account }, tx); });
    });
    if (done === undefined) return sold;
    sold.push(done.maker);
  }
}

/**
 * 本人拿来出价的账户：自己名下、随身（没有落点）、可支配、有余额、是交换媒介（isMedium）、不是要买的这种货的，余额最多的一户（平手按账户串）。没有即 null。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource
 */
function payingAccount(engine, state, id, resource) {
  return accountsOf(engine, state, id)
    .filter((a) => a.balance > 0n && isSpendable(engine, a.purpose) && a.resource !== resource && lotSpot(engine, state, a.account) === null && isMedium(engine, a.resource))
    .map((a) => ({ account: a.account, balance: a.balance }))
    .sort(richer)[0] ?? null;
}

/** 余额多的在前，平手按账户串。 @param {{account: string, balance: bigint}} a @param {{account: string, balance: bigint}} b */
const richer = (a, b) => (a.balance > b.balance ? -1 : a.balance < b.balance ? 1 : a.account < b.account ? -1 : 1);

/** 本人有没有可拿来出价的钱（随身、可支配、有余额的交换媒介）。 @param {TradeMindEngine} engine @param {object} state @param {string} id */
export const hasMedium = (engine, state, id) => payingAccount(engine, state, id, '') !== null;

/** 撑过本人安全边际（surplus.mjs#bufferDays8）要几件：全户这条需要醒着每天涨的严重度（surplus.mjs#householdDaily，与 pantryOf 同一口径）× 边际天数 ÷ 每件能减的严重度，向上取整，至少 1。
 * 阶段性简化（总纲 1.3.3）：只按醒着的增速 c.awake 算日耗；原因与前置依赖：目前实物能补的需要睡着时回补率都是 0（asleep8 === 0），醒睡日耗没有差异；
 * 退场里程碑：总纲 4.1 醒睡与活动代谢差异化落地后，householdDaily 改为全天折算日耗，本函数与 pantryOf 同步。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Course} c @param {bigint} piece @returns {bigint} */
function piecesToLast(engine, state, id, c, piece) {
  const others = kinCourses(engine, state, id, clockMinute(engine, state));
  const n = ceilDiv(fixedMultiply8(householdDaily(others, c), bufferDays8(engine, state, id)), piece);
  return n > 1n ? n : 1n;
}

/** 这条需要或它溢出链的下级会致死。 @param {ReadonlyArray<Course>} courses @param {Course} c @returns {boolean} */
function deadly(courses, c) {
  const to = courses.find((x) => x.row.id === c.row.overflowTo);
  return c.row.lethal8 !== null || (to !== undefined && deadly(courses, to));
}

/**
 * 本人知道的地点（social/observer.mjs#knownPlaces：群体先验加还记得的）里本人认为白取得到的物品（认为已取空的不算，observer.mjs#believedDraws）。
 * 白取判据只此一处（白居易第 1 轮第 5 条）：不买白取的（withoutFree、needsToBuy）、分钱时不算白取的（weightedShare）、应单时不收白取的（worthTaking）同用。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @returns {Set<string | null>}
 */
function freeFor(engine, state, id, at) {
  // 依赖：持有边与本人知情库（知道哪些地点、记得哪儿空了）、本人实体（站在哪儿）；build 里再登记各地点取得出什么所依的维度，
  // 站着的那一处照现看剩几件，另登记它的存量账户与取用余数（resource-field.mjs#drawInputs）——当场取空即同一分钟失效。此刻共用一格（calendar.mjs#minuteMemo）。
  return minuteMemo(engine, state, [FREE_MEMO, id], at, (also) => {
    const places = knownPlaces(engine, state, id, at);
    const here = spotOf(engine, state, id);
    for (const p of places) for (const path of drawInputs(engine, state, p, p === here)) also(path);
    return new Set(places.flatMap((p) => believedDraws(engine, state, id, p, at).map((d) => physicalItemOf(engine, d.product))));
  }, [...HOLDING_INPUTS, [CREATED, id], [KNOWING, id]]);
}
const FREE_MEMO = 'rules/economy/trade-mind.mjs#freeFor';
const CREATED = 'created';
const KNOWING = 'knowing';

/** 记得的地方里能补这条需要的东西（按地点代号序第一处）；不知道即 undefined。求购选货（bidsFor）与白取判据同一处取。 @param {Record<string, Record<string, {item: string}>>} known @param {Course} c @returns {string | undefined} */
const knownItemFor = (known, c) => {
  const place = Object.keys(known).sort().find((p) => known[p][c.row.id] !== undefined);
  return place === undefined ? undefined : known[place][c.row.id].item;
};

/**
 * 补不了的需要里去掉本人记得哪儿能白取到的（那处取用点本人还没认为已取空，social/observer.mjs#believedDraws）：这些不花钱买、不挂求购，
 * 给自己补的与替家人补的（act/mind.mjs#withDependents）同一处判；记得的白取处都认为枯了，自然又算进要买的。不知道能补什么的不在此处筛。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {Record<string, Record<string, {item: string}>>} known @returns {Course[]}
 */
export function withoutFree(engine, state, id, at, unmet, known) {
  const free = freeFor(engine, state, id, at);
  return unmet.filter((c) => {
    const item = knownItemFor(known, c);
    return item === undefined || !free.has(item);
  });
}

/**
 * 补不了的需要里，这趟赶集打算花钱买来解决的那些：选货、付款账户与出价（bidsFor）同一套，记得哪儿能白取的（如水）不算去买（withoutFree）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {Record<string, Record<string, {item: string}>>} known @returns {Course[]}
 */
export function needsToBuy(engine, state, id, unmet, courses, known) {
  return withoutFree(engine, state, id, clockMinute(engine, state), unmet, known).filter((c) => {
    const item = knownItemFor(known, c);
    if (item === undefined) return false;
    const resource = readable(() => resourceOfItem(engine, item));
    return resource !== null && pieceRelief(engine, state, id, item, c) > 0n && payingAccount(engine, state, id, resource) !== null;
  });
}

/**
 * 这条需要这一次能动用多少钱（purse）、一次要几件（q）。致死的需要动用整户余额（purse = w）；致死与否都同一收尾（李白 12-05 裁定 #121 甲）：
 * q = max(填平亏空的件数, min(n, ⌊n ÷ purse⌋))。铜钱最小 1 枚，一枚钱按安全边际够换多件时就多要，成交批量不随计量单位变细。
 * 不致死的需要不得把整个钱包按自己一项瓜分（李白 12-03 第二轮裁定 3a；权重 12-05 裁定）：本条要买的东西与每样要花钱买的致死口粮
 * （记得哪儿能白取的不算；同一样东西只算一份，取件数多的）各算撑过安全边际的件数 n_i，钱按权重分。
 * 每样都有参照价（referencePrice）时按各自撑过安全边际要花的钱 price × n_i ÷ qty 分（原始比率通分，不先把单价进位）；
 * 只要有一样没有参照价，整组改按撑过安全边际的物理总质量 n_i × massKg 分（钱和质量不混加）。两种权重都与计量单位无关。
 * 不致死的至少分到 1 枚。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses @param {Course} c @param {string} own 本条要买的物品 @param {bigint} piece @param {{account: string, balance: bigint}} pay
 * @param {Record<string, Record<string, {item: string}>>} known @returns {{purse: bigint, q: bigint, n: bigint}}
 */
function allowance(engine, state, id, at, courses, c, own, piece, pay, known) {
  const w = pay.balance;
  const q = ceilDiv(c.s, piece);
  const n = piecesToLast(engine, state, id, c, piece);
  const purse = deadly(courses, c) ? w : weightedShare(engine, state, id, at, courses, own, n, pay, known);
  // 一枚钱换几件向下取整：多要一件，按比例的上限就会进位成两枚。
  // 一枚钱换多件的那部分（一次备够全户撑过安全边际的量）先扣掉全户现有的与同户别人开着的求购量，免得同户几个人各买一整户的量。
  // 阶段性简化（总纲 1.3.3）：盐是开局零成本存货，没有耗材成本与机会成本，卖方保留价只能跟成交均价走，盐价随买方件数跌到约 9 铜/kg（#121 约 24）；
  // 同户成员随身带的盐，别的成员此刻拿不到，会有约 5% 的零星户间转售。退场里程碑：产盐或进货的真实成本链与镇民日常收入落地后复校盐价；家户共享优化后收敛转售。
  const resource = resourceOfItem(engine, own);
  const room = n - ownedCount(engine, state, id, resource) - sought(engine, state, id, resource);
  const each = minQty(minQty(n, n / purse), room > 0n ? room : 0n);
  return { purse, q: q > each ? q : each, n };
}

/**
 * 不致死的需要按花钱成本（或物理质量）权重分到的钱，至少 1 枚（见 allowance）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses @param {string} own @param {bigint} n @param {{account: string, balance: bigint}} pay
 * @param {Record<string, Record<string, {item: string}>>} known @returns {bigint}
 */
function weightedShare(engine, state, id, at, courses, own, n, pay, known) {
  const w = pay.balance;
  const places = Object.keys(known).sort();
  const free = freeFor(engine, state, id, at);
  /** @type {Map<string, bigint>} 物品 → 撑过安全边际要几件 */
  const basket = new Map([[own, n]]);
  for (const x of courses.filter((y) => deadly(courses, y))) {
    const item = places.map((p) => known[p][x.row.id]?.item).find((i) => i !== undefined);
    if (item === undefined || free.has(item)) continue;
    const each = pieceRelief(engine, state, id, item, x);
    if (each <= 0n) continue;
    const last = piecesToLast(engine, state, id, x, each);
    if (last > (basket.get(item) ?? 0n)) basket.set(item, last);
  }
  const coin = parseAccount(engine, pay.account).resource;
  const rows = [...basket].map(([item, pieces]) => ({ item, pieces, price: referencePrice(engine, state, id, at, resourceOfItem(engine, item), coin) }));
  const priced = rows.every((r) => r.price !== null);
  const scale = priced ? rows.reduce((p, r) => p * Object(r.price).qty, 1n) : 1n;
  const weights = rows.map((r) => ({ item: r.item, weight: priced
    ? r.pieces * Object(r.price).price * (scale / Object(r.price).qty)
    : r.pieces * BigInt(fixedUnits8(Number(Object(dimOrNull(engine, state, kindOfEntity(engine, state, r.item), r.item, 'massKg')).value))) }));
  const total = weights.reduce((sum, r) => sum + r.weight, 0n);
  const mine = Object(weights.find((r) => r.item === own)).weight;
  const share = ceilDiv(w * mine, total);
  return share > 1n ? share : 1n;
}

/**
 * 参照价的原始比率（qty 件要 price 枚；没有即 null），依次取：本人亲历的最近一笔、此地别人卖单里每件要价最低的一张。别人没成交的求购单不算市价（李白 12-03：否则同处买方互相抬价）。
 * 阶段性简化（总纲 1.3.3）：参照价只取亲历与眼前、不含传闻；原因与前置依赖：传闻传播系统未建；退场里程碑：传闻传播落地后接入听闻市价。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {string} coin @returns {{qty: bigint, price: bigint} | null}
 */
function referencePrice(engine, state, id, at, resource, coin) {
  const seen = seenPrice(engine, state, id, null, resource, (r) => r === coin);
  if (seen !== null) return { qty: seen.qty, price: seen.price };
  const here = openAt(engine, state, whereOf(engine, state, id)?.[0] ?? null, at).filter((o) => o.maker !== id && (o.counterparty === null || o.counterparty === id));
  const asks = here.filter((o) => o.give.resource === resource && o.want.resource === coin).map((o) => ({ qty: o.give.qty, price: o.want.qty }));
  return asks.sort((a, b) => {
    const x = a.price * b.qty;
    const y = b.price * a.qty;
    return x < y ? -1 : x > y ? 1 : 0;
  })[0] ?? null;
}

/** 本人拿 coin 换 q 件 resource 大约要多少钱（referencePrice 折到 q 件，向上取整；没有即 null）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {string} coin @param {bigint} q @returns {bigint | null} */
function referenceTotal(engine, state, id, at, resource, coin, q) {
  const ref = referencePrice(engine, state, id, at, resource, coin);
  return ref === null ? null : ceilDiv(ref.price * q, ref.qty);
}

/**
 * q 件的出价上限（求购单与应卖单同一处判；李白 12-03 裁定 A、12-04 单位无关裁定）。W 是出价账户余额；cap = min(W, ⌈W × q ÷ n⌉)（q、n 同比例缩放结果不变）：钱要匀给撑过安全边际的 n 件，不为眼前这一口全押。
 * 随严重度 s（0 到 1）线性递进、向上取整：没有参照价从 1 到 cap；参照价不高于 cap 从参照价到 cap；参照价高于 cap 从 cap 追到 min(W, 参照价)。
 * 没有钱（W 不是正整数）出不了价，直接拒（总纲 1.3.4：不静默给一个超过 W 的 1）。
 * @param {bigint} w @param {bigint} q @param {bigint} n @param {bigint | null} ref @param {bigint} s @returns {bigint}
 */
export function bidTotal(w, q, n, ref, s) {
  if (typeof w !== 'bigint' || w < 1n) throw new KernelError('E-EFF-PARAM', {}, `bidTotal: balance ${String(w)} cannot back a bid`);
  const cap = minQty(w, ceilDiv(w * q, n));
  const least = minQty(cap, ref ?? 1n);
  const lo = least > 1n ? least : 1n;
  const most = minQty(w, ref ?? cap);
  const hi = cap > most ? cap : most;
  const one = BigInt(fixedUnits8(1));
  const t = s < 0n ? 0n : s > one ? one : s;
  return lo + ceilDiv((hi - lo) * t, one);
}

/**
 * 补不了的需要各想挂的求购单（每种货一张，取各条里最重的严重度与最多的件数）：要的货取本人记得的、能补这条需要的东西（按地点代号序第一处）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {Record<string, Record<string, {item: string}>>} known @returns {Map<string, Bid>}
 */
function bidsFor(engine, state, id, at, unmet, courses, known) {
  /** @type {Map<string, {deadly: boolean, total: bigint}>} */
  const ranks = new Map();
  /** @type {Map<string, Bid>} */
  const out = new Map();
  for (const c of unmet) {
    const place = Object.keys(known).sort().find((p) => known[p][c.row.id] !== undefined);
    if (place === undefined) continue;
    const item = known[place][c.row.id].item;
    const resource = readable(() => resourceOfItem(engine, item));
    const piece = pieceRelief(engine, state, id, item, c);
    if (resource === null || piece <= 0n) continue;
    const pay = payingAccount(engine, state, id, resource);
    if (pay === null) continue;
    const { purse, q, n } = allowance(engine, state, id, at, courses, c, item, piece, pay, known);
    if (q < 1n) continue;
    // 同一种货补得了几条需要时，整张单子取其中一条的 (件数, 严重度, 件数基数, 可动用的钱)，不跨条拼字段（李白 12-04 裁定 3）：
    // 致死的优先；同级取出价总额高的那条。
    const rank = { deadly: deadly(courses, c), total: bidTotal(purse, q, n, referenceTotal(engine, state, id, at, resource, parseAccount(engine, pay.account).resource, q), c.s) };
    const had = ranks.get(resource);
    if (had !== undefined && (had.deadly === rank.deadly ? had.total >= rank.total : had.deadly)) continue;
    ranks.set(resource, rank);
    out.set(resource, { resource, q, s: c.s, n, purse, pay });
  }
  return out;
}

/** 缺件并进想挂的求购单（付不出钱的不挂）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Map<string, Bid>} out @param {ReadonlyArray<Lack>} lacks @param {ReadonlyArray<Course>} courses */
function withLacks(engine, state, id, out, lacks, courses) {
  for (const l of lacks) {
    const pay = payingAccount(engine, state, id, l.resource);
    if (pay !== null && !out.has(l.resource)) out.set(l.resource, { ...l, purse: pay.balance, pay });
  }
  return out;
}

/**
 * 买：补不了的需要，同地有卖单给出能补它的货、本人付得起、每件要价不高于本人此刻每件出价的，按每件要价从低到高应一张。成交即 true（本人随即再拿主意吃上）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {Record<string, Record<string, {item: string}>>} known @param {TradeEvent[]} events @param {ReadonlyArray<Lack>} [lacks] @returns {boolean}
 */
export function buyFromAsks(engine, state, id, at, unmet, courses, known, events, lacks = []) {
  if ((unmet.length === 0 && lacks.length === 0) || !bookOffers(engine, state).some((o) => o.status === OPEN && o.maker !== id)) return false;
  const place = whereOf(engine, state, id)?.[0] ?? null;
  const mine = accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose) && lotSpot(engine, state, a.account) === null);
  const fits = openAt(engine, state, place, at).flatMap((o) => {
    if (!deliverable(engine, state, o) || o.maker === id || (o.counterparty !== null && o.counterparty !== id)) return [];
    const item = physicalItemOf(engine, o.give.resource);
    const helps = item === null ? [] : unmet.flatMap((c) => {
      const piece = pieceRelief(engine, state, id, item, c);
      return piece > 0n ? [{ c, piece }] : [];
    });
    const pay = mine.filter((a) => a.resource === o.want.resource && a.balance >= o.want.qty).sort(richer)[0];
    // 想买的缘由：补得了哪条需要（q = 填平亏空的件数），或缺着这种器物（q = 缺的件数）。
    const reasons = [...helps, ...lacks.filter((l) => l.resource === o.give.resource)];
    if (reasons.length === 0 || pay === undefined || !isMedium(engine, o.want.resource)) return [];
    // 出价与求购单同一处判（bidTotal），W 是选定那一户随身账户的余额。每件要价 want.qty ÷ give.qty 不高于本人每件出价 bid ÷ q（取各条里出价最高的一条）。
    const willing = reasons.some((r) => {
      // 需要按本人能动用的钱与件数（allowance）；缺件照整户余额。
      const { purse, q, n, s } = 'c' in r ? { ...allowance(engine, state, id, at, courses, r.c, String(item), r.piece, pay, known), s: r.c.s } : { ...r, purse: pay.balance };
      const bid = bidTotal(purse, q, n, referenceTotal(engine, state, id, at, o.give.resource, o.want.resource, q), s);
      return o.want.qty * q <= bid * o.give.qty;
    });
    return willing ? [{ o, from: pay.account }] : [];
  }).sort((a, b) => {
    const x = a.o.want.qty * b.o.give.qty;
    const y = b.o.want.qty * a.o.give.qty;
    return x < y ? -1 : x > y ? 1 : a.o.seq - b.o.seq;
  });
  return fits.some(({ o, from }) => attempt(engine, state, events, (tx) => { acceptOffer(engine, state, { offer: o.id, from }, tx); }));
}

/** 旧单的到期盖得住新到期（不会先于本人下一次拿主意过期、留出无单空窗）。null = 不过期。 @param {number | null} old @param {number | null} expires */
const covers = (old, expires) => old === null || (expires !== null && old >= expires);

/** 单子的到期：本人下一次拿主意的后一分钟（那一刻单子还开着，同样的条件原号续期）；不再拿主意即不过期。 @param {number | null} next */
const lapse = (next) => (next === null ? null : next + 1);

/** 条件没变的旧单留下：到期盖得住就不动，盖不住原号续期。留住了即 true。 @param {TradeMindEngine} engine @param {object} state @param {Offer} o @param {number | null} until @param {TradeEvent[]} events */
const keep = (engine, state, o, until, events) => covers(o.expiresAtMinute, until)
  || (until !== null && attempt(engine, state, events, (tx) => { renewOffer(engine, state, { offer: o.id, by: o.maker, expiresAtMinute: until }, tx); }));

/**
 * 对账本人的求购单：补不了的需要想挂的单与本人仍 open、未到期的单比，(地点, 付款账户, 收货账户, 出价, 件数) 都一样的原号续到 lapse(expires)，不一样或不再想要的撤掉，缺的挂上。
 * 已到期的旧单不撤（账簿下一次写入时自会标 expired）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses
 * @param {Record<string, Record<string, {item: string}>>} known @param {number | null} expires @param {TradeEvent[]} events @param {ReadonlyArray<Lack>} [lacks]
 */
export function reconcileBids(engine, state, id, at, unmet, courses, known, expires, events, lacks = []) {
  const mine = liveOffers(engine, state, at).filter((o) => o.maker === id && isMedium(engine, o.give.resource));
  if (unmet.length === 0 && lacks.length === 0 && mine.length === 0) return;
  const wanted = withLacks(engine, state, id, bidsFor(engine, state, id, at, unmet, courses, known), lacks, courses);
  const here = whereOf(engine, state, id)?.[0] ?? null;
  /** @type {Set<string>} */
  const kept = new Set();
  const until = lapse(expires);
  const priceOf = (/** @type {Bid} */ b) => {
    const coin = parseAccount(engine, b.pay.account).resource;
    return bidTotal(b.purse, b.q, b.n, referenceTotal(engine, state, id, at, b.resource, coin, b.q), b.s);
  };
  for (const o of mine) {
    const b = wanted.get(o.want.resource);
    if (b !== undefined && !kept.has(b.resource) && o.place === here && o.give.account === b.pay.account && o.want.toAccount === carriedBulk(engine, state, id, b.resource, parseAccount(engine, b.pay.account).purpose) && o.give.qty === priceOf(b) && o.want.qty === b.q && keep(engine, state, o, until, events)) { kept.add(b.resource); continue; }
    attempt(engine, state, events, (tx) => { cancelOffer(engine, state, { offer: o.id, by: id }, tx); });
  }
  for (const b of wanted.values()) {
    if (kept.has(b.resource) || (expires !== null && expires <= at)) continue;
    const purpose = parseAccount(engine, b.pay.account).purpose;
    attempt(engine, state, events, (tx) => {
      const have = carriedBulk(engine, state, id, b.resource, purpose);
      const wantTo = have ?? openAccount(engine, state, id, { kind: b.resource }, purpose, tx);
      postOffer(engine, state, { from: b.pay.account, qty: priceOf(b), wantTo, wantQty: b.q, expiresAtMinute: until }, tx);
    });
  }
}

/**
 * 本人亲自成交过的、拿 resource 换 coinOk 认的钱的最近一笔（件数与钱数）；market 给了的话只看那儿的。没有即 null。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string | null} market @param {string} resource @param {(coin: string) => boolean} coinOk
 */
function seenPrice(engine, state, id, market, resource, coinOk) {
  for (const r of [...tradeRecords(engine, state)].reverse()) {
    if ((market !== null && r.place !== market) || !r.parties.includes(id)) continue;
    const goods = r.legs.find((l) => l.resource === resource);
    const money = r.legs.find((l) => l.resource !== resource && coinOk(l.resource));
    if (goods !== undefined && money !== undefined) return { qty: goods.qty, coin: money.resource, price: money.qty };
  }
  return null;
}

/**
 * 对账本人的卖单（见文件头 ④）：站在市集上、随身有超出自家边际的货、且在这儿亲自成交过这种货，就照那一笔挂一张；其余本人的卖单撤掉。到期同求购单。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string | null} market @param {ReadonlyArray<Course>} courses @param {number | null} expires @param {TradeEvent[]} events
 */
export function reconcileAsks(engine, state, id, at, market, courses, expires, events) {
  const mine = liveOffers(engine, state, at).filter((o) => o.maker === id && !isMedium(engine, o.give.resource));
  const here = whereOf(engine, state, id)?.[0] ?? null;
  const carried = market === null || here !== market ? [] : accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose) && lotSpot(engine, state, a.account) === null);
  const pantry = carried.length === 0 ? null : pantryOf(engine, state, id, at);
  /** @type {Set<string>} */
  const wanted = new Set();
  const until = lapse(expires);
  for (const a of carried) {
    if (pantry === null || wanted.has(a.resource)) continue;
    const seen = seenPrice(engine, state, id, String(market), a.resource, (coin) => isMedium(engine, coin));
    if (seen === null || a.balance < seen.qty || isPiece(engine, a.account) || (pantry.spare(a.resource) || goodsSpare(engine, state, id, a.resource, courses)) - committed(engine, state, id, a.resource, at, false) < seen.qty) continue;
    wanted.add(a.resource);
    const old = mine.find((o) => o.give.account === a.account && o.place === here && o.give.qty === seen.qty && o.want.toAccount === carriedBulk(engine, state, id, seen.coin, a.purpose) && o.want.resource === seen.coin && o.want.qty === seen.price);
    if (old !== undefined && keep(engine, state, old, until, events)) { mine.splice(mine.indexOf(old), 1); continue; }
    if (expires !== null && expires <= at) continue;
    attempt(engine, state, events, (tx) => {
      const have = carriedBulk(engine, state, id, seen.coin, a.purpose);
      const wantTo = have ?? openAccount(engine, state, id, { kind: seen.coin }, a.purpose, tx);
      postOffer(engine, state, { from: a.account, qty: seen.qty, wantTo, wantQty: seen.price, expiresAtMinute: until }, tx);
    });
  }
  for (const o of mine) attempt(engine, state, events, (tx) => { cancelOffer(engine, state, { offer: o.id, by: id }, tx); });
}

/**
 * 本人站在 market 上亲眼看到别人挂着求购的货与件数（拿交换媒介出价的单）。不在场什么也看不到。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} market @param {number} at @param {ReadonlyArray<Course>} [_courses] 现在判交换媒介不读需要，保留位置不改调用面 @returns {Map<string, bigint> | null} 不在场为 null
 */
export function demandAt(engine, state, id, market, at, _courses) {
  if ((whereOf(engine, state, id)?.[0] ?? null) !== market) return null;
  /** @type {Map<string, bigint>} */
  const out = new Map();
  for (const o of openAt(engine, state, market, at)) {
    if (o.maker !== id && isMedium(engine, o.give.resource)) out.set(o.want.resource, (out.get(o.want.resource) ?? 0n) + o.want.qty);
  }
  return out;
}

/** 本人在 market 亲自成交过没有。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} market */
export const tradedAt = (engine, state, id, market) => tradeRecords(engine, state).some((r) => r.place === market && r.parties.includes(id));

