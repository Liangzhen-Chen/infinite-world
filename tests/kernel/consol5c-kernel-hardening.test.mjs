// 内核加固 PR-C：① 推进中途有一步事务被拒——已走的时间照留，等着到期的那件活动按中途被打断同一口径就此收尾，不占住行动者（kernel/scheduler.mjs#advance、
// kernel/transaction.mjs#releaseActivity）；② 提案准入（kernel/transaction.mjs#admitProposal）把提交时那一笔事务试写一遍、无条件整笔撤回——
// 拦得下只在写入期才拒的提案，问完存档摘要、日志簿、请求编号、事件与内存索引原样，连对象的键序也不变。
// 推进里抛出没有登记码的错（规则写坏了的另一种样子，如 TypeError）同样收尾：错照样抛出，活动不留着（用例 9）。
// 试写撤回后，试写里被重建的缓存格不顶掉原来仍然有效的那一格（kernel/memo.mjs#endTrial；用例 10）：菜单对每个候选都试写一遍，下一个候选不必把同样的读数重算。
// 推进半途抛出没有登记码的错时，错带不走返回值：时间走了几分钟、活动收尾成什么样，内核另按 state 记一份收尾回执给接错的出口取（kernel/scheduler.mjs#takeHalt；用例 11、12）。
// 真实开局、真实入口，不 mock、不改世界数据。推进被拒是规则写坏了才会有的事，照常运转的世界里造不出来：这里用内核给规则层的逐步钩子登记口（engine.advanceHooks）
// 多挂一个钩子，到点做一笔内核必拒的真实写入（往不存在的实体上写属性），让那一步的事务被真实地拒掉；拒收码按同一笔坏写入单独做一遍取得，不写死。
// 期望按规则手算：每步不超过 rules.host.heartbeatStepMinutes，所以推进停在「到点之后的头一个步界」；被打断时已做完的整件 = ⌊要做的件数 × 已过分钟 ÷ 原定分钟⌋
// （总纲 2.5 clock.schedule：进行中的活动可随时打断、按实结算）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { dim, dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { nextRequestSeq, saveDigest } from '../../server-plugin/kernel/save.mjs';
import { advance, clockMinute, dueBy, firstDue, takeHalt } from '../../server-plugin/kernel/scheduler.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { admitProposal, collectOutcome, isBusy, runTransaction, startActivity, submitIntent, submitProposal } from '../../server-plugin/kernel/transaction.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { lotSpot, openAccount, post, takePairOfMaterial } from '../../server-plugin/rules/economy/ledger.mjs';
import { drawHere, drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { inPlace } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { sleepMinutes } from '../../server-plugin/rules/status/sleep.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { openWorld } from '../support/alive1-world.mjs';
import { express } from '../support/express.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
const open = (tag) => openWorld(root(tag));
/**
 * 开一局并选来历，开局后不看菜单（菜单投影对每个候选都问一次准入；要把头一次准入试写放在核对之内的用例用它）。
 * 返回 {g, who 化身, residents 会自己拿主意的居民（id 升序）}。
 */
async function openQuiet(tag) {
  const g = await init(express.Router(), { saveRoot: root(tag) });
  const origin = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(origin.slots.lodge.some((_, i) => g.act({ act: origin.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  const avatars = controlledEntities(g.engine, g.state);
  assert.equal(avatars.length, 1, '前提：恰有一个化身');
  return { g, who: avatars[0], residents: Object.keys(g.state.minds).sort() };
}

const KITCHEN = 'bld_lq_kitchen';
const OATS = 'res_oats';
const FLOUR = 'res_oat_flour';
const POUND = 'recipe_pound_oat_meal';
const PER_BATCH = 2000;
const ASLEEP = 'status_asleep';

const now = (g) => clockMinute(g.engine, g.state);
const text = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x));
const ok = (r) => assert.equal(r.ok, true, text(r));
const tx = (g, f) => runTransaction(g.engine, g.state, f);
const lots = (g, holder, resource) => accountsOf(g.engine, g.state, holder).filter((a) => a.resource === resource && a.balance > 0);
const sumOf = (g, holder, resource) => lots(g, holder, resource).reduce((n, a) => n + a.balance, 0);
const carried = (g, holder, resource) => lots(g, holder, resource).filter((a) => lotSpot(g.engine, g.state, a.account) === null);
const cellOf = (g, who) => dim(g.engine, g.state, 'person', who, 'pos').value;
const failures = (log, who) => log.filter((e) => e.kind === 'event' && e.ok === false && e.actor === who);
/** 按键名排序后的文本：比内容不比键序（读档回来的对象键序是规范序，与一路写出来的插入序不同；存档摘要同样按规范序算）。 */
const sorted = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));

/** 一笔内核必拒的真实写入：往不存在的实体上写属性（同 s1-1b-tx「runTransaction：抛错整笔撤回」的写法）。 */
const badWrite = (engine, state, t) => writePath(state, engine.P.created_props('nope_x', 'y'), 1, t);

/** 这笔坏写入单独做一遍，内核给的拒收码（推进里那一步被拒时报的就是它）。 */
function refusedCodeOf(g) {
  const r = tx(g, (t) => badWrite(g.engine, g.state, t));
  assert.equal(r.ok, false, '前提：往不存在的实体上写属性，内核必拒');
  return String(r.code);
}

/**
 * 同一个世界、同一份状态与日志簿，只在逐步钩子末尾多挂一个：时钟走到 gate.from 及以后，这一步里做那笔坏写入，这一步的事务于是整步被拒。
 * gate.from 拨回 Infinity 即世界照常推进。提交后推进用这份装配自己的 advance（与 rules/load/mount.mjs 注入 engine.advance 同一写法）。
 * fail 换成别的即到点做别的坏事（如直接抛一个没有登记码的错）；extra 是这份装配另要换掉的字段（如打断写者表）。
 */
function stalling(g, fail = badWrite, extra = {}) {
  const gate = { from: Infinity };
  const hook = (engine, state, t) => { if (clockMinute(engine, state) >= gate.from) fail(engine, state, t); };
  const e = { ...g.engine, ...extra, advanceHooks: [...g.engine.advanceHooks, hook] };
  e.advance = (st, book, m, watch, stop) => advance(e, st, book, m, watch, stop);
  return { e, gate };
}

/** 菜单里的等待（没有候选槽、只有一个数值槽的那一行；不写动作代号），intent(分钟) 给出意图。 */
function waitOf(g) {
  const wait = g.menu(null).affordances.find((a) => Object.keys(a.slots).length === 0 && Object.keys(a.numbers).length === 1);
  assert.ok(wait !== undefined, '前提：菜单里有等待');
  return { act: wait.act, intent: (minutes) => ({ act: wait.act, numbers: { [Object.keys(wait.numbers)[0]]: minutes } }) };
}

/**
 * 用真实的步行原语走到一处取用设施跟前：走得到的取用设施里，头一处随身容器装得下两件以上的（按世界数据挑，不写地名物名；同 consol1-activity-lifecycle）。
 * 返回 {point 取用点, d 取得出的那种存量, take 把容器装满的取用原语与件数}。
 */
function atDrawPoint(g, who) {
  const { engine } = g;
  const places = (g.menu(null).affordances.find((a) => a.act === 'act_walk')?.slots.place ?? []).filter((p) => dimOrNull(engine, g.state, 'place', p, 'accessStock') !== null);
  for (const point of places) {
    ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: point }] }));
    const hit = drawnAt(engine, g.state, point).map((d) => ({ d, take: drawHere(engine, g.state, who, point, d) })).find((x) => x.take !== null && x.take.qty >= 2);
    if (hit !== undefined) return { point, ...hit };
  }
  return assert.fail('前提：走得到一处取用设施，随身容器装得下两件以上');
}

