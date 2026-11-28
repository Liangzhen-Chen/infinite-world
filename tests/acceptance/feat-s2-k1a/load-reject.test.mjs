// S2-K1a 黑盒验收：加载期拒绝坏数据（卷十四:144–162 登记校验；:73 前置成环；:478、:520 选择器范围）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-k1a。
// 坏数据只在隔离仓库副本里改（withIsolatedRepo 给的 HEAD 副本），不动调用方工作区。每条都要求 init 拒绝并带指定错误码。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';
import * as S from './support.mjs';

after(S.cleanup);

const withCap = (r) => { if (r.capWithoutPrereq == null) r.capWithoutPrereq = 300; };

test('6a. 权重和不为 1 → E-SKILL-WEIGHTS（capabilityWeights 各值翻倍，和为 2；卷十四:156 非空时和为 1）', async () => {
  await withIsolatedRepo(async (copy) => {
    S.mutateSkillRows(copy, (byId) => {
      const r = Object.values(byId).find((x) => x.capabilityWeights && Object.keys(x.capabilityWeights).length > 0);
      assert.ok(r, '前提：数据里应有带非空 capabilityWeights 的技能行');
      for (const k of Object.keys(r.capabilityWeights)) r.capabilityWeights[k] *= 2;
    });
    await assert.rejects(() => S.bootCopy(copy), (e) => S.hasCode(e, 'E-SKILL-WEIGHTS'));
  });
});

test('6b. 来源为空 → E-SKILL-SOURCE-NONE（sources 置为空集）', async () => {
  await withIsolatedRepo(async (copy) => {
    S.mutateSkillRows(copy, (byId) => {
      const r = Object.values(byId)[0];
      r.sources = [];
    });
    await assert.rejects(() => S.bootCopy(copy), (e) => S.hasCode(e, 'E-SKILL-SOURCE-NONE'));
  });
});

test('6c. 前置成环 → E-SKILL-PREREQ-CYCLE（两项技能互为前置，用需求块内联写法，卷二 §1.13 组结构）', async () => {
  await withIsolatedRepo(async (copy) => {
    S.mutateSkillRows(copy, (byId) => {
      const [a, b] = Object.values(byId).filter((x) => x.prereqs == null).slice(0, 2);
      assert.ok(a && b, '前提：数据里应有两项无前置的技能');
      withCap(a); withCap(b);
      const idOf = (row) => Object.keys(byId).find((k) => byId[k] === row);
      a.prereqs = { groups: [[{ skills: { [idOf(b)]: 1 } }]], basis: 'K1a 出题：成环探针' };
      b.prereqs = { groups: [[{ skills: { [idOf(a)]: 1 } }]], basis: 'K1a 出题：成环探针' };
    });
    await assert.rejects(() => S.bootCopy(copy), (e) => S.hasCode(e, 'E-SKILL-PREREQ-CYCLE'));
  });
});

test('6d. 未建的选择器 → E-PREQ-SELECTOR（前置里用 deeds，本卡只实现 skills、attrs、stage、tenure）', async () => {
  await withIsolatedRepo(async (copy) => {
    S.mutateSkillRows(copy, (byId) => {
      const r = Object.values(byId).find((x) => x.prereqs == null);
      assert.ok(r, '前提：数据里应有一项无前置的技能');
      withCap(r);
      r.prereqs = { groups: [[{ deeds: {} }]], basis: 'K1a 出题：未建选择器探针' };
    });
    await assert.rejects(() => S.bootCopy(copy), (e) => S.hasCode(e, 'E-PREQ-SELECTOR'));
  });
});
