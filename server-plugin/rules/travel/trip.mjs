// 步行耗时（ALIVE-1 act_walk；接口稿 §4，李白裁定 F5、P11：各段向上取整到整分钟）。
// localWalk(engine, state, {subject, place}) → 单程分钟数：subject 按现有负重从当前位置走到 place 的真实位置。取用不再替人算往返（李白 12-11 收口三裁定 a：取用必须到场，要取先走过去）。
// 同一聚落的判定只用 governorOf 与 isSettlementOrg（rules/polity/govern.mjs）：两端有主、同一组织、且该组织是聚落组织；跨聚落走驻地间路网（acrossRoad）；都不是即 E-ACT-PRECONDITION（不瞬移、不改 pos、不记行程）。
// 位置：起点是 subject 的 pos；终点是 place 的真实位置——有建筑足迹的取足迹里离起点最近的一格，没有建筑足迹的取公共落位读法 landCell（种子键 travel/position.mjs#landSeedKey 只含世界种子与地点，不含人和时刻，同一地点的代表格固定）。
// subject 已在 place 里面（zoneAt 的包含链含 place）时距离按 0：泡外位置 coarse 为真，格内确切落点尚未结算（卷五 §4.1.1），所在地点以 zoneAt 为准，同地点内不再分远近。
// 速度：moveSpeedOf（rules/body/load.mjs，M-4），步态取 rules.travel.localTripGait；任一读数未知、或走不动（速度为 0）即拒绝，不拿缺省值顶替。
// 分钟数：直线距离 ÷ 速度，全程整数有理数、不经浮点，向上取整（对平方做精确比较，见 ceilSqrt 注释）。格数换米读 rules.grid.cellM。
// 走到半路被打断时人在哪儿（walkedTo，travel/walk.mjs 的打断写者用）：按已走的比例落在同一条路线上——直线段落在线上的露天格，路网段落在已经走过的最后一个节点。
// 阶段性简化（总纲 1.3.3；李白 12-12 裁定乙）：路网边内部不落位，退到身后那个节点；原因与前置依赖同上面的简化 C（路网边只有长度没有几何，野外连续格网与分层寻路未建）；
//   退场里程碑：野外连续地形格网与分层跨区寻路验收落地时，改为按已走比例落在路段上的真实位置。
// 阶段性简化（总纲 1.3.3；李白 12-15 裁定，DEBT-151-1）：直线段半路被打断时，按已走比例的那一格若落不了位（已出本聚落地界、在建筑里或水里），沿线往回退到本聚落地界内的露天格（spotOnLine）——
//   走出地界的那一截路程不记，醒来接着走可能仍要全程的工夫；原因：现行离散路网 / 聚落地界落位的阶段性简化（地界之外没有可落位的连续坐标），不影响守恒与 12-17 单县可玩版交付；
//   退场里程碑：二期引擎连续坐标与地理路网统一时彻底解决；若 12-17 试玩前实感高频撞到再单开小单。
import { KernelError } from '../../kernel/errors.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { fixedUnits, fixedScale, fixedSqrtInt } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { moveSpeedOf } from '../body/load.mjs';
import { governorOf, isSettlementOrg, ORG_KIND } from '../polity/govern.mjs';
import { zoneAt, landCell, inPlace } from '../place/zone.mjs';
import { groundStoreyAt, onWaterAt } from '../place/heightfield.mjs';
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
 * 终点：place 的真实位置里离起点 a 最近的一格与它的平方格距（BigInt）。有建筑足迹取最近一格；没有取 landCell 落的代表格。不同格空间即拒绝。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place @param {{w: number, x: number, y: number}} a @returns {{cell: {w: number, x: number, y: number}, squares: bigint}}
 */
function nearestCellTo(engine, state, subject, place, a) {
  const footprint = engine.bake.footprints.cellsOf(place);
  const cells = footprint.length > 0 ? footprint : [landCell(engine, state, { place, kind: engine.bake.placeTree.kind, seedKey: landSeedKey(engine, state, place, SITE_MINUTE), coarse: true })];
  let best = null;
  for (const c of cells) {
    if (c.w !== a.w) continue;
    const dx = BigInt(c.x - a.x);
    const dy = BigInt(c.y - a.y);
    const d2 = dx * dx + dy * dy;
    if (best === null || d2 < best.squares) best = { cell: c, squares: d2 };
  }
  if (best === null) throw refuse(`${subject} and ${place} are not in the same grid space`, { reason: 'why_not_same_space' });
  return best;
}

