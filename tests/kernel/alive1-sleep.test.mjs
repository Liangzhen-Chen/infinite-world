// ALIVE-1 睡眠与响应倾向：睡 1 小时还 1 小时债，不写死睡多久、几点睡；睡着吃不了、做不了事；渴饿到下一个登记的档才醒，只到感知点不醒。
// 真实引擎、真实入口，不 mock；期望值按规则手算：睡着时每天的净变化 =（日需睡眠 − 24）÷ 储备，储备 = 日需睡眠 × 3（小时）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';
import { needSubjects } from '../../server-plugin/rules/status/need.mjs';
import { responseTendency, perceivedAt8, stageMarks8 } from '../../server-plugin/rules/status/urge.mjs';
import { sleepMinutes } from '../../server-plugin/rules/status/sleep.mjs';
import { severityOf } from '../../server-plugin/rules/status/status.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { bodyView } from '../../server-plugin/rules/body/body.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const SLEEPY = 'status_sleepy';

async function boot(tag) {
  const root = testTempRoot(tag);
  ROOTS.push(root);
  const g = await init(express.Router(), { saveRoot: root });
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  return { g, root, who: g.menu(null).self.subject };
}
const sleep = (g) => g.act({ act: 'act_sleep' });
const debt = (g, who) => Number(severityOf(g.engine, g.state, who, SLEEPY)) / 1e8;
const rowOf = (g, need) => g.engine.needs.rows.find((r) => r.id === need);
const marks = (g, need) => stageMarks8(g.engine, g.state, rowOf(g, need)).map((m) => Number(m) / 1e8);
const perceived = (g, who, need) => Number(perceivedAt8(g.engine, g.state, who, rowOf(g, need))) / 1e8;

test('1. 睡到还清债就醒：分钟数 = 债 ÷ 睡着时每天的净减少；醒来债清、清醒，时长不写死', async () => {
  const { g, who } = await boot('slp-clear-');
  // 开局不久、第一个整拍之前就睡：渴和饿离各自的感知点还远，睡到还清；债全是还没结算的那一段，睡前先结算到此刻。
  assert.equal(g.advance(100).ok, true);
  const t = clockMinute(g.engine, g.state);
  const need = g.views.metabolismOf(who).sleep.base;
  assert.ok(t < 300, '前提：还没到第一个整拍');
  const s = t / 1440 / 3;
  const minutes = Math.ceil((s / ((24 - need) / (3 * need))) * 1440 - 1e-3);
  const r = sleep(g);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(Math.abs(r.advancedMinutes - minutes) <= 1, `${r.advancedMinutes} 对 ${minutes}`);
  assert.equal(debt(g, who), 0);
  assert.equal(awake(g.engine, g.state, who).ok, true);
  assert.equal(g.state.statuses[who].status_asleep, undefined);
  // 睡 1 小时还 1 小时：这一觉还的小时数 = 睡前欠的 + 睡着期间新欠的。
  const hours = r.advancedMinutes / 60;
  assert.ok(Math.abs(hours - (s * 3 * need + (r.advancedMinutes / 1440) * need)) < 0.05, String(hours));
});

test('2. 没有睡眠债即拒，状态与时钟不变', async () => {
  const { g } = await boot('slp-none-');
  assert.equal(g.advance(100).ok, true);
  assert.equal(sleep(g).ok, true);
  const s = JSON.stringify(g.state);
  const r = sleep(g);
  assert.deepEqual([r.ok, r.code, r.advancedMinutes], [false, 'E-ACT-PRECONDITION', 0]);
  assert.equal(JSON.stringify(g.state), s);
});

test('3. 睡着时不清醒、占着活动，别的事做不了；到点自己醒', async () => {
  const { g } = await boot('slp-busy-');
  assert.equal(g.advance(720).ok, true);
  // 居民会自己行动：挑一个此刻没在做事、欠觉够睡一阵子的。
  const npc = Object.keys(g.state.minds).sort().find((id) => g.state.activities?.[id] === undefined && (sleepMinutes(g.engine, g.state, id) ?? 0) > 10);
  assert.ok(npc, '前提：有闲着又欠觉的居民');
  const r = startActivity(g.engine, g.state, { effects: [{ op: 'sleep', actor: npc }] }, npc);
  assert.equal(r.ok, true, r.code);
  assert.equal(awake(g.engine, g.state, npc).ok, false);
  assert.equal(g.submitProposal({ effects: [{ op: 'stow', actor: npc, account: 'x', qty: 1, direction: 'x' }] }).ok, false);
  assert.equal(startActivity(g.engine, g.state, { effects: [{ op: 'sleep', actor: npc }] }, npc).code, 'E-ACT-BUSY');
  const due = g.state.activities[npc].due;
  assert.equal(g.advance(due - clockMinute(g.engine, g.state) - 1).ok, true);
  assert.equal(awake(g.engine, g.state, npc).ok, false);
  assert.equal(g.advance(1).ok, true);
  assert.equal(awake(g.engine, g.state, npc).ok, true);
});

/** 醒着走到 target 还要几分钟（按整拍边界上的数手算，线性）。 */
const thirstPerDay = (g, who) => g.views.metabolismOf(who).water.base / (bodyView(g.engine, g.state, who).massKg.value * 0.2);

