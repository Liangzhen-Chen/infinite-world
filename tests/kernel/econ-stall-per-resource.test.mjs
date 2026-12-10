// 扑空按资源分记（李白 2026-12-05 裁定 #121 甲）：同户有两样余货，一样在市集上没卖掉，只记那一样，不拦着回家取另一样；不同资源的件数不相加。
// 默认世界零注水、只推进时间（每小时看一次），不 mock。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { householdOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf } from '../support/alive1-world.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOT = testTempRoot('stall-per-resource-');
after(() => removeTempRoot(ROOT));
const OATS = 'res_oats';
const SALT = 'res_salt';
const DAYS = 12;

test('燕麦扑空记在燕麦名下；同户之后照样有人把盐取上路', async (t) => {
  const { g, residents } = await openWorld(ROOT);
  const carries = (id, resource) => accountsOf(g.engine, g.state, id).some((a) => a.resource === resource && a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null);
  const kin = (id) => householdOf(g.engine, g.state, id).members;
  // 盐商户本来就带盐赶市，不算数：只看开局没有盐货的户。
  const trader = (id) => kin(id).some((m) => rowsOf(g)[m]?.genesisStock?.[SALT] > 0);
  /** @type {Set<string>} 记过燕麦扑空、当时没记盐扑空的户（按成员） */
  const stalledOnOats = new Set();
  /** @type {Set<string>} */
  const thenCarriedSalt = new Set();
  for (let hour = 1; hour <= DAYS * 24 && thenCarriedSalt.size === 0; hour += 1) {
    assert.equal(g.advance(60).ok, true);
    for (const id of residents) {
      // 扑空记在主观知情库 knowing.<本人>.<市集>.stall（李白 12-07 线 6 迁入）。
      const stalls = Object.values(g.state.knowing?.[id] ?? {}).flatMap((f) => (f.stall === undefined ? [] : [f.stall.v]));
      if (stalls.length === 0) continue;
      const stall = Object.assign({}, ...stalls);
      assert.deepEqual(Object.keys(stall).filter((r) => !r.startsWith('res_')), [], '按资源分键');
      for (const v of Object.values(stall)) assert.match(v, /^[1-9]\d*$/);
      if (stall[OATS] !== undefined && stall[SALT] === undefined && !trader(id)) for (const m of kin(id)) stalledOnOats.add(m);
    }
    for (const id of stalledOnOats) if (carries(id, SALT)) thenCarriedSalt.add(id);
  }
  t.diagnostic(`记过燕麦扑空的户内人数 ${stalledOnOats.size}；其后随身带盐 ${[...thenCarriedSalt].join(' ')}`);
  assert.ok(stalledOnOats.size > 0, '前提：有人带燕麦赶市扑了空');
  assert.ok(thenCarriedSalt.size > 0, '燕麦扑空不连坐盐');
});
