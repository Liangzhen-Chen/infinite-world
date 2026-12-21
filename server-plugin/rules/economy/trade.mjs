// 双边成交（统一底层设计总纲 1.2、6.3：价格只能从买卖双方的报价与真实成交里产生，引擎不设定价公式）。
// 一笔成交 = 双方各给对方一腿（任意可支配账户里的若干单位：钱买物、以物易物都同构），两腿都经账本 transfer 在调用方同一事务里交割，任一腿被拒整笔回滚。
// 不认谁是化身：玩家与 NPC、NPC 与 NPC 走同一入口；不认任何资源、物品、地点代号。成交记录 tradeLog（唯一写者本文件，state-owners.d/economy.json）
// 只记客观事实（时刻、地点、模拟单元、双方、两腿的资源与数量及计量单位），按观测窗口 rules.valuation.tradeWindowMinutes 滚动清理，不存任何价、率或曲线。
// 价由读者从记录现算（valuation.mjs 的物品估值器经 tradeObservations 读）。
import { KernelError } from '../../kernel/errors.mjs';
import { readPath, writePath, kindOfEntity } from '../../kernel/storage.mjs';
import { activityOf } from '../../kernel/transaction.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { ruleValue } from '../load/registry.mjs';
import { zoneAt } from '../place/zone.mjs';
import { vesselOf, vesselHoldsDrawn, requireContainerRoom } from '../place/resource-field.mjs';
import { simUnitOf } from '../sim/sim-tiers.mjs';
import { carryEdge } from '../place/stow.mjs';
import { loadOf } from '../body/load.mjs';
import { fixedUnits, fixedToNumber } from '../../kernel/det-math.mjs';
import { holdingsOf, transferHolding } from '../social/holdings.mjs';
import { controlledByPlayer } from '../social/control.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { recordTrade, tradeTalk } from '../social/knowing.mjs';
import { withinReach } from '../place/reach.mjs';
import { LEDGER, post, accountsOf, openAccount, parseAccount, isSpendable, lotFor, lotSpot, physicalItemOf, resourceRow, transfer, qtyOf, readQty, factQty, carriedBulk, isPiece, isLoose } from './ledger.mjs';

// 规则表键：观测窗口在 rules.valuation；交割事由与实例批次前缀在 rules.economyLedger。
const VALUATION = 'valuation';
const WINDOW_KEY = 'tradeWindowMinutes';
const RULE = Object.freeze({ primitiveReason: 'primitiveReason', account: 'account', instanceLotPrefix: 'instanceLotPrefix' });
// 资源种类行的计量单位字段（记进成交腿，读者据此知道数量的口径）。
const UNIT_FIELD = 'unit';
const POS = 'pos';
const refuse = (/** @type {string} */ why, /** @type {Record<string, string | number>} */ facts = {}) => new KernelError('E-ACT-PRECONDITION', facts, why);

/** 只读成交记录用到的 engine 字段。 @typedef {import('./ledger.mjs').LedgerEngine} RecordEngine */
/** 成交入口读的 engine 字段。 @typedef {import('./ledger.mjs').LedgerEngine & import('../sim/sim-tiers.mjs').SimEngine & import('../place/stow.mjs').StowEngine} TradeEngine */
/** 一腿：giver 交出 from 账户里 qty 单位给 to 账户。 @typedef {{from: string, to: string, qty: unknown}} DealLeg */
/** 成交记录的一腿（struct:tradeRecord.legs）。 @typedef {Readonly<{giver: string, resource: string, qty: bigint, measure: string}>} RecordLeg */
/** 一条成交记录（struct:tradeRecord）。 @typedef {Readonly<{seq: number, atMinute: number, place: string | null, unit: string | null, parties: readonly string[], legs: readonly RecordLeg[]}>} TradeRecord */
/** 成交记录状态（struct:tradeLog）。 @typedef {{next: number, records: TradeRecord[]}} TradeLog */

/** 观测窗口（分钟，rules.valuation.tradeWindowMinutes，登记声明核正整数）。 @param {RecordEngine} engine @returns {number} */
export function tradeWindow(engine) {
  return Number(ruleValue(engine.docData, VALUATION, WINDOW_KEY));
}

/** 成交记录原行（腿的 qty 记十进制串；没写过即空）。只读。 @param {RecordEngine} engine @param {object} state @returns {Readonly<TradeLog>} */
function logOf(engine, state) {
  const v = Object(readPath(state, engine.P.tradeLog()));
  return { next: Number.isSafeInteger(v.next) ? v.next : 0, records: Array.isArray(v.records) ? v.records : [] };
}

/**
 * kernelApi tradeRecords：观测窗口内的全部成交记录（按成交先后），冻结。只读。
 * @param {RecordEngine} engine @param {object} state @returns {readonly TradeRecord[]}
 */
export function tradeRecords(engine, state) {
  const from = clockMinute(engine, state) - tradeWindow(engine);
  const all = stateMemo(state, engine, [RECORDS], () => Object.freeze(logOf(engine, state).records.map(decode)), RECORDS_INPUTS);
  return Object.freeze(all.filter((r) => r.atMinute > from));
}
const RECORDS = 'rules/economy/trade.mjs#records';
const RECORDS_INPUTS = Object.freeze([Object.freeze(['tradeLog'])]);

