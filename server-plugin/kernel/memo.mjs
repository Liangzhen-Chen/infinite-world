// kernelApi `stateMemo` 与切片失活 `invalidateTop`（卷二 §2.7 kernelApi :509、:573；docs/gemini/kickoff-1125.md:64、:91）。
// 本文件是内核里唯一声明顶层 WeakMap/Map 的模块（L-09 ③）。缓存分片按状态顶层键，可再细到二级键（如实体 id）：每个缓存格记下它依赖的顶层键或二级键的代号快照，
// 命中时比快照；内核写状态时对该顶层键（及写到的二级键）调 invalidateTop，代号 +1，其余顶层键、其余二级键下的格照旧命中。每个 state 的格数有上限（memoMaxCells），超限按插入顺序淘汰。
// 不读墙钟、不用随机数；只按参数与 state 的顶层键代号判，不认任何具体顶层键名。
// 另含依赖声明的闭包 closeInputs 与按名取闭包的 inputsOf（结果挂 engine.inputs，本文件不另存顶层状态）。

import { KernelError } from './errors.mjs';
import { GRAMMAR_TOKENS } from './handles.mjs';

/**
 * state → {whole: 顶层键 → 整体代号（整个顶层键失效时 +1）, any: 顶层键 → 总代号（该顶层键下任何一处失效都 +1，含整体失效）,
 * subs: 顶层键 → (二级键 → 代号，只在该二级键失效时 +1), cells: 缓存键 → {snapshot, value}}。
 * @type {WeakMap<object, {whole: Map<unknown, number>, any: Map<unknown, number>, subs: Map<unknown, Map<unknown, number>>, cells: Map<string, {snapshot: number[], value: any}>}>}
 */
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
  const deps = [];
  for (const p of inputs) {
    if (!Array.isArray(p) || p.length === 0) throw new Error('kernel/memo.mjs: stateMemo inputs must be non-empty path arrays');
    deps.push(p.length > 1 && p[1] !== GRAMMAR_TOKENS.wildcard ? { top: p[0], sub: p[1] } : { top: p[0], sub: undefined });
  }
  return deps;
}

// 缓存键：调用方给的 cache 名 + 依赖路径（同一 cache 名配不同依赖不串格）。
// key 是非空数组（缓存名 + 参数，卷二:509），整体 JSON 序列化，['a,b'] 与 ['a','b'] 不撞键。
// 文本与 JSON.stringify([key, inputs]) 逐字相同，只是依赖那一半取算好的。
const cellKeyOf = (/** @type {ReadonlyArray<unknown>} */ key, /** @type {string} */ inputsText) => `[${JSON.stringify(key)},${inputsText}]`;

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

function requireKey(key) {
  if (!Array.isArray(key) || key.length === 0) throw new Error('kernel/memo.mjs: stateMemo key must be a non-empty array');
}

function recordOf(state) {
  let rec = memos.get(state);
  if (!rec) memos.set(state, (rec = { whole: new Map(), any: new Map(), subs: new Map(), cells: new Map() }));
  return rec;
}

// 依赖快照：依赖整个顶层键的取总代号（任何一处失效都变）；依赖二级键的取 [整体代号, 该二级键代号]（整体失效或该二级键失效才变）。
function snapshotOf(rec, deps) {
  const out = [];
  for (const { top, sub } of deps) {
    if (sub === undefined) out.push(rec.any.get(top) || 0);
    else {
      const table = rec.subs.get(top);
      out.push(rec.whole.get(top) || 0, (table && table.get(sub)) || 0);
    }
  }
  return out;
}

/**
 * 按 (state, key, inputs) 缓存 build() 的结果：命中条件是各依赖的代号与缓存时相同。
 * inputs 是非空的路径数组，每项是路径数组：取 path[0] 为顶层键（如 `[['created']]`）；path[1] 存在且不是通配符时，这条依赖只在整个顶层键失效或该二级键失效时作废
 * （如 `[['created', id]]`）；依赖 [top] 或 [top, '*'] 的格，该顶层键下任何一处失效都作废。
 * 每个 state 的格数有上限（memoMaxCells，装入后生效）：超限按插入顺序淘汰最旧的格；淘汰只让下次读重新 build，不影响结果。
 * state 不是对象时不缓存，直接 build()。返回缓存里的同一个值，调用者不得改它。
 * @template T
 * @param {unknown} state
 * @param {unknown} engine
 * @param {ReadonlyArray<unknown>} key 非空数组：缓存名 + 参数（同一 state 下不同用途互不相混）
 * @param {() => T} build
 * @param {ReadonlyArray<ReadonlyArray<unknown>>} inputs 依赖路径数组（非空）
 * @returns {T}
 */
export function stateMemo(state, engine, key, build, inputs) {
  requireKey(key);
  const { deps, text } = parsedInputs(inputs);
  if (state === null || typeof state !== 'object') return build();
  const rec = recordOf(state);
  const ck = cellKeyOf(key, text);
  const snapshot = snapshotOf(rec, deps);
  const cell = rec.cells.get(ck);
  if (cell && cell.snapshot.length === snapshot.length && cell.snapshot.every((n, i) => n === snapshot[i])) return cell.value;
  const value = build();
  // 重建的格算新格：先删旧位置再插到队尾，淘汰按插入顺序（FIFO）。快照取自 build 之前：build 期间若又写了状态，这格下次读就当过期重算。
  rec.cells.delete(ck);
  if (maxCells !== null) while (rec.cells.size >= maxCells) rec.cells.delete(/** @type {string} */ (rec.cells.keys().next().value));
  rec.cells.set(ck, { snapshot, value });
  return value;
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
  rec.any.set(topKey, (rec.any.get(topKey) || 0) + 1);
  if (sub === undefined) { rec.whole.set(topKey, (rec.whole.get(topKey) || 0) + 1); return; }
  let table = rec.subs.get(topKey);
  if (!table) rec.subs.set(topKey, (table = new Map()));
  if (!table.has(sub) && maxCells !== null && table.size >= maxCells) {
    table.clear();
    rec.whole.set(topKey, (rec.whole.get(topKey) || 0) + 1);
  }
  table.set(sub, (table.get(sub) || 0) + 1);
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

/**
 * 写完作废缓存，并记下范围：撤销时（kernel/transaction.mjs#writeScope）按同样范围再作废一次。
 * 不给 sub 作废整个顶层键；给了 sub（如实体 id）只作废依赖该二级键或整个顶层键的格。
 * @param {import('./transaction.mjs').WriteScope} tx @param {unknown} topKey @param {unknown} [sub] @returns {void}
 */
export function txTouch(tx, topKey, sub) {
  const scope = requireScope(tx && tx.state, tx);
  scope.touched.push({ top: topKey, sub });
  invalidateTop(scope.state, topKey, sub);
}
