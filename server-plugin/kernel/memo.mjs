// kernelApi `stateMemo` 与切片失活 `invalidateTop`（卷二 §2.7 kernelApi :509、:573；docs/gemini/kickoff-1125.md:64、:91）。
// 本文件是内核里唯一声明顶层 WeakMap/Map 的模块（L-09 ③）。缓存分片按状态顶层键，可再细到二级键（如实体 id）：每个缓存格记下它依赖的顶层键或二级键的代号快照，
// 命中时比快照；内核写状态时对该顶层键（及写到的二级键）调 invalidateTop，换成没发过的新代号，其余顶层键、其余二级键下的格照旧命中。
// 代号在一个 state 里只发一次、从不重复，所以事务撤回后可以把碰过的键恢复成原来的代号（undoTouches）：撤回前建的格照旧命中，事务里建的格不会再命中。每个 state 的格数有上限（memoMaxCells），超限按插入顺序淘汰。
// 试写（kernel/transaction.mjs#tryTransaction，菜单对每个候选做一遍、做完必撤回）另记一本账（MemoRecord.trial）：试写里按新代号重建的格会把同一位置上原来的格换下来，
// 撤回后新格永不再命中、原来那格本来仍然有效却已不在——撤回到试写头一笔写入之前时（endTrial）把试写里建的废格清掉、把被换下或被挤掉的仍有效的格放回原位，下一个候选不必重算。
// 不读墙钟、不用随机数；只按参数与 state 的顶层键代号判，不认任何具体顶层键名。
// 另含依赖声明的闭包 closeInputs 与按名取闭包的 inputsOf（结果挂 engine.inputs，本文件不另存顶层状态）。

import { KernelError } from './errors.mjs';
import { GRAMMAR_TOKENS } from './handles.mjs';

/** 一条依赖：顶层键，或其下一个二级键。 @typedef {{top: unknown, sub: unknown}} Dep */
/** 一份按顶层键建的派生索引（stateIndex）：stale 是上次取用之后写过的二级键。 @typedef {{value: unknown, stale: Set<unknown>}} Index */
/**
 * state → {stamp: 已发出的最大代号, latest: 最近一次失效的代号（撤回时恢复；依赖整份状态的格比它）, sweeps: 二级键代号表被清空过几次, whole: 顶层键 → 整体代号（整个顶层键失效时换新）,
 * any: 顶层键 → 总代号（该顶层键下任何一处失效都换新，含整体失效）, subs: 顶层键 → (二级键 → 代号，只在该二级键失效时换新),
 * root: 缓存格按键逐段存放的树（第一段是依赖文本，后面是 key 各项；不拼长串，也就不会撞键），order: 全部格按插入先后（淘汰用）, indexes: 顶层键 → (索引名 → 索引)}。
 * @typedef {{stamp: number, latest: number, sweeps: number, whole: Map<unknown, number>, any: Map<unknown, number>, subs: Map<unknown, Map<unknown, number>>,
 *   root: Node, order: Set<Cell>, indexes: Map<unknown, Map<string, Index>>, trial: Trial | null}} MemoRecord
 */
/**
 * 一次试写的账（没有试写在做为 null）：first 是试写头一笔写入的作废记录（它被撤回即状态回到试写之前），start 是那一笔之前已发出的最大代号（快照里有更大代号的格是试写里建的废格），
 * added 是其后新放进缓存的格，removed 是其后被换下或被挤掉的格与它的位置（依赖文本 + key 各项）。
 * @typedef {{first: Touch, start: number, added: Cell[], removed: Array<{path: unknown[], cell: Cell}>}} Trial
 */
/** 树上的一段。 @typedef {{up: Node | null, part: unknown, kids: Map<unknown, Node> | null, cell: Cell | null}} Node */
/** 一个缓存格：依赖、各依赖的代号快照、上次核对通过时整份状态的代号、值、所在的段。 @typedef {{deps: Dep[], snapshot: number[], checked: number, value: any, node: Node}} Cell */
/** @type {WeakMap<object, MemoRecord>} */
let memos = new WeakMap();