/** 记录原行 → 内存形（冻结）。 @param {object} row @returns {TradeRecord} */
const decode = (row) => {
  const r = Object(row);
  return Object.freeze({ ...r, legs: Object.freeze(r.legs.map((/** @type {object} */ l) => Object.freeze({ ...Object(l), qty: readQty(Object(l).qty, `tradeLog ${r.seq}`) }))) });
};

/**
 * 实体所在的地点链（[所在地点, …祖先由近到远]）：地点行即自身与祖先；有位置的实体取 zoneAt(pos) 与祖先；没有位置或格不属任何地点即 null。
 * @param {TradeEngine} engine @param {object} state @param {string} id @returns {readonly string[] | null}
 */
export function whereOf(engine, state, id) {
  const kind = kindOfEntity(engine, state, id);
  const tree = engine.bake.placeTree;
  if (kind === tree.kind) return [id, ...tree.ancestorsOf(id)];
  const pos = dimOrNull(engine, state, kind, id, POS)?.value;
  const here = pos === undefined || pos === null ? null : zoneAt(engine, state, pos);
  return here === null ? null : [here, ...tree.ancestorsOf(here)];
}

/** 不在一处给玩家看的拒因键（语言包 world/i18n/labels.zh.json 的同名条目）。 */
const WHY_NOT_SAME_PLACE = 'why_not_same_place';

/**
 * kernelApi meetingPlace：唯一的同处判法（双边成交 bilateralTrade、转让原语 transferWriter 与应单前的预核 offers.mjs#requireAcceptable 同用；李白 12-15 R3 裁定收口）：交实物（physical）须双方同处一地，
 * 不在一处即 E-ACT-PRECONDITION，带拒因 why_not_same_place。
 * 两边都有位置即须在同一地点（zoneAt 相同）；一边是地点行即另一边须在该地点里（链上有它）；
 * 没有位置的一方：有身体的人（hasBody：还没落地，或所在的格不属任何地点）——不知道他在哪儿，实物当面交不到他手里，拒，不默认放行（ALIVE-1，李白 12-01 批 Q4）；
 * 没有身体的抽象持有人（组织等）——不作位置判定（同账本的现有约定）。不交实物时一概不拒。返回成交地点（无从判定即 null）。
 * @param {TradeEngine} engine @param {object} state @param {string} a @param {string} b @param {boolean} physical @returns {string | null}
 */
export function meetingPlace(engine, state, a, b, physical) {
  const wa = whereOf(engine, state, a);
  const wb = whereOf(engine, state, b);
  if (wa === null || wb === null) {
    const lost = wa === null && hasBody(engine, state, a) ? a : wb === null && hasBody(engine, state, b) ? b : null;
    if (lost !== null && physical) throw refuse(`trade: ${lost} is not known to be at any place, goods cannot change hands face to face`, { reason: WHY_NOT_SAME_PLACE });
    return wa === null ? (wb === null ? null : wb[0]) : wa[0];
  }
  const tree = engine.bake.placeTree;
  const aPlace = kindOfEntity(engine, state, a) === tree.kind;
  const bPlace = kindOfEntity(engine, state, b) === tree.kind;
  const together = aPlace && bPlace ? (wa.includes(b) || wb.includes(a)) : aPlace ? wb.includes(a) : bPlace ? wa.includes(b) : wa[0] === wb[0];
  if (!together && physical) throw refuse(`trade: ${a} (at ${wa[0]}) and ${b} (at ${wb[0]}) are not in the same place, goods cannot change hands`, { reason: WHY_NOT_SAME_PLACE });
  return together ? (aPlace ? wb[0] : wa[0]) : null;
}

const PERSON = 'person';

/**
 * 一条腿交不出时给玩家看的拒因键（收口五，李白 12-13）：同一种核法（requireInHand、requireHandOver），说的是谁的腿分两套键——
 * own 是本人自己的腿（自己挂单、续期、应单付款、成交）；maker 是别人摆着的单上挂单方那一腿（应单的人凑够自己这边也没用，原因在摊主那头）。
 * 六种情形一一对应：数量不够、货放下了没拿起、容器里还盛着东西、逐件物挂着持有边、收货的人随身容器装不下（room：这条腿的货要容器装，说的是收的那个人）、
 * 收货的人装水的容器正是他在同一笔里要交出去的（roomAfter：带着装得下，交出去就没处装了；挂单方那一套同样另分一条——挂单人手里明明有罐，只说「没有容器」看不懂）。事实（have / want）两套都原样带。
 * 全书「一条腿为什么交不出」的键只在这一张表里：offers.mjs 的挂单视野、应单预核、菜单的「此刻做不了」与语言包同读它。
 */
export const LEG_WHY = Object.freeze({
  own: Object.freeze({ short: 'why_not_enough', putDown: 'why_already_put_down', vessel: 'why_vessel_not_empty', piece: 'why_held_piece', room: 'why_no_container', roomAfter: 'why_container_given_away' }),
  maker: Object.freeze({ short: 'why_maker_not_enough', putDown: 'why_maker_put_down', vessel: 'why_maker_vessel_not_empty', piece: 'why_maker_held_piece', room: 'why_maker_no_container', roomAfter: 'why_maker_container_given_away' }),
});
/** 一套拒因键（LEG_WHY 的一项）。 @typedef {Readonly<{short: string, putDown: string, vessel: string, piece: string, room: string, roomAfter: string}>} LegWhy */

