// 估值（卷三乙 §4.16 :1712–:1760；S2-M1a）：全书估值只有 valuation 一个入口（台账 I-02），各类实体的估值器按种类登记（registerValuer，:1724），本文件只登物品一类。
// 物品：V-1 基础价值（① 有产出它的配方 → 定价配方路径未建，如实未知；② 否则 massKg × 材料聚合 valueMult × rules.valuation.unitValue，聚合调公共部件 rules/item/aggregate.mjs）、
// V-2 读修正后的 valueBase、V-3 成色项与新鲜项（实例维度 durability、spoilage 查 rules.valuation 两曲线，不适用不乘）、装饰项（beautyValue 登在 unbuilt，判不适用并记缺口）、
// V-4 批次 = 件数 × 单件、V-5 稀缺度（ctx.supply ÷（ctx.demandPerDay × scarcityHorizonDays），单独返回不乘进 value）、V-6 表象（未识破即用 purports 所指模板）、V-8 估不出如实未知不回退。
// 本文件不含任何价格角色常数（角色分派只在 price.mjs），不认任何物品、材料、用途或地点代号。换估值实现只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, modifiedWith, lookupCurve, classRowsOf } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { fixedUnits, fixedMultiply, fixedDivide, fixedToNumber } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { tableOf } from '../body/body-plan.mjs';
import { aggregateMaterial, readApplicable } from '../item/aggregate.mjs';

// 规则表登记代号（world/rules/registry.json valuation 行）与它的键（卷三乙 §4.16.1）。
const VALUATION = 'valuation';
const RULE = Object.freeze({ unitValue: 'unitValue', scarcityCurve: 'scarcityCurve', scarcityHorizonDays: 'scarcityHorizonDays', unbuilt: 'unbuilt', beautyValue: 'beautyValue' });
// 物品表的 kind（卷三乙 §2.2，本卷登记物品估值器）与配方表的 kind、产物字段（卷三乙 §4.8 recipe.outputs[].item）。
const ITEM_KIND = 'item';
const RECIPE = Object.freeze({ kind: 'recipe', outputs: 'outputs', item: 'item' });
// 估值读的物品维度（卷三乙 §4.16.1）与表象的模板字段（§2.3 purports.item）。
const DIM = Object.freeze({ massKg: 'massKg', valueMult: 'valueMult', valueBase: 'valueBase', purports: 'purports', purportsItem: 'item' });
// V-3 实例与批次上的品相项：维度 → 曲线键（rules.valuation），不适用即不乘。
const CONDITION_TERMS = Object.freeze([
  Object.freeze({ dimension: 'durability', curve: 'conditionCurve', term: 'condition' }),
  Object.freeze({ dimension: 'spoilage', curve: 'freshnessCurve', term: 'freshness' }),
]);
// explain 的项名（V-7：各项连乘等于结果）与缺口代号。
const TERM = Object.freeze({ valueBase: 'valueBase', qty: 'qty' });
// 批次主体 {item, qty} 的字段（V-4 件数 × 单件）。
/** @type {readonly string[]} */
const BATCH_FIELDS = Object.freeze(['item', 'qty']);
const GAP = Object.freeze({
  recipe: 'pricing_recipe_unbuilt', valuer: 'valuer_unregistered', supply: 'supply', demand: 'demandPerDay', decoration: 'decoration_unbuilt',
});
const UNKNOWN_READ = 'E-DIM-UNKNOWN-READ';

/** 装配层 engine（账本用到的那部分，估值同用）。 @typedef {import('./ledger.mjs').LedgerEngine} Engine */
/** 读数：known 假时 value 为 null，gaps 列缺口代号（卷三乙 V-8；不当作零）。 @typedef {Readonly<{known: boolean, value: number | null, gaps: readonly string[]}>} Fact */
/** explain 一项（V-7）。 @typedef {Readonly<{term: string, factor: number}>} Term */
/** 估值结果（卷三乙 :1722：value 与 scarcityFactor 两项分开给）。 @typedef {Readonly<{value: Fact, scarcityFactor: Fact, explain: ReadonlyArray<Term>}>} Valuation */
/** 估值器（registerValuer 的 fn，参数与返回同 valuation）。 @typedef {(engine: Engine, state: object, subjectRef: unknown, ctx: Record<string, unknown>) => Valuation} Valuer */

const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isQty = (/** @type {unknown} */ v) => Number.isSafeInteger(v) && Number(v) > 0;
/** @param {readonly string[]} gaps @returns {Fact} */
const unknown = (gaps) => Object.freeze({ known: false, value: null, gaps: Object.freeze([...gaps]) });
/** @param {bigint} v @param {readonly string[]} gaps @returns {Fact} */
const known = (v, gaps) => Object.freeze({ known: true, value: fixedToNumber(v), gaps: Object.freeze([...gaps]) });

/**
 * kernelApi registerValuer（卷三乙 :1724）：按 subjectRef 所指实体的种类登记估值器；返回冻结登记项 {kind, fn}，由本文件的估值器表收齐（加一类只加一行）。
 * @param {string} kind @param {Valuer} fn @returns {Readonly<{kind: string, fn: Valuer}>}
 */
