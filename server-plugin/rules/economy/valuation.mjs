// 估值：全书估值只有 valuation 一个入口，各类实体的估值器按种类登记（registerValuer），本文件只登物品一类。
// 价值只能从买卖双方的报价与真实成交里产生（统一底层设计总纲 1.2、6.3 第 1 条：不设中央物品估值公式；216 行：材料层与物品层不存官方估值、价值倍率）。
// 物品估值器只读真实双边成交（trade.mjs#tradeObservations）：ctx.place 所在模拟单元、观测窗口内、一腿是该物品的资源、另一腿是 ctx.basis（计价资源）的成交，
// 观测单价 = 窗口内计价腿数量之和 ÷ 物品腿数量之和（成交量加权），涨跌全由成交驱动；没有这样的成交（含开局、没给地点或计价资源）一律如实未知，
// 缺口沿用 bilateral_trade_unbuilt（“没有可引用的真实成交”），不按质量、材料、成色、新鲜度或品质推价，不回退任何基准价。
// 本文件不含任何价格角色常数（角色分派只在 price.mjs），不认任何物品、材料、用途或地点代号。换估值实现只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { unitOfPlace } from '../sim/sim-tiers.mjs';
import { resourceOfItem } from '../social/outfit.mjs';
import { qtyOf, countNumber } from './ledger.mjs';
import { hasTrades, tradeObservations, tradeWindow } from './trade.mjs';

// 物品表的 kind（本文件登记物品估值器）。
const ITEM_KIND = 'item';
// 批次主体 {item, qty} 的字段。
/** @type {readonly string[]} */
const BATCH_FIELDS = Object.freeze(['item', 'qty']);
const GAP = Object.freeze({ trade: 'bilateral_trade_unbuilt', valuer: 'valuer_unregistered' });

/** 装配层 engine（账本与成交记录用到的那部分，估值同用）。 @typedef {import('./ledger.mjs').LedgerEngine & import('../sim/sim-tiers.mjs').SimEngine} Engine */
/** 读数：known 假时 value 为 null，gaps 列缺口代号（不当作零）。 @typedef {Readonly<{known: boolean, value: number | null, gaps: readonly string[]}>} Fact */
/** 观测单价项的溯源（引用了哪些真实成交）。 @typedef {Readonly<{unit: string, basis: string, windowMinutes: number, fromMinute: number, toMinute: number, count: number, subjectQty: number, basisQty: number, records: readonly number[]}>} Evidence */
/** explain 一项（各项连乘等于结果；观测单价项带 evidence）。 @typedef {Readonly<{term: string, factor: number, evidence?: Evidence}>} Term */
/** 估值结果。 @typedef {Readonly<{value: Fact, explain: ReadonlyArray<Term>}>} Valuation */
/** 估值器（registerValuer 的 fn，参数与返回同 valuation）。 @typedef {(engine: Engine, state: object, subjectRef: unknown, ctx: Record<string, unknown>) => Valuation} Valuer */

const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isQty = (/** @type {unknown} */ v) => (qtyOf(v) ?? 0n) > 0n;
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

/**
 * 物品所对应的资源种类（social/outfit.mjs#resourceOfItem，恰一条）；没有对应资源（实例 id、不入账的物品）即 null：这样的物品不可能出现在成交记录里。
 * @param {Engine} engine @param {string} item @returns {string | null}
 */
function resourceOrNull(engine, item) {
  try {
    return resourceOfItem(engine, item);
  } catch (e) {
    if (e instanceof KernelError && e.code === 'E-DIM-REF-MISSING') return null;
    throw e;
  }
}

// explain 的项名。
const TERM = Object.freeze({ unitPrice: 'observed_trade_unit_price', qty: 'qty' });

/**
 * 物品估值器：ctx.place（地点 id）所在模拟单元、观测窗口内以 ctx.basis（计价资源）成交的该物品（资源条目的物品字段等于主体）的真实成交，
 * 观测单价 = Σ计价腿数量 ÷ Σ物品腿数量，值 = 观测单价 × 件数（批次取 qty，单件为 1）；explain 两项连乘等于值，单价项的 evidence 列出引用的成交序号、条数与时间窗。
 * 没有可引用的成交即未知（缺口 bilateral_trade_unbuilt）。
 * @type {Valuer}
 */
function itemValuer(engine, state, subjectRef, ctx) {
  if (!hasTrades(engine, state) || typeof ctx.place !== 'string' || typeof ctx.basis !== 'string') return unknownWorth([GAP.trade]);
  const qty = typeof subjectRef === 'string' ? 1 : countNumber(BigInt(String(Object(subjectRef).qty)));
  const unit = unitOfPlace(engine, state, ctx.place);
  const subject = resourceOrNull(engine, subjectIdOf(subjectRef));
  const seen = subject === null || subject === ctx.basis ? [] : tradeObservations(engine, state, { unit, subject, basis: ctx.basis });
  if (seen.length === 0) return unknownWorth([GAP.trade]);
  // 单价是比率（Number）；窗口内的件数合计超出安全整数即抛。
  const subjectQty = countNumber(seen.reduce((n, o) => n + o.subjectQty, 0n));
  const basisQty = countNumber(seen.reduce((n, o) => n + o.basisQty, 0n));
  const toMinute = clockMinute(engine, state);
  const windowMinutes = tradeWindow(engine);
  const unitPrice = basisQty / subjectQty;
  const evidence = Object.freeze({ unit, basis: ctx.basis, windowMinutes, fromMinute: toMinute - windowMinutes, toMinute, count: seen.length, subjectQty, basisQty, records: Object.freeze(seen.map((o) => o.seq)) });
  return Object.freeze({
    value: Object.freeze({ known: true, value: unitPrice * qty, gaps: Object.freeze([]) }),
    explain: Object.freeze([Object.freeze({ term: TERM.unitPrice, factor: unitPrice, evidence }), Object.freeze({ term: TERM.qty, factor: qty })]),
  });
}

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
