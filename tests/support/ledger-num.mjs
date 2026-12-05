// 旧测试的账本读数口（#121 账本大整数）：生产接口返回 BigInt、状态与视图记十进制串；这里逐位精确地转成 Number（超出安全整数即抛，不丢精度），
// 让按件数手算的旧断言原样成立。大整数本身的行为在 tests/kernel/ledger-bigint.test.mjs 直接核。
import * as ledger from '../../server-plugin/rules/economy/ledger.mjs';
import * as trade from '../../server-plugin/rules/economy/trade.mjs';
import * as offers from '../../server-plugin/rules/economy/offers.mjs';

/** @param {unknown} v @returns {number} */
const n = (v) => {
  const q = ledger.qtyOf(v);
  if (q === null) throw new TypeError(`not a ledger quantity: ${String(v)}`);
  return ledger.countNumber(q);
};
const leg = (l) => ({ ...l, qty: n(l.qty) });
const offer = (o) => (o === null ? null : { ...o, give: leg(o.give), want: leg(o.want) });

export const accountsOf = (engine, state, holder) => ledger.accountsOf(engine, state, holder).map((a) => ({ ...a, balance: n(a.balance) }));
export const balance = (engine, state, account) => n(ledger.balance(engine, state, account));
export const stockTakeAvailable = (engine, state, t) => n(ledger.stockTakeAvailable(engine, state, t));
/** @param {Parameters<typeof ledger.stockWithdrawnOf>} args */
export const stockWithdrawnOf = (...args) => n(ledger.stockWithdrawnOf(...args));
/** @param {Parameters<typeof ledger.lotCostBasis>} args */
export const lotCostBasis = (...args) => { const r = ledger.lotCostBasis(...args); return { ...r, value: r.value === null ? null : n(r.value) }; };
/** @param {Parameters<typeof ledger.postStockTake>} args */
export const postStockTake = (...args) => { const r = ledger.postStockTake(...args); return { ...r, qty: n(r.qty), whole: n(r.whole), remainder: n(r.remainder) }; };
export const tradeRecords = (engine, state) => trade.tradeRecords(engine, state).map((r) => ({ ...r, legs: r.legs.map(leg) }));
/** @param {Parameters<typeof offers.offersFacing>} args */
export const offersFacing = (...args) => offers.offersFacing(...args).map(offer);
/** @param {Parameters<typeof offers.offerOrNull>} args */
export const offerOrNull = (...args) => offer(offers.offerOrNull(...args));
/** @param {Parameters<typeof offers.openBook>} args */
export const openBook = (...args) => offers.openBook(...args).map(offer);

/** 状态里记的账本数量：必须是规范十进制整数串；超出安全整数即抛，不丢精度。 @param {unknown} v @param {string} [what] @returns {number} */
export const decimalQty = (v, what = 'ledger quantity') => ledger.countNumber(ledger.readQty(v, what));
