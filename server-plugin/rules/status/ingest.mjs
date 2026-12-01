// ingest 原语写者（卷二十一 R21-5.1 摄入律、:294 摄入事件；卷六 §4.12 规则 5 消耗记账；李白 2026-11-30 裁定 D2 甲）。
// 吃和喝是同一件事：把一个账户里的若干件货记入消耗去处（rules.health.ingest.sink），发摄入事件（eventVerb），再由摄入律 onConsumed 补需要，三件事在同一事务里。
// 谁吃喝都走这一个写者，玩家与居民同一条规则；吃什么、吃多少由行动者自己的意图定，本文件不替谁决定。
// 能不能吃只问一件事：这件货对这个人有没有供给（rules/body/edible.mjs#supplyOf：可食按材料与食性、可饮按材料组件类），一样都没有即拒；不认任何物品、资源、材料代号。
// 耗时按材料份求和：每份质量 ÷ 该份物态的速率，合计向上取整到分钟（edible.mjs#intakeMinutes），如数推进时钟；一次吃喝不设时长上限。
// 一次吃得下多少受胃里剩的地方限制（stomach.mjs，按体积算，随时间排空），超出即 E-ACT-PRECONDITION；补满后多出的按转存规则算、存不下的不记。
// 落账前先把亏空结算到这一刻（need.mjs#settleNeeds），补的是此刻真实的亏空；结算下来人已经没了，就没有吃喝这回事。
// 先判清醒（awake）再判能力（can），不够即 E-ACT-CAPACITY（同 take、stow）；世界状态上的拒绝是 E-ACT-PRECONDITION；参数不合是 E-EFF-PARAM。解析阶段与写入阶段各核一遍，全过才写。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { txEmit } from '../../kernel/transaction.mjs';
import { fixedUnits8, fixedToNumber8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { awake, can, terminated } from '../body/action-capacity.mjs';
import { supplyOf, intakeMinutes, intakeVolumes } from '../body/edible.mjs';
import { accountsOf, isSpendable, lotSpot, parseAccount, post } from '../economy/ledger.mjs';
import { physicalItemOf } from '../place/stow.mjs';
import { zoneAt } from '../place/zone.mjs';
import { onConsumed } from './intake.mjs';
import { settleNeeds } from './need.mjs';
import { stomachRoom8, fillStomach } from './stomach.mjs';

/** 本文件读的 engine 字段。 @typedef {import('../place/stow.mjs').StowEngine & import('./need.mjs').NeedEngine & import('../body/edible.mjs').IntakeEngine} IngestEngine */

const HEALTH = 'health';
const INGEST = 'ingest';
const POS = 'pos';
const MASS = 'massKg';
const ROUTE = 'route';
const refuse = (/** @type {string} */ why) => new KernelError('E-ACT-PRECONDITION', {}, why);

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
 * ingest 的计划（解析阶段与写入阶段同一份纯读核对，见文件头）：账户须是行动者名下已开、用途可支配、件数够；放在某处的货（落点有值）要人就在那个地点才吃得到。
 * @param {IngestEngine} engine @param {object} state @param {Record<string, unknown>} effect @returns {{subject: string, account: string, item: string, qty: number, massKg: number, minutes: number, volumes: ReadonlyMap<string, bigint>}}
 */
function planIngest(engine, state, effect) {
  if (Object.hasOwn(effect, ROUTE)) throw new KernelError('E-EFF-PARAM', {}, 'ingest.route: not supported yet (no route by mouth is registered), not silently ignored');
  const subject = String(effect.actor);
  const account = String(effect.account);
  const qty = effect.qty;
  if (typeof qty !== 'number' || !Number.isSafeInteger(qty) || qty < 1) throw new KernelError('E-EFF-PARAM', {}, 'ingest.qty must be a positive safe integer');
  const { holder, resource, purpose } = parseAccount(engine, account);
  const rule = ingestRule(engine);
  const up = awake(engine, state, subject);
  if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${subject} is not awake (${up.reason})`);
  for (const cap of rule.capabilities) {
    const c = can(engine, state, subject, cap);
    if (!c.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${subject} cannot do this: ${cap} not enough (${c.reason})`);
  }
  const mine = holder === subject ? accountsOf(engine, state, subject).find((a) => a.account === account) : undefined;
  if (mine === undefined) throw refuse(`${account} is not an open account of ${subject}`);
  if (!isSpendable(engine, purpose)) throw refuse(`${account} is set aside (${purpose}), it cannot be eaten or drunk`);
  if (qty > mine.balance) throw refuse(`${account} holds ${mine.balance}, not ${qty}`);
  const at = lotSpot(engine, state, account);
  if (at !== null) {
    const pos = dimOrNull(engine, state, kindOfEntity(engine, state, subject), subject, POS)?.value;
    const here = pos === null || pos === undefined ? null : zoneAt(engine, state, pos);
    if (here === null || here !== zoneAt(engine, state, at)) throw refuse(`${subject} is not where ${account} was put down`);
  }
  if (!ingestible(engine, state, subject, account)) throw refuse(`${subject} can get nothing from eating or drinking ${resource}`);
  const item = String(physicalItemOf(engine, resource));
  const massKg = piecesKg(engine, state, item, qty);
  const volumes = intakeVolumes(engine, state, item, massKg);
  const liters = [...volumes.values()].reduce((sum, v) => sum + v, 0n);
  const room = stomachRoom8(engine, state, subject, clockMinute(engine, state));
  if (liters > room) throw refuse(`${subject} has room for ${fixedToNumber8(room)} L more, this is ${fixedToNumber8(liters)} L`);
  return { subject, account, item, qty, massKg, minutes: intakeMinutes(engine, state, item, massKg), volumes };
}

/** ingest 的写者（见文件头）。 @param {IngestEngine} engine @param {object} state @param {Record<string, unknown>} effect */
export function ingestWriter(engine, state, effect) {
  return {
    advanceMinutes: planIngest(engine, state, effect).minutes,
    write: (/** @type {unknown} */ tx) => {
      const { subject, account, item, qty, massKg, volumes } = planIngest(engine, state, effect);
      const at = clockMinute(engine, state);
      settleNeeds(engine, state, subject, tx, at);
      if (terminated(engine, state, subject).ok) return;
      const rule = ingestRule(engine);
      const { resource, key } = parseAccount(engine, account);
      post(engine, state, { legs: [{ account, delta: -qty }, { sink: rule.sink, resource, qty }], reason: rule.reason, refs: { holder: subject } }, tx);
      const payload = { subject, item, lot: key, massKg, [ROUTE]: null, cause: rule.reason, at };
      txEmit(tx, { verb: rule.eventVerb, payload, targets: [subject] });
      fillStomach(engine, state, subject, volumes, tx, at);
      onConsumed(engine, state, { payload }, tx);
    },
  };
}

/** ingest 原语写者的登记项（systems.ingest.primitiveWriter；status 域 manifest 收齐）。 */
export const INGEST_WRITER = registerPrimitiveWriter('rules/status/ingest.mjs#ingestWriter', ingestWriter);
