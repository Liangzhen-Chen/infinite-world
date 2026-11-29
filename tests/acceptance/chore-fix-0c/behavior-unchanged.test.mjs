// 验收：chore/fix-0c 行为不变（卷二十七 :542 存档摘要；一次性对比：改前读固定提交 e306d5d61，不读环境变量）。
// 出题方：Claude Haiku 5.5（haiku-orca-test-fix-0c）。零 mock。
// 改前副本：git archive 固定提交 e306d5d61 的 server-plugin 与 world 到临时根，tar 解开后从副本的 index.mjs#init 跑同一开局。
// 同一脚本同一步骤，两边导出包断言：
//   ① 清单时钟 clockMinute 相同；
//   ② 清单 shardDigests 中除 doc_data 外的全部状态分片（doc_state 各片：doc_holdings、doc_ledger 等）逐字相同（片名集合相同，片文本逐字相同）。
// doc_data 不断言：它是规则与登记表的世界数据副本（含 world/ontology/state-owners.json 的 exports 登记）。
// 本卡新增 kernel/dimensions.mjs 的 dimOrNull 登记会让 doc_data 与由它算的 dataPacksDigest、saveDigest 变化，这不是玩法行为变化
// （亮圳裁定，主会话 11-29：行为不变的本意是权威状态不变，卡文「saveDigest 逐字相同」写得过严）。
// 因此 saveDigest 与 dataPacksDigest、engineRulesDigest 三个字段不作断言；断言范围不放松到状态分片以外。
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
// 数据分片的片名（清单 shardDigests 的键）；它不属于权威状态，见文件头说明。
const DATA_SHARD = 'doc_data';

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

// 同一开局脚本：视图 → 选来历 → 等 30 分 → 存槽 1 → 导出。返回清单时钟、各片摘要与各状态分片的原文。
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
    const pkg = unpack(e.buf);
    const { manifest } = pkg;
    assert.ok(manifest.shardDigests && typeof manifest.shardDigests === 'object', '导出清单缺 shardDigests');
    // 状态分片：片名 → 片文本（shards 以片摘要为键）；数据分片不收。
    const stateShards = {};
    for (const [name, digest] of Object.entries(manifest.shardDigests)) {
      if (name === DATA_SHARD) continue;
      assert.ok(typeof pkg.shards[digest] === 'string', `导出包缺状态分片 ${name} 的片文本`);
      stateShards[name] = pkg.shards[digest];
    }
    return { clockMinute: manifest.clockMinute, shardNames: Object.keys(manifest.shardDigests).sort(), stateShards };
  } finally {
    await h.close();
  }
}

test('行为不变：同一开局在本卡前后权威状态分片逐字相同（改前 = e306d5d61；doc_data 不断言）', async (t) => {
  const root = testTempRoot('fix0c-behave-');
  const oldSaves = testTempRoot('fix0c-behave-old-');
  const newSaves = testTempRoot('fix0c-behave-new-');
  t.after(() => { removeTempRoot(root); removeTempRoot(oldSaves); removeTempRoot(newSaves); });
  const oldPlugin = await import(oldPluginUrl(root));
  const before = await openingFingerprint(oldPlugin, oldSaves);
  const after = await openingFingerprint(livePlugin, newSaves);
  assert.equal(after.clockMinute, before.clockMinute, '清单时钟应与改前相同');
  assert.deepEqual(after.shardNames, before.shardNames, '导出包的片名集合应与改前相同');
  assert.deepEqual(Object.keys(after.stateShards), Object.keys(before.stateShards), '状态分片名应与改前相同');
  for (const name of Object.keys(before.stateShards)) {
    assert.equal(after.stateShards[name], before.stateShards[name], `状态分片 ${name} 应与改前 e306d5d61 逐字相同`);
  }
});
