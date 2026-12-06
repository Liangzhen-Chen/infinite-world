// 12-04 盲审止血 A 批（李白 12-05 裁定）：废品换货与保留价、散货并户、多口之家实物日耗、在途不成交、做工收尾、取水件数上限。
// 真实开局，不 mock、不改数据；前提经账本、要约、取用的正式入口造。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { lotSpot, openAccount, parseAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { acceptOffer, cancelOffer, offerOrNull, payingAccount, postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { bilateralTrade, receivingAccount, whereOf } from '../../server-plugin/rules/economy/trade.mjs';
import { bufferDays8, householdDaily, householdOf, marketOf, pantryOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { maySell, sellSurplus } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { workStep } from '../../server-plugin/rules/act/work-mind.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { drawHere, drawnAt, drawnRoom } from '../../server-plugin/rules/place/resource-field.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf } from '../support/alive1-world.mjs';
import { accountsOf, postStockTake, tradeRecords } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return openWorld(r); };

const COIN = 'res_coin_civic';
const OATS = 'res_oats';
const SALT = 'res_salt';
const WATER = 'res_water';
const STICK = 'res_ash_walking_stick';
const now = (g) => clockMinute(g.engine, g.state);
const tx = (g, f) => { let out; const r = runTransaction(g.engine, g.state, (t) => { try { out = f(t); } catch (e) { console.log(e.message); throw e; } }); assert.equal(r.ok, true, JSON.stringify(r.code)); return out; };
const total = (g, who, resource) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === resource).reduce((s, a) => s + Number(a.balance), 0);
const courses = (g, who) => needCourses(g.engine, g.state, who, now(g));
const grant = (g, who, resource, qty) => tx(g, (t) => {
  const account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', t);
  post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  return account;
});
const empty = (g, who, resource) => tx(g, (t) => {
  for (const a of accountsOf(g.engine, g.state, who).filter((x) => x.resource === resource && x.balance > 0)) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource, qty: a.balance }], reason: 'verb_take' }, t);
});

/** 同一地点、不同户的两个居民。 */
function strangers(g, residents) {
  const rows = rowsOf(g);
  for (const a of residents) {
    const b = residents.find((x) => x !== a && rows[x].household !== rows[a].household && whereOf(g.engine, g.state, x)?.[0] === whereOf(g.engine, g.state, a)?.[0]);
    if (b !== undefined) return [a, b];
  }
  throw new Error('no two strangers share a place');
}

/** buyer 挂一张：拿 give 求 want。 */
function bid(g, buyer, give, qty, want, wantQty) {
  const from = grant(g, buyer, give, qty);
  return tx(g, (t) => postOffer(g.engine, g.state, { from, qty, wantTo: openAccount(g.engine, g.state, buyer, { kind: want }, 'purpose_general', t), wantQty }, t));
}

const may = (g, seller, o) => maySell(g.engine, g.state, seller, offerOrNull(g.engine, g.state, o.id), new Map([[o.want.resource, -BigInt(o.want.qty)]]), courses(g, seller), now(g));

test('废品换不走粮：1 根手杖、可白打的水换 50 kg 燕麦都被拒；铜钱照卖', async () => {
  const { g, residents } = await open('fixa-junk-');
  const [seller, buyer] = strangers(g, residents);
  const hand = grant(g, seller, OATS, 200000);
  const had = total(g, seller, OATS);
  let stick;
  tx(g, (t) => {
    stick = openAccount(g.engine, g.state, buyer, { kind: STICK }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: STICK, qty: 1 }, { account: stick, delta: 1 }], reason: 'verb_grant' }, t);
  });
  const junk = tx(g, (t) => postOffer(g.engine, g.state, { from: stick, qty: 1, wantTo: openAccount(g.engine, g.state, buyer, { kind: OATS }, 'purpose_general', t), wantQty: 50000 }, t));
  tx(g, (t) => postStockTake(g.engine, g.state, { unit: 'loc_bs', stockResource: 'res_mat_potter_clay', product: 'res_clay', qty: 1, holder: buyer, reason: 'verb_take' }, t));
  const clay = accountsOf(g.engine, g.state, buyer).find((x) => x.resource === 'res_clay' && x.balance > 0).account;
  const mud = tx(g, (t) => postOffer(g.engine, g.state, { from: clay, qty: 1, wantTo: openAccount(g.engine, g.state, buyer, { kind: OATS }, 'purpose_general', t), wantQty: 50000 }, t));
  // 水：卖方家里断了水，但记得水源、可以白打，一样不拿粮换。
  for (const m of householdOf(g.engine, g.state, seller).members) empty(g, m, WATER);
  const wet = /** @type {never} */ ({ maker: buyer, give: { resource: WATER, qty: 1n }, want: { resource: OATS, qty: 50000n } });
  assert.equal(may(g, seller, junk), false, '手杖');
  assert.equal(may(g, seller, mud), false, '泥');
  assert.equal(maySell(g.engine, g.state, seller, wet, new Map([[OATS, -50000n]]), courses(g, seller), now(g)), false, '水');
  assert.deepEqual(sellSurplus(g.engine, g.state, seller, now(g), () => [hand], courses(g, seller)), []);
  assert.equal(total(g, seller, OATS), had);
  assert.equal(may(g, seller, bid(g, buyer, COIN, 5, OATS, 1000)), true, '对照：铜钱单照卖');
});

