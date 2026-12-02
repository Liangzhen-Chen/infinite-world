// S2-N1 单测：代谢三率与身体需要的整拍推进（卷四 §4.7 T-1、T-3、T-6；卷二十一 R21-1.7、R21-1.8、R21-1.10、R21-4.1–R21-4.4；卷二十 :505）。写码方自补，不作验收依据。
// 期望值按卷文公式从世界数据现算（代谢曲线、阶段表、需要条目、rules.health），不抄仓库计数。前提一律由真实入口产生：init 开局、选来历建化身、world.advance 推进。
// 坏数据与零代谢物种只改测试副本（mountKernel 收副本），不改 world/。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import * as plugin from '../../server-plugin/index.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { mergeOwners, shardDirOf } from '../../server-plugin/rules/load/registry-shards.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { statusStageModifiers } from '../../server-plugin/rules/status/stage-mods.mjs';
import { needSubjects, scanNeedSubjects } from '../../server-plugin/rules/status/need.mjs';
import { relativeAgesOf } from '../../server-plugin/rules/body/body.mjs';
import { fixedUnits } from '../../server-plugin/kernel/det-math.mjs';

const ONT = new URL('../../world/ontology/', import.meta.url);
const json = (f) => JSON.parse(readFileSync(new URL(f, ONT), 'utf8'));
const dirs = [];
after(() => { for (const d of dirs) removeTempRoot(d); });
const tmp = (tag) => { const d = testTempRoot(tag); dirs.push(d); return d; };

// ---- 世界数据现算的量 ----
const rule = (file, key) => json(`../rules/tables/${file}`).rows.find((r) => r.key === key).value;
const HEALTH = { tick: rule('health.json', 'tickMinutes'), fatPerKg: rule('health.json', 'fatSatietyPerKg'), cause: rule('health.json', 'statusDeathCause'), verbs: rule('health.json', 'statusVerbs') };
const METAB = rule('body.json', 'metabolism');
const STAGES = rule('life.json', 'stages');
const NEEDS = json('dimensions/_vocab.json').families.body_need.entries;
const STATUS_ROWS = json('dimensions/status.json').rows;
const SPECIES = json('dimensions/species.json').rows;
const units = json('dimensions/_units.json').units;
const si = (id) => units.find((u) => u.id === id).si;
const MIN_PER_DAY = si('day') / si('minute');
const astro = rule('astro.json', 'yearDays');
const MIN_PER_YEAR = (astro.num / astro.den) * MIN_PER_DAY;
const lerp = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return pts[i - 1][1] + ((x - pts[i - 1][0]) * (pts[i][1] - pts[i - 1][1])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
};
// 条目按 needDim 找：一级（不被 overflowTo 指）与下级。
const needBy = (dimKey) => Object.entries(NEEDS).filter(([, e]) => e.needDim === dimKey);
const pointed = new Set(Object.values(NEEDS).map((e) => e.overflowTo).filter(Boolean));
const primaryOf = (dimKey) => needBy(dimKey).find(([id]) => !pointed.has(id));
const DAY_TICKS = MIN_PER_DAY / HEALTH.tick;

/** 真实入口开一局并选来历建化身；返回 {g, av}。 */
async function opened(tag) {
  const g = await plugin.init(express.Router(), { saveRoot: tmp(tag) });
  const tpl = g.menu(null).affordances.find((x) => (x.act ?? x.id) === 'act_choose_origin')?.slots?.origin?.[0];
  const r = await g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const av = Object.keys(g.state.created).find((k) => g.state.created[k].kind === 'person');
  return { g, av, tpl };
}
const clock = (g) => g.state.clock.minute;
const sevOf = (g, av, status) => g.state.statuses?.[av]?.[status]?.severity;
const verbs = (g, verb) => g.logBook.entries.filter((e) => e.verb === verb);
// 只看某一主体的需要动词（开局物化后居民也有需要实例，S2-A1 合入后前提变了：不能再按全簿计数）。
const verbsOf = (g, verb, subject) => verbs(g, verb).filter((e) => e.payload?.subject === subject);
/** 推进到下一个整拍边界之前 1 分钟（边界由 tickMinutes 从纪元起算，卷二十一 R21-1.8）。 */
const toBeforeBoundary = (g) => { const c = clock(g); const left = HEALTH.tick - (((c % HEALTH.tick) + HEALTH.tick) % HEALTH.tick); if (left > 1) assert.equal(g.advance(left - 1).ok, true); };

