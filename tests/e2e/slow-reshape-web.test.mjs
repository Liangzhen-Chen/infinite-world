import { prepare } from '../../engine-rs/offline/point-click.mjs';
// 主角长生慢重塑网页端到端：真宿主 + 真浏览器，零 mock。开局 → 背上住处口粮走到水井边（现场有水有干料）→ 一直等到饥渴身毁 → 页面显示重塑地点与已聚拢量、不能重选来历 → 页面按钮静待一次 → 原地苏醒后接着能做事。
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
const LAYOUT = json('client/layout.json');
const LABELS = json('world/i18n/labels.zh.json');
const WAIT_MS = 120000;
// 防死循环的上限（天）：不吃不喝几天到几周身毁。
const MAX_DAYS = 200;
// 接着含水层的水井（world/ontology/dimensions/place.json 的 accessStock）。
const WELL = 'bld_well_bs';

test('身毁慢重塑网页端到端：可观测进度、不重选来历、苏醒后继续玩', async (t) => {
  const root = testTempRoot('slow-reshape-web-');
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
  const post = async (/** @type {unknown} */ body) => (await fetch(menuUrl, { method: 'POST', headers: { 'content-type': 'application/json', connection: 'close' }, body: JSON.stringify(body) })).json();
  const V = () => post({ payload: 'ui', command: 'view' });
  const entryOf = (/** @type {any} */ view, /** @type {string} */ act) => view.menu.find((/** @type {any} */ m) => m.act === act);

  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(WAIT_MS);
  /** @type {string[]} */
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  /** 点页面上该动作卡片的提交按钮（槽用默认选中项），返回回包。settle=false 只等第一个回包，给页面自己续发的动作用（段与段之间页面不出渲染帧，等不到空闲）。 @param {string} act */
  const click = async (act, settle = true) => {
    const entry = entryOf(await V(), act);
    assert.ok(entry, `菜单应有 ${act}`);
    const confirm=await prepare(page,entry);
    const replied = page.waitForResponse((r) => r.url() === menuUrl && r.request().postDataJSON().payload === 'act');
    await confirm.click();
    const reply = await (await replied).json();
    if (settle) await page.waitForFunction(() => document.body.dataset.state !== 'waiting');
    return reply;
  };

  await page.goto(ready);
  await page.locator('form[data-action]').first().waitFor();
  assert.equal((await click('act_choose_origin')).result, 'ok');
  let view = await V();
  assert.ok(view.self, JSON.stringify(view).slice(0, 600));
  const avatar = view.self.subject;
  const act = async (/** @type {string} */ id, /** @type {Record<string, unknown>} */ targets, /** @type {Record<string, number>} */ numbers) => {
    const entry = entryOf(view, id);
    assert.ok(entry, `菜单应有 ${id}`);
    const reply = await post({ payload: 'act', act: id, actionId: entry.actionId, stateSeq: view.stateSeq, targets, slots: {}, numbers });
    assert.equal(reply.result, 'ok', JSON.stringify(reply));
    view = await V();
  };
  // 住处的口粮全背上，走到水井边。
  const grain = view.self.stored.find((/** @type {any} */ a) => a.resource === 'res_oats');
  await act('act_stow_pick', { goods: grain.resource }, { qty: Number(grain.balance) });
  await act('act_walk', { place: WELL }, {});
  for (let i = 0; view.self.reshape === null; i++) {
    assert.ok(i < MAX_DAYS, '不吃不喝应当身毁');
    const wait = entryOf(view, 'act_wait');
    assert.ok(wait, '活着时有等待');
    await post({ payload: 'act', act: 'act_wait', actionId: wait.actionId, stateSeq: view.stateSeq, targets: {}, slots: {}, numbers: { minutes: wait.numbers.minutes.max } });
    view = await V();
  }
  assert.equal(view.self.subject, avatar);
  assert.equal(entryOf(view, 'act_choose_origin'), undefined, '身毁后不能重选来历');
  assert.equal(entryOf(view, 'act_wait'), undefined);

  await page.reload();
  const self = page.locator('#uitok_blk_self');
  const rows = self.locator('ul[data-code="uitok_fld_reshape"] li');
  await rows.first().waitFor();
  assert.equal(await rows.count(), 2);
  // 页面上的进度数字与所在地点要与回包一致。
  const shown = (await V()).self.reshape;
  assert.ok(shown.place, '应有重塑地点');
  for (const part of shown.parts) {
    const row = self.locator(`ul[data-code="uitok_fld_reshape"] li[data-code="${part.resource}"]`);
    assert.deepEqual(await row.locator('[data-value]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-value')))), [Number(part.have), Number(part.need)]);
    assert.equal(await row.locator(`[data-code="${shown.place}"]`).count(), 1, '页面显示重塑地点');
  }
  assert.ok((await self.innerText()).includes(LABELS.labels?.uitok_fld_reshape?.label ?? '身毁重塑'));
  assert.equal(shown.place, WELL);
  assert.ok(LAYOUT.blocks.some((/** @type {any} */ b) => b.kind === 'quick' && b.groups.includes('menu_time')));
  // 现场有水有干料：玩家只点一次静待；服务端每次请求只推进到下一个日界（≤ 1440 分钟），页面自己接着续发直到苏醒（12-06 盲审 Q1-1，李白批）。
  /** @type {number[]} 每一段的推进分钟 */
  const steps = [];
  page.on('response', async (r) => {
    if (r.url() !== menuUrl || r.request().postDataJSON()?.act !== 'act_await_reshape') return;
    steps.push((await r.json()).advancedMinutes);
  });
  // 质量守恒（李白 12-06 线5 裁定②）：静待前后各经网页入口存一槽，经 Rust 真实读档校验不变量、核账本守恒（每种资源的账户合计 = 来源 − 去处）。
  const audit = async (/** @type {number} */ slot) => {
    const saved = await post({ payload: 'act', save: 'save', saveSlot: slot });
    assert.equal(saved.result, 'ok', JSON.stringify(saved));
    const snapshot = await V();
    const loaded = await post({ payload: 'act', save: 'load', saveSlot: slot });
    assert.equal(loaded.result, 'ok', `存槽 ${slot} 应通过 Rust 账本守恒与开局核验`);
    const restored = await V();
    assert.deepEqual(restored, snapshot);
    return restored.self;
  };
  const before = await audit(1);
  assert.ok(Object.keys(before.reshape ?? {}).length > 0, '前提：静待前正在重塑');
  const reply = await click('act_await_reshape', false);
  assert.equal(reply.result, 'ok');
  assert.ok(reply.advancedMinutes > 0 && reply.advancedMinutes <= 1440, `单次请求推进不超过一日：${reply.advancedMinutes}`);
  // 页面续发到苏醒：等到服务端报身体醒了。
  for (let i = 0; i < MAX_DAYS && (await V()).self.reshape !== null; i++) await page.waitForTimeout(500);
  view = await V();
  assert.equal(view.self.reshape, null, '点一次，页面续发到苏醒');
  await page.waitForFunction(() => document.body.dataset.state !== 'waiting');
  assert.ok(steps.length > 1 && steps.every((m) => m > 0 && m <= 1440), `分成多段、每段不超过一日：${steps.join()}`);
  assert.ok(steps.reduce((n, m) => n + m, 0) > 1440, '总共超过一日，完整走完重塑');
  const woke = await audit(2);
  assert.equal(Object.keys(woke.reshape ?? {}).length, 0, '重塑走完，聚拢记录已清');
  await page.reload();
  await page.locator('[data-module="time"]').click();
  await page.locator('.drawer [data-command="act_wait"]').click();
  await page.locator('form[data-action="act_wait"]').waitFor();
  assert.equal(await rows.count(), 0);
  assert.equal(view.self.subject, avatar);
  assert.equal((await click('act_wait')).result, 'ok');
  assert.deepEqual(errors, []);
});