test('废品叫不动工匠：同一张求罐单，出手杖没人接，出铜钱就接', async () => {
  const { g, residents } = await open('fixa-work-');
  const potter = residents.find((r) => g.state.skills?.[r]?.skill_craft_pottery !== undefined);
  const buyer = residents.find((r) => townOf(g, r) === 'org_town_bs' && r !== potter && g.state.skills?.[r]?.skill_craft_pottery === undefined && g.state.activities?.[r]?.due === undefined);
  const take = (stockResource, product, qty) => tx(g, (t) => postStockTake(g.engine, g.state, { unit: 'loc_bs', stockResource, product, qty, holder: potter, reason: 'verb_take' }, t));
  take('res_mat_potter_clay', 'res_clay', 4);
  take('res_mat_oak', 'res_wood', 1);
  const market = marketOf(g.engine, g.state, potter);
  for (const who of [potter, buyer]) if (placeOf(g.engine, g.state, who) !== market) assert.equal(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: market }] }).ok, true);
  const offered = (give) => {
    const from = grant(g, buyer, give, 1);
    return tx(g, (t) => postOffer(g.engine, g.state, { from, qty: 1, wantTo: openAccount(g.engine, g.state, buyer, { kind: 'res_clay_pot' }, 'purpose_general', t), wantQty: 2 }, t));
  };
  const step = () => workStep(g.engine, g.state, potter, null, courses(g, potter), now(g));
  const junk = offered(STICK);
  assert.equal(step(), null);
  tx(g, (t) => cancelOffer(g.engine, g.state, { offer: junk.id, by: buyer }, t));
  const paid = offered(COIN);
  assert.equal(step()?.offer, paid.id);
});

test('保留价：卖过 5 钱的货不肯 1 钱出手；扑空过就不再守旧价', async () => {
  const { g, residents } = await open('fixa-floor-');
  const [seller, buyer] = strangers(g, residents);
  const oats = grant(g, seller, OATS, 200000);
  const coin = grant(g, buyer, COIN, 5);
  tx(g, (t) => bilateralTrade(g.engine, g.state, { legs: [
    { from: oats, to: receivingAccount(g.engine, g.state, oats, buyer, t), qty: 1000 },
    { from: coin, to: receivingAccount(g.engine, g.state, coin, seller, t), qty: 5 },
  ] }, t));
  const low = bid(g, buyer, COIN, 1, OATS, 1000);
  assert.equal(may(g, seller, low), false, '1 钱低于本人刚卖过的 5 钱');
  assert.equal(may(g, seller, bid(g, buyer, COIN, 5, OATS, 1000)), true);
  tx(g, (t) => writePath(g.state, g.engine.P.minds_stall(seller), { [OATS]: '1000' }, t));
  assert.equal(may(g, seller, low), true, '扑空后降价');
});

