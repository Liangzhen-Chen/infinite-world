// 反写死防护：中央估值链拆净（统一底层设计总纲 6.3 第 1 条：不设中央物品估值公式、全局固定工价、固定加工增值率；216 行：材料层与物品层不存官方估值、
// 美观分或价值倍率，不设离散品质档位固定倍率）。三件事：① 已拆的键与代号在世界数据里一处不剩（按键名与字符串值全量扫，不按文件点名）；
// ② 客观物性完好：与拆除前的固定提交逐项比，材料表除价值倍率外每个维度、每行每个值都不变，物品表除两条估值维度外维度不变，聚合口径除价值倍率一行外不变；
// ③ 运行期：世界数据里每一件物品模板的估值与估值用途的价都如实未知、缺口写明双边成交未建，不回退任何基准价。真实引擎与真实世界数据，不 mock。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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

// 拆除前的固定提交（origin/master 合入 #87 后；钉死，不随 HEAD 漂移）。
const PIN = 'b0ccedfb7';
const worktree = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
const pinned = (rel) => JSON.parse(execFileSync('git', ['show', `${PIN}:${rel}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }));
const GAP = 'bilateral_trade_unbuilt';
const RAW = readWorld();

// 已拆的键名（出现在任何对象上都算残留）与已拆的代号字符串（出现在任何值里都算残留）。
const GONE_KEYS = new Set(['valueMult', 'unitValue', 'conditionCurve', 'freshnessCurve', 'laborRate', 'valueAdd', 'valueBase', 'valueDensity', 'includesScarcity', 'prole_trade', 'puse_trade', 'puse_buyback', 'beautyValue', 'scarcityCurve', 'scarcityHorizonDays']);
const GONE_VALUES = new Set(['valueMult', 'unitValue', 'conditionCurve', 'freshnessCurve', 'laborRate', 'valueAdd', 'valueBase', 'valueDensity', 'item.valueBase', 'prole_trade', 'beautyValue']);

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

test('2. 客观物性完好：与拆除前逐项比，材料表只少价值倍率，物品表只少两条估值维度，聚合口径只少价值倍率一行', () => {
  const before = pinned('world/ontology/dimensions/material.json');
  const now = tableOfKind(RAW, 'material');
  const physical = Object.keys(before.dimensions).filter((k) => k !== 'valueMult');
  assert.ok(physical.includes('density') && physical.length > 10, '前提：拆除前材料表有密度等物性维度');
  assert.deepEqual(Object.keys(now.dimensions).sort(), physical.sort());
  for (const k of physical) assert.deepEqual(now.dimensions[k], before.dimensions[k], `材料维度 ${k}`);
  assert.deepEqual(Object.keys(now.rows).sort(), Object.keys(before.rows).sort());
  for (const [id, row] of Object.entries(before.rows)) {
    const { valueMult: _v, cellGrades, ...rest } = row;
    const { valueMult: _g, ...grades } = cellGrades;
    assert.deepEqual(now.rows[id], { ...rest, cellGrades: grades }, id);
  }
  const itemBefore = pinned('world/ontology/dimensions/item.json');
  const itemNow = tableOfKind(RAW, 'item');
  const kept = Object.keys(itemBefore.dimensions).filter((k) => k !== 'valueBase' && k !== 'valueDensity');
  assert.deepEqual(Object.keys(itemNow.dimensions).sort(), kept.sort());
  assert.deepEqual(itemNow.rows, itemBefore.rows, '物品行（质量、材料等）一行不改');
  const agg = (doc) => doc.rows.find((r) => r.key === 'aggregation').value;
  assert.deepEqual(agg(RAW.tableDocs.items), agg(pinned('world/rules/tables/items.json')).filter((r) => r.dimension !== 'valueMult'));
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
