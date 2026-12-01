// ALIVE-1 PR-B1 通用摄入 ingest：真实引擎、真实入口，不 mock。吃的东西用正式动作取得（取水），或用账本入口 post 造出前提（守恒照核）：走开局来源。正式数据没有任何食物的开局入账窗口（发粮属下一张卡），要食物的几条只在内存副本里给燕麦加一行同形窗口，不改仓库数据。
// 期望值按数据与规则手算：供给 = 质量 × 每千克供给 × 利用比例；亏空每次减 供给 ÷ 储备；耗时 = ⌈质量 ÷ 物态速率⌉。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { accountsOf, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { bodyView } from '../../server-plugin/rules/body/body.mjs';
import { severityOf, statusView, addStatus } from '../../server-plugin/rules/status/status.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { awake, can } from '../../server-plugin/rules/body/action-capacity.mjs';
import { express } from '../support/express.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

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
const draw = (g, minutes) => g.act({ act: 'act_take_stock', slots: { point: menuOf(g, 'act_take_stock').slots.point.indexOf(WELL), stock: 0, method: 0 }, numbers: { minutes } });
const eat = (g, resource, qty) => g.act({ act: 'act_ingest', slots: { goods: menuOf(g, 'act_ingest').slots.goods.indexOf(resource) }, numbers: { qty } });
const acct = (g, who, resource) => accountsOf(g.engine, g.state, who).find((a) => a.resource === resource && a.balance > 0);
const propose = (g, who, account, qty, more = {}) => g.submitProposal({ effects: [{ op: 'ingest', actor: who, account, qty, ...more }] });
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
  assert.equal(menuOf(g, 'act_ingest'), undefined, '身上没有一样对 TA 有供给的东西，菜单就没有吃喝；锅罐、铜钱、衣物都不算');
  assert.equal(draw(g, 5).ok, true);
  assert.deepEqual(menuOf(g, 'act_ingest').slots.goods, ['res_water']);
  assert.equal(g.advance(1440).ok, true);
  const before = severityOf(g.engine, g.state, who, THIRST);
  const had = acct(g, who, 'res_water').balance;
  const t = clockMinute(g.engine, g.state);
  const pace = Object(ruleValue(g.engine.docData, 'body', 'intake')).paceKgPerMinute;
  const n = 4;
  const drunk = sunk(g, 'res_water');
  const kg = n * 0.25;
  assert.equal(eat(g, 'res_water', n).ok, true);
  assert.equal(clockMinute(g.engine, g.state) - t, Math.ceil(kg / pace.matter_liquid));
  assert.equal(acct(g, who, 'res_water').balance, had - n);
  assert.equal(sunk(g, 'res_water') - drunk, n, '去处恰多这几件');
  // 供给 = 1 kg × 1 L/kg × 人对水的利用比例 0.97；储备 = 体重 × 0.2（升）。式子的截断误差不超过 10⁻⁴ 量级。
  const mass = bodyView(g.engine, g.state, who).massKg.value;
  const drop = Number(before - severityOf(g.engine, g.state, who, THIRST)) / 1e8;
  assert.ok(Math.abs(drop - (kg * 0.97) / (mass * 0.2)) < 1e-4, String(drop));
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('2. 吃走同一个动作：燕麦补饱腹，多出的按转存规则补储备；一次吃多久只看质量和速率，不设时长上限', async () => {
  const { g, who } = await boot('ing-eat-', withOats);
  const account = grant(g, who, 'res_oats', 20);
  assert.ok(menuOf(g, 'act_ingest').slots.goods.includes('res_oats'));
  assert.equal(g.advance(2880).ok, true);
  assert.equal(Number(severityOf(g.engine, g.state, who, 'status_hungry')), 1e8, '两天不吃，饱腹亏空已满');
  const starving = severityOf(g.engine, g.state, who, 'status_starving');
  assert.ok(starving > 0n);
  const pace = Object(ruleValue(g.engine.docData, 'body', 'intake')).paceKgPerMinute;
  const t = clockMinute(g.engine, g.state);
  assert.equal(eat(g, 'res_oats', 4).ok, true);
  assert.equal(clockMinute(g.engine, g.state) - t, Math.ceil((4 * 0.5) / pace.matter_solid));
  assert.ok(!statusView(g.engine, g.state, who).some((s) => s.instance === 'status_hungry') || severityOf(g.engine, g.state, who, 'status_hungry') < 10000000n);
  assert.ok(severityOf(g.engine, g.state, who, 'status_starving') < starving, '饱腹补满后多出的补了体内储备');
  // 再吃 10 件（5 千克）：按速率要 72 分钟，比原来写死的一次 60 分钟长，照样吃得成，时间如数推进。
  const long = Math.ceil((10 * 0.5) / pace.matter_solid);
  assert.ok(long > 60);
  const t2 = clockMinute(g.engine, g.state);
  assert.equal(propose(g, who, account, 10).ok, true);
  assert.equal(clockMinute(g.engine, g.state) - t2, long);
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
  const viaMenu = await run('ing-m-', (g) => eat(g, 'res_water', 3));
  const direct = await run('ing-d-', (g, who) => propose(g, who, acct(g, who, 'res_water').account, 3));
  assert.equal(direct, viaMenu);
});

test('4. 吃不到、吃不了都整笔拒：别人的账户、没开的账户、超过余额、没有供给的货、放在别处的货、坏件数、带 route', async () => {
  const { g, who } = await boot('ing-no-', withOats);
  const oats = grant(g, who, 'res_oats', 5);
  const pot = grant(g, who, 'res_cooking_pot', 1);
  const theirs = grant(g, ACCOUNT_OTHER, 'res_oats', 5);
  const there = g.state.created[ACCOUNT_OTHER].props.pos;
  const away = grant(g, who, 'res_oats', 5, there);
  const s = snap(g);
  assert.ok(!menuOf(g, 'act_ingest').slots.goods.includes('res_cooking_pot'), '锅不在吃喝候选里');
  const code = (r) => { assert.equal(r.ok, false); assert.equal(snap(g), s, 'state 不变'); return r.code; };
  assert.equal(code(propose(g, who, theirs, 1)), 'E-ACT-PRECONDITION');
  assert.equal(code(propose(g, who, oats.replace(who, ACCOUNT_OTHER), 1)), 'E-ACT-PRECONDITION');
  assert.equal(code(propose(g, who, oats, 6)), 'E-ACT-PRECONDITION');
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
  const need = Math.ceil(wet.g.views.metabolismOf(wet.who).water.base / (0.97 * 0.25));
  for (let now = start; now < deathAt; now = clockMinute(wet.g.engine, wet.g.state)) {
    const drew = draw(wet.g, 10);
    assert.equal(drew.ok, true, JSON.stringify(drew));
    const drank = eat(wet.g, 'res_water', Math.min(need, acct(wet.g, wet.who, 'res_water').balance));
    assert.equal(drank.ok, true, JSON.stringify(drank));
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
  assert.equal(draw(g, 60).code, 'E-ACT-PRECONDITION');
  assert.equal(snap(g), s);
  assert.equal(eat(g, 'res_water', 2).ok, true);
  assert.equal(water(), full - 2);
  assert.equal(draw(g, 60).ok, true);
  assert.equal(water(), full, '恰好装回喝掉的 2 件');
  assert.equal(draw(g, 60).code, 'E-ACT-PRECONDITION');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
