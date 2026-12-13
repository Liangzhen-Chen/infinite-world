// 居民应单做工 v1 单测：真实开局、真实居民经 act/mind.mjs#decide 拿主意，不 mock、不改数值。前提只经账本与要约正式入口造。
// 开局那一分钟居民一条需要都没感觉到（测试里先断言），所以 decide 走的是做工这一支。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { openAccount, parseAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { postOffer, cancelOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { perceivedAt8 } from '../../server-plugin/rules/status/urge.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { householdAccounts } from '../../server-plugin/rules/place/reach.mjs';
import { subjectRecordPaths, recordValues } from '../../server-plugin/rules/lifecycle/records.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, held, loseStaple, dead } from '../support/alive1-world.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { STANDS, standsUntil } from '../support/offer-window.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const COIN = 'res_coin_civic';
const OATS = 'res_oats';
const FLOUR = 'res_oat_flour';
const KITCHENS = ['bld_lq_kitchen', 'bld_sb_kitchen', 'bld_wt_kitchen', 'bld_yp_kitchen'];
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r));
// 接下的单存的是接单时看见的快照（收口五）：这里取其中的单号。
const jobOf = (g, id) => g.state.minds[id]?.job?.id;
const offerRow = (g, id) => [...g.state.tradeOffers.offers, ...Object.values(g.state.tradeOffersClosed ?? {})].find((o) => o.id === id);
const now = (g) => clockMinute(g.engine, g.state);
const think = (g, id) => decide(g.engine, g.state, id, now(g));
const felt = (g, id) => needCourses(g.engine, g.state, id, now(g)).filter((c) => c.s > 0n && c.s >= (perceivedAt8(g.engine, g.state, id, c.row) ?? 0n));
/** 灶房与其住处属同一统治组织（本聚落有灶房），且走得到。 */
const townAt = (g, place) => governorOf(g.engine, g.state, place)?.org;
const reachesKitchen = (g, id) => KITCHENS.some((k) => { if (townAt(g, k) !== townAt(g, rowsOf(g)[id].homePlace)) return false; try { walkMinutes(g.engine, g.state, id, k); return true; } catch { return false; } });

/** 开局，挑一个此刻没有感觉到任何需要、在自己家、家户有燕麦、走得到灶房的居民；化身走到他家，带着钱。 */
async function scene(tag, { grantCoin = true, raw = undefined } = {}) {
  const root = testTempRoot(tag);
  ROOTS.push(root);
  const { g, who, residents } = raw === undefined ? await openWorld(root) : openRaw(raw, root);
  const rows = rowsOf(g);
  const npc = residents.find((id) => {
    const home = rows[id].homePlace;
    return placeOf(g.engine, g.state, id) === home && felt(g, id).length === 0 && reachesKitchen(g, id)
      && householdAccounts(g.engine, g.state, id).some((a) => a.includes(OATS));
  });
  assert.ok(npc, '前提：有一个不饿不渴、在家、家里有燕麦、走得到灶房的居民');
  const home = rows[npc].homePlace;
  if (placeOf(g.engine, g.state, who) !== home) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: home }] }));
  let coin = '';
  if (grantCoin) ok(runTransaction(g.engine, g.state, (tx) => {
    coin = openAccount(g.engine, g.state, who, { kind: COIN }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: COIN, qty: 10 }, { account: coin, delta: 10 }], reason: 'verb_grant' }, tx);
  }));
  /** 化身经要约正式入口挂一张出钱收面粉的单（每张单必带期限，调用处显式给到期时刻）；返回要约号。 */
  const bid = (qty = 400, expiresAtMinute = null) => {
    ok(runTransaction(g.engine, g.state, (tx) => {
      const wantTo = accountsOf(g.engine, g.state, who).find((a) => a.resource === FLOUR)?.account ?? openAccount(g.engine, g.state, who, { kind: FLOUR }, 'purpose_general', tx);
      postOffer(g.engine, g.state, { from: coin, qty: 2, wantTo, wantQty: qty, expiresAtMinute }, tx);
    }));
    return g.state.tradeOffers.offers.at(-1).id;
  };
  return { g, who, npc, home, bid, root };
}
/** 同 openWorld，但世界数据取内存副本、先经 mutate 改过（造“没有工具”的世界）。 */
function openRaw(mutate, root) {
  const g = bootRaw(mutate, root);
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  return { g, who: g.menu(null).self.subject, residents: Object.keys(g.state.minds).sort() };
}
/** 一步步推进到 pred 成立。 */
function until(g, pred, limit = 3 * 1440, step = 10) {
  for (let t = 0; t < limit && !pred(); t += step) ok(g.advance(step));
  assert.ok(pred(), `推进 ${limit} 分钟仍未出现`);
}
const idle = (g, id) => g.state.activities?.[id]?.due === undefined;

