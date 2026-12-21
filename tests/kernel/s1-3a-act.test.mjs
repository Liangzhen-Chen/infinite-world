// S1-3a 单测：动作目录与执行（写码方自补，不作验收依据；S1-3 接口草案 §2、§6 中 S1-3a 一组的行为）。
// 期望值从世界数据读出或在测试里先造前提（卷九 §2.2、R9-1.1、R9-1.2；卷二 §3.9；设计册 docs/世界设计/14-历史传说与玩家来历.md §4.7），不抄仓库基线计数。
// 世界数据经测试副本改动，不改 world/；存档根目录用 tests/accept/temp-root.mjs#testTempRoot。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testTempRoot } from '../accept/temp-root.mjs';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { handlesOp } from '../../server-plugin/kernel/transaction.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { mergeOwners, shardDirOf } from '../../server-plugin/rules/load/registry-shards.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { fileURLToPath } from 'node:url';
import { ownerOfPlace } from '../support/governor-of-data.mjs';
// 区域足迹烘焙产物（S2-G4a：mountKernel 的 caps.bakes 必填，同 index.mjs#capsOf 读 world/bake/grid-w0.json）。
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('../../world/bake/grid-w0.json', import.meta.url), 'utf8')) });

const W = new URL('../../world/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, W), 'utf8'));
const code = (c) => (e) => e.code === c;

// 合并后的 state-owners：主文件并 state-owners.d 分片，经生产合并入口 registry-shards.mjs#mergeOwners（同 index.mjs#readOwners；S2-H 起选来历的席位边经分片登记的原语写者）。返回可改的副本。
const OWNERS_MAIN = 'world/ontology/state-owners.json';
function owners() {
  const dir = new URL(`../../${shardDirOf(OWNERS_MAIN)}/`, import.meta.url);
  const names = existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.json')).sort() : [];
  const shards = names.map((n) => ({ file: `${shardDirOf(OWNERS_MAIN)}/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return JSON.parse(JSON.stringify(mergeOwners({ file: OWNERS_MAIN, doc: json('ontology/state-owners.json') }, shards).doc));
}

/** 世界数据原文（与 index.mjs#readWorld 同形）。 */
function rawWorld() {
  const dims = new URL('ontology/dimensions/', W);
  const acts = new URL('actions/', W);
  const registryRows = json('rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dims).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dims), 'utf8'))),
    namedStructsDoc: json('ontology/named-structs.json'),
    owners: owners(),
    registryRows,
    tableDocs: Object.fromEntries(registryRows.map((r) => [r.code, json(`rules/${r.file}`)])),
    digestExclude: json('rules/tables/digest-exclude.json').paths,
    primitivesDoc: json('ontology/primitives.json'),
    vocabDoc: json('ontology/dimensions/_vocab.json'),
    // 单位表与采样表（S1-3c：选来历建化身时按物种分布补齐维度、开局年龄折 birthMinute，与 index.mjs#readWorld 同形）。
    unitsDoc: json('ontology/dimensions/_units.json'),
    distributionsDoc: json('ontology/dimensions/_distributions.json'),
    effectsDoc: json('ontology/dimensions/_effects.json'),
    actionDocs: readdirSync(acts).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, acts), 'utf8'))),
  };
}
const caps = (dir) => ({ digestCap: createDigestCap(), saveRoot: pathToFileURL(join(dir, '/')), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([]), bakes: BAKES });
const mount = (raw, tag) => mountKernel(raw, caps(testTempRoot(tag)));
const clone = (v) => JSON.parse(JSON.stringify(v));

/** 动作行：按「无行动者也可用」与「需要化身」两类从数据里认（不写动作代号）。 */
function rowsOf(raw) {
  const rows = Object.assign({}, ...raw.actionDocs);
  const ids = Object.keys(rows);
  const spawn = ids.find((id) => Object.values(rows[id].slots).some((s) => s.kind === 'code'));
  const pass = ids.find((id) => Object.values(rows[id].slots).some((s) => s.kind === 'number'));
  return { rows, spawn, pass };
}
/** 开放的出身代号（按设计册 §4.7：gate 为空，或所指开关为真）与带这些出身的模板行（S1-3d 起种族与出身解耦，来历候选不看 species）。 */
function openTemplates(raw) {
  const po = raw.tableDocs.playerOrigins.rows;
  const sw = Object.fromEntries(po.map((r) => [r.key, r.value]));
  const origins = raw.vocabDoc.families.origin.entries;
  const person = raw.dimensionDocs.find((d) => d.kind === 'person').rows;
  return Object.keys(person).filter((id) => {
    const o = origins[person[id].origin];
    return o && (o.gate === null || sw[o.gate] === true);
  }).sort();
}
/** 可扮演种族（卷四 G-2 :1085）：物种行 classes 含 rules.chargen.playableClass 所指组件类。 */
function playableSpecies(raw) {
  const cls = raw.tableDocs.chargen.rows.find((r) => r.key === 'playableClass').value;
  const species = raw.dimensionDocs.find((d) => d.kind === 'species').rows;
  return Object.keys(species).filter((id) => Array.isArray(species[id].classes) && species[id].classes.includes(cls)).sort();
}
/** 槽位按所指数据表找（不写槽名）。 */
const slotOn = (rows, act, table) => Object.keys(rows[act].slots).find((k) => rows[act].slots[k].tableRow === table);
/** 开放地点：place 行 genOpen 为真。 */
const openPlaces = (raw) => Object.entries(raw.dimensionDocs.find((d) => d.kind === 'place').rows).filter(([, r]) => r.genOpen === true).map(([id]) => id).sort();
/** 地点行的祖先（沿 parent 由近到远）。 */
function placeAncestors(raw, id) {
  const rows = raw.dimensionDocs.find((d) => d.kind === 'place').rows;
  const out = [];
  for (let p = rows[id].parent; p; p = rows[p].parent) out.push(p);
  return out;
}
/** 开局落脚处（S2-P 主会话 Q1 甲）：挂 rules.gen.roleFacility 所指组件类、某祖先开放，且 accessClass（实体行或 generated 节，卷二 :169）所指 access 条目 needsGrant 不为真；形制（form 维度所指词表条目）roofed 为真（亮圳 2026-11-30 12:06、14:33 批）。 */
function lodgePlaces(raw) {
  const doc = raw.dimensionDocs.find((d) => d.kind === 'place');
  const role = raw.tableDocs.gen.rows.find((r) => r.key === 'roleFacility').value;
  const access = raw.vocabDoc.families[doc.dimensions.accessClass.vocab].entries;
  const forms = raw.vocabDoc.families[doc.dimensions.form.vocab].entries;
  const open = openPlaces(raw);
  return Object.keys(doc.rows).filter((id) => {
    const row = { ...doc.rows[id], ...((doc.generated || {})[id] || {}) };
    return (row.classes || []).includes(role) && placeAncestors(raw, id).some((p) => open.includes(p)) && forms[row.form].roofed === true
      && !(row.accessClass !== undefined && access[row.accessClass].needsGrant === true);
  }).sort();
}
/** 筛选 whenRX → 期望候选（各按卷文判据从数据推出）；S2-P 起同一张表可有两个槽（place、lodge），期望按槽的筛选取，不按表名取。 */
const candidatesByRX = (raw) => ({ genOpen: openPlaces(raw), 'species.playable': playableSpecies(raw), 'origin.open': openTemplates(raw), 'place.lodgeable && place.sameGovernor.place': lodgePlaces(raw) });
// S2-TP1（主会话授权）：tf_lodge_place 的 whenRX 加了依赖 place 槽的 place.sameGovernor.place；菜单投影时 place 槽未选，依赖槽的读数不筛，期望仍是全部可落脚处。
/** 取用点：place 行（含 generated 节）写了 accessStock（ALIVE-1 PR-A）。 */
const accessPlaces = (raw) => { const doc = raw.dimensionDocs.find((d) => d.kind === 'place'); return Object.keys(doc.rows).filter((id) => ({ ...doc.rows[id], ...((doc.generated || {})[id] || {}) }).accessStock !== undefined).sort(); };
/** 能取用的材料：某资源条目的 material 指向它，且该资源行的去处含取用去处 rules.economyLedger.stockTake.sink。 */
function takeableMaterials(raw) {
  const { sink } = raw.tableDocs.economyLedger.rows.find((r) => r.key === 'stockTake').value;
  const entries = raw.vocabDoc.families.resource.entries;
  return [...new Set(raw.tableDocs.economyResources.rows.filter((r) => entries[r.key]?.material && (r.value.sinks || []).includes(sink)).map((r) => entries[r.key].material))].sort();
}
/** 取用点接着的存量单元实际装着什么：[{kind, material}]（各 stock_kind 条目 unitField 指的维度在单元行上写的材料）。 */
function heldAtAccess(raw, places = accessPlaces(raw)) {
  const doc = raw.dimensionDocs.find((d) => d.kind === 'place');
  const rowOf = (id) => ({ ...doc.rows[id], ...((doc.generated || {})[id] || {}) });
  const kinds = Object.entries(raw.vocabDoc.families.stock_kind.entries);
  return accessPlaces(raw).filter((place) => places.includes(place)).flatMap((place) => {
    const unit = rowOf(rowOf(place).accessStock);
    return kinds.filter(([, k]) => typeof unit[k.unitField] === 'string').map(([kind, k]) => ({ kind, material: unit[k.unitField] }));
  });
}
/** 菜单能列的取用对象：能取用的材料里，某个取用点的存量单元实际装着的。 */
const accessStocks = (raw, places) => takeableMaterials(raw).filter((m) => heldAtAccess(raw, places).concat(heldGround(raw).filter((h) => places.includes(h.unit))).some((h) => h.material === m));
/** 地表存量单元里的散装固体（李白 12-06 批 G）：挂 rules.gen.roleTract 组件类的单元行，stock_kind 的物态不需容器（needsContainer 为假）、单元行写了该种类的材料。 */
function heldGround(raw) {
  const doc = raw.dimensionDocs.find((d) => d.kind === 'place');
  const tract = raw.tableDocs.gen.rows.find((r) => r.key === 'roleTract').value;
  const rowOf = (id) => ({ ...doc.rows[id], ...((doc.generated || {})[id] || {}) });
  const kinds = Object.entries(raw.vocabDoc.families.stock_kind.entries).filter(([, k]) => raw.vocabDoc.families.matter.entries[k.matter]?.needsContainer === false);
  return Object.keys(doc.rows).filter((id) => (rowOf(id).classes || []).includes(tract)).flatMap((unit) => kinds.filter(([, k]) => typeof rowOf(unit)[k.unitField] === 'string').map(([kind, k]) => ({ unit, kind, material: rowOf(unit)[k.unitField] })));
}
/**
 * 装在化身随身容器里的逐件物（取出动作的候选，李白 12-06 批）：不读状态里的边，按数据手推起始物放置——逐件物按起始物次序，依次套 rules.social.outfit.placement 的行
 * （带组件类的行只收挂该类的；holder 为 self 即本人，worn_container 即已放在本人身上、挂容器类的第一件），落在 worn_container 行上的就是装在容器里的；资源代号升序。
 */
function containedGoods(raw, g) {
  if ((g.menu(null).self ?? null) === null) return [];
  const fam = (f) => raw.vocabDoc.families[f].entries;
  const val = (t, k) => raw.tableDocs[t].rows.find((r) => r.key === k).value;
  const items = raw.dimensionDocs.find((d) => d.kind === 'item').rows;
  const origin = fam('origin')[raw.dimensionDocs.find((d) => d.kind === 'person').rows[openTemplates(raw)[0]].origin];
  const outfit = val('social', 'outfit');
  const resOf = (item) => Object.keys(fam('resource')).find((r) => fam('resource')[r].item === item);
  const instanced = val('items', 'instancedComponents');
  const list = [];
  for (const { item, n } of [...origin.startingItems, ...fam('starter_kit')[outfit.baseKit].items]) {
    const classes = items[item].classes || [];
    if (classes.some((c) => instanced.includes(c))) for (let i = 0; i < n; i++) list.push({ res: resOf(item), classes, holder: null });
  }
  for (const rule of outfit.placement) {
    for (const x of list) {
      if (x.holder !== null || (rule.whenClass !== null && !x.classes.includes(rule.whenClass))) continue;
      const holder = rule.holder === 'self' ? 'self' : list.find((y) => y.holder === 'self' && y.classes.includes(outfit.containerClass));
      if (holder !== undefined && holder !== x) x.holder = holder;
    }
  }
  return list.filter((x) => x.holder !== null && x.holder !== 'self').map((x) => x.res).sort();
}
/** 两处同属一个聚落：从 world/ 数据手算（governor-of-data.mjs#ownerOfPlace：地点沿 originSite / parent 上溯到某个聚落组织的驻地），不调实现（李白 12-06 线5 B3）。 */
const DATA_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const townOfPlace = (id) => ownerOfPlace(DATA_ROOT, id);
const sameTown = (a, b) => townOfPlace(a) !== null && townOfPlace(a) === townOfPlace(b);
/** 人此刻所在的地点链（没有化身为空）。 */
const hereChain = (g) => g.menu(null).here?.chain ?? [];
/**
 * 化身知道的地点（主观知情，李白 12-07 线 6 裁定、亮圳 12-07 a 项方案一），从数据手算、不调被测函数：落脚处（住处）、落脚处所在聚落的公共地标
 * （同一统治组织、进入权词表条目不要许可或没写进入权、且是取用点或有设施类型）、驻地与步行路网直连的邻近驻地；开局还没去过别处、也没人告诉过。
 */
function knownAtLodge0(raw, g) {
  const home = hereAtLodge0(raw).place;
  // 归属与路网都从 world/ 数据手算，不调被测实现（白居易第 1 轮第 3 条）：聚落归属取 governor-of-data.mjs#ownerOfPlace（沿 originSite / parent 上溯到聚落驻地）。
  const town = townOfPlace(home);
  const doc = raw.dimensionDocs.find((d) => d.kind === 'place');
  const rowOf = (id) => ({ ...doc.rows[id], ...((doc.generated || {})[id] || {}) });
  const access = raw.vocabDoc.families.access.entries;
  const drawn = new Set([...accessPlaces(raw), ...heldGround(raw).map((h) => h.unit)]);
  const landmark = (id) => access[rowOf(id).accessClass]?.needsGrant !== true && (drawn.has(id) || rowOf(id).intendedType !== undefined);
  const seat = raw.dimensionDocs.find((d) => d.kind === 'org').rows[town].seat;
  // 大路直通的邻近地点：routes 表里通行方式含 rules.travel.routeMode、两端都是地点行的边，与驻地相连的那一头（同文件 walkablePlaces 的 joined 同一推法）。
  const mode = raw.tableDocs.travel.rows.find((r) => r.key === 'routeMode').value;
  const isPlace = (id) => Object.hasOwn(doc.rows, id) || Object.hasOwn(doc.generated || {}, id);
  const roads = raw.tableDocs.routes.filter((r) => r.modes.includes(mode) && isPlace(r.from) && isPlace(r.to)).flatMap((r) => (r.from === seat ? [r.to] : r.to === seat ? [r.from] : []));
  const mine = Object.keys({ ...doc.rows, ...(doc.generated || {}) }).filter((id) => townOfPlace(id) === town && landmark(id));
  return [...new Set([home, ...mine, seat, ...roads])].sort();
}
/** 化身此刻看得见、记得的地点：知道的（按代号排）加此刻所在地点链（菜单可见集与候选只列这些）。 */
const seenAtLodge0 = (raw, g) => [...new Set([...knownAtLodge0(raw, g), ...hereAtLodge0(raw).chain])];
/** 取用点候选（取用必须到场，李白 12-11 收口三裁定 a）：人此刻就在其中的带取用设施的点，加上人此刻站在其中、有散装固体的存量单元；不在跟前的井（本聚落的也一样）不列；不知道的不列。 */
const drawablePlaces = (raw, g) => [...new Set([...accessPlaces(raw).filter((p) => hereChain(g).includes(p)), ...heldGround(raw).map((h) => h.unit).filter((u) => hereChain(g).includes(u))])].filter((p) => seenAtLodge0(raw, g).includes(p)).sort();
/** 就地吃喝的取用点候选：带取用设施、且人就在那里的点（写者不替人走路）。 */
const stockHerePlaces = (raw, g) => accessPlaces(raw).filter((p) => hereChain(g).includes(p)).sort();
/** 菜单能列的取用方法：harvest-methods 行的 stockKinds 里有某个化身知道的取用点（places）接着的存量种类。 */
const usableMethods = (raw, places) => raw.tableDocs.harvestMethods.rows.filter((r) => r.value.stockKinds.some((k) => heldAtAccess(raw, places).concat(heldGround(raw).filter((h) => places.includes(h.unit))).some((h) => h.kind === k))).map((r) => r.key).sort();
/** 开局化身随身实物的资源代号（来历取第 0 个候选；起始物加通用器具，逐件物一件一户、散货一种一户，起始钱一户；同一用途分区，账户串序即资源代号序；开局没有放下的东西）。 */
function carriedGoods(raw) {
  const fam = (f) => raw.vocabDoc.families[f].entries;
  const val = (t, k) => raw.tableDocs[t].rows.find((r) => r.key === k).value;
  const items = raw.dimensionDocs.find((d) => d.kind === 'item').rows;
  const origin = fam('origin')[raw.dimensionDocs.find((d) => d.kind === 'person').rows[openTemplates(raw)[0]].origin];
  const resOf = (item) => Object.keys(fam('resource')).find((r) => fam('resource')[r].item === item);
  const out = [];
  for (const { item, n } of [...origin.startingItems, ...fam('starter_kit')[val('social', 'outfit').baseKit].items]) {
    const each = (items[item].classes || []).some((c) => val('items', 'instancedComponents').includes(c));
    for (let i = 0; i < (each ? n : 1); i++) out.push(resOf(item));
  }
  if (origin.startingMoney > 0 && fam('resource')[origin.startingCoin].item) out.push(origin.startingCoin);
  return out.sort();
}
/** 只供 avatarMenu。按开局配装顺序独立分派，逐件分辨直接携带和穿戴、装包。 */
function transferableAtStart(raw) {
  const val = (table, key) => raw.tableDocs[table].rows.find((r) => r.key === key).value;
  const outfit = val('social', 'outfit');
  const carry = val('social', 'stow').carryKind;
  const instanced = val('items', 'instancedComponents');
  const items = raw.dimensionDocs.find((d) => d.kind === 'item').rows;
  const fam = (name) => raw.vocabDoc.families[name].entries;
  const origin = fam('origin')[raw.dimensionDocs.find((d) => d.kind === 'person').rows[openTemplates(raw)[0]].origin];
  const resources = fam('resource');
  const pieces = [];
  const bulk = [];
  for (const { item, n } of [...origin.startingItems, ...fam('starter_kit')[outfit.baseKit].items]) {
    const classes = items[item].classes ?? [];
    const res = Object.keys(resources).find((r) => resources[r].item === item);
    if (!classes.some((c) => instanced.includes(c))) bulk.push(res);
    else for (let i = 0; i < n; i++) pieces.push({ res, classes, kind: null, holder: null });
  }
  for (const rule of outfit.placement) for (const x of pieces) {
    if (x.kind || rule.whenClass !== null && !x.classes.includes(rule.whenClass)) continue;
    const holder = rule.holder === 'self' ? 'self' : pieces.find((y) => y.holder === 'self' && y.classes.includes(outfit.containerClass));
    if (holder && holder !== x) { x.holder = holder; x.kind = rule.holdingKind; }
  }
  if (origin.startingMoney > 0 && resources[origin.startingCoin].item) bulk.push(origin.startingCoin);
  // 开局未执行取用。若发放需容器的散货，须重算占用，不能继续假定容器空着。
  const take = val('economyLedger', 'stockTake');
  const liquids = Object.values(fam('stock_kind')).filter((k) => fam('matter')[k.matter].needsContainer);
  const places = raw.dimensionDocs.find((d) => d.kind === 'place');
  const liquidMaterials = new Set(Object.keys(places.rows).flatMap((p) => liquids.map((k) =>
    ({ ...places.rows[p], ...places.generated?.[p] })[k.unitField])).filter(Boolean));
  for (const r of bulk) {
    const parts = items[resources[r].item].material ?? [];
    assert.ok(!val('economyResources', r).sources?.includes(take.source) || parts.length !== 1 ||
      !liquidMaterials.has(parts[0].materialRef), '开局有需装载的取用物，须先独立分配容器');
  }
  const free = pieces.filter((x) => x.kind === carry && x.holder === 'self' && !pieces.some((y) => y.holder === x));
  return [...bulk, ...free.map((x) => x.res)].filter((r) => val('economyResources', r).transferable === 'tr_free').sort();
}

/** 作业点须为已知的直接存量单元，有不需容器的可交割产物，且没有禁止转授的控制关系。 */
function commissionSitesAtStart(raw, g) {
  const known = new Set(knownAtLodge0(raw, g));
  const restricted = raw.tableDocs.polity.rows.find((r) => r.key === 'restrictedTenures').value;
  const held = Object.values(g.state.holdings ?? {}).flatMap((book) => Object.values(book));
  const take = raw.tableDocs.economyLedger.rows.find((r) => r.key === 'stockTake').value;
  const items = raw.dimensionDocs.find((d) => d.kind === 'item').rows;
  const materials = new Set(takeableMaterials(raw));
  const valid = new Set(raw.tableDocs.economyResources.rows.flatMap(({ key, value }) => {
    if (!value.sources?.includes(take.source) || value.transferable !== 'tr_free') return [];
    const item = raw.vocabDoc.families.resource.entries[key]?.item;
    const parts = items[item]?.material ?? [];
    return parts.length === 1 && parts[0].share === 1 ? [parts[0].materialRef] : [];
  }));
  return [...new Set(heldGround(raw).filter(({ unit, material, kind }) => known.has(unit) && !accessPlaces(raw).includes(unit)
    && raw.tableDocs.harvestMethods.rows.some((r) => r.value.stockKinds.includes(kind))
    && materials.has(material) && valid.has(material) && !held.some((h) => h.subject === unit && restricted.includes(h.kind)))
    .map((h) => h.unit))].sort();
}
/** 开局随身货里能吃喝的（供给按材料份算，卷四 T-4）：任一份材料挂 comp_edible 或 comp_drinkable；没有材料构成就没有供给。 */
function ingestibleGoods(raw) {
  const items = raw.dimensionDocs.find((d) => d.kind === 'item').rows;
  const mats = raw.dimensionDocs.find((d) => d.kind === 'material').rows;
  const eatable = (m) => (mats[m].classes ?? []).some((c) => c === 'comp_edible' || c === 'comp_drinkable');
  return carriedGoods(raw).filter((r) => (items[raw.vocabDoc.families.resource.entries[r].item].material ?? []).some((p) => eatable(p.materialRef)));
}
/** 开局随身的穿戴类货，按是否一开局就穿着分开：穿着的是命中 rules.social.outfit.placement 里 holder=self 且带组件类那一条的。 */
function wearableGoods(raw) {
  const items = raw.dimensionDocs.find((d) => d.kind === 'item').rows;
  const classesOfRes = (r) => items[raw.vocabDoc.families.resource.entries[r].item].classes ?? [];
  const { placement } = raw.tableDocs.social.rows.find((r) => r.key === 'outfit').value;
  const all = carriedGoods(raw).filter((r) => classesOfRes(r).includes('comp_wearable'));
  const worn = all.filter((r) => placement.some((p) => p.holder === 'self' && p.whenClass !== null && classesOfRes(r).includes(p.whenClass)));
  return { worn, unworn: all.filter((r) => !worn.includes(r)) };
}
/** 开局放在落脚处的主食与按天备的存货（rules.gen.homeProvision 那一份的 staple、pantry；ALIVE-1，李白 12-01 批 L1、L3c）：能拿起、能吃。 */
function homeStaple(raw) {
  const kit = raw.vocabDoc.families.starter_kit.entries[raw.tableDocs.gen.rows.find((r) => r.key === 'homeProvision').value];
  const res = raw.vocabDoc.families.resource.entries;
  return Object.keys(res).filter((k) => [kit.staple, ...kit.pantry.map((p) => p.item)].includes(res[k].item));
}
/**
 * 步行目的地（ALIVE-1，李白 12-01 批 L1、L3d；李白 12-03 第二轮裁定 Q7）：与化身所在同一统治组织、不是原地、有可以站的格的地点；
 * 另加步行路网（routes.json）与本聚落驻地直连的邻近聚落（orgkind 为聚落）的驻地与公共交易点。统治归属取 governorOf，能不能站取烘焙的建筑足迹或区域；不调用被测的步行与菜单函数。
 */
function walkablePlaces(raw, g) {
  const here = hereAtLodge0(raw).place;
  const town = governorOf(g.engine, g.state, here).org;
  const { footprints, regions } = g.engine.bake;
  const rowsOfKind = (kind) => raw.dimensionDocs.find((d) => d.kind === kind).rows;
  const [orgs, places] = [rowsOfKind('org'), rowsOfKind('place')];
  const settled = (org) => raw.vocabDoc.families.orgkind.entries[orgs[org]?.orgKind]?.settlement === true;
  const tradeTypes = raw.tableDocs.economyLedger.rows.find((r) => r.key === 'marketFacilityTypes').value;
  const postOfOrg = (org) => Object.keys(places).filter((id) => tradeTypes.includes(places[id].intendedType) && governorOf(g.engine, g.state, id)?.org === org).sort()[0];
  const seat = orgs[town].seat;
  const joined = new Set(raw.tableDocs.routes.filter((r) => r.modes.includes('walk')).flatMap((r) => (r.from === seat ? [r.to] : r.to === seat ? [r.from] : [])));
  const near = Object.keys(orgs).filter((org) => org !== town && settled(org) && joined.has(orgs[org].seat)).flatMap((org) => [orgs[org].seat, postOfOrg(org)]);
  const stand = (id) => footprints.cellsOf(id).length > 0 || regions.rows.includes(id);
  // 只列化身知道的（seenAtLodge0）。
  return [...g.engine.bake.placeTree.byLevel.filter((id) => id !== here && governorOf(g.engine, g.state, id)?.org === town && stand(id)),
    ...(settled(town) ? near.filter((id) => id !== undefined) : [])].filter((id) => seenAtLodge0(raw, g).includes(id)).sort();
}
/**
 * 做工的配方候选（做工练艺 v1，李白 12-02 裁定 7）：配方里只用不消耗的每一组工具，都有一样在化身身上或住处放着、或是落脚处设施类型固定配着的。
 */
function equippedRecipes(raw) {
  const rowsOfKind = (kind) => raw.dimensionDocs.find((d) => d.kind === kind).rows;
  const fixed = rowsOfKind('facility_type')[rowsOfKind('place')[hereAtLodge0(raw).place]?.intendedType]?.tools ?? [];
  const have = new Set([...fixed, ...[...carriedGoods(raw), ...homeStaple(raw)].map((r) => raw.vocabDoc.families.resource.entries[r].item)]);
  return Object.entries(rowsOfKind('recipe')).filter(([, r]) => r.inputs.groups.filter((g) => g.every((o) => o.consumed === false)).every((g) => g.some((o) => o.items.some((it) => have.has(it))))).map(([id]) => id);
}
/** 一个化身在场时各 whenRX 的真假（动作行的可用条件只有这两种；出现别的即报错，须先按数据补推法）。 */
const WHEN_WITH_AVATAR = Object.freeze({ 'actor.present': true, 'actor.reshaping': false, 'player.avatarCount == 0': false });
/**
 * 化身菜单的期望（亮圳 2026-11-30 16:05 批：照动作数据表独立推算，逐项核对动作与顺序；不调用被测的菜单函数）：
 * whenRX 成立、必填 code 槽都有候选的动作行，按菜单组序、组内序、代号排；每行带各 code 槽的候选。
 */
function avatarMenu(raw, g) {
  const rows = Object.assign({}, ...raw.actionDocs);
  const groups = raw.vocabDoc.families.menu_group.entries;
  // PLAY1 买卖入口（李白 12-02 依亮圳 11-30 19:56 授权放行，只补推法）：实物资源 = 资源条目带 item；要约记录候选取自状态里仍 open 的要约，本文件各用例都不挂单，须为空（不空即报错，须先补推法）。
  const openOffers = (g.state.tradeOffers?.offers ?? []).filter((o) => o.status === 'open').map((o) => o.id);
  assert.deepEqual(openOffers, [], '测试没有推法的要约：本文件的世界里不应有人挂单');
  const agreements = g.state.obligations?.rows ?? [];
  assert.deepEqual(agreements, [], '开局尚无可接、可撤、待交割或代采的约定');
  const sellable = transferableAtStart(raw);
  const sources = commissionSitesAtStart(raw, g);
  const resources = raw.vocabDoc.families.resource.entries;
  const byRX = { ...candidatesByRX(raw), 'known(accessStock) && place.here': stockHerePlaces(raw, g), 'place.drawable': drawablePlaces(raw, g), 'stock.takeable && stock.drawnAt.point': accessStocks(raw, drawablePlaces(raw, g)), 'method.usable && method.worksOn.stock': usableMethods(raw, drawablePlaces(raw, g)),
    'account.physical && !account.putDown && !account.worn && !account.contained': carriedGoods(raw).filter((r) => !wearableGoods(raw).worn.includes(r) && !containedGoods(raw, g).includes(r)),
    'account.physical && !account.putDown && account.loose': sellable, 'account.physical && !account.putDown && account.loose && account.answers.offer': sellable, 'account.physical && account.putDown': homeStaple(raw), 'account.wearable': wearableGoods(raw).unworn, 'account.worn': wearableGoods(raw).worn, 'account.contained': containedGoods(raw, g), 'account.ingestible': [...ingestibleGoods(raw), ...homeStaple(raw)], 'place.walkable': walkablePlaces(raw, g),
    'resource.physical && resource.tradable && resource.differs.goods': Object.keys(resources).filter((k) => typeof resources[k].item === 'string' && raw.tableDocs.economyResources.rows.find((r) => r.key === k)?.value.transferable === 'tr_free'), 'offer.here && !offer.mine': [], 'offer.mine': [], 'offer.mine && offer.listing && offer.here': [], 'recipe.station': equippedRecipes(raw) };
  const candidates = (slot) => {
    if (slot.recordKind === 'commissionSource') return sources;
    if (['obligation_accept', 'obligation_cancel', 'obligation_fulfill', 'commission'].includes(slot.recordKind)) return agreements;
    const all = slot.ownAccount ? [...carriedGoods(raw), ...homeStaple(raw)] : slot.recordKind ? openOffers : slot.vocab ? Object.keys(raw.vocabDoc.families[slot.vocab].entries) : Object.keys(raw.dimensionDocs.find((d) => d.kind === slot.tableRow).rows);
    return (slot.filter || []).reduce((left, f) => {
      const rx = raw.vocabDoc.families.target_filter.entries[f].whenRX;
      assert.ok(Object.hasOwn(byRX, rx), `测试没有推法的筛选：${rx}`);
      return left.filter((id) => byRX[rx].includes(id));
    }, all.sort());
  };
  // 收口四（李白 12-13 裁定）：可执行菜单只列写者此刻接得住的；整行此刻做不了的进「此刻做不了」。哪些行做不了照数据与规则独立推（avatarUnavailable），不读被测的菜单。
  const blocked = avatarUnavailable(raw).map((u) => u.act);
  return Object.keys(rows).filter((id) => {
    assert.ok(Object.hasOwn(WHEN_WITH_AVATAR, rows[id].whenRX), `测试没有推法的可用条件：${rows[id].whenRX}`);
    return WHEN_WITH_AVATAR[rows[id].whenRX] && !blocked.includes(id);
  }).map((act) => {
    const slots = Object.fromEntries(Object.entries(rows[act].slots).filter(([, s]) => s.kind === 'code').map(([n, s]) => [n, candidates(s)]));
    for (const [name, slot] of Object.entries(rows[act].optionalSlots ?? {})) {
      if (slot.recordKind === 'holder') continue; // 开局没有其他受托收货人。
      const values = candidates(slot);
      if (values.length) slots[name] = values;
    }
    return { act, slots };
  })
    .filter(({ act, slots }) => Object.entries(slots).every(([n, c]) => !(rows[act].slots[n] ?? rows[act].optionalSlots[n]).required || c.length > 0))
    .sort((a, b) => groups[rows[a.act].menu.group].order - groups[rows[b.act].menu.group].order || rows[a.act].menu.order - rows[b.act].menu.order || (a.act < b.act ? -1 : 1));
}
/**
 * 开局「此刻做不了」的期望清单（收口四，李白 12-13 裁定：照世界数据与规则独立推出，不调用、不读被测的菜单）。
 * 本文件各用例都是选完来历立刻取菜单：人在落脚处、世界时钟没走过。此时范围内的各行与候选写者都接得住，只有睡觉例外——
 * 各条需要从未结算、严重度从 0 起（rules/status/need.mjs），没有睡眠债可还，睡眠写者以 why_not_tired 拒（rules/status/sleep.mjs）：整行不进可执行菜单，在这份清单里恰有一项、不带槽。
 * 睡觉那一行按数据认：成功档效果族的输出里有 sleep 原语的动作行。开局落脚处若配齐了某条配方的工具，缺料的做工也该进这份清单，本文件没有那一种的推法，出现即报错（须先补推法）。
 */
function avatarUnavailable(raw) {
  const rows = Object.assign({}, ...raw.actionDocs);
  assert.deepEqual(equippedRecipes(raw), [], '测试没有推法的做工：开局落脚处不应配齐任何配方的工具');
  const sleeps = Object.keys(rows).filter((id) => WHEN_WITH_AVATAR[rows[id].whenRX] === true && rows[id].effects.success.some((call) => raw.effectsDoc[call.family].outputs.some((o) => o.op === 'sleep')));
  assert.equal(sleeps.length, 1, '前提：动作表里恰有一行睡觉');
  return sleeps.map((act) => ({ act, slots: {}, code: 'E-ACT-PRECONDITION', facts: { reason: 'why_not_tired' } }));
}
/** 「此刻做不了」清单里用来逐项比的部分：动作、相关候选、写者的拒收码与事实。 */
const unavailableShape = (list) => list.map((u) => ({ act: u.act, slots: { ...u.slots }, code: u.code, facts: { ...u.facts } }));
/** 菜单投影里用来逐项比的部分：动作、次序、各 code 槽候选。 */
const menuShape = (affordances) => affordances.map((a) => ({ act: a.act, slots: Object.fromEntries(Object.entries(a.slots).map(([n, c]) => [n, [...c]])) }));
/** 选来历时 lodge 取 0 号候选后菜单的 here（S2-P 主会话 Q12 甲）：{place, chain: [place, …祖先]}。 */
const hereAtLodge0 = (raw) => ({ place: lodgePlaces(raw)[0], chain: [lodgePlaces(raw)[0], ...placeAncestors(raw, lodgePlaces(raw)[0])] });

test('1 开局菜单 menu(null)：只有无需化身的建档动作；候选 = 开放出身的模板行 × 开放地点；visible 只含开放地点', async () => {
  const raw = rawWorld();
  const { spawn, rows } = rowsOf(raw);
  const g = await init(express.Router(), { saveRoot: testTempRoot('s3a-menu-') });
  const m = g.menu(null);
  assert.deepEqual(m.affordances.map((a) => a.act), [spawn]);
  const a = m.affordances[0];
  for (const [slot, ids] of Object.entries(a.slots)) {
    const filters = rows[spawn].slots[slot].filter;
    assert.equal(filters.length, 1, slot);
    const want = candidatesByRX(raw)[raw.vocabDoc.families.target_filter.entries[filters[0]].whenRX];
    assert.deepEqual([...ids], want, slot);
  }
  assert.deepEqual([...m.visible], openPlaces(raw));
  // 设计册 §6.5：18 文化 × 3 背景；每个文化恰 3 条模板行（文化数从 cultures.json 读）。
  // S2-A1：person 表另有手写居民作者行（origin 显式为空、带 homePlace），模板行 = origin 为出身代号的行（卷四 :226，显式空 = 没有出身类别）。
  const person = raw.dimensionDocs.find((d) => d.kind === 'person').rows;
  const templates = Object.values(person).filter((r) => typeof r.origin === 'string');
  const cultures = json('lore/cultures.json').map((c) => c.id);
  for (const c of cultures) assert.equal(templates.filter((r) => r.culture === c).length, 3, c);
});

test('2 选来历：经 submitProposal 建化身（template 为所选模板行、birthplace 写所选地点 ref、culture 随模板）；日志多一条输入；不推进时钟', async () => {
  const raw = rawWorld();
  const { spawn } = rowsOf(raw);
  const g = await init(express.Router(), { saveRoot: testTempRoot('s3a-spawn-') });
  const a = g.menu(null).affordances[0];
  const names = Object.keys(a.slots);
  const pick = Object.fromEntries(names.map((n) => [n, a.slots[n].length - 1]));
  // S2-TP1（主会话授权改取法）：lodge 取菜单里与所选 place 同属一个统治组织的最后一项（governorOf 推算），不再取偶然排在最后的那一项。
  const ruler = (id) => governorOf(g.engine, g.state, id)?.org;
  pick.lodge = a.slots.lodge.map((l, i) => [l, i]).filter(([l]) => ruler(l) !== undefined && ruler(l) === ruler(a.slots.place[pick.place])).pop()[1];
  const before = g.logBook.entries.filter((e) => e.kind === 'command').length;
  const t0 = clockMinute(g.engine, g.state);
  const r = g.act({ act: spawn, slots: pick });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.advancedMinutes, 0);
  assert.equal(clockMinute(g.engine, g.state), t0);
  assert.equal(g.logBook.entries.filter((e) => e.kind === 'command').length, before + 1);
  const avatar = Object.keys(g.state.created).find((id) => g.state.created[id].kind === 'person');
  const rec = g.state.created[avatar];
  const chosen = Object.fromEntries(names.map((n) => [n, a.slots[n][pick[n]]]));
  const { rows } = rowsOf(raw);
  assert.equal(rec.template, chosen[slotOn(rows, spawn, 'person')], 'template 是所选来历候选');
  assert.equal(dim(g.engine, g.state, 'person', avatar, 'birthplace').value, chosen[slotOn(rows, spawn, 'place')]);
  assert.equal(dim(g.engine, g.state, 'person', avatar, 'species').value, chosen[slotOn(rows, spawn, 'species')]);
  assert.equal(dim(g.engine, g.state, 'person', avatar, 'culture').value, raw.dimensionDocs.find((d) => d.kind === 'person').rows[rec.template].culture);
  // 已有化身：再建档被 whenRX 拒；menu(null) 按唯一化身投影，不再出现建档动作。
  assert.equal(g.act({ act: spawn, slots: pick }).code, 'E-ACT-PRECONDITION');
  assert.equal(g.menu(null).affordances.some((x) => x.act === spawn), false);
});

test('3 等待：化身菜单给数值范围（上限取 rules.act.advanceMaxMinutes 该动作类）；提交推进时钟；越界、无化身、未知动作被拒且不动状态；拒收也按请求编号留在日志（输入条目 + 拒绝事件，卷二:545）', async () => {
  const raw = rawWorld();
  const { spawn, pass, rows } = rowsOf(raw);
  const g = await init(express.Router(), { saveRoot: testTempRoot('s3a-wait-') });
  assert.equal(g.act({ act: pass, numbers: { minutes: 1 } }).code, 'E-ACT-PRECONDITION');
  assert.equal(g.act({ act: spawn, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }).ok, true);
  const avatar = Object.keys(g.state.created)[0];
  const m = g.menu(avatar);
  assert.deepEqual(menuShape(m.affordances), avatarMenu(raw, g));
  assert.deepEqual(unavailableShape(m.unavailable), avatarUnavailable(raw), '「此刻做不了」与数据推出的逐项相等');
  // S2-P（Q12 甲）：here 单独断言；visible = 化身、开放地点、here 链（去重，按此次序）。
  // S2-TP1（主会话授权）：here 在所属聚落有法阵时另带 circle（对错归本卡单测与验收题）；本条只比 place、chain，且 here 的键只许 place、chain、circle。
  assert.deepEqual({ place: m.here.place, chain: m.here.chain }, hereAtLodge0(raw));
  assert.ok(Object.keys(m.here).every((k) => ['place', 'chain', 'circle'].includes(k)), `here 有未知键：${Object.keys(m.here)}`);
  // 可见集只给化身知道的与所在链（主观知情，李白 12-07 线 6 裁定、亮圳 a 项方案一）。
  assert.deepEqual([...m.visible], [...new Set([avatar, ...seenAtLodge0(raw, g)])]);
  const slotName = Object.keys(rows[pass].slots)[0];
  const max = raw.tableDocs.act.rows.find((r) => r.key === 'advanceMaxMinutes').value[rows[pass].class];
  assert.deepEqual({ ...m.affordances.find((a) => a.act === pass).numbers[slotName] }, { min: rows[pass].slots[slotName].min, max, unit: rows[pass].slots[slotName].unit });
  const t0 = clockMinute(g.engine, g.state);
  const ok = g.act({ act: pass, actor: avatar, numbers: { [slotName]: 30 } });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.advancedMinutes, 30);
  assert.equal(clockMinute(g.engine, g.state), t0 + 30);
  const created = JSON.stringify(g.state.created);
  for (const [intent, want] of [
    [{ act: pass, actor: avatar, numbers: { [slotName]: 0 } }, 'E-ACT-SLOT'],
    [{ act: pass, actor: avatar, numbers: { [slotName]: max + 1 } }, 'E-ACT-SLOT'],
    [{ act: pass, actor: avatar, numbers: { [slotName]: 1.5 } }, 'E-ACT-SLOT'],
    [{ act: pass, actor: avatar }, 'E-ACT-SLOT'],
    [{ act: pass, actor: avatar, numbers: { [slotName]: 5 }, slots: { [slotName]: 0 } }, 'E-ACT-SLOT'],
    [{ act: `${pass}_not_in_catalog` }, 'E-ACT-UNKNOWN'],
  ]) {
    const r = g.act(intent);
    assert.equal(r.ok, false, JSON.stringify(intent));
    assert.equal(r.code, want, JSON.stringify(intent));
    assert.deepEqual(g.logBook.entries.filter((e) => e.seq === r.seq), [{ seq: r.seq, kind: 'command', intent }, { seq: r.seq, kind: 'event', ok: false, code: want }]);
  }
  assert.equal(clockMinute(g.engine, g.state), t0 + 30);
  assert.equal(JSON.stringify(g.state.created), created);
  assert.throws(() => g.menu('npc_not_an_avatar'), code('E-DISPLAY-SUBJECT'));
});

test('4 候选编号越界被拒；存档读档复演 saveDigest 一致，复演后化身与时钟同原局，可续玩', async () => {
  const { spawn, pass } = rowsOf(rawWorld());
  const dir = testTempRoot('s3a-replay-');
  const g = await init(express.Router(), { saveRoot: dir });
  const a = g.menu(null).affordances[0];
  const over = Object.fromEntries(Object.keys(a.slots).map((n) => [n, a.slots[n].length]));
  assert.equal(g.act({ act: spawn, slots: over }).code, 'E-ACT-SLOT');
  assert.equal(g.act({ act: spawn, slots: { species: 0, origin: 1, place: 0, lodge: 0 } }).ok, true);
  const avatar = Object.keys(g.state.created)[0];
  assert.equal(g.act({ act: pass, actor: avatar, numbers: { minutes: 45 } }).ok, true);
  const saved = saveSlot(g);
  const r = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(r.saveDigest, saved.saveDigest);
  assert.deepEqual(r.state.created, g.state.created);
  assert.equal(clockMinute(r.engine, r.state), clockMinute(g.engine, g.state));
  assert.equal(r.act({ act: pass, actor: avatar, numbers: { minutes: 10 } }).advancedMinutes, 10);
});

test('5 出身开关：开关改假，受它管的出身不进候选（只改数据，不改代码）', () => {
  const raw = rawWorld();
  const gates = [...new Set(Object.values(raw.vocabDoc.families.origin.entries).map((o) => o.gate).filter((x) => x !== null))];
  assert.ok(gates.length > 0, '前提：数据里有受开关管的出身');
  for (const gate of gates) {
    const r = clone(raw);
    r.tableDocs.playerOrigins.rows.find((x) => x.key === gate).value = false;
    const g = mount(r, 's3a-gate-');
    const { spawn, rows } = rowsOf(r);
    const slot = slotOn(rows, spawn, 'person');
    const got = g.menu(null).affordances[0].slots[slot];
    assert.deepEqual([...got], openTemplates(r), gate);
    assert.ok(got.length < openTemplates(raw).length, gate);
    // 关掉的开关所管的出身一条也不进候选。
    const origins = r.vocabDoc.families.origin.entries;
    const person = r.dimensionDocs.find((d) => d.kind === 'person').rows;
    assert.ok([...got].every((id) => origins[person[id].origin].gate !== gate), gate);
  }
});

test('6 动作表加一行（复制等待行改代号与上限）：不改任何 .mjs，新动作出现在化身菜单并可提交', () => {
  const raw = rawWorld();
  const { spawn, pass, rows } = rowsOf(raw);
  const extra = clone(rows[pass]);
  const slotName = Object.keys(extra.slots)[0];
  extra.slots[slotName].max = 7;
  extra.menu.order += 1;
  const added = `${pass}_short`;
  const r = clone(raw);
  r.actionDocs.push({ [added]: extra });
  const g = mount(r, 's3a-addrow-');
  assert.equal(g.act({ act: spawn, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }).ok, true);
  const avatar = Object.keys(g.state.created)[0];
  const aff = g.menu(avatar).affordances;
  assert.ok(avatarMenu(r, g).some((a) => a.act === added), '前提：期望里有新加的动作');
  assert.deepEqual(menuShape(aff), avatarMenu(r, g));
  assert.deepEqual(unavailableShape(g.menu(avatar).unavailable), avatarUnavailable(r), '「此刻做不了」与数据推出的逐项相等');
  assert.equal(aff.find((a) => a.act === added).numbers[slotName].max, 7);
  assert.equal(g.act({ act: added, actor: avatar, numbers: { [slotName]: 7 } }).advancedMinutes, 7);
  assert.equal(g.act({ act: added, actor: avatar, numbers: { [slotName]: 8 } }).code, 'E-ACT-SLOT');
});

test('7 加载即拒：本阶段未实现的字段非空、baseMinutes > 0、未知字段、非 primitive 输出、可达原语无处理函数、键覆盖与开关指向不合', () => {
  const raw = rawWorld();
  const { pass } = rowsOf(raw);
  const withRow = (patch) => { const r = clone(raw); const doc = r.actionDocs.find((d) => d[pass]); patch(doc[pass]); return r; };
  const famOf = (r) => r.actionDocs.find((d) => d[pass])[pass].effects.success[0].family;
  const cases = [
    ['check 非空', withRow((row) => { row.check = { skill: null }; }), 'E-ACT-ROW'],
    ['baseMinutes > 0', withRow((row) => { row.baseMinutes = 5; }), 'E-ACT-ROW'],
    ['未知字段', withRow((row) => { row.extraField = 1; }), 'E-ACT-ROW'],
    ['缺字段', withRow((row) => { delete row.resumable; }), 'E-ACT-ROW'],
    ['非 success 档非空', withRow((row) => { row.effects.failure = row.effects.success; }), 'E-ACT-ROW'],
    ['multi 槽', withRow((row) => { Object.values(row.slots)[0].multi = true; }), 'E-ACT-ROW'],
    ['未知效果族', withRow((row) => { row.effects.success = [{ family: 'eff_not_registered', params: {} }]; }), 'E-EFF-FAMILY-UNKNOWN'],
  ];
  // 输出种类不是 primitive；原语在目录里但没有处理函数（从原语目录里挑一个内核与分片登记的原语写者都处理不了的，不写死；S2-H 起 holding.* 有规则层写者）。
  const r1 = clone(raw); r1.effectsDoc[famOf(r1)].outputs[0].kind = 'modifier';
  cases.push(['非 primitive 输出', r1, 'E-ACT-ROW']);
  const writerOps = new Set(Object.values(raw.owners.systems).flatMap((sys) => (sys.primitiveWriter ? sys.primitiveWriter.ops : [])));
  const noHandler = raw.primitivesDoc.primitives.map((p) => p.op).find((op) => !handlesOp(op) && !writerOps.has(op));
  assert.ok(noHandler, '前提：原语目录里有尚无处理函数的原语');
  const r2 = clone(raw); const fam = r2.effectsDoc[famOf(r2)]; fam.outputs[0].op = noHandler; fam.outputs[0].paramsRX = {};
  cases.push(['可达原语无处理函数', r2, 'E-ACT-ROW']);
  const r3 = clone(raw); const amm = r3.tableDocs.act.rows.find((x) => x.key === 'advanceMaxMinutes'); delete amm.value[Object.keys(amm.value)[0]];
  cases.push(['advanceMaxMinutes 键不全', r3, 'E-DIM-DOMAIN-RANGE']);
  const r4 = clone(raw); Object.values(r4.vocabDoc.families.origin.entries)[0].gate = 'notASwitch';
  cases.push(['开关指向不存在的键', r4, 'E-DIM-DOMAIN-RANGE']);
  for (const [name, r, want] of cases) assert.throws(() => mount(r, 's3a-reject-'), code(want), name);
});

test('8 规则层不写数据代号：rules/act 源码里没有任何动作、效果族、对象筛选、动作类、菜单组、出身代号、模板行 id、组件类或物种 id 的字面量（R9-1.1、A9-1.1）', () => {
  const raw = rawWorld();
  const fams = raw.vocabDoc.families;
  const codes = new Set([
    ...raw.actionDocs.flatMap((d) => Object.keys(d)),
    ...Object.keys(raw.effectsDoc),
    ...['target_filter', 'act_class', 'menu_group', 'origin'].flatMap((f) => Object.keys(fams[f].entries)),
    ...Object.keys(raw.dimensionDocs.find((d) => d.kind === 'person').rows),
    ...Object.keys(fams.component.entries),
    ...Object.keys(raw.dimensionDocs.find((d) => d.kind === 'species').rows),
  ]);
  assert.ok(codes.size > 0);
  const dir = new URL('../../server-plugin/rules/act/', import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.mjs'))) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    const literals = [...text.matchAll(/(['"`])([A-Za-z0-9_.]+)\1/g)].map((m) => m[2]);
    assert.deepEqual(literals.filter((l) => codes.has(l)), [], f);
  }
});

