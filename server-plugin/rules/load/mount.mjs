// 内核装配（卷二 :608、:859、:1033；state-owners.json assembly.calls 的 mountKernel）：
// 先核装配层注入的能力（assertCaps，启动强断言唯一一处），再按登记组装世界数据（registry.mjs#loadWorld），
// 建 engine（路径句柄 P、host、存档布局、原语目录、依赖闭包、修正来源、推进钩子、摘要能力与两个指纹）与 state、日志簿，
// 返回 {engine, state, logBook, submitProposal, advance, save, opening, views}（S1-1 卡 B2、卡 C；opening 为 openingOf 的薄闭包，S1-2a；act、menu 为动作入口与菜单投影的薄闭包，S1-3a；views 为 S1-2b 的物种、身体、尸体只读入口）。给了 resume（readSlot 的结果）即由 replayApply 复演得 state 与日志簿，另带 saveDigest。
// 本文件不读盘（rules 层不许引 node:fs，world 数据由装配层 index.mjs 读入后传入），状态只经登记写者的初始化函数在一笔事务里建，或经复演重建。
import { loadWorld, checkMaterials, ruleValue } from './registry.mjs';
import { bakeFootprints, footprintsDigest, checkFootprints, checkBuildingRegions } from '../place/footprint.mjs';
import { checkRouteSeasons } from '../travel/routes.mjs';
import { bakeRegions, regionsDigest } from '../place/region-bake.mjs';
import { bakeHeightfield, heightfieldDigest, groundStoreyAt, checkWorldSeed } from '../place/heightfield.mjs';
import { makePathHandles } from '../../kernel/handles.mjs';
import { installNamedStructs } from '../../kernel/named-structs.mjs';
import { buildState, submitProposal, submitIntent, runTransaction } from '../../kernel/transaction.mjs';
import { advance, advanceRequest, initClock } from '../../kernel/scheduler.mjs';
import { createLogBook, tickEnd, docOf, writeSlot, dataPacksDigestOf, engineRulesDigestOf } from '../../kernel/save.mjs';
import { replayApply } from '../../kernel/load/save.mjs';
import { closeInputs, installMemoConstants } from '../../kernel/memo.mjs';
import { vocabIndexOf } from './rx-compile.mjs';
import { DIM_DECL } from '../../kernel/dimensions.mjs';
import { clone, deepFreeze, installByteConstants } from '../../kernel/bytes.mjs';
import { KernelError } from '../../kernel/errors.mjs';
import { installFixedConstants, installExpTable, installDetTables } from '../../kernel/det-math.mjs';
import { checkBodyPlans } from '../body/body-plan.mjs';
import { speciesView } from '../body/species.mjs';
import { bodyView, compileLife } from '../body/body.mjs';
import { carcassOf } from '../body/carcass.mjs';
import { holdsCore } from '../body/core.mjs';
import { awake } from '../body/action-capacity.mjs';
import { runGenesis, runOpening, runOpeningPolity, openingOf } from '../gen/worldgen-writeback.mjs';
import { openStocks } from '../place/resource-field.mjs';
import { bakePlaceTree, placeTreeDigest } from '../bake/place-tree.mjs';
import { checkTerminationTables, destroyEntity, instantiateEntity } from '../lifecycle/terminate.mjs';
import { checkRecordCoverage } from '../lifecycle/records.mjs';
import { DOMAINS } from './domains.mjs';
import { assembleInterruptWriters, assemblePrimitiveWriters } from './primitive-writers.mjs';
import { checkLedgerTables, conservationCheck } from '../economy/ledger-check.mjs';
import { accountsOf, balance } from '../economy/ledger.mjs';
import { checkHoldingKinds, checkOutfitTables } from '../social/holding-check.mjs';
import { controlledByPlayer } from '../social/control.mjs';
import { loadActions, menuOf } from '../act/catalog.mjs';
import { resolveIntent } from '../act/resolve.mjs';
import { activityTie } from '../act/activity-order.mjs';
import { cancelWakes, decide, decidersAt, nextDecisionAt, wakeMinds } from '../act/mind.mjs';
import { compileWeather } from '../time_env/env.mjs';
import { compileNeeds, NEED_SUBJECTS_DECL } from '../status/need.mjs';
import { OWN_STATUS_DECL } from '../status/status.mjs';
import { compileIntake } from '../body/edible.mjs';
import { metabolismOf, compileMetabolism } from '../body/metabolism.mjs';
import { checkSimTiers } from '../sim/sim-tiers.mjs';
import { bakeResidents, residentsDigest, residentsView, residentGapsOf } from '../gen/residents.mjs';
import { checkSkillTable, skillValue } from '../skill/skill.mjs';
import { checkRecipeTable } from '../item/craft.mjs';

