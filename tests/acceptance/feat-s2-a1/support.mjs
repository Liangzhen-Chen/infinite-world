// S2-A1（NPC 物化与名册）黑盒验收支撑。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-a1。
// 只提供：临时根与数据副本（夹具）、产品入口的薄包装（开局、选落脚处、存读档）、从 world/ 数据推算期望值的读法、状态读法。
// 不 mock 任何内核、规则或入口；前提全部由真实开局动作 act_choose_origin 造；期望的 id、郡、人数都从 world/ 数据读出，不写死。
// 口径见 09de055ac:docs/卡档案/feat-s2-a1/出题.md。
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { express } from '../../support/express.mjs';
import { copyRepo } from '../../support/wire-host.mjs';
import { init, loadSlot, replay_apply } from '../../../server-plugin/index.mjs';
import { testTempRoot, removeTempRoot, writeUnderTempRoot } from '../../accept/temp-root.mjs';
import { loadJson, placesOf, orgsOf, vocabOf, ownerOfPlace } from '../../support/governor-of-data.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
// 卡文给定的名字（写在设计册里的代号，不是从数据推出的期望值）：物化阶段行、居民所在的站点阶段。
export const STAGE = 'gstage_residents';

// —— 规则表读法：{rows:[{key,value}]}（与 world/rules/tables 其他表同形）；也容忍 rows 为对象 ——
export function tableRowsOf(root, file) {
  const path = join(root, 'world/rules/tables', file);
  if (!existsSync(path)) return {};
  const doc = loadJson(path);
  const out = {};
  if (Array.isArray(doc.rows)) for (const r of doc.rows) out[r.key] = r.value;
  else if (doc.rows && typeof doc.rows === 'object') for (const [k, v] of Object.entries(doc.rows)) out[k] = v;
  return out;
}

// —— 数据：手写居民 = 转换后 person 表里的作者行（origin 为 null；来历模板行 origin 为字符串）——
export const PERSON = loadJson(join(ROOT, 'world/ontology/dimensions/person.json')).rows;
export const SPECIES = loadJson(join(ROOT, 'world/ontology/dimensions/species.json')).rows;
export const PLACES = placesOf(ROOT);
export const ORGS = orgsOf(ROOT);
export const RESIDENTS = Object.keys(PERSON).filter((id) => PERSON[id].origin === null).sort();

// 上溯到第一个 regionLevel 为 juris_county 的祖先（卷二十七 R27-1.1 :278 的数据口径，本测试只读 place.json 的 parent）。
// 目的只是给期望值分组，不是被测的分层实现。
export function countyOf(placeId) {
  let x = placeId;
  for (let i = 0; x && i < 100; i += 1) {
    if (PLACES[x]?.regionLevel === 'juris_county') return x;
    x = PLACES[x]?.parent ?? null;
  }
  return null;
}
export const homeOf = (id) => PERSON[id].homePlace;
export const countyOfResident = (id) => countyOf(homeOf(id));

