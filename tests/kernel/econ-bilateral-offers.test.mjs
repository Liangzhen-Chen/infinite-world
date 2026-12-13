// 双边要约（挂单与应单；统一底层设计总纲 1.2、6.3）。真实引擎、真实世界数据，不 mock。
// 前提都由真实入口造：开局与选来历走 g.act，居民经真实物化（residentsOf）建出，起始之外的货经真实 post（src_genesis）入账，化身走位经 submitProposal({op: 'move'})。
// NPC 经规则层 postOffer / acceptOffer 挂单应单（无化身锁）；玩家经 submitProposal({op: 'offer.*'})。
// 期望值按规则手算：余额按两腿加减、观测单价 = 计价腿数量 ÷ 物品腿数量；不抄引擎读数。
import { saltCushion } from '../support/alive1-world.mjs';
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
import { bilateralTrade } from '../../server-plugin/rules/economy/trade.mjs';
import { postOffer, acceptOffer, cancelOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { residentsOf } from '../../server-plugin/rules/gen/residents.mjs';
import { siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { express } from '../support/express.mjs';
import { bootRaw } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { accountsOf, tradeRecords } from '../support/ledger-num.mjs';
import { STANDS, standsUntil } from '../support/offer-window.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const RAW = readWorld();
const VOCAB = RAW.vocabDoc.families;
const COIN = 'res_coin_civic';
const RATION = 'res_ration';
const ITEM = VOCAB.resource.entries[RATION].item;
const SEAT = RAW.tableDocs.control.rows.find((r) => r.key === 'seatKind').value;
const SEP = RAW.tableDocs.economyLedger.rows.find((r) => r.key === 'account').value.sep;
const WINDOW = RAW.tableDocs.valuation.rows.find((r) => r.key === 'tradeWindowMinutes').value;
const LEDGER_KEYS = ['accounts', 'ledgerTotals', 'stockLots', 'tradeLog', 'tradeOffers'];

const zoneOf = (g, id) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', id, 'pos').value);
const sumOf = (g, who, res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res).reduce((s, a) => s + a.balance, 0);
const balOf = (g, account) => accountsOf(g.engine, g.state, account.split(SEP)[0]).find((a) => a.account === account)?.balance ?? 0;
const acct = (g, who, res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res && a.balance > 0).reduce((x, y) => (y.balance > x.balance ? y : x)).account;
const recv = (who, from) => [who, ...from.split(SEP).slice(1)].join(SEP);
const worth = (g, place) => valuation(g.engine, g.state, ITEM, { place, basis: COIN });
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v)));
const refused = (r, code, name) => assert.deepEqual([r.ok, r.code], [false, code], `${name}: ${JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v))}`);
const ledgerOf = (g) => { const s = JSON.parse(canonical(g.state)); return LEDGER_KEYS.map((k) => s[k]); };
const offer = (g, id) => [...g.state.tradeOffers.offers, ...Object.values(g.state.tradeOffersClosed ?? {})].find((o) => o.id === id);

function spawn(g) {
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  ok(g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }));
  return controlledEntities(g.engine, g.state)[0];
}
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
function grant(g, who, res, qty) {
  let account = '';
  ok(runTransaction(g.engine, g.state, (tx) => {
    account = openAccount(g.engine, g.state, who, { kind: res }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  }));
  return account;
}
/** 规则层挂单 / 应单 / 撤单（NPC 入口），返回事务结果与写下的要约或成交记录。 */
function rule(g, fn, args) {
  let out;
  const r = runTransaction(g.engine, g.state, (tx) => { out = fn(g.engine, g.state, args, tx); });
  return { ...r, out };
}
async function world(tag, opts = {}) {
  const g = opts.window === undefined ? await init(express.Router(), { saveRoot: root(tag) })
    : bootRaw((raw) => { raw.tableDocs.valuation.rows.find((r) => r.key === 'tradeWindowMinutes').value = opts.window; }, root(tag));
  const avatar = spawn(g);
  const p = pairAt(g, zoneOf(g, avatar));
  for (const who of [p.a, p.b, avatar]) { grant(g, who, COIN, 40); grant(g, who, RATION, 20); }
  // 开局存盐按户错峰（李白 12-04 裁定）：口粮也含盐，居民家里盐少时守卫会不许卖口粮；前提补足存盐，让他们手上的口粮确有富余。
  for (const who of [p.a, p.b]) grant(g, who, 'res_salt', saltCushion(g, who));
  return { g, avatar, ...p };
}
/** 化身走到 place（真实 move 原语）。 */
function walk(g, who, place) {
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: place }] }));
  assert.equal(zoneOf(g, who), place, `前提：${who} 走到 ${place}`);
}

