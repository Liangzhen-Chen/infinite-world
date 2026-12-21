// 居民凭自身客观余缺挂单、应单、撤单（ALIVE-1 经济内在驱动 v1；统一底层设计总纲 5.3 第 5 条、6.3；李白 12-02 批方案全甲与三条守卫）。
// 只在本人拿主意那一刻（act/mind.mjs#decide）看眼前作数的单（social/observer.mjs#offersStanding：本人站着的这一处、对本人摆着、挂单人在场的 open 要约；与记行情、比价、给玩家看的同一份此处投影），经 offers.mjs 的 postOffer / acceptOffer / cancelOffer 在本人事务里做，
// 与玩家的 offer.* 原语同一本账簿、同一交割入口（bilateralTrade），不认谁是化身。不设任何价格、加成、配额或天数常数。
// 不直读账簿（收口五，李白 12-13；tests/kernel/consol5-trade-parity.test.mjs 静态扫描）：别人的单、别人冲本人说的话、眼前谁在谈，一律只经此处投影（observer.mjs 的 offersStanding / wordsHeard / perceive）；
//   本人自己挂的单与说过的话是自知，只经 offers.mjs 的窄读口（ownOffers / ownOffer / answeredBy / pendingCounter / lastSaid / talkBegan / talkPaused）。交不交得出、同不同处、听没听到由写者的预核（acceptOffer / counterOffer）说了算，这里不另判一遍。
// ① 求购：某条感觉到的需要手边与记得的地方都补不了，就挂一张求购单：要 q 件 = 刚好填平此刻亏空的件数（严重度 ÷ 每件能减的严重度，向上取整），
//    钱从本人一个可支配的交换媒介账户出（见 isMedium；自己名下余额最多的那一户），出多少见 bidTotal：参照亲历与眼前的价，随这条需要此刻的严重度 s（致死线为 1）递进。
//    v1 只拿交换媒介出价，不拿锅、罐、衣物等有物理用途的器物以物易物（李白 12-02：免得把生存器具换掉）。
//    到期 = 本人下一次拿主意的后一分钟（手上的事做完或下一次醒来；拿主意那一刻单子还开着，好续期）；没有下一次拿主意的时刻即照缺省时长摆（rules.economyLedger.offerDefaultMinutes，同玩家界面预填的那个数）——没有不过期的单。动身走路或躺下睡觉那一刻收摊（walk、sleep 原语经离场通知撤掉本人还作数的要约，offers.mjs#withdrawOffersAway，玩家与居民同一条路；决策层那一回不再对账），到了地方、醒来再对账。
//    再拿主意时 (地点, 付款账户, q, 出价) 没变就原号续期、不重挂（李白守卫 1；卖单同），变了先撤再挂；需要缓过来就撤。每人每种所需物至多一张。
// ② 应求购单（卖）：本人此刻感觉不到这种货能补的任何一条需要（严重度严格低于本人的感知点 urge.mjs#perceivedAt8；李白 12-02 批），且扣掉同户已挂出的卖单量后自家仍够吃到本人的安全边际（surplus.mjs；不读买方任何私事）；
//    对方给的须值得收（worthTaking：交换媒介够最低保留价，别的东西须是本户真缺的），多张单子按折成同一种媒介后的每件报酬从高到低（byWorth），平手按要约序号。
// ④ 挂卖单：只在市集上、只照本人亲自成交过的价（reconcileAsks）；没有成交史不自己造价。
// ③ 应卖单（买）：①的镜像：需要补不了时，同地有卖单给出能补它的货、要的是交换媒介且本人付得起、且每件要价不高于本人此刻的每件出价，就按每件要价从低到高应单。
// 交出去的只能是随身的批次：放在某处的货（lotSpot 有值，如住处地上的家户存粮）账本一律不许隔空转手，先拿起来才卖得了（ledger.mjs#transfer）。
// 严重度与每件能减多少全按 status/need.mjs#needCourses 与 ingest.mjs#pieceRelief 现算。
// ⑤ 缺件求购（李白 12-03 城乡回流①）：亲历用坏的器物（wants.<本人>.<物品> = 坏之前自家几件，rules/item/wear.mjs）缺几件现算；缺件者只在市集上挂求购单、应卖单，
//    紧迫度 s = 缺的件数 ÷ 原有件数，预算分摊基数 n = max(缺的件数, ⌈本人安全边际天数⌉)，出价仍是 bidTotal。
// ⑥ 非食用实物也能卖：不是交换媒介、卖后自家仍不缺（不少于记着的原有件数）的散货批次；用过的逐件器具（实例批次）不卖。
// ⑦ 讨价还价（线 7，总纲 6.3 第 2 条；李白 12-07 方案 A、12-10 开码令）：一口价接不下来时当面还价（offers.mjs#counterOffer），对方还回来再决定接、还还是走（haggle）。
//    每人有自己的底价 L（买方 = 出价上限 bidTotal 在严重度满格时的值，卖方 = 保留价 reserveTotal）与开口 A（买方 = bidTotal 在严重度 0 时的值，卖方 = 本人亲历卖价，不低于 L）；
//    卖方没见过这种货换这种钱的价时（李白 12-10 裁定 3），开口 A = 买回来肯掏的钱（buyBack），议价底价 L = max(耗材价, 1)，第一笔成交价由谈出来（一口价应单仍守 buyBack），
//    此刻开到 p = A + (L − A) × t，t = max(严重度, 已谈分钟 ÷ 从开谈到本人必须走开的分钟)；买方往下取整、卖方往上取整，只朝对方挪、不往回退。
//    对方开到本人此刻的 p 就接；对方已到本人底价以内，而对方这句没再让、或本人这句也让不动了，也接（谈不拢不如成交）；本人还挪得动就还一句；都不动就走开（任对方那句到期）。
//    本串里只认对方此刻说的这句与本人上一句（offers.mjs 的 replyTo 链），被拒、流产的出价不进任何跨交易的参照价（priceBeliefs 不收还价）。
//    开谈有记性（李白 12-11 整体裁定 1）：本人在这儿当面开口谈过的摆着的单，按「对方交出的资源->对方要的资源」记下对本人最划算的那一档（知情库 haggle 面，主体 = 这处，只是本人的记性、不转述）；
//    之后只对比它严格更划算的单开口：同价或更差的，不管是原单、对方原价撤旧挂新的，还是别人更差的单，都不再问（问过出价最高的没谈成，更低的不必挨个去问）。
//    话头还在的单不受此限（offers.mjs#talkPaused：本人自己撤回的、对方还过话的），照旧接着谈；成交（卖出、买到、还价被对方接下，knowing.mjs#recordTrade）或睡下（act/mind.mjs#forget）即翻篇，都经 knowing.mjs#forgetAspect。
//    根单方（摆单的人）被搭话时，已谈的时间从他摆出这张单起算（裁定 2）：牌子晾了多久就是等了多久，照算进让步进度。
//    以物易物的还价按「够吃几天」比（worthTaking），只接或走、不再还；交换媒介以外不还价。
//    阶段性简化（总纲 1.3.3；李白 12-07 裁定 ②）：让步只由严重度与时间窗口驱动，人人同一条让步规则；原因：性格系统未建；退场条件：性格系统落地后接入耐心、风险偏好对 t 的修正。
// 比价只经 social/observer.mjs#priceBeliefs（本人亲历、还记得的成交与此刻眼前作数的挂单），不直读成交记录真值。
import { KernelError } from '../../kernel/errors.mjs';
import { readPath, kindOfEntity, matchPaths } from '../../kernel/storage.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { isBusy, runTransaction } from '../../kernel/transaction.mjs';
import { fixedDivide8, fixedMultiply8, fixedUnits8 } from '../../kernel/det-math.mjs';
import { ruleValue, worldMemo } from '../load/registry.mjs';
import { pieceRelief } from '../status/ingest.mjs';
import { perceivedAt8 } from '../status/urge.mjs';
import { resourceOfItem } from '../social/outfit.mjs';
import { believedDraws, hereDrawn, holdingsKnown, knownPlaces, knownSupplies, marketHere, offersStanding, perceive, priceBeliefs, spotOf, tradesRecalled, wordsHeard } from '../social/observer.mjs';
import { HOLDING_INPUTS } from '../social/holdings.mjs';
import { drawInputs, vesselOf, suppliesVessel } from '../place/resource-field.mjs';
import { ASPECT, VIA, mayKnow, recall, recallAll, textsOf, witness } from '../social/knowing.mjs';
import { FAM, accountsOf, inHand, isMedium, takePairs, isSpendable, lotSpot, parseAccount, physicalItemOf, minQty, countNumber, readQty, tradable } from './ledger.mjs';
import { whereOf, availablePiece } from './trade.mjs';
import { atHand } from '../place/reach.mjs';
import { inputGroups, outputRows } from '../item/craft.mjs';
import { minuteMemo, minutesPerDay } from '../time_env/calendar.mjs';
import { bufferDays8, householdDaily, householdView, kinCourses, ownedCount, pantryOf } from './surplus.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { postOffer, cancelOffer, renewOffer, acceptOffer, counterOffer, ownOffers, ownOffer, answeredBy, pendingCounter, lastSaid, talkBegan, talkPaused, giveLot, intoHand, defaultMinutes } from './offers.mjs';

/** @typedef {import('../act/mind.mjs').MindEngine & import('./offers.mjs').OfferEngine} TradeMindEngine */
/** @typedef {import('../status/need.mjs').NeedCourse} Course */
/** @typedef {import('./offers.mjs').Offer} Offer */
/** 一笔交换的两头（对方交出什么、要什么）：摆着的单、接下的单的快照（act/work-mind.mjs）都是它。值不值得收、货肯不肯出手只看这两头，不读挂单人的任何事。 @typedef {{give: {resource: string, qty: bigint}, want: {resource: string, qty: bigint}}} Deal */
/** 缺着的一种器物：缺 q 件，s = q ÷ 原有件数，预算分摊基数 n。 @typedef {{resource: string, q: bigint, s: bigint, n: bigint}} Lack */
/** 一张想挂的求购单（n = 撑过本人安全边际要几件，purse = 这次能动用的钱）。 @typedef {{resource: string, q: bigint, s: bigint, n: bigint, purse: bigint, pay: {account: string, balance: bigint}}} Bid */

// 读不出对方身体（不是有身体需要的主体）、写者拒绝时，不当作零、不应单。
const UNREADABLE = Object.freeze(['E-DIM-UNKNOWN-READ', 'E-DIM-REF-MISSING', 'E-DIM-STRUCT-FIELD']);

/** 世界或身体读不出的即 null，别的错照抛。 @template T @param {() => T} f @returns {T | null} */
function readable(f) {
  try { return f(); } catch (e) {
    if (e instanceof KernelError && UNREADABLE.includes(e.code)) return null;
    throw e;
  }
}

/** ⌈a ÷ b⌉（b > 0）。 @param {bigint} a @param {bigint} b */
const ceilDiv = (a, b) => (a + b - 1n) / b;

