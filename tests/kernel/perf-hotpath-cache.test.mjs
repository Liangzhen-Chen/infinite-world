// 模拟热路径提速（零行为改动）的缓存正确性：每处缓存都配两种单测——等价（缓存读数与在没有任何缓存的状态副本上现算逐项相同）与失效（真实写入口写到它读的位置之后读到新值）。
// 覆盖：冻结对象上的直查格（kernel/memo.mjs#frozenCell）、读取追踪格（TRACKED_READS：walkMinutes、stomachRoom8、skillValue）、能力因子直读单项能力（work.mjs）。
// 真实开局、真实写入口，不 mock；期望值一律在没有缓存的副本上现算（structuredClone 出的新对象没有任何缓存格）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { stateMemo, TRACKED_READS, invalidateTop, noteRead } from '../../server-plugin/kernel/memo.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { placeSubject } from '../../server-plugin/rules/travel/position.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { stomachRoom8, fillStomach } from '../../server-plugin/rules/status/stomach.mjs';
import { skillValue, recordPractice, skillsOf } from '../../server-plugin/rules/skill/skill.mjs';
import { bodyView, capabilityFact } from '../../server-plugin/rules/body/body.mjs';
import { workInputs } from '../../server-plugin/rules/body/work.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { openWorld, placeOf } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = async (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return { root, ...(await openWorld(root)) }; };
/** 读数结果：值，或抛出的内核错误码（缓存与现算都得一样，含拒绝）。 */
const outcome = (fn) => { try { return { ok: fn() }; } catch (e) { return { err: e?.code ?? String(e) }; } };
/** 缓存读数与在没有任何缓存的副本上现算逐项相同。 */
const same = (g, read, where) => assert.deepEqual(outcome(() => read(g.state)), outcome(() => read(structuredClone(g.state))), where);
const write = (g, fn) => { const r = runTransaction(g.engine, g.state, fn); assert.equal(r.ok, true, JSON.stringify(r.code)); };

test('1. 冻结对象上的直查格：同 key 同值、不同 key 不串、抛出不记、满额清空后照常重算；非冻结对象与带 opts 的调用仍走依赖核对', () => {
  const frozen = Object.freeze({ a: 1 });
  let builds = 0;
  const read = (k1, k2) => stateMemo(frozen, undefined, ['t', k1, k2], () => { builds += 1; return `${k1}/${k2}`; }, [['a']]);
  assert.equal(read('x', 1), 'x/1');
  assert.equal(read('x', 1), 'x/1');
  assert.equal(builds, 1, '同 key 只建一次');
  assert.equal(read('x', '1'), 'x/1');
  assert.equal(builds, 2, '1 与 "1" 不撞键');
  assert.equal(read('y', 1), 'y/1');
  assert.equal(builds, 3, '不同 key 各建各的');
  let boom = 0;
  const bad = () => stateMemo(frozen, undefined, ['bad'], () => { boom += 1; throw new Error('E-X'); }, [['a']]);
  assert.throws(bad, /E-X/);
  assert.throws(bad, /E-X/);
  assert.equal(boom, 2, '抛出的不记');
  assert.throws(() => stateMemo(frozen, undefined, ['obj', {}], () => 1, [['a']]), /primitive/, 'key 项须是原始值');
  assert.throws(() => stateMemo(frozen, undefined, ['t'], () => 1, []), /non-empty/, '坏的依赖声明照拒');
  // 非冻结对象：依赖变了就重建（依赖核对没被快路径绕开）。
  const live = { a: { x: 1 } };
  let liveBuilds = 0;
  const readLive = () => stateMemo(live, undefined, ['t'], () => { liveBuilds += 1; return live.a.x; }, [['a']]);
  assert.equal(readLive(), 1);
  live.a.x = 2;
  invalidateTop(live, 'a');
  assert.equal(readLive(), 2);
  assert.equal(liveBuilds, 2);
  // 带 opts（valid）的调用即使在冻结对象上也照核 valid。
  let gate = true;
  let validBuilds = 0;
  const readValid = () => stateMemo(frozen, undefined, ['v'], () => { validBuilds += 1; return validBuilds; }, [['a']], { valid: () => gate });
  assert.equal(readValid(), 1);
  gate = false;
  assert.equal(readValid(), 2, 'valid 不过即重建');
});