test('价格不锁死：高价首单之后隔天，较低的正常求购可以成交；1 钱洗劫仍拦得住', async () => {
  const { g, residents } = await open('fixa-age-');
  const [seller, buyer] = strangers(g, residents);
  const oats = grant(g, seller, OATS, 200000);
  const coin = grant(g, buyer, COIN, 10);
  tx(g, (t) => bilateralTrade(g.engine, g.state, { legs: [
    { from: oats, to: receivingAccount(g.engine, g.state, oats, buyer, t), qty: 1000 },
    { from: coin, to: receivingAccount(g.engine, g.state, coin, seller, t), qty: 10 },
  ] }, t));
  const sold = now(g);
  // 手算：首单 10 钱 / 1000 件；满一天后底价 10 ÷ 2 = 5 钱 / 1000 件。
  // 开局来源只在第 0 日：两张求购单要付的钱先备好。
  const six = grant(g, buyer, COIN, 6);
  const one = grant(g, buyer, COIN, 1);
  const offer = (from, qty) => tx(g, (t) => postOffer(g.engine, g.state, { from, qty, wantTo: openAccount(g.engine, g.state, buyer, { kind: OATS }, 'purpose_general', t), wantQty: 1000 }, t));
  assert.equal(may(g, seller, offer(six, 6)), false, '当天仍守首单价');
  assert.equal(g.advance(1440).ok, true);
  assert.ok(now(g) - sold >= 1440 && now(g) - sold < 2880);
  assert.equal(may(g, seller, offer(six, 6)), true, '隔天较低的正常买单可以成交');
  assert.equal(may(g, seller, offer(one, 1)), false, '1 钱洗劫仍拦住');
});

