// 代谢三率（卷四 §4.7 T-1、T-3、T-6；S2-N1）：metabolismOf 给个体的日需食量、日需水量、日需睡眠与储备组织质量 fatKg，纯读，不写状态。
// 每个率的 Fact 同时带 base（T-1、T-3 式子的直接结果，未经修正）与 value（经登记修正来源，kernel modifiedWith），卷二十一 §4.4 的基准日需量读 base（卷四 :777）。
// 公式与参数全在数据：曲线 rules.body.metabolism、物种 metabolismMult 与 sleepHoursPerDay、阶段行 foodFactor 与 sleepFactor（rules.life.stages，L-1 判阶段）、
// 储备组织取 tissue 族条目 reserve 为真者（卷四 :233、:285）。不认任何物种、阶段、组织代号；零代谢物种（metabolismMult = 0）三率恒 0 由 T-6 一条规则给出，不按物种分支。
// 换代谢实现只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimInputsOf, modified, modifiedWith, modifierTokens, sameModifierTokens } from '../../kernel/dimensions.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { fixedUnits, fixedMultiply, fixedAdd, fixedToNumber, fixedScale, fixedCurveAt } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { SPECIES_KIND, DIM, tableOf } from './body-plan.mjs';
import { UNKNOWN } from './species.mjs';
import { ageWindow, bodyOf, individualMassKg, relativeAgesFrom, stageRowFrom, curvePoints, massCeilingOf, stageRowsOf } from './body.mjs';

/** @typedef {import('./body-plan.mjs').BodyEngine} BodyEngine */
/** @typedef {ReturnType<typeof bodyOf>} Body */

// 卷四 §2.3 个体维度：三率与储备组织质量（person.json :46、:50–:52）。三率字段名 → 维度键的唯一对照（卷二十一 需要条目的 needDim 按它找率）。
export const RATE_DIMS = Object.freeze({ food: 'dailyFoodNeed', water: 'dailyWaterNeed', sleep: 'dailySleepNeed', salt: 'dailySaltNeed' });
const FAT_KG = 'fatKg';
const MASS_KG = 'massKg';
// 卷四 §2.1 物种维度、§2.5 rules.body.metabolism 的键、阶段行的两个因子字段（卷四 :306；阶段行由 body.mjs#lifeStageRowOf 判定，L-1 :639）、tissue 族条目字段 reserve（卷四 :285）。
const SPECIES_DIM = Object.freeze({ metabolismMult: 'metabolismMult', sleepHoursPerDay: 'sleepHoursPerDay' });
const METABOLISM = Object.freeze({ table: 'body', key: 'metabolism', energyCurve: 'energyCurve', waterCurve: 'waterCurve', saltKey: 'saltCurve' });
const LIFE = Object.freeze({ foodFactor: 'foodFactor', sleepFactor: 'sleepFactor' });
const RESERVE_FIELD = 'reserve';

const fx = (/** @type {unknown} */ v) => fixedUnits(Number(v));

/**
 * 储备组织质量（卷四 §2.3 :233）：massKg × Σ 有效身体图 tissueFractions[t]（t 取 tissue 族条目 reserve 为真者）；身体图没有这类组织时为 0。massKg 未知即未知。
 * 组织族名取身体图表头 tissueFractions 的键声明（不写族名）。
 * @param {BodyEngine} engine @param {unknown} state @param {Body} body @param {string} subjectId @param {ReturnType<typeof individualMassKg>} mass
 */
