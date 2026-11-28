// S2-G4b1（高度场、区格地形与区域落格）黑盒验收支撑。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4b1。
// 只提供：临时根与隔离副本的薄包装、产品入口的包装（开局、move 提案、存读档、菜单读数），以及从 world/ 数据读期望值的读法。
// 不 mock 任何内核、规则或入口，不调内部函数；村名、层高、区格边长、地形条目全部从数据读，不写死。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { express } from '../../support/express.mjs';
import { ownerOfPlace } from '../../support/governor-of-data.mjs';
import { testTempRoot, removeTempRoot, writeUnderTempRoot } from '../../accept/temp-root.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const loadJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

// —— 数据（期望值来源）——
export const PLACE_REL = 'world/ontology/dimensions/place.json';
export const VOCAB_REL = 'world/ontology/dimensions/_vocab.json';
const PLACE_DOC = loadJson(join(ROOT, PLACE_REL));
export const PLACE_ROWS = PLACE_DOC.rows;
// 建筑的足迹锚点等生成节（卷五:496）：place.json 顶层 generated 下按建筑 id 挂 anchor。
export const GENERATED = PLACE_DOC.generated;
// 地形类条目（卷五:670 规则 9）：cellclass 词表的条目表，键即地形类代号。
export const CELLCLASS = loadJson(join(ROOT, VOCAB_REL)).families.cellclass.entries;
const GRID_ROWS = loadJson(join(ROOT, 'world/rules/tables/grid.json')).rows;
export const ruleValue = (key) => {
  const row = GRID_ROWS.find((r) => r.key === key);
  assert.ok(row, `grid.json 应有规则行 ${key}`);
  return row.value;
};

// 建筑：挂组件类 comp_facility 的地点行（卷五:462 规则 2）。区域（村）：建筑的父行，自身不是建筑且带 coord。
const BUILDING_CLASS = 'comp_facility';
export const isBuilding = (id) => PLACE_ROWS[id]?.classes?.includes(BUILDING_CLASS) === true;
export const BUILDING_IDS = Object.keys(PLACE_ROWS).filter(isBuilding).sort();
export const regionOfBuilding = (id) => {
  const p = PLACE_ROWS[id]?.parent;
  return p && !isBuilding(p) && PLACE_ROWS[p]?.coord !== undefined ? p : null;
};
// 含建筑的区域（村）全集，按 id 字典序。
export const VILLAGE_IDS = [...new Set(BUILDING_IDS.map(regionOfBuilding).filter((x) => x !== null))].sort();

// —— 临时根与隔离副本 ——
const g4b1Roots = [];
export const newRoot = (prefix) => {
  const r = testTempRoot(prefix);
  g4b1Roots.push(r);
  return r;
};
export function cleanup() {
  for (const r of g4b1Roots.splice(0)) removeTempRoot(r);
}

// 在隔离副本里跑烘焙工具（副本里的 tools/bake/build-grid.mjs）：args 为 [] 即一键重建。
export function runBuild(copyRoot, args = []) {
  const r = spawnSync(process.execPath, ['tools/bake/build-grid.mjs', ...args], {
    cwd: copyRoot, encoding: 'utf8', maxBuffer: 1 << 26,
  });
  if (r.error) throw r.error;
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

// 改副本里的数据文件（只写副本，写入只落在临时根）。rel 为仓库内相对路径，mutate 原地改解析后的对象。
export function editDoc(copyRoot, rel, mutate) {
  const doc = loadJson(join(copyRoot, rel));
  mutate(doc);
  writeUnderTempRoot(copyRoot, rel, JSON.stringify(doc, null, 1));
}

// —— 产品入口：装配与开局 ——
export const modOf = (repo) => import(pathToFileURL(join(repo, 'server-plugin', 'index.mjs')).href);
export async function bootAt(repo, saveRoot) {
  const mod = await modOf(repo);
  const root = saveRoot ?? newRoot('g4b1-save-');
  const world = await mod.init(express.Router(), { saveRoot: root });
  return { world, saveRoot: root };
}
export const isOkResult = (r) => r?.ok === true || r?.result === 'ok';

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

// 开一局：选第一个「落在某区域（村）里」的落脚处。返回化身、落脚处、其所在村。
export async function startInVillage(world) {
  const before = personIds(world);
  const offer = lodgeOffer(world);
  const idx = offer.findIndex((id) => regionOfBuilding(id) !== null);
  assert.ok(idx >= 0, '前提：落脚处候选里应有一栋建筑位于某区域（村）之下');
  const r = await chooseOrigin(world, idx);
  assert.equal(isOkResult(r), true, `选来历应成功：${JSON.stringify(r)}`);
  const [avatar] = personIds(world).filter((id) => !before.includes(id));
  assert.ok(avatar, '选来历应新建化身');
  return { avatar, lodge: offer[idx], village: regionOfBuilding(offer[idx]) };
}

// 提案：移动原语 move（卷九 primitives：required {to}，optional {subject}）。落到区域地点即由引擎按卷五规则 14 粗落格。
export const moveTo = (world, subject, to) => world.submitProposal({
  effects: [{ op: 'move', to, subject }],
});

// 化身的位置（created.<id>.props.pos，卷二 §5.5、卷十七 §2.3）与「我在哪」（menu 的 here）。
export const posOf = (world, id) => world.state.created[id].props.pos;
export const hereOf = (world, avatar) => world.menu(avatar).here ?? null;
// 菜单「此刻」（卷二十 §3.1、草案 §5）。
export const nowOf = (world, avatar) => world.menu(avatar).now;
export const ZONE_GAP = 'zone_unknown';

// —— 「此刻」读数的取法 ——
// 主会话定的键名：now.cellClass（cellclass 代号）与 now.elevationM（米）；读不到为 null 且原因进 gaps。
export function elevationOf(now) {
  return typeof now?.elevationM === 'number' ? now.elevationM : null;
}
export function terrainClassOf(now) {
  return typeof now?.cellClass === 'string' ? now.cellClass : null;
}

// 经 move 把化身落到村，再读落点位置、此刻海拔与此刻地形类；海拔与地形类读不到即断言失败（不给缺省值）。
export async function landAndRead(world, avatar, village) {
  const r = await moveTo(world, avatar, village);
  assert.ok(isOkResult(r), `move 到 ${village} 应成功：${JSON.stringify(r)}`);
  const now = nowOf(world, avatar);
  const elev = elevationOf(now);
  const cls = terrainClassOf(now);
  assert.equal(typeof elev, 'number', `「此刻」应带海拔（数值）：${JSON.stringify(now)}`);
  assert.equal(typeof cls, 'string', `「此刻」应带所在区格的地形类（字符串）：${JSON.stringify(now)}`);
  return { pos: posOf(world, avatar), elev, cls };
}

// 存读档复演用的键序规范化（递归按键名排序，bigint 记 n 后缀；比较两份状态时键序不计）。
export const canon = (v) => JSON.stringify(v, (_k, x) => {
  if (typeof x === 'bigint') return `${x}n`;
  if (x && typeof x === 'object' && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]));
  return x;
});
