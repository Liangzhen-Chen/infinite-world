// 家户余粮与本聚落市集（经济真实运转修复；李白 12-02 裁定 Q3、Q4）。应单（trade-mind.mjs）、做工（act/work-mind.mjs）、挑余粮上市（act/mind.mjs）同一处判。
// 只读本人与自家的东西，不读交易对手：卖不卖由卖方自家够不够吃决定。
// 安全边际 = 本人要给自家留几天的量：本人一项先天属性按 rules 表声明的区间线性映射（总纲:336 随个体谨慎程度连续浮动）。
// 家户存量 = 家户名下加在世成员各自名下可支配的实物（谁拿在手上都还是这一户的，按账本实时余额读，同户两人不会把同一份算两遍）；
// 家户要留的量 = 在世成员各自醒着每天涨的严重度之和 × 边际天数。不认任何资源、物品或需要代号。
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { kindOfEntity, readPath } from '../../kernel/storage.mjs';
import { fixedDivide8, fixedMultiply8, fixedUnits8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { needCourses } from '../status/need.mjs';
import { pieceRelief } from '../status/ingest.mjs';
import { holdersOf } from '../social/holdings.mjs';
import { governorOf, placesOf, settlementOrgsOf, ORG_KIND } from '../polity/govern.mjs';
import { roadFrom } from '../travel/routes.mjs';
import { minutesPerDay, systemTimeView } from '../time_env/calendar.mjs';
import { placeOf } from '../place/zone.mjs';
import { LEDGER, accountsOf, isSpendable, physicalItemOf } from './ledger.mjs';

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
 * 一户的账：每种实物资源的存量，与它补的每条需要"现有多少、要留多少"。
 * @param {SurplusEngine} engine @param {object} state @param {string} id @param {number} at
 */
export function pantryOf(engine, state, id, at) {
  const { house, members } = householdOf(engine, state, id);
  /** @type {Map<string, number>} */
  const stock = new Map();
  for (const holder of house === null ? members : [house, ...members]) {
    for (const a of accountsOf(engine, state, holder)) {
      if (a.balance > 0 && isSpendable(engine, a.purpose)) stock.set(a.resource, (stock.get(a.resource) ?? 0) + a.balance);
    }
  }
  const days = bufferDays8(engine, state, id);
  const courses = needCourses(engine, state, id, at).filter((c) => c.awake > 0n);
  const others = members.filter((m) => m !== id).flatMap((m) => needCourses(engine, state, m, at));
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
    const have = [...stock].reduce((sum, [resource, n]) => sum + reliefs(resource).filter((r) => r.c.row.id === c.row.id).reduce((s, r) => s + r.piece * BigInt(n), 0n), 0n);
    const daily = others.filter((o) => o.row.id === c.row.id).reduce((s, o) => s + o.awake, c.awake);
    return have - fixedMultiply8(daily, days);
  };
  return {
    stock,
    /** 照 change（资源 → 增减件数）变动之后，凡是变少了的需要，家户仍留得够。 @param {ReadonlyMap<string, number>} change @returns {boolean} */
    keeps(change) {
      /** @type {Map<string, {c: Course, delta: bigint}>} */
      const net = new Map();
      for (const [resource, n] of change) {
        for (const { c, piece } of reliefs(resource)) net.set(c.row.id, { c, delta: (net.get(c.row.id)?.delta ?? 0n) + piece * BigInt(n) });
      }
      return [...net.values()].every(({ c, delta }) => delta >= 0n || over(c) + delta >= 0n);
    },
    /** 这种资源超出安全边际的件数（不是能吃用的东西为 0）。 @param {string} resource @returns {number} */
    spare(resource) {
      const fits = reliefs(resource).map(({ c, piece }) => {
        const left = over(c);
        return left > 0n ? Number(left / piece) : 0;
      });
      return fits.length === 0 ? 0 : Math.min(stock.get(resource) ?? 0, ...fits);
    },
  };
}

/**
 * 自己拿主意的居民（有 minds 记录）交出这一腿之后，自家是否仍留得够：成交那一刻按账本实时余额核，同户两人各挂的单不会把同一份余粮卖两遍。
 * 没有这份记录的（玩家的化身、组织）自己做主，不核；交出去的不是吃用之物（如铜钱）自然通过。
 * @param {SurplusEngine} engine @param {object} state @param {string} maker @param {string} resource @param {number} qty @param {number} at @returns {boolean}
 */
export function sellerKeeps(engine, state, maker, resource, qty, at) {
  if (physicalItemOf(engine, resource) === null || kindOfEntity(engine, state, maker) !== PERSON || readPath(state, engine.P.minds_known(maker)) === undefined) return true;
  return pantryOf(engine, state, maker, at).keeps(new Map([[resource, -qty]]));
}

/**
 * 本人眼下所在聚落里大家都知道的市集（李白 12-03 裁定 Q2）：本聚落管辖的地点里，设施类型在 rules 表声明的交易类里的，按代号序第一处（同一聚落的人认同一处，才碰得上面）；
 * 本聚落没有交易点的，认步行路网上最近的聚落的那一处（同距按组织代号序）；都走不到即 null。不认任何聚落或地点代号。
 * 【客观初始锚点】常住的人本来就知道本地赶集换货的地方，同开局记得水源。
 * @param {SurplusEngine & import('../travel/walk.mjs').WalkEngine} engine @param {object} state @param {string} id @returns {string | null}
 */
export function marketOf(engine, state, id) {
  const here = placeOf(engine, state, id);
  const town = here === null ? undefined : governorOf(engine, state, here)?.org;
  if (town === undefined) return null;
  const own = postOf(engine, state, town);
  if (own !== null) return own;
  const seatOf = (/** @type {string} */ org) => String(dim(engine, state, ORG_KIND, org, 'seat').value);
  const road = roadFrom(engine, state, seatOf(town));
  /** @type {{place: string, d: bigint} | null} */
  let best = null;
  for (const org of settlementOrgsOf(engine, state)) {
    const place = postOf(engine, state, org);
    const d = place === null ? null : road(seatOf(org));
    if (place !== null && d !== null && (best === null || d < best.d)) best = { place, d };
  }
  return best?.place ?? null;
}

/** 一个聚落组织自己地盘上的交易点（按代号序第一处）；没有即 null。 @param {SurplusEngine} engine @param {object} state @param {string} org @returns {string | null} */
function postOf(engine, state, org) {
  const types = Object(ruleValue(engine.docData, LEDGER, 'marketFacilityTypes'));
  return placesOf(engine, state, org).find((p) => types.includes(dimOrNull(engine, state, kindOfEntity(engine, state, p), p, 'intendedType')?.value)) ?? null;
}

/**
 * 集日（李白 12-03 裁定 Q3：五日一集，rules.economyLedger.marketDay）：第 periodDays 天起每逢整数倍的日子，openMinute 至 closeMinute 之间。
 * 返回此刻是否在集上、下一次开集的世界分钟。周期与时辰全读规则表。
 * @param {SurplusEngine} engine @param {number} at @returns {{open: boolean, next: number}}
 */
export function marketDay(engine, at) {
  const { periodDays, openMinute, closeMinute } = Object(ruleValue(engine.docData, LEDGER, 'marketDay'));
  const { day, minuteOfDay } = systemTimeView(engine, at);
  const held = day >= periodDays && day % periodDays === 0;
  const open = held && minuteOfDay >= openMinute && minuteOfDay < closeMinute;
  const nextDay = held && minuteOfDay < openMinute ? day : (Math.floor(day / periodDays) + 1) * periodDays;
  return { open, next: nextDay * minutesPerDay(engine) + openMinute };
}
