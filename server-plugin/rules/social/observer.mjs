import { visibleTerms } from '../economy/obligations.mjs';
// 看见什么、记成什么（observer 主观过滤投影的唯一出口、写入侧与读口；总纲 6.1 黄金原语五、阶段三、G-08；李白 12-07 线 6 裁定、12-11 收口三裁定）。
// 此处投影 perceive(谁, 此刻)：本人此刻站着的那一处（trade.mjs#whereOf 的最具体地点）眼前的六样——同处的人、地上放着的货（带真实持有人）、此处取用点各存量现有几件
//   （取用点按 place/resource-field.mjs#drawPointsAt 唯一判法：人在其中的取用设施，加脚下所属的存量单元——站在屋里也看得见这片地上的柴、土还剩多少；与取用写者、菜单候选同一处判，李白 12-12 裁定）、
//   摆着的单（挂单人在不在场；别人当面说的话说完了才听得到，没听完的不在眼前）、眼前谁正在当面议价、这一处是什么设施、集日。纯读、不另设总缓存（各项用到才算，沿用各自的索引与缓存）。全书「站在这里看得见什么」只此一处算，三处用同一份：
//   ① 写知情（observe，都经 knowing.mjs 唯一写者，同一事务）：人一落位（到场，落位通知 onPlaced）就把眼前的记下；动身走开或躺下睡着之前再看一眼（离场通知 onAway，玩家与居民同一条路；内容没变不重写）；
//      昏过去、失了清醒的人不是自己要走，什么也看不了，没有这一眼（离场缘由 AWAY.unable，收口五）。
//      记下的是：此处各取用点的存量（stock 面，主体 = 那个取用点）、挂单人在场的买卖（market 面）、本人与本户放在这儿的货（goods.<持有人> 面）。到了一个聚落的驻地或公开区域，顺带认得那个聚落摆在明处的公共地标与大路
//      （群体先验里本来就知道的不另记）。常住者共知的本聚落公共地标与大路是群体先验（commonKnowledge），按住处派生、不逐人存。
//   ② 给玩家看（sceneView、holdingsKnown、sourcesRecalled 只由 act/catalog.mjs#menuOf 调；要约经 offersKnown 给 economy/offers.mjs#offersInView）：眼前的照现给；别处的只给记得的（上次亲见的数与时刻），不读别处的真值。
//   ③ 居民拿主意：站着的地方照现看的读口（believedEmpty、priceBeliefs、goodsKnown，以及 economy/surplus.mjs、act/mind.mjs、act/work-mind.mjs 里问「眼前有谁、有什么」的地方）都读 perceive。
//      眼前的单哪些作数（对本人摆着、别人摆给大家看的、挂单人在场）只在 offersStanding 一处判：记行情、眼前的行情（marketHere）、比价，与 economy/trade-mind.mjs、act/work-mind.mjs 的应单、买单、开谈、接活、看有人要什么同读它（李白 12-12 裁定）。
// 读口：决策层与视图层只经这里与 knowing.mjs#recall 读主观知情——believedDraws（认为取得到的）、marketBelief（记得的买卖）、knownPlaces（知道的地点）、priceBeliefs（线 7 读口）、goodsKnown（知道的一户存货）。
// 当下可观测（本人此刻站着的地方）照现读；远处只凭记得的，记得的可能已经过时。不认任何地点、物品、资源代号，不分玩家与居民。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimOrNull, templateOf } from '../../kernel/dimensions.mjs';
import { kindOfEntity, matchPaths } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { ASPECT, VIA, keyedAspect, learn, mayKnow, quietMarket, recall, recallAll, recallEvery, witness } from './knowing.mjs';
import { AWAY, registerAwayHandler, registerHandedHandler, registerPlacedHandler } from '../lifecycle/terminate.mjs';
import { needsGrant, placeOf } from '../place/zone.mjs';
import { drawPointsAt, drawnAt, drawsFromHere, heapAvailable } from '../place/resource-field.mjs';
import { deliverable, hearAt, liveIndex, makerPresent, ownOffers } from '../economy/offers.mjs';
import { FAM, accountInputs, accountsOf, balance, isMedium, isSpendable, lotSpot, parseAccount, physicalItemOf, readQty, vocabEntry } from '../economy/ledger.mjs';
import { tradeWindow, whereOf } from '../economy/trade.mjs';
import { governorOf, isSettlementOrg, placesOf, ORG_KIND } from '../polity/govern.mjs';
import { holdingsOf, HOLDING_INPUTS } from './holdings.mjs';
import { ruleValue } from '../load/registry.mjs';
import { stateIndex, stateMemo, WHOLE_STATE } from '../../kernel/memo.mjs';
import { minuteMemo } from '../time_env/calendar.mjs';
import { adjacentByRoad } from '../travel/routes.mjs';
import { supplyOf } from '../body/edible.mjs';
import { homeGoods, householdOf, marketDay, meetAtHome } from '../economy/surplus.mjs';
import { lotsAt } from '../place/reach.mjs';
import { terminated } from '../body/action-capacity.mjs';
import { GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { settleWants } from '../item/wear.mjs';

/** @typedef {import('./knowing.mjs').KnowingEngine & import('../place/resource-field.mjs').StockEngine & import('../economy/surplus.mjs').SurplusEngine} ObserverEngine */
/** @typedef {import('./knowing.mjs').Fact} Fact */

/** @typedef {import('../economy/offers.mjs').Offer} Offer */
/** 地上放着的一批货：哪个账户、谁的、什么用途、哪种资源、几件。 @typedef {Readonly<{account: string, holder: string, purpose: string, resource: string, qty: bigint}>} GroundLot */
/** 此处一个取用点（place）上的一种存量现有几件。 @typedef {Readonly<{place: string, stock: string, product: string, qty: bigint}>} SourceSeen */
/** 摆在这儿、对本人摆着的一张单，与挂单人此刻在不在场。 @typedef {Readonly<{offer: Offer, makerHere: boolean}>} OfferSeen */
/**
 * 此处投影（见文件头）：spot 本人站着的那一处；people 同处的人（不含本人与已终止的，id 升序）；goods 地上放着的实物（一批一行，账户串升序）；
 * sources 此处各取用点（resource-field.mjs#drawPointsAt）各存量现有几件，按取用点、存量排；offers 摆在这儿、对本人摆着的单（公开的、定向给本人的、本人自己挂的，含当面的还价；按序号）——
 * 别人冲本人当面说的话要说完了才听得到（offers.mjs#hearAt），没听完的不在其中，玩家与居民一样；talking 眼前此刻正在当面议价的人（看得见两个人在谈，谈的什么听不见；id 升序）；
 * facility 这一处的设施类型（没有为 null）；marketDay 集日（群体先验，surplus.mjs#marketDay）。
 * @typedef {Readonly<{spot: string, people: readonly string[], goods: readonly GroundLot[], sources: readonly SourceSeen[], offers: readonly OfferSeen[], talking: readonly string[], facility: string | null, marketDay: ReturnType<typeof marketDay>}>} Scene
 */

const INTENDED = 'intendedType';
const SEAT = 'seat';
const PERSON = 'person';
const POS = 'pos';

/** 本人此刻站着的那一处（trade.mjs#whereOf 的第一项：最具体的所在地点；读不到位置为 null）。看存量、看买卖同一处判，不隔墙看祖先地点。 @param {ObserverEngine} engine @param {object} state @param {string} who @returns {string | null} */
export const spotOf = (engine, state, who) => whereOf(engine, state, who)?.[0] ?? null;

/**
 * 本人此刻的此处取用点（站着的那一处够得着的取用点；读不到所在即空）。在不在眼前只此一处问，判法在 place/resource-field.mjs#drawPointsAt（与取用写者、菜单候选同一处）。
 * 居民问「堆就在脚下吗」（act/work-mind.mjs）与本文件的现看、记得的别处同用它。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @returns {readonly string[]}
 */
export function hereDrawn(engine, state, who) {
  const spot = spotOf(engine, state, who);
  return spot === null ? NO_POINTS : drawPointsAt(engine, state, spot);
}
/** @type {readonly string[]} */
const NO_POINTS = Object.freeze([]);

/** 按处索引人：地点 → 此刻站在那儿的人，人 → 他站在哪一处。 @typedef {{at: Map<string, Set<string>>, of: Map<string, string>}} PeopleIndex */

/** 照 state 此刻的位置改好一个实体在索引里的那一项（不是人、没有位置、已不在世界里的不记）。 @param {ObserverEngine} engine @param {object} state @param {PeopleIndex} index @param {string} id @param {string} pattern 实体属性的登记模式 */
function filePerson(engine, state, index, id, pattern) {
  const had = index.of.get(id);
  if (had !== undefined) {
    const there = index.at.get(had);
    there?.delete(id);
    if (there?.size === 0) index.at.delete(had);
    index.of.delete(id);
  }
  const placed = matchPaths(engine, state, pattern, { 0: id, 1: POS }).length > 0;
  const spot = placed && kindOfEntity(engine, state, id) === PERSON ? spotOf(engine, state, id) : null;
  if (spot === null) return;
  index.of.set(id, spot);
  const there = index.at.get(spot);
  if (there) there.add(id); else index.at.set(spot, new Set([id]));
}

/**
 * 此刻站在 place 这一处的人（spotOf 同一处判；含已终止的，由读的一方筛）。按处索引只随实体记录（位置所在）变，增量维护（kernel/memo.mjs#stateIndex）：
 * 一个人挪了位置只改他那一项，不重扫全世界的人；不进存档，可随时由 state 重建。
 * 阶段性简化（总纲 1.3.3）：步行途中的人仍算在起点（与 spotOf、够得着、要约同一个真值）。原因：途中位置状态未建（travel/walk.mjs 到了才写位置）。
 * 退场条件：路网与途中位置落地后 spotOf 自然反映在途状态，本索引不用改。
 * @param {ObserverEngine} engine @param {object} state @param {string} place @returns {ReadonlySet<string>}
 */
function peopleAt(engine, state, place) {
  const pattern = engine.P.created_props(GRAMMAR_TOKENS.wildcard, GRAMMAR_TOKENS.wildcard);
  const index = stateIndex(state, PEOPLE_INDEX, pattern.segs[0], () => {
    /** @type {PeopleIndex} */
    const built = { at: new Map(), of: new Map() };
    for (const { keys } of matchPaths(engine, state, pattern.pattern, { 1: POS })) filePerson(engine, state, built, String(keys[0]), pattern.pattern);
    return built;
  }, (built, id) => filePerson(engine, state, built, id, pattern.pattern));
  return index.at.get(place) ?? NOBODY;
}
const PEOPLE_INDEX = 'rules/social/observer.mjs#peopleAt';
/** @type {ReadonlySet<string>} */
const NOBODY = Object.freeze(new Set());

/** 用到才算、只算一次（perceive 的各项）。 @template T @param {() => T} read @returns {() => T} */
function lazy(read) {
  /** @type {{value: T} | null} */
  let got = null;
  return () => (got ??= { value: read() }).value;
}

/**
 * 此处投影（见文件头与 Scene）：本人此刻站着的那一处眼前的六样；读不到所在为 null。纯读，不写知情库、不另设总缓存：各项用到才算，沿用各自的索引与缓存
 * （人 peopleAt、货 place/reach.mjs#lotsAt、取用点 resource-field.mjs#drawPointsAt 与 drawnAt、单 offers.mjs#liveIndex）。别处一概不读。
 * 阶段性简化（总纲 1.3.3）：人、货、单只看站着的那一处，不隔墙、不分远近明暗，同处即全看得见；取用点另算脚下所属的存量单元（那片地上的散装固体本来就是在这片地上任何一处都取得到的）。
 * 原因：立体格视线、遮蔽与感知距离未建。退场条件：立体格感知管线（perceiveEvent）落地后，各项按视线与距离筛，调用方不用改。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at @returns {Scene | null}
 */
export function perceive(engine, state, who, at) {
  const spot = spotOf(engine, state, who);
  if (spot === null) return null;
  const people = lazy(() => Object.freeze([...peopleAt(engine, state, spot)].filter((id) => id !== who && !terminated(engine, state, id).ok).sort()));
  const goods = lazy(() => goodsAt(engine, state, spot));
  const sources = lazy(() => Object.freeze(drawPointsAt(engine, state, spot).flatMap((place) => drawnAt(engine, state, place).map((d) => Object.freeze({ place, stock: d.stock, product: d.product, qty: heapAvailable(engine, state, place, d) })))));
  // 别人当面说的话（replyTo 非空、不是本人说的）说完了才听得到：没听完的不在眼前（不抢答；应单、还价的预核核的是同一个时刻，offers.mjs#hearAt）。
  const offers = lazy(() => Object.freeze((liveIndex(engine, state, at).byPlace.get(spot) ?? [])
    .filter((o) => o.counterparty === null || o.counterparty === who || o.maker === who)
    .filter((o) => !(o.replyTo !== null && o.maker !== who && hearAt(engine, o) > at))
    .map((o) => Object.freeze({ offer: o, makerHere: makerPresent(engine, state, o) }))));
  // 眼前谁正在当面议价（作数还价的说话人与听话人里此刻就在这一处的）：看得见人在谈，不看谈的内容。
  const talking = lazy(() => {
    const { inTalk } = liveIndex(engine, state, at);
    return Object.freeze(inTalk.size === 0 ? [] : people().filter((id) => inTalk.has(id)));
  });
  const facility = lazy(() => {
    const v = dimOrNull(engine, state, engine.bake.placeTree.kind, spot, INTENDED)?.value;
    return typeof v === 'string' ? v : null;
  });
  const market = lazy(() => marketDay(engine, at));
  return Object.freeze({
    spot,
    get people() { return people(); },
    get goods() { return goods(); },
    get sources() { return sources(); },
    get offers() { return offers(); },
    get talking() { return talking(); },
    get facility() { return facility(); },
    get marketDay() { return market(); },
  });
}

/**
 * 放在 spot 这一处地上的实物（一批一行，账户串升序，不分是谁的）：此处投影 perceive 的 goods 就是它，同一份读法，只是按地点缓存。
 * 它只取决于这一处放着哪些批次与各批的余额，与谁在看、此刻是哪一分钟无关：同屋的几个人各看一眼（到家看存货、拿主意数自己的货）只翻一遍，不各翻各的。
 * 依赖：批次落点（整个 stockLots——谁把货放到这儿、从这儿挪走都算）与读到余额的各持有人的账户（逐个经 also 补记，先记后读）；任一写入即作废重算，不留过期读。
 * 批次属性没登记的世界里没有放着的货（同 place/reach.mjs#lotsAt）。只读，返回的数组与各行都是冻结的。
 * @param {ObserverEngine} engine @param {object} state @param {string} spot @returns {readonly GroundLot[]}
 */
function goodsAt(engine, state, spot) {
  if (!Object.hasOwn(engine.P, 'stockLots')) return NO_GOODS;
  return stateMemo(state, engine, [GOODS_MEMO, spot], (also) => {
    /** @type {Set<string>} */
    const read = new Set();
    return Object.freeze(lotsAt(engine, state, spot).flatMap((account) => {
      const { holder, purpose, resource } = parseAccount(engine, account);
      if (!read.has(holder)) {
        read.add(holder);
        for (const path of accountInputs(holder)) also(path);
      }
      const qty = balance(engine, state, account);
      return qty > 0n && physicalItemOf(engine, resource) !== null ? [Object.freeze({ account, holder, purpose, resource, qty })] : [];
    }));
  }, [[engine.P.stockLots(GRAMMAR_TOKENS.wildcard).segs[0]]]);
}
const GOODS_MEMO = 'rules/social/observer.mjs#goodsAt';
/** @type {readonly GroundLot[]} */
const NO_GOODS = Object.freeze([]);

/**
 * 眼前（seen）别人摆给大家看的单，带挂单人在不在场：不含议价串里当面说的还价（replyTo 非空，是两个人之间的话，不是摆着的买卖；offers.mjs 文件头「还价」）、不含本人自己挂的。
 * 定向给别人的单本人本来就看不见（perceive 已筛）。
 * @param {Scene | null} seen @param {string} who @returns {readonly OfferSeen[]}
 */
const postedByOthers = (seen, who) => (seen?.offers ?? []).filter((x) => x.offer.replyTo === null && x.offer.maker !== who);

/**
 * 摆着的单里作数的：挂单人此刻在场（人不在摊前的单应不了、也不算行情；李白 12-11 收口三裁定 c），而且他这一头此刻交得出（offers.mjs#deliverable：
 * 挂单之后货吃了、用了、放下了，单还摆着，眼下却成不了——这样的单不是供应、也不是求购，白居易 12-13 退修 1）。
 * 「交不交得出」不在这里另判：就是应单写者的预核（offers.mjs#requireAcceptable）、玩家挂单视野标的 makerCannot（offers.mjs#offersInView）与居民应单前的预判用的那一处，
 * 所以居民眼里的行情与玩家菜单的应单候选恒一致——玩家应不了的单，居民也不当它是行情。
 * @param {ObserverEngine} engine @param {object} state @param {readonly OfferSeen[]} posted @returns {Offer[]}
 */
const tended = (engine, state, posted) => posted.filter((x) => x.makerHere && deliverable(engine, state, x.offer)).map((x) => x.offer);

/**
 * 眼前作数的单（李白 12-12 裁定）：本人站着的这一处、对本人摆着（公开的与定向给本人的）、别人摆给大家看的、挂单人此刻在场且交得出的（tended），按序号；读不到所在即空。
 * 「眼前有哪些单算数」全书只此一处判：记行情（observe）、眼前的行情（marketHere）、比价（priceBeliefs），与居民应单、买单、开谈、接活、认钱（economy/trade-mind.mjs、act/work-mind.mjs）同读它，不各筛各的；
 * 给玩家看的是同一份投影（offersKnown），挂单人不在场的照列、另标 makerAway。
 * 同一分钟、同一人只筛一次（居民一回拿主意里要问好几遍；李白 12-10 性能裁定 (b)，依赖与 priceBeliefs 同一套）。「交不交得出」是写者的预核，读到的状态由写者说了算
 * （挂单人的位置、手上的活动、账户、批次落点、持有边、容器里盛着的……），这里不替它列一份会漏的清单：依赖整份状态，任何一处被写即作废重算——
 * 同一分钟里有人挂单、撤单、成交，挂单人挪了位置，或他把货吃了、放下了，下一次问就是新的；一回拿主意中间不写状态，照旧只筛一次。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at @returns {readonly Offer[]}
 */
export function offersStanding(engine, state, who, at) {
  return minuteMemo(engine, state, [STANDING_MEMO, who], at, () => Object.freeze(tended(engine, state, postedByOthers(perceive(engine, state, who, at), who))), WHOLE_STATE);
}
const STANDING_MEMO = 'rules/social/observer.mjs#offersStanding';

/**
 * 眼前别人冲本人当面说、本人已经听完、说话的人还在跟前的话（议价串里定向给本人的还价，按序号；读不到所在即空）：就是此处投影里的那几张（perceive 已筛掉没听完的）。
 * 居民答话（economy/trade-mind.mjs#haggle）只读它；与给玩家看的冲自己来的还价是同一份投影。能不能接、能不能还由写者的预核说了算，这里不筛货够不够（货不够正可以还个少的数）。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at @returns {Offer[]}
 */
export const wordsHeard = (engine, state, who, at) => (perceive(engine, state, who, at)?.offers ?? []).filter((x) => x.makerHere && x.offer.replyTo !== null && x.offer.counterparty === who).map((x) => x.offer);

/**
 * 一批作数的单合成的行情：bids 别人拿交换媒介求购的货与件数，asks 别人要交换媒介卖出的货与件数。
 * @param {ObserverEngine} engine @param {readonly Offer[]} open @returns {{bids: Map<string, bigint>, asks: Map<string, bigint>}}
 */
function marketTally(engine, open) {
  /** @type {Map<string, bigint>} */
  const bids = new Map();
  /** @type {Map<string, bigint>} */
  const asks = new Map();
  for (const o of open) {
    if (!isMedium(engine, o.want.resource)) bids.set(o.want.resource, (bids.get(o.want.resource) ?? 0n) + o.want.qty);
    if (!isMedium(engine, o.give.resource)) asks.set(o.give.resource, (asks.get(o.give.resource) ?? 0n) + o.give.qty);
  }
  return { bids, asks };
}

/**
 * 本人此刻眼前的行情（照现看；记下来的那一份见 marketBelief）：眼前作数的单（offersStanding）合成的求购与卖货件数。居民在市集上看有人要什么（economy/trade-mind.mjs#demandAt）读它，
 * 与 observe 记进知情库 market 面的是同一份。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at @returns {{bids: Map<string, bigint>, asks: Map<string, bigint>}}
 */
export const marketHere = (engine, state, who, at) => marketTally(engine, offersStanding(engine, state, who, at));

/**
 * 眼前的行情记成的知情内容（market 面；与 marketHere 同一份，件数记成串、键按代号排）；眼前一张作数的单都没有为 null。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {Scene} seen @returns {{bids: Record<string, string>, asks: Record<string, string>} | null}
 */
function marketSeen(engine, state, who, seen) {
  const open = tended(engine, state, postedByOthers(seen, who));
  if (open.length === 0) return null;
  const { bids, asks } = marketTally(engine, open);
  const text = (/** @type {Map<string, bigint>} */ m) => Object.fromEntries(byCode(m).map(([k, v]) => [k, String(v)]));
  return { bids: text(bids), asks: text(asks) };
}

/** 一个持有人放在某处的货记成的知情内容：资源 → 用途 → 件数串（一种资源同一用途的几批合计；键按代号排）。 @param {readonly GroundLot[]} goods @param {string} holder @returns {Record<string, Record<string, string>>} */
function goodsText(goods, holder) {
  /** @type {Map<string, Map<string, bigint>>} */
  const sum = new Map();
  for (const g of goods) {
    if (g.holder !== holder) continue;
    /** @type {Map<string, bigint>} */
    const by = sum.get(g.resource) ?? new Map();
    by.set(g.purpose, (by.get(g.purpose) ?? 0n) + g.qty);
    sum.set(g.resource, by);
  }
  return Object.fromEntries(byCode(sum).map(([resource, by]) => [resource, Object.fromEntries(byCode(by).map(([purpose, n]) => [purpose, String(n)]))]));
}

/** 一张表的各项按键的代号排好。 @template V @param {ReadonlyMap<string, V>} m @returns {Array<[string, V]>} */
const byCode = (m) => [...m].sort(([a], [b]) => (a < b ? -1 : 1));

/** 本人关心谁放着的货：本人自己的，和自己家户的（没有家户只有本人）。记货与读货同一处判。 @param {ObserverEngine} engine @param {object} state @param {string} who @returns {string[]} */
function ownHolders(engine, state, who) {
  const { house } = householdOf(engine, state, who);
  return house === null ? [who] : [who, house];
}

/**
 * 把眼前本人与本户放着的货记下（知情库 goods.<持有人> 面，主体 = 这一处；李白 12-11 收口三裁定 b）：有货就记（内容没变不重写，encounter 为真算重温一次）；
 * 一件都没有了，只有原来记着这处有货才改记一次「没有了」，原来记着的就已经是空的不刷新、不重温，任它到时忘掉（与 market 面同一口径，防长局存档膨胀）。别人的货不记。
 * 阶段性简化（总纲 1.3.3）：同处的人、别人放着的货不落知情库。原因：人物行踪、传闻与盗窃目击还没有消费者，记了只涨存档。
 * 退场条件：行踪或传闻的消费者落地后，直接从同一个 perceive 落盘（people、goods 都已在投影里）。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {Scene} seen @param {number} at @param {boolean} encounter @param {unknown} tx
 */
function noteGoods(engine, state, who, seen, at, encounter, tx) {
  for (const holder of ownHolders(engine, state, who)) {
    const aspect = keyedAspect(ASPECT.goods, holder);
    const v = goodsText(seen.goods, holder);
    if (Object.keys(v).length > 0) { witness(engine, state, who, seen.spot, aspect, v, at, VIA.saw, encounter, tx); continue; }
    const had = recall(engine, state, who, seen.spot, aspect, at);
    if (had !== null && Object.keys(Object(had.v)).length > 0) witness(engine, state, who, seen.spot, aspect, v, at, VIA.saw, false, tx);
  }
  settleWants(Object(engine), state, who, tx);
}

/**
 * 本人看一眼眼前自己与自家放着的货并记下（observe 记货的那一半，算重温一次）。在家碰面时看的就是这一眼（economy/surplus.mjs#meetAtHome：到家、离家、开局安置好之后）。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at @param {unknown} tx
 */
export function seeGoods(engine, state, who, at, tx) {
  const seen = perceive(engine, state, who, at);
  if (seen !== null) noteGoods(engine, state, who, seen, at, true, tx);
}

/**
 * 本人看一眼此刻站着的那一处，把眼前的（perceive）记进知情库（见文件头 ①）：此处各取用点各存量还剩几件（一个取用点一条，主体 = 那个取用点）、挂单人在场且交得出的买卖（tended）、本人与本户放在这儿的货；
 * encounter 为真（刚到场）时内容没变也算重温一次（knowing.mjs#witness）。
 * 取用点按唯一判法（resource-field.mjs#drawPointsAt）：人在镇上某间屋里，脚下这片镇地面的柴、土看得见、也取得到（李白 12-12 裁定，取代 12-08「屋里看不到镇地面存量」的口径）；隔着路的井不在眼前。
 * 人在某个聚落的驻地或公开区域时，另记下该聚落的公共地标与大路（seeTown）。
 * 内容没变不重写；此处原来记着有买卖、现在一张都没有了，记一次“没有了”（原来就记着没有的不刷新）。没有知情库的实体（组织、物品）不看。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at @param {boolean} encounter @param {unknown} tx
 */
export function observe(engine, state, who, at, encounter, tx) {
  if (!mayKnow(engine, state, who)) return;
  const seen = perceive(engine, state, who, at);
  if (seen === null) return;
  const { spot } = seen;
  for (const place of new Set(seen.sources.map((s) => s.place))) {
    witness(engine, state, who, place, ASPECT.stock, Object.fromEntries(seen.sources.filter((s) => s.place === place).map((s) => [s.stock, String(s.qty)])), at, VIA.saw, encounter, tx);
  }
  seeTown(engine, state, who, spot, at, encounter, tx);
  noteGoods(engine, state, who, seen, at, encounter, tx);
  const market = marketSeen(engine, state, who, seen);
  if (market !== null) { witness(engine, state, who, spot, ASPECT.market, market, at, VIA.saw, encounter, tx); return; }
  // 一张都没有了：只有原来记着这处有挂单，才改记一次「没有了」；原来记着的就已经是空的，不刷新、不重温，任它到时忘掉（李白 12-07 裁定 3a）。
  const had = recall(engine, state, who, spot, ASPECT.market, at);
  if (had !== null && !quietMarket(had.v)) witness(engine, state, who, spot, ASPECT.market, { bids: {}, asks: {} }, at, VIA.saw, false, tx);
}

/**
 * 走到了就看得见：人在某聚落的公开处（commonOf 里的地点或其内部）时，把那个聚落摆在明处的公共地标、驻地与大路方向记进本人知情库（VIA.saw，同样会淡忘）。
 * 口径与常住者的群体先验同一个 commonOf；本人群体先验里已经有的不重复记（常住者在本聚落一条都不写）。邻镇的集市（surplus.mjs#postOf）是它的公共地标之一，到了才认得（亮圳 12-07 a 项方案一）。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {string} spot @param {number} at @param {boolean} encounter @param {unknown} tx
 */
function seeTown(engine, state, who, spot, at, encounter, tx) {
  const town = governorOf(engine, state, spot);
  if (town === null || !isSettlementOrg(engine, state, town.org)) return;
  const common = commonOf(engine, state, town.org);
  if (!(whereOf(engine, state, who) ?? []).some((p) => common.includes(p))) return;
  const own = commonKnowledge(engine, state, who);
  for (const place of common) if (!own.includes(place)) witness(engine, state, who, place, ASPECT.place, true, at, VIA.saw, encounter, tx);
}

/**
 * 落位通知（systems.knowing.placed，kinds person）：人到了一处，看见那里（observe，算到场重温）；到的是自己住处，与在家的家人碰面（economy/surplus.mjs#meetAtHome）。
 * @param {ObserverEngine} engine @param {object} state @param {string} subjectId @param {unknown} tx
 */
export function onPlaced(engine, state, subjectId, tx) {
  const at = clockMinute(engine, state);
  observe(engine, state, subjectId, at, true, tx);
  meetAtHome(engine, state, subjectId, at, false, tx);
}

/** 落位通知函数的登记项（social 域 manifest 收齐）。 */
export const ON_PLACED = registerPlacedHandler('rules/social/observer.mjs#onPlaced', onPlaced);

/**
 * 离场通知（lifecycle/terminate.mjs#notifyAway：travel/walk.mjs 启程、status/sleep.mjs 入睡的那一刻，同一事务）：人动身走开或睡着之前再看一眼站着的那一处（observe，不算重温；内容没变不重写）。
 * 之后那里再变，他没看见，记着的仍是这一眼。玩家与居民同一条路（原语里调，不认是谁在动；原来只有居民的决策层在出门前看，玩家走开不记）。
 * 只有本人自己动身、躺下（缘由 AWAY.leaving）才有这一眼：昏过去、失了清醒的人（AWAY.unable）不是自己要走，什么也看不了，不替他看、不记。
 * @param {ObserverEngine} engine @param {object} state @param {string} subjectId @param {unknown} tx @param {string} cause 离场的缘由（lifecycle/terminate.mjs#AWAY）
 */
export function onAway(engine, state, subjectId, tx, cause) {
  if (cause !== AWAY.leaving) return;
  observe(engine, state, subjectId, clockMinute(engine, state), false, tx);
}

/** 离场通知函数的登记项（social 域 manifest 的 awayHandlers 收齐）。 */
export const ON_AWAY = registerAwayHandler('rules/social/observer.mjs#onAway', onAway);

/**
 * 交货通知（lifecycle/terminate.mjs#notifyHanded：place/stow.mjs 把货放下、记到别人名下的那一笔写入里，同一事务）：giver 把东西交给自己这一户放下了，
 * 此刻同在这一处的家里人当面看见有东西拿回来了——各自忘掉对这一处的扑空（李白 12-05 裁定：只限在场的人，不隔空清）。
 * 在货真正落户的这一笔里清，不在动手放之前清：放到一半被打断、货没落户的不清。玩家与居民同一条路（原语里调）。交给的不是自己这一户的不做。
 * @param {ObserverEngine} engine @param {object} state @param {{giver: string, owner: string}} handed @param {unknown} tx
 */
export function onHanded(engine, state, { giver, owner }, tx) {
  const { house, members } = householdOf(engine, state, giver);
  if (house === null || String(house) !== owner) return;
  const at = clockMinute(engine, state);
  const sight = perceive(engine, state, giver, at);
  if (sight === null) return;
  const place = placeOf(engine, state, giver);
  if (place === null) return;
  for (const m of members) {
    if (m === giver || !sight.people.includes(m) || !mayKnow(engine, state, m)) continue;
    const f = recall(engine, state, m, place, ASPECT.tries, at);
    if (f === null || !Object.values(Object(f.v)).some((seen) => Object(seen).stuck !== undefined)) continue;
    const v = Object.fromEntries(Object.entries(Object(f.v)).map(([need, seen]) => [need, Object.fromEntries(Object.entries(Object(seen)).filter(([k]) => k !== 'stuck'))]));
    learn(engine, state, m, place, ASPECT.tries, { ...f, v }, tx);
  }
}

/** 交货通知函数的登记项（social 域 manifest 的 handedHandlers 收齐）。 */
export const ON_HANDED = registerHandedHandler('rules/social/observer.mjs#onHanded', onHanded);

/**
 * 一处是不是常住者都知道的公共地标：不要许可就能进（读不到进入权的不算要许可），且是取用点或有设施类型。
 * @param {ObserverEngine} engine @param {object} state @param {string} place @returns {boolean}
 */
function landmark(engine, state, place) {
  if (needsGrant(engine, state, place) === true) return false;
  return drawnAt(engine, state, place).length > 0 || dimOrNull(engine, state, engine.bake.placeTree.kind, place, INTENDED) !== null;
}

/** 一个聚落常住者共知的地点：本聚落公共地标、驻地、大路直通的邻近聚落驻地（大路方向）。统治边没变就不重算。 @param {ObserverEngine} engine @param {object} state @param {string} org @returns {readonly string[]} */
function commonOf(engine, state, org) {
  return stateMemo(state, engine, [COMMON_MEMO, org], () => {
    const seat = dimOrNull(engine, state, ORG_KIND, org, SEAT)?.value;
    const roads = typeof seat === 'string' ? [seat, ...adjacentByRoad(engine, seat)] : [];
    return Object.freeze([...new Set([...placesOf(engine, state, org).filter((p) => landmark(engine, state, p)), ...roads])].sort());
  }, HOLDING_INPUTS);
}
const COMMON_MEMO = 'rules/social/observer.mjs#commonOf';

/**
 * 群体先验（总纲 6.1 黄金原语五四域之“群体先验”；亮圳 12-07 a 项方案一）：常住某处（住处持有边，rules.social.stow.homeKinds）的人本来就知道自己的住处、
 * 那个聚落的公共地标（取用点与各类公共设施，含驻地与市集）、以及大路直通的邻近聚落驻地。只知道“有这么个地方、那里接着什么”，不知道此刻剩多少、谁在卖什么（动态状态须亲见或听说）。
 * 玩家化身与开局居民同一条规则（化身的落脚处即住处）。按住处派生、不逐人存进知情库。
 * 阶段性简化（总纲 1.3.3）：群体先验不随个人遗忘、不随岁月淡忘；原因：群体公共知情 publicKnowing 的固定槽位滑动窗口未建；退场条件：publicKnowing 落地后改读它（含淡忘）。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @returns {readonly string[]}
 */
export function commonKnowledge(engine, state, who) {
  // 只取决于持有边（住处、统治边）与只读的地点数据：持有边没变就不重算。
  return stateMemo(state, engine, [COMMON_KNOWLEDGE_MEMO, who], () => {
    const { homeKinds } = Object(ruleValue(engine.docData, 'social', 'stow'));
    const homes = holdingsOf(engine, state, who).filter((e) => homeKinds.includes(e.kind)).map((e) => e.subject).filter((p) => engine.bake.placeTree.parentOf.has(p));
    return Object.freeze([...new Set(homes.flatMap((home) => {
      const town = governorOf(engine, state, home);
      return town === null ? [home] : [home, ...commonOf(engine, state, town.org)];
    }))].sort());
  }, HOLDING_INPUTS);
}
const COMMON_KNOWLEDGE_MEMO = 'rules/social/observer.mjs#commonKnowledge';

/**
 * 本人认为这处的这种存量已经取空：它是本人此刻的此处取用点之一的照现看；别处是亲见或听说是 0 件、而且还记得。不知道的不算空（不知道就去看）。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {string} place @param {string} stock @param {number} at @returns {boolean}
 */
export function believedEmpty(engine, state, who, place, stock, at) {
  // 就在眼前的取用点照现看（当下可观测：perceive 眼前的取用点余量，与 observe 记下的同一个数；在不在眼前按唯一判法，resource-field.mjs#drawsFromHere）。
  const spot = spotOf(engine, state, who);
  if (spot !== null && drawsFromHere(engine, state, spot, place)) {
    const s = perceive(engine, state, who, at)?.sources.find((x) => x.place === place && x.stock === stock);
    return s !== undefined && s.qty < 1n;
  }
  const f = recall(engine, state, who, place, ASPECT.stock, at);
  const v = f === null ? undefined : Object(f.v)[stock];
  return v !== undefined && readQty(v, `knowing.${who}.${place}.stock`) < 1n;
}

/**
 * 本人认为这处取得到的（drawnAt 去掉认为已取空的）。决策层算去处、白取品、原料堆都读它；站在那儿的照现读（observe 刚记过）。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {string} place @param {number} at @returns {ReturnType<typeof drawnAt>}
 */
export const believedDraws = (engine, state, who, place, at) => drawnAt(engine, state, place).filter((d) => !believedEmpty(engine, state, who, place, d.stock, at));

/**
 * 本人记得的 place 上别人挂着的买卖（{bids, asks}：资源 → 件数）；没记着或已忘为 null。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {string} place @param {number} at @returns {{bids: Map<string, bigint>, asks: Map<string, bigint>, at: number} | null}
 */
export function marketBelief(engine, state, who, place, at) {
  const f = recall(engine, state, who, place, ASPECT.market, at);
  if (f === null) return null;
  const v = Object(f.v);
  const map = (/** @type {Record<string, string>} */ m) => new Map(Object.entries(Object(m)).map(([k, q]) => [k, readQty(q, `knowing.${who}.${place}.market`)]));
  return { bids: map(v.bids), asks: map(v.asks), at: f.at };
}

/**
 * 本人知道的地点（群体先验 commonKnowledge，加还记得任何一面的主体里是地点的），按代号排。菜单可见集、目的地与开局先验同一口径。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at @returns {readonly string[]}
 */
export function knownPlaces(engine, state, who, at) {
  // 只取决于持有边（群体先验）与本人知情库：此刻共用一格（time_env/calendar.mjs#minuteMemo）。
  return minuteMemo(engine, state, [KNOWN_PLACES_MEMO, who], at, () => {
    const tree = engine.bake.placeTree;
    return Object.freeze([...new Set([...commonKnowledge(engine, state, who), ...recallEvery(engine, state, who, at).map((x) => x.subject).filter((s) => tree.parentOf.has(s))])].sort());
  }, [...HOLDING_INPUTS, [KNOWING, who]]);
}
const KNOWN_PLACES_MEMO = 'rules/social/observer.mjs#knownPlaces';
const KNOWING = 'knowing';

/** 按每件价（price ÷ qty）比，交叉相乘。 @param {{qty: bigint, price: bigint}} a @param {{qty: bigint, price: bigint}} b */
const unitCmp = (a, b) => {
  const x = a.price * b.qty;
  const y = b.price * a.qty;
  return x < y ? -1 : x > y ? 1 : 0;
};

/**
 * 比价读口（线 7 双边议价契约 F:/dnd-tmp/priceBeliefs-contract.md；李白 12-07 方案 A ③）。只读、只给事实，不做任何价格计算。
 * trades：本人亲历、在成交观测窗口内（rules.valuation.tradeWindowMinutes）、还记得的真实成交（读本人知情库的 trade.* 面），按时刻、序号由近到远；
 * asks / bids：本人此刻所在处、此刻作数、公开或定向给本人、不是本人挂的、挂单人此刻还在场（offers.mjs#makerPresent；人不在摊前的单不算眼前的价，李白 12-11 裁定 r6）且交得出（tended：货已不在手上的单不是眼前的价）的卖单 / 求购单（当下可观测），asks 每件要价从低到高、bids 从高到低，平手按序号。
 * 被拒、被还价覆盖（countered）、撤销、过期的出价都不是 open，一律不收；议价串里对方当面说的还价（replyTo 非空）也不收（李白 12-07 裁定 ③：只在本串里用，绝不进跨交易的参照）。没有依据三项都是空数组。
 * 生产调用者：economy/trade-mind.mjs（参照价、卖方保留价与开价、亲历成交）。原线 6 的 1.3.3 阶段性简化（冻结契约、暂无调用者）随线 7 双边议价接上而退场。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {string} resource @param {string} medium @param {number} at
 */
export function priceBeliefs(engine, state, who, resource, medium, at) {
  kindOfEntity(engine, state, who);
  vocabEntry(engine, FAM.resource, resource);
  vocabEntry(engine, FAM.resource, medium);
  if (resource === medium) throw new KernelError('E-EFF-PARAM', {}, `priceBeliefs: resource and medium are both ${resource}`);
  // 同一分钟、同一人、同一对（货, 钱种）只算一次（李白 12-10 性能裁定 (b)）。眼前的单作不作数要问写者的预核（tended），依赖同 offersStanding：整份状态，
  // 任何一处被写即作废重算（minuteMemo 的依赖），不会读到脏值——挂单人同一分钟里挪了位置、把货吃了放下了（账簿没变）也一样。
  return minuteMemo(engine, state, [PRICE_MEMO, who, resource, medium], at, () => {
    const trades = tradesRecalled(engine, state, who, at).flatMap((v) => {
      const legs = v.legs;
      const goods = legs.find((l) => l.resource === resource);
      const money = legs.find((l) => l.resource === medium);
      if (goods === undefined || money === undefined) return [];
      return [Object.freeze({ seq: Number(v.seq), atMinute: Number(v.atMinute), place: String(v.place), qty: readQty(goods.qty, 'trade'), price: readQty(money.qty, 'trade'), side: goods.giver === who ? 'sold' : 'bought' })];
    }).sort((a, b) => b.atMinute - a.atMinute || b.seq - a.seq);
    // 眼前作数的单：就是 offersStanding 那一份（同一处判、同一格缓存），不另筛一遍。
    const here = offersStanding(engine, state, who, at);
    const asks = here.filter((o) => o.give.resource === resource && o.want.resource === medium)
      .map((o) => ({ offer: o.id, place: String(o.place), qty: o.give.qty, price: o.want.qty, expiresAtMinute: o.expiresAtMinute, seq: o.seq }))
      .sort((a, b) => unitCmp(a, b) || a.seq - b.seq);
    const bids = here.filter((o) => o.give.resource === medium && o.want.resource === resource)
      .map((o) => ({ offer: o.id, place: String(o.place), qty: o.want.qty, price: o.give.qty, expiresAtMinute: o.expiresAtMinute, seq: o.seq }))
      .sort((a, b) => unitCmp(b, a) || a.seq - b.seq);
    const strip = (/** @type {{offer: string, place: string, qty: bigint, price: bigint, expiresAtMinute: number | null, seq: number}} */ x) => Object.freeze({ offer: x.offer, place: x.place, qty: x.qty, price: x.price, expiresAtMinute: x.expiresAtMinute });
    return Object.freeze({ trades: Object.freeze(trades), asks: Object.freeze(asks.map(strip)), bids: Object.freeze(bids.map(strip)) });
  }, WHOLE_STATE);
}
const PRICE_MEMO = 'rules/social/observer.mjs#priceBeliefs';

/**
 * 本人还记得、在成交观测窗口内的亲历成交（知情库 trade.* 面原样，腿的件数仍是串）。只读；本人知情库没变、同一分钟只读一次（priceBeliefs 一次拿主意里按货、按钱种要读很多回）。
 * priceBeliefs 与「本人在某处成交过没有」（economy/trade-mind.mjs#tradedAt）同读这一处。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at
 * @returns {ReadonlyArray<{seq: unknown, atMinute: number, place: unknown, legs: ReadonlyArray<{giver: string, resource: string, qty: string}>}>}
 */
export function tradesRecalled(engine, state, who, at) {
  return minuteMemo(engine, state, [TRADE_FACTS_MEMO, who], at, () => {
    const from = at - tradeWindow(engine);
    return Object.freeze(recallEvery(engine, state, who, at).filter((x) => x.aspect.startsWith(`${ASPECT.trade}.`)).flatMap(({ fact }) => {
      const v = Object(fact.v);
      if (v.atMinute <= from) return [];
      return [Object.freeze({ seq: v.seq, atMinute: Number(v.atMinute), place: v.place, legs: Object.freeze(Array.from(Object(v.legs), (l) => ({ giver: String(Object(l).giver), resource: String(Object(l).resource), qty: String(Object(l).qty) }))) })];
    }));
  }, [[KNOWING, who]]);
}
const TRADE_FACTS_MEMO = 'rules/social/observer.mjs#tradesRecalled';

/** 记得一处能补某条需要的东西。 @typedef {{item: string, won: number, lost: number, stuck?: number}} Memory */
/** 记得的地方：地点 → 需要 → Memory。 @typedef {Record<string, Record<string, Memory>>} Known */

/** 一件取用产物能不能补这条需要（物种供给，edible.mjs#supplyOf）。记得哪儿能补什么与决策层同用这一处。 @param {ObserverEngine} engine @param {object} state @param {string} id @param {string} product @param {string} need @returns {boolean} */
export function supplies(engine, state, id, product, need) {
  const item = physicalItemOf(engine, product);
  if (item === null) return false;
  return supplyOf(engine, state, id, item, Number(dim(engine, state, kindOfEntity(engine, state, item), item, 'massKg').value)).has(need);
}

/** 常住处（homePlace 缺省即 null：无家可归者不当作出错）。 @param {ObserverEngine} engine @param {object} state @param {string} id @returns {string | null} */
export function homePlaceOf(engine, state, id) {
  const v = dimOrNull(engine, state, kindOfEntity(engine, state, id), id, 'homePlace')?.value;
  return v === undefined || v === null ? null : String(v);
}

/** 知情库里记着的 tries 面还原成需要 → 成败（逐项转型，不强转）。 @param {unknown} v @returns {Record<string, Memory>} */
export const memoriesOf = (v) => Object.fromEntries(Object.entries(Object(v)).map(([need, raw]) => {
  const m = Object(raw);
  return [need, { item: String(m.item), won: Number(m.won), lost: Number(m.lost), ...(m.stuck === undefined ? {} : { stuck: Number(m.stuck) }) }];
}));

/**
 * 本人记得的各地点能补哪些需要：群体先验里本聚落取用点取得出的东西能补的需要（都还没试过，tapsKnown），叠上知情库各地点的 tries 面（亲历的成败，还记得的）。
 * @param {ObserverEngine} engine @param {object} state @param {string} id @param {number} at @returns {Known}
 */
export function knownSupplies(engine, state, id, at) {
  /** @type {Known} */
  const known = { ...tapsKnown(engine, state, id), ...homeKnown(engine, state, id, at) };
  for (const { subject, fact } of recallAll(engine, state, id, ASPECT.tries, at)) known[subject] = { ...known[subject], ...memoriesOf(fact.v) };
  return known;
}

/**
 * 自己住处放着的东西能补哪些需要（都还没试过）：本人名下、本人此刻知道的（holdingsKnown：随身的自知，脚下的现看，放在别处的只凭上次亲见还记得的），
 * 加上本人知道的家里放着的（economy/surplus.mjs#homeGoods：在家现看，否则离家前看见的）。两半都不读别处的真值（总纲 G-08；白居易 12-13 退修 2）：
 * 人在外头时，家里的货被拿光、吃光，没看见就还照记得的想；不记得的就是不知道，不去翻账本。
 * @param {ObserverEngine} engine @param {object} state @param {string} id @param {number} at @returns {Known}
 */
export function homeKnown(engine, state, id, at) {
  // 精确依赖：本人的账户、批次落点与实体（随身的、脚下的、在不在家）、持有边、本人知情库（记得的别处与家里），家户的账户与批次落点（在家时现看）。
  // 脚下的货经 perceive 的 goods 读（goodsAt 按地点缓存）：这里只取其中本人与本户的行，两者的账户与落点都已在依赖里。
  return minuteMemo(engine, state, [HOME_MEMO, id], at, (also) => {
    const house = householdOf(engine, state, id).house;
    if (house !== null) for (const path of goodsInputs(engine, house)) also(path);
    return Object.freeze(buildHomeKnown(engine, state, id, at));
  }, [...HOLDING_INPUTS, ...goodsInputs(engine, id), ['created', id], ['knowing', id]]);
}
const HOME_MEMO = 'rules/social/observer.mjs#homeKnown';

/** homeKnown 的取值（不缓存）。 @param {ObserverEngine} engine @param {object} state @param {string} id @param {number} at @returns {Known} */
function buildHomeKnown(engine, state, id, at) {
  const home = homePlaceOf(engine, state, id);
  if (home === null) return {};
  const resources = [...new Set([...holdingsKnown(engine, state, id, at).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose)).map((a) => a.resource), ...Object.keys(homeGoods(engine, state, id, at) ?? {})])].sort();
  /** @type {Record<string, Memory>} */
  const here = {};
  for (const r of engine.needs.rows) {
    const hit = resources.find((resource) => supplies(engine, state, id, resource, r.id));
    if (hit !== undefined) here[r.id] = { item: String(physicalItemOf(engine, hit)), won: 0, lost: 0 };
  }
  return Object.keys(here).length === 0 ? {} : { [home]: here };
}

