// kernelApi 存储函数：运行期黑户判定 kindOfEntity、按路径读写 readPath/writePath（readPathIn 在路径值里按段再取，S2-L）、新建实体 createEntity
// （卷二 §2.6"按路径读写" :493–497；09de055ac:docs/gemini/kickoff-1125.md:90"state.created 改走 kindOfEntity"）。
// 本卡只做这四件（S1-1 卡 A）；事务、存档序列化等其余存储入口由卡 B 补。
// "id 属于哪个 kind"的唯一判断处是 kindOfEntity：先经加载器交入的 kindOfLoaded 查加载期登记，查不到再看运行期新建的 state.created[id]，
// 按各表 entity.idPrefix / entity.singletonIds 匹配（前缀各表互斥，由 rules/load/registry.mjs 建表时核）。别处一律调它。
// 写路径的值：`created.<id>.props.<维度>` 按该 kind 维度表的声明判（checkPropValue：任何登记类型都交公共部件 validate/types.mjs#checkValue 按声明递归核类型、值域、引用、struct 字段，不另写一套）；
// 任何路径的值写入前都须能规范序列化（canonical：非有限数 E-DET-NONFINITE，undefined、函数、稀疏数组等 E-DIM-STRUCT-FIELD），createEntity 的 props 同样逐维度核、同样核可序列化；
// 其余路径的顶层键须在 engine.stateKeys（world/ontology/state-owners.json 的 stateKeys）里登记。
// null 与空串作 ref 目标一律拒（只在声明为 ref 的维度上判）。

import { KernelError } from './errors.mjs';
import { CODE_RE, T, GRAMMAR_TOKENS } from './handles.mjs';
import { requireScope, txSet, txDelete, txTouch } from './memo.mjs';
import { checkValue } from './validate/types.mjs';
import { dimOrNull } from './dimensions.mjs';

// 路径写入时不得作为段的名字（JS 原型链键，不是状态数据）。
const UNSAFE_KEYS = Object.freeze(['__proto__', 'prototype', 'constructor']);

/** @param {any} state @returns {void} */
function requireState(state) {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) {
    throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'state must be a plain object');
  }
}

// 路径实参须是句柄 P 发出的冻结对象 {pattern, segs}（卷二 :536）；裸数组、裸字串一律拒。返回段数组。
/** @param {any} path @returns {readonly any[]} */
function requirePath(path) {
  const ok = path !== null && typeof path === 'object' && !Array.isArray(path) && Object.isFrozen(path)
    && typeof path.pattern === 'string' && Array.isArray(path.segs) && path.segs.length > 0;
  if (!ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'path must be a frozen {pattern, segs} issued by engine.P');
  return path.segs;
}

// 按段读；中途不是对象或没有该键即 undefined。段名运行期才知道，只能按下标取。
function getAt(state, path) {
  let cur = state;
  for (const s of path) {
    if (cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, s)) return undefined;
    cur = cur[s];
  }
  return cur;
}

// 顶层键是否在声明表 stateKeys 里登记（engine.stateKeys 是装配层交入的冻结对象）。
function topKeyRegistered(engine, key) {
  const keys = engine && engine.stateKeys;
  if (keys === null || typeof keys !== 'object') return false;
  return Object.hasOwn(keys, key);
}

// `created.<id>.props.<维度>` 的维度定义；不是该形状返回 undefined，形状对但维度未定义即抛。
// 段名取 handles.mjs 的 STATE_RECORD_SEGS（T.state_record，定义源一处），顶层键还须在 engine.stateKeys 里登记。
// 表头查法只此一处；writePath 经它取表头核值与写锁（rejectLockedProp）。
export function createdPropsDef(engine, state, segs) {
  const [top, id, field, dimension, ...rest] = segs;
  if (rest.length !== 0 || id === undefined || field === undefined || dimension === undefined) return undefined;
  if (top !== T.state_record.created || field !== T.state_record.props) return undefined;
  if (!topKeyRegistered(engine, top)) return undefined;
  return propDefOf(engine, kindOfEntity(engine, state, id), dimension);
}

