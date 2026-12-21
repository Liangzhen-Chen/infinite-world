import { commission, mutateObligation } from '../economy/obligations.mjs';
// 存量单元：开局入账 openStocks 与取用原语 take 的写者 takeWriter（文件后半段）。
// 存量单元开局入账（ALIVE-1 PR-A 接口稿 §2；卷五 §4.7 规则 1 存量单元开账；卷六 §4.22 规则 3 开局 src_genesis 只在第 0 日；李白依亮圳 2026-11-30 11:05 授权批复 Q2 开局装满）。
// openStocks 在开局一步同一笔事务里调（rules/load/mount.mjs#openWorld）：遍历挂存量单元组件类（rules.gen.roleTract）与水体组件类（rules.gen.roleWaterbody）、
// 且 ledgerHolder 为真的地点行（按 id 码点序），开 (地点, 开局用途分区, 液体对应的资源, 新批次) 账户，一笔 post 从 src_genesis 入账 capacityM3。
// 数量：容积按单位表换算成资源账目单位（须安全正整数）；分区取 stockOpening.purpose（存量储备分区）。
// 液体对应的资源：资源词表条目里 resourceField 字段（rules.economyLedger.stockOpening）等于该行 liquid 的那一条，恰一条；没有或多于一条即报错（不拿默认顶）。
// 余额随存档的 accounts 复演，不另存水量；任一行失败，整笔开局事务回滚。不认任何地点 id、液体名或水体类。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimInputsOf, dimOrNull } from '../../kernel/dimensions.mjs';
import { stateMemo, WHOLE_STATE } from '../../kernel/memo.mjs';
import { fixedUnits, fixedScale } from '../../kernel/det-math.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { PHASE } from '../../kernel/transaction.mjs';
import { ruleValue, ruleRow, unitSi } from '../load/registry.mjs';
import { possible, registerInterruptWriter, registerPrimitiveWriter, wholeDone } from '../load/primitive-writers.mjs';
import { headerOf } from '../body/body-plan.mjs';
import { awake, can } from '../body/action-capacity.mjs';
import { outfitRule } from '../social/outfit.mjs';
import { unslowedPieces } from '../travel/trip.mjs';
import { loadOf } from '../body/load.mjs';
import { wearOnce } from '../item/wear.mjs';
import { ownedCount } from '../economy/surplus.mjs';
import { LEDGER, FAM, isSpendable, accountInputs, lotFor, openAccount, post, resourceRow, accountsOf, lotSpot, parseAccount, physicalItemOf, postStockTake, stockTakeAvailable, stockTakePiece, stockTakeRule, takeableMaterials, takePairOfMaterial, takePairs, vocabEntry, countNumber, minQty, qtyOf } from '../economy/ledger.mjs';
import { zoneAt } from './zone.mjs';
import { heapQuantity, openGrowth } from './regrowth.mjs';

/** 本文件读的 engine 字段：账本要的（LedgerEngine）、位置与步速要的（TripEngine）加烘焙层地点树。 @typedef {import('../economy/ledger.mjs').LedgerEngine & import('../travel/trip.mjs').TripEngine & {bake: {placeTree: {kind: string, byLevel: readonly string[], parentOf: ReadonlyMap<string, string | null>}}}} StockEngine */

const STOCK_OPENING = 'stockOpening';
const ACCOUNT = 'account';
const GEN = 'gen';
const ROLE_TRACT = 'roleTract';
const ROLE_WATERBODY = 'roleWaterbody';
const CLASSES = 'classes';

const cmp = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * 开局给存量单元开户并装满（见文件头）。
 * @param {StockEngine} engine @param {object} state @param {unknown} tx
 */
export function openStocks(engine, state, tx) {
  const e = Object(ruleValue(engine.docData, LEDGER, STOCK_OPENING));
  const flag = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT)).holderFlag);
  const roles = [ruleValue(engine.docData, GEN, ROLE_TRACT), ruleValue(engine.docData, GEN, ROLE_WATERBODY)];
  const { kind, byLevel } = engine.bake.placeTree;
  const holders = byLevel.filter((id) => {
    const classes = dimOrNull(engine, state, kind, id, CLASSES)?.value;
    return Array.isArray(classes) && roles.every((r) => classes.includes(r)) && dimOrNull(engine, state, kind, id, flag)?.value === true;
  }).sort(cmp);
  const resources = Object(Object(Object(engine.vocab).families)[FAM.resource]).entries;
  for (const id of holders) {
    const liquid = dim(engine, state, kind, id, String(e.liquidDimension)).value;
    const volume = dim(engine, state, kind, id, String(e.amountDimension)).value;
    const hits = Object.keys(Object(resources)).sort(cmp).filter((r) => Object(resources[r])[String(e.resourceField)] === liquid);
    if (hits.length !== 1) throw new KernelError('E-DIM-REF-MISSING', {}, `${id}: ${String(e.liquidDimension)} ${JSON.stringify(liquid)} must match exactly one resource entry by ${String(e.resourceField)}, found ${hits.length}`);
    const [vn, vd] = unitSi(engine.docData, headerOf(engine, kind, String(e.amountDimension)).unit);
    const [an, ad] = unitSi(engine.docData, resourceRow(engine, hits[0]).unit);
    // 几何容积 → 账目数量：按单位表换算，须是正整数（不截断、不凑整）；账目数量是 BigInt，可超安全整数。
    if (!Number.isSafeInteger(volume)) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `${id}: ${String(e.amountDimension)} ${volume} must be a safe integer`);
    const scaled = BigInt(volume) * vn * ad;
    if (scaled <= 0n || scaled % (vd * an) !== 0n) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `${id}: ${String(e.amountDimension)} ${volume} must convert to a positive safe integer of ${hits[0]} units`);
    const qty = scaled / (vd * an);
    const account = openAccount(engine, state, id, { kind: hits[0] }, String(e.purpose), tx);
    post(engine, state, { legs: [{ source: e.source, resource: hits[0], qty }, { account, delta: qty }], reason: e.reason, refs: { holder: id } }, tx);
  }
  openHeaps(engine, state, tx);
  openGrowth(engine, state, tx);
}

/**
 * 有限的固体堆（土、柴等，没有补给）：stock_kind 条目带 amountField 的各类，凡存量单元行（rules.gen.roleTract、ledgerHolder 真）在 unitField 维度写了材料的，
 * 按 amountField 的体积开户入账一次；账户、来源、分区与水体开局装满同一套。
 * @param {StockEngine} engine @param {object} state @param {unknown} tx
 */
