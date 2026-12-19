// 两次盲审的跨事务回归。除推进故障注入外均走真实规则，换季用内存世界副本调整路表与当地相位。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { openWorld, held } from '../support/alive1-world.mjs';
import { bootRaw, replayRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { KernelError } from '../../server-plugin/kernel/errors.mjs';
import { advance, advanceRequest, clockMinute, takeHalt } from '../../server-plugin/kernel/scheduler.mjs';
import { interruptActivity, PHASE, runTransaction, startActivity, submitIntent } from '../../server-plugin/kernel/transaction.mjs';
import { kindOfEntity, writePath } from '../../server-plugin/kernel/storage.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { astroView, minutesPerDay } from '../../server-plugin/rules/time_env/calendar.mjs';
import { weatherCellOf } from '../../server-plugin/rules/time_env/env.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { drawHere, drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { handleAct } from '../../server-plugin/rules/transport/menu-entry.mjs';
import { governorOf, isSettlementOrg, ORG_KIND } from '../../server-plugin/rules/polity/govern.mjs';
import { adjacentByRoad, roadBetween } from '../../server-plugin/rules/travel/routes.mjs';
import { walkTarget } from '../../server-plugin/rules/travel/walk.mjs';
import { accountsOf, isMedium, isPiece, lotSpot, openAccount, physicalItemOf, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { cancelOffersOnTerminate, postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { demandAt } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { homePlaceOf } from '../../server-plugin/rules/social/observer.mjs';
import { controlledByPlayer } from '../../server-plugin/rules/social/control.mjs';
import { ASPECT, VIA, keyedAspect, recall, witness } from '../../server-plugin/rules/social/knowing.mjs';
import { reshapingOf } from '../../server-plugin/rules/body/reshape.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';

const roots = [];
after(() => { for (const root of roots) removeTempRoot(root); });
const now = (g) => clockMinute(g.engine, g.state);
const ok = (out) => assert.equal(out.ok, true, out.code);
const tx = (g, fn) => ok(runTransaction(g.engine, g.state, fn));
const effect = (g, e) => ok(g.submitProposal({ effects: [e] }));
const move = (g, subject, to) => effect(g, { op: 'move', subject, to });
const kill = (g, entity) => effect(g, { op: 'destroy', entity });
const plain = (_raw) => {};
function open(mutate = plain) {
  const root = testTempRoot('blind-dec-');
  roots.push(root);
  const g = bootRaw(mutate, root);
  ok(g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } }));
  const who = g.menu(null).self.subject;
  return { g, root, who, home: placeOf(g.engine, g.state, who) };
}
function roundTrip(g, root) {
  const saved = g.save(0);
  const back = replayRaw(plain, root, 0);
  assert.equal(back.saveDigest, saved.saveDigest);
  assert.equal(now(back), now(g));
  return back;
}

// 单靠天然底线也必定够的时间，额外一拍覆盖非整拍起点。
function deadline(g, id) {
  const progress = reshapingOf(g.engine, g.state, id);
  assert.ok(progress);
  const floor = Object(ruleValue(g.engine.docData, 'reshape', 'ambientGramsPerDay'));
  const [water, dry] = progress.parts.map((p) => Number(p.need));
  return now(g) + Math.ceil(Math.max(water / floor.water, dry / floor.dry)) * minutesPerDay(g.engine)
    + Number(ruleValue(g.engine.docData, 'reshape', 'tickMinutes'));
}

test('慢塑后还能从外地查看反复亲见的寄放物，最后目击时间不刷新', () => {
  const { g, who, root, home } = open();
  const there = g.menu(who).visible.find((p) => p !== who && p !== home && walkTarget(g.engine, g.state, who, p));
  assert.ok(there);
  // 来历已在落脚处寄放了口粮。反复回家重温，排除慢塑期间自然遗忘。
  const stored = g.menu(who).self.stored;
  assert.ok(stored.length > 0);
  for (let i = 0; i < 3; i++) {
    move(g, who, there);
    ok(g.advance(1));
    move(g, who, home);
  }
  const seen = now(g);
  effect(g, { op: 'walk', actor: who, place: there });
  const remote = () => g.menu(who).self.stored.filter((s) => s.place === home);
  assert.equal(remote().length, stored.length);
  const memory = recall(g.engine, g.state, who, home, keyedAspect(ASPECT.goods, who), now(g));
  assert.ok(memory && memory.at === seen);
  kill(g, who);
  const limit = deadline(g, who);
  const param = (key) => Number(ruleValue(g.engine.docData, 'knowing', key));
  assert.ok(seen + param('stabilityMinutes') * param('reinforce') ** memory.n >= limit);
  while (g.state.terminated?.[who]) {
    assert.ok(now(g) < limit);
    ok(g.act({ act: 'act_await_reshape', slots: {}, numbers: {} }));
  }
  const expected = stored.map((s) => ({ ...s, seenAgo: now(g) - seen }));
  assert.deepEqual(remote(), expected);
  assert.deepEqual(roundTrip(g, root).menu(who).self.stored.filter((s) => s.place === home), expected);
});

