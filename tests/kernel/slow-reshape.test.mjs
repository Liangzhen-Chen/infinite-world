// 主角长生慢重塑（总纲 §7.8.2；李白 12-02 裁定）：真实引擎，不 mock；数据副本只在内存里改。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { terminated } from '../../server-plugin/rules/body/action-capacity.mjs';
import { reshapingOf } from '../../server-plugin/rules/body/reshape.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { accountsOf, openAccount, post, lotSpot, transfer } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const DAY = 1440;
async function boot() {
  const saveRoot = testTempRoot('reshape-'); ROOTS.push(saveRoot);
  const g = await init(express.Router(), { saveRoot });
  return { g, saveRoot };
}
const choose = (g) => {
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return controlledEntities(g.engine, g.state)[0];
};
// 经真实提案（destroy 原语 → 统一死亡入口）致死，进日志、可复演。
const kill = (g, id) => {
  const r = g.submitProposal({ effects: [{ op: 'destroy', entity: id }] });
  assert.equal(r.ok, true, JSON.stringify(r));
};
const held = (g, id, res) => accountsOf(g.engine, g.state, id).filter((a) => a.resource === res).reduce((n, a) => n + a.balance, 0);
const dead = (g, id) => terminated(g.engine, g.state, id).ok;
const progress = (g, id) => reshapingOf(g.engine, g.state, id);
const waitDays = (g, n) => { for (let i = 0; i < n; i++) assert.equal(g.advance(DAY).ok, true); };
const RIVER = 'loc_water_river_dahe';
const move = (g, subject, to) => g.submitProposal({ effects: [{ op: 'move', subject, to }] }).ok;
/** 把放在住处的口粮拿回身上（正常的拿起原语），推进到手里的事做完。 */
const pickFood = (g, me) => {
  for (const a of accountsOf(g.engine, g.state, me).filter((x) => x.resource === 'res_oats' && x.balance > 0 && lotSpot(g.engine, g.state, x.account))) {
    const r = g.submitProposal({ effects: [{ op: 'stow', actor: me, account: a.account, qty: a.balance, direction: 'stowdir_pick' }] });
    assert.equal(r.ok, true, JSON.stringify(r));
  }
};
const untilAlive = (g, id, limit = 200) => { let d = 0; while (dead(g, id)) { waitDays(g, 1); assert.ok(++d <= limit, 'did not revive'); } return d; };

for (const days of [0, 2]) {
  test(`第 ${days} 日身毁：留尸、元核与席位不动、慢重塑、原地苏醒、技能保留、守恒；复生后再杀重新开始`, async () => {
    const { g } = await boot();
    waitDays(g, days);
    const me = choose(g);
    assert.equal(held(g, me, 'res_ln'), 1);
    const skills = JSON.stringify(g.state.skills?.[me]);
    // 死在河边：水体与随身口粮是现场实物库存。
    pickFood(g, me);
    assert.equal(move(g, me, RIVER), true);
    kill(g, me);
    assert.equal(dead(g, me), true);
    assert.deepEqual([...controlledEntities(g.engine, g.state)], [me]);
    assert.equal(held(g, me, 'res_ln'), 1);
    assert.equal(g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } }).ok, false);
    const start = progress(g, me);
    assert.deepEqual(start.parts.map((p) => p.have), [0, 0]);
    const [water, dry] = start.parts.map((p) => p.need);
    assert.ok(Math.abs(water / (water + dry) - 0.6) < 0.001);
    const corpses = () => Object.keys(g.state.terminated).concat(Object.keys(g.state.created)).filter((id) => id.includes('wreck_'));
    const before = corpses();
    assert.ok(before.length > 0);
    waitDays(g, 1);
    assert.ok(progress(g, me).parts.every((p) => p.have > 0));
    const took = untilAlive(g, me);
    // 有库存比纯天然聚拢（水 300 g、干 200 g 每日）快。
    assert.ok(took + 1 < Math.max(water / 300, dry / 200));
    assert.equal(progress(g, me), null);
    assert.equal(g.state.reshape?.[`lot_rs_${me}`], undefined, '苏醒后重塑记录无残留');
    assert.equal(JSON.stringify(g.state.skills?.[me]), skills);
    assert.deepEqual(corpses(), before);
    for (const r of ['res_reshape_water', 'res_reshape_tissue']) assert.equal(held(g, 'loc_world', r), 0);
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
    assert.equal(g.act({ act: 'act_wait', slots: {}, numbers: { minutes: 10 } }).ok, true);
    kill(g, me);
    assert.deepEqual(progress(g, me).parts.map((p) => p.have), [0, 0]);
  });
}

