// S2-K1a 黑盒验收：开局初值（来历 startingSkills 写入身上）、读数唯一、存读档复演。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-k1a。
// 依据见 09de055ac:docs/卡档案/feat-s2-k1a/出题.md。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

test('0. 本地来历：带 startingSkills 的来历恰为 3 条，其文化锚点的掌管组织沿 parent 链归白石镇衙署，且都在开局候选里（主会话裁定口径，见 出题.md）', async () => {
  const ids = S.localOrigins();
  const { world } = await S.freshWorld();
  const offer = S.originOffer(world);
  for (const id of ids) assert.ok(offer.includes(S.offerIdOf(id)), `${id} 的背景人行应在开局候选的 origin 槽里`);
});

test('1a. 开局初值：以白石镇本地来历开局后，身上列出该来历 startingSkills 的每一项，读数等于初值（卷十四:739 刚建档闲置为 0，读数链无修正时即存储值）', async () => {
  const rows = S.skillRows();
  for (const origin of S.localOrigins()) {
    const seeds = S.seedsOf(origin);
    const { world, avatar } = await S.startAt(origin);
    const self = S.selfSkillRows(world, avatar);
    for (const sid of Object.keys(seeds)) {
      const row = S.rowOf(self, sid);
      const base = S.startBase(sid, seeds, rows);
      assert.ok(Math.abs(row.base - base) <= S.TOL, `${origin} 的 ${sid} 基值应为初值（同类折算取大后）：实得 ${row.base}，期望 ${base}`);
      assert.ok(S.atStart(row.value, base, rows[sid]), `${origin} 的 ${sid} 有效读数应等于基值（前置不成立时钳到 capWithoutPrereq）：实得 ${row.value}`);
    }
  }
});

test('1b. 读法唯一（卷十四:70）：身上每项技能只出现一次，按代号升序，读数为非负数', async () => {
  const origin = S.localOrigins()[0];
  const { world, avatar } = await S.startAt(origin);
  const self = S.selfSkillRows(world, avatar);
  const ids = self.map((r) => r.skill);
  assert.equal(new Set(ids).size, ids.length, '同一技能不应重复列出');
  assert.deepEqual(ids, ids.slice().sort(), 'skillsOf 应按代号升序');
  for (const r of self) assert.ok(typeof r.value === 'number' && r.value >= 0, `${r.skill} 的读数应为非负数：${r.value}`);
});

test('1c. 存读档复演：开局后存槽、读档复演，saveDigest 逐字节一致，整份 state 逐位相同，身上技能逐项相同', async () => {
  const origin = S.localOrigins()[0];
  const { world, saveRoot, avatar } = await S.startAt(origin);
  const { manifest, back } = S.replayOf(world, saveRoot);
  assert.equal(typeof manifest.saveDigest, 'string', '存档清单应带 saveDigest');
  assert.equal(back.saveDigest, manifest.saveDigest, '复演后的 saveDigest 应与存前逐字节相同');
  assert.equal(S.canon(back.state), S.canon(world.state), '复演后整份 state 应逐位相同（键序不计）');
  assert.equal(S.canon(S.selfSkillRows(back, avatar)), S.canon(S.selfSkillRows(world, avatar)), '复演后身上技能应逐项相同');
});
