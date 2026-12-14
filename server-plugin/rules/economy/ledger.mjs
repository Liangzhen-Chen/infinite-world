// 账本（卷六 §4.1 账本三元键与守恒；S2-L 草案 §4）：全书改变任何数量只有 post 一个写入口（卷六 :289、§4.1.2），一笔之内全成或全败。
// 状态 accounts.<持有人>（struct:holderAccounts：用途 → 资源种类 → 资源键 → 余额）、ledgerTotals（struct:resourceTotals）、outflowTotals.<持有人>
// （struct:holderOutflow）、stockLots.<持有人>（struct:holderLots，批次属性 costBasis，卷三乙 §2.3）、ledgerCounters.lotNext 只经 readPath / writePath 加路径句柄 P 读写（卷二 :535；唯一写者登记在 state-owners.d/economy.json）。
// 规则与参数全在数据：资源种类行（world/rules/tables/economy/resources.json）、来源去处与用途词表条目（_vocab.json src、sink、purpose）、
// rules.economyLedger 的 budget（限额通道窗口）、account（账户串文法、批次键前缀、持有人主体标记）、primitiveReason；不认任何资源、持有人或来历 id。
// 换账本实现只改 rules/economy/*。
import { KernelError } from '../../kernel/errors.mjs';
import { GRAMMAR_TOKENS, T } from '../../kernel/handles.mjs';
import { readPath, readPathIn, writePath, matchPaths, kindOfEntity, canonical } from '../../kernel/storage.mjs';
import { namedStructMapOf, matchStruct } from '../../kernel/named-structs.mjs';
import { txEmit } from '../../kernel/transaction.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { clone } from '../../kernel/bytes.mjs';
import { inputsFor, stateMemo } from '../../kernel/memo.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { parseNumberType } from '../../kernel/validate/types.mjs';
import { splitLastRemainder } from '../../kernel/det-math.mjs';
import { ruleValue, ruleRow, unitSi, fixedRatio, worldMemo } from '../load/registry.mjs';
import { headerOf, tableOf } from '../body/body-plan.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { placeOf, zoneAt } from '../place/zone.mjs';
import { walking } from '../travel/on-road.mjs';
import { registerTerminationCleanup } from '../lifecycle/terminate.mjs';
import { controlledByPlayer } from '../social/control.mjs';

// 规则表登记代号（world/rules/registry.json）与 rules.economyLedger 的键。
export const LEDGER = 'economyLedger';
const RESOURCES = 'economyResources';
const RULE = Object.freeze({ unmaterialized: 'unmaterialized', account: 'account', budget: 'budget', primitiveReason: 'primitiveReason', terminateReason: 'terminateReason' });
// 终止协议规则表（world/rules/tables/terminate.json）里登记未建取值的键（卷二 §2.6；rules.terminate.unbuilt {onTerminate: [...], card}）。
const TERMINATE = Object.freeze({ table: 'terminate', unbuilt: 'unbuilt' });
// 词表族（卷六 §2.1–§2.2、§4.22.1）。
export const FAM = Object.freeze({ src: 'src', sink: 'sink', purpose: 'purpose', verb: 'verb', resource: 'resource' });
// 来源去处条目与用途条目的字段（卷六 §4.22.1 budgetMode、pairedWith；§2.2 trackOutflow）。
const ENTRY = Object.freeze({ budgetMode: 'budgetMode', pairedWith: 'pairedWith', trackOutflow: 'trackOutflow', spendable: 'spendable' });
// 资源种类行的字段（卷六 §2.1）。
const ROW = Object.freeze({ transferable: 'transferable', counterpartRX: 'counterpartRX', onTerminate: 'onTerminate', salvageFraction: 'salvageFraction' });
// 限额通道（卷六 §4.1 规则 6；budget_mode 族封闭两值，只有限额通道要核窗口）。
export const CAPPED = 'bm_capped';
// budget 窗口的字段（卷六 §2.5 :224；生效日窗口照李白 11-18 02:20 K3-40）。
export const WINDOW = Object.freeze({ from: 'activeFromDay', to: 'activeToDay', limit: 'limit' });
// 账户串各段（卷六 :103–:104 账户三元键 + 资源键；主会话 Q5 甲）。
const ACCOUNT_FIELDS = Object.freeze(['holder', 'purpose', 'resource', 'key']);
// 腿的三种形状（卷六 §4.1 规则 2）：账户腿 {account, delta}；来源腿、去处腿 {source|sink, resource, qty}，sign 是它在 L = S − K 里的号。
const FLOW_LEGS = Object.freeze([
  Object.freeze({ field: 'source', family: FAM.src, rowSet: 'sources', sign: 1 }),
  Object.freeze({ field: 'sink', family: FAM.sink, rowSet: 'sinks', sign: -1 }),
]);
const UNKNOWN_READ = 'E-DIM-UNKNOWN-READ';
// 账户腿的批次写法（卷三乙 §2.3 :287–:290 post 批次腿字段）：入账腿带 lot，取 {attrs}、{splitFrom} 或 {splitFrom, spot} 之一；批次属性建 costBasis
// （卷六 §4.2 规则 5 :421，整批总成本原值，非负整数）与 spot（卷三乙 §2.3 :285 落点，struct:pos，无即随身或在容器里；ALIVE-1 PR-B0，李白依亮圳 11-30 21:14 选丙批 E2 甲）；
// {splitFrom, project} 与其余批次字段归块 6 与卷十九工程卡，未建即拒。{splitFrom, spot}：spot 给位置即落在那一格，给 null 即清掉（结果不存键），只写 splitFrom 则落点照原批次。
const LOT = Object.freeze({ field: 'lot', attrs: 'attrs', splitFrom: 'splitFrom', spot: 'spot' });
const LOT_ATTR = Object.freeze({ costBasis: 'costBasis' });
// 落点的形状（命名 struct，字段表只从 world/ontology/named-structs.json 读）。
const SPOT_STRUCT = 'struct:pos';
/** @type {readonly string[]} */
const LOT_ATTR_FIELDS = Object.freeze(Object.values(LOT_ATTR));
// 本卡未建能力的去处（同 rules/lifecycle/terminate.mjs 的未建数据门：拒收并写明等哪张卡）。
const UNBUILT = Object.freeze({
  holderFlag: '地点 ledgerHolder 数据卡（_unbuilt-derived.json place.ledgerHolder，排在 S2-0c1 之前）',
  noWindow: '边界供货与日终分配结算卡（卷六 §4.6 规则 8、§4.1 规则 6 settleCappedAllocation）',
  counterpart: 'counterpartRX 求值卡（卷六 :117 读双方实体类别代号与持有边，持有边归 S2-H）',
  noSuccessor: '卷十八家户卡（inherit / liquidate 的后继与残骸落位，S2-0c1 主会话 Q4）',
  lotFields: '卷三乙块 6 批次结构卡与卷十九工程卡（其余批次字段、{splitFrom, project}）',
});

/** @typedef {{holder: string, purpose: string, resource: string, key: string}} Account */
// 装配层 engine 里账本用到的部分（与 rules/body/body-plan.mjs BodyEngine 兼容，headerOf 收它）。
/** @typedef {{P: Readonly<Record<string, (...args: string[]) => import('../../kernel/types.d.ts').StatePath<string>>>, registry: {tables: Map<string, unknown>, kindIds: Map<string, {idPrefix?: readonly string[], singletonIds?: readonly string[]}>, kindOfLoaded: (id: string) => string | undefined}, docData: Parameters<typeof ruleValue>[0], vocab: unknown, modifierSources: ReadonlyArray<Function>, structs?: {installed?: ReturnType<typeof namedStructMapOf>}}} LedgerEngine */
/** 世界状态（只经 readPath / writePath 读写，本文件不看它的形状）。 @typedef {object} LedgerState */
/** 一个持有人名下的余额表（卷二 §1.5 struct:holderAccounts：用途 → 资源种类 → 资源键 → 余额串）。 @typedef {Record<string, Record<string, Record<string, string>>>} HolderBook */
/** 一个持有人名下被跟踪分区的流出累计（struct:holderOutflow）。 @typedef {Record<string, Record<string, Record<string, {cumulative: string}>>>} HolderOutflow */
/** 资源种类行或词表条目（字段按名读，值形状由各处判）。 @typedef {Record<string, unknown>} Row */
/** 一个持有人名下的批次属性表（卷二 §1.5 struct:holderLots：用途 → 资源种类 → 批次键 → 批次属性，不存数量）。 @typedef {Record<string, Record<string, Record<string, Record<string, unknown>>>>} HolderLots */
/** 落点（struct:pos）。 @typedef {{w: number, x: number, y: number, z: number, coarse: boolean}} Spot */
/** 入账腿的批次写法（规整后；spot 键在即写落点，null 即清）。 @typedef {{attrs: Record<string, unknown>} | {splitFrom: string, spot?: Spot | null}} LotSpec */
/** 唯一入账点 lotFor 读的 engine 字段：账本要的，加按落点认地点要的（place/zone.mjs#zoneAt）。 @typedef {LedgerEngine & import('../place/zone.mjs').ZoneEngine} LotEngine */
/** 一批货进到某人某处的去向（lotFor 的问法）。 @typedef {{holder: string, resource: string, purpose: string, spot: Spot | null, from?: string, whole?: boolean, into?: string}} Landing */

const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const cmp = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

// 账本数量编解码（总纲 2.2 律 1、2；李白 2026-12-05 裁定方案 A）：状态、日志、存档、线上一律规范十进制整数字符串，内存里一律 BigInt；全书只在这里互换。
const QTY_TEXT = /^(0|-?[1-9]\d*)$/;

/** 外来的数量（BigInt、安全整数、规范十进制整数串）→ BigInt；别的写法（小数、科学计数法、空格、超出安全整数的 Number）为 null。 @param {unknown} v @returns {bigint | null} */
export function qtyOf(v) {
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number') return Number.isSafeInteger(v) ? BigInt(v) : null;
  return typeof v === 'string' && QTY_TEXT.test(v) ? BigInt(v) : null;
}

/** 状态里记的数量串 → BigInt；不是规范串即坏数据，E-DIM-DOMAIN-RANGE。 @param {unknown} v @param {string} what @returns {bigint} */
export function readQty(v, what) {
  if (typeof v !== 'string' || !QTY_TEXT.test(v)) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `${what}: ${JSON.stringify(v)} is not a canonical decimal integer string`);
  return BigInt(v);
}

/** 没写过的累计按 0。 @param {unknown} v @param {string} what @returns {bigint} */
const cumulativeOf = (v, what) => (v === undefined ? 0n : readQty(v, what));

/** 受身体、容器等物理上限约束的决策量转 Number；超出安全整数即抛，不截断。 @param {bigint} v @returns {number} */
export function countNumber(v) {
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `quantity ${String(v)} exceeds the safe integer range`);
  return n;
}

/** 拒收事实里的数量：安全整数范围内给数，超出给精确的十进制整数串。 @param {bigint} v @returns {number | string} */
export const factQty = (v) => (Number.isSafeInteger(Number(v)) ? Number(v) : String(v));

/** 两个数量取小。 @param {bigint} a @param {bigint} b @returns {bigint} */
export const minQty = (a, b) => (a < b ? a : b);

const isQty = (/** @type {unknown} */ v) => (qtyOf(v) ?? 0n) > 0n;

/** rules.economyLedger 的 account 行（登记声明已核三栏都是串）。 @param {LedgerEngine} engine @returns {{sep: string, lotPrefix: string, holderFlag: string}} */
function accountRule(engine) {
  const v = Object(ruleValue(engine.docData, LEDGER, RULE.account));
  return { sep: String(v.sep), lotPrefix: String(v.lotPrefix), holderFlag: String(v.holderFlag) };
}

/**
 * 词表条目（只认自有键）；族或条目不在即 E-DIM-REF-MISSING。
 * @param {LedgerEngine} engine @param {string} family @param {unknown} code @returns {Row}
 */
export function vocabEntry(engine, family, code) {
  const entries = Object(Object(Object(Object(engine.vocab).families)[family]).entries);
  if (typeof code !== 'string' || !Object.hasOwn(entries, code)) throw new KernelError('E-DIM-REF-MISSING', {}, `${JSON.stringify(code)}: not an entry of vocab family ${family}`);
  return Object(entries[code]);
}

/** 资源种类行里一个代号集合栏（sources、sinks；登记声明已核是串集合）。 @param {Row} row @param {string} field @returns {unknown[]} */
export function codesOf(row, field) {
  const v = row[field];
  return Array.isArray(v) ? v : [];
}

/** 资源种类行（经公共部件 ruleRow 核）。 @param {LedgerEngine} engine @param {unknown} resource @returns {Row} */
export function resourceRow(engine, resource) {
  return Object(ruleRow(engine.docData, RESOURCES, String(resource)));
}

/**
 * 账户串 → 四段（文法 <持有人><sep><用途><sep><资源种类><sep><资源键>，分隔符取 rules.economyLedger.account.sep）；不合即 E-EFF-PARAM。
 * @param {LedgerEngine} engine @param {unknown} text @returns {Account}
 */
export function parseAccount(engine, text) {
  const { sep } = accountRule(engine);
  const parts = typeof text === 'string' ? text.split(sep) : [];
  if (parts.length !== ACCOUNT_FIELDS.length || parts.some((p) => p.length === 0)) {
    throw new KernelError('E-EFF-PARAM', {}, `account ${JSON.stringify(text)}: want ${ACCOUNT_FIELDS.join(sep)}`);
  }
  const [holder, purpose, resource, key] = parts;
  return { holder, purpose, resource, key };
}

