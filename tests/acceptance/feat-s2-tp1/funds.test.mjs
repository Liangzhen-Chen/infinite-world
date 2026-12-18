// S2-TP1 黑盒验收：组织开局公库守恒（卷六 §4.22 开局入账）、不落「已解锁」状态（卷十五 A15-15.1）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-tp1。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-tp1/出题.md。
import { decimalQty } from '../../support/ledger-num.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from './support.mjs';
import { genesisEntriesOf, bumpGenesisFunds } from '../../support/governor-of-data.mjs';
import { newcomerReserve, reserveLeft, homeKitReserve, stapleResource, reserveLeftAll, pantryReserve, genesisStockReserve } from '../../support/newcomer-reserve.mjs';
import { residentMoneyReserve } from '../../support/resident-money.mjs';

after(S.cleanup);

// 账户book：accounts.<持有人>.<用途>.<资源>.<键> = 规范十进制整数串。返回 资源 → 合计。
function sumByResource(book) {
  const out = {};
  const walk = (v, path) => {
    if (typeof v === 'string') { const res = path[1]; out[res] = (out[res] ?? 0) + decimalQty(v, '账户余额'); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, [...path, k]);
  };
  walk(book, []);
  return out;
}
// 跨资源总量可能超过安全整数（水按毫升记），用 BigInt 累加。
const allAccountTotal = (state) => Object.values(state.accounts ?? {})
  .reduce((s, book) => s + Object.values(sumByResource(book)).reduce((a, b) => a + BigInt(b), 0n), 0n);
// 键名扫描：任何层级的键名含「解锁／传送标记」一律算违例（A15-15.1 要求的字段数为 0）。
function keysDeep(v, out = []) {
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keysDeep(x, out); }
  return out;
}

test('4a. 组织开局公库＝genesisFunds：每个写了开局资金的组织，账上各资源合计等于数据里的数（卷六 §4.22 规则 3，只在第 0 日）', async () => {
  const { world } = await S.freshWorld();
  const orgs = S.orgsOf(S.ROOT);
  const withGenesis = Object.keys(orgs).filter((k) => genesisEntriesOf(orgs[k]).length > 0);
  assert.ok(withGenesis.length > 0, '前提：数据里应有写了 genesisFunds 的组织');
  for (const id of withGenesis) {
    const want = {};
    for (const g of genesisEntriesOf(orgs[id])) want[g.resource] = (want[g.resource] ?? 0) + g.amount;
    const got = sumByResource(world.state.accounts?.[id] ?? {});
    for (const [res, amount] of Object.entries(want)) {
      assert.equal(got[res] ?? 0, amount, `组织 ${id} 资源 ${res} 的开局公库应为 ${amount}，实得 ${got[res] ?? 0}（金额为 0 的不开户，缺即 0）`);
    }
  }
});

test('4b. 守恒：把某组织的 genesisFunds 加 D（只改副本），开局后全体账户合计恰好多 D（开局入账是一笔有来源的入账，不凭空多也不少）', async () => {
  const base = await S.freshWorld();
  const baseTotal = allAccountTotal(base.world.state);
  const fx = S.copyFixture();
  const orgs = S.orgsOf(fx.repo);
  const target = Object.keys(orgs).find((k) => genesisEntriesOf(orgs[k]).length > 0);
  assert.ok(target, '前提：数据里应有写了 genesisFunds 的组织');
  const D = 777;
  const res = genesisEntriesOf(orgs[target])[0].resource;
  const before = sumByResource(base.world.state.accounts?.[target] ?? {})[res] ?? 0;
  S.editJson(fx, 'world/ontology/dimensions/org.json', (doc) => { bumpGenesisFunds(doc.rows[target], D); });
  const fixed = await S.bootFixture(fx);
  assert.equal(allAccountTotal(fixed.world.state) - baseTotal, BigInt(D), '全体账户合计应多 D');
  assert.equal((sumByResource(fixed.world.state.accounts?.[target] ?? {})[res] ?? 0) - before, D, '该组织该资源应多 D');
});

