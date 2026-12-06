// 横切入口 dim / modified 的最小版（S1-1 卡 A；卷二 §2.1 :436、§2.2 :445）。
// dim 只给基值，取值顺序：state.created[id].props（偏离行）→ 实体行 rows[created[id].template ?? id] 及其 extends 链 → 按 precedenceGroups 排定的所属类别行（含 classesFrom，与 classRowsOf 同一口径）→ 表默认值 def.default；
// 都没有即抛错（不给缺省；不抛的判定版 dimOrNull 返回 null，FIX-0C）。结果缓存在这份 state 上（kernel/memo.mjs），只依赖 state.created[该实体 id]（偏离行与模板记录；classesFrom 读的也是同一实体的偏离行）：实体行、模板行、类别行与表默认值是加载期数据、不入依赖，所以写别的实体不会让这格重算。
// modified = dim 后依次过 engine.modifierSources（冻结数组；空数组即零个修正项；不是数组即抛，不兜底）。来源的统一调用口径是 source(value, ctx)，
// ctx = {engine, state, kind, id, dimension}；一元函数忽略多余实参或直接用 ctx 都行。本卡不实现九步管线与来源解析（卡 B 起再补）。
// 只按登记数据判，不认任何具体 kind、维度或 id。

import { KernelError } from './errors.mjs';
import { T, GRAMMAR_TOKENS } from './handles.mjs';
import { stateMemo, inputsFor, inputsOf, frozenTable, noteRead } from './memo.mjs';
import { fixedUnits, fixedCurveAt } from './det-math.mjs';

const DIM_MEMO = 'kernel/dimensions.mjs#dim';
// dim 的依赖节点名前缀：全部 kind 同用下面这一条通配声明。
const DIM_NODE = 'dim:';
/**
 * dim 的依赖声明（卷二 :509–:513；装配层收齐交 memo.mjs#closeInputs）：任一 kind 只依赖 state.created 下的实体记录
 * （实体行、类别行与表默认值是加载期数据）。声明里的通配段是「被读的那个实体」：dimOrNull 取缓存时把它换成具体实体 id，一格只随该实体的记录失效。段名取 handles.mjs（T.state_record、GRAMMAR_TOKENS.wildcard，定义源一处）。
 */
export const DIM_DECL = Object.freeze({
  node: `${DIM_NODE}${GRAMMAR_TOKENS.wildcard}`,
  own: Object.freeze([Object.freeze([T.state_record.created, GRAMMAR_TOKENS.wildcard])]),
  uses: Object.freeze([]),
});

/**
 * 读一个实体的任何维度依赖什么（冻结，同样的参数给同一个对象）：只有该实体自己的记录。由 dim 读数推出的缓存，读了哪几个实体就记哪几个的，
 * 不必依赖整个 created（那样任何人走一步都会让它作废）。
 * @param {Record<string, unknown>} engine @param {string} id @returns {ReadonlyArray<ReadonlyArray<string>>}
 */
export function dimInputsOf(engine, id) {
  return inputsFor(inputsOf(engine, DIM_DECL.node), id);
}

/** @param {{registry: {tables: Map<string, Record<string, any>>}}} engine @param {string} kind @returns {Record<string, any>} */
function tableDoc(engine, kind) {
  const doc = engine && engine.registry && engine.registry.tables instanceof Map ? engine.registry.tables.get(kind) : undefined;
  if (!doc) throw new KernelError('E-DIM-REF-MISSING', {}, `kind ${JSON.stringify(kind)}: no dimension table`);
  return doc;
}

// 偏离行（state.created[id].props）；没有即 undefined。
function createdProps(state, id) {
  noteRead('created', id);
  const row = state !== null && typeof state === 'object' && state.created !== null && typeof state.created === 'object' ? state.created[id] : undefined;
  return row !== null && typeof row === 'object' && row.props !== null && typeof row.props === 'object' ? row.props : undefined;
}

// 实例的实体行 id：运行期新建实体记了 template 就取模板实体行（卷二:131），否则就是它自己。
function rowId(state, id) {
  noteRead('created', id);
  const rec = state !== null && typeof state === 'object' && state.created !== null && typeof state.created === 'object' && Object.hasOwn(state.created, id) ? state.created[id] : undefined;
  return rec !== null && typeof rec === 'object' && typeof rec.template === 'string' ? rec.template : id;
}

/**
 * 运行期新建实体记的模板行 id；没记模板（手写实体行、不存在）即 null。只读。kernelApi templateOf。
 * @param {object} state @param {string} id @returns {string | null}
 */