function openHeaps(engine, state, tx) {
  const e = Object(ruleValue(engine.docData, LEDGER, STOCK_OPENING));
  const flag = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT)).holderFlag);
  const { kind, byLevel } = engine.bake.placeTree;
  const kinds = Object(Object(Object(engine.vocab).families)[KIND_FAMILY]).entries;
  const resources = Object(Object(Object(engine.vocab).families)[FAM.resource]).entries;
  for (const code of Object.keys(kinds).sort(cmp)) {
    const { unitField, amountField } = Object(kinds[code]);
    if (typeof amountField !== 'string') continue;
    for (const id of [...byLevel].sort(cmp)) {
      const material = dimOrNull(engine, state, kind, id, String(unitField))?.value;
      if (typeof material !== 'string') continue;
      if (!isStockUnit(engine, state, id) || dimOrNull(engine, state, kind, id, flag)?.value !== true) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${id}: ${String(unitField)} needs a stock unit that can hold accounts`);
      const hits = Object.keys(Object(resources)).filter((r) => Object(resources[r])[String(e.resourceField)] === material);
      if (hits.length !== 1) throw new KernelError('E-DIM-REF-MISSING', {}, `${id}: ${String(unitField)} ${material} must match exactly one resource entry by ${String(e.resourceField)}, found ${hits.length}`);
      const qty = heapQuantity(engine, state, id, amountField, hits[0]);
      const account = openAccount(engine, state, id, { kind: hits[0] }, String(e.purpose), tx);
      post(engine, state, { legs: [{ source: e.source, resource: hits[0], qty }, { account, delta: qty }], reason: e.reason, refs: { holder: id } }, tx);
    }
  }
}

// ---- take 原语写者（ALIVE-1 PR-A 接口稿 §5；卷五 §4.8.2、§4.8.3 规则 1、2、4；李白裁定 K1：全书从存量单元取出东西只有这一个入口，PR-A 只做液体）----
// 解析阶段（takeWriter 被内核 resolve 调用）：按提案时的状态一次定下全部事实——可行性（参数、能力、人在不在取用点上、存量对象种类、方法）、取量 K，返回 advanceMinutes = 投入分钟。
// 写入阶段（write，在事务里）：用本事务此刻的状态把同一份计划重算一遍；重算出的 K 不够（同一提案里前一个 take 已占了容量、取走水源），整笔拒绝
// （写者抛错、事务回滚、时间也不推进）；够就恰取解析阶段定下的 K（多出的不取），所以时间、实际取得件数、状态三者一致。取用只经 ledger.mjs#postStockTake（必须在写入阶段调，错误不吞）。
// 取量 K = min(水源可取件数, ⌊投入分钟 × rateKgPerMinute ÷ 一件质量⌋, 取用者容器还能装的件数)；K 为 0（水源空、投入太少、容器没地方）与写入时 K 不够都是 E-ACT-PRECONDITION；取用者不清醒或能力不够是 E-ACT-CAPACITY（卷九 §2.8、§4.1 capacity 步）。
// 投入分钟不得超过上限：提案带 maxMinutes 即它（菜单经效果族给本动作类的上限），不带取各动作类上限的最大值；带的不得高于那个最大值。超限 E-ACT-PRECONDITION。
// 取用必须到场（李白 12-11 收口三裁定 a；玩家与居民同一条：要取先走过去，走路是另一件事，travel/walk.mjs）：取用点 place 是带 accessStock 的行（设施或地点）→ 它指向的存量单元，取用者须就在这个取用点上；
// 本身是存量单元 → 取用者所在地点的所属存量单元（卷五 §4.7 规则 9）须是它。两种由 stockUnitOf 一处解出，人不在跟前一律 E-ACT-PRECONDITION（why_not_same_place），不替人走路、不隔空取。
// 存量对象种类按 stock_kind 词表条目与存量单元行的维度判（条目 unitField 指的维度装着这个对象即属于这一类），方法行 stockKinds 须含该类；条目 taker 没有对应处理项的种类以 E-ACT-PRECONDITION 加世界内原因拒绝。
// 容器：取用者名下账户里的容器件（实例批次一件一件；散货按件数展开），读物品行的 holdsLiquid、sealed（物态要求才读）、volumeCapacity、maxLoadKg：用到的字段读不到即 E-DIM-UNKNOWN-READ，不跳过这件容器；
// 物态要求容器盛液体而物品行没有 holdsLiquid 或为假的，不算盛得住，跳过且不报错（布袋之类）。已装着的取用产物没有位置边（卷三乙 K-2 未建），按固定装载规则占容量：
// 已持有的取用产物按资源代号升序、容器按序，逐个容器先装满再下一个（同卷三乙 K-9 次序），装不下的不再占；装完剩下的容量才是还能再取的件数。全程 BigInt 有理数（SI 换算经单位表），向下取整，不经浮点。
// 装载按「持有人 + 在哪儿」分开算（where：null 即随身，地点即放在那一处的批次；李白线 11 裁定方案 A）：放下、拿起容器时按同一规则算出它盛的那一份，一起挪（stow.mjs），不另记状态。
// 拿起与放下同一规则：这件容器按装载次序分到什么就带什么，分不到的拿起来是空的，要水再单独拿（李白线 11 裁定）。
// 阶段性简化（总纲 1.3.3）：内容物与容器没有固定绑定，哪件盛着什么由装载次序现算；原因：卷三乙 K-2 的装载边未建。退场条件：K-2 容器与内容物的显式装载边落地，改读那条边、撤掉现算。

const ACCESS_STOCK = 'accessStock';
const METHODS = 'harvestMethods';
const ACT = 'act';
const ADVANCE_MAX = 'advanceMaxMinutes';
const INSTANCE_LOT = 'instanceLotPrefix';
const KIND_FAMILY = 'stock_kind';
const MATTER_FAMILY = 'matter';
const ITEM = Object.freeze({ holds: 'holdsLiquid', sealed: 'sealed', volume: 'volumeCapacity', maxLoad: 'maxLoadKg' });
const POS = 'pos';
/** 拒收（E-ACT-PRECONDITION）：why 给开发者看；facts 是给玩家看的客观事实（reason 代号与数，PLAY1 李白 12-02 全甲），经 errors.mjs#factsOf 回到回包。 */
const refuse = (/** @type {string} */ why, /** @type {Record<string, string | number>} */ facts = {}) => new KernelError('E-ACT-PRECONDITION', facts, why);
const gcd = (/** @type {bigint} */ a, /** @type {bigint} */ b) => { let x = a < 0n ? -a : a; let y = b < 0n ? -b : b; while (y !== 0n) [x, y] = [y, x % y]; return x; };

// 有理数 [分子, 分母]（分母恒正），只在本文件算装载与件数用。
/** @typedef {readonly bigint[]} Rat */
/** @param {Rat} a @param {Rat} b @returns {Rat} */
const mulR = (a, b) => [a[0] * b[0], a[1] * b[1]];
/** @param {Rat} a @param {Rat} b @returns {Rat} */
const subR = (a, b) => [a[0] * b[1] - b[0] * a[1], a[1] * b[1]];
/** ⌊a ÷ b⌋（b 为正）。 @param {Rat} a @param {Rat} b @returns {bigint} */
const floorDivR = (a, b) => {
  const n = a[0] * b[1];
  const d = a[1] * b[0];
  return n >= 0n ? n / d : -((-n + d - 1n) / d);
};
const minB = (/** @type {bigint} */ a, /** @type {bigint} */ b) => (a < b ? a : b);
/** 一个有量纲的维度值 → SI 有理数。 @param {StockEngine} engine @param {string} kind @param {string} dimension @param {unknown} value @returns {Rat} */
function siOf(engine, kind, dimension, value) {
  const [n, d] = unitSi(engine.docData, headerOf(engine, kind, dimension).unit);
  const num = fixedUnits(Number(value)) * n;
  const den = fixedScale() * d;
  const g = gcd(num, den);
  return [num / g, den / g];
}

/** 取用点解出的存量单元。 @param {StockEngine} engine @param {object} state @param {string} place @returns {{unit: string, facility: boolean}} */
function stockUnitOf(engine, state, place) {
  const kind = engine.bake.placeTree.kind;
  if (!engine.bake.placeTree.parentOf.has(place)) throw new KernelError('E-DIM-REF-MISSING', {}, `take.place ${JSON.stringify(place)}: not a ${kind} row`);
  const access = dimOrNull(engine, state, kind, place, ACCESS_STOCK)?.value;
  if (typeof access === 'string') {
    if (!isStockUnit(engine, state, access)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${place}.${ACCESS_STOCK} ${access}: not a stock unit`);
    return { unit: access, facility: true };
  }
  if (isStockUnit(engine, state, place)) return { unit: place, facility: false };
  throw refuse(`${place}: there is nothing here to draw from (no stock unit, no access to one)`, { reason: 'why_no_source_here' });
}

/** 是否存量单元（挂 rules.gen.roleTract 所指组件类）。 @param {StockEngine} engine @param {object} state @param {string} id @returns {boolean} */
function isStockUnit(engine, state, id) {
  const classes = dimOrNull(engine, state, engine.bake.placeTree.kind, id, CLASSES)?.value;
  return Array.isArray(classes) && classes.includes(ruleValue(engine.docData, GEN, ROLE_TRACT));
}

/** 某地点所属的存量单元（卷五 §4.7 规则 9）：自己挂存量单元组件类即自己，否则沿包含树由近及远第一个挂的祖先，都没有为 null。 @param {StockEngine} engine @param {object} state @param {string} placeId @returns {string | null} */
function owningStockUnit(engine, state, placeId) {
  return [placeId, ...engine.bake.placeTree.ancestorsOf(placeId)].find((p) => isStockUnit(engine, state, p)) ?? null;
}

/**
 * 此处取用点（「人站在这儿够得着哪些取用点」全书唯一判法；李白 12-12 裁定）：人站在 spot 这一处时，
 * ① 所在地点链上带取用设施的点（accessStock 读得到：人就在那个设施里面），由近及远；② 脚下所属的存量单元（owningStockUnit：这片地上的散装固体，土、柴、庄稼，站在其中任何一处都够得着）。
 * 同一个点只列一次。取用写者的在场核对（planTake → standsAt）、菜单取用点候选（drawablePoint）、此处投影的取用点余量（social/observer.mjs#perceive 的 sources：给玩家看的眼前、
 * 写知情、居民判断堆空没空是同一份）、居民探眼前的取用点（act/mind.mjs、act/work-mind.mjs）都读这一处，不各判各的。不认任何地点代号。只读。
 * 只取决于这条地点链上各行的维度（取用设施、组件类）：这些没变就不重算。
 * @param {StockEngine} engine @param {object} state @param {string} spot 人所在的地点（zone.mjs#zoneAt） @returns {readonly string[]}
 */
export function drawPointsAt(engine, state, spot) {
  const tree = engine.bake.placeTree;
  const chain = [spot, ...tree.ancestorsOf(spot)];
  return stateMemo(state, engine, [POINTS_MEMO, spot], () => {
    const facilities = chain.filter((p) => typeof dimOrNull(engine, state, tree.kind, p, ACCESS_STOCK)?.value === 'string');
    const unit = owningStockUnit(engine, state, spot);
    return Object.freeze(unit === null || facilities.includes(unit) ? facilities : [...facilities, unit]);
  }, chain.flatMap((p) => dimInputsOf(Object(engine), p)));
}
const POINTS_MEMO = 'rules/place/resource-field.mjs#drawPointsAt';

