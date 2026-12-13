// 事务模块的最小写入层（S1-1 卡 A；卷二 §2.7 :541 拒写处置、:545 唯一事务裸写者）。
// 裸写（赋值、删除）只有两处：memo.mjs 的 txSet / txDelete（由本文件转出），与本文件 writeScope 的撤销；存储模块的全部写入经 txSet / txDelete。
// 作用域不放模块级登记（会触发 c_module_state）：writeScope 把作用域对象 tx 作为参数传给 fn，写函数显式收 tx。
// 事务与提案见下（卡 B1）；日志簿与存档在 save.mjs（卡 B2）。

import { KernelError, reportError, factsOf } from './errors.mjs';
import { requireScope, undoTouches } from './memo.mjs';
import { clone } from './bytes.mjs';
import { checkValue } from './validate/types.mjs';
import { EVENT_KIND, appendEntry, nextRequestSeq, tickEnd } from './save.mjs';
import { newState, kindOfEntity, createEntity, setEntityProp, rewriteOf, readPath, writePath, deleteMatch } from './storage.mjs';
import { dim } from './dimensions.mjs';
import { GRAMMAR_TOKENS } from './handles.mjs';

export { requireScope, txSet, txDelete, txTouch } from './memo.mjs';

/** @typedef {{engine: any, state: any, open: boolean, undo: Array<{obj: any, key: string, had: boolean, old: any}>, touched: Array<import('./memo.mjs').Touch>, events: Array<Readonly<{verb: string, payload: any, targets: readonly string[]}>>}} WriteScope */

/**
 * 开写入作用域执行 fn(tx) 并返回结果；fn 抛错时按撤销记录逆序撤回本作用域全部写入（整笔撤销，卷二 :541 第 1 点），再原样抛出。
 * 撤销后把本作用域碰过的缓存代号恢复原样（memo.mjs#undoTouches）：状态回到了原样，别人的缓存不受试写影响。作用域结束后 tx 失效。
 * 不做嵌套检测（不放模块级登记）：fn 内要继续写就用传入的 tx，不要再对同一 state 开新作用域。
 * @template T
 * @param {any} engine 装配层交入的 engine（挂在 tx.engine；writePath 从它取路径句柄 P 与登记表）
 * @param {any} state
 * @param {(tx: WriteScope) => T} fn
 * @returns {T}
 */
export function writeScope(engine, state, fn) {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'state must be a plain object');
  if (typeof fn !== 'function') throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'writeScope needs a function');
  /** @type {WriteScope} */
  const tx = { engine, state, open: true, undo: [], touched: [], events: [] };
  try {
    return fn(tx);
  } catch (e) {
    undoSince(tx, { undo: 0, touched: 0, events: 0 });
    throw e;
  } finally {
    tx.open = false;
  }
}

/** 作用域里写到哪儿了（undoSince 用）。 @typedef {{undo: number, touched: number, events: number}} Mark */

/** 此刻的位置。 @param {WriteScope} tx @returns {Mark} */
const markOf = (tx) => ({ undo: tx.undo.length, touched: tx.touched.length, events: tx.events.length });

/**
 * 把 mark 之后的写入逆序撤回（状态、缓存代号与事件都回到 mark 那一刻），mark 之前的照旧。整笔撤回即 mark 为 0。
 * @param {WriteScope} tx @param {Mark} mark
 */
function undoSince(tx, mark) {
  for (let i = tx.undo.length - 1; i >= mark.undo; i--) {
    const u = tx.undo[i];
    if (u.had) u.obj[u.key] = u.old;
    else delete u.obj[u.key];
  }
  undoTouches(tx.state, tx.touched.slice(mark.touched));
  tx.undo.length = mark.undo;
  tx.touched.length = mark.touched;
  tx.events.length = mark.events;
}

/**
 * 事务内发事件（S2-0a；卷二 :557 终止事件、卷二十四 :356 事件日志归内核；勘误 1126s20）：记进本作用域的事件缓冲，不认识任何动词。
 * 事务提交后由提交方按序追加进日志簿；事务回滚即整批丢弃（随作用域失效）。record = {verb, payload, targets}：verb 是非空代号串，
 * payload 是普通对象，targets 是实体 id 串的数组；不合即 E-DIM-STRUCT-FIELD。
 * @param {any} tx @param {{verb: string, payload: Record<string, any>, targets: string[]}} record @returns {void}
 */
export function txEmit(tx, record) {
  const scope = requireScope(tx && tx.state, tx);
  const r = record !== null && typeof record === 'object' ? record : /** @type {any} */ ({});
  const ok = typeof r.verb === 'string' && r.verb.length > 0 && r.payload !== null && typeof r.payload === 'object' && !Array.isArray(r.payload)
    && Array.isArray(r.targets) && r.targets.every((/** @type {unknown} */ t) => typeof t === 'string' && t.length > 0);
  if (!ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'txEmit: record must be {verb, payload: object, targets: string[]}');
  scope.events.push(Object.freeze({ verb: r.verb, payload: r.payload, targets: Object.freeze([...r.targets]) }));
}

