// S2-K1a 黑盒验收：同类折算取大（卷十四:740 SK-5 第 ③ 项）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-k1a。
// 前提在隔离副本里造（support.mjs#applySeedFixture）：同类 cls 下 a、b 两项技能，b 对 cls 有 transfer 比例，二者都在河湾来历的初值里。
// 只测两项都有记录的对（skillsOf 只列有记录的技能，见 出题.md 说明）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';
import * as S from './support.mjs';

after(S.cleanup);

test('3a. 同类折算取大（卷十四:740 ③）：副本里 a 折算到 b（同类，比例 transfer），b 的基值 = max(b 的存储值, a 的基值 × 比例)', async () => {
  await withIsolatedRepo(async (copy) => {
    S.applySeedFixture(copy);
    const rows = S.skillRows(copy);
    const seeds = S.FIXTURE.seeds;
    const world = await S.bootCopy(copy);
    const { avatar } = await S.startIn(world, S.FIXTURE.origin);
    const self = S.selfSkillRows(world, avatar);
    let pairs = 0;
    for (const b of Object.keys(seeds)) {
      for (const a of Object.keys(seeds)) {
        if (a === b) continue;
        for (const [c, f] of Object.entries(rows[b].transfer ?? {})) {
          if (!(rows[a].classes ?? []).includes(c)) continue;
          pairs += 1;
          const want = Math.max(seeds[b], seeds[a] * f);
          const got = S.rowOf(self, b).base;
          assert.ok(Math.abs(got - want) <= S.TOL, `${a} 折算到 ${b}（类 ${c}，比例 ${f}）后基值应为 ${want}，实得 ${got}`);
        }
      }
    }
    assert.ok(pairs > 0, '前提：副本里应有一对同类、可折算的技能');
    assert.ok(S.FIXTURE.seeds[S.FIXTURE.b] < Math.max(...[S.FIXTURE.seeds[S.FIXTURE.a] * rows[S.FIXTURE.b].transfer[S.FIXTURE.cls]]), '前提：折算应能抬高 b（取大的一支生效）');
  });
});
