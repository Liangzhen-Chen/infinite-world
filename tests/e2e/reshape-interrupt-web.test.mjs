// 静待重塑中途停下的网页端到端（12-09 盲审 Q1-1）：真宿主 + 真浏览器，零 mock。
// 只带一部分口粮到水井边 → 身毁 → 点一次静待 → 干料用尽那一段提前停：页面不再续发、给提示；再点一次照常续发到苏醒。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const REPO = new URL('../../', import.meta.url);
const WAIT_MS = 120000;
// 防死循环的上限（天）。
const MAX_DAYS = 200;
const WELL = 'bld_well_bs';
// 带这么多干粮（克）：够撑过身毁当天剩下的时间，按现场上限两天内用尽，远不够一副身体所需。
const GRAMS = 6000;

test('静待重塑中途现场断料：页面停止续发并提示，再点才继续', async (t) => {
  const root = testTempRoot('reshape-interrupt-web-');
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
  // 不复用连接：宿主同步推进一段超过 keep-alive 空闲时限（node 默认 5 秒），醒来先关掉闲置连接，复用它的请求会收到 ECONNRESET。
  const post = async (/** @type {unknown} */ body) => (await fetch(menuUrl, { method: 'POST', headers: { 'content-type': 'application/json', connection: 'close' }, body: JSON.stringify(body) })).json();
  const V = () => post({ payload: 'ui', command: 'view' });
  const entryOf = (/** @type {any} */ view, /** @type {string} */ act) => view.menu.find((/** @type {any} */ m) => m.act === act);
  /** @type {any} */
  let view = await V();
  const act = async (/** @type {string} */ id, /** @type {Record<string, unknown>} */ targets = {}, /** @type {Record<string, number>} */ numbers = {}, /** @type {Record<string, number>} */ slots = {}) => {
    const entry = entryOf(view, id);
    assert.ok(entry, `菜单应有 ${id}`);
    const reply = await post({ payload: 'act', act: id, actionId: entry.actionId, stateSeq: view.stateSeq, targets, slots, numbers });
    assert.equal(reply.result, 'ok', JSON.stringify(reply));
    view = await V();
  };
  await act('act_choose_origin', {}, {}, { species: 0, origin: 0, place: 0, lodge: 0 });
  const grain = view.self.stored.find((/** @type {any} */ a) => a.resource === 'res_oats');
  assert.ok(Number(grain.balance) > GRAMS, '前提：住处有足够的口粮');
  await act('act_stow_pick', { goods: grain.resource }, { qty: GRAMS });
  await act('act_walk', { place: WELL });
  for (let i = 0; view.self.reshape === null; i++) {
    assert.ok(i < MAX_DAYS, '不吃不喝应当身毁');
    const wait = entryOf(view, 'act_wait');
    assert.ok(wait, '活着时有等待');
    const reply = await post({ payload: 'act', act: 'act_wait', actionId: wait.actionId, stateSeq: view.stateSeq, targets: {}, slots: {}, numbers: { minutes: wait.numbers.minutes.max } });
    // 身毁那一次等待：到期前人没了，回应按引擎语义是 E-ACT-CAPACITY。
    assert.ok(reply.result === 'ok' || reply.code === 'E-ACT-CAPACITY', JSON.stringify(reply));
    view = await V();
  }
  assert.notEqual(view.self.reshape, null, '前提：已经身毁、正在重塑');
  assert.equal(entryOf(view, 'act_wait'), undefined, '前提：身毁后没有等待');

  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(WAIT_MS);
  /** @type {string[]} */
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  /** @type {any[]} 每一段静待的回应 */
  const replies = [];
  page.on('response', async (r) => {
    if (r.url() !== menuUrl || r.request().postDataJSON()?.act !== 'act_await_reshape') return;
    replies.push(await r.json());
  });
  await page.goto(ready);
  const submit = page.locator(`form[data-action="${entryOf(view, 'act_await_reshape').actionId}"] button[type="submit"]`);
  await submit.click();
  const interrupted = page.locator('[data-state="interrupted"]');
  await interrupted.waitFor();
  const sent = replies.length;
  await t.test('中断发生时直接看到原因，无须打开面板，普通提示四秒内消失', async () => {
    const layout=JSON.parse(readFileSync(new URL('client/layout.json',REPO),'utf8'));
    const labels=JSON.parse(readFileSync(new URL('world/i18n/labels.zh.json',REPO),'utf8'));
    const message=page.locator('.toast:visible[data-kind="bad"]');
    assert.equal(await message.count(),1);
    assert.equal(await message.locator('.notice').innerText(),labels[layout.notices.interrupted].label);
    assert.ok(await message.locator('.close').isVisible());
    await message.waitFor({state:'hidden',timeout:4000});
  });
  assert.equal(replies.at(-1).stoppedByWatch, true, JSON.stringify(replies));
  assert.ok(replies.slice(0, -1).every((r) => r.stoppedByWatch === undefined), '被打断之后不再续发');
  // 页面停住了：再过一会儿也没有新请求，身体还没醒。
  await page.waitForTimeout(3000);
  assert.equal(replies.length, sent);
  assert.notEqual((await V()).self.reshape, null, '还在重塑，控制权交回玩家');

  // 现场本来就没有干料了：玩家再点一次，照常续发到苏醒。
  await submit.click();
  for (let i = 0; i < MAX_DAYS && (await V()).self.reshape !== null; i++) await page.waitForTimeout(500);
  assert.equal((await V()).self.reshape, null, '无料也能靠天然聚拢慢慢走完');
  // 苏醒那一段也算停止判据命中，但事已做完：不当作中断提示。
  await page.waitForTimeout(1000);
  assert.equal(await interrupted.count(), 0);
  assert.ok(replies.length > sent && replies.slice(sent, -1).every((r) => r.result === 'ok' && r.stoppedByWatch === undefined), JSON.stringify(replies.slice(sent)));
  assert.deepEqual(errors, []);
});
