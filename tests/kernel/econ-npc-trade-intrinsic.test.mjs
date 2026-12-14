// 居民凭客观余缺自发挂单、应单、撤单（ALIVE-1 经济内在驱动 v1；统一底层设计总纲 5.3 第 5 条、6.3；李白 12-02 批）。
// 真实开局、真实居民自己拿主意（act/mind.mjs#decide），不 mock、不替居民下指令。前提只经账本正式入口造：断粮走 loseStaple（记损耗去处），
// 给钱给粮走 post(src_genesis)；化身走位与挂单应单走 submitProposal。期望出价按规则手算：此处没人成交过、也没有别人的单（无参照价）时 1 + ⌈(cap − 1) × s⌉，
// cap = min(W, ⌈W × q ÷ n⌉)，n = 撑过本人安全边际要几件，q = ⌈s ÷ 每件能减的严重度⌉，
// s 取同一局面复演到挂单那一分钟的身体读数（needCourses），不抄引擎写下的价。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { isSpendable, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { bidTotal, sellSurplus } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { kindOfEntity } from '../../server-plugin/kernel/storage.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { valuation } from '../../server-plugin/rules/economy/valuation.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { perceivedAt8 } from '../../server-plugin/rules/status/urge.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { householdOf, meetAtHome, pantryOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, held, loseStaple, lifeLog, dead } from '../support/alive1-world.mjs';
import { accountsOf, tradeRecords } from '../support/ledger-num.mjs';
import { STANDS, standsUntil } from '../support/offer-window.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return openWorld(root).then((w) => ({ ...w, root })); };

const COIN = 'res_coin_civic';
const OATS = 'res_oats';
const ONE8 = 100000000n;
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v)));
// 账簿里两腿 qty 记十进制串：读进来按数比对。
const num = (o) => ({ ...o, give: { ...o.give, qty: Number(o.give.qty) }, want: { ...o.want, qty: Number(o.want.qty) } });
const offers = (g) => [...(g.state.tradeOffers?.offers ?? []), ...Object.values(g.state.tradeOffersClosed ?? {})].map(num).sort((a, b) => a.seq - b.seq);
// 求购单 = 本人摆出来的单；议价串里对某张卖单当面说的还价（replyTo 非空，线 7）不是摆出来的求购单。
const openBids = (g, who) => offers(g).filter((o) => o.maker === who && o.replyTo === null && o.status === 'open' && (o.expiresAtMinute === null || o.expiresAtMinute > clockMinute(g.engine, g.state)));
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

const ceil = (a, b) => (a + b - 1n) / b;

const PUBLIC = 'bld_well_bs';
/** 前提（李白线 11 第 1 轮裁定，line11-r1-ruling.md）：只维持碰面的空间前提，手上没事的参与者用真实 move 原语挪回碰头地点。 */
const stay = (g, ids, to = PUBLIC) => {
  for (const id of ids) if (g.state.activities?.[id] === undefined && placeOf(g.engine, g.state, id) !== to) ok(g.submitProposal({ effects: [{ op: 'move', subject: id, to }] }));
};

/** 本人的安全边际天数（10⁸ 定点）：规则表 sellBuffer 的属性区间线性映射到天数区间。 */
function marginDays8(g, who) {
  const rule = g.engine.docData.tableDocs.economyLedger.rows.find((r) => r.key === 'sellBuffer').value;
  const big8 = (/** @type {number} */ x) => BigInt(x) * ONE8;
  const lo = big8(rule.attrRange[0]);
  const hi = big8(rule.attrRange[1]);
  const least = big8(rule.days[0]);
  const most = big8(rule.days[1]);
  let v = BigInt(Math.round(Number(dim(g.engine, g.state, kindOfEntity(g.engine, g.state, who), who, 'attributes').value[rule.attr]) * Number(ONE8)));
  v = v < lo ? lo : v > hi ? hi : v;
  return least + ((most - least) * (v - lo)) / (hi - lo);
}