test('9 拒收进日志且复演一致：被拒意图在复演时同处同样被拒，saveDigest 逐字相同，日志条目同位相等', async () => {
  const { spawn, pass } = rowsOf(rawWorld());
  const dir = testTempRoot('s3a-reject-replay-');
  const g = await init(express.Router(), { saveRoot: dir });
  const r0 = g.act({ act: pass, numbers: { minutes: 5 } });
  assert.equal(r0.code, 'E-ACT-PRECONDITION');
  assert.equal(g.act({ act: spawn, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }).ok, true);
  const avatar = Object.keys(g.state.created)[0];
  const r1 = g.act({ act: pass, actor: avatar, numbers: { minutes: 0 } });
  assert.equal(r1.code, 'E-ACT-SLOT');
  assert.equal(g.act({ act: pass, actor: avatar, numbers: { minutes: 20 } }).ok, true);
  const rejected = g.logBook.entries.filter((e) => e.kind === 'event' && e.ok === false).map((e) => [e.seq, e.code]);
  assert.deepEqual(rejected, [[r0.seq, 'E-ACT-PRECONDITION'], [r1.seq, 'E-ACT-SLOT']]);
  const saved = saveSlot(g);
  const r = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(r.saveDigest, saved.saveDigest);
  assert.deepEqual(r.logBook.entries, g.logBook.entries);
  assert.deepEqual(r.state.created, g.state.created);
});

