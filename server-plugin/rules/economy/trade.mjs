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
import { vesselOf, vesselHoldsDrawn } from '../place/resource-field.mjs';
import { simUnitOf } from '../sim/sim-tiers.mjs';
import { holdersOf } from '../social/holdings.mjs';
import { controlledByPlayer } from '../social/control.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { recordTrade, tradeTalk } from '../social/knowing.mjs';
import { withinReach } from '../place/reach.mjs';
import { LEDGER, accountsOf, openAccount, parseAccount, isSpendable, lotFor, lotSpot, physicalItemOf, resourceRow, transfer, qtyOf, readQty, factQty, carriedBulk, isPiece } from './ledger.mjs';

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

/**
 * 交实物须两人同处一地：两边都有位置即须在同一地点（zoneAt 相同）；一边是地点行即另一边须在该地点里（链上有它）；
 * 任一边没有位置（组织等抽象持有人）即不作位置判定（同账本的现有约定）。返回成交地点（无从判定即 null）。
 * @param {TradeEngine} engine @param {object} state @param {string} a @param {string} b @param {boolean} physical @returns {string | null}
 */
function meetingPlace(engine, state, a, b, physical) {
  const wa = whereOf(engine, state, a);
  const wb = whereOf(engine, state, b);
  if (wa === null || wb === null) return wa === null ? (wb === null ? null : wb[0]) : wa[0];
  const tree = engine.bake.placeTree;
  const aPlace = kindOfEntity(engine, state, a) === tree.kind;
  const bPlace = kindOfEntity(engine, state, b) === tree.kind;
  const together = aPlace && bPlace ? (wa.includes(b) || wb.includes(a)) : aPlace ? wb.includes(a) : bPlace ? wa.includes(b) : wa[0] === wb[0];
  if (!together && physical) throw refuse(`trade: ${a} (at ${wa[0]}) and ${b} (at ${wb[0]}) are not in the same place, goods cannot change hands`);
  return together ? (aPlace ? wb[0] : wa[0]) : null;
}

const PERSON = 'person';

/**
 * 一条腿交不出时给玩家看的拒因键（收口五，李白 12-13）：同一种核法（requireInHand、requireHandOver），说的是谁的腿分两套键——
 * own 是本人自己的腿（自己挂单、续期、应单付款、成交）；maker 是别人摆着的单上挂单方那一腿（应单的人凑够自己这边也没用，原因在摊主那头）。
 * 四种情形一一对应：数量不够、货放下了没拿起、容器里还盛着东西、逐件物挂着持有边。事实（have / want）两套都原样带。
 * 全书「一条腿为什么交不出」的键只在这一张表里：offers.mjs 的挂单视野、应单预核、菜单的「此刻做不了」与语言包同读它。
 */
export const LEG_WHY = Object.freeze({
  own: Object.freeze({ short: 'why_not_enough', putDown: 'why_already_put_down', vessel: 'why_vessel_not_empty', piece: 'why_held_piece' }),
  maker: Object.freeze({ short: 'why_maker_not_enough', putDown: 'why_maker_put_down', vessel: 'why_maker_vessel_not_empty', piece: 'why_maker_held_piece' }),
});
/** 一套拒因键（LEG_WHY 的一项）。 @typedef {Readonly<{short: string, putDown: string, vessel: string, piece: string}>} LegWhy */

/**
 * 逐件物批次（键带实例批次前缀）的实例若有持有边（随身、穿戴、装在容器里），所有权随边走；边的转手不在本入口，先拒（缺口：持有边随成交转手未建）。
 * @param {TradeEngine} engine @param {object} state @param {{key: string}} a @param {string} text @param {LegWhy} [why]
 */
export function requireLooseLot(engine, state, a, text, why = LEG_WHY.own) {
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, RULE.account))[RULE.instanceLotPrefix]);
  if (!a.key.startsWith(prefix)) return;
  if (holdersOf(engine, state, a.key.slice(prefix.length)).length > 0) throw refuse(`trade: ${text} is a single item held by holding edges, handing it over with the edges is not built yet`, { reason: why.piece });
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
 * 转出的是容器时，里面不能还装着取来的东西（水、散装固体）：容器一走，东西没了容器就浮在空中（物理上无处安放）。显式守卫，不靠 requireLooseLot 顺带拦；
 * 与 stow 放下同一判（resource-field.mjs#vesselHoldsDrawn）。
 * @param {TradeEngine} engine @param {object} state @param {ReturnType<typeof parseAccount>} from @param {string} text @param {bigint} qty @param {LegWhy} why
 */
