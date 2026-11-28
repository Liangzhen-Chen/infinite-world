// gen 域的装配登记（S2-SH 草案 §3；S2-A1）：本域交给 mount 的落位通知（站点物化触发①）与物化阶段函数，经 rules/load/domains.mjs 收齐。
import { ON_PLACED } from './materialize.mjs';
import { RESIDENTS_STAGE } from './residents.mjs';

export const GEN_MANIFEST = Object.freeze({
  domain: 'gen',
  placedHandlers: Object.freeze([ON_PLACED]),
  materializers: Object.freeze([RESIDENTS_STAGE]),
});
