// S2-R1a 一次性对比（与旧提交比）：旧数据逐项不变，只许新增字段或新增行。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-r1a。
// 「旧」固定为基线提交 BASE_COMMIT（origin/master c4ce35c4c）；「改后」固定为写码合入后的提交，由环境变量 S2R1A_AFTER_COMMIT 传入（读 git 提交，不读工作区）。
// 未设置该变量时本文件红，并说明缺什么（写码合入后回填提交号再跑）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

const AFTER = process.env.S2R1A_AFTER_COMMIT;
const need = () => {
  assert.ok(AFTER && /^[0-9a-f]{7,40}$/.test(AFTER), '一次性对比需要环境变量 S2R1A_AFTER_COMMIT（写码合入后的固定提交号）；未设置即无改后可读');
  return AFTER;
};
const oldDoc = (rel) => JSON.parse(S.gitShow(S.BASE_COMMIT, rel));
const newDoc = (rel) => JSON.parse(S.gitShow(need(), rel));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

test('D1. place.json：旧行逐字节不变；只允许给天气单元行新增 latitudeDeg（数值），非天气单元行不得新增', () => {
  const rel = 'world/ontology/dimensions/place.json';
  const o = oldDoc(rel);
  const n = newDoc(rel);
  for (const k of Object.keys(o)) {
    if (k === 'rows') continue;
    if (k === 'dimensions') {
      // 维度登记允许新增 latitudeDeg（卷二十:334），旧维度逐项不变。
      for (const d of Object.keys(o[k])) assert.ok(same(o[k][d], n[k][d]), `维度 ${d} 旧新不同`);
    } else assert.ok(same(o[k], n[k]), `顶层键 ${k} 旧新不同`);
  }
  for (const [id, row] of Object.entries(o.rows)) {
    assert.ok(n.rows[id], `旧地点 ${id} 不得被删`);
    for (const k of Object.keys(row)) assert.ok(same(row[k], n.rows[id][k]), `旧地点 ${id} 的既有字段 ${k} 被改`);
  }
  for (const [id, row] of Object.entries(n.rows)) {
    if (o.rows[id] && 'latitudeDeg' in row && !('latitudeDeg' in o.rows[id])) {
      assert.ok(row.classes?.includes('comp_weather_cell'), `只有天气单元行可新增 latitudeDeg，${id} 不是`);
      assert.equal(typeof row.latitudeDeg, 'number', `${id}.latitudeDeg 应为数`);
    }
  }
});

test('D2. astro.json：旧的正式行逐项不变；axialTiltDeg、polarLatitudeCapDeg 从 unbuilt 移为正式行；unbuilt 只减不增', () => {
  const rel = 'world/rules/tables/astro.json';
  const o = oldDoc(rel).rows;
  const n = newDoc(rel).rows;
  const byKey = (rows) => Object.fromEntries(rows.map((r) => [r.key, r]));
  const oldRows = byKey(o); const newRows = byKey(n);
  for (const [k, r] of Object.entries(oldRows)) {
    if (k === 'unbuilt') continue;
    assert.ok(newRows[k], `旧正式行 ${k} 不得删除`);
    assert.ok(same(newRows[k].value, r.value), `旧正式行 ${k} 的值被改`);
  }
  for (const k of ['axialTiltDeg', 'polarLatitudeCapDeg']) assert.ok(newRows[k], `新正式行 ${k} 应存在`);
  const oldUnbuilt = oldRows.unbuilt.value;
  const newUnbuilt = newRows.unbuilt ? newRows.unbuilt.value : [];
  assert.ok(newUnbuilt.every((k) => oldUnbuilt.includes(k)), 'unbuilt 只能减不能增');
});

test('D3. body.json：旧规则行逐项不变；新增 carry 行，键形状含 allometry、attr、attrCurve、cap、speedCurve、staminaCurve、capacitySource', () => {
  const rel = 'world/rules/tables/body.json';
  const o = oldDoc(rel).rows;
  const n = newDoc(rel).rows;
  for (const r of o) {
    const hit = n.find((x) => x.key === r.key);
    assert.ok(hit, `旧规则行 ${r.key} 不得删除`);
    assert.ok(same(hit.value, r.value), `旧规则行 ${r.key} 的值被改`);
  }
  const carry = n.find((x) => x.key === 'carry');
  assert.ok(carry, 'body.json 应新增规则行 carry');
  for (const k of ['allometry', 'attr', 'attrCurve', 'cap', 'speedCurve', 'staminaCurve', 'capacitySource']) {
    assert.ok(k in carry.value, `carry 应含键 ${k}`);
  }
});

test('D4. _vocab.json：除 gait 与 component 外各族逐项不变；gait 旧条目逐键不变（drivenBy、exertion 已移出本卡给 R1b，不测）；component 只许给天气单元新增 latitudeDeg', () => {
  const rel = 'world/ontology/dimensions/_vocab.json';
  const o = oldDoc(rel).families;
  const n = newDoc(rel).families;
  for (const fam of Object.keys(o)) {
    if (fam === 'gait') continue;
    if (fam === 'component') {
      // 组件类只许给天气单元的 requires 新增 latitudeDeg（卷二十:334 维度挂在天气单元类上）；其余字段逐项不变。
      for (const [id, e] of Object.entries(o.component.entries)) {
        const ne = n.component.entries[id];
        assert.ok(ne, `旧组件类 ${id} 不得删除`);
        for (const k of Object.keys(e)) {
          if (k !== 'requires') { assert.ok(same(e[k], ne[k]), `组件类 ${id} 的字段 ${k} 被改`); continue; }
          assert.ok(e.requires.every((x) => ne.requires.includes(x)), `组件类 ${id} 的旧 requires 不得删除`);
          const added = ne.requires.filter((x) => !e.requires.includes(x));
          assert.deepEqual(added, id === 'comp_weather_cell' ? ['latitudeDeg'] : [], `组件类 ${id} 只许新增 latitudeDeg`);
        }
      }
      continue;
    }
    assert.ok(same(o[fam], n[fam]), `族 ${fam} 旧新不同（本卡只许动 gait 族与 component 的 requires）`);
  }
  for (const [id, e] of Object.entries(o.gait.entries)) {
    const ne = n.gait.entries[id];
    assert.ok(ne, `旧步态 ${id} 不得删除`);
    for (const k of Object.keys(e)) assert.ok(same(e[k], ne[k]), `旧步态 ${id} 的字段 ${k} 被改`);
  }
});
