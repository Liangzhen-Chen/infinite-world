// 外来者开局储备的期望量，以及从存档状态读储备余额（只读 world/ 数据与状态，不调任何实现）。
// 储备 R：来历模板行（person 表里有 origin、没有 homePlace 的行）各自的起始钱、起始物加通用器具，按资源合计，再逐资源取各模板的最大值。
import { readFileSync } from 'node:fs';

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
