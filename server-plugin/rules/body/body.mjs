// 身体读入口 bodyView（卷四 §3.1 :410、§4.2.3 B-1 至 B-9）：全书唯一给出 body.* 的地方。纯读，不写状态。
// 主体：表头声明 bodyPlan 的实体（物种行或以物种行为 template 新建的实体，卷二:131）读自身；否则经主体的 species 维度找物种（个体）。
// 有效身体图（B-9）：主体 bodyPlanOverride 非空取它，否则取物种 bodyPlan。部位完好度（B-2）基值恒 1，只接受挂部位状态实例的修正——
// 状态实例的写者 status.mjs 未建，故此处完好度即基值；有效完好度 eff 按 B-3 读 rules.body.integrity.lostBelow。
// 能力值（B-7）：结构基值（B-1）加 B-4 部位折算项，再过登记修正来源（kernel modifiedWith），钳到表头 bounds。B-5 能力依赖项未建：能力族条目带非空 limitedBy 即报未知读取，不静默略过。
// 部位质量 = 主体 massKg × sizeFraction（B-9）。主体质量按卷四 L-2 派生（individualMassKg，S2-0b）：adultMassKg × lookup(rules.life.growthCurve, relMaturity)，
// relMaturity = 年龄 ÷ 物种 maturityYears，年龄 = 时钟 − birthMinute，单位换算经公共入口 registry.mjs#unitSi（单位表 si / siFromRule），不写单位代号；物种实体自身没有个体质量，读出未知。组织材料按 B-9 优先级：主体 tissueDelta → 部位 tissueOverride → 物种 tissues。
// 遍历映射一律经 presentEntries（null 键不进）；不认任何具体物种、身体图、部位、组织或能力代号，也不按 kind 分支（只看表头声明）。
import { dim, dimInputsOf, dimOrNull, modified, modifiedWith, presentEntries, lookupCurve } from '../../kernel/dimensions.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { KernelError } from '../../kernel/errors.mjs';
import { fixedUnits, fixedSub, fixedMultiply, fixedAdd, fixedScale, fixedToNumber, fixedCurveAt } from '../../kernel/det-math.mjs';
import { SPECIES_KIND, DIM, tableOf, headerOf, planKindOf, structuralBase, fixedZero } from './body-plan.mjs';
import { UNKNOWN } from './species.mjs';
import { ruleValue, unitSi, worldMemo } from '../load/registry.mjs';
import { distributionMax } from '../gen/sample.mjs';

/** @typedef {import('./body-plan.mjs').BodyEngine} BodyEngine */
/** @typedef {import('./body-plan.mjs').Part} Part */
/**
 * 主体的身体（B-9）。
 * @typedef {{kind: string, speciesId: string, planKind: string, planId: string, parts: ReadonlyArray<Part>, fractions: ReadonlyArray<readonly [string, unknown]>, tissues: unknown, delta: unknown}} Body
 */

// 卷四 §2.3 个体维度名（个体 → 物种、个体级身体图与组织偏离）与 §2.2 实例维度名。
const PERSON_DIM = Object.freeze({ species: 'species', bodyPlanOverride: 'bodyPlanOverride', tissueDelta: 'tissueDelta', massKg: 'massKg', adultMassKg: 'adultMassKg', birthMinute: 'birthMinute' });
// 卷四 §2.1 物种维度（成熟年龄）与 §2.5 rules.life 的成长曲线键（L-2）。
const MATURITY_DIM = 'maturityYears';
// 物种成年体重分布（person adultMassKg 由它采样，见 rules.person.sampleFrom）。
const SPECIES_MASS_DIST = 'bodyMassKg';
const LIFE_TABLE = 'life';
const GROWTH_CURVE = 'growthCurve';
// 卷四 §2.3 :214 个体寿命维度；§4.4 L-1 阶段表键与阶段行字段（stage、两个下界）。
const LIFESPAN_DIM = 'lifespanYears';
const STAGES = 'stages';
const STAGE_MIN = Object.freeze({ stage: 'stage', maturity: 'relMaturityMin', age: 'relAgeMin' });
const PART_INTEGRITY = 'partIntegrity';
// 卷二 §1.6 onUnknown 取值：skip = 缺值不参与。
const ON_UNKNOWN_SKIP = 'skip';

