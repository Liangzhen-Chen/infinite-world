// 意图收窄与执行前段（卷九 §4.3 resolve 九段的 S1 子集：shape、precondition（whenRX）、effects；无检定、无报价、无同意；S1-3a，S1-3 接口草案 §2.2）。
// resolveIntent(engine, state, intent)：意图 {act, actor?, slots?: {槽位: 候选编号}, numbers?: {槽位: 整数}} → 效果原语提案 {effects, intent}；
// 候选编号经 candidatesOf 换成 id（与菜单投影同一函数，R9-1.2）；效果经效果族求值（effects.mjs），提案由调用方交 submitProposal 落事务。
// 只认行字段，不按动作、槽位或族代号分支。纯函数：被拒返回 {ok:false, code}，不写状态；日志由调用方 transaction.mjs#processInput 记（被拒也记）。
// 收窄出的提案只让时间过去时（全是 time 原语），另交回一个提前收住的判据 stopWhen（见 resolveIntent 末尾）：不停为否，停即交回停表的事实
// {cause 为什么停, planned 原本要等的分钟}，随成功回包的 facts 带给玩家（kernel/transaction.mjs 的 StopWhen；wire-v1 的 facts 原样兼容）；收住那一刻把身体的亏空结算到这一分钟（StopWhen.settle）。

import { terminated } from '../body/action-capacity.mjs';
import { KernelError, reportError, factsOf } from '../../kernel/errors.mjs';
import { activityOf } from '../../kernel/transaction.mjs';
import { shapeOf, whenHolds, defaultActor, slotsOfTargets } from './catalog.mjs';
import { effects } from './effects.mjs';
import { COUNTER_OP, newWordsFor } from '../economy/offers.mjs';
import { ruleValue } from '../load/registry.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { minutesToReach, needCourses, settleNeeds } from '../status/need.mjs';
import { stageMarks8 } from '../status/urge.mjs';

/** 只让时间过去的原语（kernel/transaction.mjs HANDLERS.time）。 */
const TIME = 'time';

/**
 * 做出某个原语的动作代号：动作目录里成功效果族输出这个原语的那些动作，按代号序取头一个；目录里没有即原语代号本身。只读动作目录，不认任何动作代号。
 * @param {{actions: {rows: ReadonlyMap<string, {id: string, calls: ReadonlyArray<{family: string}>}>, families: ReadonlyMap<string, {outputs: ReadonlyArray<{op: string}>}>}}} engine @param {string} op @returns {string}
 */
