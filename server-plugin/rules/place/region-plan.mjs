// 区域足迹的离线划分（卷五 §4.1 规则 10 :490–:494；S2-G4a 草案 §2.3、§4.1，主会话 Q1 甲）。
// 重写自旧零件 legacy-server 的 kernel/footprint.mjs 区域划分段（划分逻辑照搬：作者 boundary 先占格、coord 种子多源同步生长、剩余归父行）；
// 旧实现把全图归属常驻在一个按区格下标的 Int32Array 里、开局现划（约 7 s、745 MB），本文件只在离线工具（tools/bake/build-grid.mjs）里跑，
// 划完即按行游程编码（[y, xStart, len, rowIdx]）交工具写成随仓库提交的产物；运行期只读产物（region-bake.mjs），不调 planRegions。
// regionInputOf 与 regionInputDigest 是运行期与工具共用的「划分输入」及其摘要：产物头记的 inputDigest 由它们算，开局只核它（同一判断一处）。
// 全程整数（区格序号整数，米经 det-math 定点 BigInt，除法向下取整）；常数只来自规则表 rules.grid 与格空间表 gridSpaces；不认任何地点 id。

import { canonical } from '../../kernel/storage.mjs';
import { fixedUnits, fixedMultiply } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { NEIGHBORS_4 } from './grid-geom.mjs';
import { isRegionFootprint } from './footprint-kind.mjs';

// 划分算法版本号（产物头 algoVersion，也进输入摘要）：改划分算法而输入形状不变时加一，旧产物随之失配、须重烘（输入形状一变摘要自然变）。
export const REGION_PLAN_VERSION = 2;

// 规则表代号与键（world/rules/tables/grid.json regionCellM；worldgen.json 三种非区域足迹的组件类句柄，卷五 §4.1 规则 2）。
const GRID = 'grid';
const REGION_CELL_M = 'regionCellM';
const CELL_M = 'cellM';
const GEN = 'gen';
const ROLES = Object.freeze({ facility: 'roleFacility', zone: 'roleZone', volume: 'roleVolume' });
// 地点表上读的节与维度（卷五 §4.1.1 :422 gridSpaces；§2.1 :96–:98 coord、targetAreaM2、boundary；:143 waterKind；词表 water 条目 flowing，§4.1 规则 10 流水水体）。
const GRID_SPACES = 'gridSpaces';
const DIM = Object.freeze({ classes: 'classes', coord: 'coord', targetAreaM2: 'targetAreaM2', boundary: 'boundary', waterKind: 'waterKind' });
const FLOWING = 'flowing';
const NONE = -1; // 归属数组里「没有行」的值

const byCodePoint = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (/** @type {unknown} */ v) => Number.isSafeInteger(v);

/** @typedef {{x0: number, y0: number, cellsX: number, cellsY: number}} Box 外包框（区格序号，左下角与边长） */
/** @typedef {{w: number, root: string, box: Box}} SpaceInput */
/** @typedef {{id: string, parent: string | null, coord: unknown, targetAreaM2: unknown, boundary: unknown, flowing: boolean, occupied: number[][]}} RowInput occupied：本行建筑子行足迹所占的区格 [w, x, y]，按 (w, x, y) 升序 */
/** @typedef {{algoVersion: number, regionCellM: number, spaces: SpaceInput[], rows: RowInput[]}} RegionInput */
/** @typedef {{w: number, box: Box, rows: string[], runs: number[][]}} SpacePlan 一格空间的划分结果：rows 为行序号 → id，runs 为 [y, xStart, len, rowIdx]（按 y、xStart 升序） */

/**
 * 划分输入（运行期与工具共用；摘要即产物头的 inputDigest）：格空间表各行，与从各格空间根沿包含树向下、足迹种类为区域的各行（层根自开格空间的行不算子行）；
 * 每行只取划分读的量（parent、coord、targetAreaM2、boundary、所指水体类是否流水），另记它的建筑子行足迹所占区格（occupied）：区域足迹占整列（卷五:462 规则 3），
 * 一个区格只要压着某栋建筑的细格，就已被该建筑占去，同父的区域兄弟不得再取（卷五:490「尚未被占的父足迹区格」）；这些区格随建筑锚点变，故进输入摘要。
 * 行按「根先、再按 id 码点序逐层向下」排，与容器次序无关。须先装好定点常数。
 * @param {{tables: Map<string, unknown>}} registry @param {Parameters<typeof ruleValue>[0] & {vocabDoc?: unknown}} docData
 * @param {{kind: string, childrenOf: ReadonlyMap<string, readonly string[]>, ancestorsOf: (id: string) => readonly string[], parentOf: ReadonlyMap<string, string | null>}} placeTree
 * @param {{ids: readonly string[], cellsOf: (id: string) => readonly {w: number, x: number, y: number}[]}} footprints 建筑足迹（footprint.mjs#bakeFootprints）
 * @returns {RegionInput}
 */
