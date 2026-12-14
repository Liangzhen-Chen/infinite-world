// 收口五 PR-A：交易人机同构、主观视野收净、ADMIT_REFUSED 收窄（系统性根因 12-11 病根 4、T1、T2、P3、P4；李白 12-13 定稿规格）。
// 真实引擎、真实世界数据，不 mock。前提由真实入口造：开局走 g.act，居民经真实物化（residentsOf）建出，起始之外的货经真实 post（src_genesis）入账，
// 居民的单经规则层 postOffer / counterOffer / renewOffer / acceptOffer（居民自己用的同一入口，无化身锁）；玩家一律走 g.act 与 offer.* 原语。
// 期望值按规则与世界数据手算（时长读规则表，时刻按挂出那一刻加减），不抄引擎此刻的输出。地点、人一律从此处现找，不写地名、人名。
// 每条用例对着一类「故意改坏必须变红」的破坏（F:/dnd-tmp/consol5a-breaks/EXPECT.tsv）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { init, readWorld, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { KernelError } from '../../server-plugin/kernel/errors.mjs';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { openAccount, post, lotSpot, isPiece } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { postOffer, counterOffer, acceptOffer, cancelOffer, renewOffer, turnMinutes, offersInView, counterHeard } from '../../server-plugin/rules/economy/offers.mjs';
import { marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { menuOf } from '../../server-plugin/rules/act/catalog.mjs';
import { jobStands, workStep } from '../../server-plugin/rules/act/work-mind.mjs';
import { homePlaceOf, observe, offersStanding, perceive, wordsHeard } from '../../server-plugin/rules/social/observer.mjs';
import { addStatus } from '../../server-plugin/rules/status/status.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { perceivedAt8 } from '../../server-plugin/rules/status/urge.mjs';
import { placeOf, zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { householdAccounts } from '../../server-plugin/rules/place/reach.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { residentsOf } from '../../server-plugin/rules/gen/residents.mjs';
import { siteOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { openWorld, rowsOf, held, saltCushion } from '../support/alive1-world.mjs';
import { STANDS, standsUntil } from '../support/offer-window.mjs';

const ROOTS = [];
const root = (/** @type {string} */ tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const RAW = readWorld();
/** 规则表 rules.economyLedger 的一行（世界数据原文）。 */
const ledgerRule = (/** @type {string} */ key) => RAW.tableDocs.economyLedger.rows.find((/** @type {any} */ r) => r.key === key).value;
/** 摆一张单的缺省时长（世界数据：rules.economyLedger.offerDefaultMinutes）。 */
const DEFAULT_MINUTES = ledgerRule('offerDefaultMinutes');
const COIN = 'res_coin_civic';
const RATION = 'res_ration';
const POT = 'res_clay_pot';
const ASLEEP = 'status_asleep';
/** 账本的安全整数上界（数值槽的技术上限，不是玩法上限）。 */
const SAFE_MAX = Number.MAX_SAFE_INTEGER;

const text = (/** @type {unknown} */ v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x));
const ok = (/** @type {any} */ r) => assert.equal(r.ok, true, text(r));
const now = (/** @type {any} */ g) => clockMinute(g.engine, g.state);
const zoneOf = (/** @type {any} */ g, /** @type {string} */ id) => zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', id, 'pos').value);
const sumOf = (/** @type {any} */ g, /** @type {string} */ who, /** @type {string} */ res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res).reduce((s, a) => s + a.balance, 0);
/** who 随身（没放下）、余额最多的那一户 res。 */
const acct = (/** @type {any} */ g, /** @type {string} */ who, /** @type {string} */ res) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === res && a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null).reduce((x, y) => (y.balance > x.balance ? y : x)).account;
const offers = (/** @type {any} */ g) => [...(g.state.tradeOffers?.offers ?? []), ...Object.values(g.state.tradeOffersClosed ?? {})].sort((a, b) => a.seq - b.seq);
const offer = (/** @type {any} */ g, /** @type {string} */ id) => offers(g).find((o) => o.id === id);
const openIds = (/** @type {any} */ g) => (g.state.tradeOffers?.offers ?? []).map((/** @type {any} */ o) => o.id);
/** 规则层入口（居民自己挂单、还价、应单、续期走的就是它）：在一个事务里调，交回事务结果与写下的东西。 */
const rule = (/** @type {any} */ g, /** @type {Function} */ fn, /** @type {Record<string, unknown>} */ args) => { let out; const r = runTransaction(g.engine, g.state, (tx) => { out = fn(g.engine, g.state, args, tx); }); return { ...r, out: /** @type {any} */ (out) }; };
const tx = (/** @type {any} */ g, /** @type {(t: unknown) => unknown} */ f) => runTransaction(g.engine, g.state, f);
const entry = (/** @type {any} */ g, /** @type {string} */ act) => g.menu(null).affordances.find((/** @type {any} */ a) => a.act === act);
const blocked = (/** @type {any} */ g, /** @type {string} */ act) => g.menu(null).unavailable.filter((/** @type {any} */ u) => u.act === act);
const viewRow = (/** @type {any} */ g, /** @type {string} */ id) => g.menu(null).offers.find((/** @type {any} */ o) => o.id === id);
const move = (/** @type {any} */ g, /** @type {string} */ subject, /** @type {string} */ to) => { ok(g.submitProposal({ effects: [{ op: 'move', subject, to }] })); assert.equal(zoneOf(g, subject), to, `前提：${subject} 到了 ${to}`); };
const idle = (/** @type {any} */ g, /** @type {string} */ id) => g.state.activities?.[id]?.due === undefined;
const felt = (/** @type {any} */ g, /** @type {string} */ id) => needCourses(g.engine, g.state, id, now(g)).filter((c) => c.s > 0n && c.s >= (perceivedAt8(g.engine, g.state, id, c.row) ?? 0n));
/** 被拒：码与给玩家看的原因。 */
const refusedFor = (/** @type {any} */ r, /** @type {string} */ code, /** @type {string | undefined} */ reason, /** @type {string} */ what) => assert.deepEqual([r.ok, r.code, r.facts?.reason], [false, code, reason], `${what}: ${text(r)}`);

function spawn(/** @type {any} */ g) {
  const a = g.menu(null).affordances.find((/** @type {any} */ x) => x.act === 'act_choose_origin');
  ok(g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: 0 } }));
  return controlledEntities(g.engine, g.state)[0];
}
/** 经开局来源给 who 记 qty 件 res（真实 post）：记进他随身已有的这种货的那一户（菜单按资源选账户，一种货只一户才不含糊），没有才开新批次；返回账户串。 */
function grant(/** @type {any} */ g, /** @type {string} */ who, /** @type {string} */ res, /** @type {number} */ qty) {
  let account = '';
  const carried = accountsOf(g.engine, g.state, who).find((a) => a.resource === res && lotSpot(g.engine, g.state, a.account) === null && !isPiece(g.engine, a.account));
  ok(runTransaction(g.engine, g.state, (t) => {
    account = carried?.account ?? openAccount(g.engine, g.state, who, { kind: res }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: res, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  }));
  return account;
}
/** 这一户少掉 qty 件（记入损耗）。 */
function lose(/** @type {any} */ g, /** @type {string} */ account, /** @type {string} */ res, /** @type {number} */ qty) {
  ok(tx(g, (t) => post(g.engine, g.state, { legs: [{ account, delta: -qty }, { sink: 'sink_loss', resource: res, qty }], reason: 'verb_take' }, t)));
}
/**
 * 化身与两个居民同在一处（居民此刻没在忙）；三人各有口粮与铜钱，居民家里另补够边际的盐（口粮含盐，盐少了守卫不许卖口粮）。
 * @param {string} tag
 */
async function world(tag) {
  const g = await init(express.Router(), { saveRoot: root(tag) });
  const avatar = spawn(g);
  /** @type {readonly string[]} */
  let got = [];
  ok(runTransaction(g.engine, g.state, (t) => { got = residentsOf(g.engine, g.state, siteOf(g.engine, g.state, zoneOf(g, avatar)), t); }));
  const [npc, two] = got.filter((x) => zoneOf(g, x) !== null && idle(g, x));
  assert.ok(npc && two, '前提：这一带有两个物化出来、有位置、手上没在忙的居民');
  const place = zoneOf(g, npc);
  for (const who of [avatar, two]) if (zoneOf(g, who) !== place) move(g, who, place);
  for (const who of [avatar, npc, two]) { grant(g, who, COIN, 20); grant(g, who, RATION, 20); }
  for (const who of [npc, two]) grant(g, who, 'res_salt', saltCushion(g, who));
  return { g, avatar, npc, two, place };
}
/** 化身经菜单挂一张单（玩家入口）：出 give 件 goods，求 want 件 wanted，摆 minutes 分钟；返回账簿里的这张单。 */
function playerPosts(/** @type {any} */ g, /** @type {string} */ avatar, /** @type {string} */ goods, /** @type {number} */ give, /** @type {string} */ wanted, /** @type {number} */ want, /** @type {number} */ minutes) {
  const had = new Set(openIds(g));
  ok(g.act({ act: 'act_offer_post', targets: { goods, want: wanted }, numbers: { qty: give, wantQty: want, minutes } }));
  const mine = (g.state.tradeOffers?.offers ?? []).find((/** @type {any} */ o) => o.maker === avatar && !had.has(o.id));
  assert.ok(mine, '前提：化身的单挂出');
  return mine;
}

// ── 一、挂单必带期限（规格一.1；破坏：允许空期挂单） ──

test('1 每张单必带期限：规则层 postOffer 不给、给 null 一律 E-EFF-PARAM；原语 offer.post 不给期限或两种都给被拒；菜单挂单缺 minutes 槽被拒；给了 m 分钟即到期 = 挂出那一刻 + m，界面写着还剩 m 分钟，到期那一分钟起不再摆着', async () => {
  const { g, avatar, npc } = await world('c5-term-');
  const t0 = now(g);
  // 规则层（居民用的入口）：没有不过期的单。
  const args = { from: acct(g, npc, COIN), qty: 1, wantTo: acct(g, npc, RATION), wantQty: 2 };
  /** @type {Array<[string, Record<string, unknown>]>} */
  const bads = [['省略', {}], ['null', { expiresAtMinute: null }], ['不晚于此刻', { expiresAtMinute: t0 }]];
  for (const [name, bad] of bads) {
    const r = rule(g, postOffer, { ...args, ...bad });
    assert.deepEqual([r.ok, r.code], [false, 'E-EFF-PARAM'], `postOffer 到期时刻${name}：${text(r)}`);
  }
  // 原语（玩家入口）：期限二选一必给。
  const prim = { op: 'offer.post', from: acct(g, avatar, COIN), qty: 1, wantResource: RATION, wantQty: 9000 };
  assert.deepEqual([g.submitProposal({ effects: [prim] }).code, g.submitProposal({ effects: [{ ...prim, minutes: 5, expiresAtMinute: t0 + 5 }] }).code], ['E-EFF-PARAM', 'E-EFF-PARAM'], '原语不给期限、两种都给：参数不合');
  assert.deepEqual(openIds(g), [], '被拒的一张都没写进账簿');
  // 菜单：挂单卡有必填的时长槽，下限 1、上限是账本安全整数上界（不另设业务上限）、缺省量取规则表。
  const card = entry(g, 'act_offer_post');
  assert.deepEqual(card.numbers.minutes, { min: 1, max: SAFE_MAX, unit: 'minute', default: DEFAULT_MINUTES }, '时长槽：必填、缺省取规则表、不设业务上限');
  const without = g.act({ act: 'act_offer_post', targets: { goods: COIN, want: RATION }, numbers: { qty: 1, wantQty: 9000 } });
  assert.deepEqual([without.ok, without.code], [false, 'E-ACT-SLOT'], '缺必填的时长槽');
  // 摆 7 分钟：到期 = 挂出那一刻 + 7；界面同一分钟里看还剩 7 分钟。要价离谱（1 枚换 9000 件），没人接得下，只等它到期。
  const m = 7;
  const mine = playerPosts(g, avatar, COIN, 1, RATION, 9000, m);
  assert.equal(now(g), t0, '前提：挂单不花时间');
  assert.equal(mine.expiresAtMinute, t0 + m);
  assert.deepEqual([viewRow(g, mine.id)?.mine, viewRow(g, mine.id)?.expiresAtMinute, viewRow(g, mine.id)?.expiresIn], [true, t0 + m, m]);
  // 等到到期那一分钟（等待可能被别的事提前收住，接着等）。
  for (let guard = 0; now(g) < t0 + m && guard < m + 2; guard += 1) ok(g.act({ act: 'act_wait', numbers: { minutes: t0 + m - now(g) } }));
  assert.equal(now(g), t0 + m, '前提：正好到了到期那一分钟');
  assert.equal(viewRow(g, mine.id), undefined, '到期：自己眼前不再有这张单');
  assert.equal(offersInView(g.engine, g.state, npc).some((/** @type {any} */ o) => o.id === mine.id), false, '同处的居民眼前也没有');
  assert.equal(entry(g, 'act_offer_cancel'), undefined, '没有可撤的单');
  refusedFor(g.submitProposal({ effects: [{ op: 'offer.renew', offer: mine.id, minutes: 5 }] }), 'E-ACT-PRECONDITION', undefined, '过期的单续不了（不复活）');
  // 时刻数不到的期限：分钟数本身是合法的正整数（不超过原语的整数上界），不是参数坏了——挂单写者按世界里的原因拒，账簿不动。
  assert.ok(now(g) >= 1, '前提：此刻不是第 0 分钟（此刻加上界必越出安全整数）');
  const book = text(g.state.tradeOffers);
  const far = g.submitProposal({ effects: [{ ...prim, minutes: SAFE_MAX }] });
  refusedFor(far, 'E-ACT-PRECONDITION', 'why_beyond_reckoning', '摆到历法数不到的那一天');
  assert.equal(text(g.state.tradeOffers), book, '被拒：账簿原样');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

// ── 二、续期（规格一.1；破坏：允许续期话头） ──

test('2 续期：只许原挂单人、人在摊前、新到期晚于旧到期；菜单续期只列自己摆着的单、缺省时长取规则表，连续两次各延各的；议价串里当面说的话不能续（玩家原语与居民的规则层入口同拒），续期卡也不列它', async () => {
  const { g, avatar, npc, place } = await world('c5-renew-');
  const t0 = now(g);
  const mine = playerPosts(g, avatar, COIN, 1, RATION, 9000, 10);
  // 菜单：续期卡只列这张摆着的单；时长槽同挂单。
  const card = entry(g, 'act_offer_renew');
  assert.ok(card, '自己摆着单即出续期');
  assert.deepEqual([[...card.slots.offer], card.numbers.minutes], [[mine.id], { min: 1, max: SAFE_MAX, unit: 'minute', default: DEFAULT_MINUTES }]);
  // 连续续两次：在原到期时刻上各延 5 分钟。
  ok(g.act({ act: 'act_offer_renew', targets: { offer: mine.id }, numbers: { minutes: 5 } }));
  assert.deepEqual([offer(g, mine.id).expiresAtMinute, viewRow(g, mine.id).expiresIn], [t0 + 10 + 5, 15], '续一次：到期 = 原到期 + 5，界面同一分钟里看还剩 15 分钟');
  ok(g.act({ act: 'act_offer_renew', targets: { offer: mine.id }, numbers: { minutes: 5 } }));
  assert.equal(offer(g, mine.id).expiresAtMinute, t0 + 10 + 5 + 5, '再续一次：再延 5 分钟，不是原地不动');
  // 只许原挂单人；新到期须晚于旧到期。
  const byOther = rule(g, renewOffer, { offer: mine.id, by: npc, expiresAtMinute: t0 + 500 });
  assert.deepEqual([byOther.ok, byOther.code], [false, 'E-ACT-PRECONDITION'], '别人续不了我的单');
  const notLater = rule(g, renewOffer, { offer: mine.id, by: avatar, expiresAtMinute: t0 + 20 });
  assert.deepEqual([notLater.ok, notLater.code], [false, 'E-EFF-PARAM'], '新到期不晚于旧到期：参数不合');
  assert.equal(offer(g, mine.id).expiresAtMinute, t0 + 20, '被拒的都没动到期时刻');
  // 话头不可续：居民摆一张单，化身当面还一句——这句话续不了；居民对化身的单还的那句，居民自己也续不了。
  const listing = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 99, expiresAtMinute: standsUntil(g) });
  ok(listing);
  ok(g.act({ act: 'act_offer_counter', targets: { offer: listing.out.id, goods: COIN }, numbers: { qty: 8, wantQty: 5 } }));
  const word = offers(g).find((o) => o.maker === avatar && o.replyTo === listing.out.id);
  assert.ok(word, '前提：化身的还价说出口了');
  assert.deepEqual([...entry(g, 'act_offer_renew').slots.offer], [mine.id], '续期卡仍只列摆着的那张，不列当面说的话');
  refusedFor(g.submitProposal({ effects: [{ op: 'offer.renew', offer: word.id, minutes: 5 }] }), 'E-ACT-PRECONDITION', 'why_word_not_renewable', '玩家续自己说的话');
  const npcWord = rule(g, counterOffer, { offer: mine.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 1 });
  ok(npcWord);
  const renewWord = rule(g, renewOffer, { offer: npcWord.out.id, by: npc, expiresAtMinute: npcWord.out.expiresAtMinute + 60 });
  assert.deepEqual([renewWord.ok, renewWord.code, renewWord.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_word_not_renewable'], '居民续自己说的话：同一条拒');
  assert.deepEqual([offer(g, word.id).expiresAtMinute, offer(g, npcWord.out.id).expiresAtMinute], [word.expiresAtMinute, npcWord.out.expiresAtMinute], '两句话的到期时刻都没被延');
  // 人不在摊前续不了：瞬间挪走（不经走路，单子还在）——续期卡不列别处的单，原语按「不在一处」拒。
  const elsewhere = [homePlaceOf(g.engine, g.state, avatar), marketOf(g.engine, g.state, avatar)].find((p) => p !== null && p !== place);
  assert.ok(elsewhere, '前提：有别处可去');
  move(g, avatar, String(elsewhere));
  assert.equal(offer(g, mine.id).status, 'open', '前提：瞬间挪走，单子还记着 open');
  assert.equal(entry(g, 'act_offer_renew'), undefined, '人不在摊前：续期卡不列别处的单');
  assert.deepEqual(blocked(g, 'act_offer_renew'), [], '别处的单也不进「此刻做不了」');
  refusedFor(g.submitProposal({ effects: [{ op: 'offer.renew', offer: mine.id, minutes: 5 }] }), 'E-ACT-PRECONDITION', 'why_not_same_place', '人不在摊前续期');
  assert.equal(offer(g, mine.id).expiresAtMinute, t0 + 20);
});

// ── 三、听达与当面（规格一.2；破坏：删听达门控） ──

test('3 听达人机同构：居民当面还的价，说完之前化身眼前没有、接不了也还不了（原语同拒）；说完那一分钟等待收住、界面标明是冲哪张单来的还价，当场接下成交。反过来化身说的话，居民听完之前眼前也没有、规则层应单同拒、拿主意不抢答', async () => {
  const { g, avatar, npc } = await world('c5-hear-');
  const turn = turnMinutes(g.engine);
  // 化身摆一张求购单（1 枚求 5 件）；居民当面还一句：出 5 件口粮要 4 枚。
  const bid = playerPosts(g, avatar, COIN, 1, RATION, 5, STANDS);
  const t0 = now(g);
  const said = rule(g, counterOffer, { offer: bid.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 4 });
  ok(said);
  assert.equal(said.out.expiresAtMinute, t0 + turn + turn, '前提：这句话到期 = 说完一句 + 答一句');
  // 说完之前（同一分钟）：眼前没有这句话；菜单的应单、还价都不列它；原语直接点它，按「还没说完」拒。
  assert.equal(viewRow(g, said.out.id), undefined, '还没说完的话不在眼前');
  for (const act of ['act_offer_accept', 'act_offer_counter']) assert.equal((entry(g, act)?.slots.offer ?? []).includes(said.out.id), false, `${act} 不列还没说完的话`);
  refusedFor(g.submitProposal({ effects: [{ op: 'offer.accept', offer: said.out.id, from: acct(g, avatar, COIN) }] }), 'E-ACT-PRECONDITION', 'why_not_heard_yet', '抢接');
  refusedFor(g.submitProposal({ effects: [{ op: 'offer.counter', offer: said.out.id, from: acct(g, avatar, COIN), qty: 2, wantQty: 5 }] }), 'E-ACT-PRECONDITION', 'why_not_heard_yet', '抢答');
  assert.equal(offer(g, said.out.id).status, 'open', '被拒的都没动这句话');
  // 等：说完的那一分钟收住。界面：这是还价、冲我那张求购单来的、还剩一句话的工夫；别人说的话不带「对方还要多久听完」。
  const waited = g.act({ act: 'act_wait', numbers: { minutes: 10 } });
  ok(waited);
  assert.deepEqual([waited.stoppedByWatch, waited.advancedMinutes], [true, turn], '听到的那一分钟收住');
  const row = viewRow(g, said.out.id);
  assert.ok(row, '说完了：这句话在眼前');
  assert.deepEqual([row.mine, row.counter, row.thread, row.expiresAtMinute, row.expiresIn, Object.hasOwn(row, 'heardIn')], [false, true, bid.id, t0 + turn + turn, turn, false]);
  // 当场接下：5 件口粮换 4 枚铜钱。
  const before = [sumOf(g, avatar, COIN), sumOf(g, avatar, RATION), sumOf(g, npc, COIN), sumOf(g, npc, RATION)];
  ok(g.act({ act: 'act_offer_accept', targets: { offer: said.out.id } }));
  assert.equal(offer(g, said.out.id).status, 'filled');
  assert.deepEqual([sumOf(g, avatar, COIN), sumOf(g, avatar, RATION), sumOf(g, npc, COIN), sumOf(g, npc, RATION)], [before[0] - 4, before[1] + 5, before[2] + 4, before[3] - 5]);
  // 反过来：居民摆一张卖单（5 件要 99 枚），化身当面还一句（出 8 枚要 5 件）。
  const ask = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 99, expiresAtMinute: standsUntil(g) });
  ok(ask);
  const t1 = now(g);
  ok(g.act({ act: 'act_offer_counter', targets: { offer: ask.out.id, goods: COIN }, numbers: { qty: 8, wantQty: 5 } }));
  const mine = offers(g).find((o) => o.maker === avatar && o.replyTo === ask.out.id);
  assert.ok(mine, '前提：化身的还价说出口了');
  // 化身自己说的话：界面标着对方还要一句话的工夫才听完。
  assert.deepEqual([viewRow(g, mine.id).mine, viewRow(g, mine.id).counter, viewRow(g, mine.id).thread, viewRow(g, mine.id).heardIn], [true, true, ask.out.id, turn]);
  // 居民这一头：说完之前眼前没有这句话；说完那一分钟才有。规则层应单（居民自己应单的入口）同样按「还没说完」拒；此刻拿主意不抢答。
  assert.deepEqual(wordsHeard(g.engine, g.state, npc, t1).map((o) => o.id), [], '居民眼前：还没说完的话听不到');
  assert.deepEqual(wordsHeard(g.engine, g.state, npc, t1 + turn).map((o) => o.id), [mine.id], '说完那一分钟：听到了');
  assert.deepEqual(counterHeard(g.engine, g.state, t1).map((o) => o.id), [], '调度：此刻没有谁该被这句话叫醒');
  const grab = rule(g, acceptOffer, { offer: mine.id, from: acct(g, npc, RATION) });
  assert.deepEqual([grab.ok, grab.code, grab.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_not_heard_yet'], '居民抢接：同一条拒');
  decide(g.engine, g.state, npc, t1);
  assert.deepEqual([['filled', 'countered'].includes(String(offer(g, mine.id)?.status)), offers(g).filter((o) => o.replyTo === mine.id).length], [false, 0], '居民此刻拿主意：没接、也没答这句还没听完的话');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('4 不插话：居民甲摆着单、居民乙正当面跟他还价时，化身（第三个人）还不了价——菜单写明「正跟别人谈着」、原语同拒，一口价应单不受影响；乙那句撤了才轮得到。听的人不在那一处，话传不到', async () => {
  const { g, avatar, npc, two, place } = await world('c5-cut-in-');
  // 甲（npc）摆一张卖单：5 件口粮要 10 枚（化身付得起）。乙（two）当面还一句：出 3 枚要 5 件。
  const ask = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) });
  ok(ask);
  assert.ok((entry(g, 'act_offer_counter')?.slots.offer ?? []).includes(ask.out.id), '前提：没人在谈时化身还得了这张单的价');
  const word = rule(g, counterOffer, { offer: ask.out.id, from: acct(g, two, COIN), qty: 3, wantTo: acct(g, two, RATION), wantQty: 5 });
  ok(word);
  // 化身想插话：还价卡不列这张单，「此刻做不了」写明原因；原语同拒。
  assert.equal((entry(g, 'act_offer_counter')?.slots.offer ?? []).includes(ask.out.id), false, '甲正跟乙谈着：还价不列这张单');
  assert.equal(blocked(g, 'act_offer_counter').find((/** @type {any} */ u) => u.slots.offer === ask.out.id)?.facts.reason, 'why_maker_in_talk', text(blocked(g, 'act_offer_counter')));
  refusedFor(g.submitProposal({ effects: [{ op: 'offer.counter', offer: ask.out.id, from: acct(g, avatar, COIN), qty: 4, wantQty: 5 }] }), 'E-ACT-PRECONDITION', 'why_maker_in_talk', '第三个人插话');
  // 照牌价一口应下不算插话：应单卡照列这张单。
  assert.ok((entry(g, 'act_offer_accept')?.slots.offer ?? []).includes(ask.out.id), '一口价应单不受影响');
  // 乙撤回那句：化身轮得到了。
  ok(rule(g, cancelOffer, { offer: word.out.id, by: two }));
  assert.ok((entry(g, 'act_offer_counter')?.slots.offer ?? []).includes(ask.out.id), '乙那句撤了：还价又列这张单');
  assert.equal(blocked(g, 'act_offer_counter').some((/** @type {any} */ u) => u.facts.reason === 'why_maker_in_talk'), false);
  // 当面的话只有当面才听得到：化身摆一张单，甲当面还一句；化身被瞬间挪到别处——那句话说完了也传不到他耳朵里，眼前也没有。
  const bid = playerPosts(g, avatar, COIN, 1, RATION, 5, STANDS);
  const t0 = now(g);
  const turn = turnMinutes(g.engine);
  const far = rule(g, counterOffer, { offer: bid.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 4 });
  ok(far);
  assert.deepEqual(counterHeard(g.engine, g.state, t0 + turn).map((o) => o.id), [far.out.id], '前提：人在跟前时，说完那一分钟听得到');
  const elsewhere = [homePlaceOf(g.engine, g.state, avatar), marketOf(g.engine, g.state, avatar)].find((p) => p !== null && p !== place);
  assert.ok(elsewhere, '前提：有别处可去');
  move(g, avatar, String(elsewhere));
  assert.deepEqual(counterHeard(g.engine, g.state, t0 + turn).map((o) => o.id), [], '听的人不在那一处：话传不到，不叫醒、不收住等待');
  assert.equal(viewRow(g, far.out.id), undefined, '人在别处：眼前没有那句话');
});

// ── 四、失能离场收摊、不看最后一眼（规格一.2；破坏：失能不撤单、误触发临走观察） ──

test('5 失能即收摊：居民昏过去的那一笔里，他摆着的单、他当面说出的话、别人冲他说出还没答的话一并收掉，化身不再被「还在等答话」占着；他什么也看不了——眼前刚变的行情不替他记。化身自己昏过去同一条：单子同一分钟撤掉', async () => {
  const { g, avatar, npc, two, place } = await world('c5-faint-');
  // 居民摆一张卖单；化身当面还一句（冲居民说的、还没答）；化身另摆一张求购单，居民当面还一句（居民说出的话）。
  const ask = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 99, expiresAtMinute: standsUntil(g) });
  ok(ask);
  ok(g.act({ act: 'act_offer_counter', targets: { offer: ask.out.id, goods: COIN }, numbers: { qty: 8, wantQty: 5 } }));
  const toHim = offers(g).find((o) => o.maker === avatar && o.replyTo === ask.out.id);
  assert.ok(toHim, '前提：化身冲居民说了一句');
  const bid = playerPosts(g, avatar, COIN, 1, RATION, 9000, STANDS);
  const byHim = rule(g, counterOffer, { offer: bid.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 1 });
  ok(byHim);
  // 居民先看一眼此处（记下眼前的行情），之后另一个居民新摆一张卖单：行情变了，居民还没再看。
  ok(tx(g, (t) => observe(g.engine, g.state, npc, now(g), true, t)));
  const fresh = rule(g, postOffer, { from: acct(g, two, RATION), qty: 3, wantTo: acct(g, two, COIN), wantQty: 6, expiresAtMinute: standsUntil(g) });
  ok(fresh);
  const knew = canonical(g.state.knowing?.[npc] ?? null);
  const at = now(g);
  assert.deepEqual([offer(g, ask.out.id).status, offer(g, toHim.id).status, offer(g, byHim.out.id).status], ['open', 'open', 'open'], '前提：三张都还作数');
  assert.equal(blocked(g, 'act_offer_counter').some((/** @type {any} */ u) => u.facts.reason === 'why_awaiting_answer') || entry(g, 'act_offer_counter') === undefined, true, '前提：化身那句还在等答话，眼下还不了别的价');
  // 居民昏过去（状态写者挂上失去清醒的状态；他手上没有活动）。
  ok(tx(g, (t) => addStatus(g.engine, g.state, npc, ASLEEP, ASLEEP, t, at)));
  assert.equal(now(g), at, '前提：同一分钟');
  assert.deepEqual([offer(g, ask.out.id).status, offer(g, ask.out.id).closedAtMinute], ['cancelled', at], '他摆着的单：昏过去的那一分钟撤掉');
  assert.deepEqual([offer(g, byHim.out.id).status, offer(g, byHim.out.id).closedAtMinute], ['cancelled', at], '他当面说出的话：一并撤掉');
  assert.equal((g.state.tradeOffers?.offers ?? []).some((/** @type {any} */ o) => o.maker === npc || o.counterparty === npc), false, '账簿里不再有他的、或冲他说的未结要约');
  assert.equal(offer(g, bid.id).status, 'open', '化身自己摆着的求购单不受牵连');
  assert.equal(offer(g, fresh.out.id).status, 'open', '别人的单不受牵连');
  assert.equal(blocked(g, 'act_offer_counter').some((/** @type {any} */ u) => u.facts.reason === 'why_awaiting_answer'), false, '化身不再被「还在等答话」占着');
  assert.ok((entry(g, 'act_offer_counter')?.slots.offer ?? []).includes(fresh.out.id), '化身眼下又还得了别人的价');
  // 昏过去的人不看最后一眼：他的知情库原样；而此处确实有新东西可记（替他看一眼就会变）。
  assert.equal(canonical(g.state.knowing?.[npc] ?? null), knew, '昏过去的人什么也没看见：知情库原样');
  ok(tx(g, (t) => observe(g.engine, g.state, npc, at, false, t)));
  assert.notEqual(canonical(g.state.knowing?.[npc] ?? null), knew, '对照：这一处确有他没见过的新行情，看一眼知情库就会变');
  // 化身同一条：自己昏过去，摆着的单同一分钟撤掉。
  ok(tx(g, (t) => addStatus(g.engine, g.state, avatar, ASLEEP, ASLEEP, t, at)));
  assert.deepEqual([offer(g, bid.id).status, offer(g, bid.id).closedAtMinute], ['cancelled', at], '化身昏过去：他的单同一分钟撤掉');
  assert.equal(zoneOf(g, avatar), place, '前提：人没挪地方（不是走开撤的）');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

// ── 五、挂单方与应单方拒因分键（规格一.3；破坏：挂单方拒因混回己方拒因） ──

test('6 拒因分清是谁那一头：摊主货不够——化身与摊主自己眼前标的是同一条挂单方原因（带实有与所需）、菜单与原语同一条；化身自己钱不够——标的是己方原因；摊主手上正忙——标「腾不出手」，旁人也不当它是眼前的行情', async () => {
  const { g, avatar, npc, two } = await world('c5-why-');
  // 摊主摆 5 件口粮要 10 枚；随后手上只剩 3 件（没有放下的）。
  const from = acct(g, npc, RATION);
  const ask = rule(g, postOffer, { from, qty: 5, wantTo: acct(g, npc, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) });
  ok(ask);
  assert.deepEqual([viewRow(g, ask.out.id).makerCannot, viewRow(g, ask.out.id).cannot], [undefined, undefined], '前提：货在手上、钱付得起，这张单好好的');
  assert.equal(accountsOf(g.engine, g.state, npc).filter((a) => a.resource === RATION && a.balance > 0 && lotSpot(g.engine, g.state, a.account) !== null).length, 0, '前提：摊主没有放下的口粮');
  const hand = accountsOf(g.engine, g.state, npc).find((a) => a.account === from).balance;
  lose(g, from, RATION, hand - 3);
  const short = { code: 'E-ACT-PRECONDITION', facts: { reason: 'why_maker_not_enough', have: 3, want: 5 } };
  assert.deepEqual(viewRow(g, ask.out.id).makerCannot, short, '化身眼前：摊主货不够，实有 3、所需 5');
  assert.equal(viewRow(g, ask.out.id).cannot, undefined, '不是化身这一头的原因');
  assert.deepEqual(offersInView(g.engine, g.state, npc).find((/** @type {any} */ o) => o.id === ask.out.id).makerCannot, short, '摊主自己眼前：同一条原因');
  assert.deepEqual(blocked(g, 'act_offer_accept').find((/** @type {any} */ u) => u.slots.offer === ask.out.id)?.facts, short.facts, '菜单「此刻做不了」：同一条');
  const refused = g.submitProposal({ effects: [{ op: 'offer.accept', offer: ask.out.id, from: acct(g, avatar, COIN) }] });
  assert.deepEqual([refused.ok, refused.code, refused.facts], [false, short.code, short.facts], '原语应单：同一条');
  // 货补回来（记进单上那一户）：原因即消。
  ok(tx(g, (t) => post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: RATION, qty: 2 }, { account: from, delta: 2 }], reason: 'verb_grant' }, t)));
  assert.equal(viewRow(g, ask.out.id).makerCannot, undefined, '补回 2 件：不再标');
  // 化身自己钱不够：另一张 1 件要价比化身全部的钱多 1 枚——己方原因，带实有与所需。
  const coin = sumOf(g, avatar, COIN);
  const dear = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 1, wantTo: acct(g, npc, COIN), wantQty: coin + 1, expiresAtMinute: standsUntil(g) });
  ok(dear);
  assert.deepEqual([viewRow(g, dear.out.id).makerCannot, viewRow(g, dear.out.id).cannot], [undefined, { code: 'E-ACT-PRECONDITION', facts: { reason: 'why_not_enough', have: coin, want: coin + 1 } }], '自己钱不够：己方原因');
  // 摊主手上正忙（一件只占时间的事）：眼下应不了，标「腾不出手」；旁人不当它是眼前作数的单。
  assert.ok(offersStanding(g.engine, g.state, two, now(g)).some((o) => o.id === ask.out.id), '前提：摊主空着时，旁人眼前这张单作数');
  ok(startActivity(g.engine, g.state, { effects: [{ op: 'time', minutes: 5 }] }, npc));
  assert.equal(viewRow(g, ask.out.id).makerCannot?.facts.reason, 'why_maker_busy');
  refusedFor(g.submitProposal({ effects: [{ op: 'offer.accept', offer: ask.out.id, from: acct(g, avatar, COIN) }] }), 'E-ACT-PRECONDITION', 'why_maker_busy', '摊主正忙时应单');
  assert.equal(offersStanding(g.engine, g.state, two, now(g)).some((o) => o.id === ask.out.id), false, '旁人眼前：忙人的单不作数');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