// 各域装配登记按 domains.mjs 的次序收齐（S2-SH 草案 §3）：一个字段名收一张冻结表。
const collect = (/** @type {'terminationCleanups' | 'terminationTriggers' | 'instantiators' | 'advanceHooks' | 'cadenceHooks' | 'primitiveWriters' | 'placedHandlers' | 'materializers' | 'successionOrders' | 'interruptWriters' | 'awayHandlers' | 'handedHandlers'} */ field) => Object.freeze(DOMAINS.flatMap((d) => d[field] || []));
// 终止清理函数的登记项（卷二 :561；各系统模块经 registerTerminationCleanup 产出、在其域 manifest 收齐）。
const TERMINATION_CLEANUPS = collect('terminationCleanups');
// 终止发起方的登记项（草案 §4.1；各系统模块经 registerTerminationTrigger 产出，destroy 原语按 systems.*.terminationTrigger 路由）。
const TERMINATION_TRIGGERS = collect('terminationTriggers');
// 建档实例化的登记项（S1-3c 草案 §5；各系统模块经 registerInstantiator 产出，create 原语按 systems.*.instantiate 路由）。
const INSTANTIATORS = collect('instantiators');
// 推进钩子（各域 manifest 的 advanceHooks）。
const ADVANCE_HOOKS = collect('advanceHooks');
// 节拍钩子的登记项（S2-N1；卷二十 :505–:506 钩子节拍：各系统模块导出 {handlerRef, handler}，按 state-owners systems.*.cadenceHook 装成 engine.cadenceHooks）。
const CADENCE_HOOKS = collect('cadenceHooks');
// systems.*.cadenceHook 的字段（S2-N1 登记形状）：handler 函数引用、cadence 取哪张规则表的哪个键（分钟数）、phaseOffset 相位（分钟）、sortKey 同刻次序。
const CADENCE = Object.freeze({ field: 'cadenceHook', handler: 'handler', table: 'cadenceTable', key: 'cadenceKey', phaseOffset: 'phaseOffset', sortKey: 'sortKey' });
// 原语写者的登记项（S2-L 草案 §3 R0；各系统模块经 registerPrimitiveWriter 产出，装配期按 systems.*.primitiveWriter 装成 op → 函数 表挂 engine.primitiveWriters）。
const PRIMITIVE_WRITERS = collect('primitiveWriters');
// 落位通知与物化阶段函数的登记项（S2-A1；placeSubject 按 systems.*.placed 路由、requireMaterialized 按 gstage 行 generator 认函数）。
const PLACED_HANDLERS = collect('placedHandlers');
const MATERIALIZERS = collect('materializers');
// 候补顺序提供入口的登记项（S2-N1；卷十八 R18-1.8 :524，各系统模块经 registerSuccessionOrder 产出，处置 ho_succeed 按种类行 succeedBy 认来源）。
const SUCCESSION_ORDERS = collect('successionOrders');
// 协议入口注入（kernel/transaction.mjs HANDLERS.destroy、HANDLERS.create 调 engine.lifecycle.*；内核不 import 规则层，与 engine.advance 同一做法）。
const LIFECYCLE = Object.freeze({ destroy: destroyEntity, instantiate: instantiateEntity });

// 装配层注入能力的形状（启动强断言；S1-1c 派卡「主会话已定」第 1–3 条）：一张「字段 → 要求 → 判定」表，assertCaps 循环判。
// unitOfPath 可缺省（卷二十七 :553 只在分片表用到按单元分片时才须有；缺时由 checkShards 同一判定报 E-SAVE-SHARD-UNCOVERED）。
/** @type {ReadonlyArray<readonly [string, string, (v: unknown) => boolean]>} */
const CAPS_SHAPE = Object.freeze([
  ['saveRoot', 'a file: URL ending with /', (v) => v instanceof URL && v.protocol === 'file:' && v.href.endsWith('/')],
  ['digestCap', 'an object whose sha256Hex is a function', (v) => v !== null && typeof v === 'object' && 'sha256Hex' in v && typeof v.sha256Hex === 'function'],
  ['sources', 'a non-empty array of {path: non-empty string, text: string}', (v) => Array.isArray(v) && v.length > 0
    && v.every((x) => x !== null && typeof x === 'object' && typeof x.path === 'string' && x.path !== '' && typeof x.text === 'string')],
  ['modifierSources', 'an array of functions', (v) => Array.isArray(v) && v.every((x) => typeof x === 'function')],
  ['unitOfPath', 'undefined or a function', (v) => v === undefined || typeof v === 'function'],
  ['verifyBake', 'undefined or a boolean', (v) => v === undefined || typeof v === 'boolean'],
  // 烘焙产物（S2-G4a 主会话 Q1 甲、李白裁甲：必填）：区域足迹 world/bake/grid-w<w>.json（每个格空间一份，Q2-7），由 node tools/bake/build-grid.mjs 重建；内容由 rules/place/region-bake.mjs 核。
  ['bakes', 'an object whose grid is the region bake object or an array of them, one per grid space (world/bake/grid-w<w>.json; rebuild with node tools/bake/build-grid.mjs)', (v) => v !== null && typeof v === 'object' && 'grid' in v && v.grid !== null && typeof v.grid === 'object'],
]);

