// 练习律与 learn 原语写者（做工练艺 v1，李白 12-02 拍板甲：全书唯一一份练习成长律 practice，learn 原语写者与 craft 写者都只调它，玩家与居民同一路）。
// 练习律：技能存储值与「累计有效练习小时」经 rules.skill.practiceCurve（小时 → 存储值，严格递增）双向换算——
//   起点 = 生锈后的存储值（skill.mjs#rustedStored）；已练小时 H0 = practiceCurve⁻¹(起点)；
//   本次有效小时 = 分钟 ÷ 60 × 来源条目 rate × 难度项；新存储值 = practiceCurve(H0 + 本次有效小时)，经 skill.mjs#recordPractice 落记录。
//   难度项：来源条目 challenge 为真且给了难度时取 lookup(来源条目 gapCurve, 起点 − 难度)（做的事比自己水平越容易，长进越少）；不要求挑战或没给难度取 1。
// 不设每日上限（李白 12-02 Q5）；不读属性、职业、来历，不认任何技能或来源代号。v1 只做不要师父、不要载体、不要示范的自行练习：
// 来源条目要这些（needsTeacher、needsCarrier、needsDemonstrator 为真）或带来源上限（ceilingFraction）、语言权重时，没有对应的读法，按 E-ACT-WRITER-NOT-READY 拒，不静默忽略。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, lookupCurve } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { fixedUnits, fixedAdd, fixedSub, fixedMultiply, fixedDivide, fixedToNumber } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { isSkill, SKILL_KIND } from './table.mjs';
import { rustedStored, recordPractice } from './skill.mjs';

/** @typedef {import('./skill.mjs').SkillEngine} SkillEngine */

const RULES = 'skill';
const PRACTICE_CURVE = 'practiceCurve';
const LEARN_SOURCE_FAMILY = 'learn_source';
const SOURCES_COL = 'sources';
// 来源条目字段（world/ontology/dimensions/_vocab.json learn_source 族）。
const SRC = Object.freeze({
  rate: 'rate', challenge: 'challenge', gapCurve: 'gapCurve',
  needsTeacher: 'needsTeacher', needsCarrier: 'needsCarrier', needsDemonstrator: 'needsDemonstrator', ceilingFraction: 'ceilingFraction', languageWeight: 'languageWeight',
});
const NEEDS = Object.freeze([SRC.needsTeacher, SRC.needsCarrier, SRC.needsDemonstrator]);
const MINUTES_PER_HOUR = 60;

/** 一次练习：谁、哪项技能、什么来源、练了几分钟、事情的难度（技能分，可空）。 @typedef {{subject: string, skill: string, source: string, minutes: number, difficulty: number | null}} Practice */

/** 来源条目；不是 learn_source 族条目即 E-DIM-REF-MISSING。 @param {SkillEngine} engine @param {string} source @returns {Record<string, unknown>} */
function sourceEntry(engine, source) {
  const entries = Object(Object(Object(Object(engine.vocab).families)[LEARN_SOURCE_FAMILY]).entries);
  if (!Object.hasOwn(entries, source)) throw new KernelError('E-DIM-REF-MISSING', {}, `learn: ${JSON.stringify(source)} is not a ${LEARN_SOURCE_FAMILY} entry`);
  return Object(entries[source]);
}

/**
 * 核对一次练习能不能按 v1 的练习律算（参数形状、技能行、来源条目、技能行允许这个来源）。不合的拒：参数 E-EFF-PARAM，引用 E-DIM-REF-MISSING，
 * 技能行不收这个来源 E-ACT-PRECONDITION，v1 没有读法的来源字段 E-ACT-WRITER-NOT-READY。
 * @param {SkillEngine} engine @param {Practice} p @returns {Record<string, unknown>} 来源条目
 */
