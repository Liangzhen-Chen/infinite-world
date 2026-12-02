// 居民凭客观余缺自发挂单、应单、撤单（ALIVE-1 经济内在驱动 v1；统一底层设计总纲 5.3 第 5 条、6.3；李白 12-02 批）。
// 真实开局、真实居民自己拿主意（act/mind.mjs#decide），不 mock、不替居民下指令。前提只经账本正式入口造：断粮走 loseStaple（记损耗去处），
// 给钱给粮走 post(src_genesis)；化身走位与挂单应单走 submitProposal。期望出价按规则手算：clamp(⌈W × s⌉, 1, W)、q = ⌈s ÷ 每件能减的严重度⌉，
// s 取同一局面复演到挂单那一分钟的身体读数（needCourses），不抄引擎写下的价。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { accountsOf, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { valuation } from '../../server-plugin/rules/economy/valuation.mjs';
import { tradeRecords } from '../../server-plugin/rules/economy/trade.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { perceivedAt8 } from '../../server-plugin/rules/status/urge.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, held, loseStaple, lifeLog, dead } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return openWorld(root).then((w) => ({ ...w, root })); };

const COIN = 'res_coin_civic';
const OATS = 'res_oats';
const ONE8 = 100000000n;
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r));
const offers = (g) => g.state.tradeOffers?.offers ?? [];
const openBids = (g, who) => offers(g).filter((o) => o.maker === who && o.status === 'open' && (o.expiresAtMinute === null || o.expiresAtMinute > clockMinute(g.engine, g.state)));
const worth = (g, place) => valuation(g.engine, g.state, g.engine.vocab.families.resource.entries[OATS].item, { place, basis: COIN });

