// PLAY1 稳定线（李白 12-02 全甲）端到端：真宿主（express + init，零 mock）只走线上新协议（actionId + targets + stateSeq），
// 跑一局基础生存循环：选来历 → 看状态 → 等待 → 取水 → 喝 → 走开 → 吃家里存放的东西被拒（带事实）→ 走回 → 吃 → 休息 → 过期画面被拒 → 存读档复演 saveDigest 一致。
// 另一条用真浏览器看极简操作台：快捷按钮由 layout 的菜单组驱动、按 actionId 提交；画面过期时亮提示、世界不变，再点即成。
// 动作一律按 view 回复的结构与世界数据挑选，不写死动作代号、地名、物品名；期望值由前后两次 view 推出。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startHost, view, menu, saveAt, loadAt, exportAt, unpack } from '../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const REPO = new URL('../../', import.meta.url);
const json = (/** @type {string} */ rel) => JSON.parse(readFileSync(new URL(rel, REPO), 'utf8'));
const LABELS = json('world/i18n/labels.zh.json');
const LAYOUT = json('client/layout.json');
const VOCAB = json('world/ontology/dimensions/_vocab.json').families;
/** @type {Record<string, any>} 动作目录（world/actions/*.json 合并） */
const ROWS = Object.assign({}, ...readdirSync(new URL('world/actions/', REPO)).filter((f) => f.endsWith('.json')).map((f) => json(`world/actions/${f}`)));
/** 需要表（词表里带 needDim 的那一族）各行所挂的状态：self.needs 应恰列这些（不点名哪一项）。 */
const NEED_STATUSES = Object.values(VOCAB).flatMap((fam) => Object.values(fam.entries ?? {})).filter((e) => typeof e?.needDim === 'string').map((e) => e.status).sort();
const WAIT_MS = 120000;

/** @param {any[]} xs */
const WELL = 'bld_well_bs';
const resourcesOf = (xs) => xs.map((a) => `${a.resource}:${a.purpose}:${a.balance}`).sort();
/** code 槽各取第一个候选的 id。 @param {any} entry */
const firstTargets = (entry) => Object.fromEntries(Object.entries(entry.slots).map(([k, c]) => [k, /** @type {string[]} */ (c)[0]]));

