// ingest 与 ingest.stock 原语写者。ingest.stock：人在取用点上（井边的提水绳算设施自带，河边直接喝），不用容器，直接吃喝存量单元里的东西（ALIVE-1，李白 12-01 批 C1 甲案）：
// 取出与消耗记在同一笔（来源取水、去处消耗），不经账户；胃容量、耗时、先结算再补需要，与 ingest 同一段代码。
// ingest 原语写者（卷二十一 R21-5.1 摄入律、:294 摄入事件；卷六 §4.12 规则 5 消耗记账；李白 2026-11-30 裁定 D2 甲）。
// 吃和喝是同一件事：把一个账户里的若干件货记入消耗去处（rules.health.ingest.sink），发摄入事件（eventVerb），再由摄入律 onConsumed 补需要，三件事在同一事务里。
// 谁吃喝都走这一个写者，玩家与居民同一条规则；吃什么、吃多少由行动者自己的意图定，本文件不替谁决定。
// 能不能吃只问一件事：这件货对这个人有没有供给（rules/body/edible.mjs#supplyOf：可食按材料与食性、可饮按材料组件类），一样都没有即拒；不认任何物品、资源、材料代号。
// 耗时按材料份求和：每份质量 ÷ 该份物态的速率，合计向上取整到分钟（edible.mjs#intakeMinutes），如数推进时钟；一次吃喝不设时长上限。
// 一次吃得下多少受胃里剩的地方限制（stomach.mjs，按体积算，随时间排空），超出即 E-ACT-PRECONDITION；补满后多出的按转存规则算、存不下的不记。
// 落账前先把亏空结算到这一刻（need.mjs#settleNeeds），补的是此刻真实的亏空；结算下来人已经没了，就没有吃喝这回事。
// 开工先判清醒（awake）再判能力（can），不够即 E-ACT-CAPACITY（同 take、stow）；世界状态上的拒绝是 E-ACT-PRECONDITION；参数不合是 E-EFF-PARAM。解析阶段与写入阶段各核一遍，全过才写。
// 开工准入与到期结算由内核明说（ctx.phase，kernel/transaction.mjs#PHASE）：到期只按此刻实有的吃喝，并交回事实 {qty 实际吃喝的件数, asked 原本要的件数}，随成功回包带给玩家。
// 吃喝到一半人做不下去了由内核打断（ingestInterrupted、ingestStockInterrupted；李白 12-13 裁 A，总纲 2.5 按实结算）：已经吃喝下去的整件照实落账——
//   件数 = ⌊原本要的件数 × 已过分钟 ÷ 原定分钟⌋（load/primitive-writers.mjs#wholeDone），再按此刻伸手拿得到（那里还剩）的算，与到期结算同一份计划、同一个写法，事实同样是 {qty, asked}；
//   一件都没吃完、东西已经不在的什么也不动。先结算亏空到这一刻的规矩不变：结算下来人已经没了，就没有吃喝这回事（也不交回事实）。
import { KernelError } from '../../kernel/errors.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { PHASE, txEmit } from '../../kernel/transaction.mjs';
import { fixedUnits8, fixedDivide8, fixedToNumber8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { possible, registerInterruptWriter, registerPrimitiveWriter, wholeDone } from '../load/primitive-writers.mjs';
import { awake, can, terminated } from '../body/action-capacity.mjs';
import { bodyOf } from '../body/body.mjs';
import { onItem, supplyOf, intakeMinutes, intakeVolumes } from '../body/edible.mjs';
import { accountsOf, drawAcross, isLoose, isSpendable, lotSpot, parseAccount, physicalItemOf, post, postStockTake, stockTakeRule, countNumber, qtyOf, factQty, minQty } from '../economy/ledger.mjs';
import { inReach, withinReach, mayTakeFrom } from '../place/reach.mjs';
import { sourceHere } from '../place/resource-field.mjs';
import { onConsumed } from './intake.mjs';
import { judgeNeeds, needCourses, settleNeeds } from './need.mjs';
import { stomachRoom8, fillStomach } from './stomach.mjs';

/** 本文件读的 engine 字段。 @typedef {import('../place/stow.mjs').StowEngine & import('./need.mjs').NeedEngine & import('../body/edible.mjs').IntakeEngine} IngestEngine */

const HEALTH = 'health';
const INGEST = 'ingest';
const MASS = 'massKg';
const ROUTE = 'route';
/** 拒收（E-ACT-PRECONDITION）：why 给开发者看；facts 是给玩家看的客观事实（reason 代号与数，PLAY1 李白 12-02 全甲），经 errors.mjs#factsOf 回到回包。 */
const refuse = (/** @type {string} */ why, /** @type {Record<string, string | number>} */ facts = {}) => new KernelError('E-ACT-PRECONDITION', facts, why);

/** rules.health.ingest。 @param {IngestEngine} engine @returns {{capabilities: string[], sink: string, reason: string, eventVerb: string}} */
const ingestRule = (engine) => Object(ruleValue(engine.docData, HEALTH, INGEST));

/** n 件物品的质量（千克，10⁸ 定点）。 @param {IngestEngine} engine @param {object} state @param {string} item @param {number} n @returns {number} */
function piecesKg(engine, state, item, n) {
  const one = fixedUnits8(Number(dim(engine, state, kindOfEntity(engine, state, item), item, MASS).value));
  return fixedToNumber8(one * BigInt(n));
}

/**
 * 这个账户里的货对这个人有没有供给（ingest 写者与菜单候选筛选 account.ingestible 同用这一处）；不是实物即没有。
 * @param {IngestEngine} engine @param {object} state @param {string} subject @param {string} account @returns {boolean}
 */
export function ingestible(engine, state, subject, account) {
  const item = physicalItemOf(engine, parseAccount(engine, account).resource);
  return item !== null && supplyOf(engine, state, subject, item, piecesKg(engine, state, item, 1)).size > 0;
}

/**
 * 这一口实际吃喝几件（两种吃喝的数量只在这一处定，开工与到期重核同用）：开工须够要的件数，不够为 null；
 * 到期结算时间已经花了，按此刻实有的吃喝（要的与实有里小的那个），一件也没有才是 null。null 由调用方按各自的拒因拒。
 * @param {bigint} asked 要的件数 @param {bigint} have 此刻实有的件数 @param {boolean} settling 到期结算 @returns {bigint | null}
 */
const servable = (asked, have, settling) => (settling ? (have < 1n ? null : minQty(asked, have)) : (asked > have ? null : asked));

/**
 * 吃喝点名的这批货连同够得着的同一份：点名的那一户在前，再加同一持有人、同种、同用途的散货批次里此刻同样伸手拿得到的另一户
 * （拿不拿得到只问 place/reach.mjs#inReach，与做工取料同一处判：持有人是本人即随身的与脚下放着的；是别人即同放在这一处的）。
 * 身上剩半口、脚下还有半口，合起来就是一口；不跨持有人（不替人动家人、家户的货）。只读；吃喝的计划与居民掂量吃几件同读这一处。
 * @param {IngestEngine} engine @param {object} state @param {string} subject @param {string} account @returns {Array<{account: string, balance: bigint}>}
 */
function pileOf(engine, state, subject, account) {
  const { holder, resource, purpose } = parseAccount(engine, account);
  const lots = accountsOf(engine, state, holder).filter((a) => a.resource === resource && a.purpose === purpose && a.balance > 0n);
  return [...lots.filter((a) => a.account === account), ...lots.filter((a) => a.account !== account && isLoose(engine, a.account) && inReach(engine, state, subject, a.account))].map((a) => ({ account: a.account, balance: a.balance }));
}

/**
 * ingest 的计划（解析阶段与写入阶段同一份纯读核对，见文件头）：账户须是行动者名下已开的，或是放在同一地点、行动者有权拿的别人的（reach.mjs#mayTakeFrom；别人随身带的不行），用途可支配、件数够；放在某处的货（落点有值）要人就在那个地点才吃得到。
 * 件数按点名的这一户连同够得着的同一份合计（pileOf），先扣点名的那一户、不够再扣另一户（账本的 drawAcross）。
 * 开工（settling 为否）：要的件数须不超过这一份的合计，点名的那一户须在手边。到期结算（settling 为真）：时间已经花了，按此刻仍伸手拿得到的实有件数吃喝——
 * 中途被人拿走一部分，就吃到剩下的（质量、体积、补多少都按实际吃下的件数算），一件也拿不到了才拒；点名的那一户腾空了不要紧，同一份里别的批次照样算。
 * @param {IngestEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {boolean} [settling] 到期结算（开工准入不给）
 * @returns {{subject: string, account: string, item: string, qty: number, asked: number, draws: Array<{account: string, qty: bigint}>, massKg: number, minutes: number, volumes: ReadonlyMap<string, bigint>}}
 */
function planIngest(engine, state, effect, settling = false) {
  if (Object.hasOwn(effect, ROUTE)) throw new KernelError('E-EFF-PARAM', {}, 'ingest.route: not supported yet (no route by mouth is registered), not silently ignored');
  const subject = String(effect.actor);
  const account = String(effect.account);
  const asked = qtyOf(effect.qty);
  if (asked === null || asked < 1n) throw new KernelError('E-EFF-PARAM', {}, 'ingest.qty must be a positive integer');
  const { holder, resource, purpose } = parseAccount(engine, account);
  if (!settling) checkAble(engine, state, subject);
  const mine = holder === subject || withinReach(engine, state, subject, account) ? accountsOf(engine, state, holder).find((a) => a.account === account) : undefined;
  if (mine === undefined && !settling) throw refuse(`${account} is neither an open account of ${subject} nor lying within reach`, { reason: 'why_not_within_reach' });
  // 别人名下放着的货：同一物权判断（reach.mjs#mayTakeFrom，与拿起、菜单候选同一处）；吃喝也不是进邻居家顺手吃光的理由。
  if (holder !== subject && !mayTakeFrom(engine, state, subject, holder)) throw refuse(`${account} belongs to ${holder}, ${subject} has no standing to eat or drink it`, { reason: 'why_not_yours' });
  if (!isSpendable(engine, purpose)) throw refuse(`${account} is set aside (${purpose}), it cannot be eaten or drunk`, { reason: 'why_set_aside' });
  // 到期结算只数此刻伸手拿得到的（点名的那一户也一样：已经不在手边的不算）。
  const pile = pileOf(engine, state, subject, account).filter((a) => !settling || inReach(engine, state, subject, a.account));
  const have = pile.reduce((sum, a) => sum + a.balance, 0n);
  const taken = servable(asked, have, settling);
  if (taken === null) throw refuse(`${account} and what lies with it hold ${have}, not ${asked}`, { reason: 'why_not_enough', have: factQty(have), want: factQty(asked) });
  const qty = countNumber(taken);
  if (!settling && lotSpot(engine, state, account) !== null && !withinReach(engine, state, subject, account)) throw refuse(`${subject} is not where ${account} was put down`, { reason: 'why_not_same_place' });
  if (!ingestible(engine, state, subject, account)) throw refuse(`${subject} can get nothing from eating or drinking ${resource}`, { reason: 'why_nothing_to_gain' });
  const item = String(physicalItemOf(engine, resource));
  return { subject, account, item, qty, asked: countNumber(asked), draws: drawAcross(pile, taken), ...portion(engine, state, subject, item, qty) };
}

/**
 * 一件 item 对主体这个物种的供给（需要条目 → 10⁸ 定点）；同 supplyOf，按它的依赖（物种、物品、材料）缓存。
 * @param {IngestEngine} engine @param {object} state @param {string} subject @param {string} item @returns {ReadonlyMap<string, bigint>}
 */
function pieceSupply8(engine, state, subject, item) {
  const { speciesId } = bodyOf(engine, state, subject);
  return onItem(engine, state, item, [PIECE_MEMO, speciesId], [speciesId], () => new Map([...supplyOf(engine, state, subject, item, piecesKg(engine, state, item, 1))].map(([need, q]) => [need, fixedUnits8(q)])));
}
const PIECE_MEMO = 'rules/status/ingest.mjs#pieceSupply8';

/**
 * 一件 item 能减这条需要多少严重度（10⁸）；没有供给为 0。
 * @param {IngestEngine} engine @param {object} state @param {string} subject @param {string} item @param {import('./need.mjs').NeedCourse} course @returns {bigint}
 */
export function pieceRelief(engine, state, subject, item, course) {
  const each = pieceSupply8(engine, state, subject, item).get(course.row.id);
  return each === undefined ? 0n : fixedDivide8(each, course.r);
}

/**
 * 吃喝 item 去补某一条需要，吃几件、要几分钟、严重度能减多少（10⁸）：身体整件吸收得了的（course.takes，向下取整，不吃进去白费）、胃装得下、现有的，取最少的件数；一件也不行、写者会拒都为 null。
 * plan 是写者用的那份核对（ingest 或 ingest.stock），所以说得出就做得成。只读。
 * @param {IngestEngine} engine @param {object} state @param {string} subject @param {{item: string, have: () => number | bigint, plan: (qty: number) => {minutes: number}, effect: (qty: number) => Record<string, unknown>}} what
 * @param {import('./need.mjs').NeedCourse} course @returns {Readonly<{effect: Record<string, unknown>, minutes: number, relief: bigint}> | null}
 */
function servingFor(engine, state, subject, what, course) {
  const piece = pieceRelief(engine, state, subject, what.item, course);
  if (piece <= 0n) return null;
  const have = what.have();
  if (have < 1) return null;
  const volume = [...intakeVolumes(engine, state, what.item, piecesKg(engine, state, what.item, 1)).values()].reduce((sum, v) => sum + v, 0n);
  const fits = volume > 0n ? stomachRoom8(engine, state, subject, clockMinute(engine, state)) / volume : BigInt(have);
  const qty = Number([course.takes / piece, fits, BigInt(have)].reduce((x, y) => (y < x ? y : x)));
  if (qty < 1) return null;
  try {
    const { minutes } = what.plan(qty);
    return Object.freeze({ effect: what.effect(qty), minutes, relief: piece * BigInt(qty) });
  } catch (e) {
    if (e instanceof KernelError && REFUSALS.includes(e.code)) return null;
    throw e;
  }
}

/**
 * 打算去别处吃喝 item 时的估计（东西够不够到了才知道）：此刻身体收得了、胃装得下的几件，要几分钟、减多少；一件也不行为 null。只读。
 * @param {IngestEngine} engine @param {object} state @param {string} subject @param {string} item @param {import('./need.mjs').NeedCourse} course
 */
export function mealAhead(engine, state, subject, item, course) {
  return servingFor(engine, state, subject, { item, have: () => Number.MAX_SAFE_INTEGER, effect: () => ({}), plan: (qty) => ({ minutes: intakeMinutes(engine, state, item, piecesKg(engine, state, item, qty)) }) }, course);
}

/** 吃喝这批货去补某一条需要（见 servingFor）。 @param {IngestEngine} engine @param {object} state @param {string} subject @param {string} account @param {import('./need.mjs').NeedCourse} course */
export function ingestFor(engine, state, subject, account, course) {
  const { holder, resource } = parseAccount(engine, account);
  const item = physicalItemOf(engine, resource);
  if (item === null) return null;
  const have = () => pileOf(engine, state, subject, account).reduce((sum, a) => sum + a.balance, 0n);
  const effect = (/** @type {number} */ qty) => ({ op: 'ingest', actor: subject, account, qty });
  return servingFor(engine, state, subject, { item, have, effect, plan: (qty) => planIngest(engine, state, effect(qty)) }, course);
}

/** 在取用点上就地吃喝这种存量去补某一条需要（见 servingFor）；人不在那儿、枯了为 null。 @param {IngestEngine} engine @param {object} state @param {string} subject @param {string} place @param {{stock: string, product: string}} d @param {import('./need.mjs').NeedCourse} course */
export function ingestStockFor(engine, state, subject, place, d, course) {
  const item = physicalItemOf(engine, d.product);
  if (item === null) return null;
  const effect = (/** @type {number} */ qty) => ({ op: 'ingest.stock', actor: subject, place, stock: d.stock, qty });
  // 就地吃喝按那里真实剩下的件数定量（不够一满口就吃剩下的）；人不在那儿、取不出即没有。
  const have = () => {
    try { return sourceHere(engine, state, subject, place, d.stock).available; } catch (e) {
      if (e instanceof KernelError && REFUSALS.includes(e.code)) return 0n;
      throw e;
    }
  };
  return servingFor(engine, state, subject, { item, have, effect, plan: (qty) => planIngestStock(engine, state, effect(qty)) }, course);
}
const REFUSALS = Object.freeze(['E-ACT-PRECONDITION', 'E-ACT-CAPACITY']);

/** 主体这会儿能不能自己吃喝：清醒，并有 rules.health.ingest 要的能力；不行即 E-ACT-CAPACITY。 @param {IngestEngine} engine @param {object} state @param {string} subject */
function checkAble(engine, state, subject) {
  const up = awake(engine, state, subject);
  if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${subject} is not awake (${up.reason})`);
  for (const cap of ingestRule(engine).capabilities) {
    const c = can(engine, state, subject, cap);
    if (!c.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${subject} cannot do this: ${cap} not enough (${c.reason})`);
  }
}

