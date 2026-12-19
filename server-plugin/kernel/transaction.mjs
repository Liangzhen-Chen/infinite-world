// 事务模块的最小写入层（S1-1 卡 A；卷二 §2.7 :541 拒写处置、:545 唯一事务裸写者）。
// 裸写（赋值、删除）只有两处：memo.mjs 的 txSet / txDelete（由本文件转出），与本文件 writeScope 的撤销；存储模块的全部写入经 txSet / txDelete。
// 作用域不放模块级登记（会触发 c_module_state）：writeScope 把作用域对象 tx 作为参数传给 fn，写函数显式收 tx。
// 事务与提案见下（卡 B1）；日志簿与存档在 save.mjs（卡 B2）。

import { KernelError, reportError, factsOf } from './errors.mjs';
import { noteHalt, requireScope, undoTouches } from './memo.mjs';
import { clone } from './bytes.mjs';
import { checkValue } from './validate/types.mjs';
import { EVENT_KIND, appendEntry, nextRequestSeq, tickEnd } from './save.mjs';
import { newState, kindOfEntity, createEntity, setEntityProp, rewriteOf, readPath, writePath, deleteMatch } from './storage.mjs';
import { dim } from './dimensions.mjs';
import { GRAMMAR_TOKENS } from './handles.mjs';

export { requireScope, txSet, txDelete, txTouch } from './memo.mjs';

/** 一件没做完就断了的活动（interruptActivity 记在作用域里，随事务提交交给调用方落簿、回给等着它的人；事务回滚即丢）。 @typedef {Readonly<{actor: string, code: string, facts: Readonly<Record<string, unknown>>}>} Ended */
/**
 * orders 只有试写作用域才有（tryTransaction；别的作用域为 null）：试写里删过原有键的对象 → 删之前的键序（memo.mjs#txDelete 记），试写撤回后照它把键序排回原样。
 * @typedef {{engine: any, state: any, open: boolean, undo: Array<{obj: any, key: string, had: boolean, old: any}>, touched: Array<import('./memo.mjs').Touch>, events: Array<Readonly<{verb: string, payload: any, targets: readonly string[]}>>, ended: Ended[], past: string[], orders: Map<Record<string, unknown>, string[]> | null}} WriteScope
 */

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
  const tx = { engine, state, open: true, undo: [], touched: [], events: [], ended: [], past: [], orders: null };
  try {
    return fn(tx);
  } catch (e) {
    undoSince(tx, WHOLE);
    throw e;
  } finally {
    tx.open = false;
  }
}

/** 作用域里写到哪儿了（undoSince 用）。 @typedef {{undo: number, touched: number, events: number, ended: number}} Mark */

/** 作用域刚开时的位置：撤回到这里即整笔撤回。 @type {Readonly<Mark>} */
const WHOLE = Object.freeze({ undo: 0, touched: 0, events: 0, ended: 0 });

/** 此刻的位置。 @param {WriteScope} tx @returns {Mark} */
const markOf = (tx) => ({ undo: tx.undo.length, touched: tx.touched.length, events: tx.events.length, ended: tx.ended.length });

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
  tx.ended.length = mark.ended;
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
// 事件收集簿：engine.eventSinks（装配层建的 WeakMap，state → 本次收集到的事件与被打断的活动；同样不放模块级、不挂在 state 上）。

/** 一批提交成功的事务交出来的东西：事件，和这些事务里被打断的活动。 @typedef {{events: Array<Readonly<{verb: string, payload: object, targets: readonly string[]}>>, ended: Ended[]}} Outcome */

/**
 * 收齐 fn 执行期间这个 state 上提交成功的全部事务事件，按提交次序返回（回滚的事务不进）。事件要不要记日志由调用方定；fn 里的代码不用各自回传。
 * 同一 state 不嵌套收集；fn 抛错照抛，收集簿一并撤掉。连同被打断的活动一起要的用 collectOutcome。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {() => void} fn
 * @returns {ReadonlyArray<Readonly<{verb: string, payload: object, targets: readonly string[]}>>}
 */
export function collectEvents(engine, state, fn) {
  return collectOutcome(engine, state, fn).events;
}

/**
 * 同 collectEvents，另交回这期间提交成功的事务里被打断的活动（interruptActivity）：{events, ended}，都按提交次序。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {() => void} fn
 * @param {(out: Outcome) => void} [onFailure] 后面的事务抛错时，先交出已经提交的部分
 * @returns {Outcome}
 */
export function collectOutcome(engine, state, fn, onFailure) {
  const sinks = engine.eventSinks;
  if (sinks.has(state)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'nested event collection');
  /** @type {Outcome} */
  const sink = { events: [], ended: [] };
  sinks.set(state, sink);
  try {
    fn();
  } catch (error) {
    onFailure?.(sink);
    throw error;
  } finally {
    sinks.delete(state);
  }
  return sink;
}

/**
 * 开一笔事务执行 fn(tx)：成功返回 {ok:true, value, events, ended}（events 是本事务经 txEmit 发出的事件，按发出次序；ended 是本事务里被打断的活动，见 interruptActivity）；
 * fn 抛错整笔撤回，带登记码的错误经 report 记被拒码并返回 {ok:false, code}；无登记码的错误撤回后原样抛出。不嵌套：作用域内再调即抛；不重试。
 * @template T
 * @param {any} engine
 * @param {any} state
 * @param {(tx: WriteScope) => T} fn
 * @returns {{ok: boolean, value?: T, code?: any, facts?: Readonly<Record<string, unknown>>, events?: ReadonlyArray<Readonly<{verb: string, payload: any, targets: readonly string[]}>>, ended?: ReadonlyArray<Ended>}}
 */