/**
 * 站在取用点上、把同一个取用原语的工夫拉长到至少 4 个步长（原定分钟的整数倍）：做到一半时离到期还有两个步长以上，推进被拒的那个步界一定落在到期之前。
 * 返回 {point, d, take, product 取到手的那种货, effect 拉长后的原语, effort 原定分钟, stepMax 步长}。
 * 工夫拉长了，打算取的件数仍是 take.qty：件数取「那里有的、这些工夫取得出的、容器装得下的」三者里最少的，装满容器的工夫再加长也只装得下这么多。
 */
function longTake(g, who) {
  const { point, d, take } = atDrawPoint(g, who);
  const stepMax = Number(g.engine.host.heartbeatStepMinutes);
  const base = Number(take.effect.effortMinutes);
  assert.ok(Number.isInteger(base) && base >= 1 && Number.isInteger(stepMax) && stepMax >= 1, `前提：取用原语带整数分钟（${base}），步长是正整数（${stepMax}）`);
  const effort = base * Math.ceil((4 * stepMax) / base);
  return { point, d, take, product: takePairOfMaterial(g.engine, d.stock).product, effect: { ...take.effect, effortMinutes: effort }, effort, stepMax };
}

/** 经账本给一批燕麦（创世来源；同 consol1-activity-lifecycle）。 */
function giveOats(g, who, qty) {
  ok(tx(g, (t) => {
    const account = openAccount(g.engine, g.state, who, { kind: OATS }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: OATS, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  }));
}

/** 一位闲着的居民站到灶房里，随身只有 oats 件燕麦可做工（同 consol1-activity-lifecycle 的 miller）。 */
async function miller(tag, oats) {
  const { g, residents } = await open(tag);
  const who = residents.find((r) => g.state.activities?.[r] === undefined);
  assert.ok(who !== undefined, '前提：有闲着的居民');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: KITCHEN }] }));
  ok(tx(g, (t) => {
    for (const a of carried(g, who, OATS)) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: OATS, qty: a.balance }], reason: 'verb_take' }, t);
  }));
  giveOats(g, who, oats);
  return { g, who };
}

/** 到期队列直接按状态排出来的样子：按到期分钟升序、同刻按 id 升序（kernel/scheduler.mjs#dueBy 的次序）。 */
const dueFromState = (g) => Object.entries(g.state.activities ?? {}).filter(([, a]) => a.due !== undefined).sort((x, y) => x[1].due - y[1].due || (x[0] < y[0] ? -1 : 1)).map(([id]) => id);

/** 此刻的存档摘要、日志簿全文、下一个请求编号、状态全文，与内存里的到期队列（由状态推出、不进存档的索引）。 */
function snapshot(g) {
  const { engine, state, logBook } = g;
  return {
    digest: saveDigest(engine, state, logBook),
    log: text(logBook.entries),
    nextSeq: nextRequestSeq(logBook),
    state: sorted(state),
    raw: text(state),
    due: dueBy(engine, state, engine.P.activities_due, Infinity),
    first: firstDue(engine, state, engine.P.activities_due),
  };
}

