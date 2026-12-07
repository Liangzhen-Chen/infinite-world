// 新骨架入口（S1-1 卡 A/B1/B2；docs/gemini/kickoff-1125.md:493 的入口形状；Gemini 裁定 msg_82485b7f7ab7）。
// 装配层：读世界维度表、命名 struct、state-owners、规则表登记 registry.json 及其登记的全部规则表、存档排除表，读源码清单、取摘要能力，
// 交 mountKernel 组装、核对并建 engine 与 state、日志簿；再由宿主 router 取路由能力挂 menu 与存档两路（S1-3b），并挂浏览器菜单前端的静态路由（S1-4 mountClient）。本文件不写状态。
// 读文件只在装配层（本文件），kernel 内的规则零件不读世界文件；不引任何归档文件。
// saveSlot / loadSlot / replay_apply 是进程内的存读档薄壳（saveSlot 调 kernel 的 writeSlot，loadSlot 调 readSlot，replay_apply 经 mountKernel 复演）；玩家经 menu 路由存读档时由 menu-entry 调同一 kernel 函数。

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { mountKernel, slotReader } from './rules/load/mount.mjs';
import { mergeOwners, shardDirOf } from './rules/load/registry-shards.mjs';
import { createDigestCap } from './textcore/digest.mjs';
import { writeSlot, mountSaveRoutes } from './kernel/save.mjs';
import { readSlot } from './kernel/load/save.mjs';
import { createRouterCaps } from './rules/transport/router-caps.mjs';
import { mountMenuEntry } from './rules/transport/menu-entry.mjs';
import { mountClient } from './rules/transport/client-route.mjs';
import { DOMAINS } from './rules/load/domains.mjs';

const REPO = new URL('../', import.meta.url);
const WORLD_ONTOLOGY = new URL('world/ontology/', REPO);
const DEFAULT_SAVE_ROOT = new URL('saves/', REPO);

// 维度表目录里除下划线开头的元表外都是实体表；文件名即 kind（加载器按 E-DIM-SCHEMA-KIND 核）。排序只为确定性。
function readDimensionDocs() {
  const dir = new URL('dimensions/', WORLD_ONTOLOGY);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .sort()
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
}

/** 动作目录文件（world/actions/*.json，卷九 §2.2），按文件名排序只为确定性。 */
function readActionDocs() {
  const dir = new URL('../actions/', WORLD_ONTOLOGY);
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
}

/**
 * state-owners 声明表（卷二 :57）= 主文件与 state-owners.d/ 下分片按文件名次序的合并结果（S2-SH；合并规则在 rules/load/registry-shards.mjs）。
 * 合并在装配层一次完成，结果进 doc_data；读档复演用存档里的这一份，不再读分片目录。
 */
function readOwners() {
  const rel = (/** @type {URL} */ u) => u.href.slice(REPO.href.length);
  const main = new URL('state-owners.json', WORLD_ONTOLOGY);
  const dir = new URL(`${shardDirOf(rel(main))}/`, REPO);
  const names = existsSync(dir) ? readdirSync(dir).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)) : [];
  const shards = names.map((n) => ({ file: rel(new URL(n, dir)), doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return mergeOwners({ file: rel(main), doc: JSON.parse(readFileSync(main, 'utf8')) }, shards).doc;
}

/**
 * 世界数据原文（即存档的 doc_data 副本，卷二十七 :543、:547）：规则表按 registry.json 每行的 file 逐个读（不点名表），按登记 code 收进 tableDocs；组装与核对在 rules/load/registry.mjs#loadWorld。
 * 离线烘焙工具 tools/bake/build-grid.mjs 也经它读同一份世界数据（S2-G4a），不另抄读法。
 */
export function readWorld() {
  const json = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(f, WORLD_ONTOLOGY), 'utf8'));
  const rulesDir = new URL('../rules/', WORLD_ONTOLOGY);
  const registryRows = JSON.parse(readFileSync(new URL('registry.json', rulesDir), 'utf8')).rows;
  const tableDocs = Object.fromEntries(registryRows.map((/** @type {{code: string, file: string}} */ r) => [r.code, JSON.parse(readFileSync(new URL(r.file, rulesDir), 'utf8'))]));
  return {
    dimensionDocs: readDimensionDocs(),
    namedStructsDoc: json('named-structs.json'),
    owners: readOwners(),
    registryRows,
    tableDocs,
    digestExclude: json('../rules/tables/digest-exclude.json').paths,
    primitivesDoc: json('primitives.json'),
    // 词表族（能力族条目的 dimKey 等，bodyView 读；S1-2b）。
    vocabDoc: json('dimensions/_vocab.json'),
    // 单位表（日与分钟的换算等，rules/lifecycle/terminate.mjs 写终止标记的日时读；S2-0a）。
    unitsDoc: json('dimensions/_units.json'),
    // 采样表（normal 分位数表与 exp 表，rules/gen/sample.mjs 读、mount 装入时核摘要；S1-3c）。
    distributionsDoc: json('dimensions/_distributions.json'),
    // 上下行 wire schema 的唯一数据源（卷二 :983；S1-3b），随 doc_data 进存档，读档复演同用存档里的一份。
    wire: json('../schema/wire-v1.json'),
    // 效果族表与动作目录（卷二 §3.9、卷九 §2.2；S1-3a）。
    effectsDoc: json('dimensions/_effects.json'),
    actionDocs: readActionDocs(),
  };
}

