// 要约原号续期（李白 12-03 裁定 B②）：同样条件的单子到期前只延到期时刻、不另开新号；改价改量、已终结、挂单人走开都续不了。
// 真实开局、真实居民自己拿主意；规则层直调只用于核 renewOffer 自己的拒绝条件。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { openAccount, post, accountsOf } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { postOffer, cancelOffer, renewOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { bilateralTrade } from '../../server-plugin/rules/economy/trade.mjs';
import { reconcileAsks, reconcileBids } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, loseStaple } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = async (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return { ...(await openWorld(root)), root }; };
const COIN = 'res_coin_civic';
const OATS = 'res_oats';
const all = (g) => [...(g.state.tradeOffers?.offers ?? []), ...Object.values(g.state.tradeOffersClosed ?? {})].sort((a, b) => a.seq - b.seq);
const tx = (g, f) => runTransaction(g.engine, g.state, f);

function grant(g, who, res, qty) {
  let account = '';
  const r = tx(g, (t) => {
    account = openAccount(g.engine, g.state, who, { kind: res }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  });
  assert.equal(r.ok, true, JSON.stringify(r.code));
  return account;
}

test('renewOffer 只延到期时刻：号、账户、数量不变；别人、不往后、已终结的续不了', async () => {
  const { g, residents } = await open('offer-renew-rule-');
  const [a, b] = residents;
  const from = grant(g, a, COIN, 10);
  let wantTo = '';
  const now = clockMinute(g.engine, g.state);
  let posted;
  assert.equal(tx(g, (t) => {
    wantTo = openAccount(g.engine, g.state, a, { kind: OATS }, 'purpose_general', t);
    posted = postOffer(g.engine, g.state, { from, qty: 3, wantTo, wantQty: 2, expiresAtMinute: now + 5 }, t);
  }).ok, true);
  const renew = (by, expiresAtMinute) => tx(g, (t) => renewOffer(g.engine, g.state, { offer: posted.id, by, expiresAtMinute }, t));
  const next = g.state.tradeOffers.next;
  assert.equal(renew(a, now + 9).ok, true);
  assert.deepEqual(g.state.tradeOffers.offers.find((o) => o.id === posted.id), { ...posted, give: { ...posted.give, qty: String(posted.give.qty) }, want: { ...posted.want, qty: String(posted.want.qty) }, expiresAtMinute: now + 9 });
  assert.equal(g.state.tradeOffers.next, next, '没有开新号');
  assert.equal(renew(b, now + 20).code, 'E-ACT-PRECONDITION', '别人续不了');
  assert.equal(renew(a, now + 9).code, 'E-EFF-PARAM', '到期时刻没往后');
  assert.equal(tx(g, (t) => cancelOffer(g.engine, g.state, { offer: posted.id, by: a }, t)).ok, true);
  assert.equal(renew(a, now + 20).code, 'E-ACT-PRECONDITION', '终结了的单不复活');
  assert.equal(g.state.tradeOffersClosed[posted.id].status, 'cancelled');
});

test('renewOffer 拒绝：挂单人离开挂单处、出物账户余额不够', async () => {
  const { g, who, residents } = await open('offer-renew-refuse-');
  const now = clockMinute(g.engine, g.state);
  const from = grant(g, who, COIN, 3);
  let posted;
  assert.equal(tx(g, (t) => {
    const wantTo = openAccount(g.engine, g.state, who, { kind: OATS }, 'purpose_general', t);
    posted = postOffer(g.engine, g.state, { from, qty: 3, wantTo, wantQty: 2, expiresAtMinute: now + 50 }, t);
  }).ok, true);
  const renew = () => tx(g, (t) => renewOffer(g.engine, g.state, { offer: posted.id, by: who, expiresAtMinute: now + 99 }, t)).code;
  const move = (to) => assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: who, to }] }).ok, true);
  const here = placeOf(g.engine, g.state, who);
  move(Object.values(rowsOf(g)).map((p) => p.homePlace).filter((h) => typeof h === 'string' && h !== here).sort()[0]);
  assert.equal(renew(), 'E-ACT-PRECONDITION', '人走开了');
  move(here);
  assert.equal(tx(g, (t) => post(g.engine, g.state, { legs: [{ account: from, delta: -1 }, { sink: 'sink_loss', resource: COIN, qty: 1 }], reason: 'verb_take' }, t)).ok, true);
  assert.equal(renew(), 'E-ACT-PRECONDITION', '钱不够了');
  assert.equal(g.state.tradeOffers.offers.find((o) => o.id === posted.id).expiresAtMinute, now + 50);
  assert.ok(residents.length > 0);
});