function actOfOp(engine, op) {
  const acts = [...engine.actions.rows.values()].filter((row) => row.calls.some((call) => Object(engine.actions.families.get(call.family)).outputs?.some((/** @type {{op: string}} */ out) => out.op === op)));
  return acts.length === 0 ? op : acts.map((row) => row.id).sort()[0];
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * @param intent 意图：act、actor（可缺省或空即无行动者，开局建档）、slots、numbers
 * @returns {{ok: true, proposal: {actor?: string, effects: Array<Record<string, unknown>>}, stopWhen?: import('../../kernel/transaction.mjs').StopWhen} | {ok: false, code: string, facts?: Readonly<Record<string, unknown>>}}
 */
export function resolveIntent(engine, state, intent) {
  try {
    if (!engine.actions) throw new KernelError('E-ACT-UNKNOWN', {}, 'no action catalog in this world data');
    if (!isObj(intent) || typeof intent.act !== 'string') throw new KernelError('E-ACT-UNKNOWN', {}, 'intent needs an act code');
    const row = engine.actions.rows.get(intent.act);
    if (!row) throw new KernelError('E-ACT-UNKNOWN', {}, `act ${JSON.stringify(intent.act)} not in catalog`);
    // 意图不带 actor（S1-3b wire 形状）即取缺省行动者：尚无化身为 null，唯一化身即它，不唯一即拒（审卡第一轮 ① 选 A）。
    const actor = intent.actor === undefined || intent.actor === null ? defaultActor(engine, state, 'E-ACT-SLOT') : intent.actor;
    if (actor !== null && typeof actor !== 'string') throw new KernelError('E-ACT-SLOT', {}, 'actor must be an id or null');
    // 先判可用条件里不看槽位的部分：不在世界里的行动者（组织等）一律是 E-ACT-PRECONDITION，不会先在收窄槽位时撞上读不到身体的错（审查 §6.2）。
    if (!whenHolds(engine, state, row.id, { actor }, false)) throw new KernelError('E-ACT-PRECONDITION', {}, `${row.id}: whenRX does not hold`);
    // 意图带 targets（按候选 id 选槽，PLAY1）即先经同一候选函数换成编号并入 slots，再走原来的 shape 段；不带的意图照旧。
    const shaped = intent.targets === undefined ? intent : { ...intent, slots: slotsOfTargets(engine, state, row.id, intent.targets, intent.slots, actor) };
    const { values, tables } = shapeOf(engine, state, row.id, shaped, actor);
    if (!whenHolds(engine, state, row.id, { actor, slots: values }, true)) throw new KernelError('E-ACT-PRECONDITION', {}, `${row.id}: whenRX does not hold`);
    const ctx = { act: row.id, actor, target: actor, slot: values, slotTable: tables };
    const prims = row.calls.flatMap((call) => effects(engine, state, call.family, ctx).map((out) => ({ op: out.op, ...out.params })));
    // 意图本身已作输入条目记进日志（transaction.mjs#submitIntent），提案只带原语与行动者（有耗时即由它占着活动，kernel/transaction.mjs#startActivity）。
    // 身毁的行动者占不了活动（对它的写入一律拒）：只有可用条件允许它做的事（等时间过去）走得到这里，按无行动者落账。
    const body = actor !== null && !terminated(engine, state, actor).ok ? actor : null;
    // 只是等时间过去（提案里全是 time 原语；李白 12-11 裁定 r6）：行动者手上没有在做的事，不占活动（别人照样可以对他开口）；
    // 有人对他新还了一句价、他听到的那一刻，就提前收住这次等待（economy/offers.mjs#newWordsFor：此刻已经听到的不算，所以不理它接着再等不会立刻又被打断）。
    // 判据随提案一起交回，由 kernel/transaction.mjs#processInput 交给推进；只有意图（菜单动作）走得到这里，裸的推进请求与直接提交的提案不受影响。
    // 手上正有一件事没做完的人不在此列：照旧带着行动者交回，由 startActivity 按「正忙」拒。
    // 等着的人做不了主了也收住：开等那一刻「能不能自主行动」的答案（engine.ableNow，与打断活动同一个谓词，kernel/transaction.mjs#acrossChange）之后一旦变了，
    // 就在那一步交还控制权，不把剩下的时间空转完——人没了（李白 12-11 批复）、失去清醒都在内；昏着等的人醒过来、途中没了也收住。
    const idle = body !== null && activityOf(engine, state, body) === null;
    if (body !== null && idle && prims.length > 0 && prims.every((p) => p.op === TIME)) {
      const hears = newWordsFor(engine, state, body);
      const able = engine.ableNow(state, body);
      const planned = prims.reduce((sum, p) => sum + Number(p.minutes), 0);
      // 身体变重了也收住（李白 12-13 R5）：开等那一刻记下各条需要离下一次变重的那一点（状态行下一档的下界，status/urge.mjs#stageMarks8，
      // 与睡眠的闹钟 status/sleep.mjs#sleepMinutes、居民下一次拿主意 act/mind.mjs#nextWake 同源，不写数），等的途中哪一条越过了它，就在那一分钟收住，
      // 原因是那条需要的状态——越渴越重的人点一次长等待，会在每一档被叫停一次。致死点也是停表点（李白 12-13 R7）：两拍之间越过致死线，
      // 就在越线的那一分钟收住，收住时的结算（stopWhen.settle，判死）当场把人结死，落完再问一次判据（kernel/scheduler.mjs#advance），原因按落账后的世界答——
      // 人没了，原因是终止状态，不是「只是口渴」；不拖到下一个整拍（health.json#tickMinutes，360 分钟）才判，不留「推演已过致死线、人却还活着」的窗口。
      // 开等那一刻已经越过致死线的人（两拍之间赶路、做工途中越线不打断，要到整拍才判）：致死点仍记作停表点，等的头一步就收住、结死，不等到下一个整拍。
      // 只管等待：做工、赶路这类主动干的事照旧只在做不了主时打断。
      /** @type {Map<string, bigint>} 需要条目 → 开等时离它最近的、更重的那一点（已过致死线的即致死点） */
      const marks = new Map();
      for (const c of needCourses(engine, state, body, clockMinute(engine, state))) {
        const next = stageMarks8(engine, state, c.row).find((m) => m > c.s || m === c.row.lethal8);
        if (next !== undefined) marks.set(c.row.id, next);
      }
      /** 此刻已越过开等时记下的那一点的需要；人没了不问。 */
      const heavier = (/** @type {object} */ st, /** @type {number} */ at) => needCourses(engine, st, body, at).find((c) => { const mark = marks.get(c.row.id); return mark !== undefined && c.s >= mark; });
      // 停表的原因用现成的代号：能不能自主行动变了，原因是让他不能自主行动的那一条（与打断活动同一口径：人没了是终止状态，失去清醒、醒过来是那条状态或能力）；
      // 昏着开等的人途中没了同样收住（能不能自主行动前后都是否，另看人还在不在）；身体变重，原因是那条需要的状态；
      // 听到新还价，原因是动作目录里做出还价这个原语的那个动作（玩家认得的名字）。
      /** @type {import('../../kernel/transaction.mjs').StopWhen} */
      const stopWhen = (st, at) => {
        const now = engine.ableNow(st, body);
        const gone = terminated(engine, st, body).ok;
        if (gone || now.ok !== able.ok) return { cause: gone ? String(ruleValue(engine.docData, 'death', 'terminalStatus')) : String(now.ok ? able.reason : now.reason), planned };
        const worse = heavier(st, at);
        if (worse !== undefined) return { cause: worse.row.status, planned };
        return hears(st, at) ? { cause: actOfOp(engine, COUNTER_OP), planned } : false;
      };
      // 哪一分钟会越过那一点按闭式算得出（need.mjs#minutesToReach，取醒着、睡着两个速度里快的那个，宁早不晚）：交给推进，那一步不跨过它；
      // 已经越过的（开等时已过致死线）即此刻，推进只走最短的一步就收住。
      stopWhen.due = (st, at) => {
        if (terminated(engine, st, body).ok) return null;
        const times = needCourses(engine, st, body, at).flatMap((c) => {
          const mark = marks.get(c.row.id);
          const minutes = mark === undefined ? null : c.s >= mark ? 0 : minutesToReach(engine, c.s, mark, c.awake > c.asleep ? c.awake : c.asleep);
          return minutes === null ? [] : [at + minutes];
        });
        return times.length === 0 ? null : Math.min(...times);
      };
      // 收住的那一刻把身体的亏空结算到这一分钟（need.mjs#settleNeeds，与入睡、醒来、吃喝前同一处结算）：判停看的是推演到此刻的数，
      // 交还控制权后档的修正（status/stage-mods.mjs）、能力与开工准入读的是状态里存着的数，两者在这一刻对齐，
      // 不出现「屏幕说已到下一档、动手仍按上一档的身体」。不论因何收住都结算（人没了即不动）。
      stopWhen.settle = (st, at, tx) => settleNeeds(engine, st, body, tx, at);
      return { ok: true, proposal: { effects: prims }, stopWhen };
    }
    return { ok: true, proposal: body === null ? { effects: prims } : { actor: body, effects: prims } };
  } catch (e) {
    const facts = factsOf(e);
    return { ok: false, code: String(reportError(e)), ...(Object.keys(facts).length > 0 ? { facts } : {}) };
  }
}