// 某 kind 的某维度的表头定义；writePath 与 createEntity 逐维度核值共用这一处。未定义即 E-DIM-UNKNOWN-READ。
// 表头 dimensions 与实例维度 instanceDimensions（卷三乙 §2.3 :225、:455 只在实例上有值的维度，如尸体的 ofSpecies；S2-0b）都可写进偏离值。
function propDefOf(engine, kind, dimension) {
  const table = engine && engine.registry && engine.registry.tables instanceof Map ? engine.registry.tables.get(kind) : undefined;
  for (const part of [table && table.dimensions, table && table.instanceDimensions]) {
    if (part !== null && typeof part === 'object' && Object.hasOwn(part, dimension)) return part[dimension];
  }
  throw new KernelError('E-DIM-UNKNOWN-READ', {}, `dimension ${kind}.${dimension}: not defined in the loaded table`);
}

// 维度写入值核对（卷二 §1.2 表头 type/domain；FIX-0B）：按该维度表头声明判，不认维度名。
// 所有登记类型（含 ref、enum、struct、map、list、set、union 的嵌套）都交公共部件 checkValue 按声明递归核（取值域、引用闭合、词表代号、字段必填与多余字段），本函数只先核外形（SHAPE_OF）并拼它要的环境。
// ref：顶层空串一律报 E-DIM-REF-MISSING；顶层 null 在改写时一律报该码（不论 nullable），建档时只收声明了 nullable 的；嵌套的 null 与空串按 checkValue 现有规则（nullable 才收 null，空串不合代号文法）。
// rx：编 RX 需要「该表达式可读哪些维度」的作用域（rxScope.dims），运行期写入口没有（rxScopeOf 只给词表、命名空间、深度上限，维度表因使用处而异），所以不编、只核是字符串（同改前口径），
//     顶层与嵌套一视同仁（textifyRx 把声明里的 rx 换成 string 交 checkValue）。
const isMapObject = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (/** @type {unknown} */ v) => typeof v === 'string';
// 复合值的外形（数组、普通对象或串）：外形就不对的报 E-DIM-DOMAIN-RANGE（FIX-0B 口径），外形对的再交 checkValue 逐层核内部。
/** @type {Readonly<Record<string, (v: unknown) => boolean>>} */
const SHAPE_OF = Object.freeze({
  [T.type.enum]: isText, [T.type.rx]: isText,
  [T.type.set]: Array.isArray, [T.type.list]: Array.isArray, [T.type.curve]: Array.isArray,
  [T.type.map]: isMapObject, [T.type.struct]: isMapObject,
});

/** @typedef {{type?: string, nullable?: boolean, of?: ValueDef, key?: ValueDef, value?: ValueDef, anyOf?: ValueDef[], oneOf?: ValueDef[], fields?: Record<string, ValueDef>}} ValueDef */
/** 声明里的 rx（顶层与嵌套）换成同样可空的 string；每个声明节点只走一次，不改原声明。 @param {ValueDef} def @returns {ValueDef} */
function textifyRx(def) {
  if (!isMapObject(def)) return def;
  if (def.type === T.type.rx) return { type: T.type.string, nullable: def.nullable === true };
  const out = { ...def };
  for (const k of ['of', 'key', 'value']) if (out[k] !== undefined) out[k] = textifyRx(out[k]);
  for (const k of ['anyOf', 'oneOf']) if (Array.isArray(out[k])) out[k] = out[k].map(textifyRx);
  if (isMapObject(out.fields)) out.fields = Object.fromEntries(Object.entries(out.fields).map(([n, f]) => [n, textifyRx(f)]));
  return out;
}

// checkValue 的环境（按需取值，不在每次写入时把表头或词表拷成新 Map）：词表代号索引 engine.vocabIndex 与词表族（engine.vocab.families）、id 归属 kindOf（认不出返回 undefined，不抛，
// 免得 refs 多选一与 union 被提前打断，最后仍由 checkValue 报 E-DIM-REF-MISSING）、各 kind 的维度表、命名 struct 登记（engine.structs.installed）。
function valueEnv(engine, state) {
  const families = Object(Object(engine && engine.vocab).families);
  const tables = engine && engine.registry && engine.registry.tables instanceof Map ? engine.registry.tables : new Map();
  return {
    vocab: { index: engine && engine.vocabIndex instanceof Map ? engine.vocabIndex : new Map(), families: { has: (/** @type {string} */ f) => Object.hasOwn(families, f) } },
    kindOf: (/** @type {string} */ x) => findKind(engine, state, x),
    tableDims: { get: (/** @type {string} */ kind) => { const doc = tables.get(kind); return doc && doc.dimensions ? doc.dimensions : undefined; } },
    namedStructs: engine && engine.structs && engine.structs.installed instanceof Map ? engine.structs.installed : new Map(),
  };
}

