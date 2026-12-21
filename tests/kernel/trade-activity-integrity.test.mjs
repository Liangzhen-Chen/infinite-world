// 12-07 盲审 Q1-2/3/4（fix/trade-activity-integrity；李白 12-08 裁定）：挂得出的单就交得了货；居民拿主意时提交的事务事件一条不丢；到期按当时的世界结算。
// 真实开局与真实入口，不 mock；前提经账本、存放、持有的正式写者造。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../../server-plugin/index.mjs';
import { collectEvents, runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { isPiece, lotSpot, openAccount, parseAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { deliverable, offerOrNull, postOffer, renewOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { householdOf, marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { atHand } from '../../server-plugin/rules/place/reach.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { sourceHere, vesselHoldsDrawn } from '../../server-plugin/rules/place/resource-field.mjs';
import { holdersOf } from '../../server-plugin/rules/social/holdings.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { unslowedPieces } from '../../server-plugin/rules/travel/trip.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { express } from '../support/express.mjs';
import { openWorld, rowsOf, townOf } from '../support/alive1-world.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { accountsOf, postStockTake } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const WELL = 'bld_well_bs';
const KITCHEN = 'bld_lq_kitchen';
const JAR = 'res_clay_pot';
const POT = 'res_cooking_pot';
const WATER = 'res_water';
const COIN = 'res_coin_civic';
const OATS = 'res_oats';
const FLOUR = 'res_oat_flour';
const NEEDS = ['status_hungry', 'status_salt_deficit', 'status_sleepy', 'status_thirsty'];

const now = (g) => clockMinute(g.engine, g.state);
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));
const tx = (g, f) => ok(runTransaction(g.engine, g.state, f));
const move = (g, who, place) => ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: place }] }));
const lots = (g, holder, resource) => accountsOf(g.engine, g.state, holder).filter((a) => a.resource === resource && a.balance > 0);
const sumOf = (g, holder, resource) => lots(g, holder, resource).reduce((n, a) => n + a.balance, 0);
const due = (g, who) => g.state.activities?.[who]?.due;
const finish = (g, who) => ok(g.advance(due(g, who) - now(g)));
const failures = (g, who) => g.logBook.entries.filter((e) => e.kind === 'event' && e.ok === false && e.actor === who);

/** 经账本给一批货（器具来源 src_genesis，水来源 src_take）。 */
function give(g, who, resource, qty) {
  let account = '';
  const water = resource === WATER;
  tx(g, (t) => {
    account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: water ? 'src_take' : 'src_genesis', resource, qty }, { account, delta: qty }], reason: water ? 'verb_take' : 'verb_grant' }, t);
  });
  return account;
}

/** 规则层挂单（居民同一入口）。 */
function offerFrom(g, from, wantTo, expiresAtMinute = null) {
  let offer;
  const r = runTransaction(g.engine, g.state, (t) => { offer = postOffer(g.engine, g.state, { from, qty: 1, wantTo, wantQty: 3, expiresAtMinute }, t); });
  return { ...r, offer };
}

/** 一位在井边的居民：一只散货空罐、一户铜钱。 */
async function seller(tag) {
  const { g, residents } = await openWorld(root(tag));
  const who = residents.find((r) => g.state.activities?.[r] === undefined);
  move(g, who, WELL);
  return { g, who, jar: give(g, who, JAR, 1), coin: give(g, who, COIN, 5) };
}

const renew = (g, o) => runTransaction(g.engine, g.state, (t) => { renewOffer(g.engine, g.state, { offer: o.id, by: o.maker, expiresAtMinute: o.expiresAtMinute + 60 }, t); });
const refusedFor = (r, reason) => assert.deepEqual([r.ok, r.code, r.facts?.reason], [false, 'E-ACT-PRECONDITION', reason], `${r.code} ${JSON.stringify(r.facts)}`);

test('1. 挂单后把货放下了：账户与数量都没变，但交不了手；应单前预判为否、续期拒、放下的货也挂不出新单', async () => {
  const { g, who, jar, coin } = await seller('trade-down-');
  const posted = offerFrom(g, jar, coin, now(g) + 600);
  ok(posted);
  assert.equal(deliverable(g.engine, g.state, posted.offer), true, '前提：随身的空罐交得了货');
  ok(g.submitProposal({ effects: [{ op: 'stow', actor: who, account: jar, qty: 1, direction: 'stowdir_put' }] }));
  assert.deepEqual([sumOf(g, who, JAR) > 0, lotSpot(g.engine, g.state, jar) !== null], [true, true], '前提：同一账户放在了脚下');
  assert.equal(deliverable(g.engine, g.state, offerOrNull(g.engine, g.state, posted.offer.id)), false);
  refusedFor(renew(g, posted.offer), 'why_already_put_down');
  refusedFor(offerFrom(g, jar, coin, now(g) + 600), 'why_already_put_down');
});