/** 这种货对这个人能补的各条需要（每件能减的严重度 > 0）与每件的量。 @param {TradeMindEngine} engine @param {object} state @param {string} who @param {string} resource @param {ReadonlyArray<Course>} courses */
function reliefOf(engine, state, who, resource, courses) {
  const item = physicalItemOf(engine, resource);
  if (item === null) return [];
  return courses.flatMap((c) => {
    const piece = pieceRelief(engine, state, who, item, c);
    return piece > 0n ? [{ c, piece }] : [];
  });
}

/** 交换媒介判定在 ledger.mjs#isMedium（知情观察与家户自述也用，放在账本一处）。 */
export { isMedium };

/**
 * 本人知道的自家挂着、还没成交的卖单里要交出几件 resource（卖单 = 交出的不是交换媒介）：withSelf 为真连本人自己的（现读）；家人的只凭本人知道的（surplus.mjs#householdView）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource @param {number} at @param {boolean} withSelf @returns {bigint}
 */
function committed(engine, state, id, resource, at, withSelf) {
  if (isMedium(engine, resource)) return 0n;
  const own = withSelf ? ownOffers(engine, state, id, at).filter((o) => o.give.resource === resource).reduce((n, o) => n + o.give.qty, 0n) : 0n;
  return householdView(engine, state, id, at).kin.reduce((n, k) => n + readQty(k.report?.give[resource] ?? '0', `${k.id}.give`), own);
}

/**
 * 本人还记得的、成交观测窗口内拿 coin 卖出 resource 的合计：总件数、总钱数与最近一次卖出的时刻；没卖过即 null（读 priceBeliefs 的亲历成交）。
 * @param {ReturnType<typeof priceBeliefs>} facts @returns {{qty: bigint, price: bigint, last: number} | null}
 */
function ownSales(facts) {
  const sold = facts.trades.filter((t) => t.side === SOLD);
  if (sold.length === 0) return null;
  return { qty: sold.reduce((n, t) => n + t.qty, 0n), price: sold.reduce((n, t) => n + t.price, 0n), last: Math.max(...sold.map((t) => t.atMinute)) };
}
const SOLD = 'sold';

/** 做 qty 件 resource 要耗掉的原料里有参照价的合计（几张配方取最省的；不是做出来的或原料都没有参照价为 0）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {bigint} qty @param {string} coin @returns {bigint} */
function materialCost(engine, state, id, at, resource, qty, coin) {
  const item = physicalItemOf(engine, resource);
  const recipes = Object.keys(Object(Object(engine.registry.tables.get('recipe')).rows)).sort();
  const costs = recipes.flatMap((recipe) => {
    const out = outputRows(engine, recipe).find((x) => x.item === item);
    if (out === undefined) return [];
    const batch = inputGroups(engine, recipe).reduce((sum, group) => {
      const priced = group.filter((x) => x.consumed).flatMap((x) => x.items.flatMap((input) => {
        const total = referenceTotal(engine, state, id, at, resourceOfItem(engine, input), coin, BigInt(x.qty));
        return total === null ? [] : [total];
      }));
      return priced.length === 0 ? sum : sum + priced.reduce(minQty);
    }, 0n);
    return [ceilDiv(batch * qty, BigInt(out.qty))];
  });
  return costs.length === 0 ? 0n : costs.reduce(minQty);
}

/**
 * 本人卖 qty 件 resource 至少要收几枚 coin（李白 #122 裁定；12-07 盲审 Q1-1 根治；12-10 buyBack 裁定）；不知道这种钱值多少即 null（不收这种钱，三态之「不知道」）。即 reserveOf 的 floor。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {bigint} qty @param {string} coin @param {ReadonlyArray<Course>} courses 本人此刻各条需要 @returns {bigint | null}
 */
function reserveTotal(engine, state, id, at, resource, qty, coin, courses) {
  return reserveOf(engine, state, id, at, resource, qty, coin, courses).floor;
}

/**
 * 卖方的保留价及其来历。依据都只读本人知道的（priceBeliefs）：
 * ① 见过的价（seen 为真）：本人还记得的卖出成交量加权均价（总钱数 ÷ 总件数），距最近一次卖出每过满一天按 1 / (1 + 天数) 折让（有新成交即归零；只看真实成交，不看拒过几次、扑空几回），
 *    与此刻眼前别人同货卖单里的最低价两者取低。扑空不再清掉见过的价（Q1-1）：没卖出去照实按天折让。
 * ② 没见过这种货换这种钱的价（seen 为假）：本人自己要把这批货买回来肯掏多少（buyBack，与买方同一出价口径）；不认识这种钱即 null。
 * 有耗材的不低于有参照价的耗材合计（不随天数折让）。least = max(耗材合计, 1)：没见过价时当面议价最低可让到的地方（asSeller；一口价应单仍守 floor）。不设任何价格常数。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {bigint} qty @param {string} coin @param {ReadonlyArray<Course>} courses
 * @returns {{floor: bigint | null, seen: boolean, least: bigint}}
 */
function reserveOf(engine, state, id, at, resource, qty, coin, courses) {
  const facts = priceBeliefs(engine, state, id, resource, coin, at);
  const own = ownSales(facts);
  const age = own === null ? 0 : Math.floor((at - own.last) / minutesPerDay(engine));
  const seen = [...facts.asks.map((a) => ({ qty: a.qty, price: a.price })), ...(own === null ? [] : [{ qty: own.qty * BigInt(1 + age), price: own.price }])];
  const base = seen.length > 0 ? seen.map((r) => ceilDiv(r.price * qty, r.qty)).reduce(minQty) : buyBack(engine, state, id, at, resource, qty, coin, courses);
  const material = materialCost(engine, state, id, at, resource, qty, coin);
  const least = material > 1n ? material : 1n;
  if (base === null) return { floor: null, seen: false, least };
  return { floor: base > material ? base : material, seen: seen.length > 0, least };
}

/**
 * 本人认不认识这种钱（李白 12-10 裁定 2）：名下开过这种钱的账户（哪怕已花成 0）、还记得拿这种钱成交过、或此刻眼前有人要这种钱卖货，即认识；三样都没有（如从没见过的外地钱）即不认识。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} coin @param {number} at @returns {boolean}
 */
function knowsCoin(engine, state, id, coin, at) {
  if (accountsOf(engine, state, id).some((a) => a.resource === coin)) return true;
  if (tradesRecalled(engine, state, id, at).some((t) => t.legs.some((l) => l.resource === coin))) return true;
  return offersStanding(engine, state, id, at).some((o) => o.want.resource === coin && !isMedium(engine, o.give.resource));
}

/**
 * 没见过价时本人把 qty 件 resource 买回来肯掏几枚 coin（reserveOf ②；李白 12-10 裁定 1：与买方出价同一口径）：
 * W = 本人名下可支配的这种钱合计；能补本人需要的货，按每条需要撑过安全边际的件数 n（piecesToLast），可动用的钱同求购（allowance：致死的动用整只钱包，不致死的按 weightedShare 分），
 * 各条取最高；别的实物，n = max(本人现有件数, ⌈安全边际天数⌉)（同缺件 lacksOf 的基数），动用整只钱包。即 bidTotal(钱, qty, max(n, qty), 无参照价, 严重度满格)。
 * 不认识这种钱（knowsCoin）即 null；认识、只是兜里此刻没有，即 1（再与耗材价取高，见 reserveOf）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {bigint} qty @param {string} coin @param {ReadonlyArray<Course>} courses @returns {bigint | null}
 */
function buyBack(engine, state, id, at, resource, qty, coin, courses) {
  if (!knowsCoin(engine, state, id, coin, at)) return null;
  // 能动用的数是名下这种钱本人知道的合计（social/observer.mjs#holdingsKnown：随身的自知，脚下的现看，放在别处的只凭记得的——不读别处的真值，白居易 12-13 退修 2）。
  const w = holdingsKnown(engine, state, id, at).filter((a) => a.resource === coin && isSpendable(engine, a.purpose)).reduce((n, a) => n + a.balance, 0n);
  if (w < 1n) return 1n;
  const one = BigInt(fixedUnits8(1));
  const item = physicalItemOf(engine, resource);
  const relief = reliefOf(engine, state, id, resource, courses);
  if (relief.length > 0 && item !== null) {
    const known = knownSupplies(engine, state, id, at);
    return relief.map(({ c, piece }) => {
      const n = piecesToLast(engine, state, id, c, piece);
      const purse = deadly(courses, c) ? w : weightedShare(engine, state, id, at, courses, item, n, coin, w, known);
      return bidTotal(purse, qty, n > qty ? n : qty, null, one);
    }).reduce((a, b) => (a > b ? a : b));
  }
  const days = ceilDiv(bufferDays8(engine, state, id), one);
  const held = ownedCount(engine, state, id, resource);
  const n = held > days ? held : days;
  return bidTotal(w, qty, n > qty ? n : qty, null, one);
}

/**
 * 对方给的东西值不值得收（见文件头 ②）：交换媒介要够本人的最低保留价；别的东西须是本人缺着的器物，或本户存量够不到安全边际、
 * 本人又不能在记得的取用点白取的吃用之物，且换进的够吃天数不少于换出的天数与做工要花的天数。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Deal} o @param {ReadonlyMap<string, bigint>} change @param {number} at @param {number} minutes @param {ReadonlyArray<Course>} courses @returns {boolean}
 */
function worthTaking(engine, state, id, o, change, at, minutes, courses) {
  const pay = o.give.resource;
  if (isMedium(engine, pay)) {
    const floor = reserveTotal(engine, state, id, at, o.want.resource, o.want.qty, pay, courses);
    return floor !== null && o.give.qty >= floor;
  }
  const item = physicalItemOf(engine, pay);
  if (item === null) return false;
  if (lacksOf(engine, state, id).some((l) => l.resource === pay)) return true;
  const pantry = pantryOf(engine, state, id, at);
  if (!pantry.short(pay) || freeFor(engine, state, id, at).has(item)) return false;
  const work = fixedDivide8(BigInt(fixedUnits8(minutes)), BigInt(fixedUnits8(minutesPerDay(engine))));
  const spent = [...change].reduce((most, [resource, n]) => {
    const d = n < 0n ? pantry.lasts(resource, -n) : 0n;
    return d > most ? d : most;
  }, work);
  return pantry.lasts(pay, o.give.qty) >= spent;
}

/**
 * 几张求购单按报酬高低排（卖方、接单工匠同一处）：报酬先按本人的参照价折成同一种交换媒介，再比每单位 per（件数或分钟）；
 * 折不出的排在后面，只在同一种支付物之间比数量；平手按要约序号。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<{give: {resource: string, qty: bigint}, per: bigint, seq: number}>} xs
 * @returns {(a: {give: {resource: string, qty: bigint}, per: bigint, seq: number}, b: {give: {resource: string, qty: bigint}, per: bigint, seq: number}) => number}
 */
