// 守恒慢重塑（总纲 §7.8.2 阶段一、四、五的兜底分支；李白 12-02 裁定 slow-reshape Q1–Q7）：身毁留尸 → 元核原地停驻 → 逐拍聚拢 → 原地苏醒。
// 进度不另存：就是记在世界根名下、落在死亡位置的两个凝质批次的余额（别人拿得走，拿走即倒退）；reshape.<批次键> 只存目标、结算到哪一刻与整数余数。
// 静待重塑（await 原语；李白 12-03 裁定方案 A）：一次推进到苏醒；聚拢批次余额下降、或仍缺的那一类现场原料从有到无（含自己用尽）即提前交还控制权；已聚满的那类断供不打断。
// 阶段性简化（总纲 1.3.3）：战乱、灾害等重大外界干扰不打断——世界里还没有可观测的灾变系统，不硬造。前置依赖：外界灾变／重大事件感知系统；退场里程碑：该系统接入时，在 watchOf 里读它并删去本段。
// 性能欠账（总纲 1.3.3）：一次静待逐步推进整个世界，期间事件逐条进日志（纯天然约 26 天一次约 2.5 万条），请求同步阻塞约 100 秒。原因：时间只能按节拍与决策点逐步走。
// 前置依赖：事件驱动的跳跃推进（能直接跳到下一个会改变结果的时刻，并合并或不记无人关心的事件）。退场里程碑：它建成并验收时让 await 走它，删去本段。
// 原料双轨：天然微量聚拢（荒野底线）一直进行；死亡地点放着的本人与本户的可吃喝的货、无主的当地水体（地点本身或它 accessStock 接通的）经成对的转化去处与来源扣实物，补到现场上限。不吃旧尸。规则参数全在 rules.reshape。
import { KernelError } from '../../kernel/errors.mjs';
import { readPath, writePath, deleteMatch, kindOfEntity, matchPaths } from '../../kernel/storage.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { clockMinute, registerCadenceHook } from '../../kernel/scheduler.mjs';
import { GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { ruleValue } from '../load/registry.mjs';
import { registerTerminationCleanup, revive } from '../lifecycle/terminate.mjs';
import { accountsOf, openAccount, post, lotFor, lotSpot, parseAccount, physicalItemOf, postStockTake, stockTakeAvailable, takePairs, isSpendable, countNumber, minQty } from '../economy/ledger.mjs';
import { fixedUnits8 } from '../../kernel/det-math.mjs';
import { zoneAt } from '../place/zone.mjs';
import { lotAt } from '../place/resource-field.mjs';
import { holdingsOf } from '../social/holdings.mjs';
import { minutesPerDay } from '../time_env/calendar.mjs';
import { ingestible } from '../status/ingest.mjs';
import { reviveNeeds } from '../status/need.mjs';
import { bodyView } from './body.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { holdsCore, RESHAPE } from './core.mjs';

/** 一件货两部分的克数（各乘 whole 的定点）。 @typedef {{water: bigint, dry: bigint, whole: bigint}} Yield */
/** @typedef {import('../status/need.mjs').NeedEngine & import('../place/stow.mjs').StowEngine & import('../body/edible.mjs').IntakeEngine & import('../time_env/calendar.mjs').CalendarEngine & {bake: {placeTree: {byLevel: readonly string[]}}}} ReshapeEngine */
/** @typedef {{water: number, dry: number}} Pair */
/** @typedef {{since: number, settled: number, target: Pair, rem: Pair, floorRem: Pair, credit: Pair}} Record_ */

// 本户的持有种类（rules.gen 指名，同 place/reach.mjs）。
const HOUSE_KINDS = Object.freeze(['householdHeadKind', 'householdMemberKind']);
/** @type {ReadonlyArray<'water' | 'dry'>} */
const PARTS = Object.freeze(['water', 'dry']);
const zero = () => ({ water: 0, dry: 0 });

/** @param {ReshapeEngine} engine @param {string} key */
const rule = (engine, key) => Object(ruleValue(engine.docData, RESHAPE, key));
/** @param {ReshapeEngine} engine */
const rootOf = (engine) => engine.bake.placeTree.byLevel[0];

/** 本人的重塑记录键 = 重塑批次键。记录不拿本人 id 作键：身毁期间对本人名下的写入一律拒，而结算要一直写它。 @param {ReshapeEngine} engine @param {string} id */
const keyOf = (engine, id) => `${rule(engine, 'matter').lotPrefix}${id}`;
/** @param {ReshapeEngine} engine @param {string} id */
const recordPath = (engine, id) => engine.P.reshape(keyOf(engine, id));

/** 本人的重塑批次账户（没开过即 undefined）。 @param {ReshapeEngine} engine @param {object} state @param {string} id @param {string} resource @param {string} [suffix] */
function lotOf(engine, state, id, resource, suffix = '') {
  const m = rule(engine, 'matter');
  const key = `${keyOf(engine, id)}${suffix}`;
  return accountsOf(engine, state, rootOf(engine)).find((a) => a.resource === resource && a.key === key && a.purpose === m.purpose);
}

/** @param {ReshapeEngine} engine @param {object} state @param {string} id @param {string} resource @param {string} suffix @param {unknown} tx @returns {string} */
function ensureLot(engine, state, id, resource, suffix, tx) {
  const m = rule(engine, 'matter');
  return lotOf(engine, state, id, resource, suffix)?.account ?? openAccount(engine, state, rootOf(engine), { kind: resource, key: `${keyOf(engine, id)}${suffix}` }, m.purpose, tx);
}

/** 两部分各自的资源。 @param {ReshapeEngine} engine @returns {{water: string, dry: string}} */
const resourcesOf = (engine) => ({ water: String(rule(engine, 'matter').water), dry: String(rule(engine, 'matter').tissue) });

/** 死亡位置（终止者的 pos 仍读得到）。 @param {ReshapeEngine} engine @param {object} state @param {string} id */
function spotOf(engine, state, id) {
  const v = dimOrNull(engine, state, kindOfEntity(engine, state, id), id, 'pos')?.value;
  return v === null || typeof v !== 'object' ? null : { ...Object(v) };
}

/**
 * 终止清理（排在账户分流之后、持有边关闭之前，此刻还读得到本户）：残骸名下随身的实物落在死亡位置（旧尸与财物原地留存）；持有元核者另起一份重塑记录。
 * @param {ReshapeEngine} engine @param {object} state @param {{id: string, successorId: string | null}} info @param {unknown} tx
 */
export function beginReshape(engine, state, info, tx) {
  const spot = spotOf(engine, state, info.id);
  if (spot === null) return;
  const reason = String(rule(engine, 'matter').reason);
  for (const a of info.successorId === null ? [] : accountsOf(engine, state, info.successorId)) {
    if (a.balance === 0n || physicalItemOf(engine, a.resource) === null || lotSpot(engine, state, a.account) !== null) continue;
    // 遗物落地：那一处已有残骸名下同种的堆（死者生前放在这儿的）即并进去，不并列成两堆（账本的唯一入账点）；没有就在原批次上写落点。
    const down = lotFor(engine, state, { holder: info.successorId, resource: a.resource, purpose: a.purpose, spot, from: a.account, whole: true }, tx);
    post(engine, state, { legs: [{ account: a.account, delta: -a.balance }, { account: down.account, delta: a.balance, lot: { splitFrom: a.key, spot: down.spot } }], reason, refs: { holder: info.id } }, tx);
  }
  if (!holdsCore(engine, state, info.id)) return;
  const mass = bodyView(engine, state, info.id).massKg;
  // 体重读不到就算不出目标量：整笔拒，不拿默认值顶。
  if (!mass.known) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `reshape: body mass of ${info.id} is unknown`);
  const grams = Math.round(Number(mass.value) * Number(rule(engine, 'matter').gramsPerKg));
  const water = Math.round(grams * Number(ruleValue(engine.docData, RESHAPE, 'waterFraction')));
  const now = clockMinute(engine, state);
  // 能动用的现场实物只有本人遗下的（残骸名下）与本户的；同地别人的货一概不碰。户籍边随身毁关闭，这里记下。
  const kinds = HOUSE_KINDS.map((k) => String(ruleValue(engine.docData, 'gen', k)));
  const households = holdingsOf(engine, state, info.id).filter((e) => kinds.includes(e.kind)).map((e) => e.subject);
  const own = [...new Set([...(info.successorId === null ? [] : [info.successorId]), ...households])].sort();
  writePath(state, recordPath(engine, info.id), { subject: info.id, own, since: now, settled: now, spot, target: { water, dry: grams - water }, rem: zero(), floorRem: zero(), credit: zero() }, tx);
}