/**
 * 常住者共知的取用点（observer.mjs#commonKnowledge 里接着存量的地点）上取得出的东西各能补本人哪些需要（都还没试过）。按住处与统治边派生、不逐人存。
 * 【客观初始锚点】常住的人本来就知道村里的水源；拆除条件：建成探索与传闻，开局记忆改由真实经历得来。
 * @param {ObserverEngine} engine @param {object} state @param {string} id @returns {Known}
 */
function tapsKnown(engine, state, id) {
  return stateMemo(state, engine, [TAPS_MEMO, id], () => {
    const needs = engine.needs.rows.map((r) => r.id);
    /** @type {Known} */
    const known = {};
    for (const place of commonKnowledge(engine, state, id)) {
      const resources = drawnAt(engine, state, place).map((d) => d.product);
      for (const need of needs) {
        const hit = resources.find((resource) => supplies(engine, state, id, resource, need));
        if (hit !== undefined) known[place] = { ...known[place], [need]: { item: String(physicalItemOf(engine, hit)), won: 0, lost: 0 } };
      }
    }
    return Object.freeze(known);
  }, HOLDING_INPUTS);
}
const TAPS_MEMO = 'rules/social/observer.mjs#tapsKnown';

/** 读一个持有人放着的货（goodsKnown 眼前那一半）所依的状态路径：他的账户（余额）与批次属性（落点）。缓存了它的调用方经 also 登记。 @param {ObserverEngine} engine @param {string} holder @returns {ReadonlyArray<ReadonlyArray<string>>} */
export const goodsInputs = (engine, holder) => [...accountInputs(holder), [engine.P.stockLots(holder).segs[0], holder]];

