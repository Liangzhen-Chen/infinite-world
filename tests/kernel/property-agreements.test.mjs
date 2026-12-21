import { PHASE, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { isMedium, takePairs, physicalItemOf } from '../../server-plugin/rules/economy/ledger.mjs';
import { holdersOf, openHolding, transferHolding } from '../../server-plugin/rules/social/holdings.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { commission } from '../../server-plugin/rules/economy/obligations.mjs';
import { AWAY } from '../../server-plugin/rules/lifecycle/terminate.mjs';
import { wearOnce } from '../../server-plugin/rules/item/wear.mjs';
import { believedDraws, knownPlaces, onAway, onPlaced, seeGoods } from '../../server-plugin/rules/social/observer.mjs';
import { unloadSteps } from '../../server-plugin/rules/act/mind.mjs';
import { supplyStep } from '../../server-plugin/rules/act/work-mind.mjs';
import { needCourses, dailyMemory } from '../../server-plugin/rules/status/need.mjs';
import { householdOf, ownedCount } from '../../server-plugin/rules/economy/surplus.mjs';
import { goodsSpare, readyToSell, wantsOf } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { stowWriter } from '../../server-plugin/rules/place/stow.mjs';
import { atOwnHome } from '../../server-plugin/rules/place/reach.mjs';
import { saleStock } from '../../server-plugin/rules/economy/trade.mjs';
import { suppliesVessel, drawHere, vesselOf, directStock, gatherHere, takeWriter, takeInterrupted } from '../../server-plugin/rules/place/resource-field.mjs';
import { addPartner, card, carried, direction, laid, chooseOrigin, conserved, edges, facilityOf, liquidAt, walkTo, fork, instancePrefix, moveTo, now, ok, once, openBare, play, rebase, roundTrip, snap, spot, stow, total, tx, wornKind } from '../support/consol6-matrix.mjs';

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
  const mutant = fork(rebase(g));
  const edge = holdersOf(mutant.engine, mutant.state, item.key.slice(instancePrefix(g).length))[0];
  let wrong = '';
  ok(tx(mutant, (t) => { wrong = transferHolding(mutant.engine, mutant.state, edge.id, mutant.who, t); }));
  assert.ok(conservationCheck(mutant.engine, mutant.state).some((v) => 'account' in v && v.account === wrong), '回拨携带边必须检出');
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
  const post = card(g, 'act_obligation_post');
  const site = post.slots.source.indexOf(place);
  assert.ok(site >= 0);
  const products = post.cascade.want.allow[site].map((i) => post.slots.want[i]);
  assert.ok(products.includes(draw.product));
  assert.ok(post.slots.source.every((p) => knownPlaces(g.engine,g.state,g.who,now(g)).includes(p) && directStock(g.engine,g.state,p)));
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
  // 对照分支只变更持有边或终止当事人，不改变普通取用或补充余额。
  const copy = rebase(w);
  const restricted = fork(copy);
  const kind = Object(ruleValue(g.engine.docData, 'polity', 'restrictedTenures'))[0];
  ok(tx(restricted, (t) => openHolding(restricted.engine, restricted.state, { kind, holder: restricted.partner, subject:place, terms:{} }, t)));
  assert.throws(() => commission(restricted.engine, restricted.state, id, restricted.partner, place, draw.product, 1));
  assert.equal(normal(restricted), 2);
  assert.ok(!card(restricted, 'act_obligation_post').slots.source?.includes(place));
  const old = snap(restricted);
  assert.equal(play(restricted, 'act_obligation_post', { targets:{want:draw.product, source:place}, numbers:{qty:2,reward:1,minutes:30,duration:30} }).ok, false);
  assert.equal(snap(restricted),old);
  for (const person of [w.who, w.partner]) {
    const dead = fork(copy);
    ok(tx(dead, (t) => die(dead.engine, dead.state, person, {cause:'verb_death_status',source:null}, t)));
    assert.throws(() => commission(dead.engine, dead.state, id, dead.partner, place, draw.product, 1));
    conserved(dead, '去世');
  }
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

test('同户空器取放不改余量，有单不卸待售件，急需时保住最后一件随身容器', async (t) => {
  const g = fork(await base());
  const { engine:e, state:s } = g;
  for (const id of Object.keys(s.minds).sort()) {
    const house = householdOf(e,s,id).house;
    if (!house || !atOwnHome(e,s,id)) continue;
    const stock = laid(g,house).filter((a) => a.zone === spot(g,id) && a.key.startsWith(instancePrefix(g)));
    const pair = stock.filter((a) => stock.some((b) => a !== b && b.resource === a.resource)
      && takePairs(e).some(({ product }) => suppliesVessel(e,s,a.resource,product)));
    if (pair.length < 2) continue;
    const r = pair[0].resource;
    const courses = needCourses(e,s,id,now(g));
    const urgent = courses.map((c) => ({ ...c, s: 100000000n }));
    const spare = () => goodsSpare(e,s,id,r,urgent);
    const before = spare();
    if (!before) continue;
    const orders = { [r]: '1' };
    const change = (effect) => ok(tx(g, (t) => { stowWriter(e,s,effect,{phase:PHASE.admit}).write(t); }));
    const pick = (a) => change({op:'stow',actor:id,account:a.account,qty:1,direction:direction(g,'pick')});
    const unload = (want) => unloadSteps(e,s,id,null,want).filter((step) =>
      carried(g,id).some((a) => a.resource === r && a.account === step.account));
    pick(pair[0]);
    assert.equal(spare(),before);
    assert.equal(unload(orders).length,0);
    assert.equal(supplyStep(e,s,id,orders,urgent),null);
    assert.equal(readyToSell(e,s,id,r,urgent),0n);
    const [put] = unload({});
    assert.ok(put);
    change(put);
    assert.equal(spare(),before);
    pick(pair[0]);
    pick(pair[1]);
    assert.equal(readyToSell(e,s,id,r,urgent),1n);
    assert.equal(unload(orders).length,1);
    assert.equal(unload({}).length,2);
    conserved(g,'取放前后');
    t.diagnostic([id,house,r,...pair.map((a) => a.key),String(before)].join(' '));
    return;
  }
  assert.fail('没有找到同户可取放的两件容器');
});

test('补回原件数量后原地等候保留记忆，主动离场、落位、见货或日结才销缺', async () => {
  const g = fork(await base());
  const { engine:e, state:s, who:id } = g;
  const items = e.registry.tables.get('item').rows;
  const a = carried(g).find(({resource, key}) => {
    const row = items[physicalItemOf(e,resource)];
    return key.startsWith(instancePrefix(g)) && row?.wearPerUse > 0 && row.breaksInto && carried(g,g.partner).some(b => b.resource === resource);
  });
  assert.ok(a);
  const item = physicalItemOf(e,a.resource);
  const had = ownedCount(e,s,id,a.resource);
  const wanted = w => wantsOf(w.engine,w.state,id,item);
  const uses = Math.ceil(1/items[item].wearPerUse);
  let broken = false;
  for (let i=0; i<uses && !broken; i++) {
    ok(tx(g,t => { broken = wearOnce(e,s,{holder:id,account:a.account,item,had},t); }));
  }
  assert.ok(broken);
  assert.equal(ownedCount(e,s,id,a.resource),had-1n);
  ok(tx(g,t => onPlaced(e,s,id,t)));
  assert.equal(wanted(g),had,'未补足时观察不清除');
  const coin = carried(g).find(l => isMedium(e,l.resource)).resource;
  const goods = card(g,'act_offer_post',g.partner).slots.goods.indexOf(a.resource);
  assert.ok(goods>=0);
  ok(play(g,'act_offer_post',{slots:{goods},targets:{goods:a.resource,want:coin},numbers:{qty:1,wantQty:1,minutes:30}},g.partner));
  const offer = s.tradeOffers.offers.find(o => o.maker === g.partner);
  ok(play(g,'act_offer_accept',{targets:{offer:offer.id}}));
  assert.equal(ownedCount(e,s,id,a.resource),had);
  assert.equal(wanted(g),had);
  ok(startActivity(e,s,{actor:id,effects:[{op:'time',minutes:1}]},id));
  ok(g.advance(1));
  assert.equal(wanted(g),had);
  assert.equal(readyToSell(e,s,id,a.resource,needCourses(e,s,id,now(g))),0n);
  for (const [label,observe] of Object.entries({
    离场: (w,t) => onAway(e,w.state,id,t,AWAY.leaving),
    落位: (w,t) => onPlaced(e,w.state,id,t),
    会面看货: (w,t) => seeGoods(e,w.state,id,now(w),t),
    日结: (w,t) => dailyMemory(e,w.state,id,now(w),t),
  })) {
    const w = fork(rebase(g));
    ok(tx(w,t => observe(w,t)));
    assert.equal(wanted(w),0n,label);
    conserved(w,label);
  }
});

test('地上有同种空器与盛物器时，备货只挑空器；盛物仍能正常拿取', async () => {
  const g = fork(await base());
  const {engine:e,state:s,who:id} = g;
  const well = facilityOf(g);
  const draw = liquidAt(g,well);
  const vessels = carried(g).filter(a => vesselOf(e,s,a.account));
  const pair = vessels.filter(a => suppliesVessel(e,s,a.resource,draw.product) && vessels.some(b => b!==a && b.resource===a.resource));
  assert.equal(pair.length,2);
  for(const other of vessels.filter(a => !pair.includes(a))) ok(stow(g,other.account,1,'put'));
  walkTo(g,well);
  const fill = drawHere(e,s,id,well,draw);
  assert.ok(fill && fill.qty>=1);
  ok(g.submitProposal({effects:[{op:'take',actor:id,place:well,stock:draw.stock,method:fill.effect.method,effortMinutes:1,maxQty:1}]}));
  const resource = pair[0].resource;
  for(const a of carried(g).filter(a=>a.resource===resource)) ok(stow(g,a.account,1,'put'));
  const floor = laid(g).filter(a=>a.zone===well && a.resource===resource);
  assert.equal(floor.length,2);
  const full = floor.find(a=>!saleStock(e,s,a.account));
  const empty = floor.find(a=>saleStock(e,s,a.account));
  assert.ok(full && empty);
  const courses = needCourses(e,s,id,now(g));
  const order = {[resource]:'2'};
  assert.equal(goodsSpare(e,s,id,resource,courses),1n);
  const next = () => supplyStep(e,s,id,order,courses)?.[0];
  assert.equal(next()?.account,empty.account);
  ok(stow(g,empty.account,1,'pick'));
  assert.notEqual(next()?.account,full.account);
  ok(stow(g,full.account,1,'pick'));
  assert.equal(carried(g).find(a=>a.resource===draw.product)?.balance,1);
  conserved(g,'盛物器拿回');
});