export function templateOf(state, id) {
  const row = rowId(state, id);
  return row === id ? null : row;
}

// 实体的手写类别（实体行的 classes 数组）；没有即空数组。
function rowClasses(row) {
  return row !== null && typeof row === 'object' && Array.isArray(row.classes) ? row.classes : [];
}

// 依次查偏离行、rowChain 给的各行（实体行及其 extends 链 → 按 precedenceGroups 排定的所属类别行，含 classesFrom 所指行的类别，卷二:150 取值算法；FIX-0B）、
// 表默认值；第一个有该维度的即取，返回 {value, source}（source 是取值来自哪一级，标记表 T.fact_source：实体行链上的行记 entity_row，类别行记 category_row）。
// 读的正是表头 classesFrom 那一维时只查实体行链，不再经 classesFrom 展开（否则自引用）。都没有、或要展开类别而 classesFrom 本身读不到，返回 null
// （FIX-0C：读不到不抛，由 dim 抛、dimOrNull 返回 null）。
function findBase(engine, state, kind, id, dimension) {
  const doc = tableDoc(engine, kind);
  const props = createdProps(state, id);
  if (props && Object.hasOwn(props, dimension)) return { value: props[dimension], source: T.fact_source.created_row };
  const { own, ranked } = rowChain(engine, state, kind, doc, id, dimension !== doc.classesFrom);
  for (const [, row] of own) if (row !== null && typeof row === 'object' && Object.hasOwn(row, dimension)) return { value: row[dimension], source: T.fact_source.entity_row };
  const classRows = ranked();
  if (classRows === null) return null;
  for (const [, row] of classRows) if (row !== null && typeof row === 'object' && Object.hasOwn(row, dimension)) return { value: row[dimension], source: T.fact_source.category_row };
  const defs = doc.dimensions !== null && typeof doc.dimensions === 'object' ? doc.dimensions : {};
  const def = Object.hasOwn(defs, dimension) ? defs[dimension] : undefined;
  if (def !== null && typeof def === 'object' && Object.hasOwn(def, 'default')) return { value: def.default, source: T.fact_source.table_default };
  return null;
}

// 读不到的错误（E-DIM-UNKNOWN-READ）：dim 与 classRowsOf 共用。
const unknownRead = (/** @type {string} */ kind, /** @type {string} */ id, /** @type {string} */ dimension) => new KernelError('E-DIM-UNKNOWN-READ', {}, `${kind}.${dimension} of ${JSON.stringify(id)}: no created value, entity row, class row or table default`);

/**
 * kernelApi `dim(engine, state, kind, id, dimension)`（卷二 §2.1 :436、§2.2 :445）：基值，不经修正；返回 Fact（卷二 :484，本卡给 known/applicable/current 为 true 的形状）。
 * 按实体 id 缓存在这份 state 上（stateMemo，依赖 [created, id]）。
 * @param {any} engine @param {any} state @param {string} kind @param {string} id @param {string} dimension
 * @returns {{known: true, applicable: true, value: any, source: string, current: true}}
 */
export function dim(engine, state, kind, id, dimension) {
  const fact = dimOrNull(engine, state, kind, id, dimension);
  if (fact === null) throw unknownRead(kind, id, dimension);
  return fact;
}

/** 加载期数据读出的基值：按 (登记表, 种类, 维度, 实体) 直查（读不到的 null 也记，报错的不记）。 @param {object} registry @param {string} kind @param {string} id @param {string} dimension @param {() => ReturnType<typeof dimOrNull>} build */
function loadedDim(registry, kind, id, dimension, build) {
  const table = /** @type {Map<string, Map<string, Map<string, ReturnType<typeof dimOrNull>>>>} */ (frozenTable(registry, DIM_MEMO));
  let byDim = table.get(kind);
  if (byDim === undefined) table.set(kind, (byDim = new Map()));
  let byId = byDim.get(dimension);
  if (byId === undefined) byDim.set(dimension, (byId = new Map()));
  let fact = byId.get(id);
  if (fact === undefined) byId.set(id, (fact = build()));
  return fact;
}

/**
 * dim 的不抛版（FIX-0C 开局性能：「读不到就抛再捕」改为判定）：取值顺序与 dim 相同；四级都没有返回 null，别的错误（如 kind 无表）照抛。
 * 与 dim 共用同一缓存格（stateMemo），读不到的结果也缓存，随 state.created[id] 写入失效。
 * @param {Parameters<typeof dim>[0]} engine @param {Parameters<typeof dim>[1]} state @param {string} kind @param {string} id @param {string} dimension
 * @returns {ReturnType<typeof dim> | null}
 */