/** 四段 → 账户串。 @param {LedgerEngine} engine @param {Account} a @returns {string} */
function accountText(engine, a) {
  return joinAccount(accountRule(engine).sep, a);
}

/** 四段按给定分隔符拼成账户串（一次要拼很多个时，分隔符只取一次）。 @param {string} sep @param {Account} a @returns {string} */
const joinAccount = (sep, a) => [a.holder, a.purpose, a.resource, a.key].join(sep);

/** 持有人名下的余额表（struct:holderAccounts；没有即空）。 @param {LedgerEngine} engine @param {LedgerState} state @param {string} holder @returns {HolderBook} */
function holderAccounts(engine, state, holder) {
  const v = readPath(state, engine.P.accounts(holder));
  return isObj(v) ? v : {};
}

/** 已开户账户的余额；没开户即 undefined。 @param {LedgerEngine} engine @param {LedgerState} state @param {Account} a @returns {bigint | undefined} */
function balanceOf(engine, state, a) {
  const v = readPathIn(state, engine.P.accounts(a.holder), [a.purpose, a.resource, a.key]);
  return v === undefined ? undefined : readQty(v, `accounts.${a.holder}`);
}

/**
 * 持有人须是账本主体（卷六 :103 holder、:1642 E-LEDGER-HOLDER-NOT-SUBJECT）：种类在 state-owners keyKinds 的 accounts.* 段之内；
 * 该种类的表声明了主体标记维度（rules.economyLedger.account.holderFlag）的，该行此维度须为真；数据未建即 E-ACT-WRITER-NOT-READY 并写明等哪张卡。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} holderId
 */
function checkHolder(engine, state, holderId) {
  const kind = kindOfEntity(engine, state, holderId);
  const kinds = Object(Object(Object(engine.docData).owners).keyKinds)[engine.P.accounts(holderId).pattern];
  if (!Array.isArray(kinds) || !Array.isArray(kinds[0]) || !kinds[0].includes(kind)) {
    throw new KernelError('E-LEDGER-HOLDER-NOT-SUBJECT', {}, `${kind} ${holderId}: not a ledger holder kind`);
  }
  const flag = accountRule(engine).holderFlag;
  if (Object.keys(headerOf(engine, kind, flag)).length === 0) return;
  let v;
  try {
    v = dim(engine, state, kind, holderId, flag).value;
  } catch (e) {
    if (e instanceof KernelError && e.code === UNKNOWN_READ) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `${kind} ${holderId}: ${flag} has no data yet, wait for ${UNBUILT.holderFlag}`);
    throw e;
  }
  if (v !== true) throw new KernelError('E-LEDGER-HOLDER-NOT-SUBJECT', {}, `${kind} ${holderId}: ${flag} is not true`);
}

/**
 * 新开一个散货批次键（卷三乙 §2.3：前缀 + 全局递增序号，序号取 ledgerCounters.lotNext，只增不回收；计数器未写过即从 0 起）。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {unknown} tx @returns {string}
 */
function newLotKey(engine, state, tx) {
  const { P } = engine;
  const cur = readPath(state, P.ledgerCounters_lotNext());
  const n = cur === undefined ? 0 : Number(cur);
  writePath(state, P.ledgerCounters_lotNext(), n + 1, tx);
  return `${accountRule(engine).lotPrefix}${n}`;
}

/**
 * kernelApi openAccount（卷六 :291；草案 §4 第 3 行）：给 holderId 开一个零余额账户 (用途 purposeCode, 资源 resourceRef.kind, 键 resourceRef.key)，返回账户串。
 * resourceRef.key 不给即新开一个散货批次键（卷三乙 §2.3）。持有人须是账本主体（checkHolder）；用途须是 purpose 族条目；资源种类须有行；同一账户已开即 E-DIM-ID-DUPLICATE。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} holderId @param {{kind: string, key?: string}} resourceRef @param {string} purposeCode @param {unknown} tx
 * @returns {string}
 */
export function openAccount(engine, state, holderId, resourceRef, purposeCode, tx) {
  checkHolder(engine, state, holderId);
  vocabEntry(engine, FAM.purpose, purposeCode);
  const ref = Object(resourceRef);
  resourceRow(engine, ref.kind);
  if (ref.key !== undefined && (typeof ref.key !== 'string' || ref.key.length === 0)) throw new KernelError('E-EFF-PARAM', {}, 'openAccount: resourceRef.key must be a non-empty string when given');
  const key = ref.key === undefined ? newLotKey(engine, state, tx) : ref.key;
  /** @type {Account} */
  const a = { holder: holderId, purpose: purposeCode, resource: String(ref.kind), key };
  const text = accountText(engine, a);
  parseAccount(engine, text);
  if (balanceOf(engine, state, a) !== undefined) throw new KernelError('E-DIM-ID-DUPLICATE', {}, `account ${text}: already open`);
  const next = clone(holderAccounts(engine, state, holderId));
  next[a.purpose] = { ...Object(next[a.purpose]), [a.resource]: { ...Object(Object(next[a.purpose])[a.resource]), [a.key]: '0' } };
  const { P } = engine;
  writePath(state, P.accounts(holderId), next, tx);
  return text;
}

/**
 * 当前世界日（卷六 §4.1 规则 6：日序 = ⌊(时钟 − genesisMinute) ÷ 一日分钟数⌋）。一日分钟数 = budget 窗口字段的单位 si ÷ 时钟路径单位 si（单位表经公共入口 unitSi），须为正整数。
 * @param {LedgerEngine} engine @param {LedgerState} state @returns {number}
 */
function worldDay(engine, state) {
  const perDay = worldMemo(engine.docData, [DAY_MEMO], () => ledgerDayMinutes(engine));
  const genesis = Number(readPath(state, engine.P.genesis_genesisMinute()));
  return Math.floor((clockMinute(engine, state) - genesis) / perDay);
}
const DAY_MEMO = 'rules/economy/ledger.mjs#worldDay';

/** 一日的分钟数（worldDay 用；不缓存）。 @param {LedgerEngine} engine @returns {number} */
function ledgerDayMinutes(engine) {
  const doc = Object(engine.docData);
  const spec = Object(engine.docData.registryRows.find((r) => r.code === LEDGER));
  const dayUnit = Object(Object(Object(Object(Object(spec.type)[RULE.budget]).value).value).fields)[WINDOW.from];
  const clock = parseNumberType(String(Object(Object(doc.owners).pathTypes)[engine.P.clock_minute().pattern]));
  if (!clock || !clock.unit || typeof Object(dayUnit).unit !== 'string') throw new KernelError('E-DIM-UNIT-UNKNOWN', {}, 'ledger: budget window and clock paths must carry units');
  const [an, ad] = unitSi(doc, Object(dayUnit).unit);
  const [bn, bd] = unitSi(doc, clock.unit);
  const num = an * bd;
  const den = ad * bn;
  const perDay = den > 0n && num % den === 0n ? Number(num / den) : NaN;
  if (!Number.isInteger(perDay) || perDay <= 0) throw new KernelError('E-DIM-UNIT-UNKNOWN', {}, 'ledger: day unit / clock unit must have a positive integer ratio in the units table');
  return perDay;
}

/**
 * 限额通道的腿（卷六 §4.1 规则 6）：须有 rules.economyLedger.budget[资源][代号] 窗口行，没有即 E-ACT-WRITER-NOT-READY（边界供货与日终分配未建）；
 * 窗口 limit 非空（要按比例分配）同此拒为 E-LEDGER-CAPPED-DIRECT（分配入口未建）；当日不在 [activeFromDay, activeToDay] 之内即 E-LEDGER-CAPPED-DIRECT。
 * @param {LedgerEngine} engine @param {string} resource @param {string} code @param {number} day
 */
function checkCapped(engine, resource, code, day) {
  const w = Object(Object(Object(ruleValue(engine.docData, LEDGER, RULE.budget))[resource])[code]);
  if (!Object.hasOwn(w, WINDOW.limit)) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `${resource} ${code}: capped channel has no budget window, wait for ${UNBUILT.noWindow}`);
  if (w[WINDOW.limit] !== null) throw new KernelError('E-LEDGER-CAPPED-DIRECT', {}, `${resource} ${code}: a limited capped channel must go through the daily allocation, wait for ${UNBUILT.noWindow}`);
  if (!(Number.isInteger(w[WINDOW.from]) && Number.isInteger(w[WINDOW.to]) && w[WINDOW.from] <= day && day <= w[WINDOW.to])) {
    throw new KernelError('E-LEDGER-CAPPED-DIRECT', {}, `${resource} ${code}: day ${day} is outside the budget window`);
  }
}

// 转让性（卷六 §2.1 transferable；§4.1 规则 7）：按值查表，表外即 E-DIM-STRUCT-FIELD。持有人多于一个（真有对手）才核。
/** @type {Record<string, (resource: string, row: Row) => void>} */
const BY_TRANSFERABLE = {
  tr_free: () => {},
  tr_restricted: (resource, row) => {
    if (row[ROW.counterpartRX] === null) throw new KernelError('E-LEDGER-TRANSFER-RESTRICTED', {}, `${resource}: restricted and no counterpart condition registered`);
    throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `${resource}: counterpartRX is not evaluable yet, wait for ${UNBUILT.counterpart}`);
  },
  tr_bound: (resource) => {
    throw new KernelError('E-LEDGER-TRANSFER-RESTRICTED', {}, `${resource}: bound to its issuer, no transfer between holders (issuer not registered on resource rows)`);
  },
};

/**
 * 这种资源能不能在持有人之间换主：与 post 同一张转让性表，不能即抛同一错误码。挂单时就问，免得留下永远成交不了的单子。
 * @param {LedgerEngine} engine @param {string} resource
 */
