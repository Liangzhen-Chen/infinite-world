// S2-G4b1 单测：高度场控制面与起伏（卷五 §4.3 规则 8 :659）、河床（:663–:668）、区格地形类（规则 9 :670）、区域落格（规则 14 :501）、建筑锚点在父区域足迹内（规则 11 :496）、
// 菜单「此刻」的 cellClass 与 elevationM。写码方自补，不作验收依据。期望值按卷文公式在测试里手算，或先造数据前提再断言；不抄仓库基线计数，不写地点名。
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
import { fixedUnits, fixedToNumber } from '../../server-plugin/kernel/det-math.mjs';
import { zoneAt, landCell } from '../../server-plugin/rules/place/zone.mjs';
import { surfaceAt, cellClassAt, regionCellRep, groundStoreyAt, checkWorldSeed } from '../../server-plugin/rules/place/heightfield.mjs';
import { createWaterBeds } from '../../server-plugin/rules/place/water-bed.mjs';
import { regionGeometry } from '../../server-plugin/rules/place/region-bake.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';

const W = new URL('../../world/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, W), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
const ruleRow = (raw, code, key) => raw.tableDocs[code].rows.find((r) => r.key === key);
const ruleOf = (raw, code, key) => ruleRow(raw, code, key).value;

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
const rowOf = (raw, id) => ({ ...placeDoc(raw).rows[id], ...(placeDoc(raw).generated[id] || {}) });
const terrainEntries = (raw) => raw.vocabDoc.families[placeDoc(raw).dimensions.terrain.vocab].entries;
const classEntries = (raw) => raw.vocabDoc.families.cellclass.entries;
const isWaterRow = (raw, id) => (rowOf(raw, id).classes || []).includes(ruleOf(raw, 'gen', 'roleWaterbody'));
const choose = (g, lodge = 0) => {
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return controlledEntities(g.engine, g.state)[0];
};

const RAW = rawWorld();
const BASE = mountKernel(clone(RAW), caps('s2g4b1-base-'));
const SIDE = ruleOf(RAW, 'grid', 'regionCellM') / ruleOf(RAW, 'grid', 'cellM');
const center = (r) => Math.floor(((r + r + 1) * SIDE) / 2); // 区格中心列（cellM 为 1 的世界数据，区格边长按细格数算）
const colOf = (rx, ry) => ({ w: BASE.engine.bake.heightfield.w, x: center(rx), y: center(ry) });
// 控制点由数据推出：区域行（层根除外）的形心与 anchorElevationM（卷五 :659）。
const ROOT = placeDoc(RAW).gridSpaces[0].root;
const controlRows = () => BASE.engine.bake.regions.rows.filter((id) => id !== ROOT && BASE.engine.bake.regions.geometryOf(id) !== null);
// 一个只占一个区格、不在水体里、有地形的区域行：它的形心就是那个区格的中心列（卷五 :500），是控制点本身（由数据找，不写名）。
const ONE_CELL = controlRows().find((id) => {
  const g = BASE.engine.bake.regions.geometryOf(id);
  return g.cells === 1 && typeof rowOf(RAW, id).terrain === 'string' && !BASE.engine.bake.placeTree.ancestorsOf(id).concat(id).some((x) => isWaterRow(RAW, x));
});
const cellOfRow = (id) => { const [x0, y0] = BASE.engine.bake.regions.geometryOf(id).bbox; return [x0, y0]; };
const flatRelief = (raw) => { for (const e of Object.values(terrainEntries(raw))) e.reliefM = 0; return raw; };

test('1 控制面（卷五 :659）：起伏振幅全置 0 时，控制点所在列的地表高恰为该行 anchorElevationM；改它的值地表高随之变；非控制点列等于最近 heightCtrlK 点的距离平方反比加权（测试里按卷文手算）', () => {
  assert.ok(ONE_CELL, '前提：数据里应有只占一个区格、有地形、不在水体里的区域行');
  const [rx, ry] = cellOfRow(ONE_CELL);
  const flat = flatRelief(clone(RAW));
  const g = mountKernel(clone(flat), caps('s2g4b1-flat-'));
  const elev = rowOf(RAW, ONE_CELL).anchorElevationM;
  assert.equal(surfaceAt(g.engine, g.state, colOf(rx, ry)).heightM, fixedToNumber(fixedUnits(elev)));
  const moved = clone(flat);
  (placeDoc(moved).generated[ONE_CELL] ?? placeDoc(moved).rows[ONE_CELL]).anchorElevationM = elev + 123.5;
  const g2 = mountKernel(moved, caps('s2g4b1-flat2-'));
  assert.equal(surfaceAt(g2.engine, g2.state, colOf(rx, ry)).heightM, fixedToNumber(fixedUnits(elev + 123.5)));
  const K = ruleOf(RAW, 'grid', 'heightCtrlK');
  // 区格代表地表高取区格中心那一列（卷五 :500）：同一区格内任一位置读到的都是它。
  assert.equal(surfaceAt(g.engine, g.state, { w: 0, x: center(rx) + 7, y: center(ry) }).heightM, surfaceAt(g.engine, g.state, colOf(rx, ry)).heightM);
  // 不在控制点上的区格中心：取四邻里非水体、中心不与任何形心重合的一格，按最近 K 点手算（并列取 id 码点序小；权 Π_{j≠i} d_j²，整除向零截断）。
  const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [rx + dx, ry + dy]).find(([x, y]) => {
    const o = g.engine.bake.regions.ownerAt(colOf(x, y));
    return o !== null && typeof rowOf(RAW, o).terrain === 'string' && !g.engine.bake.placeTree.ancestorsOf(o).concat(o).some((id) => isWaterRow(RAW, id))
      && !controlRows().some((id) => { const [cx, cy] = g.engine.bake.regions.geometryOf(id).centroid; return cx === center(x) && cy === center(y); });
  });
  assert.ok(nb, '前提：ONE_CELL 应有一个非水体、不在控制点上的四邻区格');
  const nq = colOf(nb[0], nb[1]);
  const nx = fixedUnits(nq.x);
  const ny = fixedUnits(nq.y);
  const near = controlRows().map((id) => {
    const [cx, cy] = g.engine.bake.regions.geometryOf(id).centroid;
    const dx = fixedUnits(cx) - nx;
    const dy = fixedUnits(cy) - ny;
    return { id, d2: dx * dx + dy * dy, elev: fixedUnits(rowOf(RAW, id).anchorElevationM) };
  }).sort((a, b) => (a.d2 < b.d2 ? -1 : a.d2 > b.d2 ? 1 : a.id < b.id ? -1 : 1)).slice(0, K);
  let num = 0n;
  let den = 0n;
  near.forEach((p, i) => { let w = 1n; near.forEach((o, j) => { if (j !== i) w *= o.d2; }); num += p.elev * w; den += w; });
  assert.equal(surfaceAt(g.engine, g.state, nq).heightM, fixedToNumber(num / den));
});

