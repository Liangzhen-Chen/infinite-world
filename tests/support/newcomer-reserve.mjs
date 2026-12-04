// 外来者开局储备的期望量，以及从存档状态读储备余额（只读 world/ 数据与状态，不调任何实现）。
// 例外：下面按天备的存货要读身体（体重、体重上界、日食量、可扮演物种）才能手算。
// 储备 R：来历模板行（person 表里有 origin、没有 homePlace 的行）各自的起始钱、起始物加通用器具，按资源合计，再逐资源取各模板的最大值。
import { readFileSync } from 'node:fs';
import { bodyView, massCeilingOf } from '../../server-plugin/rules/body/body.mjs';
import { metabolismOf } from '../../server-plugin/rules/body/metabolism.mjs';
import { playableSpecies } from '../../server-plugin/rules/body/species.mjs';

const json = (rel) => JSON.parse(readFileSync(new URL(`../../world/${rel}`, import.meta.url), 'utf8'));
const ruleOf = (file, key) => json(`rules/tables/${file}`).rows.find((r) => r.key === key).value;

/** 一个出身条目要领的全部起始钱物：资源 → 数量。 */
export function kitOfOrigin(originId) {
  const fam = json('ontology/dimensions/_vocab.json').families;
  const entry = fam.origin.entries[originId];
  const out = {};
  const add = (res, n) => { if (n > 0) out[res] = (out[res] ?? 0) + n; };
  add(entry.startingCoin, entry.startingMoney ?? 0);
  if (Array.isArray(entry.startingItems)) {
    for (const { item, n } of [...entry.startingItems, ...fam.starter_kit.entries[ruleOf('social.json', 'outfit').baseKit].items]) {
      add(Object.keys(fam.resource.entries).find((k) => fam.resource.entries[k].item === item), n);
    }
  }
  return out;
}

/** 外来者储备 R：资源 → 数量。 */
export function newcomerReserve() {
  const out = {};
  for (const row of Object.values(json('ontology/dimensions/person.json').rows)) {
    if (typeof row.origin !== 'string' || typeof row.homePlace === 'string') continue;
    for (const [res, n] of Object.entries(kitOfOrigin(row.origin))) out[res] = Math.max(out[res] ?? 0, n);
  }
  return out;
}

/** 某个地点名下某资源的未物化储备余额（各批次合计）。 */
export function reserveLeft(state, res, place = 'loc_world') {
  const { purpose } = ruleOf('economy/ledger.json', 'unmaterialized');
  return Object.values(state.accounts?.[place]?.[purpose]?.[res] ?? {}).reduce((s, n) => s + n, 0);
}

// 开局住处那份（rules.gen.homeProvision 所指 starter_kit 条目；ALIVE-1）：器具按住处份数精确可算，口粮按物种上界存、按真实身体实发，测试只核守恒与不铸新。
const homeKitEntry = () => json('ontology/dimensions/_vocab.json').families.starter_kit.entries[json('rules/tables/worldgen.json').rows.find((r) => r.key === 'homeProvision').value];
const resourceOfItem = (item) => { const res = json('ontology/dimensions/_vocab.json').families.resource.entries; return Object.keys(res).find((k) => res[k].item === item); };

/** 住处口粮的资源代号。 */
export function stapleResource() {
  return resourceOfItem(homeKitEntry().staple);
}

/** 一份住处器具：资源 → 件数。 */
export function homeKitOf() {
  const out = {};
  for (const { item, n } of homeKitEntry().items) { const r = resourceOfItem(item); out[r] = (out[r] ?? 0) + n; }
  return out;
}

/** 常住居民（有 homePlace 的行）的住处份数：每户一份，没有家户的人各一份。可按 homePlace 限定。 */
export function homeCountOf(homePlace = null) {
  const rows = Object.values(json('ontology/dimensions/person.json').rows).filter((r) => typeof r.homePlace === 'string' && (homePlace === null || r.homePlace === homePlace));
  return new Set(rows.filter((r) => typeof r.household === 'string').map((r) => r.household)).size + rows.filter((r) => typeof r.household !== 'string').length;
}