// creating：createEntity 建档时为 true——声明了 nullable 的 ref 可取 null（「没有」是已登记的值，如没有上级的组织）；改写（writePath）照旧不收 null。
function checkPropValue(engine, state, def, value, segs, creating = false) {
  if (!def || typeof def !== 'object') return;
  const missing = value === null ? !(creating && def.nullable === true) : typeof value === 'string' && value.length === 0;
  if (def.type === T.type.ref && missing) {
    throw new KernelError('E-DIM-REF-MISSING', {}, 'null or empty string cannot be a ref target');
  }
  /** @type {{code: string, want?: unknown} | null} */
  let bad = null;
  if (value !== null && Object.hasOwn(SHAPE_OF, def.type) && !SHAPE_OF[def.type](value)) bad = { code: 'E-DIM-DOMAIN-RANGE', want: def.type };
  else checkValue(textifyRx(def), value, valueEnv(engine, state), { path: '' }, (e) => { if (bad === null) bad = /** @type {{code: string, want?: unknown}} */ (e); });
  if (bad !== null) throw new KernelError(bad.code, {}, `${segs.join(GRAMMAR_TOKENS.pathSep)}: value ${JSON.stringify(value)} does not fit ${String(bad.want)}`);
}

// 模式的 `*` 段下标（卷二 :536 模式文法，段分隔与通配符取 handles.mjs 的 GRAMMAR_TOKENS）。
/** @param {string} pattern @returns {number[]} */
function wildcardIndexes(pattern) {
  return pattern.split(GRAMMAR_TOKENS.pathSep).flatMap((seg, i) => (seg === GRAMMAR_TOKENS.wildcard ? [i] : []));
}

/**
 * 拒写已终止实体（卷二 :554「自这一步起对该实体的写入一律拒写」、:585 内核自己读 state.terminated、勘误 1126s20）：
 * 路径的某个 `*` 段是已有终止标记的实体 id 即 E-TERM-RESIDUE。终止标记路径未登记（engine.P 没有 terminated 成员）时世界里不可能有标记，无可拒。只读。
 * @param {any} engine @param {any} state @param {{pattern: string, segs: readonly any[]}} path
 */
function rejectTerminated(engine, state, path) {
  const mark = engine.P.terminated;
  if (typeof mark !== 'function') return;
  for (const i of wildcardIndexes(path.pattern)) {
    if (getAt(state, mark(path.segs[i]).segs) !== undefined) {
      throw new KernelError('E-TERM-RESIDUE', CODE_RE.test(path.segs[i]) ? { entity: path.segs[i] } : {}, `entity ${JSON.stringify(path.segs[i])} is terminated: writes rejected`);
    }
  }
}

// 登记模式（state-owners.json 的 pathTypes，装配层原样放在 engine.docData.owners）；未登记即 E-PATH-UNDECLARED。
/** @param {any} engine @param {string} pattern */
function requirePattern(engine, pattern) {
  const types = engine && engine.docData && engine.docData.owners ? engine.docData.owners.pathTypes : undefined;
  if (typeof pattern !== 'string' || types === null || typeof types !== 'object' || !Object.hasOwn(types, pattern)) {
    throw new KernelError('E-PATH-UNDECLARED', {}, `pattern ${JSON.stringify(pattern)}: not registered in pathTypes`);
  }
  return pattern.split(GRAMMAR_TOKENS.pathSep);
}

/**
 * 按登记模式列出 state 里现有的路径（S2-0a；终止协议的去留表、状态实例清除与残留核对用）：`*` 段遍历该处的键，
 * fixed 给的 `*` 段（键是第几个 `*` 段，从 0 起，与 keyKinds 的项同序）只取那一个值。返回 [{segs, keys, value}]（keys 是各 `*` 段的取值），按键名排序，冻结。只读、不碰缓存。
 * @param {any} engine @param {any} state @param {string} pattern @param {Readonly<Record<number, string>>} fixed
 * @returns {ReadonlyArray<{segs: readonly string[], keys: readonly string[], value: any}>}
 */
