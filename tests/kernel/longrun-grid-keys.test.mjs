// 线 8（12-06 盲审 Q2-7，李白裁定）：区域划分生长堆改双数组 (d², 次序号) 字典序、区域烘焙按格空间 w 分派。写码方自补，不作验收依据。
// 1 堆随机对拍参照排序；2 旧打包键装不下（(maxD²+1)×区格数 > 2⁵³）的外包框照常划分且结果按规则算得出；3 两个格空间各一份产物，ownerAt 按 pos.w 分派。
// 破坏即红：堆只比 d² → 1 红；恢复旧打包键上限 → 2 红；恢复单格空间断言或不按 w 分派 → 3 红；高度场查询不核 pos.w（非地表格空间也给地表值）→ 4 红。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readWorld } from '../../server-plugin/index.mjs';
import { loadWorld } from '../../server-plugin/rules/load/registry.mjs';
import { fixedConstantsOf } from '../../server-plugin/rules/load/mount.mjs';
import { installFixedConstants } from '../../server-plugin/kernel/det-math.mjs';
import { bakePlaceTree } from '../../server-plugin/rules/bake/place-tree.mjs';
import { PairHeap, planRegions, regionInputOf, regionInputDigest } from '../../server-plugin/rules/place/region-plan.mjs';
import { bakeRegions, regionGeometry } from '../../server-plugin/rules/place/region-bake.mjs';
import { bakeHeightfield, surfaceAt, cellClassAt, groundStoreyAt } from '../../server-plugin/rules/place/heightfield.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';

const RAW = structuredClone(readWorld());
const { registry } = loadWorld(structuredClone(RAW));
installFixedConstants(fixedConstantsOf(loadWorld(structuredClone(RAW)).rules.kernelConstants));
const SIDE = Number(RAW.tableDocs.grid.rows.find((r) => r.key === 'regionCellM').value);
const CELL_M = Number(RAW.tableDocs.grid.rows.find((r) => r.key === 'cellM').value);
const at = (x, y) => ({ x: Math.floor(((x * SIDE) + SIDE / 2) / CELL_M), y: Math.floor(((y * SIDE) + SIDE / 2) / CELL_M) }); // 区格 (x, y) 中心的细格序号
const row = (id, parent, extra = {}) => ({ id, parent, coord: null, targetAreaM2: null, boundary: null, flowing: false, occupied: [], ...extra });

// 可复现的伪随机（xorshift32）。
function rng(seed) {
  let s = seed >>> 0;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; };
}

test('1 双数组堆：随机推入（含大于旧打包上限的 d² 与大量并列）后逐个弹出，次序与参照排序 (d², order) 逐个相同', () => {
  const next = rng(20261207);
  const big = 2 ** 52;
  for (let round = 0; round < 20; round += 1) {
    const heap = new PairHeap();
    /** @type {[number, number][]} */
    const ref = [];
    const n = 1 + (next() % 3000);
    for (let i = 0; i < n; i += 1) {
      // 一半取很小的 d²（制造并列），一半取接近 2⁵² 的；order 唯一（同一格只一个次序号），打乱推入。
      const d2 = next() % 2 === 0 ? next() % 4 : big - (next() % 1000);
      const order = round % 2 === 0 ? i : big - i;
      ref.push([d2, order]);
    }
    for (let i = ref.length - 1; i > 0; i -= 1) { const j = next() % (i + 1); [ref[i], ref[j]] = [ref[j], ref[i]]; }
    for (const [d2, order] of ref) heap.push(d2, order);
    ref.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const got = [];
    for (let o = heap.pop(); o !== -1; o = heap.pop()) got.push(o);
    assert.deepEqual(got, ref.map((r) => r[1]), `round ${round}`);
  }
});