export function byWorth(engine, state, id, at, xs) {
  const coin = xs.map((x) => x.give.resource).filter((r) => isMedium(engine, r)).sort()[0];
  /** @param {{resource: string, qty: bigint}} give @returns {[bigint, bigint] | null} */
  const worth = (give) => {
    if (coin === undefined) return null;
    if (give.resource === coin) return [give.qty, 1n];
    const ref = referencePrice(engine, state, id, at, give.resource, coin);
    return ref === null ? null : [ref.price * give.qty, ref.qty];
  };
  const desc = (/** @type {bigint} */ x, /** @type {bigint} */ y) => (x > y ? -1 : x < y ? 1 : 0);
  return (a, b) => {
    const [x, y] = [worth(a.give), worth(b.give)];
    if (x !== null && y !== null) return desc(x[0] * y[1] * b.per, y[0] * x[1] * a.per) || a.seq - b.seq;
    if (x !== null || y !== null) return x !== null ? -1 : 1;
    if (a.give.resource !== b.give.resource) return a.give.resource < b.give.resource ? -1 : 1;
    return desc(a.give.qty * b.per, b.give.qty * a.per) || a.seq - b.seq;
  };
}

/**
 * 应求购单的守卫（见文件头 ②）：对方给的值得收、自己没感觉到这种货能补的需要、扣掉同户已挂出的卖单量并照 change 变动后自家仍够边际。只看这笔交换的两头与本人自家的事，
 * 不读买方的任何事：买方还在不在、交不交得出，眼前的单由此处投影筛过（observer.mjs#offersStanding），成交时由写者的预核说了算；人在别处时本来就看不见（G-08）。
 * 应单与居民接单做工（rules/act/work-mind.mjs，minutes = 做工要花的分钟；o 可以是接下的单的快照）同一处判。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Deal} o @param {ReadonlyMap<string, bigint>} change @param {ReadonlyArray<Course>} courses @param {number} at @param {number} [minutes] @returns {boolean}
 */
export function maySell(engine, state, id, o, change, courses, at, minutes = 0) {
  if (!worthTaking(engine, state, id, o, change, at, minutes, courses)) return false;
  return spareFor(engine, state, id, o, change, courses, at);
}

/**
 * maySell 除「对方给的值不值得收」以外的那几条（见文件头 ②）：自己没感觉到这种货能补的需要、扣掉同户已挂出的卖单量并照 change 变动后自家仍够边际。
 * 议价时（haggle）卖方先问它：货肯不肯出手与开什么价分开判，价由还价定。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Deal} o @param {ReadonlyMap<string, bigint>} change @param {ReadonlyArray<Course>} courses @param {number} at @returns {boolean}
 */
function spareFor(engine, state, id, o, change, courses, at) {
  const mine = reliefOf(engine, state, id, o.want.resource, courses);
  const net = new Map([...change].map(([resource, n]) => [resource, n < 0n ? n - committed(engine, state, id, resource, at, true) : n]));
  if (mine.length > 0) {
    if (mine.some(({ c }) => c.s >= (perceivedAt8(engine, state, id, c.row) ?? 0n) && c.s > 0n)) return false;
  } else {
    // 非食用实物（见文件头 ⑥）：卖后自家仍不缺。
    const item = physicalItemOf(engine, o.want.resource);
    if (item === null || isMedium(engine, o.want.resource)) return false;
    const spare = ownedCount(engine, state, id, o.want.resource) - keptForUse(engine, state, id, o.want.resource, item, courses);
    if (handLimit(engine, state, id, o.want.resource, courses, spare) + (net.get(o.want.resource) ?? 0n) < 0n) return false;
  }
  return pantryOf(engine, state, id, at).keeps(net);
}

/**
 * 本户记着这种器物原有几件：坏的事按各人亲历记（wants.<本人>），原有件数是一户一份，取本人与本人知道的家人记得的最大数（都没坏过即 0；家人的见 surplus.mjs#householdView）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} item @returns {bigint}
 */
export const wantsOf = (engine, state, id, item) => BigInt(Math.max(Number(readPath(state, engine.P.wants(id, item)) ?? 0),
  ...householdView(engine, state, id, clockMinute(engine, state)).kin.map((k) => Number(k.report?.wants[item] ?? 0))));

/** 本人知道的同户别人还开着的求购单里要这种货几件（自家人去买着的，不再重复缺；见 householdView）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource @returns {bigint} */
function sought(engine, state, id, resource) {
  return householdView(engine, state, id, clockMinute(engine, state)).kin.reduce((n, k) => n + readQty(k.report?.want[resource] ?? '0', `${k.id}.want`), 0n);
}

/** 本人与本人知道的家人记着的扑空（挑去没卖掉的货：资源 → 余量串），各一份。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @returns {Array<Record<string, string>>} */
export function stallsOf(engine, state, id, at) {
  const own = recallAll(engine, state, id, ASPECT.stall, at).map((x) => textsOf(x.fact.v));
  return [...own, ...householdView(engine, state, id, at).kin.flatMap((k) => (k.report === null ? [] : [k.report.stall]))];
}

/**
 * 本人此刻缺着的器物（见文件头 ⑤）。缺件按户算：记着的原有件数（wantsOf）减自家现有，再减同户别人开着的求购件数。只读。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {ReadonlyMap<string,bigint>} [materials] @returns {Lack[]}
 */
export function lacksOf(engine, state, id, materials = new Map()) {
  const kin = householdView(engine, state, id, clockMinute(engine, state)).kin;
  const items = new Set([...materials.keys(), ...matchPaths(engine, state, engine.P.wants(id, id).pattern, { 0: id }).map(({ keys }) => String(keys[1])), ...kin.flatMap((k) => Object.keys(k.report?.wants ?? {}))]);
  return [...items].sort().flatMap((item) => {
    const resource = resourceOfItem(engine, item);
    const keep = wantsOf(engine, state, id, item) + (materials.get(item) ?? 0n);
    const q = keep - ownedCount(engine, state, id, resource) - sought(engine, state, id, resource);
    if (q <= 0n) return [];
    const days = ceilDiv(bufferDays8(engine, state, id), BigInt(fixedUnits8(1)));
    return [{ resource, q, s: fixedDivide8(BigInt(fixedUnits8(countNumber(q))), BigInt(fixedUnits8(countNumber(keep)))), n: q > days ? q : days }];
  });
}

/**
 * 自家超出要留的非食用实物件数（能吃用的归 surplus.mjs#pantryOf；交换媒介与用过的器具不算）：本人伸手拿得到的散货里（含在家能取的家户库存，
 * 与拿主意时的手边 atHand 同一处取；放在别处的此刻看不见也动不了，不读它的真值——白居易 12-13 退修 2），超出记着的原有件数的部分。只读。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource @param {ReadonlyArray<Course>} courses @returns {bigint}
 */
export function goodsSpare(engine, state, id, resource, courses) {
  const item = physicalItemOf(engine, resource);
  if (item === null || reliefOf(engine, state, id, resource, courses).length > 0 || isMedium(engine, resource)) return 0n;
  const bulk = balancesOf(engine, state, atHand(engine, state, id)).filter((a) => parseAccount(engine, a.account).resource === resource && (lotSpot(engine, state, a.account) !== null || availablePiece(engine, state, a.account))).reduce((n, a) => n + a.balance, 0n);
  const over = ownedCount(engine, state, id, resource) - keptForUse(engine, state, id, resource, item, courses);
  return over <= 0n ? 0n : minQty(bulk, over);
}

/** 自用留量只取全户库存和要用的工具，不随同户器物放下、拿起而改变。 */
export function keptForUse(engine, state, id, resource, item, courses) {
  let wanted = wantsOf(engine, state, id, item);
  const job = Object(readPath(state, engine.P.minds_job(id)));
  if (job.expiresAtMinute > clockMinute(engine, state) && job.want.resource !== resource) {
    const output = physicalItemOf(engine, job.want.resource);
    for (const recipe of Object.keys(Object(engine.registry.tables.get('recipe')).rows)) {
      if (!outputRows(engine, recipe).some((r) => r.item === output)) continue;
      for (const g of inputGroups(engine, recipe)) for (const tool of g) {
        if (!tool.consumed && tool.items.includes(item) && BigInt(tool.qty) > wanted) wanted = BigInt(tool.qty);
      }
    }
  }
  for (const { product } of takePairs(engine)) {
    if (!suppliesVessel(engine, state, resource, product) || !reliefOf(engine, state, id, product, courses).length) continue;
    const stock = pantryOf(engine, state, id, clockMinute(engine, state)).stock;
    if (![...stock].some(([r, n]) => n > 0n && r !== resource && suppliesVessel(engine, state, r, product))) return wanted > 0n ? wanted : 1n;
  }
  return wanted;
}

// 随身交付还要看当前需要。别处的库存不能替代路上最后一件补给容器。
function handLimit(engine, state, id, resource, courses, limit) {
  if (limit <= 0n) return limit;
  for (const { product } of takePairs(engine)) {
    if (!suppliesVessel(engine, state, resource, product) ||
        !reliefOf(engine, state, id, product, courses).some(({ c }) => c.s > 0n && c.s >= (perceivedAt8(engine, state, id, c.row) ?? 0n))) continue;
    const carried = inHand(engine, state, id);
    if (carried.some((a) => {
      const other = a.resource === resource ? null : vesselOf(engine, state, a.account);
      return other && suppliesVessel(engine, state, other, product);
    })) continue;
    const total = carried.filter((a) => a.resource === resource).reduce((n, a) => n + a.balance, 0n);
    return minQty(limit, total > 0n ? total - 1n : 0n);
  }
  return limit;
}

export function readyToSell(engine, state, id, resource, courses) {
  return handLimit(engine, state, id, resource, courses, goodsSpare(engine, state, id, resource, courses));
}

/** 余额。 @param {ReadonlyArray<{account: string, balance: bigint}>} xs @param {string} resource @param {TradeMindEngine} engine */
const stockOf = (engine, xs, resource) => xs.filter((x) => parseAccount(engine, x.account).resource === resource).reduce((n, x) => n + x.balance, 0n);

/** 手边账户串 → {account, balance}（余额现读）。 @param {TradeMindEngine} engine @param {object} state @param {readonly string[]} hand */
function balancesOf(engine, state, hand) {
  return hand.flatMap((account) => {
    const holder = parseAccount(engine, account).holder;
    const hit = accountsOf(engine, state, holder).find((a) => a.account === account);
    return hit === undefined || hit.balance <= 0n ? [] : [{ account, balance: hit.balance }];
  });
}

/** 事务发出、要记进日志的事件。 @typedef {ReturnType<typeof runTransaction>['events']} Events */

/** 记进日志的事件。 @typedef {Readonly<{verb: string, payload: object, targets: readonly string[]}>} TradeEvent */

/** 在一个事务里做一件挂、撤、应；写者拒绝即 false。成了的事件收进 events（由 decide 交给日志）。 @param {TradeMindEngine} engine @param {object} state @param {TradeEvent[]} events @param {(tx: unknown) => void} f */
function attempt(engine, state, events, f) {
  const r = runTransaction(engine, state, f);
  if (r.ok) events.push(...(r.events ?? []));
  return r.ok === true;
}

