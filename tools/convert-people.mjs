// 手写居民转换器（S2-A1，取代 tools/convert-people-hw.mjs；旧文件与 world/people/opening-roster-hw.json 已删（亮圳 11-28 14:22 批准））。
// 把旧人物作者数据（world/people/baseline.json、residents.json、households.json）转成三处世界数据，只含代号与数值：
//   ① person 表作者行（world/ontology/dimensions/person.json rows）：species、sex、culture、birthplace、birthMinute、origin、household、homePlace，旧数据写了 startingSkills 的另带 skills（开局手艺）；
//   ② org 表家户行（world/ontology/dimensions/org.json rows）：户籍索引里有成员被转、而 org 表还没有作者行的户，照 H-1 格式补；
//   ③ 名字（world/i18n/labels.zh.json）：规则行不写显示文字（卷十 R10-9.8 :780），名字进 labels。
// 依据：手写的具名个体是 person 表作者行，与来历模板同表同格式（卷十 R10-9.3 :775、R10-9.7 :779）；出生时刻必给（卷四 P-4 :984），
//   birthMinute = rules.gen.genesisMinute − 年龄 × 一年的分钟数（年、分钟的折算取 _units.json，与 rules/body/person.mjs 同向零截断）；
//   出生地旧数据没有，取所属地域 scope（卷四 :997 迁移示例，同 H-4 先例，是迁移取值）；有户的 homePlace 取家户行 seat，无户的取旧数据 home.location 或 location。
// 不转的（S2-A1 主会话 Q6、Q7、Q8）：npc_a3_* 题集人物（原则三.2）；写了 species 键的行（物种行缺，怪物物种归卷十六的卡）；coins、inventory（开局存货按 genesisSupplyDays 推算，另可按件声明 genesisStock）与叙事字段。剔除清单只进输出报告，不写进数据。
// 旧数据没写 sex 的人不写 sex，由 instantiatePerson 按物种 sexes 采样（卷四 P-4「未给的维度按采样取值」）。
// 生成行以 basis 前缀 GENERATED 认领：重跑时只换认领的行，作者手写行（如河湾 22 户）一字不动；生成的行一行一条，追加在 rows 末尾。
// 用法：node tools/convert-people.mjs          按旧数据重转并改写三个文件（重跑结果恒同）
//       node tools/convert-people.mjs --check  只比对，有差异退出码 1，不写盘
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { repoRoot, safeSegment } from './path-segment.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');
const OUT = Object.freeze({
  person: { dir: 'world/ontology/dimensions', file: 'person.json' },
  org: { dir: 'world/ontology/dimensions', file: 'org.json' },
  labels: { dir: 'world/i18n', file: 'labels.zh.json' },
});
// 旧性别标记 → 性别词表代号（物种 sexes 的键，卷四 §2.3；沿用 convert-people-hw.mjs）。
export const SEX_OF = Object.freeze({ 男: 'sex_male', 女: 'sex_female' });
// 旧数据没写 species 的人物按人转（李白 11-22 P-1）。
export const SPECIES_UNMARKED = 'species_human';
// 题集人物前缀（S2-A1 Q8：旧 A3 题集造的人，不进世界）。
export const EXCLUDED_PREFIX = 'npc_a3_';
// 家户组织行 id = 前缀 + 户籍索引 id（H-1）；家户行的固定字段照 H-1 格式。
const HOUSEHOLD_ORG_PREFIX = 'org_';
const HOUSEHOLD_ROW = Object.freeze({ extends: 'class_org_household', orgKind: 'orgkind_household', polity: null, parent: null, offices: [], headOffice: null, treasury: ['purpose_general'] });
// 生成行的 basis 前缀（认领标记）。
export const GENERATED = '转换器生成（tools/convert-people.mjs）';
// 时间单位（person.json birthMinute 的单位 minute、旧数据年龄的单位 year）。
const UNIT = Object.freeze({ age: 'year', birth: 'minute' });

const json = (p) => JSON.parse(readFileSync(join(REPO, p), 'utf8'));
const textOf = (o) => readFileSync(join(REPO, o.dir, o.file), 'utf8').replace(/\r\n/g, '\n');
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const ruleOf = (table, key) => {
  const reg = json('world/rules/registry.json').rows.find((r) => r.code === table);
  return json(`world/rules/${reg.file}`).rows.find((r) => r.key === key).value;
};

