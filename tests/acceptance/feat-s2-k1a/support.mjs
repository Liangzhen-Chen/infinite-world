// S2-K1a 黑盒验收支撑。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-k1a。
// 只经 index.mjs 的 init、loadSlot、replay_apply，以及 init 返回的 world 的 menu、act、save（宿主 menu 路由的同一入口）。
// 不调内部函数（skillValue、skillsOf 等只经 world.menu(avatar).self.skills 取到）。
// 期望值只从 world/ 数据读：卷十四:70 读数唯一、:72 生锈是读数链修正项、:73 前置封顶、:478 读入口、:739 SK-4、:740 SK-5。
// 不抄卷文例子的数字，不抄仓库读数。口径见 09de055ac:docs/卡档案/feat-s2-k1a/出题.md。
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { express } from '../../support/express.mjs';
import { init, loadSlot, replay_apply } from '../../../server-plugin/index.mjs';
import { testTempRoot, removeTempRoot, writeUnderTempRoot } from '../../accept/temp-root.mjs';
import { freshZeroWorld } from '../../support/zero-metabolism.mjs';
import { dirname, relative, sep } from 'node:path';
import { loadJson, placesOf, vocabOf, ownerOfPlace, orgsOf, settlementOrgIds } from '../../support/governor-of-data.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
// 读数是定点小数（卷十四:739 按 10⁴ 读出），两侧都在 1e-3 内算相等。
export function originOffer(world) {
  return lodgeSlots(world).origin;
}
export const TOL = 1e-3;

