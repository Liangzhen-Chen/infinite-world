// 收口五 PR-A 界面闭环端到端：真宿主（express + init，零 mock）加真浏览器，玩家只在极简网页里点选。
// 前提由引擎的真实入口造（同 play1-trade-web 的做法）：居民经真实物化（residentsOf）建出，货经真实 post（src_genesis）入账，居民经规则层 postOffer 挂单（居民自己用的入口）。
// 走一遍玩家看得到、点得出、停得下的六件事：
//   ① 集日倒计时——「此刻」一栏写着离下次开集（或离散集）还有几分钟，与线上回包同一个数；
//   ② 带期限挂单——挂单卡的时长预填规则表里的缺省时长；填 30 分钟挂出，挂单表这一行写着剩余 30 分钟；
//   ③ 续期——出续期卡，延 15 分钟后这一行写着剩余 45 分钟；
//   ④ 还价求量的物理单位随所选的单实时换——两张别人的单交出的货计量不同，下拉一换，求量旁的单位词跟着换；
//   ⑤ 拒因分清谁那一头——摊主货不够、自己钱不够、自己这张单交不出，三处各写各的原因与称呼；
//   ⑥ 走路离场自动收摊——摆着单动身走开，启程那一刻单子撤掉，页面上这一行没了。
// 元素断言一律先当场数个数（count() === 1 / 0，不等超时）。地点与人从世界里现找，不写地名、人名；页面不露代号、没有未译节点、控制台零报错。
import { saltCushion } from '../support/alive1-world.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startHost, view } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { openAccount, post, lotSpot, isPiece } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { residentsOf } from '../../server-plugin/rules/gen/residents.mjs';
import { siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { standsUntil } from '../support/offer-window.mjs';

const REPO = new URL('../../', import.meta.url);
const json = (/** @type {string} */ rel) => JSON.parse(readFileSync(new URL(rel, REPO), 'utf8'));
const LAYOUT = json('client/layout.json');
const LABELS = json('world/i18n/labels.zh.json');
const CLIENT = json('world/display/client-route.json');
const ROWS = Object.assign({}, json('world/actions/core.json'));
/** 摆一张单的缺省时长（世界数据：rules.economyLedger.offerDefaultMinutes）。 */
const DEFAULT_MINUTES = json('world/rules/tables/economy/ledger.json').rows.find((/** @type {any} */ r) => r.key === 'offerDefaultMinutes').value;
const WAIT_MS = 120000;
const CODE = /[A-Za-z0-9]+_[A-Za-z0-9_]+|\bE-[A-Z]/g;
const COIN = 'res_coin_civic';
const OATS = 'res_oats';
/** 动作行代号（取自动作目录的键，不是世界里的名字）。 */
const ACT = Object.freeze({ post: 'act_offer_post', renew: 'act_offer_renew', counter: 'act_offer_counter', accept: 'act_offer_accept', walk: 'act_walk' });
for (const a of Object.values(ACT)) assert.ok(Object.hasOwn(ROWS, a), `动作目录里有 ${a}`);

const ok = (/** @type {any} */ r) => assert.equal(r.ok, true, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));