test('2 旧打包键装不下的长条外包框（(maxD²+1)×区格数 > 2⁵³）照常划分：两端两个无目标子行各取一半、种子格归种子行；d² 本身超出安全整数才拒收', () => {
  const cellsX = 300000;
  const box = { x0: 0, y0: 0, cellsX, cellsY: 1 };
  const maxD2 = (cellsX - 1) * (cellsX - 1);
  assert.ok((maxD2 + 1) * cellsX > Number.MAX_SAFE_INTEGER, '夹具须超出旧打包键上限');
  const input = { algoVersion: 1, regionCellM: SIDE, spaces: [{ w: 0, root: 'r', box }], rows: [row('r', null), row('a', 'r', { coord: at(0, 0) }), row('b', 'r', { coord: at(cellsX - 1, 0) })] };
  const plan = planRegions(input);
  assert.deepEqual(plan.errors, []);
  const sp = plan.spaces[0];
  const span = (id) => sp.runs.filter((r) => sp.rows[r[3]] === id).map(([, x, len]) => [x, x + len]);
  // 两个都没有目标：平分父格数，各 cellsX / 2；两边按到种子距离同步生长，正好各占一半。
  assert.deepEqual(span('a'), [[0, cellsX / 2]]);
  assert.deepEqual(span('b'), [[cellsX / 2, cellsX]]);
  const huge = planRegions({ ...input, spaces: [{ w: 0, root: 'r', box: { ...box, cellsX: 2 ** 27, cellsY: 2 ** 27 } }] });
  assert.deepEqual(huge.errors.map((e) => e.code), ['E-DIM-DOMAIN-RANGE'], 'd² 超出安全整数仍拒收，不降级');
});

// ---------- 两个格空间：在真实世界数据的规则与词表上换一张小地点表（w0、w1 各一个根与两个区域子行） ----------
const placeDoc = registry.tables.get('place');
const regionRow = (parent, coord) => ({ classes: ['comp_region'], parent, terrain: 'terrain_plain', anchorElevationM: 120, coord });
const BOX0 = { x0: 0, y0: 0, cellsX: 6, cellsY: 4 };
const BOX1 = { x0: 0, y0: 0, cellsX: 3, cellsY: 2 };
const tinyPlaces = {
  ...placeDoc,
  rows: {
    s0: { classes: ['comp_layer_root', 'comp_region'], parent: null, terrain: 'terrain_plain' },
    s0a: regionRow('s0', { w: 0, ...at(0, 0) }),
    s0b: regionRow('s0', { w: 0, ...at(5, 3) }),
    s1: { classes: ['comp_layer_root', 'comp_region'], parent: null, terrain: 'terrain_plain' },
    s1a: regionRow('s1', { w: 1, ...at(0, 0) }),
    s1b: regionRow('s1', { w: 1, ...at(2, 1) }),
  },
  gridSpaces: [{ w: 1, root: 's1', box: BOX1 }, { w: 0, root: 's0', box: BOX0 }],
};
const tinyRegistry = { tables: new Map([...registry.tables, ['place', tinyPlaces]]) };
const tree = bakePlaceTree(tinyRegistry);
const NO_BUILDINGS = { ids: [], cellsOf: () => [] };
const cap = createDigestCap();

/** 照 tools/bake/build-grid.mjs 的产物格式出各格空间的产物对象。 */
function bakeDocs() {
  const input = regionInputOf(tinyRegistry, RAW, tree, NO_BUILDINGS);
  const { spaces, errors } = planRegions(input);
  assert.deepEqual(errors, []);
  const inputDigest = regionInputDigest(cap, input);
  return spaces.map((sp) => ({
    header: { inputDigest, algoVersion: input.algoVersion, space: { w: sp.w, ...sp.box }, regionCellM: input.regionCellM },
    rows: sp.rows, runs: sp.runs,
    regions: regionGeometry(input.regionCellM, sp.rows, sp.runs, (id) => tree.parentOf.get(id)),
  }));
}