// 推进半途抛出错时的收尾回执（kernel/scheduler.mjs#advance 记、takeHalt 取）：按 state 记在本模块（内核里只有本文件声明顶层 WeakMap），
// 不往 state 上加任何属性——不进存档、不进摘要，也不靠改抛出来的那个值（它可能是冻结对象或原始值）。
/** @type {WeakMap<object, Readonly<Record<string, unknown>>>} */
const halts = new WeakMap();

/**
 * 记下这份 state 的收尾回执；halt 为 null 即清掉（各入口开头先清，上一次请求的不留到这一次）。state 不是对象即不记。
 * @param {unknown} state @param {Readonly<Record<string, unknown>> | null} halt @returns {void}
 */
export function noteHalt(state, halt) {
  if (state === null || typeof state !== 'object') return;
  if (halt === null) halts.delete(state);
  else halts.set(state, halt);
}

/**
 * 取出这份 state 的收尾回执并清掉（读一次即没）；没有为 null。
 * @param {unknown} state @returns {Readonly<Record<string, unknown>> | null}
 */
export function takeHalt(state) {
  if (state === null || typeof state !== 'object') return null;
  const halt = halts.get(state) ?? null;
  halts.delete(state);
  return halt;
}

// 缓存格数上限（kernelConstants.memoMaxCells，installMemoConstants 装入）；未装入为 null（不设限，直接用 stateMemo 的测试与装入前的 loadWorld 都走这条）。
// 每次插入格与记二级键时现读这个变量，所以装入后对所有记录生效，含装入前建好的。
/** @type {number | null} */
let maxCells = null;

/**
 * 装入缓存容量常数（kernel 组内用，不在 kernelApi；装配层 rules/load/mount.mjs 启动时调）。memoMaxCells 须是正整数，否则 E-DIM-STRUCT-FIELD。
 * @param {{memoMaxCells?: unknown}} c
 * @returns {void}
 */
export function installMemoConstants(c) {
  const v = c && c.memoMaxCells;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'rules.kernelConstants.memoMaxCells missing or not usable by kernel/memo.mjs');
  maxCells = v;
}

// 依赖路径的校核与拆解：非空路径数组，每项非空路径。取 path[0] 为顶层键；path[1] 存在且不是通配符时为二级键（只依赖该二级键），否则依赖整个顶层键。不合即抛（不静默当成无依赖）。
function depsOf(inputs) {
  if (!Array.isArray(inputs) || inputs.length === 0) throw new Error('kernel/memo.mjs: stateMemo inputs must be a non-empty array of paths');
  return inputs.map(depOf);
}

/** 一条依赖路径的拆解（规则见上）。 @param {ReadonlyArray<unknown>} p @returns {Dep} */
function depOf(p) {
  if (!Array.isArray(p) || p.length === 0) throw new Error('kernel/memo.mjs: stateMemo inputs must be non-empty path arrays');
  return p.length > 1 && p[1] !== GRAMMAR_TOKENS.wildcard ? { top: p[0], sub: p[1] } : { top: p[0], sub: undefined };
}

// 缓存键：依赖路径的文本 + 调用方给的 key 各项，逐段往下找（同一 cache 名配不同依赖不串格；['a,b'] 与 ['a','b']、1 与 '1' 不撞键）。
// key 的各项须是原始值：对象按身份比，内容相同也找不到。
/** 找一格所在的段；没有为 undefined。 @param {Node} root @param {string} text @param {ReadonlyArray<unknown>} key @returns {Node | undefined} */
function findNode(root, text, key) {
  let node = root.kids?.get(text);
  for (let i = 0; i < key.length && node !== undefined; i += 1) node = node.kids?.get(key[i]);
  return node;
}

/** 往下一段，没有就建。 @param {Node} node @param {unknown} part @returns {Node} */
function childOf(node, part) {
  if (typeof part === 'object' && part !== null) throw new Error('kernel/memo.mjs: stateMemo key parts must be primitive values');
  if (node.kids === null) node.kids = new Map();
  let next = node.kids.get(part);
  if (next === undefined) node.kids.set(part, (next = { up: node, part, kids: null, cell: null }));
  return next;
}

