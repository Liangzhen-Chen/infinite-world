// 收口一界面闭环端到端：真宿主（express + init，零 mock）加真浏览器，玩家只在网页上点选。
// 前提由引擎的真实入口造（同 play1-trade-web 的做法）：居民的活动经 startActivity 开始（居民拿主意走的同一入口），料堆经账本唯一取用入口减少，亏空经状态写者定到致死线前。
// 三件事：
//   ① 少取——玩家在网页上取一堆散料，取到一半被同处的居民先取走大半：页面先说用时，再画出「实际」与「原本要」的显示名与数。
//   ①′ 取满——没人来抢，要多少取到多少：回包照样带着这两个数（相等），页面只说用时，不画这组对比（李白 12-13 裁定：只在实际比原本要的少时提示）。
//   ①″ 做工做满——回包带着实做、做坏、原本要三个数；页面不画「做了 / 原本要」这组对比，「做坏（批）」只在真做坏了才画（是 0 不画）。
//      这一条用与内核用例相同的灶房与配方（做工要工具与料，凑不出不写名字的情景）；料经账本给。
//   ② 打断——玩家在网页上动身走路，路上跨过亏空的整拍渴死：页面显示做不了的提示、原因的显示名、已过分钟与原定分钟，时间停在死的那一分钟。
//   ③ 过线后喝水——两拍之间口渴已越过致死线、人还没结死，玩家在网页上点就着水源喝：开工那一刻结算判死，水一件不少，时间不走，页面当场说出原因（李白 12-13 补充裁定）。
// 地点、存量、取法都从世界数据与当时的菜单读，不写死；页面不露代号、没有未译节点、控制台零报错。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startHost, view } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';
import { bodyView } from '../../server-plugin/rules/body/body.mjs';
import { openAccount, post, postStockTake, stockTakeAvailable, stockTakeRule, takePairOfMaterial } from '../../server-plugin/rules/economy/ledger.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { drawnAt, gatherHere, heapAvailable } from '../../server-plugin/rules/place/resource-field.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { addStatus, setSeverity, severityOf } from '../../server-plugin/rules/status/status.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';

const REPO = new URL('../../', import.meta.url);
const json = (/** @type {string} */ rel) => JSON.parse(readFileSync(new URL(rel, REPO), 'utf8'));
const LAYOUT = json('client/layout.json');
const LABELS = json('world/i18n/labels.zh.json');
const CLIENT = json('world/display/client-route.json');
const WAIT_MS = 120000;
const CODE = /[A-Za-z0-9]+_[A-Za-z0-9_]+|\bE-[A-Z]/g;

// 口渴的亏空行（同 tests/kernel/alive1-perf 的手算前提：按日需水量把它定到致死线前）。
const THIRST = 'status_thirsty';

const ok = (/** @type {any} */ r) => assert.equal(r.ok, true, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));

/**
 * 起宿主、选来历（真实的开局动作）、开浏览器。load() 按此刻的世界重新打开页面（引擎那头造完前提之后调，画面才不是过期的）；
 * submit(act) 点那张卡的提交钮，等回复与重画，返回回包。
 * @param {{after: (fn: () => Promise<void>) => void}} t @param {string} tag
 */