/**
 * 本人此刻知道的 holder（本人或自己家户）放着的、可支配的货（资源 → 件数串，按资源排）：站着的这一处照现看（perceive 地上的货），别处是上次亲见或听家里人说、还记得的
 * （知情库 goods.<持有人> 面，各处合计）；眼前没有、也什么都不记得为 null（不知道，不当作没有）。
 * 自家存货同别的知情一样会忘（李白 12-11 收口三裁定 b：不豁免遗忘；常回家的人每次到家重温，自然记得久）。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {string} holder @param {number} at @returns {Record<string, string> | null}
 */
export function goodsKnown(engine, state, who, holder, at) {
  const seen = perceive(engine, state, who, at);
  /** @type {Map<string, bigint>} */
  const sum = new Map();
  const add = (/** @type {string} */ resource, /** @type {string} */ purpose, /** @type {bigint} */ qty) => {
    if (isSpendable(engine, purpose)) sum.set(resource, (sum.get(resource) ?? 0n) + qty);
  };
  const lying = (seen?.goods ?? []).filter((g) => g.holder === holder);
  for (const g of lying) add(g.resource, g.purpose, g.qty);
  const recalled = goodsRecalled(engine, state, who, holder, at, seen?.spot ?? null);
  for (const { rows } of recalled) for (const r of rows) add(r.resource, r.purpose, r.qty);
  return lying.length > 0 || recalled.length > 0 ? Object.fromEntries(byCode(sum).map(([resource, n]) => [resource, String(n)])) : null;
}

