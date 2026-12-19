// S2-G4b1 高度场与区格地形黑盒验收：同输入逐位相同（卷五:659 规则 8 纯函数）；控制点数据改了结果随之变；区格地形类取数据推出的条目（卷五:670 规则 9）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4b1。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-g4b1/出题.md。
// 只经 index.mjs#init、menu 的 here 与 now、world.submitProposal 的 move 取证；数据改动只落在隔离副本。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';

after(S.cleanup);

test('1a. 同输入两次开局：抽样村落的落点、地表高、地形类逐位相同（卷五:659 高度场是纯函数，同种子同结果）', async () => {
  const A = await S.bootAt(S.ROOT);
  const B = await S.bootAt(S.ROOT);
  const a0 = await S.startInVillage(A.world);
  const b0 = await S.startInVillage(B.world);
  assert.equal(a0.lodge, b0.lodge, '同输入两次开局应落在同一栋建筑');
  const sample = S.VILLAGE_IDS.filter((v) => v !== a0.village).slice(0, 3);
  assert.ok(sample.length >= 1, '前提：数据里应有至少两个含建筑的村');
  for (const v of sample) {
    const ra = await S.landAndRead(A.world, a0.avatar, v);
    const rb = await S.landAndRead(B.world, b0.avatar, v);
    assert.equal(S.canon(ra), S.canon(rb), `落到村 ${v} 后，落点、地表高与地形类两次开局应逐位相同`);
  }
});

test('1b. 隔离副本：把全部区域的锚点海拔整体抬高 1000 m 并重建后，同一落脚处的此刻海拔随之变（卷五:659 控制面按 anchorElevationM 加权）', () => withIsolatedRepo(async (copy) => {
  assert.equal(S.runBuild(copy).status, 0, '基线重建应成功');
  const w0 = (await S.bootAt(copy)).world;
  const s0 = await S.startInVillage(w0);
  const before = S.elevationOf(S.nowOf(w0, s0.avatar));
  assert.equal(typeof before, 'number', '基线开局后此刻应带海拔');

  S.editDoc(copy, S.PLACE_REL, (doc) => {
    for (const [id, row] of Object.entries(doc.rows)) {
      if (!S.isBuilding(id) && row.coord !== undefined && typeof row.anchorElevationM === 'number') row.anchorElevationM += 1000;
    }
    // 多数区域的锚点海拔由 generated 节回填（gstage_fields），同样要抬高，否则控制点不变。
    for (const [id, gen] of Object.entries(doc.generated)) {
      if (!S.isBuilding(id) && S.PLACE_ROWS[id]?.coord !== undefined && typeof gen.anchorElevationM === 'number') gen.anchorElevationM += 1000;
    }
  });
  assert.equal(S.runBuild(copy).status, 0, '改数据后重建应成功（数据摘要随之变）');
  const w1 = (await S.bootAt(copy)).world;
  const s1 = await S.startInVillage(w1);
  const after = S.elevationOf(S.nowOf(w1, s1.avatar));
  assert.equal(typeof after, 'number', '改后开局此刻应带海拔');
  assert.notEqual(after, before, '区域锚点海拔整体抬高后，落脚处的此刻海拔应随之变');
  assert.ok(after > before, '区域锚点海拔整体抬高后，落脚处的此刻海拔应升高，不应降低');
}));

test('3a. 落点区格的地形类取该村地形对应的 cellclass 条目（或水体条目，水体的 priority 更大）：代号属于数据里成立的条目（卷五:670 规则 9）', async () => {
  const { world } = await S.bootAt(S.ROOT);
  const { avatar, village } = await S.startInVillage(world);
  const terrain = S.PLACE_ROWS[village]?.terrain;
  assert.equal(typeof terrain, 'string', `前提：村 ${village} 应有 terrain 行`);
  // 数据推出的候选：条目的 terrains 含该村地形的全部条目（非水体的地形条目与水体条目）。
  const candidates = Object.keys(S.CELLCLASS).filter((k) => S.CELLCLASS[k].terrains.includes(terrain));
  assert.ok(candidates.length >= 1, `前提：cellclass 应有条目覆盖地形 ${terrain}`);
  const cell = await S.landAndRead(world, avatar, village);
  assert.ok(candidates.includes(cell.cls), `落点地形类 ${cell.cls} 应是数据里对地形 ${terrain} 成立的条目之一：${candidates.join(', ')}`);
  assert.ok(Object.keys(S.CELLCLASS).includes(cell.cls), '地形类应是 cellclass 词表里的代号');
});
