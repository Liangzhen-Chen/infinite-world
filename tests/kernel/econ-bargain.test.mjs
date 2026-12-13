// 线 7 自由双边议价（总纲 6.3 第 2 条；李白 12-07 方案 A、12-10 开码令）与 12-07 盲审 Q1-1（卖方保留价塌成 1 枚）。
// 真实引擎、真实世界数据，不 mock。前提由真实入口造：开局走 g.act，居民经真实物化（residentsOf）建出，起始之外的货经真实 post（src_genesis）入账，
// 居民的单经规则层 postOffer / counterOffer（NPC 入口，无化身锁）；玩家一律走 g.act。期望值按规则手算或先造好前提再断言，不抄引擎此刻的数。
import { saltCushion } from '../support/alive1-world.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../../server-plugin/index.mjs';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { canonical, readPath } from '../../server-plugin/kernel/storage.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { openAccount, post, lotSpot, physicalItemOf, isPiece, carriedBulk } from '../../server-plugin/rules/economy/ledger.mjs';
import { bufferDays8, ownedCount } from '../../server-plugin/rules/economy/surplus.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { postOffer, counterOffer, acceptOffer, turnMinutes, offersInView } from '../../server-plugin/rules/economy/offers.mjs';
import { maySell, haggle, buyFromAsks } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { bilateralTrade, receivingAccount } from '../../server-plugin/rules/economy/trade.mjs';
import { nextDecisionAt, decide } from '../../server-plugin/rules/act/mind.mjs';
import { marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { atHand } from '../../server-plugin/rules/place/reach.mjs';
import { cancelOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { priceBeliefs, homePlaceOf, knownPlaces } from '../../server-plugin/rules/social/observer.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { learn, recall, ASPECT, VIA } from '../../server-plugin/rules/social/knowing.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { perceivedAt8 } from '../../server-plugin/rules/status/urge.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';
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

const COIN = 'res_coin_civic';
const FOREIGN = 'res_coin_coast';
const RATION = 'res_ration';

const zoneOf = (g, id) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', id, 'pos').value);
const sumOf = (g, who, res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res).reduce((s, a) => s + a.balance, 0);
/** who 随身（没放下）、余额最多的那一户 res。 */
const acct = (g, who, res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res && a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null).reduce((x, y) => (y.balance > x.balance ? y : x)).account;
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v)));
const offers = (g) => [...(g.state.tradeOffers?.offers ?? []), ...Object.values(g.state.tradeOffersClosed ?? {})].sort((a, b) => a.seq - b.seq);
const offer = (g, id) => offers(g).find((o) => o.id === id);
const now = (g) => clockMinute(g.engine, g.state);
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
/** 经开局来源给 who 记 qty 件 res（真实 post）：记进他随身已有的这种货的那一户（菜单按资源选账户，一种货只一户才不含糊），没有才开新批次；返回账户串。 */
function grant(g, who, res, qty) {
  let account = '';
  const carried = accountsOf(g.engine, g.state, who).find((a) => a.resource === res && lotSpot(g.engine, g.state, a.account) === null && !isPiece(g.engine, a.account));
  ok(runTransaction(g.engine, g.state, (tx) => {
    account = carried?.account ?? openAccount(g.engine, g.state, who, { kind: res }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  }));
  return account;
}
/** 化身与一个居民在同一处；居民名下另有口粮、铜钱与够边际的盐，化身名下有口粮与铜钱。 */
async function world(tag) {
  const dir = root(tag);
  const g = await init(express.Router(), { saveRoot: dir });
  const avatar = spawn(g);
  const npc = residentAt(g, zoneOf(g, avatar));
  const place = zoneOf(g, npc);
  for (const res of [COIN, RATION]) { grant(g, npc, res, 20); grant(g, avatar, res, 20); }
  grant(g, npc, 'res_salt', saltCushion(g, npc));
  ok(g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: place }] }));
  assert.equal(zoneOf(g, avatar), place, '前提：化身走到居民所在');
  return { g, dir, avatar, npc, place };
}
const entry = (g, act) => g.menu(null).affordances.find((a) => a.act === act);
/** who 此刻醒着、手上没有活动（当面说话、成交的人都得这样；收口五）。 */
const freeNow = (g, who) => g.state.activities?.[who] === undefined && awake(g.engine, g.state, who).ok;
/** who 在听到 word 之后自己真的还回的那一句（账簿里 replyTo 指着 word 的他的话；形同 rule() 的返回）；他没答为 null。 */
const saidBack = (g, who, word) => { const out = offers(g).find((o) => o.maker === who && o.replyTo === word.id); return out === undefined ? null : { ok: true, out }; };

