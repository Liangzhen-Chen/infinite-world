// 验收：卡 chore/slim-1b-b（SLIM-1B-B 登记清理与 rx 命名空间结构化，黑盒验收）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-b；未参与写码与审卡，未看写码分支 chore/slim-1b-b。
// 依据：1a 卷十二:1114（封卷后勘误 1129b2：登记表只收有实现的条目，合入主干的登记表里不留 registered 行）；1b 卷十二:1583（勘误 1129b2 作废 S12-3；原判据见卷十二:601），卷二:3429（勘误 1129b1）。
// 黑盒：只读 tools/accept/items.json 与磁盘文件，不跑门禁、不跑子进程。不写死条目数或计数：只断言性质（无空壳、无 vol12.S12-3）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const rows = JSON.parse(readFileSync(join(ROOT, 'tools/accept/items.json'), 'utf8')).rows;

// 「有实现」= 状态为 implemented 或 in_core，或登记行带 impl 且该文件在磁盘上存在。
// 第二条是对「registered 且无实现」的字面核验：impl 指向不存在的文件即等于无实现（见 出题.md 说明）。
const hasImpl = (r) => (r.state === 'implemented' || r.state === 'in_core') || (typeof r.impl === 'string' && existsSync(join(ROOT, r.impl)));

test('1a 登记表无空壳：不再有 registered 且无实现的行', () => {
  assert.ok(Array.isArray(rows) && rows.length > 0, 'tools/accept/items.json 应含 rows 数组');
  const shells = rows.filter((r) => r.state === 'registered' && !hasImpl(r)).map((r) => `${r.itemKey}（impl=${r.impl ?? '无'}）`);
  assert.equal(shells.length, 0, `仍有 registered 且无实现的空壳行：${shells.slice(0, 20).join('，')}`);
});

test('1b 登记表不再有 vol12.S12-3 条目（按条目键与「卷＋编号」两路都查）', () => {
  const byKey = rows.filter((r) => r.itemKey === 'vol12.S12-3');
  const byNo = rows.filter((r) => r.volume === 'vol12' && r.localNo === 'S12-3');
  assert.equal(byKey.length, 0, 'items.json 仍含 itemKey 为 vol12.S12-3 的条目');
  assert.equal(byNo.length, 0, 'items.json 仍含卷 vol12、编号 S12-3 的条目');
});
