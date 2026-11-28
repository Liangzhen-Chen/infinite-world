// S2-G4a（区域足迹与落格）黑盒验收支撑。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4a。
// 只提供：临时根、隔离副本（HEAD 干净副本）、烘焙工具的调用与产物字节读法、产品入口的薄包装（开局、选落脚处、存读档）；
// 期望值的村名、格数、坐标都从 world/ 数据读，不写死。不 mock 任何内核、规则或入口，不调内部函数。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { express } from '../../support/express.mjs';
import { ownerOfPlace } from '../../support/governor-of-data.mjs';
import { testTempRoot, removeTempRoot, writeUnderTempRoot, removeUnderTempRoot } from '../../accept/temp-root.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const loadJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

// —— 数据（期望值来源）——
export const PLACE_JSON_REL = 'world/ontology/dimensions/place.json';
export const PLACE_ROWS = loadJson(join(ROOT, PLACE_JSON_REL)).rows;
// 建筑的组件类（卷五:462 规则 2）：挂该组件类的地点行即建筑。
const BUILDING_CLASS = 'comp_facility';
export const isBuilding = (id) => PLACE_ROWS[id]?.classes?.includes(BUILDING_CLASS) === true;
export const BUILDING_IDS = Object.keys(PLACE_ROWS).filter(isBuilding).sort();

// 区域（村）：一栋建筑的父地点，自身不是建筑，且带 coord（数据推出，不写村名）。
export const regionOfBuilding = (id) => {
  const p = PLACE_ROWS[id]?.parent;
  return p && !isBuilding(p) && PLACE_ROWS[p]?.coord !== undefined ? p : null;
};

// —— 临时根与隔离副本 ——
const ROOTS = [];
export const newRoot = (prefix) => {
  const r = testTempRoot(prefix);
  ROOTS.push(r);
  return r;
};
export function cleanup() {
  for (const r of ROOTS.splice(0)) removeTempRoot(r);
}

// 在隔离副本里跑烘焙工具（副本里的 tools/bake/build-grid.mjs）：args 为 [] 即一键重建，['--check'] 即校验。
export function runBuild(copyRoot, args = []) {
  const r = spawnSync(process.execPath, ['tools/bake/build-grid.mjs', ...args], {
    cwd: copyRoot, encoding: 'utf8', maxBuffer: 1 << 26,
  });
  if (r.error) throw r.error;
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

// world/bake 下全部产物文件的内容摘要（相对路径 → sha256）；不假设文件名与格式，只比字节。
export function bakeDigest(repo) {
  const dir = join(repo, 'world', 'bake');
  const out = {};
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(repo, p).split(sep).join('/')] = createHash('sha256').update(readFileSync(p)).digest('hex');
    }
  };
  walk(dir);
  return out;
}
// 删掉产物目录（从空重建用）。
export function dropBake(copyRoot) {
  removeUnderTempRoot(copyRoot, 'world/bake');
}

// 改副本里的地点数据（只写副本，写入只落在临时根）。
export function editPlace(copyRoot, mutate) {
  const doc = loadJson(join(copyRoot, PLACE_JSON_REL));
  mutate(doc);
  writeUnderTempRoot(copyRoot, PLACE_JSON_REL, JSON.stringify(doc, null, 1));
}

// —— 产品入口：装配与开局 ——
// 从装配出的 server-plugin/index.mjs 启动世界（仓库本身或隔离副本）；saveRoot 缺省新建临时根。
// 装配模块（index.mjs）：仓库或隔离副本各自的 server-plugin。
export const modOf = (repo) => import(pathToFileURL(join(repo, 'server-plugin', 'index.mjs')).href);
export async function bootAt(repo, saveRoot) {
  const mod = await modOf(repo);
  const root = saveRoot ?? newRoot('g4a-save-');
  const world = await mod.init(express.Router(), { saveRoot: root });
  return { world, saveRoot: root };
}

// 开局菜单里 act_choose_origin 的某个槽的候选（lodge 为落脚处建筑 id 数组）。
export function slotOffer(world, slot) {
  const a = world.menu(null).affordances.find((x) => (x.act ?? x.id) === 'act_choose_origin');
  assert.ok(a, '开局菜单应含 act_choose_origin');
  assert.ok(Array.isArray(a.slots?.[slot]), `act_choose_origin 应给出 ${slot} 候选`);
  return a.slots[slot];
}
export const lodgeOffer = (world) => slotOffer(world, 'lodge');
const personIds = (world) => Object.keys(world.state.created ?? {})
  .filter((id) => world.state.created[id].kind === 'person');

// 选来历：species、origin 取下标 0；落脚处取 lodge 候选的下标；出生地取与落脚处同归属的一项（卷八:1708 勘误、卷十:499）。
export function chooseOrigin(world, lodgeIndex) {
  const lodge = lodgeOffer(world)[lodgeIndex];
  const places = slotOffer(world, 'place');
  const owner = ownerOfPlace(ROOT, lodge);
  const placeIndex = places.findIndex((p) => owner !== null && ownerOfPlace(ROOT, p) === owner);
  assert.ok(placeIndex >= 0, `出生地候选里应有与落脚处 ${lodge} 同归属的一项`);
  return world.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: placeIndex, lodge: lodgeIndex } });
}