/**
 * 一件货的质量（整克）与含水比例（10⁸ 定点）：按物品成分与材料 moisture；成分读不全即 null。水与干物质按整批件数一次折算（splitOf），
 * 不逐件取整：一件 1 g 的湿货逐件取整会把水全抹掉。
 * @param {ReshapeEngine} engine @param {object} state @param {string} item @returns {Yield | null}
 */
function yieldOf(engine, state, item) {
  const mass = dimOrNull(engine, state, 'item', item, 'massKg')?.value;
  const parts = dimOrNull(engine, state, 'item', item, 'material')?.value;
  if (typeof mass !== 'number' || !Array.isArray(parts)) return null;
  const grams = BigInt(Math.floor(mass * Number(rule(engine, 'matter').gramsPerKg)));
  let wet = 0;
  for (const p of parts) {
    const moisture = dimOrNull(engine, state, 'material', String(Object(p).materialRef), 'moisture')?.value;
    if (typeof moisture !== 'number') return null;
    wet += Number(Object(p).share) * moisture;
  }
  const whole = fixedUnits8(1);
  const wet8 = fixedUnits8(wet);
  return { water: grams * wet8, dry: grams * (whole - wet8), whole };
}

/** n 件的水与干物质克数（水向下取整，余下归干物质）。 @param {Yield} y @param {bigint} n @returns {{water: bigint, dry: bigint}} */
const splitOf = (y, n) => {
  const water = (n * y.water) / y.whole;
  return { water, dry: n * (y.water + y.dry) / y.whole - water };
};

