// 可食份额与营养读口（卷四 §4.7.2 :778 edibleShareOf、T-4 :790；卷三甲 :181 能量只认 energyDensity、水只认 hydration；卷三乙 :634 hydration 由 moisture 派生；
// 卷三乙 :1771 satietyTotal 的折算口径；卷二十一 R21-4.3 :673 供给量 = 摄入质量 × 归属此需要的营养量；S2-HH1）。纯读，不写状态。
// 能不能吃只看物品的材料构成与物种食性（diet 条目 eats、assimilation、fiberPenalty），不认任何物品、材料、食性、需要条目代号。
// 每项身体需要取哪个材料维度作供给由条目字段 supplyDim 给（主会话 Q7 甲）；该维度怎样折成每千克供给、哪些份计入，由规则表 rules.body.intake.supply[supplyDim] 给：
// gateRX 为 null 的走 T-4 可食判断（eats），非 null 的按该式对材料求值（主会话 Q8 甲：可饮的份不经 diet.eats）；perKgRX 是每千克该份材料的供给。
// 材料量与物品材料构成只经材料聚合公共部件 rules/item/aggregate.mjs 的三态读数 readApplicable 读（卷三乙 §4.1 M-1，卷三甲 :290 AP-1；派生的 hydration 也由它给）。
// 不调 aggregateMaterial 求整件聚合值：卷四 T-4 :790 的营养按份算（只计可食的份，每份乘该份自己的利用比例），整件按口径先合再乘会把不可食的份与各份不同的利用比例混进去。
// 换营养读法只改本文件与规则表。
import { KernelError } from '../../kernel/errors.mjs';
import { T, GRAMMAR_TOKENS } from '../../kernel/handles.mjs';
import { dim, dimInputsOf } from '../../kernel/dimensions.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { evaluateRX, rxChildren } from '../../kernel/rx.mjs';
import { fixedUnits8, fixedMultiply8, fixedDivide8, fixedToNumber8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { rxScopeOf, rulesViewOf, compileRuleRX } from '../load/rx-compile.mjs';
import { SPECIES_KIND } from './body-plan.mjs';
import { bodyOf } from './body.mjs';
import { readApplicable } from '../item/aggregate.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';

/** @typedef {import('./body-plan.mjs').BodyEngine & {intake: CompiledIntake, needs: {rows: ReadonlyArray<{id: string, supplyDim: string | null}>}}} IntakeEngine */
/** 一条供给维度的编好读法：nutrient 非 null 时每千克供给再乘材料 nutrients 里这一项；assimilation 非 null 时吸收率取它，不按食性查。 @typedef {Readonly<{gate: unknown, perKg: unknown, nutrient: string | null, assimilation: number | null}>} SupplyPath */
/** 一行物态判定（gate 为 null 即其余全部）与该物态每分钟能吃喝的质量（千克，10⁸ 定点）。 @typedef {Readonly<{gate: unknown, matter: string, pace8: bigint}>} PaceRow */
/** @typedef {Readonly<{eats: ReadonlyMap<string, unknown>, supply: ReadonlyMap<string, SupplyPath>, paces: ReadonlyArray<PaceRow>}>} CompiledIntake */
/** 一份可食材料（T-4 parts）。 @typedef {Readonly<{material: string, massShare: number, assimilation: number}>} EdiblePart */

// 卷四 §2.4 diet 条目字段与物种维度 diet（set<ref vocab diet>）。
const DIET_DIM = 'diet';
const DIET = Object.freeze({ eats: 'eats', assimilation: 'assimilation', bySubstance: 'bySubstance', other: 'other', fiberPenalty: 'fiberPenalty' });
// 卷三甲 §2.1 材料维度：本源成分、纤维含量；命名空间 material 的 set 字段 classes（卷二 §5.0 行字段）；物品材料构成维度与条目字段（卷三乙 §4.2.1）。
const MAT = Object.freeze({ substance: 'substance', fiberContent: 'fiberContent', classes: 'classes', nutrients: 'nutrients' });
const COMPOSITION = Object.freeze({ dim: 'material', material: 'materialRef', share: 'share' });
// RX 命名空间（state-owners rxNamespaces：material 读被求值那一份材料的维度；lot.spoilage 读所在批次的当日腐坏进度，卷四 §4.7.7）。
const NS = Object.freeze({ material: 'material', spoilage: 'lot.spoilage' });
// 规则表 rules.body.intake（卷二十一 R21-4.3 的营养读法，主会话 Q7、Q8 甲）与需要条目字段 supplyDim。
const INTAKE = Object.freeze({ table: 'body', key: 'intake', supply: 'supply', gateRX: 'gateRX', perKgRX: 'perKgRX', nutrient: 'nutrient', assimilation: 'assimilation', matterRows: 'matterRows', matter: 'matter', pace: 'paceKgPerMinute' });
const SUPPLY_DIM = 'supplyDim';
// 材料密度按物态分字段（材料表头 density 的 solid、liquid、gas；总纲 3.2 密度），字段名即物态代号去掉族前缀（matter_liquid → liquid）。
const DENSITY = 'density';
const CODE_SEP = '_';
const RX_ERR = 'E-MOD-RX';
const ZERO8 = 0n;

/** 表达式树的全部节点。 @param {unknown} tree @returns {Array<{op?: unknown, ns?: unknown, arg?: unknown}>} */
function rxNodes(tree) {
  /** @type {Array<{op?: unknown, ns?: unknown, arg?: unknown}>} */
  const out = [];
  const walk = (/** @type {unknown} */ n) => { out.push(Object(n)); for (const c of rxChildren(n)) walk(c); };
  walk(tree);
  return out;
}

/** 声明了某维度的表的那个维度定义（不写表名）；没有即 undefined。 @param {{tables: Map<string, unknown>}} registry @param {string} dimension */
function dimDefDeclared(registry, dimension) {
  for (const doc of registry.tables.values()) {
    const def = Object(Object(doc).dimensions)[dimension];
    if (def !== undefined) return Object(def);
  }
  return undefined;
}

/**
 * compileIntake（装配期）：食性族各条目的 eats 编成表达式树（编不过即 E-DIET-EATS）；规则表 rules.body.intake.supply 各项的 gateRX、perKgRX 编成树（E-MOD-RX）；
 * 身体需要条目写了 supplyDim 的，supply 表里必须有该键（E-DIM-REF-MISSING）。食性族名取物种表 diet 维度所引词表族，身体需要族名取 needRecover 键的词表族。
 * @param {{registry: {tables: Map<string, unknown>}, docData: Parameters<typeof rulesViewOf>[0] & {owners?: unknown}, vocab: unknown}} world @returns {CompiledIntake}
 */
export function compileIntake(world) {
  const { registry, docData, vocab } = world;
  const families = Object(Object(vocab).families);
  const scope = rxScopeOf({ vocab, docData, rules: rulesViewOf(docData) });
  const dietFamily = String(Object(Object(Object(Object(registry.tables.get(SPECIES_KIND)).dimensions)[DIET_DIM]).of).vocab);
  const dietEntries = Object(Object(families[dietFamily]).entries);
  /** @type {Map<string, unknown>} */
  const eats = new Map();
  for (const id of Object.keys(dietEntries).sort()) eats.set(id, compileRuleRX(scope, Object(dietEntries[id])[DIET.eats], new Map(), `${id}.${DIET.eats}`, 'E-DIET-EATS'));
  const rule = Object(ruleValue(docData, INTAKE.table, INTAKE.key));
  const table = Object(rule[INTAKE.supply]);
  /** @type {Map<string, SupplyPath>} */
  const supply = new Map();
  for (const key of Object.keys(table).sort()) {
    const row = Object(table[key]);
    const where = `rules.${INTAKE.table}.${INTAKE.key}.${INTAKE.supply}.${key}`;
    const gate = row[INTAKE.gateRX] === null ? null : compileRuleRX(scope, row[INTAKE.gateRX], new Map(), `${where}.${INTAKE.gateRX}`, 'E-MOD-RX');
    const nutrient = typeof row[INTAKE.nutrient] === 'string' ? String(row[INTAKE.nutrient]) : null;
    const assimilation = typeof row[INTAKE.assimilation] === 'number' ? Number(row[INTAKE.assimilation]) : null;
    // 自带吸收率只用于按 gateRX 取份的读法（T-4 可食的份按食性定吸收率）。
    if (assimilation !== null && gate === null) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `${where}: ${INTAKE.assimilation} needs a ${INTAKE.gateRX}`);
    supply.set(key, Object.freeze({ gate, perKg: compileRuleRX(scope, row[INTAKE.perKgRX], new Map(), `${where}.${INTAKE.perKgRX}`, 'E-MOD-RX'), nutrient, assimilation }));
  }
  const paces = (Array.isArray(rule[INTAKE.matterRows]) ? rule[INTAKE.matterRows] : []).map((raw, i) => {
    const row = Object(raw);
    const where = `rules.${INTAKE.table}.${INTAKE.key}.${INTAKE.matterRows}[${i}]`;
    const pace = Object(rule[INTAKE.pace])[row[INTAKE.matter]];
    if (typeof pace !== 'number' || pace <= 0) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `${where}: ${INTAKE.pace}.${String(row[INTAKE.matter])} must be > 0`);
    return Object.freeze({ gate: row[INTAKE.gateRX] === null ? null : compileRuleRX(scope, row[INTAKE.gateRX], new Map(), `${where}.${INTAKE.gateRX}`, 'E-MOD-RX'), matter: String(row[INTAKE.matter]), pace8: fixedUnits8(pace) });
  });
  const needVocab = Object(Object(dimDefDeclared(registry, 'needRecover')).key).vocab;
  for (const [id, e] of Object.entries(Object(Object(families[String(needVocab)]).entries))) {
    const d = Object(e)[SUPPLY_DIM];
    if (d !== null && d !== undefined && !supply.has(String(d))) throw new KernelError('E-DIM-REF-MISSING', {}, `${id}.${SUPPLY_DIM}: ${String(d)} has no rules.${INTAKE.table}.${INTAKE.key}.${INTAKE.supply} entry`);
  }
  return Object.freeze({ eats, supply, paces: Object.freeze(paces) });
}

