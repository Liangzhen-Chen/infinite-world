// 主会话给卡分支自查用（已入库）：在卡分支工作区按推送阶段口径重跑卡档案检查，不需要管道。
// 用法：node tools/accept/check-push-archive.mjs <工作区> <卡分支名> [合并者标识] [--stage 提交|推送] [--only <文件>[,<文件>]]
// 默认做法：照 PR 真合并后的样子，把本分支相对 origin/master 的改动当作一个「角色：合并」的合并提交（isMerge 为真），按推送阶段核档案（不跑 pre_commit，那个另跑）。
// 合并者标识缺省 main-session-opus55（第三个可选参数可覆盖）。
// 派前自检（门禁封口卡 A）：--only 派卡.md 只查列出的文件（读工作区磁盘，git add 之前就能跑），--stage 提交 按提交阶段口径；引用照常核实。
// 规矩一律取 origin/master 版（防止分支自己改弱规矩），经 card-archive.mjs 的 readRulesAt 读。
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const pos = [];
const opt = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--stage' || argv[i] === '--only') { opt[argv[i].slice(2)] = argv[++i]; continue; }
  pos.push(argv[i]);
}
const [wt, branch, mergerId] = pos;
const stage = opt.stage === undefined ? '推送' : opt.stage;
const only = opt.only === undefined ? null : String(opt.only).split(',').map((s) => s.trim()).filter(Boolean);
if (!wt || !branch || (stage !== '提交' && stage !== '推送') || (only && !only.length)) {
  console.error('usage: node check-push-archive.mjs <worktree> <branch> [merger-id] [--stage 提交|推送] [--only <file>[,<file>]]');
  process.exit(2);
}
const git = (args) => execFileSync('git', ['-C', wt, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const { readRulesAt, judgeCommit, checkArchive, resolveArchiveDir, treeBanReasons, messageLine } = await import(pathToFileURL(join(wt, 'tools/accept/lib/card-archive.mjs')).href);
const { gitRepo, fsRepo } = await import(pathToFileURL(join(wt, 'tools/accept/commit-hook.mjs')).href);
const loaded = readRulesAt('origin/master', (spec) => execFileSync('git', ['-C', wt, 'show', spec], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }));
if (loaded.error) { console.error(loaded.error); process.exit(1); }
const rules = loaded.rules;

let reasons;
if (only) {
  const repo = fsRepo(wt);
  // 头分支可以是出题分支 test/<卡>（FIX-0A）：按交接文件 branches 定位档案目录。
  const dir = resolveArchiveDir(rules, branch, (d, f) => repo.read(`${d}${f}`), repo.list);
  reasons = checkArchive(rules, (f) => repo.read(`${dir}${f}`), null, stage, repo, { only, dir }).map((r) => `${dir}：${r}`);
} else {
  const head = git(['rev-parse', 'HEAD']).trim();
  const files = git(['diff', '--name-only', '-z', 'origin/master...HEAD']).split('\0').filter(Boolean);
  const message = `卡分支：${branch}\n角色：合并\n标识：${mergerId || 'main-session-opus55'}\n`;
  reasons = judgeCommit(rules, {
    files, branch: null, message, isMerge: true, ownFiles: [], stage,
    rangeFiles: files,
    headBranch: branch,
    history: {
      reachable: (s) => { try { git(['merge-base', '--is-ancestor', s, head]); return true; } catch { return false; } },
      message: (s) => { try { return git(['log', '-1', '--format=%B', s]); } catch { return null; } },
    },
    repo: gitRepo(wt, head),
    readFile: (dir, f) => { try { return git(['show', `${head}:${dir}${f}`]); } catch { return null; } },
  });
  // 写码树隔离（FIX-0A）：本分支相对 origin/master 的每个提交，按各自说明的卡分支行定位档案目录、读各自的树核（同推送阶段口径）。
  const headRepo = gitRepo(wt, head);
  const readAt = (d, f) => { try { return git(['show', `${head}:${d}${f}`]); } catch { return null; } };
  for (const sha of git(['rev-list', '--reverse', 'origin/master..HEAD']).split(/\r?\n/).filter(Boolean)) {
    const msg = git(['log', '-1', '--format=%B', sha]);
    const name = messageLine(msg, rules.branchPrefix) || branch;
    const dir = resolveArchiveDir(rules, name, readAt, headRepo.list);
    for (const r of treeBanReasons(rules, { message: msg, dir, tree: gitRepo(wt, sha) })) reasons.push(`${sha.slice(0, 9)} ${r}`);
  }
}
if (reasons.length) { for (const r of reasons) console.log(r); console.log(`archive_${stage === '推送' ? 'push' : 'commit'} rejected (${reasons.length})`); process.exit(1); }
console.log(`archive_${stage === '推送' ? 'push' : 'commit'} pass`);
