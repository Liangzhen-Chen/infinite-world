// 账本大整数（#121；李白 2026-12-05 裁定 Q1、Q4、Q5）：单账户与守恒总量都超过 Number.MAX_SAFE_INTEGER 时逐位精确；数量在状态与日志里是规范十进制串；存读档复演一致。
// 期望值手算：水账户单位 1 mL，含水层 capacityM3 = 10^10 → 10^16 mL；五个含水层都改成它，合计 5×10^16。副本里只改容量，经真实开局、真实事务，不 mock。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { accountsOf, postStockTake, qtyOf, stockTakeAvailable } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { bootRaw, replayRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOT = testTempRoot('ledger-bigint-');
after(() => removeTempRoot(ROOT));

const AQUIFERS = ['loc_water_aquifer_bs', 'loc_water_aquifer_sangban', 'loc_water_aquifer_weiting', 'loc_water_aquifer_liquan', 'loc_water_aquifer_yupo'];
const HUGE = 10n ** 16n;
const enlarge = (raw) => { for (const id of AQUIFERS) tableOfKind(raw, 'place').rows[id].capacityM3 = 1e10; };
const balanceText = (g, unit) => Object.values(g.state.accounts[unit].purpose_stock_reserve.res_mat_water)[0];

function boot(slotRoot) {
  const g = bootRaw(enlarge, slotRoot);
  const a = g.menu(null).affordances[0];
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  return { g, who: g.menu(null).self.subject };
}

test('超过 2^53 的水域：真实事务取 1 mL 与 3 mL，余额、累计、守恒逐位精确', () => {
  assert.ok(HUGE > BigInt(Number.MAX_SAFE_INTEGER));
  const { g, who } = boot(ROOT);
  const unit = AQUIFERS[0];
  const t = { unit, stockResource: 'res_mat_water', product: 'res_water' };
  assert.equal(balanceText(g, unit), '10000000000000000');
  assert.equal(stockTakeAvailable(g.engine, g.state, t), HUGE);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  for (const qty of [1, '3']) {
    const r = runTransaction(g.engine, g.state, (tx) => postStockTake(g.engine, g.state, { ...t, qty, holder: who, reason: 'verb_take' }, tx));
    assert.equal(r.ok, true, String(r.code));
  }
  assert.equal(balanceText(g, unit), '9999999999999996', '1 mL 按 1:1 扣水源');
  assert.equal(accountsOf(g.engine, g.state, who).filter((a) => a.resource === 'res_water').reduce((s, a) => s + a.balance, 0n), 4n);
  assert.equal(g.state.stockRemainders[unit].res_water, '0');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 守恒核对在 2^53 以上分得清 1 mL：副本里多记 1 即报。
  const bad = JSON.parse(JSON.stringify(g.state));
  const key = Object.keys(bad.accounts[unit].purpose_stock_reserve.res_mat_water)[0];
  bad.accounts[unit].purpose_stock_reserve.res_mat_water[key] = '9999999999999997';
  const off = Object(conservationCheck(g.engine, bad).find((v) => Object(v).resource === 'res_mat_water'));
  assert.equal(BigInt(off.balances) - BigInt(off.net), 1n);
});

test('超过 2^53 的账本存读档与复演逐位一致', () => {
  const { g } = boot(ROOT);
  assert.equal(g.advance(1440).ok, true);
  const saved = g.save(0);
  const rep = replayRaw(enlarge, ROOT, 0);
  assert.equal(rep.saveDigest, saved.saveDigest);
  assert.deepEqual(rep.state.accounts, g.state.accounts);
  for (const unit of AQUIFERS) assert.ok(BigInt(balanceText(rep, unit)) > BigInt(Number.MAX_SAFE_INTEGER), unit);
  assert.ok(AQUIFERS.some((u) => BigInt(balanceText(rep, u)) < HUGE), '居民打过水，复演里照样扣掉');
  assert.deepEqual(conservationCheck(rep.engine, rep.state), []);
});

test('数量写法：只收 BigInt、安全整数与规范十进制整数串', () => {
  assert.equal(qtyOf('90071992547409930'), 90071992547409930n);
  assert.equal(qtyOf(7), 7n);
  for (const v of ['1e3', ' 1', '1 ', '1.0', '01', '-0', '+1', '', Number.MAX_SAFE_INTEGER + 2, 1.5, NaN, null, undefined]) assert.equal(qtyOf(v), null, String(v));
});
