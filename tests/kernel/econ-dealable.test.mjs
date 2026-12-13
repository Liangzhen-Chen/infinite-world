// 12-06 盲审 Q1-4：挂单人在途、已离开挂单处、出物账户余额不够的单，买卖两处不去应（免得事务白白回滚刷屏）；单子仍摆着，「看得见」的读法不变。
// 真实开局，不 mock、不改数据；前提经账本、要约、行走的正式入口造。破坏试验：offers.mjs#deliverable 改成恒真，下面三条「不应」就红。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { useReportSink } from '../../server-plugin/kernel/errors.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { offerOrNull, postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { placeSubject } from '../../server-plugin/rules/travel/position.mjs';
import { whereOf } from '../../server-plugin/rules/economy/trade.mjs';
import { sellSurplus } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf } from '../support/alive1-world.mjs';
import { accountsOf, tradeRecords } from '../support/ledger-num.mjs';
import { standsUntil } from '../support/offer-window.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const COIN = 'res_coin_civic';
const OATS = 'res_oats';
const now = (g) => clockMinute(g.engine, g.state);
const tx = (g, f) => { let out; const r = runTransaction(g.engine, g.state, (t) => { out = f(t); }); assert.equal(r.ok, true, JSON.stringify(r.code)); return out; };
const grant = (g, who, resource, qty) => tx(g, (t) => {
  const account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', t);
  post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  return account;
});

/**
 * 同处两户：seller 手上有燕麦，buyer 挂「W 铜换 1000 燕麦」的求购单，W = seller 名下可支配铜钱合计。
 * 出价依据（12-07 盲审 Q1-1，李白 12-10 裁定改准前提）：卖方没卖过燕麦时保留价 = 本人买回来肯掏的钱 min(W, ⌈W × 件数 ÷ n⌉) ≤ W，出 W 枚恰在规则上限、必够。W 为 0 时卖方仍认识铜钱（铜钱户还在，只是花光了），保留价按 max(耗材价, 1) 起底（李白 12-10 buyBack 裁定 2），但出 0 枚的求购单挂不出来，所以前提要求 W ≥ 1。
 */
async function market(tag) {
  const root = testTempRoot(tag);
  ROOTS.push(root);
  const { g, residents } = await openWorld(root);
  const rows = rowsOf(g);
  const at = (x) => whereOf(g.engine, g.state, x)?.[0];
  const idle = residents.filter((r) => g.state.activities?.[r]?.due === undefined);
  // 卖方取手上有铜钱的人：没见过价时保留价按本人手上的钱折（Q1-1、buyBack 裁定 1），出价取 W 才挂得出单；手上没钱的卖方仍认识铜钱（buyBack 裁定 2），只是本用例的出价法用不上。
  const coins = (x) => accountsOf(g.engine, g.state, x).filter((a) => a.resource === COIN).reduce((s, a) => s + Number(a.balance), 0);
  const seller = idle.find((a) => coins(a) > 0 && idle.some((b) => b !== a && rows[b].household !== rows[a].household && at(b) === at(a)));
  const buyer = idle.find((b) => b !== seller && rows[b].household !== rows[seller].household && at(b) === at(seller));
  const hand = grant(g, seller, OATS, 200000);
  const w = accountsOf(g.engine, g.state, seller).filter((a) => a.resource === COIN).reduce((s, a) => s + Number(a.balance), 0);
  assert.ok(w >= 1, `前提：卖方手上有铜钱（${w}），出价 W 挂得出单`);
  const from = grant(g, buyer, COIN, w);
  const offer = tx(g, (t) => postOffer(g.engine, g.state, { from, qty: w, wantTo: openAccount(g.engine, g.state, buyer, { kind: OATS }, 'purpose_general', t), wantQty: 1000, expiresAtMinute: standsUntil(g) }, t));
  const sell = () => {
    const codes = [];
    const prev = useReportSink((rec) => codes.push(rec.code));
    try { return { sold: sellSurplus(g.engine, g.state, seller, now(g), () => [hand], needCourses(g.engine, g.state, seller, now(g))), codes }; } finally { useReportSink(prev); }
  };
  return { g, seller, buyer, offer, from, sell, at, home: at(seller), w };
}

test('对照：挂单人在场、不在途、余额够，求购单照卖', async () => {
  const { g, buyer, sell } = await market('dealable-ok-');
  const r = sell();
  assert.deepEqual(r.sold, [buyer]);
  assert.deepEqual(r.codes, []);
  assert.equal(tradeRecords(g.engine, g.state).length, 1);
});

