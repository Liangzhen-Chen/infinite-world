// skill 域的装配登记（S2-SH 草案 §3）：本域交给装配层的原语写者（learn，做工练艺 v1），经 rules/load/domains.mjs 收齐。
import { LEARN_WRITER } from './learn.mjs';

export const SKILL_MANIFEST = Object.freeze({
  domain: 'skill',
  primitiveWriters: Object.freeze([LEARN_WRITER]),
});