// ---- 卡 B1：事务与提案（卷二 :539–:545、卷二十七 :742；存档与重放是卡 B2）----

// 「事务已开」登记：engine.openStates（装配层建的 WeakSet，不放模块级、不挂在 state 上）。
// 事件收集簿：engine.eventSinks（装配层建的 WeakMap，state → 本次收集到的事件；同样不放模块级、不挂在 state 上）。

/**
 * 收齐 fn 执行期间这个 state 上提交成功的全部事务事件，按提交次序返回（回滚的事务不进）。事件要不要记日志由调用方定；fn 里的代码不用各自回传。
 * 同一 state 不嵌套收集；fn 抛错照抛，收集簿一并撤掉。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {() => void} fn
 * @returns {ReadonlyArray<Readonly<{verb: string, payload: object, targets: readonly string[]}>>}
 */
export function collectEvents(engine, state, fn) {
  const sinks = engine.eventSinks;
  if (sinks.has(state)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'nested event collection');
  /** @type {Array<Readonly<{verb: string, payload: object, targets: readonly string[]}>>} */
  const sink = [];
  sinks.set(state, sink);
  try {
    fn();
  } finally {
    sinks.delete(state);
  }
  return sink;
}

/**
 * 开一笔事务执行 fn(tx)：成功返回 {ok:true, value, events}（events 是本事务经 txEmit 发出的事件，按发出次序）；fn 抛错整笔撤回，带登记码的错误经 report 记被拒码并返回 {ok:false, code}；
 * 无登记码的错误撤回后原样抛出。不嵌套：作用域内再调即抛；不重试。
 * @template T
 * @param {any} engine
 * @param {any} state
 * @param {(tx: WriteScope) => T} fn
 * @returns {{ok: boolean, value?: T, code?: any, facts?: Readonly<Record<string, unknown>>, events?: ReadonlyArray<Readonly<{verb: string, payload: any, targets: readonly string[]}>>}}
 */
export function runTransaction(engine, state, fn) {
  const open = engine.openStates;
  if (open.has(state)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'nested transaction');
  open.add(state);
  try {
    /** @type {ReadonlyArray<Readonly<{verb: string, payload: any, targets: readonly string[]}>>} */
    let events = [];
    const value = writeScope(engine, state, (tx) => { const v = fn(tx); events = Object.freeze([...tx.events]); return v; });
    engine.eventSinks.get(state)?.push(...events);
    return { ok: true, value, events };
  } catch (e) {
    return { ok: false, code: reportError(e), facts: factsOf(e) };
  } finally {
    open.delete(state);
  }
}

/**
 * 装配初始 state：newState() 建空 state，再在一笔事务里依次调各顶层键登记写者的初始化函数 inits(engine, state, tx)；
 * 任一被拒即抛。装配层只传初始化函数，不自己碰 state。
 * @param {any} engine @param {Array<(engine: any, state: any, tx: WriteScope) => void>} inits @returns {any}
 */
export function buildState(engine, inits) {
  const fresh = newState();
  const r = runTransaction(engine, fresh, (tx) => { for (const init of inits) init(engine, fresh, tx); });
  if (!r.ok) throw new KernelError(/** @type {any} */ (r.code), {}, 'initial state build rejected');
  return fresh;
}

/**
 * 取下一个请求编号并把输入条目单独记进日志簿（卷二十七 :742 条目先单独提交；日志簿不在 state，天然在回滚之外）。
 * @param {any} engine @param {import('./save.mjs').LogBook} book @param {Record<string, any>} entry 不含 seq 的输入条目
 * @returns {number}
 */
export function recordInput(engine, book, entry) {
  const seq = nextRequestSeq(book);
  appendEntry(book, { seq, ...entry });
  return seq;
}

// 原语目录的参数简写 → 类型定义（卷二 §1.5 类型清单；判定交公共部件 validate/types.mjs#checkValue）。
// 加一种简写只添一行；未列入的简写一律拒收。id/dimension/ref/account 都是代号串；map 只核是对象、键为串，
// 值的具体维度类型由 storage 写入时按维度声明核（这里取 distribution 即不另核值，checkValue 对它无检查）。
const PARAM_TYPES = Object.freeze({
  integer: { type: 'integer' },
  // 账本数量入参：安全整数或十进制整数串（规范写法与超安全整数的拒收由账本编解码处判）。
  quantity: { type: 'union', anyOf: [{ type: 'integer' }, { type: 'string' }] },
  number: { type: 'number' },
  id: { type: 'string' },
  dimension: { type: 'string' },
  ref: { type: 'string' },
  account: { type: 'string' },
  map: { type: 'map', key: { type: 'string' }, value: { type: 'distribution' } },
});

// 原语参数不含 ref 型定义，checkValue 的引用环境用不到；每次现造一份空环境（模块顶层不放 Map/Set，docs/gemini/kickoff-1125.md:64）。
const paramEnv = () => ({ vocab: { index: new Map(), families: new Set() }, kindOf: () => undefined, tableDims: new Map() });

