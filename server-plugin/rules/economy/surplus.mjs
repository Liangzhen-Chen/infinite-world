// 家户余粮与本聚落市集（经济真实运转修复；李白 12-02 裁定 Q3、Q4）。应单（trade-mind.mjs）、做工（act/work-mind.mjs）、挑余粮上市（act/mind.mjs）同一处判。
// 只读本人与自家的东西，不读交易对手：卖不卖由卖方自家够不够吃决定。
// 安全边际 = 本人要给自家留几天的量：本人一项先天属性按 rules 表声明的区间线性映射（总纲:336 随个体谨慎程度连续浮动）。
// 家户存量 = 家户名下放在家里的、加上在世成员各自名下可支配的实物（谁拿在手上都还是这一户的，同户两人不会把同一份算两遍）；
// 家户要留的量 = 在世成员各自醒着每天涨的严重度之和 × 边际天数。不认任何资源、物品或需要代号。
// 家里的事只凭本人知道的（G-08，李白 12-07 线 6 裁定 4 拆同户“心灵感应”）：本人自知照现读；家里放着的东西、家人的近况（随身货、饥渴、钱、挂着的单、扑空、缺件），
//   眼前的照现读（social/observer.mjs#perceive 此处投影：同处的家人、地上放着的自家的货），否则只凭本人知情库里记着的（上次在家碰面时家人当面说的、到场或离开时看见的；见 householdView、meetAtHome）。不知道的不算。
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { KernelError } from '../../kernel/errors.mjs';
import { fixedDivide8, fixedMultiply8, fixedUnits8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { needCourses } from '../status/need.mjs';
import { pieceRelief } from '../status/ingest.mjs';
import { holdersOf } from '../social/holdings.mjs';
import { governorOf, placesOf, ORG_KIND } from '../polity/govern.mjs';
import { minutesPerDay, systemTimeView } from '../time_env/calendar.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { minuteMemo } from '../time_env/calendar.mjs';
import { HOLDING_INPUTS } from '../social/holdings.mjs';
import { placeOf } from '../place/zone.mjs';
import { LEDGER, inHand, isMedium, isSpendable, physicalItemOf, minQty, readQty } from './ledger.mjs';
import { canonical, kindOfEntity, matchPaths } from '../../kernel/storage.mjs';
import { ownOffers } from './offers.mjs';
import { atOwnHome } from '../place/reach.mjs';
import { ASPECT, TALK, VIA, learn, mayKnow, recall, recallAll, tell, textsOf } from '../social/knowing.mjs';
import { goodsInputs, goodsKnown, holdingsKnown, perceive, seeGoods } from '../social/observer.mjs';

/** @typedef {import('./trade-mind.mjs').TradeMindEngine} SurplusEngine */
/** @typedef {import('../status/need.mjs').NeedCourse} Course */

const PERSON = 'person';
const HOUSEHOLD = 'household';

/** 本人的安全边际天数（10⁸ 定点）。 @param {SurplusEngine} engine @param {object} state @param {string} id @returns {bigint} */
export function bufferDays8(engine, state, id) {
  const rule = Object(ruleValue(engine.docData, LEDGER, 'sellBuffer'));
  const value = Number(Object(dim(engine, state, PERSON, id, 'attributes').value)[rule.attr]);
  const [lo, hi, least, most] = [...rule.attrRange, ...rule.days].map((/** @type {number} */ x) => BigInt(fixedUnits8(x)));
  const raw = fixedUnits8(value);
  const at = raw < lo ? lo : raw > hi ? hi : raw;
  return least + fixedMultiply8(most - least, fixedDivide8(at - lo, hi - lo));
}

/** 本人的家户与在世成员（人一终止，户主与成员边就由终止清理收走，持有边上的即在世的）；没有家户即只有本人。 @param {SurplusEngine} engine @param {object} state @param {string} id @returns {{house: string | null, members: string[]}} */
export function householdOf(engine, state, id) {
  const house = dimOrNull(engine, state, PERSON, id, HOUSEHOLD)?.value;
  if (typeof house !== 'string') return { house: null, members: [id] };
  const kinds = ['householdHeadKind', 'householdMemberKind'].map((k) => String(ruleValue(engine.docData, 'gen', k)));
  const members = kinds.flatMap((kind) => holdersOf(engine, state, house, kind).map((e) => e.holder));
  return { house, members: [...new Set([id, ...members])].sort() };
}

/**
 * 一个人自己知道的名下可支配、有余额的各资源件数（资源 → 件数串，按资源排；李白 12-13 裁定：不读别处的真值）：随身的自知现读，放在脚下的现看，
 * 放在别处的只凭上次亲见还记得的（social/observer.mjs#holdingsKnown，与玩家界面「身上」同一份读法）——人走后那里被家里人吃了、用了，没看见就不知道。
 * @param {SurplusEngine} engine @param {object} state @param {string} holder @param {number} at @returns {Record<string, string>}
 */
function holdingsText(engine, state, holder, at) {
  /** @type {Map<string, bigint>} */
  const m = new Map();
  for (const a of holdingsKnown(engine, state, holder, at)) if (a.balance > 0n && isSpendable(engine, a.purpose)) m.set(a.resource, (m.get(a.resource) ?? 0n) + a.balance);
  return Object.fromEntries([...m].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, String(v)]));
}

