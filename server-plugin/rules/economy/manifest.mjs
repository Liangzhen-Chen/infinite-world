import { OBLIGATION_WRITER, CLOSE_OBLIGATIONS } from './obligations.mjs';
// economy 域的装配登记（S2-SH 草案 §3；S2-L、S2-0c1）：本域交给 mount 的终止清理（账户分流）、建档实例化（开局随身钱入账）与原语写者（transfer、trade、offer.*），经 rules/load/domains.mjs 收齐。
// 装配期核对（checkLedgerTables）与守恒核对（conservationCheck）是固定断言，由 mount.mjs 按名直调。
import { ENDOW_INSTANTIATOR } from './endow.mjs';
import { SETTLE_ACCOUNTS_CLEANUP } from './ledger.mjs';
import { TRANSFER_WRITER, TRADE_WRITER } from './trade.mjs';
import { OFFER_WRITER, CANCEL_OFFERS_CLEANUP, WITHDRAW_OFFERS_AWAY } from './offers.mjs';

export const ECONOMY_MANIFEST = Object.freeze({
  domain: 'economy',
  terminationCleanups: Object.freeze([CLOSE_OBLIGATIONS, CANCEL_OFFERS_CLEANUP, SETTLE_ACCOUNTS_CLEANUP]),
  instantiators: Object.freeze([ENDOW_INSTANTIATOR]),
  primitiveWriters: Object.freeze([TRANSFER_WRITER, TRADE_WRITER, OFFER_WRITER, OBLIGATION_WRITER]),
  // 离场收尾（李白 12-11 裁定 r6）：人动身走开或睡着时撤掉他名下还作数的要约（lifecycle/terminate.mjs#notifyAway 由 walk、sleep 原语调）。
  awayHandlers: Object.freeze([WITHDRAW_OFFERS_AWAY]),
});