export function registerValuer(kind, fn) {
  if (typeof kind !== 'string' || kind.length === 0 || typeof fn !== 'function') throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'registerValuer: kind must be a non-empty string and fn a function');
  return Object.freeze({ kind, fn });
}

/**
 * 估值主体：实体 id（物品模板、实例或别类实体），或批次 {item: 物品模板或实例 id, qty: 正整数件数}（V-4）；别的形状即 E-EFF-PARAM。
 * @param {unknown} subjectRef @returns {{id: string, qty: number | undefined}}
 */
function subjectOf(subjectRef) {
  if (typeof subjectRef === 'string' && subjectRef.length > 0) return { id: subjectRef, qty: undefined };
  const s = Object(subjectRef);
  if (isObj(subjectRef) && typeof s.item === 'string' && s.item.length > 0 && isQty(s.qty) && Object.keys(s).every((k) => BATCH_FIELDS.includes(k))) return { id: s.item, qty: Number(s.qty) };
  throw new KernelError('E-EFF-PARAM', {}, 'valuation: subjectRef must be an entity id or a batch {item, qty}');
}

/** 实体的实体行 id（运行期新建的取 template 所指实体行，kernel classRowsOf 的第一行；没有实体行即自身）。 @param {Engine} engine @param {object} state @param {string} kind @param {string} id @returns {string} */
function templateOf(engine, state, kind, id) {
  const rows = Object(tableOf(engine, kind).rows);
  const first = classRowsOf(engine, state, kind, id)[0];
  return first !== undefined && Object.hasOwn(rows, first[0]) ? first[0] : id;
}

/** V-1 ① 的前提：有没有配方的产物是该模板（配方表 outputs[].item）。 @param {Engine} engine @param {string} template @returns {boolean} */
function hasPricingRecipe(engine, template) {
  const rows = Object(tableOf(engine, RECIPE.kind).rows);
  return Object.keys(rows).some((rid) => {
    const outs = Object(rows[rid])[RECIPE.outputs];
    return Array.isArray(outs) && outs.some((o) => Object(o)[RECIPE.item] === template);
  });
}

/** V-6 表象（卷六 §4.21 规则 6）：实体有 purports（读得到且非空）即以它所指模板代入（识破判据未建，一律按未识破）；否则用自身。 @param {Engine} engine @param {object} state @param {string} kind @param {string} id @returns {string} */
function presentedAs(engine, state, kind, id) {
  let v;
  try {
    v = dim(engine, state, kind, id, DIM.purports).value;
  } catch (e) {
    if (e instanceof KernelError && e.code === UNKNOWN_READ) return id;
    throw e;
  }
  const item = Object(v)[DIM.purportsItem];
  return isObj(v) && typeof item === 'string' ? item : id;
}

/**
 * 单件估值（V-1 ②、V-2、V-3）：返回定点值与 explain；估不出即 {known: false, gaps}。
 * 品相项只对实例读（模板与按模板给的批次是入账当时的新货，实例维度不适用）；装饰项的规则键登在 rules.valuation.unbuilt 时判不适用并记缺口，键已登记而本文件未接即 E-ACT-WRITER-NOT-READY。
 * @param {Engine} engine @param {object} state @param {string} kind @param {string} id
 * @returns {{known: false, gaps: string[]} | {known: true, value: bigint, explain: Term[], gaps: string[]}}
 */
function unitWorth(engine, state, kind, id) {
  const basisId = presentedAs(engine, state, kind, id);
  const basisKind = basisId === id ? kind : kindOfEntity(engine, state, basisId);
  if (hasPricingRecipe(engine, templateOf(engine, state, basisKind, basisId))) return { known: false, gaps: [GAP.recipe] };
  const mass = readApplicable(engine, state, basisKind, basisId, DIM.massKg);
  if (mass.state !== 'known' || typeof mass.value !== 'number') return { known: false, gaps: [DIM.massKg] };
  const agg = aggregateMaterial(engine, state, basisKind, basisId, DIM.valueMult);
  if (!agg.known) return { known: false, gaps: [...agg.gaps] };
  if (!agg.applicable || agg.value === null) return { known: false, gaps: [DIM.valueMult] };
  const unitValue = fixedUnits(Number(ruleValue(engine.docData, VALUATION, RULE.unitValue)));
  const base = fixedMultiply(fixedMultiply(fixedUnits(mass.value), fixedUnits(agg.value)), unitValue);
  let value = fixedUnits(Number(modifiedWith(engine, state, basisKind, basisId, DIM.valueBase, fixedToNumber(base), []).value));
  /** @type {Term[]} */
  const explain = [Object.freeze({ term: TERM.valueBase, factor: fixedToNumber(value) })];
  const gaps = [...agg.gaps];
  if (templateOf(engine, state, kind, id) !== id) {
    for (const t of CONDITION_TERMS) {
      const r = readApplicable(engine, state, kind, id, t.dimension);
      if (r.state === 'na') continue;
      if (r.state === 'unknown' || typeof r.value !== 'number') return { known: false, gaps: [t.dimension] };
      const f = lookupCurve(ruleValue(engine.docData, VALUATION, t.curve), fixedUnits(r.value));
      value = fixedMultiply(value, f);
      explain.push(Object.freeze({ term: t.term, factor: fixedToNumber(f) }));
    }
  }
  const unbuilt = ruleValue(engine.docData, VALUATION, RULE.unbuilt);
  if (!(Array.isArray(unbuilt) && unbuilt.includes(RULE.beautyValue))) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `rules.${VALUATION}.${RULE.beautyValue} is registered but the decoration term (卷三乙 V-3) is not wired here`);
  gaps.push(GAP.decoration);
  return { known: true, value, explain, gaps };
}

