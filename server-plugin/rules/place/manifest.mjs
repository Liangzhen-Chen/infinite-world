// place 域的装配登记（S2-SH 草案 §3；ALIVE-1 PR-A）：本域交给 mount 的原语写者（take，卷五 §4.8.2 取用的唯一入口），经 rules/load/domains.mjs 收齐。
import { TAKE_WRITER } from './resource-field.mjs';

export const PLACE_MANIFEST = Object.freeze({
  domain: 'place',
  primitiveWriters: Object.freeze([TAKE_WRITER]),
});