test('收口五界面闭环：集日倒计时、带期限挂单、续期、还价求量单位随所选的单换、摊主缺货与自己缺钱各说各的、走开自动收摊', async (t) => {
  const root = testTempRoot('consol5-web-');
  const { base, world: g, close } = await startHost({ saveRoot: root });
  /** @type {import('playwright-core').Browser | null} */
  let browser = null;
  t.after(async () => { if (browser) await browser.close(); await close(); removeTempRoot(root); });
  const V = async () => { const r = (await view(base)).json; assert.equal(r.result, 'ok'); return r; };
  const menuUrl = `${base}/menu`;
  const now = () => clockMinute(g.engine, g.state);
  const zoneOf = (/** @type {string} */ id) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', id, 'pos').value);
  const sumOf = (/** @type {string} */ who, /** @type {string} */ res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res).reduce((s, a) => s + a.balance, 0);
  const acct = (/** @type {string} */ who, /** @type {string} */ res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res && a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null).reduce((x, y) => (y.balance > x.balance ? y : x)).account;
  /** 经开局来源给 who 记 qty 件 res：记进他随身已有的这种散货那一户，没有才开新批次。 */
  const grant = (/** @type {string} */ who, /** @type {string} */ res, /** @type {number} */ qty) => {
    const carried = accountsOf(g.engine, g.state, who).find((a) => a.resource === res && lotSpot(g.engine, g.state, a.account) === null && !isPiece(g.engine, a.account));
    ok(runTransaction(g.engine, g.state, (tx) => {
      const account = carried?.account ?? openAccount(g.engine, g.state, who, { kind: res }, 'purpose_general', tx);
      post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
    }));
  };
  const lose = (/** @type {string} */ account, /** @type {string} */ res, /** @type {number} */ qty) => ok(runTransaction(g.engine, g.state, (tx) => post(g.engine, g.state, { legs: [{ account, delta: -qty }, { sink: 'sink_loss', resource: res, qty }], reason: 'verb_take' }, tx)));
  const book = (/** @type {string} */ id) => [...(g.state.tradeOffers?.offers ?? []), ...Object.values(g.state.tradeOffersClosed ?? {})].find((/** @type {any} */ o) => o.id === id);

  // 开局：引擎那头选来历（真实的开局动作），再开浏览器。
  const pick = g.menu(null).affordances.find((/** @type {any} */ x) => Object.hasOwn(x.slots, 'lodge'));
  assert.ok(pick.slots.lodge.some((/** @type {unknown} */ _, /** @type {number} */ i) => g.act({ act: pick.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  const avatar = String(g.menu(null).self.subject);
  grant(avatar, COIN, 40);
  grant(avatar, OATS, 4000);

  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  /** @type {string[]} */
  const errors = [];
  const page = await browser.newPage();
  page.setDefaultTimeout(WAIT_MS);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(r.url()));
  /** 按此刻的世界重新打开页面（引擎那头造完前提之后调，画面才不是过期的）。 */
  const load = async () => {
    await page.goto(`${base}/${CLIENT.mount}/`);
    await page.locator('form').first().waitFor();
  };
  const logBlock = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'log').block;
  const offersDef = LAYOUT.blocks.flatMap((/** @type {any} */ b) => b.tables ?? []).find((/** @type {any} */ x) => x.path === 'offers');
  const colOf = (/** @type {string} */ path) => offersDef.cols.find((/** @type {any} */ c) => c.paths.includes(path));
  const formOf = (/** @type {string} */ act) => page.locator(`form[data-code="${act}"]`);
  const rowOf = (/** @type {string} */ id) => page.locator(`ul[data-code="${offersDef.token}"] > li[data-code="${id}"]`);
  /** 当场数：这个定位此刻恰有 n 个（不等超时，数不对即断言失败）。 */
  const exactly = async (/** @type {import('playwright-core').Locator} */ loc, /** @type {number} */ n, /** @type {string} */ what) => assert.equal(await loc.count(), n, what);
  /** 点卡片的提交钮，等回复与重画；返回回包。 */
  const submit = async (/** @type {string} */ act) => {
    await exactly(formOf(act), 1, `页面上有 ${act} 这张卡`);
    const rows = page.locator(`[data-code="${logBlock}"] li`);
    const before = await rows.count();
    const replied = page.waitForResponse((r) => r.url() === menuUrl && r.request().postDataJSON().payload === 'act');
    await formOf(act).locator('button[type="submit"]').click();
    const res = await replied;
    await rows.nth(before).waitFor();
    await page.waitForFunction(() => document.body.dataset.state !== 'waiting');
    return await res.json();
  };
  /** 在卡片上按候选 id 选一个槽。 */
  const choose = async (/** @type {string} */ act, /** @type {string} */ slot, /** @type {string} */ id) => {
    const entry = (await V()).menu.find((/** @type {any} */ m) => m.act === act);
    assert.ok(entry, `菜单应有 ${act}`);
    const i = entry.slots[slot].indexOf(id);
    assert.ok(i >= 0, `${act} 的 ${slot} 候选应有 ${id}`);
    const select = formOf(act).locator(`select[data-code="${slot}"]`);
    await exactly(select, 1, `${act} 卡上有 ${slot} 下拉`);
    await select.selectOption({ value: String(i) });
  };
  const fill = async (/** @type {string} */ act, /** @type {string} */ name, /** @type {number} */ n) => {
    const input = formOf(act).locator(`input[data-code="${name}"]`);
    await exactly(input, 1, `${act} 卡上有 ${name} 输入框`);
    await input.fill(String(n));
  };
  /** 物理资源 n 件按计量显示时的单位词代号（按 layout.measures 与线上 measures 手算；同 play1-trade-web）。 */
  const unitOf = (/** @type {any} */ v, /** @type {string} */ res, /** @type {number} */ n) => {
    const m = v.measures.find((/** @type {any} */ x) => x.resource === res);
    const spec = LAYOUT.measures[m.kind];
    return spec.large !== undefined && n * m.perUnit >= m.per ? spec.large : spec.small;
  };

  // ① 集日倒计时：「此刻」一栏的那一行与线上回包同一个数（此刻要么离开集、要么离散集，恰有一行）。
  await load();
  let v = await V();
  const { open, opensIn, closesIn } = v.scene.marketDay;
  const [shownPath, shownValue] = open ? ['scene.marketDay.closesIn', closesIn] : ['scene.marketDay.opensIn', opensIn];
  assert.ok(Number.isSafeInteger(shownValue) && shownValue > 0, `前提：集日倒计时是个正的分钟数 ${JSON.stringify(v.scene.marketDay)}`);
  const countdown = page.locator(`dd[data-path="${shownPath}"]`);
  await exactly(countdown, 1, '此刻一栏有集日倒计时这一行');
  await exactly(countdown.locator(`[data-value="${shownValue}"]`), 1, `倒计时写着 ${shownValue} 分钟`);
  await exactly(page.locator(`dd[data-path="${open ? 'scene.marketDay.opensIn' : 'scene.marketDay.closesIn'}"]`), 0, '另一行此刻不画');

  // ② 带期限挂单：时长输入框预填规则表的缺省时长；填 30 分钟挂出（1 枚钱求 9000 件燕麦，没人接得下，只看期限）。
  const minutesInput = formOf(ACT.post).locator('input[data-code="minutes"]');
  await exactly(minutesInput, 1, '挂单卡上有时长输入框');
  assert.equal(await minutesInput.inputValue(), String(DEFAULT_MINUTES), '时长预填规则表里的缺省时长');
  await choose(ACT.post, 'goods', COIN);
  await choose(ACT.post, 'want', OATS);
  await fill(ACT.post, 'qty', 1);
  await fill(ACT.post, 'wantQty', 9000);
  await fill(ACT.post, 'minutes', 30);
  const t0 = now();
  const posted = await submit(ACT.post);
  assert.equal(posted.result, 'ok', JSON.stringify(posted));
  v = await V();
  const mine = v.offers.find((/** @type {any} */ o) => o.mine);
  assert.ok(mine, '挂单表里有自己的这张单');
  assert.deepEqual([mine.expiresAtMinute, mine.expiresIn, book(mine.id).expiresAtMinute], [t0 + 30, 30, t0 + 30], '到期 = 挂出那一刻 + 30 分钟');
  const expiresTok = colOf('expiresIn').token;
  await exactly(rowOf(mine.id), 1, '页面挂单表有这一行');
  await exactly(rowOf(mine.id).locator(`[data-code="${expiresTok}"] + [data-value="30"]`), 1, '这一行写着剩余 30 分钟');

  // ③ 续期：出续期卡，时长同样预填缺省时长；延 15 分钟，这一行写着剩余 45 分钟。
  const renewMinutes = formOf(ACT.renew).locator('input[data-code="minutes"]');
  await exactly(renewMinutes, 1, '自己摆着单即出续期卡');
  assert.equal(await renewMinutes.inputValue(), String(DEFAULT_MINUTES));
  await fill(ACT.renew, 'minutes', 15);
  const renewed = await submit(ACT.renew);
  assert.equal(renewed.result, 'ok', JSON.stringify(renewed));
  assert.equal(book(mine.id).expiresAtMinute, t0 + 45, '续期：在原到期时刻上延 15 分钟');
  await exactly(rowOf(mine.id).locator(`[data-code="${expiresTok}"] + [data-value="45"]`), 1, '这一行写着剩余 45 分钟');
  await exactly(rowOf(mine.id).locator(`[data-code="${expiresTok}"] + [data-value="30"]`), 0, '旧的剩余分钟不再画');

  // 前提（引擎那头）：两个居民与化身同处；一个交出燕麦要钱，一个交出钱要燕麦——两张单交出的货计量不同。
  /** @type {readonly string[]} */
  let got = [];
  ok(runTransaction(g.engine, g.state, (tx) => { got = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, zoneOf(avatar)), tx); }));
  const here = zoneOf(avatar);
  const [seller, buyer] = got.filter((x) => zoneOf(x) !== null && g.state.activities?.[x]?.due === undefined);
  assert.ok(seller && buyer, '前提：这一带有两个物化出来、有位置、手上没在忙的居民');
  for (const who of [seller, buyer]) {
    if (zoneOf(who) !== here) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: here }] }));
    assert.equal(zoneOf(who), here, '前提：居民与化身同处');
    grant(who, COIN, 40);
    grant(who, OATS, 4000);
    grant(who, 'res_salt', saltCushion(g, who));
  }
  const rule = (/** @type {Record<string, unknown>} */ args) => { /** @type {any} */ let out = null; ok(runTransaction(g.engine, g.state, (tx) => { out = postOffer(g.engine, g.state, args, tx); })); return out; };
  const sellerOats = acct(seller, OATS);
  const sells = rule({ from: sellerOats, qty: 500, wantTo: acct(seller, COIN), wantQty: 2, expiresAtMinute: standsUntil(g) });
  const buys = rule({ from: acct(buyer, COIN), qty: 3, wantTo: acct(buyer, OATS), wantQty: 400, expiresAtMinute: standsUntil(g) });

  // ④ 还价求量的单位随所选的单换：选交出燕麦的那张，求量旁是燕麦的单位词；换成交出钱的那张，立刻换成钱的单位词。
  await load();
  v = await V();
  const [oatsUnit, coinUnit] = [unitOf(v, OATS, 5), unitOf(v, COIN, 5)];
  assert.notEqual(oatsUnit, coinUnit, '前提：两种货的计量单位词不同');
  const hint = formOf(ACT.counter).locator('label[data-code="wantQty"] .amount [data-code]');
  await choose(ACT.counter, 'offer', sells.id);
  await fill(ACT.counter, 'wantQty', 5);
  await exactly(hint, 1, '求量旁有单位词');
  assert.equal(await hint.getAttribute('data-code'), oatsUnit, '选交出燕麦的单：求量按燕麦的计量');
  await choose(ACT.counter, 'offer', buys.id);
  await exactly(hint, 1, '换了单：求量旁仍有单位词');
  assert.equal(await hint.getAttribute('data-code'), coinUnit, '换成交出钱的单：求量立刻按钱的计量');
  await choose(ACT.counter, 'offer', sells.id);
  assert.equal(await hint.getAttribute('data-code'), oatsUnit, '换回来：又是燕麦的计量');

  // ⑤ 拒因分清谁那一头。摊主货不够：他手上的燕麦只剩 100（单上要交 500）。
  lose(sellerOats, OATS, accountsOf(g.engine, g.state, seller).find((a) => a.account === sellerOats).balance - 100);
  // 自己钱不够：摊主另摆一张 1 件燕麦要价比化身全部的钱多 1 枚。
  const coin = sumOf(avatar, COIN);
  const dear = rule({ from: acct(buyer, OATS), qty: 1, wantTo: acct(buyer, COIN), wantQty: coin + 1, expiresAtMinute: standsUntil(g) });
  await load();
  const makerCol = colOf('makerCannot');
  const selfCol = colOf('cannot');
  await exactly(rowOf(sells.id), 1, '摊主那张单还在表里');
  await exactly(rowOf(sells.id).locator(`.refusal > [data-code="${makerCol.token}"]`), 1, '写明是摊主此刻交不出');
  await exactly(rowOf(sells.id).locator('.refusal [data-code="why_maker_not_enough"]'), 1, '原因：摊主货不够');
  await exactly(rowOf(sells.id).locator(`.refusal [data-code="${LAYOUT.facts.have}"] + [data-value="100"]`), 1, '带实有 100');
  await exactly(rowOf(sells.id).locator(`.refusal [data-code="${LAYOUT.facts.want}"] + [data-value="500"]`), 1, '带所需 500');
  await exactly(rowOf(sells.id).locator(`.refusal > [data-code="${selfCol.token}"]`), 0, '不是化身这一头的原因');
  await exactly(rowOf(dear.id).locator(`.refusal > [data-code="${selfCol.token}"]`), 1, '写明是你此刻应不了');
  await exactly(rowOf(dear.id).locator('.refusal [data-code="why_not_enough"]'), 1, '原因：自己数量不够');
  await exactly(rowOf(dear.id).locator(`.refusal > [data-code="${makerCol.token}"]`), 0, '不是摊主那一头的原因');
  // 自己这张单交不出（钱没了）：称呼换成「你这张单」，原因仍是挂单方那一套。
  const purse = acct(avatar, COIN);
  lose(purse, COIN, accountsOf(g.engine, g.state, avatar).find((a) => a.account === purse).balance);
  await load();
  await exactly(rowOf(mine.id).locator(`.refusal > [data-code="${makerCol.tokenWhen.token}"]`), 1, '自己的单：写明是你这张单此刻交不出');
  await exactly(rowOf(mine.id).locator(`.refusal > [data-code="${makerCol.token}"]`), 0, '自己的单不说「摊主」');
  await exactly(rowOf(mine.id).locator('.refusal [data-code="why_maker_not_enough"]'), 1, '原因：单上挂出的货不够数');
  grant(avatar, COIN, 5);

  // ⑥ 走路离场自动收摊：摆着单动身走开，启程那一刻单子撤掉，页面上这一行没了。
  await load();
  await exactly(rowOf(mine.id), 1, '前提：动身前自己的单还在表里');
  const start = now();
  const walked = await submit(ACT.walk);
  assert.equal(walked.result, 'ok', JSON.stringify(walked));
  assert.ok(walked.advancedMinutes > 0 && zoneOf(avatar) !== here, '前提：真的走了一段、离开了原地');
  assert.deepEqual([book(mine.id).status, book(mine.id).closedAtMinute], ['cancelled', start], '启程那一刻（不是走到时）撤掉');
  await exactly(rowOf(mine.id), 0, '页面挂单表里这一行没了');
  assert.equal((await V()).offers.some((/** @type {any} */ o) => o.id === mine.id), false);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);

  assert.deepEqual((await page.locator('body').textContent() ?? '').match(CODE) ?? [], [], '页面文字里不应有代号');
  await exactly(page.locator('.untranslated'), 0, '不应有未译的节点');
  for (const tok of [expiresTok, makerCol.token, makerCol.tokenWhen.token, selfCol.token, 'why_maker_not_enough', 'why_not_enough']) assert.equal(typeof LABELS[tok]?.label, 'string', `语言包有 ${tok}`);
  assert.deepEqual(errors, []);
});