// ---- 材料上的求值 ----

/** 材料一维的读数：readApplicable 已知即值，不适用或未知即 undefined（调用方按缺读数处理）。 @param {IntakeEngine} engine @param {unknown} state @param {string} mat @param {string} dimension @returns {unknown} */
function matRead(engine, state, mat, dimension) {
  const r = readApplicable(engine, Object(state), kindOfEntity(engine, state, mat), mat, dimension);
  return r.state === 'known' ? r.value : undefined;
}

/** 物品的材料构成 [{mat, w}]（卷三乙 §4.2）：经 readApplicable 读物品的材料构成维度，没写即空表。 @param {IntakeEngine} engine @param {unknown} state @param {string} itemRef */
function compositionOf(engine, state, itemRef) {
  const r = readApplicable(engine, Object(state), kindOfEntity(engine, state, itemRef), itemRef, COMPOSITION.dim);
  const list = r.state === 'known' && Array.isArray(r.value) ? r.value : [];
  return list.map((p) => ({ mat: String(Object(p)[COMPOSITION.material]), w: Number(Object(p)[COMPOSITION.share]) }));
}

/**
 * 对一份材料求一条 RX（eats、gateRX、perKgRX）：material.<维度> 与 material.classes 经 readApplicable 读（已知才交读数），lot.spoilage 取 0（卷四 T-4 给模板时腐坏进度按 0 计；
 * 批次腐坏进度的写者未建）。读数缺（未知）即返回 undefined（卷二 §1.6 记缺口，调用方按不计入处理）。
 * @param {IntakeEngine} engine @param {unknown} state @param {string} mat @param {unknown} tree @returns {unknown}
 */