test('分段推进与整段推进逐位等价；存读档复演一致', async () => {
  const a = await boot();
  const b = await boot();
  const [ia, ib] = [choose(a.g), choose(b.g)];
  kill(a.g, ia); kill(b.g, ib);
  assert.equal(a.g.advance(DAY * 3).ok, true);
  for (let i = 0; i < 72; i++) assert.equal(b.g.advance(60).ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(a.g.state.reshape)), JSON.parse(JSON.stringify(b.g.state.reshape)));
  assert.deepEqual(progress(a.g, ia), progress(b.g, ib));
  // 重塑记录进 saveDigest：存读档复演逐位一致。
  const saved = a.g.save(0);
  const back = replay_apply(loadSlot({ slot: 0 }, { saveRoot: a.saveRoot }));
  assert.equal(back.saveDigest, saved.saveDigest);
  assert.deepEqual(back.state.reshape, a.g.state.reshape);
});

test('荒野只按天然底线；河边同样三天扣实物走快道，且不超过每日上限', async () => {
  const wild = await boot();
  const river = await boot();
  const [iw, ir] = [choose(wild.g), choose(river.g)];
  // 荒野一侧：身上的东西先全移走（无可用实物）。
  const bare = runTransaction(wild.g.engine, wild.g.state, (tx) => {
    for (const a of accountsOf(wild.g.engine, wild.g.state, iw)) {
      if (a.resource === 'res_ln' || a.balance === 0) continue;
      post(wild.g.engine, wild.g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: a.resource, qty: a.balance }], reason: 'verb_grant' }, tx);
    }
  });
  assert.equal(bare.ok, true, JSON.stringify(bare));
  pickFood(river.g, ir);
  assert.equal(move(river.g, ir, RIVER), true);
  const waterBefore = held(river.g, RIVER, 'res_mat_water');
  const rootWater = held(river.g, 'loc_world', 'res_water');
  kill(wild.g, iw); kill(river.g, ir);
  waitDays(wild.g, 3); waitDays(river.g, 3);
  assert.deepEqual(progress(wild.g, iw).parts.map((p) => p.have), [900, 600]);
  const [w, d] = progress(river.g, ir).parts.map((p) => p.have);
  assert.ok(w > 900 && w <= 3600, String(w));
  assert.ok(d > 600 && d <= 2400, String(d));
  assert.ok(held(river.g, RIVER, 'res_mat_water') <= waterBefore);
  // 舀上来的水当场转完，账上不留。
  assert.equal(held(river.g, 'loc_world', 'res_water'), rootWater);
  assert.deepEqual(conservationCheck(wild.g.engine, wild.g.state), []);
  assert.deepEqual(conservationCheck(river.g.engine, river.g.state), []);
});

test('同地活人拿走凝质批次，进度当场倒退；元核不可转让', async () => {
  const { g } = await boot();
  const me = choose(g);
  kill(g, me);
  waitDays(g, 3);
  const lot = accountsOf(g.engine, g.state, 'loc_world').find((a) => a.resource === 'res_reshape_water' && a.balance > 0);
  assert.ok(lotSpot(g.engine, g.state, lot.account));
  const before = progress(g, me).parts[0].have;
  const place = progress(g, me).place;
  // 找一个手头没事、走得到现场的活人，经通用拿起原语拿走。
  const other = [...g.engine.bake.residents.homeOf.keys()].find((id) => move(g, id, place)
    && g.submitProposal({ effects: [{ op: 'stow', actor: id, account: lot.account, qty: 100, direction: 'stowdir_pick' }] }).ok);
  assert.ok(other, '前提：有另一个活人能到场拿走');
  assert.ok(held(g, other, 'res_reshape_water') >= 100);
  assert.ok(progress(g, me).parts[0].have < before);
  const core = accountsOf(g.engine, g.state, me).find((a) => a.resource === 'res_ln');
  const tried = runTransaction(g.engine, g.state, (tx) => {
    const to = openAccount(g.engine, g.state, other, { kind: 'res_ln' }, 'purpose_general', tx);
    transfer(g.engine, g.state, { from: core.account, to, resource: 'res_ln', qty: 1, reason: 'verb_transfer' }, tx);
  });
  assert.equal(tried.ok, false);
});