/** place 的真实位置相对起点 a 的平方格距（见 nearestCellTo）。 @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place @param {{w: number, x: number, y: number}} a @returns {bigint} */
const squaredCellsTo = (engine, state, subject, place, a) => nearestCellTo(engine, state, subject, place, a).squares;

/**
 * subject 此刻站的地点与 place 两端各归谁（governorOf）；subject 没站在任何已知地点即拒（读不出位置不当作不在）。same = 两端同一个聚落组织。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place
 */
function settlementEnds(engine, state, subject, place) {
  const pos = dim(engine, state, kindOfEntity(engine, state, subject), subject, POS_DIM).value;
  const here = zoneAt(engine, state, pos);
  if (here === null) throw refuse(`${subject} is not standing in any known place`, { reason: 'why_no_place' });
  const home = governorOf(engine, state, here);
  const there = governorOf(engine, state, place);
  return { pos, here, charted: home !== null && there !== null, same: home !== null && there !== null && home.org === there.org && isSettlementOrg(engine, state, home.org) };
}

/**
 * 同一聚落内从 subject 此刻的位置到 place 的平方格距；两端无主、不同聚落即拒（不瞬移）；已在 place 里为 null。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place @returns {bigint | null}
 */
function cellsWithinSettlement(engine, state, subject, place) {
  const { pos, here, charted, same } = settlementEnds(engine, state, subject, place);
  if (!charted) throw refuse(`${subject} at ${here} and ${place}: no governing settlement on one side, the road between is not charted`, { reason: 'why_road_uncharted' });
  if (!same) throw refuse(`${subject} at ${here} and ${place}: not in the same settlement, too far to fetch and return`, { reason: 'why_too_far' });
  if (inPlace(engine, state, pos, place)) return null;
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
 * ⌈√n × cellM × p ÷ (S × q)⌉ 分钟：全程整数、无浮点。分钟 t = 格数 × cellM ÷ 速度，速度、cellM 都是定点（× S）。设 d = √n（格数）、cF 是 cellM 的定点值，单程即 p = S、q = v：
 * t = d·cF·p ÷ (S·q)。⌈t⌉ 是满足 N² ≥ t² 的最小非负整数 N，t² = n·cF²·p² ÷ (S²·q²)，所以 N = ⌈√⌈n·cF²·p² ÷ (S²·q²)⌉⌉。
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
 * 单程步行分钟数（ALIVE-1 act_walk）：按现有负重走一趟，向上取整；已在 place 里为 0（人不是就站在这一处时仍核负重，走不动即拒）。
 * @param {TripEngine} engine @param {object} state @param {{subject: string, place: string}} trip @returns {number}
 */
export function localWalk(engine, state, { subject, place }) {
  const away = acrossRoad(engine, state, subject, place);
  const squares = away === null ? [cellsWithinSettlement(engine, state, subject, place)] : away.squares;
  // 人就站在 place 这一处（原地不动）：不用走。除此之外都要迈步——place 是包着他的上级地点（已在它的足迹里、路程为 0）也一样，背得走不动的照样走不了，
  // 不因路程为 0 跳过负重检查（李白 12-13 裁定：否则超重的人走不动却能一分钟走出屋到镇上，与步行写者对别处的拒绝自相矛盾）。
  const still = squares[0] === null && zoneAt(engine, state, dim(engine, state, kindOfEntity(engine, state, subject), subject, POS_DIM).value) === place;
  if (still) return 0;
  const v = speedOf(engine, state, subject, {});
  if (v <= 0n) throw refuse(`${subject} cannot walk to ${place} with that load`, { reason: 'why_overloaded' });
  if (squares[0] === null) return 0;
  // 路网段按米、两头按格，各段分别向上取整到整分钟。
  const road = away === null ? 0 : Number((away.road + v - 1n) / v);
  return squares.reduce((sum, n) => sum + (n === null ? 0 : minutesFor(engine, n, fixedScale(), v)), road);
}

/**
 * subject 平常走不走得到 place（只看路，不看此刻背得动背不动）：两端有主、同一聚落或路网连得上、同在一个格空间、那儿有落脚的格。走不到为 false。只读。
 * 走的是 localWalk 定路程的同一段读法（acrossRoad、cellsWithinSettlement），所以「走得到」与步行写者同一处判；菜单据此只把走得到的别处列为目的地（rules/travel/walk.mjs#walkTarget），
 * 此刻走不动（超重、不清醒）的另由写者带原因拒。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place @returns {boolean}
 */
export function routed(engine, state, subject, place) {
  try {
    if (acrossRoad(engine, state, subject, place) === null) cellsWithinSettlement(engine, state, subject, place);
    return true;
  } catch (e) {
    if (e instanceof KernelError && UNROUTED.includes(e.code)) return false;
    throw e;
  }
}
// 没有路（两端无主、太远、不在一个格空间、封路季节未知）是 E-ACT-PRECONDITION；那地方没有可以站的格（落位未建）是 E-ACT-WRITER-NOT-READY。
const UNROUTED = Object.freeze(['E-ACT-PRECONDITION', 'E-ACT-WRITER-NOT-READY']);

/**
 * 跨聚落单程（李白 12-03 裁定 Q1 甲）：两端各属一个聚落组织且不是同一个时，起点段（人到本聚落驻地的代表格）+ 驻地间路网最短路 + 终点段（对方驻地代表格到 place）。
 * 同一聚落或两端不全是聚落的返回 null（交给聚落内读法判与拒）；路网走不通即拒。minute 是按哪一刻的季节看路通不通（缺省即此刻）。
 * 另交回这条路本身（walkedTo 用）：两头的聚落组织 orgs、驻地间的途经地点 path 与走到各点的米数 marks、对方驻地的代表格 gate。
 * 阶段性简化 C（总纲 1.3.3）：聚落间走驻地抽象边；原因：只有聚落内部有 1 米足迹格，野外连续格网与分层寻路未建（前置依赖）；退场里程碑：野外连续地形格网与分层跨区寻路验收落地时拆除，统一走格网分层寻路。
 * @param {TripEngine} engine @param {object} state @param {string} subject @param {string} place @param {number} [minute]
 * @returns {{squares: bigint[], road: bigint, orgs: string[], path: string[], marks: bigint[], gate: {w: number, x: number, y: number}} | null}
 */
function acrossRoad(engine, state, subject, place, minute) {
  const pos = dim(engine, state, kindOfEntity(engine, state, subject), subject, POS_DIM).value;
  const here = zoneAt(engine, state, pos);
  const home = here === null ? null : governorOf(engine, state, here);
  const there = governorOf(engine, state, place);
  if (home === null || there === null || home.org === there.org || !isSettlementOrg(engine, state, home.org) || !isSettlementOrg(engine, state, there.org)) return null;
  const [start, end] = [home.org, there.org].map((org) => String(dim(engine, state, ORG_KIND, org, SEAT_DIM).value));
  const road = roadBetween(engine, state, start, end, minute);
  // 封路边端点季节未知（外省还没建气象单元）：显式拒行，不当走不到也不抛；李白 2026-12-06 裁定取代 #112 的口径，退场条件见 routes.mjs 文件头。
  if (road !== null && road.unknown !== undefined) throw refuse(`${subject} at ${here} and ${place}: the road from ${start} to ${end} is closed in some seasons and the season there is not known (${road.unknown.join(', ')})`, { reason: 'why_road_season_unknown' });
  if (road === null) throw refuse(`${subject} at ${here} and ${place}: no walkable road from ${start} to ${end}`, { reason: 'why_road_uncharted' });
  const gate = (/** @type {string} */ seat) => landCell(engine, state, { place: seat, kind: engine.bake.placeTree.kind, seedKey: landSeedKey(engine, state, seat, SITE_MINUTE), coarse: true });
  const out = squaredCellsTo(engine, state, subject, start, pos);
  const into = end === place ? 0n : squaredCellsTo(engine, state, subject, place, gate(end));
  return { squares: [out, into], road: road.metres, orgs: [home.org, there.org], path: road.path, marks: road.marks, gate: gate(end) };
}

/** 一段直线路：从 from 格到 to 格，全程在聚落 org 的地界里。 @typedef {{from: {w: number, x: number, y: number}, to: {w: number, x: number, y: number}, org: string, metres: bigint}} Line */

/** n 平方格的直线长（米，定点）：√n × cellM。 @param {TripEngine} engine @param {bigint} n @returns {bigint} */
function lineMetres(engine, n) {
  const cF = fixedUnits(Number(ruleValue(engine.docData, GRID, CELL_M)));
  return fixedSqrtInt(n * cF * cF);
}

/**
 * 直线段上走了 walked 米（全长 line.metres）时落在哪一格：线上按比例那一点（向线头取整，永不前移）那一列地表层的格（heightfield.mjs#groundStoreyAt）。
 * 这一格须是露天的（不在任何建筑足迹里）、不在水体里（走的是直线，线可以跨河，人不能倒在河里）、仍在本聚落地界内（醒来能接着走）、还没进目的地 place（没走到的不算到）；
 * 不合就沿线一格一格往回退，退到线头也没有即 null（退回地界即丢掉走出地界的那截路程：文件头登记的阶段性简化 DEBT-151-1）。
 * @param {TripEngine} engine @param {object} state @param {Line} line @param {bigint} walked @param {string} place @returns {{pos: import('../place/zone.mjs').Pos} | null}
 */
function spotOnLine(engine, state, line, walked, place) {
  const dx = line.to.x - line.from.x;
  const dy = line.to.y - line.from.y;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  if (steps === 0 || line.metres <= 0n) return null;
  const reached = Number((BigInt(steps) * (walked < line.metres ? walked : line.metres)) / line.metres);
  // 线上第 k 步的格（整数比，向线头取整，不经浮点）。
  const along = (/** @type {number} */ d, /** @type {number} */ k) => Number((BigInt(d) * BigInt(k)) / BigInt(steps));
  for (let k = reached; k > 0; k -= 1) {
    const column = { w: line.from.w, x: line.from.x + along(dx, k), y: line.from.y + along(dy, k) };
    const z = groundStoreyAt(engine, column);
    if (z === null) continue;
    const pos = { ...column, z, coarse: true };
    const zone = zoneAt(engine, state, pos);
    if (engine.bake.footprints.claimantsAt(pos).length === 0 && onWaterAt(engine, state, pos) === false && zone !== null && governorOf(engine, state, zone)?.org === line.org && !inPlace(engine, state, pos, place)) return { pos };
  }
  return null;
}

/**
 * 走向 place 的这一趟（start 分钟启程，原定 planned 分钟）走了 elapsed 分钟被打断时人落在哪儿：placeSubject 的目标 {pos} 或 {place}；null 即还没离开起点。
 * 路线照启程那一刻重算（人的位置到达前没动过，路网按启程时的季节），按已走的比例 elapsed ÷ planned 沿路线取：聚落内整段、跨聚落的头尾两段是直线，
 * 落在线上的露天格（spotOnLine）；驻地间的路网段落在已经走过的最后一个能接着上路的节点（聚落管着的地点；路网边内部不落位，见文件头的阶段性简化），永不前移。
 * 当初走得通的路此刻重算不出即数据坏，报错不猜。
 * 工夫已经花满（elapsed ≥ planned：恰在到期那一分钟做不下去，如到期分钟落在整拍上、该整拍渴死）即已经走到了，落在目的地本身，与到期结算同一落点
 * （travel/walk.mjs#walkWriter；做工、取用、吃喝封顶在原定分钟同一口径，load/primitive-writers.mjs#wholeDone），不按半路的走法排除终点。
 * @param {TripEngine} engine @param {object} state @param {{subject: string, place: string, start: number, elapsed: number, planned: number}} trip
 * @returns {{pos: import('../place/zone.mjs').Pos} | {place: string} | null}
 */
export function walkedTo(engine, state, { subject, place, start, elapsed, planned }) {
  if (elapsed <= 0 || planned <= 0) return null;
  if (elapsed >= planned) return { place };
  const { pos, here, same } = settlementEnds(engine, state, subject, place);
  const part = (/** @type {bigint} */ whole) => (whole * BigInt(Math.min(elapsed, planned))) / BigInt(planned);
  if (same) {
    const home = governorOf(engine, state, here);
    const end = nearestCellTo(engine, state, subject, place, pos);
    const metres = lineMetres(engine, end.squares);
    return home === null ? null : spotOnLine(engine, state, { from: pos, to: end.cell, org: home.org, metres }, part(metres), place);
  }
  const away = acrossRoad(engine, state, subject, place, start);
  if (away === null) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${subject} set out from ${here} to ${place} at minute ${start}, but that road cannot be found again`);
  const [seat, far] = [away.path[0], away.path[away.path.length - 1]];
  const out = { from: pos, to: nearestCellTo(engine, state, subject, seat, pos).cell, org: away.orgs[0], metres: lineMetres(engine, away.squares[0]) };
  const into = { from: away.gate, to: far === place ? away.gate : nearestCellTo(engine, state, subject, place, away.gate).cell, org: away.orgs[1], metres: lineMetres(engine, away.squares[1]) };
  const walked = part(out.metres + away.road + into.metres);
  if (walked < out.metres) return spotOnLine(engine, state, out, walked, place);
  if (walked >= out.metres + away.road) return spotOnLine(engine, state, into, walked - out.metres - away.road, place) ?? { place: far };
  // 路网段：已走过的节点里最后一个能接着上路的（聚落管着的地点；出发聚落的驻地总算一个）。
  const settled = (/** @type {string} */ node) => { const g = governorOf(engine, state, node); return g !== null && isSettlementOrg(engine, state, g.org); };
  const passed = away.path.filter((node, i) => away.marks[i] <= walked - out.metres && (i === 0 || settled(node)));
  return { place: passed[passed.length - 1] };
}