/**
 * place 是不是站在 spot 的人的此处取用点之一（drawPointsAt 的成员判定，同一处判）。此处取用点都在 spot 的地点链上：不在链上的一步排除，不必取整张表
 * （居民一回拿主意里要对很多别处的点问这一句，social/observer.mjs#believedEmpty）。
 * @param {StockEngine} engine @param {object} state @param {string} spot @param {string} place @returns {boolean}
 */
export function drawsFromHere(engine, state, spot, place) {
  return (place === spot || engine.bake.placeTree.ancestorsOf(spot).includes(place)) && drawPointsAt(engine, state, spot).includes(place);
}

/**
 * 这批货是不是在 where：null 即随身（没有落点），地点即落点在那一处。
 * @param {StockEngine} engine @param {object} state @param {string} account @param {string | null} where @returns {boolean}
 */
export function lotAt(engine, state, account, where) {
  const spot = lotSpot(engine, state, account);
  return where === null ? spot === null : spot !== null && zoneAt(engine, state, spot) === where;
}

/**
 * 持有人在 where 的容器件（随身与放在某处的分开算；只认账户：账户件数与实例是同一件东西，持有边不另算，同 rules/body/load.mjs#carriedKgOf 的口径，所以不会重复算）：
 * 账户资源对应的物品行挂 outfit.containerClass 的才算；实例批次（账户键 = instanceLotPrefix + 实例 id）读实例本身的维度，散货读物品行并按件数展开。
 * 次序是纯物理规则（李白 12-05 #122 裁定）：用过的逐件器具在前，没用过的散货在后；各按 (sort 码点序, idx)。
 * @param {StockEngine} engine @param {object} state @param {string} holder @param {string | null} where
 * @returns {Array<{id: string, kind: string, sort: string, idx: number, resource: string, used: boolean}>}
 */
function containersOf(engine, state, holder, where) {
  const o = outfitRule(engine);
  const lotPrefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
  /** @type {Map<string, {id: string, kind: string, sort: string, idx: number, resource: string, used: boolean}>} */
  const instances = new Map();
  /** @type {Array<{id: string, kind: string, sort: string, idx: number, resource: string, used: boolean}>} */
  const bulk = [];
  for (const a of accountsOf(engine, state, holder)) {
    if (a.balance <= 0 || !isSpendable(engine, a.purpose)) continue; // 账户扣到 0 仍保留（ledger.mjs#post），已转走的容器不算
    if (!lotAt(engine, state, a.account, where)) continue; // 别处的容器装不了这一处的东西（ALIVE-1 PR-B0）
    const item = vocabEntry(engine, FAM.resource, a.resource)[String(o.resourceItemField)];
    if (typeof item !== 'string') continue;
    const kind = kindOfEntity(engine, state, item);
    const classes = dimOrNull(engine, state, kind, item, CLASSES)?.value;
    if (!Array.isArray(classes) || !classes.includes(o.containerClass)) continue;
    if (a.key.startsWith(lotPrefix)) { const id = a.key.slice(lotPrefix.length); instances.set(id, { id, kind: kindOfEntity(engine, state, id), sort: id, idx: 0, resource: a.resource, used: true }); continue; }
    for (let i = 0; i < a.balance; i++) bulk.push({ id: item, kind, sort: a.account, idx: i, resource: a.resource, used: false });
  }
  const order = (/** @type {{sort: string, idx: number}} */ a, /** @type {{sort: string, idx: number}} */ b) => cmp(a.sort, b.sort) || a.idx - b.idx;
  return [...[...instances.values()].sort(order), ...bulk.sort(order)];
}

/**
 * 固定装载规则（全书只此一处，roomFor 与存放原语 stow 同用）：持有人在 where 的容器按 containersOf 次序，物态要求的容器筛过（matter），
 * 同在 where 的取用产物按资源代号升序、容器按序，逐个容器先装满再下一个，装不下的不再占。返回每个容器装完后的余量与装了什么、几件。
 * leaving（可缺）：同一笔交割里持有人自己要交出去的那一腿 {account, qty}——交的若是容器，这几件（那批货里排在最后的 qty 件，lastPieces）按已经离手算，不参与装载；
 * 交的不是容器即无影响。预核「交割之后还装不装得下」用它（requireContainerRoom），与交割时照真实的交割后状态算出来的是同一个数。
 * @param {StockEngine} engine @param {object} state @param {string} holder @param {{needsHolds: boolean, needsSealed: boolean}} matter @param {string | null} where @param {Leaving | null} [leaving]
 * @returns {Array<{c: ReturnType<typeof containersOf>[number], vol: Rat, mass: Rat, holds: Map<string, bigint>}>}
 */
function loadedSpace(engine, state, holder, matter, where, leaving = null) {
  const gone = leaving === null ? null : leavingPieces(engine, state, holder, leaving);
  const pairs = takePairs(engine);
  const accounts = accountsOf(engine, state, holder).filter((a) => lotAt(engine, state, a.account, where));
  const held = [...new Set(pairs.map((p) => p.product))].sort(cmp).map((p) => ({ product: p, pieces: BigInt(accounts.filter((a) => a.resource === p).reduce((s, a) => s + a.balance, 0n)) })).filter((b) => b.pieces > 0n);
  /** @type {Array<{c: ReturnType<typeof containersOf>[number], vol: Rat, mass: Rat, holds: Map<string, bigint>}>} */
  const space = [];
  for (const c of containersOf(engine, state, holder, where)) {
    if (gone !== null && gone(c)) continue;
    if (matter.needsHolds && dimOrNull(engine, state, c.kind, c.id, ITEM.holds)?.value !== true) continue;
    if (matter.needsSealed && dim(engine, state, c.kind, c.id, ITEM.sealed).value !== true) continue;
    space.push({ c, vol: siOf(engine, c.kind, ITEM.volume, dim(engine, state, c.kind, c.id, ITEM.volume).value), mass: siOf(engine, c.kind, ITEM.maxLoad, dim(engine, state, c.kind, c.id, ITEM.maxLoad).value), holds: new Map() });
  }
  for (const b of held) {
    let left = b.pieces;
    const piece = pieceOf(engine, pairs, b.product);
    for (const s of space) {
      const fit = minB(minB(floorDivR(s.vol, piece.volumeSi), floorDivR(s.mass, piece.massSi)), left);
      if (fit <= 0n) continue;
      s.vol = subR(s.vol, mulR([fit, 1n], piece.volumeSi));
      s.mass = subR(s.mass, mulR([fit, 1n], piece.massSi));
      s.holds.set(b.product, fit);
      left -= fit;
    }
  }
  return space;
}

/** 同一笔交割里持有人自己要交出去的那一腿：账户串与件数。 @typedef {Readonly<{account: string, qty: bigint}>} Leaving */

/**
 * 一批货里要放下、拿起或转出的那 qty 件容器是装载次序里的哪几件（全书只此一处认）：逐件的容器（instance 非 null）就是它自己，散货容器是序号落在末尾 qty 件里的。
 * vesselContents（这几件此刻盛着什么）与 loadedSpace 的 leaving（这几件按已离手算）同用。
 * @param {{account: string, balance: bigint, qty: bigint, instance: string | null}} q @returns {(c: {sort: string, idx: number}) => boolean}
 */
const lastPieces = (q) => (c) => (q.instance !== null ? c.sort === q.instance : c.sort === q.account && BigInt(c.idx) >= q.balance - q.qty && BigInt(c.idx) < q.balance);

/** leaving 那一腿在 holder 随身容器里对应的那几件（见 lastPieces）；那一户不是这个人的、或已没有余额即一件也不对应。 @param {StockEngine} engine @param {object} state @param {string} holder @param {Leaving} leaving */
function leavingPieces(engine, state, holder, leaving) {
  const row = accountsOf(engine, state, holder).find((a) => a.account === leaving.account);
  if (row === undefined) return () => false;
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
  const { key } = parseAccount(engine, leaving.account);
  return lastPieces({ account: leaving.account, balance: row.balance, qty: leaving.qty, instance: key.startsWith(prefix) ? key.slice(prefix.length) : null });
}

/** 一件容器装了几件（各种产物合计）。 @param {{holds: Map<string, bigint>}} s @returns {bigint} */
const loadedPieces = (s) => [...s.holds.values()].reduce((n, x) => n + x, 0n);

/** 一种取用产物的一件（stockTakePiece）。 @param {StockEngine} engine @param {ReadonlyArray<{stockResource: string, product: string}>} pairs @param {string} p */
const pieceOf = (engine, pairs, p) => stockTakePiece(engine, String(Object(pairs.find((x) => x.product === p)).stockResource), p);