/** 启动断言（唯一一处，建 engine 之前）：caps 逐字段按 CAPS_SHAPE 判，不合即 E-DIM-STRUCT-FIELD，消息带字段名。 @param {unknown} caps */
function assertCaps(caps) {
  const c = caps !== null && typeof caps === 'object' ? caps : {};
  for (const [name, want, ok] of CAPS_SHAPE) {
    if (!ok(Reflect.get(c, name))) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `mountKernel: caps.${name} must be ${want}`);
  }
}

// 依赖声明（卷二 :509–:513）：各模块导出的冻结常量在此收齐，装配期交 memo.mjs#closeInputs 算一次闭包挂 engine.inputs。
const INPUT_DECLS = Object.freeze([DIM_DECL, NEED_SUBJECTS_DECL, OWN_STATUS_DECL]);

// 本卡只实现整片一个文件的分片方式（卷二十七 :553 part_single；族 partition 见卷二十七 :130）。后续加分片方式时同改本处与 kernel/save.mjs。
const SUPPORTED_PARTITION = 'part_single';

/**
 * rules.kernelConstants（已按登记声明核过的键值）交 det-math#installFixedConstants 的形状：四条定点常数与 fixedLn 的算法常数（卷二 §3.3 :1335–:1339）；
 * 取值与缺值由 installFixedConstants 自己核（非正整数即抛），这里只按其参数形状转交，不给缺省。
 * @param {Readonly<Record<string, unknown>>} kc
 */
export function fixedConstantsOf(kc) {
  const opt = (/** @type {string} */ k) => (kc[k] === undefined ? undefined : Number(kc[k]));
  return {
    BASE: Number(kc.BASE), SCALE: Number(kc.SCALE), PERMILLE: Number(kc.PERMILLE), BPS: Number(kc.BPS),
    fixedLnWorkExponent: opt('fixedLnWorkExponent'), fixedLnInputExponent: opt('fixedLnInputExponent'), fixedLnSeriesTerms: opt('fixedLnSeriesTerms'),
    LN2: kc.LN2 === undefined ? undefined : String(kc.LN2),
  };
}

// _distributions.json 的摘要口径（该文件 note：sha256 对 values.map(String).join(',') 的 UTF-8 字节；离线由 tools/gen-det-tables.mjs 生成冻结）。
const DIST_SHA_JOIN = ',';
// det-math 查表所在规则表与键（卷二十七 §2.2 :171）。
const DET_NUMERIC = 'detNumeric';
const FN_TABLES = 'fnTables';
const UTF8 = 'utf8';

/**
 * 采样表装入（卷二 §1.10 :331 normalQuantile 带 sha256、:332 expTable）：分位数表摘要与文件所记不符即 E-DIM-STRUCT-FIELD；exp 表交 det-math#installExpTable（它核形状）。
 * @param {{sha256Hex: (data: string, encoding: 'utf8') => string}} digestCap @param {unknown} doc
 */
function installDistributions(digestCap, doc) {
  const q = Object(Object(doc).normalQuantile);
  const ok = Array.isArray(q.values) && typeof q.sha256 === 'string' && digestCap.sha256Hex(q.values.map(String).join(DIST_SHA_JOIN), UTF8) === q.sha256;
  if (!ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, '_distributions.json normalQuantile: values do not match the recorded sha256');
  installExpTable(Object(doc).expTable);
}

/**
 * 分片表覆盖核对（卷二十七 :556，一处判）：逻辑文档的每一部分须恰有一行、方式为本卡实现的那一种，表里也不许有文档外的部分；
 * 不合即 E-SAVE-SHARD-UNCOVERED（出现未实现的方式同此，不逐种分支；按单元分片还须注入 caps.unitOfPath，卷二十七 :553，未实现前一并按未覆盖报）。
 * @param {unknown} shards rules.saveLayout.shards（登记类型 map，装配期已按声明核过） @param {string[]} parts 逻辑文档的部分名
 */
function checkShards(shards, parts) {
  const rows = new Map(Object.entries(Object(shards)));
  const covered = parts.every((p) => rows.get(p) === SUPPORTED_PARTITION) && [...rows.keys()].every((p) => parts.includes(p));
  if (!covered) throw new KernelError('E-SAVE-SHARD-UNCOVERED', {}, 'rules.saveLayout.shards must map every docpart to a supported partition (by-unit partitions also need caps.unitOfPath)');
}

/**
 * 节拍钩子装配（S2-N1；卷二十 :505–:506）：state-owners systems.*.cadenceHook 每行认一个已登记的函数（handlerRef 相同），节拍分钟数取所指规则表键（须正整数）、
 * 相位须整数；按 (sortKey, 系统名) 排序，冻结成 [{key, fn, cadence, phaseOffset}]。登记行找不到函数、函数没有登记行、取值不合即 E-DIM-STRUCT-FIELD / E-DIM-DOMAIN-RANGE。
 * @param {unknown} owners state-owners 合并结果 @param {Parameters<typeof ruleValue>[0]} docData @param {ReadonlyArray<unknown>} entries 各域导出的登记项
 */