/**
 * onUnknown 为 skip 的可选维度：表头没声明或该主体没有值即 null（卷二 §1.6）；其余错误照抛。
 * @param {BodyEngine} engine @param {unknown} state @param {string} kind @param {string} id @param {string} dimension @returns {unknown}
 */
function optional(engine, state, kind, id, dimension) {
  if (headerOf(engine, kind, dimension).onUnknown !== ON_UNKNOWN_SKIP) return null;
  const fact = dimOrNull(engine, state, kind, id, dimension);
  return fact === null ? null : fact.value;
}

/**
 * 主体的物种实体、有效身体图与主体级组织偏离（B-9）。表头声明了 bodyPlan 的表，主体自身即物种实体；否则读主体的 species 维度。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @returns {Body}
 */
export function bodyOf(engine, state, subjectId) {
  return stateMemo(state, engine, [MEMO.body, subjectId], (also) => {
    const body = buildBody(engine, state, subjectId);
    for (const row of [body.speciesId, body.planId]) dimInputsOf(engine, row).forEach((path) => also(path));
    return Object.freeze(body);
  }, dimInputsOf(engine, subjectId));
}

// 派生缓存（ALIVE-1B 提速；stateMemo，不进 state 与 saveDigest，可从空重建）：bodyOf 只由本人、物种行、身体图行的维度读数推出，只随这三个实体的记录作废（别人走动不影响）；frameOf 只由身体图行推出。
const MEMO = Object.freeze({ body: 'rules/body/body.mjs#bodyOf', frame: 'rules/body/body.mjs#frameOf', units: 'rules/body/body.mjs#ageUnits' });

/** bodyOf 的取值（不缓存）。 @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @returns {Body} */
function buildBody(engine, state, subjectId) {
  const kind = kindOfEntity(engine, state, subjectId);
  const ownPlan = Object.keys(headerOf(engine, kind, DIM.bodyPlan)).length > 0;
  const speciesId = ownPlan ? subjectId : dim(engine, state, kind, subjectId, PERSON_DIM.species).value;
  const override = optional(engine, state, kind, subjectId, PERSON_DIM.bodyPlanOverride);
  const planId = override !== null && override !== undefined ? String(override) : dim(engine, state, SPECIES_KIND, speciesId, DIM.bodyPlan).value;
  const planKind = planKindOf(engine);
  return {
    kind, speciesId, planKind, planId,
    parts: dim(engine, state, planKind, planId, DIM.parts).value,
    fractions: presentEntries(dim(engine, state, planKind, planId, DIM.tissueFractions).value),
    tissues: dim(engine, state, SPECIES_KIND, speciesId, DIM.tissues).value,
    delta: optional(engine, state, kind, subjectId, PERSON_DIM.tissueDelta),
  };
}

/**
 * 年龄比（定点）：(clock − birthMinute) ÷ 分母维度的值，两边各按表头单位换成 si 后相除（有理数，最后一次整除截断）。
 * relMaturity（分母 = 物种 maturityYears，卷四 §2.3 :212–:213）与 relAge（分母 = 个体 lifespanYears，卷四 :217）同用这一个式子。分母不为正即 E-DIM-DOMAIN-RANGE。
 * @param {BodyEngine} engine @param {unknown} state @param {string} kind 个体表 @param {number} birth @param {string} denKind 分母维度所在表 @param {string} denDim @param {unknown} denValue
 * @returns {bigint}
 */
function ageRatio(engine, state, kind, birth, denKind, denDim, denValue) {
  const { k, d } = ratioParts(engine, kind, denKind, denDim, denValue);
  return (BigInt(clockMinute(engine, state) - birth) * k) / d;
}

/**
 * 年龄比的两个整数因子：比值 = 年龄（分钟）× k ÷ d（整除截断）。k = an·md·one²，d = ad·den·mn（同原式 age·an·md·one·one ÷ (ad·den·mn)，只是先把与年龄无关的乘好）。分母不为正即 E-DIM-DOMAIN-RANGE。
 * @param {BodyEngine} engine @param {string} kind @param {string} denKind @param {string} denDim @param {unknown} denValue @returns {{k: bigint, d: bigint}}
 */
