// 12-06 盲审 Q1-2（线 5 B）：菜单给的默认进食量、物理资源计量、想要的货的旁注。真实开局，不 mock、不改数据；期望从 world/ 原始数据读，不抄实现的此刻值。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld } from '../support/alive1-world.mjs';
import { bootRaw } from '../support/raw-boot.mjs';
import { requireUnitMultiple } from '../../server-plugin/rules/load/registry.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const world = (rel) => JSON.parse(readFileSync(new URL(`../../world/${rel}`, import.meta.url), 'utf8'));
const open = async (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return openWorld(r); };
const menuAct = (g, act) => g.menu(null).affordances.find((a) => a.act === act);
const severityOf = (g, need) => g.menu(null).self.needs.find((n) => n.need === need).severity;

test('默认进食量：饿了以后菜单给的一餐远大于 1 件，按它吃一次实际解掉明显的饥饿；吃 1 件几乎无感；给的量不超过现有', async () => {
  const { g } = await open('polish-serving-');
  g.advance(1440);
  const ingest = menuAct(g, 'act_ingest');
  assert.ok(ingest.suggest, '饿了，吃喝动作带默认量');
  const { by, values } = ingest.suggest.qty;
  assert.deepEqual(by, ['goods']);
  const held = (resource) => Number(g.menu(null).self.carried.concat(g.menu(null).self.stored).filter((a) => a.resource === resource).reduce((n, a) => n + BigInt(a.balance), 0n));
  const i = ingest.slots.goods.indexOf('res_oats');
  const meal = values[i][0];
  assert.ok(meal > 100, `一餐应是几百克，不是 1 克：${meal}`);
  assert.ok(meal <= held('res_oats'), '默认量不超过现有');
  const before = severityOf(g, 'bneed_satiety');
  // 对照：1 件几乎无感（亮圳 12-06 盲审：1 克只解 0.049%）。
  assert.equal(g.act({ act: 'act_ingest', slots: { goods: i }, numbers: { qty: 1 } }).ok, true);
  const afterOne = severityOf(g, 'bneed_satiety');
  assert.ok(before - afterOne < 0.01, `1 件解不掉什么：${before} → ${afterOne}`);
  assert.equal(g.act({ act: 'act_ingest', slots: { goods: menuAct(g, 'act_ingest').slots.goods.indexOf('res_oats') }, numbers: { qty: menuAct(g, 'act_ingest').suggest.qty.values[menuAct(g, 'act_ingest').slots.goods.indexOf('res_oats')][0] } }).ok, true, '按菜单给的量吃，写者接受');
  assert.ok(afterOne - severityOf(g, 'bneed_satiety') > 0.2, '一餐明显解饿');
});

test('物理资源计量 {kind, perUnit}：液体取用产物按体积（mL）、散料按克、成件的按件；换算与单位表、物品行手算一致', async () => {
  const { g } = await open('polish-measure-');
  const measures = g.menu(null).measures;
  const items = world('ontology/dimensions/item.json').rows;
  const materials = world('ontology/dimensions/material.json').rows;
  const units = new Map(world('ontology/dimensions/_units.json').units.map((u) => [u.id, u.si]));
  const si = (id) => { const v = units.get(id); return typeof v === 'number' ? v : v.num / v.den; };
  const shown = world('rules/tables/act.json').rows.find((r) => r.key === 'measureUnits').value;
  const resources = world('ontology/dimensions/_vocab.json').families.resource.entries;
  const byResource = new Map(measures.map((m) => [m.resource, m]));
  assert.equal(byResource.size, measures.length, '资源不重复');
  const volume = measures.filter((m) => m.kind === 'volume').map((m) => m.resource);
  // 水：一件 1 g 散料、密度 1 kg/L ⇒ 一件 1 mL（stock_mL 单位 = 1e-6 m³）。
  assert.deepEqual(volume, ['res_water'], '登记成取用配对的液体只有水');
  const water = items[resources.res_water.item];
  const mL = (water.massKg / materials[water.material[0].materialRef].density.liquid) * si('L') / si('stock_mL');
  assert.ok(Math.abs(byResource.get('res_water').perUnit - mL) < 1e-9 && Math.abs(mL - 1) < 1e-9);
  let bulk = 0;
  for (const [id, r] of Object.entries(resources)) {
    if (typeof r.item !== 'string') { assert.equal(byResource.has(id), false, `${id} 不是物品，不给计量`); continue; }
    const m = byResource.get(id);
    assert.ok(m, `${id} 应有计量`);
    assert.deepEqual(Object.keys(m).sort(), ['kind', 'per', 'perUnit', 'resource']);
    // 大小单位代号在规则数据里，倍率按单位表手算；成件的没有大单位。
    assert.equal(m.per, m.kind === 'piece' ? 1 : Math.round(si(shown[m.kind].large) / si(shown[m.kind].small)), id);
    if (m.kind === 'volume') continue;
    const row = items[r.item];
    const isBulk = row.bulkForm !== undefined && row.bulkForm !== null;
    assert.equal(m.kind, isBulk ? 'mass' : 'piece', id);
    assert.ok(Math.abs(m.perUnit - (isBulk ? (row.massKg * si('kg')) / si('g') : 1)) < 1e-9, id);
    if (isBulk) bulk += 1;
  }
  assert.ok(bulk > 0 && bulk < measures.length - volume.length, '前提：数据里既有散料也有成件的');
});

