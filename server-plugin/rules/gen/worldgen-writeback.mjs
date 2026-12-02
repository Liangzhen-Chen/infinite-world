// 世界创建与开局一步的写回器（S1-2a；卷十 §3.2 :221、:294 写者 worldgen-writeback.mjs，:285 openingOf）。
// runGenesis：世界创建事务里写 state.genesis.genesisMinute（卷十 R10-1.2 :378）与世界种子 worldSeed（S1-3c Q1），值来自规则表 rules.gen.genesisMinute（R10-12.5 开局缺省三来路之一，不写代码常量）。
// runOpening：开局一步（R10-12.7 :974）写 openingMinute，并对每个地点求开放范围 gen.open：作者已给的不覆盖；
//   其余地点由 rules.gen.opening.openRX 求，该规则键尚未登记定值（卷十 :194；world/geo/gen-open.json 自注列缺口），故一律记 gap、不写偏离行（S1-2a 派卡「主会话已定」第 3 条）。
// runOpeningPolity：开局政体阶段，依次开统治边（卷八 R8-18.9 ③）→ 组织开局公库（卷六 §4.22 规则 3）→ 开局法阵（S2-TP1；与 runOpening 同在第 0 日开局这一笔事务里，Q9 甲）。
// openingOf：读 state.genesis（卷十 :285）。
// genDoneOf、markGenDone：state.genDone[placeId] 的读与写（卷十 :222，写者即本文件；记录类 rcls_gen_done，卷十 :226；S2-A1）。地点遍历只经烘焙层 engine.bake.placeTree.byLevel，不按地点 id 或名字分支。

import { readPath, writePath } from '../../kernel/storage.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { ruleValue } from '../load/registry.mjs';
import { runOpeningGovern } from '../polity/govern.mjs';
import { endowOrgs } from '../economy/org-endow.mjs';
import { openReserves } from './opening-reserve.mjs';
import { runOpeningCircles } from '../travel/circle.mjs';

/**
 * 本模块读的 engine 字段：路径句柄 P、世界数据副本 docData、烘焙层 bake；开局政体阶段 runOpeningPolity 另要 polity 域的字段（S2-TP1）。
 * @typedef {{P: Readonly<Record<string, Function>>, docData: Parameters<typeof ruleValue>[0], bake: {placeTree: {kind: string, byLevel: readonly string[]}}}} OpeningEngine
 * @typedef {OpeningEngine & import('../polity/govern.mjs').PolityEngine & import('../economy/unmaterialized-pool.mjs').PoolEngine} OpeningStepEngine
 */

// 规则表代号与键名（卷十 §2.3 :156 rules.gen.*；世界模板参数暂落规则表，卷十封卷后勘误 1126k1）。
const GEN = 'gen';
// 开放范围维度（卷十 §2.2 :150 gen.open，键名驼峰平铺 genOpen，勘误 1123k51）；地点 kind 取烘焙层树的 kind，不另写。
const OPEN_DIM = 'genOpen';

/**
 * 世界创建事务（卷十 R10-1.2）：写 state.genesis.genesisMinute。手写世界（卷十 :866 skeletonSource authored）生成相各步不在本卡跑。
 * @param {OpeningEngine} engine @param {object} state @param {unknown} tx
 */
export function runGenesis(engine, state, tx) {
  const { P } = engine;
  writePath(state, P.genesis_genesisMinute(), ruleValue(engine.docData, GEN, 'genesisMinute'), tx);
  // 世界种子（S1-3c 主会话 Q1：genesis.worldSeed ← rules.gen.worldSeed 缺省值；卷十 R10-1.3 :379 生成器读世界种子，骰值键第一段，卷二十七 R27-8.5）。
  writePath(state, P.genesis_worldSeed(), ruleValue(engine.docData, GEN, 'worldSeed'), tx);
}

/**
 * 开局一步（卷十 R10-12.7）：写 openingMinute；逐地点判 gen.open。返回 {gaps}：记缺口的地点 id（按 byLevel 序）；openRX 未定值，本步不写偏离行。
 * R10-11.4：years 为 0 时 openingMinute 等于 genesisMinute；预跑（years > 0）未建，rules.gen.historyYears 的登记取值域只收 0，非 0 加载即拒（E-DIM-DOMAIN-RANGE）。
 * @param {OpeningEngine} engine @param {object} state @param {unknown} tx
 * @returns {{gaps: string[]}}
 */
