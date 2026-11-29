// ALIVE-1B 推进性能单测（写码方自补，不作验收依据）：真实 init 开局、选来历后，经真实推进入口 world.advance（advanceRequest → processInput）
// 推进整一日，墙钟 ≤ 200 ms（Gemini 计划第 2 步验收 2，亮圳 11-29 11:32 放行）。不裁世界、不跳人、不改 tickMinutes 等数值。
// 同一局连推 RUNS 日、取最小值断言（同 FIX-0C 计时单测：抵消抢占尖峰，不放宽验收线），各日读数与在世需要主体数全打印。
// 另起一局录一份推进一日的 CPU 剖面，打出仓库内帧的自耗与含子前列，供云上日志读热点（本机不许剖析）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { Session } from 'node:inspector/promises';
import express from 'express';
import * as plugin from '../../server-plugin/index.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { needSubjects } from '../../server-plugin/rules/status/need.mjs';
import { terminated } from '../../server-plugin/rules/body/action-capacity.mjs';
import { minutesPerDay } from '../../server-plugin/rules/time_env/calendar.mjs';

const BUDGET_MS = 200;
const RUNS = 3;

/** 真实入口开一局并选来历。 @param {string} root */
async function opened(root) {
  const g = await plugin.init(express.Router(), { saveRoot: root });
  const r = await g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return g;
}
const living = (g) => needSubjects(g.engine, g.state).filter((id) => !terminated(g.engine, g.state, id).ok).length;

test('ALIVE-1B：开局后推进一日墙钟 ≤ 200 ms（连推 3 日取最小）', async (t) => {
  const root = testTempRoot('alive1b-perf-');
  t.after(() => removeTempRoot(root));
  const g = await opened(root);
  const day = minutesPerDay(g.engine);
  const n0 = living(g);
  assert.ok(n0 > 1, `开局后应有多名需要主体（实得 ${n0}）`);
  const ms = [];
  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    const r = g.advance(day);
    ms.push(performance.now() - t0);
    assert.equal(r.ok, true, JSON.stringify(r));
    t.diagnostic(`ALIVE-1B 推进第 ${i + 1} 日 ${Math.round(ms[i])} ms，在世需要主体 ${living(g)}（开局 ${n0}）`);
  }
  const best = Math.min(...ms);
  t.diagnostic(`ALIVE-1B 推进一日最小值 ${Math.round(best)} ms（验收线 ${BUDGET_MS} ms）`);
  assert.ok(best <= BUDGET_MS, `推进一日 ${RUNS} 次最小值 ${Math.round(best)} ms，超预算 ${BUDGET_MS} ms`);
});

// 剖面诊断：另起一局推进一日录 CPU 剖面。不断言，不影响上面的计时（计时之后另跑）。
test('ALIVE-1B 诊断：推进一日 CPU 剖面热点（云上日志读）', async (t) => {
  const root = testTempRoot('alive1b-prof-');
  const session = new Session();
  session.connect();
  t.after(() => { removeTempRoot(root); session.disconnect(); });
  const g = await opened(root);
  const day = minutesPerDay(g.engine);
  await session.post('Profiler.enable');
  await session.post('Profiler.setSamplingInterval', { interval: 200 });
  await session.post('Profiler.start');
  const t0 = performance.now();
  g.advance(day);
  const ms = performance.now() - t0;
  const { profile } = await session.post('Profiler.stop');
  summarize(t, ms, profile);
});

/** 剖面汇总：按「函数 文件:行」聚合自耗时与含子调用耗时（每个样本的栈内同一帧只计一次），各取前 30。 */
function summarize(t, ms, profile) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const keyOf = (n) => {
    const f = n.callFrame;
    const at = f.url.indexOf('/server-plugin/');
    const file = at >= 0 ? f.url.slice(at + 1) : (f.url || '(native)');
    return `${f.functionName || '(anon)'} ${file}:${f.lineNumber + 1}`;
  };
  const dt = profile.timeDeltas || [];
  const self = new Map();
  const incl = new Map();
  profile.samples.forEach((id, i) => {
    const w = (dt[i + 1] ?? dt[i] ?? 0) / 1000;
    const k = keyOf(byId.get(id));
    self.set(k, (self.get(k) || 0) + w);
    const seen = new Set();
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const n = byId.get(at);
      if (!n.callFrame.url.includes('/server-plugin/')) continue;
      const kk = keyOf(n);
      if (seen.has(kk)) continue;
      seen.add(kk);
      incl.set(kk, (incl.get(kk) || 0) + w);
    }
  });
  const top = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${Math.round(v)}ms ${k}`);
  t.diagnostic(`ALIVE-1B 剖面 推进一日 墙钟 ${Math.round(ms)}ms`);
  for (const line of top(self)) t.diagnostic(`ALIVE-1B 剖面 自耗 ${line}`);
  for (const line of top(incl)) t.diagnostic(`ALIVE-1B 剖面 含子 ${line}`);
}