/** 原语参数核对：规格经 PARAM_TYPES 转成类型定义，交公共部件 checkValue 判；认不出的规格一律拒收。 @param {any} spec @param {any} v @returns {boolean} */
function typeOk(spec, v) {
  const def = typeof spec === 'string' && Object.hasOwn(PARAM_TYPES, spec) ? PARAM_TYPES[spec] : undefined;
  if (def === undefined) return false;
  let ok = true;
  checkValue(def, v, paramEnv(), {}, () => { ok = false; });
  return ok;
}

/** @param {Record<string, any>} fields @param {any} effect @returns {boolean} */
function fieldsOk(fields, effect) {
  return Object.keys(fields).every((k) => Object.hasOwn(effect, k) && typeOk(fields[k], effect[k]));
}

/** 按原语条目核一个 effect 的 required、unless、oneOf；不合即抛 E-EFF-PARAM。 */
function checkEffect(prim, effect) {
  const bad = (/** @type {string} */ why) => new KernelError('E-EFF-PARAM', {}, `${prim.op}: ${why}`);
  if (prim.required && !fieldsOk(prim.required, effect)) throw bad('required parameter missing or wrong type');
  for (const u of prim.unless || []) {
    if (effect[u.field] !== u.notEquals && !fieldsOk(u.required || {}, effect)) throw bad(`parameters required unless ${u.field}`);
  }
  for (const group of prim.oneOf || []) {
    if (group.filter((/** @type {any} */ alt) => fieldsOk(alt, effect)).length !== 1) throw bad('oneOf group not satisfied exactly once');
  }
}

// 原语 → 处理函数 分派表（唯一一处；键取 primitives.json 的 op）。处理函数只做 resolve，不直接写状态。
// 处理结果可带 produced：本原语建出的实体 id（resolve 收进本提案产物列表，供后面原语的 {produced: k} 引用）。
/**
 * 单项登记名单（卷二 §2.7 :815、:828；S2-P 修改轮 Q8 乙）：state-owners 在 fact.set 所写路径模式（P.created_props 的 pattern）的顶层键下另登了
 * 「末段通配换成该维度键」的具体模式、且其改写写者不同于通配模式的，该维度有专属写者，fact.set 写它即 E-EFF-PARAM（整笔回滚）。只读登记，不认维度名。
 * @param {any} engine @param {string} entity @param {string} field
 */
function rejectDedicated(engine, entity, field) {
  const [top, ...rest] = engine.P.created_props(entity, field).pattern.split(GRAMMAR_TOKENS.pathSep);
  const own = rewriteOf(engine, top, [...rest.slice(0, -1), field]);
  if (own !== undefined && own !== rewriteOf(engine, top, [...rest.slice(0, -1), GRAMMAR_TOKENS.wildcard])) throw new KernelError('E-EFF-PARAM', {}, `fact.set ${field}: dimension has a dedicated writer (${own}); use its primitive`);
}

/** 推进的停止判据：只读状态与当前分钟，答是否该提前交还控制权（内核不问理由）。 @typedef {(state: object, at: number) => boolean} StopWhen */

