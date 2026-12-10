// 格与地点的读法（卷五 §4.1 规则 12 zoneAt、规则 14 landCell，§4.2 规则 12 bearingView，§4.1.2 :444 包含树；S2-P 草案 §3 第 3–5、12 行）。
// 全书「一格属于哪个地点」「两位置的方位角」只经本文件（卷五 S5-10）；几何来自烘焙层 engine.bake.footprints（建筑足迹，rules/place/footprint.mjs）、
// engine.bake.regions（区域足迹，rules/place/region-bake.mjs，S2-G4a）与包含树 engine.bake.placeTree。房间、体积足迹未建。
// landCell 落建筑与区域（区域取区格中心列地表层那一格，卷五 :501、:505，地表层号只经 rules/place/heightfield.mjs，S2-G4b1）；房间、体积足迹与细格（coarse 假）走未建数据门 E-ACT-WRITER-NOT-READY。
// 不写状态，同输入同结果；不认任何地点、组件类或形制 id。

import { KernelError } from '../../kernel/errors.mjs';
import { atan } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { keyedHex } from '../gen/sample.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { canonical, kindOfEntity } from '../../kernel/storage.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { cellKey, isCell } from './footprint.mjs';
import { regionCellRep, regionCellCenter } from './heightfield.mjs';

// atan 查表所在规则表（rules.detNumeric.fnTables.atan，卷二十七 §2.2 :171）：取输入标度。
const DET = 'detNumeric';
const FN_TABLES = 'fnTables';
const ATAN = 'atan';
const GRID = 'grid';
const FULL_TURN_DEG = 'fullTurnDeg';
// 未建的足迹与精度去处（未建数据门：拒收并写明等哪张卡）。
const UNBUILT = Object.freeze({
  footprint: '卷五房间、体积足迹卡（规则 11）',
  fine: '卷二十七现场泡卡（coarse 为假的可立足细格，卷五 §4.5 规则 5）',
});
const notReady = (/** @type {string} */ what, /** @type {string} */ card) => new KernelError('E-ACT-WRITER-NOT-READY', {}, `${what}: not built yet, wait for ${card}`);

/** @typedef {{w: number, x: number, y: number, z: number, coarse?: boolean}} Pos */
/** @typedef {import('./heightfield.mjs').HeightEngine & {bake: {footprints: import('./footprint.mjs').Footprints, regions: import('./region-bake.mjs').Regions, placeTree: {kind: string, ancestorsOf: (id: string) => readonly string[]}}}} ZoneEngine */

/**
 * zoneAt（卷五 §4.1 规则 12）：包含该格的足迹中在包含树上最深的一行。候选 = 占该格的建筑足迹各行，加该格所在区格归属的最深区域行（区域足迹占整列，S2-G4a）；
 * 同深并列只可能是同父兄弟重叠，已由加载核对拒（checkFootprints、checkBuildingRegions、离线划分）；仍出现即抛 E-GRID-SIBLING-OVERLAP，不按 id 取胜。不是格、格空间不是烘焙所记的、或在外包框外且不在任何建筑里为 null。
 * coarse 位置照样按所存格求。只读烘焙层，与状态无关，按格记在烘焙层对象上（同 ownCells）。
 * @param {ZoneEngine} engine @param {object} state @param {unknown} pos @returns {string | null}
 */
export function zoneAt(engine, state, pos) {
  const { w, x, y, z } = Object(pos);
  return !isCell(pos) ? deepestAt(engine, pos) : stateMemo(engine.bake, undefined, [ZONE_MEMO, w, x, y, z], () => deepestAt(engine, pos), OWN_CELLS_INPUTS);
}
const ZONE_MEMO = 'rules/place/zone.mjs#zoneAt';

/** zoneAt 的取值（不缓存）。 @param {ZoneEngine} engine @param {unknown} pos @returns {string | null} */
function deepestAt(engine, pos) {
  const { footprints, regions, placeTree } = engine.bake;
  const region = cellKey(pos) === null ? null : regions.ownerAt(pos);
  const hits = region === null ? footprints.claimantsAt(pos) : [...footprints.claimantsAt(pos), region];
  let best = null;
  let depth = -1;
  for (const id of hits) {
    const d = placeTree.ancestorsOf(id).length;
    // 同深并列 = 同父兄弟足迹相交，卷五 :462 规则 3 由加载核对（checkFootprints、checkBuildingRegions、离线划分）挡在开局之前；仍出现即数据或核对有缺口，抛错，不按 id 定输赢。
    if (d === depth) throw new KernelError('E-GRID-SIBLING-OVERLAP', {}, `zoneAt: ${String(best)} and ${id} both hold cell ${String(cellKey(pos))} at the same depth`);
    if (d > depth) { best = id; depth = d; }
  }
  return best;
}

