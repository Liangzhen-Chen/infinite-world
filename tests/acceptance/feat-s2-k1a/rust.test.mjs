// S2-K1a 黑盒验收：闲置生锈（卷十四:72 读数链修正项；:739 SK-4 公式）与身体折算（卷十四:740 ⑤）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-k1a。
// 前提全部由真实开局与 act_wait 推进造出；公式参数从技能行与规则表读，不抄卷文例子。
// 基值（base）不含身体折算，所以生锈公式直接对 base 核对；身体因子 f0 取开局时的公开读数之比 value÷base，闲置期间保持不变。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

// 选生锈用例：来历的初值里，有一项会衰退（rustPerDay 非空）且无前置；身体与同类折算不限（分别由 f0 与基值核对）。
function rustCase(rows) {
  for (const origin of S.localOrigins()) {
    const seeds = S.seedsOf(origin);
    for (const sid of Object.keys(seeds)) {
      const r = rows[sid];
      if (r.rustPerDay == null || r.prereqs != null) continue;
      return { origin, sid, row: r, stored: seeds[sid] };
    }
  }
  assert.fail('前提：白石镇本地来历的初值里应有一项可生锈且无前置的技能');
}

test('2a. 生锈公式（卷十四:739）与身体折算（卷十四:740 ⑤）：闲置真实推进后，基值等于 SK-4 手算值，有效读数等于基值乘开局取得的身体因子；跨过宽限后逐步下降', async () => {
  const rows = S.skillRows();
  const c = rustCase(rows);
  const { world, avatar } = await S.startAtZero(c.origin);
  const self0 = S.rowOf(S.selfSkillRows(world, avatar), c.sid);
  assert.ok(Math.abs(self0.base - c.stored) <= S.TOL, `开局基值应为初值 ${c.stored}，实得 ${self0.base}`);
  const f0 = self0.value / self0.base;
  const created = S.nowOf(world, avatar).day;
  let idle = 0;
  let prev = self0.base;
  for (const target of [c.row.rustGraceDays, c.row.rustGraceDays + 30, c.row.rustGraceDays + 200]) {
    await S.advanceDays(world, avatar, target - idle);
    idle = target;
    const now = S.nowOf(world, avatar).day;
    const idleDays = now - created;
    const r = S.rowOf(S.selfSkillRows(world, avatar), c.sid);
    const want = S.readoutOf(S.expectedRust(c.stored, c.stored, c.row, idleDays));
    assert.ok(Math.abs(r.base - want) <= S.TOL, `闲置 ${idleDays} 日后 ${c.sid} 基值应为 SK-4 手算值 ${want}（读数向零截断，卷十四:176），实得 ${r.base}`);
    const exact = r.base * f0;
    const unit = S.readoutUnit();
    assert.ok(r.value <= exact + S.TOL && r.value > exact - unit, `有效读数应为基值 × 身体因子 ${f0} 再向零截断：实得 ${r.value}，未截断值 ${exact}`);
    assert.ok(r.base <= prev + S.TOL, `基值只随闲置下降，不应回升：${prev} → ${r.base}`);
    prev = r.base;
  }
});

test('2b. 衰退有下限（卷十四:739 rustFloor）：长期闲置后基值不低于 peak × rustFloor，也不高于初值', async () => {
  const rows = S.skillRows();
  const c = rustCase(rows);
  const floorV = c.stored * c.row.rustFloor;
  const { world, avatar } = await S.startAtZero(c.origin);
  await S.advanceDays(world, avatar, c.row.rustGraceDays + 400);
  const r = S.rowOf(S.selfSkillRows(world, avatar), c.sid);
  assert.ok(r.base >= floorV - S.TOL, `基值不应低于衰退下限 ${floorV}：实得 ${r.base}`);
  assert.ok(r.base <= c.stored + S.TOL, `基值不应高于初值 ${c.stored}：实得 ${r.base}`);
});
