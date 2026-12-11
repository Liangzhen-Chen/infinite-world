// 够得着什么（ALIVE-1；李白 12-01 批 L3d）：放在某处的货，在同一地点的人都够得着，不问是谁的；别人随身带的没有落点，够不着。
// 这里只判物理上够不够得着；归谁、拿了要不要负责，归持有边与事后追责，不在这里拦（总纲 1.4）。不认任何物品、地点代号，不分玩家与居民。
import { GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { accountsOf, balance, isSpendable, lotSpot, parseAccount, physicalItemOf, placedLots } from '../economy/ledger.mjs';
import { placeOf, zoneAt } from './zone.mjs';
import { ruleValue } from '../load/registry.mjs';
import { holdingsOf, holdersOf } from '../social/holdings.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { terminated } from '../body/action-capacity.mjs';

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
 * 一处地上放着的实物按资源合计（资源 → 件数，按资源代号升序）：不分是谁的，容器与里面盛着的东西落点相同、各计各的。只给视图（social/observer.mjs#sceneAt）。
 * @param {ReachEngine} engine @param {object} state @param {string} place @returns {ReadonlyArray<Readonly<{resource: string, qty: bigint}>>}
 */
export function goodsAt(engine, state, place) {
  /** @type {Map<string, bigint>} */
  const sum = new Map();
  for (const account of lotsByPlace(engine, state).get(place) ?? []) {
    const { resource } = parseAccount(engine, account);
    const qty = balance(engine, state, account);
    if (qty > 0n && physicalItemOf(engine, resource) !== null) sum.set(resource, (sum.get(resource) ?? 0n) + qty);
  }
  return Object.freeze([...sum].sort(([a], [b]) => (a < b ? -1 : 1)).map(([resource, qty]) => Object.freeze({ resource, qty })));
}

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

/** 本人此刻是不是在自己住处（住处种类同存放原语 rules.social.stow.homeKinds）。手边、归户、家人碰面同一处判。 @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} id @returns {boolean} */
export function atOwnHome(engine, state, id) {
  const here = placeOf(engine, state, id);
  const { homeKinds } = Object(ruleValue(engine.docData, 'social', 'stow'));
  return here !== null && holdingsOf(engine, state, id).some((e) => e.subject === here && homeKinds.includes(e.kind));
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
  if (!atOwnHome(engine, state, id)) return own;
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

/**
 * 能不能拿别人名下放着的货：物主本人（不走这里）、行动者是物主家户的当家或成员（物主本人是该户成员时同户亦然）、物主以授权类持有边（rules.social.stow.grantKinds）授权给行动者、物主已终止或不是人与组织（残骸、地点名下的遗落物，无主）。其余一律 why_not_yours。
 * 阶段性简化（总纲 1.3.3）：目击、盗窃判定、锁门、官府追责都没建，先在物权上拦住“进邻居家顺手全拿走”；前置依赖：目击与盗窃事件、门锁与进入权、官府追责落地；
 * 退场里程碑：这些落地后撤掉此处的拦截，改回“物理上拿得起”，拿他人之物触发盗窃目击与追责（李白 2026-12-06 批，12-01 L3d 原口径随之恢复）。
 * @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} actor @param {string} holder @returns {boolean}
 */
export function mayTakeFrom(engine, state, actor, holder) {
  const house = [HOUSE.head, HOUSE.member].map((k) => String(ruleValue(engine.docData, 'gen', k)));
  const housesOf = (/** @type {string} */ id) => holdingsOf(engine, state, id).filter((e) => house.includes(e.kind)).map((e) => e.subject);
  const mine = housesOf(actor).some((h) => h === holder || housesOf(holder).includes(h));
  const granted = holdersOf(engine, state, actor).some((e) => e.holder === holder && Object(ruleValue(engine.docData, 'social', 'stow')).grantKinds.includes(e.kind));
  // 无主：物主已终止，或物主不是能有所属的主体（人、组织以外的实体，如残骸、地点）——旧身遗下的东西记在残骸名下，谁都不是它的“别人”。
  const ends = Object(ruleValue(engine.docData, 'social', 'endKinds'));
  const owners = ['agent', 'collective'].flatMap((t) => (Array.isArray(ends[t]) ? ends[t] : []));
  const ownerless = terminated(engine, state, holder).ok || !owners.includes(kindOfEntity(engine, state, holder));
  return mine || granted || ownerless;
}