export function runTransaction(engine, state, fn) {
  const open = engine.openStates;
  if (open.has(state)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'nested transaction');
  open.add(state);
  try {
    /** @type {ReadonlyArray<Readonly<{verb: string, payload: any, targets: readonly string[]}>>} */
    let events = [];
    /** @type {ReadonlyArray<Ended>} */
    let ended = [];
    const value = writeScope(engine, state, (tx) => { const v = fn(tx); events = Object.freeze([...tx.events]); ended = Object.freeze([...tx.ended]); return v; });
    const sink = engine.eventSinks.get(state);
    if (sink !== undefined) { sink.events.push(...events); sink.ended.push(...ended); }
    return { ok: true, value, events, ended };
  } catch (e) {
    return { ok: false, code: reportError(e), facts: factsOf(e) };
  } finally {
    open.delete(state);
  }
}

/**
 * 试写：与 runTransaction 同样开一笔事务做 fn(tx)，做完整笔撤回——状态与缓存代号都回到做之前（undoSince），本作用域的事件与被打断的活动随之丢弃：
 * 不进事件收集簿（engine.eventSinks）、不落日志簿、不占请求编号。fn 抛错同样整笔撤回（writeScope），原样抛出，不经 reportError（试写被拒不是一次真的拒写，不记日志出口）。
 * 连对象的键序也排回原样：撤销把删掉的原有键放回去时会排到对象末尾（内容相同、插入次序变了）；提交进管线的事务被拒时复演会照样重做一遍、两边一致，
 * 试写却不进日志、复演不重做（看没看菜单不该让世界有任何不同），所以删原有键之前先记下键序（memo.mjs#txDelete），撤回后照它排回（restoreOrders）。
 * 与 runTransaction 同一处登记「事务已开」：不嵌套，试写里再开事务照样被拒。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {(tx: WriteScope) => void} fn
 */
function tryTransaction(engine, state, fn) {
  const open = engine.openStates;
  if (open.has(state)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'nested transaction');
  open.add(state);
  /** @type {NonNullable<WriteScope['orders']>} */
  const orders = new Map();
  try {
    writeScope(engine, state, (tx) => { tx.orders = orders; fn(tx); undoSince(tx, WHOLE); });
  } finally {
    // 做完撤回的、抛错由 writeScope 撤回的，到这里内容都已回到原样：只差键序。
    restoreOrders(orders);
    open.delete(state);
  }
}

/**
 * 把试写里删过原有键的对象的键序排回删之前的样子（内容已由撤销还原，键是同一批）：键序已经对的不动；不对的按原序逐个取下再放回。
 * @param {NonNullable<WriteScope['orders']>} orders
 */