/** 凑够 grams 克 p 部分最少几件。 @param {Yield} y @param {'water' | 'dry'} p @param {bigint} grams */
const atLeast = (y, p, grams) => (p === 'water' ? (grams * y.whole + y.water - 1n) / y.water : ((grams - 1n) * y.whole) / y.dry + 1n);
/** p 部分不超过 grams 克最多几件。 @param {Yield} y @param {'water' | 'dry'} p @param {bigint} grams */
const atMost = (y, p, grams) => (p === 'water' ? ((grams + 1n) * y.whole + y.water - 1n) / y.water - 1n : (grams * y.whole) / y.dry);

/** 此刻在死亡地点放着、本人与本户名下、本人身体吃喝得下的货。 @param {ReshapeEngine} engine @param {object} state @param {string} id @param {ReadonlyArray<string>} own @param {string} zone */
function stockAt(engine, state, id, own, zone) {
  return own.flatMap((holder) => accountsOf(engine, state, holder)).filter((a) => {
    // 放在这一处的才算（「这批货在不在某一处」同取用与装载一处判，place/resource-field.mjs#lotAt）。
    return a.balance !== 0n && isSpendable(engine, a.purpose) && lotAt(engine, state, a.account, zone) && ingestible(engine, state, id, a.account);
  });
}

/** 此地够得着的存量单元：地点本身，再是它 accessStock 指向的那个（井、码头接的含水层与河）。 @param {ReshapeEngine} engine @param {object} state @param {string} zone @returns {string[]} */
function waterUnits(engine, state, zone) {
  const kind = engine.bake.placeTree.kind;
  const linked = dimOrNull(engine, state, kind, zone, 'accessStock')?.value;
  if (linked === undefined || linked === null) return [zone];
  // 接了东西却指不到一个地点：坏数据，报错，不当成没接（总纲 1.3.4）。
  if (typeof linked !== 'string' || kindOfEntity(engine, state, linked) !== kind) throw new KernelError('E-DIM-REF-MISSING', {}, `${zone}.accessStock ${JSON.stringify(linked)} is not a ${kind}`);
  return [zone, linked];
}

