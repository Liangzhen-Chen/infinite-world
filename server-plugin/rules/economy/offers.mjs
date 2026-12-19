// 双边要约（挂单与应单；统一底层设计总纲 1.2、6.3：价格只能从买卖双方的报价与真实成交里产生，引擎不设定价公式、不替任何人定交易意愿）。
// 一条要约是挂单方对自己那一腿的客观承诺：「我从 give.account 交出 give.qty，换 want.qty 单位的 want.resource 进我的 want.toAccount」，
// 可对同地任何人（counterparty 为 null）或只对某一实体（定向）。挂单不锁、不扣钱物：应单时按世界当时的真实余额、位置与时刻经 bilateralTrade 交割，
// 任一条件不满足整笔回滚、要约原样留着。应单方只对自己那一腿签字，挂单方的一腿由他挂单时已签。
// 不认谁是化身：postOffer / counterOffer / cancelOffer / acceptOffer 玩家与 NPC 同一入口；玩家原语写者（offer.post / offer.counter / offer.cancel / offer.accept）另在解析期与写入期各核一遍玩家只动自己受控实体的一腿。
// 期限（收口五，李白 12-13）：每张要约都有到期时刻，到期即失效——postOffer 不收没有期限的单（null、省略、不晚于此刻一律 E-EFF-PARAM），玩家与居民同一条；
//   玩家的 offer.post 原语给摆多少分钟（minutes）或到期时刻，缺省建议值在规则表（rules.economyLedger.offerDefaultMinutes），不设业务上限。
//   续期（renewOffer / offer.renew）只许原挂单人、人在摊前、做得了主、货仍交得出，而且只续摆着的单：议价串里当面说的话不能续（免得把对方无限锁在一串里）。
// 当面（收口五）：应单、还价的双方此刻都得做得了主、腾得出手（requireFree：清醒、手上没有正做着的事；站着等不是活动）；当面说的话对方说完才听得到（hearAt），
//   听到之前接不了、还不了（玩家与居民同一处核，requireAcceptable / requireAnswerable）；对方正跟别人当面谈着时不插话，本人正跟别人当面谈着时也不另开话头（两头同一处判，talkingWith）。
//   人离了场（走开、睡着、昏过去）即收摊：撤掉他名下未结的要约，别人冲他说出、他还没答的话也一并收掉（leaveOffers，lifecycle/terminate.mjs#notifyAway）。
// 菜单入口（PLAY1 买卖入口）：offersInView / offerHere / payingAccount 是只读派生，供动作候选、视图与付款账户读数；本人此刻看得见哪些要约归此处投影（social/observer.mjs#offersKnown）；
// offer.post 可给 wantResource 代替 wantTo（写者取已有随身同资源账户或开新批次），offer.accept 写者先核付款腿付不付得出、给可读拒因。三个规则函数的成交语义不变。
// 还价（线 7 双边议价，总纲 6.3 第 2 条；李白 12-07 方案 A）：counterOffer 对一张此刻作数、对本人摆着的要约当面回一张定向给它挂单方的新要约（replyTo 指被回的那张，thread 指这一串的头一张），
//   要的仍是对方摆出来的那种货，数量、拿什么换都可改（钱、以物易物同构）；被回的若本是定向给本人的（串里对方上一句）即标 countered 收起。接受 = acceptOffer，走开 = cancelOffer 撤自己那句或任它到期。
//   一人同一时刻只谈一串（同一时刻只能跟一个人当面说话）；每句话耗真实的说话时长（rules.economyLedger.bargainTurnMinutes），对方说完这句才听得到（hearAt），听到后到期前答话。
//   串里谁说了什么只记在本账簿（replyTo / thread 链），不另设状态；中途的还价不是挂给大家的单，不进比价读口（social/observer.mjs#priceBeliefs）。
// 要约账簿 tradeOffers（唯一写者本文件，state-owners.d/economy.json）：tradeOffers.offers 只放未结的单；过期的 open 要约在下一次写入时标 expired，
// 已终结（filled / cancelled / expired / countered）的移到 tradeOffersClosed.<要约代号>（一条一次写入，不整本复制），按成交记录同一观测窗口（rules.valuation.tradeWindowMinutes）在终结后滚动清掉；串里的还价在那一串收场（头一张已终结、串里没有还作数的话）时随即清掉（见 writeBook）。挂单者终止时他的未结单自动撤销。
import { KernelError } from '../../kernel/errors.mjs';
import { readPath, writePath, deleteMatch, kindOfEntity } from '../../kernel/storage.mjs';
import { stateIndex, stateMemo } from '../../kernel/memo.mjs';
import { isBusy } from '../../kernel/transaction.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { minuteMemo } from '../time_env/calendar.mjs';
import { ruleValue } from '../load/registry.mjs';
import { controlledByPlayer } from '../social/control.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { registerTerminationCleanup, registerAwayHandler } from '../lifecycle/terminate.mjs';
import { awake } from '../body/action-capacity.mjs';
import { LEDGER, parseAccount, isSpendable, isPiece, lotFor, inHand, vocabEntry, FAM, requireTradable, carriedNow, physicalItemOf, qtyOf, readQty } from './ledger.mjs';
import { bilateralTrade, meetingPlace, tradeWindow, whereOf, requireCommandable, receivingAccount, onTheRoad, requireHandOver, requireInHand, requireLooseLot, requireRoomToReceive, hasBody, LEG_WHY } from './trade.mjs';
import { offersKnown } from '../social/observer.mjs';

const STATUS = Object.freeze({ open: 'open', filled: 'filled', cancelled: 'cancelled', expired: 'expired', countered: 'countered' });
const refuse = (/** @type {string} */ why, /** @type {Record<string, string | number>} */ facts = {}) => new KernelError('E-ACT-PRECONDITION', facts, why);
const param = (/** @type {string} */ why) => new KernelError('E-EFF-PARAM', {}, why);
const isQty = (/** @type {unknown} */ v) => (qtyOf(v) ?? 0n) > 0n;

/** 要约读写用到的 engine 字段。 @typedef {import('./trade.mjs').TradeEngine} OfferEngine */
/** 一条要约（内存形；账簿里 qty 记十进制串，只经 decode / encode 互换）。
 * @typedef {{id: string, seq: number, maker: string, counterparty: string | null, place: string | null,
 *   give: {account: string, resource: string, qty: bigint}, want: {toAccount: string, resource: string, qty: bigint},
 *   createdAtMinute: number, expiresAtMinute: number, closedAtMinute: number | null, status: string, replyTo: string | null, thread: string | null}} Offer */
/** 要约账簿（struct:tradeOffers）。 @typedef {{next: number, offers: Offer[]}} OfferBook */

/** 账簿行 → 内存形（账簿里两腿 qty 记十进制串）。 @param {object} row @returns {Offer} */
const decode = (row) => { const o = Object(row); return { ...o, give: { ...o.give, qty: readQty(o.give.qty, `offer ${o.id}`) }, want: { ...o.want, qty: readQty(o.want.qty, `offer ${o.id}`) } }; };
/** 内存形 → 账簿行。 @param {Offer} o */
const encode = (o) => Object({ ...o, give: { ...o.give, qty: String(o.give.qty) }, want: { ...o.want, qty: String(o.want.qty) } });

/** 账簿里的未结要约（内存形，按序号；账簿没变就只解一次）。只读。 @param {OfferEngine} engine @param {object} state @returns {readonly Offer[]} */
export function openBook(engine, state) {
  return stateMemo(state, engine, [OPEN_BOOK], () => Object.freeze(bookOf(engine, state).offers.map(decode)), OPEN_BOOK_INPUTS);
}
const OPEN_BOOK = 'rules/economy/offers.mjs#openBook';
const OPEN_BOOK_INPUTS = Object.freeze([Object.freeze(['tradeOffers'])]);

/** 要约在 at 这一分钟还作数：open 且未到期（到期分钟严格晚于 at；每张单都有到期时刻，没有不过期的单）。应单、对账、做工、菜单与知情各处同一处判。 @param {Offer} o @param {number} at @returns {boolean} */
export const isLive = (o, at) => o.status === STATUS.open && o.expiresAtMinute > at;

/** 账簿里 at 这一分钟还作数的要约（按序号）。只读；账簿没变、同一分钟只筛一次。 @param {OfferEngine} engine @param {object} state @param {number} at @returns {readonly Offer[]} */
export const liveOffers = (engine, state, at) => liveIndex(engine, state, at).all;

/**
 * at 这一分钟还作数的要约，另按挂单人、挂单地点分好（各组按序号）；replies 是串里的还价（replyTo 非空），
 * inTalk 是此刻正在当面议价的人（作数还价的说话人与听话人）。只读；账簿没变、同一分钟只建一次。
 * 一个人站在某处看得见哪些单、哪些作数，不在这里判，只经此处投影（social/observer.mjs#perceive、offersStanding）。
 * @param {OfferEngine} engine @param {object} state @param {number} at
 * @returns {{all: readonly Offer[], byMaker: ReadonlyMap<string, readonly Offer[]>, byPlace: ReadonlyMap<string, readonly Offer[]>, inTalk: ReadonlySet<string>, replies: readonly Offer[]}}
 */
