// 双边要约（挂单与应单；统一底层设计总纲 1.2、6.3：价格只能从买卖双方的报价与真实成交里产生，引擎不设定价公式、不替任何人定交易意愿）。
// 一条要约是挂单方对自己那一腿的客观承诺：「我从 give.account 交出 give.qty，换 want.qty 单位的 want.resource 进我的 want.toAccount」，
// 可对同地任何人（counterparty 为 null）或只对某一实体（定向）。挂单不锁、不扣钱物：应单时按世界当时的真实余额、位置与时刻经 bilateralTrade 交割，
// 任一条件不满足整笔回滚、要约原样留着。应单方只对自己那一腿签字，挂单方的一腿由他挂单时已签。
// 不认谁是化身：postOffer / cancelOffer / acceptOffer 玩家与 NPC 同一入口；玩家原语写者（offer.post / offer.cancel / offer.accept）另在解析期与写入期各核一遍玩家只动自己受控实体的一腿。
// 要约账簿 tradeOffers（唯一写者本文件，state-owners.d/economy.json）：过期的 open 要约在下一次写入时标 expired；已终结（filled / cancelled / expired）的要约
// 按成交记录同一观测窗口（rules.valuation.tradeWindowMinutes）在终结后滚动清掉，账簿不无限膨胀。
import { KernelError } from '../../kernel/errors.mjs';
import { readPath, writePath, kindOfEntity } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { controlledByPlayer } from '../social/control.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { accountsOf, parseAccount, isSpendable } from './ledger.mjs';
import { bilateralTrade, tradeWindow, whereOf, requireCommandable, receivingAccount } from './trade.mjs';

const STATUS = Object.freeze({ open: 'open', filled: 'filled', cancelled: 'cancelled', expired: 'expired' });
const refuse = (/** @type {string} */ why) => new KernelError('E-ACT-PRECONDITION', {}, why);
const param = (/** @type {string} */ why) => new KernelError('E-EFF-PARAM', {}, why);
const isQty = (/** @type {unknown} */ v) => Number.isSafeInteger(v) && Number(v) > 0;

/** 要约读写用到的 engine 字段。 @typedef {import('./trade.mjs').TradeEngine} OfferEngine */
/** 一条要约（struct:tradeOffers.offers）。
 * @typedef {{id: string, seq: number, maker: string, counterparty: string | null, place: string | null,
 *   give: {account: string, resource: string, qty: number}, want: {toAccount: string, resource: string, qty: number},
 *   createdAtMinute: number, expiresAtMinute: number | null, closedAtMinute: number | null, status: string}} Offer */
/** 要约账簿（struct:tradeOffers）。 @typedef {{next: number, offers: Offer[]}} OfferBook */

/** 要约账簿（没写过即空）。只读。 @param {OfferEngine} engine @param {object} state @returns {Readonly<OfferBook>} */
function bookOf(engine, state) {
  const v = Object(readPath(state, engine.P.tradeOffers()));
  return { next: Number.isSafeInteger(v.next) ? v.next : 0, offers: Array.isArray(v.offers) ? v.offers : [] };
}

/**
 * 按此刻整理账簿后写回：到期仍 open 的标 expired（终结时刻取到期时刻）；终结已出观测窗口的清掉；patch 换掉或追加要约。
 * @param {OfferEngine} engine @param {object} state @param {OfferBook} book @param {Offer} patch @param {unknown} tx
 */
function writeBook(engine, state, book, patch, tx) {
  const now = clockMinute(engine, state);
  const from = now - tradeWindow(engine);
  const replaced = book.offers.some((o) => o.id === patch.id);
  const offers = (replaced ? book.offers.map((o) => (o.id === patch.id ? patch : o)) : [...book.offers, patch])
    .map((o) => (o.status === STATUS.open && o.expiresAtMinute !== null && o.expiresAtMinute <= now ? { ...o, status: STATUS.expired, closedAtMinute: o.expiresAtMinute } : o))
    .filter((o) => o.closedAtMinute === null || o.closedAtMinute > from)
    .map((o) => ({ ...o, give: { ...o.give }, want: { ...o.want } }));
  writePath(state, engine.P.tradeOffers(), { next: replaced ? book.next : book.next + 1, offers }, tx);
}

/** 按 id 找要约（没有即 E-EFF-PARAM）。 @param {OfferEngine} engine @param {object} state @param {unknown} id @returns {Offer} */
function offerOf(engine, state, id) {
  const o = bookOf(engine, state).offers.find((x) => x.id === id);
  if (o === undefined) throw param(`offer ${JSON.stringify(id)}: no such offer`);
  return o;
}

/** 要约此刻还能不能应：open 且未到期。 @param {OfferEngine} engine @param {object} state @param {Offer} o */
function requireOpen(engine, state, o) {
  if (o.status !== STATUS.open) throw refuse(`offer ${o.id} is ${o.status}`);
  if (o.expiresAtMinute !== null && clockMinute(engine, state) >= o.expiresAtMinute) throw refuse(`offer ${o.id} expired at minute ${o.expiresAtMinute}`);
}

/**
 * kernelApi postOffer：挂一条要约。args = {from, qty, wantTo, wantQty, counterparty?, expiresAtMinute?}；挂单方 = from 的持有人。
 * 核：数量为正整数；from 可支配且此刻余额够 qty（不扣、不锁）；wantTo 是挂单方自己的可支配账户（可尚未开户，成交时开）、资源不同于 from；
 * 定向对象须是已有实体且不是挂单方；到期时刻（给了的话）须晚于此刻。地点取挂单方此刻所在地。返回写下的要约。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} args @param {unknown} tx @returns {Offer}
 */
