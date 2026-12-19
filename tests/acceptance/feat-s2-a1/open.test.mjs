// S2-A1 黑盒验收 第 1 条：开局不建人。依据 卷十:493 R10-3.6、卷十:494 R10-3.7（触发只有两种，开局都不是）、卷十:499 R10-3.12。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-a1。口径见 09de055ac:docs/卡档案/feat-s2-a1/出题.md。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { RESIDENTS, posOf, freshWorld, cleanup, edgesFrom, RESIDES_KIND, HEAD_KIND, MEMBER_KIND, avatarIds } from './support.mjs';

after(cleanup);

test('1. 开局不建人：init 后每个手写居民都没有 pos、没有偏离行、没有家户与住处边，genDone 为空，化身为零', async () => {
  assert.ok(RESIDENTS.length > 0, '数据里应有手写居民行（origin 为 null）');
  const { world } = await freshWorld();
  for (const id of RESIDENTS) {
    assert.equal(posOf(world, id), undefined, `${id} 开局不应有 pos（onUnknown 读取报错）`);
    assert.equal(world.state.created?.[id], undefined, `${id} 开局不应有 state.created 偏离行`);
    for (const kind of [HEAD_KIND, MEMBER_KIND, RESIDES_KIND]) {
      assert.deepEqual(edgesFrom(world.state, id, kind), [], `${id} 开局不应有 ${kind} 边`);
    }
  }
  assert.equal(Object.keys(world.state.genDone ?? {}).length, 0, '开局 genDone 应为空');
  assert.equal(avatarIds(world).length, 0, '开局化身为零');
});
