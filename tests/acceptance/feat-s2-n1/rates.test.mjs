// S2-N1 黑盒验收 1：三率基值（卷四:787 T-1、卷四:789 T-3）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-n1。
// 期望值按卷文公式从 body.json 的 metabolism 行、species.json 的物种行与公开 view 的体重读数手算，不抄仓库读数。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

// 阶段因子不写死：按化身实际阶段行（S.stageRowOf，由年龄从 life.json 推出）取 foodFactor、sleepFactor（卷四:787、:789 阶段行乘子）。

test('1a. 食量基值（卷四:787 T-1）：lookup(energyCurve, 体重) × 物种 metabolismMult × 化身阶段行 foodFactor；开局无修正时有效值等于基值', async () => {
  const { world, avatar, species } = await S.startAt();
  const curve = S.ruleValue('body.json', 'metabolism').energyCurve;
  const mult = S.speciesRow(species).metabolismMult;
  const stage = S.stageRowOf(world, avatar);
  const food = S.ratesOf(world, avatar).food;
  const exact = S.lookupCurve(curve, S.massKgOf(world, avatar)) * mult * stage.foodFactor;
  assert.equal(food.base, S.truncTo(exact, 'dailyFoodNeed'), `食量基值（阶段 ${stage.stage}，按 dailyFoodNeed 精度截断）`);
  S.near(food.value, food.base, '无修正时有效值应等于基值');
});

test('1b. 饮水基值（卷四:789 T-3）：lookup(waterCurve, 体重) × 物种 metabolismMult', async () => {
  const { world, avatar, species } = await S.startAt();
  const curve = S.ruleValue('body.json', 'metabolism').waterCurve;
  const mult = S.speciesRow(species).metabolismMult;
  const water = S.ratesOf(world, avatar).water;
  const exact = S.lookupCurve(curve, S.massKgOf(world, avatar)) * mult;
  assert.equal(water.base, S.truncTo(exact, 'dailyWaterNeed'), '饮水基值（按 dailyWaterNeed 精度截断）');
  S.near(water.value, water.base, '无修正时有效值应等于基值');
});

test('1c. 睡眠日需（卷四:789 T-3）：dailySleepNeed = species.sleepHoursPerDay × 化身阶段行 sleepFactor，单位小时', async () => {
  const { world, avatar, species } = await S.startAt();
  const hours = S.speciesRow(species).sleepHoursPerDay;
  const stage = S.stageRowOf(world, avatar);
  const sleep = S.ratesOf(world, avatar).sleep;
  assert.equal(sleep.base, S.truncTo(hours * stage.sleepFactor, 'dailySleepNeed'), `日需睡眠基值（阶段 ${stage.stage}，按 dailySleepNeed 精度截断）`);
  S.near(sleep.value, sleep.base, '无修正时有效值应等于基值');
});
