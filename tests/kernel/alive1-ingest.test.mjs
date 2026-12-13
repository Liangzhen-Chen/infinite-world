// ALIVE-1 PR-B1 通用摄入 ingest：真实引擎、真实入口，不 mock。吃的东西用正式动作取得（取水），或用账本入口 post 造出前提（守恒照核）：走开局来源。正式数据没有任何食物的开局入账窗口（发粮属下一张卡），要食物的几条只在内存副本里给燕麦加一行同形窗口，不改仓库数据。
// 期望值按数据与规则手算：供给 = 质量 × 每千克供给 × 利用比例；亏空每次减 供给 ÷ 储备；耗时 = ⌈质量 ÷ 物态速率⌉。
import { readFileSync } from 'node:fs';
import { pantryResources, stapleResource } from '../support/newcomer-reserve.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { bodyView } from '../../server-plugin/rules/body/body.mjs';
import { severityOf, statusView, addStatus } from '../../server-plugin/rules/status/status.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { awake, can } from '../../server-plugin/rules/body/action-capacity.mjs';
import { express } from '../support/express.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const WELL = 'bld_well_bs';
const THIRST = 'status_thirsty';
const ACCOUNT_OTHER = 'npc_bs_townhead';

/** 内存副本：给燕麦一行同形的开局入账窗口（照抄锅的那行）。 */
const withOats = (raw) => { const b = raw.tableDocs.economyLedger.rows.find((r) => r.key === 'budget').value; b.res_oats = structuredClone(b.res_cooking_pot); };

