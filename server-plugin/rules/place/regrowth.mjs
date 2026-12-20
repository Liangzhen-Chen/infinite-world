// 存量单元的天然再生与农田作物成熟周期（李白 12-06 线 2「城镇日常生计与初级资源再生」裁定；总纲 4.4、G-09）。每天日界一拍（rules.growth.tickMinutes，节拍钩子）结算前一整天。
// ① 野生资源（stock_kind 在 rules.growth.wild 里登记的类，如薪柴）：逻辑斯蒂再生。当天增量 = 存量 × 年增长率 × 当日 growth ÷ 全年 growth 均值 × (1 − 存量 ÷ 承载量) ÷ 一年天数的份额，
//    承载量 = 开局装满的量（amountField）。growth 是 season 词表里太原 1991–2020 实测 ≥5℃ 积温曲线（卷二十，经 env.mjs 转出的 seasonAt）；一年之和就是年增长率。
//    存量为 0 时增量恒为 0（总纲 G-09：采到 0 后没有迁入就永远不会凭空重生，迁入未建）。不足一个存量单位的增量记在 growth.<地点>.rem（分母 = 承载量 × 标度，精确整数），不丢不重。
// ② 农田作物（rules.growth.crop.kind 所指的类，单元行 unitField 维度写作物材料）：按 growth 逐日累积积温；日增量不到该作物发育下限（activeMinGdd）时当天不发育（低温与非生长季停滞）。
//    休眠 → 日增量达到发育下限当天播种、开始累积 → 累积达成熟积温当天一次性把整季产量入存量账户（来源 rules.growth.flow.source，物理上是光合固定的生物量），成熟后才允许收割（take 只取账上存量）；
//    成熟之后日增量掉回发育下限以下（入冬）回到休眠，等下一个生长季再播。产量 = 田块面积（place 行 targetAreaM2）× 单产（rules.growth.crop.byMaterial）折成账目单位，账上最多一季产量。
//    开局给每块田一个客观的初始生长进度：从开局当天往回数连续达到发育下限的天数，累积这些天的日增量（世界起点之前没有天数）。
// 阶段性简化（总纲 1.3.3；李白 12-06 裁定，须在此与文档写明）：
//   ① 粮田与林野暂作无主公地（谁到场谁取，先例同 loc_bs 陶土坑）。前置依赖：地权落地（持有关系接上地块）；退场里程碑：地块有主后改为雇工/分成收割，删去无主取用。
//   ② 不扣土壤肥力、不模拟播种与田间管理（成熟周期之外的农事视为村里人已做）。前置依赖：总纲 4.4 立体格肥力账与农事动作；退场里程碑：肥力账落地时，产量改读地力并扣减。
//   ③ 作物发育与野生再生只读 season.growth，暂不读 warmth 与 wetness。出处：world/ontology/dimensions/_vocab.json season 词表（约 L2698–2720，数据源太原站 1991–2020 实测，换算方法见 docs/卡回报/ds-b6-29.md「换算方法 F」）；growth = 月积温(≥5℃) ÷ 年最大月积温，本身已表达积温热量，warmth 只是月均温归一化、与 growth 同源，叠加即重复计算；wetness 暂不读，因为还没有地块土壤含水量的物理账本，也没有日温度与霜冻序列。退场条件（总纲 4.4 第 1 条）：天气单元真实的日温度与霜冻序列（envTemp）与地块土壤含水量物理账本建成后，regrowth.mjs 改由真实的日有效积温、土壤含水量、霜冻低温和地区日照曲线连续决定发育、成熟与旱涝绝收。
//   ④ 开局回溯截断：openGrowth 的回溯受 calendar.mjs#systemTimeView 的非负分钟约束，在 at >= 0 处截断。现开局为春分（相位 0，前一日冬季休眠），开局进度为 0 是客观正确，不是造假；若日后改夏天或秋天开局，会漏算此前的发育（夏天进度偏小、秋天本该已熟却当刚播种）。退场条件：开局历史预跑落地（总纲 8.3，historyYears > 0，开局落在 minute > 0，自然养出田块状态），或 time_env 支持负分钟、能按太阳相位回溯季节积温；满足其一即拆掉这个截断。
//   ⑤ 庄稼熟没熟、剩多少，居民只凭到场看见或听说而记得的（主观知情库，social/observer.mjs#believedDraws；李白 12-07 线 6 裁定拆除原真值直读旁路）：记得没熟或收光且还没忘的田不去，忘了再去看。
// 不认任何地点、材料、物品代号：全按词表与 rules.growth 读。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { readPath, writePath, matchPaths } from '../../kernel/storage.mjs';
import { clockMinute, registerCadenceHook } from '../../kernel/scheduler.mjs';
import { GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { ruleValue, unitSi } from '../load/registry.mjs';
import { headerOf } from '../body/body-plan.mjs';
import { accountsOf, openAccount, post, resourceRow, stockTakeRatio, stockTakeRule, takePairOfMaterial } from '../economy/ledger.mjs';
import { minutesPerDay, yearLengthDays } from '../time_env/calendar.mjs';
import { seasonAt, unconfigured, yearMeanGrowth } from '../time_env/env.mjs';

/** @typedef {import('../economy/ledger.mjs').LedgerEngine & import('../time_env/season.mjs').SeasonEngine & import('../time_env/weather.mjs').WeatherEngine & {bake: {placeTree: {kind: string, byLevel: readonly string[]}}}} GrowthEngine */
/** 一块存量单元：地点、材料、所属 stock_kind 条目的 unitField 与 amountField、对应的存量资源与产物。 @typedef {{id: string, kind: string, material: string, amountField: string | null, stockResource: string, product: string, item: string}} Plot */

const GROWTH = 'growth';
const KIND_FAMILY = 'stock_kind';
/** 年增长率折每日份额用的整数标度。 */
const SCALE = 1000000000n;
const MILLI = 1000;
/** 公顷与平方米（SI 换算，单产按公顷给）。 */
const M2_PER_HA = 10000;
const cmp = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** @param {GrowthEngine} engine @param {string} key */
const rule = (engine, key) => Object(ruleValue(engine.docData, GROWTH, key));

/** stock_kind 条目。 @param {GrowthEngine} engine @param {string} code @returns {Record<string, unknown>} */
function kindEntry(engine, code) {
  const e = Object(Object(Object(engine.vocab).families)[KIND_FAMILY]).entries[code];
  if (e === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `rules.growth: stock_kind ${code} is not registered`);
  return Object(e);
}

/**
 * 存量单元 id 在 amountField 维度上的体积折成该存量资源的账目数量（整数，经单位表；不整除或非正即报错，不凑整）。开局入账与再生承载量共用这一处。
 * @param {GrowthEngine} engine @param {object} state @param {string} id @param {string} amountField @param {string} resource @returns {bigint}
 */
export function heapQuantity(engine, state, id, amountField, resource) {
  const { kind } = engine.bake.placeTree;
  const [vn, vd] = unitSi(engine.docData, headerOf(engine, kind, amountField).unit);
  const [an, ad] = unitSi(engine.docData, resourceRow(engine, resource).unit);
  const scaled = BigInt(Number(dim(engine, state, kind, id, amountField).value)) * vn * ad;
  if (scaled <= 0n || scaled % (vd * an) !== 0n) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `${id}: ${amountField} must convert to a positive integer of ${resource} units`);
  return scaled / (vd * an);
}