function checkPractice(engine, p) {
  if (typeof p.subject !== 'string' || p.subject.length === 0) throw new KernelError('E-EFF-PARAM', {}, 'learn.subject must be an id');
  if (!Number.isSafeInteger(p.minutes) || p.minutes < 1) throw new KernelError('E-EFF-PARAM', {}, 'learn.minutes must be a positive safe integer');
  if (p.difficulty !== null && !(typeof p.difficulty === 'number' && Number.isFinite(p.difficulty))) throw new KernelError('E-EFF-PARAM', {}, 'learn.difficulty must be a number or null');
  if (!isSkill(engine, p.skill)) throw new KernelError('E-DIM-REF-MISSING', {}, `learn: ${JSON.stringify(p.skill)} is not a skill row`);
  const entry = sourceEntry(engine, p.source);
  const allowed = dim(engine, null, SKILL_KIND, p.skill, SOURCES_COL).value;
  if (!Array.isArray(allowed) || !allowed.includes(p.source)) throw new KernelError('E-ACT-PRECONDITION', { reason: 'why_source_not_for_skill' }, `${p.skill} cannot be learned by ${p.source}`);
  const unread = [...NEEDS.filter((k) => entry[k] === true), ...(entry[SRC.ceilingFraction] !== null ? [SRC.ceilingFraction] : []), ...(Number(entry[SRC.languageWeight]) !== 0 ? [SRC.languageWeight] : [])];
  if (unread.length > 0) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `learn source ${p.source}: ${unread.join(', ')} not built yet (v1 only self-practice)`);
  return entry;
}

/**
 * 练习律（见文件头）：这次练习之后的新存储值（数，按定点算）。只读，不写状态。
 * @param {SkillEngine} engine @param {unknown} state @param {Practice} p @returns {{from: number, to: number}}
 */
export function practiceOutcome(engine, state, p) {
  const entry = checkPractice(engine, p);
  const from = rustedStored(engine, state, p.subject, p.skill);
  const curve = ruleValue(engine.docData, RULES, PRACTICE_CURVE);
  if (!Array.isArray(curve)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `rules.${RULES}.${PRACTICE_CURVE} must be a curve`);
  const inverse = curve.map((pt) => [Object(pt)[1], Object(pt)[0]]);
  const challenged = entry[SRC.challenge] === true && p.difficulty !== null;
  if (challenged && entry[SRC.gapCurve] === null) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `learn source ${p.source}: challenge needs a ${SRC.gapCurve}`);
  const gapFactor = challenged ? lookupCurve(entry[SRC.gapCurve], fixedSub(fixedUnits(from), fixedUnits(Number(p.difficulty)))) : fixedUnits(1);
  const hours = fixedMultiply(fixedMultiply(fixedDivide(fixedUnits(p.minutes), fixedUnits(MINUTES_PER_HOUR)), fixedUnits(Number(entry[SRC.rate]))), gapFactor);
  const h0 = lookupCurve(inverse, fixedUnits(from));
  const to = lookupCurve(curve, fixedAdd(h0, hours));
  return { from, to: Math.max(from, fixedToNumber(to)) };
}

/**
 * 练一次（见文件头）：按练习律算出新存储值并落记录（skill.mjs#recordPractice）。learn 原语写者与 craft 写者在写入阶段调，同一事务。
 * 主体须是有技能维度的个体（kindOfEntity 认得）。返回 {from, to}。
 * @param {SkillEngine} engine @param {unknown} state @param {Practice} p @param {unknown} tx @returns {{from: number, to: number}}
 */
export function practice(engine, state, p, tx) {
  kindOfEntity(engine, state, p.subject);
  const out = practiceOutcome(engine, state, p);
  recordPractice(engine, state, p.subject, p.skill, out.to, tx);
  return out;
}

/** learn 原语效果 → 一次练习（难度缺省为 null）。 @param {Record<string, unknown>} effect @returns {Practice} */
const practiceOf = (effect) => ({
  subject: String(effect.subject), skill: String(effect.skill), source: String(effect.source),
  minutes: Number(effect.minutes), difficulty: effect.difficulty === undefined || effect.difficulty === null ? null : Number(effect.difficulty),
});

/**
 * learn 原语写者：解析阶段按练习律核一遍（不合即拒），不推进时间（练习的时长由同一提案里做事的效果给）；写入阶段按当时的状态再算一遍并落记录。
 * @param {SkillEngine} engine @param {object} state @param {Record<string, unknown>} effect
 */
export function learnWriter(engine, state, effect) {
  practiceOutcome(engine, state, practiceOf(effect));
  return { advanceMinutes: 0, write: (/** @type {unknown} */ tx) => { practice(engine, state, practiceOf(effect), tx); } };
}

/** learn 原语写者的登记项（systems.learn.primitiveWriter；skill 域 manifest 收齐）。 */
export const LEARN_WRITER = registerPrimitiveWriter('rules/skill/learn.mjs#learnWriter', learnWriter);
