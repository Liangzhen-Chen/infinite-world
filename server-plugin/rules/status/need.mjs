// 身体需要的亏空推进（卷二十一 §4.4 R21-4.1、R21-4.2、R21-4.4；R21-1.5、R21-1.7、R21-1.8、R21-1.10；S2-N1）。
// needTick 是 healthTick 的需要一半：节拍钩子（卷二十一 :293），只在绝对时间整拍边界由 kernel/scheduler.mjs#advance 调，一拍恰结算一次。
// 条目全在数据：词表 body_need 族（status、needDim、needRatio、reserveDaysRX、overflowTo）、状态行（severity、stages）、rules.health（tickMinutes、
// fatSatietyPerKg、statusDeathCause、statusVerbs）。条目之间、条目与状态行之间的关系一律经字段推出，不写任何条目、状态行、族或物种代号。
// 亏空行代入病程律时 base、imm、rsp 恒为 0，两个倍率取 1（R21-4.2）：本文件不读 healMult、worsenMult、浓度、照护与免疫（卷二十一 :668 机判 ①）。
// 状态实例只经 status.mjs 写（卷二十一 :233；勘误：执行器的钩子通道未建前钩子直调写函数，主会话 Q3 甲）。换亏空推进只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { T, GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { matchPaths, kindOfEntity, readPath, writePath, deleteMatch } from '../../kernel/storage.mjs';
import { stateMemo, inputsOf } from '../../kernel/memo.mjs';
import { acrossPast, interruptActivity, txEmit } from '../../kernel/transaction.mjs';
import { registerCadenceHook } from '../../kernel/scheduler.mjs';
import { evaluateRX, rxChildren } from '../../kernel/rx.mjs';
import { fixedUnits8, fixedMultiply8, fixedDivide8, fixedToNumber8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { rxScopeOf, rulesViewOf, compileRuleRX } from '../load/rx-compile.mjs';
import { minutesPerDay } from '../time_env/calendar.mjs';
import { sweep } from '../social/knowing.mjs';
import { settleWants } from '../item/wear.mjs';
import { ratesOf, subjectFactOf, RATE_DIMS } from '../body/metabolism.mjs';
import { asleepBy, terminated } from '../body/action-capacity.mjs';
import { die } from '../body/death.mjs';
import { addStatus, statusView, setSeverity, severityOf, removeStatus, stageOf } from './status.mjs';

// 身体需要族由个体维度 needRecover 的键声明给出（person.needRecover: map<ref vocab 身体需要族, number>，卷二十一 §2.3；不写族名）；条目字段（卷二十一 §2.4、§4.4.5）。
const NEED_RECOVER_DIM = 'needRecover';
const ROW = Object.freeze({ status: 'status', needDim: 'needDim', needRatio: 'needRatio', reserveDaysRX: 'reserveDaysRX', overflowTo: 'overflowTo', storeEfficiency: 'storeEfficiency', excess: 'excess', supplyDim: 'supplyDim' });
// 亏空行字段白名单（卷二十一 :658，唯一定义处，共 8 项）；出处注记 basis 不是规则字段（同处）。severity 的两个子键与起点口径（initial 须为 0，R21-1.10）。
const NEED_ROW_WHITELIST = Object.freeze(['family', 'target', 'severity', 'stages', 'sources', 'signs', 'obscurity', 'basis']);
const SEVERITY = Object.freeze({ dim: 'severity', initial: 'initial', lethal: 'lethal', keys: Object.freeze(['initial', 'lethal']) });
// reserveDaysRX 可读的两个命名空间（卷二十一 R21-4.2：subject.<卷四身体维度>、need0；rules.<表>.<键> 与数值常数在加载期编成常数）。
const RX_NS = Object.freeze({ subject: 'subject', need0: 'need0' });
// rules.health 的键（卷二十一 §2.5）。
const HEALTH = Object.freeze({ table: 'health', tickMinutes: 'tickMinutes', deathCause: 'statusDeathCause', verbs: 'statusVerbs' });
const NEED_ERR = 'E-MED-NEED-CYCLE';

// 睡着时每天还多少（同该需要日需量的单位；睡眠按小时，一天睡满即 24 小时，睡 1 小时还 1 小时）：条目字段，没写即 0。
const RECOVER_ASLEEP = 'recoverPerDayAsleep';

const ONE8 = () => fixedUnits8(1);
const ZERO8 = 0n;

/** @typedef {import('../lifecycle/records.mjs').LifeEngine & import('../body/body-plan.mjs').BodyEngine & {needs: CompiledNeeds}} NeedEngine */
/** 一条编好的需要条目（storeEfficiency、excess 供 R21-4.4 转存；supplyDim 是摄入供给所读的材料维度；reads：reserveDaysRX 的命名空间读数，装配期从树上取一次，ns 为 need0 时 dimension 为 null）。 @typedef {Readonly<{id: string, status: string, needDim: string, rate: string, ratio8: bigint, tree: unknown, reads: ReadonlyArray<Readonly<{ns: string, dimension: string | null}>>, overflowTo: string | null, primary: boolean, lethal8: bigint | null, store8: bigint, excess: string | null, supplyDim: string | null, asleep8: bigint, revive8: bigint | null}>} NeedRow */
/** @typedef {Readonly<{rows: ReadonlyArray<NeedRow>, dims: ReadonlyArray<string>}>} CompiledNeeds */

/** 表达式树的全部节点（R21-4.2 读集核对与求值取读数用）。 @param {unknown} tree @returns {Array<{op?: unknown, ns?: unknown, arg?: unknown}>} */
function rxNodes(tree) {
  /** @type {Array<{op?: unknown, ns?: unknown, arg?: unknown}>} */
  const out = [];
  const walk = (/** @type {unknown} */ n) => { out.push(Object(n)); for (const c of rxChildren(n)) walk(c); };
  walk(tree);
  return out;
}

/** 身体需要族名：登记表里声明了 needRecover 维度的表，其键所引词表族；找不到即 E-DIM-REF-MISSING。 @param {{tables: Map<string, unknown>}} registry @returns {string} */
function needFamilyOf(registry) {
  for (const doc of registry.tables.values()) {
    const vocab = Object(Object(Object(Object(doc).dimensions)[NEED_RECOVER_DIM]).key).vocab;
    if (typeof vocab === 'string') return vocab;
  }
  throw new KernelError('E-DIM-REF-MISSING', {}, `no table declares ${NEED_RECOVER_DIM} keyed by a body need family`);
}
const isRxNs = (/** @type {unknown} */ ns) => Object.values(RX_NS).some((x) => x === ns);

/**
 * 复生时这条需要的严重度（总纲 §7.8.2 阶段五：不免费满水满饱腹；李白 12-03 slow-reshape 选甲），全部由现有数据推出：
 * 有致死阈值的，取状态行档位里严格低于阈值的最高一档下限（虚弱苏醒、不当场死）；不致死但向下级溢出的，缺到底（空胃）；其余保持初值（null，不建实例）。
 * 有致死阈值却没有更低的档即数据坏。
 * @param {string} status @param {unknown} stages @param {bigint | null} lethal8 @param {string | null} overflowTo @returns {bigint | null}
 */
function revivalSeverity(status, stages, lethal8, overflowTo) {
  if (lethal8 === null) return overflowTo === null ? null : ONE8();
  const below = (Array.isArray(stages) ? stages : []).map((s) => fixedUnits8(Number(Object(s).minSeverity))).filter((v) => v < lethal8);
  if (below.length === 0) throw new KernelError(NEED_ERR, {}, `${status}: a lethal need row needs a stage below its lethal severity`);
  return below.reduce((a, b) => (a > b ? a : b));
}

/**
 * compileNeeds（装配期；卷二十一 :658 白名单、R21-4.4 溢出链、R21-4.2 reserveDaysRX 读集）：body_need 族各条目编成冻结表，按条目代号排序。
 * 条目的 status 须是登记的状态行，行上只许白名单字段、severity 只许 initial（须为 0）与 lethal，否则 E-MED-NEED-CYCLE；needDim 须是三率之一；
 * overflowTo 须指本族条目、链上无环；reserveDaysRX 只许读 subject.<维度>、need0、规则表键与常数。被某条目 overflowTo 指向的是下级条目（不自行驱动）。
 * @param {{registry: {kindOfLoaded: (id: string) => string | undefined, tables: Map<string, unknown>}, docData: Parameters<typeof rulesViewOf>[0] & {owners?: unknown}, vocab: unknown}} world @returns {CompiledNeeds}
 */
export function compileNeeds(world) {
  const { registry, docData, vocab } = world;
  const entries = Object(Object(Object(Object(vocab).families)[needFamilyOf(registry)]).entries);
  const ids = Object.keys(entries).sort();
  const scope = rxScopeOf({ vocab, docData, rules: rulesViewOf(docData) });
  const pointed = new Set(ids.map((id) => entries[id][ROW.overflowTo]).filter((t) => t !== null && t !== undefined));
  const rateOf = (/** @type {unknown} */ d) => Object.keys(RATE_DIMS).find((k) => Reflect.get(RATE_DIMS, k) === d);
  const rows = ids.map((id) => {
    const e = Object(entries[id]);
    const where = id;
    const status = String(e[ROW.status]);
    const kind = registry.kindOfLoaded(status);
    if (kind === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `${where}.${ROW.status}: ${status} is not a loaded status row`);
    const srow = Object(Object(registry.tables.get(kind)).rows)[status];
    const extra = Object.keys(Object(srow)).filter((k) => !NEED_ROW_WHITELIST.includes(k));
    const sev = Object(Object(srow)[SEVERITY.dim]);
    if (extra.length > 0 || Object.keys(sev).some((k) => !SEVERITY.keys.includes(k)) || fixedUnits8(Number(sev[SEVERITY.initial])) !== ZERO8) {
      throw new KernelError(NEED_ERR, {}, `${status}: need rows allow only ${NEED_ROW_WHITELIST.join(', ')} with severity.initial 0 (卷二十一 :658)`);
    }
    const rate = rateOf(e[ROW.needDim]);
    if (rate === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `${where}.${ROW.needDim}: ${String(e[ROW.needDim])} is not a metabolism rate`);
    const tree = compileRuleRX(scope, String(e[ROW.reserveDaysRX]), new Map(), `${where}.${ROW.reserveDaysRX}`, 'E-MOD-RX');
    if (rxNodes(tree).some((n) => n.op === T.rx_op.clock || n.op === T.rx_op.dim || (n.op === T.rx_op.ns && !isRxNs(n.ns)))) {
      throw new KernelError(NEED_ERR, {}, `${where}.${ROW.reserveDaysRX}: may read only ${Object.values(RX_NS).join(', ')}, rules keys and constants (卷二十一 R21-4.2)`);
    }
    const over = e[ROW.overflowTo] === undefined ? null : e[ROW.overflowTo];
    if (over !== null && !Object.hasOwn(entries, over)) throw new KernelError(NEED_ERR, {}, `${where}.${ROW.overflowTo}: ${String(over)} is not an entry of the same family`);
    const lethal = sev[SEVERITY.lethal];
    const reads = Object.freeze(rxNodes(tree).filter((n) => n.op === T.rx_op.ns).map((n) => Object.freeze({
      ns: String(n.ns), dimension: n.ns === RX_NS.need0 ? null : (Array.isArray(n.arg) ? n.arg : []).join(GRAMMAR_TOKENS.pathSep),
    })));
    const excess = e[ROW.excess] === undefined || e[ROW.excess] === null ? null : String(e[ROW.excess]);
    if (excess !== null && registry.kindOfLoaded(excess) === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `${where}.${ROW.excess}: ${excess} is not a loaded status row`);
    const store = e[ROW.storeEfficiency];
    if (typeof store !== 'number') throw new KernelError(NEED_ERR, {}, `${where}.${ROW.storeEfficiency}: must be a number (卷二十一 R21-4.4)`);
    const supplyDim = e[ROW.supplyDim] === undefined || e[ROW.supplyDim] === null ? null : String(e[ROW.supplyDim]);
    const overflow = over === null ? null : String(over);
    const lethal8 = lethal === null || lethal === undefined ? null : fixedUnits8(Number(lethal));
    return Object.freeze({
      revive8: revivalSeverity(status, Object(srow).stages, lethal8, overflow),
      id, status, needDim: String(e[ROW.needDim]), rate, ratio8: fixedUnits8(Number(e[ROW.needRatio])), tree, reads, overflowTo: overflow,
      primary: !pointed.has(id), lethal8,
      store8: fixedUnits8(store), excess, supplyDim, asleep8: fixedUnits8(Number(e[RECOVER_ASLEEP] ?? 0)),
    });
  });
  for (const r of rows) {
    const seen = new Set([r.id]);
    for (let at = r.overflowTo; at !== null; at = Object(rows.find((x) => x.id === at)).overflowTo) {
      if (seen.has(at)) throw new KernelError(NEED_ERR, {}, `${r.id}: overflowTo chain loops at ${at}`);
      seen.add(at);
    }
  }
  return Object.freeze({ rows: Object.freeze(rows), dims: Object.freeze([...new Set(rows.map((r) => r.needDim))].sort()) });
}

// ---- 个体索引（主会话 Q7 甲：可重建烘焙层，不进 state 与 saveDigest；按 created 顶层键缓存，created 一变即作废重建）----

/** 个体索引的依赖声明（卷二 :509–:513；装配层收进 engine.inputs）：只依赖 state.created 下的实体记录。 */
export const NEED_SUBJECTS_DECL = Object.freeze({
  node: 'needSubjects',
  own: Object.freeze([Object.freeze([T.state_record.created, GRAMMAR_TOKENS.wildcard])]),
  uses: Object.freeze([]),
});
const NEED_SUBJECTS_MEMO = 'rules/status/need.mjs#needSubjects';

/**
 * 求值范围（卷二十一 R21-1.10 (a)）的个体索引：运行期建行、表头声明了任一需要条目 needDim 的实体 id，码元序。只由 state 纯函数推出，可随时从空重建（scanNeedSubjects）。
 * @param {NeedEngine} engine @param {unknown} state @returns {ReadonlyArray<string>}
 */
export function needSubjects(engine, state) {
  return stateMemo(state, engine, [NEED_SUBJECTS_MEMO], () => scanNeedSubjects(engine, state), inputsOf(engine, NEED_SUBJECTS_DECL.node));
}

/** 个体索引的一次全扫（重建口径；needSubjects 缓存失效时调它）。 @param {NeedEngine} engine @param {unknown} state @returns {ReadonlyArray<string>} */
export function scanNeedSubjects(engine, state) {
  const { P } = engine;
  const pattern = P.created_props(GRAMMAR_TOKENS.wildcard, GRAMMAR_TOKENS.wildcard).pattern;
  const ids = [...new Set(matchPaths(engine, state, pattern, {}).map(({ keys }) => keys[0]))];
  const declares = (/** @type {string} */ id) => {
    const defs = Object(Object(engine.registry.tables.get(kindOfEntity(engine, state, id))).dimensions);
    return engine.needs.dims.some((d) => Object.hasOwn(defs, d));
  };
  return Object.freeze(ids.filter(declares).sort());
}

// ---- 整拍推进 ----

/** 一段分钟数折成日（10⁸ 标度；R21-1.2，一日分钟数取公共入口 minutesPerDay）。 @param {NeedEngine} engine @param {number} minutes @returns {bigint} */
function days8(engine, minutes) {
  return fixedDivide8(fixedUnits8(minutes), fixedUnits8(minutesPerDay(engine)));
}

/**
 * 主体的亏空上次结算到哪一刻（ALIVE-1；总纲 2.2 第 4 条闭式锚点）：两拍之间结算过的记在 needSettled.<主体>，没有记录即 at 之前的最近一个整拍（at 恰在整拍上时取前一拍）。
 * 整拍结算后删去记录，所以中途没结算过的主体每拍照旧恰按一整拍算。
 * @param {NeedEngine} engine @param {unknown} state @param {string} id @param {number} at @returns {number}
 */
function settledAt(engine, state, id, at) {
  const seen = readPath(state, engine.P.needSettled(id));
  if (seen !== undefined) return Number(seen);
  const tick = Number(ruleValue(engine.docData, HEALTH.table, HEALTH.tickMinutes));
  return (Math.ceil(at / tick) - 1) * tick;
}

/**
 * 新建的主体把亏空结算锚在建档这一刻（整拍之间建的，否则 settledAt 回退到上一整拍，出生就被整拍多扣一截）；恰在整拍上不用记，默认即对。
 * @param {NeedEngine} engine @param {unknown} state @param {string} id @param {unknown} tx @param {number} at
 */
export function anchorNeedSettled(engine, state, id, tx, at) {
  if (engine.needs.rows.length === 0) return;
  const tick = Number(ruleValue(engine.docData, HEALTH.table, HEALTH.tickMinutes));
  if (at % tick !== 0 && readPath(state, engine.P.needSettled(id)) === undefined) writePath(state, engine.P.needSettled(id), at, tx);
}

/**
 * 把一个主体的亏空结算到 at 这一刻（吃喝、睡眠起止之前调，使补的是此刻真实的亏空，不是上一整拍的）。已终止即不动；结算到致死线的当刻就死（judgeNeeds）。
 * judge 为否即这一步只记账、先不判死：吃喝下肚用它——亏空先结算到此刻，吃下去的生效之后，调用方再统一判一次（status/ingest.mjs#swallow），
 * 喝下去的水把口渴压回线下就活，吃的东西不解这条亏空就照死。
 * @param {NeedEngine} engine @param {unknown} state @param {string} id @param {unknown} tx @param {number} at @param {boolean} [judge]
 */
export function settleNeeds(engine, state, id, tx, at, judge = true) {
  if (engine.needs.rows.length === 0 || terminated(engine, state, id).ok) return;
  const tick = Number(ruleValue(engine.docData, HEALTH.table, HEALTH.tickMinutes));
  // 恰在整拍上且没有记录：整拍钩子已结算到此刻。
  const seen = readPath(state, engine.P.needSettled(id));
  const minutes = seen === undefined && at % tick === 0 ? 0 : at - settledAt(engine, state, id, at);
  if (minutes <= 0) return;
  tickSubject(engine, state, tx, id, at, days8(engine, minutes), judge);
  if (!terminated(engine, state, id).ok) writePath(state, engine.P.needSettled(id), at, tx);
}

/**
 * 一条需要对主体此刻的三个量（R21-4.1）：D0 = 维度基值 × needRatio，D = 修正后值 × needRatio，R = D0 × reserveDaysRX；D0 ≤ 0 或 R ≤ 0 即不适用（null）。10⁸ 标度。
 * @param {NeedEngine} engine @param {unknown} state @param {string} id @param {NeedRow} row @param {ReturnType<typeof ratesOf>} rates
 * @returns {{d0: bigint, d: bigint, r: bigint} | null}
 */
function amountsOf(engine, state, id, row, rates) {
  const fact = Object(Reflect.get(rates, row.rate));
  if (fact.known !== true) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${JSON.stringify(id)}: ${row.needDim} unknown`);
  const d0 = fixedMultiply8(fixedUnits8(Number(fact.base)), row.ratio8);
  if (d0 <= ZERO8) return null;
  const values = row.reads.map(({ dimension }) => {
    if (dimension === null) return null;
    const f = subjectFactOf(engine, state, id, dimension, rates);
    if (!f.known) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${JSON.stringify(id)}: ${RX_NS.subject}.${dimension} unknown`);
    return f.value;
  });
  // 往下只取决于条目与这几个数，按它们记在装配期编好的条目表上（冻结、不经内核写）。
  return stateMemo(engine.needs, undefined, [row.id, d0, fact.value, ...values], () => solveAmounts(row, d0, fact.value, values), AMOUNT_INPUTS);
}
const AMOUNT_INPUTS = Object.freeze([Object.freeze(['rows'])]);

