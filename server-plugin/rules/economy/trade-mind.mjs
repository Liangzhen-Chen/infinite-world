// 居民凭自身客观余缺挂单、应单、撤单（ALIVE-1 经济内在驱动 v1；统一底层设计总纲 5.3 第 5 条、6.3；李白 12-02 批方案全甲与三条守卫）。
// 只在本人拿主意那一刻（act/mind.mjs#decide）看同一地点（whereOf 的所在地点）上的 open 要约，经 offers.mjs 的 postOffer / acceptOffer / cancelOffer 在本人事务里做，
// 与玩家的 offer.* 原语同一本账簿、同一交割入口（bilateralTrade），不认谁是化身。不设任何价格、加成、配额或天数常数：
// ① 求购：某条感觉到的需要手边与记得的地方都补不了，就挂一张求购单：要 q 件 = 刚好填平此刻亏空的件数（严重度 ÷ 每件能减的严重度，向上取整），
//    出本人一个可支配的交换媒介账户（见 isMedium；自己名下余额最多的那一户）余额 W 的 clamp(⌈W × s⌉, 1, W)，s 为这条需要此刻的严重度（致死线为 1）。
//    v1 只拿交换媒介出价，不拿锅、罐、衣物等有物理用途的器物以物易物（李白 12-02：免得把生存器具换掉）。
//    到期 = 本人下一次拿主意（手上的事做完或下一次醒来；走路到了才换位置，所以单子只在本人还在挂单处时作数）。
//    再拿主意时 (地点, 付款账户, q, 出价) 没变就留着不重挂（李白守卫 1），变了先撤再挂；需要缓过来就撤。每人每种所需物至多一张。
// ② 应求购单（卖）：本人此刻感觉不到这种货能补的任何一条需要（严重度严格低于本人的感知点 urge.mjs#perceivedAt8；李白 12-02 批），卖后手边还剩至少一件，且卖后自家仍够吃到本人的安全边际（surplus.mjs；不读买方任何私事）；
//    多张单子按每件出价从高到低（交叉相乘比），平手按要约序号。价由买方出，卖方接受任何正的对价。
// ④ 挂卖单：只在市集上、只照本人亲自成交过的价（reconcileAsks）；没有成交史不自己造价。
// ③ 应卖单（买）：①的镜像：需要补不了时，同地有卖单给出能补它的货、要的是交换媒介且本人付得起、且每件要价不高于本人此刻的每件出价，就按每件要价从低到高应单。
// 交出去的只能是随身的批次：放在某处的货（lotSpot 有值，如住处地上的家户存粮）账本一律不许隔空转手，先拿起来才卖得了（ledger.mjs#transfer）。
// 严重度与每件能减多少全按 status/need.mjs#needCourses 与 ingest.mjs#pieceRelief 现算。
import { KernelError } from '../../kernel/errors.mjs';
import { readPath, kindOfEntity } from '../../kernel/storage.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { runTransaction } from '../../kernel/transaction.mjs';
import { fixedUnits8 } from '../../kernel/det-math.mjs';
import { terminated } from '../body/action-capacity.mjs';
import { needCourses } from '../status/need.mjs';
import { pieceRelief } from '../status/ingest.mjs';
import { perceivedAt8 } from '../status/urge.mjs';
import { resourceOfItem } from '../social/outfit.mjs';
import { accountsOf, isSpendable, lotSpot, openAccount, parseAccount, physicalItemOf } from './ledger.mjs';
import { tradeRecords, whereOf } from './trade.mjs';
import { pantryOf } from './surplus.mjs';
import { postOffer, cancelOffer, acceptOffer } from './offers.mjs';

/** @typedef {import('../act/mind.mjs').MindEngine & import('./offers.mjs').OfferEngine} TradeMindEngine */
/** @typedef {import('../status/need.mjs').NeedCourse} Course */
/** @typedef {import('./offers.mjs').Offer} Offer */
/** 一张想挂的求购单。 @typedef {{resource: string, q: number, s: bigint, pay: {account: string, balance: number}}} Bid */

