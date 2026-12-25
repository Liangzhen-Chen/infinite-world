// 真实宿主、真实首日：站在工坊里看得见屋里的固定工具，站在没有工具的地方不多出一行。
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
const { county: c } = read('engine-rs/target/day0/state.json');
const labels = read('world/i18n/labels.zh.json');
const copy = read('client/chronicle.zh.json');
const facilities = read('world/ontology/dimensions/facility_type.json').rows;
/** 世界表给这处场所配的工具。 @param {string} place @returns {string[]} */
const fitted = place => facilities[c.places[place].facility]?.tools ?? [];

/** @param {import('node:test').TestContext} t @param {string} resident */
async function visit(t, resident) {
  const root = testTempRoot('tools-029d-');
  const host = spawn(process.execPath, [fileURLToPath(at('tools/host/serve.mjs'))], {
    env: { ...process.env, PORT: '0', IF_SAVE_ROOT: root, IF_RESIDENT: resident }, stdio: ['ignore', 'pipe', 'inherit'],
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
  const reply = await fetch(new URL('../menu', ready), { method: 'POST', body: JSON.stringify({ payload: 'ui', command: 'view' }) });
  const view = await reply.json();
  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1500, height: 920 } });
  page.setDefaultTimeout(15000);
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(ready);
  await page.waitForFunction(() => document.body.classList.contains('inworld') && document.body.dataset.state === '');
  await page.locator('.nearby .inspect').click();
  const facts = await page.locator('.dialogue .facts').innerText();
  const panel = page.locator('dd[data-code="uitok_fld_tools"]');
  return { view, facts, panel, errors };
}

test('工坊里环顾四周，屋里的固定工具全用中文列出', async t => {
  const resident = Object.keys(c.residents).find(id => fitted(c.residents[id].place).length > 1);
  assert.ok(resident);
  const { view, facts, panel, errors } = await visit(t, resident);
  const tools = fitted(view.here.place);
  assert.deepEqual(view.scene.tools, [...tools].sort());
  const shown = await panel.innerText();
  for (const tool of tools) for (const text of [facts, shown]) assert.ok(text.includes(labels[tool].label), tool + ' ' + text);
  for (const text of [facts, shown]) assert.doesNotMatch(text, /item_|fac_/);
  assert.deepEqual(errors, []);
});

test('没有固定工具的地方不多出一行', async t => {
  const resident = Object.keys(c.residents).find(id => fitted(c.residents[id].place).length === 0);
  assert.ok(resident);
  const { view, facts, panel, errors } = await visit(t, resident);
  assert.deepEqual(view.scene.tools, []);
  assert.equal(await panel.count(), 0);
  const [lead] = copy.tools.split('{');
  assert.ok(lead && !facts.includes(lead), facts);
  assert.deepEqual(errors, []);
});
