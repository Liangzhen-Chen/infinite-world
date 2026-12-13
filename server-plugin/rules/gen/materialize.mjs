// 站点物化调度（卷十 R10-3.6 :493 requireMaterialized、R10-3.7 :494 两种触发、:482 materialized；卷二十七 R27-2.6 :418 换层时的站点物化；S2-A1 接口稿 §3.1）。
// 「该不该物化」只在这里判：触发①挂在落位通知上（onPlaced：玩家控制实体落位后，对个体层单元的每个站点按 id 升序请求全部 expand 阶段）；触发②由要拿站点之下行的规则调 requireMaterialized。
// 阶段表是词表 gstage 族（phase 为 expand 的行），先后读行的 after；阶段函数按行的 generator 认装配层交入的登记项（engine.materializers），本文件不认任何阶段代号。
// 「站点」只在 siteOf 一处判：住处的统治组织的驻地（卷八 R8-18.9 ③，坊归镇）；无主的取包含树上单元之下那一层的地点（如实无主，自成一处）。
// 换物化调度只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { vocabEntry } from '../economy/ledger.mjs';
import { governorOf, settlementOrgsOf, ORG_KIND } from '../polity/govern.mjs';
import { controlledByPlayer } from '../social/control.mjs';
import { individualUnits, unitOfPlace } from '../sim/sim-tiers.mjs';
import { registerPlacedHandler, handlerEntry } from '../lifecycle/terminate.mjs';
import { genDoneOf, markGenDone } from './worldgen-writeback.mjs';

// 物化阶段的词表族与相（卷十 R10-3.6：属于 expand 相的阶段才由 requireMaterialized 做）；行的字段名（卷十 §4.1.1 gstage 条目）。
const GSTAGE = 'gstage';
const PHASE_EXPAND = 'expand';
const ROW = Object.freeze({ phase: 'phase', after: 'after', generator: 'generator' });
// gstage 行 generator 的路径相对规则层根目录写（如 gen/residents.mjs），登记项的 handlerRef 写全「rules/<路径>#<函数>」。
const RULES_ROOT = 'rules/';
const HANDLER_SEP = '#';
// 组织驻地维度（卷八 §2.1 seat）。
const SEAT = 'seat';

const cmp = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** 本模块读的 engine 字段。 @typedef {import('./provision.mjs').ProvisionEngine & import('../act/mind.mjs').MindEngine & import('../sim/sim-tiers.mjs').SimEngine & import('../polity/govern.mjs').PolityEngine & import('../travel/position.mjs').PositionEngine & {materializers?: ReadonlyArray<unknown>, bake: {residents: {byUnit: ReadonlyMap<string, readonly string[]>, homeOf: ReadonlyMap<string, string>}}}} GenEngine */

/** 阶段函数的登记项（gstage 行 generator 所指；与建档实例化同形）。 @param {string} handlerRef @param {Function} handler */
export function registerMaterializer(handlerRef, handler) {
  return handlerEntry(handlerRef, handler);
}

/** gstage 行（没有即 E-GEN-STAGE-UNKNOWN）。 @param {GenEngine} engine @param {string} stage @returns {Record<string, unknown>} */
function stageRow(engine, stage) {
  try { return vocabEntry(engine, GSTAGE, stage); } catch (e) {
    if (e instanceof KernelError) throw new KernelError('E-GEN-STAGE-UNKNOWN', {}, `${JSON.stringify(stage)}: not a ${GSTAGE} entry`);
    throw e;
  }
}

/** 全部 expand 相阶段代号（升序）。 @param {GenEngine} engine @returns {string[]} */
function expandStages(engine) {
  const entries = Object(Object(Object(Object(engine.vocab).families)[GSTAGE]).entries);
  return Object.keys(entries).filter((k) => Object(entries[k])[ROW.phase] === PHASE_EXPAND).sort(cmp);
}

/** 按 generator 认阶段函数；没有登记即 E-ACT-WRITER-NOT-READY（该阶段的生成器未建）。 @param {GenEngine} engine @param {string} stage @param {unknown} generator @returns {Function} */
function generatorOf(engine, stage, generator) {
  const fileOf = (/** @type {unknown} */ e) => { const ref = String(Object(e).handlerRef); return ref.slice(0, ref.indexOf(HANDLER_SEP)); };
  const fn = Object((engine.materializers || []).find((e) => fileOf(e) === `${RULES_ROOT}${String(generator)}`)).handler;
  if (typeof fn !== 'function') throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `${stage}: generator ${String(generator)} is not registered`);
  return fn;
}

/**
 * materialized（卷十 :482）：该地点已完成的物化阶段代号（升序，冻结）。只读。
 * @param {GenEngine} engine @param {object} state @param {string} placeId @returns {readonly string[]}
 */
export function materialized(engine, state, placeId) {
  return genDoneOf(engine, state, placeId);
}

/**
 * requireMaterialized（卷十 R10-3.6 :493）：先对 stage 的 after 里属于 expand 相的阶段递归调用，再运行本阶段的生成器、把 stage 记入 genDone。已在集合里的直接返回，不重做。
 * 一个地点上同一个生成器只跑一次：生成器只收地点、不收阶段（调用不传 stage），它在一个地点上要做的活只有一份。这个地点已完成的阶段里已有一条行的 generator 与本行相同，
 * 那份活就已经做过，不再调生成器，只把 stage 记入 genDone。「做没做过」只读 genDone 这一处，不向生成器写下的任何东西（人、边、账）去推断。
 * stage 不是 expand 相即 E-GEN-ROW-INVALID；先后成环即 E-GEN-STAGE-CYCLE。在调用方的事务里做（R10-3.7 末句），结果入日志。
 * @param {GenEngine} engine @param {object} state @param {string} placeId @param {string} stage @param {unknown} tx @param {ReadonlySet<string>} [path] 递归中的阶段（成环判定）
 */
