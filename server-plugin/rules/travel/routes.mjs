// 步行路网（李白 12-03 裁定 Q1 甲）：地理单一数据源 world/geo/routes.json（在 world/rules/registry.json 登记为 routes，随登记表读进 doc_data）。两端都是地点行、通行方式含步行步态所列方式的边才进图，路是双向的；
// 加权长度 = lengthKm × terrainMultiplier（rules.travel.routeLengthUnitM 把长度单位换成米）；封路季（closedSeasons 是季节行的 order）只对写了封路季的边按需判：边两端当日的季节任一落在封路季即不可通行，任一端季节读不出即报 E-DIM-UNKNOWN-READ，不猜通断。
// 端点不在地点树里的边是外郡或未入 place 维度的地理边：现在不进图。
// 阶段性简化（李白 12-03 第三轮裁定，总纲 1.3.3）：C 聚落间按驻地到驻地的抽象边走（trip.mjs#acrossRoad）——原因：只有聚落内部有 1 米足迹格，野外连续立体格网与分层寻路未建；
//   退场：野外连续地形格网与分层跨区寻路验收落地时拆除抽象边拼接。D 端点未导入 place 维度的边不进图——原因：指向 world/geo/locations.json 里尚未导入本郡 place.json 的外郡与遗迹地点；
//   退场：分批导入后自动入图，九省三十一郡导齐后改为端点缺失加载即报错。
// 全程整数定点，不认任何地点代号。
import { KernelError } from '../../kernel/errors.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { fixedUnits, fixedScale } from '../../kernel/det-math.mjs';
import { ruleValue, worldMemo } from '../load/registry.mjs';
import { vocabEntry } from '../economy/ledger.mjs';
import { envAt } from '../time_env/env.mjs';
import { systemTimeView } from '../time_env/calendar.mjs';

/** @typedef {import('../time_env/env.mjs').EnvEngine & import('../economy/ledger.mjs').LedgerEngine & {bake: {placeTree: {parentOf: ReadonlyMap<string, string | null>}}}} RouteEngine */
/** 一条边：去向、加权长度（定点平方标度下的"长度单位"）、封路季序号。 @typedef {Readonly<{to: string, length: bigint, closed: readonly number[]}>} Edge */

const TRAVEL = 'travel';
const MODE = 'routeMode';
const UNIT_M = 'routeLengthUnitM';
const SEASON_FAMILY = 'season';
const SEASON_KEY = 'env.season';
const UNKNOWN_SEASON = 'E-DIM-UNKNOWN-READ';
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

/** 此刻各地的季节序号读口（一次寻路内记住）；读不出即报错。 @param {RouteEngine} engine @param {object} state @returns {(place: string) => number} */
function seasonOrders(engine, state) {
  const minute = clockMinute(engine, state);
  /** @type {Map<string, number>} */
  const seen = new Map();
  return (place) => {
    let order = seen.get(place);
    if (order === undefined) {
      const fact = envAt(engine, state, place, minute)[SEASON_KEY];
      if (fact?.known !== true) throw new KernelError(UNKNOWN_SEASON, {}, `season at ${place} unknown, cannot tell whether a seasonally closed route is open: ${String(fact?.gaps.join(', '))}`);
      order = Number(Object(vocabEntry(engine, SEASON_FAMILY, String(Object(fact.value).season))).order);
      seen.set(place, order);
    }
    return order;
  };
}

/** 不论季节，路网上从 from 连不连得到 to（连都连不到就不必判任何封路季）。 @param {Map<string, Edge[]>} graph @param {string} from @param {string} to @returns {boolean} */
function linked(graph, from, to) {
  const seen = new Set([from]);
  for (const at of seen) for (const e of graph.get(at) ?? []) seen.add(e.to);
  return seen.has(to);
}

/**
 * 从 from 走到 to 的最短加权长度（Dijkstra，到达 to 即止，只判用得着的边的封路季；各处按（离出发处的加权长度，地点代号）从小到大定下，同长的几条路保留先定下来的那个前驱，后来同长的不替换）：
 * 走得到返回长度与途经地点（含两端），否则 null。
 * @param {Map<string, Edge[]>} graph @param {string} from @param {string} to @param {(place: string) => number} orderAt @returns {{length: bigint, path: string[]} | null}
 */
function shortest(graph, from, to, orderAt) {
  if (!linked(graph, from, to)) return null;
  /** @type {Set<string>} */
  const done = new Set();
  const todo = new Map([[from, 0n]]);
  /** @type {Map<string, string>} */
  const prev = new Map();
  while (todo.size > 0) {
    let at = '';
    let best = -1n;
    for (const [id, d] of todo) if (best < 0n || d < best || (d === best && id < at)) [at, best] = [id, d];
    if (at === to) {
      const path = [to];
      for (let p = prev.get(to); p !== undefined; p = prev.get(p)) path.unshift(p);
      return { length: best, path };
    }
    todo.delete(at);
    done.add(at);
    for (const e of graph.get(at) ?? []) {
      const next = best + e.length;
      if (done.has(e.to) || next >= (todo.get(e.to) ?? next + 1n)) continue;
      if (e.closed.length > 0 && [at, e.to].map(orderAt).some((order) => e.closed.includes(order))) continue;
      todo.set(e.to, next);
      prev.set(e.to, at);
    }
  }
  return null;
}

/** 路网上与 place 直接相连（一条步行边）的地点。 @param {RouteEngine} engine @param {string} place @returns {string[]} */
export const adjacentByRoad = (engine, place) => (graphOf(engine).get(place) ?? []).map((e) => e.to);

/**
 * from 走路网到 to 的最短路（按当日各地季节；结果按两端与当日记住）：metres 是米数（定点标度 fixedScale），path 是途经地点（含两端）；走不到为 null。只读。
 * @param {RouteEngine} engine @param {object} state @param {string} from @param {string} to @returns {{metres: bigint, path: string[]} | null}
 */
export function roadBetween(engine, state, from, to) {
  const graph = graphOf(engine);
  const { day } = systemTimeView(engine, clockMinute(engine, state));
  const found = worldMemo(engine.docData, [DIST_MEMO, from, to, day], () => shortest(graph, from, to, seasonOrders(engine, state)));
  if (found === null) return null;
  const unitM = fixedUnits(Number(ruleValue(engine.docData, TRAVEL, UNIT_M)));
  const scale = fixedScale();
  return { metres: (found.length * unitM) / (scale * scale), path: found.path };
}