/** 浏览器菜单前端的静态白名单（world/display/client-route.json，S1-4；显示配置，不进 doc_data）。 */
function readClientRoute() {
  return JSON.parse(readFileSync(new URL('world/display/client-route.json', REPO), 'utf8'));
}

/**
 * 静态路由的读能力（S1-4 主会话补问甲：读盘只在装配层）：仓库相对路径 → 字节；只读不判白名单（白名单映射在 client-route.mjs），
 * 路径解析到仓库之外、不是已有文件或读盘出错回 null。
 * @param {string} relPath @returns {Uint8Array | null}
 */
function readRepoFile(relPath) {
  const url = new URL(relPath, REPO);
  if (!url.href.startsWith(REPO.href)) return null;
  // 读盘两步任一出错（不存在、路径中段是文件的 ENOTDIR、权限等）都按「没有这个文件」回 null，不让静态请求打崩宿主（S1-4 审卡第一轮必须改 1）。
  try {
    return statSync(url).isFile() ? readFileSync(url) : null;
  } catch {
    return null;
  }
}

/** 目录下全部 .mjs 的 URL（递归，按名字排序只为确定性）。 @param {URL} dir @returns {URL[]} */
function mjsUnder(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((d) => (d.isDirectory() ? mjsUnder(new URL(`${d.name}/`, dir)) : d.name.endsWith('.mjs') ? [new URL(d.name, dir)] : []));
}

/** 源码清单（engineRulesDigest 用，卷二十七 :544）：kernel/files.json 登记的内核文件 ∪ server-plugin/rules 下全部 .mjs，按仓库相对路径排序。 */
function readSources() {
  const kernel = JSON.parse(readFileSync(new URL('server-plugin/kernel/files.json', REPO), 'utf8'));
  const rules = mjsUnder(new URL('server-plugin/rules/', REPO)).map((u) => u.href.slice(REPO.href.length));
  return [...kernel, ...rules].sort().map((path) => ({ path, text: readFileSync(new URL(path, REPO), 'utf8') }));
}

/**
 * 存档根目录归一（唯一一处）：路径字串经 pathToFileURL 转 file: URL，URL 照用；两者都确保以 / 结尾。kernel 只收 URL。
 * @param {string | URL | undefined} root @returns {URL}
 */
function saveRootOf(root) {
  const url = root === undefined ? DEFAULT_SAVE_ROOT : typeof root === 'string' ? pathToFileURL(root) : new URL(root.href);
  return url.href.endsWith('/') ? url : new URL(`${url.href}/`);
}

// 区域足迹烘焙产物（S2-G4a，主会话 Q1 甲：离线烘成随仓库提交，不进 doc_data；由 tools/bake/build-grid.mjs 重建）。
// 每个格空间一份 world/bake/grid-w<w>.json（12-06 盲审 Q2-7 起可多份），按 w 升序交出；与世界数据格空间是否一一对应由 region-bake.mjs#bakeRegions 核。
const BAKE_DIR = new URL('world/bake/', REPO);
const BAKE_GRID_FILE = /^grid-w(0|[1-9][0-9]*)\.json$/;

