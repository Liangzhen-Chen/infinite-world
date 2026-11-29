// 材料聚合（卷三乙 §4.1 M-1 :681；主会话 Q5 乙：材料聚合是公共部件，估值、营养、出产各卷都调这里，不各算一份）。
// 物品的任一材料量按 rules.items.aggregation[该维] 的口径与承担组，从物品 material 列表各条算出；每条先分三态（卷二 §1.6）：
// ① 不适用（该材料不满足该维的必填条件）→ 不参加、不记缺口；② 未知（应有而缺）→ 按该维 onUnknown：error 抛、skip 整件退出、gap 不计入并记缺口打 partial；③ 已知 → 参加。
// 承担组内没有任何适用条目时，物品在这一维不适用。口径、承担组、固相标记全在数据；不认任何物品、材料或维度代号。换聚合实现只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { T } from '../../kernel/handles.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { fixedUnits, fixedMultiply, fixedAdd, fixedDivide, fixedToNumber } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { rxScopeOf, compileRuleRX } from '../load/rx-compile.mjs';
import { evaluateRX, rxChildren, nsKey, RxError } from '../../kernel/rx.mjs';
import { tableOf } from '../body/body-plan.mjs';

// rules.items 的聚合口径键（world/rules/registry.json items 行）与物品维度 material 的条目字段（卷三乙 §2.2、§4.2）。
const ITEMS = 'items';
const AGGREGATION = 'aggregation';
const MATERIAL = 'material';
const ENTRY = Object.freeze({ group: 'group', materialRef: 'materialRef', share: 'share' });
// 聚合口径行的字段（registry.json items.aggregation 的 struct）。
const ROW = Object.freeze({ dimension: 'dimension', mode: 'mode', groups: 'groups', solidOnly: 'solidOnly' });
// 卷二 §1.2 :105 表头 required 策略：本文件已建 always、never、byClass:<组件类>、bySubstance:<代号>[,…]、byDigestible；
// 一个维度可并列多个条件，以"；"分隔，任一成立即必填（:105 末句）。其余写法（ifPresent、byEnum、anyOf、byReader、byFootprint）的读者在别卡，读到即拒收写明。
const REQUIRED = Object.freeze({ always: 'always', never: 'never', byClass: 'byClass:', bySubstance: 'bySubstance:', byDigestible: 'byDigestible', sep: '；', listSep: ',' });
const REQUIRED_UNBUILT = Object.freeze(['ifPresent:', 'byEnum:', 'anyOf:', 'byReader', 'byFootprint:']);
const SUBSTANCE = 'substance';
// byDigestible 判据（卷三甲 §2.1 :165）：卷四 §2.4 diet 族里存在一个条目，其 eats 对该行（腐坏进度取 0）求值为真或为未知。
// eats 的变量命名空间（state-owners rxNamespaces：material 读被求值那份材料的维度，lot.spoilage 读腐坏进度）。
const DIET = Object.freeze({ family: 'diet', eats: 'eats', where: 'vocab.diet' });
const NS = Object.freeze({ subject: 'material', spoilage: 'lot.spoilage', spoilageAtLoad: 0 });
const CLASSES = 'classes';
const UNKNOWN_READ = 'E-DIM-UNKNOWN-READ';
// 固相量要读当时物态（卷三乙 T-14、§4.11），物态读入口未建；口径行带 solidOnly 的维度拒收并写明等哪张卡。
const UNBUILT = Object.freeze({ solidOnly: '物态读入口卡（卷三乙 §4.11 T-14 当时物态）', mode: '读该口径的那张卡（卷三乙 :630–:672 聚合口径表）' });

/** 装配层 engine（身体图公共部件的口径，tableOf 收它）。 @typedef {import('../body/body-plan.mjs').BodyEngine} Engine */
/** 读数：known 假时 value 为 null；applicable 假时该维不适用；gaps 列缺口代号；partial 为真即有条目按 gap 未计入。 @typedef {Readonly<{known: boolean, applicable: boolean, value: number | null, partial: boolean, gaps: readonly string[]}>} AggFact */
/** 一维的三态读数（卷二 §1.6）。 @typedef {{state: 'na'} | {state: 'unknown'} | {state: 'known', value: unknown}} ReadState */

