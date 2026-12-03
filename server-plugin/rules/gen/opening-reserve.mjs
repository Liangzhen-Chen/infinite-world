// 开局未物化储备（第 0 日开局一步同一笔事务里做，由 worldgen-writeback.mjs#runOpeningPolity 调）：把还没实体化的人将来要领的起始钱物先存进储备（economy/unmaterialized-pool.mjs）。
// 量全部从数据算，与发放读同一处（economy/endow.mjs#startingMoneyOf、social/outfit.mjs#startingGoodsOf）：
//   常住居民（有作者住处）：逐人相加，存进所属模拟单元；没有存量的单元不开户。
//   外来者：来历模板行（没有作者住处、有出身）里，每种资源取单人要领的最大值，存一份。只存一份，因为选来历动作只在没有玩家化身时可用。
//   住处口粮与器具（gen/provision.mjs#provisionCeiling）：常住居民每户一份（没有家户的人各一份），存进所属单元；外来者落脚处那份主食（不带器具）按单人算，并进上面那份取最大值。
//   第 0 日身体还没采样，口粮按物种三率的客观上界存（常住居民按各自物种，外来者取可扮演物种里最大的），不少于之后任何一天按真实身体实发的件数；实发后余量留在储备里。
import { startingMoneyOf } from '../economy/endow.mjs';
import { depositShare, newcomerShare, residentShare } from '../economy/unmaterialized-pool.mjs';
import { resourceOfItem, startingGoodsOf } from '../social/outfit.mjs';
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { KernelError } from '../../kernel/errors.mjs';
import { genesisStockOf, provisionCeiling } from './provision.mjs';
import { playableSpecies } from '../body/species.mjs';
import { ruleValue } from '../load/registry.mjs';

const PERSON_KIND = 'person';
const HOUSEHOLD_DIM = 'household';
const SPECIES_DIM = 'species';
const UNKNOWN_READ = 'E-DIM-UNKNOWN-READ';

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
 * 选这个物种的化身落脚处那份主食的上界。物种的代谢数据读不到（E-DIM-UNKNOWN-READ）即不预存：这样的化身选来历时算实发件数同样读不到、整笔被拒，预存了也领不走。
 * @param {import('./provision.mjs').ProvisionEngine} engine @param {object} state @param {string} speciesId @returns {Map<string, number>}
 */
function newcomerStaple(engine, state, speciesId) {
  try {
    return provisionCeiling(engine, state, [speciesId], false);
  } catch (e) {
    if (e instanceof KernelError && e.code === UNKNOWN_READ) return new Map();
    throw e;
  }
}

/**
 * 存入全部开局未物化储备（见文件头）。
 * @param {import('./provision.mjs').ProvisionEngine} engine @param {object} state @param {unknown} tx
 */
export function openReserves(engine, state, tx) {
  /** @type {Map<string, {share: import('../economy/unmaterialized-pool.mjs').Share, amounts: Map<string, number>}>} */
  const units = new Map();
  /** @type {Map<string, number>} */
  const newcomer = new Map();
  /** @type {Map<string, string[]>} */
  const homes = new Map();
  const addTo = (/** @type {import('../economy/unmaterialized-pool.mjs').Share} */ share, /** @type {Map<string, number>} */ stock) => {
    const unit = units.get(share.holder) ?? { share, amounts: new Map() };
    units.set(share.holder, unit);
    for (const [resource, n] of stock) unit.amounts.set(resource, (unit.amounts.get(resource) ?? 0) + n);
  };
  for (const id of Object.keys(Object(Object(engine.registry.tables.get(PERSON_KIND)).rows)).sort()) {
    const share = residentShare(engine, state, id);
    const stock = startingStock(engine, state, id);
    if (share === null) {
      if (stock.size === 0) continue;
      for (const sp of playableSpecies(engine)) {
        for (const [resource, n] of newcomerStaple(engine, state, sp)) newcomer.set(resource, Math.max(newcomer.get(resource) ?? 0, (stock.get(resource) ?? 0) + n));
      }
      for (const [resource, n] of stock) newcomer.set(resource, Math.max(newcomer.get(resource) ?? 0, n));
      continue;
    }
    addTo(share, stock);
    const house = dimOrNull(engine, state, PERSON_KIND, id, HOUSEHOLD_DIM)?.value;
    const key = typeof house === 'string' ? house : id;
    homes.set(key, [...(homes.get(key) ?? []), id]);
  }
  for (const key of [...homes.keys()].sort()) {
    const members = homes.get(key) ?? [];
    const share = residentShare(engine, state, members[0]);
    const species = members.map((id) => String(dim(engine, state, PERSON_KIND, id, SPECIES_DIM).value));
    const home = dimOrNull(engine, state, PERSON_KIND, members[0], 'homePlace')?.value;
    if (share === null) continue;
    addTo(share, provisionCeiling(engine, state, species, true, typeof home === 'string' ? home : null));
    addTo(share, genesisStockOf(engine, state, members));
  }
  for (const holder of [...units.keys()].sort()) {
    const { share, amounts } = Object(units.get(holder));
    depositShare(engine, state, share, amounts, tx);
  }
  // 长生元核（总纲 §7.8.1）：只在开局投放，与外来者储备一同存放，第一个认领者带走。
  const core = Object(ruleValue(engine.docData, 'reshape', 'core'));
  newcomer.set(String(core.resource), Number(core.count));
  depositShare(engine, state, newcomerShare(engine), newcomer, tx);
}
