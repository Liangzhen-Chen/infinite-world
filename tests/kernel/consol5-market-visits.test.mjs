// 收口五 PR-A 盲审 R4（李白 12-14 治本修复单与消融裁定）：集日不在家与市集之间空转、没有单在手时谁才专程去探市；不设「这场集去过了」的锁，离场之后照样可以再去。
// 真实开局、真实世界数据，不 mock。前提经正式写者在事务里造：账本 post（给货、去货）、状况写者（把需要清零、造口渴）、家人碰面（meetAtHome）、
// 落位原语 move（即刻落位、到场即看见）、规则层 postOffer（居民自己挂单的入口）、当面转述 tell、知情库写者 learn（扑空的记性）。居民拿主意一律走 decide（调度叫醒时的同一入口），
// 断言看他随后手上开始的那件事、和真实推进里他人在哪。地点、人、货一律现找，不写地名、人名、物品名。用例 4 的「手用不了」是内存里的世界数据副本（同 alive1-stow 的造法）。
// 用例 1、3、4 各对着一类「故意改坏必须变红」的破坏（F:/dnd-tmp/consol5a-breaks/EXPECT.tsv 第 16–18 份）；用例 2 守的是「没有锁死」。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { readPath } from '../../server-plugin/kernel/storage.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { canGather, canSupply, hasCraft, putDirection } from '../../server-plugin/rules/act/work-mind.mjs';
import { awake, can } from '../../server-plugin/rules/body/action-capacity.mjs';
import { isMedium, isPiece, lotSpot, openAccount, physicalItemOf, post, takePairs } from '../../server-plugin/rules/economy/ledger.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { householdOf, marketDay, marketOf, meetAtHome, pantryOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { hasMedium, lacksOf } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { atOwnHome } from '../../server-plugin/rules/place/reach.mjs';
import { drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { ASPECT, TALK, VIA, learn, recall, tell } from '../../server-plugin/rules/social/knowing.mjs';
import { homePlaceOf, marketBelief } from '../../server-plugin/rules/social/observer.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { unslowedPieces } from '../../server-plugin/rules/travel/trip.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { openWorld, townOf } from '../support/alive1-world.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { standsUntil } from '../support/offer-window.mjs';

/** @type {string[]} */
const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = async (/** @type {string} */ tag) => { const root = testTempRoot(tag); ROOTS.push(root); return openWorld(root); };

const THIRSTY = 'status_thirsty';
const GENERAL = 'purpose_general';
/** 观察窗口在单程步行之外再留的分钟（出门前归户、装水这几步的工夫）。 */
const SLACK = 60;

const text = (/** @type {unknown} */ v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x));
const ok = (/** @type {any} */ r) => assert.equal(r.ok, true, text(r));
const now = (/** @type {any} */ g) => clockMinute(g.engine, g.state);
const tx = (/** @type {any} */ g, /** @type {(t: unknown) => unknown} */ f) => ok(runTransaction(g.engine, g.state, f));
const here = (/** @type {any} */ g, /** @type {string} */ id) => placeOf(g.engine, g.state, id);
const homeOf = (/** @type {any} */ g, /** @type {string} */ id) => homePlaceOf(g.engine, g.state, id);
const idle = (/** @type {any} */ g, /** @type {string} */ id) => g.state.activities?.[id] === undefined;
/** 此刻醒着、手上没有活动。 */
const freeNow = (/** @type {any} */ g, /** @type {string} */ id) => idle(g, id) && awake(g.engine, g.state, id).ok;
/** 手上那件事里有没有「走去 place」这一步。 */
const towards = (/** @type {any} */ g, /** @type {string} */ id, /** @type {string} */ place) => (g.state.activities?.[id]?.effects ?? []).some((/** @type {any} */ e) => e.op === 'walk' && e.place === place);
/** 走到 place 要几分钟；走不到为 null。 */
const tripTo = (/** @type {any} */ g, /** @type {string} */ id, /** @type {string} */ place) => { try { return walkMinutes(g.engine, g.state, id, place); } catch { return null; } };
const move = (/** @type {any} */ g, /** @type {string} */ subject, /** @type {string} */ to) => { ok(g.submitProposal({ effects: [{ op: 'move', subject, to }] })); assert.equal(here(g, subject), to, `前提：${subject} 落位到 ${to}`); };
const think = (/** @type {any} */ g, /** @type {string} */ id) => { decide(g.engine, g.state, id, now(g)); };
const known = (/** @type {any} */ g, /** @type {string} */ id, /** @type {string} */ subject, /** @type {string} */ aspect) => recall(g.engine, g.state, id, subject, aspect, now(g));
const resources = (/** @type {any} */ g) => Object.keys(g.engine.vocab.families.resource.entries).sort();
const mediaOf = (/** @type {any} */ g, /** @type {string} */ id) => accountsOf(g.engine, g.state, id).filter((/** @type {any} */ a) => isMedium(g.engine, a.resource) && a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null);