test('1. 玩家 ↔ NPC：NPC 经规则层挂公开要约，玩家 submitProposal 应单成交；两腿按要约手算、全局守恒、要约 filled、成交记录驱动估值', async () => {
  const { g, avatar, a, place } = await world('offer-npc-maker-');
  const give = acct(g, a, RATION);
  const wantTo = acct(g, a, COIN);
  const now = clockMinute(g.engine, g.state);
  // 每张单必带期限（收口五）：显式传一个晚于此刻的到期时刻，写下的单上就是这个数。
  const till = now + STANDS;
  const posted = rule(g, postOffer, { from: give, qty: 2, wantTo, wantQty: 6, expiresAtMinute: till });
  ok(posted);
  assert.deepEqual(posted.out, {
    id: 'offer_0', seq: 0, maker: a, counterparty: null, place,
    give: { account: give, resource: RATION, qty: 2n }, want: { toAccount: wantTo, resource: COIN, qty: 6n },
    createdAtMinute: now, expiresAtMinute: till, closedAtMinute: null, status: 'open', replyTo: null, thread: null,
  });
  assert.equal(sumOf(g, a, RATION), 20, '挂单不扣、不锁');
  walk(g, avatar, place);
  const totals = canonical(g.state.ledgerTotals);
  const before = [sumOf(g, a, RATION), sumOf(g, a, COIN), sumOf(g, avatar, RATION), sumOf(g, avatar, COIN)];
  ok(g.submitProposal({ effects: [{ op: 'offer.accept', offer: 'offer_0', from: acct(g, avatar, COIN) }] }));
  assert.deepEqual([sumOf(g, a, RATION), sumOf(g, a, COIN), sumOf(g, avatar, RATION), sumOf(g, avatar, COIN)],
    [before[0] - 2, before[1] + 6, before[2] + 2, before[3] - 6]);
  assert.equal(canonical(g.state.ledgerTotals), totals);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  assert.deepEqual([offer(g, 'offer_0').status, offer(g, 'offer_0').closedAtMinute], ['filled', clockMinute(g.engine, g.state)]);
  const recs = tradeRecords(g.engine, g.state);
  assert.deepEqual(recs.map((r) => [r.parties, r.place, r.legs.map((l) => [l.giver, l.resource, l.qty])]),
    [[[a, avatar], place, [[a, RATION, 2], [avatar, COIN, 6]]]]);
  assert.deepEqual(worth(g, place).value, { known: true, value: 6 / 2, gaps: [] });
});

test('2. 反向：玩家 submitProposal 挂单，NPC 经规则层应单成交；玩家撤单后 NPC 应单被拒', async () => {
  const { g, avatar, b, place } = await world('offer-player-maker-');
  walk(g, avatar, place);
  const myCoin = acct(g, avatar, COIN);
  const myRation = acct(g, avatar, RATION);
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: myCoin, qty: 5, wantTo: myRation, wantQty: 2, minutes: STANDS }] }));
  assert.deepEqual([offer(g, 'offer_0').maker, offer(g, 'offer_0').status], [avatar, 'open']);
  const before = [balOf(g, myCoin), balOf(g, myRation), sumOf(g, b, COIN), sumOf(g, b, RATION)];
  ok(rule(g, acceptOffer, { offer: 'offer_0', from: acct(g, b, RATION) }));
  assert.deepEqual([balOf(g, myCoin), balOf(g, myRation), sumOf(g, b, COIN), sumOf(g, b, RATION)], [before[0] - 5, before[1] + 2, before[2] + 5, before[3] - 2]);
  assert.equal(offer(g, 'offer_0').status, 'filled');
  assert.equal(worth(g, place).value.value, 5 / 2);
  // 撤单：挂第二单、撤回，NPC 再应单被拒，账与成交记录不动。
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: myCoin, qty: 3, wantTo: myRation, wantQty: 1, minutes: STANDS }] }));
  ok(g.submitProposal({ effects: [{ op: 'offer.cancel', offer: 'offer_1' }] }));
  assert.equal(offer(g, 'offer_1').status, 'cancelled');
  const snap = canonical(g.state);
  refused(rule(g, acceptOffer, { offer: 'offer_1', from: acct(g, b, RATION) }), 'E-ACT-PRECONDITION', '撤掉的单');
  assert.equal(canonical(g.state), snap);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('3. 安全：玩家替 NPC 挂单、撤 NPC 的单、拿 NPC 的账户应单都被拒 E-ACT-PRECONDITION，账、要约、成交记录零变更', async () => {
  const { g, avatar, a, b, place } = await world('offer-guard-');
  walk(g, avatar, place);
  ok(rule(g, postOffer, { from: acct(g, a, RATION), qty: 20, wantTo: acct(g, a, COIN), wantQty: 1, expiresAtMinute: standsUntil(g) }));
  const snap = ledgerOf(g);
  const cases = [
    { name: '替 NPC 挂单', e: { op: 'offer.post', from: acct(g, b, RATION), qty: 20, wantTo: recv(b, acct(g, avatar, COIN)), wantQty: 1, minutes: STANDS } },
    { name: '撤 NPC 的单', e: { op: 'offer.cancel', offer: 'offer_0' } },
    { name: '拿 NPC 的账户应单', e: { op: 'offer.accept', offer: 'offer_0', from: acct(g, b, COIN) } },
  ];
  for (const { name, e } of cases) {
    refused(g.submitProposal({ effects: [e] }), 'E-ACT-PRECONDITION', name);
    assert.deepEqual(ledgerOf(g), snap, `${name}：零变更`);
  }
  assert.equal(offer(g, 'offer_0').status, 'open');
  assert.equal(Object.hasOwn(g.state, 'tradeLog'), false);
});