// ── 六、还价求量随所选的单联动物理单位（规格一.3；破坏：网页 wantQty 单位不联动，另见 tests/e2e/consol5-trade-web.test.mjs） ──

test('7 还价的求量按所选那张单交出的货计量：菜单给求量槽 of = 要约槽，并按候选次序逐张给出那张单交出的资源（两张单交出的货不同，给的资源也不同）；挂单卡的两个件数槽照旧指各自的资源槽', async () => {
  const { g, npc, two } = await world('c5-unit-');
  // 两张别人的单：一张交出口粮（要钱），一张交出钱（要口粮）。
  const a = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) });
  const b = rule(g, postOffer, { from: acct(g, two, COIN), qty: 3, wantTo: acct(g, two, RATION), wantQty: 4, expiresAtMinute: standsUntil(g) });
  ok(a);
  ok(b);
  const menu = g.menu(null);
  const card = menu.affordances.find((/** @type {any} */ x) => x.act === 'act_offer_counter');
  assert.ok(card, '有对自己摆着的单即出还价');
  assert.deepEqual([...card.slots.offer].sort(), [a.out.id, b.out.id].sort(), '前提：两张单都还得了价');
  const gives = new Map([[a.out.id, RATION], [b.out.id, COIN]]);
  assert.deepEqual(card.numbers.wantQty, { min: 1, max: SAFE_MAX, unit: 'count', of: 'offer', ofResources: card.slots.offer.map((/** @type {string} */ id) => gives.get(id)) }, '求量槽：按候选次序给每张单交出的那种货');
  for (const r of [RATION, COIN]) assert.ok(menu.measures.some((/** @type {any} */ m) => m.resource === r), `计量表里有 ${r}（界面据此换单位）`);
  assert.deepEqual([card.numbers.qty.of, Object.hasOwn(card.numbers.qty, 'ofResources')], ['goods', false], '出物件数仍指自己的出物槽');
  const postCard = menu.affordances.find((/** @type {any} */ x) => x.act === 'act_offer_post');
  assert.deepEqual([postCard.numbers.qty.of, postCard.numbers.wantQty.of], ['goods', 'want']);
});