function restoreOrders(orders) {
  for (const [obj, keys] of orders) {
    const now = Object.keys(obj);
    if (now.length === keys.length && now.every((k, i) => k === keys[i])) continue;
    for (const k of keys) {
      if (!Object.hasOwn(obj, k)) continue;
      const v = obj[k];
      delete obj[k];
      obj[k] = v;
    }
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

// 原语参数不含 ref 型定义，checkValue 的引用环境用不到；每次现造一份空环境（模块顶层不放 Map/Set，09de055ac:docs/gemini/kickoff-1125.md:64）。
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

/**
 * 推进的停止判据：只读状态与当前分钟，答是否该提前交还控制权。否 = 不停；真 = 停；交回一份事实（对象）= 停，并把这份事实（为什么停）随结果带给调用方。
 * 内核不看事实的内容。判据可另带 due(state, at)：它下一次可能成立的时刻（没有为 null）——推进每一步不跨过这一刻（kernel/scheduler.mjs#advance），
 * 所以按闭式能算出何时成立的判据（如身体的亏空何时到下一档）恰在那一分钟被问到，不因步长错过。
 * 判据还可另带 settle(state, at, tx)：停表那一刻把它据以判停的推演落成状态（如把身体的亏空结算到这一分钟），与停表同一步、单独一个事务；
 * 交还控制权之后读状态的各处（修正、能力、开工准入）看到的就是判停时的那个世界，不是上一整拍的旧数。落完再问一次判据，原因按落账后的世界答。
 * @typedef {((state: object, at: number) => (boolean | Readonly<Record<string, unknown>>)) & {due?: (state: object, at: number) => (number | null), settle?: (state: object, at: number, tx: unknown) => void}} StopWhen
 */

/**
 * 几条停止判据合成一条：都问完再判（判据可能记着上次看到的量），头一条说要停的即它的答案（真或事实），都不停为否；各条的 due 取最早的；各条的 settle 依次都做。
 * @param {ReadonlyArray<StopWhen>} stops @returns {StopWhen}
 */
function firstStop(stops) {
  /** @type {StopWhen} */
  const stop = (st, at) => stops.map((s) => s(st, at)).find((hit) => Boolean(hit)) ?? false;
  const dues = stops.flatMap((s) => (typeof s.due === 'function' ? [s.due] : []));
  if (dues.length > 0) {
    stop.due = (st, at) => {
      const times = dues.flatMap((due) => { const t = due(st, at); return t === null ? [] : [t]; });
      return times.length === 0 ? null : Math.min(...times);
    };
  }
  const settles = stops.flatMap((s) => (typeof s.settle === 'function' ? [s.settle] : []));
  if (settles.length > 0) stop.settle = (st, at, tx) => { for (const settle of settles) settle(st, at, tx); };
  return stop;
}

/**
 * 写者被调用时所处的活动阶段（唯一耗时活动生命周期，见文件末「活动」一节）：admit 是开工准入（零耗时的提案当场落账也是它），settle 是到期结算。
 * 由内核经 ctx.phase 明说，写者不读活动记录去猜自己是开工还是到期。
 */
export const PHASE = Object.freeze({ admit: 'admit', settle: 'settle' });

/**
 * 内核交给写者的上下文：seq、index 是请求编号与本原语在提案里的序号；phase 见 PHASE；start 是这件事的开工分钟（准入时即此刻），elapsed 是开工到此刻过了几分钟；
 * held 是这个原语开工时交回的进行中数据（WriterOut.hold），准入时没有。
 * @typedef {{seq: number, index: number, phase: string, start: number, elapsed: number, held?: unknown}} WriterCtx
 */
/**
 * 写者交回的东西：advanceMinutes 耗时；begin 开工那一刻就发生的写入；hold 要随活动记录存着、结算与打断时原样交还的进行中数据（JSON 值）；
 * write 落账（准入阶段给的用于零耗时当场落账与开工试写，结算阶段给的是到期结算），可交回一份客观事实（如实做几件、要了几件），由内核带回给提交的人。
 * @typedef {{begin?: (tx: WriteScope) => void, write?: (tx: WriteScope) => (void | Readonly<Record<string, unknown>>), hold?: unknown, advanceMinutes?: number, stopWhen?: StopWhen, produced?: string}} WriterOut
 */

/** @type {Record<string, (engine: any, state: any, effect: any, ctx: WriterCtx) => WriterOut>} */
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

/** 此刻开工的阶段（准入）：开工分钟即此刻，还没过时间，也没有存着的进行中数据。 @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @returns {Stage} */
const admitNow = (engine, state) => ({ phase: PHASE.admit, start: readPath(state, engine.P.clock_minute()), elapsed: 0, held: [] });

/** 依次做完各笔落账，把写者交回的事实并成一份（同名键后写的为准）。 @param {ReadonlyArray<NonNullable<WriterOut['write']>>} writes @param {WriteScope} tx @returns {Record<string, unknown>} */
function runWrites(writes, tx) {
  /** @type {Record<string, unknown>} */
  const facts = {};
  for (const w of writes) {
    const out = w(tx);
    if (out === undefined) continue;
    if (out === null || typeof out !== 'object' || Array.isArray(out)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'a write may only hand back a plain object of facts');
    Object.assign(facts, out);
  }
  return facts;
}

/** 一次 resolve 所处的阶段与这件活动的记录（准入时见 admitNow）；held 按原语序号对位。 @typedef {{phase: string, start: number, elapsed: number, held: ReadonlyArray<unknown>}} Stage */

/** resolve：逐个 effect 核原语与参数并取处理结果（按 stage 告诉写者此刻是准入还是结算）。未登记原语或无处理函数一律拒收。 */
function resolve(engine, state, proposal, seq, stage = admitNow(engine, state)) {
  if (proposal === null || typeof proposal !== 'object' || !Array.isArray(proposal.effects)) throw new KernelError('E-EFF-PARAM', {}, 'proposal.effects must be an array');
  const writes = [];
  // 开始时就发生的写入（如入睡）：只有活动会用，与占住行动者同一事务；到期落账时不再做。
  const begins = [];
  /** 各原语开工时交回的进行中数据，按原语序号对位（没有的为 null）。 @type {unknown[]} */
  const holds = proposal.effects.map(() => null);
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
    const held = stage.held[index];
    const out = h(engine, state, effect, { seq, index, phase: stage.phase, start: stage.start, elapsed: stage.elapsed, ...(held === undefined || held === null ? {} : { held }) });
    if (typeof out.produced === 'string') produced.push(out.produced);
    if (out.hold !== undefined && out.hold !== null) holds[index] = out.hold;
    if (out.begin) begins.push(out.begin);
    if (out.write) writes.push(out.write);
    advanceMinutes += out.advanceMinutes || 0;
    if (out.stopWhen) stops.push(out.stopWhen);
  });
  // 任一判据成立即停（firstStop）。
  const stopWhen = stops.length === 0 ? undefined : firstStop(stops);
  return { writes, begins, holds, advanceMinutes, stopWhen };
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
  let haltedSeq;
  try {
    if (!Object.hasOwn(input, 'intent')) return processProposal(engine, state, book, input.proposal, seq);
    const plan = typeof engine.resolveIntent === 'function' ? engine.resolveIntent(state, input.intent) : { ok: false, code: 'E-ACT-UNKNOWN' };
    if (!plan.ok) {
      appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: plan.code });
      return { ok: false, code: plan.code, seq, advancedMinutes: 0, ...factsField(plan.facts) };
    }
    // 意图收窄另交回的停止判据（可没有）：只随没有行动者的提案交给推进，由 processProposal 核。
    return processProposal(engine, state, book, plan.proposal, seq, typeof plan.stopWhen === 'function' ? plan.stopWhen : undefined);
  } catch (error) {
    haltedSeq = seq;
    throw error;
  } finally {
    tickEnd(engine, state, book, haltedSeq);
  }
}

/**
 * 提交意图（菜单动作，S1-3a）：输入条目 {kind: command, intent} 先单独记进日志（卷二十七 :742），再走 processInput 的意图分支。
 * @param {any} engine @param {any} state @param {import('./save.mjs').LogBook} book @param {unknown} intent
 * @returns {{ok: boolean, code?: string, seq: number, advancedMinutes: number, stoppedByWatch?: boolean, facts?: Readonly<Record<string, unknown>>}}
 */
export function submitIntent(engine, state, book, intent) {
  // 上一次请求留下的收尾回执不带到这一次（memo.mjs#noteHalt；见 scheduler.mjs#advance）。
  noteHalt(state, null);
  return processInput(engine, state, book, { kind: 'command', intent });
}

/**
 * 提交提案（玩家指令）：输入条目标签 command，走 processInput。
 * @param {any} engine @param {any} state @param {import('./save.mjs').LogBook} book @param {{effects: Array<Record<string, any>>}} proposal
 * @returns {{ok: boolean, code?: string, seq: number, advancedMinutes: number, stoppedByWatch?: boolean, facts?: Readonly<Record<string, unknown>>}}
 */
export function submitProposal(engine, state, book, proposal) {
  noteHalt(state, null);
  return processInput(engine, state, book, { kind: 'command', proposal });
}

