// 测试临时根（卷十二 §2.11 gatefac `test-temp-root`，inRepo 为假；李白 11-17 裁定三、四）。
// 实现在 tools/accept/lib/temp-root.mjs（门禁工具与测试共用同一份），这里 re-export，测试照旧从本文件取。
// 测试侧另加退出清理（SLIM-1A）：本进程经本文件建的临时根，调用方没删的，进程退出时经 removeTempRoot 一并删；删不掉的（子进程仍占用等）跳过，不改退出码。
// 每建一个根就把这道清理挪到退出监听的最后：调用方自己登的退出清理（如隔离副本先摘 worktree 登记）先跑。不改门禁库本身（其指纹进判据版本）。
import { testTempRoot as makeRoot, removeTempRoot as dropRoot } from '../../tools/accept/lib/temp-root.mjs';
export { ROOT, assertTempRoot, assertRelUnderTempRoot, writeUnderTempRoot, removeUnderTempRoot } from '../../tools/accept/lib/temp-root.mjs';

const opened = new Set();
const sweepOpened = () => { for (const dir of [...opened]) { try { removeTempRoot(dir); } catch { opened.delete(dir); } } };

/** @param {string} [prefix] @returns {string} */
export function testTempRoot(prefix) {
  const dir = makeRoot(prefix);
  opened.add(dir);
  process.removeListener('exit', sweepOpened);
  process.on('exit', sweepOpened);
  return dir;
}

/** @param {string} root */
export function removeTempRoot(root) {
  dropRoot(root);
  opened.delete(String(root));
}