// ── 七、接单快照、不偷查账簿（规格二.1；破坏：心智改回远查 offerOrNull / openBook） ──

const OATS = 'res_oats';
const FLOUR = 'res_oat_flour';
const KITCHENS = ['bld_lq_kitchen', 'bld_sb_kitchen', 'bld_wt_kitchen', 'bld_yp_kitchen'];

test('8 接单快照：居民接下求购单，记下的是那一刻看见的（单号、序号、挂单处、两头、到期）；人离开挂单处后，那张单被撤、被续期，他都不知道——还作不作数只按快照里的到期判，下一步与「那张单原样摆着」的世界逐项相同；回到挂单处看见单没了才忘掉', async () => {
  const dir = root('c5-job-');
  const { g, who, residents } = await openWorld(dir);
  const rows = rowsOf(g);
  const townAt = (/** @type {string} */ p) => governorOf(g.engine, g.state, p)?.org;
  const reachesKitchen = (/** @type {string} */ id) => KITCHENS.some((k) => { if (townAt(k) !== townAt(rows[id].homePlace)) return false; try { walkMinutes(g.engine, g.state, id, k); return true; } catch { return false; } });
  const npc = residents.find((id) => placeOf(g.engine, g.state, id) === rows[id].homePlace && felt(g, id).length === 0 && reachesKitchen(id) && householdAccounts(g.engine, g.state, id).some((a) => a.includes(OATS)));
  assert.ok(npc, '前提：有一个不饿不渴、在家、家里有燕麦、走得到灶房的居民');
  const home = rows[npc].homePlace;
  if (placeOf(g.engine, g.state, who) !== home) ok(g.submitProposal({ effects: [{ op: 'move', subject: who, to: home }] }));
  const coin = grant(g, who, COIN, 10);
  // 化身挂一张出 2 枚收 400 面粉的单，摆三天（够居民取料、去灶房舂、走回来）；居民看见、接下。
  const t0 = now(g);
  const till = t0 + 3 * 1440;
  /** @type {any} */
  let posted = null;
  ok(tx(g, (t) => {
    const wantTo = accountsOf(g.engine, g.state, who).find((a) => a.resource === FLOUR)?.account ?? openAccount(g.engine, g.state, who, { kind: FLOUR }, 'purpose_general', t);
    posted = postOffer(g.engine, g.state, { from: coin, qty: 2, wantTo, wantQty: 400, expiresAtMinute: till }, t);
  }));
  decide(g.engine, g.state, npc, t0);
  assert.deepEqual(g.state.minds[npc].job, { id: posted.id, seq: posted.seq, place: posted.place, give: { resource: COIN, qty: '2' }, want: { resource: FLOUR, qty: '400' }, expiresAtMinute: till }, '接下的单：记的是接单那一刻看见的快照（件数记串），不只是一个单号');
  // 推进到他人已离开挂单处、单还没交。
  const away = () => placeOf(g.engine, g.state, npc) !== home;
  for (let i = 0; i < 180 && !(away() && g.state.minds[npc]?.job !== undefined); i += 1) ok(g.advance(1));
  assert.ok(away() && g.state.minds[npc]?.job?.id === posted.id && offer(g, posted.id).status === 'open', '前提：居民离开了挂单处，单还在做');
  const at = now(g);
  const job = { ...g.state.minds[npc].job, give: { resource: COIN, qty: 2n }, want: { resource: FLOUR, qty: 400n } };
  const courses = () => needCourses(g.engine, g.state, npc, at);
  // 孪生世界：那张单原样摆着。本局：化身把它撤了（居民不在场，看不见）。
  const twin = structuredClone(g.state);
  ok(rule(g, cancelOffer, { offer: posted.id, by: who }));
  assert.equal(offer(g, posted.id).status, 'cancelled', '前提：单已撤');
  assert.equal(jobStands(g.engine, g.state, npc, job, at), true, '不在场：撤没撤看不见，照快照里的到期仍当它作数');
  assert.equal(text(workStep(g.engine, g.state, npc, job, courses(), at)), text(workStep(g.engine, twin, npc, job, needCourses(g.engine, twin, npc, at), at)), '下一步与「单原样摆着」的世界逐项相同（没去翻账簿）');
  assert.deepEqual(g.state.minds[npc].job.id, posted.id, '他仍记着这张单');
  // 远处续期他同样不知道：孪生世界里化身把单续到很久以后；过了快照里的到期，他照样当它过期了。
  ok(runTransaction(g.engine, twin, (t) => { renewOffer(g.engine, twin, { offer: posted.id, by: who, expiresAtMinute: till + 100000 }, t); }));
  assert.equal(jobStands(g.engine, twin, npc, job, till), false, '账簿里续了期、他没看见：到了快照里的到期时刻即当它过期');
  assert.equal(jobStands(g.engine, twin, npc, job, till - 1), true, '到期前一分钟仍作数');
  // 回到挂单处看见单没了：忘掉；化身没收到面粉。
  for (let i = 0; i < 2 * 1440 && g.state.minds[npc]?.job !== undefined; i += 10) ok(g.advance(10));
  assert.equal(g.state.minds[npc]?.job, undefined, '回到挂单处（或过了记得的到期）：忘掉这张单');
  assert.equal(held(g, who, FLOUR), 0, '撤了的单没有交割');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

// ── 八、恰好够数就交得了（规格二.2；破坏：恢复留 1 件门控） ──

test('9 手握恰好够数即可交货返程：接下的单要 1 件，居民身上正好 1 件、人在别处——下一步就是走回挂单处交货，不因「交完一件不剩」再去多做一件；身上一件没有才不是走回去', async () => {
  const { g, avatar, npc, place } = await world('c5-exact-');
  assert.equal(accountsOf(g.engine, g.state, npc).filter((a) => a.resource === POT && a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null).length, 0, '前提：居民身上原来没有这种货');
  const pot = grant(g, npc, POT, 1);
  // 化身出钱求购 1 件（出的钱不少于居民全部的钱：他没见过这种货的价时，底价不会高过自己兜里的钱）。
  const price = sumOf(g, npc, COIN);
  grant(g, avatar, COIN, price);
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: acct(g, avatar, COIN), qty: price, wantResource: POT, wantQty: 1, minutes: STANDS }] }));
  const at = now(g);
  const seen = perceive(g.engine, g.state, npc, at)?.offers.find((x) => x.offer.maker === avatar && x.offer.want.resource === POT)?.offer;
  assert.ok(seen, '前提：居民眼前看得见这张求购单');
  // 居民人在别处（瞬间挪走），身上正好 1 件。
  const elsewhere = [homePlaceOf(g.engine, g.state, npc), marketOf(g.engine, g.state, npc)].find((p) => p !== null && p !== place);
  assert.ok(elsewhere, '前提：居民有别处可去');
  move(g, npc, String(elsewhere));
  const back = walkMinutes(g.engine, g.state, npc, place);
  assert.ok(back > 0, '前提：从那儿走得回挂单处');
  const courses = needCourses(g.engine, g.state, npc, at);
  const step = workStep(g.engine, g.state, npc, seen, courses, at);
  assert.ok(step, '有下一步');
  assert.deepEqual([step.effects, step.job.id, step.minutes], [[{ op: 'walk', actor: npc, place }], seen.id, back], '下一步：走回挂单处交货');
  // 对照：身上一件没有——就不是「走回去交货」。
  lose(g, pot, POT, 1);
  const none = workStep(g.engine, g.state, npc, seen, needCourses(g.engine, g.state, npc, at), at);
  assert.notEqual(none?.effects[0]?.op === 'walk' && none?.effects[0]?.place === place, true, '身上没有货：不会空手走回去交');
});