async function opened(t, tag) {
  const root = testTempRoot(tag);
  const { base, world: g, close } = await startHost({ saveRoot: root });
  /** @type {import('playwright-core').Browser | null} */
  let browser = null;
  t.after(async () => { if (browser) await browser.close(); await close(); removeTempRoot(root); });
  const pick = g.menu(null).affordances.find((/** @type {any} */ x) => Object.hasOwn(x.slots, 'lodge'));
  assert.ok(pick.slots.lodge.some((/** @type {unknown} */ _, /** @type {number} */ i) => g.act({ act: pick.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  const who = String(g.menu(null).self.subject);
  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(WAIT_MS);
  /** @type {string[]} */
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(r.url()));
  const menuUrl = `${base}/menu`;
  const logBlock = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'log').block;
  const formOf = (/** @type {string} */ act) => page.locator(`form[data-code="${act}"]`);
  const load = async () => {
    await page.goto(`${base}/${CLIENT.mount}/`);
    await page.locator('form').first().waitFor();
  };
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
  const V = async () => { const r = (await view(base)).json; assert.equal(r.result, 'ok'); return r; };
  /** 页面收尾：不露代号、没有未译节点、控制台零报错。 */
  const clean = async () => {
    assert.deepEqual((await page.locator('body').textContent() ?? '').match(CODE) ?? [], [], '页面文字里不应有代号');
    assert.equal(await page.locator('.untranslated').count(), 0, '不应有未译的节点');
    assert.deepEqual(errors, []);
  };
  return { g, who, page, formOf, load, submit, V, clean, feedback: page.locator('.feedback') };
}

/** 反馈区里某个事实的那一格：显示名节点的文字，与紧跟着的数。 @param {import('playwright-core').Locator} feedback @param {string} key layout.facts 的键 */
async function factShown(feedback, key) {
  const token = LAYOUT.facts[key];
  assert.equal(typeof LABELS[token]?.label, 'string', `${key} 应有显示名`);
  // 先当场数节点：调用方都在 submit() 之后读（回包、新日志行、页面退出等待态都已到），该画的这时已画完；没画出来就在这里红，不让下面的读取去等满浏览器的超时。
  const labelNode = feedback.locator(`[data-code="${token}"]`);
  assert.equal(await labelNode.count(), 1, `反馈区应画出 ${key}（${token}）`);
  const valueNode = feedback.locator(`span:has(> [data-code="${token}"]) > [data-value]`);
  assert.equal(await valueNode.count(), 1, `反馈区 ${key}（${token}）应带数值`);
  return {
    label: await labelNode.textContent(),
    value: await valueNode.getAttribute('data-value'),
    want: LABELS[token].label,
  };
}

test('少取：网页上取一堆散料，取到一半被同处的居民先取走大半——页面先说用时，再画出实际与原本要的显示名与数', async (t) => {
  const h = await opened(t, 'c1-web-short-');
  const { g, who, page } = h;
  const { engine } = g;
  const here = String(placeOf(engine, g.state, who));
  // 眼前一堆不用容器的散料（此处投影给的取用点里按世界数据挑），够多。
  const heap = g.menu(null).scene.sources
    .map((/** @type {any} */ s) => ({ place: String(s.place), stock: String(s.stock), d: drawnAt(engine, g.state, s.place).find((x) => x.stock === s.stock) }))
    .find((/** @type {any} */ x) => x.d !== undefined && x.d.matter.needsContainer === false && heapAvailable(engine, g.state, x.place, x.d) > 6n);
  assert.ok(heap !== undefined, '前提：眼前有一堆散着的东西');
  const { place, stock, d } = heap;
  // 两位闲着的居民：一位请到玩家这一处来一起取，一位只管收下多出来的料。
  const idle = Object.keys(g.state.minds).sort().filter((r) => g.state.activities?.[r] === undefined && awake(engine, g.state, r).ok);
  const [other, keeper] = idle;
  assert.ok(keeper !== undefined, '前提：有两位闲着的居民');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: other, to: here }] }));
  const first = gatherHere(engine, g.state, other, place, d, 5);
  assert.ok(first !== null && first.qty >= 1, '前提：那位居民背得动至少一件');
  // 把这堆减到只剩「居民要取的 + 1」件（账本唯一取用入口，记到另一位居民名下）：居民取完只剩 1 件。
  const keep = first.qty + 1;
  // 这堆料所在的存量单元：取用设施读它接着的那个单元（place 表 accessStock），脚下的地面就是单元本身。
  const access = dimOrNull(engine, g.state, 'place', place, 'accessStock')?.value;
  const pair = takePairOfMaterial(engine, stock);
  const whole = Number(heapAvailable(engine, g.state, place, d));
  const r = runTransaction(engine, g.state, (tx) => postStockTake(engine, g.state, { unit: typeof access === 'string' ? access : place, stockResource: pair.stockResource, product: pair.product, qty: whole - keep, holder: keeper, reason: stockTakeRule(engine).reason }, tx));
  ok(r);
  assert.equal(heapAvailable(engine, g.state, place, d), BigInt(keep));
  const mine = gatherHere(engine, g.state, who, place, d, keep);
  assert.ok(mine !== null && mine.qty >= 2, `前提：玩家背得动两件以上（${mine?.qty}）`);
  const theirs = gatherHere(engine, g.state, other, place, d, first.qty);
  assert.equal(theirs?.qty, first.qty, '前提：居民这一趟取的件数没变');
  ok(startActivity(engine, g.state, { effects: [theirs.effect] }, other));
  // 网页：玩家在同一堆上取，投入的分钟比那位居民长（居民先取完），也够取完自己背得动的。
  await h.load();
  const v = await h.V();
  const card = v.menu.find((/** @type {any} */ a) => Object.hasOwn(a.slots, 'point') && Object.hasOwn(a.slots, 'method'));
  assert.ok(card !== undefined, '菜单里有取用那张卡');
  const pickOption = (/** @type {string} */ slot, /** @type {string} */ id) => h.formOf(card.act).locator(`select[data-code="${slot}"]`).selectOption(String(card.slots[slot].indexOf(id)));
  await pickOption('point', place);
  await pickOption('stock', stock);
  await pickOption('method', String(mine.effect.method));
  const [numName] = Object.keys(card.numbers);
  const minutes = theirs.minutes + mine.minutes;
  assert.ok(minutes <= card.numbers[numName].max, '前提：投入的分钟不超过这张卡的上限');
  await h.formOf(card.act).locator('input').fill(String(minutes));
  const reply = await h.submit(card.act);
  assert.equal(reply.result, 'ok', JSON.stringify(reply));
  assert.deepEqual(reply.facts, { qty: 1, asked: mine.qty }, '居民先取走了，只剩一件：实得 1 件，原本要的是背得动的件数');
  // 页面：先说用时，再说实得与原本要。
  assert.equal(await h.feedback.getAttribute('data-result'), 'ok');
  assert.equal(await h.feedback.locator('[data-value]').first().getAttribute('data-value'), String(reply.advancedMinutes), '反馈区先显示用时');
  for (const key of ['qty', 'asked']) {
    const shown = await factShown(h.feedback, key);
    assert.equal(shown.label, shown.want, `${key} 的显示名画出来了`);
    assert.equal(shown.value, String(reply.facts[key]), `${key} 的数画出来了`);
  }
  assert.notEqual((await factShown(h.feedback, 'qty')).value, (await factShown(h.feedback, 'asked')).value, '少取：两个数不一样');
  await page.waitForFunction(() => document.body.dataset.state === '');
  await h.clean();
});