/** amountsOf 里只取决于条目与数值的部分；values 与 row.reads 同序（need0 那一项为 null）。 @param {NeedRow} row @param {bigint} d0 @param {unknown} value @param {ReadonlyArray<unknown>} values */
function solveAmounts(row, d0, value, values) {
  const d = fixedMultiply8(fixedUnits8(Number(value)), row.ratio8);
  /** @type {Record<string, unknown>} */
  const reads = {};
  row.reads.forEach(({ dimension }, i) => {
    if (dimension === null) reads[RX_NS.need0] = fixedToNumber8(d0);
    else reads[[RX_NS.subject, dimension].join(GRAMMAR_TOKENS.pathSep)] = values[i];
  });
  const r = fixedMultiply8(d0, fixedUnits8(Number(evaluateRX(row.tree, {}, reads))));
  return r <= ZERO8 ? null : Object.freeze({ d0, d, r });
}

/** 主体身上现有的亏空行（实例 id 即状态行代号，见文件末注）。 @param {NeedEngine} engine @param {unknown} state @param {string} id @returns {Set<string>} */
const deficitsOf = (engine, state, id) => new Set(engine.needs.rows.map((row) => row.status).filter((status) => readPath(state, engine.P.statuses_status(id, status)) !== undefined));

/** 档号（事件载荷 stage：R21-1.3 所在档下标 + 1，0 = s 为 0 未落任何档）。 @param {number | null} at */
const stageNo = (at) => (at === null ? 0 : at + 1);