test('三率手算（卷四 T-1、T-3）：base 按曲线 × 代谢倍率 × 阶段因子现算，无修正时 value 等于 base；fatKg = 体重 × 储备组织份额', async () => {
  const { g, av } = await opened('n1-rates-');
  const p = g.state.created[av].props;
  const sp = SPECIES[p.species];
  const m = g.views.bodyView(av).massKg.value;
  const age = clock(g) - p.birthMinute;
  const relM = age / MIN_PER_YEAR / sp.maturityYears;
  const relA = age / MIN_PER_YEAR / p.lifespanYears;
  const stage = STAGES.filter((s) => relM >= s.relMaturityMin && relA >= s.relAgeMin).pop();
  const r = g.views.metabolismOf(av);
  assert.ok(Math.abs(r.food.base - lerp(METAB.energyCurve, m) * sp.metabolismMult * stage.foodFactor) < 2e-3, JSON.stringify(r.food));
  assert.ok(Math.abs(r.water.base - lerp(METAB.waterCurve, m) * sp.metabolismMult) < 2e-3, JSON.stringify(r.water));
  assert.ok(Math.abs(r.sleep.base - sp.sleepHoursPerDay * stage.sleepFactor) < 2e-3, JSON.stringify(r.sleep));
  for (const k of ['food', 'water', 'sleep']) assert.equal(r[k].value, r[k].base);
  const plan = json('dimensions/body_plan.json').rows[SPECIES[p.species].bodyPlan].tissueFractions;
  const tissue = json('dimensions/_vocab.json').families.tissue.entries;
  const share = Object.entries(plan).filter(([t, w]) => w !== null && tissue[t].reserve === true).reduce((a, [, w]) => a + w, 0);
  assert.ok(Math.abs(r.fatKg.value - m * share) < 2e-3, JSON.stringify(r.fatKg));
});

test('开局化身落在成年阶段（卷四 L-1 下界闭、S1-3c 开局年龄取成年下界）：relMaturity ≥ 首个成年行下界，三率按该行的 foodFactor、sleepFactor', async () => {
  const { g, av } = await opened('n1-adult-');
  const lifeStages = json('dimensions/_vocab.json').families.life_stage.entries;
  const adult = STAGES.find((s) => lifeStages[s.stage].adult === true);
  const { relMaturity } = relativeAgesOf(g.engine, g.state, av);
  assert.ok(relMaturity >= fixedUnits(adult.relMaturityMin), String(relMaturity));
  const sp = SPECIES[g.state.created[av].props.species];
  const r = g.views.metabolismOf(av);
  assert.ok(Math.abs(r.sleep.base - sp.sleepHoursPerDay * adult.sleepFactor) < 2e-3, JSON.stringify(r.sleep));
  const m = g.views.bodyView(av).massKg.value;
  assert.ok(Math.abs(r.food.base - lerp(METAB.energyCurve, m) * sp.metabolismMult * adult.foodFactor) < 2e-3, JSON.stringify(r.food));
});

