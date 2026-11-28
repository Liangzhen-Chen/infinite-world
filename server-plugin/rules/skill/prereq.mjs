// 人需求块求值与熟练度依赖图（卷十四 §2.6 :289–:302 对人选择器、§3.1 :482 qualifies 的求值核、§4.4 DG-1/DG-2/DG-5/DG-6 :799–:804）。
// 人需求块沿用卷二 §1.13 的组结构：组间全满足、组内任选其一；候选项上的每个选择器都成立该候选才成立。块写成 requirement 族条目代号时取该条目（同形）。
// 选择器只实现 skills、attrs、stage、tenure 四种（主会话 Q4 甲）；knows、certs、perks、deeds 的数据源未建（知识表、凭证、节点、事迹），
// 出现即 E-PREQ-SELECTOR（加载期 checkRequirement 与运行期同判）。选择器分派是一张表，加一种只添一项；不认任何技能、属性、阶段或持有种类代号。
// skills 选择器读技能读数（DG-6：前置读的是读数）：读法由调用方交入（readSkill，即 skill.mjs#skillValue），本文件不 import 读数链，免成环；
// 依赖图加载期判环（E-SKILL-PREREQ-CYCLE），所以读数 ④ 与前置之间的递归必然终止。公共读入口 qualifies（卷十四 :482）随它的第一个读者（K1b 练习成长）建。
import { KernelError } from '../../kernel/errors.mjs';
import { modified, presentEntries } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { lifeStageOf } from '../body/body.mjs';
import { minutesPerDay } from '../time_env/calendar.mjs';
import { holdingsOf, holdersOf } from '../social/holdings.mjs';
import { skillTable, membersOf } from './table.mjs';

/** @typedef {import('../body/body-plan.mjs').BodyEngine & import('../social/holdings.mjs').SocialEngine} SkillEngine */
/** 技能读数的读法（个体 × 技能或技能类 → 读数；未知即 null）。 @typedef {(engine: SkillEngine, state: unknown, personId: string, ref: string) => number | null} ReadSkill */
/** 一项缺口（卷十四 :482）：选择器、键、差多少。 @typedef {Readonly<{selector: string, key: string, shortBy: number}>} Missing */

// 人需求块的组字段（卷二 §1.13）与需求块条目所在词表族（卷十四 :146 prereqs 的 ref vocab requirement）。
const GROUPS = 'groups';
const REQUIREMENT_FAMILY = 'requirement';
// 技能行前置维度（卷十四 :146）；依赖图上的边只来自这两个选择器的键（DG-1）。
const PREREQS = 'prereqs';
const GRAPH_SELECTORS = Object.freeze({ skills: 'skills', knows: 'knows' });
// 已实现的四种对人选择器名（卷十四 :293–:301 的字段名；主会话 Q4 甲）。
const SEL = Object.freeze({ skills: GRAPH_SELECTORS.skills, attrs: 'attrs', stage: 'stage', tenure: 'tenure' });
// 个体属性维度（卷四 §2.3 :221）。
const ATTRIBUTES = 'attributes';
// tenure 选择器的字段（卷十四 :300）与持有边条款的起始分钟（struct:holding_terms since，卷十八 §4.1.1）。
const TENURE = Object.freeze({ holding: 'holding', side: 'side', days: 'days' });
const SINCE = 'since';
// 只在前置未满足时给出的缺口量：集合类选择器缺一项记 1。
const ONE = 1;

/** @param {unknown} v @returns {boolean} */
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// 持有边的哪一端是本人（卷十八 §2.2 hook_role：holder、subject）→ 列边的读口。
/** @type {Record<string, (engine: SkillEngine, state: unknown, personId: string, kind: string) => ReadonlyArray<{terms: Readonly<Record<string, unknown>>}>>} */
const EDGES_BY_SIDE = {
  holder: (engine, state, personId, kind) => holdingsOf(engine, Object(state), personId, kind),
  subject: (engine, state, personId, kind) => holdersOf(engine, Object(state), personId, kind),
};

