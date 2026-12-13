// walk 原语写者（ALIVE-1；李白 12-01 批 L3d）：步行到同一聚落里的一个地点。耗时按单程距离、步态与负重算（trip.mjs#localWalk，至少 1 分钟），走到了才写位置，不瞬移。
// 途中的位置没有逐段记，到达前仍算在出发处（欠着）。走不通的路由 localWalk 拒。玩家与居民同一条规则。
import { KernelError } from '../../kernel/errors.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { stateMemo, WHOLE_STATE } from '../../kernel/memo.mjs';
import { kindOfEntity, readPath } from '../../kernel/storage.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { notifyAway } from '../lifecycle/terminate.mjs';
import { awake } from '../body/action-capacity.mjs';
import { zoneAt } from '../place/zone.mjs';
import { placeSubject } from './position.mjs';
import { localWalk, routed } from './trip.mjs';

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
 * walk 的写者（见文件头）。启程准入与到期结算分开（同 item/craft.mjs 按 activities_due 判）：启程时走完整的 walkMinutes 校验（走得通、背得动）并定下耗时；
 * 到期落位时路已经走完，只核人还清醒、目的地仍是地点，不因途中负重上限下降或换季封路把走完的路作废。启程时另通知离场（李白 12-11 裁定 r6）。
 * @param {WalkEngine} engine @param {object} state @param {{actor: string, place: string}} effect */
export function walkWriter(engine, state, effect) {
  const actor = String(effect.actor);
  const place = String(effect.place);
  if (!engine.bake.placeTree.parentOf.has(place)) throw new KernelError('E-DIM-REF-MISSING', {}, `walk.place ${JSON.stringify(place)}: not a ${engine.bake.placeTree.kind} row`);
  const up = awake(engine, state, actor);
  if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${actor} is not awake (${up.reason})`);
  const settling = readPath(state, engine.P.activities_due(actor)) !== undefined;
  const write = (/** @type {unknown} */ tx) => placeSubject(engine, state, actor, { place }, null, null, tx);
  if (settling) return { advanceMinutes: 0, write };
  // 启程那一刻（与占住行动者同一事务）通知离场：人动身走开了，各域做各自的收尾（如撤掉他摆着的买卖单，lifecycle/terminate.mjs#notifyAway）。玩家与居民同一条路。
  return { advanceMinutes: walkMinutes(engine, state, actor, place), begin: (/** @type {unknown} */ tx) => notifyAway(engine, state, actor, tx), write };
}

/** walk 原语写者的登记项（systems.walk.primitiveWriter；travel 域 manifest 收齐）。 */
export const WALK_WRITER = registerPrimitiveWriter('rules/travel/walk.mjs#walkWriter', walkWriter);
