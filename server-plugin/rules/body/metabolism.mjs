// 代谢三率（卷四 §4.7 T-1、T-3、T-6；S2-N1）：metabolismOf 给个体的日需食量、日需水量、日需睡眠与储备组织质量 fatKg，纯读，不写状态。
// 每个率的 Fact 同时带 base（T-1、T-3 式子的直接结果，未经修正）与 value（经登记修正来源，kernel modifiedWith），卷二十一 §4.4 的基准日需量读 base（卷四 :777）。
// 公式与参数全在数据：曲线 rules.body.metabolism、物种 metabolismMult 与 sleepHoursPerDay、阶段行 foodFactor 与 sleepFactor（rules.life.stages，L-1 判阶段）、
// 储备组织取 tissue 族条目 reserve 为真者（卷四 :233、:285）。不认任何物种、阶段、组织代号；零代谢物种（metabolismMult = 0）三率恒 0 由 T-6 一条规则给出，不按物种分支。
// 换代谢实现只改本文件。
import { dim, modified, modifiedWith, lookupCurve } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { KernelError } from '../../kernel/errors.mjs';
import { fixedUnits, fixedMultiply, fixedAdd, fixedToNumber, fixedScale } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { SPECIES_KIND, DIM, tableOf } from './body-plan.mjs';
import { UNKNOWN } from './species.mjs';
import { bodyOf, bodyView, relativeAgesOf } from './body.mjs';

/** @typedef {import('./body-plan.mjs').BodyEngine} BodyEngine */

// 卷四 §2.3 个体维度：三率与储备组织质量（person.json :46、:50–:52）。三率字段名 → 维度键的唯一对照（卷二十一 需要条目的 needDim 按它找率）。
export const RATE_DIMS = Object.freeze({ food: 'dailyFoodNeed', water: 'dailyWaterNeed', sleep: 'dailySleepNeed' });
const FAT_KG = 'fatKg';
const MASS_KG = 'massKg';
// 卷四 §2.1 物种维度、§2.5 rules.body.metabolism 与 rules.life.stages 的键、阶段行字段（卷四 :306、L-1 :639）、tissue 族条目字段 reserve（卷四 :285）。
const SPECIES_DIM = Object.freeze({ metabolismMult: 'metabolismMult', sleepHoursPerDay: 'sleepHoursPerDay' });
const METABOLISM = Object.freeze({ table: 'body', key: 'metabolism', energyCurve: 'energyCurve', waterCurve: 'waterCurve' });
const LIFE = Object.freeze({ table: 'life', stages: 'stages', relMaturityMin: 'relMaturityMin', relAgeMin: 'relAgeMin', foodFactor: 'foodFactor', sleepFactor: 'sleepFactor' });
const RESERVE_FIELD = 'reserve';

const fx = (/** @type {unknown} */ v) => fixedUnits(Number(v));

/**
 * 阶段行（卷四 L-1）：rules.life.stages 中 relMaturity ≥ relMaturityMin 且 relAge ≥ relAgeMin 的最后一行；一行都不满足即 E-DIM-UNKNOWN-READ（阶段表校验 E-LIFE-STAGES 保证首行下界为 0）。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @returns {Record<string, unknown>}
 */