/** 去掉一格，空了的段一并去掉。 @param {MemoRecord} rec @param {Cell} cell */
function dropCell(rec, cell) {
  if (rec.trial !== null) {
    /** @type {unknown[]} */
    const path = [];
    for (let n = cell.node; n.up !== null; n = n.up) path.unshift(n.part);
    rec.trial.removed.push({ path, cell });
  }
  rec.order.delete(cell);
  cell.node.cell = null;
  for (let n = cell.node; n.up !== null && n.cell === null && (n.kids === null || n.kids.size === 0); n = n.up) n.up.kids?.delete(n.part);
}

// 冻结的依赖路径数组（外层与每条路径都冻结，如 inputsOf 给的）内容不会再变：按对象身份记住拆好的依赖与文本，免得每次读缓存都重拆重拼。没冻结的照旧现算。
/** @type {WeakMap<object, {deps: ReturnType<typeof depsOf>, text: string}>} */
const frozenInputs = new WeakMap();

/** 依赖路径的拆解与文本。 @param {ReadonlyArray<ReadonlyArray<unknown>>} inputs @returns {{deps: ReturnType<typeof depsOf>, text: string}} */
function parsedInputs(inputs) {
  const known = inputs !== null && typeof inputs === 'object' ? frozenInputs.get(inputs) : undefined;
  if (known !== undefined) return known;
  const out = { deps: depsOf(inputs), text: JSON.stringify(inputs) };
  if (Object.isFrozen(inputs) && inputs.every((p) => Object.isFrozen(p))) frozenInputs.set(inputs, out);
  return out;
}

// 装载后深冻结、不经内核写的对象（世界数据副本、登记表）上的读数：没有代号要核、不会过期，按 (对象, 名字) 给一张表直接查，省去 stateMemo 的依赖拆解与核对。
// 条数以世界数据里的键与实体行为限，不占 memoMaxCells。
/** @type {WeakMap<object, Map<string, Map<string, Map<string, unknown>>>>} */
const frozenTables = new WeakMap();

/**
 * owner 上名为 name 的直查表（调用方自己存取；只许存只由 owner 推出的值，抛出的不存）。owner 没冻结即抛：会变的对象用 stateMemo。
 * @param {object} owner @param {string} name @returns {Map<string, Map<string, unknown>>}
 */
export function frozenTable(owner, name) {
  let byName = frozenTables.get(owner);
  if (byName === undefined) {
    if (!Object.isFrozen(owner)) throw new Error('kernel/memo.mjs: frozenTable owner must be frozen');
    frozenTables.set(owner, (byName = new Map()));
  }
  let table = byName.get(name);
  if (table === undefined) byName.set(name, (table = new Map()));
  return table;
}

/** 依赖整份状态（见 stateMemo）。 @type {ReadonlyArray<ReadonlyArray<string>>} */
export const WHOLE_STATE = Object.freeze([Object.freeze([GRAMMAR_TOKENS.wildcard])]);

function requireKey(key) {
  if (!Array.isArray(key) || key.length === 0) throw new Error('kernel/memo.mjs: stateMemo key must be a non-empty array');
}

/** @param {object} state @returns {MemoRecord} */
function recordOf(state) {
  let rec = memos.get(state);
  if (!rec) memos.set(state, (rec = { stamp: 0, latest: 0, sweeps: 0, whole: new Map(), any: new Map(), subs: new Map(), root: { up: null, part: undefined, kids: null, cell: null }, order: new Set(), indexes: new Map(), trial: null }));
  return rec;
}

/** 输入开始后是否有写入留了下来。事务撤回会复原代号（undoTouches）。 @param {object} state */
export const stateStamp = (state) => recordOf(state).latest;

/**
 * 一条依赖此刻的代号：顶层键是通配符即依赖整份状态，取最近一次失效的代号（任何写入都变，全部撤回就变回来）；依赖整个顶层键的取总代号（任何一处失效都变）；依赖二级键的取整体代号与该二级键代号里较新的一个（整体失效或该二级键失效才变：新代号总比已发的都大）。
 * @param {MemoRecord} rec @param {Dep} dep @returns {number}
 */
