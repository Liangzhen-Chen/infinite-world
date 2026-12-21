// PLAY1 稳定线单测（李白 12-02 全甲）：经真宿主路由（express + init，零 mock）测线协议边界——
// 旧载荷照旧可用；actionId 与 act、targets 与 slots 并给时须一致；按 id 选不出唯一一件时拒并说明；拒收事实的数按规则手算；事实不进日志。
// 候选与数量一律取自 view 回复，不写死动作代号、物品或地点。
import test from 'node:test';
import assert from 'node:assert/strict';
import { startHost, view, menu, saveAt, stateAt } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

/** 起宿主并选好来历（各槽第一个候选），返回发请求的小工具。 @param {string} name */
async function opened(name) {
  const root = testTempRoot(name);
  const h = await startHost({ saveRoot: root });
  const V = async () => (await view(h.base)).json;
  const send = async (/** @type {Record<string, unknown>} */ body) => (await menu(h.base, { payload: 'act', ...body })).json;
  const v0 = await V();
  const o = v0.menu[0];
  const r = await send({ actionId: o.actionId, stateSeq: v0.stateSeq, targets: Object.fromEntries(Object.entries(o.slots).map(([k, c]) => [k, /** @type {string[]} */ (c)[0]])) });
  assert.equal(r.result, 'ok', JSON.stringify(r));
  return { ...h, V, send, done: async () => { await h.close(); removeTempRoot(root); } };
}

/**
 * 随身货物那条（候选全是随身账户的资源代号、带一个数值槽的唯一一条）。收口四（李白 12-13 批）：可执行菜单只列写者接得住的，
 * 正穿着的衣服放不下、不在候选里，所以不再要求候选恰等于全部随身账户。 @param {any} v
 */
const putEntry = (v) => {
  const carried = new Set(v.self.carried.map((/** @type {any} */ a) => a.resource));
  const hits = v.menu.filter((/** @type {any} */ m) => m.op === 'stow' && m.direction === 'put'
    && Object.keys(m.numbers).length === 1 && m.slots.goods.length > 0
    && m.slots.goods.every((/** @type {string} */ r) => carried.has(r)));
  return hits.length === 1 ? hits[0] : undefined;
};

test('旧载荷（act + 候选编号，不带 stateSeq）照旧执行；回包另带此刻的 stateSeq', async () => {
  const h = await opened('play1-wire-compat-');
  try {
    const v = await h.V();
    const wait = v.menu.find((/** @type {any} */ m) => Object.keys(m.slots).length === 0 && Object.keys(m.numbers).length === 1);
    const r = await h.send({ act: wait.act, slots: {}, numbers: { [Object.keys(wait.numbers)[0]]: 4 } });
    assert.equal(r.result, 'ok');
    assert.equal(r.advancedMinutes, 4);
    assert.equal(r.stateSeq, v.stateSeq + 1);
    assert.equal((await h.V()).stateSeq, r.stateSeq);
  } finally { await h.done(); }
});

test('actionId：查无此标识 E-ACT-UNKNOWN；与 act 并给而不一致 E-WIRE-ENVELOPE；存读档载荷不许带动作字段', async () => {
  const h = await opened('play1-wire-id-');
  try {
    const v = await h.V();
    const [a, b] = v.menu;
    assert.equal((await h.send({ actionId: `${a.actionId}${b.actionId}`, stateSeq: v.stateSeq })).code, 'E-ACT-UNKNOWN');
    assert.deepEqual(await h.send({ act: a.act, actionId: b.actionId }), { result: 'rejected', code: 'E-WIRE-ENVELOPE' });
    assert.deepEqual(await h.send({ save: 'save', saveSlot: 1, stateSeq: v.stateSeq }), { result: 'rejected', code: 'E-WIRE-ENVELOPE' });
    assert.equal((await h.V()).stateSeq, v.stateSeq, '这三笔都在线路层就拒，不进执行入口、不进日志');
  } finally { await h.done(); }
});

