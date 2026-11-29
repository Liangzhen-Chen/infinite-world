// 验收：chore/fix-0c 开局计时（卷二:910 性能红线；验收线 2.5s 出处：亮圳 11-29 02:32「止血只许删和修」卡）。
// 出题方：Claude Haiku 5.5（haiku-orca-test-fix-0c）。零 mock：真实 server-plugin/index.mjs#init，经真 express 宿主 + fetch；云上跑（亮圳 11-29 02:33）。
// 计时口径：init（startHost 内调用 plugin.init 并监听）→ 界面命令 view（开局菜单）→ act_choose_origin，三步合计。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as plugin from '../../../server-plugin/index.mjs';
import { startHost, view, act } from '../../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

// 亮圳 11-29 02:32 给的验收线（毫秒）：开局三步合计必须严格小于此值。
const BUDGET_MS = 2500;
const ORIGIN_SLOTS = { species: 0, origin: 0, place: 0, lodge: 0 };

test('开局计时：init + 开局菜单视图 + act_choose_origin 合计 < 2.5s（亮圳 11-29 02:32）', async (t) => {
  const root = testTempRoot('fix0c-time-');
  let h = null;
  t.after(async () => { if (h) await h.close(); removeTempRoot(root); });

  const t0 = performance.now();
  h = await startHost({ plugin, saveRoot: root });
  const t1 = performance.now();
  const v = await view(h.base);
  const t2 = performance.now();
  const r = await act(h.base, 'act_choose_origin', ORIGIN_SLOTS);
  const t3 = performance.now();

  assert.equal(v.json?.result, 'ok', `开局菜单视图未返回 ok：${v.text}`);
  assert.equal(r.json?.result, 'ok', `act_choose_origin 未返回 ok：${r.text}`);
  const total = t3 - t0;
  t.diagnostic(`init ${(t1 - t0).toFixed(0)}ms；开局菜单 ${(t2 - t1).toFixed(0)}ms；选来历 ${(t3 - t2).toFixed(0)}ms；合计 ${total.toFixed(0)}ms`);
  assert.ok(total < BUDGET_MS, `开局合计 ${total.toFixed(0)}ms 不小于验收线 ${BUDGET_MS}ms（亮圳 11-29 02:32）`);
});
