// 规则层数据档 RX 的编译入口（S2-TP1 审 diff 必须改 1：原先 rules/act/catalog.mjs、rules/time_env/weather.mjs、rules/travel/circle.mjs 各拼一份编译环境）。
// 编译本身只走公共部件 kernel/validate/types.mjs#checkValue 的 rx 类型（加载期编译的唯一入口，kernel/rx.mjs 文件头）；本文件只负责拼作用域：
// 词表代号索引、已登记命名空间（state-owners rxNamespaces）、深度上限（rules.kernelConstants.rxMaxDepth），可选的规则表读视图（rules.<代号>.<键>）。
// 换编译环境只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { checkValue } from '../../kernel/validate/types.mjs';
import { ruleValue } from './registry.mjs';

const RX_TYPE = Object.freeze({ type: 'rx' });
const KC = 'kernelConstants';
const RX_MAX_DEPTH = 'rxMaxDepth';

/** @typedef {Readonly<{vocabIndex: Map<string, {family: string, prefix: string}>, ns: unknown[], maxDepth: number, rules: unknown}>} RxScope */

// 词表代号索引的只读 Map：instanceof Map 成立（kernel/storage.mjs 按它认 engine.vocabIndex），但 set / delete / clear 一律拒（Object.freeze 挡不住 Map 的 .set）。
class ReadonlyIndex extends Map {
  /** @param {string} _key @param {{family: string, prefix: string}} _value @returns {never} */
  set(_key, _value) { throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'vocab index is read-only'); }
  /** @param {string} _key @returns {never} */
  delete(_key) { throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'vocab index is read-only'); }
  /** @returns {never} */
  clear() { throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'vocab index is read-only'); }
}

/**
 * vocabIndexOf：词表原文 {families} → 代号索引（代号 → {family, prefix}），只读。rxScopeOf 编 RX 与 mount 装 engine.vocabIndex（运行期写入的 ref / enum 核对）共用这一处。
 * @param {unknown} vocab @returns {Map<string, {family: string, prefix: string}>}
 */
export function vocabIndexOf(vocab) {
  const families = Object(Object(vocab).families);
  const index = new ReadonlyIndex();
  for (const [family, rec] of Object.entries(families)) {
    for (const code of Object.keys(Object(Object(rec).entries))) Map.prototype.set.call(index, code, Object.freeze({ family, prefix: Object(rec).prefix }));
  }
  return index;
}

/**
 * 规则表读视图（RX 数据档 rules.<代号>.<键> 写法，卷二 §2.9 勘误 1118k31）：每个登记代号、每个登记键一个惰性取值，取值经 ruleValue 按登记声明核。
 * 原在 rules/act/catalog.mjs，S2-N1 需要条目的 reserveDaysRX 也读规则表键，移到编译环境这一处共用。
 * @param {Parameters<typeof ruleValue>[0]} docData 世界数据副本 @returns {Record<string, Record<string, unknown>>}
 */
export function rulesViewOf(docData) {
  /** @type {Record<string, Record<string, unknown>>} */
  const view = {};
  for (const row of docData.registryRows) {
    /** @type {Record<string, unknown>} */
    const table = {};
    const type = Object(row).type;
    for (const k of Object.keys(type !== null && typeof type === 'object' && !Array.isArray(type) ? type : {})) Object.defineProperty(table, k, { enumerable: true, get: () => ruleValue(docData, row.code, k) });
    Object.defineProperty(view, row.code, { enumerable: true, get: () => table });
  }
  return view;
}

/**
 * rxScopeOf：拼一次作用域（调用方编多条时复用）。vocab 是词表原文 {families}；docData 是世界数据副本（读 owners.rxNamespaces 与 kernelConstants）；rules 是规则表读视图，可缺。
 * @param {{vocab: unknown, docData: Parameters<typeof ruleValue>[0] & {owners?: unknown}, rules?: unknown}} world @returns {RxScope}
 */
export function rxScopeOf(world) {
  const vocabIndex = vocabIndexOf(world.vocab);
  const declared = Object(world.docData.owners).rxNamespaces;
  return Object.freeze({ vocabIndex, ns: Array.isArray(declared) ? declared : [], maxDepth: Number(ruleValue(world.docData, KC, RX_MAX_DEPTH)), rules: world.rules });
}

/**
 * compileRuleRX：在作用域 scope 下按维度表 dims 编译 RX 文本 text，返回表达式树；编不过即抛 code（消息 `<where>: <原因>`）。
 * @param {RxScope} scope @param {unknown} text @param {Map<string, unknown>} dims @param {string} where @param {string} code @returns {unknown}
 */
export function compileRuleRX(scope, text, dims, where, code) {
  const env = { rxScope: { dims, vocabIndex: scope.vocabIndex, ns: scope.ns, maxDepth: scope.maxDepth, rules: scope.rules }, compiled: new Map() };
  /** @type {unknown[]} */
  const bad = [];
  checkValue(RX_TYPE, text, env, { path: where }, (/** @type {unknown} */ e) => { bad.push(e); });
  if (bad.length > 0) throw new KernelError(code, {}, `${where}: ${Object(bad[0]).want}`);
  return Object(env.compiled.get(where)).tree;
}