test('3 两个格空间各一份产物：ownerAt 按 pos.w 分派到各自索引（同一 x、y 在两层归不同的行），spaces/rowsOf/spaceOf 各归其层；产物缺一份、多一份或 w 对不上即 E-REPLAY-DIVERGE {bake: grid}', () => {
  const docs = bakeDocs();
  assert.deepEqual(docs.map((d) => d.header.space.w), [0, 1]);
  const regions = bakeRegions(tinyRegistry, RAW, tree, cap, docs, NO_BUILDINGS);
  assert.deepEqual(regions.spaces, [0, 1]);
  assert.deepEqual([...regions.rowsOf(0)].sort(), ['s0', 's0a', 's0b']);
  assert.deepEqual([...regions.rowsOf(1)].sort(), ['s1', 's1a', 's1b']);
  assert.equal(regions.spaceOf('s1b'), 1);
  assert.equal(regions.spaceOf('s0a'), 0);
  assert.equal(regions.ownerAt({ w: 0, ...at(0, 0) }), 's0a');
  assert.equal(regions.ownerAt({ w: 1, ...at(0, 0) }), 's1a');
  assert.equal(regions.ownerAt({ w: 0, ...at(5, 3) }), 's0b');
  assert.equal(regions.ownerAt({ w: 1, ...at(5, 3) }), null, 'w1 外包框只有 3×2 区格');
  assert.equal(regions.ownerAt({ w: 2, ...at(0, 0) }), null, '没有这个格空间');
  assert.equal(regions.geometryOf('s1').cells, BOX1.cellsX * BOX1.cellsY);
  // 产物顺序不影响结果。
  const reversed = bakeRegions(tinyRegistry, RAW, tree, cap, [...docs].reverse(), NO_BUILDINGS);
  assert.equal(reversed.ownerAt({ w: 1, ...at(2, 1) }), regions.ownerAt({ w: 1, ...at(2, 1) }));
  const diverge = (e) => e.code === 'E-REPLAY-DIVERGE' && e.fields.bake === 'grid';
  assert.throws(() => bakeRegions(tinyRegistry, RAW, tree, cap, [docs[0]], NO_BUILDINGS), diverge, '缺 w1 的产物');
  assert.throws(() => bakeRegions(tinyRegistry, RAW, tree, cap, [...docs, docs[1]], NO_BUILDINGS), diverge, '多一份');
  assert.throws(() => bakeRegions(tinyRegistry, RAW, tree, cap, [docs[0], docs[0]], NO_BUILDINGS), diverge, '两份都是 w0');
});

test('4 高度场只建地表格空间（号最小的 w0）：w0 的位置查得到地表高、层号与地类，同一 x、y 落在 w1 一律 null（阶段性简化，退场条件：阶段 4a 立体格立卡）', () => {
  const regions = bakeRegions(tinyRegistry, RAW, tree, cap, bakeDocs(), NO_BUILDINGS);
  const heightfield = bakeHeightfield(tinyRegistry, RAW, tree, regions);
  assert.equal(heightfield.w, 0);
  const engine = { bake: { heightfield, regions, placeTree: tree }, docData: RAW, digestCap: cap };
  const state = {};
  for (const [x, y] of [[0, 0], [2, 1]]) {
    assert.notEqual(surfaceAt(engine, state, { w: 0, ...at(x, y) }), null, `w0 (${x},${y}) 有地表高`);
    assert.notEqual(groundStoreyAt(engine, { w: 0, ...at(x, y) }), null);
    assert.notEqual(cellClassAt(engine, state, { w: 0, ...at(x, y) }), null, `w0 (${x},${y}) 有地类`);
    assert.equal(regions.ownerAt({ w: 1, ...at(x, y) }) === null, false, `前提：w1 (${x},${y}) 在 w1 的外包框里`);
    assert.equal(surfaceAt(engine, state, { w: 1, ...at(x, y) }), null, `w1 (${x},${y}) 没有地形，地表高为 null`);
    assert.equal(groundStoreyAt(engine, { w: 1, ...at(x, y) }), null);
    assert.equal(cellClassAt(engine, state, { w: 1, ...at(x, y) }), null, `w1 (${x},${y}) 地类为 null`);
  }
});