function assembleCadenceHooks(owners, docData, entries) {
  const systems = Object(Object(owners).systems);
  const rows = Object.keys(systems).filter((k) => Object(systems[k])[CADENCE.field] !== undefined).map((k) => ({ key: k, row: Object(Object(systems[k])[CADENCE.field]) }));
  const used = new Set();
  const out = rows.map(({ key, row }) => {
    const hit = Object(entries.find((e) => Object(e).handlerRef === row[CADENCE.handler]));
    if (typeof hit.handler !== 'function') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `systems.${key}.${CADENCE.field}: handler ${String(row[CADENCE.handler])} is not exported by any domain manifest`);
    used.add(hit);
    const cadence = ruleValue(docData, String(row[CADENCE.table]), String(row[CADENCE.key]));
    const phaseOffset = row[CADENCE.phaseOffset];
    if (!Number.isInteger(cadence) || Number(cadence) < 1 || !Number.isInteger(phaseOffset)) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `systems.${key}.${CADENCE.field}: cadence must be an integer >= 1 and phaseOffset an integer`);
    return { key, sortKey: Number(row[CADENCE.sortKey]), fn: hit.handler, cadence: Number(cadence), phaseOffset: Number(phaseOffset) };
  });
  if (entries.some((e) => !used.has(e))) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'a cadence hook is exported but no systems.*.cadenceHook registers it');
  out.sort((a, b) => a.sortKey - b.sortKey || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return Object.freeze(out.map(({ key, fn, cadence, phaseOffset }) => Object.freeze({ key, fn, cadence, phaseOffset })));
}

/**
 * 新开一局（卷十 R10-1.2、R10-11.4、R10-12.7）：世界创建事务由登记写者建 state（genesisMinute 先于时钟），紧接开局一步一笔事务；任一被拒即抛。
 * 开局一步这一笔里先 runOpening（openingMinute 与 gen.open），再 runOpeningPolity（统治边、组织公库、法阵；卷八 R8-18.9 gstage_polity，S2-TP1），
 * 最后 openStocks（存量单元开户装满，ALIVE-1 PR-A）；任一步被拒整笔回滚。
 * @param {Parameters<typeof runOpeningPolity>[0] & Parameters<typeof openStocks>[0]} engine @returns {ReturnType<typeof buildState>}
 */
function openWorld(engine) {
  const fresh = buildState(engine, [runGenesis, initClock]);
  const r = runTransaction(engine, fresh, (tx) => {
    const opened = { ...runOpening(engine, fresh, tx), ...runOpeningPolity(engine, fresh, tx) };
    openStocks(engine, fresh, tx);
    return opened;
  });
  if (!r.ok) throw new KernelError(String(r.code), {}, 'opening step rejected');
  return fresh;
}

/** 本文件从 owners（state-owners 合并结果）取的字段。 @typedef {{stateKeys?: Record<string, unknown>, pathTypes?: Parameters<typeof makePathHandles>[0], keyKinds?: Parameters<typeof makePathHandles>[1], textPaths?: Parameters<typeof makePathHandles>[2]}} WorldOwners */
/** 本文件另从世界数据原文取的各文档。 @typedef {{namedStructsDoc: Parameters<typeof installNamedStructs>[0], owners: WorldOwners, digestExclude: ReadonlyArray<string>, primitivesDoc: {primitives: ReadonlyArray<{op: string}>}, distributionsDoc?: unknown, actionDocs?: unknown}} WorldDocParts */
/** 装配层读入的世界数据原文：registry.mjs#loadWorld 与 place/footprint.mjs#bakeFootprints 所收的形状，加本文件取用的各文档。 @typedef {Parameters<typeof loadWorld>[0] & Parameters<typeof bakeFootprints>[1] & WorldDocParts} WorldDoc */

/**
 * 装配层注入的能力（mountKernel 与 slotReader 共用；各字段见 mountKernel）。
 * @typedef {{digestCap: {sha256Hex: (data: string, encoding: 'utf8' | 'base64') => string}, saveRoot: URL, sources: Array<{path: string, text: string}>,
 *   modifierSources: ReadonlyArray<Function>, unitOfPath?: Function, verifyBake?: boolean, bakes?: {grid?: unknown}}} MountCaps
 */

/**
 * 存档槽位读写用到的 engine 字段（kernel/save.mjs、kernel/load/save.mjs 读）：host、saveLayout、摘要能力、存档根目录与两个指纹。
 * mountKernel 与 slotReader 共用这一处，两边的指纹必同算法。
 * @param {ReturnType<typeof loadWorld>['rules']} rules @param {unknown} docData @param {MountCaps} caps
 */
function slotFields(rules, docData, caps) {
  const { digestCap, saveRoot, sources } = caps;
  return {
    host: rules.host, saveLayout: rules.saveLayout, digestCap, saveRoot,
    engineRulesDigest: engineRulesDigestOf({ digestCap }, sources),
    dataPacksDigest: dataPacksDigestOf({ digestCap }, docData),
  };
}

/**
 * 读槽位清单用的轻量 engine（loadSlot 用）：核 caps、按登记核世界数据并算两个指纹，不建烘焙层、不开局；复演由 mountKernel 装配。
 * @param {WorldDoc} raw 当前程序的世界数据原文 @param {MountCaps} caps
 */
