// sleep 原语写者（ALIVE-1；李白 12-01 批 Q2、L3e：睡 1 小时还 1 小时，不写死几点睡、睡多久）。
// 开始时结算亏空并挂上睡眠状态（rules.health.sleep.status，族 suppressesAwake，清醒判定与还债都认它），到期时再结算一次、去掉状态；
// 睡到一半睡不下去了（睡眠状态要被拿掉、人要没了）由打断写者 sleepInterrupted 收尾：同样是醒来，亏空结算到那一刻。
// 内核赶在那笔状况写入之前调它（kernel/transaction.mjs#acrossChange）：这时人还睡着，这一段照睡着的速率结算，睡了多久就还多久的债。
// 睡多久开始时解出：睡眠债还清，或别的需要恶化到下一个登记的档或致死点（urge.mjs#stageMarks8）就醒，取最早的；已经过了的点不算，所以又渴又没水的人也睡得着。
// 感知点只管醒着时，有一点渴或饿不会把人叫醒（李白 12-01 批 R2）。
// 没有睡眠债即拒。昼夜节律（过程 C）没建，入睡时刻不跟着天黑走。玩家与居民同一条规则。
import { KernelError } from '../../kernel/errors.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { PHASE, txEmit } from '../../kernel/transaction.mjs';
import { ruleValue } from '../load/registry.mjs';
import { registerInterruptWriter, registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { AWAY, notifyAway } from '../lifecycle/terminate.mjs';
import { sweep } from '../social/knowing.mjs';
import { awake, terminated } from '../body/action-capacity.mjs';
import { addStatus, removeStatus, statusView } from './status.mjs';
import { fixedUnits8, fixedMultiply8, fixedDivide8 } from '../../kernel/det-math.mjs';
import { minutesToReach, needCourses, settleNeeds } from './need.mjs';
import { stageMarks8 } from './urge.mjs';

/** @typedef {import('./urge.mjs').UrgeEngine} SleepEngine */

/**
 * 溢出链上还没轮到的下级的警报（上级没涨满时下级速率为 0，needCourses 不给它速率）：先把上级涨满（按睡着的速度），再按折叠后的速率走到下级下一个登记的档或致死点，两段时间相加；链再往下同理。
 * 上级已满的下级本身就有速率，不在此处。只读。
 * @param {SleepEngine} engine @param {object} state @param {ReturnType<typeof needCourses>} courses @param {ReturnType<typeof needCourses>[number]} c
 * @returns {number[]}
 */
function chainAlarms(engine, state, courses, c) {
  /** @type {number[]} */
  const out = [];
  const one = fixedUnits8(1);
  let cur = c;
  let rate = c.asleep;
  let lead = 0;
  for (;;) {
    const to = courses.find((x) => x.row.id === cur.row.overflowTo);
    if (to === undefined || rate <= 0n) return out;
    if (cur.s < one) lead += minutesToReach(engine, cur.s, one, rate) ?? 0;
    rate = fixedDivide8(fixedMultiply8(rate, cur.r), to.r);
    const next = stageMarks8(engine, state, to.row).find((m) => m > to.s);
    const m = next === undefined ? null : minutesToReach(engine, to.s, next, rate);
    if (m !== null) out.push(lead + m);
    cur = to;
  }
}

/**
 * 现在睡下要睡几分钟（见文件头）；没有能靠睡眠减轻的亏空即 null。只读。courses 是本人此刻的 needCourses，调用方已经算过的可以交进来。
 * @param {SleepEngine} engine @param {object} state @param {string} id @param {ReturnType<typeof needCourses>} [courses] @returns {number | null}
 */
export function sleepMinutes(engine, state, id, courses = needCourses(engine, state, id, clockMinute(engine, state))) {
  const rest = courses.filter((c) => c.asleep < 0n && c.s > 0n).map((c) => Number(minutesToReach(engine, c.s, 0n, c.asleep)));
  if (rest.length === 0) return null;
  const alarms = courses.filter((c) => c.asleep > 0n).flatMap((c) => {
    const next = stageMarks8(engine, state, c.row).find((m) => m > c.s);
    const minutes = next === undefined ? null : minutesToReach(engine, c.s, next, c.asleep);
    return [...(minutes === null ? [] : [minutes]), ...(c.s < fixedUnits8(1) ? chainAlarms(engine, state, courses, c) : [])];
  });
  return Math.min(Math.max(...rest), ...alarms);
}

/**
 * 醒来（到期结算与中途被打断同一笔）：亏空结算到此刻；人还在、睡眠状态还挂着的，去掉它并发醒来事件（总纲 2.5 event.emit，与亏空行同一组动词）。
 * @param {SleepEngine} engine @param {object} state @param {string} id @returns {(tx: unknown) => void}
 */
function wakeUp(engine, state, id) {
  const status = sleepStatus(engine);
  return (tx) => {
    const at = clockMinute(engine, state);
    settleNeeds(engine, state, id, tx, at);
    if (terminated(engine, state, id).ok || !statusView(engine, state, id).some((s) => s.instance === status)) return;
    removeStatus(engine, state, id, status, tx);
    txEmit(tx, { verb: String(statusVerbs(engine).removed), payload: { subject: id, status, stage: 0, prevStage: null, at, instance: status }, targets: [id] });
  };
}
/** 睡眠状态行（rules.health.sleep.status）。 @param {SleepEngine} engine @returns {string} */
const sleepStatus = (engine) => String(Object(ruleValue(engine.docData, 'health', 'sleep')).status);
/** 状态事件的动词（rules.health.statusVerbs）。 @param {SleepEngine} engine @returns {Record<string, unknown>} */
const statusVerbs = (engine) => Object(ruleValue(engine.docData, 'health', 'statusVerbs'));

/**
 * sleep 的写者（见文件头）。入睡准入与到期结算由内核明说（ctx.phase）：到期结算时人已经睡着，这一步就是醒来。
 * @param {SleepEngine} engine @param {object} state @param {{actor: string}} effect @param {{phase: string}} ctx
 */
export function sleepWriter(engine, state, effect, ctx) {
  const id = String(effect.actor);
  const status = sleepStatus(engine);
  const at = () => clockMinute(engine, state);
  const write = wakeUp(engine, state, id);
  if (ctx.phase === PHASE.settle) return { write };
  const up = awake(engine, state, id);
  if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${id} is not awake (${up.reason})`);
  const minutes = sleepMinutes(engine, state, id);
  if (minutes === null) throw new KernelError('E-ACT-PRECONDITION', { reason: 'why_not_tired' }, `${id} is not tired, there is no sleep to catch up on`);
  const begin = (/** @type {unknown} */ tx) => {
    settleNeeds(engine, state, id, tx, at());
    if (terminated(engine, state, id).ok) return;
    addStatus(engine, state, id, status, status, tx, at());
    txEmit(tx, { verb: String(statusVerbs(engine).onset), payload: { subject: id, status, stage: 0, prevStage: null, at: at() }, targets: [id] });
    // 入睡那一刻通知离场：人睡着了，各域做各自的收尾（如撤掉他摆着的买卖单，lifecycle/terminate.mjs#notifyAway；李白 12-11 裁定 r6）。玩家与居民同一条路。
    notifyAway(engine, state, id, tx, AWAY.leaving);
    // 离场前最后看过一眼，再清掉本人已经忘掉的见闻。入睡被撤回时也同笔撤回。
    sweep(engine, state, id, at(), tx);
  };
  return { advanceMinutes: minutes, begin, write };
}

/**
 * sleep 的打断写者（kernel/transaction.mjs#interruptActivity）：睡到一半睡不下去了，就在这一刻醒来（见 wakeUp）。
 * @param {SleepEngine} engine @param {object} state @param {{actor: string}} effect @returns {(tx: unknown) => void}
 */
export function sleepInterrupted(engine, state, effect) {
  return wakeUp(engine, state, String(effect.actor));
}

/** sleep 原语写者的登记项（systems.sleep.primitiveWriter；status 域 manifest 收齐）。 */
export const SLEEP_WRITER = registerPrimitiveWriter('rules/status/sleep.mjs#sleepWriter', sleepWriter);
/** sleep 打断写者的登记项（systems.sleep.interruptWriter；status 域 manifest 收齐）。 */
export const SLEEP_INTERRUPTED = registerInterruptWriter('rules/status/sleep.mjs#sleepInterrupted', sleepInterrupted);