// ---- 活动（唯一耗时活动生命周期；总纲 2.5 clock.schedule：进行中的活动可随时打断、按实结算）----
// 带行动者且有耗时的提案是一件活动。全书的耗时活动只有这一套起止，写者只交各自的差异，不读活动记录去猜自己在哪一步：
//   准入（startActivity）：以 PHASE.admit 问写者，写者做完整的开工校验，交回耗时、开工那一刻的写入 begin、要随活动存着的进行中数据 hold。
//     内核做完 begin，把落账试写一遍再撤回（过不了整笔拒，begin 也不留），通过即记 activities.<行动者> 的 effects、start、due（有 hold 的另记 held）。每个行动者同一时刻至多一件。
//   结算（settleActivity）：到 due 那一刻由 scheduler.mjs#advance 调，以 PHASE.settle 问写者，写者只按此刻实有的结算（不重跑开工准入），可交回一份事实；
//     落账与删去活动记录同一事务，过不了即只删记录（时间已经花掉，什么也没做成）。
//   打断（interruptActivity）：行动者做不下去了——人没了（终止协议调），或能不能自主行动的答案变了（行动者状况的写者经 acrossChange 调）。
//     在引起它的那笔事务里、赶在那笔状况写入之前，问各原语登记的打断写者（engine.interruptWriters，没登记的原语没有要收的尾）、删活动记录，并记进本事务的 ended；
//     按实结算：走到半路的落在已走到的地方，睡到一半的醒来，一件件做的事（做工的批、取用与吃喝的件）已做完的整件照实落账并交回事实，没做完的那一件不算；
//     此刻才发生的状况变化（acrossChange）先收尾再变；过去攒下的账（acrossPast，如亏空按这段时间推进）先记账再收尾，做完的整件落在账上，不被盖回去；
//     等着这件活动的推进（scheduler.mjs#advance 的 watch）就停在这一分钟。
//   推进走不下去（releaseActivity）：等这件活动到期的推进有一步事务被拒、或推进里抛出了错，时钟停住了，这件活动按打断同一口径就此收尾，不留着占住行动者。
//   准入试写（admitProposal）：菜单问「此刻做不做得成」时，把开工那一笔事务（与 startActivity 同一份 openActivity）试写一遍、无条件整笔撤回。
// 只认行动者与时间，不认原语、动作、实体种类或是不是玩家。没有行动者的提案（外来推进请求等）照旧先落账再推进。
// 活动里的提案没有请求编号（NO_SEQ）：同一件活动在一次推进还是分段推进里到期，结果须相同。

const ACTIVITIES = 'activities_due';

/** 拒收事实（errors.mjs#factsOf）与落账事实只在非空时带上：回给调用方看，不进日志簿条目。 @param {unknown} facts @returns {{facts?: Readonly<Record<string, unknown>>}} */
const factsField = (facts) => (facts !== null && typeof facts === 'object' && Object.keys(facts).length > 0 ? { facts: /** @type {Readonly<Record<string, unknown>>} */ (facts) } : {});
const NO_SEQ = Number.NaN;

/** 提案的行动者：提案自带 actor，否则各原语 actor 参数恰指同一个；没有或不止一个为 null。 @param {{actor?: unknown, effects: ReadonlyArray<Readonly<Record<string, unknown>>>}} proposal @returns {string | null} */
function actorOf(proposal) {
  if (typeof proposal.actor === 'string') return proposal.actor;
  const ids = new Set(proposal.effects.map((e) => e.actor).filter((a) => typeof a === 'string'));
  return ids.size === 1 ? String([...ids][0]) : null;
}

/**
 * 行动者手上正做着的活动：{start 开工分钟, due 到期分钟, effects 效果原语清单（只读）}；没有为 null。
 * 只读查「忙到几时、在做什么」经这里，不直接读 activities 的各项；「是不是正忙」只问 isBusy（没有活动即 null，也由 isBusy 判）。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor
 * @returns {Readonly<{start: number, due: number, effects: ReadonlyArray<Readonly<Record<string, unknown>>>}> | null}
 */
export function activityOf(engine, state, actor) {
  if (!isBusy(engine, state, actor)) return null;
  const { P } = engine;
  return Object.freeze({ start: Number(readPath(state, P.activities_start(actor))), due: Number(readPath(state, P.activities_due(actor))), effects: readPath(state, P.activities_effects(actor)) });
}

/** 结算或打断时的阶段：开工分钟、已过分钟与存着的进行中数据都读活动记录。 @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor @param {string} phase @returns {Stage} */
function stageOf(engine, state, actor, phase) {
  const { P } = engine;
  const start = Number(readPath(state, P.activities_start(actor)));
  const held = readPath(state, P.activities_held(actor));
  return { phase, start, elapsed: Number(readPath(state, P.clock_minute())) - start, held: Array.isArray(held) ? held : [] };
}

/** 删去行动者的活动记录（做成、做不成、被打断同一处；随记录存着的进行中数据一起没了）。 @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor @param {WriteScope} tx */
function clearActivity(engine, state, actor, tx) {
  const { P } = engine;
  for (const path of [P.activities_effects(actor), P.activities_start(actor), P.activities_due(actor), P.activities_held(actor)]) deleteMatch(engine, state, path.pattern, path.segs, tx);
}

/**
 * 行动者手上是不是正有一件没做完的事（有进行中活动；没有登记活动路径的世界里恒无，同 scheduler.mjs#advance 的 tracked）。
 * 全书「是不是正忙」只在这里判：startActivity 拒新提案、菜单准入（admitProposal）、意图收窄（rules/act/resolve.mjs）、activityOf、
 * 本文件的状况变化与过去记账（acrossChange、acrossPast）、居民决策（rules/act/mind.mjs）与挂单人在不在忙（rules/economy/trade-mind.mjs）同读这一处；
 * 只读查忙到几时、在做什么的经 activityOf。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor @returns {boolean}
 */
