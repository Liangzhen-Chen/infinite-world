// 候补顺序提供入口（卷十八 R18-1.8 :524：succeedBy 指明的来源各登记一个提供入口，返回有序实体列表；S2-N1 修改轮三，李白 11-28 22:12 裁 Q9 甲，接口稿勘误第 6 条落在本文件）。
// 不放模块级登记（禁顶层状态）：registerSuccessionOrder 返回冻结的登记项，由声明它的模块导出、域 manifest 收齐、装配层挂 engine.successionOrders。
// 处置「按候补顺序移交」（ho_succeed）在 holdings.mjs 按种类行 succeedBy 查这里；候补集取哪种边由 rules.social.successionRows 给（数据），本文件不认任何种类或来源代号。
import { KernelError } from '../../kernel/errors.mjs';
import { handlerEntry } from '../lifecycle/terminate.mjs';

/** 一个提供入口：给候补实体 id 表，返回按该来源排好序的新表（不增不减）。 @typedef {(engine: object, state: object, candidates: readonly string[]) => string[]} OrderFn */
/** 登记项。 @typedef {Readonly<{source: string, handlerRef: string, handler: Function}>} SuccessionOrderEntry */

/**
 * kernelApi registerSuccessionOrder(source, handlerRef, fn)（卷十八 :524）：source 是 succession_source 的取值（种类行 succeedBy），handlerRef 是 "<文件>#<函数>"。
 * @param {string} source @param {string} handlerRef @param {OrderFn} fn @returns {SuccessionOrderEntry}
 */
export function registerSuccessionOrder(source, handlerRef, fn) {
  if (typeof source !== 'string' || source.length === 0) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'succession order entry: source must be a non-empty handle');
  return Object.freeze({ source, ...handlerEntry(handlerRef, fn) });
}

/**
 * 装配层挂上的来源 source 的提供入口；没登记即 undefined（调用方走未建数据门）。同一来源登记两次即 E-DIM-DUPLICATE-KEY。
 * @param {object} engine @param {unknown} source @returns {Function | undefined}
 */
export function successionOrderOf(engine, source) {
  const given = Object(engine).successionOrders;
  const hits = (Array.isArray(given) ? given : []).filter((e) => Object(e).source === source);
  if (hits.length > 1) throw new KernelError('E-DIM-DUPLICATE-KEY', {}, `succession order ${JSON.stringify(source)}: registered ${hits.length} times`);
  const [hit] = hits;
  return hit === undefined ? undefined : Object(hit).handler;
}
