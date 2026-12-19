// 做工练艺 v1 网页端到端：真宿主（tools/host/serve.mjs）+ 真浏览器，零 mock。操作全经页面卡片：开局 → 拿起存放的燕麦 → 走到设施固定配着工具的地方 → 做工 → 身上与技能变化；再做一次缺料，记录栏说明原因。
// 地点、配方、物品一律从世界数据与 view 回复里挑，期望件数取配方行。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const REPO = new URL('../../', import.meta.url);
const json = (/** @type {string} */ rel) => JSON.parse(readFileSync(new URL(rel, REPO), 'utf8'));
const LABELS = json('world/i18n/labels.zh.json');
const LAYOUT = json('client/layout.json');
const PLACES = json('world/ontology/dimensions/place.json').rows;
const FACILITIES = json('world/ontology/dimensions/facility_type.json').rows;
const RECIPES = json('world/ontology/dimensions/recipe.json').rows;
const [RECIPE_ID, RECIPE] = Object.entries(RECIPES)[0];
const INPUT = RECIPE.inputs.groups.flat().find((/** @type {any} */ o) => o.consumed);
const OUTPUT = RECIPE.outputs[0];
const resourceOf = (/** @type {string} */ item) => Object.entries(json('world/ontology/dimensions/_vocab.json').families.resource.entries).find(([, e]) => /** @type {any} */ (e).item === item)?.[0];
const IN_RES = resourceOf(INPUT.items[0]);
const OUT_RES = resourceOf(OUTPUT.item);
/** 设施固定配着工具的地点。 */
const equipped = (/** @type {string} */ id) => (FACILITIES[PLACES[id]?.intendedType]?.tools?.length ?? 0) > 0;
const WAIT_MS = 120000;

test('做工练艺网页端到端：拿起原料、走到有工具的地方、做工得产物与技能；缺料时说明原因', async (t) => {
  assert.ok(IN_RES && OUT_RES, '前提：原料与产物都有资源代号');
  const root = testTempRoot('play1-work-web-');
  /** @type {Record<string, string | undefined>} */
  const env = { ...process.env, IF_ENGINE: 'js', PORT: '0', IF_SAVE_ROOT: root };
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
  /** 在页面卡片上选候选（按 view 里的编号）、填数、提交；返回回包。 @param {string} act @param {Record<string, string>} targets @param {Record<string, number>} [numbers] */
  const play = async (act, targets, numbers = {}) => {
    const entry = (await V()).menu.find((/** @type {any} */ m) => m.act === act);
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
  const count = (/** @type {any[]} */ rows, /** @type {string} */ res) => rows.filter((a) => a.resource === res).reduce((s, a) => s + Number(a.balance), 0);

  await page.goto(ready);
  await page.locator('form').first().waitFor();
  // 开局卡片上选一个下辖配着工具设施的出生地，落脚处选同一聚落的屋子（都按数据里的上级关系挑）。
  const opening = (await V()).menu[0];
  const village = opening.slots.place.find((/** @type {string} */ p) => Object.keys(PLACES).some((id) => PLACES[id].parent === p && equipped(id)));
  const lodge = opening.slots.lodge.find((/** @type {string} */ id) => PLACES[id]?.parent === village && !equipped(id));
  assert.ok(village && lodge, '前提：有带灶房的可开局聚落与落脚处');
  assert.equal((await play(opening.act, { place: village, lodge })).result, 'ok');
  await page.locator('form[data-action="act_wait"]').waitFor();

  const opened = await V();
  assert.equal(opened.menu.some((/** @type {any} */ m) => m.act === 'act_craft'), false, '开局住处没有工具，不列做工');
  assert.equal((await play('act_stow_pick', { goods: IN_RES }, { qty: INPUT.qty })).result, 'ok');
  const kitchen = (await V()).menu.find((/** @type {any} */ m) => m.act === 'act_walk').slots.place.find(equipped);
  assert.ok(kitchen, '前提：开局聚落里走得到配着工具的设施');
  assert.equal((await play('act_walk', { place: kitchen })).result, 'ok');

  const before = await V();
  const done = await play('act_craft', { recipe: RECIPE_ID }, { batches: 1 });
  assert.equal(done.result, 'ok', JSON.stringify(done));
  assert.ok(done.advancedMinutes >= RECIPE.minutes);
  const after = await V();
  assert.equal(count(after.self.carried, IN_RES), count(before.self.carried, IN_RES) - INPUT.qty);
  assert.equal(count(after.self.accounts, OUT_RES), count(before.self.accounts, OUT_RES) + OUTPUT.qty.value);
  const skill = (/** @type {any} */ v) => v.self.skills.find((/** @type {any} */ s) => s.skill === RECIPE.skill)?.base ?? 0;
  assert.ok(skill(after) > skill(before), '做工长技能');
  const carriedDef = LAYOUT.blocks.flatMap((/** @type {any} */ b) => b.tables ?? []).find((/** @type {any} */ x) => x.path === 'self.carried');
  assert.equal(await page.locator(`ul[data-code="${carriedDef.token}"] li[data-code="${OUT_RES}"]`).count(), 1, '身上表里看得到产物');

  // 收口四（李白 12-13 批）：料用完了，做工不进可执行菜单；画面上「此刻做不了」灰显这一条、写明缺料，没有可点的卡片（原先是点了才在记录栏说缺料）。
  const lacking = await V();
  assert.equal(lacking.menu.some((/** @type {any} */ m) => m.act === 'act_craft'), false, '缺料：做工不进可执行菜单');
  assert.equal(lacking.unavailable.find((/** @type {any} */ u) => u.act === 'act_craft')?.facts.reason, 'why_missing_input', JSON.stringify(lacking.unavailable));
  const greyed = page.locator('ul.unavailable li[data-code="act_craft"]');
  await greyed.waitFor();
  assert.equal(await page.locator('form[data-action="act_craft"]').count(), 0, '画面上没有可点的做工卡');
  assert.equal(await greyed.getAttribute('aria-disabled'), 'true', '灰显项标明不可用');
  assert.equal(await greyed.locator('button, select, input').count(), 0, '灰显项里没有可点、可填的东西');
  assert.ok(String(await greyed.textContent()).includes(LABELS.why_missing_input.label), '灰显处直接写明缺料');
  assert.equal(await page.locator('.untranslated').count(), 0);
  assert.deepEqual(errors, []);
});
