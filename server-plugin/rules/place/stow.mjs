// stow 原语写者（ALIVE-1 PR-B0；卷三乙 §2.3 :285 落点 spot、K-2；卷五 :503 放在某处的物；卷九原语 22；卷十八 §4.1.1 hk_lodges；李白依亮圳 2026-11-30 21:14 选丙批 E2 甲、E3）：
// 把自己名下一个账户里的 qty 件货「放在」当前所在的一格（放下 put），或把放着的货「拿回」身上（拿起 pick）。数量始终记在物主名下（K-2），只给批次写落点 spot，经账本唯一写入口 post 的
// {splitFrom, spot} 批次腿（整个账户挪就在同一账户上扣一腿再加一腿，只改落点；一部分则新开一个批次），所以守恒、事件、成本拆分都走账本现成的路。
// 放下哪一类、拿起哪一类，由 direction 指的 stow_direction 词表条目的 handler 字段选处理项（HANDLERS 表，代码不认条目代号）；规则参数全在 rules.social.stow：
// homeKinds（算作「住处」的持有种类）、lodgeKind（化身落脚处开的边）、carryKind（逐件物随身携带的边）、capabilities（行动要的能力）、reason（账本事由）、minutes（每次耗时，由效果族的 time 输出读，本文件不推进时间）。
// 穿上（wear）：随身的逐件物（恰一条 (行动者, carryKind) 边），物品类命中 rules.social.outfit.placement 里 holder=self 且带 whenClass 的那一条，换开该条的 holdingKind 边；批次不动。
// 取出（takeout）：随身（或穿着）的容器里装着的逐件物，装入边换回随身携带边；批次不动，容器不在身上不能取。
// 脱下（doff）：行动者持着该 holdingKind 边的那一件，换回 carryKind 边。不认任何物品、组件类或持有种类代号（李白 12-04 批）。
// 先判清醒（awake）再判能力（can），不够即 E-ACT-CAPACITY（同 take）；账户不是自己的、数量超过余额、不在住处、放着的东西不在这里等世界状态上的拒绝是 E-ACT-PRECONDITION；参数不合是 E-EFF-PARAM。
// 解析阶段与写入阶段各把整套核对做一遍（同一提案里前面的效果可能已改了状态，同 takeWriter）；全过才写。
//
// 放下（put）：落点现在为空；行动者此刻任意可达的所在地点都能放（李白 12-06 批：超重在野外也要能放下才能再走），落点记为 zoneAt(位置)，物主不变；物须是实物（资源条目有 outfit.resourceItemField）。
//   逐件物（实例批次）：其位置边须恰是 (行动者, carryKind) 一条，放下时把它关掉；穿在身上（先脱下）或装在别的容器里的（还没有取出的动作，勘误欠着）拒。
//   容器：非空的不放（持有边里它是持有者的、或固定装载规则把取来的水装进了它，见 resource-field.mjs#drawnContainers，欠着）；散货容器同一规则按件。
//   取用产物（takePairs 里的产物，如取来的水）不能散着放下（欠着）。
// 拿起（pick）：落点非空；行动者所在地点 zoneAt 须等于落点的 zoneAt；逐件物重开 (行动者, carryKind) 边。
//   放在同一地点的别人的货，只有对物主有持有边的（同户、授权）或物主已终止的才拿得起，其余 why_not_yours（mayTakeFrom 写明退场条件）；拿起即转到拿的人名下；别人随身带的拿不到。
import { KernelError } from '../../kernel/errors.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { ruleValue } from '../load/registry.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { awake, can, terminated } from '../body/action-capacity.mjs';
import { outfitRule } from '../social/outfit.mjs';
import { SOCIAL, holdingsOf, holdersOf, openHolding, closeHolding, containingKinds } from '../social/holdings.mjs';
import { LEDGER, accountsOf, isSpendable, lotSpot, openAccount, parseAccount, physicalItemOf, post, postPickup, takePairs, qtyOf, factQty, carriedBulk, lotCostBasis } from '../economy/ledger.mjs';
import { zoneAt } from './zone.mjs';
import { withinReach } from './reach.mjs';
import { drawnContainers, containerKey } from './resource-field.mjs';

/** 本文件读的 engine 字段：取用与装载要的（StockEngine）加持有写者要的（SocialEngine）。 @typedef {import('./resource-field.mjs').StockEngine & import('../social/holdings.mjs').SocialEngine} StowEngine */
/** 一次存放的计划：谁、哪个账户（解析后）、几件、落点（放下是行动者此刻的格，拿起是 null）、要关或要开的持有边。 @typedef {{actor: string, holder: string, account: string, key: string, resource: string, purpose: string, balance: bigint, qty: bigint, spot: import('../economy/ledger.mjs').Spot | null, closeEdge: string | null, openCarry: {subject: string, kind: string} | null, move: boolean, reason: string, handler: string}} StowPlan */