/** 本次结算动过的一条实例（实例 id = 状态行代号，见文件末注）：s0 为动前严重度（实例原先不存在即 null），s 为动后。 @typedef {{s0: bigint | null, s: bigint, row: NeedRow}} Cell */

/**
 * 一个主体此刻各条目的三个量与本次结算的工作区（推进、补给共用）：ensure 取条目的实例格，实例不存在即从 0 新建（推进与溢出用）；
 * peek 取实例格，实例不存在即 null、不新建（补给与转存用：补给只减不增亏空）。
 * @param {NeedEngine} engine @param {unknown} state @param {unknown} tx @param {string} id @param {number} at
 */
function workspace(engine, state, tx, id, at) {
  const rows = engine.needs.rows;
  const rates = ratesOf(engine, state, id);
  const amounts = new Map(rows.map((row) => [row.id, amountsOf(engine, state, id, row, rates)]));
  const present = deficitsOf(engine, state, id);
  /** @type {Map<string, Cell>} 本次动过的实例 */
  const touched = new Map();
  const peek = (/** @type {NeedRow} */ row) => {
    const seen = touched.get(row.id);
    if (seen !== undefined || !present.has(row.status)) return seen ?? null;
    const s = severityOf(engine, state, id, row.status);
    /** @type {Cell} */
    const cell = { s0: s, s, row };
    touched.set(row.id, cell);
    return cell;
  };
  const ensure = (/** @type {NeedRow} */ row) => {
    const seen = peek(row);
    if (seen !== null) return seen;
    addStatus(engine, state, id, row.status, row.status, tx, at);
    setSeverity(engine, state, id, row.status, ZERO8, tx);
    /** @type {Cell} */
    const cell = { s0: null, s: ZERO8, row };
    touched.set(row.id, cell);
    return cell;
  };
  const rowOf = (/** @type {string | null} */ rid) => (rid === null ? undefined : rows.find((x) => x.id === rid));
  return { rows, amounts, present, touched, ensure, peek, rowOf };
}

