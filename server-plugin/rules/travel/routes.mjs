// 步行路网（李白 12-03 裁定 Q1 甲）：地理单一数据源 world/geo/routes.json（在 world/rules/registry.json 登记为 routes，随登记表读进 doc_data）。两端都是地点行、通行方式含步行步态所列方式的边才进图，路是双向的；
// 加权长度 = lengthKm × terrainMultiplier（rules.travel.routeLengthUnitM 把长度单位换成米）；封路季（closedSeasons 是季节行的 order）只判候选最短路上实际经过、写了封路季的边：边两端当日的季节任一落在封路季即不可通行，任一端季节读不出（没有气象单元）即返回 {unknown}、不猜通断（见下一段）；封着的剔掉后重找绕行路。
// 阶段性简化（总纲 1.3.3；李白 2026-12-06 裁定，取代 #112「读不出季节就显式报错、walkable 不吞」的口径）：封路边的端点读不出季节（外省还没建气象单元）时，roadBetween 返回 {unknown}，trip.mjs 显式拒行 why_road_season_unknown，walkable 为假；已建气象单元（填了气候数据）的郡，封路边端点缺 seasonScheme 由 checkRouteSeasons 在装配期拦截。原因与前置依赖：外省气象单元与气候数据还没建（需真实气候文献，不编造）；退场里程碑：外省气象单元建成后，未知分支改为按实际季节判通断，并删去此段。
// 端点不在地点树里的边是外郡或未入 place 维度的地理边：现在不进图。
// 阶段性简化（李白 12-03 第三轮裁定，总纲 1.3.3）：C 聚落间按驻地到驻地的抽象边走（trip.mjs#acrossRoad）——原因：只有聚落内部有 1 米足迹格，野外连续立体格网与分层寻路未建；
//   退场：野外连续地形格网与分层跨区寻路验收落地时拆除抽象边拼接。D 端点未导入 place 维度的边不进图——原因：指向 world/geo/locations.json 里尚未导入本郡 place.json 的外郡与遗迹地点；
//   退场：分批导入后自动入图，九省三十一郡导齐后改为端点缺失加载即报错。
// 全程整数定点，不认任何地点代号。
import { KernelError } from '../../kernel/errors.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { fixedUnits, fixedScale } from '../../kernel/det-math.mjs';
import { ruleValue, worldMemo } from '../load/registry.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { vocabEntry } from '../economy/ledger.mjs';
import { envAt, weatherCellOf as cellOf } from '../time_env/env.mjs';
import { systemTimeView } from '../time_env/calendar.mjs';

/** @typedef {import('../time_env/env.mjs').EnvEngine & import('../economy/ledger.mjs').LedgerEngine & {bake: {placeTree: {parentOf: ReadonlyMap<string, string | null>}}}} RouteEngine */
/** 一条边：去向、加权长度（定点平方标度下的"长度单位"）、封路季序号。 @typedef {Readonly<{to: string, length: bigint, closed: readonly number[]}>} Edge */

const TRAVEL = 'travel';
const MODE = 'routeMode';
const UNIT_M = 'routeLengthUnitM';
const SEASON_FAMILY = 'season';
const SEASON_KEY = 'env.season';

/** 封路季的边端点读不出季节（那里没有气象单元）：不猜通断，由 roadBetween 收成结构化的「未知」，不当崩溃抛出。 */
class SeasonUnknown extends Error {
  /** @param {string} place @param {readonly string[]} gaps */
  constructor(place, gaps) { super(`season at ${place} unknown, cannot tell whether a seasonally closed route is open: ${gaps.join(', ')}`); this.place = place; this.gaps = gaps; }
}
const GRAPH_MEMO = 'rules/travel/routes.mjs#graph';
const DIST_MEMO = 'rules/travel/routes.mjs#distances';

