import { minutesPerDay } from '../time_env/calendar.mjs';
import { expireObligations, mutateObligation, nextExpiry } from '../economy/obligations.mjs';
// 居民自己拿主意（ALIVE-1；总纲 5.2、5.3 的 v1 最小骨架；李白 12-01 批方案）。
// 三层：① 身体信号（status/need.mjs#needCourses）与自己身上、自己住处的东西；② 本人的感知点、记得的地方与成败；③ 同一套原语，经 startActivity 执行（与玩家同一入口）。
// 什么时候想：有一条需要走到本人的感知点或下一个登记的档，或手上的事刚做完（成没成都算）。没有时间表，时刻由身体算出，记在 minds.<本人>.wake。
// 想什么：对每条已经感觉到的需要，从能直接减轻它的事（吃喝、在取用点上就地喝、睡）往回推一步：在取用点上也可以把随身容器装满带走；
//   都不行就去记得的地方，去取用点之前家里有空容器可以先拿一个（没有也照样去，到了就地喝）。
//   一步的好处和分钟都按整套算完（拿容器、走路、吃喝、装水），不是只算眼前这一步：只算走路那几分钟，远处就总比眼前划算，人会在两处之间来回跑不停。
//   分数 = 能减的严重度 × 紧迫度 × 成的可能 ÷ 分钟，取最高的一件做；紧迫度 = 1 ÷ 离身体下一次变重（登记的档、致死点；本条涨满后沿溢出看下级）还有几分钟。没有权重表。
// 扑空之后，只有身体又变重一档才再去同一处找同一样（没有固定冷却时间）；这条需要缓过来就忘掉那次扑空。有东西只是暂时吃不下，不算扑空。
// 记得什么（主观知情库 state.knowing，social/knowing.mjs；李白 12-07 线 6 裁定）：各地点的 tries 面 = 需要 → {item 那里有什么, won 成, lost 没成, stuck 扑空时的轻重（没有扑空过就没有）}。
//   开局只记得自己的住处（那里放着什么能补哪些需要）和本聚落的取用点（开局先验）；去过之后按结果改。成的可能 = (成 + 1) ÷ (成 + 没成 + 2)（拉普拉斯法则：没试过是一半）。
//   远处有没有、枯没枯，不读世界真值：只凭到场看见、家人或成交对手转述而记得的（social/observer.mjs#believedDraws；记得已取空且还没忘的不去，忘了就再去看一眼），到了才知道。
//   到场即看见（落位通知），动身走开、躺下睡着之前再看一眼所在处（离场通知，observer.mjs#onAway）；睡下时把忘掉的清出存档（knowing.mjs#sweep）；从家里出门前与在家的家人碰面（economy/surplus.mjs#meetAtHome）。
// 买卖（economy/trade-mind.mjs）：拿主意时先应同地合条件的求购单；补不了的需要（手边、眼前、记得的地方都没有）先应同地合适的卖单，再对账自己的求购单。
// 应单做工（rules/act/work-mind.mjs）：本人一条需要都没感觉到时，接同地求购单做工交割；接了的单记在 minds.<本人>.job（接单时看见的快照，离开挂单处只凭它，不翻账簿）。
// 决策不直读要约账簿（收口五，李白 12-13）：别人的单只经此处投影；本文件从 offers.mjs 只取调度用的两个听达读口（counterHeard、nextHearing：话说完的那一刻叫醒在场听到的人，是世界里声音传到的时刻，不是谁的决策）。
// 赶集（李白 12-03 裁定 Q3）：五日一集的集日白天可以直接去；非集日赶市只凭见闻：记得市集上有人求购、卖货（知情库 market 面，亲见或听说），或自己在那儿成交过；没见闻不空跑，饿了照旧原地挂单。
// 上市（economy/surplus.mjs）：见过有人要、没感觉到需要（或有补不了的需要而没钱）、又没工可做时，自家有超出边际的货就从住处拿起来挑到本聚落市集应单（或照亲历成交价挂卖单）；
//   到了市集没卖出去，按带去的每样货记下当时的余量（知情库 stall 面：资源 → 件数），本人或本人知道的家人记着某样不低于此刻余量的扑空，那一样就先不挑去（那人下一次睡下即忘）。补不了需要、手上有钱又无事可做的，走去市集挂求购单。
// 归户（李白 12-04）：回到自己住处，随身的吃用货（留下要挑去卖的富余）交给家户放在家里（homeSteps：与玩家存放同一个耗时的 stow 原语，to 记到家户名下；李白 12-13 R3：居民没有零耗时的卸货），否则买来的盐只有买主自己够得着；
// 带着这样的货在外头又没别的事就回家（homeTrip）。家里没钱的人缺着、全户没有的，家人有钱或在市集有余货可代买（withDependents）。
// 安顿（李白线 11）：在自己住处、定下的是去睡或没事可做时，把随身的容器连盛着的东西放下（unload）；出门要用时照打水、做工、赶集前那几步再拿起。
// 缺件与备货（李白 12-03 城乡回流①）：缺着器物（trade-mind.mjs#lacksOf）又没有感觉到的需要时，集日去市集挂求购单；集日没事的人值不值得空着手专程去市集看看分层判（craftVisit，李白 12-14 R4：
//   手艺人、听说有人收自己供得上的货的、身无分文又有力气活可干的才去），
//   见到的求购记在知情库 orders 面，照它备货（work-mind.mjs），集日带去应单。吃喝睡永远排在前面。
// 只有开局安置的居民有自己拿主意的记录（minds.<本人>.since 起自己拿主意）；玩家的化身由玩家拿主意，没有这份记录，不按“是不是玩家”分支。代码不认任何动作、物品、地点、需要或材料代号。
import { canonical, kindOfEntity, readPath, writePath, deleteMatch } from '../../kernel/storage.mjs';
import { clockMinute, dueBy, firstDue } from '../../kernel/scheduler.mjs';
import { activityOf, isBusy, runTransaction, startActivity } from '../../kernel/transaction.mjs';
import { clone } from '../../kernel/bytes.mjs';
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { fixedDivide8, fixedMultiply8, fixedUnits8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { registerHandedHandler } from '../lifecycle/terminate.mjs';
import { awake, terminated } from '../body/action-capacity.mjs';
import { possible } from '../load/primitive-writers.mjs';
import { availablePiece, saleStock } from '../economy/trade.mjs';
import { accountsOf, isPiece, isSpendable, lotSpot, parseAccount, physicalItemOf, takePairs, countNumber, minQty, readQty } from '../economy/ledger.mjs';
import { governorOf } from '../polity/govern.mjs';
import { placeChainOf, placeOf } from '../place/zone.mjs';
import { atHand, atOwnHome, withinReach } from '../place/reach.mjs';
import { ASPECT, VIA, forgetAspect, learn, recall, recallAll, textsOf, witness } from '../social/knowing.mjs';
import { controlledByPlayer } from '../social/control.mjs';
import { obligationsKnown, hereDrawn, sourcesRecalled, believedDraws, offersStanding, goodsKnownAt, homeKnown, homePlaceOf, knownSupplies, marketBelief, memoriesOf, perceive, supplies } from '../social/observer.mjs';
import { resourceOfItem } from '../social/outfit.mjs';
import { materialNeeds, canGather, canSupply, hasCraft, jobOf, jobRecord, jobStands, jobUses, ordersSeen, pickDirection, pickingInPlace, putDirection, supplyStep, workStep } from './work-mind.mjs';
import { gatherHere, drawHere, drawPointsAt, drawnAt, drawnRoom, vesselContents, vesselHolds, vesselOf } from '../place/resource-field.mjs';
import { minutesToReach, needCourses } from '../status/need.mjs';
import { ingestFor, ingestStockFor, mealAhead, pieceRelief } from '../status/ingest.mjs';
import { sleepMinutes } from '../status/sleep.mjs';
import { stomachEasesAt } from '../status/stomach.mjs';
import { perceivedAt8, stageMarks8 } from '../status/urge.mjs';
import { walkMinutes } from '../travel/walk.mjs';
import { unslowedPieces } from '../travel/trip.mjs';
import { counterHeard, nextHearing } from '../economy/offers.mjs';
import { stowable } from '../place/stow.mjs';
import { buyFromAsks, goodsSpare, readyToSell, haggle, hasMedium, holdListings, isMedium, lacksOf, needsToBuy, reconcileAsks, reconcileBids, sellSurplus, stallsOf, tradedAt, withoutFree } from '../economy/trade-mind.mjs';
import { householdOf, householdView, marketDay, marketOf, meetAtHome, pantryOf, reportedCourses } from '../economy/surplus.mjs';

/** @typedef {import('../status/ingest.mjs').IngestEngine & import('../status/sleep.mjs').SleepEngine & import('../travel/walk.mjs').WalkEngine} MindEngine */
/** @typedef {import('../status/need.mjs').NeedCourse} Course */
/** @typedef {import('../social/observer.mjs').Memory} Memory */
/** @typedef {import('../social/observer.mjs').Known} Known */
/** 一件可做的事：原语、分钟、（做完后）能减多少严重度、成的可能（分子、分母）、去的地方（为它去的那条需要）。 @typedef {{effects: Array<Record<string, unknown>>, minutes: number, relief: bigint, odds: [number, number], goal: {place: string, need: string} | null}} Option */

/** 眼前就做得成。 @type {[number, number]} */
const SURE = [1, 1];
/**
 * 下一次该想的时刻：各条需要照醒着的速度走，最早到下一个要紧点（本人的感知点、登记的档、致死点）的时刻；哪条都不再变重为 null。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses @returns {number | null}
 */
function nextWake(engine, state, id, at, courses) {
  const times = courses.flatMap((c) => {
    const felt = perceivedAt8(engine, state, id, c.row);
    return [...(felt === null ? [] : [felt]), ...stageMarks8(engine, state, c.row)].filter((m) => m > c.s).flatMap((m) => minutesToReach(engine, c.s, m, c.awake) ?? []);
  });
  return times.length === 0 ? null : at + Math.min(...times);
}

/** 溢出链上的下级那条的去向；没有为 undefined。 @param {ReadonlyArray<Course>} courses @param {Course} c */
const below = (courses, c) => courses.find((x) => x.row.id === c.row.overflowTo);

/**
 * 离身体下一次变重还有几分钟（至少 1）：本条下一个登记的档或致死点；没有了就先涨满，再看下级（按溢出折算的速度）。
 * 整条链都没有更重的点（如已到最重一档的困）时，取本条从无到满要的时间，即它自己的时间尺度。
 * @param {MindEngine} engine @param {object} state @param {ReadonlyArray<Course>} courses @param {Course} c @returns {number}
 */
function minutesLeft(engine, state, courses, c) {
  const next = stageMarks8(engine, state, c.row).find((m) => m > c.s);
  const direct = next === undefined ? null : minutesToReach(engine, c.s, next, c.awake);
  if (direct !== null) return direct;
  const to = below(courses, c);
  const worse = to === undefined ? undefined : stageMarks8(engine, state, to.row).find((m) => m > to.s);
  if (to !== undefined && worse !== undefined) {
    const later = minutesToReach(engine, to.s, worse, fixedDivide8(fixedMultiply8(c.awake, c.r), to.r));
    if (later !== null) return (minutesToReach(engine, c.s, fixedUnits8(1), c.awake) ?? 0) + later;
  }
  return minutesToReach(engine, 0n, fixedUnits8(1), c.awake) ?? 1;
}

/** 这条需要此刻有多重：本条与下级一共越过了几个登记的档。 @param {MindEngine} engine @param {object} state @param {ReadonlyArray<Course>} courses @param {Course} c @returns {number} */
function gravity(engine, state, courses, c) {
  const to = below(courses, c);
  return stageMarks8(engine, state, c.row).filter((m) => m <= c.s).length + (to === undefined ? 0 : gravity(engine, state, courses, to));
}

/** 还值得去：没扑空过，或扑空后身体又重了。 @param {Memory} seen @param {number} weight */
const worthTrying = (seen, weight) => seen.stuck === undefined || weight > seen.stuck;

/**
 * 记得的地方里去哪儿能补这条需要，按整套算：走路、到了吃喝（身体此刻收得了的几件），那里是取用点的另加装满 carry 件随身带走。
 * 扑空过、身体又没更重的不去；这会儿一件也收不了的也不去（去了也只能干等）。
 * 返回的函数按 carry 与 extra（去之前要先做的那一步，如拿容器的分钟）给出各处的整套：走路与吃喝的估算与带不带容器无关，各种带法共用一份。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {Known} known @param {Course} c @param {number} weight
 * @returns {(extra: number, carry: (d: ReturnType<typeof drawnAt>[number]) => number) => Option[]}
 */
function goThere(engine, state, id, known, c, weight, at) {
  const trips = Object.keys(known).sort().flatMap((place) => {
    const seen = known[place][c.row.id];
    if (seen === undefined || !worthTrying(seen, weight)) return [];
    const meal = mealAhead(engine, state, id, seen.item, c);
    const walk = meal === null ? null : possible(() => walkMinutes(engine, state, id, place));
    if (meal === null || walk === null) return [];
    // 记得这处取用点已取空（亲见或听说、还没忘）：不白跑，也不让这条去路压过别的去处；忘了就再去看一眼。
    if (believedHidden(engine, state, id, place, at)) return [];
    const draws = believedDraws(engine, state, id, place, at).filter((d) => physicalItemOf(engine, d.product) === seen.item);
    return [{ place, seen, meal, walk, draws }];
  });
  return (extra, carry) => trips.map(({ place, seen, meal, walk, draws }) => {
    const spare = Math.max(0, ...draws.map(carry));
    /** @type {[number, number]} 成的可能（拉普拉斯法则） */
    const odds = [seen.won + 1, seen.won + seen.lost + 2];
    return {
      effects: [{ op: 'walk', actor: id, place }], minutes: extra + walk + meal.minutes + (spare > 0 ? 1 : 0),
      relief: meal.relief + pieceRelief(engine, state, id, seen.item, c) * BigInt(spare), odds, goal: { place, need: c.row.id },
    };
  });
}

/** 本人记着有人求购、打算留着卖的货（知情库 orders 面）：取水时这些没用过的器具留空。 @param {MindEngine} engine @param {object} state @param {string} id @returns {string[]} */
const forSale = (engine, state, id) => [...new Set(recallAll(engine, state, id, ASPECT.orders, clockOf(engine, state)).flatMap((x) => Object.keys(Object(x.fact.v))))].sort();

/** 本人记得这处取用点上能取的全取空了（亲见或听说、还没忘；见 observer.mjs#believedDraws）。不是取用点的（住处）不算。 @param {MindEngine} engine @param {object} state @param {string} id @param {string} place @param {number} at */
const believedHidden = (engine, state, id, place, at) => drawnAt(engine, state, place).length > 0 && believedDraws(engine, state, id, place, at).length === 0;

/** 此刻（世界分钟）。 @param {MindEngine} engine @param {object} state @returns {number} */
const clockOf = (engine, state) => clockMinute(engine, state);

/**
 * 为一条感觉到的需要，此刻能走的第一步（见文件头倒推次序）。courses 是本人此刻全部需要的去向。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {Known} known @param {ReadonlyArray<Course>} courses @param {Course} c @param {string[]} hand @param {readonly string[]} taps @param {number} weight @returns {Option[]}
 */
function stepsFor(engine, state, id, known, courses, c, hand, taps, weight, at) {
  /** @type {Option[]} */
  const direct = hand.flatMap((account) => {
    const plan = ingestFor(engine, state, id, account, c);
    return plan === null ? [] : [{ effects: [plan.effect], minutes: plan.minutes, relief: plan.relief, odds: SURE, goal: null }];
  });
  if (c.asleep < 0n) {
    const minutes = possible(() => sleepMinutes(engine, state, id, courses));
    if (minutes !== null) direct.push({ effects: [{ op: 'sleep', actor: id }], minutes, relief: c.s, odds: SURE, goal: null });
  }
  for (const place of taps) {
    for (const d of drawnAt(engine, state, place).filter((x) => supplies(engine, state, id, x.product, c.row.id))) {
      const sip = ingestStockFor(engine, state, id, place, d, c);
      if (sip !== null) direct.push({ effects: [sip.effect], minutes: sip.minutes, relief: sip.relief, odds: SURE, goal: null });
      const fill = drawHere(engine, state, id, place, d, forSale(engine, state, id));
      const item = physicalItemOf(engine, d.product);
      if (fill !== null && item !== null) direct.push({ effects: [fill.effect], minutes: fill.minutes, relief: pieceRelief(engine, state, id, item, c) * BigInt(fill.qty), odds: SURE, goal: null });
    }
  }
  if (direct.length > 0) return direct;
  const trips = goThere(engine, state, id, known, c, weight, at);
  const go = trips(0, (d) => drawnRoom(engine, state, id, d, forSale(engine, state, id)));
  if (go.length === 0) return [];
  // 先拿一件自家放着的空容器再去：同一套算法，多一步的分钟，多装一件容器的量；拿了之后去哪儿到时再定。
  const { minutes } = Object(ruleValue(engine.docData, 'social', 'stow'));
  const lying = hand.filter((account) => lotSpot(engine, state, account) !== null);
  const reached = lying.length === 0 ? new Map() : pickingInPlace(engine, state, id);
  const withVessel = lying.filter((account) => leftOf(engine, state, account, reached) > 0n).flatMap((account) => {
    const vessel = vesselOf(engine, state, account);
    if (vessel === null) return [];
    return trips(Number(minutes), (d) => {
      const holds = vesselHolds(engine, state, vessel, d);
      return holds === 0 ? 0 : holds + drawnRoom(engine, state, id, d, forSale(engine, state, id));
    }).map((o) => ({ ...o, effects: [{ op: 'stow', actor: id, account, qty: 1, direction: pickDirection(engine) }, { op: 'time', minutes: Number(minutes) }], goal: null }));
  });
  return [...go, ...withVessel];
}

/** 分数高的在前：a、b 的 relief × odds ÷ (minutes × left) 交叉相乘比，全程整数。 @param {{o: Option, left: number}} a @param {{o: Option, left: number}} b */
function better(a, b) {
  const x = a.o.relief * BigInt(a.o.odds[0]) * BigInt(b.o.odds[1] * b.o.minutes) * BigInt(b.left);
  const y = b.o.relief * BigInt(b.o.odds[0]) * BigInt(a.o.odds[1] * a.o.minutes) * BigInt(a.left);
  return x > y ? -1 : x < y ? 1 : 0;
}

/**
 * 到了这一刻，本人先核对上次为之去的地方成没成（记进 known），再选一件事做；没有可做的就等到下一个要紧点。返回开始时就发生的事件（如入睡；通常为空）。
 * 买成了一单就从头再想（手边有了就吃上）：用循环而不是自己调自己。轮数上限由眼前推出：本人只买得到眼前对自己摆着的单（此处投影 social/observer.mjs#perceive 的 offers：
 * 摆着的单与听完了的还价），每一轮买成都使其中一张成交、不再摆着，本人这次拿主意期间不挂新单（求购单、卖单在选定做什么之后才对账），
 * 所以买成的轮数不超过进来时眼前的单数，加上最后做决定的一轮；超出即某处说成交了却没成交，报错不空转。不数账簿里别处的单（看不见，也买不到）。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @returns {ReadonlyArray<Readonly<{verb: string, payload: object, targets: readonly string[]}>>}
 */
export function decide(engine, state, id, at) {
  /** @type {import('../economy/trade-mind.mjs').TradeEvent[]} 前几轮买成的事务发出的事件 */
  const bank = [];
  const offers = perceive(engine, state, id, at)?.offers.length ?? 0;
  // 买成、承约与交付都会要求同刻重看一遍。每次必须消耗一张可见单或一份当事人条款。
  const terms = obligationsKnown(engine, state, id, at).length;
  for (let round = 0; round <= offers + terms; round += 1) {
    const out = decideOnce(engine, state, id, at, bank);
    if (out !== null) return [...bank, ...out];
  }
  throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${id} kept trading past ${offers} offers and ${terms} agreements`);
}

/**
 * decide 的一轮。同地卖单买成了一张即把这一轮的事件存进 bank 并返回 null（外层从头再来一轮）；否则返回这一轮的事件。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {import('../economy/trade-mind.mjs').TradeEvent[]} bank
 */
function decideOnce(engine, state, id, at, bank) {
  const { P } = engine;
  if (terminated(engine, state, id).ok || isBusy(engine, state, id)) return [];
  const courses = needCourses(engine, state, id, at);
  /** @type {Known} */
  const stored = knownSupplies(engine, state, id, at);
  let known = stored;
  // 要改哪条记忆：头一次改才整份复制，没改过就还是存着的那份，也不重写。
  const revise = (/** @type {string} */ place, /** @type {string} */ need) => {
    if (known === stored) known = clone(stored);
    return known[place][need];
  };
  const goal = readPath(state, P.minds_goal(id));
  // 不清醒的人不拿主意（如手上的事被打断后昏着的；玩家这时同样什么都做不了，各写者开工都先判清醒）：只记下身体下一次变化的时刻，到时再看。
  if (!awake(engine, state, id).ok) {
    remember(engine, state, id, stored, { known: stored, goal: goal ?? null, wake: nextWake(engine, state, id, at, courses), job: jobOf(readPath(state, P.minds_job(id))) });
    return [];
  }
  // 此处取用点：本人站着的这一处够得着的取用点（place/resource-field.mjs#drawPointsAt，全书唯一判法：人在其中的取用设施与脚下所属的存量单元；与取用写者、菜单、此处投影同一处判）。
  const [standing] = placeChainOf(engine, state, dim(engine, state, kindOfEntity(engine, state, id), id, 'pos').value);
  const taps = standing === undefined ? [] : drawPointsAt(engine, state, standing);
  // 同地有人求购、本人手边相对富余的货，先应单（economy/trade-mind.mjs；卖了之后手边的货现读）。买到货的人是当面拿到的，下一分钟就会再想（手上正忙的做完再想）。
  /** @type {import('../economy/trade-mind.mjs').TradeEvent[]} 买卖事务发出的事件 */
  const events = [];
  const market = marketOf(engine, state, id);
  const orders = market === null ? {} : noteOrders(engine, state, id, at, market, courses);
  // 先履行已承诺的交付，避免回程货物被卖掉或归户。
  const agreements = obligationsKnown(engine, state, id, at);
  const active = agreements.find((r) => r.counterparty === id);
  // 向人约好当面收货，留在交割处到下次身体提醒或期限。危险临近仍先自救。
  const awaitDelivery = (/** @type {number} */ until) => {
    const wake = Math.min(until, nextWake(engine, state, id, at, courses) ?? until);
    if (wake <= at || !affordsDelay(engine, state, courses, wake - at)) return false;
    remember(engine, state, id, stored, { known, goal: null, wake, job: jobOf(readPath(state, P.minds_job(id))) });
    return true;
  };
  const receiving = agreements.find((r) => r.issuer === id);
  if (!active && receiving && placeOf(engine, state, id) === receiving.place &&
      awaitDelivery(receiving.deadlineMinute ?? receiving.expiresAtMinute)) return events;
  if (active) {
    const next = promisedStep(engine, state, id, at, active, courses, events);
    if (next?.length) {
      const started = begin(engine, state, id, next, at);
      if (started.ok) return [...events, ...started.events];
    } else if (next) { bank.push(...events); return null; }
  }
  const buyers = sellSurplus(engine, state, id, at, () => atHand(engine, state, id), courses, events);
  wakeMinds(engine, state, buyers, at + 1);
  if (buyers.length > 0) forget(engine, state, id, at);
  const hand = atHand(engine, state, id);
  // 接下的单（接单时看见的快照）：人在挂单处看得见它撤了、成交了（含上面刚应掉的）即忘掉；不在场只按快照里的到期判，过期了即忘掉；吃喝睡打断时留着。
  const accepted = jobOf(readPath(state, P.minds_job(id)));
  let job = accepted !== null && jobStands(engine, state, id, accepted, at) ? accepted : null;
  const felt = courses.filter((c) => c.s > 0n && c.s >= (perceivedAt8(engine, state, id, c.row) ?? 0n));
  // 缓过来的需要：忘掉那次扑空，下次可以再去。
  for (const [place, needs] of Object.entries(stored)) for (const [need, seen] of Object.entries(needs)) {
    if (seen.stuck !== undefined && !felt.some((c) => c.row.id === need)) delete revise(place, need).stuck;
  }
  // 为某条需要来到某地：那里有能补它的东西算成（这会儿吃不吃得下另说），没有算扑空。走开了（没到）不算。先记下再排选项，免得刚扑空又去。
  // 为之而去的那条记忆到了已经忘了（知情库遗忘，或住处那样东西已不在、开头读出的记忆里没有它）：没有可改的那条，不记成败。
  const here = goal !== undefined && placeOf(engine, state, id) === goal.place && stored[goal.place]?.[goal.need] !== undefined;
  const sought = here ? felt.find((c) => c.row.id === goal.need) : undefined;
  if (sought !== undefined) {
    const seen = revise(goal.place, goal.need);
    if (!anyHere(engine, state, id, goal.need, hand)) {
      seen.lost += 1;
      seen.stuck = gravity(engine, state, courses, sought);
    } else {
      seen.won += 1;
      delete seen.stuck;
    }
  }
  /** @type {Course[]} 手边与记得的地方都补不了的需要（眼前有、只是这会儿吃不下的不算） */
  const unmet = [];
  // 本人站着的地方不算“记得的别处”：这里有没有已由 anyHere 现看过，记忆里的这一处不再拿来当补得了。
  const atPlace = placeOf(engine, state, id);
  const ranked = felt.flatMap((c) => {
    const left = minutesLeft(engine, state, courses, c);
    const weight = gravity(engine, state, courses, c);
    const steps = stepsFor(engine, state, id, known, courses, c, hand, taps, weight, at);
    if (steps.length === 0 && !anyHere(engine, state, id, c.row.id, hand) && !Object.entries(known).some(([p, needs]) => p !== atPlace && needs[c.row.id] !== undefined && worthTrying(needs[c.row.id], weight) && !believedHidden(engine, state, id, p, at))) unmet.push(c);
    return steps.map((o) => ({ need: c.row.id, o, left }));
  });
  // 缺着的器物只在市集上求购、应卖单。
  const atMarket = market !== null && atPlace === market;
  const materials = atMarket && felt.length === 0 ? materialNeeds(engine, state, id, orders, courses) : new Map();
  const lacks = lacksOf(engine, state, id, materials);
  const lacksHere = atMarket ? lacks : [];
  // 补不了的：同地有合适的卖单就买下，买到了从头再想（手边有了就吃上）。求购单在选定这一刻做什么之后再对账（见下）。
  // 自己补不了的，加上家里没钱的人缺着、全户又没有的（同户代买）。
  // 记得哪儿能白取的（如没枯的井里的水）不花钱买、不挂求购，自己的与替家人的同一处筛（trade-mind.mjs#withoutFree）。
  const toBuy = withoutFree(engine, state, id, at, withDependents(engine, state, id, at, courses, known, unmet, atMarket), known);
  if (buyFromAsks(engine, state, id, at, toBuy, courses, known, events, lacksHere)) { bank.push(...events); return null; }
  ranked.sort((a, b) => better(a, b));
  // 缺钱：有补不了的需要而手上没有可出价的钱，这时也要拿余货换钱，不然永远感觉着、永远没钱（总纲 5.3 做工交换）。
  const broke = unmet.length > 0 && !hasMedium(engine, state, id);
  const mayEarn = felt.length === 0 || broke;
  /** 对账本人在这儿的买卖单（下一次拿主意时刻传进去，到期见 trade-mind.mjs#lapse）。正在当面议价时（hold）求购单不为出价的微小漂移撤旧挂新（李白 12-10 性能裁定）。 @param {number | null} expires */
  const trade = (expires) => {
    const keep = atMarket ? new Set([...materials.keys()].map((item) => resourceOfItem(engine, item))) : null;
    if (keep && job) for (const a of accountsOf(engine, state, id)) if (jobUses(engine, job, a.resource)) keep.add(a.resource);
    const deferred = reconcileBids(engine, state, id, at, toBuy, courses, known, expires, events, lacksHere, talk.spoke, keep);
    if (keep) for (const r of deferred) keep.add(r);
    reconcileAsks(engine, state, id, at, mayEarn ? market : null, courses, expires, events, keep);
  };
  /**
   * 开始了一件事之后对账本人摆着的买卖单（李白 12-11 裁定 r4、r6）：这件事是动身走路（要离开此地）或躺下睡觉，就不对账——
   * 他摆着的单已在启程、入睡的那一刻由 walk、sleep 原语撤掉（lifecycle/terminate.mjs#notifyAway → economy/offers.mjs#withdrawOffersAway，玩家与居民同一条路），这里再对账只会在原地新挂一张走到就撤、睡醒才管的单；
   * 在原地醒着做的事照常对账，单子留到这件事做完（做完会再想，续期或撤掉）。
   * @param {ReadonlyArray<Record<string, unknown>>} effects 刚开始的那件事
   */
  const settle = (effects) => {
    if (effects[0].op === 'walk' || effects[0].op === 'sleep') return;
    trade(activityOf(engine, state, id)?.due ?? at);
  };
  // 讨价还价（trade-mind.mjs#haggle，线 7）：一口价接不下来的当面还价，对方还回来就答。必须走开的时刻 = 身体下一次变重一档与集日散场取早者；
  // 卖方的迫切度 = 缺钱时补不了的需要里最重的严重度。买到了从头再想；还了价就站着等对方答（等到这句到期，对方答了会在听到时叫醒，不另多醒），不走开。
  // 等答话与摆出来的买卖单彻底分开（李白 12-10 性能裁定 ②、(c)）：等答话这一回不对账买卖单，已摆着的单照原来的常规到期留着，不被两分钟的等答话带短、反复重挂。
  const closes = marketDay(engine, at).closes;
  const marksAt = nextWake(engine, state, id, at, courses);
  const horizon = marksAt === null ? closes : closes === null ? marksAt : Math.min(marksAt, closes);
  const press = broke ? unmet.reduce((most, c) => (c.s > most ? c.s : most), 0n) : 0n;
  const talk = haggle(engine, state, id, at, { courses, unmet: toBuy, lacks: lacksHere, known, pace: { press, horizon }, hand: () => atHand(engine, state, id), sellAt: mayEarn ? market : null }, events);
  wakeMinds(engine, state, talk.sold, at + 1);
  if (talk.sold.length > 0) forget(engine, state, id, at);
  if (talk.bought) { bank.push(...events); return null; }
  if (talk.waiting !== null) {
    // 等答话的两句话工夫里，自己摆着的单不能到期换号（李白 12-11 整体裁定 3）：快到期的原号续到照常的下一次拿主意（身体下一次变重一档、下一个集日，取晚于这句到期后一分钟的最早者）之后，
    // 只续、不比价、不新挂、不缩短（trade-mind.mjs#holdListings）；照常的时刻一个都没有就不动，绝不续出跟着等答话到期的短单。
    const till = Number(talk.waiting.expiresAtMinute);
    const later = [...(marksAt === null ? [] : [marksAt]), ...(market === null ? [] : [marketDay(engine, at).next])].filter((m) => m > till + 1);
    if (later.length > 0) holdListings(engine, state, id, at, till, Math.min(...later), events);
    remember(engine, state, id, stored, { known, goal: null, wake: talk.waiting.expiresAtMinute, job });
    return events;
  }
  // 到了自己住处，身上该归户的散货交给家户放下：与玩家存放同一个耗时的 stow 原语（to 记到家户名下），占着人，工夫花完货才落户，放完再拿主意。
  // 排在应单与答话之后——那是当面一句话的事，占着手的人答不了话；排在吃喝、做工、出门之前——货先到家里，家里人才用得上。
  // 归户成功后的通知统一由 stow 发出，玩家放下的食物也能唤醒在场家人。
  if (!active && job === null && !agreements.some((r) => r.issuer === id) && (ranked.length === 0 || atMarket)) {
    const business = deliveryChoice(engine, state, id, at, courses, agreements, market);
    if (business && agree(engine, state, business, events)) {
      if (business.op === 'obligation.accept') { bank.push(...events); return null; }
      if (awaitDelivery(at + Number(business.minutes))) return events;
    }
  }
  const homing = atOwnHome(engine, state, id) ? homeStows(engine, state, id, at, job) : [];
  if (homing.length > 0) {
    const started = begin(engine, state, id, homing, at);
    if (started.ok) {
      remember(engine, state, id, stored, { known, goal: null, wake: null, job });
      settle(homing);
      return [...events, ...started.events];
    }
    if (terminated(engine, state, id).ok) return [...events, ...started.events];
  }
  // 眼下没有能直接缓解需要的行动时，沿用卖货的准入接单。可行的吃喝、休息和寻源仍优先。
  const earning = mayEarn && ranked.length === 0;
  /** 缺钱时同样要能撑过往返，工序自身的体力和负重仍由开工准入判定。 @param {ReadonlyArray<Record<string,unknown>>} effects */
  const safe = (effects) => !broke || effects[0]?.op !== 'walk' || affordsTrip(engine, state, id, courses, String(effects[0].place));
  const proposal = earning ? workStep(engine, state, id, job, courses, at) : null;
  const work = proposal && safe(proposal.next) ? proposal : null;
  if (earning) job = work?.job ?? null;
  if (work !== null) {
    const started = begin(engine, state, id, work.next, at);
    if (started.ok) {
      remember(engine, state, id, stored, { known, goal: null, wake: null, job });
      settle(work.next);
      return [...events, ...started.events];
    }
    if (terminated(engine, state, id).ok) return [...events, ...started.events];
    job = null;
  }
  /**
   * 在自己住处把随身的锅罐放下（unloadSteps；与玩家放下同一个耗时的 stow 原语：占着人，工夫花完货才挪，放完再拿主意）。开始了即返回这一轮的事件；没有可放的、开始不了为 null。
   * @returns {import('../economy/trade-mind.mjs').TradeEvent[] | null}
   */
  const tidy = () => {
    const effects = unloadSteps(engine, state, id, job, orders);
    if (effects.length === 0) return null;
    const started = begin(engine, state, id, effects, at);
    if (!started.ok) return terminated(engine, state, id).ok ? [...events, ...started.events] : null;
    remember(engine, state, id, stored, { known, goal: null, wake: null, job });
    settle(effects);
    return [...events, ...started.events];
  };
  for (const { o } of ranked) {
    // 定下去睡的人在家先把锅罐放下：放下要花工夫，这一轮先放，放完再拿主意时去睡。
    if (o.effects[0].op === 'sleep') {
      const tidied = tidy();
      if (tidied !== null) return tidied;
    }
    const started = begin(engine, state, id, o.effects, at);
    if (!started.ok) {
      if (terminated(engine, state, id).ok) return [...events, ...started.events];
      continue;
    }
    // 睡下就翻篇：昨天扑空的地方、市集上没人买、当面谈过没谈成的单，醒来是新的一天，可以再去试、再去谈（扑空、stall 与 haggle 同口径，李白 12-05、12-11 裁定）。
    if (o.effects[0].op === 'sleep') {
      for (const [place, needs] of Object.entries(known)) for (const need of Object.keys(needs)) if (needs[need].stuck !== undefined) delete revise(place, need).stuck;
    }
    remember(engine, state, id, stored, { known, goal: o.goal, wake: null, job });
    if (o.effects[0].op === 'sleep') forget(engine, state, id, at);
    // 摆着的单只在本人还在这儿、醒着的时候作数：要走、要睡时已由原语收摊，不再对账；原地做的事做完会再想，续期或撤掉（settle）。
    settle(o.effects);
    return [...events, ...started.events];
  }
  // 没别的可做：没感觉到需要的照记着的求购备货、挑余货上市、缺件赶集、有手艺的集日去看看；缺钱买不了所需的挑余粮上市；有补不了的需要、手上有钱的走去市集。
  const sell = () => sellTrip(engine, state, id, at, market, orders, courses, known, taps);
  // 开集且付得起时，先给原料求购一次在场成交的机会。散集仍未买到就自己备料。
  const waiting = closes !== null && hasMedium(engine, state, id) && lacksHere.some((l) => materials.has(physicalItemOf(engine, l.resource)));
  // 同场有人正要手里的货，先留在摊上交割，不为另一张备货单离场。
  const serving = atMarket && closes !== null && Object.keys(orders).length > 0 && offersStanding(engine, state, id, at).some((o) => {
    const r = o.want.resource;
    return !isMedium(engine, r) && accountsOf(engine, state, id).some((a) => a.resource === r && a.balance >= o.want.qty
      && isSpendable(engine, a.purpose) && availablePiece(engine, state, a.account) && lotSpot(engine, state, a.account) === null)
      && (pantryOf(engine, state, id, at).spare(r) || readyToSell(engine, state, id, r, courses)) >= o.want.qty;
  });
  const supply = earning && !waiting && !serving ? supplyStep(engine, state, id, orders, courses) : null;
  const errand = (earning
    ? (supply && safe(supply) ? supply : null) ?? sell() ?? buyTrip(engine, state, id, at, market, toBuy, courses, lacks, known, taps) ?? craftVisit(engine, state, id, at, market, orders, courses, known, taps, broke)
    : broke ? sell() : buyTrip(engine, state, id, at, market, toBuy, courses, [], known, taps))
    ?? homeTrip(engine, state, id, at, courses, job);
  if (errand !== null) {
    const started = begin(engine, state, id, errand, at);
    if (started.ok) {
      remember(engine, state, id, stored, { known, goal: null, wake: null, job });
      settle(errand);
      return [...events, ...started.events];
    }
    if (terminated(engine, state, id).ok) return [...events, ...started.events];
  }
  // 没事可做而人在家：先把锅罐放下，放完再想（背着它们挑不动的货这时才挑得动）。
  const tidied = tidy();
  if (tidied !== null) return tidied;
  // 眼前有、只是这会儿吃不下：等到身体收得了一件，或胃里腾出地方再想。
  const waits = felt.flatMap((c) => usableAt(engine, state, id, at, c, [
    ...suppliesHere(engine, state, id, c.row.id, hand),
    ...Object.values(known).flatMap((needs) => (needs[c.row.id] !== undefined && worthTrying(needs[c.row.id], gravity(engine, state, courses, c)) ? [needs[c.row.id].item] : [])),
  ]));
  const marks = nextWake(engine, state, id, at, courses);
  // 集日是人人知道的日子：没别的事也在开集时想一想。
  const times = [...waits, ...(marks === null ? [] : [marks]), ...(market === null ? [] : [marketDay(engine, at).next])];
  const wake = times.length === 0 ? null : Math.min(...times);
  remember(engine, state, id, stored, { known, goal: null, wake, job });
  trade(wake);
  return events;
}

/**
 * 随身该归户的货（李白 12-04 裁定）：能补本人需要、不是交换媒介的散货，每批减去要留在身上挑去卖的富余（pantryOf().spare，一种货的几批合起来留这么多）。
 * 富余的正是要挑去卖的，归了又取会来回倒。取来装在容器里的不能散放，不归。没有家户的人没处可归。只读。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @returns {Array<{account: string, resource: string, purpose: string, qty: bigint}>}
 */
function forHome(engine, state, id, at) {
  if (householdOf(engine, state, id).house === null) return [];
  const carried = accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose)
    && lotSpot(engine, state, a.account) === null && looseSupply(engine, a));
  if (carried.length === 0) return [];
  const pantry = pantryOf(engine, state, id, at);
  const courses = needCourses(engine, state, id, at);
  /** @type {Map<string, bigint>} 每种货还要留在身上几件 */
  const keep = new Map();
  return carried.filter((a) => nourishing(engine, state, id, a.resource, courses)).flatMap((a) => {
    const left = keep.get(a.resource) ?? pantry.spare(a.resource);
    const held = minQty(a.balance, left);
    keep.set(a.resource, left - held);
    return a.balance > held ? [{ account: a.account, resource: a.resource, purpose: a.purpose, qty: a.balance - held }] : [];
  });
}

/**
 * 把几条放下的原语凑成一件事：放不了的不列（place/stow.mjs#stowable 与写者同一份开工核对），末尾是存放这几件的工夫（rules.social.stow.minutes × 件数）；一条都放不了为空表。
 * 到家归户（homeSteps）与到家安顿（unloadSteps）同用：居民放东西只有这一个出口，都是与玩家同一个耗时的 stow 原语。
 * @param {MindEngine} engine @param {object} state @param {Array<Record<string, unknown>>} stows @returns {Array<Record<string, unknown>>}
 */
function putDown(engine, state, stows) {
  const ready = stows.filter((effect) => stowable(engine, state, effect));
  if (ready.length === 0) return [];
  const { minutes } = Object(ruleValue(engine.docData, 'social', 'stow'));
  return [...ready, { op: 'time', minutes: Number(minutes) * ready.length }];
}

/**
 * 该归户的货（forHome）里此刻真放得下的那几件凑成的一件事（putDown：与存放写者同一份开工核对；放不放得下只看货与人，不看人此刻站在哪儿）；没有该归户的、一件都放不下为空表。
 * @param {import('./work-mind.mjs').Job | null} job
 * 到家归户（homeSteps）做的就是它；人在外头要不要为归户专程回家（homeTrip）也先问它——带着的货到了家也放不下，就不为它白跑一趟。只读。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @returns {Array<Record<string, unknown>>}
 */
function homeStows(engine, state, id, at, job) {
  const goods = forHome(engine, state, id, at).filter((a) => !jobUses(engine, job, a.resource));
  if (goods.length === 0) return [];
  const { house } = householdOf(engine, state, id);
  const direction = putDirection(engine);
  return putDown(engine, state, goods.map((a) => ({ op: 'stow', actor: id, account: a.account, qty: countNumber(a.qty), direction, to: String(house) })));
}

/** @param {MindEngine} engine @param {{account: string, resource: string}} lot */
function looseSupply(engine, { account, resource }) {
  return !isPiece(engine, account) && !isMedium(engine, resource) && physicalItemOf(engine, resource) !== null
    && !takePairs(engine).some((t) => t.product === resource);
}

/** @param {MindEngine} engine @param {object} state @param {string} id @param {string} resource @param {ReturnType<typeof needCourses>} courses */
function nourishing(engine, state, id, resource, courses) {
  const item = String(physicalItemOf(engine, resource));
  return courses.some((c) => pieceRelief(engine, state, id, item, c) > 0n);
}

/** 放下补给时在场的空闲家人，以及当时排定的决策。开工不改任何人的日程。
 * @param {MindEngine} engine @param {object} state @param {import('../lifecycle/terminate.mjs').Handed} lot */
function deliveryAudience(engine, state, lot) {
  if (!looseSupply(engine, lot)) return;
  const { giver, owner, resource } = lot;
  const { house, members } = householdOf(engine, state, giver);
  const at = clockOf(engine, state);
  if (house !== owner || !nourishing(engine, state, giver, resource, needCourses(engine, state, giver, at))) return;
  const here = perceive(engine, state, giver, at)?.people ?? [];
  const peers = members.filter((m) => m !== giver && here.includes(m) && !isBusy(engine, state, m) && readPath(state, engine.P.minds_since(m)) !== undefined);
  return peers.map((id) => ({ id, wake: readPath(state, engine.P.minds_wake(id)) ?? null }))
    .filter(({ wake }) => wake === null || wake > at);
}

/** 只有交付成功才提前决策。刚到场、已经重新拿过主意或已离开的家人不重排。
 * @param {MindEngine} engine @param {object} state @param {import('../lifecycle/terminate.mjs').Handed} lot @param {unknown} tx
 * @param {Array<{id: string, wake: number | null}> | undefined} audience */
function wakeAtDelivery(engine, state, lot, tx, audience) {
  if (!audience?.length) return;
  const { house, members } = householdOf(engine, state, lot.giver);
  if (house !== lot.owner) return;
  const at = clockOf(engine, state);
  const here = perceive(engine, state, lot.giver, at)?.people ?? [];
  const waiting = audience.filter(({ id, wake }) => members.includes(id) && here.includes(id)
    && (readPath(state, engine.P.minds_wake(id)) ?? null) === wake);
  wakeMinds(engine, state, waiting.map((m) => m.id), at, tx);
}

export const ON_DELIVERY = registerHandedHandler('rules/act/mind.mjs#wakeAtDelivery', wakeAtDelivery, deliveryAudience);

/** 在本人的事务里写知情库；写者拒绝即报错（知情写入不会被世界拒绝，拒即数据坏）。 @param {MindEngine} engine @param {object} state @param {string} id @param {(tx: unknown) => unknown} f */
function write(engine, state, id, f) {
  const r = runTransaction(engine, state, f);
  if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `knowing of ${id} cannot be written: ${String(r.code)}`);
}

/**
 * 开始一件事；是出门（含走路），人此刻在自己住处的先与在家的家人碰面（离家前说一声、看一眼家里，economy/surplus.mjs#meetAtHome）。
 * 走之前再看一眼所在处由走路原语在启程那一刻统一做（离场通知，social/observer.mjs#onAway：玩家与居民同一条路），不在这里另看。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {ReadonlyArray<Record<string, unknown>>} effects @param {number} at
 */
function begin(engine, state, id, effects, at) {
  if (effects.some((e) => e.op === 'walk') && atOwnHome(engine, state, id)) write(engine, state, id, (tx) => meetAtHome(engine, state, id, at, true, tx));
  return startActivity(engine, state, { actor: id, effects: [...effects] }, id);
}


/**
 * 在住处安顿时，散货与容器连同内容物按原批次放下，有家户的交给家户。
 * 与玩家放下同一个 stow 原语（交给家户用它的 to 参数），每件一条，末尾是存放这几件的工夫（rules.social.stow.minutes × 件数）；
 * 放不了的不列（穿戴着的、装着逐件物的，place/stow.mjs#stowable 与写者同一份核对）；记着有人求购、留着卖或接了单要交的散货器具不放。
 * 人不在自己住处、没有可放的为空表。只读。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {import('./work-mind.mjs').Job | null} job 接下的单的快照（要交的货照它记的，不翻账簿） @param {Readonly<Record<string, string>>} orders @returns {Array<Record<string, unknown>>}
 */
export function unloadSteps(engine, state, id, job, orders) {
  if (!atOwnHome(engine, state, id)) return [];
  const owner = householdOf(engine, state, id).house ?? id;
  const left = new Map();
  const at = clockOf(engine, state);
  const stalls = stallsOf(engine, state, id, at);
  const pantry = pantryOf(engine, state, id, at);
  const courses = needCourses(engine, state, id, at);
  const direction = putDirection(engine);
  const stows = accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose) && lotSpot(engine, state, a.account) === null
    && !isMedium(engine, a.resource) && physicalItemOf(engine, a.resource) !== null && !jobUses(engine, job, a.resource))
    .flatMap((a) => {
      const r = a.resource;
      // 家用口粮已由 forHome 拆分。器物按同一张有效订单共用余量，不能每个批次各留一份。
      if (!isPiece(engine, a.account) && pantry.spare(r) > 0n) return [];
      let keep = 0n;
      if (orders[r] !== undefined && availablePiece(engine, state, a.account)) {
        if (!left.has(r)) {
          const spare = goodsSpare(engine, state, id, r, courses);
          const missed = stalls.some((s) => Object.hasOwn(s, r) && readQty(s[r], r) >= spare);
          left.set(r, missed ? 0n : minQty(spare, readQty(orders[r], r)));
        }
        const vessel = vesselOf(engine, state, a.account);
        const loaded = vessel && vesselContents(engine, state, { holder: id, account: a.account, balance: a.balance,
          qty: a.balance, instance: isPiece(engine, a.account) ? vessel.id : null }).size > 0;
        if (!loaded) keep = minQty(a.balance, left.get(r));
        left.set(r, left.get(r) - keep);
      }
      return a.balance <= keep ? [] : [{ op: 'stow', actor: id, account: a.account, qty: countNumber(a.balance - keep), direction, ...(owner === id ? {} : { to: String(owner) }) }];
    });
  return putDown(engine, state, stows);
}

/**
 * 身上带着该归户的货而人在外头、别的事都没有了：回家（买完东西的自然收尾）。只为到了家真放得下的货回（homeStows：与到家归户同一份核对）——
 * 带着的到了家也放不下（李白 12-14 R4），回去只会原样再出门，不跑这一趟。走不起或走不到即 null。
 * @param {import('./work-mind.mjs').Job | null} job
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses @returns {Array<Record<string, unknown>> | null}
 */
function homeTrip(engine, state, id, at, courses, job) {
  if (atOwnHome(engine, state, id) || homeStows(engine, state, id, at, job).length === 0) return null;
  // 没有常住处（homePlace 缺省）的人没处可回，不当作出错。
  const home = homePlaceOf(engine, state, id);
  if (home === null) return null;
  return affordsTrip(engine, state, id, courses, home) ? [{ op: 'walk', actor: id, place: home }] : null;
}

/**
 * 同户代买：没钱的家人感觉到了某条需要而全户缺货时，算进本人要买的里。到市集时也可拿余货出价，实际可交量由 bidFunds 核。
 * 缺口按“他要几件”折成本人这条需要的严重度（身体大小不同，一件顶的分量不同），同一条需要几个人的加起来、连本人自己补不了的那份。
 * 要什么货取本人记得的、能补这条需要的东西（与求购单同一处记忆）。返回并好的补不了清单。只读。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses @param {Known} known @param {ReadonlyArray<Course>} own @param {boolean} atMarket @returns {Course[]}
 */
function withDependents(engine, state, id, at, courses, known, own, atMarket) {
  if (!atMarket && !hasMedium(engine, state, id)) return [...own];
  // 家人有没有钱、缺什么，只凭本人知道的（同在家现读，否则上次在家碰面时说的；surplus.mjs#householdView）。
  const others = householdView(engine, state, id, at).kin.flatMap((k) => (k.report === null || k.report.medium ? [] : [{ m: k.id, courses: reportedCourses(engine, k.report) }]));
  if (others.length === 0) return [...own];
  const stock = [...pantryOf(engine, state, id, at).stock.keys()].flatMap((resource) => physicalItemOf(engine, resource) ?? []);
  const wanted = new Map(own.map((c) => [c.row.id, c]));
  for (const { m, courses: theirCourses } of others) {
    for (const theirs of theirCourses) {
      if (theirs.s <= 0n || theirs.s < (perceivedAt8(engine, state, m, theirs.row) ?? 0n)) continue;
      if (stock.some((item) => pieceRelief(engine, state, m, item, theirs) > 0n)) continue;
      const mine = courses.find((c) => c.row.id === theirs.row.id);
      const item = Object.keys(known).sort().map((p) => known[p][theirs.row.id]?.item).find((i) => i !== undefined);
      if (mine === undefined || item === undefined) continue;
      const each = pieceRelief(engine, state, m, item, theirs);
      const piece = pieceRelief(engine, state, id, item, mine);
      if (each <= 0n || piece <= 0n) continue;
      // 替家人去买时，本人感觉到的同一条一并算上（全户都没有，自己那份也得买）。
      const had = wanted.get(mine.row.id) ?? (mine.s > 0n && mine.s >= (perceivedAt8(engine, state, id, mine.row) ?? 0n) ? mine : undefined);
      wanted.set(mine.row.id, { ...mine, s: (had?.s ?? 0n) + ((theirs.s + each - 1n) / each) * piece });
    }
  }
  return [...wanted.values()];
}

/** 记得的市集上有没有人求购（bids）、卖货（asks）：知情库 market 面，亲见或听说、还没忘。 @param {MindEngine} engine @param {object} state @param {string} id @param {string} market @param {number} at */
function heardOf(engine, state, id, market, at) {
  const b = marketBelief(engine, state, id, market, at);
  return { demand: b !== null && b.bids.size > 0, supply: b !== null && b.asks.size > 0 };
}

/** 照本人此刻在市集上看到的更新记着的求购（work-mind.mjs#ordersSeen，记进知情库 orders 面），返回最新的。 @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {string} market @param {ReadonlyArray<Course>} courses @returns {Record<string, string>} */
function noteOrders(engine, state, id, at, market, courses) {
  const had = recall(engine, state, id, market, ASPECT.orders, at);
  const before = had === null ? {} : textsOf(had.v);
  const next = ordersSeen(engine, state, id, market, at, courses, before);
  if (canonical(next) === canonical(before)) return next;
  write(engine, state, id, (tx) => {
    if (Object.keys(next).length === 0) learn(engine, state, id, market, ASPECT.orders, null, tx);
    else witness(engine, state, id, market, ASPECT.orders, next, at, VIA.saw, false, tx);
  });
  return next;
}

/**
 * 集日没别的事、人不在市集上：要不要空着手专程走去市集看看有没有活、有没有人要（李白 12-14 R4；只凭本人自己的处境与主观知情，不读世界真值）。
 * 「见到求购接不接」从不按贫富拦人（work-mind.mjs#ordersSeen、workStep、canSupply）；这里管的只是没有单在手时值不值得跑这一趟，满足其一才去：
 * (a) 真有手艺（hasCraft）；(b) 记着或听说集上有人求购本人供得上的货（orders 非空，或知情库 market 面的求购里有 canSupply 的）；
 * (c) 手上没有交易媒介、又有力气活可干（canGather）——身无分文的人有挣口饭钱的动机去碰零活。有钱、没手艺、也没听说有人收的人，不无故去空集市站着。
 * 不记「这场集去过了」：先到的人离场喝口水、回趟家，照样可以再去（晚到的买主卖主要靠他们在场才碰得上；李白 12-14 消融裁定）。
 * 人不会因此在家与市集之间空转：到了集上没有拿得到的余货不回家取（sellTrip）、带着的货到家放不下不回家（homeTrip），离开集市只为身体的需要。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {string | null} market @param {Readonly<Record<string, string>>} orders @param {ReadonlyArray<Course>} courses @param {Known} known @param {readonly string[]} taps @returns {Array<Record<string, unknown>> | null}
 */
function craftVisit(engine, state, id, at, market, orders, courses, known, taps, broke = false) {
  if (market === null || !marketDay(engine, at).open || placeOf(engine, state, id) === market) return null;
  const belief = marketBelief(engine, state, id, market, at);
  const called = () => belief !== null && [...belief.bids.keys()].some((resource) => canSupply(engine, state, id, resource));
  if (!(Object.keys(orders).length > 0 || called() || (!broke && ((!hasMedium(engine, state, id) && canGather(engine, state, id)) || hasCraft(engine, state, id))))) return null;
  return setOut(engine, state, id, known, courses, taps, market);
}

/**
 * 翻篇（睡下、卖出时调）：扑空记录（知情库 stall 面）与当面谈过没谈成的那一档（haggle 面，trade-mind.mjs#noteHaggle）整面忘掉（knowing.mjs#forgetAspect），可以再去试、再去谈。
 * haggle 面在成交那一笔里已由 knowing.mjs#recordTrade 忘掉（卖出、买到、还价被接下同一处），这里管的是睡下；扑空的清理时机不变（卖出、睡下）。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at
 */
function forget(engine, state, id, at) {
  const had = [ASPECT.stall, ASPECT.haggle].filter((aspect) => recallAll(engine, state, id, aspect, at).length > 0);
  if (had.length === 0) return;
  write(engine, state, id, (tx) => { for (const aspect of had) forgetAspect(engine, state, id, aspect, tx); });
}

/**
 * 挑余粮上市的下一步（见文件头）：随身已经带着超出自家边际的货就走去市集；还放在眼前的住处就先拿起来。到了市集没卖掉的记下余量。没有可做的为 null。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {string | null} market @param {Readonly<Record<string, string>>} orders @param {ReadonlyArray<Course>} courses @param {Known} known @param {readonly string[]} taps @returns {Array<Record<string, unknown>> | null}
 */
function sellTrip(engine, state, id, at, market, orders, courses, known, taps) {
  if (market === null || (!marketDay(engine, at).open && !heardOf(engine, state, id, market, at).demand && !tradedAt(engine, state, id, market, at))) return null;
  const pantry = pantryOf(engine, state, id, at);
  const goods = [...pantry.stock.keys()].sort().flatMap((resource) => {
    const spare = pantry.spare(resource);
    return spare > 0n ? [{ resource, spare }] : [];
  });
  // 非食用的货只有记着有人求购、又逢集日才挑去。
  if (marketDay(engine, at).open) {
    for (const resource of Object.keys(orders).sort()) {
      const spare = goodsSpare(engine, state, id, resource, courses);
      if (spare > 0n) goods.push({ resource, spare });
    }
  }
  // 扑空按资源分记（李白 12-05 裁定 #121 甲）：不同资源的件数不能相加。只排除自家有人记着扑空且余量没再多出来的那一样。
  const stalls = stallsOf(engine, state, id, at);
  const open = goods.filter((g) => !stalls.some((s) => Object.hasOwn(s, g.resource) && readQty(s[g.resource], `minds.stall.${g.resource}`) >= g.spare));
  if (open.length === 0) return null;
  const hand = atHand(engine, state, id).map((account) => ({ account, ...parseAccount(engine, account), spot: lotSpot(engine, state, account), balance: accountsOf(engine, state, parseAccount(engine, account).holder).find((a) => a.account === account)?.balance ?? 0n }));
  const brought = open.filter((g) => hand.some((a) => a.holder === id && a.spot === null && a.balance > 0n && a.resource === g.resource && availablePiece(engine, state, a.account)));
  const carried = brought.length > 0;
  const there = placeOf(engine, state, id) === market;
  if (there && carried) {
    // 只记实际带到市集上的那几样；没带去的不算扑空。
    const next = { ...Object(recall(engine, state, id, market, ASPECT.stall, at)?.v), ...Object.fromEntries(brought.map((g) => [g.resource, String(g.spare)])) };
    write(engine, state, id, (tx) => witness(engine, state, id, market, ASPECT.stall, next, at, VIA.did, false, tx));
    return null;
  }
  if (!there && !affordsTrip(engine, state, id, courses, market)) return null;
  if (carried) return fillFirst(engine, state, id, known, courses, taps, market) ?? [{ op: 'walk', actor: id, place: market }];
  const home = homePlaceOf(engine, state, id);
  // 余粮放在住处、人在外头：先回去取（没有常住处的人没处可取，跳过）。回去之前凭本人记着的核一遍（observer.mjs#goodsKnownAt，不翻账本；李白 12-14 R4）：
  // 这几样里得至少有一样，本人记着住处放着、而且此刻背得动至少一件——自家的富余是全户的账（pantryOf 连家人随身带着的也算在内），
  // 货在家人身上、家里那份早被拿走了、或一件就背不动的，回去也拿不到，不为它在家与市集之间来回跑。
  if (home !== null && placeOf(engine, state, id) !== home) {
    const kept = goodsKnownAt(engine, state, id, home, at);
    const fetchable = open.some((g) => {
      const atHome = kept.get(g.resource) ?? 0n;
      return atHome > 0n && unslowedPieces(engine, state, id, pieceMass(engine, state, g.resource), countNumber(minQty(g.spare, atHome))) >= 1;
    });
    if (!fetchable) return null;
    return possible(() => walkMinutes(engine, state, id, home)) === null ? null : [{ op: 'walk', actor: id, place: home }];
  }
  for (const g of open) {
    const lying = hand.filter((a) => a.resource === g.resource && a.spot !== null && saleStock(engine, state, a.account));
    const reached = lying.length === 0 ? new Map() : pickingInPlace(engine, state, id);
    const stored = lying.map((a) => ({ account: a.account, rem: a.balance - (reached.get(a.account) ?? 0n) })).find((a) => a.rem > 0n);
    if (stored === undefined) continue;
    const { minutes } = Object(ruleValue(engine.docData, 'social', 'stow'));
    const ordered = orders[g.resource] === undefined ? g.spare : minQty(g.spare, readQty(orders[g.resource], g.resource));
    const qty = unslowedPieces(engine, state, id, pieceMass(engine, state, g.resource), countNumber(minQty(ordered, stored.rem)));
    if (qty < 1) continue;
    return [{ op: 'stow', actor: id, account: stored.account, qty, direction: pickDirection(engine) }, { op: 'time', minutes: Number(minutes) }];
  }
  return null;
}

/** 这种货一件有多重（千克；物品行的 massKg）。 @param {MindEngine} engine @param {object} state @param {string} resource @returns {number} */
function pieceMass(engine, state, resource) {
  const item = String(physicalItemOf(engine, resource));
  return Number(dim(engine, state, kindOfEntity(engine, state, item), item, 'massKg').value);
}

/**
 * 这一趟去 place 再回来走不走得起：走得到，且按醒着的速度走完往返，任何会致死的需要都到不了它登记的最重一档（身体已经快撑不住的人不出远门）。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {ReadonlyArray<Course>} courses @param {string} place @param {ReadonlySet<string>} [saving] 这一趟去解决的需要，不核 @returns {boolean}
 */
function affordsTrip(engine, state, id, courses, place, saving) {
  const minutes = possible(() => walkMinutes(engine, state, id, place));
  return minutes !== null && affordsDelay(engine, state, courses, minutes, saving);
}

/** @param {MindEngine} engine @param {object} state @param {ReadonlyArray<Course>} courses @param {number} minutes @param {ReadonlySet<string>} [saving] */
function affordsDelay(engine, state, courses, minutes, saving) {
  return courses.every((c) => {
    const lethal = c.row.lethal8;
    if (lethal === null || saving?.has(c.row.id)) return true;
    const worst = stageMarks8(engine, state, c.row).filter((m) => m < lethal).at(-1) ?? lethal;
    const left = minutesToReach(engine, c.s, worst, c.awake);
    return c.s < worst && (left === null || left > 2 * minutes);
  });
}

/**
 * 出远门前备水（李白 12-03 第二轮裁定 2）：往返步行会让某条会致死、能从取用点装走的需要走到本人感知点，而身上带的又撑不到回来的，
 * 先提自家放着、正盛着它的容器；没有才走到记得的取用点装满（手上没容器先拿一件空的）。返回这一步，不用做或做不了为 null。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {Known} known @param {ReadonlyArray<Course>} courses @param {readonly string[]} taps @param {string} market
 * @returns {Array<Record<string, unknown>> | null}
 */
function fillFirst(engine, state, id, known, courses, taps, market) {
  const trip = possible(() => walkMinutes(engine, state, id, market));
  if (trip === null) return null;
  for (const c of courses) {
    const felt = perceivedAt8(engine, state, id, c.row);
    if (c.row.lethal8 === null || felt === null) continue;
    const until = c.s >= felt ? 0 : minutesToReach(engine, c.s, felt, c.awake);
    if (until === null || until > 2 * trip) continue;
    // 身上带的撑得到回来就直接走，不为没装满的半罐专程跑一趟（李白线 11）。
    if (carriedCovers(engine, state, id, c, 2 * trip - until)) continue;
    const { minutes } = Object(ruleValue(engine.docData, 'social', 'stow'));
    const filled = filledVessel(engine, state, id, c.row.id);
    if (filled !== undefined) return [{ op: 'stow', actor: id, account: filled, qty: 1, direction: pickDirection(engine) }, { op: 'time', minutes: Number(minutes) }];
    const points = [...new Set([...taps, ...Object.keys(known).filter((p) => known[p][c.row.id] !== undefined).sort()])]
      .flatMap((place) => believedDraws(engine, state, id, place, clockOf(engine, state)).filter((d) => supplies(engine, state, id, d.product, c.row.id)).map((d) => ({ place, d })));
    if (points.length === 0) continue;
    for (const { place, d } of points.filter((p) => taps.includes(p.place))) {
      const fill = drawHere(engine, state, id, place, d, forSale(engine, state, id));
      if (fill !== null) return [fill.effect];
    }
    // 不绕远打水（李白 12-04 裁定 2）：别处的取用点须比目的地近，或与此刻所在地同属一个聚落。
    const here = placeOf(engine, state, id);
    const org = here === null ? undefined : governorOf(engine, state, here)?.org;
    const away = points.filter((p) => !taps.includes(p.place) && ((possible(() => walkMinutes(engine, state, id, p.place)) ?? Infinity) < trip || (org !== undefined && governorOf(engine, state, p.place)?.org === org)));
    const to = away.find((p) => drawnRoom(engine, state, id, p.d, forSale(engine, state, id)) > 0 && possible(() => walkMinutes(engine, state, id, p.place)) !== null);
    if (to !== undefined) return [{ op: 'walk', actor: id, place: to.place }];
    const hand = atHand(engine, state, id).map((account) => ({ account, spot: lotSpot(engine, state, account), vessel: vesselOf(engine, state, account) }));
    if (hand.some((a) => a.vessel !== null && a.spot === null)) continue;
    const lying = hand.filter((a) => a.spot !== null && a.vessel !== null);
    const reached = lying.length === 0 ? new Map() : pickingInPlace(engine, state, id);
    const spare = lying.find((a) => leftOf(engine, state, a.account, reached) > 0n && [...points.filter((p) => taps.includes(p.place)), ...away].some((p) => vesselHolds(engine, state, Object(a.vessel), p.d) > 0));
    if (spare === undefined) continue;
    return [{ op: 'stow', actor: id, account: spare.account, qty: 1, direction: pickDirection(engine) }, { op: 'time', minutes: Number(minutes) }];
  }
  return null;
}

/** 身上带着的能把这条需要往后顶多少分钟，够不够 minutes。 @param {MindEngine} engine @param {object} state @param {string} id @param {Course} c @param {number} minutes @returns {boolean} */
function carriedCovers(engine, state, id, c, minutes) {
  const relief = accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose) && lotSpot(engine, state, a.account) === null).reduce((sum, a) => {
    const item = physicalItemOf(engine, a.resource);
    return item === null ? sum : sum + pieceRelief(engine, state, id, item, c) * a.balance;
  }, 0n);
  const covered = minutesToReach(engine, 0n, relief, c.awake);
  return covered !== null && covered >= minutes;
}

/** 账户此刻的余额（没有即 0）。 @param {MindEngine} engine @param {object} state @param {string} account @returns {bigint} */
const balanceIn = (engine, state, account) => accountsOf(engine, state, parseAccount(engine, account).holder).find((a) => a.account === account)?.balance ?? 0n;

/** 除掉家里人正伸手拿的，这个账户还剩几件可拿。 @param {MindEngine} engine @param {object} state @param {string} account @param {ReadonlyMap<string, bigint>} reached @returns {bigint} */
const leftOf = (engine, state, account, reached) => balanceIn(engine, state, account) - (reached.get(account) ?? 0n);

/** 够得着的、拿一件起来就带得走能补这条需要的东西的容器账户（带什么与 stow 拿起同一判）。 @param {MindEngine} engine @param {object} state @param {string} id @param {string} need @returns {string | undefined} */
function filledVessel(engine, state, id, need) {
  const lying = atHand(engine, state, id).filter((account) => withinReach(engine, state, id, account));
  const reached = lying.length === 0 ? new Map() : pickingInPlace(engine, state, id);
  return lying.find((account) => {
    const vessel = leftOf(engine, state, account, reached) > 0n ? vesselOf(engine, state, account) : null;
    if (vessel === null) return false;
    const { holder } = parseAccount(engine, account);
    const balance = balanceIn(engine, state, account);
    const held = vesselContents(engine, state, { holder, account, balance, qty: 1n, instance: isPiece(engine, account) ? vessel.id : null });
    return [...held.keys()].some((product) => supplies(engine, state, id, product, need));
  });
}

/** 出门去市集的这一步：身体撑不住往返即不去（saving 里的需要正是这一趟要去解决的，不拦）；该先装水的先装水。 @param {MindEngine} engine @param {object} state @param {string} id @param {Known} known @param {ReadonlyArray<Course>} courses @param {readonly string[]} taps @param {string} market @param {ReadonlySet<string>} [saving] @returns {Array<Record<string, unknown>> | null} */
function setOut(engine, state, id, known, courses, taps, market, saving) {
  return affordsTrip(engine, state, id, courses, market, saving) ? fillFirst(engine, state, id, known, courses, taps, market) ?? [{ op: 'walk', actor: id, place: market }] : null;
}

/** 有补不了的需要、手上有可出价的钱、不在市集上：走去市集（集日直接去，平日要在那儿见过卖货或成交过）。 @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {string | null} market @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {ReadonlyArray<unknown>} lacks 缺着的器物（只等集日去） @param {Known} known @param {readonly string[]} taps @returns {Array<Record<string, unknown>> | null} */
function buyTrip(engine, state, id, at, market, unmet, courses, lacks, known, taps) {
  if (market === null || (unmet.length === 0 && lacks.length === 0) || placeOf(engine, state, id) === market || !hasMedium(engine, state, id)) return null;
  if (!marketDay(engine, at).open && (unmet.length === 0 || (!heardOf(engine, state, id, market, at).supply && !tradedAt(engine, state, id, market, at)))) return null;
  // 这趟确实去买的需要（含它们的溢出下级，如饿到动用储备）不拦，否则快饿死的人反而不去买粮；不去买的（如缺水）照拦。
  const saving = new Set();
  for (const c of needsToBuy(engine, state, id, unmet, courses, known)) for (let x = c; x !== undefined; x = below(courses, x)) saving.add(x.row.id);
  return setOut(engine, state, id, known, courses, taps, market, saving);
}

/** 眼前（随身、自己住处、此处取用点）能补这条需要的物品：取用点的看此处投影里还有余量的（social/observer.mjs#perceive 的 sources，与给玩家看的眼前同一份）。 @param {MindEngine} engine @param {object} state @param {string} id @param {string} need @param {string[]} hand @returns {string[]} */
function suppliesHere(engine, state, id, need, hand) {
  const held = hand.map((account) => parseAccount(engine, account).resource);
  const drawn = (perceive(engine, state, id, clockOf(engine, state))?.sources ?? []).filter((x) => x.qty > 0n).map((x) => x.product);
  return [...new Set([...held, ...drawn])].filter((resource) => supplies(engine, state, id, resource, need)).map((resource) => String(physicalItemOf(engine, resource)));
}

/** 眼前有没有能补这条需要的东西（吃不吃得下另说）。 @param {MindEngine} engine @param {object} state @param {string} id @param {string} need @param {string[]} hand @returns {boolean} */
const anyHere = (engine, state, id, need, hand) => suppliesHere(engine, state, id, need, hand).length > 0;

/**
 * 眼前有或记得哪儿有、这会儿吃不下的，什么时候再想：身体还收不了一件的，等到收得了；收得了而没吃成的（胃满），等胃里腾出地方。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {Course} c @param {string[]} items @returns {number[]}
 */
function usableAt(engine, state, id, at, c, items) {
  return items.flatMap((item) => {
    const piece = pieceRelief(engine, state, id, item, c);
    if (c.takes < piece) {
      const minutes = minutesToReach(engine, c.takes, piece, c.awake);
      return minutes === null ? [] : [at + minutes];
    }
    return stomachEasesAt(engine, state, id, at) ?? [];
  });
}

/**
 * 复生或听到新消息时，仍有自主心智且手上没事的人可提前到 at 拿主意。复生在原事务内重排，回滚时一起撤销。
 * @param {MindEngine} engine @param {object} state @param {readonly string[]} ids @param {number} at @param {unknown} [tx]
 */
export function wakeMinds(engine, state, ids, at, tx) {
  const { P } = engine;
  const up = [...new Set(ids)].filter((x) => readPath(state, P.minds_since(x)) !== undefined && !isBusy(engine, state, x) && !(Number(readPath(state, P.minds_wake(x)) ?? Infinity) <= at));
  if (up.length === 0) return;
  const schedule = (/** @type {unknown} */ t) => {
    for (const x of up) if (!terminated(engine, state, x).ok) writePath(state, P.minds_wake(x), at, t);
  };
  if (tx !== undefined) return schedule(tx);
  const r = runTransaction(engine, state, schedule);
  if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `wakes cannot be moved up: ${String(r.code)}`);
}

/** 写本人的记录：只写变了的项，空的项删去；都没变就不开事务。base 是这一回拿主意开头读出的记忆（observer.mjs#knownSupplies），记忆的改动按它比。 @param {MindEngine} engine @param {object} state @param {string} id @param {Known} base @param {{known: Known, goal: Option['goal'], wake: number | null, job: import('./work-mind.mjs').Job | null}} m */
function remember(engine, state, id, base, m) {
  const at = clockOf(engine, state);
  // 这一回没改记忆（revise 没被调过，仍是开头读出的那一份）即不必再比。
  const tries = m.known === base ? [] : triesChanges(m.known, base);
  if (changesOf(engine, state, id, m).length === 0 && tries.length === 0) return;
  const r = runTransaction(engine, state, (tx) => {
    if (terminated(engine, state, id).ok) return;
    writeMind(engine, state, id, m, tx);
    writeTries(engine, state, id, tries, at, tx);
  });
  if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `mind of ${id} cannot be written: ${String(r.code)}`);
}

/**
 * 本人的记录（minds.<本人> 的 goal、wake、job）里和存着的不一样的项（value 为 null 即该删去）。记得的地方在知情库里，见 triesChanges。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {{goal: Option['goal'], wake: number | null, job: import('./work-mind.mjs').Job | null}} m
 * @returns {Array<{path: import('../../kernel/types.d.ts').StatePath<string>, value: unknown}>}
 */
function changesOf(engine, state, id, { goal, wake, job }) {
  const { P } = engine;
  // 接下的单存成记录（件数记串，work-mind.mjs#jobRecord）：与存着的按规范形比，快照没变不重写。
  return [{ path: P.minds_goal(id), value: goal }, { path: P.minds_wake(id), value: wake }, { path: P.minds_job(id), value: job === null ? null : jobRecord(job) }].filter(({ path, value }) => {
    const had = readPath(state, path);
    if (value === null || had === undefined) return had !== undefined || value !== null;
    return had !== value && canonical(had) !== canonical(value);
  });
}

/** @param {MindEngine} engine @param {object} state @param {string} id @param {{goal: Option['goal'], wake: number | null, job: import('./work-mind.mjs').Job | null}} m @param {unknown} tx */
function writeMind(engine, state, id, m, tx) {
  for (const { path, value } of changesOf(engine, state, id, m)) {
    if (value === null) deleteMatch(engine, state, path.pattern, path.segs, tx);
    else writePath(state, path, value, tx);
  }
}

/** 记得的地方里和这一回开头读出的（含群体先验，observer.mjs#knownSupplies）不一样的几处（v 为 null 即那一处整面忘掉）。 @param {Known} known @param {Known} stored @returns {Array<{place: string, v: Record<string, Memory> | null}>} */
function triesChanges(known, stored) {
  return [...new Set([...Object.keys(stored), ...Object.keys(known)])].sort().flatMap((place) => {
    const v = known[place] ?? null;
    return canonical(v) === canonical(stored[place] ?? null) ? [] : [{ place, v }];
  });
}

/** 去过几回（成 + 没成）。 @param {Record<string, Memory> | null | undefined} v */
const visits = (v) => Object.values(v ?? {}).reduce((n, x) => n + x.won + x.lost, 0);

/**
 * 写记得的地方（知情库各地点的 tries 面）：为某条需要去过一回（成或没成）算亲历重温一次（得知时刻刷新、n + 1）；只是扑空忘掉了的，不算重温。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {ReturnType<typeof triesChanges>} changes @param {number} at @param {unknown} tx
 */
function writeTries(engine, state, id, changes, at, tx) {
  for (const { place, v } of changes) {
    if (v === null) { learn(engine, state, id, place, ASPECT.tries, null, tx); continue; }
    const had = recall(engine, state, id, place, ASPECT.tries, at);
    const went = had === null || visits(v) !== visits(memoriesOf(had.v));
    learn(engine, state, id, place, ASPECT.tries, went ? { v, at, got: at, via: VIA.did, n: had === null ? 0 : had.n + 1 } : { ...had, v }, tx);
  }
}

/**
 * 给安置好的居民各建一份记录（gen/residents.mjs 在口粮器具入账之后调）：从此自己拿主意（minds.<本人>.since）；记下住处此刻放着的东西能补哪些需要（亲见，还没试过）；
 * 再与在家的家人碰面（看见家里放着什么、互相知道近况，surplus.mjs#meetAtHome）。本聚落的取用点是群体先验（tapsKnown、observer.mjs#commonKnowledge），不逐人写；
 * 住处后来又放了什么由本人知道的家里放着的东西推出（homeKnown）。
 * @param {MindEngine} engine @param {object} state @param {ReadonlyArray<Readonly<{id: string, home: string}>>} residents @param {number} at @param {unknown} tx
 */
export function openMinds(engine, state, residents, at, tx) {
  for (const { id, home } of residents) {
    // 住处此刻放着的东西能补哪些需要（亲见，都还没试过）：家里的东西用完了也还记得它补什么（买什么、替家人买什么都照它）。
    const here = homeKnown(engine, state, id, at)[home];
    if (here !== undefined) learn(engine, state, id, home, ASPECT.tries, { v: here, at, got: at, via: VIA.saw, n: 0 }, tx);
    writePath(state, engine.P.minds_since(id), at, tx);
    writeMind(engine, state, id, { goal: null, wake: nextWake(engine, state, id, at, needCourses(engine, state, id, at)), job: null }, tx);
  }
  for (const { id } of residents) meetAtHome(engine, state, id, at, true, tx);
}

/**
 * 忙碌时撤去过期唤醒。个体程序故障时也只撤当前唤醒，避免每分钟重入同一处错，不安排自动重试。
 * 总纲 §1.3.3，李白 #152 R3 裁定。保留 minds_since，自主决策可由交易、消息或复生经 wakeMinds 恢复。
 * 没有外部事件时可能一直等下去。对应规则缺陷修复后，其正常决策不再触发这项故障处置。
 * @param {MindEngine} engine @param {object} state @param {readonly string[]} ids
 */
export function cancelWakes(engine, state, ids) {
  if (ids.length === 0) return;
  const r = runTransaction(engine, state, (tx) => {
    for (const id of ids) {
      const path = engine.P.minds_wake(id);
      if (readPath(state, path) !== undefined) deleteMatch(engine, state, path.pattern, path.segs, tx);
    }
  });
  if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `wakes cannot be cleared: ${String(r.code)}`);
}

/** 最近一次决策时刻；没有为 null。 @param {MindEngine} engine @param {object} state @returns {number | null} */
export function nextDecisionAt(engine, state) {
  const wake = firstDue(engine, state, engine.P.minds_wake);
  // 有人对拿主意的居民还了价：那句说完、他听到的那一刻他也要想（offers.mjs#nextHearing；不另记状态）。
  // 对玩家控制的角色还的价同样算（李白 12-11 裁定 r6）：他不由这里拿主意，但推进须停在他听到的那一分钟，等着的玩家才来得及在这句到期前看到、答话（等待的提前收住见 act/resolve.mjs）。
  const hear = nextHearing(engine, state, clockMinute(engine, state), (who) => readPath(state, engine.P.minds_since(who)) !== undefined || controlledByPlayer(engine, state, who));
  const next = Math.min(wake ?? Infinity, hear ?? Infinity, nextExpiry(engine, state));
  return Number.isFinite(next) ? next : null;
}

/**
 * 此刻该拿主意的人：到了决策时刻的，活动刚结束、有这份记录的，和听到了对自己的还价的（offers.mjs#counterHeard：话说完了、听的人就站在说话的那一处、说话的人也还在——
 * 人不在那儿的听不到，不被远处的话叫醒；被叫醒的人拿主意时仍只认自己眼前的，decide 不读这里）。正忙着的不打断（那件事做完会再想），它的时刻已过，去掉。
 * @param {MindEngine} engine @param {object} state @param {number} at @param {ReadonlyArray<string>} ended @returns {string[]}
 */
export function decidersAt(engine, state, at, ended) {
  if (nextExpiry(engine, state) <= at) {
    const result = runTransaction(engine, state, (tx) => expireObligations(engine, state, tx));
    if (!result.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, String(result.code));
  }
  const { P } = engine;
  const up = dueBy(engine, state, engine.P.minds_wake, at);
  const busy = up.filter((id) => isBusy(engine, state, id));
  cancelWakes(engine, state, busy);
  const done = ended.filter((id) => readPath(state, P.minds_since(id)) !== undefined);
  // 听到了对自己的还价、手上没在忙的居民（同 wakeMinds 的口径：正忙的不打断，那句到期即算对方走开）。
  const spoken = counterHeard(engine, state, at).flatMap((o) => (o.counterparty !== null && readPath(state, P.minds_since(o.counterparty)) !== undefined && !isBusy(engine, state, o.counterparty) ? [o.counterparty] : []));
  return [...new Set([...up.filter((id) => !busy.includes(id)), ...done, ...spoken])].sort();
}

function agree(engine, state, command, events) {
  const result = runTransaction(engine, state, (tx) => mutateObligation(engine, state, command, tx));
  if (result.ok) events.push(...(result.events ?? []));
  return result.ok;
}

// 只认在场的招约、本人还记得的实见余量和家户缺口。分成以双方各一日自用量估价。
function deliveryChoice(e, s, actor, at, courses, agreements, market) {
  const here = placeOf(e, s, actor);
  if (here === null) return null;
  const pantry = () => pantryOf(e, s, actor, at);
  const cap = (resource, max) => unslowedPieces(e, s, actor, pieceMass(e, s, resource), max);
  for (const row of agreements) {
    const { resource, source, qty } = row.deliver;
    if (row.status !== 'open' || !source || source === here || row.issuer === actor ||
        !(pantry().short(row.reward.resource) || (isMedium(e, row.reward.resource) && !hasMedium(e, s, actor)))) continue;
    const minutes = possible(() => walkMinutes(e, s, actor, source));
    if (minutes === null || minutes * 2 >= row.duration || !affordsTrip(e, s, actor, courses, source) || cap(resource, qty) < qty) continue;
    return { op: 'obligation.accept', actor, id: row.id };
  }
  if (here !== market && here !== homePlaceOf(e, s, actor)) return null;
  for (const seen of sourcesRecalled(e, s, actor, at)) {
    const { product, place } = seen;
    if (BigInt(seen.qty) <= 0n || !believedDraws(e, s, actor, place, at).some((d) => d.product === product && !d.matter.needsContainer)) continue;
    const item = physicalItemOf(e, product);
    if (!item || !pantry().short(product)) continue;
    const daily = courses.reduce((n, c) => {
      const piece = pieceRelief(e, s, actor, item, c);
      return piece > 0n ? Math.max(n, Number((c.awake + piece - 1n) / piece)) : n;
    }, 0);
    const available = countNumber(minQty(BigInt(seen.qty), BigInt(Number.MAX_SAFE_INTEGER)));
    const self = cap(product, available);
    const reward = Math.min(daily, Math.floor(self / 2));
    if (reward < 1 || available <= self) continue;
    const day = minutesPerDay(e);
    return { op: 'obligation.post', actor, source: place, want: product, qty: reward * 2, reward, minutes: day, duration: day };
  }
  return null;
}

function promisedStep(e, s, actor, at, row, courses, events) {
  const { resource, source, qty } = row.deliver;
  const go = (place) => affordsTrip(e, s, actor, courses, place) ? [{ op: 'walk', actor, place }] : null;
  const held = accountsOf(e, s, actor).find((a) => a.resource === resource && isSpendable(e, a.purpose) && lotSpot(e, s, a.account) === null && a.balance >= BigInt(qty));
  if (held && (!source || row.remaining === 0)) {
    if (placeOf(e, s, actor) !== row.place) return go(row.place);
    return agree(e, s, { op: 'obligation.fulfill', actor, id: row.id, goods: held.account }, events) ? [] : null;
  }
  if (!source || row.remaining < 1) return null;
  if (!hereDrawn(e, s, actor).includes(source)) return go(source);
  const draw = believedDraws(e, s, actor, source, at).find((d) => d.product === resource);
  const plan = draw && gatherHere(e, s, actor, source, draw, row.remaining);
  return plan && at + plan.minutes < row.deadlineMinute
    ? [{ ...plan.effect, maxQty: String(row.remaining), obligation: row.id }] : null;
}