/**
 * 写回、结案、致死与换档事件（R21-1.8 ④⑤）：推进与补给共用的唯一写回处（亏空行严重度只经这里与新建时的置 0 调 setSeverity，卷二十一 R21-4.3b 三类写者都在本文件）。
 * judge 为否即只写回、不判死（见 settleNeeds）。
 * @param {NeedEngine} engine @param {unknown} state @param {unknown} tx @param {string} id @param {number} at @param {Map<string, Cell>} touched @param {boolean} [judge]
 */
function commit(engine, state, tx, id, at, touched, judge = true) {
  const verbs = Object(ruleValue(engine.docData, HEALTH.table, HEALTH.verbs));
  // 这笔账是过去这段时间攒下的（或补给补上的），不是此刻才发生的一笔变化：记账期间不打断，记完再看人还做不做得下去
  // （kernel/transaction.mjs#acrossPast）。手上的事若因此被打断，它做完的整件（已喝下肚的水）落在这笔账之上，不被这里的旧数盖回去。
  acrossPast(engine, state, id, tx, () => {
    for (const { s0, s, row } of touched.values()) {
      setSeverity(engine, state, id, row.status, s, tx);
      const st = stageNo(stageOf(engine, state, row.status, s));
      const prev = s0 === null ? null : stageNo(stageOf(engine, state, row.status, s0));
      const payload = { subject: id, status: row.status, stage: st, prevStage: prev, at };
      if (s0 === null) txEmit(tx, { verb: String(verbs.onset), payload, targets: [id] });
      else if (s === ZERO8) { removeStatus(engine, state, id, row.status, tx); txEmit(tx, { verb: String(verbs.removed), payload: { ...payload, instance: row.status }, targets: [id] }); }
      else if (st !== prev) txEmit(tx, { verb: String(verbs.stage), payload: { ...payload, instance: row.status }, targets: [id] });
    }
  });
  if (judge) judgeNeeds(engine, state, id, tx, [...touched.values()].map((cell) => cell.row));
}

