// PR #127 退修 1（白居易）：买单路径的 deliverable 过滤、decide 买成后从头再想的循环（E3）、没有常住处的人跳过回家分支（E2）。
// 真实开局与正式写者造前提（身体亏空、账本入账、move 走位、挂单），不 mock；E2 的无家者用数据副本给来历模板行加家户（模板本来就没有 homePlace）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { useReportSink } from '../../server-plugin/kernel/errors.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { buyFromAsks } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { whereOf } from '../../server-plugin/rules/economy/trade.mjs';
import { householdOf, marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf } from '../support/alive1-world.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { ASPECT, VIA, learn, witness } from '../../server-plugin/rules/social/knowing.mjs';
import { knownSupplies } from '../../server-plugin/rules/social/observer.mjs';
import { accountsOf, tradeRecords } from '../support/ledger-num.mjs';
import { standsUntil } from '../support/offer-window.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const tmp = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
const COIN = 'res_coin_civic';
const SALT = 'res_salt';
const now = (g) => clockMinute(g.engine, g.state);
const tx = (g, f) => { let out; const r = runTransaction(g.engine, g.state, (t) => { out = f(t); }); assert.equal(r.ok, true, JSON.stringify(r.code)); return out; };
const grant = (g, who, resource, qty) => tx(g, (t) => {
  const account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', t);
  post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  return account;
});
const move = (g, who, place) => { if (whereOf(g.engine, g.state, who)?.[0] !== place) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: who, to: place }] }).ok, true); };

/**
 * 市集上缺盐的买主（只有本人感觉到盐缺、全户没盐、身上 1 枚铜钱、记得的地方对盐都扑过空）与一个挂着「盐换 1 铜」的外户卖主。
 */
async function saltMarket(tag) {
  const { g, residents } = await openWorld(tmp(tag));
  const rows = rowsOf(g);
  const id = residents.find((r) => townOf(g, r) === 'org_town_bs' && householdOf(g.engine, g.state, r).members.length >= 3 && marketOf(g.engine, g.state, r) !== null
    && rows[r].homePlace !== marketOf(g.engine, g.state, r) && g.state.activities?.[r] === undefined);
  const { house, members } = householdOf(g.engine, g.state, id);
  const market = marketOf(g.engine, g.state, id);
  tx(g, (t) => {
    for (const holder of [house, ...members]) {
      for (const a of accountsOf(g.engine, g.state, holder).filter((x) => x.balance > 0 && (x.resource === SALT || x.resource === COIN))) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: a.resource, qty: a.balance }], reason: 'verb_take' }, t);
    }
  });
  grant(g, id, COIN, 1);
  tx(g, (t) => {
    for (const m of members) {
      for (const status of ['status_hungry', 'status_starving', 'status_thirsty', 'status_sleepy', 'status_salt_deficit']) {
        if (g.state.statuses?.[m]?.[status] === undefined) addStatus(g.engine, g.state, m, status, status, t, now(g));
        setSeverity(g.engine, g.state, m, status, BigInt(m === id && status === 'status_salt_deficit' ? 80000000 : 0), t);
      }
    }
  });
  // 记得的成败在主观知情库 knowing.<本人>.<地点>.tries（李白 12-07 线 6 迁入）。
  tx(g, (t) => {
    for (const [place, facts] of Object.entries(g.state.knowing?.[id] ?? {})) {
      const v = facts.tries?.v;
      if (v?.bneed_salt !== undefined) learn(g.engine, g.state, id, place, ASPECT.tries, { v: { ...v, bneed_salt: { ...v.bneed_salt, lost: 1, stuck: 2 } }, at: now(g), got: now(g), via: VIA.did, n: 0 }, t);
    }
  });
  move(g, id, market);
  const seller = residents.find((r) => r !== id && !members.includes(r) && townOf(g, r) === 'org_town_bs' && g.state.activities?.[r] === undefined);
  move(g, seller, market);
  const salt = grant(g, seller, SALT, 500);
  tx(g, (t) => postOffer(g.engine, g.state, { from: salt, qty: 500, wantTo: openAccount(g.engine, g.state, seller, { kind: COIN }, 'purpose_general', t), wantQty: 1, expiresAtMinute: standsUntil(g) }, t));
  assert.equal(tradeRecords(g.engine, g.state).length, 0, '前提：还没有成交');
  const home = rows[id].homePlace;
  const unmet = () => needCourses(g.engine, g.state, id, now(g)).filter((c) => c.row.id === 'bneed_salt');
  const buy = () => {
    const codes = [];
    const prev = useReportSink((rec) => codes.push(rec.code));
    try { return { bought: buyFromAsks(g.engine, g.state, id, now(g), unmet(), needCourses(g.engine, g.state, id, now(g)), knownSupplies(g.engine, g.state, id, now(g)), []), codes }; } finally { useReportSink(prev); }
  };
  return { g, id, seller, market, home, buy };
}

