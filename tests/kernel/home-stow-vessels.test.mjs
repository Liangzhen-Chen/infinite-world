// 到家安顿（李白线 11）：在自己住处、定下去睡或没事可做的人，把随身的锅罐连里面的水放下，有家户的交给家户；放下后水照常喝得着、拿得起。
// 真实开局的居民与化身；锅罐用 stow 原语从家里拿上身，多给的罐与水经正式账本写者。
// 手算：锅 1.5 kg、陶罐 0.6 kg、水 1 件 1 g；锅装 3000 件、罐装 1500 件。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { lotSpot, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { householdOf, marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { ASPECT, VIA, witness } from '../../server-plugin/rules/social/knowing.mjs';
import { loadOf } from '../../server-plugin/rules/body/load.mjs';
import { atHand } from '../../server-plugin/rules/place/reach.mjs';
import { placeOf, zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { unslowedPieces } from '../../server-plugin/rules/travel/trip.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { perceivedAt8 } from '../../server-plugin/rules/status/urge.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { openWorld, rowsOf } from '../support/alive1-world.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const POT = 'res_cooking_pot';
const JAR = 'res_clay_pot';
const WATER = 'res_water';
const OATS = 'res_oats';
const NEEDS = ['status_hungry', 'status_salt_deficit', 'status_sleepy', 'status_thirsty'];
const now = (g) => clockMinute(g.engine, g.state);
const tx = (g, f) => { const r = runTransaction(g.engine, g.state, f); assert.equal(r.ok, true, JSON.stringify(r)); };

const open = async (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return openWorld(root); };
/** 开局挑一个在自己住处、手上没事、家里放着锅罐的居民；一锅两罐拿上身，各条需要清零。 */
async function boot(tag, accept = (/** @type {any} */ _g, /** @type {string} */ _r) => true) {
  const { g, residents } = await open(tag);
  const stored = (r, resource) => atHand(g.engine, g.state, r).filter((x) => x.includes(`/${resource}/`) && !x.startsWith(`${r}/`));
  const who = residents.find((r) => g.state.activities?.[r] === undefined && placeOf(g.engine, g.state, r) === rowsOf(g)[r].homePlace
    && householdOf(g.engine, g.state, r).house !== null && stored(r, POT).length > 0 && stored(r, JAR).length > 0 && marketOf(g.engine, g.state, r) !== null && accept(g, r));
  assert.ok(who, '前提：找得到这样的居民');
  const house = householdOf(g.engine, g.state, who).house;
  for (const account of [...stored(who, POT), ...stored(who, JAR)]) {
    const r = g.submitProposal({ effects: [{ op: 'stow', actor: who, account, qty: lots(g, house, account.split('/')[2]).find((x) => x.account === account).balance, direction: 'stowdir_pick' }] });
    assert.equal(r.ok, true, JSON.stringify(r));
  }
  for (const status of NEEDS) severity(g, who, status, 0);
  return { g, who, house, pots: onBody(g, who, POT), jars: onBody(g, who, JAR) };
}
/** 经账本给一批货（器具来源 src_genesis，水来源 src_take）。 */
function give(g, who, resource, qty) {
  let account = '';
  const water = resource === WATER;
  tx(g, (t) => {
    account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: water ? 'src_take' : 'src_genesis', resource, qty }, { account, delta: qty }], reason: water ? 'verb_take' : 'verb_grant' }, t);
  });
  return account;
}
const lots = (g, holder, resource) => accountsOf(g.engine, g.state, holder).filter((a) => a.resource === resource && a.balance > 0);
const onBody = (g, holder, resource) => lots(g, holder, resource).filter((a) => lotSpot(g.engine, g.state, a.account) === null).reduce((n, a) => n + a.balance, 0);
const downAt = (g, holder, resource, place) => lots(g, holder, resource).filter((a) => lotSpot(g.engine, g.state, a.account) !== null && zoneAt(g.engine, g.state, lotSpot(g.engine, g.state, a.account)) === place).reduce((n, a) => n + a.balance, 0);
const doing = (g, who) => (g.state.activities?.[who]?.effects ?? []).map((e) => e.op);
/** 正在放东西：一条条 stow（与玩家放下同一个原语），末尾是放这几件的工夫。 */
const tidying = (g, who) => { const ops = doing(g, who); return ops.length > 1 && ops.at(-1) === 'time' && ops.slice(0, -1).every((op) => op === 'stow'); };
/** 把手上这件事做到到期那一分钟。 */
const finish = (g, who) => {
  const due = g.state.activities?.[who]?.due;
  assert.ok(due > now(g), `前提：${who} 手上有一件没到期的事`);
  assert.equal(g.advance(due - now(g)).ok, true);
};
const severity = (g, who, status, value) => tx(g, (t) => {
  if (g.state.statuses?.[who]?.[status] === undefined) addStatus(g.engine, g.state, who, status, status, t, now(g));
  setSeverity(g.engine, g.state, who, status, BigInt(Math.round(value * 1e8)), t);
});