function requireNoDrawnInside(engine, state, from, text, qty, why) {
  if (vesselOf(engine, state, text) === null) return;
  const row = accountsOf(engine, state, from.holder).find((e) => e.account === text);
  if (row === undefined) return;
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, RULE.account))[RULE.instanceLotPrefix]);
  const instance = from.key.startsWith(prefix) ? from.key.slice(prefix.length) : null;
  if (vesselHoldsDrawn(engine, state, { holder: from.holder, account: text, balance: row.balance, qty, instance })) throw refuse(`trade: ${text} still holds what was drawn into it, empty it before handing the vessel over`, { reason: why.vessel });
}

/**
 * 这个账户里的 qty 件此刻能不能当面交出手（不能即 E-ACT-PRECONDITION，带拒因）：没放在某处、逐件物不挂着持有边、容器里没装着取来的东西。
 * 成交（bilateralTrade）、挂单与续期、应单前预判（offers.mjs 的 postOffer / renewOffer / deliverable）同用这一处，挂得出的单就交得了货。
 * 阶段性简化（总纲 1.3.3；李白 12-08 裁定）：挂着持有边的逐件物暂不能挂单、不能转手；原因与前置依赖：持有边随成交一并转手的机制未建；退场里程碑：该机制落地时拆掉 requireLooseLot。
 * 拒因键按这是谁的腿取（LEG_WHY：缺省是本人自己的腿）。
 * @param {TradeEngine} engine @param {object} state @param {string} text @param {bigint} qty @param {LegWhy} [why]
 */
export function requireHandOver(engine, state, text, qty, why = LEG_WHY.own) {
  const a = parseAccount(engine, text);
  if (lotSpot(engine, state, text) !== null) throw refuse(`trade: ${text} is put down somewhere, pick it up before handing it over`, { reason: why.putDown });
  requireLooseLot(engine, state, a, text, why);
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

/**
 * kernelApi bilateralTrade：一笔双边成交。deal.legs 恰两腿，第一腿甲给乙、第二腿乙给甲（甲 = 第一腿转出账户的持有人）；
 * 每腿的转出、转入账户须是同一资源、数量为正整数、两端用途分区都可支配（isSpendable），甲乙须不同；交实物（资源条目有物品）须同处一地。
 * 转入账户没开即按其四段（同持有人、用途、资源、键）开户（买方第一次收这种货）。
 * 两腿经 ledger.transfer 在调用方事务 tx 里交割（任一腿被拒即抛，调用方的事务整笔回滚：不留脏账、不记成交），然后追记一条成交记录并按观测窗口清掉过期记录。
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
    requireHandOver(engine, state, String(leg.from), qty);
    requireLooseLot(engine, state, to, String(leg.to));
    return { from, to, qty, fromText: String(leg.from), toText: String(leg.to) };
  });
  const [x, y] = parsed;
  const [a, b] = [x.from.holder, y.from.holder];
  if (a === b) throw new KernelError('E-EFF-PARAM', {}, `bilateralTrade: ${a} cannot trade with itself`);
  if (x.to.holder !== b || y.to.holder !== a) throw new KernelError('E-EFF-PARAM', {}, 'bilateralTrade: the first leg goes from one party to the other, the second leg back');
  if (x.from.resource === y.from.resource || y.fromText === x.toText || x.fromText === y.toText) throw new KernelError('E-EFF-PARAM', {}, 'bilateralTrade: the two legs must exchange different resources, not hand the same goods back and forth');
  const physical = parsed.some((l) => physicalItemOf(engine, l.from.resource) !== null);
  // 步行在途的人位置还记在出发处（rules/travel/walk.mjs），实物不能与他隔空交割。
  const away = onTheRoad(engine, state, parsed.map((l) => l.from.resource), [a, b]);
  if (away !== undefined) throw refuse(`trade: ${away} is on the road, goods cannot change hands`);
  const place = meetingPlace(engine, state, a, b, physical);
  const reason = String(ruleValue(engine.docData, LEDGER, RULE.primitiveReason));
  for (const l of parsed) {
    if (!accountsOf(engine, state, l.to.holder).some((e) => e.account === l.toText)) openAccount(engine, state, l.to.holder, { kind: l.to.resource, key: l.to.key }, l.to.purpose, tx);
  }
  for (const l of parsed) transfer(engine, state, { from: l.fromText, to: l.toText, resource: l.from.resource, qty: l.qty, reason }, tx);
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
 * 玩家提案里的成交能动哪个账户（与 ledger.mjs 的 transfer 原语写者同口径，PR #90）：转出账户须可支配、其持有人须是玩家此刻控制的实体，否则 E-ACT-PRECONDITION。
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

/** 有没有任何成交记录（读者先看它，没有就不必逐条查）。 @param {RecordEngine} engine @param {object} state @returns {boolean} */
export function hasTrades(engine, state) {
  return logOf(engine, state).records.length > 0;
}