const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** 某表一维度的表头声明：表头维度或实例维度（卷三乙 §2.3 只在实例上有值的维度）；都没有即空对象。 @param {Engine} engine @param {string} kind @param {string} dimension @returns {Record<string, unknown>} */
function headerAny(engine, kind, dimension) {
  const doc = tableOf(engine, kind);
  for (const part of [doc.dimensions, doc.instanceDimensions]) {
    if (isObj(part) && Object.hasOwn(Object(part), dimension)) return Object(Object(part)[dimension]);
  }
  return {};
}

/**
 * 一维的三态读数（卷二 §1.6；M-1 ①②③ 同口径）：读到非 null 即已知；读不到时按表头 required 判——always 或 byClass 命中实体的组件类即未知，never 或 byClass 不命中即不适用；
 * 读到 null（可空维度显式为空）即不适用。required 按卷二 :105 逐条判（"；"并列，任一成立即必填），写法不合即 E-DIM-STRUCT-FIELD、别卡的写法即 E-ACT-WRITER-NOT-READY（不放行）。
 * @param {Engine} engine @param {object} state @param {string} kind @param {string} id @param {string} dimension @returns {ReadState}
 */
export function readApplicable(engine, state, kind, id, dimension) {
  const fact = dimOrNull(engine, state, kind, id, dimension);
  if (fact !== null) return fact.value === null ? { state: 'na' } : { state: 'known', value: fact.value };
  const req = headerAny(engine, kind, dimension).required;
  if (req === undefined) return { state: 'na' };
  if (typeof req !== 'string') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${kind}.${dimension}: required ${JSON.stringify(req)} must be a policy string`);
  // 并列条件逐条判，任一成立即必填（卷二 :105）；每条写法不合即拒收，不跳过。
  const hit = req.split(REQUIRED.sep).map((c) => c.trim()).some((c) => requiredHolds(engine, state, kind, id, dimension, c));
  return hit ? { state: 'unknown' } : { state: 'na' };
}

/** 一条 required 条件对该行是否成立（卷二 §1.2 :105）。 @param {Engine} engine @param {object} state @param {string} kind @param {string} id @param {string} dimension @param {string} cond @returns {boolean} */
function requiredHolds(engine, state, kind, id, dimension, cond) {
  if (cond === REQUIRED.always) return true;
  if (cond === REQUIRED.never) return false;
  if (cond.startsWith(REQUIRED.byClass)) return classesOf(engine, state, kind, id).includes(cond.slice(REQUIRED.byClass.length));
  if (cond.startsWith(REQUIRED.bySubstance)) {
    // 卷二 :105：本行的 substance 是所列代号之一时必填；代号取自表头所写。substance 读不到即不在所列之内。
    const sub = dimOrNull(engine, state, kind, id, SUBSTANCE);
    return sub !== null && cond.slice(REQUIRED.bySubstance.length).split(REQUIRED.listSep).includes(String(sub.value));
  }
  if (cond === REQUIRED.byDigestible) return digestible(engine, state, kind, id);
  if (REQUIRED_UNBUILT.some((p) => cond.startsWith(p))) {
    throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `${kind}.${dimension}: required condition ${JSON.stringify(cond)} has no reader in this part yet`);
  }
  throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${kind}.${dimension}: required condition ${JSON.stringify(cond)} is not a policy of 卷二 §1.2`);
}

/**
 * byDigestible（卷三甲 §2.1 :165）：diet 族里存在一个条目，其 eats 对该行（腐坏进度取 0）求值为真或为未知即成立。
 * 变量读数：material.<维度> 取该行的基值（dimOrNull；读不到即缺读数＝未知），lot.spoilage 取 0；缺读数按未知计（成立）。不解析语法树求成分，只逐条目求值。
 * @param {Engine} engine @param {object} state @param {string} kind @param {string} id @returns {boolean}
 */
