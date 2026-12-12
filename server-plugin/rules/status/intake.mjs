// 摄入事件的订阅者（卷二十一 :294 onConsumed：consume 事件本卷只登记这一个订阅者；R21-5.1 :737 物品进入身体只发生三件事；S2-HH1）。
// 内核没有事件订阅通道（卷二十一 :294 勘误，主会话 Q5 甲）：发摄入事件（verb_consume）的写者在同一事务里先发事件、再直调本函数；本函数只读事件载荷，不碰账本。
// 三件事里本卡只做「补需要」（R21-4.3）：供给按 rules/body/edible.mjs#supplyOf 从材料构成推出，经 need.mjs#ingestSupply 写亏空行。
// 「加药性浓度」（R21-6.2）与「累加待判的病原剂量」（R21-3.1）的写者未建（药性卡、B1），走未建数据门：本函数对这两样不产出任何写入，读数按 0。
// 实现里没有按物品类别、材料、物种代号的分支（卷二十一 A21-5.S P21-2、P21-5）。
import { terminated } from '../body/action-capacity.mjs';
import { supplyOf } from '../body/edible.mjs';
import { ingestSupply } from './need.mjs';

/** 摄入事件载荷（卷二十一 :294；接口稿 §2.4）；qty 是实际吃喝的件数、asked 是原请求的件数（吃喝写者给，到期少吃少喝时两者不等；本函数不读这两项）。 @typedef {{subject: string, item: string, lot?: string | null, massKg: number, qty?: number, asked?: number, route?: string | null, cause?: string, at: number}} ConsumePayload */

/**
 * onConsumed(engine, state, event, tx)：摄入事件到来时补该主体的身体需要。已终止主体（读 terminated 谓词）不写任何东西（卷二十一 :300 死者不再写入，钩子入口先排除）。
 * massKg 不为正即无供给。供给按事件发生的分钟 at 记换档事件。
 * @param {import('./need.mjs').NeedEngine & import('../body/edible.mjs').IntakeEngine} engine @param {unknown} state @param {{payload: ConsumePayload}} event @param {unknown} tx
 */
export function onConsumed(engine, state, event, tx) {
  const { subject, item, massKg, at } = event.payload;
  if (terminated(engine, state, subject).ok) return;
  if (!(massKg > 0)) return;
  ingestSupply(engine, state, subject, supplyOf(engine, state, subject, item, massKg), tx, at);
}
