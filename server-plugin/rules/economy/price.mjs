// 价格角色路由（卷六 §4.21 :1178–:1207；S2-M1a）：全书任何模块要"一个价"只能调 priceFor 并说明用途（:1195）；用途行（_vocab.json puse 族）的 role 决定走哪条路（:1200），
// 路由表是本文件的 ROUTES 一张（同一判断只此一处）。worth 角色经 valuation 取内在值（不含供需）。
// 成交价只能从买卖双方的报价与成交里产生，引擎不设定价公式（统一底层设计总纲 1.2、6.3）：成交不经本路由，双边成交未建时估值也如实未知（valuation.mjs）；
// term（合同条款）、gate（日限额分配）未建，如实返回未知与缺口；liquidationCurveKey 非空即急售折价曲线未建，同样未知。纯函数，不写任何状态，没有缺省价，估不出不回退。
// 换路由实现只改本文件；不认任何物品、用途或地点代号。
import { KernelError } from '../../kernel/errors.mjs';
import { vocabEntry } from './ledger.mjs';
import { valuation } from './valuation.mjs';

// 词表族（卷六 §2.2、§4.21.1）与用途行字段（:1188）。
const FAM = Object.freeze({ puse: 'puse', role: 'prole', frame: 'puse_frame', basis: 'puse_basis' });
const FIELD = Object.freeze({ role: 'role', frame: 'frame', basisRule: 'basisRule', liquidationCurveKey: 'liquidationCurveKey' });
// 缺口代号。
const GAP = Object.freeze({ term: 'contract_terms_unbuilt', gate: 'capped_allocation_unbuilt', liquidation: 'liquidation_curve_unbuilt' });

/** 价格读数（卷六 :1195 Fact{value, role, explain}；known 假时 value 为 null、gaps 列缺口）。 @typedef {Readonly<{known: boolean, value: number | null, role: string, explain: ReadonlyArray<Readonly<{term: string, factor: number}>>, gaps: readonly string[]}>} PriceFact */
/** 一条路由（用途行、主体、调用方 ctx → 价格读数）。 @typedef {(engine: import('./ledger.mjs').LedgerEngine, state: object, row: Record<string, unknown>, subjectRef: unknown, ctx: Record<string, unknown>) => PriceFact} Route */

const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** @param {string} role @param {readonly string[]} gaps @returns {PriceFact} */
const unknownPrice = (role, gaps) => Object.freeze({ known: false, value: null, role, explain: Object.freeze([]), gaps: Object.freeze([...gaps]) });

/**
 * worth 路由：调 valuation（用途行的 frame、basisRule 随 ctx 原样转交），explain 即估值各项，连乘等于结果。
 * @type {Route}
 */
function valuedRoute(engine, state, row, subjectRef, ctx) {
  const role = String(row[FIELD.role]);
  const v = valuation(engine, state, subjectRef, { ...ctx, role, frame: row[FIELD.frame], basisRule: row[FIELD.basisRule] });
  if (!v.value.known || v.value.value === null) return unknownPrice(role, v.value.gaps);
  return Object.freeze({ known: true, value: v.value.value, role, explain: v.explain, gaps: v.value.gaps });
}

/** 未建路由：如实返回未知，缺口代号写明缺哪块（卷六 :1203 规则 5）。 @param {string} gap @returns {Route} */
const unbuiltRoute = (gap) => (engine, state, row) => unknownPrice(String(row[FIELD.role]), [gap]);

// 角色 → 路由（prole 族封闭三项，卷六 §4.21.1；角色分派全书只此一张表）。
/** @type {Readonly<Record<string, Route>>} */
const ROUTES = Object.freeze({
  prole_worth: (engine, state, row, subjectRef, ctx) => valuedRoute(engine, state, row, subjectRef, ctx),
  prole_term: unbuiltRoute(GAP.term),
  prole_gate: unbuiltRoute(GAP.gate),
});

/**
 * kernelApi priceFor（卷六 :1195）：用途 puseCode 须是 puse 族条目（不给或不是即 E-DIM-REF-MISSING，没有缺省价，:1199）；
 * 用途行 role 须是 prole 族条目且在路由表内、frame、basisRule 须是各自族条目，不合即 E-DIM-REF-MISSING / E-DIM-STRUCT-FIELD。
 * liquidationCurveKey 须为 null 或曲线键，非空即未知（急售折价曲线未建）。纯函数。
 * @param {import('./ledger.mjs').LedgerEngine} engine @param {object} state @param {string} puseCode @param {unknown} subjectRef @param {Record<string, unknown>} [ctx] @returns {PriceFact}
 */
export function priceFor(engine, state, puseCode, subjectRef, ctx) {
  const c = ctx === undefined ? {} : ctx;
  if (!isObj(c)) throw new KernelError('E-EFF-PARAM', {}, 'priceFor: ctx must be a plain object');
  const row = vocabEntry(engine, FAM.puse, puseCode);
  vocabEntry(engine, FAM.role, row[FIELD.role]);
  vocabEntry(engine, FAM.frame, row[FIELD.frame]);
  vocabEntry(engine, FAM.basis, row[FIELD.basisRule]);
  const route = Object.hasOwn(ROUTES, String(row[FIELD.role])) ? ROUTES[String(row[FIELD.role])] : undefined;
  if (route === undefined) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${puseCode}: role ${JSON.stringify(row[FIELD.role])} has no route`);
  const curveKey = row[FIELD.liquidationCurveKey];
  if (!(curveKey === null || (typeof curveKey === 'string' && curveKey.length > 0))) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${puseCode}.${FIELD.liquidationCurveKey} must be null or a curve key`);
  if (curveKey !== null) return unknownPrice(String(row[FIELD.role]), [GAP.liquidation]);
  return route(engine, state, row, subjectRef, c);
}