/**
 * qty 件 item 的质量、耗时与体积；胃装不下即 E-ACT-PRECONDITION。两种吃喝同用。
 * @param {IngestEngine} engine @param {object} state @param {string} subject @param {string} item @param {number} qty
 */
function portion(engine, state, subject, item, qty) {
  const massKg = piecesKg(engine, state, item, qty);
  const volumes = intakeVolumes(engine, state, item, massKg);
  const liters = [...volumes.values()].reduce((sum, v) => sum + v, 0n);
  const room = stomachRoom8(engine, state, subject, clockMinute(engine, state));
  if (liters > room) throw refuse(`${subject} has room for ${fixedToNumber8(room)} L more, this is ${fixedToNumber8(liters)} L`, { reason: 'why_stomach_full', room_l: fixedToNumber8(room), want_l: fixedToNumber8(liters) });
  return { massKg, minutes: intakeMinutes(engine, state, item, massKg), volumes };
}

/**
 * ingest.stock 的计划：人就在取用点上（resource-field.mjs#sourceHere），那里够这么多件，对这个人有供给，胃装得下。解析与写入各核一遍。
 * 件数同 ingest 一条规则（servable）：开工须够要的件数；到期结算按那里此刻实剩的喝（中途被别人打走一些，就喝到剩下的），一件不剩才拒。
 * @param {IngestEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {boolean} [settling] 到期结算（开工准入不给）
 */