function evalOnMaterial(engine, state, mat, tree) {
  /** @type {Record<string, unknown>} */
  const reads = {};
  for (const n of rxNodes(tree)) {
    if (n.op !== T.rx_op.ns) continue;
    const args = Array.isArray(n.arg) ? n.arg.map(String) : [];
    const key = [String(n.ns), ...args].join(GRAMMAR_TOKENS.pathSep);
    if (n.ns === NS.spoilage) reads[key] = 0;
    else if (n.ns === NS.material) {
      const field = String(args[0]);
      const v = matRead(engine, state, mat, field);
      if (v !== undefined && v !== null) reads[key] = v;
    }
  }
  try {
    return evaluateRX(tree, {}, reads);
  } catch (e) {
    // 缺读数：求值器报 E-MOD-RX 并带缺的读数键（kernel/rx.mjs missing）；别的求值错照抛。
    if (Object(e).code === RX_ERR && Object(e).key !== undefined) return undefined;
    throw e;
  }
}

/**
 * 一条食性条目对一份材料的利用比例（卷四 §2.4）：按本源成分查 bySubstance，本源成分为空或无键取 other；值为 null 即查不到（null 返回）；
 * fiberPenalty 非空时扣 fiberPenalty × fiberContent 再钳到 [0,1]，纤维含量未知即未知（undefined 返回）。10⁸ 标度。
 * @param {IntakeEngine} engine @param {unknown} state @param {unknown} entry @param {string} mat @returns {bigint | null | undefined}
 */