test('4. 世界实时性：挂单方花光余额、离开原地、要约到期、定向要约被第三者应单，应单都被拒且整笔回滚、不记成交', async () => {
  const { g, avatar, a, b, place } = await world('offer-live-');
  // 4a 花光：a 挂出整户口粮，随后与 b 成交卖掉一份；玩家应单时余额不够第一腿。
  const give = acct(g, a, RATION);
  const all = balOf(g, give);
  ok(rule(g, postOffer, { from: give, qty: all, wantTo: acct(g, a, COIN), wantQty: 4, expiresAtMinute: standsUntil(g) }));
  const m = acct(g, b, COIN);
  ok(runTransaction(g.engine, g.state, (tx) => bilateralTrade(g.engine, g.state, { legs: [{ from: give, to: recv(b, give), qty: 1 }, { from: m, to: recv(a, m), qty: 2 }] }, tx)));
  walk(g, avatar, place);
  let snap = canonical(g.state);
  // 应单先过预核（收口五，批文第 13 组）：挂单方那一腿不够数，交割之前就按世界里的原因拒——单上要交整户 all 件，他卖掉 1 件后手上只有 all − 1 件。
  const short = rule(g, acceptOffer, { offer: 'offer_0', from: acct(g, avatar, COIN) });
  refused(short, 'E-ACT-PRECONDITION', '挂单方余额已不够');
  assert.deepEqual(short.facts, { reason: 'why_maker_not_enough', have: all - 1, want: all }, '拒因写明是挂单方货不够，带实有与所需');
  assert.equal(canonical(g.state), snap);
  // 4b 定向：a 只对 b 挂单，化身来应被拒，b 应成交。
  ok(rule(g, postOffer, { from: acct(g, a, RATION), qty: 1, wantTo: acct(g, a, COIN), wantQty: 3, counterparty: b, expiresAtMinute: standsUntil(g) }));
  snap = canonical(g.state);
  refused(rule(g, acceptOffer, { offer: 'offer_1', from: acct(g, avatar, COIN) }), 'E-ACT-PRECONDITION', '第三者抢定向单');
  assert.equal(canonical(g.state), snap);
  ok(rule(g, acceptOffer, { offer: 'offer_1', from: acct(g, b, COIN) }));
  assert.equal(offer(g, 'offer_1').status, 'filled');
  // 4c 到期：now < expiresAtMinute 才能应；到期后应单被拒，下一次写入时标 expired。
  const now = clockMinute(g.engine, g.state);
  ok(rule(g, postOffer, { from: acct(g, a, RATION), qty: 1, wantTo: acct(g, a, COIN), wantQty: 2, expiresAtMinute: now + 5 }));
  refused(rule(g, postOffer, { from: acct(g, a, RATION), qty: 1, wantTo: acct(g, a, COIN), wantQty: 2, expiresAtMinute: now }), 'E-EFF-PARAM', '到期时刻不晚于此刻');
  ok(g.advance(5));
  snap = canonical(g.state);
  const logged = tradeRecords(g.engine, g.state).length;
  refused(rule(g, acceptOffer, { offer: 'offer_2', from: acct(g, avatar, COIN) }), 'E-ACT-PRECONDITION', '已到期');
  assert.equal(canonical(g.state), snap);
  ok(rule(g, postOffer, { from: acct(g, a, RATION), qty: 1, wantTo: acct(g, a, COIN), wantQty: 2, expiresAtMinute: standsUntil(g) }));
  assert.deepEqual([offer(g, 'offer_2').status, offer(g, 'offer_2').closedAtMinute], ['expired', now + 5]);
  // 4d 离开原地：两个受控实体在 place 挂单后挂单方走开，化身应单（不同处交实物）被拒；化身跟过去也被拒（要约挂在原地）。
  const tpl = g.state.created[avatar].template;
  const species = g.state.created[avatar].props.species;
  ok(g.submitProposal({ effects: [{ op: 'create', kind: 'person', template: tpl, facts: { birthplace: place, species } }, { op: 'holding.open', holdingKind: SEAT, holder: { produced: 0 }, subject: { produced: 0 } }] }));
  const second = controlledEntities(g.engine, g.state).find((x) => x !== avatar);
  walk(g, second, place);
  grant(g, second, RATION, 3);
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: acct(g, second, RATION), qty: 1, wantTo: recv(second, acct(g, avatar, COIN)), wantQty: 1, minutes: STANDS }] }));
  const far = Object.values(RAW.dimensionDocs.find((d) => d.kind === 'person').rows).map((p) => p.homePlace).filter((h) => typeof h === 'string' && h !== place).sort()[0];
  ok(g.submitProposal({ effects: [{ op: 'move', subject: second, to: far }] }));
  assert.notEqual(zoneOf(g, second), place, '前提：挂单方已离开原地');
  const books = ledgerOf(g);
  refused(g.submitProposal({ effects: [{ op: 'offer.accept', offer: 'offer_4', from: acct(g, avatar, COIN) }] }), 'E-ACT-PRECONDITION', '挂单方已离开');
  assert.deepEqual(ledgerOf(g), books);
  ok(g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: far }] }));
  assert.equal(zoneOf(g, avatar), zoneOf(g, second), '前提：两人在别处碰面');
  refused(g.submitProposal({ effects: [{ op: 'offer.accept', offer: 'offer_4', from: acct(g, avatar, COIN) }] }), 'E-ACT-PRECONDITION', '要约挂在原地，不在别处成交');
  assert.deepEqual(ledgerOf(g), books);
  assert.equal(tradeRecords(g.engine, g.state).length, logged, '被拒的应单不记成交');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5. 防重入：同一要约成交后再应必被拒；同一提案里应两次也整笔被拒', async () => {
  const { g, avatar, a, b, place } = await world('offer-twice-');
  walk(g, avatar, place);
  ok(rule(g, postOffer, { from: acct(g, a, RATION), qty: 1, wantTo: acct(g, a, COIN), wantQty: 2, expiresAtMinute: standsUntil(g) }));
  const from = acct(g, avatar, COIN);
  const snap0 = ledgerOf(g);
  refused(g.submitProposal({ effects: [{ op: 'offer.accept', offer: 'offer_0', from }, { op: 'offer.accept', offer: 'offer_0', from }] }), 'E-ACT-PRECONDITION', '同一提案应两次');
  assert.deepEqual(ledgerOf(g), snap0);
  ok(g.submitProposal({ effects: [{ op: 'offer.accept', offer: 'offer_0', from }] }));
  const snap = ledgerOf(g);
  refused(g.submitProposal({ effects: [{ op: 'offer.accept', offer: 'offer_0', from }] }), 'E-ACT-PRECONDITION', '玩家再应');
  refused(rule(g, acceptOffer, { offer: 'offer_0', from: acct(g, b, COIN) }), 'E-ACT-PRECONDITION', 'NPC 再应');
  refused(rule(g, cancelOffer, { offer: 'offer_0', by: a }), 'E-ACT-PRECONDITION', '成交后撤单');
  assert.deepEqual(ledgerOf(g), snap);
  assert.equal(tradeRecords(g.engine, g.state).length, 1);
});

