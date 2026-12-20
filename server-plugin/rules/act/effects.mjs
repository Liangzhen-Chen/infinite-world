// 效果族求值入口（卷二 §3.9 :1528–:1530；S1-3a，S1-3 接口草案 §2.2）：effects(engine, state, familyId, ctx) 纯函数，返回输出清单。
// 照族的 outputs 声明逐条返回、顺序同声明：kind、op 原样，paramsRX 求出的值与 idParams 取出的明文合成 params（键可带点表示嵌套，如 facts.<维度>）。
// 本阶段只实现 primitive 输出（加载期已核）。不认任何族或原语代号。

import { KernelError } from '../../kernel/errors.mjs';
import { fixedUnits } from '../../kernel/det-math.mjs';
import { evaluateRX } from '../../kernel/rx.mjs';
import { nsReadsFor } from './catalog.mjs';

const PATH_SEP = '.';
// id 型参数的明文来源（卷二 :1530）：target 即 targetSelector 选出的目标，ctx.<字段> 即调用方 ctx 里的字段。
const ID_TARGET = 'target';
const CTX_ROOT = 'ctx';
// produced.<k>：本提案第 k 个产物（S2-H 主会话 Q1 甲），输出 {produced: k}，由内核 resolve 换成实际 id（kernel/transaction.mjs bindProduced）。
const PRODUCED_ROOT = 'produced';

/** 按点分路径写进嵌套对象。 @param obj 目标对象 @param {string} path @param {unknown} value */
function setPath(obj, path, value) {
  const segs = path.split(PATH_SEP);
  let cur = obj;
  for (const s of segs.slice(0, -1)) {
    if (cur[s] === undefined) cur[s] = {};
    cur = cur[s];
  }
  cur[segs[segs.length - 1]] = value;
}

/** 取 ctx 里点分路径的字串值；缺即 E-EFF-PARAM。produced.<k> 给产物引用 {produced: k}（k 由加载期核为非负整数）。 @param {object} ctx @param {string} src @returns {string | {produced: number}} */
function fromCtx(ctx, src) {
  const segs = src.split(PATH_SEP);
  const [root, k] = segs;
  if (root === PRODUCED_ROOT) return { [PRODUCED_ROOT]: Number(k) };
  if (segs[0] !== CTX_ROOT) throw new KernelError('E-EFF-PARAM', {}, `idParams source ${src}`);
  let cur = ctx;
  for (const s of segs.slice(1)) cur = cur !== null && typeof cur === 'object' && Object.hasOwn(cur, s) ? cur[s] : undefined;
  if (typeof cur !== 'string') throw new KernelError('E-EFF-PARAM', {}, `idParams source ${src} has no value`);
  return cur;
}

/** 数值槽填的数大得算不过来时给玩家看的拒因键（语言包 world/i18n/labels.zh.json 的同名条目）。 */
const WHY_NUMBER_TOO_BIG = 'why_number_too_big';
/** 这个槽位值是不是一个定点数装不下的数（kernel/det-math.mjs#fixedUnits 的值域之外）；代号槽（字符串）恒为否。 @param {unknown} v @returns {boolean} */
function tooBig(v) {
  if (typeof v !== 'number') return false;
  try { fixedUnits(v); return false; } catch { return true; }
}

/**
 * @param {string} familyId
 * @param {{act: string, actor: string | null, target: string | null, slot: Record<string, string | number>, slotTable: Record<string, string>}} ctx
 *   本次动作的代号、行动者、目标（targetSelector 选出）、槽位值（code 槽为 id，number 槽为整数）与各 code 槽所指数据表
 * @returns {ReadonlyArray<{kind: string, op: string, params: Record<string, unknown>}>}
 */
export function effects(engine, state, familyId, ctx) {
  const fam = engine.actions ? engine.actions.families.get(familyId) : undefined;
  if (!fam) throw new KernelError('E-EFF-FAMILY-UNKNOWN', {}, `effect family ${JSON.stringify(familyId)}`);
  const reads = nsReadsFor(engine, state, { act: ctx.act, actor: ctx.actor, slots: ctx.slot });
  return Object.freeze(fam.outputs.map((out) => {
    const params = {};
    for (const [slot, op] of Object.entries(engine.actions.rows.get(ctx.act)?.bindings ?? {})) {
      if (op === out.op && Object.hasOwn(ctx.slot, slot)) setPath(params, slot, ctx.slot[slot]);
    }
    for (const [p, src] of Object.entries(out.idParams)) setPath(params, p, src === ID_TARGET ? ctx.target : fromCtx(ctx, String(src)));
    for (const [p, tree] of Object.entries(out.paramsRX)) {
      try { setPath(params, p, evaluateRX(tree, {}, reads)); } catch (e) {
        if (e instanceof KernelError) throw e;
        // 算不出来若是因为玩家填的数大得定点数装不下（菜单的数值栏上限是结构上限），带上给玩家看的拒因；别的算式错照旧不带。
        throw new KernelError('E-EFF-RX', Object.values(ctx.slot).some(tooBig) ? { reason: WHY_NUMBER_TOO_BIG } : {}, `${familyId}.${p}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return Object.freeze({ kind: out.kind, op: out.op, params });
  }));
}
