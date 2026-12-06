// 模拟热路径提速（零行为改动）的正确性：每处改动都配两种单测——等价（新读法与旧读法逐项相同）与失效（会变的地方写入后读到新值；破坏后能打红）。
// 覆盖：能力因子直读单项能力（body/work.mjs 不再建整份身体视图）：读数、变化后的读数、未知读的拒绝。
// 真实开局、真实写入口，不 mock；期望值一律从世界数据手算（身体图部位贡献之和按表头上下界钳位、状态档的修正系数），不经任何身体读入口。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { fixedUnits, fixedAdd, fixedMultiply, fixedToNumber } from '../../server-plugin/kernel/det-math.mjs';
import { capabilityFact } from '../../server-plugin/rules/body/body.mjs';
import { workInputs } from '../../server-plugin/rules/body/work.mjs';
import { capabilityFamilyOf, fixedZero as zero8 } from '../../server-plugin/rules/body/body-plan.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { openWorld } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = async (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return { root, ...(await openWorld(root)) }; };

const BODY_PLANS = JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/body_plan.json', import.meta.url), 'utf8'));
const SPECIES = JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/species.json', import.meta.url), 'utf8')).rows;
/** 某人某项能力（能力族条目代号）在完好、无任何状态修正时的值：部位贡献之和（定点），再按身体图表头声明的上下界钳位。只读世界数据，不经任何身体读入口。 */
function healthyCapability(g, id, capCode) {
  const plan = Object(SPECIES[String(dim(g.engine, g.state, 'person', id, 'species').value)]).bodyPlan;
  const sum = BODY_PLANS.rows[plan].parts.reduce((acc, p) => (Object.hasOwn(p.contributes, capCode) ? fixedAdd(acc, fixedUnits(p.contributes[capCode])) : acc), zero8());
  const key = Object(Object(Object(g.engine.vocab).families)[capabilityFamilyOf(g.engine)].entries[capCode]).dimKey;
  const [lo, hi] = BODY_PLANS.capabilities[key].bounds;
  return { key, value: Math.min(Math.max(fixedToNumber(sum), lo), hi) };
}
/** 开局无任何状态实例的居民（身上没有任何修正来源可读）。 */
const untouched = (g, residents) => residents.filter((id) => Object.keys(g.state.statuses?.[id] ?? {}).length === 0);

test('1. 能力因子：直读单项能力 = 身体图数据手算的完好值（部位贡献之和按表头上下界钳位），每个居民每项能力逐项相同', async () => {
  const { g, residents } = await open('perf-cap-');
  const ids = untouched(g, residents).slice(0, 12);
  assert.ok(ids.length >= 6, '前提：开局有足够多无状态的居民');
  const caps = Object.keys(Object(Object(Object(g.engine.vocab).families)[capabilityFamilyOf(g.engine)].entries));
  for (const id of ids) {
    for (const cap of caps) {
      const { key, value } = healthyCapability(g, id, cap);
      const fact = capabilityFact(g.engine, g.state, id, key);
      assert.equal(fact?.known, true, `${id}.${cap}`);
      assert.equal(fact.value, value, `${id}.${cap}`);
    }
  }
});

test('2. workInputs：能力因子 = Σ 权重 × 能力完好值（数据手算）；身体变后（缺水升到第二档：操作、移动各 ×0.5，数据 status.json）读数精确变为手算值；未知能力代号照抛', async () => {
  const { g, residents } = await open('perf-work-');
  const id = untouched(g, residents)[0];
  const factor = (weights) => workInputs(g.engine, g.state, id, { capabilityWeights: weights, attrWeights: {} }).capabilityFactor;
  const hand = (weights) => fixedToNumber(Object.entries(weights).reduce((acc, [cap, w]) => fixedAdd(acc, fixedMultiply(fixedUnits(w), fixedUnits(healthyCapability(g, id, cap).value))), zero8()));
  const caps = Object.keys(Object(Object(Object(g.engine.vocab).families)[capabilityFamilyOf(g.engine)].entries));
  const mixed = { cap_manipulation: 0.25, cap_moving: 0.75 };
  assert.ok(caps.includes('cap_manipulation') && caps.includes('cap_moving'), '前提：能力族有操作与移动');
  assert.equal(factor(mixed).known, true);
  assert.equal(factor(mixed).value, hand(mixed), '完好时 = Σ 权重 × 完好值');
  assert.equal(factor({}).value, 1, '权重为空恒为 1');
  // 缺水升到 0.6（status.json：stage_parched 起点 0.5，body.moving、body.manipulation 各 mul −0.5）：两项能力减半，因子随之精确变，且不是变前的缓存值。
  const r = runTransaction(g.engine, g.state, (tx) => { addStatus(g.engine, g.state, id, 'status_thirsty', 'status_thirsty', tx, null); setSeverity(g.engine, g.state, id, 'status_thirsty', 60_000_000n, tx); });
  assert.equal(r.ok, true, JSON.stringify(r.code));
  const halved = hand({ cap_manipulation: 0.25 * 0.5, cap_moving: 0.75 * 0.5 });
  assert.equal(factor(mixed).value, halved, '缺水第二档后 = 手算的一半');
  assert.ok(halved < hand(mixed));
  // 未知读照抛：能力代号不在能力族里。
  assert.throws(() => factor({ cap_no_such_capability: 1 }), (e) => Object(e).code === 'E-DIM-REF-MISSING');
});