// 居民最多的那个郡：作为开局选来历时的落脚郡（数据推出，不写死郡名）。
export const FOCUS_COUNTY = (() => {
  const count = new Map();
  for (const id of RESIDENTS) count.set(countyOfResident(id), (count.get(countyOfResident(id)) ?? 0) + 1);
  const ranked = [...count.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  if (ranked.length === 0) throw new Error('person 表里没有手写居民行（origin 为 null）：转换器 tools/convert-people.mjs 未落地');
  return ranked[0][0];
})();
export const FOCUS = RESIDENTS.filter((id) => countyOfResident(id) === FOCUS_COUNTY);
export const OTHER = RESIDENTS.filter((id) => countyOfResident(id) !== FOCUS_COUNTY);

// 家户：居民的 household 字段指向的组织（数据推出）。
export const HOUSEHOLDS = [...new Set(RESIDENTS.map((id) => PERSON[id].household).filter((x) => typeof x === 'string'))].sort();
export const membersOf = (org) => RESIDENTS.filter((id) => PERSON[id].household === org);
// 户主按卷十八 R18-2.9 :712 全序：权重（开局无）→ 亲等（开局无）→ birthMinute 早者在前 → id 字典序。
export const headOf = (org) => membersOf(org).sort((a, b) => (PERSON[a].birthMinute - PERSON[b].birthMinute) || (a < b ? -1 : a > b ? 1 : 0))[0];

// 规则表句柄（种类代号从规则表读，不在测试里写死）。
export const WORLDGEN = tableRowsOf(ROOT, 'worldgen.json');
export const HEAD_KIND = WORLDGEN.householdHeadKind;
export const MEMBER_KIND = WORLDGEN.householdMemberKind;
export const RESIDES_KIND = WORLDGEN.residesKind;
export const GOVERNS_KIND = tableRowsOf(ROOT, 'polity.json').rolesKinds?.governs;
export const SIM = tableRowsOf(ROOT, 'sim-tiers.json');
// 建筑足迹：地点行的 classes 含规则表 roleFacility 所指的组件类（卷五 §4.1 规则 2；卷十 R10-7.2）。
export const ROLE_FACILITY = WORLDGEN.roleFacility;
export const hasFootprint = (placeId) => Array.isArray(PLACES[placeId]?.classes) && PLACES[placeId].classes.includes(ROLE_FACILITY);

// —— 状态读法（世界状态顶层键：holdings.<持有者>.<边 id>；created.<实体>.props.<维度>；genDone.<地点>）——
export const posOf = (world, id) => world.state.created?.[id]?.props?.pos;
export const propsOf = (world, id) => world.state.created?.[id]?.props;
export function edgesOf(state, kind) {
  const out = [];
  for (const [holder, book] of Object.entries(state.holdings ?? {})) {
    for (const e of Object.values(book ?? {})) if (e.kind === kind) out.push({ ...e, holder });
  }
  return out;
}
export const edgesFrom = (state, holder, kind) => Object.values(state.holdings?.[holder] ?? {}).filter((e) => e.kind === kind);
// 已物化的阶段集合：genDone[地点] 可能是数组、集合或 {阶段: true}，三种都认（口径见出题.md）。
export function genDoneOf(state, place) {
  const g = state.genDone?.[place];
  if (g === undefined || g === null) return [];
  if (Array.isArray(g)) return g.map(String);
  if (g instanceof Set) return [...g].map(String);
  if (typeof g === 'object') return Object.keys(g).filter((k) => g[k]);
  throw new Error(`genDone[${place}] 形状不认：${typeof g}`);
}
export const materialized = (world, place) => genDoneOf(world.state, place);
// 居民所在站点 = 统治归属组织的 seat（ownerOfPlace 按数据算）。
export const siteOf = (id) => {
  const org = ownerOfPlace(ROOT, homeOf(id));
  return org ? ORGS[org].seat : null;
};
// 站点（无统治组织时的数据口径，与 materialize.mjs#siteOf 同）：住处无统治组织，站点取所在模拟单元之下的那一层地点，即沿 parent 上溯，停在 parent 为单元（unitAdminLevel）的地点。
export function siteOfHome(id) {
  const own = siteOf(id);
  if (own) return own;
  let x = homeOf(id);
  for (let i = 0; x && i < 100; i += 1) {
    const par = PLACES[x]?.parent ?? null;
    if (par && PLACES[par]?.regionLevel === SIM.unitAdminLevel) return x;
    x = par;
  }
  return null;
}
// 状态上的统治：从地点起沿 parent 往上，第一个是统治边标的的地点，取其持有者（governorOf 的读法）。
export function governorOfState(state, place) {
  const govs = edgesOf(state, GOVERNS_KIND);
  let x = place;
  for (let i = 0; x && i < 100; i += 1) {
    const hit = govs.find((e) => e.subject === x);
    if (hit) return hit.holder;
    x = PLACES[x]?.parent ?? null;
  }
  return null;
}
export const canon = (v) => JSON.stringify(v, (_k, x) => {
  if (typeof x === 'bigint') return `${x}n`;
  if (x && typeof x === 'object' && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]));
  return x;
});
export { loadSlot, replay_apply, ownerOfPlace };
export const isOk = (r) => r?.ok === true || r?.result === 'ok';

