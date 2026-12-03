// 长局热路径缓存（修正来源依赖声明、年龄有效窗、直查快路径）的正确性：缓存读数任何时候都与在一份没有缓存的状态副本上现算的逐字相同。
// 覆盖：kernel stateMemo 的 valid / same；修正来源 token 随越档立刻变、档内不变；成年人体态在有效窗内命中、越窗立刻重算；事务撤回后不残留；推进后全员读数与现算一致、存读档复演逐字一致。
// 真实开局、真实写入口，不 mock；期望值一律在没有缓存的副本上现算（structuredClone 出的新对象没有任何缓存格）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { frozenTable, invalidateTop, stateMemo } from '../../server-plugin/kernel/memo.mjs';
import { dim, dimOrNull, modifierTokens } from '../../server-plugin/kernel/dimensions.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { canonical, kindOfEntity, setEntityProp, writePath } from '../../server-plugin/kernel/storage.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { ruleRow, ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { asleepBy, terminated } from '../../server-plugin/rules/body/action-capacity.mjs';
import { ageWindow, bodyOf, capabilityFact, relativeAgesFrom } from '../../server-plugin/rules/body/body.mjs';
import { ratesOf } from '../../server-plugin/rules/body/metabolism.mjs';
import { setSeverity, severityOf, stageOf } from '../../server-plugin/rules/status/status.mjs';
import { loadSlot, replay_apply, saveSlot } from '../../server-plugin/index.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { openWorld } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = async (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return { root, ...(await openWorld(root)) }; };
const THIRST = 'status_thirsty';
const MOVING = 'moving';
const ABORT = 'bform_no_such';
/** 提交一笔写入；abort 为真即在末尾写一个坏值，整笔撤回。 */
function write(g, fn, abort = false) {
  const r = runTransaction(g.engine, g.state, (tx) => {
    fn(tx);
    if (abort) setEntityProp(g.state, Object.keys(g.state.minds)[0], 'pos', ABORT, tx);
  });
  assert.equal(r.ok, !abort, JSON.stringify(r.code));
}
/** 在没有任何缓存的状态副本上现算。 */
const fresh = (g, read) => read(structuredClone(g.state));
/** 缓存读数与现算逐字相同（Fact 里有 bigint，按规范文本比不了，逐项深比）。 */
const same = (g, read, where) => assert.deepEqual(read(g.state), fresh(g, read), where);
const sev8 = (x) => BigInt(Math.round(x * 1e8));

test('1. stateMemo 的 valid 与 same：依赖没变还要过 valid；内容相同沿用旧对象；状态整份没变不再调 valid', () => {
  const state = { a: { x: 1 }, b: { y: 1 } };
  let builds = 0;
  let checks = 0;
  let gate = true;
  const read = () => stateMemo(state, undefined, ['t1'], () => { builds += 1; return { v: state.a.x }; }, [['a']], { valid: () => { checks += 1; return gate; }, same: (o, n) => o.v === n.v });
  const first = read();
  assert.equal(read(), first);
  assert.deepEqual([builds, checks], [1, 0], '整份状态没变：直接命中，不调 valid');
  invalidateTop(state, 'b');
  assert.equal(read(), first, '别的顶层键变了：过 valid 后命中');
  assert.deepEqual([builds, checks], [1, 1]);
  gate = false;
  invalidateTop(state, 'b');
  const rebuilt = read();
  assert.deepEqual([builds, checks], [2, 2], 'valid 不过即重建');
  assert.equal(rebuilt, first, '重建出的内容相同：沿用旧对象');
  gate = true;
  state.a.x = 2;
  invalidateTop(state, 'a');
  assert.deepEqual(read(), { v: 2 }, '依赖变了：不调 valid 直接重建');
  assert.notEqual(read(), first);
  assert.equal(builds, 3);
});

test('2. 修正来源 token：严重度在档内变不换、越档立刻换；修正与三率随之重算并与现算一致；撤回即还原、不残留', async () => {
  const { g, residents } = await open('perf-mod-');
  const { engine, state } = g;
  assert.equal(g.advance(400 - clockMinute(engine, state)).ok, true);
  const a = residents.find((id) => severityOf(engine, state, id, THIRST) > 0n);
  assert.ok(a, '前提：有人身上有口渴');
  const stage0 = stageOf(engine, state, THIRST, sev8(0.1));
  assert.equal(stageOf(engine, state, THIRST, sev8(0.2)), stage0, '前提：0.1 与 0.2 同档');
  assert.notEqual(stageOf(engine, state, THIRST, sev8(0.6)), stage0, '前提：0.6 越档');
  write(g, (tx) => setSeverity(engine, state, a, THIRST, sev8(0.1), tx));
  const tokens = modifierTokens(engine, state, a);
  assert.ok(Array.isArray(tokens) && tokens.length > 0, '登记的修正来源都声明了 token');
  const rates = ratesOf(engine, state, a);
  const moving = capabilityFact(engine, state, a, MOVING);

  write(g, (tx) => setSeverity(engine, state, a, THIRST, sev8(0.2), tx));
  assert.deepEqual(modifierTokens(engine, state, a), tokens, '档内：token 不换');
  assert.equal(modifierTokens(engine, state, a)[0], tokens[0]);
  assert.equal(ratesOf(engine, state, a), rates, '档内：三率照旧命中');

  const cross = (tx) => {
    setSeverity(engine, state, a, THIRST, sev8(0.6), tx);
    assert.notEqual(modifierTokens(engine, state, a)[0], tokens[0], '越档：token 立刻换');
    const m = capabilityFact(engine, state, a, MOVING);
    assert.ok(m.value < moving.value, '越档：修正立刻生效');
    assert.deepEqual(m, fresh(g, (s) => capabilityFact(engine, s, a, MOVING)));
    assert.notEqual(ratesOf(engine, state, a), rates, '越档：三率重算');
    same(g, (s) => ratesOf(engine, s, a), '越档后三率与现算一致');
  };
  write(g, cross, true);
  // 事务里重建过的格已换掉；撤回后再读即按事务前的状态重建，内容与事务前相同（不残留事务里的值）。
  assert.deepEqual(modifierTokens(engine, state, a), tokens, '撤回：修正项回到事务前的内容');
  assert.deepEqual(ratesOf(engine, state, a), rates, '撤回：三率回到事务前的值');
  assert.deepEqual(capabilityFact(engine, state, a, MOVING), moving);
  same(g, (s) => ratesOf(engine, s, a), '撤回后三率与现算一致');
  write(g, cross);
  same(g, (s) => capabilityFact(engine, s, a, MOVING), '提交后修正与现算一致');
});

test('3. 年龄有效窗：窗内每一分钟命中且与现算逐字相同，窗外第一分钟立刻重算；成年人窗长到下一阶段，未成年人每次相对成熟度变就重算', async () => {
  const { g, residents } = await open('perf-age-');
  const { engine, state } = g;
  const windowOf = (id) => {
    const body = bodyOf(engine, state, id);
    return ageWindow(engine, state, body, id, relativeAgesFrom(engine, state, body, id).lifespan);
  };
  const now = clockMinute(engine, state);
  const spans = residents.map((id) => ({ id, ...windowOf(id) }));
  assert.ok(spans.every((w) => w.from === now && w.until >= now), '窗从此刻起');
  const adult = spans.find((w) => w.until - now > 365 * 1440 && w.until < Number.MAX_SAFE_INTEGER);
  const child = spans.find((w) => w.until - now < 1440);
  assert.ok(adult && child, '前提：有窗长过一年、到下一阶段为止的成年人，也有窗短于一天的未成年人');
  let changed = 0;
  for (const { id, until } of [adult, child]) {
    const cached = ratesOf(engine, state, id);
    const at = (minute, check) => write(g, (tx) => { writePath(state, engine.P.clock_minute(), minute, tx); check(); }, true);
    at(until, () => {
      assert.equal(ratesOf(engine, state, id), cached, `${id} 窗内最后一分钟：命中`);
      same(g, (s) => ratesOf(engine, s, id), `${id} 窗内最后一分钟与现算一致`);
    });
    at(until + 1, () => {
      assert.notEqual(ratesOf(engine, state, id), cached, `${id} 出窗：重算`);
      same(g, (s) => ratesOf(engine, s, id), `${id} 出窗与现算一致`);
      changed += JSON.stringify(fresh(g, (s) => ratesOf(engine, s, id)), (k, v) => (typeof v === 'bigint' ? String(v) : v)) === JSON.stringify(cached, (k, v) => (typeof v === 'bigint' ? String(v) : v)) ? 0 : 1;
    });
    // 出窗时在事务里重建的格，撤回后按此刻的时钟不在它的窗里，再读即重建：值与事务前相同。
    assert.deepEqual(ratesOf(engine, state, id), cached, `${id} 撤回时钟：读回事务前的值`);
    same(g, (s) => ratesOf(engine, s, id), `${id} 撤回时钟后与现算一致`);
  }
  assert.ok(changed >= 1, '窗是紧的：出窗那一分钟读数真的变了（至少一人）');
  // 出生时刻改了（实体记录变）：不论窗多长都立刻重算。
  const cached = ratesOf(engine, state, adult.id);
  assert.equal(ratesOf(engine, state, adult.id), cached);
  write(g, (tx) => {
    const birth = Number(dim(engine, state, kindOfEntity(engine, state, adult.id), adult.id, 'birthMinute').value);
    setEntityProp(state, adult.id, 'birthMinute', birth - 60 * 365 * 1440, tx);
    assert.notEqual(ratesOf(engine, state, adult.id), cached, '出生时刻变了：重算');
    same(g, (s) => ratesOf(engine, s, adult.id), '出生时刻变了与现算一致');
  }, true);
  assert.equal(ratesOf(engine, state, adult.id), cached, '撤回：照旧命中');
});

test('4. 直查快路径：报错照抛、抛出的不记；实体一有记录即改按状态读，撤回即还原；没声明 token 的修正来源不跨写入复用', async () => {
  const { g, residents } = await open('perf-frozen-');
  const { engine, state } = g;
  assert.throws(() => frozenTable({}, 't'), /frozen/, '会变的对象不许直查');
  for (let i = 0; i < 2; i += 1) {
    assert.throws(() => ruleValue(engine.docData, 'no_such_table', 'k'), { code: 'E-DIM-DOMAIN-RANGE' });
    assert.throws(() => ruleRow(engine.docData, 'economyResources', 'res_no_such'), { code: 'E-DIM-REF-MISSING' });
    assert.throws(() => dim(engine, state, 'person', residents[0], 'no_such_dimension'), { code: 'E-DIM-UNKNOWN-READ' });
  }
  const person = Object.keys(engine.registry.tables.get('person').rows).find((id) => !Object.hasOwn(state.created, id) && dimOrNull(engine, state, 'person', id, 'birthMinute') !== null);
  assert.ok(person, '前提：有还没有记录、只在加载期数据里的人');
  const loaded = dim(engine, state, 'person', person, 'birthMinute');
  assert.equal(dim(engine, state, 'person', person, 'birthMinute'), loaded, '加载期读数直查命中');
  const id = residents[0];
  const before = dim(engine, state, kindOfEntity(engine, state, id), id, 'birthMinute').value;
  write(g, (tx) => {
    setEntityProp(state, id, 'birthMinute', before - 1440, tx);
    assert.equal(dim(engine, state, kindOfEntity(engine, state, id), id, 'birthMinute').value, before - 1440);
  }, true);
  assert.equal(dim(engine, state, kindOfEntity(engine, state, id), id, 'birthMinute').value, before, '撤回：不残留');

  const silent = { ...engine, modifierSources: Object.freeze([...engine.modifierSources, (v) => v]) };
  assert.equal(modifierTokens(silent, state, id), null);
  const copy = structuredClone(state);
  const first = ratesOf(silent, copy, id);
  invalidateTop(copy, 'unrelated');
  assert.notEqual(ratesOf(silent, copy, id), first, '说不清读什么的来源：任何写入后都现算');
});

test('5. 推进 3 小时后全员读数与现算一致；存档后读档复演，状态与日志逐字一致', async () => {
  const { g, root, who, residents } = await open('perf-equiv-');
  const { engine } = g;
  assert.equal(g.advance(180).ok, true);
  const ids = [...residents, who];
  const read = (s) => ids.map((id) => [ratesOf(engine, s, id), terminated(engine, s, id), asleepBy(engine, s, id), modifierTokens(engine, s, id)?.length]);
  same(g, read, '全员三率与状态标记');
  saveSlot(g, 0);
  const back = replay_apply(loadSlot({ slot: 0 }, { saveRoot: root }));
  assert.equal(canonical(back.state), canonical(g.state), '复演后状态逐字一致');
  assert.equal(canonical(back.logBook.entries), canonical(g.logBook.entries), '复演后日志逐字一致');
  assert.equal(back.advance(120).ok, true);
  assert.equal(g.advance(120).ok, true);
  assert.equal(canonical(back.state), canonical(g.state), '复演后接着推进，状态逐字一致');
  assert.equal(canonical(back.logBook.entries), canonical(g.logBook.entries), '复演后接着推进，日志逐字一致');
});