export function liveIndex(engine, state, at) {
  return minuteMemo(engine, state, [LIVE_MEMO], at, () => {
    const all = Object.freeze(openBook(engine, state).filter((o) => isLive(o, at)));
    /** @type {Map<string, Offer[]>} */
    const byMaker = new Map();
    /** @type {Map<string, Offer[]>} */
    const byPlace = new Map();
    /** @type {Set<string>} */
    const inTalk = new Set();
    for (const o of all) {
      byMaker.set(o.maker, [...(byMaker.get(o.maker) ?? []), o]);
      if (o.place !== null) byPlace.set(o.place, [...(byPlace.get(o.place) ?? []), o]);
      if (o.replyTo !== null) {
        inTalk.add(o.maker);
        if (o.counterparty !== null) inTalk.add(o.counterparty);
      }
    }
    return { all, byMaker, byPlace, inTalk, replies: Object.freeze(all.filter((o) => o.replyTo !== null)) };
  }, OPEN_BOOK_INPUTS);
}
const LIVE_MEMO = 'rules/economy/offers.mjs#liveIndex';

/** 要约账簿原行（没写过即空）。只读。 @param {OfferEngine} engine @param {object} state @returns {Readonly<OfferBook>} */
function bookOf(engine, state) {
  const v = Object(readPath(state, engine.P.tradeOffers()));
  return { next: Number.isSafeInteger(v.next) ? v.next : 0, offers: Array.isArray(v.offers) ? v.offers : [] };
}

/**
 * 按此刻整理账簿后写回：到期仍 open 的标 expired（终结时刻取到期时刻）；终结已出观测窗口的清掉；patch 换掉或追加要约。
 * @param {OfferEngine} engine @param {object} state @param {OfferBook} book @param {Offer} changed @param {unknown} tx
 */
function writeBook(engine, state, book, changed, tx) {
  const patch = encode(changed);
  const now = clockMinute(engine, state);
  const from = now - tradeWindow(engine);
  const replaced = book.offers.some((o) => o.id === patch.id);
  const all = (replaced ? book.offers.map((o) => (o.id === patch.id ? patch : o)) : [...book.offers, patch])
    .map((o) => (o.status === STATUS.open && o.expiresAtMinute <= now ? { ...o, status: STATUS.expired, closedAtMinute: o.expiresAtMinute } : o));
  // 账簿里的行只经本函数整行替换、从不原地改，没动过的行照原对象写回；只复制交回给调用方的这一张。
  const copy = (/** @type {Offer} */ o) => ({ ...o, give: { ...o.give }, want: { ...o.want } });
  writePath(state, engine.P.tradeOffers(), { next: replaced ? book.next : book.next + 1, offers: all.filter((o) => o.status === STATUS.open).map((o) => (o.id === patch.id ? copy(o) : o)) }, tx);
  // 还价收场即清（李白 12-10）：一串的头一张已终结、串里也没有还作数的话，这一串没谈成的还价（过期、被还掉、撤回）再没有生产读者（priceBeliefs 不收还价；
  // lastSaid / lastWords / talkStart 只读头一张还摆着或还在谈的串），不留到观测窗口才清，免得长局存档与内存膨胀。
  // 谈成了的那句（filled）是成交凭据（与 tradeLog 的成交一一对应），同摆出来的单（头一张）一样留满观测窗口。
  const alive = new Set(all.filter((o) => o.status === STATUS.open).map((o) => o.thread ?? o.id));
  const over = (/** @type {Offer} */ o) => o.status !== STATUS.filled && !alive.has(o.thread ?? o.id);
  for (const o of all) {
    if (o.status !== STATUS.open && Number(o.closedAtMinute) > from && !(o.replyTo !== null && over(o))) writePath(state, engine.P.tradeOffersClosed(o.id), copy(o), tx);
  }
  const ended = new Set(all.filter((o) => o.status !== STATUS.open && !alive.has(o.thread ?? o.id)).map((o) => o.thread ?? o.id));
  for (const thread of ended) {
    for (const id of [...(threadIndex(engine, state).ids.get(thread) ?? [])]) {
      if (Object(readPath(state, engine.P.tradeOffersClosed(id))).status === STATUS.filled) continue;
      const path = engine.P.tradeOffersClosed(id);
      deleteMatch(engine, state, path.pattern, path.segs, tx);
    }
  }
  for (const id of endedBy(engine, state, from)) {
    const path = engine.P.tradeOffersClosed(id);
    deleteMatch(engine, state, path.pattern, path.segs, tx);
  }
}

/** 已终结要约按终结分钟排好的派生索引（不进存档，可随时从 state 重建）。 @typedef {{end: Map<string, number>, at: Map<number, Set<string>>, order: number[]}} ClosedIndex */

/** 在索引里记下（end 为 undefined 即去掉）一张。 @param {ClosedIndex} index @param {string} id @param {number | undefined} end */
function setEnd(index, id, end) {
  const had = index.end.get(id);
  if (had === end) return;
  if (had !== undefined) { index.at.get(had)?.delete(id); index.end.delete(id); }
  if (end === undefined) return;
  index.end.set(id, end);
  const ids = index.at.get(end);
  if (ids !== undefined) { ids.add(id); return; }
  index.at.set(end, new Set([id]));
  // 终结时刻几乎总是往后走：从尾部找插入处。
  let i = index.order.length;
  while (i > 0 && index.order[i - 1] > end) i -= 1;
  index.order.splice(i, 0, end);
}

/** 终结时刻不晚于 from 的已终结要约代号（只看最早的那几个分钟，不扫全部）。 @param {OfferEngine} engine @param {object} state @param {number} from @returns {string[]} */
function endedBy(engine, state, from) {
  const end = (/** @type {string} */ id) => {
    const v = readPath(state, engine.P.tradeOffersClosed(id));
    return v === undefined ? undefined : Number(Object(v).closedAtMinute);
  };
  const index = stateIndex(state, CLOSED_ENDS, 'tradeOffersClosed', () => {
    /** @type {ClosedIndex} */
    const built = { end: new Map(), at: new Map(), order: [] };
    for (const id of Object.keys(Object(Reflect.get(state, 'tradeOffersClosed')))) setEnd(built, id, end(id));
    return built;
  }, (built, id) => setEnd(built, id, end(id)));
  // 清空了的分钟从头上摘掉。
  while (index.order.length > 0 && index.at.get(index.order[0])?.size === 0) { index.at.delete(index.order[0]); index.order.shift(); }
  /** @type {string[]} */
  const out = [];
  for (let i = 0; i < index.order.length && index.order[i] <= from; i += 1) out.push(...(index.at.get(index.order[i]) ?? []));
  return out.sort();
}
const CLOSED_ENDS = 'rules/economy/offers.mjs#closedEnds';

/** 已终结的还价按所在串分好的派生索引（不进存档，可随时从 state 重建）：串 → 代号集，代号 → 串。 @typedef {{ids: Map<string, Set<string>>, of: Map<string, string>}} ThreadIndex */

/** 在索引里记下（行没了即去掉）一张已终结要约。 @param {ThreadIndex} index @param {string} id @param {unknown} row */
function fileThread(index, id, row) {
  const had = index.of.get(id);
  if (had !== undefined) { index.ids.get(had)?.delete(id); index.of.delete(id); }
  const thread = row === undefined ? null : Object(row).thread;
  if (typeof thread !== 'string') return;
  index.of.set(id, thread);
  index.ids.set(thread, (index.ids.get(thread) ?? new Set()).add(id));
}

/**
 * 一串里的全部还价（作数的在账簿里，已终结的经串索引直读分键，不绕 findOffer 扫账簿），按序号。只沿账簿派生，不另记。
 * @param {OfferEngine} engine @param {object} state @param {string} thread @returns {Offer[]}
 */
function threadWords(engine, state, thread) {
  const open = openReplies(engine, state).get(thread) ?? [];
  const closed = [...(threadIndex(engine, state).ids.get(thread) ?? [])].flatMap((id) => {
    const row = readPath(state, engine.P.tradeOffersClosed(id));
    return row === undefined ? [] : [decode(row)];
  });
  return [...open, ...closed].sort((x, y) => x.seq - y.seq);
}

/**
 * 账簿里未结的还价按所在串分好（各串按序号；到期了、还没被下一次写入标成 expired 的也在内）。只读；账簿没变只分一次，问一串不必扫整本账簿。
 * @param {OfferEngine} engine @param {object} state @returns {ReadonlyMap<string, readonly Offer[]>}
 */
function openReplies(engine, state) {
  return stateMemo(state, engine, [OPEN_REPLIES], () => {
    /** @type {Map<string, Offer[]>} */
    const by = new Map();
    for (const o of openBook(engine, state)) {
      if (o.thread === null) continue;
      const said = by.get(o.thread);
      if (said === undefined) by.set(o.thread, [o]); else said.push(o);
    }
    return by;
  }, OPEN_BOOK_INPUTS);
}
const OPEN_REPLIES = 'rules/economy/offers.mjs#openReplies';

/**
 * who 在这一串里说过的最后一句（作数的或已终结的，按序号最大；没有即 null）。开谈前问它，本人撤回的、对方还过话的那句仍算本人上一句，
 * 再开口只能朝对方挪（trade-mind.mjs#haggle），不对同一张单原价反复开口；这一句是本人撤回的（cancelled）还是对方还过的（countered），开谈时据此接着谈（trade-mind.mjs#opening）。
 * @param {OfferEngine} engine @param {object} state @param {string} thread @param {string} who @returns {Offer | null}
 */
export function lastSaid(engine, state, thread, who) {
  return threadWords(engine, state, thread).filter((o) => o.maker === who).at(-1) ?? null;
}

/**
 * who 对这一串的话头还在不在：本人在这一串里的最后一句是本人自己撤回的（cancelled：自己中断，回头再说），或对方还过的（countered：对方答过话后走开）。
 * 没说过、还在等答话、对方没答任它过期、已谈成的都不算。开谈前问它（trade-mind.mjs#opening）：话头还在的单接着谈，不当作被晾过的单。
 * @param {OfferEngine} engine @param {object} state @param {string} thread @param {string} who @returns {boolean}
 */