/** 路网邻接表（只由世界数据推出）。坏行（缺端点、方式、长度、倍率或封路季不是整数）构图时即报。 @param {RouteEngine} engine @returns {Map<string, Edge[]>} */
function graphOf(engine) {
  return worldMemo(engine.docData, [GRAPH_MEMO], () => {
    const mode = String(ruleValue(engine.docData, TRAVEL, MODE));
    const rows = Object(Object(engine.docData).tableDocs).routes;
    if (!Array.isArray(rows)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'routes table must be a list of route rows');
    /** @type {Map<string, Edge[]>} */
    const out = new Map();
    for (const row of rows) {
      const r = Object(row);
      const named = (/** @type {unknown} */ v) => typeof v === 'string' && v.length > 0;
      if (!named(r.from) || !named(r.to) || !Array.isArray(r.modes)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `route ${String(r.id)}: needs from, to and modes`);
      if (!r.modes.includes(mode)) continue;
      const nonNegative = (/** @type {unknown} */ v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
      if (!nonNegative(r.lengthKm) || !nonNegative(r.terrainMultiplier) || !Array.isArray(r.closedSeasons) || !r.closedSeasons.every((/** @type {unknown} */ s) => Number.isInteger(s))) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `route ${String(r.id)}: needs lengthKm, terrainMultiplier and integer closedSeasons`);
      const [from, to] = [String(r.from), String(r.to)];
      if (!engine.bake.placeTree.parentOf.has(from) || !engine.bake.placeTree.parentOf.has(to)) continue;
      const length = fixedUnits(r.lengthKm) * fixedUnits(r.terrainMultiplier);
      for (const [a, b] of [[from, to], [to, from]]) out.set(a, [...(out.get(a) ?? []), { to: b, length, closed: r.closedSeasons }]);
    }
    return out;
  });
}

/** minute 那一刻各地的季节序号读口（一次寻路内记住）；读不出即报错。 @param {RouteEngine} engine @param {object} state @param {number} minute @returns {(place: string) => number} */
function seasonOrders(engine, state, minute) {
  /** @type {Map<string, number>} */
  const seen = new Map();
  return (place) => {
    let order = seen.get(place);
    if (order === undefined) {
      const fact = envAt(engine, state, place, minute)[SEASON_KEY];
      if (fact?.known !== true) throw new SeasonUnknown(place, fact === undefined ? [] : [...fact.gaps]);
      order = Number(Object(vocabEntry(engine, SEASON_FAMILY, String(Object(fact.value).season))).order);
      seen.set(place, order);
    }
    return order;
  };
}

/**
 * kernelApi checkRouteSeasons：装配期（rules/load/mount.mjs）核路网里写了封路季的边——端点已落在某个天气单元之内的，那个单元必须填了 seasonScheme，否则开局即拒（数据缺口在加载期暴露，不留到寻路时）。
 * “已建”指单元填了气候数据（有 phaseOffset 或 termScheme）；端点没有天气单元、或单元还是空壳（外省尚未建气象数据）的不在此核，寻路时按未知处理（roadBetween 返回 {unknown}）。
 * @param {RouteEngine & import('../time_env/env.mjs').EnvEngine} engine
 */
export function checkRouteSeasons(engine) {
  const rows = Object(Object(engine.registry.tables.get(engine.bake.placeTree.kind)).rows);
  for (const [from, edges] of graphOf(engine)) {
    for (const e of edges.filter((x) => x.closed.length > 0)) {
      for (const place of [from, e.to]) {
        const cell = cellOf(engine, place);
        const built = cell !== null && ['phaseOffset', 'termScheme'].some((d) => Object(rows[cell])[d] !== undefined);
        if (cell !== null && built && typeof Object(rows[cell]).seasonScheme !== 'string') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `route ${from} - ${e.to} is closed in some seasons, but its weather cell ${cell} (covering ${place}) has no seasonScheme`);
      }
    }
  }
}

/**
 * 不看季节、只跳过 locked 里的边的 from→to Dijkstra（同距先扩代号靠前者；同长到达同一点时，保留先定下的前驱）：
 * 走得到返回长度、途经地点（含两端）与依次经过的边，否则 null。
 * @param {Map<string, Edge[]>} graph @param {string} from @param {string} to @param {ReadonlySet<Edge>} locked @returns {{length: bigint, path: string[], edges: Edge[]} | null}
 */
function dijkstra(graph, from, to, locked) {
  /** @type {Set<string>} */
  const done = new Set();
  const todo = new Map([[from, 0n]]);
  /** @type {Map<string, {at: string, edge: Edge}>} */
  const prev = new Map();
  while (todo.size > 0) {
    let at = '';
    let best = -1n;
    for (const [id, d] of todo) if (best < 0n || d < best || (d === best && id < at)) [at, best] = [id, d];
    if (at === to) {
      const path = [to];
      /** @type {Edge[]} */
      const edges = [];
      for (let p = prev.get(to); p !== undefined; p = prev.get(p.at)) {
        path.unshift(p.at);
        edges.unshift(p.edge);
      }
      return { length: best, path, edges };
    }
    todo.delete(at);
    done.add(at);
    for (const e of graph.get(at) ?? []) {
      const next = best + e.length;
      if (locked.has(e) || done.has(e.to) || next >= (todo.get(e.to) ?? next + 1n)) continue;
      todo.set(e.to, next);
      prev.set(e.to, { at, edge: e });
    }
  }
  return null;
}