// —— 数据读法 ——
const ruleRows = (file) => {
  const rows = loadJson(join(ROOT, 'world/rules/tables', file)).rows;
  return Array.isArray(rows) ? rows : Object.entries(rows).map(([key, value]) => ({ key, value }));
};
export function ruleValue(file, key) {
  const row = ruleRows(file).find((r) => r.key === key);
  assert.ok(row, `${file} 应有规则行 ${key}`);
  return row.value;
}
// 曲线形状：点表 [[x,y]…] / [{x,y}…] / {x:[…],y:[…]} / {points:[…]}；其余形状直接报错。
export function curveOf(v) {
  let pts;
  if (Array.isArray(v)) pts = v.map((p) => (Array.isArray(p) ? p : [p.x, p.y]));
  else if (v && Array.isArray(v.x) && Array.isArray(v.y)) pts = v.x.map((x, i) => [x, v.y[i]]);
  else if (v && Array.isArray(v.points)) pts = v.points.map((p) => (Array.isArray(p) ? p : [p.x, p.y]));
  else assert.fail(`曲线形状未识别：${JSON.stringify(v).slice(0, 120)}`);
  return pts.slice().sort((a, b) => a[0] - b[0]);
}
// 卷二 lookup(curve, x)：线性插值，x 出域取端点。
export function lookupCurve(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < pts.length; i += 1) {
    const [x1, y1] = pts[i];
    if (x <= x1) {
      const [x0, y0] = pts[i - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return last[1];
}

const UNITS = loadJson(join(ROOT, 'world/ontology/dimensions/_units.json')).units;
const unitSi = (id) => {
  const u = UNITS.find((x) => x.id === id);
  assert.ok(u && typeof u.si === 'number', `_units.json 应有单位 ${id}`);
  return u.si;
};
export const MINUTES_PER_DAY = unitSi('day') / unitSi('minute');
export const ACT_WAIT_MAX = ruleValue('act.json', 'advanceMaxMinutes').acls_rest;

// 技能行：{id: row}（数组形状则按 id 归并）。
export function skillRows(root = ROOT) {
  const doc = loadJson(join(root, 'world/ontology/dimensions/skill.json'));
  const rows = doc.rows ?? doc;
  return Array.isArray(rows) ? Object.fromEntries(rows.map((r) => [r.id, r])) : rows;
}
// 出身条目：_vocab.json 的 origin 族。
export const originEntries = () => vocabOf(ROOT).origin.entries;

// 白石镇（地点名）→ 地点代号；它所在文化（culture.anchor 指向它）的出身条目即「白石镇本地来历」。
export function townPlaceId() {
  const list = loadJson(join(ROOT, 'world/geo/locations.json'));
  const row = list.find((x) => x.name === '白石镇');
  assert.ok(row, '地理数据里应有名为白石镇的地点');
  return row.id;
}
// 本地来历（主会话裁定，口径见 出题.md）：出身条目带 startingSkills 的来历，恰为 3 条；
// 每条的文化锚点（culture.anchor）经统治归属（ownerOfPlace）沿 parent 链归白石镇衙署。不按文化名写死。
export function townOrgId() {
  const orgs = orgsOf(ROOT);
  const towns = settlementOrgIds(ROOT).filter((k) => orgs[k].orgKind === "orgkind_town");
  assert.equal(towns.length, 1, "数据里应恰有一个镇衙署组织");
  return towns[0];
}
// 来历在开局候选里的代号是背景人行（person.json 的 npc_bg_*），其 origin 字段指回出身条目，culture 字段给文化。
export function personRowOfOrigin(originId) {
  const doc = loadJson(join(ROOT, "world/ontology/dimensions/person.json"));
  const rows = doc.rows ?? doc;
  const list = Array.isArray(rows) ? rows.map((r) => [r.id, r]) : Object.entries(rows);
  const hits = list.filter(([, r]) => r.origin === originId);
  assert.equal(hits.length, 1, `${originId} 应恰有一个背景人行`);
  return { id: hits[0][0], culture: hits[0][1].culture };
}
export const offerIdOf = (originId) => personRowOfOrigin(originId).id;
export function cultureOfOrigin(originId) {
  const raw = loadJson(join(ROOT, "world/lore/cultures.json"));
  const list = Array.isArray(raw) ? raw : Object.values(raw.rows ?? raw);
  const id = personRowOfOrigin(originId).culture;
  const c = list.find((x) => x.id === id);
  assert.ok(c, `${originId} 的背景人行应指向文化 ${id}`);
  return c;
}
export function reachesOrg(orgId, targetOrg) {
  const orgs = orgsOf(ROOT);
  for (let x = orgId, i = 0; x && i < 100; i += 1, x = orgs[x]?.parent ?? null) if (x === targetOrg) return true;
  return false;
}
export function localOrigins() {
  const entries = originEntries();
  const ids = Object.keys(entries).filter((k) => {
    const s = entries[k].startingSkills;
    return s && typeof s === "object" && Object.keys(s).length > 0;
  });
  assert.equal(ids.length, 3, "带 startingSkills 的来历应恰有 3 条");
  const town = townOrgId();
  for (const id of ids) {
    const culture = cultureOfOrigin(id);
    const owner = ownerOfPlace(ROOT, culture.anchor);
    assert.ok(owner && reachesOrg(owner, town), `${id} 的文化锚点 ${culture.anchor} 掌管组织应沿 parent 链归白石镇衙署`);
  }
  return ids;
}
// 出身条目的开局技能初值：map<skillRef, score>（派卡 Q1 甲，_vocab.json origin 族 startingSkills）。
export function seedsOf(originId) {
  const seeds = originEntries()[originId].startingSkills;
  assert.ok(seeds && typeof seeds === 'object' && Object.keys(seeds).length > 0, `${originId} 应有非空 startingSkills`);
  return seeds;
}

// —— 地点与归属（同 S2-TP1 读法：归属＝统治组织，不看包含树）——
export function inTown(id) {
  const town = townPlaceId();
  const places = placesOf(ROOT);
  for (let x = id, i = 0; x && i < 100; i += 1, x = places[x]?.parent ?? null) if (x === town) return true;
  return false;
}
export const sameGovernor = (placeId, lodgeId) => {
  const owner = ownerOfPlace(ROOT, lodgeId);
  return owner !== null && owner === ownerOfPlace(ROOT, placeId);
};

// —— 本卷读数的纯算式（只用数据行，不调被测代码）——
// 基值起点（SK-5 ①–③）：存储值与同类折算取大。同类＝两技能的 classes 共有类，按 transfer 比例折算。
export function startBase(skillId, seeds, rows) {
  let v = seeds[skillId] ?? 0;
  for (const [c, f] of Object.entries(rows[skillId].transfer ?? {})) {
    for (const [sid, score] of Object.entries(seeds)) {
      if (sid === skillId) continue;
      if ((rows[sid].classes ?? []).includes(c)) v = Math.max(v, score * f);
    }
  }
  return v;
}
// 开局读数是否合法：等于基值；或前置不成立时钳到 capWithoutPrereq（SK-5 ④，卷十四:73、DG-2）。
export function atStart(v, base, row) {
  if (Math.abs(v - base) <= TOL) return true;
  const cap = row.capWithoutPrereq;
  return row.prereqs != null && cap != null && cap < base && Math.abs(v - cap) <= TOL;
}
// 生锈（SK-4，卷十四:739）：保留比例 = lookup(rustCurve, max(0, 当日 − lastDay − grace) × rustPerDay)；
// 衰退后 = peak × floor + (stored − peak × floor) × 保留比例；stored 不高于下限时取 stored。
export function expectedRust(stored, peak, row, idleDays) {
  const curve = curveOf(ruleValue('skill.json', 'rustCurve'));
  const keep = lookupCurve(curve, Math.max(0, idleDays - row.rustGraceDays) * row.rustPerDay);
  const floorV = peak * row.rustFloor;
  return stored <= floorV ? stored : floorV + (stored - floorV) * keep;
}

// 读数精度（卷十四:176，person.skills 表头 precision；读数向零截断）。
export function readoutPrecision() {
  const doc = loadJson(join(ROOT, "world/ontology/dimensions/person.json"));
  const dims = doc.dimensions ?? doc;
  const p = dims.skills?.precision;
  assert.ok(Number.isInteger(p), "person.skills 表头应登记整数精度");
  return p;
}
export function readoutOf(v) {
  const unit = 10 ** -readoutPrecision();
  return Math.trunc(v / unit) * unit;
}
export const readoutUnit = () => 10 ** -readoutPrecision();

// —— 开局与菜单 ——
export const isOk = (r) => r?.ok === true || r?.result === 'ok';
export const codeOf = (r) => String(r?.code ?? r?.error?.code ?? '');
export function hasCode(err, code) {
  return String(err?.code ?? '') === code || String(err?.message ?? err).includes(code);
}
export const canon = (v) => JSON.stringify(v, (_k, x) => {
  if (typeof x === 'bigint') return `${x}n`;
  if (x && typeof x === 'object' && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]));
  return x;
});