/**
 * 卖：本人此刻手边有、而同地有人求购的货，按 ② 的条件应单，一张接一张直到没有合条件的。返回买到货的人（按成交先后；当面交割，他们此刻知道自己有了货）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {() => string[]} handOf @param {ReadonlyArray<Course>} courses @param {TradeEvent[]} [events] @returns {string[]}
 */
export function sellSurplus(engine, state, id, at, handOf, courses, events = []) {
  if (offersStanding(engine, state, id, at).length === 0) return [];
  /** @type {string[]} */
  const sold = [];
  for (;;) {
    const hand = balancesOf(engine, state, handOf());
    // 眼前作数的单已是挂单人在场、交得出的（offersStanding）；每成交一笔状态变了，下一轮重看。
    const asks = offersStanding(engine, state, id, at).filter((o) => stockOf(engine, hand, o.want.resource) >= o.want.qty);
    const able = asks.filter((o) => maySell(engine, state, id, o, new Map([[o.want.resource, -o.want.qty]]), courses, at)).map((o) => ({ o, give: o.give, per: o.want.qty, seq: o.seq }));
    const fits = able.sort(byWorth(engine, state, id, at, able)).map((x) => x.o);
    const done = fits.find((o) => {
      const from = handing(engine, state, id, o.want.resource, o.want.qty);
      return from !== undefined && attempt(engine, state, events, (tx) => { acceptOffer(engine, state, { offer: o.id, from: from.account }, tx); });
    });
    if (done === undefined) return sold;
    sold.push(done.maker);
  }
}

/**
 * 本人拿来出价的账户：拿得出手的账户里（账本的唯一挑户口 ledger.mjs#inHand：自己名下、随身、可支配、有余额，余额多的在前、平手按账户串；玩家应单的付款账户同一处挑）
 * 是交换媒介（isMedium）、不是要买的这种货的头一户。没有即 null。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource @returns {{account: string, balance: bigint} | null}
 */
function payingAccount(engine, state, id, resource) {
  const [pay] = inHand(engine, state, id, (a) => a.resource !== resource && isMedium(engine, a.resource));
  return pay === undefined ? null : { account: pay.account, balance: pay.balance };
}

/**
 * 本人当面交得出 qty 件 resource 的那一户（应单、议价时交货或付钱；同一挑户口 ledger.mjs#inHand）：这种货里余额够的头一户，逐件物按交割口核验。没有即 undefined。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} resource @param {bigint} qty @param {boolean} [goods] 交的是货（trade.mjs#requireHandOver）
 * @returns {{account: string, balance: bigint} | undefined}
 */
function handing(engine, state, id, resource, qty, goods = true) {
  const [from] = inHand(engine, state, id, (a) => a.resource === resource && a.balance >= qty && (!goods || availablePiece(engine, state, a.account)));
  return from === undefined ? undefined : { account: from.account, balance: from.balance };
}

/** 本人有没有可拿来出价的钱（随身、可支配、有余额的交换媒介）。 @param {TradeMindEngine} engine @param {object} state @param {string} id */
export const hasMedium = (engine, state, id) => payingAccount(engine, state, id, '') !== null;

/** 撑过本人安全边际（surplus.mjs#bufferDays8）要几件：全户这条需要醒着每天涨的严重度（surplus.mjs#householdDaily，与 pantryOf 同一口径）× 边际天数 ÷ 每件能减的严重度，向上取整，至少 1。
 * 阶段性简化（总纲 1.3.3）：只按醒着的增速 c.awake 算日耗；原因与前置依赖：目前实物能补的需要睡着时回补率都是 0（asleep8 === 0），醒睡日耗没有差异；
 * 退场里程碑：总纲 4.1 醒睡与活动代谢差异化落地后，householdDaily 改为全天折算日耗，本函数与 pantryOf 同步。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Course} c @param {bigint} piece @returns {bigint} */
function piecesToLast(engine, state, id, c, piece) {
  const others = kinCourses(engine, state, id, clockMinute(engine, state));
  const n = ceilDiv(fixedMultiply8(householdDaily(others, c), bufferDays8(engine, state, id)), piece);
  return n > 1n ? n : 1n;
}

/** 这条需要或它溢出链的下级会致死。 @param {ReadonlyArray<Course>} courses @param {Course} c @returns {boolean} */
function deadly(courses, c) {
  const to = courses.find((x) => x.row.id === c.row.overflowTo);
  return c.row.lethal8 !== null || (to !== undefined && deadly(courses, to));
}

/**
 * 本人知道的地点（social/observer.mjs#knownPlaces：群体先验加还记得的）里本人认为白取得到的物品（认为已取空的不算，observer.mjs#believedDraws）。
 * 白取判据只此一处（白居易第 1 轮第 5 条）：不买白取的（withoutFree、needsToBuy）、分钱时不算白取的（weightedShare）、应单时不收白取的（worthTaking）同用。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @returns {Set<string | null>}
 */
function freeFor(engine, state, id, at) {
  // 依赖：持有边与本人知情库（知道哪些地点、记得哪儿空了）、本人实体（站在哪儿）；build 里再登记各地点取得出什么所依的维度，
  // 此处取用点（observer.mjs#hereDrawn，与 believedEmpty 现看的同一处判）照现看剩几件，另登记它们的存量账户与取用余数（resource-field.mjs#drawInputs）——当场取空即同一分钟失效。此刻共用一格（calendar.mjs#minuteMemo）。
  return minuteMemo(engine, state, [FREE_MEMO, id], at, (also) => {
    const places = knownPlaces(engine, state, id, at);
    const here = hereDrawn(engine, state, id);
    for (const p of places) for (const path of drawInputs(engine, state, p, here.includes(p))) also(path);
    return new Set(places.flatMap((p) => believedDraws(engine, state, id, p, at).map((d) => physicalItemOf(engine, d.product))));
  }, [...HOLDING_INPUTS, [CREATED, id], [KNOWING, id]]);
}
const FREE_MEMO = 'rules/economy/trade-mind.mjs#freeFor';
const CREATED = 'created';
const KNOWING = 'knowing';

/** 记得的地方里能补这条需要的东西（按地点代号序第一处）；不知道即 undefined。求购选货（bidsFor）与白取判据同一处取。 @param {Record<string, Record<string, {item: string}>>} known @param {Course} c @returns {string | undefined} */
const knownItemFor = (known, c) => {
  const place = Object.keys(known).sort().find((p) => known[p][c.row.id] !== undefined);
  return place === undefined ? undefined : known[place][c.row.id].item;
};

/**
 * 补不了的需要里去掉本人记得哪儿能白取到的（那处取用点本人还没认为已取空，social/observer.mjs#believedDraws）：这些不花钱买、不挂求购，
 * 给自己补的与替家人补的（act/mind.mjs#withDependents）同一处判；记得的白取处都认为枯了，自然又算进要买的。不知道能补什么的不在此处筛。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {Record<string, Record<string, {item: string}>>} known @returns {Course[]}
 */
export function withoutFree(engine, state, id, at, unmet, known) {
  const free = freeFor(engine, state, id, at);
  return unmet.filter((c) => {
    const item = knownItemFor(known, c);
    return item === undefined || !free.has(item);
  });
}

/**
 * 补不了的需要里，这趟赶集打算花钱买来解决的那些：选货、付款账户与出价（bidsFor）同一套，记得哪儿能白取的（如水）不算去买（withoutFree）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {Record<string, Record<string, {item: string}>>} known @returns {Course[]}
 */
export function needsToBuy(engine, state, id, unmet, courses, known) {
  return withoutFree(engine, state, id, clockMinute(engine, state), unmet, known).filter((c) => {
    const item = knownItemFor(known, c);
    if (item === undefined) return false;
    const resource = readable(() => resourceOfItem(engine, item));
    return resource !== null && pieceRelief(engine, state, id, item, c) > 0n && payingAccount(engine, state, id, resource) !== null;
  });
}

/**
 * 这条需要这一次能动用多少钱（purse）、一次要几件（q）。致死的需要动用整户余额（purse = w）；致死与否都同一收尾（李白 12-05 裁定 #121 甲）：
 * q = max(填平亏空的件数, min(n, ⌊n ÷ purse⌋))。铜钱最小 1 枚，一枚钱按安全边际够换多件时就多要，成交批量不随计量单位变细。
 * 不致死的需要不得把整个钱包按自己一项瓜分（李白 12-03 第二轮裁定 3a；权重 12-05 裁定）：本条要买的东西与每样要花钱买的致死口粮
 * （记得哪儿能白取的不算；同一样东西只算一份，取件数多的）各算撑过安全边际的件数 n_i，钱按权重分。
 * 每样都有参照价（referencePrice）时按各自撑过安全边际要花的钱 price × n_i ÷ qty 分（原始比率通分，不先把单价进位）；
 * 只要有一样没有参照价，整组改按撑过安全边际的物理总质量 n_i × massKg 分（钱和质量不混加）。两种权重都与计量单位无关。
 * 不致死的至少分到 1 枚。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses @param {Course} c @param {string} own 本条要买的物品 @param {bigint} piece @param {{account: string, balance: bigint}} pay
 * @param {Record<string, Record<string, {item: string}>>} known @returns {{purse: bigint, q: bigint, n: bigint}}
 */
function allowance(engine, state, id, at, courses, c, own, piece, pay, known) {
  const w = pay.balance;
  const q = ceilDiv(c.s, piece);
  const n = piecesToLast(engine, state, id, c, piece);
  // 实物出价只动预先扣除自用边际的余量，不再拿它给整篮必需品标价。
  const medium = parseAccount(engine, pay.account).resource;
  const purse = deadly(courses, c) || !isMedium(engine, medium) ? w : weightedShare(engine, state, id, at, courses, own, n, medium, w, known);
  // 一枚钱换几件向下取整：多要一件，按比例的上限就会进位成两枚。
  // 一枚钱换多件的那部分（一次备够全户撑过安全边际的量）先扣掉全户现有的与同户别人开着的求购量，免得同户几个人各买一整户的量。
  // 阶段性简化（总纲 1.3.3）：盐是开局零成本存货，没有耗材成本与机会成本，卖方保留价只能跟成交均价走，盐价随买方件数跌到约 9 铜/kg（#121 约 24）；
  // 同户成员随身带的盐，别的成员此刻拿不到，会有约 5% 的零星户间转售。退场里程碑：产盐或进货的真实成本链与镇民日常收入落地后复校盐价；家户共享优化后收敛转售。
  const resource = resourceOfItem(engine, own);
  const room = n - ownedCount(engine, state, id, resource) - sought(engine, state, id, resource);
  const each = minQty(minQty(n, n / purse), room > 0n ? room : 0n);
  return { purse, q: q > each ? q : each, n };
}

/**
 * 不致死的需要按花钱成本（或物理质量）权重分到的钱，至少 1 枚（见 allowance）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses @param {string} own @param {bigint} n @param {string} coin 哪种钱 @param {bigint} w 能动用的数
 * @param {Record<string, Record<string, {item: string}>>} known @returns {bigint}
 */