/** 与 before 那一刻逐项相同；存档摘要最先核。内存里的到期队列另与直接按状态排出来的对一遍。 */
function same(g, before, what) {
  const after = snapshot(g);
  assert.equal(after.digest, before.digest, `${what}：saveDigest 不变`);
  assert.equal(after.log, before.log, `${what}：日志簿一条不多、一字不改`);
  assert.equal(after.nextSeq, before.nextSeq, `${what}：没有占请求编号`);
  assert.equal(after.state, before.state, `${what}：状态全文不变`);
  assert.equal(after.raw, before.raw, `${what}：连对象的键序也不变`);
  assert.deepEqual([after.due, after.first], [before.due, before.first], `${what}：内存里的到期队列不变`);
  assert.deepEqual(after.due, dueFromState(g), `${what}：到期队列与直接按状态排出来的一样`);
}

test('1. 取到一半推进走不下去（有一步事务被拒）：已走的时间照留，已取到手的整件照实落账，活动记录清掉、人不再被占着；结果与中途被打断同形（原因是那一步被拒的码）', async () => {
  const { g, who } = await open('k5c-halt-take-');
  const { engine } = g;
  const { take, product, effect, effort, stepMax } = longTake(g, who);
  const { e, gate } = stalling(g);
  const refusedCode = refusedCodeOf(g);
  const had = sumOf(g, who, product);
  // 与玩家提交同一条路的两段（kernel/transaction.mjs#processActed：开工，再把时钟推到它到期），分开做是为了读到开工时打算取的件数。
  const started = startActivity(e, g.state, { effects: [effect] }, who);
  ok(started);
  assert.equal(started.minutes, effort);
  const asked = Number(g.state.activities[who].held[0]);
  assert.equal(asked, take.qty, '工夫拉长了，打算取的仍是容器装得下的件数');
  assert.ok(asked >= 2, `前提：打算取两件以上（${asked}）`);
  const start = now(g);
  gate.from = start + Math.ceil(effort / 2);
  const from = g.logBook.entries.length;
  const a = advance(e, g.state, g.logBook, started.minutes, who);
  const elapsed = now(g) - start;
  // 手算：到点（一半工夫）之前各步照走，到点之后的头一个步界被拒；每步不超过步长，所以停在 [一半, 一半 + 步长) 里，离到期还有两个步长以上。
  assert.ok(elapsed >= Math.ceil(effort / 2) && elapsed < Math.ceil(effort / 2) + stepMax && elapsed < effort, `停在到点之后的头一个步界（已过 ${elapsed}，原定 ${effort}，步长 ${stepMax}）`);
  assert.deepEqual([a.ok, a.code, a.advancedMinutes], [false, refusedCode, elapsed], '推进报那一步被拒的码，已走的分钟照留');
  // 手算：做到这会儿取到手的整件 = ⌊打算取的件数 × 已过分钟 ÷ 原定分钟⌋。
  const done = Math.floor((asked * elapsed) / effort);
  assert.ok(done >= 1 && done < asked, `前提：取到了一部分（${done}/${asked}）`);
  assert.deepEqual(a.settled, { ok: false, code: 'E-ACT-CAPACITY', facts: { qty: done, asked, cause: refusedCode, elapsed, planned: effort } }, '等着的那件活动按中途被打断同一口径收尾');
  assert.equal(g.state.activities?.[who], undefined, '不留活动记录');
  assert.equal(isBusy(engine, g.state, who), false, '人不再被占着');
  assert.equal(sumOf(g, who, product) - had, done, '手上多出取到的整件');
  assert.deepEqual(failures(g.logBook.entries.slice(from), who).map((x) => x.code), ['E-ACT-CAPACITY'], '日志簿里恰记一条没做成');
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('2. 玩家真实入口：做到一半推进被拒，回包带那一步的码、已过分钟与收尾的事实（已取到手几件、原本要几件、已过与原定分钟）；世界还推不动时再等，被拒的原因是推不动、不是「正忙」；世界恢复后照常能等、能把同一件事做完', async () => {
  const { g, who } = await open('k5c-halt-again-');
  const { engine } = g;
  const { point, d, take, product, effect, effort } = longTake(g, who);
  const wait = waitOf(g);
  const { e, gate } = stalling(g);
  const refusedCode = refusedCodeOf(g);
  const had = sumOf(g, who, product);
  const start = now(g);
  gate.from = start + Math.ceil(effort / 2);
  const from = g.logBook.entries.length;
  const r = submitProposal(e, g.state, g.logBook, { effects: [effect] });
  const elapsed = now(g) - start;
  assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, refusedCode, elapsed], text(r));
  assert.ok(elapsed >= Math.ceil(effort / 2) && elapsed < effort, `前提：停在半路（已过 ${elapsed}，原定 ${effort}）`);
  // 再次等待：世界还推不动，这次等待同样因那一步被拒而没走成（同一个码、0 分钟）——不是因为手上还挂着刚才那件事。
  const stuck = submitIntent(e, g.state, g.logBook, wait.intent(30));
  assert.deepEqual([stuck.ok, stuck.code, stuck.advancedMinutes], [false, refusedCode, 0], `再次等待不报正忙：${text(stuck)}`);
  assert.equal(g.state.activities?.[who], undefined, '不留活动记录');
  // 手算：做到这会儿取到手的整件 = ⌊打算取的件数 × 已过分钟 ÷ 原定分钟⌋；回包把这些如实带回（没做成不等于什么都没发生）。
  const done = Math.floor((take.qty * elapsed) / effort);
  assert.deepEqual(r.facts, { qty: done, asked: take.qty, cause: refusedCode, elapsed, planned: effort }, '回包带上收尾的事实：已取到手几件、原本要几件、为什么、已过与原定分钟');
  const events = g.logBook.entries.slice(from).filter((x) => x.seq === r.seq && x.kind === 'event');
  assert.deepEqual(events[events.length - 1], { seq: r.seq, kind: 'event', ok: false, code: refusedCode, advancedMinutes: elapsed }, '这次请求的最后一条：推进中途被拒，带已过分钟');
  assert.deepEqual(failures(events, who).map((x) => x.code), ['E-ACT-CAPACITY'], '那件活动没做成恰记一条');
  const gained = sumOf(g, who, product) - had;
  assert.ok(done >= 1 && done < take.qty, `前提：取到了一部分（${done}/${take.qty}）`);
  assert.equal(gained, done, '做到一半，已取到手的整件留在手上，与回包说的一样多');
  assert.ok(g.menu(null).affordances.some((x) => x.act === wait.act), '菜单上照常列着等待');
  // 世界恢复：照常能等，再把同一件事做完（按此刻还装得下的重新排一份）。
  gate.from = Infinity;
  const waited = submitIntent(e, g.state, g.logBook, wait.intent(1));
  assert.deepEqual([waited.ok, waited.advancedMinutes], [true, 1], text(waited));
  const rest = drawHere(engine, g.state, who, point, d);
  assert.ok(rest !== null && rest.qty >= 1, '前提：容器还装得下');
  const again = submitProposal(e, g.state, g.logBook, { effects: [rest.effect] });
  ok(again);
  assert.deepEqual(again.facts, { qty: rest.qty, asked: rest.qty }, '接着取满');
  assert.equal(sumOf(g, who, product) - had, gained + rest.qty);
  assert.equal(g.state.activities?.[who], undefined);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('3. 一步都没走成就被拒：时间没走、一件没取、手上不留这件事；世界恢复后原样再做一遍照常做成', async () => {
  const { g, who } = await open('k5c-halt-zero-');
  const { engine } = g;
  const { product, effect, effort } = longTake(g, who);
  const { e, gate } = stalling(g);
  const refusedCode = refusedCodeOf(g);
  const had = sumOf(g, who, product);
  const start = now(g);
  gate.from = start;
  const from = g.logBook.entries.length;
  const r = submitProposal(e, g.state, g.logBook, { effects: [effect] });
  assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, refusedCode, 0], text(r));
  assert.deepEqual(r.facts, { cause: refusedCode, elapsed: 0, planned: effort }, '回包如实说：一分钟也没做，没有取到的件数可报');
  assert.equal(now(g), start, '时间没走');
  assert.equal(g.state.activities?.[who], undefined, '不留活动记录');
  assert.equal(sumOf(g, who, product), had, '一件没取');
  assert.deepEqual(failures(g.logBook.entries.slice(from), who).map((x) => x.code), ['E-ACT-CAPACITY'], '没做成恰记一条');
  gate.from = Infinity;
  const again = submitProposal(e, g.state, g.logBook, { effects: [effect] });
  ok(again);
  assert.equal(again.advancedMinutes, effort, '这回走满了原定的工夫');
  const got = Object(again.facts);
  assert.ok(Number(got.qty) >= 2 && got.qty === got.asked, `打算取的都取到了：${text(got)}`);
  assert.equal(sumOf(g, who, product) - had, got.qty);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('4. 居民走同一条收尾路（人机同构）：两批做工做完第一批后推进被拒——做完的那一批照实落账，没成形的第二批不扣料不出东西；随后这位居民照常能再开工', async () => {
  const { g, who } = await miller('k5c-halt-craft-', 2 * PER_BATCH);
  const { engine } = g;
  const stepMax = Number(engine.host.heartbeatStepMinutes);
  const { e, gate } = stalling(g);
  const refusedCode = refusedCodeOf(g);
  const flour = sumOf(g, who, FLOUR);
  const craft = (batches) => ({ actor: who, effects: [{ op: 'craft', actor: who, recipe: POUND, batches }] });
  // 居民拿主意走的同一入口（rules/act/mind.mjs 经 startActivity 开工），推进等着他这一件。
  const started = startActivity(e, g.state, craft(2), who);
  ok(started);
  const planned = started.minutes;
  assert.ok(planned / 2 >= stepMax, `前提：一批的工夫不短于一个步长（两批 ${planned} 分钟，步长 ${stepMax}）`);
  const start = now(g);
  gate.from = start + Math.ceil(planned / 2);
  const a = advance(e, g.state, g.logBook, planned, who);
  const elapsed = now(g) - start;
  assert.ok(elapsed >= Math.ceil(planned / 2) && elapsed < planned, `前提：做完第一批、第二批还没做完时被拒（已过 ${elapsed}，原定 ${planned}）`);
  assert.deepEqual([a.ok, a.code, a.advancedMinutes], [false, refusedCode, elapsed]);
  assert.deepEqual([a.settled?.ok, a.settled?.code], [false, 'E-ACT-CAPACITY'], text(a));
  const facts = Object(a.settled?.facts);
  assert.ok(facts.failed === 0 || facts.failed === 1, text(facts));
  // 手算：⌊2 批 × 已过 ÷ 原定⌋ = 1 批（已过在 [一半, 原定) 里）。
  assert.deepEqual(facts, { batches: 1, failed: facts.failed, asked: 2, cause: refusedCode, elapsed, planned }, '做完一批、原本要两批');
  assert.equal(sumOf(g, who, FLOUR) - flour, PER_BATCH * (1 - facts.failed), '出一批的粉（做坏的不出）');
  assert.equal(carried(g, who, OATS).reduce((n, x) => n + x.balance, 0), PER_BATCH, '只扣一批的料，第二批的料原样还在');
  assert.equal(g.state.activities?.[who], undefined, '不留活动记录');
  assert.deepEqual(conservationCheck(engine, g.state), []);
  const again = startActivity(engine, g.state, craft(1), who);
  assert.deepEqual([again.ok, again.code], [true, undefined], '再开一批不报正忙');
});

test('5. 只在写入期才拒的提案（解析段过得了、落账过不了）：准入就拦下，与真的提交同一个码；问完存档摘要、日志簿、请求编号、状态与到期队列原样，没有事件流出', async () => {
  const { g, who } = await open('k5c-admit-refuse-');
  const { engine, state } = g;
  // 内核自带的 fact.set：解析段只核这个维度有没有专属写者，实体在不在要到落账写属性那一刻才知道——往不存在的实体上写，只在写入期被拒。
  const ghost = { op: 'fact.set', entity: 'nope_missing', field: 'x', value: 1 };
  const cases = [
    { what: '没有行动者的提案（落账）', proposal: { effects: [ghost] }, actor: null },
    { what: '有行动者、零耗时（当场落账）', proposal: { actor: who, effects: [ghost] }, actor: who },
    { what: '有行动者、有耗时（开工那一笔里试写到期落账）', proposal: { actor: who, effects: [{ op: 'time', minutes: 30 }, ghost] }, actor: who },
  ];
  for (const { what, proposal, actor } of cases) {
    const before = snapshot(g);
    /** @type {unknown} */
    let thrown;
    const seen = collectOutcome(engine, state, () => { try { admitProposal(engine, state, proposal, actor); } catch (err) { thrown = err; } });
    const code = Object(thrown).code;
    assert.equal(typeof code, 'string', `${what}：准入就拦下（带拒收码抛出），不等到提交`);
    same(g, before, what);
    assert.deepEqual(seen, { events: [], ended: [] }, `${what}：没有事件流出`);
    // 同一份提案真的提交：同样被拒、同一个码，时间不走，手上不留活动。
    const at = now(g);
    const r = g.submitProposal(proposal);
    assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, code, 0], `${what}：${text(r)}`);
    assert.equal(now(g), at);
    assert.equal(state.activities?.[who], undefined);
  }
});

