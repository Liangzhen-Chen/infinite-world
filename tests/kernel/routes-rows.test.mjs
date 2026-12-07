// 步行路网坏行构图即报（rules/travel/routes.mjs）：真实世界数据，只在内存里改坏一条步行边，经路网读口构图，不静默跳过。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { adjacentByRoad, roadBetween } from '../../server-plugin/rules/travel/routes.mjs';
import { envAt } from '../../server-plugin/rules/time_env/env.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { fixedUnits } from '../../server-plugin/kernel/det-math.mjs';
import { astroView, minutesPerDay } from '../../server-plugin/rules/time_env/calendar.mjs';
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
    // 坏行在装配期（路网封路季核对读全表）就报，不等到第一次寻路（12-06：加载期报错）。
    assert.throws(() => reading(spoil)(), (e) => Object(e).code === 'E-DIM-STRUCT-FIELD');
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
  return { g, road, metres: (from, to) => road(from, to)?.metres ?? null, path: (from, to) => road(from, to)?.path ?? null };
}

test('按加权长度选路：公里数短而地形难的直路让给绕行', () => {
  // 直路 10 km × 3 = 30；绕行 (8 + 8) × 1 = 16。
  const { metres } = net([edge(A, B, 10, 3), edge(A, C, 8), edge(C, B, 8)]);
  assert.equal(metres(A, B), fixedUnits(16000));
});

test('同长的两条路：走先定下来的那个前驱（两个中间点同远，同远按代号先定），与边的书写次序无关', () => {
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

test('写了封路季的边，端点季节读不出即返回结构化的未知（不猜通断、不崩）；没写封路季照走', () => {
  assert.equal(net([edge(A, FAR, 1)]).metres(A, FAR), fixedUnits(1000));
  const { road } = net([edge(A, FAR, 1, 1, [0])]);
  const r = road(A, FAR);
  assert.ok(r !== null && r.unknown !== undefined && r.unknown.length > 0 && r.metres === undefined, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));
});

/**
 * 另开一局：给另一个天气单元同一节律方案与 offset 相位差（做法同 s2-t1 的本地节律用例），路网换成 edges(那个单元)。
 * @returns {{g: ReturnType<typeof bootRaw>, other: string, orderAt: (place: string) => number}}
 */
function twoCells(offset, edges) {
  const root = testTempRoot('routes-cell-');
  ROOTS.push(root);
  let other = '';
  const g = bootRaw((world) => {
    const rows = Object(tableOfKind(world, 'place')).rows;
    const cls = Object(world.tableDocs.season).rows.find((r) => r.key === 'cellClass').value;
    const cells = Object.keys(rows).filter((k) => (rows[k].classes ?? []).includes(cls)).sort();
    const home = String(cells.find((k) => k === rows[A].parent));
    other = String(cells.find((k) => k !== home && rows[k].seasonScheme === undefined));
    Object.assign(rows[other], { phaseOffset: offset, seasonScheme: rows[home].seasonScheme, termScheme: rows[home].termScheme });
    world.tableDocs.routes = edges(other);
  }, root);
  const orderAt = (place) => {
    const season = String(Object(envAt(g.engine, g.state, place, clockMinute(g.engine, g.state))['env.season'].value).season);
    return Object(g.engine.vocab).families.season.entries[season].order;
  };
  return { g, other, orderAt };
}

test('起点不在封路季而终点在：这条边不走（有别路就绕，没有就走不到）', () => {
  const half = { num: 1, den: 2 };
  const probe = twoCells(half, () => []);
  const there = probe.orderAt(probe.other);
  assert.notEqual(there, probe.orderAt(A), '前提：两端此刻不同季');
  const shut = (to) => edge(A, to, 1, 1, [there]);
  const only = twoCells(half, (to) => [shut(to)]);
  assert.equal(roadBetween(only.g.engine, only.g.state, A, only.other), null);
  const detour = twoCells(half, (to) => [shut(to), edge(A, C, 8), edge(C, to, 8)]);
  assert.deepEqual(roadBetween(detour.g.engine, detour.g.state, A, detour.other)?.path, [A, C, detour.other]);
});

test('跨日入季：同一局里前一天走得通的路，次日到了封路季就走不通（结果按当日记，不串）', () => {
  // 相位差取得让那个单元明天起始时恰好进入下一季（四季各占一年的四分之一），今天还在上一季。
  const plain = twoCells({ num: 0, den: 1 }, () => []);
  const perDay = minutesPerDay(plain.g.engine);
  const tomorrow = (Math.floor(clockMinute(plain.g.engine, plain.g.state) / perDay) + 1) * perDay;
  const sun = astroView(plain.g.engine).solarPhase(tomorrow);
  const seasonsPerYear = Object.keys(Object(plain.g.engine.vocab).families.season.entries).length;
  const den = sun.den * seasonsPerYear;
  const offset = { num: ((sun.den - sun.num * seasonsPerYear) % den + den) % den, den };
  const probe = twoCells(offset, () => []);
  const today = probe.orderAt(probe.other);
  assert.equal(probe.g.advance(tomorrow - clockMinute(probe.g.engine, probe.g.state)).ok, true);
  const next = probe.orderAt(probe.other);
  assert.notEqual(next, today, '前提：次日换季');
  const { g, other } = twoCells(offset, (to) => [edge(A, to, 1, 1, [next])]);
  assert.deepEqual(roadBetween(g.engine, g.state, A, other)?.path, [A, other]);
  assert.equal(g.advance(tomorrow - clockMinute(g.engine, g.state)).ok, true);
  assert.equal(roadBetween(g.engine, g.state, A, other), null);
});

test('封路边只核最短路上经过的：路外的缺季封路边不报错', () => {
  // 默认世界：王都方向另有两端季节读不出的封路边，但去王都的最短路不经过它们。
  const root = testTempRoot('routes-capital-');
  ROOTS.push(root);
  const g = bootRaw(() => {}, root);
  const way = roadBetween(g.engine, g.state, 'bld_bs_boat', 'loc_capital');
  assert.ok(way !== null && way.metres > 0n);
  // 手造：缺季封路边比目的地近、会被扩展到，但不在路上。
  const { path } = net([edge(A, B, 10), edge(A, C, 1), edge(C, FAR, 1, 1, [0])]);
  assert.deepEqual(path(A, B), [A, B]);
});

test('最短路连着两条封着的边：逐条剔掉后走得通的那条绕行', () => {
  const probe = net([]).g;
  const season = String(Object(envAt(probe.engine, probe.state, A, clockMinute(probe.engine, probe.state))['env.season'].value).season);
  const now = Object(probe.engine.vocab).families.season.entries[season].order;
  const { path, metres } = net([edge(A, B, 1, 1, [now]), edge(A, D, 2, 1, [now]), edge(D, B, 1), edge(A, C, 8), edge(C, B, 8)]);
  assert.deepEqual(path(A, B), [A, C, B]);
  assert.equal(metres(A, B), fixedUnits(16000));
});