test('普通居民身亡后本人不再拿主意，亲人仍记得生前听到的近况', () => {
  const { g } = open();
  const pair = Object.keys(g.state.minds).flatMap((who) => Object.keys(g.state.knowing?.[who] ?? {})
    .filter((id) => id !== who && g.state.minds[id] && g.state.knowing[who][id][ASPECT.self])
    .map((id) => ({ who, id })))[0];
  assert.ok(pair);
  const { who, id } = pair;
  const remember = () => recall(g.engine, g.state, who, id, ASPECT.self, now(g));
  const report = remember();
  assert.equal(report?.from, id);
  kill(g, id);
  assert.equal(reshapingOf(g.engine, g.state, id), null);
  assert.equal(g.state.minds?.[id]?.since, undefined);
  assert.equal(Object.keys(g.state.knowing?.[id] ?? {}).length, 0);
  assert.deepEqual(remember(), report);
});

test('持核居民身毁中暂停决策，身体重塑后当拍重新拿主意', () => {
  const { g } = open();
  const id = Object.keys(g.state.minds).find((x) => g.state.minds[x].wake !== undefined);
  assert.ok(id && !controlledByPlayer(g.engine, g.state, id));
  const since = g.state.minds[id].since;
  const core = Object(ruleValue(g.engine.docData, 'reshape', 'core'));
  tx(g, (t) => {
    const account = openAccount(g.engine, g.state, id, { kind: core.resource }, core.purpose, t);
    post(g.engine, g.state, { legs: [{ source: core.source, resource: core.resource, qty: core.count }, { account, delta: core.count }], reason: core.reason }, t);
  });
  kill(g, id);
  const limit = deadline(g, id);
  assert.equal(g.state.minds?.[id]?.wake, undefined);
  const tick = Number(ruleValue(g.engine.docData, 'reshape', 'tickMinutes'));
  while (g.state.terminated?.[id]) {
    assert.ok(now(g) < limit);
    ok(g.advance(tick - now(g) % tick));
  }
  assert.equal(g.state.minds?.[id]?.since, since);
  assert.ok(g.state.activities?.[id]?.due > now(g) || g.state.minds[id].wake > now(g), '苏醒者已开始活动或排好了下一次决策');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('推进钩子异常原样抛出，原输入和已追加事件不改写，停机后能复演并继续', () => {
  const { g, root } = open();
  const error = new TypeError('advance hook');
  let stop = now(g);
  let prefix;
  const broken = { ...g.engine, advanceHooks: [...g.engine.advanceHooks, () => {
    if (now(g) < stop) return;
    prefix = [...g.logBook.entries];
    throw error;
  }] };
  broken.advance = (st, book, m, watch, when) => advance(broken, st, book, m, watch, when);
  const intent = { act: 'act_wait', slots: {}, numbers: { minutes: 120 } };
  const fail = () => {
    const count = g.logBook.inputs.length;
    assert.throws(() => submitIntent(broken, g.state, g.logBook, intent), (e) => e === error);
    const { inputs, entries, snapshots, base } = g.logBook;
    assert.equal(inputs.length, count + 1);
    assert.deepEqual(inputs.at(-1).intent, intent);
    assert.equal(inputs.at(-1).seq, inputs.at(-2).seq + 1);
    assert.ok(prefix.includes(inputs.at(-1)));
    prefix.forEach((entry, i) => assert.equal(entries[i], entry));
    assert.deepEqual(entries.at(-1), { kind: 'event', seq: inputs.at(-1).seq, ok: false, halt: true });
    assert.equal(snapshots.at(-1).atEntry, base + entries.length);
  };
  const from = now(g);
  fail();
  assert.equal(now(g), from);
  roundTrip(g, root);
  stop = from + 1;
  fail();
  assert.ok(now(g) > from && now(g) < from + intent.numbers.minutes);
  ok(g.advance(1));
  const back = roundTrip(g, root);
  ok(back.advance(1));
  assert.equal(now(back), now(g) + 1);
});

for (const phase of ['settle', 'decide']) test(`居民持续抛错 ${phase}，释放活动和唤醒，保留原错，连续推进和读档复演均不受阻`, () => {
  const { g, root } = open();
  ok(g.advance(100));
  const id = Object.keys(g.state.minds).find((x) => !g.state.activities?.[x] && awake(g.engine, g.state, x).ok);
  assert.ok(id && !controlledByPlayer(g.engine, g.state, id));
  const since = g.state.minds[id].since;
  const sleep = (game) => startActivity(game.engine, game.state, { effects: [{ op: 'sleep', actor: id }] }, id);
  if (phase === 'settle') ok(sleep(g));
  const at = phase === 'settle' ? g.state.activities[id].due : now(g) + 1;
  tx(g, (t) => writePath(g.state, g.engine.P.minds_wake(id), at, t));
  const error = new TypeError(phase);
  let faults = 0;
  // 只给同一个居民装上持续故障，读档后也不解除。决策先真实提交一笔开工，再抛错。
  function inject(game) {
    const { engine, state, logBook } = game;
    const writers = new Map(engine.primitiveWriters);
    const original = engine.primitiveWriters.get('sleep');
    writers.set('sleep', (e, st, effect, ctx) => {
      const plan = original(e, st, effect, ctx);
      if (phase !== 'settle' || effect.actor !== id || ctx.phase !== PHASE.settle) return plan;
      return { ...plan, write: (t) => { plan.write(t); faults++; throw error; } };
    });
    const agenda = { ...engine.agenda, decide(st, actor, minute) {
      if (phase !== 'decide' || actor !== id) return engine.agenda.decide(st, actor, minute);
      ok(sleep(game));
      faults++;
      throw error;
    } };
    const broken = { ...engine, primitiveWriters: writers, agenda };
    broken.advance = (st, book, m, watch, when) => advance(broken, st, book, m, watch, when);
    return (minutes) => advanceRequest(broken, state, logBook, minutes);
  }
  const run = inject(g);
  assert.throws(() => run(at - now(g) + 1), (e) => e === error);
  assert.equal(now(g), at);
  assert.equal(g.state.activities?.[id], undefined);
  assert.equal(g.state.minds[id].wake, undefined);
  assert.equal(g.state.minds[id].since, since);
  assert.ok(awake(g.engine, g.state, id).ok);
  const events = g.logBook.entries.filter((row) => row.seq === g.logBook.inputs.at(-1).seq);
  const verbs = Object(ruleValue(g.engine.docData, 'health', 'statusVerbs'));
  const status = Object(ruleValue(g.engine.docData, 'health', 'sleep')).status;
  const changes = events.filter((row) => row.payload?.subject === id && row.payload.status === status);
  assert.deepEqual(changes.map((row) => row.verb), phase === 'decide' ? [verbs.onset, verbs.removed] : [verbs.removed]);
  assert.ok(events.some((row) => row.actor === id && row.code === 'E-ACT-CAPACITY'));
  assert.ok(events.some((row) => row.actor === id && row.phase === phase && row.cause === error.name));
  assert.equal(events.at(-1).halt, true);
  for (const minutes of [3, 5]) assert.equal(run(minutes).advancedMinutes, minutes);
  assert.equal(now(g), at + 8);
  const back = roundTrip(g, root);
  assert.equal(inject(back)(7).advancedMinutes, 7);
  assert.equal(run(7).advancedMinutes, 7);
  assert.equal(now(back), at + 15);
  assert.equal(back.save(0).saveDigest, g.save(0).saveDigest);
  assert.equal(faults, 1);
});

// 只改指定居民的决策入口。故障期间其他人仍由原装配拿主意，时间推进走同一份状态和日志。
function brokenDecision(g, id, error) {
  const agenda = { ...g.engine.agenda, decide(st, actor, minute) {
    if (actor === id) throw error;
    return g.engine.agenda.decide(st, actor, minute);
  } };
  const engine = { ...g.engine, agenda };
  engine.advance = (st, book, m, watch, stop) => advance(engine, st, book, m, watch, stop);
  return engine;
}

function schedule(g, ids, at) {
  tx(g, (t) => {
    for (const id of ids) writePath(g.state, g.engine.P.minds_wake(id), at, t);
  });
}

test('决策读取抛登记码时同刻后序居民照常行动，存读后故障不锁钟，收到新消息能恢复决策', () => {
  const { g, root } = open();
  const at = now(g) + 1;
  const pair = Object.keys(g.state.minds).filter((id) => g.state.minds[id].wake > at && !g.state.activities?.[id]).slice(0, 2);
  assert.equal(pair.length, 2);
  const key = (id) => g.engine.tieOrder(g.state, id, at);
  const [id, other] = pair.sort((a, b) => key(a) < key(b) ? -1 : 1);
  assert.ok(key(id) < key(other));
  const since = g.state.minds[id].since;
  schedule(g, pair, at);
  const error = new KernelError('E-DIM-UNKNOWN-READ', {}, 'decision read failed');
  const run = (game, minutes) => advanceRequest(brokenDecision(game, id, error), game.state, game.logBook, minutes);
  assert.throws(() => run(g, 5), (e) => e === error);
  assert.equal(now(g), at);
  assert.equal(g.state.minds[id].wake, undefined);
  assert.equal(g.state.minds[id].since, since);
  assert.ok(g.state.activities?.[other]?.due > at || g.state.minds[other].wake > at);
  assert.ok(g.logBook.entries.some((row) => row.actor === id && row.phase === 'decide' && row.cause === error.code && row.ok === false));
  assert.equal(run(g, 3).advancedMinutes, 3);
  const back = roundTrip(g, root);
  assert.equal(run(back, 5).advancedMinutes, 5);
  assert.equal(now(back), at + 8);
  assert.equal(back.state.minds[id].wake, undefined);
  assert.equal(back.state.minds[id].since, since);
  // 去掉故障装配，走复生和新消息共用的 wakeMinds 入口。新的决策必须消耗这一次唤醒。
  const wake = now(back) + 1;
  tx(back, (t) => back.engine.agenda.wake(back.state, id, wake, t));
  assert.equal(back.state.minds[id].wake, wake);
  ok(back.advance(1));
  assert.equal(now(back), wake);
  assert.ok(back.state.activities?.[id]?.due > wake || back.state.minds[id].wake > wake);
});

// 从菜单找实际可到的取用点，先站到跟前。按开工前能装下的数量与账本增量核对回执。
function prepareTake(g, who) {
  const places = g.menu(null).affordances.find((a) => a.act === 'act_walk').slots.place;
  for (const point of places) {
    const sources = drawnAt(g.engine, g.state, point).filter((d) => d.matter.needsContainer);
    if (!sources.length) continue;
    move(g, who, point);
    for (const source of sources) {
      const plan = drawHere(g.engine, g.state, who, point, source);
      if (!plan || plan.qty < 1) continue;
      const { stock, product } = source;
      const intent = { act: 'act_take_stock', targets: { point, stock, method: String(plan.effect.method) }, numbers: { minutes: Number(plan.effect.effortMinutes) } };
      return { intent, minutes: plan.minutes, qty: plan.qty, product };
    }
  }
  return assert.fail('需要一处能往随身容器里取货的设施');
}

for (const via of ['takeHalt', 'handleAct']) test(`玩家取用已落账，同刻居民决策才出错，${via} 保留实得数量和经过分钟`, async () => {
  const root = testTempRoot('blind-receipt-');
  roots.push(root);
  const { g: initial, who } = await openWorld(root);
  const { intent, minutes, qty, product } = prepareTake(initial, who);
  const loaded = loadSlot(initial.save(0), { saveRoot: root });
  const g = replay_apply(loaded);
  const before = held(g, who, product);
  const at = now(g) + minutes;
  const id = Object.keys(g.state.minds).find((x) => g.state.minds[x].wake > at && !g.state.activities?.[x]);
  assert.ok(id && minutes > 0);
  schedule(g, [id], at);
  const error = new TypeError('decision after settlement');
  const engine = brokenDecision(g, id, error);
  const act = (input) => submitIntent(engine, g.state, g.logBook, input);
  const facts = { qty, asked: qty };
  if (via === 'takeHalt') {
    assert.throws(() => act(intent), (e) => e === error);
    const halt = takeHalt(g.state);
    assert.equal(halt?.advancedMinutes, minutes);
    assert.equal(Object(halt?.settled).ok, true);
    assert.deepEqual(Object(halt?.settled).facts, facts);
  } else {
    const world = { ...g, engine, act };
    const reply = handleAct({ world, caps: loaded.caps }, { payload: 'act', ...intent });
    assert.equal(reply.result, 'error');
    assert.equal(reply.code, 'E-WIRE-REPLY');
    assert.equal(reply.advancedMinutes, minutes);
    assert.deepEqual(reply.facts, facts);
  }
  assert.equal(takeHalt(g.state), null);
  assert.equal(now(g), at);
  assert.equal(g.state.activities?.[who], undefined);
  assert.equal(held(g, who, product) - before, qty);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('玩家本人到期落账抛错，记录故障，打断收尾只取一次并放开双手', () => {
  const { g, who } = open();
  const { intent, minutes, product, qty } = prepareTake(g, who);
  const before = held(g, who, product);
  const at = now(g) + minutes;
  const error = new TypeError('watched settlement');
  const writers = new Map(g.engine.primitiveWriters);
  const take = writers.get('take');
  writers.set('take', (e, st, effect, ctx) => {
    const plan = take(e, st, effect, ctx);
    if (effect.actor !== who || ctx.phase !== PHASE.settle) return plan;
    return { ...plan, write(t) { plan.write(t); throw error; } };
  });
  const engine = { ...g.engine, primitiveWriters: writers };
  engine.advance = (st, book, m, watch, stop) => advance(engine, st, book, m, watch, stop);
  assert.throws(() => submitIntent(engine, g.state, g.logBook, intent), (e) => e === error);
  const seq = g.logBook.inputs.at(-1).seq;
  const events = g.logBook.entries.filter((row) => row.seq === seq && row.actor === who);
  assert.ok(events.some((row) => row.phase === 'settle' && row.cause === error.name && row.ok === false));
  assert.equal(events.filter((row) => row.code === 'E-ACT-CAPACITY').length, 1);
  assert.equal(now(g), at);
  assert.equal(g.state.activities?.[who], undefined);
  assert.deepEqual(takeHalt(g.state), { advancedMinutes: minutes, settled: { ok: false, code: 'E-ACT-CAPACITY',
    facts: { cause: error.name, elapsed: minutes, planned: minutes, qty, asked: qty } } });
  assert.equal(held(g, who, product) - before, qty);
  ok(g.act({ act: 'act_wait', numbers: { minutes: 1 } }));
  assert.equal(now(g), at + 1);
  assert.equal(held(g, who, product) - before, qty);
});

// 取开局已有的交换媒介和可散装的实物，挂出求购。收货账户经正式开户。
function bid(g, who, duration, maker = who) {
  const lots = accountsOf(g.engine, g.state, who);
  const coin = lots.find((a) => a.balance > 0n && isMedium(g.engine, a.resource));
  const goods = lots.find((a) => a.balance > 0n && !isPiece(g.engine, a.account) && physicalItemOf(g.engine, a.resource) !== null && lotSpot(g.engine, g.state, a.account));
  assert.ok(coin && goods);
  let offer;
  tx(g, (t) => {
    let from = coin.account;
    if (maker !== who) {
      from = openAccount(g.engine, g.state, maker, { kind: coin.resource }, coin.purpose, t);
      post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: coin.resource, qty: 1 }, { account: from, delta: 1 }], reason: 'verb_grant' }, t);
    }
    const wantTo = openAccount(g.engine, g.state, maker, { kind: goods.resource }, coin.purpose, t);
    offer = postOffer(g.engine, g.state, { from, qty: 1, wantTo, wantQty: 1, expiresAtMinute: now(g) + duration }, t);
  });
  return offer;
}

