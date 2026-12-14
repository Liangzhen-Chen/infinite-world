// 主角长生慢重塑（总纲 §7.8.2；李白 12-02 裁定）：真实引擎，不 mock；数据副本只在内存里改。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { init, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { terminated } from '../../server-plugin/rules/body/action-capacity.mjs';
import { reshapingOf } from '../../server-plugin/rules/body/reshape.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { openAccount, post, lotSpot, transfer, isSpendable, postPickup, takePairs } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { bootRaw, replayRaw, tableOfKind } from '../support/raw-boot.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { accountsOf, stockTakeAvailable } from '../support/ledger-num.mjs';
import { standsUntil } from '../support/offer-window.mjs';

const STATUSES = JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/status.json', import.meta.url), 'utf8')).rows;
const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const DAY = 1440;
// 速率与节拍直接读规则表，期望值由此推算。
const RULES = Object.fromEntries(JSON.parse(readFileSync(new URL('../../world/rules/tables/reshape.json', import.meta.url), 'utf8')).rows.map((r) => [r.key, r.value]));
const AMBIENT = RULES.ambientGramsPerDay;
const STOCK = RULES.stockGramsPerDay;
const TICK = RULES.tickMinutes;
/** 纯天然聚拢 days 日应得的两部分克数。 */
const natural = (days) => [AMBIENT.water * days, AMBIENT.dry * days];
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
const progress = (g, id) => { const r = reshapingOf(g.engine, g.state, id); return r === null ? r : Object({ ...r, parts: r.parts.map((p) => ({ ...p, have: Number(p.have), need: Number(p.need) })) }); };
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
/** 把身上与住处的东西全从账上移走：现场没有本人的可用实物。 */
const strip = (g, me) => {
  const r = runTransaction(g.engine, g.state, (tx) => {
    for (const a of accountsOf(g.engine, g.state, me)) {
      if (a.resource === 'res_ln' || a.balance === 0) continue;
      post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: a.resource, qty: a.balance }], reason: 'verb_grant' }, tx);
    }
  });
  assert.equal(r.ok, true, JSON.stringify(r));
};
/** 某地点此刻放着的燕麦账户。 */
const accountsOfZone = (g, place) => Object.keys(g.state.accounts).flatMap((h) => accountsOf(g.engine, g.state, h))
  .filter((a) => a.resource === 'res_oats' && a.balance > 0 && lotSpot(g.engine, g.state, a.account) && zoneAt(g.engine, g.state, lotSpot(g.engine, g.state, a.account)) === place);
// 按整拍推进，停在苏醒那一拍（苏醒时的需求值不被之后的时间盖掉）；返回用了几日。
const offer = (g, args) => runTransaction(g.engine, g.state, (tx) => { postOffer(g.engine, g.state, args, tx); });
const untilAlive = (g, id, limit = 200) => {
  let minutes = 0;
  while (dead(g, id)) {
    const step = 360 - (g.state.clock.minute % 360);
    assert.equal(g.advance(step).ok, true);
    minutes += step;
    assert.ok(minutes <= limit * DAY, 'did not revive');
  }
  return Math.ceil(minutes / DAY);
};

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
    // 有库存比纯天然聚拢快。
    assert.ok(took + 1 < Math.max(water / AMBIENT.water, dry / AMBIENT.dry));
    assert.equal(progress(g, me), null);
    // 虚弱苏醒（不免费满水满储备、也不致死）：水与储备取各自状态行致死线下最重一档的下限，胃是空的，没有睡眠债。
    const severity = Object.fromEntries(g.menu(me).self.needs.map((n) => [n.status, n.severity]));
    for (const status of ['status_thirsty', 'status_starving']) {
      const row = STATUSES[status];
      const want = Math.max(...row.stages.map((x) => x.minSeverity).filter((v) => v < row.severity.lethal));
      assert.ok(want > 0 && want < row.severity.lethal);
      assert.equal(severity[status], want, status);
    }
    assert.equal(severity.status_hungry, 1);
    assert.equal(severity.status_sleepy, 0);
    assert.equal(dead(g, me), false);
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
  strip(wild.g, iw);
  pickFood(river.g, ir);
  assert.equal(move(river.g, ir, RIVER), true);
  const waterBefore = held(river.g, RIVER, 'res_mat_water');
  const rootWater = held(river.g, 'loc_world', 'res_water');
  kill(wild.g, iw); kill(river.g, ir);
  waitDays(wild.g, 3); waitDays(river.g, 3);
  assert.deepEqual(progress(wild.g, iw).parts.map((p) => p.have), natural(3));
  const [w, d] = progress(river.g, ir).parts.map((p) => p.have);
  assert.ok(w > natural(3)[0] && w <= STOCK.water * 3, String(w));
  assert.ok(d > natural(3)[1] && d <= STOCK.dry * 3, String(d));
  assert.ok(held(river.g, RIVER, 'res_mat_water') <= waterBefore);
  // 舀上来的水当场转完，账上不留。
  assert.equal(held(river.g, 'loc_world', 'res_water'), rootWater);
  assert.deepEqual(conservationCheck(wild.g.engine, wild.g.state), []);
  assert.deepEqual(conservationCheck(river.g.engine, river.g.state), []);
});

