// 实体登记构造 buildRegistry（S1-1 卡 A；卷二 §1.9 :283"kind 只由加载期注册表给出"）。
// 收已读入的维度表文档（读文件在 index.mjs，不在 kernel），产出冻结的 {idIndex, kindIds, tables}：
//   idIndex: Map<id, kind>（实体行键 → kind）；kindIds: Map<kind, {idPrefix, singletonIds}>；tables: Map<kind, 维度表文档>。
// 构造时核：前缀/单例 id 各表互斥、rows 的键带本表 idPrefix（或在 singletonIds 里）；违者抛 KernelError。
// 只按表头登记数据判，不认任何具体 kind、前缀或 id。
// 另有 loadWorld（S1-1 卡 C）：世界数据按 registry.json 登记组装与核对，kernel 消费的键表按登记声明取值；ruleValue、ruleRow（S2-L）分别取键表一键、行表一行。

import { KernelError } from '../../kernel/errors.mjs';
import { checkValue } from '../../kernel/validate/types.mjs';
import { stateMemo, frozenTable } from '../../kernel/memo.mjs';
import { fixedUnits, fixedScale, fixedAdd, fixedToNumber } from '../../kernel/det-math.mjs';

/** @typedef {{kind?: unknown, entity?: {idPrefix?: unknown, singletonIds?: unknown}, rows?: unknown, dimensions?: unknown}} DimensionDoc */

// 维度表文档里世界生成期偏离行所在的节（卷二 :60、§5.0 :1672）。
const GENERATED_SECTION = 'generated';

/**
 * 表级 generated 节叠到同 id 的实体行上（卷二 :169 覆盖顺序：generated 节偏离行高于实体行；卷二 :60 生成偏离行走同一加载器）：
 * 逐行逐字段整值覆盖（偏离行只写整值，卷二 :128），不改入参文档（docData 原样，dataPacksDigest 不变），返回新文档；
 * 节里的 id 不是本表 rows 的行即 E-DIM-REF-MISSING。没有该节或节为空即原样返回。不认任何表、字段或 id。
 * @param {DimensionDoc & {generated?: unknown}} doc @returns {DimensionDoc}
 */
function withGenerated(doc) {
  const gen = doc[GENERATED_SECTION];
  if (gen === undefined || gen === null || (typeof gen === 'object' && !Array.isArray(gen) && Object.keys(gen).length === 0)) return doc;
  if (typeof gen !== 'object' || Array.isArray(gen)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `buildRegistry: ${String(doc.kind)}.${GENERATED_SECTION} must be a map of rows`);
  const rows = doc.rows !== null && typeof doc.rows === 'object' && !Array.isArray(doc.rows) ? doc.rows : {};
  /** @type {Record<string, unknown>} */
  const merged = { ...rows };
  for (const [id, over] of Object.entries(gen)) {
    if (!Object.hasOwn(rows, id)) throw new KernelError('E-DIM-REF-MISSING', {}, `buildRegistry: ${String(doc.kind)}.${GENERATED_SECTION}.${id} is not a row of the table`);
    merged[id] = { ...Object(rows[id]), ...Object(over) };
  }
  return { ...doc, rows: merged };
}

/**
 * @param {Array<DimensionDoc>} dimensionDocs 已读入的维度表文档（跳过下划线开头的元表由调用方做）
 * @returns {Readonly<{idIndex: Map<string, string>, kindIds: Map<string, Readonly<{idPrefix: readonly string[], singletonIds: readonly string[]}>>, tables: Map<string, DimensionDoc>, kindOfLoaded: (id: string) => string | undefined, hasLoaded: (id: string) => boolean}>}
 */
