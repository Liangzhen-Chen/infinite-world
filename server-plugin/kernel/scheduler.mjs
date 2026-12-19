// 时间推进（S1-1 卡 B1；卷二十七 :190 heartbeatStepMinutes、卷二十七 :742 推进请求入输入序列、卷二 :1014 clockMinute）。
// 推进在事务外调用：外来推进请求（advanceRequest）按效果原语 time 走 processInput，提交后由 advance 按步长分步，每步一个事务；时钟只经存储层 writePath 写，路径来自 engine.P（卷二 :536）。

import { codeOf, KernelError } from './errors.mjs';
import { matchPaths, readPath, writePath } from './storage.mjs';
import { noteHalt, stateIndex } from './memo.mjs';
import { GRAMMAR_TOKENS } from './handles.mjs';
import { collectOutcome, isBusy, logOutcome, processInput, releaseActivity, runTransaction, settleActivity } from './transaction.mjs';
import { EVENT_KIND, appendEntry, nextRequestSeq } from './save.mjs';

/** 时钟分钟（卷二 :1014）。 @param {any} engine @param {any} state @returns {number} */
export function clockMinute(engine, state) {
  const { P } = engine;
  return readPath(state, P.clock_minute());
}

/**
 * 初始化时钟（登记写者 scheduler.mjs；在世界创建事务里、state.genesis.genesisMinute 写入之后调）：时钟取第 0 日时刻（卷十 R10-1.2、R10-12.5，不取代码常量）。
 * genesisMinute 未写或不是整数即 E-DIM-UNKNOWN-READ。 @param {any} engine @param {any} state @param {any} tx
 */
export function initClock(engine, state, tx) {
  const { P } = engine;
  const genesis = readPath(state, P.genesis_genesisMinute());
  if (!Number.isInteger(genesis)) throw new KernelError('E-DIM-UNKNOWN-READ', {}, 'initClock: state.genesis.genesisMinute is not written');
  writePath(state, P.clock_minute(), genesis, tx);
}

/** 分钟数与步长核对：minutes 须正整数；步长非正整数即抛（卷二十七 :190 取值域 ≥1；装配期已核，这里防 engine 被别处构造）。 */
function checkAdvance(engine, minutes) {
  if (!Number.isInteger(minutes) || minutes <= 0) throw new KernelError('E-EFF-PARAM', {}, 'advance minutes must be a positive integer');
  const stepMax = engine.host.heartbeatStepMinutes;
  if (!Number.isInteger(stepMax) || stepMax < 1) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, 'heartbeatStepMinutes must be an integer >= 1');
  return stepMax;
}

// 节拍钩子登记项的函数引用写法 "<文件>#<函数>"（与 state-owners systems.*.cadenceHook.handler 对得上）。
const HANDLER_REF_SEP = '#';

/**
 * 节拍钩子登记项（S2-N1；卷二十 :505–:506）：由声明钩子的规则模块导出、经各域 manifest 的 cadenceHooks 交装配层，
 * 装配层按 systems.*.cadenceHook 认函数并读节拍，装成 engine.cadenceHooks 交 advance。handlerRef 须是 "<文件>#<函数>"、handler 须是函数，否则 E-DIM-STRUCT-FIELD。
 * @param {string} handlerRef @param {(engine: unknown, state: unknown, tx: unknown, boundaryMinute: number) => void} handler @returns {Readonly<{handlerRef: string, handler: Function}>}
 */
export function registerCadenceHook(handlerRef, handler) {
  const at = typeof handlerRef === 'string' ? handlerRef.indexOf(HANDLER_REF_SEP) : -1;
  if (!(at > 0 && at === handlerRef.lastIndexOf(HANDLER_REF_SEP) && at < handlerRef.length - 1) || typeof handler !== 'function') {
    throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'cadence hook entry: needs "<file>#<function>" and a function');
  }
  return Object.freeze({ handlerRef, handler });
}

/**
 * 节拍钩子距下一个节拍边界的分钟数（卷二十 :505–:506 规则 2、3）：钩子 h 在满足 (minute − phaseOffset) mod cadence = 0 的刻运行；返回 1..cadence。
 * @param {{cadence: number, phaseOffset: number}} h @param {number} minute @returns {number}
 */
