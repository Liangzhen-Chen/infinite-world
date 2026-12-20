// 够得着什么（ALIVE-1；李白 12-01 批 L3d）：放在某处的货，在同一地点的人都够得着，不问是谁的；别人随身带的没有落点，够不着。
// 这里只判物理上够不够得着；归谁、拿了要不要负责，归持有边与事后追责，不在这里拦（总纲 1.4）。不认任何物品、地点代号，不分玩家与居民。
import { GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { stateIndex } from '../../kernel/memo.mjs';
import { accountsOf, balance, isSpendable, lotSpot, parseAccount, placedLotsOf } from '../economy/ledger.mjs';
import { placeOf, zoneAt } from './zone.mjs';
import { ruleValue } from '../load/registry.mjs';
import { holdingsOf, holdersOf } from '../social/holdings.mjs';
import { kindOfEntity, matchPaths } from '../../kernel/storage.mjs';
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

/**
 * 这批货主体此刻伸手拿不拿得到（吃喝合计、做工取料同一处判，不各写一遍；归谁、有没有权动另由 atHand / mayTakeFrom 管）：
 * 随身带着的（没有落点）只有物主本人拿得到；放下的，人就在那个地点才拿得到（withinReach）。
 * @param {ReachEngine} engine @param {object} state @param {string} subject @param {string} account @returns {boolean}
 */
export function inReach(engine, state, subject, account) {
  return lotSpot(engine, state, account) === null ? parseAccount(engine, account).holder === subject : withinReach(engine, state, subject, account);
}

/** 按处索引：地点 → 放在那儿的账户，持有人 → 他名下放着的账户各在哪一处。 @typedef {{at: Map<string, Set<string>>, of: Map<string, Map<string, string>>}} LotIndex */

/** 照 state 此刻的批次属性改好一个持有人在索引里的那几项。 @param {ReachEngine} engine @param {object} state @param {LotIndex} index @param {string} holder */
function fileLots(engine, state, index, holder) {
  for (const [account, place] of index.of.get(holder) ?? []) {
    const there = index.at.get(place);
    there?.delete(account);
    if (there?.size === 0) index.at.delete(place);
  }
  /** @type {Map<string, string>} */
  const now = new Map();
  for (const { account, spot } of placedLotsOf(engine, state, holder)) {
    const place = zoneAt(engine, state, spot);
    if (place === null) continue;
    now.set(account, place);
    const there = index.at.get(place);
    if (there) there.add(account); else index.at.set(place, new Set([account]));
  }
  if (now.size === 0) index.of.delete(holder); else index.of.set(holder, now);
}

/**
 * 放在 place 这一处的账户（账户串升序；不分是谁的）。同处够得着的货（othersWithinReach）与眼前地上的东西（social/observer.mjs#perceive）同读这一处。
 * 按处索引只随批次属性变，增量维护（kernel/memo.mjs#stateIndex）：一个持有人的货挪了只改他那几项，不重拼全世界的批次；不进存档，可随时由 state 重建。
 * @param {ReachEngine} engine @param {object} state @param {string} place @returns {string[]}
 */
export function lotsAt(engine, state, place) {
  // 批次属性没登记的世界里没有落点（ledger.mjs#lotSpot 同一判）：没有放着的货。
  if (!Object.hasOwn(engine.P, 'stockLots')) return [];
  const path = engine.P.stockLots(GRAMMAR_TOKENS.wildcard);
  const index = stateIndex(state, LOTS_INDEX, path.segs[0], () => {
    /** @type {LotIndex} */
    const built = { at: new Map(), of: new Map() };
    for (const { keys } of matchPaths(engine, state, path.pattern, {})) fileLots(engine, state, built, String(keys[0]));
    return built;
  }, (built, holder) => fileLots(engine, state, built, holder));
  return [...(index.at.get(place) ?? [])].sort();
}
const LOTS_INDEX = 'rules/place/reach.mjs#lotsAt';

/**
 * 主体此刻够得着的、别人名下的账户（有余额、用途可支配），按账户串升序。只读。
 * @param {ReachEngine} engine @param {object} state @param {string} subject @returns {string[]}
 */
export function othersWithinReach(engine, state, subject) {
  const here = placeOf(engine, state, subject);
  return (here === null ? [] : lotsAt(engine, state, here)).filter((a) => {
    const { holder, purpose } = parseAccount(engine, a);
    return holder !== subject && isSpendable(engine, purpose) && balance(engine, state, a) > 0;
  });
}

/**
 * 本人名下此刻伸手拿得到的账户（有余额、可支配；账户串，按 accountsOf 的次序）：随身的，加上就放在脚下这一处的（inReach）。放在别处的不在内——人不在那儿，动不了它，
 * 也看不见它此刻还剩多少（总纲 G-08；那些只凭记得的，见 social/observer.mjs#holdingsKnown）。
 * 「本人手上有什么可动」全书只此一处取：玩家菜单的账户候选（graspable）与居民拿主意时的手边（atHand）同读它，不各列各的。
 * @param {ReachEngine} engine @param {object} state @param {string} subject @returns {string[]}
 */
export function ownInReach(engine, state, subject) {
  return accountsOf(engine, state, subject).filter((a) => a.balance > 0 && isSpendable(engine, a.purpose) && inReach(engine, state, subject, a.account)).map((a) => a.account);
}

/**
 * 主体此刻能上手的账户（动作的账户候选只此一处取，act/catalog.mjs）：本人拿得到的（ownInReach）在前，后面接同放在这一处、本人有权拿的别人的（othersWithinReach 里过 mayTakeFrom 的）。
 * 能不能真做成某件事（放下、拿起、吃喝、挂单）另由各写者自己的准入核。
 * @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} subject @returns {string[]}
 */
export function graspable(engine, state, subject) {
  return [...ownInReach(engine, state, subject), ...othersWithinReach(engine, state, subject).filter((a) => mayTakeFrom(engine, state, subject, parseAccount(engine, a).holder))];
}

/** 本人此刻是不是在自己住处（住处种类同存放原语 rules.social.stow.homeKinds）。手边、归户、家人碰面同一处判。 @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} id @returns {boolean} */
export function atOwnHome(engine, state, id) {
  const here = placeOf(engine, state, id);
  const { homeKinds } = Object(ruleValue(engine.docData, 'social', 'stow'));
  return here !== null && holdingsOf(engine, state, id).some((e) => e.subject === here && homeKinds.includes(e.kind));
}

/**
 * 拿主意时看得到的货：本人名下伸手拿得到的（ownInReach：随身的与就放在脚下的；本人放在别处的不算，李白 12-13 裁定——人不在那儿看不见也动不了），
 * 加上人在自己住处时那里放着的自家家户的（住处的种类同存放原语 rules.social.stow.homeKinds）：几户合住一处时不动别家的粮（李白 12-01 批）。
 * 别处放着的东西物理上够得着，但不在本人的打算里：路过打水不会顺手吃掉别人家的粮（任务书第 2 条 ①：只感知自己身上与住处）。
 * kernelApi atHand（居民打算与做工取料同一处判）。
 * @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} id @returns {string[]}
 */
export function atHand(engine, state, id) {
  const own = ownInReach(engine, state, id);
  if (!atOwnHome(engine, state, id)) return own;
  return [...own, ...householdAccounts(engine, state, id).filter((a) => withinReach(engine, state, id, a))];
}

/**
 * 本人家户名下有余额、可支配的账户，不论放在哪儿。kernelApi householdAccounts（居民估自家存粮，rules/act/work-mind.mjs）。
 * @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} id @returns {string[]}
 */
export function householdAccounts(engine, state, id) {
  const houses = housesOf(engine, state, id);
  return houses.flatMap((house) => accountsOf(engine, state, house)).filter((a) => a.balance > 0 && isSpendable(engine, a.purpose)).map((a) => a.account);
}

/**
 * 能不能拿别人名下放着的货：物主本人（不走这里）、行动者是物主家户的当家或成员（物主本人是该户成员时同户亦然）、物主以授权类持有边（rules.social.stow.grantKinds）授权给行动者、物主已终止或不是人与组织（残骸、地点名下的遗落物，无主）。其余一律 why_not_yours。
 * 阶段性简化（总纲 1.3.3）：目击、盗窃判定、锁门、官府追责都没建，先在物权上拦住“进邻居家顺手全拿走”；前置依赖：目击与盗窃事件、门锁与进入权、官府追责落地；
 * 退场里程碑：这些落地后撤掉此处的拦截，改回“物理上拿得起”，拿他人之物触发盗窃目击与追责（李白 2026-12-06 批，12-01 L3d 原口径随之恢复）。
 * @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} actor @param {string} holder @returns {boolean}
 */
export function mayTakeFrom(engine, state, actor, holder) {
  // 无主：物主已终止，或物主不是能有所属的主体（人、组织以外的实体，如残骸、地点）——旧身遗下的东西记在残骸名下，谁都不是它的“别人”。
  const ends = Object(ruleValue(engine.docData, 'social', 'endKinds'));
  const owners = ['agent', 'collective'].flatMap((t) => (Array.isArray(ends[t]) ? ends[t] : []));
  const ownerless = terminated(engine, state, holder).ok || !owners.includes(kindOfEntity(engine, state, holder));
  return standingWith(engine, state, actor, holder) || ownerless;
}

/** @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} id */
function housesOf(engine, state, id) {
  const kinds = [HOUSE.head, HOUSE.member].map((k) => String(ruleValue(engine.docData, 'gen', k)));
  return holdingsOf(engine, state, id).filter((e) => kinds.includes(e.kind)).map((e) => e.subject);
}

/** 本人的家户和直接授权方。只投影关系，不查询异地账户或活动。 @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} actor */
export function entitledHolders(engine, state, actor) {
  const kinds = Object(ruleValue(engine.docData, 'social', 'stow')).grantKinds;
  const grants = holdersOf(engine, state, actor).filter((e) => kinds.includes(e.kind)).map((e) => e.holder);
  return { houses: housesOf(engine, state, actor), grants };
}

/**
 * 行动者对 holder 有没有物上的名分：行动者是 holder 这一户的当家或成员（holder 本人是该户成员时同户亦然），或 holder 以授权类持有边（rules.social.stow.grantKinds）授权给了行动者。
 * 「同户、授权」只在这里判：拿对方放着的货（mayTakeFrom，另放行无主之物）与放下后记到对方名下（place/stow.mjs 的 to，无主的不算——东西不能记到死人、残骸、地点名下）同用。
 * @param {Parameters<typeof holdingsOf>[0] & ReachEngine} engine @param {object} state @param {string} actor @param {string} holder @returns {boolean}
 */
export function standingWith(engine, state, actor, holder) {
  const { houses, grants } = entitledHolders(engine, state, actor);
  return grants.includes(holder) || houses.includes(holder) || housesOf(engine, state, holder).some((h) => houses.includes(h));
}
