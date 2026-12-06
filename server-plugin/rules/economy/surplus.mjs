// 家户余粮与本聚落市集（经济真实运转修复；李白 12-02 裁定 Q3、Q4）。应单（trade-mind.mjs）、做工（act/work-mind.mjs）、挑余粮上市（act/mind.mjs）同一处判。
// 只读本人与自家的东西，不读交易对手：卖不卖由卖方自家够不够吃决定。
// 安全边际 = 本人要给自家留几天的量：本人一项先天属性按 rules 表声明的区间线性映射（总纲:336 随个体谨慎程度连续浮动）。
// 家户存量 = 家户名下加在世成员各自名下可支配的实物（谁拿在手上都还是这一户的，按账本实时余额读，同户两人不会把同一份算两遍）；
// 家户要留的量 = 在世成员各自醒着每天涨的严重度之和 × 边际天数。不认任何资源、物品或需要代号。
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { fixedDivide8, fixedMultiply8, fixedUnits8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { needCourses } from '../status/need.mjs';
import { pieceRelief } from '../status/ingest.mjs';
import { holdersOf } from '../social/holdings.mjs';
import { governorOf, placesOf, ORG_KIND } from '../polity/govern.mjs';
import { minutesPerDay, systemTimeView } from '../time_env/calendar.mjs';
import { placeOf } from '../place/zone.mjs';
import { LEDGER, accountsOf, isSpendable, physicalItemOf, minQty } from './ledger.mjs';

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

/** 一户（家户加在世成员；没有家户即本人）可支配的各资源件数。 @param {SurplusEngine} engine @param {object} state @param {string} id @returns {Map<string, bigint>} */
function householdStock(engine, state, id) {
  const { house, members } = householdOf(engine, state, id);
  /** @type {Map<string, bigint>} */
  const stock = new Map();
  for (const holder of house === null ? members : [house, ...members]) {
    for (const a of accountsOf(engine, state, holder)) {
      if (a.balance > 0n && isSpendable(engine, a.purpose)) stock.set(a.resource, (stock.get(a.resource) ?? 0n) + a.balance);
    }
  }
  return stock;
}

/** 自家这种资源现有几件（"本来有几件""现在有几件"同一口径：rules/item/wear.mjs 记缺、economy/trade-mind.mjs 算缺）。 @param {SurplusEngine} engine @param {object} state @param {string} id @param {string} resource @returns {bigint} */
export const ownedCount = (engine, state, id, resource) => householdStock(engine, state, id).get(resource) ?? 0n;

/**
 * 全户每天醒着耗掉的量，折成本人这条需要的严重度（10⁸ 定点；全书一处，pantryOf 与买货件数 trade-mind.mjs#piecesToLast 同用）。
 * 别人的 awake 是按他自己的 r 归一的：乘回他的 r 得实物日耗，再除以本人这条需要的 r。本人这条需要的 r 为 0（本人不耗、没法折算）的，别人那份不计入。
 * @param {ReadonlyArray<Course>} others 同户别的在世成员的各条需要 @param {Course} c 本人这条需要 @returns {bigint}
 */
export function householdDaily(others, c) {
  if (c.r === 0n) return c.awake;
  return others.filter((o) => o.row.id === c.row.id).reduce((s, o) => s + fixedDivide8(fixedMultiply8(o.awake, o.r), c.r), c.awake);
}

/**
 * 一户的账：每种实物资源的存量，与它补的每条需要"现有多少、要留多少"。
 * @param {SurplusEngine} engine @param {object} state @param {string} id @param {number} at
 */
export function pantryOf(engine, state, id, at) {
  const { members } = householdOf(engine, state, id);
  const stock = householdStock(engine, state, id);
  const days = bufferDays8(engine, state, id);
  const others = members.filter((m) => m !== id).flatMap((m) => needCourses(engine, state, m, at));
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
 * 返回此刻是否在集上、下一次开集的世界分钟。周期与时辰全读规则表。
 * 阶段性简化 E：集日时段固定 06:00–18:00，按昼夜均值标定；原因：本地日出日落与光照感知未接入居民集市作息（前置依赖）；退场里程碑：接入后拆除 openMinute / closeMinute 固定锚点，改由真实日照窗口与人流自然集散驱动。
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