// ── 九、ADMIT_REFUSED 不再吞结构错（规格二.3；破坏：恢复 ADMIT_REFUSED 吞结构错） ──

test('10 菜单不吞结构错：某个原语的写者在准入时抛参数不合、所指不存在、写者未建这三种码——菜单显式报出同一个码，不把这条动作悄悄藏掉；世界里的拒绝（不带给玩家看的原因）照旧只是不列；写者装回，菜单照常', async () => {
  const { g, avatar } = await world('c5-admit-');
  /** @type {any} 写者表按装配后的原样临时换掉一项、用完装回（同收口四用例 12） */
  const E = g.engine;
  const OP = 'offer.post';
  /** 新拷一份状态再投影（不读本局已有的菜单缓存；同收口四用例 12 的做法）。 */
  const fresh = () => menuOf(E, structuredClone(g.state), avatar);
  assert.ok(fresh().affordances.some((/** @type {any} */ a) => a.act === 'act_offer_post'), '前提：菜单列着挂单');
  const writer = E.primitiveWriters.get(OP);
  assert.equal(typeof writer, 'function', '前提：挂单原语由规则层写者处理');
  try {
    for (const code of ['E-EFF-PARAM', 'E-DIM-REF-MISSING', 'E-ACT-WRITER-NOT-READY']) {
      E.primitiveWriters.set(OP, () => { throw new KernelError(code, {}, 'broken on purpose'); });
      assert.throws(() => fresh(), (/** @type {any} */ e) => e instanceof KernelError && e.code === code, `${code}：菜单照抛，不吞成「不列」`);
    }
    // 世界里的拒绝（没有给玩家看的原因）：不列、也不说，菜单不抛。
    E.primitiveWriters.set(OP, () => { throw new KernelError('E-ACT-PRECONDITION', {}, 'not now'); });
    const quiet = fresh();
    assert.deepEqual([quiet.affordances.some((/** @type {any} */ a) => a.act === 'act_offer_post'), quiet.unavailable.some((/** @type {any} */ u) => u.act === 'act_offer_post')], [false, false]);
  } finally { E.primitiveWriters.set(OP, writer); }
  assert.ok(fresh().affordances.some((/** @type {any} */ a) => a.act === 'act_offer_post'), '写者装回：菜单照常列出挂单');
});