export function dimOrNull(engine, state, kind, id, dimension) {
  const build = () => {
    const got = findBase(engine, state, kind, id, dimension);
    return got === null ? null : Object.freeze({ known: true, applicable: true, value: got.value, source: got.source, current: true });
  };
  // 这个实体在 state 里没有记录时，读到的全是加载期数据（实体行、类别行、表默认值），按装配期冻结的登记表记，不随 state 变；一有记录就改按 state 记。
  const created = state !== null && typeof state === 'object' ? state.created : undefined;
  noteRead('created', id);
  const registry = engine && engine.registry;
  if (created !== null && typeof created === 'object' && !Object.hasOwn(created, id) && Object.isFrozen(registry)) return loadedDim(registry, kind, id, dimension, build);
  // 实体 id 已在依赖里（dimInputsOf），同一格只属于这个实体，键里不必再写一遍。
  // 声明的通配段换成被读的实体 id：dim 只读 state.created[id]（偏离行、template；classesFrom 的目标行与实体行、类别行都是加载期数据），不读别的运行期实体。
  return stateMemo(state, engine, [DIM_MEMO, kind, dimension], build, dimInputsOf(engine, id));
}

/**
 * kernelApi `modified(engine, state, kind, id, dimension)`（卷二 §2.1 :436）：dim 后依次过 engine.modifierSources。
 * 空数组即零个修正项（value 等于 base）；engine.modifierSources 不是数组即 E-DIM-STRUCT-FIELD（装配层须显式交，不兜底）。返回 Fact，另带 base（dim 的 value）。每个来源以 source(value, ctx) 调用，ctx = {engine, state, kind, id, dimension}。
 * @param {any} engine @param {any} state @param {string} kind @param {string} id @param {string} dimension
 * @returns {any}
 */
