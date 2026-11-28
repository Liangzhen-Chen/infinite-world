// 模拟单元与模拟层（卷二十七 §3 :222 simUnitOf、:226 simTierOf；§4.1.3 R27-1.1 :278 模拟单元、R27-1.2 :283 观察锚、R27-1.3 :284 层的判定、R27-1.4 :288 层不落盘）。
// 「哪个单元」「哪一层」全书只经本文件判（S27-11 :260 读点只在 sim-tiers.mjs）；规则表读 rules.simTiers 四键（unitAdminLevel、individualMaxHops、ruleMaxHops、ruleSharedAncestorLevel）。
// 层不写进状态，随时由观察锚与规则表算出。未建的部分如实不做：单元邻接 placeView().neighbors（卷五 §4.14 规则 2）未建，跳数只能判 0（锚所在单元）或不连通，
//   所以两个跳数的登记取值域暂只收 0（勘误 C4）；现场泡（R27-1.12）、档位 simDegrade（R27-3.4，A3）未建：锚只取玩家控制实体所在单元，档位按 0 级（状态里没有它的写者）。
// 不认任何地点、政区或层的代号：层级取 place 表 regionLevel 所指词表的 rank，层取 simtier 有序族的 rank（卷二十七 :118 序值 0、1、2）。换分层判定只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { ruleValue } from '../load/registry.mjs';
import { controlledEntities } from '../social/control.mjs';
import { zoneAt } from '../place/zone.mjs';
import { headerOf } from '../body/body-plan.mjs';

// 规则表代号与键（world/rules/tables/sim-tiers.json，卷二十七 §2.2 :141–:144）。
const SIM_TIERS = 'simTiers';
const KEY = Object.freeze({ unitLevel: 'unitAdminLevel', individualHops: 'individualMaxHops', ruleHops: 'ruleMaxHops', sharedLevel: 'ruleSharedAncestorLevel' });
// 地点的行政层级维度（卷五 §2.1 :145）与人物的位置维度（卷五 §4.1 规则 14）；词表条目的序字段。
const DIM = Object.freeze({ level: 'regionLevel', pos: 'pos' });
const RANK = 'rank';
// 模拟层族（卷二十七 :118 有序族：序值依次为个体、规则、统计，越小越细）；层按 rank 升序排，取首、次、末三位，不写序值。
const TIER_FAMILY = 'simtier';
const UNKNOWN_READ = 'E-DIM-UNKNOWN-READ';

const cmp = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** 本模块读的 engine 字段。 @typedef {import('../place/zone.mjs').ZoneEngine & import('../social/holdings.mjs').SocialEngine & import('../body/body-plan.mjs').BodyEngine & Parameters<typeof kindOfEntity>[0] & {bake: {placeTree: {kind: string, ancestorsOf: (id: string) => readonly string[]}}, vocab: unknown}} SimEngine */

/** 维度值，读不到即 undefined。 @param {SimEngine} engine @param {object} state @param {string} kind @param {string} id @param {string} key @returns {unknown} */
function tryDim(engine, state, kind, id, key) {
  try { return dim(engine, state, kind, id, key).value; } catch (e) {
    if (e instanceof KernelError && e.code === UNKNOWN_READ) return undefined;
    throw e;
  }
}

/**
 * 单元的取法（R27-1.1，纯函数；烘焙层建「单元 → 手写居民」索引与运行期 simUnitOf 共用这一处）：
 * chain = [地点, …祖先由近到远]；取第一个层级等于 unitLevel 的节点；没有时从地点往上走，停在第一个层级高于 unitLevel 的祖先或根之前，取停下之前的最后一个节点（可以是地点自身）。
 * @param {readonly string[]} chain @param {(id: string) => unknown} levelOf 层级代号，没有即 undefined @param {(level: unknown) => number} rankOf @param {unknown} unitLevel
 * @returns {string}
 */
