// S2-N1（代谢与生理需求）黑盒验收支撑。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-n1。
// 只提供：临时根、开局与推进的薄包装（经 index.mjs#init 返回的 world 的 act、menu、advance、save、state、logBook、views），
// 从 world/ 数据读期望值（代谢曲线、需要行、状态行、健康表）。不 mock 任何内核、规则或入口；不调内部函数。
// 数据夹具只在隔离仓库副本（tests/support/isolated-repo.mjs#withIsolatedRepo）里改，经 tests/accept/temp-root.mjs 的写入口落盘。
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { express } from '../../support/express.mjs';
import { init, loadSlot, replay_apply } from '../../../server-plugin/index.mjs';
import { testTempRoot, removeTempRoot, writeUnderTempRoot } from '../../accept/temp-root.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const TOL = 1e-6; // 定点精度 10⁻⁸ 的若干误差单位之和，远小于任何一拍的增量
export const loadJson = (/** @type {string} */ p) => JSON.parse(readFileSync(p, 'utf8'));
const DIM = (/** @type {string} */ name) => loadJson(join(ROOT, 'world/ontology/dimensions', name));
const TABLE = (/** @type {string} */ name) => loadJson(join(ROOT, 'world/rules/tables', name));

/** 规则表行的值（按 key 取；行缺失即断言失败，不当成 0）。 */
export const ruleValue = (/** @type {string} */ file, /** @type {string} */ key) => {
  const row = TABLE(file).rows.find((/** @type {{key: string}} */ r) => r.key === key);
  assert.ok(row, `${file} 应有规则行 ${key}`);
  return row.value;
};

// —— 单位与健康表（卷二十一 :177、:189、:193）——
const UNITS = DIM('_units.json').units;
const unitSi = (/** @type {string} */ id) => {
  const u = UNITS.find((/** @type {{id: string}} */ x) => x.id === id);
  assert.ok(u && typeof u.si === 'number', `_units.json 应有单位 ${id}`);
  return u.si;
};
export const MINUTES_PER_DAY = unitSi('day') / unitSi('minute');
export const tickMinutes = () => ruleValue('health.json', 'tickMinutes');
export const fatSatietyPerKg = () => ruleValue('health.json', 'fatSatietyPerKg');
export const deathCause = () => ruleValue('health.json', 'statusDeathCause');

// —— 需要行（卷二十一 :705–:708；词表族 body_need，按行 id 取）——
export const needRow = (/** @type {string} */ id) => {
  const fam = DIM('_vocab.json').families.body_need;
  assert.ok(fam && fam.entries, '词表应有族 body_need（卷二十一 §2.4）');
  const row = fam.entries[id];
  assert.ok(row, `body_need 应有行 ${id}`);
  return row;
};
// —— 状态行（status.json 的 rows，按 id 取）——
export const statusRow = (/** @type {string} */ id) => {
  const row = DIM('status.json').rows[id];
  assert.ok(row, `status.json 应有状态行 ${id}`);
  return row;
};
// 物种行（species.json 的 rows）。
export const speciesRow = (/** @type {string} */ id) => {
  const row = DIM('species.json').rows[id];
  assert.ok(row, `species.json 应有物种行 ${id}`);
  return row;
};

/** 分段线性插值（卷四 §4.7 的 lookup 口径：曲线点按横坐标排序，相邻两点之间线性）。curve 为仓库约定的裸 [x, y] 点列（kernel/dimensions.mjs lookupCurve 同形）。 */
export const lookupCurve = (/** @type {number[][]} */ curve, /** @type {number} */ x) => {
  const pts = [...curve].sort((a, b) => a[0] - b[0]);
  assert.ok(x >= pts[0][0] && x <= pts[pts.length - 1][0], `体重 ${x} 应落在曲线定义域内`);
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    if (x >= x0 && x <= x1) return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
  }
  throw new Error('unreachable');
};

/**
 * 按人物表该维度的声明精度（表头 precision，定点位数）向零截断（卷二 定点存法：实际值按声明精度存，不四舍五入）。
 * 只把期望值换算到存储精度，比较仍用严格相等。
 */
export const truncTo = (/** @type {number} */ x, /** @type {string} */ dimKey) => {
  const p = DIM('person.json').dimensions?.[dimKey]?.precision;
  assert.ok(Number.isInteger(p) && p >= 0, `person.json 的 ${dimKey} 应声明整数 precision`);
  const f = 10 ** p;
  return Math.trunc(x * f + Math.sign(x) * 1e-9) / f;
};

export const near =(/** @type {number} */ actual, /** @type {number} */ expected, /** @type {string} */ msg) => {
  assert.ok(Math.abs(actual - expected) <= TOL, `${msg}：应为 ${expected}，实为 ${actual}`);
};

// —— 临时根与开局 ——
const ROOTS = [];
export function cleanup() {
  for (const r of ROOTS.splice(0)) removeTempRoot(r);
}
/** @param {(router: any, opts: any) => Promise<any>} [initFn] */
export async function bootWith(initFn = init) {
  const saveRoot = testTempRoot('s2n1-save-');
  ROOTS.push(saveRoot);
  const world = await initFn(express.Router(), { saveRoot });
  return { world, saveRoot };
}

