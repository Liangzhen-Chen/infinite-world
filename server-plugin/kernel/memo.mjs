// kernelApi `stateMemo` 与切片失活 `invalidateTop`（卷二 §2.7 kernelApi :509、:573；docs/gemini/kickoff-1125.md:64、:91）。
// 本文件是内核里唯一声明顶层 WeakMap/Map 的模块（L-09 ③）。缓存分片按状态顶层键，可再细到二级键（如实体 id）：每个缓存格记下它依赖的顶层键或二级键的代号快照，
// 命中时比快照；内核写状态时对该顶层键（及写到的二级键）调 invalidateTop，换成没发过的新代号，其余顶层键、其余二级键下的格照旧命中。
// 代号在一个 state 里只发一次、从不重复，所以事务撤回后可以把碰过的键恢复成原来的代号（undoTouches）：撤回前建的格照旧命中，事务里建的格不会再命中。每个 state 的格数有上限（memoMaxCells），超限按插入顺序淘汰。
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
 *   root: Node, order: Set<Cell>, indexes: Map<unknown, Map<string, Index>>}} MemoRecord
 */
/** 树上的一段。 @typedef {{up: Node | null, part: unknown, kids: Map<unknown, Node> | null, cell: Cell | null}} Node */
/** 一个缓存格：依赖、各依赖的代号快照、上次核对通过时整份状态的代号、值、所在的段。 @typedef {{deps: Dep[], snapshot: number[], checked: number, value: any, node: Node, valids?: Array<() => boolean>}} Cell */
/** @type {WeakMap<object, MemoRecord>} */
let memos = new WeakMap();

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
  if (!rec) memos.set(state, (rec = { stamp: 0, latest: 0, sweeps: 0, whole: new Map(), any: new Map(), subs: new Map(), root: { up: null, part: undefined, kids: null, cell: null }, order: new Set(), indexes: new Map() }));
  return rec;
}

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
  if (cell.valids !== undefined) for (const v of cell.valids) if (v() !== true) return false;
  cell.checked = rec.latest;
  return true;
}

// ---- 读取追踪（依赖声明 TRACKED_READS）：建格时由内核读状态的几处统一出口记下实际读到的 (顶层键, 二级键)，格的依赖就是这批，不另靠人写。----
// 一格建的时候读到的每处状态（readPath 等出口调 noteRead），加上它读到的别的缓存格的依赖（命中或新建都并入），就是它此刻的依赖全集：
// 之后写到其中任何一处才作废，别处写入不动它。读到「某顶层键下有没有这个键」「枚举顶层键」按整个顶层键记。不读墙钟、不认任何具体键名。

/** 依赖整份状态之外，按建格时实际读到的位置声明依赖（只许单独作 inputs 用，见 stateMemo）。 @type {ReadonlyArray<ReadonlyArray<string>>} */
export const TRACKED_READS = Object.freeze([Object.freeze(['#tracked'])]);

/** 正在收集读取的一帧：tops 顶层键 → 读到的二级键集合；whole 是整个顶层键都读了的；kids 是并入的别的格的依赖；valids 是并入的别的格带的核对（见 mergeCell）。 @typedef {{tops: Map<unknown, Set<unknown>>, whole: Set<unknown>, kids: Array<ReadonlyArray<Dep>>, valids: Array<() => boolean>}} Frame */
/** @type {Frame | null} */
let frame = null;

/** @returns {Frame} */
const newFrame = () => ({ tops: new Map(), whole: new Set(), kids: [], valids: [] });

/**
 * 记一笔读取：建格帧开着时把 (顶层键, 二级键) 记进去；二级键省略即读了整个顶层键。没有帧时什么也不做。读状态的出口（storage.mjs、dimensions.mjs）调，规则层只在绕开出口直读时调。
 * @param {unknown} top @param {unknown} [sub] @returns {void}
 */
export function noteRead(top, sub) {
  const f = frame;
  if (f === null) return;
  if (sub === undefined) { f.whole.add(top); return; }
  let subs = f.tops.get(top);
  if (subs === undefined) f.tops.set(top, (subs = new Set()));
  subs.add(sub);
}