/** @type {Record<string, (engine: any, state: any, effect: any, ctx: {seq: number, index: number}) => {begin?: (tx: WriteScope) => void, write?: (tx: WriteScope) => void, advanceMinutes?: number, stopWhen?: StopWhen, produced?: string}>} */
const HANDLERS = {
  time: (engine, state, effect) => {
    if (effect.minutes <= 0) throw new KernelError('E-EFF-PARAM', {}, 'time.minutes must be a positive integer');
    return { advanceMinutes: effect.minutes };
  },
  create: (engine, state, effect, ctx) => {
    const rec = engine.registry && engine.registry.kindIds instanceof Map ? engine.registry.kindIds.get(effect.kind) : undefined;
    const prefix = rec && Array.isArray(rec.idPrefix) ? rec.idPrefix[0] : undefined;
    if (typeof prefix !== 'string') throw new KernelError('E-DIM-REF-MISSING', {}, `kind ${effect.kind}: no id prefix to derive an id`);
    // 到期落账没有请求编号（活动按行动者与时刻定，不按请求定）：不拿别的数顶替，整笔拒收。
    if (!Number.isSafeInteger(ctx.seq)) throw new KernelError('E-EFF-PARAM', {}, 'create: cannot run inside a timed activity (no request number to derive an id from)');
    // 原语目录的 create 不带 id：id = 该种类首个前缀 + 请求编号（同请求内多个 create 追加序号），确定性。
    const id = ctx.index === 0 ? `${prefix}${ctx.seq}` : `${prefix}${ctx.seq}_${ctx.index}`;
    // template 须是该 kind 表里登记的实体行 id（卷二:128、:131；卷九:640）；不是即拒收。mark 不带 template。
    if (Object.hasOwn(effect, 'template')) {
      const tpl = effect.template;
      const tables = engine.registry && engine.registry.tables instanceof Map ? engine.registry.tables : undefined;
      const doc = tables ? tables.get(effect.kind) : undefined;
      const rows = doc && doc.rows !== null && typeof doc.rows === 'object' ? doc.rows : {};
      if (kindOfEntity(engine, state, tpl) !== effect.kind || !Object.hasOwn(rows, tpl)) {
        throw new KernelError('E-DIM-REF-MISSING', {}, `create.template ${JSON.stringify(tpl)}: not a registered ${effect.kind} entity row`);
      }
    }
    // 建行后在同一事务里调装配层注入的 engine.lifecycle.instantiate（规则层按 systems.*.instantiate 登记路由，S1-3c 草案 §5）；没有注入即 E-EFF-PARAM。
    const life = engine.lifecycle;
    if (life === null || typeof life !== 'object' || typeof life.instantiate !== 'function') throw new KernelError('E-EFF-PARAM', {}, 'create: engine.lifecycle.instantiate is not assembled');
    return {
      produced: id,
      write: (tx) => {
        createEntity(state, id, effect.kind, {}, tx, effect.template);
        for (const [field, value] of Object.entries(effect.facts)) setEntityProp(state, id, field, value, tx);
        life.instantiate(state, id, tx);
      },
    };
  },
  // destroy（卷九 :641 实体终止协议）：解析时核实体存在；写入阶段调装配层注入的 engine.lifecycle.destroy（规则层按登记路由，草案 §4.1），没有注入即 E-EFF-PARAM。
  destroy: (engine, state, effect) => {
    kindOfEntity(engine, state, effect.entity);
    const life = engine.lifecycle;
    if (life === null || typeof life !== 'object' || typeof life.destroy !== 'function') throw new KernelError('E-EFF-PARAM', {}, 'destroy: engine.lifecycle.destroy is not assembled');
    return { write: (tx) => { life.destroy(state, effect.entity, tx); } };
  },
  // fact.set（卷九-AI接口.md:636 value 或 delta 二选一；FIX-0B）：专属写者或无改写写者（rewrite:null）的维度解析期即拒（rejectDedicated）；派生维度与一次定下的量另由 writePath 写锁拦（SLIM-1A）；
  // delta 的基值取 dim 有效基值（偏离行 → 实体行与类别行 → 表默认值，卷二:150 取值算法），没有任何基值或基值不是有限数即 E-DIM-UNKNOWN-READ，不拿 undefined 相加；
  // 值的类型、值域与有限性随后由 setEntityProp → writePath 按表头核。
  'fact.set': (engine, state, effect) => {
    rejectDedicated(engine, effect.entity, effect.field);
    return {
      write: (tx) => {
        let value = effect.value;
        if (!Object.hasOwn(effect, 'value')) {
          const base = dim(engine, state, kindOfEntity(engine, state, effect.entity), effect.entity, effect.field).value;
          if (typeof base !== 'number' || !Number.isFinite(base)) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `fact.set ${effect.field}: delta needs a finite numeric base value`);
          value = base + effect.delta;
        }
        setEntityProp(state, effect.entity, effect.field, value, tx);
      },
    };
  },
};

/**
 * 该原语有没有登记处理函数（只读分派表，不暴露表本身）。动作目录加载期据此核「动作可达的原语都有处理函数」（S1-3a；草案 §2.2：防菜单里出现点了必拒的动作）。
 * @param {string} op @returns {boolean}
 */
export function handlesOp(op) {
  return typeof op === 'string' && Object.hasOwn(HANDLERS, op);
}

// 本事务产物引用（S2-H 主会话 Q1 甲；卷九 R9-2.9 勘误：扩到原语的 id 型参数）：参数写成 {produced: k} 即指本提案第 k 个产物（前面原语处理结果的 produced，按出现序）。
const PRODUCED = 'produced';

/**
 * 把 effect 顶层参数里的 {produced: k} 换成本提案第 k 个产物的 id（换后的值是 id 串，随后照常经 checkEffect 按原语条目核类型：落在非 id 型参数上即 E-EFF-PARAM）；
 * k 不是整数或越界即 E-EFF-PARAM（整笔拒收）。不改原 effect，返回换过的浅拷贝。
 * @param {string} op @param {any} effect @param {readonly string[]} produced @returns {any}
 */
function bindProduced(op, effect, produced) {
  const out = { ...effect };
  for (const [name, v] of Object.entries(out)) {
    if (v === null || typeof v !== 'object' || Array.isArray(v) || !Object.hasOwn(v, PRODUCED) || Object.keys(v).length !== 1) continue;
    const k = v[PRODUCED];
    if (!Number.isInteger(k) || k < 0 || k >= produced.length) throw new KernelError('E-EFF-PARAM', {}, `${op}.${name}: produced ${JSON.stringify(k)} is not a product of this proposal (${produced.length} so far)`);
    out[name] = produced[k];
  }
  return out;
}

