// 反写死防护：中央估值链拆净（统一底层设计总纲 6.3 第 1 条：不设中央物品估值公式、全局固定工价、固定加工增值率；216 行：材料层与物品层不存官方估值、
// 美观分或价值倍率，不设离散品质档位固定倍率）。三件事：① 已拆的键与代号在世界数据里一处不剩（按键名与字符串值全量扫，不按文件点名）；
// ② 客观物性完好：三个估值字段与价值倍率聚合行已拆净，材料表、物品表与聚合口径的物理维度和行数据仍完整非空（只设下限，允许后续合法新增）；
// ③ 运行期：世界数据里每一件物品模板的估值与估值用途的价都如实未知、缺口写明双边成交未建，不回退任何基准价。真实引擎与真实世界数据，不 mock。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readWorld } from '../../server-plugin/index.mjs';
import { valuation } from '../../server-plugin/rules/economy/valuation.mjs';
import { priceFor } from '../../server-plugin/rules/economy/price.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { ROOT, testTempRoot, removeTempRoot } from '../support/temp-root.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const worktree = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
const GAP = 'bilateral_trade_unbuilt';
const RAW = readWorld();

// 已拆的键名（出现在任何对象上都算残留）与已拆的代号字符串（出现在任何值里都算残留）。
const GONE_KEYS = new Set(['valueMult', 'unitValue', 'conditionCurve', 'freshnessCurve', 'laborRate', 'valueAdd', 'valueBase', 'valueDensity', 'includesScarcity', 'prole_trade', 'puse_trade', 'puse_buyback', 'beautyValue', 'scarcityCurve', 'scarcityHorizonDays']);
const GONE_VALUES = new Set([...GONE_KEYS, 'item.valueBase']);

/** 全量走一遍 JSON：返回残留处的路径。说明文字（basis、source、note、volume 等长句）里提到旧名不算，只看键与整串相等的值。 */
function leftovers(doc, where) {
  const hits = [];
  const walk = (v, path) => {
    if (typeof v === 'string') { if (GONE_VALUES.has(v)) hits.push(`${path} = ${v}`); return; }
    if (v === null || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      if (GONE_KEYS.has(k)) hits.push(`${path}.${k}`);
      walk(x, `${path}.${k}`);
    }
  };
  walk(doc, where);
  return hits;
}

test('1. 已拆的键与代号在维度表、词表、规则表与登记里一处不剩', () => {
  const hits = [
    ...RAW.dimensionDocs.flatMap((d) => leftovers(d, `dimension:${d.kind}`)),
    ...leftovers(RAW.vocabDoc, 'vocab'),
    ...Object.entries(RAW.tableDocs).flatMap(([code, d]) => leftovers(d, `rules:${code}`)),
    ...leftovers(RAW.registryRows, 'registry'),
    ...leftovers(worktree('world/ontology/dimensions/_unbuilt-derived.json'), 'unbuilt-derived'),
  ];
  assert.deepEqual(hits, []);
});

test('2. 客观物性完好：估值字段拆净，材料表、物品表与聚合口径的物理维度和行数据仍完整（允许后续合法新增）', () => {
  const mat = tableOfKind(RAW, 'material');
  assert.equal('valueMult' in mat.dimensions, false, '材料表不应再有 valueMult 维度');
  const matDims = Object.keys(mat.dimensions);
  for (const k of ['density', 'hardness', 'meltPoint', 'strength', 'toughness', 'specificHeat']) assert.ok(matDims.includes(k), `材料物性维度 ${k} 应健在`);
  assert.ok(matDims.length > 10, `材料表物性维度应完整，实得 ${matDims.length}`);
  const matRows = Object.entries(mat.rows);
  assert.ok(matRows.length >= 101, `材料行不应减少，实得 ${matRows.length}`);
  for (const [id, row] of matRows) {
    assert.equal('valueMult' in row, false, `${id} 行内不应再有 valueMult`);
    assert.ok(row.cellGrades && Object.keys(row.cellGrades).length > 0, `${id} 应保留 cellGrades`);
    assert.equal('valueMult' in row.cellGrades, false, `${id}.cellGrades 不应再有 valueMult`);
    assert.ok(row.density !== undefined && row.density !== null, `${id} 应保留密度`);
  }
  const item = tableOfKind(RAW, 'item');
  for (const k of ['valueBase', 'valueDensity']) assert.equal(k in item.dimensions, false, `物品表不应再有 ${k} 维度`);
  const itemDims = Object.keys(item.dimensions);
  for (const k of ['massKg', 'material', 'volumeL', 'density']) assert.ok(itemDims.includes(k), `物品物性维度 ${k} 应健在`);
  const itemRows = Object.entries(item.rows);
  assert.ok(itemRows.length >= 486, `物品行不应减少，实得 ${itemRows.length}`);
  for (const [id, row] of itemRows) {
    assert.equal('valueBase' in row || 'valueDensity' in row, false, `${id} 行内不应再有估值字段`);
    assert.equal(typeof row.massKg, 'number', `${id} 应保留数值质量`);
  }
  const agg = RAW.tableDocs.items.rows.find((r) => r.key === 'aggregation').value;
  assert.equal(agg.some((r) => r.dimension === 'valueMult'), false, '聚合口径不应再有 valueMult 一行');
  assert.ok(agg.length >= 59, `物理聚合口径不应减少，实得 ${agg.length}`);
  for (const k of ['density', 'hardness', 'meltPoint', 'strength']) assert.ok(agg.some((r) => r.dimension === k), `聚合口径应保留 ${k}`);
  for (const r of agg) assert.ok(matDims.includes(r.dimension), `聚合口径 ${r.dimension} 应对应材料表物性维度`);
});

test('3. 运行期：世界数据里每一件物品模板（单件与批次）的估值与估值用途的价都如实未知，缺口写明双边成交未建，不回退任何基准价', () => {
  const g = bootRaw(() => {}, root('econ-central-'));
  const puse = RAW.vocabDoc.families.puse.entries;
  const worthUses = Object.keys(puse).filter((k) => puse[k].role === 'prole_worth');
  assert.ok(worthUses.length > 0, '前提：有估值用途');
  const items = Object.keys(tableOfKind(RAW, 'item').rows);
  assert.ok(items.length > 0);
  const none = { value: { known: false, value: null, gaps: [GAP] }, explain: [] };
  for (const id of items) {
    for (const subject of [id, { item: id, qty: 2 }]) {
      assert.deepEqual(valuation(g.engine, g.state, subject, {}), none, id);
      for (const code of worthUses) assert.deepEqual(priceFor(g.engine, g.state, code, subject, {}), { known: false, value: null, role: 'prole_worth', explain: [], gaps: [GAP] }, `${code} ${id}`);
    }
  }
});
