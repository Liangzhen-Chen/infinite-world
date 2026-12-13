// 家户余粮守卫（李白 12-02 裁定 Q3；PR #105 风险 1、2）：按在世人数分摊；成交那一刻复核，同户两人不能把同一份余粮卖两遍。
// 真实开局、真实家户；前提只经账本与要约正式入口造，死亡走 die()。期望按规则手算：边际天数 = 10 + 18 × 意志 ÷ 99，家户要留 = 在世成员每天涨的饱腹之和 × 天数。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { postOffer, cancelOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { maySell, sellSurplus } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { pantryOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, held } from '../support/alive1-world.mjs';
import { accountsOf, tradeRecords } from '../support/ledger-num.mjs';
import { standsUntil } from '../support/offer-window.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const OATS = 'res_oats';
const COIN = 'res_coin_civic';
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r));
const now = (g) => clockMinute(g.engine, g.state);

/** 开局，取一户至少三口、都在自己家的。 */
async function household(tag) {
  const root = testTempRoot(tag);
  ROOTS.push(root);
  const { g, who, residents } = await openWorld(root);
  const rows = rowsOf(g);
  const houses = new Map();
  for (const id of residents) if (rows[id].household) houses.set(rows[id].household, [...(houses.get(rows[id].household) ?? []), id]);
  const [house, members] = [...houses].sort().find(([, m]) => m.length >= 3 && m.every((id) => placeOf(g.engine, g.state, id) === rows[id].homePlace && rows[id].homePlace === rows[m[0]].homePlace));
  return { g, who, house, members: [...members].sort(), home: rows[members[0]].homePlace };
}

const satiety = (g, id) => needCourses(g.engine, g.state, id, now(g)).find((c) => c.row.id === 'bneed_satiety');
const pieceOf = (g, id) => Number(pieceRelief(g.engine, g.state, id, g.engine.vocab.families.resource.entries[OATS].item, satiety(g, id)));
/** 手算：x 眼里这些在世的人要留几件（未取整）。各人 awake 按各自的 r 归一，乘回他的 r（实物日耗）再除以 x 的 r。 */
function reserve(g, x, living) {
  const days = 10 + (18 * Math.min(99, dim(g.engine, g.state, 'person', x, 'attributes').value.attr_spirit)) / 99;
  return (living.reduce((s, m) => s + (Number(satiety(g, m).awake) * Number(satiety(g, m).r)) / Number(satiety(g, x).r), 0) * days) / pieceOf(g, x);
}

test('同户有人死亡：要留的粮按在世的人重算，可卖的件数随之变多', async () => {
  const { g, house, members } = await household('econ-margin-die-');
  const [x, , dead] = members;
  const stock = () => [house, ...members.filter((m) => g.state.terminated?.[m] === undefined)].reduce((s, h) => s + Number(held(g, h, OATS)), 0);
  const before = pantryOf(g.engine, g.state, x, now(g)).spare(OATS);
  assert.equal(Number(before), Math.floor(stock() - reserve(g, x, members)));
  ok(runTransaction(g.engine, g.state, (tx) => die(g.engine, g.state, dead, { cause: 'verb_death_status', source: null }, tx)));
  const living = members.filter((m) => m !== dead);
  const after = pantryOf(g.engine, g.state, x, now(g)).spare(OATS);
  assert.equal(Number(after), Math.floor(stock() - reserve(g, x, living)));
  assert.ok(after > before, `少一张嘴，可卖的更多：${before} → ${after}`);
});