/** 一个人自己挂着的这几样买卖单（交出 give / 要 want）合计：资源 → 件数串。读的是本人的自知（offers.mjs#ownOffers：自己挂的单自己知道），家里人当面说给彼此听的就是它。 @param {SurplusEngine} engine @param {object} state @param {string} m @param {number} at @param {'give' | 'want'} side */
function offersText(engine, state, m, at, side) {
  /** @type {Map<string, bigint>} */
  const sum = new Map();
  for (const o of ownOffers(engine, state, m, at)) sum.set(o[side].resource, (sum.get(o[side].resource) ?? 0n) + o[side].qty);
  return Object.fromEntries([...sum].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, String(v)]));
}

/** 一个人此刻有多少可出价的钱（随身、可支配、有余额的交换媒介）。 @param {SurplusEngine} engine @param {object} state @param {string} m */
const hasMoney = (engine, state, m) => inHand(engine, state, m, (a) => isMedium(engine, a.resource)).length > 0;

/** 一个人记得的扑空（各市集合起来，资源 → 余量串，几处取最大）。 @param {SurplusEngine} engine @param {object} state @param {string} m @param {number} at @returns {Record<string, string>} */
function stallText(engine, state, m, at) {
  /** @type {Map<string, bigint>} */
  const most = new Map();
  for (const { fact } of recallAll(engine, state, m, ASPECT.stall, at)) {
    for (const [r, q] of Object.entries(textsOf(fact.v))) {
      const n = readQty(q, `knowing.${m}.stall.${r}`);
      if (n > (most.get(r) ?? -1n)) most.set(r, n);
    }
  }
  return Object.fromEntries([...most].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, String(v)]));
}

/** 一个人各条需要此刻多重、每件折算、醒着日涨（没有感觉也不涨的不说）。 @param {SurplusEngine} engine @param {object} state @param {string} m @param {number} at @returns {Record<string, number[]>} */
const needsText = (engine, state, m, at) => Object.fromEntries(needCourses(engine, state, m, at).filter((c) => c.s > 0n || c.awake > 0n).map((c) => [c.row.id, [c.s, c.r, c.awake].map(exact)]));

/** 一个人亲历用坏的器物原有几件（wants.<本人>）。 @param {SurplusEngine} engine @param {object} state @param {string} m @returns {Record<string, number>} */
const wantsText = (engine, state, m) => Object.fromEntries(matchPaths(engine, state, engine.P.wants(m, m).pattern, { 0: m }).map(({ keys, value }) => [String(keys[1]), Number(value)]));

/** 10⁸ 定点数按 JSON 整数记（安全整数以内无损；超出即数据坏，报错不截断）。 @param {bigint} x @returns {number} */
function exact(x) {
  const n = Number(x);
  if (!Number.isSafeInteger(n)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `selfReport: ${String(x)} is not a safe integer`);
  return n;
}