test('4. 欠得多时睡不到还清：别的需要先到下一个登记的档就醒，醒来时恰到那一档', async () => {
  const { g, who } = await boot('slp-alarm-');
  // 睡前 1 小时是渴到第二档（0.5）的前夕，此时欠的觉远不止 1 小时。
  const at = Math.floor((0.5 / thirstPerDay(g, who)) * 1440) - 60;
  assert.equal(g.advance(at - clockMinute(g.engine, g.state)).ok, true);
  assert.deepEqual(marks(g, 'bneed_water'), [0.1, 0.5, 1]);
  const r = sleep(g);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(debt(g, who) > 0, '没还清就醒了');
  assert.ok(Math.abs(r.advancedMinutes - 60) <= 2, String(r.advancedMinutes));
  const thirst = Number(severityOf(g.engine, g.state, who, 'status_thirsty')) / 1e8;
  assert.ok(thirst >= 0.5 - 1e-6 && thirst < 0.5 + 2 * (thirstPerDay(g, who) / 1440), String(thirst));
  assert.equal(awake(g.engine, g.state, who).ok, true);
});

test('4b. 只越过感知点不会醒：睡着期间饥饿越过本人的感知点、没到登记的档，照样睡到还清', async () => {
  const { g, who } = await boot('slp-perceive-');
  // 饱腹一天涨满：感知点在第几分钟按倾向手算；在它前 5 分钟睡下。
  const felt = perceived(g, who, 'bneed_satiety');
  const at = Math.floor(felt * 1440) - 5;
  assert.equal(g.advance(at - clockMinute(g.engine, g.state)).ok, true);
  assert.ok(clockMinute(g.engine, g.state) / 1440 < felt, '前提：睡前还没到饥饿的感知点');
  const r = sleep(g);
  assert.equal(r.ok, true, JSON.stringify(r));
  const hungry = Number(severityOf(g.engine, g.state, who, 'status_hungry')) / 1e8;
  assert.ok(hungry > felt && hungry < marks(g, 'bneed_satiety')[0], `越过感知点、没到第一档：${hungry}`);
  assert.equal(debt(g, who), 0, '睡到还清才醒');
});

test('4c. 稳态：醒一段就睡到还清，反复下来睡着的时间占比 = 日需睡眠 ÷ 24（成人每天 7 小时）', async () => {
  const { g, who } = await boot('slp-steady-');
  const need = g.views.metabolismOf(who).sleep.base;
  const t0 = clockMinute(g.engine, g.state);
  assert.ok(t0 < 60, '前提：从头算起，开局前没有欠债');
  let slept = 0;
  for (let i = 0; i < 4; i += 1) {
    assert.equal(g.advance(120).ok, true);
    const r = sleep(g);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(debt(g, who), 0);
    slept += r.advancedMinutes;
  }
  const share = slept / clockMinute(g.engine, g.state);
  assert.ok(Math.abs(share - need / 24) < 0.01, `${share} 对 ${need / 24}`);
});

test('5. 响应倾向：都在规则区间内、连续不分档、每次读都一样；最早的人也要几个小时才会再觉得渴', async () => {
  const { g } = await boot('slp-urge-');
  const { min, max } = Object(ruleValue(g.engine.docData, 'health', 'response'));
  const ids = needSubjects(g.engine, g.state);
  const u = ids.map((id) => responseTendency(g.engine, g.state, id));
  assert.ok(u.every((x) => x >= min && x <= max));
  assert.ok(new Set(u).size > ids.length * 0.9, '几乎人人不同，没有几档人格');
  assert.deepEqual(ids.map((id) => responseTendency(g.engine, g.state, id)), u);
  const hours = ids.map((id) => {
    const perDay = g.views.metabolismOf(id).water.base / (bodyView(g.engine, g.state, id).massKg.value * 0.2);
    return (perceived(g, id, 'bneed_water') / perDay) * 24;
  });
  assert.ok(Math.min(...hours) > 3, `最早 ${Math.min(...hours)} 小时`);
});

test('6. 睡着时分段推进逐位等价；睡过觉的档复演逐字节一致', async () => {
  const run = async (tag, segments) => {
    const { g } = await boot(tag);
    assert.equal(g.advance(1000).ok, true);
    for (const m of segments) assert.equal(g.advance(m).ok, true);
    // 居民自己睡：推进期间确有上百人睡着又醒来，最后一刻也还有人睡着（跨着分段边界）。
    const slept = new Set(g.logBook.entries.filter((e) => e.verb === 'verb_status_onset' && e.payload.status === 'status_asleep').map((e) => e.payload.subject));
    assert.ok(slept.size > 100, `睡过的 ${slept.size} 人`);
    assert.ok(Object.values(g.state.activities).some((a) => a.effects[0].op === 'sleep'), '此刻有人睡着');
    return JSON.stringify(g.state);
  };
  assert.equal(await run('slp-seg-b-', [7, 13, 111, 360, 509, 440]), await run('slp-seg-a-', [1440]));
  const { g, root } = await boot('slp-save-');
  assert.equal(g.advance(720).ok, true);
  assert.equal(sleep(g).ok, true);
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: root })).saveDigest, saved.saveDigest);
});