function lifeStageRow(engine, state, subjectId) {
  const { relMaturity, relAge } = relativeAgesOf(engine, state, subjectId);
  const table = ruleValue(engine.docData, LIFE.table, LIFE.stages);
  const rows = Array.isArray(table) ? table : [];
  /** @type {Record<string, unknown> | undefined} */
  let hit;
  for (const r of rows) {
    const row = Object(r);
    if (relMaturity >= fx(row[LIFE.relMaturityMin]) && relAge >= fx(row[LIFE.relAgeMin])) hit = row;
  }
  if (hit === undefined) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${JSON.stringify(subjectId)}: no rules.life.stages row reached`);
  return hit;
}

/**
 * 储备组织质量（卷四 §2.3 :233）：massKg × Σ 有效身体图 tissueFractions[t]（t 取 tissue 族条目 reserve 为真者）；身体图没有这类组织时为 0。massKg 未知即未知。
 * 组织族名取身体图表头 tissueFractions 的键声明（不写族名）。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @param {ReturnType<typeof bodyView>['massKg']} mass
 */
function fatKgFrom(engine, state, subjectId, mass) {
  if (!mass.known) return UNKNOWN;
  const body = bodyOf(engine, state, subjectId);
  const vocab = Object(Object(Object(tableOf(engine, body.planKind).dimensions)[DIM.tissueFractions]).key).vocab;
  const entries = Object(Object(Object(Object(engine).vocab).families)[String(vocab)]).entries;
  const share = body.fractions.reduce((acc, [t, w]) => (Object(Object(entries)[t])[RESERVE_FIELD] === true ? fixedAdd(acc, fx(w)) : acc), fixedUnits(0));
  const base = fixedToNumber(fixedMultiply(fx(mass.value), share));
  return modifiedWith(engine, state, body.kind, subjectId, FAT_KG, base, []);
}

/**
 * kernelApi 读入口 metabolismOf(engine, state, subjectId) → {food, water, sleep, fatKg}（卷四 §4.7.2 :777 personView().dims 的三率；主会话 Q4 甲先建此读口）：
 *   food  = lookup(energyCurve, massKg) × metabolismMult × 阶段行 foodFactor（T-1）
 *   water = lookup(waterCurve, massKg) × metabolismMult（T-3）
 *   sleep = sleepHoursPerDay × 阶段行 sleepFactor（T-3），metabolismMult = 0 时恒 0（T-6；卷四 :789 与 :792 冲突按 :792，主会话 11-28 口径）
 *   fatKg = massKg × 储备组织份额（卷四 :233）
 * 各项 Fact 带 base（式子直接结果）与 value（经修正来源）。个体质量未知（物种实体自身等）即四项都未知。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId
 */
export function metabolismOf(engine, state, subjectId) {
  const mass = bodyView(engine, state, subjectId).massKg;
  if (!mass.known) return Object.freeze({ food: UNKNOWN, water: UNKNOWN, sleep: UNKNOWN, fatKg: UNKNOWN });
  const kind = kindOfEntity(engine, state, subjectId);
  const speciesId = bodyOf(engine, state, subjectId).speciesId;
  const mult = fx(dim(engine, state, SPECIES_KIND, speciesId, SPECIES_DIM.metabolismMult).value);
  const stage = lifeStageRow(engine, state, subjectId);
  const curves = Object(ruleValue(engine.docData, METABOLISM.table, METABOLISM.key));
  const m = fx(mass.value);
  // T-6：代谢为零的物种三率恒 0（对率为 0 的主体需要容器不累积，卷二十一 R21-4.1）。
  const active = mult > fixedUnits(0) ? fixedScale() : fixedUnits(0);
  const food = fixedMultiply(fixedMultiply(lookupCurve(curves[METABOLISM.energyCurve], m), mult), fx(stage[LIFE.foodFactor]));
  const water = fixedMultiply(lookupCurve(curves[METABOLISM.waterCurve], m), mult);
  const sleep = fixedMultiply(fixedMultiply(fx(dim(engine, state, SPECIES_KIND, speciesId, SPECIES_DIM.sleepHoursPerDay).value), fx(stage[LIFE.sleepFactor])), active);
  const rate = (/** @type {string} */ key, /** @type {bigint} */ v) => modifiedWith(engine, state, kind, subjectId, key, fixedToNumber(v), []);
  return Object.freeze({
    food: rate(RATE_DIMS.food, food),
    water: rate(RATE_DIMS.water, water),
    sleep: rate(RATE_DIMS.sleep, sleep),
    fatKg: fatKgFrom(engine, state, subjectId, mass),
  });
}

// 派生身体维度的读法（维度键 → 取值；卷四 §2.3 massKg 由 bodyView 派生、fatKg 由本文件派生）：不在表内的维度经 modified 读。
const DERIVED_READS = Object.freeze({
  [MASS_KG]: (/** @type {BodyEngine} */ engine, /** @type {unknown} */ state, /** @type {string} */ id) => bodyView(engine, state, id).massKg,
  [FAT_KG]: (/** @type {BodyEngine} */ engine, /** @type {unknown} */ state, /** @type {string} */ id, /** @type {ReturnType<typeof metabolismOf>} */ rates) => rates.fatKg,
});

/**
 * 主体的身体维度读数（卷二十一 R21-4.2：reserveDaysRX 只许读卷四登记的身体维度）：派生维度按 DERIVED_READS，其余经 modified 读。返回 Fact。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @param {string} dimension @param {ReturnType<typeof metabolismOf>} rates 同一主体此刻的 metabolismOf 结果
 */
export function subjectFactOf(engine, state, subjectId, dimension, rates) {
  const read = Object.hasOwn(DERIVED_READS, dimension) ? Reflect.get(DERIVED_READS, dimension) : undefined;
  return read !== undefined ? read(engine, state, subjectId, rates) : modified(engine, state, kindOfEntity(engine, state, subjectId), subjectId, dimension);
}