// ── 十、静态扫描：决策层不直读账簿（规格二.1；破坏：心智改回远查 offerOrNull / openBook） ──

test('11 静态扫描：居民决策三个文件（act/mind、act/work-mind、economy/trade-mind）与菜单、家户自述不直读要约账簿——从 offers.mjs 只引窄读口，源码里不出现账簿直读的名字', () => {
  const src = (/** @type {string} */ rel) => readFileSync(new URL(`../../server-plugin/rules/${rel}`, import.meta.url), 'utf8');
  /** 去掉注释后的代码。 */
  const code = (/** @type {string} */ s) => s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/^\s*\/\/.*$/, '')).join('\n');
  /** 从 offers.mjs 引了哪些名字。 */
  const fromOffers = (/** @type {string} */ s) => [...code(s).matchAll(/import\s*\{([^}]*)\}\s*from\s*'[^']*\/offers\.mjs'/g)].flatMap((m) => m[1].split(',').map((x) => x.trim()).filter((x) => x !== '')).sort();
  // 账簿直读的名字：整本账簿、全部作数的单、按 id 直查、账簿内部读法、账簿的状态键。
  const BOOK = /\b(openBook|liveOffers|liveIndex|offerOrNull|bookOf|findOffer|tradeOffers|tradeOffersClosed)\b/;
  // 各文件从 offers.mjs 能引的：写者入口（挂、撤、续、应、还），本人的自知（自己挂的单、自己说过的话），与调度用的听达读口（只许 mind.mjs 的调度段用）。
  const ALLOWED = {
    'act/mind.mjs': ['counterHeard', 'nextHearing'],
    'act/work-mind.mjs': [],
    'economy/trade-mind.mjs': ['acceptOffer', 'answeredBy', 'cancelOffer', 'counterOffer', 'defaultMinutes', 'giveLot', 'intoHand', 'lastSaid', 'ownOffer', 'ownOffers', 'pendingCounter', 'postOffer', 'renewOffer', 'talkBegan', 'talkPaused'],
    'economy/surplus.mjs': ['ownOffers'],
  };
  for (const [rel, allowed] of Object.entries(ALLOWED)) {
    const s = src(rel);
    assert.deepEqual(fromOffers(s), allowed, `${rel} 从 offers.mjs 引的名字`);
    assert.equal(BOOK.test(code(s)), false, `${rel} 的代码里不该出现账簿直读：${code(s).match(BOOK)?.[0]}`);
  }
  // 菜单目录：要约只经此处投影与自知（offersKnown）读，不按 id 直查账簿。
  assert.equal(BOOK.test(code(src('act/catalog.mjs'))), false, `act/catalog.mjs 不该按 id 直查账簿：${code(src('act/catalog.mjs')).match(BOOK)?.[0]}`);
  // mind.mjs 里的两个听达读口只在调度段用（何时该叫醒谁），拿主意（decide / decideOnce）里不出现。
  const mind = code(src('act/mind.mjs'));
  const deciding = mind.slice(mind.indexOf('export function decide('), mind.indexOf('function forHome('));
  assert.ok(deciding.length > 0, '前提：切得出拿主意那一段');
  assert.equal(/\b(counterHeard|nextHearing)\b/.test(deciding), false, '拿主意那一段不读调度用的听达读口');
});