function assimilationOf(engine, state, entry, mat) {
  const asm = Object(Object(entry)[DIET.assimilation]);
  const by = Object(asm[DIET.bySubstance]);
  const subst = matRead(engine, state, mat, MAT.substance);
  const raw = typeof subst === 'string' && Object.hasOwn(by, subst) ? by[subst] : asm[DIET.other];
  if (raw === null || raw === undefined) return null;
  const penalty = Object(entry)[DIET.fiberPenalty];
  if (penalty === null || penalty === undefined) return fixedUnits8(Number(raw));
  const fiber = matRead(engine, state, mat, MAT.fiberContent);
  if (typeof fiber !== 'number') return undefined;
  const v = fixedUnits8(Number(raw)) - fixedMultiply8(fixedUnits8(Number(penalty)), fixedUnits8(fiber));
  const one = fixedUnits8(1);
  return v < ZERO8 ? ZERO8 : v > one ? one : v;
}

/** 物种的食性条目 [代号, 条目]（物种 diet 维度，按代号排序）。 @param {IntakeEngine} engine @param {unknown} state @param {string} speciesId */
function dietsOf(engine, state, speciesId) {
  const ids = dim(engine, state, SPECIES_KIND, speciesId, DIET_DIM).value;
  const vocab = String(Object(Object(Object(Object(engine.registry.tables.get(SPECIES_KIND)).dimensions)[DIET_DIM]).of).vocab);
  const entries = Object(Object(Object(Object(engine.vocab).families)[vocab]).entries);
  return (Array.isArray(ids) ? [...ids].map(String).sort() : []).map((id) => ({ id, entry: entries[id] }));
}

/** 若干条目利用比例里查得到的最大者；全查不到即 null，有未知且无查得到的即 undefined。 @param {Array<bigint | null | undefined>} vs */
function bestOf(vs) {
  const known = vs.filter((v) => typeof v === 'bigint');
  if (known.length > 0) return known.reduce((a, b) => (b > a ? b : a));
  return vs.some((v) => v === undefined) ? undefined : null;
}

/**
 * edibleShareOf(engine, state, speciesId, itemRef) → {share, parts, gaps}（卷四 §4.7.2 :778、T-4 :790）：物品每一份材料在物种各食性条目里找 eats 成立的，
 * 按本源成分取利用比例，查得到的取最大者，这一份可食；一条不成立或都查不到即不可食。share = Σ 可食各份份额（Fact；有份因读数未知判不了时 known 为假，
 * 判不了的材料列进 gaps）。物种 diet 为空时 share 为 0。
 * @param {IntakeEngine} engine @param {unknown} state @param {string} speciesId @param {string} itemRef
 * @returns {Readonly<{share: Readonly<{known: boolean, value: number}>, parts: ReadonlyArray<EdiblePart>, gaps: ReadonlyArray<string>}>}
 */
export function edibleShareOf(engine, state, speciesId, itemRef) {
  const diets = dietsOf(engine, state, speciesId);
  /** @type {EdiblePart[]} */
  const parts = [];
  /** @type {string[]} */
  const gaps = [];
  let share8 = ZERO8;
  for (const { mat, w } of compositionOf(engine, state, itemRef)) {
    const hits = diets.map(({ id, entry }) => ({ entry, ok: evalOnMaterial(engine, state, mat, engine.intake.eats.get(id)) }));
    const best = bestOf(hits.filter((h) => h.ok === true).map((h) => assimilationOf(engine, state, h.entry, mat)));
    if (best === undefined || hits.some((h) => h.ok === undefined)) gaps.push(mat);
    if (typeof best !== 'bigint') continue;
    parts.push(Object.freeze({ material: mat, massShare: w, assimilation: fixedToNumber8(best) }));
    share8 += fixedUnits8(w);
  }
  return Object.freeze({ share: Object.freeze({ known: gaps.length === 0, value: fixedToNumber8(share8) }), parts: Object.freeze(parts), gaps: Object.freeze(gaps) });
}

/**
 * 按供给维度取计入的份：gate 为 null 即 T-4 可食的份（edibleShareOf）；否则 gate 式对该份材料成立的份，利用比例取物种各食性条目按本源成分查得到的最大者（不经 eats，主会话 Q8 甲）。
 * @param {IntakeEngine} engine @param {unknown} state @param {string} speciesId @param {string} itemRef @param {SupplyPath} path @returns {ReadonlyArray<EdiblePart>}
 */
