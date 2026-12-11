// 当下可见投影（盲审 12-10 Q1-1b；总纲 G-08）：view 回包的 scene 只给本人此刻站着那一处的人、地上的实物、取用点余量。
// 真实宿主与真实开局，不 mock、不改数据。前提用生产入口造（move / stow 提案、账本取用、终止协议），期望值按造出来的前提手算。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { adjacentByRoad } from '../../server-plugin/rules/travel/routes.mjs';
import { terminate } from '../../server-plugin/rules/lifecycle/terminate.mjs';
import { startHost, view } from '../support/wire-host.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const WELL = 'bld_well_bs';
const WATER = { stockResource: 'res_mat_water', product: 'res_water' };

/** @type {import('playwright-core').Browser} */
let browser;
before(async () => { browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' }); });
after(async () => { await browser.close(); });

/** 开一局并选好来历。 @param {string} tag */
async function opened(tag) {
  const root = testTempRoot(tag);
  const h = await startHost({ saveRoot: root });
  const g = h.world;
  const a = g.menu(null).affordances.find((/** @type {any} */ x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((/** @type {any} */ _, /** @type {number} */ i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  const who = g.menu(null).self.subject;
  return { ...h, g, who, residents: Object.keys(g.state.minds).sort(), done: async () => { await h.close(); removeTempRoot(root); } };
}

const spot = (g, id) => placeOf(g.engine, g.state, id);
const move = (g, subject, to) => {
  const r = g.submitProposal({ effects: [{ op: 'move', subject, to }] });
  assert.equal(r.ok, true, JSON.stringify(r.code));
  assert.equal(spot(g, subject), to, `前提：${subject} 到了 ${to}`);
};
const scene = (g) => g.menu(null).scene;
const peopleIds = (s) => s.people.map((/** @type {any} */ p) => p.id);
const qtyOf = (rows, resource) => BigInt(rows.find((/** @type {any} */ r) => r.resource === resource)?.qty ?? 0);
const waterAt = (g) => ({ unit: String(dim(g.engine, g.state, 'place', WELL, 'accessStock').value), ...WATER });
/** 账本唯一取用入口从井里取 qty 件记到 holder 名下（不推时钟）。 */
const draw = (g, holder, qty) => {
  const r = runTransaction(g.engine, g.state, (tx) => postStockTake(g.engine, g.state, { ...waterAt(g), qty, holder, reason: 'verb_take' }, tx));
  assert.equal(r.ok, true, JSON.stringify(r.code));
};
/** 本人随身、数量为正、放得下的两样不同的东西（put 提案真的接受才算）。返回放下的账户与资源。 */
const putDown = (g, who, skip = []) => {
  for (const a of accountsOf(g.engine, g.state, who).filter((x) => x.balance > 0 && !skip.includes(x.resource))) {
    const r = g.submitProposal({ effects: [{ op: 'stow', actor: who, account: a.account, qty: 1, direction: 'stowdir_put' }] });
    if (r.ok === true) return a.resource;
  }
  throw new Error('前提：本人随身应有放得下的东西');
};
/** 本聚落驻地大路直通的邻近聚落驻地。 */
const neighbourSeat = (g, from) => {
  const org = governorOf(g.engine, g.state, from).org;
  const seats = adjacentByRoad(g.engine, String(dim(g.engine, g.state, 'org', org, 'seat').value));
  assert.ok(seats.length > 0, '前提：有大路直通的邻镇');
  return String(seats[0]);
};

test('a) 见底归零：井里只剩两件、一件、取空，眼前余量逐次如实；连看两次一致，不出负数不留旧值', async () => {
  const h = await opened('scene-empty-');
  try {
    const { g, who, residents } = h;
    move(g, who, WELL);
    const have = stockTakeAvailable(g.engine, g.state, waterAt(g));
    assert.ok(have > 2, '前提：开局井是满的');
    draw(g, residents[0], have - 2);
    const expected = (qty) => [{ stock: 'mat_water', product: 'res_water', qty }];
    assert.deepEqual(scene(g).sources, expected('2'));
    draw(g, residents[0], 1);
    assert.deepEqual(scene(g).sources, expected('1'));
    draw(g, residents[0], 1);
    assert.deepEqual(scene(g).sources, expected('0'));
    assert.deepEqual(scene(g), scene(g), '连续刷新一致');
  } finally { await h.done(); }
});

test('b) 走到邻镇：看见邻镇眼前的人和物，原处的人和物立刻消失', async () => {
  const h = await opened('scene-travel-');
  try {
    const { g, who, residents: [a, b] } = h;
    const home = spot(g, who);
    const away = neighbourSeat(g, home);
    move(g, a, home);
    const before = scene(g);
    const left = putDown(g, who);
    assert.ok(peopleIds(scene(g)).includes(a));
    assert.equal(qtyOf(scene(g).goods, left), qtyOf(before.goods, left) + 1n);
    move(g, who, away);
    move(g, a, home);
    move(g, b, away);
    const there = scene(g);
    assert.ok(peopleIds(there).includes(b), '邻镇眼前的人');
    assert.equal(peopleIds(there).includes(a), false, '原处的人不再出现');
    const brought = putDown(g, who, [left]);
    const now = scene(g);
    assert.equal(qtyOf(now.goods, brought), qtyOf(there.goods, brought) + 1n, '邻镇地上的东西');
    assert.equal(qtyOf(now.goods, left), qtyOf(there.goods, left), '原处放下的东西没跟过来');
    assert.deepEqual(now.sources, [], '这一处没有取用点');
  } finally { await h.done(); }
});

test('c) 中途变化：人走开、回来、死去，东西放下又拿起，下一次看立即反映；人按 id 升序、不含本人', async () => {
  const h = await opened('scene-change-');
  try {
    const { g, who, residents: [a, b] } = h;
    const home = spot(g, who);
    const away = neighbourSeat(g, home);
    move(g, a, home);
    move(g, b, home);
    const ids = peopleIds(scene(g));
    assert.ok(ids.includes(a) && ids.includes(b));
    assert.equal(ids.includes(who), false);
    assert.deepEqual(ids, [...ids].sort());
    move(g, a, away);
    assert.equal(peopleIds(scene(g)).includes(a), false, '走开即不见');
    move(g, a, home);
    assert.ok(peopleIds(scene(g)).includes(a), '回来即看见');
    assert.equal(runTransaction(g.engine, g.state, (tx) => terminate(g.state, b, 'verb_death_event', null, tx)).ok, true);
    assert.equal(peopleIds(scene(g)).includes(b), false, '已终止的不算在场的人');

    const base = scene(g).goods;
    const dropped = putDown(g, who);
    assert.equal(qtyOf(scene(g).goods, dropped), qtyOf(base, dropped) + 1n);
    const lying = accountsOf(g.engine, g.state, who).filter((x) => x.resource === dropped && x.balance > 0);
    assert.ok(lying.some((x) => g.submitProposal({ effects: [{ op: 'stow', actor: who, account: x.account, qty: 1, direction: 'stowdir_pick' }] }).ok === true), '前提：拿得回来');
    assert.equal(qtyOf(scene(g).goods, dropped), qtyOf(base, dropped), '拿走即减');
  } finally { await h.done(); }
});

test('d) 连续操作：连着取用、连着刷新，每次都与账上一致，不串', async () => {
  const h = await opened('scene-repeat-');
  try {
    const { g, who, residents } = h;
    move(g, who, WELL);
    let left = stockTakeAvailable(g.engine, g.state, waterAt(g));
    for (const qty of [1, 2, 1]) {
      draw(g, residents[0], qty);
      left -= qty;
      const first = scene(g);
      assert.equal(first.sources[0].qty, String(left));
      assert.deepEqual(scene(g), first);
    }
    // 玩家自己经菜单取水（真实入口，推时钟）：看到的仍是账上此刻的数。
    const take = g.menu(null).affordances.find((/** @type {any} */ x) => x.act === 'act_take_stock');
    const slots = { point: take.slots.point.indexOf(WELL), stock: take.slots.stock.indexOf('mat_water'), method: 0 };
    const r = g.act({ act: take.act, slots, numbers: { minutes: 1 } });
    assert.equal(r.ok, true, JSON.stringify(r.code));
    const now = stockTakeAvailable(g.engine, g.state, waterAt(g));
    assert.ok(now < left, '前提：真的取走了');
    assert.equal(scene(g).sources[0].qty, String(now));
  } finally { await h.done(); }
});

test('e) 线上回包：别处的人、别处的余量一律不出现', async () => {
  const h = await opened('scene-leak-');
  try {
    const { g, who, base, residents } = h;
    const near = residents[0];
    move(g, near, spot(g, who));
    const far = residents.filter((id) => spot(g, id) !== spot(g, who));
    assert.ok(far.length > 0 && spot(g, who) !== WELL, '前提：有人在别处，本人不在井边');
    const reply = (await view(base)).json;
    assert.equal(reply.result, 'ok', JSON.stringify(reply));
    assert.ok(peopleIds(reply.scene).includes(near));
    const text = JSON.stringify(reply);
    for (const id of far) assert.equal(text.includes(`"${id}"`), false, `${id} 在别处`);
    assert.deepEqual(reply.scene.sources, [], '井在别处：它的余量不下发');
  } finally { await h.done(); }
});

test('网页“眼前”一栏：真实回包画出来全是显示名（不露代号），余量按计量带单位', async () => {
  const h = await opened('scene-client-');
  try {
    const { g, who, base, residents } = h;
    move(g, who, WELL);
    move(g, residents[0], WELL);
    const reply = (await view(base)).json;
    const source = (/** @type {string} */ path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    const layout = JSON.parse(source('client/layout.json'));
    const origin = 'http://client.test/';
    const page = await browser.newPage();
    await page.route(`${origin}**`, (route) => {
      const name = route.request().url().slice(origin.length);
      if (name === '') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body></body>' });
      return name.endsWith('.mjs') ? route.fulfill({ contentType: 'text/javascript', body: source(`client/${name}`) }) : route.fulfill({ status: 404 });
    });
    await page.goto(origin);
    const files = { 'layout.json': layout, [layout.i18n.locales]: JSON.parse(source(`world/${layout.i18n.locales}`)), [layout.i18n.labels.zh]: JSON.parse(source(`world/${layout.i18n.labels.zh}`)) };
    await page.evaluate(async ({ data, view: v }) => {
      const net = {
        getJson: async (/** @type {string} */ path) => data[path],
        post: async () => ({ wireBody: null, bytes: JSON.stringify(v) }),
        decode: (/** @type {string} */ text) => text,
      };
      const dom = { root: () => document.body, el: (/** @type {string} */ tag) => document.createElement(tag), setTitle: () => {} };
      const url = '/app.mjs';
      await (await import(url)).mount({ net, dom, files: {} });
    }, { data: files, view: reply });
    const block = page.locator('#uitok_blk_scene');
    assert.equal(await block.locator('.untranslated').count(), 0);
    assert.ok(await block.locator(`[data-code="${residents[0]}"]`).count() > 0, '同处的人按名字列出');
    assert.ok(await block.locator('[data-code="uitok_unit_l"], [data-code="uitok_unit_ml"]').count() > 0, '水的余量带体积单位');
    await page.close();
  } finally { await h.done(); }
});
