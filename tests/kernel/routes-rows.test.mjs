// 步行路网坏行构图即报（rules/travel/routes.mjs）：真实世界数据，只在内存里改坏一条步行边，经路网读口构图，不静默跳过。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { adjacentByRoad, roadBetween } from '../../server-plugin/rules/travel/routes.mjs';
import { envAt } from '../../server-plugin/rules/time_env/env.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { fixedUnits } from '../../server-plugin/kernel/det-math.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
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

const [A, B, C, D] = ['loc_bs', 'loc_bs_yupo', 'loc_bs_weiting', 'loc_bs_liquan'];
const edge = (from, to, lengthKm, terrainMultiplier = 1, closedSeasons = []) => ({ id: `t_${from}_${to}`, from, to, lengthKm, terrainMultiplier, modes: ['walk'], closedSeasons });

/** 只用给定的边开局，返回 {g, metres(from, to)}（米，定点；走不到为 null）。 */
function net(edges) {
  const root = testTempRoot('routes-net-');
  ROOTS.push(root);
  const g = bootRaw((world) => { world.tableDocs.routes = edges; }, root);
  const road = (from, to) => roadBetween(g.engine, g.state, from, to);
  return { g, metres: (from, to) => road(from, to)?.metres ?? null, path: (from, to) => road(from, to)?.path ?? null };
}

test('按加权长度选路：公里数短而地形难的直路让给绕行', () => {
  // 直路 10 km × 3 = 30；绕行 (8 + 8) × 1 = 16。
  const { metres } = net([edge(A, B, 10, 3), edge(A, C, 8), edge(C, B, 8)]);
  assert.equal(metres(A, B), fixedUnits(16000));
});

test('同长的两条路：走途经点代号靠前的那条，与边的书写次序无关', () => {
  const [first, second] = [C, D].sort();
  const edges = [edge(A, C, 5), edge(C, B, 5), edge(A, D, 5), edge(D, B, 5)];
  assert.notEqual(first, second);
  for (const rows of [edges, [...edges].reverse()]) {
    const { metres, path } = net(rows);
    assert.equal(metres(A, B), fixedUnits(10000));
    assert.deepEqual(path(A, B), [A, first, B]);
  }
});

test('封路季的边不走；不在封路季照走', () => {
  const probe = net([]).g;
  const season = String(Object(envAt(probe.engine, probe.state, A, clockMinute(probe.engine, probe.state))['env.season'].value).season);
  const seasons = Object(probe.engine.vocab).families.season.entries;
  const now = seasons[season].order;
  const others = Object.values(seasons).map((e) => Object(e).order).filter((o) => o !== now);
  const around = [edge(A, C, 8), edge(C, B, 8)];
  assert.equal(net([edge(A, B, 1, 1, [now]), ...around]).metres(A, B), fixedUnits(16000));
  assert.equal(net([edge(A, B, 1, 1, others), ...around]).metres(A, B), fixedUnits(1000));
  assert.equal(net([edge(A, B, 1, 1, [now])]).metres(A, B), null);
});

test('端点不在 place 维度的边：不抛错、不进图', () => {
  const away = 'loc_not_in_place_table';
  const { g, metres } = net([edge(A, B, 10), edge(A, away, 1), edge(away, B, 1), edge(C, away, 1)]);
  assert.deepEqual(adjacentByRoad(g.engine, A), [B]);
  assert.deepEqual(adjacentByRoad(g.engine, away), []);
  assert.deepEqual(adjacentByRoad(g.engine, C), []);
  assert.equal(metres(A, B), fixedUnits(10000));
  assert.equal(metres(A, away), null);
});

const FAR = 'loc_far_tongji';

test('写了封路季的边，端点季节读不出即报错；没写封路季照走', () => {
  assert.equal(net([edge(A, FAR, 1)]).metres(A, FAR), fixedUnits(1000));
  const { metres } = net([edge(A, FAR, 1, 1, [0])]);
  assert.throws(() => metres(A, FAR), (e) => Object(e).code === 'E-DIM-UNKNOWN-READ');
});

test('起点不在封路季而终点在：这条边不走（有别路就绕，没有就走不到）', () => {
  const root = testTempRoot('routes-cell-');
  ROOTS.push(root);
  let other = '';
  /** 另一个天气单元给同一节律方案、相位差半年（做法同 s2-t1 的本地节律用例）。 */
  const boot = (edges) => bootRaw((world) => {
    const rows = Object(tableOfKind(world, 'place')).rows;
    const cls = Object(world.tableDocs.season).rows.find((r) => r.key === 'cellClass').value;
    const cells = Object.keys(rows).filter((k) => (rows[k].classes ?? []).includes(cls)).sort();
    const home = String(cells.find((k) => k === rows[A].parent));
    other = String(cells.find((k) => k !== home && rows[k].seasonScheme === undefined));
    Object.assign(rows[other], { phaseOffset: { num: 1, den: 2 }, seasonScheme: rows[home].seasonScheme, termScheme: rows[home].termScheme });
    world.tableDocs.routes = edges(other);
  }, root);
  const orderAt = (g, place) => {
    const season = String(Object(envAt(g.engine, g.state, place, clockMinute(g.engine, g.state))['env.season'].value).season);
    return Object(g.engine.vocab.families.season).entries[season].order;
  };
  const probe = boot(() => []);
  const there = orderAt(probe, other);
  assert.notEqual(there, orderAt(probe, A), '前提：两端此刻不同季');
  const shut = (to) => edge(A, to, 1, 1, [there]);
  const only = boot((to) => [shut(to)]);
  assert.equal(roadBetween(only.engine, only.state, A, other), null);
  const detour = boot((to) => [shut(to), edge(A, C, 8), edge(C, to, 8)]);
  assert.deepEqual(roadBetween(detour.engine, detour.state, A, other)?.path, [A, C, other]);
});