function planIngestStock(engine, state, effect, settling = false) {
  const subject = String(effect.actor);
  const asked = qtyOf(effect.qty);
  if (asked === null || asked < 1n) throw new KernelError('E-EFF-PARAM', {}, 'ingest.stock.qty must be a positive integer');
  if (!settling) checkAble(engine, state, subject);
  const source = sourceHere(engine, state, subject, String(effect.place), String(effect.stock));
  const item = physicalItemOf(engine, source.product);
  if (item === null || supplyOf(engine, state, subject, item, piecesKg(engine, state, item, 1)).size === 0) throw refuse(`${subject} can get nothing from eating or drinking ${source.product}`, { reason: 'why_nothing_to_gain' });
  const taken = servable(asked, source.available, settling);
  if (taken === null) throw refuse(`${source.unit} has ${source.available} left, not ${asked}`, { reason: 'why_source_short', have: factQty(source.available), want: factQty(asked) });
  const qty = countNumber(taken);
  return { subject, item, qty, asked: countNumber(asked), source, ...portion(engine, state, subject, item, qty) };
}

/**
 * 真正吃下去：先结算亏空到此刻（这一步不判死；人早已没了就没有这回事），再由 settleAccounts 记账，发摄入事件、占胃、补需要，最后才判死。两个写者同用。
 * 摄入事件记实际吃喝的件数 qty 与原请求的件数 asked（词表 verb_consume 的 payloadShape 同步登记；到期少吃少喝时 qty < asked），质量 massKg 按实际的件数算，与账本扣的数一致。
 * 这两个数另由写者作为结算事实交回内核，随成功回包带给玩家（kernel/transaction.mjs#settleActivity）。返回吃没吃下去（开头人已经没了即否；吃下去之后才死的仍是吃了）。
 * @param {IngestEngine} engine @param {object} state @param {{subject: string, item: string, qty: number, asked: number, massKg: number, volumes: ReadonlyMap<string, bigint>, lot: string | null}} meal
 * @param {() => void} settleAccounts @param {unknown} tx @returns {boolean}
 */