test('2. 空罐挂了单又装了水：交不了手；装着水的罐也挂不出新单', async () => {
  const { g, who, jar, coin } = await seller('trade-wet-');
  const posted = offerFrom(g, jar, coin, now(g) + 600);
  ok(posted);
  give(g, who, WATER, 50000);
  assert.equal(vesselHoldsDrawn(g.engine, g.state, { holder: who, account: jar, balance: 1n, qty: 1n, instance: null }), true, '前提：水装在这只罐里');
  assert.equal(deliverable(g.engine, g.state, posted.offer), false);
  refusedFor(renew(g, posted.offer), 'why_vessel_not_empty');
  refusedFor(offerFrom(g, jar, coin, now(g) + 600), 'why_vessel_not_empty');
});

test('3. 随身实例可作出物，收货不能并入另一件实例', async () => {
  const probe = await init(express.Router(), { saveRoot: root('trade-piece-probe-') });
  const origins = probe.menu(null).affordances.find((x) => x.act === 'act_choose_origin').slots.origin.length;
  let found;
  for (let origin = 0; found === undefined && origin < origins; origin += 1) {
    const g = await init(express.Router(), { saveRoot: root('trade-piece-') });
    const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
    if (!a.slots.lodge.some((_, lodge) => g.act({ act: a.act, slots: { species: 0, origin, place: 0, lodge } }).ok)) continue;
    const who = controlledEntities(g.engine, g.state)[0];
    const piece = accountsOf(g.engine, g.state, who).find((x) => x.balance > 0 && isPiece(g.engine, x.account) && lotSpot(g.engine, g.state, x.account) === null
      && holdersOf(g.engine, g.state, parseAccount(g.engine, x.account).key.slice('lot_i_'.length)).length > 0);
    if (piece !== undefined) found = { g, who, piece: piece.account };
  }
  assert.ok(found, '前提：有一个来历带着挂持有边的单件器物');
  const { g, who, piece } = found;
  const coin = give(g, who, COIN, 5);
  const stow = Object(ruleValue(g.engine.docData, 'social', 'stow'));
  const edge = holdersOf(g.engine, g.state, parseAccount(g.engine, piece).key.slice('lot_i_'.length))[0];
  const simple = edge.kind === stow.carryKind && edge.holder === who;
  const result = offerFrom(g, piece, coin, now(g) + 600);
  if (simple) ok(result);
  else refusedFor(result, 'why_held_piece');
  refusedFor(offerFrom(g, coin, piece, now(g) + 600), 'why_held_piece');
  assert.equal((g.state.tradeOffers?.offers ?? []).filter((o) => o.maker === who).length, Number(simple));
});

test('4. 居民到家安顿：调度里拿主意时搬动的每一件货都进事件日志（一件不丢、一件不重记）', async () => {
  const { g, residents } = await openWorld(root('trade-events-'));
  const stored = (r, resource) => atHand(g.engine, g.state, r).filter((x) => x.includes(`/${resource}/`) && !x.startsWith(`${r}/`));
  const who = residents.find((r) => g.state.activities?.[r] === undefined && placeOf(g.engine, g.state, r) === rowsOf(g)[r].homePlace
    && householdOf(g.engine, g.state, r).house !== null && stored(r, POT).length > 0 && stored(r, JAR).length > 0 && marketOf(g.engine, g.state, r) !== null);
  assert.ok(who, '前提：找得到在家、家里放着锅罐的居民');
  const house = householdOf(g.engine, g.state, who).house;
  for (const account of [...stored(who, POT), ...stored(who, JAR)]) {
    const qty = accountsOf(g.engine, g.state, house).find((x) => x.account === account).balance;
    ok(g.submitProposal({ effects: [{ op: 'stow', actor: who, account, qty, direction: 'stowdir_pick' }] }));
  }
  give(g, who, WATER, 6000);
  tx(g, (t) => {
    for (const status of NEEDS) {
      if (g.state.statuses?.[who]?.[status] === undefined) addStatus(g.engine, g.state, who, status, status, t, now(g));
      setSeverity(g.engine, g.state, who, status, 0n, t);
    }
    writePath(g.state, g.engine.P.minds_wake(who), now(g) + 1, t);
  });
  const before = sumOf(g, house, WATER);
  const mark = g.logBook.entries.length;
  ok(g.advance(1));
  // 放下要花工夫（与玩家存放同一个原语，李白 12-13 批）：这一分钟他拿定主意开始放，水还没落户；做到这件事到期才交给家户。
  const doing = (g.state.activities?.[who]?.effects ?? []).map((e) => e.op);
  assert.ok(doing.length > 1 && doing.at(-1) === 'time' && doing.slice(0, -1).every((op) => op === 'stow'), `前提：他手上是一条条 stow 加工夫（${doing}）`);
  assert.equal(sumOf(g, house, WATER), before, '前提：工夫没花完，水还没落户');
  ok(g.advance(g.state.activities[who].due - now(g)));
  const moved = sumOf(g, house, WATER) - before;
  assert.ok(moved >= 6000, `前提：这一分钟里他把水放下交给了家户（${moved}）`);
  const logged = g.logBook.entries.slice(mark).filter((e) => e.verb === 'verb_stow').flatMap((e) => e.payload.legs)
    .filter((l) => l.account?.startsWith(`${house}/`) && l.account.includes(`/${WATER}/`)).reduce((n, l) => n + Number(l.delta), 0);
  assert.equal(logged, moved, '家户水账的变动与事件日志逐件对得上');
});