function stampOf(rec, { top, sub }) {
  if (top === GRAMMAR_TOKENS.wildcard) return rec.latest;
  if (sub === undefined) return rec.any.get(top) ?? 0;
  return Math.max(rec.whole.get(top) ?? 0, rec.subs.get(top)?.get(sub) ?? 0);
}

/**
 * 一格的各条依赖是否都没变，且（声明了 valid 的）调用方核对通过。整份状态的代号还是上次核对通过时那个，就不必逐条再核（代号不重发，撤回时恢复原样；valid 只读状态，状态没变结论也不变）。
 * @param {MemoRecord} rec @param {Cell} cell @param {((value: unknown) => boolean) | undefined} valid @returns {boolean}
 */
function isCurrent(rec, cell, valid) {
  if (cell.checked === rec.latest) return true;
  const { deps, snapshot } = cell;
  for (let i = 0; i < deps.length; i += 1) if (stampOf(rec, deps[i]) !== snapshot[i]) return false;
  if (valid !== undefined && valid(cell.value) !== true) return false;
  cell.checked = rec.latest;
  return true;
}

/**
 * 按 (state, key, inputs) 缓存 build() 的结果：命中条件是各依赖的代号与缓存时相同。
 * inputs 是非空的路径数组，每项是路径数组：取 path[0] 为顶层键（如 `[['created']]`）；path[1] 存在且不是通配符时，这条依赖只在整个顶层键失效或该二级键失效时作废
 * （如 `[['created', id]]`）；依赖 [top] 或 [top, '*'] 的格，该顶层键下任何一处失效都作废；依赖 WHOLE_STATE（`[['*']]`）的格，任何一处失效都作废，
 * 给读什么说不全（如经修正来源）、只在同一刻反复问同一件事时复用的读数用。
 * 每个 state 的格数有上限（memoMaxCells，装入后生效）：超限按插入顺序淘汰最旧的格；淘汰只让下次读重新 build，不影响结果。
 * 建的时候才知道还要读哪几个实体的（如身体图读到的物种行），由 build 调 also(路径) 补记（build 只读不写），规则同 inputs：只要这些实体没变，再建一次读到的还是它们。
 * state 不是对象时不缓存，直接 build()。返回缓存里的同一个值，调用者不得改它。
 * opts（可省）：
 *   valid(value)：依赖代号都没变时再由调用方核一次（只读、不写状态），不为 true 即重建。给「随某个读数变、但只在它越过某些界时结果才变」的读数用
 *     （如按年龄判阶段：时钟每分钟都变，阶段与体重只在越界时变），valid 须把 build 读到而 inputs/also 没声明的那部分状态全部核到，结果才与现算一致。
 *     整份状态的代号与上次核对通过时相同即不再调 valid（状态没变，它的结论也不变）。
 *   same(old, next)：重建出的值与旧格的值内容相同即沿用旧值（同一对象），下游按对象身份比的核对（valid）就不必跟着作废。须是内容相等，不是近似。
 * @template T
 * @param {unknown} state
 * @param {unknown} engine
 * @param {ReadonlyArray<unknown>} key 非空数组：缓存名 + 参数（同一 state 下不同用途互不相混）
 * @param {(also: (path: ReadonlyArray<unknown>) => void) => T} build
 * @param {ReadonlyArray<ReadonlyArray<unknown>>} inputs 依赖路径数组（非空）
 * @param {{valid?: (value: T) => boolean, same?: (old: T, next: T) => boolean}} [opts]
 * @returns {T}
 */