test('6. 做得成的提案问准入（开工写入、到期落账、活动记录都真的试写了一遍）：存档摘要、日志簿、请求编号、状态、到期队列原样，没有事件流出；人没睡着、没挪窝、货没动；问过之后真做照常做成', async () => {
  // 这一条开局后不看菜单（openQuiet）：头一次准入试写就在核对之内。
  const { g, who } = await openQuiet('k5c-admit-clean-');
  const { engine, state } = g;
  ok(g.advance(420 - now(g)));
  const planned = sleepMinutes(engine, state, who);
  assert.ok(planned !== null && planned >= 1, '前提：醒了这么久，有觉可补');
  // 一、睡觉：开工写入把亏空结算到此刻、挂上睡着、发入睡事件、通知离场，再试写醒来、记活动记录——整笔撤回。
  const sleep = { effects: [{ op: 'sleep', actor: who }] };
  {
    const before = snapshot(g);
    const seen = collectOutcome(engine, state, () => admitProposal(engine, state, sleep, who));
    same(g, before, '问能不能睡');
    assert.deepEqual(seen, { events: [], ended: [] }, '没有事件流出');
    assert.equal(state.statuses?.[who]?.[ASLEEP], undefined, '人没睡着');
    assert.equal(isBusy(engine, state, who), false, '手上没有多出一件事');
  }
  // 二、看菜单（每个候选都问一次准入）：看两眼，世界原样，两眼看到的一样。
  {
    const before = snapshot(g);
    const first = g.menu(null);
    same(g, before, '看一眼菜单');
    assert.equal(text(g.menu(null)), text(first), '连看两眼，看到的一样');
    same(g, before, '看两眼菜单');
  }
  // 三、走到取用点，问取用（随活动存着件数、到期落账进账本）与走路（开工写入通知离场，到期落账挪位置、到场亲见）。
  const { point, d, take } = atDrawPoint(g, who);
  const product = takePairOfMaterial(engine, d.stock).product;
  const places = (g.menu(null).affordances.find((x) => x.act === 'act_walk')?.slots.place ?? []).filter((p) => !inPlace(engine, state, cellOf(g, who), p));
  assert.ok(places.length >= 1, '前提：菜单上有别处可走');
  const walk = { effects: [{ op: 'walk', actor: who, place: places[0] }] };
  for (const { what, proposal } of [{ what: '问能不能取', proposal: { effects: [take.effect] } }, { what: '问能不能走', proposal: walk }]) {
    const before = snapshot(g);
    const had = sumOf(g, who, product);
    const cell = text(cellOf(g, who));
    const seen = collectOutcome(engine, state, () => admitProposal(engine, state, proposal, who));
    same(g, before, what);
    assert.deepEqual(seen, { events: [], ended: [] }, `${what}：没有事件流出`);
    assert.deepEqual([sumOf(g, who, product), text(cellOf(g, who)), isBusy(engine, state, who)], [had, cell, false], `${what}：货没动、人没挪窝、手上没有多出一件事`);
  }
  // 四、问过之后真做：取用照默认量做成，觉照常睡得着。
  const had = sumOf(g, who, product);
  const taken = g.submitProposal({ effects: [take.effect] });
  ok(taken);
  assert.deepEqual(taken.facts, { qty: take.qty, asked: take.qty });
  assert.equal(sumOf(g, who, product) - had, take.qty);
  assert.equal(inPlace(engine, state, cellOf(g, who), point), true, '人还在取用点');
  const slept = g.submitProposal(sleep);
  ok(slept);
  assert.ok(slept.advancedMinutes >= 1, text(slept));
  assert.deepEqual(conservationCheck(engine, state), []);
});