const ROOTS = [];
export function tempRoot(prefix) {
  const r = testTempRoot(prefix);
  ROOTS.push(r);
  return r;
}
export function cleanup() {
  for (const r of ROOTS.splice(0)) removeTempRoot(r);
}

export async function freshWorld() {
  const saveRoot = tempRoot('k1a-save-');
  const world = await init(express.Router(), { saveRoot });
  return { world, saveRoot };
}
function lodgeSlots(world) {
  const a = world.menu(null).affordances.find((x) => (x.act ?? x.id) === 'act_choose_origin');
  assert.ok(a, '开局菜单应含 act_choose_origin');
  return a.slots;
}
// 以来历 originId 开局：species 取候选 0；落脚处取白石镇内的一项；出生地取与落脚处同统治组织的一项。
// 零代谢副本里以来历 originId 开局（修改轮二，长推进题前提）。
export async function startAtZero(originId) {
  const { world, saveRoot } = await freshZeroWorld();
  const { avatar } = await startIn(world, originId);
  return { world, saveRoot, avatar };
}
export async function startAt(originId) {
  const { world, saveRoot } = await freshWorld();
  const { avatar } = await startIn(world, originId);
  return { world, saveRoot, avatar };
}
// 在给定的 world（可为副本开出的 world）里以来历 originId 开局，返回化身。
export async function startIn(world, originId) {
  const slots = lodgeSlots(world);
  const oi = slots.origin.indexOf(offerIdOf(originId));
  assert.ok(oi >= 0, `开局候选应含来历 ${originId} 的背景人行`);
  const li = slots.lodge.findIndex((id) => typeof id === 'string' && inTown(id));
  assert.ok(li >= 0, '落脚处候选里应有白石镇内的地点');
  const lodge = slots.lodge[li];
  const pi = slots.place.findIndex((p) => typeof p === 'string' && sameGovernor(p, lodge));
  assert.ok(pi >= 0, `出生地候选里应有与落脚处 ${lodge} 同统治组织的一项`);
  const before = new Set(Object.keys(world.state.created ?? {}));
  const r = await world.act({ act: 'act_choose_origin', slots: { species: 0, origin: oi, place: pi, lodge: li } });
  assert.equal(isOk(r), true, `以 ${originId} 开局应成功：${JSON.stringify(r)}`);
  const avatar = Object.keys(world.state.created ?? {})
    .find((id) => !before.has(id) && world.state.created[id].kind === 'person');
  assert.ok(avatar, '开局应新建化身');
  return { avatar };
}
export const nowOf = (world, avatar) => {
  const now = world.menu(avatar).now;
  assert.ok(now && typeof now === 'object', '化身的 view 回复应带 now');
  return now;
};
// 身上的技能列表（skillsOf 的结果经菜单 self.skills 给出；行形如 {skill, base, value}）。
export function selfSkillRows(world, avatar) {
  const self = world.menu(avatar).self;
  assert.ok(self && Array.isArray(self.skills), '身上（self）应列出 skills（卷十四:478 skillsOf）');
  return self.skills;
}
export function rowOf(rows, skillId) {
  const row = rows.find((r) => r.skill === skillId);
  assert.ok(row, `身上应列出技能 ${skillId}`);
  return row;
}
// 闲置推进：只用 act_wait（每次不超过 act.json 的单次上限）。
export async function waitMinutes(world, avatar, minutes) {
  const r = await world.act({ act: 'act_wait', actor: avatar, numbers: { minutes } });
  assert.equal(isOk(r), true, `act_wait ${minutes} 应成功：${JSON.stringify(r)}`);
}
export async function advanceDays(world, avatar, days) {
  let left = days * MINUTES_PER_DAY;
  while (left > 0) {
    const m = Math.min(left, ACT_WAIT_MAX);
    await waitMinutes(world, avatar, m);
    left -= m;
  }
}