/** 规则手算的求购单（同一分钟的身体读数）：s 取能由它补、已感觉到的各条里最重的，q 与 n 取最多的件数；each 是眼前的每件参照价（没有即 null）。 */
function expectedBid(g, who, w, each = null) {
  const at = clockMinute(g.engine, g.state);
  const item = g.engine.vocab.families.resource.entries[OATS].item;
  const days = marginDays8(g, who);
  let s = 0n;
  let q = 0n;
  let n = 1n;
  // 同户代买（李白 12-04 裁定）：同户没钱的人感觉到、能由燕麦补而全户没有这样东西时，他要的件数按本人每件顶的分量折进本人这条需要。
  const felt = (m, c) => c.s > 0n && c.s >= (perceivedAt8(g.engine, g.state, m, c.row) ?? 0n);
  // 家里人的近况只按本人知道的算（G-08，李白 12-07 线 6 裁定 4），从测试自己布置的前提手算、不调被测实现（白居易第 1 轮第 4 条）：
  // 本人与家里人此刻都在自己住处 → 当面看得见，读家里人身体与钱的真值；否则读本人知情库里那份家人自述的原样（knowing.<本人>.<家人>.self.v：needs 为 需要 → [严重度, 每件折算, 醒着日涨]，medium 为有没有可出价的钱）；都没有即不知道、不算。
  const homeOf = (x) => rowsOf(g)[x].homePlace;
  const together = (m) => placeOf(g.engine, g.state, who) === homeOf(who) && placeOf(g.engine, g.state, m) === homeOf(who);
  const infoOf = (m) => {
    if (dead(g, m)) return null;
    if (together(m)) return { medium: held(g, m, COIN) > 0, courses: needCourses(g.engine, g.state, m, at) };
    const told = g.state.knowing?.[who]?.[m]?.self?.v;
    if (told === undefined) return null;
    const courses = Object.entries(told.needs ?? {}).flatMap(([need, [sv, rv, awake]]) => {
      const row = g.engine.needs.rows.find((x) => x.id === need);
      return row === undefined ? [] : [{ row, s: BigInt(sv), r: BigInt(rv), takes: BigInt(sv), awake: BigInt(awake), asleep: 0n }];
    });
    return { medium: told.medium === true, courses };
  };
  const view = householdOf(g.engine, g.state, who).members.filter((m) => m !== who).flatMap((m) => {
    const info = infoOf(m);
    return info === null ? [] : [{ id: m, ...info }];
  });
  const kin = view.filter((k) => !k.medium).map((k) => k.id);
  const coursesOf = (m) => view.find((k) => k.id === m).courses;
  const stock = [...pantryOf(g.engine, g.state, who, at).stock.keys()].flatMap((r) => g.engine.vocab.families.resource.entries[r].item ?? []);
  for (const c of needCourses(g.engine, g.state, who, at)) {
    const piece = pieceRelief(g.engine, g.state, who, item, c);
    if (piece <= 0n) continue;
    let total = felt(who, c) ? c.s : 0n;
    for (const m of kin) {
      const theirs = coursesOf(m).find((x) => x.row.id === c.row.id);
      if (theirs === undefined || !felt(m, theirs) || stock.some((i) => pieceRelief(g.engine, g.state, m, i, theirs) > 0n)) continue;
      const each = pieceRelief(g.engine, g.state, m, item, theirs);
      if (each > 0n) total += ceil(theirs.s, each) * piece;
    }
    if (total <= 0n) continue;
    if (total > s) s = total;
    if (ceil(total, piece) > q) q = ceil(total, piece);
    // 全户日耗（本人的 awake 加别人的实物日耗折成本人的 r），直接从 needCourses 手算，不调生产函数。
    const daily = view.flatMap((k) => k.courses)
      .filter((o) => o.row.id === c.row.id).reduce((sum, o) => sum + (o.awake * o.r) / c.r, c.awake);
    const last = ceil((daily * days) / ONE8, piece);
    if (last > n) n = last;
  }
  // 李白 12-05 裁定 #121 甲：一枚钱换多件，q = max(填平亏空, min(n, ⌊n ÷ w⌋))。
  const perCoin = n / BigInt(w) < n ? n / BigInt(w) : n;
  if (perCoin > q) q = perCoin;
  const share = ceil(BigInt(w) * q, n);
  const cap = share < BigInt(w) ? share : BigInt(w);
  // each 是每 500 件（一份 0.5 kg）的价，按每克比率折到 q 件、向上取整。
  const ref = each === null ? null : ceil(BigInt(each) * q, 500n);
  // 无参照价从 1 到 cap；参照价不高于 cap 从参照价到 cap；高于 cap 从 cap 到 min(W, 参照价)。
  const [low, high] = ref === null ? [1n, cap] : ref <= cap ? [ref, cap] : [cap, ref < BigInt(w) ? ref : BigInt(w)];
  return { bid: Number(low + ceil((high - low) * (s > ONE8 ? ONE8 : s), ONE8)), q: Number(q), cap: Number(cap), ref: ref === null ? null : Number(ref) };
}

/** 把这些人自己名下的铜钱经账本记入损耗去处。 */
function spendAll(g, ids) {
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const id of ids) {
      for (const a of accountsOf(g.engine, g.state, id).filter((x) => x.resource === COIN && x.balance > 0)) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: COIN, qty: a.balance }], reason: 'verb_take' }, tx);
    }
  }));
}