export function regionInputOf(registry, docData, placeTree, footprints) {
  const doc = Object(registry.tables.get(placeTree.kind));
  const rows = isObj(doc.rows) ? doc.rows : {};
  const spacesRaw = Array.isArray(doc[GRID_SPACES]) ? doc[GRID_SPACES] : [];
  const roles = { facility: String(ruleValue(docData, GEN, ROLES.facility)), zone: String(ruleValue(docData, GEN, ROLES.zone)), volume: String(ruleValue(docData, GEN, ROLES.volume)) };
  const waterVocab = Object(Object(doc.dimensions)[DIM.waterKind]).vocab;
  const waterEntries = Object(Object(Object(Object(docData.vocabDoc).families)[waterVocab]).entries);
  const classesOf = (/** @type {string} */ id) => new Set(Array.isArray(Object(rows[id])[DIM.classes]) ? rows[id][DIM.classes].map(String) : []);
  const spaces = spacesRaw.map((s) => { const o = Object(s); const b = Object(o.box); return { w: o.w, root: o.root, box: { x0: b.x0, y0: b.y0, cellsX: b.cellsX, cellsY: b.cellsY } }; })
    .sort((a, b) => Number(a.w) - Number(b.w));
  const roots = new Set(spaces.map((s) => s.root));
  // 建筑足迹按父行收成所占区格（同格空间才算；区格换算只经 regionCellOf）。
  const cellF = fixedUnits(Number(ruleValue(docData, GRID, CELL_M)));
  const sideF = fixedUnits(Number(ruleValue(docData, GRID, REGION_CELL_M)));
  /** @type {Map<string, Map<string, number[]>>} */
  const taken = new Map();
  for (const b of footprints.ids) {
    const parent = placeTree.parentOf.get(b);
    if (typeof parent !== 'string') continue;
    const cells = taken.get(parent) || new Map();
    taken.set(parent, cells);
    for (const c of footprints.cellsOf(b)) {
      const r = regionCellOf(cellF, sideF, c);
      cells.set(canonical([c.w, r.x, r.y]), [c.w, r.x, r.y]);
    }
  }
  const occupiedOf = (/** @type {string} */ id) => [...(taken.get(id) || new Map()).values()]
    .sort(([aw, ax, ay], [bw, bx, by]) => aw - bw || ax - bx || ay - by);
  /** @type {RowInput[]} */
  const out = [];
  const field = (/** @type {Record<string, unknown>} */ row, /** @type {string} */ k) => (Object.hasOwn(row, k) && row[k] !== undefined ? row[k] : null);
  const visit = (/** @type {string} */ id, /** @type {string | null} */ parent) => {
    const row = Object(rows[id]);
    const kindRow = waterEntries[String(row[DIM.waterKind])];
    out.push({ id, parent, coord: field(row, DIM.coord), targetAreaM2: field(row, DIM.targetAreaM2), boundary: field(row, DIM.boundary), flowing: Object(kindRow)[FLOWING] === true, occupied: occupiedOf(id) });
    for (const c of placeTree.childrenOf.get(id) || []) {
      if (roots.has(c)) continue;
      if (!isRegionFootprint(classesOf(c), placeTree.ancestorsOf(c).map(classesOf), roles)) continue;
      visit(c, id);
    }
  };
  for (const s of spaces) if (typeof s.root === 'string' && Object.hasOwn(rows, s.root)) visit(s.root, null);
  return { algoVersion: REGION_PLAN_VERSION, regionCellM: Number(ruleValue(docData, GRID, REGION_CELL_M)), spaces, rows: out };
}

/**
 * 划分输入的摘要（产物头 inputDigest；kernel/storage.mjs#canonical 规范序列化后交装配层注入的摘要能力）。
 * @param {{sha256Hex: (data: string, encoding: 'utf8') => string}} digestCap @param {RegionInput} input @returns {string}
 */