test('PLAY1 稳定线端到端：基础生存循环全程走 actionId + targets + stateSeq，拒收带事实，存读档复演 saveDigest 一致', async (t) => {
  const root = testTempRoot('play1-loop-');
  const { base, close } = await startHost({ saveRoot: root });
  t.after(async () => { await close(); removeTempRoot(root); });
  const V = async () => {
    const r = (await view(base)).json;
    assert.equal(r.result, 'ok');
    return r;
  };
  /** 按 actionId 提交（带此刻 view 的 stateSeq）。 @param {any} v @param {any} entry @param {Record<string, string>} targets @param {Record<string, number>} numbers */
  const A = async (v, entry, targets = {}, numbers = {}) => (await menu(base, { payload: 'act', actionId: entry.actionId, stateSeq: v.stateSeq, targets, numbers })).json;
  /** 拒收事实：reason 是语言包里有名字的代号，数值都是有限数。 @param {any} r */
  const factsReadable = (r) => {
    assert.equal(r.result, 'rejected', JSON.stringify(r));
    assert.equal(typeof r.facts?.reason, 'string', `拒收应带 reason 事实：${JSON.stringify(r)}`);
    assert.equal(typeof LABELS[r.facts.reason]?.label, 'string', `${r.facts.reason} 应有显示名`);
    for (const [k, x] of Object.entries(r.facts)) if (k !== 'reason') assert.ok(Number.isFinite(x), `${k} 应是数`);
    assert.equal(typeof LABELS[r.code]?.hint, 'string', `${r.code} 应有说明`);
  };

  // 1 开局：没有化身时只有建档动作；每条菜单都带 actionId 与菜单组（组取自动作行）；两次 view 之间世界不动，stateSeq 与 actionId 都不变。
  let v = await V();
  assert.equal(v.self, null);
  assert.ok(Number.isInteger(v.stateSeq));
  const again = await V();
  assert.equal(again.stateSeq, v.stateSeq);
  assert.deepEqual(again.menu.map((/** @type {any} */ m) => m.actionId), v.menu.map((/** @type {any} */ m) => m.actionId));
  const opening = v.menu[0];
  assert.equal(opening.group, ROWS[opening.act].menu.group);
  const opened = await A(v, opening, firstTargets(opening));
  assert.equal(opened.result, 'ok', JSON.stringify(opened));
  assert.equal(opened.stateSeq, v.stateSeq + 1, '一笔动作进日志一条请求，序号加一');

  // 2 看状态：随身与存放恰把账户分成两份；存放的东西在落脚处（此刻所在）；需要读数恰是需要表各行，严重度在 0–1。
  v = await V();
  assert.equal(v.stateSeq, opened.stateSeq);
  for (const m of v.menu) assert.equal(m.group, ROWS[m.act].menu.group, `${m.act} 的菜单组应取自动作行`);
  assert.equal(new Set(v.menu.map((/** @type {any} */ m) => m.actionId)).size, v.menu.length, 'actionId 在一页菜单里唯一');
  // 化身另记恰 1 枚长生元核：在账户里，不是实物，不算随身也不算存放。
  assert.deepEqual(v.self.accounts.filter((/** @type {any} */ x) => x.resource === 'res_ln').map((/** @type {any} */ x) => x.balance), ['1']);
  assert.deepEqual(resourcesOf([...v.self.carried, ...v.self.stored]), resourcesOf(v.self.accounts.filter((/** @type {any} */ x) => x.resource !== 'res_ln')));
  assert.ok(v.self.stored.length > 0, '出身应在落脚处放着东西');
  for (const s of v.self.stored) assert.equal(s.place, v.here.place, '开局存放的东西在落脚处');
  assert.deepEqual(v.self.needs.map((/** @type {any} */ n) => n.status).sort(), NEED_STATUSES);
  for (const n of v.self.needs) assert.ok(n.severity >= 0 && n.severity <= 1, `${n.need} 严重度应在 0–1`);
  const home = v.here.place;
  const stored = v.self.stored[0].resource;

  // 3 等待（只有数值槽的那条）：时钟恰推进所填分钟，需要读数至少一项变大。
  const waitOf = (/** @type {any} */ vv) => vv.menu.find((/** @type {any} */ m) => Object.keys(m.slots).length === 0 && Object.keys(m.numbers).length === 1);
  const needSum = (/** @type {any} */ vv) => vv.self.needs.reduce((/** @type {number} */ s, /** @type {any} */ n) => s + n.severity, 0);
  const minutes = 360;
  const waited = await A(v, waitOf(v), {}, { [Object.keys(waitOf(v).numbers)[0]]: minutes });
  assert.equal(waited.advancedMinutes, minutes);
  const before = v;
  v = await V();
  assert.equal(v.now.minute, before.now.minute + minutes);
  assert.ok(needSum(v) > needSum(before), '过了几个钟头，身体的需要应变大');

  // 4 取水：取用必须到场（李白 12-11 收口三裁定 a）。人还在落脚处时，眼前看得到脚下这片地的柴、土还剩多少（脚下所属的存量单元，站在屋里就够得着；李白 12-12 裁定），
  //   看不到远处的水井；先走到井边（移动那条），到了眼前才多出井水的余量、取用卡才列出这口井。
  const walkOf = (/** @type {any} */ vv) => vv.menu.find((/** @type {any} */ m) => Object.keys(m.slots).length === 1 && Object.keys(m.numbers).length === 0);
  const underfoot = v.scene.sources;
  assert.ok(underfoot.length > 0, '人还在落脚处：眼前有脚下这片地的柴、土余量');
  for (const s of underfoot) {
    assert.ok(s.place !== WELL && s.place !== home && v.here.chain.includes(s.place), `取用点是脚下所属的那片地，不是远处的井：${s.place}`);
    assert.ok(BigInt(s.qty) > 0n, `余量看得见：${s.stock} ${s.qty}`);
  }
  assert.equal((await A(v, walkOf(v), { [Object.keys(walkOf(v).slots)[0]]: WELL })).result, 'ok');
  v = await V();
  assert.equal(v.here.place, WELL);
  assert.ok(v.scene.sources.some((/** @type {any} */ s) => s.place === WELL && BigInt(s.qty) > 0n), '到了井边：眼前多出井水的余量');
  assert.deepEqual(v.scene.sources.filter((/** @type {any} */ s) => s.place !== WELL).map((/** @type {any} */ s) => [s.place, s.stock, s.product]), underfoot.map((/** @type {any} */ s) => [s.place, s.stock, s.product]), '井就在这片地上：脚下的柴、土照旧看得见');
  //   取用卡：code 槽最多的那条（取用点 × 存量 × 方法）；取用点逐个试，够不着的被拒并说明为什么，够得着的取到，随身多了东西。
  const take = [...v.menu].sort((a, b) => Object.keys(b.slots).length - Object.keys(a.slots).length)[0];
  const [pointSlot] = Object.keys(take.slots).filter((k) => take.slots[k].length > 1);
  const carriedBefore = v.self.carried;
  let drew = null;
  for (const p of take.slots[pointSlot]) {
    v = await V();
    const r = await A(v, take, { ...firstTargets(take), stock: 'mat_water', method: 'hmethod_draw_liquid', [pointSlot]: p }, { [Object.keys(take.numbers)[0]]: 10 });
    if (r.result === 'ok') { drew = r; break; }
    factsReadable(r);
  }
  assert.ok(drew !== null, '同一聚落里应有够得着的取用点');
  v = await V();
  const got = v.self.carried.find((/** @type {any} */ a) => !carriedBefore.some((/** @type {any} */ b) => b.resource === a.resource));
  assert.ok(got, '取到的东西应在随身表里');

  // 5 喝：候选里有刚取到的东西、且不在取用那一组的那条（吃喝组）；喝一份后至少一项需要变小。
  const ingest = v.menu.find((/** @type {any} */ m) => m.group !== take.group && Object.values(m.slots).some((c) => /** @type {string[]} */ (c).includes(got.resource)));
  assert.ok(ingest, '取到的东西应能吃喝');
  const [goodsSlot] = Object.keys(ingest.slots);
  const [qtySlot] = Object.keys(ingest.numbers);
  const thirsty = v;
  const drank = await A(v, ingest, { [goodsSlot]: got.resource }, { [qtySlot]: 250 });
  assert.equal(drank.result, 'ok', JSON.stringify(drank));
  v = await V();
  assert.ok(v.self.needs.some((/** @type {any} */ n) => n.severity < thirsty.self.needs.find((/** @type {any} */ o) => o.need === n.need).severity), '喝了之后至少一项需要应变小');

  // 6 走开：只有一个 code 槽、没有数值槽的那条（移动）；到了即此刻所在换成目的地。
  const walk = v.menu.find((/** @type {any} */ m) => Object.keys(m.slots).length === 1 && Object.keys(m.numbers).length === 0);
  const [placeSlot] = Object.keys(walk.slots);
  const away = walk.slots[placeSlot].find((/** @type {string} */ p) => p !== home);
  assert.equal((await A(v, walk, { [placeSlot]: away })).result, 'ok');
  v = await V();
  assert.equal(v.here.place, away);

  // 7 吃家里存放的东西：人不在那里。收口四（李白 12-13 批）：家里的货伸手拿不到，不在吃喝候选里（原先是列着、点了才被摄入写者以「不在同一处」拒）；
  //   线上只能按候选提交，照旧按它的 id 提交，服务端答「这一项此刻不在候选之列」（E-ACT-SLOT、why_target_gone）；被拒也进日志（序号加一），世界时刻不变。
  //   摄入写者对「不在同一处」的原拒因由 tests/kernel/consol4-affordance.test.mjs 用例 3 直交写者核。
  const refusedAt = v;
  assert.equal((v.menu.find((/** @type {any} */ m) => m.actionId === ingest.actionId)?.slots[goodsSlot] ?? []).includes(stored), false, '人不在家：家里存放的不在吃喝候选里');
  const refused = await A(v, ingest, { [goodsSlot]: stored }, { [qtySlot]: 1 });
  factsReadable(refused);
  assert.equal(refused.code, 'E-ACT-SLOT');
  assert.equal(refused.facts.reason, 'why_target_gone');
  assert.equal(refused.stateSeq, refusedAt.stateSeq + 1);
  v = await V();
  assert.deepEqual(v.now, refusedAt.now);

  // 8 走回落脚处再吃：成。
  assert.equal((await A(v, walk, { [placeSlot]: home })).result, 'ok');
  v = await V();
  assert.equal(v.here.place, home);
  const ate = await A(v, ingest, { [goodsSlot]: stored }, { [qtySlot]: 1 });
  assert.equal(ate.result, 'ok', JSON.stringify(ate));

  // 9 休息（没有槽的那条）：睡得着就推进时间；不困即被拒并说明。
  v = await V();
  const rest = v.menu.find((/** @type {any} */ m) => Object.keys(m.slots).length === 0 && Object.keys(m.numbers).length === 0);
  const slept = await A(v, rest);
  if (slept.result === 'ok') assert.ok(slept.advancedMinutes > 0);
  else factsReadable(slept);

  // 10 过期画面：拿旧 view 的 stateSeq 提交即 E-ACT-STALE，回包带此刻序号；整笔不执行、不进日志。
  v = await V();
  const inputs=async()=>{
    assert.equal((await saveAt(base,0)).json.result,'ok');
    const pack=unpack((await exportAt(base,0)).buf);
    return JSON.parse(pack.shards[pack.manifest.shardDigests.state]).inputs;
  };
  const entries = await inputs();
  const staleReply = await A({ ...v, stateSeq: v.stateSeq - 1 }, waitOf(v), {}, { [Object.keys(waitOf(v).numbers)[0]]: 5 });
  assert.deepEqual(staleReply, { result: 'rejected', code: 'E-ACT-STALE', stateSeq: v.stateSeq });
  assert.deepEqual(await inputs(), entries, '过期拒单不进日志');
  assert.deepEqual((await V()).now, v.now);

  // 11 存档 → 再走几步 → 读档 → 立刻再存：两份 saveDigest 逐字节相同；读档后的 view（此刻、身上、序号）与存档时相同。
  const atSave = await V();
  assert.equal((await saveAt(base, 1)).json.result, 'ok');
  const d1 = unpack((await exportAt(base, 1)).buf).manifest.shardDigests.state;
  assert.equal((await A(atSave, waitOf(atSave), {}, { [Object.keys(waitOf(atSave).numbers)[0]]: 7 })).result, 'ok');
  assert.equal((await loadAt(base, 1)).json.result, 'ok');
  assert.equal((await saveAt(base, 2)).json.result, 'ok');
  assert.equal(unpack((await exportAt(base, 2)).buf).manifest.shardDigests.state, d1);
  const loaded = await V();
  assert.deepEqual({ now: loaded.now, self: loaded.self, here: loaded.here, stateSeq: loaded.stateSeq }, { now: atSave.now, self: atSave.self, here: atSave.here, stateSeq: atSave.stateSeq });
  // 读档后接着玩：旧页面的序号仍对得上（同一份日志），按 actionId 提交照样成。
  assert.equal((await A(atSave, waitOf(atSave), {}, { [Object.keys(waitOf(atSave).numbers)[0]]: 3 })).advancedMinutes, 3);
});