export function buildRegistry(dimensionDocs) {
  if (!Array.isArray(dimensionDocs)) throw new KernelError('E-DIM-SCHEMA-KIND', {}, 'buildRegistry: dimension docs must be an array');
  /** @type {Map<string, string>} */
  const idIndex = new Map();
  /** @type {Map<string, Readonly<{idPrefix: readonly string[], singletonIds: readonly string[]}>>} */
  const kindIds = new Map();
  /** @type {Map<string, DimensionDoc>} */
  const tables = new Map();
  /** @type {Map<string, string>} */
  const prefixOwner = new Map();
  for (const doc of dimensionDocs) {
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new KernelError('E-DIM-SCHEMA-KIND', {}, 'buildRegistry: a dimension doc must be an object');
    const kind = doc.kind;
    if (typeof kind !== 'string' || kind === '') throw new KernelError('E-DIM-SCHEMA-KIND', {}, 'buildRegistry: dimension doc has no kind');
    if (kindIds.has(kind)) throw new KernelError('E-DIM-ID-DUPLICATE', { entity: kind }, `buildRegistry: kind ${kind} appears twice`);
    const entity = doc.entity !== null && typeof doc.entity === 'object' ? doc.entity : {};
    const idPrefix = Array.isArray(entity.idPrefix) ? [...entity.idPrefix] : [];
    const singletonIds = Array.isArray(entity.singletonIds) ? [...entity.singletonIds] : [];
    // 前缀与单例 id 各表互斥：同一个字串只能属于一个 kind（运行期 kindOfEntity 才能只按字串认表）。
    for (const p of [...idPrefix, ...singletonIds]) {
      if (prefixOwner.has(p)) throw new KernelError('E-DIM-ID-DUPLICATE', { entity: p }, `buildRegistry: ${p} belongs to both ${prefixOwner.get(p)} and ${kind}`);
      prefixOwner.set(p, kind);
    }
    kindIds.set(kind, Object.freeze({ idPrefix: Object.freeze(idPrefix), singletonIds: Object.freeze(singletonIds) }));
    tables.set(kind, withGenerated(doc));
    const rows = doc.rows !== null && typeof doc.rows === 'object' && !Array.isArray(doc.rows) ? doc.rows : {};
    for (const id of Object.keys(rows)) {
      if (!idPrefix.some((p) => id.startsWith(p)) && !singletonIds.includes(id)) {
        throw new KernelError('E-DIM-ID-FORMAT', { entity: id }, `buildRegistry: row key ${id} does not carry a prefix of kind ${kind}`);
      }
      if (idIndex.has(id)) throw new KernelError('E-DIM-ID-DUPLICATE', { entity: id }, `buildRegistry: row key ${id} appears in more than one table`);
      idIndex.set(id, kind);
    }
  }
  // id → kind 的取值只经这两个冻结函数交给调用方（加载器外禁直查 idIndex.get；09de055ac:docs/gemini/kickoff-1125.md:64）。
  const kindOfLoaded = Object.freeze((id) => idIndex.get(id));
  const hasLoaded = Object.freeze((id) => idIndex.has(id));
  return Object.freeze({ idIndex, kindIds, tables, kindOfLoaded, hasLoaded });
}

/** registry.json 的一行（只列本文件用到的字段）。 @typedef {{code: string, file: string, structure?: unknown, type?: Record<string, unknown>, domain?: Record<string, unknown>}} RegistryRow */
/** 键表的一行。 @typedef {{key: string, value?: unknown}} KeyRow */

/**
 * 取键表（structure "keys"）一键的值并按登记声明核（卷二十七 :190：缺行或不合取值域即加载失败）。声明来自 registry.json 的该表登记行
 * （type[key] 给类型与单位，domain[key] 给取值域）；判定交公共部件 validate/types.mjs#checkValue，不另写一份。
 * @param {KeyRow[] | undefined} rows @param {RegistryRow} spec registry.json 的该表登记行 @param {string} key @returns {unknown}
 */
function tableValue(rows, spec, key, env = {}) {
  const fail = (/** @type {string} */ why) => new KernelError('E-DIM-DOMAIN-RANGE', {}, `rules.${spec.code}.${key}: ${why}`);
  const decl = spec.type ? spec.type[key] : undefined;
  if (decl === undefined) throw fail('no registry declaration');
  const row = Array.isArray(rows) ? rows.find((r) => r.key === key) : undefined;
  if (!row || !Object.hasOwn(row, 'value')) throw fail('row missing');
  // 可空只认登记声明里明写的 nullable: true（卷二十七 :144 ruleSharedAncestorLevel「空 = 不启用」，S2-A1）；没写即不可空。
  const def = { ...(typeof decl === 'string' ? { type: decl } : Object(decl)), nullable: Object(decl).nullable === true, domain: spec.domain ? spec.domain[key] : undefined };
  /** @type {unknown[]} */
  const bad = [];
  checkValue(def, row.value, env, {}, (e) => { bad.push(e); });
  if (bad.length > 0) throw fail(`${JSON.stringify(row.value)} violates ${Object(bad[0]).want}`);
  return row.value;
}