function partsFor(engine, state, speciesId, itemRef, path) {
  if (path.gate === null) return edibleShareOf(engine, state, speciesId, itemRef).parts;
  const diets = dietsOf(engine, state, speciesId);
  /** @type {EdiblePart[]} */
  const out = [];
  for (const { mat, w } of compositionOf(engine, state, itemRef)) {
    if (evalOnMaterial(engine, state, mat, path.gate) !== true) continue;
    // 路径自带吸收率（如盐分）：只要这个物种吃东西（有食性），不看食性对本源成分的利用比例。
    const best = path.assimilation !== null && diets.length > 0 ? fixedUnits8(path.assimilation) : bestOf(diets.map(({ entry }) => assimilationOf(engine, state, entry, mat)));
    if (typeof best === 'bigint') out.push(Object.freeze({ material: mat, massShare: w, assimilation: fixedToNumber8(best) }));
  }
  return out;
}

// 只由物品、它的材料（和物种）推出的几样读数：吃喝前后要反复问，按这几个实体缓存（材料与物品在 created 里的偏离值一变即作废）。
const ITEM_MEMO = Object.freeze({ supply: 'rules/body/edible.mjs#supplyOf', volumes: 'rules/body/edible.mjs#intakeVolumes', minutes: 'rules/body/edible.mjs#intakeMinutes' });

/**
 * 按物品与其材料（另加 also 里的实体）缓存 build 的结果。调用者不得改它。
 * @template T
 * @param {IntakeEngine} engine @param {unknown} state @param {string} itemRef @param {ReadonlyArray<unknown>} key @param {readonly string[]} also @param {() => T} build @returns {T}
 */
export function onItem(engine, state, itemRef, key, also, build) {
  return stateMemo(state, engine, key, (dep) => {
    for (const id of [...compositionOf(engine, state, itemRef).map(({ mat }) => mat), ...also]) dimInputsOf(Object(engine), id).forEach((path) => dep(path));
    return build();
  }, dimInputsOf(Object(engine), itemRef));
}

/**
 * supplyOf(engine, state, subjectId, itemRef, massKg) → Map<需要条目, 供给量>（卷二十一 R21-4.3、卷四 T-4 每份的摄入 = 质量 × w_m × 营养维度 × assimilation）：
 * 对每条写了 supplyDim 的身体需要条目，供给量 = Σ 计入的份 massKg × w_m × perKgRX(材料) × assimilation；perKgRX 读数未知的份不计（缺口）。
 * 供给为 0 的条目不列。单位即该需要日需量的单位（饱腹按兆焦、水按升）。
 * @param {IntakeEngine} engine @param {unknown} state @param {string} subjectId @param {string} itemRef @param {number} massKg @returns {ReadonlyMap<string, number>}
 */
export function supplyOf(engine, state, subjectId, itemRef, massKg) {
  return supplyOfSpecies(engine, state, bodyOf(engine, state, subjectId).speciesId, itemRef, massKg);
}

/** 同 supplyOf，按物种给（供给只取决于物种，还没实体化的人也能算）。 @param {IntakeEngine} engine @param {unknown} state @param {string} speciesId @param {string} itemRef @param {number} massKg @returns {ReadonlyMap<string, number>} */
export function supplyOfSpecies(engine, state, speciesId, itemRef, massKg) {
  return onItem(engine, state, itemRef, [ITEM_MEMO.supply, speciesId, itemRef, massKg], [speciesId], () => supplyBySpecies(engine, state, speciesId, itemRef, massKg));
}

/** supplyOf 的取值（不缓存）：只取决于物种、物品、材料与质量，同物种的人共用。 @param {IntakeEngine} engine @param {unknown} state @param {string} speciesId @param {string} itemRef @param {number} massKg @returns {ReadonlyMap<string, number>} */
function supplyBySpecies(engine, state, speciesId, itemRef, massKg) {
  const m8 = fixedUnits8(massKg);
  /** @type {Map<string, number>} */
  const out = new Map();
  for (const row of engine.needs.rows) {
    if (row.supplyDim === null) continue;
    const path = engine.intake.supply.get(row.supplyDim);
    if (path === undefined) continue;
    let q8 = ZERO8;
    for (const part of partsFor(engine, state, speciesId, itemRef, path)) {
      const base = evalOnMaterial(engine, state, part.material, path.perKg);
      const content = path.nutrient === null ? 1 : Object(matRead(engine, state, part.material, MAT.nutrients))[path.nutrient];
      if (typeof base !== 'number' || typeof content !== 'number') continue;
      const perKg = fixedToNumber8(fixedMultiply8(fixedUnits8(base), fixedUnits8(content)));
      q8 += fixedMultiply8(fixedMultiply8(fixedMultiply8(m8, fixedUnits8(part.massShare)), fixedUnits8(perKg)), fixedUnits8(part.assimilation));
    }
    if (q8 > ZERO8) out.set(row.id, fixedToNumber8(q8));
  }
  return out;
}

