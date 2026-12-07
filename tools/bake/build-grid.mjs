// 区域足迹烘焙产物的重建与校验（S2-G4a 草案 §2.3，主会话 Q1 甲；卷二十七 R27-4.13 :570 区格派生可重建、不进存档，R27-5.9 :634 从空重建结果相同）。
// 用法：node tools/bake/build-grid.mjs          重烘并写 world/bake/grid-w<w>.json（每个格空间一份）
//       node tools/bake/build-grid.mjs --check  重算后与仓库里的产物逐字节比对，不同或缺即退出码 1（不写盘）
// 世界数据经装配层 server-plugin/index.mjs#readWorld 读（与开局同一份），划分只调 rules/place/region-plan.mjs#planRegions，几何只调 region-bake.mjs#regionGeometry；
// 划分有加载校验错（种子出父足迹、兄弟重叠、边界不连通等）即列出并退出码 1，不写产物。产物格式（主会话定的公开格式）：
//   header {inputDigest, algoVersion, space {w, x0, y0, cellsX, cellsY}, regionCellM}；rows [id…]；runs [[y, xStart, len, rowIdx]…]；regions {id: {cells, bbox, centroid, areaM2}}。

import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot, safeSegment } from '../path-segment.mjs';
import { readWorld } from '../../server-plugin/index.mjs';
import { loadWorld } from '../../server-plugin/rules/load/registry.mjs';
import { fixedConstantsOf } from '../../server-plugin/rules/load/mount.mjs';
import { installFixedConstants } from '../../server-plugin/kernel/det-math.mjs';
import { bakePlaceTree } from '../../server-plugin/rules/bake/place-tree.mjs';
import { bakeFootprints } from '../../server-plugin/rules/place/footprint.mjs';
import { regionInputOf, regionInputDigest, planRegions } from '../../server-plugin/rules/place/region-plan.mjs';
import { regionGeometry } from '../../server-plugin/rules/place/region-bake.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';

// 产物文件（主会话定的公开位置）：每个格空间一份 grid-w<w>.json（12-06 盲审 Q2-7 起可多份，region-bake 按 w 对应）。
// 写路径照离线写路径设施 tools/path-segment.mjs：join(repoRoot(), 常量前导段, safeSegment(文件名))。
const OUT_FILE = /^grid-w(0|[1-9][0-9]*)\.json$/;
const outName = (/** @type {number} */ w) => `grid-w${w}.json`;
const outPath = (/** @type {number} */ w) => join(repoRoot(), 'world', 'bake', safeSegment(outName(w)));

/** 重算产物文本（每格空间一份）。 @returns {{w: number, text: string, runs: number}[]} */
function build() {
  const raw = structuredClone(readWorld());
  const { registry, rules } = loadWorld(raw);
  installFixedConstants(fixedConstantsOf(rules.kernelConstants));
  const placeTree = bakePlaceTree(registry);
  const input = regionInputOf(registry, raw, placeTree, bakeFootprints(registry, raw, placeTree, null)); // 划分只用所占区格，落层不读地表（S2-G4b1 修改轮二）
  const { spaces, errors } = planRegions(input);
  if (errors.length > 0) {
    for (const e of errors) console.error(`${e.code} ${e.id}: ${e.detail}`);
    throw new Error(`region partition has ${errors.length} load-check errors; bake not written`);
  }
  const inputDigest = regionInputDigest(createDigestCap(), input);
  return spaces.map((sp) => {
    const header = { inputDigest, algoVersion: input.algoVersion, space: { w: sp.w, ...sp.box }, regionCellM: input.regionCellM };
    const regions = regionGeometry(input.regionCellM, sp.rows, sp.runs, (id) => placeTree.parentOf.get(id));
    // 一项一行，便于看差异；JSON.stringify 的键序即上面写的次序，同输入逐字节相同。
    const list = (/** @type {unknown[]} */ xs) => (xs.length === 0 ? '[]' : `[\n${xs.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n ]`);
    const regionLines = Object.entries(regions).map(([id, g]) => `  ${JSON.stringify(id)}: ${JSON.stringify(g)}`);
    const text = `{\n "header": ${JSON.stringify(header)},\n "rows": ${list(sp.rows)},\n "runs": ${list(sp.runs)},\n "regions": {\n${regionLines.join(',\n')}\n }\n}\n`;
    return { w: sp.w, text, runs: sp.runs.length };
  });
}

const check = process.argv.includes('--check');
const t0 = process.hrtime.bigint();
const outs = build();
const ms = Number((process.hrtime.bigint() - t0) / 1000000n);
let bad = 0;
for (const o of outs) {
  const file = outPath(o.w);
  const bytes = Buffer.byteLength(o.text, 'utf8');
  if (check) {
    const same = existsSync(file) && readFileSync(file, 'utf8') === o.text;
    if (!same) { bad += 1; console.error(`grid bake w${o.w} differs from ${file}; rebuild with: node tools/bake/build-grid.mjs`); }
    else console.log(`grid bake w${o.w} ok (${bytes} bytes, ${o.runs} runs, ${ms} ms)`);
  } else {
    // 一键重建须能从空开始（world/bake 整个删掉也可重烘）：目录照同一离线写路径设施建出。
    mkdirSync(join(repoRoot(), 'world', 'bake'), { recursive: true });
    writeFileSync(file, o.text, 'utf8');
    console.log(`grid bake w${o.w} written (${bytes} bytes, ${o.runs} runs, ${ms} ms)`);
  }
}
// 世界数据里已没有的格空间留下的产物：开局会因产物与格空间不一一对应被拒，这里报出（不替人删文件）。
const known = new Set(outs.map((o) => outName(o.w)));
const bakeDir = join(repoRoot(), 'world', 'bake');
for (const name of existsSync(bakeDir) ? readdirSync(bakeDir) : []) {
  if (OUT_FILE.test(name) && !known.has(name)) { bad += 1; console.error(`grid bake ${name} has no grid space in the world data; remove it`); }
}
if (bad > 0) process.exitCode = 1;