/** 实例的账户键就是身份。穿着、嵌套、装有别的物件或仍在使用时，不能连带转手。 */
function handoverEdge(engine, state, text, qty, why) {
  if (!isPiece(engine, text)) return null;
  const { holder, key } = parseAccount(engine, text);
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, RULE.account))[RULE.instanceLotPrefix]);
  const instance = key.slice(prefix.length);
  const edge = carryEdge(engine, state, holder, instance);
  if (!edge || qty !== 1n || holdingsOf(engine, state, instance).length || activityOf(engine, state, holder)) {
    throw refuse(`trade: cannot release ${instance}`, { reason: why.piece });
  }
  return edge;
}

/** 同一事务先过账，成功后移交原携带边。 */
export function postDelivery(engine, state, from, holder, purpose, qty, id, tx) {
  const source = parseAccount(engine, from);
  const edge = holder === source.holder ? null : handoverEdge(engine, state, from, qty, LEG_WHY.own);
  const { account } = lotFor(engine, state, { holder, resource: source.resource, purpose, spot: null, from }, tx);
  post(engine, state, { legs: [{ account: from, delta: -qty }, { account, delta: qty, lot: { splitFrom: source.key } }], reason: String(ruleValue(engine.docData, LEDGER, 'obligationReason')), refs: { obligation: id } }, tx);
  if (edge) transferHolding(engine, state, edge.id, holder, tx);
  return account;
}

function handOver(engine, state, leg, tx) {
  const edge = handoverEdge(engine, state, leg.from, qtyOf(leg.qty), LEG_WHY.own);
  const receiver = parseAccount(engine, leg.to).holder;
  const to = edge ? receivingAccount(engine, state, leg.from, receiver, tx) : leg.to;
  transfer(engine, state, { ...leg, to }, tx);
  if (edge) transferHolding(engine, state, edge.id, receiver, tx);
}

/** 可交付的一件。散货的具体数量在提交时核验。 */
export function availablePiece(engine, state, account) {
  if (!isPiece(engine, account)) return true;
  try {
    requireHandOver(engine, state, account, 1n);
    return true;
  } catch (error) {
    if (error instanceof KernelError && error.code === 'E-ACT-PRECONDITION') return false;
    throw error;
  }
}

/** 这个人手上正做着的活动是不是步行（在途）。 @param {TradeEngine} engine @param {object} state @param {string} id @returns {boolean} */
export function walking(engine, state, id) {
  if (kindOfEntity(engine, state, id) !== PERSON) return false;
  return (activityOf(engine, state, id)?.effects ?? []).some((e) => e.op === 'walk');
}

/**
 * 这个持有人是不是自己有身体、自己拿主意的人（会昏、会睡、手上会有正做着的事）：组织、地点这类抽象持有人没有身体，谈不上清不清醒、忙不忙。
 * 当面买卖核「双方此刻做得了主、腾得出手」（offers.mjs#requireFree）只问这样的人；与在途判定 walking 同一处认。
 * @param {TradeEngine} engine @param {object} state @param {string} id @returns {boolean}
 */
export const hasBody = (engine, state, id) => kindOfEntity(engine, state, id) === PERSON;

/**
 * 转出的是容器时，里面不能还装着取来的东西（水、散装固体）：容器一走，东西没了容器就浮在空中（物理上无处安放）。
 * 与 stow 放下同一判（resource-field.mjs#vesselHoldsDrawn）。
 * @param {TradeEngine} engine @param {object} state @param {ReturnType<typeof parseAccount>} from @param {string} text @param {bigint} qty @param {LegWhy} why
 */
function requireNoDrawnInside(engine, state, from, text, qty, why) {
  if (containsDraw(engine, state, from, text, qty)) throw refuse(`trade: ${text} still holds what was drawn into it, empty it before handing the vessel over`, { reason: why.vessel });
}

/** 待售备货与交割同读实际装载。地上的货还要先拿起，这里不授予过户权。
 * @param {TradeEngine} engine @param {object} state @param {string} text */
export function saleStock(engine, state, text) {
  if (isPiece(engine, text) && lotSpot(engine, state, text) === null) return availablePiece(engine, state, text);
  return !containsDraw(engine, state, parseAccount(engine, text), text, 1n);
}

/** @param {TradeEngine} engine @param {object} state @param {ReturnType<typeof parseAccount>} from @param {string} text @param {bigint} qty */
function containsDraw(engine, state, from, text, qty) {
  if (vesselOf(engine, state, text) === null) return false;
  const row = accountsOf(engine, state, from.holder).find((e) => e.account === text);
  if (row === undefined) return false;
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, RULE.account))[RULE.instanceLotPrefix]);
  const instance = from.key.startsWith(prefix) ? from.key.slice(prefix.length) : null;
  return vesselHoldsDrawn(engine, state, { holder: from.holder, account: text, balance: row.balance, qty, instance });
}

