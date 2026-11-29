// FIX-0B 单测：内核三处漏洞（写守卫、推进丢事件、维度继承）。写码方自补，不作验收依据。
// 前提一律由真实开局（index.mjs#init）与真实提案（submitProposal / act）产生；期望值按维度表头与表行现算，不点维度名判逻辑。
// 修前红：① fact.set 改 birthMinute / adultMassKg 成功、对未设 fatKg 做 delta 写入 NaN 后 saveSlot 报 E-DET-NONFINITE；
// ② advance 丢弃钩子事件，日志簿里没有；③ dim 读 extends 到类别行的维度抛 E-DIM-UNKNOWN-READ（如 org_realm_main 的 charter）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { init, saveSlot } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { runTransaction, txEmit, processInput } from '../../server-plugin/kernel/transaction.mjs';
import { canonical, setEntityProp } from '../../server-plugin/kernel/storage.mjs';
import { advance } from '../../server-plugin/kernel/scheduler.mjs';
import { dim, classRowsOf } from '../../server-plugin/kernel/dimensions.mjs';
import { createLogBook, docOf, saveDigest } from '../../server-plugin/kernel/save.mjs';
import { replayApply } from '../../server-plugin/kernel/load/save.mjs';
import { clone } from '../../server-plugin/kernel/bytes.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';

const dirs = [];
after(() => { for (const d of dirs) removeTempRoot(d); });

async function boot() {
  const dir = testTempRoot('fix0b');
  dirs.push(dir);
  return init(express.Router(), { saveRoot: pathToFileURL(join(dir, '/')) });
}
/** 真实开局动作选来历，返回化身 id。 */
function avatarOf(g) {
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return controlledEntities(g.engine, g.state)[0];
}
const headerOf = (g, id) => g.engine.registry.tables.get(g.state.created[id].kind).dimensions;
const known = (g, id, field) => { try { return dim(g.engine, g.state, g.state.created[id].kind, id, field).value; } catch (e) { if (e.code === 'E-DIM-UNKNOWN-READ') return undefined; throw e; } };
const txCode = (g, fn) => runTransaction(g.engine, g.state, fn).code;

test('写守卫 ①：表头 modifiable:false 的维度 fact.set 整笔拒（E-EFF-PARAM），state 逐位不变，存档不毁', async () => {
  const g = await boot();
  const av = avatarOf(g);
  const header = headerOf(g, av);
  // 卡文复现的几项：出生、成年体重、物种、出身一次定下；fatKg 是派生量。前提：表头都是 modifiable:false。
  /** @type {Array<[string, {value?: number, delta?: number}]>} */
  const cases = [['birthMinute', { value: -999999 }], ['adultMassKg', { value: -500 }], ['species', { value: 1 }], ['origin', { value: 1 }], ['fatKg', { delta: 1 }]];
  for (const [field, arg] of cases) {
    assert.equal(header[field]?.modifiable, false, `前提：${field} 表头 modifiable:false`);
    const before = canonical(g.state);
    const r = g.submitProposal({ effects: [{ op: 'fact.set', entity: av, field, ...arg }] });
    assert.deepEqual([r.ok, r.code], [false, 'E-EFF-PARAM'], field);
    assert.equal(canonical(g.state), before, field);
  }
  assert.doesNotThrow(() => saveSlot(g, 1));
});

