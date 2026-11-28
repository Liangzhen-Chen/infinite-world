// 技能表的结构读口（卷十四 §2.2 :140、:170）：技能行、技能类（本表 classes 节的类别行）、所属技能类（含 broader 上位链）与类的成员。
// 只读加载数据，不读运行态；skill.mjs（读数链）与 prereq.mjs（依赖图）共用这一份，不认任何技能或技能类代号。
import { KernelError } from '../../kernel/errors.mjs';
import { tableOf } from '../body/body-plan.mjs';

/** @typedef {import('../body/body-plan.mjs').BodyEngine} TableEngine */

// 技能表的 kind（卷十四 §2.2，实体前缀 skill_）、行的类别字段（卷二 §1.3 行字段 classes）与类别行的上位字段（卷十四:170）。
export const SKILL_KIND = 'skill';
const ROW_CLASSES = 'classes';
const BROADER = 'broader';

/** 技能表文档（卷十四 §2.2）。 @param {TableEngine} engine @returns {Record<string, unknown>} */
export function skillTable(engine) {
  return tableOf(engine, SKILL_KIND);
}

/** 是否技能类（本表 classes 节的类别行，卷十四:170）。 @param {TableEngine} engine @param {unknown} ref @returns {boolean} */
export function isClass(engine, ref) {
  return typeof ref === 'string' && Object.hasOwn(Object(skillTable(engine).classes), ref);
}

/** 是否技能行。 @param {TableEngine} engine @param {unknown} ref @returns {boolean} */
export function isSkill(engine, ref) {
  return typeof ref === 'string' && Object.hasOwn(Object(skillTable(engine).rows), ref);
}

/**
 * 一项技能行所属的全部技能类：行 classes 里的类别行及其 broader 上位链（卷十四:170），去重、代号升序。broader 成环即 E-DIM-CYCLE。
 * @param {TableEngine} engine @param {string} skillId @returns {readonly string[]}
 */
export function skillClassesOf(engine, skillId) {
  const classes = Object(skillTable(engine).classes);
  const row = Object(Object(skillTable(engine).rows)[skillId]);
  /** @type {Set<string>} */
  const out = new Set();
  for (const first of Array.isArray(row[ROW_CLASSES]) ? row[ROW_CLASSES] : []) {
    /** @type {string[]} */
    const seen = [];
    for (let c = first; isClass(engine, c); c = Object(classes[c])[BROADER]) {
      if (seen.includes(c)) throw new KernelError('E-DIM-CYCLE', {}, `skill class ${JSON.stringify(c)}: ${BROADER} chain loops`);
      seen.push(c);
      out.add(c);
    }
  }
  return Object.freeze([...out].sort());
}

/**
 * 技能类的全部成员（含下位类成员，卷十四 SK-5 末段、DG-1），代号升序。不是技能类即空。
 * @param {TableEngine} engine @param {string} classId @returns {readonly string[]}
 */
export function membersOf(engine, classId) {
  if (!isClass(engine, classId)) return Object.freeze([]);
  return Object.freeze(Object.keys(Object(skillTable(engine).rows)).sort().filter((id) => skillClassesOf(engine, id).includes(classId)));
}