test('同地活人拿走凝质批次：进度当场倒退，下一拍只按底线长、不补回；拿到手不能交易转让，身亡时留在残骸上；元核不可转让、不可支配', async () => {
  const { g } = await boot();
  const me = choose(g);
  strip(g, me);
  kill(g, me);
  waitDays(g, 3);
  const lot = accountsOf(g.engine, g.state, 'loc_world').find((a) => a.resource === 'res_reshape_water' && a.balance > 0);
  assert.ok(lotSpot(g.engine, g.state, lot.account));
  const place = progress(g, me).place;
  const before = progress(g, me).parts[0].have;
  // 找一个手头没事、走得到现场的活人，经通用拿起原语拿走。
  const other = [...g.engine.bake.residents.homeOf.keys()].find((id) => move(g, id, place)
    && g.submitProposal({ effects: [{ op: 'stow', actor: id, account: lot.account, qty: 100, direction: 'stowdir_pick' }] }).ok);
  assert.ok(other, '前提：有另一个活人能到场拿走');
  assert.equal(held(g, other, 'res_reshape_water'), 100);
  const after = progress(g, me).parts[0].have;
  assert.ok(after < before);
  // 下一个整拍只多出天然底线一拍的量，被拿走的不补回。
  assert.equal(g.advance(TICK - (g.state.clock.minute % TICK)).ok, true);
  assert.equal(progress(g, me).parts[0].have, after + AMBIENT.water * TICK / DAY);

  const mine = accountsOf(g.engine, g.state, other).find((a) => a.resource === 'res_reshape_water' && a.balance > 0);
  const sold = runTransaction(g.engine, g.state, (tx) => {
    const to = openAccount(g.engine, g.state, 'loc_world', { kind: 'res_reshape_water' }, 'purpose_general', tx);
    transfer(g.engine, g.state, { from: mine.account, to, resource: 'res_reshape_water', qty: 1, reason: 'verb_transfer' }, tx);
  });
  assert.equal(sold.code, 'E-LEDGER-TRANSFER-RESTRICTED');
  // 挂单阶段就拒，账簿里不留单。
  const coin = `${other}/purpose_general/res_coin_civic/lot_want`;
  const offersBefore = g.state.tradeOffers?.offers?.length ?? 0;
  const listed = offer(g, { from: mine.account, qty: 1, wantTo: coin, wantQty: 1, expiresAtMinute: standsUntil(g) });
  assert.equal(listed.code, 'E-LEDGER-TRANSFER-RESTRICTED');
  assert.equal(g.state.tradeOffers?.offers?.length ?? 0, offersBefore);
  assert.equal((g.state.tradeOffers?.offers ?? []).filter((o) => o.maker === other).length, 0);
  kill(g, other);
  assert.equal(held(g, other, 'res_reshape_water'), 0);

  const core = accountsOf(g.engine, g.state, me).find((a) => a.resource === 'res_ln');
  assert.equal(isSpendable(g.engine, core.purpose), false, '元核分区不可支配');
  const tried = runTransaction(g.engine, g.state, (tx) => {
    const to = openAccount(g.engine, g.state, 'loc_world', { kind: 'res_ln' }, 'purpose_general', tx);
    transfer(g.engine, g.state, { from: core.account, to, resource: 'res_ln', qty: 1, reason: 'verb_transfer' }, tx);
  });
  assert.equal(tried.ok, false);
});

