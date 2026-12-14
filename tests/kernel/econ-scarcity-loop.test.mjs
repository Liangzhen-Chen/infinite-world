// 同聚落真实余缺下的买卖闭环（李白 12-02 第二轮裁定）：真实开局、居民自己拿主意，不 mock、不改数值。
// 前提只经账本正式入口造（记损耗去处）：A 户粮照开局留着；B 户断粮；其余各户只留每人几天的口粮（不饿、也没有余粮）。不发任何钱，用开局自带的铜钱。
// 化身、卖方、缺粮户三次去市集都经步行（walk 原语 / 菜单 act_walk）按步速走过去（市集无人常住，本聚落还没有打听市价的机制），到了之后看不看、买不买、卖不卖都是居民自己拿主意。
// 要看到：A 户的人见到求购 → 回家拿余粮 → 回市集应单 → 照成交价挂卖单 → B 户缺粮的人路过时自己买走 → 交割进事件日志。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { marketOf, pantryOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, held, townOf, dead } from '../support/alive1-world.mjs';
import { accountsOf, tradeRecords } from '../support/ledger-num.mjs';
import { STANDS } from '../support/offer-window.mjs';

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
    }));
  return { g, a, as, b, bs };
}

const idle = (g, id) => g.state.activities?.[id]?.due === undefined;
/** 路过：让这位居民经步行原语（与玩家、居民同一条，按步速到了才换位置）走到 place；到达后他自己拿主意。 */
const walkTo = (g, id, place) => ok(startActivity(g.engine, g.state, { actor: id, effects: [{ op: 'walk', actor: id, place }] }, id));

test('没见过市集有人要：余粮户不空跑市集', async () => {
  const { g, a, as } = await scene('econ-nosight-');
  ok(g.advance(2 * 1440));
  // 见闻与扑空在主观知情库 knowing.<本人>（李白 12-07 线 6 迁入）：市集上没见过有人求购（市集的 market 面 bids），没记扑空（stall 面）。
  const seenAt = (id) => g.state.knowing?.[id]?.[marketOf(g.engine, g.state, id)] ?? {};
  assert.ok(as.every((id) => seenAt(id).stall === undefined && Object.keys(seenAt(id).market?.v?.bids ?? {}).length === 0), '没有见闻（市集上的求购），也没有扑空');
  assert.deepEqual(as.map((id) => held(g, id, OATS)), as.map(() => 0), '家里的粮没人挑出门');
  assert.ok(held(g, a, OATS) > 0);
});

