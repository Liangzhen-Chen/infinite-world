// 高度场与区格地形类（卷五 §4.3 规则 8 :659–:668、规则 9 :670；§4.1 规则 13 :500 区格代表地表高；卷二十七 R27-4.13 :570 区格派生缓存不进存档与存档摘要、R27-5.9 :634 缓存从空重建结果相同）。
// 「某区格多高、什么地形」全书只经本文件的读入口（surfaceAt、regionCellRep、regionCellCenter、cellClassAt）。坡度（slopeOf）现只由 cellClassAt 在条目要求坡度时求，无对外读者不导出。
// 地表高 h(x, y) = 控制面 + 起伏，截到 [surfaceElevationMinM, surfaceElevationMaxM]；水体足迹的区格再减河床修正量 δ（water-bed.mjs）。全程整数定点，除法向零截断（格点取整向下）。
// 起伏的格点噪声 hash(世界种子, w, 格点, k) 按卷二十七 R27-8.5 五段种子键取：seedKeyHex(grid, grid_relief, 世界种子, 格空间根地点, 时刻 0) 之下以 [w, 格点 x, 格点 y, k] 为项取均匀数。
// 世界种子只读一处：rules.gen.worldSeed（开局写进 state.genesis.worldSeed 的唯一来源；建筑足迹在开局前烘焙要用它，S2-G4b1 修改轮二主会话定），
// 开局与读档后由 checkWorldSeed 核 state 里的种子等于它；读入口保留 state 参数以固定接口；烘焙对象 engine.bake.heightfield 只存与种子无关的控制点、行信息与词表条目，
// 与种子有关的河床求值器按（世界种子）挂在烘焙对象的备忘上（kernel/memo.mjs#stateMemo，以烘焙对象为键），不在模块顶层，不进 state 与 saveDigest。
// 旧高度场零件（来历及 6 闸见 09de055ac:docs/卡档案/feat-s2-g4b1/开发.md）的控制面、起伏、地形类算法照搬，顶层 WeakMap 与非五段种子键重写。
// 常数只读 rules.grid；词表族经地点表维度登记取（terrain、waterKind），区格地形类族名 cellclass 是卷五 §2.2 的族代号；不认任何地点、地形或地形类 id。

import { KernelError } from '../../kernel/errors.mjs';
import { canonical, readPath } from '../../kernel/storage.mjs';
import { fixedUnits, fixedScale, fixedToNumber } from '../../kernel/det-math.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { ruleValue } from '../load/registry.mjs';
import { seedKeyHex, keyedUniform } from '../gen/sample.mjs';
import { regionCellOf, floorDiv } from './region-plan.mjs';
import { NEIGHBORS_4 } from './grid-geom.mjs';
import { createWaterBeds } from './water-bed.mjs';

// 规则表代号与键（world/rules/tables/grid.json，卷五 §2.3 :271；surfaceElevationMinM/MaxM 卷五 §4.1.1 :425；worldgen.json roleWaterbody 水体组件类）。
const GRID = 'grid';
const KEY = Object.freeze({ cellM: 'cellM', regionCellM: 'regionCellM', storeyM: 'storeyM', ctrlK: 'heightCtrlK', octaves: 'reliefOctaves', min: 'surfaceElevationMinM', max: 'surfaceElevationMaxM' });
const GEN = 'gen';
const ROLE_WATERBODY = 'roleWaterbody';
const WORLD_SEED = 'worldSeed';
// 地点表上读的节与维度（卷五 §4.1.1 :422 gridSpaces；§2.1 classes、terrain、anchorElevationM、waterKind、downstream、boundary）与词表条目字段（卷五 §2.2 terrain reliefM、reliefRough；water flowing；cellclass 各条件）。
const GRID_SPACES = 'gridSpaces';
const DIM = Object.freeze({ classes: 'classes', terrain: 'terrain', anchor: 'anchorElevationM', waterKind: 'waterKind', downstream: 'downstream', boundary: 'boundary' });
const TERRAIN = Object.freeze({ relief: 'reliefM', rough: 'reliefRough' });
const FLOWING = 'flowing';
const CELLCLASS_FAMILY = 'cellclass';
const CC = Object.freeze({ terrains: 'terrains', waterAny: 'waterAny', slopeRange: 'slopeRange', onRoad: 'onRoad', inSettlement: 'inSettlement', priority: 'priority' });
// 未建的地形类条件（未建数据门：加载即拒，写明等哪张卡）。
const UNBUILT = Object.freeze({
  [CC.onRoad]: '卷五 §4.1 规则 4 路网栅格化卡 S2-G4b2（道路、航道区格）',
  [CC.inSettlement]: '卷五 §4.6 站点类卡（挂 comp_settlement 的行）',
});
// 起伏格点噪声的种子键（卷二十七 R27-8.5 五段；抽取点登记在 world/rules/tables/seed-keys.json）：生成输入与时刻无关，时刻段取 0。
const RELIEF_TIME = 0;