function toNextBeat(h, minute) {
  const r = (((minute - h.phaseOffset) % h.cadence) + h.cadence) % h.cadence;
  return h.cadence - r;
}

const ACTIVITIES = 'activities_due';
const DUE_QUEUE = 'kernel/scheduler.mjs#queueOf:';

/**
 * 按时刻排的队列：各人的时刻、每个时刻有谁、出现过的时刻的小顶堆（每个时刻恰一项；空了的桶留到排到堆顶时才删）。
 * @typedef {{at: Map<string, number>, buckets: Map<number, Set<string>>, heap: number[]}} DueQueue
 */
/** 某个实体在登记路径上的时刻（如 engine.P.activities_due），`*` 是全部实体；路径须是「顶层键.实体.字段」。 @typedef {(id: string) => import('./types.d.ts').StatePath<string>} DuePath */

/** 把 minute 放进小顶堆。 @param {number[]} heap @param {number} minute */
function heapPush(heap, minute) {
  let i = heap.length;
  while (i > 0 && heap[(i - 1) >> 1] > minute) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; }
  heap[i] = minute;
}

/** 去掉小顶堆的堆顶。 @param {number[]} heap */
function heapDrop(heap) {
  const last = Number(heap.pop());
  if (heap.length === 0) return;
  let i = 0;
  for (let c = 1; c < heap.length; c = 2 * i + 1) {
    if (c + 1 < heap.length && heap[c + 1] < heap[c]) c += 1;
    if (heap[c] >= last) break;
    heap[i] = heap[c];
    i = c;
  }
  heap[i] = last;
}

/** 把一个实体挪到 minute（undefined 即没有时刻，移出）。 @param {DueQueue} q @param {string} id @param {number | undefined} minute */
function enqueue(q, id, minute) {
  const old = q.at.get(id);
  if (old === minute) return;
  if (old !== undefined) q.buckets.get(old)?.delete(id);
  if (minute === undefined) { q.at.delete(id); return; }
  q.at.set(id, minute);
  const bucket = q.buckets.get(minute);
  if (bucket !== undefined) { bucket.add(id); return; }
  q.buckets.set(minute, new Set([id]));
  heapPush(q.heap, minute);
}

/**
 * 某条时刻路径上全部实体的队列。由状态推出，可随时重建，不进存档；写一个人只改这一个人（memo.mjs#stateIndex），事务撤回也跟着改回。
 * @param {Parameters<typeof matchPaths>[0]} engine @param {Parameters<typeof matchPaths>[1]} state @param {DuePath} pathOf @returns {DueQueue}
 */
function queueOf(engine, state, pathOf) {
  const { pattern, segs } = pathOf(GRAMMAR_TOKENS.wildcard);
  const build = () => {
    /** @type {DueQueue} */
    const q = { at: new Map(), buckets: new Map(), heap: [] };
    for (const { keys, value } of matchPaths(engine, state, pattern, {})) enqueue(q, keys[0], Number(value));
    return q;
  };
  return stateIndex(state, DUE_QUEUE + pattern, segs[0], build, (q, id) => {
    const value = readPath(state, pathOf(id));
    enqueue(q, id, value === undefined ? undefined : Number(value));
  });
}

/**
 * 最早的时刻；一个也没有为 null。活动到期与居民的决策时刻同用。
 * @param {Parameters<typeof queueOf>[0]} engine @param {Parameters<typeof queueOf>[1]} state @param {DuePath} pathOf @returns {number | null}
 */
export function firstDue(engine, state, pathOf) {
  const { heap, buckets } = queueOf(engine, state, pathOf);
  while (heap.length > 0 && buckets.get(heap[0])?.size === 0) { buckets.delete(heap[0]); heapDrop(heap); }
  return heap.length === 0 ? null : heap[0];
}