test('取满：网页上取一堆散料，没人来抢——回包里实际与原本要相等，页面只说用时，不画这组对比', async (t) => {
  const h = await opened(t, 'c1-web-full-');
  const { g, who, page } = h;
  const { engine } = g;
  const heap = g.menu(null).scene.sources
    .map((/** @type {any} */ s) => ({ place: String(s.place), stock: String(s.stock), d: drawnAt(engine, g.state, s.place).find((x) => x.stock === s.stock) }))
    .find((/** @type {any} */ x) => x.d !== undefined && x.d.matter.needsContainer === false && heapAvailable(engine, g.state, x.place, x.d) > 6n);
  assert.ok(heap !== undefined, '前提：眼前有一堆散着的东西');
  const { place, stock, d } = heap;
  const mine = gatherHere(engine, g.state, who, place, d, 2);
  assert.ok(mine !== null && mine.qty >= 1, `前提：玩家背得动至少一件（${mine?.qty}）`);
  await h.load();
  const v = await h.V();
  const card = v.menu.find((/** @type {any} */ a) => Object.hasOwn(a.slots, 'point') && Object.hasOwn(a.slots, 'method'));
  assert.ok(card !== undefined, '菜单里有取用那张卡');
  const pickOption = (/** @type {string} */ slot, /** @type {string} */ id) => h.formOf(card.act).locator(`select[data-code="${slot}"]`).selectOption(String(card.slots[slot].indexOf(id)));
  await pickOption('point', place);
  await pickOption('stock', stock);
  await pickOption('method', String(mine.effect.method));
  await h.formOf(card.act).locator('input').fill(String(mine.minutes));
  const reply = await h.submit(card.act);
  assert.equal(reply.result, 'ok', JSON.stringify(reply));
  assert.ok(reply.facts.qty >= 1 && reply.facts.qty === reply.facts.asked, `回包照样带着两个数，取满时相等（${JSON.stringify(reply.facts)}）`);
  // 页面：说了用时；实际与原本要这组对比不画。
  assert.equal(await h.feedback.getAttribute('data-result'), 'ok');
  assert.equal(await h.feedback.locator('[data-value]').first().getAttribute('data-value'), String(reply.advancedMinutes), '反馈区显示用时');
  for (const key of ['qty', 'asked']) assert.equal(await h.feedback.locator(`[data-code="${LAYOUT.facts[key]}"]`).count(), 0, `取满：页面不画 ${key}`);
  await page.waitForFunction(() => document.body.dataset.state === '');
  await h.clean();
});