test('7. 菜单问遍了各处去处（每处都试走一遍、到场亲见也试写了）也不会隔空知道那里的事、世界原样；真走到别的聚落（没有就同聚落最远处）之后眼前才换成那里；一路看着菜单玩下来，存档读档复演（复演不看菜单）saveDigest 逐字节一致', async () => {
  const dir = root('k5c-admit-replay-');
  const { g, who } = await openWorld(dir);
  const { engine, state } = g;
  ok(g.advance(1));
  const before = snapshot(g);
  const view = g.menu(null);
  same(g, before, '看菜单');
  // 去处：菜单上别的聚落里走得最近的一处；没有别的聚落可走就取同聚落里走得最久的一处（只按统治边与步行分钟挑，不写地名）。
  const walkRow = view.affordances.find((x) => x.act === 'act_walk');
  const homeOrg = governorOf(engine, state, String(view.here.place))?.org;
  const minutesTo = (p) => { try { return walkMinutes(engine, state, who, p); } catch { return 0; } };
  const reach = (walkRow?.slots.place ?? []).map((place) => ({ place, minutes: minutesTo(place), away: governorOf(engine, state, place)?.org !== homeOrg })).filter((x) => x.minutes >= 1);
  const abroad = reach.filter((x) => x.away).sort((x, y) => x.minutes - y.minutes)[0];
  const far = abroad ?? reach.sort((x, y) => y.minutes - x.minutes)[0];
  assert.ok(far !== undefined, '前提：菜单上有要走 1 分钟以上的去处');
  const r = g.act({ act: walkRow.act, slots: { place: walkRow.slots.place.indexOf(far.place) } });
  ok(r);
  assert.equal(r.advancedMinutes, far.minutes, '菜单列出的去处按原定分钟走到');
  assert.equal(inPlace(engine, state, cellOf(g, who), far.place), true, '人到了');
  const there = g.menu(null);
  assert.notEqual(text(there.here), text(view.here), '眼前换成了新到的地方');
  assert.ok(there.affordances.some((x) => x.act === walkRow.act), '到了之后菜单照常能用');
  assert.deepEqual(conservationCheck(engine, state), []);
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: dir })).saveDigest, saved.saveDigest, '读档复演（不看菜单）与一路看着菜单玩下来的这一局同一个摘要');
});