test('1 协议：还价定向给挂单人、记 replyTo / thread、到期 = 说完一句 + 答一句；摆着的单不因别人还价收起；串里还价收起被回的那句', async () => {
  const { g, avatar, npc } = await world('bargain-1-');
  const turn = turnMinutes(g.engine);
  // 居民挂一张公开求购：出 2 枚铜钱要 5 件口粮。
  const bid = rule(g, postOffer, { from: acct(g, npc, COIN), qty: 2, wantTo: acct(g, npc, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const counter = entry(g, 'act_offer_counter');
  assert.ok(counter, '有对自己摆着的单即出还价');
  assert.deepEqual([...counter.slots.offer], [bid.out.id]);
  // 换向（收口五，批文第 18 组）：答话的人得听完了、双方都醒着腾得出手，夹具没法在居民听完玩家的话之后再替他答（他那一分钟已自己拿了主意、忙别的去了）。
  // 所以这一串摆单的是化身（公开卖单：出 5 件口粮要 4 枚铜钱），先开口的是居民（夹具在他醒着、手上没事的此刻替他说：出 2 枚要 5 件），化身听完再经菜单还回去。
  const ask = rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 4, expiresAtMinute: standsUntil(g) });
  ok(ask);
  assert.ok(freeNow(g, npc), '前提：居民此刻醒着、手上没事（夹具只在这样的时刻替他开口）');
  const t0 = now(g);
  const first = rule(g, counterOffer, { offer: ask.out.id, from: acct(g, npc, COIN), qty: 2, wantTo: acct(g, npc, RATION), wantQty: 5 });
  ok(first);
  const said = offer(g, first.out.id);
  assert.ok(said, '还价写进同一本要约账簿');
  assert.equal(said.counterparty, avatar);
  assert.equal(said.replyTo, ask.out.id);
  assert.equal(said.thread, ask.out.id);
  assert.equal(said.status, 'open');
  assert.equal(said.expiresAtMinute, t0 + turn + turn, '到期 = 对方听完这句（一句的时长）再答一句');
  assert.deepEqual([said.give.resource, String(said.give.qty), said.want.resource, String(said.want.qty)], [COIN, '2', RATION, '5']);
  assert.equal(offer(g, ask.out.id).status, 'open', '摆给大家的单不因一个人还价收起');
  // 化身听完居民这句（听达）才答得了：听完了，这句列在还价菜单里。
  ok(g.advance(turn));
  assert.ok(entry(g, 'act_offer_counter')?.slots.offer.includes(first.out.id), '冲自己说的还价听完了，列在还价菜单里');
  // 串里的还价不进比价读口（李白 12-07 裁定 ③）：居民这句此刻听完了、还作数、是冲化身说的，玩家眼前的求购仍只有那张公开单。
  const heard = priceBeliefs(g.engine, g.state, avatar, RATION, COIN, now(g));
  assert.deepEqual(heard.bids.map((b) => b.offer), [bid.out.id]);
  assert.deepEqual(heard.asks.map((b) => b.offer), []);
  // 玩家经菜单还回去：出 5 件口粮，要 3 枚铜钱（要的是居民那句交出的钱）。居民那句（定向给化身的）收起成 countered。
  const t1 = now(g);
  ok(g.act({ act: 'act_offer_counter', targets: { offer: first.out.id, goods: RATION }, numbers: { qty: 5, wantQty: 3 } }));
  const mine = offers(g).find((o) => o.maker === avatar && o.replyTo === first.out.id);
  assert.ok(mine, '还价写进同一本要约账簿');
  assert.equal(mine.counterparty, npc);
  assert.equal(mine.thread, ask.out.id);
  assert.equal(mine.status, 'open');
  assert.equal(mine.expiresAtMinute, t1 + turn + turn, '到期 = 对方听完这句（一句的时长）再答一句');
  assert.deepEqual([mine.give.resource, String(mine.give.qty), mine.want.resource, String(mine.want.qty)], [RATION, '5', COIN, '3']);
  assert.equal(offer(g, first.out.id).status, 'countered');
  assert.deepEqual([offer(g, ask.out.id).status, offer(g, bid.out.id).status], ['open', 'open'], '摆给大家的单不因一个人还价收起');
  // 一人同一时刻只谈一串、一句一句来：自己那句对方还没答，不能再还。
  // 被还价的居民在听完这句的那一分钟要拿主意（从账簿派生，不另记状态）。前提：他自己下一次拿主意晚于那一刻。
  const hearAt = t1 + turn;
  const wake = readPath(g.state, g.engine.P.minds_wake(npc));
  assert.ok(wake === undefined || Number(wake) > hearAt, `前提：居民自己的下一次拿主意（${wake}）晚于听到还价的 ${hearAt}`);
  assert.ok(nextDecisionAt(g.engine, g.state) <= hearAt, '听到还价那一刻排进下一次拿主意');
  const again = g.act({ act: 'act_offer_counter', targets: { offer: bid.out.id, goods: RATION }, numbers: { qty: 5, wantQty: 3 } });
  assert.equal(again.ok, false, '还在等对方答，不能再说');
  // 串里的还价不进比价读口：化身还回去之后照旧，玩家眼前的求购只有那张公开单。
  const facts = priceBeliefs(g.engine, g.state, avatar, RATION, COIN, now(g));
  assert.deepEqual(facts.bids.map((b) => b.offer), [bid.out.id]);
  assert.deepEqual(facts.asks.map((b) => b.offer), []);
});

test('2 接还价即成交：经 bilateralTrade 原子交割、两边守恒；成交价回写双方知情库（priceBeliefs 的亲历成交）；被拒的价不进参照', async () => {
  const { g, avatar, npc } = await world('bargain-2-');
  const bid = rule(g, postOffer, { from: acct(g, npc, COIN), qty: 2, wantTo: acct(g, npc, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  // 换向（收口五，批文第 18 组；缘由同用例 1）：化身摆公开卖单（出 5 件口粮要 4 枚铜钱），居民先开口还价（夹具在他醒着、手上没事的此刻替他说：出 3 枚要 5 件），
  // 化身听完这句再经菜单接下。还价、听达、接还价成交这一整条链都走到。
  const ask = rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 4, expiresAtMinute: standsUntil(g) });
  ok(ask);
  assert.ok(freeNow(g, npc), '前提：居民此刻醒着、手上没事（夹具只在这样的时刻替他开口）');
  const back = rule(g, counterOffer, { offer: ask.out.id, from: acct(g, npc, COIN), qty: 3, wantTo: acct(g, npc, RATION), wantQty: 5 });
  ok(back);
  ok(g.advance(turnMinutes(g.engine)));
  const before = { a: [sumOf(g, avatar, COIN), sumOf(g, avatar, RATION)], n: [sumOf(g, npc, COIN), sumOf(g, npc, RATION)] };
  const trades = tradeRecords(g.engine, g.state).length;
  ok(g.act({ act: 'act_offer_accept', targets: { offer: back.out.id } }));
  assert.equal(offer(g, back.out.id).status, 'filled');
  assert.deepEqual([sumOf(g, avatar, COIN), sumOf(g, avatar, RATION)], [before.a[0] + 3, before.a[1] - 5]);
  assert.deepEqual([sumOf(g, npc, COIN), sumOf(g, npc, RATION)], [before.n[0] - 3, before.n[1] + 5]);
  assert.equal(tradeRecords(g.engine, g.state).length, trades + 1);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const at = now(g);
  const seller = priceBeliefs(g.engine, g.state, avatar, RATION, COIN, at).trades;
  const buyer = priceBeliefs(g.engine, g.state, npc, RATION, COIN, at).trades;
  assert.deepEqual([seller[0].side, String(seller[0].qty), String(seller[0].price)], ['sold', '5', '3'], '卖方记得自己 3 枚卖了 5 件');
  assert.deepEqual([buyer[0].side, String(buyer[0].qty), String(buyer[0].price)], ['bought', '5', '3'], '买方记得自己 3 枚买了 5 件');
  // 玩家开过的 4 枚、居民开过的 2 枚都没成交：亲历成交里只有 3 枚这一笔。
  assert.equal(seller.length, 1);
  assert.equal(buyer.length, 1);
});

test('3 走开：不答即到期；撤自己那句即走开；对方走了还不了价', async () => {
  const { g, avatar, npc } = await world('bargain-3-');
  const turn = turnMinutes(g.engine);
  const bid = rule(g, postOffer, { from: acct(g, npc, COIN), qty: 2, wantTo: acct(g, npc, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  ok(g.act({ act: 'act_offer_counter', targets: { offer: bid.out.id, goods: RATION }, numbers: { qty: 5, wantQty: 9 } }));
  const mine = offers(g).find((o) => o.maker === avatar && o.replyTo === bid.out.id);
  ok(g.act({ act: 'act_offer_cancel', targets: { offer: mine.id } }));
  assert.equal(offer(g, mine.id).status, 'cancelled');
  // 撤了就不在等答，可以再开一句。
  ok(g.act({ act: 'act_offer_counter', targets: { offer: bid.out.id, goods: RATION }, numbers: { qty: 5, wantQty: 8 } }));
  const second = offers(g).find((o) => o.maker === avatar && o.replyTo === bid.out.id && o.status === 'open');
  assert.notEqual(second.id, mine.id);
  // 只往前推到这句到期那一分钟：居民听到了，答没答都得收场，这句不再作数。
  ok(g.advance(turn + turn));
  // 这句到期即不再作数；那一串收场（摆着的单也撤了、没有还作数的话）时还价随即清出账簿（offers.mjs#writeBook），查不到也算收场。
  const s = offer(g, second.id);
  assert.ok(s === undefined || s.status !== 'open' || s.expiresAtMinute <= now(g), '到期后这句不再作数');
  // 别处的人还不了价：居民不在挂单处时还价被拒。
  const far = rule(g, counterOffer, { offer: bid.out.id, from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 4 });
  if (zoneOf(g, npc) !== offer(g, bid.out.id).place) assert.equal(far.ok, false);
});

test('4 居民听到还价就答（不需要另记状态）：玩家对居民的卖单还到居民的保留价以内，居民在听到的那一分钟接下', async () => {
  const { g, avatar, npc } = await world('bargain-4-');
  const turn = turnMinutes(g.engine);
  // 居民挂一张公开卖单：5 件口粮要 99 枚（远高于玩家肯出的）。
  const ask = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 99, expiresAtMinute: standsUntil(g) });
  ok(ask);
  // 前提：居民没卖过口粮、眼前也没有别人的口粮卖单，保留价 = 本人买回来肯掏的钱 min(W, ⌈W × 5 ÷ n⌉) ≤ W（W = 居民手上铜钱合计）。
  const w = sumOf(g, npc, COIN);
  assert.ok(w >= 1, `前提：居民手上有铜钱（${w}）`);
  assert.equal(priceBeliefs(g.engine, g.state, npc, RATION, COIN, now(g)).trades.length, 0);
  assert.equal(g.state.activities?.[npc]?.due, undefined, '前提：居民此刻没在忙');
  // 玩家还价：出 W 枚要那 5 件（不低于居民的底价，居民开口 A = L，没卖过不虚抬）。
  const coins = sumOf(g, avatar, COIN);
  assert.ok(coins >= w, '前提：玩家付得起');
  ok(g.submitProposal({ effects: [{ op: 'offer.counter', offer: ask.out.id, from: acct(g, avatar, COIN), qty: w, wantQty: 5 }] }));
  const said = offers(g).find((o) => o.maker === avatar && o.replyTo === ask.out.id);
  assert.equal(said.counterparty, npc);
  assert.equal(offer(g, ask.out.id).status, 'open', '摆着的卖单不因一句还价收起');
  // 说完这一句（turn 分钟）居民听到，那一分钟拿主意：对方已开到本人此刻的价 → 接。
  ok(g.advance(turn));
  // 成交后居民随即对账自己的卖单（没卖过的价不挂，撤掉），那一串收场、还价清出账簿，所以按成交记录核，不按还价行核。
  const deal = tradeRecords(g.engine, g.state).at(-1);
  assert.ok(deal !== undefined && deal.parties.includes(npc) && deal.parties.includes(avatar), '居民听到即答，开到本人此刻的价就接');
  assert.equal(offers(g).some((o) => o.id === said.id && o.status === 'open'), false, '那句不再摆着');
  assert.equal(sumOf(g, avatar, COIN), coins - w);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const t = priceBeliefs(g.engine, g.state, npc, RATION, COIN, now(g)).trades[0];
  assert.deepEqual([t.side, Number(t.qty), Number(t.price)], ['sold', 5, w], '成交价回写居民的知情库');
});

test('5 Q1-1 保留价不塌成 1：没成交史、扑空之后、外地钱，三条路都不肯 1 枚卖一大批', async () => {
  const { g, avatar, npc } = await world('bargain-5-');
  grant(g, avatar, COIN, 100);
  grant(g, avatar, FOREIGN, 1000);
  /** 化身此刻挂一张真实的公开求购（出 give 枚 coin 要 want 件口粮），问居民肯不肯照这张单卖（maySell，应单与接单做工同一处判）。 */
  const sells = (coin, give, want) => {
    const bid = rule(g, postOffer, { from: acct(g, avatar, coin), qty: give, wantTo: acct(g, avatar, RATION), wantQty: want, expiresAtMinute: standsUntil(g) });
    ok(bid);
    const at = now(g);
    return maySell(g.engine, g.state, npc, bid.out, new Map([[RATION, -BigInt(want)]]), needCourses(g.engine, g.state, npc, at), at);
  };
  // 前提：居民没有口粮换铜钱的亲历成交，此地也没有别人的口粮卖单。
  const facts = priceBeliefs(g.engine, g.state, npc, RATION, COIN, now(g));
  assert.deepEqual([facts.trades.length, facts.asks.length], [0, 0]);
  // ① 没成交史：1 枚要 10 件不卖；出到他手上全部铜钱（买回来肯掏的上限 min(W, ⌈W × 件数 ÷ n⌉) ≤ W）就卖。
  assert.equal(sells(COIN, 1, 10), false, '没见过价不按 1 枚卖');
  assert.equal(sells(COIN, sumOf(g, npc, COIN), 10), true, '给到本人手上全部铜钱，够买回来，卖');
  // ③ 外地钱：居民手上一枚也没有、也没见过它的价，给多少都不收。
  assert.equal(sumOf(g, npc, FOREIGN), 0, '前提：居民没有外地钱');
  assert.equal(sells(FOREIGN, 1000, 10), false, '不知道外地钱值多少，不收');
  // ② 扑空之后：先真实成交一笔（居民 5 件卖 10 枚），再记一次扑空（知情库唯一写者）；见过的价照按天折让，不清零。
  const ask = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) });
  ok(ask);
  ok(rule(g, acceptOffer, { offer: ask.out.id, from: acct(g, avatar, COIN) }));
  ok(runTransaction(g.engine, g.state, (tx) => { learn(g.engine, g.state, npc, zoneOf(g, npc), ASPECT.stall, { v: { [RATION]: '10' }, at: now(g), got: now(g), via: VIA.did, n: 0 }, tx); }));
  // 见过 5 件 10 枚、当天（折让 1 ÷ (1 + 0)）：卖 5 件至少 10 枚。
  assert.equal(sells(COIN, 1, 5), false, '扑空不把见过的价清零');
  assert.equal(sells(COIN, 9, 5), false, '低于见过的价不卖');
  assert.equal(sells(COIN, 10, 5), true, '到见过的价就卖');
});

// 用例 6（存档复演）在 econ-bargain-replay.test.mjs：前提只走真实入口、要推进到集日，单独成文件（李白 12-10 裁定）。