test('6. 有界留存：终结的要约在观测窗口后的下一次写入清掉，序号不回收', async () => {
  const { g, a } = await world('offer-window-', { window: 10 });
  ok(rule(g, postOffer, { from: acct(g, a, RATION), qty: 1, wantTo: acct(g, a, COIN), wantQty: 2, expiresAtMinute: standsUntil(g) }));
  ok(rule(g, cancelOffer, { offer: 'offer_0', by: a }));
  ok(g.advance(10));
  ok(rule(g, postOffer, { from: acct(g, a, RATION), qty: 1, wantTo: acct(g, a, COIN), wantQty: 2, expiresAtMinute: standsUntil(g) }));
  assert.deepEqual(g.state.tradeOffers.offers.map((o) => [o.id, o.status]), [['offer_1', 'open']]);
  assert.equal(g.state.tradeOffers.next, 2);
});

test('7. 存读档复演：经 submitProposal 挂单 → 存槽 → 复演；再应单成交 → 存槽 → 复演，saveDigest、要约、成交记录与估值逐字节一致', async () => {
  const dir = root('offer-replay-');
  const g = await init(express.Router(), { saveRoot: dir });
  const avatar = spawn(g);
  const here = zoneOf(g, avatar);
  const tpl = g.state.created[avatar].template;
  const species = g.state.created[avatar].props.species;
  ok(g.submitProposal({ effects: [{ op: 'create', kind: 'person', template: tpl, facts: { birthplace: here, species } }, { op: 'holding.open', holdingKind: SEAT, holder: { produced: 0 }, subject: { produced: 0 } }] }));
  const second = controlledEntities(g.engine, g.state).find((x) => x !== avatar);
  walk(g, second, here);
  const give = acct(g, second, RATION);
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: give, qty: 1, wantTo: recv(second, acct(g, avatar, COIN)), wantQty: 4, expiresAtMinute: clockMinute(g.engine, g.state) + WINDOW }] }));
  const check = (label) => {
    const saved = saveSlot(g);
    const back = replay_apply(loadSlot(saved, { saveRoot: dir }));
    assert.equal(back.saveDigest, saved.saveDigest, label);
    assert.deepEqual(back.state.tradeOffers, g.state.tradeOffers, label);
    assert.deepEqual(back.state.tradeLog, g.state.tradeLog, label);
    assert.equal(canonical(back.state), canonical(g.state), label);
    assert.deepEqual(valuation(back.engine, back.state, ITEM, { place: here, basis: COIN }), worth(g, here), label);
  };
  check('挂单后');
  ok(g.submitProposal({ effects: [{ op: 'offer.accept', offer: 'offer_0', from: acct(g, avatar, COIN) }] }));
  assert.equal(offer(g, 'offer_0').status, 'filled');
  assert.deepEqual(worth(g, here).value, { known: true, value: 4, gaps: [] });
  check('应单后');
});

