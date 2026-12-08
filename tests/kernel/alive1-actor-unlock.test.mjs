// ALIVE-1 通用动作拆锁（亮圳 2026-12-01 11:46）：居民和玩家走同一条意图管线（world.act → engine.resolveIntent → 同一批原语写者），没有旁路。
// 真实引擎、真实入口，不 mock；器具以开局来源经账本入口入账，水由居民自己打。居民按「人在自己住处」的世界条件挑，不写居民代号。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { kindOfEntity } from '../../server-plugin/kernel/storage.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { lotSpot, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { controlledByPlayer } from '../../server-plugin/rules/social/control.mjs';
import { holdingsOf } from '../../server-plugin/rules/social/holdings.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { severityOf } from '../../server-plugin/rules/status/status.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const WELL = 'bld_well_bs';
const THIRST = 'status_thirsty';

async function fresh(tag) {
  const root = testTempRoot(tag);
  ROOTS.push(root);
  return init(express.Router(), { saveRoot: root });
}
async function boot(tag) {
  const g = await fresh(tag);
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  const avatar = g.menu(null).self.subject;
  const { homeKinds } = Object(ruleValue(g.engine.docData, 'social', 'stow'));
  const npc = Object.keys(g.state.created).sort().find((id) => {
    const pos = g.state.created[id].props?.pos;
    if (pos === undefined || controlledByPlayer(g.engine, g.state, id)) return false;
    const here = zoneAt(g.engine, g.state, pos);
    return holdingsOf(g.engine, g.state, id).some((e) => homeKinds.includes(e.kind) && e.subject === here);
  });
  assert.ok(npc, '前提：开局镇上有正在自己住处里的居民');
  assert.notEqual(npc, avatar);
  return { g, avatar, npc };
}
const has = (g, who, resource) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === resource).reduce((s, a) => s + a.balance, 0);
function grant(g, who, resource, qty) {
  assert.equal(runTransaction(g.engine, g.state, (tx) => {
    const account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  }).ok, true);
}
/** 居民账户候选里某资源的下标：名下余额为正、过了筛选的账户，按账户串排（与动作槽同一规则，从账本推）。 */
const indexOf = (g, who, resource, keep) => accountsOf(g.engine, g.state, who).filter((a) => a.balance > 0 && keep(a)).map((a) => a.resource).indexOf(resource);