function ratioParts(engine, kind, denKind, denDim, denValue) {
  const [an, ad, mn, md] = worldMemo(engine.docData, [MEMO.units, kind, denKind, denDim], () => Object.freeze([
    ...unitSi(engine.docData, headerOf(engine, kind, PERSON_DIM.birthMinute).unit),
    ...unitSi(engine.docData, headerOf(engine, denKind, denDim).unit),
  ]));
  const one = fixedScale();
  const den = fixedUnits(Number(denValue));
  if (den <= fixedZero()) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `${denKind}.${denDim}: must be > 0`);
  // 比值（定点）= age·an/ad ÷ (den/one · mn/md) × one。
  return { k: an * md * one * one, d: ad * den * mn };
}

/**
 * 阶段行（卷四 §2.3 :218、§4.4 L-1）：rules.life.stages 中 relMaturity ≥ relMaturityMin 且 relAge ≥ relAgeMin（两个下界闭）的最后一行。
 * 相对年龄取 relativeAgesOf（同一 ageRatio 式子）。没有一行达到即 E-DIM-UNKNOWN-READ。全书判阶段只此一处：lifeStageOf 取它的 stage，代谢推算（rules/body/metabolism.mjs）取它的因子。
 * @param {BodyEngine} engine @param {unknown} state @param {string} personId @returns {Readonly<Record<string, unknown>>}
 */
export function lifeStageRowOf(engine, state, personId) {
  return stageRowFrom(engine, personId, relativeAgesOf(engine, state, personId));
}