export const regionInputDigest = (digestCap, input) => digestCap.sha256Hex(canonical(input), 'utf8');

// ---------- 整数小工具与 boundary 写法 ----------

// 向下取整的整数除法（b > 0）；BigInt 的 / 向零截断，负数要修正。全书区格与格点换算的取整只经这里（heightfield.mjs 同调）。
export function floorDiv(/** @type {bigint} */ a, /** @type {bigint} */ b) {
  const q = a / b;
  return a % b !== 0n && a < 0n ? q - 1n : q;
}

/**
 * 细格所在区格的序号（卷五 §4.1.1 :434：区格序号 = floor(x × cellM ÷ regionCellM)）；全书细格换区格只经这里（region-bake 的 ownerAt 同调）。
 * @param {bigint} cellF cellM 定点 @param {bigint} sideF regionCellM 定点 @param {{x: number, y: number}} pos 细格序号 @returns {{x: number, y: number}}
 */
export function regionCellOf(cellF, sideF, pos) {
  return { x: Number(floorDiv(BigInt(pos.x) * cellF, sideF)), y: Number(floorDiv(BigInt(pos.y) * cellF, sideF)) };
}
const ceilDiv = (/** @type {bigint} */ a, /** @type {bigint} */ b) => (a + b - 1n) / b; // a、b 皆正

/** boundary 矩形写法的一项：{x0, x1, y0, y1} 全是整数，左闭右开且非空。 @param {unknown} v @returns {boolean} */
const isRectEntry = (v) => { const r = Object(v); return isObj(v) && isInt(r.x0) && isInt(r.x1) && isInt(r.y0) && isInt(r.y1) && r.x0 < r.x1 && r.y0 < r.y1 && !('x' in r) && !('y' in r); };
/** boundary 逐格写法的一项：{x, y} 全是整数。 @param {unknown} v @returns {boolean} */
const isCellEntry = (v) => { const c = Object(v); return isObj(v) && isInt(c.x) && isInt(c.y) && !('x0' in c) && !('x1' in c) && !('y0' in c) && !('y1' in c); };
const BOUNDARY_ENTRY_DETAIL = 'boundary entries are all cells {x, y} or all rects {x0, x1, y0, y1} of integers (x0 < x1, y0 < y1)';

/** 矩形之并是否四邻连通（卷五 :491）：两个矩形相交或有一段公共边即相连。 @param {{x0: number, x1: number, y0: number, y1: number}[]} rs @returns {boolean} */
function rectsConnected(rs) {
  const parent = rs.map((_, i) => i);
  const find = (/** @type {number} */ i) => { let r = i; while (parent[r] !== r) r = parent[r]; return r; };
  const touch = (/** @type {typeof rs[0]} */ a, /** @type {typeof rs[0]} */ b) => (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1)
    || (a.y0 < b.y1 && b.y0 < a.y1 && a.x0 <= b.x1 && b.x0 <= a.x1);
  for (let i = 0; i < rs.length; i += 1) for (let j = i + 1; j < rs.length; j += 1) if (touch(rs[i], rs[j])) parent[find(i)] = find(j);
  return rs.every((_, i) => find(i) === find(0));
}

// 二叉最小堆（两条类型化数组并排）：元素是 (d2, order) 两个安全整数，d2 = 到种子距离平方，order = 次序号 (x − x0) × cellsY + (y − y0)（按 (x, y) 字典序的区格序）；
// 按 (d2, order) 字典序小者先出，即按 (到种子距离平方, x, y) 字典序。两项分开存、逐项比，不再打成一个整数（旧打包键 d2 × 区格数 + 次序号 已占 2⁵³ 的 68%，
// 外包框边长再扩约一成即溢出；12-06 盲审 Q2-7）。两项各自只须是安全整数（planRegions 入口核）。空堆 pop 得 −1，否则得出堆元素的 order。
export class PairHeap {
  constructor() { this.d = new Float64Array(1); this.o = new Float64Array(1); this.n = 0; }
  /** @param {number} d2 @param {number} order */
  push(d2, order) {
    if (this.n === this.d.length) {
      const d = new Float64Array(this.n + this.n); d.set(this.d); this.d = d;
      const o = new Float64Array(this.n + this.n); o.set(this.o); this.o = o;
    }
    const { d, o } = this;
    let i = this.n;
    this.n += 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (d[p] < d2 || (d[p] === d2 && o[p] <= order)) break;
      d[i] = d[p]; o[i] = o[p];
      i = p;
    }
    d[i] = d2; o[i] = order;
  }
  /** @returns {number} */
  pop() {
    if (this.n === 0) return NONE;
    const { d, o } = this;
    const top = o[0];
    this.n -= 1;
    const n = this.n;
    if (n > 0) {
      const vd = d[n];
      const vo = o[n];
      let i = 0;
      for (;;) {
        let c = i + i + 1;
        if (c >= n) break;
        if (c + 1 < n && (d[c + 1] < d[c] || (d[c + 1] === d[c] && o[c + 1] < o[c]))) c += 1;
        if (d[c] > vd || (d[c] === vd && o[c] >= vo)) break;
        d[i] = d[c]; o[i] = o[c];
        i = c;
      }
      d[i] = vd; o[i] = vo;
    }
    return top;
  }
}

