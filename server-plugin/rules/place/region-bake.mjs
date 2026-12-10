// 区域足迹烘焙产物的读法（卷五 §4.1 规则 12、13 :499–:500；卷二十七 R27-4.13 :570 区格派生缓存不进存档与存档摘要、R27-5.9 :634 缓存从空重建结果相同；
// S2-G4a 草案 §2.3，主会话 Q1 甲与产物公开格式）。产物 world/bake/grid-w0.json 由离线工具 tools/bake/build-grid.mjs 用 region-plan.mjs#planRegions 烘出、随仓库提交，
// 装配层 index.mjs#capsOf 读入经 caps.bakes.grid 交 mountKernel（每个格空间一份 grid-w<w>.json，12-06 盲审 Q2-7 起可多份）；本文件只读它：核头里的输入摘要与算法版本（不符即拒绝开局 E-REPLAY-DIVERGE {bake: 'grid'}），
// 核游程逐行铺满外包框、各行几何与游程算出的一致，再建只读索引挂 engine.bake.regions。不进 state、不进 doc_*、不进 saveDigest 与 dataPacksDigest。
// 「某区格归哪行」全书只经本索引的 ownerAt（zone.mjs#zoneAt 是唯一对外入口）；面积、形心、外包矩形只经 geometryOf（regionGeometry 是唯一算法，工具写产物时也调它）。
// 全程整数；常数只读 rules.grid；不认任何地点 id。

import { KernelError } from '../../kernel/errors.mjs';
import { canonical } from '../../kernel/storage.mjs';
import { fixedUnits, fixedMultiply, fixedToNumber } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { regionInputOf, regionInputDigest, regionCellOf } from './region-plan.mjs';

// 规则表代号与键（world/rules/tables/grid.json cellM，卷五 §2.3 :271；区格序号 = floor(x × cellM ÷ regionCellM)，卷五 §4.1.1 :434）。
const GRID = 'grid';
const CELL_M = 'cellM';
// 失配时的去处（产物可一键重建，卷二十七 R27-4.13）。
const BAKE = 'grid';
const REBUILD = 'node tools/bake/build-grid.mjs';

const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (/** @type {unknown} */ v) => Number.isSafeInteger(v);
/** 区域足迹产物文件名（每个格空间一份，world/bake/ 下）：装配层 index.mjs 读、离线工具 build-grid.mjs 写，都只经这里。 */
export const GRID_BAKE_FILE = /^grid-w(0|[1-9][0-9]*)\.json$/;
/** 格空间 w 的产物文件名。 @param {number} w @returns {string} */
export const gridBakeFileName = (w) => `grid-w${w}.json`;
/** 产物文件名里的格空间号；不是产物文件名为 null。 @param {string} name @returns {number | null} */
export function gridBakeSpaceOf(name) {
  const m = GRID_BAKE_FILE.exec(name);
  return m === null ? null : Number(m[1]);
}

const diverge = (/** @type {string} */ why) => new KernelError('E-REPLAY-DIVERGE', { bake: BAKE }, `region bake ${why}; rebuild with \`${REBUILD}\``);

/** @typedef {{cells: number, bbox: readonly [number, number, number, number], centroid: readonly [number, number], areaM2: number}} RegionGeometry 区格数、外包矩形 [x0, y0, x1, y1]（区格序号，左闭右开）、形心（米）、面积（平方米） */
/** @typedef {Readonly<{spaces: readonly number[], rows: readonly string[], rowsOf: (w: number) => readonly string[], spaceOf: (id: string) => number | null, ownerAt: (pos: unknown) => string | null, geometryOf: (id: string) => RegionGeometry | null}>} Regions 各格空间号（升序）、全部区域行、某格空间的行、某行所在格空间、位置归属、几何 */

