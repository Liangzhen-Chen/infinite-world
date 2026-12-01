// 测试与拔线脚本共用的临时根：目录建在系统临时目录下、仓库之外；写与删只经本文件的入口，入口先断言路径（含链接解析后的真实落点）没有越出临时根。
// 本进程建的临时根，调用方没删的在进程退出时一并删；删不掉的（子进程仍占用等）跳过，不改退出码。
import { join, dirname, basename, relative, isAbsolute, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { mkdtempSync, realpathSync, readFileSync, mkdirSync, writeFileSync, rmSync, lstatSync } from 'node:fs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const inside = (parent, child) => { const r = relative(parent, child); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); };

const opened = new Set();
const sweepOpened = () => { for (const dir of [...opened]) { try { removeTempRoot(dir); } catch { opened.delete(dir); } } };

/** @param {string} [prefix] @returns {string} */
export function testTempRoot(prefix = 'test-') {
  const repo = realpathSync(ROOT);
  const base = realpathSync(tmpdir());
  if (inside(repo, base)) throw new Error(`temp root must be outside the repository: ${base}`);
  const dir = mkdtempSync(join(base, prefix));
  if (inside(repo, realpathSync(dir))) throw new Error(`temp root must be outside the repository: ${dir}`);
  opened.add(dir);
  // 每建一个根就把清理挪到退出监听的最后：调用方自己登的退出清理先跑。
  process.removeListener('exit', sweepOpened);
  process.on('exit', sweepOpened);
  return dir;
}

// 断言：root 解析后在系统临时目录之下（不是临时目录本身）、在仓库外；返回解析后的真实路径，删除只许用这个返回值。
export function assertTempRoot(root) {
  const real = realpathSync(String(root));
  const base = realpathSync(tmpdir());
  if (inside(realpathSync(ROOT), real)) throw new Error(`temp root must be outside the repository: ${root}`);
  if (real === base || !inside(base, real)) throw new Error(`temp root must be a directory under the system temp directory: ${root}`);
  return real;
}

// 落点断言：字面路径不解析目录链接，
// 根下的符号链接或 junction 能把写入带出根。取 full 已存在（按 lstat，悬空链接也算存在，其 realpath 抛错即拒）的最近祖先的真实路径（realpathSync.native），再拼回未存在的尾段，
// 结果须仍在 root 的真实路径之内（且不是根本身），否则抛错。返回解析后的真实落点。
export function assertRealUnder(root, full) {
  const base = realpathSync.native(String(root));
  const tail = []; let d = String(full);
  const present = (p) => { try { lstatSync(p); return true; } catch { return false; } };
  while (!present(d)) { const up = dirname(d); if (up === d) break; tail.unshift(basename(d)); d = up; }
  const real = join(realpathSync.native(d), ...tail);
  const r = relative(base, real);
  if (r === '' || r.startsWith('..') || isAbsolute(r)) throw new Error(`write must stay inside the temp root (links resolved): ${full}`);
  return real;
}

// 断言：root 在仓库外，rel 规范化后不越出 root（非绝对、不含 ..）；返回完整路径，写删只用这个返回值。
export function assertRelUnderTempRoot(root, rel) {
  if (inside(realpathSync(ROOT), realpathSync(root))) throw new Error(`temp root must be outside the repository: ${root}`);
  const n = normalize(String(rel)).split(sep).join('/');
  if (isAbsolute(String(rel)) || /^[A-Za-z]:/.test(n) || n.startsWith('/') || n === '..' || n.startsWith('../') || n === '.') {
    throw new Error(`write must stay inside the temp root: ${rel}`);
  }
  assertRealUnder(root, join(root, n));
  return join(root, n);
}

export function writeUnderTempRoot(root, rel, data) {
  const full = assertRelUnderTempRoot(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, data);
  return full;
}

// 清理整个临时根：先断言它是系统临时目录下、仓库外的目录，再递归删除。
export function removeTempRoot(root) {
  const dir = assertTempRoot(root);
  rmSync(dir, { recursive: true, force: true });
  opened.delete(String(root));
}

// 删临时根下的一个文件或子目录（篡改用例"删片"一类）：断言同写入口，再删。
export function removeUnderTempRoot(root, rel) {
  const full = assertRelUnderTempRoot(root, rel);
  rmSync(full, { recursive: true, force: true });
}
