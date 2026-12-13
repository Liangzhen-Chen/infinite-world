// PLAY1 买卖入口端到端（李白 12-02 批）：真宿主（express + init，零 mock）加真浏览器，玩家只在极简网页里点选。
// 前提由真实入口造：居民经真实物化（residentsOf）建出，货经真实 post（src_genesis）入账，居民经规则层 postOffer 挂单（NPC 入口）。
// 走一遍：网页看到同地居民的挂单 → 应单成交（两腿手算、全局守恒、此地估值从未知变成成交价）→ 自己挂单、看到、撤单 →
// 另一页拿过期画面再点被 stateSeq 拒（页头亮过期提示，世界不动）→ 按已成交要约的 id 再应被拒并带拒因事实。
// 动作按 view 回复的结构与菜单组挑选，物品与地点不写死；页面不露代号、没有未译节点、控制台零报错。
import { saltCushion } from '../support/alive1-world.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startHost, view, menu } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { valuation } from '../../server-plugin/rules/economy/valuation.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { residentsOf } from '../../server-plugin/rules/gen/residents.mjs';
import { siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { standsUntil } from '../support/offer-window.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';

const REPO = new URL('../../', import.meta.url);
const json = (/** @type {string} */ rel) => JSON.parse(readFileSync(new URL(rel, REPO), 'utf8'));
const LAYOUT = json('client/layout.json');
const LABELS = json('world/i18n/labels.zh.json');
const VOCAB = json('world/ontology/dimensions/_vocab.json').families;
const ROWS = Object.assign({}, json('world/actions/core.json'));
const CLIENT = json('world/display/client-route.json');
const WAIT_MS = 120000;
const CODE = /[A-Za-z0-9]+_[A-Za-z0-9_]+|\bE-[A-Z]/g;
/** 买卖组：挂单、应单、撤单三条动作行所在的菜单组（取自动作行，不写死）。 */
const TRADE = ROWS.act_offer_post.menu.group;

test('PLAY1 买卖：网页里看到同地居民挂单并应单成交、自己挂单再撤单；过期画面与重复应单被干净挡回', async (t) => {
  const root = testTempRoot('play1-trade-');
  const { base, world: g, close } = await startHost({ saveRoot: root });
  /** @type {import('playwright-core').Browser | null} */
  let browser = null;
  t.after(async () => { if (browser) await browser.close(); await close(); removeTempRoot(root); });
  const V = async () => { const r = (await view(base)).json; assert.equal(r.result, 'ok'); return r; };
  const menuUrl = `${base}/menu`;
  const sumOf = (/** @type {string} */ who, /** @type {string} */ res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res).reduce((s, a) => s + a.balance, 0);
  const zoneOf = (/** @type {string} */ id) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', id, 'pos').value);

  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  /** @type {string[]} */
  const errors = [];
  const open = async () => {
    const page = await /** @type {import('playwright-core').Browser} */ (browser).newPage();
    page.setDefaultTimeout(WAIT_MS);
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('requestfailed', (r) => errors.push(r.url()));
    await page.goto(`${base}/${CLIENT.mount}/`);
    await page.locator('form').first().waitFor();
    return page;
  };
  const page = await open();
  const logBlock = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'log').block;
  const offersDef = LAYOUT.blocks.flatMap((/** @type {any} */ b) => b.tables ?? []).find((/** @type {any} */ x) => x.path === 'offers');
  const formOf = (/** @type {import('playwright-core').Page} */ p, /** @type {string} */ act) => p.locator(`form[data-code="${act}"]`);
  /** 点卡片的提交钮，等回复与重画。 @param {import('playwright-core').Page} p @param {string} act */
  const submit = async (p, act) => {
    const rows = p.locator(`[data-code="${logBlock}"] li`);
    const before = await rows.count();
    const replied = p.waitForResponse((r) => r.url() === menuUrl && r.request().postDataJSON().payload === 'act');
    await formOf(p, act).locator('button[type="submit"]').click();
    const res = await replied;
    await rows.nth(before).waitFor();
    await p.waitForFunction(() => document.body.dataset.state !== 'waiting');
    return { body: res.request().postDataJSON(), reply: await res.json() };
  };
  /** 买卖组里槽位名为 name 的那条（按结构挑，不写死动作代号）。 @param {any} v @param {(m: any) => boolean} pred */
  const tradeOf = (v, pred) => v.menu.find((/** @type {any} */ m) => m.group === TRADE && pred(m));

  // 1 开局：网页选来历；买卖组只有挂单（出物 × 求物 × 三个数：件数、求量、摆多久），没有要约就没有应单、撤单，挂单表为空。
  assert.equal((await submit(page, (await V()).menu[0].act)).reply.result, 'ok');
  let v = await V();
  const avatar = controlledEntities(g.engine, g.state)[0];
  assert.equal(v.self.subject, avatar);
  const postEntry = tradeOf(v, (m) => Object.keys(m.numbers).length === 3);
  assert.ok(postEntry, '买卖组应有挂单');
  assert.deepEqual(v.menu.filter((/** @type {any} */ m) => m.group === TRADE).map((/** @type {any} */ m) => m.act), [postEntry.act]);
  assert.deepEqual(v.offers, []);
  assert.equal(await page.locator(`ul[data-code="${offersDef.token}"]`).count(), 0);

  // 2 前提：化身所在地一带物化出居民，挑和化身同处一地的一个；给它入账一种化身也有的随身实物与化身付得起的钱，经规则层挂公开要约。
  const here = zoneOf(avatar);
  /** @type {readonly string[]} */
  let residents = [];
  assert.ok(runTransaction(g.engine, g.state, (tx) => { residents = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, here), tx); }).ok);
  let npc = residents.find((x) => zoneOf(x) === here);
  if (npc === undefined) {
    npc = residents.find((x) => zoneOf(x) !== null);
    assert.ok(npc, '前提：附近有物化出来、有位置的居民');
    assert.ok(g.submitProposal({ effects: [{ op: 'move', subject: npc, to: here }] }).ok, '前提：居民走到化身所在');
  }
  const seller = /** @type {string} */ (npc);
  // 钱：化身随身余额最多的那种实物（开局即起始钱）；货：化身随身的另一种实物里，头一个能经开局来源真实入账给居民的（逐个试，入不了账的整笔回滚）。都从化身的 view 推出。
  const carried = [...v.self.carried].sort((a, b) => b.balance - a.balance);
  const money = carried[0].resource;
  const grant = (/** @type {string} */ res) => runTransaction(g.engine, g.state, (tx) => {
    const account = openAccount(g.engine, g.state, seller, { kind: res }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty: 20 }, { account, delta: 20 }], reason: 'verb_grant' }, tx);
  }).ok === true;
  assert.ok(grant(money), '前提：居民入账钱');
  const goods = carried.map((/** @type {any} */ a) => a.resource).filter((r) => r !== money && postEntry.slots[Object.keys(postEntry.slots)[1]].includes(r)).find(grant);
  assert.ok(goods, '前提：化身随身有居民也能有的另一种实物');
  // 开局存盐按户错峰（李白 12-04 裁定）：货里可能含盐，卖方家里盐少时守卫会不许卖；按户日需与安全边际补足存盐（走开局来源入账）。
  assert.ok(runTransaction(g.engine, g.state, (tx) => {
    const account = openAccount(g.engine, g.state, seller, { kind: 'res_salt' }, 'purpose_general', tx);
    const qty = saltCushion(g, seller);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_salt', qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  }).ok, '前提：卖方家里补足存盐');
  const own = (/** @type {string} */ res) => accountsOf(g.engine, g.state, seller).filter((a) => a.resource === res).reduce((x, y) => (y.balance > x.balance ? y : x)).account;
  const ITEM = VOCAB.resource.entries[goods].item;
  const worth = () => valuation(g.engine, g.state, ITEM, { place: here, basis: money }).value;
  assert.equal(worth().known, false, '前提：此地这货还没有成交行情');
  const till = standsUntil(g);
  assert.ok(runTransaction(g.engine, g.state, (tx) => { postOffer(g.engine, g.state, { from: own(goods), qty: 2, wantTo: own(money), wantQty: 1, expiresAtMinute: till }, tx); }).ok);

  // 3 网页重画：挂单表列出这条（出物、件数、求物、件数，都是显示名），应单卡出现、候选以挂单内容描述（不露 id）。
  await page.reload();
  await page.locator('form').first().waitFor();
  v = await V();
  assert.deepEqual(v.offers.map((/** @type {any} */ o) => [o.mine, o.give, o.want]), [[false, { resource: goods, qty: '2' }, { resource: money, qty: '1' }]]);
  const offerId = v.offers[0].id;
  const row = page.locator(`ul[data-code="${offersDef.token}"] li[data-code="${offerId}"]`);
  // 数量按物理资源的计量显示（12-06 盲审 Q1-2，李白批）：每个数后跟一个单位词。单位按 layout.measures 与 view.measures 手算：数量乘 perUnit 得基本单位总量，够一个大单位换大单位。
  const unitOf = (/** @type {string} */ res, /** @type {number} */ n) => {
    const m = v.measures.find((/** @type {any} */ x) => x.resource === res);
    const spec = LAYOUT.measures[m.kind];
    const total = n * m.perUnit;
    return spec.large !== undefined && total >= m.per ? spec.large : spec.small;
  };
  // 每张单都有期限（收口五）：行尾多画「剩余分钟」与数。列的 token 取 layout 里读 expiresIn 的那一列；数按挂单时给的到期时刻减此刻手算。
  const expiresTok = offersDef.cols.find((/** @type {any} */ c) => c.paths.includes('expiresIn')).token;
  const remaining = till - clockMinute(g.engine, g.state);
  assert.deepEqual(await row.locator('[data-code], [data-value]').evaluateAll((xs) => xs.map((x) => /** @type {HTMLElement} */ (x).dataset.code ?? /** @type {HTMLElement} */ (x).dataset.value)), [goods, '2', unitOf(goods, 2), money, '1', unitOf(money, 1), expiresTok, String(remaining)]);
  const accept = tradeOf(v, (m) => Object.values(m.slots).some((c) => /** @type {string[]} */ (c).includes(offerId)));
  assert.ok(accept, '同地有别人的挂单即出应单');
  const [offerSlot] = Object.keys(accept.slots);
  const option = formOf(page, accept.act).locator(`select[data-code="${offerSlot}"] option[data-code="${offerId}"]`);
  assert.equal(await option.textContent(), `${LABELS[goods].label} 2 ${LABELS[unitOf(goods, 2)].label} ${LABELS[money].label} 1 ${LABELS[unitOf(money, 1)].label} ${LABELS[expiresTok].label} ${remaining}`);
  await noCodes(page, '看到挂单后');

  // 4 应单：两腿按要约手算、全局守恒、要约成交，此地估值从未知变成 1 ÷ 2；挂单表空、应单卡消失。
  const before = [sumOf(seller, goods), sumOf(seller, money), sumOf(avatar, goods), sumOf(avatar, money)];
  const took = await submit(page, accept.act);
  assert.equal(took.reply.result, 'ok', JSON.stringify(took.reply));
  assert.deepEqual([took.body.actionId, took.body.targets[offerSlot], took.body.stateSeq], [accept.actionId, offerId, v.stateSeq]);
  assert.deepEqual([sumOf(seller, goods), sumOf(seller, money), sumOf(avatar, goods), sumOf(avatar, money)], [before[0] - 2, before[1] + 1, before[2] + 2, before[3] - 1]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  assert.deepEqual(worth(), { known: true, value: 1 / 2, gaps: [] });
  v = await V();
  assert.deepEqual(v.offers, []);
  assert.equal(await formOf(page, accept.act).count(), 0);

  // 5 重复应单：拿此刻的 stateSeq、按已成交要约的 id 再应，被拒并带「已不在」事实，世界不动。
  const again = (await menu(base, { payload: 'act', actionId: accept.actionId, stateSeq: v.stateSeq, targets: { [offerSlot]: offerId } })).json;
  assert.deepEqual([again.result, again.code, again.facts], ['rejected', 'E-ACT-SLOT', { reason: 'why_target_gone' }]);
  assert.equal(typeof LABELS[again.facts.reason]?.label, 'string');
  assert.deepEqual([sumOf(avatar, goods), sumOf(avatar, money)], [before[2] + 2, before[3] - 1]);
  assert.equal(again.stateSeq, v.stateSeq + 1, '被拒也进日志，序号加一');
  // 网页上的画面因此过期：重画后接着玩。
  await page.reload();
  await page.locator('form').first().waitFor();

  // 6 自己挂单：网页里出钱求货，挂单表多一行标着「自己的」，出撤单卡、不出应单；撤单后表空、撤单卡消失。
  const card = formOf(page, postEntry.act);
  const [goodsSlot, wantSlot] = Object.keys(postEntry.slots);
  // 件数与求量按槽位元数据认（of 指向出物槽的是件数，指向求物槽的是求量）；摆多久用界面预填的缺省时长，不另填。
  const qtyName = String(Object.keys(postEntry.numbers).find((n) => postEntry.numbers[n].of === goodsSlot));
  const wantQtyName = String(Object.keys(postEntry.numbers).find((n) => postEntry.numbers[n].of === wantSlot));
  // 按候选编号（option 的 value）选，不按页面里的次序：想要的货里手边有的、此地有人挂的置前分组，页面次序与候选次序不再相同。
  await card.locator(`select[data-code="${goodsSlot}"]`).selectOption({ value: String(postEntry.slots[goodsSlot].indexOf(money)) });
  await card.locator(`select[data-code="${wantSlot}"]`).selectOption({ value: String(postEntry.slots[wantSlot].indexOf(goods)) });
  await card.locator(`input[data-code="${qtyName}"]`).fill('1');
  await card.locator(`input[data-code="${wantQtyName}"]`).fill('3');
  const posted = await submit(page, postEntry.act);
  assert.equal(posted.reply.result, 'ok', JSON.stringify(posted.reply));
  v = await V();
  assert.deepEqual(v.offers.map((/** @type {any} */ o) => [o.mine, o.give, o.want]), [[true, { resource: money, qty: '1' }, { resource: goods, qty: '3' }]]);
  const mineId = v.offers[0].id;
  const mineRow = page.locator(`ul[data-code="${offersDef.token}"] li[data-code="${mineId}"]`);
  const flag = offersDef.cols.find((/** @type {any} */ c) => c.kind === 'flag').token;
  assert.equal(await mineRow.locator(`[data-code="${flag}"]`).textContent(), LABELS[flag].label);
  assert.equal(tradeOf(v, (m) => Object.values(m.slots).some((c) => /** @type {string[]} */ (c).includes(mineId)) && m.act === accept.act), undefined, '自己的单不出应单');
  const cancel = tradeOf(v, (m) => m.act !== accept.act && Object.values(m.slots).some((c) => /** @type {string[]} */ (c).includes(mineId)));
  assert.ok(cancel, '自己挂着单即出撤单');

  // 7 过期画面：另一页打开着同一画面；这一页撤单后，那一页再点撤单被拒为过期，亮提示、世界不动；重画后撤单卡已不在。
  const other = await open();
  await formOf(other, cancel.act).waitFor();
  const cancelled = await submit(page, cancel.act);
  assert.equal(cancelled.reply.result, 'ok', JSON.stringify(cancelled.reply));
  v = await V();
  assert.deepEqual(v.offers, []);
  assert.equal(await formOf(page, cancel.act).count(), 0);
  const stale = await submit(other, cancel.act);
  assert.equal(stale.reply.code, 'E-ACT-STALE');
  assert.equal(stale.reply.stateSeq, v.stateSeq, '过期拒单不进日志');
  assert.equal(await other.evaluate(() => document.body.dataset.state), 'stale');
  assert.deepEqual((await V()).offers, []);
  assert.equal(await formOf(other, cancel.act).count(), 0, '重画后撤单卡已不在');

  for (const p of [page, other]) {
    await noCodes(p, '试玩后');
    assert.equal(await p.locator('.untranslated').count(), 0, '不应有未译的节点');
  }
  assert.deepEqual(errors, []);
});

/** 页面文字里没有代号（带下划线的代号、错误码）。 @param {import('playwright-core').Page} p @param {string} when */
async function noCodes(p, when) {
  assert.deepEqual((await p.locator('body').textContent() ?? '').match(CODE) ?? [], [], `${when}页面文字里不应有代号`);
}
