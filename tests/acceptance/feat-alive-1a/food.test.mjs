// ALIVE-1a 黑盒验收：食饮物品经公共材料读口可读（卷三乙 M-1 与 §4.1 聚合口径表 :642 mean、:652 sum；卷三甲 mat_water）。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-alive-1a。依据与每条测的是什么见 docs/卡档案/feat-alive-1a/出题.md。
// 只用真实入口 init 装配世界，读数走仓库现有的公共读口 aggregateMaterial（server-plugin/rules/item/aggregate.mjs），不自己按 share 手算读数。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { express } from '../../support/express.mjs';
import { init } from '../../../server-plugin/index.mjs';
import { aggregateMaterial } from '../../../server-plugin/rules/item/aggregate.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const dimDoc = (name) => JSON.parse(readFileSync(join(ROOT, 'world/ontology/dimensions', name), 'utf8'));
const ITEMS = dimDoc('item.json').rows;
const MATERIALS = dimDoc('material.json').rows;
const RULE_ITEMS = JSON.parse(readFileSync(join(ROOT, 'world/rules/tables/items.json'), 'utf8')).rows;

// item_animal_milk 畜种未注明，无 material，移交 ALIVE-1A2，本卡不列（审查必须改 1）。
const FOODS = ['item_water', 'item_bread', 'item_fish', 'item_dried_fruit'];
const ROOTS = [];
after(() => {
  for (const r of ROOTS.splice(0)) removeTempRoot(r);
});

/** 装配一局真实世界（只读用，不改数据）。 */
async function freshWorld() {
  const saveRoot = testTempRoot('al1a-food-save-');
  ROOTS.push(saveRoot);
  return init(express.Router(), { saveRoot });
}

// 卷二 §3.3 定点（标度 10⁴，小数第 5 位起截断）：期望值用整数算，不用浮点。
const PREC = 4;
const SCALE = 10n ** BigInt(PREC);
const fixedOf = (x) => BigInt(Math.floor(Number((x * 10 ** PREC).toPrecision(15))));

test('2a. 食饮五件经公共读口读出的水分或能量为正（卷三乙 §4.1 mean/sum 口径，派卡依据）', async () => {
  const world = await freshWorld();
  for (const id of FOODS) {
    const moist = aggregateMaterial(world.engine, world.state, 'item', id, 'moisture');
    const energy = aggregateMaterial(world.engine, world.state, 'item', id, 'energyDensity');
    const positive = (moist.known && moist.value > 0) || (energy.known && energy.value > 0);
    assert.ok(positive, `${id}：水分 ${JSON.stringify(moist)}、能量 ${JSON.stringify(energy)} 都读不到正值`);
  }
});

test('2b. item_water 的水分 = Σ(份额×水分)÷Σ份额（卷三乙 :642 mean，定点），且与 material.json 的 mat_water.moisture 一致', async () => {
  const world = await freshWorld();
  const list = ITEMS.item_water.material;
  assert.ok(Array.isArray(list) && list.length > 0, '前提：item_water 应有非空 material（写码后）');
  // mean 口径：只计承担该维的组（aggregation 行 groups 为空即全部组）。
  const row = RULE_ITEMS.find((r) => r.key === 'aggregation').value.find((r) => r.dimension === 'moisture');
  const groups = Array.isArray(row?.groups) ? row.groups : [];
  let num = 0n;
  let den = 0n;
  for (const e of list) {
    if (groups.length > 0 && !groups.includes(e.group)) continue;
    const s = fixedOf(e.share);
    const v = fixedOf(MATERIALS[e.materialRef].moisture);
    num += (s * v) / SCALE; // 每份先定点相乘、向零截断
    den += s;
  }
  assert.ok(den > 0n, '前提：水的适用份额之和应大于 0');
  const expected = Number((num * SCALE) / den) / Number(SCALE);
  const got = aggregateMaterial(world.engine, world.state, 'item', 'item_water', 'moisture');
  assert.equal(got.known, true, `水的水分应已知：${JSON.stringify(got)}`);
  assert.equal(got.value, expected, '水的水分应等于按卷三乙 mean 口径手算的期望');
  if (list.length === 1 && list[0].materialRef === 'mat_water') {
    assert.equal(got.value, MATERIALS.mat_water.moisture, '只由 mat_water 组成时水分应等于 mat_water.moisture');
  }
});
