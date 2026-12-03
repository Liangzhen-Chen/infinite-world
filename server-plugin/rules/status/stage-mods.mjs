// 状态档修正来源（卷二十一 R21-1.3：档的修正经 statusView 进入求值管线，这是状态影响身体与行为的唯一途径；S2-N1）。
// statusStageModifiers 是登记修正来源（装配层交 engine.modifierSources，kernel modified / modifiedWith 以 source(value, ctx) 调）：
// 读 ctx.id 身上每条状态实例所在档的 modifiers，挑出 target 指向本次求值维度的那几条施加。修正键写法 `<kind>.<维度>`，身体能力另用卷二 §3.1 的 `body.<capability>` 命名空间。
// 施加按卷二 §3.3 九步管线的第 2、3 步：add 绝对量相加；mul 正负分开、各按全序键（|value| 降序、来源状态行代号升序）施加，维度表头 stacking 为 penalized 时乘
// rules.modifiers.stackingTable 的受罚系数，否则系数取表首项。九步的其余阶段（max、min、set、post）这里未建：档上写了即 E-MOD-KEY-UNREGISTERED 拒收，不静默略过。
// 钳位与截精度由调用方（各读入口按表头 bounds）做。不认任何状态行、族或维度代号。换实现只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { T, GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { fixedUnits, fixedAdd, fixedMultiply, fixedToNumber, fixedScale } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { ownStatusMemo, severityOf, stageRowOf } from './status.mjs';

// 卷二 §3.1 身体能力的修正键命名空间（`body.<capability>`，§3.6）与身体图表头里能力维度所在段；档行与修正项字段（卷二 :370、§3.2）；维度表头 stacking 取值（卷二 :1461）。
const CAPABILITY_NS = 'body';
const CAPABILITIES = 'capabilities';
const MOD = Object.freeze({ modifiers: 'modifiers', target: 'target', stage: 'stage', value: 'value' });
const STACKING = Object.freeze({ field: 'stacking', penalized: 'penalized' });
const STACKING_TABLE = Object.freeze({ table: 'modifiers', key: 'stackingTable' });

/** 修正来源的调用口径（kernel/dimensions.mjs#modifiedWith）。 @typedef {{engine: import('../lifecycle/records.mjs').LifeEngine & {docData: Parameters<typeof ruleValue>[0]}, state: unknown, kind: string, id: string, dimension: string}} ModCtx */

/** 本次求值维度的修正键（可能两个：`<kind>.<维度>`，以及该 kind 表头把它列为身体能力时的 `body.<维度>`）与维度表头。 @param {ModCtx} ctx */
function targetsOf(ctx) {
  const doc = Object(ctx.engine.registry.tables.get(ctx.kind));
  const cap = Object(doc[CAPABILITIES])[ctx.dimension];
  const def = cap !== undefined ? cap : Object(doc.dimensions)[ctx.dimension];
  const keys = [[ctx.kind, ctx.dimension].join(GRAMMAR_TOKENS.pathSep)];
  if (cap !== undefined) keys.push([CAPABILITY_NS, ctx.dimension].join(GRAMMAR_TOKENS.pathSep));
  return { keys, def: Object(def) };
}

/**
 * 主体身上各状态实例所在档的全部修正项 [{target, value, stage, from}]，按实例次序（ALIVE-1B 提速：同一主体一次求值里多个维度各调一次修正来源，
 * 档与修正项只依赖本人的 statuses 与所涉状态行，经 status.mjs#ownStatusMemo 缓存——派生层，不进 state 与 saveDigest）。
 * @param {ModCtx['engine']} engine @param {unknown} state @param {string} id
 * @returns {ReadonlyArray<Readonly<{target: string, value: bigint, stage: string, from: string}>>}
 */
function stageModsOf(engine, state, id) {
  return ownStatusMemo(engine, state, id, STAGE_MODS_MEMO, (view) => {
    /** @type {Array<Readonly<{target: string, value: bigint, stage: string, from: string}>>} */
    const out = [];
    for (const s of view) {
      const row = stageRowOf(engine, state, s.status, severityOf(engine, state, id, s.instance));
      if (row === null) continue;
      for (const m of Object(row)[MOD.modifiers] || []) {
        out.push(Object.freeze({ target: String(Object(m)[MOD.target]), value: fixedUnits(Number(Object(m)[MOD.value])), stage: String(Object(m)[MOD.stage]), from: s.status }));
      }
    }
    return Object.freeze(out);
  }, sameMods);
}
/** 两份修正项逐条相同（严重度变了但没越档时，重建出的就是同一份内容）。 @param {ReturnType<typeof stageModsOf>} a @param {ReturnType<typeof stageModsOf>} b @returns {boolean} */
const sameMods = (a, b) => a.length === b.length && a.every((x, i) => x.target === b[i].target && x.value === b[i].value && x.stage === b[i].stage && x.from === b[i].from);
const STAGE_MODS_MEMO = 'rules/status/stage-mods.mjs#stageModsOf';

/**
 * 修正来源 statusStageModifiers(value, ctx)（kernel/dimensions.mjs 的统一调用口径；ctx = {engine, state, kind, id, dimension}）：
 * 非数值维度或 ctx.id 身上没有落档的实例即原样返回。
 * @param {unknown} value @param {ModCtx} ctx @returns {unknown}
 */
export function statusStageModifiers(value, ctx) {
  if (typeof value !== 'number') return value;
  const { engine, state, id } = ctx;
  const all = stageModsOf(engine, state, id);
  if (all.length === 0) return value;
  const wanted = targetsOf(ctx);
  const hits = all.filter((h) => wanted.keys.includes(h.target));
  if (hits.length === 0) return value;
  const built = [T.code_enum.stage.add, T.code_enum.stage.mul];
  const bad = hits.find((h) => !built.includes(h.stage));
  if (bad !== undefined) throw new KernelError('E-MOD-KEY-UNREGISTERED', {}, `status stage modifier stage ${bad.stage} (from ${bad.from}): only add and mul are built`);
  const zero = fixedUnits(0);
  const one = fixedScale();
  let v = hits.filter((h) => h.stage === T.code_enum.stage.add).reduce((acc, h) => fixedAdd(acc, h.value), fixedUnits(value));
  const raw = ruleValue(engine.docData, STACKING_TABLE.table, STACKING_TABLE.key);
  const table = Array.isArray(raw) ? raw : [];
  const penalized = wanted.def[STACKING.field] === STACKING.penalized;
  const abs = (/** @type {bigint} */ x) => (x < zero ? -x : x);
  const order = (/** @type {{value: bigint, from: string}} */ a, /** @type {{value: bigint, from: string}} */ b) => (abs(b.value) > abs(a.value) ? 1 : abs(b.value) < abs(a.value) ? -1 : a.from < b.from ? -1 : a.from > b.from ? 1 : 0);
  const muls = hits.filter((h) => h.stage === T.code_enum.stage.mul);
  for (const side of [muls.filter((h) => h.value > zero).sort(order), muls.filter((h) => h.value < zero).sort(order)]) {
    side.forEach((h, n) => {
      const coef = penalized ? (n < table.length ? fixedUnits(table[n]) : zero) : fixedUnits(table[0]);
      v = fixedMultiply(v, fixedAdd(one, fixedMultiply(h.value, coef)));
    });
  }
  return fixedToNumber(v);
}

// 依赖声明（kernel/dimensions.mjs#modifierTokens）：本来源对某主体的输出只由该主体的档修正项（stageModsOf，内容没变即同一对象）与加载期数据（表头、叠加表）定。
statusStageModifiers.token = stageModsOf;