/**
 * 这个账户里的 qty 件此刻能不能当面交出手（不能即 E-ACT-PRECONDITION，带拒因）：没放在某处、逐件物只挂本人携带边、容器里没装着取来的东西。
 * 成交（bilateralTrade）、挂单与续期、应单前预判（offers.mjs 的 postOffer / renewOffer / deliverable）同用这一处，挂得出的单就交得了货。
 * 拒因键按这是谁的腿取（LEG_WHY：缺省是本人自己的腿）。
 * @param {TradeEngine} engine @param {object} state @param {string} text @param {bigint} qty @param {LegWhy} [why]
 */
export function requireHandOver(engine, state, text, qty, why = LEG_WHY.own) {
  const a = parseAccount(engine, text);
  if (lotSpot(engine, state, text) !== null) throw refuse(`trade: ${text} is put down somewhere, pick it up before handing it over`, { reason: why.putDown });
  handoverEdge(engine, state, text, qty, why);
  requireNoDrawnInside(engine, state, a, text, qty, why);
}

/**
 * 这一户此刻拿不拿得出 qty 件当面交出（不能即 E-ACT-PRECONDITION，带给玩家看的拒因；挂单 offers.mjs#postOffer 与玩家应单 offers.mjs#offerWriter 同用这一处）：
 * 当面只交随身的（requireHandOver），所以只数这一户随身的余额，够即过。不够时再看持有人就放在此地的同种同用途的货（place/reach.mjs#withinReach；这一户自己放下了也算在内）：
 * 连上它们够了，是货放下了没拿起来——why_already_put_down（先拿起）；合计仍不够才是真不够——why_not_enough，带实有（随身加此地放着的）与所需。
 * 不改交割口径：脚下的货不替人拿、不跨批拆腿（李白 12-12 裁定）。拒因键按这是谁的腿取（LEG_WHY：缺省是本人自己的腿）。
 * @param {TradeEngine} engine @param {object} state @param {string} text @param {bigint} qty @param {LegWhy} [why]
 */
export function requireInHand(engine, state, text, qty, why = LEG_WHY.own) {
  const { holder, resource, purpose } = parseAccount(engine, text);
  const lots = accountsOf(engine, state, holder).filter((a) => a.resource === resource && a.purpose === purpose && a.balance > 0n);
  const hand = lots.filter((a) => a.account === text && lotSpot(engine, state, a.account) === null).reduce((n, a) => n + a.balance, 0n);
  if (hand >= qty) return;
  const down = lots.filter((a) => withinReach(engine, state, holder, a.account)).reduce((n, a) => n + a.balance, 0n);
  if (hand + down >= qty) throw refuse(`trade: ${text} holds ${hand} in hand, ${down} more of it is put down here, pick it up before handing it over`, { reason: why.putDown });
  throw refuse(`trade: ${text} holds ${hand} in hand and ${down} put down here, not ${qty}`, { reason: why.short, have: factQty(hand + down), want: factQty(qty) });
}

/**
 * 这笔交割里有实物时，ids 里第一个步行在途的人（位置还记在出发处，实物不能隔空交割）；没有实物或没人在途为 undefined。成交写者与应单前的预判（offers.mjs#deliverable）同用这一处。
 * @param {TradeEngine} engine @param {object} state @param {readonly string[]} resources @param {readonly string[]} ids @returns {string | undefined}
 */
export function onTheRoad(engine, state, resources, ids) {
  return resources.some((r) => physicalItemOf(engine, r) !== null) ? ids.find((id) => walking(engine, state, id)) : undefined;
}

/** 在途拒收给玩家看的拒因键（语言包 world/i18n/labels.zh.json 的同名条目）。 */
const WHY_ON_ROAD = 'why_on_road';

/**
 * 这笔交割里有实物、ids 里又有人正步行在途即拒（E-ACT-PRECONDITION，facts.reason = why_on_road）：人已经走开了，实物不能隔空交到他手里，也不能由他隔空交出。
 * 双边成交（bilateralTrade）与转让原语（transferWriter）同抛这一处，同一个码、同一条拒因；what 是调用方的名字（只进给开发者看的消息）。
 * @param {TradeEngine} engine @param {object} state @param {readonly string[]} resources @param {readonly string[]} ids @param {string} what
 */
function requireOffRoad(engine, state, resources, ids, what) {
  const away = onTheRoad(engine, state, resources, ids);
  if (away !== undefined) throw refuse(`${what}: ${away} is on the road, goods cannot change hands`, { reason: WHY_ON_ROAD });
}