/** 相对年龄 → 阶段行（lifeStageRowOf 与 metabolism.mjs 已取得相对年龄时共用的唯一判阶段式子）。阶段行下界取装配期编好的 engine.life.stages。 @param {BodyEngine} engine @param {string} personId @param {{relMaturity: bigint, relAge: bigint}} ages @returns {Readonly<Record<string, unknown>>} */
export function stageRowFrom(engine, personId, ages) {
  const { relMaturity, relAge } = ages;
  const reached = lifeOf(engine).stages.filter((s) => s.maturity <= relMaturity && s.age <= relAge);
  if (reached.length === 0) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${personId}: no rules.${LIFE_TABLE}.${STAGES} row reached`);
  return reached[reached.length - 1].row;
}

/**
 * 装配期编 rules.life 的两件（ALIVE-1B 提速乙，同 engine.needs 做法，规则层，世界数据加载后深冻结、开局即编一次）：成长曲线折成定点点列（校验交 kernel lookupCurve 调一次，
 * 点列折定点与 lookupCurve 同式 fixedUnits），阶段表各行两个下界折定点。装配层（rules/load/mount.mjs）挂 engine.life；坏数据开局即拒。
 * @param {{docData: Parameters<typeof ruleValue>[0]}} world @returns {Readonly<{growth: [bigint, bigint][], stages: ReadonlyArray<Readonly<{row: Readonly<Record<string, unknown>>, maturity: bigint, age: bigint}>>}>}
 */
export function compileLife(world) {
  const curve = ruleValue(world.docData, LIFE_TABLE, GROWTH_CURVE);
  const growth = curvePoints(curve);
  const raw = ruleValue(world.docData, LIFE_TABLE, STAGES);
  const stages = Object.freeze((Array.isArray(raw) ? raw : []).map((s) => Object.freeze({ row: Object(s), maturity: fixedUnits(Number(Object(s)[STAGE_MIN.maturity])), age: fixedUnits(Number(Object(s)[STAGE_MIN.age])) })));
  return Object.freeze({ growth, stages });
}

/**
 * 曲线值折成定点点列（装配期用）：先交 kernel lookupCurve 校验一次（非空、[x, y] 数、x 严格递增，不合即 E-DIM-STRUCT-FIELD），点列折定点与 lookupCurve 同式 fixedUnits；
 * 结果冻结，交 det-math#fixedCurveAt 插值（与 lookupCurve 同一插值）。metabolism.mjs 编代谢曲线同用本函数。
 * @param {unknown} curve @returns {[bigint, bigint][]}
 */
export function curvePoints(curve) {
  lookupCurve(curve, fixedZero());
  /** @type {[bigint, bigint][]} */
  const pts = (Array.isArray(curve) ? curve : []).map((p) => [fixedUnits(Number(p[0])), fixedUnits(Number(p[1]))]);
  for (const p of pts) Object.freeze(p);
  Object.freeze(pts);
  return pts;
}

/** 装配层挂上的 engine.life；没有即 E-DIM-STRUCT-FIELD（engine 须经 mountKernel 装配，不兜底现算）。 @param {BodyEngine} engine @returns {ReturnType<typeof compileLife>} */
function lifeOf(engine) {
  const life = Object(engine).life;
  if (life === undefined) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.life must be compiled by the mount layer (rules/body/body.mjs#compileLife)');
  return life;
}

/**
 * 生活阶段读口（卷四 §2.3 :218、§4.4 L-1）：lifeStageRowOf 所得阶段行的 stage 代号。
 * 读者：卷十四人需求块 stage 选择器（rules/skill/prereq.mjs）。
 * @param {BodyEngine} engine @param {unknown} state @param {string} personId @returns {string}
 */
export function lifeStageOf(engine, state, personId) {
  return String(lifeStageRowOf(engine, state, personId)[STAGE_MIN.stage]);
}

/**
 * 个体的相对年龄（卷四 §2.3 :212–:213；L-1 阶段判定、L-2 成长共用、N1 代谢推算共用）：relMaturity = 年龄 ÷ 物种 maturityYears，relAge = 年龄 ÷ 个体 lifespanYears（修正后）。
 * 同用 ageRatio 一个式子；任一输入读出未知即 E-DIM-UNKNOWN-READ 照抛。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @returns {{relMaturity: bigint, relAge: bigint}}
 */
export function relativeAgesOf(engine, state, subjectId) {
  return relativeAgesFrom(engine, state, bodyOf(engine, state, subjectId), subjectId);
}

/** 相对成熟度（relativeAgesFrom 的那一项；只要它时不必连寿命一起算）。 @param {BodyEngine} engine @param {unknown} state @param {Body} body @param {string} subjectId @returns {bigint} */
export function relMaturityFrom(engine, state, body, subjectId) {
  return maturityAt(engine, state, body, Number(dim(engine, state, body.kind, subjectId, PERSON_DIM.birthMinute).value));
}

/** 出生时刻已知时的相对成熟度。 @param {BodyEngine} engine @param {unknown} state @param {Body} body @param {number} birth @returns {bigint} */
const maturityAt = (engine, state, body, birth) => ageRatio(engine, state, body.kind, birth, SPECIES_KIND, MATURITY_DIM, dim(engine, state, SPECIES_KIND, body.speciesId, MATURITY_DIM).value);

/**
 * 已取得 bodyOf 时的相对年龄（relativeAgesOf 与代谢推算共用，免同一主体重复取身体）。另带算 relAge 用的修正后寿命 lifespan（推有效窗 ageWindow 时用同一个值）。
 * @param {BodyEngine} engine @param {unknown} state @param {Body} body @param {string} subjectId @returns {{relMaturity: bigint, relAge: bigint, lifespan: unknown}}
 */
export function relativeAgesFrom(engine, state, body, subjectId) {
  const birth = Number(dim(engine, state, body.kind, subjectId, PERSON_DIM.birthMinute).value);
  const lifespan = modified(engine, state, body.kind, subjectId, LIFESPAN_DIM).value;
  return {
    relMaturity: maturityAt(engine, state, body, birth),
    relAge: ageRatio(engine, state, body.kind, birth, body.kind, LIFESPAN_DIM, lifespan),
    lifespan,
  };
}

/**
 * 相对年龄推出的阶段与生长系数的有效窗（ALIVE-1 提速：成年人的阶段因子与体重在跨阶段前一直不变，不必每分钟重算）：
 * 返回此刻起到 until（含）为止的每一分钟，按 stageRowFrom 判出的阶段行、按 individualMassKg 查的生长系数都与此刻逐字相同。
 * 与 relativeAgesFrom 同一式子（同一 birth、物种 maturityYears 与交来的修正后寿命 lifespan）：年龄比随时钟单调不减，阶段只在某个尚未达到的下界被越过时变，
 * 生长系数在相对成熟度过了生长曲线末点后取末点值、之前每变一次就变；所以 until = 这些界里最早被越过的那一分钟减一，越界时刻按整除截断的式子反解（全程整数）。
 * 年龄为负（截断不是向下取整）或单位因子不为正时不推窗，until 即此刻。没有一行达到即 E-DIM-UNKNOWN-READ（同 stageRowFrom）。
 * @param {BodyEngine} engine @param {unknown} state @param {Body} body @param {string} subjectId @param {unknown} lifespan @returns {Readonly<{from: number, until: number}>}
 */
export function ageWindow(engine, state, body, subjectId, lifespan) {
  const birth = Number(dim(engine, state, body.kind, subjectId, PERSON_DIM.birthMinute).value);
  const now = clockMinute(engine, state);
  const m = ratioParts(engine, body.kind, SPECIES_KIND, MATURITY_DIM, dim(engine, state, SPECIES_KIND, body.speciesId, MATURITY_DIM).value);
  const a = ratioParts(engine, body.kind, body.kind, LIFESPAN_DIM, lifespan);
  const age = BigInt(now - birth);
  const relM = (age * m.k) / m.d;
  const relA = (age * a.k) / a.d;
  const { stages, growth } = lifeOf(engine);
  if (!stages.some((s) => s.maturity <= relM && s.age <= relA)) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${subjectId}: no rules.${LIFE_TABLE}.${STAGES} row reached`);
  if (age < 0n || m.k <= 0n || a.k <= 0n || m.d <= 0n || a.d <= 0n) return Object.freeze({ from: now, until: now });
  // 年龄比 ≥ t 的最早年龄：age·k ÷ d（截断）≥ t 当且仅当 age·k ≥ t·d（age ≥ 0，k、d > 0），即 age ≥ ⌈t·d ÷ k⌉。
  const ageFor = (/** @type {bigint} */ t, /** @type {{k: bigint, d: bigint}} */ p) => (t * p.d + p.k - 1n) / p.k;
  /** @type {bigint[]} */
  const flips = [];
  for (const s of stages) {
    if (s.maturity <= relM && s.age <= relA) continue;
    const needM = s.maturity <= relM ? age : ageFor(s.maturity, m);
    const needA = s.age <= relA ? age : ageFor(s.age, a);
    flips.push(needM > needA ? needM : needA);
  }
  // 还没过生长曲线末点：生长系数随相对成熟度变，相对成熟度下一次加一就可能变。
  if (relM < growth[growth.length - 1][0]) flips.push(ageFor(relM + 1n, m));
  if (flips.length === 0) return Object.freeze({ from: now, until: Number.MAX_SAFE_INTEGER });
  const first = flips.reduce((x, y) => (y < x ? y : x));
  return Object.freeze({ from: now, until: birth + Number(first) - 1 });
}

