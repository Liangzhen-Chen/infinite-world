// S2-A1 黑盒验收 第 11 条：新文件不写死种类与字面 id。依据 卷十:775 R10-9.3（规则层不知道一行是手写还是生成，不按来源分支）、AGENTS.md 红线「不准硬编码」。
// 出题方：Claude Haiku 5.5，标识 haiku-orca-test-a1。口径：只扫本卡新建的三个文件，注释先去掉再扫。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './support.mjs';

const NEW_FILES = [
  'server-plugin/rules/sim/sim-tiers.mjs',
  'server-plugin/rules/gen/materialize.mjs',
  'server-plugin/rules/gen/residents.mjs',
];
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');

for (const rel of NEW_FILES) {
  test(`11. 扫描 ${rel}：没有以字面 id 前缀写死的种类（npc_ loc_ org_ hk_ juris_ gstage_ simtier_），没有按来源分支`, () => {
    const path = join(ROOT, rel);
    assert.ok(existsSync(path), `${rel} 应存在`);
    const code = stripComments(readFileSync(path, 'utf8'));
    const lit = code.match(/(['"`])(npc_|loc_|org_|hk_|juris_|gstage_|simtier_)[^'"`]*\1/g) ?? [];
    assert.deepEqual(lit, [], `${rel} 不应含字面 id 前缀：${lit.join(' ')}`);
    const src = code.match(/generated|origin\s*[!=]==?\s*null/g) ?? [];
    assert.deepEqual(src, [], `${rel} 不应按来源（generated / 作者行）分支`);
  });
}