test('8. 试写把一个人的终止协议整套做了一遍再撤回（他名下原有的各项记录删掉、又放回去）：存档摘要、日志簿、状态全文原样，各张表里他那一格的先后位置也不变', async () => {
  const { g, residents } = await openQuiet('k5c-admit-order-');
  const { engine, state } = g;
  const gone = residents[0];
  const isTable = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  /** 各张表（状态的顶层键）此刻的键序。 */
  const order = Object.fromEntries(Object.keys(state).filter((top) => isTable(state[top])).map((top) => [top, Object.keys(state[top])]));
  // 内核自带的 destroy：落账即整套终止协议（打断活动、删去留表里该清的记录、交割账户、留下遗体……）。没有行动者的提案，准入把它试写一遍。
  const destroy = { effects: [{ op: 'destroy', entity: gone }] };
  const before = snapshot(g);
  const seen = collectOutcome(engine, state, () => admitProposal(engine, state, destroy, null));
  same(g, before, '问能不能终止');
  assert.deepEqual(seen, { events: [], ended: [] }, '没有事件流出');
  assert.equal(state.terminated?.[gone], undefined, '人还在');
  // 这一条不是空核：真的终止他，看哪些表里他那一格被删掉了——其中有他原先不排在表尾的（撤销把删掉的键放回去会排到末尾，正是要排回原位的那种情况）。
  ok(g.submitProposal(destroy));
  assert.notEqual(state.terminated?.[gone], undefined, '真提交：人没了');
  const dropped = Object.keys(order).filter((top) => order[top].includes(gone) && !Object.hasOwn(Object(state[top]), gone));
  assert.ok(dropped.some((top) => order[top][order[top].length - 1] !== gone), `前提：终止协议从这些表里删掉了他那一格（${dropped.join('、')}），其中有他原先不在表尾的`);
});

