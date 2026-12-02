// 做工练艺 v1 单测：练习律 practice 与 learn 原语写者、craft 原语写者（写码方自补，不作验收依据）。
// 真实引擎、真实事务，不 mock；期望值按数据行手算（练习曲线、来源条目 rate、配方行与两条做活曲线），不抄仓库此刻的输出。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readWorld, init } from '../../server-plugin/index.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { minutesPerDay } from '../../server-plugin/rules/time_env/calendar.mjs';
import { residentsOf } from '../../server-plugin/rules/gen/residents.mjs';
import { siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { rustedStored } from '../../server-plugin/rules/skill/skill.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const RAW = readWorld();
const SKILL = 'skill_life_0_core';
const SOURCE = 'lsrc_practice';
const CURVE = RAW.tableDocs.skill.rows.find((r) => r.key === 'practiceCurve').value;
const RATE = RAW.vocabDoc.families.learn_source.entries[SOURCE].rate;
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r));

/** 分段线性插值（浮点，手算用；出域取端点）。 @param {number[][]} pts @param {number} x */
function lerp(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
}
/** 手算练习后的存储值：存储值 → 已练小时（曲线反查）→ 加 分钟 ÷ 60 × rate → 新存储值。 */
const expectAfter = (from, minutes) => lerp(CURVE, lerp(CURVE.map(([h, s]) => [s, h]), from) + (minutes / 60) * RATE);
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 2e-3, `${what}: ${a} vs ${b}`);

async function boot(tag) {
  const g = await init(express.Router(), { saveRoot: root(tag) });
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  ok(g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }));
  return { g, avatar: controlledEntities(g.engine, g.state)[0] };
}
/** 真实物化化身所在站点的居民，取第一个（居民物化时现还不建技能记录，存储值从 0 起；有记录时同一条律从生锈后的值起）。 */
function aResident(g, avatar) {
  /** @type {readonly string[]} */
  let got = [];
  const place = zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', avatar, 'pos').value);
  ok(runTransaction(g.engine, g.state, (tx) => { got = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, place), tx); }));
  assert.ok(got.length > 0, '本站点物化出了居民');
  return got[0];
}
const learn = (g, subject, minutes, over = {}) => g.submitProposal({ effects: [{ op: 'learn', subject, skill: SKILL, source: SOURCE, minutes, difficulty: null, ...over }] });
const record = (g, who) => g.state.skills[who][SKILL];

test('1. learn 原语：玩家与居民同一条练习律，期望值按练习曲线与来源 rate 手算；dayGain 同日累加、隔日重起', async () => {
  const { g, avatar } = await boot('work-skill-learn-');
  const resident = aResident(g, avatar);
  for (const who of [avatar, resident]) {
    const from = rustedStored(g.engine, g.state, who, SKILL);
    ok(learn(g, who, 60));
    near(record(g, who).stored, expectAfter(from, 60), `${who} 练 60 分钟`);
    assert.equal(record(g, who).peak, record(g, who).stored);
    const mid = record(g, who).stored;
    ok(learn(g, who, 120));
    near(record(g, who).stored, expectAfter(mid, 120), `${who} 再练 120 分钟`);
    near(record(g, who).dayGain, record(g, who).stored - from, `${who} 同日两次的增量累加`);
  }
  ok(g.submitProposal({ effects: [{ op: 'time', minutes: minutesPerDay(g.engine) }] }));
  const before = rustedStored(g.engine, g.state, avatar, SKILL);
  ok(learn(g, avatar, 30));
  near(record(g, avatar).dayGain, record(g, avatar).stored - before, '隔日 dayGain 从当日增量重起');
});

test('2. learn 原语拒收：不是技能行、分钟不是正整数、难度不是数；被拒不写状态', async () => {
  const { g, avatar } = await boot('work-skill-learn-bad-');
  const snap = JSON.stringify(g.state.skills ?? null);
  assert.equal(learn(g, avatar, 60, { skill: 'item_oats' }).ok, false);
  assert.equal(learn(g, avatar, 0).code, 'E-EFF-PARAM');
  assert.equal(learn(g, avatar, 60, { difficulty: 'hard' }).code, 'E-EFF-PARAM');
  assert.equal(JSON.stringify(g.state.skills ?? null), snap);
});
