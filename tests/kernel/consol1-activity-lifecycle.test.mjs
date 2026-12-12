// 收口一：唯一耗时活动生命周期（准入、开始、打断、结算）。真实开局、真实入口，不 mock、不改世界数据。
// 期望按规则手算：打断在引起它的那一笔写入里发生，已过分钟 = 此刻 − 开工分钟；做工到期按手上实有的料做最多的批数；
// 亏空只在整拍（rules.health.tickMinutes）与本人吃喝睡的那一刻结算，所以赶路的人渴死在跨过整拍的那一分钟。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim, dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { runTransaction, settleActivity, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { bodyView } from '../../server-plugin/rules/body/body.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { lotSpot, openAccount, post, takePairOfMaterial } from '../../server-plugin/rules/economy/ledger.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { drawHere, drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { sleepMinutes } from '../../server-plugin/rules/status/sleep.mjs';
import { addStatus, removeStatus, setSeverity, severityOf } from '../../server-plugin/rules/status/status.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { openWorld } from '../support/alive1-world.mjs';
import { express } from '../support/express.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { startHost, menu } from '../support/wire-host.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
const open = (tag) => openWorld(root(tag));

const KITCHEN = 'bld_lq_kitchen';
const OATS = 'res_oats';
const FLOUR = 'res_oat_flour';
const POUND = 'recipe_pound_oat_meal';
const PER_BATCH = 2000;
const THIRST = 'status_thirsty';
const ASLEEP = 'status_asleep';

const now = (g) => clockMinute(g.engine, g.state);
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));
const tx = (g, f) => runTransaction(g.engine, g.state, f);
const move = (g, who, place) => ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: place }] }));
const lots = (g, holder, resource) => accountsOf(g.engine, g.state, holder).filter((a) => a.resource === resource && a.balance > 0);
const sumOf = (g, holder, resource) => lots(g, holder, resource).reduce((n, a) => n + a.balance, 0);
const carried = (g, holder, resource) => lots(g, holder, resource).filter((a) => lotSpot(g.engine, g.state, a.account) === null);
const cellOf = (g, who) => dim(g.engine, g.state, 'person', who, 'pos').value;
const sameCell = (a, b) => a.w === b.w && a.x === b.x && a.y === b.y && a.z === b.z;
const failures = (log, who) => log.filter((e) => e.kind === 'event' && e.ok === false && e.actor === who);
/** 按键名排序后的文本：读档回来的对象键序是规范序，与一路写出来的插入序不同，比内容不比键序。 */
const sorted = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const craftOf = (actor, batches) => ({ actor, effects: [{ op: 'craft', actor, recipe: POUND, batches }] });

