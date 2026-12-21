// stow 原语写者（ALIVE-1 PR-B0；卷三乙 §2.3 :285 落点 spot、K-2；卷五 :503 放在某处的物；卷九原语 22；卷十八 §4.1.1 hk_lodges；李白依亮圳 2026-11-30 21:14 选丙批 E2 甲、E3）：
// 把自己名下一个账户里的 qty 件货「放在」当前所在的一格（放下 put），或把放着的货「拿回」身上（拿起 pick）。数量始终记在物主名下（K-2），只给批次写落点 spot，经账本唯一写入口 post 的
// {splitFrom, spot} 批次腿，所以守恒、事件、成本拆分都走账本现成的路。货记进哪一户只问账本的唯一入账点（ledger.mjs#lotFor）：落点那一处已有同种的批次即并进去
// （放回同一地点并进原来那一堆、落点不变；拿起并进随身那一批），没有时整个账户挪就在原账户上改落点，挪一部分才另记一批。
// 放下哪一类、拿起哪一类，由 direction 指的 stow_direction 词表条目的 handler 字段选处理项（HANDLERS 表，代码不认条目代号）；规则参数全在 rules.social.stow：
// homeKinds（算作「住处」的持有种类）、lodgeKind（化身落脚处开的边）、carryKind（逐件物随身携带的边）、capabilities（行动要的能力）、reason（账本事由）、minutes（每次耗时，由效果族的 time 输出读，本文件不推进时间）。
// 穿上（wear）：随身的逐件物（恰一条 (行动者, carryKind) 边），物品类命中 rules.social.outfit.placement 里 holder=self 且带 whenClass 的那一条，换开该条的 holdingKind 边；批次不动。
// 取出（takeout）：随身（或穿着）的容器里装着的逐件物，装入边换回随身携带边；批次不动，容器不在身上不能取。
// 脱下（doff）：行动者持着该 holdingKind 边的那一件，换回 carryKind 边。不认任何物品、组件类或持有种类代号（李白 12-04 批）。
// 开工先判清醒（awake）再判能力（can），不够即 E-ACT-CAPACITY（同 take）；账户不是自己的、数量超过余额、不在住处、放着的东西不在这里等世界状态上的拒绝是 E-ACT-PRECONDITION；参数不合是 E-EFF-PARAM。
// 解析阶段与写入阶段各把整套核对做一遍（同一提案里前面的效果可能已改了状态，同 takeWriter）；全过才写。
// 开工准入与到期结算由内核明说（ctx.phase，kernel/transaction.mjs#PHASE）：存放花的工夫由同一提案里的 time 给，到期才挪货。到期不重核人清醒与能力（做到一半做不下去的由内核打断，货没动）；
// 只按此刻实有的挪——这批货中途少了就挪剩下的，一件不剩才拒（带实有与所需）——并交回事实 {qty 实际挪的件数, asked 原本要挪的件数}。
//
// 放下（put）：落点现在为空；行动者此刻任意可达的所在地点都能放（李白 12-06 批：超重在野外也要能放下才能再走），落点记为 zoneAt(位置)，物须是实物（资源条目有 outfit.resourceItemField）。
//   物主照旧是行动者本人；带可选参数 to 时放下后记到 to 名下（如到家把锅罐交给家户，家里人都用得上）——to 只许是行动者有名分的持有人
//   （同户、授权；place/reach.mjs#standingWith，与拿别人放着的货同一处判；无主的不算：东西不能记到死人、残骸、地点名下），其余拒。玩家与居民同一个原语、同样耗时。
//   逐件物（实例批次）：其位置边须恰是 (行动者, carryKind) 一条，放下时把它关掉；穿在身上（先脱下）或装在别的容器里的（还没有取出的动作，勘误欠着）拒。
//   容器：里面装着逐件物（持有边里它是持有者）的不放（欠着）；盛着取用产物的连内容物一起放下、一起拿起，同一事务、同一落点（盛了什么由 resource-field.mjs#vesselContents 现算，与装载同一规则）。
//   取用产物（takePairs 里的产物，如取来的水）不能单独散着放下；单独拿起须随身容器还装得下。拿起放着的容器只带它按装载次序分到的那份。
// 拿起（pick）：落点非空；行动者所在地点 zoneAt 须等于落点的 zoneAt；逐件物重开 (行动者, carryKind) 边。
//   放在同一地点的别人的货，只有对物主有持有边的（同户、授权）或物主已终止的才拿得起，其余 why_not_yours（mayTakeFrom 写明退场条件）；拿起即转到拿的人名下；别人随身带的拿不到。
import { KernelError } from '../../kernel/errors.mjs';
import { dimOrNull } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { ruleValue } from '../load/registry.mjs';
import { PHASE } from '../../kernel/transaction.mjs';
import { possible, registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { notifyHanded, prepareHanded } from '../lifecycle/terminate.mjs';
import { awake, can, terminated } from '../body/action-capacity.mjs';
import { outfitRule } from '../social/outfit.mjs';
import { SOCIAL, holdingsOf, holdersOf, openHolding, closeHolding, containingKinds } from '../social/holdings.mjs';
import { LEDGER, accountsOf, isSpendable, lotFor, lotSpot, parseAccount, physicalItemOf, post, postPickup, takePairs, qtyOf, factQty, minQty, countNumber } from '../economy/ledger.mjs';
import { zoneAt } from './zone.mjs';
import { withinReach, mayTakeFrom, standingWith } from './reach.mjs';
import { lotAt, requireContainerRoom, vesselContents } from './resource-field.mjs';

/** 本文件读的 engine 字段：取用与装载要的（StockEngine）加持有写者要的（SocialEngine）。 @typedef {import('./resource-field.mjs').StockEngine & import('../social/holdings.mjs').SocialEngine} StowEngine */
/** 要挪的一批货。 @typedef {{account: string, key: string, resource: string, purpose: string, balance: bigint, qty: bigint}} Lot */
/** 一次存放的计划：谁、哪个账户（解析后）、几件、落点（放下是行动者此刻的格，拿起是 null）、要关或要开的持有边、容器里一起挪的内容物、放下后记在谁名下（缺省即本人）。 @typedef {Lot & {actor: string, holder: string, owner: string, contents: Lot[], spot: import('../economy/ledger.mjs').Spot | null, closeEdge: string | null, openCarry: {subject: string, kind: string} | null, move: boolean, reason: string, handler: string}} StowPlan */

const STOW = 'stow';
const STOW_FAMILY = 'stow_direction';
const ACCOUNT = 'account';
const INSTANCE_LOT = 'instanceLotPrefix';
const POS = 'pos';
// 能动别人的货的处理项：只有拿起（放下只放自己的）。
const TAKES_OTHERS = 'pick';
// 可以把货记到别人名下的方向（处理项 put：放下；见 planStow 的 to）。
const GIVES_TO = 'put';
/** 拒收（E-ACT-PRECONDITION）：why 给开发者看；facts 是给玩家看的客观事实（reason 代号与数，PLAY1 李白 12-02 全甲），经 errors.mjs#factsOf 回到回包。 */
const refuse = (/** @type {string} */ why, /** @type {Record<string, string | number>} */ facts = {}) => new KernelError('E-ACT-PRECONDITION', facts, why);

/** rules.social.stow。 @param {StowEngine} engine @returns {{homeKinds: string[], grantKinds: string[], lodgeKind: string, carryKind: string, capabilities: string[], reason: string, minutes: number}} */
const stowRule = (engine) => Object(ruleValue(engine.docData, SOCIAL, STOW));

/** 随身一件必须只有一条直接携带边。放下和当面交割同用。 */
export function carryEdge(engine, state, actor, instance) {
  const held = holdersOf(engine, state, instance);
  return held.length === 1 && held[0].holder === actor && held[0].kind === stowRule(engine).carryKind ? held[0] : null;
}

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
 * 这批容器盛着的取用产物具体是哪几批、各挪几件（盛了什么按装载规则现算，批次取同一处的、按账户串序扣）。
 * @param {StowEngine} engine @param {object} state @param {StowPlan} p @param {string | null} instance 逐件物的实例 id；散货为 null
 * @returns {Lot[]}
 */
function contentsOf(engine, state, p, instance) {
  const spot = lotSpot(engine, state, p.account);
  const where = spot === null ? null : zoneAt(engine, state, spot);
  const accounts = accountsOf(engine, state, p.holder).filter((a) => a.balance > 0n && lotAt(engine, state, a.account, where)).sort((a, b) => (a.account < b.account ? -1 : 1));
  return [...vesselContents(engine, state, { holder: p.holder, account: p.account, balance: p.balance, qty: p.qty, instance })].flatMap(([product, pieces]) => {
    let left = pieces;
    return accounts.filter((a) => a.resource === product).flatMap((a) => {
      const qty = minQty(a.balance, left);
      left -= qty;
      return qty > 0n ? [{ account: a.account, key: a.key, resource: product, purpose: a.purpose, balance: a.balance, qty }] : [];
    });
  });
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
    const item = String(physicalItemOf(engine, p.resource));
    if (takePairs(engine).some((t) => t.product === p.resource)) throw refuse(`${p.resource} was drawn from a source, it cannot be set down loose yet`, { reason: 'why_drawn_goods_loose' });
    const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
    const instance = p.key.startsWith(prefix) ? p.key.slice(prefix.length) : null;
    let closeEdge = null;
    if (instance !== null) {
      const edge = carryEdge(engine, state, p.actor, instance);
      if (edge === null) throw refuse(`${instance} is not simply carried (worn, or inside something), there is no way to take it off or out yet`, { reason: 'why_not_simply_carried' });
      closeEdge = edge.id;
    }
    const container = isContainer(engine, state, item);
    if (container && instance !== null && holdingsOf(engine, state, instance).length > 0) throw refuse(`${instance} still has things inside it, empty it before putting it down`, { reason: 'why_container_not_empty' });
    return { ...p, contents: container ? contentsOf(engine, state, p, instance) : [], spot: here, closeEdge, openCarry: null };
  },
  pick: (engine, state, p) => {
    if (lotSpot(engine, state, p.account) === null) throw refuse(`${p.account} is not put down anywhere`, { reason: 'why_not_put_down' });
    if (!withinReach(engine, state, p.actor, p.account)) throw refuse(`${p.actor} is not where ${p.account} was put down`, { reason: 'why_not_same_place' });
    const rule = stowRule(engine);
    const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
    const instance = p.key.startsWith(prefix) ? p.key.slice(prefix.length) : null;
    if (instance !== null && holdersOf(engine, state, instance).length > 0) throw refuse(`${instance} is already held by someone`, { reason: 'why_held_by_other' });
    // 单独拿起要容器装的东西（水）：随身容器装得下才拿，不然它没处待（resource-field.mjs#requireContainerRoom：与成交、转让、应单的收货同一处核）。
    requireContainerRoom(engine, state, p.actor, p.resource, p.qty);
    const contents = isContainer(engine, state, String(physicalItemOf(engine, p.resource))) ? contentsOf(engine, state, p, instance) : [];
    return { ...p, contents, spot: null, closeEdge: null, openCarry: instance === null ? null : { subject: instance, kind: rule.carryKind } };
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
 * 存放的计划（解析阶段与写入阶段同一份纯读核对，见文件头）。settling 为真即到期结算：人清醒、做得了只在开工核，件数按此刻实有的（要的与实有里小的那个）。
 * @param {StowEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {boolean} [settling] @returns {StowPlan}
 */
function planStow(engine, state, effect, settling = false) {
  const actor = String(effect.actor);
  const asked = qtyOf(effect.qty);
  if (asked === null || asked < 1n) throw new KernelError('E-EFF-PARAM', {}, 'stow.qty must be a positive integer');
  const { holder, purpose, resource, key } = parseAccount(engine, effect.account);
  const text = String(effect.account);
  const entries = Object(Object(Object(engine.vocab).families)[STOW_FAMILY]).entries;
  const entry = typeof effect.direction === 'string' && Object.hasOwn(Object(entries), effect.direction) ? Object(entries)[effect.direction] : undefined;
  if (entry === undefined) throw new KernelError('E-EFF-PARAM', {}, `stow.direction ${JSON.stringify(effect.direction)}: not an entry of ${STOW_FAMILY}`);
  const handler = Object(entry).handler;
  if (typeof handler !== 'string' || !Object.hasOwn(HANDLERS, handler)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${STOW_FAMILY} ${String(effect.direction)}: handler ${JSON.stringify(handler)} has no rule`);
  const rule = stowRule(engine);
  if (!settling) {
    const up = awake(engine, state, actor);
    if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${actor} is not awake (${up.reason})`);
    for (const cap of rule.capabilities) {
      const c = can(engine, state, actor, cap);
      if (!c.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${actor} cannot do this: ${cap} not enough (${c.reason})`);
    }
  }
  const mine = holder === actor || (handler === TAKES_OTHERS && withinReach(engine, state, actor, text)) ? accountsOf(engine, state, holder).find((a) => a.account === text) : undefined;
  if (mine === undefined) throw refuse(`${text} is neither an open account of ${actor} nor lying within reach`, { reason: 'why_not_within_reach' });
  if (holder !== actor && !mayTakeFrom(engine, state, actor, holder)) throw refuse(`${text} belongs to ${holder}, ${actor} has no standing to take it`, { reason: 'why_not_yours' });
  // 开工须够要的件数；到期时间已经花了，挪此刻实有的，一件不剩才拒。
  const qty = settling ? minQty(asked, mine.balance) : asked;
  if (qty < 1n || qty > mine.balance) throw refuse(`${String(effect.account)} holds ${mine.balance}, not ${asked}`, { reason: 'why_not_enough', have: factQty(mine.balance), want: factQty(asked) });
  if (!isSpendable(engine, purpose)) throw refuse(`${String(effect.account)} is set aside (${purpose}), its owner cannot move it`, { reason: 'why_set_aside' });
  if (physicalItemOf(engine, resource) === null) throw refuse(`${resource} is not a physical thing, it cannot be put down or picked up`, { reason: 'why_not_physical' });
  const here = posOf(engine, state, actor);
  if (here === null || zoneAt(engine, state, here) === null) throw refuse(`${actor} has no known place to do this in`, { reason: 'why_no_place' });
  // 放下后记到谁名下：缺省本人；给了 to 须是放下、且行动者对 to 有同户或授权的名分（reach.mjs#standingWith，与 mayTakeFrom 同一处判；无主的不算）。
  const owner = effect.to === undefined ? actor : String(effect.to);
  if (owner !== actor && handler !== GIVES_TO) throw new KernelError('E-EFF-PARAM', {}, `stow.to only goes with putting down, not ${String(effect.direction)}`);
  if (owner !== actor && !standingWith(engine, state, actor, owner)) throw refuse(`${actor} has no standing with ${owner} to leave things in its name`, { reason: 'why_not_yours' });
  return HANDLERS[handler](engine, state, { actor, holder, owner, contents: [], account: text, key, resource, purpose, balance: mine.balance, qty, spot: null, closeEdge: null, openCarry: null, move: true, reason: rule.reason, handler }, here);
}

/**
 * 交给别的持有人放下（存放写者带 to 时走这里；居民到家归户、安顿也只经 stow 原语到这里，没有别的调用方）：把 from 账户里随身的 qty 件交给 owner、放在 spot 那一格。
 * 记进 owner 的哪一户由唯一入账点定（ledger.mjs#lotFor：那一处已有同种的堆即并进去、落点沿用那一堆的，没有才另记一批）；换主与写落点同一笔 post，照核转让性。
 * @param {StowEngine} engine @param {object} state @param {{from: string, qty: bigint, owner: string, spot: import('../economy/ledger.mjs').Spot, reason: string, refs: Record<string, unknown>}} h @param {unknown} tx
 */
function handOver(engine, state, h, tx) {
  const { resource, purpose, key } = parseAccount(engine, h.from);
  const landing = lotFor(engine, state, { holder: h.owner, resource, purpose, spot: h.spot, from: h.from }, tx);
  post(engine, state, { legs: [{ account: h.from, delta: -h.qty }, { account: landing.account, delta: h.qty, lot: { splitFrom: key, spot: landing.spot } }], reason: h.reason, refs: h.refs }, tx);
}

/**
 * 挪一批货到计划的落点（容器本身与它盛着的各批同走这里）：账本一笔 post，记进哪一户由唯一入账点定（ledger.mjs#lotFor）——
 * 落点那一处（拿起即随身）已有同种的批次即并进去，没有时整户挪动就在原账户上改落点、挪一部分才另记一批；逐件物的键就是那一件，照用。
 * 放下后记到别人（家户）名下的走 handOver。
 * @param {StowEngine} engine @param {object} state @param {StowPlan} p @param {Lot} lot @param {unknown} tx
 */
function moveLot(engine, state, p, lot, tx) {
  const refs = { holder: p.actor, stow: p.handler };
  if (p.owner !== p.actor) {
    handOver(engine, state, { from: lot.account, qty: lot.qty, owner: p.owner, spot: Object(p.spot), reason: p.reason, refs }, tx);
    return;
  }
  const landing = lotFor(engine, state, { holder: p.actor, resource: lot.resource, purpose: lot.purpose, spot: p.spot, from: lot.account, whole: lot.qty === lot.balance }, tx);
  // 拿别人放着的货是物理拿取（不核转让性）；自己的放下、拿起是同一持有人。
  const write = p.holder === p.actor ? post : postPickup;
  write(engine, state, { legs: [{ account: lot.account, delta: -lot.qty }, { account: landing.account, delta: lot.qty, lot: { splitFrom: lot.key, spot: landing.spot } }], reason: p.reason, refs }, tx);
}

/** @param {StowPlan} p */
const delivery = (p) => ({ giver: p.actor, owner: p.owner, resource: p.resource, account: p.account });

/**
 * 写入一份计划：先挪货（容器连同盛着的），再动持有边。
 * @param {StowEngine} engine @param {object} state @param {StowPlan} p @param {unknown} tx @param {unknown} held
 */
function writePlan(engine, state, p, tx, held) {
  // 穿脱只换持有边，批次不动。
  if (p.move) for (const lot of [p, ...p.contents]) moveLot(engine, state, p, lot, tx);
  // 货落到别人名下了：知会各域（如在场的那一户人当面看见，lifecycle/terminate.mjs#notifyHanded）。
  if (p.move && p.owner !== p.actor) notifyHanded(engine, state, delivery(p), tx, held);
  if (p.closeEdge !== null) closeHolding(engine, state, p.closeEdge, tx);
  if (p.openCarry !== null) openHolding(engine, state, { kind: p.openCarry.kind, holder: p.actor, subject: p.openCarry.subject, terms: {} }, tx);
}

/**
 * kernelApi stowable：这份 stow 原语此刻开工做不做得成（与写者同一份开工核对，只读；世界状态上的拒绝与做不了为假，参数错照抛）。
 * 居民到家安顿时先挑出放得下的几件（rules/act/mind.mjs#unloadSteps），再经原语一起放。
 * @param {StowEngine} engine @param {object} state @param {Record<string, unknown>} effect @returns {boolean}
 */
export function stowable(engine, state, effect) {
  return possible(() => planStow(engine, state, effect)) !== null;
}

/** stow 的写者（见文件头）。 @param {StowEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {{phase: string, held?: unknown}} ctx */
export function stowWriter(engine, state, effect, ctx) {
  const settling = ctx.phase === PHASE.settle;
  const initial = planStow(engine, state, effect, settling);
  const hold = !settling && initial.move && initial.owner !== initial.actor ? prepareHanded(engine, state, delivery(initial)) : ctx.held;
  return {
    hold,
    write: (/** @type {unknown} */ tx) => {
      const p = planStow(engine, state, effect, settling);
      writePlan(engine, state, p, tx, hold);
      return { qty: countNumber(p.qty), asked: countNumber(qtyOf(effect.qty) ?? p.qty) };
    },
  };
}

/** stow 原语写者的登记项（systems.stow.primitiveWriter；place 域 manifest 收齐）。 */
export const STOW_WRITER = registerPrimitiveWriter('rules/place/stow.mjs#stowWriter', stowWriter);
