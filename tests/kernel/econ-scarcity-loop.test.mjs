// 同聚落真实余缺下的买卖闭环（李白 12-02 第二轮裁定）：真实开局、居民自己拿主意，不 mock、不改数值。
// 前提只经账本正式入口造（记损耗去处）：A 户粮照开局留着；B 户断粮（带开局自己的铜钱）；其余各户只留每人几天的口粮（不饿、也没有余粮）。
// 要看到：A 户的人从住处拿起余粮挑去市集 → 应 B 户的求购单 → 交割进事件日志 → 照亲历的成交价挂卖单 → 卖单再成交。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { accountsOf, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { tradeRecords } from '../../server-plugin/rules/economy/trade.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, held, townOf } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const OATS = 'res_oats';
const COIN = 'res_coin_civic';
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r));
const offers = (g) => [...(g.state.tradeOffers?.offers ?? []), ...(g.state.tradeOffers?.closed ?? [])];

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

test('余粮户挑粮上市应单，再照成交价挂卖单卖出；每笔交割都进事件日志，守恒', async () => {
  const { g, a, as, b, bs } = await scene('econ-loop-');
  assert.ok(bs.some((id) => held(g, id, COIN) > 0), '前提：缺粮户有人开局带着铜钱');
  const stored = held(g, a, OATS);
  /** 已成交、给的是燕麦的要约（卖单）。 */
  const sold = () => offers(g).filter((o) => o.status === 'filled' && o.give.resource === OATS);
  for (let t = 0; t < 5 * 1440 && sold().length === 0; t += 60) ok(g.advance(60));
  const trades = tradeRecords(g.engine, g.state);
  const [first] = trades;
  const [buyer, seller] = first.parties;
  assert.ok(bs.includes(buyer) && as.includes(seller), `首笔是缺粮户买、余粮户卖：${first.parties}`);
  assert.ok(held(g, a, OATS) < stored, '粮是从余粮户住处拿出来的');
  assert.ok(g.logBook.entries.some((e) => e.verb === 'verb_stow' && JSON.stringify(e.payload).includes(a)), '拿起存粮进了事件日志');
  const [ask] = sold();
  assert.ok(ask, '有照观察价挂出并成交的卖单');
  const seen = trades.find((r) => r.atMinute <= ask.createdAtMinute && r.place === ask.place && r.parties.includes(ask.maker)
    && r.legs.some((l) => l.resource === OATS && l.qty === ask.give.qty) && r.legs.some((l) => l.resource === COIN && l.qty === ask.want.qty));
  assert.ok(seen, `卖价照挂单人在此亲历的一笔：${JSON.stringify(ask)}`);
  // 账本事件核对：每笔成交的两腿各有一条交割事件在日志里。
  const reason = g.engine.docData.tableDocs.economyLedger.rows.find((r) => r.key === 'primitiveReason').value;
  // 交割事件 = 两个不同持有人之间的转移（同一持有人换批次的认领不算）。
  const legs = g.logBook.entries.filter((e) => e.verb === reason && new Set(e.payload.legs.map((l) => l.account.split('/')[0])).size > 1);
  assert.equal(legs.length, trades.length * 2, '成交一笔，日志里两条交割');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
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