export function unitAlong(chain, levelOf, rankOf, unitLevel) {
  const hit = chain.find((id) => levelOf(id) === unitLevel);
  if (hit !== undefined) return hit;
  const unitRank = rankOf(unitLevel);
  for (let i = 1; i < chain.length; i++) {
    const lv = levelOf(chain[i]);
    if (i === chain.length - 1 || (lv !== undefined && rankOf(lv) > unitRank)) return chain[i - 1];
  }
  return chain[0];
}

/** 层级词表条目的 rank（层级族取 place 表 regionLevel 表头的 vocab）。 @param {unknown} vocabDoc @param {string} family @returns {(level: unknown) => number} */
export function rankReader(vocabDoc, family) {
  const entries = Object(Object(Object(Object(vocabDoc).families)[family]).entries);
  return (level) => {
    if (typeof level !== 'string' || !Object.hasOwn(entries, level) || !Number.isInteger(entries[level][RANK])) throw new KernelError('E-DIM-REF-MISSING', {}, `${JSON.stringify(level)}: not a ranked entry of vocab family ${family}`);
    return Number(entries[level][RANK]);
  };
}

/** 运行期的层级读法（经 dim，地点可有偏离行）与序。 @param {SimEngine} engine @param {object} state */
function levelReaders(engine, state) {
  const kind = engine.bake.placeTree.kind;
  return {
    levelOf: (/** @type {string} */ id) => tryDim(engine, state, kind, id, DIM.level),
    rankOf: rankReader(engine.vocab, String(headerOf(engine, kind, DIM.level).vocab)),
  };
}

/**
 * 只读世界数据的单元取法（烘焙层用，加载期无状态）：层级读 place 表行的 regionLevel（该维度不可改，与运行期 dim 读数相同），取法同 unitAlong。
 * @param {{tables: Map<string, unknown>}} registry @param {Parameters<typeof ruleValue>[0] & {vocabDoc?: unknown}} docData @param {{kind: string, ancestorsOf: (id: string) => readonly string[]}} placeTree
 * @returns {(placeId: string) => string}
 */
export function staticUnitOf(registry, docData, placeTree) {
  const doc = Object(registry.tables.get(placeTree.kind));
  const rows = Object(doc.rows);
  const levelOf = (/** @type {string} */ id) => Object(rows[id])[DIM.level];
  const rankOf = rankReader(Object(docData).vocabDoc, String(Object(Object(doc.dimensions)[DIM.level]).vocab));
  const unitLevel = ruleValue(docData, SIM_TIERS, KEY.unitLevel);
  return (placeId) => unitAlong([placeId, ...placeTree.ancestorsOf(placeId)], levelOf, rankOf, unitLevel);
}

/**
 * 装配期核 rules.simTiers 的四键（卷二十七 §2.2 :141–:144 校验栏「加载失败」）：逐键按登记声明取一次，不合即 E-DIM-DOMAIN-RANGE，坏数据开局即拒（跳数暂只收 0，勘误 C4）。
 * @param {{docData: Parameters<typeof ruleValue>[0]}} engine
 */
export function checkSimTiers(engine) {
  for (const key of Object.values(KEY)) ruleValue(engine.docData, SIM_TIERS, key);
}

/** 地点的单元（R27-1.1）。 @param {SimEngine} engine @param {object} state @param {string} placeId @returns {string} */
export function unitOfPlace(engine, state, placeId) {
  const { levelOf, rankOf } = levelReaders(engine, state);
  return unitAlong([placeId, ...engine.bake.placeTree.ancestorsOf(placeId)], levelOf, rankOf, ruleValue(engine.docData, SIM_TIERS, KEY.unitLevel));
}

/**
 * kernelApi simUnitOf（卷二十七 :222）：地点行取自身的链；人取 zoneAt(pos) 的链（卷五 §4.1 规则 14）。没有地点的主体（没有 pos、或 zoneAt 为未知）归全局单元，返回 null。
 * @param {SimEngine} engine @param {object} state @param {string} subjectId @returns {string | null}
 */
