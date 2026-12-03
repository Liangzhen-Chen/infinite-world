// 步行路网（李白 12-03 裁定 Q1 甲）：地理单一数据源 world/geo/routes.json（在 world/rules/registry.json 登记为 routes，随登记表读进 doc_data）。两端都是地点行、通行方式含步行步态所列方式的边才进图，路是双向的；
// 加权长度 = lengthKm × terrainMultiplier（rules.travel.routeLengthUnitM 把长度单位换成米）；封路季（closedSeasons 是季节行的 order）按出发处当时的季节判，季节读不出时有封路季的边一律不走。
// 端点不在地点树里的边是外郡或未入 place 维度的地理边：现在不进图，待端点入表后自动入图。全程整数定点，不认任何地点代号。
import { KernelError } from '../../kernel/errors.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { fixedUnits, fixedScale } from '../../kernel/det-math.mjs';
import { ruleValue, worldMemo } from '../load/registry.mjs';
import { vocabEntry } from '../economy/ledger.mjs';
import { envAt } from '../time_env/env.mjs';

/** @typedef {import('../time_env/env.mjs').EnvEngine & import('../economy/ledger.mjs').LedgerEngine & {bake: {placeTree: {parentOf: ReadonlyMap<string, string | null>}}}} RouteEngine */
/** 一条边：去向、加权长度（定点平方标度下的"长度单位"）、封路季序号。 @typedef {Readonly<{to: string, length: bigint, closed: readonly number[]}>} Edge */

const TRAVEL = 'travel';
const MODE = 'routeMode';
const UNIT_M = 'routeLengthUnitM';
const SEASON_FAMILY = 'season';
const SEASON_KEY = 'env.season';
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

/** 出发处此刻的季节序号；读不出为 null。 @param {RouteEngine} engine @param {object} state @param {string} place @returns {number | null} */
function seasonOrder(engine, state, place) {
  const season = envAt(engine, state, place, clockMinute(engine, state))[SEASON_KEY]?.value;
  return season === null || season === undefined ? null : Number(Object(vocabEntry(engine, SEASON_FAMILY, String(Object(season).season))).order);
}

/** 从 from 出发、此季可走的最短加权长度（Dijkstra；同距按地点代号序先扩，故同长的几条路取途经点代号靠前的那条）：done 是各处长度，prev 是各处在所选路上的前一处。 @param {Map<string, Edge[]>} graph @param {string} from @param {number | null} season @returns {{done: Map<string, bigint>, prev: Map<string, string>}} */
function shortest(graph, from, season) {
  const open = (/** @type {Edge} */ e) => e.closed.length === 0 || (season !== null && !e.closed.includes(season));
  /** @type {Map<string, bigint>} */
  const done = new Map();
  const todo = new Map([[from, 0n]]);
  /** @type {Map<string, string>} */
  const prev = new Map();
  while (todo.size > 0) {
    let at = '';
    let best = -1n;
    for (const [id, d] of todo) if (best < 0n || d < best || (d === best && id < at)) [at, best] = [id, d];
    todo.delete(at);
    done.set(at, best);
    for (const e of graph.get(at) ?? []) {
      const next = best + e.length;
      if (open(e) && !done.has(e.to) && next < (todo.get(e.to) ?? next + 1n)) {
        todo.set(e.to, next);
        prev.set(e.to, at);
      }
    }
  }
  return { done, prev };
}

/** 路网上与 place 直接相连（一条步行边）的地点。 @param {RouteEngine} engine @param {string} place @returns {string[]} */
export const adjacentByRoad = (engine, place) => (graphOf(engine).get(place) ?? []).map((e) => e.to);

/** 从 from 出发、按此刻季节的寻路结果（按出发处与季节记住）。 @param {RouteEngine} engine @param {object} state @param {string} from */
function routesFrom(engine, state, from) {
  const graph = graphOf(engine);
  const season = seasonOrder(engine, state, from);
  return worldMemo(engine.docData, [DIST_MEMO, from, String(season)], () => shortest(graph, from, season));
}

/**
 * from 到 to 所选那条路的途经地点（含两端）；走不到为 null。只读，与 roadFrom 同一份寻路结果。
 * @param {RouteEngine} engine @param {object} state @param {string} from @param {string} to @returns {string[] | null}
 */
export function roadPath(engine, state, from, to) {
  const { done, prev } = routesFrom(engine, state, from);
  if (!done.has(to)) return null;
  const path = [to];
  for (let at = prev.get(to); at !== undefined; at = prev.get(at)) path.unshift(at);
  return path;
}

/**
 * from 走路网到各处的最短米数（定点标度 fixedScale）。
 * @param {RouteEngine} engine @param {object} state @param {string} from @returns {(to: string) => bigint | null}
 */
export function roadFrom(engine, state, from) {
  const lengths = routesFrom(engine, state, from).done;
  const unitM = fixedUnits(Number(ruleValue(engine.docData, TRAVEL, UNIT_M)));
  const scale = fixedScale();
  return (to) => {
    const d = lengths.get(to);
    return d === undefined ? null : (d * unitM) / (scale * scale);
  };
}