test('想要的货旁注：候选仍全开（不限议价），只给手边有的与此地有人挂的加 pin，别的 null', async () => {
  const { g } = await open('polish-pin-');
  const post = menuAct(g, 'act_offer_post');
  // 收口四（李白 12-13 批）：绑定在发行者身上、换不了主的资源（资源行 transferable 不是 tr_free）挂单写者必拒，不列；其余物理资源一个不少。
  const free = new Set(g.engine.docData.tableDocs.economyResources.rows.filter((r) => r.value.transferable === 'tr_free').map((r) => r.key));
  const physical = g.menu(null).measures.map((m) => m.resource).filter((res) => free.has(res));
  assert.deepEqual([...post.slots.want], physical, '想要的货候选 = 全部换得了主的物理资源，一个不少');
  const notes = post.notes.want;
  assert.equal(notes.length, post.slots.want.length);
  const held = new Set(g.menu(null).self.accounts.filter((a) => BigInt(a.balance) > 0n).map((a) => a.resource));
  const accounts = g.menu(null).self.accounts;
  const total = (res) => accounts.filter((a) => a.resource === res).reduce((n, a) => n + BigInt(a.balance), 0n);
  post.slots.want.forEach((res, i) => {
    assert.deepEqual(notes[i], { qty: String(total(res)), durability: null, pin: held.has(res) ? 'held' : null }, res);
  });
  assert.ok(notes.some((n) => n.pin === 'held') && notes.some((n) => n.pin === null));
});

test('界面用的换算倍率来自单位表与规则数据，不是写死的：数据副本里换一个单位，下发的 per 与 perUnit 跟着变', () => {
  const root = testTempRoot('polish-units-'); ROOTS.push(root);
  const g = bootRaw((raw) => {
    raw.unitsDoc.units.push({ id: 'dag', dimension: 'mass', si: 0.01 });
    raw.tableDocs.act.rows.find((r) => r.key === 'measureUnits').value.mass.small = 'dag';
  }, root);
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  const oats = g.menu(null).measures.find((m) => m.resource === 'res_oats');
  // 手算：1 kg = 100 dag ⇒ per = 100；一件燕麦 0.001 kg ⇒ 0.1 dag。
  assert.deepEqual({ kind: oats.kind, per: oats.per }, { kind: 'mass', per: 100 });
  assert.ok(Math.abs(oats.perUnit - 0.1) < 1e-9, String(oats.perUnit));
  assert.deepEqual(Object.values(JSON.parse(readFileSync(new URL('../../client/layout.json', import.meta.url), 'utf8')).measures).flatMap((x) => Object.keys(x)).filter((k) => k !== 'small' && k !== 'large'), [], '界面表只写单位词键名');
});

test('换算倍率拿不到就报错：不是整数倍、单位缺行都是 E-DIM-UNIT-UNKNOWN，不当成 0', async () => {
  const { g } = await open('polish-unit-error-');
  const doc = g.engine.docData;
  assert.equal(requireUnitMultiple(doc, 'kg', 'g'), 1000);
  assert.throws(() => requireUnitMultiple(doc, 'g', 'kg'), { code: 'E-DIM-UNIT-UNKNOWN' });
  assert.throws(() => requireUnitMultiple(doc, 'no_such_unit', 'g'), { code: 'E-DIM-UNIT-UNKNOWN' });
});