/** resolve：逐个 effect 核原语与参数并取处理结果。未登记原语或无处理函数一律拒收。 */
function resolve(engine, state, proposal, seq) {
  if (proposal === null || typeof proposal !== 'object' || !Array.isArray(proposal.effects)) throw new KernelError('E-EFF-PARAM', {}, 'proposal.effects must be an array');
  const writes = [];
  // 开始时就发生的写入（如入睡）：只有活动会用，与占住行动者同一事务；到期落账时不再做。
  const begins = [];
  /** @type {string[]} */
  const produced = [];
  let advanceMinutes = 0;
  /** @type {StopWhen[]} */
  const stops = [];
  proposal.effects.forEach((/** @type {any} */ raw, /** @type {number} */ index) => {
    if (raw === null || typeof raw !== 'object' || typeof raw.op !== 'string') throw new KernelError('E-EFF-PRIMITIVE', {}, 'effect needs an op');
    const prim = engine.primitives instanceof Map ? engine.primitives.get(raw.op) : undefined;
    if (!prim) throw new KernelError('E-EFF-PRIMITIVE', {}, `op ${raw.op}: not in primitives catalog`);
    const effect = bindProduced(raw.op, raw, produced);
    checkEffect(prim, effect);
    // 内置表查不到即回落查装配层注入的规则层原语写者（engine.primitiveWriters：op → 处理函数，S2-L 草案 §3 R0）；两处都没有照旧拒收。
    const writers = engine.primitiveWriters instanceof Map ? engine.primitiveWriters : undefined;
    const h = Object.hasOwn(HANDLERS, effect.op) ? HANDLERS[effect.op] : writers ? writers.get(effect.op) : undefined;
    if (!h) throw new KernelError('E-EFF-PRIMITIVE', {}, `op ${effect.op}: no handler registered`);
    const out = h(engine, state, effect, { seq, index });
    if (typeof out.produced === 'string') produced.push(out.produced);
    if (out.begin) begins.push(out.begin);
    if (out.write) writes.push(out.write);
    advanceMinutes += out.advanceMinutes || 0;
    if (out.stopWhen) stops.push(out.stopWhen);
  });
  // 任一判据成立即停；都答完再判（判据可能记着上次看到的量）。
  const stopWhen = stops.length === 0 ? undefined : (/** @type {object} */ st, /** @type {number} */ at) => stops.map((s) => s(st, at)).includes(true);
  return { writes, begins, advanceMinutes, stopWhen };
}

/**
 * 外来输入的唯一处理管线（卷二十七 :742）：先把输入条目单独记进日志簿 → resolve → 单事务 execute → 事务提交后记结果事件
 * （日志簿不随事务回滚）→ 事务外按 advanceMinutes 纯推进 → tickEnd（刻边界）。条目的 kind 只作标签留在日志，这里不按它分支；
 * 玩家指令与推进请求都以效果原语提案 input.proposal 处理；带意图 input.intent 的条目（菜单动作，S1-3a）先经装配层注入的
 * engine.resolveIntent 收窄成提案（可另带一个停止判据 stopWhen，只读状态，复演时按同一状态重新得出），收窄被拒即记拒绝事件（卷二:545 被拒请求按请求编号留在输入序列，复演时同处同样被拒）。
 * 复演对每条输入条目也走这里，意图在复演时按同一目录重新收窄。
 * @param {any} engine @param {any} state @param {import('./save.mjs').LogBook} book
 * @param {{kind: string, proposal?: {effects: Array<Record<string, any>>}, intent?: unknown}} input 不含 seq 的输入条目
 * @returns {{ok: boolean, code?: string, seq: number, advancedMinutes: number, stoppedByWatch?: boolean, facts?: Readonly<Record<string, unknown>>}}
 */
export function processInput(engine, state, book, input) {
  const seq = recordInput(engine, book, input);
  try {
    if (!Object.hasOwn(input, 'intent')) return processProposal(engine, state, book, input.proposal, seq);
    const plan = typeof engine.resolveIntent === 'function' ? engine.resolveIntent(state, input.intent) : { ok: false, code: 'E-ACT-UNKNOWN' };
    if (!plan.ok) {
      appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: plan.code });
      return { ok: false, code: plan.code, seq, advancedMinutes: 0, ...factsField(plan.facts) };
    }
    // 意图收窄另交回的停止判据（可没有）：只随没有行动者的提案交给推进，由 processProposal 核。
    return processProposal(engine, state, book, plan.proposal, seq, typeof plan.stopWhen === 'function' ? plan.stopWhen : undefined);
  } finally {
    tickEnd(engine, state, book);
  }
}

/**
 * 提交意图（菜单动作，S1-3a）：输入条目 {kind: command, intent} 先单独记进日志（卷二十七 :742），再走 processInput 的意图分支。
 * @param {any} engine @param {any} state @param {import('./save.mjs').LogBook} book @param {unknown} intent
 * @returns {{ok: boolean, code?: string, seq: number, advancedMinutes: number, stoppedByWatch?: boolean, facts?: Readonly<Record<string, unknown>>}}
 */
