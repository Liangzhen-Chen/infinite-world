// ALIVE-1 反例：不发粮。开局第一刻就把所有口粮记入损耗（账本正式入口），别的都不动；居民照样自己找水、睡觉。
// 30 天时储备亏空按公式涨上去（证实 thirty-days 里“一口不吃应有多少”的算法）；推进到超过 60 天，居民真的饿死，死因是储备耗尽，不是渴死。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { clockMinute } from '../../../server-plugin/kernel/scheduler.mjs';
import { conservationCheck } from '../../../server-plugin/rules/economy/ledger-check.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';
import { openWorld, dead, severity, loseStaple, lifeLog } from '../../support/alive1-world.mjs';
import { foodlessLedger } from './support.mjs';

const ROOT = testTempRoot('alive1-nofood-');
after(() => removeTempRoot(ROOT));
const END = 63;

test('不发粮：30 天储备按公式耗下去，推进到第 63 天居民全部饿死（不是渴死）；守恒', async () => {
  const { g, residents } = await openWorld(ROOT);
  assert.ok(loseStaple(g, Object.keys(g.state.accounts)) > 0);
  const foodless = foodlessLedger(g, residents);
  let day = 0;
  const to = (last) => {
    while (day < last) {
      foodless.day();
      day += 1;
      assert.equal(g.advance(day * 1440 - clockMinute(g.engine, g.state)).ok, true);
    }
  };
  to(30);
  const alive = residents.filter((id) => !dead(g, id));
  assert.ok(alive.length > residents.length * 0.95, `30 天不吃大多还活着（${alive.length} 人）：只看存活证明不了吃过饭`);
  for (const id of alive) {
    const want = foodless.of(id);
    assert.ok(Math.abs(severity(g, id, 'status_starving') - want) < 0.05, `${id} 储备亏空 ${severity(g, id, 'status_starving')}，手算 ${want}`);
  }
  assert.equal([...lifeLog(g).values()].some((x) => x.ate > 0), false, '没有人吃到过东西');
  to(END);
  const ends = new Map(g.logBook.entries.filter((e) => e.verb === 'verb_entity_terminated').map((e) => [e.payload.id, e.payload.source]));
  for (const id of residents) assert.equal(ends.get(id), 'status_starving', `${id} 饿死`);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
