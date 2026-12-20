// 器物使用磨损与碎裂（总纲 2.2 闭式锚点、2.4 终止守恒；李白 12-03 城乡回流①裁定）。不认任何物品、材料或地点代号，全按物品行读：
// 一件器物磨不磨 = 物品行同时有 wearPerUse（每用一次扣的耐久份额）与 breaksInto（碎了变成什么）。缺一即不磨（阶段性简化，总纲 1.3.3：
// 其余器物的残料物品还没登记；前置依赖：各材料残料行；退场里程碑：衣物、铁器链补数据时）。
// 只在使用那一刻落盘：实例的 durability 与 wearAnchorDay；没写过即还没用过（1）。散货批次是没用过的新货，头一次使用时分出一件建实例。
// 耐久到 0：同一事务里这一件按质量守恒转成残料（账本按 rules.economyLedger.craft 的成对加工去处与来源），落在使用者脚下；持有边关掉；
// 记下"本来有几件"（wants.<使用者>.<物品>），缺几件由读者按此刻自家存量现算（economy/trade-mind.mjs）。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { kindOfEntity, readPath, writePath, setEntityProp, matchPaths, deleteMatch } from '../../kernel/storage.mjs';
import { ownedCount } from '../economy/surplus.mjs';
import { fixedUnits, fixedScale, fixedToNumber } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { LEDGER, accountsOf, countNumber, lotFor, openAccount, parseAccount, post } from '../economy/ledger.mjs';
import { startingInstance, resourceOfItem } from '../social/outfit.mjs';
import { holdersOf, openHolding, closeHolding } from '../social/holdings.mjs';
import { idStem } from '../lifecycle/terminate.mjs';
import { minutesPerDay } from '../time_env/calendar.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';

/** @typedef {import('../place/stow.mjs').StowEngine} WearEngine */

const ITEM = Object.freeze({ wearPerUse: 'wearPerUse', breaksInto: 'breaksInto', durability: 'durability', anchor: 'wearAnchorDay', mass: 'massKg', classes: 'classes' });

/** 物品行维度（读不到即 null）。 @param {WearEngine} engine @param {object} state @param {string} id @param {string} key @returns {unknown} */
const read = (engine, state, id, key) => dimOrNull(engine, state, kindOfEntity(engine, state, id), id, key)?.value ?? null;

/** 实例批次的账户键前缀。 @param {WearEngine} engine @returns {string} */
const lotPrefix = (engine) => String(Object(ruleValue(engine.docData, LEDGER, 'account')).instanceLotPrefix);

/** 按本人知道的实存销掉补齐的缺件。未交付的挂单不算。 @param {WearEngine} engine @param {object} state @param {string} id @param {unknown} tx */
export function settleWants(engine, state, id, tx) {
  const pattern = engine.P.wants(id, id).pattern;
  for (const { keys, value } of matchPaths(engine, state, pattern, { 0: id })) {
    const item = String(keys[1]);
    if (ownedCount(Object(engine), state, id, resourceOfItem(engine, item)) >= BigInt(Number(value))) {
      deleteMatch(engine, state, pattern, engine.P.wants(id, item).segs, tx);
    }
  }
}

/**
 * 散货账户里分一件出来建实例：同一持有人、同一用途与资源，账本一笔挪到实例批次，随身开持有边。返回实例 id 与它的账户。
 * @param {WearEngine} engine @param {object} state @param {string} holder @param {string} account @param {string} item @param {unknown} tx
 */
function unpack(engine, state, holder, account, item, tx) {
  const { resource, purpose } = parseAccount(engine, account);
  const tags = read(engine, state, item, ITEM.classes);
  const classes = Array.isArray(tags) ? tags.map(String) : [];
  const instance = startingInstance(engine, state, { seq: 0, item, classes }, idStem(engine, kindOfEntity(engine, state, holder), holder), tx);
  const to = openAccount(engine, state, holder, { kind: resource, key: `${lotPrefix(engine)}${instance}` }, purpose, tx);
  const { reason, carryKind } = Object(ruleValue(engine.docData, 'social', 'stow'));
  post(engine, state, { legs: [{ account, delta: -1 }, { account: to, delta: 1 }], reason, refs: { holder, instance } }, tx);
  openHolding(engine, state, { kind: carryKind, holder, subject: instance, terms: {} }, tx);
  return { instance, account: to };
}

/**
 * 一件物品碎了变成几件什么（物品行 breaksInto 的残料，按质量守恒整除）：没写 breaksInto 即 null；除不尽即 E-DIM-STRUCT-FIELD。
 * 质量读 whole（实例或物品行，缺省即物品行）。器物用到碎（本文件）与做工失败的坏件（rules/item/craft.mjs）同用这一处。
 * @param {WearEngine} engine @param {object} state @param {string} item @param {string} [whole] @returns {{residue: string, qty: number} | null}
 */