/** @typedef {{carried: Record<string, string>, needs: Record<string, number[]>, medium: boolean, give: Record<string, string>, want: Record<string, string>, stall: Record<string, string>, wants: Record<string, number>}} Report */

/**
 * 一个人对家里人说的自己的近况（自知；在家碰面时当面说，meetAtHome），各项：随身与名下的货（carried）、各条需要（needs：需要 → [严重度, 每件折算, 醒着日涨]）、
 * 手上有没有可出价的钱（medium）、挂着的单（give 交出、want 要：资源 → 件数）、挑去没卖掉的货（stall）、亲历用坏的器物原有几件（wants）。
 * 写进家人知情库时没什么可说的项（空的单子、扑空、缺件）不说，读的一方按空兜底（reportOf）。
 * @param {SurplusEngine} engine @param {object} state @param {string} m @param {number} at @returns {Record<string, unknown>}
 */
export function selfReport(engine, state, m, at) {
  /** @type {Record<string, unknown>} */
  const out = { carried: holdingsText(engine, state, m, at), needs: needsText(engine, state, m, at), medium: hasMoney(engine, state, m) };
  const optional = { give: offersText(engine, state, m, at, 'give'), want: offersText(engine, state, m, at, 'want'), stall: stallText(engine, state, m, at), wants: wantsText(engine, state, m) };
  for (const [k, v] of Object.entries(optional)) if (Object.keys(v).length > 0) out[k] = v;
  return out;
}

/** 资源 → 件数串的一张表（知情内容逐项转成串）。 @param {unknown} v @returns {Record<string, string>} */
const texts = (v) => textsOf(v);

/** 记着的家人近况还原（没说的空项按空兜底，与 selfReport 省略的同一组）。 @param {unknown} raw @returns {Report} */
function reportOf(raw) {
  const v = Object(raw);
  return {
    carried: texts(v.carried),
    needs: Object.fromEntries(Object.entries(Object(v.needs)).map(([k, x]) => [k, Array.from(Object(x), Number)])),
    medium: v.medium === true,
    give: texts(v.give), want: texts(v.want), stall: texts(v.stall),
    wants: Object.fromEntries(Object.entries(Object(v.wants)).map(([k, x]) => [k, Number(x)])),
  };
}

/** 当面看得见的家人近况：哪一项用到才现读那一项（每次读都现读，视图缓存着也不会过时）。 @param {SurplusEngine} engine @param {object} state @param {string} m @param {number} at @returns {Report} */
function liveReport(engine, state, m, at) {
  return {
    get carried() { return holdingsText(engine, state, m, at); },
    get needs() { return needsText(engine, state, m, at); },
    get medium() { return hasMoney(engine, state, m); },
    get give() { return offersText(engine, state, m, at, 'give'); },
    get want() { return offersText(engine, state, m, at, 'want'); },
    get stall() { return stallText(engine, state, m, at); },
    get wants() { return wantsText(engine, state, m); },
  };
}

/** 家人自述里的各条需要还原成需要去向（需要行取登记的那一行；登记里没有的略去）。 @param {SurplusEngine} engine @param {Report} r @returns {Course[]} */
export function reportedCourses(engine, r) {
  return Object.entries(r.needs).flatMap(([need, [s, rate, awake]]) => {
    const row = engine.needs.rows.find((y) => y.id === need);
    // 家人说的只是这条需要多重（s）、每件顶多少（r）、醒着涨多快（awake）；身体此刻能整件吸收多少、睡着怎么变，旁人说不清，按“多重就能收多少”“睡着不涨”还原。
    return row === undefined ? [] : [Object.freeze({ row, s: BigInt(s), r: BigInt(rate), takes: BigInt(s), awake: BigInt(awake), asleep: 0n })];
  });
}

/**
 * 此刻与本人同在家里的家人：本人在自己住处，眼前同处的人（social/observer.mjs#perceive）里，这一处也是其住处的那几位。不在家即空。
 * @param {SurplusEngine} engine @param {object} state @param {string} id @param {readonly string[]} members @param {number} at @returns {string[]}
 */