export function talkPaused(engine, state, thread, who) {
  const last = lastSaid(engine, state, thread, who);
  return last !== null && (last.status === STATUS.cancelled || last.status === STATUS.countered);
}

/**
 * who 在这一串里头一回开口或被搭话的时刻（本人说的、或对本人说且本人已经听完的还价里最早的那句；没有即 null）。还没听完的话本人不知道，不算。
 * 让步的「已谈分钟」从这里起算（李白 12-10 裁定甲）：谈崩走开、过一阵对同一张单再开口，前面谈过的时间照算，不归零。
 * @param {OfferEngine} engine @param {object} state @param {string} thread @param {string} who @returns {number | null}
 */
export function talkBegan(engine, state, thread, who) {
  const now = clockMinute(engine, state);
  return threadWords(engine, state, thread).find((o) => o.maker === who || (o.counterparty === who && hearAt(engine, o) <= now))?.createdAtMinute ?? null;
}
const THREAD_INDEX = 'rules/economy/offers.mjs#threadIndex';

/** 已终结还价的串索引（不进存档；只在取用时按 tradeOffersClosed 改好）。 @param {OfferEngine} engine @param {object} state @returns {ThreadIndex} */
function threadIndex(engine, state) {
  return stateIndex(state, THREAD_INDEX, 'tradeOffersClosed', () => {
    /** @type {ThreadIndex} */
    const built = { ids: new Map(), of: new Map() };
    for (const id of Object.keys(Object(Reflect.get(state, 'tradeOffersClosed')))) fileThread(built, id, readPath(state, engine.P.tradeOffersClosed(id)));
    return built;
  }, (built, id) => fileThread(built, id, readPath(state, engine.P.tradeOffersClosed(id))));
}

/** 按代号找要约：未结的在账簿里，已终结的按代号分键；没有即 undefined。 @param {OfferEngine} engine @param {object} state @param {unknown} id @returns {Offer | undefined} */
function findOffer(engine, state, id) {
  const open = bookOf(engine, state).offers.find((o) => o.id === id);
  // 只认已终结分键里实有的代号（别的值一概当没有这张单），代号长什么样只由 postOffer 定。
  if (open !== undefined) return decode(open);
  if (typeof id !== 'string' || !Object.hasOwn(Object(Reflect.get(state, 'tradeOffersClosed')), id)) return undefined;
  const done = readPath(state, engine.P.tradeOffersClosed(id));
  return done === undefined ? undefined : decode(done);
}

/** 按 id 找要约（没有即 E-EFF-PARAM）。 @param {OfferEngine} engine @param {object} state @param {unknown} id @returns {Offer} */
function offerOf(engine, state, id) {
  const o = findOffer(engine, state, id);
  if (o === undefined) throw param(`offer ${JSON.stringify(id)}: no such offer`);
  return o;
}

/** 要约此刻还能不能应：open 且未到期。 @param {OfferEngine} engine @param {object} state @param {Offer} o */
function requireOpen(engine, state, o) {
  if (isLive(o, clockMinute(engine, state))) return;
  throw refuse(o.status === STATUS.open ? `offer ${o.id} expired at minute ${o.expiresAtMinute}` : `offer ${o.id} is ${o.status}`);
}

/**
 * kernelApi postOffer：挂一条要约。args = {from, qty, wantTo, wantQty, expiresAtMinute, counterparty?}；挂单方 = from 的持有人。
 * 核：数量为正整数；from 可支配、此刻余额够 qty 且交得了手（trade.mjs#requireHandOver；不扣、不锁）；wantTo 是挂单方自己的可支配账户（可尚未开户，成交时开）、资源不同于 from；
 * 定向对象须是已有实体且不是挂单方；到期时刻必给，须是晚于此刻的整数分钟（没有不过期的单：null、省略一律 E-EFF-PARAM）。地点取挂单方此刻所在地。返回写下的要约。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} args @param {unknown} tx @returns {Offer}
 */
export function postOffer(engine, state, args, tx) {
  return postRow(engine, state, args, ROOT, tx);
}

/** 挂单头一张（不回任何人）。 */
const ROOT = Object.freeze({ replyTo: null, thread: null });

/**
 * 出物账户里的货与求的那种资源是不是两样东西（「一张单两头不能是同一种货」只此一处判：挂单与还价的预核 requirePostable、菜单里求物随出物联动、还价出物随所选的单联动同用）。
 * @param {OfferEngine} engine @param {string} account 出物账户串 @param {string} resource 求的资源 @returns {boolean}
 */
export const differs = (engine, account, resource) => parseAccount(engine, account).resource !== resource;

/**
 * 这种资源能不能在持有人之间换主（ledger.mjs#requireTradable 的是非问法，同一张转让性表；挂单预核 requirePostable 核的就是它）。
 * 菜单里挂单想要的货候选据此不列换不了主的资源（绑定在发行者身上的、转让条件还没建的），免得列出来一点就被拒。
 * @param {OfferEngine} engine @param {string} resource @returns {boolean}
 */
export function tradable(engine, resource) {
  try {
    requireTradable(engine, resource);
    return true;
  } catch (e) {
    if (e instanceof KernelError && UNTRADABLE.includes(e.code)) return false;
    throw e;
  }
}
const UNTRADABLE = Object.freeze(['E-LEDGER-TRANSFER-RESTRICTED', 'E-ACT-WRITER-NOT-READY']);

/**
 * 这一户里的货是不是不挂持有边、可以当面转手的（散货，或没有被随身、穿戴、装进容器的逐件物；trade.mjs#requireLooseLot 的是非问法，同一处判）。
 * 菜单的挂单、还价出物候选据此不列眼下根本转不了手的逐件物（阶段性简化见 trade.mjs#requireHandOver）。
 * @param {OfferEngine} engine @param {object} state @param {string} account @returns {boolean}
 */
export function looseLot(engine, state, account) {
  return refusalOf(() => requireLooseLot(engine, state, parseAccount(engine, account), account)) === null;
}

/**
 * 跑一遍纯读预核，把「此刻做不了」（E-ACT-PRECONDITION）答成拒收的码与事实，过了即 null；别的错照抛。
 * 挂单视野的不可成交原因、居民应单前的是非预判（deliverable）、候选筛选的是非问法同用这一处，不各接各的。
 * @param {() => void} check @returns {Readonly<{code: string, facts: Readonly<Record<string, null | boolean | number | string>>}> | null}
 */
function refusalOf(check) {
  try {
    check();
    return null;
  } catch (e) {
    if (e instanceof KernelError && e.code === 'E-ACT-PRECONDITION') return Object.freeze({ code: e.code, facts: e.fields });
    throw e;
  }
}

/**
 * 一张单此刻挂不挂得出（纯读预核，不能即抛、带给玩家看的拒因）：数量为正整数；出物账户可支配；两头不是同一种货（differs）、都可交易；
 * 挂单人此刻做得了主（requireAble：昏着、睡着的人开不了口，E-ACT-CAPACITY，同各写者开工先判清醒；玩家与居民同一条）；出物那一腿此刻交得出（requireLeg）。
 * 求的货自己此刻收不收得下，挂单时不拒（求物槽声明了 alike：想要哪种货不影响挂不挂得出；单可以先摆着，拿了容器回来就成）——但一挂出就由同一判法标出来：
 * 挂单方那一头（requireDeliverable → requireSide）收不下时，挂单人自己与旁人的挂单视野都带 makerCannot，居民看眼前作数的单里没有它，别人应单被拒（why_maker_no_container；装水的容器正是单上要交出去的即 why_maker_container_given_away），不是静默的死单。
 * 「挂得出」只此一处核：挂单与还价的落账（postRow）、玩家写者的解析期与写入期、菜单候选的准入试解析同用——菜单上能点的挂单，写者不会到写入时才拒。
 * 求物只给资源代号：收货进挂单方的哪一户到写入时才定（账本唯一入账点），那一户的核对留在 postRow。
 * @param {OfferEngine} engine @param {object} state @param {{from: unknown, qty: unknown, wantResource: unknown, wantQty: unknown}} q
 */
export function requirePostable(engine, state, q) {
  if (!isQty(q.qty) || !isQty(q.wantQty)) throw param('postOffer: qty and wantQty must be positive safe integers');
  const fromText = String(q.from);
  const wanted = String(q.wantResource);
  const give = parseAccount(engine, fromText);
  if (!isSpendable(engine, give.purpose)) throw new KernelError('E-LEDGER-TRANSFER-RESTRICTED', {}, `postOffer: ${fromText} is set aside (${give.purpose})`);
  if (!differs(engine, fromText, wanted)) throw param('postOffer: an offer must exchange different resources');
  for (const resource of [give.resource, wanted]) requireTradable(engine, resource);
  requireAble(engine, state, give.holder, false);
  requireLeg(engine, state, fromText, BigInt(String(q.qty)));
}

/**
 * 挂一张要约（postOffer 与 counterOffer 同用，核法见 postOffer）；link 是它在串里的位置（头一张两项都是 null）。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} args @param {{replyTo: string | null, thread: string | null}} link @param {unknown} tx @returns {Offer}
 */