/** @typedef {{n: bigint, sx: bigint, sy: bigint, x0: number, y0: number, x1: number, y1: number}} Acc 格数、各格中心以区格边长计的坐标之和的两倍（Σ(2x + 1)，即各格左右两边序号之和）、外包矩形 */
/** 把矩形 [x0, x1) × [y0, y1) 并进累加器的外包矩形（累加器还没有格时直接取它）。 @param {Acc} a @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 */
function widen(a, x0, y0, x1, y1) {
  const empty = a.n === 0n;
  if (empty || x0 < a.x0) a.x0 = x0;
  if (empty || y0 < a.y0) a.y0 = y0;
  if (empty || x1 > a.x1) a.x1 = x1;
  if (empty || y1 > a.y1) a.y1 = y1;
}

/**
 * 区域足迹的派生几何（卷五 §4.1 规则 13 :500）：一行的足迹含它全部后代的格（子 ⊆ 父，规则 3）；cells = 区格数；areaM2 = 区格数 × regionCellM²；
 * centroid = 足迹内各区格中心坐标的平均（定点，整数除法向零截断）；bbox = 外包矩形（左闭右开）。游程只记最深归属，这里沿 parentOf 向上累加到在 rows 里的各祖先。
 * @param {number} regionCellM @param {readonly string[]} rows 行序号 → id @param {readonly number[][]} runs [y, xStart, len, rowIdx]
 * @param {(id: string) => string | null | undefined} parentOf @returns {Record<string, RegionGeometry>}
 */
export function regionGeometry(regionCellM, rows, runs, parentOf) {
  const sideF = fixedUnits(regionCellM);
  const cellAreaF = fixedMultiply(sideF, sideF);
  const own = rows.map(() => ({ n: 0n, sx: 0n, sy: 0n, x0: 0, y0: 0, x1: 0, y1: 0 }));
  for (const [y, x, len, i] of runs) {
    const s = own[i];
    const n = BigInt(len);
    widen(s, x, y, x + len, y + 1);
    s.n += n;
    // 一段游程 x, x+1, …, x+len−1 各格的 (2x' + 1) 之和 = len × (x + x + len)；y 同一行，各格 2y + 1。
    s.sx += n * (BigInt(x) + BigInt(x) + n);
    s.sy += n * (BigInt(y) + BigInt(y) + 1n);
  }
  const indexOf = new Map(rows.map((id, i) => [id, i]));
  const sum = rows.map(() => ({ n: 0n, sx: 0n, sy: 0n, x0: 0, y0: 0, x1: 0, y1: 0 }));
  rows.forEach((id, i) => {
    const s = own[i];
    if (s.n === 0n) return;
    /** @type {string | null | undefined} */
    let at = id;
    for (; typeof at === 'string' && indexOf.has(at); at = parentOf(at)) {
      const t = sum[Number(indexOf.get(at))];
      widen(t, s.x0, s.y0, s.x1, s.y1);
      t.n += s.n; t.sx += s.sx; t.sy += s.sy;
    }
  });
  /** @type {Record<string, RegionGeometry>} */
  const out = {};
  rows.forEach((id, i) => {
    const t = sum[i];
    if (t.n === 0n) return;
    out[id] = {
      cells: Number(t.n),
      bbox: [t.x0, t.y0, t.x1, t.y1],
      // 区格中心 = (左边序号 + 右边序号) × 边长 ÷ 2；平均即 Σ(2x + 1) × 边长 ÷ (n + n)，整除向零截断（卷五 :500）。
      centroid: [fixedToNumber((t.sx * sideF) / (t.n + t.n)), fixedToNumber((t.sy * sideF) / (t.n + t.n))],
      areaM2: fixedToNumber(t.n * cellAreaF),
    };
  });
  return out;
}