test('元核拿去交易或转让一律被拒：挂单出元核、向人索要元核、转让提案都不成，账与账簿不动', async () => {
  const { g } = await boot();
  const me = choose(g);
  const mine = accountsOf(g.engine, g.state, me);
  const core = mine.find((a) => a.resource === 'res_ln');
  const coin = mine.find((a) => a.resource.startsWith('res_coin') && a.balance > 0);
  const book = () => g.state.tradeOffers?.offers?.length ?? 0;
  assert.equal(offer(g, { from: core.account, qty: 1, wantTo: coin.account, wantQty: 1, expiresAtMinute: standsUntil(g) }).code, 'E-LEDGER-TRANSFER-RESTRICTED');
  assert.equal(offer(g, { from: coin.account, qty: 1, wantTo: `${me}/purpose_general/res_ln/lot_want`, wantQty: 1, expiresAtMinute: standsUntil(g) }).code, 'E-LEDGER-TRANSFER-RESTRICTED');
  const to = `loc_world/purpose_general/res_ln/lot_taken`;
  assert.equal(g.submitProposal({ effects: [{ op: 'transfer', from: core.account, to, qty: 1 }] }).ok, false);
  assert.equal(book(), 0);
  assert.equal(held(g, me, 'res_ln'), 1);
  // 对照：能交易的东西挂得上。
  assert.equal(offer(g, { from: coin.account, qty: 1, wantTo: `${me}/purpose_general/res_oats/lot_want`, wantQty: 1, expiresAtMinute: standsUntil(g) }).ok, true);
  assert.equal(book(), 1);
});

test('物理拿取入口自守卫：抽象权益与专用分区的货即使带落点也拿不走', async () => {
  const { g } = await boot();
  const me = choose(g);
  const mine = accountsOf(g.engine, g.state, me);
  const core = mine.find((a) => a.resource === 'res_ln');
  const oats = mine.find((a) => a.resource === 'res_oats' && a.balance > 0 && lotSpot(g.engine, g.state, a.account));
  const spot = { ...lotSpot(g.engine, g.state, oats.account) };
  /** 同一持有人内挪进指定分区并放在原地，返回账户串。 */
  const place = (from, resource, purpose) => {
    let account;
    const r = runTransaction(g.engine, g.state, (tx) => {
      account = openAccount(g.engine, g.state, me, { kind: resource }, purpose, tx);
      const key = from.account.split('/').at(-1);
      post(g.engine, g.state, { legs: [{ account: from.account, delta: -1 }, { account, delta: 1, lot: { splitFrom: key, spot } }], reason: 'verb_grant' }, tx);
    });
    assert.equal(r.ok, true, JSON.stringify(r));
    return account;
  };
  const pick = (account, resource) => runTransaction(g.engine, g.state, (tx) => {
    const to = openAccount(g.engine, g.state, 'loc_world', { kind: resource }, 'purpose_general', tx);
    postPickup(g.engine, g.state, { legs: [{ account, delta: -1 }, { account: to, delta: 1, lot: { splitFrom: account.split('/').at(-1), spot: null } }], reason: 'verb_transfer' }, tx);
  });
  // 抽象权益（元核）放进可支配分区、带落点：不是实物，拒。
  const right = place(core, 'res_ln', 'purpose_general');
  assert.equal(pick(right, 'res_ln').code, 'E-EFF-PARAM');
  // 实物放进专用分区、带落点：分区不可支配，拒。
  const escrow = place(oats, 'res_oats', 'purpose_escrow');
  assert.equal(pick(escrow, 'res_oats').code, 'E-EFF-PARAM');
  assert.equal(held(g, 'loc_world', 'res_ln'), 0);
  assert.equal(accountsOf(g.engine, g.state, me).find((a) => a.account === escrow).balance, 1);
  // 对照：可支配分区里放着的实物拿得走。
  assert.equal(pick(oats.account, 'res_oats').ok, true);
});

