// place 域的装配登记（S2-SH 草案 §3；ALIVE-1 PR-A）：本域交给 mount 的原语写者（take，卷五 §4.8.2 取用的唯一入口；stow，卷三乙 §2.3 落点：放下与拿起，ALIVE-1 PR-B0）与存量再生/作物成熟的日界节拍钩子（rules/place/regrowth.mjs），经 rules/load/domains.mjs 收齐。
import { TAKE_INTERRUPTED, TAKE_WRITER } from './resource-field.mjs';
import { STOW_WRITER } from './stow.mjs';
import { GROWTH_TICK_HOOK } from './regrowth.mjs';

export const PLACE_MANIFEST = Object.freeze({
  domain: 'place',
  cadenceHooks: Object.freeze([GROWTH_TICK_HOOK]),
  primitiveWriters: Object.freeze([TAKE_WRITER, STOW_WRITER]),
  // 取到一半做不下去了（kernel/transaction.mjs#interruptActivity）：已取到手的整件照实落账。
  interruptWriters: Object.freeze([TAKE_INTERRUPTED]),
});