test('整拍对齐（R21-1.8、卷二十 :505）：边界前 1 分钟没有实例与需要动词；越过边界一级条目各新建一个实例、onset 恰各一条', async () => {
  const { g, av } = await opened('n1-beat-');
  toBeforeBoundary(g);
  assert.equal(g.state.statuses?.[av], undefined);
  // 居民会自己行动（ALIVE-1，李白 12-01 批 T3）：吃喝睡之前先结算到当刻，所以首拍前就有他们的 onset。化身仍恰为 0；每一条的主体都是会自己拿主意的居民，且留有结算记录。
  assert.equal(verbsOf(g, HEALTH.verbs.onset, av).length, 0);
  for (const e of verbs(g, HEALTH.verbs.onset)) {
    assert.ok(g.state.minds[e.payload.subject] !== undefined, `${e.payload.subject} 是会自己拿主意的居民`);
    assert.ok(Number.isInteger(g.state.needSettled?.[e.payload.subject]), `${e.payload.subject} 结算过`);
  }
  assert.equal(g.advance(1).ok, true);
  assert.equal(clock(g) % HEALTH.tick, 0);
  const primaries = Object.entries(NEEDS).filter(([id]) => !pointed.has(id)).map(([, e]) => e.status).sort();
  assert.deepEqual(Object.keys(g.state.statuses[av]).sort(), primaries);
  assert.deepEqual(verbsOf(g, HEALTH.verbs.onset, av).map((e) => e.payload.status).sort(), primaries);
  for (const e of verbsOf(g, HEALTH.verbs.onset, av)) assert.deepEqual([e.payload.subject, e.payload.at, e.payload.prevStage], [av, clock(g), null]);
});

test('分段无关（R21-1.8）：同一局一次推进 3 天与分 10、7、余下若干段推进到同一分钟，state 逐位相同', async () => {
  const a = await opened('n1-seg-a-');
  const b = await opened('n1-seg-b-');
  assert.equal(canonical(a.g.state), canonical(b.g.state));
  const total = 3 * MIN_PER_DAY;
  assert.equal(a.g.advance(total).ok, true);
  let left = total;
  for (const part of [10, 7, 359, 1, 721]) { assert.equal(b.g.advance(part).ok, true); left -= part; }
  assert.equal(b.g.advance(left).ok, true);
  assert.equal(canonical(a.g.state), canonical(b.g.state));
});