test('5. 事件收集：只收提交成功的事务、按提交次序；同一世界不嵌套；中途抛错不留收集簿', async () => {
  const { g, residents } = await openWorld(root('trade-sink-'));
  const who = residents[0];
  const grant = (qty) => runTransaction(g.engine, g.state, (t) => {
    const account = openAccount(g.engine, g.state, who, { kind: JAR }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: JAR, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  });
  const events = collectEvents(g.engine, g.state, () => {
    ok(grant(1));
    const rolled = runTransaction(g.engine, g.state, (t) => {
      const account = openAccount(g.engine, g.state, who, { kind: JAR }, 'purpose_general', t);
      post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: JAR, qty: 9 }, { account, delta: 9 }], reason: 'verb_grant' }, t);
      post(g.engine, g.state, { legs: [{ account, delta: -10 }, { sink: 'sink_loss', resource: JAR, qty: 10 }], reason: 'verb_take' }, t);
    });
    assert.equal(rolled.ok, false, '前提：第二笔整笔撤回');
    ok(grant(2));
  });
  assert.deepEqual(events.map((e) => Object(e.payload).legs.find((l) => l.account !== undefined).delta), ['1', '2']);
  assert.throws(() => collectEvents(g.engine, g.state, () => { collectEvents(g.engine, g.state, () => {}); }), /nested event collection/);
  assert.throws(() => collectEvents(g.engine, g.state, () => { throw new Error('boom'); }), /boom/);
  assert.deepEqual(collectEvents(g.engine, g.state, () => {}), [], '抛错之后还能照常收集');
});

const drawOf = (actor, more = {}) => ({ op: 'take', actor, place: WELL, stock: 'mat_water', method: 'hmethod_draw_liquid', effortMinutes: 5, ...more });