test('亲见求购 → 回家取余粮 → 赶市应单 → 照成交价挂卖单 → 缺粮户的人路过自己买走；交割进事件日志，守恒', async (t) => {
  const { g, a, as, bs } = await scene('econ-loop-');
  const who = g.menu(null).self.subject;
  const market = marketOf(g.engine, g.state, as[0]);
  assert.ok(market, '前提：本聚落有市集');
  const open = () => g.state.tradeOffers?.offers ?? [];
  const find = (id) => offers(g).find((o) => o.id === id);
  // 缺粮户自己回家找过吃的、扑了空（记得家里没有了），又挂出了求购单：确实缺粮、手上有开局的铜钱。
  const home = rowsOf(g)[bs[0]].homePlace;
  const hungry = () => open().find((o) => bs.includes(o.maker) && o.give.resource === COIN && g.state.knowing?.[o.maker]?.[home]?.tries?.v?.bneed_satiety?.stuck !== undefined)?.maker;
  for (let m = 0; m < 3 * 1440 && hungry() === undefined; m += 10) ok(g.advance(10));
  const buyer = hungry();
  assert.ok(buyer, '前提：缺粮户有人扑过空、挂着求购单');
  const purse = held(g, buyer, COIN);
  assert.equal(purse, 15, '只有开局发的集镇成人铜钱');
  // 买方出价随饥饿递进（trade-mind.mjs#bidTotal）：一铜换整户用量时，要饿到严重度 ≥ 0.8（> 0.75）才出得起卖单这个价；世界时钟自然推进到那一步，不改任何内部状态。
  const hunger = () => needCourses(g.engine, g.state, buyer, clockMinute(g.engine, g.state)).find((c) => c.row.id === 'bneed_satiety').s;
  const sellerFree = () => as.some((id) => idle(g, id) && pantryOf(g.engine, g.state, id, clockMinute(g.engine, g.state)).spare(OATS) >= 2000);
  for (let m = 0; m < 3 * 1440 && (hunger() < 80000000n || !sellerFree()); m += 10) ok(g.advance(10));
  assert.ok(hunger() >= 80000000n && !dead(g, buyer), `前提：缺粮户自然饿到 ≥ 0.8 且还活着（${hunger()}）`);
  // 化身在市集挂单收两件燕麦。
  // 化身经菜单的步行动作走过去：耗时按步速，时钟照走。
  const walk = g.menu(who).affordances.find((x) => x.act === 'act_walk');
  const setOut = clockMinute(g.engine, g.state);
  ok(g.act({ act: walk.act, slots: { place: walk.slots.place.indexOf(market) } }));
  assert.equal(placeOf(g.engine, g.state, who), market);
  assert.ok(clockMinute(g.engine, g.state) > setOut, '步行花了时间');
  const coin = accountsOf(g.engine, g.state, who).find((x) => x.resource === COIN && x.balance > 0).account;
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: coin, qty: 2, wantResource: OATS, wantQty: 1000, minutes: STANDS }] }));
  const bid = open().at(-1).id;
  const stored = held(g, a, OATS);
  const seller = as.find((id) => idle(g, id) && pantryOf(g.engine, g.state, id, clockMinute(g.engine, g.state)).spare(OATS) >= 2000);
  assert.ok(seller, '前提：余粮户里有闲着、余粮够两回的人');
  const sellerOut = clockMinute(g.engine, g.state);
  walkTo(g, seller, market);
  for (let m = 0; m < 1440 && placeOf(g.engine, g.state, seller) !== market; m += 1) ok(g.advance(1));
  assert.equal(placeOf(g.engine, g.state, seller), market, '走到了市集');
  assert.ok(clockMinute(g.engine, g.state) > sellerOut, '走路赶市花了时间');
  const asks = () => open().find((o) => o.maker === seller && o.give.resource === OATS);
  for (let m = 0; m < 1440 && asks() === undefined; m += 1) ok(g.advance(1));
  assert.equal(find(bid).status, 'filled', '回家取粮、赶回市集应单');
  assert.ok(g.logBook.entries.some((e) => e.verb === 'verb_stow' && JSON.stringify(e.payload).includes(a)), '拿起家里存粮进了事件日志');
  assert.ok(held(g, a, OATS) < stored);
  assert.deepEqual(tradeRecords(g.engine, g.state)[0].parties, [who, seller]);
  assert.ok(Object.keys(g.state.knowing?.[seller]?.[market]?.market?.v?.bids ?? {}).length > 0, '卖方记得市集有人求购（知情库 market 面）');
  const ask = asks();
  assert.ok(ask, '照观察价挂了卖单');
  assert.deepEqual([ask.give.resource, Number(ask.give.qty), ask.want.resource, Number(ask.want.qty), ask.place], [OATS, 1000, COIN, 2, market], '价照亲历的那一笔');
  // 卖单挂着的时候，那位缺粮的人走过市集——只这一个触发动作，买不买由他自己。
  for (let m = 0; m < 600 && !idle(g, buyer); m += 1) ok(g.advance(1));
  assert.equal(find(ask.id).status, 'open', '前提：卖单还开着');
  const buyerOut = clockMinute(g.engine, g.state);
  walkTo(g, buyer, market);
  for (let m = 0; m < 1440 && placeOf(g.engine, g.state, buyer) !== market; m += 1) ok(g.advance(1));
  assert.equal(placeOf(g.engine, g.state, buyer), market, '走到了市集');
  assert.ok(clockMinute(g.engine, g.state) > buyerOut, '走路赶市花了时间');
  for (let m = 0; m < 600 && find(ask.id).status === 'open'; m += 1) ok(g.advance(1));
  assert.equal(find(ask.id).status, 'filled', JSON.stringify(find(ask.id)));
  const second = tradeRecords(g.engine, g.state).at(-1);
  assert.deepEqual([second.parties, second.legs.map((l) => [l.resource, l.qty])], [[seller, buyer], [[OATS, 1000], [COIN, 2]]], '成交双方就是挂单的卖方与这位缺粮户');
  assert.equal(held(g, buyer, COIN), purse - 2);
  const reason = g.engine.docData.tableDocs.economyLedger.rows.find((r) => r.key === 'primitiveReason').value;
  // 两笔成交各两条交割事件（两个不同持有人之间的转移；同一持有人换批次的认领不算）。
  const legs = g.logBook.entries.filter((e) => e.verb === reason && new Set(e.payload.legs.map((l) => l.account.split('/')[0])).size > 1);
  assert.equal(legs.filter((e) => e.payload.legs.some((l) => l.account.startsWith(`${buyer}/`))).length, 2, '第二笔的两腿进了事件日志');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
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