test('买单路径：卖主在场、不在途时买下（对照）；卖主在途时不去应，没有回滚报错', async () => {
  const ok = await saltMarket('dealable-buy-ok-');
  assert.deepEqual(ok.buy(), { bought: true, codes: [] });
  const walking = await saltMarket('dealable-buy-walk-');
  const there = ['loc_bs', 'bld_bs_potter'].find((p) => p !== walking.market);
  assert.equal(startActivity(walking.g.engine, walking.g.state, { actor: walking.seller, effects: [{ op: 'walk', actor: walking.seller, place: there }] }, walking.seller).ok, true);
  assert.deepEqual(walking.buy(), { bought: false, codes: [] }, '在途的卖主：不应单、没有 E-ACT-PRECONDITION');
  assert.equal(tradeRecords(walking.g.engine, walking.g.state).length, 0);
});

test('买成后从头再想（循环）：同一次拿主意里买下盐、接着就吃上', async () => {
  const { g, id } = await saltMarket('mind-loop-');
  assert.equal(accountsOf(g.engine, g.state, id).filter((x) => x.resource === SALT && x.balance > 0).length, 0, '前提：身上没盐，吃上只能是买到之后');
  decide(g.engine, g.state, id, now(g));
  assert.equal(tradeRecords(g.engine, g.state).length, 1, '买成一单');
  assert.deepEqual(g.state.activities?.[id]?.effects?.map((e) => [e.op, e.account?.includes(`/${SALT}/`)]), [['ingest', true]], '买成后这一次拿主意接着想：把刚到手的盐吃上');
});

/** 数据副本开一局没有常住处、但有家户的化身（来历模板行本来就没有 homePlace，副本里给它们挂一个家户）。 */
function homeless(tag) {
  const g = bootRaw((raw) => {
    for (const row of Object.values(tableOfKind(raw, 'person').rows)) if (typeof row.origin === 'string' && row.homePlace === undefined) row.household = 'org_house_bs_001';
  }, tmp(tag));
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  const who = g.menu(null).self.subject;
  assert.equal(dimOrNull(g.engine, g.state, 'person', who, 'homePlace'), null, '前提：这人没有常住处');
  assert.equal(householdOf(g.engine, g.state, who).house, 'org_house_bs_001', '前提：有家户');
  return { g, who };
}

test('没有常住处的人拿主意不崩，也不回家（数据副本：来历模板行带家户、没有 homePlace）', async () => {
  const { g, who } = homeless('mind-homeless-');
  grant(g, who, SALT, 5);
  // 人不在落脚处（在落脚处即视作到家），身上有该归户的货：回家分支要读常住处。
  move(g, who, 'loc_bs');
  assert.doesNotThrow(() => decide(g.engine, g.state, who, now(g)));
  assert.equal(g.state.activities?.[who]?.effects?.some((e) => e.op === 'walk') ?? false, false, '没处可回，不走');
});

test('没有常住处的人挑余粮上市（第二处回家分支）：没处可回去取，就地把放着的货拿起来', async () => {
  const { g, who } = homeless('mind-homeless-sell-');
  const here = placeOf(g.engine, g.state, who);
  const market = marketOf(g.engine, g.state, who);
  assert.ok(market !== null && market !== here, '前提：本地有市集、人不在市集上');
  // 手上一大批燕麦就地放下（远超全户安全边际，是余粮）；记着市集有人收，这才会挑去。
  const oats = grant(g, who, 'res_oats', 400000);
  assert.equal(g.submitProposal({ effects: [{ op: 'stow', actor: who, account: oats, qty: 400000, direction: 'stowdir_put' }] }).ok, true);
  // 记着市集有人收（知情库 market 面，亲见）。
  tx(g, (t) => witness(g.engine, g.state, who, market, ASPECT.market, { bids: { res_oats: '1' }, asks: {} }, now(g), VIA.saw, false, t));
  assert.doesNotThrow(() => decide(g.engine, g.state, who, now(g)));
  const effects = g.state.activities?.[who]?.effects;
  assert.deepEqual(effects?.map((e) => [e.op, e.direction]).slice(0, 1), [['stow', 'stowdir_pick']], `应就地拿起放着的货去卖，实际 ${JSON.stringify(effects)}`);
});
