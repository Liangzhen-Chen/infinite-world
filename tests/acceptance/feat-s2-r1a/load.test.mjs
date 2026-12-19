// S2-R1a 黑盒验收第 3 条：负重比随携带增加而不降（卷四:734–:736，A17-8.2 的读数部分）；改速度曲线数据，速度系数随之变（只改数据不改代码）。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-r1a。依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-r1a/出题.md。
// 携带量的增加走真实开局起始物（出身条目 startingItems，卷三乙 I-2 与 S2-H 已合的持有），不调内部函数。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';

after(S.cleanup);

const VOCAB = 'world/ontology/dimensions/_vocab.json';
const BODY = 'world/rules/tables/body.json';

test('3a. 携带增加则负重比不降：夹具副本里每个带起始物的出身条目多带一件散货，同一开局的 now.loadRatio 不小于原数据的值', async () => {
  const item = S.bulkItemForFixture();
  const { world: base } = await S.freshWorld();
  const a = await S.startIn(base, 0);
  const r0 = S.readNow(base, a.avatar).loadRatio;
  await withIsolatedRepo(async (copy) => {
    S.editJson(copy, VOCAB, (doc) => {
      const origins = doc.families.origin.entries;
      // 每个带起始物的出身条目里，把一件已有的散货数量加一（资源预算行已存在，不引入新的资源引用）。
      const keys = Object.keys(origins).filter((k) => Array.isArray(origins[k].startingItems));
      assert.ok(keys.length > 0, '应有带起始物的出身条目（数据推出）');
      let bumped = 0;
      for (const k of keys) {
        const s = origins[k].startingItems.find((x) => S.isBulkItem(x.item));
        if (s) { s.n += 1; bumped += 1; }
      }
      assert.ok(bumped > 0, `应有出身条目带散货可加（夹具用的散货 ${item}）`);
    });
    const { world } = await S.bootIn(copy);
    const b = await S.startIn(world, 0);
    const r1 = S.readNow(world, b.avatar).loadRatio;
    assert.equal(typeof r0, 'number', `原数据开局的 now.loadRatio 应为数，实得 ${r0}`);
    assert.equal(typeof r1, 'number', `多带一件 ${item} 后 now.loadRatio 应为数，实得 ${r1}`);
    assert.ok(r1 >= r0, `携带增加后负重比不应降：原 ${r0}，增后 ${r1}（物品 ${item}）`);
  });
});

test('3b. 改速度曲线数据，速度系数随之变：副本里把 carry.speedCurve 各点纵值减半，同一开局的 now.speedFactor 应为原值的一半（线性插值保持比例）', async () => {
  const { world: base } = await S.freshWorld();
  const a = await S.startIn(base, 0);
  const s0 = S.readNow(base, a.avatar).speedFactor;
  assert.equal(typeof s0, 'number', `原数据的 now.speedFactor 应为数，实得 ${s0}`);
  assert.ok(s0 > 0, `前提：本负重比处原速度系数应非零（否则减半无可见变化），实得 ${s0}`);
  await withIsolatedRepo(async (copy) => {
    S.editJson(copy, BODY, (doc) => {
      const row = doc.rows.find((r) => r.key === 'carry');
      assert.ok(row, 'body.json 应有规则行 carry（卷四:313 键表）');
      // 曲线形状：卷二 curve 为 {points:[[x,y]…]}；写码现存形状为裸 [x,y] 点列（已如实报主会话）。两种都接受，只改纵值。
      const curve = row.value.speedCurve;
      const pts = Array.isArray(curve) ? curve : curve?.points;
      assert.ok(Array.isArray(pts) && pts.length > 0, 'carry.speedCurve 应为分段线性点列（[x,y] 数组，或 {points} 对象）');
      const halved = pts.map(([x, y]) => [x, y / 2]);
      if (Array.isArray(curve)) row.value.speedCurve = halved;
      else curve.points = halved;
    });
    const { world } = await S.bootIn(copy);
    const b = await S.startIn(world, 0);
    const s1 = S.readNow(world, b.avatar).speedFactor;
    assert.equal(typeof s1, 'number', `改曲线后 now.speedFactor 应为数，实得 ${s1}`);
    assert.ok(s1 < s0, `速度曲线纵值减半后速度系数应降：原 ${s0}，改后 ${s1}`);
    assert.ok(Math.abs(2 * s1 - s0) <= Math.max(0.01 * Math.abs(s0), 1e-9), `改后应约为原值的一半：原 ${s0}，改后 ${s1}`);
  });
});