/**
 * 致死判定（全书亏空致死只在这里判，推进、补给、吃喝下肚之后都调它）：按物理因果，到了致死线的先把手上的事按实收尾
 * （已经喝下肚、吃下去的整件先结算，kernel/transaction.mjs#interruptActivity），再看此刻状态里实有的严重度，仍在线上才死（body/death.mjs#die）。
 * 读的是写回之后实有的数，不是谁开头算好的旧数。已终止即不动；重复调不会死第二回。rows 缺省即全部亏空行。
 * @param {NeedEngine} engine @param {unknown} state @param {string} id @param {unknown} tx @param {ReadonlyArray<NeedRow>} [rows]
 */
export function judgeNeeds(engine, state, id, tx, rows = engine.needs.rows) {
  const atLine = () => {
    if (terminated(engine, state, id).ok) return null;
    const have = deficitsOf(engine, state, id);
    return rows.find((row) => row.lethal8 !== null && have.has(row.status) && severityOf(engine, state, id, row.status) >= row.lethal8) ?? null;
  };
  let fatal = atLine();
  if (fatal !== null && interruptActivity(engine, state, id, fatal.status, tx)) fatal = atLine();
  if (fatal !== null) die(engine, state, id, { cause: String(ruleValue(engine.docData, HEALTH.table, HEALTH.deathCause)), source: fatal.status }, tx);
}