test('写守卫 ②：可改维度按表头值域核；delta 基值取 dim 有效值，没有基值即 E-DIM-UNKNOWN-READ；非有限数与类型不合在写入处拒', async () => {
  const g = await boot();
  const av = avatarOf(g);
  const header = headerOf(g, av);
  const numeric = (d) => d.modifiable === true && (d.type === 'number' || d.type === 'integer') && Array.isArray(d.domain) && typeof d.domain[0] === 'number';
  const withBase = Object.keys(header).find((k) => numeric(header[k]) && typeof known(g, av, k) === 'number');
  assert.ok(withBase, '前提：化身有一个有基值、值域下界有限的可改数值维度');
  const [lo] = header[withBase].domain;
  let before = canonical(g.state);
  assert.equal(g.submitProposal({ effects: [{ op: 'fact.set', entity: av, field: withBase, value: lo - 1 }] }).code, 'E-DIM-DOMAIN-RANGE');
  assert.equal(canonical(g.state), before);
  const base = known(g, av, withBase);
  const ok = g.submitProposal({ effects: [{ op: 'fact.set', entity: av, field: withBase, delta: 0 }] });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(g.state.created[av].props[withBase], base);

  const noBase = Object.keys(header).find((k) => header[k].modifiable === true && (header[k].type === 'number' || header[k].type === 'integer') && known(g, av, k) === undefined);
  assert.ok(noBase, '前提：化身有一个没有任何基值的可改数值维度');
  before = canonical(g.state);
  assert.equal(g.submitProposal({ effects: [{ op: 'fact.set', entity: av, field: noBase, delta: 1 }] }).code, 'E-DIM-UNKNOWN-READ');
  assert.equal(canonical(g.state), before);

  // 写入处（规则层同走 setEntityProp → writePath）：非有限数、整数维度写小数、复合维度写标量一律拒，整笔回滚。
  const integerDim = Object.keys(header).find((k) => header[k].type === 'integer' && Object.hasOwn(g.state.created[av].props, k));
  const structDim = Object.keys(header).find((k) => header[k].type === 'struct' && Object.hasOwn(g.state.created[av].props, k));
  assert.ok(integerDim && structDim, '前提：化身已有整数维度与结构维度的偏离值');
  before = canonical(g.state);
  assert.equal(txCode(g, (tx) => setEntityProp(g.state, av, withBase, Number.NaN, tx)), 'E-DET-NONFINITE');
  assert.equal(txCode(g, (tx) => setEntityProp(g.state, av, integerDim, 1.5, tx)), 'E-DIM-DOMAIN-RANGE');
  assert.equal(txCode(g, (tx) => setEntityProp(g.state, av, structDim, 5, tx)), 'E-DIM-DOMAIN-RANGE');
  assert.equal(canonical(g.state), before);
  assert.doesNotThrow(() => saveSlot(g, 2));
});

test('推进事件：advance 各步钩子经 txEmit 发出的事件随该步提交落进日志簿（与提案同一写法），复演逐条一致', async () => {
  const g = await boot();
  const step = Number(g.engine.host.heartbeatStepMinutes);
  // 推进钩子按 engine.advanceHooks 装配；这里给本局 engine 的副本挂一个只发事件的钩子（不写状态），推进入口也指向该副本。
  const hook = (engine, state, tx, minutes) => txEmit(tx, { verb: 'verb_fix0b_tick', payload: { minutes }, targets: [] });
  const engine = { ...g.engine, advanceHooks: Object.freeze([hook]) };
  engine.advance = (st, book, m) => advance(engine, st, book, m);
  const start = clone(g.state);
  const book = createLogBook();
  const minutes = 2 * step + 1;
  const r = processInput(engine, g.state, book, { kind: 'advance', proposal: { effects: [{ op: 'time', minutes }] } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const ticks = book.entries.filter((e) => e.verb === 'verb_fix0b_tick');
  assert.deepEqual(ticks.map((e) => [e.seq, e.ok, e.payload.minutes]), [[r.seq, true, step], [r.seq, true, step], [r.seq, true, 1]]);
  const loaded = { manifest: { saveDigest: saveDigest(engine, docOf(engine, g.state, book)) }, snapshot: { atEntry: 0, state: start }, book };
  const back = replayApply(engine, loaded);
  assert.equal(canonical(back.logBook.entries), canonical(book.entries));
});

test('维度继承：dim 与 classRowsOf 同一口径——实体行 extends 到类别行的维度按链取值（如 org_realm_main 的 charter），不再 E-DIM-UNKNOWN-READ', async () => {
  const g = await boot();
  let checked = 0;
  for (const [kind, doc] of g.engine.registry.tables) {
    const rows = doc.rows || {};
    const classes = Object(doc).classes || {};
    for (const [rid, row] of Object.entries(rows)) {
      if (typeof row.extends !== 'string') continue;
      // 期望值按表行现算：沿 extends 链（同表 rows 或 classes）找第一行写了该维度的。
      const chain = [];
      for (let at = rid; typeof at === 'string'; at = (rows[at] || classes[at]).extends) chain.push(rows[at] || classes[at]);
      for (const field of Object.keys(doc.dimensions || {})) {
        if (Object.hasOwn(row, field)) continue;
        const from = chain.find((r) => Object.hasOwn(r, field));
        if (from === undefined) continue;
        assert.deepEqual(dim(g.engine, g.state, kind, rid, field).value, from[field], `${kind}.${rid}.${field}`);
        const first = classRowsOf(g.engine, g.state, kind, rid).find(([, r]) => Object.hasOwn(r, field));
        assert.deepEqual(first[1][field], from[field], `classRowsOf ${kind}.${rid}.${field}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 0, '前提：世界数据里有实体行经 extends 继承维度值');
});