const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (/** @type {unknown} */ v) => typeof v === 'number' && Number.isFinite(v);
const byCodePoint = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** @typedef {{w: number, x: number, y: number, z?: number}} Column */
/** @typedef {{id: string, x: bigint, y: bigint, elev: bigint | null}} ControlPoint */
/** @typedef {{terrains: readonly string[], waterAny: readonly string[], slope: readonly bigint[] | null, priority: number}} CellClassRule */
/** @typedef {Readonly<{w: number, root: string, cellF: bigint, sideF: bigint, storeyF: bigint, ctrlK: number, octaves: number, minF: bigint, maxF: bigint, controlPoints: readonly ControlPoint[], terrainOf: (id: string) => string, reliefOf: (terrain: string) => {amp: bigint, rough: bigint}, waterRowOf: (id: string) => string | null, waterKindOf: (id: string) => string | null, upstreamsOf: (id: string) => readonly string[], orderedOf: (id: string) => {xs: Int32Array, ys: Int32Array} | null, cellClasses: readonly (readonly [string, CellClassRule])[]}>} Heightfield */
/** @typedef {{bake: {heightfield: Heightfield, regions: import('./region-bake.mjs').Regions, placeTree: {ancestorsOf: (id: string) => readonly string[]}}, docData: Parameters<typeof ruleValue>[0], digestCap: {sha256Hex: (data: string, encoding: 'utf8') => string}}} HeightEngine */

/** 规则表里的正整数常数，否则 E-RULES-UNREGISTERED。 @returns {number} */
function positiveInt(/** @type {Parameters<typeof ruleValue>[0]} */ docData, /** @type {string} */ key) {
  const v = Number(ruleValue(docData, GRID, key));
  if (!Number.isSafeInteger(v) || v < 1) throw new KernelError('E-RULES-UNREGISTERED', {}, `heightfield: rules.${GRID}.${key} must be a positive integer`);
  return v;
}

/**
 * 加载期建高度场的与种子无关部分（卷五 §4.3 规则 8、9）：控制点 = 格空间里全部区域足迹行（层根除外）的形心与 anchorElevationM（形心取区域烘焙几何，规则 13）；
 * 行上的 terrain、水体行（挂 rules.gen.roleWaterbody 所指组件类）的 waterKind、downstream 与表序（flowing 为真且 boundary 非空，逐格写法）；cellclass 条目。
 * 加载核对：cellclass 条目形状；条件 onRoad、inSettlement 非空即未建数据门 E-ACT-WRITER-NOT-READY；每个有地形的区域行，其区格对任意坡度至少一条条目成立（规则 9，否则 E-GRID-CELL-NO-TERRAIN）。
 * @param {{tables: Map<string, unknown>}} registry @param {Parameters<typeof ruleValue>[0] & {vocabDoc?: unknown}} docData
 * @param {{kind: string, parentOf: ReadonlyMap<string, string | null>, ancestorsOf: (id: string) => readonly string[]}} placeTree
 * @param {import('./region-bake.mjs').Regions} regions @returns {Heightfield}
 */