test('收货并户：10 笔 1 钱进同一户，付得出 2 钱；放到地上的批次不挡下一次收同批货', async () => {
  const { g, residents } = await open('fixa-merge-');
  const [a, b] = strangers(g, residents);
  empty(g, a, COIN);
  const salt = grant(g, a, SALT, 100);
  const purse = grant(g, b, COIN, 40);
  const deal = (from, to, qty, back, backQty) => tx(g, (t) => bilateralTrade(g.engine, g.state, { legs: [
    { from, to: receivingAccount(g.engine, g.state, from, to, t), qty },
    { from: back, to: receivingAccount(g.engine, g.state, back, parseAccount(g.engine, from).holder, t), qty: backQty },
  ] }, t));
  for (let i = 0; i < 10; i += 1) deal(salt, b, 1, purse, 1);
  const coins = accountsOf(g.engine, g.state, a).filter((x) => x.resource === COIN && x.balance > 0);
  assert.deepEqual(coins.map((x) => Number(x.balance)), [10], '10 枚在一户');
  const loaf = grant(g, b, OATS, 10);
  const price = tx(g, (t) => postOffer(g.engine, g.state, { from: loaf, qty: 1, wantTo: openAccount(g.engine, g.state, b, { kind: COIN }, 'purpose_general', t), wantQty: 2 }, t));
  tx(g, (t) => acceptOffer(g.engine, g.state, { offer: price.id, from: payingAccount(g.engine, g.state, a, offerOrNull(g.engine, g.state, price.id)) }, t));
  assert.equal(total(g, a, COIN), 8);
  // a 把自己那批盐整批放在脚下；b 手里是同键批次，卖回给 a 时另开随身户。
  const pos = { ...dim(g.engine, g.state, 'person', a, 'pos').value };
  const left = total(g, a, SALT);
  tx(g, (t) => post(g.engine, g.state, { legs: [{ account: salt, delta: -left }, { account: salt, delta: left, lot: { splitFrom: parseAccount(g.engine, salt).key, spot: pos } }], reason: 'verb_take' }, t));
  const theirs = accountsOf(g.engine, g.state, b).find((x) => x.resource === SALT && x.balance > 0 && lotSpot(g.engine, g.state, x.account) === null).account;
  deal(theirs, a, 3, coins[0].account, 1);
  assert.ok(lotSpot(g.engine, g.state, salt), '地上的那批没动');
  assert.equal(total(g, a, SALT), left + 3);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('多口之家：同样一堆东西够全户吃几天，谁来算都一样', async () => {
  const { g, residents } = await open('fixa-pantry-');
  const rows = rowsOf(g);
  const member = residents.find((r) => rows[r].household && householdOf(g.engine, g.state, r).members.length >= 3);
  const { members } = householdOf(g.engine, g.state, member);
  const rs = new Set(members.map((m) => String(courses(g, m).find((c) => c.row.id === 'bneed_water').r)));
  assert.ok(rs.size > 1, '前提：各人身体大小不同');
  for (const resource of [WATER, OATS, SALT]) {
    const days = members.map((m) => Number(pantryOf(g.engine, g.state, m, now(g)).lasts(resource, 100000n)));
    assert.ok(days[0] > 0);
    for (const d of days) assert.ok(Math.abs(d - days[0]) <= days[0] * 1e-4, `${resource}: ${days}`);
  }
});

test('步行在途的人不能隔着出发地成交', async () => {
  const { g, residents } = await open('fixa-walk-');
  const [a, b] = strangers(g, residents.filter((r) => g.state.activities?.[r]?.due === undefined));
  const salt = grant(g, a, SALT, 5);
  const o = tx(g, (t) => postOffer(g.engine, g.state, { from: salt, qty: 5, wantTo: openAccount(g.engine, g.state, a, { kind: COIN }, 'purpose_general', t), wantQty: 1 }, t));
  const coin = grant(g, b, COIN, 3);
  const there = ['loc_bs', 'bld_bs_potter'].find((p) => p !== placeOf(g.engine, g.state, a));
  assert.equal(startActivity(g.engine, g.state, { actor: a, effects: [{ op: 'walk', actor: a, place: there }] }, a).ok, true);
  const r = runTransaction(g.engine, g.state, (t) => acceptOffer(g.engine, g.state, { offer: o.id, from: coin }, t));
  assert.deepEqual([r.ok, r.code], [false, 'E-ACT-PRECONDITION']);
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
});

test('做工记下的熟练度随活动收尾：做不成也清掉', async () => {
  const { g, residents } = await open('fixa-craft-');
  const potter = residents.find((r) => g.state.skills?.[r]?.skill_craft_pottery !== undefined);
  const take = (stockResource, product, qty) => tx(g, (t) => postStockTake(g.engine, g.state, { unit: 'loc_bs', stockResource, product, qty, holder: potter, reason: 'verb_take' }, t));
  take('res_mat_potter_clay', 'res_clay', 4);
  take('res_mat_oak', 'res_wood', 1);
  assert.equal(g.submitProposal({ effects: [{ op: 'walk', actor: potter, place: 'bld_bs_potter' }] }).ok, true);
  const craft = { actor: potter, effects: [{ op: 'craft', actor: potter, recipe: 'recipe_fire_clay_pot', batches: 1 }] };
  const started = startActivity(g.engine, g.state, craft, potter);
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.notEqual(g.state.crafting?.[potter], undefined, '前提：开工记下了');
  empty(g, potter, 'res_clay');
  const pots = total(g, potter, 'res_clay_pot');
  assert.equal(g.advance(started.minutes).ok, true);
  assert.equal(total(g, potter, 'res_clay_pot'), pots, '前提：料没了，没做成');
  assert.equal(g.state.activities?.[potter]?.due === undefined || g.state.activities[potter].effects[0].op !== 'craft', true);
  assert.equal(g.state.crafting?.[potter], undefined);
});

test('取水件数上限：maxQty 不给照装满，给了不超过它；非正数拒', async () => {
  const { g, who } = await open('fixa-take-');
  const there = Object.keys(rowsOf(g)).flatMap((r) => {
    const place = rowsOf(g)[r].homePlace;
    return drawnAt(g.engine, g.state, place).some((x) => x.product === WATER) ? [place] : [];
  })[0];
  assert.ok(there, '前提：有住处能取水');
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: who, to: there }] }).ok, true);
  const d = drawnAt(g.engine, g.state, there).find((x) => x.product === WATER);
  const fill = drawHere(g.engine, g.state, who, there, d);
  assert.ok(fill !== null && drawnRoom(g.engine, g.state, who, d) > 1, '前提：带着空容器');
  assert.equal(fill.effect.maxQty, undefined);
  const had = total(g, who, WATER);
  assert.equal(g.submitProposal({ effects: [{ ...fill.effect, maxQty: 0 }] }).ok, false);
  assert.equal(g.submitProposal({ effects: [{ ...fill.effect, maxQty: '1' }] }).ok, true);
  assert.equal(total(g, who, WATER), had + 1);
});

