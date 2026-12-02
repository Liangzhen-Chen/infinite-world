// 负重（卷四 §4.6 M-1～M-3；台账 X-13：全书唯一给出「负重 → 速度、体力系数」的地方，卷十七只调本文件入口、不另写负重式）。
// loadOf(engine, state, carrierId) → {carriedKg, loadCapacityKg, ratio, speedFactor, staminaFactor}（各项 Fact）。
// 步速 moveSpeedOf（M-4，调用者 rules/travel/trip.mjs#localTrip）建在本文件，与 loadOf 共用同一段负重计算（含 extraKg 额外负重），不另算；典型速度 typicalSpeedOf（M-7）随其生产调用者（R1b 行程合成）再建。
// 曲线与键只读 rules.body.carry；能力值读 bodyView。
// 规则层不认任何物种、步态、能力、物品、资源代号。纯读，不写状态，不进 saveDigest。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, modified, modifiedWith, lookupCurve } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { fixedUnits, fixedAdd, fixedMultiply, fixedDivide, fixedScale, fixedToNumber } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { accountsOf, lotSpot } from '../economy/ledger.mjs';
import { outfitRule } from '../social/outfit.mjs';
import { SPECIES_KIND, DIM, headerOf, planKindOf, fixedZero } from './body-plan.mjs';
import { bodyOf, capabilityFact, individualMassKg } from './body.mjs';

// rules.body.carry（卷四 §2.5 :313）。
const BODY = 'body';
const CARRY = 'carry';
// 卷四 §2.1 物种维度、§2.3 个体维度（卷文定义名，非种类代号）；物品质量维度（卷三乙 §4.2）。
const SPECIES_DIM = Object.freeze({ carryMult: 'carryMult' });
const PERSON_DIM = Object.freeze({ species: 'species', attributes: 'attributes', loadCapacityKg: 'loadCapacityKg' });
const MASS_DIM = 'massKg';
// 卷四 §2.1 物种的步速基值与各步态系数维度（M-4）；步态词表族及其条目字段（卷四 :749 drivenBy）。
const SPEED_BASE = 'speedBase';
const GAITS_DIM = 'gaits';
const GAIT_FAMILY = 'gait';
const DRIVEN_BY = 'drivenBy';
const CLASSES_DIM = 'classes';
// 能力族条目字段（卷二 §3.6 dimKey）。
const DIM_KEY = 'dimKey';
const PARTS_DIM = DIM.parts;
const UNKNOWN_READ = 'E-DIM-UNKNOWN-READ';
// 缺口代号（只在本文件）。
const GAP = Object.freeze({
  itemMass: 'carried_mass', bodyMass: 'subject_mass', speciesDim: 'carry_mult', attribute: 'attribute', capability: 'capability',
  capacitySource: 'capacity_source', zeroCapacity: 'zero_capacity',
  speedBase: 'speed_base', gaits: 'gaits', strideDriver: 'stride_driver', strideCapability: 'stride_capability',
});

/** 读数：known 假时 value 为 null、gaps 列缺口代号。 @template T @typedef {Readonly<{known: boolean, applicable: boolean, current: boolean, value: T | null, gaps: readonly string[]}>} Fact */
/** 本模块读的 engine 字段：身体读入口所读的、加上账本。 @typedef {import('./body-plan.mjs').BodyEngine & import('../economy/ledger.mjs').LedgerEngine} LoadEngine */
/** @typedef {{allometry: unknown, attr: string, attrCurve: unknown, cap: string, speedCurve: unknown, staminaCurve: unknown, capacitySource: ReadonlyArray<{class: string, dim: string}>}} CarryRule */

/** @param {readonly string[]} gaps @returns {Fact<null>} */
const unknown = (gaps) => Object.freeze({ known: false, applicable: true, current: true, value: null, gaps: Object.freeze([...new Set(gaps)].sort()) });
/** @template T @param {T} value @returns {Fact<T>} */
const known = (value) => Object.freeze({ known: true, applicable: true, current: true, value, gaps: Object.freeze([]) });
/** 缺口合并：任一输入未知即结果未知。 @param {ReadonlyArray<Fact<unknown>>} facts */
const gapsOf = (facts) => facts.flatMap((f) => (f.known ? [] : f.gaps));

/** rules.body.carry（加载器已按登记声明核形状）。 @param {LoadEngine} engine @returns {CarryRule} */
const carryRule = (engine) => Object(ruleValue(engine.docData, BODY, CARRY));