export function bakeHeightfield(registry, docData, placeTree, regions) {
  const doc = Object(registry.tables.get(placeTree.kind));
  const rows = isObj(doc.rows) ? doc.rows : {};
  const dims = Object(doc.dimensions);
  const families = Object(Object(docData.vocabDoc).families);
  const entriesOf = (/** @type {string} */ family) => Object(Object(families[family]).entries);
  const terrainEntries = entriesOf(Object(dims[DIM.terrain]).vocab);
  const waterEntries = entriesOf(Object(dims[DIM.waterKind]).vocab);
  // 阶段性简化（总纲 1.3.3；12-06 盲审 Q2-7、PR #128 第 1 轮李白裁定）：地表格空间取号最小的那个（regions.spaces[0]），高度场只建它；
  // 别的格空间（地下、室内等）没有地形，地表高、层号、地类一律 null。
  // 原因：当前世界数据只有单一的地表格空间，其余格空间的地形规则（立体格、层高）尚无设计。
  // 退场条件：阶段 4a 立体格、多空间立卡时，改由 gridSpaces 数据显式声明地表空间，拆掉这里按 spaces[0] 取地表的约定，按格空间各建地形。
  const surfaceW = regions.spaces[0];
  const space = (Array.isArray(doc[GRID_SPACES]) ? doc[GRID_SPACES] : []).map(Object).find((s) => s.w === surfaceW);
  if (space === undefined || typeof space.root !== 'string') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `heightfield: grid space ${surfaceW} has no root place in ${GRID_SPACES}`);
  const surfaceRows = regions.rowsOf(surfaceW);
  const rowOf = (/** @type {string} */ id) => Object(rows[id]);
  const regionIds = new Set(surfaceRows);
  // 控制点（规则 8 控制面）：码点序，层根除外，没有区格的行没有形心、不作控制点；anchorElevationM 不是数即该点海拔未知（未知往下传，不顶替）。
  /** @type {ControlPoint[]} */
  const controlPoints = [];
  for (const id of [...surfaceRows].sort(byCodePoint)) {
    const geo = regions.geometryOf(id);
    if (id === space.root || geo === null) continue;
    const a = rowOf(id)[DIM.anchor];
    controlPoints.push(Object.freeze({ id, x: fixedUnits(geo.centroid[0]), y: fixedUnits(geo.centroid[1]), elev: isNum(a) ? fixedUnits(a) : null }));
  }
  // 水体行与 downstream 上游表（卷五 :663 上游 X 指 downstream 指向本行 D 的水体行）。
  const roleWater = String(ruleValue(docData, GEN, ROLE_WATERBODY));
  const isWater = (/** @type {string} */ id) => regionIds.has(id) && Array.isArray(rowOf(id)[DIM.classes]) && rowOf(id)[DIM.classes].includes(roleWater);
  /** @type {Map<string, string[]>} */
  const upstream = new Map();
  /** @type {Map<string, {xs: Int32Array, ys: Int32Array}>} */
  const ordered = new Map();
  for (const id of [...surfaceRows].sort(byCodePoint)) {
    if (!isWater(id)) continue;
    const r = rowOf(id);
    if (typeof r[DIM.downstream] === 'string') upstream.set(r[DIM.downstream], [...(upstream.get(r[DIM.downstream]) || []), id]);
    const b = r[DIM.boundary];
    if (Object(waterEntries[String(r[DIM.waterKind])])[FLOWING] === true && Array.isArray(b) && b.length > 0) {
      // 流水行只许逐格写（卷五 :490，region-plan 已在烘焙时核），表序即流向序。
      ordered.set(id, { xs: Int32Array.from(b, (c) => Object(c).x), ys: Int32Array.from(b, (c) => Object(c).y) });
    }
  }
  const waterRowOf = (/** @type {string} */ id) => [id, ...placeTree.ancestorsOf(id)].find(isWater) ?? null;
  const waterKindOf = (/** @type {string} */ id) => {
    const wr = waterRowOf(id);
    return wr === null || typeof rowOf(wr)[DIM.waterKind] !== 'string' ? null : String(rowOf(wr)[DIM.waterKind]);
  };
  // terrain 对区域足迹行必填（卷五:106 可空为否）：每个区域行须写 terrain，且所指 terrain 条目带 reliefM、reliefRough 两个数；缺即 E-DIM-STRUCT-FIELD，加载即拒，不留未知口子。
  /** @type {Map<string, string>} */
  const terrainById = new Map();
  /** @type {Map<string, {amp: bigint, rough: bigint}>} */
  const reliefByTerrain = new Map();
  for (const id of [...surfaceRows].sort(byCodePoint)) {
    const t = rowOf(id)[DIM.terrain];
    const e = Object(terrainEntries[String(t)]);
    if (typeof t !== 'string' || !isNum(e[TERRAIN.relief]) || !isNum(e[TERRAIN.rough])) {
      throw new KernelError('E-DIM-STRUCT-FIELD', {}, `heightfield: region row ${id} needs ${DIM.terrain} naming an entry with ${TERRAIN.relief} and ${TERRAIN.rough}`);
    }
    terrainById.set(id, t);
    reliefByTerrain.set(t, { amp: fixedUnits(e[TERRAIN.relief]), rough: fixedUnits(e[TERRAIN.rough]) });
  }
  const unreachable = (/** @type {string} */ what) => new KernelError('E-DIM-STRUCT-FIELD', {}, `heightfield: ${what} was not checked at load`);
  const terrainOf = (/** @type {string} */ id) => {
    const t = terrainById.get(id);
    if (t === undefined) throw unreachable(`region row ${id}`);
    return t;
  };
  const reliefOf = (/** @type {string} */ t) => {
    const r = reliefByTerrain.get(t);
    if (r === undefined) throw unreachable(`terrain ${t}`);
    return r;
  };
  const cellClasses = cellClassRules(entriesOf(CELLCLASS_FAMILY));
  const hf = Object.freeze({
    w: surfaceW, root: String(space.root),
    cellF: fixedUnits(positiveInt(docData, KEY.cellM)), sideF: fixedUnits(positiveInt(docData, KEY.regionCellM)), storeyF: fixedUnits(positiveInt(docData, KEY.storeyM)),
    ctrlK: positiveInt(docData, KEY.ctrlK), octaves: positiveInt(docData, KEY.octaves),
    minF: fixedUnits(Number(ruleValue(docData, GRID, KEY.min))), maxF: fixedUnits(Number(ruleValue(docData, GRID, KEY.max))),
    controlPoints: Object.freeze(controlPoints), terrainOf, reliefOf, waterRowOf, waterKindOf,
    upstreamsOf: (/** @type {string} */ id) => upstream.get(id) || [], orderedOf: (/** @type {string} */ id) => ordered.get(id) || null, cellClasses,
  });
  // 规则 9 兜底核对：每个有区格的区域行，按它的地形与所在水体的 waterKind，成立条目的坡度区间之并须盖住 [0, 1]。
  for (const id of surfaceRows) {
    const t = terrainOf(id);
    if (regions.geometryOf(id) === null) continue;
    const ranges = cellClasses.filter(([, r]) => classMatches(r, t, waterKindOf(id))).map(([, r]) => r.slope || [0n, fixedScale()]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    let reach = 0n;
    for (const [lo, hi] of ranges) if (lo <= reach && hi > reach) reach = hi;
    if (reach < fixedScale()) throw new KernelError('E-GRID-CELL-NO-TERRAIN', {}, `cellclass: no entry holds for some slope of ${id} (terrain ${t}, water ${String(waterKindOf(id))})`);
  }
  return hf;
}