/** 一帧收成依赖数组：整个读了的顶层键一条，其余按二级键各一条；并入的格依赖逐条并入。 @param {Frame} f @returns {Dep[]} */
function depsOfFrame(f) {
  /** @type {Map<unknown, Set<unknown>>} */
  const tops = new Map();
  for (const [top, subs] of f.tops) tops.set(top, new Set(subs));
  const whole = new Set(f.whole);
  for (const kid of f.kids) {
    for (const { top, sub } of kid) {
      if (top === GRAMMAR_TOKENS.wildcard) return [{ top, sub: undefined }];
      if (sub === undefined) whole.add(top);
      else (tops.get(top) ?? tops.set(top, new Set()).get(top))?.add(sub);
    }
  }
  /** @type {Dep[]} */
  const out = [];
  for (const top of whole) out.push({ top, sub: undefined });
  for (const [top, subs] of tops) if (!whole.has(top)) for (const sub of subs) out.push({ top, sub });
  return out;
}

/** 在一帧里跑 fn，返回结果、帧里收到的依赖与并入的核对；fn 抛出时帧照样还原。 @template T @param {() => T} fn @returns {{value: T, deps: Dep[], valids: Array<() => boolean>}} */
function collecting(fn) {
  const outer = frame;
  const mine = newFrame();
  frame = mine;
  try {
    const value = fn();
    return { value, deps: depsOfFrame(mine), valids: mine.valids };
  } finally {
    frame = outer;
  }
}

/**
 * 一个被读到的格并入当前帧：它的依赖并进来；它带的 valid（依赖代号没变时还要核一次，如年龄有效窗）与它自己并入过的核对，也照读到的那份值记进帧里，
 * 建好的格每次核对依赖通过后把这些核对再跑一遍，任何一个不过即重建（不把 valid 读到的位置并成依赖：那样每过一分钟就全作废，窗内本不会变）。
 * @param {Cell} cell @param {((value: any) => boolean) | undefined} valid @returns {void}
 */
function mergeCell(cell, valid) {
  const f = frame;
  if (f === null) return;
  f.kids.push(cell.deps);
  const value = cell.value;
  if (valid !== undefined) f.valids.push(() => valid(value));
  if (cell.valids !== undefined) for (const v of cell.valids) f.valids.push(v);
}

// ---- 冻结对象上的读数（世界数据副本、烘焙层、登记表等装载后深冻结的对象）：它不可能再被写，依赖代号永远不变，直接按 key 逐段查，不拆依赖、不核代号 ----
// 冻结对象上的格只认 key（缓存名 + 参数），不认依赖文本：同一对象上同一个 key 不得配两套依赖（stateMemo 的契约本就是「key 决定读什么」）。
// 每个冻结对象的格数以 memoMaxCells 为限，满了清空重记（只影响快慢）。抛出的 build 不记。

/** 冻结对象上的一段：kids 往下一段，has/value 是这一段上的格。 @typedef {{kids: Map<unknown, StaticNode> | null, has: boolean, value: unknown}} StaticNode */
/** 一个冻结对象的格树根与格数。 @typedef {{root: StaticNode, size: number}} StaticTree */
/** @type {WeakMap<object, StaticTree>} */
const staticTrees = new WeakMap();