export const isOk = (/** @type {any} */ r) => r?.ok === true || r?.result === 'ok';
export const canon = (/** @type {unknown} */ v) => JSON.stringify(v, (_k, x) => {
  if (typeof x === 'bigint') return `${x}n`;
  if (x && typeof x === 'object' && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]));
  return x;
});
export const stateJson = (/** @type {any} */ s) => JSON.stringify(s, (_k, v) => (typeof v === 'bigint' ? `${v}n` : v));

/** 开局菜单里 act_choose_origin 的槽位候选（species、lodge 都从菜单读，不写死 id）。 */
export function originSlots(/** @type {any} */ world) {
  const a = world.menu(null).affordances.find((/** @type {any} */ x) => (x.act ?? x.id) === 'act_choose_origin');
  assert.ok(a, '开局菜单应含 act_choose_origin');
  assert.ok(Array.isArray(a.slots?.species) && a.slots.species.length > 0, 'act_choose_origin 应给出 species 候选');
  assert.ok(Array.isArray(a.slots?.lodge) && a.slots.lodge.length > 0, 'act_choose_origin 应给出 lodge 候选');
  return a.slots;
}

/** 开一局：选第一个物种、第一个来历、第一个落脚处。返回化身 id 与物种 id。 */
export async function startAt(initFn = init) {
  const { world, saveRoot } = await bootWith(initFn);
  const slots = originSlots(world);
  const species = slots.species[0];
  const before = Object.keys(world.state.created ?? {});
  const r = await world.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(isOk(r), true, `选来历应成功：${JSON.stringify(r)}`);
  const avatar = Object.keys(world.state.created ?? {})
    .find((id) => !before.includes(id) && world.state.created[id].kind === 'person');
  assert.ok(avatar, '选来历应新建化身');
  return { world, saveRoot, avatar, species };
}

// —— 时钟与推进 ——
export const clockOf = (/** @type {any} */ w) => w.state.clock.minute;
export async function advanceBy(/** @type {any} */ w, /** @type {number} */ minutes) {
  const r = await w.advance(minutes);
  assert.equal(isOk(r), true, `推进 ${minutes} 分钟应成功：${JSON.stringify(r)}`);
}
export async function advanceTo(/** @type {any} */ w, /** @type {number} */ minute) {
  const m = clockOf(w);
  assert.ok(minute >= m, `目标分钟 ${minute} 不应早于当前 ${m}`);
  if (minute > m) await advanceBy(w, minute - m);
}
/** 严格晚于 m 的第一个整拍边界（tickMinutes 从世界纪元起算，卷二十一 :429）。 */
export const boundaryAfter = (/** @type {number} */ m) => {
  const t = tickMinutes();
  return (Math.floor(m / t) + 1) * t;
};

// —— 状态实例与日志（只读，经 state 与 logBook）——
export const instancesOf = (/** @type {any} */ w, /** @type {string} */ subject) => Object.values(w.state.statuses?.[subject] ?? {});
export const instancesOfStatus = (/** @type {any} */ w, /** @type {string} */ subject, /** @type {string} */ statusId) =>
  instancesOf(w, subject).filter((/** @type {any} */ x) => x.status === statusId);
/** 恰好一个实例时返回其严重度，否则断言失败。 */
export const severityOf = (/** @type {any} */ w, /** @type {string} */ subject, /** @type {string} */ statusId) => {
  const xs = instancesOfStatus(w, subject, statusId);
  assert.equal(xs.length, 1, `主体应恰有一个 ${statusId} 实例（实有 ${xs.length}）`);
  return xs[0].severity;
};
export const logLen = (/** @type {any} */ w) => w.logBook.entries.length;
/** 从第 from 条起，含 verb 代号（与可选 needle）的日志条目。 */
export const eventsWith = (/** @type {any} */ w, /** @type {string} */ verb, /** @type {string | null} */ needle = null, /** @type {number} */ from = 0) =>
  w.logBook.entries.slice(from).filter((/** @type {unknown} */ e) => {
    const s = JSON.stringify(e);
    return s.includes(verb) && (needle === null || s.includes(needle));
  });
export const NEED_VERBS = ['verb_status_onset', 'verb_status_stage', 'verb_status_removed'];

// —— 代谢与身体读数（只经公开 view 取证）——
/**
 * 化身实际阶段行（卷四 L-1）：由数据与状态推出，不写死。年龄 = 时钟 − props.birthMinute（分钟）；
 * relMaturity = 年龄 ÷ (物种 maturityYears × 一年分钟)，relAge = 年龄 ÷ (props.lifespanYears × 一年分钟)；
 * 取 life.json 的 stages 中最后一行满足 relMaturity ≥ relMaturityMin 且 relAge ≥ relAgeMin 者。
 */