export function requireMaterialized(engine, state, placeId, stage, tx, path = new Set()) {
  const row = stageRow(engine, stage);
  if (row[ROW.phase] !== PHASE_EXPAND) throw new KernelError('E-GEN-ROW-INVALID', {}, `${stage}: phase ${String(row[ROW.phase])} is not ${PHASE_EXPAND}`);
  if (path.has(stage)) throw new KernelError('E-GEN-STAGE-CYCLE', {}, `${stage}: ${GSTAGE} after-graph has a cycle`);
  const inner = new Set([...path, stage]);
  const listed = row[ROW.after];
  const after = (Array.isArray(listed) ? listed : []).map(String).sort(cmp);
  for (const pre of after) {
    if (stageRow(engine, pre)[ROW.phase] === PHASE_EXPAND) requireMaterialized(engine, state, placeId, pre, tx, inner);
  }
  const done = materialized(engine, state, placeId);
  if (done.includes(stage)) return;
  const generator = row[ROW.generator];
  const ran = typeof generator === 'string' && done.some((st) => stageRow(engine, st)[ROW.generator] === generator);
  if (!ran) generatorOf(engine, stage, generator)(engine, state, placeId, tx);
  markGenDone(engine, state, placeId, stage, tx);
}

/**
 * 地点所属的站点（S2-A1 接口稿 §3.1）：住处的统治组织（governorOf，沿包含树）的驻地；无主的，取包含树上该地点所在单元之下那一层的地点（地点就是单元时取自身）。
 * @param {GenEngine} engine @param {object} state @param {string} placeId @returns {string}
 */
export function siteOf(engine, state, placeId) {
  const g = governorOf(engine, state, placeId);
  if (g !== null) return String(dim(engine, state, ORG_KIND, g.org, SEAT).value);
  const chain = [placeId, ...engine.bake.placeTree.ancestorsOf(placeId)];
  const at = chain.indexOf(unitOfPlace(engine, state, placeId));
  return at > 0 ? chain[at - 1] : placeId;
}

/**
 * 单元里的站点（id 升序）：单元内聚落组织的驻地，并上单元内手写居民住处所属的站点（烘焙层索引，O(该单元的手写居民)，不遍历全世界）。
 * @param {GenEngine} engine @param {object} state @param {string} unitId @returns {string[]}
 */
export function sitesOf(engine, state, unitId) {
  return sitesIn(engine, state, unitId, seatsByUnit(engine, state));
}

/**
 * 聚落组织驻地按所在单元分组（一次过全部聚落组织；FIX-0C：落位时各单元共用这一份，不再每个单元各扫一遍全世界）。
 * @param {GenEngine} engine @param {object} state @returns {Map<string | null, string[]>}
 */
function seatsByUnit(engine, state) {
  /** @type {Map<string | null, string[]>} */
  const out = new Map();
  for (const org of settlementOrgsOf(engine, state)) {
    const seat = String(dim(engine, state, ORG_KIND, org, SEAT).value);
    const unit = unitOfPlace(engine, state, seat);
    const l = out.get(unit);
    if (l) l.push(seat); else out.set(unit, [seat]);
  }
  return out;
}

/** sitesOf 的本体：seats 是 seatsByUnit 的分组。 @param {GenEngine} engine @param {object} state @param {string} unitId @param {ReadonlyMap<string | null, readonly string[]>} seats @returns {string[]} */
function sitesIn(engine, state, unitId, seats) {
  const out = new Set(seats.get(unitId) || []);
  for (const id of engine.bake.residents.byUnit.get(unitId) || []) out.add(siteOf(engine, state, String(engine.bake.residents.homeOf.get(id))));
  return [...out].sort(cmp);
}

/**
 * 落位通知（systems.materialize.placed；触发①，卷十 R10-3.7 ①、卷二十七 R27-2.6 :418）：主体不是玩家控制即返回（居民自己落位也发通知，不递归）；
 * 否则对每个个体层单元、单元内每个站点（id 升序）请求全部 expand 阶段。已物化的直接返回，所以化身再走动只是查集合。
 * 「先实体化全部成员」一步：聚合体与成员区间未建（A3），本卡没有成员，空。粗形态追赶（R27-1.7）未建，空操作。
 * @param {GenEngine} engine @param {object} state @param {string} subjectId @param {unknown} tx
 */
export function onPlaced(engine, state, subjectId, tx) {
  if (!controlledByPlayer(engine, state, subjectId)) return;
  const stages = expandStages(engine);
  const seats = seatsByUnit(engine, state);
  for (const unit of individualUnits(engine, state)) {
    for (const site of sitesIn(engine, state, unit, seats)) {
      // 已物化早退：全部 expand 阶段都已在 genDone 里即无事可做（requireMaterialized 对已做阶段本就直接返回）。
      const done = materialized(engine, state, site);
      if (stages.every((st) => done.includes(st))) continue;
      for (const stage of stages) requireMaterialized(engine, state, site, stage, tx);
    }
  }
}

/** 落位通知的登记项（systems.materialize.placed；gen 域 manifest 收齐）。 */
export const ON_PLACED = registerPlacedHandler('rules/gen/materialize.mjs#onPlaced', onPlaced);
