// 技能读数与初值（卷十四 docs/统一底层设计/卷十四-职业技能与学艺.md §3.1 :478–:481、§3.3 :502、§4.3 SK-4/SK-5/SK-7 :739–:750）。
// 技能值只有一个读法 skillValue（卷十四:70）：从存储值出发依次施加 ② 生锈（SK-4）③ 同类折算（取大）④ 前置封顶（取小）⑤ 身体折算（乘）⑥ 别卷修正项（卷二管线），
// chain 逐条列出施加后的值，第一项恒为存储值。①②③ 的结果是基值（skillsOf {base: true}）。生锈即时读出，存储值只在练习时改写（写入口 recordPractice，练习律在 learn.mjs）。
// skills.<person>.<skill>（struct:skillRecord）只有本文件读写（卷十四:520 B-4）：写入口 seedSkills 只在卷四 instantiatePerson 的同一事务内调（卷十四:502）；
// 练习后的新存储值经 recordPractice 写（做工练艺 v1），算新值的练习律在 learn.mjs，本文件只给它生锈后的值并落记录。
// 不认任何技能、技能类、能力、阶或来源代号（B-1、B-2）；参数全在技能行（world/ontology/dimensions/skill.json）与 rules.skill（world/rules/tables/skill.json）。
// 规则路径数值字面量只有 0、1（B-9）。属性不进读数；身体能力只经卷四 workInputs 进入（卷十四:745），本文件不读 body.*、bodyView、属性。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, modifiedWith, presentEntries, lookupCurve } from '../../kernel/dimensions.mjs';
import { kindOfEntity, readPath, writePath, matchPaths } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { stateMemo, TRACKED_READS } from '../../kernel/memo.mjs';
import { fixedUnits, fixedAdd, fixedSub, fixedMultiply, fixedToNumber, truncateTo } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { minutesPerDay } from '../time_env/calendar.mjs';
import { headerOf, fixedZero } from '../body/body-plan.mjs';
import { workInputs } from '../body/work.mjs';
import { UNKNOWN } from '../body/species.mjs';
import { shortfallOf, checkRequirement, prereqGraph } from './prereq.mjs';
import { SKILL_KIND, skillTable, isClass, isSkill, skillClassesOf, membersOf } from './table.mjs';

/**
 * 本模块读的 engine 字段（装配层 mountKernel 建的冻结 engine 的子集）。
 * @typedef {import('../body/body-plan.mjs').BodyEngine & import('../social/holdings.mjs').SocialEngine} SkillEngine
 */
/** @typedef {Readonly<{step: string, value: number}>} ChainStep */

/** 前置里 skills 选择器的读法（DG-6：读完整读数；未知即 null）。 @type {import('./prereq.mjs').ReadSkill} */
const readSkill = (engine, state, personId, ref) => {
  const f = skillValue(engine, state, personId, ref);
  return f.known ? Number(f.value) : null;
};

// 个体上的技能维度（卷十四 §2.3 :176 person.skills）。
const SKILLS_DIM = 'skills';
// 技能行维度名（卷十四 §2.2 :144–:156）与类别行的三个字段（:170）。
const COL = Object.freeze({
  prereqs: 'prereqs', capWithoutPrereq: 'capWithoutPrereq', rustPerDay: 'rustPerDay', rustGraceDays: 'rustGraceDays', rustFloor: 'rustFloor',
  sources: 'sources', transfer: 'transfer', capabilityWeights: 'capabilityWeights',
});
// 类别行的成员字段（卷十四:170）。
const CLASS_FIELD = Object.freeze({ defaultMember: 'defaultMember', cultureMembers: 'cultureMembers' });
// struct:skillRecord 的字段（world/ontology/named-structs.json；卷十四 :176–:177）。
const REC = Object.freeze({ stored: 'stored', peak: 'peak', lastDay: 'lastDay', markDay: 'markDay', dayGain: 'dayGain' });
// 规则表 rules.skill 的键（卷十四 §2.5 :221–:223）。
const RULES = 'skill';
const RULE = Object.freeze({ rustCurve: 'rustCurve', bodyFloor: 'bodyFloor' });
// 词表族：学习来源（卷十四 :199）、技能阶（:198，字段 minScore）。
const LEARN_SOURCE_FAMILY = 'learn_source';
const SBAND_FAMILY = 'sband';
const MIN_SCORE = 'minScore';
// 读数链各步的名字（卷十四 SK-5 ①–⑥；chain 的 step 字段）。
const STEP = Object.freeze({ stored: 'stored', rust: 'rust', transfer: 'transfer', prereq: 'prereq', body: 'body', modifiers: 'modifiers' });
// 表头 bounds 与 precision 字段（卷二 §1.6）。
const BOUNDS = 'bounds';
const PRECISION = 'precision';