const STOW = 'stow';
const STOW_FAMILY = 'stow_direction';
const ACCOUNT = 'account';
const INSTANCE_LOT = 'instanceLotPrefix';
const POS = 'pos';
// 能动别人的货的处理项：只有拿起（放下只放自己的）。
const TAKES_OTHERS = 'pick';
// 本户的持有种类（rules.gen 指名：当家与成员）。
const HOUSE = Object.freeze({ head: 'householdHeadKind', member: 'householdMemberKind' });
/** 拒收（E-ACT-PRECONDITION）：why 给开发者看；facts 是给玩家看的客观事实（reason 代号与数，PLAY1 李白 12-02 全甲），经 errors.mjs#factsOf 回到回包。 */
const refuse = (/** @type {string} */ why, /** @type {Record<string, string | number>} */ facts = {}) => new KernelError('E-ACT-PRECONDITION', facts, why);

/** rules.social.stow。 @param {StowEngine} engine @returns {{homeKinds: string[], grantKinds: string[], lodgeKind: string, carryKind: string, capabilities: string[], reason: string, minutes: number}} */
const stowRule = (engine) => Object(ruleValue(engine.docData, SOCIAL, STOW));

/** 行动者此刻的位置值（struct:pos；写入时由账本按登记的字段表核）；读不到即 null。 @param {StowEngine} engine @param {object} state @param {string} actor */
function posOf(engine, state, actor) {
  const v = dimOrNull(engine, state, kindOfEntity(engine, state, actor), actor, POS)?.value;
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return null;
  return { ...Object(v) };
}

/** 物品行是不是容器（挂 outfit.containerClass）。 @param {StowEngine} engine @param {object} state @param {string} item */
function isContainer(engine, state, item) {
  const classes = dimOrNull(engine, state, kindOfEntity(engine, state, item), item, 'classes')?.value;
  return Array.isArray(classes) && classes.includes(outfitRule(engine).containerClass);
}

/**
 * 放下一个容器件前核它是空的（见文件头）：逐件的容器看持有边与固定装载规则，散货容器这一批里要放的那几件（排在最后的 qty 件，其余件的装载次序不受影响）看固定装载规则。
 * @param {StowEngine} engine @param {object} state @param {StowPlan} p @param {string | null} instance 逐件物的实例 id；散货为 null
 */
function requireEmptyContainer(engine, state, p, instance) {
  const loaded = drawnContainers(engine, state, p.actor);
  if (instance !== null) {
    if (holdingsOf(engine, state, instance).length > 0) throw refuse(`${instance} still has things inside it, empty it before putting it down`, { reason: 'why_container_not_empty' });
    if (loaded.has(containerKey(instance, 0))) throw refuse(`${instance} is holding what was drawn into it, empty it before putting it down`, { reason: 'why_container_not_empty' });
    return;
  }
  // 只看装着东西的那几件（与账户件数无关）：序号落在要放下的末尾 qty 件里即拒。
  for (const key of loaded) {
    const [sort, idx] = JSON.parse(key);
    if (sort === p.account && BigInt(idx) >= p.balance - p.qty && BigInt(idx) < p.balance) throw refuse(`${p.resource}: the ones to put down hold what was drawn into them, empty them first`, { reason: 'why_container_not_empty' });
  }
}

/** 这类物品穿在身上开哪种持有边（rules.social.outfit.placement 里 holder=self 且带 whenClass、且物品行挂该类的那一条）；穿不了即 null。 @param {StowEngine} engine @param {object} state @param {string} item @returns {string | null} */
function wornKindOf(engine, state, item) {
  const classes = dimOrNull(engine, state, kindOfEntity(engine, state, item), item, 'classes')?.value;
  const list = outfitRule(engine).placement;
  const row = Array.isArray(list) && Array.isArray(classes) ? list.find((r) => Object(r).holder === 'self' && Object(r).whenClass !== null && classes.includes(Object(r).whenClass)) : undefined;
  return row === undefined ? null : String(Object(row).holdingKind);
}

/**
 * 账户里那一件能穿（worn 假）或正穿着（worn 真）时要换的持有边：关哪条、开哪种。不是逐件物、不是穿戴类、边不对即 null。
 * kernelApi wearSwap（存放写者与菜单候选筛选 account.wearable、account.worn 同一处判）。
 * @param {StowEngine} engine @param {object} state @param {string} actor @param {string} account @param {boolean} worn @returns {{instance: string, close: string, open: string} | null}
 */
