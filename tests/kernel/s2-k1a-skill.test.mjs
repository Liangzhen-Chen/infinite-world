// S2-K1a 单测：技能表、读数链与开局技能初值（写码方自补，不作验收依据；卷十四 SK-4、SK-5、DG-2、§2.7，卷四 C-7）。
// 期望值按卷文公式手算（生锈例照卷十四:769 的铁匠比例），前提在测试里先造：世界数据经测试副本改动，不改 world/；推进时间走真实 time 提案。
// 存档根目录用 tests/accept/temp-root.mjs#testTempRoot。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testTempRoot } from '../accept/temp-root.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { minutesPerDay } from '../../server-plugin/rules/time_env/calendar.mjs';
import { seedSkills } from '../../server-plugin/rules/skill/skill.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { mergeOwners, shardDirOf } from '../../server-plugin/rules/load/registry-shards.mjs';

const W = new URL('../../world/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, W), 'utf8'));
const OWNERS_MAIN = 'world/ontology/state-owners.json';
function owners() {
  const dir = new URL(`../../${shardDirOf(OWNERS_MAIN)}/`, import.meta.url);
  const names = existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.json')).sort() : [];
  const shards = names.map((n) => ({ file: `${shardDirOf(OWNERS_MAIN)}/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return JSON.parse(JSON.stringify(mergeOwners({ file: OWNERS_MAIN, doc: json('ontology/state-owners.json') }, shards).doc));
}
/** 世界数据原文（与 index.mjs#readWorld 同形），每次新读一份可改的副本。 */
function rawWorld() {
  const dims = new URL('ontology/dimensions/', W);
  const acts = new URL('actions/', W);
  const registryRows = json('rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dims).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dims), 'utf8'))),
    namedStructsDoc: json('ontology/named-structs.json'),
    owners: owners(),
    registryRows,
    tableDocs: Object.fromEntries(registryRows.map((r) => [r.code, json(`rules/${r.file}`)])),
    digestExclude: json('rules/tables/digest-exclude.json').paths,
    primitivesDoc: json('ontology/primitives.json'),
    vocabDoc: json('ontology/dimensions/_vocab.json'),
    unitsDoc: json('ontology/dimensions/_units.json'),
    distributionsDoc: json('ontology/dimensions/_distributions.json'),
    effectsDoc: json('ontology/dimensions/_effects.json'),
    actionDocs: readdirSync(acts).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, acts), 'utf8'))),
  };
}
// 区域足迹烘焙产物（S2-G4a：mountKernel 的 caps.bakes 必填，同 index.mjs#capsOf 读 world/bake/grid-w0.json）。
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('../../world/bake/grid-w0.json', import.meta.url), 'utf8')) });
const caps = (tag) => ({ digestCap: createDigestCap(), saveRoot: pathToFileURL(join(testTempRoot(tag), '/')), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([]), bakes: BAKES });
const mount = (raw, tag) => mountKernel(raw, caps(tag));
const skillDoc = (raw) => raw.dimensionDocs.find((d) => d.kind === 'skill');
const ruleOf = (raw, code, key) => raw.tableDocs[code].rows.find((r) => r.key === key).value;
const ORIGINS = (raw) => raw.vocabDoc.families.origin.entries;
const originOfTemplate = (raw, tpl) => raw.dimensionDocs.find((d) => d.kind === 'person').rows[tpl].origin;
const trunc = (x) => Math.trunc(x + 1e-9);

/** 开局候选里第一个出身条目带 startingSkills 的来历的候选号与出身代号（不写死来历代号）。 */
function seededOrigin(raw, g) {
  const cands = g.menu(null).affordances[0].slots.origin;
  const index = cands.findIndex((tpl) => Object.hasOwn(ORIGINS(raw)[originOfTemplate(raw, tpl)] || {}, 'startingSkills'));
  assert.ok(index >= 0, 'some open origin carries startingSkills');
  return { index, origin: originOfTemplate(raw, cands[index]) };
}
function spawn(g, index) {
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: index, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return controlledEntities(g.engine, g.state)[0];
}
const days = (g, n) => g.submitProposal({ effects: [{ op: 'time', minutes: n * minutesPerDay(g.engine) }] });

/** 手算的身体折算系数：max(bodyFloor, Σ 权重 × bodyView 能力当前值)（卷十四:745、卷四 C-7）。 */
function bodyFactor(raw, g, avatar, weights) {
  const caps = raw.vocabDoc.families.capability.entries;
  const dims = g.views.bodyView(avatar).dims;
  const entries = Object.entries(weights);
  const f = entries.length === 0 ? 1 : entries.reduce((s, [c, w]) => s + w * dims[caps[c].dimKey].value, 0);
  return Math.max(ruleOf(raw, 'skill', 'bodyFloor'), f);
}

test('1 开局按出身条目建档：self.skills 列出 startingSkills 每一项，读数 = 初值 × 身体折算（刚建档不生锈），chain 首项为存储值', () => {
  const raw = rawWorld();
  const g = mount(raw, 's2k1a-seed-');
  const { index, origin } = seededOrigin(raw, g);
  const avatar = spawn(g, index);
  const want = ORIGINS(raw)[origin].startingSkills;
  const self = g.menu(avatar).self;
  assert.deepEqual(self.skills.map((s) => s.skill), Object.keys(want).sort());
  for (const s of self.skills) {
    const row = skillDoc(raw).rows[s.skill];
    assert.equal(s.value, trunc(want[s.skill] * bodyFactor(raw, g, avatar, row.capabilityWeights)), s.skill);
    assert.equal(s.base, want[s.skill]);
    const fact = g.views.skillValueOf(avatar, s.skill);
    assert.equal(fact.chain[0].step, 'stored');
    assert.equal(fact.chain[0].value, want[s.skill]);
    assert.equal(fact.value, s.value);
    // 技能阶：sband 中 minScore ≤ 读数的最高一档。
    const bands = Object.entries(raw.vocabDoc.families.sband.entries).filter(([, e]) => e.minScore <= s.value).sort((a, b) => a[1].minScore - b[1].minScore);
    assert.equal(s.band, bands.length === 0 ? null : bands[bands.length - 1][0]);
  }
});

test('2 出身条目没写 startingSkills 即不建技能记录（未知，不当作 0 级记录）', () => {
  const raw = rawWorld();
  const g = mount(raw, 's2k1a-none-');
  const cands = g.menu(null).affordances[0].slots.origin;
  const index = cands.findIndex((tpl) => !Object.hasOwn(ORIGINS(raw)[originOfTemplate(raw, tpl)] || {}, 'startingSkills'));
  assert.ok(index >= 0);
  const avatar = spawn(g, index);
  assert.deepEqual(g.menu(avatar).self.skills, []);
});

/**
 * 读数链前提（测试副本）：所选来历带 A=1200（铁匠例）与 C=520；A 按卷十四:764 的比例生锈（rustFloor 0.5），宽限 0、每日 0.37 使闲置 2 日即 0.74；
 * B 与 A 同类（transfer 0.8，没有记录）；C 前置 A ≥ 1000、无前置上限 300、不生锈；全部 capabilityWeights 为空（不靠身体，系数恒 1）。
 */
function chainWorld(mutate) {
  const raw = rawWorld();
  const doc = skillDoc(raw);
  const base = { capabilityWeights: {}, prereqs: null, capWithoutPrereq: null, rustPerDay: null, rustGraceDays: null, rustFloor: null, sources: Object.keys(raw.vocabDoc.families.learn_source.entries).slice(0, 1), transfer: {} };
  doc.classes.class_skill_t = { defaultMember: 'skill_t_a' };
  doc.rows.skill_t_a = { ...base, classes: ['class_skill_t'], rustPerDay: 0.37, rustGraceDays: 0, rustFloor: 0.5, transfer: { class_skill_t: 0.8 } };
  doc.rows.skill_t_b = { ...base, classes: ['class_skill_t'], rustPerDay: 0.37, rustGraceDays: 0, rustFloor: 0.5, transfer: { class_skill_t: 0.8 } };
  doc.rows.skill_t_c = { ...base, prereqs: { groups: [[{ skills: { skill_t_a: 1000 } }]] }, capWithoutPrereq: 300 };
  if (mutate) mutate(raw, doc);
  return raw;
}
function chainGame(tag) {
  const raw = chainWorld();
  const g0 = mount(raw, `${tag}probe-`);
  const { origin } = seededOrigin(raw, g0);
  ORIGINS(raw)[origin].startingSkills = { skill_t_a: 1200, skill_t_c: 520 };
  const g = mount(raw, tag);
  return { raw, g, avatar: spawn(g, seededOrigin(raw, g).index) };
}

test('3 生锈（SK-4）与前置封顶（DG-2）：闲置量 0.74 → 保留 0.48，A 读数 600 + 600 × 0.48 = 888；A 低于 1000 后 C 钳到 300，存储值不变', () => {
  const { g, avatar } = chainGame('s2k1a-rust-');
  assert.equal(g.views.skillValueOf(avatar, 'skill_t_a').value, 1200);
  assert.equal(g.views.skillValueOf(avatar, 'skill_t_c').value, 520);
  days(g, 2);
  const a = g.views.skillValueOf(avatar, 'skill_t_a');
  assert.equal(a.value, 888);
  assert.equal(a.chain[0].value, 1200);
  const c = g.views.skillValueOf(avatar, 'skill_t_c');
  assert.equal(c.value, 300);
  assert.equal(c.chain[0].value, 520);
  assert.equal(c.chain.find((s) => s.step === 'prereq').value, 300);
});

test('4 同类折算（SK-5 ③）：B 没有记录，读数 = A 生锈后 888 × 0.8 = 710.4 → 710；B 不在 skillsOf 里（没有记录）', () => {
  const { g, avatar } = chainGame('s2k1a-transfer-');
  days(g, 2);
  assert.equal(g.views.skillValueOf(avatar, 'skill_t_b').value, 710);
  assert.equal(g.views.skillValueOf(avatar, 'class_skill_t').value, 888);
  assert.deepEqual(g.menu(avatar).self.skills.map((s) => s.skill), ['skill_t_a', 'skill_t_c']);
});

test('5 读数链逐条：首项为存储值，各步不越过前一步的方向（生锈不增、折算取大、封顶取小）；末项截断即读数', () => {
  const { g, avatar } = chainGame('s2k1a-chain-');
  days(g, 2);
  for (const id of ['skill_t_a', 'skill_t_b', 'skill_t_c']) {
    const f = g.views.skillValueOf(avatar, id);
    const v = Object.fromEntries(f.chain.map((s) => [s.step, s.value]));
    assert.deepEqual(f.chain.map((s) => s.step), ['stored', 'rust', 'transfer', 'prereq', 'body', 'modifiers']);
    assert.ok(v.rust <= v.stored && v.transfer >= v.rust && v.prereq <= v.transfer);
    assert.equal(f.value, Math.trunc(v.modifiers));
  }
});

test('6 身体折算（SK-5 ⑤）：capabilityWeights 非空时读数 = 存储值 × max(bodyFloor, Σ 权重 × 能力值)', () => {
  const raw = chainWorld((r, doc) => { doc.rows.skill_t_a.capabilityWeights = { cap_manipulation: 0.5, cap_sight: 0.5 }; });
  const g0 = mount(raw, 's2k1a-body-probe-');
  const { origin } = seededOrigin(raw, g0);
  ORIGINS(raw)[origin].startingSkills = { skill_t_a: 1200 };
  const g = mount(raw, 's2k1a-body-');
  const avatar = spawn(g, seededOrigin(raw, g).index);
  const f = g.views.skillValueOf(avatar, 'skill_t_a');
  assert.equal(f.value, trunc(1200 * bodyFactor(raw, g, avatar, { cap_manipulation: 0.5, cap_sight: 0.5 })));
});

test('7 加载期拒绝（卷十四 §2.7）：权重、来源、前置成环、未建选择器、折算键、类别成员', () => {
  const rejects = (mutate, code) => assert.throws(() => mount(chainWorld(mutate), 's2k1a-load-'), (e) => Object(e).code === code, code);
  rejects((r, d) => { d.rows.skill_t_a.capabilityWeights = { cap_manipulation: 0.5, cap_sight: 0.4 }; }, 'E-SKILL-WEIGHTS');
  rejects((r, d) => { d.rows.skill_t_a.capabilityWeights = { cap_manipulation: 1, cap_sight: 0 }; }, 'E-SKILL-WEIGHTS');
  rejects((r, d) => { d.rows.skill_t_a.sources = []; }, 'E-SKILL-SOURCE-NONE');
  rejects((r, d) => { d.rows.skill_t_a.prereqs = { groups: [[{ skills: { skill_t_c: 10 } }]] }; d.rows.skill_t_a.capWithoutPrereq = 100; }, 'E-SKILL-PREREQ-CYCLE');
  rejects((r, d) => { d.rows.skill_t_c.prereqs = { groups: [[{ skills: { class_skill_t: 10 } }]] }; d.rows.skill_t_a.prereqs = { groups: [[{ skills: { skill_t_c: 10 } }]] }; d.rows.skill_t_a.capWithoutPrereq = 1; }, 'E-SKILL-PREREQ-CYCLE');
  for (const sel of ['knows', 'certs', 'perks', 'deeds']) rejects((r, d) => { d.rows.skill_t_c.prereqs = { groups: [[{ [sel]: sel === 'knows' || sel === 'perks' ? [] : {} }]] }; }, 'E-PREQ-SELECTOR');
  rejects((r, d) => { d.rows.skill_t_c.transfer = { class_skill_t: 0.5 }; }, 'E-SKILL-TRANSFER-CLASS');
  rejects((r, d) => { d.classes.class_skill_t.defaultMember = 'skill_t_c'; }, 'E-SKILL-CLASS-MEMBER');
  rejects((r, d) => { d.rows.skill_t_c.capWithoutPrereq = null; }, 'E-DIM-REQUIRED-MISSING');
});

test('8 seedSkills 只在 instantiatePerson 内调用：生产代码唯一调用点在 person.mjs 的 instantiatePerson；建档后再调即 E-DIM-ID-DUPLICATE', () => {
  const root = new URL('../../server-plugin/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.mjs'));
  const calls = files.flatMap((f) => readFileSync(new URL(f.replace(/\\/g, '/'), root), 'utf8').split('\n').map((line, i) => ({ f: f.replace(/\\/g, '/'), i, line })))
    .filter((x) => /\bseedSkills\(/.test(x.line) && !/function seedSkills\(/.test(x.line) && !/^\s*(\/\/|\*|\/\*)/.test(x.line));
  assert.deepEqual(calls.map((x) => x.f), ['rules/body/person.mjs']);
  const text = readFileSync(new URL('rules/body/person.mjs', root), 'utf8').replace(/\r\n/g, '\n'); // 检出可能是 CRLF（core.autocrlf），按行尾归一后找函数体
  const fnStart = text.indexOf('export function instantiatePerson(');
  const fnEnd = text.indexOf('\n}\n', fnStart);
  const at = text.indexOf('seedSkills(', fnStart);
  assert.ok(fnStart >= 0 && at > fnStart && at < fnEnd, 'seedSkills is called inside instantiatePerson');
  const raw = rawWorld();
  const g = mount(raw, 's2k1a-reseed-');
  const avatar = spawn(g, seededOrigin(raw, g).index);
  const r = runTransaction(g.engine, g.state, (tx) => seedSkills(g.engine, g.state, avatar, { skills: {} }, tx));
  assert.equal(r.ok, false);
  assert.equal(r.code, 'E-DIM-ID-DUPLICATE');
  assert.ok(dim(g.engine, g.state, 'person', avatar, 'origin').value);
});