/**
 * 一个主体一段时间（dt8 日，整拍或上次结算以来）的需要结算（R21-1.8 的 ①②④⑤ 四件，③⑥⑦ 无亏空行参与）。
 * @param {NeedEngine} engine @param {unknown} state @param {unknown} tx @param {string} id @param {number} at @param {bigint} dt8 @param {boolean} [judge] 为否即只记账、不判死（见 settleNeeds）
 */
function tickSubject(engine, state, tx, id, at, dt8, judge = true) {
  const { rows, amounts, present, touched, ensure, rowOf } = workspace(engine, state, tx, id, at);
  // 溢出（R21-4.4）：被上限 1 钳掉的 e 按量折到下级条目 m，m 没有实例即从 0 新建（新建原因 overflow），m 也被钳住再向下一级。
  const pour = (/** @type {NeedRow} */ from, /** @type {bigint} */ e) => {
    const to = rowOf(from.overflowTo);
    const am = to === undefined ? null : amounts.get(to.id);
    const an = amounts.get(from.id);
    if (to === undefined || am === null || am === undefined || an === null || an === undefined || e <= ZERO8) return;
    const cell = ensure(to);
    settle(cell, cell.s + fixedDivide8(fixedMultiply8(e, an.r), am.r));
  };
  const settle = (/** @type {Cell} */ cell, /** @type {bigint} */ raw) => {
    const cap = cell.row.lethal8 === null ? ONE8() : cell.row.lethal8;
    cell.s = raw < ZERO8 ? ZERO8 : raw > cap ? cap : raw;
    if (raw > ONE8()) pour(cell.row, raw - ONE8());
  };
  // ① 驱动越阈新建、② 病程律（一级条目 rate = drv =（D − 睡着时每天还的量）÷ R；见文件末注）。
  const asleep = asleepBy(engine, state, id) !== null;
  for (const row of rows) {
    const am = amounts.get(row.id);
    if (!row.primary || am === null || am === undefined) continue;
    const drv = fixedDivide8(am.d - (asleep ? row.asleep8 : ZERO8), am.r);
    if (!present.has(row.status) && drv <= ZERO8) continue;
    const cell = ensure(row);
    settle(cell, cell.s + fixedMultiply8(drv, dt8));
  }
  commit(engine, state, tx, id, at, touched, judge);
}

/**
 * ingestSupply(engine, state, subjectId, supplies, tx, at)（卷二十一 R21-4.3 摄入补给、R21-4.4 转存；亏空行的第二、三类写入）：
 * supplies 为 Map<需要条目, 供给量>（单位同该需要日需量）。对每条有供给 q 的条目 n：s_n 当刻减 q ÷ R_n；减到 0 还剩的量 q_left 做 转存(n, q_left)：
 * q' = q_left × n.storeEfficiency；n 有 overflowTo = m 即先减 m（m 没有实例按 0，不新建），m 减到 0 后剩的量再做 转存(m, 剩余)；
 * n 没有 overflowTo 即 q' ÷ R_n 加到 n.excess 所指过量行（excess 为空不记）。补给只减不增亏空，不新建亏空实例。条目对主体不适用即跳过。
 * 已终止主体的排除在调用方（卷二十一 :300，intake.mjs#onConsumed 入口先判）。
 * @param {NeedEngine} engine @param {unknown} state @param {string} subjectId @param {ReadonlyMap<string, number>} supplies @param {unknown} tx @param {number} at
 */