/** 经账本正式入口（src_genesis）给某人自己名下记 qty 件 res（新批次、随身，没有落点）；返回账户串。 */
function grant(g, who, res, qty) {
  let account = '';
  ok(runTransaction(g.engine, g.state, (tx) => {
    account = openAccount(g.engine, g.state, who, { kind: res }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  }));
  return account;
}

/** 一户四口同住一处、此处没有别户常住：buyers 是其中两人，seller 是第三人。 */
function family(g, residents) {
  const rows = rowsOf(g);
  const byHouse = new Map();
  for (const id of residents) if (rows[id].household) byHouse.set(rows[id].household, [...(byHouse.get(rows[id].household) ?? []), id]);
  for (const [house, members] of [...byHouse].sort()) {
    const home = rows[members[0]].homePlace;
    const here = residents.filter((id) => rows[id].homePlace === home);
    if (members.length >= 3 && here.length === members.length && members.every((id) => placeOf(g.engine, g.state, id) === home)) return { house, home, members: [...members].sort() };
  }
  throw new Error('no single-household home with three members');
}

/** 推进到 pred 成立（每步 step 分钟，至多 limit 分钟）。 */
function until(g, pred, limit, step = 30) {
  for (let t = 0; t < limit && !pred(); t += step) ok(g.advance(step));
  assert.ok(pred(), `推进 ${limit} 分钟仍未出现`);
}

/** 规则手算的求购单（同一分钟的身体读数）：每种货一张，s 取能由它补、已感觉到的各条里最重的，q 取最多的件数，出价 clamp(⌈W × s⌉, 1, W)。 */
function expectedBid(g, who, w) {
  const at = clockMinute(g.engine, g.state);
  const item = g.engine.vocab.families.resource.entries[OATS].item;
  let s = 0n;
  let q = 0;
  for (const c of needCourses(g.engine, g.state, who, at)) {
    const piece = pieceRelief(g.engine, g.state, who, item, c);
    if (c.s <= 0n || c.s < (perceivedAt8(g.engine, g.state, who, c.row) ?? 0n) || piece <= 0n) continue;
    if (c.s > s) s = c.s;
    q = Math.max(q, Number((c.s + piece - 1n) / piece));
  }
  return { bid: Math.min(w, Math.max(1, Number((BigInt(w) * s + ONE8 - 1n) / ONE8))), q };
}

/** 同一局面：开局、断这一户的粮、给两个买方钱。 */
async function scene(tag) {
  const w = await open(tag);
  const f = family(w.g, w.residents);
  const [b1, b2, seller] = f.members;
  assert.ok(loseStaple(w.g, [f.house]) > 0, '前提：这一户断了粮');
  grant(w.g, b1, COIN, 40);
  grant(w.g, b2, COIN, 80);
  return { ...w, ...f, b1, b2, seller };
}

test('1. 冷启动：断粮有钱的人自己挂求购单，数量与出价按身体读数手算；没人能卖时单子随饥饿加重撤旧挂新、每人至多一张、不应单不成交、估值如实未知', async () => {
  const { g, home, b1, b2 } = await scene('npc-trade-cold-');
  assert.deepEqual(worth(g, home).value.gaps, ['bilateral_trade_unbuilt'], '开局零成交：估值未知');
  until(g, () => openBids(g, b1).length > 0 && openBids(g, b2).length > 0, 3 * 1440);
  // 每张求购单：出钱、要燕麦、挂在本人所在处、到期在后。
  for (const [who, w] of [[b1, 40], [b2, 80]]) {
    const [o] = openBids(g, who);
    assert.deepEqual([o.give.resource, o.want.resource, o.place, o.counterparty], [COIN, OATS, placeOf(g.engine, g.state, who), null], '挂在本人此刻所在处');
    assert.ok(o.give.qty >= 1 && o.give.qty <= w && o.want.qty >= 1, JSON.stringify(o));
    assert.ok(o.expiresAtMinute === null || o.expiresAtMinute > o.createdAtMinute);
  }
  // 再饿一天：单子只在 (q, 出价) 变了时撤旧挂新，任何时刻每人至多一张 open；没有卖方就没有成交。
  for (let t = 0; t < 1440; t += 60) {
    ok(g.advance(60));
    for (const who of [b1, b2]) assert.ok(openBids(g, who).length <= 1, `${who} 同时挂着 ${openBids(g, who).length} 张`);
  }
  for (const who of [b1, b2]) {
    const mine = offers(g).filter((o) => o.maker === who).sort((a, b) => a.seq - b.seq);
    assert.ok(mine.length >= 2, `${who} 一天里出价随饥饿调整过`);
    assert.ok(mine.slice(0, -1).every((o) => o.status !== 'open'), '旧单都撤了或到期了');
    for (let i = 1; i < mine.length; i += 1) {
      const [a, b] = [mine[i - 1], mine[i]];
      if (a.status === 'cancelled' && a.closedAtMinute === b.createdAtMinute) assert.ok(a.give.qty !== b.give.qty || a.want.qty !== b.want.qty, '撤了重挂的单子价或量变了');
    }
  }
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
  assert.deepEqual(worth(g, home).value.gaps, ['bilateral_trade_unbuilt']);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('2. 挂单那一分钟的数量与出价等于规则手算（同一局面复演到那一分钟读身体）', async () => {
  const a = await scene('npc-trade-bid-a-');
  until(a.g, () => openBids(a.g, a.b2).length > 0, 3 * 1440);
  const [o] = openBids(a.g, a.b2);
  const b = await scene('npc-trade-bid-b-');
  ok(b.g.advance(o.createdAtMinute - clockMinute(b.g.engine, b.g.state)));
  const e = expectedBid(b.g, b.b2, 80);
  const [mine] = openBids(b.g, b.b2);
  assert.deepEqual([mine.give.qty, mine.want.qty], [e.bid, e.q], `手算 ${JSON.stringify(e)}`);
  assert.deepEqual([mine.give.qty, mine.want.qty], [o.give.qty, o.want.qty], '复演同一分钟同一张单');
});

test('3. 余粮的人自发应单：同地两张单价不同的求购单，卖方先卖每件出价高的；成交守恒、要约 filled；估值从未知涌现为真实成交价、随下一笔成交按量加权变动；买方吃上；存读档复演逐字节一致', async () => {
  const { g, who, root, house, members, b1, b2 } = await scene('npc-trade-fill-');
  // 化身第 0 日领到随身的粮（开局来源只在第 0 日）；等两张求购单挂在同一处、同户另一人也在那儿时，经真实 transfer 原语把粮送给他（随身、没有落点），他就是卖方。
  const gift = grant(g, who, OATS, 20);
  const others = members.filter((x) => x !== b1 && x !== b2);
  const sellerThere = () => {
    const [p1, p2] = [b1, b2].map((b) => openBids(g, b)[0]?.place);
    return p1 === undefined || p1 !== p2 ? undefined : others.find((x) => placeOf(g.engine, g.state, x) === p1);
  };
  until(g, () => sellerThere() !== undefined, 4 * 1440, 1);
  const seller = sellerThere();
  const place = placeOf(g.engine, g.state, seller);
  assert.deepEqual(worth(g, place).value.gaps, ['bilateral_trade_unbuilt'], '成交之前估值如实未知');
  const [o1] = openBids(g, b1);
  const [o2] = openBids(g, b2);
  assert.notEqual(o1.give.qty * o2.want.qty, o2.give.qty * o1.want.qty, '前提：两张单每件出价不同（钱多的人出得多）');
  if (placeOf(g.engine, g.state, who) !== place) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: place }] }));
  let to = '';
  ok(runTransaction(g.engine, g.state, (tx) => { to = openAccount(g.engine, g.state, seller, { kind: OATS, key: gift.split('/')[3] }, 'purpose_general', tx); }));
  ok(g.submitProposal({ effects: [{ op: 'transfer', from: gift, to, qty: 20 }] }));
  const coins = [held(g, b1, COIN), held(g, b2, COIN)];
  until(g, () => tradeRecords(g.engine, g.state).length >= 1, 2 * 1440, 1);
  const [first] = tradeRecords(g.engine, g.state);
  // 第一笔：成交那一刻同地还开着的求购单里，卖方挑的是每件出价最高的（平手按序号）。
  const live = offers(g).filter((o) => o.place === first.place && o.maker !== seller && o.createdAtMinute <= first.atMinute
    && (o.closedAtMinute === null || o.closedAtMinute >= first.atMinute) && (o.expiresAtMinute === null || o.expiresAtMinute > first.atMinute) && o.status !== 'cancelled');
  const best = live.reduce((x, y) => (y.give.qty * x.want.qty > x.give.qty * y.want.qty ? y : x));
  const filled = offers(g).filter((o) => o.status === 'filled').sort((a, b) => a.seq - b.seq)[0];
  assert.equal(filled.id, best.id, `同时挂着的：${JSON.stringify(live.map((o) => [o.maker, o.give.qty, o.want.qty]))}`);
  assert.ok(live.length >= 2, '这一笔确实是在两张以上单子里挑的');
  assert.deepEqual([first.parties, first.legs.map((l) => [l.resource, l.qty])], [[filled.maker, seller], [[COIN, filled.give.qty], [OATS, filled.want.qty]]]);
  const sofar = tradeRecords(g.engine, g.state).filter((r) => r.place === first.place);
  assert.equal(worth(g, first.place).value.value, sofar.reduce((n, r) => n + r.legs[0].qty, 0) / sofar.reduce((n, r) => n + r.legs[1].qty, 0), '估值 = 真实成交的 钱 ÷ 件（同处成交量加权）');
  if (sofar.length >= 2 && sofar[1].atMinute === first.atMinute) assert.ok(sofar[1].legs[0].qty * first.legs[1].qty <= first.legs[0].qty * sofar[1].legs[1].qty, '同一刻连卖两笔：先卖每件出价高的');
  // 第二笔（另一个买方或同一买方再买）：估值按窗口内成交量加权，随成交变动。
  until(g, () => tradeRecords(g.engine, g.state).length >= 2, 2 * 1440, 10);
  const recs = tradeRecords(g.engine, g.state).filter((r) => r.place === first.place);
  const paid = recs.reduce((n, r) => n + r.legs[0].qty, 0);
  const got = recs.reduce((n, r) => n + r.legs[1].qty, 0);
  assert.equal(worth(g, first.place).value.value, paid / got, '估值 = 同处窗口内成交量加权');
  // 两腿守恒：钱从买方到卖方，粮从卖方到买方。
  const all = tradeRecords(g.engine, g.state);
  const spent = (b) => all.filter((r) => r.parties[0] === b).reduce((n, r) => n + r.legs[0].qty, 0);
  assert.equal(held(g, seller, COIN), all.reduce((n, r) => n + r.legs[0].qty, 0));
  assert.deepEqual([held(g, b1, COIN), held(g, b2, COIN)], [coins[0] - spent(b1), coins[1] - spent(b2)]);
  assert.ok(held(g, seller, OATS) > 0, '卖方没卖光最后一口');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 买到的人自己吃上：粮在他自己名下，这一户名下仍是断粮。
  ok(g.advance(240));
  for (const b of new Set(all.map((r) => r.parties[0]))) assert.ok(lifeLog(g).get(b).ate > 0 && !dead(g, b), `${b} 吃上了`);
  assert.equal(held(g, house, OATS), 0);
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: root })).saveDigest, saved.saveDigest);
});