function fatKgFrom(engine, state, body, subjectId, mass) {
  if (!mass.known) return UNKNOWN;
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
 *   salt  = lookup(saltCurve, massKg) × metabolismMult × 阶段行 foodFactor（扣除食水本底后的净盐需，份/日）
 *   sleep = sleepHoursPerDay × 阶段行 sleepFactor（T-3），metabolismMult = 0 时恒 0（T-6；卷四 :789 与 :792 冲突按 :792，主会话 11-28 口径）
 *   fatKg = massKg × 储备组织份额（卷四 :233）
 * 各项 Fact 带 base（式子直接结果）与 value（经修正来源）。个体质量未知（物种实体自身等）即四项都未知。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId
 */
export function metabolismOf(engine, state, subjectId) {
  const { food, water, sleep, fatKg } = ratesOf(engine, state, subjectId);
  return Object.freeze({ food, water, sleep, fatKg });
}

/**
 * metabolismOf 的同一推算，另带此刻的个体质量 Fact massKg（卷二十一 reserveDaysRX 读 subject.massKg 时 subjectFactOf 直接取它，不再算一次；ALIVE-1B 提速）。
 * 同一主体只取一次身体（bodyOf）、相对年龄只算一次（质量与阶段共用 relMaturity）；质量直取个体质量式子（bodyView 的 massKg 同出 individualMassKg），不建整份身体视图。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId
 */
export function ratesOf(engine, state, subjectId) {
  return stateMemo(state, engine, [RATES_MEMO, subjectId], (also) => computeRates(engine, state, subjectId, also), dimInputsOf(engine, subjectId), { valid: (r) => ratesStill(engine, state, subjectId, r) }).rates;
}
const RATES_MEMO = 'rules/body/metabolism.mjs#ratesOf';

/**
 * 缓存的三率此刻是否仍与现算逐字相同（ALIVE-1 提速：代谢读数的有效窗）。依赖代号只核本人、物种行与身体图行的维度记录；此外 computeRates 只读两样会变的：
 * 修正来源（核 kernel modifierTokens，同一组 token 即修正输出不变）与时钟（经相对年龄；核建时算好的有效窗 body.mjs#ageWindow：窗内阶段因子与体重逐字不变）。
 * 有来源没声明 token 即不复用（只在整份状态没变时命中，同改前的 WHOLE_STATE）。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @param {ReturnType<typeof computeRates>} r @returns {boolean}
 */
function ratesStill(engine, state, subjectId, r) {
  if (r.age === null) return true;
  const now = clockMinute(engine, state);
  return now >= r.age.from && now <= r.age.until && sameModifierTokens(r.tokens, modifierTokens(engine, state, subjectId));
}

/**
 * ratesOf 的取值（不缓存）：rates 是三率；另记复核用的修正来源 token 与年龄有效窗（质量未知时不读年龄与修正，age 为 null）。
 * 身体经 bodyOf 读到的物种行与身体图行由 also 补记为依赖。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @param {(path: ReadonlyArray<unknown>) => void} also
 */
function computeRates(engine, state, subjectId, also) {
  const body = bodyOf(engine, state, subjectId);
  for (const row of [body.speciesId, body.planId]) dimInputsOf(engine, row).forEach((path) => also(path));
  const tokens = modifierTokens(engine, state, subjectId);
  /** @type {ReturnType<typeof relativeAgesFrom> | undefined} */
  let ages;
  const agesOf = () => { if (ages === undefined) ages = relativeAgesFrom(engine, state, body, subjectId); return ages; };
  const mass = individualMassKg(engine, state, body, subjectId, () => agesOf().relMaturity);
  if (!mass.known) return Object.freeze({ rates: Object.freeze({ food: UNKNOWN, water: UNKNOWN, sleep: UNKNOWN, salt: UNKNOWN, fatKg: UNKNOWN, massKg: UNKNOWN }), tokens, age: null });
  const { kind, speciesId } = body;
  const inputs = {
    mass: mass.value, mult: dim(engine, state, SPECIES_KIND, speciesId, SPECIES_DIM.metabolismMult).value,
    sleepHours: dim(engine, state, SPECIES_KIND, speciesId, SPECIES_DIM.sleepHoursPerDay).value,
  };
  const stage = stageRowFrom(engine, subjectId, agesOf());
  const base = baseRates(engine, inputs, stage);
  const rate = (/** @type {string} */ key, /** @type {number} */ v) => modifiedWith(engine, state, kind, subjectId, key, v, []);
  const rates = Object.freeze({
    food: rate(RATE_DIMS.food, base.food),
    water: rate(RATE_DIMS.water, base.water),
    sleep: rate(RATE_DIMS.sleep, base.sleep),
    salt: rate(RATE_DIMS.salt, base.salt),
    fatKg: fatKgFrom(engine, state, body, subjectId, mass),
    massKg: mass,
  });
  return Object.freeze({ rates, tokens, age: ageWindow(engine, state, body, subjectId, agesOf().lifespan) });
}

/**
 * 某物种任一个体三率基准值（base，未经修正）的客观上界：体重取 [0, massCeilingOf] 内曲线的最大值，阶段因子取各阶段行的最大值，与 baseRates 同一式子。
 * 给还没实体化、身体还没采样的人预存东西用（gen/opening-reserve.mjs）；实发仍按真实身体（ratesOf）。形状同 ratesOf 的三率（{known, base}）。只读。
 * @param {BodyEngine} engine @param {unknown} state @param {string} speciesId
 */
export function ratesCeilingOf(engine, state, speciesId) {
  const curves = metabolismCurvesOf(engine);
  const top = fx(massCeilingOf(engine, state, speciesId));
  const upTo = (/** @type {[bigint, bigint][]} */ pts) => pts.filter((p) => p[0] <= top).reduce((m, p) => (p[1] > m ? p[1] : m), fixedCurveAt(pts, top));
  const most = (/** @type {string} */ field) => stageRowsOf(engine).reduce((m, row) => { const v = fx(row[field]); return v > m ? v : m; }, fixedUnits(0));
  const mult = fx(dim(engine, state, SPECIES_KIND, speciesId, SPECIES_DIM.metabolismMult).value);
  const active = mult > fixedUnits(0) ? fixedScale() : fixedUnits(0);
  const fact = (/** @type {bigint} */ v) => Object.freeze({ known: true, base: fixedToNumber(v) });
  return Object.freeze({
    food: fact(fixedMultiply(fixedMultiply(upTo(curves.energy), mult), most(LIFE.foodFactor))),
    water: fact(fixedMultiply(upTo(curves.water), mult)),
    sleep: fact(fixedMultiply(fixedMultiply(fx(dim(engine, state, SPECIES_KIND, speciesId, SPECIES_DIM.sleepHoursPerDay).value), most(LIFE.sleepFactor)), active)),
    salt: fact(fixedMultiply(fixedMultiply(upTo(curves.salt), mult), most(LIFE.foodFactor))),
  });
}

/**
 * 三率未经修正的值（T-1、T-3、T-6）：只取决于体重、物种的两个量、阶段行的两个因子，按这五个数记在装配期编好的曲线上；成年人体重不变，每次都是同样的数。
 * @param {BodyEngine} engine @param {{mass: unknown, mult: unknown, sleepHours: unknown}} inputs @param {Readonly<Record<string, unknown>>} stage @returns {Readonly<{food: number, water: number, sleep: number, salt: number}>}
 */
function baseRates(engine, inputs, stage) {
  const curves = metabolismCurvesOf(engine);
  return stateMemo(curves, undefined, [inputs.mass, inputs.mult, inputs.sleepHours, stage[LIFE.foodFactor], stage[LIFE.sleepFactor]], () => computeBase(curves, inputs, stage), BASE_INPUTS);
}
// 曲线装配后冻结、不经内核写，依赖键的代号恒定。
const BASE_INPUTS = Object.freeze([Object.freeze(['curves'])]);

/** baseRates 的取值（不缓存）。 @param {ReturnType<typeof metabolismCurvesOf>} curves @param {Parameters<typeof baseRates>[1]} inputs @param {Readonly<Record<string, unknown>>} stage */
function computeBase(curves, inputs, stage) {
  const mult = fx(inputs.mult);
  const m = fx(inputs.mass);
  // T-6：代谢为零的物种三率恒 0（对率为 0 的主体需要容器不累积，卷二十一 R21-4.1）。
  const active = mult > fixedUnits(0) ? fixedScale() : fixedUnits(0);
  const food = fixedMultiply(fixedMultiply(fixedCurveAt(curves.energy, m), mult), fx(stage[LIFE.foodFactor]));
  const water = fixedMultiply(fixedCurveAt(curves.water, m), mult);
  const sleep = fixedMultiply(fixedMultiply(fx(inputs.sleepHours), fx(stage[LIFE.sleepFactor])), active);
  // 钠需随进食量走（IOM 儿童 AI 按能量摄入折算），故与食量同用阶段因子。
  const salt = fixedMultiply(fixedMultiply(fixedCurveAt(curves.salt, m), mult), fx(stage[LIFE.foodFactor]));
  return Object.freeze({ food: fixedToNumber(food), water: fixedToNumber(water), sleep: fixedToNumber(sleep), salt: fixedToNumber(salt) });
}

/**
 * 装配期编 rules.body.metabolism 的两条曲线与 rules.body.saltCurve（ALIVE-1B 提速乙，同 engine.needs 做法）：校验交 kernel lookupCurve 调一次，点列折定点与 lookupCurve 同式；装配层挂 engine.metabolism。
 * @param {{docData: Parameters<typeof ruleValue>[0]}} world @returns {Readonly<{energy: [bigint, bigint][], water: [bigint, bigint][], salt: [bigint, bigint][]}>}
 */
export function compileMetabolism(world) {
  const curves = Object(ruleValue(world.docData, METABOLISM.table, METABOLISM.key));
  return Object.freeze({ energy: curvePoints(curves[METABOLISM.energyCurve]), water: curvePoints(curves[METABOLISM.waterCurve]), salt: curvePoints(ruleValue(world.docData, METABOLISM.table, METABOLISM.saltKey)) });
}

/** 装配层挂上的 engine.metabolism；没有即 E-DIM-STRUCT-FIELD（不兜底现算）。 @param {BodyEngine} engine @returns {ReturnType<typeof compileMetabolism>} */
function metabolismCurvesOf(engine) {
  const m = Object(engine).metabolism;
  if (m === undefined) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.metabolism must be compiled by the mount layer (rules/body/metabolism.mjs#compileMetabolism)');
  return m;
}

// 派生身体维度的读法（维度键 → 取值；卷四 §2.3 massKg 由 body.mjs#individualMassKg 派生（bodyView 同出此式）、fatKg 由本文件派生，两者都取同一主体此刻 ratesOf 已算好的 Fact）：不在表内的维度经 modified 读。
const DERIVED_READS = Object.freeze({
  [MASS_KG]: (/** @type {BodyEngine} */ engine, /** @type {unknown} */ state, /** @type {string} */ id, /** @type {ReturnType<typeof ratesOf>} */ rates) => rates.massKg,
  [FAT_KG]: (/** @type {BodyEngine} */ engine, /** @type {unknown} */ state, /** @type {string} */ id, /** @type {ReturnType<typeof ratesOf>} */ rates) => rates.fatKg,
});

/**
 * 主体的身体维度读数（卷二十一 R21-4.2：reserveDaysRX 只许读卷四登记的身体维度）：派生维度按 DERIVED_READS，其余经 modified 读。返回 Fact。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @param {string} dimension @param {ReturnType<typeof ratesOf>} rates 同一主体此刻的 ratesOf 结果
 */
export function subjectFactOf(engine, state, subjectId, dimension, rates) {
  const read = Object.hasOwn(DERIVED_READS, dimension) ? Reflect.get(DERIVED_READS, dimension) : undefined;
  return read !== undefined ? read(engine, state, subjectId, rates) : modified(engine, state, kindOfEntity(engine, state, subjectId), subjectId, dimension);
}