/** 某类存量单元（unitField 维度写了材料的地点，地点码点序）。 @param {GrowthEngine} engine @param {object} state @param {string} code @returns {Plot[]} */
function plotsOf(engine, state, code) {
  const { unitField, amountField } = kindEntry(engine, code);
  const { kind, byLevel } = engine.bake.placeTree;
  return [...byLevel].sort(cmp).flatMap((id) => {
    const material = dimOrNull(engine, state, kind, id, String(unitField))?.value;
    if (typeof material !== 'string') return [];
    const pair = takePairOfMaterial(engine, material);
    if (pair === null) throw new KernelError('E-DIM-REF-MISSING', {}, `${id}: ${String(unitField)} ${material} is not a stock this world can draw from`);
    return [{ id, kind: code, material, amountField: typeof amountField === 'string' ? amountField : null, stockResource: pair.stockResource, product: pair.product, item: pair.item }];
  });
}

/** 存量单元储备分区里该存量资源的账户（没有即报错，开局应已开）。 @param {GrowthEngine} engine @param {object} state @param {Plot} plot */
function stockAccount(engine, state, plot) {
  const { reserve } = stockTakeRule(engine);
  const a = accountsOf(engine, state, plot.id).find((x) => x.resource === plot.stockResource && x.purpose === reserve);
  if (a === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `${plot.id}: no ${plot.stockResource} account in ${reserve}`);
  return a;
}