/** 单位的 SI 比值 [num, den]（BigInt），按 _units.json 的 si 或 siFromRule（rules.<表>.<键>，值为数或 {num, den}）。 */
/** @returns {[bigint, bigint]} */
function unitSi(units, id) {
  const row = units.find((u) => u.id === id);
  if (!row) throw new Error(`unit ${id} not in _units.json`);
  if (row.si !== undefined) return [BigInt(row.si), 1n];
  const [, table, key] = /^rules\.([A-Za-z0-9]+)\.([A-Za-z0-9]+)$/.exec(row.siFromRule.key);
  const v = ruleOf(table, key);
  const [vn, vd] = typeof v === 'number' ? [BigInt(v), 1n] : [BigInt(v.num), BigInt(v.den)];
  const [bn, bd] = unitSi(units, row.siFromRule.unit);
  return row.siFromRule.invert === true ? [vd * bd, vn * bn] : [vn * bn, vd * bd];
}

/** 曲线按横坐标线性内插（两端取端点值）。 */
const lerp = (curve, x) => {
  if (x <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i += 1) if (x <= curve[i][0]) return curve[i - 1][1] + ((x - curve[i - 1][0]) / (curve[i][0] - curve[i - 1][0])) * (curve[i][1] - curve[i - 1][1]);
  return curve.at(-1)[1];
};

/**
 * 开局存货（旧数据行 genesisSupplyDays：资源 → 天数）：件数 = ⌈天数 × 全部常住居民日盐需 ÷ 每件实得⌉，写了同一资源的人平分（余数给 id 靠前的）。
 * 日需按各人物种的体重均值查 rules.body.saltCurve × metabolismMult；每件实得按物品与材料数据和 rules.body.intake.supply.saltContent。
 */
function stockSupplies(persons, kept) {
  const species = json('world/ontology/dimensions/species.json').rows;
  const items = json('world/ontology/dimensions/item.json').rows;
  const materials = json('world/ontology/dimensions/material.json').rows;
  const resources = json('world/ontology/dimensions/_vocab.json').families.resource.entries;
  // 原料、布头等按件记入，与按天折算的口粮分开。先查冲突，再作任何折算。
  const goods = Object.fromEntries(json('world/rules/tables/economy/resources.json').rows.map(({ key, value }) => [key, value]));
  for (const r of kept) {
    if (r.genesisStock === undefined) continue;
    const stock = r.genesisStock;
    if (!stock || typeof stock !== 'object' || Array.isArray(stock) || !Object.keys(stock).length) throw new Error(`${r.id}: invalid genesisStock`);
    for (const [res, qty] of Object.entries(stock)) {
      if (Object.hasOwn(r.genesisSupplyDays ?? {}, res)) throw new Error(`${r.id}: ${res} in both genesisSupplyDays and genesisStock`);
      if (!Object.hasOwn(resources, res) || !Object.hasOwn(items, resources[res].item) ||
          goods[res]?.unit !== 'piece' || !goods[res].sources.includes('src_genesis')) throw new Error(`${r.id}: invalid genesisStock resource ${res}`);
      if (!Number.isSafeInteger(qty) || qty <= 0) throw new Error(`${r.id}: invalid genesisStock quantity for ${res}`);
    }
    if (typeof r.basis !== 'string' || !r.basis.trim()) throw new Error(`${r.id}: genesisStock requires basis`);
    persons[r.id].genesisStock = { ...stock };
  }
  const authored = Object.entries(json('world/ontology/dimensions/person.json').rows).filter(([id, r]) => !(id in persons) && !String(r.basis || '').startsWith(GENERATED));
  const residents = [...authored.map(([, r]) => r), ...Object.values(persons)].filter((r) => typeof r.homePlace === 'string');
  const curve = ruleOf('body', 'saltCurve');
  const perDay = residents.reduce((sum, r) => sum + lerp(curve, species[r.species].bodyMassKg.mean) * species[r.species].metabolismMult, 0);
  const holders = {};
  for (const r of [...kept].sort((a, b) => cmp(a.id, b.id))) for (const [res, days] of Object.entries(r.genesisSupplyDays ?? {})) (holders[res] ??= []).push({ id: r.id, days });
  for (const [res, list] of Object.entries(holders)) {
    const item = items[resources[res].item];
    const mat = materials[item.material[0].materialRef];
    const { nutrient, assimilation } = ruleOf('body', 'intake').supply.saltContent;
    const each = item.massKg * mat.edibleFraction * (1 - mat.moisture) * mat.nutrients[nutrient] * assimilation;
    if (list.some((x) => x.days !== list[0].days)) throw new Error(`${res}: genesisSupplyDays must agree among holders`);
    const total = Math.ceil((list[0].days * perDay) / each);
    list.forEach(({ id }, i) => { persons[id] = { ...persons[id], genesisStock: { ...persons[id].genesisStock, [res]: Math.floor(total / list.length) + (i < total % list.length ? 1 : 0) } }; });
  }
}

