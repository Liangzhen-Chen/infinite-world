// S2-N1 黑盒验收 11：源码扫描（卷二十一:658 白名单、:662 机判 ①、:233 状态路径写者；派活卡头二.2、二.10 写死红线）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-n1。
// 只扫 server-plugin 的 .mjs，去掉注释后只看字符串字面量与标识符；不读写码分支。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from './support.mjs';

after(S.cleanup);

const PLUGIN = join(S.ROOT, 'server-plugin');
const files = S.walk(PLUGIN).map((f) => ({ path: f, rel: S.relPath(f), code: S.stripComments(readFileSync(f, 'utf8')) }));
const quoted = (/** @type {string} */ code) => [...code.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) => m[2]);

test('11a. 没有写死的需要行、状态行、族代号字面量（卷二十一:705–:708 的行 id 只在数据里）', () => {
  const bad = [];
  for (const f of files) {
    for (const s of quoted(f.code)) {
      if (/^(bneed_|status_|sfam_)/.test(s)) bad.push(`${f.rel}: '${s}'`);
    }
  }
  assert.deepEqual(bad, [], '代码字符串里不得出现 bneed_、status_、sfam_ 代号');
});

test('11b. 没有写死的物种代号字面量（派活卡头二.2：物种差异只在数据）', () => {
  const speciesIds = new Set(Object.keys(S.loadJson(join(S.ROOT, 'world/ontology/dimensions/species.json')).rows));
  const bad = [];
  for (const f of files) {
    for (const s of quoted(f.code)) if (speciesIds.has(s)) bad.push(`${f.rel}: '${s}'`);
  }
  assert.deepEqual(bad, [], '代码字符串里不得出现物种代号');
});

test('11c. need.mjs 对 healMult、worsenMult 的读次数为 0（卷二十一:662 机判 ①）', () => {
  const needFile = files.find((f) => f.rel === 'server-plugin/rules/status/need.mjs');
  assert.ok(needFile, 'need.mjs 应存在（卷二十一 R21-4.2 的亏空推进在此）');
  const hits = [...needFile.code.matchAll(/\b(healMult|worsenMult)\b/g)].length;
  assert.equal(hits, 0, 'need.mjs 不得读 healMult 或 worsenMult');
});

test('11d. 状态路径 statuses.* 只由 status.mjs 写：规则目录外不出现 statuses 路径字面量', () => {
  const bad = files
    .filter((f) => !f.rel.startsWith('server-plugin/rules/status/'))
    .filter((f) => quoted(f.code).some((s) => s === 'statuses' || s.startsWith('statuses.')))
    .map((f) => f.rel);
  assert.deepEqual(bad, [], '状态路径的写者只能是 status.mjs（卷二十一:233）');
});

test('11e. kernel/files.json 仍是 15 个文件（CLAUDE.md §2 L0 内核红线：内核只留无领域语义底座，文件上限 15）', () => {
  const list = S.loadJson(join(PLUGIN, 'kernel/files.json'));
  assert.equal(Array.isArray(list) ? list.length : -1, 15, 'L0 内核文件清单应为 15 个');
  assert.ok(existsSync(join(PLUGIN, 'kernel/files.json')));
});