/** 一次入账：存量账户增加 qty，来源 rules.growth.flow.source。 @param {GrowthEngine} engine @param {object} state @param {Plot} plot @param {string} account @param {bigint} qty @param {unknown} tx */
function credit(engine, state, plot, account, qty, tx) {
  const flow = rule(engine, 'flow');
  post(engine, state, { legs: [{ source: String(flow.source), resource: plot.stockResource, qty }, { account, delta: qty }], reason: String(flow.reason), refs: { holder: plot.id } }, tx);
}

/**
 * 季节读数：单元没配气候（天气单元、相位偏移、季节方案缺）即 null——季节未知，调用方当天不结算、不编默认值；配了方案却读不出（坏数据）报错，不吞。
 * @template T @param {string} place @param {Readonly<{known: boolean, value: T | null, gaps: readonly string[]}>} fact @returns {T | null}
 */
function climate(place, fact) {
  if (fact.known && fact.value !== null) return fact.value;
  if (unconfigured(fact.gaps)) return null;
  throw new KernelError('E-DIM-REF-MISSING', {}, `${place}: climate data is configured but unreadable (${fact.gaps.join(',')}), growth cannot be settled`);
}

/** 当日 growth（地点所在天气单元的季节行）；季节未知为 null。 @param {GrowthEngine} engine @param {object} state @param {string} place @param {number} minute @returns {number | null} */
function growthOn(engine, state, place, minute) {
  const value = climate(place, seasonAt(engine, state, place, minute));
  return value === null ? null : value.growth;
}

/** 作物这一天的积温（毫度日，整数）。 @param {{gddPerGrowth: unknown}} p @param {number} growth */
const milliGdd = (p, growth) => Math.round(Number(p.gddPerGrowth) * growth * MILLI);

/** 这块作物材料登记的发育参数；没登记即报错。 @param {GrowthEngine} engine @param {Plot} plot */
function cropParams(engine, plot) {
  const p = Object(rule(engine, 'crop').byMaterial)[plot.material];
  if (p === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `${plot.id}: no crop parameters for ${plot.material} in rules.growth.crop.byMaterial`);
  return Object(p);
}

/** 一季整田的产量折成存量账目单位（向下取整）：面积 × 单产 ÷ 每个存量单位的质量。 @param {GrowthEngine} engine @param {object} state @param {Plot} plot @returns {bigint} */
function seasonYield(engine, state, plot) {
  const p = cropParams(engine, plot);
  const area = dimOrNull(engine, state, engine.bake.placeTree.kind, plot.id, 'targetAreaM2')?.value;
  if (typeof area !== 'number') throw new KernelError('E-DIM-REF-MISSING', {}, `${plot.id}: a crop field needs targetAreaM2`);
  const pieceKg = Number(dim(engine, null, 'item', plot.item, 'massKg').value);
  const kgPerUnit = stockTakeRatio(engine, plot.stockResource, plot.product) * pieceKg;
  return BigInt(Math.floor((area / M2_PER_HA) * Number(p.yieldKgPerHa) / kgPerUnit));
}

/** 成熟：把整季产量补进存量账户（账上最多一季产量，没收完的不叠加）。 @param {GrowthEngine} engine @param {object} state @param {Plot} plot @param {unknown} tx */
function ripen(engine, state, plot, tx) {
  const a = stockAccount(engine, state, plot);
  const cap = seasonYield(engine, state, plot);
  if (cap > a.balance) credit(engine, state, plot, a.account, cap - a.balance, tx);
}

/** @param {GrowthEngine} engine @param {number} yearFraction @param {number} growth @param {number} mean */
function dailyRate(engine, yearFraction, growth, mean) {
  return Math.round((yearFraction * growth / mean / yearLengthDays(engine)) * Number(SCALE));
}