export function stateMemo(state, engine, key, build, inputs, opts) {
  requireKey(key);
  const { deps, text } = parsedInputs(inputs);
  if (state === null || typeof state !== 'object') return build(() => {});
  const rec = recordOf(state);
  const cell = findNode(rec.root, text, key)?.cell;
  if (cell && isCurrent(rec, cell, opts?.valid)) return cell.value;
  const checked = rec.latest;
  const read = [...deps];
  const snapshot = read.map((d) => stampOf(rec, d));
  let value = build((path) => { const d = depOf(path); read.push(d); snapshot.push(stampOf(rec, d)); });
  // 重建的格算新格：先删旧位置再插到队尾，淘汰按插入顺序（FIFO）。快照取自 build 之前：build 期间若又写了状态，这格下次读就当过期重算。
  const old = findNode(rec.root, text, key)?.cell;
  if (old && opts?.same !== undefined && opts.same(old.value, value) === true) value = old.value;
  if (old) dropCell(rec, old);
  if (maxCells !== null) while (rec.order.size >= maxCells) dropCell(rec, /** @type {Cell} */ (rec.order.values().next().value));
  let node = childOf(rec.root, text);
  for (const part of key) node = childOf(node, part);
  node.cell = { deps: read, snapshot, checked, value, node };
  rec.order.add(node.cell);
  if (rec.trial !== null) rec.trial.added.push(node.cell);
  return value;
}

/**
 * 试写撤回到头一笔写入之前（undoTouches 调）：状态与代号都回到了试写之前。试写里建的格凡快照里带试写期代号的（那些代号不会再发）清掉；
 * 试写里被换下、被挤掉的格凡不带试写期代号的放回原位（位置上已有别的格、或缓存已满的不放），它们的快照与恢复后的代号照常比对，有效的接着命中。
 * @param {MemoRecord} rec
 */
function endTrial(rec) {
  const trial = rec.trial;
  if (trial === null) return;
  rec.trial = null;
  const spent = (/** @type {Cell} */ cell) => cell.snapshot.some((stamp) => stamp > trial.start);
  for (const cell of trial.added) if (cell.node.cell === cell && spent(cell)) dropCell(rec, cell);
  for (const { path, cell } of trial.removed) {
    if (spent(cell) || (maxCells !== null && rec.order.size >= maxCells)) continue;
    let node = rec.root;
    for (const part of path) node = childOf(node, part);
    if (node.cell !== null) continue;
    cell.node = node;
    node.cell = cell;
    rec.order.add(cell);
  }
}

/**
 * 按顶层键建的增量派生索引（不进存档，可随时由 state 从头重建）：第一次取、或整个顶层键失效过，build() 从头建；否则只对上次取用之后写过的二级键各调一次 patch(索引, 二级键)，
 * 由它按 state 此刻的值改好。索引从不跟着写入走，只在取用时照 state 改，所以事务里取过、后来撤回的也会改回来（撤回同样记下碰过的二级键）。
 * 中途抛错即丢弃索引，下次从头建。没取用而积压的二级键超过 memoMaxCells 也丢弃。返回的索引调用者不得改。
 * @template T
 * @param {object} state @param {string} name 索引名 @param {unknown} top 顶层键 @param {() => T} build @param {(index: T, sub: string) => void} patch @returns {T}
 */
export function stateIndex(state, name, top, build, patch) {
  const rec = recordOf(state);
  let table = rec.indexes.get(top);
  if (!table) rec.indexes.set(top, (table = new Map()));
  const seen = table.get(name);
  if (seen && seen.stale.size === 0) return /** @type {T} */ (seen.value);
  table.delete(name);
  const value = seen ? /** @type {T} */ (seen.value) : build();
  if (seen) for (const sub of seen.stale) patch(value, String(sub));
  table.set(name, { value, stale: new Set() });
  return value;
}

/** 记下各索引要改的二级键；整个顶层键失效即丢弃它的索引。 @param {MemoRecord} rec @param {unknown} top @param {unknown} sub */
function markStale(rec, top, sub) {
  const table = rec.indexes.get(top);
  if (!table) return;
  if (sub === undefined) { table.clear(); return; }
  for (const [name, index] of table) {
    index.stale.add(sub);
    if (maxCells !== null && index.stale.size > maxCells) table.delete(name);
  }
}