test('targets：不在候选之列、与编号对不上即 E-ACT-SLOT why_target_gone；同一代号有几份时只给 id 即 why_target_ambiguous，配上编号即成', async () => {
  const h = await opened('play1-wire-targets-');
  try {
    let v = await h.V();
    // 成对的器具开局装在身上的容器内。取出后两件才都在放下候选中。
    const unpack = () => v.menu.find(m => m.direction === 'takeout');
    const pair = unpack().slots.goods.find((r, i, all) => all.indexOf(r) !== i);
    assert.ok(pair);
    for (let i = 0; i < 2; i++) {
      const card = unpack();
      const idx = card.slots.goods.indexOf(pair);
      assert.ok(idx >= 0);
      const taken = await h.send({ actionId: card.actionId, stateSeq: v.stateSeq, slots: { goods: idx }, targets: { goods: pair } });
      assert.equal(taken.result, 'ok', JSON.stringify(taken));
      v = await h.V();
    }
    const put = putEntry(v);
    assert.ok(put, '应有放下随身货物的那条');
    const slot = 'goods';
    const [qty] = Object.keys(put.numbers);
    /** @type {string[]} */
    const cands = put.slots[slot];
    const dup = cands.find((c, i) => cands.indexOf(c) !== i);
    const single = cands.find((c) => cands.indexOf(c) === cands.lastIndexOf(c));
    assert.ok(dup !== undefined && single !== undefined, '出身应带同样的两件东西和独一件的东西');
    const gone = await h.send({ actionId: put.actionId, stateSeq: v.stateSeq, targets: { [slot]: `${single}${dup}` }, numbers: { [qty]: 1 } });
    assert.deepEqual([gone.code, gone.facts], ['E-ACT-SLOT', { reason: 'why_target_gone' }]);
    v = await h.V();
    const mismatch = await h.send({ actionId: put.actionId, stateSeq: v.stateSeq, targets: { [slot]: single }, slots: { [slot]: cands.indexOf(dup) }, numbers: { [qty]: 1 } });
    assert.deepEqual([mismatch.code, mismatch.facts], ['E-ACT-SLOT', { reason: 'why_target_gone' }]);
    v = await h.V();
    const ambiguous = await h.send({ actionId: put.actionId, stateSeq: v.stateSeq, targets: { [slot]: dup }, numbers: { [qty]: 1 } });
    assert.deepEqual([ambiguous.code, ambiguous.facts], ['E-ACT-SLOT', { reason: 'why_target_ambiguous' }]);
    // 编号与 id 一致：取第二份。放下要在落脚处（开局即在）；成了之后随身少一份、存放多一份。
    v = await h.V();
    const second = cands.lastIndexOf(dup);
    const ok = await h.send({ actionId: put.actionId, stateSeq: v.stateSeq, targets: { [slot]: dup }, slots: { [slot]: second }, numbers: { [qty]: 1 } });
    assert.equal(ok.result, 'ok', JSON.stringify(ok));
    const after = await h.V();
    assert.equal(after.self.carried.filter((/** @type {any} */ a) => a.resource === dup).length, cands.filter((c) => c === dup).length - 1);
    assert.equal(after.self.stored.filter((/** @type {any} */ a) => a.resource === dup).length, v.self.stored.filter((/** @type {any} */ a) => a.resource === dup).length + 1);
  } finally { await h.done(); }
});

test('拒收事实：放下比手里多一件即 why_not_enough，现有与要的数按余额手算；事实只在回包，日志条目不带', async () => {
  const h = await opened('play1-wire-facts-');
  try {
    const v = await h.V();
    const put = putEntry(v);
    const slot = 'goods';
    const [qty] = Object.keys(put.numbers);
    const acc = v.self.carried.find((/** @type {any} */ a) => put.slots.goods.includes(a.resource) && v.self.carried.filter((/** @type {any} */ b) => b.resource === a.resource).length === 1);
    const r = await h.send({ actionId: put.actionId, stateSeq: v.stateSeq, targets: { [slot]: acc.resource }, numbers: { [qty]: Number(acc.balance) + 1 } });
    assert.deepEqual(r, { result: 'rejected', advancedMinutes: 0, code: 'E-ACT-PRECONDITION', facts: { reason: 'why_not_enough', have: Number(acc.balance), want: Number(acc.balance) + 1 }, stateSeq: v.stateSeq + 1 });
    const rejected = (await stateAt(h.base)).events.filter((/** @type {any} */ e) => e.seq === r.stateSeq && e.ok === false);
    assert.equal(rejected.length, 1);
    assert.deepEqual(Object.keys(rejected[0]).sort(), ['code', 'kind', 'ok', 'seq'], '日志里被拒的那条只记码，不记事实');
    assert.equal((await saveAt(h.base, 1)).json.result, 'ok');
  } finally { await h.done(); }
});