export function submitIntent(engine, state, book, intent) {
  return processInput(engine, state, book, { kind: 'command', intent });
}

/**
 * 提交提案（玩家指令）：输入条目标签 command，走 processInput。
 * @param {any} engine @param {any} state @param {import('./save.mjs').LogBook} book @param {{effects: Array<Record<string, any>>}} proposal
 * @returns {{ok: boolean, code?: string, seq: number, advancedMinutes: number, stoppedByWatch?: boolean, facts?: Readonly<Record<string, unknown>>}}
 */
export function submitProposal(engine, state, book, proposal) {
  return processInput(engine, state, book, { kind: 'command', proposal });
}

// ---- 活动（ALIVE-1；总纲 2.5 clock.schedule：进行中活动到期落账）----
// 带行动者且有耗时的提案是一件活动：开始时校验、做完开始时的写入后把到期的写入试写一遍再撤回（过不了整笔拒，开始时的写入也不留），通过即记 activities.<行动者> 的 effects、start、due 三项；
// 到 due 那一刻由 scheduler.mjs#advance 调 settleActivity，按当时的状态重新校验才落账。每个行动者同一时刻至多一件。
// 只认行动者与时间，不认原语、动作、实体种类或是不是玩家。没有行动者的提案（外来推进请求等）照旧先落账再推进。
// 活动里的提案没有请求编号（NO_SEQ）：同一件活动在一次推进还是分段推进里到期，结果须相同。

const ACTIVITIES = 'activities_due';

/** 拒收事实（errors.mjs#factsOf）只在非空时带上：回给调用方看，不进日志簿条目。 @param {unknown} facts @returns {{facts?: Readonly<Record<string, unknown>>}} */
const factsField = (facts) => (facts !== null && typeof facts === 'object' && Object.keys(facts).length > 0 ? { facts: /** @type {Readonly<Record<string, unknown>>} */ (facts) } : {});
const NO_SEQ = Number.NaN;

/** 提案的行动者：提案自带 actor，否则各原语 actor 参数恰指同一个；没有或不止一个为 null。 @param {{actor?: unknown, effects: ReadonlyArray<Readonly<Record<string, unknown>>>}} proposal @returns {string | null} */
function actorOf(proposal) {
  if (typeof proposal.actor === 'string') return proposal.actor;
  const ids = new Set(proposal.effects.map((e) => e.actor).filter((a) => typeof a === 'string'));
  return ids.size === 1 ? String([...ids][0]) : null;
}

/**
 * 行动者手上是不是正有一件没做完的事（有进行中活动；没有登记活动路径的世界里恒无，同 scheduler.mjs#advance 的 tracked）。
 * 「正忙」只在这里判：startActivity 拒新提案、菜单准入（admitProposal）与意图收窄（rules/act/resolve.mjs）同读这一处。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor @returns {boolean}
 */
export function isBusy(engine, state, actor) {
  return Object.hasOwn(engine.P, ACTIVITIES) && readPath(state, engine.P.activities_due(actor)) !== undefined;
}

/**
 * 提案准入（纯读，不写状态）：与提交时 startActivity 同一套判法——行动者正忙即 E-ACT-BUSY；随后交内核唯一的 resolve 逐个核原语、参数与处理函数，
 * 由各原语的处理函数（内置或规则层写者）做它的解析段。没有请求编号（NO_SEQ，同活动里的提案）。未登记原语或没有处理函数照 resolve 抛 E-EFF-PRIMITIVE，
 * 写者的拒收照原样抛出；过了即无返回值。菜单「此刻做不做得成」经这里问（rules/act/catalog.mjs#verdictOf），规则层不另写准入。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state
 * @param {{effects: ReadonlyArray<Readonly<Record<string, unknown>>>}} proposal @param {string | null} actor 没有行动者为 null（不问正忙）
 */
export function admitProposal(engine, state, proposal, actor) {
  if (actor !== null && isBusy(engine, state, actor)) throw new KernelError('E-ACT-BUSY', {}, `${actor} is in the middle of something`);
  resolve(engine, state, proposal, NO_SEQ);
}

/**
 * 开始一件活动（或立即落账的零耗时提案）。不推进时钟，也不写日志簿：由调用方记（玩家经 processProposal，居民经决策）。
 * 行动者已有进行中活动即 E-ACT-BUSY。minutes 为 0 即已落账，events 是本事务的事件。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state
 * @param {{actor?: unknown, effects: ReadonlyArray<Readonly<Record<string, unknown>>>}} proposal @param {string} actor @param {number} seq 请求编号；没有请求（居民）即 NaN
 * @returns {{ok: boolean, code?: string, minutes: number, events: ReadonlyArray<Readonly<{verb: string, payload: object, targets: readonly string[]}>>, facts?: Readonly<Record<string, unknown>>}}
 */