/**
 * 收货这一头交割之后装不装得下（不能即 E-ACT-PRECONDITION，带拒因）——买卖各处问「收不收得下」只经这一处：有身体的人（hasBody）把要容器装的东西（水）收到随身，
 * 交割之后随身的容器须还装得下 qty 件；判法只在 place/resource-field.mjs#requireContainerRoom（与拿起放着的水同一处）；组织、地点这类没有身体的抽象持有人不带容器，不问。
 * leaving 是同一笔里这个收货人自己要交出去的那一腿（账户与件数；没有对交的一腿为 null）：交的若是容器，按它们已经离手算——拿自己仅有的空罐换水，罐一交出去水就没处装。
 * 调用方（全部）：成交与转让的收货一腿（requireRoomOnLeg：交割前按前态、逐腿交割时按真实的交割后状态）；offers.mjs#requireSide 一处——摆着的单上挂单方那一头
 * （requireDeliverable：应单预核、挂单视野的 makerCannot、居民看眼前的单作不作数 observer.mjs#offersStanding）与应单方这一头（requireAcceptable、挂单视野的 cannot）。
 * 拒因键按这是谁收货取（LEG_WHY：room 是本来就装不下，roomAfter 是容器交出去才装不下；缺省是本人自己，别人摆着的单上挂单方收不下用 maker 那一套）。
 * @param {TradeEngine} engine @param {object} state @param {string} holder @param {string} resource @param {bigint} qty @param {LegWhy} [why]
 * @param {Readonly<{account: string, qty: bigint}> | null} [leaving]
 */
export function requireRoomToReceive(engine, state, holder, resource, qty, why = LEG_WHY.own, leaving = null) {
  if (!hasBody(engine, state, holder)) return;
  requireContainerRoom(engine, state, holder, resource, qty, { reason: why.room, leaving, reasonIfLeaving: why.roomAfter });
}

/** 交割后净增的重量不能让收方寸步难行，卸货减重始终允许。 @param {LegWhy} [why]  */
export function requireMobile(engine, state, holder, resource, qty, leaving = null, why = LEG_WHY.own) {
  if (!hasBody(engine, state, holder)) return;
  const mass = (r, /** @type {bigint} */ n) => {
    const item = physicalItemOf(engine, r);
    if (item === null) return 0n;
    const weight = dimOrNull(engine, state, kindOfEntity(engine, state, item), item, 'massKg')?.value;
    if (typeof weight !== 'number') throw refuse('trade: unknown mass', { reason: 'why_too_heavy' });
    return fixedUnits(weight) * n;
  };
  const net = mass(resource, qty) - (leaving ? mass(parseAccount(engine, leaving.account).resource, leaving.qty) : 0n);
  if (net <= 0n) return;
  const { speedFactor } = loadOf(engine, state, holder, { extraKg: fixedToNumber(net) });
  if (!speedFactor.known || !speedFactor.value) throw refuse('trade: cannot move with load', { reason: why.short === LEG_WHY.maker.short ? 'why_maker_too_heavy' : 'why_too_heavy' });
}

/**
 * 一腿货当面交到对方手里的前置守卫——全书唯一一处，双边成交（bilateralTrade）的每一腿与转让原语（transferWriter）同调（应单 offers.mjs#acceptOffer 经 bilateralTrade 同走）：
 * 转出那一户的 qty 件交得了手（requireHandOver：没放在某处、逐件物只挂本人携带边、容器里没盛着取来的东西），收货户的实例键须与来货相同，
 * 收货的人把货收到随身时装得下（requireRoomOnLeg → requireRoomToReceive：要容器装的东西须随身容器还有余量；收进放在某处的户不问——那样的户本入口本来就不收）。
 * @param {TradeEngine} engine @param {object} state @param {{fromText: string, toText: string, qty: bigint}} leg
 */
function requireLegHandOver(engine, state, { fromText, toText, qty }) {
  requireHandOver(engine, state, fromText, qty);
  if (isPiece(engine, fromText) || isPiece(engine, toText)) {
    const from = parseAccount(engine, fromText), to = parseAccount(engine, toText);
    if (from.key !== to.key || from.holder === to.holder || from.purpose !== to.purpose || from.resource !== to.resource
        || !hasBody(engine, state, to.holder) || accountsOf(engine, state, to.holder).some((a) => a.key === to.key && a.balance > 0n)) {
      throw refuse('trade: wrong destination for this instance', { reason: LEG_WHY.own.piece });
    }
  }
  requireRoomOnLeg(engine, state, toText, qty);
}

/** 逐腿交割时再核用的拒因键：交割前按前态核过了、轮到这一腿时却装不下，只能是他的容器在先交的那一腿里交出去了（roomAfter）。 */
const AFTER_COUNTER_LEG = Object.freeze({ ...LEG_WHY.own, room: LEG_WHY.own.roomAfter });

/**
 * 这一腿的收货户此刻收不收得下（requireRoomToReceive；收进放在某处的户不问）。两处同调：交割前的守卫（requireLegHandOver），与双边成交逐腿交割时每一腿交之前照当下状态的再核
 * （bilateralTrade；afterCounterLeg 为真：对方那一腿可能已经先交了）。
 * @param {TradeEngine} engine @param {object} state @param {string} toText @param {bigint} qty @param {boolean} [afterCounterLeg]
 */
function requireRoomOnLeg(engine, state, toText, qty, afterCounterLeg = false) {
  const to = parseAccount(engine, toText);
  if (lotSpot(engine, state, toText) === null) requireRoomToReceive(engine, state, to.holder, to.resource, qty, afterCounterLeg ? AFTER_COUNTER_LEG : LEG_WHY.own);
}