/**
 * 稀缺项（V-5、V-3）：scarcity = ctx.supply ÷（ctx.demandPerDay × rules.valuation.scarcityHorizonDays），scarcityFactor = lookup(scarcityCurve, scarcity)。
 * ctx.supply 未传、日需求未传或为 0 即未知并记缺口（不做除法、不取端点）；传了却不是非负数即 E-EFF-PARAM。本卷不自读账本存量。
 * @param {Engine} engine @param {Record<string, unknown>} ctx @returns {Fact}
 */
function scarcityFactorOf(engine, ctx) {
  const { supply, demandPerDay } = ctx;
  for (const [name, v] of [[GAP.supply, supply], [GAP.demand, demandPerDay]]) {
    if (v !== undefined && !(typeof v === 'number' && Number.isFinite(v) && v >= 0)) throw new KernelError('E-EFF-PARAM', {}, `valuation: ctx.${name} must be a non-negative number`);
  }
  if (supply === undefined) return unknown([GAP.supply]);
  if (demandPerDay === undefined || demandPerDay === 0) return unknown([GAP.demand]);
  const horizon = fixedUnits(Number(ruleValue(engine.docData, VALUATION, RULE.scarcityHorizonDays)));
  const scarcity = fixedDivide(fixedUnits(Number(supply)), fixedMultiply(fixedUnits(Number(demandPerDay)), horizon));
  return known(lookupCurve(ruleValue(engine.docData, VALUATION, RULE.scarcityCurve), scarcity), []);
}

/**
 * 物品估值器（本卷登记的一类）：单件（unitWorth）× 件数（批次，V-4）；稀缺项单独给。
 * @type {Valuer}
 */
function itemValuer(engine, state, subjectRef, ctx) {
  const { id, qty } = subjectOf(subjectRef);
  const scarcityFactor = scarcityFactorOf(engine, ctx);
  const unit = unitWorth(engine, state, kindOfEntity(engine, state, id), id);
  if (!unit.known) return Object.freeze({ value: unknown(unit.gaps), scarcityFactor, explain: Object.freeze([]) });
  let value = unit.value;
  const explain = [...unit.explain];
  if (qty !== undefined) {
    value = fixedMultiply(value, fixedUnits(qty));
    explain.push(Object.freeze({ term: TERM.qty, factor: qty }));
  }
  return Object.freeze({ value: known(value, unit.gaps), scarcityFactor, explain: Object.freeze(explain) });
}

// 估值器表（加载期冻结；加一类实体的估值器：在登记它的模块导出登记项、此处加一行）。同一种类登记两次即 E-DIM-DUPLICATE-KEY。
const VALUERS = Object.freeze([registerValuer(ITEM_KIND, itemValuer)].reduce((/** @type {Record<string, Valuer>} */ acc, e) => {
  if (Object.hasOwn(acc, e.kind)) throw new KernelError('E-DIM-DUPLICATE-KEY', {}, `registerValuer: ${e.kind} registered twice`);
  acc[e.kind] = e.fn;
  return acc;
}, {}));

/**
 * kernelApi valuation（卷三乙 :1722）→ {value: Fact 铜, scarcityFactor: Fact, explain: [{term, factor}]}：value 是内在值、不含供需；scarcityFactor 单独给。
 * 按 subjectRef 所指实体的种类转交登记的估值器；该种类没有估值器即 value 未知、缺口 valuer_unregistered（V-8，不回退）。
 * ctx = {role, frame, place, supply, demandPerDay, scope, basisRule}，原样交估值器。纯函数：不写状态、无随机。
 * @param {Engine} engine @param {object} state @param {unknown} subjectRef @param {Record<string, unknown>} [ctx] @returns {Valuation}
 */
export function valuation(engine, state, subjectRef, ctx) {
  const c = ctx === undefined ? {} : ctx;
  if (!isObj(c)) throw new KernelError('E-EFF-PARAM', {}, 'valuation: ctx must be a plain object');
  const { id } = subjectOf(subjectRef);
  const kind = kindOfEntity(engine, state, id);
  const fn = Object.hasOwn(VALUERS, kind) ? VALUERS[kind] : undefined;
  if (fn === undefined) return Object.freeze({ value: unknown([GAP.valuer]), scarcityFactor: scarcityFactorOf(engine, c), explain: Object.freeze([]) });
  return fn(engine, state, subjectRef, c);
}