// 总纲 §1.3.3，李白 #152 R3 裁定。gen/residents.mjs 只给有住处的居民 openMinds，暂手动登记外来者以防缺住处读取报错。
// 流浪或外来居民的生产路径接入自主决策后，改从该入口验证全链路，撤去手动登记。
test('防御场景：没有常住处的外来者在集市看到求购，能自行决策并过夜', () => {
  const { g, who } = open();
  const market = marketOf(g.engine, g.state, who);
  assert.ok(market);
  move(g, who, market);
  const { template, props } = g.state.created[who];
  const before = new Set(Object.keys(g.state.created));
  effect(g, { op: 'create', kind: 'person', template, facts: { species: props.species, pos: dim(g.engine, g.state, 'person', who, 'pos').value } });
  const other = Object.keys(g.state.created).find((id) => !before.has(id) && kindOfEntity(g.engine, g.state, id) === 'person');
  assert.ok(other && !controlledByPlayer(g.engine, g.state, other));
  assert.equal(homePlaceOf(g.engine, g.state, other), null);
  const order = bid(g, who, minutesPerDay(g.engine));
  assert.equal(demandAt(g.engine, g.state, other, market, now(g), [])?.get(order.want.resource), 1n);
  tx(g, (t) => {
    writePath(g.state, g.engine.P.minds_since(other), now(g), t);
    writePath(g.state, g.engine.P.minds_wake(other), now(g) + 1, t);
  });
  ok(g.advance(minutesPerDay(g.engine)));
  assert.ok(!g.state.terminated?.[other]);
  assert.ok(g.state.activities?.[other]?.due > now(g) || g.state.minds[other].wake > now(g));
  assert.equal(homePlaceOf(g.engine, g.state, other), null);
});