/**
 * 时刻不晚于 at 的实体：按时刻升序，同刻按 id 升序，与进队先后无关（重建与增量给的次序相同）。只看堆里不晚于 at 的几项，不过一遍所有人。
 * @param {Parameters<typeof queueOf>[0]} engine @param {Parameters<typeof queueOf>[1]} state @param {DuePath} pathOf @param {number} at @returns {string[]}
 */
export function dueBy(engine, state, pathOf, at) {
  const { heap, buckets } = queueOf(engine, state, pathOf);
  /** @type {number[]} */
  const minutes = [];
  const walk = (/** @type {number} */ i) => { if (i < heap.length && heap[i] <= at) { minutes.push(heap[i]); walk(2 * i + 1); walk(2 * i + 2); } };
  walk(0);
  return minutes.sort((a, b) => a - b).flatMap((m) => [...(buckets.get(m) ?? [])].sort());
}

/**
 * 同一分钟里几个行动者谁先：按 engine.tieOrder（五段抽取键）升序，不按 id，免得 id 小的总占先。
 * @param {Parameters<typeof matchPaths>[0]} engine @param {Parameters<typeof matchPaths>[1]} state @param {ReadonlyArray<string>} actors @param {number} at @returns {string[]}
 */
function inTieOrder(engine, state, actors, at) {
  if (actors.length < 2) return [...actors];
  const tie = new Map(actors.map((a) => [a, String(engine.tieOrder(state, a, at))]));
  return [...actors].sort((a, b) => (String(tie.get(a)) < String(tie.get(b)) ? -1 : 1));
}

/**
 * 纯推进 minutes 分钟，不记输入（提交后推进调它；外来推进请求走 advanceRequest）：每步取 min(heartbeatStepMinutes, 余下分钟, 各节拍钩子到下一个节拍的分钟数)（卷二十 :505 规则 2 的钩子节拍一半；到期堆一半归 S2-D）。
 * 每步一个事务：先调逐步钩子 engine.advanceHooks，写时钟，新时钟恰是某节拍钩子的边界即按 engine.cadenceHooks 的次序（装配层已排好）在同一事务里调它 fn(engine, state, tx, 边界分钟)。
 * 步长另以最近一件活动的到期时刻和最近一次决策时刻（engine.agenda.nextAt）为限；时钟与节拍提交后，恰在此刻到期的活动逐件各用一个事务结算（settleActivity），一件落不成不牵连别的；
 * watch 是调用方关心的行动者，它那件活动的结果放在返回值 settled 里：到期结算的结果，或中途被打断（transaction.mjs#interruptActivity：人没了、失去清醒）的 {ok:false, code, facts}；
 * 被打断的那一步走完就停，advancedMinutes 是实际走的分钟数（不把剩下的时间空转完）。这一步里被打断的人与活动刚结束的人一样，接着就拿主意。
 * stopWhen 是调用方给的停止判据（只读状态）：每步在节拍提交后问一次、落账与决策后再问一次（同一步里的增减不互相盖掉），任一次说要停（真，或交回一份停表的事实）即走完本步后停，advancedMinutes 是实际走的分钟数，并带 stoppedByWatch: true（走满自然收尾的不带）；判据交回了事实的另带 stopFacts（先成立的那一次的）。
 * 判据带 settle 的，停表前先用一个事务做它（把判停所据的推演落成状态），事件照样落簿，落完再问一次判据取原因。
 * 该步钩子经 txEmit 发出的事件随该步提交按序记进日志簿，与 transaction.mjs#processProposal 同一落簿写法（transaction.mjs#logOutcome，卷二 :557；FIX-0B），
 * 编号取当前请求的编号（日志最后一条的 seq）；复演时同一管线重发同样的条目。某步被拒则该步整步作废（事件随之丢弃），时钟停在上一步，返回 {ok:false, code, advancedMinutes}（已走的分钟照留）；
 * watch 手上等着到期的那件活动不留着占住他：按中途被打断同一口径就此收尾（transaction.mjs#releaseActivity：按已过的时间按实结算、删活动记录、事件照样落簿），结果同样放在 settled；停表结算（stopWhen.settle）那一笔被拒同此。
 * 推进里抛出了错也一样（无登记码的错不成其为「被拒」，事务入口撤回后原样抛出；逐步钩子、节拍钩子、到期落账、决策、停止判据哪一处抛的都算）：先放开 watch 的活动并落簿，再把这条错原样抛出，不吞——
 * 不论推进是怎么结束的（返回或抛出），都不留下一件没人等的活动占着行动者。分钟数与步长不合（还没开始推）的照旧直接抛，不动活动。
 * 抛出去的那条错带不走返回值：时间走了几分钟、watch 的活动收尾成什么样，另按 state 记一份收尾回执（memo.mjs#noteHalt，不挂在 state 上、不进日志簿），
 * 给接这条错的出口取用（takeHalt，读一次即清）；一分钟没走、也没有活动可收的不记。每次推进开头先清掉上一份。
 * @param {any} engine @param {any} state @param {import('./save.mjs').LogBook} book 日志簿（只追加本推进各步的事件，不记输入） @param {number} minutes @param {string} [watch] @param {import('./transaction.mjs').StopWhen} [stopWhen]
 * @returns {{ok: boolean, advancedMinutes: number, code?: any, stoppedByWatch?: boolean, stopFacts?: Readonly<Record<string, unknown>>, settled?: {ok: boolean, code?: string, facts?: Readonly<Record<string, unknown>>}}}
 */