// 存槽后读档复演（同 S2-TP1：world.save、loadSlot、replay_apply）。
export function replayOf(world, saveRoot) {
  const manifest = world.save(0);
  const back = replay_apply(loadSlot({ slot: 0 }, { saveRoot }));
  return { manifest, back };
}

// —— 隔离副本（坏数据用，只在 withIsolatedRepo 给的副本里改）——
// 副本位于临时根下（withIsolatedRepo 的 repo 子目录）：写入只经 writeUnderTempRoot，相对临时根的路径。
export function writeCopyJson(copyRoot, full, obj) {
  const top = dirname(copyRoot);
  writeUnderTempRoot(top, relative(top, full).split(sep).join('/'), JSON.stringify(obj, null, 1));
}
export function mutateSkillRows(copyRoot, mutate) {
  const p = join(copyRoot, 'world/ontology/dimensions/skill.json');
  const doc = loadJson(p);
  const holder = doc.rows ?? doc;
  const byId = Array.isArray(holder) ? Object.fromEntries(holder.map((r) => [r.id, r])) : holder;
  mutate(byId);
  writeCopyJson(copyRoot, p, doc);
}
export async function bootCopy(copyRoot) {
  const mod = await import(pathToFileURL(join(copyRoot, 'server-plugin', 'index.mjs')).href);
  const saveRoot = tempRoot('k1a-save-');
  return mod.init(express.Router(), { saveRoot });
}

// —— 副本夹具（主会话裁定：只在隔离副本里造前提，不进 world/）——
// 类 cls 下 a（默认成员）与 b 同属一类，b 对 cls 有 transfer 比例；p 的前置是 a ≥ gate，p 的 capWithoutPrereq = cap。
// 河湾来历（origin_river_heir）的 startingSkills 在副本里改为 FIXTURE.seeds；前置不成立（a 的初值 < gate）。
export const FIXTURE = Object.freeze({
  origin: "origin_river_heir", cls: "cls_k1a_probe", a: "skill_life_0_core", b: "skill_life_3_core", p: "skill_swordsman_combat_01",
  seeds: Object.freeze({ skill_life_0_core: 60, skill_life_3_core: 20, skill_swordsman_combat_01: 50 }),
  gate: 100, cap: 10, ratio: 0.8,
});
export function applySeedFixture(copy) {
  const sp = join(copy, "world/ontology/dimensions/skill.json");
  const sk = loadJson(sp);
  const rows = sk.rows ?? sk;
  const byId = Array.isArray(rows) ? Object.fromEntries(rows.map((r) => [r.id, r])) : rows;
  sk.classes = { ...(sk.classes ?? {}), [FIXTURE.cls]: { defaultMember: FIXTURE.a, broader: null } };
  byId[FIXTURE.a].classes = [FIXTURE.cls];
  byId[FIXTURE.b].classes = [FIXTURE.cls];
  byId[FIXTURE.b].transfer = { [FIXTURE.cls]: FIXTURE.ratio };
  byId[FIXTURE.p].prereqs = { groups: [[{ skills: { [FIXTURE.a]: FIXTURE.gate } }]], basis: "K1a 出题：副本夹具前置" };
  byId[FIXTURE.p].capWithoutPrereq = FIXTURE.cap;
  writeCopyJson(copy, sp, sk);
  const vp = join(copy, "world/ontology/dimensions/_vocab.json");
  const voc = loadJson(vp);
  voc.families.origin.entries[FIXTURE.origin].startingSkills = { ...FIXTURE.seeds };
  writeCopyJson(copy, vp, voc);
}

// —— 扫描（注释与字符串先去掉）——
export function codeOnly(src, keepStrings = false) {
  let s = src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
  if (!keepStrings) s = s.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");
  return s;
}
export function mjsFilesUnder(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...mjsFilesUnder(p));
    else if (e.name.endsWith('.mjs')) out.push(p);
  }
  return out;
}
export const readText = (p) => readFileSync(p, 'utf8');
export const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