/**
 * cellclass 条目 → 判据表（码点序）。条目形状不对即 E-DIM-STRUCT-FIELD；onRoad、inSettlement 非空即未建数据门（所需的道路区格、聚落行未建，不拿假值判）。
 * @param {Record<string, unknown>} entries @returns {readonly (readonly [string, CellClassRule])[]}
 */
function cellClassRules(entries) {
  /** @type {(readonly [string, CellClassRule])[]} */
  const out = [];
  for (const code of Object.keys(entries).sort(byCodePoint)) {
    const e = Object(entries[code]);
    for (const k of [CC.onRoad, CC.inSettlement]) {
      if (e[k] !== null && e[k] !== undefined) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `cellclass ${code}.${k}: not built yet, wait for ${UNBUILT[k]}`);
    }
    const s = e[CC.slopeRange];
    const [lo, hi, ...extra] = Array.isArray(s) ? s : [];
    const okSlope = s === null || s === undefined || (Array.isArray(s) && extra.length === 0 && isNum(lo) && isNum(hi) && lo <= hi);
    const ok = Array.isArray(e[CC.terrains]) && e[CC.terrains].every((t) => typeof t === 'string') && Array.isArray(e[CC.waterAny]) && e[CC.waterAny].every((t) => typeof t === 'string')
      && Number.isSafeInteger(e[CC.priority]) && okSlope;
    if (!ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `cellclass ${code}: needs terrains, waterAny (string lists), integer priority and slopeRange null or [lo, hi]`);
    out.push(Object.freeze([code, Object.freeze({
      terrains: Object.freeze([...e[CC.terrains]]), waterAny: Object.freeze([...e[CC.waterAny]]), priority: e[CC.priority],
      slope: Array.isArray(s) ? Object.freeze([fixedUnits(lo), fixedUnits(hi)]) : null,
    })]));
  }
  return Object.freeze(out);
}

/**
 * 条目对区格的地形与水体条件（卷五 :670）：terrain ∈ terrains；在水体足迹里时 waterKind ∈ waterAny（waterAny 空表示不限，同条 inSettlement「空表示不限」的写法），
 * 不在水体足迹里而 waterAny 非空即不成立。坡度另判。
 * @param {CellClassRule} r @param {string} terrain @param {string | null} water
 */
function classMatches(r, terrain, water) {
  if (!r.terrains.includes(terrain)) return false;
  if (water === null) return r.waterAny.length === 0;
  return r.waterAny.length === 0 || r.waterAny.includes(water);
}

/** 高度场摘要（只供 verifyBake 核两次构建一致）：控制点与地形类判据规范序列化后交摘要能力。 @param {{digestCap: {sha256Hex: (data: string, encoding: 'utf8') => string}}} engine @param {Heightfield} hf */
export function heightfieldDigest(engine, hf) {
  const big = (/** @type {bigint | null} */ v) => (v === null ? null : String(v));
  return engine.digestCap.sha256Hex(canonical({
    w: hf.w, root: hf.root,
    points: hf.controlPoints.map((p) => [p.id, big(p.x), big(p.y), big(p.elev)]),
    classes: hf.cellClasses.map(([code, r]) => [code, r.terrains, r.waterAny, r.priority, r.slope === null ? null : r.slope.map(big)]),
  }), 'utf8');
}