/** 把 id 的各条需要都清零（状况写者）：此刻一条需要都感觉不到，拿主意时走的是「没别的事」那一支。 */
function calm(/** @type {any} */ g, /** @type {string} */ id) {
  tx(g, (t) => {
    for (const c of needCourses(g.engine, g.state, id, now(g))) {
      if (g.state.statuses?.[id]?.[c.row.status] === undefined) addStatus(g.engine, g.state, id, c.row.status, c.row.status, t, now(g));
      setSeverity(g.engine, g.state, id, c.row.status, 0n, t);
    }
  });
}
/** 把一个账户里的 qty 件记入损耗（账本唯一写入口，守恒照核）。 */
const lose = (/** @type {any} */ g, /** @type {any} */ a, /** @type {number} */ qty, /** @type {unknown} */ t) => post(g.engine, g.state, { legs: [{ account: a.account, delta: -qty }, { sink: 'sink_loss', resource: a.resource, qty }], reason: 'verb_take' }, t);
/** 经开局来源给 who 随身记 qty 件 res（散货）；返回账户串。 */
function grant(/** @type {any} */ g, /** @type {string} */ who, /** @type {string} */ res, /** @type {number} */ qty) {
  let account = '';
  const carried = accountsOf(g.engine, g.state, who).find((/** @type {any} */ a) => a.resource === res && lotSpot(g.engine, g.state, a.account) === null && !isPiece(g.engine, a.account));
  tx(g, (t) => {
    account = carried?.account ?? openAccount(g.engine, g.state, who, { kind: res }, GENERAL, t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  });
  return account;
}
/** 把 id 随身的交换媒介全去掉：身无分文。 */
function impoverish(/** @type {any} */ g, /** @type {string} */ id) {
  tx(g, (t) => { for (const a of mediaOf(g, id)) lose(g, a, a.balance, t); });
  assert.equal(hasMedium(g.engine, g.state, id), false, '前提：身上没有交换媒介了');
}

/** 筛人的一步：名字与判法。 @param {string} name @param {(r: string) => boolean} fits @returns {[string, (r: string) => boolean]} */
const step = (name, fits) => [name, fits];

/**
 * 按 steps 一步步筛人；返回筛剩的人与每一步剩几个（挑不到人时写进断言信息，看得出卡在哪一步）。
 * @param {string[]} residents @param {Array<[string, (r: string) => boolean]>} steps
 */
function sift(residents, steps) {
  let left = residents;
  /** @type {string[]} */
  const trail = [`共 ${residents.length} 人`];
  for (const [name, fits] of steps) {
    left = left.filter(fits);
    trail.push(`${name} ${left.length}`);
  }
  return { left, trail: trail.join(' → ') };
}

/**
 * 没有单在手、也没有别的事会把他带去市集的人，逐步筛：醒着、手上没事、在自己住处、本聚落有走得到的市集；不记着市集上有接得了的求购；
 * 没听说市集上有人收自己供得上的货；不缺器物（不会去求购）；不是手艺人，但有力气活可干（常住聚落里有他知道的可直取的堆）；手上有钱。
 * 自家有没有余货不在这里筛：挑出来之后给他记上「这些货挑去过、没卖掉」（stalled），他就不为卖货出门。
 * @param {any} g @returns {Array<[string, (r: string) => boolean]>}
 */
const settledSteps = (g) => [
  step('手上没事', (r) => idle(g, r)),
  step('醒着', (r) => awake(g.engine, g.state, r).ok),
  step('在自己住处', (r) => homeOf(g, r) !== null && here(g, r) === homeOf(g, r)),
  step('有走得到的市集', (r) => { const market = marketOf(g.engine, g.state, r); return market !== null && market !== homeOf(g, r) && tripTo(g, r, market) !== null; }),
  step('没记着求购', (r) => known(g, r, String(marketOf(g.engine, g.state, r)), ASPECT.orders) === null),
  step('没听说有人收自己供得上的货', (r) => { const b = marketBelief(g.engine, g.state, r, String(marketOf(g.engine, g.state, r)), now(g)); return b === null || ![...b.bids.keys()].some((res) => canSupply(g.engine, g.state, r, res)); }),
  step('不缺器物', (r) => lacksOf(g.engine, g.state, r).length === 0),
  step('带着钱', (r) => hasMedium(g.engine, g.state, r)),
  step('有力气活可干', (r) => canGather(g.engine, g.state, r)),
  step('不是手艺人', (r) => !hasCraft(g.engine, g.state, r)),
];

/** 给 id 记上「自家有富余的这几样货，挑去市集过、没卖掉」（知情库 stall 面，余量照此刻的富余记）：这场集他不再为卖货出门。 */
function stalled(/** @type {any} */ g, /** @type {string} */ id, /** @type {string} */ market) {
  const pantry = pantryOf(g.engine, g.state, id, now(g));
  const left = Object.fromEntries([...pantry.stock.keys()].sort().flatMap((res) => (pantry.spare(res) > 0n ? [[res, String(pantry.spare(res))]] : [])));
  if (Object.keys(left).length > 0) tx(g, (t) => learn(g.engine, g.state, id, market, ASPECT.stall, { v: left, at: now(g), got: now(g), via: VIA.did, n: 0 }, t));
}

const massOf = (/** @type {any} */ g, /** @type {string} */ res) => Number(dim(g.engine, null, 'item', String(physicalItemOf(g.engine, res)), 'massKg').value);
/** 这种资源今天能不能经开局来源直接入账（rules.economyLedger.budget 的窗口：不限量、今天在窗口内）；夹具给货只走这样的资源。 */
function grantable(/** @type {any} */ g, /** @type {string} */ res) {
  const w = Object(Object(ruleValue(g.engine.docData, 'economyLedger', 'budget'))[res]).src_genesis;
  const day = Math.floor(now(g) / 1440);
  return w !== undefined && w.limit === null && w.activeFromDay <= day && day <= w.activeToDay;
}
/** r 吃用得上、今天能入账的散货里，一件最重的那一种（同样重按代号）；没有为 undefined。 */
function rationFor(/** @type {any} */ g, /** @type {string} */ r) {
  const courses = needCourses(g.engine, g.state, r, now(g));
  return resources(g).filter((res) => grantable(g, res) && !isMedium(g.engine, res) && physicalItemOf(g.engine, res) !== null && !takePairs(g.engine).some((/** @type {any} */ t) => t.product === res)
    && courses.some((c) => pieceRelief(g.engine, g.state, r, String(physicalItemOf(g.engine, res)), c) > 0n))
    .sort((x, y) => massOf(g, y) - massOf(g, x) || (x < y ? -1 : 1))[0];
}
/** 此刻也在 r 住处的一位家人；没有为 undefined。 */
const kinAt = (/** @type {any} */ g, /** @type {string} */ r) => householdOf(g.engine, g.state, r).members.find((/** @type {string} */ m) => m !== r && here(g, m) === homeOf(g, r) && atOwnHome(g.engine, g.state, m));
/** 在家闲着的人（用例 3、4 的起点）：手上没事、醒着、在自己住处、本聚落有走得到的市集、有家户。 @param {any} g @returns {Array<[string, (r: string) => boolean]>} */
const atHomeSteps = (g) => [
  step('手上没事', (r) => idle(g, r)),
  step('醒着', (r) => awake(g.engine, g.state, r).ok),
  step('在自己住处', (r) => homeOf(g, r) !== null && here(g, r) === homeOf(g, r)),
  step('有走得到的市集', (r) => { const market = marketOf(g.engine, g.state, r); return market !== null && market !== homeOf(g, r) && tripTo(g, r, market) !== null; }),
  step('有家户', (r) => householdOf(g.engine, g.state, r).house !== null),
];

/** 从此刻起够他走到市集的工夫里（单程步行 + SLACK；人已在路上就等这一趟走完），他到没到市集。 */
function reaches(/** @type {any} */ g, /** @type {string} */ id, /** @type {string} */ market, /** @type {number} */ trip) {
  let until = now(g) + trip + SLACK;
  for (;;) {
    if (here(g, id) === market) return true;
    if (now(g) >= until) return false;
    if (towards(g, id, market)) until = Math.max(until, Number(readPath(g.state, g.engine.P.activities_due(id)) ?? 0) + 1);
    ok(g.advance(1));
  }
}
/** 从此刻起 minutes 分钟里他始终没有动身去市集、人也不在市集上（逐分钟看）。 */
function neverHeads(/** @type {any} */ g, /** @type {string} */ id, /** @type {string} */ market, /** @type {number} */ minutes, /** @type {string} */ what) {
  const until = now(g) + minutes;
  for (;;) {
    assert.equal(towards(g, id, market) || here(g, id) === market, false, `${what}（第 ${now(g)} 分钟：${text(g.state.activities?.[id]?.effects ?? null)}）`);
    if (now(g) >= until) return;
    ok(g.advance(1));
  }
}
/** 等他手上的事做完（至多 minutes 分钟）。 */
function rest(/** @type {any} */ g, /** @type {string} */ id, /** @type {number} */ minutes) {
  for (let i = 0; i < minutes && !idle(g, id); i += 1) ok(g.advance(1));
  assert.equal(idle(g, id), true, `前提：${minutes} 分钟里等得到他手上没事`);
}

/**
 * 首个集日开集前 1 分钟挑出两个 settled 的人（都带着钱），需要清零；broke 为真时把头一个的钱去掉。再跨入开集那一分钟（调度此刻叫醒闲着的居民，他们自己拿主意）。
 * @param {string} tag @param {boolean} broke
 */
async function atOpening(tag, broke) {
  const { g, residents } = await open(tag);
  ok(g.advance(marketDay(g.engine, 0).next - 1 - now(g)));
  // 离市集最近的那一个（同样近按代号），再取同一个聚落、认同一处市集的另一个：一场集的白天里走得完下面几趟。
  const far = (/** @type {string} */ r) => Number(tripTo(g, r, String(marketOf(g.engine, g.state, r))));
  const { left, trail } = sift(residents, settledSteps(g));
  const fits = [...left].sort((x, y) => far(x) - far(y) || (x < y ? -1 : 1));
  const first = fits[0];
  const second = first === undefined ? undefined : fits.find((r) => r !== first && marketOf(g.engine, g.state, r) === marketOf(g.engine, g.state, first) && townOf(g, r) === townOf(g, first));
  assert.ok(first !== undefined && second !== undefined, `前提：找得到同一个聚落里两个这样的人（${trail}；同镇同市集的另一个 ${second === undefined ? '没有' : '有'}）`);
  const id = String(first);
  const other = String(second);
  const market = String(marketOf(g.engine, g.state, id));
  for (const r of [id, other]) { calm(g, r); stalled(g, r, market); }
  if (broke) impoverish(g, id);
  const trip = Number(tripTo(g, id, market));
  ok(g.advance(1));
  assert.equal(marketDay(g.engine, now(g)).open, true, '前提：开集了');
  for (const r of [id, other]) think(g, r);
  return { g, residents, id, other, market, trip };
}

/** 他供得上的一种货（零技能直取；他不是手艺人，没有做得成的配方）。 */
function suppliable(/** @type {any} */ g, /** @type {string} */ id) {
  const res = resources(g).find((r) => canSupply(g.engine, g.state, id, r));
  assert.ok(res, '前提：本聚落有他直接取得到的货');
  return String(res);
}
/** 一个醒着、手上没事的别人（不在 except 里；needsMoney 为真时还得带着钱）。 */
function someoneFree(/** @type {any} */ g, /** @type {string[]} */ residents, /** @type {string[]} */ except, /** @type {boolean} */ needsMoney) {
  const who = residents.find((r) => !except.includes(r) && freeNow(g, r) && here(g, r) !== null && (!needsMoney || mediaOf(g, r).some((/** @type {any} */ a) => a.balance >= 1)));
  assert.ok(who, '前提：找得到一个醒着、手上没事的别人');
  return String(who);
}
/** 市集上真的有人求购 res：一个带钱的人落位到市集，经规则层挂一张拿钱收 5 件的单（居民自己挂单的入口）。返回买主。 */
function bidAtMarket(/** @type {any} */ g, /** @type {string[]} */ residents, /** @type {string[]} */ except, /** @type {string} */ market, /** @type {string} */ res) {
  const buyer = someoneFree(g, residents, except, true);
  if (here(g, buyer) !== market) move(g, buyer, market);
  tx(g, (t) => {
    const from = mediaOf(g, buyer)[0].account;
    const wantTo = accountsOf(g.engine, g.state, buyer).find((/** @type {any} */ a) => a.resource === res && a.purpose === GENERAL && lotSpot(g.engine, g.state, a.account) === null && !isPiece(g.engine, a.account))?.account
      ?? openAccount(g.engine, g.state, buyer, { kind: res }, GENERAL, t);
    postOffer(g.engine, g.state, { from, qty: 1, wantTo, wantQty: 5, expiresAtMinute: standsUntil(g) }, t);
  });
  return buyer;
}
/** 有人亲眼在市集上看见了那张求购，走到 listener 跟前当面告诉他（tell：居民之间转述见闻的同一个函数）。 */
function toldOfBid(/** @type {any} */ g, /** @type {string[]} */ residents, /** @type {string[]} */ except, /** @type {string} */ market, /** @type {string} */ res, /** @type {string} */ listener) {
  const teller = someoneFree(g, residents, except, false);
  move(g, teller, market);
  assert.ok(Object.hasOwn(Object(Object(known(g, teller, market, ASPECT.market)?.v).bids), res), '前提：转述的人到场亲眼看见了这张求购');
  move(g, teller, String(here(g, listener)));
  tx(g, (t) => tell(g.engine, g.state, teller, listener, now(g), TALK.kin, t));
  const heard = known(g, listener, market, ASPECT.market);
  assert.deepEqual([heard?.via, Object.hasOwn(Object(Object(heard?.v).bids), res)], ['told', true], '前提：他听说了市集上有人求购这种货');
  return teller;
}

// ── 一、没有单在手时谁才专程去探市（破坏：把探市条件放回「手艺人或有力气活可干」） ──

test('1 探市分层：有钱、没手艺、没听说有人收的闲人，集日不去空集市站着；同样处境、身无分文的人照样去碰零活。接活不看贫富——有钱人到场看见有人求购他取得到的货，照样记下、动身去取；听人说起集上有人收，也会专程去', async () => {
  // 对照先行：同一个人、同一处境，只是身上没钱——开集就出门，走到市集。
  const poor = await atOpening('c5-visit-poor-', true);
  assert.deepEqual([hasCraft(poor.g.engine, poor.g.state, poor.id), canGather(poor.g.engine, poor.g.state, poor.id), hasMedium(poor.g.engine, poor.g.state, poor.id)], [false, true, false], '前提：不是手艺人、有力气活可干、身无分文');
  assert.equal(reaches(poor.g, poor.id, poor.market, poor.trip), true, '身无分文的人：集日去市集碰零活');

  const { g, residents, id, other, market, trip } = await atOpening('c5-visit-rich-', false);
  assert.equal(id, poor.id, '前提：两局挑到的是同一个人');
  for (const r of [id, other]) assert.deepEqual([hasCraft(g.engine, g.state, r), canGather(g.engine, g.state, r), hasMedium(g.engine, g.state, r)], [false, true, true], '前提：不是手艺人、有力气活可干、手上有钱');
  // 有钱闲人集日在家：够走一趟的工夫里两个人都没动身。
  for (const r of [id, other]) assert.equal(towards(g, r, market), false, `开集那一刻没有动身：${text(g.state.activities?.[r]?.effects ?? null)}`);
  neverHeads(g, id, market, trip + SLACK, '有钱、没手艺、没听说有人收：集日不去空集市');
  assert.equal(here(g, other) === market || towards(g, other, market), false, '另一个也没去');
  assert.equal(marketDay(g.engine, now(g)).open, true, '前提：还在集上');

  // 在场看见：市集上真有人求购他取得到的货；他人到了市集（即刻落位）——有钱也照样记下这张求购，下一步是去取货，不是站着。
  const res = suppliable(g, id);
  assert.equal(canSupply(g.engine, g.state, other, res), true, '前提：另一个人也取得到这种货');
  const buyer = bidAtMarket(g, residents, [id, other], market, res);
  rest(g, id, SLACK);
  move(g, id, market);
  calm(g, id);
  think(g, id);
  assert.ok(Object.hasOwn(Object(known(g, id, market, ASPECT.orders)?.v), res), `到场看见有人求购：记下了（${text(known(g, id, market, ASPECT.orders)?.v ?? null)}）`);
  const step = g.state.activities?.[id]?.effects?.[0];
  assert.ok(step !== undefined && ['walk', 'take'].includes(step.op), `接着就去备货：${text(g.state.activities?.[id]?.effects ?? null)}`);
  if (step.op === 'walk') assert.ok(step.place !== market && drawnAt(g.engine, g.state, step.place).some((/** @type {any} */ d) => d.product === res), `走去的是取得到这种货的地方：${text(step)}`);

  // 闻讯：另一个有钱闲人还在别处；有人从集上来，当面告诉他集上有人收这种货——他这才专程去。
  rest(g, other, SLACK);
  calm(g, other);
  think(g, other);
  assert.equal(towards(g, other, market) || here(g, other) === market, false, '前提：听说之前他不去');
  rest(g, other, SLACK);
  toldOfBid(g, residents, [id, other, buyer], market, res, other);
  calm(g, other);
  think(g, other);
  assert.equal(reaches(g, other, market, Number(tripTo(g, other, market))), true, '听说集上有人收他取得到的货：专程去');
});

// ── 二、到了集上不空转，离场之后照样可以再去（不设「这场集去过了」的锁；李白 12-14 消融裁定） ──

test('2 不空转也不锁死：身无分文的人开集去了市集，集上没有他接得了的活——没有身体的事叫他走的一个钟头里，他到市集至多两回（头一回，和回家放下该归户的货之后那一回），末了人在集上待着；回家喝了水（真喝到了），同一场集里又去了市集', async () => {
  const { g, id, market, trip } = await atOpening('c5-visit-again-', true);
  assert.equal(reaches(g, id, market, trip), true, '前提：身无分文的人开集去了市集');
  assert.equal(known(g, id, market, ASPECT.orders), null, '前提：集上没有他接得了的求购');
  // 一个钟头里需要一直清零（没有吃喝睡叫他走）：数他到市集的回数。空着手的人在两头之间来回跑的话，这里会是很多回。
  let arrivals = 1;
  let was = true;
  for (let i = 0; i < SLACK; i += 1) {
    calm(g, id);
    ok(g.advance(1));
    const at = here(g, id) === market;
    if (at && !was) arrivals += 1;
    was = at;
  }
  assert.ok(arrivals <= 2, `没有身体的事叫他走：到市集 ${arrivals} 回（至多两回）`);
  rest(g, id, SLACK);
  assert.equal(here(g, id), market, '末了人在集上待着');
  assert.equal(marketDay(g.engine, now(g)).open, true, '前提：还在集上');
  // 离场喝水：人回到家（即刻落位），渴了——他自己找水喝（真喝到了）；喝完，同一场集里又去了市集（没有被「去过了」锁在家里）。
  const home = String(homeOf(g, id));
  move(g, id, home);
  calm(g, id);
  const mark = g.logBook.base + g.logBook.entries.length;
  tx(g, (t) => {
    if (g.state.statuses?.[id]?.[THIRSTY] === undefined) addStatus(g.engine, g.state, id, THIRSTY, THIRSTY, t, now(g));
    setSeverity(g.engine, g.state, id, THIRSTY, 90000000n, t);
  });
  think(g, id);
  const drank = () => g.logBook.entries.slice(Math.max(mark - g.logBook.base, 0)).some((/** @type {any} */ e) => e.verb === 'verb_consume' && e.payload.subject === id);
  for (let i = 0; i < 4 * SLACK && !drank(); i += 1) ok(g.advance(1));
  assert.equal(drank(), true, '前提：他喝到水了');
  assert.equal(marketDay(g.engine, now(g)).open, true, '前提：还在集上');
  assert.equal(reaches(g, id, market, Number(tripTo(g, id, market)) + 2 * SLACK), true, '喝完水：同一场集里又去了市集');
});

// ── 三、不为拿不到的余货在家与市集之间折返（破坏：回家取货前不核家里有没有拿得到的） ──

/**
 * 开局当下（不是集日）：挑一个此刻醒着、手上没事、在自己住处、有家人也在家的人 p，与他吃用得上、今天能入账的一种货 x（他自己供不上这种货：看见有人求购不会去备货）。
 * p 随身的吃用散货都去掉（有富余的带着会直接挑去卖，别的带着会为归户回家——都是另外的路）。返回这一户的读口：spare() 此刻 p 眼里自家有富余的货，
 * strip(keep) 把 p 身上与家户名下有富余的散货去掉（keep 这一种留着）。
 */
async function household(/** @type {string} */ tag) {
  const { g, residents } = await open(tag);
  assert.equal(marketDay(g.engine, now(g)).open, false, '前提：不是集日');
  const { left, trail } = sift(residents, [...atHomeSteps(g), step('有家人也在家', (r) => kinAt(g, r) !== undefined), step('有吃用得上、今天能入账的货', (r) => rationFor(g, r) !== undefined),
    step('这种货他自己供不上', (r) => !canSupply(g.engine, g.state, r, String(rationFor(g, r))))]);
  const p = left[0];
  assert.ok(p !== undefined, `前提：找得到在家、有家人也在家的人（${trail}）`);
  const kin = String(kinAt(g, p));
  const x = String(rationFor(g, p));
  const { house } = householdOf(g.engine, g.state, p);
  tx(g, (t) => { for (const a of accountsOf(g.engine, g.state, p).filter((/** @type {any} */ b) => b.balance > 0 && lotSpot(g.engine, g.state, b.account) === null && !isPiece(g.engine, b.account)
    && !isMedium(g.engine, b.resource) && physicalItemOf(g.engine, b.resource) !== null && !takePairs(g.engine).some((/** @type {any} */ pair) => pair.product === b.resource))) lose(g, a, a.balance, t); });
  const spare = () => { const pantry = pantryOf(g.engine, g.state, p, now(g)); return [...pantry.stock.keys()].filter((res) => pantry.spare(res) > 0n).sort(); };
  const strip = (/** @type {string | null} */ keep) => {
    const gone = spare().filter((res) => res !== keep);
    tx(g, (t) => { for (const holder of [p, String(house)]) for (const lot of accountsOf(g.engine, g.state, holder).filter((/** @type {any} */ b) => gone.includes(b.resource) && b.balance > 0 && !isPiece(g.engine, b.account))) lose(g, lot, lot.balance, t); });
  };
  return { g, residents, p, kin, x, house: String(house), home: String(homeOf(g, p)), market: String(marketOf(g.engine, g.state, p)), spare, strip };
}
/**
 * 集上有人求购 x（不是集日，可他记得集上有人要——平日挑货去卖凭的就是这个见闻）；p 离家：与在家的家人碰面、看一眼家里（出门那一刻做的同一件事），
 * 随即落位到市集（到场亲眼看见那张求购），需要清零。
 */
function toMarket(/** @type {any} */ g, /** @type {string[]} */ residents, /** @type {string} */ p, /** @type {string} */ kin, /** @type {string} */ market, /** @type {string} */ x) {
  bidAtMarket(g, residents, [p, kin], market, x);
  tx(g, (t) => meetAtHome(g.engine, g.state, p, now(g), true, t));
  move(g, p, market);
  calm(g, p);
  assert.ok(Object.keys(Object(Object(known(g, p, market, ASPECT.market)?.v).bids)).length > 0, '前提：他记得集上有人求购');
}

test('3 不为拿不到的余货折返：自家的富余在家人身上、家里一件都没放着——人在市集上不掉头回家取，连着拿两回主意都不动身。家里放着、可身上已经背到一件都加不动，同样不回；背得动了才回去取', async () => {
  // 甲：这种货全在家人身上（给家人随身记上一大批），家里与 p 身上一件有富余的货都没有。
  const a = await household('c5-visit-kin-');
  grant(a.g, a.kin, a.x, 2000);
  assert.ok(a.spare().includes(a.x), `前提：p 眼里自家这种货有富余（${text(a.spare())}）`);
  a.strip(null);
  assert.ok(a.spare().includes(a.x), '前提：全户的账上这种货仍有富余（都在家人身上）');
  assert.deepEqual(a.spare().filter((res) => [a.p, a.house].some((holder) => accountsOf(a.g.engine, a.g.state, holder).some((/** @type {any} */ b) => b.resource === res && b.balance > 0))), [], '前提：有富余的货，p 身上与家里一件都没有');
  toMarket(a.g, a.residents, a.p, a.kin, a.market, a.x);
  assert.ok(pantryOf(a.g.engine, a.g.state, a.p, now(a.g)).spare(a.x) > 0n, '前提：人到了市集，仍记着自家这种货有富余');
  for (const round of [1, 2]) {
    think(a.g, a.p);
    assert.equal(towards(a.g, a.p, a.home), false, `第 ${round} 回拿主意：富余在家人身上，不掉头回家取（${text(a.g.state.activities?.[a.p]?.effects ?? null)}）`);
    assert.equal(idle(a.g, a.p), true, `前提：他在市集上没有别的事（${text(a.g.state.activities?.[a.p]?.effects ?? null)}）`);
  }

  // 乙：p 自己带回一批这种货、放在了家里（真实的存放原语，花它该花的工夫）；之后身上背到一件都加不动（背着一大批钱）。
  const b = await household('c5-visit-heavy-');
  assert.equal(b.p, a.p, '前提：两局挑到的是同一个人');
  const lot = grant(b.g, b.p, b.x, 200);
  const { minutes } = Object(ruleValue(b.g.engine.docData, 'social', 'stow'));
  ok(b.g.submitProposal({ effects: [{ op: 'stow', actor: b.p, account: lot, qty: 200, direction: putDirection(b.g.engine) }, { op: 'time', minutes: Number(minutes) }] }));
  rest(b.g, b.p, SLACK);
  assert.ok(accountsOf(b.g.engine, b.g.state, b.p).some((/** @type {any} */ l) => l.resource === b.x && l.balance > 0 && lotSpot(b.g.engine, b.g.state, l.account) !== null), '前提：这种货放在家里了');
  assert.deepEqual([here(b.g, b.p), marketDay(b.g.engine, now(b.g)).open], [b.home, false], '前提：人还在家，不是集日');
  assert.ok(b.spare().includes(b.x), `前提：p 眼里自家这种货有富余（${text(b.spare())}）`);
  // 别的有富余的货都去掉，家里只剩这一种可拿；他随身也不带这种货。
  b.strip(b.x);
  assert.deepEqual(b.spare().filter((res) => [b.p, b.house].some((holder) => accountsOf(b.g.engine, b.g.state, holder).some((/** @type {any} */ l) => l.resource === res && l.balance > 0))), [b.x], '前提：有富余、家里又放着的只有这一种');
  assert.equal(accountsOf(b.g.engine, b.g.state, b.p).some((/** @type {any} */ l) => l.resource === b.x && l.balance > 0 && lotSpot(b.g.engine, b.g.state, l.account) === null), false, '前提：他随身不带这种货');
  const coin = resources(b.g).filter((res) => isMedium(b.g.engine, res) && physicalItemOf(b.g.engine, res) !== null && grantable(b.g, res) && massOf(b.g, res) > 0).sort((x, y) => massOf(b.g, y) - massOf(b.g, x) || (x < y ? -1 : 1))[0];
  assert.ok(coin, '前提：有带分量、今天能入账的实物交换媒介');
  // 一次加 5 千克的钱，加到再背一件这种货就要走慢为止（人还走得动）。
  const each = Math.max(1, Math.ceil(5 / massOf(b.g, String(coin))));
  let load = 0;
  let purse = '';
  for (let i = 0; i < 400 && unslowedPieces(b.g.engine, b.g.state, b.p, massOf(b.g, b.x), 1) >= 1; i += 1) { purse = grant(b.g, b.p, String(coin), each); load += each; }
  assert.equal(unslowedPieces(b.g.engine, b.g.state, b.p, massOf(b.g, b.x), 1), 0, `前提：再背一件这种货就走慢了（加了 ${load} 件钱）`);
  assert.ok(tripTo(b.g, b.p, b.market) !== null, '前提：人还走得动');
  toMarket(b.g, b.residents, b.p, b.kin, b.market, b.x);
  assert.ok(pantryOf(b.g.engine, b.g.state, b.p, now(b.g)).spare(b.x) > 0n, '前提：人到了市集，仍记着自家这种货有富余');
  think(b.g, b.p);
  assert.equal(towards(b.g, b.p, b.home), false, `一件都背不动：不回家取（${text(b.g.state.activities?.[b.p]?.effects ?? null)}）`);
  assert.equal(idle(b.g, b.p), true, `前提：他在市集上没有别的事（${text(b.g.state.activities?.[b.p]?.effects ?? null)}）`);
  // 对照：把那一大批钱去掉——背得动了，家里又确有这种货：回去取。
  tx(b.g, (t) => lose(b.g, { account: purse, resource: String(coin) }, load, t));
  assert.ok(unslowedPieces(b.g.engine, b.g.state, b.p, massOf(b.g, b.x), 1) >= 1, '前提：背得动一件了');
  think(b.g, b.p);
  assert.equal(towards(b.g, b.p, b.home), true, `家里有、背得动：回去取（${text(b.g.state.activities?.[b.p]?.effects ?? null)}）`);
});

// ── 四、带着的货到家放不下就不为归户白跑（破坏：归户回家前不核放不放得下） ──

/** 开一局并选来历（同 openWorld）；handless 给了能力代号即开内存副本：每个身体图里贡献这些能力的部位都改成 0（手用不了）。 */
async function openAt(/** @type {string} */ tag, /** @type {string[] | null} */ handless) {
  if (handless === null) return open(tag);
  const root = testTempRoot(tag);
  ROOTS.push(root);
  /** @type {any} */
  const g = bootRaw((raw) => {
    for (const row of Object.values(tableOfKind(raw, 'body_plan').rows)) for (const part of Object(row).parts) for (const cap of handless) if (part.contributes[cap] !== undefined) part.contributes[cap] = 0;
  }, root);
  const a = g.menu(null).affordances.find((/** @type {any} */ x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((/** @type {unknown} */ _, /** @type {number} */ i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  return { g, who: g.menu(null).self.subject, residents: Object.keys(g.state.minds).sort() };
}
/**
 * 开局当下（不是集日）：挑一个在家闲着、有一种吃用得上又今天能入账的货而且这种货自家还不够边际的人，给他随身记上 3 件这种货（该归户的货），即刻落位到市集，需要清零。
 * @param {string} tag @param {string[] | null} handless
 */
async function carryingHome(tag, handless) {
  const { g, residents } = await openAt(tag, handless);
  assert.equal(marketDay(g.engine, now(g)).open, false, '前提：不是集日（没有别的事会带他去哪儿）');
  const { left, trail } = sift(residents, [...atHomeSteps(g), step('有吃用得上、今天能入账的货', (r) => rationFor(g, r) !== undefined),
    step('这种货自家还不够边际', (r) => pantryOf(g.engine, g.state, r, now(g)).short(String(rationFor(g, r))))]);
  const p = left[0];
  assert.ok(p !== undefined, `前提：找得到在家、有这样一种货且自家还不够边际的人（${trail}）`);
  const x = String(rationFor(g, p));
  const home = String(homeOf(g, p));
  const market = String(marketOf(g.engine, g.state, p));
  grant(g, p, x, 3);
  const carried = accountsOf(g.engine, g.state, p).filter((/** @type {any} */ a) => a.resource === x && lotSpot(g.engine, g.state, a.account) === null).reduce((/** @type {number} */ n, /** @type {any} */ a) => n + a.balance, 0);
  assert.ok(BigInt(carried) > pantryOf(g.engine, g.state, p, now(g)).spare(x), '前提：他随身带的这种货多过要留在身上挑去卖的富余（有该归户的）');
  move(g, p, market);
  calm(g, p);
  assert.ok(tripTo(g, p, home) !== null, '前提：走得回家');
  return { g, p, x, home, market };
}

test('4 归户不白跑：人在外头、身上带着该归户的货——放得下就回家；手用不了、到家也放不下的，不为它专程回家', async () => {
  // 对照先行：照常的世界里，他没有别的事，动身回家。
  const a = await carryingHome('c5-visit-stow-', null);
  /** @type {string[]} */
  const caps = Object(ruleValue(a.g.engine.docData, 'social', 'stow')).capabilities;
  assert.deepEqual(caps.map((cap) => can(a.g.engine, a.g.state, a.p, cap).ok), caps.map(() => true), '前提：他做得了存放要的动作');
  think(a.g, a.p);
  assert.equal(towards(a.g, a.p, a.home), true, `带着该归户的货、放得下：回家（${text(a.g.state.activities?.[a.p]?.effects ?? null)}）`);
  // 手用不了的世界副本：同一个人、同样带着这 3 件——存放做不成，到了家也放不下；不为它回家，手上没有别的事。
  const b = await carryingHome('c5-visit-nostow-', caps);
  assert.equal(b.p, a.p, '前提：两局挑到的是同一个人');
  assert.deepEqual([awake(b.g.engine, b.g.state, b.p).ok, ...caps.map((cap) => can(b.g.engine, b.g.state, b.p, cap).ok)], [true, ...caps.map(() => false)], '前提：他醒着，但做不了存放要的动作');
  think(b.g, b.p);
  assert.equal(towards(b.g, b.p, b.home), false, `到家也放不下：不为归户白跑一趟（${text(b.g.state.activities?.[b.p]?.effects ?? null)}）`);
  assert.equal(idle(b.g, b.p), true, `他手上没有别的事（${text(b.g.state.activities?.[b.p]?.effects ?? null)}）`);
});
