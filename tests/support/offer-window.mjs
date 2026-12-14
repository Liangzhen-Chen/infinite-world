// 测试夹具挂单的期限（收口五：每张单必带期限，postOffer / offer.post / act_offer_post 三层都必填，没有不过期的单）。
// 旧用例原来挂的是不过期的单，关心的是价、量、成交与议价，不是到期：夹具统一给一个盖过用例时间窗口的期限，断言不动。
// 专测到期、续期的用例自己显式传期限，不用这里的。
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';

/** 夹具的单摆多久（分钟）：100 天，盖过本仓库各用例的时间窗口（最长的经济长测 35 天）。 */
export const STANDS = 100 * 1440;

/** 此刻起再过 STANDS 分钟的到期时刻（给规则层 postOffer 的 expiresAtMinute）。 @param {{engine: any, state: any}} g @returns {number} */
export const standsUntil = (g) => clockMinute(g.engine, g.state) + STANDS;
