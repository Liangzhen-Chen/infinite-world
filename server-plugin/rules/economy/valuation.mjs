// 估值：全书估值只有 valuation 一个入口，各类实体的估值器按种类登记（registerValuer），本文件只登物品一类。
// 价值只能从买卖双方的报价与真实成交里产生（统一底层设计总纲 1.2、6.3 第 1 条：不设中央物品估值公式；216 行：材料层与物品层不存官方估值、价值倍率）。
// 双边成交未建，物品估值器校验主体形状后一律如实未知（缺口 bilateral_trade_unbuilt），不按质量、材料、成色、新鲜度或品质推价，不回退任何基准价。
// 本文件不含任何价格角色常数（角色分派只在 price.mjs），不认任何物品、材料、用途或地点代号。换估值实现只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';

// 物品表的 kind（本文件登记物品估值器）。
const ITEM_KIND = 'item';
// 批次主体 {item, qty} 的字段。
/** @type {readonly string[]} */
const BATCH_FIELDS = Object.freeze(['item', 'qty']);
const GAP = Object.freeze({ trade: 'bilateral_trade_unbuilt', valuer: 'valuer_unregistered' });

/** 装配层 engine（账本用到的那部分，估值同用）。 @typedef {import('./ledger.mjs').LedgerEngine} Engine */
/** 读数：known 假时 value 为 null，gaps 列缺口代号（不当作零）。 @typedef {Readonly<{known: boolean, value: number | null, gaps: readonly string[]}>} Fact */
/** explain 一项（各项连乘等于结果）。 @typedef {Readonly<{term: string, factor: number}>} Term */
/** 估值结果。 @typedef {Readonly<{value: Fact, explain: ReadonlyArray<Term>}>} Valuation */
/** 估值器（registerValuer 的 fn，参数与返回同 valuation）。 @typedef {(engine: Engine, state: object, subjectRef: unknown, ctx: Record<string, unknown>) => Valuation} Valuer */

const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isQty = (/** @type {unknown} */ v) => Number.isSafeInteger(v) && Number(v) > 0;
/** @param {readonly string[]} gaps @returns {Valuation} */
const unknownWorth = (gaps) => Object.freeze({ value: Object.freeze({ known: false, value: null, gaps: Object.freeze([...gaps]) }), explain: Object.freeze([]) });

/**
 * kernelApi registerValuer：按 subjectRef 所指实体的种类登记估值器；返回冻结登记项 {kind, fn}，由本文件的估值器表收齐（加一类只加一行）。
 * @param {string} kind @param {Valuer} fn @returns {Readonly<{kind: string, fn: Valuer}>}
 */
export function registerValuer(kind, fn) {
  if (typeof kind !== 'string' || kind.length === 0 || typeof fn !== 'function') throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'registerValuer: kind must be a non-empty string and fn a function');
  return Object.freeze({ kind, fn });
}

/**
 * 估值主体：实体 id（物品模板、实例或别类实体），或批次 {item: 物品模板或实例 id, qty: 正整数件数}；别的形状即 E-EFF-PARAM。
 * @param {unknown} subjectRef @returns {string} 主体实体 id
 */
function subjectIdOf(subjectRef) {
  if (typeof subjectRef === 'string' && subjectRef.length > 0) return subjectRef;
  const s = Object(subjectRef);
  if (isObj(subjectRef) && typeof s.item === 'string' && s.item.length > 0 && isQty(s.qty) && Object.keys(s).every((k) => BATCH_FIELDS.includes(k))) return s.item;
  throw new KernelError('E-EFF-PARAM', {}, 'valuation: subjectRef must be an entity id or a batch {item, qty}');
}

/** 物品估值器：双边成交未建，如实未知。 @type {Valuer} */
const itemValuer = () => unknownWorth([GAP.trade]);

// 估值器表（加载期冻结；加一类实体的估值器：在登记它的模块导出登记项、此处加一行）。同一种类登记两次即 E-DIM-DUPLICATE-KEY。
const VALUERS = Object.freeze([registerValuer(ITEM_KIND, itemValuer)].reduce((/** @type {Record<string, Valuer>} */ acc, e) => {
  if (Object.hasOwn(acc, e.kind)) throw new KernelError('E-DIM-DUPLICATE-KEY', {}, `registerValuer: ${e.kind} registered twice`);
  acc[e.kind] = e.fn;
  return acc;
}, {}));

/**
 * kernelApi valuation → {value: Fact, explain: [{term, factor}]}。
 * 按 subjectRef 所指实体的种类转交登记的估值器；该种类没有估值器即 value 未知、缺口 valuer_unregistered（不回退）。
 * ctx = {role, frame, place, scope, basisRule}，原样交估值器。纯函数：不写状态、无随机。
 * @param {Engine} engine @param {object} state @param {unknown} subjectRef @param {Record<string, unknown>} [ctx] @returns {Valuation}
 */
export function valuation(engine, state, subjectRef, ctx) {
  const c = ctx === undefined ? {} : ctx;
  if (!isObj(c)) throw new KernelError('E-EFF-PARAM', {}, 'valuation: ctx must be a plain object');
  const kind = kindOfEntity(engine, state, subjectIdOf(subjectRef));
  const fn = Object.hasOwn(VALUERS, kind) ? VALUERS[kind] : undefined;
  if (fn === undefined) return unknownWorth([GAP.valuer]);
  return fn(engine, state, subjectRef, c);
}