export function isBusy(engine, state, actor) {
  return Object.hasOwn(engine.P, ACTIVITIES) && readPath(state, engine.P.activities_due(actor)) !== undefined;
}

/**
 * 提案准入（问完状态原样：试写整笔撤回）：行动者正忙即 E-ACT-BUSY（与 startActivity 同读 isBusy）；随后交内核唯一的 resolve 逐个核原语、参数与处理函数，
 * 由各原语的处理函数（内置或规则层写者）做它的准入解析段；再把提交时那一笔事务里要做的写入试写一遍（tryTransaction）——有行动者的与 startActivity 同一份（openActivity：
 * 开工写入 begin、落账试写、记活动记录；零耗时的即当场落账），没有行动者的即各原语的落账（同 processProposal）——做完无条件整笔撤回：
 * 状态、缓存代号、事件、日志簿与请求编号都不留痕。只在写入期才拒的（解析段过得了、落账过不了）在这里就拦下，不等到提交。
 * 没有请求编号（NO_SEQ，同活动里的提案）。未登记原语或没有处理函数照 resolve 抛 E-EFF-PRIMITIVE，写者在解析段与写入期的拒收都照原样抛出；过了即无返回值。
 * 开工写入里行动者没了（如先把亏空结算到此刻、已过致死线）不算拒收：提交时那是真发生的、照样提交（见 startActivity），这里同样不抛。
 * 菜单「此刻做不做得成」经这里问（rules/act/catalog.mjs#verdictOf），规则层不另写准入。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state
 * @param {{effects: ReadonlyArray<Readonly<Record<string, unknown>>>}} proposal @param {string | null} actor 没有行动者为 null（不问正忙）
 */
export function admitProposal(engine, state, proposal, actor) {
  if (actor !== null && isBusy(engine, state, actor)) throw new KernelError('E-ACT-BUSY', {}, `${actor} is in the middle of something`);
  const plan = resolve(engine, state, proposal, NO_SEQ);
  tryTransaction(engine, state, (tx) => {
    if (actor === null) runWrites(plan.writes, tx);
    else openActivity(engine, state, proposal, actor, plan, tx);
  });
}

/**
 * 开工那一笔事务里做的事（提交与准入试写同一份：startActivity 提交它，admitProposal 做完整笔撤回）。零耗时的当场落账，交回落账写者的事实；
 * 有耗时的先做开工写入（begin），再把到期落账接着试写一遍后撤回，通过即记活动记录 activities.<行动者> 的 effects、start、due（有 hold 的另记 held）。任何一步过不了即抛，由调用方整笔撤回。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {{effects: ReadonlyArray<Readonly<Record<string, unknown>>>}} proposal
 * @param {string} actor @param {ReturnType<typeof resolve>} plan @param {WriteScope} tx @returns {Record<string, unknown>}
 */
function openActivity(engine, state, proposal, actor, plan, tx) {
  const { P } = engine;
  const { writes, begins, holds, advanceMinutes: minutes } = plan;
  if (minutes === 0) return runWrites(writes, tx);
  for (const b of begins) b(tx);
  // 开始时的写入里行动者没了（如入睡前结算到致死线）：那是真发生的，照样提交；活动不再开始，也不再试写（人没了，到期写入必败，会连开始时的致死一起误回滚）。
  if (readPath(state, P.terminated(actor)) !== undefined) return {};
  // 试写：到期时的写入接着开始时的写入做一遍，过不了即整笔拒（连同开始时的写入）；过得了只撤回试写这一段，状态、缓存代号与事件都回到开始时的写入之后。
  const mark = markOf(tx);
  for (const w of writes) w(tx);
  undoSince(tx, mark);
  const start = readPath(state, P.clock_minute());
  writePath(state, P.activities_effects(actor), clone(proposal.effects), tx);
  writePath(state, P.activities_start(actor), start, tx);
  writePath(state, P.activities_due(actor), start + minutes, tx);
  if (holds.some((h) => h !== null)) writePath(state, P.activities_held(actor), clone(holds), tx);
  return {};
}

/**
 * 开始一件活动（或立即落账的零耗时提案）。不推进时钟，也不写日志簿：由调用方记（玩家经 processProposal，居民经决策）。
 * 行动者已有进行中活动即 E-ACT-BUSY。minutes 为 0 即已落账，events 是本事务的事件，facts 是落账写者交回的事实，ended 是本事务里被打断的别人的活动。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state
 * @param {{actor?: unknown, effects: ReadonlyArray<Readonly<Record<string, unknown>>>}} proposal @param {string} actor @param {number} seq 请求编号；没有请求（居民）即 NaN
 * @returns {{ok: boolean, code?: string, minutes: number, events: ReadonlyArray<Readonly<{verb: string, payload: object, targets: readonly string[]}>>, ended: ReadonlyArray<Ended>, facts?: Readonly<Record<string, unknown>>}}
 */
export function startActivity(engine, state, proposal, actor, seq = NO_SEQ) {
  const { P } = engine;
  const refused = (/** @type {unknown} */ code, /** @type {unknown} */ facts = undefined) => ({ ok: false, code: String(code), minutes: 0, events: [], ended: [], ...factsField(facts) });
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
  const minutes = plan.advanceMinutes;
  const r = runTransaction(engine, state, (tx) => openActivity(engine, state, proposal, actor, plan, tx));
  if (!r.ok) return refused(r.code, r.facts);
  const facts = r.value;
  const ended = r.ended || [];
  const events = r.events || [];
  // 开始时的写入里人没了（如开工前把亏空结算到此刻，已过致死线）：没做成，事实与到期落账里人没了同形 {cause, elapsed, planned}（一分钟也没做）。
  if (minutes > 0 && !isBusy(engine, state, actor)) {
    const gone = readPath(state, P.terminated(actor)) !== undefined;
    return { ...refused('E-ACT-CAPACITY', gone ? { cause: deathCause(state, P, actor, events), elapsed: 0, planned: minutes } : undefined), events, ended };
  }
  return { ok: true, minutes, events, ended, ...factsField(facts) };
}