test('9. 每张单必带期限（收口五，李白 12-13 批文第 2 组）：postOffer 省略、给 null、给不晚于此刻或不是整数的到期时刻一律 E-EFF-PARAM、账簿不动；给了的到期前应得成，到期那一分钟起应不了', async () => {
  const { g, avatar, a, place } = await world('offer-expiry-required-');
  walk(g, avatar, place);
  const now = clockMinute(g.engine, g.state);
  const args = { from: acct(g, a, RATION), qty: 1, wantTo: acct(g, a, COIN), wantQty: 2 };
  const book = canonical(g.state.tradeOffers ?? null);
  /** @type {Array<[string, Record<string, unknown>]>} */
  const bads = [['省略', {}], ['null', { expiresAtMinute: null }], ['就是此刻', { expiresAtMinute: now }], ['早于此刻', { expiresAtMinute: now - 1 }], ['不是整数', { expiresAtMinute: now + 0.5 }]];
  for (const [name, bad] of bads) {
    refused(rule(g, postOffer, { ...args, ...bad }), 'E-EFF-PARAM', `postOffer 到期时刻${name}`);
  }
  assert.equal(canonical(g.state.tradeOffers ?? null), book, '被拒的一张都没写进账簿');
  // 两张单：一张摆 STANDS 分钟、当场应掉（到期前应得成）；一张只摆 2 分钟，过了 2 分钟——到期那一分钟起就不作数，应不了。
  const long = rule(g, postOffer, { ...args, expiresAtMinute: now + STANDS });
  const short = rule(g, postOffer, { ...args, expiresAtMinute: now + 2 });
  ok(long);
  ok(short);
  assert.deepEqual([long.out.expiresAtMinute, short.out.expiresAtMinute], [now + STANDS, now + 2], '写下的到期时刻就是传入的数');
  ok(g.submitProposal({ effects: [{ op: 'offer.accept', offer: long.out.id, from: acct(g, avatar, COIN) }] }));
  assert.equal(offer(g, long.out.id).status, 'filled');
  ok(g.advance(2));
  assert.equal(clockMinute(g.engine, g.state), now + 2, '前提：正好到了那张短单的到期时刻');
  const coin = sumOf(g, avatar, COIN);
  refused(g.submitProposal({ effects: [{ op: 'offer.accept', offer: short.out.id, from: acct(g, avatar, COIN) }] }), 'E-ACT-PRECONDITION', '到期的单应不了');
  assert.equal(sumOf(g, avatar, COIN), coin, '钱一文不动');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
