// status 域的装配登记（S2-SH 草案 §3；S2-N1）：本域交给装配层的修正来源、节拍钩子与原语写者（ingest、ingest.stock、sleep），经 rules/load/domains.mjs 收齐。
// 修正来源由 index.mjs#capsOf 从 DOMAINS 收齐交 mountKernel（caps.modifierSources），节拍钩子由 mount.mjs 收齐装成 engine.cadenceHooks。
import { statusStageModifiers } from './stage-mods.mjs';
import { NEED_TICK_HOOK } from './need.mjs';
import { INGEST_INTERRUPTED, INGEST_STOCK_INTERRUPTED, INGEST_WRITER, INGEST_STOCK_WRITER } from './ingest.mjs';
import { SLEEP_INTERRUPTED, SLEEP_WRITER } from './sleep.mjs';

export const STATUS_MANIFEST = Object.freeze({
  domain: 'status',
  // 状态档修正来源（卷二十一 R21-1.3：档的修正经求值管线，是状态影响身体与行为的唯一途径）。
  modifierSources: Object.freeze([statusStageModifiers]),
  // 身体需要的整拍推进（卷二十一 :293 healthTick 的需要一半）。
  cadenceHooks: Object.freeze([NEED_TICK_HOOK]),
  primitiveWriters: Object.freeze([INGEST_WRITER, INGEST_STOCK_WRITER, SLEEP_WRITER]),
  // 睡到一半睡不下去了（kernel/transaction.mjs#interruptActivity）：醒来。吃喝到一半做不下去了：已吃喝下去的整件照实落账。
  interruptWriters: Object.freeze([SLEEP_INTERRUPTED, INGEST_INTERRUPTED, INGEST_STOCK_INTERRUPTED]),
});