function weightedShare(engine, state, id, at, courses, own, n, coin, w, known) {
  const places = Object.keys(known).sort();
  const free = freeFor(engine, state, id, at);
  /** @type {Map<string, bigint>} 物品 → 撑过安全边际要几件 */
  const basket = new Map([[own, n]]);
  for (const x of courses.filter((y) => deadly(courses, y))) {
    const item = places.map((p) => known[p][x.row.id]?.item).find((i) => i !== undefined);
    if (item === undefined || free.has(item)) continue;
    const each = pieceRelief(engine, state, id, item, x);
    if (each <= 0n) continue;
    const last = piecesToLast(engine, state, id, x, each);
    if (last > (basket.get(item) ?? 0n)) basket.set(item, last);
  }
  const rows = [...basket].map(([item, pieces]) => ({ item, pieces, price: referencePrice(engine, state, id, at, resourceOfItem(engine, item), coin) }));
  const priced = rows.every((r) => r.price !== null);
  const scale = priced ? rows.reduce((p, r) => p * Object(r.price).qty, 1n) : 1n;
  const weights = rows.map((r) => ({ item: r.item, weight: priced
    ? r.pieces * Object(r.price).price * (scale / Object(r.price).qty)
    : r.pieces * BigInt(fixedUnits8(Number(Object(dimOrNull(engine, state, kindOfEntity(engine, state, r.item), r.item, 'massKg')).value))) }));
  const total = weights.reduce((sum, r) => sum + r.weight, 0n);
  const mine = Object(weights.find((r) => r.item === own)).weight;
  const share = ceilDiv(w * mine, total);
  return share > 1n ? share : 1n;
}

/**
 * 参照价的原始比率（qty 件要 price 枚；没有即 null），依次取：本人还记得的亲历最近一笔、此地别人卖单里每件要价最低的一张（都经 priceBeliefs）。
 * 别人没成交的求购单、议价串里的还价都不算市价（李白 12-03：否则同处买方互相抬价；12-07 裁定 ③）。
 * 阶段性简化（总纲 1.3.3）：参照价只取亲历与眼前、不含传闻；原因与前置依赖：成交价的转述未建（成交双方当面只转客观见闻，knowing.mjs#TALK）；退场里程碑：成交价转述落地后接入听闻市价。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {string} coin @returns {{qty: bigint, price: bigint} | null}
 */
function referencePrice(engine, state, id, at, resource, coin) {
  const facts = priceBeliefs(engine, state, id, resource, coin, at);
  // 易物用在场实物报价，不把一次偶合的物物比例当成长期币价。
  const last = (isMedium(engine, coin) ? facts.trades[0] : undefined) ?? facts.asks[0];
  return last === undefined ? null : { qty: last.qty, price: last.price };
}

/** 本人拿 coin 换 q 件 resource 大约要多少钱（referencePrice 折到 q 件，向上取整；没有即 null）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} resource @param {string} coin @param {bigint} q @returns {bigint | null} */
function referenceTotal(engine, state, id, at, resource, coin, q) {
  const ref = referencePrice(engine, state, id, at, resource, coin);
  return ref === null ? null : ceilDiv(ref.price * q, ref.qty);
}

/**
 * q 件的出价上限（求购单与应卖单同一处判；李白 12-03 裁定 A、12-04 单位无关裁定）。W 是出价账户余额；cap = min(W, ⌈W × q ÷ n⌉)（q、n 同比例缩放结果不变）：钱要匀给撑过安全边际的 n 件，不为眼前这一口全押。
 * 随严重度 s（0 到 1）线性递进、向上取整：没有参照价从 1 到 cap；参照价不高于 cap 从参照价到 cap；参照价高于 cap 从 cap 追到 min(W, 参照价)。
 * 没有钱（W 不是正整数）出不了价，直接拒（总纲 1.3.4：不静默给一个超过 W 的 1）。
 * @param {bigint} w @param {bigint} q @param {bigint} n @param {bigint | null} ref @param {bigint} s @returns {bigint}
 */
export function bidTotal(w, q, n, ref, s) {
  if (typeof w !== 'bigint' || w < 1n) throw new KernelError('E-EFF-PARAM', {}, `bidTotal: balance ${String(w)} cannot back a bid`);
  const cap = minQty(w, ceilDiv(w * q, n));
  const least = minQty(cap, ref ?? 1n);
  const lo = least > 1n ? least : 1n;
  const most = minQty(w, ref ?? cap);
  const hi = cap > most ? cap : most;
  const one = BigInt(fixedUnits8(1));
  const t = s < 0n ? 0n : s > one ? one : s;
  return lo + ceilDiv((hi - lo) * t, one);
}

/**
 * 没钱时在市集用随身余货出价。留足自用、同户挂单和本次生产所需，每种实物只担保一张单。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses
 * @param {ReadonlySet<string> | null} protect @param {ReadonlyMap<string,Bid>} out @param {string} want
 */
function bidFunds(engine, state, id, at, courses, protect, out, want) {
  const coin = payingAccount(engine, state, id, want);
  if (coin || protect === null) return coin;
  const pantry = pantryOf(engine, state, id, at);
  for (const a of inHand(engine, state, id)) {
    const r = a.resource;
    if (r === want || protect.has(r) || !availablePiece(engine, state, a.account) || isMedium(engine, r) || !tradable(engine, r)) continue;
    if ([...out.values()].some((b) => b.resource !== want && parseAccount(engine, b.pay.account).resource === r)) continue;
    if (reliefOf(engine, state, id, r, courses).some(({ c }) => c.s > 0n && c.s >= (perceivedAt8(engine, state, id, c.row) ?? 0n))) continue;
    const surplus = pantry.spare(r) || readyToSell(engine, state, id, r, courses);
    const balance = minQty(a.balance, surplus - committed(engine, state, id, r, at, false));
    if (balance > 0n) return { account: a.account, balance };
  }
  return null;
}

/**
 * 补不了的需要各想挂的求购单（每种货一张，取各条里最重的严重度与最多的件数）：要的货取本人记得的、能补这条需要的东西（按地点代号序第一处）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {Record<string, Record<string, {item: string}>>} known @param {ReadonlySet<string> | null} protect @returns {Map<string, Bid>}
 */
function bidsFor(engine, state, id, at, unmet, courses, known, protect) {
  /** @type {Map<string, {deadly: boolean, total: bigint}>} */
  const ranks = new Map();
  /** @type {Map<string, Bid>} */
  const out = new Map();
  for (const c of unmet) {
    const place = Object.keys(known).sort().find((p) => known[p][c.row.id] !== undefined);
    if (place === undefined) continue;
    const item = known[place][c.row.id].item;
    const resource = readable(() => resourceOfItem(engine, item));
    const piece = pieceRelief(engine, state, id, item, c);
    if (resource === null || piece <= 0n) continue;
    const pay = bidFunds(engine, state, id, at, courses, protect, out, resource);
    if (pay === null) continue;
    const { purse, q, n } = allowance(engine, state, id, at, courses, c, item, piece, pay, known);
    if (q < 1n) continue;
    // 同一种货补得了几条需要时，整张单子取其中一条的 (件数, 严重度, 件数基数, 可动用的钱)，不跨条拼字段（李白 12-04 裁定 3）：
    // 致死的优先；同级取出价总额高的那条。
    const rank = { deadly: deadly(courses, c), total: bidTotal(purse, q, n, referenceTotal(engine, state, id, at, resource, parseAccount(engine, pay.account).resource, q), c.s) };
    const had = ranks.get(resource);
    if (had !== undefined && (had.deadly === rank.deadly ? had.total >= rank.total : had.deadly)) continue;
    ranks.set(resource, rank);
    out.set(resource, { resource, q, s: c.s, n, purse, pay });
  }
  return out;
}

/** 缺件并进想挂的求购单（付不出钱的不挂）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {Map<string, Bid>} out @param {ReadonlyArray<Lack>} lacks @param {ReadonlyArray<Course>} courses @param {ReadonlySet<string> | null} protect */
function withLacks(engine, state, id, out, lacks, courses, protect) {
  for (const l of lacks) {
    const pay = bidFunds(engine, state, id, clockMinute(engine, state), courses, protect, out, l.resource);
    if (pay !== null && !out.has(l.resource)) out.set(l.resource, { ...l, purse: pay.balance, pay });
  }
  return out;
}

/**
 * 买：补不了的需要，同地有卖单给出能补它的货、本人付得起、每件要价不高于本人此刻每件出价的，按每件要价从低到高应一张。成交即 true（本人随即再拿主意吃上）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {Record<string, Record<string, {item: string}>>} known @param {TradeEvent[]} events @param {ReadonlyArray<Lack>} [lacks] @returns {boolean}
 */
export function buyFromAsks(engine, state, id, at, unmet, courses, known, events, lacks = []) {
  if ((unmet.length === 0 && lacks.length === 0) || offersStanding(engine, state, id, at).length === 0) return false;
  // 拿得出手的账户读一次（同一挑户口 ledger.mjs#inHand，余额多的在前）：每张单取这种钱里付得起的头一户。
  const mine = inHand(engine, state, id);
  const fits = offersStanding(engine, state, id, at).flatMap((o) => {
    const pay = mine.find((a) => a.resource === o.want.resource && a.balance >= o.want.qty);
    if (pay === undefined) return [];
    // 每件要价 want.qty ÷ give.qty 不高于本人每件出价 bid ÷ q（取各条里每件出价最高的一条，buyTerms；出价照这张单的件数读，willingAt）。付不付得出由上面的付款账户余额管。
    const terms = buyTerms(engine, state, id, at, o, unmet, courses, known, lacks, pay);
    return terms !== null && o.want.qty * terms.q <= willingAt(terms, o.give.qty, terms.s) * o.give.qty ? [{ o, from: pay.account }] : [];
  }).sort((a, b) => {
    const x = a.o.want.qty * b.o.give.qty;
    const y = b.o.want.qty * a.o.give.qty;
    return x < y ? -1 : x > y ? 1 : a.o.seq - b.o.seq;
  });
  return fits.some(({ o, from }) => attempt(engine, state, events, (tx) => { acceptOffer(engine, state, { offer: o.id, from }, tx); }));
}

/** 买方对一张卖单的出价条件：q 件、可动用的钱 purse、撑过安全边际的件数 n、严重度 s、参照价 ref（q 件的钱数，没有为 null）。 @typedef {{q: bigint, purse: bigint, n: bigint, s: bigint, ref: bigint | null}} BuyTerms */

/**
 * 本人为什么想买 o 交出的货、肯出多少（买卖单与议价同一处判）：想买的缘由是补得了哪条补不了的需要（q = 填平亏空的件数，钱按 allowance 分）或缺着这种器物（q = 缺的件数，照整户余额）；
 * 出价与求购单同一处算（bidTotal），照 o 交出的件数读（willingAt），W 是付款那一户随身账户的余额。几条缘由取此刻每件出价最高的一条（平手取先列的）；o 要的不是交换媒介、交出的货本人用不上即 null。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {Offer} o @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses
 * @param {Record<string, Record<string, {item: string}>>} known @param {ReadonlyArray<Lack>} lacks @param {{account: string, balance: bigint}} pay @returns {BuyTerms | null}
 */
