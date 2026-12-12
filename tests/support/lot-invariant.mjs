// 不变量二（收口二）：同持有人、同种、同用途、同落点（随身，或同一地点）的散货恒为一批。
// 这里只按账本的公开读口与规则数据独立数一遍（不调唯一入账点 lotFor），给各测试在任意时刻核对；键即身份的批次（ledger.mjs#isLoose 为否：逐件物一件一户、
// 重塑中个体的凝质批次等）与不可支配的专用分区不在其列。
import { accountsOf, isLoose, isSpendable, lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';

/**
 * 分裂成几批的散货：[{holder, purpose, resource, stead, accounts}]，没有即空表。holders 不给即查账本里的全部持有人。
 * 落点：随身记 carried；放下的按所在地点（zoneAt）认，格不属任何地点时按那一格本身认。
 * @param {any} engine @param {any} state @param {readonly string[]} [holders]
 */
export function splitLots(engine, state, holders = Object.keys(Object(state.accounts)).sort()) {
  const out = [];
  for (const holder of holders) {
    /** @type {Map<string, string[]>} */
    const groups = new Map();
    for (const a of accountsOf(engine, state, holder)) {
      if (a.balance <= 0n || !isLoose(engine, a.account) || !isSpendable(engine, a.purpose)) continue;
      const spot = lotSpot(engine, state, a.account);
      const stead = spot === null ? 'carried' : zoneAt(engine, state, spot) ?? JSON.stringify(spot);
      const key = JSON.stringify([a.purpose, a.resource, stead]);
      groups.set(key, [...(groups.get(key) ?? []), a.account]);
    }
    for (const [key, accounts] of groups) {
      const [purpose, resource, stead] = JSON.parse(key);
      if (accounts.length > 1) out.push({ holder, purpose, resource, stead, accounts });
    }
  }
  return out;
}
