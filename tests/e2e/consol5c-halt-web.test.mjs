// 内核加固 PR-C 界面闭环端到端（李白 12-13 R2、R3）：真宿主（express + init）加真浏览器，玩家只在网页上点。
// 做工做到一半，推进走不下去了——这件事没做成，但时间已经走了、做完的那一批已经落账：页面要把这些说清楚（用时、实做与原本要的批数、已过与原定分钟），
// 不能让人以为「没做成就是什么都没发生」；之后菜单照常能点（等待等得成，不报正忙）。两种走不下去各一条：
//   ① 那一步的事务被拒（带登记码）：回包 rejected 加那个码；
//   ② 那一步里抛了没有登记码的错（TypeError）：回包 error 加「回应缺失」那个码，同样带上已过分钟与收尾事实，页面不露出错的原文。
// 这两种都是规则写坏了才会有的事，照常运转的世界里造不出来：宿主这一局的动作入口换成同一个内核入口（kernel/transaction.mjs#submitIntent），
// 只是它用的那份装配在逐步钩子末尾多挂了一个钩子——玩家手上的活动做过一半之后，那一步里做一件坏事（① 往不存在的实体上写属性，内核必拒；② 直接抛 TypeError）。
// 路由、收窄、回包、页面全是真的；不改生产代码与世界数据。灶房、配方与料同 consol1-activity-web「做工做满」（做工要工具与料，凑不出不写名字的情景）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startHost, view } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { advance, clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { runTransaction, submitIntent } from '../../server-plugin/kernel/transaction.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';

const REPO = new URL('../../', import.meta.url);
const json = (/** @type {string} */ rel) => JSON.parse(readFileSync(new URL(rel, REPO), 'utf8'));
const LAYOUT = json('client/layout.json');
const LABELS = json('world/i18n/labels.zh.json');
const CLIENT = json('world/display/client-route.json');
const WAIT_MS = 120000;
const CODE = /[A-Za-z0-9]+_[A-Za-z0-9_]+|\bE-[A-Z]/g;
const KITCHEN = 'bld_lq_kitchen';
const RECIPE = 'recipe_pound_oat_meal';
const OATS = 'res_oats';
const PER_BATCH = 2000;

const ok = (/** @type {any} */ r) => assert.equal(r.ok, true, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));

/** 反馈区里某个事实的那一格：显示名节点的文字，与紧跟着的数（先当场数节点，不靠超时判红）。 @param {import('playwright-core').Locator} feedback @param {string} key layout.facts 的键 */
async function factShown(feedback, key) {
  const token = LAYOUT.facts[key];
  assert.equal(typeof LABELS[token]?.label, 'string', `${key} 应有显示名`);
  const labelNode = feedback.locator(`[data-code="${token}"]`);
  assert.equal(await labelNode.count(), 1, `反馈区应画出 ${key}（${token}）`);
  const valueNode = feedback.locator(`span:has(> [data-code="${token}"]) > [data-value]`);
  assert.equal(await valueNode.count(), 1, `反馈区 ${key}（${token}）应带数值`);
  return { label: await labelNode.textContent(), value: await valueNode.getAttribute('data-value'), want: LABELS[token].label };
}

/**
 * 两条用例共用的准备：起宿主、选来历、人到灶房带两批的料；这一局的动作入口换成用「多挂了一个逐步钩子」的装配提交（见文件头）——
 * gate.armed 之后，玩家手上的活动做过一半，那一步里做 broken(装配, 状态, 事务)；开浏览器、打开页面，找到做工与等待两张卡。
 * @param {{after: (fn: () => Promise<void>) => void}} t @param {string} tag @param {(eng: any, state: any, tx: unknown) => void} broken
 */