// ---------- 区域足迹划分（卷五 §4.1 规则 10） ----------

/**
 * 区域足迹划分（离线；卷五 §4.1 规则 10）。每个格空间：根行占外包框全部区格；每个行的足迹定后，在它的区格里为它的区域足迹子行划格：
 * 作者 boundary 非空者先占格（逐格或矩形之并，须在父足迹内、与兄弟不相交、四邻连通；流水水体只许逐格且表序前缀连通）；
 * 父行建筑子行所占区格先记为已占（见 partition）；其余子行以 coord 所在区格为种子，并先预留它须包住的子孙区格（种子格与建筑所占格，见 mustCover），目标格数 = ceil(targetAreaM2 ÷ regionCellM²)，没有 targetAreaM2 的平分「父格数 − 覆盖格数 − 建筑所占格数 − 有目标者目标之和」（非正时各取 1 格）；
 * 多源同步生长：每一轮按子行 id 码点序，每个未达目标的子行从自己当前足迹的四邻里取一个尚未被占的父足迹区格（离种子直线最近，并列取区格序号 (x, y) 字典序最小），
 * 直到全部达标（达到目标格数且盖住全部预留格）或无格可取；剩下的区格归父行自己。违规不抛，记进 errors（该行及后代不划格）；有 errors 的结果工具拒写产物。
 * 一格的归属是它所在足迹里最深的一行；结果按行游程编码（未归任何行的格不出现）。须先装好定点常数（det-math installFixedConstants）。
 * @param {RegionInput} input regionInputOf 的结果 @returns {{spaces: SpacePlan[], errors: {code: string, id: string, detail: string}[]}}
 */
