// SLIM-1A 单测：浏览器前端防连点——上一个请求未回前再提交，前端不再发第二个请求。写码方自补，不作验收依据。
// 前提由真实宿主子进程（node tools/host/serve.mjs，PORT=0）与真实浏览器（playwright-core，channel 同 S1-4：默认 chrome，IF_BROWSER_CHANNEL 覆盖）产生。
// 修前红：同一张动作卡连续两次提交（模拟连点），菜单路由收到两个 act 请求。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
/** @type {Record<string, string | undefined>} */
const env = { ...process.env, IF_ENGINE: 'js', PORT: '0' };
delete env.NODE_TEST_CONTEXT;
const root = testTempRoot('slim1a-client');
env.IF_SAVE_ROOT = root;
const child = spawn(process.execPath, ['tools/host/serve.mjs'], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
after(async () => {
  if (child.exitCode === null) await new Promise((r) => { child.once('exit', r); child.kill(); });
  removeTempRoot(root);
});

test('动作卡连点两次只发一个 act 请求（前端 send 一次只放一个请求在途）', async () => {
  const ready = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', (d) => { out += d; const m = out.match(/\{"ready":"[^"]+"\}/); if (m) resolve(JSON.parse(m[0]).ready); });
    child.on('exit', (c) => reject(new Error(`宿主提前退出 ${c}`)));
  });
  const menuUrl = new URL('../menu', ready).href;
  const browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  try {
    const page = await browser.newPage();
    /** @type {string[]} */
    const payloads = [];
    page.on('request', (r) => { if (r.method() === 'POST' && r.url() === menuUrl) payloads.push(r.postDataJSON().payload); });
    await page.goto(ready);
    const form = page.locator('form[data-code]').first();
    await form.waitFor();
    const viewsBefore = payloads.length;
    // 连点：同一同步任务里提交两次，第一次的请求尚未回。
    await form.evaluate((f) => { const el = /** @type {HTMLFormElement} */ (f); el.requestSubmit(); el.requestSubmit(); });
    // 第一次提交回来后前端重画发 view；等到它，两次提交的请求都早已发出（若会发）。
    for (const t0 = Date.now(); payloads.slice(viewsBefore).filter((p) => p !== 'act').length < 1;) {
      assert.ok(Date.now() - t0 < 120000, '超时：提交后应有重画用的 view 请求');
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.equal(payloads.slice(viewsBefore).filter((p) => p === 'act').length, 1, `连点应只发一个 act，实得 ${JSON.stringify(payloads)}`);
  } finally {
    await browser.close();
  }
});
