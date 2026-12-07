// 聚落内往返（ALIVE-1 PR-A 接口稿 §4；李白裁定 F5、P11：往返合计后向上取整到整分钟）。
// localTrip(engine, state, {subject, place, returnExtraKg}) → 往返分钟数：subject 从当前位置走到 place 的真实位置再走回来，去程按空手现有负重、回程再加 returnExtraKg。
// 同一聚落的判定只用 governorOf 与 isSettlementOrg（rules/polity/govern.mjs）：两端有主、同一组织、且该组织是聚落组织；否则 E-ACT-PRECONDITION（不瞬移、不改 pos、不记行程）。
// 位置：起点是 subject 的 pos；终点是 place 的真实位置——有建筑足迹的取足迹里离起点最近的一格，没有建筑足迹的取公共落位读法 landCell（种子键 travel/position.mjs#landSeedKey 只含世界种子与地点，不含人和时刻，同一取用点的代表格固定）。
// subject 已在 place 里面（zoneAt 的包含链含 place）时距离按 0：泡外位置 coarse 为真，格内确切落点尚未结算（卷五 §4.1.1），所在地点以 zoneAt 为准，同地点内不再分远近。
// 速度：moveSpeedOf（rules/body/load.mjs，M-4），步态取 rules.travel.localTripGait；任一读数未知、或走不动（速度为 0）即拒绝，不拿缺省值顶替。
// 分钟数：直线距离 ÷ 去程速度 + 直线距离 ÷ 回程速度，全程整数有理数、不经浮点，向上取整（对平方做精确比较，见 ceilSqrt 注释）。格数换米读 rules.grid.cellM。
import { KernelError } from '../../kernel/errors.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { fixedUnits, fixedScale, fixedSqrtInt } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { moveSpeedOf } from '../body/load.mjs';
import { governorOf, isSettlementOrg, ORG_KIND } from '../polity/govern.mjs';
import { zoneAt, placeChainOf, landCell } from '../place/zone.mjs';
import { roadBetween } from './routes.mjs';
import { landSeedKey } from './position.mjs';

/** 本文件读的 engine 字段：位置读法与步速要的（zone.mjs、load.mjs、govern.mjs）合起来。 @typedef {import('../place/zone.mjs').ZoneEngine & import('../body/load.mjs').LoadEngine & import('../polity/govern.mjs').PolityEngine & {bake: {footprints: {cellsOf: (id: string) => ReadonlyArray<{w: number, x: number, y: number}>}}} & Parameters<typeof landSeedKey>[0] & import('./routes.mjs').RouteEngine} TripEngine */

const POS_DIM = 'pos';
const SEAT_DIM = 'seat';
const TRAVEL = 'travel';
const TRIP_GAIT = 'localTripGait';
const GRID = 'grid';
const CELL_M = 'cellM';
// 固定地点的代表格不随时刻变：种子键的时刻段恒取 0。
const SITE_MINUTE = 0;
/** 拒收（E-ACT-PRECONDITION）：why 给开发者看；facts 是给玩家看的客观事实（reason 代号与数，PLAY1 李白 12-02 全甲），经 errors.mjs#factsOf 回到回包。 */
const refuse = (/** @type {string} */ why, /** @type {Record<string, string | number>} */ facts = {}) => new KernelError('E-ACT-PRECONDITION', facts, why);

/** 向上取整的平方根 ⌈√z⌉（z 为非负整数）；用全仓唯一的整数开方 fixedSqrtInt。 @param {bigint} z @returns {bigint} */
function ceilSqrt(z) {
  return z === 0n ? 0n : fixedSqrtInt(z - 1n) + 1n;
}

/**
 * 终点：place 的真实位置相对起点 a 的平方格距（BigInt）。有建筑足迹取最近一格；没有取 landCell 落的代表格。不同格空间即拒绝。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place @param {{w: number, x: number, y: number}} a @returns {bigint}
 */
function squaredCellsTo(engine, state, subject, place, a) {
  const footprint = engine.bake.footprints.cellsOf(place);
  const cells = footprint.length > 0 ? footprint : [landCell(engine, state, { place, kind: engine.bake.placeTree.kind, seedKey: landSeedKey(engine, state, place, SITE_MINUTE), coarse: true })];
  let best = null;
  for (const c of cells) {
    if (c.w !== a.w) continue;
    const dx = BigInt(c.x - a.x);
    const dy = BigInt(c.y - a.y);
    const d2 = dx * dx + dy * dy;
    if (best === null || d2 < best) best = d2;
  }
  if (best === null) throw refuse(`${subject} and ${place} are not in the same grid space`, { reason: 'why_not_same_space' });
  return best;
}