test('2 起伏（卷五 :659）：振幅不为 0 时地表高偏离控制面，偏离不超过 Σ reliefM·reliefRough^k；该地形 reliefM 翻倍偏离随之约翻倍；同种子两次开局逐列同高，换世界种子起伏变', () => {
  const [rx, ry] = cellOfRow(ONE_CELL);
  const t = rowOf(RAW, ONE_CELL).terrain;
  const { reliefM, reliefRough } = terrainEntries(RAW)[t];
  const flat = mountKernel(flatRelief(clone(RAW)), caps('s2g4b1-r0-'));
  // 取该行区格中心列与相邻几列（同一区格都取中心列；这里比较的是代表列）。
  const cols = [colOf(rx, ry)];
  const dev = (g) => cols.map((c) => surfaceAt(g.engine, g.state, c).heightM - surfaceAt(flat.engine, flat.state, c).heightM);
  const d1 = dev(BASE);
  let bound = 0;
  for (let k = 0, a = reliefM; k < ruleOf(RAW, 'grid', 'reliefOctaves'); k += 1, a *= reliefRough) bound += a;
  for (const d of d1) assert.ok(Math.abs(d) <= bound + 1e-3, `起伏 ${d} 超出振幅上界 ${bound}`);
  const twice = clone(RAW);
  terrainEntries(twice)[t].reliefM = reliefM * 2;
  const g2 = mountKernel(twice, caps('s2g4b1-r2-'));
  dev(g2).forEach((d, i) => assert.ok(Math.abs(d - 2 * d1[i]) <= 1e-3 * ruleOf(RAW, 'grid', 'reliefOctaves') * 2, `翻倍后偏离 ${d} 应约为 ${2 * d1[i]}`));
  // 同种子同高；换种子（rules.gen.worldSeed，开局写入 genesis.worldSeed）后至少一列不同。
  const sample = controlRows().filter((id) => typeof rowOf(RAW, id).terrain === 'string').slice(0, 20).map((id) => { const [x, y] = cellOfRow(id); return colOf(x, y); });
  const again = mountKernel(clone(RAW), caps('s2g4b1-same-'));
  const hs = (g) => sample.map((c) => JSON.stringify(surfaceAt(g.engine, g.state, c)));
  assert.deepEqual(hs(again), hs(BASE));
  const reseeded = clone(RAW);
  ruleRow(reseeded, 'gen', 'worldSeed').value = ruleOf(RAW, 'gen', 'worldSeed') + 1;
  const g3 = mountKernel(reseeded, caps('s2g4b1-seed-'));
  assert.ok(hs(g3).some((h, i) => h !== hs(BASE)[i]), '换世界种子起伏应变');
});