test('10 不带 actor 的意图（S1-3b wire 形状）：选来历后再等待成功；menu(null) 按唯一化身投影、visible 含化身；化身不唯一即拒', async () => {
  const raw = rawWorld();
  const { spawn, pass } = rowsOf(raw);
  const g = await init(express.Router(), { saveRoot: testTempRoot('s3a-noactor-') });
  assert.equal(g.act({ act: pass, numbers: { minutes: 5 } }).code, 'E-ACT-PRECONDITION');
  assert.equal(g.act({ act: spawn, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }).ok, true);
  const avatar = Object.keys(g.state.created)[0];
  const m = g.menu(null);
  assert.deepEqual(menuShape(m.affordances), avatarMenu(raw, g));
  assert.deepEqual(unavailableShape(m.unavailable), avatarUnavailable(raw), '「此刻做不了」与数据推出的逐项相等');
  // S2-P（Q12 甲）：here 单独断言；visible = 化身、开放地点、here 链（去重，按此次序）。
  // S2-TP1（主会话授权）：here 在所属聚落有法阵时另带 circle（对错归本卡单测与验收题）；本条只比 place、chain，且 here 的键只许 place、chain、circle。
  assert.deepEqual({ place: m.here.place, chain: m.here.chain }, hereAtLodge0(raw));
  assert.ok(Object.keys(m.here).every((k) => ['place', 'chain', 'circle'].includes(k)), `here 有未知键：${Object.keys(m.here)}`);
  // 可见集只给化身知道的与所在链（主观知情，李白 12-07 线 6 裁定、亮圳 a 项方案一）。
  assert.deepEqual([...m.visible], [...new Set([avatar, ...seenAtLodge0(raw, g)])]);
  const t0 = clockMinute(g.engine, g.state);
  const r = g.act({ act: pass, numbers: { minutes: 15 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(clockMinute(g.engine, g.state), t0 + 15);
  // 前提：造出第二个化身（S2-H 起化身由玩家席位边认定：同一提案建第二个个体并给它开席位边，种类取 rules.control.seatKind），缺省行动者不唯一即拒。
  const tpl = g.state.created[avatar].template;
  const place = openPlaces(raw)[0];
  const species = g.state.created[avatar].props.species;
  const seatKind = raw.tableDocs.control.rows.find((x) => x.key === 'seatKind').value;
  const second = g.submitProposal({ effects: [{ op: 'create', kind: 'person', template: tpl, facts: { birthplace: place, species } }, { op: 'holding.open', holdingKind: seatKind, holder: { produced: 0 }, subject: { produced: 0 } }] });
  assert.equal(second.ok, true, JSON.stringify(second));
  assert.equal(g.act({ act: pass, numbers: { minutes: 5 } }).code, 'E-ACT-SLOT');
  assert.throws(() => g.menu(null), code('E-DISPLAY-SUBJECT'));
  assert.equal(g.act({ act: pass, actor: avatar, numbers: { minutes: 5 } }).ok, true);
});

test('11 种族槽（S1-3d）：候选 = classes 含 rules.chargen.playableClass 所指类的物种行；物种行挂上该类即进候选；去掉可扮演类即无候选、不可建档', () => {
  const raw = rawWorld();
  const { rows, spawn } = rowsOf(raw);
  const slot = slotOn(rows, spawn, 'species');
  assert.ok(playableSpecies(raw).length > 0, '前提：数据里有可扮演物种');
  assert.deepEqual([...mount(raw, 's13d-sp-').menu(null).affordances[0].slots[slot]], playableSpecies(raw));
  // 给一条原本不可扮演的物种行挂上可扮演类（只改数据）：它即进候选。
  const cur = raw.tableDocs.chargen.rows.find((r) => r.key === 'playableClass').value;
  const species = raw.dimensionDocs.find((d) => d.kind === 'species').rows;
  const extra = Object.keys(species).sort().find((id) => !playableSpecies(raw).includes(id));
  assert.ok(extra, '前提：物种表里有不可扮演的行');
  const r1 = clone(raw);
  const row1 = r1.dimensionDocs.find((d) => d.kind === 'species').rows[extra];
  row1.classes = [...(Array.isArray(row1.classes) ? row1.classes : []), cur];
  assert.ok(playableSpecies(r1).includes(extra));
  assert.deepEqual([...mount(r1, 's13d-sp2-').menu(null).affordances[0].slots[slot]], playableSpecies(r1));
  // 物种行全部去掉可扮演类：种族槽无候选，必填槽空即建档动作不进菜单，提交即 E-ACT-SLOT，state 不变。
  const r2 = clone(raw);
  for (const row of Object.values(r2.dimensionDocs.find((d) => d.kind === 'species').rows)) if (Array.isArray(row.classes)) row.classes = row.classes.filter((c) => c !== cur);
  assert.deepEqual(playableSpecies(r2), []);
  const g = mount(r2, 's13d-sp3-');
  assert.equal(g.menu(null).affordances.some((a) => a.act === spawn), false);
  const created = JSON.stringify(g.state.created ?? {});
  assert.equal(g.act({ act: spawn, slots: { species: 0, origin: 0, place: 0 } }).code, 'E-ACT-SLOT');
  assert.equal(JSON.stringify(g.state.created ?? {}), created);
});

test('12 缺种族槽或下标越界：E-ACT-SLOT，state 不变', async () => {
  const raw = rawWorld();
  const { spawn } = rowsOf(raw);
  const g = await init(express.Router(), { saveRoot: testTempRoot('s13d-noslot-') });
  const n = g.menu(null).affordances[0].slots.species.length;
  const created = JSON.stringify(g.state.created ?? {});
  for (const slots of [{ origin: 0, place: 0 }, { species: n, origin: 0, place: 0 }, { species: -1, origin: 0, place: 0 }]) {
    assert.equal(g.act({ act: spawn, slots }).code, 'E-ACT-SLOT', JSON.stringify(slots));
    assert.equal(JSON.stringify(g.state.created ?? {}), created);
  }
});

test('13 取用点只列人在跟前的：别的聚落的井不进 act_take_stock，本聚落的井走到跟前才列，就地吃喝只列人就在那里的点（12-06 盲审 Q1-2；12-11 收口三：取用必须到场；菜单判据对齐 planTake / ingest.stock）', async () => {
  const raw = rawWorld();
  const { spawn } = rowsOf(raw);
  const g = await init(express.Router(), { saveRoot: testTempRoot('s3a-reach-') });
  const a = g.menu(null).affordances[0];
  const pick = Object.fromEntries(Object.keys(a.slots).map((n) => [n, a.slots[n].length - 1]));
  pick.lodge = a.slots.lodge.map((l, i) => [l, i]).filter(([l]) => sameTown(l, a.slots.place[pick.place])).pop()[1];
  assert.equal(g.act({ act: spawn, slots: pick }).ok, true);
  const chain = hereChain(g);
  assert.ok(chain.length > 0);
  const foreign = accessPlaces(raw).filter((p) => !chain.includes(p) && !sameTown(chain[0], p));
  const own = accessPlaces(raw).filter((p) => chain.includes(p) || sameTown(chain[0], p));
  assert.ok(foreign.length > 0 && own.length > 0, '前提：世界里既有本聚落的取用点，也有别的聚落的');
  const pointOf = (act) => g.menu(null).affordances.find((x) => x.act === act)?.slots.point ?? [];
  const facilityPoints = () => pointOf('act_take_stock').filter((p) => accessPlaces(raw).includes(p)).sort();
  assert.deepEqual(foreign.filter((p) => pointOf('act_take_stock').includes(p)), [], '别的聚落的井不得出现在取用候选里');
  assert.deepEqual(foreign.filter((p) => pointOf('act_ingest_stock').includes(p)), [], '别的聚落的井不得出现在就地吃喝候选里');
  assert.deepEqual(pointOf('act_ingest_stock').filter((p) => !chain.includes(p)), [], '就地吃喝的取用点都是人就在那里的');
  // 取用必须到场（李白 12-11 收口三裁定 a）：带设施的取用点只列人此刻就在其中的；本聚落的也要走到跟前才列。
  assert.deepEqual(facilityPoints(), own.filter((p) => chain.includes(p)).sort(), '带设施的取用点恰是人此刻就在其中的');
  const well = own.find((p) => !chain.includes(p));
  assert.ok(well, '前提：本聚落有一处人还没走到的取用点');
  const walked = g.submitProposal({ effects: [{ op: 'walk', actor: g.menu(null).self.subject, place: well }] });
  assert.equal(walked.ok, true, JSON.stringify(walked));
  const take = g.menu(null).affordances.find((x) => x.act === 'act_take_stock');
  assert.ok(take, '走到本聚落的取用点跟前，取用动作在菜单里');
  assert.ok(facilityPoints().includes(well), '走到跟前才列出这一处');
  assert.deepEqual(facilityPoints(), own.filter((p) => hereChain(g).includes(p)).sort(), '带设施的取用点恰是人此刻就在其中的（本聚落别的井没走到不列）');
  assert.deepEqual(foreign.filter((p) => pointOf('act_take_stock').includes(p)), [], '走到本聚落的取用点后，别的聚落的井仍不列');
});