function buyTerms(engine, state, id, at, o, unmet, courses, known, lacks, pay) {
  if (!isMedium(engine, o.want.resource)) return null;
  const item = physicalItemOf(engine, o.give.resource);
  const helps = item === null ? [] : unmet.flatMap((c) => {
    const piece = pieceRelief(engine, state, id, item, c);
    return piece > 0n ? [{ c, piece }] : [];
  });
  const reasons = [...helps, ...lacks.filter((l) => l.resource === o.give.resource)];
  /** @type {BuyTerms | null} */
  let best = null;
  for (const r of reasons) {
    const { purse, q, n, s } = 'c' in r ? { ...allowance(engine, state, id, at, courses, r.c, String(item), r.piece, pay, known), s: r.c.s } : { ...r, purse: pay.balance };
    const t = { q, purse, n, s, ref: referenceTotal(engine, state, id, at, o.give.resource, o.want.resource, q) };
    if (best === null || willingAt(t, o.give.qty, t.s) * best.q > willingAt(best, o.give.qty, best.s) * q) best = t;
  }
  return best;
}

/** 买方按让步进度 t（定点 0 到 1）此刻对 q 件肯出的钱（bidTotal；t = 严重度即一口价时的出价）。 @param {BuyTerms} b @param {bigint} t */
const bidAt = (b, t) => bidTotal(b.purse, b.q, b.n, b.ref, t);

/**
 * 买方按让步进度 t 对 q 件肯出的钱，照眼前这张卖单交出的件数 g 读（挑缘由、应卖单、当面议价三处同一个读口；李白 12-11 裁定 r5）。
 * 卖单不超过本人这次要的量（g ≤ q，拆批买）且有参照价：上限取参照价本身（不低于 bidAt 的上限），不先被这次能动用的钱 purse 截住再去折单价——
 *   钱不够一次买齐所缺的人，照参照价买一小批是买得起的；下限与递进同 bidTotal（从 bidAt 的下限按 t 线性递进、向上取整）。真付不付得出由付款账户的余额管（buyFromAsks、asBuyer 各自核），贵于参照价的单照样不接。
 * 卖单超过要的量、或没有参照价：照 bidAt（上限不超过 purse），不拿别处的钱去买超量的货。
 * @param {BuyTerms} b @param {bigint} g @param {bigint} t @returns {bigint}
 */
function willingAt(b, g, t) {
  if (g > b.q || b.ref === null) return bidAt(b, t);
  const one = BigInt(fixedUnits8(1));
  const lo = bidAt(b, 0n);
  const capped = bidAt(b, one);
  const hi = b.ref > capped ? b.ref : capped;
  const c = t < 0n ? 0n : t > one ? one : t;
  return lo + ceilDiv((hi - lo) * c, one);
}

/** 旧单的到期盖得住新到期（不会先于本人下一次拿主意过期、留出无单空窗）。 @param {number} old @param {number} expires */
const covers = (old, expires) => old >= expires;

/**
 * 单子的到期：本人下一次拿主意的后一分钟（那一刻单子还开着，同样的条件原号续期）；没有下一次拿主意的时刻，即从此刻起照缺省时长摆
 * （offers.mjs#defaultMinutes，与玩家界面预填的同一个数）——每张单都有到期时刻，没有不过期的单（玩家与居民同一条）。
 * @param {TradeMindEngine} engine @param {number} at @param {number | null} next @returns {number}
 */
const lapse = (engine, at, next) => (next === null ? at + defaultMinutes(engine) : next + 1);

/** 条件没变的旧单留下：到期盖得住就不动，盖不住原号续期。留住了即 true。 @param {TradeMindEngine} engine @param {object} state @param {Offer} o @param {number} until @param {TradeEvent[]} events */
const keep = (engine, state, o, until, events) => covers(o.expiresAtMinute, until)
  || attempt(engine, state, events, (tx) => { renewOffer(engine, state, { offer: o.id, by: o.maker, expiresAtMinute: until }, tx); });

/**
 * 对账本人的求购单：补不了的需要想挂的单与本人仍 open、未到期的单比，(地点, 付款账户, 出价, 件数) 都一样的原号续到 lapse(expires)（收货账户不比：货到时进哪一批由唯一入账点现定），不一样或不再想要的撤掉，缺的挂上。
 * 已到期的旧单不撤（账簿下一次写入时自会标 expired）。hold 为真（本人此刻正在当面议价）时，还作数、还在这儿、还要这种货的旧单原号留着，不比出价与件数。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses
 * @param {Record<string, Record<string, {item: string}>>} known @param {number | null} expires @param {TradeEvent[]} events @param {ReadonlyArray<Lack>} [lacks] @param {boolean} [hold] @param {ReadonlySet<string> | null} [protect] 在集市时传入本轮留用货种
 */
export function reconcileBids(engine, state, id, at, unmet, courses, known, expires, events, lacks = [], hold = false, protect = null) {
  const mine = ownOffers(engine, state, id, at).filter((o) => o.replyTo === null && !isMedium(engine, o.want.resource));
  if (unmet.length === 0 && lacks.length === 0 && mine.length === 0) return [];
  const wanted = withLacks(engine, state, id, bidsFor(engine, state, id, at, unmet, courses, known, protect), lacks, courses, protect);
  const here = whereOf(engine, state, id)?.[0] ?? null;
  /** @type {Set<string>} */
  const kept = new Set();
  const until = lapse(engine, at, expires);
  const priceOf = (/** @type {Bid} */ b) => {
    const coin = parseAccount(engine, b.pay.account).resource;
    return bidTotal(b.purse, b.q, b.n, referenceTotal(engine, state, id, at, b.resource, coin, b.q), b.s);
  };
  for (const o of mine) {
    const b = wanted.get(o.want.resource);
    // 正在当面议价（hold）：这张单还作数、还在这儿、还要这种货，就原号留着，不为出价或件数的微小漂移撤旧挂新（换号会让别人把它当新单重新开谈）。
    // 单上的账户串用时解析到此刻随身的那一户（offers.mjs#giveLot）：合堆换了户不算条件变了。收货户不比：货到时进哪一批由唯一入账点现定，单上记的那一串不决定去向。
    // 易物时愿付量是上限。同一批货换同样的缺口，旧价仍付得起就原号续期，不跟自己抬价。
    const money = isMedium(engine, o.give.resource);
    const same = (hold && money) || (b !== undefined && giveLot(engine, state, o) === b.pay.account && o.want.qty === b.q
      && (money ? o.give.qty === priceOf(b) : o.give.qty <= priceOf(b)));
    if (b !== undefined && !kept.has(b.resource) && o.place === here && same && keep(engine, state, o, until, events)) { kept.add(b.resource); continue; }
    attempt(engine, state, events, (tx) => { cancelOffer(engine, state, { offer: o.id, by: id }, tx); });
  }
  /** @type {string[]} */
  const deferred = [];
  for (const b of wanted.values()) {
    if (kept.has(b.resource) || (expires !== null && expires <= at)) continue;
    const { purpose, resource } = parseAccount(engine, b.pay.account);
    // 易物须双方当场交割。正忙时不新开一张到下次决定前都接不了的单，
    // 也不把为这笔求购留的货改挂现金卖单。原单仍照常续期或撤回。
    if (!isMedium(engine, resource) && isBusy(engine, state, id)) {
      deferred.push(resource);
      continue;
    }
    attempt(engine, state, events, (tx) => {
      postOffer(engine, state, { from: b.pay.account, qty: priceOf(b), wantTo: intoHand(engine, state, id, b.resource, purpose, tx), wantQty: b.q, expiresAtMinute: until }, tx);
    });
  }
  return deferred;
}

/**
 * 本人还记得的、在 market 亲自成交过的、拿 resource 换交换媒介的最近一笔（件数、钱种与钱数；经 priceBeliefs，各钱种比时刻、序号取最近）。没有即 null。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} market @param {string} resource @param {number} at @returns {{qty: bigint, coin: string, price: bigint} | null}
 */
function seenPrice(engine, state, id, market, resource, at) {
  /** @type {{qty: bigint, coin: string, price: bigint, atMinute: number, seq: number} | null} */
  let best = null;
  for (const coin of mediaOf(engine)) {
    if (coin === resource) continue;
    const t = priceBeliefs(engine, state, id, resource, coin, at).trades.find((x) => x.place === market);
    if (t !== undefined && (best === null || t.atMinute > best.atMinute || (t.atMinute === best.atMinute && t.seq > best.seq))) best = { qty: t.qty, coin, price: t.price, atMinute: t.atMinute, seq: t.seq };
  }
  return best === null ? null : { qty: best.qty, coin: best.coin, price: best.price };
}

/** 资源词表里的交换媒介（isMedium；世界数据只读，算一次），按代号排。 @param {TradeMindEngine} engine @returns {readonly string[]} */
const mediaOf = (engine) => worldMemo(Object(engine.docData), [MEDIA_MEMO], () => Object.freeze(Object.keys(Object(Object(Object(Object(engine.vocab).families)[FAM.resource]).entries)).filter((r) => isMedium(engine, r)).sort()));
const MEDIA_MEMO = 'rules/economy/trade-mind.mjs#mediaOf';

/**
 * 对账本人的卖单（见文件头 ④）：站在市集上、随身有超出自家边际的货、且在这儿亲自成交过这种货，就照那一笔挂一张；其余本人的卖单撤掉。到期同求购单。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {string | null} market @param {ReadonlyArray<Course>} courses @param {number | null} expires @param {TradeEvent[]} events
 * @param {ReadonlySet<string> | null} [protect] 活单及即将制作的货要留用的物品
 */
export function reconcileAsks(engine, state, id, at, market, courses, expires, events, protect = null) {
  const sales = ownOffers(engine, state, id, at).filter((o) => o.replyTo === null && !isMedium(engine, o.give.resource));
  const mine = sales.filter((o) => isMedium(engine, o.want.resource));
  const pledged = new Set(sales.filter((o) => !isMedium(engine, o.want.resource)).map((o) => o.give.resource));
  const here = whereOf(engine, state, id)?.[0] ?? null;
  const carried = market === null || here !== market ? [] : accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose) && lotSpot(engine, state, a.account) === null);
  const pantry = carried.length === 0 ? null : pantryOf(engine, state, id, at);
  /** @type {Set<string>} */
  const wanted = new Set();
  const until = lapse(engine, at, expires);
  for (const a of carried) {
    if (pantry === null || wanted.has(a.resource) || pledged.has(a.resource) || protect?.has(a.resource)) continue;
    const seen = seenPrice(engine, state, id, String(market), a.resource, at);
    if (seen === null || a.balance < seen.qty || !availablePiece(engine, state, a.account) || (pantry.spare(a.resource) || readyToSell(engine, state, id, a.resource, courses)) - committed(engine, state, id, a.resource, at, false) < seen.qty) continue;
    wanted.add(a.resource);
    const old = mine.find((o) => giveLot(engine, state, o) === a.account && o.place === here && o.give.qty === seen.qty && o.want.resource === seen.coin && o.want.qty === seen.price);
    if (old !== undefined && keep(engine, state, old, until, events)) { mine.splice(mine.indexOf(old), 1); continue; }
    if (expires !== null && expires <= at) continue;
    attempt(engine, state, events, (tx) => {
      postOffer(engine, state, { from: a.account, qty: seen.qty, wantTo: intoHand(engine, state, id, seen.coin, a.purpose, tx), wantQty: seen.price, expiresAtMinute: until }, tx);
    });
  }
  for (const o of mine) attempt(engine, state, events, (tx) => { cancelOffer(engine, state, { offer: o.id, by: id }, tx); });
}