export function requireTradable(engine, resource) {
  const row = resourceRow(engine, resource);
  const tr = String(row[ROW.transferable]);
  const rule = Object.hasOwn(BY_TRANSFERABLE, tr) ? BY_TRANSFERABLE[tr] : undefined;
  if (rule === undefined) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${resource}: transferable ${JSON.stringify(tr)} has no rule`);
  rule(resource, row);
}

/**
 * 账户腿 lot 的规整（卷三乙 :287–:290）：只有入账腿可带（出账腿带即 E-DIM-STRUCT-FIELD）；须恰为 {attrs} 或 {splitFrom} 之一（别的形状、{splitFrom, project} 未建即 E-DIM-STRUCT-FIELD）；
 * attrs 须是对象、键只许本卡已建的批次属性（qty、lotSeq 与其余字段即 E-DIM-STRUCT-FIELD），costBasis 须是非负安全整数（E-DIM-DOMAIN-RANGE）；splitFrom 须是非空串（E-DIM-ID-FORMAT）。
 * @param {LedgerEngine} engine @param {string} text @param {bigint} delta @param {unknown} lot @returns {LotSpec}
 */
function normalizeLot(engine, text, delta, lot) {
  if (delta < 0n) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `post: outbound leg ${text} cannot carry ${LOT.field}`);
  const keys = isObj(lot) ? Object.keys(Object(lot)) : [];
  const withSpot = [LOT.splitFrom, LOT.spot].every((k) => keys.includes(k)) && keys.every((k) => k === LOT.splitFrom || k === LOT.spot);
  if (!withSpot && (keys.length !== 1 || !(keys[0] === LOT.attrs || keys[0] === LOT.splitFrom))) {
    throw new KernelError('E-DIM-STRUCT-FIELD', {}, `post: leg ${text} ${LOT.field} must be exactly {${LOT.attrs}}, {${LOT.splitFrom}} or {${LOT.splitFrom}, ${LOT.spot}} (other forms wait for ${UNBUILT.lotFields})`);
  }
  const l = Object(lot);
  if (Object.hasOwn(l, LOT.splitFrom)) {
    if (typeof l.splitFrom !== 'string' || l.splitFrom.length === 0) throw new KernelError('E-DIM-ID-FORMAT', {}, `post: leg ${text} ${LOT.splitFrom} must be a lot key`);
    return withSpot ? { splitFrom: l.splitFrom, spot: spotOf(engine, text, l.spot) } : { splitFrom: l.splitFrom };
  }
  if (!isObj(l.attrs)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `post: leg ${text} ${LOT.attrs} must be an object`);
  const attrs = Object(l.attrs);
  const extra = Object.keys(attrs).filter((k) => !LOT_ATTR_FIELDS.includes(k));
  if (extra.length > 0) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `post: leg ${text} lot attrs ${extra.join(', ')} not accepted (wait for ${UNBUILT.lotFields})`);
  if (!Object.hasOwn(attrs, LOT_ATTR.costBasis)) return { attrs: { ...attrs } };
  const cost = qtyOf(attrs.costBasis);
  if (cost === null || cost < 0n) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `post: leg ${text} ${LOT_ATTR.costBasis} must be a non-negative integer`);
  return { attrs: { ...attrs, [LOT_ATTR.costBasis]: String(cost) } };
}

/**
 * {splitFrom, spot} 里的 spot：null（清落点）或 struct:pos（按登记的字段表判，公共部件 named-structs.mjs#matchStruct），否则 E-DIM-STRUCT-FIELD。
 * @param {LedgerEngine} engine @param {string} text @param {unknown} v @returns {Spot | null}
 */
function spotOf(engine, text, v) {
  if (v === null) return null;
  // 命名 struct 表装配期已经建好（engine.structs.installed，kernel/storage.mjs 读的同一张）：直接读它，不在每次带落点的记账里把登记文档重查、重冻一遍；没有它的极简引擎照旧现建。
  const structs = engine.structs?.installed instanceof Map ? engine.structs.installed : namedStructMapOf(Object(engine.docData).namedStructsDoc);
  const fields = structs.get(SPOT_STRUCT);
  if (fields === undefined || !matchStruct(fields, v)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `post: leg ${text} ${LOT.spot} must be null or a ${SPOT_STRUCT}`);
  return { ...Object(v) };
}

/** 两个落点是否同一处（空对空算同；逐字段全同才同，经唯一序列化 canonical 比）。 @param {unknown} a @param {unknown} b @returns {boolean} */
const sameSpot = (a, b) => canonical(a ?? null) === canonical(b ?? null);

/** 去掉批次属性里的落点（余额归零的账户不留落点）。 @param {Record<string, unknown>} attrs @returns {Record<string, unknown>} */
function withoutSpot(attrs) {
  const rest = { ...attrs };
  delete rest[LOT.spot];
  return rest;
}

/** 批次属性（stockLots.<持有人> 下该账户的那一格；没有即 undefined）。 @param {LedgerEngine} engine @param {LedgerState} state @param {Account} a @returns {Record<string, unknown> | undefined} */
function lotAttrsOf(engine, state, a) {
  if (!Object.hasOwn(engine.P, 'stockLots')) return undefined;
  const v = readPathIn(state, engine.P.stockLots(a.holder), [a.purpose, a.resource, a.key]);
  return isObj(v) ? v : undefined;
}

/**
 * 两份批次属性合并（卷六 §4.2 规则 5 :421：两个原值直接相加，不截断、不加权平均）：任一方没有 costBasis（成本未知）即合并后也没有（未知不当零）。
 * @param {Record<string, unknown>} a @param {Record<string, unknown>} b @returns {Record<string, unknown>}
 */
function mergeAttrs(a, b) {
  const out = { ...a, ...b };
  if (typeof a[LOT_ATTR.costBasis] === 'string' && typeof b[LOT_ATTR.costBasis] === 'string') out[LOT_ATTR.costBasis] = String(readQty(a[LOT_ATTR.costBasis], LOT_ATTR.costBasis) + readQty(b[LOT_ATTR.costBasis], LOT_ATTR.costBasis));
  else delete out[LOT_ATTR.costBasis];
  return out;
}

/**
 * 一笔 post 里批次属性的随动（卷六 §4.2 规则 5 :421；卷三乙 :289 splitFrom）：
 * ① 出账：每个被减量的批次（本笔出账前余额 Q、出账 O），带 costBasis 的按拆分末份取差（kernel det-math splitLastRemainder，全书唯一一处）分成
 *    各 splitFrom 拆出量、其余出账量、留下量几份，拆出部分各取 floor(costBasis × 拆出 ÷ Q)，最后一份取差；拆出份与留下份成本之和与原值逐位相等，其余出账份随货离开。
 * ② 入账：带 attrs 的即这份属性；带 splitFrom 的即所指批次（本笔同资源种类、该批次键的出账腿，多于一个时取同用途分区的，须恰一个账户）拆出的那份；不带 lot 的是成本未知的货。
 *    拆出份按入账腿各记各的。入账时账户里还有货（出账后还剩的，或本笔前面的腿已落进来的）才与旧属性合并（mergeAttrs），没货就直接换成新属性。
 *    拆出量之和超过该批次本笔出账量即 E-LEDGER-UNBALANCED；本笔出账总量超过出账前余额（动用同一笔里先入账的货）即 E-LEDGER-NEGATIVE。
 * ③ 落点 spot（卷三乙 §2.3 :285、K-3）：{splitFrom, spot} 的入账份落点取 spot（null 清掉，不存键），只写 splitFrom 的落点随拆出份照原批次；批次没有属性记录（成本未知）的也照样写落点、成本仍未知；
 *    出账后余额为 0 的账户不留落点（不然后来并进去的货会带上旧落点）；入账会并进本笔出账后仍有正余额的账户、而落点不同（空算一个值）即 E-DIM-STRUCT-FIELD，落点不同的批次不合并，须另开批次。
 * 返回要写的 持有人 → 批次属性表；没有任何批次属性要动即空表。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {Array<{account: Account, text: string, delta: bigint, lot: LotSpec | undefined}>} legs
 * @returns {Map<string, HolderLots>}
 */
function settleLots(engine, state, legs) {
  /** @type {Map<string, HolderLots>} */
  const rows = new Map();
  const tracked = Object.hasOwn(engine.P, 'stockLots');
  if (!tracked) {
    if (legs.some((l) => l.lot !== undefined)) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, 'post: lot attributes need the stockLots state key registered');
    return rows;
  }
  const book = (/** @type {string} */ holder) => {
    const had = rows.get(holder);
    if (had !== undefined) return had;
    const cur = readPath(state, engine.P.stockLots(holder));
    /** @type {HolderLots} */
    const fresh = clone(isObj(cur) ? cur : {});
    rows.set(holder, fresh);
    return fresh;
  };
  const put = (/** @type {Account} */ a, /** @type {Record<string, unknown>} */ attrs) => {
    const b = book(a.holder);
    b[a.purpose] = { ...Object(b[a.purpose]) };
    b[a.purpose][a.resource] = { ...Object(b[a.purpose][a.resource]), [a.key]: attrs };
  };
  const current = (/** @type {Account} */ a) => {
    const v = rows.has(a.holder) ? Object(Object(Object(rows.get(a.holder))[a.purpose])[a.resource])[a.key] : lotAttrsOf(engine, state, a);
    return isObj(v) ? Object(v) : undefined;
  };
  /** @type {Map<string, {account: Account, out: bigint, splits: Array<{leg: object, delta: bigint, spotForm: boolean}>}>} */
  const sources = new Map();
  for (const leg of legs) {
    if (leg.delta >= 0n) continue;
    const s = sources.get(leg.text) || sources.set(leg.text, { account: leg.account, out: 0n, splits: [] }).get(leg.text);
    Object(s).out -= leg.delta;
  }
  for (const leg of legs) {
    if (leg.lot === undefined || !(LOT.splitFrom in leg.lot)) continue;
    const from = leg.lot.splitFrom;
    const same = [...sources.values()].filter((s) => s.account.resource === leg.account.resource && s.account.key === from);
    // 同键出账腿不止一个（同一持有人不同用途分区）时，取与入账腿同用途分区的那个。
    const hits = same.length > 1 ? same.filter((s) => s.account.purpose === leg.account.purpose) : same;
    if (hits.length !== 1) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `post: leg ${leg.text} ${LOT.splitFrom} ${from} needs exactly one outbound ${leg.account.resource} leg of that lot, found ${hits.length}`);
    hits[0].splits.push({ leg, delta: leg.delta, spotForm: LOT.spot in leg.lot });
  }
  // 拆出份按入账腿本身记（不按目标账户串：同一账户可以有多条入账腿，各拿各的那份）。
  /** @type {Map<object, Record<string, unknown>>} */
  const pieces = new Map();
  for (const text of [...sources.keys()].sort(cmp)) {
    const s = Object(sources.get(text));
    const split = s.splits.reduce((/** @type {bigint} */ acc, /** @type {{delta: bigint}} */ x) => acc + x.delta, 0n);
    if (split > s.out) throw new KernelError('E-LEDGER-UNBALANCED', {}, `post: lot ${text} splits ${split} but only ${s.out} goes out`);
    // 本笔出账总量不能超过出账前余额：超出的部分动用的是同一笔里先入账的货，成本与落点没法按原批次算（先出后入、整户改落点是相等，不受影响）。
    const q = balanceOf(engine, state, s.account) ?? 0n;
    if (s.out > q) throw new KernelError('E-LEDGER-NEGATIVE', {}, `post: ${text} held ${q} before this post but ${s.out} goes out; goods that come in within one post cannot go out in it`);
    const attrs = current(s.account);
    // 批次没有属性记录（成本未知）：只有写落点的入账份需要一份空属性来承载落点；别的不动（不凭空建记录）。
    if (attrs === undefined) {
      for (const x of s.splits) if (x.spotForm) pieces.set(x.leg, {});
      continue;
    }
    // 出账后一件不剩：账户不留落点。
    const empties = q - s.out === 0n && LOT.spot in attrs;
    const cb = lotCostBasis(engine, state, text);
    if (!cb.known || cb.value === null) {
      for (const x of s.splits) pieces.set(x.leg, { ...attrs });
      if (empties) put(s.account, withoutSpot(attrs));
      continue;
    }
    const sizes = [...s.splits.map((/** @type {{delta: bigint}} */ x) => x.delta), s.out - split, q - s.out];
    const live = sizes.map((n, i) => ({ n, i })).filter((p) => p.n > 0n);
    const parts = splitLastRemainder(cb.value, live.slice(0, -1).map((p) => p.n), q);
    const costs = sizes.map(() => '0');
    live.forEach((p, j) => { costs[p.i] = String(parts[j]); });
    s.splits.forEach((/** @type {{leg: object}} */ x, /** @type {number} */ i) => pieces.set(x.leg, { ...attrs, [LOT_ATTR.costBasis]: costs[i] }));
    const left = { ...attrs, [LOT_ATTR.costBasis]: costs[costs.length - 1] };
    put(s.account, empties ? withoutSpot(left) : left);
  }
  /** @type {Map<string, string>} 本笔已落进「出账后为空」账户的落点（同一账户两条入账腿落点不同也拒）。 */
  const landed = new Map();
  for (const leg of legs) {
    if (leg.delta <= 0n) continue;
    /** @type {Record<string, unknown> | undefined} */
    let piece;
    if (leg.lot !== undefined && LOT.attrs in leg.lot) piece = leg.lot.attrs;
    else if (leg.lot !== undefined) {
      piece = pieces.get(leg);
      if (piece !== undefined && LOT.spot in leg.lot) {
        piece = withoutSpot(piece);
        if (leg.lot.spot !== null && leg.lot.spot !== undefined) piece[LOT.spot] = leg.lot.spot;
      }
    }
    // 出账后账户里还剩的件数；剩着的并进来落点不同即拒（K-3），一件不剩的不留旧落点。
    const remaining = (balanceOf(engine, state, leg.account) ?? 0n) - (sources.get(leg.text)?.out ?? 0n);
    // 账户里此刻有没有要合并的货：出账后还剩的，或本笔前面的入账腿已落进来的。只有残留记录、没有货的不算。
    const prior = remaining > 0n || landed.has(leg.text);
    const had = current(leg.account);
    const mine = piece === undefined ? undefined : piece[LOT.spot];
    if (remaining > 0n) {
      if (!sameSpot(had === undefined ? undefined : had[LOT.spot], mine)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `post: leg ${leg.text} would merge goods at a different spot into the ${remaining} already there; open a new lot`);
    } else {
      const sig = canonical(mine ?? null);
      if (landed.has(leg.text) && landed.get(leg.text) !== sig) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `post: leg ${leg.text} lands goods at two different spots in one lot`);
      landed.set(leg.text, sig);
    }
    // 没有货可合并：直接换成这份属性，旧记录（空对象、零成本、旧落点）不参与。有货：合并，任一方成本未知即未知；两边都没有记录就不凭空建。
    if (had === undefined && piece === undefined) continue;
    put(leg.account, prior ? mergeAttrs(had ?? {}, piece ?? {}) : { ...piece });
  }
  return rows;
}

/**
 * 腿的规整（按腿序）：账户腿核账户串与已开户、增减量为非零安全整数；来源去处腿核代号在该族、在资源种类行的 sources/sinks 之内（否则 E-LEDGER-CODE-UNREGISTERED）、数量为正。
 * 账户腿、来源去处腿分两张表返回（各保腿序），另给按原腿序的事件载荷。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {unknown[]} legs
 * @returns {{accounts: Array<{account: Account, text: string, delta: bigint, lot: LotSpec | undefined}>, flows: Array<{field: string, family: string, code: string, resource: string, qty: bigint, sign: number}>, payload: Array<Record<string, unknown>>}}
 */
function normalizeLegs(engine, state, legs) {
  /** @type {ReturnType<typeof normalizeLegs>} */
  const out = { accounts: [], flows: [], payload: [] };
  for (const leg of legs) {
    const l = Object(leg);
    const flow = FLOW_LEGS.filter((f) => Object.hasOwn(l, f.field));
    const isAccount = Object.hasOwn(l, 'account');
    if (flow.length + (isAccount ? 1 : 0) !== 1) throw new KernelError('E-EFF-PARAM', {}, 'post: each leg needs exactly one of account, source, sink');
    if (isAccount) {
      const account = parseAccount(engine, l.account);
      const delta = qtyOf(l.delta);
      if (delta === null || delta === 0n) throw new KernelError('E-EFF-PARAM', {}, `post: leg ${l.account} delta must be a non-zero integer`);
      if (balanceOf(engine, state, account) === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `post: account ${l.account} is not open`);
      const lot = Object.hasOwn(l, LOT.field) ? normalizeLot(engine, String(l.account), delta, l[LOT.field]) : undefined;
      out.accounts.push({ account, text: String(l.account), delta, lot });
      out.payload.push({ account: String(l.account), delta: String(delta), ...(lot === undefined ? {} : { [LOT.field]: clone(lot) }) });
      continue;
    }
    const f = flow[0];
    const code = l[f.field];
    vocabEntry(engine, f.family, code);
    const qty = qtyOf(l.qty);
    if (qty === null || qty <= 0n) throw new KernelError('E-EFF-PARAM', {}, `post: ${f.field} leg qty must be a positive integer`);
    const row = resourceRow(engine, l.resource);
    if (!codesOf(row, f.rowSet).includes(code)) throw new KernelError('E-LEDGER-CODE-UNREGISTERED', {}, `post: ${code} is not in ${l.resource}.${f.rowSet}`);
    out.flows.push({ field: f.field, family: f.family, code: String(code), resource: String(l.resource), qty, sign: f.sign });
    out.payload.push({ [f.field]: String(code), resource: String(l.resource), qty: String(qty) });
  }
  return out;
}

/**
 * kernelApi post（卷六 :289 账本唯一写入口；§4.1 规则 2–7、13）：一笔之内全成或全败（任一核对不过即抛，事务整笔撤回）。
 * 核：腿形与已开户（normalizeLeg）；逐资源种类 L − S + K = 0（E-LEDGER-UNBALANCED）；来源去处条目 pairedWith 所指代号在同笔（E-LEDGER-PAIR-MISSING）；
 * 限额通道窗口（checkCapped）；同一资源种类的账户腿涉及多于一个持有人时按 transferable 核（BY_TRANSFERABLE）；按腿序逐条记账，任一腿使余额为负即 E-LEDGER-NEGATIVE。
 * 批次属性随账户腿的 lot 与出账同笔随动（settleLots，写 stockLots.<持有人>）。
 * 写：accounts.<持有人>、trackOutflow 为真的用途分区减量腿记 outflowTotals.<持有人>（规则 13）、来源去处腿记 ledgerTotals 的 cumulative 与当日 usedByDay；
 * 记完经 txEmit 发事件 {verb: reason, payload: {legs, refs}, targets: 账户持有人}，随事务提交进日志簿。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {{legs: unknown[], reason: string, refs?: Record<string, unknown>}} entry @param {unknown} tx
 */
export function post(engine, state, entry, tx) {
  writePost(engine, state, entry, true, tx);
}

/**
 * 物化兑现（李白 2026-12-01 裁定，msg_b13abafc8762）：把未物化储备里已经预留的一笔发给新个体。与 post 同一主体、同样核对，只不核转让性：这是兑现份额，不是两个持有人之间的转让。
 * 只收一种形状，不合即 E-EFF-PARAM：恰两条账户腿（没有来源去处腿），同一资源，一出一入、数量相等，出账腿在 rules.economyLedger.unmaterialized.purpose 分区，入账腿不在（同区自转不是兑现）。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {{legs: unknown[], reason: string, refs?: Record<string, unknown>}} entry @param {unknown} tx
 */
export function postMaterialized(engine, state, entry, tx) {
  const listed = Object(entry).legs;
  const legs = (Array.isArray(listed) ? listed : []).map((l) => Object(l));
  const out = legs.filter((l) => (qtyOf(l.delta) ?? 0n) < 0n);
  const into = legs.filter((l) => (qtyOf(l.delta) ?? 0n) > 0n);
  const { purpose } = Object(ruleValue(engine.docData, LEDGER, RULE.unmaterialized));
  const shaped = legs.length === 2 && out.length === 1 && into.length === 1 && qtyOf(out[0].delta) === -(qtyOf(into[0].delta) ?? 0n);
  const from = shaped ? parseAccount(engine, out[0].account) : undefined;
  const to = shaped ? parseAccount(engine, into[0].account) : undefined;
  if (from === undefined || to === undefined || from.purpose !== purpose || to.purpose === purpose || to.resource !== from.resource) {
    throw new KernelError('E-EFF-PARAM', {}, `postMaterialized: want one leg out of ${String(purpose)} and one equal leg in outside it, same resource, no source or sink`);
  }
  writePost(engine, state, entry, false, tx);
}

/**
 * 拿起放在原地的货（物理拿取，不是转让）：与 post 同一主体、同样核对，只不核转让性。只收一种形状，不合即 E-EFF-PARAM：只有账户腿且增减量都不为零，恰一条出腿、一条入腿，
 * 同一资源、数量相等；出账批次的落点有值（放在某处），入账腿把落点清掉。本入口自己守两条（不靠调用方）：出账资源须是实物（physicalItemOf 非空，份额、权益、元核不能走物理拿取），
 * 出账分区须可支配（isSpendable，专用分区不能绕道）。不可交易的实物照样能被人拿走，拿到手后仍不能交易转让。人在不在那里由调用方（stow 写者）核。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {{legs: unknown[], reason: string, refs?: Record<string, unknown>}} entry @param {unknown} tx
 */
export function postPickup(engine, state, entry, tx) {
  const listed = Object(entry).legs;
  const legs = (Array.isArray(listed) ? listed : []).map((l) => Object(l));
  const outs = legs.filter((l) => (qtyOf(l.delta) ?? 0n) < 0n);
  const ins = legs.filter((l) => (qtyOf(l.delta) ?? 0n) > 0n);
  const refused = (/** @type {string} */ why) => new KernelError('E-EFF-PARAM', {}, `postPickup: ${why}`);
  if (!(outs.length === 1 && ins.length === 1 && legs.length === 2)) throw refused('want exactly one outbound and one inbound account leg');
  const [out] = outs;
  const [into] = ins;
  const from = parseAccount(engine, out.account);
  if (qtyOf(out.delta) !== -(qtyOf(into.delta) ?? 0n) || parseAccount(engine, into.account).resource !== from.resource) throw refused('legs must move the same quantity of one resource');
  if (physicalItemOf(engine, from.resource) === null) throw refused(`${from.resource} is not a physical thing`);
  if (!isSpendable(engine, from.purpose)) throw refused(`${out.account} is set aside (${from.purpose})`);
  if (lotSpot(engine, state, out.account) === null || Object(into.lot).spot !== null) throw refused('want a put-down lot out and the spot cleared');
  writePost(engine, state, entry, false, tx);
}

/**
 * post 与 postMaterialized 的共同主体。checkTransfer 为假时不核转让性，只有 postMaterialized、postPickup 与终止时留在残骸上的分流可传假。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {{legs: unknown[], reason: string, refs?: Record<string, unknown>}} entry @param {boolean} checkTransfer @param {unknown} tx
 */
function writePost(engine, state, entry, checkTransfer, tx) {
  const { P } = engine;
  const e = Object(entry);
  if (!Array.isArray(e.legs) || e.legs.length === 0) throw new KernelError('E-EFF-PARAM', {}, 'post: legs must be a non-empty array');
  vocabEntry(engine, FAM.verb, e.reason);
  const refs = e.refs === undefined ? {} : e.refs;
  if (!isObj(refs)) throw new KernelError('E-EFF-PARAM', {}, 'post: refs must be a plain object');
  const { accounts, flows, payload } = normalizeLegs(engine, state, e.legs);
  /** @type {Map<string, {l: bigint, f: bigint, holders: Set<string>}>} */
  const byResource = new Map();
  const tally = (/** @type {string} */ r) => {
    const had = byResource.get(r);
    if (had !== undefined) return had;
    /** @type {{l: bigint, f: bigint, holders: Set<string>}} */
    const fresh = { l: 0n, f: 0n, holders: new Set() };
    byResource.set(r, fresh);
    return fresh;
  };
  for (const leg of accounts) { const t = tally(leg.account.resource); t.l += leg.delta; t.holders.add(leg.account.holder); }
  for (const leg of flows) tally(leg.resource).f += BigInt(leg.sign) * leg.qty;
  for (const [resource, t] of byResource) {
    if (t.l !== t.f) throw new KernelError('E-LEDGER-UNBALANCED', {}, `post: ${resource} accounts net ${t.l} but sources minus sinks ${t.f}`);
  }
  const day = worldDay(engine, state);
  for (const leg of flows) {
    const ent = vocabEntry(engine, leg.family, leg.code);
    const pair = ent[ENTRY.pairedWith];
    if (pair !== null && pair !== undefined && !flows.some((o) => o.code === pair)) throw new KernelError('E-LEDGER-PAIR-MISSING', {}, `post: ${leg.code} needs ${pair} in the same post`);
    if (ent[ENTRY.budgetMode] === CAPPED) checkCapped(engine, leg.resource, leg.code, day);
  }
  for (const [resource, t] of byResource) {
    if (!checkTransfer || t.holders.size <= 1) continue;
    requireTradable(engine, resource);
  }
  /** @type {Map<string, HolderBook>} */
  const books = new Map();
  /** @type {Map<string, HolderOutflow>} */
  const outflows = new Map();
  for (const leg of accounts) {
    const a = leg.account;
    const book = books.get(a.holder) || books.set(a.holder, clone(holderAccounts(engine, state, a.holder))).get(a.holder);
    const cell = Object(Object(book)[a.purpose])[a.resource];
    const next = readQty(cell[a.key], leg.text) + leg.delta;
    if (next < 0n) throw new KernelError('E-LEDGER-NEGATIVE', {}, `post: account ${leg.text} would go negative`);
    cell[a.key] = String(next);
    if (leg.delta < 0n && vocabEntry(engine, FAM.purpose, a.purpose)[ENTRY.trackOutflow] === true) {
      const cur = readPath(state, P.outflowTotals(a.holder));
      const out = outflows.get(a.holder) || outflows.set(a.holder, clone(isObj(cur) ? cur : {})).get(a.holder);
      const byRes = { ...Object(Object(out)[a.purpose]) };
      const byKey = { ...Object(byRes[a.resource]) };
      byKey[a.key] = { cumulative: String(cumulativeOf(Object(byKey[a.key]).cumulative, leg.text) - leg.delta) };
      byRes[a.resource] = byKey;
      Object(out)[a.purpose] = byRes;
    }
  }
  const lots = settleLots(engine, state, accounts);
  for (const holder of [...books.keys()].sort(cmp)) writePath(state, P.accounts(holder), books.get(holder), tx);
  // 内容没变就不写：免得只动余额的一笔也让按批次属性建的索引（placedLotsOf）作废。
  for (const holder of [...lots.keys()].sort(cmp)) {
    const path = P.stockLots(holder);
    const had = readPath(state, path);
    if (had === undefined || canonical(had) !== canonical(lots.get(holder))) writePath(state, path, lots.get(holder), tx);
  }
  for (const holder of [...outflows.keys()].sort(cmp)) writePath(state, P.outflowTotals(holder), outflows.get(holder), tx);
  if (flows.length > 0) {
    const cur = readPath(state, P.ledgerTotals());
    // 只换动到的那几格（下面逐层另起新对象），没动的沿用原来的，不整份复制。
    /** @type {Record<string, Record<string, unknown>>} */
    const totals = { ...(isObj(cur) ? cur : {}) };
    for (const leg of flows) {
      const byCode = totals[leg.resource] = { ...Object(totals[leg.resource]) };
      const c = Object(byCode[leg.code]);
      const used = Array.isArray(c.usedByDay) ? [...c.usedByDay] : [];
      const last = used.length > 0 ? Object(used[used.length - 1]) : undefined;
      if (last !== undefined && last.day > day) throw new KernelError('E-LEDGER-USEDBYDAY-ORDER', {}, `post: ${leg.resource} ${leg.code} usedByDay already has day ${last.day} after ${day}`);
      if (last !== undefined && last.day === day) used[used.length - 1] = { day, used: String(readQty(last.used, leg.code) + leg.qty) };
      else used.push({ day, used: String(leg.qty) });
      byCode[leg.code] = { cumulative: String(cumulativeOf(c.cumulative, leg.code) + leg.qty), usedByDay: used };
    }
    writePath(state, P.ledgerTotals(), totals, tx);
  }
  txEmit(tx, { verb: e.reason, payload: { legs: payload, refs: clone(refs) }, targets: [...new Set(accounts.map((l) => l.account.holder))].sort(cmp) });
}

/**
 * 用途分区可不可以由持有人自己支配（purpose 族条目 spendable 为真，卷六 §2.2）。存放写者与菜单的 ownAccount 候选同用这一处。
 * @param {LedgerEngine} engine @param {string} purpose @returns {boolean}
 */
export function isSpendable(engine, purpose) {
  return vocabEntry(engine, FAM.purpose, purpose)[ENTRY.spendable] === true;
}

/**
 * 这个账户是不是散货批次：账户键是账本自己发的批次键（newLotKey：rules.economyLedger.account.lotPrefix + 序号）。
 * 别的键都是开户方点名的身份键——逐件实例（instanceLotPrefix + 实例 id）、重塑中个体的凝质批次、未物化储备的份额等，键即身份：一键一户，不并堆，也不往里并别的货。
 * 不变量二与唯一入账点只管散货批次。只按账户键的文法判，不认资源、用途、持有人代号。
 * @param {LedgerEngine} engine @param {string} account @returns {boolean}
 */
export function isLoose(engine, account) {
  const { lotPrefix } = accountRule(engine);
  const { key } = parseAccount(engine, account);
  return key.startsWith(lotPrefix) && LOT_SERIAL.test(key.slice(lotPrefix.length));
}
/** 批次键里的序号（newLotKey 发的十进制整数）。 */
const LOT_SERIAL = /^(0|[1-9]\d*)$/;

/**
 * 持有人名下同用途、同资源的散货户（isLoose：不是逐件实例等键即身份的批次），分两拨、各按账户串序：有货的（带各自的落点），和空户（余额 0；空户不留落点，货落到哪儿都能用）。只读。
 * 「一种散货现在记在哪几户」全书只在这里数，随身那一户（carriedBulk）与唯一入账点（lotFor）同读它。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} holder @param {string} resource @param {string} purpose
 * @returns {{held: Array<{account: string, spot: Readonly<Spot> | null}>, empty: string[]}}
 */
function looseLots(engine, state, holder, resource, purpose) {
  const all = accountsOf(engine, state, holder).filter((a) => a.resource === resource && a.purpose === purpose && isLoose(engine, a.account));
  return {
    held: all.filter((a) => a.balance > 0n).map((a) => ({ account: a.account, spot: lotSpot(engine, state, a.account) })),
    empty: all.filter((a) => a.balance === 0n).map((a) => a.account),
  };
}

/**
 * 持有人随身的那一户同质散货、货币：同用途、同资源、没有落点、不是单件实例；有货的那一户在前，没有才是空户（各按账户串序）；一户也没有即 undefined。只读。
 * 写账一律问 lotFor；这里只给只读的读者（应单前预判、挂单引用的解析、对账）用，口径与 lotFor 的随身一支相同。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} holder @param {string} resource @param {string} purpose @returns {string | undefined}
 */
export function carriedBulk(engine, state, holder, resource, purpose) {
  const { held, empty } = looseLots(engine, state, holder, resource, purpose);
  return held.find((a) => a.spot === null)?.account ?? empty[0];
}

/**
 * 持有人此刻拿得出手的账户（付款、交货的挑户全书只此一处）：名下可支配、随身（没有落点）、有余额、合 fits 的，余额多的在前、平手按账户串；一户也没有即空表。只读。
 * 当面交割只交随身的货（trade.mjs#requireHandOver）：玩家应单时付款账户的读数（offers.mjs#payingAccount）、居民出价的钱与应单、议价时交的货（trade-mind.mjs）、
 * 家里人有没有钱（surplus.mjs）同调这一处，不各写一遍。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} holder @param {(a: Readonly<{account: string, purpose: string, resource: string, key: string, balance: bigint}>) => boolean} [fits]
 * @returns {Array<{account: string, resource: string, balance: bigint}>}
 */
export function inHand(engine, state, holder, fits = () => true) {
  return accountsOf(engine, state, holder)
    .filter((a) => a.balance > 0n && isSpendable(engine, a.purpose) && lotSpot(engine, state, a.account) === null && fits(a))
    .map((a) => ({ account: a.account, resource: a.resource, balance: a.balance }))
    .sort((a, b) => (a.balance > b.balance ? -1 : a.balance < b.balance ? 1 : cmp(a.account, b.account)));
}

/**
 * 长期引用里的账户串（挂单的出物户、收货户）用时指的是哪一户：键即身份的批次（逐件物等，isLoose 为否）就是它自己；散货只认它的（持有人、资源、用途），
 * 它自己还是随身有货的那一批就还是它，否则 = 那人此刻随身的那一户（carriedBulk），一户也没有才照原串。
 * 合堆、放下再拿起都会换户，引用不因此作废；货全放下了随身没有，照样交不出。只读。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} account @returns {string}
 */
export function carriedNow(engine, state, account) {
  if (!isLoose(engine, account)) return account;
  const a = parseAccount(engine, account);
  const mine = looseLots(engine, state, a.holder, a.resource, a.purpose).held.some((x) => x.account === account && x.spot === null);
  return mine ? account : carriedBulk(engine, state, a.holder, a.resource, a.purpose) ?? account;
}

/**
 * 两个落点是不是同一处（lotFor 认「同落点」的口径）：都随身（null）算同，一个随身一个放下不同；都放下的按所在地点认
 * （zoneAt，与 place/reach.mjs#withinReach、act/catalog.mjs 同口径：同一地点里够得着的就是一堆），两格都不属任何地点时须是同一格。
 * @param {LotEngine} engine @param {LedgerState} state @param {Readonly<Spot> | null} a @param {Readonly<Spot> | null} b @returns {boolean}
 */
function sameStead(engine, state, a, b) {
  if (a === null || b === null) return a === b;
  const za = zoneAt(engine, state, a);
  const zb = zoneAt(engine, state, b);
  return za === null && zb === null ? sameSpot(a, b) : za === zb;
}

/**
 * 唯一入账点（收口二；不变量二：同持有人、同种、同用途、同落点的散货恒为一批）：一批货进到 holder 名下、落在 spot（null 即随身）时，记进哪个账户、落点写什么。
 * 做工产出、取用、成交与要约收货、拿起放下、归户、碎裂洒落、遗物落地、终止分流、开局入账都问这里，别处不再自己挑户、开户。依次：
 * ① 那一处已有同种有货的户：并进去，落点沿用那一堆的（同一地点里货不因并堆挪格；post 的 K-3 落点核对不改）；点名的 into 正是其中之一就是它；
 * ② into（调用方点名的收货户，如转让原语写明的那一户）：没开即照它的键开，开着须是空户；点名的键不是散货批次键（如挂单时手写的收货户键）即不照它开，货照 ③④⑤ 进散货批次；
 * ③ 来货 from 的键：整户挪动（whole）且就在本人同用途名下的，原户改落点；换了主的沿用同键户（没开即开，开着须是空户）——
 *    只限散货批次键：从别人名下键即身份的批次（如重塑中个体的凝质批次）里拿出来的货，到手就是普通散货，不带着那个身份键；
 * ④ 现成的空户；⑤ 新开一个批次。
 * 键即身份的批次不并：逐件实例（一件一户）与不可支配分区里按键记的份额，照 from 的键原样记（没开即开）；别的身份键批次由开户方自己按键开、按键记（不问这里），
 * 这里数「那一处已有的堆」「现成的空户」时一律不算它们（looseLots）。成本合并照 mergeAttrs（任一方未知即未知）。
 * @param {LotEngine} engine @param {LedgerState} state @param {Landing} q @param {unknown} tx @returns {{account: string, spot: Readonly<Spot> | null}}
 */
export function lotFor(engine, state, q, tx) {
  const { holder, resource, purpose, spot } = q;
  const from = q.from === undefined ? undefined : parseAccount(engine, q.from);
  /** 同键户：没开即开；开着的由 usable 定用不用。 @param {string} key @param {(text: string) => boolean} usable @returns {string | undefined} */
  const keyed = (key, usable) => {
    /** @type {Account} */
    const a = { holder, purpose, resource, key };
    const text = accountText(engine, a);
    if (balanceOf(engine, state, a) === undefined) return openAccount(engine, state, holder, { kind: resource, key }, purpose, tx);
    return usable(text) ? text : undefined;
  };
  if (from !== undefined && (isPiece(engine, String(q.from)) || !isSpendable(engine, purpose))) return { account: String(keyed(from.key, () => true)), spot };
  if (!isSpendable(engine, purpose)) throw new KernelError('E-EFF-PARAM', {}, `lotFor: ${purpose} is set aside, its lots keep their own keys (give from)`);
  const { held, empty } = looseLots(engine, state, holder, resource, purpose);
  const here = held.filter((a) => sameStead(engine, state, a.spot, spot));
  const there = here.find((a) => a.account === q.into) ?? here[0];
  if (there !== undefined) return { account: there.account, spot: there.spot };
  const idle = (/** @type {string} */ text) => empty.includes(text);
  const named = q.into === undefined ? undefined : parseAccount(engine, q.into);
  if (named !== undefined && (named.holder !== holder || named.resource !== resource || named.purpose !== purpose || isPiece(engine, String(q.into)))) {
    throw new KernelError('E-EFF-PARAM', {}, `lotFor: ${q.into} is not a loose ${resource} lot of ${holder} in ${purpose}`);
  }
  // 沿用键只限散货批次键；本人名下整户挪动的仍是原户（键即身份的批次自己挪，身份不变）。
  const carries = from !== undefined && (isLoose(engine, String(q.from)) || from.holder === holder);
  const account = (named === undefined || !isLoose(engine, String(q.into)) ? undefined : keyed(named.key, idle))
    ?? (from === undefined || !carries ? undefined : keyed(from.key, (text) => idle(text) || (q.whole === true && text === q.from)))
    ?? empty[0]
    ?? openAccount(engine, state, holder, { kind: resource }, purpose, tx);
  return { account, spot };
}

/**
 * 整批货换到去向 landing 的入账腿批次写法：落点与原批次相同就只写 splitFrom（批次属性原样随货走，不凭空建记录），不同才点名落点（并进那一处已有的堆，或落到新的一格）。
 * @param {string} key 原批次键 @param {Readonly<Spot> | null} was 原批次落点 @param {{spot: Readonly<Spot> | null}} landing @returns {Record<string, unknown>}
 */
const carriedOver = (key, was, landing) => (sameSpot(was, landing.spot) ? { [LOT.splitFrom]: key } : { [LOT.splitFrom]: key, [LOT.spot]: landing.spot });

/**
 * 跨批取货：按给定次序从各批里取，取够 qty 件为止，返回各批取几件（合计不够就取到取完，够不够由调用方比合计）。只读。
 * 做工取料（item/craft.mjs）与吃喝（status/ingest.mjs）同用这一处，不各写一遍扣法。
 * @param {ReadonlyArray<{account: string, balance: bigint}>} lots @param {bigint} qty @returns {Array<{account: string, qty: bigint}>}
 */
export function drawAcross(lots, qty) {
  /** @type {Array<{account: string, qty: bigint}>} */
  const out = [];
  let left = qty;
  for (const a of lots) {
    if (left <= 0n) break;
    const take = minQty(a.balance, left);
    if (take <= 0n) continue;
    out.push({ account: a.account, qty: take });
    left -= take;
  }
  return out;
}

/**
 * kernelApi lotSpot（卷三乙 §2.3 :285 落点；ALIVE-1 PR-B0）：账户串所指批次落在哪一格（struct:pos）；批次没有落点（随身或在容器里）或没有属性记录为 null。只读。
 * 全书「这批货是不是放在某处」只读这一个入口（负重、容器统计、转账拒绝、存取原语都经它）。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} accountKey @returns {Readonly<Spot> | null}
 */
export function lotSpot(engine, state, accountKey) {
  const v = Object(lotAttrsOf(engine, state, parseAccount(engine, accountKey)))[LOT.spot];
  return isObj(v) ? Object.freeze({ ...v }) : null;
}

/**
 * 一个持有人名下放在某处的批次（落点有值）：[{account 账户串, spot}]，按账户串升序；没有批次属性记录即空（ALIVE-1 同处可取的索引用）。
 * 只随这个持有人的批次属性变，按持有人各缓存一份：按处索引（place/reach.mjs#lotsAt）只重拼货变了的那个持有人，不用重拼别人的。只读。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} holder @returns {ReadonlyArray<Readonly<{account: string, spot: Readonly<Spot>}>>}
 */
export function placedLotsOf(engine, state, holder) {
  const path = engine.P.stockLots(holder);
  return stateMemo(state, engine, [PLACED_MEMO, holder], () => {
    /** @type {Array<Readonly<{account: string, spot: Readonly<Spot>}>>} */
    const out = [];
    for (const [purpose, byRes] of Object.entries(Object(readPath(state, path)))) {
      for (const [resource, byKey] of Object.entries(Object(byRes))) {
        for (const [key, attrs] of Object.entries(Object(byKey))) {
          const spot = Object(attrs)[LOT.spot];
          if (isObj(spot)) out.push(Object.freeze({ account: accountText(engine, { holder, purpose, resource, key }), spot: Object.freeze({ ...spot }) }));
        }
      }
    }
    return Object.freeze(out.sort((a, b) => cmp(a.account, b.account)));
  }, [[path.segs[0], holder]]);
}
const PLACED_MEMO = 'rules/economy/ledger.mjs#placedLotsOf';

/**
 * kernelApi transfer（卷六 :290，post 的两腿简写）：from 减 qty、to 加 qty，两账户须是同一资源种类 resource。
 * 落点有值的批次（放在某处的货，lotSpot）一律不经本入口转手（防隔空取物；落点的改动只经 post 的 {splitFrom, spot}），两端任一有落点即 E-ACT-PRECONDITION。
 * 转出账户的用途分区须可支配（isSpendable；未物化储备、托管、存量储备等专用分区谁都不能经转让挪走），否则 E-LEDGER-TRANSFER-RESTRICTED。
 * 这些分区的钱物只经各自的专用入口动（物化兑现 postMaterialized、取用 post 等），不经本入口。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {{from: string, to: string, resource: string, qty: unknown, reason: string}} t @param {unknown} tx
 */
export function transfer(engine, state, t, tx) {
  const from = parseAccount(engine, t.from);
  const to = parseAccount(engine, t.to);
  if (from.resource !== t.resource || to.resource !== t.resource) throw new KernelError('E-EFF-PARAM', {}, `transfer: ${t.from} and ${t.to} must both hold ${t.resource}`);
  const qty = qtyOf(t.qty);
  if (qty === null || qty <= 0n) throw new KernelError('E-EFF-PARAM', {}, 'transfer: qty must be a positive integer');
  requireSpendable(engine, from, t.from);
  for (const end of [t.from, t.to]) {
    if (lotSpot(engine, state, end) !== null) throw new KernelError('E-ACT-PRECONDITION', {}, `transfer: ${end} is put down somewhere, it cannot be handed over from here`);
  }
  post(engine, state, { legs: [{ account: t.from, delta: -qty }, { account: t.to, delta: qty }], reason: t.reason }, tx);
}

/** 转出账户的用途分区不可支配即 E-LEDGER-TRANSFER-RESTRICTED（transfer 与原语写者同用这一处）。 @param {LedgerEngine} engine @param {Account} from @param {string} text */
function requireSpendable(engine, from, text) {
  if (!isSpendable(engine, from.purpose)) throw new KernelError('E-LEDGER-TRANSFER-RESTRICTED', {}, `transfer: ${text} is set aside (${from.purpose}), no one can hand it over`);
}

/**
 * 玩家提案里的转让能动哪个账户：转出账户须可支配（requireSpendable），且其持有人是玩家此刻控制的实体（controlledByPlayer，玩家席位边），
 * 否则 E-ACT-PRECONDITION（与存放写者「不是自己的账户」同码）。地点储备、组织公库、他人私户的持有人都不是玩家控制的实体，一律不能从这里转出。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {Account} from @param {string} text
 */
function requireCommandable(engine, state, from, text) {
  requireSpendable(engine, from, text);
  if (!controlledByPlayer(engine, state, from.holder)) throw new KernelError('E-ACT-PRECONDITION', {}, `transfer: ${text} belongs to ${from.holder}, who is not under the player's control`);
}