test('元核分区不可支配（行为）：可自由交易的钱放进该分区后，转让与动用都因分区被拒', async () => {
  const { g } = await boot();
  const me = choose(g);
  const mine = accountsOf(g.engine, g.state, me);
  const core = mine.find((a) => a.resource === 'res_ln');
  const coin = mine.find((a) => a.resource.startsWith('res_coin') && a.balance > 1);
  let locked;
  let to;
  const set = runTransaction(g.engine, g.state, (tx) => {
    locked = openAccount(g.engine, g.state, me, { kind: coin.resource }, core.purpose, tx);
    to = openAccount(g.engine, g.state, 'loc_world', { kind: coin.resource }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ account: coin.account, delta: -1 }, { account: locked, delta: 1 }], reason: 'verb_grant' }, tx);
  });
  assert.equal(set.ok, true, JSON.stringify(set));
  const move1 = (from) => runTransaction(g.engine, g.state, (tx) => transfer(g.engine, g.state, { from, to, resource: coin.resource, qty: 1, reason: 'verb_transfer' }, tx));
  assert.equal(move1(locked).code, 'E-LEDGER-TRANSFER-RESTRICTED');
  assert.equal(g.submitProposal({ effects: [{ op: 'transfer', from: locked, to, qty: 1 }] }).code, 'E-LEDGER-TRANSFER-RESTRICTED');
  assert.equal(offer(g, { from: locked, qty: 1, wantTo: `${me}/purpose_general/res_oats/lot_want`, wantQty: 1, expiresAtMinute: standsUntil(g) }).code, 'E-LEDGER-TRANSFER-RESTRICTED');
  assert.equal(accountsOf(g.engine, g.state, me).find((a) => a.account === locked).balance, 1);
  // 对照：同一种钱在可支配分区照常转得出。
  assert.equal(move1(coin.account).ok, true);
});

test('重塑凝质不可食用：拿在手里吃喝一律因没有可得的供给被拒', async () => {
  const { g } = await boot();
  const me = choose(g);
  for (const resource of ['res_reshape_water', 'res_reshape_tissue']) {
    let account;
    const set = runTransaction(g.engine, g.state, (tx) => {
      account = openAccount(g.engine, g.state, me, { kind: resource }, 'purpose_general', tx);
      post(g.engine, g.state, { legs: [{ source: 'src_regrow', resource, qty: 10 }, { account, delta: 10 }], reason: 'verb_reshape' }, tx);
    });
    assert.equal(set.ok, true, JSON.stringify(set));
    const r = g.submitProposal({ effects: [{ op: 'ingest', actor: me, account, qty: 1 }] });
    assert.equal(r.code, 'E-ACT-PRECONDITION', resource);
    assert.equal(r.facts?.reason, 'why_nothing_to_gain', resource);
    assert.equal(held(g, me, resource), 10);
  }
});