/** 经账本给一批燕麦（创世来源）。 */
function giveOats(g, who, qty) {
  ok(tx(g, (t) => {
    const account = openAccount(g.engine, g.state, who, { kind: OATS }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: OATS, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  }));
}

/** 把随身的燕麦减到只剩 keep 件（经账本记入损耗去处：当作中途被人拿走了）。 */
function leaveOats(g, who, keep) {
  let spare = carried(g, who, OATS).reduce((n, a) => n + a.balance, 0) - keep;
  assert.ok(spare >= 0, '前提：随身的燕麦不少于要留下的');
  ok(tx(g, (t) => {
    for (const a of carried(g, who, OATS)) {
      const qty = Math.min(a.balance, spare);
      if (qty > 0) post(g.engine, g.state, { legs: [{ account: a.account, delta: -qty }, { sink: 'sink_loss', resource: OATS, qty }], reason: 'verb_take' }, t);
      spare -= qty;
    }
  }));
}

/** 一位闲着的居民站到灶房里，随身只有 oats 件燕麦可做工。 */
async function miller(tag, oats) {
  const { g, residents } = await open(tag);
  const who = residents.find((r) => g.state.activities?.[r] === undefined);
  assert.ok(who !== undefined, '前提：有闲着的居民');
  move(g, who, KITCHEN);
  leaveOats(g, who, 0);
  giveOats(g, who, oats);
  return { g, who };
}

/** 把时钟拨到这件活动到期的那一刻，不经调度器，直接看结算入口自己的返回（同 alive1-perf 5b 的写法）。 */
function settleNow(g, who) {
  ok(tx(g, (t) => writePath(g.state, g.engine.P.clock_minute(), g.state.activities[who].due, t)));
  return settleActivity(g.engine, g.state, who);
}

/** 同聚落里走得最久的一处（只按统治边与步行分钟挑，不写地名）。 */
function farthestInTown(g, who) {
  const { engine, state } = g;
  const org = governorOf(engine, state, String(placeOf(engine, state, who)))?.org;
  const minutesTo = (p) => { try { return walkMinutes(engine, state, who, p); } catch { return 0; } };
  const places = g.menu(null).affordances.find((a) => a.act === 'act_walk')?.slots.place ?? [];
  return places.filter((p) => governorOf(engine, state, p)?.org === org).map((place) => ({ place, planned: minutesTo(place) })).sort((a, b) => b.planned - a.planned)[0];
}

test('1. 赶路跨过整拍时渴死（玩家真实入口）：推进停在死的那一分钟，回包带原因、已过分钟与原定分钟；人倒在路上，不在起点也不在目的地', async () => {
  const { g, who } = await open('c1-walk-die-');
  const { engine } = g;
  const tick = Number(ruleValue(engine.docData, 'health', 'tickMinutes'));
  // 走到下下个整拍前 25 分钟：此时按日需水量手算，把口渴定到 10.5 分钟后到致死线（同 alive1-perf 的 nearDeath）；再等 23 分钟，离整拍还有 2 分钟时动身。
  ok(g.advance((Math.floor(now(g) / tick) + 2) * tick - 25 - now(g)));
  assert.ok(severityOf(engine, g.state, who, THIRST) > 0n, '前提：身上有口渴');
  const perMinute = g.views.metabolismOf(who).water.base / (bodyView(engine, g.state, who).massKg.value * 0.2) / 1440;
  ok(tx(g, (t) => setSeverity(engine, g.state, who, THIRST, BigInt(Math.round((1 - perMinute * ((now(g) % tick) + 10.5)) * 1e8)), t)));
  ok(g.advance(23));
  assert.equal(g.state.terminated?.[who], undefined, '前提：整拍之前亏空还没结算，人还在');
  const far = farthestInTown(g, who);
  assert.ok(far !== undefined && far.planned >= 3, `前提：同聚落里有一处要走 3 分钟以上（最远 ${far?.planned}）`);
  const from = cellOf(g, who);
  const start = now(g);
  const logFrom = g.logBook.entries.length;
  const r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place: far.place }] });
  assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, 'E-ACT-CAPACITY', 2], JSON.stringify(r));
  assert.deepEqual(r.facts, { cause: String(ruleValue(engine.docData, 'death', 'terminalStatus')), elapsed: 2, planned: far.planned });
  assert.equal(now(g), start + 2, '时间停在死的那一分钟，没有把剩下的路空转完');
  assert.notEqual(g.state.terminated?.[who], undefined, '死已提交');
  assert.equal(g.state.activities?.[who], undefined, '活动记录已清');
  assert.equal(sameCell(cellOf(g, who), from), false, '人倒在走到的地方，不在起点那一格');
  assert.notEqual(placeOf(engine, g.state, who), far.place, '也没到目的地');
  const log = g.logBook.entries.slice(logFrom);
  assert.equal(log.filter((e) => e.verb === 'verb_entity_terminated' && e.payload.id === who).length, 1, '死亡事件恰一条');
  assert.deepEqual(failures(log, who).map((e) => e.code), ['E-ACT-CAPACITY'], '没做成恰记一条');
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('2. 做工中途料被拿走一部分：到期按实有的批数做，交回实做与原定批数；料全没了给带拒因的失败；都不留活动记录', async () => {
  const { g, who } = await miller('c1-craft-short-', 2 * PER_BATCH);
  const flour = sumOf(g, who, FLOUR);
  ok(startActivity(g.engine, g.state, craftOf(who, 2), who));
  leaveOats(g, who, PER_BATCH + PER_BATCH / 2);
  const part = settleNow(g, who);
  ok(part);
  assert.deepEqual([part.facts.batches, part.facts.asked], [1, 2], '够一批半的料只做成一批');
  assert.equal(sumOf(g, who, FLOUR) - flour, PER_BATCH * (1 - Number(part.facts.failed)), '做成的那一批出粉，做坏的不出');
  assert.equal(carried(g, who, OATS).reduce((n, a) => n + a.balance, 0), PER_BATCH / 2, '只扣一批的料');
  assert.equal(g.state.activities?.[who], undefined);
  // 再开一批，中途料全没了。
  giveOats(g, who, PER_BATCH);
  ok(startActivity(g.engine, g.state, craftOf(who, 1), who));
  leaveOats(g, who, 0);
  const none = settleNow(g, who);
  assert.deepEqual([none.ok, none.code, none.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_missing_input'], JSON.stringify(none));
  assert.equal(g.state.activities?.[who], undefined, '做不成也不留活动记录（随活动存着的熟练度一并没了）');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('3. 玩家做工（真实入口）：成功回包带上实做批数、做坏批数与原定批数', async () => {
  const { g, who } = await open('c1-craft-facts-');
  move(g, who, KITCHEN);
  giveOats(g, who, PER_BATCH);
  const flour = sumOf(g, who, FLOUR);
  const r = g.submitProposal({ effects: [{ op: 'craft', actor: who, recipe: POUND, batches: 1 }] });
  ok(r);
  assert.deepEqual([r.facts.batches, r.facts.asked], [1, 1]);
  assert.ok(r.facts.failed === 0 || r.facts.failed === 1);
  assert.equal(sumOf(g, who, FLOUR) - flour, PER_BATCH * (1 - Number(r.facts.failed)));
  assert.equal(g.state.activities?.[who], undefined);
});

test('4. 做工做到一半失去清醒：这件活就此打断，料没动、什么也没出，不留活动记录', async () => {
  const { g, who } = await miller('c1-craft-cut-', PER_BATCH);
  const flour = sumOf(g, who, FLOUR);
  const started = startActivity(g.engine, g.state, craftOf(who, 1), who);
  ok(started);
  assert.ok(started.minutes > 10, '前提：这批要做 10 分钟以上');
  assert.ok(Array.isArray(g.state.activities[who].held), '开工读到的熟练度随活动记录存着');
  ok(g.advance(10));
  const r = tx(g, (t) => addStatus(g.engine, g.state, who, ASLEEP, ASLEEP, t, now(g)));
  ok(r);
  assert.deepEqual(r.ended, [{ actor: who, code: 'E-ACT-CAPACITY', facts: { cause: ASLEEP, elapsed: 10, planned: started.minutes } }]);
  assert.equal(g.state.activities?.[who], undefined);
  assert.equal(carried(g, who, OATS).reduce((n, a) => n + a.balance, 0), PER_BATCH, '料还在');
  assert.equal(sumOf(g, who, FLOUR), flour, '没有产出');
  assert.equal(g.state.crafting, undefined, '没有另外的做工口袋');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5. 睡到一半睡眠状态没了：就在这一刻醒来，亏空结算到此刻，不留活动记录', async () => {
  const { g, residents } = await open('c1-sleep-cut-');
  const { engine, state } = g;
  ok(g.advance(420 - now(g)));
  const who = residents.find((id) => state.activities?.[id] === undefined && (sleepMinutes(engine, state, id) ?? 0) > 12);
  assert.ok(who !== undefined, '前提：有闲着又欠觉的居民');
  const started = startActivity(engine, state, { effects: [{ op: 'sleep', actor: who }] }, who);
  ok(started);
  ok(g.advance(5));
  assert.equal(state.statuses[who][ASLEEP].status, ASLEEP, '前提：还睡着');
  const r = tx(g, (t) => removeStatus(engine, state, who, ASLEEP, t));
  ok(r);
  assert.deepEqual(r.ended, [{ actor: who, code: 'E-ACT-CAPACITY', facts: { cause: ASLEEP, elapsed: 5, planned: started.minutes } }]);
  assert.equal(state.activities?.[who], undefined);
  assert.equal(state.statuses?.[who]?.[ASLEEP], undefined);
  assert.equal(state.needSettled[who], now(g), '亏空结算到醒来这一刻');
});

test('6. 做工进行到一半存读档：随活动存着的进行中数据原样回来；读档后接着做完，与不存读一口气做完的世界内容相同', async () => {
  const dir = root('c1-craft-save-');
  const g = await init(express.Router(), { saveRoot: dir });
  const pick = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(pick.slots.lodge.some((_, i) => g.act({ act: pick.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  const who = Object.keys(g.state.minds).sort().find((r) => g.state.activities?.[r] === undefined);
  assert.ok(who !== undefined, '前提：有闲着的居民');
  move(g, who, KITCHEN);
  giveOats(g, who, 6 * PER_BATCH);
  const started = startActivity(g.engine, g.state, craftOf(who, 6), who);
  ok(started);
  const due = g.state.activities[who].due;
  // 快照只在请求边界、每满 snapshotEveryEvents 条日志拍一个：一分钟一分钟地等，直到开工之后拍过一个快照（读档从它起复演）。
  const mark = g.logBook.base + g.logBook.entries.length;
  const shot = () => g.logBook.snapshots[g.logBook.snapshots.length - 1].atEntry;
  while (shot() < mark && now(g) < due - 2) ok(g.advance(1));
  assert.ok(shot() >= mark && now(g) < due, `前提：开工之后、做完之前拍过快照（这批要做 ${started.minutes} 分钟）`);
  const saved = saveSlot(g, 0);
  const back = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(back.saveDigest, saved.saveDigest);
  assert.ok(Array.isArray(back.state.activities[who].held), '随活动存着的熟练度读回来了');
  assert.equal(sorted(back.state.activities[who]), sorted(g.state.activities[who]));
  ok(g.advance(due - now(g)));
  ok(back.advance(due - now(back)));
  // 到期结算了：两边做工那件活动都不在了（居民做完接着做别的事，所以只断「不再是这件做工」），之后的世界内容相同。
  for (const w of [g, back]) assert.equal(w.state.activities?.[who]?.effects[0].op === 'craft', false, '做工那件活动到期结算了');
  assert.equal(sorted(back.state), sorted(g.state));
});

test('7. 手上的事没做完再做别的：被拒「正忙」，不花时间，手上的事不受影响', async () => {
  const { g, who } = await open('c1-busy-');
  const far = farthestInTown(g, who);
  assert.ok(far !== undefined && far.planned >= 1, '前提：有地方可走');
  ok(startActivity(g.engine, g.state, { effects: [{ op: 'walk', actor: who, place: far.place }] }, who));
  const before = JSON.stringify(g.state);
  const r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place: far.place }] });
  assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, 'E-ACT-BUSY', 0]);
  assert.equal(JSON.stringify(g.state), before, '状态与时钟都没动');
});

/**
 * 用真实的步行原语走到一处取用设施跟前：走得到的取用设施里，头一处随身容器装得下两件以上的（按世界数据挑，不写地名物名）。
 * 返回 {point 取用点, d 取得出的那种存量, take 把容器装满的取用原语与件数}。
 */
function atDrawPoint(g, who) {
  const { engine } = g;
  const places = (g.menu(null).affordances.find((a) => a.act === 'act_walk')?.slots.place ?? []).filter((p) => dimOrNull(engine, g.state, 'place', p, 'accessStock') !== null);
  for (const point of places) {
    ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: point }] }));
    const hit = drawnAt(engine, g.state, point).map((d) => ({ d, take: drawHere(engine, g.state, who, point, d) })).find((x) => x.take !== null && x.take.qty >= 2);
    if (hit !== undefined) return { point, ...hit };
  }
  return assert.fail('前提：走得到一处取用设施，随身容器装得下两件以上');
}

