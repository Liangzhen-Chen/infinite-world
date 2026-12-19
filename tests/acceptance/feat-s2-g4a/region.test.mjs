// S2-G4a 区域足迹黑盒验收：划分不变量（同父兄弟不相交、子含于父）、逐格归属唯一（固定种子抽样 + 游程端点）、面积与目标格数（卷五:490 规则 10、卷五:499 规则 12、卷五:500 规则 13、卷五:537）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-g4a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-g4a/出题.md。
// 读的是公开产物 world/bake/grid-w0.json（主会话定的格式，见 support.mjs 的注释）；产物在隔离副本里按一键重建生成，仓库本身不改。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';

after(S.cleanup);

const built = (copy) => {
  S.dropBake(copy);
  const b = S.runBuild(copy);
  assert.equal(b.status, 0, `一键重建应成功：${b.out}`);
  return S.readGrid(copy);
};

test('1e. 划分不变量：每格至多归一行（游程不重叠）；子足迹含于父足迹；同父兄弟不相交（父的格数 = 自有格数 + 各兄弟格数之和）', () => withIsolatedRepo(async (copy) => {
  const grid = built(copy);
  S.runIndex(grid); // 游程重叠即报错
  const stats = S.subtreeStats(grid);
  const rowSet = new Set(grid.rows);
  for (const id of grid.rows) {
    assert.ok(S.PLACE_ROWS[id], `rows 中的 ${id} 应是 place.json 的地点行`);
    const st = stats.get(id);
    assert.ok(st && st.cells > 0, `区域 ${id} 应有足迹格`);
    const reg = grid.regions[id];
    assert.ok(reg, `regions 应含 ${id}`);
    assert.equal(reg.cells, st.cells, `${id} 的 cells 应与游程推出的足迹格数一致`);
    // bbox 为左闭右开 [x0, y0, x1, y1]（同 boundary 矩形写法）：x1 = 最大 x + 1，y1 = 最大 y + 1。
    assert.deepEqual(reg.bbox, [st.x0, st.y0, st.x1 + 1, st.y1 + 1], `${id} 的 bbox 应为足迹的左闭右开外包矩形`);
  }
  // 按最近的 rows 内祖先分组：子 ⊆ 父，兄弟不相交（父的格数 = 自有 + 兄弟之和）。
  const groups = new Map();
  for (const id of grid.rows) {
    const p = S.nearestRowAncestor(rowSet, id);
    if (p === null) continue;
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p).push(id);
  }
  let checkedParents = 0;
  for (const [p, kids] of groups) {
    const ps = stats.get(p);
    assert.ok(ps, `父 ${p} 应有足迹`);
    checkedParents++;
    let sum = ps.own;
    for (const c of kids) {
      const cs = stats.get(c);
      sum += cs.cells;
      assert.ok(cs.cells <= ps.cells, `子 ${c} 的格数不应超过父 ${p}`);
      assert.ok(ps.x0 <= cs.x0 && ps.y0 <= cs.y0 && ps.x1 >= cs.x1 && ps.y1 >= cs.y1, `子 ${c} 的足迹应含于父 ${p} 的外包矩形`);
    }
    assert.equal(sum, ps.cells, `父 ${p} 的格数应等于自有格数加各子（同父兄弟不相交，不重不漏）`);
  }
  assert.ok(checkedParents > 0, '前提：rows 内应有父子关系');
}));

test('2a. 逐格归属：固定种子随机抽 10^4 格 + 10^4 格取自游程，加游程端点及其上下邻格；每格至多归一行，取自游程的格归属与该游程一致', () => withIsolatedRepo(async (copy) => {
  const grid = built(copy);
  const index = S.runIndex(grid);
  const sp = grid.header.space;
  const rand = S.rng(20261128);
  let hits = 0;
  for (let i = 0; i < 10000; i++) {
    const x = sp.x0 + Math.floor(rand() * sp.cellsX);
    const y = sp.y0 + Math.floor(rand() * sp.cellsY);
    const r = S.ownerAt(index, x, y);
    if (r !== null) hits++;
    assert.ok(r === null || (Number.isInteger(r) && r < grid.rows.length), `随机格 (${x},${y}) 的归属应为空或合法行序号`);
  }
  for (let i = 0; i < 10000; i++) {
    const [y, xs, len, ri] = grid.runs[Math.floor(rand() * grid.runs.length)];
    const x = xs + Math.floor(rand() * len);
    assert.equal(S.ownerAt(index, x, y), ri, `游程内格 (${x},${y}) 的归属应为该游程的行序号`);
  }
  for (const [y, xs, len, ri] of grid.runs) {
    for (const x of [xs, xs + len - 1]) {
      for (const yy of [y - 1, y, y + 1]) {
        const r = S.ownerAt(index, x, yy);
        assert.ok(r === null || Number.isInteger(r), `端点邻格 (${x},${yy}) 的归属应为空或唯一行`);
      }
    }
    assert.equal(S.ownerAt(index, xs, y), ri, `游程起点 (${xs},${y}) 应归该行`);
  }
  assert.ok(grid.runs.length > 0, '前提：产物应有游程');
}));

test('3a. 面积：每个区域的 areaM2 = cells × regionCellM²（regionCellM 取 grid.json 规则行，头部与规则一致）', () => withIsolatedRepo(async (copy) => {
  const grid = built(copy);
  const cellM = S.regionCellMOfRules();
  assert.equal(grid.header.regionCellM, cellM, '产物头的 regionCellM 应与 grid.json 规则行一致');
  assert.ok(grid.rows.length > 0, '前提：应有区域行');
  for (const id of grid.rows) {
    const reg = grid.regions[id];
    assert.equal(reg.areaM2, reg.cells * cellM * cellM, `${id} 的 areaM2 应等于 cells × regionCellM²`);
  }
}));

test('3b. 目标格数：数据里 targetAreaM2 推出的格数（ceil(目标面积 ÷ regionCellM²)）与叶子区域的 cells 一致', () => withIsolatedRepo(async (copy) => {
  const grid = built(copy);
  const cellM = S.regionCellMOfRules();
  const rowSet = new Set(grid.rows);
  const hasChildInRows = (id) => grid.rows.some((r) => S.PLACE_ROWS[r]?.parent === id);
  const targets = Object.keys(S.PLACE_ROWS).filter((id) => S.PLACE_ROWS[id].targetAreaM2 !== undefined);
  let checked = 0;
  for (const id of targets) {
    if (!rowSet.has(id) || hasChildInRows(id)) continue; // 父行吸收剩余格（卷五:490），只核叶子区域
    const want = Math.ceil(S.PLACE_ROWS[id].targetAreaM2 / (cellM * cellM));
    assert.equal(grid.regions[id].cells, want, `${id} 的 cells 应为 ceil(${S.PLACE_ROWS[id].targetAreaM2} ÷ ${cellM}²) = ${want}`);
    checked++;
  }
  assert.ok(checked > 0, '前提：数据中应有可核的叶子区域（带 targetAreaM2 且在产物 rows 内）');
}));