async function boot(tag, mutate) {
  const g = mutate === undefined ? await init(express.Router(), { saveRoot: root(tag) }) : bootRaw(mutate, root(tag));
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  const lodge = a.slots.lodge.findIndex((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok);
  assert.ok(lodge >= 0, '有一个落脚处被接受');
  return { g, who: Object.keys(g.state.created).find((id) => g.state.created[id].kind === 'person') };
}
const menuOf = (g, act) => g.menu(null).affordances.find((x) => x.act === act);
/** 打水必须到场（李白 12-11 收口三裁定 a）：人不在井边（菜单没列这口井）就先用真实的步行原语走过去（花真实的步行分钟），再经菜单取水。 */
const draw = (g, minutes) => {
  const who = g.menu(null).self.subject;
  if (!g.menu(null).here.chain.includes(WELL)) {
    const walked = g.submitProposal({ effects: [{ op: 'walk', actor: who, place: WELL }] });
    assert.equal(walked.ok, true, JSON.stringify(walked));
  }
  // 收口四（李白 12-13 批）：取水此刻做不成（容器满了）时不在可执行菜单里；同一件事直接交取用写者，照原样被拒。
  const m = menuOf(g, 'act_take_stock');
  if (m === undefined || !m.slots.stock.includes('mat_water')) return g.submitProposal({ effects: [{ op: 'take', actor: who, place: WELL, stock: 'mat_water', method: 'hmethod_draw_liquid', effortMinutes: minutes }] });
  return g.act({ act: 'act_take_stock', targets: { point: WELL, stock: 'mat_water', method: 'hmethod_draw_liquid' }, numbers: { minutes } });
};
/** 取水此刻不在可执行菜单里，「此刻做不了」里写明没有容器装（收口四）。 */
const waterBlocked = (g) => !(menuOf(g, 'act_take_stock')?.slots.stock.includes('mat_water') ?? false) && g.menu(null).unavailable.some((u) => u.act === 'act_take_stock' && u.facts.reason === 'why_no_container');
const eat = (g, resource, qty) => g.act({ act: 'act_ingest', slots: { goods: menuOf(g, 'act_ingest').slots.goods.indexOf(resource) }, numbers: { qty } });
const acct = (g, who, resource) => accountsOf(g.engine, g.state, who).find((a) => a.resource === resource && a.balance > 0);
const propose = (g, who, account, qty, more = {}) => g.submitProposal({ effects: [{ op: 'ingest', actor: who, account, qty, ...more }] });
/** 胃容量（升）：按数据与主体性别取（化身是成年人）。 */
const capacityOf = (g, who) => Object(ruleValue(g.engine.docData, 'body', 'stomach')).capacityL[dim(g.engine, g.state, 'person', who, 'sex').value];
/** 某物态从满胃到排空要等的分钟数（排空曲线末点）。 */
const emptyAfter = (g, matter) => Object(ruleValue(g.engine.docData, 'body', 'stomach')).emptying[matter].at(-1)[0];
/** 空腹时一次最多吃喝几件（升数 ÷ 每件体积，向下取整）。 */
const mostAtOnce = (g, who, litersEach) => Math.floor(capacityOf(g, who) / litersEach + 1e-9);
const kgOf = (item) => JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/item.json', import.meta.url), 'utf8')).rows[item].massKg;
const WATER_KG = kgOf('item_water');
const OATS_KG = kgOf('item_oats');
const WATER_L = WATER_KG; // 水密度 1 kg/L
const OATS_L = OATS_KG / 1.3; // 燕麦密度 1.3 kg/L
const snap = (g) => JSON.stringify({ s: g.state, c: clockMinute(g.engine, g.state) });
const sunk = (g, resource) => Number(Object(Object(Object(g.state.ledgerTotals)[resource]).sink_consume).cumulative || 0);
/** 造前提：以开局来源给某人一批货（账本唯一入口，守恒照核）。 */
function grant(g, who, resource, qty, spot) {
  let account;
  const r = runTransaction(g.engine, g.state, (tx) => {
    account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
    if (spot !== undefined) post(g.engine, g.state, { legs: [{ account, delta: -qty }, { account, delta: qty, lot: { splitFrom: account.slice(account.lastIndexOf('/') + 1), spot } }], reason: 'verb_stow' }, tx);
  });
  assert.equal(r.ok, true, JSON.stringify(r.code));
  return account;
}

test('1. 喝水走菜单：账户扣、去处记、口渴按手算下降、耗时按液体速率进一、守恒零违例', async () => {
  const { g, who } = await boot('ing-drink-');
  assert.deepEqual(menuOf(g, 'act_ingest').slots.goods, [stapleResource(), ...pantryResources(), 'res_ration'].sort(), '开局能吃喝的只有住处那批主食与盐、随身干粮；锅罐、铜钱、衣物都不算');
  assert.equal(draw(g, 5).ok, true);
  // 收口四（李白 12-13 批）：人在井边，吃喝候选只有随身的（干粮与刚打的水）；放在住处的主食与盐伸手拿不到，不列。
  assert.deepEqual(menuOf(g, 'act_ingest').slots.goods, ['res_ration', 'res_water']);
  assert.equal(g.advance(1440).ok, true);
  const before = severityOf(g.engine, g.state, who, THIRST);
  const had = acct(g, who, 'res_water').balance;
  const t = clockMinute(g.engine, g.state);
  const pace = Object(ruleValue(g.engine.docData, 'body', 'intake')).paceKgPerMinute;
  const n = 1000;
  const drunk = sunk(g, 'res_water');
  const mark = g.logBook.entries.length;
  const kg = n * WATER_KG;
  assert.equal(eat(g, 'res_water', n).ok, true);
  assert.equal(clockMinute(g.engine, g.state) - t, Math.ceil(kg / pace.matter_liquid));
  assert.equal(acct(g, who, 'res_water').balance, had - n);
  // 居民同时也在喝水（ALIVE-1，李白 12-01 批 T2）：本人记入去处的恰是这几件；全世界去处的增量恰等于这段日志里所有人记入的合计。
  const drained = g.logBook.entries.slice(mark).flatMap((e) => (Array.isArray(e.payload?.legs) ? e.payload.legs.filter((l) => l.sink === 'sink_consume' && l.resource === 'res_water').map((l) => ({ by: e.payload.refs.holder, qty: l.qty })) : []));
  const piecesOf = (list) => list.reduce((s, x) => s + Number(x.qty), 0);
  assert.equal(piecesOf(drained.filter((x) => x.by === who)), n, '本人去处恰多这几件');
  assert.equal(sunk(g, 'res_water') - drunk, piecesOf(drained), '全世界去处的增量恰等于各人合计');
  // 供给 = 1 kg × 1 L/kg × 人对水的利用比例 0.97；储备 = 体重 × 0.2（升）。式子的截断误差不超过 10⁻⁴ 量级。
  // 落账前先结算上一整拍以来新缺的水：before 是上一整拍的数，所以要扣掉这一段（分钟 ÷ 1440 × 日需水量）。
  const tick = Number(ruleValue(g.engine.docData, 'health', 'tickMinutes'));
  const end = clockMinute(g.engine, g.state);
  assert.equal(Math.floor(t / tick), Math.floor(end / tick), '前提：喝水期间没有跨过整拍');
  const grown = ((end % tick) / 1440) * g.views.metabolismOf(who).water.base;
  assert.ok(grown > 0, '前提：离上一整拍有一段时间');
  const mass = bodyView(g.engine, g.state, who).massKg.value;
  const drop = Number(before - severityOf(g.engine, g.state, who, THIRST)) / 1e8;
  assert.ok(Math.abs(drop - (kg * 0.97 - grown) / (mass * 0.2)) < 1e-4, String(drop));
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('1b. 不重复算：两拍之间喝过水的人，到下一整拍只涨喝完以后那一段；再下一拍照旧涨满一整拍；没吃喝过的人不留结算时刻', async () => {
  const { g, who } = await boot('ing-anchor-');
  assert.equal(draw(g, 5).ok, true);
  assert.equal(g.advance(1440).ok, true);
  assert.equal(g.state.needSettled?.[who], undefined, '本人还没吃喝过，不留结算时刻（居民自己吃喝，各有各的）');
  const tick = Number(ruleValue(g.engine.docData, 'health', 'tickMinutes'));
  assert.equal(eat(g, 'res_water', 500).ok, true);
  const end = clockMinute(g.engine, g.state);
  assert.equal(g.state.needSettled[who], end);
  const s0 = severityOf(g.engine, g.state, who, THIRST);
  assert.ok(s0 > 0n, '前提：没喝到不渴');
  const reserve = bodyView(g.engine, g.state, who).massKg.value * 0.2;
  const perMinute = g.views.metabolismOf(who).water.base / 1440 / reserve;
  const left = tick - (end % tick);
  assert.ok(left > 0 && left < tick, '前提：喝完时在两拍之间');
  const grew = (from) => Number(severityOf(g.engine, g.state, who, THIRST) - from) / 1e8;
  assert.equal(g.advance(left).ok, true);
  assert.ok(Math.abs(grew(s0) - left * perMinute) < 1e-5, String(grew(s0)));
  assert.equal(g.state.needSettled?.[who], undefined);
  const s1 = severityOf(g.engine, g.state, who, THIRST);
  assert.equal(g.advance(tick).ok, true);
  assert.ok(Math.abs(grew(s1) - tick * perMinute) < 1e-5, String(grew(s1)));
});

test('2. 吃走同一个动作：燕麦补饱腹，多出的按转存规则补储备；一次吃多久只看质量和速率，不设时长上限', async () => {
  const { g, who } = await boot('ing-eat-', withOats);
  const account = grant(g, who, 'res_oats', 10000);
  assert.ok(menuOf(g, 'act_ingest').slots.goods.includes('res_oats'));
  assert.equal(g.advance(2880).ok, true);
  assert.equal(Number(severityOf(g.engine, g.state, who, 'status_hungry')), 1e8, '两天不吃，饱腹亏空已满');
  const starving = severityOf(g.engine, g.state, who, 'status_starving');
  assert.ok(starving > 0n);
  const pace = Object(ruleValue(g.engine.docData, 'body', 'intake')).paceKgPerMinute;
  // 胃装得下几件就分几顿吃：合计仍是 2000 件（2 千克），每顿的耗时各自按速率进一；两顿之间等胃排空。
  const most = mostAtOnce(g, who, OATS_L);
  const meals = (n) => { const out = []; for (let left = n; left > 0; left -= most) out.push(Math.min(most, left)); return out; };
  const gap = emptyAfter(g, 'matter_solid');
  const eatMeals = (n, go) => meals(n).reduce((sum, qty) => {
    const t = clockMinute(g.engine, g.state);
    const r = go(qty);
    assert.equal(r.ok, true, JSON.stringify(r));
    const took = clockMinute(g.engine, g.state) - t;
    assert.equal(took, Math.ceil((qty * OATS_KG) / pace.matter_solid));
    assert.equal(g.advance(gap).ok, true);
    return sum + took;
  }, 0);
  const first = meals(2000)[0];
  const t = clockMinute(g.engine, g.state);
  assert.equal(eat(g, 'res_oats', first).ok, true);
  assert.equal(clockMinute(g.engine, g.state) - t, Math.ceil((first * OATS_KG) / pace.matter_solid));
  assert.ok(!statusView(g.engine, g.state, who).some((s) => s.instance === 'status_hungry') || severityOf(g.engine, g.state, who, 'status_hungry') < 10000000n);
  assert.ok(severityOf(g.engine, g.state, who, 'status_starving') < starving, '饱腹补满后多出的补了体内储备');
  assert.equal(g.advance(gap).ok, true);
  if (first < 2000) eatMeals(2000 - first, (qty) => eat(g, 'res_oats', qty));
  // 再吃 5000 件（5 千克）：分几顿吃完，吃的时间合计超过原来写死的一次 60 分钟，时间如数推进。
  const long = meals(5000).reduce((sum, qty) => sum + Math.ceil((qty * OATS_KG) / pace.matter_solid), 0);
  assert.ok(long > 60);
  assert.equal(eatMeals(5000, (qty) => propose(g, who, account, qty)), long);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 一顿没有时长上限：内存副本里把吃固体的速率放慢，胃装得下的一顿就要一个多小时，照样吃得成。
  const slow = await boot('ing-slow-', (raw) => {
    withOats(raw);
    raw.tableDocs.body.rows.find((x) => x.key === 'intake').value.paceKgPerMinute.matter_solid = 0.02;
  });
  const slowOats = grant(slow.g, slow.who, 'res_oats', 2500);
  const slowQty = Math.min(2500, mostAtOnce(slow.g, slow.who, OATS_L)); // 原一顿 5 份 = 2.5 kg
  const slowMinutes = Math.ceil((slowQty * OATS_KG) / 0.02);
  assert.ok(slowMinutes > 60);
  const t2 = clockMinute(slow.g.engine, slow.g.state);
  const slowly = propose(slow.g, slow.who, slowOats, slowQty);
  assert.equal(slowly.ok, true, JSON.stringify([slowQty, slowly]));
  assert.equal(clockMinute(slow.g.engine, slow.g.state) - t2, slowMinutes);
  assert.deepEqual(conservationCheck(slow.g.engine, slow.g.state), []);
});

test('2b. 胃装不下就拒：空腹多一件也不行，恰好装满可以；满了一件也加不进，等排空后又能吃；水按水的排空快慢', async () => {
  const { g, who } = await boot('ing-cap-', withOats);
  const oats = grant(g, who, 'res_oats', 10000);
  const most = mostAtOnce(g, who, OATS_L);
  const refused = (account, n) => { const s = snap(g); const r = propose(g, who, account, n); assert.deepEqual([r.ok, r.code], [false, 'E-ACT-PRECONDITION']); assert.equal(snap(g), s, '拒绝时状态与时钟不变'); };
  refused(oats, most + 1);
  assert.equal(propose(g, who, oats, most).ok, true);
  refused(oats, most);
  const gap = emptyAfter(g, 'matter_solid');
  // 过一段（排空曲线第二个点）：胃里还剩那一份，能再装几件按手算；多一件拒，恰好这么多可以。
  const [mins, left] = Object(ruleValue(g.engine.docData, 'body', 'stomach')).emptying.matter_solid[1];
  assert.equal(g.advance(mins).ok, true);
  const fits = Math.floor((capacityOf(g, who) - most * OATS_L * left) / OATS_L + 1e-9);
  assert.ok(fits >= 1 && fits < most, '前提：装得下一些，但装不下一整顿');
  refused(oats, fits + 1);
  assert.equal(propose(g, who, oats, fits).ok, true);
  assert.equal(g.advance(gap).ok, true);
  assert.equal(propose(g, who, oats, most).ok, true, '排空后又能吃一整顿');
  assert.equal(g.advance(gap).ok, true);
  assert.equal(draw(g, 10).ok, true);
  const water = acct(g, who, 'res_water').account;
  const cups = mostAtOnce(g, who, WATER_L);
  refused(water, cups + 1);
  assert.equal(propose(g, who, water, cups).ok, true);
  refused(water, cups);
  assert.equal(g.advance(emptyAfter(g, 'matter_liquid')).ok, true);
  assert.equal(propose(g, who, water, cups).ok, true, '水排得快，不用等固体那么久');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('3. 直接提案与菜单走同一写者：同样的前提，结果逐字节相同', async () => {
  const run = async (tag, go) => {
    const { g, who } = await boot(tag);
    draw(g, 5);
    g.advance(1440);
    assert.equal(go(g, who).ok, true);
    return JSON.stringify(g.state);
  };
  const viaMenu = await run('ing-m-', (g) => eat(g, 'res_water', 750));
  const direct = await run('ing-d-', (g, who) => propose(g, who, acct(g, who, 'res_water').account, 750));
  assert.equal(direct, viaMenu);
});

test('4. 吃不到、吃不了都整笔拒：别人的账户、没开的账户、超过余额、没有供给的货、放在别处的货、坏件数、带 route', async () => {
  const { g, who } = await boot('ing-no-', withOats);
  const oats = grant(g, who, 'res_oats', 2500);
  const pot = grant(g, who, 'res_cooking_pot', 1);
  const theirs = grant(g, ACCOUNT_OTHER, 'res_oats', 5);
  const there = g.state.created[ACCOUNT_OTHER].props.pos;
  const away = grant(g, who, 'res_oats', 5, there);
  const s = snap(g);
  assert.ok(!menuOf(g, 'act_ingest').slots.goods.includes('res_cooking_pot'), '锅不在吃喝候选里');
  const code = (r) => { assert.equal(r.ok, false); assert.equal(snap(g), s, 'state 不变'); return r.code; };
  assert.equal(code(propose(g, who, theirs, 1)), 'E-ACT-PRECONDITION');
  assert.equal(code(propose(g, who, oats.replace(who, ACCOUNT_OTHER), 1)), 'E-ACT-PRECONDITION');
  // 收口二（吃喝按点名那一户连同够得着的同一份合计）：随身这批 2500 件之外，脚下落脚处自己那堆燕麦也算进来；比这个合计多 1 件才是「超过余额」。放在别处的那批够不着，不算。
  const within = accountsOf(g.engine, g.state, who).filter((a) => a.resource === 'res_oats' && a.account !== away).reduce((n, a) => n + a.balance, 0);
  assert.ok(within >= 2500, '前提：够得着的合计含随身这 2500 件');
  assert.equal(code(propose(g, who, oats, within + 1)), 'E-ACT-PRECONDITION');
  assert.equal(code(propose(g, who, pot, 1)), 'E-ACT-PRECONDITION');
  assert.equal(code(propose(g, who, away, 1)), 'E-ACT-PRECONDITION');
  assert.equal(code(propose(g, who, oats, 0)), 'E-EFF-PARAM');
  assert.equal(code(propose(g, who, oats, -1)), 'E-EFF-PARAM');
  assert.equal(code(propose(g, who, oats, 1, { route: 'verb_grant' })), 'E-EFF-PARAM');
  assert.equal(propose(g, who, oats, 1).ok, true, '同样的写法，自己随身的就吃得到');
});

test('5. 死了、睡着都吃不了：码是 E-ACT-CAPACITY，state 不变；睡着的人手还能用，拒绝来自清醒检查；醒着但手用不了，拒绝来自能力检查', async () => {
  // 世界数据还没有睡眠状态行：在内存副本里加一行，经生产的状态写者写上（同 PR-A 的清醒检查）。
  const asleep = 'status_test_sleep';
  const down = async (tag, status, mutate) => {
    const { g, who } = await boot(tag, (raw) => { withOats(raw); mutate?.(raw); });
    const oats = grant(g, who, 'res_oats', 5);
    assert.equal(runTransaction(g.engine, g.state, (tx) => addStatus(g.engine, g.state, who, status, status, tx, clockMinute(g.engine, g.state))).ok, true);
    const s = snap(g);
    assert.equal(propose(g, who, oats, 1).code, 'E-ACT-CAPACITY');
    assert.equal(snap(g), s);
    return can(g.engine, g.state, who, 'cap_manipulation').ok;
  };
  assert.equal(await down('ing-dead-', 'status_death'), false);
  assert.equal(await down('ing-sleep-', asleep, (raw) => { tableOfKind(raw, 'status').rows[asleep] = { family: 'sfam_sleep', basis: '测试副本' }; }), true);
  // 手用不了：内存副本里每个身体图贡献操作能力的部位改成 0。
  const { g, who } = await boot('ing-hands-', (raw) => {
    withOats(raw);
    for (const row of Object.values(tableOfKind(raw, 'body_plan').rows)) for (const p of row.parts) if (p.contributes.cap_manipulation !== undefined) p.contributes.cap_manipulation = 0;
  });
  const oats = grant(g, who, 'res_oats', 5);
  assert.equal(awake(g.engine, g.state, who).ok, true, '前提：醒着');
  const s = snap(g);
  assert.equal(propose(g, who, oats, 1).code, 'E-ACT-CAPACITY');
  assert.equal(snap(g), s);
});

test('6. 断水必死与主动喝水的对照：同样的开局，一滴不喝的人按手算的时刻死于口渴；自己打水喝的人在同一刻还活着', async () => {
  const dry = await boot('ing-dry-');
  const wet = await boot('ing-wet-');
  const gone = (x) => x.g.state.terminated?.[x.who];
  // 致死缺水量 = 体重 × 0.2（升）；每天缺的是日需水量，每个整拍结算一次，第几拍达到按数据手算（拍数本身不在整数边上，截断误差影响不了它）。
  const tick = Number(ruleValue(dry.g.engine.docData, 'health', 'tickMinutes'));
  const perTick = dry.g.views.metabolismOf(dry.who).water.base * (tick / 1440);
  const exact = (bodyView(dry.g.engine, dry.g.state, dry.who).massKg.value * 0.2) / perTick;
  assert.ok(Math.abs(exact - Math.round(exact)) > 0.001, '前提：拍数离整数边够远');
  const start = clockMinute(dry.g.engine, dry.g.state);
  const deathAt = (Math.floor(start / tick) + Math.ceil(exact)) * tick;
  assert.equal(dry.g.advance(deathAt - start - 1).ok, true);
  assert.equal(gone(dry), undefined, '早一分钟还活着');
  assert.equal(dry.g.advance(1).ok, true);
  assert.equal(gone(dry).cause, ruleValue(dry.g.engine.docData, 'health', 'statusDeathCause'));
  const end = dry.g.logBook.entries.find((e) => e.verb === 'verb_entity_terminated' && e.payload.id === dry.who);
  assert.equal(end.payload.source, THIRST);
  // 另一局从头起每天自己打水，喝到当天的需要。
  const need = Math.ceil(wet.g.views.metabolismOf(wet.who).water.base / (0.97 * WATER_KG));
  for (let now = start; now < deathAt; now = clockMinute(wet.g.engine, wet.g.state)) {
    const drew = draw(wet.g, 10);
    assert.equal(drew.ok, true, JSON.stringify(drew));
    // 一次喝不下一天的量：分几次喝够当天的需要，两次之间等胃里的水排空。
    let want = Math.min(need, acct(wet.g, wet.who, 'res_water').balance);
    while (want > 0) {
      const cups = Math.min(want, mostAtOnce(wet.g, wet.who, WATER_L));
      const drank = eat(wet.g, 'res_water', cups);
      assert.equal(drank.ok, true, JSON.stringify(drank));
      want -= cups;
      if (want > 0) assert.equal(wet.g.advance(emptyAfter(wet.g, 'matter_liquid')).ok, true);
    }
    const left = deathAt - clockMinute(wet.g.engine, wet.g.state);
    if (left > 0) assert.equal(wet.g.advance(Math.min(1440, left)).ok, true);
  }
  assert.equal(gone(wet), undefined, '喝水的人还活着');
  assert.deepEqual(conservationCheck(wet.g.engine, wet.g.state), []);
});

test('7. 容器满了就打不进：整笔拒、状态不变；喝掉 2 件腾出地方，恰好能装回 2 件', async () => {
  const { g, who } = await boot('ing-full-');
  for (let i = 0; i < 20 && draw(g, 60).ok; i += 1);
  const water = () => accountsOf(g.engine, g.state, who).filter((a) => a.resource === 'res_water').reduce((n, a) => n + a.balance, 0);
  const full = water();
  const s = snap(g);
  assert.ok(waterBlocked(g), JSON.stringify(g.menu(null).unavailable));
  assert.equal(draw(g, 60).code, 'E-ACT-PRECONDITION');
  assert.equal(snap(g), s);
  assert.equal(eat(g, 'res_water', 500).ok, true);
  assert.equal(water(), full - 500);
  assert.equal(draw(g, 60).ok, true);
  assert.equal(water(), full, '恰好装回喝掉的 500 件');
  assert.ok(waterBlocked(g), JSON.stringify(g.menu(null).unavailable));
  assert.equal(draw(g, 60).code, 'E-ACT-PRECONDITION');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
