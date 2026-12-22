// 12-10 盲审网页客户端：级联收窄到没得选、续跑首段就能停、一次操作到重画完才收下一次点击、存档导出类型与导入编码。
// 客户端单测：真浏览器、仓库里的 app.mjs、bootstrap.mjs 与 layout.json；回复按线上形状手写，不算端到端。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const ORIGIN = 'http://client.test/';
const source = (/** @type {string} */ name) => readFileSync(new URL(`../../client/${name}`, import.meta.url), 'utf8');
const LAYOUT = JSON.parse(source('layout.json'));
const MENU = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'menu').block;
const SAVE = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'save');

/** @type {import('playwright-core').Browser} */
let browser;
before(async () => { browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' }); });
after(async () => { await browser?.close(); });

/**
 * 开一页挂上 app.mjs；每个上行请求都先挂起，由测试用 reply() 逐个放行。
 * @param {unknown[]} menu
 */
async function mount(menu) {
  const page = await browser.newPage();
  await page.route(`${ORIGIN}**`, (route) => {
    const name = route.request().url().slice(ORIGIN.length);
    if (name === '') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body></body>' });
    return name.endsWith('.mjs') ? route.fulfill({ contentType: 'text/javascript', body: source(name) }) : route.fulfill({ status: 404 });
  });
  await page.goto(ORIGIN);
  await page.evaluate(async ({ layout, rows }) => {
    const w = /** @type {any} */ (window);
    w.sent = [];
    w.pending = [];
    const net = {
      getJson: async (/** @type {string} */ path) => { if (path === 'layout.json') return layout; throw new Error(path); },
      post: (/** @type {string} */ _route, /** @type {any} */ body) => new Promise((resolve) => {
        w.sent.push(body);
        const answer = body.payload === 'act' ? { result: 'ok', advancedMinutes: 1 } : { result: 'ok', stateSeq: w.sent.length, menu: rows };
        w.pending.push(() => resolve({ wireBody: null, bytes: JSON.stringify(answer) }));
      }),
      decode: (/** @type {string} */ text) => text,
    };
    const dom = { root: () => document.body, el: (/** @type {string} */ tag) => document.createElement(tag), setTitle: () => {} };
    const url = '/app.mjs';
    w.mounted = (await import(url)).mount({ net, dom, files: {} });
  }, { layout: LAYOUT, rows: menu });
  const sent = () => page.evaluate(() => /** @type {any} */ (window).sent);
  /** 等到有挂起的请求，放行最早的一个。 */
  const reply = async () => {
    await page.waitForFunction(() => /** @type {any} */ (window).pending.length > 0);
    await page.evaluate(() => /** @type {any} */ (window).pending.shift()());
  };
  await reply();
  const card = page.locator(`#${MENU} form`);
  await card.waitFor();
  const submit = () => card.evaluate((f) => /** @type {HTMLFormElement} */ (f).requestSubmit());
  return { page, card, sent, reply, submit };
}

const acts = (/** @type {any[]} */ list) => list.filter((b) => b.payload === 'act');
const idle = (/** @type {import('playwright-core').Page} */ page) => page.waitForFunction(() => /** @type {any} */ (window).pending.length === 0 && document.body.dataset.state === '');

test('级联收窄后一个合格候选都没有：子槽置空、不能提交、不发请求；父槽换回来又能交', async () => {
  const c = await mount([{
    act: 'act_a', actionId: 'act_a', group: 'menu_time', slots: { parent: ['p0', 'p1'], goods: ['g0'] }, numbers: {},
    cascade: { goods: { by: 'parent', allow: [[0], []] } },
  }]);
  const goods = c.card.locator('select[data-code="goods"]');
  const button = c.card.locator('button[type="submit"]');
  await c.card.locator('select[data-code="parent"]').selectOption('1');
  assert.equal(await goods.inputValue(), '');
  assert.equal(await button.isDisabled(), true);
  await c.submit();
  assert.equal(acts(await c.sent()).length, 0, '快捷键直接提交这张卡也不发');
  await c.card.locator('select[data-code="parent"]').selectOption('0');
  assert.equal(await goods.inputValue(), '0');
  assert.equal(await button.isDisabled(), false);
  await c.page.close();
});

test('续跑动作首段还没回就有「停止」，点了不再续发', async () => {
  const c = await mount([{ act: 'act_rest', actionId: 'act_rest', group: 'menu_time', slots: {}, numbers: {}, resumable: true }]);
  await c.submit();
  const stop = c.card.locator(`button[data-code="${LAYOUT.stop}"]`);
  assert.equal(await stop.count(), 1);
  await stop.click();
  await c.reply();
  await c.reply();
  await idle(c.page);
  assert.equal(acts(await c.sent()).length, 1);
  await c.page.close();
});

test('续跑中途又点了一下同一张卡：忽略这一下，续跑照常发下一段', async () => {
  const c = await mount([{ act: 'act_rest', actionId: 'act_rest', group: 'menu_time', slots: {}, numbers: {}, resumable: true }]);
  await c.submit();
  await c.submit();
  assert.equal(acts(await c.sent()).length, 1, '连点不发第二个');
  await c.reply();
  await c.page.waitForFunction(() => /** @type {any} */ (window).pending.length === 1);
  await c.submit();
  await c.reply();
  await c.page.waitForFunction(() => /** @type {any} */ (window).pending.length === 1);
  assert.equal(acts(await c.sent()).length, 2, '第一段重画完接着发第二段');
  await c.card.locator(`button[data-code="${LAYOUT.stop}"]`).click();
  await c.reply();
  await c.reply();
  await idle(c.page);
  assert.equal(acts(await c.sent()).length, 2);
  await c.page.close();
});

test('bootstrap：导出的存档按二进制类型下载；大于一块的导入文件编成与原字节一致的 base64', async () => {
  const page = await browser.newPage();
  const WIRE_BODY = 'wire_body';
  const rules = JSON.parse(readFileSync(new URL('../../world/rules/tables/host.json', import.meta.url), 'utf8'));
  const count = rules.rows.find(r => r.key === 'saveSlotCount').value;
  assert.ok(Number.isSafeInteger(count) && count > 1);
  const chosen = count - 1;
  const exported = [];
  const bytes = Buffer.from(Array.from({ length: 100000 }, (_, i) => (i * 31) % 256));
  /** @type {any[]} */
  const imported = [];
  await page.route(`${ORIGIN}**`, (route) => {
    const request = route.request();
    const name = request.url().slice(ORIGIN.length);
    if (name === '') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body><script type="module" src="bootstrap.mjs"></script></body>' });
    if (name.endsWith('.mjs')) return route.fulfill({ contentType: 'text/javascript', body: source(name) });
    if (name === 'layout.json') return route.fulfill({ contentType: 'application/json', body: source(name) });
    if (request.method() !== 'POST') return route.fulfill({ status: 404 });
    const body = request.postDataJSON();
    if (typeof body.bytes === 'string') {
      assert.equal(body.slot, chosen);
      imported.push(body);
    }
    if (body.bytes === undefined && body.payload === undefined) {
      exported.push(body.slot);
      return route.fulfill({ headers: { [WIRE_BODY]: 'bytes' }, body: Buffer.from([1, 2, 3]) });
    }
    return route.fulfill({ headers: { 'Save-Slot-Count': String(count) }, contentType: 'application/json', body: JSON.stringify({ result: 'ok', menu: [] }) });
  });
  await page.addInitScript(() => {
    const w = /** @type {any} */ (window);
    w.types = [];
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => { w.types.push(/** @type {Blob} */ (blob).type); return create(blob); };
  });
  await page.goto(ORIGIN);
  const save = page.locator(`#${SAVE.block}`);
  await save.locator('button').first().waitFor();
  await save.locator('select').selectOption(String(chosen));
  await save.locator(`button[data-code="${SAVE.buttons.export}"]`).click();
  await page.waitForFunction(() => /** @type {any} */ (window).types.length === 1);
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).types), ['application/octet-stream']);
  assert.deepEqual(exported, [chosen]);
  const chooser = page.waitForEvent('filechooser');
  await save.locator(`button[data-code="${SAVE.buttons.import}"]`).click();
  await (await chooser).setFiles({ name: 'save.bin', mimeType: 'application/octet-stream', buffer: bytes });
  for (const t0 = Date.now(); imported.length === 0;) {
    assert.ok(Date.now() - t0 < 60000, '超时：没有收到导入请求');
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(imported[0].bytes, bytes.toString('base64'));
  await page.close();
});