/** 这个账户是不是单件实例批次（账户键带 instanceLotPrefix）：里面只有那一件，不能再往里收货。 @param {LedgerEngine} engine @param {string} account @returns {boolean} */
export const isPiece = (engine, account) => parseAccount(engine, account).key.startsWith(String(Object(ruleValue(engine.docData, LEDGER, 'account')).instanceLotPrefix));

/**
 * 账户对应的物品行 id（存放、吃喝、移交与菜单候选筛选 account.physical 同用这一处）；账户的资源不是实物（资源条目没有 outfit.resourceItemField，如份额、债权）即 null。
 * @param {LedgerEngine} engine @param {string} resource @returns {string | null}
 */
export function physicalItemOf(engine, resource) {
  return worldMemo(engine.docData, [PHYSICAL_MEMO, resource], () => itemOfResource(engine, resource));
}

const PHYSICAL_MEMO = 'rules/economy/ledger.mjs#physicalItemOf';

/**
 * 交换媒介：实物且资源种类行 unitOfAccount 为 true（world/rules/tables/economy/resources.json）。不认任何资源或物品代号。trade-mind、知情观察（social/observer.mjs）与家户自述（surplus.mjs）同一处判。
 * 阶段性简化（总纲 1.3.3，李白 12-04 批）：原因是以物易物与地方结算媒介的涌现系统还没建；现在静态认 unitOfAccount。
 * 前置依赖：以物易物与结算媒介涌现系统；退场里程碑：该系统建成后改读自然涌现出的货币，本字段退为初始史实锚点或删除。
 * @param {LedgerEngine} engine @param {string} resource @returns {boolean}
 */