// 开一局：选第一个「落在某区域（村）里」的落脚处。返回化身、落脚处、其所在区域（村）。
export async function startInVillage(world) {
  const before = personIds(world);
  const offer = lodgeOffer(world);
  const idx = offer.findIndex((id) => regionOfBuilding(id) !== null);
  assert.ok(idx >= 0, '前提：落脚处候选里应有一栋建筑位于某区域（村）之下');
  const r = await chooseOrigin(world, idx);
  assert.equal(r?.ok === true || r?.result === 'ok', true, `选来历应成功：${JSON.stringify(r)}`);
  const [avatar] = personIds(world).filter((id) => !before.includes(id));
  assert.ok(avatar, '选来历应新建化身');
  return { avatar, lodge: offer[idx], village: regionOfBuilding(offer[idx]), offer };
}

// 「此刻」读数（menu 回复的 now，卷二十 §3.1、env.mjs nowOf）。
export const nowOf = (world, avatar) => world.menu(avatar).now;
export const ZONE_GAP = 'zone_unknown';

// 存读档复演用的世界快照字节（canon 键序不计）。
// 键序规范化（递归按键名排序，bigint 记 n 后缀），比较两份状态时键序不计。
export const canon = (v) => JSON.stringify(v, (_k, x) => {
  if (typeof x === 'bigint') return `${x}n`;
  if (x && typeof x === 'object' && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]));
  return x;
});

// —— 公开产物格式（主会话定，world/bake/grid-w0.json）——
// header: {inputDigest, algoVersion, space: {w, x0, y0, cellsX, cellsY}, regionCellM}；rows: [id…]（行序号→id）；
// runs: [[y, xStart, len, rowIdx]…]（按 y、xStart 升序，每格至多一条游程）；regions: {id: {cells, bbox, centroid, areaM2}}。
export const readGrid = (repo) => loadJson(join(repo, 'world', 'bake', 'grid-w0.json'));
export const ancestorsOfRow = (id) => {
  const out = [];
  let p = PLACE_ROWS[id]?.parent;
  while (p) { out.push(p); p = PLACE_ROWS[p]?.parent; }
  return out;
};
export const regionCellMOfRules = () => {
  const row = loadJson(join(ROOT, 'world/rules/tables/grid.json')).rows.find((r) => r.key === 'regionCellM');
  assert.ok(row, 'grid.json 应有规则行 regionCellM');
  return row.value;
};
// 每个区域行的统计（按包含树：一格计入归属行及其全部祖先行）：own 为直接归属格数，cells 为足迹格数，bbox 为足迹的 [minX, minY, maxX+1, maxY+1]（左闭右开，同写码方 regions.*.bbox 写法）。
// 只用游程与 place.json 的 parent 推出，不读产物的 regions 节。
export function subtreeStats(grid) {
  const rowSet = new Set(grid.rows);
  const stats = new Map();
  const ensure = (id) => {
    if (!stats.has(id)) stats.set(id, { own: 0, cells: 0, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
    return stats.get(id);
  };
  for (const [y, xs, len, ri] of grid.runs) {
    const owner = grid.rows[ri];
    assert.ok(owner !== undefined, `游程行序号 ${ri} 应在 rows 内`);
    const chain = [owner, ...ancestorsOfRow(owner)].filter((a) => rowSet.has(a));
    chain.forEach((a, i) => {
      const s = ensure(a);
      if (i === 0) s.own += len;
      s.cells += len;
      s.x0 = Math.min(s.x0, xs); s.x1 = Math.max(s.x1, xs + len - 1);
      s.y0 = Math.min(s.y0, y); s.y1 = Math.max(s.y1, y);
    });
  }
  return stats;
}
// 包含树上「最近的、在 rows 内的祖先」（兄弟的定义：同一最近祖先下的行）。
export const nearestRowAncestor = (rowSet, id) => ancestorsOfRow(id).find((a) => rowSet.has(a)) ?? null;

// 按 y 建游程索引：每行游程按 xStart 升序；同一格被两条游程覆盖即报错（归属唯一性）。
export function runIndex(grid) {
  const byY = new Map();
  for (const run of grid.runs) {
    const [y, xs, len, ri] = run;
    if (!byY.has(y)) byY.set(y, []);
    byY.get(y).push([xs, len, ri]);
  }
  for (const list of byY.values()) {
    list.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < list.length; i++) {
      assert.ok(list[i - 1][0] + list[i - 1][1] <= list[i][0], `同一行 y 上游程重叠：${JSON.stringify([list[i - 1], list[i]])}`);
    }
  }
  return byY;
}
// 某格的归属行序号（无游程则 null）。
export function ownerAt(index, x, y) {
  const list = index.get(y);
  if (!list) return null;
  let lo = 0; let hi = list.length - 1; let hit = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid][0] <= x) { hit = mid; lo = mid + 1; } else hi = mid - 1;
  }
  if (hit < 0) return null;
  const [xs, len, ri] = list[hit];
  return x < xs + len ? ri : null;
}
// 固定种子的伪随机（mulberry32），抽样可重现。
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