// ---------- 地表高（卷五 §4.3 规则 8） ----------

/** 本次求值的世界种子与起伏键底（按世界种子各一份；格点噪声只在一次求值内共用一个局部 Map，有无它结果相同）。 @typedef {{engine: HeightEngine, seed: number, base: string, uniform: ReturnType<typeof keyedUniform>, corners: Map<string, bigint>}} Ctx */

/** @param {HeightEngine} engine @returns {Ctx} */
function ctxOf(engine) {
  const seed = Number(ruleValue(engine.docData, GEN, WORLD_SEED));
  const base = seedKeyHex('grid', 'grid_relief', engine, seed, engine.bake.heightfield.root, RELIEF_TIME);
  return { engine, seed, base, uniform: keyedUniform(engine), corners: new Map() };
}

/** 第 k 级格点 (gi, gj) 的定点噪声值，映射到 [−1, 1]。 @param {Ctx} ctx @param {bigint} gi @param {bigint} gj @param {number} k @returns {bigint} */
function cornerNoise(ctx, gi, gj, k) {
  const part = canonical([ctx.engine.bake.heightfield.w, Number(gi), Number(gj), k]);
  const hit = ctx.corners.get(part);
  if (hit !== undefined) return hit;
  const scale = fixedScale();
  const { u, range } = ctx.uniform(ctx.base, part);
  const v = (u * (scale + scale)) / range - scale;
  ctx.corners.set(part, v);
  return v;
}

/**
 * 起伏：振幅 amp、衰减比 rough，叠 reliefOctaves 级；第 k 级格点间距 regionCellM ÷ 2^k，格点间先 x 后 y 双线性插值。qx、qy 为列的定点米坐标。
 * @param {Ctx} ctx @param {{amp: bigint, rough: bigint}} relief @param {bigint} qx @param {bigint} qy @returns {bigint}
 */
function reliefAt(ctx, relief, qx, qy) {
  const hf = ctx.engine.bake.heightfield;
  const scale = fixedScale();
  let amp = relief.amp;
  let total = 0n;
  for (let k = 0; k < hf.octaves; k += 1) {
    const spacing = hf.sideF >> BigInt(k);
    if (spacing === 0n) throw new KernelError('E-DET-DOMAIN', {}, `heightfield: rules.${GRID}.${KEY.octaves} ${hf.octaves} exceeds the fixed-point resolution of ${KEY.regionCellM}`);
    const i = floorDiv(qx, spacing);
    const j = floorDiv(qy, spacing);
    const tx = ((qx - i * spacing) * scale) / spacing;
    const ty = ((qy - j * spacing) * scale) / spacing;
    const v00 = cornerNoise(ctx, i, j, k);
    const v10 = cornerNoise(ctx, i + 1n, j, k);
    const v01 = cornerNoise(ctx, i, j + 1n, k);
    const v11 = cornerNoise(ctx, i + 1n, j + 1n, k);
    const top = v00 + ((v10 - v00) * tx) / scale;
    const bottom = v01 + ((v11 - v01) * tx) / scale;
    total += (amp * (top + ((bottom - top) * ty) / scale)) / scale;
    amp = (amp * relief.rough) / scale;
  }
  return total;
}

/**
 * 控制面：形心离该列最近的 heightCtrlK 个控制点（并列取 id 码点序小）按距离平方反比加权平均 anchorElevationM；恰在某点上取该点的值；入选点里有海拔未知者即未知。
 * 权 w_i = Π_{j≠i} d_j²（通分，整数精确）。没有控制点即未知。
 * @param {Heightfield} hf @param {bigint} qx @param {bigint} qy @returns {bigint | null}
 */
function controlSurface(hf, qx, qy) {
  /** @type {{id: string, d2: bigint, elev: bigint | null}[]} */
  const picked = [];
  const before = (/** @type {{id: string, d2: bigint}} */ a, /** @type {{id: string, d2: bigint}} */ b) => a.d2 < b.d2 || (a.d2 === b.d2 && a.id < b.id);
  for (const p of hf.controlPoints) {
    const dx = p.x - qx;
    const dy = p.y - qy;
    const cand = { id: p.id, d2: dx * dx + dy * dy, elev: p.elev };
    if (picked.length >= hf.ctrlK && !before(cand, picked[picked.length - 1])) continue;
    let at = picked.length;
    while (at > 0 && before(cand, picked[at - 1])) at -= 1;
    picked.splice(at, 0, cand);
    if (picked.length > hf.ctrlK) picked.pop();
  }
  if (picked.length === 0) return null;
  const on = picked.find((p) => p.d2 === 0n);
  if (on !== undefined) return on.elev;
  let num = 0n;
  let den = 0n;
  for (const [i, p] of picked.entries()) {
    if (p.elev === null) return null;
    let w = 1n;
    picked.forEach((q, j) => { if (j !== i) w *= q.d2; });
    num += p.elev * w;
    den += w;
  }
  return num / den;
}