/**
 * 作废依赖该顶层键的缓存格。内核写状态（writePath、createEntity 等）写完调它；不在 kernelApi。
 * 不给 sub：该顶层键下所有格作废（含只依赖某个二级键的）。给了 sub：只作废依赖整个顶层键的格，和依赖 [top, sub] 的格；依赖别的二级键的格照旧命中。
 * 二级键代号表有上限（memoMaxCells）：满了就清空它并把该顶层键整体失效，清空后旧快照不会再命中。
 * @param {unknown} state
 * @param {unknown} topKey 顶层键（如 'created'）
 * @param {unknown} [sub] 二级键（如实体 id）；省略即整个顶层键
 * @returns {void}
 */
export function invalidateTop(state, topKey, sub) {
  if (state === null || typeof state !== 'object') return;
  const rec = recordOf(state);
  const stamp = (rec.stamp += 1);
  markStale(rec, topKey, sub);
  rec.latest = stamp;
  rec.any.set(topKey, stamp);
  if (sub === undefined) { rec.whole.set(topKey, stamp); return; }
  let table = rec.subs.get(topKey);
  if (!table) rec.subs.set(topKey, (table = new Map()));
  if (!table.has(sub) && maxCells !== null && table.size >= maxCells) {
    table.clear();
    rec.sweeps += 1;
    rec.whole.set(topKey, stamp);
  }
  table.set(sub, stamp);
}

// 依赖声明的闭包（卷二 :509–:513、:2476 A10；S1-1c 派卡「主会话已定」第 4 条）：声明是各模块导出的冻结常量
// {node, own, uses}，装配层（rules/load/mount.mjs）收齐后调 closeInputs 算一次传递闭包，结果挂 engine.inputs；inputsOf 按名取同一冻结数组。
// 节点名解析只有一条通用规则：精确名优先，否则「冒号前缀:*」的声明（不认具体前缀或 kind）。
// 节点名「<前缀>:<名>」的分隔符（卷二 :502–:513 示例 `dim:place`、`view:placeView`）。
const NODE_SEP = ':';

/** 按名找声明：精确名，否则 `<前缀>:*`；都没有返回 undefined。 @param {ReadonlyMap<string, unknown>} byNode @param {string} node */
function resolveNode(byNode, node) {
  if (byNode.has(node)) return node;
  const cut = typeof node === 'string' ? node.indexOf(NODE_SEP) : -1;
  const wild = cut < 0 ? undefined : `${node.slice(0, cut + NODE_SEP.length)}${GRAMMAR_TOKENS.wildcard}`;
  return wild !== undefined && byNode.has(wild) ? wild : undefined;
}

const undeclared = (/** @type {unknown} */ node) => new KernelError('E-VIEW-UNDECLARED-READ', {}, `inputsOf: node ${JSON.stringify(node)} has no declaration`);

/**
 * 依赖声明的传递闭包（kernel 组内；callerFiles rules/load/mount.mjs）：每个节点的依赖路径 = own ∪ 其 uses 各节点的闭包，按首次出现去重，
 * 每条路径与整组冻结。uses 指向未声明节点 E-VIEW-UNDECLARED-READ；成环 E-VIEW-DEPS-CYCLE；声明形状不对或同名重复 E-DIM-STRUCT-FIELD。
 * @param {ReadonlyArray<{node: string, own: ReadonlyArray<ReadonlyArray<string>>, uses: ReadonlyArray<string>}>} decls
 * @returns {ReadonlyMap<string, ReadonlyArray<ReadonlyArray<string>>>}
 */