export function matchPaths(engine, state, pattern, fixed) {
  requireState(state);
  const parts = requirePattern(engine, pattern);
  /** @type {Array<{segs: readonly string[], keys: readonly string[], value: any}>} */
  const out = [];
  /** @param {any} cur @param {number} i @param {string[]} segs @param {string[]} keys 已走过的 `*` 段取值 */
  const walk = (cur, i, segs, keys) => {
    if (i === parts.length) { out.push(Object.freeze({ segs: Object.freeze([...segs]), keys: Object.freeze([...keys]), value: cur })); return; }
    if (cur === null || typeof cur !== 'object' || Array.isArray(cur)) return;
    const wild = parts[i] === GRAMMAR_TOKENS.wildcard;
    const next = !wild ? [parts[i]] : Object.hasOwn(fixed, keys.length) ? [fixed[keys.length]] : Object.keys(cur).sort();
    for (const k of next) if (Object.hasOwn(cur, k)) walk(cur[k], i + 1, [...segs, k], wild ? [...keys, k] : keys);
  };
  walk(state, 0, [], []);
  return Object.freeze(out);
}

/**
 * 按登记模式整条删除一条路径（S2-0a；卷二 :562 去留表「整条删除路径，只删不改值」、:557 清状态实例；执行者是终止协议）：
 * segs 须合模式（非 `*` 段逐字相同、`*` 段为非空串）；删去叶子后，删空的上级对象一并删去（顶层键保留）；写完作废顶层键缓存。
 * 与 writePath 同核终止标记（卷二 :554、:558：终止之后对该实体名下路径无人能写，删同此）；终止协议在写标记之前删，不受影响。
 * @param {any} engine @param {any} state @param {string} pattern @param {readonly string[]} segs @param {any} tx
 */
export function deleteMatch(engine, state, pattern, segs, tx) {
  requireState(state);
  requireScope(state, tx);
  const parts = requirePattern(engine, pattern);
  const ok = Array.isArray(segs) && segs.length === parts.length && segs.every((s, i) => typeof s === 'string' && s.length > 0
    && !UNSAFE_KEYS.includes(s) && (parts[i] === GRAMMAR_TOKENS.wildcard ? s !== GRAMMAR_TOKENS.wildcard : s === parts[i]));
  if (!ok) throw new KernelError('E-DIM-ID-FORMAT', {}, `segments do not fit pattern ${JSON.stringify(pattern)}`);
  // 撤终止标记本身（复生，rules/lifecycle/terminate.mjs#revive）是唯一能落在已终止实体上的删除。
  if (pattern !== engine.P.terminated?.(GRAMMAR_TOKENS.wildcard).pattern) rejectTerminated(engine, state, { pattern, segs });
  deleteAt(state, segs, tx);
}

/** 已核过的路径或路径值内的映射项，删空一并收起。 @param {object} state @param {readonly string[]} segs @param {import('./transaction.mjs').WriteScope} tx */
function deleteAt(state, segs, tx) {
  /** @type {any[]} */
  const chain = [state];
  for (let i = 0; i < segs.length - 1; i++) {
    const cur = chain[i];
    if (cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, segs[i])) return;
    chain.push(cur[segs[i]]);
  }
  const parent = chain[segs.length - 1];
  if (parent === null || typeof parent !== 'object' || !Object.hasOwn(parent, segs[segs.length - 1])) return;
  txDelete(tx, parent, segs[segs.length - 1]);
  for (let i = segs.length - 1; i > 1; i--) {
    const obj = chain[i];
    if (obj === null || typeof obj !== 'object' || Object.keys(obj).length > 0) break;
    txDelete(tx, chain[i - 1], segs[i - 1]);
  }
  txTouch(tx, segs[0], segs.length > 1 ? segs[1] : undefined);
}

/** 新建空 state：只含登记写者为本模块的顶层键（created）；别的顶层键由各自登记写者的 init 函数写入。 @returns {{created: Record<string, any>}} */
export function newState() {
  return { created: {} };
}

/**
 * `id 属于哪个 kind`（唯一判断处）：加载期登记的 id 经 kindOfLoaded；运行期新建的实体（state.created.<id> 有偏离行）按登记前缀 / 单例 id 匹配。
 * 两处都认不出 E-DIM-REF-MISSING。state 非对象、id 非字符串或空串一律抛，不放行。只读。
 * @param {{registry: {kindIds: Map<string, {idPrefix?: readonly string[], singletonIds?: readonly string[]}>, kindOfLoaded?: (id: string) => string | undefined}}} engine
 * @param {any} state
 * @param {string} id
 * @returns {string}
 */