/**
 * 从 from 走到 to 此刻可走的最短路：先找最短路，只核它经过的边里写了封路季的（两端任一落在封路季即记为封着、剔掉重找）；
 * 两端季节读不出即由 orderAt 报错。走不到为 null。lengths 是依次经过的各条边的加权长度（与 path 相邻两点对位）。
 * @param {Map<string, Edge[]>} graph @param {string} from @param {string} to @param {(place: string) => number} orderAt @returns {{length: bigint, path: string[], lengths: bigint[]} | null}
 */
function shortest(graph, from, to, orderAt) {
  /** @type {Set<Edge>} */
  const locked = new Set();
  for (;;) {
    const found = dijkstra(graph, from, to, locked);
    if (found === null) return null;
    const shut = found.edges.filter((e, i) => e.closed.length > 0 && [found.path[i], e.to].map(orderAt).some((order) => e.closed.includes(order)));
    if (shut.length === 0) return { length: found.length, path: found.path, lengths: found.edges.map((e) => e.length) };
    for (const e of shut) locked.add(e);
  }
}

/** 路网上与 place 直接相连（一条步行边）的地点。 @param {RouteEngine} engine @param {string} place @returns {string[]} */
export const adjacentByRoad = (engine, place) => (graphOf(engine).get(place) ?? []).map((e) => e.to);

/**
 * from 走路网到 to 的最短路（按 minute 那一刻各地的季节，缺省即此刻）：metres 是米数（定点标度 fixedScale），path 是途经地点（含两端），
 * marks 是走到 path 各点时已走的米数（与 path 对位，首项 0、末项即 metres）；走不到为 null。只读。
 * 最短路经过的封路季边，端点读不出季节（没有气象单元）时不猜通断，返回 {unknown: 缺口}，调用方当「暂时说不准能不能走」处理，不是崩溃也不是走不到。
 * 同一份状态里可以同时问启程和中断两刻的路。非当前时刻按季节判定的日界分格。当前时刻随时钟写入而变，
 * 沿用一格并在状态变化后核对沿途季节，同季跨日仍复用原路（与 minuteMemo 的此刻槽同理）。
 * @param {RouteEngine} engine @param {object} state @param {string} from @param {string} to @param {number} [minute]
 * @returns {{metres: bigint, path: string[], marks: bigint[], unknown?: undefined} | {unknown: readonly string[], metres?: undefined, path?: undefined, marks?: undefined} | null}
 */
export function roadBetween(engine, state, from, to, minute = clockMinute(engine, state)) {
  const graph = graphOf(engine);
  /** @type {{found: {length: bigint, path: string[], lengths: bigint[]} | null, read: Map<string, number>}} */
  let memo;
  try {
    const day = minute === clockMinute(engine, state) ? 'now' : systemTimeView(engine, minute).day;
    memo = stateMemo(state, engine, [DIST_MEMO, from, to, day], () => {
      const orderAt = seasonOrders(engine, state, minute);
      /** @type {Map<string, number>} */
      const read = new Map();
      const path = shortest(graph, from, to, (place) => { const order = orderAt(place); read.set(place, order); return order; });
      return { found: path, read };
    }, [['genesis']], { valid: ({ read }) => { const orderAt = seasonOrders(engine, state, minute); return [...read].every(([place, order]) => orderAt(place) === order); } });
  } catch (e) {
    if (e instanceof SeasonUnknown) return { unknown: e.gaps };
    throw e;
  }
  const { found } = memo;
  if (found === null) return null;
  const unitM = fixedUnits(Number(ruleValue(engine.docData, TRAVEL, UNIT_M)));
  const scale = fixedScale();
  const metresOf = (/** @type {bigint} */ length) => (length * unitM) / (scale * scale);
  /** @type {bigint[]} */
  const marks = [0n];
  let walked = 0n;
  for (const length of found.lengths) { walked += length; marks.push(metresOf(walked)); }
  return { metres: metresOf(found.length), path: found.path, marks };
}