export function isMedium(engine, resource) {
  return physicalItemOf(engine, resource) !== null && resourceRow(engine, resource).unitOfAccount === true;
}

/** physicalItemOf 的取值（不缓存）。 @param {LedgerEngine} engine @param {string} resource @returns {string | null} */
function itemOfResource(engine, resource) {
  const item = vocabEntry(engine, FAM.resource, resource)[String(Object(ruleValue(engine.docData, 'social', 'outfit')).resourceItemField)];
  return typeof item === 'string' ? item : null;
}

/**
 * 移交实物要两人在同一地点，当面交到手里（ALIVE-1，李白 12-01 批 Q4）。不是实物的照旧；有一方没有位置即不知道在不在一处，按 E-ACT-PRECONDITION 拒，不默认放行；
 * 记着的地点相同、其中一方却正步行在途的（人已经走开了）同样拒。
 * @param {LedgerEngine & import('../place/zone.mjs').ZoneEngine} engine @param {LedgerState} state @param {string} from @param {string} to
 */
function checkTogether(engine, state, from, to) {
  const a = parseAccount(engine, from);
  const b = parseAccount(engine, to);
  if (a.holder === b.holder || physicalItemOf(engine, a.resource) === null) return;
  const here = placeOf(engine, state, a.holder);
  if (here === null || here !== placeOf(engine, state, b.holder)) throw new KernelError('E-ACT-PRECONDITION', {}, `transfer: ${a.holder} and ${b.holder} are not known to be in the same place`);
  // 步行在途的人位置还记在出发处，实物不能与他隔空交割（travel/on-road.mjs#walking，与成交 trade.mjs#bilateralTrade、应单预核同一处判；李白 12-14 收口六裁定）。
  const away = [a.holder, b.holder].find((id) => walking(engine, state, id));
  if (away !== undefined) throw new KernelError('E-ACT-PRECONDITION', {}, `transfer: ${away} is on the road, goods cannot change hands`);
}