test('跨季步行中断按出发时的路落位，同一状态下新行程仍遇封路', () => {
  const { g: probe, home } = open();
  const { engine, state } = probe;
  const org = governorOf(engine, state, home).org;
  const seat = (o) => String(dim(engine, state, ORG_KIND, o, 'seat').value);
  const from = seat(org);
  const to = adjacentByRoad(engine, from).find((p) => {
    const other = governorOf(engine, state, p)?.org;
    return other && other !== org && isSettlementOrg(engine, state, other) && seat(other) === p;
  });
  assert.ok(to);
  const day = minutesPerDay(engine);
  const midnight = (Math.floor(now(probe) / day) + 1) * day;
  const sun = astroView(engine).solarPhase(midnight);
  const cells = new Set([weatherCellOf(engine, from), weatherCellOf(engine, to)]);
  const { g, who } = open((raw) => {
    // 次日零时当地太阳相位恰好归零，封住第一季的这条边，排除绕道。
    const places = tableOfKind(raw, 'place').rows;
    for (const cell of cells) places[cell].phaseOffset = { num: (sun.den - sun.num) % sun.den, den: sun.den };
    const first = Object.values(Object(raw.vocabDoc).families.season.entries).find((s) => s.phaseFrom.num === 0);
    raw.tableDocs.routes = raw.tableDocs.routes.filter((r) => [from, to].includes(r.from) && [from, to].includes(r.to));
    for (const edge of raw.tableDocs.routes) edge.closedSeasons = [first.order];
  });
  ok(g.advance(midnight - now(g) - 1));
  move(g, who, from);
  const step = { op: 'walk', actor: who, place: to };
  const started = startActivity(g.engine, g.state, { effects: [step] }, who);
  ok(started);
  assert.ok(started.minutes > 1);
  ok(g.advance(1));
  assert.equal(roadBetween(g.engine, g.state, from, to), null);
  tx(g, (t) => assert.equal(interruptActivity(g.engine, g.state, who, 'interrupted', t), true));
  assert.equal(placeOf(g.engine, g.state, who), from);
  assert.equal(walkTarget(g.engine, g.state, who, to), false);
});

