// S2-G4b1 加载校验黑盒验收：地形类没有成立条目即加载校验错误（卷五:670 规则 9）；建筑锚点越出父区域足迹即加载拒（卷五:496、卷五:537）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4b1。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-g4b1/出题.md。
// 改数据只在隔离副本（tests/support/isolated-repo.mjs，HEAD 干净副本）里做；每例先跑未改的对照副本，证明拒绝来自所改的数据。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';

after(S.cleanup);

test('3b. 隔离副本：删光村地形对应的非水体条目（该类格无条目成立），加载即拒；未改的对照副本照常开局（卷五:670）', () => withIsolatedRepo(async (copy) => {
  const village = S.VILLAGE_IDS[0];
  const terrain = S.PLACE_ROWS[village]?.terrain;
  assert.equal(typeof terrain, 'string', `前提：村 ${village} 应有 terrain 行`);
  // 非水体格的条件：waterAny 为空；删掉所有对该地形成立的非水体条目。
  const dropKeys = Object.keys(S.CELLCLASS).filter((k) => S.CELLCLASS[k].terrains.includes(terrain) && S.CELLCLASS[k].waterAny.length === 0);
  assert.ok(dropKeys.length >= 1, `前提：cellclass 应有非水体条目覆盖地形 ${terrain}`);

  assert.equal(S.runBuild(copy).status, 0, '对照：未改副本重建应成功');
  await S.bootAt(copy); // 对照：未改副本照常开局

  S.editDoc(copy, S.VOCAB_REL, (doc) => {
    for (const k of dropKeys) delete doc.families.cellclass.entries[k];
  });
  S.runBuild(copy); // 重建结果不论；关键是下面的加载必须拒
  await assert.rejects(S.bootAt(copy), `删去地形 ${terrain} 的非水体条目（${dropKeys.join(', ')}）后，加载应拒绝`);
}));

test('6a. 隔离副本：把某建筑的锚点挪到另一村的建筑锚点处并重建，加载即拒（锚点须在父区域足迹内）；未改的对照副本照常开局（卷五:496）', () => withIsolatedRepo(async (copy) => {
  const anchored = S.BUILDING_IDS.filter((id) => S.regionOfBuilding(id) !== null && S.GENERATED[id]?.anchor);
  const B = anchored[0];
  assert.ok(B, '前提：应有带锚点的建筑挂在某村下');
  const vB = S.regionOfBuilding(B);
  const C = anchored.find((id) => S.regionOfBuilding(id) !== vB);
  assert.ok(C, '前提：应有另一村的带锚点建筑');

  assert.equal(S.runBuild(copy).status, 0, '对照：未改副本重建应成功');
  await S.bootAt(copy); // 对照：未改副本照常开局

  S.editDoc(copy, S.PLACE_REL, (doc) => {
    doc.generated[B].anchor = { ...doc.generated[C].anchor };
  });
  S.runBuild(copy); // 重建结果不论；关键是下面的加载必须拒
  await assert.rejects(S.bootAt(copy), `建筑 ${B} 的锚点挪到村 ${S.regionOfBuilding(C)} 的建筑 ${C} 处（不在父村 ${vB} 足迹内）后，加载应拒绝`);
}));