/**
 * 键表按登记的全部键取值（键集合来自登记行 type，不在代码里列）；该代号没有登记行或登记行无 type 即 E-DIM-DOMAIN-RANGE（不当成零个键）。
 * @param {string} code @param {KeyRow[] | undefined} rows @param {RegistryRow | undefined} spec @returns {Readonly<Record<string, unknown>>}
 */
function tableValues(code, rows, spec) {
  if (!spec || spec.type === null || typeof spec.type !== 'object') throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `rules.${code}: no registry declaration`);
  return Object.freeze(Object.fromEntries(Object.keys(spec.type).map((k) => [k, tableValue(rows, spec, k)])));
}

/**
 * 词表引用的核对环境（S2-0a）：按世界数据副本的 vocabDoc.families 建 {index: 条目代号 → {family}, families}，交 checkValue 核 ref vocab / enum vocab 键。
 * 副本没带词表时两者为空（引用词表的键照样核出不合，不放行）。
 * 另带 kindOf（rowKindOf，S2-0b）供 ref kind 键。
 * 条目与行按需逐族、逐表查（S2-A1：ruleValue 每次调用都建环境，整份预建索引是 O(全部条目 + 全部行)，手写居民入表后成了热点；查法与预建同义：同一代号出现在多处取最后一处）。
 * @param {unknown} raw @returns {{vocab: {index: {get: (id: string) => {family: string} | undefined}, families: Set<string>}, kindOf: (id: unknown) => string | undefined}}
 */
function vocabEnvOf(raw) {
  const fams = Object(Object(Object(raw).vocabDoc).families);
  const index = {
    get: (/** @type {string} */ id) => {
      /** @type {{family: string} | undefined} */
      let hit;
      for (const [family, doc] of Object.entries(fams)) if (Object.hasOwn(Object(Object(doc).entries), id)) hit = { family };
      return hit;
    },
  };
  return { vocab: { index, families: new Set(Object.keys(fams)) }, kindOf: rowKindOf(raw) };
}

/**
 * 实体行引用的核对（S2-0b）：按世界数据副本的 dimensionDocs 各表 rows 建 id → kind，交 checkValue 核 ref kind 键（如 rules.death.terminalStatus 指状态表一行）。
 * 不在任何表 rows 里的 id 得 undefined（照样核出不合，不放行）。
 * @param {unknown} raw @returns {(id: unknown) => string | undefined}
 */
function rowKindOf(raw) {
  const docs = Object(raw).dimensionDocs;
  const list = Array.isArray(docs) ? docs : [];
  return (id) => {
    /** @type {string | undefined} */
    let hit;
    for (const doc of list) if (typeof id === 'string' && Object.hasOwn(Object(Object(doc).rows), id)) hit = String(Object(doc).kind);
    return hit;
  };
}

/**
 * 规则表单键取值（S1-2a 起）：从世界数据副本 raw（= doc_data）取登记代号 code 那张键表的 key 一键，按登记声明核（同 tableValue，不另写一份）。
 * 给只读整表中个别键的规则模块用（整表含 ref 等要词表环境的键时不能整表核）；代号未登记即 E-DIM-DOMAIN-RANGE。
 * 值里引用词表条目的（ref vocab、enum vocab），按 raw.vocabDoc 建的环境核（S2-0a）。
 * @param {{registryRows: RegistryRow[], tableDocs: Record<string, {rows?: KeyRow[]}>, vocabDoc?: Parameters<typeof vocabEnvOf>[0]}} raw @param {string} code @param {string} key @returns {unknown}
 */
export function ruleValue(raw, code, key) {
  // 热路径：深冻结副本上核过的键直接取，不再建闭包与缓存键。
  const known = frozenHit(raw, RULE_VALUE_MEMO, code, key);
  if (known !== undefined) return known;
  const specOf = () => {
    const spec = raw.registryRows.find((r) => r.code === code);
    if (!spec) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `rules.${code}: no registry declaration`);
    return spec;
  };
  const rows = Object.hasOwn(raw.tableDocs, code) ? raw.tableDocs[code].rows : undefined;
  return checkedOnce(raw, RULE_VALUE_MEMO, code, key, rows, specOf, (spec) => tableValue(rows, spec, key, vocabEnvOf(raw)));
}