/** 全户盐的需要都清零，只有 id 感觉到盐缺（severity 0.8）；全户盐记入损耗；id 的铜钱只留 1 枚，同户别人身上没钱；id 站到市集。 */
function saltShopper(g, residents) {
  const rows = rowsOf(g);
  const id = residents.find((r) => townOf(g, r) === 'org_town_bs' && householdOf(g.engine, g.state, r).members.length >= 3 && total(g, r, COIN) > 0 && marketOf(g.engine, g.state, r) !== null
    && rows[r].homePlace !== marketOf(g.engine, g.state, r) && g.state.activities?.[r] === undefined);
  const { house, members } = householdOf(g.engine, g.state, id);
  tx(g, (t) => {
    for (const holder of [house, ...members]) {
      for (const a of accountsOf(g.engine, g.state, holder).filter((x) => x.balance > 0 && (x.resource === SALT || x.resource === COIN))) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: a.resource, qty: a.balance }], reason: 'verb_take' }, t);
    }
  });
  grant(g, id, COIN, 1);
  tx(g, (t) => {
    for (const m of members) {
      for (const status of ['status_hungry', 'status_starving', 'status_thirsty', 'status_sleepy', 'status_salt_deficit']) {
        if (g.state.statuses?.[m]?.[status] === undefined) addStatus(g.engine, g.state, m, status, status, t, now(g));
        setSeverity(g.engine, g.state, m, status, BigInt(m === id && status === 'status_salt_deficit' ? 80000000 : 0), t);
      }
    }
  });
  // 记得的地方（住处）对盐都扑过空：只剩去市集买这条路。
  tx(g, (t) => {
    const known = structuredClone(g.state.minds[id].known);
    for (const needs of Object.values(known)) if (needs.bneed_salt !== undefined) needs.bneed_salt = { ...needs.bneed_salt, lost: 1, stuck: 2 };
    writePath(g.state, g.engine.P.minds_known(id), known, t);
  });
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: id, to: marketOf(g.engine, g.state, id) }] }).ok, true);
  return { id, house, members };
}

/** id 此刻在市集挂着的盐求购单。 */
const saltBid = (g, id) => (g.state.tradeOffers?.offers ?? []).filter((o) => o.maker === id && o.status === 'open' && o.want.resource === SALT);

test('买盐件数按全户日耗：多口之家的人一次备够全户撑过安全边际的量，不是只备本人那份', async () => {
  const { g, residents } = await open('fixa-household-buy-');
  const { id, members } = saltShopper(g, residents);
  decide(g.engine, g.state, id, now(g));
  const [bid] = saltBid(g, id);
  assert.ok(bid, '挂了盐求购单');
  const at = now(g);
  const course = needCourses(g.engine, g.state, id, at).find((c) => c.row.id === 'bneed_salt');
  const piece = pieceRelief(g.engine, g.state, id, 'item_salt', course);
  const others = members.filter((m) => m !== id).flatMap((m) => needCourses(g.engine, g.state, m, at));
  const ceil = (a, b) => (a + b - 1n) / b;
  const days = bufferDays8(g.engine, g.state, id);
  // 手算：全户日耗 = Σ 各人实物日耗 ÷ 本人 r；一枚钱换多件，q = max(填平亏空, n)；n 只按本人算会小 members.length 倍上下。
  const daily = course.awake + others.filter((o) => o.row.id === course.row.id).reduce((s, o) => s + (o.awake * o.r) / course.r, 0n);
  const n = ceil((daily * days) / 100000000n, piece);
  const own = ceil((course.awake * days) / 100000000n, piece);
  const fill = ceil(course.s, piece);
  assert.equal(bid.want.qty, String(fill > n ? fill : n), `n=${n} fill=${fill}`);
  assert.ok(n > own, `全户 ${n} 件大于只算本人 ${own} 件`);
});

test('买盐去重：全户已有的盐（在别的成员身上）算进去，不再各买一整户的量', async () => {
  const { g, residents } = await open('fixa-household-dedupe-');
  const { id, members } = saltShopper(g, residents);
  const holder = members.find((m) => m !== id);
  grant(g, holder, SALT, 100000);
  decide(g.engine, g.state, id, now(g));
  const course = needCourses(g.engine, g.state, id, now(g)).find((c) => c.row.id === 'bneed_salt');
  const [bid] = saltBid(g, id);
  assert.ok(bid, '本人仍缺（手边没有），挂了单');
  assert.equal(bid.want.qty, String((course.s + pieceRelief(g.engine, g.state, id, 'item_salt', course) - 1n) / pieceRelief(g.engine, g.state, id, 'item_salt', course)), '只补本人亏空，不再备全户的量');
});

test('全户日耗：本人这条需要的 r 为 0 时不除零，别人那份不计入', async () => {
  const { g, residents } = await open('fixa-daily-zero-');
  const id = residents.find((r) => householdOf(g.engine, g.state, r).members.length >= 2);
  const mine = needCourses(g.engine, g.state, id, now(g)).find((c) => c.row.id === 'bneed_salt');
  const others = householdOf(g.engine, g.state, id).members.filter((m) => m !== id).flatMap((m) => needCourses(g.engine, g.state, m, now(g)));
  assert.ok(householdDaily(others, mine) > mine.awake, '前提：别人也耗，合计大于本人');
  assert.equal(householdDaily(others, { ...mine, r: 0n }), mine.awake);
});