export const stageRowOf = (/** @type {any} */ w, /** @type {string} */ id) => {
  const p = w.state.created[id].props;
  const yd = ruleValue('astro.json', 'yearDays'); // 年长（天，{num, den}；_units.json 的 year 由它派生）
  const yearMin = (yd.num / yd.den) * MINUTES_PER_DAY;
  const age = clockOf(w) - p.birthMinute;
  const relMaturity = age / (speciesRow(p.species).maturityYears * yearMin);
  const relAge = age / (p.lifespanYears * yearMin);
  const hit = ruleValue('life.json', 'stages').filter((/** @type {any} */ r) => relMaturity >= r.relMaturityMin && relAge >= r.relAgeMin).at(-1);
  assert.ok(hit, `化身（relMaturity ${relMaturity}、relAge ${relAge}）应落在某个阶段行内`);
  return hit;
};

/** 个体的三率与脂肪质量（公开只读 view：world.views.metabolismOf → {food, water, sleep, fatKg}，每项为带 base 与 value 的 Fact）。 */
export const ratesOf = (/** @type {any} */ w, /** @type {string} */ id) => {
  const m = w.views.metabolismOf(id);
  assert.ok(m && m.food && m.water && m.sleep && m.fatKg, 'views.metabolismOf 应给出 food、water、sleep、fatKg 四项 Fact');
  return m;
};
/** 个体脂肪质量（同一公开 view 的 fatKg）。 */
export const fatKgOf = (/** @type {any} */ w, /** @type {string} */ id) => {
  const f = ratesOf(w, id).fatKg;
  assert.ok(typeof f.value === 'number', 'fatKg 的 value 应为数');
  return f.value;
};
/** 经真实 create 提案建一个人物个体（模板取 person 表首行，种族取物种表中带 comp_sapient 的首行，均从数据读，不写 id）。返回新实体 id。 */
export function createPerson(/** @type {any} */ w) {
  const dims = join(ROOT, 'world/ontology/dimensions');
  const docs = readdirSync(dims).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => loadJson(join(dims, f)));
  const personDoc = docs.find((d) => d.kind === 'person');
  const speciesDoc = docs.find((d) => d.kind === 'species');
  assert.ok(personDoc && speciesDoc, 'world 应有 person 与 species 实体表');
  const template = Object.keys(personDoc.rows).sort()[0];
  const species = Object.keys(speciesDoc.rows).find((k) => speciesDoc.rows[k].classes.includes('comp_sapient'));
  assert.ok(template && species, 'person 表应有模板行，species 表应有带 comp_sapient 的物种行');
  const before = new Set(Object.keys(w.state.created ?? {}));
  const r = w.submitProposal({ effects: [{ op: 'create', kind: personDoc.kind, template, facts: { species } }] });
  assert.equal(r.ok, true, `create 人物应成功：${JSON.stringify(r)}`);
  const added = Object.keys(w.state.created ?? {}).filter((id) => !before.has(id) && w.state.created[id].kind === 'person');
  assert.equal(added.length, 1, 'create 应恰好新增一个人物');
  return added[0];
}
export const massKgOf = (/** @type {any} */ w, /** @type {string} */ id) => w.views.bodyView(id).massKg.value;
export const dimsOf = (/** @type {any} */ w, /** @type {string} */ id) => w.views.bodyView(id).dims;

// —— 隔离副本里的数据夹具（只在副本里改；写入经 temp-root 的唯一写入口）——
/** @param {(copy: string) => Promise<T>} fn @template T */
export const withCopy = (fn) => withIsolatedRepo(fn);
/** 在副本里按 mutate 改一份 JSON 数据文件，落盘到临时根下的副本路径。 */
export function editCopyJson(/** @type {string} */ copy, /** @type {string} */ rel, /** @type {(j: any) => void} */ mutate) {
  const j = loadJson(join(copy, rel));
  mutate(j);
  const relFromTemp = ['repo', ...rel.split('/')].join('/');
  writeUnderTempRoot(dirname(copy), relFromTemp, JSON.stringify(j, null, 1));
}
/** 用副本自己的 server-plugin 装配一局（副本的 world 数据由它自己的 index.mjs 读入）。 */
export async function initOfCopy(/** @type {string} */ copy) {
  const mod = await import(pathToFileURL(join(copy, 'server-plugin/index.mjs')).href);
  return mod.init;
}

// —— 存读档 ——
export async function reloadFromSlot(/** @type {any} */ w, /** @type {string} */ saveRoot) {
  const saved = w.save(0);
  const loaded = loadSlot({ slot: 0 }, { saveRoot });
  const replayed = replay_apply(loaded);
  return { saved, replayed };
}

// —— 源码扫描（注释不计；字符串字面量逐个比对）——
export function walk(/** @type {string} */ dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (p.endsWith('.mjs')) out.push(p);
  }
  return out;
}
export const stripComments = (/** @type {string} */ src) => src
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
export const relPath = (/** @type {string} */ f) => relative(ROOT, f).split(sep).join('/');