// 核过的键值缓存（FIX-0C 开局性能）：ruleValue / ruleRow 每次调用都按登记声明全量核一遍（含建词表环境），开局物化里同一键被调上万次。
// 世界数据副本加载后只读，核对结果只取决于该行与它的值：按 (副本, 代号, 键) 经 stateMemo 记住核过的行与值，命中时行对象与值都未换才直接返回，
// 否则照旧现核（不合照旧抛，抛出的不缓存）。缓存挂在副本对象上（kernel/memo.mjs），副本不经内核写，依赖键的代号恒定。
const RULE_VALUE_MEMO = 'rules/load/registry.mjs#ruleValue';
const RULE_ROW_MEMO = 'rules/load/registry.mjs#ruleRow';
const RULE_MEMO_INPUTS = Object.freeze([Object.freeze(['tableDocs'])]);

/**
 * 只由世界数据副本推出的读数只算一次：副本装载后整份深冻结，不会再变，按副本与 key 经 stateMemo 记住；没冻结的（测试直接交的副本）照旧现算。抛出的不缓存。
 * key 各项须是原始值；返回的是同一个值，调用者不得改它。
 * @template T
 * @param {object} raw 世界数据副本（engine.docData） @param {ReadonlyArray<unknown>} key @param {() => T} build @returns {T}
 */
export function worldMemo(raw, key, build) {
  return Object.isFrozen(raw) ? stateMemo(raw, undefined, key, build, RULE_MEMO_INPUTS) : build();
}

/** 深冻结副本上已核过的值；没核过、或副本与表行没冻结即 undefined。 @param {{tableDocs: Record<string, {rows?: KeyRow[]}>}} raw @param {string} memo @param {string} code @param {string} key @returns {unknown} */
function frozenHit(raw, memo, code, key) {
  if (!Object.isFrozen(raw) || !Object.hasOwn(raw.tableDocs, code) || !Object.isFrozen(raw.tableDocs[code].rows)) return undefined;
  return frozenTable(raw, memo).get(code)?.get(key);
}

/**
 * 核过一次即记住（见上）。specOf 找登记行（没有或形状不对即抛），check 按它现核（不合即抛）。
 * @param {object} raw @param {string} memo @param {string} code @param {string} key @param {KeyRow[] | undefined} rows @param {() => RegistryRow} specOf @param {(spec: RegistryRow) => unknown} check @returns {unknown}
 */
function checkedOnce(raw, memo, code, key, rows, specOf, check) {
  // 整份副本装载后深冻结（mount.mjs#deepFreeze）：登记行、表行与值不可能再换，不必每次重找来比；没冻结的（测试直接交的副本）照旧比。
  if (Object.isFrozen(raw) && Object.isFrozen(rows)) {
    const value = check(specOf());
    const table = frozenTable(raw, memo);
    let byKey = table.get(code);
    if (byKey === undefined) table.set(code, (byKey = new Map()));
    byKey.set(key, value);
    return value;
  }
  const spec = specOf();
  const row = Array.isArray(rows) ? rows.find((r) => r.key === key) : undefined;
  if (!row || !Object.hasOwn(row, 'value')) return check(spec);
  const hit = stateMemo(raw, undefined, [memo, code, key], () => ({ row, value: check(spec) }), RULE_MEMO_INPUTS);
  return hit.row === row && hit.value === row.value ? hit.value : check(spec);
}

/**
 * 行表单行取值（S2-L：卷六资源种类表 economyResources 是按词表条目分行的表，structure {rows: …}，ruleValue 只收键表）：取登记代号 code 那张表 key 那一行的 value，
 * 按登记行 type（整行的类型声明）经公共部件 checkValue 核（引用词表与实体行的环境同 ruleValue）。代号未登记、登记不是行表即 E-DIM-DOMAIN-RANGE；没有这一行即 E-DIM-REF-MISSING。
 * @param {{registryRows: RegistryRow[], tableDocs: Record<string, {rows?: KeyRow[]}>, vocabDoc?: Parameters<typeof vocabEnvOf>[0]}} raw @param {string} code @param {string} key @returns {unknown}
 */