const OPEN = 'open';
// 物品的功用类维度（容器、工具、衣物等的类标记）。
const CLASSES = 'classes';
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

/** 账簿里的全部要约（没写过即空）。 @param {TradeMindEngine} engine @param {object} state @returns {Offer[]} */
function bookOffers(engine, state) {
  const offers = Object(readPath(state, engine.P.tradeOffers())).offers;
  return Array.isArray(offers) ? offers : [];
}

/** 此刻还能应的 open 要约（在 place、未到期），按序号。 @param {TradeMindEngine} engine @param {object} state @param {string | null} place @param {number} at @returns {Offer[]} */
function openAt(engine, state, place, at) {
  const offers = bookOffers(engine, state);
  if (place === null) return [];
  return offers.filter((/** @type {Offer} */ o) => o.status === OPEN && o.place === place && (o.expiresAtMinute === null || o.expiresAtMinute > at));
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

/**
 * 交换媒介：实物、物品行没有任何功用类（不是容器、工具、衣物……），对本人任何需要都没有供给，即除了拿去换别的东西没有别的用处。只读数据里的物理事实，不认任何资源或物品代号。
 * @param {TradeMindEngine} engine @param {object} state @param {string} who @param {string} resource @param {ReadonlyArray<Course>} courses @returns {boolean}
 */
function isMedium(engine, state, who, resource, courses) {
  const item = physicalItemOf(engine, resource);
  if (item === null || reliefOf(engine, state, who, resource, courses).length > 0) return false;
  const classes = dimOrNull(engine, state, kindOfEntity(engine, state, item), item, CLASSES)?.value;
  return Array.isArray(classes) && classes.length === 0;
}

/**
 * 应求购单的守卫（见文件头 ②）：自己没感觉到这种货能补的需要、买方还在、照 change 变动后自家仍够边际。应单与居民接单做工（rules/act/work-mind.mjs）同一处判。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Offer} o @param {ReadonlyMap<string, number>} change @param {ReadonlyArray<Course>} courses @param {number} at @returns {boolean}
 */
export function maySell(engine, state, id, o, change, courses, at) {
  const mine = reliefOf(engine, state, id, o.want.resource, courses);
  if (mine.length === 0 || mine.some(({ c }) => c.s >= (perceivedAt8(engine, state, id, c.row) ?? 0n) && c.s > 0n) || terminated(engine, state, o.maker).ok) return false;
  return pantryOf(engine, state, id, at).keeps(change);
}

/** 余额。 @param {ReadonlyArray<{account: string, balance: number}>} xs @param {string} resource @param {TradeMindEngine} engine */
const stockOf = (engine, xs, resource) => xs.filter((x) => parseAccount(engine, x.account).resource === resource).reduce((n, x) => n + x.balance, 0);

/** 手边账户串 → {account, balance}（余额现读）。 @param {TradeMindEngine} engine @param {object} state @param {readonly string[]} hand */
function balancesOf(engine, state, hand) {
  return hand.flatMap((account) => {
    const holder = parseAccount(engine, account).holder;
    const hit = accountsOf(engine, state, holder).find((a) => a.account === account);
    return hit === undefined || hit.balance <= 0 ? [] : [{ account, balance: hit.balance }];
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
    const asks = openAt(engine, state, place, at).filter((o) => o.maker !== id && (o.counterparty === null || o.counterparty === id) && stockOf(engine, hand, o.want.resource) > o.want.qty);
    const fits = asks.filter((o) => maySell(engine, state, id, o, new Map([[o.want.resource, -o.want.qty]]), courses, at)).sort((a, b) => {
      const x = BigInt(a.give.qty) * BigInt(b.want.qty);
      const y = BigInt(b.give.qty) * BigInt(a.want.qty);
      return x > y ? -1 : x < y ? 1 : a.seq - b.seq;
    });
    const done = fits.find((o) => {
      const from = hand.filter((x) => parseAccount(engine, x.account).resource === o.want.resource && x.balance >= o.want.qty && lotSpot(engine, state, x.account) === null)
        .sort((a, b) => b.balance - a.balance || (a.account < b.account ? -1 : 1))[0];
      return from !== undefined && attempt(engine, state, events, (tx) => { acceptOffer(engine, state, { offer: o.id, from: from.account }, tx); });
    });
    if (done === undefined) return sold;
    sold.push(done.maker);
  }
}

/**
 * 本人拿来出价的账户：自己名下、随身（没有落点）、可支配、有余额、是交换媒介（isMedium）、不是要买的这种货的，余额最多的一户（平手按账户串）。没有即 null。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource @param {ReadonlyArray<Course>} courses
 */
function payingAccount(engine, state, id, resource, courses) {
  return accountsOf(engine, state, id)
    .filter((a) => a.balance > 0 && isSpendable(engine, a.purpose) && a.resource !== resource && lotSpot(engine, state, a.account) === null && isMedium(engine, state, id, a.resource, courses))
    .map((a) => ({ account: a.account, balance: a.balance }))
    .sort((a, b) => b.balance - a.balance || (a.account < b.account ? -1 : 1))[0] ?? null;
}

/** 本人有没有可拿来出价的钱（随身、可支配、有余额的交换媒介）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {ReadonlyArray<Course>} courses */
export const hasMedium = (engine, state, id, courses) => payingAccount(engine, state, id, '', courses) !== null;

/** 出价：clamp(⌈W × s⌉, 1, W)。 @param {number} w @param {bigint} s */
const bidOf = (w, s) => Math.min(w, Math.max(1, Number(ceilDiv(BigInt(w) * s, fixedUnits8(1)))));

/**
 * 补不了的需要各想挂的求购单（每种货一张，取各条里最重的严重度与最多的件数）：要的货取本人记得的、能补这条需要的东西（按地点代号序第一处）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {Record<string, Record<string, {item: string}>>} known @returns {Map<string, Bid>}
 */
function bidsFor(engine, state, id, unmet, courses, known) {
  /** @type {Map<string, Bid>} */
  const out = new Map();
  for (const c of unmet) {
    const place = Object.keys(known).sort().find((p) => known[p][c.row.id] !== undefined);
    if (place === undefined) continue;
    const item = known[place][c.row.id].item;
    const resource = readable(() => resourceOfItem(engine, item));
    const piece = pieceRelief(engine, state, id, item, c);
    if (resource === null || piece <= 0n) continue;
    const q = Number(ceilDiv(c.s, piece));
    const pay = payingAccount(engine, state, id, resource, courses);
    if (q < 1 || pay === null) continue;
    const had = out.get(resource);
    out.set(resource, { resource, q: Math.max(q, had?.q ?? 0), s: had !== undefined && had.s > c.s ? had.s : c.s, pay });
  }
  return out;
}

/**
 * 买：补不了的需要，同地有卖单给出能补它的货、本人付得起、每件要价不高于本人此刻每件出价的，按每件要价从低到高应一张。成交即 true（本人随即再拿主意吃上）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {TradeEvent[]} events @returns {boolean}
 */
export function buyFromAsks(engine, state, id, at, unmet, courses, events) {
  if (unmet.length === 0 || !bookOffers(engine, state).some((o) => o.status === OPEN && o.maker !== id)) return false;
  const place = whereOf(engine, state, id)?.[0] ?? null;
  const mine = accountsOf(engine, state, id).filter((a) => a.balance > 0 && isSpendable(engine, a.purpose) && lotSpot(engine, state, a.account) === null);
  const fits = openAt(engine, state, place, at).flatMap((o) => {
    if (o.maker === id || (o.counterparty !== null && o.counterparty !== id)) return [];
    const item = physicalItemOf(engine, o.give.resource);
    const helps = item === null ? [] : unmet.flatMap((c) => {
      const piece = pieceRelief(engine, state, id, item, c);
      return piece > 0n ? [{ c, piece }] : [];
    });
    const pay = mine.filter((a) => a.resource === o.want.resource && a.balance >= o.want.qty).sort((a, b) => b.balance - a.balance || (a.account < b.account ? -1 : 1))[0];
    if (helps.length === 0 || pay === undefined || !isMedium(engine, state, id, o.want.resource, courses)) return [];
    // 出价所凭的 W 与求购单同一口径（reconcileBids / payingAccount）：选定那一户随身账户的余额。
    const w = pay.balance;
    // 每件要价 want.qty ÷ give.qty 不高于本人每件出价 bid ÷ q（取各条里出价最高的一条）。
    const willing = helps.some(({ c, piece }) => BigInt(o.want.qty) * ceilDiv(c.s, piece) <= BigInt(bidOf(w, c.s)) * BigInt(o.give.qty));
    return willing ? [{ o, from: pay.account }] : [];
  }).sort((a, b) => {
    const x = BigInt(a.o.want.qty) * BigInt(b.o.give.qty);
    const y = BigInt(b.o.want.qty) * BigInt(a.o.give.qty);
    return x < y ? -1 : x > y ? 1 : a.o.seq - b.o.seq;
  });
  return fits.some(({ o, from }) => attempt(engine, state, events, (tx) => { acceptOffer(engine, state, { offer: o.id, from }, tx); }));
}

/** 旧单的到期盖得住新到期（不会先于本人下一次拿主意过期、留出无单空窗）。null = 不过期。 @param {number | null} old @param {number | null} expires */
const covers = (old, expires) => old === null || (expires !== null && old >= expires);

/**
 * 对账本人的求购单：补不了的需要想挂的单与本人仍 open、未到期的单比，(地点, 付款账户, 出价, 件数) 都一样且旧单到期盖得住 expires 的留着，不一样或不再想要的撤掉，缺的挂上（到期 = expires）。
 * 已到期的旧单不撤（账簿下一次写入时自会标 expired）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses
 * @param {Record<string, Record<string, {item: string}>>} known @param {number | null} expires @param {TradeEvent[]} events
 */
export function reconcileBids(engine, state, id, at, unmet, courses, known, expires, events) {
  const mine = bookOffers(engine, state).filter((/** @type {Offer} */ o) => o.maker === id && o.status === OPEN && (o.expiresAtMinute === null || o.expiresAtMinute > at) && isMedium(engine, state, id, o.give.resource, courses));
  if (unmet.length === 0 && mine.length === 0) return;
  const wanted = bidsFor(engine, state, id, unmet, courses, known);
  const here = whereOf(engine, state, id)?.[0] ?? null;
  /** @type {Set<string>} */
  const kept = new Set();
  for (const o of mine) {
    const b = wanted.get(o.want.resource);
    if (b !== undefined && !kept.has(b.resource) && o.place === here && o.give.account === b.pay.account && o.give.qty === bidOf(b.pay.balance, b.s) && o.want.qty === b.q && covers(o.expiresAtMinute, expires)) { kept.add(b.resource); continue; }
    attempt(engine, state, events, (tx) => { cancelOffer(engine, state, { offer: o.id, by: id }, tx); });
  }
  for (const b of wanted.values()) {
    if (kept.has(b.resource) || (expires !== null && expires <= at)) continue;
    const purpose = parseAccount(engine, b.pay.account).purpose;
    attempt(engine, state, events, (tx) => {
      const have = accountsOf(engine, state, id).filter((a) => a.resource === b.resource && a.purpose === purpose).map((a) => a.account).sort()[0];
      const wantTo = have ?? openAccount(engine, state, id, { kind: b.resource }, purpose, tx);
      postOffer(engine, state, { from: b.pay.account, qty: bidOf(b.pay.balance, b.s), wantTo, wantQty: b.q, expiresAtMinute: expires }, tx);
    });
  }
}

/**
 * 本人在这个市集亲自成交过的、拿 resource 换交换媒介的最近一笔（件数与钱数）；没有即 null。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} market @param {string} resource @param {ReadonlyArray<Course>} courses
 */
function seenPrice(engine, state, id, market, resource, courses) {
  for (const r of [...tradeRecords(engine, state)].reverse()) {
    if (r.place !== market || !r.parties.includes(id)) continue;
    const goods = r.legs.find((l) => l.resource === resource);
    const money = r.legs.find((l) => l.resource !== resource && isMedium(engine, state, id, l.resource, courses));
    if (goods !== undefined && money !== undefined) return { qty: goods.qty, coin: money.resource, price: money.qty };
  }
  return null;
}

/**
 * 对账本人的卖单（见文件头 ④）：站在市集上、随身有超出自家边际的货、且在这儿亲自成交过这种货，就照那一笔挂一张；其余本人的卖单撤掉。到期同求购单。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string | null} market @param {ReadonlyArray<Course>} courses @param {number | null} expires @param {TradeEvent[]} events
 */
export function reconcileAsks(engine, state, id, at, market, courses, expires, events) {
  const mine = bookOffers(engine, state).filter((o) => o.maker === id && o.status === OPEN && (o.expiresAtMinute === null || o.expiresAtMinute > at) && !isMedium(engine, state, id, o.give.resource, courses));
  const here = whereOf(engine, state, id)?.[0] ?? null;
  const carried = market === null || here !== market ? [] : accountsOf(engine, state, id).filter((a) => a.balance > 0 && isSpendable(engine, a.purpose) && lotSpot(engine, state, a.account) === null);
  const pantry = carried.length === 0 ? null : pantryOf(engine, state, id, at);
  /** @type {Set<string>} */
  const wanted = new Set();
  for (const a of carried) {
    if (pantry === null || wanted.has(a.resource)) continue;
    const seen = seenPrice(engine, state, id, String(market), a.resource, courses);
    if (seen === null || a.balance < seen.qty || pantry.spare(a.resource) < seen.qty) continue;
    wanted.add(a.resource);
    const old = mine.find((o) => o.give.account === a.account && o.place === here && o.give.qty === seen.qty && o.want.qty === seen.price && covers(o.expiresAtMinute, expires));
    if (old !== undefined) { mine.splice(mine.indexOf(old), 1); continue; }
    if (expires !== null && expires <= at) continue;
    attempt(engine, state, events, (tx) => {
      const have = accountsOf(engine, state, id).filter((x) => x.resource === seen.coin && x.purpose === a.purpose).map((x) => x.account).sort()[0];
      const wantTo = have ?? openAccount(engine, state, id, { kind: seen.coin }, a.purpose, tx);
      postOffer(engine, state, { from: a.account, qty: seen.qty, wantTo, wantQty: seen.price, expiresAtMinute: expires }, tx);
    });
  }
  for (const o of mine) attempt(engine, state, events, (tx) => { cancelOffer(engine, state, { offer: o.id, by: id }, tx); });
}

/**
 * 本人此刻站在 market 上亲眼看到的：别人挂着求购单（demand）、别人挂着卖单（supply）。不在场什么也看不到。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} market @param {number} at @param {ReadonlyArray<Course>} courses @returns {{demand: boolean, supply: boolean}}
 */
export function sightedAt(engine, state, id, market, at, courses) {
  const here = whereOf(engine, state, id)?.[0] ?? null;
  const open = here === market ? openAt(engine, state, market, at).filter((o) => o.maker !== id) : [];
  return {
    demand: open.some((o) => isMedium(engine, state, id, o.give.resource, courses)),
    supply: open.some((o) => isMedium(engine, state, id, o.want.resource, courses)),
  };
}

/** 本人在 market 亲自成交过没有。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} market */
export const tradedAt = (engine, state, id, market) => tradeRecords(engine, state).some((r) => r.place === market && r.parties.includes(id));