// —— 临时根与夹具 ——
const ROOTS = [];
export const newRoot = (prefix) => { const r = testTempRoot(prefix); ROOTS.push(r); return r; };
export function cleanup() {
  for (const r of ROOTS.splice(0)) removeTempRoot(r);
}
export async function freshWorld() {
  const saveRoot = newRoot('s2a1-save-');
  const world = await init(express.Router(), { saveRoot });
  return { world, saveRoot };
}
// 数据副本：copyRepo 把 server-plugin 与 world 复制到临时根；改数据只写副本里的文件（不改真仓库）。
export function copyFixture() {
  const c = copyRepo();
  ROOTS.push(c.root);
  return c;
}
export function editJson(fx, rel, mutate) {
  const p = join(fx.repo, rel);
  const doc = loadJson(p);
  mutate(doc);
  writeUnderTempRoot(fx.root, relative(fx.root, p).split(sep).join('/'), JSON.stringify(doc, null, 1));
}
// 以副本为仓库开局（副本里的 server-plugin 与改后的 world）。
export async function bootFixture(fx) {
  const mod = await import(pathToFileURL(join(fx.repo, 'server-plugin', 'index.mjs')).href);
  const saveRoot = newRoot('s2a1-fx-save-');
  return { world: await mod.init(express.Router(), { saveRoot }), saveRoot, mod };
}

// —— 开局与落脚处（菜单候选，下标稳定；与 S2-TP1 同口径）——
export function chooseOffer(world, slot) {
  const a = world.menu(null).affordances.find((x) => (x.act ?? x.id) === 'act_choose_origin');
  assert.ok(a, '开局菜单应含 act_choose_origin');
  assert.ok(Array.isArray(a.slots?.[slot]), `act_choose_origin 应给出 ${slot} 候选`);
  return a.slots[slot];
}
// 落脚处候选里取在 FOCUS 郡内的第一个（数据推出的郡，不写死郡名）。
export function focusLodgeIndex(world) {
  const lodges = chooseOffer(world, 'lodge');
  const i = lodges.findIndex((p) => typeof p === 'string' && countyOf(p) === FOCUS_COUNTY);
  assert.ok(i >= 0, `落脚处候选里应有 FOCUS 郡（${FOCUS_COUNTY}）内的地点`);
  return i;
}
// 出生地：与落脚处同一统治组织（卷八 TP1 口径，按数据 ownerOfPlace 配对）。
export function placeIndexFor(world, lodgeId) {
  const places = chooseOffer(world, 'place');
  const owner = ownerOfPlace(ROOT, lodgeId);
  const i = places.findIndex((p) => typeof p === 'string' && owner !== null && ownerOfPlace(ROOT, p) === owner);
  assert.ok(i >= 0, `出生地候选里应有与落脚处 ${lodgeId} 同归属的一项`);
  return i;
}
// 选来历（真实动作）：种族 0、来历 0、出生地与落脚处按上面配对。返回 act 结果与落脚处 id。
export async function chooseFocusOrigin(world) {
  const li = focusLodgeIndex(world);
  const lodge = chooseOffer(world, 'lodge')[li];
  const pi = placeIndexFor(world, lodge);
  const r = await world.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: pi, lodge: li } });
  return { r, lodge };
}
export const avatarIds = (world) => Object.keys(world.state.created ?? {}).filter((id) => world.state.created[id].kind === 'person');
