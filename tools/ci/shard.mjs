// CI 分片（只读）：把一轮要跑的测试文件分给多台机器，一个不漏、一个不重。读者：.github/workflows/ci.yml。
// 用法：node tools/ci/shard.mjs plan <pr|full>            打印一行 JSON {"shard":[分片名…]}，给 matrix 用；分配明细写到标准错误
//       node tools/ci/shard.mjs files <pr|full> <分片名>  打印该分片的测试文件，一行一个
// 范围与分片前相同：
//   pr   = tests/kernel/*.test.mjs，加本 PR 改到的 tests/acceptance/<卡>/ 下全部测试（读环境变量 BASE_SHA，与 HEAD 比）
//   full = tests/kernel/*.test.mjs，加 tests/acceptance/ 下全部测试
// 计时名单 tests/timing-tests.txt 整份归分片 timing（由 CI 串行跑），其余分片不再含它们。
// 新增测试文件靠枚举自动进通用分片，不用登记；下面两张清单只影响快慢，不影响跑不跑。
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../path-segment.mjs';

// 各占一台机器的超重文件（单文件 20 分钟以上；依据 run 48877779557、48913238182、48956038357 的逐条耗时）。
const HEAVY = [
  'tests/acceptance/alive1-survival/no-food.test.mjs',
  'tests/acceptance/feat-econ-urban-rural/long-run.test.mjs',
  'tests/kernel/q1-audit-2026-12-04.test.mjs',
  'tests/kernel/slow-reshape.test.mjs',
  'tests/kernel/econ-salt-loop.test.mjs',
  'tests/acceptance/feat-econ-pot-chain/pot-chain.test.mjs',
  'tests/kernel/econ-35d.test.mjs',
];
// 5–16 分钟的中等文件：排在通用队列最前先轮流发，免得扎堆在同一台机器（同上三轮日志）。
const MEDIUM = [
  'tests/acceptance/alive1-survival/thirty-days.test.mjs',
  'tests/kernel/econ-salt-rules.test.mjs',
  'tests/kernel/econ-npc-trade-intrinsic.test.mjs',
  'tests/kernel/alive1-ingest.test.mjs',
  'tests/kernel/alive1-mind.test.mjs',
  'tests/kernel/s2-n1-need.test.mjs',
  'tests/kernel/play1-work-skill.test.mjs',
  'tests/acceptance/feat-s2-g4a/bake.test.mjs',
  'tests/acceptance/feat-s2-p/lodge.test.mjs',
  'tests/acceptance/feat-s2-t1b/pure-derive.test.mjs',
];
// 通用分片台数。
const GENERIC = 4;

const ROOT = repoRoot();
const TIMING_LIST = 'tests/timing-tests.txt';
const KERNEL = 'tests/kernel';
const ACCEPTANCE = 'tests/acceptance';
const IS_TEST = /\.test\.mjs$/;

const die = (why) => { process.stderr.write(`分片失败：${why}\n`); process.exit(1); };
const isDir = (rel) => { try { return statSync(join(ROOT, rel)).isDirectory(); } catch { return false; } };

/** 目录下的测试文件（仓库相对路径，正斜杠）；deep 为假时只看这一层。 */
function testsUnder(rel, deep) {
  const out = [];
  for (const ent of readdirSync(join(ROOT, rel), { withFileTypes: true })) {
    const child = `${rel}/${ent.name}`;
    if (ent.isDirectory()) { if (deep) out.push(...testsUnder(child, true)); } else if (IS_TEST.test(ent.name)) out.push(child);
  }
  return out;
}

/** 本 PR 改到的验收卡目录（tests/acceptance/<卡>，仍存在的才算）。 */
function changedCardDirs() {
  const base = process.env.BASE_SHA;
  if (!base) die('pr 模式要环境变量 BASE_SHA');
  const r = spawnSync('git', ['diff', '--name-only', '-z', base, 'HEAD', '--', `${ACCEPTANCE}/`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.error || r.status !== 0) die(`git diff 失败：${r.error ? r.error.message : r.stderr}`);
  const dirs = new Set(r.stdout.split('\0').filter(Boolean).map((p) => p.split('/').slice(0, 3).join('/')));
  return [...dirs].filter(isDir);
}

/** 这一轮要跑的全部测试文件（含计时名单里的），去重、按码点排序。 */
function scope(mode) {
  const files = testsUnder(KERNEL, false);
  if (mode === 'full') files.push(...testsUnder(ACCEPTANCE, true));
  else if (mode === 'pr') for (const d of changedCardDirs()) files.push(...testsUnder(d, true));
  else die(`模式只有 pr 与 full，收到 ${JSON.stringify(mode)}`);
  return [...new Set(files)].sort();
}

/** 分片名 → 文件列表。 */
function plan(mode) {
  const timing = readFileSync(join(ROOT, TIMING_LIST), 'utf8').split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l !== '' && !l.startsWith('#'));
  const timed = new Set(timing);
  const rest = scope(mode).filter((f) => !timed.has(f));
  const inRest = new Set(rest);
  const shards = new Map([['timing', timing]]);

  const heavy = HEAVY.filter((f) => inRest.has(f));
  heavy.forEach((f, i) => shards.set(`heavy-${i + 1}`, [f]));

  const taken = new Set(heavy);
  const medium = MEDIUM.filter((f) => inRest.has(f) && !taken.has(f));
  for (const f of medium) taken.add(f);
  const queue = [...medium, ...rest.filter((f) => !taken.has(f))];
  queue.forEach((f, i) => {
    const name = `rest-${(i % GENERIC) + 1}`;
    if (!shards.has(name)) shards.set(name, []);
    shards.get(name).push(f);
  });

  // 自检：除 timing 外各分片两两不交，并集恰为「范围 − 计时名单」；没有空分片。
  const dealt = [...shards].filter(([name]) => name !== 'timing').flatMap(([, list]) => list);
  if (new Set(dealt).size !== dealt.length) die('有文件被分到了两个分片');
  if (dealt.length !== rest.length || [...dealt].sort().some((f, i) => f !== rest[i])) die('各分片并集不等于应跑范围');
  for (const [name, list] of shards) if (list.length === 0) die(`分片 ${name} 是空的`);
  for (const f of [...HEAVY, ...MEDIUM]) {
    if (!statSync(join(ROOT, f), { throwIfNoEntry: false })) process.stderr.write(`::warning::tools/ci/shard.mjs 清单里的 ${f} 已不存在，请更新清单（不影响覆盖）\n`);
  }
  return shards;
}

const [cmd, mode, shard] = process.argv.slice(2);
if (cmd === 'plan') {
  const shards = plan(mode);
  for (const [name, list] of shards) process.stderr.write(`${name}（${list.length} 个文件）\n${list.map((f) => `  ${f}`).join('\n')}\n`);
  process.stdout.write(`${JSON.stringify({ shard: [...shards.keys()].filter((name) => name !== 'timing') })}\n`);
} else if (cmd === 'files') {
  const list = plan(mode).get(shard);
  if (!list) die(`没有分片 ${JSON.stringify(shard)}`);
  // 临时：故意让 PR 上的 rest-4 失败，确认 main 变红；验证后删除。
  if (mode === 'pr' && shard === 'rest-4') die('临时验证：故意失败');
  process.stdout.write(`${list.join('\n')}\n`);
} else {
  die('用法：shard.mjs plan <pr|full> | files <pr|full> <分片名>');
}
