// 开局未物化储备（第 0 日开局一步同一笔事务里做，由 worldgen-writeback.mjs#runOpeningPolity 调）：把还没实体化的人将来要领的起始钱物先存进储备（economy/unmaterialized-pool.mjs）。
// 量全部从数据算，与发放读同一处（economy/endow.mjs#startingMoneyOf、social/outfit.mjs#startingGoodsOf）：
//   常住居民（有作者住处）：逐人相加，存进所属模拟单元；没有存量的单元不开户。
//   外来者：来历模板行（没有作者住处、有出身）里，每种资源取单人要领的最大值，存一份。只存一份，因为选来历动作只在没有玩家化身时可用。
import { startingMoneyOf } from '../economy/endow.mjs';
import { depositShare, newcomerShare, residentShare } from '../economy/unmaterialized-pool.mjs';
import { resourceOfItem, startingGoodsOf } from '../social/outfit.mjs';

const PERSON_KIND = 'person';

/** 一个人要领的起始钱物（资源 → 数量；没有即空）。 @param {import('../economy/unmaterialized-pool.mjs').PoolEngine} engine @param {object} state @param {string} id @returns {Map<string, number>} */
function startingStock(engine, state, id) {
  /** @type {Map<string, number>} */
  const out = new Map();
  const add = (/** @type {string} */ resource, /** @type {number} */ n) => { if (n > 0) out.set(resource, (out.get(resource) ?? 0) + n); };
  const money = startingMoneyOf(engine, state, id);
  if (money !== null) add(money.coin, money.n);
  for (const raw of startingGoodsOf(engine, state, id)?.list ?? []) {
    const { item, n } = Object(raw);
    add(resourceOfItem(engine, String(item)), Number(n));
  }
  return out;
}

/**
 * 存入全部开局未物化储备（见文件头）。
 * @param {import('../economy/unmaterialized-pool.mjs').PoolEngine} engine @param {object} state @param {unknown} tx
 */
export function openReserves(engine, state, tx) {
  /** @type {Map<string, {share: import('../economy/unmaterialized-pool.mjs').Share, amounts: Map<string, number>}>} */
  const units = new Map();
  /** @type {Map<string, number>} */
  const newcomer = new Map();
  for (const id of Object.keys(Object(Object(engine.registry.tables.get(PERSON_KIND)).rows)).sort()) {
    const stock = startingStock(engine, state, id);
    if (stock.size === 0) continue;
    const share = residentShare(engine, state, id);
    if (share === null) {
      for (const [resource, n] of stock) newcomer.set(resource, Math.max(newcomer.get(resource) ?? 0, n));
      continue;
    }
    const unit = units.get(share.holder) ?? { share, amounts: new Map() };
    units.set(share.holder, unit);
    for (const [resource, n] of stock) unit.amounts.set(resource, (unit.amounts.get(resource) ?? 0) + n);
  }
  for (const holder of [...units.keys()].sort()) {
    const { share, amounts } = Object(units.get(holder));
    depositShare(engine, state, share, amounts, tx);
  }
  depositShare(engine, state, newcomerShare(engine), newcomer, tx);
}