test('饱腹涨满后溢出到储备、渴与困按日需与储备涨（R21-4.1、R21-4.2、R21-4.4）：2 天整按手算', async () => {
  const { g, av } = await opened('n1-overflow-');
  toBeforeBoundary(g);
  assert.equal(g.advance(1).ok, true);
  const r = g.views.metabolismOf(av);
  const m = g.views.bodyView(av).massKg.value;
  assert.equal(g.advance(2 * MIN_PER_DAY - HEALTH.tick).ok, true); // 共 2 天 = 2 × DAY_TICKS 拍
  const [, food] = primaryOf('dailyFoodNeed');
  const reserve = NEEDS[food.overflowTo];
  assert.equal(sevOf(g, av, food.status), 1);
  // 第 DAY_TICKS 拍后饱腹满欠，其后每拍被钳掉的量折到储备：e × R_food ÷ R_reserve，R_food = D0 × 1，R_reserve = fatKg × fatSatietyPerKg。
  const overflowDays = 2 - 1;
  assert.ok(Math.abs(sevOf(g, av, reserve.status) - (overflowDays * r.food.base) / (r.fatKg.value * HEALTH.fatPerKg)) < 1e-4, String(sevOf(g, av, reserve.status)));
  const [, sleep] = primaryOf('dailySleepNeed');
  assert.ok(Math.abs(sevOf(g, av, sleep.status) - 2 / Number(sleep.reserveDaysRX)) < 1e-6);
  const [, water] = primaryOf('dailyWaterNeed');
  // reserveDaysRX = subject.massKg × 0.2 ÷ need0 → R = 0.2 × massKg（数值从条目原文取系数）。
  const coef = Number(/\*\s*([0-9.]+)\s*\//.exec(water.reserveDaysRX)[1]);
  assert.ok(Math.abs(sevOf(g, av, water.status) - (2 * r.water.base) / (coef * m)) < 1e-4);
  assert.equal(verbsOf(g, HEALTH.verbs.onset, av).filter((e) => e.payload.status === reserve.status).length, 1);
});

test('照实致死（R21-1.7）与死者不再写入（卷二十一 :300）：最先到 lethal 的一行调 die，cause 取 statusDeathCause、source 取该状态行', async () => {
  const { g, av } = await opened('n1-death-');
  let days = 0;
  while (g.state.terminated?.[av] === undefined && days < 60) { assert.equal(g.advance(MIN_PER_DAY).ok, true); days += 1; }
  assert.notEqual(g.state.terminated?.[av], undefined, '60 天内应死');
  const ev = verbs(g, 'verb_entity_terminated').find((e) => e.payload.id === av);
  assert.equal(ev.payload.cause, HEALTH.cause);
  assert.ok(Object.values(NEEDS).some((n) => n.status === ev.payload.source && STATUS_ROWS[n.status].severity.lethal !== null));
  assert.equal(g.state.statuses?.[av], undefined);
  const n = g.logBook.entries.length;
  assert.equal(g.advance(MIN_PER_DAY).ok, true);
  assert.equal(g.state.statuses?.[av], undefined);
  assert.equal(g.logBook.entries.filter((e, i) => i >= n && e.targets?.includes(av)).length, 0);
});

test('档修正（R21-1.3、R21-4.5）：渴进入高档后 bodyView 能力 value 低于 base，差值等于档上的 mul 修正', async () => {
  const { g, av } = await opened('n1-weak-');
  const [, water] = primaryOf('dailyWaterNeed');
  const stages = STATUS_ROWS[water.status].stages;
  const top = stages[stages.length - 1];
  const mod = top.modifiers[0];
  const cap = mod.target.split('.')[1];
  const others = (s) => Object.values(NEEDS).filter((n) => n.status !== water.status).some((n) => (STATUS_ROWS[n.status].stages || []).some((st) => st.minSeverity <= (sevOf(g, av, n.status) ?? 0) && st.modifiers.some((x) => x.target === mod.target)));
  while ((sevOf(g, av, water.status) ?? 0) < top.minSeverity) assert.equal(g.advance(HEALTH.tick).ok, true);
  assert.equal(g.state.terminated?.[av], undefined);
  const f = g.views.bodyView(av).dims[cap];
  const [value, base] = [Number(f.value), Number(f.base)];
  if (!others()) assert.ok(Math.abs(value - base * (1 + mod.value)) < 2e-3, JSON.stringify(f));
  assert.ok(value < base);
});

test('个体索引（主会话 Q7 甲）：缓存结果与从空重建逐项相同；建一个人后索引随之更新', async () => {
  const { g, tpl } = await opened('n1-index-');
  const a = needSubjects(g.engine, g.state);
  assert.deepEqual([...a], [...scanNeedSubjects(g.engine, g.state)]);
  assert.ok(a.length > 0);
  // 以来历行为模板经真实 create 提案建一个 NPC（同 e2e 零 mock 补充的做法，模板与物种取菜单与数据，不写 id）。
  const species = g.state.created[a[0]].props.species;
  assert.equal(g.submitProposal({ effects: [{ op: 'create', kind: 'person', template: tpl, facts: { species } }] }).ok, true);
  const b = needSubjects(g.engine, g.state);
  assert.equal(b.length, a.length + 1);
  assert.deepEqual([...b], [...scanNeedSubjects(g.engine, g.state)]);
});

// ---- 测试副本（坏数据与零代谢物种）----
function ownersOf() {
  const main = 'world/ontology/state-owners.json';
  const dir = new URL(`../../${shardDirOf(main)}/`, ONT);
  const names = existsSync(dir) ? readdirSync(dir).sort() : [];
  const shards = names.map((n) => ({ file: `${shardDirOf(main)}/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return JSON.parse(JSON.stringify(mergeOwners({ file: main, doc: json('state-owners.json') }, shards).doc));
}
function rawWorld() {
  const dir = new URL('dimensions/', ONT);
  const registryRows = json('../rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))),
    namedStructsDoc: json('named-structs.json'), owners: ownersOf(), registryRows,
    tableDocs: Object.fromEntries(registryRows.map((r) => [r.code, json(`../rules/${r.file}`)])),
    digestExclude: json('../rules/tables/digest-exclude.json').paths, primitivesDoc: json('primitives.json'),
    vocabDoc: json('dimensions/_vocab.json'), unitsDoc: json('dimensions/_units.json'), distributionsDoc: json('dimensions/_distributions.json'),
  };
}
// 区域足迹烘焙产物（S2-G4a：mountKernel 的 caps.bakes 必填，同 index.mjs#capsOf 读 world/bake/grid-w0.json）。
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('../../world/bake/grid-w0.json', import.meta.url), 'utf8')) });
const mount = (raw) => mountKernel(raw, { digestCap: createDigestCap(), saveRoot: pathToFileURL(join(tmp('n1-raw-'), '/')), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([statusStageModifiers]), bakes: BAKES });
const docOf = (raw, kind) => raw.dimensionDocs.find((d) => d.kind === kind);
const statusOfNeed = (raw, pick) => docOf(raw, 'status').rows[raw.vocabDoc.families.body_need.entries[pick].status];

test('零代谢（卷四 T-6、卷二十一 R21-4.1）：副本里物种 metabolismMult = 0，其个体三率恒 0，任意整拍都不建需要实例、不报错', () => {
  const raw = rawWorld();
  const sp = Object.keys(docOf(raw, 'species').rows).find((k) => docOf(raw, 'species').rows[k].metabolismMult > 0);
  docOf(raw, 'species').rows[sp].metabolismMult = 0;
  docOf(raw, 'person').rows = { creature_tpl_zero: { species: sp } };
  const w = mount(raw);
  const now = w.state.clock.minute;
  const yrs = docOf(raw, 'species').rows[sp].maturityYears;
  assert.equal(w.submitProposal({ effects: [{ op: 'create', kind: 'person', template: 'creature_tpl_zero', facts: { adultMassKg: 60, birthMinute: now - Math.ceil(yrs * MIN_PER_YEAR) } }] }).ok, true);
  const id = Object.keys(w.state.created).find((k) => w.state.created[k].template === 'creature_tpl_zero');
  const r = w.views.metabolismOf(id);
  assert.deepEqual([r.food.base, r.water.base, r.sleep.base], [0, 0, 0]);
  assert.equal(w.advance(2 * MIN_PER_DAY).ok, true);
  assert.equal(w.state.statuses?.[id], undefined);
});

test('装配期白名单与溢出链（卷二十一 :658、R21-4.4、R21-4.2）：亏空行 initial 非 0、溢出成环、reserveDaysRX 读时钟，开局即 E-MED-NEED-CYCLE', () => {
  const first = (raw) => Object.keys(raw.vocabDoc.families.body_need.entries).sort()[0];
  const a = rawWorld();
  statusOfNeed(a, first(a)).severity.initial = 0.1;
  assert.throws(() => mount(a), /E-MED-NEED-CYCLE/);
  const b = rawWorld();
  const ents = b.vocabDoc.families.body_need.entries;
  const [x, y] = Object.keys(ents).sort();
  ents[x].overflowTo = y; ents[y].overflowTo = x;
  assert.throws(() => mount(b), /E-MED-NEED-CYCLE/);
  const c = rawWorld();
  c.vocabDoc.families.body_need.entries[first(c)].reserveDaysRX = 'clock.day + 1';
  assert.throws(() => mount(c), /E-MED-NEED-CYCLE/);
});
