// S2-K1a 黑盒验收：代码扫描（卷十四:520–529 旁路禁令 B-1、B-4、B-9）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-k1a。
// 扫描前先去掉注释；B-1、B-4 连字符串一起看，B-9 连字符串内容一起去掉。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { join, relative, sep } from 'node:path';
import * as S from './support.mjs';

after(S.cleanup);

const PLUGIN = join(S.ROOT, 'server-plugin');
const SKILL_DIR = join(PLUGIN, 'rules', 'skill');
const rel = (p) => relative(S.ROOT, p).split(sep).join('/');

test('7a. B-1 不得出现技能 id 字面量：server-plugin 的 .mjs 中，每个技能代号（取自技能行）都不作为字面量出现', () => {
  const ids = Object.keys(S.skillRows());
  assert.ok(ids.length > 0, '前提：技能表应有行');
  const files = S.mjsFilesUnder(PLUGIN);
  for (const f of files) {
    const code = S.codeOnly(S.readText(f), true);
    for (const id of ids) {
      const re = new RegExp(`(?<![A-Za-z0-9_])${S.escapeRe(id)}(?![A-Za-z0-9_])`);
      assert.ok(!re.test(code), `${rel(f)} 含技能 id 字面量 ${id}`);
    }
  }
});

test('7b. B-4 只有 skill.mjs 能读写 skills.*：rules/skill/skill.mjs 以外，.mjs 中不出现 skills. 路径字面量', () => {
  const skillFile = join(SKILL_DIR, 'skill.mjs');
  const hits = [];
  for (const f of S.mjsFilesUnder(PLUGIN)) {
    if (f === skillFile) continue;
    const code = S.codeOnly(S.readText(f), true);
    if (/['"`]skills\.|skills\.\$\{/.test(code)) hits.push(rel(f));
  }
  assert.deepEqual(hits, [], 'skill.mjs 以外不得读写 skills.* 路径');
});

test('7c. B-9 规则路径只许 0、1、−1：rules/skill 下的 .mjs（去掉注释与字符串内容后）数字字面量只能是 0 或 1', () => {
  const bad = [];
  for (const f of S.mjsFilesUnder(SKILL_DIR)) {
    const code = S.codeOnly(S.readText(f), false);
    for (const m of code.matchAll(/(?<![\w.$])\d+(?:\.\d+)?(?:e[+-]?\d+)?(?![\w.])/gi)) {
      if (m[0] !== '0' && m[0] !== '1') bad.push(`${rel(f)}: ${m[0]}`);
    }
  }
  assert.deepEqual(bad, [], '规则路径里数字字面量只许 0、1、−1（其余数值放数据表）');
});
