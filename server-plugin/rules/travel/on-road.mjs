// 步行在途的唯一判法（收口六，李白 12-14 裁定）：人动身之后、走到之前，位置还记在出发处（rules/travel/walk.mjs），凡要「两人当面」才做得成的事都不能把他当作还站在出发处。
// 成交与应单预核（economy/trade.mjs#onTheRoad、economy/offers.mjs）、账本的当面移交（economy/ledger.mjs#checkTogether）同读这一处，不各写各的。
// 只依赖内核（活动读口与实体种类），不依赖账本与买卖模块，供它们共同引用而不成环。玩家与居民同一条。
import { kindOfEntity } from '../../kernel/storage.mjs';
import { activityOf } from '../../kernel/transaction.mjs';

/** 有身体、会走路的实体种类。 */
const PERSON = 'person';
/** 步行原语的代号（travel/walk.mjs 的写者处理的那一个）。 */
const WALK = 'walk';

/**
 * kernelApi walking：这个人手上正做着的活动是不是步行（在途）；组织、地点这类没有身体的持有人恒为否。只读。
 * @param {object} engine @param {object} state @param {string} id @returns {boolean}
 */
export function walking(engine, state, id) {
  if (kindOfEntity(Object(engine), state, id) !== PERSON) return false;
  return (activityOf(Object(engine), state, id)?.effects ?? []).some((e) => e.op === WALK);
}