export function kindOfEntity(engine, state, id) {
  const kind = findKind(engine, state, id);
  if (kind === undefined) throw new KernelError('E-DIM-REF-MISSING', CODE_RE.test(id) ? { entity: id } : {}, `id ${JSON.stringify(id)}: not loaded and not a created entity`);
  return kind;
}

/** kindOfEntity 的查找本体：两处都认不出返回 undefined（写入核对的 env.kindOf 用），入参或登记不对照样抛。 @param {Parameters<typeof kindOfEntity>[0]} engine @param {{created?: unknown}} state @param {string} id @returns {string | undefined} */
function findKind(engine, state, id) {
  requireState(state);
  if (typeof id !== 'string' || id.length === 0) throw new KernelError('E-DIM-ID-FORMAT', {}, 'id must be a non-empty string');
  const reg = engine && engine.registry;
  if (!reg || typeof reg.kindOfLoaded !== 'function') throw new KernelError('E-DIM-REF-MISSING', {}, 'registry.kindOfLoaded is required');
  const known = reg.kindOfLoaded(id);
  if (known !== undefined) return known;
  const made = state.created !== null && typeof state.created === 'object' && Object.hasOwn(state.created, id);
  if (made && reg && reg.kindIds instanceof Map) {
    for (const [kind, rec] of reg.kindIds) {
      const prefixes = Array.isArray(rec.idPrefix) ? rec.idPrefix : [];
      const singles = Array.isArray(rec.singletonIds) ? rec.singletonIds : [];
      if (prefixes.some((p) => id.startsWith(p)) || singles.includes(id)) return kind;
    }
  }
  return undefined;
}

/**
 * kernelApi `readPath(state, path)`（卷二 :535–:536）：按路径段读取（没有即 undefined）。path 须是句柄 P 发出的路径。不写状态、不碰缓存。
 * @template {string} P
 * @param {any} state
 * @param {import('./types.d.ts').StatePath<P>} path
 * @returns {any}
 */
export function readPath(state, path) {
  requireState(state);
  return getAt(state, requirePath(path));
}

/**
 * kernelApi `readPathIn(state, path, keys)`（卷二 :535「按路径读（readPath 及按段取值）唯一定义在本文件」；S2-L 主会话裁定【2】丙）：先按登记路径 path 读，
 * 再在读到的值（pathTypes 所指命名 struct 的 map 值，卷二:257 词表代号段收进 struct、不进路径）里依次按 keys 各段往下取；任一处不是对象或没有该键即 undefined，与 readPath 同口径。
 * 不认任何具体状态键或 struct，对任何登记路径都适用。keys 须是非空串数组，否则 E-DIM-ID-FORMAT。不写状态、不碰缓存。
 * @template {string} P
 * @param {any} state
 * @param {import('./types.d.ts').StatePath<P>} path
 * @param {readonly string[]} keys
 * @returns {any}
 */
export function readPathIn(state, path, keys) {
  if (!Array.isArray(keys) || keys.some((k) => typeof k !== 'string' || k.length === 0)) throw new KernelError('E-DIM-ID-FORMAT', {}, 'readPathIn: keys must be non-empty strings');
  return getAt(readPath(state, path), keys);
}

/**
 * kernelApi `writePath(state, path, value, tx)`（卷二 :535–:538）：按路径段写入；写完只作废依赖 path[0]（有第二段时再限到 path[1]）的缓存。engine 取自 tx.engine。
 * path 须是 tx.engine.P 发出的（P.issued 核来路，裸数组、手搓对象、别的 engine 发的一律拒）。
 * `created.<id>.props.<维度>` 的值按该维度表头声明判（checkPropValue：任何类型按声明递归核）；其余路径的顶层键须已登记。任何路径的值都须能规范序列化（canonical：非有限数 E-DET-NONFINITE，嵌套 undefined 等 E-DIM-STRUCT-FIELD）。
 * @template {string} P
 * @param {any} state
 * @param {import('./types.d.ts').StatePath<P>} path
 * @param {any} value
 * @param {any} tx writeScope 给的作用域
 * @param {string} [member] 仅限登记了 memberKinds 的 opaque 映射。按内容键增量写一项，null 删项。内容引用不属于路径主体。
 * @returns {void}
 */