/** @param {object} owner @param {ReadonlyArray<unknown>} key @param {(also: (path: ReadonlyArray<unknown>) => void) => unknown} build @param {ReadonlyArray<ReadonlyArray<unknown>>} inputs @returns {any} */
function frozenCell(owner, key, build, inputs) {
  let tree = staticTrees.get(owner);
  if (tree === undefined) staticTrees.set(owner, (tree = { root: { kids: null, has: false, value: undefined }, size: 0 }));
  let node = tree.root;
  for (let i = 0; i < key.length; i += 1) {
    const part = key[i];
    let next = node.kids?.get(part);
    if (next === undefined) {
      if (typeof part === 'object' && part !== null) throw new Error('kernel/memo.mjs: stateMemo key parts must be primitive values');
      if (node.kids === null) node.kids = new Map();
      node.kids.set(part, (next = { kids: null, has: false, value: undefined }));
    }
    node = next;
  }
  if (node.has) return node.value;
  parsedInputs(inputs);
  const value = build(() => {});
  if (maxCells !== null && tree.size >= maxCells) { tree.root = { kids: null, has: false, value: undefined }; tree.size = 0; return value; }
  node.has = true;
  node.value = value;
  tree.size += 1;
  return value;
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
  if (state === null || typeof state !== 'object') { parsedInputs(inputs); return build(() => {}); }
  if (opts === undefined && Object.isFrozen(state)) return frozenCell(state, key, build, inputs);
  const tracked = inputs === TRACKED_READS;
  const { deps, text } = tracked ? TRACKED_PARSED : parsedInputs(inputs);
  const rec = recordOf(state);
  const cell = findNode(rec.root, text, key)?.cell;
  if (cell && isCurrent(rec, cell, opts?.valid)) { if (frame !== null) mergeCell(cell, opts?.valid); return cell.value; }
  const checked = rec.latest;
  const read = tracked ? [] : [...deps];
  const snapshot = tracked ? [] : read.map((d) => stampOf(rec, d));
  const also = (/** @type {ReadonlyArray<unknown>} */ path) => { const d = depOf(path); if (tracked) noteRead(d.top, d.sub); else { read.push(d); snapshot.push(stampOf(rec, d)); } };
  let value;
  /** @type {Array<() => boolean> | undefined} */
  let valids;
  if (tracked) {
    const got = collecting(() => build(also));
    value = got.value;
    if (got.valids.length > 0) valids = got.valids;
    for (const d of got.deps) { read.push(d); snapshot.push(stampOf(rec, d)); }
    // 建的时候状态被写过：读到的是中间状态，这格不存（只读的 build 不会走到这里）。
    if (rec.latest !== checked) { if (frame !== null) { frame.kids.push(read); if (valids !== undefined) frame.valids.push(...valids); } return value; }
  } else {
    // 按声明依赖建的格，读了什么由它自己的声明与 valid 管，不往外层的读取追踪里漏（外层只并入它的依赖与核对）。
    const outer = frame;
    frame = null;
    try { value = build(also); } finally { frame = outer; }
  }
  // 重建的格算新格：先删旧位置再插到队尾，淘汰按插入顺序（FIFO）。快照取自 build 之前：build 期间若又写了状态，这格下次读就当过期重算。
  const old = findNode(rec.root, text, key)?.cell;
  if (old && opts?.same !== undefined && opts.same(old.value, value) === true) value = old.value;
  if (old) dropCell(rec, old);
  if (maxCells !== null) while (rec.order.size >= maxCells) dropCell(rec, /** @type {Cell} */ (rec.order.values().next().value));
  let node = childOf(rec.root, text);
  for (const part of key) node = childOf(node, part);
  /** @type {Cell} */
  const made = { deps: read, snapshot, checked, value, node, ...(valids === undefined ? {} : { valids }) };
  node.cell = made;
  rec.order.add(made);
  if (frame !== null) mergeCell(made, opts?.valid);
  return value;
}
// 读取追踪格的依赖文本与占位依赖（只用来拼缓存键；格的真实依赖在建完之后才有）。
const TRACKED_PARSED = Object.freeze({ deps: Object.freeze([]), text: JSON.stringify(TRACKED_READS) });

/**
 * 按顶层键建的增量派生索引（不进存档，可随时由 state 从头重建）：第一次取、或整个顶层键失效过，build() 从头建；否则只对上次取用之后写过的二级键各调一次 patch(索引, 二级键)，
 * 由它按 state 此刻的值改好。索引从不跟着写入走，只在取用时照 state 改，所以事务里取过、后来撤回的也会改回来（撤回同样记下碰过的二级键）。
 * 中途抛错即丢弃索引，下次从头建。没取用而积压的二级键超过 memoMaxCells 也丢弃。返回的索引调用者不得改。
 * @template T
 * @param {object} state @param {string} name 索引名 @param {unknown} top 顶层键 @param {() => T} build @param {(index: T, sub: string) => void} patch @returns {T}
 */
export function stateIndex(state, name, top, build, patch) {
  noteRead(top);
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

/** 删 obj[key]，先记撤销。 @param {import('./transaction.mjs').WriteScope} tx @param {Record<string, unknown>} obj @param {string} key @returns {void} */
export function txDelete(tx, obj, key) {
  requireScope(tx && tx.state, tx);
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
  scope.touched.push({ top: topKey, sub, latest: rec.latest, any: rec.any.get(topKey) ?? 0, own: own ?? 0, sweeps: rec.sweeps });
  invalidateTop(scope.state, topKey, sub);
}

/**
 * 状态撤回之后调：逆序把碰过的键恢复成原来的代号。状态已逐字回到事务之前，事务之前建的格照旧可用；事务里建的格记的是事务里发的代号，那些代号不会再发，永远不再命中。
 * 其间代号表清空过的，原来的代号已不全，不能恢复，改为照常作废。索引照样记下要改的二级键（事务里可能取用过）。
 * @param {object} state @param {ReadonlyArray<Touch>} touched
 */
export function undoTouches(state, touched) {
  const rec = recordOf(state);
  for (const { top, sub, latest, any, own, sweeps } of [...touched].reverse()) {
    if (sweeps !== rec.sweeps) { invalidateTop(state, top, sub); continue; }
    markStale(rec, top, sub);
    rec.latest = latest;
    rec.any.set(top, any);
    if (sub === undefined) rec.whole.set(top, own);
    else rec.subs.get(top)?.set(sub, own);
  }
}
