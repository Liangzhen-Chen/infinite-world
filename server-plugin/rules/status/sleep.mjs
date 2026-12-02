// sleep 原语写者（ALIVE-1；李白 12-01 批 Q2、L3e：睡 1 小时还 1 小时，不写死几点睡、睡多久）。
// 开始时结算亏空并挂上睡眠状态（rules.health.sleep.status，族 suppressesAwake，清醒判定与还债都认它），到期时再结算一次、去掉状态。
// 睡多久开始时解出：睡眠债还清，或别的需要恶化到下一个登记的档或致死点（urge.mjs#stageMarks8）就醒，取最早的；已经过了的点不算，所以又渴又没水的人也睡得着。
// 感知点只管醒着时，有一点渴或饿不会把人叫醒（李白 12-01 批 R2）。
// 没有睡眠债即拒。昼夜节律（过程 C）没建，入睡时刻不跟着天黑走。玩家与居民同一条规则。
import { KernelError } from '../../kernel/errors.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { txEmit } from '../../kernel/transaction.mjs';
import { ruleValue } from '../load/registry.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { awake, terminated } from '../body/action-capacity.mjs';
import { addStatus, removeStatus, statusView } from './status.mjs';
import { minutesToReach, needCourses, settleNeeds } from './need.mjs';
import { stageMarks8 } from './urge.mjs';

/** @typedef {import('./urge.mjs').UrgeEngine} SleepEngine */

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
    return minutes === null ? [] : [minutes];
  });
  return Math.min(Math.max(...rest), ...alarms);
}

/** sleep 的写者（见文件头）。到期落账时人已经睡着：这一步就是醒来。 @param {SleepEngine} engine @param {object} state @param {{actor: string}} effect */
export function sleepWriter(engine, state, effect) {
  const id = String(effect.actor);
  const status = String(Object(ruleValue(engine.docData, 'health', 'sleep')).status);
  const at = () => clockMinute(engine, state);
  // 睡着、醒来各发一条状态事件（总纲 2.5 event.emit：状态变更落不可变事件），与亏空行同一组动词。
  const verbs = Object(ruleValue(engine.docData, 'health', 'statusVerbs'));
  const tell = (/** @type {unknown} */ tx, /** @type {unknown} */ verb, /** @type {object} */ more) => txEmit(tx, { verb: String(verb), payload: { subject: id, status, stage: 0, prevStage: null, at: at(), ...more }, targets: [id] });
  const write = (/** @type {unknown} */ tx) => {
    settleNeeds(engine, state, id, tx, at());
    if (terminated(engine, state, id).ok) return;
    removeStatus(engine, state, id, status, tx);
    tell(tx, verbs.removed, { instance: status });
  };
  if (statusView(engine, state, id).some((s) => s.instance === status)) return { write };
  const up = awake(engine, state, id);
  if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${id} is not awake (${up.reason})`);
  const minutes = sleepMinutes(engine, state, id);
  if (minutes === null) throw new KernelError('E-ACT-PRECONDITION', { reason: 'why_not_tired' }, `${id} is not tired, there is no sleep to catch up on`);
  const begin = (/** @type {unknown} */ tx) => {
    settleNeeds(engine, state, id, tx, at());
    if (terminated(engine, state, id).ok) return;
    addStatus(engine, state, id, status, status, tx, at());
    tell(tx, verbs.onset, {});
  };
  return { advanceMinutes: minutes, begin, write };
}

/** sleep 原语写者的登记项（systems.sleep.primitiveWriter；status 域 manifest 收齐）。 */
export const SLEEP_WRITER = registerPrimitiveWriter('rules/status/sleep.mjs#sleepWriter', sleepWriter);