function postRow(engine, state, args, link, tx) {
  const fromText = String(args.from);
  const wantText = String(args.wantTo);
  const want = parseAccount(engine, wantText);
  requirePostable(engine, state, { from: fromText, qty: args.qty, wantResource: want.resource, wantQty: args.wantQty });
  const give = parseAccount(engine, fromText);
  const maker = give.holder;
  if (!isSpendable(engine, want.purpose)) throw new KernelError('E-LEDGER-TRANSFER-RESTRICTED', {}, `postOffer: ${wantText} is set aside (${want.purpose})`);
  if (want.holder !== maker) throw param(`postOffer: ${wantText} must belong to the maker ${maker}`);
  requireLooseLot(engine, state, want, wantText);
  const counterparty = args.counterparty === undefined || args.counterparty === null ? null : String(args.counterparty);
  if (counterparty !== null) {
    kindOfEntity(engine, state, counterparty);
    if (counterparty === maker) throw param('postOffer: an offer cannot be directed at its maker');
  }
  const now = clockMinute(engine, state);
  const expires = args.expiresAtMinute;
  if (!Number.isSafeInteger(expires) || Number(expires) <= now) throw param('postOffer: expiresAtMinute is required and must be an integer minute after now (no offer stands forever)');
  const book = bookOf(engine, state);
  /** @type {Offer} */
  const offer = {
    id: `offer_${book.next}`,
    seq: book.next,
    maker,
    counterparty,
    place: whereOf(engine, state, maker)?.[0] ?? null,
    give: { account: fromText, resource: give.resource, qty: BigInt(String(args.qty)) },
    want: { toAccount: wantText, resource: want.resource, qty: BigInt(String(args.wantQty)) },
    createdAtMinute: now,
    expiresAtMinute: Number(expires),
    closedAtMinute: null,
    status: STATUS.open,
    replyTo: link.replyTo,
    thread: link.thread,
  };
  writeBook(engine, state, book, offer, tx);
  return offer;
}

/** 一句话说完要几分钟（rules.economyLedger.bargainTurnMinutes，登记声明核正整数）。 @param {OfferEngine} engine @returns {number} */
export function turnMinutes(engine) {
  return Number(ruleValue(engine.docData, LEDGER, TURN_KEY));
}
const TURN_KEY = 'bargainTurnMinutes';

/** 这一句还价对方什么时候听完（说话的人从挂出那一刻说起，说完一句话的时长）。 @param {OfferEngine} engine @param {Offer} o @returns {number} */
export const hearAt = (engine, o) => o.createdAtMinute + turnMinutes(engine);

/**
 * 这句当面说的话，听的人在 at 这一分钟听到了没有：说完了（hearAt）、听的人就站在说话的那一处、说话的人也还在跟前（当面的话只有当面才听得到）。
 * 「听到了没有」全书只此一处判：此处投影里眼前的还价（social/observer.mjs#perceive）、等待被新还价收住（newWordsFor）、叫醒被还价的居民（counterHeard）同读它；
 * 应单与还价的预核（requireAcceptable / requireAnswerable）核的是同一个时刻（hearAt），人在不在跟前另带各自的拒因。摆着的单（replyTo 为 null）不是谁对谁说的话，恒为假。
 * @param {OfferEngine} engine @param {object} state @param {Offer} o @param {number} at @returns {boolean}
 */
export const heardBy = (engine, state, o, at) => o.replyTo !== null && o.counterparty !== null && hearAt(engine, o) <= at && offerHere(engine, state, o.counterparty, o) && makerPresent(engine, state, o);

/** 摆一张单的缺省时长（分钟；rules.economyLedger.offerDefaultMinutes，登记声明核正整数）：界面预填与居民没有下一次拿主意时刻时用，只是建议值，不是上限。 @param {OfferEngine} engine @returns {number} */
export function defaultMinutes(engine) {
  return Number(ruleValue(engine.docData, LEDGER, DEFAULT_KEY));
}
const DEFAULT_KEY = 'offerDefaultMinutes';

/**
 * 从 from 这一分钟起再过 minutes 分钟是哪一分钟（玩家的挂单从此刻起算，续期从原到期时刻起算）：minutes 须是正整数（E-EFF-PARAM）；
 * 加出来的时刻超出时钟数得到的范围（安全整数）不是参数坏了，是这个日子历法上数不到——带原因拒（why_beyond_reckoning），槽位不另设业务上限。
 * @param {number} from @param {unknown} minutes @returns {number}
 */
function minuteAfter(from, minutes) {
  if (!Number.isSafeInteger(minutes) || Number(minutes) < 1) throw param('offer: minutes must be a positive integer');
  const till = from + Number(minutes);
  if (!Number.isSafeInteger(till)) throw refuse(`offer: ${String(minutes)} minutes from ${from} is beyond what the calendar can count`, { reason: 'why_beyond_reckoning' });
  return till;
}

/** 要约所在的那一串的头一张代号（头一张就是它自己）。 @param {Offer} o @returns {string} */
export const threadOf = (o) => o.thread ?? o.id;

/**
 * who 此刻挂着、还在等对方答的还价（作数、replyTo 非空）。一人同一时刻至多一串（counterOffer 核），所以至多一张；没有即 null。
 * @param {OfferEngine} engine @param {object} state @param {string} who @param {number} at @returns {Offer | null}
 */
export function pendingCounter(engine, state, who, at) {
  return liveIndex(engine, state, at).replies.find((o) => o.maker === who) ?? null;
}

/**
 * at 这一分钟已经听到（heardBy：说完了、听的人与说话的人都在那一处）、还没过期、定向给某人的还价（等着这人答话），按序号。调度据此叫醒被还价的人（act/mind.mjs#decidersAt），不另记状态；
 * 被叫醒的人拿主意时只认自己眼前的（social/observer.mjs#perceive），不读这里。
 * @param {OfferEngine} engine @param {object} state @param {number} at @returns {readonly Offer[]}
 */
export const counterHeard = (engine, state, at) => liveIndex(engine, state, at).replies.filter((o) => heardBy(engine, state, o, at));

/** 还价的原语代号（offer 写者的 ops 之一）。等待被新还价收住时，停表的原因按它在动作目录里找显示得出的那个动作（act/resolve.mjs）。 */
export const COUNTER_OP = 'offer.counter';

/**
 * 「从此刻起有没有新传到 who 耳朵里的还价」的只读判据（李白 12-11 裁定 r6）：记下此刻已经听到、定向给 who 的还价，之后只认不在其中的；
 * 所以同一句还价只打断一回，听到了不理、接着再等，不会立刻又被它打断。等时间过去的意图据此提前收住（act/resolve.mjs；推进按它停在听到的那一分钟，kernel/scheduler.mjs#advance）。
 * @param {OfferEngine} engine @param {object} state @param {string} who @returns {(state: object, at: number) => boolean}
 */
export function newWordsFor(engine, state, who) {
  const heard = (/** @type {object} */ st, /** @type {number} */ at) => counterHeard(engine, st, at).filter((o) => o.counterparty === who);
  const seen = new Set(heard(state, clockMinute(engine, state)).map((o) => o.id));
  return (st, at) => heard(st, at).some((o) => !seen.has(o.id));
}

/**
 * 定向给 listens 认的人、还没听完的还价里最早什么时候听完（严格晚于 at）；没有即 null。决策层据此排下一次拿主意的时刻（act/mind.mjs#nextDecisionAt）。
 * @param {OfferEngine} engine @param {object} state @param {number} at @param {(who: string) => boolean} listens @returns {number | null}
 */
export function nextHearing(engine, state, at, listens) {
  const times = liveIndex(engine, state, at).replies.filter((o) => o.counterparty !== null && listens(o.counterparty)).map((o) => hearAt(engine, o)).filter((m) => m > at);
  return times.length === 0 ? null : Math.min(...times);
}

/**
 * kernelApi counterOffer：当面还价（见文件头「还价」）。args = {offer, from, qty, wantTo, wantQty}；还价人 = from 的持有人。
 * 核：被回的那张此刻作数、不是本人挂的、公开或定向给本人；双方此刻都在那张单的挂单处；wantTo 要的就是那张单交出的那种货；本人没有别的串还在等答话，
 * 也没有这一串里已说出、对方还没答的话（一句一句来）。新要约定向给被回的挂单人，到期 = 对方听完这句再说完一句的时刻；被回的若本是定向给本人的即标 countered。返回新要约。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} args @param {unknown} tx @returns {Offer}
 */
export function counterOffer(engine, state, args, tx) {
  const o = requireAnswerable(engine, state, args);
  const by = parseAccount(engine, String(args.from)).holder;
  if (parseAccount(engine, String(args.wantTo)).resource !== o.give.resource) throw param(`counterOffer: an answer to ${o.id} must ask for ${o.give.resource}`);
  const now = clockMinute(engine, state);
  const turn = turnMinutes(engine);
  const made = postRow(engine, state, { ...args, counterparty: o.maker, expiresAtMinute: now + turn + turn }, { replyTo: o.id, thread: threadOf(o) }, tx);
  if (o.counterparty === by) writeBook(engine, state, bookOf(engine, state), { ...o, status: STATUS.countered, closedAtMinute: now }, tx);
  return made;
}

/**
 * who 与这张单的挂单人此刻是不是当面（不是即抛，带拒因）：单有挂单处、who 就站在那一处（why_not_same_place），挂单人也还在摊前（why_maker_away）。
 * 还价与应单的预核同用这一处；没有地点的单谈不上当面，由调用方先分开。
 * @param {OfferEngine} engine @param {object} state @param {Offer} o @param {string} who
 */
function requireFacing(engine, state, o, who) {
  if (!offerHere(engine, state, who, o)) throw refuse(`${who} is not where ${o.id} stands (${o.place})`, { reason: 'why_not_same_place' });
  if (!makerPresent(engine, state, o)) throw refuse(`${o.maker} has left ${o.place}, ${o.id} cannot be dealt with now`, { reason: 'why_maker_away' });
}