/** @param {unknown} v @returns {boolean} */
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** @param {bigint} a @param {bigint} b */
const maxF = (a, b) => (a > b ? a : b);
/** @param {bigint} a @param {bigint} b */
const minF = (a, b) => (a < b ? a : b);

/** 技能行的一列（行 → 类别行 → 表默认值，卷二 §1.3；经 kernel dim，技能行是加载数据，不读运行态）。 @param {SkillEngine} engine @param {string} skillId @param {string} col @returns {unknown} */
function colOf(engine, skillId, col) {
  return dim(engine, null, SKILL_KIND, skillId, col).value;
}

/** 当日（日序：时钟分钟 ÷ 一日分钟数，向下取整）。 @param {SkillEngine} engine @param {unknown} state @returns {number} */
function todayOf(engine, state) {
  return Math.floor(clockMinute(engine, state) / minutesPerDay(engine));
}

/** 个体一项技能的记录；没有即 undefined（没学过，存储值按 0）。只本文件读。 @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {string} skillId */
function recordOf(engine, state, personId, skillId) {
  const { P } = engine;
  const v = readPath(state, P.skills(personId, skillId));
  return isObj(v) ? Object(v) : undefined;
}

/** 个体名下有记录的技能代号（升序）。 @param {SkillEngine} engine @param {unknown} state @param {string} personId @returns {readonly string[]} */
function recordedSkills(engine, state, personId) {
  const { P } = engine;
  return Object.freeze(matchPaths(engine, state, P.skills(GRAMMAR_TOKENS.wildcard, GRAMMAR_TOKENS.wildcard).pattern, { 0: personId }).map((m) => m.keys[1]));
}

/**
 * ①② 存储值与生锈后的值（SK-4，卷十四:739）：保留比例 = lookup(rustCurve, max(0, 当日 − lastDay − rustGraceDays) × rustPerDay)；
 * 衰退后 = peak × rustFloor + (stored − peak × rustFloor) × 保留比例，stored 已不高于下限取 stored。rustPerDay 为 null 不衰退；没有记录两者皆 0。
 * @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {string} skillId @returns {{stored: bigint, rusted: bigint}}
 */
function rustOf(engine, state, personId, skillId) {
  const rec = recordOf(engine, state, personId, skillId);
  if (rec === undefined) return { stored: fixedZero(), rusted: fixedZero() };
  const stored = fixedUnits(Number(rec.stored));
  const perDay = colOf(engine, skillId, COL.rustPerDay);
  if (perDay === null) return { stored, rusted: stored };
  const idleDays = Math.max(0, todayOf(engine, state) - Number(rec.lastDay) - Number(colOf(engine, skillId, COL.rustGraceDays)));
  const keep = lookupCurve(ruleValue(engine.docData, RULES, RULE.rustCurve), fixedMultiply(fixedUnits(idleDays), fixedUnits(Number(perDay))));
  const floor = fixedMultiply(fixedUnits(Number(rec.peak)), fixedUnits(Number(colOf(engine, skillId, COL.rustFloor))));
  return { stored, rusted: stored <= floor ? stored : fixedAdd(floor, fixedMultiply(fixedSub(stored, floor), keep)) };
}

