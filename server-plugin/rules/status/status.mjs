// 状态实例的最小写者（S2-0a；卷二 :586 statuses 的写者 status.mjs、卷二十一 :233 `statuses.<主体>.<实例>` 带实例 id；勘误 1126s20 落 rules/status/）。
// 写一条实例、整体清除一个主体的实例（终止协议第 5 步，卷二 :557）、读视图（谓词与残留核对用）；S2-N1 加严重度写入（连同 peak）、移除一条实例、
// 读严重度与所在档（卷二十一 :233 实例字段 severity、peak、onset 的唯一写者；R21-1.3 档）。推进规则（病程律、亏空）在调用方，本文件只写不算。
// 路径一律经句柄 P 与内核登记模式，不按任何主体、状态行或族 id 分支。

import { KernelError } from '../../kernel/errors.mjs';
import { T, GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { writePath, matchPaths, deleteMatch, kindOfEntity, readPath } from '../../kernel/storage.mjs';
import { dim, dimInputsOf, dimOrNull } from '../../kernel/dimensions.mjs';
import { inputsFor, inputsOf, stateMemo } from '../../kernel/memo.mjs';
import { fixedUnits8, fixedToNumber8 } from '../../kernel/det-math.mjs';

/** @typedef {import('../lifecycle/records.mjs').LifeEngine} LifeEngine */

// 状态表的族维度键（卷二 §1.11、status.json dimensions.family）与档维度键（卷二 :370 stages、卷二十一 R21-1.3）、档行的下界字段。
const STATUS_FAMILY_DIM = 'family';
const STAGES_DIM = 'stages';
const MIN_SEVERITY = 'minSeverity';

// 一条实例的各字段路径（卷二十一 :233；pathTypes statuses.*.*.<字段>，句柄成员名由内核按模式派生）：清除与移除一条实例时逐字段整条删。
/** @param {LifeEngine} engine @param {string} subjectId @param {string} instanceId */
const fieldPaths = (engine, subjectId, instanceId) => {
  const { P } = engine;
  return [P.statuses_status(subjectId, instanceId), P.statuses_severity(subjectId, instanceId), P.statuses_peak(subjectId, instanceId), P.statuses_onset(subjectId, instanceId)];
};

// 实例路径的登记模式取自句柄 P 发出的路径（不手写模式串）；实参只用来让 P 发出一条合法路径。
/** @param {LifeEngine} engine @param {string} subjectId @returns {string} */
function instancePattern(engine, subjectId) {
  const { P } = engine;
  return P.statuses_status(subjectId, subjectId).pattern;
}

/**
 * 「本人身上的状态」派生读数的依赖声明（装配层收进 engine.inputs；用 kernel/memo.mjs#inputsFor 换成某个主体）：本人的状态实例。
 * 状态行自己可以在 created 里有偏离值，读到哪几行由 ownStatusMemo 补记。
 */
export const OWN_STATUS_DECL = Object.freeze({
  node: 'ownStatus',
  own: Object.freeze([Object.freeze(['statuses', GRAMMAR_TOKENS.wildcard])]),
  uses: Object.freeze([]),
});

/**
 * 只由本人的状态实例与这些实例的状态行推出的读数，按这几处缓存（状态标记与档修正同用）：别人的状态变了、别人走动都不作废。
 * same（可省）同 kernel stateMemo：重建出的内容与旧值相同即沿用旧值。
 * @template V
 * @param {LifeEngine} engine @param {unknown} state @param {string} subjectId @param {string} name 缓存名 @param {(view: ReturnType<typeof statusView>) => V} build
 * @param {(old: V, next: V) => boolean} [same]
 * @returns {V}
 */
export function ownStatusMemo(engine, state, subjectId, name, build, same) {
  return stateMemo(state, engine, [name, subjectId], (also) => {
    const view = statusView(engine, state, subjectId);
    for (const s of view) dimInputsOf(Object(engine), s.status).forEach((path) => also(path));
    return build(view);
  }, inputsFor(inputsOf(Object(engine), OWN_STATUS_DECL.node), subjectId), same === undefined ? undefined : { same });
}

/**
 * 只由本人「身上有哪几条状态实例、各是哪一行、哪一族」（statusView）推出的读数（不看严重度，如终止、失能、睡着的标记）：按 statusView 的对象身份复核，
 * 严重度变了而实例没变时 statusView 内容相同、沿用同一对象，这份读数照旧命中。build 只能读 view 与加载期数据。
 * @template V
 * @param {LifeEngine} engine @param {unknown} state @param {string} subjectId @param {string} name 缓存名 @param {(view: ReturnType<typeof statusView>) => V} build @returns {V}
 */
export function statusSetMemo(engine, state, subjectId, name, build) {
  return stateMemo(state, engine, [name, subjectId], () => {
    const view = statusView(engine, state, subjectId);
    return Object.freeze({ view, value: build(view) });
  }, [], { valid: (cell) => cell.view === statusView(engine, state, subjectId) }).value;
}

/**
 * 状态行的族维度在状态表里的声明（ref 的 vocab 即状态族所在的词表族，卷二 §1.11）：返回 {family: 该行的族条目代号, vocab: 词表族名}。
 * 不是带 family 维度的登记行即抛（dim 报 E-DIM-UNKNOWN-READ）。
 * @param {LifeEngine} engine @param {unknown} state @param {string} statusRef @returns {{family: string, vocab: string}}
 */
export function statusFamilyOf(engine, state, statusRef) {
  return stateMemo(state, engine, [FAMILY_MEMO], () => Object.freeze(familyOf(engine, state, statusRef)), dimInputsOf(Object(engine), statusRef));
}
const FAMILY_MEMO = 'rules/status/status.mjs#statusFamilyOf';

/** statusFamilyOf 的取值（不缓存）。 @param {LifeEngine} engine @param {unknown} state @param {string} statusRef @returns {{family: string, vocab: string}} */
function familyOf(engine, state, statusRef) {
  const kind = kindOfEntity(engine, state, statusRef);
  const family = String(dim(engine, state, kind, statusRef, STATUS_FAMILY_DIM).value);
  const def = Object(Object(Object(engine.registry.tables.get(kind)).dimensions)[STATUS_FAMILY_DIM]);
  return { family, vocab: String(def.vocab) };
}

/**
 * 写一条状态实例 `statuses.<主体>.<实例>.status = 状态行`（卷二十一 :233）。statusRef 须是带族维度的登记行，
 * 实例 id 由调用方给（卷二十一 :233 onset 即实例 id）；同一实例已存在即 E-DIM-ID-DUPLICATE。经 writePath 写，已终止主体照内核拒写。
 * 给了 onset（出现分钟，S2-N1）即一并写实例的 onset 字段，此后不改。
 * @param {LifeEngine} engine @param {unknown} state @param {string} subjectId @param {string} instanceId @param {string} statusRef @param {unknown} tx @param {number} [onset]
 */
export function addStatus(engine, state, subjectId, instanceId, statusRef, tx, onset) {
  const { P } = engine;
  if (engine.registry.kindOfLoaded(statusRef) === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `status ${JSON.stringify(statusRef)}: not a loaded row`);
  statusFamilyOf(engine, state, statusRef);
  if (matchPaths(engine, state, instancePattern(engine, subjectId), { 0: subjectId, 1: instanceId }).length > 0) {
    throw new KernelError('E-DIM-ID-DUPLICATE', {}, `status instance ${JSON.stringify(instanceId)} of ${JSON.stringify(subjectId)} already exists`);
  }
  writePath(state, P.statuses_status(subjectId, instanceId), statusRef, tx);
  if (onset !== undefined) writePath(state, P.statuses_onset(subjectId, instanceId), onset, tx);
}

/**
 * 读视图（卷二 :540 statusView）：该主体现有的全部状态实例 [{instance, status, family}]，按实例 id 排序，冻结。
 * family 取状态行的 family 维度（dim）；族条目的 terminal 等字段由谓词自己读（卷二 §2.5 terminal 的读者只有 action-capacity.mjs）。
 * @param {LifeEngine} engine @param {unknown} state @param {string} subjectId
 * @returns {ReadonlyArray<Readonly<{instance: string, status: string, family: string}>>}
 */
export function statusView(engine, state, subjectId) {
  return stateMemo(state, engine, [VIEW_MEMO, subjectId], (also) => {
    const view = listStatuses(engine, state, subjectId);
    for (const s of view) dimInputsOf(Object(engine), s.status).forEach((path) => also(path));
    return view;
  }, inputsFor(inputsOf(Object(engine), OWN_STATUS_DECL.node), subjectId), { same: sameView });
}
/** 两份视图逐条相同（只改了严重度时重建出的就是同一份内容）。 @param {ReturnType<typeof statusView>} a @param {ReturnType<typeof statusView>} b @returns {boolean} */
const sameView = (a, b) => a.length === b.length && a.every((x, i) => x.instance === b[i].instance && x.status === b[i].status && x.family === b[i].family);
const VIEW_MEMO = 'rules/status/status.mjs#statusView';

/** statusView 的取值（不缓存）。 @param {LifeEngine} engine @param {unknown} state @param {string} subjectId @returns {ReturnType<typeof statusView>} */
function listStatuses(engine, state, subjectId) {
  return Object.freeze(matchPaths(engine, state, instancePattern(engine, subjectId), { 0: subjectId }).map(({ keys, value }) => {
    const status = String(value);
    return Object.freeze({ instance: keys[keys.length - 1], status, family: statusFamilyOf(engine, state, status).family });
  }));
}

/**
 * 整体清除一个主体的全部状态实例（终止协议第 5 步，卷二 :557）：按登记模式逐条、逐字段整条删除（内核 deleteMatch）。
 * @param {LifeEngine} engine @param {unknown} state @param {string} subjectId @param {unknown} tx
 */
export function clearStatusesOf(engine, state, subjectId, tx) {
  for (const { keys } of matchPaths(engine, state, instancePattern(engine, subjectId), { 0: subjectId })) removeStatus(engine, state, subjectId, keys[keys.length - 1], tx);
}

/**
 * 移除一条实例（卷二十一 R21-1.5 结案；S2-N1）：该实例的 status、severity、peak、onset 各字段整条删除（没有的字段跳过）。
 * @param {LifeEngine} engine @param {unknown} state @param {string} subjectId @param {string} instanceId @param {unknown} tx
 */
export function removeStatus(engine, state, subjectId, instanceId, tx) {
  for (const path of fieldPaths(engine, subjectId, instanceId)) deleteMatch(engine, state, path.pattern, path.segs, tx);
}

/**
 * 实例的严重度（10⁸ 标度定点；卷二十一 R21-1.2 存法 stockMode extScale、precision 8）：没写过即 0（新建实例的起点由调用方写入）。
 * @param {LifeEngine} engine @param {unknown} state @param {string} subjectId @param {string} instanceId @returns {bigint}
 */
export function severityOf(engine, state, subjectId, instanceId) {
  const v = readPath(state, engine.P.statuses_severity(subjectId, instanceId));
  return v === undefined ? 0n : fixedUnits8(v);
}

/**
 * 写实例的严重度（10⁸ 标度定点，卷二十一 :233 严重度唯一写者）；peak 随写取存续期间的最大值（卷二十一 R21-1.6、§5.3 回填）。实例不存在即 E-DIM-REF-MISSING。
 * @param {LifeEngine} engine @param {unknown} state @param {string} subjectId @param {string} instanceId @param {bigint} severity8 @param {unknown} tx
 */
export function setSeverity(engine, state, subjectId, instanceId, severity8, tx) {
  const { P } = engine;
  if (readPath(state, P.statuses_status(subjectId, instanceId)) === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `status instance ${JSON.stringify(instanceId)} of ${JSON.stringify(subjectId)} does not exist`);
  const old = readPath(state, P.statuses_peak(subjectId, instanceId));
  writePath(state, P.statuses_severity(subjectId, instanceId), fixedToNumber8(severity8), tx);
  if (old === undefined || fixedUnits8(old) < severity8) writePath(state, P.statuses_peak(subjectId, instanceId), fixedToNumber8(severity8), tx);
}

/**
 * 实例所在的档（卷二十一 R21-1.3）：状态行 stages 里 minSeverity ≤ s 的最后一档的下标（从 0 起）；s = 0 或没有一档满足即 null。行没写 stages 即 null。
 * @param {LifeEngine} engine @param {unknown} state @param {string} statusRef @param {bigint} severity8 @returns {number | null}
 */
export function stageOf(engine, state, statusRef, severity8) {
  if (severity8 <= 0n) return null;
  let at = null;
  stageFloors8(engine, state, statusRef).forEach((min, i) => { if (min <= severity8) at = i; });
  return at;
}

/**
 * 状态行各档的下界（10⁸ 定点），按档次序；行没写 stages 即空表（读不到即没有档，dimOrNull 判定不抛）。只由状态行的 stages 维度推出，
 * 经 stateMemo 按这一行的记录缓存（ALIVE-1B 提速：每拍每条实例都判档，免逐次重解下界；派生层，不进 saveDigest）。
 * @param {LifeEngine} engine @param {unknown} state @param {string} statusRef @returns {ReadonlyArray<bigint>}
 */
export function stageFloors8(engine, state, statusRef) {
  return stateMemo(state, engine, [STAGE_MINS_MEMO, statusRef], () => {
    const fact = dimOrNull(engine, state, kindOfEntity(engine, state, statusRef), statusRef, STAGES_DIM);
    const list = fact !== null && Array.isArray(fact.value) ? fact.value : [];
    return Object.freeze(list.map((st) => fixedUnits8(Number(Object(st)[MIN_SEVERITY]))));
  }, dimInputsOf(Object(engine), statusRef));
}
const STAGE_MINS_MEMO = 'rules/status/status.mjs#stageMinsOf';

/**
 * 档行（R21-1.3）：stageOf 所得下标那一档的整行，没有即 null。
 * @param {LifeEngine} engine @param {unknown} state @param {string} statusRef @param {bigint} severity8 @returns {Readonly<Record<string, unknown>> | null}
 */
export function stageRowOf(engine, state, statusRef, severity8) {
  const at = stageOf(engine, state, statusRef, severity8);
  if (at === null) return null;
  const stages = dim(engine, state, kindOfEntity(engine, state, statusRef), statusRef, STAGES_DIM).value;
  return Object(stages)[at];
}