test('做工做满：网页上做一批——回包带实做、做坏、原本要；页面只说用时，做坏的批数是 0 就不画、大于 0 才画', async (t) => {
  const h = await opened(t, 'c1-web-craft-');
  const { g, who, page } = h;
  const { engine } = g;
  // 与内核用例 3、9 同一处灶房、同一张配方、一批的料。
  const KITCHEN = 'bld_lq_kitchen';
  const RECIPE = 'recipe_pound_oat_meal';
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: KITCHEN }] }));
  ok(runTransaction(engine, g.state, (tx) => {
    const account = openAccount(engine, g.state, who, { kind: 'res_oats' }, 'purpose_general', tx);
    post(engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_oats', qty: 2000 }, { account, delta: 2000 }], reason: 'verb_grant' }, tx);
  }));
  await h.load();
  const v = await h.V();
  const card = v.menu.find((/** @type {any} */ a) => a.act === 'act_craft');
  assert.ok(card !== undefined && card.slots.recipe.includes(RECIPE), '菜单里有做工那张卡，候选里有这张配方');
  await h.formOf(card.act).locator('select[data-code="recipe"]').selectOption(String(card.slots.recipe.indexOf(RECIPE)));
  await h.formOf(card.act).locator('input[data-code="batches"]').fill('1');
  const reply = await h.submit(card.act);
  assert.equal(reply.result, 'ok', JSON.stringify(reply));
  assert.deepEqual([reply.facts.batches, reply.facts.asked], [1, 1], '回包照样带着实做与原本要（相等）');
  assert.ok(reply.facts.failed === 0 || reply.facts.failed === 1);
  assert.equal(await h.feedback.locator('[data-value]').first().getAttribute('data-value'), String(reply.advancedMinutes), '反馈区显示用时');
  for (const key of ['batches', 'asked']) assert.equal(await h.feedback.locator(`[data-code="${LAYOUT.facts[key]}"]`).count(), 0, `做满：页面不画 ${key}`);
  // 做坏的批数：这一批做没做坏由骰子定，页面照回包画——是 0 不画，大于 0 画出显示名与数。
  if (reply.facts.failed === 0) assert.equal(await h.feedback.locator(`[data-code="${LAYOUT.facts.failed}"]`).count(), 0, '没做坏：页面不画做坏的批数');
  else {
    const shown = await factShown(h.feedback, 'failed');
    assert.deepEqual([shown.label, shown.value], [shown.want, String(reply.facts.failed)], '做坏了：页面画出做坏的批数');
  }
  await page.waitForFunction(() => document.body.dataset.state === '');
  await h.clean();
});

