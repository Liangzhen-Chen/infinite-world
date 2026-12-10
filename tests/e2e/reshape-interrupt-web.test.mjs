// 静待重塑中途停下的网页端到端（12-09 盲审 Q1-1）：真宿主 + 真浏览器，零 mock。
// 只带一部分口粮到水井边 → 身毁 → 点一次静待 → 干料用尽那一段提前停：页面不再续发、给提示；再点一次照常续发到苏醒。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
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
  // 诊断（只记录不改行为）：步骤、宿主 stderr 与退出码、出错时在途的请求。服务端排队时长测试进程看不到，只记各请求自发出起的耗时。
  const began = Date.now();
  const clock = () => `+${Date.now() - began}ms`;
  const step = (/** @type {string} */ s) => t.diagnostic(`${clock()} 步骤 ${s}`);
  let stderr = '';
  child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
  child.on('exit', (code, signal) => t.diagnostic(`${clock()} 宿主退出 code=${code} signal=${signal}`));
  /** @type {Map<object, {what: string, at: number}>} 浏览器在途请求 */
  const pageFlying = new Map();
  let lastDone = Date.now();
  const raw = async (/** @type {unknown} */ body) => (await fetch(menuUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const post = async (/** @type {any} */ body) => {
    const sentAt = Date.now();
    const idle = sentAt - lastDone;
    try {
      const out = await raw(body);
      lastDone = Date.now();
      if (lastDone - sentAt > 3000) t.diagnostic(`${clock()} 慢请求 ${body.act ?? body.command} 耗时 ${lastDone - sentAt}ms`);
      return out;
    } catch (e) {
      t.diagnostic(`${clock()} 请求失败 ${JSON.stringify(body)} 耗时 ${Date.now() - sentAt}ms 发出前空闲 ${idle}ms`);
      t.diagnostic(`浏览器在途请求 ${JSON.stringify([...pageFlying.values()].map((x) => ({ what: x.what, ms: Date.now() - x.at })))}`);
      await new Promise((r) => setTimeout(r, 2000));
      t.diagnostic(`宿主 exitCode=${child.exitCode} signalCode=${child.signalCode}`);
      t.diagnostic(`宿主 stderr 尾部 ${JSON.stringify(stderr)}`);
      // 探一次宿主是否还应答（不影响本次失败）。
      const probedAt = Date.now();
      const alive = await raw({ payload: 'ui', command: 'view' }).then((v) => `应答 ${v.result}`, (x) => `失败 ${x.cause?.code ?? x.message}`);
      t.diagnostic(`出错后再问宿主：${alive}，耗时 ${Date.now() - probedAt}ms`);
      throw e;
    }
  };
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
  step('造前提：选来历、背粮、走到井边');
  await act('act_choose_origin', {}, {}, { species: 0, origin: 0, place: 0, lodge: 0 });
  const grain = view.self.stored.find((/** @type {any} */ a) => a.resource === 'res_oats');
  assert.ok(Number(grain.balance) > GRAMS, '前提：住处有足够的口粮');
  await act('act_stow_pick', { goods: grain.resource }, { qty: GRAMS });
  await act('act_walk', { place: WELL });
  step('造前提：等到身毁');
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

  step('启动浏览器');
  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(WAIT_MS);
  /** @type {string[]} */
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { if (r.url() === menuUrl) pageFlying.set(r, { what: r.postData() ?? '', at: Date.now() }); });
  page.on('requestfinished', (r) => { const f = pageFlying.get(r); if (f !== undefined) t.diagnostic(`${clock()} 页面请求完成 ${f.what.slice(0, 80)} 耗时 ${Date.now() - f.at}ms`); pageFlying.delete(r); });
  page.on('requestfailed', (r) => { t.diagnostic(`${clock()} 页面请求失败 ${r.postData()} ${r.failure()?.errorText}`); pageFlying.delete(r); });
  /** @type {any[]} 每一段静待的回应 */
  const replies = [];
  page.on('response', async (r) => {
    if (r.url() !== menuUrl || r.request().postDataJSON()?.act !== 'act_await_reshape') return;
    replies.push(await r.json());
  });
  step('打开页面');
  await page.goto(ready);
  const submit = page.locator(`form[data-action="${entryOf(view, 'act_await_reshape').actionId}"] button[type="submit"]`);
  step('点静待，等中断提示');
  await submit.click();
  const interrupted = page.locator('[data-state="interrupted"]');
  await interrupted.waitFor({ state: 'attached' });
  step(`已见中断提示，回应 ${JSON.stringify(replies.map((r) => [r.result, r.advancedMinutes, r.stoppedByWatch ?? false]))}`);
  const sent = replies.length;
  assert.equal(replies.at(-1).stoppedByWatch, true, JSON.stringify(replies));
  assert.ok(replies.slice(0, -1).every((r) => r.stoppedByWatch === undefined), '被打断之后不再续发');
  // 页面停住了：再过一会儿也没有新请求，身体还没醒。
  await page.waitForTimeout(3000);
  assert.equal(replies.length, sent);
  assert.notEqual((await V()).self.reshape, null, '还在重塑，控制权交回玩家');

  step('停住断言通过，再点一次续发到苏醒');
  // 现场本来就没有干料了：玩家再点一次，照常续发到苏醒。
  await submit.click();
  for (let i = 0; i < MAX_DAYS && (await V()).self.reshape !== null; i++) await page.waitForTimeout(500);
  step('轮询结束');
  assert.equal((await V()).self.reshape, null, '无料也能靠天然聚拢慢慢走完');
  // 苏醒那一段也算停止判据命中，但事已做完：不当作中断提示。
  await page.waitForTimeout(1000);
  assert.equal(await interrupted.count(), 0);
  assert.ok(replies.length > sent && replies.slice(sent, -1).every((r) => r.result === 'ok' && r.stoppedByWatch === undefined), JSON.stringify(replies.slice(sent)));
  assert.deepEqual(errors, []);
});
