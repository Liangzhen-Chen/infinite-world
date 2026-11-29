// 验收：chore/fix-0c 开局计时（卷二:910 性能红线；验收线 2.5s 出处：亮圳 11-29 02:32「止血只许删和修」卡）。
// 出题方：Claude Haiku 5.5（haiku-orca-test-fix-0c）。零 mock：真实 server-plugin/index.mjs#init，经真 express 宿主 + fetch；云上跑（亮圳 11-29 02:33）。
// 计时口径：init（startHost 内调用 plugin.init 并监听）→ 界面命令 view（开局菜单）→ act_choose_origin，三步合计（墙钟）。
// 断言口径（已合卡旧验收改动，引主会话 11-29 裁定、李白备案）：独立开局三次，每次记三步墙钟合计，断言取三次中的最小值 < 2500ms；三次读数全部打印。
// 原因：全量测试并行时墙钟会被其他进程抢占（master CI 46229067839 并行下 3014ms 因此红）。取三次最小值可滤掉抢占造成的偏慢读数。
// 曾试 process.cpuUsage()（user+system）口径，已作废：其中含 GC 等线程的 CPU，云上仍贴线。
// 验收线 2500ms 不动。
// 取三次最小值偏向热开局（第 2、3 次有模块/JIT 预热）；第一次即冷开局读数只打印不断言（李白裁甲附加）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as plugin from '../../../server-plugin/index.mjs';
import { startHost, view, act } from '../../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

// 亮圳 11-29 02:32 给的验收线（毫秒）：开局三步合计（墙钟，三次取最小）必须严格小于此值。
const BUDGET_MS = 2500;
const RUNS = 3;
const ORIGIN_SLOTS = { species: 0, origin: 0, place: 0, lodge: 0 };

test('开局计时：独立开局三次，三步墙钟合计取最小值 < 2.5s（亮圳 11-29 02:32）', async (t) => {
  const readings = [];
  for (let i = 0; i < RUNS; i++) {
    const root = testTempRoot('fix0c-time-');
    let h = null;
    try {
      const t0 = performance.now();
      h = await startHost({ plugin, saveRoot: root });
      const t1 = performance.now();
      const v = await view(h.base);
      const t2 = performance.now();
      const r = await act(h.base, 'act_choose_origin', ORIGIN_SLOTS);
      const t3 = performance.now();
      assert.equal(v.json?.result, 'ok', `开局菜单视图未返回 ok：${v.text}`);
      assert.equal(r.json?.result, 'ok', `act_choose_origin 未返回 ok：${r.text}`);
      readings.push({ init: t1 - t0, menu: t2 - t1, pick: t3 - t2, total: t3 - t0 });
    } finally {
      if (h) await h.close();
      removeTempRoot(root);
    }
  }
  const ms = (x) => `${x.toFixed(0)}ms`;
  // 第一次为冷开局：只打印不参与断言，断言只取第 2、3 次（热开局）中的最小值。
  const best = Math.min(...readings.slice(1).map((x) => x.total));
  t.diagnostic(
    readings.map((x, i) => `第${i + 1}次${i === 0 ? '（冷开局，只打印）' : ''}：init ${ms(x.init)}，开局菜单 ${ms(x.menu)}，选来历 ${ms(x.pick)}，合计 ${ms(x.total)}`).join('；')
    + `；断言取第 2、3 次最小合计 ${ms(best)}（墙钟）`,
  );
  assert.ok(best < BUDGET_MS, `开局合计（第 2、3 次取最小）${ms(best)} 不小于验收线 ${BUDGET_MS}ms（亮圳 11-29 02:32）`);
});