export function closeInputs(decls) {
  if (!Array.isArray(decls)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'closeInputs: declarations must be an array');
  /** @type {Map<string, {node: string, own: ReadonlyArray<ReadonlyArray<string>>, uses: ReadonlyArray<string>}>} */
  const byNode = new Map();
  for (const d of decls) {
    const ok = d !== null && typeof d === 'object' && typeof d.node === 'string' && d.node.length > 0
      && Array.isArray(d.own) && d.own.every((p) => Array.isArray(p) && p.length > 0)
      && Array.isArray(d.uses) && d.uses.every((u) => typeof u === 'string');
    if (!ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'closeInputs: a declaration must be {node: string, own: path[], uses: string[]}');
    if (byNode.has(d.node)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `closeInputs: node ${d.node} declared twice`);
    byNode.set(d.node, d);
  }
  /** @type {Map<string, ReadonlyArray<ReadonlyArray<string>>>} */
  const closed = new Map();
  /** @type {Set<string>} */
  const onPath = new Set();
  /** @param {string} name @returns {ReadonlyArray<ReadonlyArray<string>>} */
  const close = (name) => {
    const done = closed.get(name);
    if (done) return done;
    if (onPath.has(name)) throw new KernelError('E-VIEW-DEPS-CYCLE', {}, `closeInputs: ${[...onPath, name].join(' -> ')}`);
    onPath.add(name);
    const d = /** @type {{own: ReadonlyArray<ReadonlyArray<string>>, uses: ReadonlyArray<string>}} */ (byNode.get(name));
    /** @type {Map<string, ReadonlyArray<string>>} */
    const paths = new Map();
    const add = (/** @type {ReadonlyArray<string>} */ p) => { const k = JSON.stringify(p); if (!paths.has(k)) paths.set(k, Object.freeze([...p])); };
    d.own.forEach(add);
    for (const u of d.uses) {
      const target = resolveNode(byNode, u);
      if (target === undefined) throw undeclared(u);
      close(target).forEach(add);
    }
    onPath.delete(name);
    const out = Object.freeze([...paths.values()]);
    closed.set(name, out);
    return out;
  };
  for (const name of byNode.keys()) close(name);
  return closed;
}

/**
 * kernelApi `inputsOf(engine, node)`（卷二 :618；签名加 engine 见卷二勘误）：返回装配期算好的该节点依赖路径（冻结，同名每次同一对象）。
 * engine.inputs 不是 Map 即 E-DIM-STRUCT-FIELD；节点未声明 E-VIEW-UNDECLARED-READ。
 * @param {Record<string, unknown>} engine @param {string} node @returns {ReadonlyArray<ReadonlyArray<string>>}
 */
export function inputsOf(engine, node) {
  const table = engine !== null && typeof engine === 'object' ? engine.inputs : undefined;
  if (!(table instanceof Map)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.inputs must be the Map built by closeInputs');
  const name = resolveNode(table, node);
  if (name === undefined) throw undeclared(node);
  return table.get(name);
}

// 依赖路径里的通配段换成一个实体 id 之后的冻结数组：按（原数组, id）记住，同一实体反复读时不必每次重拼（parsedInputs 认得冻结数组）。只取决于两个参数，不随状态变。
/** @type {WeakMap<object, Map<string, ReadonlyArray<ReadonlyArray<string>>>>} */
const boundInputs = new WeakMap();

/**
 * 把依赖路径里的通配段换成 id（冻结；同样的参数给同一个对象）。每组记住的 id 个数有上限（memoMaxCells），满了清空重记，只影响快慢。
 * @param {ReadonlyArray<ReadonlyArray<string>>} inputs inputsOf 给的冻结数组 @param {string} id @returns {ReadonlyArray<ReadonlyArray<string>>}
 */
export function inputsFor(inputs, id) {
  let byId = boundInputs.get(inputs);
  if (byId === undefined) boundInputs.set(inputs, (byId = new Map()));
  let out = byId.get(id);
  if (out === undefined) {
    if (maxCells !== null && byId.size >= maxCells) byId.clear();
    out = Object.freeze(inputs.map((p) => Object.freeze(p.map((s) => (s === GRAMMAR_TOKENS.wildcard ? id : s)))));
    byId.set(id, out);
  }
  return out;
}

// ---- 事务的底层写函数（由 transaction.mjs 转出；放在这里，storage.mjs 才不必反过来引用 transaction.mjs）----

/** 核对 tx 是该 state 的、仍开着的写入作用域；否则抛。 @param {unknown} state @param {import('./transaction.mjs').WriteScope | null | undefined} tx @returns {import('./transaction.mjs').WriteScope} */
export function requireScope(state, tx) {
  if (tx === null || typeof tx !== 'object' || tx.open !== true || tx.state !== state || !Array.isArray(tx.undo)) {
    throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'write outside an open write scope of this state');
  }
  return tx;
}

