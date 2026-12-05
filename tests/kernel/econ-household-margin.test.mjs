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
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { pantryOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, held } from '../support/alive1-world.mjs';
import { accountsOf, tradeRecords } from '../support/ledger-num.mjs';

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
/** 手算：x 眼里这些在世的人要留几件（未取整）。 */
function reserve(g, x, living) {
  const days = 10 + (18 * Math.min(99, dim(g.engine, g.state, 'person', x, 'attributes').value.attr_spirit)) / 99;
  return (living.reduce((s, m) => s + Number(satiety(g, m).awake), 0) * days) / pieceOf(g, x);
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

test('同户两人同一分钟各卖一单：第二单成交时复核不过被拒，全户不卖穿安全边际', async () => {
  const { g, who, house, members, home } = await household('econ-margin-two-');
  const [a, b] = members;
  const need = [a, b].map((x) => reserve(g, x, members));
  // 每单 q 件，大于两人眼里要留量之差：两人单独看都卖得起一单，卖掉任一单后另一人就卖不起了。
  const q = Math.ceil(Math.abs(need[0] - need[1])) + 2;
  const total = Math.ceil(Math.max(...need)) + q;
  const offers = [];
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const h of [house, ...members]) {
      for (const acc of accountsOf(g.engine, g.state, h).filter((y) => y.resource === OATS && y.balance > 0)) post(g.engine, g.state, { legs: [{ account: acc.account, delta: -acc.balance }, { sink: 'sink_loss', resource: OATS, qty: acc.balance }], reason: 'verb_take' }, tx);
    }
    // 全户只剩 total 件：两人随身各 q 件，其余记在家户名下。
    for (const [h, n] of [[a, q], [b, q], [house, total - 2 * q]]) {
      const account = openAccount(g.engine, g.state, h, { kind: OATS }, 'purpose_general', tx);
      post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: OATS, qty: n }, { account, delta: n }], reason: 'verb_grant' }, tx);
    }
  }));
  assert.ok(total >= 2 * q, `前提：两人随身的粮不超过全户存量（${total} / ${q}）`);
  for (const x of [a, b]) assert.ok(pantryOf(g.engine, g.state, x, now(g)).spare(OATS) >= q, '前提：单独看两人都卖得起');
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const x of [a, b]) {
      const from = accountsOf(g.engine, g.state, x).find((y) => y.resource === OATS && y.balance > 0).account;
      const wantTo = accountsOf(g.engine, g.state, x).find((y) => y.resource === COIN)?.account ?? openAccount(g.engine, g.state, x, { kind: COIN }, 'purpose_general', tx);
      offers.push(postOffer(g.engine, g.state, { from, qty: q, wantTo, wantQty: 1 }, tx).id);
    }
  }));
  if (placeOf(g.engine, g.state, who) !== home) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: home }] }));
  const coin = accountsOf(g.engine, g.state, who).find((y) => y.resource === COIN && y.balance >= 2).account;
  const minute = now(g);
  const had = held(g, who, OATS);
  const take = (offer) => g.submitProposal({ effects: [{ op: 'offer.accept', offer, from: coin }] });
  ok(take(offers[0]));
  const second = take(offers[1]);
  assert.deepEqual([second.ok, second.code], [false, 'E-ACT-PRECONDITION']);
  assert.equal(now(g), minute, '两单在同一分钟');
  assert.equal(tradeRecords(g.engine, g.state).length, 1);
  assert.equal(held(g, who, OATS), had + q, '总共只卖出一单');
  const left = [house, ...members].reduce((s, h) => s + Number(held(g, h, OATS)), 0);
  assert.ok(left >= Math.min(...need), `全户剩 ${left} 件，守得住 ${need}`);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