/**
 * 这一句还价此刻说不说得出（纯读预核，不能即抛、带拒因；返回被回的那张单）：被回的那张此刻作数、不是本人挂的、公开或定向给本人；
 * 被回的若是对方当面说的话，得等他说完、本人听到了才答得了（requireHeard：不抢答）；双方此刻当面（requireFacing）、都做得了主也腾得出手（requireFree）；
 * 本人没有别的话还在等对方答（一句一句来）；本人与对方此刻都没在跟第三个人当面谈（talkingWith，两头同一处判：对方正谈着不插话，本人正谈着——别人冲本人说的话还作数、没答——也不撇下他另开话头）；拿出来的那一腿挂得出（requirePostable，要的就是那张单交出的那种货）。
 * 「还得了价」只此一处核：counterOffer 的落账（玩家与居民同一入口）、玩家写者的解析期与写入期、菜单候选的准入试解析同用。不要求对方此刻满量交得出——货不够正可以还个少的数。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} q {offer, from, qty, wantQty} @returns {Offer}
 */
export function requireAnswerable(engine, state, q) {
  const o = offerOf(engine, state, q.offer);
  requireOpen(engine, state, o);
  const by = parseAccount(engine, String(q.from)).holder;
  if (by === o.maker) throw param(`counterOffer: ${by} cannot answer its own ${o.id}`);
  if (o.counterparty !== null && o.counterparty !== by) throw refuse(`counterOffer: ${o.id} is directed at ${o.counterparty}, not ${by}`);
  const now = clockMinute(engine, state);
  requireHeard(engine, o, now);
  requireFacing(engine, state, o, by);
  requireFree(engine, state, by, false);
  requireFree(engine, state, o.maker, true);
  const busy = pendingCounter(engine, state, by, now);
  if (busy !== null) throw refuse(`counterOffer: ${by} is still waiting for an answer to ${busy.id}`, { reason: 'why_awaiting_answer' });
  // 一人同一时刻只跟一个人当面谈，两头都核（同一处判 talkingWith）：本人正跟挂单人以外的人谈着（那人冲本人说的话还作数、本人没答），不能撇下他跟别人另开话头——
  // 接下那句、或等它过期（撤回）了才轮得到别人；回那个人自己的话不在此限。玩家与居民同一入口。
  // 拒因分两种，同读这一分钟作数的还价（liveIndex 的 replies，talkingWith 读的同一份）：两人之间已有本人说出、还没结的话，或那人冲本人说的话本人已经听完（hearAt）——
  // 本人知道自己正跟他谈着（why_in_talk）；只有那人刚开口、本人还没听完的那一句——眼前还看不到这句话（social/observer.mjs#perceive），只知道有人正冲自己开口（why_being_spoken_to）。
  const ownTalk = talkingWith(engine, state, by, now).find((x) => x !== o.maker);
  if (ownTalk !== undefined) {
    const known = liveIndex(engine, state, now).replies.some((w) => (w.maker === by && w.counterparty === ownTalk) || (w.maker === ownTalk && w.counterparty === by && hearAt(engine, w) <= now));
    throw refuse(`counterOffer: ${by} is talking face to face with ${ownTalk}, cannot open another talk with ${o.maker}`, { reason: known ? 'why_in_talk' : 'why_being_spoken_to' });
  }
  const third = talkingWith(engine, state, o.maker, now).find((x) => x !== by);
  if (third !== undefined) throw refuse(`counterOffer: ${o.maker} is talking face to face with ${third}, ${by} cannot cut in`, { reason: 'why_maker_in_talk' });
  requirePostable(engine, state, { from: q.from, qty: q.qty, wantResource: o.give.resource, wantQty: q.wantQty });
  return o;
}

/**
 * 对方当面说的这句话（replyTo 非空）在 at 这一分钟说完了没有：没说完的接不了、也还不了（不抢答；玩家与居民同一处核）。摆着的单不是谁正在说的话，不问。
 * @param {OfferEngine} engine @param {Offer} o @param {number} at
 */
function requireHeard(engine, o, at) {
  if (o.replyTo !== null && hearAt(engine, o) > at) throw refuse(`${o.id} is still being said (heard at minute ${hearAt(engine, o)})`, { reason: 'why_not_heard_yet' });
}

/**
 * who 此刻正在当面议价的对方（作数的还价里他说给谁、谁说给他；按代号排，没有即空）。一人同一时刻只跟一个人当面谈：
 * 还价的预核两头都据此核（requireAnswerable）：对方正跟别人谈着不许第三个人插话，本人正跟别人谈着不许另开话头；此处投影里「眼前谁正在谈」也读它（social/observer.mjs#perceive 的 talking）。
 * @param {OfferEngine} engine @param {object} state @param {string} who @param {number} at @returns {string[]}
 */
export function talkingWith(engine, state, who, at) {
  const { inTalk, replies } = liveIndex(engine, state, at);
  if (!inTalk.has(who)) return [];
  return [...new Set(replies.flatMap((o) => (o.maker === who && o.counterparty !== null ? [o.counterparty] : o.counterparty === who ? [o.maker] : [])))].sort();
}

/**
 * who 此刻做不做得了主（不能即抛）：有身体的人（trade.mjs#hasBody；组织、地点没有身体，不问）须清醒——就是内核打断活动、等待叫停用的那个谓词
 * （body/action-capacity.mjs#awake，装配层注入为 engine.ableNow）。theirs 为假是本人自己（续期的挂单人、应单的人、还价的人）：E-ACT-CAPACITY，与各写者开工先判清醒同码；
 * theirs 为真是别人摆着的单的挂单人：那是世界里的原因，E-ACT-PRECONDITION 带 why_maker_unable。
 * @param {OfferEngine} engine @param {object} state @param {string} who @param {boolean} theirs
 */
function requireAble(engine, state, who, theirs) {
  if (!hasBody(engine, state, who)) return;
  const able = awake(Object(engine), state, who);
  if (able.ok) return;
  if (theirs) throw refuse(`${who} cannot act on its own now (${able.reason})`, { reason: 'why_maker_unable' });
  throw new KernelError('E-ACT-CAPACITY', {}, `${who} is not awake (${able.reason})`);
}

/**
 * who 此刻做得了主、也腾得出手（不能即抛；当面成交、当面答话的双方都得过）：做得了主见 requireAble；腾得出手 = 手上没有正做着的事
 * （kernel/transaction.mjs#isBusy，全书唯一的正忙判法；站着等不是活动，等着的人照样可以应单、答话）。本人正忙是 E-ACT-BUSY（与内核拒新提案同码），
 * 别人摆着的单的挂单人正忙带 why_maker_busy。
 * @param {OfferEngine} engine @param {object} state @param {string} who @param {boolean} theirs
 */
function requireFree(engine, state, who, theirs) {
  requireAble(engine, state, who, theirs);
  if (!isBusy(engine, state, who)) return;
  if (theirs) throw refuse(`${who} is in the middle of something`, { reason: 'why_maker_busy' });
  throw new KernelError('E-ACT-BUSY', {}, `${who} is in the middle of something`);
}

/**
 * kernelApi cancelOffer：挂单方撤回自己仍 open 的要约（标 cancelled）。args = {offer, by}；by 不是挂单方即 E-ACT-PRECONDITION。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} args @param {unknown} tx @returns {Offer}
 */
export function cancelOffer(engine, state, args, tx) {
  const o = offerOf(engine, state, args.offer);
  if (args.by !== o.maker) throw refuse(`cancelOffer: only ${o.maker} can withdraw ${o.id}`);
  requireOpen(engine, state, o);
  const done = { ...o, status: STATUS.cancelled, closedAtMinute: clockMinute(engine, state) };
  writeBook(engine, state, bookOf(engine, state), done, tx);
  return done;
}

/** 挂单人此刻是不是还在挂单处（交割、续期、还价与比价读口 social/observer.mjs#priceBeliefs 同用这一处判）。 @param {OfferEngine} engine @param {object} state @param {Offer} o */
export const makerPresent = (engine, state, o) => (whereOf(engine, state, o.maker)?.[0] ?? null) === o.place;

/**
 * 这张单的出物此刻从哪一户交（只读）：单上记的账户串不改，用时解析（ledger.mjs#carriedNow）——散货只认（挂单人、资源、用途），实际账户是他此刻随身的那一户；
 * 挂单后合堆、放下又拿起换了户，单子照样交得了；货全放下了随身没有，照样交不出。交割、续期、应单前预判与居民对账（trade-mind.mjs）同用这一处。
 * @param {OfferEngine} engine @param {object} state @param {Offer} o @returns {string}
 */
export const giveLot = (engine, state, o) => carriedNow(engine, state, o.give.account);

/** 这张单的收货此刻进挂单人的哪一户（只读，同 giveLot 的解析；写入期交割另问唯一入账点）。 @param {OfferEngine} engine @param {object} state @param {Offer} o @returns {string} */
export const wantLot = (engine, state, o) => carriedNow(engine, state, o.want.toAccount);

/**
 * 一条腿此刻当面交不交得出 qty 件（不能即 E-ACT-PRECONDITION，带给玩家看的拒因）：先数这一户随身的够不够（trade.mjs#requireInHand：货放下了没拿起说「先拿起」，
 * 连同此地放着的仍不够说「数量不够」并带实有与所需），再核交不交得了手（trade.mjs#requireHandOver）。
 * 「一条腿拿不拿得出」只此一种核法：挂单（postRow）、续期（renewOffer）、应单前的预判（deliverable）与应单的两条腿（requireAcceptable）同用——挂单方、应单方，玩家、居民都是它。
 * 拒因键按这是谁的腿取（trade.mjs#LEG_WHY）：缺省是本人自己的腿；别人摆着的单上挂单方那一腿用 maker 那一套，应单的人看得出原因在摊主那头。
 * @param {OfferEngine} engine @param {object} state @param {string} text @param {bigint} qty @param {import('./trade.mjs').LegWhy} [why]
 */