test('求购单续期：条件没变原号续期；同账户同件数只是价变了，撤旧挂新；多开一个空户不算收货账户换了，照样原号续期', async () => {
  const { g, residents } = await open('offer-renew-bid-');
  const [buyer] = residents;
  const coin = grant(g, buyer, COIN, 400);
  assert.equal(g.advance(600).ok, true);
  const at = clockMinute(g.engine, g.state);
  const item = Object(g.engine.vocab).families.resource.entries[OATS].item;
  const courses = needCourses(g.engine, g.state, buyer, at);
  const unmet = courses.filter((c) => c.s > 0n && pieceRelief(g.engine, g.state, buyer, item, c) > 0n);
  assert.ok(unmet.length > 0, '前提：已经有燕麦能补的亏空');
  const known = { [placeOf(g.engine, g.state, buyer)]: Object.fromEntries(unmet.map((c) => [c.row.id, { item }])) };
  const bids = () => (g.state.tradeOffers?.offers ?? []).filter((o) => o.maker === buyer && o.want.resource === OATS);
  const reconcile = (expires) => reconcileBids(g.engine, g.state, buyer, at, unmet, courses, known, expires, []);
  reconcile(at + 10);
  const [first] = bids();
  assert.ok(first && first.give.account === coin, `前提：拿这一户钱出价 ${JSON.stringify(first)}`);
  reconcile(at + 20);
  assert.deepEqual(bids(), [{ ...first, expiresAtMinute: at + 21 }]);
  // 同一账户里钱多了十倍：件数、账户都没变，出价变了。
  assert.equal(tx(g, (t) => post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: COIN, qty: 4000 }, { account: coin, delta: 4000 }], reason: 'verb_grant' }, t)).ok, true);
  reconcile(at + 30);
  const [dearer] = bids();
  assert.deepEqual([dearer.give.account, dearer.want.qty, dearer.want.toAccount], [coin, first.want.qty, first.want.toAccount]);
  assert.ok(dearer.give.qty > first.give.qty, '前提：价确实变了');
  assert.notEqual(dearer.id, first.id, '价变了不续原号');
  assert.equal(g.state.tradeOffersClosed[first.id].status, 'cancelled');
  let into = '';
  assert.equal(tx(g, (t) => { into = openAccount(g.engine, g.state, buyer, { kind: OATS, key: 'lot_0' }, 'purpose_general', t); }).ok, true);
  assert.ok(into < dearer.want.toAccount, '前提：新账户排在前');
  // 收口二（挂单引用的账户串不改、用时解析到随身那一批）：另开一个排在前面的空户不算收货账户换了，原号续期，单上记的账户串不变。
  reconcile(at + 40);
  const [moved] = bids();
  assert.equal(moved.id, dearer.id, '多开一个空户不算收货账户换了：原号续期');
  assert.equal(moved.want.toAccount, dearer.want.toAccount);
  assert.equal(moved.expiresAtMinute, at + 41);
});

test('卖单续期：条件没变原号续期；多开一个空户不算收货账户换了，照样原号续期，旧单不撤', async () => {
  const { g, residents } = await open('offer-renew-ask-');
  const here = (id) => placeOf(g.engine, g.state, id);
  const seller = residents.find((a) => residents.some((b) => b !== a && here(b) === here(a)));
  const buyer = residents.find((b) => b !== seller && here(b) === here(seller));
  const goods = grant(g, seller, OATS, 500);
  const coin = grant(g, buyer, COIN, 2);
  assert.equal(tx(g, (t) => {
    const oatsTo = openAccount(g.engine, g.state, buyer, { kind: OATS, key: goods.split('/')[3] }, 'purpose_general', t);
    const coinTo = openAccount(g.engine, g.state, seller, { kind: COIN, key: coin.split('/')[3] }, 'purpose_general', t);
    bilateralTrade(g.engine, g.state, { legs: [{ from: goods, to: oatsTo, qty: 2 }, { from: coin, to: coinTo, qty: 2 }] }, t);
  }).ok, true);
  const at = clockMinute(g.engine, g.state);
  const asks = () => g.state.tradeOffers.offers.filter((o) => o.maker === seller && o.give.resource === OATS);
  const reconcile = (expires) => reconcileAsks(g.engine, g.state, seller, at, here(seller), needCourses(g.engine, g.state, seller, at), expires, []);
  reconcile(at + 10);
  const [first] = asks();
  assert.ok(first, '前提：挂出了卖单');
  reconcile(at + 20);
  assert.deepEqual(asks(), [{ ...first, expiresAtMinute: at + 21 }]);
  let into = '';
  assert.equal(tx(g, (t) => { into = openAccount(g.engine, g.state, seller, { kind: COIN, key: 'lot_0' }, 'purpose_general', t); }).ok, true);
  assert.ok(into < first.want.toAccount, '前提：新账户排在前');
  // 收口二（同上）：另开一个排在前面的空户不算收货账户换了，原号续期，旧单不被撤。
  reconcile(at + 30);
  const [next] = asks();
  assert.equal(next.id, first.id, '多开一个空户不算收货账户换了：原号续期');
  assert.equal(next.want.toAccount, first.want.toAccount);
  assert.equal(next.expiresAtMinute, at + 31);
  assert.equal(g.state.tradeOffersClosed?.[first.id], undefined, '旧单没有被撤');
});

