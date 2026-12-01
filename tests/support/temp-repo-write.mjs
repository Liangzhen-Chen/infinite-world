// 测试在仓库外的临时仓库里摆文件的写入口：先断言目标根是系统临时目录下、仓库外的目录，且相对路径解析后不越出该根，再写。
import { dirname, relative, isAbsolute, resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { assertTempRoot, assertRealUnder } from './temp-root.mjs';

// 断言：返回目标文件的完整路径（临时根真实路径下）。
export function assertTempRepoPath(root, rel) {
  const real = assertTempRoot(root);
  if (typeof rel !== 'string' || rel === '' || isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) throw new Error(`temp repo write needs a relative path: ${rel}`);
  const full = resolve(real, rel);
  const r = relative(real, full);
  if (r === '' || r.startsWith('..') || isAbsolute(r)) throw new Error(`write must stay inside the temp repo: ${rel}`);
  assertRealUnder(real, full);
  return full;
}

// 临时仓库夹具的唯一写入口：先断言，再建父目录并写文件。返回写入的完整路径。
export function writeTempRepoFile(root, rel, data) {
  const full = assertTempRepoPath(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, data);
  return full;
}