/** 同一局面里只有一位买方手上有钱（同户其余人的钱记入损耗）：此处没有别人的单，出价无参照价。 */
async function lone(tag, pick) {
  const w = await scene(tag);
  const buyer = w[pick];
  spendAll(w.g, w.members.filter((x) => x !== buyer));
  return { ...w, buyer };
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
  // 前提：本金开足，一枚铜钱换的件数低于一个人饱腹亏空装得下的件数，人不挪地方时要买的量和出价也随饥饿变。
  grant(g, b1, COIN, 400);
  grant(g, b2, COIN, 500);
  until(g, () => openBids(g, b1).length > 0 && openBids(g, b2).length > 0, 3 * 1440);
  // 每张求购单：出钱、要燕麦、挂在本人所在处、到期在后。
  for (const [who, w] of [[b1, 400], [b2, 500]]) {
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
      if (a.status === 'cancelled' && a.closedAtMinute === b.createdAtMinute) {
        assert.ok(a.give.qty !== b.give.qty || a.want.qty !== b.want.qty || (a.place !== b.place && a.expiresAtMinute !== null && (b.expiresAtMinute === null || a.expiresAtMinute < b.expiresAtMinute)), `撤了重挂的单子价或量变了，或人换了地方且旧单会先过期（原地只差到期的应原号续期）：${JSON.stringify([a, b])}`);
      }
    }
  }
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
  assert.deepEqual(worth(g, home).value.gaps, ['bilateral_trade_unbuilt']);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('2. 挂单那一分钟的数量与出价等于规则手算（同一局面复演到那一分钟读身体）', async () => {
  const a = await lone('npc-trade-bid-a-', 'b2');
  until(a.g, () => openBids(a.g, a.b2).length > 0, 3 * 1440);
  const [o] = openBids(a.g, a.b2);
  const b = await lone('npc-trade-bid-b-', 'b2');
  ok(b.g.advance(o.createdAtMinute - clockMinute(b.g.engine, b.g.state)));
  const e = expectedBid(b.g, b.b2, 80);
  const [mine] = openBids(b.g, b.b2);
  assert.deepEqual([mine.give.qty, mine.want.qty], [e.bid, e.q], `手算 ${JSON.stringify(e)}`);
  assert.deepEqual([mine.give.qty, mine.want.qty], [o.give.qty, o.want.qty], '复演同一分钟同一张单');
});

