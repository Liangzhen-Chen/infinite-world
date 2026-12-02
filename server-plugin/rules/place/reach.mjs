// 够得着什么（ALIVE-1；李白 12-01 批 L3d）：放在某处的货，在同一地点的人都够得着，不问是谁的；别人随身带的没有落点，够不着。
// 这里只判物理上够不够得着；归谁、拿了要不要负责，归持有边与事后追责，不在这里拦（总纲 1.4）。不认任何物品、地点代号，不分玩家与居民。
import { GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { balance, isSpendable, lotSpot, parseAccount, placedLots } from '../economy/ledger.mjs';
import { placeOf, zoneAt } from './zone.mjs';

/** @typedef {import('../economy/ledger.mjs').LedgerEngine & import('./zone.mjs').ZoneEngine} ReachEngine */

/** 这批放着的货够不够得着（自己的、别人的同一处判；吃喝与拿起都调它）：放在某处，而且就在主体此刻所在的地点。 @param {ReachEngine} engine @param {object} state @param {string} subject @param {string} account @returns {boolean} */
export function withinReach(engine, state, subject, account) {
  const spot = lotSpot(engine, state, account);
  if (spot === null) return false;
  const here = placeOf(engine, state, subject);
  return here !== null && zoneAt(engine, state, spot) === here;
}

/** 地点 → 放在那儿的账户（账户串升序）。只随批次属性变。 @param {ReachEngine} engine @param {object} state @returns {ReadonlyMap<string, readonly string[]>} */
function lotsByPlace(engine, state) {
  return stateMemo(state, engine, [PLACE_MEMO], () => {
    /** @type {Map<string, string[]>} */
    const out = new Map();
    for (const { account, spot } of placedLots(engine, state)) {
      const zone = zoneAt(engine, state, spot);
      if (zone === null) continue;
      const list = out.get(zone);
      if (list) list.push(account); else out.set(zone, [account]);
    }
    for (const list of out.values()) list.sort((a, b) => (a < b ? -1 : 1));
    return out;
  }, [[engine.P.stockLots(GRAMMAR_TOKENS.wildcard).segs[0]]]);
}
const PLACE_MEMO = 'rules/place/reach.mjs#lotsByPlace';

/**
 * 主体此刻够得着的、别人名下的账户（有余额、用途可支配），按账户串升序。只读。
 * @param {ReachEngine} engine @param {object} state @param {string} subject @returns {string[]}
 */
export function othersWithinReach(engine, state, subject) {
  const here = placeOf(engine, state, subject);
  return (here === null ? [] : lotsByPlace(engine, state).get(here) ?? []).filter((a) => {
    const { holder, purpose } = parseAccount(engine, a);
    return holder !== subject && isSpendable(engine, purpose) && balance(engine, state, a) > 0;
  });
}