test('7 让步：开口 A = 自己最近的卖价、底价 L = 保留价；t = max(迫切度, 已谈 ÷ 可谈)，开价 A − (A − L) × t；对方不再让、已在底价以内即接', async () => {
  const { g, avatar, npc } = await world('bargain-7-');
  const one = 100000000n;
  // 前提：居民 5 件口粮卖过 20 枚（A = 20）；此刻化身摆着 5 件 10 枚的口粮卖单（眼前最低，L = min(20, 10) = 10）；化身再挂几枚求 5 件（接不下）。
  const sold = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 20, expiresAtMinute: standsUntil(g) });
  ok(sold);
  ok(rule(g, acceptOffer, { offer: sold.out.id, from: acct(g, avatar, COIN) }));
  ok(rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) }));
  const at = now(g);
  // 每条公式探针各用一张新挂的求购单（各自一串），探完连单带还价一起撤掉：不让前一条探针说过的话（lastSaid）挡住后一条。
  // 居民只对比自己在这儿谈过的那一档更划算的单开口（李白 12-11 整体裁定 1），所以每张新单的出价比上一张多 1 枚（1、2、3……都远低于底价 10，照样接不下，不影响开价）。
  let coins = 0;
  /** 化身新挂一张求 5 件的单（接不下），出价比上一张多 1 枚。 */
  const freshBid = () => { coins += 1; const b = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: coins, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) }); ok(b); return b.out; };
  const talk = (press, horizon) => {
    const bid = freshBid();
    const out = haggle(g.engine, g.state, npc, at, { courses: needCourses(g.engine, g.state, npc, at), unmet: [], lacks: [], known: {}, pace: { press, horizon }, hand: () => atHand(g.engine, g.state, npc), sellAt: zoneOf(g, npc) }, []);
    assert.ok(out.waiting, '一口价接不下，开口还价');
    assert.equal(out.waiting.replyTo, bid.id, '还的是这条探针新挂的单');
    const price = Number(out.waiting.want.qty);
    ok(rule(g, cancelOffer, { offer: out.waiting.id, by: npc }));
    ok(rule(g, cancelOffer, { offer: bid.id, by: avatar }));
    return price;
  };
  assert.equal(talk(0n, null), 20, '不急、没时限：开在自己最近的卖价');
  assert.equal(talk(one, null), 10, '迫切度满格：直接到底价');
  assert.equal(talk(0n, at), 10, '必须走开的时刻已到：最后价 = 底价');
  assert.equal(talk(one / 4n, null), 18, '迫切度四分之一：A − (A − L) × ¼ = 20 − 2.5，卖方往上取整为 18');
  // 对方还了 12（在底价 10 以内）：居民听到时自己开价若已让不动就接，让得动就再还一句、只朝对方挪。
  freshBid();
  const out = haggle(g.engine, g.state, npc, at, { courses: needCourses(g.engine, g.state, npc, at), unmet: [], lacks: [], known: {}, pace: { press: 0n, horizon: null }, hand: () => atHand(g.engine, g.state, npc), sellAt: zoneOf(g, npc) }, []);
  const first = out.waiting;
  // 等居民这句说完（听达）再还价：话没说完接不了、还不了（收口五，批文第 11 组）。
  ok(g.advance(turnMinutes(g.engine)));
  ok(g.act({ act: 'act_offer_counter', targets: { offer: first.id, goods: COIN }, numbers: { qty: 12, wantQty: 5 } }));
  const mine = offers(g).find((o) => o.maker === avatar && o.replyTo === first.id);
  ok(g.advance(turnMinutes(g.engine)));
  const reply = offers(g).find((o) => o.maker === npc && o.replyTo === mine.id);
  const after = offer(g, mine.id).status;
  assert.ok(after === 'filled' || (reply !== undefined && Number(reply.want.qty) < 20 && Number(reply.want.qty) > 12),
    `对方已在底价以内：接（filled），或只朝对方挪一句（12 < 新价 < 20）；实际 ${after} ${reply === undefined ? '' : String(reply.want.qty)}`);
});

test('8 不对正在跟别人谈的人开口（inTalk）：同一张求购单，有人正在还价时别的卖家不插嘴；那句撤了才轮得到', async () => {
  const { g, avatar, npc } = await world('bargain-8-');
  const place = zoneOf(g, npc);
  /** @type {readonly string[]} */
  let others = [];
  ok(runTransaction(g.engine, g.state, (tx) => { others = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, place), tx); }));
  // 另一个卖家：此地、不是那位居民、此刻一条需要都没感觉到（感觉到需要的人不卖能补它的货，spareFor）、手上没在忙。
  const calm = (x) => needCourses(g.engine, g.state, x, now(g)).every((c) => !(c.s > 0n && c.s >= (perceivedAt8(g.engine, g.state, x, c.row) ?? 0n)));
  const two = others.find((x) => x !== npc && zoneOf(g, x) === place && calm(x) && g.state.activities?.[x]?.due === undefined);
  assert.ok(two, '前提：此地还有一个没感觉到需要、没在忙的居民');
  grant(g, two, RATION, 20);
  grant(g, two, COIN, 20);
  grant(g, two, 'res_salt', saltCushion(g, two));
  // 1 枚求 10 件（同 Q1-1 用例 5 ①的件数）：先断言这张单对 two 是一口价接不下的（maySell 为假），开谈才是还价而不是直接成交。
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 10, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const at = now(g);
  assert.equal(maySell(g.engine, g.state, two, bid.out, new Map([[RATION, -10n]]), needCourses(g.engine, g.state, two, at), at), false, '前提：这张单对 two 一口价接不下');
  const first = rule(g, counterOffer, { offer: bid.out.id, from: acct(g, npc, RATION), qty: 10, wantTo: acct(g, npc, COIN), wantQty: 20 });
  ok(first);
  const ctx = () => ({ courses: needCourses(g.engine, g.state, two, at), unmet: [], lacks: [], known: {}, pace: { press: 0n, horizon: null }, hand: () => atHand(g.engine, g.state, two), sellAt: place });
  const busy = haggle(g.engine, g.state, two, at, ctx(), []);
  assert.equal(busy.waiting, null, '化身正跟别人谈，不去插嘴');
  ok(rule(g, cancelOffer, { offer: first.out.id, by: npc }));
  const free = haggle(g.engine, g.state, two, at, ctx(), []);
  assert.ok(free.waiting, '那句撤了，化身不在谈了，就开口还价');
  assert.equal(free.waiting.counterparty, avatar);
});

test('9 比价读口按分钟缓存但不读脏值：同一分钟新挂的卖单、新成交的价，下一次读就看得到', async () => {
  const { g, avatar, npc } = await world('bargain-9-');
  const at = now(g);
  const read = () => priceBeliefs(g.engine, g.state, npc, RATION, COIN, at);
  assert.deepEqual([read().asks.length, read().trades.length], [0, 0], '前提：眼前没有口粮卖单、没成交过');
  const ask = rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 9, expiresAtMinute: standsUntil(g) });
  ok(ask);
  assert.deepEqual(read().asks.map((a) => a.offer), [ask.out.id], '同一分钟新挂的卖单看得到（要约账簿作依赖）');
  ok(rule(g, acceptOffer, { offer: ask.out.id, from: acct(g, npc, COIN) }));
  const t = read().trades;
  assert.deepEqual([t.length, t[0]?.side, Number(t[0]?.price)], [1, 'bought', 9], '同一分钟新成交的价看得到（本人知情库作依赖）');
  assert.equal(read().asks.length, 0, '成交了的单不再摆着');
  // 只写知情库、不动要约账簿的成交（双方当面直接交割，不经挂单）：同一分钟再读，第 2 笔立刻看得到（缓存以本人知情库作依赖，不靠账簿的写入顺带作废）。
  const book = canonical(g.state.tradeOffers);
  ok(runTransaction(g.engine, g.state, (tx) => {
    const goods = acct(g, avatar, RATION);
    const pay = acct(g, npc, COIN);
    bilateralTrade(g.engine, g.state, { legs: [
      { from: goods, to: receivingAccount(g.engine, g.state, goods, npc, tx), qty: 3 },
      { from: pay, to: receivingAccount(g.engine, g.state, pay, avatar, tx), qty: 4 },
    ] }, tx);
  }));
  assert.equal(canonical(g.state.tradeOffers), book, '前提：这一笔没动要约账簿');
  const t2 = read().trades;
  assert.deepEqual([t2.length, t2[0]?.side, Number(t2[0]?.qty), Number(t2[0]?.price)], [2, 'bought', 3, 4], '同一分钟只写知情库的成交也看得到');
});

test('10 还价收场即清：摆着的单还在或串里还有作数的话时留着；摆着的单撤了、串里的话也到期了，这一串的还价清出账簿，摆着的单照旧留档', async () => {
  const { g, avatar, npc } = await world('bargain-10-');
  const turn = turnMinutes(g.engine);
  // 换向（收口五，批文第 18 组）：答话的人得听完了、双方都醒着腾得出手，夹具没法在居民听完玩家的话之后再替他答（他那一分钟已自己拿了主意、忙别的去了）。
  // 所以摆单的是化身（出 5 件口粮要 4 枚铜钱），居民先开口（夹具在他醒着、手上没事的此刻替他说：出 2 枚要 5 件），化身听完再还回去——
  // 回的是居民不会接的价（5 件要 20 枚）：这一串要走到到期收场，不能中途成交。
  const ask = rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 4, expiresAtMinute: standsUntil(g) });
  ok(ask);
  assert.ok(freeNow(g, npc), '前提：居民此刻醒着、手上没事（夹具只在这样的时刻替他开口）');
  const first = rule(g, counterOffer, { offer: ask.out.id, from: acct(g, npc, COIN), qty: 2, wantTo: acct(g, npc, RATION), wantQty: 5 });
  ok(first);
  ok(g.advance(turn));
  ok(g.submitProposal({ effects: [{ op: 'offer.counter', offer: first.out.id, from: acct(g, avatar, RATION), qty: 5, wantQty: 20 }] }));
  const mine = offers(g).find((o) => o.maker === avatar && o.replyTo === first.out.id);
  assert.ok(mine, '化身还回去的那句在账簿里');
  const closed = () => Object.keys(g.state.tradeOffersClosed ?? {});
  assert.ok(closed().includes(first.out.id), '摆着的单还在：被还掉的那句留着（本串还要读）');
  ok(rule(g, cancelOffer, { offer: ask.out.id, by: avatar }));
  assert.ok(closed().includes(first.out.id), '摆着的单撤了，但串里还有作数的话：留着');
  // 等化身那句到期（居民不答），再有任何一次挂单写账簿时到期的标出来，这一串收场。
  const until = Number(offer(g, mine.id).expiresAtMinute);
  if (now(g) < until) ok(g.advance(until - now(g)));
  assert.deepEqual([offer(g, mine.id)?.status === 'filled', saidBack(g, npc, mine)], [false, null], '前提：居民没接、也没还这句（开的是他不会接的价）');
  ok(rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 1, expiresAtMinute: standsUntil(g) }));
  assert.equal(closed().some((id) => id === first.out.id || id === mine.id), false, '这一串的还价清出账簿');
  assert.ok(closed().includes(ask.out.id), '摆着的单本身照旧留档到观测窗口');
  assert.ok(turn >= 1);
});

test('11 等答话与摆出来的单分开：居民开口还价、站着等答的那一回，不把自己的买卖单带成两分钟就到期的短单', async () => {
  const { g, avatar, npc } = await world('bargain-11-');
  const market = marketOf(g.engine, g.state, npc);
  assert.ok(market, '前提：居民有本聚落的市集');
  for (const who of [avatar, npc]) if (zoneOf(g, who) !== market) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: market }] }));
  // 前提：居民在市集上真实卖过口粮（之后他会照这个价在这儿挂卖单）；化身再挂一张 1 枚要 5 件的求购单（接不下，居民会开口还价）。
  const sold = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) });
  ok(sold);
  ok(rule(g, acceptOffer, { offer: sold.out.id, from: acct(g, avatar, COIN) }));
  ok(rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) }));
  const at = now(g);
  // 前提断言（不满足即红，不空跑）：居民此刻手上没在忙、一条需要都没感觉到（出来挣钱，mind.mjs 的 mayEarn），站在本聚落市集上。
  assert.equal(g.state.activities?.[npc]?.due, undefined, '前提：居民此刻没在忙');
  const felt = needCourses(g.engine, g.state, npc, at).filter((c) => c.s > 0n && c.s >= (perceivedAt8(g.engine, g.state, npc, c.row) ?? 0n));
  assert.deepEqual(felt.map((c) => c.row.id), [], '前提：居民此刻没感觉到任何需要，出来挣钱');
  assert.equal(zoneOf(g, npc), market, '前提：居民站在市集上');
  decide(g.engine, g.state, npc, at);
  const waiting = offers(g).find((o) => o.maker === npc && o.replyTo !== null && o.status === 'open');
  assert.ok(waiting, '居民对接不下的求购单开口还价，站着等答话（被测路径确实走到）');
  const short = offers(g).filter((o) => o.maker === npc && o.replyTo === null && o.status === 'open' && o.expiresAtMinute !== null && o.expiresAtMinute <= Number(waiting.expiresAtMinute) + 1);
  assert.deepEqual(short.map((o) => o.id), [], '等答话那一回没有挂出跟着等答话到期的短单');
});

