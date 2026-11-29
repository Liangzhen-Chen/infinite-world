// chore/fix-0a 出题（FIX-0A 合入闸门可信）黑盒验收，写码方不得看。依据：卷十二:108（门禁是拦，不是报）。
// 测法：读 .github/workflows/ci.yml，按缩进解析 on: 段（workflow-lite.mjs）；不跑工作流，只断言触发语义。
// 目标：push 只在 master 触发；pull_request 照跑；ci-run/** 分支的推送不触发 CI。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseYamlLite, one, listValues, globMatch } from './workflow-lite.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const onBlock = () => one(parseYamlLite(readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')), 'on');

test('ci.yml 的 on: 段只有 push、pull_request、schedule 三个触发器（schedule 只给全量 job 用，SLIM-1B-A 改）', () => {
  const keys = onBlock().children.map((c) => c.key).sort();
  assert.deepEqual(keys, ['pull_request', 'push', 'schedule']);
});

test('ci.yml 的 push 只在 master 触发：branches 恰为 [master]，且不再使用 branches-ignore', () => {
  const push = one(onBlock(), 'push');
  assert.ok(push, 'on 下缺 push');
  assert.deepEqual(listValues(one(push, 'branches')), ['master']);
  assert.equal(one(push, 'branches-ignore'), undefined, 'branches-ignore 会让非 master 分支推送照样触发，须删');
});

test('ci.yml 的 push 过滤：master 推送触发，ci-run/** 与普通功能分支推送不触发', () => {
  const branches = listValues(one(one(onBlock(), 'push'), 'branches')) || [];
  const fires = (name) => branches.some((p) => globMatch(p, name));
  assert.equal(fires('master'), true, 'master 推送必须触发 CI');
  assert.equal(fires('ci-run/fix-0a-1'), false, 'ci-run/<卡>-<n> 推送不得触发 CI');
  assert.equal(fires('ci-run/x/y'), false, 'ci-run/ 下任意深度都不得触发 CI');
  assert.equal(fires('chore/fix-0a'), false, '功能分支推送不触发 CI（PR 另行触发）');
});

test('ci.yml 的 pull_request 照跑：键存在，且没有 branches-ignore/paths-ignore 挡掉 PR', () => {
  const pr = one(onBlock(), 'pull_request');
  assert.ok(pr, 'on 下缺 pull_request（PR 必须照跑 CI）');
  assert.equal(one(pr, 'branches-ignore'), undefined);
  assert.equal(one(pr, 'paths-ignore'), undefined);
});