// ── 十一、存读档续玩（常识情景：带期限的单、续期后存档再读） ──

test('12 存读档：经菜单挂带期限的单、续期，存槽后复演——到期时刻、挂单视野与整份状态逐字节一致；读回的那一局里单子照样在到期那一分钟失效', async () => {
  const dir = root('c5-save-');
  const g = await init(express.Router(), { saveRoot: dir });
  const avatar = spawn(g);
  const t0 = now(g);
  // 出物取挂单卡的头一个候选，求物取级联对它放行的头一个（按候选编号选，不写物名）。
  const card = entry(g, 'act_offer_post');
  assert.ok(card && card.slots.goods.length > 0, '前提：化身随身有可挂的货');
  const wantAt = card.cascade.want.allow[0][0];
  assert.ok(Number.isInteger(wantAt), '前提：有可求的货');
  ok(g.act({ act: 'act_offer_post', slots: { goods: 0, want: wantAt }, numbers: { qty: 1, wantQty: 9000, minutes: 30 } }));
  const mine = g.state.tradeOffers.offers.find((/** @type {any} */ o) => o.maker === avatar);
  ok(g.act({ act: 'act_offer_renew', targets: { offer: mine.id }, numbers: { minutes: 15 } }));
  assert.equal(offer(g, mine.id).expiresAtMinute, t0 + 30 + 15);
  const saved = saveSlot(g);
  const back = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(back.saveDigest, saved.saveDigest);
  assert.equal(canonical(back.state), canonical(g.state), '读回的状态逐字节一致');
  assert.deepEqual(offersInView(back.engine, back.state, avatar), offersInView(g.engine, g.state, avatar), '读回的挂单视野一致');
  assert.equal(back.state.tradeOffers.offers.find((/** @type {any} */ o) => o.id === mine.id).expiresAtMinute, t0 + 45);
  // 读回的那一局接着推进到到期那一分钟：单子失效。
  ok(back.advance(t0 + 45 - clockMinute(back.engine, back.state)));
  assert.equal(clockMinute(back.engine, back.state), t0 + 45, '前提：读回的那一局到了到期那一分钟');
  assert.equal(offersInView(back.engine, back.state, avatar).some((/** @type {any} */ o) => o.id === mine.id), false, '到期即失效');
});

