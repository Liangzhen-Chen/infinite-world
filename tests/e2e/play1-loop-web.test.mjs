// 首片五类动作网页闭环端到端（李白 12-02）：真宿主（tools/host/serve.mjs）+ 真浏览器，零 mock、不改任何数值。操作全经页面卡片：
// 开局 → 等 → 睡到不困、再点给拒因 → 吃喝 → 走到居民家门口挂单、撤单、再挂单收面粉，居民自己去舂了回来卖给化身 → 走到灶房自己做工长技能。
// 地点、配方、物品从世界数据与 view 回复里挑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { saveAt, exportAt, inspect, findInState } from '../support/wire-host.mjs';

const REPO = new URL('../../', import.meta.url);
const json = (/** @type {string} */ rel) => JSON.parse(readFileSync(new URL(rel, REPO), 'utf8'));
const LABELS = json('world/i18n/labels.zh.json');
const LAYOUT = json('client/layout.json');
const PLACES = json('world/ontology/dimensions/place.json').rows;
const FACILITIES = json('world/ontology/dimensions/facility_type.json').rows;
const PEOPLE = json('world/ontology/dimensions/person.json').rows;
const [RECIPE_ID, RECIPE] = Object.entries(json('world/ontology/dimensions/recipe.json').rows)[0];
const INPUT = /** @type {any} */ (RECIPE).inputs.groups.flat().find((/** @type {any} */ o) => o.consumed);
const OUTPUT = /** @type {any} */ (RECIPE).outputs[0];
const resourceOf = (/** @type {string} */ item) => String(Object.entries(json('world/ontology/dimensions/_vocab.json').families.resource.entries).find(([, e]) => /** @type {any} */ (e).item === item)?.[0]);
const IN_RES = resourceOf(INPUT.items[0]);
const OUT_RES = resourceOf(OUTPUT.item);
const equipped = (/** @type {string} */ id) => (FACILITIES[PLACES[id]?.intendedType]?.tools?.length ?? 0) > 0;
/** 屋子 → 常住人数。 */
const HOMES = Object.values(PEOPLE).reduce((m, /** @type {any} */ p) => m.set(p.homePlace, (m.get(p.homePlace) ?? 0) + 1), new Map());
const WAIT_MS = 120000;

