// S2-N1 黑盒验收 7、8：零代谢物种不建实例、亏空行白名单加载即拒（卷四:792 T-6；卷二十一:658 字段白名单、E-MED-NEED-CYCLE）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-n1。
// 数据夹具只在隔离仓库副本里改（tests/support/isolated-repo.mjs），不改真仓库、不加测试接口。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

async function expectCode(/** @type {() => Promise<unknown>} */ fn, /** @type {string} */ code) {
  let err = null;
  try {
    await fn();
  } catch (e) {
    err = e;
  }
  assert.ok(err, `应抛出 ${code}，实际没有抛错`);
  assert.equal(/** @type {any} */ (err).code, code, `错误码应为 ${code}，实为 ${/** @type {any} */ (err).code}：${/** @type {Error} */ (err).message}`);
}

test('7. 零代谢（卷四:792 T-6）：metabolismMult = 0 的物种，三率（食、饮、睡）恒为 0；任意整拍不建任何需要实例；求值不报错', () => S.withCopy(async (copy) => {
  // 先用未改的副本开一局，读出开局的物种槽（数据决定次序，不写死 id）。
  const initPlain = await S.initOfCopy(copy);
  const { species } = await S.startAt(initPlain);
  // 只在副本里把该物种的代谢倍率改为 0。
  S.editCopyJson(copy, 'world/ontology/dimensions/species.json', (j) => {
    assert.ok(j.rows[species], `副本的 species.json 应有物种行 ${species}`);
    j.rows[species].metabolismMult = 0;
  });
  const initZero = await S.initOfCopy(copy);
  const { world, avatar } = await S.startAt(initZero);
  const rates = S.ratesOf(world, avatar);
  for (const k of ['food', 'water', 'sleep']) {
    S.near(rates[k].base, 0, `零代谢物种的 ${k} 基值应为 0`);
    S.near(rates[k].value, 0, `零代谢物种的 ${k} 有效值应为 0`);
  }
  const boundary = S.boundaryAfter(S.clockOf(world));
  await S.advanceTo(world, boundary + 3 * S.tickMinutes());
  for (const id of ['bneed_satiety', 'bneed_water', 'bneed_reserve', 'bneed_sleep']) {
    const status = S.needRow(id).status;
    assert.equal(S.instancesOfStatus(world, avatar, status).length, 0, `零代谢物种的 ${id}（${status}）不得建实例`);
  }
}));

// 8a/8b 的副本各改一处，互不相干，各自开一个隔离副本。
test('8a. 白名单（卷二十一:658）：亏空行多填 duration，加载期报 E-MED-NEED-CYCLE', () => S.withCopy(async (copy) => {
  const status = S.needRow('bneed_satiety').status;
  S.editCopyJson(copy, 'world/ontology/dimensions/status.json', (j) => {
    assert.ok(j.rows[status], `副本的 status.json 应有亏空行 ${status}`);
    j.rows[status].duration = 1;
  });
  const initBad = await S.initOfCopy(copy);
  await expectCode(() => S.bootWith(initBad), 'E-MED-NEED-CYCLE');
}));

test('8b. 白名单（卷二十一:658）：亏空行把 severity.initial 写成 0.1（须为 0），加载期报 E-MED-NEED-CYCLE', () => S.withCopy(async (copy) => {
  const status = S.needRow('bneed_satiety').status;
  S.editCopyJson(copy, 'world/ontology/dimensions/status.json', (j) => {
    assert.ok(j.rows[status], `副本的 status.json 应有亏空行 ${status}`);
    j.rows[status].severity.initial = 0.1;
  });
  const initBad = await S.initOfCopy(copy);
  await expectCode(() => S.bootWith(initBad), 'E-MED-NEED-CYCLE');
}));
