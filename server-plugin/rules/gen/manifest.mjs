// gen 域的装配登记（S2-SH 草案 §3；S2-A1）：本域交给 mount 的落位通知（站点物化触发①）、物化阶段函数与户主候补顺序提供入口（S2-N1），经 rules/load/domains.mjs 收齐。
import { ON_PLACED } from './materialize.mjs';
import { PROVISION_WRITER } from './provision.mjs';
import { RESIDENTS_STAGE, HEAD_SUCCESSION_ORDER } from './residents.mjs';

export const GEN_MANIFEST = Object.freeze({
  domain: 'gen',
  placedHandlers: Object.freeze([ON_PLACED]),
  primitiveWriters: Object.freeze([PROVISION_WRITER]),
  materializers: Object.freeze([RESIDENTS_STAGE]),
  successionOrders: Object.freeze([HEAD_SUCCESSION_ORDER]),
});