/**
 * kernelApi bilateralTrade：一笔双边成交。deal.legs 恰两腿，第一腿甲给乙、第二腿乙给甲（甲 = 第一腿转出账户的持有人）；
 * 每腿的转出、转入账户须是同一资源、数量为正整数、两端用途分区都可支配（isSpendable），甲乙须不同；交实物（资源条目有物品）须同处一地。
 * 转入账户没开即按其四段（同持有人、用途、资源、键）开户（买方第一次收这种货）。
 * 两腿经 ledger.transfer 在调用方事务 tx 里逐腿交割（交容器的那一腿先交，每腿交之前再核一遍收货人装不装得下；任一腿被拒即抛，调用方的事务整笔回滚：不留脏账、不记成交），然后追记一条成交记录并按观测窗口清掉过期记录。
 * 返回记下的成交记录。
 * @param {TradeEngine} engine @param {object} state @param {{legs: readonly DealLeg[]}} deal @param {unknown} tx @returns {TradeRecord}
 */
export function bilateralTrade(engine, state, deal, tx) {
  const legs = Object(deal).legs;
  if (!Array.isArray(legs) || legs.length !== 2) throw new KernelError('E-EFF-PARAM', {}, 'bilateralTrade: deal.legs must be exactly two legs');
  const parsed = legs.map((/** @type {unknown} */ l) => {
    const leg = Object(l);
    const qty = qtyOf(leg.qty);
    if (qty === null || qty <= 0n) throw new KernelError('E-EFF-PARAM', {}, 'bilateralTrade: each leg qty must be a positive integer');
    const from = parseAccount(engine, leg.from);
    const to = parseAccount(engine, leg.to);
    if (from.resource !== to.resource) throw new KernelError('E-EFF-PARAM', {}, `bilateralTrade: ${leg.from} and ${leg.to} must hold the same resource`);
    for (const { a, text } of [{ a: from, text: String(leg.from) }, { a: to, text: String(leg.to) }]) {
      if (!isSpendable(engine, a.purpose)) throw new KernelError('E-LEDGER-TRANSFER-RESTRICTED', {}, `bilateralTrade: ${text} is set aside (${a.purpose})`);
    }
    requireLegHandOver(engine, state, { fromText: String(leg.from), toText: String(leg.to), qty });
    return { from, to, qty, fromText: String(leg.from), toText: String(leg.to) };
  });
  const [x, y] = parsed;
  const [a, b] = [x.from.holder, y.from.holder];
  if (a === b) throw new KernelError('E-EFF-PARAM', {}, `bilateralTrade: ${a} cannot trade with itself`);
  if (x.to.holder !== b || y.to.holder !== a) throw new KernelError('E-EFF-PARAM', {}, 'bilateralTrade: the first leg goes from one party to the other, the second leg back');
  if (x.from.resource === y.from.resource || y.fromText === x.toText || x.fromText === y.toText) throw new KernelError('E-EFF-PARAM', {}, 'bilateralTrade: the two legs must exchange different resources, not hand the same goods back and forth');
  const physical = parsed.some((l) => physicalItemOf(engine, l.from.resource) !== null);
  // 步行在途的人位置还记在出发处（rules/travel/walk.mjs），实物不能与他隔空交割（requireOffRoad：与转让原语同一处判、同一条拒因）。
  requireOffRoad(engine, state, parsed.map((l) => l.from.resource), [a, b], 'trade');
  const place = meetingPlace(engine, state, a, b, physical);
  for (const [send, receive] of [[x, y], [y, x]]) {
    requireMobile(engine, state, send.from.holder, receive.from.resource, receive.qty, { account: send.fromText, qty: send.qty });
  }
  const reason = String(ruleValue(engine.docData, LEDGER, RULE.primitiveReason));
  for (const l of parsed) {
    if (!accountsOf(engine, state, l.to.holder).some((e) => e.account === l.toText)) openAccount(engine, state, l.to.holder, { kind: l.to.resource, key: l.to.key }, l.to.purpose, tx);
  }
  // 逐腿交割（李白 12-15 R3：封「拿自己仅有的空容器换水」）：两腿在上面各按交割前的状态核过一遍，但一方付出去的若正是他自己的容器，
  // 等两腿交完他就没处装刚收下的水了。所以交的是容器的那一腿先交，每一腿交之前在事务内照当下的状态再核一遍收货人装不装得下（同一处守卫 requireContainerRoom）；
  // 过不了即抛 why_container_given_away（容器交出去才装不下），调用方的事务整笔撤回。没有哪一腿交的是容器时，交割次序照两腿的原次序。
  // 应单走到这里之前，预核（offers.mjs#requireAcceptable）已按同一个守卫的「交割后净结果」问过，拒因按是谁收不下给；这里是 trade 原语与预核之后状态又变了的最后一道。
  const vesselFirst = [...parsed].sort((p, q) => Number(vesselOf(engine, state, q.fromText) !== null) - Number(vesselOf(engine, state, p.fromText) !== null));
  for (const l of vesselFirst) {
    requireRoomOnLeg(engine, state, l.toText, l.qty, true);
    handOver(engine, state, { from: l.fromText, to: l.toText, resource: l.from.resource, qty: l.qty, reason }, tx);
  }
  const ua = simUnitOf(engine, state, a);
  const ub = simUnitOf(engine, state, b);
  const now = clockMinute(engine, state);
  const log = logOf(engine, state);
  const record = {
    seq: log.next,
    atMinute: now,
    place,
    unit: ua === null ? ub : ub === null || ub === ua ? ua : null,
    parties: [a, b],
    legs: parsed.map((l) => ({ giver: l.from.holder, resource: l.from.resource, qty: String(l.qty), measure: String(resourceRow(engine, l.from.resource)[UNIT_FIELD]) })),
  };
  const from = now - tradeWindow(engine);
  const kept = log.records.filter((r) => r.atMinute > from);
  writePath(state, engine.P.tradeLog(), { next: log.next + 1, records: [...kept, record].map((r) => ({ ...r, parties: [...r.parties], legs: r.legs.map((l) => ({ ...l })) })) }, tx);
  // 双方亲历这笔成交，当面说了话（主观知情库，social/knowing.mjs）。
  recordTrade(engine, state, record, tx);
  tradeTalk(engine, state, record.parties, now, tx);
  return decode({ ...record, parties: Object.freeze([...record.parties]) });
}