test('6. 打水途中井水少了：到期按剩下的取到，不整笔作废', async () => {
  const { g, residents } = await openWorld(root('trade-short-'));
  const [a, b] = residents.filter((r) => g.state.activities?.[r] === undefined);
  move(g, a, WELL);
  give(g, a, POT, 1);
  const had = sumOf(g, a, WATER);
  ok(startActivity(g.engine, g.state, { actor: a, effects: [drawOf(a)] }, a));
  const src = sourceHere(g.engine, g.state, a, WELL, 'mat_water');
  tx(g, (t) => postStockTake(g.engine, g.state, { unit: src.unit, stockResource: src.stockResource, product: src.product, qty: src.available - 3n, holder: b, reason: 'verb_take' }, t));
  finish(g, a);
  const got = sumOf(g, a, WATER) - had;
  assert.ok(got > 0 && got <= 3, `取到 ${got}`);
  assert.deepEqual(failures(g, a), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('7. 时限与耗时只在开工时定：取用的投入超过时限开工即拒、恰好等于就开工并取到水；走路的耗时开工时算定，路上背重了（按此刻算要走更久）到期照样走到', async () => {
  const { g, residents } = await openWorld(root('trade-trip-'));
  const away = (r) => { try { return walkMinutes(g.engine, g.state, r, WELL); } catch { return 0; } };
  const town = governorOf(g.engine, g.state, WELL).org;
  const free = residents.filter((r) => g.state.activities?.[r] === undefined && townOf(g, r) === town).sort((x, y) => away(y) - away(x));
  assert.ok(free.length >= 2, '前提：本聚落有两位手上没事的居民');
  const [walker, drawer] = [free[0], free.at(-1)];
  // (一) 走路：耗时在开工那一刻按当时的负重算定（取用必须到场，不再替人算往返；李白 12-11 收口三裁定 a）。
  const planned = walkMinutes(g.engine, g.state, walker, WELL);
  assert.ok(planned > 1, '前提：离井有一段路');
  const t0 = now(g);
  ok(startActivity(g.engine, g.state, { actor: walker, effects: [{ op: 'walk', actor: walker, place: WELL }] }, walker));
  assert.equal(due(g, walker) - t0, planned, '到期时刻 = 开工时算定的步行分钟');
  // (二) 纯劳作的时限：另一位居民已在井边，取用时间 = 投入的 5 分钟；时限少一分钟开工即拒，恰好等于就开工。
  move(g, drawer, WELL);
  give(g, drawer, POT, 1);
  const early = startActivity(g.engine, g.state, { actor: drawer, effects: [drawOf(drawer, { maxMinutes: 4 })] }, drawer);
  refusedFor(early, 'why_outing_too_long');
  ok(startActivity(g.engine, g.state, { actor: drawer, effects: [drawOf(drawer, { maxMinutes: 5 })] }, drawer));
  assert.equal(due(g, drawer) - t0, 5, '取用时间 = 投入的分钟（不含走路）');
  // 路上背重了：按此刻的负重再算，这段路要走更久（或根本走不动）。
  const massKg = Number(dim(g.engine, g.state, 'item', 'item_oats', 'massKg').value);
  give(g, walker, OATS, unslowedPieces(g.engine, g.state, walker, massKg, 1000000) + Math.round(20 / massKg));
  const slower = (() => { try { return walkMinutes(g.engine, g.state, walker, WELL); } catch { return Infinity; } })();
  assert.ok(slower > planned, `前提：背重了，按此刻算要走 ${slower} 分钟，超过开工时算定的 ${planned}`);
  const mark = g.logBook.entries.length;
  const dueOf = { [walker]: due(g, walker), [drawer]: due(g, drawer) };
  const settled = {
    [walker]: () => {
      assert.equal(now(g) - t0, planned, '照开工时算定的分钟到期');
      assert.equal(placeOf(g.engine, g.state, walker), WELL, '路照样走到了');
    },
    [drawer]: () => {
      // 人在自己住处的会随手把打来的水放下交给家户，所以核取水这笔账本事件，不核身上还剩多少。
      const drawn = g.logBook.entries.slice(mark).filter((e) => e.verb === 'verb_take').flatMap((e) => e.payload.legs)
        .filter((l) => l.account?.startsWith(`${drawer}/`) && l.account.includes(`/${WATER}/`)).reduce((n, l) => n + Number(l.delta), 0);
      assert.ok(drawn > 0, '水照样打到了');
    },
  };
  for (const id of [walker, drawer].sort((x, y) => dueOf[x] - dueOf[y])) {
    if (dueOf[id] > now(g)) ok(g.advance(dueOf[id] - now(g)));
    assert.deepEqual(failures(g, id), []);
    settled[id]();
  }
});

test('8. 做工途中原料换了批次：到期按手上实有的账户取料，照样做成', async () => {
  const { g, residents } = await openWorld(root('trade-lot-'));
  const who = residents.find((r) => g.state.activities?.[r] === undefined);
  move(g, who, KITCHEN);
  give(g, who, OATS, 2000);
  const flour = sumOf(g, who, FLOUR);
  ok(startActivity(g.engine, g.state, { actor: who, effects: [{ op: 'craft', actor: who, recipe: 'recipe_pound_oat_meal', batches: 1 }] }, who));
  const carried = lots(g, who, OATS).filter((a) => lotSpot(g.engine, g.state, a.account) === null);
  let fresh = '';
  tx(g, (t) => {
    fresh = openAccount(g.engine, g.state, who, { kind: OATS }, 'purpose_general', t);
    for (const a of carried) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { account: fresh, delta: a.balance }], reason: 'verb_stow' }, t);
  });
  assert.ok(carried.length > 0 && carried.every((a) => a.account !== fresh), '前提：开工时的批次已经空了');
  finish(g, who);
  assert.equal(sumOf(g, who, FLOUR) - flour, 2000);
  assert.deepEqual(failures(g, who), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
