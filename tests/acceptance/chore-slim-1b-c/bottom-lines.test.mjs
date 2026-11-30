// SLIM-1B-C 黑盒验收 ② 底线都在：合并后的 CLAUDE.md 必须保留卡文「必须保留的底线」每一条。
// 措辞可精简，故每条用关键词组判：每组至少命中一个写法即算该组在；一条底线的全部组都在才算过。
// B1 工作流换代（亮圳 2026-11-30 08:10 批准方案甲）：删已废除规矩的 4 条底线，API 复核改为干净会话复核；其余保留。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-c。依据：卷十二:108（见 出题.md）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const text = readFileSync(ROOT + 'CLAUDE.md', 'utf8');

// 每条底线一组关键词：外层数组的每一项是一组，组内任一写法命中即可。
const LINES = [
  { name: '北极星四句', groups: [['九省'], ['规则引擎'], ['不依赖 AI', '不依赖AI'], ['无穷想法', '接得住']] },
  { name: '不准硬编码红线', groups: [['硬编码', '写死'], ['特例']] },
  { name: 'L0 内核红线（kernel/ 不超过 15 文件）', groups: [['kernel'], ['15']] },
  { name: '确定性边界（saveDigest 拆分）', groups: [['saveDigest']] },
  { name: '写码与审查模型族不同', groups: [['模型族'], ['互异', '不同', '完全不同']] },
  { name: '判必须改须经干净会话复核与 CI 绿', groups: [['必须改'], ['干净会话复核'], ['CI']] },
  { name: '合入闸门：full 红当天修，不许跳过或调数值', groups: [['full'], ['当天', '当日'], ['跳过'], ['调数值', '调数']] },
  { name: '本机只看空闲内存，全量上云', groups: [['空闲内存', '内存'], ['云']] },
  { name: '审批闸门（删文件、充值、拓权、放宽硬规则；改门禁、加豁免、涨基线、降断言只许亮圳批）', groups: [['删除仓库历史文件'], ['充值'], ['拓权'], ['放宽硬规则', '放宽'], ['门禁'], ['豁免'], ['基线'], ['断言'], ['亮圳']] },
  { name: '花费记账', groups: [['记账']] },
  { name: '安全与原创（secrets.json、《再生勇士》、未成年）', groups: [['secrets.json'], ['再生勇士'], ['未成年']] },
  { name: '亮圳三个担心（静态检查、E2E、护栏）', groups: [['静态检查'], ['搬文件'], ['E2E', '端到端'], ['调数值'], ['护栏']] },
  { name: '启动只读（产品原则、CLAUDE.md、状态快照）', groups: [['docs/产品原则.md'], ['CLAUDE.md', '本文件'], ['状态快照']] },
  { name: '六份单一真相源的指针（裁定表、契约与入口登记、现行设计目录）', groups: [['现行有效裁定', '裁定'], ['contracts', '契约'], ['entry-registry', '入口登记'], ['统一底层设计', '世界设计']] },
  { name: 'archive/ 物理隔离', groups: [['archive/']] },
  { name: '找李白的方式与三类报告（合入、卡住、花费或审批闸门）', groups: [['李白'], ['合入'], ['卡住'], ['花费', '审批']] },
];

for (const line of LINES) {
  test(`底线在 CLAUDE.md：${line.name}`, () => {
    const missing = line.groups.filter((alts) => !alts.some((alt) => text.includes(alt))).map((alts) => alts[0]);
    assert.deepEqual(missing, [], `缺少以下要点（每组任一写法即可）：${missing.join('、')}`);
  });
}