export function ingestSupply(engine, state, subjectId, supplies, tx, at) {
  const { rows, amounts, touched, peek, rowOf } = workspace(engine, state, tx, subjectId, at);
  /** @type {Map<string, bigint>} 过量行累加的严重度（R21-4.4 末行） */
  const excess = new Map();
  // 减条目 n 的亏空（n 没有实例按 0，不新建），返回减到 0 之后还剩的量（同单位，10⁸ 标度）。
  const relieve = (/** @type {NeedRow} */ n, /** @type {bigint} */ q, /** @type {{r: bigint}} */ an) => {
    const cell = peek(n);
    const s = cell === null ? ZERO8 : cell.s;
    const cut = fixedDivide8(q, an.r);
    if (cell !== null) cell.s = cut >= s ? ZERO8 : s - cut;
    return cut > s ? q - fixedMultiply8(s, an.r) : ZERO8;
  };
  const store = (/** @type {NeedRow} */ n, /** @type {bigint} */ q) => {
    const q1 = fixedMultiply8(q, n.store8);
    if (q1 <= ZERO8) return;
    const m = rowOf(n.overflowTo);
    if (m === undefined) {
      const an = amounts.get(n.id);
      if (n.excess !== null && an !== null && an !== undefined) excess.set(n.excess, (excess.get(n.excess) ?? ZERO8) + fixedDivide8(q1, an.r));
      return;
    }
    const am = amounts.get(m.id);
    if (am === null || am === undefined) return;
    const left = relieve(m, q1, am);
    if (left > ZERO8) store(m, left);
  };
  for (const row of rows) {
    const q = supplies.get(row.id);
    const am = amounts.get(row.id);
    if (q === undefined || q <= 0 || am === null || am === undefined) continue;
    const left = relieve(row, fixedUnits8(q), am);
    if (left > ZERO8) store(row, left);
  }
  for (const [status, add] of excess) addExcess(engine, state, subjectId, status, add, tx, at);
  commit(engine, state, tx, subjectId, at, touched);
}

/**
 * 过量行加严重度（R21-4.4 转存末行）：实例不在即新建，严重度上限 1。当前数据没有任何条目写 excess（过量行未建，卷二十一 §4.4.5 :706 原写 status_obese），
 * 数据补上之前本函数走不到。
 * @param {NeedEngine} engine @param {unknown} state @param {string} id @param {string} status @param {bigint} add @param {unknown} tx @param {number} at
 */
function addExcess(engine, state, id, status, add, tx, at) {
  const had = statusView(engine, state, id).some((s) => s.instance === status);
  if (!had) addStatus(engine, state, id, status, status, tx, at);
  const s = (had ? severityOf(engine, state, id, status) : ZERO8) + add;
  setSeverity(engine, state, id, status, s > ONE8() ? ONE8() : s, tx);
}

/**
 * 复生后的身体：按装配期推好的各条复生严重度（revivalSeverity）写亏空行，只经状态单写者。
 * @param {NeedEngine} engine @param {unknown} state @param {string} id @param {unknown} tx @param {number} at
 */
export function reviveNeeds(engine, state, id, tx, at) {
  for (const row of engine.needs.rows) {
    if (row.revive8 === null) continue;
    if (!statusView(engine, state, id).some((s) => s.instance === row.status)) addStatus(engine, state, id, row.status, row.status, tx, at);
    setSeverity(engine, state, id, row.status, row.revive8, tx);
  }
  writePath(state, engine.P.needSettled(id), at, tx);
}

/**
 * 节拍钩子 needTick(engine, state, tx, boundaryMinute)（卷二十一 :293 healthTick 的需要一半）：对个体索引里每个未终止的主体（卷二十一 :300 死者不再写入）结算一拍。
 * @param {NeedEngine} engine @param {unknown} state @param {unknown} tx @param {number} boundaryMinute
 */
export function needTick(engine, state, tx, boundaryMinute) {
  if (engine.needs.rows.length === 0) return;
  const day = minutesPerDay(engine);
  const newDay = boundaryMinute % day < Number(ruleValue(engine.docData, HEALTH.table, HEALTH.tickMinutes));
  for (const id of needSubjects(engine, state)) {
    if (terminated(engine, state, id).ok) continue;
    if (newDay) dailyMemory(engine, state, id, boundaryMinute, tx);
    const minutes = boundaryMinute - settledAt(engine, state, id, boundaryMinute);
    const path = engine.P.needSettled(id);
    deleteMatch(engine, state, path.pattern, path.segs, tx);
    tickSubject(engine, state, tx, id, boundaryMinute, days8(engine, minutes));
  }
}

/** 日界只淘汰过期见闻。睡下翻篇的议价与扑空记录有自己的时机。
 * @param {NeedEngine} engine @param {unknown} state @param {string} id @param {number} at @param {unknown} tx */
export function dailyMemory(engine, state, id, at, tx) {
  sweep(Object(engine), Object(state), id, at, tx);
  settleWants(Object(engine), Object(state), id, tx);
}

/** 节拍钩子登记项（装配层收进 engine.cadenceHooks，handlerRef 与 state-owners systems.healthNeed.cadenceHook.handler 一致）。 */
export const NEED_TICK_HOOK = registerCadenceHook('rules/status/need.mjs#needTick', needTick);