/**
 * 本人此刻知道的、自己与自家（ownHolders）放在 place 这一处的可支配的货（资源 → 件数）：人就站在那一处照现看（perceive 地上的货），否则是上次亲见或听家里人说、还记得的
 * （知情库 goods.<持有人> 面里这一处的那一条）；什么都不记得即空表。不读那一处此刻的真值：人走后被拿走、吃掉的，没看见就还照记得的算。
 * 人在外头、想回住处取货之前据此核「家里是不是真有拿得到的」（act/mind.mjs#sellTrip）；与 goodsKnown 同一份读法，只是不把各处合在一起。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {string} place @param {number} at @returns {ReadonlyMap<string, bigint>}
 */
export function goodsKnownAt(engine, state, who, place, at) {
  const seen = perceive(engine, state, who, at);
  /** @type {Map<string, bigint>} */
  const sum = new Map();
  const add = (/** @type {string} */ resource, /** @type {string} */ purpose, /** @type {bigint} */ qty) => {
    if (isSpendable(engine, purpose)) sum.set(resource, (sum.get(resource) ?? 0n) + qty);
  };
  for (const holder of ownHolders(engine, state, who)) {
    if (seen?.spot === place) {
      for (const g of seen.goods) if (g.holder === holder) add(g.resource, g.purpose, g.qty);
      continue;
    }
    for (const x of goodsRecalled(engine, state, who, holder, at, seen?.spot ?? null)) if (x.place === place) for (const r of x.rows) add(r.resource, r.purpose, r.qty);
  }
  return sum;
}