async function opened(t, tag, broken) {
  const root = testTempRoot(tag);
  const { base, world: g, close } = await startHost({ saveRoot: root });
  /** @type {import('playwright-core').Browser | null} */
  let browser = null;
  t.after(async () => { if (browser) await browser.close(); await close(); removeTempRoot(root); });
  const pick = g.menu(null).affordances.find((/** @type {any} */ x) => Object.hasOwn(x.slots, 'lodge'));
  assert.ok(pick.slots.lodge.some((/** @type {unknown} */ _, /** @type {number} */ i) => g.act({ act: pick.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  const who = String(g.menu(null).self.subject);
  const { engine } = g;
  // 前提：人在灶房，随身两批的料（经账本给）。
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: KITCHEN }] }));
  ok(runTransaction(engine, g.state, (tx) => {
    const account = openAccount(engine, g.state, who, { kind: OATS }, 'purpose_general', tx);
    post(engine, g.state, { legs: [{ source: 'src_genesis', resource: OATS, qty: 2 * PER_BATCH }, { account, delta: 2 * PER_BATCH }], reason: 'verb_grant' }, tx);
  }));
  const gate = { armed: false };
  const hook = (/** @type {any} */ eng, /** @type {any} */ state, /** @type {unknown} */ tx) => {
    const mine = state.activities?.[who];
    if (gate.armed && mine !== undefined && clockMinute(eng, state) >= mine.start + Math.ceil((mine.due - mine.start) / 2)) broken(eng, state, tx);
  };
  /** @type {any} */
  const e = { ...engine, advanceHooks: [...engine.advanceHooks, hook] };
  e.advance = (/** @type {any} */ st, /** @type {any} */ book, /** @type {number} */ m, /** @type {string | undefined} */ watch, /** @type {any} */ stop) => advance(e, st, book, m, watch, stop);
  g.act = (/** @type {unknown} */ intent) => submitIntent(e, g.state, g.logBook, intent);

  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(WAIT_MS);
  /** @type {string[]} */
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('requestfailed', (r) => errors.push(r.url()));
  const menuUrl = `${base}/menu`;
  const logBlock = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'log').block;
  const formOf = (/** @type {string} */ act) => page.locator(`form[data-code="${act}"]`);
  const submit = async (/** @type {string} */ act) => {
    const rows = page.locator(`[data-code="${logBlock}"] li`);
    const before = await rows.count();
    const replied = page.waitForResponse((r) => r.url() === menuUrl && r.request().postDataJSON().payload === 'act');
    await formOf(act).locator('button[type="submit"]').click();
    const res = await replied;
    await rows.nth(before).waitFor();
    await page.waitForFunction(() => document.body.dataset.state !== 'waiting');
    return res.json();
  };
  await page.goto(`${base}/${CLIENT.mount}/`);
  await page.locator('form').first().waitFor();
  const v = (await view(base)).json;
  assert.equal(v.result, 'ok');
  const card = v.menu.find((/** @type {any} */ a) => a.act === 'act_craft');
  assert.ok(card !== undefined && card.slots.recipe.includes(RECIPE), '菜单里有做工那张卡，候选里有这张配方');
  const wait = v.menu.find((/** @type {any} */ a) => Object.keys(a.slots).length === 0 && Object.keys(a.numbers).length === 1);
  assert.ok(wait !== undefined, '菜单里有等待那张卡');
  /** 网页上点做两批；做过一半时那件坏事发生。返回回包与时钟实际走掉的分钟。 */
  const craftTwoBroken = async () => {
    await formOf(card.act).locator('select[data-code="recipe"]').selectOption(String(card.slots.recipe.indexOf(RECIPE)));
    await formOf(card.act).locator('input[data-code="batches"]').fill('2');
    const start = clockMinute(engine, g.state);
    gate.armed = true;
    const reply = await submit(card.act);
    gate.armed = false;
    return { reply, elapsed: clockMinute(engine, g.state) - start };
  };
  return { g, who, engine, page, formOf, submit, feedback: page.locator('.feedback'), card, wait, errors, craftTwoBroken };
}

/** 页面上说清了时间过去了多少、做成了几批：用时节点恰一个、数是已经走掉的分钟；实做、原本要、已过、原定四项的显示名与数都画出来。 @param {import('playwright-core').Locator} feedback @param {any} reply @param {number} elapsed */
async function saysWhatHappened(feedback, reply, elapsed) {
  const took = feedback.locator(`[data-value]:has(> [data-code="${LAYOUT.timeUnit}"])`);
  assert.equal(await took.count(), 1, '反馈区画出用时');
  assert.equal(await took.getAttribute('data-value'), String(elapsed), '用时就是已经走掉的分钟');
  for (const key of ['batches', 'asked', 'elapsed', 'planned']) {
    const shown = await factShown(feedback, key);
    assert.equal(shown.label, shown.want, `${key} 的显示名画出来了`);
    assert.equal(shown.value, String(reply.facts[key]), `${key} 的数画出来了`);
  }
}

/** 之后菜单照常能点：做工那张卡还在，点等待 1 分钟等得成（不报正忙）。 @param {Awaited<ReturnType<typeof opened>>} h */
async function carriesOn(h) {
  await h.page.waitForFunction(() => document.body.dataset.state === '');
  assert.equal(await h.formOf(h.card.act).count(), 1, '做工那张卡还在菜单上');
  assert.equal(await h.formOf(h.wait.act).count(), 1, '等待那张卡在菜单上');
  await h.formOf(h.wait.act).locator('input').fill('1');
  const waited = await h.submit(h.wait.act);
  assert.deepEqual([waited.result, waited.advancedMinutes], ['ok', 1], JSON.stringify(waited));
  await h.page.waitForFunction(() => document.body.dataset.state === '');
}

