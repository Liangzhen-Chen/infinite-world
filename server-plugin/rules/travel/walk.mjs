// walk 原语写者（ALIVE-1；李白 12-01 批 L3d）：步行到一个地点。耗时按单程距离、步态与负重算（trip.mjs#localWalk，至少 1 分钟），走到了才写位置，不瞬移。
// 途中的位置没有逐段记，到达前仍算在出发处（欠着）；走到半路做不下去（失去清醒、人没了）时由打断写者 walkInterrupted 按已走的进度落位（trip.mjs#walkedTo），不留在出发处。
// 走不通的路由 localWalk 拒。玩家与居民同一条规则。
import { KernelError } from '../../kernel/errors.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { stateMemo, WHOLE_STATE } from '../../kernel/memo.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { PHASE } from '../../kernel/transaction.mjs';
import { registerInterruptWriter, registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { AWAY, notifyAway } from '../lifecycle/terminate.mjs';
import { awake } from '../body/action-capacity.mjs';
import { zoneAt } from '../place/zone.mjs';
import { placeSubject } from './position.mjs';
import { localWalk, routed, walkedTo } from './trip.mjs';

/** @typedef {import('./trip.mjs').TripEngine & import('./position.mjs').PositionEngine} WalkEngine */

/**
 * 走到 place 要几分钟；已经在那儿即拒（E-ACT-PRECONDITION），走不过去由 localWalk 拒。步行写者与菜单候选同用这一处。
 * @param {WalkEngine} engine @param {object} state @param {string} subject @param {string} place @returns {number}
 */
export function walkMinutes(engine, state, subject, place) {
  return stateMemo(state, engine, [WALK_MEMO, subject, place], () => computeWalk(engine, state, subject, place), WHOLE_STATE);
}
const WALK_MEMO = 'rules/travel/walk.mjs#walkMinutes';

/** subject 此刻是不是就站在 place 这一处（「已经在那儿」只此一处判：步行的拒因 why_already_there 与菜单的目的地候选 walkTarget 同用）。 @param {WalkEngine} engine @param {object} state @param {string} subject @param {string} place @returns {boolean} */
const standsOn = (engine, state, subject, place) => zoneAt(engine, state, dim(engine, state, kindOfEntity(engine, state, subject), subject, 'pos').value) === place;

/**
 * place 是不是 subject 走得到的别处（菜单的步行目的地候选读它，rules/act/catalog.mjs）：不是他此刻站着的那一处，而且平常走得到（trip.mjs#routed，与步行定路程同一段读法）。
 * 此刻走不走得动（超重、不清醒）不在这里判：那是此刻做不了，由步行写者带原因拒。只读。
 * @param {WalkEngine} engine @param {object} state @param {string} subject @param {string} place @returns {boolean}
 */
export function walkTarget(engine, state, subject, place) {
  return !standsOn(engine, state, subject, place) && routed(engine, state, subject, place);
}

/** walkMinutes 的取值（不缓存；决策估算与写者校验在状态没变时共用一次）。 @param {WalkEngine} engine @param {object} state @param {string} subject @param {string} place @returns {number} */
function computeWalk(engine, state, subject, place) {
  if (standsOn(engine, state, subject, place)) throw new KernelError('E-ACT-PRECONDITION', { reason: 'why_already_there' }, `${subject} is already at ${place}`);
  return Math.max(1, localWalk(engine, state, { subject, place }));
}

/**
 * walk 的写者（见文件头）。启程准入与到期结算由内核明说（ctx.phase）：启程时核人清醒、走完整的 walkMinutes 校验（走得通、背得动）并定下耗时；
 * 到期结算时路已经走完，落在目的地，不因途中负重上限下降或换季封路把走完的路作废（途中做不下去的不到这一步，见 walkInterrupted）。启程时另通知离场（李白 12-11 裁定 r6）。
 * @param {WalkEngine} engine @param {object} state @param {{actor: string, place: string}} effect @param {{phase: string}} ctx */
export function walkWriter(engine, state, effect, ctx) {
  const actor = String(effect.actor);
  const place = String(effect.place);
  if (!engine.bake.placeTree.parentOf.has(place)) throw new KernelError('E-DIM-REF-MISSING', {}, `walk.place ${JSON.stringify(place)}: not a ${engine.bake.placeTree.kind} row`);
  const write = (/** @type {unknown} */ tx) => placeSubject(engine, state, actor, { place }, null, null, tx);
  if (ctx.phase === PHASE.settle) return { write };
  const up = awake(engine, state, actor);
  if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${actor} is not awake (${up.reason})`);
  // 启程那一刻（与占住行动者同一事务）通知离场：人动身走开了，各域做各自的收尾（如撤掉他摆着的买卖单，lifecycle/terminate.mjs#notifyAway）。玩家与居民同一条路。
  return { advanceMinutes: walkMinutes(engine, state, actor, place), begin: (/** @type {unknown} */ tx) => notifyAway(engine, state, actor, tx, AWAY.leaving), write };
}

/**
 * walk 的打断写者（kernel/transaction.mjs#interruptActivity）：走到半路做不下去了，人落在已经走到的地方（trip.mjs#walkedTo），不留在出发处；一步没走成的不动。
 * @param {WalkEngine} engine @param {object} state @param {{actor: string, place: string}} effect @param {{start: number, elapsed: number, planned: number}} ctx
 * @returns {((tx: unknown) => void) | undefined}
 */
export function walkInterrupted(engine, state, effect, ctx) {
  const actor = String(effect.actor);
  const spot = walkedTo(engine, state, { subject: actor, place: String(effect.place), start: ctx.start, elapsed: ctx.elapsed, planned: ctx.planned });
  return spot === null ? undefined : (tx) => placeSubject(engine, state, actor, spot, null, null, tx);
}

/** walk 原语写者的登记项（systems.walk.primitiveWriter；travel 域 manifest 收齐）。 */
export const WALK_WRITER = registerPrimitiveWriter('rules/travel/walk.mjs#walkWriter', walkWriter);
/** walk 打断写者的登记项（systems.walk.interruptWriter；travel 域 manifest 收齐）。 */
export const WALK_INTERRUPTED = registerInterruptWriter('rules/travel/walk.mjs#walkInterrupted', walkInterrupted);