test('3. 余粮的人自发应单：同地两张单价不同的求购单，卖方先卖每件出价高的；成交守恒、要约 filled；估值从未知涌现为真实成交价、随下一笔成交按量加权变动；买方吃上；存读档复演逐字节一致', async () => {
  const { g, who, root, house, members, b1, b2 } = await scene('npc-trade-fill-');
  // 化身第 0 日领到随身的粮（开局来源只在第 0 日）；等两张求购单挂在同一处、那儿有一位不饿的外户居民（自己名下没有燕麦）时，经真实 transfer 原语把粮送给他（随身、没有落点），他就是卖方。
  const gift = grant(g, who, OATS, 10000);
  const sellerThere = () => {
    const [p1, p2] = [b1, b2].map((b) => openBids(g, b)[0]?.place);
    return p1 === undefined || p1 !== p2 ? undefined : Object.keys(g.state.minds).sort()
      .find((x) => !members.includes(x) && !dead(g, x) && placeOf(g.engine, g.state, x) === p1 && oatsHunger(g, x) === 0n && held(g, x, OATS) === 0);
  };
  until(g, () => { stay(g, [b1, b2]); return sellerThere() !== undefined; }, 4 * 1440, 1);
  const seller = sellerThere();
  const place = placeOf(g.engine, g.state, seller);
  assert.deepEqual(worth(g, place).value.gaps, ['bilateral_trade_unbuilt'], '成交之前估值如实未知');
  const [o1] = openBids(g, b1);
  const [o2] = openBids(g, b2);
  assert.notEqual(o1.give.qty * o2.want.qty, o2.give.qty * o1.want.qty, '前提：两张单每件出价不同（钱多的人出得多）');
  if (placeOf(g.engine, g.state, who) !== place) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: place }] }));
  let to = '';
  ok(runTransaction(g.engine, g.state, (tx) => { to = openAccount(g.engine, g.state, seller, { kind: OATS, key: gift.split('/')[3] }, 'purpose_general', tx); }));
  ok(g.submitProposal({ effects: [{ op: 'transfer', from: gift, to, qty: 10000 }] }));
  const coins = [held(g, b1, COIN), held(g, b2, COIN)];
  const sellerCoins = held(g, seller, COIN);
  until(g, () => tradeRecords(g.engine, g.state).length >= 1, 2 * 1440, 1);
  const [first] = tradeRecords(g.engine, g.state);
  // 第一笔：成交那一刻同地还开着的求购单里，卖方挑的是每件出价最高的（平手按序号）。
  const live = offers(g).filter((o) => o.place === first.place && o.maker !== seller && o.createdAtMinute <= first.atMinute
    && (o.closedAtMinute === null || o.closedAtMinute >= first.atMinute) && (o.expiresAtMinute === null || o.expiresAtMinute > first.atMinute) && o.status !== 'cancelled');
  const best = live.reduce((x, y) => (y.give.qty * x.want.qty > x.give.qty * y.want.qty ? y : x));
  // 首笔成交对应的要约：成交那一分钟关上的 filled 单，挂单方与两腿件数都对得上（每人每种货至多一张 open，对得上的只有一张）。
  const hits = offers(g).filter((o) => o.status === 'filled' && o.closedAtMinute === first.atMinute && o.place === first.place && o.maker === first.parties[0]
    && o.give.qty === first.legs[0].qty && o.want.qty === first.legs[1].qty);
  assert.equal(hits.length, 1, JSON.stringify(hits));
  const [filled] = hits;
  assert.equal(filled.id, best.id, `同时挂着的：${JSON.stringify(live.map((o) => [o.maker, o.give.qty, o.want.qty]))}`);
  assert.ok(live.length >= 2, '这一笔确实是在两张以上单子里挑的');
  assert.deepEqual([first.parties, first.legs.map((l) => [l.resource, l.qty])], [[filled.maker, seller], [[COIN, filled.give.qty], [OATS, filled.want.qty]]]);
  const sofar = tradeRecords(g.engine, g.state).filter((r) => r.place === first.place);
  assert.equal(worth(g, first.place).value.value, sofar.reduce((n, r) => n + r.legs[0].qty, 0) / sofar.reduce((n, r) => n + r.legs[1].qty, 0), '估值 = 真实成交的 钱 ÷ 件（同处成交量加权）');
  if (sofar.length >= 2 && sofar[1].atMinute === first.atMinute) assert.ok(sofar[1].legs[0].qty * first.legs[1].qty <= first.legs[0].qty * sofar[1].legs[1].qty, '同一刻连卖两笔：先卖每件出价高的');
  // 第二笔（另一个买方或同一买方再买）：估值按窗口内成交量加权，随成交变动。
  until(g, () => { stay(g, [b1, b2, seller], first.place); return tradeRecords(g.engine, g.state).length >= 2; }, 3 * 1440, 10);
  const recs = tradeRecords(g.engine, g.state).filter((r) => r.place === first.place);
  const paid = recs.reduce((n, r) => n + r.legs[0].qty, 0);
  const got = recs.reduce((n, r) => n + r.legs[1].qty, 0);
  assert.equal(worth(g, first.place).value.value, paid / got, '估值 = 同处窗口内成交量加权');
  // 两腿守恒：钱从买方到卖方，粮从卖方到买方。
  const all = tradeRecords(g.engine, g.state);
  const spent = (b) => all.filter((r) => r.parties[0] === b).reduce((n, r) => n + r.legs[0].qty, 0);
  assert.equal(held(g, seller, COIN) - sellerCoins, all.reduce((n, r) => n + r.legs[0].qty, 0), '卖方钱数增量 = 成交总额');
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
  const { g, who, members, b1, b2 } = await scene('npc-trade-player-');
  // 前提：同户另外两人开局带的钱经账本记入损耗，只有两个买方出得起价。
  spendAll(g, members.filter((x) => x !== b1 && x !== b2));
  until(g, () => openBids(g, b2).length > 0, 3 * 1440, 10);
  const [bid] = openBids(g, b2);
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: bid.place }] }));
  assert.equal(placeOf(g.engine, g.state, who), bid.place, '前提：化身到了求购单挂的地方');
  const mine = grant(g, who, OATS, 2500);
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
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: mine, qty: 500, wantTo: coin, wantQty: 1, minutes: STANDS }] }));
  const ask = offers(g).filter((o) => o.maker === who).at(-1);
  until(g, () => offers(g).find((o) => o.id === ask.id).status === 'filled', 2 * 1440, 10);
  const rec = tradeRecords(g.engine, g.state).at(-1);
  assert.deepEqual([rec.parties, rec.legs.map((l) => [l.resource, l.qty])], [[who, b1], [[OATS, 500], [COIN, 1]]]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

/** 燕麦这种货的物品行。 */
const oatsItem = (g) => g.engine.vocab.families.resource.entries[OATS].item;

/** 本人此刻感觉到、燕麦能补的各条需要里最重的严重度（求购单出价所凭的 s；没有即 0n）。 */
function oatsHunger(g, who) {
  const item = oatsItem(g);
  return needCourses(g.engine, g.state, who, clockMinute(g.engine, g.state))
    .filter((c) => c.s > 0n && c.s >= (perceivedAt8(g.engine, g.state, who, c.row) ?? 0n) && pieceRelief(g.engine, g.state, who, item, c) > 0n)
    .reduce((s, c) => (c.s > s ? c.s : s), 0n);
}

test('5. 在家断粮、还没出门扑空就挂求购单；守在扑空过的地方越来越饿时，求购单不断档', async () => {
  const { g, home, b1, b2, seller } = await scene('npc-trade-home-');
  grant(g, seller, COIN, 60);
  const buyers = [b1, b2, seller];
  const oats = oatsItem(g);
  let left = false;
  until(g, () => { if (placeOf(g.engine, g.state, b2) !== home) left = true; return openBids(g, b2).length > 0; }, 3 * 1440, 1);
  const [o] = openBids(g, b2);
  assert.equal(left, false, '挂单之前没出过门');
  assert.equal(o.place, home, '就挂在家里');
  // 本人站着的家在记忆里“值得一试”（没扑空过，等同于饿过了上次扑空那一档）：这一处不算别处能补，所以照样挂单。
  const memory = Object.values(g.state.knowing?.[b2]?.[home]?.tries?.v ?? {}).filter((m) => m.item === oats);
  assert.ok(memory.length > 0 && memory.every((m) => m.lost === 0 && m.stuck === undefined), `家里还没扑空过：${JSON.stringify(memory)}`);
  // 之后两天（三人都断粮有钱）：人没挪窝、手上没粮、为燕麦能补的需要在这儿扑空过、上一分钟挂着单、身体又更饿了——这一分钟也得挂着（撤了也是同一分钟换挂）。
  let guarded = 0;
  const prev = new Map(buyers.map((b) => [b, { place: placeOf(g.engine, g.state, b), bid: openBids(g, b).length > 0, s: oatsHunger(g, b) }]));
  for (let t = 0; t < 2 * 1440; t += 1) {
    ok(g.advance(1));
    for (const b of buyers) {
      const now = { place: placeOf(g.engine, g.state, b), bid: openBids(g, b).length > 0, s: oatsHunger(g, b) };
      const p = prev.get(b);
      const stuckHere = Object.values(g.state.knowing?.[b]?.[now.place]?.tries?.v ?? {}).some((m) => m.stuck !== undefined && m.item === oats);
      if (p.place === now.place && p.bid && held(g, b, OATS) === 0 && stuckHere && now.s > p.s) {
        assert.ok(now.bid, `${b} 守在 ${now.place}、饥饿 ${p.s}→${now.s} 时求购单断了`);
        guarded += 1;
      }
      prev.set(b, now);
    }
  }
  assert.ok(guarded >= 60, `前提：守在扑空过的地方挂着单、越来越饿的分钟够多（${guarded}）`);
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
});

test('6. 眼前有粮、只是这会儿吃不下：不挂求购单（手上的旧单在下一次拿主意时撤掉）', async () => {
  const { g, who, b2 } = await scene('npc-trade-full-');
  const gift = grant(g, who, OATS, 10000);
  until(g, () => openBids(g, b2).length > 0, 3 * 1440, 1);
  const there = placeOf(g.engine, g.state, b2);
  if (placeOf(g.engine, g.state, who) !== there) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: there }] }));
  let to = '';
  ok(runTransaction(g.engine, g.state, (tx) => { to = openAccount(g.engine, g.state, b2, { kind: OATS, key: gift.split('/')[3] }, 'purpose_general', tx); }));
  ok(g.submitProposal({ effects: [{ op: 'transfer', from: gift, to, qty: 10000 }] }));
  until(g, () => openBids(g, b2).length === 0, 1440, 1);
  // 在家拿到的粮会归户放下（李白 12-04 裁定）：手上的与家里的一起算眼前的粮（这一户开头已断粮，家里的就是这批）。
  const oatsOf = () => held(g, b2, OATS) + held(g, rowsOf(g)[b2].household, OATS);
  assert.equal(oatsOf(), 10000, '前提：这 10000 件还在他手上或家里');
  let felt = 0;
  for (let t = 0; t < 1440 && oatsOf() > 0; t += 1) {
    ok(g.advance(1));
    if (oatsOf() === 0) break;
    if (oatsHunger(g, b2) > 0n) felt += 1;
    assert.equal(openBids(g, b2).length, 0, `眼前还有 ${oatsOf()} 件燕麦却挂了求购单`);
  }
  assert.ok(felt >= 1, '前提：确有手上有粮、仍觉得饿（吃不下）的时候');
  assert.ok(lifeLog(g).get(b2).ate > 0, '前提：他吃过手上的粮（胃装过）');
});