test('打断：网页上动身走路，路上跨过整拍渴死——页面显示做不了的提示、原因、已过分钟与原定分钟，时间停在那一分钟', async (t) => {
  const h = await opened(t, 'c1-web-cut-');
  const { g, who, page } = h;
  const { engine } = g;
  const now = () => clockMinute(engine, g.state);
  const tick = Number(ruleValue(engine.docData, 'health', 'tickMinutes'));
  // 同 tests/kernel/consol1-activity-lifecycle 用例 1：走到下下个整拍前 25 分钟，按日需水量手算把口渴定到 10.5 分钟后到致死线；再等 23 分钟，离整拍还有 2 分钟。
  // 亏空只在整拍与本人吃喝睡时结算，所以此刻人还在，跨过整拍的那一分钟才死。
  ok(g.advance((Math.floor(now() / tick) + 2) * tick - 25 - now()));
  const thirst = THIRST;
  assert.ok(severityOf(engine, g.state, who, thirst) > 0n, '前提：身上有口渴');
  const perMinute = g.views.metabolismOf(who).water.base / (bodyView(engine, g.state, who).massKg.value * 0.2) / 1440;
  ok(runTransaction(engine, g.state, (tx) => setSeverity(engine, g.state, who, thirst, BigInt(Math.round((1 - perMinute * ((now() % tick) + 10.5)) * 1e8)), tx)));
  ok(g.advance(23));
  assert.equal(g.state.terminated?.[who], undefined, '前提：整拍之前人还在');
  // 同聚落里走得最久的一处。
  const org = governorOf(engine, g.state, String(placeOf(engine, g.state, who)))?.org;
  const minutesTo = (/** @type {string} */ p) => { try { return walkMinutes(engine, g.state, who, p); } catch { return 0; } };
  const v0 = await h.V();
  const walk = v0.menu.find((/** @type {any} */ a) => Object.keys(a.slots).length === 1 && Object.hasOwn(a.slots, 'place') && Object.keys(a.numbers).length === 0);
  assert.ok(walk !== undefined, '菜单里有走路那张卡');
  const far = walk.slots.place.filter((/** @type {string} */ p) => governorOf(engine, g.state, p)?.org === org).map((/** @type {string} */ p) => ({ place: p, planned: minutesTo(p) })).sort((/** @type {any} */ a, /** @type {any} */ b) => b.planned - a.planned)[0];
  assert.ok(far !== undefined && far.planned >= 3, `前提：同聚落里有一处要走 3 分钟以上（最远 ${far?.planned}）`);
  const start = now();
  await h.load();
  await h.formOf(walk.act).locator('select[data-code="place"]').selectOption(String(walk.slots.place.indexOf(far.place)));
  const reply = await h.submit(walk.act);
  assert.deepEqual([reply.result, reply.code], ['rejected', 'E-ACT-CAPACITY'], JSON.stringify(reply));
  // 原因是到了致死线的那条亏空（口渴）：判死之前先把手上的事按实收尾，说得出的原因就是它。
  assert.deepEqual(reply.facts, { cause: THIRST, elapsed: 2, planned: far.planned });
  assert.equal(now(), start + 2, '时间停在死的那一分钟');
  // 页面：做不了的提示、原因的显示名、已过分钟与原定分钟。
  assert.equal(await h.feedback.getAttribute('data-result'), 'rejected');
  assert.equal(await h.feedback.locator(`[data-code="${reply.code}"]`).textContent(), LABELS[reply.code].hint, '做不了的提示');
  assert.equal(await h.feedback.locator(`[data-code="${reply.facts.cause}"]`).textContent(), LABELS[reply.facts.cause].label, '原因的显示名');
  for (const key of ['elapsed', 'planned']) {
    const shown = await factShown(h.feedback, key);
    assert.equal(shown.label, shown.want, `${key} 的显示名画出来了`);
    assert.equal(shown.value, String(reply.facts[key]), `${key} 的数画出来了`);
  }
  await page.waitForFunction(() => document.body.dataset.state === '');
  await h.clean();
});

