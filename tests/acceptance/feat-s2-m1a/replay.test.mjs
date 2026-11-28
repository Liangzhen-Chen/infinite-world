// S2-M1a（估值与价格路由）黑盒验收，第 4 条：存读档复演一致，costBasis 不变。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-m1a。
// 依据与每条测的是什么见 docs/卡档案/feat-s2-m1a/出题.md。
// 流程：开局 → 推进 60 分钟 → 存槽 → 读档 replay_apply。两条：数据原样（起始物未知）；补材料夹具（起始物有可算估值）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';
import { loadSlot, replay_apply } from '../../../server-plugin/index.mjs';

after(S.cleanup);

test('4a. 复演（数据原样）：开局 → 推进 → 存槽 → replay_apply，saveDigest 逐字节一致，costBasis 记录逐位不变', async () => {
  const { world, saveRoot } = await S.freshWorld();
  const row = S.rowWithItem(world, S.FX_ITEM);
  const r = await S.chooseRow(world, row);
  assert.equal(S.isOk(r), true, `选来历应成功：${JSON.stringify(r)}`);
  const adv = await world.advance(60);
  assert.equal(S.isOk(adv), true, `推进 60 分钟应成功：${JSON.stringify(adv)}`);

  const costBefore = S.canon(S.lotsOfItem(world.state, S.FX_ITEM, new Set()));
  const manifest = world.save(0);
  assert.equal(typeof manifest.saveDigest, 'string', '存档清单应带 saveDigest');
  const back = replay_apply(loadSlot({ slot: 0 }, { saveRoot }));

  assert.equal(back.saveDigest, manifest.saveDigest, '复演后的 saveDigest 应与存前逐字节相同');
  assert.equal(S.canon(S.lotsOfItem(back.state, S.FX_ITEM, new Set())), costBefore, '复演后 costBasis 记录应与存前逐位相同');
});

test('4b. 复演（补材料夹具）：起始物有可算估值时，存读档后 saveDigest 逐字节一致，costBasis 仍为手算值', async () => {
  await S.withFixture([S.materialEdit('mat_bronze')], async ({ mod, world, saveRoot }) => {
    const row = S.rowWithItem(world, S.FX_ITEM);
    const fresh = S.costKeysOf(world.state);
    const before = S.createdIds(world);
    const r = await S.chooseRow(world, row);
    assert.equal(S.isOk(r), true, `夹具里选来历应成功：${JSON.stringify(r)}`);
    const [avatar] = S.newPersons(world, before);
    assert.ok(avatar, '开局应新建化身');
    const adv = await world.advance(60);
    assert.equal(S.isOk(adv), true, `推进 60 分钟应成功：${JSON.stringify(adv)}`);

    const unit = S.handInstanceValue(S.ITEM_ROWS[S.FX_ITEM].massKg, S.fixtureMaterials('mat_bronze'));
    const costBefore = S.canon(S.lotsOfItem(world.state, S.FX_ITEM, new Set()));
    const manifest = world.save(0);
    const back = mod.replay_apply(mod.loadSlot({ slot: 0 }, { saveRoot }));

    assert.equal(back.saveDigest, manifest.saveDigest, '夹具复演后的 saveDigest 应与存前逐字节相同');
    assert.equal(S.canon(S.lotsOfItem(back.state, S.FX_ITEM, new Set())), costBefore, '夹具复演后 costBasis 记录应与存前逐位相同');
    const lots = S.lotsOfItem(back.state, S.FX_ITEM, fresh).filter((x) => x.holder === avatar);
    assert.ok(lots.length > 0, '夹具复演后起始物的 costBasis 应仍在');
    assert.equal(S.sumNums(S.knownValues(lots)),S.grantOf(row, S.FX_ITEM) * unit, '夹具复演后起始物的 costBasis 应仍等于手算');
  });
});
