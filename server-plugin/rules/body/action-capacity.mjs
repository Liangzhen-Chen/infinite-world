// 状态谓词单点（卷二 §2.5 :540）：S2-0a 建已终止谓词 terminated（别名 dead）；ALIVE-1 PR-A 建通用谓词 can 与清醒谓词 awake（RA-S6，卷二 §2.5 :528）。
// 全书判断"实体是否已终止"只调它；终止标记 state.terminated 与族条目的 terminal 字段，读者只有本文件（卷二 :540、:585）。
// 实现里不出现任何族 id、状态行 id、词表族名或实体 kind：族条目所在的词表族取状态表 family 维度的声明。

import { KernelError } from '../../kernel/errors.mjs';
import { dimInputsOf } from '../../kernel/dimensions.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { readPath } from '../../kernel/storage.mjs';
import { ruleValue } from '../load/registry.mjs';
import { statusFamilyOf, statusSetMemo } from '../status/status.mjs';
import { capabilityFact } from './body.mjs';
import { capabilityOf, dimKeyOf } from './load.mjs';

/** @typedef {import('../lifecycle/records.mjs').LifeEngine} LifeEngine */

// 状态族条目的「终止类」「失能类」字段名（卷二 §1.11 族条目字段 terminal、incapacitating）。
const TERMINAL_FIELD = 'terminal';
const INCAPACITATING_FIELD = 'incapacitating';
// 「视为非清醒」字段（卷二 §1.11 suppressesAwake），清醒线与它比较的能力 dimKey（卷二 :371：awake = consciousness ≥ rules.capacity.awakeMin）。
const SUPPRESSES_AWAKE_FIELD = 'suppressesAwake';
const FLAG_FIELDS = Object.freeze([TERMINAL_FIELD, INCAPACITATING_FIELD, SUPPRESSES_AWAKE_FIELD]);
const AWAKE_MIN = 'awakeMin';
const CONSCIOUSNESS = 'consciousness';
// 规则表 rules.capacity 的「有限」档阈值（卷二 §2.5 :528；键是能力的 dimKey）。
const CAPACITY = 'capacity';
const LIMITED = 'limited';

/**
 * 已终止谓词（卷二 §2.5 :540）：有终止标记 → {ok:true, reason: 标记里的 cause}；
 * 尚无标记但身上有 terminal 族的状态实例（身死与终止之间的那一段）→ {ok:true, reason: 该实例的状态行}；否则 {ok:false, reason:null}。
 * @param {LifeEngine} engine @param {unknown} state @param {string} subject
 * @returns {Readonly<{ok: boolean, reason: string | null}>}
 */
export function terminated(engine, state, subject) {
  const { P } = engine;
  const mark = readPath(state, P.terminated(subject));
  if (mark !== undefined) return Object.freeze({ ok: true, reason: String(Object(mark).cause) });
  const hit = flagsOf(engine, state, subject)[TERMINAL_FIELD];
  return Object.freeze(hit === null ? { ok: false, reason: null } : { ok: true, reason: hit });
}

/**
 * 主体身上第一条带某个族标记的状态行（终止类、失能类、视为非清醒），没有为 null。只随本人有哪几条状态实例、各属哪一族变（严重度不影响），按 statusView 复核（status.mjs#statusSetMemo）：
 * 每次行动要判好几遍，不必每遍都重查各状态的族。
 * @param {LifeEngine} engine @param {unknown} state @param {string} subject @returns {Readonly<Record<string, string | null>>}
 */
function flagsOf(engine, state, subject) {
  return statusSetMemo(engine, state, subject, FLAGS_MEMO, (view) => {
    const rows = view.map((s) => ({ status: s.status, flags: rowFlags(engine, state, s.status) }));
    return Object.freeze(Object.fromEntries(FLAG_FIELDS.map((field) => [field, rows.find((r) => r.flags[field])?.status ?? null])));
  });
}
const FLAGS_MEMO = 'rules/body/action-capacity.mjs#flagsOf';