test('没事可做的人到家把锅罐连水放下、交给家户；水不再算负重、家里人够得着；之后不再反复拿起放下', async () => {
  const { g, who, house, pots, jars } = await boot('home-stow-idle-');
  const home = placeOf(g.engine, g.state, who);
  give(g, who, WATER, 6000);
  const kg = loadOf(g.engine, g.state, who).carriedKg.value;
  const before = conservationCheck(g.engine, g.state);
  decide(g.engine, g.state, who, now(g));
  assert.equal(tidying(g, who), true, `放东西占一会儿工夫，放完再想：${doing(g, who)}`);
  assert.deepEqual([onBody(g, who, POT), onBody(g, who, JAR), onBody(g, who, WATER)], [pots, jars, 6000], '工夫没花完，货还在身上（与玩家放下一样先花工夫）');
  assert.equal(loadOf(g.engine, g.state, who).carriedKg.value, kg, '还背着');
  finish(g, who);
  assert.deepEqual([onBody(g, who, POT), onBody(g, who, JAR), onBody(g, who, WATER)], [0, 0, 0], '身上不留锅罐和水');
  assert.deepEqual([downAt(g, house, POT, home), downAt(g, house, JAR, home), downAt(g, house, WATER, home)], [pots, jars, 6000], '同一事务归家户、落在家里');
  const gone = kg - loadOf(g.engine, g.state, who).carriedKg.value;
  assert.ok(Math.abs(gone - 1.5 * pots - 0.6 * jars - 6) < 1e-6, `${gone}`);
  assert.deepEqual(conservationCheck(g.engine, g.state), before);
  assert.ok(atHand(g.engine, g.state, who).some((a) => a.includes(`/${WATER}/`) && a.startsWith(`${house}/`)), '在家照常喝得着');
  const stows = () => g.logBook.entries.filter((e) => e.verb === 'verb_stow').length;
  assert.equal(g.advance(10).ok, true);
  const settled = stows();
  assert.equal(g.advance(120).ok, true);
  assert.equal(stows(), settled, '放下之后两小时里没有再挪来挪去');
});

test('从家里提一只罐出门：水跟着罐走，转到本人名下', async () => {
  const { g, who, house } = await boot('home-stow-pick-');
  give(g, who, WATER, 6000);
  decide(g.engine, g.state, who, now(g));
  assert.equal(g.advance(10).ok, true);
  const jar = lots(g, house, JAR).find((x) => lotSpot(g.engine, g.state, x.account) !== null).account;
  const r = g.submitProposal({ effects: [{ op: 'stow', actor: who, account: jar, qty: 1, direction: 'stowdir_pick' }] });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual([onBody(g, who, JAR), onBody(g, who, WATER)], [1, 1500], '一只罐带走 1500 件');
  assert.equal(lots(g, house, WATER).reduce((n, a) => n + a.balance, 0), 4500);
});

test('定下去睡的人在家先放下锅罐，照常入睡', async () => {
  const { g, who, house, pots, jars } = await boot('home-stow-sleep-');
  const home = placeOf(g.engine, g.state, who);
  severity(g, who, 'status_sleepy', 1);
  decide(g.engine, g.state, who, now(g));
  assert.equal(tidying(g, who), true, `先放下（要花工夫），还没睡：${doing(g, who)}`);
  assert.deepEqual([onBody(g, who, POT), onBody(g, who, JAR)], [pots, jars], '工夫没花完，货还在身上');
  finish(g, who);
  assert.deepEqual(doing(g, who), ['sleep'], '放完再拿主意，去睡');
  assert.deepEqual([onBody(g, who, POT), onBody(g, who, JAR), downAt(g, house, POT, home), downAt(g, house, JAR, home)], [0, 0, pots, jars]);
});