export function slotReader(raw, caps) {
  assertCaps(caps);
  return Object.freeze(slotFields(loadWorld(raw).rules, raw, caps));
}

/**
 * @template {WorldDoc} D 调用方给的世界数据形状（装配层带 wire 等本文件不读的文档，原样随 engine.docData 带出）
 * @param {D} raw 装配层读入的世界数据原文（形状见 registry.mjs#loadWorld）；整份即存档的世界数据副本 doc_data（卷二十七 :543、:547）
 * @param {MountCaps} caps
 *   装配层注入：摘要能力（卷二 :1060）、存档根目录、源码清单（engineRulesDigest 用）、修正来源（可为空数组）、路径→模拟单元映射（可缺省）、烘焙层两次构建核对开关（可缺省）、烘焙产物（S2-G4a：运行期必填，缺即由 assertCaps 拒；类型上写可缺省，是为让未带它的旧调用方在 tsc 下仍可编译、在运行期被拒）
 * @param {Parameters<typeof replayApply>[1]} [resume] readSlot 的结果：给了即复演（卷二十七 :740）代替开局建 state
 */
export function mountKernel(raw, caps, resume) {
  assertCaps(caps);
  const docData = clone(raw);
  const { registry, rules } = loadWorld(docData);
  deepFreeze(docData); // 加载完即深冻结（SLIM-1A），世界数据只读由运行期保证，不靠约定；要改须先拷贝
  // 定点常数（rules.kernelConstants）装入 det-math，规则层的定点运算由此取标度（S1-2b）。
  installFixedConstants(fixedConstantsOf(rules.kernelConstants));
  // 材料组成（卷三乙 I-5 :920）：份额按定点核，紧接常数装入、先于烘焙；坏数据开局即拒，复演同核。
  checkMaterials(registry.tables, docData);
  // 字节常数（base64、UTF-8 编解码与导入长度计量用，卷二 :1047）同表装入 kernel/bytes.mjs（S1-3b 导入存档用）。
  installByteConstants(rules.kernelConstants);
  // 缓存容量（memoMaxCells，工程容量参数）装入 kernel/memo.mjs；装入后对所有缓存记录生效（含装入前建好的）。
  installMemoConstants(rules.kernelConstants);
  const { namedStructsDoc, owners, digestExclude, primitivesDoc, vocabDoc } = docData;
  const structs = installNamedStructs(namedStructsDoc);
  // 顶层状态键的登记表（state-owners.json 的 stateKeys，卷二 §2.7 :580）；内核按它判 writePath 的顶层键是否已声明。
  const stateKeys = Object.freeze({ ...(owners && owners.stateKeys ? owners.stateKeys : {}) });
  // 路径句柄 P：按 pathTypes / keyKinds / textPaths 在加载期生成，规则层只能经 engine.P 得到读写路径（卷二 §2.6 :536）。
  const P = makePathHandles(owners.pathTypes || {}, owners.keyKinds || {}, owners.textPaths || [], Number(ruleValue(docData, 'kernelConstants', 'memoMaxCells')));
  // 规则表 host（推进步长 :190、槽位数 :191 等）与 saveLayout（快照间隔、保留数、封段条数、分片表、布局名）已由 loadWorld 按登记声明逐键核。
  const { saveLayout } = rules;
  const primitives = new Map(primitivesDoc.primitives.map((p) => [p.op, p]));
  const { digestCap, modifierSources, unitOfPath, verifyBake, bakes } = caps;
  // 采样表（卷二 §1.10 :331–:332）：世界数据带了 _distributions.json 即核分位数表摘要、装入 exp 表；没带时采样（rules/gen/sample.mjs）用到即报错。
  if (docData.distributionsDoc !== undefined) installDistributions(digestCap, docData.distributionsDoc);
  // 烘焙层（卷二十七 R27-4.13、R27-5.9）：由 doc_data 纯函数建出，挂 engine.bake，不进 state 与 doc_*；开局与读档复演同样从空重建。
  // det-math 查表（卷二十七 §2.2 :171 rules.detNumeric.fnTables）装入：卷五 bearingView 的 atan 用（S2-P）。
  installDetTables(ruleValue(docData, DET_NUMERIC, FN_TABLES));
  const placeTree = bakePlaceTree(registry);
  // 建筑足迹（卷五 §4.1 规则 11；S2-P）：同 place-tree 挂烘焙层，verifyBake 时比两次构建的摘要。
  // 单元 → 手写居民索引（S2-A1）：同挂烘焙层，verifyBake 时比两次构建的摘要。
  // 区域足迹（卷五 §4.1 规则 10、12、13；S2-G4a）：读离线产物、核输入摘要（不符即拒开局 E-REPLAY-DIVERGE {bake: 'grid'}），建只读索引；产物全量重算比对在 build-grid.mjs --check。
  // 两段：先出划分用足迹（落层不读地表，只供区域划分的所占区格与兄弟相交核对），区域与高度场建好后再按锚点列地表层号落层（S2-G4b1 修改轮二，卷五 :496）。
  const planFootprints = bakeFootprints(registry, docData, placeTree, null);
  // 建筑之间的兄弟相交（卷五 §4.1 规则 3）先于区域烘焙核：建筑所占区格是区域划分输入的一部分，建筑数据坏时先报足迹码，不先报产物失配。
  checkFootprints({ bake: { footprints: planFootprints, placeTree } });
  // caps.bakes.grid 的形态只在这里规整成数组（一份产物即只有一个格空间）；bakeRegions 只收数组。
  const gridDocs = [Object(bakes).grid].flat();
  const regions = bakeRegions(registry, docData, placeTree, digestCap, gridDocs, planFootprints);
  // 高度场与区格地形类（卷五 §4.3 规则 8、9；S2-G4b1）：控制点、行信息与地形类判据挂烘焙层，加载期核 cellclass 兜底；与世界种子有关的部分按需求值、备忘挂在它上面。
  const heightfield = bakeHeightfield(registry, docData, placeTree, regions);
  const ground = { docData, digestCap, bake: { placeTree, regions, heightfield } };
  const groundOf = (/** @type {import('../place/footprint.mjs').Cell} */ a) => groundStoreyAt(ground, a);
  const footprints = bakeFootprints(registry, docData, placeTree, groundOf);
  // 落层后的足迹与划分用足迹不是同一份（地表层号不同，所占格也不同），须再核一次；engine.bake.footprints 就是这一份，建 engine 后不再重核。
  checkFootprints({ bake: { footprints, placeTree } });
  const bake = Object.freeze({ placeTree, footprints, regions, heightfield, residents: bakeResidents(registry, docData, placeTree) });
  if (verifyBake === true && placeTreeDigest({ digestCap }, bakePlaceTree(registry)) !== placeTreeDigest({ digestCap }, bake.placeTree)) {
    throw new KernelError('E-REPLAY-DIVERGE', { bake: 'place_tree' }, 'baked place tree differs between two builds of the same doc_data');
  }
  if (verifyBake === true && footprintsDigest({ digestCap }, bakeFootprints(registry, docData, placeTree, groundOf)) !== footprintsDigest({ digestCap }, bake.footprints)) {
    throw new KernelError('E-REPLAY-DIVERGE', { bake: 'footprints' }, 'baked footprints differ between two builds of the same doc_data');
  }
  if (verifyBake === true && residentsDigest({ digestCap }, bakeResidents(registry, docData, placeTree)) !== residentsDigest({ digestCap }, bake.residents)) {
    throw new KernelError('E-REPLAY-DIVERGE', { bake: 'residents' }, 'baked residents index differs between two builds of the same doc_data');
  }
  if (verifyBake === true && regionsDigest({ digestCap }, bakeRegions(registry, docData, placeTree, digestCap, gridDocs, planFootprints)) !== regionsDigest({ digestCap }, bake.regions)) {
    throw new KernelError('E-REPLAY-DIVERGE', { bake: 'grid' }, 'baked regions differ between two builds of the same doc_data');
  }
  if (verifyBake === true && heightfieldDigest({ digestCap }, bakeHeightfield(registry, docData, placeTree, regions)) !== heightfieldDigest({ digestCap }, bake.heightfield)) {
    throw new KernelError('E-REPLAY-DIVERGE', { bake: 'heightfield' }, 'baked heightfield differs between two builds of the same doc_data');
  }
  // 动作目录（卷九 §2.2；S1-3a）：加载期编成冻结目录挂 engine.actions；世界数据未带动作目录（actionDocs 缺）即为空，act/menu 调用即拒 E-ACT-UNKNOWN。
  // 规则层原语写者（S2-L R0）：内核 resolve 在内置处理函数表查不到时回落查它；动作目录加载期核可达原语时一并认它。
  const primitiveWriters = assemblePrimitiveWriters(owners, PRIMITIVE_WRITERS);
  const actions = docData.actionDocs === undefined ? null : loadActions({ registry, docData, vocab: vocabDoc, primitives, primitiveWriters });
  // 天气权重式（卷二十 §2.5 weightRX；S2-T2 主会话 Q1 甲）：装配期编一次挂 engine.weather（冻结），编不过即 E-MOD-RX，坏数据开局即拒。
  const weather = compileWeather({ registry, docData, vocab: vocabDoc, bake });
  // 身体需要条目（卷二十一 §4.4；S2-N1）：装配期编一次挂 engine.needs（白名单、溢出链、reserveDaysRX 读集校验，坏数据开局即拒）；节拍钩子装成 engine.cadenceHooks。
  const needs = compileNeeds({ registry, docData, vocab: vocabDoc });
  // 摄入营养读法（卷四 T-4、卷二十一 R21-4.3；S2-HH1）：食性 eats 与 rules.body.intake 各式装配期编一次挂 engine.intake，编不过开局即拒。
  const intake = compileIntake({ registry, docData, vocab: vocabDoc });
  // 成长曲线、阶段表下界与代谢曲线装配期折成定点挂 engine.life、engine.metabolism（ALIVE-1B 提速乙；坏数据开局即拒）。
  const life = compileLife({ docData });
  const metabolism = compileMetabolism({ docData });
  const cadenceHooks = assembleCadenceHooks(owners, docData, CADENCE_HOOKS);
  // 提交后推进由本层注入 engine.advance（transaction 不 import scheduler，免成环）；openStates 记「事务已开」的 state（不嵌套）。
  const engine = Object.freeze({
    registry, structs, modifierSources: Object.freeze([...modifierSources]), unitOfPath, inputs: closeInputs(INPUT_DECLS),
    ...slotFields(rules, docData, caps),
    stateKeys, P, primitives, primitiveWriters, bake, vocab: vocabDoc, vocabIndex: vocabIndexOf(vocabDoc), actions, weather, needs, intake, life, metabolism,
    advanceHooks: ADVANCE_HOOKS, cadenceHooks, terminationCleanups: TERMINATION_CLEANUPS, terminationTriggers: TERMINATION_TRIGGERS, instantiators: INSTANTIATORS, placedHandlers: PLACED_HANDLERS, materializers: MATERIALIZERS, successionOrders: SUCCESSION_ORDERS, interruptWriters: assembleInterruptWriters(owners, collect('interruptWriters')), awayHandlers: collect('awayHandlers'), handedHandlers: collect('handedHandlers'), lifecycle: LIFECYCLE, openStates: new WeakSet(), eventSinks: new WeakMap(),
    advance: (/** @type {object} */ st, /** @type {import('../../kernel/save.mjs').LogBook} */ book, /** @type {number} */ m, /** @type {string | undefined} */ watch, /** @type {import('../../kernel/transaction.mjs').StopWhen | undefined} */ stopWhen) => advance(engine, st, book, m, watch, stopWhen),
    // 行动者此刻能不能自主行动（清醒谓词）：内核在行动者状况的写入前后各问一次，答案变了即打断他手上的活动（kernel/transaction.mjs#acrossChange），由本层注入。
    ableNow: (/** @type {object} */ st, /** @type {string} */ id) => awake(engine, st, id),
    // 同刻到期的活动谁先落账：五段抽取键的散列（总纲 2.6 第 2 条），由本层注入（内核不 import 规则层）。
    tieOrder: (/** @type {object} */ st, /** @type {string} */ subject, /** @type {number} */ minute) => activityTie(engine, st, subject, minute),
    // 持不持长生元核（终止协议、持有清理问它；它读账本，由本层注入免成环）。
    holdsCore: (/** @type {object} */ st, /** @type {string} */ id) => holdsCore(engine, st, id),
    // 意图收窄由本层注入（transaction 不 import 规则层；同 advance 注入），开局与复演同一函数（S1-3a）。
    resolveIntent: (/** @type {object} */ st, /** @type {unknown} */ intent) => resolveIntent(engine, st, intent),
    // 居民自己拿主意（内核只管何时叫谁，不 import 规则层）：何时、谁、做什么都由 rules/act/mind.mjs 定。
    agenda: Object.freeze({
      cancel: (/** @type {object} */ st, /** @type {readonly string[]} */ ids) => cancelWakes(engine, st, ids),
      wake: (/** @type {object} */ st, /** @type {string} */ id, /** @type {number} */ at, /** @type {unknown} */ tx) => wakeMinds(engine, st, [id], at, tx),
      nextAt: (/** @type {object} */ st) => nextDecisionAt(engine, st),
      dueAt: (/** @type {object} */ st, /** @type {number} */ at, /** @type {ReadonlyArray<string>} */ ended) => decidersAt(engine, st, at, ended),
      decide: (/** @type {object} */ st, /** @type {string} */ id, /** @type {number} */ at) => decide(engine, st, id, at),
    }),
    docData, digestExclude: Object.freeze([...digestExclude]),
  });
  // 装配期核身体图与物种的身体配对（卷四 :202、:197、:144；S1-2b），不合即抛，开局与读档同核。
  checkBodyPlans(engine);
  // 装配期核终止协议的登记（S2-0a）：类别行 termination 与未建数据门（主会话裁定 R7）、去留表取值；去留表覆盖核对（卷二 :562 E-TERM-RECORD-UNLISTED）。
  checkTerminationTables(engine);
  checkRecordCoverage(engine);
  // 装配期核账本表（S2-L）：资源种类行、budget 窗口、出身起始钱可解析；坏数据开局即拒。
  checkLedgerTables(engine);
  // 装配期核持有种类表与来历起始物（S2-H）：种类行字段与处置格、端类型映射、原语写入口、起始物资源与放处；坏数据开局即拒。
  checkHoldingKinds(engine);
  checkOutfitTables(engine);
  // 装配期核技能表（卷十四 §2.7；S2-K1a）：权重、来源、同类折算键、类别成员、前置选择器与依赖图无环；坏数据开局即拒。
  checkSkillTable(engine);
  // 装配期核配方表（做工练艺 v1）：全部配方行质量守恒、只用已建读法，坏配方开局即拒。
  checkRecipeTable(engine);
  // 装配期核建筑与区域足迹（卷五 §4.1 规则 3、11；S2-G4a）：建筑须在父区域行足迹内、不与同父区域兄弟相交。
  checkBuildingRegions(engine);
  // 装配期核路网封路季（12-04 盲审 Q1-11）：端点已在天气单元里的封路边，单元须有 seasonScheme。
  checkRouteSeasons(engine);
  // 装配期核模拟分层表（S2-A1；卷二十七 §2.2 加载失败栏）。
  checkSimTiers(engine);
  // 开局：世界创建事务（genesisMinute 与时钟）→ 开局一步事务（openingMinute 与开放范围），都在 0 号快照之前、不进日志输入（卷十 R10-11.4、卷二十七 :742）；
  // 读档：同一 engine 上复演（不按种类分支，只看有无 resume）。
  /** @type {{state: ReturnType<typeof buildState>, logBook: import('../../kernel/save.mjs').LogBook, saveDigest?: string}} */
  const start = resume === undefined ? { state: openWorld(engine), logBook: createLogBook() } : replayApply(engine, resume);
  const { state: built, logBook, saveDigest } = start;
  // 世界种子一致（S2-G4b1 修改轮二）：高度场与建筑足迹按 rules.gen.worldSeed 烘焙，开局与读档复演后核 state 里的种子等于它，不等即拒。
  checkWorldSeed(engine, built);
  // 守恒核对（卷六 §4.1 规则 4、A6-1.2；草案 §4 第 7 行）：开局与读档复演后各核一次，有违例即拒（E-LEDGER-UNBALANCED，违例带进消息）。
  const broken = conservationCheck(engine, built);
  if (broken.length > 0) throw new KernelError('E-LEDGER-UNBALANCED', {}, `ledger conservation broken: ${JSON.stringify(broken)}`);
  // 装配期核分片表覆盖（卷二十七 :556）；开局再拍 0 号快照（读档的快照随日志簿复演带回）。
  checkShards(saveLayout.shards, Object.keys(docOf(engine, built, logBook)));
  if (resume === undefined) tickEnd(engine, built, logBook);
  const live = { engine, state: built, logBook };
  return {
    ...live,
    submitProposal: (/** @type {Parameters<typeof submitProposal>[3]} */ p) => submitProposal(engine, built, logBook, p),
    advance: (/** @type {number} */ m) => advanceRequest(engine, built, logBook, m),
    opening: () => openingOf(engine, built),
    // 动作入口（S1-3a；S1-3b 菜单入口调）：意图作输入条目先记日志，再经 engine.resolveIntent 换成效果原语提案落事务；被拒也留在日志（卷二:545），不写状态。
    act: (/** @type {unknown} */ intent) => submitIntent(engine, built, logBook, intent),
    // 菜单投影（纯读）：subjectId 为空即开局菜单（主会话 11-26 裁定），返回 {affordances, visible}。
    menu: (/** @type {string | null} */ subjectId) => menuOf(engine, built, subjectId),
    save: (/** @type {number} */ slot) => writeSlot(engine, live, slot),
    // 只读入口（卷四 §3.1、:874），绑本局 engine 与 state，供 S1-3 菜单接（S1-2b）。
    views: Object.freeze({
      speciesView: (/** @type {string} */ id) => speciesView(engine, built, id),
      bodyView: (/** @type {string} */ id) => bodyView(engine, built, id),
      // 代谢三率与储备组织质量（卷四 §4.7.2；S2-N1 主会话口径：公开只读）。
      metabolismOf: (/** @type {string} */ id) => metabolismOf(engine, built, id),
      carcassOf: (/** @type {import('../body/carcass.mjs').CarcassArg} */ arg) => carcassOf(engine, built, arg),
      // 持有人名下全部账户（卷六 :354；S2-L 主会话 Q3 乙：只给只读入口，界面归 S1-4）。
      accountsOf: (/** @type {string} */ holderId) => accountsOf(engine, built, holderId),
      // 账户串所指账户的余额（卷六 :354；同上只读）。
      balance: (/** @type {string} */ accountKey) => balance(engine, built, accountKey),
      // 该实体是否由玩家控制（卷九 R9-3.9 有在世的玩家席位边；S2-H 只读）。
      controlledByPlayer: (/** @type {string} */ id) => controlledByPlayer(engine, built, id),
      // 站点的常住居民（S2-A1，主会话问1：只读；站点未做居民安置即 E-GEN-NOT-MATERIALIZED，不写状态）。
      residentsOf: (/** @type {string} */ siteId) => residentsView(engine, built, siteId),
      // 已物化站点里没有位置的常住居民（落位走未建数据门的，S2-A1 问2）。
      residentGapsOf: (/** @type {string} */ siteId) => residentGapsOf(engine, built, siteId),
      // 个体一项技能的有效读数与读数链（卷十四 :480 skillValue、SK-5 :740–:748；主会话 11-28 定只读口）。
      skillValueOf: (/** @type {string} */ personId, /** @type {string} */ skillRef) => skillValue(engine, built, personId, skillRef),
    }),
    ...(saveDigest === undefined ? {} : { saveDigest }),
  };
}