/**
 * 离线装配也从原来的地块、换算比、季节曲线和实际开局进度读。逐日增量预先折成与日界钩子相同的整数。
 * @param {GrowthEngine} engine @param {object} state
 */
export function growthProfiles(engine, state) {
  const crop = rule(engine, 'crop');
  const wild = rule(engine, 'wild');
  const seasons = Object(Object(Object(engine.vocab).families).season).entries;
  return [...Object.keys(wild), String(crop.kind)].flatMap((kind) => plotsOf(engine, state, kind).map((plot) => {
    const unit = plot.id;
    const ratio = stockTakeRatio(engine, plot.stockResource, plot.product);
    const initial = Object(readPath(state, engine.P.growth(unit)));
    const configured = growthOn(engine, state, unit, 0) !== null;
    const daily = (/** @type {(n:number) => number} */ convert) => configured
      ? Object.fromEntries(Object.entries(seasons).map(([k, row]) => [k, convert(Number(Object(row).growth))])) : {};
    const base = { unit, kind, stock: plot.material, ratio, initial };
    if (kind === crop.kind) {
      const p = cropParams(engine, plot);
      return { ...base, cap: Number(seasonYield(engine, state, plot)), daily: daily((g) => milliGdd(p, g)),
        crop: { floor: Number(p.activeMinGdd) * MILLI, ripe: Number(p.maturityGdd) * MILLI } };
    }
    const mean = climate(unit, yearMeanGrowth(engine, state, unit));
    if (mean !== null && !(mean > 0)) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, unit + ': invalid mean growth');
    const fraction = Number(Object(wild[kind]).yearFraction);
    return { ...base, cap: Number(heapQuantity(engine, state, unit, String(plot.amountField), plot.stockResource)),
      daily: mean === null ? {} : daily((g) => dailyRate(engine, fraction, g, mean)), scale: Number(SCALE) };
  }));
}

/**
 * 野生资源一天的再生（见文件头 ①）。
 * @param {GrowthEngine} engine @param {object} state @param {Plot} plot @param {number} dayStart @param {unknown} tx
 */
function wildDay(engine, state, plot, dayStart, tx) {
  const path = engine.P.growth(plot.id);
  const rec = Object(readPath(state, path));
  const a = stockAccount(engine, state, plot);
  const cap = heapQuantity(engine, state, plot.id, String(plot.amountField), plot.stockResource);
  // 存量 ≥ 承载量不再长（上限）。存量为 0 时不另写守卫：逻辑斯蒂增量 = 存量 × 比例 × (承载量 − 存量) 在 0 处本来就恒为 0——G-09（采到 0 不凭空重生）由公式结构保证，不靠额外判断；
  // 有迁入的存量（别处迁来的种群，迁入未建）从种子起照常长，由 town-livelihood 测试里「种子再长」与「0 不长」成对验证。
  if (a.balance >= cap) return;
  const yearFraction = Number(Object(rule(engine, 'wild')[plot.kind]).yearFraction);
  const mean = climate(plot.id, yearMeanGrowth(engine, state, plot.id));
  const growth = growthOn(engine, state, plot.id, dayStart);
  if (mean === null || growth === null) return; // 季节未知：当天不结算
  if (!(mean > 0)) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `${plot.id}: year mean growth ${mean} must be positive`);
  const perDay = BigInt(dailyRate(engine, yearFraction, growth, mean));
  const den = cap * SCALE;
  const total = BigInt(String(rec.rem)) + a.balance * perDay * (cap - a.balance);
  const add = total / den;
  writePath(state, path, { rem: String(total % den) }, tx);
  if (add > 0n) credit(engine, state, plot, a.account, add, tx);
}

/**
 * 农田作物一天的发育（见文件头 ②）。
 * @param {GrowthEngine} engine @param {object} state @param {Plot} plot @param {number} dayStart @param {unknown} tx
 */
