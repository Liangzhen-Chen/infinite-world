// 河床（水底）高（卷五 §4.3 规则 8「河床」:663–:668，封卷后勘误 1121k17，李白 11-21 裁定「沿下游都不许上坡、河湖海一视同仁」）。纯函数，不存档，不读状态。
// 旧河床零件（来历见 09de055ac:docs/卡档案/feat-s2-g4b1/开发.md）的算法照搬（汇入格、前缀最小、出口值、无环求值），接口改写：旧接口要调用方先给出整行各区格的 h₀ 数组，
// 全规模的海有数百万区格，整行求 h₀ 不可行；这里改为按格取 h₀（h0At），没有表序的行（湖、海）按格求 bed，只在它作为别行的上游、要出口值时才扫整行。
// 每个区域足迹水体行的各区格先有代表地表高 h₀(c)，再取河床高 bed(c)；约束的量是 bed（水面由它派生，规则 10）。上游 X 指 downstream 指向本行 D 的水体行；
// out(X) = X 各区格的 bed 与 X 全部上游的 out 之最小（都没有为 +∞；downstream 图无环，按上游先求值必终止、结果唯一）。
//   有表序的行（flowing 为真且 boundary 非空，表序即区格列表次序）：汇入格 j(X) = D 表序里到 X 足迹曼哈顿距离（区格）最小的格中表序最前的一格（X 没有区格时取 D 的首格）；
//     e(c) = h₀(c) 与汇入格为 c 的各上游 out(X) 之最小；bed(c) = 表序在 c 之前（含 c）全部区格的 e 之最小。
//   没有表序的行（静水的湖、海，以及 boundary 为空的流水行）：bed(c) = h₀(c) 与全部上游 out(X) 之最小。
// 不变量：处处 bed(c) ≤ h₀(c)；有表序的行沿表序 bed 不升；沿 downstream 每一步，D 在汇入格及其后（没有表序的 D 为每一格）bed 不高于 out(X)。
// 任一需要的 h₀ 未知（h0At 给 null）即该行（没有表序的行为该格）bed 未知，下游随之未知，不借别的量顶替。只比较与取小，不做算术；+∞ 用 Infinity。
// 本函数返回的求值器自带的 Map 是闭包局部量（不在模块顶层）；由调用方挂在每个 engine 的烘焙对象的备忘上（heightfield.mjs）。

import { KernelError } from '../../kernel/errors.mjs';

const byCodePoint = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** @typedef {{xs: ArrayLike<number>, ys: ArrayLike<number>}} CellList 区格序号两列（列式存放，不建逐格对象） */
/** @typedef {bigint | number} Level 定点米（bigint）或 +∞（Infinity） */

/** @typedef {{upstreamsOf: (id: string) => readonly string[], orderedOf: (id: string) => CellList | null, cellsOf: (id: string) => CellList, h0At: (x: number, y: number) => bigint | null}} BedSource */
/** @typedef {{ordered: boolean, bed: Level[] | null, index: Map<string, number> | null, cap: Level | null, out: Level | null | undefined}} BedRow 有表序的行记 bed 与 index；没有表序的记 cap（上游出口值之小）；out 未求为 undefined */

/**
 * @param {BedSource} src upstreamsOf：downstream 指向 id 的水体行；orderedOf：有表序的行按表序给区格，没有表序的行给 null；cellsOf：本行足迹的全部区格（次序不限）；
 *   h0At：区格 (x, y) 的代表地表高 h₀（定点米），未知为 null
 * @returns {{bedAt: (id: string, x: number, y: number) => bigint | null, outOf: (id: string) => Level | null}}
 *   bedAt：本行足迹里区格 (x, y) 的河床高，未知为 null（有表序的行里不在表上的格取 h₀）；outOf：出口值，没有为 Infinity，未知为 null
 */