export function advance(engine, state, book, minutes, watch, stopWhen) {
  const stepMax = checkAdvance(engine, minutes);
  noteHalt(state, null);
  const startAt = readPath(state, engine.P.clock_minute());
  // 同刻后面的行动者可能抛错。正常返回与停机回执共用这一份结果，落账或打断时就记下。
  /** @type {Pick<ReturnType<typeof advance>, 'settled'>} */
  const progress = {};
  // 放开 watch 手上等着到期的那件活动（transaction.mjs#releaseActivity，与中途被打断同一口径、事件照样落簿，编号取当前请求的），交回它的结果；
  // 已经落账或被打断的保留原结果。收尾写入自己抛过无登记码的错时，先记下结果再抛错。
  const release = (/** @type {string} */ cause) => {
    if (watch === undefined || progress.settled !== undefined) return progress.settled;
    const out = releaseActivity(engine, state, book, nextRequestSeq(book) - 1, watch, cause);
    if (out.ended !== null) progress.settled = { ok: false, code: out.ended.code, facts: out.ended.facts };
    if (out.broken !== null) throw out.broken.error;
    return progress.settled;
  };
  try {
    return stepThrough(engine, state, book, minutes, stepMax, watch, stopWhen, progress, release);
  } catch (e) {
    // 收尾里另出的错不盖过原来的错（releaseActivity 先删记录、落簿）：照抛的是让推进走不下去的这一条。
    try { release(causeOf(e)); } catch { /* 原来的错照抛 */ }
    const advancedMinutes = readPath(state, engine.P.clock_minute()) - startAt;
    if (advancedMinutes > 0 || progress.settled !== undefined) noteHalt(state, Object.freeze({ advancedMinutes, settled: progress.settled }));
    throw e;
  }
}

export { takeHalt } from './memo.mjs';

/** 抛出的错说得出的名字（收尾时记作原因）：内核拒写取它的登记码，别的错取错的名字（如 TypeError），不是错误对象即 unknown。 @param {unknown} e @returns {string} */
const causeOf = (e) => codeOf(e) ?? (e instanceof Error ? e.name : 'unknown');

/**
 * advance 的逐步推进本体（见 advance）；stepMax 是已核过的步长，release 是 advance 给的「放开 watch 的活动」（交回它的结果）。
 * @param {Parameters<typeof advance>[0]} engine @param {Parameters<typeof advance>[1]} state @param {import('./save.mjs').LogBook} book @param {number} minutes @param {number} stepMax @param {string | undefined} watch @param {import('./transaction.mjs').StopWhen | undefined} stopWhen
 * @param {Pick<ReturnType<typeof advance>, 'settled'>} progress
 * @param {(cause: string) => ReturnType<typeof advance>['settled']} release
 * @returns {ReturnType<typeof advance>}
 */
