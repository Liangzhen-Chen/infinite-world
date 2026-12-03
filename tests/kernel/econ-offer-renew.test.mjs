// 要约原号续期（李白 12-03 裁定 B②）：同样条件的单子到期前只延到期时刻、不另开新号；改价改量、已终结、挂单人走开都续不了。
// 真实开局、真实居民自己拿主意；规则层直调只用于核 renewOffer 自己的拒绝条件。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { postOffer, cancelOffer, renewOffer } from '../../server-plugin/rules/economy/offers.mjs';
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
  assert.deepEqual(g.state.tradeOffers.offers.find((o) => o.id === posted.id), { ...posted, expiresAtMinute: now + 9 });
  assert.equal(g.state.tradeOffers.next, next, '没有开新号');
  assert.equal(renew(b, now + 20).code, 'E-ACT-PRECONDITION', '别人续不了');
  assert.equal(renew(a, now + 9).code, 'E-EFF-PARAM', '到期时刻没往后');
  assert.equal(tx(g, (t) => cancelOffer(g.engine, g.state, { offer: posted.id, by: a }, t)).ok, true);
  assert.equal(renew(a, now + 20).code, 'E-ACT-PRECONDITION', '终结了的单不复活');
  assert.equal(g.state.tradeOffersClosed[posted.id].status, 'cancelled');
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
  for (let t = 0; t < 3 * 1440; t += 10) {
    assert.equal(g.advance(10).ok, true);
    for (const o of g.state.tradeOffers?.offers ?? []) {
      if (expiry.has(o.id) && o.expiresAtMinute > expiry.get(o.id)) renewed += 1;
      expiry.set(o.id, o.expiresAtMinute);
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
});