/** 当地水体按水的额度舀出来（地点本身在前、接通的在后），记在本人的暂存批次上。 */
function drawWater(/** @type {ReshapeEngine} */ engine, /** @type {object} */ state, /** @type {string} */ id, /** @type {string} */ zone, /** @type {number} */ grams, /** @type {unknown} */ tx) {
  /** @type {string[]} */
  const drawn = [];
  let left = grams;
  for (const unit of waterUnits(engine, state, zone)) {
    for (const { stockResource, product } of takePairs(engine)) {
      if (!accountsOf(engine, state, unit).some((a) => a.resource === stockResource && a.balance > 0n)) continue;
      const item = physicalItemOf(engine, product);
      const y = item === null ? null : yieldOf(engine, state, item);
      if (y === null || y.water <= 0n) continue;
      const n = countNumber(minQty(atMost(y, 'water', BigInt(left)), stockTakeAvailable(engine, state, { unit, stockResource, product })));
      if (n <= 0) continue;
      const out = postStockTake(engine, state, { unit, stockResource, product, qty: n, holder: rootOf(engine), reason: String(rule(engine, 'matter').reason) }, tx);
      if (out.account !== null) drawn.push(out.account);
      left -= Number(splitOf(y, BigInt(n)).water);
    }
  }
  return drawn;
}

/** 此地是否还有可舀的水体。 @param {ReshapeEngine} engine @param {object} state @param {string} zone */
const hasWaterBody = (engine, state, zone) => waterUnits(engine, state, zone).some((unit) => takePairs(engine).some((p) => accountsOf(engine, state, unit).some((a) => a.resource === p.stockResource && a.balance > 0n)));

/**
 * 把新得的凝质并进本人落在原地的批次。来源腿不能带落点：先进暂存批次（实物转出与两部分产出同一笔，转化去处与来源成对），再带落点挪进主批次。
 * @param {ReshapeEngine} engine @param {object} state @param {string} id @param {Pair} grams @param {unknown[]} legs 转出实物的腿（天然聚拢时没有） @param {string} source @param {object} spot @param {unknown} tx
 */
function gain(engine, state, id, grams, legs, source, spot, tx) {
  const reason = String(rule(engine, 'matter').reason);
  const res = resourcesOf(engine);
  const parts = PARTS.filter((p) => grams[p] > 0).map((p) => ({ resource: res[p], n: grams[p], temp: ensureLot(engine, state, id, res[p], '_in', tx), main: ensureLot(engine, state, id, res[p], '', tx) }));
  if (parts.length === 0) return;
  post(engine, state, { legs: [...legs, ...parts.flatMap((x) => [{ source, resource: x.resource, qty: x.n }, { account: x.temp, delta: x.n }])], reason, refs: { holder: id } }, tx);
  post(engine, state, { legs: parts.flatMap((x) => [{ account: x.temp, delta: -x.n }, { account: x.main, delta: x.n, lot: { splitFrom: parseAccount(engine, x.temp).key, spot } }]), reason, refs: { holder: id } }, tx);
}

/**
 * 死亡地点此刻可用的现场原料：可动用的实物账户，与水、干物质两类各有没有来路（结算定快慢、静待判断供同读这一处）。
 * @param {ReshapeEngine} engine @param {object} state @param {string} id @param {{own: ReadonlyArray<string>, spot: object}} rec
 */
function supplyAt(engine, state, id, rec) {
  const zone = zoneAt(engine, state, Object(rec.spot));
  const lots = zone === null ? [] : stockAt(engine, state, id, rec.own, zone);
  const usable = (/** @type {'water' | 'dry'} */ p) => lots.some((a) => {
    const item = physicalItemOf(engine, a.resource);
    return (item === null ? 0n : yieldOf(engine, state, item)?.[p] ?? 0n) > 0n;
  });
  return { zone, lots, has: { water: usable('water') || (zone !== null && hasWaterBody(engine, state, zone)), dry: usable('dry') } };
}