test('过线后喝水：两拍之间口渴已越过致死线、人还没结死，网页上点就着水源喝——开工那一刻结算判死，水一件不少，时间不走，页面当场说出原因', async (t) => {
  const h = await opened(t, 'c1-web-past-line-');
  const { g, who, page } = h;
  const { engine } = g;
  const now = () => clockMinute(engine, g.state);
  const tick = Number(ruleValue(engine.docData, 'health', 'tickMinutes'));
  /** 菜单里「就着水源喝」那张卡：槽有取用点与存量、数值只有件数（不带取法，与取用卡区分）。 */
  const sipCard = (/** @type {any} */ v) => v.menu.find((/** @type {any} */ a) => Object.hasOwn(a.slots, 'point') && Object.hasOwn(a.slots, 'stock') && !Object.hasOwn(a.slots, 'method'));
  // 用真实的步行原语走到一处取用点：走得到的取用设施里，头一处取得出要容器装的液体的（按世界数据挑，不写地名物名）；菜单上能不能就着它喝，到过线之后再核。
  const points = (g.menu(null).affordances.find((/** @type {any} */ a) => Object.hasOwn(a.slots, 'place') && Object.keys(a.slots).length === 1 && Object.keys(a.numbers).length === 0)?.slots.place ?? [])
    .filter((/** @type {string} */ p) => dimOrNull(engine, g.state, 'place', p, 'accessStock') !== null);
  let point = null;
  let stock = null;
  for (const p of points) {
    ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: p }] }));
    const liquid = drawnAt(engine, g.state, p).find((x) => x.matter.needsContainer === true);
    if (liquid !== undefined) { point = p; stock = liquid.stock; break; }
  }
  assert.ok(point !== null && stock !== null, '前提：走得到一处取得出液体的取用点');
  // 时间照常过到离整拍 100 分钟处（两拍之间）；按日需水量手算把口渴定到 1.5 分钟后过致死线（同用例 ②：亏空从上一个整拍起算），再等 3 分钟——已过线，还不到整拍，人还在。
  ok(g.advance((tick + 100 - (now() % tick)) % tick || tick));
  const perMinute = g.views.metabolismOf(who).water.base / (bodyView(engine, g.state, who).massKg.value * 0.2) / 1440;
  ok(runTransaction(engine, g.state, (tx) => {
    if (g.state.statuses?.[who]?.[THIRST] === undefined) addStatus(engine, g.state, who, THIRST, THIRST, tx, now());
    setSeverity(engine, g.state, who, THIRST, BigInt(Math.round((1 - perMinute * ((now() % tick) + 1.5)) * 1e8)), tx);
  }));
  ok(g.advance(3));
  assert.ok(now() % tick > 0, '前提：还在两拍之间');
  assert.equal(g.state.terminated?.[who], undefined, '前提：越过致死线的人还没结死（要到下一个整拍才判）');
  const thirst = needCourses(engine, g.state, who, now()).find((c) => c.row.status === THIRST);
  assert.ok(thirst !== undefined && thirst.row.lethal8 !== null && thirst.s >= thirst.row.lethal8, '前提：口渴推演已过致死线');
  await h.load();
  const v = await h.V();
  const card = sipCard(v);
  assert.ok(card !== undefined && card.slots.point.includes(point) && card.slots.stock.includes(stock), '菜单上能就着这处的水喝（亏空结算是开工那一刻的写入，菜单准入不做）');
  const pair = takePairOfMaterial(engine, stock);
  const source = { unit: String(dimOrNull(engine, g.state, 'place', point, 'accessStock')?.value), stockResource: pair.stockResource, product: pair.product };
  assert.ok(stockTakeAvailable(engine, g.state, source) > 0n, '前提：这处有水');
  const there = stockTakeAvailable(engine, g.state, source);
  const sunk = () => Number(Object(Object(Object(g.state.ledgerTotals)[pair.product]).sink_consume).cumulative || 0);
  const drunk = sunk();
  const start = now();
  await h.formOf(card.act).locator('select[data-code="point"]').selectOption(String(card.slots.point.indexOf(point)));
  await h.formOf(card.act).locator('select[data-code="stock"]').selectOption(String(card.slots.stock.indexOf(stock)));
  const [numName] = Object.keys(card.numbers);
  await h.formOf(card.act).locator(`input[data-code="${numName}"]`).fill('1');
  const reply = await h.submit(card.act);
  // 手算：喝 1 件水（1 克，0.3 千克每分钟）向上取整是 1 分钟（同内核用例 31）；一分钟也没喝。
  assert.deepEqual([reply.result, reply.code], ['rejected', 'E-ACT-CAPACITY'], JSON.stringify(reply));
  assert.deepEqual(reply.facts, { cause: THIRST, elapsed: 0, planned: 1 }, '回包说出原因：那条到了致死线的亏空');
  assert.notEqual(g.state.terminated?.[who], undefined, '开工那一刻结算到此刻、判死');
  assert.equal(now(), start, '时间不走');
  assert.equal(stockTakeAvailable(engine, g.state, source), there, '水源一件不少');
  assert.equal(sunk(), drunk, '一件也没记进吃喝消耗（死人喝一口不复活）');
  // 页面：做不了的提示与原因的显示名。
  assert.equal(await h.feedback.getAttribute('data-result'), 'rejected');
  assert.equal(await h.feedback.locator(`[data-code="${reply.code}"]`).textContent(), LABELS[reply.code].hint, '做不了的提示');
  assert.equal(await h.feedback.locator(`[data-code="${THIRST}"]`).textContent(), LABELS[THIRST].label, '原因的显示名');
  const planned = await factShown(h.feedback, 'planned');
  assert.deepEqual([planned.label, planned.value], [planned.want, '1'], '原定分钟画出来了');
  await page.waitForFunction(() => document.body.dataset.state === '');
  await h.clean();
});