export function wearSwap(engine, state, actor, account, worn) {
  const { holder, resource, key } = parseAccount(engine, account);
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
  const item = physicalItemOf(engine, resource);
  if (holder !== actor || item === null || !key.startsWith(prefix) || lotSpot(engine, state, account) !== null) return null;
  const wornKind = wornKindOf(engine, state, item);
  if (wornKind === null) return null;
  const { carryKind } = stowRule(engine);
  const instance = key.slice(prefix.length);
  const held = holdersOf(engine, state, instance);
  if (held.length !== 1 || held[0].holder !== actor || held[0].kind !== (worn ? wornKind : carryKind)) return null;
  return { instance, close: held[0].id, open: worn ? carryKind : wornKind };
}

/**
 * 账户里那一件装在行动者随身的容器里时，取出要换的持有边：关装入边、开随身边。不是逐件物、不在容器里、容器不在行动者身上（随身或穿戴）、账户已放下即 null。
 * kernelApi takeoutSwap（存放写者与菜单候选筛选 account.contained 同一处判）。
 * @param {StowEngine} engine @param {object} state @param {string} actor @param {string} account @returns {{instance: string, close: string, open: string} | null}
 */
export function takeoutSwap(engine, state, actor, account) {
  const { holder, resource, key } = parseAccount(engine, account);
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
  if (holder !== actor || physicalItemOf(engine, resource) === null || !key.startsWith(prefix) || lotSpot(engine, state, account) !== null) return null;
  const instance = key.slice(prefix.length);
  const held = holdersOf(engine, state, instance);
  if (held.length !== 1 || !containingKinds(engine).includes(held[0].kind)) return null;
  const onMe = holdersOf(engine, state, held[0].holder).some((e) => e.holder === actor);
  return onMe ? { instance, close: held[0].id, open: stowRule(engine).carryKind } : null;
}

/** 穿上与脱下同一套：只换持有边。 @param {boolean} worn @param {string} reason */
const swapHandler = (worn, reason) => (/** @type {StowEngine} */ engine, /** @type {object} */ state, /** @type {StowPlan} */ p) => {
  const swap = wearSwap(engine, state, p.actor, p.account, worn);
  if (swap === null) throw refuse(`${p.account}: ${reason}`, { reason });
  return { ...p, move: false, closeEdge: swap.close, openCarry: { subject: swap.instance, kind: swap.open } };
};

/**
 * 存放的处理项（stow_direction 条目的 handler 字段指名；加一个方向只添一项）。每项拿到共同核过的底稿，补上落点与要动的持有边，不合即抛。
 * @type {Record<string, (engine: StowEngine, state: object, p: StowPlan, here: import('../economy/ledger.mjs').Spot) => StowPlan>}
 */
const HANDLERS = {
  put: (engine, state, p, here) => {
    if (lotSpot(engine, state, p.account) !== null) throw refuse(`${p.account} is already put down somewhere`, { reason: 'why_already_put_down' });
    const rule = stowRule(engine);
    const item = String(physicalItemOf(engine, p.resource));
    if (takePairs(engine).some((t) => t.product === p.resource)) throw refuse(`${p.resource} was drawn from a source, it cannot be set down loose yet`, { reason: 'why_drawn_goods_loose' });
    const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
    const instance = p.key.startsWith(prefix) ? p.key.slice(prefix.length) : null;
    let closeEdge = null;
    if (instance !== null) {
      const held = holdersOf(engine, state, instance);
      const mine = held.filter((e) => e.holder === p.actor && e.kind === rule.carryKind);
      if (mine.length !== 1 || held.length !== 1) throw refuse(`${instance} is not simply carried (worn, or inside something), there is no way to take it off or out yet`, { reason: 'why_not_simply_carried' });
      closeEdge = mine[0].id;
    }
    if (isContainer(engine, state, item)) requireEmptyContainer(engine, state, p, instance);
    return { ...p, spot: here, closeEdge, openCarry: null };
  },
  pick: (engine, state, p) => {
    if (lotSpot(engine, state, p.account) === null) throw refuse(`${p.account} is not put down anywhere`, { reason: 'why_not_put_down' });
    if (!withinReach(engine, state, p.actor, p.account)) throw refuse(`${p.actor} is not where ${p.account} was put down`, { reason: 'why_not_same_place' });
    const rule = stowRule(engine);
    const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
    const instance = p.key.startsWith(prefix) ? p.key.slice(prefix.length) : null;
    if (instance !== null && holdersOf(engine, state, instance).length > 0) throw refuse(`${instance} is already held by someone`, { reason: 'why_held_by_other' });
    return { ...p, spot: null, closeEdge: null, openCarry: instance === null ? null : { subject: instance, kind: rule.carryKind } };
  },
  takeout: (engine, state, p) => {
    const out = takeoutSwap(engine, state, p.actor, p.account);
    if (out === null) throw refuse(`${p.account}: not inside a container you carry`, { reason: 'why_not_in_container' });
    return { ...p, move: false, closeEdge: out.close, openCarry: { subject: out.instance, kind: out.open } };
  },
  wear: swapHandler(false, 'why_not_wearable'),
  doff: swapHandler(true, 'why_not_worn'),
};

