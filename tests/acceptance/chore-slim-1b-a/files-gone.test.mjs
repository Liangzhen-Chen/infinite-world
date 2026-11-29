// SLIM-1B-A 黑盒验收 ① 文书审查机已删：五个文件不存在；tools/ 与 .githooks/ 下的代码不再引用它们。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-a。依据：卷十二:108、卷十二:163（见 出题.md）。
// 只读仓库文件判定，不跑子进程。被删模块的文件名写在下面的常量里；代码字符串若以它们作为路径段结尾，即视为仍引用。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

const DELETED = [
  'tools/accept/lib/card-archive.mjs',
  'tools/accept/check-push-archive.mjs',
  'tools/accept/pre-push.mjs',
  '.githooks/commit-msg',
  '.githooks/pre-push',
];

// 路径段形式的引用：以 / 或 \ 结尾的段名，可带 .mjs 后缀。
const REF = /[\\/](card-archive|check-push-archive|pre-push)(\.mjs)?$/;
// 字符串字面量（单引号、双引号、反引号；本仓库代码无跨行字面量）。
const LITERAL = /(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g;

function filesUnder(dir, keep) {
  const out = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...filesUnder(rel, keep));
    else if (keep(name)) out.push(rel);
  }
  return out;
}

test('1a 五个被删文件都不存在', () => {
  const still = DELETED.filter((p) => existsSync(join(ROOT, p)));
  assert.deepEqual(still, [], `以下文件应已删除：${still.join('、')}`);
});

test('1b tools/ 下的代码与 .githooks/ 下的文件，字符串里都不引用被删模块', () => {
  const codeInTools = filesUnder('tools', (n) => /\.(mjs|cjs|js)$/.test(n));
  const inHooks = filesUnder('.githooks', () => true);
  const violations = [];
  for (const rel of [...codeInTools, ...inHooks]) {
    const text = readFileSync(join(ROOT, rel), 'utf8');
    for (const m of text.matchAll(LITERAL)) {
      if (REF.test(m[2])) violations.push(`${rel}：「${m[2]}」`);
    }
  }
  assert.deepEqual(violations, [], `仍引用被删模块：\n${violations.join('\n')}`);
});
