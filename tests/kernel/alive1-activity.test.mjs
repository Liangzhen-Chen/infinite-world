// ALIVE-1 活动底座：带行动者且有耗时的提案到期才落账；多人同时进行，谁都不替别人推时钟；怎么分段推进结果都一样。
// 真实引擎、真实入口，不 mock；器具以开局来源经账本入口入账，居民按「人在自己住处」的世界条件挑。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { openAccount, post, transfer } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { controlledByPlayer } from '../../server-plugin/rules/social/control.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const WELL = 'bld_well_bs';

/** 开一局，挑 n 个与白石井同聚落的居民，各发一口锅（开局来源入账）。 */
async function boot(tag, n) {
  const root = testTempRoot(tag);
  ROOTS.push(root);
  const g = await init(express.Router(), { saveRoot: root });
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  const town = governorOf(g.engine, g.state, WELL).org;
  const npcs = Object.keys(g.state.created).sort().filter((id) => {
    const pos = g.state.created[id].props?.pos;
    if (pos === undefined || controlledByPlayer(g.engine, g.state, id)) return false;
    return governorOf(g.engine, g.state, zoneAt(g.engine, g.state, pos))?.org === town;
  }).slice(0, n);
  assert.equal(npcs.length, n);
  // 前提：受测居民先挪出住处（在家做完事的人会把锅罐和水放下交给家户）。
  for (const id of npcs) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: id, to: WELL }] }).ok, true);
  const r = runTransaction(g.engine, g.state, (tx) => {
    for (const id of npcs) {
      const account = openAccount(g.engine, g.state, id, { kind: 'res_cooking_pot' }, 'purpose_general', tx);
      post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_cooking_pot', qty: 1 }, { account, delta: 1 }], reason: 'verb_grant' }, tx);
    }
  });
  assert.equal(r.ok, true);
  return { g, root, npcs, avatar: g.menu(null).self.subject };
}
const drawOf = (actor, effortMinutes) => ({ effects: [{ op: 'take', actor, place: WELL, stock: 'mat_water', method: 'hmethod_draw_liquid', effortMinutes }] });
const water = (g, who) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === 'res_water').reduce((s, a) => s + a.balance, 0);
const due = (g, who) => g.state.activities?.[who]?.due;
const start = (g, who, effort) => startActivity(g.engine, g.state, drawOf(who, effort), who);

test('1. 两位居民同时打水：开始不推时钟、水不到手；各到各的时刻落账；进行中再开一件即 E-ACT-BUSY', async () => {
  const { g, npcs: [a, b] } = await boot('act-par-', 2);
  const t = clockMinute(g.engine, g.state);
  assert.equal(start(g, a, 5).ok, true);
  assert.equal(start(g, b, 60).ok, true);
  assert.equal(clockMinute(g.engine, g.state), t, '居民开始活动不推全局时钟');
  assert.deepEqual([water(g, a), water(g, b)], [0, 0], '还没到期，水没到手');
  assert.equal(start(g, a, 5).code, 'E-ACT-BUSY');
  assert.ok(due(g, a) < due(g, b));
  assert.equal(g.advance(due(g, a) - t - 1).ok, true);
  assert.equal(water(g, a), 0, '到期前一分钟仍没有');
  assert.equal(g.advance(1).ok, true);
  assert.ok(water(g, a) > 0);
  assert.equal(due(g, a), undefined, '落账后活动记录删去');
  assert.equal(water(g, b), 0, '另一位还在打');
  assert.equal(g.advance(due(g, b) - clockMinute(g.engine, g.state)).ok, true);
  assert.ok(water(g, b) > 0);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('2. 玩家行动推进时间时，居民的活动照样到期', async () => {
  const { g, avatar, npcs: [a] } = await boot('act-mix-', 1);
  assert.equal(start(g, a, 5).ok, true);
  const left = due(g, a) - clockMinute(g.engine, g.state);
  const r = g.act({ act: 'act_wait', numbers: { minutes: left } });
  assert.deepEqual([r.ok, r.advancedMinutes], [true, left]);
  assert.ok(water(g, a) > 0);
  assert.equal(due(g, avatar), undefined);
});

test('3. 到期时的世界说了算：期间锅转走了，到期落账被拒，时间照花，什么也没到手；记一条失败事件', async () => {
  const { g, npcs: [a, b] } = await boot('act-fail-', 2);
  assert.equal(start(g, a, 5).ok, true);
  const pot = accountsOf(g.engine, g.state, a).find((x) => x.resource === 'res_cooking_pot').account;
  const to = accountsOf(g.engine, g.state, b).find((x) => x.resource === 'res_cooking_pot').account;
  assert.equal(runTransaction(g.engine, g.state, (tx) => transfer(g.engine, g.state, { from: pot, to, resource: 'res_cooking_pot', qty: 1, reason: 'verb_transfer' }, tx)).ok, true);
  assert.equal(g.advance(due(g, a) - clockMinute(g.engine, g.state)).ok, true);
  assert.equal(water(g, a), 0);
  assert.equal(due(g, a), undefined);
  assert.equal(g.logBook.entries.filter((e) => e.kind === 'event' && e.ok === false && e.actor === a && e.code === 'E-ACT-PRECONDITION').length, 1);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('4. 人没了，手上的事就断了：活动记录随终止删去，到期不落账', async () => {
  const { g, npcs: [a] } = await boot('act-die-', 1);
  assert.equal(start(g, a, 30).ok, true);
  const at = due(g, a);
  assert.equal(runTransaction(g.engine, g.state, (tx) => die(g.engine, g.state, a, { cause: 'verb_death_status', source: null }, tx)).ok, true);
  assert.equal(due(g, a), undefined);
  assert.equal(g.advance(at - clockMinute(g.engine, g.state) + 1).ok, true);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5. 分段等价：一次推一天与零碎分段推进，权威状态逐位相同（日志按请求分条，不比）', async () => {
  const run = async (tag, segments) => {
    const { g, npcs } = await boot(tag, 3);
    npcs.forEach((id, i) => assert.equal(start(g, id, 5 + 37 * i).ok, true));
    for (const m of segments) assert.equal(g.advance(m).ok, true);
    return JSON.stringify(g.state);
  };
  const whole = await run('act-seg-a-', [1440]);
  assert.equal(await run('act-seg-b-', [1, 6, 13, 29, 101, 290, 1000]), whole);
});

test('6. 玩家打水也是到期落账；存读档复演逐字节一致', async () => {
  const { g, root, avatar } = await boot('act-save-', 0);
  // 取用必须到场（李白 12-11 收口三裁定 a）：先用真实的步行原语走到井边。
  const walked = g.submitProposal({ effects: [{ op: 'walk', actor: avatar, place: WELL }] });
  assert.equal(walked.ok, true, JSON.stringify(walked));
  const m = g.menu(null).affordances.find((x) => x.act === 'act_take_stock');
  const r = g.act({ act: m.act, slots: { point: m.slots.point.indexOf(WELL), stock: m.slots.stock.indexOf('mat_water'), method: 0 }, numbers: { minutes: 5 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(water(g, avatar) > 0);
  const saved = saveSlot(g, 0);
  const again = replay_apply(loadSlot(saved, { saveRoot: root }));
  assert.equal(again.saveDigest, saved.saveDigest);
});