/**
 * transfer 原语的写者（卷九 :629；草案 §3 R0，经 state-owners systems.ledger.primitiveWriter 登记、内核 resolve 回落调用）：
 * 解析期核账户串与转出权（requireCommandable），事由取 rules.economyLedger.primitiveReason；写入阶段再核一遍转出权（同一提案前面的效果可能已改了状态）后调 transfer，
 * 账目成立后再核两人在不在一处（实物须当面交，不在即抛，整笔撤回）。规则层内部的划拨（开局入账、物化兑现、取用、存放）不经本写者，直接调 post / postMaterialized。
 * 点名的收货户经唯一入账点归一（namedLanding）：散货并进对方随身那一批；底层 transfer 不变。
 * @param {LotEngine} engine @param {LedgerState} state @param {{from: string, to: string, qty: unknown}} effect
 */
export function transferWriter(engine, state, effect) {
  const from = parseAccount(engine, effect.from);
  parseAccount(engine, effect.to);
  requireCommandable(engine, state, from, effect.from);
  const reason = String(ruleValue(engine.docData, LEDGER, RULE.primitiveReason));
  return {
    write: (/** @type {unknown} */ tx) => {
      requireCommandable(engine, state, from, effect.from);
      transfer(engine, state, { from: effect.from, to: namedLanding(engine, state, effect.to, tx), resource: from.resource, qty: effect.qty, reason }, tx);
      checkTogether(engine, state, effect.from, effect.to);
    },
  };
}

/**
 * 转让原语点名的收货户落到哪一户：散货、点名的是对方已开着的随身可支配户时，问 lotFor（对方随身已有同种有货的批次就并进去，没有才用点名的那一户）；
 * 键即身份的批次（逐件物等，isLoose 为否）、专用分区、没开户或放下了的照原串交给 transfer 去核、去拒。
 * @param {LotEngine} engine @param {LedgerState} state @param {string} text @param {unknown} tx @returns {string}
 */
function namedLanding(engine, state, text, tx) {
  const to = parseAccount(engine, text);
  if (!isLoose(engine, text) || !isSpendable(engine, to.purpose) || balanceOf(engine, state, to) === undefined || lotSpot(engine, state, text) !== null) return text;
  return lotFor(engine, state, { holder: to.holder, resource: to.resource, purpose: to.purpose, spot: null, into: text }, tx).account;
}

/** transfer 原语写者的登记项（systems.ledger.primitiveWriter；economy 域 manifest 收齐）。 */
export const TRANSFER_WRITER = registerPrimitiveWriter('rules/economy/ledger.mjs#transferWriter', transferWriter);

// ---- 存量取用（ALIVE-1 PR-A 接口稿 §3；李白裁定 F4）：水源（存量单元名下的存量资源，单位立方米）与产物（取用者名下的物品资源，单位件）是两种资源，
// 一次取用在同一笔 post 里：产物入账（记取水来源）、满一整单位才扣水源并记取水去处；不足一整单位的部分记在 stockRemainders，已扣的整单位由 post 记入 outflowTotals。
// 换算比 D = 每个存量单位的材料质量（密度 × 单位换算）÷ 一件产物的质量，须是正整数（加载期核，ledger-check.mjs）。来源、去处、分区、字段名都在 rules.economyLedger.stockTake，不写代号。
// 水源账户在储备分区（stockOpening.purpose，trackOutflow 真）：扣水经 post 自动记入 outflowTotals，就是每处水源的取水累计，不另存一份；stockRemainders 是“分母为 D 的余数”（卷二 §3.3 第 5 条）。
// 一种存量资源只对应一种产物（否则 outflowTotals 分不清扣的是哪种产物的账）；一种产物可对应多种存量资源，D 须相同。
const TAKE = 'stockTake';
const TAKE_MEMO = Object.freeze({ ratio: 'rules/economy/ledger.mjs#stockTakeRatio', pairs: 'rules/economy/ledger.mjs#takePairs', all: 'rules/economy/ledger.mjs#allPairs', piece: 'rules/economy/ledger.mjs#stockTakePiece' });
const STOCK_OPENING = 'stockOpening';
const KIND = Object.freeze({ item: 'item', material: 'material' });
const MATTER_FAMILY = 'matter';
const TAKE_DIM = Object.freeze({ density: 'density', mass: 'massKg', composition: 'material' });
const COMPOSITION = Object.freeze({ ref: 'materialRef', share: 'share' });
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** rules.economyLedger.stockTake 加上存量资源条目指向材料的字段名与水源所在的储备分区（都取自 stockOpening，与开局入账同一处）。 @param {LedgerEngine} engine @returns {{source: string, sink: string, purpose: string, reason: string, productField: string, phase: string, spillSink: string, stockField: string, reserve: string}} */
export function stockTakeRule(engine) {
  const v = Object(ruleValue(engine.docData, LEDGER, TAKE));
  const o = Object(ruleValue(engine.docData, LEDGER, STOCK_OPENING));
  return { source: String(v.source), sink: String(v.sink), purpose: String(v.purpose), reason: String(v.reason), productField: String(v.productField), phase: String(v.phase), spillSink: String(v.spillSink), stockField: String(o.resourceField), reserve: String(o.purpose) };
}

/** 某 kind 的一行（读维度表原行，不读 state：换算比只取静态材料与物品行，加载期与运行期同一读法）。没有即 E-DIM-REF-MISSING。 @param {LedgerEngine} engine @param {string} kind @param {string} id @returns {Row} */
function staticRow(engine, kind, id) {
  const rows = Object(tableOf(engine, kind).rows);
  if (!Object.hasOwn(rows, id)) throw new KernelError('E-DIM-REF-MISSING', {}, `${kind} ${JSON.stringify(id)}: no row`);
  return Object(rows[id]);
}

/** 存量资源条目写明的物态条目（matter 族代号）；没写的按 rules.economyLedger.stockTake.phase（液体）。 @param {LedgerEngine} engine @param {string} stockResource @returns {string | null} */
const matterOf = (engine, stockResource) => {
  const code = vocabEntry(engine, FAM.resource, stockResource)[MATTER_FAMILY];
  return typeof code === 'string' ? code : null;
};

/** 取这种存量时材料密度看哪个物态（材料表头 density 的字段名即物态代号去掉族前缀，同 rules/body/edible.mjs）。 @param {LedgerEngine} engine @param {string} stockResource @returns {string} */
function phaseOf(engine, stockResource) {
  const code = matterOf(engine, stockResource);
  return code === null ? stockTakeRule(engine).phase : code.slice(String(Object(Object(Object(engine.vocab).families)[MATTER_FAMILY]).prefix).length);
}

/** 这种存量取出来要不要容器装（物态条目 needsContainer；没写物态的是液体，要）。 @param {LedgerEngine} engine @param {string} stockResource @returns {boolean} */
function needsContainer(engine, stockResource) {
  const code = matterOf(engine, stockResource);
  return code === null || vocabEntry(engine, MATTER_FAMILY, code).needsContainer !== false;
}

/**
 * 存量资源与产物资源是否一对可取用的配对：存量资源条目 stockField 指向材料 M、去处含 stockTake.sink；产物资源条目 productField 指向物品、来源含 stockTake.source，
 * 且该物品的组成恰是单一材料 M（份额 1）。从登记数据推出，不认任何资源、物品或材料代号。
 * @param {LedgerEngine} engine @param {string} stockResource @param {string} product @returns {boolean}
 */
function isTakePair(engine, stockResource, product) {
  const rule = stockTakeRule(engine);
  const material = vocabEntry(engine, FAM.resource, stockResource)[rule.stockField];
  const item = vocabEntry(engine, FAM.resource, product)[rule.productField];
  if (typeof material !== 'string' || typeof item !== 'string') return false;
  if (!codesOf(resourceRow(engine, stockResource), 'sinks').includes(rule.sink) || !codesOf(resourceRow(engine, product), 'sources').includes(rule.source)) return false;
  const parts = staticRow(engine, KIND.item, item)[TAKE_DIM.composition];
  return Array.isArray(parts) && parts.length === 1 && Object(parts[0])[COMPOSITION.ref] === material && Object(parts[0])[COMPOSITION.share] === 1;
}

/**
 * 换算比 D（每个存量单位折成多少件产物）：材料密度（rules 指定物态）× 单位换算 × 一个存量单位的体积 ÷ 一件产物的质量，全程 BigInt 有理数（det-math 定点，单位经 unitSi），
 * 必须是正整数，不整除或非正即 E-DIM-DOMAIN-RANGE；不是一对可取用的配对即 E-EFF-PARAM。
 * @param {LedgerEngine} engine @param {string} stockResource @param {string} product @returns {number}
 */
export function stockTakeRatio(engine, stockResource, product) {
  return worldMemo(engine.docData, [TAKE_MEMO.ratio, stockResource, product], () => takeRatioOf(engine, stockResource, product));
}

