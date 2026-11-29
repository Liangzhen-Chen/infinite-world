// SLIM-1B-A 黑盒验收 ③ CI 拦截一条不少：读 .github/workflows/ci.yml 文本（不跑工作流）。
// main job（分支保护必需检查名）仍含 npm ci、tsc（--noEmit --allowJs --checkJs）、pre_commit、e2e 冒烟与拔线；
// 不再含卡档案检查步与 test:all；另有一个 job 只在 push master 与 schedule 上跑全量 test:all。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-a。依据：卷十二:108、卷十二:163（见 出题.md）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const yml = read('.github/workflows/ci.yml');
const lines = yml.split('\n');

// jobs 段：两格缩进的键即 job 名，直到下一个顶格键为止。
function jobBlocks() {
  const at = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  const jobs = new Map();
  let cur = null;
  for (const l of lines.slice(at + 1)) {
    const m = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(l);
    if (m) { cur = m[1]; jobs.set(cur, []); continue; }
    if (/^\S/.test(l)) break;
    if (cur) jobs.get(cur).push(l);
  }
  return new Map([...jobs].map(([k, v]) => [k, v.join('\n')]));
}

// 顶格键的块（如 on:）。
function topBlock(key) {
  const at = lines.findIndex((l) => l === `${key}:`);
  if (at < 0) return '';
  const out = [];
  for (const l of lines.slice(at + 1)) {
    if (/^\S/.test(l)) break;
    out.push(l);
  }
  return out.join('\n');
}

// 去掉注释行，只看真正执行的内容。
const code = (text) => text.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');

const jobs = jobBlocks();
const main = jobs.get('main');
const mainCode = main === undefined ? '' : code(main);
const pkg = JSON.parse(read('package.json'));
const jsconfig = JSON.parse(read('jsconfig.json'));

test('3a 主 job main 存在（分支保护必需检查名不改）', () => {
  assert.ok(main !== undefined, 'ci.yml 应有名为 main 的 job');
});

test('3b main 仍装依赖：npm ci', () => {
  assert.match(mainCode, /\bnpm ci\b/);
});

test('3c main 仍跑 tsc：直接带 --noEmit --allowJs --checkJs，或经 npm run typecheck 跑到这组选项为 true 的配置', () => {
  const inline = /tsc[^\n]*--noEmit[^\n]*--allowJs[^\n]*--checkJs/.test(mainCode);
  const co = jsconfig.compilerOptions || {};
  const viaScript = /npm run typecheck/.test(mainCode)
    && /\btsc\b/.test(pkg.scripts.typecheck || '')
    && co.noEmit === true && co.allowJs === true && co.checkJs === true;
  assert.ok(inline || viaScript, 'main 应跑 tsc 且选项为 --noEmit --allowJs --checkJs');
});

test('3d main 仍跑 pre_commit 门禁', () => {
  assert.match(mainCode, /tools\/accept\/run\.mjs\s+pre_commit/);
});

test('3e main 仍跑 e2e 零 mock 冒烟与拔线门禁', () => {
  assert.ok(existsSync(join(ROOT, 'tests/e2e/vertical-slice-smoke.test.mjs')), '冒烟文件应存在');
  assert.ok(/npm run test:e2e|vertical-slice-smoke/.test(mainCode), 'main 应跑 e2e 冒烟');
  assert.match(mainCode, /e2e-wire-cut\.mjs/);
});

test('3f main 不再跑卡档案检查（不含 pre-push、check-push-archive、card-archive、卡档案 字样的执行步）', () => {
  assert.doesNotMatch(mainCode, /pre-push|check-push-archive|card-archive|卡档案/);
});

test('3g main 不再跑全量 test:all（全量移到另一个 job）', () => {
  assert.doesNotMatch(mainCode, /test:all/);
});

test('3h 另有一个非 main 的 job 跑 test:all，且只在 push master 或 schedule 上跑（不跑 pull_request）', () => {
  const fulls = [...jobs].filter(([name, text]) => name !== 'main' && /test:all/.test(code(text)));
  assert.ok(fulls.length >= 1, '应有一个非 main 的 job 跑 test:all');
  const ok = fulls.some(([, text]) => {
    const cond = /^\s+if:\s*(.+)$/m.exec(text);
    if (!cond) return false;
    const expr = cond[1];
    return (expr.includes('push') && expr.includes('schedule')) || /event_name\s*!=\s*'pull_request'/.test(expr);
  });
  assert.ok(ok, '跑 test:all 的 job 须有 if: 限定为 push 与 schedule（或排除 pull_request）');
});

test('3i ci.yml 的触发器：含 schedule 且 cron 非空，push 只针对 master', () => {
  const on = topBlock('on');
  assert.match(on, /^\s+schedule:/m, 'on: 应含 schedule');
  assert.match(on, /cron:\s*['"]?\S/, 'schedule 应有 cron');
  assert.match(on, /^\s+push:/m, 'on: 应含 push');
  assert.match(on, /master/, 'push 应限 master');
});
