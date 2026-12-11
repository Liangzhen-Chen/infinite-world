// ALIVE-1 提速用的派生索引与缓存：不进存档，任何时候都和从状态重建的一样（写入、删除、事务里读过再撤回）；只随真正读到的实体作废。
// 另有一条回归：落账那一刻人没了，这件事不算做成。真实开局、真实写入口，不 mock。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { invalidateTop, installMemoConstants, stateMemo } from '../../server-plugin/kernel/memo.mjs';
import { clockMinute, dueBy, firstDue } from '../../server-plugin/kernel/scheduler.mjs';
import { deleteMatch, setEntityProp, writePath } from '../../server-plugin/kernel/storage.mjs';
import { runTransaction, settleActivity, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { terminated } from '../../server-plugin/rules/body/action-capacity.mjs';
import { bodyOf, bodyView } from '../../server-plugin/rules/body/body.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { sleepMinutes } from '../../server-plugin/rules/status/sleep.mjs';
import { setSeverity, severityOf } from '../../server-plugin/rules/status/status.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { openWorld } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return openWorld(root); };
const THIRST = 'status_thirsty';
const ABORT = 'bform_no_such';
/** 提交一笔写入；abort 为真即在末尾写一个坏值，整笔撤回。 */
function write(g, fn, abort = false) {
  const r = runTransaction(g.engine, g.state, (tx) => {
    fn(tx);
    if (abort) setEntityProp(g.state, Object.keys(g.state.minds)[0], 'pos', ABORT, tx);
  });
  assert.equal(r.ok, !abort, JSON.stringify(r.code));
}

test('1. 到期队列：随机写入、删除、事务里读过再撤回，每一步都和直接按状态排出来的一样', async () => {
  const { g, residents } = await open('perf-queue-');
  const { engine, state } = g;
  const pathOf = engine.P.minds_wake;
  const people = residents.slice(0, 40);
  const check = (where) => {
    const all = Object.keys(state.minds).filter((id) => state.minds[id].wake !== undefined).map((id) => ({ id, at: state.minds[id].wake }));
    all.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    assert.equal(firstDue(engine, state, pathOf), all[0]?.at ?? null, where);
    for (const at of [all[0].at - 1, all[0].at, all[0].at + 7, all[all.length >> 1].at]) {
      assert.deepEqual(dueBy(engine, state, pathOf, at), all.filter((x) => x.at <= at).map((x) => x.id), `${where} at ${at}`);
    }
  };
  check('开局');
  let s = 20261201;
  const rnd = (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % n; };
  let aborted = 0;
  for (let step = 0; step < 300; step += 1) {
    const abort = rnd(3) === 0;
    aborted += abort ? 1 : 0;
    write(g, (tx) => {
      for (let k = rnd(4); k >= 0; k -= 1) {
        const path = pathOf(people[rnd(people.length)]);
        if (rnd(4) === 0) deleteMatch(engine, state, path.pattern, path.segs, tx);
        else writePath(state, path, 1 + rnd(60), tx);
        if (rnd(2) === 0) check(`第 ${step} 步事务内`);
      }
    }, abort);
    check(`第 ${step} 步${abort ? '撤回' : '提交'}后`);
  }
  assert.ok(aborted > 50, '前提：撤回过足够多次');
});

test('2. 撤回后缓存代号恢复原样：事务前建的格照旧命中，事务里建的格不再命中，之后再写照常作废', async () => {
  const { g, residents: [a, b] } = await open('perf-undo-');
  const { engine, state } = g;
  const builds = {};
  // 读的是真实位置；各格的依赖与读的内容一致。
  const read = (name, id, inputs) => stateMemo(state, engine, ['perf-undo', name], () => { builds[name] = (builds[name] ?? 0) + 1; return JSON.stringify(state.created[id].props.pos); }, inputs);
  const all = () => [read('a', a, [['created', a]]), read('b', b, [['created', b]]), read('top', a, [['created']])];
  const before = all();
  const { pos } = state.created[b].props;
  const moved = { ...pos, x: pos.x + 1 };
  write(g, (tx) => {
    setEntityProp(state, a, 'pos', moved, tx);
    assert.equal(read('a', a, [['created', a]]), JSON.stringify(moved), '事务内读到新值');
  }, true);
  assert.deepEqual(all(), before, '撤回后读回旧值');
  assert.deepEqual(builds, { a: 3, b: 1, top: 1 }, '没在事务里重建过的格照旧命中');
  write(g, (tx) => setEntityProp(state, a, 'pos', moved, tx));
  assert.deepEqual(all(), [JSON.stringify(moved), before[1], JSON.stringify(moved)]);
  assert.deepEqual(builds, { a: 4, b: 1, top: 2 });
});

test('3. 事务里代号表满了被清空、再撤回：清空前就过期的格不会复活', async () => {
  const { g, residents } = await open('perf-sweep-');
  const { engine, state } = g;
  const [a, ...others] = residents;
  const path = engine.P.minds_wake(a);
  const read = () => stateMemo(state, engine, ['perf-sweep'], () => state.minds[a].wake, [['minds', a]]);
  try {
    installMemoConstants({ memoMaxCells: 8 });
    invalidateTop(state, 'minds');
    assert.equal(read(), state.minds[a].wake);
    write(g, (tx) => writePath(state, path, 77, tx));
    write(g, (tx) => { for (const id of others.slice(0, 20)) writePath(state, engine.P.minds_wake(id), 5, tx); }, true);
    assert.equal(read(), 77);
  } finally { installMemoConstants({ memoMaxCells: ruleValue(engine.docData, 'kernelConstants', 'memoMaxCells') }); }
});

test('4. 身体与状态标记只随本人和读到的定义行作废：别人走动照旧命中；物种行、状态行有偏离值立刻生效，撤回即还原', async () => {
  const { g, residents: [a, b] } = await open('perf-fine-');
  const { engine, state } = g;
  assert.equal(g.advance(400 - clockMinute(engine, state)).ok, true);
  const body = bodyOf(engine, state, a);
  const { pos } = state.created[b].props;
  write(g, (tx) => setEntityProp(state, b, 'pos', { ...pos, x: pos.x + 1 }, tx));
  assert.equal(bodyOf(engine, state, a), body, '别人走动，同一份身体');

  const plan = Object.keys(engine.registry.tables.get(body.planKind).rows).sort().find((id) => id !== body.planId);
  assert.ok(plan, '前提：还有别的身体图');
  const swap = (tx) => {
    setEntityProp(state, body.speciesId, 'bodyPlan', plan, tx);
    assert.equal(bodyOf(engine, state, a).planId, plan, '物种行的偏离值立刻生效');
  };
  write(g, swap, true);
  assert.equal(bodyOf(engine, state, a).planId, body.planId, '撤回即还原');

  assert.ok(severityOf(engine, state, a, THIRST) > 0n, '前提：身上有口渴');
  assert.equal(terminated(engine, state, a).ok, false);
  const { family } = engine.registry.tables.get('status').rows[String(ruleValue(engine.docData, 'death', 'terminalStatus'))];
  const deadly = (tx) => {
    setEntityProp(state, THIRST, 'family', family, tx);
    assert.equal(terminated(engine, state, a).ok, true, '状态行的偏离值立刻生效');
  };
  write(g, deadly, true);
  assert.equal(terminated(engine, state, a).ok, false, '撤回即还原');
});

/** 让 id 再过约 10.5 分钟渴死：按日需水量手算（亏空每天涨 日需 ÷（体重 × 0.2）），从上一整拍起算；多出的半分钟避开取整。 */
function nearDeath(g, id) {
  const now = clockMinute(g.engine, g.state);
  const tick = Number(ruleValue(g.engine.docData, 'health', 'tickMinutes'));
  const perMinute = g.views.metabolismOf(id).water.base / (bodyView(g.engine, g.state, id).massKg.value * 0.2) / 1440;
  assert.ok(now % tick > 0 && (now % tick) + 20 < tick, '前提：前后都不碰整拍');
  write(g, (tx) => setSeverity(g.engine, g.state, id, THIRST, BigInt(Math.round((1 - perMinute * ((now % tick) + 10.5)) * 1e8)), tx));
}

test('5. 到期落账那一刻先结算到致死线：死照样提交，但这件事没做成，报 E-ACT-CAPACITY，玩家与日志看到的一致', async () => {
  const { g, who } = await open('perf-settle-');
  assert.equal(g.advance(420 - clockMinute(g.engine, g.state)).ok, true);
  nearDeath(g, who);
  assert.equal(sleepMinutes(g.engine, g.state, who), 11, '前提：睡到渴死那一刻就到期');
  const from = g.logBook.entries.length;
  const r = g.act({ act: 'act_sleep' });
  assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, 'E-ACT-CAPACITY', 11]);
  assert.notEqual(g.state.terminated?.[who], undefined, '死已提交');
  assert.equal(g.state.activities?.[who], undefined, '活动记录已删');
  const log = g.logBook.entries.slice(from);
  assert.equal(log.filter((e) => e.verb === 'verb_entity_terminated' && e.payload.id === who).length, 1, '死亡事件恰一条');
  assert.equal(log.filter((e) => e.kind === 'event' && e.ok === false && e.actor === who && e.code === 'E-ACT-CAPACITY').length, 1, '没做成恰记一条');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5c. 等着的人中途渴死：这次等待在死亡结算出来的那一步收住、交还控制权，不把剩下的时间空转完（线 7 裁定 r6）', async () => {
  const { g, who } = await open('perf-wait-');
  assert.equal(g.advance(420 - clockMinute(g.engine, g.state)).ok, true);
  nearDeath(g, who);
  const from = g.logBook.entries.length;
  const r = g.act({ act: 'act_wait', numbers: { minutes: 600 } });
  assert.notEqual(g.state.terminated?.[who], undefined, '前提：等的途中渴死了，死已提交');
  assert.deepEqual([r.ok, r.stoppedByWatch], [true, true], JSON.stringify(r));
  assert.ok(r.advancedMinutes > 0 && r.advancedMinutes < 600, `没等满 600 分钟（走了 ${r.advancedMinutes}）`);
  assert.equal(g.logBook.entries.slice(from).filter((e) => e.verb === 'verb_entity_terminated' && e.payload.id === who).length, 1, '死亡事件恰一条');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5b. 落账入口自己的返回：人没了给 E-ACT-CAPACITY 并带上死亡事件；人还在照旧成功', async () => {
  const { g, residents } = await open('perf-settle-direct-');
  const { engine, state } = g;
  assert.equal(g.advance(420 - clockMinute(engine, state)).ok, true);
  const idle = residents.filter((id) => state.activities?.[id] === undefined && severityOf(engine, state, id, THIRST) > 0n && (sleepMinutes(engine, state, id) ?? 0) > 12);
  const [dying, well] = idle;
  assert.ok(well, '前提：有两个闲着又欠觉的居民');
  nearDeath(g, dying);
  for (const id of [dying, well]) assert.equal(startActivity(engine, state, { effects: [{ op: 'sleep', actor: id }] }, id).ok, true);
  // 只把时钟走到到期那一刻，不经调度器，直接调落账入口看它的返回。
  write(g, (tx) => writePath(state, engine.P.clock_minute(), state.activities[dying].due, tx));
  const out = settleActivity(engine, state, dying);
  assert.deepEqual([out.ok, out.code], [false, 'E-ACT-CAPACITY']);
  assert.ok(out.events.some((e) => e.verb === 'verb_entity_terminated'), '死亡事件没丢');
  assert.notEqual(state.terminated?.[dying], undefined);
  assert.equal(settleActivity(engine, state, well).ok, true);
});