/**
 * 个体质量（卷四 §2.3 :220、§4.4 L-2）：massKg = adultMassKg × lookup(rules.life.growthCurve, relMaturity)，
 * relMaturity = (clock − birthMinute) ÷ 物种 maturityYears（卷四 §2.3 :212–:213），两边各按表头单位换成 si 后相除（有理数，最后一次整除截断）。
 * 再过登记修正来源（massKg 表头 modifiable）。主体表头没有声明 massKg（物种实体）或任一输入读出未知（E-DIM-UNKNOWN-READ）即未知。
 * 调用方另要相对年龄时可交 relOf（返回 relativeAgesFrom 的 relMaturity，同一 birth、同一物种 maturityYears、同一时钟，值与这里自算的相同），三个输入读到后才调它，免同一主体再算一次 ageRatio（ALIVE-1B 提速）。
 * @param {BodyEngine} engine @param {unknown} state @param {Body} body @param {string} subjectId @param {() => bigint} [relOf]
 */
export function individualMassKg(engine, state, body, subjectId, relOf) {
  if (Object.keys(headerOf(engine, body.kind, PERSON_DIM.massKg)).length === 0 || body.speciesId === subjectId) return UNKNOWN;
  let adult; let birth; let maturity;
  try {
    adult = dim(engine, state, body.kind, subjectId, PERSON_DIM.adultMassKg).value;
    birth = dim(engine, state, body.kind, subjectId, PERSON_DIM.birthMinute).value;
    maturity = dim(engine, state, SPECIES_KIND, body.speciesId, MATURITY_DIM).value;
  } catch (e) {
    if (Object(e).code === 'E-DIM-UNKNOWN-READ') return UNKNOWN;
    throw e;
  }
  const rel = relOf !== undefined ? relOf() : ageRatio(engine, state, body.kind, Number(birth), SPECIES_KIND, MATURITY_DIM, maturity);
  const y = fixedCurveAt(lifeOf(engine).growth, rel);
  const base = fixedToNumber(fixedMultiply(fixedUnits(Number(adult)), y));
  return modifiedWith(engine, state, body.kind, subjectId, PERSON_DIM.massKg, base, []);
}