test('知情库增量写同一持有人的单个主体，拒绝把物品当作见闻主体', () => {
  const { g, who, home } = open();
  const item = accountsOf(g.engine, g.state, who).map((a) => physicalItemOf(g.engine, a.resource)).find((x) => x !== null);
  assert.ok(item && kindOfEntity(g.engine, g.state, item) === 'item');
  const see = (subject) => runTransaction(g.engine, g.state, (t) =>
    witness(g.engine, g.state, who, subject, ASPECT.place, true, now(g), VIA.saw, true, t));
  ok(see(home));
  ok(g.advance(1));
  const book = g.state.knowing[who];
  const seen = see(home);
  ok(seen);
  assert.equal(seen.value, true);
  assert.equal(recall(g.engine, g.state, who, home, ASPECT.place, now(g)).got, now(g));
  assert.equal(g.state.knowing[who], book);
  assert.equal(see(item).code, 'E-DIM-REF-MISSING');
  assert.equal(book[item], undefined);
});

test('挂单者身亡与直接终止清理均按到期分钟结清两张过期单，只撤活单，不多发号', () => {
  const { g, who } = open();
  const expired = [bid(g, who, 1), bid(g, who, 2)];
  const active = bid(g, who, 4);
  const next = g.state.tradeOffers.next;
  ok(g.advance(3));
  assert.ok(expired.every((x) => g.state.tradeOffers.offers.some((o) => o.id === x.id)));
  // 先单独核终止钩子，不让身亡时在它之前触发的离场收尾替它清账。试写撤回后再走完整身亡路径。
  const rollback = new Error('rollback');
  assert.throws(() => runTransaction(g.engine, g.state, (t) => {
    cancelOffersOnTerminate(g.engine, g.state, { id: who }, t);
    checkClosed();
    throw rollback;
  }), (e) => e === rollback);
  kill(g, who);
  checkClosed();
  function checkClosed() {
    assert.equal(g.state.tradeOffers.next, next);
    for (const o of [...expired, active]) {
      const row = g.state.tradeOffersClosed[o.id];
      assert.equal(row.status, o === active ? 'cancelled' : 'expired');
      assert.equal(row.closedAtMinute, o === active ? now(g) : o.expiresAtMinute);
    }
  }
});

