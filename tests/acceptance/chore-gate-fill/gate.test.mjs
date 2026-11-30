// 验收：chore/gate-fill（门禁补齐）
// 出题方：Claude Haiku 5.5（API），照 docs/gemini/kickoff-1125.md:477（L-06 ⑤⑥）、:490（L-14）与 docs/gemini/daily/2026-11-25-audit.md:116–:120 单独写。
// 写码方的实现不在本分支可见；本文件只按卡文约定的导出名与形状调用，不 mock，不依赖仓库当前数字。
// 纯函数用内存数据调用；真实数据只读仓库文件。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../../../', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, ROOT), 'utf8');

// 导出名缺失时各用例单独报红，而不是整个文件加载失败。
// B1 工作流换代（亮圳 2026-11-30 08:10 批准方案甲）：tools/dispatch/ 已删，派前核对与派卡配置的用例随之删除；收据改为直接核它的定义处。
const D = await import(new URL('tools/accept/lib/receipt.mjs', ROOT).href);
const need = (name) => {
  assert.equal(typeof D[name], 'function', `tools/accept/lib/receipt.mjs 未导出函数 ${name}`);
  return D[name];
};

test('buildReceipt：字段齐全 → 返回对象含全部必填字段', () => {
  const buildReceipt = need('buildReceipt');
  const fields = {
    role: '写码',
    model: 'deepseek-flash',
    family: 'deepseek',
    endpoint: 'deepseek',
    startedAt: '2026-11-25T10:00:00.000Z',
    endedAt: '2026-11-25T10:05:00.000Z',
    exitCode: 0,
    totalCostUsd: 0.0123,
    promptSha256: 'a'.repeat(64),
    headBefore: 'b'.repeat(40),
    headAfter: 'c'.repeat(40),
  };
  const r = buildReceipt(fields);
  assert.equal(typeof r, 'object');
  for (const k of Object.keys(fields)) {
    assert.ok(k in r, `收据缺字段 ${k}`);
    assert.deepEqual(r[k], fields[k], `收据字段 ${k} 值不对`);
  }
});

test('buildReceipt：total_cost_usd 取不到时写 null，不抛错', () => {
  const buildReceipt = need('buildReceipt');
  const r = buildReceipt({
    role: '出题',
    model: 'claude-haiku-5-5',
    family: 'claude-haiku',
    endpoint: 'anthropic',
    startedAt: '2026-11-25T10:00:00.000Z',
    endedAt: '2026-11-25T10:01:00.000Z',
    exitCode: 0,
    totalCostUsd: null,
    promptSha256: 'd'.repeat(64),
    headBefore: 'e'.repeat(40),
    headAfter: 'f'.repeat(40),
  });
  assert.equal(r.totalCostUsd, null);
});

test('buildReceipt：缺任一必填字段即抛错', () => {
  const buildReceipt = need('buildReceipt');
  const full = () => ({
    role: '审卡',
    model: 'claude-opus-5-5',
    family: 'claude-opus',
    endpoint: 'anthropic',
    startedAt: '2026-11-25T10:00:00.000Z',
    endedAt: '2026-11-25T10:02:00.000Z',
    exitCode: 0,
    totalCostUsd: 0.2,
    promptSha256: '1'.repeat(64),
    headBefore: '2'.repeat(40),
    headAfter: '3'.repeat(40),
  });
  const required = ['role', 'model', 'family', 'endpoint', 'startedAt', 'endedAt', 'exitCode', 'promptSha256', 'headBefore', 'headAfter'];
  for (const k of required) {
    const f = full();
    delete f[k];
    assert.throws(() => buildReceipt(f), Error, `缺 ${k} 应抛错`);
  }
});

// SLIM-1B-C：原读「派活卡头规矩第五节」，该卡头已删；键值改由 tools/accept/card-rules.md 机读键行提供（出题.md 说明）。断言的九个键不变。
test('真实数据：tools/accept/card-rules.md 的交接文件必填键行列出九个键', () => {
  const doc = read('tools/accept/card-rules.md');
  const line = doc.split('\n').find((l) => l.includes('交接文件必填键：'));
  assert.ok(line, 'card-rules.md 应有「交接文件必填键：」行');
  for (const k of ['card', 'phase', 'updatedAt', 'branches', 'parties', 'ci', 'failCount', 'blocker', 'nextAction']) {
    assert.ok(line.includes(k), `「交接文件必填键」行缺 ${k}`);
  }
});

test('真实数据：派活卡头规矩不再含「门禁暂只核标识互异」', () => {
  assert.ok(!read('tools/accept/card-rules.md').includes('门禁暂只核标识互异'));
});