export function breakPieces(engine, state, item, whole = item) {
  const into = read(engine, state, item, ITEM.breaksInto);
  if (into === null) return null;
  const residue = String(into);
  const mass = fixedUnits(Number(read(engine, state, whole, ITEM.mass)));
  const one = fixedUnits(Number(read(engine, state, residue, ITEM.mass)));
  if (one <= 0n || mass % one !== 0n) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${item} cannot break into whole pieces of ${residue}: masses do not divide`);
  return { residue, qty: Number(mass / one) };
}

/** 碎裂：见文件头。 @param {WearEngine} engine @param {object} state @param {string} holder @param {{instance: string, account: string}} piece @param {string} item @param {bigint} had 碎之前自家有几件 @param {unknown} tx */
function shatter(engine, state, holder, piece, item, had, tx) {
  const { residue, qty } = Object(breakPieces(engine, state, item, piece.instance));
  const { resource, purpose } = parseAccount(engine, piece.account);
  const into = resourceOfItem(engine, residue);
  const rule = Object(ruleValue(engine.docData, LEDGER, 'craft'));
  const here = { ...Object(dim(engine, state, kindOfEntity(engine, state, holder), holder, 'pos').value) };
  // 残料先记进一个过手的空批次（来源腿不能带落点；不并进随身的货，当笔清空），再整份落到脚下：脚下这一处已有同种的堆即并进去（账本的唯一入账点），没有就在这一批上写落点。
  const heap = openAccount(engine, state, holder, { kind: into }, purpose, tx);
  post(engine, state, { legs: [{ account: piece.account, delta: -1 }, { sink: rule.sink, resource, qty: 1 }, { source: rule.source, resource: into, qty }, { account: heap, delta: qty }], reason: rule.reason, refs: { holder, instance: piece.instance } }, tx);
  const down = lotFor(engine, state, { holder, resource: into, purpose, spot: here, from: heap, whole: true }, tx);
  post(engine, state, { legs: [{ account: heap, delta: -qty }, { account: down.account, delta: qty, lot: { splitFrom: parseAccount(engine, heap).key, spot: down.spot } }], reason: rule.reason, refs: { holder } }, tx);
  for (const edge of holdersOf(engine, state, piece.instance)) closeHolding(engine, state, edge.id, tx);
  const path = engine.P.wants(holder, item);
  writePath(state, path, Math.max(countNumber(had), Number(readPath(state, path) ?? 0)), tx);
}

/**
 * 开局器具已经用过一阵：会磨的物品，耐久在 [单次磨损, 1] 里由 draw 给（下界保证开局至少还能用一次），锚点日为今天；不会磨的不动。
 * @param {WearEngine} engine @param {object} state @param {{instance: string, item: string, draw: (min: number) => number}} piece @param {unknown} tx
 */
export function ageStartingPiece(engine, state, { instance, item, draw }, tx) {
  const per = read(engine, state, item, ITEM.wearPerUse);
  if (per === null || read(engine, state, item, ITEM.breaksInto) === null) return;
  setEntityProp(state, instance, ITEM.durability, fixedToNumber(fixedUnits(draw(Number(per)))), tx);
  setEntityProp(state, instance, ITEM.anchor, Math.floor(clockMinute(engine, state) / minutesPerDay(engine)), tx);
}

/**
 * 持有人把账户里的一件器物用了一次（取水装进去等）。不磨的物品什么也不做。返回这一件是否碎了。
 * had = 用之前自家这种器物有几件（调用方按 economy/surplus.mjs#ownedCount 数）。
 * @param {WearEngine} engine @param {object} state @param {{holder: string, account: string, item: string, had: bigint}} use @param {unknown} tx @returns {boolean}
 */
export function wearOnce(engine, state, { holder, account, item, had }, tx) {
  const per = read(engine, state, item, ITEM.wearPerUse);
  if (per === null || read(engine, state, item, ITEM.breaksInto) === null) return false;
  if (!accountsOf(engine, state, holder).some((a) => a.account === account && a.balance > 0n)) return false;
  const { key } = parseAccount(engine, account);
  const prefix = lotPrefix(engine);
  const piece = key.startsWith(prefix) ? { instance: key.slice(prefix.length), account } : unpack(engine, state, holder, account, item, tx);
  const was = fixedUnits(Number(read(engine, state, piece.instance, ITEM.durability) ?? 1));
  const worn = was - fixedUnits(Number(read(engine, state, piece.instance, ITEM.wearPerUse)));
  const left = worn > 0n ? worn : 0n;
  setEntityProp(state, piece.instance, ITEM.durability, fixedToNumber(left < fixedScale() ? left : fixedScale()), tx);
  setEntityProp(state, piece.instance, ITEM.anchor, Math.floor(clockMinute(engine, state) / minutesPerDay(engine)), tx);
  if (left > 0n) return false;
  shatter(engine, state, holder, piece, item, had, tx);
  return true;
}
