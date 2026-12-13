// 原语写者登记（S2-L 草案 §3 R0）：规则层登记效果原语的处理函数，内核 kernel/transaction.mjs resolve 在内置 HANDLERS 查不到时回落查 engine.primitiveWriters。
// 写法与建档实例化、终止清理同一条路：登记项由声明它的模块导出、在本域 manifest 收齐，装配层（rules/load/mount.mjs）按 state-owners
// systems.<名>.primitiveWriter {ops, handler} 认函数装成 op → 函数 的表。换原语写者的装配只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { handlesOp } from '../../kernel/transaction.mjs';
import { handlerEntry } from '../lifecycle/terminate.mjs';

// state-owners systems.<名> 下原语写者的登记字段（草案 §3），与打断写者的登记字段（同形 {ops, handler}）。
const WRITER_FIELD = 'primitiveWriter';
const INTERRUPT_FIELD = 'interruptWriter';

/**
 * 原语写者的登记项（与 registerInstantiator 同形）：返回冻结的 {handlerRef, handler}；handler 形状同内核 HANDLERS（kernel/transaction.mjs 的 WriterCtx、WriterOut）：
 * (engine, state, effect, ctx) → {advanceMinutes?, begin?, hold?, write?}。ctx.phase 由内核明说此刻是开工准入还是到期结算（transaction.mjs#PHASE），写者不读活动记录去猜；
 * begin 是活动开始时就发生的写入，hold 是随活动存着、结算时经 ctx.held 交还的进行中数据，write 落账并可交回一份事实。
 * @param {string} handlerRef "<文件>#<函数>" @param {Function} handler @returns {Readonly<{handlerRef: string, handler: Function}>}
 */
export function registerPrimitiveWriter(handlerRef, handler) {
  return handlerEntry(handlerRef, handler);
}

// 写者世界状态上的拒绝（不够、不在、做不了、还没建）；别的错（参数、数据坏）不在此列。
const REFUSALS = Object.freeze(['E-ACT-PRECONDITION', 'E-ACT-CAPACITY', 'E-ACT-WRITER-NOT-READY']);

/**
 * 世界或身体不许可的（写者会拒的）即 null，别的错照抛。全规则层「试着排一份计划、排不成就算了」都用这一个
 * （居民掂量一件事做不做得成、打断写者看还有没有可落的账）。
 * @template T @param {() => T} f @returns {T | null}
 */
export function possible(f) {
  try { return f(); } catch (e) {
    if (e instanceof KernelError && REFUSALS.includes(e.code)) return null;
    throw e;
  }
}

/**
 * 一件可以一件件（一批批）做的事被打断时，已经做完的整件数：⌊要做的件数 × min(已过分钟, 原定分钟) ÷ 原定分钟⌋（各件耗时相同；没做完的那一件不算）。
 * 已过分钟封顶在原定分钟（与走到半路的落位 travel/trip.mjs#walkedTo 同一口径）：工夫已经花满、恰在到期那一分钟被打断的（到期分钟落在整拍上，
 * 整拍钩子先于到期结算），全部做完的都算，不因为差这一步结算就一件不得。
 * 打断写者共用（craft 的批、take 与 ingest 的件）：这条换算只在这里（总纲 2.5：进行中的活动可随时打断、按实结算）。
 * @param {number} asked 开工时要做的件数 @param {{elapsed: number, planned: number}} ctx 内核交来的已过分钟与原定分钟 @returns {number}
 */
export function wholeDone(asked, { elapsed, planned }) {
  return planned > 0 && elapsed > 0 ? Math.floor((asked * Math.min(elapsed, planned)) / planned) : 0;
}

/**
 * 打断写者的登记项（与原语写者同形）：活动做到一半行动者做不下去时（kernel/transaction.mjs#interruptActivity），这个原语要收的尾。
 * handler (engine, state, effect, {index, start, elapsed, planned, held}) → 一笔写入 (tx) => 事实或无；没有要收的尾的原语不登记。
 * @param {string} handlerRef "<文件>#<函数>" @param {Function} handler @returns {Readonly<{handlerRef: string, handler: Function}>}
 */
export function registerInterruptWriter(handlerRef, handler) {
  return handlerEntry(handlerRef, handler);
}

/**
 * 装原语写者表（加载期一次）：按系统名序读 owners.systems.*.primitiveWriter {ops, handler}，按 handlerRef 在登记项 entries 里认函数，
 * 对不上即 E-DIM-REF-MISSING；登记形状不合即 E-DIM-STRUCT-FIELD；同一 op 被两处登记、或撞上内核已有的处理函数（handlesOp），即 E-DIM-DUPLICATE-KEY。
 * @param {unknown} owners 合并后的 state-owners @param {ReadonlyArray<unknown>} entries 各域 manifest 收齐的登记项
 * @returns {ReadonlyMap<string, Function>}
 */
export function assemblePrimitiveWriters(owners, entries) {
  return assembleByOp(owners, entries, WRITER_FIELD, handlesOp);
}

/**
 * 装打断写者表（加载期一次）：按 owners.systems.*.interruptWriter {ops, handler} 认函数，装成 op → 函数 的表；核对同原语写者，同一 op 被两处登记即 E-DIM-DUPLICATE-KEY。
 * @param {unknown} owners 合并后的 state-owners @param {ReadonlyArray<unknown>} entries 各域 manifest 收齐的登记项
 * @returns {ReadonlyMap<string, Function>}
 */
export function assembleInterruptWriters(owners, entries) {
  return assembleByOp(owners, entries, INTERRUPT_FIELD, () => false);
}

/**
 * 按系统名序读 owners.systems.*.<field> {ops, handler} 装成 op → 函数 的表（两种写者同一份核对）；taken(op) 为真即这个 op 别处已有处理函数。
 * @param {unknown} owners @param {ReadonlyArray<unknown>} entries @param {string} field @param {(op: string) => boolean} taken @returns {ReadonlyMap<string, Function>}
 */
function assembleByOp(owners, entries, field, taken) {
  const systems = Object(Object(owners).systems);
  /** @type {Map<string, Function>} */
  const out = new Map();
  for (const name of Object.keys(systems).sort()) {
    const w = Object(systems[name])[field];
    if (w === undefined) continue;
    const ok = Array.isArray(w.ops) && w.ops.length > 0 && w.ops.every((/** @type {unknown} */ op) => typeof op === 'string' && op.length > 0) && typeof w.handler === 'string';
    if (!ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `systems.${name}.${field} needs non-empty ops and a handler`);
    const hit = entries.find((e) => Object(e).handlerRef === w.handler);
    const fn = Object(hit).handler;
    if (typeof fn !== 'function') throw new KernelError('E-DIM-REF-MISSING', {}, `${field} ${w.handler} (systems.${name}): no handler registered`);
    for (const op of w.ops) {
      if (taken(op) || out.has(op)) throw new KernelError('E-DIM-DUPLICATE-KEY', {}, `${field} op ${op} (systems.${name}): already has a handler`);
      out.set(op, fn);
    }
  }
  return out;
}