test('速率余数结转：每日 301 g 时四个整拍恰得 301 g（丢余数只会得 300 g）', () => {
  const root = testTempRoot('reshape-rem-'); ROOTS.push(root);
  const g = bootRaw((raw) => { raw.tableDocs.reshape.rows.find((r) => r.key === 'ambientGramsPerDay').value = { water: 301, dry: 201 }; }, root);
  const me = choose(g);
  strip(g, me);
  kill(g, me);
  assert.equal(g.state.clock.minute % 360, 0, '前提：身毁恰在整拍上');
  waitDays(g, 1);
  assert.deepEqual(progress(g, me).parts.map((p) => p.have), [301, 201]);
});

test('同地他人放着的吃食不被重塑动用：扣账只出自本人遗物、本户与无主水体', async () => {
  const { g } = await boot();
  const me = choose(g);
  strip(g, me);
  // 住处里放着吃食的一户居民家。
  const home = [...new Set(g.engine.bake.residents.homeOf.values())].find((h) => accountsOfZone(g, h).length > 0);
  assert.ok(home, '前提：有居民住处放着燕麦');
  assert.equal(move(g, me, home), true);
  const lying = accountsOfZone(g, home);
  assert.ok(lying.length > 0, '前提：身毁处放着别人的可吃的货');
  kill(g, me);
  waitDays(g, 3);
  assert.deepEqual(progress(g, me).parts.map((p) => p.have), natural(3));
});

const awaitReshape = (g) => g.act({ act: 'act_await_reshape', slots: {}, numbers: {} });
/**
 * 静待到苏醒（12-06 盲审 Q1-1 分段后）：每次请求只推进到下一个日界或更早被打断，前端在还没醒时接着再发；这里同样循环到身体醒来。
 * 每段都核：成功、推进为正且不超过距下一个日界的分钟数。返回各段 {minutes, toBoundary}。
 */
function awaitAll(g, me) {
  const steps = [];
  while (dead(g, me)) {
    assert.ok(steps.length < 200, '静待应在有限段内苏醒');
    const toBoundary = DAY - (g.state.clock.minute % DAY);
    const r = awaitReshape(g);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(r.advancedMinutes > 0 && r.advancedMinutes <= toBoundary, `单次请求不超过下一个日界：${r.advancedMinutes} > ${toBoundary}`);
    steps.push({ minutes: r.advancedMinutes, toBoundary });
  }
  return steps;
}

test('无料天然聚拢：分段静待直到苏醒，恰停在聚够的那一拍；身上不留活动记录；活着时静待被拒', async () => {
  const { g } = await boot();
  const me = choose(g);
  assert.equal(g.submitProposal({ effects: [{ op: 'await', subject: me }] }).code, 'E-ACT-PRECONDITION');
  strip(g, me);
  kill(g, me);
  const since = g.state.clock.minute;
  const need = progress(g, me).parts.map((p) => p.need);
  // 手算：两部分各按天然速率走完的分钟数取大，进位到整拍。
  const full = Math.max(need[0] * DAY / AMBIENT.water, need[1] * DAY / AMBIENT.dry);
  const due = Math.ceil((since + full) / TICK) * TICK;
  const steps = awaitAll(g, me);
  assert.equal(dead(g, me), false);
  assert.equal(g.state.clock.minute, due);
  assert.equal(steps.reduce((n, x) => n + x.minutes, 0), due - since, '分段合计与一次推完的总分钟相同');
  assert.ok(due - since > DAY && steps.length > 1, '总共超过一日，却分成多段（每段不超过一日）');
  assert.equal(g.state.activities?.due?.[me], undefined);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  assert.equal(awaitReshape(g).ok, false);
});

