// 意图收窄与执行前段（卷九 §4.3 resolve 九段的 S1 子集：shape、precondition（whenRX）、effects；无检定、无报价、无同意；S1-3a，S1-3 接口草案 §2.2）。
// resolveIntent(engine, state, intent)：意图 {act, actor?, slots?: {槽位: 候选编号}, numbers?: {槽位: 整数}} → 效果原语提案 {effects, intent}；
// 候选编号经 candidatesOf 换成 id（与菜单投影同一函数，R9-1.2）；效果经效果族求值（effects.mjs），提案由调用方交 submitProposal 落事务。
// 只认行字段，不按动作、槽位或族代号分支。纯函数：被拒返回 {ok:false, code}，不写状态；日志由调用方 transaction.mjs#processInput 记（被拒也记）。
// 收窄出的提案只让时间过去时（全是 time 原语），另交回一个提前收住的判据 stopWhen（见 resolveIntent 末尾）。

import { terminated } from '../body/action-capacity.mjs';
import { KernelError, reportError, factsOf } from '../../kernel/errors.mjs';
import { activityOf } from '../../kernel/transaction.mjs';
import { shapeOf, whenHolds, defaultActor, slotsOfTargets } from './catalog.mjs';
import { effects } from './effects.mjs';
import { newWordsFor } from '../economy/offers.mjs';

/** 只让时间过去的原语（kernel/transaction.mjs HANDLERS.time）。 */
const TIME = 'time';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * @param intent 意图：act、actor（可缺省或空即无行动者，开局建档）、slots、numbers
 * @returns {{ok: true, proposal: {actor?: string, effects: Array<Record<string, unknown>>}, stopWhen?: (state: object, at: number) => boolean} | {ok: false, code: string, facts?: Readonly<Record<string, unknown>>}}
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
    // 就在那一步交还控制权，不把剩下的时间空转完——人没了（李白 12-11 批复）、失去清醒都在内；昏着等的人醒过来也收住。
    const idle = body !== null && activityOf(engine, state, body) === null;
    if (body !== null && idle && prims.length > 0 && prims.every((p) => p.op === TIME)) {
      const hears = newWordsFor(engine, state, body);
      const able = engine.ableNow(state, body).ok;
      return { ok: true, proposal: { effects: prims }, stopWhen: (/** @type {object} */ st, /** @type {number} */ at) => engine.ableNow(st, body).ok !== able || hears(st, at) };
    }
    return { ok: true, proposal: body === null ? { effects: prims } : { actor: body, effects: prims } };
  } catch (e) {
    const facts = factsOf(e);
    return { ok: false, code: String(reportError(e)), ...(Object.keys(facts).length > 0 ? { facts } : {}) };
  }
}