/**
 * 一笔写入里行动者没了时，回包说的原因：这一笔里终止他的那条事件说的来由（载荷的 source：让他没了的那条状态；没有即终止标记里的 cause）。开工与到期落账同用。
 * @param {unknown} state @param {any} P @param {string} actor @param {ReadonlyArray<Readonly<{payload: object}>>} events @returns {string}
 */
function deathCause(state, P, actor, events) {
  const cause = Object(readPath(state, P.terminated(actor))).cause;
  const died = events.map((e) => Object(e.payload)).find((p) => p.id === actor && p.cause === cause);
  return String(typeof Object(died).source === 'string' ? Object(died).source : cause);
}

/**
 * 活动到期：以结算阶段问写者（按此刻实有的结算）并落账，与删去活动记录同一事务；过不了即只删记录（时间已经花掉，什么也没做成）。
 * 落账时行动者没了（如先结算亏空到此刻，恰到致死线）：死是真发生的，照样提交，这件事没做成，报 E-ACT-CAPACITY（同 startActivity），
 * facts 带 {cause 原因, elapsed 已过分钟, planned 原定分钟}，与中途被打断（interruptActivity）同形。
 * facts 是结算写者交回的事实（做成时）或拒收事实（没做成时）；ended 是这笔落账里被打断的别人的活动。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor
 * @returns {{ok: boolean, code?: string, events: ReadonlyArray<Readonly<{verb: string, payload: object, targets: readonly string[]}>>, ended: ReadonlyArray<Ended>, facts?: Readonly<Record<string, unknown>>}}
 */
export function settleActivity(engine, state, actor) {
  const { P } = engine;
  let code;
  let facts;
  try {
    // 活动记录在落账那一笔里就删了：开工、已过、原定分钟先读出来（人在这一笔里没了时回包要用）。
    const stage = stageOf(engine, state, actor, PHASE.settle);
    const planned = Number(readPath(state, P.activities_due(actor))) - stage.start;
    const { writes } = resolve(engine, state, { effects: readPath(state, P.activities_effects(actor)) }, NO_SEQ, stage);
    /** @type {Record<string, unknown>} */
    let told = {};
    const r = runTransaction(engine, state, (tx) => { clearActivity(engine, state, actor, tx); told = runWrites(writes, tx); });
    if (r.ok) {
      const mark = readPath(state, P.terminated(actor));
      const done = { events: r.events || [], ended: r.ended || [] };
      if (mark === undefined) return { ok: true, ...done, ...factsField(told) };
      // 到期落账的这一笔里人没了（如先把亏空结算到此刻，恰到致死线）：没做成，事实与中途被打断同形 {cause, elapsed, planned}。
      return { ok: false, code: 'E-ACT-CAPACITY', ...done, facts: Object.freeze({ cause: deathCause(state, P, actor, done.events), elapsed: stage.elapsed, planned }) };
    }
    code = r.code;
    facts = r.facts;
  } catch (e) {
    code = reportError(e);
    facts = factsOf(e);
  }
  const cleared = runTransaction(engine, state, (tx) => clearActivity(engine, state, actor, tx));
  if (!cleared.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `activity of ${actor} cannot be cleared`);
  return { ok: false, code: String(code), events: [], ended: [], ...factsField(facts) };
}

/**
 * 规则层登记的打断写者（装配层 engine.interruptWriters：原语 op → 函数，可为空表）；没有这个字段即装配不全，直接拒（不当作没有要收的尾）。
 * @param {Parameters<typeof writeScope>[0]} engine @returns {ReadonlyMap<string, Function>}
 */