function cropDay(engine, state, plot, dayStart, tx) {
  const p = cropParams(engine, plot);
  const path = engine.P.growth(plot.id);
  const rec = Object(readPath(state, path));
  const growth = growthOn(engine, state, plot.id, dayStart);
  if (growth === null) return; // 季节未知：当天不结算
  const today = milliGdd(p, growth);
  const floor = Number(p.activeMinGdd) * MILLI;
  const ripeAt = Number(p.maturityGdd) * MILLI;
  let stage = String(rec.stage);
  let acc = Number(rec.milli);
  if (stage === 'dormant') {
    if (today >= floor) { stage = 'growing'; acc = today; }
  } else if (stage === 'growing') {
    if (today >= floor) acc += today;
  } else if (stage === 'ripe') {
    if (today < floor) { stage = 'dormant'; acc = 0; }
  } else {
    throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `growth.${plot.id}.stage ${stage} is not a known crop stage`);
  }
  if (stage === 'growing' && acc >= ripeAt) { stage = 'ripe'; ripen(engine, state, plot, tx); }
  writePath(state, path, { stage, milli: acc }, tx);
}

/**
 * 节拍钩子：日界一拍，结算刚过去的那一整天。
 * @param {GrowthEngine} engine @param {object} state @param {unknown} tx @param {number} boundaryMinute
 */
export function growthTick(engine, state, tx, boundaryMinute) {
  if (!Object.hasOwn(engine.P, GROWTH)) return;
  const dayStart = boundaryMinute - minutesPerDay(engine);
  for (const code of Object.keys(rule(engine, 'wild')).sort()) {
    for (const plot of plotsOf(engine, state, code)) wildDay(engine, state, plot, dayStart, tx);
  }
  for (const plot of plotsOf(engine, state, String(rule(engine, 'crop').kind))) cropDay(engine, state, plot, dayStart, tx);
}

export const GROWTH_TICK_HOOK = registerCadenceHook('rules/place/regrowth.mjs#growthTick', growthTick);

/**
 * 开局调（rules/place/resource-field.mjs#openStocks 末尾，同一笔事务）：野生单元写再生余数记录；农田开存量账户（零余额）并按开局季节定初始生长进度。
 * @param {GrowthEngine} engine @param {object} state @param {unknown} tx
 */
export function openGrowth(engine, state, tx) {
  for (const code of Object.keys(rule(engine, 'wild')).sort()) {
    for (const plot of plotsOf(engine, state, code)) {
      stockAccount(engine, state, plot);
      writePath(state, engine.P.growth(plot.id), { rem: '0' }, tx);
    }
  }
  const { reserve } = stockTakeRule(engine);
  const now = clockMinute(engine, state);
  const perDay = minutesPerDay(engine);
  for (const plot of plotsOf(engine, state, String(rule(engine, 'crop').kind))) {
    const p = cropParams(engine, plot);
    openAccount(engine, state, plot.id, { kind: plot.stockResource }, reserve, tx);
    const floor = Number(p.activeMinGdd) * MILLI;
    const todayGrowth = growthOn(engine, state, plot.id, now);
    let acc = 0;
    // 开局当天之前连续达到发育下限的天数（世界起点之前没有天数）：这些天已经在发育，当天的日增量等当天结束时由节拍钩子计入。季节未知的田不回溯，从休眠起。
    for (let at = now - perDay; todayGrowth !== null && at >= 0; at -= perDay) {
      const growth = growthOn(engine, state, plot.id, at);
      if (growth === null || milliGdd(p, growth) < floor) break;
      acc += milliGdd(p, growth);
    }
    const stage = todayGrowth !== null && milliGdd(p, todayGrowth) >= floor ? 'growing' : 'dormant';
    writePath(state, engine.P.growth(plot.id), { stage, milli: stage === 'growing' ? acc : 0 }, tx);
    if (stage === 'growing' && acc >= Number(p.maturityGdd) * MILLI) {
      writePath(state, engine.P.growth(plot.id), { stage: 'ripe', milli: acc }, tx);
      ripen(engine, state, plot, tx);
    }
  }
}

/** 本世界里有再生记录的存量单元（地点码点序），只读，供验收与诊断。 @param {GrowthEngine} engine @param {object} state @returns {string[]} */
export function growthUnits(engine, state) {
  if (!Object.hasOwn(engine.P, GROWTH)) return [];
  return matchPaths(engine, state, engine.P.growth(GRAMMAR_TOKENS.wildcard).pattern, {}).map((m) => String(m.keys[0])).sort(cmp);
}
