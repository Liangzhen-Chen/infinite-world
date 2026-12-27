import { prepare, receiptHistory, inspectPanel } from '../../engine-rs/offline/point-click.mjs';
// PLAY-1 网页端：真宿主子进程加真浏览器（零 mock），走开局、打水、被拒、放下、等待。
// 动作按 view 回复的结构挑选，不写死动作代号；期望值由同一时刻的 view 回复与语言包推出。
// 判定：此刻块的环境读数与 view 一致；被拒时反馈区显示该错误码在语言包里的 hint；被拒后填写仍在；没有显示名的持有按种类计数；
// 开局前后页面文字里都没有代号（带下划线的代号、错误码）；控制台报错、页面异常、失败请求为 0。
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
const CODE = /[A-Za-z0-9]+_[A-Za-z0-9_]+|\bE-[A-Z]/g;

test('PLAY-1：环境读数、拒绝原因、填写保留、无名持有计数，页面不露代号', async (t) => {
  const root = testTempRoot('play1-web-');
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
  const view = async () => (await fetch(menuUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ payload: 'ui', command: 'view' }) })).json();

  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(WAIT_MS);
  /** @type {string[]} */
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(r.url()));

  const feedback = page.locator('.feedback');
  const logBlock = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'log').block;
  const rows = page.locator(`[data-code="${logBlock}"] li`);
  const receipt = receiptHistory(page,rows);
  const noCodes = async (/** @type {string} */ when) => assert.deepEqual((await page.locator('body').textContent() ?? '').match(CODE) ?? [], [], `${when}页面文字里不应有代号`);
  const formOf = (/** @type {string} */ act) => page.locator(`form[data-code="${act}"]`);
  const submit = async (/** @type {string} */ act, control=formOf(act).locator('button[type="submit"]')) => {
    const before=await view();
    const replied = page.waitForResponse((r) => r.url() === menuUrl && r.request().postDataJSON().payload === 'act');
    await control.click();
    const reply = await (await replied).json();
    if(reply.result==='rejected')await page.locator('.order:visible .refusal').waitFor();
    await receipt(act,reply,before);
    await page.waitForFunction(() => document.body.dataset.state === '');
    return reply;
  };

  await page.goto(ready);
  await page.locator('form').first().waitFor();
  await noCodes('开局前');
  let v = await view();
  assert.equal((await submit(v.menu[0].act)).result, 'ok');

  // 取用必须到场（李白 12-11 收口三裁定 a）：先在页面上走到井边（移动卡的目的地下拉选水井）。
  v = await view();
  const walk = v.menu.find((/** @type {any} */ a) => a.act === 'act_walk');
  const destination=await prepare(page,walk,{place:'bld_well_bs'});
  assert.equal(await destination.getAttribute('data-immediate'),'');
  assert.equal((await submit(walk.act,destination)).result, 'ok');
  assert.equal((await view()).here.place,'bld_well_bs');
  // 取用类动作：按取用原语选卡；投入一小时应能取到。
  v = await view();
  const draw = v.menu.find(m => m.op === 'take');
  // 取用对象与取用法现在还有土、柴（李白 12-06 批 G）：这条要的是打水，下拉里选水井、水与提水（取用点除了跟前的井还有脚下的镇地面，页面保留着先前的选择）。
  await prepare(page,draw,{point:'bld_well_bs',stock:'mat_water',method:'hmethod_draw_liquid'},{minutes:60});
  const drew = await submit(draw.act);
  await feedback.waitFor();
  assert.equal(drew.result, 'ok', JSON.stringify(drew));
  assert.equal(await feedback.getAttribute('data-result'), 'ok');
  assert.equal(await feedback.locator('[data-value]').first().getAttribute('data-value'), String(drew.advancedMinutes), '反馈区应显示用时');
  // 收口四（李白 12-13 批）：投入一小时把随身的容器全装满了，取水此刻做不成——可点的取用卡不再列出，只读灰显的「此刻做不了」里有取用这一项、直接写明没有还装得下的容器，不可点。
  // （原先这里断言取用卡上的 60 在重画后还在；可执行表单卡的「填写保留」改在下面仍在的那张卡上验。）
  const full = await view();
  assert.equal(full.menu.some((/** @type {any} */ a) => a.act === draw.act), false, '装满后：取用不在可执行菜单里');
  assert.ok(full.unavailable.some((/** @type {any} */ u) => u.act === draw.act && u.facts.reason === 'why_no_container'), JSON.stringify(full.unavailable));
  const greyed = page.locator(`ul.unavailable li[data-code="${draw.act}"]`).filter({ hasText: LABELS.why_no_container.label });
  await page.locator('.where').click();await page.locator('[data-info="unavailable"]').click();
  await greyed.first().waitFor();
  assert.equal(await formOf(draw.act).count(), 0, '画面上没有可点的取用卡');
  assert.equal(await greyed.first().getAttribute('aria-disabled'), 'true', '灰显项标明不可用');
  assert.equal(await greyed.first().locator('button, select, input').count(), 0, '灰显项里没有可点、可填的东西');

  // 此刻块：layout 里每个有读数的数值行都画出原数，没有读数的不画。
  await inspectPanel(page,'now');
  v = await view();
  const at = (/** @type {string} */ path) => path.split('.').reduce((/** @type {any} */ x, k) => x?.[k], v);
  const now = LAYOUT.blocks.find((/** @type {any} */ b) => b.rows?.some((/** @type {any} */ r) => r.path.startsWith('now.')));
  for (const path of ['now.weather.state', 'now.daylightMinutes', 'now.elevationM', 'now.cellClass', 'now.loadRatio', 'now.speedFactor']) {
    assert.ok(at(path) !== null && at(path) !== undefined, `开局后 view 应有 ${path}`);
    assert.ok(now.rows.some((/** @type {any} */ r) => r.path === path), `此刻块应有 ${path} 一行`);
  }
  for (const r of now.rows) {
    const dd = page.locator(`dd[data-path="${r.path}"]`);
    const want = at(r.path);
    if (want === null || want === undefined || (Array.isArray(want) && want.length === 0)) assert.equal(await dd.count(), 0, `${r.path} 没有读数，不应画`);
    else if (typeof want === 'number') assert.equal(await dd.locator('[data-value]').getAttribute('data-value'), String(want), r.path);
    else if (typeof want === 'string') assert.equal(await dd.textContent(), LABELS[want].label, r.path);
  }

  // 没有显示名的持有：按种类计数；指化身自己的一行只写种类。
  await inspectPanel(page,'self');
  /** @type {Map<string, number>} */
  const unnamed = new Map();
  for (const h of v.self.holdings) if (!LABELS[h.template ?? h.subject] && h.subject !== v.self.subject) unnamed.set(h.kind, (unnamed.get(h.kind) ?? 0) + 1);
  // 持有的物品都查得到名字：页面上画出模板代号与它的中文名。
  const named = v.self.holdings.filter((/** @type {any} */ h) => h.template !== null);
  assert.ok(named.length > 0, '出身给的物品应带模板行');
  for (const h of named) {
    const shown = page.locator(`li[data-code="${h.kind}"] [data-code="${h.template}"]`);
    assert.ok((await shown.count()) > 0, h.template);
    assert.equal(await shown.first().textContent(), LABELS[h.template].label, h.template);
  }
  for (const [kind, n] of unnamed) assert.equal(await page.locator(`li[data-code="${kind}"] [data-value]`).getAttribute('data-value'), String(n), kind);

  // 被拒：放下的件数超过手里所有；反馈区显示语言包里这个错误码的 hint，填写保留，世界不变。
  const [goods] = v.menu.filter((/** @type {any} */ a) => a.op === 'stow' && a.direction === 'put');
  const tooMany = v.self.accounts.reduce((/** @type {number} */ n, /** @type {any} */ a) => n + Number(a.balance), 1);
  await prepare(page,goods,{},{qty:tooMany});
  const refused = await submit(goods.act);
  await feedback.waitFor();
  assert.equal(refused.result, 'rejected', JSON.stringify(refused));
  assert.equal(await feedback.getAttribute('data-result'), 'rejected');
  assert.equal(await feedback.locator(`[data-code="${refused.code}"]`).textContent(), LABELS[refused.code].hint);
  await prepare(page,goods);
  assert.equal(await formOf(goods.act).locator('input').inputValue(), String(tooMany), '被拒后数值应保留，方便改了再试');
  assert.deepEqual((await view()).now, v.now, '被拒后此刻不变');

  // 改成一件就能放下，接着等待，玩得下去。
  await formOf(goods.act).locator('input').fill('1');
  assert.equal((await submit(goods.act)).result, 'ok');
  // 「填写保留」在仍在的这张卡上验，用一个与默认量不同的数（这张卡的默认量是下限 1：亲手填 1 分不出是「保留了」还是「重画成了默认」，白居易 12-13 退修 3）：
  // 在卡上改选一种随身不止两件的货、放下 2 件（真放得下，放完这种货还在候选里），再去做别的事（等待），回头看卡上还是亲手填的 2。
  const kept = '2';
  const again = (await view()).menu.find((/** @type {any} */ a) => a.act === goods.act);
  const slot = 'goods';
  const [count] = Object.keys(again.numbers);
  assert.ok(again.suggest?.[count] === undefined && String(again.numbers[count].min) !== kept, '前提：这张卡的默认量（没有建议量即下限）不是要填的那个数');
  const carried = (await view()).self.carried;
  const held = (/** @type {string} */ r) => carried.filter((/** @type {any} */ c) => c.resource === r).map((/** @type {any} */ c) => Number(c.balance));
  const several = again.slots[slot].findIndex((/** @type {string} */ r) => again.slots[slot].filter((/** @type {string} */ x) => x === r).length === 1 && held(r).length === 1 && held(r)[0] > Number(kept));
  assert.ok(several >= 0, '前提：随身有一种只此一批、不止两件的货可放下');
  await prepare(page,again,{goods:several},{qty:kept});
  assert.equal((await submit(goods.act)).result, 'ok');
  const wait = v.menu.find((/** @type {any} */ a) => a.op === 'time');
  await prepare(page,wait,{},{minutes:30});
  assert.equal((await submit(wait.act)).advancedMinutes, 30);
  await prepare(page,(await view()).menu.find(a=>a.act===goods.act),{goods:again.slots.goods[several]});
  assert.equal(await formOf(goods.act).locator('input').inputValue(), kept, '做别的事后，卡上亲手填的数值仍保留（不是重画成默认量）');

  await noCodes('试玩后');
  assert.equal(await page.locator('.untranslated').count(), 0, '不应有未译的节点');
  assert.deepEqual(errors, []);
});