test('玩家挂单收面粉：居民接单、拿燕麦去舂、走回交割；货款进本人账户，单清则忘', async () => {
  const { g, who, npc, bid } = await scene('npc-work-done-');
  const coins = held(g, npc, COIN);
  const offer = bid(400, standsUntil(g));
  think(g, npc);
  assert.equal(jobOf(g, npc), offer);
  assert.equal(idle(g, npc), false, '接单即开始第一步');
  until(g, () => offerRow(g, offer).status !== 'open');
  assert.equal(offerRow(g, offer).status, 'filled');
  assert.equal(held(g, who, FLOUR), 400);
  assert.ok(!dead(g, npc));
  assert.equal(held(g, npc, COIN), coins + 2, '货款进卖方个人账户');
  until(g, () => jobOf(g, npc) === undefined, 1440);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('接单中途存档，读档接着做完交割；两条线 saveDigest 一致', async () => {
  // 读档复演只认日志里的输入：这条的前提全走真实入口（菜单挂单、推进，居民自己拿主意），不直接写账、不替居民调 decide。
  const { g, who, root } = await scene('npc-work-save-', { grantCoin: false });
  const menu = g.menu(who).affordances.find((x) => x.act === 'act_offer_post');
  const money = accountsOf(g.engine, g.state, who).filter((a) => menu.slots.goods.includes(a.resource)).sort((a, b) => b.balance - a.balance)[0].resource;
  ok(g.act({ act: menu.act, slots: { goods: menu.slots.goods.indexOf(money), want: menu.slots.want.indexOf(FLOUR) }, numbers: { qty: 2, wantQty: 400, minutes: STANDS } }));
  const offer = g.state.tradeOffers.offers.at(-1).id;
  const worker = () => Object.keys(g.state.minds).find((id) => jobOf(g, id) === offer);
  until(g, () => worker() !== undefined);
  const npc = worker();
  assert.equal(offerRow(g, offer).status, 'open', '前提：做到一半');
  const saved = saveSlot(g, 0);
  const g2 = replay_apply(loadSlot(saved, { saveRoot: root }));
  assert.equal(g2.saveDigest, saved.saveDigest);
  assert.equal(jobOf(g2, npc), offer);
  // 推进请求本身进日志、算进 saveDigest，两条线须按同样的步子走。
  until({ advance: (m) => { ok(g2.advance(m)); return g.advance(m); } }, () => offerRow(g, offer).status === 'filled');
  assert.equal(offerRow(g2, offer).status, 'filled');
  assert.equal(saveSlot(g2, 1).saveDigest, saveSlot(g, 2).saveDigest);
});

test('中途撤单：下一次拿主意即忘掉这张单', async () => {
  const { g, who, npc, bid } = await scene('npc-work-cancel-');
  const offer = bid(400, standsUntil(g));
  think(g, npc);
  assert.equal(jobOf(g, npc), offer);
  ok(runTransaction(g.engine, g.state, (tx) => { cancelOffer(g.engine, g.state, { offer, by: who }, tx); }));
  until(g, () => jobOf(g, npc) === undefined, 1440);
  assert.equal(held(g, who, FLOUR), 0);
});

test('同一张单两个人都接了：先交割的拿到钱，另一个下一次拿主意即忘掉', async () => {
  const { g, who, npc, home, bid } = await scene('npc-work-taken-');
  const offer = bid(400, standsUntil(g));
  think(g, npc);
  const other = Object.keys(g.state.minds).sort().find((id) => {
    if (id === npc || placeOf(g.engine, g.state, id) !== home || felt(g, id).length > 0) return false;
    think(g, id);
    return jobOf(g, id) === offer;
  });
  assert.ok(other, '前提：同一户另有一人也接了这张单');
  assert.equal(jobOf(g, npc), offer);
  until(g, () => offerRow(g, offer).status === 'filled');
  until(g, () => jobOf(g, npc) === undefined && jobOf(g, other) === undefined, 1440);
  assert.equal(held(g, who, FLOUR), 400, '只交割一份');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('记忆随人终止清掉：minds.<人>.job 登记在终止即清的记录类', async () => {
  const { g, npc, bid } = await scene('npc-work-end-');
  bid(400, standsUntil(g));
  think(g, npc);
  const row = subjectRecordPaths(g.engine, g.state, npc).find((r) => r.pattern === 'minds.*.job');
  assert.ok(row, '前提：这个人此刻有接下的单');
  assert.equal(recordValues(g.engine)[row.recordClass].atTerminate, 'clear');
});

test('无单不做', async () => {
  const { g, npc } = await scene('npc-work-nobid-');
  think(g, npc);
  assert.equal(jobOf(g, npc), undefined);
  assert.equal(idle(g, npc), true);
});

test('缺料不做', async () => {
  const { g, npc, bid } = await scene('npc-work-nooats-');
  assert.ok(loseStaple(g, [npc, ...householdOf(g, npc)]) > 0);
  bid(400, standsUntil(g));
  think(g, npc);
  assert.equal(jobOf(g, npc), undefined);
});

test('缺工具不做：世界里没有一处配石臼、本人也没带', async () => {
  const { g, npc, bid } = await scene('npc-work-notool-', { raw: (raw) => { for (const row of Object.values(tableOfKind(raw, 'facility_type').rows)) delete row.tools; } });
  bid(400, standsUntil(g));
  think(g, npc);
  assert.equal(jobOf(g, npc), undefined);
});

test('要的量大到一次提案时长上限内做不出：不做', async () => {
  const { g, npc, bid } = await scene('npc-work-toomany-');
  bid(4000000, standsUntil(g));
  think(g, npc);
  assert.equal(jobOf(g, npc), undefined);
});

test('会挨饿不做：自家燕麦只够舂这一批', async () => {
  const { g, npc, bid } = await scene('npc-work-hungry-');
  const house = householdOf(g, npc);
  loseStaple(g, [npc, ...house]);
  ok(runTransaction(g.engine, g.state, (tx) => {
    const account = openAccount(g.engine, g.state, npc, { kind: OATS }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: OATS, qty: 2000 }, { account, delta: 2000 }], reason: 'verb_grant' }, tx);
  }));
  bid(400, standsUntil(g));
  think(g, npc);
  assert.equal(jobOf(g, npc), undefined);
});

test('单期不够不做；足够长的限期单照接', async () => {
  const short = await scene('npc-work-short-');
  // 一批的名义时长是 120 分钟，30 分钟的单子无论手艺都来不及。
  short.bid(400, now(short.g) + 30);
  think(short.g, short.npc);
  assert.equal(jobOf(short.g, short.npc), undefined);
  const long = await scene('npc-work-long-');
  const offer = long.bid(400, now(long.g) + 3 * 1440);
  think(long.g, long.npc);
  assert.equal(jobOf(long.g, long.npc), offer);
});

/** 本人家户的持有人 id。 */
function householdOf(g, npc) {
  return [...new Set(householdAccounts(g.engine, g.state, npc).map((a) => parseAccount(g.engine, a).holder))];
}

test('接了单的人死亡：minds.<人>.job 经真实终止清掉', async () => {
  const { g, npc, bid } = await scene('npc-work-die-');
  bid(400, standsUntil(g));
  think(g, npc);
  assert.ok(jobOf(g, npc), '前提：这个人此刻有接下的单');
  ok(runTransaction(g.engine, g.state, (tx) => die(g.engine, g.state, npc, { cause: 'verb_death_status', source: null }, tx)));
  assert.equal(jobOf(g, npc), undefined);
});