/** 从旧作者数据求三处的生成内容与报告。 */
export function buildPeople() {
  const units = json('world/ontology/dimensions/_units.json').units;
  const [an, ad] = unitSi(units, UNIT.age);
  const [bn, bd] = unitSi(units, UNIT.birth);
  const genesis = BigInt(ruleOf('gen', 'genesisMinute'));
  const orgRows = json('world/ontology/dimensions/org.json').rows;
  const authoredOrg = new Set(Object.keys(orgRows).filter((id) => !String(orgRows[id].basis || '').startsWith(GENERATED)));
  const blocked = json('world/i18n/blocklist.zh.json').entries.map((e) => e.word);

  const old = [...json('world/people/baseline.json'), ...json('world/people/residents.json')];
  const report = { excludedTestSet: [], excludedNoSpeciesRow: [], sexSampled: [] };
  const seen = new Set();
  const kept = [];
  for (const r of old) {
    if (seen.has(r.id)) throw new Error(`${r.id} is in the old data twice`);
    seen.add(r.id);
    if (r.id.startsWith(EXCLUDED_PREFIX)) { report.excludedTestSet.push(r.id); continue; }
    if (r.species !== undefined) { report.excludedNoSpeciesRow.push(r.id); continue; }
    if (!Number.isInteger(r.age) || r.age < 0) throw new Error(`${r.id}: age ${JSON.stringify(r.age)} is not a non-negative integer`);
    if (r.sex !== undefined && !Object.hasOwn(SEX_OF, r.sex)) throw new Error(`${r.id}: sex ${JSON.stringify(r.sex)} has no mapping`);
    if (r.sex === undefined) report.sexSampled.push(r.id);
    for (const w of blocked) if (String(r.name).includes(w)) throw new Error(`${r.id}: name hits blocklist word ${w}`);
    kept.push(r);
  }
  const keptIds = new Set(kept.map((r) => r.id));
  const householdOf = new Map();
  const households = [];
  for (const h of json('world/people/households.json')) {
    const members = h.members.filter((m) => keptIds.has(m));
    if (members.length === 0) continue;
    households.push(h);
    for (const m of members) {
      if (householdOf.has(m)) throw new Error(`${m} is a member of two households`);
      householdOf.set(m, h);
    }
  }
  /** @type {Record<string, {seat: string, basis: string}>} */
  const orgs = {};
  for (const h of households.sort((a, b) => cmp(a.id, b.id))) {
    const id = `${HOUSEHOLD_ORG_PREFIX}${h.id}`;
    if (authoredOrg.has(id)) continue;
    orgs[id] = { basis: `${GENERATED}：家户行，转自 world/people/households.json 的 ${h.id}（H-1 格式；parent 留空，S2-A1 Q10 甲）`, ...HOUSEHOLD_ROW, seat: h.homeLocation };
  }
  const seatOf = (orgId) => (Object.hasOwn(orgs, orgId) ? orgs[orgId].seat : orgRows[orgId].seat);
  /** @type {Record<string, object>} */
  const persons = {};
  /** @type {Record<string, {label: string}>} */
  const labels = {};
  for (const r of kept.sort((a, b) => cmp(a.id, b.id))) {
    const h = householdOf.get(r.id);
    const household = h === undefined ? null : `${HOUSEHOLD_ORG_PREFIX}${h.id}`;
    const homePlace = household === null ? (r.home && r.home.location) || r.location : seatOf(household);
    // 年数折分钟，向零截断（同 rules/body/person.mjs 的 startAge 折算）。
    const birthMinute = Number(genesis - (BigInt(r.age) * an * bd) / (ad * bn));
    persons[r.id] = {
      species: SPECIES_UNMARKED, ...(r.sex === undefined ? {} : { sex: SEX_OF[r.sex] }), ...(r.culture === undefined ? {} : { culture: r.culture }),
      birthplace: r.scope, birthMinute, origin: null, household, homePlace, ...(r.startingSkills === undefined ? {} : { skills: r.startingSkills }),
      basis: `${GENERATED}：手写居民，转自 world/people/ 旧作者数据；birthMinute = genesisMinute − 年龄 ${r.age} 年（卷四 P-4 :984）；出生地取旧 scope（迁移取值）${r.basis ? '。' + r.basis : ''}`,
    };
    labels[r.id] = { label: String(r.name) };
  }
  stockSupplies(persons, kept);
  return { persons, orgs, labels, report };
}

