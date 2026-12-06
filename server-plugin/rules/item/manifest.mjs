// item 域的装配登记（S2-SH 草案 §3）：本域交给装配层的原语写者（craft，做工练艺 v1），经 rules/load/domains.mjs 收齐。
// 装配期核配方表（checkRecipeTable）是固定断言，由 mount.mjs 按名直调（主会话 11-27 裁定丁）。
import { CRAFT_WRITER, CRAFTING_CLEANUP } from './craft.mjs';

export const ITEM_MANIFEST = Object.freeze({
  domain: 'item',
  primitiveWriters: Object.freeze([CRAFT_WRITER]),
  activityCleanups: Object.freeze([CRAFTING_CLEANUP]),
});