function kinAtHome(engine, state, id, members, at) {
  if (!atOwnHome(engine, state, id)) return [];
  const here = perceive(engine, state, id, at)?.people ?? [];
  return members.filter((m) => m !== id && here.includes(m) && atOwnHome(engine, state, m));
}

/**
 * 本人此刻知道的这一户（见文件头）：家户、在世成员、各家人的近况（同在家照现读 selfReport，否则本人记得的家人自述，不知道为 null）、
 * 家里放着的东西（人在家照现读，否则记得的；不知道为 null）。
 * @param {SurplusEngine} engine @param {object} state @param {string} id @param {number} at
 * @returns {{house: string | null, members: string[], kin: Array<{id: string, report: Report | null}>, goods: Record<string, string> | null}}
 */
export function householdView(engine, state, id, at) {
  // 精确依赖：持有边（家户、住处）、本人知情库、各成员与家户的实体与账户（位置、家里放着的）；别人写盘不作废。家人近况的各项在用到时现读（liveReport），不随视图缓存。
  return minuteMemo(engine, state, [VIEW_MEMO, id], at, (also) => {
    const { house, members } = householdOf(engine, state, id);
    for (const m of members) also([CREATED, m]);
    if (house !== null) for (const path of goodsInputs(engine, house)) also(path);
    return buildView(engine, state, id, at);
  }, [...HOLDING_INPUTS, [KNOWING, id]]);
}
const CREATED = 'created';
const KNOWING = 'knowing';

/**
 * 本人知道的自家放着的东西（资源 → 件数串）：眼前的照现看，别处是到场或离开时看见的、家人在家碰面时说的（social/observer.mjs#goodsKnown）；没有家户或不知道为 null。
 * @param {SurplusEngine} engine @param {object} state @param {string} id @param {number} at @returns {Record<string, string> | null}
 */
export function homeGoods(engine, state, id, at) {
  const { house } = householdOf(engine, state, id);
  return house === null ? null : goodsKnown(engine, state, id, house, at);
}
const VIEW_MEMO = 'rules/economy/surplus.mjs#householdView';

/** householdView 的取值（不缓存）。 @param {SurplusEngine} engine @param {object} state @param {string} id @param {number} at */
function buildView(engine, state, id, at) {
  const { house, members } = householdOf(engine, state, id);
  const near = kinAtHome(engine, state, id, members, at);
  const kin = members.filter((m) => m !== id).map((m) => {
    if (near.includes(m)) return { id: m, report: liveReport(engine, state, m, at) };
    const f = recall(engine, state, id, m, ASPECT.self, at);
    return { id: m, report: f === null ? null : reportOf(f.v) };
  });
  return { house, members, kin, goods: homeGoods(engine, state, id, at) };
}

/**
 * 在家碰面（李白 12-07 裁定 2）：who 此刻在自己住处时，看见家里放着的东西（social/observer.mjs#seeGoods：此处投影的同一眼，记在住处这一处的 goods.<持有人> 面），并与此刻也在家的每位家人当面说话。
 * 人到家（落位通知，parting 为假）：把各自记得的见闻原样转给对方（knowing.mjs#tell，TALK.kin）；离家前（决策层出门那一刻，parting 为真）：互相说自己此刻的近况（selfReport，记作对方转述）。
 * 同在家时家人的近况当面看得见（householdView 现读），所以近况只在分开那一刻记下：离家的人记着家里人，家里人记着离家的人。
 * @param {SurplusEngine} engine @param {object} state @param {string} who @param {number} at @param {boolean} parting @param {unknown} tx
 */
export function meetAtHome(engine, state, who, at, parting, tx) {
  if (!mayKnow(engine, state, who) || !atOwnHome(engine, state, who)) return;
  const { members } = householdOf(engine, state, who);
  seeGoods(engine, state, who, at, tx);
  /** @type {Record<string, unknown> | undefined} 本人的近况，碰见第一位家人时才现读、只读一次 */
  let mine;
  for (const m of kinAtHome(engine, state, who, members, at)) {
    if (!mayKnow(engine, state, m)) continue;
    if (parting) {
      hear(engine, state, who, m, selfReport(engine, state, m, at), at, tx);
      hear(engine, state, m, who, mine ??= selfReport(engine, state, who, at), at, tx);
      continue;
    }
    tell(engine, state, who, m, at, TALK.kin, tx);
    tell(engine, state, m, who, at, TALK.kin, tx);
  }
}

