// 开局随身钱经账本真实入账（S2-L 草案 §5；卷四 G-5 出身给予经账本；卷六 §4.22 规则 3 开局 src_genesis 只在第 0 日）。
// create 原语建 person 行后，在同一事务里经 engine.lifecycle.instantiate 按 state-owners systems.endow.instantiate 路由到这里（sortKey 排在 body 域建档补全之后）：
// 读新个体出身维度（沿模板继承）所指出身条目的起始钱枚数与钱种，开户后以一笔 post 入账：先从 TA 的未物化储备份额划拨，没有份额才走来源（unmaterialized-pool.mjs）。被拒（窗口外、代号未登记）即整笔回滚，选来历如实被拒。
// 参数全在 rules.economyLedger.endowment（来源、用途、事由、所读字段名）；不按来历 id 分支，凡带非零起始钱的出身条目同一路。
import { KernelError } from '../../kernel/errors.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { ruleValue } from '../load/registry.mjs';
import { headerOf } from '../body/body-plan.mjs';
import { registerInstantiator } from '../lifecycle/terminate.mjs';
import { LEDGER, openAccount, accountsOf, lotFor, vocabEntry } from './ledger.mjs';
import { claimShare, grantFromShare } from './unmaterialized-pool.mjs';
import { governorOf } from '../polity/govern.mjs';
import { lifeStageOf } from '../body/body.mjs';

const ENDOWMENT = 'endowment';
const CAPPED_DIRECT = 'E-LEDGER-CAPPED-DIRECT';
// 没有储备份额、又在窗口外的去处（主会话 Q10 甲：第 0 日后出生的个体，起始钱改由亲属 transfer，等家户与出生卡）。
const UNBUILT_LATER_BIRTH = '卷十八家户卡与出生卡（第 0 日之后出生的个体起始钱由亲属 transfer）';

/**
 * 手写居民的开局铜钱（rules.economyLedger.residentMoney；李白 12-02 裁定 Q2）：按住处所归组织的种类与驻地是否临通航水体取枚数，钱种取该组织公库开局钱种。没有住处、组织不在表里、公库没有钱种即 null。只读。
 * @param {import('./ledger.mjs').LedgerEngine} engine @param {import('./ledger.mjs').LedgerState} state @param {string} personId @returns {{origin: null, coin: string, n: number} | null}
 */
function homeMoneyOf(engine, state, personId) {
  const rule = Object(ruleValue(engine.docData, LEDGER, 'residentMoney'));
  const home = dimOrNull(engine, state, kindOfEntity(engine, state, personId), personId, 'homePlace')?.value;
  const org = typeof home === 'string' ? governorOf(Object(engine), state, home)?.org : undefined;
  if (org === undefined) return null;
  const orgKind = kindOfEntity(engine, state, org);
  const byKind = Object(rule.byOrgKind)[String(dim(engine, state, orgKind, org, 'orgKind').value)];
  if (byKind === undefined) return null;
  const seat = dimOrNull(engine, state, orgKind, org, 'seat')?.value;
  const water = typeof seat === 'string' ? dimOrNull(engine, state, kindOfEntity(engine, state, seat), seat, 'waterAccess')?.value : undefined;
  const funds = Object(dim(engine, state, orgKind, org, rule.fundsDimension).value);
  const coin = Object.keys(funds).sort().find((resource) => funds[resource] > 0);
  const n = Array.isArray(water) && water.includes(rule.waterAccess) ? rule.waterAccessCount : byKind;
  return coin === undefined ? null : { origin: null, coin, n: Number(n) };
}

/**
 * 一个人的出身起始钱 {origin 出身条目, coin 钱种, n 枚数}：出身维度读不到或显式为空（卷四 :226 没有出身类别）、出身条目没写起始钱或为 0，即 null。只读。
 * 发放（endowFromOrigin）与开局储备（gen/opening-reserve.mjs）同读这一处。
 * @param {import('./ledger.mjs').LedgerEngine} engine @param {import('./ledger.mjs').LedgerState} state @param {string} personId @returns {{origin: string | null, coin: string, n: number} | null}
 */