/** 写 obj[key] = value，先记撤销。 @param {import('./transaction.mjs').WriteScope} tx @param {Record<string, unknown>} obj @param {string} key @param {unknown} value @returns {void} */
export function txSet(tx, obj, key, value) {
  requireScope(tx && tx.state, tx);
  tx.undo.push({ obj, key, had: Object.hasOwn(obj, key), old: obj[key] });
  obj[key] = value;
}

/**
 * 删 obj[key]，先记撤销。试写作用域（tx.orders 不为 null，kernel/transaction.mjs#tryTransaction）另在头一次删这个对象原有的键之前记下它的键序：
 * 撤销把删掉的键放回去时会排到对象末尾，试写撤回后要照这份键序排回原样。
 * @param {import('./transaction.mjs').WriteScope} tx @param {Record<string, unknown>} obj @param {string} key @returns {void}
 */
export function txDelete(tx, obj, key) {
  requireScope(tx && tx.state, tx);
  const orders = tx.orders;
  if (orders instanceof Map && Object.hasOwn(obj, key) && !orders.has(obj)) orders.set(obj, Object.keys(obj));
  tx.undo.push({ obj, key, had: Object.hasOwn(obj, key), old: obj[key] });
  delete obj[key];
}

/** 一次作废的范围，和作废前的代号（latest 整份状态的，any 总代号，own 是该二级键或整个顶层键的代号）、当时代号表清空过几次。 @typedef {Readonly<{top: unknown, sub: unknown, latest: number, any: number, own: number, sweeps: number}>} Touch */

/**
 * 写完作废缓存，并记下范围与原来的代号：撤销时（kernel/transaction.mjs#writeScope）由 undoTouches 恢复。
 * 不给 sub 作废整个顶层键；给了 sub（如实体 id）只作废依赖该二级键或整个顶层键的格。
 * @param {import('./transaction.mjs').WriteScope} tx @param {unknown} topKey @param {unknown} [sub] @returns {void}
 */
export function txTouch(tx, topKey, sub) {
  const scope = requireScope(tx && tx.state, tx);
  const rec = recordOf(scope.state);
  const own = sub === undefined ? rec.whole.get(topKey) : rec.subs.get(topKey)?.get(sub);
  /** @type {Touch} */
  const touch = { top: topKey, sub, latest: rec.latest, any: rec.any.get(topKey) ?? 0, own: own ?? 0, sweeps: rec.sweeps };
  // 试写作用域（scope.orders 不为 null）的头一笔写入：开一本试写的账（见 endTrial）。
  if (scope.orders instanceof Map && rec.trial === null) rec.trial = { first: touch, start: rec.stamp, added: [], removed: [] };
  scope.touched.push(touch);
  invalidateTop(scope.state, topKey, sub);
}

/**
 * 状态撤回之后调：逆序把碰过的键恢复成原来的代号。状态已逐字回到事务之前，事务之前建的格照旧可用；事务里建的格记的是事务里发的代号，那些代号不会再发，永远不再命中。
 * 其间代号表清空过的，原来的代号已不全，不能恢复，改为照常作废。索引照样记下要改的二级键（事务里可能取用过）。
 * 撤回的是试写的头一笔写入时，顺带结掉试写的账（endTrial）。
 * @param {object} state @param {ReadonlyArray<Touch>} touched
 */
export function undoTouches(state, touched) {
  const rec = recordOf(state);
  for (const touch of [...touched].reverse()) {
    const { top, sub, latest, any, own, sweeps } = touch;
    if (sweeps !== rec.sweeps) invalidateTop(state, top, sub);
    else {
      markStale(rec, top, sub);
      rec.latest = latest;
      rec.any.set(top, any);
      if (sub === undefined) rec.whole.set(top, own);
      else rec.subs.get(top)?.set(sub, own);
    }
    // 试写的头一笔写入撤回了：状态回到试写之前，把试写的账结掉（废格清掉、仍有效的旧格放回）。
    if (rec.trial !== null && rec.trial.first === touch) endTrial(rec);
  }
}