/** 一份材料吃喝时按哪种物态算（matterRows 从上到下第一条成立的行；耗时与胃里体积同用这一处）；没有即 E-DIM-UNKNOWN-READ。 @param {IntakeEngine} engine @param {unknown} state @param {string} itemRef @param {string} mat @returns {PaceRow} */
function paceRowOf(engine, state, itemRef, mat) {
  const row = engine.intake.paces.find((p) => p.gate === null || evalOnMaterial(engine, state, mat, p.gate) === true);
  if (row === undefined) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${itemRef}: no rules.${INTAKE.table}.${INTAKE.key}.${INTAKE.matterRows} row covers ${mat}`);
  return row;
}

/**
 * 一份东西吃下去占多少体积（升，10⁸ 定点），按物态分：Σ 质量 × 份额 ÷ 该份材料在所按物态下的密度。密度读不到即 E-DIM-UNKNOWN-READ，不拿别的物态顶替。
 * @param {IntakeEngine} engine @param {unknown} state @param {string} itemRef @param {number} massKg @returns {ReadonlyMap<string, bigint>}
 */
export function intakeVolumes(engine, state, itemRef, massKg) {
  return onItem(engine, state, itemRef, [ITEM_MEMO.volumes, itemRef, massKg], [], () => volumesOf(engine, state, itemRef, massKg));
}

/** intakeVolumes 的取值（不缓存）。 @param {IntakeEngine} engine @param {unknown} state @param {string} itemRef @param {number} massKg @returns {ReadonlyMap<string, bigint>} */
function volumesOf(engine, state, itemRef, massKg) {
  /** @type {Map<string, bigint>} */
  const out = new Map();
  for (const { mat, w } of compositionOf(engine, state, itemRef)) {
    const { matter } = paceRowOf(engine, state, itemRef, mat);
    const density = Object(matRead(engine, state, mat, DENSITY))[matter.slice(matter.indexOf(CODE_SEP) + 1)];
    if (typeof density !== 'number') throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${itemRef}: ${mat} has no density as ${matter}`);
    const liters = fixedDivide8(fixedMultiply8(fixedUnits8(massKg), fixedUnits8(w)), fixedUnits8(density));
    out.set(matter, (out.get(matter) ?? ZERO8) + liters);
  }
  return out;
}

/**
 * 吃喝一份东西要多少分钟（李白 2026-11-30 裁定 D3）：逐份材料按 rules.body.intake.matterRows 从上到下第一条成立的行定物态，用该物态的速率；
 * Σ 质量 × 份额 ÷ 速率，全程整数有理数，最后一次向上取整。有一份定不了物态（没有行成立）即 E-DIM-UNKNOWN-READ，不拿缺省速率顶替。
 * @param {IntakeEngine} engine @param {unknown} state @param {string} itemRef @param {number} massKg @returns {number}
 */
export function intakeMinutes(engine, state, itemRef, massKg) {
  return onItem(engine, state, itemRef, [ITEM_MEMO.minutes, itemRef, massKg], [], () => minutesOf(engine, state, itemRef, massKg));
}

/** intakeMinutes 的取值（不缓存）。 @param {IntakeEngine} engine @param {unknown} state @param {string} itemRef @param {number} massKg @returns {number} */
function minutesOf(engine, state, itemRef, massKg) {
  const m8 = fixedUnits8(massKg);
  const one = fixedUnits8(1);
  let num = ZERO8;
  let den = 1n;
  for (const { mat, w } of compositionOf(engine, state, itemRef)) {
    const row = paceRowOf(engine, state, itemRef, mat);
    const d = one * row.pace8;
    num = num * d + m8 * fixedUnits8(w) * den;
    den *= d;
  }
  return Number((num + den - 1n) / den);
}