test('静待中聚拢批次被人拿走：当场交还控制权', async () => {
  const { g } = await boot();
  const me = choose(g);
  strip(g, me);
  kill(g, me);
  waitDays(g, 3);
  const lot = accountsOf(g.engine, g.state, 'loc_world').find((a) => a.resource === 'res_reshape_water' && a.balance > 0);
  const place = progress(g, me).place;
  // 另一个活人到场开始拿（经通用活动入口，做完要一阵子；时长故意不落在整拍上）。
  const takes = TICK + 7;
  const other = [...g.engine.bake.residents.homeOf.keys()].find((id) => move(g, id, place)
    && startActivity(g.engine, g.state, { effects: [{ op: 'stow', actor: id, account: lot.account, qty: lot.balance, direction: 'stowdir_pick' }, { op: 'time', minutes: takes }] }, id).ok);
  assert.ok(other, '前提：有另一个活人能到场动手');
  const since = g.state.clock.minute;
  const r = awaitReshape(g);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(held(g, other, 'res_reshape_water') > 0, '前提：确实拿走了');
  assert.equal(r.advancedMinutes, takes);
  assert.equal(g.state.clock.minute, since + takes);
  assert.equal(dead(g, me), true);
});

// 水井自身不存水，经 accessStock 接含水层。
const WELL = 'bld_well_bs';
const linkedOf = (g, place) => dimOrNull(g.engine, g.state, g.engine.bake.placeTree.kind, place, 'accessStock')?.value;
/** 拿起住处口粮里的 qty 件，走到 place（通用拿起与挪动）。 */
const carryTo = (g, me, qty, place) => {
  const a = accountsOf(g.engine, g.state, me).find((x) => x.resource === 'res_oats' && lotSpot(g.engine, g.state, x.account));
  assert.equal(g.submitProposal({ effects: [{ op: 'stow', actor: me, account: a.account, qty, direction: 'stowdir_pick' }] }).ok, true);
  assert.equal(move(g, me, place), true);
};

