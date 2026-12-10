// ALIVE-1 硬验收：已落地的 752 名居民加化身（共 753 人）纯无 AI 真实过 30 天。真实开局、真实原语，不 mock，不替居民下指令；化身由玩家用正式动作喝水吃饭睡觉。
// “活过 30 天”本身证明不了吃过饭（按体脂推算只有 1 人会在 30 天内饿死），所以另核：人人有吃喝睡事件、储备没怎么动、水和能量逐人对得上账。
// 守住的：居民 0 死亡；守恒 0 违例；水源扣减与取水一致；逐人的水账（体重没变的误差 0.001% 以内，变了的 0.05% 以内）；储备亏空远低于一口不吃时按公式应有的（同目录 no-food 实测证实那个公式）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { clockMinute } from '../../../server-plugin/kernel/scheduler.mjs';
import { conservationCheck } from '../../../server-plugin/rules/economy/ledger-check.mjs';
import { bodyView } from '../../../server-plugin/rules/body/body.mjs';
import { supplyOf } from '../../../server-plugin/rules/body/edible.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';
import { openWorld, dead, severity, addLife, logTap } from '../../support/alive1-world.mjs';
import { playAvatarDay, foodlessLedger } from './support.mjs';

const ROOT = testTempRoot('alive1-30d-');
after(() => removeTempRoot(ROOT));
const DAYS = 30;
// 逐人水账的容差，按 30 天实测定（752 名居民）：体重没变的人（老年人）最大误差 0.00006%，体重变了的人最大 0.025%（都是未成年人，体重最多增长 1.06%）。
// 误差的来源：未成年人在长身体，需水量和亏空换算每天随体重变，手算只取首尾两天日需的平均。不是漏水：
// 期末恰在整拍上，没有未结算的亏空，欠的水已算进等式；喝下时就全额记账，胃只管还装得下多少。账本守恒（conservationCheck）每天另核，零容差。
const TOLERANCE = Object.freeze({ sameMass: 1e-5, changedMass: 5e-4 });

test('753 人真实过 30 天：人人吃喝睡、没人死、储备没动多少、账对得上', async () => {
  const { g, who, residents } = await openWorld(ROOT);
  assert.equal(residents.length + 1, 753, '752 名已落地居民加化身（人物表另有 2 人住在还没落地的地方，不计）');
  const water0 = new Map(residents.map((id) => [id, g.views.metabolismOf(id).water.base]));
  const mass0 = new Map(residents.map((id) => [id, bodyView(g.engine, g.state, id).massKg.value]));
  const perKg = new Map(residents.map((id) => [id, supplyOf(g.engine, g.state, id, 'item_water', 1).get('bneed_water')]));
  const foodless = foodlessLedger(g, residents);
  // 吃喝睡逐日累计：日志簿只在内存留最近的窗口（线 8 Q2-1），30 天的事件不会一直都在。
  const log = new Map();
  const tap = logTap(g);
  for (let day = 1; day <= DAYS; day += 1) {
    foodless.day();
    playAvatarDay(g, who);
    assert.equal(g.advance(day * 1440 - clockMinute(g.engine, g.state)).ok, true);
    assert.deepEqual(conservationCheck(g.engine, g.state), [], `第 ${day} 天守恒`);
    addLife(log, tap());
  }
  for (const id of [...residents, who]) {
    assert.equal(dead(g, id), false, `${id} 活着`);
    const x = log.get(id);
    // 吃喝睡都是反复发生的日常，不是偶然一次。
    assert.ok(x.drank >= DAYS / 2 && x.ate >= DAYS / 3 && x.slept >= DAYS / 3, `${id} ${JSON.stringify(x)}`);
  }
  for (const id of residents) {
    const none = foodless.of(id);
    assert.ok(severity(g, id, 'status_starving') < none / 2, `${id} 储备亏空 ${severity(g, id, 'status_starving')}，一口不吃应有 ${none}`);
    assert.ok(severity(g, id, 'status_thirsty') < 0.5, `${id} 没到缺水失能`);
    // 水账：喝进去的 = 30 天消耗 − 期末还欠的（亏空 × 体重 × 0.2）；期初不欠。
    const took = log.get(id).waterKg * perKg.get(id);
    const used = ((water0.get(id) + g.views.metabolismOf(id).water.base) / 2) * DAYS;
    const mass = bodyView(g.engine, g.state, id).massKg.value;
    const owed = severity(g, id, 'status_thirsty') * mass * 0.2;
    const allowed = mass === mass0.get(id) ? TOLERANCE.sameMass : TOLERANCE.changedMass;
    assert.ok(Math.abs(took + owed - used) / used < allowed, `${id} 水账：喝 ${took} + 欠 ${owed} 对 用 ${used}，容差 ${allowed}`);
  }
});
