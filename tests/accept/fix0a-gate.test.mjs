// FIX-0A 写码自测（不作验收依据）：写码树隔离（树级判据）、按出题头分支定位档案目录、合并说明缺角色行拒。
// 规矩读真实 tools/accept/card-rules.md（判据只在那里定义）；git 场景在 testTempRoot 下 git init 的隔离临时仓库里造，不碰本仓库。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { loadRules, judgeCommit, resolveArchiveDir, treeBanReasons, archiveDirOf } from '../../tools/accept/lib/card-archive.mjs';
import { prePush } from '../../tools/accept/pre-push.mjs';
import { cardArchiveCheck } from '../../tools/accept/commit-hook.mjs';
import { ROOT, testTempRoot, writeUnderTempRoot, removeTempRoot } from './temp-root.mjs';

const DOC = readFileSync(join(ROOT, 'tools/accept/card-rules.md'), 'utf8').replace(/^(- 门禁生效提交：).*?(\r?)$/m, '$1待回填$2');
const { rules: RULES, error: LOAD_ERROR } = loadRules(DOC);
const P = RULES.party;
const BAN = '提交树里含本卡验收目录';
const has = (reasons, part) => reasons.some((r) => r.includes(part));

const DIR = 'docs/卡档案/ds-x/';
const ACC = `${P.acceptDir}ds-x/`;
const STATE = JSON.stringify({ card: 'ds-x', branches: { code: 'ds/x', test: 'test/x', pr: 'test/x' } });
const PARTY = ['## 三方标识', '- 角色：写码；模型：DeepSeek flash；标识：agent-w1', '- 角色：出题；模型：Claude Haiku 5.5；标识：agent-t1', '- 角色：审卡；模型：Claude Opus 5.5；标识：agent-r1', ''].join('\n');
const msg = (role, id, branch = 'ds/x') => `卡分支：${branch}\n${P.roleLine}${role}\n${P.idLine}${id}`;
const mem = (files) => ({
  read: (p) => (p in files ? files[p] : null),
  list: (d) => [...new Set(Object.keys(files).filter((k) => k.startsWith(d)).map((k) => k.slice(d.length).split('/')[0]))],
});
const readOf = (files) => (d, f) => (`${d}${f}` in files ? files[`${d}${f}`] : null);

test('规矩新键可解析：写码树隔离角色与提示；只写一半即报规矩矛盾', () => {
  assert.equal(LOAD_ERROR, undefined);
  assert.ok(P.roles.includes(P.treeBanRole));
  assert.match(P.treeBanHint, /由出题方合入/);
  const half = DOC.replace(/^- 树级禁验收目录提示：.*\r?\n/m, '');
  assert.match(loadRules(half).error, /成对出现/);
  // 远端旧规矩没有这两键：不报错、不核。
  const old = half.replace(/^- 树级禁验收目录角色：.*\r?\n/m, '');
  assert.equal(loadRules(old).error, undefined);
  assert.deepEqual(treeBanReasons(loadRules(old).rules, { message: msg(P.treeBanRole, 'agent-w1'), dir: DIR, tree: mem({ [`${ACC}a.test.mjs`]: 'x' }) }), []);
});

test('树级判据（纯函数）：写码提交树含本卡验收目录即拒并给提示；不含、别卡目录、出题角色放行', () => {
  const tree = (files) => mem(Object.fromEntries(files.map((f) => [f, 'x'])));
  const bad = treeBanReasons(RULES, { message: msg(P.treeBanRole, 'agent-w1'), dir: DIR, tree: tree([`${ACC}a.test.mjs`]) });
  assert.equal(bad.length, 1);
  assert.ok(bad[0].includes(ACC) && bad[0].includes(P.treeBanHint));
  assert.deepEqual(treeBanReasons(RULES, { message: msg(P.treeBanRole, 'agent-w1'), dir: DIR, tree: tree([`${P.acceptDir}other/a.test.mjs`]) }), []);
  assert.deepEqual(treeBanReasons(RULES, { message: msg(P.acceptRole, 'agent-t1'), dir: DIR, tree: tree([`${ACC}a.test.mjs`]) }), []);
  assert.deepEqual(treeBanReasons(RULES, { message: msg(P.treeBanRole, 'agent-w1'), dir: DIR, tree: tree([]) }), []);
});

test('档案定位：分支名换算有档案即用；出题头分支 test/x 按 state.json branches 找到 ds-x；两卡都认领时不猜', () => {
  const files = { [`${DIR}state.json`]: STATE, [`${DIR}派卡.md`]: PARTY };
  const repo = mem(files);
  assert.equal(resolveArchiveDir(RULES, 'ds/x', readOf(files), repo.list), DIR);
  assert.equal(resolveArchiveDir(RULES, 'test/x', readOf(files), repo.list), DIR);
  assert.equal(resolveArchiveDir(RULES, 'test/x', readOf(files), undefined), archiveDirOf(RULES, 'test/x'));
  const two = { ...files, 'docs/卡档案/ds-y/state.json': STATE };
  assert.equal(resolveArchiveDir(RULES, 'test/x', readOf(two), mem(two).list), archiveDirOf(RULES, 'test/x'));
});

