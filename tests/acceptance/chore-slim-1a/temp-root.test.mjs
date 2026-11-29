// SLIM-1A 黑盒验收 ⑤ 临时目录：本卡测试自建的临时根用 tests/accept/temp-root.mjs#testTempRoot 建、用完 removeTempRoot 删；
// 系统临时目录下不留本卡测试的目录。出题方：Claude Haiku 5.5（标识 haiku-orca-test-slim-1a）。
// 只统计本文件专用前缀 slim1a-temp5- 的条目：全卡测试并行跑时，别的文件的临时根不应被本用例误计。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const PREFIX = 'slim1a-temp5-';
const leftovers = () => readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX));

test('5a. testTempRoot 建的目录用完由 removeTempRoot 删除，删后路径不存在', () => {
  const root = testTempRoot(PREFIX);
  writeFileSync(join(root, 'probe.txt'), 'x');
  assert.equal(existsSync(root), true, '前提：临时根应已建立');
  removeTempRoot(root);
  assert.equal(existsSync(root), false, 'removeTempRoot 后临时根应被删除');
});

test('5b. 系统临时目录下不留本文件测试造的目录（前缀 slim1a-temp5- 的条目为零）', () => {
  // 建两个根、各用一次后删除，再看系统临时目录：不应残留任何本前缀条目。
  for (let i = 0; i < 2; i++) {
    const root = testTempRoot(PREFIX);
    writeFileSync(join(root, 'probe.txt'), String(i));
    removeTempRoot(root);
  }
  assert.deepEqual(leftovers(), [], '系统临时目录下不应残留本卡测试的临时目录');
});
