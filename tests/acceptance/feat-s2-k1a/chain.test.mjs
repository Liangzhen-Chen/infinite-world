// S2-K1a 黑盒验收：读数链（卷十四:740 SK-5）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-k1a。
// 读数链各项只能经菜单看到结果：self.skills 行给出 base（①–③）与 value（①–⑤）。若 self 行另给 chain，则逐条核对。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

const num = (c) => (typeof c === 'number' ? c : c?.value);

test('5a. 读数链只降不升（卷十四:740）：开局与闲置推进后，每项技能 0 ≤ 有效读数 ≤ 基值（④ 取小、⑤ 乘不大于 1 的因子）', async () => {
  const origin = S.localOrigins()[0];
  const { world, avatar } = await S.startAtZero(origin);
  const check = (label) => {
    for (const r of S.selfSkillRows(world, avatar)) {
      assert.ok(r.value >= -S.TOL, `${label}：${r.skill} 读数不应为负：${r.value}`);
      assert.ok(r.value <= r.base + S.TOL, `${label}：${r.skill} 有效读数 ${r.value} 不应高于基值 ${r.base}`);
    }
  };
  check('开局');
  await S.advanceDays(world, avatar, 90);
  check('闲置 90 日后');
});

test('5b. 链首为存储值（卷十四:740 ①）：经只读 world.views.skillValueOf 取证，chain 第一项等于初值，末项等于有效读数，且与身上 value 一致', async () => {
  const origin = S.localOrigins()[0];
  const seeds = S.seedsOf(origin);
  const { world, avatar } = await S.startAt(origin);
  const self = S.selfSkillRows(world, avatar);
  for (const sid of Object.keys(seeds)) {
    const r = S.rowOf(self, sid);
    const v = world.views.skillValueOf(avatar, sid);
    assert.ok(v && Array.isArray(v.chain), `skillValueOf(${sid}) 应给出 chain（卷十四:478）`);
    assert.ok(Math.abs(num(v.chain[0]) - seeds[sid]) <= S.TOL, `${sid} 链首应为存储值 ${seeds[sid]}，实得 ${num(v.chain[0])}`);
    assert.ok(Math.abs(num(v.chain.at(-1)) - r.value) <= S.TOL, `${sid} 链末应等于身上读数 ${r.value}`);
  }
});
