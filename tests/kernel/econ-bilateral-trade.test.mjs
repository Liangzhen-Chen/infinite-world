// 双边成交与真实成交驱动的估值（统一底层设计总纲 1.2、6.3：价格只能从买卖双方的真实成交里产生）。真实引擎、真实世界数据，不 mock。
// 前提都由真实入口造：开局与选来历走 g.act，居民经真实物化（residentsOf）建出，起始之外的货经真实 post（src_genesis，第 0 日窗口内，同开局入账）入账；
// 玩家路经 submitProposal({op: 'trade'})，NPC 之间直接调规则层 bilateralTrade（无化身锁）。
// 期望值按规则手算：观测单价 = 窗口内计价腿数量之和 ÷ 物品腿数量之和，值 = 单价 × 件数；余额按两腿加减手算；不抄引擎读数。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readWorld, init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { valuation } from '../../server-plugin/rules/economy/valuation.mjs';
import { priceFor } from '../../server-plugin/rules/economy/price.mjs';
import { bilateralTrade } from '../../server-plugin/rules/economy/trade.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { simUnitOf } from '../../server-plugin/rules/sim/sim-tiers.mjs';
import { residentsOf } from '../../server-plugin/rules/gen/residents.mjs';
import { siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { express } from '../support/express.mjs';
import { bootRaw } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { accountsOf, tradeRecords } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const RAW = readWorld();
const VOCAB = RAW.vocabDoc.families;
const GAP = 'bilateral_trade_unbuilt';
const COIN = 'res_coin_civic';
const RATION = 'res_ration';
const STICK = 'res_ash_walking_stick'; // 以物易物的另一种货（开局随身的散货，可经 src_genesis 入账）
const ITEM = VOCAB.resource.entries[RATION].item;
const WORTH = Object.keys(VOCAB.puse.entries).sort().find((k) => VOCAB.puse.entries[k].role === 'prole_worth');
const SET_ASIDE = Object.keys(VOCAB.purpose.entries).sort().find((k) => VOCAB.purpose.entries[k].spendable !== true);
const SEAT = RAW.tableDocs.control.rows.find((r) => r.key === 'seatKind').value;
const SEP = RAW.tableDocs.economyLedger.rows.find((r) => r.key === 'account').value.sep;
const WINDOW = RAW.tableDocs.valuation.rows.find((r) => r.key === 'tradeWindowMinutes').value;
const unitOf = (res) => RAW.tableDocs.economyResources.rows.find((x) => x.key === res).value.unit;
const NONE = { value: { known: false, value: null, gaps: [GAP] }, explain: [] };

const zoneOf = (g, id) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', id, 'pos').value);
const sumOf = (g, who, res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res).reduce((s, a) => s + a.balance, 0);
// 该资源余额最多的那个账户（同额取账户串序在前者）。
const acct = (g, who, res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res && a.balance > 0).reduce((x, y) => (y.balance > x.balance ? y : x)).account;
const worth = (g, place, subject = ITEM) => valuation(g.engine, g.state, subject, { place, basis: COIN });
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v)));

