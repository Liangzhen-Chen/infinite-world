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
//   到场即看见（落位通知），出门前再看一眼所在处（observer.mjs#observe）；睡下时把忘掉的清出存档（knowing.mjs#sweep）；从家里出门前与在家的家人碰面（economy/surplus.mjs#meetAtHome）。
// 买卖（economy/trade-mind.mjs）：拿主意时先应同地合条件的求购单；补不了的需要（手边、眼前、记得的地方都没有）先应同地合适的卖单，再对账自己的求购单。
// 应单做工（rules/act/work-mind.mjs）：本人一条需要都没感觉到时，接同地求购单做工交割；接了的单记在 minds.<本人>.job。
// 赶集（李白 12-03 裁定 Q3）：五日一集的集日白天可以直接去；非集日赶市只凭见闻：记得市集上有人求购、卖货（知情库 market 面，亲见或听说），或自己在那儿成交过；没见闻不空跑，饿了照旧原地挂单。
// 上市（economy/surplus.mjs）：见过有人要、没感觉到需要（或有补不了的需要而没钱）、又没工可做时，自家有超出边际的货就从住处拿起来挑到本聚落市集应单（或照亲历成交价挂卖单）；
//   到了市集没卖出去，按带去的每样货记下当时的余量（知情库 stall 面：资源 → 件数），本人或本人知道的家人记着某样不低于此刻余量的扑空，那一样就先不挑去（那人下一次睡下即忘）。补不了需要、手上有钱又无事可做的，走去市集挂求购单。
// 归户（李白 12-04）：回到自己住处，随身的吃用货（留下要挑去卖的富余）转给家户放在家里（bringHome），否则买来的盐只有买主自己够得着；
// 带着这样的货在外头又没别的事就回家（homeTrip）。家里没钱的人缺着、全户没有的，有钱的家里人算进自己要买的（withDependents）。
// 安顿（李白线 11）：在自己住处、定下的是去睡或没事可做时，把随身的容器连盛着的东西放下（unload）；出门要用时照打水、做工、赶集前那几步再拿起。
// 缺件与备货（李白 12-03 城乡回流①）：缺着器物（trade-mind.mjs#lacksOf）又没有感觉到的需要时，集日去市集挂求购单；有手艺的人集日去市集看看，
//   见到的求购记在知情库 orders 面，照它备货（work-mind.mjs），集日带去应单。吃喝睡永远排在前面。
// 只有开局安置的居民有自己拿主意的记录（minds.<本人>.since 起自己拿主意）；玩家的化身由玩家拿主意，没有这份记录，不按“是不是玩家”分支。代码不认任何动作、物品、地点、需要或材料代号。
import { canonical, kindOfEntity, readPath, writePath, deleteMatch } from '../../kernel/storage.mjs';
import { clockMinute, dueBy, firstDue } from '../../kernel/scheduler.mjs';
import { runTransaction, startActivity } from '../../kernel/transaction.mjs';
import { clone } from '../../kernel/bytes.mjs';
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { fixedDivide8, fixedMultiply8, fixedUnits8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { terminated } from '../body/action-capacity.mjs';
import { supplyOf } from '../body/edible.mjs';
import { accountInputs, accountsOf, isPiece, isSpendable, lotSpot, openAccount, parseAccount, physicalItemOf, post, takePairs, transfer, countNumber, minQty, readQty } from '../economy/ledger.mjs';
import { governorOf } from '../polity/govern.mjs';
import { placeChainOf, placeOf } from '../place/zone.mjs';
import { atHand, atOwnHome, withinReach } from '../place/reach.mjs';
import { ASPECT, VIA, learn, recall, recallAll, sweep, textsOf, witness } from '../social/knowing.mjs';
import { believedDraws, commonKnowledge, marketBelief, observe } from '../social/observer.mjs';
import { HOLDING_INPUTS } from '../social/holdings.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { hasCraft, jobStands, ordersSeen, pickDirection, pickingInPlace, supplyStep, workStep } from './work-mind.mjs';
import { drawHere, drawnAt, drawnRoom, sourceHere, vesselContents, vesselHolds, vesselOf } from '../place/resource-field.mjs';
import { minutesToReach, needCourses } from '../status/need.mjs';
import { ingestFor, ingestStockFor, mealAhead, pieceRelief } from '../status/ingest.mjs';
import { sleepMinutes } from '../status/sleep.mjs';
import { stomachEasesAt } from '../status/stomach.mjs';
import { perceivedAt8, stageMarks8 } from '../status/urge.mjs';
import { walkMinutes } from '../travel/walk.mjs';
import { unslowedPieces } from '../travel/trip.mjs';
import { openBook } from '../economy/offers.mjs';
import { putAway } from '../place/stow.mjs';
import { buyFromAsks, goodsSpare, hasMedium, isMedium, lacksOf, needsToBuy, reconcileAsks, reconcileBids, sellSurplus, stallsOf, tradedAt, withoutFree } from '../economy/trade-mind.mjs';
import { homeGoods, householdOf, householdView, marketDay, marketOf, meetAtHome, pantryOf, reportedCourses } from '../economy/surplus.mjs';

/** @typedef {import('../status/ingest.mjs').IngestEngine & import('../status/sleep.mjs').SleepEngine & import('../travel/walk.mjs').WalkEngine} MindEngine */
/** @typedef {import('../status/need.mjs').NeedCourse} Course */
/** 记得一处能补某条需要的东西。 @typedef {{item: string, won: number, lost: number, stuck?: number}} Memory */
/** 记得的地方：地点 → 需要 → Memory。 @typedef {Record<string, Record<string, Memory>>} Known */
/** 一件可做的事：原语、分钟、（做完后）能减多少严重度、成的可能（分子、分母）、去的地方（为它去的那条需要）。 @typedef {{effects: Array<Record<string, unknown>>, minutes: number, relief: bigint, odds: [number, number], goal: {place: string, need: string} | null}} Option */

/** 眼前就做得成。 @type {[number, number]} */
const SURE = [1, 1];
const REFUSALS = Object.freeze(['E-ACT-PRECONDITION', 'E-ACT-CAPACITY', 'E-ACT-WRITER-NOT-READY']);

/** 世界或身体不许可的（写者会拒的）即 null，别的错照抛。 @template T @param {() => T} f @returns {T | null} */
function possible(f) {
  try { return f(); } catch (e) {
    if (e instanceof KernelError && REFUSALS.includes(e.code)) return null;
    throw e;
  }
}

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

/** 一件取用产物能不能补这条需要。 @param {MindEngine} engine @param {object} state @param {string} id @param {string} product @param {string} need @returns {boolean} */
function supplies(engine, state, id, product, need) {
  const item = physicalItemOf(engine, product);
  if (item === null) return false;
  return supplyOf(engine, state, id, item, Number(dim(engine, state, kindOfEntity(engine, state, item), item, 'massKg').value)).has(need);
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
 * @param {MindEngine} engine @param {object} state @param {string} id @param {Known} known @param {ReadonlyArray<Course>} courses @param {Course} c @param {string[]} hand @param {readonly string[]} chain @param {number} weight @returns {Option[]}
 */
function stepsFor(engine, state, id, known, courses, c, hand, chain, weight, at) {
  /** @type {Option[]} */
  const direct = hand.flatMap((account) => {
    const plan = ingestFor(engine, state, id, account, c);
    return plan === null ? [] : [{ effects: [plan.effect], minutes: plan.minutes, relief: plan.relief, odds: SURE, goal: null }];
  });
  if (c.asleep < 0n) {
    const minutes = possible(() => sleepMinutes(engine, state, id, courses));
    if (minutes !== null) direct.push({ effects: [{ op: 'sleep', actor: id }], minutes, relief: c.s, odds: SURE, goal: null });
  }
  for (const place of chain) {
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
 * 买成了一单就从头再想（手边有了就吃上）：用循环而不是自己调自己。轮数上限由账簿推出：每一轮买成都使一张未结单成交离开账簿，本人这次拿主意期间不挂新单
 * （求购单、卖单在选定做什么之后才对账），所以买成的轮数不超过进来时账簿里的未结单数，加上最后做决定的一轮；超出即某处说成交了却没成交，报错不空转。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @returns {ReadonlyArray<Readonly<{verb: string, payload: object, targets: readonly string[]}>>}
 */
export function decide(engine, state, id, at) {
  /** @type {import('../economy/trade-mind.mjs').TradeEvent[]} 前几轮买成的事务发出的事件 */
  const bank = [];
  const offers = openBook(engine, state).length;
  for (let round = 0; round <= offers; round += 1) {
    const out = decideOnce(engine, state, id, at, bank);
    if (out !== null) return [...bank, ...out];
  }
  throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${id} kept buying past the ${offers} open offer(s) on the book`);
}

/**
 * decide 的一轮。同地卖单买成了一张即把这一轮的事件存进 bank 并返回 null（外层从头再来一轮）；否则返回这一轮的事件。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {import('../economy/trade-mind.mjs').TradeEvent[]} bank
 */
function decideOnce(engine, state, id, at, bank) {
  const { P } = engine;
  if (terminated(engine, state, id).ok || readPath(state, P.activities_due(id)) !== undefined) return [];
  const courses = needCourses(engine, state, id, at);
  /** @type {Known} */
  const stored = knownOf(engine, state, id, at);
  let known = stored;
  // 要改哪条记忆：头一次改才整份复制，没改过就还是存着的那份，也不重写。
  const revise = (/** @type {string} */ place, /** @type {string} */ need) => {
    if (known === stored) known = clone(stored);
    return known[place][need];
  };
  const goal = readPath(state, P.minds_goal(id));
  const pos = dim(engine, state, kindOfEntity(engine, state, id), id, 'pos').value;
  const chain = placeChainOf(engine, state, pos);
  // 同地有人求购、本人手边相对富余的货，先应单（economy/trade-mind.mjs；卖了之后手边的货现读）。买到货的人是当面拿到的，下一分钟就会再想（手上正忙的做完再想）。
  /** @type {import('../economy/trade-mind.mjs').TradeEvent[]} 买卖事务发出的事件 */
  const events = [];
  const seeing = bringHome(engine, state, id, at);
  sawAtHome(engine, state, seeing, placeOf(engine, state, id), at);
  heard(engine, state, seeing, at + 1);
  const market = marketOf(engine, state, id);
  const orders = market === null ? {} : noteOrders(engine, state, id, at, market, courses);
  const buyers = sellSurplus(engine, state, id, at, () => atHand(engine, state, id), courses, events);
  heard(engine, state, buyers, at + 1);
  if (buyers.length > 0) forget(engine, state, id, at);
  const hand = atHand(engine, state, id);
  // 接下的单：撤了、成交了（含上面刚应掉的）、过期了即忘掉；吃喝睡打断时留着。
  const accepted = readPath(state, P.minds_job(id));
  let job = typeof accepted === 'string' && jobStands(engine, state, id, accepted, at) ? accepted : null;
  const felt = courses.filter((c) => c.s > 0n && c.s >= (perceivedAt8(engine, state, id, c.row) ?? 0n));
  // 缓过来的需要：忘掉那次扑空，下次可以再去。
  for (const [place, needs] of Object.entries(stored)) for (const [need, seen] of Object.entries(needs)) {
    if (seen.stuck !== undefined && !felt.some((c) => c.row.id === need)) delete revise(place, need).stuck;
  }
  // 为某条需要来到某地：那里有能补它的东西算成（这会儿吃不吃得下另说），没有算扑空。走开了（没到）不算。先记下再排选项，免得刚扑空又去。
  const here = goal !== undefined && placeOf(engine, state, id) === goal.place;
  const sought = here ? felt.find((c) => c.row.id === goal.need) : undefined;
  if (sought !== undefined) {
    const seen = revise(goal.place, goal.need);
    if (!anyHere(engine, state, id, goal.need, hand, chain)) {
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
    const steps = stepsFor(engine, state, id, known, courses, c, hand, chain, weight, at);
    if (steps.length === 0 && !anyHere(engine, state, id, c.row.id, hand, chain) && !Object.entries(known).some(([p, needs]) => p !== atPlace && needs[c.row.id] !== undefined && worthTrying(needs[c.row.id], weight) && !believedHidden(engine, state, id, p, at))) unmet.push(c);
    return steps.map((o) => ({ need: c.row.id, o, left }));
  });
  // 缺着的器物只在市集上求购、应卖单。
  const lacks = lacksOf(engine, state, id);
  const lacksHere = market !== null && atPlace === market ? lacks : [];
  // 补不了的：同地有合适的卖单就买下，买到了从头再想（手边有了就吃上）。求购单在选定这一刻做什么之后再对账（见下）。
  // 自己补不了的，加上家里没钱的人缺着、全户又没有的（同户代买）。
  // 记得哪儿能白取的（如没枯的井里的水）不花钱买、不挂求购，自己的与替家人的同一处筛（trade-mind.mjs#withoutFree）。
  const toBuy = withoutFree(engine, state, id, at, withDependents(engine, state, id, at, courses, known, unmet), known);
  if (buyFromAsks(engine, state, id, at, toBuy, courses, known, events, lacksHere)) { bank.push(...events); return null; }
  ranked.sort((a, b) => better(a, b));
  // 缺钱：有补不了的需要而手上没有可出价的钱，这时也要拿余货换钱，不然永远感觉着、永远没钱（总纲 5.3 做工交换）。
  const broke = unmet.length > 0 && !hasMedium(engine, state, id);
  const mayEarn = felt.length === 0 || broke;
  /** 对账本人在这儿的买卖单（下一次拿主意时刻传进去，到期见 trade-mind.mjs#lapse）。 @param {number | null} expires */
  const trade = (expires) => {
    reconcileBids(engine, state, id, at, toBuy, courses, known, expires, events, lacksHere);
    reconcileAsks(engine, state, id, at, mayEarn ? market : null, courses, expires, events);
  };
  // 一条需要都没感觉到：接着做接下的单，或看同地有没有可接的。做不下去即忘掉那张单。
  const work = felt.length === 0 ? workStep(engine, state, id, job, courses, at) : null;
  if (felt.length === 0) job = work?.offer ?? null;
  if (work !== null) {
    const started = begin(engine, state, id, work.effects, at);
    if (started.ok) {
      remember(engine, state, id, stored, { known, goal: null, wake: null, job });
      trade(Number(readPath(state, P.activities_due(id)) ?? at));
      return [...events, ...started.events];
    }
    if (terminated(engine, state, id).ok) return [...events, ...started.events];
    job = null;
  }
  for (const { o } of ranked) {
    if (o.effects[0].op === 'sleep') unload(engine, state, id, job);
    const started = begin(engine, state, id, o.effects, at);
    if (!started.ok) {
      if (terminated(engine, state, id).ok) return [...events, ...started.events];
      continue;
    }
    // 睡下就翻篇：昨天扑空的地方、市集上没人买，醒来是新的一天，可以再去试（扑空与 stall 同口径，李白 12-05 裁定）。
    if (o.effects[0].op === 'sleep') {
      for (const [place, needs] of Object.entries(known)) for (const need of Object.keys(needs)) if (needs[need].stuck !== undefined) delete revise(place, need).stuck;
    }
    remember(engine, state, id, stored, { known, goal: o.goal, wake: null, job });
    if (o.effects[0].op === 'sleep') {
      forget(engine, state, id, at);
      write(engine, state, id, (tx) => sweep(engine, state, id, at, tx));
    }
    // 求购单只在本人还在这儿的时候作数：这件事做完（走路到了才换位置）会再想，续期或撤掉。
    trade(Number(readPath(state, P.activities_due(id)) ?? at));
    return [...events, ...started.events];
  }
  // 没别的可做：没感觉到需要的照记着的求购备货、挑余货上市、缺件赶集、有手艺的集日去看看；缺钱买不了所需的挑余粮上市；有补不了的需要、手上有钱的走去市集。
  const sell = () => sellTrip(engine, state, id, at, market, orders, courses, known, chain);
  const errand = (felt.length === 0
    ? supplyStep(engine, state, id, orders) ?? sell() ?? buyTrip(engine, state, id, at, market, toBuy, courses, lacks, known, chain) ?? craftVisit(engine, state, id, at, market, courses, known, chain)
    : broke ? sell() : buyTrip(engine, state, id, at, market, toBuy, courses, [], known, chain))
    ?? homeTrip(engine, state, id, at, courses);
  if (errand !== null) {
    const started = begin(engine, state, id, errand, at);
    if (started.ok) {
      remember(engine, state, id, stored, { known, goal: null, wake: null, job });
      trade(Number(readPath(state, P.activities_due(id)) ?? at));
      return [...events, ...started.events];
    }
    if (terminated(engine, state, id).ok) return [...events, ...started.events];
  }
  // 没事可做而人在家：先把锅罐放下，放完再想（背着它们挑不动的货这时才挑得动）。
  const put = unload(engine, state, id, job);
  if (put > 0) {
    const { minutes } = Object(ruleValue(engine.docData, 'social', 'stow'));
    const started = startActivity(engine, state, { actor: id, effects: [{ op: 'time', minutes: Number(minutes) * put }] }, id);
    if (started.ok) {
      remember(engine, state, id, stored, { known, goal: null, wake: null, job });
      trade(Number(readPath(state, P.activities_due(id)) ?? at));
      return [...events, ...started.events];
    }
    if (terminated(engine, state, id).ok) return [...events, ...started.events];
  }
  // 眼前有、只是这会儿吃不下：等到身体收得了一件，或胃里腾出地方再想。
  const waits = felt.flatMap((c) => usableAt(engine, state, id, at, c, [
    ...suppliesHere(engine, state, id, c.row.id, hand, chain),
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
  const carried = accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose) && !isPiece(engine, a.account) && lotSpot(engine, state, a.account) === null
    && !isMedium(engine, a.resource) && physicalItemOf(engine, a.resource) !== null && !takePairs(engine).some((t) => t.product === a.resource));
  if (carried.length === 0) return [];
  const pantry = pantryOf(engine, state, id, at);
  const courses = needCourses(engine, state, id, at);
  /** @type {Map<string, bigint>} 每种货还要留在身上几件 */
  const keep = new Map();
  return carried.filter((a) => courses.some((c) => pieceRelief(engine, state, id, String(physicalItemOf(engine, a.resource)), c) > 0n)).flatMap((a) => {
    const left = keep.get(a.resource) ?? pantry.spare(a.resource);
    const held = minQty(a.balance, left);
    keep.set(a.resource, left - held);
    return a.balance > held ? [{ account: a.account, resource: a.resource, purpose: a.purpose, qty: a.balance - held }] : [];
  });
}

/**
 * 到了自己住处，该归户的货经账本转给家户、放在脚下，家里人都用得上。返回此刻在家、因此知道有东西了的家里人。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @returns {string[]}
 */
function bringHome(engine, state, id, at) {
  if (!atOwnHome(engine, state, id)) return [];
  const goods = forHome(engine, state, id, at);
  if (goods.length === 0) return [];
  const { house, members } = householdOf(engine, state, id);
  const here = placeOf(engine, state, id);
  const { reason } = Object(ruleValue(engine.docData, 'social', 'stow'));
  const spot = Object(dim(engine, state, kindOfEntity(engine, state, id), id, 'pos').value);
  const r = runTransaction(engine, state, (tx) => {
    for (const a of goods) {
      const to = openAccount(engine, state, String(house), { kind: a.resource }, a.purpose, tx);
      transfer(engine, state, { from: a.account, to, resource: a.resource, qty: a.qty, reason }, tx);
      post(engine, state, { legs: [{ account: to, delta: -a.qty }, { account: to, delta: a.qty, lot: { splitFrom: parseAccount(engine, to).key, spot } }], reason, refs: { holder: String(house) } }, tx);
    }
  });
  if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${id} cannot bring goods home: ${String(r.code)}`);
  return members.filter((m) => m !== id && placeOf(engine, state, m) === here);
}

/** 家里人当面看见有东西拿回来了：忘掉各自对这一处的扑空（李白 12-05 裁定；只限在场的人，不隔空清）。 @param {MindEngine} engine @param {object} state @param {readonly string[]} ids @param {string | null} here @param {number} at */
function sawAtHome(engine, state, ids, here, at) {
  if (here === null) return;
  const stale = ids.flatMap((m) => {
    const f = recall(engine, state, m, here, ASPECT.tries, at);
    if (f === null || !Object.values(Object(f.v)).some((seen) => Object(seen).stuck !== undefined)) return [];
    const v = clone(f.v);
    for (const seen of Object.values(Object(v))) delete Object(seen).stuck;
    return [{ m, fact: { ...f, v } }];
  });
  if (stale.length === 0) return;
  const r = runTransaction(engine, state, (tx) => { for (const { m, fact } of stale) learn(engine, state, m, here, ASPECT.tries, fact, tx); });
  if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `memories of ${stale.map((x) => x.m).join()} cannot be written: ${String(r.code)}`);
}

/** 在本人的事务里写知情库；写者拒绝即报错（知情写入不会被世界拒绝，拒即数据坏）。 @param {MindEngine} engine @param {object} state @param {string} id @param {(tx: unknown) => unknown} f */
function write(engine, state, id, f) {
  const r = runTransaction(engine, state, f);
  if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `knowing of ${id} cannot be written: ${String(r.code)}`);
}

/** 开始一件事；是出门（含走路），走之前再看一眼所在处（observer.mjs#observe），人此刻在自己住处的再与在家的家人碰面（离家前说一声、看一眼家里，economy/surplus.mjs#meetAtHome）。 @param {MindEngine} engine @param {object} state @param {string} id @param {ReadonlyArray<Record<string, unknown>>} effects @param {number} at */
function begin(engine, state, id, effects, at) {
  if (effects.some((e) => e.op === 'walk')) {
    write(engine, state, id, (tx) => {
      observe(engine, state, id, at, false, tx);
      if (atOwnHome(engine, state, id)) meetAtHome(engine, state, id, at, true, tx);
    });
  }
  return startActivity(engine, state, { actor: id, effects: [...effects] }, id);
}

/**
 * 本人记得的各地点能补哪些需要：群体先验里本聚落取用点取得出的东西能补的需要（都还没试过，tapsKnown），叠上知情库各地点的 tries 面（亲历的成败，还记得的）。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @returns {Known}
 */
function knownOf(engine, state, id, at) {
  /** @type {Known} */
  const known = { ...tapsKnown(engine, state, id), ...homeKnown(engine, state, id, at) };
  for (const { subject, fact } of recallAll(engine, state, id, ASPECT.tries, at)) known[subject] = { ...known[subject], ...memoriesOf(fact.v) };
  return known;
}

/**
 * 自己住处放着的东西能补哪些需要（都还没试过）：本人随身与名下的（自知），加上本人知道的家里放着的（economy/surplus.mjs#homeGoods：在家现看，否则离家前看见的）。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @returns {Known}
 */
function homeKnown(engine, state, id, at) {
  // 精确依赖：本人的账户与实体（在不在家）、持有边、本人知情库（记得的家里），家户的账户（在家时现看）。
  return stateMemo(state, engine, [HOME_MEMO, id, at], (also) => {
    const house = householdOf(engine, state, id).house;
    if (house !== null) for (const path of accountInputs(house)) also(path);
    return Object.freeze(buildHomeKnown(engine, state, id, at));
  }, [...HOLDING_INPUTS, ...accountInputs(id), ['created', id], ['knowing', id]]);
}
const HOME_MEMO = 'rules/act/mind.mjs#homeKnown';

/** homeKnown 的取值（不缓存）。 @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @returns {Known} */
function buildHomeKnown(engine, state, id, at) {
  const home = homePlaceOf(engine, state, id);
  if (home === null) return {};
  const resources = [...new Set([...accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose)).map((a) => a.resource), ...Object.keys(homeGoods(engine, state, id, at) ?? {})])].sort();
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
 * @param {MindEngine} engine @param {object} state @param {string} id @returns {Known}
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
const TAPS_MEMO = 'rules/act/mind.mjs#tapsKnown';