export function planRegions(input) {
  /** @type {{code: string, id: string, detail: string}[]} */
  const errors = [];
  const err = (/** @type {string} */ code, /** @type {string} */ id, /** @type {string} */ detail) => { errors.push({ code, id, detail }); };
  const sideF = fixedUnits(input.regionCellM);
  const cellAreaF = fixedMultiply(sideF, sideF);
  const rowOf = new Map(input.rows.map((r) => [r.id, r]));
  /** @type {Map<string, number[][]>} mustCover 的按行缓存 */
  const coverMemo = new Map();
  /** @type {Map<string, string[]>} */
  const kids = new Map();
  for (const r of input.rows) {
    if (r.parent === null) continue;
    const list = kids.get(r.parent);
    if (list === undefined) kids.set(r.parent, [r.id]); else list.push(r.id);
  }
  for (const list of kids.values()) list.sort(byCodePoint);
  /** @type {SpacePlan[]} */
  const spaces = [];
  for (const sp of input.spaces) {
    const box = sp.box;
    if (!rowOf.has(sp.root)) { err('E-DIM-REF-MISSING', String(sp.root), `grid space ${sp.w} root is not a region-footprint row`); continue; }
    const okBox = [box.x0, box.y0, box.cellsX, box.cellsY].every(isInt) && box.cellsX >= 1 && box.cellsY >= 1;
    const total = okBox ? box.cellsX * box.cellsY : 0;
    const maxD2 = (box.cellsX - 1) * (box.cellsX - 1) + (box.cellsY - 1) * (box.cellsY - 1);
    // 生长堆的两项（到种子的距离平方、次序号 < 区格数）各须是安全整数；外包框大到装不下即拒收（不降级、不静默放过）。
    if (!okBox || !isInt(total) || !isInt(maxD2)) { err('E-DIM-DOMAIN-RANGE', sp.root, `grid space ${sp.w} box must be integers and small enough for the partition heap (squared distance and cell count each within 2^53)`); continue; }
    /** @type {string[]} */
    const ids = [sp.root];
    const plan = { w: sp.w, box, total, ids, owner: new Int32Array(total) };
    plan.owner.fill(0);
    settle(plan, sp.root, 0, total);
    spaces.push({ w: sp.w, box: { ...box }, rows: plan.ids, runs: encodeRuns(plan) });
  }
  return { spaces, errors };

  /**
   * 一行的足迹已定（它的格在 owner 里已盖成它），给它的区域足迹子行划格，再逐个递归。
   * @param {{w: number, box: Box, total: number, ids: string[], owner: Int32Array}} plan @param {string} id @param {number} me @param {number} size
   */
  function settle(plan, id, me, size) {
    const blocked = occupiedCells(plan, id, me);
    const children = kids.get(id) || [];
    if (children.length === 0) return;
    const sizes = partition(plan, id, me, size, children, blocked);
    for (const [c, idx] of sizes.idx) if (Number(sizes.count.get(c)) > 0) settle(plan, c, idx, Number(sizes.count.get(c)));
  }

  /**
   * 一行的建筑子行足迹所占区格（区格下标）：须都在本行足迹里（此刻本行的子行尚未划格，本行足迹 ⇔ owner 仍是本行），否则 E-GRID-FOOTPRINT-OUTSIDE-PARENT（卷五:496）；
   * 不论本行有没有区域子行都核。别的格空间的格不在本计划里核。
   * @param {{w: number, box: Box, owner: Int32Array}} plan @param {string} id @param {number} me @returns {Set<number>}
   */
  function occupiedCells(plan, id, me) {
    const { box, owner } = plan;
    /** @type {Set<number>} */
    const out = new Set();
    for (const [w, x, y] of Object(rowOf.get(id)).occupied || []) {
      if (w !== plan.w) continue;
      const inside = x >= box.x0 && x < box.x0 + box.cellsX && y >= box.y0 && y < box.y0 + box.cellsY;
      const k = inside ? (y - box.y0) * box.cellsX + (x - box.x0) : NONE;
      if (k === NONE || owner[k] !== me) { err('E-GRID-FOOTPRINT-OUTSIDE-PARENT', id, `a building under ${id} covers region cell (${x},${y}) outside it`); continue; }
      out.add(k);
    }
    return out;
  }

  /**
   * 给父行（下标 parentIndex）的子行划格；owner 立即盖章（父足迹成员 ⇔ owner 仍是父行）。返回各子行的下标与格数。
   * 父行的建筑子行足迹所占区格（occupied）先记为已占：区域兄弟的作者 boundary 或种子落进去即 E-GRID-SIBLING-OVERLAP，生长不取（卷五:462 规则 3、:490）；
   * 这些区格须在父足迹内，否则 E-GRID-FOOTPRINT-OUTSIDE-PARENT（建筑不在父行里，卷五:496）。
   * @param {{w: number, box: Box, total: number, ids: string[], owner: Int32Array}} plan @param {string} parentId @param {number} parentIndex @param {number} parentSize @param {string[]} children @param {Set<number>} blocked occupiedCells 的结果
   */
  function partition(plan, parentId, parentIndex, parentSize, children, blocked) {
    const { box, owner, total } = plan;
    const { x0, y0, cellsX, cellsY } = box;
    const inBox = (/** @type {number} */ x, /** @type {number} */ y) => x >= x0 && x < x0 + cellsX && y >= y0 && y < y0 + cellsY;
    const keyOf = (/** @type {number} */ x, /** @type {number} */ y) => (y - y0) * cellsX + (x - x0);
    /** @type {Map<string, number>} */
    const idx = new Map();
    /** @type {Map<string, number>} */
    const count = new Map();
    for (const c of children) { idx.set(c, plan.ids.length); plan.ids.push(c); count.set(c, 0); }
    const childIdx = new Set(idx.values());
    const boundaryOf = (/** @type {string} */ c) => Object(rowOf.get(c)).boundary;
    const bounded = children.filter((c) => Array.isArray(boundaryOf(c)) && boundaryOf(c).length > 0);
    const boundedIdx = new Set(bounded.map((c) => idx.get(c)));
    const derived = children.filter((c) => !bounded.includes(c));
    let coverCount = 0;
    // 作者覆盖（卷五 :491）：须在父足迹内、与兄弟不相交、四邻连通；先于派生划分占格。
    for (const id of bounded) {
      const me = Number(idx.get(id));
      const entries = boundaryOf(id);
      const rectMode = entries.every(isRectEntry);
      if (!rectMode && !entries.every(isCellEntry)) { err('E-DIM-STRUCT-FIELD', id, BOUNDARY_ENTRY_DETAIL); continue; }
      if (rectMode && Object(rowOf.get(id)).flowing === true) { err('E-DIM-STRUCT-FIELD', id, 'a flowing water body writes boundary as cells in flow order, never as rects'); continue; }
      /** @type {number[]} */
      const order = []; // 逐格写法的表序（流水水体的流向序）
      const claim = (/** @type {number} */ x, /** @type {number} */ y) => {
        const k = inBox(x, y) ? keyOf(x, y) : NONE;
        const o = k === NONE ? NONE : owner[k];
        if (k === NONE || (o !== parentIndex && !boundedIdx.has(o))) { err('E-GRID-FOOTPRINT-OUTSIDE-PARENT', id, `boundary cell (${x},${y}) is outside parent ${parentId}`); return false; }
        if (o === me && rectMode) return true; // 矩形之并里几个矩形盖到同一格：同一集合，不算相交
        if (o !== parentIndex) { err('E-GRID-SIBLING-OVERLAP', id, `boundary cell (${x},${y}) overlaps a sibling boundary`); return false; }
        if (blocked.has(k)) { err('E-GRID-SIBLING-OVERLAP', id, `boundary cell (${x},${y}) holds a sibling building footprint`); return false; }
        owner[k] = me;
        order.push(k);
        coverCount += 1;
        count.set(id, Number(count.get(id)) + 1);
        return true;
      };
      let bad = false;
      if (rectMode) {
        for (const r of entries) for (let y = r.y0; y < r.y1 && !bad; y += 1) for (let x = r.x0; x < r.x1; x += 1) if (!claim(x, y)) { bad = true; break; }
        if (!bad && !rectsConnected(entries)) err('E-DIM-DOMAIN-RANGE', id, 'boundary rects are not 4-connected');
      } else {
        for (const c of entries) if (!claim(c.x, c.y)) bad = true;
        if (!bad && !connected(order, box)) err('E-DIM-DOMAIN-RANGE', id, 'boundary cells are not 4-connected');
        // 流水水体（卷五 :494，按 flowing 判，不按 id 或水体类代号）：首格之外每格都与表序里排在它前面的某一格四邻相接（前缀连通）。
        if (!bad && Object(rowOf.get(id)).flowing === true) {
          const seen = new Set();
          for (let i = 0; i < order.length; i += 1) {
            const x = x0 + (order[i] % cellsX);
            const y = y0 + (order[i] - (order[i] % cellsX)) / cellsX;
            if (i > 0 && !NEIGHBORS_4.some(([dx, dy]) => inBox(x + dx, y + dy) && seen.has(keyOf(x + dx, y + dy)))) { err('E-GRID-WATER-BAND', id, `boundary cell (${x},${y}) at table order ${i} touches none of the cells before it`); break; }
            seen.add(order[i]);
          }
        }
      }
    }
    // 种子：coord 所在区格（卷五 :493 校验：在父足迹内、不在覆盖区内、同父两个种子不同格）。
    /** @type {Map<string, {x: number, y: number}>} */
    const seedOf = new Map();
    for (const id of derived) {
      const s = seedCellOf(id);
      if (s === null) { err('E-DIM-REQUIRED-MISSING', id, 'region footprint row needs coord (seed point)'); continue; }
      const sx = s.x;
      const sy = s.y;
      const k = inBox(sx, sy) ? keyOf(sx, sy) : NONE;
      const o = k === NONE ? NONE : owner[k];
      if (k === NONE || (o !== parentIndex && !childIdx.has(o))) { err('E-GRID-FOOTPRINT-OUTSIDE-PARENT', id, `seed cell (${sx},${sy}) is outside parent ${parentId}`); continue; }
      if (boundedIdx.has(o)) { err('E-GRID-SIBLING-OVERLAP', id, `seed cell (${sx},${sy}) lies in a sibling boundary`); continue; }
      if (blocked.has(k)) { err('E-GRID-SIBLING-OVERLAP', id, `seed cell (${sx},${sy}) holds a sibling building footprint`); continue; }
      if (o !== parentIndex) { err('E-GRID-SEED-SAME-CELL', id, `seed cell (${sx},${sy}) is also the seed of ${plan.ids[o]}`); continue; }
      owner[k] = Number(idx.get(id));
      count.set(id, 1);
      seedOf.set(id, { x: sx, y: sy });
    }
    // 目标格数。
    /** @type {Map<string, bigint>} */
    const targets = new Map();
    const noTarget = derived.filter((id) => typeof Object(rowOf.get(id)).targetAreaM2 !== 'number');
    let targetSum = 0n;
    for (const id of derived) {
      const t = Object(rowOf.get(id)).targetAreaM2;
      if (typeof t !== 'number') continue;
      const n = ceilDiv(fixedUnits(t), cellAreaF);
      targets.set(id, n > 0n ? n : 1n);
      targetSum += n > 0n ? n : 1n;
    }
    const remaining = BigInt(parentSize) - BigInt(coverCount) - BigInt(blocked.size) - targetSum;
    for (const id of noTarget) {
      const share = remaining > 0n ? remaining / BigInt(noTarget.length) : 1n;
      targets.set(id, share > 0n ? share : 1n);
    }
    // 父足迹先包住子孙（卷五 §4.1.2 包含树：子足迹 ⊆ 父足迹；李白 12-07 线 10 方案乙）：派生子行要包住的区格（mustCover：它全部区域子孙的种子格与建筑子孙所占区格）
    // 先为它预留——须在本父足迹内（即在该子行的祖父足迹内），不得是兄弟的种子、覆盖区、建筑所占格或兄弟的预留格；兄弟生长不取别人预留的格。
    // 该子行照常由种子按最近优先生长，达到目标格数后若还没长到全部预留格就接着长，直到盖住为止（只由几何定，不设面积数）；被兄弟围住长不到的即报错。
    /** @type {Map<number, number>} 区格下标 → 预留给的子行下标 */
    const reserved = new Map();
    /** @type {Map<string, number>} 子行 → 尚未长到的预留格数 */
    const pending = new Map();
    for (const id of derived) {
      const s = seedOf.get(id);
      if (s === undefined) continue;
      const me = Number(idx.get(id));
      let need = 0;
      for (const [x, y] of mustCover(id, plan.w)) {
        const k = inBox(x, y) ? keyOf(x, y) : NONE;
        if (k !== NONE && (owner[k] === me || reserved.get(k) === me)) continue;
        const o = k === NONE ? NONE : owner[k];
        if (k === NONE || (o !== parentIndex && !childIdx.has(o))) { err('E-GRID-FOOTPRINT-OUTSIDE-PARENT', id, `region cell (${x},${y}) that ${id} must cover for its descendants is outside parent ${parentId}`); continue; }
        if (o !== parentIndex || blocked.has(k) || reserved.has(k)) { err('E-GRID-SIBLING-OVERLAP', id, `region cell (${x},${y}) that ${id} must cover for its descendants is held by a sibling`); continue; }
        reserved.set(k, me);
        need += 1;
      }
      pending.set(id, need);
    }
    const freeFor = (/** @type {number} */ k, /** @type {number} */ me) => owner[k] === parentIndex && !blocked.has(k) && (reserved.get(k) ?? me) === me;
    // 多源同步生长。堆里同一格可能被同一生长者从不同邻格各推一次（键相同），出堆时已被占的一律跳过，结果与只推一次相同。
    /** @type {{id: string, sx: number, sy: number, me: number, heap: PairHeap, target: bigint}[]} */
    const growers = [];
    for (const id of derived) {
      const s = seedOf.get(id);
      const target = targets.get(id);
      if (s !== undefined && target !== undefined) growers.push({ id, sx: s.x, sy: s.y, me: Number(idx.get(id)), heap: new PairHeap(), target });
    }
    const queueNeighbors = (/** @type {typeof growers[0]} */ g, /** @type {number} */ x, /** @type {number} */ y) => {
      for (const [dx, dy] of NEIGHBORS_4) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inBox(nx, ny) || !freeFor(keyOf(nx, ny), g.me)) continue;
        g.heap.push((nx - g.sx) * (nx - g.sx) + (ny - g.sy) * (ny - g.sy), (nx - x0) * cellsY + (ny - y0));
      }
    };
    for (const g of growers) queueNeighbors(g, g.sx, g.sy);
    for (let moved = true; moved;) {
      moved = false;
      for (const g of growers) {
        if (BigInt(Number(count.get(g.id))) >= g.target && Number(pending.get(g.id) ?? 0) === 0) continue;
        for (let m = g.heap.pop(); m !== NONE; m = g.heap.pop()) {
          const x = x0 + (m - (m % cellsY)) / cellsY;
          const y = y0 + (m % cellsY);
          const k = keyOf(x, y);
          if (!freeFor(k, g.me)) continue;
          owner[k] = g.me;
          count.set(g.id, Number(count.get(g.id)) + 1);
          if (reserved.get(k) === g.me) pending.set(g.id, Number(pending.get(g.id)) - 1);
          queueNeighbors(g, x, y);
          moved = true;
          break;
        }
      }
    }
    for (const g of growers) {
      const left = Number(pending.get(g.id) ?? 0);
      if (left > 0) err('E-GRID-FOOTPRINT-OUTSIDE-PARENT', g.id, `${g.id} cannot grow to cover ${left} region cell(s) its descendants need (enclosed by siblings)`);
    }
    return { idx, count };
  }

  /** 行的 coord 所在区格（种子格）；coord 缺或坏为 null。 @param {string} id @returns {{x: number, y: number} | null} */
  function seedCellOf(id) {
    const c = Object(rowOf.get(id)).coord;
    if (!isObj(c) || typeof c.x !== 'number' || typeof c.y !== 'number') return null;
    return { x: Number(floorDiv(fixedUnits(c.x), sideF)), y: Number(floorDiv(fixedUnits(c.y), sideF)) };
  }

  /**
   * 一行的足迹须包住的区格 [x, y]（本格空间 w）：它自己的建筑子行所占区格，加上每个区域子行的种子格（写了作者 boundary 的子行不按种子）与该子行须包住的区格（逐层向下）。
   * 子足迹 ⊆ 父足迹，所以子孙要的格父行都得有。按行缓存。
   * @param {string} id @param {number} w @returns {number[][]}
   */
  function mustCover(id, w) {
    const hit = coverMemo.get(id);
    if (hit !== undefined) return hit;
    /** @type {Map<string, number[]>} */
    const cells = new Map();
    const add = (/** @type {number} */ x, /** @type {number} */ y) => { cells.set(`${x},${y}`, [x, y]); };
    for (const [cw, x, y] of Object(rowOf.get(id)).occupied || []) if (cw === w) add(x, y);
    for (const c of kids.get(id) || []) {
      const b = Object(rowOf.get(c)).boundary;
      const s = Array.isArray(b) && b.length > 0 ? null : seedCellOf(c);
      if (s !== null) add(s.x, s.y);
      for (const [x, y] of mustCover(c, w)) add(x, y);
    }
    const out = [...cells.values()];
    coverMemo.set(id, out);
    return out;
  }
}

