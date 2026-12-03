// 同聚落真实余缺下的买卖闭环（李白 12-02 第二轮裁定）：真实开局、居民自己拿主意，不 mock、不改数值。
// 前提只经账本正式入口造（记损耗去处）：A 户粮照开局留着；B 户断粮（带开局自己的铜钱）；其余各户只留每人几天的口粮（不饿、也没有余粮）。
// 要看到：A 户的人从住处拿起余粮挑去市集 → 应 B 户的求购单 → 交割进事件日志 → 照亲历的成交价挂卖单 → 卖单再成交。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { accountsOf, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { marketOf, pantryOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { placeSubject } from '../../server-plugin/rules/travel/position.mjs';
import { tradeRecords } from '../../server-plugin/rules/economy/trade.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, held, townOf } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const OATS = 'res_oats';
const COIN = 'res_coin_civic';
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r));
const offers = (g) => [...(g.state.tradeOffers?.offers ?? []), ...Object.values(g.state.tradeOffersClosed ?? {})];

async function scene(tag) {
  const root = testTempRoot(tag);
  ROOTS.push(root);
  const { g, residents } = await openWorld(root);
  const rows = rowsOf(g);
  const houses = new Map();
  for (const id of residents) if (rows[id].household) houses.set(rows[id].household, [...(houses.get(rows[id].household) ?? []), id]);
  const [[a, as], [b, bs]] = [...houses].filter(([, m]) => m.length >= 3 && townOf(g, m[0]) === 'org_town_bs').sort();
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const h of new Set([...residents, ...houses.keys()])) {
      if (h === a || as.includes(h)) continue;
      let keep = h === b || bs.includes(h) ? 0 : 8 * (houses.get(h)?.length ?? 1);
      for (const x of accountsOf(g.engine, g.state, h).filter((y) => y.resource === OATS && y.balance > 0)) {
        const gone = x.balance - Math.min(x.balance, keep);
        keep -= x.balance - gone;
        if (gone > 0) post(g.engine, g.state, { legs: [{ account: x.account, delta: -gone }, { sink: 'sink_loss', resource: OATS, qty: gone }], reason: 'verb_take' }, tx);
      }
    }
    // 缺粮户各人再经开局来源领 60 枚（第 0 日）：开局自带的钱只够买一两回，买不到第二轮。
    for (const id of bs) {
      const account = openAccount(g.engine, g.state, id, { kind: COIN }, 'purpose_general', tx);
      post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: COIN, qty: 60 }, { account, delta: 60 }], reason: 'verb_grant' }, tx);
    }
  }));
  return { g, a, as, b, bs };
}

/** 路过：经位置写者把这位居民落到 place，再由他自己拿主意。 */
function passBy(g, id, place) {
  ok(runTransaction(g.engine, g.state, (tx) => placeSubject(g.engine, g.state, id, { place }, null, null, tx)));
  decide(g.engine, g.state, id, clockMinute(g.engine, g.state));
}
const idle = (g, id) => g.state.activities?.[id]?.due === undefined;

test('没见过市集有人要：余粮户不空跑市集', async () => {
  const { g, a, as } = await scene('econ-nosight-');
  ok(g.advance(2 * 1440));
  assert.ok(as.every((id) => g.state.minds[id].demand === undefined && g.state.minds[id].stall === undefined), '没有见闻，也没有扑空');
  assert.deepEqual(as.map((id) => held(g, id, OATS)), as.map(() => 0), '家里的粮没人挑出门');
  assert.ok(held(g, a, OATS) > 0);
});