test('4c. 账本总表有开局来源：逐资源核对，开局来源累计 = 该资源的组织开局公库之和 + 水源开局水量之和 + 外来者储备 + 住处储备 + 居民铜钱预存，资源集合一一对应（卷六 §4.22）', async () => {
  const { world } = await S.freshWorld();
  const orgs = S.orgsOf(S.ROOT);
  // 期望只从数据推：组织 genesisFunds 按资源求和，再加各水源的 capacityM3（不同单位不相加）。金额为 0 的不开户，不算有开局来源。
  const want = S.stockOpeningOf(S.ROOT);
  assert.ok(Object.keys(want).length > 0, '前提：数据里应有水源');
  for (const o of Object.values(orgs)) for (const g of genesisEntriesOf(o)) if (g.amount !== 0) want[g.resource] = (want[g.resource] ?? 0) + g.amount;
  // 未物化储备（李白 12-01 裁定，msg_a03e2621465d）：外来者那一份；此刻没人领取，余额就是全额。
  for (const [res, n] of Object.entries(newcomerReserve())) {
    assert.equal(reserveLeft(world.state, res), n, `储备 ${res} 的余额应等于全额`);
    want[res] = (want[res] ?? 0) + n;
  }
  // 手写居民开局铜钱预存（李白 12-02）：此刻没人物化，储备余额就是全额。
  for (const [res, n] of Object.entries(residentMoneyReserve())) {
    assert.equal(reserveLeftAll(world.state, res) - reserveLeft(world.state, res), n, `居民铜钱储备 ${res}`);
    want[res] = (want[res] ?? 0) + n;
  }
  // 长生元核（rules.reshape.core）：开局另往外来者开放储备投放，资源与件数只从规则表读；此刻没人认领，余额就是全额。
  const core = JSON.parse(readFileSync(join(S.ROOT, 'world', 'rules', 'tables', 'reshape.json'), 'utf8')).rows.find((r) => r.key === 'core').value;
  assert.equal(reserveLeft(world.state, core.resource), core.count, `元核储备 ${core.resource}`);
  want[core.resource] = (want[core.resource] ?? 0) + core.count;
  // 常住居民住处器具（ALIVE-1 × 未物化储备，李白 12-02 批甲）：住处份数 × 每份件数，存在各县储备，此刻没人物化，余额就是全额。
  for (const [res, n] of Object.entries(homeKitReserve())) {
    assert.equal(reserveLeftAll(world.state, res) - reserveLeft(world.state, res), n, `住处器具储备 ${res}`);
    want[res] = (want[res] ?? 0) + n;
  }
  // 住处口粮（含外来者落脚那份）：按物种上界存，件数不在测试里另算代谢；此刻没人领取，开局来源累计 = 全部储备余额，且至少 1 件。
  const staple = stapleResource();
  assert.ok(reserveLeftAll(world.state, staple) >= 1, '口粮储备至少 1 件');
  want[staple] = (want[staple] ?? 0) + reserveLeftAll(world.state, staple);
  // 按天备的存货（盐）按物种上界预存，加上手写居民开局手上的存货（genesisStock）。
  for (const [res, n] of [...Object.entries(pantryReserve()), ...Object.entries(genesisStockReserve())]) want[res] = (want[res] ?? 0) + n;
  // 账本总表按资源分：每个资源的 src_genesis 累计（cumulative，与 S2-L 的 cumOf 同口径）。
  const totals = world.state.ledgerTotals ?? {};
  const got = Object.fromEntries(Object.entries(totals).filter(([, t]) => t?.src_genesis !== undefined)
    .map(([res, t]) => [res, decimalQty(t.src_genesis.cumulative, `${res} 开局来源累计`)]));
  assert.ok(Object.keys(got).length > 0, '开局后账本总表应有 src_genesis 记录');
  assert.deepEqual(got, want, '每种资源的 src_genesis 累计应等于该资源的组织 genesisFunds、水源开局水量、外来者储备、住处储备与居民铜钱预存之和，资源不多不少');
});

test('5a. 不落「已解锁」状态：开局后整份 state 的键名里没有解锁或传送标记类字段（卷十五 A15-15.1：字段数 0）', async () => {
  const { world } = await S.freshWorld();
  const bad = keysDeep(world.state).filter((k) => /解锁|unlock|teleport|传送标记|travelMark/i.test(k));
  assert.deepEqual(bad, [], `state 里不应有解锁类字段：${bad.join(',')}`);
});