/**
 * 能不能拿别人名下放着的货：物主本人（不走这里）、行动者是物主家户的当家或成员（物主本人是该户成员时同户亦然）、物主以授权类持有边（rules.social.stow.grantKinds）授权给行动者、物主已终止或不是人与组织（残骸、地点名下的遗落物，无主）。其余一律 why_not_yours。
 * 阶段性简化（总纲 1.3.3）：目击、盗窃判定、锁门、官府追责都没建，先在物权上拦住“进邻居家顺手全拿走”；前置依赖：目击与盗窃事件、门锁与进入权、官府追责落地；
 * 退场里程碑：这些落地后撤掉此处的拦截，改回“物理上拿得起”，拿他人之物触发盗窃目击与追责（李白 2026-12-06 批，12-01 L3d 原口径随之恢复）。
 * @param {StowEngine} engine @param {object} state @param {string} actor @param {string} holder @returns {boolean}
 */
export function mayTakeFrom(engine, state, actor, holder) {
  const house = [HOUSE.head, HOUSE.member].map((k) => String(ruleValue(engine.docData, 'gen', k)));
  const housesOf = (/** @type {string} */ id) => holdingsOf(engine, state, id).filter((e) => house.includes(e.kind)).map((e) => e.subject);
  const mine = housesOf(actor).some((h) => h === holder || housesOf(holder).includes(h));
  const granted = holdersOf(engine, state, actor).some((e) => e.holder === holder && stowRule(engine).grantKinds.includes(e.kind));
  // 无主：物主已终止，或物主不是能有所属的主体（人、组织以外的实体，如残骸、地点）——旧身遗下的东西记在残骸名下，谁都不是它的“别人”。
  const ends = Object(ruleValue(engine.docData, SOCIAL, 'endKinds'));
  const owners = ['agent', 'collective'].flatMap((t) => (Array.isArray(ends[t]) ? ends[t] : []));
  const ownerless = terminated(engine, state, holder).ok || !owners.includes(kindOfEntity(engine, state, holder));
  return mine || granted || ownerless;
}

/**
 * 存放的计划（解析阶段与写入阶段同一份纯读核对，见文件头）。
 * @param {StowEngine} engine @param {object} state @param {Record<string, unknown>} effect @returns {StowPlan}
 */
