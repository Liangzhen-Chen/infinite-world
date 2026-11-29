// feat/alive-1b 验收 第 1、2 条：身体需要随时间上涨（饱、水），推进方式不影响结果。
// 依据：卷四:787 T-1（静息日需）、卷四:789 T-3（饮水）、卷二十一:637 R21-4.1（亏空行：s = 已欠量 ÷ R，R = D0 × reserveDaysRX）、
//       卷二十一:293 R21-1.8（整拍 tickMinutes）、卷二十:505（advance 切步）、卷二十一:177 tickMinutes。
// 出题方：Claude Haiku 5.5（haiku-orca-test-alive-1b）。黑盒：开局走真实 act_choose_origin，推进走真实 act_wait，存读经真实宿主路由。
// 期望值：全部从数据表现读（health.json tickMinutes、body.json metabolism 曲线、species.json 物种行、_vocab.json body_need、status.json）手算，不抄仓库计数。
// 口径：本卡不做吃喝、不睡；居民开局闲置，日需量修正按 1（无劳作、无寒热修正）。修正为 0 的 needRecover 按数据读。
// 容差：卷二十一 R21-1.2 的定点误差界每拍为 10⁻⁸ 量级、被 1/R 放大；本文件取 16 × 10⁻⁸，仅容纳定点截断，不放宽到可掩盖错误值。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';
import { loadData, curve, evalRx, canon, personsOf, instancesOf, bootOpened, waitMinutes, snapshot } from './support.mjs';

const TOL = 16e-8;
const DAY = 1440;
const NEEDS = ['bneed_satiety', 'bneed_water']; // 卷二十一:705（饱）、卷二十一:1415 与 N1 出题记录（水）
const ROOTS = [];
const newRoot = () => { const r = testTempRoot('alive1b-rise-'); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const D = loadData();

/** 一个需要条目在某居民身上、经过 minutes 后的理想严重度（卷二十一 R21-4.1 / R21-4.2，无摄入、无溢出；只在 s ≤ 1 的区间内手算）。 */
function idealSeverity(/** @type {string} */ needId, /** @type {any} */ props, /** @type {number} */ minutes) {
  const entry = D.bodyNeed[needId];
  if (!entry) throw new Error(`[数据未找到] body_need.${needId}`);
  const sp = D.species[props.species];
  if (!sp || typeof sp.metabolismMult !== 'number') throw new Error(`[数据未找到] species.${props.species}.metabolismMult（卷四 §2.1）`);
  const m = props.massKg;
  if (typeof m !== 'number') throw new Error('居民缺 massKg（卷四 §4.2 身体维度）');
  // T-1：能量曲线；T-3：饮水曲线（卷四:787、:789）。成年 foodFactor 按卷文定义为 1（卷二十一 :805）。
  const base = entry.needDim === 'dailyWaterNeed'
    ? curve(D.metabolism.waterCurve.points, m) * sp.metabolismMult
    : entry.needDim === 'dailyFoodNeed'
      ? curve(D.metabolism.energyCurve.points, m) * sp.metabolismMult
      : null;
  if (base === null) throw new Error(`本卡只验饮水与饮食：${needId} 的 needDim=${entry.needDim}`);
  const need0 = base * entry.needRatio;
  if (need0 === 0) return null; // D0 = 0：不适用（R21-4.1）
  const rds = evalRx(entry.reserveDaysRX, { subject: { massKg: m, fatKg: props.fatKg ?? 0 }, need0, health: D.health });
  const R = need0 * rds;
  const rec = props.needRecover?.[needId] ?? 0;
  const D_cur = need0; // 修正为 1
  const drv = (D_cur - rec * need0) / R; // R21-4.2
  return Math.min(1, (minutes / DAY) * drv);
}

/** 取全部居民（kind person）中，本测试关心的需要实例；返回 {personId, need, severity} 列表。 */
function severitiesAt(/** @type {any} */ pkg) {
  const persons = personsOf(pkg);
  const statusIds = NEEDS.map((n) => D.bodyNeed[n].status);
  const inst = instancesOf(pkg, new Set(persons.keys()), statusIds);
  const rows = [];
  for (const [pid, props] of persons) {
    for (const n of NEEDS) {
      const list = (inst.get(pid) ?? []).filter((x) => x.status === D.bodyNeed[n].status);
      rows.push({ pid, need: n, props, list });
    }
  }
  return rows;
}

test('第 1 条：开局后推进 1 天，每名居民的饱与水按卷文手算逐位一致（卷四:787、:789；卷二十一:637）', async () => {
  const root = newRoot();
  const h = await bootOpened(root);
  try {
    assert.equal(D.tickMinutes > 0 && DAY % D.tickMinutes === 0, true, '整拍应整除一日（卷二十一:177）');
    await waitMinutes(h.base, DAY);
    const pkg = await snapshot(h.base, 1);
    const rows = severitiesAt(pkg);
    assert.ok(rows.length > 0, '存档中未找到任何 kind 为 person 的居民');
    let checked = 0;
    for (const r of rows) {
      const want = idealSeverity(r.need, r.props, DAY);
      if (want === null) continue;
      assert.equal(r.list.length, 1, `居民 ${r.pid} 的 ${r.need}（状态 ${D.bodyNeed[r.need].status}）应恰有一个实例，实有 ${r.list.length}`);
      const got = r.list[0].severity;
      assert.ok(Math.abs(got - want) <= TOL, `居民 ${r.pid} 的 ${r.need}：推进 1 天后严重度 ${got}，按卷文手算应为 ${want}`);
      checked++;
    }
    assert.ok(checked > 0, '没有任何居民参与核对（D0 全为 0？）');
  } finally {
    await h.close();
  }
});

test('第 2 条：一次 1440 分钟、四次 360 分钟、100+1340 三种切法，需要状态逐位相同（卷二十一:293 整拍；卷二十:505 切步）', async () => {
  const runs = {};
  const plans = { oneShot: [DAY], fourTicks: [360, 360, 360, 360], unaligned: [100, 1340] };
  for (const [name, parts] of Object.entries(plans)) {
    const h = await bootOpened(newRoot());
    try {
      for (const p of parts) await waitMinutes(h.base, p);
      const pkg = await snapshot(h.base, 1);
      const rows = severitiesAt(pkg).map((r) => ({ pid: r.pid, need: r.need, list: r.list.map((x) => x.raw) }));
      runs[name] = canon(rows);
    } finally {
      await h.close();
    }
  }
  assert.equal(runs.fourTicks, runs.oneShot, '四次各推 360 分钟的需要状态应与一次推进 1440 分钟逐字节相同');
  assert.equal(runs.unaligned, runs.oneShot, '100+1340 切法的需要状态应与一次推进 1440 分钟逐字节相同');
});
