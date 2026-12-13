// social 域的装配登记（S2-SH 草案 §3；S2-H）：本域交给 mount 的终止清理（协议乙）、建档实例化（来历起始物）与原语写者（holding.*）与落位通知、离场通知（到场即看见、走开或睡着之前再看一眼，observer.mjs），经 rules/load/domains.mjs 收齐。
// 装配期核对（checkHoldingKinds、checkOutfitTables）是固定断言，由 mount.mjs 按名直调。
import { SUBJECT_END_CLEANUP, HOLDING_WRITER } from './holdings.mjs';
import { OUTFIT_INSTANTIATOR } from './outfit.mjs';
import { ON_AWAY, ON_HANDED, ON_PLACED } from './observer.mjs';

export const SOCIAL_MANIFEST = Object.freeze({
  domain: 'social',
  terminationCleanups: Object.freeze([SUBJECT_END_CLEANUP]),
  instantiators: Object.freeze([OUTFIT_INSTANTIATOR]),
  primitiveWriters: Object.freeze([HOLDING_WRITER]),
  placedHandlers: Object.freeze([ON_PLACED]),
  awayHandlers: Object.freeze([ON_AWAY]),
  // 交货通知（lifecycle/terminate.mjs#notifyHanded）：货落到一户名下的那一刻，在场的这一户人当面看见。
  handedHandlers: Object.freeze([ON_HANDED]),
});
