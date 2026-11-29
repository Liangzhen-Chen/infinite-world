// 验收：chore/fix-0c 行为不变（卷二 saveDigest；一次性对比：改前读固定提交 e306d5d61，不读环境变量）。
// 出题方：Claude Haiku 5.5（haiku-orca-test-fix-0c）。零 mock。
// 改前副本：git archive 固定提交 e306d5d61 的 server-plugin 与 world 到临时根，tar 解开后从副本的 index.mjs#init 跑同一开局。
// 同一脚本同一步骤，两边导出包的 manifest.saveDigest 与 clockMinute 必须逐字相同。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as livePlugin from '../../../server-plugin/index.mjs';
import { startHost, view, act, saveAt, exportAt, unpack } from '../../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const BASE_COMMIT = 'e306d5d61';
const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const ORIGIN_SLOTS = { species: 0, origin: 0, place: 0, lodge: 0 };

// 把固定提交的 server-plugin 与 world 解到 root/base 下，返回其 index.mjs 的 file URL。
function oldPluginUrl(root) {
  const tar = join(root, 'base.tar');
  const dir = join(root, 'base');
  mkdirSync(dir);
  execFileSync('git', ['archive', '-o', tar, BASE_COMMIT, 'server-plugin', 'world'], { cwd: REPO });
  // 相对路径并 cwd=root：Windows 上绝对路径里的盘符会被 GNU tar 当成主机名。
  execFileSync('tar', ['-xf', 'base.tar', '-C', 'base'], { cwd: root });
  return pathToFileURL(join(dir, 'server-plugin', 'index.mjs')).href;
}

// 同一开局脚本：视图 → 选来历 → 等 30 分 → 存槽 1 → 导出，取清单的 saveDigest 与 clockMinute。
async function openingFingerprint(plugin, saveRoot) {
  const h = await startHost({ plugin, saveRoot });
  try {
    const v = await view(h.base);
    assert.equal(v.json?.result, 'ok', `开局菜单视图未返回 ok：${v.text}`);
    const o = await act(h.base, 'act_choose_origin', ORIGIN_SLOTS);
    assert.equal(o.json?.result, 'ok', `act_choose_origin 未返回 ok：${o.text}`);
    const w = await act(h.base, 'act_wait', {}, { minutes: 30 });
    assert.equal(w.json?.result, 'ok', `act_wait 30 未返回 ok：${w.text}`);
    const s = await saveAt(h.base, 1);
    assert.equal(s.json?.result, 'ok', `存槽 1 未 ok：${s.text}`);
    const e = await exportAt(h.base, 1);
    assert.equal(e.wireBody, 'bytes', '导出应返回 bytes');
    const { manifest } = unpack(e.buf);
    assert.equal(typeof manifest.saveDigest, 'string', '导出清单缺 saveDigest');
    return { saveDigest: manifest.saveDigest, clockMinute: manifest.clockMinute };
  } finally {
    await h.close();
  }
}

test('行为不变：同一开局在本卡前后 saveDigest 逐字相同（改前 = e306d5d61）', async (t) => {
  const root = testTempRoot('fix0c-behave-');
  const oldSaves = testTempRoot('fix0c-behave-old-');
  const newSaves = testTempRoot('fix0c-behave-new-');
  t.after(() => { removeTempRoot(root); removeTempRoot(oldSaves); removeTempRoot(newSaves); });
  const oldPlugin = await import(oldPluginUrl(root));
  const before = await openingFingerprint(oldPlugin, oldSaves);
  const after = await openingFingerprint(livePlugin, newSaves);
  assert.equal(after.clockMinute, before.clockMinute, '清单时钟应与改前相同');
  assert.equal(after.saveDigest, before.saveDigest, 'saveDigest 应与改前 e306d5d61 逐字相同');
});
