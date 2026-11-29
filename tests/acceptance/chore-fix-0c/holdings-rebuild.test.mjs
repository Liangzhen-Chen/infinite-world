// 验收：chore/fix-0c 持有边索引可重建（卷十八 §2.6 持有边索引；卷二 :550 写者、:721 holdings.*.*）。
// 出题方：Claude Haiku 5.5（haiku-orca-test-fix-0c）。零 mock：真实 init、真 express 宿主、真菜单动作。
// 索引是 stateMemo 派生的可重建烘焙层（不进 saveDigest）。取证只经公开入口：
// 增量维护的那台宿主（A）一路写边；另一台宿主（B）读同一存档，state 经 replay 从零装配，索引从空重建。
// 两台的公开界面视图（view）与导出包 saveDigest 在读档后及再次写边之后都必须逐字相同。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as plugin from '../../../server-plugin/index.mjs';
import { startHost, view, act, saveAt, loadAt, exportAt, unpack } from '../../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const ORIGIN_SLOTS = { species: 0, origin: 0, place: 0, lodge: 0 };

test('持有边索引可重建：读档从零重建的公开视图与导出 saveDigest，与增量维护的逐字相同', async (t) => {
  const root = testTempRoot('fix0c-rebuild-');
  let a = null;
  let b = null;
  t.after(async () => {
    if (a) await a.close();
    if (b) await b.close();
    removeTempRoot(root);
  });

  a = await startHost({ plugin, saveRoot: root });
  const o = await act(a.base, 'act_choose_origin', ORIGIN_SLOTS);
  assert.equal(o.json?.result, 'ok', `act_choose_origin 未返回 ok：${o.text}`);
  const w1 = await act(a.base, 'act_wait', {}, { minutes: 30 });
  assert.equal(w1.json?.result, 'ok', `act_wait 30 未返回 ok：${w1.text}`);
  const s1 = await saveAt(a.base, 1);
  assert.equal(s1.json?.result, 'ok', `存槽 1 未 ok：${s1.text}`);

  const viewA1 = await view(a.base);
  assert.equal(viewA1.json?.result, 'ok', `宿主 A 视图未 ok：${viewA1.text}`);

  b = await startHost({ plugin, saveRoot: root });
  const l = await loadAt(b.base, 1);
  assert.equal(l.json?.result, 'ok', `读档槽 1 未 ok：${l.text}`);
  const viewB1 = await view(b.base);
  assert.equal(viewB1.json?.result, 'ok', `宿主 B 读档后视图未 ok：${viewB1.text}`);
  assert.deepEqual(viewB1.json, viewA1.json, '读档从零重建的索引视图应与增量维护时的视图逐字相同');

  // 读档后再写边（重建后的索引继续增量维护），两台仍须一致。
  const wA = await act(a.base, 'act_wait', {}, { minutes: 30 });
  const wB = await act(b.base, 'act_wait', {}, { minutes: 30 });
  assert.equal(wA.json?.result, 'ok', `宿主 A 再等 30 未 ok：${wA.text}`);
  assert.equal(wB.json?.result, 'ok', `宿主 B 再等 30 未 ok：${wB.text}`);
  const viewA2 = await view(a.base);
  const viewB2 = await view(b.base);
  assert.deepEqual(viewB2.json, viewA2.json, '重建后继续写边，两台视图应逐字相同');

  const sA2 = await saveAt(a.base, 2);
  const sB2 = await saveAt(b.base, 2);
  assert.equal(sA2.json?.result, 'ok', `宿主 A 存槽 2 未 ok：${sA2.text}`);
  assert.equal(sB2.json?.result, 'ok', `宿主 B 存槽 2 未 ok：${sB2.text}`);
  const eA = await exportAt(a.base, 2);
  const eB = await exportAt(b.base, 2);
  assert.equal(eA.wireBody, 'bytes', `宿主 A 导出应为 bytes：${eA.text}`);
  assert.equal(eB.wireBody, 'bytes', `宿主 B 导出应为 bytes：${eB.text}`);
  const mA = unpack(eA.buf).manifest;
  const mB = unpack(eB.buf).manifest;
  assert.equal(mB.clockMinute, mA.clockMinute, '导出清单时钟应相同');
  assert.equal(mB.saveDigest, mA.saveDigest, '导出清单 saveDigest 应相同（索引不进摘要，重建后一致）');
});
