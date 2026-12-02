// gen/sample.mjs#distributionMax 的边界（PR #81 审查加固 ②）：uniform 与 drawByKey 同一参数核对（min < max）、同一 clamp 夹取。
// 期望值按定义手算：uniform 取值落在 [min, max) 再按 clamp 夹取，故上界 = clamp(max)；clamp 整段高于 max 时一切取值都被夹到 clamp 下端。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { distributionMax } from '../../server-plugin/rules/gen/sample.mjs';
import { installFixedConstants } from '../../server-plugin/kernel/det-math.mjs';
import { fixedConstantsOf } from '../../server-plugin/rules/load/mount.mjs';

// 定点常数照挂载期从世界数据 rules.kernelConstants 装入（不另写一份）。
const KC = JSON.parse(readFileSync(new URL('../../world/rules/tables/kernel-constants.json', import.meta.url), 'utf8')).rows;
installFixedConstants(fixedConstantsOf(Object.fromEntries(KC.map((r) => [r.key, r.value]))));

const PARAM = { code: 'E-DIM-SAMPLE-PARAM' };

test('uniform：无 clamp 取 max；clamp 上端低于 max 取 clamp 上端；clamp 包住 max 取 max', () => {
  assert.equal(distributionMax({ dist: 'uniform', min: 2, max: 5 }), 5);
  assert.equal(distributionMax({ dist: 'uniform', min: 2, max: 5, clamp: [0, 3] }), 3);
  assert.equal(distributionMax({ dist: 'uniform', min: 2, max: 5, clamp: [1, 9] }), 5);
});

test('uniform：clamp 整段高于 max（下端也高于 max）→ 取值全被夹到 clamp 下端，上界即 clamp[0]，不是 max', () => {
  assert.equal(distributionMax({ dist: 'uniform', min: 2, max: 5, clamp: [7, 9] }), 7);
});

test('uniform：min >= max 或缺数 → E-DIM-SAMPLE-PARAM（与 drawByKey 同一核对）', () => {
  assert.throws(() => distributionMax({ dist: 'uniform', min: 5, max: 5 }), PARAM);
  assert.throws(() => distributionMax({ dist: 'uniform', min: 6, max: 5 }), PARAM);
  assert.throws(() => distributionMax({ dist: 'uniform', min: 1 }), PARAM);
});

test('clamp 形状不合（下端高于上端、不是两个数）→ E-DIM-SAMPLE-PARAM；uniform 与其他分布都核', () => {
  assert.throws(() => distributionMax({ dist: 'uniform', min: 2, max: 5, clamp: [4, 3] }), PARAM);
  assert.throws(() => distributionMax({ dist: 'normal', mean: 0, sd: 1, clamp: [4, 3] }), PARAM);
  assert.throws(() => distributionMax({ dist: 'normal', mean: 0, sd: 1, clamp: [1] }), PARAM);
});

test('非 uniform：有 clamp 取 clamp 上端，无 clamp 即 null', () => {
  assert.equal(distributionMax({ dist: 'normal', mean: 0, sd: 1, clamp: [-2, 2] }), 2);
  assert.equal(distributionMax({ dist: 'lognormal', mu: 0, sigma: 1 }), null);
});
