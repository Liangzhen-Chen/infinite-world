// S2-R1a 黑盒验收第 5 条：本卡新文件里没有 gait_ 字面量，也没有按物种代号分支（卷四 §4.6；原则二.1 派生优先、代号取自 world 数据）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-r1a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-r1a/出题.md。扫描对象为接口稿 §4.1 列出的新文件与改动文件（rules/body/load.mjs、rules/time_env/season.mjs）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import * as S from './support.mjs';

after(S.cleanup);

const NEW_FILES = ['server-plugin/rules/body/load.mjs', 'server-plugin/rules/time_env/season.mjs'];

test('5a. 本卡新文件存在（负重入口与日照入口各在其域目录内），不是把式子塞进别处', () => {
  for (const rel of NEW_FILES) {
    assert.ok(statSync(join(S.ROOT, rel)).isFile(), `本卡新文件应存在：${rel}`);
  }
});

test('5b. 本卡新文件的字符串字面量不含 gait_ 前缀代号（步态代号取自 world 词表，不写死）', () => {
  for (const rel of NEW_FILES) {
    const code = S.stripComments(S.loadText(rel));
    const hits = S.literalsOf(code).filter((lit) => lit.includes('gait_'));
    assert.deepEqual(hits, [], `${rel} 不得含 gait_ 字面量：${hits.join(', ')}`);
  }
});

test('5c. 本卡新文件的字符串字面量不含任何物种代号（按物种代号分支即违反；代号从 species.json 行推出）', () => {
  for (const rel of NEW_FILES) {
    const code = S.stripComments(S.loadText(rel));
    const hits = S.literalsOf(code).filter((lit) => S.SPECIES_IDS.includes(lit));
    assert.deepEqual(hits, [], `${rel} 不得按物种代号分支：${hits.join(', ')}`);
  }
});
