// 12-08 盲审 Q1-6、Q3-3：网页客户端的级联次序、手填数值、自动续跑、记录栏上限。
// 客户端单测：真浏览器、仓库里的 app.mjs 与 layout.json；view 回复按线上形状手写（现行动作数据里没有「默认量依赖级联子槽」这类组合），不算端到端。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const ORIGIN = 'http://client.test/';
const source = (/** @type {string} */ name) => readFileSync(new URL(`../../client/${name}`, import.meta.url), 'utf8');
const LAYOUT = JSON.parse(source('layout.json'));
const MENU = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'menu').block;
const LOG = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'log');

/** @type {import('playwright-core').Browser} */
let browser;
before(async () => { browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' }); });
after(async () => { await browser.close(); });

/**
 * 开一页挂上客户端。views[i] 是第 i 个动作之后的菜单（用完停在最后一份）；前 ongoing 个动作回「推进了时间」，之后回「没推进」。
 * @param {unknown[][]} views @param {number} [ongoing]
 */
async function mount(views, ongoing = 0) {
  const page = await browser.newPage();
  await page.route(`${ORIGIN}**`, (route) => {
    const name = route.request().url().slice(ORIGIN.length);
    if (name === '') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body></body>' });
    // 页头图标之类的静态资源与行为无关。
    return name.endsWith('.mjs') ? route.fulfill({ contentType: 'text/javascript', body: source(name) }) : route.fulfill({ status: 404 });
  });
  await page.goto(ORIGIN);
  await page.evaluate(async ({ layout, menus, going }) => {
    const w = /** @type {any} */ (window);
    w.acts = [];
    const net = {
      getJson: async (/** @type {string} */ path) => { if (path === 'layout.json') return layout; throw new Error(path); },
      post: async (/** @type {string} */ _route, /** @type {any} */ body) => {
        const reply = body.payload === 'act'
          ? { result: 'ok', advancedMinutes: w.acts.push(body) <= going ? 1 : 0 }
          : { result: 'ok', stateSeq: w.acts.length, menu: menus[Math.min(w.acts.length, menus.length - 1)] };
        return { wireBody: null, bytes: JSON.stringify(reply) };
      },
      decode: (/** @type {string} */ text) => text,
    };
    const dom = { root: () => document.body, el: (/** @type {string} */ tag) => document.createElement(tag), setTitle: () => {} };
    const url = '/app.mjs';
    await (await import(url)).mount({ net, dom, files: {} });
  }, { layout: LAYOUT, menus: views, going: ongoing });
  const card = page.locator(`#${MENU} form`);
  const acts = () => page.evaluate(() => /** @type {any} */ (window).acts);
  /** 提交并等重画完。 */
  const submit = async () => {
    const sent = (await acts()).length;
    await card.locator('button[type="submit"]').click();
    await page.waitForFunction((n) => /** @type {any} */ (window).acts.length > n && document.body.dataset.state === '', sent);
  };
  return { page, card, acts, submit, select: (/** @type {string} */ slot) => card.locator(`select[data-code="${slot}"]`), qty: card.locator('input[data-code="qty"]') };
}

/** 一张吃东西式的卡：goods 受 parent 级联，qty 的默认量随 goods（第 i 件给 (i+1)×10）。 @param {string[]} goods */
const cardOf = (goods) => ({
  act: 'act_a', actionId: 'act_a', group: 'menu_time',
  slots: { parent: ['p0', 'p1'], goods },
  numbers: { qty: { min: 1, max: 1000, unit: 'count' } },
  cascade: { goods: { by: 'parent', allow: [[0, 1], [2]] } },
  suggest: { qty: { by: ['goods'], values: goods.map((_, i) => [(i + 1) * 10]) } },
});

test('父槽一变：子槽先收窄到合格候选，默认量按收窄后的那件给', async () => {
  const c = await mount([[cardOf(['g0', 'g1', 'g2'])]]);
  assert.equal(await c.qty.inputValue(), '10');
  await c.select('parent').selectOption('1');
  assert.equal(await c.select('goods').inputValue(), '2');
  assert.equal(await c.qty.inputValue(), '30');
  await c.page.close();
});

test('手填的数重画后保留；玩家换了东西、或那样东西没了，才换成默认量', async () => {
  const same = [cardOf(['g0', 'g1', 'g2'])];
  const c = await mount([same, same, same, [cardOf(['h0', 'h1', 'h2'])]]);
  await c.qty.fill('77');
  await c.submit();
  assert.equal(await c.qty.inputValue(), '77', '重画后手填的数还在');
  await c.submit();
  assert.equal(await c.qty.inputValue(), '77', '再重画一次还在');
  await c.select('goods').selectOption('1');
  assert.equal(await c.qty.inputValue(), '20', '换了东西给新那样的默认量');
  await c.qty.fill('55');
  await c.submit();
  assert.equal(await c.qty.inputValue(), '10', '手上那样没了，下拉落到别的上，给它的默认量');
  await c.page.close();
});

test('自动续跑照最新画面上那张卡发下一段；记录栏只留最近的若干条', async () => {
  assert.ok(Number.isInteger(LOG.keep) && LOG.keep > 0, 'layout 记录块给了上限');
  const rest = (/** @type {string[]} */ goods) => [{ act: 'act_rest', actionId: 'act_rest', group: 'menu_time', slots: { goods }, numbers: {}, resumable: true }];
  const total = LOG.keep + 5;
  // 第一段之后候选换了次序：同一样东西从第 1 位挪到第 0 位。
  const c = await mount([rest(['g0', 'g1']), rest(['g1', 'g0'])], total - 1);
  await c.select('goods').selectOption('1');
  await c.card.locator('button[type="submit"]').click();
  await c.page.waitForFunction((n) => /** @type {any} */ (window).acts.length === n && document.body.dataset.state === '', total);
  const sent = await c.acts();
  assert.deepEqual([sent[0].targets.goods, sent[0].slots.goods, sent[0].stateSeq], ['g1', 1, 0]);
  assert.deepEqual([sent[1].targets.goods, sent[1].slots.goods, sent[1].stateSeq], ['g1', 0, 1]);
  await c.page.waitForFunction(({ id, n }) => document.querySelectorAll(`#${id} li`).length === n, { id: LOG.block, n: LOG.keep });
  await c.page.close();
});
