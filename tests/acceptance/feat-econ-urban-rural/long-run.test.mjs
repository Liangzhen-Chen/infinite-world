// 城乡经济 90 天整盘长跑验收（李白 12-04 阶段一裁定第 4 条与当晚追加裁定）：默认世界零注水、只推进时间。
// “机制联通”与“周期合理”分开写（亮圳 12-04 09:56）。90 天只跑一次，下面各条各看一件事：一条红不挡住别条。
// 阶段性简化（总纲 1.3.3）：第 45 天以后只诊断打印，不设死亡与缺盐硬线。原因与前置依赖：镇民没有日常收入、原生资源不再生，买粮花光铜钱后挨饿（基线同样如此）；
// 退场里程碑：“镇民日常职业收入 + 原生资源再生”切片落地后，0 死亡与缺盐指标改回覆盖全程。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { saveSlot, loadSlot, replay_apply } from '../../../server-plugin/index.mjs';
import { conservationCheck } from '../../../server-plugin/rules/economy/ledger-check.mjs';
import { tradeRecords } from '../../../server-plugin/rules/economy/trade.mjs';
import { householdOf } from '../../../server-plugin/rules/economy/surplus.mjs';
import { lifeStageOf } from '../../../server-plugin/rules/body/body.mjs';
import { vocabEntry } from '../../../server-plugin/rules/economy/ledger.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf, dead, severity } from '../../support/alive1-world.mjs';

const ROOT = testTempRoot('urban-rural-');
after(() => removeTempRoot(ROOT));

const DAYS = 90;
/** 硬指标覆盖到第几天。 */
const HARD = 45;
const SALT = 'res_salt';
const POT = 'res_clay_pot';
const coin = (r) => r.startsWith('res_coin');

let run;
const world = () => (run ??= (async () => {
  const { g, residents } = await openWorld(ROOT);
  const adult = (id) => vocabEntry(g.engine, 'life_stage', lifeStageOf(g.engine, g.state, id)).adult === true;
  const home = (id) => householdOf(g.engine, g.state, id).house ?? id;
  const merchants = new Set(residents.filter((id) => rowsOf(g)[id].genesisStock?.[SALT] > 0));
  const merchantHomes = new Set([...merchants].map(home));
  const homes = new Set(residents.map(home)).size;
  const kids = new Set(residents.filter((id) => !adult(id)));
  const brokenPots = () => Object.values(g.state.created).filter((e) => e.template === 'item_clay_pot' && e.props?.durability === 0).length;
  const records = new Map();
  const days = [];
  const broken = [];
  for (let day = 1; day <= DAYS; day += 1) {
    assert.equal(g.advance(1440).ok, true, `第 ${day} 天`);
    broken.push(...conservationCheck(g.engine, g.state).map((x) => ({ day, x })));
    for (const r of tradeRecords(g.engine, g.state)) if (!records.has(r.seq)) records.set(r.seq, { ...r, day });
    const lacking = residents.filter((id) => !dead(g, id) && severity(g, id, 'status_salt_deficit') >= 0.5);
    days.push({ day, pots: brokenPots(), dead: residents.filter((id) => dead(g, id)).length, lackKid: lacking.filter((id) => kids.has(id)).length, lackAdult: lacking.filter((id) => !kids.has(id)).length });
  }
  const trades = [...records.values()];
  const legOf = (r, resource) => r.legs.find((l) => l.resource === resource);
  const saltTrades = trades.filter((r) => legOf(r, SALT));
  const potTrades = trades.filter((r) => legOf(r, POT));
  return { g, residents, merchantHomes, homes, kids, home, days, broken, trades, saltTrades, potTrades, legOf };
})());

// ── 机制联通 ──

test('机制：账天天守恒', async () => {
  assert.deepEqual((await world()).broken, []);
});

test(`机制：前 ${HARD} 天严格 0 死亡（之后的死亡只打印，与基线对照）`, async (t) => {
  const { days } = await world();
  t.diagnostic(`累计死亡：${days.filter((d) => d.day % 5 === 0 && d.day >= HARD).map((d) => `第${d.day}天 ${d.dead}`).join('、')}`);
  assert.equal(days[HARD - 1].dead, 0);
});