export function writePath(state, path, value, tx, member) {
  requireState(state);
  requireScope(state, tx);
  const engine = tx.engine;
  const base = requirePath(path);
  if (!engine || !engine.P || typeof engine.P.issued !== 'function' || !engine.P.issued(path)) {
    throw new KernelError('E-PATH-UNDECLARED', {}, 'path was not issued by this engine.P');
  }
  const segs = member === undefined ? base : [...base, member];
  for (const s of segs) {
    if (typeof s !== 'string' || s.length === 0) throw new KernelError('E-DIM-ID-FORMAT', {}, 'path segments must be non-empty strings');
    if (UNSAFE_KEYS.includes(s)) throw new KernelError('E-DIM-ID-FORMAT', {}, `unsafe path segment ${JSON.stringify(s)}`);
    if (s === GRAMMAR_TOKENS.wildcard) throw new KernelError('E-DIM-ID-FORMAT', {}, 'a wildcard is not a writable path segment');
  }
  // 写入值须是存档数据：任何路径、任何嵌套深度都要能规范序列化（canonical：NaN、±Infinity 是 E-DET-NONFINITE；undefined、函数、稀疏数组等是 E-DIM-STRUCT-FIELD），不等存档时才毁档（FIX-0B）。
  requireData(value);
  rejectTerminated(engine, state, path);
  const def = createdPropsDef(engine, state, base);
  if (def !== undefined) { checkPropValue(engine, state, def, value, base); rejectLockedProp(engine, state, path.pattern, base, def); }
  else if (!topKeyRegistered(engine, segs[0])) throw new KernelError('E-PATH-UNDECLARED', {}, `top-level state key ${JSON.stringify(segs[0])}: not registered in stateKeys`);
  const kinds = engine.stateKeys[base[0]]?.memberKinds?.[path.pattern];
  if (member !== undefined || kinds !== undefined) {
    if (!Array.isArray(kinds) || !engine.docData.owners.pathTypes[path.pattern].startsWith('opaque:')) {
      throw new KernelError('E-PATH-UNDECLARED', {}, `not an entity map: ${path.pattern}`);
    }
    if (member === undefined || !kinds.includes(kindOfEntity(engine, state, member))) throw new KernelError('E-DIM-REF-MISSING', {}, `invalid member kind for ${path.pattern}`);
    const map = getAt(state, base);
    if (map !== undefined && !isPlainObject(map)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `expected a map at ${path.pattern}`);
    if (value === null) return deleteAt(state, segs, tx);
  }
  let cur = state;
  for (let i = 0; i < segs.length - 1; i++) {
    const s = segs[i];
    const next = Object.hasOwn(cur, s) ? cur[s] : undefined;
    if (next === null || typeof next !== 'object') txSet(tx, cur, s, {});
    cur = cur[s];
  }
  txSet(tx, cur, segs[segs.length - 1], value);
  txTouch(tx, segs[0], segs.length > 1 ? segs[1] : undefined);
}

/**
 * 写者表（state-owners stateKeys.<top>.writers，卷二 §2.7 :815、:828）里与 rest 逐段全等的那条登记的改写写者：没有这条登记即 undefined，
 * rewrite:null 即无改写写者（只许建行首写）。只读登记，不认维度名；fact.set 的专属写者判据（transaction.mjs#rejectDedicated）与写锁同用这一处。
 * @param {{stateKeys?: unknown}} engine @param {string} top @param {readonly string[]} rest @returns {string | null | undefined}
 */
export function rewriteOf(engine, top, rest) {
  // 键与 rest 逐段全等 ⇔ 键等于 rest 以段分隔符相连（段内不含分隔符；含的段本就不可能匹配）：直接按键查，不逐键切分（每次属性写都要走这里）。
  const writers = Object(Object(Object(engine.stateKeys)[top]).writers);
  const k = rest.join(GRAMMAR_TOKENS.pathSep);
  if (rest.some((s) => s.includes(GRAMMAR_TOKENS.pathSep)) || !Object.hasOwn(writers, k)) return undefined;
  const w = writers[k];
  return typeof w === 'string' ? w : Object(w).rewrite;
}