function swallow(engine, state, meal, settleAccounts, tx) {
  const { subject, item, qty, asked, massKg, volumes, lot } = meal;
  const rule = ingestRule(engine);
  const at = clockMinute(engine, state);
  // 物理因果（李白 12-13 R4）：亏空先结算到这一刻，这一步不判死；吃下去的生效之后再按此刻实有的严重度判（need.mjs#judgeNeeds，与整拍路径同一处判死）——
  // 卡在致死线上的人把水喝完，口渴压回线下就活；吃的东西不解那条亏空的照死（东西是吃下去了的）。
  settleNeeds(engine, state, subject, tx, at, false);
  if (terminated(engine, state, subject).ok) return false;
  settleAccounts();
  const payload = { subject, item, lot, massKg, qty, asked, [ROUTE]: null, cause: rule.reason, at };
  txEmit(tx, { verb: rule.eventVerb, payload, targets: [subject] });
  fillStomach(engine, state, subject, volumes, tx, at);
  onConsumed(engine, state, { payload }, tx);
  judgeNeeds(engine, state, subject, tx);
  return true;
}

/**
 * 把一份 ingest 计划落账（到期结算与打断时的整件结算同用）：从这一份里扣货入消耗去处并吃下去；asked 是摄入事件与事实里「原本要的件数」。返回吃没吃下去。
 * @param {IngestEngine} engine @param {object} state @param {ReturnType<typeof planIngest>} plan @param {number} asked @param {unknown} tx @returns {boolean}
 */