/**
 * 读产物、核摘要、建只读索引（开局与读档复演同样从空重建）。每个格空间一份产物，bakeDocs 是它们的数组（顺序不论）：
 * 头里的 inputDigest 须等于当前世界数据划分输入（region-plan.mjs#regionInputOf，已含算法版本号与 regionCellM）的摘要，header.space 须与世界数据同号格空间的外包框相同，
 * 产物与世界数据的格空间一一对应（不多不少、w 不重）；游程须逐行按 xStart 升序、首尾相接铺满外包框、行序号有效；regions 节须与游程算出的几何（regionGeometry）逐项相同。
 * 任一不合即 E-REPLAY-DIVERGE {bake: 'grid'}，提示重建命令。
 * ownerAt(pos)：按 pos.w 找该格空间的索引，位置（细格序号）所在区格归属的最深区域行；格空间不是产物所记的、位置不是格、或在外包框外为 null。
 * spaces 是各格空间号（升序）；rowsOf(w) 是该格空间的行表；spaceOf(id) 是区域行所在格空间号（不是区域行为 null）。
 * @param {{tables: Map<string, unknown>}} registry @param {Parameters<typeof regionInputOf>[1]} docData @param {Parameters<typeof regionInputOf>[2] & {parentOf: ReadonlyMap<string, string | null>}} placeTree
 * @param {{sha256Hex: (data: string, encoding: 'utf8') => string}} digestCap @param {readonly unknown[]} bakeDocs 各格空间的产物
 * @param {Parameters<typeof regionInputOf>[3]} footprints 建筑足迹（所占区格是划分输入的一部分）
 * @returns {Regions}
 */
export function bakeRegions(registry, docData, placeTree, digestCap, bakeDocs, footprints) {
  const input = regionInputOf(registry, docData, placeTree, footprints);
  const docs = bakeDocs.map(Object);
  const inputDigest = regionInputDigest(digestCap, input);
  const regionIds = new Set(input.rows.map((r) => r.id));
  const cellF = fixedUnits(Number(ruleValue(docData, GRID, CELL_M)));
  const sideF = fixedUnits(input.regionCellM);
  if (docs.some((d) => Object(d.header).inputDigest !== inputDigest)) throw diverge('inputDigest does not match the current world data');
  if (docs.length !== input.spaces.length || input.spaces.length === 0) throw diverge(`has ${docs.length} grid space file(s) but the world data has ${input.spaces.length} grid space(s)`);
  /** @type {Map<number, {rows: readonly string[], ownerAt: (rx: number, ry: number) => string | null}>} */
  const bySpace = new Map();
  /** @type {Map<string, Readonly<RegionGeometry>>} */
  const frozen = new Map();
  /** @type {Map<string, number>} */
  const spaceOfId = new Map();
  for (const sp of input.spaces) {
    const doc = docs.find((d) => Object(Object(d.header).space).w === sp.w);
    if (doc === undefined || bySpace.has(sp.w)) throw diverge(`has no bake file for grid space ${sp.w}`);
    const one = bakeSpace(sp, doc, regionIds, input.regionCellM, placeTree);
    bySpace.set(sp.w, one);
    for (const id of one.rows) {
      if (spaceOfId.has(id)) throw diverge(`row ${id} appears in more than one grid space`);
      spaceOfId.set(id, sp.w);
    }
    for (const [id, g] of Object.entries(one.geometry)) frozen.set(id, Object.freeze({ ...g, bbox: Object.freeze(g.bbox), centroid: Object.freeze(g.centroid) }));
  }
  const spaces = Object.freeze([...bySpace.keys()].sort((a, b) => a - b));
  const rows = Object.freeze(spaces.flatMap((w) => bySpace.get(w)?.rows ?? []));
  return Object.freeze({
    spaces,
    rows,
    rowsOf: (/** @type {number} */ w) => bySpace.get(w)?.rows ?? Object.freeze([]),
    spaceOf: (/** @type {string} */ id) => spaceOfId.get(id) ?? null,
    ownerAt: (/** @type {unknown} */ pos) => {
      const p = Object(pos);
      const one = isObj(pos) && isInt(p.w) && isInt(p.x) && isInt(p.y) ? bySpace.get(p.w) : undefined;
      if (one === undefined) return null;
      const { x: rx, y: ry } = regionCellOf(cellF, sideF, p);
      return one.ownerAt(rx, ry);
    },
    geometryOf: (/** @type {string} */ id) => frozen.get(id) || null,
  });
}