/** 一个状态行所属族条目的三个布尔字段是否为真，按这一行的记录缓存。 @param {LifeEngine} engine @param {unknown} state @param {string} status @returns {Readonly<Record<string, boolean>>} */
function rowFlags(engine, state, status) {
  return stateMemo(state, engine, [ROW_FLAGS_MEMO], () => {
    const { family, vocab } = statusFamilyOf(engine, state, status);
    const entries = Object(Object(Object(Object(engine.vocab).families)[vocab]).entries);
    const entry = Object.hasOwn(entries, family) ? Object(entries[family]) : {};
    return Object.freeze(Object.fromEntries(FLAG_FIELDS.map((field) => [field, entry[field] === true])));
  }, dimInputsOf(Object(engine), status));
}
const ROW_FLAGS_MEMO = 'rules/body/action-capacity.mjs#rowFlags';

/**
 * 通用能力谓词 can（卷二 §2.5 :528、B14）：主体此刻做得了某能力要求的事吗，{ok, reason}。
 * 已终止、或身上有 incapacitating 族的状态实例：不能（reason 是终止原因或那个状态实例）；否则读 bodyView 里该能力的值（能力条目 dimKey 指的那一项），
 * 不低于 rules.capacity.limited[dimKey]（「有限」档阈值，卷二 §2.5）即做得了，否则不能（reason 为能力代号）。
 * 能力值或阈值读不到即 E-DIM-UNKNOWN-READ，不拿缺省值顶替。不认任何状态、族或能力代号。
 * @param {LifeEngine & Parameters<typeof dimKeyOf>[0]} engine @param {unknown} state @param {string} subject @param {string} capability
 * @returns {Readonly<{ok: boolean, reason: string | null}>}
 */
export function can(engine, state, subject, capability) {
  const gone = terminated(engine, state, subject);
  if (gone.ok) return Object.freeze({ ok: false, reason: gone.reason });
  const down = flagsOf(engine, state, subject)[INCAPACITATING_FIELD];
  if (down !== null) return Object.freeze({ ok: false, reason: down });
  const key = dimKeyOf(engine, capability);
  const fact = capabilityFact(engine, state, subject, key);
  const limit = Object(ruleValue(engine.docData, CAPACITY, LIMITED))[key];
  if (fact === undefined || !fact.known || typeof limit !== 'number') throw new KernelError('E-DIM-UNKNOWN-READ', {}, `can ${subject} ${capability}: body value or rules.${CAPACITY}.${LIMITED}.${key} unknown`);
  return Object.freeze(Number(fact.value) >= limit ? { ok: true, reason: null } : { ok: false, reason: capability });
}

/**
 * 身上「视为非清醒」的状态（睡着、昏迷）：有即那个状态行，没有即 null。清醒谓词与睡眠还债同用这一处。
 * @param {LifeEngine} engine @param {unknown} state @param {string} subject @returns {string | null}
 */
export function asleepBy(engine, state, subject) {
  return flagsOf(engine, state, subject)[SUPPRESSES_AWAKE_FIELD];
}

/**
 * 清醒谓词 awake（卷二 §2.5 :528、:371、B14）：未终止、身上没有 suppressesAwake 族的状态实例，且 consciousness 不低于 rules.capacity.awakeMin。
 * 要动手的事先判它、再判 can（卷四 §7 Z1）。读不到即 E-DIM-UNKNOWN-READ。返回形状同 can（意识不足时 reason 是意识那一项的能力代号，卷二 §2.5）。
 * @param {LifeEngine & Parameters<typeof dimKeyOf>[0]} engine @param {unknown} state @param {string} subject
 * @returns {Readonly<{ok: boolean, reason: string | null}>}
 */
export function awake(engine, state, subject) {
  const gone = terminated(engine, state, subject);
  if (gone.ok) return Object.freeze({ ok: false, reason: gone.reason });
  const asleep = asleepBy(engine, state, subject);
  if (asleep !== null) return Object.freeze({ ok: false, reason: asleep });
  const fact = capabilityFact(engine, state, subject, CONSCIOUSNESS);
  if (fact === undefined || !fact.known) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `awake ${subject}: ${CONSCIOUSNESS} unknown`);
  return Object.freeze(Number(fact.value) >= Number(ruleValue(engine.docData, CAPACITY, AWAKE_MIN)) ? { ok: true, reason: null } : { ok: false, reason: capabilityOf(engine, CONSCIOUSNESS) });
}

/** `dead` 与 `terminated` 是同一个函数的两个导出名（卷二 :540）。 */
export const dead = terminated;