function eat(engine, state, plan, asked, tx) {
  const { subject, account, item, qty, draws, massKg, volumes } = plan;
  const rule = ingestRule(engine);
  const { resource, key } = parseAccount(engine, account);
  return swallow(engine, state, { subject, item, qty, asked, massKg, volumes, lot: key }, () => {
    post(engine, state, { legs: [...draws.map((d) => ({ account: d.account, delta: -d.qty })), { sink: rule.sink, resource, qty }], reason: rule.reason, refs: { holder: subject } }, tx);
  }, tx);
}

/**
 * 把一份 ingest.stock 计划落账（到期结算与打断时的整件结算同用）：取出与消耗同一笔，不经账户。返回吃没吃下去。
 * @param {IngestEngine} engine @param {object} state @param {ReturnType<typeof planIngestStock>} plan @param {number} asked @param {unknown} tx @returns {boolean}
 */
function eatAtSource(engine, state, plan, asked, tx) {
  const { subject, item, qty, source, massKg, volumes } = plan;
  return swallow(engine, state, { subject, item, qty, asked, massKg, volumes, lot: null }, () => {
    postStockTake(engine, state, { unit: source.unit, stockResource: source.stockResource, product: source.product, qty, holder: subject, reason: stockTakeRule(engine).reason, useUp: ingestRule(engine).sink }, tx);
  }, tx);
}