test('12 没见过价的卖方（李白 12-10 裁定 3）：一口价守 buyBack，当面议价时底价朝 max(耗材价, 1) 让，越急开得越低', async () => {
  const { g, avatar, npc } = await world('bargain-12-');
  const one = 100000000n;
  assert.equal(priceBeliefs(g.engine, g.state, npc, RATION, COIN, now(g)).trades.length, 0, '前提：居民没卖过口粮');
  // 1 枚要 30 件：买回价随件数增长（min(W, ⌈W × 件数 ÷ n⌉)），30 件时不急的开价留得出与底价 1 之间的整数步（见下方前提）。居民多备 40 件口粮，卖得出 30 件。
  grant(g, npc, RATION, 40);
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 30, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const at = now(g);
  const courses = needCourses(g.engine, g.state, npc, at);
  assert.equal(maySell(g.engine, g.state, npc, bid.out, new Map([[RATION, -30n]]), courses, at), false, '一口价：1 枚不卖（守 buyBack）');
  // 两条探针都对这同一张求购单开口：居民探完撤回自己那句（话头还在，回头接着谈；李白 12-11 整体裁定 1：同价另挂的新单他不会再问）。
  // 后一条比前一条更急、开得更低，不会被「只朝对方挪」挡住。
  const talk = (press) => {
    const out = haggle(g.engine, g.state, npc, at, { courses, unmet: [], lacks: [], known: {}, pace: { press, horizon: null }, hand: () => atHand(g.engine, g.state, npc), sellAt: zoneOf(g, npc) }, []);
    assert.ok(out.waiting, '一口价接不下，开口还价');
    assert.equal(out.waiting.replyTo, bid.out.id, '还的是那张求购单');
    const price = Number(out.waiting.want.qty);
    ok(rule(g, cancelOffer, { offer: out.waiting.id, by: npc }));
    return price;
  };
  const calm = talk(0n);
  // 前提：不急时的开价（buyBack）至少 3 枚，与议价底价 1 之间留得出整数步：迫切度一半时开价 = calm − ⌊(calm − 1) ÷ 2⌋，落在 2 与 calm 之间。
  // （迫切度满格时开价到底价 1 = 化身出的 1 枚，那就是接下这张单而不是还价，不在本条要看的还价里。）
  assert.ok(calm >= 3, `前提：不急时开在 buyBack，至少 3 枚（${calm}）`);
  const half = talk(one / 2n);
  assert.equal(half, calm - Math.floor((calm - 1) / 2), `迫切度一半：开价朝 max(耗材价, 1) 让了一半，卖方往上取整（${calm} → ${half}）`);
  assert.ok(half < calm, '越急开得越低');
});

test('13 器物的买回价与缺件同口径（李白 12-10 裁定 1）：n = max(现有件数, ⌈安全边际天数⌉)，一口价不低于 min(W, ⌈W × 件数 ÷ n⌉)', async () => {
  const { g, avatar, npc } = await world('bargain-13-');
  const POT = 'res_clay_pot';
  grant(g, npc, POT, 2);
  const at = now(g);
  const w = BigInt(sumOf(g, npc, COIN));
  const held = ownedCount(g.engine, g.state, npc, POT);
  const days = (bufferDays8(g.engine, g.state, npc) + 100000000n - 1n) / 100000000n;
  const n = held > days ? held : days;
  const expect = w < (w + n - 1n) / n ? w : (w + n - 1n) / n;
  assert.ok(days > held, `前提：安全边际天数（${days}）多于现有件数（${held}），旧口径 n = 现有件数会把价抬高`);
  grant(g, avatar, COIN, Number(expect) + 1);
  // 化身收罐的账户另开一个散货批次（他手上若已有一只用着的罐，是逐件实例，不能当收货户）。
  let potTo = '';
  ok(runTransaction(g.engine, g.state, (tx) => { potTo = openAccount(g.engine, g.state, avatar, { kind: POT }, 'purpose_general', tx); }));
  const ask = (give) => {
    const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: give, wantTo: potTo, wantQty: 1, expiresAtMinute: standsUntil(g) });
    ok(bid);
    return maySell(g.engine, g.state, npc, bid.out, new Map([[POT, -1n]]), needCourses(g.engine, g.state, npc, at), at);
  };
  if (expect > 1n) assert.equal(ask(Number(expect) - 1), false, '低于买回价不卖');
  assert.equal(ask(Number(expect)), true, `到买回价 ${expect} 就卖`);
});

test('14 认识的钱花光了不等于不认识（李白 12-10 裁定 2）：本地钱账户还在、余额为 0 的卖方，没见过价时一口价按 max(耗材价, 1) 起底', async () => {
  const { g, avatar, npc } = await world('bargain-14-');
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const a of accountsOf(g.engine, g.state, npc).filter((x) => x.resource === COIN && x.balance > 0)) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: COIN, qty: a.balance }], reason: 'verb_take' }, tx);
  }));
  assert.equal(sumOf(g, npc, COIN), 0, '前提：居民的铜钱花光了');
  assert.ok(accountsOf(g.engine, g.state, npc).some((a) => a.resource === COIN), '前提：铜钱账户还在（认识铜钱）');
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 1, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const at = now(g);
  assert.equal(maySell(g.engine, g.state, npc, bid.out, new Map([[RATION, -1n]]), needCourses(g.engine, g.state, npc, at), at), true, '兜里没钱的本地卖家照收本地钱');
});

test('15 不致死的货按买方同口径分钱（李白 12-10 裁定 1）：钱包鼓的卖家卖一整份撑过安全边际的盐，要价不是整只钱包', async () => {
  const { g, avatar, npc } = await world('bargain-15-');
  const SALT = 'res_salt';
  const at = now(g);
  const salt = needCourses(g.engine, g.state, npc, at).find((c) => c.row.id === 'bneed_salt');
  assert.ok(salt, '前提：居民有盐的需要');
  // 致死：本条或它溢出链的下级有致死点（同 trade-mind.mjs#deadly 的口径）。
  const lethal = (courses, c) => c.row.lethal8 !== null || (c.row.overflowTo !== null && c.row.overflowTo !== undefined && courses.some((x) => x.row.id === c.row.overflowTo && lethal(courses, x)));
  const all0 = needCourses(g.engine, g.state, npc, at);
  assert.equal(lethal(all0, salt), false, '前提：缺盐不致死、溢出下去也不致死（不致死的需要不动用整只钱包）');
  // k = 撑过本人安全边际要几件盐（与 piecesToLast 同一口径，见 alive1-world.mjs#saltCushion）。卖整整 k 件时：
  // 整只钱包口径的买回价 = min(W, ⌈W × k ÷ k⌉) = W；对称口径 = 买方按 weightedShare 分到的那份钱，不超过 W − 1（钱包里还要留给别的致死所需）。
  const k = saltCushion(g, npc);
  assert.ok(k >= 1, '前提：盐的安全边际至少一件');
  // 前提（对称口径分到的盐预算 < W）：居民确有一样要花钱买的致死所需——口粮（world 已给他随身 20 件，住处记得有它）能补一条致死的需要，
  // 口粮不是哪儿都能白取的东西（取用点出的是原料，不出口粮），于是 weightedShare 的篮子里除了盐还有它，盐只分到钱包的一部分。
  const rationItem = String(physicalItemOf(g.engine, RATION));
  const courses0 = needCourses(g.engine, g.state, npc, at);
  assert.ok(courses0.some((c) => lethal(courses0, c) && pieceRelief(g.engine, g.state, npc, rationItem, c) > 0n), '前提：口粮能补居民一条致死的需要（本条或溢出下去致死）');
  assert.ok(sumOf(g, npc, RATION) > 0 && homePlaceOf(g.engine, g.state, npc) !== null, '前提：居民有家、手上有口粮（记得它补什么）');
  const drawable = new Set(knownPlaces(g.engine, g.state, npc, at).flatMap((p) => drawnAt(g.engine, g.state, p).map((d) => d.product)));
  assert.equal(drawable.has(RATION), false, '前提：口粮不能白取（要花钱买）');
  grant(g, npc, SALT, k * 3);
  const w = sumOf(g, npc, COIN);
  assert.ok(w >= 2, `前提：居民钱包够鼓（${w}）`);
  assert.equal(priceBeliefs(g.engine, g.state, npc, SALT, COIN, at).trades.length + priceBeliefs(g.engine, g.state, npc, SALT, COIN, at).asks.length, 0, '前提：没见过盐价');
  grant(g, avatar, COIN, w);
  // 化身收盐的账户另开一个散货批次（他身上原本没有盐）。
  let saltTo = '';
  ok(runTransaction(g.engine, g.state, (tx) => { saltTo = openAccount(g.engine, g.state, avatar, { kind: SALT }, 'purpose_general', tx); }));
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: w - 1, wantTo: saltTo, wantQty: k, expiresAtMinute: standsUntil(g) });
  ok(bid);
  assert.equal(maySell(g.engine, g.state, npc, bid.out, new Map([[SALT, -BigInt(k)]]), needCourses(g.engine, g.state, npc, at), at), true,
    `出 W − 1 = ${w - 1} 枚买 ${k} 件盐即卖：不致死的货只按买方同口径分到的那份钱要价，不要整只钱包`);
});

test('16 同一张长挂单谈崩后再开口，已谈的时间照算（李白 12-10 裁定甲）：价格接着朝对方挪，不会永远挪不动', async () => {
  const { g, avatar, npc } = await world('bargain-16-');
  // 前提同用例 7：居民 5 件口粮卖过 20 枚（A = 20），此刻化身摆着 5 件 10 枚的卖单（L = 10）；化身挂一张 1 枚求 5 件的长挂单（不过期）。
  const sold = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 20, expiresAtMinute: standsUntil(g) });
  ok(sold);
  ok(rule(g, acceptOffer, { offer: sold.out.id, from: acct(g, avatar, COIN) }));
  ok(rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) }));
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const t0 = now(g);
  const span = 20;
  const talk = () => {
    const at = now(g);
    const out = haggle(g.engine, g.state, npc, at, { courses: needCourses(g.engine, g.state, npc, at), unmet: [], lacks: [], known: {}, pace: { press: 0n, horizon: t0 + span }, hand: () => atHand(g.engine, g.state, npc), sellAt: zoneOf(g, npc) }, []);
    return out.waiting;
  };
  const first = talk();
  assert.ok(first, '头一回开口');
  assert.equal(Number(first.want.qty), 20, '开谈那一刻已谈 0 分钟：开在 A = 20');
  // 化身不答，居民走开（撤回那句）；过一半的可谈时间，再看到同一张单。
  ok(rule(g, cancelOffer, { offer: first.id, by: npc }));
  ok(g.advance(span / 2));
  assert.equal(offer(g, bid.out.id).status, 'open', '前提：那张长挂单还摆着');
  const again = talk();
  assert.ok(again, '再开口：已谈时间照算，价格挪得动');
  assert.equal(again.replyTo, bid.out.id);
  // t = (已谈 10 分钟) ÷ (从头一回开口到必须走开 20 分钟) = 1/2：p = 20 − (20 − 10) × 1/2 = 15。
  assert.equal(Number(again.want.qty), 15, '已谈一半的时间：开价 A − (A − L) × ½ = 15');
});