/**
 * 本人记得的 holder 放在别处（除 except 这一处外）的货：一处一条（按地点代号排），带上次看见的时刻与那里的各行（一种资源一个用途一行，按代号排）；记着那一处已经没有了的，各行为空。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {string} holder @param {number} at @param {string | null} except
 * @returns {Array<{place: string, seenAt: number, rows: Array<{resource: string, purpose: string, qty: bigint}>}>}
 */
function goodsRecalled(engine, state, who, holder, at, except) {
  return recallAll(engine, state, who, keyedAspect(ASPECT.goods, holder), at).filter((x) => x.subject !== except).map(({ subject, fact }) => ({
    place: subject,
    seenAt: fact.at,
    rows: Object.keys(Object(fact.v)).sort().flatMap((resource) => Object.keys(Object(Object(fact.v)[resource])).sort()
      .map((purpose) => ({ resource, purpose, qty: readQty(Object(Object(fact.v)[resource])[purpose], `knowing.${who}.${subject}.goods`) }))),
  }));
}

/**
 * 本人名下的账户，按本人此刻知道的（李白 12-11 收口三裁定 d；玩家界面的「身上」act/catalog.mjs#menuOf 与居民的自知 economy/surplus.mjs#holdingsText 同读这一处，李白 12-13 裁定）：随身的与不是实物的（没有落点）是自知，照现读；
 * 放在脚下的眼前看得见，照现读（perceive 地上的货里本人的那几批）；放在别处的只凭上次亲见记得的（知情库 goods.<本人> 面：一处一种资源一个用途合成一行，带看见的时刻）——
 * 本人走后那里的变化没看见就不反映，忘了就不列。put 为真即放着的（place 是所在地点），seenAt 为 null 即此刻现看。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at @returns {ReadonlyArray<Holding>}
 */