test('9. 逐步钩子抛了没有登记码的错（TypeError，规则写坏了的另一种样子）：这条错原样抛出、不吞；等着到期的那件活动同样按实收尾并落簿，随后再等不报「正忙」；世界还坏着时再等，看到的是同一条错；恢复后照常把事做完', async () => {
  const { g, who } = await open('k5c-throw-');
  const { engine } = g;
  const { point, d, take, product, effect, effort } = longTake(g, who);
  const wait = waitOf(g);
  const { e, gate } = stalling(g, () => { throw new TypeError('a rule hook is broken'); });
  const had = sumOf(g, who, product);
  const start = now(g);
  gate.from = start + Math.ceil(effort / 2);
  const from = g.logBook.entries.length;
  assert.throws(() => submitProposal(e, g.state, g.logBook, { effects: [effect] }), TypeError, '没有登记码的错原样抛出，不当成一次被拒咽下去');
  const elapsed = now(g) - start;
  assert.ok(elapsed >= Math.ceil(effort / 2) && elapsed < effort, `前提：抛在半路（已过 ${elapsed}，原定 ${effort}）`);
  // 世界恢复后再次等待：照常等得成——手上不再挂着刚才那件事。
  gate.from = Infinity;
  const waited = submitIntent(e, g.state, g.logBook, wait.intent(1));
  assert.deepEqual([waited.ok, waited.code, waited.advancedMinutes], [true, undefined, 1], `再次等待不报正忙：${text(waited)}`);
  assert.equal(g.state.activities?.[who], undefined, '不留活动记录');
  // 手算：抛错那一刻已取到手的整件 = ⌊打算取的件数 × 已过分钟 ÷ 原定分钟⌋，照实落账；日志簿里记一条没做成。
  const done = Math.floor((take.qty * elapsed) / effort);
  assert.ok(done >= 1 && done < take.qty, `前提：取到了一部分（${done}/${take.qty}）`);
  assert.equal(sumOf(g, who, product) - had, done, '已取到手的整件留在手上');
  assert.deepEqual(failures(g.logBook.entries.slice(from), who).map((x) => x.code), ['E-ACT-CAPACITY'], '那件活动没做成恰记一条');
  // 世界还坏着时再等：抛出来的还是那条错，不是被「正忙」挡回去；一分钟也没走。
  gate.from = now(g);
  const at = now(g);
  assert.throws(() => submitIntent(e, g.state, g.logBook, wait.intent(30)), TypeError, '坏着的世界里再等，看到的是同一条错');
  assert.equal(now(g), at);
  // 恢复：接着取满。
  gate.from = Infinity;
  const rest = drawHere(engine, g.state, who, point, d);
  assert.ok(rest !== null && rest.qty >= 1, '前提：容器还装得下');
  const again = submitProposal(e, g.state, g.logBook, { effects: [rest.effect] });
  ok(again);
  assert.deepEqual(again.facts, { qty: rest.qty, asked: rest.qty }, '接着取满');
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('10. 试写里读过、被按新值重建的缓存格，撤回后不顶掉原来那一格：同一个读数在试写前后拿到的是缓存里的同一格（没有重算）；真的提交之后才换成新的一格', async () => {
  const { g, who } = await openQuiet('k5c-admit-memo-');
  const { engine, state } = g;
  const kind = state.created[who].kind;
  const header = engine.registry.tables.get(kind).dimensions;
  const baseOf = (k) => { try { return dim(engine, state, kind, who, k).value; } catch (err) { if (Object(err).code === 'E-DIM-UNKNOWN-READ') return undefined; throw err; } };
  // 化身身上一个有基值的可改数值维度（按表头挑，不写维度名；同 fix-0b-kernel「写守卫 ②」的前提）。
  const field = Object.keys(header).find((k) => header[k].modifiable === true && (header[k].type === 'number' || header[k].type === 'integer') && Array.isArray(header[k].domain) && typeof header[k].domain[0] === 'number' && typeof baseOf(k) === 'number');
  assert.ok(field !== undefined, '前提：化身有一个有基值的可改数值维度');
  // 维度读入口按实体缓存（kernel/dimensions.mjs#dim，依赖这个实体在状态里的那一枝）：状态没变时两次读到的是缓存里的同一个对象。
  const read = () => dim(engine, state, kind, who, field);
  const fact = read();
  assert.strictEqual(read(), fact, '前提：状态没变，读到的是缓存里的同一格');
  // 内核自带的 fact.set 两笔：头一笔把这个维度写成它现在的值（这个实体的缓存就此作废），第二笔按增量写——落账时先读它的基值，
  // 于是试写里按新代号把这一格重建了一遍，换下了原来那格；整笔撤回。
  const proposal = { effects: [{ op: 'fact.set', entity: who, field, value: fact.value }, { op: 'fact.set', entity: who, field, delta: 0 }] };
  const before = snapshot(g);
  admitProposal(engine, state, proposal, null);
  assert.strictEqual(read(), fact, '试写撤回后原来那一格仍命中（没被试写里重建的格顶掉）');
  same(g, before, '问能不能改这个维度');
  // 这一条不是空核：同一份提案真的提交，这个实体的缓存确实作废——读到的是重建出来的新的一格，值不变。
  ok(g.submitProposal(proposal));
  const after = read();
  assert.notStrictEqual(after, fact, '真提交之后读到的是新的一格');
  assert.equal(after.value, fact.value);
});

test('11. 推进半途抛了没有登记码的错：错原样抛出之后，收尾回执读得出走掉的分钟与活动收尾的事实，读一次即清；没推进、也没有活动可收的纯异常不留回执；没人取的回执不留到下一次请求', async () => {
  const { g, who } = await open('k5c-halt-note-');
  const { engine } = g;
  const { point, d, take, product, effect, effort } = longTake(g, who);
  const wait = waitOf(g);
  const { e, gate } = stalling(g, () => { throw new TypeError('a rule hook is broken'); });
  const had = sumOf(g, who, product);
  // 一、做到一半抛错：回执里是时钟实际走掉的分钟，与这件活动按实收尾的结果（码与事实，同中途被打断）。
  const start = now(g);
  gate.from = start + Math.ceil(effort / 2);
  assert.throws(() => submitProposal(e, g.state, g.logBook, { effects: [effect] }), TypeError);
  const elapsed = now(g) - start;
  assert.ok(elapsed >= Math.ceil(effort / 2) && elapsed < effort, `前提：抛在半路（已过 ${elapsed}，原定 ${effort}）`);
  // 手算：已取到手的整件 = ⌊打算取的件数 × 已过分钟 ÷ 原定分钟⌋；原因是那条错的名字（没有登记码可报）。
  const done = Math.floor((take.qty * elapsed) / effort);
  assert.ok(done >= 1 && done < take.qty, `前提：取到了一部分（${done}/${take.qty}）`);
  assert.deepEqual(takeHalt(g.state), { advancedMinutes: elapsed, settled: { ok: false, code: 'E-ACT-CAPACITY', facts: { qty: done, asked: take.qty, cause: 'TypeError', elapsed, planned: effort } } }, '收尾回执：走掉的分钟与活动收尾的事实');
  assert.equal(takeHalt(g.state), null, '读一次即清');
  assert.equal(sumOf(g, who, product) - had, done, '回执说取到几件，手上就多了几件');
  // 二、没推进、也没有活动可收的纯异常（世界坏着时点等待，头一步就抛）：不留回执。
  gate.from = now(g);
  const at = now(g);
  assert.throws(() => submitIntent(e, g.state, g.logBook, wait.intent(30)), TypeError);
  assert.equal(now(g), at, '前提：一分钟也没走');
  assert.equal(takeHalt(g.state), null, '没推进、没有活动可收：不留回执');
  // 三、一分钟没走、但手上的活动被收掉了（刚开工头一步就抛）：留回执，只有收尾事实（没有取到的件数可报）。
  const rest = drawHere(engine, g.state, who, point, d);
  assert.ok(rest !== null && rest.qty >= 1, '前提：容器还装得下');
  assert.throws(() => submitProposal(e, g.state, g.logBook, { effects: [rest.effect] }), TypeError);
  assert.equal(now(g), at, '前提：一分钟也没走');
  assert.deepEqual(takeHalt(g.state), { advancedMinutes: 0, settled: { ok: false, code: 'E-ACT-CAPACITY', facts: { cause: 'TypeError', elapsed: 0, planned: rest.minutes } } }, '活动被收掉了：回执带收尾事实');
  // 四、没人取的回执不留到下一次请求：同样再抛一次、不取，世界恢复后等一分钟——回执已被下一次请求的入口清掉。
  assert.throws(() => submitProposal(e, g.state, g.logBook, { effects: [rest.effect] }), TypeError);
  gate.from = Infinity;
  const waited = submitIntent(e, g.state, g.logBook, wait.intent(1));
  assert.deepEqual([waited.ok, waited.advancedMinutes], [true, 1], text(waited));
  assert.equal(takeHalt(g.state), null, '上一次请求的回执不留到这一次');
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('12. 收尾时按实结算那一步自己又抛了没有登记码的错：退到只删活动记录并落簿，那条已落簿的收尾事实（原因、已过与原定分钟）仍在回执里；让推进走不下去的原来那条错照抛，不被盖过', async () => {
  const { g, who } = await open('k5c-halt-twice-');
  const { engine } = g;
  const { product, effect, effort } = longTake(g, who);
  const wait = waitOf(g);
  const refusedCode = refusedCodeOf(g);
  // 这份装配里，取用这个原语的打断写者（做到一半时把已取到手的整件落账的那一个）换成一上来就抛错的。
  const op = String(Object(effect).op);
  const writers = new Map(engine.interruptWriters);
  writers.set(op, () => { throw new TypeError('settling is broken'); });
  const brokenSettle = { interruptWriters: writers };
  assert.ok(engine.interruptWriters.has(op), '前提：取用登记了打断写者');
  const had = sumOf(g, who, product);
  // 一、逐步钩子抛错，收尾的按实结算又抛：照抛的是钩子那条；回执里是只删记录那一笔的 ended。
  {
    const { e, gate } = stalling(g, () => { throw new TypeError('a rule hook is broken'); }, brokenSettle);
    const start = now(g);
    gate.from = start + Math.ceil(effort / 2);
    const from = g.logBook.entries.length;
    assert.throws(() => submitProposal(e, g.state, g.logBook, { effects: [effect] }), (err) => err instanceof TypeError && err.message === 'a rule hook is broken', '照抛的是让推进走不下去的那条错');
    const elapsed = now(g) - start;
    assert.ok(elapsed >= Math.ceil(effort / 2) && elapsed < effort, `前提：抛在半路（已过 ${elapsed}，原定 ${effort}）`);
    assert.deepEqual(takeHalt(g.state), { advancedMinutes: elapsed, settled: { ok: false, code: 'E-ACT-CAPACITY', facts: { cause: 'TypeError', elapsed, planned: effort } } }, '回执仍带已落簿的收尾事实（没有落成的件数）');
    assert.equal(g.state.activities?.[who], undefined, '活动记录已删');
    assert.equal(sumOf(g, who, product), had, '按实结算没落成：一件没多');
    assert.deepEqual(failures(g.logBook.entries.slice(from), who).map((x) => x.code), ['E-ACT-CAPACITY'], '日志簿里恰记一条没做成');
  }
  // 二、那一步是带码被拒，收尾的按实结算抛了没有登记码的错：这条错不吞（原样抛出），回执同样带已落簿的收尾事实，原因是那一步被拒的码。
  {
    const { e, gate } = stalling(g, badWrite, brokenSettle);
    const start = now(g);
    gate.from = start + Math.ceil(effort / 2);
    assert.throws(() => submitProposal(e, g.state, g.logBook, { effects: [effect] }), (err) => err instanceof TypeError && err.message === 'settling is broken', '收尾里抛的没有登记码的错不吞');
    const elapsed = now(g) - start;
    assert.ok(elapsed >= Math.ceil(effort / 2) && elapsed < effort, `前提：停在半路（已过 ${elapsed}，原定 ${effort}）`);
    assert.deepEqual(takeHalt(g.state), { advancedMinutes: elapsed, settled: { ok: false, code: 'E-ACT-CAPACITY', facts: { cause: refusedCode, elapsed, planned: effort } } }, '回执带已落簿的收尾事实');
    assert.equal(g.state.activities?.[who], undefined, '活动记录已删');
    assert.equal(sumOf(g, who, product), had, '一件没多');
    gate.from = Infinity;
    const waited = submitIntent(e, g.state, g.logBook, wait.intent(1));
    assert.deepEqual([waited.ok, waited.advancedMinutes], [true, 1], `之后照常能等：${text(waited)}`);
  }
  assert.deepEqual(conservationCheck(engine, g.state), []);
});
