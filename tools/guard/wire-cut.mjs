// 拔线必红验证：逐行读 tests/e2e/wire-cuts.json，在临时根下的 repo/ 副本里把 file 中恰好一次出现的 find 换成 replace，
// 再跑该行 test 指定的测试文件（缺省六步零 mock 烟测）。要求：红，且输出含「停在第 step/total 步」（total 缺省 6）。任一行不满足即退出码 1。
// 副本只复制代码与数据；只读的 assets 用目录联接（删临时根只删联接，不跟进）。express 经 NODE_PATH 指向仓库的 node_modules。
import { readFileSync, existsSync, cpSync, symlinkSync } from 'node:fs';
import { join, dirname, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { testTempRoot, removeTempRoot, writeUnderTempRoot } from '../../tests/support/temp-root.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CFG = JSON.parse(readFileSync(join(ROOT, 'tests', 'e2e', 'wire-cuts.json'), 'utf8'));
const SMOKE = 'tests/e2e/vertical-slice-smoke.test.mjs';
// 缺省测试文件（六步烟测）的总步数；指定别的测试文件的行在 wire-cuts.json 写 total。
const SMOKE_TOTAL = 6;
// 子进程环境：去掉 NODE_TEST_CONTEXT（否则子进程按父子协议运行，退出码恒 0 且无输出，假绿）；NODE_PATH 指向仓库依赖。
const CHILD_ENV = (() => {
  const e = { ...process.env };
  delete e.NODE_TEST_CONTEXT;
  e.NODE_PATH = [join(ROOT, 'node_modules'), process.env.NODE_PATH].filter(Boolean).join(delimiter);
  return e;
})();

let failed = 0;
for (const row of CFG.rows) {
  const tmp = testTempRoot('s13b-wirecut-');
  try {
    for (const part of ['server-plugin', 'world', 'client', 'tools/host', 'tests/e2e', 'tests/support']) {
      cpSync(join(ROOT, part), join(tmp, 'repo', part), { recursive: true });
    }
    writeUnderTempRoot(tmp, 'repo/tests/accept/temp-root.mjs', readFileSync(join(ROOT, 'tests', 'accept', 'temp-root.mjs')));
    symlinkSync(join(ROOT, 'assets'), join(tmp, 'repo', 'assets'), process.platform === 'win32' ? 'junction' : 'dir');
    const repo = join(tmp, 'repo');
    const file = join(repo, row.file);
    if (!existsSync(file)) {
      failed += 1;
      console.log(`FAIL ${row.id}：锚点文件 ${row.file} 不存在（依赖 S1-3a 未合入时预期红）`);
      continue;
    }
    const src = readFileSync(file, 'utf8');
    const hits = src.split(row.find).length - 1;
    if (hits !== 1) {
      failed += 1;
      console.log(`FAIL ${row.id}：锚点「${row.find}」在 ${row.file} 中出现 ${hits} 次，须恰 1 次（接线形状与登记不符，需主会话裁定）`);
      continue;
    }
    writeUnderTempRoot(tmp, `repo/${row.file}`, src.replace(row.find, row.replace ?? ''));

    const r = spawnSync(process.execPath, ['--test', join(repo, row.test ?? SMOKE)], { cwd: repo, env: CHILD_ENV, encoding: 'utf8', timeout: 600000 });
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
    const red = r.status !== 0;
    const total = row.total ?? SMOKE_TOTAL;
    const atStep = out.includes(`停在第 ${row.step}/${total} 步`);
    if (red && atStep) {
      console.log(`PASS ${row.id}：红，停在第 ${row.step}/${total} 步`);
    } else {
      failed += 1;
      const where = out.match(/停在第 \d+\/\d+ 步/);
      console.log(`FAIL ${row.id}：${red ? '红但' : '未红，且'}期望停在第 ${row.step}/${total} 步，实际 ${where ? where[0] : '无定位'}`);
    }
  } finally {
    removeTempRoot(tmp);
  }
}

console.log(failed ? `拔线验证未通过：${failed} 行` : `拔线验证通过：${CFG.rows.length} 行全部红且停在登记步`);
process.exitCode = failed ? 1 : 0;