/** 区格 (rx, ry) 中心那一列的细格序号（区格中心 = (2r + 1) × regionCellM ÷ 2，换细格向下取整）。 @param {Heightfield} hf @param {number} r */
const centerOf = (hf, r) => Number(floorDiv((BigInt(r) + BigInt(r) + 1n) * hf.sideF, hf.cellF + hf.cellF));

/**
 * regionCellCenter（卷五 :501 区格中心列）：区格 (rx, ry) 中心那一列的位置 {w, x, y}（细格序号，不含层）。区格换中心列只经这里。
 * @param {HeightEngine} engine @param {number} rx @param {number} ry @returns {{w: number, x: number, y: number}}
 */
export function regionCellCenter(engine, rx, ry) {
  const hf = engine.bake.heightfield;
  return { w: hf.w, x: centerOf(hf, rx), y: centerOf(hf, ry) };
}

/**
 * 一列未修正的地表高 h₀（定点米）：控制面 + 起伏（振幅取该列所属最深区域行的 terrain 条目），截到取值域。不在格空间（卷五:499 外包框外为未知）、控制面未知为 null；区域行的地形与振幅加载期已核必有。
 * @param {Ctx} ctx @param {number} x @param {number} y @returns {bigint | null}
 */
function h0Column(ctx, x, y) {
  const { regions, heightfield: hf } = ctx.engine.bake;
  const owner = regions.ownerAt({ w: hf.w, x, y });
  if (owner === null) return null;
  const relief = hf.reliefOf(hf.terrainOf(owner));
  const qx = BigInt(x) * hf.cellF;
  const qy = BigInt(y) * hf.cellF;
  const surface = controlSurface(hf, qx, qy);
  if (surface === null) return null;
  const h = surface + reliefAt(ctx, relief, qx, qy);
  return h < hf.minF ? hf.minF : h > hf.maxF ? hf.maxF : h;
}

/** 区格代表的 h₀（中心列）。 @param {Ctx} ctx @param {number} rx @param {number} ry */
const h0Region = (ctx, rx, ry) => h0Column(ctx, centerOf(ctx.engine.bake.heightfield, rx), centerOf(ctx.engine.bake.heightfield, ry));

/**
 * 某区域行足迹的全部区格（含后代所占；外包矩形内逐格查最深归属）。
 * @param {HeightEngine} engine @param {string} id @returns {{xs: Int32Array, ys: Int32Array}}
 */
function regionCellsOf(engine, id) {
  const { regions, heightfield: hf, placeTree } = engine.bake;
  const geo = regions.geometryOf(id);
  /** @type {number[]} */
  const xs = [];
  /** @type {number[]} */
  const ys = [];
  if (geo !== null) {
    const [x0, y0, x1, y1] = geo.bbox;
    for (let ry = y0; ry < y1; ry += 1) for (let rx = x0; rx < x1; rx += 1) {
      const o = regions.ownerAt({ w: hf.w, x: centerOf(hf, rx), y: centerOf(hf, ry) });
      if (o !== null && (o === id || placeTree.ancestorsOf(o).includes(id))) { xs.push(rx); ys.push(ry); }
    }
  }
  return { xs: Int32Array.from(xs), ys: Int32Array.from(ys) };
}

/** 本世界种子的河床求值器（挂烘焙对象的备忘，同种子一份）。 @param {Ctx} ctx */
function bedsOf(ctx) {
  const { engine } = ctx;
  const hf = engine.bake.heightfield;
  return stateMemo(hf, engine, ['waterBeds', ctx.seed], () => {
    const own = ctxOf(engine);
    return createWaterBeds({
      upstreamsOf: hf.upstreamsOf,
      orderedOf: hf.orderedOf,
      cellsOf: (id) => hf.orderedOf(id) || regionCellsOf(engine, id),
      h0At: (x, y) => h0Region(own, x, y),
    });
  }, [['genesis']]);
}

/**
 * 一列的地表高（定点米）：h₀，若该列所在区格在水体足迹里再减河床修正量 δ = h₀(中心列) − bed（卷五 :668，区格内起伏保留）。未知为 null。
 * @param {Ctx} ctx @param {number} x @param {number} y @returns {bigint | null}
 */