/**
 * 一个格空间的产物：核头、游程与几何，建按区格查归属的索引。
 * @param {{w: number, box: {x0: number, y0: number, cellsX: number, cellsY: number}}} sp 世界数据里的格空间 @param {{header?: unknown, rows?: unknown, runs?: unknown, regions?: unknown}} doc 该格空间的产物
 * @param {Set<string>} regionIds 全部区域行 @param {number} regionCellM
 * @param {{parentOf: ReadonlyMap<string, string | null>}} placeTree
 */
function bakeSpace(sp, doc, regionIds, regionCellM, placeTree) {
  const header = Object(doc.header);
  const space = Object(header.space);
  if (space.w !== sp.w || space.x0 !== sp.box.x0 || space.y0 !== sp.box.y0 || space.cellsX !== sp.box.cellsX || space.cellsY !== sp.box.cellsY) throw diverge(`header.space does not match grid space ${sp.w} of the world data`);
  const rows = doc.rows;
  if (!Array.isArray(rows) || !rows.every((id) => typeof id === 'string' && regionIds.has(id)) || new Set(rows).size !== rows.length) throw diverge('rows must be distinct region-footprint row ids');
  const runs = doc.runs;
  const { x0, y0, cellsX, cellsY } = sp.box;
  if (!Array.isArray(runs)) throw diverge('runs must be an array');
  // 逐行铺满：游程按 y、xStart 升序，每行从 x0 起首尾相接到 x0 + cellsX（根行占外包框全部区格，规则 10）。
  const rowStart = new Int32Array(cellsY + 1);
  const xs = new Int32Array(runs.length);
  const owners = new Int32Array(runs.length);
  let y = y0;
  let x = x0;
  runs.forEach((r, k) => {
    const [ry, rx, len, idx, ...extra] = Array.isArray(r) ? r : [];
    const ok = extra.length === 0 && [ry, rx, len, idx].every(isInt) && len >= 1 && idx >= 0 && idx < rows.length;
    if (!ok) throw diverge(`run ${k} must be [y, xStart, len, rowIdx] of integers`);
    if (ry !== y) {
      if (x !== x0 + cellsX || ry !== y + 1) throw diverge(`row y=${y} is not covered exactly by its runs`);
      y = ry;
      x = x0;
      rowStart[y - y0] = k;
    }
    if (rx !== x) throw diverge(`run ${k} does not start where the previous run of row y=${y} ends`);
    xs[k] = rx;
    owners[k] = idx;
    x = rx + len;
  });
  if (runs.length === 0 || y !== y0 + cellsY - 1 || x !== x0 + cellsX) throw diverge('runs do not cover the grid space box');
  rowStart[cellsY] = runs.length;
  const geometry = regionGeometry(regionCellM, rows, runs, (id) => placeTree.parentOf.get(id));
  if (canonical(geometry) !== canonical(Object(doc.regions))) throw diverge('regions geometry does not match its runs');
  const ids = Object.freeze([...rows]);
  return {
    rows: ids,
    geometry,
    ownerAt: (/** @type {number} */ rx, /** @type {number} */ ry) => {
      if (rx < x0 || rx >= x0 + cellsX || ry < y0 || ry >= y0 + cellsY) return null;
      // 该行游程里 xStart ≤ rx 的最后一段（二分）。
      let lo = rowStart[ry - y0];
      let hi = rowStart[ry - y0 + 1] - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (xs[mid] <= rx) lo = mid; else hi = mid - 1;
      }
      return ids[owners[lo]];
    },
  };
}

/**
 * 区域索引的摘要（只供 verifyBake 核两次构建一致，同 place-tree、footprints 的做法）：行表与各行几何规范序列化后交摘要能力。
 * @param {{digestCap: {sha256Hex: (data: string, encoding: 'utf8') => string}}} engine @param {Regions} regions @returns {string}
 */
export function regionsDigest(engine, regions) {
  return engine.digestCap.sha256Hex(canonical({ spaces: regions.spaces.map((w) => [w, regions.rowsOf(w).map((id) => [id, regions.geometryOf(id)])]) }), 'utf8');
}