// ── 十二、两头都不插话（盲审 R2，李白 12-13 裁定；破坏：删掉本人这一头的守卫） ──

test('13 不另开话头：居民甲冲化身还了价、化身听完还没答时，化身不能转头去跟空闲的居民乙讲价——菜单不列乙的单并写明「正跟另一个人谈着」、原语同拒；甲刚开口、化身还没听完的那一分钟同样被占着，原因另写「有人正冲你开口」（那句话眼前还看不到）；接着答甲、照牌价应乙的单都不受影响，乙这时也插不进来；接下甲那句，或不理他、等那句过期，才轮得到乙。居民同一条：化身刚冲甲开口时，甲转头跟乙讲价（规则层入口）同拒', async () => {
  const { g, avatar, npc, two } = await world('c5-own-talk-');
  const turn = turnMinutes(g.engine);
  const counterable = () => entry(g, 'act_offer_counter')?.slots.offer ?? [];
  const whyNot = (/** @type {string} */ id) => blocked(g, 'act_offer_counter').find((/** @type {any} */ u) => u.slots.offer === id)?.facts.reason;
  /** who 此刻醒着、手上没有活动（当面答话、成交的人都得这样；夹具只在这样的时刻替居民开口）。 */
  const freeNow = (/** @type {string} */ who) => idle(g, who) && awake(g.engine, g.state, who).ok;
  // 乙（two）摆一张卖单：5 件口粮要 10 枚（化身付得起）。
  const stall = rule(g, postOffer, { from: acct(g, two, RATION), qty: 5, wantTo: acct(g, two, COIN), wantQty: 10, expiresAtMinute: standsUntil(g) });
  ok(stall);
  assert.ok(counterable().includes(stall.out.id), '前提：化身没在跟谁谈时，还得了乙这张单的价');

  // 居民同一条（规则层 counterOffer，居民自己还价走的就是它）：甲（npc）摆一张卖单，化身冲它开了口；同一分钟里甲还没听完这句，他转头去跟乙讲价——
  // 同拒，原因是「有人正冲你开口」。（甲听完之后的那一支不在居民身上断言：听到的那一分钟他自己拿主意——接下、还回一句或转身去忙，哪一种都由不得夹具，
  // 那一支在下面用没有自己决策轮的化身走同一个规则层入口来核。）
  const askA = rule(g, postOffer, { from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 99, expiresAtMinute: standsUntil(g) });
  ok(askA);
  ok(g.act({ act: 'act_offer_counter', targets: { offer: askA.out.id, goods: COIN }, numbers: { qty: 8, wantQty: 5 } }));
  const toA = offers(g).find((o) => o.maker === avatar && o.replyTo === askA.out.id);
  assert.ok(toA, '前提：化身冲甲说出口了');
  assert.deepEqual([freeNow(npc), freeNow(two)], [true, true], '前提：甲、乙此刻都醒着、手上没事');
  assert.equal(now(g) < toA.createdAtMinute + turn, true, '前提：化身这句刚出口，甲还没听完');
  const turnAway = () => rule(g, counterOffer, { offer: stall.out.id, from: acct(g, npc, COIN), qty: 3, wantTo: acct(g, npc, RATION), wantQty: 5 });
  refusedFor(turnAway(), 'E-ACT-PRECONDITION', 'why_being_spoken_to', '化身刚冲甲开口，甲撇下他另开话头');
  // 化身撤回那句：甲这才跟乙开得了口。说出口后随即撤回，甲的卖单也撤掉，场上只留乙那张单。
  ok(rule(g, cancelOffer, { offer: toA.id, by: avatar }));
  const freed = turnAway();
  ok(freed);
  ok(rule(g, cancelOffer, { offer: freed.out.id, by: npc }));
  ok(rule(g, cancelOffer, { offer: askA.out.id, by: npc }));

  // 化身这一头。化身摆一张求购单（1 枚求 9000 件，没人接得了）；甲当面还一句：出 5 件口粮要 4 枚。化身等到听完。
  const bid = playerPosts(g, avatar, COIN, 1, RATION, 9000, STANDS);
  assert.ok(counterable().includes(stall.out.id), '前提：甲开口之前，化身还得了乙的价');
  assert.ok(freeNow(npc), '前提：甲此刻醒着、手上没事');
  const said = rule(g, counterOffer, { offer: bid.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 4 });
  ok(said);
  // 化身经规则层入口（居民还价用的同一个 counterOffer，没有化身锁）冲乙的单还价：与菜单、原语对照，三处得是同一条拒因。
  const viaRule = () => rule(g, counterOffer, { offer: stall.out.id, from: acct(g, avatar, COIN), qty: 4, wantTo: acct(g, avatar, RATION), wantQty: 5 });
  const viaPrimitive = () => g.submitProposal({ effects: [{ op: 'offer.counter', offer: stall.out.id, from: acct(g, avatar, COIN), qty: 4, wantQty: 5 }] });
  // 甲刚开口的这一分钟（化身还没听完）：挂单表里还没有甲这句，可已经被占着——还价卡不列乙的单，原因写的是「有人正冲你开口」，不是「接下他那句」（那句还看不到、也接不了）；原语、规则层入口同拒。
  assert.equal(now(g) < said.out.createdAtMinute + turn, true, '前提：甲这句刚出口，化身还没听完');
  assert.deepEqual([viewRow(g, said.out.id), offersInView(g.engine, g.state, avatar).some((/** @type {any} */ o) => o.id === said.out.id)], [undefined, false], '还没听完：挂单表里还没有甲这句');
  assert.deepEqual([offer(g, stall.out.id).status, freeNow(two)], ['open', true], '前提：乙的单还摆着，乙醒着、手上没事');
  assert.equal(counterable().includes(stall.out.id), false, '甲正冲化身开口：还价不列乙的单');
  assert.equal(whyNot(stall.out.id), 'why_being_spoken_to', text(blocked(g, 'act_offer_counter')));
  refusedFor(viaPrimitive(), 'E-ACT-PRECONDITION', 'why_being_spoken_to', '甲刚开口，化身撇下他另开话头（原语）');
  refusedFor(viaRule(), 'E-ACT-PRECONDITION', 'why_being_spoken_to', '甲刚开口，化身撇下他另开话头（规则层入口）');
  const heard = g.act({ act: 'act_wait', numbers: { minutes: 10 } });
  ok(heard);
  assert.deepEqual([heard.stoppedByWatch, heard.advancedMinutes], [true, turn], '前提：化身听完了甲这句');
  assert.deepEqual([offer(g, said.out.id).status, offer(g, stall.out.id).status, freeNow(two)], ['open', 'open', true], '前提：甲那句还作数、没答；乙的单还摆着，乙醒着、手上没事');
  assert.equal(offersInView(g.engine, g.state, avatar).some((/** @type {any} */ o) => o.id === said.out.id), true, '听完了：甲这句在挂单表里');
  // 转头想跟乙讲价：还价卡不列乙的单，「此刻做不了」写明原因；原语同拒，话没说出口。
  assert.equal(counterable().includes(stall.out.id), false, '正跟甲谈着：还价不列乙的单');
  assert.equal(whyNot(stall.out.id), 'why_in_talk', text(blocked(g, 'act_offer_counter')));
  refusedFor(viaPrimitive(), 'E-ACT-PRECONDITION', 'why_in_talk', '化身撇下甲另开话头（原语）');
  refusedFor(viaRule(), 'E-ACT-PRECONDITION', 'why_in_talk', '化身撇下甲另开话头（规则层入口）');
  assert.equal(offers(g).some((o) => o.maker === avatar && o.replyTo === stall.out.id), false, '被拒的话没有说出口');
  // 不受影响的：接着答甲；照牌价一口应下乙的单（不是开话头）。乙这时想冲化身的求购单还价也插不进来（被两个人同时搭话：后开口的那个被拒）。
  assert.ok(counterable().includes(said.out.id), '接着答甲不受限');
  assert.ok((entry(g, 'act_offer_accept')?.slots.offer ?? []).includes(stall.out.id), '照牌价应乙的单不算另开话头');
  refusedFor(rule(g, counterOffer, { offer: bid.id, from: acct(g, two, RATION), qty: 5, wantTo: acct(g, two, COIN), wantQty: 3 }), 'E-ACT-PRECONDITION', 'why_maker_in_talk', '乙插话');
  // 接下甲那句（成交）：话头了结，立刻轮得到乙。
  ok(g.act({ act: 'act_offer_accept', targets: { offer: said.out.id } }));
  assert.equal(offer(g, said.out.id).status, 'filled');
  assert.deepEqual([offer(g, stall.out.id).status, freeNow(two)], ['open', true], '前提：乙的单还摆着，乙醒着、手上没事');
  assert.ok(counterable().includes(stall.out.id), '接下甲那句之后：还价又列乙的单');
  assert.equal(blocked(g, 'act_offer_counter').some((/** @type {any} */ u) => u.facts.reason === 'why_in_talk'), false);

  // 再来一回，这回不理他：化身新摆一张求购单，甲又当面还一句；化身听完不答——照样被占着，把自己摆的单撤了也一样（甲那句还作数）。
  const bid2 = playerPosts(g, avatar, COIN, 1, RATION, 9000, STANDS);
  assert.ok(freeNow(npc), '前提：甲此刻醒着、手上没事');
  const again = rule(g, counterOffer, { offer: bid2.id, from: acct(g, npc, RATION), qty: 5, wantTo: acct(g, npc, COIN), wantQty: 4 });
  ok(again);
  const until = Number(offer(g, again.out.id).expiresAtMinute);
  const heard2 = g.act({ act: 'act_wait', numbers: { minutes: 10 } });
  ok(heard2);
  assert.deepEqual([heard2.stoppedByWatch, heard2.advancedMinutes], [true, turn], '前提：化身听完了甲第二句');
  for (const o of offers(g).filter((x) => x.maker === avatar && x.status === 'open')) ok(rule(g, cancelOffer, { offer: o.id, by: avatar }));
  assert.deepEqual([offer(g, again.out.id).status, offer(g, stall.out.id).status, freeNow(two)], ['open', 'open', true], '前提：甲第二句还作数；乙的单还摆着，乙醒着、手上没事');
  assert.equal(counterable().includes(stall.out.id), false, '又被甲占着：还价不列乙的单');
  assert.equal(whyNot(stall.out.id), 'why_in_talk', text(blocked(g, 'act_offer_counter')));
  // 等到甲那句过期的那一分钟（同一句话只收住等待一回，这回一直等到头）：不再被占着，经菜单冲乙说出口。
  ok(g.act({ act: 'act_wait', numbers: { minutes: until - now(g) } }));
  assert.equal(now(g), until, '前提：到了甲那句过期的那一分钟');
  assert.deepEqual([offer(g, stall.out.id).status, freeNow(two)], ['open', true], '前提：乙的单还摆着，乙醒着、手上没事');
  assert.ok(counterable().includes(stall.out.id), '甲那句过期了：还价又列乙的单');
  ok(g.act({ act: 'act_offer_counter', targets: { offer: stall.out.id, goods: COIN }, numbers: { qty: 4, wantQty: 5 } }));
  assert.ok(offers(g).some((o) => o.maker === avatar && o.replyTo === stall.out.id && o.counterparty === two), '化身冲乙说出口了');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