export function holdingsKnown(engine, state, who, at) {
  const seen = perceive(engine, state, who, at);
  const spot = seen?.spot ?? null;
  // 脚下自己放着的货：名下真有落了地的批次才去看地上（此处投影的 goods）。名下全是随身的（开局的居民多半如此）就不必把一屋子别人的货翻一遍——结果一样，只是不白看。
  /** @type {Map<string, GroundLot> | null} */
  let lying = null;
  const lyingOf = () => (lying ??= new Map((seen?.goods ?? []).filter((g) => g.holder === who).map((g) => [g.account, g])));
  /** @type {Holding[]} */
  const known = [];
  for (const a of accountsOf(engine, state, who)) {
    if (lotSpot(engine, state, a.account) === null) {
      known.push(Object.freeze({ resource: a.resource, purpose: a.purpose, balance: a.balance, put: false, place: null, seenAt: null }));
      continue;
    }
    const g = lyingOf().get(a.account);
    if (g !== undefined) known.push(Object.freeze({ resource: g.resource, purpose: g.purpose, balance: g.qty, put: true, place: spot, seenAt: null }));
  }
  for (const { place, seenAt, rows } of goodsRecalled(engine, state, who, who, at, spot)) {
    for (const r of rows) known.push(Object.freeze({ resource: r.resource, purpose: r.purpose, balance: r.qty, put: true, place, seenAt }));
  }
  return Object.freeze(known);
}
/** 本人名下的一行（见 holdingsKnown）。 @typedef {Readonly<{resource: string, purpose: string, balance: bigint, put: boolean, place: string | null, seenAt: number | null}>} Holding */