test('8. 打水到一半水被别人取走一部分：到期按实有的取，交回实取与原定件数；不留活动记录', async () => {
  const { g, who, residents } = await open('c1-take-short-');
  const { engine } = g;
  const { point, d, take } = atDrawPoint(g, who);
  const pair = takePairOfMaterial(engine, d.stock);
  const source = { unit: String(dim(engine, g.state, 'place', point, 'accessStock').value), stockResource: pair.stockResource, product: pair.product };
  const had = sumOf(g, who, pair.product);
  ok(startActivity(engine, g.state, { effects: [take.effect] }, who));
  // 开工之后别人把这处取到只剩「原定 − 1」件（账本唯一取用入口，记到另一个人名下）。
  const left = take.qty - 1;
  ok(tx(g, (t) => postStockTake(engine, g.state, { ...source, qty: stockTakeAvailable(engine, g.state, source) - left, holder: residents[0], reason: 'verb_take' }, t)));
  const out = settleNow(g, who);
  ok(out);
  assert.deepEqual(out.facts, { qty: left, asked: take.qty }, '按剩下的取，并说明原本要取几件');
  assert.equal(sumOf(g, who, pair.product) - had, left);
  assert.equal(stockTakeAvailable(engine, g.state, source), 0, '取空归零');
  assert.equal(g.state.activities?.[who], undefined);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('9. 经真宿主路由做工：成功回包按 wire-v1 带上结算事实（实做、做坏、原定批数）', async () => {
  const h = await startHost({ saveRoot: root('c1-wire-') });
  try {
    const g = h.world;
    const pick = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
    assert.ok(pick.slots.lodge.some((_, i) => g.act({ act: pick.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
    const who = g.menu(null).self.subject;
    move(g, who, KITCHEN);
    giveOats(g, who, PER_BATCH);
    const reply = (await menu(h.base, { payload: 'act', act: 'act_craft', targets: { recipe: POUND }, numbers: { batches: 1 } })).json;
    assert.equal(reply.result, 'ok', JSON.stringify(reply));
    assert.deepEqual([reply.facts.batches, reply.facts.asked], [1, 1], '回包经线协议核过（reply-result-v1），结算事实原样带回');
    assert.ok(reply.facts.failed === 0 || reply.facts.failed === 1);
    assert.ok(reply.advancedMinutes > 0);
  } finally { await h.close(); }
});

test('10. 喝到一半水少了：到期按剩下的喝，结算事实交回实际喝下与原本要的件数；玩家一口气喝完的成功回包同样带上（PR #144 移交的少喝少吃界面回传）', async () => {
  const { g, who } = await open('c1-sip-');
  const { engine } = g;
  const { d, take } = atDrawPoint(g, who);
  const drink = takePairOfMaterial(engine, d.stock).product;
  /** 用真实的取用原语打 qty 件（取用点上的东西经账本的取用入口到手，守恒有据）。 */
  const fetch = (qty) => ok(g.submitProposal({ effects: [{ ...take.effect, maxQty: qty }] }));
  const lose = (account, qty) => ok(tx(g, (t) => post(engine, g.state, { legs: [{ account, delta: -qty }, { sink: 'sink_loss', resource: drink, qty }], reason: 'verb_take' }, t)));
  // 前提：名下别无这种东西（有就记入损耗去处），喝到的只能是下面打来的。
  for (const a of lots(g, who, drink)) lose(a.account, a.balance);
  fetch(10);
  const asked = sumOf(g, who, drink);
  const named = lots(g, who, drink).find((a) => a.balance >= 4);
  assert.ok(asked >= 5 && named !== undefined, `前提：打到了 5 件以上（${asked}），其中一批不少于 4 件`);
  const started = startActivity(engine, g.state, { effects: [{ op: 'ingest', actor: who, account: named.account, qty: asked }] }, who);
  ok(started);
  assert.ok(started.minutes > 0, '前提：喝要花时间');
  lose(named.account, 4);
  const out = settleNow(g, who);
  ok(out);
  assert.deepEqual(out.facts, { qty: asked - 4, asked }, '中途少了 4 件：喝下剩下的，并说明原本要几件');
  assert.equal(sumOf(g, who, drink), 0);
  assert.equal(g.state.activities?.[who], undefined);
  // 玩家真实入口一口气喝完：成功回包带上同一份事实。
  fetch(3);
  const again = sumOf(g, who, drink);
  assert.ok(again > 0, '前提：又打到了');
  const r = g.submitProposal({ effects: [{ op: 'ingest', actor: who, account: lots(g, who, drink)[0].account, qty: again }] });
  ok(r);
  assert.deepEqual(r.facts, { qty: again, asked: again });
  assert.deepEqual(conservationCheck(engine, g.state), []);
});