/**
 * listener 当面听 teller 说了自己的近况（记作转述）：内容和记着的一样即不重写（knowing.mjs#witness 的同值不动）。
 * @param {SurplusEngine} engine @param {object} state @param {string} listener @param {string} teller @param {Record<string, unknown>} report @param {number} at @param {unknown} tx
 */
function hear(engine, state, listener, teller, report, at, tx) {
  const had = recall(engine, state, listener, teller, ASPECT.self, at);
  if (had !== null && had.from === teller && canonical(had.v) === canonical(report)) return;
  learn(engine, state, listener, teller, ASPECT.self, { v: report, at, got: at, via: VIA.told, n: 0, from: teller }, tx);
}

/**
 * 一户（家户放在家里的加在世成员；没有家户即本人）此刻本人知道的可支配各资源件数（见文件头）。按分钟缓存（同 householdView）：一回拿主意里要逐资源、逐张单问很多遍
 * （ownedCount、pantryOf），不必每问一遍都把本人的货、家人的近况、家里放着的重数一遍。
 * 精确依赖（任一写入即作废，同一分钟里买卖、吃喝、放货、挪步、见闻都算）：持有边（家户、住处）；本人与此刻同在家的家人各自的实体（站在哪儿）、账户、批次落点与知情库
 * （他们的货照现读或凭记得的，holdingsText）；全体成员的实体（谁在不在家）；家户的账户与批次落点（家里放着的）。不在家的家人只凭本人记着的近况，随本人知情库作废。
 * 返回的 Map 是缓存里的那一个，只读：本文件只查不改；交出文件之外的另给副本（householdStock）。
 * @param {SurplusEngine} engine @param {object} state @param {string} id @returns {ReadonlyMap<string, bigint>}
 */
function stockKnown(engine, state, id) {
  const at = clockMinute(engine, state);
  return minuteMemo(engine, state, [STOCK_MEMO, id], at, (also) => {
    const { house, members } = householdOf(engine, state, id);
    for (const m of members) also([CREATED, m]);
    for (const m of [id, ...kinAtHome(engine, state, id, members, at)]) {
      also([KNOWING, m]);
      for (const path of goodsInputs(engine, m)) also(path);
    }
    if (house !== null) for (const path of goodsInputs(engine, house)) also(path);
    const view = householdView(engine, state, id, at);
    /** @type {Map<string, bigint>} */
    const stock = new Map();
    const add = (/** @type {Record<string, string> | null} */ held, /** @type {string} */ what) => {
      for (const [r, q] of Object.entries(held ?? {})) stock.set(r, (stock.get(r) ?? 0n) + readQty(q, what));
    };
    add(holdingsText(engine, state, id, at), id);
    for (const k of view.kin) add(k.report?.carried ?? null, k.id);
    if (view.house !== null) add(view.goods, view.house);
    return stock;
  }, [...HOLDING_INPUTS, [KNOWING, id]]);
}
const STOCK_MEMO = 'rules/economy/surplus.mjs#stockKnown';

/** 一户此刻本人知道的可支配各资源件数（stockKnown 的副本：交给 pantryOf 连同别的东西一起交出去，调用方怎么用都碰不到缓存）。 @param {SurplusEngine} engine @param {object} state @param {string} id @returns {Map<string, bigint>} */
const householdStock = (engine, state, id) => new Map(stockKnown(engine, state, id));

/** 自家这种资源现有几件（"本来有几件""现在有几件"同一口径：rules/item/wear.mjs 记缺、economy/trade-mind.mjs 算缺）。 @param {SurplusEngine} engine @param {object} state @param {string} id @param {string} resource @returns {bigint} */
export const ownedCount = (engine, state, id, resource) => stockKnown(engine, state, id).get(resource) ?? 0n;

