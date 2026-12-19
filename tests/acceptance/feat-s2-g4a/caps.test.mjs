// S2-G4a 装配参数黑盒验收：caps 缺 bakes.grid 时开局被拒（E-DIM-STRUCT-FIELD），抛错前不写任何存档文件（卷二十七:570 烘焙层是装配输入）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-g4a/出题.md。
// 只在装配函数 mountKernel 的 caps 形状检查上取证（caps 检查先于读世界数据）；raw 用空对象，不读世界数据。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import * as S from './support.mjs';
import { mountKernel } from '../../../server-plugin/rules/load/mount.mjs';
import { createDigestCap } from '../../../server-plugin/textcore/digest.mjs';

after(S.cleanup);

// 源码清单（与 1c 同口径：kernel/files.json 与 rules 下全部 .mjs）。
function readSources() {
  const kernel = S.loadJson(join(S.ROOT, 'server-plugin/kernel/files.json'));
  const walk = (dir, out = []) => {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) walk(p, out);
      else if (p.endsWith('.mjs')) out.push(p);
    }
    return out;
  };
  const rules = walk(join(S.ROOT, 'server-plugin/rules')).map((p) => relative(S.ROOT, p).split(sep).join('/'));
  return [...kernel, ...rules].sort().map((path) => ({ path, text: readFileSync(join(S.ROOT, path), 'utf8') }));
}
const filesUnder = (dir) => {
  const out = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else out.push(p); } };
  try { walk(dir); } catch { /* 目录不存在即无文件 */ }
  return out;
};

test('5a. caps 缺 bakes.grid 时装配即拒：E-DIM-STRUCT-FIELD，消息含 bakes，抛错前临时存档根下无文件', async () => {
  const root = S.newRoot('g4a-caps-');
  const href = pathToFileURL(root).href;
  const caps = {
    digestCap: createDigestCap(),
    saveRoot: new URL(href.endsWith('/') ? href : `${href}/`),
    sources: readSources(),
    modifierSources: Object.freeze([]),
  };
  const before = filesUnder(root);
  let err = null;
  try {
    mountKernel(/** @type {any} */ ({}), caps);
  } catch (e) {
    err = e;
  }
  assert.ok(err, '缺 bakes.grid 时装配应抛错');
  assert.equal(err.code, 'E-DIM-STRUCT-FIELD', `应为 E-DIM-STRUCT-FIELD，实得 ${err.code ?? err.message}`);
  assert.match(String(err.message), /bakes/, '错误消息应指出 bakes 字段');
  assert.deepEqual(filesUnder(root), before, '抛错前临时存档根下不得有文件');
});
