// 验收：chore/fix-0c 行为不变（卷二十七 :542 存档摘要；一次性对比：改前读固定提交 e306d5d61，不读环境变量）。
// 出题方：Claude Haiku 5.5（haiku-orca-test-fix-0c）。零 mock。
// 改前副本：git archive 固定提交 e306d5d61 的 server-plugin 与 world 到临时根，tar 解开后从副本的 index.mjs#init 跑同一开局；改后副本同法取固定提交 ff64d1769。
// 同一脚本同一步骤，两边导出包断言：
//   ① 清单时钟 clockMinute 相同；
//   ② 清单 shardDigests 中除 doc_data 外的全部状态分片（doc_state 各片）片名与片文本逐字相同；
//   ③ doc_data（规则与登记表的世界数据副本）逐项比对：数组按元素多重集比较（不按下标，避免登记新增项引起整段错位），
//      标量与对象键逐一比较。只允许「本卡写码 diff 推出的登记差异」：新增或删除的数组元素，且其内的文件路径（# 之前）
//      属于 git diff e306d5d61 ff64d1769 改到的源文件（按 server-plugin 相对路径对齐 owners 登记）。
//      任何其它差异项（标量改动、无关文件的条目、清单外的登记）即红。
//      本卡当前应只出现 owners.exports 的两项新增：kernel/dimensions.mjs#dimOrNull、rules/gen/worldgen-writeback.mjs#placeOpen。
//   saveDigest、dataPacksDigest、engineRulesDigest 仍不断言（它们随 doc_data 与源码清单变化，由 ③ 的逐项比对覆盖数据面）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHost, view, act, saveAt, exportAt, unpack } from '../../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const BASE_COMMIT = 'e306d5d61';
// 改后侧钉到 FIX-0C 合入提交（不读 HEAD，以免之后改世界数据的卡使本一次性对比变红）。
const AFTER_COMMIT = 'ff64d1769';
const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const ORIGIN_SLOTS = { species: 0, origin: 0, place: 0, lodge: 0 };
const DATA_SHARD = 'doc_data';

// 把固定提交的 server-plugin 与 world 解到 root/<name> 下，返回其 index.mjs 的 file URL。
function pluginUrlAt(root, name, commit) {
  const tar = join(root, `${name}.tar`);
  const dir = join(root, name);
  mkdirSync(dir);
  execFileSync('git', ['archive', '-o', tar, commit, 'server-plugin', 'world'], { cwd: REPO });
  // 相对路径并 cwd=root：Windows 上绝对路径里的盘符会被 GNU tar 当成主机名。
  execFileSync('tar', ['-xf', `${name}.tar`, '-C', name], { cwd: root });
  return pathToFileURL(join(dir, 'server-plugin', 'index.mjs')).href;
}

// 本卡改到的源文件集合（git diff e306d5d61 ff64d1769），同时给出 server-plugin 相对路径，便于与 owners 登记的写法对齐。
function changedFileSet() {
  const names = execFileSync('git', ['diff', '--name-only', BASE_COMMIT, AFTER_COMMIT], { cwd: REPO, encoding: 'utf8' })
    .split('\n').map((s) => s.trim()).filter(Boolean);
  const set = new Set();
  for (const n of names) {
    set.add(n);
    if (n.startsWith('server-plugin/')) set.add(n.slice('server-plugin/'.length));
  }
  return set;
}

// 键序规范化，使同一内容的两份 JSON 文本得到同一串。
const canon = (x) => {
  if (Array.isArray(x)) return `[${x.map(canon).join(',')}]`;
  if (x && typeof x === 'object') return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`).join(',')}}`;
  return JSON.stringify(x);
};

