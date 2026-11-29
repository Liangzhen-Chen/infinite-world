// SLIM-1B-A 黑盒验收 ④ 状态快照仍认得已合卡：在 origin/master 历史上（临时 detached worktree）跑 tools/gen-status-snapshot.mjs 的 CLI，
// 输出到临时根，「已合」名单含 chore-slim-1a。只经 CLI 与产物文本判定。worktree 与临时根用完即删。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-a。依据：卷十二:108、卷十二:163（见 出题.md）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const git = (args, cwd = ROOT) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function masterRef() {
  for (const ref of ['origin/master', 'master']) {
    try { return git(['rev-parse', '--verify', '-q', `${ref}^{commit}`]); } catch { /* 试下一个 */ }
  }
  return null;
}

test('4. 在 master 历史上生成的状态快照，「已合」名单含 chore-slim-1a', () => {
  const sha = masterRef();
  assert.ok(sha, '前提：应能解析 origin/master 或 master');
  const root = testTempRoot('slim1b-snap-');
  const wt = join(root, 'master-wt');
  try {
    git(['worktree', 'add', '--detach', wt, sha]);
    const out = join(root, 'snapshot.md');
    execFileSync(process.execPath, ['tools/gen-status-snapshot.mjs', '--out', out], { cwd: wt, encoding: 'utf8' });
    const merged = readFileSync(out, 'utf8').split('\n').find((l) => l.startsWith('已合 '));
    assert.ok(merged, '快照应有「已合 N 张：…」行');
    assert.ok(merged.includes('chore-slim-1a'), `已合名单应含 chore-slim-1a，实际：${merged}`);
  } finally {
    try { git(['worktree', 'remove', '--force', wt]); } catch { /* 未建成则无需摘 */ }
    try { git(['worktree', 'prune']); } catch { /* 忽略 */ }
    removeTempRoot(root);
  }
});
