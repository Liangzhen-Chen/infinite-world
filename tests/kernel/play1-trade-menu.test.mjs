// PLAY1 买卖入口（李白 12-02 批）：挂单 / 应单 / 撤单经通用菜单动作（core.json 行 + 效果族 + 原语 offer.*），候选从自己账户、资源词表与要约账簿派生。
// 真实引擎、真实世界数据，不 mock。前提由真实入口造：开局走 g.act，居民经真实物化（residentsOf）建出，起始之外的货经真实 post（src_genesis）入账，
// 居民经规则层 postOffer 挂单（NPC 入口，无化身锁）；玩家一律走 g.act（同网页上行的意图形状）。期望值按规则手算，不抄引擎读数。
import { saltCushion } from '../support/alive1-world.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readWorld, init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { openAccount, post, lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { valuation } from '../../server-plugin/rules/economy/valuation.mjs';
import { postOffer, acceptOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { residentsOf } from '../../server-plugin/rules/gen/residents.mjs';
import { siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { accountsOf, tradeRecords } from '../support/ledger-num.mjs';
import { STANDS, standsUntil } from '../support/offer-window.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const RAW = readWorld();
const VOCAB = RAW.vocabDoc.families;
const ROWS = Object.assign({}, ...RAW.actionDocs);
const COIN = 'res_coin_civic';
const RATION = 'res_ration';
const ITEM = VOCAB.resource.entries[RATION].item;
const TRADE_GROUP = ROWS.act_offer_post.menu.group;

const zoneOf = (g, id) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', id, 'pos').value);
const sumOf = (g, who, res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res).reduce((s, a) => s + a.balance, 0);
const acct = (g, who, res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res && a.balance > 0).reduce((x, y) => (y.balance > x.balance ? y : x)).account;
const worth = (g, place) => valuation(g.engine, g.state, ITEM, { place, basis: COIN });
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v)));
const offer = (g, id) => [...g.state.tradeOffers.offers, ...Object.values(g.state.tradeOffersClosed ?? {})].find((o) => o.id === id);
const entry = (g, act) => g.menu(null).affordances.find((a) => a.act === act);
const rule = (g, fn, args) => { let out; const r = runTransaction(g.engine, g.state, (tx) => { out = fn(g.engine, g.state, args, tx); }); return { ...r, out }; };

function spawn(g) {
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  ok(g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }));
  return controlledEntities(g.engine, g.state)[0];
}
function residentAt(g, place) {
  /** @type {readonly string[]} */
  let got = [];
  ok(runTransaction(g.engine, g.state, (tx) => { got = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, place), tx); }));
  const a = got.find((x) => zoneOf(g, x) !== null);
  assert.ok(a, `前提：${place} 一带有物化出来、有位置的居民`);
  return a;
}
/** 经开局来源给 who 入账 qty 件 res（真实 post）；入不了账即整笔回滚、返回 false。 */
function tryGrant(g, who, res, qty) {
  return runTransaction(g.engine, g.state, (tx) => {
    const account = openAccount(g.engine, g.state, who, { kind: res }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  }).ok === true;
}
const grant = (g, who, res, qty) => assert.ok(tryGrant(g, who, res, qty), `前提：${who} 入账 ${res}`);
/** 化身与一个居民在同一处，居民名下另有口粮与铜钱。 */
async function world(tag) {
  const g = await init(express.Router(), { saveRoot: root(tag) });
  const avatar = spawn(g);
  const npc = residentAt(g, zoneOf(g, avatar));
  const place = zoneOf(g, npc);
  for (const res of [COIN, RATION]) grant(g, npc, res, 20);
  // 开局存盐按户错峰（李白 12-04 裁定）：口粮也含盐，居民家里盐少时守卫会不许卖口粮；前提补足存盐，让他们手上的口粮确有富余。
  grant(g, npc, 'res_salt', saltCushion(g, npc));
  ok(g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: place }] }));
  assert.equal(zoneOf(g, avatar), place, '前提：化身走到居民所在');
  return { g, avatar, npc, place };
}

test('1 菜单：有化身即有挂单（出物 = 随身实物账户，求物 = 资源词表里带物品字段的条目，含铜钱）；没有要约时不出应单、撤单；视图 offers 为空', async () => {
  const { g } = await world('trade-menu-1-');
  const m = g.menu(null);
  const post0 = m.affordances.find((a) => a.act === 'act_offer_post');
  assert.ok(post0, '挂单应在菜单里');
  assert.equal(post0.group, TRADE_GROUP);
  // 收口四（李白 12-13 批）：换不了主的资源（资源行 transferable 不是 tr_free）挂单写者必拒，不列；其余带物品字段的条目全在。
  const free = new Set(g.engine.docData.tableDocs.economyResources.rows.filter((r) => r.value.transferable === 'tr_free').map((r) => r.key));
  const physical = Object.keys(VOCAB.resource.entries).filter((k) => typeof VOCAB.resource.entries[k].item === 'string' && free.has(k)).sort();
  assert.deepEqual([...post0.slots.want], physical);
  assert.ok(post0.slots.want.includes(COIN), '铜钱可求');
  assert.deepEqual(Object.keys(post0.numbers).sort(), ['minutes', 'qty', 'wantQty']);
  assert.equal(m.affordances.some((a) => a.act === 'act_offer_accept' || a.act === 'act_offer_cancel'), false);
  assert.deepEqual(m.offers, []);
});

