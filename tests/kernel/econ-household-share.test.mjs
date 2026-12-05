// 到家归户、买完回家、同户代买（李白 12-04 裁定）。真实开局与正式写者造前提：身体亏空、手上的货经事务入账，人经 move 原语走位。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { accountsOf, lotSpot, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { householdOf, marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf, saltCushion } from '../support/alive1-world.mjs';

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
    body(g, kin, { status_salt_deficit: deficit });
    lose(g, id, 'res_salt');
    move(g, id, marketOf(g.engine, g.state, id));
    decide(g.engine, g.state, id, now(g));
    const bids = (g.state.tradeOffers?.offers ?? []).filter((o) => o.maker === id && o.status === 'open' && o.want.resource === 'res_salt');
    assert.equal(bids.length, deficit > 0 ? 1 : 0, JSON.stringify(bids));
  }
});