function spawn(g) {
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  ok(g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }));
  return controlledEntities(g.engine, g.state)[0];
}
/** 真实物化某地点所在站点的居民，返回同一所在地（zoneAt 相同）的两人与其所在地。 */
function pairAt(g, place) {
  /** @type {readonly string[]} */
  let got = [];
  ok(runTransaction(g.engine, g.state, (tx) => { got = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, place), tx); }));
  for (const a of got) {
    const b = got.find((x) => x !== a && zoneOf(g, x) === zoneOf(g, a) && zoneOf(g, a) !== null);
    if (b !== undefined) return { a, b, place: zoneOf(g, a) };
  }
  throw new Error(`no co-located residents near ${place}`);
}
/** 起始之外多给一批货（真实 post，src_genesis，同开局入账）；返回账户串。 */
function grant(g, who, res, qty, purpose = 'purpose_general') {
  let account = '';
  ok(runTransaction(g.engine, g.state, (tx) => {
    account = openAccount(g.engine, g.state, who, { kind: res }, purpose, tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  }));
  return account;
}
const recv = (who, from) => [who, ...from.split(SEP).slice(1)].join(SEP);
/** NPC 之间一笔：seller 给 goods 件货，buyer 给 coins 枚钱（规则层入口，直接调）。 */
function npcTrade(g, seller, buyer, goods, coins, res = RATION, basis = COIN) {
  const s = acct(g, seller, res);
  const m = acct(g, buyer, basis);
  return runTransaction(g.engine, g.state, (tx) => bilateralTrade(g.engine, g.state, { legs: [{ from: s, to: recv(buyer, s), qty: goods }, { from: m, to: recv(seller, m), qty: coins }] }, tx));
}
async function world(tag) {
  const g = await init(express.Router(), { saveRoot: root(tag) });
  const avatar = spawn(g);
  const p = pairAt(g, zoneOf(g, avatar));
  for (const who of [p.a, p.b]) { grant(g, who, COIN, 40); grant(g, who, RATION, 20); }
  return { g, avatar, ...p };
}

test('1. 无成交时估值与估值用途的价如实未知（给了地点和计价资源也一样），没有成交记录状态', async () => {
  const { g, place } = await world('trade-none-');
  assert.ok(WORTH !== undefined && ITEM === 'item_ration');
  assert.deepEqual(worth(g, place), NONE);
  assert.deepEqual(worth(g, place, { item: ITEM, qty: 3 }), NONE);
  assert.deepEqual(valuation(g.engine, g.state, ITEM, {}), NONE);
  assert.deepEqual(priceFor(g.engine, g.state, WORTH, ITEM, { place, basis: COIN }), { known: false, value: null, role: 'prole_worth', explain: [], gaps: [GAP] });
  assert.deepEqual(tradeRecords(g.engine, g.state), []);
  assert.equal(Object.hasOwn(g.state, 'tradeLog'), false);
});

test('2. 钱买货与以物易物：两腿原子交割，余额按两腿手算，来源去处总账不动、全局守恒；记录写明时刻、地点、单元、双方与两腿（NPC 之间，无化身锁）', async () => {
  const { g, a, b, place } = await world('trade-swap-');
  const totals = canonical(g.state.ledgerTotals);
  const before = { aC: sumOf(g, a, COIN), aR: sumOf(g, a, RATION), bC: sumOf(g, b, COIN), bR: sumOf(g, b, RATION) };
  const r = npcTrade(g, a, b, 2, 6);
  ok(r);
  assert.deepEqual({ aC: sumOf(g, a, COIN), aR: sumOf(g, a, RATION), bC: sumOf(g, b, COIN), bR: sumOf(g, b, RATION) },
    { aC: before.aC + 6, aR: before.aR - 2, bC: before.bC - 6, bR: before.bR + 2 });
  assert.equal(canonical(g.state.ledgerTotals), totals, '成交只在两人之间转手，不铸币、不删物');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const unit = simUnitOf(g.engine, g.state, a);
  assert.deepEqual(tradeRecords(g.engine, g.state), [{
    seq: 0, atMinute: clockMinute(g.engine, g.state), place, unit, parties: [a, b],
    legs: [{ giver: a, resource: RATION, qty: 2, measure: unitOf(RATION) },
      { giver: b, resource: COIN, qty: 6, measure: unitOf(COIN) }],
  }]);
  // 以物易物：b 给 3 根手杖，a 给 1 份干粮。
  grant(g, b, STICK, 5);
  const w = acct(g, b, STICK);
  const f = acct(g, a, RATION);
  ok(runTransaction(g.engine, g.state, (tx) => bilateralTrade(g.engine, g.state, { legs: [{ from: w, to: recv(a, w), qty: 3 }, { from: f, to: recv(b, f), qty: 1 }] }, tx)));
  assert.deepEqual([sumOf(g, a, STICK), sumOf(g, b, STICK), sumOf(g, a, RATION), sumOf(g, b, RATION)], [3, 2, before.aR - 3, before.bR + 3]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  assert.equal(tradeRecords(g.engine, g.state).length, 2);
  assert.deepEqual(worth(g, place, VOCAB.resource.entries[STICK].item), NONE, '以物易物没有计价腿，不出手杖的钱价');
});

test('3. 整笔回滚：余额不足、专用分区、异地交实物、同人自换、腿数不对都被拒，状态逐字节不变、不记成交', async () => {
  const { g, avatar, a, b } = await world('trade-refuse-');
  const s = acct(g, a, RATION);
  const m = acct(g, b, COIN);
  const deal = (sq, mq, from = s, money = m, buyer = b, seller = a) => ({ legs: [{ from, to: recv(buyer, from), qty: sq }, { from: money, to: recv(seller, money), qty: mq }] });
  const tryDeal = (d) => runTransaction(g.engine, g.state, (tx) => bilateralTrade(g.engine, g.state, d, tx));
  const reserved = grant(g, b, COIN, 9, SET_ASIDE);
  assert.notEqual(zoneOf(g, avatar), zoneOf(g, a), '前提：化身与这两位居民不在同一所在地');
  const av = acct(g, avatar, COIN);
  const snap = canonical(g.state);
  const cases = [
    { name: '余额不足（第二腿）', d: deal(1, sumOf(g, b, COIN) + 1), code: 'E-LEDGER-NEGATIVE' },
    { name: '专用分区转出', d: deal(1, 1, s, reserved), code: 'E-LEDGER-TRANSFER-RESTRICTED' },
    { name: '异地交实物', d: deal(1, 1, s, av, avatar), code: 'E-ACT-PRECONDITION' },
    { name: '同人自换', d: { legs: [{ from: s, to: s, qty: 1 }, { from: acct(g, a, COIN), to: acct(g, a, COIN), qty: 1 }] }, code: 'E-EFF-PARAM' },
    { name: '两腿同资源对倒', d: { legs: [{ from: s, to: recv(b, s), qty: 1 }, { from: acct(g, b, RATION), to: recv(a, acct(g, b, RATION)), qty: 1 }] }, code: 'E-EFF-PARAM' },
    { name: '只有一腿', d: { legs: [{ from: s, to: recv(b, s), qty: 1 }] }, code: 'E-EFF-PARAM' },
    { name: '数量为零', d: deal(0, 1), code: 'E-EFF-PARAM' },
  ];
  for (const { name, d, code } of cases) {
    const r = tryDeal(d);
    assert.equal(r.ok, false, name);
    assert.equal(r.code, code, `${name}: ${JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v))}`);
    assert.equal(canonical(g.state), snap, `${name}：不留脏账、不记成交`);
  }
});

test('4. 涨跌全由成交驱动：低价后高价，观测价上涨；再来更低价，观测价下跌；explain 列出引用的成交、条数与时间窗，两项连乘等于值', async () => {
  const { g, a, b, place } = await world('trade-move-');
  const unit = simUnitOf(g.engine, g.state, a);
  ok(npcTrade(g, a, b, 2, 4)); // 单价 2
  const now = clockMinute(g.engine, g.state);
  const p1 = worth(g, place);
  assert.deepEqual(p1.value, { known: true, value: 4 / 2, gaps: [] });
  ok(npcTrade(g, a, b, 1, 5)); // 窗口内 (4 + 5) ÷ (2 + 1) = 3
  const p2 = worth(g, place);
  assert.equal(p2.value.value, 9 / 3);
  assert.ok(p2.value.value > p1.value.value, '高价成交后上涨');
  ok(npcTrade(g, b, a, 6, 3)); // 反向也算：(9 + 3) ÷ (3 + 6) = 12 ÷ 9
  const p3 = worth(g, place);
  assert.equal(p3.value.value, 12 / 9);
  assert.ok(p3.value.value < p2.value.value, '低价成交后下跌');
  const batch = worth(g, place, { item: ITEM, qty: 4 });
  assert.equal(batch.value.value, (12 / 9) * 4);
  assert.deepEqual(batch.explain, [
    { term: 'observed_trade_unit_price', factor: 12 / 9, evidence: { unit, basis: COIN, windowMinutes: WINDOW, fromMinute: now - WINDOW, toMinute: now, count: 3, subjectQty: 9, basisQty: 12, records: [0, 1, 2] } },
    { term: 'qty', factor: 4 },
  ]);
  assert.equal(batch.explain.reduce((x, t) => x * t.factor, 1), batch.value.value);
  const f = priceFor(g.engine, g.state, WORTH, ITEM, { place, basis: COIN });
  assert.deepEqual([f.known, f.value, f.role, f.explain], [true, 12 / 9, 'prole_worth', p3.explain]);
  assert.deepEqual(valuation(g.engine, g.state, ITEM, { place }), NONE, '没说用什么计价即未知');
  assert.deepEqual(valuation(g.engine, g.state, ITEM, { place, basis: STICK }), NONE, '没有以手杖计价的成交即未知');
});

test('5. 跨地区隔离：甲县的成交不进乙县的观测，两县各按各的成交出价', async () => {
  const { g, a, b, place } = await world('trade-iso-');
  const far = RAW.dimensionDocs.find((d) => d.kind === 'person').rows;
  const farHome = Object.values(far).map((p) => p.homePlace).filter((h) => typeof h === 'string').sort()
    .find((h) => simUnitOf(g.engine, g.state, h) !== simUnitOf(g.engine, g.state, a));
  assert.ok(farHome !== undefined, '前提：世界里有别县的手写居民');
  const q = pairAt(g, farHome);
  assert.notEqual(simUnitOf(g.engine, g.state, q.a), simUnitOf(g.engine, g.state, a), '前提：两对居民在不同县');
  for (const who of [q.a, q.b]) { grant(g, who, COIN, 40); grant(g, who, RATION, 20); }
  ok(npcTrade(g, a, b, 1, 2));
  assert.deepEqual(worth(g, q.place), NONE, '乙县没有成交即未知');
  ok(npcTrade(g, q.a, q.b, 1, 7));
  assert.equal(worth(g, place).value.value, 2);
  assert.equal(worth(g, q.place).value.value, 7);
});

test('6. 有界留存：观测窗口外的成交不再被引用（估值回到未知），下一笔成交写入时清掉过期记录', () => {
  const g = bootRaw((raw) => { raw.tableDocs.valuation.rows.find((r) => r.key === 'tradeWindowMinutes').value = 10; }, root('trade-window-'));
  const avatar = spawn(g);
  const p = pairAt(g, zoneOf(g, avatar));
  for (const who of [p.a, p.b]) { grant(g, who, COIN, 40); grant(g, who, RATION, 20); }
  ok(npcTrade(g, p.a, p.b, 1, 3));
  assert.equal(worth(g, p.place).value.value, 3);
  ok(g.advance(10));
  assert.deepEqual(worth(g, p.place), NONE, '第 10 分钟时第 0 分钟的成交已出窗口 (now − 10, now]');
  assert.deepEqual(tradeRecords(g.engine, g.state), []);
  ok(npcTrade(g, p.a, p.b, 1, 5));
  assert.deepEqual(g.state.tradeLog.records.map((r) => r.seq), [1], '过期记录写入时清掉，序号不回收');
  assert.equal(worth(g, p.place).value.value, 5);
});

test('7. 玩家路：submitProposal({op: trade}) 两个受控实体同处成交 → 存档 → 读档复演，saveDigest、成交记录与估值逐字节一致', async () => {
  const dir = root('trade-replay-');
  const g = await init(express.Router(), { saveRoot: dir });
  const avatar = spawn(g);
  const here = zoneOf(g, avatar);
  const tpl = g.state.created[avatar].template;
  const species = g.state.created[avatar].props.species;
  ok(g.submitProposal({ effects: [{ op: 'create', kind: 'person', template: tpl, facts: { birthplace: here, species } }, { op: 'holding.open', holdingKind: SEAT, holder: { produced: 0 }, subject: { produced: 0 } }] }));
  const second = controlledEntities(g.engine, g.state).find((x) => x !== avatar);
  ok(g.submitProposal({ effects: [{ op: 'move', subject: second, to: here }] }));
  assert.equal(zoneOf(g, second), here, '前提：第二个受控实体走到化身所在地');
  const [c0, r0, c1, r1] = [sumOf(g, avatar, COIN), sumOf(g, avatar, RATION), sumOf(g, second, COIN), sumOf(g, second, RATION)];
  ok(g.submitProposal({ effects: [{ op: 'trade', from: acct(g, avatar, COIN), qty: 4, counterFrom: acct(g, second, RATION), counterQty: 1 }] }));
  assert.deepEqual([sumOf(g, avatar, COIN), sumOf(g, avatar, RATION), sumOf(g, second, COIN), sumOf(g, second, RATION)], [c0 - 4, r0 + 1, c1 + 4, r1 - 1]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const v = worth(g, here);
  assert.deepEqual(v.value, { known: true, value: 4, gaps: [] });
  const saved = saveSlot(g);
  const back = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(back.saveDigest, saved.saveDigest);
  assert.deepEqual(back.state.tradeLog, g.state.tradeLog);
  assert.equal(canonical(back.state), canonical(g.state));
  assert.deepEqual(valuation(back.engine, back.state, ITEM, { place: here, basis: COIN }), v);
});

test('8. 玩家不能替 NPC 定一腿：提案里任一腿转出方不受玩家控制即拒 E-ACT-PRECONDITION，账不动、不记成交', async () => {
  const { g, avatar, a } = await world('trade-guard-');
  const snap = canonical(g.state);
  const mine = acct(g, avatar, COIN);
  const theirs = acct(g, a, RATION);
  for (const effect of [
    { op: 'trade', from: mine, qty: 1, counterFrom: theirs, counterQty: 20 },
    { op: 'trade', from: theirs, qty: 20, counterFrom: mine, counterQty: 1 },
  ]) {
    const r = g.submitProposal({ effects: [effect] });
    assert.deepEqual([r.ok, r.code], [false, 'E-ACT-PRECONDITION'], JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v)));
  }
  const s = JSON.parse(snap);
  const now = JSON.parse(canonical(g.state));
  for (const k of ['accounts', 'ledgerTotals', 'stockLots']) assert.deepEqual(now[k], s[k], k);
  assert.equal(Object.hasOwn(g.state, 'tradeLog'), false);
});