// ── 玩家常识场景（亮圳 12-11 硬红线：见底归零、跨地视野、动作中途、连续操作、界面可见）──

test('17 见底：居民还价说要交出的货，到玩家应单时已经卖光，应单被拒、账一文不动、还价不算成交', async () => {
  const { g, avatar, npc } = await world('bargain-17-');
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const back = rule(g, counterOffer, { offer: bid.out.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 3 });
  ok(back);
  // 居民随身的口粮见底（经账本损耗去处）。
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const a of accountsOf(g.engine, g.state, npc).filter((x) => x.resource === RATION && x.balance > 0 && lotSpot(g.engine, g.state, x.account) === null)) {
      post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: RATION, qty: a.balance }], reason: 'verb_take' }, tx);
    }
  }));
  const before = [sumOf(g, avatar, COIN), sumOf(g, avatar, RATION), sumOf(g, npc, COIN), sumOf(g, npc, RATION)];
  const trades = tradeRecords(g.engine, g.state).length;
  const r = g.act({ act: 'act_offer_accept', targets: { offer: back.out.id } });
  assert.equal(r.ok, false, '货已见底，应单被拒');
  assert.deepEqual([sumOf(g, avatar, COIN), sumOf(g, avatar, RATION), sumOf(g, npc, COIN), sumOf(g, npc, RATION)], before, '两边账一文不动');
  assert.equal(tradeRecords(g.engine, g.state).length, trades, '没有记成交');
  assert.notEqual(offer(g, back.out.id).status, 'filled');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('18 跨地视野：玩家走到别处，原地居民对他的还价菜单里不再列、视图里看不见、应单与还价都被拒；比价读口只看此刻站着的地方', async () => {
  const { g, avatar, npc, place } = await world('bargain-18-');
  const ask = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 9, expiresAtMinute: standsUntil(g) });
  ok(ask);
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const back = rule(g, counterOffer, { offer: bid.out.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 3 });
  ok(back);
  // 等居民这句说完（听达）才在眼前（收口五，批文第 11 组）。
  ok(g.advance(turnMinutes(g.engine)));
  assert.ok(entry(g, 'act_offer_accept')?.slots.offer.includes(back.out.id), '前提：在场时菜单里列着居民的还价');
  // 玩家走到本聚落另一处（不是居民所在处）。
  const market = marketOf(g.engine, g.state, avatar);
  const elsewhere = market !== null && market !== place ? market : String(homePlaceOf(g.engine, g.state, avatar));
  assert.notEqual(elsewhere, place, '前提：有别处可去');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: elsewhere }] }));
  assert.notEqual(zoneOf(g, avatar), place, '前提：玩家已不在原地');
  assert.equal((entry(g, 'act_offer_accept')?.slots.offer ?? []).includes(back.out.id), false, '菜单不再列原地的还价');
  assert.equal((entry(g, 'act_offer_counter')?.slots.offer ?? []).includes(back.out.id), false, '还价菜单也不列');
  assert.equal((g.menu(null).offers ?? []).some((o) => o.id === back.out.id), false, '视图里看不见原地的还价');
  const coins = sumOf(g, avatar, COIN);
  const r = g.submitProposal({ effects: [{ op: 'offer.accept', offer: back.out.id, from: acct(g, avatar, COIN) }] });
  assert.equal(r.ok, false, '人不在，应单被拒');
  assert.equal(sumOf(g, avatar, COIN), coins);
  assert.deepEqual(priceBeliefs(g.engine, g.state, avatar, RATION, COIN, now(g)).asks.map((a) => a.offer).includes(ask.out.id), false, '比价读口不看原地的卖单');
});

test('19 动作中途：居民刚还了价就起身走路（在途），玩家这时应单被拒、账一文不动', async () => {
  const { g, avatar, npc, place } = await world('bargain-19-');
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const back = rule(g, counterOffer, { offer: bid.out.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 3 });
  ok(back);
  // 居民起身走去本聚落市集（步行是活动：在途时位置还记在出发处）。
  const market = marketOf(g.engine, g.state, npc);
  assert.ok(market !== null && market !== place, '前提：居民有别处的市集可去');
  ok(g.submitProposal({ effects: [{ op: 'walk', actor: npc, place: market }] }));
  assert.ok(g.state.activities?.[npc]?.due > now(g), '前提：居民在途');
  const before = [sumOf(g, avatar, COIN), sumOf(g, npc, RATION)];
  const r = g.act({ act: 'act_offer_accept', targets: { offer: back.out.id } });
  assert.equal(r.ok, false, '对方在途，实物不能隔空交割');
  assert.deepEqual([sumOf(g, avatar, COIN), sumOf(g, npc, RATION)], before, '账一文不动');
  assert.notEqual(offer(g, back.out.id).status, 'filled', '还价没有成交');
});

test('20 界面可见：玩家视图里看得见居民对自己的还价（交出什么、要什么），看不见居民之间私下的还价', async () => {
  const { g, avatar, npc, place } = await world('bargain-20-');
  /** @type {readonly string[]} */
  let others = [];
  ok(runTransaction(g.engine, g.state, (tx) => { others = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, place), tx); }));
  const two = others.find((x) => x !== npc && zoneOf(g, x) === place);
  assert.ok(two, '前提：此地还有一个居民');
  grant(g, two, COIN, 5);
  grant(g, two, RATION, 5);
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const back = rule(g, counterOffer, { offer: bid.out.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 3 });
  ok(back);
  // two 另摆一张给大家的求购单（公开单，玩家看得见）。
  let twoTo = '';
  ok(runTransaction(g.engine, g.state, (tx) => { twoTo = openAccount(g.engine, g.state, two, { kind: RATION }, 'purpose_general', tx); }));
  const twoBid = rule(g, postOffer, { from: acct(g, two, COIN), qty: 1, wantTo: twoTo, wantQty: 1, expiresAtMinute: standsUntil(g) });
  ok(twoBid);
  // 等居民这句说完（听达）才在眼前（收口五，批文第 11 组）。
  ok(g.advance(turnMinutes(g.engine)));
  const shown = g.menu(null).offers ?? [];
  const mine = shown.find((o) => o.id === back.out.id);
  assert.ok(mine, '看得见对自己的还价');
  assert.deepEqual([mine.mine, mine.give.resource, mine.give.qty, mine.want.resource, mine.want.qty], [false, RATION, '5', COIN, '3'], '交出什么、要什么照实给出');
  assert.equal(shown.some((o) => o.id === twoBid.out.id), true, '居民摆给大家的求购单看得见（公开单）');
  // 居民之间的一串：先等居民对化身说的那句到期（正跟人当面谈着的人，第三个人插不了话；收口五，批文第 16 组）——他不再在跟谁谈了，
  // 再摆一张求购单，two（没在跟谁谈）对它还价——这句定向给居民，与玩家无关。
  ok(g.advance(turnMinutes(g.engine)));
  const npcBid = rule(g, postOffer, { from: acct(g, npc, COIN), qty: 1, wantTo: acct(g, npc, RATION), wantQty: 1, expiresAtMinute: standsUntil(g) });
  ok(npcBid);
  const privateTalk = rule(g, counterOffer, { offer: npcBid.out.id, from: acct(g, two, RATION), qty: 1, wantTo: acct(g, two, COIN), wantQty: 2 });
  ok(privateTalk);
  // 等这句说完（居民听到了）、还在有效期里再看：看不见是因为那是别人之间的话，不是因为还没说完（批文第 16 组加严）。
  ok(g.advance(turnMinutes(g.engine)));
  assert.deepEqual([offer(g, privateTalk.out.id)?.status, offer(g, privateTalk.out.id)?.expiresAtMinute > now(g)], ['open', true], '前提：这句私下还价说完了、此刻仍作数');
  assert.deepEqual([privateTalk.out.counterparty, privateTalk.out.status], [npc, 'open'], '前提：居民之间确有一句作数的私下还价');
  assert.equal((g.menu(null).offers ?? []).some((o) => o.id === privateTalk.out.id), false, '居民之间私下的还价看不见');
  assert.equal((entry(g, 'act_offer_accept')?.slots.offer ?? []).includes(privateTalk.out.id), false, '应单菜单里也不列');
});

