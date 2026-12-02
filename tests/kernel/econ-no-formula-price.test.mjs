// 反写死防护：双边成交未建时，引擎不产出任何价（统一底层设计总纲 1.2、6.3：价格只能从买卖双方的报价与成交里产生；6.3 第 1 条：不设中央物品估值公式）。
// 真实引擎与真实世界数据，不 mock；改数据只改内存副本。先核前提（物品有质量、有材料，旧中央估值链能算出数的前提都在），再断言价与估值都如实未知，
// 这样「未知」不会只是因为物品缺数据；任何一条回退到按质量、材料或换算基数推价都会打红。涨跌断言等双边成交那张卡从真实成交记录上验。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readWorld } from '../../server-plugin/index.mjs';
import { valuation } from '../../server-plugin/rules/economy/valuation.mjs';
import { priceFor } from '../../server-plugin/rules/economy/price.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const GAP = 'bilateral_trade_unbuilt';
const RAW = readWorld();
const PUSE = RAW.vocabDoc.families.puse.entries;
const MATS = tableOfKind(RAW, 'material').rows;
const ITEMS = tableOfKind(RAW, 'item').rows;
// 有质量、有材料（材料都在材料表里）的第一件物品（按代号序）：旧链 massKg × 材料倍率 × 换算基数能算出数的那类物品。
const PRICED = Object.keys(ITEMS).sort().find((k) => ITEMS[k].massKg > 0 && Array.isArray(ITEMS[k].material) && ITEMS[k].material.length > 0
  && ITEMS[k].material.every((e) => Object.hasOwn(MATS, e.materialRef)));
const WORTH = Object.keys(PUSE).sort().find((k) => PUSE[k].role === 'prole_worth');
const UNKNOWN_WORTH = { known: false, value: null, role: 'prole_worth', explain: [], gaps: [GAP] };

// 供给与日需求的组合：没传、零、极小、相等、极大，以及不是有限数的坏值。
const LEVELS = [undefined, 0, 1e-9, 1, 60, Number.MAX_SAFE_INTEGER, Number.MAX_VALUE, -1, NaN, Infinity];
const CASES = LEVELS.flatMap((supply) => LEVELS.map((demandPerDay) => ({
  ...(supply === undefined ? {} : { supply }),
  ...(demandPerDay === undefined ? {} : { demandPerDay }),
})));
const label = (code, ctx) => `${code} supply=${String(ctx.supply)} demandPerDay=${String(ctx.demandPerDay)}`;

test('1. 估值用途：有质量、有材料的物品，供给、需求怎么变都如实未知，缺口写明双边成交未建；成交角色已不在路由里，造一条成交用途即被拒', () => {
  assert.ok(PRICED !== undefined && WORTH !== undefined, '前提：世界数据里有有质量、有材料的物品和估值用途');
  const g = bootRaw(() => {}, root('econ-guard-'));
  for (const subject of [PRICED, { item: PRICED, qty: 7 }]) {
    for (const ctx of CASES) assert.deepEqual(priceFor(g.engine, g.state, WORTH, subject, ctx), UNKNOWN_WORTH, label(WORTH, ctx));
  }
  assert.equal(Object.hasOwn(RAW.vocabDoc.families.prole.entries, 'prole_trade'), false, '成交角色不在 prole 族');
  const t = bootRaw((raw) => {
    raw.vocabDoc.families.puse.entries.puse_guard_trade = { ...raw.vocabDoc.families.puse.entries[WORTH], role: 'prole_trade' };
  }, root('econ-guard-trade-'));
  assert.throws(() => priceFor(t.engine, t.state, 'puse_guard_trade', PRICED, {}), (e) => Object(e).code === 'E-DIM-REF-MISSING', '成交角色已删，用途行引用它即被拒，不出价');
});

test('2. 估值不受供需影响：同一件物品在任何供给、需求下结果逐项相同且如实未知；估值结果只有 value 与 explain 两项；纯函数', () => {
  const g = bootRaw(() => {}, root('econ-worth-'));
  const before = JSON.stringify(g.state);
  const worth = valuation(g.engine, g.state, PRICED, {});
  assert.deepEqual(Object.keys(worth).sort(), ['explain', 'value']);
  assert.deepEqual(worth, { value: { known: false, value: null, gaps: [GAP] }, explain: [] });
  for (const ctx of CASES) {
    assert.deepEqual(priceFor(g.engine, g.state, WORTH, PRICED, ctx), UNKNOWN_WORTH, label(WORTH, ctx));
    assert.deepEqual(valuation(g.engine, g.state, PRICED, ctx), worth, label('valuation', ctx));
  }
  assert.equal(JSON.stringify(g.state), before, '纯函数：不写状态');
});

test('3. 旧换算基数与材料倍率碰不到价：内存副本里把 unitValue 行塞回估值表、给每种材料塞回 valueMult，估值与价仍逐项相同且未知', () => {
  const plain = bootRaw(() => {}, root('econ-unit0-'));
  const injected = bootRaw((raw) => {
    raw.tableDocs.valuation.rows.push({ key: 'unitValue', value: 10, grade: 'designed', source: 'test', basis: 'test' });
    for (const row of Object.values(tableOfKind(raw, 'material').rows)) row.valueMult = 10;
  }, root('econ-unit1-'));
  for (const subject of [PRICED, { item: PRICED, qty: 3 }]) {
    assert.deepEqual(priceFor(injected.engine, injected.state, WORTH, subject, {}), priceFor(plain.engine, plain.state, WORTH, subject, {}));
    assert.deepEqual(priceFor(injected.engine, injected.state, WORTH, subject, { supply: 5, demandPerDay: 2 }), UNKNOWN_WORTH);
    assert.deepEqual(valuation(injected.engine, injected.state, subject, {}).value, { known: false, value: null, gaps: [GAP] });
  }
});

test('4. 稀缺曲线、视野天数、换算基数与成色、新鲜曲线都不在估值规则表和登记里；两处的键一致；用途行不带含稀缺项字段', () => {
  const keys = RAW.tableDocs.valuation.rows.map((r) => r.key).sort();
  const reg = RAW.registryRows.find((r) => r.code === 'valuation');
  for (const gone of ['scarcityCurve', 'scarcityHorizonDays', 'unitValue', 'conditionCurve', 'freshnessCurve']) assert.equal(keys.includes(gone), false, gone);
  for (const field of ['type', 'domain', 'packOverridable']) assert.deepEqual(Object.keys(reg[field]).sort(), keys, field);
  for (const code of Object.keys(PUSE)) assert.equal(Object.hasOwn(PUSE[code], 'includesScarcity'), false, code);
});