// created.<id>.props.<维度> 的两道写锁（SLIM-1A；只读表头与写者表，不认维度名，所有写路径同在 writePath 一处拦）：
// ① 表头带 derived 且未声明 allowExplicit 的派生维度不收偏离值（卷二:349、:108，E-DIM-DERIVED-WRITTEN）；
// ② 写者表为该维度登了具体键且 rewrite:null 的（出生、物种、出身等一次定下的量）：只在该实体该维度此刻读不出任何有效值时放行首写
//    （偏离行、实体行或模板行、类别行、表默认都没有；判据即 kernel/dimensions.mjs#dimOrNull，与建档补全 rules/body/person.mjs 的「读不出才写」同一函数），
//    已有值（含加载期实体行、模板实例行上的值）再写即拒（E-EFF-PARAM，沿用 FIX-0B 码）。本事务内先前的写由偏离行直接看出（读入口缓存到提交才作废）。
/**
 * @param {Parameters<typeof kindOfEntity>[0] & {stateKeys?: unknown}} engine @param {unknown} state @param {string} pattern @param {readonly string[]} segs
 * @param {{derived?: unknown, allowExplicit?: unknown}} def
 */
function rejectLockedProp(engine, state, pattern, segs, def) {
  const where = segs.join(GRAMMAR_TOKENS.pathSep);
  if (def.derived !== undefined && def.allowExplicit !== true) throw new KernelError('E-DIM-DERIVED-WRITTEN', {}, `${where}: derived dimension takes no deviation value`);
  const [top, ...rest] = pattern.split(GRAMMAR_TOKENS.pathSep);
  const dimension = segs[segs.length - 1];
  if (rewriteOf(engine, top, [...rest.slice(0, -1), dimension]) !== null) return;
  const id = segs[1];
  if (getAt(state, segs) !== undefined || dimOrNull(engine, state, kindOfEntity(engine, state, id), id, dimension) !== null) {
    throw new KernelError('E-EFF-PARAM', {}, `${where}: no rewrite writer registered (rewrite:null), fixed once it has a value`);
  }
}

/**
 * kernelApi `createEntity(state, id, kind, props, tx)`（卷二 :535）：写 state.created[id] = {kind, props}；写完只作废依赖 created.<id> 与依赖整个 created 的缓存。engine 取自 tx.engine。
 * 核对：kind 已登记、id 带该 kind 的前缀（或在它的 singletonIds 里）、id 未被占用（加载期登记与 created 都查）；任一不合即抛。
 * @param {any} state
 * @param {string} id
 * @param {string} kind
 * @param {any} props
 * @param {any} tx writeScope 给的作用域
 * @param {string} [template] 模板实体 id（卷二:131 实例的实体行即其模板）；给了就记进 created 记录的 template 字段，dim 读值时当实体行用
 * @returns {void}
 */
export function createEntity(state, id, kind, props, tx, template) {
  requireState(state);
  requireScope(state, tx);
  const engine = tx.engine;
  if (typeof id !== 'string' || id.length === 0) throw new KernelError('E-DIM-ID-FORMAT', {}, 'id must be a non-empty string');
  const reg = engine && engine.registry;
  const rec = reg && reg.kindIds instanceof Map ? reg.kindIds.get(kind) : undefined;
  if (!rec) throw new KernelError('E-DIM-REF-MISSING', CODE_RE.test(kind) ? { entity: kind } : {}, `kind ${JSON.stringify(kind)}: not registered`);
  const prefixes = Array.isArray(rec.idPrefix) ? rec.idPrefix : [];
  const singles = Array.isArray(rec.singletonIds) ? rec.singletonIds : [];
  if (!prefixes.some((p) => id.startsWith(p)) && !singles.includes(id)) {
    throw new KernelError('E-DIM-ID-FORMAT', CODE_RE.test(id) ? { entity: id } : {}, `id ${JSON.stringify(id)}: does not carry a prefix of kind ${kind}`);
  }
  if (typeof reg.hasLoaded !== 'function') throw new KernelError('E-DIM-REF-MISSING', {}, 'registry.hasLoaded is required');
  if (reg.hasLoaded(id)) throw new KernelError('E-DIM-ID-DUPLICATE', CODE_RE.test(id) ? { entity: id } : {}, `id ${id}: already a loaded entity`);
  if (state.created !== null && typeof state.created === 'object' && Object.hasOwn(state.created, id)) {
    throw new KernelError('E-DIM-ID-DUPLICATE', CODE_RE.test(id) ? { entity: id } : {}, `id ${id}: already created`);
  }
  // props 的每个维度值与 writePath 写 created.<id>.props.<维度> 走同一套：按表头声明逐维度核（checkPropValue），且须能规范序列化。先核后写，坏值不落一笔。
  if (!isPlainObject(props)) throw new KernelError('E-DIM-STRUCT-FIELD', CODE_RE.test(id) ? { entity: id } : {}, `createEntity ${id}: props must be a plain object`);
  requireData(props);
  for (const dimension of Object.keys(props)) {
    checkPropValue(engine, state, propDefOf(engine, kind, dimension), props[dimension], [T.state_record.created, id, T.state_record.props, dimension], true);
  }
  if (state.created === null || typeof state.created !== 'object') txSet(tx, state, 'created', {});
  txSet(tx, state.created, id, template === undefined ? { kind, props } : { kind, props, template });
  txTouch(tx, 'created', id);
}

