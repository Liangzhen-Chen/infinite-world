// S2-A1 黑盒验收 第 3 条：与化身同一套采样。依据 卷四:984 P-4（出生时刻必给，作者值保留）、卷十:559 R10-4.11（采样按种子键得出）。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-a1。口径见 docs/卡档案/feat-s2-a1/出题.md（drawByKey 逐值比对的口径说明）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { FOCUS, PERSON, SPECIES, freshWorld, chooseFocusOrigin, cleanup, propsOf, canon, isOk } from './support.mjs';
import { dim } from '../../../server-plugin/kernel/dimensions.mjs';

after(cleanup);

test('3a. 作者值不被改写：物化后居民的 birthMinute 与 species 等于作者行的值（作者行与偏离合并读，经公开维度读入口 dim），没有账户', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  const read = (id, d) => dim(world.engine, world.state, 'person', id, d).value;
  for (const id of FOCUS) {
    assert.equal(read(id, 'birthMinute'), PERSON[id].birthMinute, `${id} 的 birthMinute 应等于作者行`);
    assert.equal(read(id, 'species'), PERSON[id].species, `${id} 的 species 应等于作者行`);
    assert.equal(world.state.accounts?.[id], undefined, `${id} 不应开户（origin 为空）`);
  }
});

test('3b. 采样值落在物种的 bodyMassKg.clamp 内：adultMassKg 为有限数且在所选物种的 clamp 区间里', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  let checked = 0;
  for (const id of FOCUS) {
    const v = propsOf(world, id)?.adultMassKg;
    if (v === undefined) continue;
    checked += 1;
    assert.ok(Number.isFinite(v), `${id} 的 adultMassKg 应为有限数`);
    const [lo, hi] = SPECIES[PERSON[id].species].bodyMassKg.clamp;
    assert.ok(v >= lo && v <= hi, `${id} 的 adultMassKg ${v} 应落在 [${lo}, ${hi}] 内`);
  }
  assert.ok(checked > 0, '物化居民应写出 adultMassKg（与化身同一采样维度）');
});

test('3c. 确定性：同一种子两次独立开局 + 同一选择，每个物化居民的全部维度逐位相同', async () => {
  const a = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(a.world)).r), true);
  const b = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(b.world)).r), true);
  for (const id of FOCUS) {
    assert.equal(canon(propsOf(a.world, id)), canon(propsOf(b.world, id)), `${id} 两次开局的偏离行应逐位相同`);
  }
});