test('首片网页闭环：休息、移动、吃喝、挂单买卖、做工练艺、居民应单加工交割', async (t) => {
  const root = testTempRoot('play1-loop-web-');
  /** @type {Record<string, string | undefined>} */
  const env = { ...process.env, PORT: '0', IF_SAVE_ROOT: root };
  delete env.NODE_TEST_CONTEXT;
  const child = spawn(process.execPath, ['tools/host/serve.mjs'], { cwd: fileURLToPath(REPO), env, stdio: ['ignore', 'pipe', 'pipe'] });
  /** @type {import('playwright-core').Browser | null} */
  let browser = null;
  t.after(async () => {
    if (browser) await browser.close();
    if (child.exitCode === null) { const gone = once(child, 'exit'); child.kill(); await gone; }
    removeTempRoot(root);
  });
  /** @type {string} */
  const ready = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', (d) => { out += d; const m = out.match(/\{"ready":"([^"]+)"\}/); if (m) resolve(m[1]); });
    child.on('exit', (c) => reject(new Error(`宿主提前退出 ${c}`)));
  });
  const menuUrl = new URL('../menu', ready).href;
  const V = async () => (await fetch(menuUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ payload: 'ui', command: 'view' }) })).json();

  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(WAIT_MS);
  /** @type {string[]} */
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(r.url()));
  const logRows = page.locator(`[data-code="${LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'log').block}"] li`);
  const entryOf = async (/** @type {string} */ act) => (await V()).menu.find((/** @type {any} */ m) => m.act === act);
  /** 在页面卡片上选候选（按 view 里的编号）、填数、提交；返回回包。 @param {string} act @param {Record<string, string>} [targets] @param {Record<string, number>} [numbers] */
  const play = async (act, targets = {}, numbers = {}) => {
    const entry = await entryOf(act);
    assert.ok(entry, `菜单应有 ${act}`);
    const card = page.locator(`form[data-action="${entry.actionId}"]`);
    for (const [slot, id] of Object.entries(targets)) {
      const i = entry.slots[slot].indexOf(id);
      assert.ok(i >= 0, `${act} 的 ${slot} 候选应有 ${id}`);
      await card.locator(`select[data-code="${slot}"]`).selectOption(String(i));
    }
    for (const [name, n] of Object.entries(numbers)) await card.locator(`input[data-code="${name}"]`).fill(String(n));
    const rows = await logRows.count();
    const replied = page.waitForResponse((r) => r.url() === menuUrl && r.request().postDataJSON().payload === 'act');
    await card.locator('button[type="submit"]').click();
    const reply = await (await replied).json();
    await logRows.nth(rows).waitFor();
    await page.waitForFunction(() => document.body.dataset.state !== 'waiting');
    return reply;
  };
  const okPlay = async (/** @type {string} */ act, /** @type {Record<string, string>} */ targets = {}, /** @type {Record<string, number>} */ numbers = {}) => {
    const r = await play(act, targets, numbers);
    assert.equal(r.result, 'ok', `${act}: ${JSON.stringify(r)}`);
    return r;
  };
  const total = (/** @type {any} */ v, /** @type {string} */ res) => v.self.accounts.filter((/** @type {any} */ a) => a.resource === res).reduce((/** @type {number} */ s, /** @type {any} */ a) => s + Number(a.balance), 0);
  const severity = (/** @type {any} */ v) => new Map(v.self.needs.map((/** @type {any} */ n) => [n.status, n.severity]));
  const eased = (/** @type {any} */ a, /** @type {any} */ b) => [...severity(b)].some(([k, s]) => s < Number(severity(a).get(k)));

  await page.goto(ready);
  await page.locator('form').first().waitFor();
  // 开局：出生地下辖配着工具设施，落脚处是该聚落里没配工具的地方。
  const opening = (await V()).menu[0];
  const village = opening.slots.place.find((/** @type {string} */ p) => Object.keys(PLACES).some((id) => PLACES[id].parent === p && equipped(id)));
  const lodge = opening.slots.lodge.find((/** @type {string} */ id) => PLACES[id]?.parent === village && !equipped(id));
  assert.ok(village && lodge, '前提：有带灶房的聚落与落脚处');
  await okPlay(opening.act, { place: village, lodge });
  await page.locator('form[data-action="act_wait"]').waitFor();

  // 休息：等出睡眠债，睡到不困；每次睡都还债、推进时钟；不困时再点给拒因。
  await okPlay('act_wait', {}, { minutes: 600 });
  const tired = await V();
  const slept = await okPlay('act_sleep');
  assert.ok(slept.advancedMinutes > 0);
  assert.ok(eased(tired, await V()), '睡觉还了债');
  // 收口四（李白 12-13 批）：睡到不困，睡觉不进可执行菜单；画面上「此刻做不了」灰显这一条、写明不困，没有可点的卡片（原先是不困时再点才在记录栏给拒因）。
  for (let i = 0; i < 6 && (await entryOf('act_sleep')) !== undefined; i += 1) await okPlay('act_sleep');
  const rested = await V();
  assert.equal(rested.menu.some((/** @type {any} */ m) => m.act === 'act_sleep'), false, '不困：睡觉不进可执行菜单');
  assert.equal(rested.unavailable.find((/** @type {any} */ u) => u.act === 'act_sleep')?.facts.reason, 'why_not_tired', JSON.stringify(rested.unavailable));
  const greyed = page.locator('ul.unavailable li[data-code="act_sleep"]');
  await greyed.waitFor();
  assert.equal(await page.locator('form[data-action="act_sleep"]').count(), 0, '画面上没有可点的睡觉卡');
  assert.equal(await greyed.getAttribute('aria-disabled'), 'true', '灰显项标明不可用');
  assert.equal(await greyed.locator('button, select, input').count(), 0, '灰显项里没有可点、可填的东西');
  assert.ok(String(await greyed.textContent()).includes(LABELS.why_not_tired.label), '灰显处直接写明不困');

  // 吃喝：拿起住处存放的东西逐样吃喝，至少一样让一项需要变轻。
  let fed = false;
  for (const s of (await V()).self.stored) await play('act_stow_pick', { goods: s.resource }, { qty: 1 });
  for (const goods of (await entryOf('act_ingest'))?.slots.goods ?? []) {
    const before = await V();
    if (!(await entryOf('act_ingest'))?.slots.goods.includes(goods)) continue;
    const r = await play('act_ingest', { goods }, { qty: 1 });
    if (r.result === 'ok' && eased(before, await V())) fed = true;
  }
  assert.ok(fed, '吃喝减轻了需要');

  // 移动：走到常住人口最多的一户门口（那里放着他们的存粮）。
  const door = [...(await entryOf('act_walk')).slots.place].filter((/** @type {string} */ id) => HOMES.has(id)).sort((a, b) => Number(HOMES.get(b)) - Number(HOMES.get(a)))[0];
  assert.ok(door, '前提：走得到有人常住的屋子');
  await okPlay('act_walk', { place: door });
  assert.equal((await V()).here.place, door, '人已经到了门口');

  // 挂单买卖：出一件钱收一件面粉；先挂一次撤掉，再挂一次等居民来应。
  const post = await entryOf('act_offer_post');
  const money = [...(await V()).self.carried].sort((a, b) => b.balance - a.balance)[0].resource;
  // 每张单必带期限（收口五）：这张求购单要摆到居民接单、舂粉、走回来交割——下面最多等 48 个钟头，就摆这么久（界面预填的缺省时长只有一个集日白天）。
  const bid = () => okPlay(post.act, { goods: money, want: OUT_RES }, { qty: 2, wantQty: 1, minutes: 48 * 60 });
  await bid();
  const mine = (await V()).offers.find((/** @type {any} */ o) => o.mine);
  const cancel = await entryOf('act_offer_cancel');
  await okPlay(cancel.act, { [Object.keys(cancel.slots)[0]]: mine.id });
  assert.deepEqual((await V()).offers.filter((/** @type {any} */ o) => o.mine), []);
  const before = await V();
  assert.equal(total(before, OUT_RES), 0, '前提：化身手里还没有面粉');
  // 居民账户不进界面视图：经存档导出路由读账本（导出时钟那一份），核对收款。
  const base = new URL('..', ready).href.replace(/\/$/, '');
  const ledger = async (/** @type {number} */ slot) => {
    const saved = await saveAt(base, slot);
    assert.equal(saved.json?.result, 'ok', saved.text);
    const pkg = inspect((await exportAt(base, slot)).buf);
    const [st] = findInState(pkg.state, (/** @type {any} */ o) => o.ledger?.goods !== undefined && o.minute === pkg.manifest.clockMinute);
    assert.ok(st, '导出包应有带账本键的状态');
    return st;
  };
  const coinsOf = (/** @type {any} */ st, /** @type {string} */ who) => Object.values(st.ledger.goods[who] ?? {}).filter(l=>l.resource===money).reduce((sum,l)=>sum+Number(l.qty),0);
  const unpaid = await ledger(1);
  await bid();

  // 居民应单：化身在原地等，居民忙完自己的吃喝睡后接单、舂粉、走回来交割。
  let v = await V();
  for (let i = 0; i < 48 && total(v, OUT_RES) === 0; i += 1) {
    await okPlay('act_wait', {}, { minutes: 60 });
    v = await V();
  }
  assert.equal(total(v, OUT_RES), 1, '居民舂好面粉交割给化身');
  assert.equal(total(v, money), total(before, money) - 2);
  assert.deepEqual(v.offers.filter((/** @type {any} */ o) => o.mine), []);
  const paid = await ledger(2);
  const deals=paid.actors[v.self.subject].recall.deals.filter(d=>!d.sold&&d.item===OUT_RES&&d.currency===money&&d.amount===2&&d.minute>=unpaid.minute);
  assert.equal(deals.length,1,JSON.stringify(deals));
  const sellers=Object.keys(paid.actors).filter(id=>paid.actors[id].recall.deals.some(d=>d.sold&&d.item===OUT_RES&&d.currency===money&&d.amount===2&&d.minute===deals[0].minute));
  assert.equal(sellers.length,1);
  const resident=sellers[0];
  assert.equal(coinsOf(paid, resident), coinsOf(unpaid, resident) + 2, '居民收到这笔货款');

  // 做工练艺：回落脚处拿燕麦，走到灶房自己舂一批。
  await okPlay('act_walk', { place: lodge });
  const have = total({ self: { accounts: v.self.carried } }, IN_RES);
  if (have < INPUT.qty) await okPlay('act_stow_pick', { goods: IN_RES }, { qty: INPUT.qty - have });
  const kitchen = (await entryOf('act_walk')).slots.place.find(equipped);
  assert.ok(kitchen, '前提：走得到灶房');
  await okPlay('act_walk', { place: kitchen });
  const bench = await V();
  const done = await okPlay('act_craft', { recipe: RECIPE_ID }, { batches: 1 });
  assert.ok(done.advancedMinutes >= /** @type {any} */ (RECIPE).minutes);
  const after = await V();
  assert.equal(total(after, OUT_RES), total(bench, OUT_RES) + OUTPUT.qty.value);
  const skill = (/** @type {any} */ x) => x.self.skills.find((/** @type {any} */ s) => s.skill === /** @type {any} */ (RECIPE).skill)?.base ?? 0;
  assert.ok(skill(after) > skill(bench), '做工长技能');

  assert.equal(await page.locator('.untranslated').count(), 0);
  assert.deepEqual(errors, []);
});