/** 主体此刻所在的地点；没有位置或不在任何地点里为 null。 @param {ZoneEngine & Parameters<typeof kindOfEntity>[0]} engine @param {object} state @param {string} subject @returns {string | null} */
export function placeOf(engine, state, subject) {
  const pos = dimOrNull(engine, state, kindOfEntity(engine, state, subject), subject, 'pos')?.value;
  return pos === null || pos === undefined ? null : zoneAt(engine, state, pos);
}

/**
 * placeChainOf（卷五 §4.1.2 :444 包含树）：[zoneAt(pos), …其祖先由近到远]；zoneAt 为 null 即空表。供菜单「我在哪」用，不另算几何。
 * @param {ZoneEngine} engine @param {object} state @param {unknown} pos @returns {readonly string[]}
 */
export function placeChainOf(engine, state, pos) {
  const here = zoneAt(engine, state, pos);
  return here === null ? Object.freeze([]) : Object.freeze([here, ...engine.bake.placeTree.ancestorsOf(here)]);
}

/** 位置 pos 是不是在地点 place 里（所在地点或其祖先是它）。就地取用、就地吃喝的写者与菜单候选同用这一处。 @param {ZoneEngine} engine @param {object} state @param {unknown} pos @param {string} place @returns {boolean} */
/**
 * 进这处地点要不要许可（accessClass 所指 access 条目的 needsGrant；卷五 §4.13）。读不到 accessClass 为 null（不知道，不当作要或不要）。
 * 菜单落脚处判据（act/catalog.mjs）与常住者知道的公共地标（social/observer.mjs）同一处判。
 * @param {{bake: {placeTree: {kind: string}}, registry: {tables: Map<string, unknown>}, vocab: unknown}} engine @param {object} state @param {string} place @returns {boolean | null}
 */
export function needsGrant(engine, state, place) {
  const kind = engine.bake.placeTree.kind;
  const fact = dimOrNull(engine, state, kind, place, ACCESS_DIM);
  if (fact === null) return null;
  const fam = Object(Object(Object(engine.registry.tables.get(kind)).dimensions)[ACCESS_DIM]).vocab;
  return Object(Object(Object(Object(Object(engine.vocab).families)[fam]).entries)[String(fact.value)]).needsGrant === true;
}
const ACCESS_DIM = 'accessClass';

export const inPlace = (engine, state, pos, place) => placeChainOf(engine, state, pos).includes(place);

/**
 * landCell（卷五 §4.1 规则 14 落格 :501）：只在 place 的足迹里、且 zoneAt 恰为 place 的格中取；coarse 为真时：建筑足迹按 hash(seedKey, 格序号) 取最小者；
 * 区域足迹按 hash(seedKey, 区格序号) 依次看各区格（区格序号 = [w, 区格 x, 区格 y]），取该区格中心列地表层那一格（heightfield.mjs#regionCellRep），第一个 zoneAt 恰为 place 的即是。
 * hash 经 rules/gen/sample.mjs#keyedHex（种子键下一项的 sha256，与骰值键同一取法）。place 是房间、体积（未建）或 coarse 不为真即未建数据门；
 * 没有一格可落（足迹全被更深后代占了、或各区格高度未知）即 E-GRID-LAND-UNKNOWN。kind 本阶段只收不判（物的承面要求随批次写者卡）。
 * @param {ZoneEngine} engine @param {object} state @param {{place: string, kind: string, seedKey: string, coarse: boolean}} arg @returns {Pos}
 */
export function landCell(engine, state, arg) {
  const { place, seedKey, coarse } = Object(arg);
  if (coarse !== true) throw notReady(`landCell ${String(place)} coarse ${String(coarse)}`, UNBUILT.fine);
  if (typeof seedKey !== 'string' || seedKey === '') throw new KernelError('E-EFF-PARAM', {}, 'landCell: seedKey must be a non-empty string');
  const cells = engine.bake.footprints.cellsOf(String(place));
  const best = cells.length > 0 ? landBuilding(engine, state, String(place), seedKey, cells) : landRegion(engine, state, String(place), seedKey);
  if (best === null) throw new KernelError('E-GRID-LAND-UNKNOWN', {}, `landCell ${String(place)}: no cell of its footprint resolves to it`);
  return Object.freeze({ w: best.w, x: best.x, y: best.y, z: best.z, coarse: true });
}

/** 建筑足迹：zoneAt 恰为 place 的细格中 hash(seedKey, 格序号) 最小者。 @param {ZoneEngine} engine @param {object} state @param {string} place @param {string} seedKey @param {readonly Pos[]} cells @returns {Pos | null} */
function landBuilding(engine, state, place, seedKey, cells) {
  let best = null;
  let bestHash = '';
  for (const { cell, key } of ownCells(engine, state, place, cells)) {
    const h = keyedHex(engine, seedKey, key);
    if (best === null || h < bestHash) { best = cell; bestHash = h; }
  }
  return best;
}