/** 结算一个人从上次到 at 这一段；两部分都够即同一事务里耗尽批次并苏醒。 @param {ReshapeEngine} engine @param {object} state @param {string} id @param {number} at @param {unknown} tx */
function settle(engine, state, id, at, tx) {
  const rec = Object(readPath(state, recordPath(engine, id)));
  const minutes = at - Number(rec.settled);
  if (minutes <= 0) return;
  const res = resourcesOf(engine);
  const flows = rule(engine, 'flows');
  const spot = Object(rec.spot);
  const have = (/** @type {'water' | 'dry'} */ p) => countNumber(lotOf(engine, state, id, res[p])?.balance ?? 0n);
  const need = (/** @type {'water' | 'dry'} */ p) => Math.max(0, Number(rec.target[p]) - have(p));
  const next = { ...rec, settled: at, rem: { ...rec.rem }, floorRem: { ...rec.floorRem }, credit: { ...rec.credit } };
  const perDay = minutesPerDay(engine);
  /** 按每日克数折这一段的整数克，余数结转。 */
  const accrue = (/** @type {string} */ ruleKey, /** @type {Pair} */ rem, /** @type {'water' | 'dry'} */ p) => {
    const total = Number(rule(engine, ruleKey)[p]) * minutes + rem[p];
    rem[p] = total % perDay;
    return Math.floor(total / perDay);
  };
  const fast = { water: accrue('stockGramsPerDay', next.rem, 'water'), dry: accrue('stockGramsPerDay', next.rem, 'dry') };
  const floor = { water: accrue('ambientGramsPerDay', next.floorRem, 'water'), dry: accrue('ambientGramsPerDay', next.floorRem, 'dry') };
  const { zone, lots, has } = supplyAt(engine, state, id, rec);
  // 天然微量聚拢一直在进行；现场有库存可用（吃得下、且含还缺的那部分）时，再按上限与聚拢之差从实物里转，两路合计不超过现场上限。
  const stocked = { water: need('water') > 0 && has.water, dry: need('dry') > 0 && has.dry };
  for (const p of PARTS) next.credit[p] = stocked[p] ? rec.credit[p] + fast[p] - floor[p] : 0;
  if (stocked.water || stocked.dry) {
    // 整件整件地转进来：额度攒够一件用得上的量才动它，用不上的部分随转化去处走掉。
    /** 一个账户一次算出整件转几件（O(1)）：到余额、还缺的量或额度为限。 @param {string} account */
    const convert = (account) => {
      const a = accountsOf(engine, state, parseAccount(engine, account).holder).find((x) => x.account === account);
      const item = a === undefined ? null : physicalItemOf(engine, a.resource);
      const y = item === null ? null : yieldOf(engine, state, item);
      if (a === undefined || y === null) return;
      const lacking = { water: need('water'), dry: need('dry') };
      let fit = a.balance;
      let useful = 0n;
      // 件里没有的部分不构成约束；还缺的量超过额度的部分，件数不得超出额度。
      for (const p of PARTS.filter((part) => y[part] > 0n)) {
        if (lacking[p] > next.credit[p]) fit = minQty(fit, atMost(y, p, BigInt(next.credit[p])));
        if (lacking[p] > 0) {
          const wanted = atLeast(y, p, BigInt(lacking[p]));
          if (wanted > useful) useful = wanted;
        }
      }
      const n = minQty(fit, useful);
      if (n <= 0n) return;
      const got = splitOf(y, n);
      const use = { water: Number(minQty(got.water, BigInt(lacking.water))), dry: Number(minQty(got.dry, BigInt(lacking.dry))) };
      if (use.water + use.dry === 0) return;
      gain(engine, state, id, use, [{ account, delta: -n }, { sink: String(flows.stockSink), resource: a.resource, qty: n }], String(flows.stockSource), spot, tx);
      for (const p of PARTS) next.credit[p] -= use[p];
    };
    for (const a of lots) convert(a.account);
    // 水体最后舀：只舀这一段额度里整件用得掉的，当场转完，不在账上留舀出来没用的水。
    if (zone !== null && stocked.water) for (const account of drawWater(engine, state, id, zone, Math.min(next.credit.water, need('water')), tx)) convert(account);
  }
  gain(engine, state, id, { water: Math.min(floor.water, need('water')), dry: Math.min(floor.dry, need('dry')) }, [], String(flows.ambientSource), spot, tx);
  if (need('water') > 0 || need('dry') > 0) {
    writePath(state, recordPath(engine, id), next, tx);
    return;
  }
  for (const p of PARTS) {
    const lot = lotOf(engine, state, id, res[p]);
    if (lot && lot.balance > 0n) post(engine, state, { legs: [{ account: lot.account, delta: -lot.balance }, { sink: String(flows.assembleSink), resource: res[p], qty: lot.balance }], reason: String(rule(engine, 'matter').reason), refs: { holder: id } }, tx);
  }
  const path = recordPath(engine, id);
  deleteMatch(engine, state, path.pattern, path.segs, tx);
  revive(state, id, String(rule(engine, 'matter').reason), tx);
  // 虚弱苏醒：各条需要的严重度由状态数据推出（不白送满水满饱腹）。
  reviveNeeds(engine, state, id, tx, at);
}