/**
 * 全户每天醒着耗掉的量，折成本人这条需要的严重度（10⁸ 定点；全书一处，pantryOf 与买货件数 trade-mind.mjs#piecesToLast 同用）。
 * 别人的 awake 是按他自己的 r 归一的：乘回他的 r 得实物日耗，再除以本人这条需要的 r。本人这条需要的 r 为 0（本人不耗、没法折算）的，别人那份不计入。
 * @param {ReadonlyArray<Course>} others 同户别的在世成员的各条需要 @param {Course} c 本人这条需要 @returns {bigint}
 */
export function householdDaily(others, c) {
  if (c.r === 0n) return c.awake;
  return others.filter((o) => o.row.id === c.row.id).reduce((s, o) => s + fixedDivide8(fixedMultiply8(o.awake, o.r), c.r), c.awake);
}

/** 本人知道的同户别的在世成员的各条需要（householdView：同在家现读，否则记得的自述；不知道的不算）。 @param {SurplusEngine} engine @param {object} state @param {string} id @param {number} at @returns {Course[]} */
export const kinCourses = (engine, state, id, at) => householdView(engine, state, id, at).kin.flatMap((k) => (k.report === null ? [] : reportedCourses(engine, k.report)));

/**
 * 一户的账：每种实物资源的存量，与它补的每条需要"现有多少、要留多少"。
 * @param {SurplusEngine} engine @param {object} state @param {string} id @param {number} at
 */
export function pantryOf(engine, state, id, at) {
  const stock = householdStock(engine, state, id);
  const days = bufferDays8(engine, state, id);
  const others = kinCourses(engine, state, id, at);
  /** 全户每天醒着耗掉的量折成本人这条需要的严重度（见 householdDaily）。 @param {Course} c @returns {bigint} */
  const dailyOf = (c) => householdDaily(others, c);
  // 本人不耗、家里别人耗的需要也要留。
  const courses = needCourses(engine, state, id, at).filter((c) => dailyOf(c) > 0n);
  /** 这种资源每件能减本人各条需要多少。 @param {string} resource @returns {Array<{c: Course, piece: bigint}>} */
  const reliefs = (resource) => {
    const item = physicalItemOf(engine, resource);
    if (item === null) return [];
    return courses.flatMap((c) => {
      const piece = pieceRelief(engine, state, id, item, c);
      return piece > 0n ? [{ c, piece }] : [];
    });
  };
  /** 这条需要上，家户现有的超出要留的多少（可为负）。 @param {Course} c @returns {bigint} */
  const over = (c) => {
    const have = [...stock].reduce((sum, [resource, n]) => sum + reliefs(resource).filter((r) => r.c.row.id === c.row.id).reduce((s, r) => s + r.piece * n, 0n), 0n);
    return have - fixedMultiply8(dailyOf(c), days);
  };
  return {
    stock,
    days,
    /** 这种资源补得了的需要里，有没有全户存量还够不到安全边际的。 @param {string} resource @returns {boolean} */
    short: (resource) => reliefs(resource).some(({ c }) => over(c) < 0n),
    /** 这些件够全户几天（10⁸ 定点天；补几条需要的取最多的一条；不补需要的为 0）。 @param {string} resource @param {bigint} qty @returns {bigint} */
    lasts: (resource, qty) => reliefs(resource).reduce((most, { c, piece }) => {
      const d = fixedDivide8(piece * qty, dailyOf(c));
      return d > most ? d : most;
    }, 0n),
    /** 照 change（资源 → 增减件数）变动之后，凡是变少了的需要，家户仍留得够。 @param {ReadonlyMap<string, bigint>} change @returns {boolean} */
    keeps(change) {
      /** @type {Map<string, {c: Course, delta: bigint}>} */
      const net = new Map();
      for (const [resource, n] of change) {
        for (const { c, piece } of reliefs(resource)) net.set(c.row.id, { c, delta: (net.get(c.row.id)?.delta ?? 0n) + piece * n });
      }
      return [...net.values()].every(({ c, delta }) => delta >= 0n || over(c) + delta >= 0n);
    },
    /** 这种资源超出安全边际的件数（不是能吃用的东西为 0）。 @param {string} resource @returns {bigint} */
    spare(resource) {
      const fits = reliefs(resource).map(({ c, piece }) => {
        const left = over(c);
        return left > 0n ? left / piece : 0n;
      });
      return fits.length === 0 ? 0n : fits.reduce(minQty, stock.get(resource) ?? 0n);
    },
  };
}