test('合并说明（头分支 test/x）：缺角色行拒；写全三行时定位到 ds-x 档案、不报缺行与借档分支', () => {
  const files = { [`${DIR}state.json`]: STATE, [`${DIR}派卡.md`]: PARTY };
  const judge = (message) => judgeCommit(RULES, {
    files: ['server-plugin/a.mjs', `${DIR}开发.md`], branch: null, message, isMerge: true, ownFiles: [], stage: '推送',
    rangeFiles: ['server-plugin/a.mjs', `${DIR}开发.md`], headBranch: 'test/x', history: null, repo: mem(files), readFile: readOf(files),
  });
  const full = ['合入 PR #1：x', '', `${RULES.branchPrefix}test/x`, `${P.roleLine}${P.mergeRole}`, `${P.idLine}${P.mainId}`, ''].join('\n');
  const missing = full.replace(`${P.roleLine}${P.mergeRole}\n`, '');
  assert.ok(has(judge(missing), `缺「${P.roleLine}<角色>」`));
  const good = judge(full);
  assert.ok(!has(good, `缺「${P.roleLine}<角色>」`) && !has(good, '找不到卡档案目录'));
  assert.ok(good.every((r) => r.startsWith(DIR)), good.join('\n'));
  assert.ok(!has(good, 'branches 不含'));
});

// ---- 隔离临时仓库（git init 于 testTempRoot，不碰本仓库） ----
function git(dir, args) {
  return execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'core.hooksPath=', ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
function commit(dir, files, lines) {
  for (const [rel, text] of Object.entries(files)) writeUnderTempRoot(dir, rel, text);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', ...lines.flatMap((m) => ['-m', m])]);
  return git(dir, ['rev-parse', 'HEAD']).trim();
}
function repo(t) {
  const dir = testTempRoot('fix0a-gate-');
  t.after(() => removeTempRoot(dir));
  git(dir, ['init', '-q', '-b', 'master']);
  commit(dir, { 'tools/accept/card-rules.md': DOC, [`${DIR}state.json`]: STATE, [`${DIR}派卡.md`]: PARTY }, ['base']);
  return dir;
}
const PASS_GATE = async () => ({ verdict: 'pass' });
const pushReasons = async (dir, head, base) => (await prePush(dir, `refs/heads/x ${head} refs/heads/master ${base}\n`, { runGate: PASS_GATE })).reasons;
const reasonsOf = (rs, sha) => rs.filter((r) => r.includes(sha.slice(0, 9)));

test('推送阶段（隔离仓库）：写码提交自己的树含本卡验收目录拒；写码同步合并出题分支后同样拒；出题提交与不含目录的写码提交不报', async (t) => {
  const dir = repo(t);
  const base = git(dir, ['rev-parse', 'HEAD']).trim();
  const clean = commit(dir, { 'server-plugin/a.mjs': 'export const a = 1;\n' }, ['写码', msg(P.treeBanRole, 'agent-w1')]);
  git(dir, ['checkout', '-q', '-b', 'test/x', base]);
  const exam = commit(dir, { [`${ACC}a.test.mjs`]: 'test\n' }, ['出题', msg(P.acceptRole, 'agent-t1', 'test/x')]);
  git(dir, ['checkout', '-q', 'master']);
  git(dir, ['merge', '-q', '--no-ff', 'test/x', '-m', '写码合入出题分支', '-m', msg(P.treeBanRole, 'agent-w1')]);
  const syncMerge = git(dir, ['rev-parse', 'HEAD']).trim();
  const dirty = commit(dir, { 'server-plugin/b.mjs': 'export const b = 1;\n' }, ['写码再提交', msg(P.treeBanRole, 'agent-w1')]);
  const rs = await pushReasons(dir, dirty, base);
  assert.ok(!has(reasonsOf(rs, clean), BAN), reasonsOf(rs, clean).join('\n'));
  assert.ok(!has(reasonsOf(rs, exam), BAN));
  assert.ok(has(reasonsOf(rs, syncMerge), BAN) && has(reasonsOf(rs, syncMerge), P.treeBanHint));
  assert.ok(has(reasonsOf(rs, dirty), BAN));
});

test('commit-msg 阶段（隔离仓库）：暂存区含本卡验收目录的写码提交拒；不含放行此项', (t) => {
  const dir = repo(t);
  writeUnderTempRoot(dir, `${ACC}a.test.mjs`, 'test\n');
  writeUnderTempRoot(dir, 'server-plugin/a.mjs', 'export const a = 1;\n');
  git(dir, ['add', '-A']);
  assert.ok(has(cardArchiveCheck(dir, msg(P.treeBanRole, 'agent-w1')).reasons, BAN));
  git(dir, ['rm', '-q', '--cached', '-r', ACC]);
  assert.ok(!has(cardArchiveCheck(dir, msg(P.treeBanRole, 'agent-w1')).reasons, BAN));
});

test('推送阶段（隔离仓库）：合并提交说明缺角色行拒', async (t) => {
  const dir = repo(t);
  const base = git(dir, ['rev-parse', 'HEAD']).trim();
  git(dir, ['checkout', '-q', '-b', 'test/x']);
  commit(dir, { 'server-plugin/a.mjs': 'export const a = 1;\n' }, ['写码', msg(P.treeBanRole, 'agent-w1')]);
  git(dir, ['checkout', '-q', 'master']);
  git(dir, ['merge', '-q', '--no-ff', 'test/x', '-m', '合入 PR #1：漏写', '-m', `${RULES.branchPrefix}test/x`]);
  const m = git(dir, ['rev-parse', 'HEAD']).trim();
  assert.ok(has(reasonsOf(await pushReasons(dir, m, base), m), `缺「${P.roleLine}<角色>」`));
});