/** stockTakeRatio 的取值（不缓存）。 @param {LedgerEngine} engine @param {string} stockResource @param {string} product @returns {number} */
function takeRatioOf(engine, stockResource, product) {
  if (!isTakePair(engine, stockResource, product)) throw new KernelError('E-EFF-PARAM', {}, `${stockResource} -> ${product}: not a registered take pair`);
  const rule = stockTakeRule(engine);
  const material = String(vocabEntry(engine, FAM.resource, stockResource)[rule.stockField]);
  const item = String(vocabEntry(engine, FAM.resource, product)[rule.productField]);
  const rho = Object(staticRow(engine, KIND.material, material)[TAKE_DIM.density])[phaseOf(engine, stockResource)];
  const mass = staticRow(engine, KIND.item, item)[TAKE_DIM.mass];
  if (typeof rho !== 'number' || typeof mass !== 'number') throw new KernelError('E-DIM-REF-MISSING', {}, `${stockResource} -> ${product}: ${material}.${TAKE_DIM.density}.${phaseOf(engine, stockResource)} and ${item}.${TAKE_DIM.mass} must be numbers`);
  const doc = engine.docData;
  const [rn, rd] = fixedRatio(rho);
  const [mn, md] = fixedRatio(mass);
  const [un, ud] = unitSi(doc, Object(Object(headerOf(engine, KIND.material, TAKE_DIM.density).fields)[phaseOf(engine, stockResource)]).unit);
  const [vn, vd] = unitSi(doc, resourceRow(engine, stockResource).unit);
  const [kn, kd] = unitSi(doc, headerOf(engine, KIND.item, TAKE_DIM.mass).unit);
  const num = rn * un * vn * md * kd;
  const den = rd * ud * vd * mn * kn;
  if (den <= 0n || num <= 0n || num % den !== 0n || num / den > MAX_SAFE) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `${stockResource} -> ${product}: pieces per stock unit must be a positive integer, got ${num}/${den}`);
  return Number(num / den);
}

/**
 * 全部可取用配对的换算表：产物资源 → {ratio, stocks}。凡来源含 stockTake.source 的产物资源须至少配一种存量资源、凡去处含 stockTake.sink 的存量资源须至少配一种产物，
 * 同一产物配多种存量资源时换算比须相等（否则累计无法按产物核对）；各配对换算比同 stockTakeRatio（须正整数）。不合即抛（E-DIM-STRUCT-FIELD 或 stockTakeRatio 的码）。
 * @param {LedgerEngine} engine @returns {ReadonlyMap<string, Readonly<{ratio: number, stocks: readonly string[]}>>}
 */
export function stockTakeTable(engine) {
  const rule = stockTakeRule(engine);
  const ids = Object.keys(Object(Object(Object(engine.vocab).families)[FAM.resource]).entries).sort(cmp);
  const hasCode = (/** @type {string} */ id, /** @type {string} */ field, /** @type {string} */ code) => codesOf(resourceRow(engine, id), field).includes(code);
  const products = ids.filter((id) => hasCode(id, 'sources', rule.source));
  const stocks = ids.filter((id) => hasCode(id, 'sinks', rule.sink));
  /** @type {Map<string, {ratio: number, stocks: string[]}>} */
  const out = new Map();
  for (const product of products) {
    const partners = stocks.filter((s) => isTakePair(engine, s, product));
    if (partners.length === 0) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${product}: sources include ${rule.source} but no stock resource pairs with it`);
    const ratios = partners.map((s) => stockTakeRatio(engine, s, product));
    if (ratios.some((r) => r !== ratios[0])) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${product}: stock resources ${partners.join(', ')} give different take ratios ${ratios.join(', ')}`);
    out.set(product, { ratio: ratios[0], stocks: partners });
  }
  for (const stock of stocks) {
    const n = [...out.values()].filter((v) => v.stocks.includes(stock)).length;
    if (n === 0) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${stock}: sinks include ${rule.sink} but no product resource pairs with it`);
    if (n > 1) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${stock}: pairs with ${n} product resources, outflowTotals could not tell which product a withdrawal belongs to`);
  }
  return out;
}

/** 存量单元名下储备分区里某资源恰一个账户的账户串（没有即 E-DIM-REF-MISSING，多于一个即 E-EFF-PARAM：取用不替人挑账户）。 @param {LedgerEngine} engine @param {LedgerState} state @param {string} holder @param {string} resource @returns {string} */
function soleAccount(engine, state, holder, resource) {
  const { reserve } = stockTakeRule(engine);
  const hits = accountsOf(engine, state, holder).filter((a) => a.resource === resource && a.purpose === reserve);
  if (hits.length === 0) throw new KernelError('E-DIM-REF-MISSING', {}, `${holder}: no ${resource} account in ${reserve}`);
  if (hits.length > 1) throw new KernelError('E-EFF-PARAM', {}, `${holder}: ${hits.length} ${resource} accounts in ${reserve}, take needs exactly one`);
  return hits[0].account;
}

/**
 * 存量单元某水源资源的取水累计（整存量单位）：储备分区下该资源各批次键的 outflowTotals 累计之和。账本里唯一的一份扣水累计（post 对 trackOutflow 分区的减量腿自动记），取用与守恒核对共读这里。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} unit @param {string} resource @returns {bigint}
 */
export function stockWithdrawnOf(engine, state, unit, resource) {
  const { reserve } = stockTakeRule(engine);
  const byKey = Object(Object(Object(readPath(state, engine.P.outflowTotals(unit)))[reserve])[resource]);
  return Object.values(byKey).reduce((/** @type {bigint} */ sum, c) => sum + cumulativeOf(Object(c).cumulative, `outflowTotals.${unit}`), 0n);
}

/**
 * 取用计划（只读；stockTakeAvailable 与 postStockTake 共用这一份计算）：换算比、水源账户、当前余数、可取件数 = 水源余额 × D − 余数（BigInt）。
 * 余额与余数都读本事务里的最新状态（writePath 原地写、可回滚，同一事务里连取两次第二次读到第一次的写入）。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {{unit: string, stockResource: string, product: string}} t
 * @returns {{ratio: number, stockAccount: string, rem: bigint, available: bigint}}
 */
function takePlan(engine, state, t) {
  if (typeof t.unit !== 'string' || t.unit.length === 0) throw new KernelError('E-EFF-PARAM', {}, 'take: unit must be a non-empty string');
  const ratio = stockTakeRatio(engine, t.stockResource, t.product);
  const stockAccount = soleAccount(engine, state, t.unit, t.stockResource);
  const bal = balanceOf(engine, state, parseAccount(engine, stockAccount)) ?? 0n;
  const rem = cumulativeOf(readPath(state, engine.P.stockRemainders(t.unit, t.product)), `stockRemainders.${t.unit}.${t.product}`);
  if (rem < 0n || rem >= BigInt(ratio)) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `stockRemainders.${t.unit}.${t.product}: ${rem} must be in [0, ${ratio})`);
  return { ratio, stockAccount, rem, available: bal * BigInt(ratio) - rem };
}

/**
 * 当前可取件数 = 水源余额 × D − 余数（只读；取用者装得下多少、够不够工时由调用方再取小）。水源账户（存量单元名下该资源恰一户）、资源配对读不到即抛（E-DIM-REF-MISSING、E-EFF-PARAM）。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {{unit: string, stockResource: string, product: string}} t @returns {bigint}
 */
export function stockTakeAvailable(engine, state, t) {
  return takePlan(engine, state, t).available;
}

/**
 * 某材料作取用水源时的配对（取用原语 take 的写者、取用候选筛选共用这一处；从 stockTakeTable 的登记数据推出，不认任何材料、资源代号）：
 * 存量资源条目 stockField（material）指向它的那条资源、配成对的产物资源与物品、换算比 D。该材料不是取用水源即 null。同一材料指向多条存量资源即 E-DIM-STRUCT-FIELD（取用不替人挑资源）。
 * @param {LedgerEngine} engine @param {unknown} material @returns {Readonly<{stockResource: string, product: string, item: string, ratio: number}> | null}
 */
export function takePairOfMaterial(engine, material) {
  const rule = stockTakeRule(engine);
  const hits = allPairs(engine).filter((p) => vocabEntry(engine, FAM.resource, p.stockResource)[rule.stockField] === material);
  if (hits.length > 1) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `material ${JSON.stringify(material)}: ${hits.length} take pairs, want at most one`);
  return hits.length === 0 ? null : Object.freeze(hits[0]);
}

/**
 * 要容器装的取用配对（按产物资源、水源资源码点序）：{stockResource, product, item, ratio}。取用写者算「手里已有的取用产物占多少容器」读它。
 * @param {LedgerEngine} engine @returns {ReadonlyArray<Readonly<{stockResource: string, product: string, item: string, ratio: number}>>}
 */
export function takePairs(engine) {
  return worldMemo(engine.docData, [TAKE_MEMO.pairs], () => Object.freeze(allPairs(engine).filter((p) => needsContainer(engine, p.stockResource))));
}

/**
 * 这种货是不是液体取用的产物（取用配对里存量的物态 = rules.economyLedger.stockTake.phase，即液体）：是即给出存量单位与一个存量单位折几件，不是为 null。
 * 界面把液体按体积显示用它（act/catalog.mjs#measuresOf）；只认取用配对这份登记数据，不认任何资源或物品代号。
 * @param {LedgerEngine} engine @param {string} product @returns {Readonly<{unit: string, ratio: number}> | null}
 */
export function liquidStockOf(engine, product) {
  const pair = allPairs(engine).find((p) => p.product === product && phaseOf(engine, p.stockResource) === stockTakeRule(engine).phase);
  return pair === undefined ? null : Object.freeze({ unit: String(resourceRow(engine, pair.stockResource).unit), ratio: pair.ratio });
}

/** 这种货能不能从散装固体堆直接取到（某条取用配对的产物、且不用容器装）。 @param {LedgerEngine} engine @param {string} product @returns {boolean} */
export const isHeapProduct = (engine, product) => allPairs(engine).some((p) => p.product === product && !needsContainer(engine, p.stockResource));

/** 全部取用配对，含不用容器装的散装固体。 @param {LedgerEngine} engine @returns {ReturnType<typeof listTakePairs>} */
const allPairs = (engine) => worldMemo(engine.docData, [TAKE_MEMO.all], () => listTakePairs(engine));

/** 全部配对的取值（不缓存）。 @param {LedgerEngine} engine @returns {ReadonlyArray<Readonly<{stockResource: string, product: string, item: string, ratio: number}>>} */
function listTakePairs(engine) {
  const rule = stockTakeRule(engine);
  /** @type {Array<Readonly<{stockResource: string, product: string, item: string, ratio: number}>>} */
  const out = [];
  for (const [product, v] of [...stockTakeTableMemo(engine)].sort((a, b) => cmp(a[0], b[0]))) {
    for (const stockResource of v.stocks) out.push(Object.freeze({ stockResource, product, item: String(vocabEntry(engine, FAM.resource, product)[rule.productField]), ratio: v.ratio }));
  }
  return Object.freeze(out);
}

/**
 * 一件取用产物的质量与体积（SI 有理数 [分子, 分母]：千克、立方米）：质量取物品行 massKg，体积 = 质量 ÷ 材料在 stockTake.phase 物态下的密度；单位都经单位表换算。
 * 同 stockTakeRatio 读同一批数据，须是一对可取用的配对（否则 E-EFF-PARAM）。
 * @param {LedgerEngine} engine @param {string} stockResource @param {string} product
 * @returns {Readonly<{massSi: readonly bigint[], volumeSi: readonly bigint[]}>}
 */
export function stockTakePiece(engine, stockResource, product) {
  return worldMemo(engine.docData, [TAKE_MEMO.piece, stockResource, product], () => takePieceOf(engine, stockResource, product));
}

/** stockTakePiece 的取值（不缓存）。 @param {LedgerEngine} engine @param {string} stockResource @param {string} product @returns {ReturnType<typeof stockTakePiece>} */
function takePieceOf(engine, stockResource, product) {
  if (!isTakePair(engine, stockResource, product)) throw new KernelError('E-EFF-PARAM', {}, `${stockResource} -> ${product}: not a registered take pair`);
  const rule = stockTakeRule(engine);
  const material = String(vocabEntry(engine, FAM.resource, stockResource)[rule.stockField]);
  const item = String(vocabEntry(engine, FAM.resource, product)[rule.productField]);
  const rho = Object(staticRow(engine, KIND.material, material)[TAKE_DIM.density])[phaseOf(engine, stockResource)];
  const mass = staticRow(engine, KIND.item, item)[TAKE_DIM.mass];
  if (typeof rho !== 'number' || typeof mass !== 'number') throw new KernelError('E-DIM-REF-MISSING', {}, `${stockResource} -> ${product}: ${material}.${TAKE_DIM.density}.${phaseOf(engine, stockResource)} and ${item}.${TAKE_DIM.mass} must be numbers`);
  const doc = engine.docData;
  const [rn, rd] = fixedRatio(rho);
  const [mn, md] = fixedRatio(mass);
  const [un, ud] = unitSi(doc, Object(Object(headerOf(engine, KIND.material, TAKE_DIM.density).fields)[phaseOf(engine, stockResource)]).unit);
  const [kn, kd] = unitSi(doc, headerOf(engine, KIND.item, TAKE_DIM.mass).unit);
  return Object.freeze({ massSi: [mn * kn, md * kd], volumeSi: [mn * kn * rd * ud, md * kd * rn * un] });
}

/** 可作取用水源的材料代号（升序）：takePairOfMaterial 非空的那些。菜单的存量对象候选筛选（stock.takeable 读数，rules/act/catalog.mjs）读它。 @param {LedgerEngine} engine @returns {readonly string[]} */
export function takeableMaterials(engine) {
  const rule = stockTakeRule(engine);
  const out = new Set();
  for (const v of stockTakeTableMemo(engine).values()) for (const s of v.stocks) out.add(String(vocabEntry(engine, FAM.resource, s)[rule.stockField]));
  return Object.freeze([...out].sort(cmp));
}