/**
 * 本人站在 market 上亲眼看到别人挂着求购的货与件数（包括以物换物的单）。不在场什么也看不到。
 * 读的是眼前的行情（social/observer.mjs#marketHere，与到场记进知情库的同一份）：定向给别人的单本人看不见、挂单人走开了的单不算有人要（李白 12-12 裁定）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} market @param {number} at @param {ReadonlyArray<Course>} [_courses] 现在判交换媒介不读需要，保留位置不改调用面 @returns {Map<string, bigint> | null} 不在场为 null
 */
export function demandAt(engine, state, id, market, at, _courses) {
  return spotOf(engine, state, id) === market ? marketHere(engine, state, id, at).bids : null;
}

/** 本人还记得自己在 market 亲自成交过没有（知情库亲历成交，social/observer.mjs#tradesRecalled）。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string} market @param {number} at */
export const tradedAt = (engine, state, id, market, at) => tradesRecalled(engine, state, id, at).some((t) => t.place === market);

/**
 * 议价节奏（act/mind.mjs#decideOnce 给）：press 是卖方的迫切度（缺钱又有补不了的需要时取其中最重的严重度，否则 0；买方用自己那条需要的严重度）；
 * horizon 是本人必须走开的时刻（身体下一次变重一档、集日散场，取早者；都没有为 null）。
 * @typedef {{press: bigint, horizon: number | null}} Pace
 */
/** 议价时决策层给的本人此刻的情形（买的缘由同 buyFromAsks，手边账户同 sellSurplus；sellAt 同 reconcileAsks 的 market：本人此刻出来挣钱时所在的市集，否则 null）。
 * @typedef {{courses: ReadonlyArray<Course>, unmet: ReadonlyArray<Course>, lacks: ReadonlyArray<Lack>, known: Record<string, Record<string, {item: string}>>, pace: Pace, hand: () => string[], sellAt: string | null}} Haggle */
/** 对一句话拿的主意：接（accept）、还一句（counter）或走开（walk，什么也不写，任对方那句到期）。 @typedef {{kind: 'accept' | 'counter' | 'walk', o: Offer, run: (tx: unknown) => Offer | null}} Plan */
/** 议价这一回的结果：bought 本人买到了货（随即再想）；sold 买到本人货的人；waiting 本人说出、等对方答的那句（没有为 null）；spoke 本人此刻正在当面议价（有人对本人还价、或本人在等答话）。 @typedef {{bought: boolean, sold: string[], waiting: Offer | null, spoke: boolean}} HaggleOut */

/** 走开：什么也不写。 @param {Offer} o @returns {Plan} */
const walk = (o) => ({ kind: 'walk', o, run: () => null });

/**
 * 让步进度 t（定点，0 到 1）= max(严重度 s, 已谈分钟 ÷ 从开谈到本人必须走开的分钟)；必须走开的时刻已到即 1（最后价），没有时限即只看 s。
 * @param {bigint} s @param {number} start @param {number} at @param {number | null} horizon @returns {bigint}
 */
function concede(s, start, at, horizon) {
  const one = BigInt(fixedUnits8(1));
  const time = horizon === null ? 0n : horizon <= at ? one : fixedDivide8(BigInt(fixedUnits8(at - start)), BigInt(fixedUnits8(horizon - start)));
  const t = s > time ? s : time;
  return t < 0n ? 0n : t > one ? one : t;
}

/**
 * 本人就 o 所在这一串开谈的时刻。摆出头一张单的人（根单方）：从他摆出那张单的时刻起算（李白 12-11 整体裁定 2），牌子摆了多久就是等了多久，被搭话时照算进让步进度。
 * 来搭话的人（李白 12-10 裁定甲）：本人在这一串里头一回开口或被搭话的那句说出的时刻（offers.mjs#talkBegan）；还没谈过即此刻。
 * 谈崩走开后对同一张单再开口，已谈的时间照算、不归零，与「本人上一句」（lastSaid）同口径跨次保留，于是越拖越肯让，不会在同一张长挂单上永远挪不动。
 * @param {TradeMindEngine} engine @param {object} state @param {Offer} o @param {string} id @param {number} at @returns {number}
 */
function talkStart(engine, state, o, id, at) {
  // 这一串的头一张是不是本人摆的：自己摆的单自己知道（offers.mjs#ownOffer，自知）；不是本人的头一张不去读它。
  const root = ownOffer(engine, state, id, o.thread ?? o.id);
  if (root !== null) return root.createdAtMinute;
  return talkBegan(engine, state, o.thread ?? o.id, id) ?? at;
}

/**
 * 串里对方这句 o 回的那句（本人上一句）与对方再上一句；没有为 null。只读本人亲历的串史，不另记：本人上一句是本人自己说过的（offers.mjs#ownOffer，自知；已闭的上一句仍读得到），
 * 对方再上一句是本人当时答的那一张（offers.mjs#answeredBy：听完了才答得了，本人听过的）。别人之间的话、本人没听过的话读不到。
 * o 是摆着的单（本人要开谈）时，本人上一句是本人在这一串里说过、对方没答或已走开的最后一句（offers.mjs#lastSaid）：再开口只能朝对方挪。
 * @param {TradeMindEngine} engine @param {object} state @param {Offer} o @param {string} id
 */
function lastWords(engine, state, o, id) {
  if (o.replyTo === null) return { own: lastSaid(engine, state, o.id, id), theirs: null };
  const own = ownOffer(engine, state, id, o.replyTo);
  const before = own === null ? null : answeredBy(engine, state, own);
  return { own, theirs: before !== null && before.maker === o.maker ? before : null };
}

/**
 * 卖方答一张拿交换媒介求购本人货的单或还价 o（见文件头 ⑦）：给出货的随身批次、货肯不肯出手（spareFor）、认识这种钱（保留价不是 null）都得有，否则走开。
 * 见过价：底价 L = 保留价，开口 A = 本人还记得的最近一笔卖价折到这次的件数（不低于 L），没卖过即 A = L。没见过价：A = buyBack，L = max(耗材价, 1)（reserveOf 的 least）。
 * 此刻开价 p = A − (A − L) × t，往上取整，不高于本人上一句。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {Offer} o @param {Haggle} h @returns {Plan}
 */
function asSeller(engine, state, id, at, o, h) {
  const goods = o.want.resource;
  const coin = o.give.resource;
  const k = o.want.qty;
  const from = handing(engine, state, id, goods, k);
  if (from === undefined || !spareFor(engine, state, id, o, new Map([[goods, -k]]), h.courses, at)) return walk(o);
  const reserve = reserveOf(engine, state, id, at, goods, k, coin, h.courses);
  if (reserve.floor === null) return walk(o);
  // 见过价：底价是保留价，开口是最近卖价（不低于底价）。没见过价（李白 12-10 裁定 3）：开口是买回来肯掏的钱（buyBack），当面议价时底价随让步朝 max(耗材价, 1) 走，第一笔成交价由谈出来。
  const sold = priceBeliefs(engine, state, id, goods, coin, at).trades.find((x) => x.side === SOLD);
  const floor = reserve.seen ? reserve.floor : reserve.least;
  const seen = !reserve.seen || sold === undefined ? reserve.floor : ceilDiv(sold.price * k, sold.qty);
  const open = seen > floor ? seen : floor;
  const one = BigInt(fixedUnits8(1));
  const t = concede(h.pace.press, talkStart(engine, state, o, id, at), at, h.pace.horizon);
  const { own, theirs } = lastWords(engine, state, o, id);
  const last = own === null ? null : ceilDiv(own.want.qty * k, own.give.qty);
  const want = open - ((open - floor) * t) / one;
  const p = last !== null && want > last ? last : want;
  const x = o.give.qty;
  // 对方这句每件给的钱比他上一句多了才算还在让。
  const theyMoved = theirs === null || x * theirs.want.qty > theirs.give.qty * k;
  const iMove = last === null || p < last;
  if (x >= p || (x >= floor && (!theyMoved || !iMove))) return { kind: 'accept', o, run: (tx) => { acceptOffer(engine, state, { offer: o.id, from: from.account }, tx); return null; } };
  if (!iMove) return walk(o);
  const purpose = parseAccount(engine, from.account).purpose;
  return { kind: 'counter', o, run: (tx) => counterOffer(engine, state, { offer: o.id, from: from.account, qty: k, wantTo: intoHand(engine, state, id, coin, purpose, tx), wantQty: p }, tx) };
}

/**
 * 买方答一张要交换媒介的卖单或还价 o（见文件头 ⑦）：想买的缘由与出价条件同 buyFromAsks（buyTerms），付款取随身这种钱余额最多的一户。
 * 此刻肯出 p = 出价（willingAt：照 o 交出的件数读的 bidTotal）在让步进度 t 时的值、底价 L = 严重度满格时的值，都折到 o 交出的件数、往下取整；不低于本人上一句。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {Offer} o @param {Haggle} h @returns {Plan}
 */
function asBuyer(engine, state, id, at, o, h) {
  const coin = o.want.resource;
  const g = o.give.qty;
  const pay = handing(engine, state, id, coin, 1n, false);
  if (pay === undefined) return walk(o);
  const terms = buyTerms(engine, state, id, at, o, h.unmet, h.courses, h.known, h.lacks, pay);
  if (terms === null) return walk(o);
  const one = BigInt(fixedUnits8(1));
  const t = concede(terms.s, talkStart(engine, state, o, id, at), at, h.pace.horizon);
  const { own, theirs } = lastWords(engine, state, o, id);
  const last = own === null ? null : (own.give.qty * g) / own.want.qty;
  const offer = (willingAt(terms, g, t) * g) / terms.q;
  const ceiling = (willingAt(terms, g, one) * g) / terms.q;
  const p = last !== null && offer < last ? last : offer;
  const x = o.want.qty;
  // 对方这句每件要的钱比他上一句少了才算还在让。
  const theyMoved = theirs === null || x * theirs.give.qty < theirs.want.qty * g;
  const iMove = last === null || p > last;
  if ((x <= p || (x <= ceiling && (!theyMoved || !iMove))) && x <= pay.balance) return { kind: 'accept', o, run: (tx) => { acceptOffer(engine, state, { offer: o.id, from: pay.account }, tx); return null; } };
  if (!iMove || p < 1n || p > pay.balance) return walk(o);
  const purpose = parseAccount(engine, pay.account).purpose;
  return { kind: 'counter', o, run: (tx) => counterOffer(engine, state, { offer: o.id, from: pay.account, qty: p, wantTo: intoHand(engine, state, id, o.give.resource, purpose, tx), wantQty: g }, tx) };
}