test('同户两人各有一份余粮：一人挂着卖单未成交，另一人的卖方决策扣掉那一单，全户不卖穿安全边际', async () => {
  const { g, who, house, members, home } = await household('econ-margin-two-');
  const [a, b] = members;
  const need = [a, b].map((x) => reserve(g, x, members));
  // 每单 q 件，大于两人眼里要留量之差：两人单独看都卖得起一单，卖掉任一单后另一人就卖不起了。
  const q = Math.ceil(Math.abs(need[0] - need[1])) + 2;
  const total = Math.ceil(Math.max(...need)) + q;
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const h of [house, ...members]) {
      for (const acc of accountsOf(g.engine, g.state, h).filter((y) => y.resource === OATS && y.balance > 0)) post(g.engine, g.state, { legs: [{ account: acc.account, delta: -acc.balance }, { sink: 'sink_loss', resource: OATS, qty: acc.balance }], reason: 'verb_take' }, tx);
    }
    // 全户只剩 total 件：两人随身各 q 件，其余记在家户名下、放在家里（家户的货都带落点：归户、安顿、开局发放都是放在住处的一格；眼前看得见的才算数，收口三）。
    for (const [h, n] of [[a, q], [b, q], [house, total - 2 * q]]) {
      const account = openAccount(g.engine, g.state, h, { kind: OATS }, 'purpose_general', tx);
      post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: OATS, qty: n }, { account, delta: n }], reason: 'verb_grant' }, tx);
      if (h === house && n > 0) post(g.engine, g.state, { legs: [{ account, delta: -n }, { account, delta: n, lot: { splitFrom: account.slice(account.lastIndexOf('/') + 1), spot: dim(g.engine, g.state, 'person', a, 'pos').value } }], reason: 'verb_stow' }, tx);
    }
  }));
  assert.ok(total >= 2 * q, `前提：两人随身的粮不超过全户存量（${total} / ${q}）`);
  for (const x of [a, b]) assert.ok(pantryOf(g.engine, g.state, x, now(g)).spare(OATS) >= q, '前提：单独看两人都卖得起');
  if (placeOf(g.engine, g.state, who) !== home) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: home }] }));
  const account = (x, res) => accountsOf(g.engine, g.state, x).find((y) => y.resource === res && y.balance > 0)?.account;
  let ask;
  let bid;
  ok(runTransaction(g.engine, g.state, (tx) => {
    const wantTo = openAccount(g.engine, g.state, who, { kind: OATS }, 'purpose_general', tx);
    bid = postOffer(g.engine, g.state, { from: account(who, COIN), qty: 2, wantTo, wantQty: q, expiresAtMinute: standsUntil(g) }, tx);
    ask = postOffer(g.engine, g.state, { from: account(a, OATS), qty: q, wantTo: openAccount(g.engine, g.state, a, { kind: COIN }, 'purpose_general', tx), wantQty: 1, expiresAtMinute: standsUntil(g) }, tx);
  }));
  const may = () => maySell(g.engine, g.state, b, bid, new Map([[OATS, BigInt(-q)]]), needCourses(g.engine, g.state, b, now(g)), now(g));
  assert.equal(may(), false, '同户 a 挂着的那一单已占掉余量');
  assert.deepEqual(sellSurplus(g.engine, g.state, b, now(g), () => [account(b, OATS)], needCourses(g.engine, g.state, b, now(g))), []);
  assert.equal(tradeRecords(g.engine, g.state).length, 0);
  assert.equal(runTransaction(g.engine, g.state, (tx) => { cancelOffer(g.engine, g.state, { offer: ask.id, by: a }, tx); }).ok, true);
  assert.equal(may(), true, '对照：撤掉那一单 b 就卖得起');
  const left = [house, ...members].reduce((s, h) => s + Number(held(g, h, OATS)), 0) - q;
  assert.ok(left >= Math.min(...need), `卖一单后全户剩 ${left} 件，守得住 ${need}`);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('通用撮合原语不看卖方家里够不够吃：只核持有余额与同处', async () => {
  const { g, who, house, members, home } = await household('econ-margin-raw-');
  const [a, b] = members;
  const need = [a, b].map((x) => reserve(g, x, members));
  // 每单 q 件，大于两人眼里要留量之差：两人单独看都卖得起一单，卖掉任一单后另一人就卖不起了。
  const q = Math.ceil(Math.abs(need[0] - need[1])) + 2;
  const total = Math.ceil(Math.max(...need)) + q;
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const h of [house, ...members]) {
      for (const acc of accountsOf(g.engine, g.state, h).filter((y) => y.resource === OATS && y.balance > 0)) post(g.engine, g.state, { legs: [{ account: acc.account, delta: -acc.balance }, { sink: 'sink_loss', resource: OATS, qty: acc.balance }], reason: 'verb_take' }, tx);
    }
    // 全户只剩 total 件：两人随身各 q 件，其余记在家户名下、放在家里（家户的货都带落点：归户、安顿、开局发放都是放在住处的一格；眼前看得见的才算数，收口三）。
    for (const [h, n] of [[a, q], [b, q], [house, total - 2 * q]]) {
      const account = openAccount(g.engine, g.state, h, { kind: OATS }, 'purpose_general', tx);
      post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: OATS, qty: n }, { account, delta: n }], reason: 'verb_grant' }, tx);
      if (h === house && n > 0) post(g.engine, g.state, { legs: [{ account, delta: -n }, { account, delta: n, lot: { splitFrom: account.slice(account.lastIndexOf('/') + 1), spot: dim(g.engine, g.state, 'person', a, 'pos').value } }], reason: 'verb_stow' }, tx);
    }
  }));
  assert.ok(total >= 2 * q, `前提：两人随身的粮不超过全户存量（${total} / ${q}）`);
  for (const x of [a, b]) assert.ok(pantryOf(g.engine, g.state, x, now(g)).spare(OATS) >= q, '前提：单独看两人都卖得起');
  const offers = [];
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const x of [a, b]) {
      const from = accountsOf(g.engine, g.state, x).find((y) => y.resource === OATS && y.balance > 0).account;
      offers.push(postOffer(g.engine, g.state, { from, qty: q, wantTo: openAccount(g.engine, g.state, x, { kind: COIN }, 'purpose_general', tx), wantQty: 1, expiresAtMinute: standsUntil(g) }, tx).id);
    }
  }));
  if (placeOf(g.engine, g.state, who) !== home) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: home }] }));
  const coin = accountsOf(g.engine, g.state, who).find((y) => y.resource === COIN && y.balance >= 2).account;
  const had = held(g, who, OATS);
  for (const offer of offers) ok(g.submitProposal({ effects: [{ op: 'offer.accept', offer, from: coin }] }));
  assert.equal(held(g, who, OATS), had + 2 * q);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