// doc_data 逐项差异：{path, kind: '+' | '-' | '~', item}。数组按元素多重集，对象按键，标量直接比。
function dataDiff(a, b, path = '', out = []) {
  if (canon(a) === canon(b)) return out;
  if (Array.isArray(a) && Array.isArray(b)) {
    const ca = new Map();
    const cb = new Map();
    for (const v of a) ca.set(canon(v), (ca.get(canon(v)) || 0) + 1);
    for (const v of b) cb.set(canon(v), (cb.get(canon(v)) || 0) + 1);
    for (const v of a) {
      const k = canon(v);
      if ((cb.get(k) || 0) < (ca.get(k) || 0) && !out.some((d) => d.path === path && d.kind === '-' && d.key === k)) {
        out.push({ path, kind: '-', item: v, key: k });
      }
    }
    for (const v of b) {
      const k = canon(v);
      if ((ca.get(k) || 0) < (cb.get(k) || 0) && !out.some((d) => d.path === path && d.kind === '+' && d.key === k)) {
        out.push({ path, kind: '+', item: v, key: k });
      }
    }
    return out;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) dataDiff(a[k], b[k], `${path}.${k}`, out);
    return out;
  }
  out.push({ path, kind: '~', item: [a, b] });
  return out;
}

// 同一开局脚本：视图 → 选来历 → 等 30 分 → 存槽 1 → 导出。返回清单时钟、片名、状态分片原文与 doc_data 原文。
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
    const stateShards = {};
    for (const [name, digest] of Object.entries(manifest.shardDigests)) {
      if (name === DATA_SHARD) continue;
      assert.ok(typeof pkg.shards[digest] === 'string', `导出包缺状态分片 ${name} 的片文本`);
      stateShards[name] = pkg.shards[digest];
    }
    const dataDigest = manifest.shardDigests[DATA_SHARD];
    assert.ok(typeof pkg.shards[dataDigest] === 'string', '导出包缺 doc_data 片文本');
    return {
      clockMinute: manifest.clockMinute,
      shardNames: Object.keys(manifest.shardDigests).sort(),
      stateShards,
      docData: JSON.parse(pkg.shards[dataDigest]),
    };
  } finally {
    await h.close();
  }
}

test('行为不变：同一开局在本卡前后权威状态分片逐字相同，doc_data 只允许本卡登记差异（改前 = e306d5d61，改后 = ff64d1769）', async (t) => {
  const root = testTempRoot('fix0c-behave-');
  const oldSaves = testTempRoot('fix0c-behave-old-');
  const newSaves = testTempRoot('fix0c-behave-new-');
  t.after(() => { removeTempRoot(root); removeTempRoot(oldSaves); removeTempRoot(newSaves); });
  const oldPlugin = await import(pluginUrlAt(root, 'base', BASE_COMMIT));
  const before = await openingFingerprint(oldPlugin, oldSaves);
  const newPlugin = await import(pluginUrlAt(root, 'after', AFTER_COMMIT));
  const after = await openingFingerprint(newPlugin, newSaves);

  assert.equal(after.clockMinute, before.clockMinute, '清单时钟应与改前相同');
  assert.deepEqual(after.shardNames, before.shardNames, '导出包的片名集合应与改前相同');
  assert.deepEqual(Object.keys(after.stateShards), Object.keys(before.stateShards), '状态分片名应与改前相同');
  for (const name of Object.keys(before.stateShards)) {
    assert.equal(after.stateShards[name], before.stateShards[name], `状态分片 ${name} 应与改前 e306d5d61 逐字相同`);
  }

  const changed = changedFileSet();
  const diffs = dataDiff(before.docData, after.docData);
  const bad = diffs.filter((d) => {
    if (d.kind === '~') return true;
    if (!d.path.startsWith('.owners.')) return true;
    // 条目内每个指向源文件的字串（含 .mjs）的文件部分（# 之前）都须属于本卡改动；至少要有一个。
    const strs = [...canon(d.item).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
    const files = strs.filter((s) => s.includes('.mjs')).map((s) => s.split('#')[0]);
    return files.length === 0 || !files.every((f) => changed.has(f));
  });
  assert.deepEqual(
    bad.map((d) => `${d.path} ${d.kind} ${canon(d.item).slice(0, 200)}`),
    [],
    'doc_data 出现了本卡写码 diff 推不出的差异项（只允许 owners 登记中、文件属于本卡改动的新增或删除条目）',
  );
});