function requireLeg(engine, state, text, qty, why = LEG_WHY.own) {
  requireInHand(engine, state, text, qty, why);
  requireHandOver(engine, state, text, qty, why);
}

/**
 * 一方在一笔交换里的那一头此刻成不成（纯读预核，不能即 E-ACT-PRECONDITION、带给玩家看的拒因）：交出的那一腿交得出（requireLeg），
 * 收进的那一腿交割之后收得下（trade.mjs#requireRoomToReceive：把交出的那一腿当「已经离手」算——拿自己仅有的空罐换水，罐一交出去水就没处装；与交割时逐腿再核同一个守卫、同一个数）。
 * 「一头成不成」只此一处核，挂单方、应单方，玩家、居民都是它：摆着的单上挂单方那一头（requireDeliverable：应单预核、挂单视野的 makerCannot——挂单人自己的单也标、
 * 居民看眼前的单作不作数）、应单方这一头（requireAcceptable 与挂单视野的 cannot）。挂单、还价、续期不在这里拒收不下（见 requirePostable），挂出之后由上面两头标出、拦住。
 * 拒因键按这是谁的那一头取（trade.mjs#LEG_WHY：缺省是本人自己；别人摆着的单上挂单方那一头用 maker 那一套）。
 * @param {OfferEngine} engine @param {object} state @param {{give: string, giveQty: bigint, takeResource: string, takeQty: bigint}} side give 是交出那一腿的账户串
 * @param {import('./trade.mjs').LegWhy} [why]
 */
function requireSide(engine, state, { give, giveQty, takeResource, takeQty }, why = LEG_WHY.own) {
  requireLeg(engine, state, give, giveQty, why);
  requireRoomToReceive(engine, state, parseAccount(engine, give).holder, takeResource, takeQty, why, { account: give, qty: giveQty });
}

/**
 * 要约此刻能不能当面交割（只读；requireDeliverable 的是非问法）：挂单人仍在挂单处、交实物时不在途、做得了主也腾得出手、出物那一腿此刻交得出。
 * 眼前的单作不作数（social/observer.mjs#offersStanding）问它；与应单的预核（requireAcceptable：玩家与居民同一入口 acceptOffer）同一处判。挂着的单子仍摆在那儿，「看得见」不受它限制。
 * @param {OfferEngine} engine @param {object} state @param {Offer} o @returns {boolean}
 */
export function deliverable(engine, state, o) {
  return refusalOf(() => requireDeliverable(engine, state, o)) === null;
}

/**
 * 挂单方这一头此刻交不交得出（不能即抛，带拒因；deliverable 是它的是非问法）：人还在摊前、交实物时不在途（都是 why_maker_away：人不在跟前），
 * 做得了主、腾得出手（requireFree：昏着、睡着的人成不了交，手上正忙的人顾不上；why_maker_unable / why_maker_busy），出物那一腿交得出（requireLeg，挂单方专用的拒因键 LEG_WHY.maker：
 * why_maker_not_enough / why_maker_put_down / why_maker_vessel_not_empty / why_maker_held_piece，数量事实原样带），
 * 他求的货交割之后他自己收得下（同在 requireSide：求的是要容器装的东西——如挂单买水——而他随身的容器装不下，why_maker_no_container；装它的容器正是他单上要交出去的，why_maker_container_given_away；与交割时逐腿再核同一个守卫）。
 * 眼前的单作不作数、应单的预核（requireAcceptable）与挂单视野标的「交不出」同用这一处；本人自己的腿（挂单、续期、应单付款）不经这里，用己方拒因。
 * @param {OfferEngine} engine @param {object} state @param {Offer} o
 */
function requireDeliverable(engine, state, o) {
  if (!makerPresent(engine, state, o)) throw refuse(`${o.maker} has left ${o.place}, ${o.id} cannot be dealt with now`, { reason: 'why_maker_away' });
  if (onTheRoad(engine, state, [o.give.resource, o.want.resource], [o.maker]) !== undefined) throw refuse(`${o.maker} is on the road, goods cannot change hands`, { reason: 'why_maker_away' });
  requireFree(engine, state, o.maker, true);
  requireSide(engine, state, { give: giveLot(engine, state, o), giveQty: o.give.qty, takeResource: o.want.resource, takeQty: o.want.qty }, LEG_WHY.maker);
}

/**
 * kernelApi renewOffer：原号续期。args = {offer, by, expiresAtMinute}：只把本人仍 open、未到期的要约的到期时刻往后延，账户、数量、地点、对象一概不动（改价改量只能撤旧挂新）。
 * 核法见 requireRenewable（玩家的 offer.renew 原语与居民对账同一入口）。已终结的单不复活。返回续期后的要约。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} args @param {unknown} tx @returns {Offer}
 */
export function renewOffer(engine, state, args, tx) {
  const o = requireRenewable(engine, state, args);
  const done = { ...o, expiresAtMinute: Number(args.expiresAtMinute) };
  writeBook(engine, state, bookOf(engine, state), done, tx);
  return done;
}

/**
 * 这张单此刻续不续得了（纯读预核，不能即抛、带拒因；返回那张单）：只许原挂单人（by）；单仍作数；是摆着的单——议价串里当面说的话不能续（why_word_not_renewable：
 * 一句话过了就过了，要接着谈就再说一句；续得了的话能把对方无限锁在一串里）；新到期是晚于旧到期、也晚于此刻的整数分钟；人仍在摊前（why_not_same_place）、
 * 做得了主（requireAble：昏着的人续不了；手上正忙不拦——一边干活一边看摊的人照样可以把牌子多摆一会儿）、出物那一腿仍交得出（requireLeg，己方拒因；求的货收不收得下同挂单，不在这里拒，由挂单视野标出）。
 * 「续不续得了」只此一处核：renewOffer 的落账、玩家写者的解析期与写入期、菜单候选的准入试解析同用。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} q {offer, by, expiresAtMinute} @returns {Offer}
 */
export function requireRenewable(engine, state, q) {
  const o = offerOf(engine, state, q.offer);
  if (q.by !== o.maker) throw refuse(`renewOffer: only ${o.maker} can renew ${o.id}`);
  requireOpen(engine, state, o);
  if (o.replyTo !== null) throw refuse(`renewOffer: ${o.id} is a word said face to face, it cannot be renewed`, { reason: 'why_word_not_renewable' });
  const expires = q.expiresAtMinute;
  if (!Number.isSafeInteger(expires) || Number(expires) <= o.expiresAtMinute || Number(expires) <= clockMinute(engine, state)) throw param('renewOffer: expiresAtMinute must be an integer minute after the current expiry and after now');
  if (!makerPresent(engine, state, o)) throw refuse(`renewOffer: ${o.maker} has left ${o.place}`, { reason: 'why_not_same_place' });
  requireAble(engine, state, o.maker, false);
  requireLeg(engine, state, giveLot(engine, state, o), o.give.qty);
  return o;
}

/**
 * kernelApi acceptOffer：应单。args = {offer, from}；应单方 = from 的持有人，from 须是 want.resource 的账户。
 * 先过应单的预核（requireAcceptable）：要约须 open、未到期；定向要约只认定向对象；当面说的话听到了才接得了；双方同处、做得了主、腾得出手；两条腿都交得出。两腿交 bilateralTrade 在 tx 里原子交割（挂单方 give.account → 应单方同键账户 give.qty；
 * from → want.toAccount want.qty；同处、可支配、余额非负、非同资源都由它核，并记成交）；有地点的要约须仍在原地成交。成功才标 filled。返回成交记录。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} args @param {unknown} tx
 */
export function acceptOffer(engine, state, args, tx) {
  // 应不应得成先在这里核全（requireAcceptable：玩家的原语与居民的决策同走这一入口，不留给交割时才由账本或位置报错）：单仍作数、对本人摆着、听到了、同处、双方做得了主腾得出手、两条腿都交得出。
  const o = requireAcceptable(engine, state, args);
  const fromText = String(args.from);
  const taker = parseAccount(engine, fromText).holder;
  // 通用撮合只核持有、余额、同处与在途；卖不卖、留不留够由挂单人自己的决策层管（trade-mind.mjs）。
  // 单上的两个账户串用时解析：出物从挂单方此刻随身的那一户交（giveLot）；收货照单上记的用途进他随身的那一批（唯一入账点；逐件物的键就是那一件）。
  const give = giveLot(engine, state, o);
  const want = parseAccount(engine, o.want.toAccount);
  const wantTo = isPiece(engine, o.want.toAccount) ? o.want.toAccount : lotFor(engine, state, { holder: o.maker, resource: want.resource, purpose: want.purpose, spot: null, into: wantLot(engine, state, o) }, tx).account;
  const record = bilateralTrade(engine, state, { legs: [
    { from: give, to: receivingAccount(engine, state, give, taker, tx), qty: o.give.qty },
    { from: fromText, to: wantTo, qty: o.want.qty },
  ] }, tx);
  if (o.place !== null && record.place !== o.place) throw refuse(`acceptOffer: ${o.id} was posted at ${o.place}, the parties now meet at ${record.place}`);
  writeBook(engine, state, bookOf(engine, state), { ...o, status: STATUS.filled, closedAtMinute: clockMinute(engine, state) }, tx);
  return record;
}

/** 动作槽位记录来源的名字（动作行 recordKind 写它，act/catalog.mjs 按它取 social/observer.mjs#offersKnown 的 id）。 */
export const OFFER_RECORD = 'tradeOffer';

/** 要约是不是挂在 who 此刻所在的地点（whereOf 的所在地点；没有地点的要约、没有位置的人都不算）。 @param {OfferEngine} engine @param {object} state @param {string} who @param {Offer} o */
export function offerHere(engine, state, who, o) {
  return o.place !== null && whereOf(engine, state, who)?.[0] === o.place;
}