test('1. 普通居民经同一条管线打水、喝水：水进自己账户、口渴下降、时间照走，玩家的账户不变；收窄出的原语写的是居民本人', async () => {
  const { g, avatar } = await boot('unl-water-');
  // 发锅走开局来源，只有第 0 日能入账：在第 0 日里推进到大家都渴过一阵子，再挑人。
  assert.equal(g.advance(720).ok, true);
  // 居民会自己行动（ALIVE-1，李白 12-01 批 T1）：逐分钟推进，直到有一名在自己住处、没在做事、离下次拿主意还有 60 分钟以上、手上没有水、已有口渴的白石居民，才选定 TA 并发锅。
  const { homeKinds } = Object(ruleValue(g.engine.docData, 'social', 'stow'));
  const town = governorOf(g.engine, g.state, WELL).org;
  const free = (id) => {
    const here = zoneAt(g.engine, g.state, g.state.created[id].props.pos);
    return g.state.activities?.[id] === undefined && g.state.minds[id].wake - clockMinute(g.engine, g.state) > 60 && has(g, id, 'res_water') === 0 && severityOf(g.engine, g.state, id, THIRST) > 0n
      && governorOf(g.engine, g.state, here)?.org === town && holdingsOf(g.engine, g.state, id).some((e) => homeKinds.includes(e.kind) && e.subject === here);
  };
  let npc;
  for (let i = 0; i < 600 && npc === undefined; i += 1) {
    npc = Object.keys(g.state.minds).sort().find(free);
    if (npc === undefined) assert.equal(g.advance(1).ok, true);
  }
  assert.ok(npc, '前提：第 0 日内有这样一名居民');
  // 前提：先挪出住处（在家做完事的人会把锅罐和水放下交给家户）。
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: npc, to: WELL }] }).ok, true);
  grant(g, npc, 'res_cooking_pot', 1);
  const mine = JSON.stringify(accountsOf(g.engine, g.state, avatar));
  const takeSlots = g.menu(null).affordances.find((x) => x.act === 'act_take_stock').slots;
  const point = takeSlots.point.indexOf(WELL);
  const take = { act: 'act_take_stock', actor: npc, slots: { point, stock: takeSlots.stock.indexOf('mat_water'), method: 0 }, numbers: { minutes: 5 } };
  const plan = g.engine.resolveIntent(g.state, take);
  assert.equal(plan.ok, true, JSON.stringify(plan));
  assert.deepEqual(plan.proposal.effects.map((e) => [e.op, e.actor]), [['take', npc]]);
  const took = g.act(take);
  assert.equal(took.ok, true, JSON.stringify(took));
  assert.ok(took.advancedMinutes >= 5);
  const drawn = has(g, npc, 'res_water');
  assert.ok(drawn > 500, '水进了居民自己的账户');
  const thirst = severityOf(g.engine, g.state, npc, THIRST);
  const t = clockMinute(g.engine, g.state);
  const drank = g.act({ act: 'act_ingest', actor: npc, slots: { goods: 0 }, numbers: { qty: 500 } });
  assert.equal(drank.ok, true, JSON.stringify(drank));
  assert.equal(has(g, npc, 'res_water'), drawn - 500);
  assert.ok(severityOf(g.engine, g.state, npc, THIRST) < thirst, '居民的口渴下降');
  assert.ok(drank.advancedMinutes > 0);
  assert.equal(clockMinute(g.engine, g.state) - t, drank.advancedMinutes);
  assert.equal(JSON.stringify(accountsOf(g.engine, g.state, avatar)), mine, '玩家的账户没动');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('2. 普通居民经同一条管线放下再拿起、等待：落点写上又清空，货始终在自己名下', async () => {
  const { g, npc } = await boot('unl-stow-');
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: npc, to: 'bld_well_bs' }] }).ok, true); // 前提：不在自己住处
  grant(g, npc, 'res_clay_pot', 2);
  const pots = () => accountsOf(g.engine, g.state, npc).filter((a) => a.resource === 'res_clay_pot' && a.balance > 0);
  const spots = () => pots().map((a) => lotSpot(g.engine, g.state, a.account));
  const down = (a) => lotSpot(g.engine, g.state, a.account) !== null;
  const physical = (a) => Object(Object(Object(Object(g.engine.vocab).families).resource).entries)[a.resource].item !== undefined;
  assert.ok(spots().every((s) => s === null));
  const put = g.act({ act: 'act_stow_put', actor: npc, slots: { goods: indexOf(g, npc, 'res_clay_pot', (a) => physical(a) && !down(a)) }, numbers: { qty: 2 } });
  assert.equal(put.ok, true, JSON.stringify(put));
  assert.ok(spots().length > 0 && spots().every((s) => s !== null));
  assert.equal(has(g, npc, 'res_clay_pot'), 2);
  const pick = g.act({ act: 'act_stow_pick', actor: npc, slots: { goods: indexOf(g, npc, 'res_clay_pot', (a) => physical(a) && down(a)) }, numbers: { qty: 2 } });
  assert.equal(pick.ok, true, JSON.stringify(pick));
  assert.ok(spots().length > 0 && spots().every((s) => s === null));
  assert.equal(has(g, npc, 'res_clay_pot'), 2);
  assert.equal(g.act({ act: 'act_wait', actor: npc, numbers: { minutes: 3 } }).advancedMinutes, 3);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('3. 只看物理前提：没有行动者、没有位置的组织、死去的居民都不行，状态不变；创角仍是玩家专属；菜单仍只给玩家看', async () => {
  const none = await fresh('unl-none-');
  assert.equal(none.act({ act: 'act_wait', numbers: { minutes: 1 } }).code, 'E-ACT-PRECONDITION', '还没有化身就没有行动者，不能凭空过时间');
  const { g, npc } = await boot('unl-no-');
  const wait = (actor) => ({ act: 'act_wait', actor, numbers: { minutes: 1 } });
  const refused = (intent) => {
    const before = JSON.stringify(g.state);
    assert.equal(g.act(intent).code, 'E-ACT-PRECONDITION', JSON.stringify(intent));
    assert.equal(JSON.stringify(g.state), before);
  };
  const org = Object.keys(g.state.created).sort().flatMap((id) => holdingsOf(g.engine, g.state, id)).map((e) => e.subject).find((id) => kindOfEntity(g.engine, g.state, id) === 'org');
  assert.ok(org, '前提：有居民属于某个组织（如家户）');
  refused(wait(org));
  refused({ act: 'act_choose_origin', actor: npc, slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.throws(() => g.menu(npc), (e) => Object(e).code === 'E-DISPLAY-SUBJECT');
  assert.equal(g.act(wait(npc)).ok, true, '同一个居民活着时可以');
  assert.equal(runTransaction(g.engine, g.state, (tx) => die(g.engine, g.state, npc, { cause: 'verb_death_status', source: null }, tx)).ok, true);
  refused(wait(npc));
});