function interruptWritersOf(engine) {
  const map = Reflect.get(engine, 'interruptWriters');
  if (!(map instanceof Map)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.interruptWriters must be a map (assembly incomplete)');
  return map;
}

/**
 * 打断行动者手上的活动（见本节开头）；没有活动即什么都不做，返回 false。只在事务里调：与引起它的那笔写入同成同败。
 * cause 是说得出的原因代号（终止原因，或让他做不下去的那条状态、那项能力）。逐个原语问登记的打断写者 (engine, state, effect, {index, start, elapsed, planned, held}) → 一笔写入或没有
 * （如走到半路的人落在已走到的地方），写入可交回事实；再删活动记录、做这些写入。本事务的 ended 记下 {actor, code, facts}：
 * 码是 E-ACT-CAPACITY（行动者做不下去了，与到期落账时人没了同一个码），facts 带 cause、elapsed（已过分钟）、planned（原定分钟）和打断写者交回的事实。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor @param {string} cause @param {Parameters<typeof txEmit>[0]} tx @returns {boolean}
 */
export function interruptActivity(engine, state, actor, cause, tx) {
  return cutActivity(engine, state, actor, cause, tx, true);
}

/**
 * interruptActivity 的做法；settle 为否即不问打断写者、只删活动记录并照记 ended（收尾的写入过不了时用，见 releaseActivity：时间已经花掉，什么也没落成）。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor @param {string} cause @param {Parameters<typeof txEmit>[0]} tx @param {boolean} settle @returns {boolean}
 */
function cutActivity(engine, state, actor, cause, tx, settle) {
  const scope = requireScope(state, tx);
  const act = activityOf(engine, state, actor);
  if (act === null) return false;
  const { start, elapsed, held } = stageOf(engine, state, actor, PHASE.settle);
  const planned = act.due - act.start;
  /** @type {Array<NonNullable<WriterOut['write']>>} */
  const writes = [];
  if (settle) {
    const hooks = interruptWritersOf(engine);
    act.effects.forEach((effect, index) => {
      const hook = hooks.get(String(effect.op));
      const write = hook === undefined ? undefined : hook(engine, state, effect, { index, start, elapsed, planned, ...(held[index] === undefined || held[index] === null ? {} : { held: held[index] }) });
      if (typeof write === 'function') writes.push(write);
    });
  }
  clearActivity(engine, state, actor, tx);
  const facts = runWrites(writes, tx);
  scope.ended.push(Object.freeze({ actor, code: 'E-ACT-CAPACITY', facts: Object.freeze({ ...facts, cause, elapsed, planned }) }));
  return true;
}

/**
 * 推进走不下去时，放开等着到期的那件活动（scheduler.mjs#advance：某一步的事务被拒、或推进里抛出了错，时钟停在这一分钟，等它到期的行动者不能一直被它占着）。
 * 与中途被打断同一口径、单独一笔事务：按已过的时间按实结算、删活动记录、记进 ended（cutActivity）；这笔收尾过不了的（被拒，或收尾的写入自己抛了无登记码的错），
 * 退到只删记录、照记 ended（同到期落账过不了：时间已经花掉，什么也没落成）。提交成功的那一笔的事件与 ended 在这里落簿（logOutcome，seq 是当前请求的编号）。
 * 收尾写入抛过的无登记码的错不吞也不在这里抛：记录删掉、落完簿之后，连同已落簿的那条 ended 一起交回（broken），由调用方照抛——
 * 在这里抛的话，那条 ended（原因、已过与原定分钟）就交不出去了。连记录也删不掉即直接抛。cause 是让推进走不下去的那个码（或错的名字）。
 * 交回 {ended 这件活动的 ended 记录（码与事实；没有活动为 null）, broken 收尾写入抛出的无登记码的错（没有为 null）}。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {import('./save.mjs').LogBook} book @param {number} seq @param {string} actor @param {string} cause
 * @returns {{ended: Ended | null, broken: {error: unknown} | null}}
 */
export function releaseActivity(engine, state, book, seq, actor, cause) {
  if (!isBusy(engine, state, actor)) return { ended: null, broken: null };
  /** 收尾写入抛出的无登记码的错（没有即 null）。 @type {{error: unknown} | null} */
  let broken = null;
  for (const settle of [true, false]) {
    let r;
    try {
      r = runTransaction(engine, state, (tx) => { cutActivity(engine, state, actor, cause, tx, settle); });
    } catch (e) {
      // 无登记码的错（runTransaction 已整笔撤回、原样抛出）：按实结算这一步出的，记下它、退到只删记录；只删记录也抛即照抛。
      if (!settle) throw e;
      broken = { error: e };
      continue;
    }
    if (!r.ok) continue;
    logOutcome(book, seq, r);
    return { ended: (r.ended || []).find((x) => x.actor === actor) ?? null, broken };
  }
  throw new KernelError('E-DIM-STRUCT-FIELD', {}, `activity of ${actor} cannot be cleared`);
}

/**
 * 做一笔会改变行动者身体状况的写入 change()，并核它有没有让行动者手上的活动做不下去：写入前后各问一次 engine.ableNow(state, actor)
 * （规则层注入：此刻能不能自主行动，{ok, reason}），答案变了即打断（走着走着失去清醒；睡着的人被弄醒也是变了），原因取让他不能自主行动的那一条。
 * 次序：先把 change() 试写一遍看答案变不变；变了就撤回这次试写，按写入之前的世界打断（各原语的打断写者看到的是「这件事做到此刻为止」的世界：
 * 睡着的人还睡着，亏空按睡着结算到这一刻；走着的人还醒着），收完尾再把 change() 真做上。所以 change() 须是可以重做的纯写入。
 * 手上没有活动的不问，直接写。行动者状况的写者都经这里写，打断与引起它的写入同一事务。
 * 正在给这个行动者记「过去攒下的账」时（acrossPast）不在这里问：那笔账记完再统一问一次。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor @param {Parameters<typeof txEmit>[0]} tx @param {() => void} change
 */
export function acrossChange(engine, state, actor, tx, change) {
  const { P } = engine;
  if (!isBusy(engine, state, actor)) { change(); return; }
  const scope = requireScope(state, tx);
  if (scope.past.includes(actor)) { change(); return; }
  const ableNow = ableReader(engine);
  const busy = () => isBusy(engine, state, actor);
  const before = ableNow(state, actor);
  const mark = markOf(scope);
  change();
  const after = ableNow(state, actor);
  if (after.ok === before.ok || !busy()) return;
  undoSince(scope, mark);
  interruptActivity(engine, state, actor, String(after.ok ? before.reason : after.reason), tx);
  // 收尾里人没了（如先把亏空结算到这一刻，恰到致死线）：死是真发生的，照样提交；那笔状况写入不再做（已终止的实体一律拒写）。
  if (typeof P.terminated === 'function' && readPath(state, P.terminated(actor)) !== undefined) return;
  change();
}

/** 规则层注入的「此刻能不能自主行动」读口（engine.ableNow）；没有即装配不全，直接拒。 @param {Parameters<typeof writeScope>[0]} engine @returns {(state: object, actor: string) => {ok: boolean, reason: unknown}} */
function ableReader(engine) {
  const ableNow = Reflect.get(engine, 'ableNow');
  if (typeof ableNow !== 'function') throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.ableNow must be a function (assembly incomplete)');
  return ableNow;
}

/**
 * 把一笔过去攒下的账记到行动者身上 settle()（如身体的亏空按过去这段时间推进到此刻）：记账期间不问、不打断（settle 里经 acrossChange 的写入照直写），
 * 记完再问一次能不能自主行动，答案变了即打断，原因取让他不能自主行动的那一条。
 * 次序与 acrossChange 相反：这笔账说的是过去这段时间里攒下的，不是此刻才发生的一笔变化，所以收尾看到的是账已经记上的世界——
 * 这段时间里已经做完的整件（已喝下肚的水）落在这笔账之上，不会被它盖回去；settle 只做一遍，不撤回重做。
 * 手上没有活动的、已在给他记账的（嵌套）直接记。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {string} actor @param {Parameters<typeof txEmit>[0]} tx @param {() => void} settle
 */
export function acrossPast(engine, state, actor, tx, settle) {
  if (!isBusy(engine, state, actor)) { settle(); return; }
  const scope = requireScope(state, tx);
  if (scope.past.includes(actor)) { settle(); return; }
  const ableNow = ableReader(engine);
  const before = ableNow(state, actor);
  scope.past.push(actor);
  try { settle(); } finally { scope.past.pop(); }
  const after = ableNow(state, actor);
  if (after.ok !== before.ok && isBusy(engine, state, actor)) interruptActivity(engine, state, actor, String(after.ok ? before.reason : after.reason), tx);
}

/**
 * 把提交成功的事务交出来的东西按序记进日志簿（卷二 :557；回滚的事务没有这一步）：事件逐条记；被打断的活动各记一条没做成（带行动者，与到期落账被拒同一写法）。
 * 全书往日志簿记事务产出只经这里；复演时同一管线重发同样的条目。
 * @param {import('./save.mjs').LogBook} book @param {number} seq @param {{events?: ReadonlyArray<Readonly<{verb: string, payload: object, targets: readonly string[]}>>, ended?: ReadonlyArray<Ended>}} out
 */
export function logOutcome(book, seq, out) {
  for (const ev of out.events || []) appendEntry(book, { seq, kind: EVENT_KIND, ok: true, verb: ev.verb, payload: ev.payload, targets: ev.targets });
  for (const e of out.ended || []) appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: e.code, actor: e.actor });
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
  /** @type {Record<string, unknown>} */
  let facts = {};
  const r = runTransaction(engine, state, (tx) => { facts = runWrites(plan.writes, tx); });
  if (!r.ok) {
    appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: r.code });
    return { ok: false, code: r.code, seq, advancedMinutes: 0, ...factsField(r.facts) };
  }
  appendEntry(book, { seq, kind: EVENT_KIND, ok: true, advanceMinutes: plan.advanceMinutes });
  logOutcome(book, seq, r);
  if (plan.advanceMinutes > 0) {
    /** @type {StopWhen[]} */
    const stops = [];
    if (plan.stopWhen !== undefined) stops.push(plan.stopWhen);
    if (watch !== undefined) stops.push(watch);
    // 任一判据成立即停（firstStop）；判据交回了停表的事实（为什么停）就并进结果的 facts。
    const stop = stops.length === 0 ? undefined : firstStop(stops);
    const a = engine.advance(state, book, plan.advanceMinutes, undefined, stop);
    if (a.ok) return { ok: true, seq, advancedMinutes: a.advancedMinutes, ...(a.stoppedByWatch === true ? { stoppedByWatch: true } : {}), ...factsField({ ...facts, ...(a.stoppedByWatch === true ? a.stopFacts : undefined) }) };
    // 推进中途被拒：上面那条 ok:true 已提交，另追加一条如实的失败事件（产品原则一.4、二.4）。
    appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: a.code, advancedMinutes: a.advancedMinutes });
    return { ok: false, code: a.code, seq, advancedMinutes: a.advancedMinutes };
  }
  return { ok: true, seq, advancedMinutes: 0, ...factsField(facts) };
}