/**
 * 菜单视图里的要约（只读）：本人此刻知道的、对本人摆着的要约（social/observer.mjs#offersKnown：眼前的与本人自己挂的；别人当面说的话听到了才在其中）；只给 id、是否自己挂的、地点、两腿的资源与数量、
 * 是不是还价、是冲哪张摆着的单来的（thread：那一串的头一张）、到期时刻与离到期的分钟数；本人自己说出的话另带 heardIn（对方还要几分钟才听完，听完了为 0）；挂单人不在摊前的另标 makerAway，不出挂单人与账户串。
 * 阶段性简化（总纲 1.3.3；李白 12-13 收口五盲审裁定）：行里不出交易对方（挂单人、这句话是谁说的），同场两张价量相同的单分不出是谁的。原因：居民尚无个人姓名，
 * 界面不能露 npc_* 这类内部代号，也不编名字。退场里程碑：居民姓名（个体称呼）体系落地后，在本视图与界面统一投影看得见的人的显示名，
 * 并同步改准 tests/kernel/play1-trade-menu.test.mjs 里「不出挂单人、账户串」那一条。被离场、失能收掉的单不额外造隐形账本撤因码，玩家通过 scene.people（social/observer.mjs）直接看见眼前人物清醒/入睡/昏迷与去留，排入 12-17 前白石镇单县可玩版界面收尾单。
 * @param {OfferEngine & import('../social/observer.mjs').ObserverEngine} engine @param {object} state @param {string | null} who
 */
export function offersInView(engine, state, who) {
  if (who === null) return null;
  const now = clockMinute(engine, state);
  return Object.freeze(offersKnown(engine, state, who, now).map(({ offer: o, makerHere }) => Object.freeze({
    id: o.id, mine: o.maker === who, place: o.place,
    give: Object.freeze({ resource: o.give.resource, qty: String(o.give.qty) }), want: Object.freeze({ resource: o.want.resource, qty: String(o.want.qty) }),
    // counter：这是议价串里当面说的一句还价（不是摆给大家的单）；thread：这句话所在那一串的头一张（摆着的单为 null），界面据此说明这句话是冲哪张摆着的单来的；
    // expiresIn：离到期还有几分钟（每张单都有期限）。界面据此标出冲自己来的还价与它还作数多久。
    counter: o.replyTo !== null, thread: o.thread, expiresAtMinute: o.expiresAtMinute, expiresIn: o.expiresAtMinute - now,
    // heardIn：本人自己说出的话，对方还要几分钟才听完（听完了为 0）；只有自己说的话带——别人说的话听完了才在眼前（perceive），不必带。
    ...(o.replyTo !== null && o.maker === who ? { heardIn: Math.max(hearAt(engine, o) - now, 0) } : {}),
    // makerAway：挂单人此刻不在挂单处（单还摆着，人走开了，眼下应不了）；只在不在场时带这一项（在场的不带），界面据此标出摊主不在的单。
    ...(makerHere ? {} : { makerAway: true }),
    // 当面摆着的单此刻应不应得成（与应单写者同一份预核，所以与菜单的应单候选恒一致）：挂单方这一头交不出带 makerCannot（挂单方专用的拒因键，本人自己挂的单也带同一条——
    // 挂出后吃了、放下了、手上正忙、求的货收不下了，自己与旁人看到的是同一个原因）；别人的单本人这一头付不出或收不下带 cannot（己方拒因）；都是写者的原拒因（码与事实），应得成的都不带。
    ...standing(engine, state, who, o, makerHere),
  })));
}

/**
 * 挂单视野里一张单的不可成交原因（见 offersInView）：只看摆在本人站着的这一处、挂单人在场的单（人不在场的已标 makerAway；看不见对方手里的不猜，G-08）。
 * 先问挂单方那一头（requireDeliverable）——本人自己挂的单也问：挂出后吃了、用了、放下了，自己眼前的单同样标出交不出的原因（旁人与居民看到的是同一条），
 * 不让它静默摆着没人来应。挂单方这一头过了，别人的单再问本人这一头（requireSide：付款那一腿与收货收不收得下，与应单预核 requireAcceptable 同一处；付款账户同应单读数 payingAccount）；自己的单不由自己应，不问这一头。
 * @param {OfferEngine} engine @param {object} state @param {string} who @param {Offer} o @param {boolean} makerHere
 * @returns {{makerCannot?: NonNullable<ReturnType<typeof refusalOf>>, cannot?: NonNullable<ReturnType<typeof refusalOf>>}}
 */
function standing(engine, state, who, o, makerHere) {
  if (!makerHere || !offerHere(engine, state, who, o)) return {};
  const makerCannot = refusalOf(() => requireDeliverable(engine, state, o));
  if (makerCannot !== null) return { makerCannot };
  if (o.maker === who) return {};
  const cannot = refusalOf(() => requireSide(engine, state, { give: payingAccount(engine, state, who, o), giveQty: o.want.qty, takeResource: o.give.resource, takeQty: o.give.qty }));
  return cannot === null ? {} : { cannot };
}

/** 按 id 找要约，没有即 null（只读；菜单读数用，不抛）。 @param {OfferEngine} engine @param {object} state @param {unknown} id @returns {Offer | null} */
export function offerOrNull(engine, state, id) {
  return findOffer(engine, state, id) ?? null;
}

/**
 * 应单方付这一腿的账户（只读）：当面只交随身的，所以只从应单方拿得出手的账户里挑（账本的唯一挑户口 ledger.mjs#inHand，与居民应单、出价同一处）——
 * 同 want.resource 里余额最多的那一户；随身一户也没有即按挂单方收货账户同键给出应单方那一户（未开户或余额 0），交写者去拒（requireAcceptable：脚下有即「先拿起」，没有即「数量不够」）。
 * @param {OfferEngine} engine @param {object} state @param {string} taker @param {Offer} o @returns {string}
 */
export function payingAccount(engine, state, taker, o) {
  const [pick] = inHand(engine, state, taker, (a) => a.resource === o.want.resource);
  return pick === undefined ? receivingAccount(engine, state, o.want.toAccount, taker) : pick.account;
}

/**
 * holder 收 resource 的随身那一户（写入期；挂单、还价写明收货户时用，玩家写者与居民 trade-mind.mjs 同用这一处）。只问账本的唯一入账点，不自己挑户、开户。
 * @param {OfferEngine} engine @param {object} state @param {string} holder @param {string} resource @param {string} purpose @param {unknown} tx @returns {string}
 */
export const intoHand = (engine, state, holder, resource, purpose, tx) => lotFor(engine, state, { holder, resource, purpose, spot: null }, tx).account;

/**
 * 这张单此刻应不应得成（纯读预核，给可读的拒因；返回那张单）。「应得成」只此一处核：acceptOffer 的落账（玩家的原语与居民的决策同一入口）、玩家写者的解析期与写入期、菜单应单候选的准入试解析同用：
 * 单仍作数（成交过、撤了、过期的单不谈别的）；定向的单只认定向对象；对方当面说的话听到了才接得了（requireHeard：不抢接）；
 * 同处——有挂单处的单，应单方须就站在那一处、挂单人也还在摊前（requireFacing：why_not_same_place / why_maker_away）；双方同处只问 trade.mjs#meetingPlace 一处（与成交、转让同一判法：交实物才问；有身体的人没有位置即拒、组织这类抽象持有人不作位置判定；why_not_same_place），没有挂单处的单全靠它；
 * 再核挂单方那一头（requireDeliverable：人在摊前、不在途、做得了主腾得出手、出物交得出——他挂单后吃了、用了、放下了、昏过去了，这张单眼下就成不了，应单方凑够自己这边也没用），
 * 应单方自己做得了主、腾得出手（requireFree），最后核应单方自己这一头（requireSide：付款那一腿——随身够即过；放下了没拿起说「先拿起」；合计仍不够说「数量不够」并带实有与所需；
 * 单上的货交割之后收得下——卖的是要容器装的东西而身上装不下，why_no_container；装它的容器正是拿来付的那几件，why_container_given_away；与交割时逐腿再核同一个守卫）。
 * 两条腿同一种核法，不留到交割时才由账本报余额为负，也不留到写入时才发现人不在一处、收不下。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} effect {offer, from} @returns {Offer}
 */
function requireAcceptable(engine, state, effect) {
  const o = offerOf(engine, state, effect.offer);
  requireOpen(engine, state, o);
  const from = String(effect.from);
  const taker = parseAccount(engine, from).holder;
  if (o.counterparty !== null && taker !== o.counterparty) throw refuse(`acceptOffer: ${o.id} is directed at ${o.counterparty}, not ${taker}`);
  requireHeard(engine, o, clockMinute(engine, state));
  // 有挂单处的单：应单方须就站在那一处、挂单人也还在摊前（requireFacing，与还价同一处核：单挂在原地）。
  if (o.place !== null) requireFacing(engine, state, o, taker);
  // 双方同处一律只问 trade.mjs#meetingPlace（与成交、转让同一判法、同一条拒因；本文件不另算）：没有挂单处的单（挂单方挂单时没有位置）全靠它。
  meetingPlace(engine, state, o.maker, taker, [o.give.resource, o.want.resource].some((r) => physicalItemOf(engine, r) !== null));
  requireDeliverable(engine, state, o);
  requireFree(engine, state, taker, false);
  requireSide(engine, state, { give: from, giveQty: o.want.qty, takeResource: o.give.resource, takeQty: o.give.qty });
  return o;
}

/** 写入期的写者：解析期与写入期各跑一遍 check（同一提案前面的效果可能已改了状态），再调规则函数。 @param {() => void} check @param {(tx: unknown) => unknown} run */
const guarded = (check, run) => { check(); return { write: (/** @type {unknown} */ tx) => { check(); run(tx); } }; };

