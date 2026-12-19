// S2-R1a 黑盒验收第 1 条：开局后菜单 view 的「此刻」含日照分钟与负重比，类型与范围合卷二十:340。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-r1a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-r1a/出题.md。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

test('1a. 开局后（act_choose_origin 带 species 与 lodge 槽）：now.daylightMinutes 为整数且在 [0, 1440]；now.loadRatio、now.speedFactor 为有限的非负数（卷二十:340、卷四:736）', async () => {
  const { world } = await S.freshWorld();
  const { avatar } = await S.startIn(world, 0);
  const now = S.readNow(world, avatar);
  assert.equal(Number.isInteger(now.daylightMinutes), true, `now.daylightMinutes 应为整数分钟，实得 ${JSON.stringify(now.daylightMinutes)}`);
  assert.ok(now.daylightMinutes >= 0 && now.daylightMinutes <= S.MIN_PER_DAY, `now.daylightMinutes 应在 [0, ${S.MIN_PER_DAY}]，实得 ${now.daylightMinutes}`);
  for (const k of ['loadRatio', 'speedFactor']) {
    assert.equal(typeof now[k], 'number', `now.${k} 应为数（负重比或速度系数），实得 ${JSON.stringify(now[k])}`);
    assert.ok(Number.isFinite(now[k]) && now[k] >= 0, `now.${k} 应为有限非负数，实得 ${now[k]}`);
  }
});

test('1b. 无化身时 now 不带负重比与日照（只给系统时间；日照与负重都要主体，不给缺省值）', async () => {
  const { world } = await S.freshWorld();
  const now = S.nowOf(world, null);
  assert.equal(now.daylightMinutes ?? null, null, '无化身时 now.daylightMinutes 应为 null 或缺省');
  assert.equal(now.loadRatio ?? null, null, '无化身时 now.loadRatio 应为 null 或缺省');
});
