// S2-M1a（估值与价格路由）黑盒验收，第 5 条：扫描。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-m1a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-m1a/出题.md。
// 只扫"相对卡基线新增"的 .mjs（基线提交 c4ce35c4c 固定），内容一律从固定提交（HEAD）读出，不读工作区。
// 扫的是规则层：rules/economy、rules/item 里不许出现物品 id、材料 id、用途代号（puse_*）字面量，也不许有价格常量。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as S from './support.mjs';

const BASE = 'c4ce35c4c';
const DIRS = ['server-plugin/rules/economy', 'server-plugin/rules/item'];
const git = (args) => execFileSync('git', args, { cwd: S.ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });

const addedFiles = () => git(['diff', '--name-only', '--diff-filter=A', BASE, 'HEAD', '--', ...DIRS])
  .split('\n').map((s) => s.trim()).filter((f) => f.endsWith('.mjs'));

test('5. 扫描：rules/economy、rules/item 新增文件无物品、材料、用途代号字面量，无价格常量', () => {
  const ids = [...Object.keys(S.ITEM_ROWS), ...Object.keys(S.MATERIAL_ROWS)];
  // 用途行代号形如 puse_*；与词表族名相同的字符串（_vocab 的 puse_frame、puse_basis 等字段族）不算代号。
  const FAMILY = new Set(Object.keys(S.VOCAB));
  const priceConst = /\b\w*(price|Price|PRICE)\w*\s*=\s*[0-9]/;
  const violations = [];
  for (const file of addedFiles()) {
    const src = git(['show', `HEAD:${file}`]);
    for (const id of ids) {
      if (src.includes(`'${id}'`) || src.includes(`"${id}"`) || src.includes(`\`${id}\``)) violations.push(`${file}：含物品/材料字面量 ${id}`);
    }
    for (const m of src.matchAll(/['"`](puse_[a-z0-9_]+)['"`]/g)) {
      if (!FAMILY.has(m[1])) violations.push(`${file}：含用途代号字面量 ${m[1]}`);
    }
    if (priceConst.test(src)) violations.push(`${file}：含价格常量赋值`);
  }
  assert.deepEqual(violations, [], '新增规则文件里不许出现物品、材料、用途代号字面量与价格常量');
});