/**
 * offer.* 原语的写者（primitives.json op offer.post / offer.counter / offer.cancel / offer.accept / offer.renew；state-owners systems.offers.primitiveWriter 登记）。
 * 玩家只动自己受控实体那一腿：offer.post、offer.counter、offer.accept 的 from 须受控可支配（requireCommandable，同 trade 原语）；offer.cancel、offer.renew 须挂单方受控（requireOwn）。
 * offer.post 的期限给 minutes（从此刻起摆多少分钟）或 expiresAtMinute（到期时刻），二选一必给（原语目录的 oneOf 核）；offer.renew 给 minutes（在原到期时刻上再延多少分钟）。
 * 挂单方可以是 NPC（他经规则层自己挂的单），玩家应单只签自己那一腿。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} effect
 */
export function offerWriter(engine, state, effect) {
  if (effect.op === 'offer.post') {
    // 求物给 wantTo（账户串）或 wantResource（资源代号）：后者解析期核资源在词表里，写入期取挂单方已有的同资源随身账户或开新批次，再交原 postOffer。
    // 二选一由原语目录的 oneOf 核（kernel/transaction.mjs#checkEffect）。
    const byResource = effect.wantResource !== undefined;
    // 期限：给了 minutes 即从此刻起算（minuteAfter：数不到的日子带原因拒），否则照给的到期时刻；晚不晚于此刻由 postOffer 核。
    const expires = () => (effect.minutes === undefined ? effect.expiresAtMinute : minuteAfter(clockMinute(engine, state), effect.minutes));
    return guarded(() => {
      requireCommandable(engine, state, String(effect.from));
      if (byResource) vocabEntry(engine, FAM.resource, effect.wantResource);
      expires();
      requirePostable(engine, state, { from: effect.from, qty: effect.qty, wantResource: byResource ? effect.wantResource : parseAccount(engine, String(effect.wantTo)).resource, wantQty: effect.wantQty });
    }, (tx) => {
      const { wantResource, minutes, ...rest } = effect;
      const give = parseAccount(engine, String(effect.from));
      const args = { ...rest, expiresAtMinute: expires() };
      postOffer(engine, state, byResource ? { ...args, wantTo: intoHand(engine, state, give.holder, String(wantResource), give.purpose, tx) } : args, tx);
    });
  }
  if (effect.op === COUNTER_OP) {
    // 还价：本人拿 from 出 qty 件，要被回的那张单交出的那种货 wantQty 件；收货账户同 offer.post 的 wantResource（本人已有随身同资源账户或开新批次）。
    return guarded(() => { requireCommandable(engine, state, String(effect.from)); requireAnswerable(engine, state, effect); }, (tx) => {
      const give = parseAccount(engine, String(effect.from));
      const wantTo = intoHand(engine, state, give.holder, offerOf(engine, state, effect.offer).give.resource, give.purpose, tx);
      counterOffer(engine, state, { offer: effect.offer, from: effect.from, qty: effect.qty, wantTo, wantQty: effect.wantQty }, tx);
    });
  }
  if (effect.op === 'offer.accept') return guarded(() => { requireCommandable(engine, state, String(effect.from)); requireAcceptable(engine, state, effect); }, (tx) => acceptOffer(engine, state, effect, tx));
  const maker = () => offerOf(engine, state, effect.offer).maker;
  if (effect.op === RENEW_OP) {
    // 续期：在原到期时刻上再延 minutes 分钟（此刻起不到原到期的那一段本来就还作数）；能不能续交 requireRenewable。
    const q = () => {
      const o = requireOwn(engine, state, effect);
      return { offer: o.id, by: o.maker, expiresAtMinute: minuteAfter(o.expiresAtMinute, effect.minutes) };
    };
    return guarded(() => { requireRenewable(engine, state, q()); }, (tx) => renewOffer(engine, state, q(), tx));
  }
  return guarded(() => { requireOpen(engine, state, requireOwn(engine, state, effect)); }, (tx) => cancelOffer(engine, state, { offer: effect.offer, by: maker() }, tx));
}
const RENEW_OP = 'offer.renew';

/**
 * 玩家动的是不是自己受控实体挂的单（撤单、续期同用；返回那张单）：挂单方须受玩家控制、出物账户可支配。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} effect {op, offer} @returns {Offer}
 */
function requireOwn(engine, state, effect) {
  const o = offerOf(engine, state, effect.offer);
  if (!controlledByPlayer(engine, state, o.maker)) throw refuse(`${String(effect.op)}: ${o.id} was posted by ${o.maker}, who is not under the player's control`);
  requireCommandable(engine, state, o.give.account);
  return o;
}

/**
 * 终止清理（state-owners systems.offersTerminate.terminationCleanup）：挂单者终止时撤销他名下全部未结要约（不留应不掉的单），
 * 别人冲他说出、还作数的当面还价也一并收掉（与离场收尾 withdrawOffersAway 同一条：人没了，答不了话，不把对方晾在「还在等答话」里）。
 * @param {OfferEngine} e @param {object} state @param {{id: string}} info @param {unknown} tx
 */
export function cancelOffersOnTerminate(e, state, info, tx) {
  const said = liveIndex(e, state, clockMinute(e, state)).replies.filter((o) => o.counterparty === info.id && o.maker !== info.id);
  withdraw(e, state, [...openBook(e, state).filter((x) => x.maker === info.id), ...said], tx);
}

/** 把这些要约逐张标成撤回（cancelled，此刻）。终止清理与离场收尾同用。 @param {OfferEngine} engine @param {object} state @param {readonly Offer[]} offers @param {unknown} tx */
function withdraw(engine, state, offers, tx) {
  for (const o of offers) writeBook(engine, state, bookOf(engine, state), { ...o, status: STATUS.cancelled, closedAtMinute: clockMinute(engine, state) }, tx);
}

/**
 * 离场收尾（李白 12-11 裁定 r6、12-13 收口五裁定；lifecycle/terminate.mjs#notifyAway：walk 启程、sleep 入睡的那一刻，与人失去自主行动能力——昏过去、失了清醒——的那一笔状况写入，
 * 都在同一事务里调，玩家与居民同一条路）：撤回 who 名下此刻还作数的全部要约（摆着的单与议价串里当面说出的话都算），并收掉别人冲他说出、他还没答的当面还价
 * （replyTo 非空、定向给他的，标 cancelled）——人走了、睡着了、昏过去了，应不了单也答不了话：他的单不该留在场上给人接，对方那句话也不该晾到过期、把对方占在「还在等答话」里。
 * 不新挂。已经到期、只是还没被写入标出来的不动（下一次写入照实标成 expired）。
 * @param {OfferEngine} engine @param {object} state @param {string} who @param {unknown} tx
 */
export function withdrawOffersAway(engine, state, who, tx) {
  const live = liveIndex(engine, state, clockMinute(engine, state));
  withdraw(engine, state, [...(live.byMaker.get(who) ?? []), ...live.replies.filter((o) => o.counterparty === who && o.maker !== who)], tx);
}

/** @type {readonly Offer[]} */
const NO_OFFERS = Object.freeze([]);

/**
 * 自知：who 自己挂着、at 这一分钟还作数的要约（摆着的单与当面说出的话，按序号；没有即空）。自己挂的单自己知道，挂在哪儿都算——
 * 居民对账自己的买卖单、数自己已挂出的货（economy/trade-mind.mjs）与给玩家看「我的挂单」（social/observer.mjs#offersKnown）同读这一处。
 * 别人的单不在这里：一律只经此处投影（observer.mjs#perceive）。
 * @param {OfferEngine} engine @param {object} state @param {string} who @param {number} at @returns {readonly Offer[]}
 */
export const ownOffers = (engine, state, who, at) => liveIndex(engine, state, at).byMaker.get(who) ?? NO_OFFERS;

/**
 * 自知：who 自己挂过的那一张（按代号；作数的或已终结、还留着的），不是他挂的、没有这张即 null。议价时沿本人自己说过的话往回读（trade-mind.mjs 的串史），不读别人的单。
 * @param {OfferEngine} engine @param {object} state @param {string} who @param {string} id @returns {Offer | null}
 */
export function ownOffer(engine, state, who, id) {
  const o = findOffer(engine, state, id);
  return o !== undefined && o.maker === who ? o : null;
}

/**
 * 本人说过的这句话 mine 当时回的那一张（mine.replyTo；摆着的单不回谁、那一张已清掉即 null）。本人答过的话是本人当面看见、听完了的（还价的预核 requireAnswerable 保证），
 * 所以这是本人亲历的串史，不是偷看别人的单。
 * @param {OfferEngine} engine @param {object} state @param {Offer} mine @returns {Offer | null}
 */
export function answeredBy(engine, state, mine) {
  return mine.replyTo === null ? null : findOffer(engine, state, mine.replyTo) ?? null;
}

/** 离场撤单的登记项（economy 域 manifest 的 awayHandlers 收齐）。 */
export const WITHDRAW_OFFERS_AWAY = registerAwayHandler('rules/economy/offers.mjs#withdrawOffersAway', withdrawOffersAway);

/** 撤单清理函数的登记项（economy 域 manifest 收齐）。 */
export const CANCEL_OFFERS_CLEANUP = registerTerminationCleanup('rules/economy/offers.mjs#cancelOffersOnTerminate', cancelOffersOnTerminate);

/** offer.* 原语写者的登记项（systems.offers.primitiveWriter；economy 域 manifest 收齐）。 */
export const OFFER_WRITER = registerPrimitiveWriter('rules/economy/offers.mjs#offerWriter', offerWriter);