/**
 * 在自己住处安顿下来：随身的容器（认物品的容器组件类，锅、罐、袋一视同仁）连里面盛的放在脚下，有家户的交给家户，家里人都用得上。
 * 穿戴着的、装着逐件物的放不了（stow 同一判）；记着有人求购、留着卖或接了单要交的散货器具不放。返回放下了几批。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {string | null} job @returns {number}
 */
function unload(engine, state, id, job) {
  if (!atOwnHome(engine, state, id)) return 0;
  const owner = householdOf(engine, state, id).house ?? id;
  const keep = new Set([...forSale(engine, state, id), ...openBook(engine, state).filter((o) => o.id === job).map((o) => o.want.resource)]);
  const vessels = accountsOf(engine, state, id).filter((a) => a.balance > 0n && isSpendable(engine, a.purpose) && lotSpot(engine, state, a.account) === null
    && vesselOf(engine, state, a.account) !== null && (isPiece(engine, a.account) || !keep.has(a.resource)));
  if (vessels.length === 0) return 0;
  let put = 0;
  const r = runTransaction(engine, state, (tx) => {
    for (const a of vessels) {
      const write = possible(() => putAway(engine, state, { actor: id, account: a.account, qty: a.balance, owner: String(owner) }));
      if (write === null) continue;
      write(tx);
      put += 1;
    }
  });
  if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${id} cannot put things away at home: ${String(r.code)}`);
  return put;
}

/** 常住处（homePlace 缺省即 null：无家可归者不当作出错）。 @param {MindEngine} engine @param {object} state @param {string} id @returns {string | null} */
function homePlaceOf(engine, state, id) {
  const v = dimOrNull(engine, state, kindOfEntity(engine, state, id), id, 'homePlace')?.value;
  return v === undefined || v === null ? null : String(v);
}

/** 身上带着该归户的货而人在外头、别的事都没有了：回家（买完东西的自然收尾）。走不起或走不到即 null。 @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses @returns {Array<Record<string, unknown>> | null} */
function homeTrip(engine, state, id, at, courses) {
  if (atOwnHome(engine, state, id) || forHome(engine, state, id, at).length === 0) return null;
  // 没有常住处（homePlace 缺省）的人没处可回，不当作出错。
  const home = homePlaceOf(engine, state, id);
  if (home === null) return null;
  return affordsTrip(engine, state, id, courses, home) ? [{ op: 'walk', actor: id, place: home }] : null;
}

/**
 * 同户代买（李白 12-04）：手上没有可出价的钱的家里人，感觉到了某条需要而全户没有能补它的货，由有钱的家里人算进自己要买的里。
 * 缺口按“他要几件”折成本人这条需要的严重度（身体大小不同，一件顶的分量不同），同一条需要几个人的加起来、连本人自己补不了的那份。
 * 要什么货取本人记得的、能补这条需要的东西（与求购单同一处记忆）。返回并好的补不了清单。只读。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {ReadonlyArray<Course>} courses @param {Known} known @param {ReadonlyArray<Course>} own @returns {Course[]}
 */
function withDependents(engine, state, id, at, courses, known, own) {
  if (!hasMedium(engine, state, id)) return [...own];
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

/** 有手艺的人集日没事做：走去市集看看有没有人要。 @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {string | null} market @param {ReadonlyArray<Course>} courses @param {Known} known @param {readonly string[]} chain @returns {Array<Record<string, unknown>> | null} */
function craftVisit(engine, state, id, at, market, courses, known, chain) {
  if (market === null || !marketDay(engine, at).open || placeOf(engine, state, id) === market || !hasCraft(engine, state, id)) return null;
  return setOut(engine, state, id, known, courses, chain, market);
}

/** 扑空记录（知情库 stall 面）清掉。 @param {MindEngine} engine @param {object} state @param {string} id @param {number} at */
function forget(engine, state, id, at) {
  const had = recallAll(engine, state, id, ASPECT.stall, at);
  if (had.length === 0) return;
  write(engine, state, id, (tx) => { for (const { subject } of had) learn(engine, state, id, subject, ASPECT.stall, null, tx); });
}

/**
 * 挑余粮上市的下一步（见文件头）：随身已经带着超出自家边际的货就走去市集；还放在眼前的住处就先拿起来。到了市集没卖掉的记下余量。没有可做的为 null。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {string | null} market @param {Readonly<Record<string, string>>} orders @param {ReadonlyArray<Course>} courses @param {Known} known @param {readonly string[]} chain @returns {Array<Record<string, unknown>> | null}
 */
function sellTrip(engine, state, id, at, market, orders, courses, known, chain) {
  if (market === null || (!marketDay(engine, at).open && !heardOf(engine, state, id, market, at).demand && !tradedAt(engine, state, id, market))) return null;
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
  const brought = open.filter((g) => hand.some((a) => a.holder === id && a.spot === null && a.balance > 0n && a.resource === g.resource));
  const carried = brought.length > 0;
  const there = placeOf(engine, state, id) === market;
  if (there && carried) {
    // 只记实际带到市集上的那几样；没带去的不算扑空。
    const next = { ...Object(recall(engine, state, id, market, ASPECT.stall, at)?.v), ...Object.fromEntries(brought.map((g) => [g.resource, String(g.spare)])) };
    write(engine, state, id, (tx) => witness(engine, state, id, market, ASPECT.stall, next, at, VIA.did, false, tx));
    return null;
  }
  if (!there && !affordsTrip(engine, state, id, courses, market)) return null;
  if (carried) return fillFirst(engine, state, id, known, courses, chain, market) ?? [{ op: 'walk', actor: id, place: market }];
  const home = homePlaceOf(engine, state, id);
  // 余粮放在住处、人在外头：先回去取（没有常住处的人没处可取，跳过）。
  if (home !== null && placeOf(engine, state, id) !== home) return possible(() => walkMinutes(engine, state, id, home)) === null ? null : [{ op: 'walk', actor: id, place: home }];
  for (const g of open) {
    const lying = hand.filter((a) => a.resource === g.resource && a.spot !== null);
    const reached = lying.length === 0 ? new Map() : pickingInPlace(engine, state, id);
    const stored = lying.map((a) => ({ account: a.account, rem: a.balance - (reached.get(a.account) ?? 0n) })).find((a) => a.rem > 0n);
    if (stored === undefined) continue;
    const { minutes } = Object(ruleValue(engine.docData, 'social', 'stow'));
    const item = String(physicalItemOf(engine, g.resource));
    const massKg = Number(dim(engine, state, kindOfEntity(engine, state, item), item, 'massKg').value);
    const qty = unslowedPieces(engine, state, id, massKg, countNumber(minQty(g.spare, stored.rem)));
    if (qty < 1) continue;
    return [{ op: 'stow', actor: id, account: stored.account, qty, direction: pickDirection(engine) }, { op: 'time', minutes: Number(minutes) }];
  }
  return null;
}

/**
 * 这一趟去 place 再回来走不走得起：走得到，且按醒着的速度走完往返，任何会致死的需要都到不了它登记的最重一档（身体已经快撑不住的人不出远门）。
 * @param {MindEngine} engine @param {object} state @param {string} id @param {ReadonlyArray<Course>} courses @param {string} place @param {ReadonlySet<string>} [saving] 这一趟去解决的需要，不核 @returns {boolean}
 */
function affordsTrip(engine, state, id, courses, place, saving) {
  const minutes = possible(() => walkMinutes(engine, state, id, place));
  if (minutes === null) return false;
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
 * @param {MindEngine} engine @param {object} state @param {string} id @param {Known} known @param {ReadonlyArray<Course>} courses @param {readonly string[]} chain @param {string} market
 * @returns {Array<Record<string, unknown>> | null}
 */
function fillFirst(engine, state, id, known, courses, chain, market) {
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
    const points = [...new Set([...chain, ...Object.keys(known).filter((p) => known[p][c.row.id] !== undefined).sort()])]
      .flatMap((place) => believedDraws(engine, state, id, place, clockOf(engine, state)).filter((d) => supplies(engine, state, id, d.product, c.row.id)).map((d) => ({ place, d })));
    if (points.length === 0) continue;
    for (const { place, d } of points.filter((p) => chain.includes(p.place))) {
      const fill = drawHere(engine, state, id, place, d, forSale(engine, state, id));
      if (fill !== null) return [fill.effect];
    }
    // 不绕远打水（李白 12-04 裁定 2）：别处的取用点须比目的地近，或与此刻所在地同属一个聚落。
    const here = placeOf(engine, state, id);
    const org = here === null ? undefined : governorOf(engine, state, here)?.org;
    const away = points.filter((p) => !chain.includes(p.place) && ((possible(() => walkMinutes(engine, state, id, p.place)) ?? Infinity) < trip || (org !== undefined && governorOf(engine, state, p.place)?.org === org)));
    const to = away.find((p) => drawnRoom(engine, state, id, p.d, forSale(engine, state, id)) > 0 && possible(() => walkMinutes(engine, state, id, p.place)) !== null);
    if (to !== undefined) return [{ op: 'walk', actor: id, place: to.place }];
    const hand = atHand(engine, state, id).map((account) => ({ account, spot: lotSpot(engine, state, account), vessel: vesselOf(engine, state, account) }));
    if (hand.some((a) => a.vessel !== null && a.spot === null)) continue;
    const lying = hand.filter((a) => a.spot !== null && a.vessel !== null);
    const reached = lying.length === 0 ? new Map() : pickingInPlace(engine, state, id);
    const spare = lying.find((a) => leftOf(engine, state, a.account, reached) > 0n && [...points.filter((p) => chain.includes(p.place)), ...away].some((p) => vesselHolds(engine, state, Object(a.vessel), p.d) > 0));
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

/** 出门去市集的这一步：身体撑不住往返即不去（saving 里的需要正是这一趟要去解决的，不拦）；该先装水的先装水。 @param {MindEngine} engine @param {object} state @param {string} id @param {Known} known @param {ReadonlyArray<Course>} courses @param {readonly string[]} chain @param {string} market @param {ReadonlySet<string>} [saving] @returns {Array<Record<string, unknown>> | null} */
function setOut(engine, state, id, known, courses, chain, market, saving) {
  return affordsTrip(engine, state, id, courses, market, saving) ? fillFirst(engine, state, id, known, courses, chain, market) ?? [{ op: 'walk', actor: id, place: market }] : null;
}

/** 有补不了的需要、手上有可出价的钱、不在市集上：走去市集（集日直接去，平日要在那儿见过卖货或成交过）。 @param {MindEngine} engine @param {object} state @param {string} id @param {number} at @param {string | null} market @param {ReadonlyArray<Course>} unmet @param {ReadonlyArray<Course>} courses @param {ReadonlyArray<unknown>} lacks 缺着的器物（只等集日去） @param {Known} known @param {readonly string[]} chain @returns {Array<Record<string, unknown>> | null} */
function buyTrip(engine, state, id, at, market, unmet, courses, lacks, known, chain) {
  if (market === null || (unmet.length === 0 && lacks.length === 0) || placeOf(engine, state, id) === market || !hasMedium(engine, state, id)) return null;
  if (!marketDay(engine, at).open && (unmet.length === 0 || (!heardOf(engine, state, id, market, at).supply && !tradedAt(engine, state, id, market)))) return null;
  // 这趟确实去买的需要（含它们的溢出下级，如饿到动用储备）不拦，否则快饿死的人反而不去买粮；不去买的（如缺水）照拦。
  const saving = new Set();
  for (const c of needsToBuy(engine, state, id, unmet, courses, known)) for (let x = c; x !== undefined; x = below(courses, x)) saving.add(x.row.id);
  return setOut(engine, state, id, known, courses, chain, market, saving);
}

/** 眼前（随身、自己住处、所在取用点）能补这条需要的物品。 @param {MindEngine} engine @param {object} state @param {string} id @param {string} need @param {string[]} hand @param {readonly string[]} chain @returns {string[]} */
function suppliesHere(engine, state, id, need, hand, chain) {
  const held = hand.map((account) => parseAccount(engine, account).resource);
  const drawn = chain.flatMap((place) => drawnAt(engine, state, place).filter((d) => (possible(() => sourceHere(engine, state, id, place, d.stock))?.available ?? 0) > 0).map((d) => d.product));
  return [...new Set([...held, ...drawn])].filter((resource) => supplies(engine, state, id, resource, need)).map((resource) => String(physicalItemOf(engine, resource)));
}

/** 眼前有没有能补这条需要的东西（吃不吃得下另说）。 @param {MindEngine} engine @param {object} state @param {string} id @param {string} need @param {string[]} hand @param {readonly string[]} chain @returns {boolean} */
const anyHere = (engine, state, id, need, hand, chain) => suppliesHere(engine, state, id, need, hand, chain).length > 0;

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
 * 这些人此刻知道了一件和自己有关的事（如当面拿到了买的货）：有这份记录、手上没事、决策时刻在 at 之后的，把决策时刻提前到 at。
 * @param {MindEngine} engine @param {object} state @param {readonly string[]} ids @param {number} at
 */
function heard(engine, state, ids, at) {
  const { P } = engine;
  const up = [...new Set(ids)].filter((x) => readPath(state, P.minds_since(x)) !== undefined && readPath(state, P.activities_due(x)) === undefined && !(Number(readPath(state, P.minds_wake(x)) ?? Infinity) <= at));
  if (up.length === 0) return;
  const r = runTransaction(engine, state, (tx) => {
    for (const x of up) if (!terminated(engine, state, x).ok) writePath(state, P.minds_wake(x), at, tx);
  });
  if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `wakes cannot be moved up: ${String(r.code)}`);
}

/** 写本人的记录：只写变了的项，空的项删去；都没变就不开事务。base 是这一回拿主意开头读出的记忆（knownOf），记忆的改动按它比。 @param {MindEngine} engine @param {object} state @param {string} id @param {Known} base @param {{known: Known, goal: Option['goal'], wake: number | null, job: string | null}} m */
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
 * @param {MindEngine} engine @param {object} state @param {string} id @param {{goal: Option['goal'], wake: number | null, job: string | null}} m
 * @returns {Array<{path: import('../../kernel/types.d.ts').StatePath<string>, value: unknown}>}
 */
function changesOf(engine, state, id, { goal, wake, job }) {
  const { P } = engine;
  return [{ path: P.minds_goal(id), value: goal }, { path: P.minds_wake(id), value: wake }, { path: P.minds_job(id), value: job }].filter(({ path, value }) => {
    const had = readPath(state, path);
    if (value === null || had === undefined) return had !== undefined || value !== null;
    return had !== value && canonical(had) !== canonical(value);
  });
}

/** @param {MindEngine} engine @param {object} state @param {string} id @param {{goal: Option['goal'], wake: number | null, job: string | null}} m @param {unknown} tx */
function writeMind(engine, state, id, m, tx) {
  for (const { path, value } of changesOf(engine, state, id, m)) {
    if (value === null) deleteMatch(engine, state, path.pattern, path.segs, tx);
    else writePath(state, path, value, tx);
  }
}

/** 记得的地方里和这一回开头读出的（含群体先验，knownOf）不一样的几处（v 为 null 即那一处整面忘掉）。 @param {Known} known @param {Known} stored @returns {Array<{place: string, v: Record<string, Memory> | null}>} */
function triesChanges(known, stored) {
  return [...new Set([...Object.keys(stored), ...Object.keys(known)])].sort().flatMap((place) => {
    const v = known[place] ?? null;
    return canonical(v) === canonical(stored[place] ?? null) ? [] : [{ place, v }];
  });
}

/** 知情库里记着的 tries 面还原成需要 → 成败（逐项转型，不强转）。 @param {unknown} v @returns {Record<string, Memory>} */
const memoriesOf = (v) => Object.fromEntries(Object.entries(Object(v)).map(([need, raw]) => {
  const m = Object(raw);
  return [need, { item: String(m.item), won: Number(m.won), lost: Number(m.lost), ...(m.stuck === undefined ? {} : { stuck: Number(m.stuck) }) }];
}));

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

/** 最近一次决策时刻；没有为 null。 @param {MindEngine} engine @param {object} state @returns {number | null} */
export function nextDecisionAt(engine, state) {
  return firstDue(engine, state, engine.P.minds_wake);
}

/**
 * 此刻该拿主意的人：到了决策时刻的，和活动刚结束、有这份记录的。正忙着的不打断（那件事做完会再想），它的时刻已过，去掉。
 * @param {MindEngine} engine @param {object} state @param {number} at @param {ReadonlyArray<string>} ended @returns {string[]}
 */
export function decidersAt(engine, state, at, ended) {
  const { P } = engine;
  const up = dueBy(engine, state, engine.P.minds_wake, at);
  const busy = up.filter((id) => readPath(state, P.activities_due(id)) !== undefined);
  if (busy.length > 0) {
    const r = runTransaction(engine, state, (tx) => {
      for (const id of busy) deleteMatch(engine, state, P.minds_wake(id).pattern, P.minds_wake(id).segs, tx);
    });
    if (!r.ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `busy wakes cannot be cleared: ${String(r.code)}`);
  }
  const done = ended.filter((id) => readPath(state, P.minds_since(id)) !== undefined);
  return [...new Set([...up.filter((id) => !busy.includes(id)), ...done])].sort();
}