function digestible(engine, state, kind, id) {
  const vocab = Object(engine).vocab;
  const entries = Object(Object(Object(Object(vocab).families)[DIET.family]).entries);
  const scope = rxScopeOf({ vocab, docData: Object(engine).docData });
  const dims = new Map(Object.entries(Object(tableOf(engine, kind).dimensions)));
  const prefix = NS.subject + '.';
  for (const code of Object.keys(entries).sort()) {
    const text = Object(entries[code])[DIET.eats];
    if (typeof text !== 'string') continue;
    const tree = compileRuleRX(scope, text, dims, `${DIET.where}.${code}.${DIET.eats}`, 'E-MOD-RX');
    /** @type {Record<string, unknown>} */
    const reads = { [NS.spoilage]: NS.spoilageAtLoad };
    /** @type {unknown[]} */
    const stack = [tree];
    while (stack.length > 0) {
      const n = Object(stack.pop());
      stack.push(...rxChildren(n));
      if (n.op !== T.rx_op.ns) continue;
      const k = nsKey(n);
      if (!k.startsWith(prefix)) continue;
      const got = dimOrNull(engine, state, kind, id, k.slice(prefix.length));
      const v = got === null ? null : got.value;
      if (Array.isArray(v) || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') reads[k] = v;
    }
    try {
      if (evaluateRX(tree, {}, reads) === true) return true;
    } catch (e) {
      if (e instanceof RxError && Object(e).key !== undefined) return true; // 缺读数＝未知，判据写明未知也成立
      throw e;
    }
  }
  return false;
}

/** 实体的组件类（行字段 classes，偏离行优先；读不到即空）。 @param {Engine} engine @param {object} state @param {string} kind @param {string} id @returns {unknown[]} */
function classesOf(engine, state, kind, id) {
  const r = readApplicable(engine, state, kind, id, CLASSES);
  return r.state === 'known' && Array.isArray(r.value) ? r.value : [];
}

// 口径（agg_mode，代码内封闭枚举 kernel/handles.mjs）→ 已知各条 [{share, value}] 的合成（定点）；结果为 null 即除数为 0、不做除法（卷三乙 :642 mean 行）。
// 已建：sum（卷三乙 :643，Σ s×v，不归一）、mean（卷三乙 :642，Σ s×v ÷ Σ s，只对适用且已知的份）。其余口径的读者在别卡，表外口径拒收并写明等哪张卡，不按任何口径代算。
const sumSV = (/** @type {ReadonlyArray<{share: bigint, value: bigint}>} */ parts) => parts.reduce((acc, p) => fixedAdd(acc, fixedMultiply(p.share, p.value)), fixedUnits(0));
/** @type {Record<string, (parts: ReadonlyArray<{share: bigint, value: bigint}>) => bigint | null>} */
const BY_MODE = {
  [T.code_enum.agg_mode.sum]: sumSV,
  [T.code_enum.agg_mode.mean]: (parts) => {
    const shares = parts.reduce((acc, p) => fixedAdd(acc, p.share), fixedUnits(0));
    return shares === 0n ? null : fixedDivide(sumSV(parts), shares);
  },
};

/** rules.items.aggregation 里该维的口径行；没有即 E-DIM-REF-MISSING。 @param {Engine} engine @param {string} dimension @returns {Record<string, unknown>} */
function aggregationRow(engine, dimension) {
  const rows = ruleValue(engine.docData, ITEMS, AGGREGATION);
  const hit = Array.isArray(rows) ? rows.find((r) => Object(r)[ROW.dimension] === dimension) : undefined;
  if (hit === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `rules.${ITEMS}.${AGGREGATION}: no row for ${dimension}`);
  return Object(hit);
}

/**
 * kernelApi aggregateMaterial（卷三乙 M-1 :681）：实体（物品模板或实例）在材料维 dimension 上的聚合值。
 * 物品的 material 列表读不到即未知、记缺口 material（V-8 不回退）；口径行带 solidOnly 或口径不在 BY_MODE 即 E-ACT-WRITER-NOT-READY；
 * 材料行该维的 onUnknown 不在三种之内即原样抛读错。材料表 kind 取物品表头 material.of.fields.materialRef.kind。纯函数。
 * @param {Engine} engine @param {object} state @param {string} kind 物品表 kind @param {string} id @param {string} dimension 材料表的数值维度
 * @returns {AggFact}
 */
export function aggregateMaterial(engine, state, kind, id, dimension) {
  const row = aggregationRow(engine, dimension);
  if (row[ROW.solidOnly] === true) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `${dimension}: solid-only aggregation needs the matter state, wait for ${UNBUILT.solidOnly}`);
  const combine = Object.hasOwn(BY_MODE, String(row[ROW.mode])) ? BY_MODE[String(row[ROW.mode])] : undefined;
  if (combine === undefined) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `${dimension}: aggregation mode ${JSON.stringify(row[ROW.mode])} is not built, wait for ${UNBUILT.mode}`);
  const list = readApplicable(engine, state, kind, id, MATERIAL);
  if (list.state !== 'known') return Object.freeze({ known: false, applicable: true, value: null, partial: false, gaps: Object.freeze([MATERIAL]) });
  const matKind = String(Object(Object(Object(headerAny(engine, kind, MATERIAL).of).fields)[ENTRY.materialRef]).kind);
  const g = row[ROW.groups];
  /** @type {unknown[]} */
  const groups = Array.isArray(g) ? g : [];
  const onUnknown = headerAny(engine, matKind, dimension).onUnknown;
  /** @type {Array<{share: bigint, value: bigint}>} */
  const parts = [];
  /** @type {string[]} */
  const gaps = [];
  for (const raw of Array.isArray(list.value) ? list.value : []) {
    const e = Object(raw);
    if (groups.length > 0 && !groups.includes(e[ENTRY.group])) continue;
    const ref = String(e[ENTRY.materialRef]);
    const r = readApplicable(engine, state, matKind, ref, dimension);
    if (r.state === 'na') continue;
    if (r.state === 'unknown') {
      const gap = dimension;
      if (onUnknown === T.code_enum.onUnknown.gap) { if (!gaps.includes(gap)) gaps.push(gap); continue; }
      if (onUnknown === T.code_enum.onUnknown.skip) return Object.freeze({ known: false, applicable: true, value: null, partial: false, gaps: Object.freeze([gap]) });
      throw new KernelError(UNKNOWN_READ, {}, `${matKind}.${dimension} of ${ref}: unknown (onUnknown ${JSON.stringify(onUnknown)})`);
    }
    if (typeof r.value !== 'number') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${matKind}.${dimension} of ${ref}: must be a number to aggregate`);
    parts.push({ share: fixedUnits(Number(e[ENTRY.share])), value: fixedUnits(r.value) });
  }
  if (parts.length === 0 && gaps.length === 0) return Object.freeze({ known: true, applicable: false, value: null, partial: false, gaps: Object.freeze([]) });
  if (parts.length === 0) return Object.freeze({ known: false, applicable: true, value: null, partial: true, gaps: Object.freeze(gaps) });
  const value = combine(parts);
  // 除数为 0（适用且已知的份份额之和为 0）：不做除法，按 M-1 判——有缺口即未知，否则不适用（卷三乙 :642）。
  if (value === null) return gaps.length > 0
    ? Object.freeze({ known: false, applicable: true, value: null, partial: true, gaps: Object.freeze(gaps) })
    : Object.freeze({ known: true, applicable: false, value: null, partial: false, gaps: Object.freeze([]) });
  return Object.freeze({ known: true, applicable: true, value: fixedToNumber(value), partial: gaps.length > 0, gaps: Object.freeze(gaps) });
}