test('3 河床（卷五 :663–:668）：求值器按卷文手算——有表序的行前缀取小、上游出口值从汇入格起向下游传；没有表序的行取 h₀ 与上游出口值之小；h₀ 未知往下游传；成环即拒', () => {
  // 上游 B（有表序，(2,1)→(2,2)）汇入干流 A（有表序，(0,0)→(3,0)），A 汇入海 S（无表序）。
  const cells = { A: [[0, 0], [1, 0], [2, 0], [3, 0]], B: [[2, 2], [2, 1]], S: [[4, 0], [5, 0]] };
  const h0 = new Map([['0,0', 10n], ['1,0', 12n], ['2,0', 8n], ['3,0', 9n], ['2,2', 5n], ['2,1', 7n], ['4,0', 20n], ['5,0', 3n]]);
  const list = (id) => ({ xs: Int32Array.from(cells[id], (c) => c[0]), ys: Int32Array.from(cells[id], (c) => c[1]) });
  const ups = { A: ['B'], S: ['A'], B: [] };
  const beds = (h0At, upstreams = ups) => createWaterBeds({ upstreamsOf: (id) => upstreams[id] || [], orderedOf: (id) => (id === 'S' ? null : list(id)), cellsOf: list, h0At });
  const wb = beds((x, y) => h0.get(`${x},${y}`) ?? null);
  // B：前缀取小 [5, 5]，出口 5；A 的汇入格是表序里第一个与 B 四邻相接的 (2,0)，e = [10, 12, min(8,5), 9]，bed = 前缀取小 [10, 10, 5, 5]。
  assert.deepEqual(cells.B.map(([x, y]) => wb.bedAt('B', x, y)), [5n, 5n]);
  assert.deepEqual(cells.A.map(([x, y]) => wb.bedAt('A', x, y)), [10n, 10n, 5n, 5n]);
  assert.equal(wb.outOf('A'), 5n);
  // 海 S：bed = min(h₀, out(A))。
  assert.deepEqual(cells.S.map(([x, y]) => wb.bedAt('S', x, y)), [5n, 3n]);
  // 不变量：处处 bed ≤ h₀；有表序的行沿表序不升。
  for (const id of ['A', 'B', 'S']) for (const [x, y] of cells[id]) assert.ok(wb.bedAt(id, x, y) <= h0.get(`${x},${y}`));
  // 上游一格 h₀ 未知：B 未知，A 未知（下游随之未知），S 未知。
  const unk = beds((x, y) => (x === 2 && y === 2 ? null : h0.get(`${x},${y}`) ?? null));
  assert.equal(unk.bedAt('A', 0, 0), null);
  assert.equal(unk.bedAt('S', 4, 0), null);
  assert.throws(() => beds((x, y) => h0.get(`${x},${y}`) ?? null, { A: ['B'], B: ['A'], S: [] }).bedAt('A', 0, 0), code('E-DIM-CYCLE'));
  // 真实世界：每条有表序的流水行，沿表序区格代表地表高（即 bed）不升。
  const ordered = BASE.engine.bake.regions.rows.filter((id) => isWaterRow(RAW, id) && Array.isArray(rowOf(RAW, id).boundary) && rowOf(RAW, id).boundary.length > 0
    && RAW.vocabDoc.families[placeDoc(RAW).dimensions.waterKind.vocab].entries[rowOf(RAW, id).waterKind]?.flowing === true);
  assert.ok(ordered.length > 0, '前提：数据里应有有表序的流水行');
  const shortest = ordered.sort((a, b) => rowOf(RAW, a).boundary.length - rowOf(RAW, b).boundary.length)[0];
  let prev = null;
  for (const c of rowOf(RAW, shortest).boundary) {
    const h = surfaceAt(BASE.engine, BASE.state, colOf(c.x, c.y));
    if (h === null) { prev = null; continue; }
    if (prev !== null) assert.ok(h.heightM <= prev, `${shortest} 沿表序在 (${c.x},${c.y}) 上坡：${prev} → ${h.heightM}`);
    prev = h.heightM;
  }
});