test('21 开谈有记性（李白 12-11 整体裁定 1）：被晾过的单、对方原价撤旧挂新的单当天不再喊；更优的单立即谈；对方答过话的接着谈；卖出即翻篇，长挂单可以再谈', async () => {
  const { g, avatar, npc, place } = await world('bargain-21-');
  const turn = turnMinutes(g.engine);
  // 化身多备铜钱（最后要挂一张 20 枚的求购单），居民多备口粮（先后要卖出、再谈几个 5 件）。
  grant(g, avatar, COIN, 100);
  grant(g, npc, RATION, 40);
  // 前提同用例 16：居民 5 件口粮卖过 20 枚（A = 20），此刻化身摆着 5 件 10 枚的卖单（L = 10）；化身挂一张 1 枚求 5 件的长挂单（不过期）。
  const sold = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 20, expiresAtMinute: standsUntil(g) });
  ok(sold);
  ok(rule(g, acceptOffer, { offer: sold.out.id, from: acct(g, avatar, COIN) }));
  ok(rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) }));
  const postBid = (coins) => { const b = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: coins, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) }); ok(b); return b.out; };
  const bid = postBid(1);
  const t0 = now(g);
  const span = 20;
  const talk = (horizon) => {
    const at = now(g);
    return haggle(g.engine, g.state, npc, at, { courses: needCourses(g.engine, g.state, npc, at), unmet: [], lacks: [], known: {}, pace: { press: 0n, horizon }, hand: () => atHand(g.engine, g.state, npc), sellAt: zoneOf(g, npc) }, []).waiting;
  };
  /** 居民记着的、在这儿谈过的那一档（拿铜钱求口粮的单）。 */
  const mark = () => Object(recall(g.engine, g.state, npc, place, ASPECT.haggle, now(g))?.v)[`${COIN}->${RATION}`] ?? null;
  assert.equal(mark(), null, '前提：还没在这儿谈过');
  const first = talk(t0 + span);
  assert.ok(first, '头一回开口');
  assert.deepEqual([first.replyTo, Number(first.want.qty), first.expiresAtMinute], [bid.id, 20, t0 + turn + turn], '开在 A = 20，等对方听完再答一句');
  assert.deepEqual(mark(), { give: '1', want: '5' }, '开口那一笔里记下谈过这一档（1 枚求 5 件）');
  // ① 化身一个字不回，那句到期（居民等答话就醒在这一刻）。照算此刻价格挪得动（turn = 1 时 t = 2 ÷ 20，开价 19 < 上一句 20），不拦就会再喊一句。
  ok(g.advance(turn + turn));
  assert.equal(now(g), first.expiresAtMinute);
  assert.equal(offer(g, bid.id).status, 'open', '前提：那张长挂单没变、还摆着');
  assert.equal(talk(t0 + span), null, '被晾过的单：当天不再对它开口');
  assert.equal(offers(g).filter((o) => o.maker === npc && o.replyTo === bid.id).length, 1, '对这张单只说过一句');
  // ② 对方原价撤旧挂新（换了个号，条件没变）：不比谈过的那一档更划算，仍不开口。
  ok(rule(g, cancelOffer, { offer: bid.id, by: avatar }));
  const bid2 = postBid(1);
  assert.equal(talk(t0 + span), null, '原价撤旧挂新：当天仍不开口');
  assert.equal(offers(g).some((o) => o.maker === npc && o.replyTo === bid2.id), false);
  // ③ 对方改成更优的价重挂（2 枚求 5 件）：立即开谈，从头谈起（开在 A = 20），记着的那一档跟着抬高。
  ok(rule(g, cancelOffer, { offer: bid2.id, by: avatar }));
  const bid3 = postBid(2);
  const s0 = now(g);
  const span2 = 8;
  const again = talk(s0 + span2);
  assert.ok(again, '更优的单：立即开谈');
  assert.deepEqual([again.replyTo, Number(again.want.qty)], [bid3.id, 20]);
  assert.deepEqual(mark(), { give: '2', want: '5' }, '记着的那一档抬到 2 枚求 5 件');
  // ④ 对方答过话（还了一句又走开）：话头还在，不算被晾。过一半的可谈时间，居民对这张单接着谈，已谈的时间照算、只朝对方挪。
  // 先等居民这句说完（听达）再还价（收口五，批文第 11 组）；下面的推进量相应减去这一句的工夫，总时刻仍落在 s0 + span2 / 2。
  ok(g.advance(turn));
  ok(g.act({ act: 'act_offer_counter', targets: { offer: again.id, goods: COIN }, numbers: { qty: 3, wantQty: 5 } }));
  assert.equal(offer(g, again.id).status, 'countered', '前提：居民那句被化身还过');
  const mine = offers(g).find((o) => o.maker === avatar && o.replyTo === again.id);
  ok(g.act({ act: 'act_offer_cancel', targets: { offer: mine.id } }));
  ok(g.advance(span2 / 2 - turn));
  assert.equal(offer(g, bid3.id).status, 'open', '前提：那张单还摆着');
  const more = talk(s0 + span2);
  assert.ok(more, '对方答过话：接着谈');
  // t = (已谈 4 分钟) ÷ (从头一回开口到必须走开 8 分钟) = 1/2：p = 20 − (20 − 10) × 1/2 = 15。
  assert.deepEqual([more.replyTo, Number(more.want.qty)], [bid3.id, 15]);
  // ⑤ 这句化身又没答、到期了：这回是被晾，当天不再对它开口（照算挪得动：t = 6 ÷ 8，开价 13 < 上一句 15）。
  ok(g.advance(turn + turn));
  assert.equal(talk(s0 + span2), null, '又被晾：当天不再开口');
  // ⑥ 翻篇：居民卖出一笔（化身另挂一张他肯一口接的求购单，居民经真实的拿主意入口应单）即忘掉谈过的那一档，那张长挂单可以再谈。
  const deals = tradeRecords(g.engine, g.state).length;
  const good = postBid(20);
  decide(g.engine, g.state, npc, now(g));
  assert.equal(tradeRecords(g.engine, g.state).length, deals + 1, '前提：居民应了那张 20 枚求 5 件的单（真实成交）');
  assert.equal(offer(g, good.id).status, 'filled');
  const anew = talk(s0 + span2);
  assert.ok(anew, '卖出即翻篇：对那张长挂单可以再谈');
  assert.equal(anew.replyTo, bid3.id);
});

test('22 真实的来回（李白 12-11 整体裁定 2）：摆了一阵的卖单被还价，摆单的人按「摆出以来」的时间让一步、真的还回一句，对方接下即成交', async () => {
  const { g, avatar, npc } = await world('bargain-22-');
  const turn = turnMinutes(g.engine);
  grant(g, avatar, COIN, 100);
  grant(g, npc, RATION, 40);
  // 前提同用例 7：居民 5 件口粮卖过 20 枚（A = 20）；化身摆着 5 件 10 枚的口粮卖单（眼前最低，L = 10）。
  const sold = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 20, expiresAtMinute: standsUntil(g) });
  ok(sold);
  ok(rule(g, acceptOffer, { offer: sold.out.id, from: acct(g, avatar, COIN) }));
  ok(rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) }));
  // 居民摆出一张卖单：5 件 20 枚（照他最近的卖价）。牌子摆了一阵没人理。
  const ask = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 20, expiresAtMinute: standsUntil(g) });
  ok(ask);
  const posted = now(g);
  const stood = 2;
  ok(g.advance(stood));
  assert.equal(offer(g, ask.out.id).status, 'open', '前提：那张卖单还摆着');
  // 化身还价：出 8 枚要那 5 件（低于居民的底价 10，接不下）。
  ok(g.act({ act: 'act_offer_counter', targets: { offer: ask.out.id, goods: COIN }, numbers: { qty: 8, wantQty: 5 } }));
  const mine = offers(g).find((o) => o.maker === avatar && o.replyTo === ask.out.id);
  assert.ok(mine, '前提：化身的还价挂出');
  const deals = tradeRecords(g.engine, g.state).length;
  // 居民听完这句（turn 分钟）。
  ok(g.advance(turn));
  const at = now(g);
  // 前提：照居民自己真实的节奏（离必须走开还远），这一分钟挪不到一枚，他自己没答也没接；下面按给定的节奏手算核对。
  assert.equal(offers(g).some((o) => o.maker === npc && o.replyTo === mine.id), false, '前提：真实节奏下居民这一分钟没答');
  assert.equal(tradeRecords(g.engine, g.state).length, deals, '前提：也没接');
  assert.equal(offer(g, mine.id).status, 'open', '前提：化身那句还作数');
  // 给定节奏：必须走开的时刻 = 摆出后 2 × (stood + turn) 分钟。从摆出那张单算起已过 stood + turn 分钟，t = 1/2：开价 20 − (20 − 10) × 1/2 = 15。
  // （若只从被搭话那一刻算起，才谈了 turn 分钟，turn = 1 时 t = 1/4，开价会是 18。）
  const out = haggle(g.engine, g.state, npc, at, { courses: needCourses(g.engine, g.state, npc, at), unmet: [], lacks: [], known: {}, pace: { press: 0n, horizon: posted + 2 * (stood + turn) }, hand: () => atHand(g.engine, g.state, npc), sellAt: zoneOf(g, npc) }, []);
  const reply = out.waiting;
  assert.ok(reply, '摆单的人真的还回一句');
  assert.deepEqual([reply.replyTo, reply.thread, reply.counterparty, Number(reply.give.qty), Number(reply.want.qty)], [mine.id, ask.out.id, avatar, 5, 15], '还的是化身那句，5 件要 15 枚');
  assert.equal(offer(g, mine.id).status, 'countered', '化身那句被还过（真实的一来一回）');
  // 化身接下居民这句：成交，两边守恒，成交价回写。先等居民这句说完（听达）才接得了（收口五，批文第 11 组）。
  ok(g.advance(turn));
  const before = { a: [sumOf(g, avatar, COIN), sumOf(g, avatar, RATION)], n: [sumOf(g, npc, COIN), sumOf(g, npc, RATION)] };
  ok(g.act({ act: 'act_offer_accept', targets: { offer: reply.id } }));
  assert.equal(offer(g, reply.id).status, 'filled');
  assert.deepEqual([sumOf(g, avatar, COIN), sumOf(g, avatar, RATION)], [before.a[0] - 15, before.a[1] + 5]);
  assert.deepEqual([sumOf(g, npc, COIN), sumOf(g, npc, RATION)], [before.n[0] + 15, before.n[1] - 5]);
  assert.equal(tradeRecords(g.engine, g.state).length, deals + 1);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const t = priceBeliefs(g.engine, g.state, npc, RATION, COIN, now(g)).trades[0];
  assert.deepEqual([t.side, Number(t.qty), Number(t.price)], ['sold', 5, 15], '谈出来的价回写居民的知情库');
});

test('23 站着等答话时自己摆着的单原号留着（李白 12-11 整体裁定 3）：快到期的卖单不在两句话的工夫里到期换号，也不续成跟着等答话到期的短单', async () => {
  const { g, avatar, npc } = await world('bargain-23-');
  const turn = turnMinutes(g.engine);
  const market = marketOf(g.engine, g.state, npc);
  assert.ok(market, '前提：居民有本聚落的市集');
  grant(g, npc, RATION, 40);
  for (const who of [avatar, npc]) if (zoneOf(g, who) !== market) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: market }] }));
  // 前提同用例 11：居民在市集上真实卖过口粮（5 件 10 枚）；化身挂一张 1 枚要 5 件的求购单（接不下，居民会开口还价）。
  const from = acct(g, npc, RATION);
  const sold = rule(g, postOffer, { from, qty: 5, wantTo: acct(g, npc, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) });
  ok(sold);
  ok(rule(g, acceptOffer, { offer: sold.out.id, from: acct(g, avatar, COIN) }));
  const at = now(g);
  // 居民自己在这儿摆着一张卖单：照他卖过的价（5 件 10 枚，出货户是随身那一户口粮，收钱进随身的铜钱户），再过 1 分钟就到期。
  const wantTo = carriedBulk(g.engine, g.state, npc, COIN, from.split('/')[1]);
  assert.ok(wantTo, '前提：居民随身有铜钱户');
  const own = rule(g, postOffer, { from, qty: 5, wantTo, wantQty: 10, expiresAtMinute: at + 1 });
  ok(own);
  ok(rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) }));
  assert.equal(g.state.activities?.[npc]?.due, undefined, '前提：居民此刻没在忙');
  const felt = needCourses(g.engine, g.state, npc, at).filter((c) => c.s > 0n && c.s >= (perceivedAt8(g.engine, g.state, npc, c.row) ?? 0n));
  assert.deepEqual(felt.map((c) => c.row.id), [], '前提：居民此刻没感觉到任何需要，出来挣钱');
  assert.equal(zoneOf(g, npc), market, '前提：居民站在市集上');
  decide(g.engine, g.state, npc, at);
  const waiting = offers(g).find((o) => o.maker === npc && o.replyTo !== null && o.status === 'open');
  assert.ok(waiting, '居民对接不下的求购单开口还价，站着等答话（被测路径确实走到）');
  assert.ok(own.out.expiresAtMinute <= waiting.expiresAtMinute, '前提：那张卖单本来会在等答话的工夫里到期');
  const held = offer(g, own.out.id);
  assert.equal(held.status, 'open', '那张卖单原号还摆着');
  assert.ok(held.expiresAtMinute > waiting.expiresAtMinute + 1, `到期续到等答话之后（${held.expiresAtMinute}），不是跟着等答话到期的短单（等到 ${waiting.expiresAtMinute}）`);
  // 等答话的头一句话工夫过去：那张卖单本来此刻到期，现在原号仍作数（居民还站着等，没再拿主意）。
  ok(g.advance(turn));
  const mid = offer(g, own.out.id);
  assert.ok(mid !== undefined && mid.status === 'open' && mid.expiresAtMinute > now(g), `本来到期的这一分钟，原号仍作数（${mid?.status} ${mid?.expiresAtMinute}）`);
  // 等的那句到期（化身不答），居民再拿主意。没有同样条件另开的新号；原号还摆不摆着，只看他是不是动身离开了（裁定 r4：走路、睡觉即收摊，否则照常留着）。
  ok(g.advance(turn));
  const twins = offers(g).filter((o) => o.maker === npc && o.replyTo === null && o.id !== sold.out.id && o.id !== own.out.id && o.give.resource === RATION && String(o.give.qty) === '5' && o.want.resource === COIN && String(o.want.qty) === '10');
  assert.deepEqual(twins.map((o) => o.id), [], '没有同样条件另开的新号');
  const after = offer(g, own.out.id);
  const standing = after !== undefined && after.status === 'open' && after.expiresAtMinute > now(g);
  const doing = g.state.activities?.[npc]?.effects?.[0]?.op;
  assert.equal(standing, doing !== 'walk' && doing !== 'sleep', `原号仍摆着 = 他没动身离开（${after?.status}；手上的事 ${doing}）`);
});