export function simUnitOf(engine, state, subjectId) {
  const kind = kindOfEntity(engine, state, subjectId);
  if (kind === engine.bake.placeTree.kind) return unitOfPlace(engine, state, subjectId);
  const pos = tryDim(engine, state, kind, subjectId, DIM.pos);
  const here = pos === undefined ? null : zoneAt(engine, state, pos);
  return here === null ? null : unitOfPlace(engine, state, here);
}

/** 观察锚（R27-1.2）：玩家控制实体（social/control.mjs#controlledEntities）所在单元的集合；现场泡未建。 @param {SimEngine} engine @param {object} state @returns {Set<string>} */
function anchorsOf(engine, state) {
  /** @type {Set<string>} */
  const out = new Set();
  for (const id of controlledEntities(engine, state)) {
    const u = simUnitOf(engine, state, id);
    if (u !== null) out.add(u);
  }
  return out;
}

/**
 * simtier 有序族的三层（卷二十七 :118）：条目按 rank 升序，最细者为个体层、其次为规则层、最粗者为统计层。条目不足三条即 E-DIM-REF-MISSING。
 * @param {SimEngine} engine @returns {{individual: string, rule: string, stat: string}}
 */
function tiersOf(engine) {
  const entries = Object(Object(Object(Object(engine.vocab).families)[TIER_FAMILY]).entries);
  const ordered = Object.keys(entries).sort((a, b) => (Number(Object(entries[a])[RANK]) - Number(Object(entries[b])[RANK])) || cmp(a, b));
  const [individual, rule] = ordered;
  const stat = ordered[ordered.length - 1];
  if (rule === undefined || stat === rule) throw new KernelError('E-DIM-REF-MISSING', {}, `vocab family ${TIER_FAMILY}: needs ordered individual, rule and stat entries`);
  return { individual, rule, stat };
}

/** 该地点在 level 级的祖先（含自身；没有即 null）。 @param {SimEngine} engine @param {(id: string) => unknown} levelOf @param {string} id @param {unknown} level @returns {string | null} */
function ancestorAt(engine, levelOf, id, level) {
  const hit = [id, ...engine.bake.placeTree.ancestorsOf(id)].find((x) => levelOf(x) === level);
  return hit === undefined ? null : hit;
}

/**
 * kernelApi simTierOf（卷二十七 :226，R27-1.3）：h = 单元到最近观察锚的跳数；邻接未建，锚所在单元 h = 0、其余记不连通（无穷大）。
 * h ≤ individualMaxHops 为个体层；否则 h ≤ ruleMaxHops、或 ruleSharedAncestorLevel 非空且与某个锚在该级有共同祖先，为规则层；其余为统计层。档位 simDegrade 未建，按 0 级。
 * @param {SimEngine} engine @param {object} state @param {string} unitId @returns {string}
 */
export function simTierOf(engine, state, unitId) {
  const anchors = anchorsOf(engine, state);
  const h = anchors.has(unitId) ? 0 : Number.POSITIVE_INFINITY;
  const tiers = tiersOf(engine);
  if (h <= Number(ruleValue(engine.docData, SIM_TIERS, KEY.individualHops))) return tiers.individual;
  const shared = ruleValue(engine.docData, SIM_TIERS, KEY.sharedLevel);
  const { levelOf } = levelReaders(engine, state);
  const mine = shared === null ? null : ancestorAt(engine, levelOf, unitId, shared);
  const sharesAncestor = mine !== null && [...anchors].some((a) => ancestorAt(engine, levelOf, a, shared) === mine);
  if (h <= Number(ruleValue(engine.docData, SIM_TIERS, KEY.ruleHops)) || sharesAncestor) return tiers.rule;
  return tiers.stat;
}

/**
 * 有效层为个体层的单元 id（升序，冻结）。候选只是观察锚：邻接未建，个体层半径只收 0，不遍历全世界的单元。
 * @param {SimEngine} engine @param {object} state @returns {readonly string[]}
 */
export function individualUnits(engine, state) {
  const { individual } = tiersOf(engine);
  return Object.freeze([...anchorsOf(engine, state)].filter((u) => simTierOf(engine, state, u) === individual).sort(cmp));
}