test('亲见求购 → 回家取余粮 → 赶市应单 → 照成交价挂卖单 → 缺粮户的人见了买走；交割进事件日志，守恒', async (t) => {
  const { g, a, as, bs } = await scene('econ-loop-');
  assert.ok(bs.some((id) => held(g, id, COIN) > 0), '前提：缺粮户有人带着铜钱');
  const who = g.menu(null).self.subject;
  const rows = rowsOf(g);
  const market = marketOf(g.engine, g.state, as[0]);
  assert.ok(market, '前提：本聚落有市集');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: market }] }));
  const coin = accountsOf(g.engine, g.state, who).find((x) => x.resource === COIN && x.balance > 0).account;
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: coin, qty: 6, wantResource: OATS, wantQty: 2 }] }));
  const bid = offers(g).at(-1).id;
  const stored = held(g, a, OATS);
  const seller = as.find((id) => idle(g, id) && rows[id].homePlace === rows[as[0]].homePlace && pantryOf(g.engine, g.state, id, clockMinute(g.engine, g.state)).spare(OATS) >= 4);
  assert.ok(seller, '前提：余粮户里有闲着、余粮够两回的人');
  passBy(g, seller, market);
  assert.equal(g.state.minds[seller].demand, market, '亲眼见到有人求购');
  const find = (id) => offers(g).find((o) => o.id === id);
  for (let t = 0; t < 1440 && find(bid).status !== 'filled'; t += 5) ok(g.advance(5));
  assert.equal(find(bid).status, 'filled', '回家取粮、赶回市集应单');
  assert.ok(g.logBook.entries.some((e) => e.verb === 'verb_stow' && JSON.stringify(e.payload).includes(a)), '拿起家里存粮进了事件日志');
  assert.ok(held(g, a, OATS) < stored);
  const [first] = tradeRecords(g.engine, g.state);
  assert.deepEqual(first.parties, [who, seller]);
  for (let t = 0; t < 600 && !offers(g).some((o) => o.maker === seller && o.status === 'open'); t += 1) ok(g.advance(1));
  const ask = offers(g).find((o) => o.maker === seller && o.status === 'open');
  assert.ok(ask, '照观察价挂了卖单');
  assert.deepEqual([ask.give.resource, ask.give.qty, ask.want.resource, ask.want.qty, ask.place], [OATS, 2, COIN, 6, market], '价照亲历的那一笔');
  // 缺粮户的人路过看见卖单；饿到要买时买走。
  for (let t = 0; t < 2 * 1440 && find(ask.id)?.status !== 'filled' && !tradeRecords(g.engine, g.state).some((r) => bs.includes(r.parties[0])); t += 30) {
    for (const id of bs) if (idle(g, id) && g.state.terminated?.[id] === undefined) passBy(g, id, market);
    ok(g.advance(30));
  }
  const second = tradeRecords(g.engine, g.state).find((r) => bs.includes(r.parties[0]));
  assert.ok(second, `缺粮户的人买到了：${JSON.stringify(offers(g).filter((o) => o.maker === seller))}`);
  const reason = g.engine.docData.tableDocs.economyLedger.rows.find((r) => r.key === 'primitiveReason').value;
  // 交割事件 = 两个不同持有人之间的转移（同一持有人换批次的认领不算）。
  const legs = g.logBook.entries.filter((e) => e.verb === reason && new Set(e.payload.legs.map((l) => l.account.split('/')[0])).size > 1);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  assert.ok(legs.length >= 1, '交割进了事件日志');
  t.diagnostic(`成交 ${tradeRecords(g.engine, g.state).length} 笔：${tradeRecords(g.engine, g.state).map((r) => r.parties.join('<-')).join('、')}`);
});

test('挂单人死亡：未结要约随终止撤销、记忆清掉，之后照常推进', async () => {
  const { g } = await scene('econ-die-');
  const open = () => g.state.tradeOffers?.offers ?? [];
  for (let t = 0; t < 3 * 1440 && open().length === 0; t += 1) ok(g.advance(1));
  const [o] = open();
  assert.ok(o, '前提：有一张未结的单');
  ok(runTransaction(g.engine, g.state, (tx) => die(g.engine, g.state, o.maker, { cause: 'verb_death_status', source: null }, tx)));
  assert.equal(offers(g).find((x) => x.id === o.id).status, 'cancelled');
  assert.equal(open().filter((x) => x.maker === o.maker).length, 0);
  assert.deepEqual(Object.values(g.state.minds[o.maker] ?? {}), []);
  ok(g.advance(1440));
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
