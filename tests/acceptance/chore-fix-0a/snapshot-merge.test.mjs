// chore/fix-0a 出题（FIX-0A 第 5 条，恢复）。依据：亮圳 11-29 02:00 拍板同意快照移出库；卷十二:108（门禁是拦，不是报）。
// 目标：docs/状态快照.generated.md 不入库（.gitignore 忽略、不被 git 跟踪），启动与 CI 本地生成；
// 两张卡分支各改各的档案后合并，不再产生该文件的冲突。
// 测法：隔离副本（tests/support/isolated-repo.mjs）里用真实 git 造两条分离头指针提交（不建分支），git merge --no-commit 核无未合并文件；
// 生成器在副本上跑，核退出 0 且生成文件。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';
import { writeUnderTempRoot } from '../../accept/temp-root.mjs';

const SNAP = 'docs/状态快照.generated.md';
const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const gitRc = (root, args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }).status;

// 在副本里写文件并提交（只 add 列出的路径，不跑钩子）；提交号返回。
function commit(root, files, subject) {
  const tmp = dirname(root);
  writeUnderTempRoot(tmp, 'hooks/.keep', '');
  for (const [rel, text] of Object.entries(files)) writeUnderTempRoot(tmp, `repo/${rel}`, text);
  git(root, ['add', '--', ...Object.keys(files)]);
  git(root, ['-c', `core.hooksPath=${join(tmp, 'hooks')}`, '-c', 'user.name=fix0a-test', '-c', 'user.email=fix0a-test@example.invalid', 'commit', '-q', '-m', subject]);
  return git(root, ['rev-parse', 'HEAD']).trim();
}

test('快照不被 git 跟踪，且 .gitignore 忽略它（移出库，亮圳 11-29 02:00 拍板）', () => {
  return withIsolatedRepo(async (root) => {
    assert.equal(git(root, ['ls-files', '--', SNAP]).trim(), '', `${SNAP} 不得被 git 跟踪`);
    assert.equal(gitRc(root, ['check-ignore', '-q', '--', SNAP]), 0, `${SNAP} 须被 .gitignore 忽略`);
  });
});

test('两张卡分支各改各自档案后合并，不产生快照冲突（合并无未合并文件，且快照不在合并范围内）', () => {
  return withIsolatedRepo(async (root) => {
    const base = git(root, ['rev-parse', 'HEAD']).trim();
    const a = commit(root, { 'docs/卡档案/card-a/派卡.md': '## 派卡人与模型\n甲\n' }, '卡A档案');
    git(root, ['checkout', '-q', '--detach', base]);
    const b = commit(root, { 'docs/卡档案/card-b/派卡.md': '## 派卡人与模型\n乙\n' }, '卡B档案');
    git(root, ['checkout', '-q', '--detach', a]);
    const merge = spawnSync('git', ['-c', 'user.name=fix0a-test', '-c', 'user.email=fix0a-test@example.invalid', 'merge', '--no-commit', '--no-ff', b], { cwd: root, encoding: 'utf8' });
    assert.equal(merge.status, 0, `两卡档案合并失败：${merge.stdout}${merge.stderr}`);
    assert.equal(git(root, ['diff', '--name-only', '--diff-filter=U']).trim(), '', '不得有未合并文件');
    assert.equal(git(root, ['diff', '--cached', '--name-only', '--', SNAP]).trim(), '', `${SNAP} 不得进入合并改动`);
    git(root, ['merge', '--abort']);
  });
});

test('干净检出上生成器能生成快照（启动与 CI 本地生成）', { timeout: 600000 }, () => {
  return withIsolatedRepo(async (root) => {
    const gen = spawnSync(process.execPath, [join(root, 'tools/gen-status-snapshot.mjs')], { cwd: root, encoding: 'utf8', timeout: 540000 });
    assert.equal(gen.status, 0, `生成器未过：${String(gen.stderr).slice(-300)}`);
    assert.ok(existsSync(join(root, SNAP)), '生成后应有快照文件');
  });
});