test('挂单者只剩过期单时身亡，没有活单触发提前收摊，闭单仍按到期处理', () => {
  const { g, who } = open();
  const orders = [bid(g, who, 1), bid(g, who, 2)];
  ok(g.advance(3));
  const next = g.state.tradeOffers.next;
  assert.ok(orders.every((x) => g.state.tradeOffers.offers.some((o) => o.id === x.id)));
  kill(g, who);
  assert.equal(g.state.tradeOffers.next, next);
  for (const o of orders) {
    const row = g.state.tradeOffersClosed[o.id];
    assert.equal(row.status, 'expired');
    assert.equal(row.closedAtMinute, o.expiresAtMinute);
  }
});

test('组织解散直接走终止协议，先挂的活单不改后挂的过期单，旁人的单和下一单编号不受影响', () => {
  const { g, who } = open();
  const template = Object.keys(g.engine.registry.tables.get(ORG_KIND).rows).sort()[0];
  effect(g, { op: 'create', kind: ORG_KIND, template, facts: {} });
  const org = Object.keys(g.state.created).find((id) => g.state.created[id].template === template);
  assert.ok(org);
  const active = bid(g, who, 4, org);
  const expired = bid(g, who, 1, org);
  const other = bid(g, who, 4);
  ok(g.advance(2));
  assert.ok(g.state.tradeOffers.offers.some((o) => o.id === expired.id));
  kill(g, org);
  assert.equal(g.state.tradeOffersClosed[active.id].status, 'cancelled');
  assert.equal(g.state.tradeOffersClosed[expired.id].status, 'expired');
  assert.equal(g.state.tradeOffersClosed[expired.id].closedAtMinute, expired.expiresAtMinute);
  assert.ok(g.state.tradeOffers.offers.some((o) => o.id === other.id));
  assert.equal(bid(g, who, 1).seq, other.seq + 1);
});