/**
 * 换 rows 里认领的行：去掉 basis 以 GENERATED 开头的单行行，生成的行每条一行追加在末尾。rows 块从 ` "rows": {` 到下一处顶层 ` },`。
 * @param {string} text @param {Record<string, object>} gen @returns {string}
 */
function spliceRows(text, gen) {
  const lines = text.split('\n');
  const start = lines.indexOf(' "rows": {');
  const end = lines.indexOf(' },', start);
  if (start < 0 || end < 0) throw new Error('rows block not found');
  const doc = JSON.parse(text);
  const owned = new Set(Object.keys(doc.rows).filter((id) => String(doc.rows[id].basis || '').startsWith(GENERATED)));
  const body = lines.slice(start + 1, end).filter((l) => {
    const m = /^ {2}"([^"]+)": \{.*\},?$/.exec(l);
    return !(m && owned.has(m[1]));
  });
  if (body.length > 0) body[body.length - 1] = body[body.length - 1].replace(/,$/, '');
  const add = Object.entries(gen).map(([id, row]) => `  ${JSON.stringify(id)}: ${JSON.stringify(row)}`);
  if (body.length > 0 && add.length > 0) body[body.length - 1] += ',';
  const out = [...lines.slice(0, start + 1), ...body, ...add.map((l, i) => (i < add.length - 1 ? `${l},` : l)), ...lines.slice(end)].join('\n');
  const want = Object.fromEntries([...Object.entries(doc.rows).filter(([id]) => !owned.has(id)), ...Object.entries(gen)]);
  if (JSON.stringify(JSON.parse(out).rows) !== JSON.stringify(want)) throw new Error('rows splice does not round-trip');
  return out;
}

/** 名字：去掉旧数据里出现过的全部人物 id 的条目，按转换结果追加在末尾（文件本是 JSON.stringify(…, null, 1) 格式）。 */
function spliceLabels(text, gen, sourceIds) {
  const doc = JSON.parse(text);
  const kept = Object.entries(doc).filter(([id]) => !sourceIds.has(id));
  return `${JSON.stringify(Object.fromEntries([...kept, ...Object.entries(gen)]), null, 1)}\n`;
}

// 写盘：仓库根 + 常量前导段 + 校验过的文件名（tools/path-segment.mjs 的离线写路径做法，同 tools/gen-det-tables.mjs）。
/** @type {Record<string, (text: string) => void>} */
const WRITE = {
  person: (text) => writeFileSync(join(repoRoot(), 'world', 'ontology', 'dimensions', safeSegment(OUT.person.file)), text),
  org: (text) => writeFileSync(join(repoRoot(), 'world', 'ontology', 'dimensions', safeSegment(OUT.org.file)), text),
  labels: (text) => writeFileSync(join(repoRoot(), 'world', 'i18n', safeSegment(OUT.labels.file)), text),
};

function main() {
  const { persons, orgs, labels, report } = buildPeople();
  const sourceIds = new Set([...json('world/people/baseline.json'), ...json('world/people/residents.json')].map((r) => r.id));
  const next = {
    person: spliceRows(textOf(OUT.person), persons),
    org: spliceRows(textOf(OUT.org), orgs),
    labels: spliceLabels(textOf(OUT.labels), labels, sourceIds),
  };
  const check = process.argv.includes('--check');
  let differs = false;
  for (const [k, o] of Object.entries(OUT)) {
    const same = textOf(o) === next[k];
    if (!same) differs = true;
    if (!same && !check) WRITE[k](next[k]);
    process.stdout.write(`${o.dir}/${o.file}: ${same ? 'unchanged' : check ? 'differs' : 'written'}\n`);
  }
  process.stdout.write(`persons ${Object.keys(persons).length}, new households ${Object.keys(orgs).length}; excluded test set ${report.excludedTestSet.length}, excluded (species row missing) ${report.excludedNoSpeciesRow.length}; sex sampled: ${report.sexSampled.join(', ') || 'none'}\n`);
  if (check) process.exit(differs ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