test('断粮几天：同样条件的单不在到期那一刻另开新号；价或量变了照旧撤旧挂新；守恒、读档复演逐字节一致', async () => {
  const { g, residents, root } = await open('offer-renew-live-');
  const rows = rowsOf(g);
  const house = rows[residents.find((id) => rows[id].household)].household;
  const members = residents.filter((id) => rows[id].household === house);
  assert.ok(loseStaple(g, [house]) > 0, '前提：断了粮');
  for (const id of members) grant(g, id, COIN, 40);
  let renewed = 0;
  const expiry = new Map();
  const terms0 = new Map();
  for (let t = 0; t < 3 * 1440; t += 10) {
    assert.equal(g.advance(10).ok, true);
    for (const o of g.state.tradeOffers?.offers ?? []) {
      if (expiry.has(o.id) && o.expiresAtMinute > expiry.get(o.id)) renewed += 1;
      expiry.set(o.id, o.expiresAtMinute);
      const fixed = JSON.stringify([o.give, o.want]);
      assert.equal(fixed, terms0.get(o.id) ?? fixed, `${o.id} 的账户或数量被原地改了`);
      terms0.set(o.id, fixed);
    }
  }
  assert.ok(renewed > 0, '有单子原号续过期');
  const mine = all(g).filter((o) => members.includes(o.maker));
  const terms = (o) => JSON.stringify([o.maker, o.place, o.give.account, o.give.qty, o.want.resource, o.want.qty]);
  const relisted = mine.filter((o) => mine.some((p) => p.seq > o.seq && terms(p) === terms(o) && o.expiresAtMinute !== null && p.createdAtMinute === o.expiresAtMinute - 1));
  assert.deepEqual(relisted, [], '同样条件的单到点原样另开了新号');
  assert.ok(mine.some((o) => o.status === 'cancelled' && mine.some((p) => p.maker === o.maker && p.createdAtMinute === o.closedAtMinute && terms(p) !== terms(o))), '价或量变了撤旧挂新');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: root })).saveDigest, saved.saveDigest);
  // 造“件数固定、只是价变了”的前提（放在复演之后：下面直接调规则函数，不进输入日志）：缺一只陶罐的求购单件数恒为 1，
  // 出价随可动用的钱走；花掉一枚钱再对账，件数不变、出价变。
  const buyer = members.find((id) => g.state.terminated?.[id] === undefined && accountsOf(g.engine, g.state, id).some((a) => a.resource === COIN && a.balance >= 2n));
  assert.ok(buyer, '前提：户里有人手上至少两枚钱');
  const at = clockMinute(g.engine, g.state);
  const lack = [{ resource: 'res_clay_pot', q: 1n, s: 100000000n, n: 1n }];
  const bid = () => reconcileBids(g.engine, g.state, buyer, at, [], needCourses(g.engine, g.state, buyer, at), {}, at + 10, [], lack);
  bid();
  const purse = accountsOf(g.engine, g.state, buyer).filter((a) => a.resource === COIN && a.balance > 0n).sort((x, y) => (y.balance > x.balance ? 1 : -1))[0];
  assert.equal(tx(g, (t) => post(g.engine, g.state, { legs: [{ account: purse.account, delta: -1 }, { sink: 'sink_loss', resource: COIN, qty: 1 }], reason: 'verb_take' }, t)).ok, true);
  bid();
  const after = all(g).filter((o) => members.includes(o.maker));
  {
    const mine = after;
    assert.ok(mine.some((o) => o.status === 'cancelled' && mine.some((p) => p.maker === o.maker && p.createdAtMinute === o.closedAtMinute && p.want.qty === o.want.qty && p.give.qty !== o.give.qty)), '件数没变、只是价变了，也撤旧挂新');
  }
});