test('玩家和居民睡下时都清掉已遗忘的面，同一地点较新的记忆仍在', () => {
  const { g, who, home } = open();
  const age = Number(ruleValue(g.engine.docData, 'knowing', 'stabilityMinutes'));
  ok(g.advance(100));
  const npc = Object.keys(g.state.minds).find((x) => !g.state.activities?.[x] && awake(g.engine, g.state, x).ok);
  assert.ok(npc);
  for (const id of [who, npc]) {
    tx(g, (t) => {
      witness(g.engine, g.state, id, home, ASPECT.market, { bids: {}, asks: {} }, now(g) - age - 1, VIA.saw, false, t);
      witness(g.engine, g.state, id, home, ASPECT.place, true, now(g), VIA.saw, true, t);
    });
    assert.ok(g.state.knowing[id][home][ASPECT.market]);
    assert.equal(recall(g.engine, g.state, id, home, ASPECT.market, now(g)), null);
    if (id === who) ok(g.act({ act: 'act_sleep' }));
    else ok(startActivity(g.engine, g.state, { effects: [{ op: 'sleep', actor: id }] }, id));
    assert.equal(g.state.knowing[id][home][ASPECT.market], undefined);
    assert.ok(g.state.knowing[id][home][ASPECT.place]);
  }
});