test('24 成交即翻篇（李白 12-11 整体裁定 1）：买到一笔、或自己那句还价被对方接下，居民都忘掉谈过的那一档，被晾过的长挂单可以再谈', async () => {
  const { g, avatar, npc, place } = await world('bargain-24-');
  const turn = turnMinutes(g.engine);
  grant(g, avatar, COIN, 100);
  grant(g, npc, RATION, 40);
  // 前提同用例 16：居民 5 件口粮卖过 20 枚（A = 20）；化身摆着两张 5 件 10 枚的卖单（居民买走一张后眼前仍有一张，L = 10 不变）；化身挂一张 1 枚求 5 件的长挂单。
  const sold = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 20, expiresAtMinute: standsUntil(g) });
  ok(sold);
  ok(rule(g, acceptOffer, { offer: sold.out.id, from: acct(g, avatar, COIN) }));
  const askA = rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) });
  ok(askA);
  ok(rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) }));
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const t0 = now(g);
  const horizon = t0 + 4 * (turn + turn);
  const talk = () => {
    const at = now(g);
    return haggle(g.engine, g.state, npc, at, { courses: needCourses(g.engine, g.state, npc, at), unmet: [], lacks: [], known: {}, pace: { press: 0n, horizon }, hand: () => atHand(g.engine, g.state, npc), sellAt: zoneOf(g, npc) }, []).waiting;
  };
  const mark = () => Object(recall(g.engine, g.state, npc, place, ASPECT.haggle, now(g))?.v)[`${COIN}->${RATION}`] ?? null;
  const first = talk();
  assert.ok(first, '头一回开口');
  assert.deepEqual(mark(), { give: '1', want: '5' }, '前提：记下谈过这一档');
  ok(g.advance(turn + turn));
  assert.equal(talk(), null, '前提：被晾过，不再对它开口');
  // ① 买到：居民买下化身的一张卖单（真实成交，居民是买方）。成交那一笔里就忘掉谈过的那一档。
  ok(rule(g, acceptOffer, { offer: askA.out.id, from: acct(g, npc, COIN) }));
  assert.equal(mark(), null, '买到即翻篇');
  // 翻了篇，那张长挂单可以再谈：已谈 2 × turn 分钟 ÷ 可谈 8 × turn 分钟 = 1/4，开价 20 − ⌊(20 − 10) × 1/4⌋ = 18（只朝对方挪：低于上一句 20）。
  const re = talk();
  assert.ok(re, '翻篇后对那张长挂单再开口');
  assert.deepEqual([re.replyTo, Number(re.want.qty)], [bid.out.id, 18]);
  assert.deepEqual(mark(), { give: '1', want: '5' }, '再开口又记下这一档');
  // ② 自己那句还价被对方接下：化身接下居民这句（真实成交，居民是卖方、成交发生在化身这一步里）。居民同样翻篇。
  // 先等居民这句说完（听达）才接得了（收口五，批文第 11 组）。
  ok(g.advance(turn));
  ok(g.act({ act: 'act_offer_accept', targets: { offer: re.id } }));
  assert.equal(offer(g, re.id).status, 'filled', '前提：居民那句被接下，成交');
  assert.equal(mark(), null, '还价被对方接下即翻篇');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('25 睡一觉翻篇（李白 12-05、12-11 裁定）：被晾过的那一档，居民自己睡下时同扑空一起忘掉，玩家的长挂单不会被一直晾着', async () => {
  const { g, avatar, npc, place } = await world('bargain-25-');
  // 前提同用例 16：A = 20、L = 10；化身挂一张 1 枚求 5 件的长挂单（不过期）。
  const sold = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 20, expiresAtMinute: standsUntil(g) });
  ok(sold);
  ok(rule(g, acceptOffer, { offer: sold.out.id, from: acct(g, avatar, COIN) }));
  ok(rule(g, postOffer, { from: acct(g, avatar, RATION), qty: 5, wantTo: acct(g, avatar, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) }));
  const bid = rule(g, postOffer, { from: acct(g, avatar, COIN), qty: 1, wantTo: acct(g, avatar, RATION), wantQty: 5, expiresAtMinute: standsUntil(g) });
  ok(bid);
  const t0 = now(g);
  const first = haggle(g.engine, g.state, npc, t0, { courses: needCourses(g.engine, g.state, npc, t0), unmet: [], lacks: [], known: {}, pace: { press: 0n, horizon: null }, hand: () => atHand(g.engine, g.state, npc), sellAt: zoneOf(g, npc) }, []).waiting;
  assert.ok(first, '居民对长挂单开口');
  const mark = () => Object(recall(g.engine, g.state, npc, place, ASPECT.haggle, now(g))?.v)[`${COIN}->${RATION}`] ?? null;
  assert.deepEqual(mark(), { give: '1', want: '5' }, '前提：记下谈过这一档');
  // 化身一直不答。推进到居民自己睡下（真实的拿主意；半小时一步，最多 30 小时）。
  const deals = () => tradeRecords(g.engine, g.state).filter((r) => r.parties.includes(npc)).length;
  const before = deals();
  const asleep = () => g.state.activities?.[npc]?.effects?.[0]?.op === 'sleep';
  for (let i = 0; i < 60 && !asleep(); i += 1) ok(g.advance(30));
  assert.ok(asleep(), '前提：居民自己睡下了');
  assert.equal(deals(), before, '前提：这期间居民没有成交（否则是成交翻的篇，不是睡觉）');
  assert.equal(mark(), null, '睡下即忘掉谈过的那一档');
});

test('26 小预算买家不被截顶锁死（李白 12-11 裁定 r5）：钱不够一次买齐所缺，照参照价卖的小批卖单照样买下；远贵于参照价的宰客单不接，只照自己的价还一句', async () => {
  const { g, avatar, npc } = await world('bargain-26-');
  const POT = 'res_clay_pot';
  const one = 100000000n;
  // 买方（居民）手上只剩 9 枚铜钱；卖方（化身）有 3 只散装的陶罐。
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const a of accountsOf(g.engine, g.state, npc).filter((x) => x.resource === COIN && x.balance > 0)) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: COIN, qty: a.balance }], reason: 'verb_take' }, tx);
  }));
  grant(g, npc, COIN, 9);
  grant(g, avatar, POT, 3);
  assert.equal(sumOf(g, npc, COIN), 9, '前提：居民只有 9 枚铜钱');
  // 化身摆一张小批卖单：1 只罐 2 枚。居民没买卖过罐，眼前这张单就是他的参照价（每只 2 枚）。
  const askA = rule(g, postOffer, { from: acct(g, avatar, POT), qty: 1, wantTo: acct(g, avatar, COIN), wantQty: 2, expiresAtMinute: standsUntil(g) });
  ok(askA);
  const at = now(g);
  const facts = priceBeliefs(g.engine, g.state, npc, POT, COIN, at);
  assert.deepEqual([facts.trades.length, facts.asks.map((a) => a.offer)], [0, [askA.out.id]], '前提：没成交过罐，眼前只有这一张卖单');
  // 居民缺 10 只罐（原有的全坏了，紧迫度满格）；预算基数 n 同 lacksOf 的口径 max(缺的件数, ⌈安全边际天数⌉)。
  const days = (bufferDays8(g.engine, g.state, npc) + one - 1n) / one;
  const lack = (q) => ({ resource: POT, q, s: one, n: q > days ? q : days });
  const courses = needCourses(g.engine, g.state, npc, at);
  // 10 只照参照价要 20 枚，他只有 9 枚：一次买不齐。旧算法先把 10 只的出价上限截成 min(9, 20) = 9 再折单价，2 × 10 > 9 × 1，连 1 只 2 枚也「买不起」；
  // 照这张单的件数读：1 只不超过要的 10 只，上限取参照价 20，2 × 10 ≤ 20 × 1，买下。
  const coins = sumOf(g, npc, COIN);
  const pots = sumOf(g, npc, POT);
  assert.equal(buyFromAsks(g.engine, g.state, npc, at, [], courses, {}, [], [lack(10n)]), true, '照参照价卖的小批卖单：买下');
  assert.equal(offer(g, askA.out.id).status, 'filled');
  assert.deepEqual([sumOf(g, npc, COIN), sumOf(g, npc, POT)], [coins - 2, pots + 1], '付 2 枚，得 1 只');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 反例：化身再摆一张宰客单，1 只 7 枚（居民此刻正好付得出 7 枚）。参照价是他刚买的每只 2 枚，还缺 9 只照参照价 18 枚：7 × 9 > 18 × 1，不接。
  const askG = rule(g, postOffer, { from: acct(g, avatar, POT), qty: 1, wantTo: acct(g, avatar, COIN), wantQty: 7, expiresAtMinute: standsUntil(g) });
  ok(askG);
  assert.equal(sumOf(g, npc, COIN), 7, '前提：居民付得出 7 枚（不是因为没钱才不接）');
  assert.equal(buyFromAsks(g.engine, g.state, npc, at, [], courses, {}, [], [lack(9n)]), false, '远贵于参照价的宰客单：不接');
  assert.equal(offer(g, askG.out.id).status, 'open');
  assert.equal(sumOf(g, npc, COIN), 7, '钱一文不动');
  // 当面只照自己的价还一句：这 1 只肯出 ⌊18 × 1 ÷ 9⌋ = 2 枚（旧算法这里是 ⌊min(7, 18) × 1 ÷ 9⌋ = 0，直接走开）。
  const out = haggle(g.engine, g.state, npc, at, { courses, unmet: [], lacks: [lack(9n)], known: {}, pace: { press: 0n, horizon: null }, hand: () => atHand(g.engine, g.state, npc), sellAt: null }, []);
  assert.ok(out.waiting, '不算出 0 走开，开口还价');
  assert.deepEqual([out.waiting.replyTo, out.waiting.give.resource, Number(out.waiting.give.qty), out.waiting.want.resource, Number(out.waiting.want.qty)], [askG.out.id, COIN, 2, POT, 1], '出 2 枚要那 1 只');
});