export function ruleRow(raw, code, key) {
  const known = frozenHit(raw, RULE_ROW_MEMO, code, key);
  if (known !== undefined) return known;
  const specOf = () => {
    const spec = raw.registryRows.find((r) => r.code === code);
    if (!spec || spec.structure === null || typeof spec.structure !== 'object' || spec.type === null || typeof spec.type !== 'object') {
      throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `rules.${code}: no row-table registry declaration`);
    }
    return spec;
  };
  const rows = Object.hasOwn(raw.tableDocs, code) ? raw.tableDocs[code].rows : undefined;
  return checkedOnce(raw, RULE_ROW_MEMO, code, key, rows, specOf, (spec) => rowValue(raw, code, key, spec, rows));
}

/** ruleRow 的现核本体（行与值按登记行 type 核）。 @param {Parameters<typeof vocabEnvOf>[0]} raw @param {string} code @param {string} key @param {RegistryRow} spec @param {KeyRow[] | undefined} rows @returns {unknown} */
function rowValue(raw, code, key, spec, rows) {
  const row = Array.isArray(rows) ? rows.find((r) => r.key === key) : undefined;
  if (!row || !Object.hasOwn(row, 'value')) throw new KernelError('E-DIM-REF-MISSING', {}, `rules.${code}: no row ${JSON.stringify(key)}`);
  /** @type {unknown[]} */
  const bad = [];
  checkValue({ ...Object(spec.type), nullable: false }, row.value, vocabEnvOf(raw), {}, (e) => { bad.push(e); });
  if (bad.length > 0) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `rules.${code}.${key}: ${JSON.stringify(row.value)} violates ${Object(bad[0]).want}`);
  return row.value;
}

// 单位表 siFromRule.key 的写法 "rules.<表>.<键>"（卷二 §1.4）。
const RULE_KEY_RE = /^rules\.([A-Za-z][A-Za-z0-9]*)\.([A-Za-z][A-Za-z0-9]*)$/;

/**
 * 十进制数 → 有理数 [分子, 分母]（BigInt，分母为定点标度；十进制按 det-math#fixedUnits 折算，不经浮点，超出标度的小数截断）。单位换算与取用换算比（rules/economy/ledger.mjs#stockTakeRatio）共用这一处。
 * @param {number} x @returns {[bigint, bigint]}
 */
export function fixedRatio(x) {
  return [fixedUnits(x), fixedScale()];
}

/**
 * 单位的 si 值（公共读入口，S2-0b 审卡必须改 1；单位表 world/ontology/dimensions/_units.json，卷二 §1.4、卷二十:504 单位换算一律取单位表）：
 * 返回有理数 [分子, 分母]（BigInt，十进制按 det-math#fixedUnits 折算，不经浮点）。单位表行写 si 即取它；写 siFromRule 的，
 * 取所指规则表键（经 ruleValue 按登记声明核；数值，或 {num, den} 有理数）乘以其 unit 的 si，invert 为真取倒数。
 * 单位缺行、两者都没写、规则键写法不合即 E-DIM-UNIT-UNKNOWN。两单位之比 = (a 分子 × b 分母) ÷ (a 分母 × b 分子)。
 * @param {{registryRows: RegistryRow[], tableDocs: Record<string, {rows?: KeyRow[]}>, unitsDoc?: unknown}} raw 世界数据副本（engine.docData）
 * @param {unknown} unit 单位代号 @returns {[bigint, bigint]}
 */
export function unitSi(raw, unit) {
  return worldMemo(raw, [UNIT_MEMO, String(unit)], () => unitSiOf(raw, unit));
}
const UNIT_MEMO = 'rules/load/registry.mjs#unitSi';

/**
 * 一个 unit 合几个 base（两单位 si 之比，只认正整数倍；不是正整数倍为 null，调用方按自己的错误码拒）。
 * @param {Parameters<typeof unitSi>[0]} raw @param {unknown} unit @param {unknown} base @returns {number | null}
 */