/** 节拍钩子：每个重塑中的个体结算一段。 @param {ReshapeEngine} engine @param {object} state @param {unknown} tx @param {number} boundaryMinute */
export function reshapeTick(engine, state, tx, boundaryMinute) {
  if (!Object.hasOwn(engine.P, RESHAPE)) return;
  const ids = matchPaths(engine, state, engine.P.reshape(GRAMMAR_TOKENS.wildcard).pattern, {}).map((m) => String(Object(m.value).subject)).sort();
  for (const id of ids) settle(engine, state, id, boundaryMinute, tx);
}

/**
 * 重塑进度（视图与动作前提同读这一处）：没在重塑即 null。地点是死亡位置所在地点；已聚拢量读批次余额。只读。
 * @param {ReshapeEngine} engine @param {object} state @param {string | null} id
 */
export function reshapingOf(engine, state, id) {
  if (id === null || !Object.hasOwn(engine.P, RESHAPE)) return null;
  const rec = readPath(state, recordPath(engine, id));
  if (rec === undefined) return null;
  const r = Object(rec);
  const res = resourcesOf(engine);
  const place = zoneAt(engine, state, Object(r.spot));
  return Object.freeze({
    since: Number(r.since), place,
    parts: Object.freeze(PARTS.map((p) => Object.freeze({ resource: res[p], have: String(lotOf(engine, state, id, res[p])?.balance ?? 0n), need: String(r.target[p]), place }))),
  });
}

/**
 * 静待期间的停止判据：苏醒、任一聚拢批次比上次看到的少、仍缺的那一类现场原料从有到无。只读状态。
 * @param {ReshapeEngine} engine @param {object} state @param {string} id
 */
function watchOf(engine, state, id) {
  const see = (/** @type {object} */ st) => {
    const rec = readPath(st, recordPath(engine, id));
    if (rec === undefined) return null;
    const res = resourcesOf(engine);
    const have = PARTS.map((p) => countNumber(lotOf(engine, st, id, res[p])?.balance ?? 0n));
    return { have, short: PARTS.map((p, i) => have[i] < Number(Object(rec).target[p])), has: supplyAt(engine, st, id, Object(rec)).has };
  };
  let last = see(state);
  return (/** @type {object} */ st) => {
    const prev = last;
    last = see(st);
    return prev === null || last === null || last.have.some((n, i) => n < prev.have[i]) || PARTS.some((p, i) => Object(last).short[i] && prev.has[p] && !Object(last).has[p]);
  };
}

/**
 * await 原语写者：一次只推进到下一个日界（上界，实际多半提前停：苏醒、被人拿走聚拢批次、现场原料用尽即停），没在重塑即拒。
 * 分段原因（12-06 盲审 Q1-1，李白批）：一次推完重塑要同步跑二十多天，阻塞宿主主线程并让浏览器请求超时；分段后每次请求只跑到下一个日界，
 * 前端在还在重塑时接着再发一次（client/app.mjs）。每段都是一条普通日志条目，守恒、存档、复演与一次推完逐字节同口径（停点不变，只是切成几条）。
 * 阶段性简化：分段步长取日界（与等待动作的单次上限同口径），不做离散事件跳步；退场里程碑：世界仿真有离散事件跳步后改为直接跳到下一件事。
 * @param {ReshapeEngine} engine @param {object} state @param {{subject: string}} effect
 */
export function awaitWriter(engine, state, effect) {
  const id = String(effect.subject);
  const now = clockMinute(engine, state);
  if (reshapingOf(engine, state, id) === null) throw new KernelError('E-ACT-PRECONDITION', {}, `${id} is not reshaping, there is nothing to wait out`);
  const perDay = minutesPerDay(engine);
  return { advanceMinutes: (Math.floor(now / perDay) + 1) * perDay - now, stopWhen: watchOf(engine, state, id) };
}

export const AWAIT_WRITER = registerPrimitiveWriter('rules/body/reshape.mjs#awaitWriter', awaitWriter);
export const BEGIN_RESHAPE_CLEANUP = registerTerminationCleanup('rules/body/reshape.mjs#beginReshape', beginReshape);
export const RESHAPE_TICK_HOOK = registerCadenceHook('rules/body/reshape.mjs#reshapeTick', reshapeTick);