test('没有家户的人（化身）放在自己名下的住处地面上', async () => {
  const { g, who } = await open('home-stow-alone-');
  assert.equal(householdOf(g.engine, g.state, who).house, null, '前提：化身没有家户');
  const home = placeOf(g.engine, g.state, who);
  give(g, who, WATER, 1500);
  decide(g.engine, g.state, who, now(g));
  assert.equal(tidying(g, who), true, `${doing(g, who)}`);
  finish(g, who);
  assert.deepEqual([downAt(g, who, POT, home), downAt(g, who, JAR, home), downAt(g, who, WATER, home), onBody(g, who, WATER)], [1, 2, 1500, 0]);
});

test('人在外头不放下', async () => {
  const { g, who, pots, jars } = await boot('home-stow-away-');
  const r = g.submitProposal({ effects: [{ op: 'move', subject: who, to: 'loc_bs' }] });
  assert.equal(r.ok, true, JSON.stringify(r));
  decide(g.engine, g.state, who, now(g));
  assert.deepEqual([onBody(g, who, POT), onBody(g, who, JAR)], [pots, jars]);
});

/** 要挑一小批余粮上市、一路上会渴起来的人：再过去市集一趟的工夫就渴到本人感知点；锅罐都在家里放着，water 件水在其中。 */
async function leaving(tag, water) {
  const { g, who } = await boot(tag);
  const home = placeOf(g.engine, g.state, who);
  if (water > 0) give(g, who, WATER, water);
  for (const a of [POT, JAR].flatMap((r) => lots(g, who, r))) {
    const r = g.submitProposal({ effects: [{ op: 'stow', actor: who, account: a.account, qty: a.balance, direction: 'stowdir_put' }] });
    assert.equal(r.ok, true, JSON.stringify(r));
  }
  assert.deepEqual([onBody(g, who, POT), onBody(g, who, JAR), onBody(g, who, WATER), downAt(g, who, WATER, home)], [0, 0, 0, water], '前提：都放在家里');
  const market = marketOf(g.engine, g.state, who);
  give(g, who, OATS, 1000);
  // 记着市集有人收燕麦（主观知情库 market 面，亲见；李白 12-07 线 6 迁入 minds.demand）。
  tx(g, (t) => witness(g.engine, g.state, who, String(market), ASPECT.market, { bids: { [OATS]: '1' }, asks: {} }, now(g), VIA.saw, false, t));
  const thirst = needCourses(g.engine, g.state, who, now(g)).find((c) => c.row.status === 'status_thirsty');
  const trip = walkMinutes(g.engine, g.state, who, market);
  assert.ok(trip >= 2, `前提：去程 ${trip} 分钟，拿容器那一分钟过后还没渴起来`);
  severity(g, who, 'status_thirsty', Number(perceivedAt8(g.engine, g.state, who, thirst.row) - (thirst.awake * BigInt(trip)) / 1440n) / 1e8);
  return { g, who, market };
}
const first = (g, who) => g.state.activities?.[who]?.effects?.[0] ?? {};

test('身上的水撑得到回来：直接上路，不为没装满的罐绕去打水', async () => {
  const { g, who, market } = await leaving('home-stow-covered-', 0);
  const jar = atHand(g.engine, g.state, who).find((a) => a.startsWith(`${who}/`) && a.includes(`/${JAR}/`));
  assert.equal(g.submitProposal({ effects: [{ op: 'stow', actor: who, account: jar, qty: 1, direction: 'stowdir_pick' }] }).ok, true);
  give(g, who, WATER, 1000);
  decide(g.engine, g.state, who, now(g));
  assert.deepEqual([first(g, who).op, first(g, who).place], ['walk', market]);
});

test('缺水而家里有盛着水的容器：先提盛水的那件（不是账户序在前的空罐），提完直接上路、不打水', async () => {
  const { g, who, market } = await leaving('home-stow-filled-', 1000);
  decide(g.engine, g.state, who, now(g));
  assert.deepEqual([first(g, who).op, first(g, who).account?.split('/')[2]], ['stow', POT], '1000 件按装载次序都在锅里');
  assert.equal(g.advance(1).ok, true);
  assert.equal(onBody(g, who, WATER), 1000);
  assert.deepEqual([first(g, who).op, first(g, who).place], ['walk', market]);
});

