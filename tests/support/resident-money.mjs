// 手写居民开局铜钱的期望量（李白 12-02 裁定 Q2）：只读 world/ 数据表与规则表，不调任何实现、不读状态。
import { readFileSync } from 'node:fs';

const json = (rel) => JSON.parse(readFileSync(new URL(`../../world/${rel}`, import.meta.url), 'utf8'));
const ruleOf = (file, key) => json(`rules/tables/${file}`).rows.find((r) => r.key === key).value;
const rowsOf = (kind) => { const d = json(`ontology/dimensions/${kind}.json`); return Object.fromEntries(Object.entries(d.rows).map(([id, r]) => [id, { ...r, ...(d.generated?.[id] ?? {}) }])); };

/** 开局统治归属：地点自身是聚落组织驻地或其原属站点链通到驻地，否则沿 parent 向上（卷八 R8-18.9 ③）。 */
function orgAt(place, places, seats) {
  for (let at = place; at; at = places[at]?.parent) {
    for (let site = at; site; site = places[site]?.originSite) if (seats.has(site)) return seats.get(site);
  }
  return null;
}

/** 手写居民（有 homePlace、无出身）→ {coin, n, adult}；住处没有发钱的聚落组织即不在表里。预存不分年龄，到手只给成年人。 */
export function residentMoney() {
  const rule = ruleOf('economy/ledger.json', 'residentMoney');
  const places = rowsOf('place');
  const orgs = rowsOf('org');
  const species = rowsOf('species');
  const vocab = json('ontology/dimensions/_vocab.json').families;
  const seats = new Map(Object.keys(orgs).filter((k) => vocab.orgkind.entries[orgs[k].orgKind]?.settlement === true).map((k) => [orgs[k].seat, k]));
  const adultMin = Math.min(...ruleOf('life.json', 'stages').filter((s) => vocab.life_stage.entries[s.stage].adult).map((s) => s.relMaturityMin));
  const year = ruleOf('astro.json', 'yearDays');
  const units = json('ontology/dimensions/_units.json').units;
  const si = (id) => units.find((u) => u.id === id).si;
  const yearMinutes = (year.num / year.den) * (si('day') / si('minute'));
  const genesis = ruleOf('worldgen.json', 'genesisMinute');
  const out = {};
  for (const [id, p] of Object.entries(rowsOf('person'))) {
    if (typeof p.homePlace !== 'string' || typeof p.origin === 'string') continue;
    const org = orgs[orgAt(p.homePlace, places, seats)];
    const byKind = rule.byOrgKind[org?.orgKind];
    if (byKind === undefined) continue;
    const funds = org[rule.fundsDimension] ?? {};
    const coin = Object.keys(funds).sort().find((k) => funds[k] > 0);
    if (coin === undefined) continue;
    const n = places[org.seat]?.waterAccess?.includes(rule.waterAccess) ? rule.waterAccessCount : byKind;
    const adult = (genesis - p.birthMinute) / yearMinutes >= adultMin * species[p.species].maturityYears;
    out[id] = { coin, n, adult };
  }
  return out;
}

/** 开局为居民铜钱预存的总额：钱种 → 枚数。 */
export function residentMoneyReserve() {
  const out = {};
  for (const { coin, n } of Object.values(residentMoney())) out[coin] = (out[coin] ?? 0) + n;
  return out;
}