function planStow(engine, state, effect) {
  const actor = String(effect.actor);
  const qty = qtyOf(effect.qty);
  if (qty === null || qty < 1n) throw new KernelError('E-EFF-PARAM', {}, 'stow.qty must be a positive integer');
  const { holder, purpose, resource, key } = parseAccount(engine, effect.account);
  const text = String(effect.account);
  const entries = Object(Object(Object(engine.vocab).families)[STOW_FAMILY]).entries;
  const entry = typeof effect.direction === 'string' && Object.hasOwn(Object(entries), effect.direction) ? Object(entries)[effect.direction] : undefined;
  if (entry === undefined) throw new KernelError('E-EFF-PARAM', {}, `stow.direction ${JSON.stringify(effect.direction)}: not an entry of ${STOW_FAMILY}`);
  const handler = Object(entry).handler;
  if (typeof handler !== 'string' || !Object.hasOwn(HANDLERS, handler)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${STOW_FAMILY} ${String(effect.direction)}: handler ${JSON.stringify(handler)} has no rule`);
  const rule = stowRule(engine);
  const up = awake(engine, state, actor);
  if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${actor} is not awake (${up.reason})`);
  for (const cap of rule.capabilities) {
    const c = can(engine, state, actor, cap);
    if (!c.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${actor} cannot do this: ${cap} not enough (${c.reason})`);
  }
  const mine = holder === actor || (handler === TAKES_OTHERS && withinReach(engine, state, actor, text)) ? accountsOf(engine, state, holder).find((a) => a.account === text) : undefined;
  if (mine === undefined) throw refuse(`${text} is neither an open account of ${actor} nor lying within reach`, { reason: 'why_not_within_reach' });
  if (holder !== actor && !mayTakeFrom(engine, state, actor, holder)) throw refuse(`${text} belongs to ${holder}, ${actor} has no standing to take it`, { reason: 'why_not_yours' });
  if (qty > mine.balance) throw refuse(`${String(effect.account)} holds ${mine.balance}, not ${qty}`, { reason: 'why_not_enough', have: factQty(mine.balance), want: factQty(qty) });
  if (!isSpendable(engine, purpose)) throw refuse(`${String(effect.account)} is set aside (${purpose}), its owner cannot move it`, { reason: 'why_set_aside' });
  if (physicalItemOf(engine, resource) === null) throw refuse(`${resource} is not a physical thing, it cannot be put down or picked up`, { reason: 'why_not_physical' });
  const here = posOf(engine, state, actor);
  if (here === null || zoneAt(engine, state, here) === null) throw refuse(`${actor} has no known place to do this in`, { reason: 'why_no_place' });
  return HANDLERS[handler](engine, state, { actor, holder, account: text, key, resource, purpose, balance: mine.balance, qty, spot: null, closeEdge: null, openCarry: null, move: true, reason: rule.reason, handler }, here);
}

/**
 * 拿别人的货时自己名下收货的账户：逐件物用同一个实例键（以前拿过又放回别人名下的，账户还开着，直接用），散货新开批次。
 * @param {StowEngine} engine @param {object} state @param {StowPlan} p @param {boolean} instanced @param {unknown} tx @returns {string}
 */
function receiving(engine, state, p, instanced, tx) {
  if (!instanced) return carriedBulk(engine, state, p.actor, p.resource, p.purpose) ?? openAccount(engine, state, p.actor, { kind: p.resource }, p.purpose, tx);
  const open = accountsOf(engine, state, p.actor).find((a) => a.purpose === p.purpose && a.resource === p.resource && a.key === p.key);
  return open === undefined ? openAccount(engine, state, p.actor, { kind: p.resource, key: p.key }, p.purpose, tx) : open.account;
}

/** 自己拿起放着的散货时并进哪一户：随身的同用途同资源户，且两批成本知与不知一致（并了会把已知成本抹成未知的不并）。 @param {StowEngine} engine @param {object} state @param {StowPlan} p @returns {string | undefined} */
function alike(engine, state, p) {
  const to = carriedBulk(engine, state, p.actor, p.resource, p.purpose);
  return to !== undefined && lotCostBasis(engine, state, to).known === lotCostBasis(engine, state, p.account).known ? to : undefined;
}

/**
 * 写入一份计划：账本一笔 post（整个账户在原账户上扣一腿再加一腿，只改落点；一部分则新开批次），再动持有边。
 * @param {StowEngine} engine @param {object} state @param {StowPlan} p @param {unknown} tx
 */
function writePlan(engine, state, p, tx) {
  // 穿脱只换持有边，批次不动。
  if (p.move) {
    // 别人的货拿到自己名下：逐件物的键就是实例，照用；散货开自己的新批次。
    const instanced = p.key.startsWith(String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]));
    const to = p.holder !== p.actor ? receiving(engine, state, p, instanced, tx)
      : (p.spot === null && !instanced ? alike(engine, state, p) : undefined)
        ?? (p.qty === p.balance ? p.account : openAccount(engine, state, p.actor, { kind: p.resource }, p.purpose, tx));
    // 拿别人放着的货是物理拿取（不核转让性）；自己的放下、拿起是同一持有人。
    const write = p.holder === p.actor ? post : postPickup;
    write(engine, state, { legs: [{ account: p.account, delta: -p.qty }, { account: to, delta: p.qty, lot: { splitFrom: p.key, spot: p.spot } }], reason: p.reason, refs: { holder: p.actor, stow: p.handler } }, tx);
  }
  if (p.closeEdge !== null) closeHolding(engine, state, p.closeEdge, tx);
  if (p.openCarry !== null) openHolding(engine, state, { kind: p.openCarry.kind, holder: p.actor, subject: p.openCarry.subject, terms: {} }, tx);
}

/** stow 的写者（见文件头）。 @param {StowEngine} engine @param {object} state @param {Record<string, unknown>} effect */
export function stowWriter(engine, state, effect) {
  planStow(engine, state, effect);
  return { write: (/** @type {unknown} */ tx) => writePlan(engine, state, planStow(engine, state, effect), tx) };
}

/** stow 原语写者的登记项（systems.stow.primitiveWriter；place 域 manifest 收齐）。 */
export const STOW_WRITER = registerPrimitiveWriter('rules/place/stow.mjs#stowWriter', stowWriter);
