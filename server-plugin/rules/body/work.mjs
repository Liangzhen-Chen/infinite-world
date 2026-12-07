// 身体对制作与劳作的投入（卷四 §4.11 C-7 docs/统一底层设计/卷四-生物身体与人物.md:1026、:1036–:1041）：只读入口 workInputs，不是谓词。
// capabilityFactor = Σ capabilityWeights[c] × body.c 的当前值（读 bodyView 的最终值；能力代号 → bodyView 维度键经能力族条目的 dimKey），权重为空映射时恒为 1；
// attrTerm = Σ attrWeights[k] × attrMod[k]，权重为空时为 0。attrMod 的曲线 rules.attr.modCurve 未建（world/rules/tables/attr.json unbuilt），
// 故 attrWeights 非空时 attrTerm 读出未知（数据门，同 bodyView 对未建 limitedBy 的处置口径）。代码里不出现任何能力或属性代号。
import { presentEntries } from '../../kernel/dimensions.mjs';
import { KernelError } from '../../kernel/errors.mjs';
import { fixedUnits, fixedAdd, fixedMultiply, fixedScale, fixedToNumber } from '../../kernel/det-math.mjs';
import { capabilityFamilyOf, fixedZero } from './body-plan.mjs';
import { bodyView, capabilityFact } from './body.mjs';
import { UNKNOWN } from './species.mjs';

/** @typedef {import('./body-plan.mjs').BodyEngine} BodyEngine */
/** @typedef {Readonly<{known: boolean, applicable: boolean, current: boolean, value: unknown}>} Fact */

// 能力族条目指向 bodyView 维度键的字段（卷四 §2.4 capability 族 dimKey）。
const DIM_KEY = 'dimKey';

const known = (/** @type {number} */ value) => Object.freeze({ known: true, applicable: true, current: true, value });

/**
 * kernelApi workInputs(engine, state, subjectId, {capabilityWeights, attrWeights}) → {capabilityFactor: Fact fraction, attrTerm: Fact number}（卷四 :1026）。
 * 权重的形状（各值 > 0、和为 1）由声明它的数据行所属卷在加载期核（卷十四 E-SKILL-WEIGHTS 等）；本入口只按权重求和。
 * 能力代号不在能力族里即 E-DIM-REF-MISSING。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId
 * @param {{capabilityWeights: unknown, attrWeights: unknown}} weights
 * @returns {Readonly<{capabilityFactor: Fact, attrTerm: Fact}>}
 */
export function workInputs(engine, state, subjectId, weights) {
  const caps = presentEntries(weights.capabilityWeights);
  const attrs = presentEntries(weights.attrWeights);
  return Object.freeze({
    capabilityFactor: caps.length === 0 ? known(fixedToNumber(fixedScale())) : capabilityFactorOf(engine, state, subjectId, caps),
    attrTerm: attrs.length === 0 ? known(fixedToNumber(fixedZero())) : UNKNOWN,
  });
}

/**
 * Σ 权重 × bodyView 能力当前值（定点乘加，最后转数）。
 * @param {BodyEngine} engine @param {unknown} state @param {string} subjectId @param {ReadonlyArray<readonly [string, unknown]>} caps
 * @returns {Fact}
 */
function capabilityFactorOf(engine, state, subjectId, caps) {
  const entries = Object(Object(Object(Object(engine.vocab).families)[capabilityFamilyOf(engine)]).entries);
  // 单项能力读 capabilityFact（与 bodyView.dims[键] 同一取法，不建整份部位视图）；部位完整度那一项不是能力，仍走整份视图。
  /** @type {Record<string, unknown> | undefined} */
  let dims;
  let sum = fixedZero();
  for (const [cap, w] of caps) {
    const key = Object.hasOwn(entries, cap) ? Object(entries[cap])[DIM_KEY] : undefined;
    const direct = typeof key === 'string' ? capabilityFact(engine, state, subjectId, key) : undefined;
    if (direct === undefined) dims ??= Object(bodyView(engine, state, subjectId).dims);
    if (typeof key !== 'string' || (direct === undefined && !Object.hasOwn(Object(dims), key))) throw new KernelError('E-DIM-REF-MISSING', {}, `workInputs: capability ${JSON.stringify(cap)} is not a capability entry with a body dimension`);
    const fact = Object(direct ?? Object(dims)[key]);
    if (fact.known !== true) return UNKNOWN;
    sum = fixedAdd(sum, fixedMultiply(fixedUnits(Number(w)), fixedUnits(Number(fact.value))));
  }
  return known(fixedToNumber(sum));
}