export function startingMoneyOf(engine, state, personId) {
  const e = Object(ruleValue(engine.docData, LEDGER, ENDOWMENT));
  const kind = kindOfEntity(engine, state, personId);
  const family = headerOf(engine, kind, e.originDimension).vocab;
  if (typeof family !== 'string') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${kind}.${e.originDimension}: header must declare a ref vocab family`);
  const fact = dimOrNull(engine, state, kind, personId, e.originDimension);
  if (fact === null || fact.value === null) return homeMoneyOf(engine, state, personId);
  const origin = String(fact.value);
  const entries = Object(Object(Object(Object(engine.vocab).families)[family]).entries);
  const ent = Object(Object.hasOwn(entries, origin) ? entries[origin] : undefined);
  const n = ent[e.moneyField];
  return n === undefined || n === 0 ? null : { origin, coin: String(ent[e.coinField]), n: Number(n) };
}

/**
 * 出身起始钱入账（systems.endow.instantiate 的处理函数；签名同建档实例化 handler(engine, state, entityId, tx)）：
 * 没有起始钱（startingMoneyOf 为 null）或手写居民未成年即不入钱账；否则开 (个体, endowment.purpose, 钱种, 新批次) 账户，
 * 先从个体的未物化储备份额划拨，没有份额或不够才从 endowment.source 入账；事由 endowment.reason，refs 带出身条目与个体。
 * 限额通道被拒（第 0 日后）原码照抛，消息写明等家户与出生卡（主会话 Q10 甲）。
 * @param {import('./unmaterialized-pool.mjs').PoolEngine} engine @param {import('./ledger.mjs').LedgerState} state @param {string} personId @param {unknown} tx
 */
export function endowFromOrigin(engine, state, personId, tx) {
  const e = Object(ruleValue(engine.docData, LEDGER, ENDOWMENT));
  const money = startingMoneyOf(engine, state, personId);
  // 居民铜钱只给成年人（储备按人头上界预存，余量留在储备里）。不发钱的人照样认领元核（排在起始钱之后；常住居民的份额里本就没有）。
  if (money === null || (money.origin === null && Object(vocabEntry(engine, 'life_stage', lifeStageOf(Object(engine), state, personId))).adult !== true)) { grantCore(engine, state, personId, tx); return; }
  const { origin, coin, n } = money;
  const share = claimShare(engine, state, personId, tx);
  // 起始钱记进本人随身的那一批（账本的唯一入账点；第 0 日起同种散货就只一批）。
  const account = lotFor(engine, state, { holder: personId, resource: coin, purpose: e.purpose, spot: null }, tx).account;
  try {
    grantFromShare(engine, state, share, { account, resource: coin, qty: n, source: e.source, reason: e.reason, refs: origin === null ? { holder: personId } : { origin, holder: personId } }, tx);
  } catch (err) {
    if (err instanceof KernelError && err.code === CAPPED_DIRECT) throw new KernelError(CAPPED_DIRECT, {}, `${err.message}; starting money of ${personId} (${origin}) waits for ${UNBUILT_LATER_BIRTH}`);
    throw err;
  }
  grantCore(engine, state, personId, tx);
}

/**
 * 认领长生元核：TA 领到的未物化份额里有元核即整份划给 TA（只有第一个认领开放储备的外来者那份里有）；常住居民的份额里没有。
 * @param {import('./unmaterialized-pool.mjs').PoolEngine} engine @param {import('./ledger.mjs').LedgerState} state @param {string} personId @param {unknown} tx
 */
function grantCore(engine, state, personId, tx) {
  const core = Object(ruleValue(engine.docData, 'reshape', 'core'));
  const share = claimShare(engine, state, personId, tx);
  if (share === null || !accountsOf(engine, state, share.holder).some((a) => a.key === share.key && a.resource === core.resource && a.balance >= Number(core.count))) return;
  const account = openAccount(engine, state, personId, { kind: String(core.resource) }, String(core.purpose), tx);
  grantFromShare(engine, state, share, { account, resource: String(core.resource), qty: Number(core.count), source: core.source, reason: String(core.reason), refs: { holder: personId } }, tx);
}

/** 开局入账的登记项（systems.endow.instantiate；economy 域 manifest 收齐）。 */
export const ENDOW_INSTANTIATOR = registerInstantiator('rules/economy/endow.mjs#endowFromOrigin', endowFromOrigin);