test('7. 出价方向：同一买方越饿出价越不降；同样饿时钱多的人出得多；饿急了也不为一口把钱全押上', async () => {
  const seen = new Map(); // 每张求购单（按代号与价）挂出那一分钟的饥饿度与手算价
  for (const [pick, w] of [['b1', 40], ['b2', 80]]) {
    const { g, buyer } = await lone(`npc-trade-dir-${pick}-`, pick);
    const start = held(g, buyer, COIN);
    for (let t = 0; t < 3 * 1440; t += 1) {
      ok(g.advance(1));
      for (const o of openBids(g, buyer)) if (!seen.has(`${pick}/${o.id}`)) seen.set(`${pick}/${o.id}`, { pick, s: oatsHunger(g, buyer), give: o.give.qty, want: o.want.qty, e: expectedBid(g, buyer, w), w });
    }
    assert.equal(held(g, buyer, COIN), start, '前提：没成交，余额没变');
    const mine = [...seen.values()].filter((x) => x.pick === pick);
    assert.ok(mine.length >= 2, `${pick} 出过不止一次价`);
    for (let i = 0; i < mine.length; i += 1) {
      assert.deepEqual([mine[i].give, mine[i].want], [mine[i].e.bid, mine[i].e.q], `出价按公式手算：${JSON.stringify(mine[i].e)}`);
      assert.ok(mine[i].give < w, `饿到 ${mine[i].s} 也没把 ${w} 枚全押上（出 ${mine[i].give}）`);
      if (i > 0) {
        assert.ok(mine[i].s >= mine[i - 1].s, '前提：一直断粮，越来越饿');
        assert.ok(mine[i].give >= mine[i - 1].give, `${pick} 更饿了出价反而降了：${JSON.stringify(mine.map((x) => [String(x.s), x.give]))}`);
      }
    }
  }
  const of = (pick) => [...seen.values()].filter((x) => x.pick === pick);
  const pairs = of('b1').flatMap((x) => of('b2').filter((y) => y.s >= x.s).map((y) => [x, y]));
  assert.ok(pairs.length >= 1, '前提：有钱多的人至少一样饿时的出价可比');
  for (const [x, y] of pairs) assert.ok(y.give > x.give, `钱多（80）且至少一样饿的出价 ${y.give} 不高于钱少（40）的 ${x.give}`);
});