/**
 * 一组区格下标是否四邻连通（作者逐格 boundary 的校验）。
 * @param {number[]} keys @param {Box} box @returns {boolean}
 */
function connected(keys, box) {
  if (keys.length === 0) return true;
  const set = new Set(keys);
  const seen = new Set([keys[0]]);
  const stack = [keys[0]];
  while (stack.length > 0) {
    const k = Number(stack.pop());
    const x = k % box.cellsX;
    const y = (k - x) / box.cellsX;
    for (const [dx, dy] of NEIGHBORS_4) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= box.cellsX || ny < 0 || ny >= box.cellsY) continue;
      const nk = ny * box.cellsX + nx;
      if (set.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(nk); }
    }
  }
  return seen.size === set.size;
}

/**
 * 归属数组 → 行游程 [y, xStart, len, rowIdx]（按 y、xStart 升序；x、y 为区格序号；未归任何行的格不出现）。
 * @param {{box: Box, owner: Int32Array}} plan @returns {number[][]}
 */
function encodeRuns(plan) {
  const { box, owner } = plan;
  /** @type {number[][]} */
  const runs = [];
  for (let j = 0; j < box.cellsY; j += 1) {
    const base = j * box.cellsX;
    let i = 0;
    while (i < box.cellsX) {
      const o = owner[base + i];
      let e = i + 1;
      while (e < box.cellsX && owner[base + e] === o) e += 1;
      if (o !== NONE) runs.push([box.y0 + j, box.x0 + i, e - i, o]);
      i = e;
    }
  }
  return runs;
}
