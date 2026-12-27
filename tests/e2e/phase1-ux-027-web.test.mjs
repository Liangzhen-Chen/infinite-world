import { panel } from '../../engine-rs/offline/point-click.mjs';
// 真实宿主、真实首日：身体读数、批次卸货、地类中文名、摊主名与畸形请求。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const at = (/** @type {string} */ path) => new URL('../../' + path, import.meta.url);
const read = (/** @type {string} */ path) => JSON.parse(readFileSync(at(path), 'utf8'));
const { county: c, opening: [opening] } = read('engine-rs/target/day0/state.json');
const atlas = read('client/layout.json').atlas;
const labels = read('world/i18n/labels.zh.json');

/** 给了居民就坐进其席位，否则新建人物。 @param {import('node:test').TestContext} t @param {string} [resident] */
async function start(t, resident) {
  const root = testTempRoot('ux-027-');
  const host = spawn(process.execPath, [fileURLToPath(at('tools/host/serve.mjs'))], {
    env: { ...process.env, PORT: '0', IF_SAVE_ROOT: root, ...(resident ? { IF_RESIDENT: resident } : {}) }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  /** @type {import('playwright-core').Browser} */
  let browser;
  t.after(async () => {
    await browser?.close();
    if (host.exitCode === null && host.signalCode === null) { const done = once(host, 'exit'); host.kill(); await done; }
    removeTempRoot(root);
  });
  const [line] = await Promise.race([once(createInterface({ input: host.stdout }), 'line'),
    once(host, 'exit').then(() => { throw Error('host exited before ready'); })]);
  const { ready } = JSON.parse(line);
  const menu = new URL('../menu', ready).href;
  const raw = async (/** @type {string} */ body) => (await fetch(menu, { method: 'POST', body })).json();
  const send = (/** @type {object} */ body) => raw(JSON.stringify(body));
  const show = () => send({ payload: 'ui', command: 'view' });
  if (!resident) {
    const lodge = opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
    assert.equal((await send({ payload: 'act', act: opening.act, slots: { place: 0, lodge, species: 0, origin: 0 } })).result, 'ok');
  }
  const open = async () => {
    browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
    const page = await browser.newPage({ viewport: { width: 1500, height: 920 } });
    page.setDefaultTimeout(15000);
    /** @type {string[]} */
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    /** @type {any[]} */
    const acts = [];
    page.on('request', r => { if (r.url() === menu && r.postDataJSON().payload === 'act') acts.push(r.postDataJSON()); });
    const load = async () => {
      await page.goto(ready);
      await page.waitForFunction(() => document.body.classList.contains('inworld') && document.body.dataset.state === '');
      return show();
    };
    return { page, errors, acts, load };
  };
  return { raw, send, show, open };
}

const goods = (/** @type {any} */ v) => {
  const put = v.menu.find((/** @type {any} */ a) => a.direction === 'put');
  return (put?.slots.goods ?? []).filter((/** @type {string} */ r) => !v.spatial.currencies.includes(r));
};

test('顶栏五项身体读数照引擎给数，困了点精力就睡下', async t => {
  const { send, show, open } = await start(t);
  const { page, errors, acts, load } = await open();
  const firstPage=page;
  const check = async (/** @type {any} */ v, page=firstPage) => {
    for (const [status, meter] of Object.entries(atlas.meters)) {
      const need = v.self.needs.find((/** @type {any} */ n) => n.status === status);
      const cell = page.locator('.meter.' + meter.key);
      assert.equal(await cell.innerText().then(s => s.trim()), labels['atlas_' + meter.key].label + ' ' + Math.round((1 - need.severity) * 100) + '%');
      const alarm = v.spatial.impaired.includes(need.need);
      assert.equal(await cell.evaluate(e => e.classList.contains('reserve')), meter.reserve === true, status);
      assert.equal(await cell.evaluate(e => e.style.getPropertyValue('--fill')), Math.round((1-need.severity)*100)+'%', status);
      assert.equal(await cell.evaluate(e => e.classList.contains('low')), alarm, status);
    }
    for (const width of [1500, 900]) {
      await page.setViewportSize({ width, height: 920 });
      const spill = await page.locator('.vitals').evaluate(bar => {
        const box = bar.getBoundingClientRect();
        return Array.from(bar.children).filter(e => !e.classList.contains('notice')).map(e => e.getBoundingClientRect())
          .filter(r => r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1).length;
      });
      assert.equal(spill, 0, 'width ' + width);
    }
    await page.setViewportSize({ width: 1500, height: 920 });
  };
  await check(await load());
  let v = await show();
  const tired = () => v.self.needs.find((/** @type {any} */ n) => n.status === 'status_sleepy').severity;
  for (let i = 0; i < 12 && tired() < 0.1; i++) {
    const wait = v.menu.find((/** @type {any} */ a) => a.op === 'time');
    assert.equal((await send({ payload: 'act', act: wait.act, numbers: { minutes: Math.min(60, wait.numbers.minutes.max) } })).result, 'ok');
    v = await show();
  }
  v = await load();
  await check(v);
  const sleep = v.menu.find((/** @type {any} */ a) => a.op === 'sleep');
  assert.ok(sleep);
  const before = tired();
  await page.locator('.meter.sleepy').click();
  await page.locator('[data-remedy="sleep"]').click();
  await page.locator('.toast:visible .feedback[data-result="ok"]').waitFor();
  await page.waitForFunction(() => document.querySelector('.feedback')?.getAttribute('data-result') !== null && document.body.dataset.state === '');
  v = await show();
  assert.deepEqual(acts.map(a => a.act), [sleep.act]);
  assert.ok(tired() < before, before + ' → ' + tired());
  const statuses=read('world/ontology/dimensions/status.json').rows;
  const firstPenalty=statuses.status_sleepy.stages.find((/** @type {any} */ s)=>s.modifiers?.some((/** @type {any} */ m)=>m.value<0)).minSeverity;
  assert.ok(tired()<firstPenalty);
  assert.equal(await page.locator('.meter.sleepy.low').count(),0);
  // 读数每次推进都会变化，行动能力按身体结算拍生效。
  async function awakeDay({send,load,page},state,onBeat){
    const startMinute=state.now.minute,budget=24*60,stops=[];
    const need=()=>state.self.needs.find(n=>n.status==='status_sleepy');
    const tired=()=>need().severity;
    const impaired=()=>state.spatial.impaired.includes(need().need);
    const progress=()=>({startMinute,elapsed:state.now.minute-startMinute,severity:tired(),firstPenalty,impaired:impaired(),stops});
    const end=startMinute+budget;
    assert.equal(end%c.parameters.tick===0,onBeat);
    assert.ok(tired()<firstPenalty);
    assert.equal(impaired(),false);
    await check(state,page);
    assert.equal(await page.locator('.meter.sleepy.low').count(),0);
    while(state.now.minute<end){
      const wait=state.menu.find(a=>a.op==='time');
      const from=state.now.minute;
      const minutes=Math.min(60,wait.numbers.minutes.max,end-from);
      const result=await send({payload:'act',act:wait.act,numbers:{minutes}});
      assert.equal(result.result,'ok');
      state=await load();
      const elapsed=state.now.minute-from;
      if(result.stoppedByWatch||elapsed<minutes){
        stops.push({from,minutes,elapsed,watch:result.stoppedByWatch,peer:result.watchSeat,
          reason:result.facts?.reason??result.code,impaired:state.spatial.impaired});
      }
      assert.equal(elapsed,result.advancedMinutes,JSON.stringify(progress()));
      assert.ok(Number.isSafeInteger(elapsed)&&elapsed>0&&elapsed<=minutes,JSON.stringify(progress()));
      await check(state,page);
      if(state.now.minute<end)assert.equal(impaired(),false);
    }
    t.diagnostic(JSON.stringify(progress()));
    assert.equal(state.now.minute,end);
    assert.ok(tired()>=firstPenalty);
    assert.equal(impaired(),onBeat);
    if(onBeat)assert.equal(await page.locator('.meter.sleepy.low:visible').count(),1);
    else{
      assert.ok(stops.some(stop=>stop.watch&&stop.elapsed<stop.minutes));
      assert.equal(await page.locator('.meter.sleepy.low').count(),0);
    }
  }
  await awakeDay({send,load,page},v,false);
  assert.deepEqual(errors, []);
  const fresh=await start(t);
  const origin=await fresh.open(),initial=await origin.load();
  assert.equal(initial.now.minute,0);
  assert.equal(initial.self.subject,v.self.subject);
  await awakeDay({send:fresh.send,load:origin.load,page:origin.page},initial,true);
  assert.deepEqual(origin.errors,[]);
});

test('一键存入逐批用新序号放下，画面过期即停手且不再动别的货', async t => {
  const { send, show, open } = await start(t);
  const { page, errors, acts, load } = await open();
  let v = await load();
  const first = goods(v);
  assert.ok(first.length >= 2, JSON.stringify(first));
  const all = page.locator('.pack h2').getByRole('button', { name: labels.atlas_stowAll.label });
  const dialog = page.locator('.unload');
  const confirm = dialog.locator('.use');
  // 确认窗开着时世界已往前走，第一批就该被拒，其余一批也不发。
  await panel(page,'pack');await all.click();
  assert.equal(await dialog.locator('li').count(), first.length);
  const wait = v.menu.find((/** @type {any} */ a) => a.op === 'time');
  assert.equal((await send({ payload: 'act', act: wait.act, numbers: { minutes: 1 } })).result, 'ok');
  await confirm.click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(acts.length, 1);
  await page.locator('.toast:visible[data-kind="bad"] .notice').waitFor();
  v = await show();
  assert.deepEqual(goods(v), first);
  // 画面已随拒收刷新，再来一次全部放下。
  acts.length = 0;
  await panel(page,'pack');await all.click();
  await confirm.click();
  await dialog.waitFor({ state: 'hidden' });
  v = await show();
  assert.deepEqual(goods(v), []);
  assert.equal(acts.length, first.length);
  const summary=page.locator('.toast:visible[data-kind="ok"]');
  assert.equal(await summary.getAttribute('data-code'),acts[0].act);
  assert.equal(await summary.locator('.notice').innerText(),'共'+first.length+'批，已放下'+first.length+'批。');
  await panel(page,'memory');await page.locator('.notebook .messages').click();
  const saved=page.locator('.messages-list li');
  assert.equal(await saved.count(),2);
  assert.equal(await saved.first().getAttribute('data-code'),acts[0].act);
  assert.ok((await saved.first().innerText()).includes('已放下'+first.length+'批'));
  assert.equal(await saved.nth(1).getAttribute('data-kind'),'bad');
  await page.keyboard.press('Escape');await panel(page,'pack');
  assert.equal(new Set(acts.map(a => a.stateSeq)).size, first.length);
  assert.deepEqual(acts.map(a => a.targets.goods).sort(), [...first].sort());
  assert.equal(await all.isVisible(), false);
  assert.deepEqual(errors, []);
});

test('同类多批有编号，卸下同类只动这一类', async t => {
  // 开局家里就存着两件同名器物的居民，经真实的拿起动作凑出同类两批。
  /** @param {string} id @param {string} [except] */
  const stock = (id, except) => c.inventory.filter((/** @type {any} */ l) => l.instance && l.spendable && l.resource !== except
    && l.place === c.residents[id].place && c.residents[id].body.household.includes(l.owner)).map((/** @type {any} */ l) => l.resource);
  const pair = (/** @type {string} */ id) => stock(id).find((/** @type {string} */ r, /** @type {number} */ i, /** @type {string[]} */ all) => all.indexOf(r) !== i);
  const resident = Object.keys(c.residents).find(id => pair(id) && stock(id, pair(id)).length > 0);
  assert.ok(resident);
  const resource = pair(resident), other = stock(resident, resource)[0];
  const { send, show, open } = await start(t, resident);
  for (const wanted of [resource, other, resource]) {
    const pick = (await show()).menu.find((/** @type {any} */ a) => a.direction === 'pick');
    const reply = await send({ payload: 'act', act: pick.act, slots: { goods: pick.slots.goods.indexOf(wanted) }, targets: { goods: wanted }, numbers: { qty: 1 } });
    assert.equal(reply.result, 'ok', JSON.stringify(reply));
  }
  assert.deepEqual(goods(await show()).sort(), [resource, resource, other].sort());
  const { page, errors, acts, load } = await open();
  await load();
  await panel(page,'pack');
  const rows = page.locator('.kit .item').filter({ hasText: labels[resource].label + ' #' });
  assert.deepEqual((await rows.allInnerTexts()).map(text => /#(\d+)/.exec(text)[1]), ['1', '2']);
  await page.locator('.kit .same').getByRole('button', { name: labels.atlas_stowSame.label + ' (2)', exact: true }).click();
  assert.equal(await page.locator('.unload li').count(), 2);
  await page.locator('.unload .use').click();
  await page.locator('.unload').waitFor({ state: 'hidden' });
  assert.deepEqual(acts.map(a => a.targets.goods), [resource, resource]);
  assert.deepEqual(goods(await show()), [other]);
  assert.equal(await page.locator('.kit .same').count(), 0);
  assert.deepEqual(errors, []);
});

test('地图写地类中文名，记事本写摊主名，孤立代理项只拒这一次', async t => {
  const { raw, show, open } = await start(t);
  const { page, errors, load } = await open();
  const v = await load();
  const places = Object.values(read('world/geo/biomes.json').locations);
  const covers = [...new Set(places.flatMap((/** @type {any} */ p) => p.biome))];
  const drawn = await page.evaluate(async ({ view, atlas, labels, covers }) => {
    const { paintMap } = await import(new URL('landscape.mjs', location.href).href);
    const words = /** @type {string[]} */ ([]);
    const canvas = document.createElement('canvas');
    canvas.style.width = '800px'; canvas.style.height = '600px'; document.body.append(canvas);
    const g = canvas.getContext('2d'), fill = g.fillText.bind(g);
    g.fillText = (/** @type {string} */ text, /** @type {number} */ x, /** @type {number} */ y) => { words.push(text); fill(text, x, y); };
    for (const cover of covers) {
      const town = { ...view.spatial.settlement, districts: [], buildings: [], tiles: [{ x: 0, y: 0, z: 0, wet: false, cover: [cover] }] };
      paintMap(canvas, { ...view, spatial: { ...view.spatial, settlement: town } }, 'settlement', null, { ...atlas, name: (/** @type {string} */ k) => labels[k]?.label ?? '' }, 1);
    }
    canvas.remove();
    return words;
  }, { view: v, atlas, labels, covers });
  for (const cover of covers) assert.ok(drawn.includes(labels[cover].label), cover + ' ' + JSON.stringify(drawn));
  assert.ok(drawn.every(text => !/[a-z]_/.test(text)), JSON.stringify(drawn));

  const seller = Object.keys(c.residents).find(id => labels[id]?.label);
  const site = Object.keys(c.places).find(id => labels[id]?.label);
  const item = goods(v)[0], coin = v.spatial.currencies[0];
  const text = await page.evaluate(async ({ labels, fact, self }) => {
    const { projectMemoryBook, renderMemoryBook } = await import(new URL('memory-book.mjs', location.href).href);
    const box = document.createElement('div');
    renderMemoryBook(box, projectMemoryBook(self, { observerId: self, records: [fact] }), labels);
    return box.textContent;
  }, { labels, self: v.self.subject, fact: { id: 'quote', kind: 'price', source: 'firsthand', at: { day: 0, minute: 1, minuteOfDay: 1, sequence: 0 },
    place: site, bid: false, item, quantity: '1', unit: item, amount: '2', currency: coin, merchant: seller } });
  assert.ok(text.includes('。报价人：' + labels[seller].label + '。'), text);

  for (const body of ['{"payload":"act","act":"\\ud800"}', '{"payload":"act","act":"x","targets":{"\\udc00":"v"}}']) {
    assert.deepEqual(await raw(body), { result: 'rejected', code: 'E-WIRE-ENVELOPE' });
  }
  const after = await show();
  assert.equal(after.result, 'ok');
  assert.equal(after.self.subject, v.self.subject);
  assert.deepEqual(errors, []);
});