function stepThrough(engine, state, book, minutes, stepMax, watch, stopWhen, progress, release) {
  const { P } = engine;
  const tracked = Object.hasOwn(P, ACTIVITIES);
  /** @type {ReadonlyArray<{fn: Function, cadence: number, phaseOffset: number}>} */
  const beats = Array.isArray(engine.cadenceHooks) ? engine.cadenceHooks : [];
  let done = 0;
  while (done < minutes) {
    const now = readPath(state, P.clock_minute());
    const next = tracked ? firstDue(engine, state, P.activities_due) : null;
    const wake = engine.agenda === undefined ? null : engine.agenda.nextAt(state);
    // 停止判据自己说的下一次可能成立的时刻（StopWhen.due）：这一步不跨过它。
    const hint = stopWhen === undefined || typeof stopWhen.due !== 'function' ? null : stopWhen.due(state, now);
    const span = Math.min(minutes - done, next === null ? Infinity : Math.max(0, next - now), wake === null ? Infinity : Math.max(1, wake - now), hint === null ? Infinity : Math.max(1, hint - now));
    const step = beats.reduce((m, h) => Math.min(m, toNextBeat(h, now)), Math.min(stepMax, span));
    const at = now + step;
    const seq = nextRequestSeq(book) - 1;
    /** 这一步里被打断的活动的行动者（按发生次序）。 @type {string[]} */
    const cut = [];
    // 一批提交成功的事务交出来的东西落簿；其中被打断的活动记下是谁，是 watch 的那件即它的结果。
    const note = (/** @type {Parameters<typeof logOutcome>[2]} */ out) => {
      logOutcome(book, seq, out);
      for (const e of out.ended || []) {
        cut.push(e.actor);
        if (e.actor === watch) progress.settled = { ok: false, code: e.code, facts: e.facts };
      }
    };
    // 这一步有事务被拒、推进走不下去：已走的时间照留，时钟停在这一分钟；watch 手上等着到期的那件活动就此收尾（release），
    // 结果放进 settled，不留着占住他——之后他照常能等、能做别的。走到这里时 watch 的活动还没有结果（有了结果的那一步已经返回）。
    const halt = (/** @type {unknown} */ code) => ({ ok: false, code, advancedMinutes: done, settled: release(String(code)) });
    // 到期或已逾期的活动（next <= now）这一步不走时间：时钟不动、节拍钩子不重复触发，只落账（时钟不许倒流）。
    const r = step === 0 ? { ok: true, events: [] } : runTransaction(engine, state, (tx) => {
      for (const hook of engine.advanceHooks) hook(engine, state, tx, step);
      writePath(state, P.clock_minute(), at, tx);
      for (const h of beats) if (toNextBeat(h, at) === h.cadence) h.fn(engine, state, tx, at);
    });
    if (!r.ok) return halt(r.code);
    note(r);
    done += step;
    const stopAtBeat = stopWhen === undefined ? false : stopWhen(state, at);
    const ended = inTieOrder(engine, state, tracked ? dueBy(engine, state, P.activities_due, at) : [], at);
    // 总纲 §1.3.3，李白 #152 R3 裁定。仅隔离个体落账、决策抛出的异常，登记码不影响隔离。全局步进和节拍仍按事务停机。
    // 为防同一故障每分钟重入，撤当前唤醒，不定时重试。自主资格保留，依赖后续事件重新唤醒，具体规则修复后不再触发。
    // watch 仍由 advance 收尾，确保 takeHalt 能带回它的事实。其余活动用同一打断写者，失败时同样退到只删记录。
    /** @type {Map<string, unknown>} */
    const faults = new Map();
    const interrupt = (/** @type {string} */ actor, /** @type {string} */ phase, /** @type {unknown} */ error) => {
      const cause = causeOf(error);
      appendEntry(book, { seq, kind: EVENT_KIND, ok: false, actor, phase, cause });
      if (actor === watch) throw error;
      faults.set(actor, error);
      const { broken } = releaseActivity(engine, state, book, seq, actor, cause);
      if (broken !== null) appendEntry(book, { seq, kind: EVENT_KIND, ok: false, actor, phase: 'interrupt', cause: causeOf(broken.error) });
    };
    for (const actor of ended) {
      // 前面的落账可能让后面的人没了、做不下去了（活动记录已随打断删去），落账前再看一眼。
      if (!isBusy(engine, state, actor)) continue;
      let out;
      try {
        out = settleActivity(engine, state, actor);
      } catch (error) {
        interrupt(actor, 'settle', error);
        continue;
      }
      note(out);
      if (!out.ok) appendEntry(book, { seq, kind: EVENT_KIND, ok: false, code: out.code, actor });
      if (actor === watch) progress.settled = out;
    }
    // 落账都做完，再让此刻该拿主意的行动者（到了决策时刻的、活动刚结束的、活动被打断的）逐个决定：看到的都是同一刻落完账的世界。
    // 决定过程里又有人的活动被打断的，接着让他们拿主意（只问这几个人，直到没有新的）。
    if (engine.agenda !== undefined) {
      /** @type {ReadonlySet<string> | null} 只让这几个人拿主意；头一轮不限 */
      let only = null;
      for (let woken = [...ended, ...cut]; only === null || woken.length > 0; only = new Set(woken)) {
        const from = cut.length;
        for (const actor of inTieOrder(engine, state, engine.agenda.dueAt(state, at, woken).filter((/** @type {string} */ a) => only === null || only.has(a)), at)) {
          // 决定过程里提交成功的事务事件全部落簿（按提交次序）；不靠决策层自己回传，漏不掉。
          if (faults.has(actor)) continue;
          try {
            note(collectOutcome(engine, state, () => { engine.agenda.decide(state, actor, at); }, note));
          } catch (error) {
            interrupt(actor, 'decide', error);
          }
        }
        woken = cut.slice(from);
      }
    }
    if (faults.size > 0) {
      // 同刻其他人也可能唤醒出错者，待本轮结束再统一撤销。
      engine.agenda?.cancel(state, [...faults.keys()]);
      throw faults.values().next().value;
    }
    // 等着的那件活动有了结果（到期结算了，或中途被打断了）：停在这一分钟。
    if (progress.settled !== undefined) return { ok: true, advancedMinutes: done, settled: progress.settled };
    // 停止判据：节拍提交后问过一次（stopAtBeat），落账与决策后再问一次；先成立的那一次的答案算数。判据交回了事实（为什么停）就一并带回。
    const stopNow = stopWhen === undefined ? false : stopWhen(state, at);
    let hit = stopAtBeat || stopNow;
    if (hit && stopWhen !== undefined && typeof stopWhen.settle === 'function') {
      // 停表那一刻：判据据以判停的推演落成状态（transaction.mjs 的 StopWhen.settle），交还控制权后读到的就是这一刻的世界；落完再问一次，原因按落账后的世界答。
      const fix = stopWhen.settle;
      const s = runTransaction(engine, state, (tx) => fix(state, at, tx));
      if (!s.ok) return halt(s.code);
      note(s);
      hit = stopWhen(state, at) || hit;
    }
    if (hit) return { ok: true, advancedMinutes: done, settled: progress.settled, stoppedByWatch: true, ...(typeof hit === 'object' ? { stopFacts: hit } : {}) };
  }
  return { ok: true, advancedMinutes: done, settled: progress.settled };
}

/**
 * 外来推进请求（玩家等待、心跳；卷二十七 :742–:743）：minutes 不合即抛、不记条目；合则按效果原语 time 记成输入条目
 * {kind:'advance', proposal:{effects:[{op:'time', minutes}]}}，走与玩家指令同一条处理管线 transaction.mjs#processInput。
 * @param {any} engine @param {any} state @param {import('./save.mjs').LogBook} book @param {number} minutes
 * @returns {{ok: boolean, code?: string, seq: number, advancedMinutes: number}}
 */
export function advanceRequest(engine, state, book, minutes) {
  checkAdvance(engine, minutes);
  return processInput(engine, state, book, { kind: 'advance', proposal: { effects: [{ op: 'time', minutes }] } });
}