test('4. 玩家与居民同一原语：化身 offer.accept 应居民的求购单卖粮；化身 offer.post 挂卖单，断粮有钱的居民自己应单买走', async () => {
  const { g, who, b1, b2 } = await scene('npc-trade-player-');
  until(g, () => openBids(g, b2).length > 0, 3 * 1440, 10);
  const [bid] = openBids(g, b2);
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: bid.place }] }));
  assert.equal(placeOf(g.engine, g.state, who), bid.place, '前提：化身到了求购单挂的地方');
  const mine = grant(g, who, OATS, 5);
  const before = [held(g, who, OATS), held(g, who, COIN), held(g, b2, OATS), held(g, b2, COIN)];
  ok(g.submitProposal({ effects: [{ op: 'offer.accept', offer: bid.id, from: mine }] }));
  assert.deepEqual([held(g, who, OATS), held(g, who, COIN), held(g, b2, OATS), held(g, b2, COIN)],
    [before[0] - bid.want.qty, before[1] + bid.give.qty, before[2] + bid.want.qty, before[3] - bid.give.qty]);
  assert.equal(offers(g).find((o) => o.id === bid.id).status, 'filled');
  assert.equal(worth(g, bid.place).value.value, bid.give.qty / bid.want.qty, '估值 = 这笔真实成交的 钱 ÷ 件');
  // 反向：化身到 b1 挂着求购单的地方挂卖单（1 件要 1 枚，不高于 b1 此刻的每件出价），b1 下一次拿主意时自己应单买走。
  until(g, () => openBids(g, b1).length > 0, 2 * 1440, 10);
  const there = openBids(g, b1)[0].place;
  if (placeOf(g.engine, g.state, who) !== there) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: there }] }));
  const coin = accountsOf(g.engine, g.state, who).find((a) => a.resource === COIN && a.balance > 0).account;
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: mine, qty: 1, wantTo: coin, wantQty: 1 }] }));
  const ask = offers(g).filter((o) => o.maker === who).at(-1);
  until(g, () => offers(g).find((o) => o.id === ask.id).status === 'filled', 2 * 1440, 10);
  const rec = tradeRecords(g.engine, g.state).at(-1);
  assert.deepEqual([rec.parties, rec.legs.map((l) => [l.resource, l.qty])], [[who, b1], [[OATS, 1], [COIN, 1]]]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