export function startActivity(engine, state, proposal, actor, seq = NO_SEQ) {
  const { P } = engine;
  const refused = (/** @type {unknown} */ code, /** @type {unknown} */ facts = undefined) => ({ ok: false, code: String(code), minutes: 0, events: [], ...factsField(facts) });
  if (isBusy(engine, state, actor)) return refused('E-ACT-BUSY');
  let plan;
  try {
    plan = resolve(engine, state, proposal, seq);
    // 有请求编号的活动再按没有编号核一遍（活动里不许用编号定 id）；本来就没有编号的，两遍结果一样，不重复。
    if (plan.advanceMinutes > 0 && !Number.isNaN(seq)) plan = resolve(engine, state, proposal, NO_SEQ);
  } catch (e) {
    return refused(reportError(e), factsOf(e));
  }
  // 活动记录到期落账不带停止判据：带判据的推进只走无行动者的提案路径。
  if (plan.stopWhen) return refused('E-EFF-PARAM');
  const { writes, begins, advanceMinutes: minutes } = plan;
  const r = runTransaction(engine, state, (tx) => {
    if (minutes === 0) { for (const w of writes) w(tx); return; }
    for (const b of begins) b(tx);
    // 开始时的写入里行动者没了（如入睡前结算到致死线）：那是真发生的，照样提交；活动不再开始，也不再试写（人没了，到期写入必败，会连开始时的致死一起误回滚）。
    if (readPath(state, P.terminated(actor)) !== undefined) return;
    // 试写：到期时的写入接着开始时的写入做一遍，过不了即整笔拒（连同开始时的写入）；过得了只撤回试写这一段，状态、缓存代号与事件都回到开始时的写入之后。
    const mark = markOf(tx);
    for (const w of writes) w(tx);
    undoSince(tx, mark);
    const start = readPath(state, P.clock_minute());
    writePath(state, P.activities_effects(actor), clone(proposal.effects), tx);
    writePath(state, P.activities_start(actor), start, tx);
    writePath(state, P.activities_due(actor), start + minutes, tx);
  });
  if (!r.ok) return refused(r.code, r.facts);
  if (minutes > 0 && readPath(state, P.activities_due(actor)) === undefined) return { ...refused('E-ACT-CAPACITY'), events: r.events || [] };
  return { ok: true, minutes, events: r.events || [] };
}

/**
 * 规则层登记的活动收尾函数（装配层 engine.activityCleanups，可为空数组）；没有这个字段即装配不全，直接拒（不当作没有收尾）。
 * @param {Parameters<typeof writeScope>[0]} engine @returns {ReadonlyArray<{handler: Function}>}
 */