/**
 * 有行动者的提案：开始活动后把时钟推到它到期（居民的活动同时各自到期），结果以到期结算为准，结算写者交回的事实随成功结果带回。零耗时的当场落账。
 * 到期前这件活动被打断了（人没了、失去清醒）：推进就停在那一分钟，报 E-ACT-CAPACITY，facts 带原因与已过分钟（interruptActivity）。
 * @param {Parameters<typeof writeScope>[0]} engine @param {Parameters<typeof writeScope>[1]} state @param {import('./save.mjs').LogBook} book
 * @param {{actor?: unknown, effects: ReadonlyArray<Readonly<Record<string, unknown>>>}} proposal @param {string} actor @param {number} seq
 * @returns {{ok: boolean, code?: string, seq: number, advancedMinutes: number, facts?: Readonly<Record<string, unknown>>}}
 */
function processActed(engine, state, book, proposal, actor, seq) {
  const s = startActivity(engine, state, proposal, actor, seq);
  if (!s.ok) {
    appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: s.code });
    logOutcome(book, seq, s);
    return { ok: false, code: s.code, seq, advancedMinutes: 0, ...factsField(s.facts) };
  }
  appendEntry(book, { seq, kind: EVENT_KIND, ok: true, advanceMinutes: s.minutes });
  logOutcome(book, seq, s);
  if (s.minutes === 0) return { ok: true, seq, advancedMinutes: 0, ...factsField(s.facts) };
  const a = engine.advance(state, book, s.minutes, actor);
  if (a.ok && a.settled !== undefined && a.settled.ok) return { ok: true, seq, advancedMinutes: a.advancedMinutes, ...factsField(a.settled.facts) };
  const code = !a.ok ? a.code : a.settled === undefined ? 'E-ACT-CAPACITY' : a.settled.code;
  // 到期结算被拒、中途被打断的失败事件已由 advance 记；推进中途被拒的在这里记。
  if (!a.ok || a.settled === undefined) appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code, advancedMinutes: a.advancedMinutes });
  // 没做成也把这件活动收尾时的事实带回（原因、已过与原定分钟、已经落账的整件）：推进中途被拒时时间已经走了、做完的已经入账，不能让提交的人以为什么都没发生（李白 12-13 R2）。
  return { ok: false, code, seq, advancedMinutes: a.advancedMinutes, ...factsField(a.settled?.facts) };
}