/**
 * 某物种任一个体质量的客观上界（kg）：物种 bodyMassKg 分布的上界（gen/sample.mjs#distributionMax，即成年体重 adultMassKg 采样的上限）× 生长曲线的最大值。
 * 与 individualMassKg 同一式子取上界，不过修正来源（刚建档的个体没有修正）。分布没有上界即 E-DIM-UNKNOWN-READ（缺客观数据，不拿常数代替）。只读。
 * @param {BodyEngine} engine @param {unknown} state @param {string} speciesId @returns {number}
 */
export function massCeilingOf(engine, state, speciesId) {
  const top = distributionMax(dim(engine, state, SPECIES_KIND, speciesId, SPECIES_MASS_DIST).value);
  if (top === null) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${speciesId}.${SPECIES_MASS_DIST}: distribution has no upper bound`);
  const y = lifeOf(engine).growth.reduce((m, p) => (p[1] > m ? p[1] : m), fixedZero());
  return fixedToNumber(fixedMultiply(fixedUnits(top), y));
}

/** 装配期编好的阶段行（rules.life.stages 原行，次序同表）。只读。 @param {BodyEngine} engine @returns {ReadonlyArray<Readonly<Record<string, unknown>>>} */
export function stageRowsOf(engine) {
  return lifeOf(engine).stages.map((s) => s.row);
}

/**
 * 部位 p 组织 t 的材料（B-9）：主体 tissueDelta[p][t] → 部位 tissueOverride[t] → 物种 tissues[t]，取第一个非 null 者；三处都没有即 undefined（缺口，不以别的材料代替）。
 * @param {Body} body @param {Part} part @param {string} tissue @returns {string | undefined}
 */
export function tissueMaterial(body, part, tissue) {
  const pick = (/** @type {unknown} */ map) => (map === null || map === undefined ? undefined : presentEntries(map).find(([t]) => t === tissue));
  const deltaRow = body.delta === null || body.delta === undefined ? undefined : presentEntries(body.delta).find(([p]) => p === part.id);
  const hit = (deltaRow === undefined ? undefined : pick(deltaRow[1])) ?? pick(part.tissueOverride) ?? pick(body.tissues);
  return hit === undefined ? undefined : String(hit[1]);
}

/**
 * 有效完好度（B-3）：部位或其任一祖先的完好度 ≤ lostBelow 即 0（丧失并向下传播），否则取本部位完好度。integrity: 部位 id → 定点。
 * @param {Map<string, Part>} byId @param {Map<string, bigint>} integrity @param {bigint} lostBelow @param {Part} part @returns {bigint}
 */
function effOf(byId, integrity, lostBelow, part) {
  for (let at = part; at !== undefined; at = at.parent === null ? undefined : byId.get(at.parent)) {
    if ((integrity.get(at.id) ?? fixedZero()) <= lostBelow) return fixedZero();
  }
  return integrity.get(part.id) ?? fixedZero();
}

/**
 * 身体图推出的各项能力：结构基值、B-4 的 add 项、上下界、eff 等。完好度还没有写者（各部位恒为 1），所以只由身体图与规则推出，同一张身体图的人共用一份；
 * 状态修正不在内，每次由 factOf 现算（修正来源读什么由它自己定，不能缓存）。
 * @param {BodyEngine} engine @param {unknown} state @param {Body} body
 */
function frameOf(engine, state, body) {
  return stateMemo(state, engine, [MEMO.frame, body.planKind, body.planId], () => {
    const one = fixedScale();
    const lostBelow = fixedUnits(Number(Object(ruleValue(engine.docData, 'body', 'integrity')).lostBelow));
    const byId = new Map(body.parts.map((p) => [p.id, p]));
    const integrity = new Map(body.parts.map((p) => [p.id, one]));
    const eff = new Map(body.parts.map((p) => [p.id, effOf(byId, integrity, lostBelow, p)]));
    const capDefs = Object(tableOf(engine, body.planKind).capabilities);
    /** @type {Map<string, Readonly<{base: number, terms: readonly number[], bounds: readonly number[]}>>} */
    const caps = new Map();
    for (const [key, c] of structuralBase(engine, body.parts)) {
      if (presentEntries(c.limitedBy).length > 0) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `capability ${JSON.stringify(c.cap)}: limitedBy terms (卷四 B-5) not built`);
      // B-4：每个贡献 > 0 的部位一条 add 项 −contributes × (1 − eff)。
      const terms = body.parts.flatMap((p) => presentEntries(p.contributes).filter(([cap, w]) => cap === c.cap && fixedUnits(Number(w)) > fixedZero())
        .map(([, w]) => fixedToNumber(fixedSub(fixedZero(), fixedMultiply(fixedUnits(Number(w)), fixedSub(one, eff.get(p.id) ?? fixedZero()))))));
      const bounds = Object(capDefs[key]).bounds;
      if (!Array.isArray(bounds)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${body.planKind}.capabilities.${key}: header must declare bounds`);
      caps.set(key, Object.freeze({ base: fixedToNumber(c.base), terms: Object.freeze(terms), bounds }));
    }
    return Object.freeze({ integrity, eff, caps });
  }, dimInputsOf(engine, body.planId));
}

