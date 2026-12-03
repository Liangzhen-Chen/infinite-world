// 步行路网坏行构图即报（rules/travel/routes.mjs）：真实世界数据，只在内存里改坏一条步行边，经路网读口构图，不静默跳过。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { adjacentByRoad } from '../../server-plugin/rules/travel/routes.mjs';
import { bootRaw } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

/** 把第一条步行边照 spoil 改坏后开局，返回读它起点邻接的动作。 */
function reading(spoil) {
  const root = testTempRoot('routes-rows-');
  ROOTS.push(root);
  let from = '';
  const g = bootRaw((world) => {
    const row = world.tableDocs.routes.find((r) => r.modes.includes('walk'));
    from = row.from;
    spoil(row);
  }, root);
  return () => adjacentByRoad(g.engine, from);
}

test('好数据构得出图', () => {
  assert.ok(reading(() => {})().length > 0);
});

for (const [name, spoil] of [
  ['缺 from', (r) => { delete r.from; }],
  ['to 是空串', (r) => { r.to = ''; }],
  ['缺 modes', (r) => { delete r.modes; }],
  ['modes 不是列表', (r) => { r.modes = 'walk'; }],
  ['封路季不是整数', (r) => { r.closedSeasons = ['3']; }],
  ['封路季是小数', (r) => { r.closedSeasons = [0.5]; }],
]) {
  test(`坏行即报：${name}`, () => {
    assert.throws(reading(spoil), (e) => Object(e).code === 'E-DIM-STRUCT-FIELD');
  });
}
