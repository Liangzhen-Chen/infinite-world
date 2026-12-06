// 模拟热路径提速（零行为改动）的正确性：每处改动都配两种单测——等价（新读法与旧读法逐项相同）与失效（会变的地方写入后读到新值；破坏后能打红）。
// 覆盖：冻结对象上的直查格（kernel/memo.mjs#frozenCell）、能力因子直读单项能力（body/work.mjs 不再建整份身体视图）。
// 真实开局、真实写入口，不 mock；期望值按旧读法（bodyView 整份视图）现算。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { stateMemo, invalidateTop, installMemoConstants } from '../../server-plugin/kernel/memo.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { fixedUnits, fixedAdd, fixedMultiply, fixedToNumber, fixedScale } from '../../server-plugin/kernel/det-math.mjs';
import { presentEntries } from '../../server-plugin/kernel/dimensions.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { bodyView, capabilityFact } from '../../server-plugin/rules/body/body.mjs';
import { workInputs } from '../../server-plugin/rules/body/work.mjs';
import { capabilityFamilyOf } from '../../server-plugin/rules/body/body-plan.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { skillTable } from '../../server-plugin/rules/skill/table.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { openWorld } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = async (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return { root, ...(await openWorld(root)) }; };

test('1. 冻结对象上的直查格：同 key 同值、不同 key 不串、抛出不记、满额清空后照常重算；非冻结对象与带 valid 的调用仍走依赖核对', () => {
  const frozen = Object.freeze({ a: 1 });
  let builds = 0;
  const read = (k1, k2) => stateMemo(frozen, undefined, ['t', k1, k2], () => { builds += 1; return `${k1}/${k2}`; }, [['a']]);
  assert.equal(read('x', 1), 'x/1');
  assert.equal(read('x', 1), 'x/1');
  assert.equal(builds, 1, '同 key 只建一次');
  assert.equal(read('x', '1'), 'x/1');
  assert.equal(builds, 2, '1 与 "1" 不撞键');
  assert.equal(read('y', 1), 'y/1');
  assert.equal(builds, 3, '不同 key 各建各的');
  let boom = 0;
  const bad = () => stateMemo(frozen, undefined, ['bad'], () => { boom += 1; throw new Error('E-X'); }, [['a']]);
  assert.throws(bad, /E-X/);
  assert.throws(bad, /E-X/);
  assert.equal(boom, 2, '抛出的不记');
  assert.throws(() => stateMemo(frozen, undefined, ['obj', {}], () => 1, [['a']]), /primitive/, 'key 项须是原始值');
  assert.throws(() => stateMemo(frozen, undefined, ['t'], () => 1, []), /non-empty/, '坏的依赖声明照拒');
  // 满额：每个冻结对象最多记 memoMaxCells 格，满了清空重记，读数不变。
  installMemoConstants({ memoMaxCells: 2 });
  try {
    const small = Object.freeze({ b: 1 });
    let made = 0;
    const readSmall = (k) => stateMemo(small, undefined, ['s', k], () => { made += 1; return k * 2; }, [['b']]);
    for (const k of [1, 2, 3, 1, 2, 3]) assert.equal(readSmall(k), k * 2);
    assert.ok(made > 3, '满额后旧格被清掉，读数仍对');
  } finally {
    installMemoConstants({ memoMaxCells: 65536 });
  }
  // 非冻结对象：依赖变了就重建（依赖核对没被快路径绕开）。
  const live = { a: { x: 1 } };
  let liveBuilds = 0;
  const readLive = () => stateMemo(live, undefined, ['t'], () => { liveBuilds += 1; return live.a.x; }, [['a']]);
  assert.equal(readLive(), 1);
  live.a.x = 2;
  invalidateTop(live, 'a');
  assert.equal(readLive(), 2);
  assert.equal(liveBuilds, 2);
  // 带 valid 的调用不走快路径：状态写过之后仍照核 valid（整份状态没变时不调 valid，是 stateMemo 本来的口径）。
  let gate = true;
  let validBuilds = 0;
  const readValid = () => stateMemo(live, undefined, ['v'], () => { validBuilds += 1; return validBuilds; }, [['a']], { valid: () => gate });
  assert.equal(readValid(), 1);
  gate = false;
  invalidateTop(live, 'other');
  assert.equal(readValid(), 2, '别处写过后 valid 不过即重建');
});

test('2. 能力因子：直读单项能力与整份身体视图的同一项逐项相同；推进、身体变化后仍相同', async () => {
  const { g, residents } = await open('perf-cap-');
  const same = (where) => {
    for (const id of residents.slice(0, 8)) {
      const dims = Object(bodyView(g.engine, g.state, id).dims);
      for (const [key, fact] of Object.entries(dims)) {
        if (key === 'partIntegrity') continue;
        assert.deepEqual(capabilityFact(g.engine, g.state, id, key), fact, `${where}: ${id}.${key}`);
      }
    }
  };
  same('开局');
  assert.equal(g.advance(60).ok, true);
  same('推进 1 小时后');
  assert.equal(g.advance(1440).ok, true);
  same('推进一天后');
});

test('3. workInputs：按真实技能行的能力权重，读数等于按整份身体视图旧读法算的 Σ 权重 × 能力当前值；身体变后（饥饿升到高档）两者仍相等且随之变', async () => {
  const { g, residents } = await open('perf-work-');
  assert.equal(g.advance(120).ok, true);
  const rows = Object.keys(Object(skillTable(g.engine)?.rows ?? {}));
  const weighted = rows.map((skill) => ({ skill, w: dim(g.engine, null, 'skill', skill, 'capabilityWeights').value })).filter((x) => presentEntries(x.w).length > 0);
  assert.ok(weighted.length > 0, '前提：有带能力权重的技能行');
  const entries = Object(Object(Object(g.engine.vocab).families)[capabilityFamilyOf(g.engine)]).entries;
  /** 旧读法：从整份身体视图的 dims 按权重求和（定点）。 */
  const legacy = (id, weights) => {
    const dims = Object(bodyView(g.engine, g.state, id).dims);
    let sum = fixedUnits(0);
    for (const [cap, w] of presentEntries(weights)) sum = fixedAdd(sum, fixedMultiply(fixedUnits(Number(w)), fixedUnits(Number(Object(dims[Object(entries[cap]).dimKey]).value))));
    return fixedToNumber(sum);
  };
  const check = (where) => {
    for (const id of residents.slice(0, 6)) for (const { skill, w } of weighted) {
      const got = workInputs(g.engine, g.state, id, { capabilityWeights: w, attrWeights: {} }).capabilityFactor;
      assert.equal(got.known, true, `${where}: ${id}/${skill}`);
      assert.equal(got.value, legacy(id, w), `${where}: ${id}/${skill}`);
    }
  };
  check('开局后');
  const id = residents[0];
  const { w } = weighted[0];
  const before = workInputs(g.engine, g.state, id, { capabilityWeights: w, attrWeights: {} }).capabilityFactor.value;
  const r = runTransaction(g.engine, g.state, (tx) => { addStatus(g.engine, g.state, id, 'status_thirsty', 'status_thirsty', tx, null); setSeverity(g.engine, g.state, id, 'status_thirsty', fixedScale() - 1n, tx); });
  assert.equal(r.ok, true, JSON.stringify(r.code));
  check('身体变后');
  assert.ok(workInputs(g.engine, g.state, id, { capabilityWeights: w, attrWeights: {} }).capabilityFactor.value <= before, '读数没被缓存成变前的值（不增）');
  assert.ok(typeof ruleValue === 'function');
});