/**
 * 本人此刻知道的、对本人摆着的要约（按序号）：眼前的（perceive 摆在这儿的单，带挂单人在不在场），加本人自己挂在别处、还作数的（自知：自己挂的单自己知道，offers.mjs#ownOffers）。
 * 别处别人的单看不见（G-08）。菜单候选（act/catalog.mjs 的记录来源 tradeOffer）与视图（economy/offers.mjs#offersInView）同用这一处。
 * @param {ObserverEngine} engine @param {object} state @param {string | null} who @param {number} at @returns {OfferSeen[]}
 */
export function offersKnown(engine, state, who, at) {
  if (who === null) return [];
  const here = perceive(engine, state, who, at)?.offers ?? [];
  const shown = new Set(here.map((x) => x.offer.id));
  const mine = ownOffers(engine, state, who, at).filter((o) => !shown.has(o.id)).map((o) => Object.freeze({ offer: o, makerHere: makerPresent(engine, state, o) }));
  return [...here, ...mine].sort((a, b) => a.offer.seq - b.offer.seq);
}

/**
 * 眼前（给玩家的视图；总纲 G-08、8.5.1；只由 act/catalog.mjs#menuOf 调）：此处投影 perceive 的同一份，换成线上形状——people 同处的人（id、种类、模板）；
 * goods 地上的实物按（资源，是不是本人的）合计，不出别人的归属代号（李白 12-11 收口三裁定 c）；sources 此处各取用点（place：人在其中的取用设施、脚下所属的存量单元）各存量现有几件；facility 这一处的设施类型；
 * marketDay 集日（open 此刻在不在集上，opensIn 离下一次开集几分钟（在集上为 null），closesIn 离散场几分钟（不在集上为 null））。件数都是十进制串。读不到所在为 null。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at
 */