export function unitMultiple(raw, unit, base) {
  return worldMemo(raw, [MULTIPLE_MEMO, String(unit), String(base)], () => {
    const [an, ad] = unitSi(raw, unit);
    const [bn, bd] = unitSi(raw, base);
    const num = an * bd;
    const den = ad * bn;
    return den > 0n && num >= den && num % den === 0n ? Number(num / den) : null;
  });
}
const MULTIPLE_MEMO = 'rules/load/registry.mjs#unitMultiple';

/**
 * unitMultiple 的报错版：不是正整数倍即 E-DIM-UNIT-UNKNOWN（单位缺行由 unitSi 报同一个码）。要拿倍率做换算的调用方用它——拿不到 null，也就不会被 Number() 悄悄当成 0。
 * @param {Parameters<typeof unitSi>[0]} raw @param {unknown} unit @param {unknown} base @returns {number}
 */
export function requireUnitMultiple(raw, unit, base) {
  const times = unitMultiple(raw, unit, base);
  if (times === null) throw new KernelError('E-DIM-UNIT-UNKNOWN', {}, `unit ${String(unit)} is not a whole multiple of ${String(base)}`);
  return times;
}

/** unitSi 的取值（不缓存）。 @param {Parameters<typeof unitSi>[0]} raw @param {unknown} unit @returns {[bigint, bigint]} */
function unitSiOf(raw, unit) {
  /** @type {unknown[]} */
  const units = Array.isArray(Object(Object(raw).unitsDoc).units) ? Object(Object(raw).unitsDoc).units : [];
  const row = Object(units.find((u) => Object(u).id === unit));
  // si 写数值或有理数 {num, den}（小于定点标度的单位只能写后者，写数值会被截成 0）。
  if (typeof row.si === 'object' && row.si !== null) {
    const { num, den } = Object(row.si);
    if (!(Number.isSafeInteger(num) && num > 0 && Number.isSafeInteger(den) && den > 0)) throw new KernelError('E-DIM-UNIT-UNKNOWN', {}, `unit ${JSON.stringify(unit)}: si {num, den} must be positive safe integers`);
    return [BigInt(num), BigInt(den)];
  }
  if (row.si !== undefined) return fixedRatio(Number(row.si));
  const rule = Object(row.siFromRule);
  const m = typeof rule.key === 'string' ? RULE_KEY_RE.exec(rule.key) : null;
  if (m === null) throw new KernelError('E-DIM-UNIT-UNKNOWN', {}, `unit ${JSON.stringify(unit)}: no si or siFromRule in the units table`);
  const [, table, key] = m;
  const v = ruleValue(raw, table, key);
  /** @type {[bigint, bigint]} */
  const ratio = typeof v === 'number' ? fixedRatio(v) : [BigInt(Number(Object(v).num)), BigInt(Number(Object(v).den))];
  const [bn, bd] = unitSi(raw, rule.unit);
  return rule.invert === true ? [ratio[1] * bd, ratio[0] * bn] : [ratio[0] * bn, ratio[1] * bd];
}

// kernel 实际消费的规则表代号（卷文名 rules.host.*、rules.saveLayout.*；S1-1c 派卡「主会话已定」第 5 条；S1-2b 加 rules.kernelConstants：定点常数由装配层装入 det-math）：
// 只对这几张整表取值并按登记声明核；规则层按键读的经 ruleValue 逐键核；其余登记表原样进 doc_data 副本，不核、不报。
const KERNEL_TABLES = Object.freeze(['host', 'saveLayout', 'kernelConstants']);

// 物品组成维度（卷三乙 §4.2，表头 material）。
const MATERIAL = 'material';

/**
 * 加载期核材料组成（卷三乙 I-5 :920：引用的材料行与材料组条目都存在、同一（组，材料）不重复、share 之和定点四位严格等于 1）：凡表头声明 material 维度的表，行上写了的值按表头声明交公共部件 checkValue 核
 * （引用环境同 ruleValue），不合即抛公共部件给的错误码；再核列表非空、每条 share 大于 0 且定点标度表示得下（fixedUnits 会截断多出的小数，不核则截断后凑成 1 也会放过）、
 * 同一（组，材料）不重复、share 之和等于 1。报错带表、行与所要求的值。不认任何物品或材料代号。
 * 没写 material 的行这里不拒：数据里还没有「可消费食饮」的判据（usage 词表族为空，没有一行挂 comp_consumable），读数仍如实未知（aggregateMaterial 记缺口）。
 * 份额按定点算，须在 installFixedConstants（标度取 rules.kernelConstants）之后调用，由 mountKernel 紧接着装入调用。
 * @param {ReadonlyMap<string, DimensionDoc>} tables @param {unknown} raw
 */