function heightColumn(ctx, x, y) {
  const { regions, heightfield: hf } = ctx.engine.bake;
  const h0 = h0Column(ctx, x, y);
  const owner = regions.ownerAt({ w: hf.w, x, y });
  const water = owner === null ? null : hf.waterRowOf(owner);
  if (h0 === null || water === null) return h0;
  const r = regionCellOf(hf.cellF, hf.sideF, { x, y });
  const center = h0Region(ctx, r.x, r.y);
  const bed = bedsOf(ctx).bedAt(water, r.x, r.y);
  return center === null || bed === null ? null : h0 - (center - bed);
}

/**
 * 一列的地表高 heightM（米）与地表层号 storey = floor(h ÷ storeyM)（卷五 §4.3 规则 8）。位置不是格、不在高度场的格空间或外包框里、高度未知为 null。
 * 逐列取值的读者（细格基底、现场泡）未建，本卡只经 surfaceAt 取区格代表列（主会话：没有读者的导出不留）。
 * @param {HeightEngine} engine @param {object} state @param {unknown} pos @returns {{heightM: number, storey: number} | null}
 */
function columnSurface(engine, state, pos) {
  const p = Object(pos);
  const hf = engine.bake.heightfield;
  if (!isObj(pos) || p.w !== hf.w || !Number.isSafeInteger(p.x) || !Number.isSafeInteger(p.y)) return null;
  const h = heightColumn(ctxOf(engine), p.x, p.y);
  return h === null ? null : Object.freeze({ heightM: fixedToNumber(h), storey: Number(floorDiv(h, hf.storeyF)) });
}

/**
 * groundStoreyAt（卷五 §4.1 规则 11 :496「绝对层偏移 o 的一层落在锚点所在列地表层号 + 1 + o」）：位置那一列的地表层号；建筑足迹烘焙（footprint.mjs）经它落层，
 * 不再读 anchor.z（S2-G4b1 修改轮二主会话定：落位高度派生）。位置不在格空间里或高度未知为 null。只读烘焙层与世界数据，开局前可调。
 * @param {HeightEngine} engine @param {unknown} pos @returns {number | null}
 */
export function groundStoreyAt(engine, pos) {
  const s = columnSurface(engine, null, pos);
  return s === null ? null : s.storey;
}

/**
 * 世界种子一致核对：高度场与建筑足迹按 rules.gen.worldSeed 烘焙，开局与读档复演后 state.genesis.worldSeed 须等于它，不等即 E-REPLAY-DIVERGE {bake: 'footprints'}
 * （菜单选种子的卡把足迹烘焙改为按种子重建之前，种子只此一个来源）。
 * @param {HeightEngine & {P: Readonly<Record<string, Function>>}} engine @param {object} state
 */
export function checkWorldSeed(engine, state) {
  const inState = readPath(state, engine.P.genesis_worldSeed());
  const baked = ruleValue(engine.docData, GEN, WORLD_SEED);
  if (inState !== baked) throw new KernelError('E-REPLAY-DIVERGE', { bake: 'footprints' }, `genesis.worldSeed ${JSON.stringify(inState)} differs from rules.${GEN}.${WORLD_SEED} ${JSON.stringify(baked)} the heightfield and footprints were baked with`);
}

/**
 * surfaceAt（卷五 §4.3 规则 8；§4.1 规则 13 :500 区格代表地表高）：位置所在区格中心那一列的地表高 heightM（米，水体区格即河床高）与地表层号 storey = floor(h ÷ storeyM)。
 * 位置不是格、不在高度场的格空间或外包框里、高度未知为 null。
 * @param {HeightEngine} engine @param {object} state @param {unknown} pos 区格内任一位置 @returns {{heightM: number, storey: number} | null}
 */
export function surfaceAt(engine, state, pos) {
  const p = Object(pos);
  const hf = engine.bake.heightfield;
  if (!isObj(pos) || p.w !== hf.w || !Number.isSafeInteger(p.x) || !Number.isSafeInteger(p.y)) return null;
  const r = regionCellOf(hf.cellF, hf.sideF, p);
  return columnSurface(engine, state, regionCellCenter(engine, r.x, r.y));
}

/**
 * regionCellRep（卷五 :501、:505 区格代表格）：位置所在区格中心列地表层那一格，coarse 为真。高度未知或区格不在格空间里为 null。
 * @param {HeightEngine} engine @param {object} state @param {unknown} pos 区格内任一位置 @returns {{w: number, x: number, y: number, z: number, coarse: true} | null}
 */