/**
 * 答一句以物易物（两腿都不是交换媒介，或都是）的还价：按「够吃几天」比（maySell 里的 worthTaking），合算就接，不合算走开；不再还（见文件头 ⑦）。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {Offer} o @param {Haggle} h @returns {Plan}
 */
function asTrader(engine, state, id, at, o, h) {
  const from = handing(engine, state, id, o.want.resource, o.want.qty);
  if (from === undefined || !maySell(engine, state, id, o, new Map([[o.want.resource, -o.want.qty]]), h.courses, at)) return walk(o);
  return { kind: 'accept', o, run: (tx) => { acceptOffer(engine, state, { offer: o.id, from: from.account }, tx); return null; } };
}

/** 对 o 拿主意：拿交换媒介求购本人货的按卖方答，要交换媒介卖货的按买方答，其余按以物易物答。 @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {Offer} o @param {Haggle} h @returns {Plan} */
function planFor(engine, state, id, at, o, h) {
  const paysMedium = isMedium(engine, o.give.resource);
  const wantsMedium = isMedium(engine, o.want.resource);
  if (paysMedium && !wantsMedium) return asSeller(engine, state, id, at, o, h);
  if (wantsMedium && !paysMedium) return asBuyer(engine, state, id, at, o, h);
  return asTrader(engine, state, id, at, o, h);
}

/** 摆着的单 o 属于哪一对交换：对方交出的资源->对方要的资源（haggle 面里的键）。 @param {Offer} o @returns {string} */
const pairOf = (o) => `${o.give.resource}->${o.want.resource}`;

/** 本人在这儿谈过、没谈成的那一档：一张单两腿的件数串（对方交出 give 件、要 want 件）。 @typedef {{give: string, want: string}} HaggleMark */

/**
 * 本人还记得的、在 spot 当面谈过的各对交换里最划算的那一档（知情库 haggle 面；没有即空）。只读。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {string | null} spot @param {number} at @returns {Readonly<Record<string, HaggleMark>>}
 */
function haggleMarks(engine, state, id, spot, at) {
  const f = spot === null ? null : recall(engine, state, id, spot, ASPECT.haggle, at);
  return f === null ? {} : Object(f.v);
}

/**
 * 摆着的单 o 比记着的那一档 mark 对本人严格更划算：对方每要一件、肯交出的更多（卖方看求购单即每件出价更高，买方看卖单即每件要价更低；交叉相乘，不做除法）。没有记着的即算更划算。
 * @param {Offer} o @param {HaggleMark | undefined} mark @returns {boolean}
 */
const beats = (o, mark) => mark === undefined || o.give.qty * readQty(mark.want, 'knowing.haggle.want') > readQty(mark.give, 'knowing.haggle.give') * o.want.qty;

/**
 * 记下本人在这儿对摆着的单 o 当面开了口（知情库 haggle 面，主体 = 这处；经 knowing.mjs#witness 写，亲历）：同一对交换只留对本人最划算的那一档。
 * 之后比它不严格更划算的单不再开口（opening）；成交或睡下即翻篇（knowing.mjs#forgetAspect）。没有知情库的实体不记。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {Offer} o @param {unknown} tx
 */
function noteHaggle(engine, state, id, at, o, tx) {
  if (o.place === null || !mayKnow(engine, state, id)) return;
  const marks = haggleMarks(engine, state, id, o.place, at);
  if (!beats(o, marks[pairOf(o)])) return;
  witness(engine, state, id, o.place, ASPECT.haggle, { ...marks, [pairOf(o)]: { give: String(o.give.qty), want: String(o.want.qty) } }, at, VIA.did, false, tx);
}

/**
 * 站着等答话时保住自己摆着的单（act/mind.mjs#decideOnce 等答话那一回调；李白 12-11 整体裁定 3）：本人在这儿还作数、不晚于 by（等的那句到期的时刻）就到期的摆着的单，
 * 原号续到 next 的后一分钟（lapse，同对账时的到期口径），不比价、不撤、不新挂、不缩短。不续的话它们会在等答话的两句话工夫里到期，回头同样的条件只能另开新号，别人又把它当新单来谈。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {number} by @param {number} next 本人照常下一次拿主意的时刻（须晚于 by） @param {TradeEvent[]} events
 */
export function holdListings(engine, state, id, at, by, next, events) {
  const here = whereOf(engine, state, id)?.[0] ?? null;
  for (const o of ownOffers(engine, state, id, at)) {
    if (o.replyTo !== null || o.place !== here || o.expiresAtMinute > by) continue;
    attempt(engine, state, events, (tx) => { renewOffer(engine, state, { offer: o.id, by: id, expiresAtMinute: lapse(engine, at, next) }, tx); });
  }
}

/**
 * 讨价还价（见文件头 ⑦；act/mind.mjs#decideOnce 在应单、买单之后调）。先答已听到的、定向给本人的还价（眼前听完了的话，observer.mjs#wordsHeard；能接的先接，按序号；都接不了就还第一句还得动的），
 * 本人没在谈、也没人对本人还价时，再对此地一张一口价接不下来的单开谈：有补不了的需要或缺件的按买方挑每件要价最低的卖单，否则按卖方挑报酬最高的求购单（byWorth）。
 * 一人同一时刻只谈一串：本人还有说出、对方没答的那句即什么也不做。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {Haggle} h @param {TradeEvent[]} events @returns {HaggleOut}
 */
export function haggle(engine, state, id, at, h, events) {
  const pending = pendingCounter(engine, state, id, at);
  if (pending !== null) return { bought: false, sold: [], waiting: pending, spoke: true };
  const heardNow = wordsHeard(engine, state, id, at);
  const spoke = heardNow.length > 0;
  const plans = spoke ? heardNow.map((o) => planFor(engine, state, id, at, o, h)) : opening(engine, state, id, at, h);
  for (const kind of ['accept', 'counter']) {
    for (const plan of plans.filter((x) => x.kind === kind)) {
      /** @type {Offer | null} */
      let said = null;
      // 对摆着的单开了口（不是答别人的话）：同一笔里记下谈过这一档（noteHaggle）。
      if (!attempt(engine, state, events, (tx) => { said = plan.run(tx); if (!spoke && kind === 'counter') noteHaggle(engine, state, id, at, plan.o, tx); })) continue;
      const buying = isMedium(engine, plan.o.want.resource) && !isMedium(engine, plan.o.give.resource);
      if (kind === 'counter') return { bought: false, sold: [], waiting: said, spoke: true };
      return buying ? { bought: true, sold: [], waiting: null, spoke } : { bought: false, sold: [plan.o.maker], waiting: null, spoke };
    }
  }
  return { bought: false, sold: [], waiting: null, spoke };
}

/**
 * 开谈（haggle）：此地对本人摆着、一口价接不下来的单里挑一张，拿主意只会是还价或走开（能一口接的 buyFromAsks / sellSurplus 已接了）。
 * 不对正跟别人当面议价的人开口（眼前谁在谈：此处投影 observer.mjs#perceive 的 talking）：人家顾不上听，说了也白说；正忙着、做不了主的人的单本来就不在眼前作数的单里（offersStanding），
 * 还价的预核（offers.mjs#requireAnswerable）也拒插话与对忙人开口——这里只是不白起一笔注定被拒的事务。
 * 买：有补不了的需要或缺件时，只看交出的货补得了这些需要或正是缺件的卖单，按每件要价从低到高；
 * 卖：只在本人出来挣钱、站在市集上时（同 reconcileAsks 挂卖单的口径），只看要的是本人随身有的散货的求购单，按报酬从高到低。
 * 只对比本人在这儿谈过的那一档严格更划算的单开口（haggleMarks / beats，见文件头 ⑦）；话头还在的单（本人自己撤回的、对方还过话的，offers.mjs#talkPaused）照旧接着谈，已谈的时间照算（talkStart）。
 * 逐张看、看到头一句还得动的就开口，后面的不再算（一人一串，开了口就站着等答）。先按手上的货与所缺筛、再排序再细算，筛掉的单本来也只会走开，不改结果。
 * @param {TradeMindEngine} engine @param {object} state @param {string} id @param {number} at @param {Haggle} h @returns {Plan[]}
 */
function opening(engine, state, id, at, h) {
  const spot = spotOf(engine, state, id);
  const talking = perceive(engine, state, id, at)?.talking ?? [];
  const here = offersStanding(engine, state, id, at).filter((o) => !talking.includes(o.maker));
  if (here.length === 0) return [];
  // 只对按货筛剩的候选问：先比记着的那一档（一次读出），比不过的才查话头还在不在（串索引直读，不扫整本账簿）。
  const marks = haggleMarks(engine, state, id, spot, at);
  const worthAsking = (/** @type {Offer} */ o) => beats(o, marks[pairOf(o)]) || talkPaused(engine, state, o.id, id);
  if (h.unmet.length > 0 || h.lacks.length > 0) {
    /** @type {Map<string, boolean>} 这种货补不补得了本人补不了的需要或所缺（一种货只判一次） */
    const wanted = new Map();
    const helps = (/** @type {string} */ resource) => {
      if (!wanted.has(resource)) {
        const item = physicalItemOf(engine, resource);
        wanted.set(resource, h.lacks.some((l) => l.resource === resource) || (item !== null && h.unmet.some((c) => pieceRelief(engine, state, id, item, c) > 0n)));
      }
      return wanted.get(resource) === true;
    };
    const asks = here.filter((o) => isMedium(engine, o.want.resource) && !isMedium(engine, o.give.resource) && helps(o.give.resource) && worthAsking(o)).sort((a, b) => {
      const x = a.want.qty * b.give.qty;
      const y = b.want.qty * a.give.qty;
      return x < y ? -1 : x > y ? 1 : a.seq - b.seq;
    });
    for (const o of asks) {
      const plan = asBuyer(engine, state, id, at, o, h);
      if (plan.kind === 'counter') return [plan];
    }
  }
  if (spot === null || spot !== h.sellAt) return [];
  // 手上随身有余额的货物种类（同 asSeller 取出货批次的口径）。
  const carried = new Set(balancesOf(engine, state, h.hand()).filter((x) => availablePiece(engine, state, x.account) && lotSpot(engine, state, x.account) === null).map((x) => parseAccount(engine, x.account).resource));
  const bids = here.filter((o) => isMedium(engine, o.give.resource) && !isMedium(engine, o.want.resource) && carried.has(o.want.resource) && worthAsking(o)).map((o) => ({ o, give: o.give, per: o.want.qty, seq: o.seq }));
  for (const x of bids.sort(byWorth(engine, state, id, at, bids))) {
    const plan = asSeller(engine, state, id, at, x.o, h);
    if (plan.kind === 'counter') return [plan];
  }
  return [];
}
