// 验收：卡 chore/s2-gov（S2-GOV 规矩一致性清理）：派活卡头压回 ≤50 行、第四节派卡须知、合并提交不免查。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-gov；未参与写码与审卡。
// 依据：CLAUDE.md:8（规矩只两处，派活卡头规矩 ≤50 行）；CLAUDE.md:28（取消合并提交免查）；CLAUDE.md:17（模型分工与选档，§3）；docs/PLAN.md:67（S2-GOV 范围）。
// 黑盒：只读工作区磁盘文件，不 import 实现模块。
// SLIM-1B-A 删去第四节派卡须知、合并提交免查、免查基线三条，理由见 docs/卡档案/chore-slim-1b-a/出题.md 说明第 3 条；首条（卡头行数与结构）保留。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const HEAD_DOC = 'docs/派活卡头规矩.md';
const lines = (text) => text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

// 依据：卷十二:545；补充：CLAUDE.md:8；测的是什么：派活卡头规矩.md 不超过 50 行、首行标题字样不变、不再含第五节、含一至四节；测试位置：tests/acceptance/chore-s2-gov/card-head.test.mjs:21
test('派活卡头规矩压回 ≤50 行，首行标题不变，不含第五节，含一至四节', () => {
  const text = read(HEAD_DOC);
  assert.ok(lines(text).length <= 50, `行数 ${lines(text).length} 超过 50`);
  assert.ok(lines(text)[0].startsWith('# 派活卡头硬规矩（'), '首行标题字样变了');
  assert.ok(!text.includes('## 五、'), '派活卡头规矩.md 仍含「## 五、」');
  for (const h of ['## 一、', '## 二、', '## 三、', '## 四、']) assert.ok(text.includes(h), `缺 ${h}`);
});