function activityCleanupsOf(engine) {
  const list = Reflect.get(engine, 'activityCleanups');
  if (!Array.isArray(list)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.activityCleanups must be an array (assembly incomplete)');
  return list;
}

/**
 * 活动到期：按此刻的状态重新校验并落账，与删去活动记录同一事务；过不了即只删记录（时间已经花掉，什么也没做成）。
 * 落账时行动者没了（如先结算亏空到此刻，恰到致死线）：死是真发生的，照样提交，这件事没做成，报 E-ACT-CAPACITY（同 startActivity）。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor
 * @returns {{ok: boolean, code?: string, events: ReadonlyArray<Readonly<{verb: string, payload: object, targets: readonly string[]}>>}}
 */
export function settleActivity(engine, state, actor) {
  const { P } = engine;
  const clear = (/** @type {WriteScope} */ tx) => {
    for (const path of [P.activities_effects(actor), P.activities_start(actor), P.activities_due(actor)]) deleteMatch(engine, state, path.pattern, path.segs, tx);
    // 规则层为进行中活动记的临时状态随活动一起收尾（做成、做不成同一处）。
    for (const cleanup of activityCleanupsOf(engine)) cleanup.handler(engine, state, actor, tx);
  };
  let code;
  let facts;
  try {
    const { writes } = resolve(engine, state, { effects: readPath(state, P.activities_effects(actor)) }, NO_SEQ);
    const r = runTransaction(engine, state, (tx) => { clear(tx); for (const w of writes) w(tx); });
    if (r.ok) {
      const gone = readPath(state, P.terminated(actor)) !== undefined;
      return gone ? { ok: false, code: 'E-ACT-CAPACITY', events: r.events || [] } : { ok: true, events: r.events || [] };
    }
    code = r.code;
    facts = r.facts;
  } catch (e) {
    code = reportError(e);
    facts = factsOf(e);
  }
  const cleared = runTransaction(engine, state, clear);
  if (!cleared.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `activity of ${actor} cannot be cleared`);
  return { ok: false, code: String(code), events: [], ...factsField(facts) };
}

/**
 * submitProposal 的处理段（条目已记）。watch 是调用方另给的停止判据（意图收窄交回的）：与各原语自己给的判据一起交给推进，任一成立即停；
 * 带行动者的提案是活动，活动不带停止判据（同 startActivity），给了即拒。
 * @param {any} engine @param {any} state @param {any} book @param {any} proposal @param {number} seq @param {StopWhen} [watch]
 */
function processProposal(engine, state, book, proposal, seq, watch) {
  const actor = proposal !== null && typeof proposal === 'object' && Array.isArray(proposal.effects) && Object.hasOwn(engine.P, ACTIVITIES)
    && proposal.effects.every((/** @type {unknown} */ e) => e !== null && typeof e === 'object') ? actorOf(proposal) : null;
  if (actor !== null && watch !== undefined) {
    appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: 'E-EFF-PARAM' });
    return { ok: false, code: 'E-EFF-PARAM', seq, advancedMinutes: 0 };
  }
  if (actor !== null) return processActed(engine, state, book, proposal, actor, seq);
  let plan;
  try {
    plan = resolve(engine, state, proposal, seq);
  } catch (e) {
    const code = reportError(e);
    appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code });
    return { ok: false, code, seq, advancedMinutes: 0, ...factsField(factsOf(e)) };
  }
  if (plan.advanceMinutes > 0 && typeof engine.advance !== 'function') {
    appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: 'E-EFF-PARAM' });
    return { ok: false, code: 'E-EFF-PARAM', seq, advancedMinutes: 0 };
  }
  const r = runTransaction(engine, state, (tx) => { for (const w of plan.writes) w(tx); });
  if (!r.ok) {
    appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: r.code });
    return { ok: false, code: r.code, seq, advancedMinutes: 0, ...factsField(r.facts) };
  }
  appendEntry(book, { seq, kind: EVENT_KIND, ok: true, advanceMinutes: plan.advanceMinutes });
  // 事务内经 txEmit 发出的事件随提交按序记进日志簿（卷二 :557；回滚的事务没有这一步）。
  for (const ev of r.events || []) appendEntry(book, { seq, kind: EVENT_KIND, ok: true, verb: ev.verb, payload: ev.payload, targets: ev.targets });
  if (plan.advanceMinutes > 0) {
    /** @type {StopWhen[]} */
    const stops = [];
    if (plan.stopWhen !== undefined) stops.push(plan.stopWhen);
    if (watch !== undefined) stops.push(watch);
    // 任一判据成立即停；都答完再判（判据可能记着上次看到的量）。
    const stop = stops.length === 0 ? undefined : (/** @type {object} */ st, /** @type {number} */ at) => stops.map((s) => s(st, at)).includes(true);
    const a = engine.advance(state, book, plan.advanceMinutes, undefined, stop);
    if (a.ok) return { ok: true, seq, advancedMinutes: a.advancedMinutes, ...(a.stoppedByWatch === true ? { stoppedByWatch: true } : {}) };
    // 推进中途被拒：上面那条 ok:true 已提交，另追加一条如实的失败事件（产品原则一.4、二.4）。
    appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: a.code, advancedMinutes: a.advancedMinutes });
    return { ok: false, code: a.code, seq, advancedMinutes: a.advancedMinutes };
  }
  return { ok: true, seq, advancedMinutes: 0 };
}

/**
 * 有行动者的提案：开始活动后把时钟推到它到期（居民的活动同时各自到期），结果以到期落账为准。零耗时的当场落账。
 * 到期前行动者没了（活动记录随终止删去）即没做成，报 E-ACT-CAPACITY。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {import('./save.mjs').LogBook} book
 * @param {{actor?: unknown, effects: ReadonlyArray<Readonly<Record<string, unknown>>>}} proposal @param {string} actor @param {number} seq
 * @returns {{ok: boolean, code?: string, seq: number, advancedMinutes: number, facts?: Readonly<Record<string, unknown>>}}
 */
function processActed(engine, state, book, proposal, actor, seq) {
  const s = startActivity(engine, state, proposal, actor, seq);
  if (!s.ok) {
    appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: s.code });
    for (const ev of s.events) appendEntry(book, { seq, kind: EVENT_KIND, ok: true, verb: ev.verb, payload: ev.payload, targets: ev.targets });
    return { ok: false, code: s.code, seq, advancedMinutes: 0, ...factsField(s.facts) };
  }
  appendEntry(book, { seq, kind: EVENT_KIND, ok: true, advanceMinutes: s.minutes });
  for (const ev of s.events) appendEntry(book, { seq, kind: EVENT_KIND, ok: true, verb: ev.verb, payload: ev.payload, targets: ev.targets });
  if (s.minutes === 0) return { ok: true, seq, advancedMinutes: 0 };
  const a = engine.advance(state, book, s.minutes, actor);
  if (a.ok && a.settled !== undefined && a.settled.ok) return { ok: true, seq, advancedMinutes: a.advancedMinutes };
  const code = !a.ok ? a.code : a.settled === undefined ? 'E-ACT-CAPACITY' : a.settled.code;
  // 到期落账被拒的失败事件已由 advance 记；推进中途被拒、到期前人没了的在这里记。
  if (!a.ok || a.settled === undefined) appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code, advancedMinutes: a.advancedMinutes });
  return { ok: false, code, seq, advancedMinutes: a.advancedMinutes, ...factsField(a.ok ? a.settled?.facts : undefined) };
}