/** 同户、同在一处、手上没事的另一个人。 */
const mateOf = (g, who) => householdOf(g.engine, g.state, who).members.find((m) => m !== who && g.state.activities?.[m] === undefined && placeOf(g.engine, g.state, m) === placeOf(g.engine, g.state, who));

test('同屋的人正伸手拿的那件让开：缺水的人不跟着去抢家里盛水的锅', async () => {
  const { g, who, house } = await boot('home-stow-reached-', (w, r) => mateOf(w, r) !== undefined);
  give(g, who, WATER, 1000);
  // 经居民到家安顿用的同一个 stow 原语把锅罐连水交给家户（to 参数；这里不带工夫，不过时间）。
  for (const resource of [POT, JAR]) {
    for (const a of lots(g, who, resource)) {
      const r = g.submitProposal({ effects: [{ op: 'stow', actor: who, account: a.account, qty: a.balance, direction: 'stowdir_put', to: house }] });
      assert.equal(r.ok, true, JSON.stringify(r));
    }
  }
  const pot = lots(g, house, POT).find((a) => lotSpot(g.engine, g.state, a.account) !== null).account;
  assert.equal(downAt(g, house, WATER, placeOf(g.engine, g.state, who)), 1000, '前提：水在家户的锅里');
  const mate = mateOf(g, who);
  assert.equal(startActivity(g.engine, g.state, { actor: mate, effects: [{ op: 'stow', actor: mate, account: pot, qty: 1, direction: 'stowdir_pick' }, { op: 'time', minutes: 1 }] }, mate).ok, true);
  const market = marketOf(g.engine, g.state, who);
  give(g, who, OATS, 1000);
  // 记着市集有人收燕麦（主观知情库 market 面，亲见；李白 12-07 线 6 迁入 minds.demand）。
  tx(g, (t) => witness(g.engine, g.state, who, String(market), ASPECT.market, { bids: { [OATS]: '1' }, asks: {} }, now(g), VIA.saw, false, t));
  const thirst = needCourses(g.engine, g.state, who, now(g)).find((c) => c.row.status === 'status_thirsty');
  const trip = walkMinutes(g.engine, g.state, who, market);
  assert.ok(trip >= 2, `前提：去程 ${trip} 分钟`);
  severity(g, who, 'status_thirsty', Number(perceivedAt8(g.engine, g.state, who, thirst.row) - (thirst.awake * BigInt(trip)) / 1440n) / 1e8);
  decide(g.engine, g.state, who, now(g));
  assert.equal(first(g, who).op, 'stow', `缺水，要先提一件容器：${JSON.stringify(first(g, who))}`);
  assert.notEqual(first(g, who).account, pot, '同屋的人正在拿这口锅，换一件');
});

test('背着锅罐和水挑不动余粮的人：放下以后接着就拿起粮去卖', async () => {
  const { g, who } = await boot('home-stow-sell-');
  const market = marketOf(g.engine, g.state, who);
  const oats = give(g, who, OATS, 400000);
  assert.equal(g.submitProposal({ effects: [{ op: 'stow', actor: who, account: oats, qty: 400000, direction: 'stowdir_put' }] }).ok, true);
  give(g, who, WATER, 6000);
  // 记着市集有人收燕麦（主观知情库 market 面，亲见；李白 12-07 线 6 迁入 minds.demand）。
  tx(g, (t) => witness(g.engine, g.state, who, String(market), ASPECT.market, { bids: { [OATS]: '1' }, asks: {} }, now(g), VIA.saw, false, t));
  assert.equal(unslowedPieces(g.engine, g.state, who, 0.001, 1), 0, `前提：背着这些一件粮也挑不动（${loadOf(g.engine, g.state, who).carriedKg.value} / ${loadOf(g.engine, g.state, who).loadCapacityKg.value}）`);
  decide(g.engine, g.state, who, now(g));
  assert.equal(tidying(g, who), true, `先放下：${doing(g, who)}`);
  assert.equal(g.advance(5).ok, true);
  assert.ok(onBody(g, who, OATS) > 0, '放完就拿起了粮');
});