const FAR_PRICE = 20;
/** 参照价按一份 0.5 kg（500 件）报：price 枚换 LOT 件。 */
const LOT = 500;

/**
 * 化身（没有居民记录，单子不会被自己撤）在 place 挂一张燕麦求购单和一张卖单，每件都要 price 枚；counterparty 给了即定向。
 * mult 把两张单的件数与钱数同乘（每份 LOT 件的价不变）：整批要价超过买方手上的钱时，买方应不下来，单子一直摆着只当参照价（同用例 13 的布置）。
 */
function quote(g, avatar, place, counterparty, price = FAR_PRICE, mult = 1) {
  if (placeOf(g.engine, g.state, avatar) !== place) ok(g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: place }] }));
  const coin = grant(g, avatar, COIN, price * mult);
  const oats = grant(g, avatar, OATS, LOT * mult);
  ok(runTransaction(g.engine, g.state, (tx) => {
    postOffer(g.engine, g.state, { from: coin, qty: price * mult, wantTo: oats, wantQty: LOT * mult, counterparty, expiresAtMinute: standsUntil(g) }, tx);
    postOffer(g.engine, g.state, { from: oats, qty: LOT * mult, wantTo: coin, wantQty: price * mult, counterparty, expiresAtMinute: standsUntil(g) }, tx);
  }));
}

/** 单一买方此后几次出价逐张对手算；each 是应当被参照的每件价。返回看到的各张。 */
function bidsAgainst(g, buyer, home, each, w = 40) {
  const seen = new Map();
  for (let t = 0; t < 2 * 1440 && seen.size < 4; t += 1) {
    ok(g.advance(1));
    for (const o of openBids(g, buyer)) {
      // 只核在家挂出的（参照价的正反例都布置在以家为准的地方）。
      if (seen.has(o.id) || o.place !== home) continue;
      const e = expectedBid(g, buyer, w, each);
      assert.deepEqual([o.give.qty, o.want.qty], [e.bid, e.q], `手算 ${JSON.stringify(e)}`);
      seen.set(o.id, { ...e, give: o.give.qty });
    }
  }
  assert.ok(seen.size >= 2, `出过不止一次价（${seen.size}）`);
  return [...seen.values()];
}

test('9. 参照价高于 cap：出价随紧迫度从 cap 递进到 min(W, 参照价)', async () => {
  // W = 40：参照价低于 W（30）时上端是参照价，高于 W（60）时上端是 W。
  for (const price of [30, 60]) {
    const { g, who, home, buyer } = await lone(`npc-trade-ref-high-${price}-`, 'b1');
    // 参照单按 10 份整批摆（5000 件要 300 或 600 枚，每 500 件仍是 30 或 60 枚）：整批要价超过买方的 W = 40，他应不下来，这张单只当参照价。
    // 线 7 裁定 r5 之前，一份 500 件 30 枚的单没被买走只是因为出价先被预算截顶；修好后手握 40 枚的饿着的买方会如实买下，就不再是「只当参照」的前提了（李白 12-11 裁定，依亮圳 11-30 授权；断言未动）。
    quote(g, who, home, null, price, 10);
    const seen = bidsAgainst(g, buyer, home, price);
    assert.ok(seen.every((x) => x.ref > x.cap && x.give >= x.cap && x.give <= Math.min(40, x.ref)), JSON.stringify(seen));
    assert.ok(seen.some((x) => x.give > x.cap), `确实追过了 cap：${JSON.stringify(seen)}`);
  }
});

test('10. 别处的单、定向给别人的单不当参照价', async () => {
  const far = await lone('npc-trade-ref-far-', 'b1');
  const elsewhere = Object.values(rowsOf(far.g)).map((p) => p.homePlace).filter((h) => typeof h === 'string' && h !== far.home).sort()[0];
  quote(far.g, far.who, elsewhere, null);
  bidsAgainst(far.g, far.buyer, far.home, null);
  const directed = await lone('npc-trade-ref-directed-', 'b1');
  quote(directed.g, directed.who, directed.home, directed.seller);
  bidsAgainst(directed.g, directed.buyer, directed.home, null);
});

test('11. 没有钱出不了价：直接拒，不给一个超过余额的 1', async () => {
  // 定点常数随引擎加载装入：自己开一局，单跑本条也成立。
  await open('npc-trade-nofunds-');
  assert.throws(() => bidTotal(0n, 1n, 1n, null, ONE8), (e) => Object(e).code === 'E-EFF-PARAM');
  assert.equal(bidTotal(1n, 1n, 1n, null, ONE8), 1n);
});