export function createWaterBeds(src) {
  /** @type {Map<string, BedRow>} */
  const rows = new Map();
  /** @type {Set<string>} */
  const visiting = new Set();
  const keyOf = (/** @type {number} */ x, /** @type {number} */ y) => `${x}|${y}`;

  // X 的区格集合的成员判定（打包键排序后二分；海可能有上千万格，不建 Set）。
  function memberOf(/** @type {CellList} */ c) {
    const n = c.xs.length;
    let x0 = c.xs[0];
    let y0 = c.ys[0];
    let y1 = y0;
    for (let j = 1; j < n; j += 1) {
      if (c.xs[j] < x0) x0 = c.xs[j];
      if (c.ys[j] < y0) y0 = c.ys[j];
      if (c.ys[j] > y1) y1 = c.ys[j];
    }
    // 范围 y1 − y0 + 1 格，两侧各留一格（邻格的 y 可比范围大 1）。
    const span = y1 - y0 + 1 + 1 + 1;
    const keys = new Float64Array(n);
    for (let j = 0; j < n; j += 1) keys[j] = (c.xs[j] - x0 + 1) * span + (c.ys[j] - y0 + 1);
    keys.sort();
    return (/** @type {number} */ x, /** @type {number} */ y) => {
      if (y < y0 - 1 || y > y1 + 1 || x < x0 - 1) return false;
      const k = (x - x0 + 1) * span + (y - y0 + 1);
      let lo = 0;
      let hi = n - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (keys[mid] === k) return true;
        if (keys[mid] < k) lo = mid + 1; else hi = mid - 1;
      }
      return false;
    };
  }

  // 汇入格下标：D 表序里到 X 足迹曼哈顿距离最小者中最前的一个。两足迹不相交，最小距离至少 1；D 有格与 X 四邻相接时即表序里第一个相接格（O(|D| log|X|)），
  // 一格都不相接才按 x 排序剪枝求最近（见 junction 内）。
  function junction(/** @type {CellList} */ x, /** @type {CellList} */ d) {
    if (x.xs.length === 0) return 0;
    const has = memberOf(x);
    for (let i = 0; i < d.xs.length; i += 1) {
      const cx = d.xs[i];
      const cy = d.ys[i];
      if (has(cx + 1, cy) || has(cx - 1, cy) || has(cx, cy + 1) || has(cx, cy - 1)) return i;
    }
    // 一格都不相接：X 按 (x, y) 排序后，对 D 每一格从二分位置向两侧扩，|Δx| 已不小于当前最小距离即停（O(|D|·k)，k 为剪枝后实际扫的格数）；
    // 距离最小者中取表序最前（严格小于才更新）。
    const order = Array.from({ length: x.xs.length }, (_, j) => j).sort((p, q) => x.xs[p] - x.xs[q] || x.ys[p] - x.ys[q]);
    const sx = order.map((j) => x.xs[j]);
    const sy = order.map((j) => x.ys[j]);
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < d.xs.length; i += 1) {
      const cx = d.xs[i];
      const cy = d.ys[i];
      let lo = 0;
      let hi = sx.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sx[mid] < cx) lo = mid + 1; else hi = mid; }
      let m = Infinity;
      for (let j = lo; j < sx.length && sx[j] - cx < m; j += 1) m = Math.min(m, sx[j] - cx + Math.abs(sy[j] - cy));
      for (let j = lo - 1; j >= 0 && cx - sx[j] < m; j -= 1) m = Math.min(m, cx - sx[j] + Math.abs(sy[j] - cy));
      if (m < bestD) { bestD = m; best = i; }
    }
    return best;
  }

  /** 本行各上游的出口值（按 id 码点序）；任一未知即 null。 @param {string} id @returns {{id: string, out: Level}[] | null} */
  function upstreamOuts(id) {
    if (visiting.has(id)) throw new KernelError('E-DIM-CYCLE', {}, `water downstream graph has a cycle through ${id}`);
    visiting.add(id);
    try {
      const out = [];
      let unknown = false;
      for (const x of [...src.upstreamsOf(id)].sort(byCodePoint)) {
        const o = outOf(x);
        if (o === null) unknown = true; else out.push({ id: x, out: o });
      }
      return unknown ? null : out;
    } finally {
      visiting.delete(id);
    }
  }

  /** @param {string} id @returns {BedRow} */
  function rowOf(id) {
    const done = rows.get(id);
    if (done !== undefined) return done;
    const ordered = src.orderedOf(id);
    const ups = upstreamOuts(id);
    /** @type {BedRow} */
    const rec = { ordered: ordered !== null, bed: null, index: null, cap: null, out: undefined };
    rows.set(id, rec);
    if (ordered === null) {
      /** @type {Level} */
      let cap = Infinity;
      for (const u of ups || []) if (u.out < cap) cap = u.out;
      rec.cap = ups === null ? null : cap;
      return rec;
    }
    const n = ordered.xs.length;
    /** @type {Map<string, number>} */
    const index = new Map();
    for (let i = 0; i < n; i += 1) if (!index.has(keyOf(ordered.xs[i], ordered.ys[i]))) index.set(keyOf(ordered.xs[i], ordered.ys[i]), i);
    rec.index = index;
    /** @type {Level[]} */
    const lifted = [];
    let unknown = ups === null;
    for (let i = 0; i < n && !unknown; i += 1) {
      const h = src.h0At(ordered.xs[i], ordered.ys[i]);
      if (h === null) unknown = true; else lifted.push(h);
    }
    if (unknown) { rec.out = null; return rec; }
    for (const u of ups || []) {
      const j = n === 0 ? -1 : junction(src.cellsOf(u.id), ordered);
      if (j >= 0 && u.out < lifted[j]) lifted[j] = u.out;
    }
    /** @type {Level[]} */
    const bed = [];
    for (let i = 0; i < n; i += 1) bed.push(i === 0 || lifted[i] < bed[i - 1] ? lifted[i] : bed[i - 1]);
    /** @type {Level} */
    let out = Infinity;
    for (const b of bed) if (b < out) out = b;
    for (const u of ups || []) if (u.out < out) out = u.out;
    rec.bed = bed;
    rec.out = out;
    return rec;
  }

  /** 出口值；没有表序的行要扫整行，只在它是别行的上游时才求。 @param {string} id @returns {Level | null} */
  function outOf(id) {
    const r = rowOf(id);
    if (r.out !== undefined) return r.out;
    /** @type {Level | null} */
    let out = r.cap;
    const cells = src.cellsOf(id);
    for (let i = 0; i < cells.xs.length && out !== null; i += 1) {
      const h = src.h0At(cells.xs[i], cells.ys[i]);
      if (h === null) out = null; else if (h < out) out = h;
    }
    r.out = out;
    return out;
  }

  return {
    bedAt: (id, x, y) => {
      const r = rowOf(id);
      const h = src.h0At(x, y);
      if (h === null) return null;
      if (!r.ordered) return r.cap === null ? null : (typeof r.cap === 'bigint' && r.cap < h ? r.cap : h);
      if (r.bed === null || r.index === null) return null;
      const at = r.index.get(keyOf(x, y));
      const v = at === undefined ? h : r.bed[at];
      // bed 由 h₀ 与上游出口值逐格取小得来，汇入格只在出口值更小时才被替换，故是有限的定点数；+∞ 不会落进 bed。
      return typeof v === 'bigint' ? v : h;
    },
    outOf,
  };
}