export function sceneView(engine, state, who, at) {
  const seen = perceive(engine, state, who, at);
  if (seen === null) return null;
  /** @type {Map<string, bigint>} */
  const mine = new Map();
  /** @type {Map<string, bigint>} */
  const others = new Map();
  for (const g of seen.goods) {
    const sum = g.holder === who ? mine : others;
    sum.set(g.resource, (sum.get(g.resource) ?? 0n) + g.qty);
  }
  const rows = (/** @type {Map<string, bigint>} */ sum, /** @type {boolean} */ own) => byCode(sum).map(([resource, qty]) => Object.freeze({ resource, mine: own, qty: String(qty) }));
  const goods = [...rows(mine, true), ...rows(others, false)].sort((a, b) => (a.resource < b.resource ? -1 : a.resource > b.resource ? 1 : Number(b.mine) - Number(a.mine)));
  const { open, next, closes } = seen.marketDay;
  return Object.freeze({
    people: Object.freeze(seen.people.map((id) => Object.freeze({ id, kind: PERSON, template: templateOf(state, id) }))),
    goods: Object.freeze(goods),
    sources: Object.freeze(seen.sources.map((s) => Object.freeze({ place: s.place, stock: s.stock, product: s.product, qty: String(s.qty) }))),
    facility: seen.facility,
    marketDay: Object.freeze({ open, opensIn: open ? null : next - at, closesIn: closes === null ? null : closes - at }),
  });
}

/**
 * 本人记得的别处取用点余量（给玩家的视图；只由 act/catalog.mjs#menuOf 调）：知情库 stock 面里、不是此处取用点的（眼前的在 sceneView 里现看），
 * 一处一种存量一行：上次亲见或听说的件数（十进制串）与那是多少分钟之前的事。记得的可能已经过时；那里取得出什么东西按地点数据给（drawnAt，只是它接着什么，不是余量）。
 * @param {ObserverEngine} engine @param {object} state @param {string} who @param {number} at
 */
export function sourcesRecalled(engine, state, who, at) {
  const here = hereDrawn(engine, state, who);
  return Object.freeze(recallAll(engine, state, who, ASPECT.stock, at).filter((x) => !here.includes(x.subject)).flatMap(({ subject, fact }) => {
    const draws = drawnAt(engine, state, subject);
    return Object.keys(Object(fact.v)).sort().flatMap((stock) => {
      const d = draws.find((x) => x.stock === stock);
      return d === undefined ? [] : [Object.freeze({ place: subject, stock, product: d.product, qty: String(readQty(Object(fact.v)[stock], `knowing.${who}.${subject}.stock`)), seenAgo: at - fact.at })];
    });
  }));
}

/** 只投影当事人的约定和本人所在地点仍在招约的条款。 */
export function obligationsKnown(engine, state, who, at) {
  return who === null ? [] : visibleTerms(engine, state, who, at);
}
