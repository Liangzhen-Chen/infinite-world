// S2-R1a（负重、步速与日照读数）黑盒验收支撑。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-r1a。
// 只提供：临时根、开局与推进的薄包装（经 init 返回的 world 的 menu、act、advance、save，以及 loadSlot、replay_apply）、
// 隔离副本里改数据后装配一局（withIsolatedRepo，副本只在临时根里改）、从 world/ 数据读期望值、按卷文公式手算期望。
// 不 mock 任何内核、规则或入口；前提全部由真实动作或数据夹具造；不直接调 rules/ 下的内部函数。
//
// 接口键名假设（接口稿 F:/dnd-tmp/draft-s2-r1.md 只写了「此刻带出负重比与日照」，未定键名；本卡按下列键名读，写码方须照用）：
//   now.daylightMinutes（卷二十:340 env.daylightMinutes 原样，整数分钟）；
//   now.loadRatio（负重比 ratio = carriedKg ÷ loadCapacityKg，卷四:736）；
//   now.speedFactor（速度系数 speedFactor = lookup(carry.speedCurve, ratio)，卷四:736）。
// 键名与实现不一致时，报主会话裁定，不在测试里放宽。
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { express } from '../../support/express.mjs';
import { init } from '../../../server-plugin/index.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';
import { copyRepo } from '../../support/wire-host.mjs';
import { testTempRoot, removeTempRoot, writeUnderTempRoot } from '../../accept/temp-root.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const WORLD = join(ROOT, 'world');
export const loadJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const dimension = (name) => loadJson(join(WORLD, 'ontology/dimensions', name));

// —— 数据读法（期望值来源；副本根与原始根都能读）——
export const tableValue = (root, file, key) => {
  const row = loadJson(join(root, 'world/rules/tables', file)).rows.find((r) => r.key === key);
  assert.ok(row, `${file} 应有规则行 ${key}`);
  return row.value;
};
const UNITS = dimension('_units.json').units;
const unitSi = (id) => {
  const u = UNITS.find((x) => x.id === id);
  assert.ok(u && typeof u.si === 'number', `_units.json 应有单位 ${id}`);
  return u.si;
};
export const MIN_PER_DAY = unitSi('day') / unitSi('minute'); // 1440
const yearDays = tableValue(ROOT, 'astro.json', 'yearDays'); // {num, den}，天
export const YEAR_MINUTES = (yearDays.num / yearDays.den) * MIN_PER_DAY;
export const PHASE_EPOCH = tableValue(ROOT, 'astro.json', 'phaseEpochMinute');
// 太阳相位（卷二十:689）：frac((分钟 − 相位零点) ÷ 年长分钟)，北半球；夏至 1/4、冬至 3/4。
export const phaseOf = (minute) => ((((minute - PHASE_EPOCH) / YEAR_MINUTES) % 1) + 1) % 1;
export const SOLSTICE_PHASE = { summer: 1 / 4, winter: 3 / 4 };

// 卷二十:692 第 4 条：赤纬 δ = axialTiltDeg × sin(2π × 相位)（卷二十:689）；cos H = −tanφ·tanδ；
// 日照分钟 = 1440 × H ÷ π（H = arccos）；cos H ≥ 1 为极夜 0，≤ −1 为极昼 1440；纬度先按 ±polarLatitudeCapDeg 夹住。
// 校验：北纬 35 度冬至约 579 分钟（卷二十:707 原值），本公式算得 578.9。
export function daylightExpected(latDeg, minute, tiltDeg, capDeg) {
  const latClamped = Math.max(-capDeg, Math.min(capDeg, latDeg));
  const phi = (latClamped * Math.PI) / 180;
  const decl = ((tiltDeg * Math.PI) / 180) * Math.sin(2 * Math.PI * phaseOf(minute));
  const c = -Math.tan(phi) * Math.tan(decl);
  if (c >= 1) return 0;
  if (c <= -1) return MIN_PER_DAY;
  return (MIN_PER_DAY * Math.acos(c)) / Math.PI;
}
// 定点三角的宽容区间（卷二十:692 指明三角用卷二十七 §4.5 的定点实现）：取 ±2 分钟，与整数取整一并覆盖。
export const DAYLIGHT_TOL_MIN = 2;

