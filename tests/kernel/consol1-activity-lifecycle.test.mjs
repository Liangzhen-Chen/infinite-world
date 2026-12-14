// 收口一：唯一耗时活动生命周期（准入、开始、打断、结算）。真实开局、真实入口，不 mock、不改世界数据。
// 期望按规则手算：打断在引起它的那一笔写入里发生，已过分钟 = 此刻 − 开工分钟；做工到期按手上实有的料做最多的批数；
// 亏空只在整拍（rules.health.tickMinutes）、本人吃喝睡与等待收住的那一刻结算，所以赶路的人渴死在跨过整拍的那一分钟；赶路途中越过致死线、到了还没结死的人，开喝那一刻先结算判死。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim, dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { runTransaction, settleActivity, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { bodyOf, bodyView } from '../../server-plugin/rules/body/body.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { lotSpot, openAccount, post, takePairOfMaterial } from '../../server-plugin/rules/economy/ledger.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';
import { householdOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { landCell } from '../../server-plugin/rules/place/zone.mjs';
import { ASPECT, VIA, learn } from '../../server-plugin/rules/social/knowing.mjs';
import { landSeedKey } from '../../server-plugin/rules/travel/position.mjs';
import { counterOffer, postOffer, turnMinutes } from '../../server-plugin/rules/economy/offers.mjs';
import { drawHere, drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { onWaterAt } from '../../server-plugin/rules/place/heightfield.mjs';
import { inPlace, placeOf, zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf, isSettlementOrg, placesOf, ORG_KIND } from '../../server-plugin/rules/polity/govern.mjs';
import { sleepMinutes } from '../../server-plugin/rules/status/sleep.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { addStatus, removeStatus, setSeverity, severityOf } from '../../server-plugin/rules/status/status.mjs';
import { adjacentByRoad, roadBetween } from '../../server-plugin/rules/travel/routes.mjs';
import { walkedTo } from '../../server-plugin/rules/travel/trip.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { openWorld, rowsOf, saltCushion } from '../support/alive1-world.mjs';
import { express } from '../support/express.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { startHost, menu } from '../support/wire-host.mjs';
import { standsUntil } from '../support/offer-window.mjs';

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
const SLEEPY = 'status_sleepy';
const PUT = 'stowdir_put';
const PICK = 'stowdir_pick';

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
  // 原因是到了致死线的那条亏空（口渴）：判死之前先把手上的事按实收尾，收尾时说得出的原因就是它。
  assert.deepEqual(r.facts, { cause: THIRST, elapsed: 2, planned: far.planned });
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
  // 入睡那一刻亏空已结算到此刻：这就是睡前欠的睡眠债（占储备的比例）。
  const debt = () => Number(severityOf(engine, state, who, SLEEPY)) / 1e8;
  const owed = debt();
  ok(g.advance(5));
  assert.equal(state.statuses[who][ASLEEP].status, ASLEEP, '前提：还睡着');
  const r = tx(g, (t) => removeStatus(engine, state, who, ASLEEP, t));
  ok(r);
  assert.deepEqual(r.ended, [{ actor: who, code: 'E-ACT-CAPACITY', facts: { cause: ASLEEP, elapsed: 5, planned: started.minutes } }]);
  assert.equal(state.activities?.[who], undefined);
  assert.equal(state.statuses?.[who]?.[ASLEEP], undefined);
  assert.equal(state.needSettled[who], now(g), '亏空结算到醒来这一刻');
  // 手算（同 alive1-sleep 的规则）：睡着时睡眠债每天的净变化 =（日需睡眠 − 24）÷（日需睡眠 × 3），睡了 5 分钟就还 5 分钟的债；
  // 这 5 分钟若被当成醒着算，债反而每天涨 1 ÷ 3。
  const need = g.views.metabolismOf(who).sleep.base;
  const asleep = owed + (5 / 1440) * ((need - 24) / (3 * need));
  assert.ok(Math.abs(debt() - asleep) < 1e-6, `睡眠债 ${debt()}，按睡着 5 分钟手算应为 ${asleep}（睡前 ${owed}）`);
  assert.ok(debt() < owed, '睡了一会儿，债只会少不会多');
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
    assert.ok(reply.facts !== null && typeof reply.facts === 'object', `成功回包带结算事实 facts（丢了即在这里红，不等到下一行读它的属性时抛 TypeError）：${JSON.stringify(reply)}`);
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

test('11. 存放到期时这批货少了或人不在了：放下剩下的并说明原本要放几件；一件不剩、人被挪走都清楚地拒；都不留活动记录', async () => {
  const { g, who } = await miller('c1-stow-due-', PER_BATCH);
  const { engine } = g;
  const minutes = Number(Object(ruleValue(engine.docData, 'social', 'stow')).minutes);
  const stowOf = (account, qty, direction) => ({ actor: who, effects: [{ op: 'stow', actor: who, account, qty, direction }, { op: 'time', minutes }] });
  const placed = () => lots(g, who, OATS).filter((a) => lotSpot(engine, g.state, a.account) !== null);
  const onBody = () => carried(g, who, OATS).reduce((n, a) => n + a.balance, 0);
  // 放下 2000 件，花工夫的当口被拿走 1500 件：到期放下剩下的 500 件。
  const [lot] = carried(g, who, OATS);
  const started = startActivity(engine, g.state, stowOf(lot.account, PER_BATCH, PUT), who);
  ok(started);
  assert.equal(started.minutes, minutes, '前提：存放要花工夫');
  leaveOats(g, who, 500);
  const part = settleNow(g, who);
  ok(part);
  assert.deepEqual(part.facts, { qty: 500, asked: PER_BATCH });
  assert.deepEqual([onBody(), placed().reduce((n, a) => n + a.balance, 0)], [0, 500], '剩下的 500 件放在了脚下');
  assert.equal(g.state.activities?.[who], undefined);
  // 再放一批，中途一件不剩：没放成，拒因说得清，活动照常收尾。
  giveOats(g, who, 300);
  const [second] = carried(g, who, OATS);
  ok(startActivity(engine, g.state, stowOf(second.account, 300, PUT), who));
  leaveOats(g, who, 0);
  const none = settleNow(g, who);
  assert.deepEqual([none.ok, none.code, typeof none.facts?.reason], [false, 'E-ACT-PRECONDITION', 'string'], JSON.stringify(none));
  assert.equal(g.state.activities?.[who], undefined);
  // 拿起脚下那 500 件，伸手的当口人被挪走了：到期拿不到，货还在原处。
  const [down] = placed();
  ok(startActivity(engine, g.state, stowOf(down.account, 500, PICK), who));
  const elsewhere = placesOf(engine, g.state, String(governorOf(engine, g.state, KITCHEN)?.org)).find((p) => p !== KITCHEN && !inPlace(engine, g.state, cellOf(g, who), p) && engine.bake.footprints.cellsOf(p).length > 0);
  assert.ok(elsewhere !== undefined, '前提：同聚落另有一处屋子');
  move(g, who, elsewhere);
  const away = settleNow(g, who);
  assert.deepEqual([away.ok, away.code, typeof away.facts?.reason], [false, 'E-ACT-PRECONDITION', 'string'], JSON.stringify(away));
  assert.deepEqual([onBody(), placed().reduce((n, a) => n + a.balance, 0)], [0, 500], '没拿成，货还在原处');
  assert.equal(g.state.activities?.[who], undefined);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('12. 等待中失去清醒就该停表：等待不占人，停止判据与打断活动读同一个谓词（开等那一刻能不能自主行动，之后一变就停）', async () => {
  const { g, who } = await open('c1-wait-');
  const { engine } = g;
  // 等待那一条：没有槽、只有一个数（分钟）。
  const wait = g.menu(null).affordances.find((a) => Object.keys(a.slots).length === 0 && Object.keys(a.numbers).length === 1);
  assert.ok(wait !== undefined, '菜单里有等待');
  const [minutes] = Object.keys(wait.numbers);
  /** @type {any} */
  const plan = engine.resolveIntent(g.state, { act: wait.act, slots: {}, numbers: { [minutes]: 60 } });
  ok(plan);
  assert.equal(plan.proposal.actor, undefined, '只是等时间过去的人不占活动（李白 12-11 裁定 r6）');
  assert.equal(typeof plan.stopWhen, 'function');
  assert.equal(plan.stopWhen(g.state, now(g)), false, '醒着、没人找：不停');
  ok(tx(g, (t) => addStatus(engine, g.state, who, ASLEEP, ASLEEP, t, now(g))));
  assert.deepEqual(plan.stopWhen(g.state, now(g)), { cause: ASLEEP, planned: 60 }, '失去清醒：该停表，并说出原因（让他做不了主的那条状态）与原本要等的分钟');
  ok(tx(g, (t) => removeStatus(engine, g.state, who, ASLEEP, t)));
  assert.equal(plan.stopWhen(g.state, now(g)), false, '又清醒了：与开等时一样，不停');
  // 昏着开始等的人：醒过来的那一刻停。
  ok(tx(g, (t) => addStatus(engine, g.state, who, ASLEEP, ASLEEP, t, now(g))));
  /** @type {any} */
  const dozing = engine.resolveIntent(g.state, { act: wait.act, slots: {}, numbers: { [minutes]: 60 } });
  ok(dozing);
  assert.equal(dozing.stopWhen(g.state, now(g)), false);
  ok(tx(g, (t) => removeStatus(engine, g.state, who, ASLEEP, t)));
  assert.deepEqual(dozing.stopWhen(g.state, now(g)), { cause: ASLEEP, planned: 60 }, '醒了：停表，原因是刚结束的那条状态');
});

/**
 * 跨聚落的一趟：目的地取路网上直接相邻的另一个聚落里走得最久的一处屋子；起点取本聚落里的一处屋子，从那儿朝目的地走一分钟还没出本聚落（落位读口 walkedTo 交回的是格）。
 * 返回全程分钟 planned、走到对方驻地的分钟 toFar、尾段 tail = planned − toFar（真实数据里可以只有 1 分钟）、路网段里的一刻 mid（那一刻落位读口交回的是路网节点）与两头的聚落、驻地。
 * 只按统治边、路网、步行分钟与落位读口挑，不写地名。
 */
function crossTrip(g, who) {
  const { engine } = g;
  const settled = (p) => { const org = governorOf(engine, g.state, p)?.org; return org !== undefined && isSettlementOrg(engine, g.state, org) ? org : null; };
  const seatOf = (org) => String(dim(engine, g.state, ORG_KIND, org, 'seat').value);
  const minutesTo = (p) => { try { return walkMinutes(engine, g.state, who, p); } catch { return 0; } };
  const home = settled(String(placeOf(engine, g.state, who)));
  assert.ok(home !== null, '前提：人在一个聚落里');
  const seat = seatOf(home);
  const farSeat = adjacentByRoad(engine, seat).find((x) => { const o = settled(x); return o !== null && o !== home && seatOf(o) === x; });
  assert.ok(farSeat !== undefined, '前提：路网上有直接相邻的另一个聚落');
  const far = String(settled(farSeat));
  const houses = (org) => placesOf(engine, g.state, org).filter((p) => engine.bake.footprints.cellsOf(p).length > 0);
  const place = houses(far).map((p) => ({ p, m: minutesTo(p) })).sort((a, b) => b.m - a.m)[0]?.p;
  assert.ok(place !== undefined && minutesTo(place) > 0, '前提：对方聚落里有走得到的屋子');
  /** 这一趟走了 elapsed 分钟时落位读口交回什么（只读，用来挑时刻；断言都落在真打断之后的世界上）。 */
  const probe = (elapsed) => { const planned = minutesTo(place); return planned > elapsed ? Object(walkedTo(engine, g.state, { subject: who, place, start: now(g), elapsed, planned })) : {}; };
  const from = houses(home).find((p) => { move(g, who, p); return probe(1).pos !== undefined; });
  assert.ok(from !== undefined, '前提：本聚落里有一处屋子，从那儿朝对方走一分钟还没出本聚落');
  const planned = minutesTo(place);
  const toFar = minutesTo(farSeat);
  const tail = planned - toFar;
  const mid = Math.floor(toFar / 2);
  assert.ok(toFar > 2 && tail >= 1 && probe(mid).place !== undefined, `前提：走到一半在路网上，进了对方聚落还有路要走（全程 ${planned}，到对方驻地 ${toFar}，半程落位 ${JSON.stringify(probe(mid))}）`);
  return { home, far, seat, farSeat, place, planned, toFar, tail, mid };
}

/** 走向 place 走了 elapsed 分钟时失去清醒（真实的步行原语开始、时间真的过去、状态写者挂上睡着）；返回打断记录与落点格。 */
function collapseAfter(g, who, place, elapsed) {
  ok(startActivity(g.engine, g.state, { effects: [{ op: 'walk', actor: who, place }] }, who));
  ok(g.advance(elapsed));
  assert.notEqual(g.state.activities?.[who], undefined, '前提：还在路上');
  const r = tx(g, (t) => addStatus(g.engine, g.state, who, ASLEEP, ASLEEP, t, now(g)));
  ok(r);
  ok(tx(g, (t) => removeStatus(g.engine, g.state, who, ASLEEP, t)));
  return { ended: r.ended, landed: cellOf(g, who) };
}

test('13. 跨聚落赶路的头段、路网段与差一分钟走完时各倒下一次：头段落在本聚落地界里的露天格，路网段落在已走过的路网节点，差一分钟时没到目的地（落在对方地界的露天格或退回已走过的节点）；尾段直线另按细比例扫落位读口；都不前移、不落水、不进屋', async () => {
  const openAir = (g, pos, org, what) => {
    assert.deepEqual(g.engine.bake.footprints.claimantsAt(pos), [], `${what}：不在谁的屋子里`);
    assert.equal(onWaterAt(g.engine, g.state, pos), false, `${what}：不在水面上`);
    assert.equal(governorOf(g.engine, g.state, String(zoneAt(g.engine, g.state, pos)))?.org, org, `${what}：在该在的聚落地界里`);
  };
  // 头段：出本聚落的路上走了一分钟。
  {
    const { g, who } = await open('c1-cross-head-');
    const t = crossTrip(g, who);
    const from = cellOf(g, who);
    const elapsed = 1;
    const { ended, landed } = collapseAfter(g, who, t.place, elapsed);
    assert.deepEqual(ended, [{ actor: who, code: 'E-ACT-CAPACITY', facts: { cause: ASLEEP, elapsed, planned: t.planned } }]);
    assert.equal(sameCell(landed, from), false, '头段：不在起点那一格');
    openAir(g, landed, t.home, '头段');
    const rest = walkMinutes(g.engine, g.state, who, t.place);
    assert.ok(rest >= t.planned - elapsed && rest <= t.planned, `头段：剩 ${rest} 分钟，应在 [${t.planned - elapsed}, ${t.planned}]`);
  }
  // 路网段：两个驻地之间走到一半，落在已走过的路网节点上（没到对面）。
  {
    const { g, who } = await open('c1-cross-road-');
    const t = crossTrip(g, who);
    const from = cellOf(g, who);
    const elapsed = t.mid;
    const { ended, landed } = collapseAfter(g, who, t.place, elapsed);
    assert.equal(ended[0].facts.elapsed, elapsed);
    assert.equal(sameCell(landed, from), false, '路网段：不在起点那一格');
    const road = roadBetween(g.engine, g.state, t.seat, t.farSeat);
    const at = String(placeOf(g.engine, g.state, who));
    const stands = (node) => inPlace(g.engine, g.state, cellOf(g, who), node);
    assert.ok(road !== null && road.path !== undefined && road.path.some((node) => node !== t.farSeat && stands(node)) && !stands(t.farSeat), `路网段：落在路网节点上且没到对面（落在 ${at}，路 ${road?.path}）`);
    const rest = walkMinutes(g.engine, g.state, who, t.place);
    assert.ok(rest >= t.planned - elapsed, `路网段：剩 ${rest} 分钟，不少于 ${t.planned - elapsed}（没有白送路）`);
  }
  // 尾段：进了对方聚落之后的那条直线。真实数据里这一段可以短到 1 分钟，按整分钟打断不一定落得进去，所以分两步验：
  // 先用落位读口把最后这一截按细比例扫一遍（走到这条线上的每一个落点都合规矩），再在差一分钟走完时真打断一次。
  {
    const { g, who } = await open('c1-cross-tail-');
    const { engine } = g;
    const t = crossTrip(g, who);
    const road = roadBetween(engine, g.state, t.seat, t.farSeat);
    assert.ok(road !== null && road.path !== undefined, '前提：两个驻地之间有路');
    const FINE = 30;
    const whole = t.planned * FINE;
    let onTail = 0;
    for (let k = 1; k <= (t.tail + 1) * FINE; k += 1) {
      const spot = Object(walkedTo(engine, g.state, { subject: who, place: t.place, start: now(g), elapsed: whole - k, planned: whole }));
      if (spot.pos === undefined) { assert.ok(road.path.includes(spot.place), `差 ${k}/${FINE} 分钟：不在尾段直线上就在路网节点上（${JSON.stringify(spot)}）`); continue; }
      onTail += 1;
      openAir(g, spot.pos, t.far, `尾段细扫（差 ${k}/${FINE} 分钟）`);
      assert.equal(inPlace(engine, g.state, spot.pos, t.place), false, `尾段细扫（差 ${k}/${FINE} 分钟）：没走到的不算到`);
    }
    assert.ok(onTail > 0, '前提：细扫扫到了尾段直线上的落点');
    // 差一分钟走完时倒下：落位读口说是格，就落在对方地界里的露天格；说是节点（这一分钟还没进尾段直线），就退回那个已走过的路网节点。两种都没到目的地。
    const elapsed = t.planned - 1;
    const expected = Object(walkedTo(engine, g.state, { subject: who, place: t.place, start: now(g), elapsed, planned: t.planned }));
    const { ended, landed } = collapseAfter(g, who, t.place, elapsed);
    assert.deepEqual(ended, [{ actor: who, code: 'E-ACT-CAPACITY', facts: { cause: ASLEEP, elapsed, planned: t.planned } }]);
    assert.equal(inPlace(engine, g.state, landed, t.place), false, '差一分钟：没走到的不算到');
    assert.notEqual(onWaterAt(engine, g.state, landed), true, '差一分钟：不在水面上');
    if (expected.pos !== undefined) openAir(g, landed, t.far, '差一分钟（尾段直线上）');
    else assert.ok(road.path.includes(expected.place) && inPlace(engine, g.state, landed, expected.place), `差一分钟：退回已走过的路网节点（${JSON.stringify(expected)}）`);
    const rest = walkMinutes(engine, g.state, who, t.place);
    assert.ok(rest >= 1 && rest <= t.planned, `差一分钟：剩 ${rest} 分钟，应在 [1, ${t.planned}]`);
  }
});

test('14. 半路落位逐步细扫（同聚落里玩家菜单上走得到的去处均匀抽若干处，每条线切成若干步）：落点不在屋里、不在水面上、仍在本聚落地界里、没进目的地，越走越远不回头', async () => {
  const { g, who } = await open('c1-line-scan-');
  const { engine } = g;
  const org = String(governorOf(engine, g.state, String(placeOf(engine, g.state, who)))?.org);
  // 从屋里出发：挪进本聚落里一处有足迹的屋子（线上挨着起点的格多半还在屋里，落位得退到露天）。
  const house = placesOf(engine, g.state, org).find((p) => engine.bake.footprints.cellsOf(p).length > 0);
  assert.ok(house !== undefined, '前提：本聚落里有带足迹的屋子');
  move(g, who, house);
  const from = cellOf(g, who);
  const far2 = (pos) => (pos.x - from.x) ** 2 + (pos.y - from.y) ** 2;
  const STEPS = 8;
  const SAMPLE = 12;
  // 去处取玩家走路菜单上的（走不到的地点不在此列），只留本聚落的；多于 SAMPLE 处就按次序均匀抽。
  const minutesTo = (p) => { try { return walkMinutes(engine, g.state, who, p); } catch { return 0; } };
  const all = (g.menu(null).affordances.find((a) => a.act === 'act_walk')?.slots.place ?? []).filter((p) => governorOf(engine, g.state, p)?.org === org && !inPlace(engine, g.state, from, p) && minutesTo(p) > 0);
  const stride = Math.max(1, Math.ceil(all.length / SAMPLE));
  const targets = all.filter((_p, i) => i % stride === 0);
  assert.ok(targets.length > 1, `前提：本聚落里有不止一处走得到的去处（${all.length}）`);
  let landings = 0;
  let firsts = 0;
  for (const place of targets) {
    // 刚迈出去就倒下：把这条线越切越细，头一个落得下的格也得在露天（人是从屋里出发的，线上挨着起点的格多半还在屋里）。
    for (const fine of [4096, 1024, 256, 64, 16, 4, 2]) {
      const first = walkedTo(engine, g.state, { subject: who, place, start: now(g), elapsed: 1, planned: fine });
      if (first === null) continue;
      firsts += 1;
      assert.deepEqual(engine.bake.footprints.claimantsAt(Object(first).pos), [], `${place} 刚迈出去（1/${fine}）：不在屋里`);
      assert.equal(onWaterAt(engine, g.state, Object(first).pos), false, `${place} 刚迈出去（1/${fine}）：不在水面上`);
      break;
    }
    let reached = 0;
    for (let k = 1; k < STEPS; k += 1) {
      const spot = walkedTo(engine, g.state, { subject: who, place, start: now(g), elapsed: k, planned: STEPS });
      if (spot === null) { assert.equal(reached, 0, `${place} 第 ${k} 步：走出去之后不会又退回起点`); continue; }
      const pos = Object(spot).pos;
      assert.ok(pos !== undefined, `${place} 第 ${k} 步：同聚落的线上落的是格`);
      landings += 1;
      assert.deepEqual(engine.bake.footprints.claimantsAt(pos), [], `${place} 第 ${k} 步：不在屋里`);
      assert.equal(onWaterAt(engine, g.state, pos), false, `${place} 第 ${k} 步：不在水面上`);
      assert.equal(governorOf(engine, g.state, String(zoneAt(engine, g.state, pos)))?.org, org, `${place} 第 ${k} 步：仍在本聚落地界里`);
      assert.equal(inPlace(engine, g.state, pos, place), false, `${place} 第 ${k} 步：没进目的地`);
      assert.ok(far2(pos) >= reached, `${place} 第 ${k} 步：不比上一步离起点更近`);
      reached = far2(pos);
    }
  }
  assert.ok(landings > 0 && firsts > 0, `前提：扫到了半路的落点（${landings}）与刚迈出去的落点（${firsts}）`);
});

test('15. 到家放下锅罐与玩家存放同一个耗时原语：拿主意那一刻货不动，工夫花完才挪；放到一半失去清醒就此打断、货还在身上；醒来重放，到期落在家里', async () => {
  const { g, who } = await open('c1-home-tidy-');
  const { engine } = g;
  const home = placeOf(engine, g.state, who);
  const vessels = () => accountsOf(engine, g.state, who).filter((x) => x.balance > 0 && Object(g.state.activities?.[who]?.effects ?? []).some((e) => e.account === x.account));
  const onBody = () => accountsOf(engine, g.state, who).filter((x) => x.balance > 0 && lotSpot(engine, g.state, x.account) === null).map((x) => `${x.account}:${x.balance}`).sort();
  const atHome = () => accountsOf(engine, g.state, who).filter((x) => x.balance > 0 && lotSpot(engine, g.state, x.account) !== null && zoneAt(engine, g.state, lotSpot(engine, g.state, x.account)) === home).reduce((n, x) => n + x.balance, 0);
  const before = onBody();
  decide(engine, g.state, who, now(g));
  const effects = g.state.activities?.[who]?.effects ?? [];
  assert.ok(effects.length > 1 && effects.at(-1).op === 'time' && effects.slice(0, -1).every((e) => e.op === 'stow' && e.actor === who && e.direction === PUT),
    `前提：开局在自己住处、随身带着锅罐的人先放下（一条条 stow 加工夫）：${JSON.stringify(effects)}`);
  const { minutes } = Object(ruleValue(engine.docData, 'social', 'stow'));
  const planned = g.state.activities[who].due - now(g);
  assert.equal(planned, Number(minutes) * (effects.length - 1), '工夫 = 每件的存放分钟 × 件数（与玩家存放同一条规则值）');
  assert.deepEqual(onBody(), before, '拿主意那一刻货一件没动');
  const putting = vessels().map((x) => x.account);
  const qty = vessels().reduce((n, x) => n + x.balance, 0);
  assert.ok(qty > 0);
  const lying = atHome();
  // 放到一半失去清醒：这件事就此打断，货还在身上。
  const cut = tx(g, (t) => addStatus(engine, g.state, who, ASLEEP, ASLEEP, t, now(g)));
  ok(cut);
  assert.deepEqual(cut.ended, [{ actor: who, code: 'E-ACT-CAPACITY', facts: { cause: ASLEEP, elapsed: 0, planned } }]);
  assert.equal(g.state.activities?.[who], undefined);
  assert.deepEqual(onBody(), before, '被打断，货还在身上');
  decide(engine, g.state, who, now(g));
  assert.equal(g.state.activities?.[who], undefined, '不清醒的人不拿主意，也不会趁机把货挪了');
  assert.deepEqual(onBody(), before);
  // 醒来重放：到期那一分钟才落在家里。
  ok(tx(g, (t) => removeStatus(engine, g.state, who, ASLEEP, t)));
  decide(engine, g.state, who, now(g));
  const due = g.state.activities?.[who]?.due;
  assert.equal(due, now(g) + planned, '重新放，工夫照旧');
  if (planned > 1) {
    ok(g.advance(planned - 1));
    assert.deepEqual(onBody(), before, '差一分钟没到，货还在身上');
    ok(g.advance(1));
  } else ok(g.advance(planned));
  assert.deepEqual(onBody().filter((x) => putting.some((account) => x.startsWith(`${account}:`))), [], '放下的几件不在身上了');
  assert.equal(atHome(), lying + qty, '一件不少地落在家里');
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

/** 把时钟往后拨 minutes 分钟，不经调度器（同 settleNow 的写法）：这几分钟里别人什么也没做，眼前的数只由被测的这件事决定。 */
const skip = (g, minutes) => ok(tx(g, (t) => writePath(g.state, g.engine.P.clock_minute(), now(g) + minutes, t)));
/** 失去清醒（状态写者挂上睡着），交回这笔写入打断的那一件。 */
function knockOut(g, who) {
  const r = tx(g, (t) => addStatus(g.engine, g.state, who, ASLEEP, ASLEEP, t, now(g)));
  ok(r);
  assert.deepEqual(r.ended.map((e) => [e.actor, e.code]), [[who, 'E-ACT-CAPACITY']], '恰打断这一件');
  assert.equal(g.state.activities?.[who], undefined, '不留活动记录');
  return { facts: r.ended[0].facts, events: r.events ?? [] };
}
/** 这笔写入里的摄入事件：[谁, 实际吃喝的件数, 原本要的件数]。 */
const consumed = (events) => events.filter((e) => e.verb === 'verb_consume').map((e) => { const p = Object(e.payload); return [p.subject, p.qty, p.asked]; });
const comeTo = (g, who) => ok(tx(g, (t) => removeStatus(g.engine, g.state, who, ASLEEP, t)));
/** 各门技能的存储值。 */
const storedSkills = (g, who) => Object.fromEntries(Object.entries(g.state.skills?.[who] ?? {}).map(([k, v]) => [k, Number(Object(v).stored)]));

test('16. 两批做工做完第一批后失去清醒：做完的那一批照实落账（出一批的粉、扣一批的料、记一批的练习），没成形的第二批不扣料不出东西，与只做一批到期逐项相同；做完两批时料只剩一批半的只落一批', async () => {
  // 对照：同一位居民同一刻只做一批，做到到期。
  const one = await miller('c1-craft-one-', 2 * PER_BATCH);
  const skilled = storedSkills(one.g, one.who);
  ok(startActivity(one.g.engine, one.g.state, craftOf(one.who, 1), one.who));
  const whole = settleNow(one.g, one.who);
  ok(whole);
  const practised = storedSkills(one.g, one.who);
  assert.ok(Object.keys(practised).some((k) => practised[k] > (skilled[k] ?? 0)), '前提：做完一批有练习长进');
  // 两批：做完第一批的工夫后失去清醒（时间真的过去）。
  const { g, who } = await miller('c1-craft-half-', 2 * PER_BATCH);
  assert.equal(who, one.who, '前提：两个世界挑到同一位居民');
  const flour = sumOf(g, who, FLOUR);
  const started = startActivity(g.engine, g.state, craftOf(who, 2), who);
  ok(started);
  const elapsed = Math.ceil(started.minutes / 2);
  assert.ok(elapsed < started.minutes, '前提：做完第一批时第二批还没做完');
  ok(g.advance(elapsed));
  const cut = knockOut(g, who);
  assert.deepEqual(cut.facts, { batches: 1, failed: whole.facts.failed, asked: 2, cause: ASLEEP, elapsed, planned: started.minutes }, '做完一批、原本要两批（成败与只做一批的同一签）');
  assert.equal(sumOf(g, who, FLOUR) - flour, PER_BATCH * (1 - Number(cut.facts.failed)), '出一批的粉（做坏的不出）');
  assert.equal(carried(g, who, OATS).reduce((n, a) => n + a.balance, 0), PER_BATCH, '只扣一批的料，第二批的料原样还在');
  const got = storedSkills(g, who);
  assert.deepEqual(Object.keys(got).sort(), Object.keys(practised).sort());
  for (const k of Object.keys(practised)) assert.ok(Math.abs(got[k] - practised[k]) < 1e-9, `${k}：练习记一批（${got[k]}，只做一批到期的是 ${practised[k]}）`);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 醒来再开三批，做完两批的工夫时料只剩一批半：按够得着的料只落一批。
  comeTo(g, who);
  giveOats(g, who, 2 * PER_BATCH);
  const flour2 = sumOf(g, who, FLOUR);
  const again = startActivity(g.engine, g.state, craftOf(who, 3), who);
  ok(again);
  const two = Math.ceil((2 * again.minutes) / 3);
  assert.ok(two < again.minutes, '前提：做完两批时第三批还没做完');
  skip(g, two);
  leaveOats(g, who, PER_BATCH + PER_BATCH / 2);
  const short = knockOut(g, who);
  assert.deepEqual([short.facts.batches, short.facts.asked, short.facts.elapsed, short.facts.planned], [1, 3, two, again.minutes], '做完两批的工夫、料只够一批：落一批');
  assert.equal(sumOf(g, who, FLOUR) - flour2, PER_BATCH * (1 - Number(short.facts.failed)));
  assert.equal(carried(g, who, OATS).reduce((n, a) => n + a.balance, 0), PER_BATCH / 2, '只扣一批的料');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('17. 取到一半失去清醒：已取到手的整件照实落账并说明原本要取几件；那里已经空了的什么也取不到；都不留活动记录', async () => {
  const { g, who, residents } = await open('c1-take-cut-');
  const { engine } = g;
  const { point, d, take } = atDrawPoint(g, who);
  const pair = takePairOfMaterial(engine, d.stock);
  const source = { unit: String(dim(engine, g.state, 'place', point, 'accessStock').value), stockResource: pair.stockResource, product: pair.product };
  // 同一个取用原语，投入的分钟加倍：做到一半正好是原定分钟的一半。
  const effort = 2 * Number(take.effect.effortMinutes);
  const effect = { ...take.effect, effortMinutes: effort };
  const had = sumOf(g, who, pair.product);
  const there = stockTakeAvailable(engine, g.state, source);
  const started = startActivity(engine, g.state, { effects: [effect] }, who);
  ok(started);
  assert.equal(started.minutes, effort);
  const asked = Number(g.state.activities[who].held[0]);
  assert.ok(asked >= 2, `前提：打算取两件以上（${asked}）`);
  skip(g, effort / 2);
  const cut = knockOut(g, who);
  // 手算：一半的工夫取到一半的件数，向下取整。
  const half = Math.floor(asked / 2);
  assert.deepEqual(cut.facts, { qty: half, asked, cause: ASLEEP, elapsed: effort / 2, planned: effort });
  assert.equal(sumOf(g, who, pair.product) - had, half, '手上多出取到的整件');
  assert.equal(there - stockTakeAvailable(engine, g.state, source), half, '那里少了同样多');
  assert.deepEqual(conservationCheck(engine, g.state), []);
  // 醒来再取：取到一半时那里已经被别人取空，什么也取不到，只收尾。
  comeTo(g, who);
  const kept = sumOf(g, who, pair.product);
  const again = startActivity(engine, g.state, { effects: [effect] }, who);
  ok(again);
  ok(tx(g, (t) => postStockTake(engine, g.state, { ...source, qty: stockTakeAvailable(engine, g.state, source), holder: residents[0], reason: 'verb_take' }, t)));
  skip(g, effort / 2);
  const dry = knockOut(g, who);
  assert.deepEqual(dry.facts, { cause: ASLEEP, elapsed: effort / 2, planned: effort }, '没有取到的件数可报');
  assert.equal(sumOf(g, who, pair.product), kept);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('18. 喝到一半失去清醒：已喝下去的整件照实落账（货少了这么多、摄入事件记这么多），并说明原本要喝几件；刚端起来的、货已不在手边的什么也不动', async () => {
  const { g, who } = await open('c1-sip-cut-');
  const { engine } = g;
  const { d, take } = atDrawPoint(g, who);
  const drink = takePairOfMaterial(engine, d.stock).product;
  const lose = (account, qty) => ok(tx(g, (t) => post(engine, g.state, { legs: [{ account, delta: -qty }, { sink: 'sink_loss', resource: drink, qty }], reason: 'verb_take' }, t)));
  for (const a of lots(g, who, drink)) lose(a.account, a.balance);
  ok(g.submitProposal({ effects: [{ ...take.effect, maxQty: 900 }] }));
  const asked = sumOf(g, who, drink);
  const named = lots(g, who, drink)[0];
  const sip = (qty) => startActivity(engine, g.state, { effects: [{ op: 'ingest', actor: who, account: named.account, qty }] }, who);
  const started = sip(asked);
  ok(started);
  // 手算：水 1 件 1 克，喝的速率 0.3 千克每分钟（rules.body.intake），900 件要 3 分钟；喝了 1 分钟是 300 件。
  assert.deepEqual([asked, started.minutes], [900, 3], '前提：打到 900 件，喝完要 3 分钟');
  skip(g, 1);
  const cut = knockOut(g, who);
  assert.deepEqual(cut.facts, { qty: 300, asked: 900, cause: ASLEEP, elapsed: 1, planned: 3 });
  assert.equal(sumOf(g, who, drink), 600, '货少了喝下去的 300 件');
  assert.deepEqual(consumed(cut.events), [[who, 300, 900]], '摄入事件恰一条，记实际喝下的与原本要的');
  assert.deepEqual(conservationCheck(engine, g.state), []);
  // 刚端起来（一分钟没过）就失去清醒：一件都没喝完，什么也不动。
  comeTo(g, who);
  const rest = sip(600);
  ok(rest);
  const none = knockOut(g, who);
  assert.deepEqual(none.facts, { cause: ASLEEP, elapsed: 0, planned: rest.minutes });
  assert.equal(sumOf(g, who, drink), 600);
  assert.deepEqual(consumed(none.events), []);
  // 喝到一半货被拿光：没有可喝的，只收尾。
  comeTo(g, who);
  ok(sip(600));
  for (const a of lots(g, who, drink)) lose(a.account, a.balance);
  skip(g, 1);
  const gone = knockOut(g, who);
  assert.deepEqual(gone.facts, { cause: ASLEEP, elapsed: 1, planned: rest.minutes });
  assert.deepEqual(consumed(gone.events), []);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('19. 就着水源喝到一半失去清醒：已喝下去的整件照实落账（水源少了这么多），并说明原本要喝几件', async () => {
  const { g, who } = await open('c1-source-cut-');
  const { engine } = g;
  const { point, d } = atDrawPoint(g, who);
  const pair = takePairOfMaterial(engine, d.stock);
  const source = { unit: String(dim(engine, g.state, 'place', point, 'accessStock').value), stockResource: pair.stockResource, product: pair.product };
  const there = stockTakeAvailable(engine, g.state, source);
  const held = sumOf(g, who, pair.product);
  const started = startActivity(engine, g.state, { effects: [{ op: 'ingest.stock', actor: who, place: point, stock: d.stock, qty: 600 }] }, who);
  ok(started);
  // 手算：600 件 × 1 克 ÷ 0.3 千克每分钟 = 2 分钟；喝了 1 分钟是 300 件。
  assert.equal(started.minutes, 2, '前提：喝 600 件要 2 分钟');
  skip(g, 1);
  const cut = knockOut(g, who);
  assert.deepEqual(cut.facts, { qty: 300, asked: 600, cause: ASLEEP, elapsed: 1, planned: 2 });
  assert.equal(there - stockTakeAvailable(engine, g.state, source), 300, '水源少了喝下去的 300 件');
  assert.equal(sumOf(g, who, pair.product), held, '不经手上的容器');
  assert.deepEqual(consumed(cut.events), [[who, 300, 600]]);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('20. 睡着的人被弄醒的那一刻亏空结算到致死线：死照样提交，弄醒这笔写入不报错，活动记录已清，不留睡着的状态', async () => {
  const { g, residents } = await open('c1-wake-die-');
  const { engine, state } = g;
  ok(g.advance(420 - now(g)));
  const who = residents.find((id) => state.activities?.[id] === undefined && (sleepMinutes(engine, state, id) ?? 0) > 12);
  assert.ok(who !== undefined, '前提：有闲着又欠觉的居民');
  const started = startActivity(engine, state, { effects: [{ op: 'sleep', actor: who }] }, who);
  ok(started);
  // 入睡那一刻亏空已结算到此刻。把口渴定到致死线前最后一格（10⁸ 标度差 1）：睡着也照常失水，再过 5 分钟结算就到线。
  ok(tx(g, (t) => {
    if (state.statuses?.[who]?.[THIRST] === undefined) addStatus(engine, state, who, THIRST, THIRST, t, now(g));
    setSeverity(engine, state, who, THIRST, 99999999n, t);
  }));
  assert.notEqual(state.activities?.[who], undefined, '前提：还睡着（定严重度没有把人弄醒）');
  ok(g.advance(5));
  assert.equal(state.terminated?.[who], undefined, '前提：亏空还没结算到这一刻，人还在');
  const r = tx(g, (t) => removeStatus(engine, state, who, ASLEEP, t));
  ok(r);
  assert.deepEqual(r.ended, [{ actor: who, code: 'E-ACT-CAPACITY', facts: { cause: ASLEEP, elapsed: 5, planned: started.minutes } }]);
  assert.notEqual(state.terminated?.[who], undefined, '结算到这一刻人已经渴死：死已提交');
  assert.equal(state.activities?.[who], undefined);
  assert.equal(state.statuses?.[who]?.[ASLEEP], undefined, '人没了，状态已清');
  assert.deepEqual(conservationCheck(engine, state), []);
});

test('21. 放下后记到别人名下（stow 的 to）只认同户或授权的名分，玩家与居民同一条规则：记到无关的人、已经没了的人名下都拒，货不动；拿起不许带 to', async () => {
  const { g, who, residents } = await open('c1-stow-to-');
  const { engine } = g;
  // 游戏自己排出来的放下原语（到家安顿），拿第一条来试。
  decide(engine, g.state, who, now(g));
  const first = (g.state.activities?.[who]?.effects ?? []).find((e) => e.op === 'stow');
  assert.ok(first !== undefined && first.to === undefined, `前提：没有家户的人放下的东西记在自己名下（${JSON.stringify(first)}）`);
  knockOut(g, who);
  comeTo(g, who);
  const kind = accountsOf(engine, g.state, who).find((a) => a.account === first.account)?.resource;
  const onBody = () => carried(g, who, kind).reduce((n, a) => n + a.balance, 0);
  const had = onBody();
  assert.ok(typeof kind === 'string' && had >= Number(first.qty) && Number(first.qty) >= 1, '前提：这件还在身上');
  const put = (to) => g.submitProposal({ effects: [{ ...first, to }] });
  const [stranger, gone] = residents;
  const refused = put(stranger);
  assert.deepEqual([refused.ok, refused.code, refused.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_not_yours'], JSON.stringify(refused));
  assert.equal(onBody(), had, '被拒，货不动');
  // 人没了：无主之物谁都拿得走，但东西不能再记到他名下。
  ok(g.submitProposal({ effects: [{ op: 'destroy', entity: gone }] }));
  assert.notEqual(g.state.terminated?.[gone], undefined, '前提：这位居民已经没了');
  const dead = put(gone);
  assert.deepEqual([dead.ok, dead.code, dead.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_not_yours'], JSON.stringify(dead));
  assert.equal(onBody(), had);
  // 拿起不许带 to：参数错，不是世界拒绝。
  ok(g.submitProposal({ effects: [first] }));
  assert.equal(onBody(), had - Number(first.qty), '前提：不带 to 照常放下');
  const pick = g.submitProposal({ effects: [{ ...first, direction: PICK, to: stranger }] });
  assert.deepEqual([pick.ok, pick.code], [false, 'E-EFF-PARAM'], JSON.stringify(pick));
  assert.equal(onBody(), had - Number(first.qty));
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

/** 每分钟涨多少口渴（占储备的比例）：日需水量 ÷（体重 × 0.2）÷ 1440（同用例 1 与 alive1-perf 的手算前提）。 */
const thirstPerMinute = (g, who) => g.views.metabolismOf(who).water.base / (bodyView(g.engine, g.state, who).massKg.value * 0.2) / 1440;
/** 把口渴定到「再过 ticks 个整拍恰到致死线」：没有结算记录时亏空从上一个整拍起算，每拍涨一整拍的量；多留半分钟避开取整。 */
function thirstLethalAfter(g, who, ticks) {
  const tick = Number(ruleValue(g.engine.docData, 'health', 'tickMinutes'));
  assert.equal(g.state.needSettled?.[who], undefined, '前提：两拍之间没有结算记录，亏空从上一个整拍起算');
  ok(tx(g, (t) => {
    if (g.state.statuses?.[who]?.[THIRST] === undefined) addStatus(g.engine, g.state, who, THIRST, THIRST, t, now(g));
    setSeverity(g.engine, g.state, who, THIRST, BigInt(Math.round((1 - thirstPerMinute(g, who) * (tick * ticks - 0.5)) * 1e8)), t);
  }));
}

test('22. 做满工时、恰在到期那一分钟倒下：两批都算做完（已过分钟封顶在原定分钟，不因差一步结算就一件不得）——失去清醒落袋两批；到期分钟落在整拍上、该整拍渴死同样落袋两批', async () => {
  // 一、失去清醒：时钟拨到到期那一分钟、还没轮到结算，这时倒下。
  {
    const { g, who } = await miller('c1-craft-due-cut-', 2 * PER_BATCH);
    const flour = sumOf(g, who, FLOUR);
    const started = startActivity(g.engine, g.state, craftOf(who, 2), who);
    ok(started);
    skip(g, started.minutes);
    const cut = knockOut(g, who);
    assert.deepEqual([cut.facts.batches, cut.facts.asked, cut.facts.elapsed, cut.facts.planned], [2, 2, started.minutes, started.minutes], '工夫花满了：两批都落袋');
    assert.equal(sumOf(g, who, FLOUR) - flour, PER_BATCH * (2 - Number(cut.facts.failed)), '出两批的粉（做坏的不出）');
    assert.equal(carried(g, who, OATS).reduce((n, a) => n + a.balance, 0), 0, '两批的料都扣了');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  }
  // 二、整拍渴死（玩家真实入口、调度器的真实次序：先走时钟、跑整拍钩子，再结算到期的活动）。
  {
    const { g, who } = await open('c1-craft-due-die-');
    const { engine } = g;
    const tick = Number(ruleValue(engine.docData, 'health', 'tickMinutes'));
    move(g, who, KITCHEN);
    giveOats(g, who, 2 * PER_BATCH);
    const two = craftOf(who, 2);
    /** 量出此刻两批要做多久：开了就打断（一批没做完，什么也不动）。 */
    const measure = () => {
      const probe = startActivity(engine, g.state, two, who);
      ok(probe);
      const idle = knockOut(g, who);
      assert.deepEqual([idle.facts.elapsed, idle.facts.batches], [0, undefined], '前提：量工时不留痕');
      comeTo(g, who);
      return probe.minutes;
    };
    // 口渴定到「这段工时跨过的最后一个整拍（即到期那一拍）恰到致死线」。口渴的档会拖慢手艺，所以先定口渴再量工时；跨几拍随工时定，量两遍对上为止。
    thirstLethalAfter(g, who, 1);
    const beats = Math.ceil(measure() / tick);
    thirstLethalAfter(g, who, beats);
    const planned = measure();
    assert.equal(Math.ceil(planned / tick), beats, `前提：两批 ${planned} 分钟，跨 ${beats} 个整拍`);
    // 把时钟拨到「开工时刻 + 工时」恰是整拍的那一分钟。
    skip(g, (tick - ((now(g) + planned) % tick)) % tick);
    assert.equal((now(g) + planned) % tick, 0, '前提：到期分钟落在整拍上');
    const start = now(g);
    const r = g.submitProposal({ effects: two.effects });
    assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, 'E-ACT-CAPACITY', planned], JSON.stringify(r));
    assert.equal(now(g), start + planned);
    assert.notEqual(g.state.terminated?.[who], undefined, '这一拍渴死了');
    assert.deepEqual([r.facts.batches, r.facts.asked, r.facts.cause, r.facts.elapsed, r.facts.planned], [2, 2, THIRST, planned, planned], '工夫花满了、恰在到期那一分钟渴死：两批都落袋');
    assert.equal(g.state.activities?.[who], undefined);
    assert.deepEqual(conservationCheck(engine, g.state), []);
  }
});

/** 一件水对这个人口渴的缓解（占储备的比例）：件质量 × 水的含水率 × 本物种食性对水的利用比例 ÷（体重 × 词表 bneed_water 的储备系数）。只读数据表与身体事实（同 econ-salt-rules 的手算）。 */
function waterRelief(g, who, pieces) {
  const json = (path) => JSON.parse(readFileSync(new URL(`../../world/ontology/dimensions/${path}`, import.meta.url), 'utf8'));
  const families = json('_vocab.json').families;
  const water1 = json('item.json').rows.item_water;
  const water = json('material.json').rows[water1.material[0].materialRef];
  const diets = json('species.json').rows[bodyOf(g.engine, g.state, who).speciesId].diet;
  const taken = Math.max(...diets.map((d) => families.diet.entries[d].assimilation.bySubstance[water.substance] ?? families.diet.entries[d].assimilation.other));
  const reserve = Object.values(families).map((f) => Object(f).entries?.bneed_water).find(Boolean).reserveDaysRX;
  const perKg = Number(/^subject\.massKg \* ([0-9.]+) \/ need0$/.exec(reserve)[1]);
  return (pieces * water1.massKg * water.moisture * taken) / (bodyView(g.engine, g.state, who).massKg.value * perKg);
}

/** 走到取用点、把时钟拨到整拍前 2 分钟，就着水源开喝 900 件（3 分钟），再把口渴定到这一拍恰到致死线。 */
async function sippingAcrossTick(tag) {
  const { g, who, residents } = await open(tag);
  const { engine } = g;
  const tick = Number(ruleValue(engine.docData, 'health', 'tickMinutes'));
  const { point, d } = atDrawPoint(g, who);
  const pair = takePairOfMaterial(engine, d.stock);
  const source = { unit: String(dim(engine, g.state, 'place', point, 'accessStock').value), stockResource: pair.stockResource, product: pair.product };
  skip(g, (2 * tick - 2 - (now(g) % tick)) % tick);
  assert.equal(now(g) % tick, tick - 2, '前提：离整拍还有 2 分钟');
  const started = startActivity(engine, g.state, { effects: [{ op: 'ingest.stock', actor: who, place: point, stock: d.stock, qty: 900 }] }, who);
  ok(started);
  // 手算：900 件 × 1 克 ÷ 0.3 千克每分钟 = 3 分钟；到整拍喝了 2 分钟是 600 件。
  assert.equal(started.minutes, 3, '前提：喝 900 件要 3 分钟');
  thirstLethalAfter(g, who, 1);
  assert.notEqual(g.state.activities?.[who], undefined, '前提：定口渴没有打断这一口');
  return { g, who, residents, source, mark: g.logBook.entries.length };
}

test('23. 喝到一半跨整拍、这一拍口渴到了致死线：已喝下肚的整口先结算，救得回来就不死，喝下去的不被整拍算好的旧数盖回去；水中途没了、没有喝下去的可算，仍在致死线上才死', async () => {
  // 一、喝下去的 600 件救了命。
  {
    const { g, who, source, mark } = await sippingAcrossTick('c1-sip-tick-');
    const { engine } = g;
    const there = stockTakeAvailable(engine, g.state, source);
    ok(g.advance(2));
    assert.equal(g.state.terminated?.[who], undefined, '已喝下肚的先结算：没到致死线，人还在');
    assert.equal(g.state.activities?.[who], undefined, '这一口在整拍那一分钟按实收尾');
    assert.equal(there - stockTakeAvailable(engine, g.state, source), 600, '水源少了喝下去的 600 件');
    const log = g.logBook.entries.slice(mark);
    assert.deepEqual(consumed(log.filter((e) => e.ok === true)), [[who, 600, 900]], '摄入事件恰一条');
    assert.deepEqual(failures(log, who).map((e) => e.code), ['E-ACT-CAPACITY'], '这一口没喝完，恰记一条');
    assert.equal(log.filter((e) => e.verb === 'verb_entity_terminated').length, 0);
    // 手算：整拍把口渴推到致死线（1），喝下的 600 件在这之上减掉；不被整拍算好的旧数盖回去。
    const want = 1 - waterRelief(g, who, 600);
    const got = Number(severityOf(engine, g.state, who, THIRST)) / 1e8;
    assert.ok(Math.abs(got - want) < 1e-5, `口渴 ${got}，手算应为 ${want}`);
    assert.deepEqual(conservationCheck(engine, g.state), []);
  }
  // 二、喝到一半水源被取空：没有喝下去的可算，仍在致死线上，照死。
  {
    const { g, who, residents, source, mark } = await sippingAcrossTick('c1-sip-tick-dry-');
    const { engine } = g;
    ok(tx(g, (t) => postStockTake(engine, g.state, { ...source, qty: stockTakeAvailable(engine, g.state, source), holder: residents[0], reason: 'verb_take' }, t)));
    ok(g.advance(2));
    assert.notEqual(g.state.terminated?.[who], undefined, '没有喝下去的可算：这一拍渴死');
    const log = g.logBook.entries.slice(mark);
    assert.deepEqual(consumed(log.filter((e) => e.ok === true)), []);
    assert.equal(log.filter((e) => e.verb === 'verb_entity_terminated' && Object(e.payload).id === who).length, 1, '死亡事件恰一条');
    assert.deepEqual(conservationCheck(engine, g.state), []);
  }
});

test('24. 居民到家把该归户的货交给家户：与玩家存放同一个耗时原语（to 记到家户名下），拿主意那一刻货不落户、在场家人的扑空不提前清；放到一半失去清醒货还在身上；工夫花完货才落户，这一笔才清在场家人的扑空', async () => {
  const { g, residents } = await open('c1-home-hand-');
  const { engine } = g;
  const SALT = 'res_salt';
  const homeOf = (r) => rowsOf(g)[r].homePlace;
  const free = (r) => g.state.activities?.[r] === undefined && awake(engine, g.state, r).ok;
  const kinOf = (r) => householdOf(engine, g.state, r).members.find((m) => m !== r && free(m) && placeOf(engine, g.state, m) === homeOf(r));
  const who = residents.find((r) => free(r) && placeOf(engine, g.state, r) === homeOf(r) && householdOf(engine, g.state, r).house !== null && kinOf(r) !== undefined);
  assert.ok(who !== undefined, '前提：有在自己住处、手上没事、有家人同在家的居民');
  const kin = String(kinOf(who));
  const { house, members } = householdOf(engine, g.state, who);
  const home = homeOf(who);
  const salt = (holder) => accountsOf(engine, g.state, holder).filter((a) => a.resource === SALT && a.balance > 0);
  // 前提（同 econ-household-share）：全户的盐清掉、本人各条亏空清零，再给他三倍于全户要留的盐——该归户的是全户要留的那一份。
  ok(tx(g, (t) => {
    for (const holder of [house, ...members]) for (const a of salt(holder)) post(engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: SALT, qty: a.balance }], reason: 'verb_take' }, t);
    for (const status of ['status_hungry', 'status_starving', THIRST, SLEEPY, 'status_salt_deficit']) {
      if (g.state.statuses?.[who]?.[status] === undefined) addStatus(engine, g.state, who, status, status, t, now(g));
      setSeverity(engine, g.state, who, status, 0n, t);
    }
  }));
  const need = saltCushion(g, who);
  assert.ok(need >= 1, '前提：全户要留一份盐');
  ok(tx(g, (t) => {
    const account = openAccount(engine, g.state, who, { kind: SALT }, 'purpose_general', t);
    post(engine, g.state, { legs: [{ source: 'src_genesis', resource: SALT, qty: need * 3 }, { account, delta: need * 3 }], reason: 'verb_grant' }, t);
  }));
  // 家里人正缺着盐（不缺的人拿主意时自己就会忘掉扑空，看不出是不是这一笔清的），对这一处记着扑空。
  ok(tx(g, (t) => {
    if (g.state.statuses?.[kin]?.status_salt_deficit === undefined) addStatus(engine, g.state, kin, 'status_salt_deficit', 'status_salt_deficit', t, now(g));
    setSeverity(engine, g.state, kin, 'status_salt_deficit', 80000000n, t);
  }));
  ok(tx(g, (t) => learn(engine, g.state, kin, home, ASPECT.tries, { v: { ...(g.state.knowing?.[kin]?.[home]?.tries?.v ?? {}), bneed_salt: { item: 'item_salt', won: 0, lost: 1, stuck: 2 } }, at: now(g), got: now(g), via: VIA.did, n: 0 }, t)));
  const stuck = () => g.state.knowing?.[kin]?.[home]?.tries?.v?.bneed_salt?.stuck;
  const atHome = () => salt(house).filter((a) => lotSpot(engine, g.state, a.account) !== null).reduce((n, a) => n + a.balance, 0);
  const onBody = () => salt(who).filter((a) => lotSpot(engine, g.state, a.account) === null).reduce((n, a) => n + a.balance, 0);
  assert.deepEqual([atHome(), onBody(), stuck()], [0, need * 3, 2], '前提：家里没盐，盐都在他身上，家里人记着扑空');
  // 拿主意：开始一件放下的事（一条条 stow、记到家户名下，末尾是工夫），货不动、扑空不清。
  decide(engine, g.state, who, now(g));
  const effects = g.state.activities?.[who]?.effects ?? [];
  assert.ok(effects.length > 1 && effects.at(-1).op === 'time' && effects.slice(0, -1).every((e) => e.op === 'stow' && e.actor === who && e.direction === PUT && e.to === house),
    `归户走的是与玩家同一个 stow 原语、记到家户名下：${JSON.stringify(effects)}`);
  const qty = effects.slice(0, -1).reduce((n, e) => n + Number(e.qty), 0);
  const { minutes } = Object(ruleValue(engine.docData, 'social', 'stow'));
  const planned = g.state.activities[who].due - now(g);
  assert.equal(planned, Number(minutes) * (effects.length - 1), '工夫 = 每件的存放分钟 × 件数');
  assert.ok(qty >= 1 && qty <= need * 3);
  assert.deepEqual([atHome(), onBody(), stuck()], [0, need * 3, 2], '拿主意那一刻货没落户，家里人的扑空没有提前清');
  // 放到一半失去清醒：货还在身上，扑空照旧。
  const cut = knockOut(g, who);
  assert.deepEqual(cut.facts, { cause: ASLEEP, elapsed: 0, planned });
  assert.deepEqual([atHome(), onBody(), stuck()], [0, need * 3, 2], '被打断：货没落户，扑空不清');
  // 醒来重放，做到到期：货落户，这一笔清掉在场家人的扑空。
  comeTo(g, who);
  decide(engine, g.state, who, now(g));
  const due = g.state.activities?.[who]?.due;
  assert.equal(due, now(g) + planned, '重新放，工夫照旧');
  ok(g.advance(planned));
  assert.deepEqual([atHome(), onBody()], [qty, need * 3 - qty], '工夫花完，该归户的落在家里、记在家户名下，其余还在身上');
  assert.equal(stuck(), undefined, '货落户的那一笔里，在场的家里人忘掉了对这一处的扑空');
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('25. 水面的判定对真实水格成立：世界数据里各处地表水体落得进去的格都判为水面，人站着的格不是', async () => {
  const { g, who } = await open('c1-water-cells-');
  const { engine } = g;
  // 哪些水体种类算地表水：区格地形类里带水体条件的那些（与 onWaterAt 读同一张表的数据，判定各走各的）。
  const surface = new Set(engine.bake.heightfield.cellClasses.flatMap(([, rule]) => rule.waterAny));
  assert.ok(surface.size > 0, '前提：数据里登记了地表水的种类');
  const waters = [...engine.bake.placeTree.parentOf.keys()].sort().filter((place) => surface.has(String(dimOrNull(engine, g.state, 'place', place, 'waterKind')?.value)));
  assert.ok(waters.length > 0, '前提：世界数据里有地表水体');
  let wet = 0;
  for (const place of waters) {
    let pos = null;
    try { pos = landCell(engine, g.state, { place, kind: engine.bake.placeTree.kind, seedKey: landSeedKey(engine, g.state, place, 0), coarse: true }); } catch { continue; }
    wet += 1;
    assert.equal(onWaterAt(engine, g.state, pos), true, `${place} 里的格是水面`);
  }
  assert.ok(wet > 0, `前提：至少一处地表水体落得进格（共 ${waters.length} 处）`);
  assert.equal(onWaterAt(engine, g.state, cellOf(g, who)), false, '人站着的格不是水面');
});

/** 把口渴定到「再过 minutes 分钟恰到致死线」（不跨整拍；没有结算记录时亏空从上一个整拍起算；多留半分钟避开取整）。 */
function thirstLethalIn(g, who, minutes) {
  const tick = Number(ruleValue(g.engine.docData, 'health', 'tickMinutes'));
  assert.equal(g.state.needSettled?.[who], undefined, '前提：两拍之间没有结算记录，亏空从上一个整拍起算');
  assert.ok((now(g) % tick) + minutes < tick, '前提：这段时间不跨整拍');
  ok(tx(g, (t) => {
    if (g.state.statuses?.[who]?.[THIRST] === undefined) addStatus(g.engine, g.state, who, THIRST, THIRST, t, now(g));
    setSeverity(g.engine, g.state, who, THIRST, BigInt(Math.round((1 - thirstPerMinute(g, who) * ((now(g) % tick) + minutes - 0.5)) * 1e8)), t);
  }));
}
/** 口渴之外的各条亏空清零（只看口渴这一条：别的需要从零起，几百分钟内到不了下一档）。 */
const calm = (g, who) => ok(tx(g, (t) => {
  for (const status of ['status_hungry', 'status_starving', SLEEPY, 'status_salt_deficit']) {
    if (g.state.statuses?.[who]?.[status] === undefined) addStatus(g.engine, g.state, who, status, status, t, now(g));
    setSeverity(g.engine, g.state, who, status, 0n, t);
  }
}));
/** 把时钟拨到离上一个整拍 100 分钟处（不在整拍附近）。 */
const midTick = (g) => { const tick = Number(ruleValue(g.engine.docData, 'health', 'tickMinutes')); skip(g, (tick + 100 - (now(g) % tick)) % tick); };

test('26. 卡在致死线上、不在整拍把水喝完：亏空先结算到这一刻（不先判死），喝下去的生效之后再判——口渴压回线下，人活着、水扣了 900 件；吃的是不解渴的干粮，照死（粮是吃下去了的）', async () => {
  // 一、就着水源喝 900 件（3 分钟），喝完那一分钟亏空恰到致死线。
  {
    const { g, who } = await open('c1-sip-line-');
    const { engine } = g;
    const { point, d } = atDrawPoint(g, who);
    const pair = takePairOfMaterial(engine, d.stock);
    const source = { unit: String(dim(engine, g.state, 'place', point, 'accessStock').value), stockResource: pair.stockResource, product: pair.product };
    midTick(g);
    const started = startActivity(engine, g.state, { effects: [{ op: 'ingest.stock', actor: who, place: point, stock: d.stock, qty: 900 }] }, who);
    ok(started);
    assert.equal(started.minutes, 3, '前提：喝 900 件要 3 分钟（900 克 ÷ 0.3 千克每分钟）');
    thirstLethalIn(g, who, started.minutes);
    const there = stockTakeAvailable(engine, g.state, source);
    const mark = g.logBook.entries.length;
    ok(g.advance(started.minutes));
    assert.equal(g.state.terminated?.[who], undefined, '喝完了：口渴压回致死线下，人活着');
    assert.equal(g.state.activities?.[who], undefined);
    assert.equal(there - stockTakeAvailable(engine, g.state, source), 900, '水扣了 900 件');
    const log = g.logBook.entries.slice(mark);
    assert.deepEqual(consumed(log.filter((e) => e.ok === true)), [[who, 900, 900]], '摄入事件恰一条，900 件都喝下了');
    assert.deepEqual(failures(log, who), [], '这一口照常做完，没有记失败');
    // 手算：到期先结算亏空——恰到致死线（1），喝下的 900 件在这之上减掉。
    const want = 1 - waterRelief(g, who, 900);
    const got = Number(severityOf(engine, g.state, who, THIRST)) / 1e8;
    assert.ok(Math.abs(got - want) < 1e-5, `口渴 ${got}，手算应为 ${want}`);
    assert.deepEqual(conservationCheck(engine, g.state), []);
  }
  // 二、对照：吃 140 件燕麦（干粮不供水：数据里只有可饮的材料才解渴），吃完那一分钟亏空恰到致死线——粮吃下去了，渴死照判。
  {
    const { g, who } = await open('c1-dry-line-');
    const { engine } = g;
    giveOats(g, who, 140);
    const oats = carried(g, who, OATS).find((a) => a.balance >= 140);
    assert.ok(oats !== undefined, '前提：随身有这 140 件燕麦');
    midTick(g);
    const started = startActivity(engine, g.state, { effects: [{ op: 'ingest', actor: who, account: oats.account, qty: 140 }] }, who);
    ok(started);
    thirstLethalIn(g, who, started.minutes);
    // 直接看到期落账入口自己的返回（同 settleNow）：这一笔里人没了，没做成，事实与中途被打断同形——原因是到了致死线的那条亏空、已过分钟、原定分钟。
    const out = settleNow(g, who);
    assert.notEqual(g.state.terminated?.[who], undefined, '干粮不解渴：仍在致死线上，渴死');
    assert.deepEqual([out.ok, out.code], [false, 'E-ACT-CAPACITY'], JSON.stringify(out.code));
    assert.deepEqual(out.facts, { cause: THIRST, elapsed: started.minutes, planned: started.minutes }, '回包说得出为什么没做成、花了多久');
    assert.deepEqual(consumed(out.events), [[who, 140, 140]], '粮是吃下去了的');
    assert.equal(out.events.filter((e) => e.verb === 'verb_entity_terminated' && Object(e.payload).id === who).length, 1, '死亡事件恰一条');
    assert.equal(g.state.activities?.[who], undefined);
    assert.deepEqual(conservationCheck(engine, g.state), []);
  }
});

test('27. 等待被收住时回包说出原因：等的途中人没了，原因是终止状态；听到别人对自己的还价，原因是「还价」这个动作；都带原本要等的分钟', async () => {
  const waitOf = (g) => {
    const wait = g.menu(null).affordances.find((a) => Object.keys(a.slots).length === 0 && Object.keys(a.numbers).length === 1);
    assert.ok(wait !== undefined, '菜单里有等待');
    return { act: wait.act, number: Object.keys(wait.numbers)[0] };
  };
  // 一、等的途中渴死（整拍结算到致死线）。
  {
    const { g, who } = await open('c1-wait-die-');
    const { engine } = g;
    const tick = Number(ruleValue(engine.docData, 'health', 'tickMinutes'));
    const { act, number } = waitOf(g);
    calm(g, who);
    thirstLethalAfter(g, who, 1);
    const toTick = tick - (now(g) % tick);
    const r = g.act({ act, numbers: { [number]: 600 } });
    ok(r);
    assert.notEqual(g.state.terminated?.[who], undefined, '前提：等到整拍渴死了');
    assert.deepEqual([r.stoppedByWatch, r.advancedMinutes], [true, toTick], '停在死的那一分钟');
    assert.deepEqual(r.facts, { cause: String(ruleValue(engine.docData, 'death', 'terminalStatus')), planned: 600 }, '原因是终止状态，原本要等 600 分钟');
  }
  // 一之二、两拍之间渴死（不在整拍上到致死线）：致死点也是停表点（李白 12-13 R7），越线的那一分钟收住、当场结死，不拖到下一个整拍（health.json 的 tickMinutes）。
  // 原因按落账后的世界答——人没了，是终止状态，不是「只是口渴」。两种前后：口渴再过 10.5 分钟到致死线、等 600 分钟；口渴再过 19.5 分钟到致死线、只等 60 分钟
  // （白居易第 6 轮 P1 的复现：两拍之间第 100 分钟开等，第 20 分钟越线，不再活着等完 60 分钟）。已过分钟 = 越线的那一分钟（多留的半分钟向上取整）。
  for (const [lethalIn, planned] of [[11, 600], [20, 60]]) {
    const { g, who } = await open(`c1-wait-die-mid-${lethalIn}-`);
    const { engine } = g;
    const tick = Number(ruleValue(engine.docData, 'health', 'tickMinutes'));
    const { act, number } = waitOf(g);
    midTick(g);
    calm(g, who);
    thirstLethalIn(g, who, lethalIn);
    assert.equal(now(g) % tick, 100, '前提：两拍之间第 100 分钟开等（越线那一分钟离下一个整拍还远，thirstLethalIn 已核）');
    const r = g.act({ act, numbers: { [number]: planned } });
    ok(r);
    assert.notEqual(g.state.terminated?.[who], undefined, '前提：等的途中渴死了');
    assert.equal(r.stoppedByWatch, true, '人没了即收住');
    assert.equal(r.advancedMinutes, lethalIn, `越过致死线的那一分钟收住、结死（走了 ${r.advancedMinutes}）`);
    assert.equal(now(g) % tick, 100 + lethalIn, '死在两拍之间，不是下一个整拍');
    assert.deepEqual(r.facts, { cause: String(ruleValue(engine.docData, 'death', 'terminalStatus')), planned }, `原因是终止状态（人已经没了），不是口渴；原本要等 ${planned} 分钟`);
  }
  // 二、等的途中听到别人对自己的还价。
  {
    const { g, who, residents } = await open('c1-wait-heard-');
    const { engine } = g;
    const COIN = 'res_coin_civic';
    const RATION = 'res_ration';
    const { act, number } = waitOf(g);
    const npc = residents.find((r) => g.state.activities?.[r] === undefined && awake(engine, g.state, r).ok);
    assert.ok(npc !== undefined, '前提：有闲着、醒着的居民');
    move(g, npc, String(placeOf(engine, g.state, who)));
    /** 经开局来源给一批货，返回账户。 */
    const grant = (holder, resource, qty) => {
      let account = '';
      ok(tx(g, (t) => {
        account = openAccount(engine, g.state, holder, { kind: resource }, 'purpose_general', t);
        post(engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
      }));
      return account;
    };
    const [myCoin, myRation, hisCoin, hisRation] = [grant(who, COIN, 20), grant(who, RATION, 20), grant(npc, COIN, 20), grant(npc, RATION, 20)];
    // 居民这半小时里不另拿主意（只看这一句还价传到耳朵里的效果）。
    ok(tx(g, (t) => writePath(g.state, engine.P.minds_wake(npc), now(g) + 600, t)));
    // 化身挂求购：出 2 枚铜钱要 5 件口粮；居民当面还价：出 5 件口粮要 4 枚铜钱（都走规则层的要约入口）。
    let bid = null;
    ok(tx(g, (t) => { bid = postOffer(engine, g.state, { from: myCoin, qty: 2, wantTo: myRation, wantQty: 5, expiresAtMinute: standsUntil(g) }, t); }));
    ok(tx(g, (t) => counterOffer(engine, g.state, { offer: Object(bid).id, from: hisRation, qty: 5, wantTo: hisCoin, wantQty: 4 }, t)));
    const turn = turnMinutes(engine);
    // 原因的代号从世界数据独立推出：效果族表里输出还价原语的那个族，动作目录里成功效果用到它的那个动作。
    const json = (path) => JSON.parse(readFileSync(new URL(`../../world/${path}`, import.meta.url), 'utf8'));
    const families = json('ontology/dimensions/_effects.json');
    const acts = json('actions/core.json');
    const saying = Object.keys(families).filter((k) => (Object(families[k]).outputs ?? []).some((o) => o.op === 'offer.counter'));
    const counterAct = Object.keys(acts).filter((a) => (Object(acts[a]).effects?.success ?? []).some((c) => saying.includes(c.family))).sort()[0];
    assert.ok(typeof counterAct === 'string', '前提：动作目录里有做出还价的动作');
    const r = g.act({ act, numbers: { [number]: 30 } });
    ok(r);
    assert.deepEqual([r.stoppedByWatch, r.advancedMinutes], [true, turn], '听到这句还价的那一分钟收住');
    assert.deepEqual(r.facts, { cause: counterAct, planned: 30 }, '原因是还价，原本要等 30 分钟');
  }
});

test('28. 走到了、放下了：到期那一分钟人在目的地；存放到期货落在脚下（到期结算真的落了账）', async () => {
  const { g, who } = await open('c1-due-lands-');
  const { engine } = g;
  const far = farthestInTown(g, who);
  assert.ok(far !== undefined && far.planned >= 1, '前提：同聚落里有走得到的去处');
  const r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place: far.place }] });
  ok(r);
  assert.equal(r.advancedMinutes, far.planned);
  assert.equal(inPlace(engine, g.state, cellOf(g, who), far.place), true, '走到了：人在目的地');
  // 到期分钟落在整拍上、该整拍渴死（李白 12-13 R6；玩家真实入口、调度器的真实次序：先走时钟、跑整拍钩子，再结算到期的活动）：
  // 路已经走满了，人倒在目的地，不按半路的走法落在线上（同用例 22 之二做工的口径：工夫花满即做完）。
  {
    const { g: g2, who: w2 } = await open('c1-due-walk-die-');
    const tick = Number(ruleValue(g2.engine.docData, 'health', 'tickMinutes'));
    calm(g2, w2);
    // 口渴的档会拖慢步子：先定口渴再量路程；跨几拍随路程定，量两遍对上为止。
    thirstLethalAfter(g2, w2, 1);
    const first = farthestInTown(g2, w2);
    assert.ok(first !== undefined && first.planned >= 1, '前提：同聚落里有走得到的去处');
    const beats = Math.ceil(first.planned / tick);
    thirstLethalAfter(g2, w2, beats);
    const to = farthestInTown(g2, w2);
    assert.equal(Math.ceil(to.planned / tick), beats, `前提：走 ${to.planned} 分钟，跨 ${beats} 个整拍`);
    // 把时钟拨到「启程时刻 + 路程」恰是整拍的那一分钟。
    skip(g2, (tick - ((now(g2) + to.planned) % tick)) % tick);
    assert.equal((now(g2) + to.planned) % tick, 0, '前提：到期分钟落在整拍上');
    const start = now(g2);
    const died = g2.submitProposal({ effects: [{ op: 'walk', actor: w2, place: to.place }] });
    assert.deepEqual([died.ok, died.code, died.advancedMinutes], [false, 'E-ACT-CAPACITY', to.planned], JSON.stringify(died));
    assert.equal(now(g2), start + to.planned);
    assert.notEqual(g2.state.terminated?.[w2], undefined, '这一拍渴死了');
    assert.deepEqual([died.facts.cause, died.facts.elapsed, died.facts.planned], [THIRST, to.planned, to.planned], '恰在到期那一分钟渴死：原因、已过分钟与原定分钟');
    assert.equal(inPlace(g2.engine, g2.state, cellOf(g2, w2), to.place), true, '路走满了：人倒在目的地，不在半路');
    assert.equal(g2.state.activities?.[w2], undefined);
  }
});

test('29. 等待在身体变重一档的那一分钟收住（原因是那条需要），再等不会被同一档立刻叫停；干活途中轻渴不打断；昏着开等的人途中没了也收住', async () => {
  const waitOf = (g) => {
    const wait = g.menu(null).affordances.find((a) => Object.keys(a.slots).length === 0 && Object.keys(a.numbers).length === 1);
    assert.ok(wait !== undefined, '菜单里有等待');
    return { act: wait.act, number: Object.keys(wait.numbers)[0] };
  };
  const tickOf = (g) => Number(ruleValue(g.engine.docData, 'health', 'tickMinutes'));
  /** 口渴状态行各档的下界（世界数据）。 */
  const floors = JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/status.json', import.meta.url), 'utf8')).rows[THIRST].stages.map((x) => Number(x.minSeverity));
  assert.ok(floors.length >= 2 && floors[0] < floors[1], `前提：口渴至少两档（${floors}）`);
  /** 把口渴定到「再过 minutes 分钟到 mark」（没有结算记录时亏空从上一个整拍起算；多留半分钟避开取整）。 */
  const thirstTo = (g, who, mark, minutes) => {
    assert.equal(g.state.needSettled?.[who], undefined, '前提：两拍之间没有结算记录');
    ok(tx(g, (t) => {
      if (g.state.statuses?.[who]?.[THIRST] === undefined) addStatus(g.engine, g.state, who, THIRST, THIRST, t, now(g));
      setSeverity(g.engine, g.state, who, THIRST, BigInt(Math.round((mark - thirstPerMinute(g, who) * ((now(g) % tickOf(g)) + minutes - 0.5)) * 1e8)), t);
    }));
  };
  // 一、口渴再过 30.5 分钟到第二档：等 600 分钟，在第 31 分钟收住。
  {
    const { g, who } = await open('c1-wait-stage-');
    const { act, number } = waitOf(g);
    midTick(g);
    calm(g, who);
    thirstTo(g, who, floors[1], 31);
    // 第二档在身体能力上的修正（世界数据：口渴第二档的修正项里头一条 body.<能力> 的乘法项；头一条乘法项的系数是叠加表的首项）。
    const json = (path) => JSON.parse(readFileSync(new URL(`../../world/${path}`, import.meta.url), 'utf8'));
    const mod = json('ontology/dimensions/status.json').rows[THIRST].stages[1].modifiers.find((m) => m.stage === 'mul' && String(m.target).startsWith('body.'));
    assert.ok(mod !== undefined, '前提：口渴第二档有一条乘在身体能力上的修正');
    const cap = String(mod.target).slice('body.'.length);
    const coef = json('rules/tables/modifiers.json').rows.find((x) => x.key === 'stackingTable').value[0];
    const capNow = () => Number(bodyView(g.engine, g.state, who).dims[cap]?.value);
    const before = capNow();
    assert.ok(before > 0, `前提：开等时 ${cap} 读得出（${before}），口渴还在第一档以下没有修正`);
    const r = g.act({ act, numbers: { [number]: 600 } });
    ok(r);
    assert.equal(g.state.terminated?.[who], undefined);
    assert.deepEqual([r.stoppedByWatch, r.advancedMinutes], [true, 31], '口渴越过下一档的那一分钟收住，没有一路等下去');
    assert.deepEqual(r.facts, { cause: THIRST, planned: 600 }, '原因是口渴，原本要等 600 分钟');
    // 收住那一刻身体已经按这一档算（李白 12-13 R6）：状态里存的口渴已到第二档、亏空结算到了这一分钟，第二档的修正已落在能力上——
    // 接着动手（做工、取用）读到的是这一档的身体，不是上一整拍的旧档。
    assert.ok(Number(severityOf(g.engine, g.state, who, THIRST)) >= floors[1] * 1e8, `状态里存的口渴已到第二档（${severityOf(g.engine, g.state, who, THIRST)}）`);
    assert.equal(g.state.needSettled?.[who], now(g), '亏空结算到收住的这一分钟');
    const want = before * (1 + mod.value * coef);
    assert.ok(Math.abs(capNow() - want) < 1e-3, `${cap} 已受第二档修正：${capNow()}，按 ${before} ×（1 + ${mod.value} × ${coef}）手算应为 ${want}`);
    // 接着再等 20 分钟：已经在这一档里了，不会被同一档立刻再叫停。
    const again = g.act({ act, numbers: { [number]: 20 } });
    ok(again);
    assert.deepEqual([again.stoppedByWatch === true, again.advancedMinutes], [false, 20]);
  }
  // 二、做工途中轻渴（越过第一档）不打断：主动干的事只在做不了主时才断。
  {
    const { g, who } = await open('c1-work-thirst-');
    const { engine } = g;
    move(g, who, KITCHEN);
    giveOats(g, who, PER_BATCH);
    midTick(g);
    calm(g, who);
    thirstTo(g, who, floors[0], 6);
    const r = g.submitProposal({ effects: [{ op: 'craft', actor: who, recipe: POUND, batches: 1 }] });
    ok(r);
    assert.ok(r.advancedMinutes > 6, `前提：这一批要做 6 分钟以上（${r.advancedMinutes}）`);
    assert.deepEqual([r.facts.batches, r.facts.asked], [1, 1], '做完了一批，没有被轻渴打断');
    const thirst = needCourses(engine, g.state, who, now(g)).find((c) => c.row.status === THIRST);
    assert.ok(thirst !== undefined && Number(thirst.s) / 1e8 >= floors[0], '做工途中口渴确实越过了第一档');
  }
  // 三、昏着开等的人途中渴死：能不能自主行动前后都是否，但人没了，同样在那一分钟收住。
  {
    const { g, who } = await open('c1-doze-die-');
    const { engine } = g;
    const { act, number } = waitOf(g);
    calm(g, who);
    ok(tx(g, (t) => addStatus(engine, g.state, who, ASLEEP, ASLEEP, t, now(g))));
    thirstLethalAfter(g, who, 1);
    const toTick = tickOf(g) - (now(g) % tickOf(g));
    const r = g.act({ act, numbers: { [number]: 600 } });
    ok(r);
    assert.notEqual(g.state.terminated?.[who], undefined, '前提：昏着等到整拍渴死了');
    assert.deepEqual([r.stoppedByWatch, r.advancedMinutes], [true, toTick], '停在死的那一分钟');
    assert.deepEqual(r.facts, { cause: String(ruleValue(engine.docData, 'death', 'terminalStatus')), planned: 600 });
  }
});

test('30. 睡到闹钟那一分钟渴死（玩家真实入口）：到期落账里人没了，回包与被打断同形——原因是那条到了致死线的亏空、已过分钟、原定分钟', async () => {
  const { g, who } = await open('c1-sleep-due-die-');
  const { engine } = g;
  ok(g.advance(420 - now(g)));
  // 口渴再过 10.5 分钟到致死线：睡眠的闹钟含致死点，睡到第 11 分钟到期，醒来先结算亏空，恰到线。
  thirstLethalIn(g, who, 11);
  assert.equal(sleepMinutes(engine, g.state, who), 11, '前提：睡到渴死那一刻就到期');
  const r = g.submitProposal({ effects: [{ op: 'sleep', actor: who }] });
  assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, 'E-ACT-CAPACITY', 11], JSON.stringify(r));
  assert.notEqual(g.state.terminated?.[who], undefined, '死已提交');
  assert.deepEqual(r.facts, { cause: THIRST, elapsed: 11, planned: 11 });
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

/**
 * 两拍之间赶路时越过致死线（主动干的事途中越线不打断，要到下一个整拍才判死）：先在取用点把随身的容器打上 900 件水，走回开局的落脚处，
 * 钟拨到两拍之间第 100 分钟，口渴定到再过半分钟到致死线，再走回取用点——到了人还活着，口渴推演已过致死线。玩家真实入口（菜单上的走路）。
 */
async function pastLineAtSource(tag) {
  const { g, who } = await open(tag);
  const { engine } = g;
  const tick = Number(ruleValue(engine.docData, 'health', 'tickMinutes'));
  const lethal = JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/status.json', import.meta.url), 'utf8')).rows[THIRST].severity.lethal;
  const home = placeOf(engine, g.state, who);
  const { point, d, take } = atDrawPoint(g, who);
  assert.ok(home !== null && home !== point, '前提：开局的落脚处不是取用点');
  const pair = takePairOfMaterial(engine, d.stock);
  const drink = pair.product;
  for (const a of lots(g, who, drink)) ok(tx(g, (t) => post(engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: drink, qty: a.balance }], reason: 'verb_take' }, t)));
  ok(g.submitProposal({ effects: [{ ...take.effect, maxQty: 900 }] }));
  assert.equal(sumOf(g, who, drink), 900, '前提：随身打上 900 件水');
  ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: String(home) }] }));
  midTick(g);
  calm(g, who);
  thirstLethalIn(g, who, 1);
  const minutes = walkMinutes(engine, g.state, who, point);
  assert.ok(minutes >= 1 && (now(g) % tick) + minutes < tick, `前提：走回取用点要 ${minutes} 分钟，到时还在两拍之间`);
  const walked = g.submitProposal({ effects: [{ op: 'walk', actor: who, place: point }] });
  ok(walked);
  assert.equal(walked.advancedMinutes, minutes, '这一程走满了，没有因越线被打断');
  assert.equal(inPlace(engine, g.state, cellOf(g, who), point), true, '前提：走到了取用点');
  assert.equal(g.state.terminated?.[who], undefined, '前提：越过致死线的人还没结死（要到下一个整拍才判）');
  assert.equal(now(g) % tick, 100 + minutes, '前提：还在两拍之间');
  const thirst = needCourses(engine, g.state, who, now(g)).find((c) => c.row.status === THIRST);
  assert.ok(thirst !== undefined && thirst.s >= BigInt(Math.round(lethal * 1e8)), '前提：口渴推演已过致死线');
  const source = { unit: String(dim(engine, g.state, 'place', point, 'accessStock').value), stockResource: pair.stockResource, product: pair.product };
  return { g, who, point, d, drink, source };
}

test('31. 两拍之间赶路越过了致死线、人还没结死：这时点喝水（随身的水、就着水源）开工那一刻先把亏空结算到此刻、当场判死——人没了，水一件不少，账目守恒，回包说出原因；死人喝一口不复活。这时点等待，头一步就收住、结死', async () => {
  // 手算：水 1 件 1 克，喝的速率 0.3 千克每分钟（rules.body.intake），1 件向上取整是 1 分钟（同用例 18、19）。
  /** 这种货累计记进吃喝消耗去处的件数（账本的来源去处累计，同 alive1-ingest）：人死后随身的货按终止协议分流给后继，所以看去处，不看他名下还剩几件。 */
  const sunk = (g, resource) => Number(Object(Object(Object(g.state.ledgerTotals)[resource]).sink_consume).cumulative || 0);
  const dead = (g, who, r, from, planned) => {
    assert.notEqual(g.state.terminated?.[who], undefined, '开工那一刻结算到此刻、判死');
    assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, 'E-ACT-CAPACITY', 0], JSON.stringify(r));
    assert.deepEqual(r.facts, { cause: THIRST, elapsed: 0, planned }, '回包说出为什么没做成：那条到了致死线的亏空，一分钟也没喝');
    const log = g.logBook.entries.slice(from);
    assert.deepEqual(consumed(log), [], '没有喝下去');
    assert.equal(log.filter((e) => e.verb === 'verb_entity_terminated' && Object(e.payload).id === who).length, 1, '死亡事件恰一条');
    assert.equal(g.state.activities?.[who], undefined, '这件事没有开始');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  };
  // 一、喝随身的水（菜单上的吃喝）。
  {
    const { g, who, drink } = await pastLineAtSource('c1-past-line-sip-');
    const sip = g.menu(null).affordances.find((a) => a.act === 'act_ingest');
    assert.ok(sip !== undefined && sip.slots.goods.includes(drink), '前提：菜单上能点喝随身的水');
    const from = g.logBook.entries.length;
    const drunk = sunk(g, drink);
    const r = g.act({ act: sip.act, slots: { goods: sip.slots.goods.indexOf(drink) }, numbers: { qty: 1 } });
    dead(g, who, r, from, 1);
    assert.equal(sunk(g, drink), drunk, '水一件也没记进吃喝消耗（没被白喝掉）');
  }
  // 二、就着水源喝（菜单上的就地吃喝）。
  {
    const { g, who, point, d, source } = await pastLineAtSource('c1-past-line-source-');
    const sip = g.menu(null).affordances.find((a) => a.act === 'act_ingest_stock');
    assert.ok(sip !== undefined && sip.slots.point.includes(point) && sip.slots.stock.includes(d.stock), '前提：菜单上能就着这处水源喝');
    const there = stockTakeAvailable(g.engine, g.state, source);
    const from = g.logBook.entries.length;
    const drunk = sunk(g, source.product);
    const r = g.act({ act: sip.act, slots: { point: sip.slots.point.indexOf(point), stock: sip.slots.stock.indexOf(d.stock) }, numbers: { qty: 1 } });
    dead(g, who, r, from, 1);
    assert.equal(stockTakeAvailable(g.engine, g.state, source), there, '水源一件不少');
    assert.equal(sunk(g, source.product), drunk, '一件也没记进吃喝消耗');
  }
  // 三、点等待：开等那一刻已过致死线，致死点仍是停表点——推进走最短的一步（1 分钟）就收住，收住时结算判死，原因是终止状态；不等到下一个整拍。
  {
    const { g, who } = await pastLineAtSource('c1-past-line-wait-');
    const wait = g.menu(null).affordances.find((a) => Object.keys(a.slots).length === 0 && Object.keys(a.numbers).length === 1);
    assert.ok(wait !== undefined, '菜单里有等待');
    const r = g.act({ act: wait.act, numbers: { [Object.keys(wait.numbers)[0]]: 60 } });
    ok(r);
    assert.notEqual(g.state.terminated?.[who], undefined, '等的头一步就结死');
    assert.deepEqual([r.stoppedByWatch, r.advancedMinutes], [true, 1], '走最短的一步就收住');
    assert.deepEqual(r.facts, { cause: String(ruleValue(g.engine.docData, 'death', 'terminalStatus')), planned: 60 });
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  }
});