export function postOffer(engine, state, args, tx) {
  const fromText = String(args.from);
  const wantText = String(args.wantTo);
  if (!isQty(args.qty) || !isQty(args.wantQty)) throw param('postOffer: qty and wantQty must be positive safe integers');
  const give = parseAccount(engine, fromText);
  const want = parseAccount(engine, wantText);
  const maker = give.holder;
  for (const { a, text } of [{ a: give, text: fromText }, { a: want, text: wantText }]) {
    if (!isSpendable(engine, a.purpose)) throw new KernelError('E-LEDGER-TRANSFER-RESTRICTED', {}, `postOffer: ${text} is set aside (${a.purpose})`);
  }
  if (want.holder !== maker) throw param(`postOffer: ${wantText} must belong to the maker ${maker}`);
  if (want.resource === give.resource) throw param('postOffer: an offer must exchange different resources');
  const held = accountsOf(engine, state, maker).find((e) => e.account === fromText);
  if (held === undefined || held.balance < Number(args.qty)) throw refuse(`postOffer: ${fromText} does not hold ${args.qty}`);
  const counterparty = args.counterparty === undefined || args.counterparty === null ? null : String(args.counterparty);
  if (counterparty !== null) {
    kindOfEntity(engine, state, counterparty);
    if (counterparty === maker) throw param('postOffer: an offer cannot be directed at its maker');
  }
  const now = clockMinute(engine, state);
  const expires = args.expiresAtMinute === undefined || args.expiresAtMinute === null ? null : args.expiresAtMinute;
  if (expires !== null && (!Number.isSafeInteger(expires) || Number(expires) <= now)) throw param('postOffer: expiresAtMinute must be an integer minute after now');
  const book = bookOf(engine, state);
  /** @type {Offer} */
  const offer = {
    id: `offer_${book.next}`,
    seq: book.next,
    maker,
    counterparty,
    place: whereOf(engine, state, maker)?.[0] ?? null,
    give: { account: fromText, resource: give.resource, qty: Number(args.qty) },
    want: { toAccount: wantText, resource: want.resource, qty: Number(args.wantQty) },
    createdAtMinute: now,
    expiresAtMinute: expires === null ? null : Number(expires),
    closedAtMinute: null,
    status: STATUS.open,
  };
  writeBook(engine, state, book, offer, tx);
  return offer;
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

/**
 * kernelApi acceptOffer：应单。args = {offer, from}；应单方 = from 的持有人，from 须是 want.resource 的账户。
 * 要约须 open、未到期；定向要约只认定向对象。两腿交 bilateralTrade 在 tx 里原子交割（挂单方 give.account → 应单方同键账户 give.qty；
 * from → want.toAccount want.qty；同处、可支配、余额非负、非同资源都由它核，并记成交）；有地点的要约须仍在原地成交。成功才标 filled。返回成交记录。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} args @param {unknown} tx
 */
export function acceptOffer(engine, state, args, tx) {
  const o = offerOf(engine, state, args.offer);
  requireOpen(engine, state, o);
  const fromText = String(args.from);
  const taker = parseAccount(engine, fromText).holder;
  if (o.counterparty !== null && taker !== o.counterparty) throw refuse(`acceptOffer: ${o.id} is directed at ${o.counterparty}, not ${taker}`);
  const record = bilateralTrade(engine, state, { legs: [
    { from: o.give.account, to: receivingAccount(engine, o.give.account, taker), qty: o.give.qty },
    { from: fromText, to: o.want.toAccount, qty: o.want.qty },
  ] }, tx);
  if (o.place !== null && record.place !== o.place) throw refuse(`acceptOffer: ${o.id} was posted at ${o.place}, the parties now meet at ${record.place}`);
  writeBook(engine, state, bookOf(engine, state), { ...o, status: STATUS.filled, closedAtMinute: clockMinute(engine, state) }, tx);
  return record;
}

/** 写入期的写者：解析期与写入期各跑一遍 check（同一提案前面的效果可能已改了状态），再调规则函数。 @param {() => void} check @param {(tx: unknown) => unknown} run */
const guarded = (check, run) => { check(); return { write: (/** @type {unknown} */ tx) => { check(); run(tx); } }; };

/**
 * offer.* 原语的写者（primitives.json op offer.post / offer.cancel / offer.accept；state-owners systems.offers.primitiveWriter 登记）。
 * 玩家只动自己受控实体那一腿：offer.post 的 from、offer.accept 的 from 须受控可支配（requireCommandable，同 trade 原语）；offer.cancel 须挂单方受控。
 * 挂单方可以是 NPC（他经规则层自己挂的单），玩家应单只签自己那一腿。
 * @param {OfferEngine} engine @param {object} state @param {Record<string, unknown>} effect
 */
export function offerWriter(engine, state, effect) {
  if (effect.op === 'offer.post') return guarded(() => requireCommandable(engine, state, String(effect.from)), (tx) => postOffer(engine, state, effect, tx));
  if (effect.op === 'offer.accept') return guarded(() => requireCommandable(engine, state, String(effect.from)), (tx) => acceptOffer(engine, state, effect, tx));
  const maker = () => offerOf(engine, state, effect.offer).maker;
  return guarded(() => {
    const o = offerOf(engine, state, effect.offer);
    if (!controlledByPlayer(engine, state, o.maker)) throw refuse(`offer.cancel: ${o.id} was posted by ${o.maker}, who is not under the player's control`);
    requireCommandable(engine, state, o.give.account);
  }, (tx) => cancelOffer(engine, state, { offer: effect.offer, by: maker() }, tx));
}

/** offer.* 原语写者的登记项（systems.offers.primitiveWriter；economy 域 manifest 收齐）。 */
export const OFFER_WRITER = registerPrimitiveWriter('rules/economy/offers.mjs#offerWriter', offerWriter);