test('挂单人步行在途：启程即撤单，不去应，没有回滚报错', async () => {
  const { g, buyer, offer, sell, at, home } = await market('dealable-walk-');
  const there = ['loc_bs', 'bld_bs_potter'].find((p) => p !== home);
  assert.equal(startActivity(g.engine, g.state, { actor: buyer, effects: [{ op: 'walk', actor: buyer, place: there }] }, buyer).ok, true);
  assert.equal(at(buyer), home, '在途的人位置还记在出发处');
  const r = sell();
  assert.deepEqual(r.sold, []);
  assert.deepEqual(r.codes, [], '没有 E-ACT-PRECONDITION 回滚');
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
  // 线 7 裁定 r6（李白 12-11 批，依亮圳 11-30 授权改准）：步行启程那一刻撤掉本人未闭的单（原先断言 'open'）。在途而单子还开着的情形见文件末尾那条。
  assert.equal(offerOrNull(g.engine, g.state, offer.id)?.status, 'cancelled');
});

test('挂单人已走到别处：单子还摆在原地，但不去应', async () => {
  const { g, buyer, offer, sell, at, home } = await market('dealable-left-');
  const there = ['loc_bs', 'bld_bs_potter'].find((p) => p !== home);
  // 直接经位置写入口把买方放到别处（不推进时间，免得居民自己撤单把前提冲掉）。
  tx(g, (t) => placeSubject(g.engine, g.state, buyer, { place: there }, null, null, t));
  assert.notEqual(at(buyer), home, '买方已离开');
  const r = sell();
  assert.deepEqual(r.sold, []);
  assert.deepEqual(r.codes, []);
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
  assert.equal(offerOrNull(g.engine, g.state, offer.id)?.status, 'open');
});

test('挂单人出物账户余额已不够：不去应', async () => {
  const { g, offer, from, sell, buyer } = await market('dealable-broke-');
  // 买方名下的铜钱整数扣光（李白 12-10 裁定改准：原先硬扣 5 是跟着旧的 5 枚出价写的）。
  // 收口二：单上的出物户用时解析到挂单人随身的那一批，只扣光挂单时另开的那一户，他自己那批铜钱还付得起；「余额已不够」须是他这种钱全没了。
  tx(g, (t) => {
    for (const a of accountsOf(g.engine, g.state, buyer).filter((x) => x.resource === COIN && x.balance > 0)) {
      post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: COIN, qty: a.balance }], reason: 'verb_grant' }, t);
    }
  });
  assert.equal(Number(accountsOf(g.engine, g.state, buyer).find((a) => a.account === from)?.balance ?? 0), 0);
  const r = sell();
  assert.deepEqual(r.sold, []);
  assert.deepEqual(r.codes, []);
  assert.equal(offerOrNull(g.engine, g.state, offer.id)?.status, 'open');
});

test('挂单人步行在途、名下还有一张开着的单（启程之后才挂出的）：单子仍 open，不去应，没有回滚报错', async () => {
  // 保住原先「在途的人的单不去应」这条覆盖：启程时撤掉的是启程那一刻已有的单；途中经要约入口又挂出的（位置还记在出发处）照旧摆着，卖方按 deliverable 判出他在途、不去应。
  const { g, buyer, offer, from, sell, at, home, w } = await market('dealable-road-');
  const there = ['loc_bs', 'bld_bs_potter'].find((p) => p !== home);
  assert.equal(startActivity(g.engine, g.state, { actor: buyer, effects: [{ op: 'walk', actor: buyer, place: there }] }, buyer).ok, true);
  assert.equal(offerOrNull(g.engine, g.state, offer.id)?.status, 'cancelled', '前提：启程那一刻原来那张单已撤');
  const again = tx(g, (t) => postOffer(g.engine, g.state, { from, qty: w, wantTo: offer.want.toAccount, wantQty: 1000, expiresAtMinute: standsUntil(g) }, t));
  assert.equal(at(buyer), home, '在途的人位置还记在出发处');
  const r = sell();
  assert.deepEqual(r.sold, []);
  assert.deepEqual(r.codes, [], '没有 E-ACT-PRECONDITION 回滚');
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
  assert.equal(offerOrNull(g.engine, g.state, again.id)?.status, 'open');
});