// ── 玩家完整体验（李白 12-11 裁定 r6）：等得到还价、看得清、接得住；走开或睡下即收摊 ──

/**
 * 玩家等还价的场面：化身与居民都在居民的市集上，居民在这儿真实卖过口粮（5 件 10 枚）、此刻没感觉到任何需要；化身经菜单挂一张 1 枚求 5 件的求购单（居民接不下，会开口还价）。
 * 居民手上有一件 busy 分钟的事（像放下器物那样只占时间），做完那一刻他才拿主意——于是他的还价落在化身等待的途中。
 */
async function waitingScene(tag, busy) {
  const { g, avatar, npc } = await world(tag);
  const market = marketOf(g.engine, g.state, npc);
  assert.ok(market, '前提：居民有本聚落的市集');
  grant(g, avatar, COIN, 100);
  grant(g, npc, RATION, 40);
  for (const who of [avatar, npc]) if (zoneOf(g, who) !== market) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: market }] }));
  const sold = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) });
  ok(sold);
  ok(rule(g, acceptOffer, { offer: sold.out.id, from: acct(g, avatar, COIN) }));
  ok(g.act({ act: 'act_offer_post', targets: { goods: COIN, want: RATION }, numbers: { qty: 1, wantQty: 5, minutes: STANDS } }));
  const bid = offers(g).find((o) => o.maker === avatar && o.status === 'open' && o.replyTo === null);
  assert.ok(bid, '前提：化身的求购单挂出');
  const t0 = now(g);
  const felt = needCourses(g.engine, g.state, npc, t0).filter((c) => c.s > 0n && c.s >= (perceivedAt8(g.engine, g.state, npc, c.row) ?? 0n));
  assert.deepEqual(felt.map((c) => c.row.id), [], '前提：居民此刻没感觉到任何需要，出来挣钱');
  assert.equal(zoneOf(g, npc), market, '前提：居民站在市集上');
  assert.equal(g.state.activities?.[npc]?.due, undefined, '前提：居民此刻没在忙');
  ok(startActivity(g.engine, g.state, { effects: [{ op: 'time', minutes: busy }] }, npc));
  assert.equal(g.state.activities?.[npc]?.due, t0 + busy, '前提：居民手上的事 busy 分钟后做完');
  return { g, avatar, npc, bid, t0 };
}

test('27 玩家等得到还价（李白 12-11 裁定 r6）：等待在听到还价的那一分钟提前收住，界面标出这是还价、还剩几分钟，当场接下即成交', async () => {
  const busy = 3;
  const { g, avatar, npc, bid, t0 } = await waitingScene('bargain-27-', busy);
  const turn = turnMinutes(g.engine);
  // 化身经菜单等 10 分钟。居民第 busy 分钟做完手上的事、开口还价，化身再过一句话的工夫（turn 分钟）听到：等待就在这一刻收住。
  const r = g.act({ act: 'act_wait', numbers: { minutes: 10 } });
  ok(r);
  assert.deepEqual([r.stoppedByWatch, r.advancedMinutes], [true, busy + turn], '听到还价的那一分钟提前收住，没等满 10 分钟');
  assert.equal(now(g), t0 + busy + turn);
  assert.equal(g.state.activities?.[avatar], undefined, '等着的人手上没有在做的事（别人才好对他开口）');
  // 界面：视图里看得见这句还价，标着是还价，带到期时刻与还剩几分钟；化身自己那张单标着自己的、不是还价。
  const shown = g.menu(null).offers;
  const said = shown.find((o) => o.counter === true);
  assert.ok(said, '视图里有一句还价');
  const row = offer(g, said.id);
  assert.deepEqual([row.maker, row.counterparty, row.replyTo], [npc, avatar, bid.id], '是居民对化身那张求购单还的价');
  assert.deepEqual([said.mine, said.give.resource, said.give.qty, said.want.resource, said.expiresAtMinute, said.expiresIn], [false, RATION, '5', COIN, t0 + busy + turn + turn, turn], '交出什么、要什么、几时到期、还剩几分钟照实给出');
  const mine = shown.find((o) => o.id === bid.id);
  assert.deepEqual([mine.mine, mine.counter, mine.expiresAtMinute, mine.expiresIn], [true, false, t0 + STANDS, STANDS - busy - turn], '自己摆着的单不是还价；挂的时候说摆 STANDS 分钟，到期时刻 = 挂出那一刻 + STANDS，此刻还剩 STANDS 减去已过的分钟');
  // 当场接下：成交，两边守恒。
  const price = Number(said.want.qty);
  const before = [sumOf(g, avatar, COIN), sumOf(g, avatar, RATION), sumOf(g, npc, COIN), sumOf(g, npc, RATION)];
  const deals = tradeRecords(g.engine, g.state).length;
  ok(g.act({ act: 'act_offer_accept', targets: { offer: said.id } }));
  assert.equal(offer(g, said.id).status, 'filled');
  assert.deepEqual([sumOf(g, avatar, COIN), sumOf(g, avatar, RATION), sumOf(g, npc, COIN), sumOf(g, npc, RATION)], [before[0] - price, before[1] + 5, before[2] + price, before[3] - 5]);
  assert.equal(tradeRecords(g.engine, g.state).length, deals + 1);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('28 玩家不理那句还价、接着再等（李白 12-11 裁定 r6）：不会立刻又被同一句打断', async () => {
  const busy = 3;
  const { g, npc, bid } = await waitingScene('bargain-28-', busy);
  const turn = turnMinutes(g.engine);
  const first = g.act({ act: 'act_wait', numbers: { minutes: 10 } });
  ok(first);
  assert.deepEqual([first.stoppedByWatch, first.advancedMinutes], [true, busy + turn], '前提：头一回等待被这句还价收住');
  const said = g.menu(null).offers.find((o) => o.counter === true);
  assert.ok(said, '前提：视图里有这句还价');
  // 不接，再等一句话的工夫：这句已经听到过了，不再打断；它到期后居民也不会对同一张单再喊（被晾过）。
  const again = g.act({ act: 'act_wait', numbers: { minutes: turn } });
  ok(again);
  assert.deepEqual([again.stoppedByWatch === true, again.advancedMinutes], [false, turn], '同一句还价不会立刻再打断等待');
  assert.equal(offers(g).filter((o) => o.maker === npc && o.replyTo === bid.id).length, 1, '居民对这张单只说过这一句');
});

test('29 玩家走开或睡下即收摊（李白 12-11 裁定 r6）：摆着的单在启程、入睡那一刻撤掉，在场的人看不到、不当眼前的价；瞬间挪走的人留下的单也不算眼前的价', async () => {
  const { g, avatar, npc, place } = await world('bargain-29-');
  const mineOpen = () => offers(g).find((o) => o.maker === avatar && o.status === 'open' && o.replyTo === null);
  const postAsk = () => { ok(g.act({ act: 'act_offer_post', targets: { goods: RATION, want: COIN }, numbers: { qty: 5, wantQty: 9, minutes: STANDS } })); const o = mineOpen(); assert.ok(o, '前提：化身的卖单挂出'); return o; };
  /** 居民眼里：视图里对他摆着的单、比价读口里眼前的卖单。 */
  const seenBy = (id) => (offersInView(g.engine, g.state, npc) ?? []).some((o) => o.id === id);
  const pricedBy = (id) => priceBeliefs(g.engine, g.state, npc, RATION, COIN, now(g)).asks.some((a) => a.offer === id);
  const npcHere = () => assert.equal(zoneOf(g, npc), place, '前提：居民还在原地看着');
  // ① 瞬间挪走（move，不经走路）：单子没撤，但挂单人不在摊前，居民不把它当眼前的价；同一分钟里先读过一次也不读到旧值。挪回来又算。
  const m = postAsk();
  npcHere();
  assert.deepEqual([seenBy(m.id), pricedBy(m.id)], [true, true], '前提：化身在场时居民看得见这张卖单、当眼前的价');
  const market = marketOf(g.engine, g.state, avatar);
  const elsewhere = market !== null && market !== place ? market : String(homePlaceOf(g.engine, g.state, avatar));
  assert.notEqual(elsewhere, place, '前提：有别处可去');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: elsewhere }] }));
  assert.equal(offer(g, m.id).status, 'open', '前提：瞬间挪走不经走路，单子还记着 open');
  assert.equal(pricedBy(m.id), false, '挂单人不在场：不进居民的比价读口（同一分钟也不读旧值）');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: place }] }));
  assert.equal(pricedBy(m.id), true, '挪回来又算');
  // ② 睡下：入睡那一刻撤单。先过一阵攒出一点睡意。
  ok(g.advance(20));
  npcHere();
  assert.equal(offer(g, m.id).status, 'open', '前提：那张卖单还摆着');
  const bed = now(g);
  const slept = g.act({ act: 'act_sleep' });
  ok(slept);
  assert.ok(slept.advancedMinutes > 0, '前提：真的睡了一觉');
  assert.deepEqual([offer(g, m.id).status, offer(g, m.id).closedAtMinute], ['cancelled', bed], '入睡那一刻（不是醒来时）撤掉');
  npcHere();
  assert.deepEqual([seenBy(m.id), pricedBy(m.id)], [false, false], '居民看不到、也不当眼前的价');
  // ③ 走开：启程那一刻撤单。
  const w = postAsk();
  npcHere();
  assert.deepEqual([seenBy(w.id), pricedBy(w.id)], [true, true], '前提：新挂的卖单居民看得见');
  const dest = g.menu(null).affordances.find((a) => a.act === 'act_walk')?.slots.place ?? [];
  assert.ok(dest.length > 0 && dest[0] !== place, '前提：有地方可走');
  const start = now(g);
  const walked = g.act({ act: 'act_walk', slots: { place: 0 } });
  ok(walked);
  assert.ok(walked.advancedMinutes > 0 && zoneOf(g, avatar) !== place, '前提：真的走了一段、离开了原地');
  assert.deepEqual([offer(g, w.id).status, offer(g, w.id).closedAtMinute], ['cancelled', start], '启程那一刻（不是走到时）撤掉');
  assert.deepEqual([seenBy(w.id), pricedBy(w.id)], [false, false], '居民看不到、也不当眼前的价');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