/** 选择器的求值：返回缺口列表（空即成立）。 @typedef {(engine: SkillEngine, state: unknown, personId: string, value: unknown, readSkill: ReadSkill) => Missing[]} Selector */

/** 数值阈值映射的通用判：每个键读数不低于给定值，否则记差额。 @param {string} selector @param {unknown} map @param {(key: string) => number} read @returns {Missing[]} */
function atLeast(selector, map, read) {
  return presentEntries(map).flatMap(([key, want]) => {
    const got = read(key);
    return got >= Number(want) ? [] : [Object.freeze({ selector, key, shortBy: Number(want) - got })];
  });
}

// 已实现的四种选择器（卷十四 :293–:301）。
/** @type {Record<string, Selector>} */
const SELECTORS = {
  [SEL.skills]: (engine, state, personId, value, readSkill) => atLeast(SEL.skills, value, (ref) => {
    const v = readSkill(engine, state, personId, ref);
    if (v === null) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${personId}: skill ${ref} reads unknown`);
    return v;
  }),
  [SEL.attrs]: (engine, state, personId, value) => {
    const attrs = Object(modified(engine, state, kindOfEntity(engine, state, personId), personId, ATTRIBUTES).value);
    return atLeast(SEL.attrs, value, (k) => {
      if (!Object.hasOwn(attrs, k) || attrs[k] === null) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${personId}.${ATTRIBUTES}.${k}: unknown`);
      return Number(attrs[k]);
    });
  },
  [SEL.stage]: (engine, state, personId, value) => {
    const at = lifeStageOf(engine, state, personId);
    return Array.isArray(value) && value.includes(at) ? [] : [Object.freeze({ selector: SEL.stage, key: at, shortBy: ONE })];
  },
  [SEL.tenure]: (engine, state, personId, value) => {
    const t = Object(value);
    const list = Object.hasOwn(EDGES_BY_SIDE, t[TENURE.side]) ? EDGES_BY_SIDE[t[TENURE.side]] : undefined;
    if (list === undefined) throw new KernelError('E-PREQ-SELECTOR', {}, `tenure.${TENURE.side} ${JSON.stringify(t[TENURE.side])}: not a hook_role`);
    const now = clockMinute(engine, state);
    const perDay = minutesPerDay(engine);
    const best = list(engine, state, personId, String(t[TENURE.holding])).reduce((m, e) => Math.max(m, Math.floor((now - Number(e.terms[SINCE])) / perDay)), 0);
    return best >= Number(t[TENURE.days]) ? [] : [Object.freeze({ selector: SEL.tenure, key: String(t[TENURE.holding]), shortBy: Number(t[TENURE.days]) - best })];
  },
};

/**
 * 需求块本体：代号即 requirement 族条目（取条目），否则原样；不是 {groups: [[候选…]…]} 即 E-DIM-STRUCT-FIELD。
 * @param {SkillEngine} engine @param {unknown} req @returns {ReadonlyArray<ReadonlyArray<Record<string, unknown>>>}
 */
function groupsOf(engine, req) {
  const entries = Object(Object(Object(Object(engine.vocab).families)[REQUIREMENT_FAMILY]).entries);
  const block = typeof req === 'string' ? (Object.hasOwn(entries, req) ? entries[req] : undefined) : req;
  const groups = isObj(block) ? Object(block)[GROUPS] : undefined;
  if (!Array.isArray(groups) || !groups.every((g) => Array.isArray(g) && g.every(isObj))) {
    throw new KernelError('E-DIM-STRUCT-FIELD', {}, `requirement ${JSON.stringify(req)}: want {${GROUPS}: [[candidate, …], …]}`);
  }
  return groups;
}

/**
 * 加载期核一个人需求块（卷十四 :320 E-PREQ-SELECTOR）：候选项只许已实现的选择器，否则 E-PREQ-SELECTOR。
 * @param {SkillEngine} engine @param {unknown} req @param {string} where 报错定位
 */