/**
 * ingest 的打断写者（见文件头）：已经吃喝下去的整件照实落账，交回事实 {qty, asked}；一件都没吃完、货已不在手边即没有要落的账。
 * @param {IngestEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {{elapsed: number, planned: number}} ctx
 * @returns {((tx: unknown) => (Record<string, number> | undefined)) | undefined}
 */
export function ingestInterrupted(engine, state, effect, ctx) {
  const asked = countNumber(qtyOf(effect.qty) ?? 0n);
  const done = wholeDone(asked, ctx);
  if (done < 1) return undefined;
  const plan = possible(() => planIngest(engine, state, { ...effect, qty: done }, true));
  if (plan === null) return undefined;
  return (tx) => (eat(engine, state, plan, asked, tx) ? { qty: plan.qty, asked } : undefined);
}

/**
 * ingest.stock 的打断写者（见文件头）：已经喝下去的整件照实落账，交回事实 {qty, asked}；一件都没喝完、那里已经空了、人已不在取用点上即没有要落的账。
 * @param {IngestEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {{elapsed: number, planned: number}} ctx
 * @returns {((tx: unknown) => (Record<string, number> | undefined)) | undefined}
 */
export function ingestStockInterrupted(engine, state, effect, ctx) {
  const asked = countNumber(qtyOf(effect.qty) ?? 0n);
  const done = wholeDone(asked, ctx);
  if (done < 1) return undefined;
  const plan = possible(() => planIngestStock(engine, state, { ...effect, qty: done }, true));
  if (plan === null) return undefined;
  return (tx) => (eatAtSource(engine, state, plan, asked, tx) ? { qty: plan.qty, asked } : undefined);
}

