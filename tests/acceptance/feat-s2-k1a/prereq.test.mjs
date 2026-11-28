// S2-K1a 黑盒验收：前置封顶（卷十四:73 缺前置有上限；:740 SK-5 第 ④ 项；:800 DG-2）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-k1a。
// 前提在隔离副本里造（support.mjs#applySeedFixture）：技能 p 的前置是 a 的读数不低于 gate，而开局时 a 的初值低于 gate，前置不成立。
// 前置恢复后回到基值的部分要靠练习（K1b 的 gainSkill），本卡不测；见 出题.md 说明。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';
import * as S from './support.mjs';

after(S.cleanup);

test('4a. 前置封顶：前置不成立时，p 的有效读数钳到 capWithoutPrereq（取小），基值不受钳制、等于初值', async () => {
  await withIsolatedRepo(async (copy) => {
    S.applySeedFixture(copy);
    const seeds = S.FIXTURE.seeds;
    const { p, a, gate, cap } = S.FIXTURE;
    assert.ok(seeds[a] < gate, '前提：前置技能的初值应低于门槛，使前置不成立');
    const world = await S.bootCopy(copy);
    const { avatar } = await S.startIn(world, S.FIXTURE.origin);
    const r = S.rowOf(S.selfSkillRows(world, avatar), p);
    assert.ok(Math.abs(r.base - seeds[p]) <= S.TOL, `基值不受前置钳制，应等于初值 ${seeds[p]}：实得 ${r.base}`);
    assert.ok(cap < r.base, '前提：上限应低于基值，钳制才可见');
    assert.ok(Math.abs(r.value - cap) <= S.TOL, `前置不成立时有效读数应钳到 ${cap}：实得 ${r.value}`);
  });
});