export function modified(engine, state, kind, id, dimension) {
  if (!Array.isArray(engine !== null && typeof engine === 'object' ? engine.modifierSources : undefined)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.modifierSources must be an array');
  const fact = dim(engine, state, kind, id, dimension);
  return modifiedWith(engine, state, kind, id, dimension, fact.value, Object.freeze([]), fact);
}

/**
 * 读入口合成派生项的求值（卷四 B-5a、B-7）：基值 base 先加上读入口现场合成的 add 项 terms（数值，按序相加），再依次过 engine.modifierSources（同 modified 的调用口径）。
 * modified 即 terms 为空、base 取 dim 值的这一种；读入口（如 bodyView 的能力值）没有维度行可读时直接交基值。返回 Fact，另带 base。
 * engine.modifierSources 不是数组、来源不是函数、terms 不是数值数组即 E-DIM-STRUCT-FIELD（不兜底）。
 * @param {any} engine @param {any} state @param {string} kind @param {string} id @param {string} dimension @param {any} base @param {ReadonlyArray<number>} terms
 * @param {{source?: string}} [fact] 基值来自 dim 时交 dim 的 Fact（带取值来源）
 * @returns {any}
 */
export function modifiedWith(engine, state, kind, id, dimension, base, terms, fact) {
  const sources = engine !== null && typeof engine === 'object' ? engine.modifierSources : undefined;
  if (!Array.isArray(sources)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.modifierSources must be an array');
  if (!Array.isArray(terms) || !terms.every((t) => typeof t === 'number') || (terms.length > 0 && typeof base !== 'number')) {
    throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'modifiedWith: terms must be numbers added to a numeric base');
  }
  let value = base;
  for (const t of terms) value += t;
  const ctx = Object.freeze({ engine, state, kind, id, dimension });
  for (const source of sources) {
    if (typeof source !== 'function') throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.modifierSources entries must be functions');
    value = source(value, ctx);
  }
  return Object.freeze(fact && fact.source !== undefined ? { known: true, applicable: true, source: fact.source, current: true, value, base } : { known: true, applicable: true, current: true, value, base });
}

/**
 * 修正来源的依赖声明（ALIVE-1 提速）：来源函数可带 token 属性 token(engine, state, id)，返回一个按对象身份比的值，并承诺：对同一 id 只要它返回同一个值，
 * 该来源对这个 id 任一维度、任一输入值的输出都不变（来源此外只读加载期只读数据）。按年龄、体重等推出的读数据此判断修正有没有变，不必每次写入都重算。
 * 返回各来源 token 的冻结数组（次序同 engine.modifierSources）；有来源没带 token 即 null：说不清它读什么，调用方不得跨写入复用经修正的读数。
 * engine.modifierSources 不是数组即 E-DIM-STRUCT-FIELD（同 modifiedWith）。
 * @param {unknown} engine @param {unknown} state @param {string} id @returns {ReadonlyArray<unknown> | null}
 */
export function modifierTokens(engine, state, id) {
  const sources = engine !== null && typeof engine === 'object' ? Object(engine).modifierSources : undefined;
  if (!Array.isArray(sources)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'engine.modifierSources must be an array');
  const out = [];
  for (const source of sources) {
    const token = Object(source).token;
    if (typeof token !== 'function') return null;
    out.push(token(engine, state, id));
  }
  return Object.freeze(out);
}

/** 两组修正来源 token 是否逐个是同一个值；任一为 null（有来源没声明）即否。 @param {ReadonlyArray<unknown> | null} a @param {ReadonlyArray<unknown> | null} b @returns {boolean} */
export function sameModifierTokens(a, b) {
  if (a === null || b === null || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

// 码点序比较（契约 ctr_map_nonnull_view：按键码点序）；逐码点比，不按 UTF-16 码元。
/** @param {string} a @param {string} b @returns {number} */
function codePointOrder(a, b) {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < x.length && i < y.length; i += 1) {
    const d = Number(x[i].codePointAt(0)) - Number(y[i].codePointAt(0));
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

/**
 * kernelApi `lookupCurve(curve, x)`（卷二 §1.5 :189 curve、:386 `lookup(curve, x)` 查曲线，x 出域取端点）：曲线值（登记类型 curve 的 [[x, y], …]，
 * x 严格递增）对定点 x 求定点 y；插值交 det-math#fixedCurveAt（全书唯一一份）。曲线不是非空点列或 x 不严格递增即 E-DIM-STRUCT-FIELD。
 * @param {unknown} curve @param {bigint} x 定点 @returns {bigint} 定点
 */
export function lookupCurve(curve, x) {
  const ok = Array.isArray(curve) && curve.length > 0
    && curve.every((p) => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number');
  if (!ok) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'lookupCurve: curve must be a non-empty list of [x, y] numbers');
  /** @type {[bigint, bigint][]} */
  const pts = curve.map((p) => [fixedUnits(p[0]), fixedUnits(p[1])]);
  if (pts.some((p, i) => i > 0 && p[0] <= pts[i - 1][0])) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'lookupCurve: curve x must be strictly increasing');
  return fixedCurveAt(pts, x);
}

/**
 * 全族映射的非 null 只读视图（契约 ctr_map_nonnull_view，world/ontology/contracts.json:225；卷二 §1.6 第 4 项）：映射展平后覆盖键类型全族，
 * 「某键没有」写 null；规则层遍历映射一律经它，只见值非 null 的项，按键码点序，冻结。dim 照旧原样给含 null 的映射（null 是已知值）。
 * 不是映射（null、数组、非对象）即 E-DIM-STRUCT-FIELD。
 * @param {unknown} map @returns {ReadonlyArray<readonly [string, unknown]>}
 */
export function presentEntries(map) {
  if (map === null || typeof map !== 'object' || Array.isArray(map)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'presentEntries: value must be a map');
  const m = Object(map);
  /** @type {Array<readonly [string, unknown]>} */
  const out = [];
  for (const k of Object.keys(m).filter((key) => m[key] !== null).sort(codePointOrder)) {
    /** @type {readonly [string, unknown]} */
    const pair = Object.freeze([k, m[k]]);
    out.push(pair);
  }
  return Object.freeze(out);
}

// ---- S2-0a：所属类别行（卷二 §1.3 :17–:18、:137–:157 取值算法的「类别行一级」；公共部件，终止协议第 1 步读 termination 经它）----

/** 同表 rows 或 classes 里的一行；都没有即 undefined。 @param {Record<string, any>} doc @param {string} rid */
function tableRow(doc, rid) {
  const rows = doc.rows !== null && typeof doc.rows === 'object' ? doc.rows : {};
  if (Object.hasOwn(rows, rid)) return rows[rid];
  const classes = doc.classes !== null && typeof doc.classes === 'object' ? doc.classes : {};
  return Object.hasOwn(classes, rid) ? classes[rid] : undefined;
}

/**
 * 一行连同它 extends 链上的各行（卷二 :137：extends 复制父有效行，子先父后）；目标不在同表 E-DIM-EXTENDS-TARGET，成环 E-DIM-CYCLE。
 * @param {Record<string, any>} doc @param {string} rid @returns {Array<readonly [string, any]>}
 */
function extendsChain(doc, rid) {
  /** @type {Array<readonly [string, any]>} */
  const out = [];
  /** @type {string | undefined} */
  let cur = rid;
  while (cur !== undefined) {
    const at = cur;
    if (out.some(([seen]) => seen === at)) throw new KernelError('E-DIM-CYCLE', {}, `extends chain of ${JSON.stringify(rid)} loops at ${JSON.stringify(at)}`);
    const row = tableRow(doc, at);
    if (row === null || typeof row !== 'object') throw new KernelError('E-DIM-EXTENDS-TARGET', {}, `${JSON.stringify(at)}: extends target not in table ${String(doc.kind)}`);
    out.push(Object.freeze([at, row]));
    cur = typeof row[T.row_field.extends] === 'string' ? row[T.row_field.extends] : undefined;
  }
  return out;
}

/**
 * kernelApi `classRowsOf(engine, state, kind, id)`：按取值次序列出该实体要依次查的各行 [行 id, 行]，冻结：
 * ① 实体行（运行期新建的取 template 所指实体行）及其 extends 链；
 * ② 所属类别行：实体行 classes（表头写了 classesFrom 的，再加该维度所指那一行的 classes，卷二:562「由物种行派生」），
 *    只取本表 classes 里有、且列在 precedenceGroups.default 里的类别行，按该组次序（卷二:156–:157），各带自己的 extends 链。
 * 只按表头与行数据判，不认任何 kind、类别或 id；运行期新建实体没有实体行时 ① 为空。
 * @param {any} engine @param {any} state @param {string} kind @param {string} id
 * @returns {ReadonlyArray<readonly [string, any]>}
 */
export function classRowsOf(engine, state, kind, id) {
  const doc = tableDoc(engine, kind);
  const { own, ranked } = rowChain(engine, state, kind, doc, id, true);
  const classRows = ranked();
  if (classRows === null) throw unknownRead(kind, id, String(doc.classesFrom));
  return Object.freeze([...own, ...classRows]);
}

/**
 * classRowsOf 与 dim / dimOrNull 共用的取行次序（唯一一处）：own 是实体行及其 extends 链；ranked() 惰性给所属类别行（各带 extends 链，去掉 own 里已有的），
 * 要经 classesFrom 加类别而该维度读不到时 ranked() 返回 null（classRowsOf 据此抛 E-DIM-UNKNOWN-READ，findBase 据此返回 null）；
 * 实体行链上找到值时不必展开类别（不读 classesFrom）。withClassesFrom 为 false 时不经表头 classesFrom 加类别（读 classesFrom 维度自身时用）。
 * 参数：engine、state、kind（种类代号）、doc（该种类维度表）、id（实体 id）、withClassesFrom（是否经 classesFrom 加类别）。
 */
function rowChain(engine, state, kind, doc, id, withClassesFrom) {
  const rid = rowId(state, id);
  const rows = doc.rows !== null && typeof doc.rows === 'object' ? doc.rows : {};
  const own = Object.hasOwn(rows, rid) ? extendsChain(doc, rid) : [];
  const ranked = () => {
    /** @type {string[]} */
    const member = [];
    for (const [, row] of own) for (const c of rowClasses(row)) member.push(c);
    if (withClassesFrom && typeof doc.classesFrom === 'string') {
      const got = findBase(engine, state, kind, id, doc.classesFrom);
      if (got === null) return null;
      const ref = got.value;
      const refKind = engine.registry.kindOfLoaded(ref);
      if (typeof refKind !== 'string') throw new KernelError('E-DIM-REF-MISSING', {}, `${kind}.${doc.classesFrom} of ${JSON.stringify(id)}: not a loaded row`);
      for (const [, row] of extendsChain(tableDoc(engine, refKind), ref)) for (const c of rowClasses(row)) member.push(c);
    }
    const classes = doc.classes !== null && typeof doc.classes === 'object' ? doc.classes : {};
    const groups = doc.precedenceGroups !== null && typeof doc.precedenceGroups === 'object' ? doc.precedenceGroups : {};
    const order = Array.isArray(groups.default) ? groups.default : [];
    const present = [...new Set(member)].filter((c) => Object.hasOwn(classes, c));
    /** @type {Array<readonly [string, any]>} */
    const out = [];
    for (const c of order.filter((x) => present.includes(x))) {
      for (const pair of extendsChain(doc, c)) if (!own.some(([seen]) => seen === pair[0]) && !out.some(([seen]) => seen === pair[0])) out.push(pair);
    }
    return out;
  };
  return { own, ranked };
}