/**
 * subject 此刻站的地点与 place 是否在同一聚落（两端都有统治组织、同一个、且是聚落组织）；subject 没站在任何已知地点即拒（读不出位置不当作不在）。
 * 菜单候选（取用点只列走得到的）与往返算法共用这一处判据，所以菜单说得出的就是 localTrip 不会以「不在同一聚落」拒的。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place @returns {boolean}
 */
export function withinSettlement(engine, state, subject, place) {
  const here = zoneAt(engine, state, dim(engine, state, kindOfEntity(engine, state, subject), subject, POS_DIM).value);
  if (here === null) throw refuse(`${subject} is not standing in any known place`, { reason: 'why_no_place' });
  const home = governorOf(engine, state, here);
  const there = governorOf(engine, state, place);
  return home !== null && there !== null && home.org === there.org && isSettlementOrg(engine, state, home.org);
}

/**
 * 同一聚落内从 subject 此刻的位置到 place 的平方格距；两端无主、不同聚落即拒（不瞬移）；已在 place 里为 null。往返与单程同用这一处。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place @returns {bigint | null}
 */
function cellsWithinSettlement(engine, state, subject, place) {
  const pos = dim(engine, state, kindOfEntity(engine, state, subject), subject, POS_DIM).value;
  const here = zoneAt(engine, state, pos);
  if (here === null) throw refuse(`${subject} is not standing in any known place`, { reason: 'why_no_place' });
  const home = governorOf(engine, state, here);
  const there = governorOf(engine, state, place);
  if (home === null || there === null) throw refuse(`${subject} at ${here} and ${place}: no governing settlement on one side, the road between is not charted`, { reason: 'why_road_uncharted' });
  if (!withinSettlement(engine, state, subject, place)) throw refuse(`${subject} at ${here} and ${place}: not in the same settlement, too far to fetch and return`, { reason: 'why_too_far' });
  if (placeChainOf(engine, state, pos).includes(place)) return null;
  return squaredCellsTo(engine, state, subject, place, pos);
}

