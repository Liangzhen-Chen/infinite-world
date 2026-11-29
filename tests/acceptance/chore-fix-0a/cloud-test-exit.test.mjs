// chore/fix-0a 出题（FIX-0A）黑盒验收，写码方不得看。依据：卷十二:108（门禁是拦，不是报）。
// 目标：cloud-test.yml 任一测试步失败时，末步以非 0 退出（不再恒 exit 0）；全部成功时以 0 退出。
// 测法：解析工作流，取末步 run 脚本；从末步 env 里机械读出「步骤 id → 环境变量名」的映射（来自 steps.<id>.outcome），
// 把各变量设成 success / failure 后在 bash 里真跑该脚本，核退出码。不跑 GitHub，不改工作流。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseYamlLite, one, stepField } from './workflow-lite.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CLOUD = join(ROOT, '.github/workflows/cloud-test.yml');

// 末步（report job 的最后一步）：脚本与 env（环境变量名 → 值）。
function lastStep() {
  const wf = parseYamlLite(readFileSync(CLOUD, 'utf8'));
  const steps = one(one(one(wf, 'jobs'), 'report'), 'steps').children;
  return steps[steps.length - 1];
}
// env 变量名 → 步骤 id（值形如 ${{ steps.<id>.outcome }}）。
function outcomeVars(step) {
  const envNode = stepField(step, 'env');
  const map = new Map();
  for (const v of envNode.children) {
    const m = /\$\{\{\s*steps\.([\w-]+)\.outcome\s*\}\}/.exec(v.value);
    if (m) map.set(v.key, m[1]);
  }
  return map;
}
// 在 bash 里跑末步脚本，给定各步 outcome，返回退出码。摘要文件放临时根，用完删。
function runFinal(outcomes) {
  const step = lastStep();
  const script = stepField(step, 'run').block;
  const dir = testTempRoot('fix0a-cloud-');
  try {
    const env = { ...process.env, GITHUB_STEP_SUMMARY: join(dir, 'summary.md') };
    for (const [name, value] of Object.entries(Object.fromEntries(stepField(step, 'env').children.map((v) => [v.key, v.value])))) {
      env[name] = value.includes('${{') ? 'fix0a-test-ref' : value;
    }
    for (const [name, id] of outcomeVars(step)) env[name] = outcomes[id] ?? 'success';
    const r = spawnSync('bash', ['-c', script], { cwd: ROOT, env, encoding: 'utf8' });
    assert.equal(r.error, undefined, `bash 启动失败：${r.error}`);
    return r.status;
  } finally {
    removeTempRoot(dir);
  }
}

test('cloud-test.yml 末步的 env 能读出全部测试步的 outcome（tsc、pre_commit、snapshot、test_all、e2e、wire_cut）', () => {
  const ids = [...outcomeVars(lastStep()).values()].sort();
  assert.deepEqual(ids, ['e2e', 'pre_commit', 'snapshot', 'test_all', 'tsc', 'wire_cut']);
});

test('cloud-test.yml 末步：全部测试步 success 时以 0 退出', () => {
  assert.equal(runFinal({}), 0);
});

test('cloud-test.yml 末步：任一测试步 failure，末步以非 0 退出（逐步验证，不再恒 exit 0）', () => {
  for (const id of [...outcomeVars(lastStep()).values()]) {
    const status = runFinal({ [id]: 'failure' });
    assert.notEqual(status, 0, `步骤 ${id} 失败时末步仍以 ${status} 退出`);
  }
});

test('cloud-test.yml 末步不含无条件 exit 0', () => {
  const script = stepField(lastStep(), 'run').block;
  const bare = script.split('\n').map((l) => l.trim()).filter((l) => /^exit\s+0$/.test(l));
  assert.deepEqual(bare, [], '末步脚本里不许有独立的 exit 0 行');
});
