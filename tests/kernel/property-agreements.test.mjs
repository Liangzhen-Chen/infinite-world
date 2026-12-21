import { PHASE } from '../../server-plugin/kernel/transaction.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { isMedium } from '../../server-plugin/rules/economy/ledger.mjs';
import { commission } from '../../server-plugin/rules/economy/obligations.mjs';
import { believedDraws, knownPlaces } from '../../server-plugin/rules/social/observer.mjs';
import { directStock, gatherHere, takeWriter, takeInterrupted } from '../../server-plugin/rules/place/resource-field.mjs';
import { addPartner, card, carried, chooseOrigin, conserved, edges, fork, instancePrefix, moveTo, now, ok, once, openBare, play, rebase, roundTrip, snap, spot, stow, total, wornKind } from '../support/consol6-matrix.mjs';

const base = once(async () => {
  const g = chooseOrigin(fork(await openBare('property-')));
  return rebase(g, { partner: addPartner(g) });
});

test('两个玩家菜单交易同一件器物，存档复演后原件仍随买方', async (t) => {
  const g = fork(await base());
  const held = carried(g).filter((a) => edges(g, a.account).length);
  const holders = new Set(held.flatMap((a) => edges(g, a.account).map(([holder]) => holder)));
  const item = held.find((a) => edges(g, a.account).some(([,k]) => k === wornKind(g)) && !holders.has(a.key.slice(instancePrefix(g).length)));
  const coin = carried(g, g.partner).find((a) => isMedium(g.engine, a.resource)).resource;
  const before = total(g, coin);
  const spec = { targets: { goods: item.resource, want: coin }, numbers: { qty: 1, wantQty: 1, minutes: 30 } };
  const snapshot = snap(g);
  assert.equal(play(g, 'act_offer_post', spec).ok, false);
  assert.equal(snap(g), snapshot);
  ok(stow(g, item.account, 1, 'doff'));
  assert.ok(card(g, 'act_offer_post').slots.goods.includes(item.resource));
  ok(play(g, 'act_offer_post', spec));
  const { id, give } = g.state.tradeOffers.offers.find((r) => r.maker === g.who);
  assert.equal(give.account, item.account);
  ok(play(g, 'act_offer_accept', { targets: { offer: id } }, g.partner));
  for (const w of [g, roundTrip(g, '买卖原件')]) {
    const dest = carried(w, g.partner).filter((l) => l.key === item.key);
    assert.equal(dest.length, 1);
    assert.equal(dest[0].balance, 1);
    assert.deepEqual(edges(w, dest[0].account, g.partner).map(([owner]) => owner), [g.partner]);
    assert.equal(carried(w).some((l) => l.key === item.key), false);
    assert.equal(total(w, coin), before + 1);
    conserved(w, '交割后');
  }
  t.diagnostic(JSON.stringify({ item, id, seller:g.who, buyer:g.partner, coin }));
});

test('公共取用独立于代采，约号只对本人本地本物限量生效，存读与终止不续权', async (t) => {
  const g = fork(await base());
  const baseWorld = await base();
  const home = spot(g);
  const source = knownPlaces(g.engine, g.state, g.who, now(g)).flatMap((place) =>
    directStock(g.engine, g.state, place) ? believedDraws(g.engine, g.state, g.who, place, now(g))
      .filter((d) => !d.matter.needsContainer).map((draw) => ({place, draw})) : []).find(({place, draw}) => {
    const w = fork(baseWorld);
    moveTo(w, w.partner, place);
    return gatherHere(w.engine, w.state, w.partner, place, draw, 2);
  });
  assert.ok(source);
  const {place, draw} = source;
  const coin = carried(g).find((l) => isMedium(g.engine, l.resource)).resource;
  const trial = fork(baseWorld);
  moveTo(trial, trial.partner, place);
  const {effect} = gatherHere(trial.engine, trial.state, trial.partner, place, draw, 2);
  const normal = (w) => takeWriter(w.engine, w.state, { ...effect, maxQty: '2' }, { phase: PHASE.admit }).hold;
  assert.equal(normal(trial), 2);
  ok(play(g, 'act_obligation_post', { targets:{ want:draw.product, source:place, goods:coin }, numbers:{qty:2, reward:1, minutes:30, duration:1440} }));
  const id = g.state.obligations.rows[0].id;
  ok(play(g, 'act_obligation_accept', { targets:{id} }, g.partner));
  moveTo(g, g.partner, place);
  const w = roundTrip(g, '代采条款');
  const check = (actor, site, kind, n) => commission(w.engine, w.state, id, actor, site, kind, n);
  assert.equal(check(w.partner, place, draw.product, 2).remaining, 2);
  assert.throws(() => check(w.who, place, draw.product, 1));
  assert.throws(() => check(w.partner, home, draw.product, 1));
  assert.throws(() => check(w.partner, place, coin, 1));
  assert.throws(() => check(w.partner, place, draw.product, 3));
  const commissioned = { ...effect, obligation:id, maxQty:'2' };
  assert.equal(normal(w), 2);
  const before = total(w, draw.product, w.partner);
  ok(w.submitProposal({effects:[commissioned]}));
  assert.equal(total(w, draw.product, w.partner), before + 2);
  assert.throws(() => check(w.partner, place, draw.product, 1));
  assert.throws(() => takeWriter(w.engine, w.state, commissioned, { phase: PHASE.admit }));
  assert.equal(takeInterrupted(w.engine, w.state, commissioned, {held:2, elapsed:1, planned:2}), undefined);
  assert.equal(normal(w), 2);
  moveTo(w, w.partner, home);
  ok(play(w, 'act_obligation_fulfill', {targets:{id, goods:draw.product}}, w.partner));
  const back = roundTrip(w, '代采履约');
  assert.equal(back.state.obligations.rows.find((r) => r.id === id).status, 'fulfilled');
  moveTo(back, back.partner, place);
  assert.throws(() => takeWriter(back.engine, back.state, commissioned, { phase: PHASE.admit }));
  assert.equal(normal(back), 2);
  conserved(back, '代采');
  t.diagnostic(JSON.stringify({place, id, draw:draw.product, coin}));
});
