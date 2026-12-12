// 线 6 派生记忆遗忘后的空指针（act/mind.mjs「为之而去的那条记忆到场时已忘即不记成败」；线 7 PR #139 白居易第 1 轮退修 ②）。
// 场景：居民为缺盐回自己住处（minds.goal = {住处, 缺盐}），路上那条记忆没了——住处放着的盐被用光（经账本损耗去处）、本人记得的「住处能补缺盐」也忘了（知情库唯一写者 learn）；
// 到场拿主意时：不崩、不记成败（不凭空新造一条记忆，也不记一次扑空）。破坏试验：去掉 mind.mjs 那道守卫，这里即 TypeError 变红。
// 真实开局（openWorld），不 mock；居民的去处记录 minds.goal 按 decide 自己写的形状直接写入（同 alive1-perf、trade-activity-integrity 直接写 minds.wake 的先例）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { post } from '../../server-plugin/rules/economy/ledger.mjs';
import { householdOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { ASPECT, keyedAspect, learn, recall } from '../../server-plugin/rules/social/knowing.mjs';
import { homePlaceOf, knownSupplies } from '../../server-plugin/rules/social/observer.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { perceivedAt8 } from '../../server-plugin/rules/status/urge.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld } from '../support/alive1-world.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const SALT = 'res_salt';
const NEED = 'bneed_salt';
const STATUS = 'status_salt_deficit';
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r.code));

test('为之而去的那条记忆到场时已忘：不崩、不记成败', async () => {
  const root = testTempRoot('mind-forgot-');
  ROOTS.push(root);
  const { g, residents } = await openWorld(root);
  const now = () => clockMinute(g.engine, g.state);
  // 一个在自己住处、手上没在忙、有家户的居民。
  const who = residents.find((r) => {
    const home = homePlaceOf(g.engine, g.state, r);
    return home !== null && placeOf(g.engine, g.state, r) === home && g.state.activities?.[r]?.due === undefined && householdOf(g.engine, g.state, r).house !== null;
  });
  assert.ok(who, '前提：有个在家、没在忙、有家户的居民');
  const home = String(homePlaceOf(g.engine, g.state, who));
  const house = String(householdOf(g.engine, g.state, who).house);
  // 让他此刻感觉到缺盐（同 econ-fix-a 设缺盐严重度的写法）。
  ok(runTransaction(g.engine, g.state, (tx) => {
    if (g.state.statuses?.[who]?.[STATUS] === undefined) addStatus(g.engine, g.state, who, STATUS, STATUS, tx, now());
    setSeverity(g.engine, g.state, who, STATUS, 80000000n, tx);
  }));
  const salt = needCourses(g.engine, g.state, who, now()).find((c) => c.row.id === NEED);
  assert.ok(salt && salt.s > 0n && salt.s >= (perceivedAt8(g.engine, g.state, who, salt.row) ?? 0n), '前提：他此刻感觉到缺盐');
  // 路上那条记忆没了：本人与家户名下的盐经账本记入损耗去处；本人记得的「住处能补什么」（tries 面）与「家里放着什么」（goods 面）忘掉。
  ok(runTransaction(g.engine, g.state, (tx) => {
    for (const holder of [who, house]) {
      for (const a of accountsOf(g.engine, g.state, holder).filter((x) => x.resource === SALT && x.balance > 0)) {
        post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: SALT, qty: a.balance }], reason: 'verb_take' }, tx);
      }
    }
    learn(g.engine, g.state, who, home, ASPECT.tries, null, tx);
    learn(g.engine, g.state, who, home, keyedAspect(ASPECT.goods, house), null, tx);
    // 他是为缺盐回的住处（decide 自己写的去处记录形状）。
    writePath(g.state, g.engine.P.minds_goal(who), { place: home, need: NEED }, tx);
  }));
  assert.equal(knownSupplies(g.engine, g.state, who, now())[home]?.[NEED], undefined, '前提：到场时那条记忆已经没了');
  assert.equal(g.state.activities?.[who]?.due, undefined, '前提：他此刻没在忙，会拿主意');
  // 到场拿主意：不崩；住处这一处的成败记忆没有凭空多出缺盐这一条（不新造、不记扑空）。
  assert.doesNotThrow(() => decide(g.engine, g.state, who, now()));
  const tries = recall(g.engine, g.state, who, home, ASPECT.tries, now());
  assert.equal(tries === null ? undefined : Object(tries.v)[NEED], undefined, '不记成败：住处的成败记忆里没有缺盐这一条');
});