test('2 应单：居民挂公开要约，同地化身菜单与视图都看到它（不出挂单人、账户串）；按候选 id 应单成交，两腿手算、守恒，估值从未知变成成交价；成交后应单消失', async () => {
  const { g, avatar, npc, place } = await world('trade-menu-2-');
  const coin = sumOf(g, avatar, COIN);
  assert.ok(coin >= 1, '前提：化身随身有铜钱');
  assert.equal(worth(g, place).value.known, false, '前提：此地口粮尚无成交行情');
  const till = standsUntil(g);
  ok(rule(g, postOffer, { from: acct(g, npc, RATION), qty: 2, wantTo: acct(g, npc, COIN), wantQty: 1, expiresAtMinute: till }));
  const m = g.menu(null);
  // 挂单视野的整行（收口五）：摆着的单不是还价（counter 假、thread 为 null：不在哪一串里）；每张单都有期限——到期时刻是挂的时候给的那个数，同一分钟里看，离到期正好还有 STANDS 分钟。
  // 挂单人在场、交得出，化身也付得起：不带 makerAway、makerCannot、cannot；不是自己说的话，不带 heardIn。
  assert.deepEqual(m.offers, [{ id: 'offer_0', mine: false, place, give: { resource: RATION, qty: '2' }, want: { resource: COIN, qty: '1' }, counter: false, thread: null, expiresAtMinute: till, expiresIn: STANDS }]);
  assert.deepEqual([...entry(g, 'act_offer_accept').slots.offer], ['offer_0']);
  assert.equal(entry(g, 'act_offer_cancel'), undefined, '别人的单不能撤');
  const before = [sumOf(g, npc, RATION), sumOf(g, npc, COIN), sumOf(g, avatar, RATION), coin];
  ok(g.act({ act: 'act_offer_accept', targets: { offer: 'offer_0' } }));
  assert.deepEqual([sumOf(g, npc, RATION), sumOf(g, npc, COIN), sumOf(g, avatar, RATION), sumOf(g, avatar, COIN)], [before[0] - 2, before[1] + 1, before[2] + 2, before[3] - 1]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  assert.equal(offer(g, 'offer_0').status, 'filled');
  assert.deepEqual(tradeRecords(g.engine, g.state).map((r) => [r.parties, r.legs.map((l) => [l.giver, l.resource, l.qty])]), [[[npc, avatar], [[npc, RATION, 2], [avatar, COIN, 1]]]]);
  assert.deepEqual(worth(g, place).value, { known: true, value: 1 / 2, gaps: [] });
  assert.equal(entry(g, 'act_offer_accept'), undefined);
  assert.deepEqual(g.menu(null).offers, []);
});

test('3 应单付不起：余额不够即拒，带「数量不够」与实有、所需；状态不动。不在要约所在地即看不到这条要约', async () => {
  const { g, avatar, npc, place } = await world('trade-menu-3-');
  const coin = sumOf(g, avatar, COIN);
  assert.equal(accountsOf(g.engine, g.state, avatar).filter((a) => a.resource === COIN).length, 1, '前提：化身只有一户铜钱');
  ok(rule(g, postOffer, { from: acct(g, npc, RATION), qty: 1, wantTo: acct(g, npc, COIN), wantQty: coin + 1, expiresAtMinute: standsUntil(g) }));
  const snap = canonical(g.state);
  // 收口四（李白 12-13 批）：付不起的单不进应单候选；挂单视野照列这张单并标明本人付不出的原因，「此刻做不了」里也有；同一件事直接交应单写者，照原样被拒。
  assert.equal((entry(g, 'act_offer_accept')?.slots.offer ?? []).includes('offer_0'), false, '付不起的单不进应单候选');
  const short = { code: 'E-ACT-PRECONDITION', facts: { reason: 'why_not_enough', have: coin, want: coin + 1 } };
  assert.deepEqual(g.menu(null).offers.find((o) => o.id === 'offer_0')?.cannot, short, '挂单视野照列并标明付不起');
  assert.ok(g.menu(null).unavailable.some((u) => u.act === 'act_offer_accept' && u.slots.offer === 'offer_0' && u.facts.reason === 'why_not_enough'), JSON.stringify(g.menu(null).unavailable));
  const r = g.submitProposal({ effects: [{ op: 'offer.accept', offer: 'offer_0', from: acct(g, avatar, COIN) }] });
  assert.deepEqual([r.ok, r.code, r.facts], [false, 'E-ACT-PRECONDITION', { reason: 'why_not_enough', have: coin, want: coin + 1 }]);
  assert.equal(canonical(g.state), snap, '被拒不写状态');
  assert.equal(sumOf(g, avatar, COIN), coin);
  // 走开：要约挂在原地，别处看不到也应不了。
  const away = entry(g, 'act_walk').slots.place.find((p) => p !== place);
  ok(g.act({ act: 'act_walk', targets: { place: away } }));
  assert.notEqual(zoneOf(g, avatar), place);
  assert.equal(entry(g, 'act_offer_accept'), undefined);
  assert.deepEqual(g.menu(null).offers, []);
});

test('4 挂单与撤单：玩家拿随身铜钱求一种自己没有的实物，挂单时开零余额收货户；视图列为自己的、出撤单；居民应单后货进这一户；再挂一单撤回，撤单消失', async () => {
  const { g, avatar, npc } = await world('trade-menu-4-');
  // 求物：化身名下没有账户、能经开局来源入账给居民的一种实物（逐个试真实入账，取第一个成的；不写死代号）。
  const held = new Set(accountsOf(g.engine, g.state, avatar).map((a) => a.resource));
  const WANT = entry(g, 'act_offer_post').slots.want.filter((r) => !held.has(r)).find((r) => tryGrant(g, npc, r, 20));
  assert.ok(WANT, '前提：有化身没有、居民可以有的实物');
  ok(g.act({ act: 'act_offer_post', targets: { goods: COIN, want: WANT }, numbers: { qty: 1, wantQty: 2, minutes: STANDS } }));
  const o = offer(g, 'offer_0');
  assert.deepEqual([o.maker, o.give.resource, Number(o.give.qty), o.want.resource, Number(o.want.qty), o.status], [avatar, COIN, 1, WANT, 2, 'open']);
  const opened = accountsOf(g.engine, g.state, avatar).find((a) => a.account === o.want.toAccount);
  assert.deepEqual([opened?.resource, opened?.balance, lotSpot(g.engine, g.state, o.want.toAccount)], [WANT, 0, null], '收货户是新开的随身零余额户');
  assert.deepEqual(g.menu(null).offers.map((x) => [x.id, x.mine]), [['offer_0', true]]);
  assert.equal(entry(g, 'act_offer_accept'), undefined, '自己的单不出应单');
  assert.deepEqual([...entry(g, 'act_offer_cancel').slots.offer], ['offer_0']);
  const coin = sumOf(g, avatar, COIN);
  ok(rule(g, acceptOffer, { offer: 'offer_0', from: acct(g, npc, WANT) }));
  assert.deepEqual([sumOf(g, avatar, COIN), sumOf(g, avatar, WANT)], [coin - 1, 2]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  ok(g.act({ act: 'act_offer_post', targets: { goods: COIN, want: WANT }, numbers: { qty: 1, wantQty: 1, minutes: STANDS } }));
  assert.equal(offer(g, 'offer_1').want.toAccount, o.want.toAccount, '已有随身同资源户即用它，不再开户');
  ok(g.act({ act: 'act_offer_cancel', targets: { offer: 'offer_1' } }));
  assert.equal(offer(g, 'offer_1').status, 'cancelled');
  assert.equal(entry(g, 'act_offer_cancel'), undefined);
  // 同一要约再撤：已不在候选，按候选 id 选被拒并说明「已不在」。
  const r = g.act({ act: 'act_offer_cancel', targets: { offer: 'offer_1' } });
  assert.deepEqual([r.ok, r.code, r.facts], [false, 'E-ACT-SLOT', { reason: 'why_target_gone' }]);
});

test('5 存读档复演：菜单挂单、撤单之后存槽复演，saveDigest 与要约、成交记录逐字节一致', async () => {
  const dir = root('trade-menu-5-');
  const g = await init(express.Router(), { saveRoot: dir });
  spawn(g);
  ok(g.act({ act: 'act_offer_post', targets: { goods: COIN, want: RATION }, numbers: { qty: 1, wantQty: 3, minutes: STANDS } }));
  ok(g.act({ act: 'act_offer_cancel', targets: { offer: 'offer_0' } }));
  const saved = saveSlot(g);
  const back = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(back.saveDigest, saved.saveDigest);
  assert.deepEqual(back.state.tradeOffers, g.state.tradeOffers);
  assert.equal(canonical(back.state), canonical(g.state));
});