test('死在接水地点：从连通水体守恒抽水加速，含水层账户同步扣减', async () => {
  const { g } = await boot();
  const me = choose(g);
  const aquifer = linkedOf(g, WELL);
  assert.ok(aquifer, '前提：水井接着一处水体');
  strip(g, me);
  assert.equal(move(g, me, WELL), true);
  assert.equal(accountsOf(g.engine, g.state, WELL).filter((a) => a.resource === 'res_mat_water').length, 0, '前提：井本身没有水账');
  const [pair] = takePairs(g.engine);
  const takeable = () => stockTakeAvailable(g.engine, g.state, { unit: aquifer, stockResource: pair.stockResource, product: pair.product });
  const before = takeable();
  kill(g, me);
  waitDays(g, 1);
  const [water, dry] = progress(g, me).parts.map((p) => p.have);
  assert.ok(water > AMBIENT.water && water <= STOCK.water, String(water));
  assert.equal(dry, AMBIENT.dry);
  assert.ok(takeable() < before, '含水层可取量同步扣减');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('静待中仍缺的现场原料用尽即停；存读档复演停在同一分钟、摘要一致；再静待到苏醒', async () => {
  // 数据副本：快照间隔调到极大，只留开局那一张。一次静待的日志远超常规间隔，否则快照落在静待之后，读档根本不重跑它。
  const saveRoot = testTempRoot('reshape-replay-'); ROOTS.push(saveRoot);
  const sparse = (raw) => { raw.tableDocs.saveLayout.rows.find((r) => r.key === 'snapshotEveryEvents').value = Number.MAX_SAFE_INTEGER; };
  const g = bootRaw(sparse, saveRoot);
  const me = choose(g);
  // 井边有水不尽；只带少量口粮，干料半途用完。
  carryTo(g, me, 10, WELL);
  kill(g, me);
  const since = g.state.clock.minute;
  const [water, dry] = progress(g, me).parts.map((p) => p.need);
  const logged = g.logBook.entries.length;
  // 分段静待到「提前停」的那一段：用尽现场原料时这一段比距下一个日界的分钟数短。
  let r;
  let toBoundary;
  do {
    toBoundary = DAY - (g.state.clock.minute % DAY);
    r = awaitReshape(g);
    assert.equal(r.ok, true, JSON.stringify(r));
  } while (r.advancedMinutes === toBoundary && dead(g, me));
  assert.ok(r.advancedMinutes < toBoundary, '这一段是被断料打断的，不是走满到日界');
  assert.equal(dead(g, me), true, '断料时还没聚够');
  assert.ok(g.state.clock.minute - since > 0 && g.state.clock.minute - since < Math.max(water / STOCK.water, dry / STOCK.dry) * DAY);
  assert.ok(progress(g, me).parts[1].have < dry);
  assert.equal(g.state.clock.minute % TICK, 0, '断料发生在结算那一拍');
  const saved = g.save(0);
  assert.ok(saved.snapshotIndex.at(-1).atEntry <= logged, '前提：读档从静待之前的快照起复演');
  const back = replayRaw(sparse, saveRoot, 0);
  assert.equal(back.state.clock.minute, g.state.clock.minute);
  assert.equal(back.saveDigest, saved.saveDigest);
  assert.deepEqual(back.state.reshape, g.state.reshape);
  awaitAll(g, me);
  assert.equal(dead(g, me), false, '已经断过的料不再打断');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('已聚满那部分的现场料没了不打断：干料聚满后口粮被人拿走，照样静待到苏醒', async () => {
  const root = testTempRoot('reshape-full-'); ROOTS.push(root);
  // 数据副本：干物质天然聚拢调快，让干料远早于水聚满。
  const g = bootRaw((raw) => { raw.tableDocs.reshape.rows.find((r) => r.key === 'ambientGramsPerDay').value = { water: AMBIENT.water, dry: AMBIENT.dry * 40 }; }, root);
  const me = choose(g);
  assert.equal(move(g, me, WELL), true);
  kill(g, me);
  waitDays(g, 1);
  const [water, dry] = progress(g, me).parts;
  assert.equal(dry.have, dry.need, '前提：干料已聚满');
  assert.ok(water.have < water.need);
  assert.equal(g.state.clock.minute % TICK, 0, '前提：此刻在整拍上，下一拍前放下的口粮还没被用掉');
  // 本人遗在住处的口粮挪到身毁处（同一持有人，只换落点）。
  const rec = g.state.reshape[`lot_rs_${me}`];
  const left = accountsOf(g.engine, g.state, rec.own[0]).find((x) => x.resource === 'res_oats' && x.balance > 0);
  const set = runTransaction(g.engine, g.state, (tx) => {
    const at = openAccount(g.engine, g.state, rec.own[0], { kind: 'res_oats' }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ account: left.account, delta: -2 }, { account: at, delta: 2, lot: { splitFrom: left.key, spot: { ...rec.spot } } }], reason: 'verb_reshape' }, tx);
  });
  assert.equal(set.ok, true, JSON.stringify(set));
  const oats = accountsOfZone(g, WELL);
  assert.ok(oats.length > 0, '前提：现场放着口粮');
  const other = [...g.engine.bake.residents.homeOf.keys()].find((id) => move(g, id, WELL)
    && startActivity(g.engine, g.state, { effects: [{ op: 'stow', actor: id, account: oats[0].account, qty: oats[0].balance, direction: 'stowdir_pick' }, { op: 'time', minutes: TICK - 7 }] }, id).ok);
  assert.ok(other, '前提：有另一个活人能到场动手');
  const steps = awaitAll(g, me);
  assert.equal(accountsOfZone(g, WELL).length, 0, '前提：口粮确实被拿走了');
  assert.equal(dead(g, me), false);
  assert.ok(steps.slice(0, -1).every((x) => x.minutes === x.toBoundary), '没有被打断：除最后一段（停在苏醒那一拍）外，每段都走满到日界');
});

test('accessStock 指不到地点即报错，不当成没接水', () => {
  const root = testTempRoot('reshape-access-'); ROOTS.push(root);
  const g = bootRaw((raw) => { tableOfKind(raw, 'place').rows[WELL].accessStock = 5; }, root);
  const me = choose(g);
  assert.equal(move(g, me, WELL), true);
  kill(g, me);
  const r = g.advance(DAY);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'E-DIM-REF-MISSING');
});