test('4 区格地形类（卷五 :670）：取成立条目里 priority 最大者；加一条更高优先的条目即取它；条件只看坡度时按区间判；某地形对某坡度无条目成立加载即拒 E-GRID-CELL-NO-TERRAIN；onRoad、inSettlement 非空为未建数据门', () => {
  const [rx, ry] = cellOfRow(ONE_CELL);
  const t = rowOf(RAW, ONE_CELL).terrain;
  const pos = colOf(rx, ry);
  const entries = classEntries(RAW);
  const holds = Object.keys(entries).filter((c) => entries[c].terrains.includes(t) && entries[c].waterAny.length === 0 && entries[c].slopeRange === null).sort();
  const top = Math.max(...holds.map((c) => entries[c].priority));
  assert.equal(cellClassAt(BASE.engine, BASE.state, pos), holds.find((c) => entries[c].priority === top));
  const withEntry = (patch) => { const raw = clone(RAW); Object.assign(classEntries(raw), patch); return raw; };
  const extra = { terrains: [t], waterAny: [], slopeRange: null, onRoad: null, inSettlement: null, priority: top + 1, genTemplate: entries[holds[0]].genTemplate };
  const g = mountKernel(withEntry({ cellclass_zz_test: extra }), caps('s2g4b1-cc1-'));
  assert.equal(cellClassAt(g.engine, g.state, pos), 'cellclass_zz_test');
  // 只在 [0, 0] 坡度成立的高优先条目：取不取它由该区格坡度定（坡度手算：四邻代表地表高差绝对值的最大者 ÷ regionCellM，截到 1）。
  const g2 = mountKernel(withEntry({ cellclass_zz_test: { ...extra, slopeRange: [0, 0] } }), caps('s2g4b1-cc2-'));
  const h = (x, y) => { const v = surfaceAt(g2.engine, g2.state, colOf(x, y)); return v === null ? null : fixedUnits(v.heightM); };
  const nbs = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => h(rx + dx, ry + dy)).filter((v) => v !== null);
  const most = nbs.map((v) => (v > h(rx, ry) ? v - h(rx, ry) : h(rx, ry) - v)).reduce((a, b) => (b > a ? b : a), 0n);
  const slope = (most * fixedUnits(1)) / fixedUnits(ruleOf(RAW, 'grid', 'regionCellM')); // 定点坡度，整除向零截断
  assert.equal(cellClassAt(g2.engine, g2.state, pos), slope === 0n ? 'cellclass_zz_test' : holds.find((c) => entries[c].priority === top));
  // 兜底条目改成只盖一段坡度：该地形其余坡度无条目成立，加载即拒。
  const gap = clone(RAW);
  for (const c of holds) classEntries(gap)[c].slopeRange = [0, 0.5];
  assert.throws(() => mountKernel(gap, caps('s2g4b1-cc3-')), code('E-GRID-CELL-NO-TERRAIN'));
  const none = clone(RAW);
  for (const c of holds) delete classEntries(none)[c];
  assert.throws(() => mountKernel(none, caps('s2g4b1-cc4-')), code('E-GRID-CELL-NO-TERRAIN'));
  for (const k of ['onRoad', 'inSettlement']) {
    assert.throws(() => mountKernel(withEntry({ cellclass_zz_test: { ...extra, [k]: true } }), caps(`s2g4b1-cc-${k}-`)), code('E-ACT-WRITER-NOT-READY'));
  }
});

