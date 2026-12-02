// 材料聚合（卷三乙 §4.1 M-1 :681；主会话 Q5 乙：材料聚合是公共部件，估值、营养、出产各卷都调这里，不各算一份）。
// 物品的任一材料量按 rules.items.aggregation[该维] 的口径与承担组，从物品 material 列表各条算出；每条先分三态（卷二 §1.6）：
// ① 不适用（该材料不满足该维的必填条件）→ 不参加、不记缺口；② 未知（应有而缺）→ 按该维 onUnknown：error 抛、skip 整件退出、gap 不计入并记缺口打 partial；③ 已知 → 参加。
// 承担组内没有任何适用条目时，物品在这一维不适用。口径、承担组、固相标记全在数据；不认任何物品、材料或维度代号。换聚合实现只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { T } from '../../kernel/handles.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { fixedUnits, fixedMultiply, fixedAdd, fixedDivide, fixedToNumber } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { tableOf } from '../body/body-plan.mjs';

// rules.items 的聚合口径键（world/rules/registry.json items 行）与物品维度 material 的条目字段（卷三乙 §2.2、§4.2）。
const ITEMS = 'items';
const AGGREGATION = 'aggregation';
const MATERIAL = 'material';
const ENTRY = Object.freeze({ group: 'group', materialRef: 'materialRef', share: 'share' });
// 聚合口径行的字段（registry.json items.aggregation 的 struct）。
const ROW = Object.freeze({ dimension: 'dimension', mode: 'mode', groups: 'groups', solidOnly: 'solidOnly' });
// 卷二 §1.2 表头 required 策略的三种写法（always、never、byClass:<组件类>）与行字段 classes。
const REQUIRED = Object.freeze({ always: 'always', never: 'never', byClass: 'byClass:' });
const CLASSES = 'classes';
// 卷二 §1.2、§1.12 表头的派生字段与单位字段；_units.json 换算表（engine.docData.unitsDoc.conversions）的字段。
const HEAD = Object.freeze({ derived: 'derived', unit: 'unit' });
const CONV = Object.freeze({ list: 'conversions', from: 'from', to: 'to', divideBy: 'divideBy' });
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
 * 读到 null（可空维度显式为空）即不适用。required 写法不在三种之内即 E-DIM-STRUCT-FIELD（不放行）。
 * 派生维度（表头 derived 为同表单个维度键，如卷三乙 :634 hydration = moisture）不手填：判为适用时由源维度按 _units.json conversions 折单位读出
 * （卷二 §1.12 单维派生；单位相同不折，查不到换算或源维度不是已知数值即未知）；S2-HH1 营养读法要读它，扩在公共部件本身。
 * @param {Engine} engine @param {object} state @param {string} kind @param {string} id @param {string} dimension @returns {ReadState}
 */
export function readApplicable(engine, state, kind, id, dimension) {
  const fact = dimOrNull(engine, state, kind, id, dimension);
  if (fact !== null) return fact.value === null ? { state: 'na' } : { state: 'known', value: fact.value };
  const head = headerAny(engine, kind, dimension);
  const req = head.required;
  /** @type {ReadState} */
  let missing;
  if (req === REQUIRED.always) missing = { state: 'unknown' };
  else if (req === REQUIRED.never || req === undefined) missing = { state: 'na' };
  else if (typeof req === 'string' && req.startsWith(REQUIRED.byClass)) {
    missing = classesOf(engine, state, kind, id).includes(req.slice(REQUIRED.byClass.length)) ? { state: 'unknown' } : { state: 'na' };
  } else throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${kind}.${dimension}: required ${JSON.stringify(req)} is not always, never or byClass:<class>`);
  return missing.state === 'na' ? missing : derivedRead(engine, state, kind, id, head) ?? missing;
}

/**
 * 单维派生读数（卷二 §1.12）：表头 derived 为同表一个维度键时读该维，单位不同按 _units.json conversions 的 divideBy 折；推不出即 null（调用方按未知）。
 * @param {Engine} engine @param {object} state @param {string} kind @param {string} id @param {Record<string, unknown>} head @returns {ReadState | null}
 */
function derivedRead(engine, state, kind, id, head) {
  const src = head[HEAD.derived];
  const dims = tableOf(engine, kind).dimensions;
  if (typeof src !== 'string' || !isObj(dims) || !Object.hasOwn(Object(dims), src)) return null;
  const r = readApplicable(engine, state, kind, id, src);
  if (r.state !== 'known' || typeof r.value !== 'number') return null;
  const [from, to] = [headerAny(engine, kind, src)[HEAD.unit], head[HEAD.unit]];
  if (from === to) return r;
  const list = Object(Object(Object(engine).docData).unitsDoc)[CONV.list];
  const conv = (Array.isArray(list) ? list : []).find((c) => Object(c)[CONV.from] === from && Object(c)[CONV.to] === to);
  if (conv === undefined) return null;
  return { state: 'known', value: fixedToNumber(fixedDivide(fixedUnits(r.value), fixedUnits(Number(Object(conv)[CONV.divideBy])))) };
}

/** 实体的组件类（行字段 classes，偏离行优先；读不到即空）。 @param {Engine} engine @param {object} state @param {string} kind @param {string} id @returns {unknown[]} */
function classesOf(engine, state, kind, id) {
  const r = readApplicable(engine, state, kind, id, CLASSES);
  return r.state === 'known' && Array.isArray(r.value) ? r.value : [];
}

// 口径（agg_mode，代码内封闭枚举 kernel/handles.mjs）→ 已知各条 [{share, value}] 的合成（定点）。本卡只有估值的 valueMult 一维要读（sum），
// 其余口径的读者在别卡，表外口径拒收并写明等哪张卡，不按任何口径代算。
/** @type {Record<string, (parts: ReadonlyArray<{share: bigint, value: bigint}>) => bigint>} */
const BY_MODE = {
  [T.code_enum.agg_mode.sum]: (parts) => parts.reduce((acc, p) => fixedAdd(acc, fixedMultiply(p.share, p.value)), fixedUnits(0)),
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
  return Object.freeze({ known: true, applicable: true, value: fixedToNumber(combine(parts)), partial: gaps.length > 0, gaps: Object.freeze(gaps) });
}
