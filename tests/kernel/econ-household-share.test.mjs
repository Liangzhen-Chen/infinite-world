// 到家归户、买完回家、同户代买（李白 12-04 裁定）。真实开局与正式写者造前提：身体亏空、手上的货经事务入账，人经 move 原语走位。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { lotSpot, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { householdOf, marketOf, meetAtHome } from '../../server-plugin/rules/economy/surplus.mjs';
import { ASPECT, VIA, learn } from '../../server-plugin/rules/social/knowing.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf, saltCushion } from '../support/alive1-world.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return openWorld(root); };
const now = (g) => clockMinute(g.engine, g.state);
const tx = (g, f) => { const r = runTransaction(g.engine, g.state, f); assert.equal(r.ok, true, JSON.stringify(r.code)); };
const of = (g, who, resource) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === resource && a.balance > 0);
const sum = (xs) => xs.reduce((n, a) => n + a.balance, 0);
const coins = (g, id) => accountsOf(g.engine, g.state, id).filter((a) => a.resource.startsWith('res_coin')).reduce((n, a) => n + a.balance, 0);
const grant = (g, who, resource, qty) => tx(g, (t) => {
  const account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', t);
  post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
});
/** 全户这种货记入损耗去处。 */
const lose = (g, id, resource) => tx(g, (t) => {
  const { house, members } = householdOf(g.engine, g.state, id);
  for (const holder of [house, ...members]) for (const a of of(g, holder, resource)) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource, qty: a.balance }], reason: 'verb_take' }, t);
});
/** 身体各条亏空清零，value 里给的照设。 */
const body = (g, id, value = {}) => tx(g, (t) => {
  for (const status of ['status_hungry', 'status_starving', 'status_thirsty', 'status_sleepy', 'status_salt_deficit']) {
    if (g.state.statuses?.[id]?.[status] === undefined) addStatus(g.engine, g.state, id, status, status, t, now(g));
    setSeverity(g.engine, g.state, id, status, BigInt(Math.round((value[status] ?? 0) * 1e8)), t);
  }
});
const move = (g, who, place) => assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: who, to: place }] }).ok, true);
const homeOf = (g, id) => rowsOf(g)[id].homePlace;
/** 有家户、有钱、住处与市集不是一处的镇上居民。 */
const payerOf = (g, residents, accept = (/** @type {string} */ id) => id !== '') => residents.find((id) => townOf(g, id) === 'org_town_bs' && householdOf(g.engine, g.state, id).house !== null
  && coins(g, id) > 0 && marketOf(g.engine, g.state, id) !== null && homeOf(g, id) !== marketOf(g.engine, g.state, id) && g.state.activities?.[id] === undefined && accept(id));

