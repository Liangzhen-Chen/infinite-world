// S2-G4a 单测：区域足迹离线划分（卷五 §4.1 规则 10 :490–:494）、烘焙产物读法与摘要核对（卷二十七 R27-4.13 :570、R27-5.9 :634）、zoneAt 区域回落（规则 12 :499）、
// 区域几何（规则 13 :500）。写码方自补，不作验收依据。划分不变量用测试里自造的小夹具（RegionInput 形状）手算期望；真实世界只断言由数据推出的性质，不抄基线计数。
// 世界数据经测试副本改动，不改 world/；存档根目录用 tests/accept/temp-root.mjs#testTempRoot。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testTempRoot } from '../accept/temp-root.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { mergeOwners } from '../../server-plugin/rules/load/registry-shards.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { planRegions } from '../../server-plugin/rules/place/region-plan.mjs';
import { regionGeometry } from '../../server-plugin/rules/place/region-bake.mjs';

const W = new URL('../../world/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, W), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
const ruleOf = (raw, code, key) => raw.tableDocs[code].rows.find((r) => r.key === key).value;

function owners() {
  const dir = new URL('ontology/state-owners.d/', W);
  const names = existsSync(dir) ? readdirSync(dir).sort() : [];
  const shards = names.map((n) => ({ file: `world/ontology/state-owners.d/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return mergeOwners({ file: 'world/ontology/state-owners.json', doc: json('ontology/state-owners.json') }, shards).doc;
}
function rawWorld() {
  const dims = new URL('ontology/dimensions/', W);
  const acts = new URL('actions/', W);
  const registryRows = json('rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dims).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dims), 'utf8'))),
    namedStructsDoc: json('ontology/named-structs.json'),
    owners: clone(owners()),
    registryRows,
    tableDocs: Object.fromEntries(registryRows.map((r) => [r.code, json(`rules/${r.file}`)])),
    digestExclude: json('rules/tables/digest-exclude.json').paths,
    primitivesDoc: json('ontology/primitives.json'),
    vocabDoc: json('ontology/dimensions/_vocab.json'),
    unitsDoc: json('ontology/dimensions/_units.json'),
    distributionsDoc: json('ontology/dimensions/_distributions.json'),
    effectsDoc: json('ontology/dimensions/_effects.json'),
    actionDocs: readdirSync(acts).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, acts), 'utf8'))),
  };
}
const bakeGrid = () => json('bake/grid-w0.json');
const caps = (tag, extra = {}) => ({ digestCap: createDigestCap(), saveRoot: pathToFileURL(join(testTempRoot(tag), '/')), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([]), bakes: { grid: bakeGrid() }, ...extra });
const code = (c) => (e) => e.code === c;
const placeDoc = (raw) => raw.dimensionDocs.find((d) => d.kind === 'place');

// ---------- 小夹具：外包框 10 × 8 区格，regionCellM 100（定点常数由真实世界开局装入 det-math） ----------
mountKernel(rawWorld(), caps('s2g4a-init-'));
const CELL = 100;
const BOX = { x0: 0, y0: 0, cellsX: 10, cellsY: 8 };
const row = (id, parent, extra = {}) => ({ id, parent, coord: null, targetAreaM2: null, boundary: null, flowing: false, ...extra });
const at = (x, y) => ({ x: x * CELL + CELL / 2, y: y * CELL + CELL / 2 }); // 区格 (x, y) 中心的米坐标
const fixture = (rows) => ({ algoVersion: 1, regionCellM: CELL, spaces: [{ w: 0, root: 'r', box: BOX }], rows: [row('r', null), ...rows] });
// 解出 id → 区格集合（各行只记最深归属；足迹含后代的格）。
function footprints(plan) {
  const sp = plan.spaces[0];
  const own = new Map(sp.rows.map((id) => [id, new Set()]));
  for (const [y, x, len, i] of sp.runs) for (let k = 0; k < len; k += 1) own.get(sp.rows[i]).add(`${x + k},${y}`);
  return own;
}
const BASE = [
  row('a', 'r', { coord: at(1, 1), targetAreaM2: 5 * CELL * CELL }),
  row('b', 'r', { coord: at(7, 5), targetAreaM2: 2.5 * CELL * CELL }), // 2.5 格 → 向上取整 3 格
  row('c', 'r', { coord: at(4, 6) }), // 无目标：平分剩余，独一个即取全部剩余
  row('d', 'r', { boundary: [{ x0: 0, x1: 2, y0: 6, y1: 8 }, { x0: 1, x1: 3, y0: 7, y1: 8 }] }), // 两矩形重叠一格，并集 5 格
];

test('1 划分：作者 boundary 矩形之并展开成区格并集；有目标者恰取 ceil(目标 ÷ 区格面积) 格；无目标者平分剩余、够不着的格归父行；兄弟两两不相交且铺满父足迹', () => {
  const plan = planRegions(fixture(BASE));
  assert.deepEqual(plan.errors, []);
  const fp = footprints(plan);
  assert.deepEqual([...fp.get('d')].sort(), ['0,6', '0,7', '1,6', '1,7', '2,7']);
  assert.equal(fp.get('a').size, 5);
  assert.equal(fp.get('b').size, 3);
  const total = BOX.cellsX * BOX.cellsY;
  // a 从种子 (1,1) 按 (距离平方, x, y) 先取四邻 (0,1)、(1,0)、(1,2)、(2,1)，正好 5 格成十字，把角格 (0,0) 围死：
  // c 四邻生长够不到它，按规则 10「剩下没有被占的区格归父行自己」归根行；c 取其余全部。
  assert.deepEqual([...fp.get('a')].sort(), ['0,1', '1,0', '1,1', '1,2', '2,1']);
  assert.deepEqual([...fp.get('r')], ['0,0']);
  assert.equal(fp.get('c').size, total - 5 - 3 - 5 - 1);
  const all = [...fp.values()].flatMap((s) => [...s]);
  assert.equal(new Set(all).size, all.length, '一格只归一行');
  assert.equal(all.length, total, '外包框每格都有归属');
  assert.ok(fp.get('a').has('1,1') && fp.get('b').has('7,5') && fp.get('c').has('4,6'), '种子格归种子行');
});

test('2 生长不变量：打乱子行存放顺序逐格相同；子行再划分不改父足迹（子 ⊆ 父，父足迹 = 自己 ∪ 子）', () => {
  const plan = planRegions(fixture(BASE));
  const shuffled = planRegions(fixture([BASE[3], BASE[1], BASE[0], BASE[2]]));
  assert.deepEqual(shuffled, plan);
  const fp = footprints(plan);
  const withKids = planRegions(fixture([...BASE, row('a1', 'a', { coord: at(1, 1), targetAreaM2: 2 * CELL * CELL }), row('a2', 'a', { coord: at(2, 1), targetAreaM2: CELL * CELL })]));
  assert.deepEqual(withKids.errors, []);
  const fk = footprints(withKids);
  assert.deepEqual(new Set([...fk.get('a'), ...fk.get('a1'), ...fk.get('a2')]), fp.get('a'));
  assert.equal(fk.get('a1').size, 2);
  assert.equal(fk.get('a2').size, 1);
  for (const id of ['b', 'c', 'd']) assert.deepEqual(fk.get(id), fp.get(id), id);
  // 几何沿包含树累加：a 的格数含后代。
  const sp = withKids.spaces[0];
  const parents = new Map(fixture([...BASE, row('a1', 'a'), row('a2', 'a')]).rows.map((r) => [r.id, r.parent]));
  const geo = regionGeometry(CELL, sp.rows, sp.runs, (id) => parents.get(id));
  assert.equal(geo.a.cells, 5);
  assert.equal(geo.a.areaM2, 5 * CELL * CELL);
  assert.equal(geo.r.cells, BOX.cellsX * BOX.cellsY);
  // 形心 = 各区格中心的平均：d 的 5 格中心 x 为 50,150,50,150,250（米）→ 650 ÷ 5 = 130；y 为 650,650,750,750,750 → 3550 ÷ 5 = 710。
  assert.deepEqual(geo.d.centroid, [130, 710]);
  assert.deepEqual(geo.d.bbox, [0, 6, 3, 8]);
});

test('3 加载校验记进 errors：兄弟 boundary 重叠、矩形不连通、同父两种子同格、种子出父足迹、流水水体写矩形、缺 coord', () => {
  const errs = (rows) => planRegions(fixture(rows)).errors.map((e) => `${e.code}:${e.id}`);
  assert.ok(errs([...BASE, row('e', 'r', { boundary: [{ x0: 1, x1: 2, y0: 7, y1: 8 }] })]).includes('E-GRID-SIBLING-OVERLAP:e'));
  assert.ok(errs([row('e', 'r', { boundary: [{ x0: 0, x1: 1, y0: 0, y1: 1 }, { x0: 5, x1: 6, y0: 5, y1: 6 }] })]).includes('E-DIM-DOMAIN-RANGE:e'));
  assert.ok(errs([...BASE, row('f', 'r', { coord: at(1, 1) })]).includes('E-GRID-SEED-SAME-CELL:f'));
  assert.ok(errs([row('g', 'r', { coord: at(40, 40) })]).includes('E-GRID-FOOTPRINT-OUTSIDE-PARENT:g'));
  assert.ok(errs([row('h', 'r', { flowing: true, boundary: [{ x0: 0, x1: 2, y0: 0, y1: 1 }] })]).includes('E-DIM-STRUCT-FIELD:h'));
  assert.ok(errs([row('h', 'r', { flowing: true, boundary: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 0 }] })]).includes('E-GRID-WATER-BAND:h'));
  assert.deepEqual(errs([row('h', 'r', { flowing: true, boundary: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] })]), []);
  assert.ok(errs([row('k', 'r')]).includes('E-DIM-REQUIRED-MISSING:k'));
});

test('4 真实世界：zoneAt 区域回落——无区域子行、无作者 boundary 的区域行，其种子区格那一列（建筑足迹外）归它；areaM2 = 格数 × regionCellM²；外包框外与别的格空间为 null', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('s2g4a-zone-'));
  const { regions, placeTree } = g.engine.bake;
  const cellM = ruleOf(raw, 'grid', 'cellM');
  const rc = ruleOf(raw, 'grid', 'regionCellM');
  const per = rc / cellM;
  const inRegions = new Set(regions.rows);
  const rows = placeDoc(raw).rows;
  const gen = placeDoc(raw).generated;
  const coordOf = (id) => (gen[id] && gen[id].coord) || rows[id].coord;
  const boundaryOf = (id) => (gen[id] && gen[id].boundary) || rows[id].boundary;
  // 派生划分的行（没有作者 boundary）：种子格必归它自己或它的区域后代；取没有区域子行的那些。
  const leaves = regions.rows.filter((id) => coordOf(id) && !(boundaryOf(id) || []).length && !(placeTree.childrenOf.get(id) || []).some((c) => inRegions.has(c)));
  assert.ok(leaves.length > 0);
  // 高处的层号避开一切建筑足迹（建筑层号由锚点推出，取其最大再往上）。
  const zTop = Math.max(...g.engine.bake.footprints.ids.flatMap((id) => g.engine.bake.footprints.cellsOf(id).map((c) => c.z))) + 1;
  for (const id of leaves) {
    const c = coordOf(id);
    const rx = Math.floor(c.x / rc);
    const ry = Math.floor(c.y / rc);
    const pos = { w: 0, x: rx * per + per / 2, y: ry * per + per / 2, z: zTop };
    assert.equal(zoneAt(g.engine, g.state, pos), id, id);
    const geo = regions.geometryOf(id);
    assert.equal(geo.areaM2, geo.cells * rc * rc, id);
  }
  const box = placeDoc(raw).gridSpaces[0].box;
  assert.equal(zoneAt(g.engine, g.state, { w: 0, x: (box.x0 - 1) * per, y: box.y0 * per, z: 0 }), null);
  assert.equal(zoneAt(g.engine, g.state, { w: 1, x: 0, y: 0, z: 0 }), null);
  // 建筑足迹内的格仍给建筑（建筑比所在区域行深）。
  const b = g.engine.bake.footprints.ids[0];
  assert.equal(zoneAt(g.engine, g.state, g.engine.bake.footprints.cellsOf(b)[0]), b);
});

test('5 摘要失配拒开局：改一行 coord 不重建 → E-REPLAY-DIVERGE {bake: grid}；产物游程被改 → 同码；caps 缺 bakes → E-DIM-STRUCT-FIELD；verifyBake 开着照常开局', () => {
  const raw = rawWorld();
  const id = mountKernel(clone(raw), caps('s2g4a-mm0-')).engine.bake.regions.rows.find((x) => placeDoc(raw).rows[x].coord);
  const fx = clone(raw);
  const r = placeDoc(fx).rows[id];
  r.coord = { x: r.coord.x + ruleOf(raw, 'grid', 'regionCellM'), y: r.coord.y };
  const isGridDiverge = (e) => e.code === 'E-REPLAY-DIVERGE' && e.fields.bake === 'grid';
  assert.throws(() => mountKernel(fx, caps('s2g4a-mm1-')), isGridDiverge);
  const tampered = bakeGrid();
  const k = tampered.runs.findIndex((run, i) => i > 0 && tampered.runs[i - 1][0] === run[0] && tampered.runs[i - 1][3] !== run[3]);
  tampered.runs[k][3] = tampered.runs[k - 1][3];
  assert.throws(() => mountKernel(clone(raw), caps('s2g4a-mm2-', { bakes: { grid: tampered } })), isGridDiverge);
  assert.throws(() => mountKernel(clone(raw), caps('s2g4a-mm3-', { bakes: undefined })), code('E-DIM-STRUCT-FIELD'));
  assert.throws(() => mountKernel(clone(raw), caps('s2g4a-mm4-', { bakes: {} })), code('E-DIM-STRUCT-FIELD'));
  assert.ok(mountKernel(clone(raw), caps('s2g4a-vb-', { verifyBake: true })).engine.bake.regions);
});

test('6 划分避让同父建筑：父行建筑所占区格记为已占——派生兄弟生长不取、平分剩余不计它们、种子或作者 boundary 落进去即 E-GRID-SIBLING-OVERLAP、所占格出父足迹即 E-GRID-FOOTPRINT-OUTSIDE-PARENT（卷五:462、:490、:493、:496）', () => {
  const blockedCells = [[0, 2, 1], [0, 3, 1]]; // [w, x, y]：紧挨 a 种子 (1,1) 东侧两格
  const withRoot = (rows, occupied = blockedCells) => ({ ...fixture(rows), rows: [row('r', null, { occupied }), ...rows] });
  const plan = planRegions(withRoot([row('a', 'r', { coord: at(1, 1), targetAreaM2: 5 * CELL * CELL }), row('c', 'r', { coord: at(8, 6) })]));
  assert.deepEqual(plan.errors, []);
  const fp = footprints(plan);
  assert.deepEqual([...fp.get('r')].sort(), ['2,1', '3,1'], '建筑所占格留给父行');
  assert.equal(fp.get('a').size, 5);
  assert.ok(!fp.get('a').has('2,1') && !fp.get('c').has('2,1') && !fp.get('c').has('3,1'));
  // c 无目标：平分「父格数 − a 的目标 − 建筑所占 2 格」，正好取完其余各格。
  assert.equal(fp.get('c').size, BOX.cellsX * BOX.cellsY - 5 - blockedCells.length);
  const errs = (rows, occupied) => planRegions(withRoot(rows, occupied)).errors.map((e) => `${e.code}:${e.id}`);
  assert.ok(errs([row('e', 'r', { coord: at(2, 1) })]).includes('E-GRID-SIBLING-OVERLAP:e'));
  assert.ok(errs([row('e', 'r', { boundary: [{ x0: 2, x1: 4, y0: 0, y1: 1 }, { x0: 3, x1: 4, y0: 1, y1: 2 }] })]).includes('E-GRID-SIBLING-OVERLAP:e'));
  assert.ok(errs([], [[0, 40, 40]]).includes('E-GRID-FOOTPRINT-OUTSIDE-PARENT:r'));
});

test('7 加载核对：建筑格落在同父区域兄弟上即 E-GRID-SIBLING-OVERLAP、落出父区域足迹即 E-GRID-FOOTPRINT-OUTSIDE-PARENT（产物摘要与几何自洽，只改归属，卷五:462 规则 3）', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('s2g4a-sib0-'));
  const { regions, placeTree, footprints: fp } = g.engine.bake;
  const inRegions = new Set(regions.rows);
  // 由数据找一栋父行有区域子行的建筑（不写地点名）。
  const b = fp.ids.find((id) => (placeTree.childrenOf.get(placeTree.parentOf.get(id)) || []).some((c) => inRegions.has(c)));
  assert.ok(b, '数据里应有与区域兄弟同父的建筑');
  const parent = placeTree.parentOf.get(b);
  const sibling = placeTree.childrenOf.get(parent).find((c) => inRegions.has(c));
  const rc = ruleOf(raw, 'grid', 'regionCellM') / ruleOf(raw, 'grid', 'cellM');
  const c0 = fp.cellsOf(b)[0];
  const rx = Math.floor(c0.x / rc);
  const ry = Math.floor(c0.y / rc);
  const reassign = (ownerId) => {
    const doc = bakeGrid();
    const idx = doc.rows.indexOf(ownerId);
    const runs = [];
    for (const [y, x, len, i] of doc.runs) {
      if (y !== ry || rx < x || rx >= x + len) { runs.push([y, x, len, i]); continue; }
      if (rx > x) runs.push([y, x, rx - x, i]);
      runs.push([y, rx, 1, idx]);
      if (rx + 1 < x + len) runs.push([y, rx + 1, x + len - rx - 1, i]);
    }
    doc.runs = runs;
    doc.regions = regionGeometry(doc.header.regionCellM, doc.rows, runs, (id) => placeTree.parentOf.get(id));
    return doc;
  };
  assert.throws(() => mountKernel(clone(raw), caps('s2g4a-sib1-', { bakes: { grid: reassign(sibling) } })), code('E-GRID-SIBLING-OVERLAP'));
  const outside = regions.rows.find((id) => id !== parent && !placeTree.ancestorsOf(id).includes(parent));
  assert.throws(() => mountKernel(clone(raw), caps('s2g4a-sib2-', { bakes: { grid: reassign(outside) } })), code('E-GRID-FOOTPRINT-OUTSIDE-PARENT'));
});

test('8 父足迹先包住子孙（线 10 方案乙）：子区域的种子在父行目标面积之外时，父行按最近优先接着长到盖住它，不报出父足迹；子孙建筑所占格同样要包住；只长到盖住为止', () => {
  // a 目标 1 格、种子 (1,1)；它的子行 a1 种子在 (4,1)，离 a 种子 3 格（距离平方 9）。去掉这条规则，a 只有 1 格，a1 即 E-GRID-FOOTPRINT-OUTSIDE-PARENT。
  const rows = [row('a', 'r', { coord: at(1, 1), targetAreaM2: CELL * CELL }), row('a1', 'a', { coord: at(4, 1), targetAreaM2: CELL * CELL }), row('b', 'r', { coord: at(8, 6) })];
  const plan = planRegions(fixture(rows));
  assert.deepEqual(plan.errors, []);
  const fp = footprints(plan);
  const all = new Set([...fp.get('a'), ...fp.get('a1')]);
  assert.ok(fp.get('a1').has('4,1'), '子行占自己的种子格');
  // 最近优先只长到盖住为止：a 的每一格到 a 种子的距离平方都不超过 9；距离平方小于 9 的格一个不缺（盘内先满）。
  const d2 = (k) => { const [x, y] = k.split(',').map(Number); return (x - 1) ** 2 + (y - 1) ** 2; };
  for (const k of all) assert.ok(d2(k) <= 9, `${k} 超出最近优先该到的范围`);
  for (let x = 0; x < BOX.cellsX; x += 1) for (let y = 0; y < BOX.cellsY; y += 1) if (d2(`${x},${y}`) < 9) assert.ok(all.has(`${x},${y}`), `${x},${y} 应在 a 里`);
  // 打乱存放顺序逐格相同。
  assert.deepEqual(planRegions(fixture([rows[2], rows[1], rows[0]])), plan);
  // 子孙的建筑所占格（孙行 a1 的建筑压着 (5,1)）也要包住：a 长到含 (5,1)，那格留给 a1 的建筑（a1 自己的足迹里）。
  const withBld = planRegions(fixture([rows[0], { ...rows[1], occupied: [[0, 5, 1]] }, rows[2]]));
  assert.deepEqual(withBld.errors, []);
  const fb = footprints(withBld);
  assert.ok(new Set([...fb.get('a'), ...fb.get('a1')]).has('5,1'));
});

test('8b 父足迹包不住子孙即报错：要包的格是兄弟的种子、出了祖父足迹、或被兄弟的作者 boundary 隔开长不到', () => {
  const errs = (rows) => planRegions(fixture(rows)).errors.map((e) => `${e.code}:${e.id}`);
  const a = row('a', 'r', { coord: at(1, 1), targetAreaM2: CELL * CELL });
  assert.ok(errs([a, row('a1', 'a', { coord: at(4, 1) }), row('b', 'r', { coord: at(4, 1) })]).includes('E-GRID-SIBLING-OVERLAP:a'));
  assert.ok(errs([a, row('a1', 'a', { coord: at(40, 40) })]).includes('E-GRID-FOOTPRINT-OUTSIDE-PARENT:a'));
  // b 的作者 boundary 是整列 x=3 的墙，a 在西、a1 的种子 (6,1) 在东：a 长不过去。
  assert.ok(errs([a, row('a1', 'a', { coord: at(6, 1) }), row('b', 'r', { boundary: [{ x0: 3, x1: 4, y0: 0, y1: BOX.cellsY }] })]).includes('E-GRID-FOOTPRINT-OUTSIDE-PARENT:a'));
});

test('8d 兄弟不得占用别人预留的格：b 种子离 a 的预留格 (4,1) 比 a 近，有规则时 (4,1) 仍归 a（给它的子行 a1），b 的足迹不含它；去掉这条约束 b 先取走它，a 包不住即报错', () => {
  // 手算：b 种子 (6,1) 到 (4,1) 距离平方 4，排在 b 的第 9 轮（距离平方 1、2 共 8 格先取）；a 种子 (1,1) 到 (3,1) 距离平方 4，第 10 轮才取到 (3,1)，之后才够得着 (4,1)。
  const rows = [row('a', 'r', { coord: at(1, 1), targetAreaM2: CELL * CELL }), row('a1', 'a', { coord: at(4, 1), targetAreaM2: CELL * CELL }), row('b', 'r', { coord: at(6, 1) })];
  const plan = planRegions(fixture(rows));
  assert.deepEqual(plan.errors, []);
  const fp = footprints(plan);
  assert.ok(fp.get('a1').has('4,1'), '预留格归 a 的子行');
  assert.ok(!fp.get('b').has('4,1'), '反例：兄弟 b 不得占 a 的预留格');
  assert.ok(fp.get('b').has('5,1'), '前提：b 紧挨着预留格长');
});

test('8c 真实世界：带建筑的区域行可以挂在带建筑的区域行下（坊在镇下），烘焙几何里每个区域行的外包框都在其区域父行的外包框内', () => {
  const raw = rawWorld();
  const { engine } = mountKernel(clone(raw), caps('s2g4a-ward-'));
  const { placeTree, footprints: fps, regions } = engine.bake;
  const geo = (id) => regions.geometryOf(id) ?? undefined;
  const hasBuildings = (id) => (placeTree.childrenOf.get(id) || []).some((c) => fps.cellsOf(c).length > 0);
  const regionIds = Object.keys(placeDoc(raw).rows).filter((id) => geo(id) !== undefined);
  // 前提：数据里有这种两层（不认具体 id）。
  assert.ok(regionIds.some((id) => hasBuildings(id) && geo(String(placeTree.parentOf.get(id))) !== undefined && hasBuildings(String(placeTree.parentOf.get(id)))), '前提：有带建筑的区域行挂在带建筑的区域行下');
  for (const id of regionIds) {
    const p = placeTree.parentOf.get(id);
    if (typeof p !== 'string' || geo(p) === undefined) continue;
    const [ax0, ay0, ax1, ay1] = geo(id).bbox;
    const [bx0, by0, bx1, by1] = geo(p).bbox;
    assert.ok(ax0 >= bx0 && ay0 >= by0 && ax1 <= bx1 && ay1 <= by1, `${id} 的外包框在父行 ${p} 之内`);
  }
});