/** 词表族条目（没有即 E-DIM-REF-MISSING）。 @param {LoadEngine} engine @param {string} family @param {unknown} code @returns {Record<string, unknown>} */
function vocabRow(engine, family, code) {
  const entries = Object(Object(Object(Object(engine.vocab).families)[family]).entries);
  if (typeof code !== 'string' || !Object.hasOwn(entries, code)) throw new KernelError('E-DIM-REF-MISSING', {}, `${family} ${JSON.stringify(code)}: no such entry`);
  return Object(entries[code]);
}

/** 维度读数；读不到（E-DIM-UNKNOWN-READ）即未知带缺口 gap。 @param {() => unknown} read @param {string} gap @returns {Fact<unknown>} */
function tryRead(read, gap) {
  try { return known(read()); } catch (e) {
    if (e instanceof KernelError && e.code === UNKNOWN_READ) return unknown([gap]);
    throw e;
  }
}

/** 能力族名（身体图表头 parts.contributes 的键声明，卷四 §2.2）。 @param {LoadEngine} engine @returns {string} */
function capFamilyOf(engine) {
  const capFamily = Object(Object(Object(Object(headerOf(engine, planKindOf(engine), PARTS_DIM).of).fields).contributes).key).vocab;
  if (typeof capFamily !== 'string') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${PARTS_DIM}.contributes: header must declare a vocab key`);
  return capFamily;
}

/** 身体能力的 dimKey → 能力代号（能力族里 dimKey 等于它的那一条，须恰一条）。 @param {LoadEngine} engine @param {string} dimKey @returns {string} */
export function capabilityOf(engine, dimKey) {
  const entries = Object(Object(Object(Object(engine.vocab).families)[capFamilyOf(engine)]).entries);
  const hits = Object.keys(entries).filter((c) => Object(entries[c])[DIM_KEY] === dimKey);
  if (hits.length !== 1) throw new KernelError('E-DIM-REF-MISSING', {}, `${dimKey}: want exactly one capability with this ${DIM_KEY}, found ${hits.length}`);
  return hits[0];
}

/** 能力代号 → 身体能力的 dimKey（能力族条目字段；能力族名取身体图表头 parts.contributes 的键声明，卷四 §2.2）。 @param {LoadEngine} engine @param {string} cap */
export function dimKeyOf(engine, cap) {
  return String(vocabRow(engine, capFamilyOf(engine), cap)[DIM_KEY]);
}

/**
 * M-1 所负之重：承载者名下全部账户（卷六 :358 三元键，聚落库存、钱袋、在途货都只是用途分区；卷五 :503 放在某处的物记在地点名下，故人名下即随身之物，
 * 主会话 S2-R1a 定以账户为准、不过滤用途分区）各账户余额（落点 spot 有值的批次是放在某处的，不在身上，不计；ALIVE-1 PR-B0）× 该资源所对应物品行的 massKg。逐件物的实例批次（outfit 入账 1 件）也在账户里，持有边不再另算，不重复计数。
 * 资源行没有物品字段（outfit.resourceItemField）的是份额、债权一类非物（卷六 §2.1），不是物品，不计质量；物品质量读不到即缺口（不当 0）。
 * 搭载其上的个体（卷十七 aboardOf，R17-2.8）与牵引等效负重（towShareOf，R17-8.3）：搭载边、牵引边在现世界没有写者，这两项是真实的空，不是取 0 顶替；那两张卡建边时在此加项。
 * extraKg 是额外负重（回程带的水一类，还不在账上的重量，非负有限数），在已知总重上直接加；已有缺口时仍未知。
 * @param {LoadEngine} engine @param {object} state @param {string} carrierId @param {number} extraKg @returns {Fact<number>}
 */
function carriedKgOf(engine, state, carrierId, extraKg) {
  const itemField = String(outfitRule(engine).resourceItemField);
  const resourceFamily = 'resource';
  let total = fixedZero();
  /** @type {string[]} */
  const gaps = [];
  for (const a of accountsOf(engine, state, carrierId)) {
    const item = vocabRow(engine, resourceFamily, a.resource)[itemField];
    if (item === undefined || item === null) continue;
    if (lotSpot(engine, state, a.account) !== null) continue; // 放在某处的货（落点有值）不在身上，不计负重
    const m = tryRead(() => dim(engine, state, kindOfEntity(engine, state, String(item)), String(item), MASS_DIM).value, GAP.itemMass);
    if (!m.known) { gaps.push(...m.gaps); continue; }
    total = fixedAdd(total, fixedMultiply(fixedUnits(a.balance), fixedUnits(Number(m.value))));
  }
  return gaps.length > 0 ? unknown(gaps) : known(fixedToNumber(fixedAdd(total, fixedUnits(extraKg))));
}

/** 个体 = 表头声明 species 维度的实体（卷四 §2.3；物种行与物品不是）。 @param {LoadEngine} engine @param {object} state @param {string} id */
const isIndividual = (engine, state, id) => Object.keys(headerOf(engine, kindOfEntity(engine, state, id), PERSON_DIM.species)).length > 0;

/**
 * M-2 承载能力。个体：lookup(carry.allometry, massKg) × species.carryMult × lookup(carry.attrCurve, attributes[carry.attr]) × body[carry.cap 的 dimKey]，再经修正管线。
 * 非个体：依序取 carry.capacitySource 中第一条 class 为承载者所挂组件类的条目，承载能力取该条目 dim 所指维度；没有一条匹配即未知（capacity_source）。
 * @param {LoadEngine} engine @param {object} state @param {string} carrierId @param {CarryRule} carry @returns {Fact<number>}
 */
function loadCapacityOf(engine, state, carrierId, carry) {
  const kind = kindOfEntity(engine, state, carrierId);
  if (!isIndividual(engine, state, carrierId)) {
    const classes = Object.keys(headerOf(engine, kind, CLASSES_DIM)).length > 0 ? tryRead(() => dim(engine, state, kind, carrierId, CLASSES_DIM).value, GAP.capacitySource) : known([]);
    const have = Array.isArray(classes.value) ? classes.value : [];
    const src = carry.capacitySource.find((s) => have.includes(s.class));
    if (src === undefined) return unknown([GAP.capacitySource]);
    const v = tryRead(() => dim(engine, state, kind, carrierId, src.dim).value, GAP.capacitySource);
    return v.known ? known(Number(v.value)) : unknown(v.gaps);
  }
  const body = bodyOf(engine, state, carrierId);
  const massFact = individualMassKg(engine, state, body, carrierId);
  const mass = massFact.known ? known(Number(massFact.value)) : unknown([GAP.bodyMass]);
  const mult = tryRead(() => dim(engine, state, SPECIES_KIND, body.speciesId, SPECIES_DIM.carryMult).value, GAP.speciesDim);
  const attrs = tryRead(() => modified(engine, state, kind, carrierId, PERSON_DIM.attributes).value, GAP.attribute);
  const attr = attrs.known && Object.hasOwn(Object(attrs.value), carry.attr) && typeof Object(attrs.value)[carry.attr] === 'number' ? known(Number(Object(attrs.value)[carry.attr])) : unknown([GAP.attribute]);
  const capFact = capabilityFact(engine, state, carrierId, dimKeyOf(engine, carry.cap));
  const cap = capFact !== undefined && capFact.known ? known(Number(capFact.value)) : unknown([GAP.capability]);
  const missing = gapsOf([mass, mult, attr, cap]);
  if (missing.length > 0) return unknown(missing);
  const base = [
    lookupCurve(carry.allometry, fixedUnits(Number(mass.value))),
    fixedUnits(Number(mult.value)),
    lookupCurve(carry.attrCurve, fixedUnits(Number(attr.value))),
    fixedUnits(Number(cap.value)),
  ].reduce((acc, x) => fixedMultiply(acc, x), fixedScale());
  const f = modifiedWith(engine, state, kind, carrierId, PERSON_DIM.loadCapacityKg, fixedToNumber(base), []);
  return known(Number(f.value));
}

/** 曲线最重一端（最后一点）的 y（M-3：承载能力为 0 时不做除法）。 @param {unknown} curve */
const heaviestEnd = (curve) => {
  const pts = Array.isArray(curve) ? curve : [];
  return lookupCurve(curve, fixedUnits(Number(Object(pts[pts.length - 1])[0])));
};

/**
 * kernelApi loadOf（卷四 §4.6.2 :725、M-1～M-3）：{carriedKg, loadCapacityKg, ratio, speedFactor, staminaFactor}，各项 Fact。
 * ratio = carriedKg ÷ loadCapacityKg；speedFactor = lookup(carry.speedCurve, ratio)；staminaFactor = lookup(carry.staminaCurve, ratio)。
 * loadCapacityKg 为 0 时不做除法：ratio 未知（zero_capacity），两系数各取所在曲线最重一端（驮不动）。任一输入未知，依赖它的项同未知、缺口照传。
 * opts.extraKg（缺省 0）是额外负重：加进 carriedKg，系数与比值照常按加后的总重算（moveSpeedOf 的回程用它）；须是非负有限数，否则 E-EFF-PARAM。
 * @param {LoadEngine} engine @param {object} state @param {string} carrierId @param {{extraKg?: number}} [opts]
 */
export function loadOf(engine, state, carrierId, opts = {}) {
  const extraKg = opts.extraKg === undefined ? 0 : opts.extraKg;
  if (typeof extraKg !== 'number' || !Number.isFinite(extraKg) || extraKg < 0) throw new KernelError('E-EFF-PARAM', {}, 'loadOf: extraKg must be a non-negative finite number');
  const carry = carryRule(engine);
  const carriedKg = carriedKgOf(engine, state, carrierId, extraKg);
  const loadCapacityKg = loadCapacityOf(engine, state, carrierId, carry);
  const missing = gapsOf([carriedKg, loadCapacityKg]);
  /** @type {Fact<number>} */ let ratio;
  /** @type {Fact<number>} */ let speedFactor;
  /** @type {Fact<number>} */ let staminaFactor;
  if (missing.length > 0) {
    ratio = unknown(missing); speedFactor = unknown(missing); staminaFactor = unknown(missing);
  } else if (fixedUnits(Number(loadCapacityKg.value)) <= fixedZero()) {
    ratio = unknown([GAP.zeroCapacity]);
    speedFactor = known(fixedToNumber(heaviestEnd(carry.speedCurve)));
    staminaFactor = known(fixedToNumber(heaviestEnd(carry.staminaCurve)));
  } else {
    const r = fixedDivide(fixedUnits(Number(carriedKg.value)), fixedUnits(Number(loadCapacityKg.value)));
    ratio = known(fixedToNumber(r));
    speedFactor = known(fixedToNumber(lookupCurve(carry.speedCurve, r)));
    staminaFactor = known(fixedToNumber(lookupCurve(carry.staminaCurve, r)));
  }
  return Object.freeze({ carriedKg, loadCapacityKg, ratio, speedFactor, staminaFactor });
}

/**
 * kernelApi moveSpeedOf（卷四 §4.6.2、M-4）：个体 personId 以步态 gaitId 的当前速度（米/分钟），Fact<number>。
 * moveSpeed = species.speedBase × species.gaits[g] × body[gait g 的 drivenBy 能力的 dimKey] × speedFactor；speedFactor 取 loadOf 的同一项（opts.extraKg 额外负重一并算进去，回程用）。
 * species.gaits[g] 为 null 即不会这种步态：确知的 0（M-4）。任一读数未知即未知、缺口照传，不拿 1 或别的缺省值顶替。数不经修正管线（moveSpeed 派生维度未建，_unbuilt-derived 已登记）。
 * @param {LoadEngine} engine @param {object} state @param {string} personId @param {string} gaitId @param {{extraKg?: number}} [opts] @returns {Fact<number>}
 */
export function moveSpeedOf(engine, state, personId, gaitId, opts = {}) {
  const load = loadOf(engine, state, personId, opts);
  const body = bodyOf(engine, state, personId);
  const driver = vocabRow(engine, GAIT_FAMILY, gaitId)[DRIVEN_BY];
  const base = tryRead(() => dim(engine, state, SPECIES_KIND, body.speciesId, SPEED_BASE).value, GAP.speedBase);
  const gaits = tryRead(() => dim(engine, state, SPECIES_KIND, body.speciesId, GAITS_DIM).value, GAP.gaits);
  const mult = gaits.known && Object.hasOwn(Object(gaits.value), gaitId) ? known(Object(gaits.value)[gaitId]) : unknown([GAP.gaits]);
  if (mult.known && mult.value === null) return known(0);
  if (typeof driver !== 'string') return unknown([GAP.strideDriver]);
  const capFact = capabilityFact(engine, state, personId, dimKeyOf(engine, driver));
  const cap = capFact !== undefined && capFact.known ? known(Number(capFact.value)) : unknown([GAP.strideCapability]);
  const missing = gapsOf([base, mult, cap, load.speedFactor]);
  if (missing.length > 0) return unknown(missing);
  const product = [fixedUnits(Number(base.value)), fixedUnits(Number(mult.value)), fixedUnits(Number(cap.value)), fixedUnits(Number(load.speedFactor.value))].reduce((acc, x) => fixedMultiply(acc, x), fixedScale());
  return known(fixedToNumber(product));
}