/**
 * 一条需要此刻的去向（只读，不写状态）：s 是推算到 at 的严重度，awake、asleep 是醒着、睡着时每天的变化（10⁸ 标度）。
 * 唤醒点与睡多久都由它解出，不另存。下级条目（储备）只在上级涨满后才涨，它的速率按上级溢出的量折算。
 * r 是储备（补 1 单位供给减多少严重度 = 1 ÷ r）；
 * takes 是还吸收得了多少（按本条严重度计）：本条的亏空，加上补满后按 storeEfficiency 转存、还能补进下级的部分（总纲 4.1 第 3 条：盈余转为储备）；再多吃进去的没处存，就白费了。
 * @typedef {Readonly<{row: NeedRow, s: bigint, r: bigint, takes: bigint, awake: bigint, asleep: bigint}>} NeedCourse
 */

/**
 * 主体各条需要此刻的去向。不适用的条目不列；从未结算过的按 0 起。
 * @param {NeedEngine} engine @param {unknown} state @param {string} id @param {number} at @returns {ReadonlyArray<NeedCourse>}
 */
export function needCourses(engine, state, id, at) {
  const rates = ratesOf(engine, state, id);
  const seen = readPath(state, engine.P.needSettled(id));
  const tick = Number(ruleValue(engine.docData, HEALTH.table, HEALTH.tickMinutes));
  const dt8 = days8(engine, at - (seen === undefined ? Math.floor(at / tick) * tick : Number(seen)));
  const sleeping = asleepBy(engine, state, id) !== null;
  const have = deficitsOf(engine, state, id);
  const stored = (/** @type {NeedRow} */ row) => (have.has(row.status) ? severityOf(engine, state, id, row.status) : ZERO8);
  /** @type {Map<string, NeedCourse>} */
  const out = new Map();
  const put = (/** @type {NeedRow} */ row, /** @type {{d: bigint, r: bigint}} */ am, /** @type {bigint} */ raw, /** @type {bigint} */ awakeRate, /** @type {bigint} */ asleepRate) => {
    const s = raw < ZERO8 ? ZERO8 : raw > ONE8() ? ONE8() : raw;
    const to = row.overflowTo === null ? undefined : engine.needs.rows.find((x) => x.id === row.overflowTo);
    const next = to === undefined ? null : amountsOf(engine, state, id, to, rates);
    if (to === undefined || next === null) {
      out.set(row.id, Object.freeze({ row, s, r: am.r, takes: s, awake: awakeRate, asleep: asleepRate }));
      return;
    }
    const fold = (/** @type {bigint} */ x) => fixedDivide8(fixedMultiply8(x, am.r), next.r);
    const full = raw >= ONE8();
    put(to, next, stored(to) + (full ? fold(raw - ONE8()) : ZERO8), full ? fold(awakeRate) : ZERO8, full ? fold(asleepRate) : ZERO8);
    // 转存：本条多出的 q 按 storeEfficiency 折进下级，所以下级能收的 x 要本条多出 x × r下 ÷ r本 ÷ 效率。
    const below = row.store8 > ZERO8 ? fixedDivide8(fixedDivide8(fixedMultiply8(Object(out.get(to.id)).takes, next.r), am.r), row.store8) : ZERO8;
    out.set(row.id, Object.freeze({ row, s, r: am.r, takes: s + below, awake: awakeRate, asleep: asleepRate }));
  };
  for (const row of engine.needs.rows) {
    const am = row.primary ? amountsOf(engine, state, id, row, rates) : null;
    if (am === null) continue;
    const awakeRate = fixedDivide8(am.d, am.r);
    const asleepRate = fixedDivide8(am.d - row.asleep8, am.r);
    put(row, am, stored(row) + fixedMultiply8(sleeping ? asleepRate : awakeRate, dt8), awakeRate, asleepRate);
  }
  return Object.freeze([...out.values()]);
}

/**
 * 照 rate（每天，10⁸）从 s 走到 target 要几分钟（向上取整，至少 1）；朝反方向走或不动即 null。
 * @param {NeedEngine} engine @param {bigint} s @param {bigint} target @param {bigint} rate @returns {number | null}
 */
export function minutesToReach(engine, s, target, rate) {
  const gap = target - s;
  if (rate === ZERO8 || gap === ZERO8 || (gap > ZERO8) !== (rate > ZERO8)) return null;
  const perDay = BigInt(minutesPerDay(engine));
  const [g, v] = gap > ZERO8 ? [gap, rate] : [-gap, -rate];
  return Math.max(1, Number((g * perDay + v - 1n) / v));
}

// 注：① 实例 id 取状态行代号（卷二十一 :233 要的是出现事件的事件 id，事件 id 未建；同一主体同一亏空行至多一个作数实例，R21-1.10，同 death.mjs 终止类实例的取法），
//     出现分钟另写实例 onset 字段；② 睡着时还债由需要条目的 recoverPerDayAsleep 给（总纲 4.1 第 3、4 条的睡眠恢复与睡眠债；
//     睡 1 小时还 1 小时，李白 12-01 批 Q2、L3e），不读 person.needRecover：按日需倍数写的回补率要随物种、年龄变（成人 24 ÷ 7），不是常数。
