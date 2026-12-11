// 线 7 裁定 r4、r6（李白 12-11）：人动身走路或躺下睡觉即收摊（walk、sleep 原语经离场通知撤单：lifecycle/terminate.mjs#notifyAway → economy/offers.mjs#withdrawOffersAway；act/mind.mjs#decideOnce 的 settle 那一回不再对账）。
// 全区零注水实跑 6 天（跨过第 5 天头一个集日，赶集的人来回走），逐 10 分钟核一条不变量：正在走路或睡觉的居民名下没有还作数的摆着的单——
// 不在出门走去市集的那几分钟里往原地挂一张走到就撤的单，也不把单挂在床上过夜。真实开局、只推进时间，不 mock、不注水。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld } from '../support/alive1-world.mjs';

const ROOT = testTempRoot('econ-away-');
after(() => removeTempRoot(ROOT));

test('走路或睡觉的人名下没有摆着的单：全区实跑 6 天逐 10 分钟核', async () => {
  const { g } = await openWorld(ROOT);
  /** 这人此刻正在走路或睡觉（手上那件事的头一条效果）；不是即 null。 */
  const away = (id) => { const op = g.state.activities?.[id]?.effects?.[0]?.op; return op === 'walk' || op === 'sleep' ? op : null; };
  /** 挂过公开单的人。 */
  const posted = new Set();
  /** 挂过公开单、之后被看到在走路或睡觉的人（有他们，这条不变量才不是空话）。 */
  const left = new Set();
  /** 违反的样本（只留头几条）。 */
  const bad = [];
  for (let day = 1; day <= 6; day += 1) {
    for (let t = 0; t < 1440; t += 10) {
      assert.equal(g.advance(10).ok, true, `第 ${day} 天`);
      const now = g.state.clock.minute;
      for (const o of g.state.tradeOffers?.offers ?? []) {
        if (o.replyTo !== null) continue;
        posted.add(o.maker);
        const op = away(o.maker);
        const live = o.status === 'open' && (o.expiresAtMinute === null || o.expiresAtMinute > now);
        if (op !== null && live && bad.length < 10) bad.push({ minute: now, offer: o.id, maker: o.maker, doing: op, place: o.place, createdAtMinute: o.createdAtMinute, expiresAtMinute: o.expiresAtMinute });
      }
      for (const id of posted) if (away(id) !== null) left.add(id);
    }
  }
  assert.ok(posted.size > 0, '前提：这 6 天里有人挂过公开单');
  assert.ok(left.size > 0, '前提：挂过单的人里有人之后去走路或睡觉了');
  assert.deepEqual(bad, [], '走路或睡觉的人名下还摆着单');
});