/** 常住居民住处器具的储备全额：资源 → 件数（住处份数 × 每份件数）。 */
export function homeKitReserve(homePlace = null) {
  const homes = homeCountOf(homePlace);
  return Object.fromEntries(Object.entries(homeKitOf()).map(([r, n]) => [r, homes * n]));
}

/** 某资源在全部持有者名下的未物化储备余额合计。 */
export function reserveLeftAll(state, res) {
  return Object.keys(state.accounts ?? {}).reduce((s, place) => s + reserveLeft(state, res, place), 0);
}

// 主食之外按天数备的日常存货（starter_kit 条目 pantry：现只有盐）。件数按数据手算：⌈天数 × Σ 各人日需 ÷ 每件实得⌉。
// 每件实得 = 件重 × 可食份 × 干物 × 材料含盐 × 吸收率（rules.body.intake.supply.saltContent）。
const bodyRule = (key) => ruleOf('body.json', key);
const lerp = (curve, x) => {
  if (x <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i += 1) if (x <= curve[i][0]) return curve[i - 1][1] + ((x - curve[i - 1][0]) / (curve[i][0] - curve[i - 1][0])) * (curve[i][1] - curve[i - 1][1]);
  return curve.at(-1)[1];
};
const piecesFor = ({ item, days }, perDay) => {
  const row = json('ontology/dimensions/item.json').rows[item];
  const mat = json('ontology/dimensions/material.json').rows[row.material[0].materialRef];
  const { nutrient, assimilation } = bodyRule('intake').supply.saltContent;
  return Math.ceil((days * perDay) / (row.massKg * mat.edibleFraction * (1 - mat.moisture) * mat.nutrients[nutrient] * assimilation));
};
const pantryEntries = () => homeKitEntry().pantry;

/** 按天备的存货的资源代号（排序）。 */
export function pantryResources() {
  return pantryEntries().map((p) => resourceOfItem(p.item)).sort();
}

/** 这些已物化的人按各自身体应领的存货：资源 → 件数。日需 = 日食量 × 同体重处盐曲线 ÷ 能量曲线。 */
export function pantryOfPeople(g, ids) {
  const { saltCurve, energyCurve } = bodyRule('metabolism');
  const perDay = ids.reduce((sum, id) => {
    const mass = bodyView(g.engine, g.state, id).massKg.value;
    return sum + (metabolismOf(g.engine, g.state, id).food.base * lerp(saltCurve, mass)) / lerp(energyCurve, mass);
  }, 0);
  return Object.fromEntries(pantryEntries().map((p) => [resourceOfItem(p.item), piecesFor(p, perDay)]));
}

/** 开局按物种上界预存的存货全额：常住居民每个住处一份，另加外来者一份；资源 → 件数。 */
export function pantryReserve(g) {
  const { saltCurve } = bodyRule('metabolism');
  const species = json('ontology/dimensions/species.json').rows;
  const factor = Math.max(...json('rules/tables/life.json').rows.find((r) => r.key === 'stages').value.map((x) => x.foodFactor));
  const ceiling = (sp) => {
    const top = massCeilingOf(g.engine, g.state, sp);
    return Math.max(lerp(saltCurve, top), ...saltCurve.filter(([m]) => m <= top).map(([, v]) => v)) * species[sp].metabolismMult * factor;
  };
  const homes = new Map();
  for (const [id, r] of Object.entries(json('ontology/dimensions/person.json').rows)) {
    if (typeof r.homePlace !== 'string') continue;
    const key = typeof r.household === 'string' ? r.household : id;
    homes.set(key, [...(homes.get(key) ?? []), r.species]);
  }
  return Object.fromEntries(pantryEntries().map((p) => {
    const newcomer = Math.max(...playableSpecies(g.engine).map((sp) => piecesFor(p, ceiling(sp))));
    const home = [...homes.values()].reduce((sum, members) => sum + piecesFor(p, members.reduce((s, sp) => s + ceiling(sp), 0)), 0);
    return [resourceOfItem(p.item), home + newcomer];
  }));
}

/** 手写居民开局手上的存货合计（person 行 genesisStock）：资源 → 件数。 */
export function genesisStockReserve() {
  const out = {};
  for (const r of Object.values(json('ontology/dimensions/person.json').rows)) for (const [res, n] of Object.entries(r.genesisStock ?? {})) out[res] = (out[res] ?? 0) + n;
  return out;
}