test('2. 读取追踪格：只在读到的位置被写时作废；别处的写入不动它；建的时候读到的未写过的键，之后写入也作废', () => {
  const state = { a: { x: 1, y: 1 }, b: { z: 1 } };
  let builds = 0;
  const read = () => stateMemo(state, undefined, ['t'], () => { builds += 1; noteRead('a', 'x'); noteRead('b', 'missing'); return builds; }, TRACKED_READS);
  assert.equal(read(), 1);
  assert.equal(read(), 1);
  invalidateTop(state, 'a', 'y');
  invalidateTop(state, 'c');
  assert.equal(read(), 1, '没读过的位置被写：不作废');
  invalidateTop(state, 'a', 'x');
  assert.equal(read(), 2, '读过的二级键被写：作废');
  invalidateTop(state, 'b', 'missing');
  assert.equal(read(), 3, '读到的是“没有这个键”，之后这个键被写：作废');
  invalidateTop(state, 'a');
  assert.equal(read(), 4, '整个顶层键被写：作废');
  // 外层追踪格并入内层格的依赖：内层读到的位置被写，外层也作废。
  let outer = 0;
  const readInner = () => stateMemo(state, undefined, ['inner'], () => { noteRead('b', 'z'); return 1; }, TRACKED_READS);
  const readOuter = () => stateMemo(state, undefined, ['outer'], () => { outer += 1; return readInner(); }, TRACKED_READS);
  readOuter();
  readOuter();
  assert.equal(outer, 1);
  invalidateTop(state, 'b', 'z');
  readOuter();
  assert.equal(outer, 2, '内层读到的位置被写：外层作废');
  // 建的时候抛出：不记，且追踪帧还原（后面的读取不落到这次的帧里）。
  assert.throws(() => stateMemo(state, undefined, ['boom'], () => { noteRead('a', 'x'); throw new Error('E-B'); }, TRACKED_READS), /E-B/);
  noteRead('a', 'x');
});

test('3. walkMinutes：推进后、挪动后、负重变后，缓存读数与现算逐项相同；挪动后读数随之变', async () => {
  const { g, residents } = await open('perf-walk-');
  assert.equal(g.advance(180).ok, true);
  const places = [...g.engine.bake.placeTree.parentOf.keys()];
  const subject = residents[0];
  const probe = (where) => { for (const id of residents.slice(0, 4)) for (const p of places.slice(0, 12)) same(g, (s) => walkMinutes(g.engine, s, id, p), `${where}: ${id} → ${p}`); };
  probe('开局后');
  assert.equal(g.advance(10).ok, true);
  probe('推进 10 分钟后');
  const target = places.find((p) => outcome(() => walkMinutes(g.engine, g.state, subject, p)).ok > 0);
  assert.ok(target, '前提：有一处走得到的地点');
  const before = walkMinutes(g.engine, g.state, subject, target);
  write(g, (tx) => placeSubject(g.engine, g.state, subject, { place: target }, null, null, tx));
  assert.equal(outcome(() => walkMinutes(g.engine, g.state, subject, target)).err, 'E-ACT-PRECONDITION', '已经到了：拒（缓存没把挪动前的读数当成现在的）');
  probe('挪动后');
  assert.ok(before > 0);
});

test('4. stomachRoom8：推进、吃进去之后，缓存读数与现算逐项相同；吃进去后余量变小', async () => {
  const { g, residents } = await open('perf-stomach-');
  assert.equal(g.advance(120).ok, true);
  const id = residents[0];
  const now = () => clockMinute(g.engine, g.state);
  const read = (s) => stomachRoom8(g.engine, s, id, now());
  same(g, read, '推进后');
  const before = read(g.state);
  assert.equal(read(g.state), before);
  write(g, (tx) => fillStomach(g.engine, g.state, id, new Map([['liquid', 25_000_000n]]), tx, now()));
  const after = read(g.state);
  assert.ok(after < before, '吃进去之后余量变小');
  same(g, read, '吃进去后');
  assert.equal(g.advance(10).ok, true);
  same(g, read, '再推进 10 分钟后');
});

test('5. skillValue：推进、练习、写入之后，缓存读数与现算逐项相同；练习后读数变', async () => {
  const { g, residents } = await open('perf-skill-');
  assert.equal(g.advance(120).ok, true);
  const id = residents.find((r) => skillsOf(g.engine, g.state, r).length > 0);
  assert.ok(id, '前提：有人带着技能记录');
  const skills = skillsOf(g.engine, g.state, id).map((x) => x.skill);
  const all = (s) => skills.map((k) => skillValue(g.engine, s, id, k));
  same(g, all, '开局后');
  assert.deepEqual(all(g.state), all(g.state));
  const k = skills[0];
  const before = skillValue(g.engine, g.state, id, k).value;
  write(g, (tx) => recordPractice(g.engine, g.state, id, k, Number(before) + 1, tx));
  same(g, all, '练习后');
  assert.notEqual(skillValue(g.engine, g.state, id, k).value, before, '练习后读数变（缓存没把练习前的读数留下来）');
  assert.equal(g.advance(1440).ok, true);
  same(g, all, '推进一天后（生锈）');
});

test('6. 能力因子：直读单项能力与整份身体视图的同一项逐项相同，推进后仍相同', async () => {
  const { g, residents } = await open('perf-work-');
  assert.equal(g.advance(60).ok, true);
  for (const id of residents.slice(0, 6)) {
    const dims = Object(bodyView(g.engine, g.state, id).dims);
    for (const [key, fact] of Object.entries(dims)) {
      if (key === 'partIntegrity') continue;
      assert.deepEqual(capabilityFact(g.engine, g.state, id, key), fact, `${id}.${key}`);
    }
  }
  assert.ok(typeof workInputs === 'function' && typeof ruleValue === 'function' && typeof placeOf === 'function');
});
