// S2-M1a（估值与价格路由）黑盒验收，第 1、2、3 条：开局起始物批次的 costBasis（中央估值链已拆，一律未知）、补材料或塞回旧曲线也不推价、守恒。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-m1a。依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-m1a/出题.md。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

// 夹具开局：副本里改完数据后，选一个带 FX_ITEM 起始物的来历，返回 costBasis 记录与该物的起始数量。
async function openFixture(edits) {
  return S.withFixture(edits, async ({ world }) => {
    const row = S.rowWithItem(world, S.FX_ITEM);
    const n = S.grantOf(row, S.FX_ITEM);
    assert.ok(n > 0, `前提：来历 ${row} 的出身条目应给 ${S.FX_ITEM} 至少 1 件`);
    const fresh = S.costKeysOf(world.state);
    const before = S.createdIds(world);
    const r = await S.chooseRow(world, row);
    assert.equal(S.isOk(r), true, `夹具里选来历应成功：${JSON.stringify(r)}`);
    const [avatar] = S.newPersons(world, before);
    assert.ok(avatar, '开局应新建化身');
    return { recs: S.lotsOfItem(world.state, S.FX_ITEM, fresh).filter((x) => x.holder === avatar), n };
  });
}

// 夹具里的开局批次：批次存在，且每条都是未知（不写 costBasis 键，不是 0，也不是按材料推出的价）。
function assertCostUnknown(fx) {
  assert.ok(fx.recs.length > 0, '前提：夹具开局后，起始物的批次账户应存在（读不到即失败）');
  for (const rec of fx.recs) assert.equal(rec.known, false, `中央估值链已拆，批次应为未知：${JSON.stringify(rec)}`);
  assert.equal(S.numbersOf(fx.recs).length, 0, '不应有数字型 costBasis');
}

test('1. 开局：起始物在数据里没有材料时，选来历照常成功，批次 costBasis 为未知（不写 0，也不写别件的价）', async () => {
  for (const item of S.START_ITEMS) {
    const { world } = await S.freshWorld();
    const row = S.rowWithItem(world, item);
    const fresh = S.costKeysOf(world.state);
    const before = S.createdIds(world);
    const r = await S.chooseRow(world, row);
    assert.equal(S.isOk(r), true, `选来历应成功（起始物 ${item}）：${JSON.stringify(r)}`);
    const [avatar] = S.newPersons(world, before);
    assert.ok(avatar, '开局应新建化身');
    const recs = S.lotsOfItem(world.state, item, fresh).filter((x) => x.holder === avatar);
    const mats = S.ITEM_ROWS[item].material ?? [];
    if (mats.length === 0) {
      // 前提（数据）：该物没有材料，估值未知，批次上不写 costBasis 键（known:false），不得是数字（含 0）。
      for (const rec of recs) assert.equal(rec.known, false, `${item} 无材料时批次应为未知，实得 ${JSON.stringify(rec)}`);
      assert.ok(recs.length > 0, `前提：${item} 的开局批次账户应存在（读不到即失败）`);
      assert.equal(S.numbersOf(recs).length, 0, `${item} 无材料时不应有数字型 costBasis`);
    } else {
      // 数据补了材料后的分支：中央估值链已拆，有材料也不按材料推价，批次仍为未知。
      for (const rec of recs) assert.equal(rec.known, false, `${item} 有材料时批次也应为未知，实得 ${JSON.stringify(rec)}`);
      assert.ok(recs.length > 0, `前提：${item} 的开局批次账户应存在（读不到即失败）`);
      assert.equal(S.numbersOf(recs).length, 0, `${item} 不应有数字型 costBasis`);
    }
  }
});

test('2a. 夹具：起始物补一条青铜材料后，开局批次 costBasis 仍为未知（不按质量 × 材料推价）', async () => {
  const fx = await openFixture([S.materialEdit('mat_bronze')]);
  assertCostUnknown(fx);
});

test('2b. 夹具：同一物换成麻类材料后，开局批次 costBasis 仍为未知，与换材料无关', async () => {
  const fx = await openFixture([S.materialEdit('mat_barley')]);
  assertCostUnknown(fx);
});

// 成色、新鲜折价曲线已拆（统一底层设计总纲 6.3 第 1 条）：规则表里不再有这两行；夹具把它们塞回去（模拟残留旧数据），
// 起始物不论带不带成色、新鲜维度，开局批次估值都仍为未知，不按曲线折价回退。
test('2c. 规则表不含成色、新鲜曲线；夹具塞回曲线 [[0,0],[1,0.5]] 并补材料后，开局批次 costBasis 仍为未知', async () => {
  for (const gone of ['conditionCurve', 'freshnessCurve']) assert.equal(S.VALUATION_KEYS.includes(gone), false, `估值规则表不应再有 ${gone}`);
  const curve = [[0, 0], [1, 0.5]];
  const fx = await openFixture([S.materialEdit('mat_bronze'), S.staleCurvesEdit(curve)]);
  assertCostUnknown(fx);
});

// 守恒检查：开局之后每种资源的守恒式都成立；化身名下起始钱等于出身条目的数额。估值不改钱。
function checkConservedAfterOpen(world, row, before) {
  const avatars = S.newPersons(world, before);
  assert.equal(avatars.length, 1, `开局应新建且只建 1 个化身：${JSON.stringify(avatars)}`);
  for (const res of S.RESOURCE_IDS) S.assertConserved(world.state, res);
  const { res, amount } = S.startingCoinOf(row);
  assert.equal(S.balanceOf(world.state, avatars[0], res), amount, `化身起始钱应为出身条目的 ${amount}`);
}

test('3a. 守恒（数据原样）：开局入账前后，每种资源的守恒式（卷六:365）都成立，化身起始钱等于出身条目数额', async () => {
  const { world } = await S.freshWorld();
  const row = S.rowWithItem(world, S.FX_ITEM);
  const before = S.createdIds(world);
  const r = await S.chooseRow(world, row);
  assert.equal(S.isOk(r), true, `选来历应成功：${JSON.stringify(r)}`);
  checkConservedAfterOpen(world, row, before);
});

test('3b. 守恒（补材料夹具）：起始物补了材料、未建双边成交前估值仍如实未知，守恒式与起始钱仍然成立（估值不凭空增减钱）', async () => {
  await S.withFixture([S.materialEdit('mat_bronze')], async ({ world }) => {
    const row = S.rowWithItem(world, S.FX_ITEM);
    const before = S.createdIds(world);
    const r = await S.chooseRow(world, row);
    assert.equal(S.isOk(r), true, `夹具里选来历应成功：${JSON.stringify(r)}`);
    checkConservedAfterOpen(world, row, before);
  });
});