// 取用配对表加载后不变，只与世界数据副本有关：按副本记一次（同 registry.mjs#ruleValue 的缓存口径，kernel/memo.mjs）。
const TAKE_TABLE_MEMO = 'rules/economy/ledger.mjs#stockTakeTable';
const TAKE_TABLE_INPUTS = Object.freeze([Object.freeze(['tableDocs'])]);
/** @param {LedgerEngine} engine @returns {ReadonlyMap<string, Readonly<{ratio: number, stocks: readonly string[]}>>} */
function stockTakeTableMemo(engine) {
  return stateMemo(engine.docData, undefined, [TAKE_TABLE_MEMO], () => stockTakeTable(engine), TAKE_TABLE_INPUTS);
}

/**
 * kernelApi postStockTake（接口稿 §3；take 原语写者在写入阶段调，不在解析阶段）：存量单元 unit 储备分区的水源资源 stockResource 被 holder 取走 qty 件 product。
 * qty 须是正安全整数（E-EFF-PARAM）、不得超过 stockTakeAvailable（E-LEDGER-NEGATIVE，什么都不写）。acc = 余数 + qty，whole = ⌊acc ÷ D⌋，新余数 = acc − whole × D；
 * 同一笔 post：holder 随身的那一批同类散货（唯一入账点 lotFor；放下的批次不并）+qty 并记取水来源；whole > 0 时水源账户 −whole 并记取水去处；再写 stockRemainders（余数为 0 也写记录）。扣水累计由 post 记入 outflowTotals。
 * 任一步被拒即抛，须由调用方的事务整笔撤回（不要吞掉错误）。返回 {qty, whole, remainder, account}（account 是产物入账的账户串）。
 * 带 useUp（去处代号）即取出当场用掉（就地饮用）：产物不入账户，同一笔里记取水来源与这个去处，account 为 null；水源一侧照旧。
 * @param {LotEngine} engine @param {LedgerState} state @param {{unit: string, stockResource: string, product: string, qty: unknown, holder: string, reason: string, useUp?: string}} take @param {unknown} tx
 * @returns {{qty: bigint, whole: bigint, remainder: bigint, account: string | null}}
 */
export function postStockTake(engine, state, take, tx) {
  const t = Object(take);
  const qty = qtyOf(t.qty);
  if (qty === null || qty <= 0n) throw new KernelError('E-EFF-PARAM', {}, 'take: qty must be a positive integer');
  if (typeof t.holder !== 'string' || t.holder.length === 0) throw new KernelError('E-EFF-PARAM', {}, 'take: holder must be a non-empty string');
  const plan = takePlan(engine, state, t);
  if (qty > plan.available) throw new KernelError('E-LEDGER-NEGATIVE', {}, `take: ${qty} pieces asked, only ${plan.available} left in ${t.unit} ${t.stockResource}`);
  const rule = stockTakeRule(engine);
  const acc = plan.rem + qty;
  const whole = acc / BigInt(plan.ratio);
  const remainder = acc % BigInt(plan.ratio);
  // 取来的货并进随身那一批（唯一入账点，与做工、成交、拾取同一口径）：分几次取不碎成几户，卖和挂单才凑得齐。
  const account = t.useUp === undefined ? lotFor(engine, state, { holder: t.holder, resource: t.product, purpose: rule.purpose, spot: null }, tx).account : null;
  /** @type {unknown[]} */
  const legs = [{ source: rule.source, resource: t.product, qty }, account === null ? { sink: t.useUp, resource: t.product, qty } : { account, delta: qty }];
  if (whole > 0n) legs.push({ account: plan.stockAccount, delta: -whole }, { sink: rule.sink, resource: t.stockResource, qty: whole });
  post(engine, state, { legs, reason: t.reason, refs: { holder: t.holder, unit: t.unit } }, tx);
  const { P } = engine;
  writePath(state, P.stockRemainders(t.unit, t.product), String(remainder), tx);
  return { qty, whole, remainder, account };
}

/**
 * kernelApi balance（卷六 :354）：账户串所指账户的余额；没开户即 E-DIM-REF-MISSING。只读。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} accountKey @returns {bigint}
 */
export function balance(engine, state, accountKey) {
  const v = balanceOf(engine, state, parseAccount(engine, accountKey));
  if (v === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `balance: account ${accountKey} is not open`);
  return v;
}

/**
 * kernelApi accountsOf（卷六 :354）：持有人名下全部账户，按账户串排序，冻结。只读。按持有人缓存，只随他自己的账户作废。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} holderId
 * @returns {ReadonlyArray<Readonly<{account: string, purpose: string, resource: string, key: string, balance: bigint}>>}
 */
export function accountsOf(engine, state, holderId) {
  return stateMemo(state, engine, [ACCOUNTS_MEMO], () => listAccounts(engine, state, holderId), inputsFor(ACCOUNTS_INPUTS, holderId));
}
const ACCOUNTS_MEMO = 'rules/economy/ledger.mjs#accountsOf';
const ACCOUNTS_INPUTS = Object.freeze([Object.freeze(['accounts', GRAMMAR_TOKENS.wildcard])]);

/** 一个持有人账户的缓存依赖（别的模块按某人的账户缓存派生值时用；账户键只在本模块里点名）。 @param {string} holderId @returns {ReadonlyArray<ReadonlyArray<string>>} */
export const accountInputs = (holderId) => inputsFor(ACCOUNTS_INPUTS, holderId);

/** accountsOf 的取值（不缓存）。 @param {LedgerEngine} engine @param {LedgerState} state @param {string} holderId @returns {ReturnType<typeof accountsOf>} */
function listAccounts(engine, state, holderId) {
  /** @type {Array<Readonly<{account: string, purpose: string, resource: string, key: string, balance: bigint}>>} */
  const out = [];
  const { sep } = accountRule(engine);
  for (const [purpose, byRes] of Object.entries(holderAccounts(engine, state, holderId))) {
    for (const [resource, byKey] of Object.entries(Object(byRes))) {
      for (const [key, v] of Object.entries(Object(byKey))) {
        out.push(Object.freeze({ account: joinAccount(sep, { holder: holderId, purpose, resource, key }), purpose, resource, key, balance: readQty(v, `accounts.${holderId}`) }));
      }
    }
  }
  return Object.freeze(out.sort((a, b) => cmp(a.account, b.account)));
}

/**
 * kernelApi lotCostBasis（卷六 §4.2 规则 5 :421；S2-M1a）：账户串所指批次的 costBasis（整批总成本原值，价值单位的最小记账单位）。没开户即 E-DIM-REF-MISSING；
 * 批次没有属性或属性里没有 costBasis 即未知、缺口 costBasis（不当作零）。单价不存储，由调用方按余额读时现算。只读。
 * @param {LedgerEngine} engine @param {LedgerState} state @param {string} accountKey
 * @returns {Readonly<{known: boolean, value: bigint | null, gaps: readonly string[]}>}
 */
export function lotCostBasis(engine, state, accountKey) {
  const a = parseAccount(engine, accountKey);
  if (balanceOf(engine, state, a) === undefined) throw new KernelError('E-DIM-REF-MISSING', {}, `lotCostBasis: account ${accountKey} is not open`);
  const v = Object(lotAttrsOf(engine, state, a))[LOT_ATTR.costBasis];
  if (v === undefined) return Object.freeze({ known: false, value: null, gaps: Object.freeze([LOT_ATTR.costBasis]) });
  return Object.freeze({ known: true, value: readQty(v, `${accountKey} ${LOT_ATTR.costBasis}`), gaps: Object.freeze([]) });
}

/**
 * 全部账户（守恒核对用，ledger-check.mjs 调）：按登记模式 accounts.* 列出持有人与其余额表。只读。
 * 声明表没登记账本路径（engine.P 无 accounts 成员）即没有任何账户可写（writePath 只认登记路径），返回空。
 * @param {LedgerEngine} engine @param {LedgerState} state @returns {ReadonlyArray<{holder: string, book: HolderBook}>}
 */
export function allHolders(engine, state) {
  if (!Object.hasOwn(engine.P, 'accounts')) return [];
  return matchPaths(engine, state, engine.P.accounts(GRAMMAR_TOKENS.wildcard).pattern, {}).map((m) => ({ holder: m.keys[0], book: Object(m.value) }));
}

/**
 * rules.terminate.unbuilt 里登记为未建的 onTerminate 取值：拒收并写明等哪张卡（同 terminate.mjs 的未建数据门）。
 * @param {LedgerEngine} engine @param {string} what @returns {KernelError}
 */
function terminateNotReady(engine, what) {
  const u = Object(ruleValue(engine.docData, TERMINATE.table, TERMINATE.unbuilt));
  return new KernelError('E-ACT-WRITER-NOT-READY', {}, `${what}: not built yet, wait for ${String(u.card)}`);
}

// 资源种类行 onTerminate 的取值 → 余额去处的持有人（卷二 :556 第 3 步：successor 转给后继，remains 留在残骸上）。
// sink（转入登记的汇）在 rules.terminate.unbuilt 登记为未建；表外取值即 E-DIM-STRUCT-FIELD。
/** @type {Record<string, (engine: LedgerEngine, resource: string, row: Row, info: {mode: string, successorId: string | null}) => string>} */
const BY_ON_TERMINATE = {
  successor: (engine, resource, row, info) => {
    if (info.successorId === null) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `${resource}: mode ${info.mode} has no successor, wait for ${UNBUILT.noSuccessor}`);
    return info.successorId;
  },
  // 留在残骸上（卷二 :556）：只有 wreck 模式有残骸（即后继）；salvageFraction 以外的部分入登记的汇（卷六 :119），汇未建，比例不是 1 即同 sink 拒。
  remains: (engine, resource, row, info) => {
    if (info.mode !== T.code_enum.successor_mode.wreck || info.successorId === null) throw new KernelError('E-ACT-WRITER-NOT-READY', {}, `${resource}: remains needs a wreck, mode ${info.mode}, wait for ${UNBUILT.noSuccessor}`);
    if (row[ROW.salvageFraction] !== 1) throw terminateNotReady(engine, `${resource}: salvageFraction ${JSON.stringify(row[ROW.salvageFraction])} sends the rest to a sink`);
    return info.successorId;
  },
};

/**
 * 终止清理：账户分流（卷二 §2.6 :556 第 3 步、:561 handler(engine, state, {id, cause, mode, successorId}, tx)；state-owners systems.ledgerTerminate.terminationCleanup）。
 * 被终止实体名下每个非零账户，按资源种类行 onTerminate 查 BY_ON_TERMINATE 得去处持有人，转进它名下同用途、同资源种类的账户；记进哪一户由唯一入账点 lotFor 定
 * （后继在那一处已有同种散货即并进去，没有才沿用同资源键；逐件物与专用分区恒同键；没开即开，过 checkHolder）；
 * 入账腿带 splitFrom 同键批次，批次属性（costBasis、落点）随余额同笔转过去（卷六 :421；终止协议自处置键 stockLots）；全部腿合成一笔 post（全程守恒，事由 rules.economyLedger.terminateReason）。写完核本域残留：名下仍有非零余额即 E-TERM-RESIDUE（卷二 :558）。
 * @param {LotEngine} engine @param {LedgerState} state @param {{id: string, cause: string, mode: string, successorId: string | null}} info @param {unknown} tx
 */
export function settleAccountsOnTerminate(engine, state, info, tx) {
  const unbuilt = Object(ruleValue(engine.docData, TERMINATE.table, TERMINATE.unbuilt))[ROW.onTerminate];
  /** @type {Array<Record<string, unknown>>} */
  const legs = [];
  // 留在残骸上的（remains）不是换主交易，不核转让性；其余照核。
  /** @type {Array<Record<string, unknown>>} */
  const stays = [];
  for (const a of accountsOf(engine, state, info.id)) {
    if (a.balance === 0n) continue;
    const row = resourceRow(engine, a.resource);
    const how = String(row[ROW.onTerminate]);
    if (how === T.code_enum.term_account.retain) continue; // 留在本人名下（长生元核不随遗产分流）
    if (Array.isArray(unbuilt) && unbuilt.includes(how)) throw terminateNotReady(engine, `${a.resource}: ${ROW.onTerminate} ${how}`);
    const to = Object.hasOwn(BY_ON_TERMINATE, how) ? BY_ON_TERMINATE[how] : undefined;
    if (to === undefined) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${a.resource}: ${ROW.onTerminate} ${JSON.stringify(how)} has no rule`);
    const was = lotSpot(engine, state, a.account);
    const landing = lotFor(engine, state, { holder: to(engine, a.resource, row, info), resource: a.resource, purpose: a.purpose, spot: was, from: a.account, whole: true }, tx);
    (how === T.code_enum.term_account.remains ? stays : legs).push({ account: a.account, delta: -a.balance }, { account: landing.account, delta: a.balance, [LOT.field]: carriedOver(a.key, was, landing) });
  }
  const reason = String(ruleValue(engine.docData, LEDGER, RULE.terminateReason));
  if (legs.length > 0) post(engine, state, { legs, reason }, tx);
  if (stays.length > 0) writePost(engine, state, { legs: stays, reason }, false, tx);
  const left = accountsOf(engine, state, info.id).filter((a) => a.balance !== 0n && resourceRow(engine, a.resource)[ROW.onTerminate] !== T.code_enum.term_account.retain).map((a) => a.account);
  if (left.length > 0) throw new KernelError('E-TERM-RESIDUE', {}, `terminate: ${info.id} still holds ${left.join(', ')}`);
}

/** 账户分流清理函数的登记项（systems.ledgerTerminate.terminationCleanup；economy 域 manifest 收齐）。 */
export const SETTLE_ACCOUNTS_CLEANUP = registerTerminationCleanup('rules/economy/ledger.mjs#settleAccountsOnTerminate', settleAccountsOnTerminate);
