// 反写死防护：双边成交未建时，引擎不产出任何含供需的价（统一底层设计总纲 1.2、6.3：价格只能从买卖双方的报价与成交里产生）。
// 真实引擎与真实世界数据，不 mock；改数据只改内存副本。先核前提（同一件物品的内在值估得出且为正），再断言成交价未知，
// 这样「未知」不会只是因为物品缺数据，成交价退回内在值也会打红。涨跌断言等双边成交那张卡从真实成交记录上验。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readWorld } from '../../server-plugin/index.mjs';
import { valuation } from '../../server-plugin/rules/economy/valuation.mjs';
import { priceFor } from '../../server-plugin/rules/economy/price.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const GAP = 'bilateral_trade_unbuilt';
const RAW = readWorld();
const PUSE = RAW.vocabDoc.families.puse.entries;
const MATS = tableOfKind(RAW, 'material').rows;
const ITEMS = tableOfKind(RAW, 'item').rows;
// 有质量、有材料、材料倍率为正的第一件物品（按代号序）。
const PRICED = Object.keys(ITEMS).sort().find((k) => ITEMS[k].massKg > 0 && Array.isArray(ITEMS[k].material) && ITEMS[k].material.length > 0
  && ITEMS[k].material.every((e) => MATS[e.materialRef].valueMult > 0));
const WORTH = Object.keys(PUSE).sort().find((k) => PUSE[k].role === 'prole_worth' && PUSE[k].includesScarcity === false);
const TRADES = Object.keys(PUSE).sort().filter((k) => PUSE[k].role === 'prole_trade');

// 供给与日需求的组合：没传、零、极小、相等、极大，以及不是有限数的坏值。
const LEVELS = [undefined, 0, 1e-9, 1, 60, Number.MAX_SAFE_INTEGER, Number.MAX_VALUE, -1, NaN, Infinity];
const CASES = LEVELS.flatMap((supply) => LEVELS.map((demandPerDay) => ({
  ...(supply === undefined ? {} : { supply }),
  ...(demandPerDay === undefined ? {} : { demandPerDay }),
})));
const label = (code, ctx) => `${code} supply=${String(ctx.supply)} demandPerDay=${String(ctx.demandPerDay)}`;

test('1. 成交用途与含供需的估值用途：供给、需求怎么变都如实未知，缺口写明双边成交未建；不退回内在值，不出 NaN 或 Infinity', () => {
  assert.ok(PRICED !== undefined && WORTH !== undefined && TRADES.length > 0, '前提：世界数据里有可估值的物品、不含供需的估值用途和成交用途');
  const g = bootRaw((raw) => {
    const puse = raw.vocabDoc.families.puse.entries;
    puse.puse_guard_worth = { ...puse[WORTH], includesScarcity: true };
    // 成交角色即使不标含供需，也还是成交价，同样不产出。
    puse.puse_guard_trade = { ...puse[TRADES[0]], includesScarcity: false };
  }, root('econ-guard-'));
  for (const subject of [PRICED, { item: PRICED, qty: 7 }]) {
    const intrinsic = priceFor(g.engine, g.state, WORTH, subject, {});
    assert.ok(intrinsic.known && Number.isFinite(intrinsic.value) && intrinsic.value > 0, '前提：同一件物品的内在值估得出');
    for (const code of [...TRADES, 'puse_guard_trade', 'puse_guard_worth']) {
      const role = code === 'puse_guard_worth' ? 'prole_worth' : 'prole_trade';
      for (const ctx of CASES) {
        assert.deepEqual(priceFor(g.engine, g.state, code, subject, ctx), { known: false, value: null, role, explain: [], gaps: [GAP] }, label(code, ctx));
      }
    }
  }
});

test('2. 内在值不受供需影响：同一件物品在任何供给、需求下结果逐项相同且是有限数；估值结果只有 value 与 explain 两项', () => {
  const g = bootRaw(() => {}, root('econ-worth-'));
  const before = JSON.stringify(g.state);
  const price = priceFor(g.engine, g.state, WORTH, PRICED, {});
  const worth = valuation(g.engine, g.state, PRICED, {});
  assert.ok(price.known && Number.isFinite(price.value) && price.value > 0);
  assert.deepEqual(Object.keys(worth).sort(), ['explain', 'value']);
  for (const ctx of CASES) {
    assert.deepEqual(priceFor(g.engine, g.state, WORTH, PRICED, ctx), price, label(WORTH, ctx));
    assert.deepEqual(valuation(g.engine, g.state, PRICED, ctx), worth, label('valuation', ctx));
  }
  assert.equal(JSON.stringify(g.state), before, '纯函数：不写状态');
});

test('3. 换算基数 unitValue 碰不到成交价：内存副本里把它加倍，内在值跟着变，成交价仍然未知', () => {
  const boot = (times, tag) => bootRaw((raw) => {
    const row = raw.tableDocs.valuation.rows.find((r) => r.key === 'unitValue');
    row.value *= times;
  }, root(tag));
  const one = boot(1, 'econ-unit1-');
  const two = boot(2, 'econ-unit2-');
  assert.ok(priceFor(two.engine, two.state, WORTH, PRICED, {}).value > priceFor(one.engine, one.state, WORTH, PRICED, {}).value, '前提：改动确实生效');
  for (const code of TRADES) {
    for (const g of [one, two]) assert.deepEqual(priceFor(g.engine, g.state, code, PRICED, { supply: 5, demandPerDay: 2 }).gaps, [GAP], code);
    assert.deepEqual(priceFor(two.engine, two.state, code, PRICED, {}), priceFor(one.engine, one.state, code, PRICED, {}), code);
  }
});

test('4. 稀缺曲线与视野天数不在估值规则表和登记里；两处的键一致', () => {
  const keys = RAW.tableDocs.valuation.rows.map((r) => r.key).sort();
  const reg = RAW.registryRows.find((r) => r.code === 'valuation');
  for (const gone of ['scarcityCurve', 'scarcityHorizonDays']) assert.equal(keys.includes(gone), false, gone);
  for (const field of ['type', 'domain', 'packOverridable']) assert.deepEqual(Object.keys(reg[field]).sort(), keys, field);
});