test('PLAY1 操作台：快捷按钮由菜单组驱动、按 actionId 提交；身上分随身与存放；画面过期亮提示且不执行，再点即成', async (t) => {
  const root = testTempRoot('play1-quick-');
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
  const post = async (/** @type {unknown} */ body) => (await fetch(menuUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const V = () => post({ payload: 'ui', command: 'view' });

  browser = await chromium.launch({ channel: process.env.IF_BROWSER_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(WAIT_MS);
  /** @type {string[]} */
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(r.url()));
  const quickDef = LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'quick');
  const quick = page.locator(`[data-code="${quickDef.block}"] button`);
  const logRows = page.locator(`[data-code="${LAYOUT.blocks.find((/** @type {any} */ b) => b.kind === 'log').block}"] li`);
  const press = async (/** @type {string} */ actionId) => {
    const n = await logRows.count();
    const replied = page.waitForResponse((r) => r.url() === menuUrl && r.request().postDataJSON().payload === 'act');
    await page.locator(`[data-code="${quickDef.block}"] button[data-action="${actionId}"]`).click();
    const res = await replied;
    await logRows.nth(n).waitFor();
    await page.waitForFunction(() => document.body.dataset.state !== 'waiting');
    return { body: res.request().postDataJSON(), reply: await res.json() };
  };

  await page.goto(ready);
  await page.locator('form').first().waitFor();
  let v = await V();
  // 开局：建档组不在快捷组里，快捷栏为空。
  assert.equal(await quick.count(), v.menu.filter((/** @type {any} */ m) => quickDef.groups.includes(m.group)).length);
  await page.locator('form').first().locator('button[type="submit"]').click();
  await page.locator(`[data-code="${quickDef.block}"] button`).first().waitFor();

  // 快捷按钮恰是快捷组里的菜单条目，按菜单次序；名字取语言包。
  v = await V();
  const want = v.menu.filter((/** @type {any} */ m) => quickDef.groups.includes(m.group));
  assert.ok(want.length > 0);
  assert.deepEqual(await quick.evaluateAll((bs) => bs.map((b) => /** @type {HTMLElement} */ (b).dataset.action)), want.map((/** @type {any} */ m) => m.actionId));
  assert.deepEqual(await quick.allTextContents(), want.map((/** @type {any} */ m) => LABELS[m.act].label));
  // 菜单按组分块：每块的组与块内卡片的组一致。
  for (const m of v.menu) assert.equal(await page.locator(`fieldset[data-code="${m.group}"] form[data-action="${m.actionId}"]`).count(), 1, m.act);
  // 身上：存放表每行带地点名，随身表行数等于随身账户数。
  const selfDef = LAYOUT.blocks.find((/** @type {any} */ b) => b.tables?.some((/** @type {any} */ x) => x.path === 'self.stored'));
  const storedDef = selfDef.tables.find((/** @type {any} */ x) => x.path === 'self.stored');
  const carriedDef = selfDef.tables.find((/** @type {any} */ x) => x.path === 'self.carried');
  assert.equal(await page.locator(`ul[data-code="${carriedDef.token}"] > li`).count(), v.self.carried.length);
  for (const s of v.self.stored) assert.equal(await page.locator(`ul[data-code="${storedDef.token}"] li[data-code="${s.resource}"] [data-code="${s.place}"]`).count(), 1);

  // 快捷等待：上行带 actionId、stateSeq（此刻的）与卡片里填的数；时钟恰推进那么多。
  const wait = want.find((/** @type {any} */ m) => Object.keys(m.slots).length === 0 && Object.keys(m.numbers).length === 1);
  const numName = Object.keys(wait.numbers)[0];
  await page.locator(`form[data-action="${wait.actionId}"] input[data-code="${numName}"]`).fill('20');
  const ok = await press(wait.actionId);
  assert.equal(ok.body.actionId, wait.actionId);
  assert.equal(ok.body.stateSeq, v.stateSeq);
  assert.equal(ok.reply.advancedMinutes, 20);
  assert.equal((await V()).now.minute, v.now.minute + 20);

  // 别处推进了世界（另一个页面也在玩）：这一页再点即被拒为过期，页头亮「画面可能已过期」，世界不动；重画后再点即成。
  v = await V();
  assert.equal((await post({ payload: 'act', actionId: wait.actionId, stateSeq: v.stateSeq, numbers: { [numName]: 5 } })).result, 'ok');
  const moved = await V();
  const stale = await press(wait.actionId);
  assert.equal(stale.reply.code, 'E-ACT-STALE');
  assert.equal(stale.reply.stateSeq, moved.stateSeq);
  assert.equal(await page.evaluate(() => document.body.dataset.state), 'stale');
  assert.equal(await page.locator('header .notice').textContent(), LABELS[LAYOUT.notices.stale].label);
  assert.deepEqual((await V()).now, moved.now, '过期拒单世界不动');
  const retry = await press(wait.actionId);
  assert.equal(retry.reply.result, 'ok');
  assert.equal((await V()).now.minute, moved.now.minute + 20);
  assert.equal(await page.locator('.untranslated').count(), 0);
  assert.deepEqual(errors, []);
});