export function runOpening(engine, state, tx) {
  ruleValue(engine.docData, GEN, 'historyYears');
  const { P } = engine;
  writePath(state, P.genesis_openingMinute(), readPath(state, P.genesis_genesisMinute()), tx);
  const { kind, byLevel } = engine.bake.placeTree;
  /** @type {string[]} */
  const gaps = [];
  for (const id of byLevel) {
    if (!authored(engine, state, kind, id)) gaps.push(id);
  }
  return { gaps };
}

/**
 * 开局政体阶段（S2-TP1；卷八:1267 R8-18.9 的 gstage_polity 是独立生成阶段，排在开局人口之后、经济之前）：依次开统治边（卷八 R8-18.9 ③）→
 * 组织开局公库入账（卷六 §4.22 规则 3）→ 未物化储备入账（opening-reserve.mjs）→ 开法阵。由 mount.mjs 在开局一步同一笔事务里、runOpening 之后调（主会话 TP 裁定 Q9 甲：仍是第 0 日开局同一笔）。
 * 返回 {unowned, circleGaps}：unowned 是原属站点无主的地点；circleGaps 是有规矩却没写宿主建筑的组织。
 * @param {OpeningStepEngine} engine @param {object} state @param {unknown} tx
 * @returns {{unowned: string[], circleGaps: string[]}}
 */
export function runOpeningPolity(engine, state, tx) {
  const { unowned } = runOpeningGovern(engine, state, tx);
  endowOrgs(engine, state, tx);
  openReserves(engine, state, tx);
  const { gaps: circleGaps } = runOpeningCircles(engine, state, tx);
  return { unowned, circleGaps };
}

/**
 * 地点是否已有 gen.open 的值（作者已给，经 dimOrNull 判，不另查行）。读不到即否（genOpen 表头 onUnknown 为 gap，卷十 :150，记缺口），别的错误照抛。
 * @param {OpeningEngine} engine @param {object} state @param {string} kind @param {string} id @returns {boolean}
 */
function authored(engine, state, kind, id) {
  return dimOrNull(engine, state, kind, id, OPEN_DIM) !== null;
}

/**
 * 已开放地点（卷十 R10-12.6、R10-12.7；卷四 §4.12.3 G-2）：烘焙层树上 gen.open 读为真的地点 id（按 byLevel 序）。读不到（gap）不算开放。
 * S1 菜单的可见集取它（主观视图卷二十二未建，S1-3 接口草案（主会话 11-26） §1 第 18 行；S1-3a）。
 * @param {OpeningEngine} engine @param {object} state @returns {string[]}
 */
export function openPlacesOf(engine, state) {
  return engine.bake.placeTree.byLevel.filter((id) => placeOpen(engine, state, id));
}

/**
 * 单个地点是否已开放（gen.open 读为真；读不到不算）：openPlacesOf 的逐点判定，供只问少数地点的调用方（菜单落脚处判据只问候选的祖先，FIX-0C）。
 * @param {OpeningEngine} engine @param {object} state @param {string} id @returns {boolean}
 */
export function placeOpen(engine, state, id) {
  return dimOrNull(engine, state, engine.bake.placeTree.kind, id, OPEN_DIM)?.value === true;
}

/**
 * 已做过的物化阶段（卷十 :222 state.genDone[placeId]，set<ref vocab gstage>，按代号升序存）：没有即空表，冻结。只读。
 * @param {OpeningEngine} engine @param {object} state @param {string} placeId @returns {readonly string[]}
 */
export function genDoneOf(engine, state, placeId) {
  const { P } = engine;
  const cur = readPath(state, P.genDone(placeId));
  return Object.freeze(Array.isArray(cur) ? [...cur] : []);
}

/**
 * markGenDone（卷十 :222 genDone 的写者，只增不减）：把 stage 加入 state.genDone[placeId]；已在集合里即不写。集合按代号升序存（同输入同字节）。
 * @param {OpeningEngine} engine @param {object} state @param {string} placeId @param {string} stage @param {unknown} tx
 */
export function markGenDone(engine, state, placeId, stage, tx) {
  const cur = genDoneOf(engine, state, placeId);
  if (cur.includes(stage)) return;
  const { P } = engine;
  writePath(state, P.genDone(placeId), [...cur, stage].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)), tx);
}

/**
 * openingOf（卷十 :285）：读 state.genesis。openingMinute 在开局一步之前为 null（卷十 :221 nullable）。
 * @param {OpeningEngine} engine @param {object} state
 * @returns {Readonly<{genesisMinute: number, openingMinute: number | null}>}
 */
export function openingOf(engine, state) {
  const { P } = engine;
  const opening = readPath(state, P.genesis_openingMinute());
  return Object.freeze({ genesisMinute: readPath(state, P.genesis_genesisMinute()), openingMinute: opening === undefined ? null : opening });
}