export function checkMaterials(tables, raw) {
  const env = vocabEnvOf(raw);
  for (const [kind, doc] of tables) {
    const def = Object(doc.dimensions)[MATERIAL];
    if (def === undefined) continue;
    for (const [id, row] of Object.entries(Object(doc.rows))) {
      if (!Object.hasOwn(Object(row), MATERIAL)) continue;
      const value = row[MATERIAL];
      checkValue(def, value, env, { path: MATERIAL }, (/** @type {unknown} */ e) => {
        const { code, path, got, want } = Object(e);
        throw new KernelError(code, { entity: id }, `checkMaterials: ${kind} ${id} ${path}: ${JSON.stringify(got)} violates ${want}`);
      });
      const fail = (/** @type {string} */ code, /** @type {string} */ why) => new KernelError(code, { entity: id }, `checkMaterials: ${kind} ${id} ${MATERIAL}: ${why}`);
      if (!Array.isArray(value) || value.length === 0) throw fail('E-DIM-DOMAIN-SIZE', 'must be a non-empty list');
      const seen = new Set();
      let sum = fixedUnits(0);
      for (const { group, materialRef, share } of value) {
        const units = fixedUnits(share);
        if (units <= fixedUnits(0) || fixedToNumber(units) !== share) throw fail('E-DIM-DOMAIN-RANGE', `share ${share} must be above 0 and exact at the fixed-point scale`);
        const pair = JSON.stringify([group, materialRef]);
        if (seen.has(pair)) throw fail('E-DIM-ID-DUPLICATE', `${pair} appears twice`);
        seen.add(pair);
        sum = fixedAdd(sum, units);
      }
      if (sum !== fixedScale()) throw fail('E-DIM-DOMAIN-RANGE', `shares add up to ${fixedToNumber(sum)}, must be exactly 1`);
    }
  }
}

/**
 * 世界数据按登记组装与核对（S1-1 卡 C；卷二十七 :547 开局冻结规则表副本）。收装配层已读入、已解析的原文 raw（整份即 doc_data），不读盘：
 *   raw = {dimensionDocs, namedStructsDoc, owners, registryRows, tableDocs: {<登记 code>: 表原文}, digestExclude, primitivesDoc}
 * 核：tableDocs 的代号集合须与 registryRows 的 code 集合恰好相等（登记的每张表都进副本、副本里没有未登记的表），不合 E-DIM-STRUCT-FIELD；
 * 维度表交 buildRegistry；kernel 消费的键表按登记逐键核。返回 {registry, rules}（rules: 代号 → 已核键值；规则层按键读经导出的 ruleValue），其余字段调用方从 raw 原样取。
 * @param {{dimensionDocs: DimensionDoc[], registryRows: RegistryRow[], tableDocs: Record<string, {rows?: KeyRow[]}>}} raw 形状仍逐项在运行期核（来自盘上数据）
 */
export function loadWorld(raw) {
  if (raw === null || typeof raw !== 'object') throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'loadWorld: world data must be an object');
  const { dimensionDocs, registryRows: rows, tableDocs: docs } = raw;
  if (!Array.isArray(rows) || docs === null || typeof docs !== 'object') {
    throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'loadWorld: registryRows must be an array and tableDocs an object');
  }
  const codes = rows.map((r) => (r !== null && typeof r === 'object' ? r.code : undefined));
  const same = codes.length === Object.keys(docs).length && codes.every((c) => typeof c === 'string' && Object.hasOwn(docs, c)) && new Set(codes).size === codes.length;
  if (!same) throw new KernelError('E-DIM-STRUCT-FIELD', {}, 'loadWorld: tableDocs must hold exactly one table per registry row code');
  const rules = Object.freeze(Object.fromEntries(KERNEL_TABLES.map((code) => [code, tableValues(code, Object.hasOwn(docs, code) ? docs[code].rows : undefined, rows.find((r) => r.code === code))])));
  return Object.freeze({ registry: buildRegistry(dimensionDocs), rules });
}