/**
 * kernelApi `createdInTx(state, id, tx)`：id 是否是本写入作用域里新建的实体（撤销记录里 state.created.<id> 原先没有，且 id 不是加载期实体——
 * 加载期实体首次写偏离值时也会留下同样的记录）。只读撤销记录，不进 state 与 saveDigest；作用域撤回即随记录截断。
 * @param {any} state @param {string} id @param {any} tx writeScope 给的作用域 @returns {boolean}
 */
export function createdInTx(state, id, tx) {
  const scope = requireScope(state, tx);
  if (scope.engine.registry.hasLoaded(id)) return false;
  return scope.undo.some((u) => u.obj === state.created && u.key === id && !u.had);
}

/**
 * kernelApi `setEntityProp(state, id, field, value, tx)`（卷二 :538 写者委托、:813 `created.*.props.*` 写者为本模块）：
 * 写已建实体的一个维度值；路径由 tx.engine.P 发出，值按该维度声明核（走 writePath）。
 * @param {any} state
 * @param {string} id
 * @param {string} field 维度键
 * @param {any} value
 * @param {any} tx writeScope 给的作用域
 * @returns {void}
 */
export function setEntityProp(state, id, field, value, tx) {
  const { P } = tx.engine;
  writePath(state, P.created_props(id, field), value, tx);
}

// ---- 卡 B2：规范序列化（存档摘要、分片内容寻址与复演比对共用这一种写法）----

const isPlainObject = (/** @type {any} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

/** @param {unknown} v */
function notData(v) {
  const code = typeof v === 'number' ? 'E-DET-NONFINITE' : 'E-DIM-STRUCT-FIELD';
  return new KernelError(code, {}, `canonical: not save data (${v === null ? 'null' : Array.isArray(v) ? 'sparse array' : typeof v})`);
}

/** 是不是存档数据：与 canonical 收的完全相同，只判不拼文本。 @param {unknown} v @returns {boolean} */
function isData(v) {
  if (typeof v === 'number') return Number.isFinite(v);
  if (v === null || typeof v !== 'object') return v === null || typeof v === 'string' || typeof v === 'boolean';
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i += 1) if (!Object.hasOwn(v, i) || !isData(v[i])) return false;
    return true;
  }
  if (!isPlainObject(v)) return false;
  for (const k of Object.keys(v)) if (!isData(Reflect.get(v, k))) return false;
  return true;
}

/** 写入前核值须是存档数据；不是的交 canonical 报它的错误码。 @param {unknown} v */
function requireData(v) {
  if (!isData(v)) canonical(v);
}

/**
 * 规范序列化（卷二十七 :545 唯一序列化；卷一:643 指本文件；S1-1 卡 B2 存档用）：
 * null、布尔、字串、有限数照 JSON 写法；数组按下标；普通对象按键名 UTF-16 码元升序；无空白。
 * 其余（undefined、函数、非有限数、稀疏数组、非普通对象）不是存档数据，抛错，不静默略去。
 * known（可选）：已知的「顶层对象的成员值 → 它的规范文本」，按对象身份取用，省得同一份内容再序列化一遍；调用方保证文本就是该值此刻的 canonical。只用于 value 的直接成员。
 * @param {unknown} value @param {ReadonlyMap<unknown, string>} [known]
 * @returns {string}
 */
export function canonical(value, known) {
  if (Array.isArray(value)) {
    const parts = [];
    for (let i = 0; i < value.length; i++) {
      if (!Object.hasOwn(value, i)) throw notData(value);
      parts.push(canonical(value[i]));
    }
    return `[${parts.join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    if (!isPlainObject(value)) throw notData(value);
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${known?.get(value[k]) ?? canonical(value[k])}`).join(',')}}`;
  }
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  throw notData(value);
}