test('5 区域落格（卷五 :501、:505）：落在 zoneAt 恰为该区域的区格中心列地表层，同 seedKey 同格；多区格区域各键都落在自己的区格里；经真实 move 落到区域，zoneAt 等于该区域、层号为地表层', () => {
  const { engine, state } = BASE;
  const { regions, placeTree } = engine.bake;
  const check = (place, seedKey) => {
    const p = landCell(engine, state, { place, kind: 'person', seedKey, coarse: true });
    assert.equal(zoneAt(engine, state, p), place);
    assert.equal(p.coarse, true);
    assert.equal(p.z, surfaceAt(engine, state, p).storey);
    assert.deepEqual(regionCellRep(engine, state, p), p, '落点是所在区格的代表格（中心列地表层）');
    assert.deepEqual(landCell(engine, state, { place, kind: 'person', seedKey, coarse: true }), p, '同 seedKey 同格');
    return p;
  };
  check(ONE_CELL, 'k1');
  // 自己占不止一个区格、外包矩形小的区域行（自己的格数 = 几何格数 − 各区域子行格数），由数据找。
  const ownCells = (id) => regions.geometryOf(id).cells - (placeTree.childrenOf.get(id) || []).reduce((s, c) => s + (regions.geometryOf(c)?.cells ?? 0), 0);
  const area = (id) => { const [x0, y0, x1, y1] = regions.geometryOf(id).bbox; return (x1 - x0) * (y1 - y0); };
  const multi = controlRows().filter((id) => ownCells(id) >= 2 && typeof rowOf(RAW, id).terrain === 'string').sort((a, b) => area(a) - area(b))[0];
  assert.ok(multi, '前提：数据里应有自己占多个区格的区域行');
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) check(multi, k);
  // 真实动作：化身 move 到 ONE_CELL。
  const g = mountKernel(clone(RAW), caps('s2g4b1-move-'));
  const av = choose(g, 0);
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: av, to: ONE_CELL }] }).ok, true);
  const pos = g.state.created[av].props.pos;
  assert.equal(zoneAt(g.engine, g.state, pos), ONE_CELL);
  assert.equal(pos.z, surfaceAt(g.engine, g.state, pos).storey);
});

test('6 建筑锚点须在父行区域足迹内（卷五 :496）：锚点所在区格的归属改到父足迹外（父行因此一格不剩也照拒），加载即拒 E-GRID-FOOTPRINT-OUTSIDE-PARENT（产物几何自洽，只改归属）', () => {
  const { regions, placeTree, footprints: fp } = BASE.engine.bake;
  const inRegions = new Set(regions.rows);
  const b = fp.ids.find((id) => inRegions.has(placeTree.parentOf.get(id)));
  assert.ok(b, '前提：应有父行是区域行的建筑');
  const parent = placeTree.parentOf.get(b);
  const anchor = rowOf(RAW, b).anchor;
  const rx = Math.floor(anchor.x / SIDE);
  const ry = Math.floor(anchor.y / SIDE);
  const outside = regions.rows.find((id) => id !== parent && !placeTree.ancestorsOf(id).includes(parent) && !placeTree.ancestorsOf(parent).includes(id));
  const doc = bakeGrid();
  const idx = doc.rows.indexOf(outside);
  const runs = [];
  for (const [y, x, len, i] of doc.runs) {
    if (y !== ry || rx < x || rx >= x + len) { runs.push([y, x, len, i]); continue; }
    if (rx > x) runs.push([y, x, rx - x, i]);
    runs.push([y, rx, 1, idx]);
    if (rx + 1 < x + len) runs.push([y, rx + 1, x + len - rx - 1, i]);
  }
  doc.runs = runs;
  doc.regions = regionGeometry(doc.header.regionCellM, doc.rows, runs, (id) => placeTree.parentOf.get(id));
  assert.throws(() => mountKernel(clone(RAW), caps('s2g4b1-anchor-', { bakes: { grid: doc } })), code('E-GRID-FOOTPRINT-OUTSIDE-PARENT'));
});

test('7 菜单「此刻」：now.cellClass、now.elevationM 等于本人所在区格的地形类与代表地表高；无化身时为 null 且不另记高度缺口；verifyBake 开着照常开局', () => {
  const g = mountKernel(clone(RAW), caps('s2g4b1-now-', { verifyBake: true }));
  const none = g.menu(null).now;
  assert.equal(none.cellClass, null);
  assert.equal(none.elevationM, null);
  assert.ok(!none.gaps.includes('surface_unknown') && !none.gaps.includes('cellclass_unknown'));
  const av = choose(g, 0);
  const pos = g.state.created[av].props.pos;
  const now = g.menu(null).now;
  assert.equal(now.cellClass, cellClassAt(g.engine, g.state, pos));
  assert.equal(now.elevationM, surfaceAt(g.engine, g.state, pos).heightM);
  assert.ok(typeof now.cellClass === 'string' && typeof now.elevationM === 'number');
  assert.ok(!now.gaps.includes('surface_unknown') && !now.gaps.includes('cellclass_unknown'));
});