// 某相位的一个日起始分钟（不早于 afterMinute）。日界按一日 = MIN_PER_DAY 对齐（相位零点为 0，见 astro.json）。
export function dayStartOfPhase(p, afterMinute) {
  const k = Math.floor((afterMinute - PHASE_EPOCH) / YEAR_MINUTES);
  let m = PHASE_EPOCH + (k + p) * YEAR_MINUTES;
  while (m < afterMinute) m += YEAR_MINUTES; // 按整年前推，保持相位
  let d = Math.floor(m / MIN_PER_DAY) * MIN_PER_DAY;
  if (d < afterMinute) d += MIN_PER_DAY;
  return d;
}

// 数据里的业务定值（纬度、极区上限、黄赤交角）读原始根；副本改数据后另读副本根。
export const tiltDeg = () => tableValue(ROOT, 'astro.json', 'axialTiltDeg');
export const capDeg = () => tableValue(ROOT, 'astro.json', 'polarLatitudeCapDeg');

// —— 临时根与装配 ——
const ROOTS = [];
export function cleanup() {
  for (const r of ROOTS.splice(0)) removeTempRoot(r);
}
const newSaveRoot = (prefix) => {
  const r = testTempRoot(prefix);
  ROOTS.push(r);
  return r;
};
// —— 零代谢副本（卷四:792 T-6，裁定：长推进题只读副本）——
// 只在副本里把化身物种的 metabolismMult 置 0（正式数据一行不改）：代谢为 0 的物种三率恒为 0、需要实例不建，化身不因渴、饿致死。
// 化身物种从副本未改时的开局菜单读出（数据决定次序，不写死 id）。
const zeroedRepos = new Set();
async function zeroify(repo, root) {
  if (zeroedRepos.has(repo)) return;
  const probe = newSaveRoot('r1a-save-');
  const plain = await (await import(pathToFileURL(join(repo, 'server-plugin', 'index.mjs')).href))
    .init(express.Router(), { saveRoot: probe });
  const a = plain.menu(null).affordances.find((x) => (x.act ?? x.id) === 'act_choose_origin');
  assert.ok(a && Array.isArray(a.slots?.species) && a.slots.species.length > 0, '副本开局菜单应给出 species 候选');
  const species = a.slots.species[0];
  const rel = relative(root, join(repo, 'world/ontology/dimensions/species.json')).split(sep).join('/');
  const doc = JSON.parse(readFileSync(join(root, rel), 'utf8'));
  assert.ok(doc.rows[species], `副本的 species.json 应有化身物种行 ${species}`);
  doc.rows[species].metabolismMult = 0;
  writeUnderTempRoot(root, rel, JSON.stringify(doc, null, 1));
  zeroedRepos.add(repo);
}
let ZCOPY = null;
async function zeroCopy() {
  if (!ZCOPY) {
    const c = copyRepo();
    ROOTS.push(c.root);
    await zeroify(c.repo, c.root);
    ZCOPY = c;
  }
  return ZCOPY;
}
// 零代谢副本的装配模块的 loadSlot、replay_apply（存档由副本装配，读档须经同一副本，否则规则指纹不符）。
export async function zeroLoader() {
  const z = await zeroCopy();
  const m = await import(pathToFileURL(join(z.repo, 'server-plugin', 'index.mjs')).href);
  return { loadSlot: m.loadSlot, replay_apply: m.replay_apply };
}
export async function freshWorld() {
  const z = await zeroCopy();
  const mod = await import(pathToFileURL(join(z.repo, 'server-plugin', 'index.mjs')).href);
  const saveRoot = newSaveRoot('r1a-save-');
  const world = await mod.init(express.Router(), { saveRoot });
  return { world, saveRoot };
}
// 用隔离副本里的 server-plugin 装配一局（副本的数据即副本里被改过的数据；先在副本里置零代谢）。
export async function bootIn(copy) {
  await zeroify(copy, dirname(copy));
  const mod = await import(pathToFileURL(join(copy, 'server-plugin', 'index.mjs')).href);
  const saveRoot = newSaveRoot('r1a-save-');
  return { world: await mod.init(express.Router(), { saveRoot }), saveRoot, mod };
}
// 改副本里的一个 JSON 数据文件（rel 相对仓库根，斜杠分隔；写入只落在临时副本）。
// 写入经临时根登记写入口 writeUnderTempRoot（S12-2 registry_write：测试不直接 fs 写）；副本在临时根的 repo 子目录里。
export function editJson(copy, rel, mutate) {
  const p = join(copy, rel);
  const doc = loadJson(p);
  mutate(doc);
  writeUnderTempRoot(dirname(copy), `repo/${rel}`, JSON.stringify(doc, null, 1));
}