// 建筑足迹里 zoneAt 恰为该建筑的细格（FIX-0C 开局性能）：zoneAt 只读烘焙层（足迹、区域、包含树），与状态无关，同一建筑每落一人都重算全部格即开局热点；
// 按建筑经 stateMemo 挂在烘焙层对象上记一次（烘焙层只读、不经内核写，依赖键代号恒定；可丢弃重建，不进 saveDigest），格序照足迹原序。
const OWN_CELLS_MEMO = 'rules/place/zone.mjs#ownCells';
const OWN_CELLS_INPUTS = Object.freeze([Object.freeze(['footprints'])]);

/** 每格连同它的格序号。 @param {ZoneEngine} engine @param {object} state @param {string} place @param {readonly Pos[]} cells @returns {ReadonlyArray<Readonly<{cell: Pos, key: string}>>} */
function ownCells(engine, state, place, cells) {
  return stateMemo(engine.bake, undefined, [OWN_CELLS_MEMO, place], () => Object.freeze(cells.filter((c) => deepestAt(engine, c) === place).map((cell) => Object.freeze({ cell, key: String(cellKey(cell)) }))), OWN_CELLS_INPUTS);
}

/**
 * 区域足迹：外包矩形内归属最深行恰为 place 的区格，按 hash(seedKey, 区格序号) 升序依次取代表格，第一个 zoneAt 恰为 place 的即是（代表格落进建筑足迹的跳过）。
 * place 不是区域行即未建数据门（房间、体积）。
 * @param {ZoneEngine} engine @param {object} state @param {string} place @param {string} seedKey @returns {Pos | null}
 */
function landRegion(engine, state, place, seedKey) {
  const { regions } = engine.bake;
  const geo = regions.geometryOf(place);
  if (geo === null) throw notReady(`landCell ${place}: not a building or region footprint`, UNBUILT.footprint);
  const [x0, y0, x1, y1] = geo.bbox;
  /** @type {{h: string, pos: {w: number, x: number, y: number}}[]} */
  const order = [];
  const w = regions.spaceOf(place);
  if (w === null) throw notReady(`landCell ${place}: region row has no grid space`, UNBUILT.footprint);
  for (let ry = y0; ry < y1; ry += 1) for (let rx = x0; rx < x1; rx += 1) {
    const inCell = { ...regionCellCenter(engine, rx, ry), w };
    if (regions.ownerAt(inCell) !== place) continue;
    order.push({ h: keyedHex(engine, seedKey, canonical([w, rx, ry])), pos: inCell });
  }
  order.sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : 0));
  for (const { pos } of order) {
    const rep = regionCellRep(engine, state, pos);
    if (rep !== null && zoneAt(engine, state, rep) === place) return rep;
  }
  return null;
}

/**
 * bearingView（卷五 §4.2 规则 12）：a 到 b 的方位角，正北（+y）为 0、顺时针（+x 为东），取值 [0, fullTurnDeg)。
 * 经 det-math atan 查表（卷二十七 R27-5.2）全程整数：turn = {num, den} 是方位角占整圈的比（den 为整圈的定点弧度，由 atan(1) 连翻三倍得出，不写 π 常数）；
 * bearingDeg = num × fullTurnDeg ÷ den（atan 表输出标度截断后折成数）。两位置不在同一格空间、或平面重合即未知：bearingDeg 与 turn 为 null。
 * dx、dy 换米同乘 cellM，比值不变，故直接用细格序号差。relative（相对 facing 的前后左右档）待卷五规则 13 的数据，本卡给 null。
 * @param {ZoneEngine} engine @param {object} state @param {Pos} a @param {Pos} b @param {number | null} facing
 * @returns {{bearingDeg: number | null, turn: {num: bigint, den: bigint} | null, relative: null}}
 */
export function bearingView(engine, state, a, b, facing) {
  const unknown = { bearingDeg: null, turn: null, relative: null };
  if (cellKey(a) === null || cellKey(b) === null || a.w !== b.w) return unknown;
  const dx = BigInt(b.x - a.x);
  const dy = BigInt(b.y - a.y);
  if (dx === 0n && dy === 0n) return unknown;
  const row = Object(Object(ruleValue(engine.docData, DET, FN_TABLES))[ATAN]);
  const inScale = BigInt(row.inScale);
  const outScale = BigInt(row.outScale);
  const quarterPi = atan(inScale);
  const halfPi = quarterPi + quarterPi;
  const pi = halfPi + halfPi;
  const full = pi + pi;
  let theta;
  if (dy === 0n) theta = dx > 0n ? halfPi : pi + halfPi;
  else {
    const t = atan((dx * inScale) / dy);
    theta = dy > 0n ? (t < 0n ? t + full : t) : pi + t;
  }
  const deg = (theta * BigInt(Number(ruleValue(engine.docData, GRID, FULL_TURN_DEG))) * outScale) / full;
  return { bearingDeg: Number(deg) / Number(outScale), turn: { num: theta, den: full }, relative: null };
}
