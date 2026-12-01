// FIX-AUDIT 内核三项修复单测（写码方自补，不作验收依据）：
// ① engine.vocabIndex 由 mount 装配（词表代号索引只读）；② 写入深校验（任何登记类型交 checkValue 递归核，任何路径的值须能规范序列化，createEntity 的 props 同走）；
// ③ 缓存：二级键失效粒度、dim 按实体 id 依赖、每个 state 的格数与二级键代号表有上限（memoMaxCells，FIFO 淘汰，清空即整体失效）。
// 前提一律由真实开局（index.mjs#init）与真实事务（runTransaction）产生；期望值按维度表头与词表现算，不抄仓库此刻的数。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { init } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { canonical, createEntity, setEntityProp, writePath } from '../../server-plugin/kernel/storage.mjs';
import { dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { stateMemo, invalidateTop, installMemoConstants } from '../../server-plugin/kernel/memo.mjs';
import { clone } from '../../server-plugin/kernel/bytes.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';

const dirs = [];
after(() => { for (const d of dirs) removeTempRoot(d); });

async function boot() {
  const dir = testTempRoot('fixaudit');
  dirs.push(dir);
  return init(express.Router(), { saveRoot: pathToFileURL(join(dir, '/')) });
}
const capOf = (g) => /** @type {number} */ (ruleValue(g.engine.docData, 'kernelConstants', 'memoMaxCells'));
/** 临时换缓存容量跑 fn，跑完装回登记值（容量是进程内全局，不能漏恢复）。 */
function withCap(g, cap, fn) {
  installMemoConstants({ memoMaxCells: cap });
  try { return fn(); } finally { installMemoConstants({ memoMaxCells: capOf(g) }); }
}
let seq = 0;
const newId = () => `item_fa${++seq}`;
const codeOf = (g, fn) => { const r = runTransaction(g.engine, g.state, fn); return r.ok ? 'ok' : r.code; };
const entriesOf = (g, family) => Object.keys(g.engine.vocab.families[family].entries);
const itemDims = (g) => g.engine.registry.tables.get('item');

/**
 * 同一事务里先写一批合法值（建实体、写合法的 bulkForm），再做 bad(tx, id)：必须被拒（给定码），且整笔回滚，前后 canonical(state) 完全相同。
 * @param {any} g @param {string} code @param {(tx: any, id: string) => void} bad
 */
function assertRejected(g, code, bad) {
  const before = canonical(g.state);
  const id = newId();
  const r = runTransaction(g.engine, g.state, (tx) => {
    createEntity(g.state, id, 'item', {}, tx);
    setEntityProp(g.state, id, 'bulkForm', entriesOf(g, 'bulkform')[0], tx);
    bad(tx, id);
  });
  assert.deepEqual([r.ok, r.code], [false, code]);
  assert.equal(canonical(g.state), before);
}

// ---------- ① vocabIndex ----------

test('①engine.vocabIndex 由 mount 装配且只读；合法词表 ref 写入成功，不存在的代号与别的词表族的代号都 E-DIM-REF-MISSING', async () => {
  const g = await boot();
  const idx = g.engine.vocabIndex;
  assert.ok(idx instanceof Map && idx.size > 0);
  for (const op of [() => idx.set('x', { family: 'f', prefix: 'p' }), () => idx.delete(entriesOf(g, 'bulkform')[0]), () => idx.clear()]) assert.throws(op, (e) => Object(e).code === 'E-DIM-STRUCT-FIELD');
  assert.equal(idx.get(entriesOf(g, 'bulkform')[0]).family, 'bulkform');

  const good = entriesOf(g, 'bulkform')[0];
  const id = newId();
  assert.equal(codeOf(g, (tx) => { createEntity(g.state, id, 'item', {}, tx); setEntityProp(g.state, id, 'bulkForm', good, tx); }), 'ok');
  assert.equal(g.state.created[id].props.bulkForm, good);
  const other = entriesOf(g, 'class')[0];
  assert.equal(idx.get(other).family, 'class', '前提：另一个词表族的真实代号');
  for (const bad of ['bform_no_such_entry', other]) {
    assertRejected(g, 'E-DIM-REF-MISSING', (tx, i) => setEntityProp(g.state, i, 'bulkForm', bad, tx));
  }
});

// ---------- ② 深校验 ----------

test('②非法枚举值（词表族外、别族代号）被拒，合法枚举写入成功；整笔回滚', async () => {
  const g = await boot();
  const good = entriesOf(g, 'quality')[0];
  for (const bad of ['quality_no_such', entriesOf(g, 'size')[0]]) {
    assertRejected(g, 'E-DIM-DOMAIN-ENUM', (tx, i) => setEntityProp(g.state, i, 'qualityTier', bad, tx));
  }
  // 外形就不是串的报外形码（FIX-0B 口径）
  assertRejected(g, 'E-DIM-DOMAIN-RANGE', (tx, i) => setEntityProp(g.state, i, 'qualityTier', 7, tx));
  const id = newId();
  assert.equal(codeOf(g, (tx) => { createEntity(g.state, id, 'item', {}, tx); setEntityProp(g.state, id, 'qualityTier', good, tx); }), 'ok');
});

test('②struct 缺必填字段、多余字段、字段类型不合都被拒；整笔回滚', async () => {
  const g = await boot();
  const field = entriesOf(g, 'field')[0];
  // emits 是 list<struct{field, ratePerStep 必填; chance 可空}>；guard 是 struct{thicknessMm, coverBps}
  assertRejected(g, 'E-DIM-STRUCT-FIELD', (tx, i) => setEntityProp(g.state, i, 'emits', [{ field }], tx));
  assertRejected(g, 'E-DIM-STRUCT-FIELD', (tx, i) => setEntityProp(g.state, i, 'emits', [{ field, ratePerStep: 1, extra: 1 }], tx));
  assertRejected(g, 'E-DIM-STRUCT-FIELD', (tx, i) => setEntityProp(g.state, i, 'guard', { thicknessMm: 1, coverBps: 5000, extra: true }, tx));
  assertRejected(g, 'E-DIM-DOMAIN-RANGE', (tx, i) => setEntityProp(g.state, i, 'guard', { thicknessMm: 1, coverBps: 99999 }, tx));
  assertRejected(g, 'E-DIM-DOMAIN-RANGE', (tx, i) => setEntityProp(g.state, i, 'emits', [{ field, ratePerStep: 'fast' }], tx));
  assertRejected(g, 'E-DIM-REF-MISSING', (tx, i) => setEntityProp(g.state, i, 'emits', [{ field: 'field_no_such', ratePerStep: 1 }], tx));
});

test('②map（键、值）、set（未排序）、list 元素的嵌套错误被拒；整笔回滚', async () => {
  const g = await boot();
  const ability = entriesOf(g, 'ability')[0];
  assertRejected(g, 'E-DIM-REF-MISSING', (tx, i) => setEntityProp(g.state, i, 'abilities', { ability_no_such: 1 }, tx));
  assertRejected(g, 'E-DIM-DOMAIN-RANGE', (tx, i) => setEntityProp(g.state, i, 'abilities', { [ability]: 9 }, tx));
  const [s1, s2] = entriesOf(g, 'season');
  assertRejected(g, 'E-DIM-DOMAIN-SIZE', (tx, i) => setEntityProp(g.state, i, 'produceSeason', [s2, s1], tx));
  assertRejected(g, 'E-DIM-DOMAIN-RANGE', (tx, i) => setEntityProp(g.state, i, 'produceSeason', 'not-a-list', tx));
});

test('②嵌套的 NaN / Infinity（map、list、struct、set 内）报 E-DET-NONFINITE，嵌套 undefined、函数、稀疏数组报 E-DIM-STRUCT-FIELD；整笔回滚', async () => {
  const g = await boot();
  const field = entriesOf(g, 'field')[0];
  const ability = entriesOf(g, 'ability')[0];
  assertRejected(g, 'E-DET-NONFINITE', (tx, i) => setEntityProp(g.state, i, 'abilities', { [ability]: NaN }, tx));
  assertRejected(g, 'E-DET-NONFINITE', (tx, i) => setEntityProp(g.state, i, 'abilities', { [ability]: Infinity }, tx));
  assertRejected(g, 'E-DET-NONFINITE', (tx, i) => setEntityProp(g.state, i, 'emits', [{ field, ratePerStep: -Infinity }], tx));
  assertRejected(g, 'E-DET-NONFINITE', (tx, i) => setEntityProp(g.state, i, 'guard', { thicknessMm: NaN, coverBps: 5000 }, tx));
  assertRejected(g, 'E-DIM-STRUCT-FIELD', (tx, i) => setEntityProp(g.state, i, 'guard', { thicknessMm: 1, coverBps: undefined }, tx));
  assertRejected(g, 'E-DIM-STRUCT-FIELD', (tx, i) => setEntityProp(g.state, i, 'emits', [{ field, ratePerStep: 1, chance: undefined }], tx));
  assertRejected(g, 'E-DIM-STRUCT-FIELD', (tx, i) => setEntityProp(g.state, i, 'abilities', { [ability]: () => 1 }, tx));
  assertRejected(g, 'E-DIM-STRUCT-FIELD', (tx, i) => setEntityProp(g.state, i, 'emits', new Array(2), tx));
  assertRejected(g, 'E-DIM-STRUCT-FIELD', (tx, i) => setEntityProp(g.state, i, 'produceSeason', [undefined], tx));
});

test('②非 created 路径的值同样须能规范序列化（嵌套 NaN、undefined、函数、稀疏数组）；顶层非有限数照旧拒', async () => {
  const g = await boot();
  assert.equal(typeof Object(g.engine.docData.owners).pathTypes['genDone.*'], 'string', '前提：genDone.*（list 值）已登记，不是 created 路径');
  const path = () => g.engine.P.genDone(newId().replace('item_', 'npc_'));
  const cases = [[[NaN], 'E-DET-NONFINITE'], [[{ a: Infinity }], 'E-DET-NONFINITE'], [[{ a: undefined }], 'E-DIM-STRUCT-FIELD'], [[() => 1], 'E-DIM-STRUCT-FIELD'], [new Array(1), 'E-DIM-STRUCT-FIELD'], [undefined, 'E-DIM-STRUCT-FIELD'], [NaN, 'E-DET-NONFINITE']];
  for (const [value, code] of cases) {
    const before = canonical(g.state);
    const r = runTransaction(g.engine, g.state, (tx) => { writePath(g.state, path(), value, tx); });
    assert.deepEqual([r.ok, r.code], [false, code], String(value));
    assert.equal(canonical(g.state), before);
  }
  const r = runTransaction(g.engine, g.state, (tx) => { writePath(g.state, path(), [], tx); });
  assert.equal(r.ok, true);
});

test('②createEntity 带坏 props 被拒（逐维度同 writePath），好 props 落成可读的偏离行；整笔回滚', async () => {
  const g = await boot();
  const field = entriesOf(g, 'field')[0];
  /** @type {Array<[any, string]>} */
  const bad = [
    [{ bulkForm: 'bform_no_such' }, 'E-DIM-REF-MISSING'],
    [{ bulkForm: entriesOf(g, 'class')[0] }, 'E-DIM-REF-MISSING'],
    [{ bulkForm: null }, 'E-DIM-REF-MISSING'],
    [{ qualityTier: 'quality_no_such' }, 'E-DIM-DOMAIN-ENUM'],
    [{ guard: { thicknessMm: 1, coverBps: 5000, extra: 1 } }, 'E-DIM-STRUCT-FIELD'],
    [{ emits: [{ field }] }, 'E-DIM-STRUCT-FIELD'],
    [{ guard: { thicknessMm: NaN, coverBps: 5000 } }, 'E-DET-NONFINITE'],
    [{ guard: { thicknessMm: 1, coverBps: undefined } }, 'E-DIM-STRUCT-FIELD'],
    [{ noSuchDimension: 1 }, 'E-DIM-UNKNOWN-READ'],
    [{ bulkForm: undefined }, 'E-DIM-STRUCT-FIELD'],
  ];
  for (const [props, code] of bad) assertRejected(g, code, (tx) => createEntity(g.state, newId(), 'item', props, tx));
  for (const props of [undefined, null, [], 'x']) assertRejected(g, 'E-DIM-STRUCT-FIELD', (tx) => createEntity(g.state, newId(), 'item', props, tx));
  const id = newId();
  const good = { bulkForm: entriesOf(g, 'bulkform')[0], guard: { thicknessMm: 1.5, coverBps: 5000 }, emits: [{ field, ratePerStep: 0.5, chance: null }] };
  assert.equal(codeOf(g, (tx) => createEntity(g.state, id, 'item', good, tx)), 'ok');
  assert.equal(dimOrNull(g.engine, g.state, 'item', id, 'guard').value.coverBps, 5000);
});

test('②建档时声明了 nullable 的 ref 可取 null；不可空的 null、空串照旧拒；改写成 null 照旧拒（不论 nullable）', async () => {
  const g = await boot();
  const dims = itemDims(g).dimensions;
  assert.equal(dims.fuelClass.type === 'ref' && dims.fuelClass.nullable, true, '前提：fuelClass 是可空 ref');
  assert.equal(dims.bulkForm.type === 'ref' && dims.bulkForm.nullable !== true, true, '前提：bulkForm 是不可空 ref');
  const id = newId();
  assert.equal(codeOf(g, (tx) => createEntity(g.state, id, 'item', { fuelClass: null }, tx)), 'ok');
  assert.equal(g.state.created[id].props.fuelClass, null);
  for (const props of [{ bulkForm: null }, { fuelClass: '' }]) {
    assertRejected(g, 'E-DIM-REF-MISSING', (tx) => createEntity(g.state, newId(), 'item', props, tx));
  }
  assertRejected(g, 'E-DIM-REF-MISSING', (tx, i) => setEntityProp(g.state, i, 'fuelClass', null, tx));
});

test('②各类合法复合值可写入且能 canonical（struct、list<struct>、map、set、curve、可空 null、rx 字符串）', async () => {
  const g = await boot();
  const field = entriesOf(g, 'field')[0];
  const ability = entriesOf(g, 'ability')[0];
  const season = entriesOf(g, 'season').slice(0, 2).sort();
  const id = newId();
  const values = {
    guard: { thicknessMm: 2, coverBps: 100 },
    emits: [{ field, ratePerStep: 0.25 }, { field, ratePerStep: 1, chance: null }],
    abilities: { [ability]: 3 },
    produceSeason: season,
    qualityTier: entriesOf(g, 'quality')[0],
    bulkForm: entriesOf(g, 'bulkform')[0],
    acceptsMaterial: { [entriesOf(g, 'matgroup')[0]]: 'some rx text' },
  };
  const r = runTransaction(g.engine, g.state, (tx) => {
    createEntity(g.state, id, 'item', {}, tx);
    for (const [k, v] of Object.entries(values)) setEntityProp(g.state, id, k, v, tx);
  });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.doesNotThrow(() => canonical(g.state));
  assert.deepEqual(g.state.created[id].props, values);
  // 曲线在 recipe 表：合法的点列可写，x 不严格递增被拒（交 checkValue，不另写一套）
  const rid = 'recipe_fa_curve';
  const curveCode = (pts) => codeOf(g, (tx) => { createEntity(g.state, rid + (seq += 1), 'recipe', {}, tx); setEntityProp(g.state, rid + seq, 'batchFactor', pts, tx); });
  assert.equal(curveCode([[1, 0.5], [2, 1]]), 'ok');
  assert.equal(curveCode([[2, 0.5], [1, 1]]), 'E-DIM-DOMAIN-CURVE');
  assert.equal(curveCode([[1, 0.5], [2, NaN]]), 'E-DET-NONFINITE');
  // rx：运行期没有「可读哪些维度」的作用域，顶层与嵌套都只核是字符串
  assert.equal(codeOf(g, (tx) => { createEntity(g.state, rid + (seq += 1), 'recipe', {}, tx); setEntityProp(g.state, rid + seq, 'failureRX', 'anything goes', tx); }), 'ok');
  assert.equal(codeOf(g, (tx) => { createEntity(g.state, rid + (seq += 1), 'recipe', {}, tx); setEntityProp(g.state, rid + seq, 'failureRX', 5, tx); }), 'E-DIM-DOMAIN-RANGE');
  assertRejected(g, 'E-DIM-DOMAIN-RANGE', (tx, i) => setEntityProp(g.state, i, 'acceptsMaterial', { [entriesOf(g, 'matgroup')[0]]: 5 }, tx));
});

// ---------- ③ 缓存 ----------

/** 找一个加载期行上有值的 (id, 维度)，供「静态行的格」用。 */
function loadedFact(g) {
  const doc = itemDims(g);
  for (const lid of Object.keys(doc.rows)) {
    for (const dimension of Object.keys(doc.dimensions)) {
      if (dimOrNull(g.engine, g.state, 'item', lid, dimension) !== null) return { lid, dimension };
    }
  }
  throw new Error('no loaded item fact');
}

test('③失效粒度：写实体 A 只让依赖 A 的格重算；依赖实体 B、静态行的格仍命中；依赖 [top] 与 [top,*] 的格重算；回滚后读回旧值', async () => {
  const g = await boot();
  const e = g.engine;
  const [A, B, C] = [newId(), newId(), newId()];
  const forms = entriesOf(g, 'bulkform');
  assert.equal(codeOf(g, (tx) => { for (const id of [A, B]) { createEntity(g.state, id, 'item', {}, tx); setEntityProp(g.state, id, 'bulkForm', forms[0], tx); } }), 'ok');
  const { lid, dimension } = loadedFact(g);
  const read = (id, d = 'bulkForm') => dimOrNull(e, g.state, 'item', id, d);
  const [fa, fb, fl] = [read(A), read(B), read(lid, dimension)];
  assert.equal(fa.value, forms[0]);
  assert.equal(read(C), null, '前提：C 还没建');
  const byCounts = { top: 0, wild: 0, a: 0, b: 0, st: 0 };
  const memo = (name, inputs) => stateMemo(g.state, e, ['fa', name], () => { byCounts[name] += 1; return byCounts[name]; }, inputs);
  const cells = { top: [['created']], wild: [['created', '*']], a: [['created', A]], b: [['created', B]], st: [['tableDocs']] };
  for (const [n, inp] of Object.entries(cells)) memo(n, inp);
  const built = { ...byCounts };

  assert.equal(codeOf(g, (tx) => setEntityProp(g.state, A, 'bulkForm', forms[1], tx)), 'ok');
  assert.notEqual(read(A), fa);
  assert.equal(read(A).value, forms[1]);
  assert.equal(read(B), fb, '依赖实体 B 的 dim 格仍命中（同一个 Fact 对象）');
  assert.equal(read(lid, dimension), fl, '静态行的 dim 格仍命中');
  for (const [n, inp] of Object.entries(cells)) memo(n, inp);
  assert.deepEqual(byCounts, { top: built.top + 1, wild: built.wild + 1, a: built.a + 1, b: built.b, st: built.st });

  // 新建 C：此前读到 null 的格必须重算
  assert.equal(codeOf(g, (tx) => createEntity(g.state, C, 'item', { bulkForm: forms[2] }, tx)), 'ok');
  assert.equal(read(C).value, forms[2]);
  assert.equal(read(B), fb, '建 C 不影响依赖 B 的格');

  // 回滚：事务内写 A 并读（缓存新值），整笔失败后读回旧值；B 的格仍命中
  const before = read(A).value;
  const r = runTransaction(e, g.state, (tx) => {
    setEntityProp(g.state, A, 'bulkForm', forms[3], tx);
    assert.equal(read(A).value, forms[3]);
    memo('a', cells.a);
    setEntityProp(g.state, A, 'bulkForm', 'bform_no_such', tx);
  });
  assert.equal(r.ok, false);
  assert.equal(read(A).value, before);
  assert.equal(read(B), fb);
  const aBuilds = byCounts.a;
  memo('a', cells.a);
  assert.equal(byCounts.a, aBuilds + 1, '回滚后依赖 A 的格作废、重算');
});

// 先于任何手动 installMemoConstants 的测试：容量只能来自 mount 装入的登记值。
test('③mount 把登记的 memoMaxCells 装进 memo：多于登记值的格被淘汰，恰好登记值个都留着', async () => {
  const g = await boot();
  const cap = capOf(g);
  assert.ok(Number.isInteger(cap) && cap > 0);
  const state = {};
  let builds = 0;
  const get = (k) => stateMemo(state, undefined, ['m', k], () => { builds += 1; return k; }, [['top']]);
  for (let k = 0; k < cap; k++) get(k);
  builds = 0;
  get(0); get(cap - 1);
  assert.equal(builds, 0, '恰好登记值个格全都留着');
  get(cap);
  get(0);
  assert.equal(builds, 2, '多一格后最早的格被淘汰');
});

test('③格数上限：超限按插入顺序淘汰最旧的格，最近的上限个格仍命中；装入前建好的记录也受限；坏值报错', async () => {
  const g = await boot();
  const CAP = 8;
  withCap(g, CAP, () => {
    const state = {};
    const calls = new Map();
    const get = (k) => stateMemo(state, undefined, ['c', k], () => { calls.set(k, (calls.get(k) || 0) + 1); return k; }, [['top']]);
    const N = CAP + 5;
    for (let k = 0; k < N; k++) get(k);
    for (let k = N - CAP; k < N; k++) get(k);
    for (let k = N - CAP; k < N; k++) assert.equal(calls.get(k), 1, `最近的 ${CAP} 个格命中：${k}`);
    get(0);
    assert.equal(calls.get(0), 2, '最早的格被淘汰，再读重新 build');
  });
  // 装入前建好的记录：先不限，建 20 格，再装小上限、再插一格，全部读一遍，命中数不超过上限
  installMemoConstants({ memoMaxCells: 1000000 });
  const state = {};
  let builds = 0;
  const get = (k) => stateMemo(state, undefined, ['pre', k], () => { builds += 1; return k; }, [['top']]);
  try {
    for (let k = 0; k < 20; k++) get(k);
    installMemoConstants({ memoMaxCells: CAP });
    get(20);
    builds = 0;
    for (let k = 20; k >= 0; k--) get(k);
    assert.equal(21 - builds, CAP, '装入后对旧记录也生效：只剩上限个格命中');
  } finally { installMemoConstants({ memoMaxCells: capOf(g) }); }
  for (const bad of [{}, { memoMaxCells: 0 }, { memoMaxCells: 1.5 }, { memoMaxCells: '8' }, { memoMaxCells: -1 }]) {
    assert.throws(() => installMemoConstants(bad), (e) => Object(e).code === 'E-DIM-STRUCT-FIELD', JSON.stringify(bad));
  }
  assert.equal(capOf(g) >= 1, true);
});

test('③二级键代号表有上限：写过的二级键超限后清空，不会读到旧值（清空即把顶层键整体失效）', async () => {
  const g = await boot();
  withCap(g, 8, () => {
    const state = {};
    const data = { k0: 'v0' };
    const read = (sub) => stateMemo(state, undefined, ['sub', sub], () => data[sub], [['top', sub]]);
    assert.equal(read('k0'), 'v0');
    data.k0 = 'v1';
    invalidateTop(state, 'top', 'k0');
    for (let i = 0; i < 40; i++) invalidateTop(state, 'top', `other${i}`);
    assert.equal(read('k0'), 'v1', '二级键代号表被清空多次后，k0 的旧快照也不能再命中');
    data.k0 = 'v2';
    invalidateTop(state, 'top', 'k0');
    assert.equal(read('k0'), 'v2');
    // 依赖别的二级键的格，在代号表清空时跟着整体失效，但值仍然正确
    data.k1 = 'x';
    assert.equal(read('k1'), 'x');
    data.k1 = 'y';
    for (let i = 0; i < 40; i++) invalidateTop(state, 'top', `more${i}`);
    invalidateTop(state, 'top', 'k1');
    assert.equal(read('k1'), 'y');
  });
});

test('③不给二级键的 invalidateTop 仍让该顶层键下所有格（含只依赖某个二级键的）失效', async () => {
  const state = {};
  const data = { a: 1, b: 2 };
  const read = (sub) => stateMemo(state, undefined, ['whole', sub], () => data[sub], [['top', sub]]);
  assert.deepEqual([read('a'), read('b')], [1, 2]);
  data.a = 10; data.b = 20;
  assert.deepEqual([read('a'), read('b')], [1, 2], '没失效就读缓存');
  invalidateTop(state, 'top');
  assert.deepEqual([read('a'), read('b')], [10, 20]);
  data.a = 11;
  invalidateTop(state, 'top', 'a');
  assert.deepEqual([read('a'), read('b')], [11, 20]);
});

test('③固定种子混合读写：dimOrNull 每次都与从未缓存过的状态副本一致（含回滚、淘汰、新建、写别的实体）', async () => {
  const g = await boot();
  const e = g.engine;
  let s = 20260101;
  const rnd = (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % n; };
  const forms = entriesOf(g, 'bulkform');
  const quals = entriesOf(g, 'quality');
  const dims = ['bulkForm', 'qualityTier', 'guard', 'weaponClass'];
  const { lid, dimension } = loadedFact(g);
  const ids = [];
  const pool = () => ids[rnd(ids.length)];
  withCap(g, 6, () => {
    for (let step = 0; step < 400; step++) {
      const op = rnd(10);
      if (op < 2 || ids.length < 2) {
        const id = newId();
        const props = rnd(2) === 0 ? {} : { bulkForm: forms[rnd(forms.length)] };
        assert.equal(codeOf(g, (tx) => createEntity(g.state, id, 'item', props, tx)), 'ok');
        ids.push(id);
      } else if (op < 5) {
        const id = pool();
        const v = rnd(2) === 0 ? forms[rnd(forms.length)] : quals[rnd(quals.length)];
        const d = forms.includes(v) ? 'bulkForm' : 'qualityTier';
        assert.equal(codeOf(g, (tx) => setEntityProp(g.state, id, d, v, tx)), 'ok');
      } else if (op < 6) {
        const id = pool();
        const r = runTransaction(e, g.state, (tx) => {
          setEntityProp(g.state, id, 'bulkForm', forms[rnd(forms.length)], tx);
          dimOrNull(e, g.state, 'item', id, 'bulkForm');
          setEntityProp(g.state, id, 'qualityTier', 'quality_no_such', tx);
        });
        assert.equal(r.ok, false);
      } else {
        const probe = op < 8 ? [pool(), dims[rnd(dims.length)]] : [lid, dimension];
        const got = dimOrNull(e, g.state, 'item', probe[0], probe[1]);
        const fresh = dimOrNull(e, clone(g.state), 'item', probe[0], probe[1]);
        assert.equal(canonical(got), canonical(fresh), `step ${step} ${probe.join('.')}`);
      }
    }
  });
});