export function checkRequirement(engine, req, where) {
  for (const group of groupsOf(engine, req)) {
    for (const cand of group) {
      for (const sel of Object.keys(cand)) {
        if (!Object.hasOwn(SELECTORS, sel)) throw new KernelError('E-PREQ-SELECTOR', {}, `${where}: selector ${JSON.stringify(sel)} is not built (only ${Object.keys(SELECTORS).join(', ')})`);
      }
    }
  }
}

/**
 * 人需求块的求值核（卷十四 :482 qualifies 的口径）→ {ok, missing: [{selector, key, shortBy}]}：组间全满足、组内任选其一；
 * 不成立的组列出组内各候选的缺口，全部是代号与数值。readSkill 是技能读数的读法（skills 选择器用，DG-6）。
 * 读数链 ④ 前置封顶（skill.mjs）调它；公共入口 qualifies 随第一个读者建时即为本函数交入 skillValue 的薄包装。
 * @param {SkillEngine} engine @param {unknown} state @param {string} personId @param {unknown} reqRef @param {ReadSkill} readSkill
 * @returns {Readonly<{ok: boolean, missing: ReadonlyArray<Missing>}>}
 */
export function shortfallOf(engine, state, personId, reqRef, readSkill) {
  /** @type {Missing[]} */
  const missing = [];
  for (const group of groupsOf(engine, reqRef)) {
    const shorts = group.map((cand) => Object.keys(cand).sort().flatMap((sel) => {
      if (!Object.hasOwn(SELECTORS, sel)) throw new KernelError('E-PREQ-SELECTOR', {}, `selector ${JSON.stringify(sel)} is not built`);
      return SELECTORS[sel](engine, state, personId, cand[sel], readSkill);
    }));
    if (!shorts.some((x) => x.length === 0)) missing.push(...shorts.flat());
  }
  return Object.freeze({ ok: missing.length === 0, missing: Object.freeze(missing) });
}

/**
 * kernelApi prereqGraph(engine)（卷十四 §4.4.2；DG-1、DG-5）：节点 = 技能行（知识表未建，DG-1 的知识节点随卷二十二补），
 * 边 = 各行 prereqs 里 skills、knows 选择器的键（技能类作键时连到该类每个成员）。成环即 E-SKILL-PREREQ-CYCLE。
 * 返回 {nodes: 代号升序, edges: Map<节点, 前置节点[]>, depth: Map<节点, 层数>}，depth = 到无前置节点的最长路径长度。纯函数，只读加载数据。
 * @param {SkillEngine} engine
 * @returns {Readonly<{nodes: readonly string[], edges: ReadonlyMap<string, readonly string[]>, depth: ReadonlyMap<string, number>}>}
 */
export function prereqGraph(engine) {
  const doc = skillTable(engine);
  const rows = Object(doc.rows);
  const nodes = Object.keys(rows).sort();
  /** @type {Map<string, string[]>} */
  const edges = new Map();
  for (const id of nodes) {
    const req = Object(rows[id])[PREREQS];
    const keys = req === null || req === undefined ? [] : groupsOf(engine, req).flat().flatMap((cand) => Object.values(GRAPH_SELECTORS)
      .flatMap((sel) => (Object.hasOwn(cand, sel) ? (Array.isArray(cand[sel]) ? cand[sel] : presentEntries(cand[sel]).map(([k]) => k)) : [])));
    edges.set(id, [...new Set(keys.flatMap((k) => (Object.hasOwn(rows, k) ? [k] : membersOf(engine, k))))].sort());
  }
  /** @type {Map<string, number>} */
  const depth = new Map();
  /** @type {Set<string>} */
  const onPath = new Set();
  /** @param {string} id @returns {number} */
  const walk = (id) => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    if (onPath.has(id)) throw new KernelError('E-SKILL-PREREQ-CYCLE', {}, `skill prerequisites loop through ${JSON.stringify(id)}`);
    onPath.add(id);
    const d = (edges.get(id) || []).reduce((m, p) => Math.max(m, walk(p) + ONE), 0);
    onPath.delete(id);
    depth.set(id, d);
    return d;
  };
  nodes.forEach(walk);
  return Object.freeze({ nodes: Object.freeze(nodes), edges, depth });
}