test('12. 没有卖家时两个买方各出各的价，不互相抬', async () => {
  const { g, b1, b2 } = await scene('npc-trade-two-');
  const seen = new Set();
  let together = 0;
  for (let t = 0; t < 2 * 1440; t += 1) {
    ok(g.advance(1));
    const [x, y] = [b1, b2].map((b) => openBids(g, b)[0]);
    if (x !== undefined && y !== undefined && x.place === y.place) together += 1;
    for (const [o, who, w] of [[x, b1, 40], [y, b2, 80]]) {
      if (o === undefined || seen.has(o.id)) continue;
      seen.add(o.id);
      assert.deepEqual([o.give.qty, o.want.qty], Object.values(expectedBid(g, who, w)).slice(0, 2), '同处另有买方的单，价仍按无参照手算');
    }
  }
  assert.ok(together > 0 && seen.size >= 4, `前提：两人同处挂过单（${together} 分钟、${seen.size} 张）`);
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
});

/** 某人名下某种货的随身账户（没有就开一个）。 */
function ownAccount(g, holder, res, key) {
  let to = '';
  ok(runTransaction(g.engine, g.state, (tx) => { to = openAccount(g.engine, g.state, holder, { kind: res, key }, 'purpose_general', tx); }));
  return to;
}

/** 经账本正式入口把某人名下的燕麦记入损耗去处（同 loseStaple），只留 keep 件。 */
function keepOats(g, holder, keep) {
  ok(runTransaction(g.engine, g.state, (tx) => {
    let left = keep;
    for (const a of accountsOf(g.engine, g.state, holder).filter((x) => x.resource === OATS && x.balance > 0)) {
      const gone = a.balance - Math.min(a.balance, left);
      left -= a.balance - gone;
      if (gone > 0) post(g.engine, g.state, { legs: [{ account: a.account, delta: -gone }, { sink: 'sink_loss', resource: OATS, qty: gone }], reason: 'verb_take' }, tx);
    }
  }));
  assert.equal(held(g, holder, OATS), keep);
}

/** 手算：卖出 q 件后自家仍够吃到 x 的安全边际，x 手里最少要有几件。边际天数 = 10 + 18 × 意志 ÷ 99（规则表声明的区间），家户要留 = 成员每天涨的饱腹之和 × 天数。 */
function leastToSell(g, x, members, q) {
  const at = clockMinute(g.engine, g.state);
  const spirit = dim(g.engine, g.state, 'person', x, 'attributes').value.attr_spirit;
  const days = 10 + (18 * Math.min(99, spirit)) / 99;
  const satiety = (who) => needCourses(g.engine, g.state, who, at).find((c) => c.row.id === 'bneed_satiety');
  const daily = members.reduce((sum, m) => sum + (Number(satiety(m).awake) * Number(satiety(m).r)) / Number(satiety(x).r), 0);
  const piece = Number(pieceRelief(g.engine, g.state, x, oatsItem(g), satiety(x)));
  return q + Math.ceil((daily * days) / piece);
}

test('13. 参照价不高于 cap：出价随紧迫度从参照价递进到 cap', async () => {
  const { g, who, home, buyer } = await lone('npc-trade-ref-low-', 'b1');
  grant(g, buyer, COIN, 1800); // W = 1800：cap 高出参照价一截，两端分得开。
  // 化身整批卖 100000 g、要 4000 铜（每 500 g 20 铜）：整批要价超过 W（1800），买方应不下来，单子一直摆着当参照。
  if (placeOf(g.engine, g.state, who) !== home) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: home }] }));
  const oats = grant(g, who, OATS, 100000);
  const coin = grant(g, who, COIN, 1);
  ok(runTransaction(g.engine, g.state, (tx) => { postOffer(g.engine, g.state, { from: oats, qty: 100000, wantTo: coin, wantQty: 4000, expiresAtMinute: standsUntil(g) }, tx); }));
  const seen = bidsAgainst(g, buyer, home, 20, 1800);
  assert.ok(seen.every((x) => x.ref > 1 && x.ref < x.cap && x.give >= x.ref && x.give <= x.cap), JSON.stringify(seen));
  assert.ok(seen.some((x) => x.give > x.ref), `确实从参照价往上递进了：${JSON.stringify(seen)}`);
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
});

