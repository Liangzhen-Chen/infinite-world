// FIX-0C 开局性能单测（写码方自补，不作验收依据）：真实开局三步（index.mjs#init → 开局菜单视图 → act_choose_origin）合计 < 2.5 s，
// 全程走真宿主路由（同 tests/e2e/vertical-slice-smoke.test.mjs 的 startHost / view / act），不裁世界、不跳步骤；各步耗时打进测试诊断，云上报告可读。
// 另核持有边索引：写边时增量续存的索引与整表重建的逐条相同（索引是可重建派生层，不进 saveDigest）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { Session } from 'node:inspector/promises';
import * as plugin from '../../server-plugin/index.mjs';
import { startHost, view, act } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { invalidateTop } from '../../server-plugin/kernel/memo.mjs';
import { GRAMMAR_TOKENS } from '../../server-plugin/kernel/handles.mjs';
import { holdingsOfKind, KIND_FAMILY } from '../../server-plugin/rules/social/holdings.mjs';

// 预算（卡文目标）：三步合计毫秒。
const BUDGET_MS = 2500;

test('FIX-0C：真实开局三步合计 < 2.5 s；持有边增量索引与整表重建一致', async (t) => {
  const root = testTempRoot('fix0c-perf-');
  let h = null;
  t.after(async () => { if (h) await h.close(); removeTempRoot(root); });

  const t0 = performance.now();
  h = await startHost({ plugin, saveRoot: root });
  const t1 = performance.now();
  const v = await view(h.base);
  const t2 = performance.now();
  assert.equal(v.json?.result, 'ok', `开局菜单视图未 ok：${v.text}`);
  assert.ok((v.json.menu ?? []).some((m) => m.act === 'act_choose_origin' && !m.blocked), '开局菜单缺未受阻的 act_choose_origin');
  const r = await act(h.base, 'act_choose_origin', { species: 0, origin: 0, place: 0, lodge: 0 });
  const t3 = performance.now();
  assert.equal(r.json?.result, 'ok', `act_choose_origin 未 ok：${r.text}`);

  const steps = { init: t1 - t0, view: t2 - t1, chooseOrigin: t3 - t2, total: t3 - t0 };
  t.diagnostic(`FIX-0C 开局耗时(ms) ${JSON.stringify(Object.fromEntries(Object.entries(steps).map(([k, ms]) => [k, Math.round(ms)])))}`);
  assert.ok(steps.total < BUDGET_MS, `开局三步合计 ${Math.round(steps.total)} ms，超预算 ${BUDGET_MS} ms`);

  // 增量索引 vs 整表重建：先按种类读一遍（选来历后的增量续存结果），作废 holdings 缓存后再读一遍（整表重建），逐条相同。
  const { engine, state } = h.world;
  const kinds = Object.keys(Object(Object(engine.vocab.families[KIND_FAMILY]).entries)).sort();
  const snap = () => JSON.stringify(kinds.map((k) => [k, holdingsOfKind(engine, state, k)]));
  const incremental = snap();
  assert.ok(kinds.some((k) => holdingsOfKind(engine, state, k).length > 0), '开局后应至少有一条持有边（否则本核对无意义）');
  invalidateTop(state, engine.P.holdings(GRAMMAR_TOKENS.wildcard).segs[0]);
  assert.equal(snap(), incremental, '增量续存的持有边索引与整表重建不一致');
});

// 【临时诊断，压到预算后删】FIX-0C 第二轮：云上不许本机剖析，借 inspector 在测试进程里对开局三步各录一份 CPU 剖面，
// 打出自耗时与含子调用耗时前列（只列仓库内帧），供云上日志读热点。不做断言，不影响上面的计时（另起一局、计时之后跑）。
test('FIX-0C 临时诊断：开局三步 CPU 剖面热点（云上日志读）', async (t) => {
  const root = testTempRoot('fix0c-prof-');
  let h = null;
  const session = new Session();
  session.connect();
  t.after(async () => { if (h) await h.close(); removeTempRoot(root); session.disconnect(); });
  await session.post('Profiler.enable');
  await session.post('Profiler.setSamplingInterval', { interval: 200 });
  const profiled = async (name, fn) => {
    await session.post('Profiler.start');
    const t0 = performance.now();
    await fn();
    const ms = performance.now() - t0;
    const { profile } = await session.post('Profiler.stop');
    summarize(t, name, ms, profile);
  };
  await profiled('init', async () => { h = await startHost({ plugin, saveRoot: root }); });
  await profiled('view', async () => { await view(h.base); });
  await profiled('chooseOrigin', async () => { await act(h.base, 'act_choose_origin', { species: 0, origin: 0, place: 0, lodge: 0 }); });
});

/** 剖面汇总：按「函数 文件:行」聚合自耗时与含子调用耗时（每个样本的栈内同一帧只计一次），各取前 25。 */
function summarize(t, name, ms, profile) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const keyOf = (n) => {
    const f = n.callFrame;
    const at = f.url.indexOf('/server-plugin/');
    const file = at >= 0 ? f.url.slice(at + 1) : (f.url.includes('/tests/') ? f.url.slice(f.url.indexOf('/tests/') + 1) : (f.url || '(native)'));
    return `${f.functionName || '(anon)'} ${file}:${f.lineNumber + 1}`;
  };
  const dt = profile.timeDeltas || [];
  const self = new Map();
  const incl = new Map();
  profile.samples.forEach((id, i) => {
    const w = (dt[i + 1] ?? dt[i] ?? 0) / 1000;
    const leaf = byId.get(id);
    const k = keyOf(leaf);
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
  const top = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${Math.round(v)}ms ${k}`);
  t.diagnostic(`FIX-0C 剖面 ${name} 墙钟 ${Math.round(ms)}ms`);
  for (const line of top(self)) t.diagnostic(`FIX-0C 剖面 ${name} 自耗 ${line}`);
  for (const line of top(incl)) t.diagnostic(`FIX-0C 剖面 ${name} 含子 ${line}`);
}