/** 烘焙产物（caps.bakes）：一份格空间产物都没有即不给该项，由 mountKernel 的启动断言拒开局（E-DIM-STRUCT-FIELD），提示重建。 @returns {{grid?: unknown[]}} */
function readBakes() {
  const names = existsSync(BAKE_DIR) ? readdirSync(BAKE_DIR).filter((n) => BAKE_GRID_FILE.test(n)) : [];
  const w = (/** @type {string} */ n) => Number(String(BAKE_GRID_FILE.exec(n)?.[1]));
  names.sort((a, b) => w(a) - w(b));
  return names.length === 0 ? {} : { grid: names.map((n) => JSON.parse(readFileSync(new URL(n, BAKE_DIR), 'utf8'))) };
}

/**
 * 装配层注入 kernel 的能力：摘要能力、存档根目录（可覆盖，路径字串或 file: URL）、源码清单、修正来源、烘焙产物（caps.bakes.grid，S2-G4a）。
 * 修正来源：各域 manifest 的 modifierSources 按 DOMAINS 次序收齐（S2-N1 状态档修正，卷二十一 R21-1.3；卷二 :1386 的其余来源由其域登记，不在装配层手列）；不交 unitOfPath（S1 分片全为整片，卷二十七 :553）。
 * @param {{saveRoot?: string | URL}} opts
 */
function capsOf(opts) {
  return { digestCap: createDigestCap(), saveRoot: saveRootOf(opts.saveRoot), sources: readSources(), modifierSources: Object.freeze(DOMAINS.flatMap((d) => d.modifierSources || [])), bakes: readBakes() };
}

/**
 * SillyTavern 服务端插件入口（卷二 :1033 init(router)；主会话裁定 Q2：init(router, opts)）：装配 engine、初始 state 与日志簿，
 * 由宿主 router 取路由能力，挂 menu 路由（mountMenuEntry）与 save_export、save_import 两路（mountSaveRoutes），再挂浏览器菜单前端的静态路由（mountClient）。三路都读同一个可变会话（session.world，读档复演换局即改它）。返回开局的这一局。
 * @param {any} router 宿主交入的 express Router（必传，卷二:1033）
 * @param {{saveRoot?: string | URL}} [opts] saveRoot 覆盖默认存档根目录（仓库 saves/）
 */
export async function init(router, opts = {}) {
  const caps = capsOf(opts);
  const world = mountKernel(readWorld(), caps);
  const { requestCap, replyCap } = createRouterCaps(router);
  // 会话：装配层只建这一个可变对象；menu 路由读档换局时改它的 world，存档两路经 getter 每次请求读它当前这一局的 engine。
  const session = { world, caps };
  mountMenuEntry(requestCap, replyCap, session);
  mountSaveRoutes(requestCap, replyCap, { get engine() { return session.world.engine; } });
  mountClient(router, readClientRoute(), readRepoFile);
  return world;
}

/** 存槽（薄壳）。 @param {{engine: any, state: any, logBook: any}} world @param {number} [slot] */
export function saveSlot(world, slot = 0) {
  return writeSlot(world.engine, world, slot);
}

/**
 * 读档（薄壳，不复演、不装配整局）：比当前程序与世界数据的两个指纹；整局装配只在 replay_apply 做一次。
 * @param {{slot: number}} manifest @param {{saveRoot?: string | URL}} [opts]
 */
export function loadSlot(manifest, opts = {}) {
  const caps = capsOf(opts);
  return { ...readSlot(slotReader(readWorld(), caps), manifest.slot), caps };
}

/**
 * 读档复演（薄壳）：由存档的 doc_data 装配 engine（卷二十七 :543 世界只读自己的副本）并复演（:740），返回与 init 同形（可接着玩）另带 saveDigest。
 * @param {any} loaded loadSlot 的结果
 */
export function replay_apply(loaded) {
  return mountKernel(loaded.docData, loaded.caps, loaded);
}