test('8. 卖方安全底线：自己正感觉到这种货能补的需要、卖后手边归零、卖后自家不够吃到本人安全边际，都不应单；条件都满足才卖', async () => {
  const { g, who, home, members, b1, b2 } = await scene('npc-trade-floor-');
  const gift = grant(g, who, OATS, 100000);
  const key = gift.split('/')[3];
  const goTo = (place) => { if (placeOf(g.engine, g.state, who) !== place) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: place }] })); };
  const give = (to, qty) => ok(g.submitProposal({ effects: [{ op: 'transfer', from: gift, to, qty }] }));
  const hand = (x) => () => accountsOf(g.engine, g.state, x).filter((a) => a.balance > 0 && isSpendable(g.engine, a.purpose)).map((a) => a.account);
  const sell = (x) => sellSurplus(g.engine, g.state, x, clockMinute(g.engine, g.state), hand(x), needCourses(g.engine, g.state, x, clockMinute(g.engine, g.state)));
  const others = members.filter((x) => x !== b1 && x !== b2);
  // ① 同户另一人自己也饿（燕麦能补的需要已感觉到），手上 20 件、远多于任何一张单要的：不卖。
  const hungry = () => (openBids(g, b1)[0]?.place === home && openBids(g, b2)[0]?.place === home ? others.find((x) => placeOf(g.engine, g.state, x) === home && oatsHunger(g, x) > 0n) : undefined);
  until(g, () => hungry() !== undefined, 3 * 1440, 1);
  const h = hungry();
  goTo(home);
  give(ownAccount(g, h, OATS, key), 10000);
  assert.deepEqual(sell(h), [], '自己正饿着的人不卖口粮');
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
  keepOats(g, h, 0);
  // ②③ 别处：一个不饿的外户居民（自己名下没有燕麦），同处只开着一张求购单（断粮买方挂的）。
  const lone = () => {
    const bids = [b1, b2].flatMap((b) => openBids(g, b)).filter((o) => o.place !== home);
    if (bids.length !== 1) return undefined;
    // 当面成交的双方此刻都得醒着、手上没有活动（收口五，批文第 12 组）：买方（挂单人）与下面挑的卖方都核。
    const free = (r) => g.state.activities?.[r] === undefined && awake(g.engine, g.state, r).ok;
    if (!free(bids[0].maker)) return undefined;
    const at = clockMinute(g.engine, g.state);
    if (offers(g).filter((o) => o.status === 'open' && o.place === bids[0].place && (o.expiresAtMinute === null || o.expiresAtMinute > at)).length !== 1) return undefined;
    const x = Object.keys(g.state.minds).sort().find((r) => !members.includes(r) && !dead(g, r) && placeOf(g.engine, g.state, r) === bids[0].place && oatsHunger(g, r) === 0n && held(g, r, OATS) === 0 && free(r));
    return x === undefined ? undefined : { x, o: bids[0] };
  };
  until(g, () => { stay(g, [b1]); return lone() !== undefined; }, 3 * 1440, 1);
  const { x, o } = lone();
  const at = clockMinute(g.engine, g.state);
  goTo(o.place);
  const xs = ownAccount(g, x, OATS, key);
  // ② 自家清空后手上恰好是这张单要的件数：卖了全户一件不剩、守不住安全边际，不卖。
  const kin = rowsOf(g)[x].household;
  const housemates = Object.keys(g.state.minds).filter((m) => m === x || (kin && rowsOf(g)[m].household === kin));
  for (const m of [kin, ...housemates].filter(Boolean)) keepOats(g, m, 0);
  // 卖方只凭自己知道的判断自家够不够（G-08，李白 12-07 线 6 裁定 4）：让他回家与家里人碰面、看见家里清空了，再回到挂单处。
  if (kin) {
    const xHome = rowsOf(g)[x].homePlace;
    for (const m of housemates) if (placeOf(g.engine, g.state, m) !== xHome) ok(g.submitProposal({ effects: [{ op: 'move', subject: m, to: xHome }] }));
    ok(runTransaction(g.engine, g.state, (t) => meetAtHome(g.engine, g.state, x, clockMinute(g.engine, g.state), true, t)));
    ok(g.submitProposal({ effects: [{ op: 'move', subject: x, to: o.place }] }));
  }
  give(xs, o.want.qty);
  assert.equal(clockMinute(g.engine, g.state), at, '前提：布置前提没有过时间，单子还是那一张');
  assert.ok(oatsHunger(g, x) === 0n, '前提：卖方不饿');
  assert.deepEqual(sell(x), [], '卖后全户归零，不卖');
  // ③ 卖方只看自家够不够吃到本人的安全边际：自家（在世成员连同家户）清空后只给他 n 件，n 取手算的最少够卖件数少一件就不卖；
  //    买方手上多少粮都不改变这个决定；再给一件才卖。
  const row = rowsOf(g)[x];
  const mates = row.household ? [row.household, ...Object.keys(g.state.minds).filter((m) => rowsOf(g)[m].household === row.household)] : [x];
  for (const h of mates) keepOats(g, h, 0);
  const n = leastToSell(g, x, mates.filter((h) => h !== row.household), o.want.qty);
  give(xs, n - 1);
  assert.deepEqual(sell(x), [], '卖后自家不够吃到安全边际，不卖');
  const theirs = ownAccount(g, o.maker, OATS, key);
  give(theirs, 15000);
  assert.deepEqual(sell(x), [], '买方手上多了粮，卖方照样不卖');
  keepOats(g, o.maker, 0);
  assert.deepEqual(sell(x), [], '买方一件不剩，卖方照样不卖');
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
  give(theirs, 15000);
  give(xs, 1);
  assert.equal(clockMinute(g.engine, g.state), at);
  assert.deepEqual(sell(x), [o.maker], '自家够了就卖，与买方手上有多少粮无关');
  assert.equal(offers(g).find((y) => y.id === o.id).status, 'filled');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