test('归户按缺口：身上盐比全户安全边际多，只把要留的富余留在身上，其余转给家户放在家里', async () => {
  const { g, residents } = await open('share-keep-');
  const id = payerOf(g, residents, (r) => placeOf(g.engine, g.state, r) === homeOf(g, r));
  const { house } = householdOf(g.engine, g.state, id);
  lose(g, id, 'res_salt');
  body(g, id);
  const need = saltCushion(g, id);
  grant(g, id, 'res_salt', need * 3);
  decide(g.engine, g.state, id, now(g));
  // 归户走与玩家存放同一个耗时的 stow 原语（李白 12-13 R3 批）：拿主意那一刻只是开始放，盐还没落户；做到这件事到期才落在家里。
  const putting = g.state.activities?.[id]?.effects ?? [];
  assert.ok(putting.length > 1 && putting.at(-1).op === 'time' && putting.slice(0, -1).every((e) => e.op === 'stow' && e.to === house), `前提：手上是一条条记到家户名下的 stow 加工夫（${JSON.stringify(putting)}）`);
  assert.equal(sum(of(g, house, 'res_salt')), 0, '前提：工夫没花完，盐还没落户');
  assert.equal(g.advance(g.state.activities[id].due - now(g)).ok, true);
  const home = of(g, house, 'res_salt');
  assert.ok(Math.abs(sum(home) - need) <= 1, `归户 ${sum(home)}，全户要留 ${need}`);
  assert.ok(home.every((a) => lotSpot(g.engine, g.state, a.account) !== null), '放在家里');
  assert.equal(sum(of(g, id, 'res_salt')) + sum(home), need * 3);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('买完回家：带着全户急需的盐在市集、没别的事，走回住处', async () => {
  const { g, residents } = await open('share-home-');
  const id = payerOf(g, residents);
  const market = marketOf(g.engine, g.state, id);
  move(g, id, market);
  for (const m of householdOf(g.engine, g.state, id).members) body(g, m);
  lose(g, id, 'res_salt');
  grant(g, id, 'res_salt', 5);
  decide(g.engine, g.state, id, now(g));
  assert.deepEqual(g.state.activities?.[id]?.effects, [{ op: 'walk', actor: id, place: homeOf(g, id) }]);
});

test('同户代买：没钱的家里人缺盐、全户没盐，有钱的人自己不缺也在市集挂求购单；没钱的人不缺就不挂', async () => {
  for (const deficit of [0.8, 0]) {
    const { g, residents } = await open(`share-proxy-${deficit === 0 ? 'none' : 'lack'}-`);
    const broke = (id) => householdOf(g.engine, g.state, id).members.find((m) => m !== id && coins(g, m) === 0);
    const id = payerOf(g, residents, (r) => broke(r) !== undefined);
    const kin = broke(id);
    for (const m of householdOf(g.engine, g.state, id).members) body(g, m);
    lose(g, id, 'res_salt');
    const bids = () => (g.state.tradeOffers?.offers ?? []).filter((o) => o.maker === id && o.status === 'open' && o.want.resource === 'res_salt');
    // 主观知情（G-08，李白 12-07 线 6 裁定 4）：在家碰面看见家里没盐了、家里人那时还不缺；出门之后家里人才缺盐，本人不知道，不替家人买。
    move(g, id, homeOf(g, id));
    assert.equal(placeOf(g.engine, g.state, kin), homeOf(g, id), '前提：家里人在家');
    tx(g, (t) => meetAtHome(g.engine, g.state, id, now(g), true, t));
    body(g, kin, { status_salt_deficit: deficit });
    move(g, id, marketOf(g.engine, g.state, id));
    decide(g.engine, g.state, id, now(g));
    assert.equal(bids().length, 0, `没碰面不知道家里人缺盐：${JSON.stringify(bids())}`);
    // 回家与家里人碰面（出门前互相说了近况），再去市集。
    move(g, id, homeOf(g, id));
    assert.equal(placeOf(g.engine, g.state, kin), homeOf(g, id), '前提：家里人在家');
    tx(g, (t) => meetAtHome(g.engine, g.state, id, now(g), true, t));
    move(g, id, marketOf(g.engine, g.state, id));
    decide(g.engine, g.state, id, now(g));
    assert.equal(bids().length, deficit > 0 ? 1 : 0, JSON.stringify(bids()));
  }
});

/** 把这个人对某处某条需要记成扑空过。 */
const stick = (g, id, place, need) => tx(g, (t) => {
  const had = g.state.knowing?.[id]?.[place]?.tries?.v ?? {};
  learn(g.engine, g.state, id, place, ASPECT.tries, { v: { ...had, [need]: { item: 'item_salt', won: 0, lost: 1, stuck: 2 } }, at: now(g), got: now(g), via: VIA.did, n: 0 }, t);
});
/** 记得的扑空在主观知情库 knowing.<本人>.<地点>.tries（李白 12-07 线 6 迁入）。 */
const stuck = (g, id, place) => g.state.knowing?.[id]?.[place]?.tries?.v?.bneed_salt?.stuck;

test('睡下就忘掉扑空：缺着盐又困的人，对家记着扑空，睡下之后那条扑空没了', async () => {
  const { g, residents } = await open('share-sleep-');
  const id = payerOf(g, residents, (r) => placeOf(g.engine, g.state, r) === homeOf(g, r));
  lose(g, id, 'res_salt');
  body(g, id, { status_salt_deficit: 0.6, status_sleepy: 1 });
  stick(g, id, homeOf(g, id), 'bneed_salt');
  decide(g.engine, g.state, id, now(g));
  assert.deepEqual(g.state.activities?.[id]?.effects.map((e) => e.op), ['sleep']);
  assert.equal(stuck(g, id, homeOf(g, id)), undefined);
});

test('当面看见拿回盐：在家的家里人忘掉对家的扑空；不在家的不清', async () => {
  const { g, residents } = await open('share-saw-');
  const together = (r) => householdOf(g.engine, g.state, r).members.filter((m) => m !== r && placeOf(g.engine, g.state, m) === homeOf(g, r));
  const id = payerOf(g, residents, (r) => placeOf(g.engine, g.state, r) === homeOf(g, r) && together(r).length >= 2);
  const home = homeOf(g, id);
  const [near, away] = together(id);
  move(g, away, marketOf(g.engine, g.state, id));
  for (const m of [near, away]) { body(g, m, { status_salt_deficit: 0.8 }); stick(g, m, home, 'bneed_salt'); }
  lose(g, id, 'res_salt');
  body(g, id);
  grant(g, id, 'res_salt', 5);
  decide(g.engine, g.state, id, now(g));
  // 货落户的那一笔才清在场家人的扑空（李白 12-13 R3 批）：拿主意那一刻只是开始放，不提前清；做到这件事到期再看。
  assert.equal(stuck(g, near, home), 2, '前提：货还没落户，在场的人扑空还在');
  assert.equal(g.advance(g.state.activities[id].due - now(g)).ok, true);
  assert.equal(stuck(g, near, home), undefined, '在场的看见了');
  assert.equal(stuck(g, away, home), 2, '不在场的照旧记着');
});
