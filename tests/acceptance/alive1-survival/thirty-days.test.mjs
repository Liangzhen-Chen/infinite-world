// ALIVE-1 硬验收：已落地的 752 名居民加化身（共 753 人）纯无 AI 真实过 30 天。真实开局、真实原语，不 mock，不替居民下指令；化身由玩家用正式动作喝水吃饭睡觉。
// “活过 30 天”本身证明不了吃过饭（按体脂推算只有 1 人会在 30 天内饿死），所以另核：人人有吃喝睡事件、储备没怎么动、水和能量逐人对得上账。
// 守住的：居民 0 死亡；守恒 0 违例；水源扣减与取水一致；逐人的水账误差 2% 以内（体重、年龄随天数略变）；储备亏空远低于一口不吃时按公式应有的（同目录 no-food 实测证实那个公式）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { clockMinute } from '../../../server-plugin/kernel/scheduler.mjs';
import { conservationCheck } from '../../../server-plugin/rules/economy/ledger-check.mjs';
import { bodyView } from '../../../server-plugin/rules/body/body.mjs';
import { supplyOf } from '../../../server-plugin/rules/body/edible.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';
import { openWorld, dead, severity, lifeLog } from '../../support/alive1-world.mjs';
import { playAvatarDay, foodlessLedger } from './support.mjs';

const ROOT = testTempRoot('alive1-30d-');
after(() => removeTempRoot(ROOT));
const DAYS = 30;

test('753 人真实过 30 天：人人吃喝睡、没人死、储备没动多少、账对得上', async () => {
  const { g, who, residents } = await openWorld(ROOT);
  assert.equal(residents.length + 1, 753, '752 名已落地居民加化身（人物表另有 2 人住在还没落地的地方，不计）');
  const water0 = new Map(residents.map((id) => [id, g.views.metabolismOf(id).water.base]));
  const perKg = new Map(residents.map((id) => [id, supplyOf(g.engine, g.state, id, 'item_water', 1).get('bneed_water')]));
  const foodless = foodlessLedger(g, residents);
  for (let day = 1; day <= DAYS; day += 1) {
    foodless.day();
    playAvatarDay(g, who);
    assert.equal(g.advance(day * 1440 - clockMinute(g.engine, g.state)).ok, true);
    assert.deepEqual(conservationCheck(g.engine, g.state), [], `第 ${day} 天守恒`);
  }
  const log = lifeLog(g);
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
    const owed = severity(g, id, 'status_thirsty') * bodyView(g.engine, g.state, id).massKg.value * 0.2;
    assert.ok(Math.abs(took + owed - used) / used < 0.02, `${id} 水账：喝 ${took} + 欠 ${owed} 对 用 ${used}`);
  }
});