/** 一项能力此刻的 Fact：结构基值加 add 项，过登记的修正来源，再按上下界钳。 @param {BodyEngine} engine @param {unknown} state @param {Body} body @param {string} subjectId @param {string} key @param {Readonly<{base: number, terms: readonly number[], bounds: readonly number[]}>} c */
function factOf(engine, state, body, subjectId, key, c) {
  const fact = modifiedWith(engine, state, body.planKind, subjectId, key, c.base, c.terms);
  return Object.freeze({ ...fact, value: Math.min(Math.max(fact.value, c.bounds[0]), c.bounds[1]) });
}

/**
 * 只要一项能力时用它，不建整份身体视图（清醒、能力、步速每次行动都要判）；与 bodyView 的 dims[key] 同一处算。没有这项能力为 undefined。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @param {string} key 能力的 dimKey
 * @returns {Readonly<{known: boolean, value: unknown}> | undefined}
 */
export function capabilityFact(engine, state, subjectId, key) {
  const body = bodyOf(engine, state, subjectId);
  const c = frameOf(engine, state, body).caps.get(key);
  return c === undefined ? undefined : factOf(engine, state, body, subjectId, key, c);
}

/**
 * kernelApi 读入口 bodyView(engine, state, subjectId)（卷四 §3.1 :410）。
 * 返回 {kind, id, bodyPlan, massKg: Fact, dims: {<能力 dimKey>: Fact（base = 结构基值）, partIntegrity: Fact}, parts: [{id, parent, sizeFraction, vital, integrity, eff, massKg: Fact, tissues: {<组织>: Fact}}], condition}。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId
 */
export function bodyView(engine, state, subjectId) {
  const body = bodyOf(engine, state, subjectId);
  const { integrity, eff, caps } = frameOf(engine, state, body);
  const effAt = (/** @type {Part} */ p) => eff.get(p.id) ?? fixedZero();
  /** @type {Record<string, Readonly<{known: boolean, applicable: boolean, current: boolean, value: unknown, base?: number}>>} */
  const dims = {};
  for (const [key, c] of caps) dims[key] = factOf(engine, state, body, subjectId, key, c);
  dims[PART_INTEGRITY] = Object.freeze({ known: true, applicable: true, current: true, value: Object.freeze(Object.fromEntries([...integrity].map(([p, v]) => [p, fixedToNumber(v)]))) });
  const mass = individualMassKg(engine, state, body, subjectId);
  const parts = Object.freeze(body.parts.map((p) => Object.freeze({
    id: p.id, parent: p.parent, sizeFraction: p.sizeFraction, vital: p.vital,
    integrity: fixedToNumber(integrity.get(p.id) ?? fixedZero()), eff: fixedToNumber(effAt(p)),
    massKg: mass.known ? Object.freeze({ ...mass, value: fixedToNumber(fixedMultiply(fixedUnits(Number(mass.value)), fixedUnits(Number(p.sizeFraction)))) }) : UNKNOWN,
    tissues: Object.freeze(Object.fromEntries(body.fractions.map(([t]) => {
      const mat = tissueMaterial(body, p, t);
      return [t, mat === undefined ? UNKNOWN : Object.freeze({ known: true, applicable: true, current: true, value: mat })];
    }))),
  })));
  const condition = body.parts.reduce((acc, p) => fixedAdd(acc, fixedMultiply(fixedUnits(Number(p.sizeFraction)), effAt(p))), fixedZero());
  return Object.freeze({ kind: body.kind, id: subjectId, bodyPlan: body.planId, massKg: mass, dims: Object.freeze(dims), parts, condition: fixedToNumber(condition) });
}
