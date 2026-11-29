// SLIM-1B-C 黑盒验收 ⑤ 裁定表：docs/审查/现行有效裁定.json 仍含契约引用的全部 active 条目（引用号从
// world/ontology/contracts.json 的 rulingIds 机械读出，不写死；tools/accept/lib/contracts.mjs 的 V13 即按此校验），
// 且不含已作废的「每块先做门禁」条目。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-c。依据：卷十二:108（见 出题.md）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const rulingsDoc = JSON.parse(readFileSync(ROOT + 'docs/审查/现行有效裁定.json', 'utf8'));
const contracts = JSON.parse(readFileSync(ROOT + 'world/ontology/contracts.json', 'utf8'));

// 递归收集所有 rulingIds 数组里的裁定号。
function collectRulingIds(node, out = new Set()) {
  if (Array.isArray(node)) {
    for (const item of node) collectRulingIds(item, out);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === 'rulingIds' && Array.isArray(value)) {
        for (const id of value) if (typeof id === 'string') out.add(id);
      } else {
        collectRulingIds(value, out);
      }
    }
  }
  return out;
}

const referenced = [...collectRulingIds(contracts)];
const rulings = Array.isArray(rulingsDoc.rulings) ? rulingsDoc.rulings : [];
const byId = new Map(rulings.map((r) => [r.id, r]));

test('契约引用的裁定号至少有一个（读取口径有效）', () => {
  assert.ok(referenced.length > 0, '未从 contracts.json 读到任何 rulingIds');
});

test('契约引用的每个裁定号在裁定表中存在且为 active', () => {
  const bad = referenced.filter((id) => !byId.has(id) || byId.get(id).status !== 'active');
  assert.deepEqual(bad, [], `裁定表缺失或非 active：${bad.join('、')}`);
});

test('裁定表不含「每块先做门禁」条目（id、摘要、出处中都不出现）', () => {
  const hit = rulings.filter((r) => JSON.stringify(r).includes('每块先做门禁')).map((r) => r.id);
  assert.deepEqual(hit, [], `仍含作废条目：${hit.join('、')}`);
});
