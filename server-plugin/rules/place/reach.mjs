// 够得着什么（ALIVE-1；李白 12-01 批 L3d）：放在某处的货，在同一地点的人都够得着，不问是谁的；别人随身带的没有落点，够不着。
// 这里只判物理上够不够得着；归谁、拿了要不要负责，归持有边与事后追责，不在这里拦（总纲 1.4）。不认任何物品、地点代号，不分玩家与居民。
import { GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { accountsOf, balance, isSpendable, lotSpot, parseAccount, placedLots } from '../economy/ledger.mjs';
import { placeOf, zoneAt } from './zone.mjs';
import { ruleValue } from '../load/registry.mjs';
import { holdingsOf } from '../social/holdings.mjs';

/** @typedef {import('../economy/ledger.mjs').LedgerEngine & import('./zone.mjs').ZoneEngine} ReachEngine */

// 本户的持有种类（rules.gen 指名：当家与成员）。
const HOUSE = Object.freeze({ head: 'householdHeadKind', member: 'householdMemberKind' });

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

/**
 * 拿主意时看得到的货：随身的，加上人在自己住处时那里放着的（住处的种类同存放原语 rules.social.stow.homeKinds），
 * 而且只算本人的和自己家户的：几户合住一处时不动别家的粮（李白 12-01 批）。
 * 别处放着的东西物理上够得着，但不在本人的打算里：路过打水不会顺手吃掉别人家的粮（任务书第 2 条 ①：只感知自己身上与住处）。
 * kernelApi atHand（居民打算与做工取料同一处判）。
 * @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} id @returns {string[]}
 */
export function atHand(engine, state, id) {
  const own = accountsOf(engine, state, id).filter((a) => a.balance > 0 && isSpendable(engine, a.purpose)).map((a) => a.account);
  const here = placeOf(engine, state, id);
  const { homeKinds } = Object(ruleValue(engine.docData, 'social', 'stow'));
  const athome = holdingsOf(engine, state, id).some((e) => e.subject === here && homeKinds.includes(e.kind));
  if (!athome) return own;
  return [...own, ...householdAccounts(engine, state, id).filter((a) => withinReach(engine, state, id, a))];
}

/**
 * 本人家户名下有余额、可支配的账户，不论放在哪儿。kernelApi householdAccounts（居民估自家存粮，rules/act/work-mind.mjs）。
 * @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} id @returns {string[]}
 */
export function householdAccounts(engine, state, id) {
  const kinds = [HOUSE.head, HOUSE.member].map((k) => String(ruleValue(engine.docData, 'gen', k)));
  const houses = holdingsOf(engine, state, id).filter((e) => kinds.includes(e.kind)).map((e) => e.subject);
  return houses.flatMap((house) => accountsOf(engine, state, house)).filter((a) => a.balance > 0 && isSpendable(engine, a.purpose)).map((a) => a.account);
}
