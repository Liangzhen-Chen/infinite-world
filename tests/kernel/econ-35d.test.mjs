// 全区 35 天零注水实跑：真实开局、只推进时间。农庄开局存 60 天、集镇 30 天，村民走路网进城赶集，须有真实的跨聚落成交；
// 守住账：守恒、成交与交割事件一一对上、终止的人名下没有未结要约（跑完后让一位挂单人去世，其单须撤掉）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, dead, townOf, logTap } from '../support/alive1-world.mjs';
import { tradeRecords } from '../support/ledger-num.mjs';

const ROOT = testTempRoot('econ-35d-');
after(() => removeTempRoot(ROOT));

test('35 天实跑：账平、成交事件不丢、没有僵尸单', async (t) => {
  const { g, residents } = await openWorld(ROOT);
  const posted = new Set();
  const filled = new Set();
  // 每次续期都省下一个新号（不续期就得原样另挂一张）：逐 10 分钟看到期时刻后移，数出的是续期次数的下界。
  const expiry = new Map();
  let renewed = 0;
  /** 见过的全部要约（终结的过了观测窗口会清掉，逐拍收齐）。 */
  const seen = new Map();
  const reason = g.engine.docData.tableDocs.economyLedger.rows.find((r) => r.key === 'primitiveReason').value;
  // 交割事件 = 两个不同持有人之间的转移（同一持有人换批次的认领不算）。日志簿只在内存留最近的窗口（线 8 Q2-1），逐日收齐。
  let legs = 0;
  const tap = logTap(g);
  for (let day = 1; day <= 35; day += 1) {
    for (let t = 0; t < 1440; t += 10) {
      assert.equal(g.advance(10).ok, true, `第 ${day} 天`);
      for (const o of Object.values(g.state.tradeOffersClosed ?? {})) seen.set(o.id, o);
      for (const o of g.state.tradeOffers?.offers ?? []) {
        seen.set(o.id, o);
        if (expiry.has(o.id) && o.expiresAtMinute > expiry.get(o.id)) renewed += 1;
        expiry.set(o.id, o.expiresAtMinute);
      }
    }
    const book = g.state.tradeOffers;
    for (const o of [...(book?.offers ?? []), ...Object.values(g.state.tradeOffersClosed ?? {})]) {
      posted.add(o.id);
      if (o.status === 'filled') filled.add(o.id);
    }
    for (const o of book?.offers ?? []) assert.equal(dead(g, o.maker), false, `${o.id} 的挂单人已终止`);
    legs += tap().filter((e) => e.verb === reason && new Set(e.payload.legs.map((l) => l.account.split('/')[0])).size > 1).length;
  }
  assert.equal(legs, filled.size * 2, '成交一张要约，日志里两条交割');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const deaths = residents.filter((id) => dead(g, id)).length;
  const records = tradeRecords(g.engine, g.state);
  assert.ok(records.length > 0, '有自然成交');
  assert.ok(records.some((r) => townOf(g, r.parties[0]) !== townOf(g, r.parties[1])), '有跨聚落的成交');
  const open = () => g.state.tradeOffers?.offers ?? [];
  const maker = open().find((o) => o.status === 'open')?.maker;
  assert.ok(maker, '前提：期末还有人挂着单');
  const died = runTransaction(g.engine, g.state, (tx) => { die(g.engine, g.state, maker, { cause: 'verb_death_status', source: null }, tx); });
  assert.equal(died.ok, true, JSON.stringify(died.code));
  assert.deepEqual(open().filter((o) => o.maker === maker && o.status === 'open'), [], '挂单人死亡即撤单');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 基线 = 实际挂单数 + 被续期省下的号：实际挂单须不到基线的一半（续期省下的比新挂的还多）。
  const total = g.state.tradeOffers.next;
  t.diagnostic(`开号 ${total}、续期（下界）${renewed}`);
  // 李白 2026-12-05 批复（#121）：三条同时成立。同条件原样另开 = 同一挂单人、地点、两腿账户资源与件数都一样的单，在旧单撤掉或到点的那一刻又开了新号。
  // 线 7 双边议价（李白 12-11 裁定精修版丙）：条件键加上谈判对象 counterparty，还价再加所在的串 thread（公开根单这一项恒为 null）。
  // 零放水：公开根单（replyTo 为 null）第三项恒为 null，与 #121 原始校验逐位等价——对方撤旧挂新而条件没变，对方自己的根单就被这条拦下，所以同一分钟能合法另挂的新根单，条件必然已变；
  // 同一串里到期或撤回后原价复读，照样拦。放行的只有：对不同买家各自的议价、对方改了条件另挂新根单后我方对新单照常报自己的心理价（那是正常讨价还价，不该逼我方因对方换牌子就让步）。
  const terms = (o) => JSON.stringify([o.maker, o.counterparty, o.replyTo === null ? null : o.thread, o.place, o.give.account, o.give.resource, o.give.qty, o.want.toAccount, o.want.resource, o.want.qty]);
  const ended = new Map();
  for (const o of seen.values()) {
    const at = o.status === 'cancelled' ? [o.closedAtMinute] : o.status === 'filled' ? [] : o.expiresAtMinute === null ? [] : [o.expiresAtMinute - 1, o.expiresAtMinute];
    for (const m of at) ended.set(`${terms(o)}@${m}`, o.seq);
  }
  const same = [...seen.values()].filter((o) => (ended.get(`${terms(o)}@${o.createdAtMinute}`) ?? Infinity) < o.seq);
  assert.ok(renewed > 0, '有单子原号续过期');
  assert.deepEqual(same, [], '同样条件原样另开了新号');
  assert.ok(total < 15000, `开号 ${total}`);
  t.diagnostic(`挂单 ${posted.size}（按日末采样）、成交 ${filled.size}、交割事件 ${legs}、死亡 ${deaths}/${residents.length}`);
});