/**
 * 某模拟单元观测窗口内、一腿是 subject、另一腿是 basis 的成交（按成交先后）。只读。
 * @param {RecordEngine} engine @param {object} state @param {{unit: string, subject: string, basis: string}} q
 * @returns {ReadonlyArray<Readonly<{seq: number, atMinute: number, subjectQty: bigint, basisQty: bigint}>>}
 */
export function tradeObservations(engine, state, q) {
  /** @type {Array<Readonly<{seq: number, atMinute: number, subjectQty: bigint, basisQty: bigint}>>} */
  const out = [];
  for (const r of tradeRecords(engine, state)) {
    if (r.unit !== q.unit) continue;
    const s = r.legs.find((l) => l.resource === q.subject);
    const m = r.legs.find((l) => l.resource === q.basis);
    if (s === undefined || m === undefined || s === m) continue;
    out.push(Object.freeze({ seq: r.seq, atMinute: r.atMinute, subjectQty: s.qty, basisQty: m.qty }));
  }
  return Object.freeze(out);
}

/**
 * 玩家提案里的成交与转让能动哪个账户（成交写者 tradeWriter 与转让写者 transferWriter 同用这一处，PR #90）：转出账户须可支配、其持有人须是玩家此刻控制的实体，否则 E-ACT-PRECONDITION。
 * 对方同意与出价决策未建：玩家不能替不受自己控制的实体（NPC、地点、组织）定一腿，所以两腿的转出方都须受控。bilateralTrade 本身不认谁受控（NPC 之间同一入口）。
 * @param {TradeEngine} engine @param {object} state @param {string} text
 */
export function requireCommandable(engine, state, text) {
  const a = parseAccount(engine, text);
  if (!isSpendable(engine, a.purpose)) throw new KernelError('E-LEDGER-TRANSFER-RESTRICTED', {}, `trade: ${text} is set aside (${a.purpose}), no one can hand it over`);
  if (!controlledByPlayer(engine, state, a.holder)) throw refuse(`trade: ${text} belongs to ${a.holder}, who is not under the player's control`);
}

/**
 * 对方收货的账户。带 tx（写入期）：问账本的唯一入账点（ledger.mjs#lotFor）——单件实例同用途、资源、键（键就是那一件）；散货与货币并进收方随身的那一批，
 * 收方随身没有时沿用来货的键，同键那一户放在别处（有落点）就另记一批。不带 tx（只读预判，不开户）：收方随身那一户（carriedBulk），没有即按同键给出。
 * @param {TradeEngine} engine @param {object} state @param {string} fromText @param {string} receiver @param {unknown} [tx] @returns {string}
 */
export function receivingAccount(engine, state, fromText, receiver, tx) {
  const a = parseAccount(engine, fromText);
  if (tx !== undefined) return lotFor(engine, state, { holder: receiver, resource: a.resource, purpose: a.purpose, spot: null, from: fromText }, tx).account;
  const same = [receiver, a.purpose, a.resource, a.key].join(String(Object(ruleValue(engine.docData, LEDGER, RULE.account)).sep));
  return isPiece(engine, fromText) ? same : carriedBulk(engine, state, receiver, a.resource, a.purpose) ?? same;
}

/**
 * trade 原语的写者（primitives.json op trade；state-owners systems.trade.primitiveWriter 登记、内核 resolve 回落调用）。
 * effect = {from, qty, counterFrom, counterQty}：from 的持有人给出 qty，counterFrom 的持有人回给 counterQty；收货账户同键（receivingAccount）。
 * 解析期与写入期各核一遍两腿转出权（requireCommandable；同一提案前面的效果可能已改了状态），写入期调 bilateralTrade。
 * @param {TradeEngine} engine @param {object} state @param {Record<string, unknown>} effect
 */
export function tradeWriter(engine, state, effect) {
  const from = String(effect.from);
  const counterFrom = String(effect.counterFrom);
  const check = () => { requireCommandable(engine, state, from); requireCommandable(engine, state, counterFrom); };
  check();
  const a = parseAccount(engine, from).holder;
  const b = parseAccount(engine, counterFrom).holder;
  const deal = (/** @type {unknown} */ tx) => ({ legs: [
    { from, to: receivingAccount(engine, state, from, b, tx), qty: effect.qty },
    { from: counterFrom, to: receivingAccount(engine, state, counterFrom, a, tx), qty: effect.counterQty },
  ] });
  return { write: (/** @type {unknown} */ tx) => { check(); bilateralTrade(engine, state, deal(tx), tx); } };
}