// —— 开局与读数 ——
export const isOk = (r) => r?.ok === true || r?.result === 'ok';
export function lodgeOffer(world) {
  const a = world.menu(null).affordances.find((x) => (x.act ?? x.id) === 'act_choose_origin');
  assert.ok(a, '开局菜单应含 act_choose_origin');
  assert.ok(Array.isArray(a.slots?.lodge), 'act_choose_origin 应给出 lodge 候选');
  return a.slots.lodge;
}
const newPersons = (world, before) => Object.keys(world.state.created ?? {})
  .filter((id) => !before.includes(id) && world.state.created[id].kind === 'person');
// 经真实菜单动作开局（species、origin、place、lodge 均取下标；与 S2-T1 同口径）。
export async function startIn(world, lodgeIndex = 0) {
  const before = Object.keys(world.state.created ?? {});
  const r = await world.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: lodgeIndex } });
  assert.equal(isOk(r), true, `选来历（落脚处下标 ${lodgeIndex}）应成功：${JSON.stringify(r)}`);
  const [avatar] = newPersons(world, before);
  assert.ok(avatar, '选来历应新建化身');
  return { world, avatar };
}
// 菜单 view 的「此刻」（卷二十 Now 形状；本卡带出日照与负重比）。缺 now 即报错，不把缺失当相等。
export function nowOf(world, avatar) {
  const now = world.menu(avatar).now;
  assert.ok(now && typeof now === 'object', '化身的 view 回复应带 now');
  return now;
}
export const readNow = (world, avatar) => {
  const now = nowOf(world, avatar);
  return { daylightMinutes: now.daylightMinutes, loadRatio: now.loadRatio, speedFactor: now.speedFactor };
};

// 推进到某分钟（只往后推；推进用 world.advance，不受 act_wait 上限约束）。
export async function advanceTo(world, minute) {
  const n = minute - world.state.clock.minute;
  assert.ok(n >= 0, `推进目标 ${minute} 不得早于当前时钟 ${world.state.clock.minute}`);
  if (n === 0) return;
  const r = await world.advance(n);
  assert.equal(isOk(r), true, `推进 ${n} 分钟应成功：${JSON.stringify(r)}`);
}

// 化身所在地点的天气单元：从落脚处沿祖先链（含自身）找第一个挂 comp_weather_cell 的地点（原始数据口径）。
const PLACE_ROWS = dimension('place.json').rows;
const WEATHER_CELL_CLASS = 'comp_weather_cell';
export function cellOfPlace(id) {
  let cur = id;
  while (cur) {
    const row = PLACE_ROWS[cur];
    if (!row) return null;
    if (row.classes?.includes(WEATHER_CELL_CLASS)) return cur;
    cur = row.parent;
  }
  return null;
}

// —— 数据夹具：携带量增加用的散货（有资源行、非实例物品、质量为正；全部从 world/ 推出）——
const VOCAB = dimension('_vocab.json').families;
const ITEM_ROWS = dimension('item.json').rows;
export function bulkItemForFixture() {
  const hit = Object.entries(VOCAB.resource.entries).find(([, e]) => {
    const row = ITEM_ROWS[e.item];
    return row && (row.classes ?? []).length === 0 && typeof row.massKg === 'number' && row.massKg > 0;
  });
  assert.ok(hit, '应有一件无组件类、质量为正、带资源行的散货（夹具用）');
  return hit[1].item;
}

// 散货：无组件类、质量为正（非实例物品，加数量不需要容器）。
export const isBulkItem = (item) => {
  const row = ITEM_ROWS[item];
  return !!row && (row.classes ?? []).length === 0 && typeof row.massKg === 'number' && row.massKg > 0;
};

// —— 结构与源码扫描 ——
export function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith('.mjs')) out.push(p);
  }
  return out;
}
export const stripComments = (src) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
export const literalsOf = (code) => [...code.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) => m[2]);
export const relPath = (f) => relative(ROOT, f).split(sep).join('/');
export const loadText = (rel) => readFileSync(join(ROOT, rel), 'utf8');
export const SPECIES_IDS = Object.keys(dimension('species.json').rows);

// 旧提交（本卡基线 origin/master）与改后固定提交。改后提交由写码合入后回填到环境变量 S2R1A_AFTER_COMMIT（不读工作区）。
export const BASE_COMMIT = 'c4ce35c4c2d675da7f67e0f03ac34ce802b19062';
export const gitShow = (rev, rel) => execFileSync('git', ['show', `${rev}:${rel}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