/**
 * 本人眼下所在聚落里大家都知道的市集（李白 12-03 第二轮裁定 Q5）：本聚落管辖的地点里，设施类型在 rules 表声明的交易类里的，按代号序第一处（同一聚落的人认同一处，才碰得上面）；
 * 本聚落没有交易点的，沿组织归属链（org.parent）向上找最近一级有交易点的（村归镇）；整条链都没有即 null。不认任何聚落或地点代号。
 * 【客观初始锚点】常住的人本来就知道本地赶集换货的地方，同开局记得水源。
 * 阶段性简化 G：本聚落无交易点时沿 org.parent 找市集；原因：居民无跨聚落社会记忆、口碑传闻与集市信誉认知（前置依赖；纯按距离会误连妖鬼营地致零成交）；退场里程碑：社会认知、传闻传播与跨聚落集市记忆落地后拆除归属路由，改由居民按主观已知安全活跃集市自选。
 * @param {SurplusEngine & import('../travel/walk.mjs').WalkEngine} engine @param {object} state @param {string} id @returns {string | null}
 */
export function marketOf(engine, state, id) {
  const here = placeOf(engine, state, id);
  const town = here === null ? undefined : governorOf(engine, state, here)?.org;
  /** @type {Set<string>} */
  const seen = new Set();
  for (let org = town; typeof org === 'string' && !seen.has(org); org = String(dimOrNull(engine, state, ORG_KIND, org, 'parent')?.value ?? '') || undefined) {
    seen.add(org);
    const post = postOf(engine, state, org);
    if (post !== null) return post;
  }
  return null;
}

/** 一个聚落组织自己地盘上的交易点（按代号序第一处）；没有即 null。 @param {SurplusEngine} engine @param {object} state @param {string} org @returns {string | null} */
export function postOf(engine, state, org) {
  const types = Object(ruleValue(engine.docData, LEDGER, 'marketFacilityTypes'));
  return placesOf(engine, state, org).find((p) => types.includes(dimOrNull(engine, state, kindOfEntity(engine, state, p), p, 'intendedType')?.value)) ?? null;
}

/**
 * 集日（李白 12-03 裁定 Q3：五日一集，rules.economyLedger.marketDay）：第 periodDays 天起每逢整数倍的日子，openMinute 至 closeMinute 之间。
 * 返回此刻是否在集上、下一次开集的世界分钟、此刻在集上时今天散场的世界分钟（不在集上为 null）。周期与时辰全读规则表。
 * 阶段性简化 E：集日时段固定 06:00–18:00，按昼夜均值标定；原因：本地日出日落与光照感知未接入居民集市作息（前置依赖）；退场里程碑：接入后拆除 openMinute / closeMinute 固定锚点，改由真实日照窗口与人流自然集散驱动。
 * @param {SurplusEngine} engine @param {number} at @returns {{open: boolean, next: number, closes: number | null}}
 */
export function marketDay(engine, at) {
  const { periodDays, openMinute, closeMinute } = Object(ruleValue(engine.docData, LEDGER, 'marketDay'));
  const { day, minuteOfDay } = systemTimeView(engine, at);
  const held = day >= periodDays && day % periodDays === 0;
  const open = held && minuteOfDay >= openMinute && minuteOfDay < closeMinute;
  const nextDay = held && minuteOfDay < openMinute ? day : (Math.floor(day / periodDays) + 1) * periodDays;
  return { open, next: nextDay * minutesPerDay(engine) + openMinute, closes: open ? at - minuteOfDay + closeMinute : null };
}