export function regionCellRep(engine, state, pos) {
  const s = surfaceAt(engine, state, pos);
  if (s === null) return null;
  const hf = engine.bake.heightfield;
  const r = regionCellOf(hf.cellF, hf.sideF, Object(pos));
  return Object.freeze({ ...regionCellCenter(engine, r.x, r.y), z: s.storey, coarse: true });
}

/** 区格代表地表高（定点米）。 @param {Ctx} ctx @param {number} rx @param {number} ry */
const regionHeight = (ctx, rx, ry) => heightColumn(ctx, centerOf(ctx.engine.bake.heightfield, rx), centerOf(ctx.engine.bake.heightfield, ry));

/** 坡度（定点；卷五 §4.3 规则 8）：相邻（四邻）区格代表地表高差绝对值的最大者 ÷ regionCellM，截到 [0, 1]；格空间外的邻格不计，任一需要的高未知即未知。 @param {Ctx} ctx @param {number} rx @param {number} ry @returns {bigint | null} */
function slopeOf(ctx, rx, ry) {
  const { regions, heightfield: hf } = ctx.engine.bake;
  const h = regionHeight(ctx, rx, ry);
  if (h === null) return null;
  let most = 0n;
  for (const [dx, dy] of NEIGHBORS_4) {
    if (regions.ownerAt({ w: hf.w, x: centerOf(hf, rx + dx), y: centerOf(hf, ry + dy) }) === null) continue;
    const n = regionHeight(ctx, rx + dx, ry + dy);
    if (n === null) return null;
    const d = n > h ? n - h : h - n;
    if (d > most) most = d;
  }
  const s = (most * fixedScale()) / hf.sideF;
  return s > fixedScale() ? fixedScale() : s;
}

/**
 * cellClassAt（卷五 §4.3 规则 9）：位置所在区格的地形类代号 = 对它成立且 priority 最大的 cellclass 条目（并列取代号码点序最小）。
 * 地形取所属最深区域行的 terrain，水体取所在水体足迹行的 waterKind；坡度只在候选条目有 slopeRange 时才求。位置在格空间外、或要的坡度未知为 null（区域行地形加载期已核必有）；
 * 没有条目成立即 E-GRID-CELL-NO-TERRAIN（加载期 bakeHeightfield 已核兜底，走到这里即数据或核对有缺口）。
 * @param {HeightEngine} engine @param {object} state @param {unknown} pos @returns {string | null}
 */
export function cellClassAt(engine, state, pos) {
  const { regions, heightfield: hf } = engine.bake;
  const p = Object(pos);
  if (!isObj(pos) || p.w !== hf.w || !Number.isSafeInteger(p.x) || !Number.isSafeInteger(p.y)) return null;
  const owner = regions.ownerAt(p);
  if (owner === null) return null;
  const terrain = hf.terrainOf(owner);
  const water = hf.waterKindOf(owner);
  const cands = hf.cellClasses.filter(([, r]) => classMatches(r, terrain, water));
  /** @type {bigint | null | undefined} */
  let slope;
  if (cands.some(([, r]) => r.slope !== null)) {
    const rc = regionCellOf(hf.cellF, hf.sideF, p);
    slope = slopeOf(ctxOf(engine), rc.x, rc.y);
    if (slope === null) return null;
  }
  let best = null;
  let bestP = 0;
  for (const [code, r] of cands) {
    if (r.slope !== null && (slope === undefined || slope === null || slope < r.slope[0] || slope > r.slope[1])) continue;
    if (best === null || r.priority > bestP) { best = code; bestP = r.priority; }
  }
  if (best === null) throw new KernelError('E-GRID-CELL-NO-TERRAIN', {}, `cellClassAt: no cellclass entry holds at ${canonical([p.w, p.x, p.y])} (terrain ${terrain})`);
  return best;
}

/**
 * 位置所在的区格是不是水面：由它的地形类说了算（cellClassAt）——对它成立的那个地形类条目带水体条件（cellclass 条目的 waterAny 非空，如河、湖、海的水面）即是；
 * 井下的含水层不是水面（它的水体类不在任何地形类的 waterAny 里）。读不出地形类（位置在格空间外、要的坡度未知）为 null，不当作是或不是。
 * 走到半路倒下的人不落在水里（rules/travel/trip.mjs#spotOnLine）。
 * @param {HeightEngine} engine @param {object} state @param {unknown} pos @returns {boolean | null}
 */
export function onWaterAt(engine, state, pos) {
  const code = cellClassAt(engine, state, pos);
  if (code === null) return null;
  const rule = engine.bake.heightfield.cellClasses.find(([c]) => c === code);
  return rule !== undefined && rule[1].waterAny.length > 0;
}
