// polity 域的装配登记（S2-SH 草案 §3；ALIVE-1B）：本域交给 mount 的组织终止发起方，经 rules/load/domains.mjs 收齐。
import { DISSOLVE_BY_DESTROY_TRIGGER } from './org.mjs';

export const POLITY_MANIFEST = Object.freeze({
  domain: 'polity',
  terminationTriggers: Object.freeze([DISSOLVE_BY_DESTROY_TRIGGER]),
});
