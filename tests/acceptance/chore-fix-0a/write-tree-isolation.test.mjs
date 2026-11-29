// chore/fix-0a 出题（FIX-0A 第 3 条）黑盒验收，写码方不得看。依据：卷十二:163（提交关口）、卷十二:108（门禁是拦，不是报）。
// 目标：写码角色的提交，只要它的树里含本卡验收目录（卡档案目录名取分支名，前缀 tests/acceptance/ 从 card-rules 机读），即拒；
// 树里不含则放行；出题角色的提交含验收目录照常放行。
// 测法：在隔离仓库副本（tests/support/isolated-repo.mjs）里用真实 git 造提交（分离头指针，不建分支），
// 经公开入口 judgeCommit 判（规则从各提交自己的 tools/accept/card-rules.md 经 readRulesAt 读），文件列表与内容取自 git。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';
import { writeUnderTempRoot } from '../../accept/temp-root.mjs';
import { readRulesAt, judgeCommit } from '../../../tools/accept/lib/card-archive.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BRANCH = 'chore/fix-0a';
const CARD_DIR = 'chore-fix-0a';
const WRITE_ID = 'sonnet-orca-write-fix0a';
const TEST_ID = 'haiku-orca-test-fix0a';
const ARCHIVE = ['派卡.md', 'state.json'].map((f) => `docs/卡档案/${CARD_DIR}/${f}`);
const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const msg = (role, id, subject) => `${subject}\n\n卡分支：${BRANCH}\n角色：${role}\n标识：${id}`;

// 夹具基线：副本从 HEAD 起，HEAD 已含本卡验收目录（真实测试文件），须先删掉，否则「不含」用例的树里也有验收目录。
function dropAcceptance(root) {
  const tmp = dirname(root);
  writeUnderTempRoot(tmp, 'hooks/.keep', '');
  git(root, ['rm', '-r', '-q', '--', `tests/acceptance/${CARD_DIR}`]);
  git(root, ['-c', `core.hooksPath=${join(tmp, 'hooks')}`, '-c', 'user.name=fix0a-test', '-c', 'user.email=fix0a-test@example.invalid', 'commit', '-q', '--allow-empty', '-m', '夹具：去本卡验收目录']);
}

// 在副本里写文件（经临时根的登记写入口）并提交，只 add 本次列出的路径；返回提交号。
function commit(root, paths, subject, role, id) {
  const tmp = dirname(root);
  writeUnderTempRoot(tmp, 'hooks/.keep', '');
  for (const [rel, text] of Object.entries(paths)) writeUnderTempRoot(tmp, `repo/${rel}`, text);
  git(root, ['add', '--', ...Object.keys(paths)]);
  git(root, ['-c', `core.hooksPath=${join(tmp, 'hooks')}`, '-c', 'user.name=fix0a-test', '-c', 'user.email=fix0a-test@example.invalid', 'commit', '-q', '--allow-empty', '-m', role ? msg(role, id, subject) : subject]);
  return git(root, ['rev-parse', 'HEAD']).trim();
}

// 按门禁口径判一个提交（stage「提交」，即 commit-msg 阶段；档案与规矩都从该提交的树里读）。
function judge(root, sha) {
  const show = (spec) => git(root, ['show', spec]);
  const parsed = readRulesAt(sha, show);
  assert.equal(parsed.error, undefined, `规矩读取失败：${parsed.error}`);
  const files = git(root, ['diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha]).split('\n').filter(Boolean);
  const message = git(root, ['log', '-1', '--format=%B', sha]);
  const bare = (d) => d.replace(/\/+$/, '');
  const readFile = (dir, f) => { try { return show(`${sha}:${bare(dir)}/${f}`); } catch { return null; } };
  // 该提交自己的树（写码树隔离的判据读它，不读工作区）：list(目录) 返回目录下直接子项。
  const tree = { list: (d) => git(root, ['ls-tree', '--name-only', sha, '--', `${bare(d)}/`]).split('\n').filter(Boolean) };
  // 引用核实与三方核对的仓库入口（verifyRefs 用 repo.read/list）：读副本工作区（HEAD 上的源码行数），目录列举同。
  const repo = { read: (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : null), list: (d) => (existsSync(join(root, d)) ? readdirSync(join(root, d)) : []) };
  return judgeCommit(parsed.rules, { files, branch: BRANCH, message, readFile, isMerge: false, repo, stage: '提交', tree });
}

const ARCHIVE_TEXT = Object.fromEntries(ARCHIVE.map((p) => [p, readFileSync(join(ROOT, p), 'utf8')]));
const ACCEPT_FILE = `tests/acceptance/${CARD_DIR}/probe.test.mjs`;
const TEXT = "import { test } from 'node:test';\n";

test('写码提交的树含本卡验收目录即拒，拒绝理由提到验收目录', async () => {
  await withIsolatedRepo(async (root) => {
    dropAcceptance(root);
    const base = commit(root, ARCHIVE_TEXT, '档案', null, null);
    commit(root, { [ACCEPT_FILE]: TEXT }, '出题提交', '出题', TEST_ID);
    const writeSha = commit(root, { 'tools/accept/fix0a-probe-a.mjs': '// probe a\n' }, '写码提交（树里已有验收目录）', '写码', WRITE_ID);
    assert.notEqual(writeSha, base);
    const reasons = judge(root, writeSha);
    assert.ok(reasons.length > 0, '树含验收目录的写码提交应被拒');
    assert.ok(reasons.some((r) => /验收目录/.test(r)), `拒绝理由应提到验收目录，实际：${reasons.join(' | ')}`);
    const HINT = /^- 树级禁验收目录提示：(.+)$/m.exec(readFileSync(join(ROOT, 'tools/accept/card-rules.md'), 'utf8'))?.[1].trim();
    assert.ok(HINT, 'card-rules.md 缺「树级禁验收目录提示」键');
    assert.ok(reasons.some((r) => r.includes(HINT)), `拒绝理由应含 card-rules 原值「${HINT}」，实际：${reasons.join(' | ')}`);
  });
});

test('写码提交的树不含本卡验收目录则放行（同一分支基线，不含出题提交）', async () => {
  await withIsolatedRepo(async (root) => {
    dropAcceptance(root);
    commit(root, ARCHIVE_TEXT, '档案', null, null);
    const writeSha = commit(root, { 'tools/accept/fix0a-probe-b.mjs': '// probe b\n' }, '写码提交（树不含验收目录）', '写码', WRITE_ID);
    assert.deepEqual(judge(root, writeSha), []);
  });
});

test('出题角色的提交含本卡验收目录照常放行', async () => {
  await withIsolatedRepo(async (root) => {
    dropAcceptance(root);
    commit(root, ARCHIVE_TEXT, '档案', null, null);
    const testSha = commit(root, { [ACCEPT_FILE]: TEXT }, '出题提交', '出题', TEST_ID);
    assert.deepEqual(judge(root, testSha), []);
  });
});