/**
 * 取用者的容器还能再装多少件取用产物 product（见文件头装载规则）。
 * @param {StockEngine} engine @param {object} state @param {string} holder @param {string} product @param {{needsContainer: boolean, needsHolds: boolean, needsSealed: boolean}} matter 取出来的东西的物态条目（K-1）
 * @param {readonly string[]} [skip] @param {Leaving | null} [leaving] 同一笔交割里他自己要交出去的那一腿（见 loadedSpace） @returns {bigint}
 */
function roomFor(engine, state, holder, product, matter, skip = [], leaving = null) {
  const out = leaving === null ? '' : `${leaving.account}#${leaving.qty}`;
  return stateMemo(state, engine, [ROOM_MEMO, holder, product, matter.needsHolds, matter.needsSealed, skip.join(), out], () => computeRoom(engine, state, holder, product, matter, skip, leaving), WHOLE_STATE);
}
const ROOM_MEMO = 'rules/place/resource-field.mjs#roomFor';

/**
 * roomFor 的取值（不缓存；估算、计划、校验在状态没变时共用）。skip = 决策层打算留空的容器资源：手上另有同种用过的器具时，这些没用过的件不计余量（装载本身仍按 containersOf 的物理次序）。
 * @param {StockEngine} engine @param {object} state @param {string} holder @param {string} product @param {{needsContainer: boolean, needsHolds: boolean, needsSealed: boolean}} matter @param {readonly string[]} skip @param {Leaving | null} leaving @returns {bigint}
 */