/** subject 按步态、现有负重（另加 extraKg）的步速（米/分钟定点）；未知即 E-DIM-UNKNOWN-READ。 @param {TripEngine} engine @param {object} state @param {string} subject @param {{extraKg?: number}} opts @returns {bigint} */
function speedOf(engine, state, subject, opts) {
  const gait = String(ruleValue(engine.docData, TRAVEL, TRIP_GAIT));
  const f = moveSpeedOf(engine, state, subject, gait, opts);
  if (!f.known) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${subject} ${gait} speed unknown: ${f.gaps.join(', ')}`);
  return fixedUnits(Number(f.value));
}

/**
 * 在现有负重上再背几件 massKg 千克的东西、步速仍不变慢：最多 max 件（挑货上路的客观上限，不让人背到走不动）。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {number} massKg @param {number} max @returns {number}
 */
export function unslowedPieces(engine, state, subject, massKg, max) {
  const now = speedOf(engine, state, subject, {});
  const fits = (/** @type {number} */ n) => speedOf(engine, state, subject, { extraKg: n * massKg }) >= now;
  if (max < 1 || !fits(1)) return 0;
  // 负重越大越不会更快：在 [1, max] 上二分找最大的仍不变慢件数。
  let low = 1;
  let high = max;
  while (low < high) {
    // 不用位移：max 可达料堆可取件数，超过 32 位时 >> 会截成负数而不收敛。
    const mid = low + Math.floor((high - low + 1) / 2);
    if (fits(mid)) low = mid; else high = mid - 1;
  }
  return low;
}

/**
 * ⌈√n × cellM × p ÷ (S × q)⌉ 分钟（推导见 localTrip）：全程整数、无浮点。
 * @param {TripEngine} engine @param {bigint} n @param {bigint} p @param {bigint} q @returns {number}
 */
function minutesFor(engine, n, p, q) {
  const S = fixedScale();
  const cF = fixedUnits(Number(ruleValue(engine.docData, GRID, CELL_M)));
  const num = n * cF * cF * p * p;
  const den = S * S * q * q;
  return Number(ceilSqrt((num + den - 1n) / den));
}

/**
 * 单程步行分钟数（ALIVE-1 act_walk）：判定与步速同 localTrip，按现有负重走一趟，向上取整；已在 place 里为 0。
 * @param {TripEngine} engine @param {object} state @param {{subject: string, place: string}} trip @returns {number}
 */
export function localWalk(engine, state, { subject, place }) {
  const away = acrossRoad(engine, state, subject, place);
  const squares = away === null ? [cellsWithinSettlement(engine, state, subject, place)] : away.squares;
  if (squares[0] === null) return 0;
  const v = speedOf(engine, state, subject, {});
  if (v <= 0n) throw refuse(`${subject} cannot walk to ${place} with that load`, { reason: 'why_overloaded' });
  // 路网段按米、两头按格，各段分别向上取整到整分钟。
  const road = away === null ? 0 : Number((away.road + v - 1n) / v);
  return squares.reduce((sum, n) => sum + (n === null ? 0 : minutesFor(engine, n, fixedScale(), v)), road);
}

/**
 * 跨聚落单程（李白 12-03 裁定 Q1 甲）：两端各属一个聚落组织且不是同一个时，起点段（人到本聚落驻地的代表格）+ 驻地间路网最短路 + 终点段（对方驻地代表格到 place）。
 * 同一聚落或两端不全是聚落的返回 null（交给聚落内读法判与拒）；路网走不通即拒。
 * 阶段性简化 C（总纲 1.3.3）：聚落间走驻地抽象边；原因：只有聚落内部有 1 米足迹格，野外连续格网与分层寻路未建（前置依赖）；退场里程碑：野外连续地形格网与分层跨区寻路验收落地时拆除，统一走格网分层寻路。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place @returns {{squares: bigint[], road: bigint} | null}
 */
function acrossRoad(engine, state, subject, place) {
  const pos = dim(engine, state, kindOfEntity(engine, state, subject), subject, POS_DIM).value;
  const here = zoneAt(engine, state, pos);
  const home = here === null ? null : governorOf(engine, state, here);
  const there = governorOf(engine, state, place);
  if (home === null || there === null || home.org === there.org || !isSettlementOrg(engine, state, home.org) || !isSettlementOrg(engine, state, there.org)) return null;
  const [start, end] = [home.org, there.org].map((org) => String(dim(engine, state, ORG_KIND, org, SEAT_DIM).value));
  const road = roadBetween(engine, state, start, end);
  // 封路边端点季节未知（外省还没建气象单元）：显式拒行，不当走不到也不抛；李白 2026-12-06 裁定取代 #112 的口径，退场条件见 routes.mjs 文件头。
  if (road !== null && road.unknown !== undefined) throw refuse(`${subject} at ${here} and ${place}: the road from ${start} to ${end} is closed in some seasons and the season there is not known (${road.unknown.join(', ')})`, { reason: 'why_road_season_unknown' });
  if (road === null) throw refuse(`${subject} at ${here} and ${place}: no walkable road from ${start} to ${end}`, { reason: 'why_road_uncharted' });
  const gate = (/** @type {string} */ seat) => landCell(engine, state, { place: seat, kind: engine.bake.placeTree.kind, seedKey: landSeedKey(engine, state, seat, SITE_MINUTE), coarse: true });
  const out = squaredCellsTo(engine, state, subject, start, pos);
  const into = end === place ? 0n : squaredCellsTo(engine, state, subject, place, gate(end));
  return { squares: [out, into], road: road.metres };
}

/**
 * 往返分钟数（见文件头）。拒绝一律 E-ACT-PRECONDITION 带世界内原因；读数缺失由 dim / moveSpeedOf 报 E-DIM-UNKNOWN-READ。
 * @param {TripEngine} engine @param {object} state @param {{subject: string, place: string, returnExtraKg: number}} trip @returns {number}
 */
export function localTrip(engine, state, trip) {
  const { subject, place, returnExtraKg } = Object(trip);
  const n = cellsWithinSettlement(engine, state, subject, place);
  if (n === null) return 0;
  const vOut = speedOf(engine, state, subject, {});
  const vBack = speedOf(engine, state, subject, { extraKg: returnExtraKg });
  if (vOut <= 0n || vBack <= 0n) throw refuse(`${subject} cannot walk to ${place} with that load`, { reason: 'why_overloaded' });
  // 分钟 t = 格数 × cellM ÷ 去程速度 + 格数 × cellM ÷ 回程速度，速度、cellM 都是定点（× S）。设 d = √n（格数）、c = cellM定点 ÷ S：
  // t = d·c·(S ÷ vOut + S ÷ vBack) = d·c·p ÷ q，p = S·(vOut + vBack)，q = vOut·vBack。⌈t⌉ 是满足 N² ≥ t² 的最小非负整数 N，
  // t² = n·cF²·p² ÷ (S²·q²)（cF 是 cellM 的定点值），所以 N = ⌈√⌈n·cF²·p² ÷ (S²·q²)⌉⌉，全程整数、无浮点。单程即 p = S、q = v。
  return minutesFor(engine, n, fixedScale() * (vOut + vBack), vOut * vBack);
}