/**
 * ①②③ 基值（SK-5）：生锈后的值与各 transfer 类别里其他成员"经 ② 之后的值"最大者 × 折算比例取大（卷十四:743、XC-3）。
 * @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {string} skillId @returns {{stored: bigint, rusted: bigint, base: bigint}}
 */
function baseOf(engine, state, personId, skillId) {
  const { stored, rusted } = rustOf(engine, state, personId, skillId);
  let base = rusted;
  for (const [cls, frac] of presentEntries(colOf(engine, skillId, COL.transfer))) {
    for (const other of membersOf(engine, cls)) {
      if (other !== skillId) base = maxF(base, fixedMultiply(rustOf(engine, state, personId, other).rusted, fixedUnits(Number(frac))));
    }
  }
  return { stored, rusted, base };
}

/** 读数按 person.skills 表头的 bounds 钳位、precision 向零截断（卷十四:176）。 @param {SkillEngine} engine @param {string} kind @param {bigint} v @returns {number} */
function readout(engine, kind, v) {
  const h = headerOf(engine, kind, SKILLS_DIM);
  const [lo, hi] = Array.isArray(h[BOUNDS]) ? h[BOUNDS] : [];
  if (typeof lo !== 'number' || typeof hi !== 'number' || !Number.isInteger(h[PRECISION])) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${kind}.${SKILLS_DIM}: header must declare bounds and precision`);
  return fixedToNumber(truncateTo(minF(maxF(v, fixedUnits(lo)), fixedUnits(hi)), Number(h[PRECISION])));
}

/**
 * kernelApi skillValue(engine, state, personId, skillRef, ctx?)（卷十四 :480、SK-5 :740–:748）→ Fact（score），另带 skill 与 chain。
 * skillRef 是技能类时取该类全部成员（含下位类）读数的最大值（同值取代号升序在前者），返回那一项的 Fact。既非技能行也非技能类即 E-DIM-REF-MISSING。
 * ⑤ 的 capabilityFactor 读出未知时整个读数未知。ctx 本卡未用（检定上下文归卷九）。
 * @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {string} skillRef @param {unknown} [ctx]
 * @returns {Readonly<{known: boolean, applicable: boolean, current: boolean, value: unknown, skill?: string, chain?: ReadonlyArray<ChainStep>}>}
 */
export function skillValue(engine, state, personId, skillRef, ctx) {
  void ctx;
  if (isClass(engine, skillRef)) {
    const members = membersOf(engine, skillRef);
    if (members.length === 0) throw new KernelError('E-DIM-REF-MISSING', {}, `skill class ${JSON.stringify(skillRef)}: no member`);
    return members.map((m) => skillValue(engine, state, personId, m)).reduce((best, f) => (f.known && (!best.known || Number(f.value) > Number(best.value)) ? f : best));
  }
  if (!isSkill(engine, skillRef)) throw new KernelError('E-DIM-REF-MISSING', {}, `${JSON.stringify(skillRef)}: not a skill row or skill class`);
  return stateMemo(state, engine, [SKILL_MEMO, personId, skillRef], () => skillFactOf(engine, state, personId, skillRef), TRACKED_READS);
}
const SKILL_MEMO = 'rules/skill/skill.mjs#skillValue';

/** skillValue 对单个技能行的取值（不缓存；按实际读到的位置记依赖，同一刻对同一人同一技能反复问共用一次）。 @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {string} skillRef */
function skillFactOf(engine, state, personId, skillRef) {
  const kind = kindOfEntity(engine, state, personId);
  const { stored, rusted, base } = baseOf(engine, state, personId, skillRef);
  const prereqs = colOf(engine, skillRef, COL.prereqs);
  const capped = prereqs === null || shortfallOf(engine, state, personId, prereqs, readSkill).ok ? base : minF(base, fixedUnits(Number(colOf(engine, skillRef, COL.capWithoutPrereq))));
  const factor = workInputs(engine, state, personId, { capabilityWeights: colOf(engine, skillRef, COL.capabilityWeights), attrWeights: {} }).capabilityFactor;
  if (!factor.known) return UNKNOWN;
  const body = fixedMultiply(capped, maxF(fixedUnits(Number(ruleValue(engine.docData, RULES, RULE.bodyFloor))), fixedUnits(Number(factor.value))));
  // ⑥ 以 person.skills[k] 为修正键过卷二 §3.3 管线（修正目标 = 技能维度.技能代号）。
  const fact = modifiedWith(engine, state, kind, personId, `${SKILLS_DIM}${GRAMMAR_TOKENS.pathSep}${skillRef}`, fixedToNumber(body), []);
  const chain = Object.freeze([
    [STEP.stored, stored], [STEP.rust, rusted], [STEP.transfer, base], [STEP.prereq, capped], [STEP.body, body], [STEP.modifiers, fixedUnits(Number(fact.value))],
  ].map(([step, v]) => Object.freeze({ step: String(step), value: fixedToNumber(BigInt(v)) })));
  return Object.freeze({ known: true, applicable: true, current: true, value: readout(engine, kind, fixedUnits(Number(fact.value))), skill: skillRef, chain });
}

/**
 * kernelApi skillsOf(engine, state, personId, {base?})（卷十四 :480）→ [{skill, base, value}]：此人有记录的全部技能，按代号升序。
 * base = ①②③ 基值（按读数精度截断），value = skillValue 的读数；{base: true} 时只给 skill 与 base。别的模块枚举一个人的技能只能调它（B-4）。
 * @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {{base?: boolean}} [opts]
 * @returns {ReadonlyArray<Readonly<{skill: string, base: number, value?: unknown}>>}
 */
export function skillsOf(engine, state, personId, opts) {
  const kind = kindOfEntity(engine, state, personId);
  return Object.freeze(recordedSkills(engine, state, personId).map((skill) => {
    const base = readout(engine, kind, baseOf(engine, state, personId, skill).base);
    return Object.freeze(opts && opts.base === true ? { skill, base } : { skill, base, value: skillValue(engine, state, personId, skill).value });
  }));
}

/**
 * kernelApi skillBand(engine, state, personId, skillRef)（卷十四 :481、SK-7 :750）：sband 族中 minScore ≤ 读数的最高一档；只供显示与叙述，不是任何规则的输入。
 * 读数未知或没有一档够得上即 null。
 * @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {string} skillRef @returns {string | null}
 */
export function skillBand(engine, state, personId, skillRef) {
  const fact = skillValue(engine, state, personId, skillRef);
  if (!fact.known) return null;
  const entries = Object(Object(Object(Object(engine.vocab).families)[SBAND_FAMILY]).entries);
  const hit = Object.keys(entries).filter((b) => Number(Object(entries[b])[MIN_SCORE]) <= Number(fact.value))
    .sort((a, b) => Number(Object(entries[a])[MIN_SCORE]) - Number(Object(entries[b])[MIN_SCORE]));
  return hit.length === 0 ? null : hit[hit.length - 1];
}

/**
 * 写入口 seedSkills(engine, state, personId, lifeSeed, tx)（卷十四 :502）：新个体的技能初值。lifeSeed.skills = map<技能行代号, score>，
 * 每项建一条记录 {stored = peak = 初值, lastDay = markDay = 当日, dayGain = 0}（建立记录写的是初值，不计作 lastDay 的变化，卷十四 :775）。不发技能增长事件。
 * 只允许在卷四 instantiatePerson 的同一事务内调用：个体已有任何技能记录即 E-DIM-ID-DUPLICATE（此后再调即报错）。
 * 键不是技能行（技能类的落点 SK-10 本卡未建）即 E-DIM-REF-MISSING；初值不在 person.skills 表头 bounds 内即 E-DIM-DOMAIN-RANGE。
 * native（卷四 G-4 母语）随 G-4 卡加，本卡不收。
 * @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {{skills: unknown}} lifeSeed @param {unknown} tx
 */
export function seedSkills(engine, state, personId, lifeSeed, tx) {
  if (recordedSkills(engine, state, personId).length > 0) throw new KernelError('E-DIM-ID-DUPLICATE', {}, `${personId}: skills already seeded`);
  const kind = kindOfEntity(engine, state, personId);
  const [lo, hi] = Object(headerOf(engine, kind, SKILLS_DIM)[BOUNDS]);
  const today = todayOf(engine, state);
  const { P } = engine;
  for (const [skill, score] of presentEntries(lifeSeed.skills)) {
    if (!isSkill(engine, skill)) throw new KernelError('E-DIM-REF-MISSING', {}, `seedSkills ${personId}: ${JSON.stringify(skill)} is not a skill row`);
    if (typeof score !== 'number' || !(score >= lo && score <= hi)) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `seedSkills ${personId}.${skill}: ${JSON.stringify(score)} outside [${lo},${hi}]`);
    writePath(state, P.skills(personId, skill), Object.freeze({
      [REC.stored]: score, [REC.peak]: score, [REC.lastDay]: today, [REC.markDay]: today, [REC.dayGain]: fixedToNumber(fixedZero()),
    }), tx);
  }
}

/**
 * 一项技能练习前的起点：生锈后的存储值（定点转数）。没有记录为 0。learn.mjs 的练习律从这里接着练（生锈在练习那一刻落实，不因改写 lastDay 被抹掉）。
 * @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {string} skillId @returns {number}
 */
export function rustedStored(engine, state, personId, skillId) {
  if (!isSkill(engine, skillId)) throw new KernelError('E-DIM-REF-MISSING', {}, `${JSON.stringify(skillId)}: not a skill row`);
  return fixedToNumber(rustOf(engine, state, personId, skillId).rusted);
}

/**
 * 写入口 recordPractice（做工练艺 v1）：练习后的新存储值 next 落进记录。stored = next，peak 取大，lastDay = 当日；
 * markDay 是当日即 dayGain 累加本次增量（next − 练前生锈后的值），否则 markDay 换成当日、dayGain 从本次增量起算。没有记录即新建（peak = next）。
 * 增量只记不限（不设每日上限，李白 12-02 Q5）。next 低于练前的值或超出 person.skills 表头 bounds 即 E-DIM-DOMAIN-RANGE。
 * @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {string} skillId @param {number} next @param {unknown} tx
 */
export function recordPractice(engine, state, personId, skillId, next, tx) {
  const before = rustedStored(engine, state, personId, skillId);
  const kind = kindOfEntity(engine, state, personId);
  const [lo, hi] = Object(headerOf(engine, kind, SKILLS_DIM)[BOUNDS]);
  if (typeof next !== 'number' || !(next >= before && next >= lo && next <= hi)) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `recordPractice ${personId}.${skillId}: ${JSON.stringify(next)} not in [${before},${hi}]`);
  const rec = recordOf(engine, state, personId, skillId);
  const today = todayOf(engine, state);
  const gain = fixedSub(fixedUnits(next), fixedUnits(before));
  const sameDay = rec !== undefined && Number(rec.markDay) === today;
  const { P } = engine;
  writePath(state, P.skills(personId, skillId), Object.freeze({
    [REC.stored]: next,
    [REC.peak]: rec === undefined ? next : fixedToNumber(maxF(fixedUnits(Number(rec.peak)), fixedUnits(next))),
    [REC.lastDay]: today,
    [REC.markDay]: today,
    [REC.dayGain]: fixedToNumber(sameDay ? fixedAdd(fixedUnits(Number(rec.dayGain)), gain) : gain),
  }), tx);
}

/**
 * 权重映射（卷四 C-7 形状；卷十四 :156；attrWeights 列只有 K1b 的 F_attr 读，随 K1b 建列与本核对同用）：各值 > 0，非空时和为 1（定点精确比较），否则 E-SKILL-WEIGHTS。
 * @param {unknown} map @param {string} where
 */
function checkWeights(map, where) {
  const entries = presentEntries(map);
  const one = fixedUnits(1);
  if (entries.some(([, w]) => !(fixedUnits(Number(w)) > fixedZero()))) throw new KernelError('E-SKILL-WEIGHTS', {}, `${where}: weights must be > 0`);
  if (entries.length > 0 && entries.reduce((s, [, w]) => fixedAdd(s, fixedUnits(Number(w))), fixedZero()) !== one) throw new KernelError('E-SKILL-WEIGHTS', {}, `${where}: weights must sum to 1`);
}

/**
 * 装配期核技能表（卷十四 §2.7 :313–:324；mount.mjs 按名直调，坏数据开局即拒）：
 * 权重（E-SKILL-WEIGHTS）、sources 非空且都是 learn_source 条目（E-SKILL-SOURCE-NONE / E-DIM-REF-MISSING）、transfer 的键是本行所属技能类（E-SKILL-TRANSFER-CLASS）、
 * prereqs 只用已实现的选择器（E-PREQ-SELECTOR）且非 null 时 capWithoutPrereq 非 null（E-DIM-REQUIRED-MISSING）、
 * 类别行 defaultMember 与 cultureMembers 的值是本类成员（E-SKILL-CLASS-MEMBER）、依赖图无环（E-SKILL-PREREQ-CYCLE）。
 * @param {SkillEngine} engine
 */
export function checkSkillTable(engine) {
  const doc = skillTable(engine);
  const sources = Object(Object(Object(Object(engine.vocab).families)[LEARN_SOURCE_FAMILY]).entries);
  for (const id of Object.keys(Object(doc.rows)).sort()) {
    checkWeights(colOf(engine, id, COL.capabilityWeights), `${id}.${COL.capabilityWeights}`);
    const src = colOf(engine, id, COL.sources);
    if (!Array.isArray(src) || src.length === 0) throw new KernelError('E-SKILL-SOURCE-NONE', {}, `${id}.${COL.sources}: must be non-empty`);
    const stray = src.find((s) => !Object.hasOwn(sources, s));
    if (stray !== undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `${id}.${COL.sources}: ${JSON.stringify(stray)} is not a ${LEARN_SOURCE_FAMILY} entry`);
    const own = skillClassesOf(engine, id);
    const badKey = presentEntries(colOf(engine, id, COL.transfer)).find(([c]) => !own.includes(c));
    if (badKey !== undefined) throw new KernelError('E-SKILL-TRANSFER-CLASS', {}, `${id}.${COL.transfer}: ${JSON.stringify(badKey[0])} is not a class of this row`);
    const prereqs = colOf(engine, id, COL.prereqs);
    if (prereqs !== null) {
      checkRequirement(engine, prereqs, `${id}.${COL.prereqs}`);
      if (colOf(engine, id, COL.capWithoutPrereq) === null) throw new KernelError('E-DIM-REQUIRED-MISSING', {}, `${id}.${COL.capWithoutPrereq}: required when ${COL.prereqs} is not null`);
    }
  }
  for (const [cls, row] of Object.entries(Object(doc.classes)).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const members = membersOf(engine, cls);
    const picks = [Object(row)[CLASS_FIELD.defaultMember], ...(Object.hasOwn(Object(row), CLASS_FIELD.cultureMembers) ? presentEntries(Object(row)[CLASS_FIELD.cultureMembers]) : []).map(([, m]) => m)];
    if (picks.some((m) => !members.includes(String(m)))) throw new KernelError('E-SKILL-CLASS-MEMBER', {}, `skill class ${cls}: ${CLASS_FIELD.defaultMember} and ${CLASS_FIELD.cultureMembers} must name members`);
  }
  prereqGraph(engine);
}
