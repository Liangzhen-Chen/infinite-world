// 线 7 自由双边议价的存档复演（李白 12-10 裁定：bargain 6 只重写前提构造，复演断言一字不改）。
// 开局之后只走真实入口：选出身（g.act）、走到本聚落市集（submitProposal move）、挂求购单 / 还价（g.act）、推进（g.advance）；
// 不旁路调 runTransaction、不手工记账、不手工挂单。居民在推进中自然物化、上市、对接不下的单开口还价；化身再还一句。
// 然后 saveSlot → loadSlot → replay_apply，四条复演断言与原用例 6 相同。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { turnMinutes } from '../../server-plugin/rules/economy/offers.mjs';
import { marketOf, marketDay } from '../../server-plugin/rules/economy/surplus.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { STANDS } from '../support/offer-window.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const COIN = 'res_coin_civic';
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? String(v) : v)));
const offers = (g) => [...(g.state.tradeOffers?.offers ?? []), ...Object.values(g.state.tradeOffersClosed ?? {})].sort((a, b) => a.seq - b.seq);
const entry = (g, act) => g.menu(null).affordances.find((a) => a.act === act);
const now = (g) => clockMinute(g.engine, g.state);

test('6 存读档复演：真实入口造出的双边议价（居民开口还价、化身再还）之后存槽复演，saveDigest、要约账簿、成交与知情库逐字节一致', async () => {
  const dir = root('bargain-replay-');
  const g = await init(express.Router(), { saveRoot: dir });
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  ok(g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }));
  const avatar = controlledEntities(g.engine, g.state)[0];
  const zoneOf = (id) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', id, 'pos').value);
  const market = marketOf(g.engine, g.state, avatar);
  assert.ok(market, '前提：化身的落脚处有本聚落市集');
  if (zoneOf(avatar) !== market) ok(g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: market }] }));
  assert.equal(zoneOf(avatar), market, '前提：化身站在市集上');
  // 化身拿开局自带的铜钱，对集上常见的吃用货（燕麦、盐、口粮）各挂两张很便宜的求购单（1 枚换 10 件、1 枚换 1000 件）：卖家眼里一口价接不下，会开口还价。
  const coins = () => accountsOf(g.engine, g.state, avatar).filter((x) => x.resource === COIN).reduce((s, x) => s + x.balance, 0);
  assert.ok(coins() >= 1, '前提：化身开局带着铜钱');
  const post = entry(g, 'act_offer_post');
  assert.ok(post && post.slots.goods.includes(COIN), '前提：挂单菜单里有铜钱可出');
  for (const want of ['res_oats', 'res_salt', 'res_ration'].filter((r) => post.slots.want.includes(r))) {
    for (const wantQty of [10, 1000]) if (coins() >= 1) ok(g.act({ act: 'act_offer_post', targets: { goods: COIN, want }, numbers: { qty: 1, wantQty, minutes: STANDS } }));
  }
  assert.ok(offers(g).some((o) => o.maker === avatar && o.status === 'open'), '前提：化身挂出了求购单');
  // 推进到居民对化身开口还价（集日开集后居民上市；一口价接不下的单他们当面还价）。最晚推到第一个集日散场。
  const until = marketDay(g.engine, now(g)).next + 1440;
  const theirs = () => offers(g).find((o) => o.counterparty === avatar && o.replyTo !== null && o.status === 'open' && o.expiresAtMinute > now(g));
  // 还价只作数两句话的时长：开集前大步推到开集，开集后一分钟一步，免得跨过那句。
  while (theirs() === undefined && now(g) < until) {
    const day = marketDay(g.engine, now(g));
    ok(g.advance(day.open ? 1 : Math.max(1, day.next - now(g))));
  }
  const said = theirs();
  assert.ok(said, '前提：居民在推进中自然对化身开口还价（存在 replyTo 非空的还价）');
  // 等居民这句说完（听达）再还价：话没说完接不了、还不了（收口五，批文第 11 组）。
  ok(g.advance(turnMinutes(g.engine)));
  // 化身经菜单再还一句：出比对方要价少一枚的钱（至少 1 枚），要同样件数。
  const price = Math.max(1, Number(said.want.qty) - 1);
  ok(g.act({ act: 'act_offer_counter', targets: { offer: said.id, goods: said.want.resource }, numbers: { qty: Math.min(price, coins()), wantQty: Number(said.give.qty) } }));
  ok(g.advance(turnMinutes(g.engine) + 2));
  assert.ok(offers(g).some((o) => o.replyTo !== null) || g.state.tradeLog?.records?.some((r) => r.parties.includes(avatar)),
    '前提：保存前确有议价串的记录（还价仍在账簿，或已谈成进了成交记录）');
  const saved = saveSlot(g);
  const back = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(back.saveDigest, saved.saveDigest);
  assert.deepEqual(back.state.tradeOffers, g.state.tradeOffers);
  assert.equal(canonical(back.state.knowing ?? null), canonical(g.state.knowing ?? null));
  assert.equal(canonical(back.state), canonical(g.state));
});
