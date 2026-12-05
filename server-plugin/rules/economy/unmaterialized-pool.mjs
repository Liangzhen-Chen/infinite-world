// 未物化储备：第 0 日经开局来源存入，个体实体化时（任何一天）在账户之间划拨，不再新铸。总额不变，守恒由账本 post 保证。
// 一份储备 = (持有地点, rules.economyLedger.unmaterialized.purpose 分区, 资源, 批次键)。按原资源种类存，不折成份额（账本不核跨资源换算）。
// 常住居民的份额按所属模拟单元合存（批次键 residentLot），每人只实体化一次，所以按量划就够。
// 外来者（没有作者住处的新个体）的份额存在世界根，只有一份（批次键 openLot）：第一个领取的人在同一事务里把整份转进只归 TA 的批次键（claimPrefix + id），
// 没用完的就锁在那里。后来的人没有份额：哪怕要的是别的钱种、根名下还有余额，也领不到。认领只看账户，不另存状态。
// 份额不够时走调用方给的来源，能不能铸由账本的生效日窗口判，本文件不看日期。不认任何地点、资源或来历代号。
import { KernelError } from '../../kernel/errors.mjs';
import { ruleValue } from '../load/registry.mjs';
import { unitOfPlace } from '../sim/sim-tiers.mjs';
import { LEDGER, accountsOf, openAccount, post, postMaterialized, qtyOf } from './ledger.mjs';

const UNMATERIALIZED = 'unmaterialized';

/** @typedef {import('./ledger.mjs').LedgerEngine & import('../sim/sim-tiers.mjs').SimEngine & {bake: {placeTree: {byLevel: readonly string[]}, residents: {homeOf: ReadonlyMap<string, string>}}}} PoolEngine */
/** 一份储备：持有地点与批次键。 @typedef {Readonly<{holder: string, key: string}>} Share */

/** rules.economyLedger.unmaterialized。 @param {PoolEngine} engine */
function poolRule(engine) {
  const r = Object(ruleValue(engine.docData, LEDGER, UNMATERIALIZED));
  return { source: String(r.source), purpose: String(r.purpose), reason: String(r.reason), claimReason: String(r.claimReason), residentLot: String(r.residentLot), openLot: String(r.openLot), claimPrefix: String(r.claimPrefix) };
}

/** 份额里的账户（没存过即空）。 @param {PoolEngine} engine @param {object} state @param {Share} share */
function accountsIn(engine, state, share) {
  const { purpose } = poolRule(engine);
  return accountsOf(engine, state, share.holder).filter((a) => a.purpose === purpose && a.key === share.key);
}

/** 世界根（包含树最上一层的地点）。 @param {PoolEngine} engine @returns {string} */
const rootOf = (engine) => engine.bake.placeTree.byLevel[0];

/** 外来者那一份开放储备。 @param {PoolEngine} engine @returns {Share} */
export function newcomerShare(engine) {
  return { holder: rootOf(engine), key: poolRule(engine).openLot };
}

/** 常住居民所属单元的份额；不是手写居民即 null。 @param {PoolEngine} engine @param {object} state @param {string} id @returns {Share | null} */
export function residentShare(engine, state, id) {
  const home = engine.bake.residents.homeOf.get(id);
  return home === undefined ? null : { holder: unitOfPlace(engine, state, home), key: poolRule(engine).residentLot };
}

/**
 * 存入：把各资源的量经开局来源记进一份储备（可多次存，同一份累加）；窗口外由账本拒。量须为正安全整数，空表即什么也不做。
 * @param {PoolEngine} engine @param {object} state @param {Share} share @param {ReadonlyMap<string, number>} amounts @param {unknown} tx
 */
export function depositShare(engine, state, share, amounts, tx) {
  if (amounts.size === 0) return;
  const r = poolRule(engine);
  const open = new Map(accountsIn(engine, state, share).map((a) => [a.resource, a.account]));
  const legs = [...amounts.keys()].sort().flatMap((resource) => {
    const qty = Number(amounts.get(resource));
    const account = open.get(resource) ?? openAccount(engine, state, share.holder, { kind: resource, key: share.key }, r.purpose, tx);
    return [{ source: r.source, resource, qty }, { account, delta: qty }];
  });
  post(engine, state, { legs, reason: r.reason, refs: { holder: share.holder } }, tx);
}

/**
 * 某个新个体能领的份额：常住居民即所属单元的那份；外来者即只归 TA 的那份，还没人认领时当场整份认领（见文件头），已被别人认领即 null。
 * @param {PoolEngine} engine @param {object} state @param {string} beneficiary @param {unknown} tx @returns {Share | null}
 */
export function claimShare(engine, state, beneficiary, tx) {
  const resident = residentShare(engine, state, beneficiary);
  if (resident !== null) return resident;
  const r = poolRule(engine);
  const open = newcomerShare(engine);
  const mine = { holder: open.holder, key: `${r.claimPrefix}${beneficiary}` };
  if (accountsIn(engine, state, mine).length > 0) return mine;
  const left = accountsIn(engine, state, open).filter((a) => a.balance > 0n);
  if (left.length === 0) return null;
  const legs = left.flatMap((a) => [
    { account: a.account, delta: -a.balance },
    { account: openAccount(engine, state, mine.holder, { kind: a.resource, key: mine.key }, r.purpose, tx), delta: a.balance },
  ]);
  post(engine, state, { legs, reason: r.claimReason, refs: { holder: beneficiary } }, tx);
  return mine;
}

/**
 * 发放一笔：份额里这种资源够这一整笔，就经 postMaterialized 从份额划到目标账户（兑现份额，不算转让）；没有份额或不够，就走 source 入账（窗口外由账本拒，整笔回滚）。
 * @param {PoolEngine} engine @param {object} state @param {Share | null} share
 * @param {{account: string, resource: string, qty: unknown, lot?: object, source: unknown, reason: string, refs: Record<string, unknown>}} g @param {unknown} tx
 */
export function grantFromShare(engine, state, share, g, tx) {
  const qty = qtyOf(g.qty);
  if (qty === null || qty <= 0n) throw new KernelError('E-EFF-PARAM', {}, 'grantFromShare: qty must be a positive integer');
  const held = share === null ? undefined : accountsIn(engine, state, share).find((a) => a.resource === g.resource && a.balance >= qty);
  const to = { account: g.account, delta: qty, ...(g.lot === undefined ? {} : { lot: g.lot }) };
  const { reason, refs } = g;
  if (held === undefined) post(engine, state, { legs: [{ source: g.source, resource: g.resource, qty }, to], reason, refs }, tx);
  else postMaterialized(engine, state, { legs: [{ account: held.account, delta: -qty }, to], reason, refs }, tx);
}
