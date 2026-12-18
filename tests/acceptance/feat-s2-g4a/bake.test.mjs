// S2-G4a 烘焙产物黑盒验收：一键重建、--check、逐字节确定性、数据改了未重建即拒开局（卷五:490、卷五:537、卷二十七:570、卷二十七:634）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-g4a/出题.md。
// 重建与校验只在隔离副本（tests/support/isolated-repo.mjs，HEAD 干净副本）里跑；仓库本身不改。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';

after(S.cleanup);

test('1a. 隔离副本里一键重建后 world/bake 有产物，随后 --check 通过', () => withIsolatedRepo(async (copy) => {
  const b = S.runBuild(copy);
  assert.equal(b.status, 0, `一键重建应成功：${b.out}`);
  assert.ok(Object.keys(S.bakeDigest(copy)).length > 0, '重建后 world/bake 应有产物文件');
  const c = S.runBuild(copy, ['--check']);
  assert.equal(c.status, 0, `刚重建的产物 --check 应通过：${c.out}`);
}));

test('1b. 从空重建两次，产物逐字节相同（派生结果不依赖缓存或历史）', () => withIsolatedRepo(async (copy) => {
  S.dropBake(copy);
  assert.equal(S.runBuild(copy).status, 0, '第一次从空重建应成功');
  const first = S.bakeDigest(copy);
  S.dropBake(copy);
  assert.equal(S.runBuild(copy).status, 0, '第二次从空重建应成功');
  assert.deepEqual(S.bakeDigest(copy), first, '同输入两次从空重建，产物应逐字节相同');
}));

test('1c. 打乱地点行的存放顺序后重建，产物逐字节相同（区域按行 id 字典序生长，与存放顺序无关）', () => withIsolatedRepo(async (copy) => {
  S.dropBake(copy);
  assert.equal(S.runBuild(copy).status, 0, '基线重建应成功');
  const ref = S.bakeDigest(copy);
  S.editPlace(copy, (doc) => { doc.rows = Object.fromEntries(Object.entries(doc.rows).reverse()); });
  S.dropBake(copy);
  assert.equal(S.runBuild(copy).status, 0, '打乱顺序后重建应成功');
  assert.deepEqual(S.bakeDigest(copy), ref, '只打乱存放顺序，产物应逐字节相同');
}));

test('1d. 地点数据改了（一个村的 coord 加 1 米）而不重建：--check 失败', () => withIsolatedRepo(async (copy) => {
  assert.equal(S.runBuild(copy).status, 0, '基线重建应成功');
  const village = S.BUILDING_IDS.map(S.regionOfBuilding).find((p) => p !== null);
  assert.ok(village, '前提：数据中应有一个带 coord 的区域（村）');
  S.editPlace(copy, (doc) => { doc.rows[village].coord = { ...doc.rows[village].coord, x: doc.rows[village].coord.x + 1 }; });
  const c = S.runBuild(copy, ['--check']);
  assert.notEqual(c.status, 0, `输入已改而产物未重建，--check 应失败：${c.out}`);
}));

test('2a. 地点数据改了（同一个村的 coord 加 1 米）而产物未重建：开局拒绝 E-REPLAY-DIVERGE，字段 bake 为 grid', () => withIsolatedRepo(async (copy) => {
  assert.equal(S.runBuild(copy).status, 0, '基线重建应成功');
  const village = S.BUILDING_IDS.map(S.regionOfBuilding).find((p) => p !== null);
  assert.ok(village, '前提：数据中应有一个带 coord 的区域（村）');
  S.editPlace(copy, (doc) => { doc.rows[village].coord = { ...doc.rows[village].coord, x: doc.rows[village].coord.x + 1 }; });
  await assert.rejects(
    () => S.bootAt(copy),
    (/** @type {any} */ e) => e?.code === 'E-REPLAY-DIVERGE' && e?.fields?.bake === 'grid',
    '输入摘要与产物头不符，开局应拒绝 E-REPLAY-DIVERGE {bake:"grid"}',
  );
}));

test('2b. 同一改动后一键重建并校验通过，开局恢复，落脚处候选与数据推出的建筑一致', () => withIsolatedRepo(async (copy) => {
  assert.equal(S.runBuild(copy).status, 0, '基线重建应成功');
  const village = S.BUILDING_IDS.map(S.regionOfBuilding).find((p) => p !== null);
  assert.ok(village, '前提：数据中应有一个带 coord 的区域（村）');
  S.editPlace(copy, (doc) => { doc.rows[village].coord = { ...doc.rows[village].coord, x: doc.rows[village].coord.x + 1 }; });
  assert.equal(S.runBuild(copy).status, 0, '改数据后一键重建应成功');
  assert.equal(S.runBuild(copy, ['--check']).status, 0, '重建后 --check 应通过');
  const { world } = await S.bootAt(copy);
  const offer = S.lodgeOffer(world);
  assert.ok(offer.length > 0, '开局应能给出落脚处候选');
  for (const id of offer) assert.ok(S.isBuilding(id), `落脚处候选 ${id} 应为建筑（数据推出）`);
}));