/** trade 原语写者的登记项（systems.trade.primitiveWriter；economy 域 manifest 收齐）。 */
export const TRADE_WRITER = registerPrimitiveWriter('rules/economy/trade.mjs#tradeWriter', tradeWriter);

/**
 * 移交实物要两人在同一地点，当面交到手里（ALIVE-1，李白 12-01 批 Q4）：同处只问 meetingPlace 一处（与成交同一判法、同一条拒因 why_not_same_place；不是实物的不拒）；
 * 记着的地点相同、其中一方却正步行在途的（人已经走开了）同样拒（requireOffRoad：与成交同一处判，李白 12-14 收口六裁定）。自己的两户之间挪不问。
 * @param {TradeEngine} engine @param {object} state @param {string} from @param {string} to
 */
function requireFaceToFace(engine, state, from, to) {
  const a = parseAccount(engine, from);
  const b = parseAccount(engine, to);
  if (a.holder === b.holder) return;
  meetingPlace(engine, state, a.holder, b.holder, physicalItemOf(engine, a.resource) !== null);
  requireOffRoad(engine, state, [a.resource], [a.holder, b.holder], 'transfer');
}

/**
 * 转让原语点名的收货户落到哪一户：散货、点名的是对方已开着的随身可支配户时，问 lotFor（对方随身已有同种有货的批次就并进去，没有才用点名的那一户）；
 * 键即身份的批次（逐件物等，isLoose 为否）、专用分区、没开户或放下了的照原串交给 transfer 去核、去拒。
 * @param {TradeEngine} engine @param {object} state @param {string} text @param {unknown} tx @returns {string}
 */
function namedLanding(engine, state, text, tx) {
  const to = parseAccount(engine, text);
  const open = accountsOf(engine, state, to.holder).some((e) => e.account === text);
  if (!isLoose(engine, text) || !isSpendable(engine, to.purpose) || !open || lotSpot(engine, state, text) !== null) return text;
  return lotFor(engine, state, { holder: to.holder, resource: to.resource, purpose: to.purpose, spot: null, into: text }, tx).account;
}

/**
 * transfer 原语的写者（卷九 :629；草案 §3 R0，经 state-owners systems.ledger.primitiveWriter 登记、内核 resolve 回落调用）。写者在本文件、不在账本里（李白 12-15 裁定甲）：
 * 转让是把货当面交到别人手里，与成交的一腿同一回事，交割守卫（requireLegHandOver、requireOffRoad）只此一份；账本（ledger.mjs#transfer）只管记账，不反过来依赖交割层。
 * 解析期核账户串与转出权（requireCommandable），事由取 rules.economyLedger.primitiveReason；写入阶段再核一遍转出权（同一提案前面的效果可能已改了状态），
 * 核这一腿交得了手、收的人收得下（requireLegHandOver；数量不合法的留给 transfer 去报），再调 transfer；账目成立后再核两人在不在一处（requireFaceToFace：实物须当面交，不在即抛，整笔撤回）。
 * 规则层内部的划拨（开局入账、物化兑现、取用、存放）不经本写者，直接调 post / postMaterialized。
 * 点名的收货户经唯一入账点归一（namedLanding）：散货并进对方随身那一批；底层 transfer 不变。
 * @param {TradeEngine} engine @param {object} state @param {{from: string, to: string, qty: unknown}} effect
 */
export function transferWriter(engine, state, effect) {
  const from = parseAccount(engine, effect.from);
  parseAccount(engine, effect.to);
  requireCommandable(engine, state, effect.from);
  const reason = String(ruleValue(engine.docData, LEDGER, RULE.primitiveReason));
  return {
    write: (/** @type {unknown} */ tx) => {
      requireCommandable(engine, state, effect.from);
      const qty = qtyOf(effect.qty);
      if (qty !== null && qty > 0n) requireLegHandOver(engine, state, { fromText: effect.from, toText: effect.to, qty });
      const target = parseAccount(engine, effect.to);
      if (qty !== null && qty > 0n && target.holder !== from.holder && isPiece(engine, effect.from)) requireMobile(engine, state, target.holder, from.resource, qty);
      handOver(engine, state, { from: effect.from, to: namedLanding(engine, state, effect.to, tx), resource: from.resource, qty: effect.qty, reason }, tx);
      requireFaceToFace(engine, state, effect.from, effect.to);
    },
  };
}

/** transfer 原语写者的登记项（systems.ledger.primitiveWriter；economy 域 manifest 收齐）。 */
export const TRANSFER_WRITER = registerPrimitiveWriter('rules/economy/trade.mjs#transferWriter', transferWriter);

/** 有没有任何成交记录（读者先看它，没有就不必逐条查）。 @param {RecordEngine} engine @param {object} state @returns {boolean} */
export function hasTrades(engine, state) {
  return logOf(engine, state).records.length > 0;
}
