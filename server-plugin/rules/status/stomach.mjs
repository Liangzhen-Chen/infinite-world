// 胃里还装着多少（ALIVE-1；亮圳要求的摄入物理上限，依据与近似写在 rules.body.stomach 的 basis）。
// 每次吃喝记一笔 {matter 物态, liters 体积, at 时刻}，剩多少由经过的分钟查该物态的排空曲线现算，不每分钟写盘；过了曲线末点即按排空算，下次吃喝时顺手删去。
// 上限只管装不装得下：供给仍在吃下时补（延迟吸收不做）。不认任何物品、材料代号，不分玩家与居民。
import { KernelError } from '../../kernel/errors.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { stateMemo, TRACKED_READS } from '../../kernel/memo.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { kindOfEntity, readPath, writePath } from '../../kernel/storage.mjs';
import { fixedUnits, fixedUnits8, fixedMultiply8, fixedToNumber, fixedToNumber8, fixedScale, fixedCurveAt } from '../../kernel/det-math.mjs';
import { ruleValue, worldMemo } from '../load/registry.mjs';
import { bodyOf, curvePoints, relMaturityFrom } from '../body/body.mjs';

/** 本文件读的 engine 字段。 @typedef {import('../lifecycle/records.mjs').LifeEngine & import('../body/body-plan.mjs').BodyEngine} StomachEngine */
/** 胃里的一笔。 @typedef {{matter: string, liters: number, at: number}} Meal */

const BODY = 'body';
const STOMACH = 'stomach';
const SEX = 'sex';

/** rules.body.stomach。 @param {StomachEngine} engine @returns {{capacityL: Record<string, number>, immatureL: number, emptying: Record<string, [number, number][]>}} */
const stomachRule = (engine) => Object(ruleValue(engine.docData, BODY, STOMACH));

/** 一种物态的排空曲线，折成定点点列。 @param {StomachEngine} engine @param {string} matter @returns {[bigint, bigint][]} */
const emptyingOf = (engine, matter) => worldMemo(engine.docData, [EMPTYING_MEMO, matter], () => curvePoints(stomachRule(engine).emptying[matter]));
const EMPTYING_MEMO = 'rules/status/stomach.mjs#emptyingOf';

/** 还没排空的几笔。 @param {StomachEngine} engine @param {unknown} state @param {string} id @param {number} at @returns {Meal[]} */
function mealsOf(engine, state, id, at) {
  const list = readPath(state, engine.P.stomach(id));
  const { emptying } = stomachRule(engine);
  return (Array.isArray(list) ? list : []).filter((m) => {
    const curve = emptying[m.matter];
    return at - m.at < curve[curve.length - 1][0];
  });
}

/**
 * 胃容量（升，10⁸ 定点）：成年按性别，未成年（relMaturity 不到 1）取 immatureL。没有对应的值即 E-DIM-UNKNOWN-READ。
 * @param {StomachEngine} engine @param {unknown} state @param {string} id @returns {bigint}
 */
function capacity8(engine, state, id) {
  const rule = stomachRule(engine);
  const grown = relMaturityFrom(engine, state, bodyOf(engine, state, id), id) >= fixedScale();
  const v = grown ? rule.capacityL[String(dim(engine, state, kindOfEntity(engine, state, id), id, SEX).value)] : rule.immatureL;
  if (typeof v !== 'number') throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${id}: stomach capacity unknown`);
  return fixedUnits8(v);
}

/**
 * 此刻胃里还能再装多少升（10⁸ 定点，不小于 0）。
 * @param {StomachEngine} engine @param {unknown} state @param {string} id @param {number} at @returns {bigint}
 */
export function stomachRoom8(engine, state, id, at) {
  const now = at === clockMinute(engine, state);
  // 键里记「此刻」的，值就随时钟走：时钟也读进依赖（按实际读到的位置失效，别人的写入、别处的写入都不作废它）。
  return stateMemo(state, engine, [ROOM_MEMO, id, now ? NOW : at], () => { if (now) clockMinute(engine, state); return computeRoom8(engine, state, id, at); }, TRACKED_READS);
}
const ROOM_MEMO = 'rules/status/stomach.mjs#stomachRoom8';
// 问的多是此刻：此刻共用一格（时钟一走整份状态的代号就变），不必每分钟各占一格。
const NOW = 'now';

/** stomachRoom8 的取值（不缓存；一次拿主意里会对每样吃的各问一遍，状态没变时共用）。 @param {StomachEngine} engine @param {unknown} state @param {string} id @param {number} at @returns {bigint} */
function computeRoom8(engine, state, id, at) {
  const left = mealsOf(engine, state, id, at).reduce((sum, m) => {
    const share = fixedToNumber(fixedCurveAt(emptyingOf(engine, m.matter), fixedUnits(at - m.at)));
    return sum + fixedMultiply8(fixedUnits8(m.liters), fixedUnits8(share));
  }, 0n);
  const room = capacity8(engine, state, id) - left;
  return room > 0n ? room : 0n;
}

/**
 * 胃里下一次明显腾出地方的时刻：还没排空的各笔走到各自排空曲线下一个点的最早时刻；胃是空的为 null。
 * @param {StomachEngine} engine @param {unknown} state @param {string} id @param {number} at @returns {number | null}
 */
export function stomachEasesAt(engine, state, id, at) {
  const { emptying } = stomachRule(engine);
  const times = mealsOf(engine, state, id, at).flatMap((m) => emptying[m.matter].map(([minutes]) => m.at + minutes).filter((t) => t > at));
  return times.length === 0 ? null : Math.min(...times);
}

/**
 * 吃下去：按物态各记一笔（体积为 0 的不记），已排空的旧笔顺手删去。物态没有排空曲线即 E-DIM-UNKNOWN-READ。
 * @param {StomachEngine} engine @param {unknown} state @param {string} id @param {ReadonlyMap<string, bigint>} volumes @param {unknown} tx @param {number} at
 */
export function fillStomach(engine, state, id, volumes, tx, at) {
  const { emptying } = stomachRule(engine);
  const meals = mealsOf(engine, state, id, at);
  for (const matter of [...volumes.keys()].sort()) {
    if (!Array.isArray(emptying[matter])) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `no gastric emptying curve for ${matter}`);
    const liters = fixedToNumber8(volumes.get(matter) ?? 0n);
    if (liters > 0) meals.push({ matter, liters, at });
  }
  writePath(state, engine.P.stomach(id), meals, tx);
}