function computeRoom(engine, state, holder, product, matter, skip, leaving) {
  // 散装固体（柴、陶土、熟粮）不用容器装，背着走：还能再背几件看负重（同 gatherHere），不看容器容积。
  if (!matter.needsContainer) {
    const item = String(physicalItemOf(engine, product));
    // 上限：背到承载能力（千克）为止必已走不快（再多的件数没有意义，也不让定点负重溢出）；承载能力读不到即报错，不当作没上限。
    const capacity = loadOf(engine, state, holder).loadCapacityKg;
    if (!capacity.known || capacity.value === null) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${holder}: load capacity unknown (${capacity.gaps.join(', ')}), cannot tell how much it can carry`);
    return BigInt(carryable(engine, state, holder, item, Math.ceil(Number(capacity.value) / Number(dim(engine, state, kindOfEntity(engine, state, item), item, 'massKg').value)) + 1));
  }
  const piece = pieceOf(engine, takePairs(engine), product);
  const space = loadedSpace(engine, state, holder, matter, null, leaving);
  const spare = new Set(space.filter((s) => s.c.used && skip.includes(s.c.resource)).map((s) => s.c.resource));
  return space.filter((s) => s.c.used || !spare.has(s.c.resource)).reduce((sum, s) => sum + minB(floorDivR(s.vol, piece.volumeSi), floorDivR(s.mass, piece.massSi)), 0n);
}

/** 要容器装的取出物态（stock_kind 族各条的 matter 去重）。 @param {StockEngine} engine @returns {Array<{needsContainer: boolean, needsHolds: boolean, needsSealed: boolean}>} */
function drawnMatters(engine) {
  const entries = Object(Object(Object(engine.vocab).families)[KIND_FAMILY]).entries;
  /** @type {Map<string, {needsContainer: boolean, needsHolds: boolean, needsSealed: boolean}>} */
  const matters = new Map();
  for (const id of Object.keys(entries).sort(cmp)) {
    const code = Object(entries[id]).matter;
    if (typeof code !== 'string') continue;
    const m = Object(vocabEntry(engine, MATTER_FAMILY, code));
    if (m.needsContainer === false) continue;
    /** @type {{needsContainer: true, needsHolds: boolean, needsSealed: boolean}} */
    const matter = { needsContainer: true, needsHolds: m.needsHolds === true, needsSealed: m.needsSealed === true };
    matters.set(`${matter.needsHolds}/${matter.needsSealed}`, matter);
  }
  return [...matters.values()];
}

/** 依取用产物和容器的实际物性判断能否携带一件补给。 */
export function suppliesVessel(engine, state, vessel, product) {
  const unit = typeof vessel === 'string' ? vesselFor(engine, state, vessel, '') : vessel;
  return unit !== null && drawnMatters(engine).some((matter) => vesselHolds(engine, state, unit, { product, matter }) > 0);
}

/**
 * 持有人在 where 的容器里哪些装着东西、各装了什么（对每种取出物态各按装载规则装一遍，任一种装下了就算）。键 = 容器的 sort 与 idx（containersOf 的次序键；实例容器 sort 是实例 id，散货容器 sort 是账户串、idx 是第几件）。
 * @param {StockEngine} engine @param {object} state @param {string} holder @param {string | null} where @returns {Map<string, Map<string, bigint>>}
 */
function loadedContainers(engine, state, holder, where) {
  /** @type {Map<string, Map<string, bigint>>} */
  const out = new Map();
  for (const matter of drawnMatters(engine)) for (const s of loadedSpace(engine, state, holder, matter, where)) if (s.holds.size > 0) out.set(containerKey(s.c.sort, s.c.idx), s.holds);
  return out;
}

/** 随身的容器里哪些已被取来的东西装着（容器键集合）。 @param {StockEngine} engine @param {object} state @param {string} holder @returns {Set<string>} */
export function drawnContainers(engine, state, holder) {
  return new Set(loadedContainers(engine, state, holder, null).keys());
}

/**
 * 这批货里要放下、拿起或转出的 qty 件容器（排在最后的那几件）此刻盛着什么：资源 → 件数。按这批货现在所在处（随身，或放着的那一处）的装载规则算；
 * 逐件的容器（instance 非 null）看它自己，散货容器看序号落在末尾 qty 件里的。stow 搬内容物、trade 拒卖盛着东西的容器、居民挑哪件盛着水的提出门（act/mind.mjs）同用这一处。只读。
 * @param {StockEngine} engine @param {object} state @param {{holder: string, account: string, balance: bigint, qty: bigint, instance: string | null}} q
 * @returns {Map<string, bigint>}
 */
export function vesselContents(engine, state, q) {
  const spot = lotSpot(engine, state, q.account);
  const where = spot === null ? null : zoneAt(engine, state, spot);
  /** @type {Map<string, bigint>} */
  const out = new Map();
  if (spot !== null && where === null) return out;
  const picked = lastPieces(q);
  for (const [key, holds] of loadedContainers(engine, state, q.holder, where)) {
    const [sort, idx] = JSON.parse(key);
    if (picked({ sort, idx })) for (const [product, n] of holds) out.set(product, (out.get(product) ?? 0n) + n);
  }
  return out;
}

/** 这批货里要转出的 qty 件容器是否盛着取来的东西（vesselContents 非空）。 @param {StockEngine} engine @param {object} state @param {Parameters<typeof vesselContents>[2]} q @returns {boolean} */
export function vesselHoldsDrawn(engine, state, q) {
  return vesselContents(engine, state, q).size > 0;
}

/** 随身的容器还能再装几件这种取用产物（各取出物态里最多的那个）；leaving 即同一笔里他自己要交出去的那一腿（交的是容器即按已离手算）。 @param {StockEngine} engine @param {object} state @param {string} holder @param {string} product @param {Leaving | null} [leaving] @returns {bigint} */
function roomOnPerson(engine, state, holder, product, leaving = null) {
  return drawnMatters(engine).reduce((most, m) => { const n = roomFor(engine, state, holder, product, m, [], leaving); return n > most ? n : most; }, 0n);
}

/** 随身容器装不下时给玩家看的拒因键（语言包 world/i18n/labels.zh.json 的同名条目）。 */
const WHY_NO_CONTAINER = 'why_no_container';

/**
 * 入账守卫——要容器装的东西往一个人随身收之前，全书只此一处核「交割之后装不装得下」：resource 是要容器装的取用产物（takePairs 的产物，如水）、
 * 而 holder 随身的容器（扣掉同一笔里他自己要交出去的那几件，why.leaving）再装不下 qty 件（roomOnPerson）即 E-ACT-PRECONDITION，带拒因。别的货不问。
 * 不变量是交割后的净结果：收下货的那一刻他身上还有容器装着它。两种问法同一个数——
 *   预核（还没动账）：把对方要收的那一腿当 leaving 交进来，按「那几件容器已经离手」算；挂单、还价、续期、应单预核、挂单视野与居民看单作不作数都这样问。
 *   交割（事务内）：交容器的那一腿先落账，再照真实的状态问（不带 leaving）；economy/trade.mjs#bilateralTrade。
 * 拒因：本来就装不下是 why.reason（缺省是收的人自己缺容器；别人的腿由调用方换键）；带着那几件容器装得下、交出去就装不下了是 why.reasonIfLeaving（缺省同 reason）。
 * 调用方：拿起放着的（place/stow.mjs 的 pick，没有对交的一腿）；成交与转让的收货一腿、挂单与应单各处预核（economy/trade.mjs#requireRoomToReceive 一处转来）。
 * 取用（planTake）按同一套装载规则算出的余量（roomFor）定取几件、一件也装不下才拒，不经这里。只读。
 * @param {StockEngine} engine @param {object} state @param {string} holder @param {string} resource @param {bigint} qty
 * @param {{reason?: string, leaving?: Leaving | null, reasonIfLeaving?: string}} [why]
 */
export function requireContainerRoom(engine, state, holder, resource, qty, why = {}) {
  if (!takePairs(engine).some((t) => t.product === resource)) return;
  const reason = why.reason ?? WHY_NO_CONTAINER;
  const leaving = why.leaving ?? null;
  if (roomOnPerson(engine, state, holder, resource, leaving) >= qty) return;
  const stranded = leaving !== null && roomOnPerson(engine, state, holder, resource) >= qty;
  throw refuse(`${holder} has no container with room for ${qty} of ${resource}${stranded ? ` once ${leaving.account} is handed over` : ''}`, { reason: stranded ? why.reasonIfLeaving ?? reason : reason });
}

/** 容器键（装载规则按它认哪一件容器）。 @param {string} sort @param {number} idx @returns {string} */
export const containerKey = (sort, idx) => JSON.stringify([sort, idx]);

/** kernelApi advanceCeiling。提案能推进的最长分钟数：rules.act.advanceMaxMinutes 按目录原语取所属动作类上限。无类别的直接提案沿用全局上界。 @param {Pick<StockEngine, 'docData'>} engine @param {string} [op] @returns {number} */
export function advanceCeiling(engine, op) {
  if (op !== undefined) {
    const limit = Object(engine).actions.limits.get(op);
    if (!Number.isSafeInteger(limit) || limit <= 0) throw new KernelError('E-ACT-ROW', {}, 'missing work limit for ' + op);
    return limit;
  }
  return Math.max(...Object.values(Object(ruleValue(engine.docData, ACT, ADVANCE_MAX))).map(Number));
}

/**
 * 存量对象 stock 在存量单元 unit 里属于哪一类（stock_kind 条目的 unitField 指的维度装着它）；没有一类认它即 null。
 * @param {StockEngine} engine @param {object} state @param {string} unit @param {string} stock @returns {{id: string, entry: Record<string, unknown>} | null}
 */
function stockKindOf(engine, state, unit, stock) {
  const entries = Object(Object(Object(engine.vocab).families)[KIND_FAMILY]).entries;
  for (const id of Object.keys(entries).sort(cmp)) {
    const field = Object(entries[id]).unitField;
    if (typeof field === 'string' && dimOrNull(engine, state, engine.bake.placeTree.kind, unit, field)?.value === stock) return { id, entry: Object(entries[id]) };
  }
  return null;
}

/**
 * 液体的取法（stock_kind 条目 taker 为 liquid）：材料配成取用水源 → 水源可取件数、容器还能装的件数、一件的质量（SI 千克，有理数，不先截断）。
 * @param {StockEngine} engine @param {object} state @param {{actor: string, unit: string, stock: string, matter: {needsContainer: boolean, needsHolds: boolean, needsSealed: boolean}}} t
 * @returns {{stockResource: string, product: string, available: bigint, room: bigint, pieceMass: Rat}}
 */
function takeLiquid(engine, state, t) {
  const pair = takePairOfMaterial(engine, t.stock);
  if (pair === null) throw refuse(`${t.stock} is not a stock this world can draw from yet`, { reason: 'why_cannot_draw' });
  const available = stockTakeAvailable(engine, state, { unit: t.unit, stockResource: pair.stockResource, product: pair.product });
  const room = roomFor(engine, state, t.actor, pair.product, t.matter);
  return { stockResource: pair.stockResource, product: pair.product, available, room, pieceMass: stockTakePiece(engine, pair.stockResource, pair.product).massSi };
}
/**
 * 固体的取法（taker 为 solid）：散着背走，不用容器；还能取几件 = 背上它步速不变慢的件数（travel/trip.mjs#unslowedPieces）。
 * @param {StockEngine} engine @param {object} state @param {{actor: string, unit: string, stock: string}} t @returns {ReturnType<typeof takeLiquid>}
 */
function takeSolid(engine, state, t) {
  const pair = takePairOfMaterial(engine, t.stock);
  if (pair === null) throw refuse(`${t.stock} is not a stock this world can draw from yet`, { reason: 'why_cannot_draw' });
  const available = stockTakeAvailable(engine, state, { unit: t.unit, stockResource: pair.stockResource, product: pair.product });
  const pieceMass = stockTakePiece(engine, pair.stockResource, pair.product).massSi;
  return { stockResource: pair.stockResource, product: pair.product, available, room: BigInt(carryable(engine, state, t.actor, pair.item, countNumber(minQty(available, BigInt(Number.MAX_SAFE_INTEGER))))), pieceMass };
}

/** 还背得动几件这种物品（不超过 max）。 @param {StockEngine} engine @param {object} state @param {string} actor @param {string} item @param {number} max @returns {number} */
const carryable = (engine, state, actor, item, max) => unslowedPieces(engine, state, actor, Number(dim(engine, state, kindOfEntity(engine, state, item), item, 'massKg').value), max);

/** stock_kind 条目 taker 指的处理项表（加一种取法只添一项）。 */
const TAKERS = Object.freeze({ liquid: takeLiquid, solid: takeSolid });

/** 物态条目里装容器要看的几项。 @param {Record<string, unknown>} m */
const matterFlags = (m) => ({ needsContainer: m.needsContainer !== false, needsHolds: m.needsHolds === true, needsSealed: m.needsSealed === true });

/**
 * take 的计划（解析阶段与写入阶段同一份纯读计算，见文件头）。settling 为真即到期结算：人清醒、做得了这种取法只在开工时核，到期只按此刻实有的（人还在取用点上、还剩多少、装得下多少）结算。
 * @param {StockEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {boolean} [settling]
 * @returns {{place: string, obligation: unknown, unit: string, stockResource: string, product: string, qty: number, ground: number, advanceMinutes: number, actor: string, matter: ReturnType<typeof matterFlags>}}
 */
function planTake(engine, state, effect, settling = false) {
  for (const k of ['intent', 'spot']) if (Object.hasOwn(effect, k)) throw new KernelError('E-EFF-PARAM', {}, `take.${k}: not supported yet (intent parts and cell taking are owed), not silently ignored`);
  const actor = String(effect.actor);
  const place = String(effect.place);
  const stock = String(effect.stock);
  const effort = Number(effect.effortMinutes);
  const ceiling = advanceCeiling(engine);
  const limit = Object.hasOwn(effect, 'maxMinutes') ? Number(effect.maxMinutes) : ceiling;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > ceiling) throw new KernelError('E-EFF-PARAM', {}, `take.maxMinutes must be an integer in [1, ${ceiling}]`);
  if (!Number.isSafeInteger(effort) || effort < 1) throw new KernelError('E-EFF-PARAM', {}, 'take.effortMinutes must be a positive integer');
  if (effort > limit) throw refuse(`${effort} minute(s) of work is more than one outing allows (${limit})`, { reason: 'why_outing_too_long', minutes: effort, limit });
  const method = Object(ruleRow(engine.docData, METHODS, String(effect.method)));
  if (!settling) {
    const up = awake(engine, state, actor);
    if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${actor} is not awake (${up.reason})`);
    for (const cap of method.capabilities) {
      const c = can(engine, state, actor, cap);
      if (!c.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${actor} cannot ${String(effect.method)}: ${cap} not enough (${c.reason})`);
    }
  }
  const { unit } = stockUnitOf(engine, state, place);
  if (!standsAt(engine, state, actor, place)) throw refuse(`${actor} is not at ${place}, cannot draw from it from here`, { reason: 'why_not_same_place' });
  const kind = stockKindOf(engine, state, unit, stock);
  if (kind === null) throw refuse(`${unit} holds no ${stock} that can be drawn (only liquids can be drawn so far)`, { reason: 'why_cannot_draw' });
  if (!method.stockKinds.includes(kind.id)) throw refuse(`${String(effect.method)} cannot work ${kind.id} stock`, { reason: 'why_method_unfit' });
  const taker = kind.entry.taker;
  if (typeof taker !== 'string' || !Object.hasOwn(TAKERS, taker)) throw refuse(`${kind.id} stock cannot be taken yet: no way to do it has been built`, { reason: 'why_cannot_draw' });
  if (typeof kind.entry.matter !== 'string') throw refuse(`${kind.id} stock: what it turns into once taken is not known, it cannot be put into a container`, { reason: 'why_cannot_draw' });
  const matter = Object(vocabEntry(engine, MATTER_FAMILY, kind.entry.matter));
  const t = TAKERS[taker](engine, state, { actor, unit, stock, matter: matterFlags(matter) });
  const byEffort = floorDivR([BigInt(effort) * fixedUnits(Number(method.rateKgPerMinute)), fixedScale()], t.pieceMass);
  const cap = Object.hasOwn(effect, 'maxQty') ? qtyOf(effect.maxQty) : t.room;
  if (Object.hasOwn(effect, 'maxQty') && (cap === null || cap < 1n)) throw new KernelError('E-EFF-PARAM', {}, 'take.maxQty must be a positive integer');
  // 已开工的固体按整件结算。随身放不下时整批留在脚下，液体仍须有容器。
  const worked = minB(minB(t.available, byEffort), cap ?? t.room);
  const qty = settling && !matter.needsContainer ? worked : minB(worked, t.room);
  if (qty < 1n) {
    if (t.available < 1n) throw refuse(`${unit} has run dry of ${stock}`, { reason: 'why_source_dry' });
    if (t.room < 1n && matter.needsContainer === false) throw refuse(`${actor} cannot carry any more ${t.product}`, { reason: 'why_too_heavy' });
    if (t.room < 1n) throw refuse(`${actor} has no container with room left for ${t.product}`, { reason: 'why_no_container' });
    throw refuse(`${effort} minute(s) of effort draws less than one piece`, { reason: 'why_effort_too_small', minutes: effort });
  }
  if (effect.obligation !== undefined) {
    commission(engine, state, effect.obligation, actor, place, t.product, countNumber(qty));
  }
  return { obligation: effect.obligation, place, unit, stockResource: t.stockResource, product: t.product, qty: countNumber(qty), ground: qty > t.room ? countNumber(qty) : 0, advanceMinutes: effort, actor, matter: matterFlags(matter) };
}

/**
 * 取用者此刻是不是就在取用点上（planTake、sourceHere 与菜单候选 drawablePoint 同一处判）：place 是他所站那一处的此处取用点之一（drawPointsAt：
 * 人在其中的取用设施，或脚下所属的存量单元）。读不到所在为假。
 * @param {StockEngine} engine @param {object} state @param {string} actor @param {string} place @returns {boolean}
 */
function standsAt(engine, state, actor, place) {
  const here = zoneAt(engine, state, dim(engine, state, kindOfEntity(engine, state, actor), actor, POS).value);
  return here !== null && drawsFromHere(engine, state, here, place);
}

/**
 * 一个地点取得出什么：[{stock, product, matter}]，只看它接的是哪种存量，不看还剩多少。居民记得的就是这些，枯没枯要到了才知道。只读。
 * @param {StockEngine} engine @param {object} state @param {string} place
 * @returns {ReadonlyArray<Readonly<{stock: string, product: string, matter: ReturnType<typeof matterFlags>}>>}
 */
export function drawnAt(engine, state, place) {
  return stateMemo(state, engine, [DRAWN_MEMO, place], (also) => {
    const unit = dimOrNull(engine, state, engine.bake.placeTree.kind, place, ACCESS_STOCK)?.value;
    if (typeof unit === 'string') {
      dimInputsOf(Object(engine), unit).forEach((path) => also(path));
      return Object.freeze(listDrawn(engine, state, unit));
    }
    // 地面本身就是存量单元的，脚下的散装固体（土、柴）直接取得着。
    return Object.freeze(isStockUnit(engine, state, place) ? listDrawn(engine, state, place).filter((d) => !d.matter.needsContainer) : []);
  }, dimInputsOf(Object(engine), place));
}
const DRAWN_MEMO = 'rules/place/resource-field.mjs#drawnAt';

/**
 * 读一处取用点取得出什么（drawnAt）所依的状态路径：地点与它指向的存量单元的维度；live 为真（读的人正站在那儿、照现看剩几件，heapAvailable）且取得出东西时，
 * 再加存量单元的账户与取用余数（ledger.mjs#stockTakeAvailable 实际读的两处）。缓存了“认为哪儿取得到”的调用方经 also 登记它（trade-mind.mjs#freeFor），存量当场被取空即同一分钟失效。
 * @param {StockEngine} engine @param {object} state @param {string} place @param {boolean} live @returns {ReadonlyArray<ReadonlyArray<unknown>>}
 */
export function drawInputs(engine, state, place, live) {
  const unit = dimOrNull(engine, state, engine.bake.placeTree.kind, place, ACCESS_STOCK)?.value;
  const dims = [...dimInputsOf(Object(engine), place), ...(typeof unit === 'string' ? dimInputsOf(Object(engine), unit) : [])];
  if (!live || drawnAt(engine, state, place).length === 0) return dims;
  const stock = stockUnitOf(engine, state, place).unit;
  return [...dims, ...accountInputs(stock), [STOCK_REMAINDERS, stock]];
}
const STOCK_REMAINDERS = 'stockRemainders';

/** 一个存量单元取得出什么（不缓存；drawnAt 按地点与存量单元的记录缓存）。 @param {StockEngine} engine @param {object} state @param {string} unit @returns {Array<ReturnType<typeof drawnAt>[number]>} */
function listDrawn(engine, state, unit) {
  return takeableMaterials(engine).flatMap((stock) => {
    const kind = stockKindOf(engine, state, unit, stock);
    const pair = takePairOfMaterial(engine, stock);
    if (kind === null || pair === null || typeof kind.entry.matter !== 'string') return [];
    const m = Object(vocabEntry(engine, MATTER_FAMILY, kind.entry.matter));
    return [Object.freeze({ stock, product: pair.product, matter: matterFlags(m) })];
  });
}

/**
 * 这批货里的一件容器是哪个实体（实例批次是实例本身，散货是物品行）；不是容器为 null。只读。
 * @param {StockEngine} engine @param {object} state @param {string} account @returns {{id: string, kind: string} | null}
 */
export function vesselOf(engine, state, account) {
  const { resource, key } = parseAccount(engine, account);
  return vesselFor(engine, state, resource, key);
}

function vesselFor(engine, state, resource, key) {
  const o = outfitRule(engine);
  const item = vocabEntry(engine, FAM.resource, resource)[String(o.resourceItemField)];
  if (typeof item !== 'string') return null;
  const classes = dimOrNull(engine, state, kindOfEntity(engine, state, item), item, CLASSES)?.value;
  if (!Array.isArray(classes) || !classes.includes(o.containerClass)) return null;
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
  const id = key.startsWith(prefix) ? key.slice(prefix.length) : item;
  return { id, kind: kindOfEntity(engine, state, id) };
}

/**
 * 一件空容器（vesselOf 给的）能装几件取用产物（与 loadedSpace 同一组条件与容积、承重算法）；盛不住为 0。只读。
 * @param {StockEngine} engine @param {object} state @param {{id: string, kind: string}} vessel @param {Pick<ReturnType<typeof drawnAt>[number], 'matter'|'product'>} d @returns {number}
 */
export function vesselHolds(engine, state, { id, kind }, d) {
  if (!d.matter.needsContainer) return 0; // 散装固体（柴、陶土、熟粮）不装容器，背着走（computeRoom）
  if (d.matter.needsHolds && dimOrNull(engine, state, kind, id, ITEM.holds)?.value !== true) return 0;
  if (d.matter.needsSealed && dimOrNull(engine, state, kind, id, ITEM.sealed)?.value !== true) return 0;
  const piece = pieceOf(engine, takePairs(engine), d.product);
  const fit = (/** @type {string} */ dimension, /** @type {Rat} */ one) => floorDivR(siOf(engine, kind, dimension, dim(engine, state, kind, id, dimension).value), one);
  return Number(minB(fit(ITEM.volume, piece.volumeSi), fit(ITEM.maxLoad, piece.massSi)));
}

/**
 * 菜单列得出的取用对象与方法：只看 places（行动者知道的地点与所在地点链，由调用方给）里带 accessStock 的取用点、或本身是存量单元的地点，实际接着哪几类存量。
 * 取用对象含脚下地表存量单元里的散装固体（土、柴；李白 12-06 批 G，12-03 的“固体堆不列”退场）：计入哪些存量与种类，取用点候选另由 drawablePoint 按人是否就在那个单元里筛。
 * 不知道的地方接着什么不列（G-08；李白 12-07 线 6 裁定）。
 * @param {StockEngine} engine @param {object} state @param {readonly string[]} places @returns {{stocks: Set<string>, kinds: Set<string>}}
 */
export function accessible(engine, state, places) {
  /** @type {Set<string>} */
  const stocks = new Set();
  /** @type {Set<string>} */
  const kinds = new Set();
  for (const place of places) {
    if (typeof dimOrNull(engine, state, engine.bake.placeTree.kind, place, ACCESS_STOCK)?.value !== 'string' && !isStockUnit(engine, state, place)) continue;
    for (const d of drawnAt(engine, state, place)) {
      stocks.add(d.stock);
      const kind = stockKindOf(engine, state, stockUnitOf(engine, state, place).unit, d.stock);
      if (kind !== null) kinds.add(kind.id);
    }
  }
  return { stocks, kinds };
}

/**
 * 这个地点此刻能不能作取用点候选（走到了才列，与 planTake 同一处判在场，standsAt → drawPointsAt）：人在其中的取用设施，或脚下所属、有散装固体可取的存量单元。只读。
 * @param {StockEngine} engine @param {object} state @param {string} actor @param {string} place @returns {boolean}
 */
export function drawablePoint(engine, state, actor, place) {
  const facility = typeof dimOrNull(engine, state, engine.bake.placeTree.kind, place, ACCESS_STOCK)?.value === 'string';
  if (!facility && (!isStockUnit(engine, state, place) || drawnAt(engine, state, place).length === 0)) return false;
  return standsAt(engine, state, actor, place);
}

/**
 * 人就在取用点上，能从那里取出的这种存量：哪个存量单元、哪对资源、现有几件。人不在那儿、那里没有这种存量即 E-ACT-PRECONDITION。只读。
 * @param {StockEngine} engine @param {object} state @param {string} actor @param {string} place @param {string} stock
 * @returns {Readonly<{unit: string, stockResource: string, product: string, available: bigint}>}
 */
export function sourceHere(engine, state, actor, place, stock) {
  const { unit, facility } = stockUnitOf(engine, state, place);
  if (!facility || !standsAt(engine, state, actor, place)) throw refuse(`${actor} is not at ${place}`, { reason: 'why_not_same_place' });
  const pair = drawnAt(engine, state, place).some((d) => d.stock === stock) ? takePairOfMaterial(engine, stock) : null;
  if (pair === null) throw refuse(`${unit} holds no ${stock} that can be drawn`, { reason: 'why_cannot_draw' });
  return Object.freeze({ unit, stockResource: pair.stockResource, product: pair.product, available: stockTakeAvailable(engine, state, { unit, stockResource: pair.stockResource, product: pair.product }) });
}

/** 随身的容器还装得下几件取用点取出的这种东西（skip 见 computeRoom）。 @param {StockEngine} engine @param {object} state @param {string} actor @param {ReturnType<typeof drawnAt>[number]} d @param {readonly string[]} [skip] @returns {number} */
export const drawnRoom = (engine, state, actor, d, skip) => Number(roomFor(engine, state, actor, d.product, d.matter, skip));

/**
 * 站在取用点上把随身容器装满的 take 原语（各方法里第一个做得成的；投入分钟按方法速率算，至少 1）；人不在那儿、枯了、装不下、做不了都为 null。
 * 与写者同一份 planTake，所以说得出就做得成。只读。
 * @param {StockEngine} engine @param {object} state @param {string} actor @param {string} place @param {ReturnType<typeof drawnAt>[number]} d @param {readonly string[]} [skip] 打算留空的容器资源（见 computeRoom），少装的量写进 take.maxQty
 * @returns {Readonly<{effect: Record<string, unknown>, minutes: number, qty: number}> | null}
 */
export function drawHere(engine, state, actor, place, d, skip) {
  const room = roomFor(engine, state, actor, d.product, d.matter, skip);
  return takeHere(engine, state, actor, place, d, room, room < roomFor(engine, state, actor, d.product, d.matter));
}

/**
 * 站在取用点上看，这处的这种存量现有几件（件数，BigInt；没有配对为 0）。只读，不算负重与取用计划。
 * @param {StockEngine} engine @param {object} state @param {string} place @param {ReturnType<typeof drawnAt>[number]} d @returns {bigint}
 */
export function heapAvailable(engine, state, place, d) {
  const pair = takePairOfMaterial(engine, d.stock);
  return pair === null ? 0n : stockTakeAvailable(engine, state, { unit: stockUnitOf(engine, state, place).unit, stockResource: pair.stockResource, product: pair.product });
}

/**
 * 站在堆旁取最多 want 件散装固体的 take 原语（背得动的以内；做不成为 null）。只读。
 * @param {StockEngine} engine @param {object} state @param {string} actor @param {string} place @param {ReturnType<typeof drawnAt>[number]} d @param {number} want @returns {ReturnType<typeof drawHere>}
 */
export function gatherHere(engine, state, actor, place, d, want) {
  const pair = takePairOfMaterial(engine, d.stock);
  if (pair === null || heapAvailable(engine, state, place, d) < 1n) return null; // 堆已空（或还没熟）：不必再算负重与取用计划（每次拿主意都会问，算了也只是拒收）
  return takeHere(engine, state, actor, place, d, BigInt(carryable(engine, state, actor, pair.item, want)));
}

/** 取 room 件要投入的分钟与原语（各方法里第一个做得成的；人不在取用点上即做不成）。 @param {StockEngine} engine @param {object} state @param {string} actor @param {string} place @param {ReturnType<typeof drawnAt>[number]} d @param {bigint} room @param {boolean} [capped] 取量以 room 为上限（容器余量没打算全用）
 * @returns {ReturnType<typeof drawHere>} */
function takeHere(engine, state, actor, place, d, room, capped = false) {
  const pair = takePairOfMaterial(engine, d.stock);
  if (room < 1n || pair === null) return null;
  const piece = stockTakePiece(engine, pair.stockResource, d.product).massSi;
  for (const method of Object.keys(Object(Object(Object(engine.vocab).families).hmethod).entries).sort(cmp)) {
    const maxMinutes = advanceCeiling(engine, 'take');
    const effort = Math.min(maxMinutes, effortOf(engine, method, room, piece));
    const effect = { op: 'take', actor, place, stock: d.stock, method, effortMinutes: effort, maxMinutes, ...(capped ? { maxQty: String(room) } : {}) };
    try {
      const plan = planTake(engine, state, effect);
      return Object.freeze({ effect, minutes: plan.advanceMinutes, qty: plan.qty });
    } catch (e) {
      if (!(e instanceof KernelError) || !DRAW_REFUSALS.includes(e.code)) throw e;
    }
  }
  return null;
}
const DRAW_REFUSALS = Object.freeze(['E-ACT-PRECONDITION', 'E-ACT-CAPACITY']);

/**
 * 用这种方法取 pieces 件（每件 pieceMass 千克，有理数）要投入几分钟：总质量 ÷ 方法速率，向上取整，至少 1。居民装满容器、拾够散货（takeHere）与菜单的默认投入分钟（effortFor）同用这一处算。
 * @param {StockEngine} engine @param {string} method @param {bigint} pieces @param {Rat} pieceMass @returns {number}
 */
function effortOf(engine, method, pieces, pieceMass) {
  const mass = mulR([pieces, 1n], pieceMass);
  const rate = fixedUnits(Number(Object(ruleRow(engine.docData, METHODS, method)).rateKgPerMinute));
  return Math.max(1, Number((mass[0] * fixedScale() + mass[1] * rate - 1n) / (mass[1] * rate)));
}

/** 行动者此刻的此处取用点（standsAt 同一处读：所站那一处的 drawPointsAt；读不到所在即空）。 @param {StockEngine} engine @param {object} state @param {string} actor @returns {readonly string[]} */
function pointsHere(engine, state, actor) {
  const here = zoneAt(engine, state, dim(engine, state, kindOfEntity(engine, state, actor), actor, POS).value);
  return here === null ? [] : drawPointsAt(engine, state, here);
}

/**
 * 这种取用方法做不做得了行动者此处取用点上的这种存量（方法行 stockKinds 含它在那个存量单元里所属的种类；planTake 的 why_method_unfit 同一处读法）。
 * 人不在任何取用点上、此处没有这种存量即假。只读；菜单里取用方法随所选存量对象联动读它（act/catalog.mjs）。
 * @param {StockEngine} engine @param {object} state @param {string} actor @param {string} stock @param {string} method @returns {boolean}
 */
export function methodWorks(engine, state, actor, stock, method) {
  const kinds = Object(ruleRow(engine.docData, METHODS, method)).stockKinds;
  return pointsHere(engine, state, actor).some((place) => {
    if (!drawnAt(engine, state, place).some((d) => d.stock === stock)) return false;
    const kind = stockKindOf(engine, state, stockUnitOf(engine, state, place).unit, stock);
    return kind !== null && Array.isArray(kinds) && kinds.includes(kind.id);
  });
}

/**
 * 用这种方法取此处的这种存量，默认投入几分钟（给菜单的默认量；问的是写者自己那份 planTake，所以按它提交做得成）：按一趟的上限分钟问一遍计划，得出这一趟最多取得到几件
 * （水源现有的、容器装得下或背得动的，取小的），再按方法速率折成分钟（effortOf）。人不在取用点上、枯了、装不下、做不了即 null。只读。
 * @param {StockEngine} engine @param {object} state @param {string} actor @param {string} stock @param {string} method @returns {number | null}
 */
export function effortFor(engine, state, actor, stock, method) {
  for (const place of pointsHere(engine, state, actor)) {
    if (!drawnAt(engine, state, place).some((d) => d.stock === stock)) continue;
    try {
      const plan = planTake(engine, state, { op: 'take', actor, place, stock, method, effortMinutes: advanceCeiling(engine, 'take') });
      return effortOf(engine, method, BigInt(plan.qty), stockTakePiece(engine, plan.stockResource, plan.product).massSi);
    } catch (e) {
      if (!(e instanceof KernelError) || !DRAW_REFUSALS.includes(e.code)) throw e;
    }
  }
  return null;
}

/** 这几件容器各用一次；返回碎裂件数。 @param {StockEngine} engine @param {object} state @param {string} actor @param {ReadonlyArray<{id: string, sort: string}>} used @param {unknown} tx @returns {number} */
function wearVessels(engine, state, actor, used, tx) {
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
  let broke = 0;
  for (const c of used) {
    const mine = accountsOf(engine, state, actor).filter((a) => a.balance > 0 && lotSpot(engine, state, a.account) === null);
    const hit = mine.find((a) => a.key === `${prefix}${c.id}`) ?? mine.find((a) => a.account === c.sort);
    if (hit === undefined) continue;
    const item = String(vocabEntry(engine, FAM.resource, hit.resource)[String(outfitRule(engine).resourceItemField)]);
    if (wearOnce(Object(engine), state, { holder: actor, account: hit.account, item, had: ownedCount(Object(engine), state, actor, hit.resource) }, tx)) broke++;
  }
  return broke;
}

/** 随身容器装不下的取用产物记入损耗去处（容器碎了，里面的洒了）。 @param {StockEngine} engine @param {object} state @param {string} actor @param {string} product @param {{needsHolds: boolean, needsSealed: boolean}} matter @param {unknown} tx */
function spill(engine, state, actor, product, matter, tx) {
  const mine = () => accountsOf(engine, state, actor).filter((a) => a.resource === product && a.balance > 0n && lotSpot(engine, state, a.account) === null);
  const held = mine().reduce((n, a) => n + a.balance, 0n);
  const kept = loadedSpace(engine, state, actor, matter, null).reduce((n, s) => n + loadedPieces(s), 0n);
  let lost = held > kept ? held - kept : 0n;
  const rule = stockTakeRule(engine);
  for (const a of mine()) {
    if (lost === 0n) break;
    const qty = minQty(a.balance, lost);
    post(engine, state, { legs: [{ account: a.account, delta: -qty }, { sink: rule.spillSink, resource: product, qty }], reason: rule.reason, refs: { holder: actor } }, tx);
    lost -= qty;
  }
  return countNumber(held - minQty(held, kept));
}

/**
 * 把一份 take 计划落账：按计划的件数从存量单元取到行动者手里（账本的 postStockTake），装进了东西的容器各算用了一次，碎了的装不住、多出来的洒掉。
 * 到期结算与打断时的整件结算同用。
 * @param {StockEngine} engine @param {object} state @param {ReturnType<typeof planTake>} plan @param {unknown} tx
 */
function writeTake(engine, state, plan, tx) {
  if (plan.obligation !== undefined) mutateObligation(engine, state, {
    op: 'draw', id: plan.obligation, actor: plan.actor, source: plan.place, product: plan.product, qty: plan.qty,
  }, tx);
  const { matter } = plan;
  const before = new Map(loadedSpace(engine, state, plan.actor, matter, null).map((s) => [containerKey(s.c.sort, s.c.idx), loadedPieces(s)]));
  const rule = stockTakeRule(engine);
  const { account } = postStockTake(engine, state, { unit: plan.unit, stockResource: plan.stockResource, product: plan.product, qty: plan.qty, holder: plan.actor, reason: rule.reason }, tx);
  if (plan.ground && account !== null) {
    const spot = Object(dim(engine, state, kindOfEntity(engine, state, plan.actor), plan.actor, POS).value);
    const dest = lotFor(engine, state, { holder: plan.actor, resource: plan.product, purpose: rule.purpose, spot, from: account }, tx);
    post(engine, state, { legs: [{ account, delta: -plan.ground }, { account: dest.account, delta: plan.ground, lot: { splitFrom: parseAccount(engine, account).key, spot: dest.spot } }], reason: rule.reason, refs: { holder: plan.actor } }, tx);
    return { qty: 0, ground: plan.ground };
  }
  // 装进了东西的容器各算用了一次（rules/item/wear.mjs）；碎了的装不住，多出来的洒掉。
  const filled = loadedSpace(engine, state, plan.actor, matter, null).filter((s) => loadedPieces(s) > (before.get(containerKey(s.c.sort, s.c.idx)) ?? 0n)).map((s) => s.c);
  const broken = matter.needsContainer ? wearVessels(engine, state, plan.actor, filled, tx) : 0;
  if (!broken) return { qty: plan.qty };
  const lost = spill(engine, state, plan.actor, plan.product, matter, tx);
  return { qty: plan.qty - lost, spill: lost, broken };
}

/**
 * take 的写者（见文件头）。开工准入与到期结算由内核明说（ctx.phase）：到期按此刻实有的取，交回事实 {qty 实取件数, asked 开工时打算取的件数}
 * （开工时的件数经 hold 交给内核随活动存着，到期经 ctx.held 交还）。
 * @param {StockEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {{phase: string, held?: unknown}} ctx
 */
export function takeWriter(engine, state, effect, ctx) {
  const settling = ctx.phase === PHASE.settle;
  const bounded = settling && typeof ctx.held === 'number' ? { ...effect, maxQty: String(ctx.held) } : effect;
  const plan = planTake(engine, state, bounded, settling);
  return {
    advanceMinutes: plan.advanceMinutes,
    hold: plan.qty,
    write: (/** @type {unknown} */ tx) => {
      const now = planTake(engine, state, bounded, settling);
      if (now.qty < plan.qty) throw refuse(`take: ${plan.qty} pieces were planned, only ${now.qty} can be had now`, { reason: 'why_source_short', have: now.qty, want: plan.qty });
      return { ...writeTake(engine, state, { ...now, qty: plan.qty, ground: now.ground ? plan.qty : 0 }, tx), asked: typeof ctx.held === 'number' ? ctx.held : plan.qty };
    },
  };
}

/**
 * take 的打断写者（李白 12-13 裁 A，总纲 2.5 按实结算）：取到一半人做不下去了，已经取到手的整件照实落账——
 * 取到的件数 = ⌊开工时打算取的件数 × 已过分钟 ÷ 原定分钟⌋（load/primitive-writers.mjs#wholeDone），再按此刻那里还剩的、手上还装得下的取（同到期结算的一份计划，件数上限经 maxQty 交进去）；
 * 交回事实 {qty 实取件数, asked 开工时打算取的件数}。一件都没取到、那里已经空了、人已不在取用点上即没有要落的账。
 * @param {StockEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {{elapsed: number, planned: number, held?: unknown}} ctx
 * @returns {((tx: unknown) => Record<string, number>) | undefined}
 */
export function takeInterrupted(engine, state, effect, ctx) {
  if (typeof ctx.held !== 'number') return undefined;
  const asked = ctx.held;
  const done = wholeDone(asked, ctx);
  if (done < 1) return undefined;
  const plan = possible(() => planTake(engine, state, { ...effect, maxQty: String(done) }, true));
  if (plan === null) return undefined;
  return (tx) => {
    return { ...writeTake(engine, state, plan, tx), asked };
  };
}

/** take 原语写者的登记项（systems.take.primitiveWriter；place 域 manifest 收齐）。 */
export const TAKE_WRITER = registerPrimitiveWriter('rules/place/resource-field.mjs#takeWriter', takeWriter);
/** take 打断写者的登记项（systems.take.interruptWriter；place 域 manifest 收齐）。 */
export const TAKE_INTERRUPTED = registerInterruptWriter('rules/place/resource-field.mjs#takeInterrupted', takeInterrupted);

/** 直接资源场，排除借设施间接取用的别处存量。 */
export function directStock(engine, state, place) {
  return engine.bake.placeTree.parentOf.has(place) && isStockUnit(engine, state, place) &&
    typeof dimOrNull(engine, state, engine.bake.placeTree.kind, place, ACCESS_STOCK)?.value !== 'string';
}

/** 已知产物有无直接作业方法。不查询远处存量，也不代替到场后的开工核验。 */
export function directMethod(engine, state, place, stock) {
  if (!directStock(engine, state, place)) return false;
  const kind = stockKindOf(engine, state, place, stock);
  return kind !== null && Object.keys(Object(Object(Object(engine.vocab).families).hmethod).entries)
    .some((method) => Object(ruleRow(engine.docData, METHODS, method)).stockKinds.includes(kind.id));
}