test('8 区域行 terrain 必填（卷五:106）：任一区域行去掉 terrain、或改指没有 reliefM 的条目，加载即拒 E-DIM-STRUCT-FIELD，不留海拔与地形类未知的口子；世界根名下的区格也有地表高与地形类', () => {
  const { regions } = BASE.engine.bake;
  for (const id of [ROOT, ONE_CELL]) {
    const raw = clone(RAW);
    delete placeDoc(raw).rows[id].terrain;
    if (placeDoc(raw).generated[id]) delete placeDoc(raw).generated[id].terrain;
    assert.throws(() => mountKernel(raw, caps(`s2g4b1-noterrain-${id}-`)), code('E-DIM-STRUCT-FIELD'), id);
  }
  const t = rowOf(RAW, ONE_CELL).terrain;
  const bad = clone(RAW);
  delete terrainEntries(bad)[t].reliefM;
  assert.throws(() => mountKernel(bad, caps('s2g4b1-norelief-')), code('E-DIM-STRUCT-FIELD'));
  // 世界根自己占的区格（由产物游程找：归属为根的第一段）：地表高与地形类都可求。
  const doc = bakeGrid();
  const run = doc.runs.find((r) => doc.rows[r[3]] === ROOT);
  assert.ok(run, '前提：世界根应有自有区格');
  const pos = colOf(run[1], run[0]);
  assert.equal(regions.ownerAt(pos), ROOT);
  assert.equal(typeof surfaceAt(BASE.engine, BASE.state, pos).heightM, 'number');
  assert.equal(cellClassAt(BASE.engine, BASE.state, pos) !== null, true);
});

test('9 建筑落位高度派生（卷五 :496 各层落在锚点所在列地表层号 + 1 + o；S2-G4b1 修改轮二）：任意世界种子开局，每栋足迹最低层 = 锚点列地表层号 + groundOffsetStoreys + 1 + storeyBase；groundOffsetStoreys 越出表头声明的域即加载拒；state 里的世界种子与烘焙种子不等即 E-REPLAY-DIVERGE', () => {
  const forms = RAW.vocabDoc.families[placeDoc(RAW).dimensions.form.vocab].entries;
  const seed0 = ruleOf(RAW, 'gen', 'worldSeed');
  for (const seed of [seed0, seed0 + 7, seed0 + 1234567]) {
    const raw = clone(RAW);
    ruleRow(raw, 'gen', 'worldSeed').value = seed;
    const g = seed === seed0 ? BASE : mountKernel(raw, caps(`s2g4b1-ground-${seed}-`));
    for (const id of g.engine.bake.footprints.ids) {
      const r = rowOf(RAW, id);
      const zMin = Math.min(...g.engine.bake.footprints.cellsOf(id).map((c) => c.z));
      assert.equal(zMin, groundStoreyAt(g.engine, r.anchor) + r.groundOffsetStoreys + 1 + forms[r.form].storeyBase, `${id} 种子 ${seed}`);
    }
  }
  const [lo, hi] = placeDoc(RAW).dimensions.groundOffsetStoreys.domain;
  const b = BASE.engine.bake.footprints.ids[0];
  for (const v of [lo - 1, hi + 1]) {
    const raw = clone(RAW);
    placeDoc(raw).generated[b].groundOffsetStoreys = v;
    assert.throws(() => mountKernel(raw, caps(`s2g4b1-off-${v}-`)), (e) => typeof Object(e).code === 'string' && String(Object(e).code).startsWith('E-DIM-'), String(v));
  }
  const missing = clone(RAW);
  delete placeDoc(missing).generated[b].groundOffsetStoreys;
  assert.throws(() => mountKernel(missing, caps('s2g4b1-off-missing-')), (e) => String(Object(e).code).startsWith('E-DIM-'));
  const other = structuredClone(BASE.state);
  other.genesis.worldSeed = seed0 + 1;
  assert.throws(() => checkWorldSeed(BASE.engine, other), code('E-REPLAY-DIVERGE'));
});