test('机制：村民拿铜钱从镇上买盐', async () => {
  const { g, saltTrades, legOf } = await world();
  assert.ok(saltTrades.some((r) => {
    const salt = legOf(r, SALT);
    const money = r.legs.find((l) => coin(l.resource));
    return money !== undefined && townOf(g, money.giver) !== 'org_town_bs' && townOf(g, salt.giver) === 'org_town_bs';
  }));
});

test('机制：罐碎了有人补购', async () => {
  const { days, potTrades } = await world();
  const first = days.find((d) => d.pots > 0);
  assert.ok(first, '前提：碎过罐');
  assert.ok(potTrades.some((r) => r.day >= first.day), '碎罐之后有陶罐成交');
});

test('机制：90 天存档复演逐字一致', async () => {
  const { g } = await world();
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: ROOT })).saveDigest, saved.saveDigest);
});

// ── 周期合理 ──

test('周期：第 1–15 天内已自然发生盐成交', async (t) => {
  const { saltTrades } = await world();
  const first = Math.min(...saltTrades.map((r) => r.day));
  t.diagnostic(`首笔盐成交第 ${first} 天`);
  assert.ok(first <= 15, `首笔盐成交第 ${first} 天`);
});

test('周期：第 1–15 天内已自然发生陶罐破损', async () => {
  const { days } = await world();
  assert.ok(days[15 - 1].pots > 0);
});

test('周期：陶罐日均碎 0.6–1.3 只，没有哪一天超过 5% 的户一起碎', async (t) => {
  const { days, homes } = await world();
  const mean = days[HARD - 1].pots / HARD;
  const worst = Math.max(...days.slice(0, HARD).map((d, i) => d.pots - (i === 0 ? 0 : days[i - 1].pots)));
  t.diagnostic(`前 ${HARD} 天日均 ${mean.toFixed(2)} 只、单日最多 ${worst} 只（${homes} 户）；${DAYS} 天共 ${days.at(-1).pots} 只`);
  assert.ok(mean >= 0.6 && mean <= 1.3, `日均 ${mean}`);
  assert.ok(worst <= homes * 0.05, `单日 ${worst} 只`);
});

test('周期：第 20 天以后，盐商每周卖出量约等于非盐商户每周吃掉的量（±40%）', async (t) => {
  const { g, merchantHomes, home, saltTrades, legOf } = await world();
  const massKg = g.logBook.entries.filter((e) => e.verb === 'verb_consume' && e.payload.item === 'item_salt');
  const pieceKg = Math.min(...massKg.map((e) => e.payload.massKg));
  const ratios = [];
  for (let from = 21; from + 6 <= HARD; from += 7) {
    const sold = saltTrades.filter((r) => r.day >= from && r.day <= from + 6 && merchantHomes.has(home(legOf(r, SALT).giver))).reduce((s, r) => s + legOf(r, SALT).qty, 0);
    const eaten = massKg.filter((e) => e.payload.at >= (from - 1) * 1440 && e.payload.at < (from + 6) * 1440 && !merchantHomes.has(home(e.payload.subject)))
      .reduce((s, e) => s + Math.round(e.payload.massKg / pieceKg), 0);
    ratios.push({ from, sold, eaten, ratio: sold / eaten });
  }
  t.diagnostic(JSON.stringify(ratios));
  assert.deepEqual(ratios.filter((r) => !(r.ratio >= 0.6 && r.ratio <= 1.4)), []);
});

test('周期：幼儿缺盐率不高于成人的 1.5 倍', async (t) => {
  const { days, kids, residents } = await world();
  // 缺盐率 = 前 45 天缺盐（≥ 0.5）的人日 ÷ 该组人日。
  const rate = (key, n) => days.slice(0, HARD).reduce((s, d) => s + d[key], 0) / (n * HARD);
  const kid = rate('lackKid', kids.size);
  const grown = rate('lackAdult', residents.length - kids.size);
  t.diagnostic(`缺盐人日率：幼 ${kid.toFixed(3)}、成 ${grown.toFixed(3)}`);
  assert.ok(kid <= grown * 1.5, `幼 ${kid} 成 ${grown}`);
});

test('诊断：粮食与成交体量（只报量）', async (t) => {
  const { trades } = await world();
  const volume = {};
  for (const r of trades) for (const l of r.legs) if (!coin(l.resource)) volume[l.resource] = (volume[l.resource] ?? 0) + l.qty;
  t.diagnostic(`成交件数 ${JSON.stringify(volume)}`);
});