test('做工做到一半推进被拒：页面说出用时、实做与原本要的批数、已过与原定分钟；之后菜单照常能点，等待等得成', async (t) => {
  const h = await opened(t, 'k5c-web-halt-', (eng, state, tx) => writePath(state, eng.P.created_props('nope_x', 'y'), 1, tx));
  const { g, who, engine, page, feedback } = h;
  // 那笔坏写入单独做一遍，内核给的拒收码（推进里那一步被拒时报的就是它）。
  const probe = runTransaction(engine, g.state, (tx) => writePath(g.state, engine.P.created_props('nope_x', 'y'), 1, tx));
  assert.equal(probe.ok, false, '前提：往不存在的实体上写属性，内核必拒');
  const refusedCode = String(probe.code);

  const { reply, elapsed } = await h.craftTwoBroken();
  assert.deepEqual([reply.result, reply.code], ['rejected', refusedCode], JSON.stringify(reply));
  assert.equal(reply.advancedMinutes, elapsed, '被拒的回包带上已经走掉的分钟');
  const { planned, failed } = reply.facts;
  assert.ok(elapsed >= Math.ceil(planned / 2) && elapsed < planned, `前提：停在做过一半之后、做完之前（已过 ${elapsed}，原定 ${planned}）`);
  assert.ok(failed === 0 || failed === 1, JSON.stringify(reply.facts));
  // 手算：⌊2 批 × 已过 ÷ 原定⌋ = 1 批（已过在 [一半, 原定) 里）。
  assert.deepEqual(reply.facts, { batches: 1, failed, asked: 2, cause: refusedCode, elapsed, planned }, '回包带上收尾的事实：做完一批、原本要两批、已过与原定分钟');
  assert.equal(g.state.activities?.[who], undefined, '不留活动记录');
  assert.deepEqual(conservationCheck(engine, g.state), []);

  // 页面：没做成，但说清了时间过去了多少、做成了几批。
  assert.equal(await feedback.getAttribute('data-result'), 'rejected');
  await saysWhatHappened(feedback, reply, elapsed);

  // 之后菜单照常能点：做工那张卡还在，点等待等得成（不报正忙）。
  await carriesOn(h);
  // 页面收尾：不露代号、没有未译节点、控制台零报错。
  assert.deepEqual((await page.locator('body').textContent() ?? '').match(CODE) ?? [], [], '页面文字里不应有代号');
  assert.equal(await page.locator('.untranslated').count(), 0, '不应有未译的节点');
  assert.deepEqual(h.errors, []);
});

test('做工做到一半钩子抛了没有登记码的错：回包是 error 加「回应缺失」的码，同样带上已过分钟与收尾事实；页面说出用时与做成的批数、不露出错的原文；之后菜单照常能点，等待等得成', async (t) => {
  const h = await opened(t, 'k5c-web-throw-', () => { throw new TypeError('broken'); });
  const { g, who, engine, page, feedback } = h;

  const { reply, elapsed } = await h.craftTwoBroken();
  assert.deepEqual([reply.result, reply.code], ['error', 'E-WIRE-REPLY'], JSON.stringify(reply));
  assert.equal(reply.advancedMinutes, elapsed, '出错的回包带上已经走掉的分钟');
  assert.equal(typeof reply.stateSeq, 'number', '回包带世界状态序号');
  const { planned, failed } = Object(reply.facts);
  assert.ok(elapsed >= Math.ceil(planned / 2) && elapsed < planned, `前提：抛在做过一半之后、做完之前（已过 ${elapsed}，原定 ${planned}）`);
  assert.ok(failed === 0 || failed === 1, JSON.stringify(reply.facts));
  // 手算：⌊2 批 × 已过 ÷ 原定⌋ = 1 批；原因是那条错的名字（没有登记码可报）。
  assert.deepEqual(reply.facts, { batches: 1, failed, asked: 2, cause: 'TypeError', elapsed, planned }, '回包带上收尾的事实：做完一批、原本要两批、已过与原定分钟');

  // 页面：出了错，但说清了时间过去了多少、做成了几批；不露代号，也不露出错的原文。
  assert.equal(await feedback.getAttribute('data-result'), 'error');
  await saysWhatHappened(feedback, reply, elapsed);
  const text = await page.locator('body').textContent() ?? '';
  assert.deepEqual(text.match(CODE) ?? [], [], '页面文字里不应有代号');
  assert.equal(text.includes('TypeError'), false, '页面文字里不应有出错的原文');
  assert.equal(await page.locator('.untranslated').count(), 0, '不应有未译的节点');
  assert.deepEqual(h.errors, [], '控制台与页面零报错');

  // 后续恢复：活动记录已清、账目守恒；菜单上做工与等待两张卡还在，点等待 1 分钟等得成。
  assert.equal(g.state.activities?.[who], undefined, '不留活动记录');
  assert.deepEqual(conservationCheck(engine, g.state), []);
  await carriesOn(h);
  assert.deepEqual(h.errors, [], '恢复之后控制台与页面仍零报错');
});
