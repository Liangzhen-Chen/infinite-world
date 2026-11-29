// SLIM-1A 黑盒验收 ② 死代码：server-plugin/systems.mjs 已删除（零生产消费者）。出题方：Claude Haiku 5.5（标识 haiku-orca-test-slim-1a）。
// 依据：卷二:535、卷二:585（见 出题.md）。只测文件是否存在；中文正则条目按主会话裁定作废（卷二:1256、:1261 允许 rxNamespaces 形状里写中文标注）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

test('2. server-plugin/systems.mjs 不存在', () => {
  assert.equal(existsSync(join(ROOT, 'server-plugin', 'systems.mjs')), false, 'server-plugin/systems.mjs 应已删除');
});