/**
 * 开工那一刻已越过致死线的人（李白 12-13 R7）：两拍之间赶路、做工、取用途中越线不打断，要到下一个整拍（health.json#tickMinutes）才判死；
 * 这时点吃喝，开工先把亏空结算到此刻并判死（need.mjs#settleNeeds，与入睡前同一处结算），人没了这件事就不开始（kernel/transaction.mjs#startActivity：
 * 开始时的写入里行动者没了即不再开始、不试写到期落账），吃喝的东西一件不动——死人喝一口不复活。玩家与居民同一个写者、同一条路。
 * 没过线的不另写（交回空对象，不带 begin），喝完那一刻恰把亏空压回线下照旧活（swallow：结算不判死、吃下去之后再判）。
 * @param {IngestEngine} engine @param {object} state @param {string} subject @returns {{begin?: (tx: unknown) => void}}
 */
function judgedAtStart(engine, state, subject) {
  const at = clockMinute(engine, state);
  if (!needCourses(engine, state, subject, at).some((c) => c.row.lethal8 !== null && c.s >= c.row.lethal8)) return {};
  return { begin: (/** @type {unknown} */ tx) => settleNeeds(engine, state, subject, tx, at, true) };
}

/** ingest 的写者（见文件头）。 @param {IngestEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {{phase: string}} ctx */
export function ingestWriter(engine, state, effect, ctx) {
  const settling = ctx.phase === PHASE.settle;
  const now = planIngest(engine, state, effect, settling);
  return {
    advanceMinutes: now.minutes,
    ...(settling ? {} : judgedAtStart(engine, state, now.subject)),
    write: (/** @type {unknown} */ tx) => {
      const plan = planIngest(engine, state, effect, settling);
      eat(engine, state, plan, plan.asked, tx);
      return { qty: plan.qty, asked: plan.asked };
    },
  };
}

/** ingest.stock 的写者（见文件头）：取出与消耗同一笔，不经账户。 @param {IngestEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {{phase: string}} ctx */
export function ingestStockWriter(engine, state, effect, ctx) {
  const settling = ctx.phase === PHASE.settle;
  const now = planIngestStock(engine, state, effect, settling);
  return {
    advanceMinutes: now.minutes,
    ...(settling ? {} : judgedAtStart(engine, state, now.subject)),
    write: (/** @type {unknown} */ tx) => {
      const plan = planIngestStock(engine, state, effect, settling);
      eatAtSource(engine, state, plan, plan.asked, tx);
      return { qty: plan.qty, asked: plan.asked };
    },
  };
}

/** ingest.stock 原语写者的登记项（systems.ingestStock.primitiveWriter；status 域 manifest 收齐）。 */
export const INGEST_STOCK_WRITER = registerPrimitiveWriter('rules/status/ingest.mjs#ingestStockWriter', ingestStockWriter);
/** ingest 原语写者的登记项（systems.ingest.primitiveWriter；status 域 manifest 收齐）。 */
export const INGEST_WRITER = registerPrimitiveWriter('rules/status/ingest.mjs#ingestWriter', ingestWriter);
/** ingest、ingest.stock 打断写者的登记项（systems.ingest、systems.ingestStock 的 interruptWriter；status 域 manifest 收齐）。 */
export const INGEST_INTERRUPTED = registerInterruptWriter('rules/status/ingest.mjs#ingestInterrupted', ingestInterrupted);
export const INGEST_STOCK_INTERRUPTED = registerInterruptWriter('rules/status/ingest.mjs#ingestStockInterrupted', ingestStockInterrupted);
