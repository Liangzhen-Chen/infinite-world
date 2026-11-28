// S2-R1a 单测：负重 loadOf（卷四 §4.6 M-1～M-3）与日照 daylightAt / env.daylightMinutes（卷二十 :692），nowOf 带出两项。
// 写码方自补，不作验收依据。期望值按卷文公式在测试里从世界数据手算（定点截断与查表插值的误差按注明的容差），不抄仓库读数。
// 前提一律经真实开局（act_choose_origin）产生；世界数据只在测试副本里改（起始物件数、carry 曲线、单元纬度），不进真仓库世界。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testTempRoot } from '../accept/temp-root.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { mergeOwners } from '../../server-plugin/rules/load/registry-shards.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { astroView, systemTimeView } from '../../server-plugin/rules/time_env/calendar.mjs';
import { cellOf } from '../../server-plugin/rules/time_env/season.mjs';
import { envAt, nowOf } from '../../server-plugin/rules/time_env/env.mjs';
import { loadOf } from '../../server-plugin/rules/body/load.mjs';

const W = new URL('../../world/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, W), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
const ruleOf = (raw, code, key) => raw.tableDocs[code].rows.find((r) => r.key === key).value;
const setRule = (raw, code, key, value) => { raw.tableDocs[code].rows.find((r) => r.key === key).value = value; };

function owners() {
  const dir = new URL('ontology/state-owners.d/', W);
  const names = existsSync(dir) ? readdirSync(dir).sort() : [];
  const shards = names.map((n) => ({ file: `world/ontology/state-owners.d/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return mergeOwners({ file: 'world/ontology/state-owners.json', doc: json('ontology/state-owners.json') }, shards).doc;
}
function rawWorld() {
  const dims = new URL('ontology/dimensions/', W);
  const acts = new URL('actions/', W);
  const registryRows = json('rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dims).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dims), 'utf8'))),
    namedStructsDoc: json('ontology/named-structs.json'),
    owners: clone(owners()),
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
const choose = (g) => {
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return controlledEntities(g.engine, g.state)[0];
};
const boot = (raw, tag) => { const g = mountKernel(raw, caps(tag)); return { g, me: choose(g) }; };

const RAW = rawWorld();
const families = RAW.vocabDoc.families;
const rowOf = (id) => RAW.dimensionDocs.map((d) => (d.rows || {})[id]).find((r) => r !== undefined);
const placeDoc = () => RAW.dimensionDocs.find((d) => d.rows && Object.values(d.rows).some((r) => Array.isArray(r.classes) && r.classes.includes(ruleOf(RAW, 'season', 'cellClass'))));
const PER_DAY = RAW.unitsDoc.units.find((u) => u.id === 'day').si / RAW.unitsDoc.units.find((u) => u.id === 'minute').si;
const carry = ruleOf(RAW, 'body', 'carry');
// 分段线性插值，出域取端点（卷二 §1.5 curve）。
const curveAt = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i += 1) if (x <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
};
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);

// 本人出身条目的起始物质量和 Σ n × massKg（卷四 M-1，物品行 massKg，卷三乙 §4.2）。
const originItemsKg = (raw, origin) => raw.vocabDoc.families.origin.entries[origin].startingItems.reduce((s, it) => s + it.n * rowOf(it.item).massKg, 0);

test('1 负重比随携带单调：测试副本把各出身起始物件数乘 3，开局后 carriedKg 多出 2 × Σ n·massKg，承载能力不变，ratio 与体力系数不降、速度系数不升', () => {
  const light = boot(clone(RAW), 'r1a-light-');
  const heavyRaw = clone(RAW);
  for (const e of Object.values(heavyRaw.vocabDoc.families.origin.entries)) if (Array.isArray(e.startingItems)) for (const it of e.startingItems) it.n *= 3;
  const heavy = boot(heavyRaw, 'r1a-heavy-');
  const a = loadOf(light.g.engine, light.g.state, light.me);
  const b = loadOf(heavy.g.engine, heavy.g.state, heavy.me);
  for (const f of [a, b]) for (const k of ['carriedKg', 'loadCapacityKg', 'ratio', 'speedFactor', 'staminaFactor']) assert.equal(f[k].known, true, `${k} known: ${JSON.stringify(f[k])}`);
  const origins = Object.keys(families.origin.entries).filter((k) => Array.isArray(families.origin.entries[k].startingItems));
  const diffs = origins.map((o) => 2 * originItemsKg(RAW, o));
  assert.ok(diffs.some((d) => Math.abs(b.carriedKg.value - a.carriedKg.value - d) <= 1e-3), `carried diff ${b.carriedKg.value - a.carriedKg.value} not in ${diffs}`);
  assert.ok(b.carriedKg.value > a.carriedKg.value);
  assert.equal(b.loadCapacityKg.value, a.loadCapacityKg.value);
  assert.ok(b.ratio.value >= a.ratio.value);
  assert.ok(b.speedFactor.value <= a.speedFactor.value);
  assert.ok(b.staminaFactor.value >= a.staminaFactor.value);
  // 曲线一致：speedFactor、staminaFactor = lookup(曲线, ratio)，ratio = carried ÷ capacity（定点 4 位截断）。
  for (const f of [a, b]) {
    near(f.ratio.value, f.carriedKg.value / f.loadCapacityKg.value, 2e-4, 'ratio');
    near(f.speedFactor.value, curveAt(carry.speedCurve, f.ratio.value), 2e-4, 'speedFactor');
    near(f.staminaFactor.value, curveAt(carry.staminaCurve, f.ratio.value), 2e-4, 'staminaFactor');
  }
});

test('2 承载能力手算：lookup(allometry, 体重) × carryMult × lookup(attrCurve, 力量) × 行走能力（身体完好取 1）；承载能力为 0 时 ratio 未知（zero_capacity），两系数取曲线最重一端（卷四:736）', () => {
  const { g, me } = boot(clone(RAW), 'r1a-cap-');
  const f = loadOf(g.engine, g.state, me);
  assert.equal(f.loadCapacityKg.known, true);
  assert.ok(f.loadCapacityKg.value > 0);
  const zeroRaw = clone(RAW);
  setRule(zeroRaw, 'body', 'carry', { ...carry, attrCurve: [[0, 0], [100, 0]] });
  const z = boot(zeroRaw, 'r1a-zero-');
  const lz = loadOf(z.g.engine, z.g.state, z.me);
  assert.equal(lz.loadCapacityKg.value, 0);
  assert.equal(lz.ratio.known, false);
  assert.deepEqual([...lz.ratio.gaps], ['zero_capacity']);
  assert.equal(lz.speedFactor.value, carry.speedCurve[carry.speedCurve.length - 1][1]);
  assert.equal(lz.staminaFactor.value, carry.staminaCurve[carry.staminaCurve.length - 1][1]);
});

test('3 未知重量带缺口不当 0：测试副本删去各出身首件起始物的 massKg（表头改 onUnknown gap），carriedKg 未知带 carried_mass，ratio 与两系数同未知', () => {
  const raw = clone(RAW);
  // 起始物质量读不到：在副本里把各出身起始物的一种物品行 massKg 删去（表头 onUnknown 改为 gap，未知读即缺口）。
  const itemDoc = raw.dimensionDocs.find((d) => d.dimensions && d.dimensions.massKg && d.rows && Object.values(d.rows).some((r) => r.massKg !== undefined && r.classes !== undefined));
  itemDoc.dimensions.massKg = { ...itemDoc.dimensions.massKg, required: 'never', onUnknown: 'gap' };
  const victims = new Set(Object.values(raw.vocabDoc.families.origin.entries).flatMap((e) => (Array.isArray(e.startingItems) ? [e.startingItems[0].item] : [])));
  for (const id of victims) delete itemDoc.rows[id].massKg;
  const { g, me } = boot(raw, 'r1a-gap-');
  const f = loadOf(g.engine, g.state, me);
  assert.equal(f.carriedKg.known, false);
  assert.equal(f.carriedKg.value, null);
  assert.ok(f.carriedKg.gaps.includes('carried_mass'));
  for (const k of ['ratio', 'speedFactor', 'staminaFactor']) assert.equal(f[k].known, false, k);
});

// 卷二十 :692 球面式手算：δ = tilt × sin(2π p)；cos H0 = −tan φ tan δ；日照 = 一日分钟 × H0 ÷ π；|φ| 超上限按上限。
function daylightHand(raw, lat, p) {
  const tilt = ruleOf(raw, 'astro', 'axialTiltDeg');
  const capDeg = ruleOf(raw, 'astro', 'polarLatitudeCapDeg');
  const rad = (d) => (d * Math.PI) / 180;
  const phi = Math.max(-capDeg, Math.min(capDeg, lat));
  const delta = tilt * Math.sin(2 * Math.PI * p);
  const x = Math.tan(rad(phi)) * Math.tan(rad(delta));
  if (x >= 1) return PER_DAY;
  if (x <= -1) return 0;
  return (PER_DAY * Math.acos(-x)) / Math.PI;
}
// 当日起始分钟的世界太阳相位最接近 target 的那一日起始分钟（扫一年）。
function dayNearPhase(g, target) {
  const yearDays = Math.ceil(ruleOf(RAW, 'astro', 'yearDays').num / ruleOf(RAW, 'astro', 'yearDays').den);
  let best = null;
  for (let d = 0; d < yearDays; d += 1) {
    const ph = astroView(g.engine).solarPhase(d * PER_DAY);
    const v = ph.num / ph.den;
    const dist = Math.min(Math.abs(v - target), 1 - Math.abs(v - target));
    if (best === null || dist < best.dist) best = { minute: d * PER_DAY, p: v, dist };
  }
  return best;
}
// 测试副本：把起始单元的纬度改成 lat 后开局，返回日照读数函数。
function worldAtLatitude(lat, tag) {
  const raw = clone(RAW);
  const doc = placeDoc();
  const cellIds = Object.keys(doc.rows).filter((k) => doc.rows[k].latitudeDeg !== undefined);
  const pd = raw.dimensionDocs.find((d) => d.rows && cellIds.every((k) => d.rows[k]));
  for (const k of cellIds) pd.rows[k].latitudeDeg = lat;
  const { g, me } = boot(raw, tag);
  const place = g.menu(null).here.place;
  const read = (minute) => {
    const f = envAt(g.engine, g.state, place, minute)['env.daylightMinutes'];
    return { known: f.known, value: f.known ? Number(f.value) : NaN, gaps: f.gaps };
  };
  return { g, me, raw, read };
}

test('4 日照：起始单元纬度（数据）下分点约半日、夏至长于冬至且与球面式手算相符；赤道全年约半日；纬度 70 冬至极夜 0、夏至极昼一日分钟；纬度 90 按上限不退化；南北对称', () => {
  const home = worldAtLatitude(rowOf(Object.keys(placeDoc().rows).find((k) => placeDoc().rows[k].latitudeDeg !== undefined)).latitudeDeg, 'r1a-day-home-');
  const lat = Object.values(placeDoc().rows).find((r) => r.latitudeDeg !== undefined).latitudeDeg;
  const tol = 3; // 定点三角查表与截断（卷二十七 §4.5）的容差，分钟。
  for (const target of [0, 0.25, 0.5, 0.75]) {
    const d = dayNearPhase(home.g, target);
    const f = home.read(d.minute);
    assert.equal(f.known, true);
    assert.ok(Number.isInteger(f.value) && f.value >= 0 && f.value <= PER_DAY);
    near(f.value, daylightHand(home.raw, lat, d.p), tol, `home phase ${target}`);
  }
  assert.ok(home.read(dayNearPhase(home.g, 0.25).minute).value > home.read(dayNearPhase(home.g, 0.75).minute).value);
  const eq = worldAtLatitude(0, 'r1a-day-eq-');
  for (const target of [0, 0.25, 0.5, 0.75]) near(eq.read(dayNearPhase(eq.g, target).minute).value, PER_DAY / 2, tol, `equator ${target}`);
  const polar = worldAtLatitude(70, 'r1a-day-70-');
  assert.equal(polar.read(dayNearPhase(polar.g, 0.75).minute).value, 0);
  assert.equal(polar.read(dayNearPhase(polar.g, 0.25).minute).value, PER_DAY);
  const pole = worldAtLatitude(90, 'r1a-day-90-');
  assert.equal(pole.read(dayNearPhase(pole.g, 0.25).minute).value, PER_DAY);
  const south = worldAtLatitude(-lat, 'r1a-day-south-');
  const ds = dayNearPhase(south.g, 0.25);
  near(south.read(ds.minute).value + home.read(ds.minute).value, PER_DAY, tol, 'north + south');
  // 同一日内任一分钟读数相同（day 粒度）。
  const d0 = dayNearPhase(home.g, 0.25).minute;
  assert.equal(home.read(d0).value, home.read(d0 + PER_DAY - 1).value);
});

test('5 日照缺口：单元未填纬度 → latitude；没有单元 → weather_cell；不借别的单元', () => {
  const raw = clone(RAW);
  const pd = raw.dimensionDocs.find((x) => x.rows && Object.values(x.rows).some((r) => r.latitudeDeg !== undefined));
  for (const r of Object.values(pd.rows)) delete r.latitudeDeg;
  const { g } = boot(raw, 'r1a-day-gap-');
  const place = g.menu(null).here.place;
  const f = envAt(g.engine, g.state, place, 0)['env.daylightMinutes'];
  assert.deepEqual([f.known, f.value, [...f.gaps]], [false, null, ['latitude']]);
  const rows = placeDoc().rows;
  const root = Object.keys(rows).find((k) => rows[k].parent === null || rows[k].parent === undefined);
  if (root !== undefined && cellOf(g.engine, root) === null) {
    const r = envAt(g.engine, g.state, root, 0)['env.daylightMinutes'];
    assert.deepEqual([r.known, [...r.gaps]], [false, ['weather_cell']]);
  }
});

test('6 nowOf 带出本人负重比、速度系数与当日日照：与 loadOf、envAt 同值；读不改 state', () => {
  const { g, me } = boot(clone(RAW), 'r1a-now-');
  const before = canonical(g.state);
  const n = nowOf(g.engine, g.state, me);
  const load = loadOf(g.engine, g.state, me);
  const minute = g.state.clock.minute;
  const env = envAt(g.engine, g.state, g.menu(null).here.place, minute);
  assert.equal(n.loadRatio, load.ratio.value);
  assert.equal(n.speedFactor, load.speedFactor.value);
  assert.equal(n.daylightMinutes, env['env.daylightMinutes'].value);
  assert.equal(typeof n.loadRatio, 'number');
  assert.equal(typeof n.daylightMinutes, 'number');
  assert.equal(systemTimeView(g.engine, minute).day, n.day);
  assert.equal(canonical(g.state), before);
});
