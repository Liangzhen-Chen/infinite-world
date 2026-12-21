// 收口六常识矩阵（三）：挂单、应单、还价、撤单、续期——每个动作 × 六类常识（见底、跨村、中途变化、空手满包、连做两次、存读档）各一格；
// 另为没有菜单入口的三条底层原语 transfer、trade、provision 补守恒与关键边界（PRIMITIVES）。
// 真实开局、真实入口，不 mock、不改世界数据。底档只建一次（tests/support/consol6-matrix.mjs），每格从它拷一份世界走自己的情景。
// 买卖的另一方是第二个由玩家控制的人（经 create 原语与玩家席位边建出，摆在化身身边）：他挂单、应单、还价、撤单走的是同一批原语（offer.*），全进输入日志，读档复演得出来。
// 人、货、钱、地点一律从菜单、此处投影与世界数据里现找，本文件不写任何地名、人名、物名。
// 期望值由世界数据与规则推出（双方开局手上的件数、单上写的量与价、规则表里一句话的时长），不读被测动作的回包反推；每格都核具体后果（两边余额、单的状态与到期时刻、拒因与事实）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isBusy, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { isLoose, isMedium, openAccount } from '../../server-plugin/rules/economy/ledger.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { offersStanding } from '../../server-plugin/rules/social/observer.mjs';
import { drawHere, drawnRoom, vesselOf } from '../../server-plugin/rules/place/resource-field.mjs';
import { minutesPerDay } from '../../server-plugin/rules/time_env/calendar.mjs';
import { offerOrNull, tradeRecords } from '../support/ledger-num.mjs';
import {
  actionRows, addPartner, blocked, card, carried, cell, chooseOrigin, conserved, edges, facilityOf, foreignPlace, fork, grant, inHandOf, instancePrefix, laid, liquidAt, moveTo, now, ok, once, openBare, play, rebase, refusedClean, registerCells, registering,
  saveLoadCell, snap, spot, stow, total, tx, untilBusy, walkTo, whole, wornKind,
} from '../support/consol6-matrix.mjs';

export const DOMAIN = 'trade';

// 本域各格互相要点名的动作行（登记表的键）。
const POST = 'act_offer_post';
const ACCEPT = 'act_offer_accept';
const COUNTER = 'act_offer_counter';
const CANCEL = 'act_offer_cancel';
const RENEW = 'act_offer_renew';

// ---- 底档（各只建一次，此后只读、逐格拷贝）----
const bare = once(() => openBare('c6x-'));
const home = once(async () => rebase(chooseOrigin(fork(await bare()))));
/** 化身与另一个受控的人同处一地（第 0 天第 0 分钟）；partner 是那个人。 */
const pair = once(async () => { const g = fork(await home()); const partner = addPartner(g); return rebase(g, { partner }); });
/** 同上，推进到世界里有人的活动正进行到一半（存读档的格用）。 */
const pairBusy = once(async () => { const g = fork(await pair()); untilBusy(g); return rebase(g); });
/** 对方在老家摆着一张单（homeOffer：1 件货换 2 枚钱），化身真走到了邻近聚落（far）；homeAt 是老家那一处。 */
const pairAbroad = once(async () => {
  const g = fork(await pair());
  const homeAt = spot(g);
  const far = foreignPlace(g);
  const homeOffer = posted(g, wares(g, g.partner), 1, purse(g).resource, 2);
  walkTo(g, far);
  return rebase(g, { homeAt, far, homeOffer });
});

// ---- 各格共用的读法 ----
/** 挂单缺省摆多久（rules.economyLedger.offerDefaultMinutes，界面预填的那个数）。 */
const stands = (/** @type {any} */ g) => Number(ruleValue(g.engine.docData, 'economyLedger', 'offerDefaultMinutes'));
/** 一句话说完要几分钟（rules.economyLedger.bargainTurnMinutes）。 */
const turn = (/** @type {any} */ g) => Number(ruleValue(g.engine.docData, 'economyLedger', 'bargainTurnMinutes'));
/** 随身的那批钱。 */
function purse(/** @type {any} */ g, /** @type {string} */ who = g.who) {
  const lot = carried(g, who).find((a) => isMedium(g.engine, a.resource) && isLoose(g.engine, a.account) && a.balance >= 6);
  assert.ok(lot !== undefined, `前提：${who} 随身有一批钱（六枚以上）`);
  return lot;
}
/** 随身的一种挂得出的散货（不是钱；两件以上，只此一批）：两个人开局带的是同一种。 */
function wares(/** @type {any} */ g, /** @type {string} */ who = g.who) {
  const listed = card(g, POST, who)?.slots.goods ?? [];
  const lot = carried(g, who).find((a) => !isMedium(g.engine, a.resource) && isLoose(g.engine, a.account) && listed.includes(a.resource) && a.balance >= 2 && total(g, a.resource, who) === a.balance);
  assert.ok(lot !== undefined, `前提：${who} 随身有一种挂得出的散货（两件以上，只此一批）`);
  return lot;
}
/** 账簿里还摆着的单（未结的）。 */
const book = (/** @type {any} */ g) => Object(g.state.tradeOffers).offers ?? [];
const liveOf = (/** @type {any} */ g, /** @type {string} */ maker) => book(g).filter((/** @type {any} */ o) => o.maker === maker).map((/** @type {any} */ o) => String(o.id));
/** 按代号读一张单（摆着的或已终结的；件数转成数）。 */
const offer = (/** @type {any} */ g, /** @type {string} */ id) => offerOrNull(g.engine, g.state, id);
/** 经原语挂一张单（lot 的持有人出 qty 件，求 wantQty 件 want；摆 minutes 分钟），返回新单的代号。进输入日志。 */
function posted(/** @type {any} */ g, /** @type {any} */ lot, /** @type {number} */ qty, /** @type {string} */ want, /** @type {number} */ wantQty, /** @type {number} */ minutes = stands(g)) {
  const before = new Set(book(g).map((/** @type {any} */ o) => o.id));
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: lot.account, qty, wantResource: want, wantQty, minutes }] }), '前提：挂出一张单');
  const fresh = book(g).filter((/** @type {any} */ o) => !before.has(o.id));
  assert.equal(fresh.length, 1, '前提：账簿里恰多一张单');
  return String(fresh[0].id);
}
/** 对方应单（经应单原语，付他随身的那一批 want 货）。进输入日志。 */
const acceptBy = (/** @type {any} */ g, /** @type {string} */ id, /** @type {any} */ payLot) => g.submitProposal({ effects: [{ op: 'offer.accept', offer: id, from: payLot.account }] });
/** 甲在井边打的那几件水（够试几笔交割，远装不满一只罐）。 */
const DRAWN = 5;
/**
 * 水要容器装的情景：化身（甲）走到井边真打了 DRAWN 件水；另一个受控的人（乙）站在跟前，却把随身的容器全放在了脚下——他身上再没有装得下水的地方。
 * 交回 {g, d（井里那种要容器装的东西）, water（甲随身的那批水）, vessels（乙放下的各批容器）, pickUp（让乙从脚下拿起一只空容器）}。
 */
async function waterForTheEmptyHanded() {
  const g = fork(await pair());
  const well = facilityOf(g);
  walkTo(g, well);
  moveTo(g, g.partner, well);
  const d = liquidAt(g, well);
  const fill = drawHere(g.engine, g.state, g.who, well, d);
  assert.ok(fill !== null && fill.qty >= DRAWN, '前提：甲随身的容器装得下这几件水');
  ok(g.submitProposal({ effects: [{ op: 'take', actor: g.who, place: well, stock: d.stock, method: fill.effect.method, effortMinutes: 1, maxQty: DRAWN }] }), '前提：甲在井边打水');
  const water = carried(g).find((a) => a.resource === d.product);
  assert.ok(water !== undefined && water.balance === DRAWN && total(g, d.product) === DRAWN, '前提：甲随身恰有这几件水，只此一批');
  const vessels = carried(g, g.partner).filter((a) => vesselOf(g.engine, g.state, a.account) !== null);
  assert.ok(vessels.length > 0, '前提：乙开局随身有容器');
  for (const a of vessels) ok(stow(g, a.account, a.balance, 'put', g.partner), '前提：乙把容器放下');
  assert.deepEqual([drawnRoom(g.engine, g.state, g.partner, d), total(g, d.product, g.partner)], [0, 0], '前提：乙身上再没有装得下水的地方，也没有水');
  const pickUp = () => {
    const down = laid(g, g.partner).find((a) => vesselOf(g.engine, g.state, a.account) !== null);
    assert.ok(down !== undefined, '前提：乙脚下放着容器');
    ok(stow(g, down.account, 1, 'pick', g.partner), '乙拿起一只空容器');
    assert.ok(drawnRoom(g.engine, g.state, g.partner, d) >= 1, '前提：乙拿起容器后装得下水了');
    return down;
  };
  return { g, d, water, vessels, pickUp };
}
/**
 * 同上情景，另经开局来源给乙入账 n 只散货空罐（没有持有边、当面转得了手；与他放下的那些容器同一种货，只是不是逐件物）：他身上装得下水的只有这几只罐。多交回 jar（那批罐）。
 * @param {number} n
 */
async function withLooseJars(n) {
  const s = await waterForTheEmptyHanded();
  const account = grant(s.g, s.g.partner, s.vessels[0].resource, n);
  assert.ok(account !== null, '前提：给乙入账散货罐');
  const jar = carried(s.g, s.g.partner).find((a) => a.account === account);
  assert.ok(jar !== undefined && jar.balance === n && isLoose(s.g.engine, jar.account) && edges(s.g, jar.account, s.g.partner).length === 0 && vesselOf(s.g.engine, s.g.state, jar.account) !== null, '前提：乙随身有这几只散货空罐（是容器、不挂持有边）');
  assert.ok(drawnRoom(s.g.engine, s.g.state, s.g.partner, s.d) >= 1, '前提：罐还在身上时乙装得下水');
  return { ...s, jar };
}
/** 这个人随身的散货罐有几只（放下的、逐件的不算）。 */
const looseJars = (/** @type {any} */ w, /** @type {string} */ who, /** @type {string} */ resource) => carried(w, who).filter((a) => a.resource === resource && isLoose(w.engine, a.account)).reduce((n, a) => n + a.balance, 0);
/** 语言包里这条拒因的说法（页面按拒因代号查它）。 */
const labelOf = (/** @type {string} */ reason) => JSON.parse(readFileSync(new URL('../../world/i18n/labels.zh.json', import.meta.url), 'utf8'))[reason]?.label;
/** 两个人各自的（钱, 货）件数。 */
const holdings = (/** @type {any} */ g, /** @type {string} */ coin, /** @type {string} */ goods) => [g.who, g.partner].map((id) => [total(g, coin, id), total(g, goods, id)]);
/** 菜单的挂单视野里的一张单。 */
const seen = (/** @type {any} */ g, /** @type {string} */ id, /** @type {string} */ who = g.who) => g.menu(who).offers.find((/** @type {any} */ o) => o.id === id);

import { obligationCells } from '../support/obligation-cells.mjs';
export const CELLS = {
  ...obligationCells(pair, purse, wares),
  [POST]: {
    depletion: cell('手上有几件就至多挂几件：多挂 1 件被拒（带实有与所需）；全数挂出、对方应单后，货恰归零、钱恰多出单上写的数', async (act) => {
      const g = fork(await pair());
      const [mine, coin, theirCoin] = [wares(g), purse(g), purse(g, g.partner)];
      const n = mine.balance;
      const PRICE = 4;
      refusedClean(g, () => play(g, act, { targets: { goods: mine.resource, want: coin.resource }, numbers: { qty: n + 1, wantQty: PRICE, minutes: stands(g) } }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_enough', facts: { have: n, want: n + 1 } }, '比手上多挂 1 件');
      const before = holdings(g, coin.resource, mine.resource);
      ok(play(g, act, { targets: { goods: mine.resource, want: coin.resource }, numbers: { qty: n, wantQty: PRICE, minutes: stands(g) } }));
      const [id] = liveOf(g, g.who);
      assert.deepEqual([offer(g, id).give.qty, offer(g, id).want.qty, inHandOf(g, mine.resource)], [n, PRICE, n], '全数挂出；挂单不扣不锁，货还在手上');
      ok(acceptBy(g, id, theirCoin), '对方应单');
      assert.deepEqual(holdings(g, coin.resource, mine.resource), [[before[0][0] + PRICE, 0], [before[1][0] - PRICE, before[1][1] + n]], '成交：货恰归零、钱恰多出单上写的数；对方反过来');
      assert.deepEqual([offer(g, id).status, liveOf(g, g.who)], ['filled', []], '单成交收走');
      assert.equal(card(g, act)?.slots.goods.includes(mine.resource) ?? false, false, '货卖光了：不再是挂单出物');
      conserved(g, '成交之后');
      whole(g, '成交之后', [g.who, g.partner]);
    }),
    'cross-village': cell('人在外村挂的单摆在外村那一处：留在老家的人看不见、也应不了（不在一处），两边余额零变化', async (act) => {
      const g = fork(await pairAbroad());
      const [mine, coin, theirCoin] = [wares(g), purse(g), purse(g, g.partner)];
      ok(play(g, act, { targets: { goods: mine.resource, want: coin.resource }, numbers: { qty: 1, wantQty: 2, minutes: stands(g) } }));
      const [id] = liveOf(g, g.who);
      assert.equal(offer(g, id).place, g.far, '单摆在外村那一处');
      assert.equal(seen(g, id)?.mine, true, '挂单人自己看得见');
      assert.equal(seen(g, id, g.partner), undefined, '留在老家的人看不见这张单');
      refusedClean(g, () => acceptBy(g, id, theirCoin), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '留在老家的人隔空应单');
      assert.equal(offer(g, id).status, 'open', '单还摆着');
    }),
    'mid-change': cell('选好了要挂的货、提交前把它放下了：照原先选的提交被拒（那批货已不在候选里），直接交原语也被拒（先拿起）、零变化', async (act) => {
      const g = fork(await pair());
      const [mine, coin] = [wares(g), purse(g)];
      assert.ok(card(g, act).slots.goods.includes(mine.resource), '前提：菜单列出这批货可挂');
      ok(stow(g, mine.account, mine.balance, 'put'), '提交前：这批货被放下了');
      refusedClean(g, () => play(g, act, { targets: { goods: mine.resource, want: coin.resource }, numbers: { qty: 1, wantQty: 2, minutes: stands(g) } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '照原先选的货提交');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.post', from: mine.account, qty: 1, wantResource: coin.resource, wantQty: 2, minutes: stands(g) }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_already_put_down' }, '直接交挂单原语');
      assert.deepEqual(liveOf(g, g.who), [], '没有挂出任何单');
    }),
    'empty-or-full': cell('手上一件都没有（全交给了别人）：那种货不在挂单出物里；直接交原语被拒（数量不够，实有 0、所需 1）、零变化', async (act) => {
      const g = fork(await pair());
      const [mine, coin, theirs] = [wares(g), purse(g), wares(g, g.partner)];
      ok(g.submitProposal({ effects: [{ op: 'transfer', from: mine.account, to: theirs.account, qty: mine.balance }] }), '前提：把货全交给对方');
      assert.equal(total(g, mine.resource), 0, '前提：手上一件不剩');
      assert.equal(card(g, act)?.slots.goods.includes(mine.resource) ?? false, false, '没货：不在挂单出物里');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.post', from: mine.account, qty: 1, wantResource: coin.resource, wantQty: 2, minutes: stands(g) }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_enough', facts: { have: 0, want: 1 } }, '空手挂单');
    }),
    twice: cell('连挂两张（各 1 件换 2 枚）：是两张各自作数的单，货不因挂单变少；对方各应一次，货恰少 2 件、钱恰多 4 枚', async (act) => {
      const g = fork(await pair());
      const [mine, coin, theirCoin] = [wares(g), purse(g), purse(g, g.partner)];
      const before = holdings(g, coin.resource, mine.resource);
      const spec = { targets: { goods: mine.resource, want: coin.resource }, numbers: { qty: 1, wantQty: 2, minutes: stands(g) } };
      ok(play(g, act, spec));
      ok(play(g, act, spec));
      const ids = liveOf(g, g.who);
      assert.equal(new Set(ids).size, 2, '两张各自作数的单');
      assert.deepEqual([inHandOf(g, mine.resource), ids.map((id) => seen(g, id)?.mine)], [mine.balance, [true, true]], '货不因挂单变少，两张都在自己的挂单视野里');
      for (const id of ids) ok(acceptBy(g, id, theirCoin), `对方应 ${id}`);
      assert.deepEqual(holdings(g, coin.resource, mine.resource), [[before[0][0] + 4, before[0][1] - 2], [before[1][0] - 4, before[1][1] + 2]], '两张都成交：货恰少 2 件、钱恰多 4 枚');
      assert.deepEqual(liveOf(g, g.who), [], '两张都收走，不留脏单');
    }),
    'save-load': cell('挂单前后各存读一次：读档后挂与不存读直接挂，单的内容、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await pairBusy());
      const [mine, coin] = [wares(g), purse(g)];
      const until = now(g) + stands(g);
      saveLoadCell(g, (w) => play(w, act, { targets: { goods: mine.resource, want: coin.resource }, numbers: { qty: 1, wantQty: 2, minutes: stands(g) } }), (w, r) => {
        assert.equal(r.ok, true);
        const [id] = liveOf(w, w.who);
        assert.deepEqual([offer(w, id).give.qty, offer(w, id).want.qty, offer(w, id).expiresAtMinute], [1, 2, until], '挂出 1 件换 2 枚，到期时刻是此刻加所摆的分钟');
      }, '挂单');
    }),
  },

  [ACCEPT]: {
    depletion: cell('要价恰是手上全部的钱：应单成、钱恰归零、货恰多 1 件；再来一张只要 1 枚的单也应不了（数量不够，实有 0、所需 1）、零变化', async (act) => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const before = holdings(g, coin.resource, theirs.resource);
      const all = posted(g, theirs, 1, coin.resource, coin.balance);
      ok(play(g, act, { targets: { offer: all } }));
      assert.deepEqual(holdings(g, coin.resource, theirs.resource), [[0, before[0][1] + 1], [before[1][0] + coin.balance, before[1][1] - 1]], '钱恰归零、货恰多 1 件；对方反过来');
      const cheap = posted(g, theirs, 1, coin.resource, 1);
      assert.equal(card(g, act)?.slots.offer.includes(cheap) ?? false, false, '没钱：这张单不进应单候选');
      assert.deepEqual([seen(g, cheap)?.cannot?.facts.reason, Number(seen(g, cheap)?.cannot?.facts.have), Number(seen(g, cheap)?.cannot?.facts.want)], ['why_not_enough', 0, 1], '挂单视野写明自己付不出：实有 0、所需 1');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.accept', offer: cheap, from: coin.account }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_enough', facts: { have: 0, want: 1 } }, '一枚钱都没有还去应单');
      conserved(g, '成交之后');
      whole(g, '成交之后', [g.who, g.partner]);
    }),
    'cross-village': cell('人在外村：老家摆着的那张单不在眼前、不在应单候选里，隔空去应被拒（不在一处），两边余额零变化', async (act) => {
      const g = fork(await pairAbroad());
      const coin = purse(g);
      assert.equal(offer(g, g.homeOffer).place, g.homeAt, '前提：那张单摆在老家');
      assert.equal(seen(g, g.homeOffer), undefined, '人在外村：看不见老家的单');
      assert.equal(card(g, act)?.slots.offer.includes(g.homeOffer) ?? false, false, '也不在应单候选里');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.accept', offer: g.homeOffer, from: coin.account }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '隔着村子应老家的单');
      assert.equal(offer(g, g.homeOffer).status, 'open', '单还摆着');
    }),
    'mid-change': cell('选好了要应的单、提交前摊主走开了：照原先选的提交被拒（那张单已不在候选里），直接交原语也被拒（摊主不在）、零变化', async (act) => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const id = posted(g, theirs, 1, coin.resource, 2);
      assert.ok(card(g, act)?.slots.offer.includes(id), '前提：这张单在应单候选里');
      moveTo(g, g.partner, facilityOf(g));
      assert.equal(seen(g, id)?.makerAway, true, '摊主走开了：挂单视野标明');
      refusedClean(g, () => play(g, act, { targets: { offer: id } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '照原先选的单提交');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.accept', offer: id, from: coin.account }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_maker_away' }, '直接交应单原语');
    }),
    'empty-or-full': cell('要价比手上的钱多 1 枚：这张单不进应单候选，「此刻做不了」与挂单视野写明数量不够（带实有与所需）；直接交原语被拒、零变化', async (act) => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const id = posted(g, theirs, 1, coin.resource, coin.balance + 1);
      assert.equal(card(g, act)?.slots.offer.includes(id) ?? false, false, '付不起：不进应单候选');
      const told = blocked(g, act).find((/** @type {any} */ u) => u.slots.offer === id);
      assert.deepEqual([told?.facts.reason, Number(told?.facts.have), Number(told?.facts.want)], ['why_not_enough', coin.balance, coin.balance + 1], '「此刻做不了」写明数量不够，带实有与所需');
      assert.equal(seen(g, id)?.cannot?.facts.reason, 'why_not_enough', '挂单视野标同一条原因');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.accept', offer: id, from: coin.account }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_enough', facts: { have: coin.balance, want: coin.balance + 1 } }, '付不起还去应单');
    }),
    twice: cell('同一张单应一次成、再应被拒：只成交一次，钱恰少一份、货恰多 1 件，没有第二笔', async (act) => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const before = holdings(g, coin.resource, theirs.resource);
      const id = posted(g, theirs, 1, coin.resource, 2);
      ok(play(g, act, { targets: { offer: id } }));
      refusedClean(g, () => play(g, act, { targets: { offer: id } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '同一张单再应一次');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.accept', offer: id, from: coin.account }] }), { code: 'E-ACT-PRECONDITION' }, '直接交原语再应一次');
      assert.deepEqual(holdings(g, coin.resource, theirs.resource), [[before[0][0] - 2, before[0][1] + 1], [before[1][0] + 2, before[1][1] - 1]], '只成交一次');
      assert.equal(tradeRecords(g.engine, g.state).length, 1, '成交记录只有一笔');
    }),
    'save-load': cell('应单前后各存读一次：读档后应与不存读直接应，两边余额、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await pairBusy());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const before = holdings(g, coin.resource, theirs.resource);
      const id = posted(g, theirs, 1, coin.resource, 2);
      saveLoadCell(g, (w) => play(w, act, { targets: { offer: id } }), (w, r) => {
        assert.equal(r.ok, true);
        assert.deepEqual(holdings(w, coin.resource, theirs.resource), [[before[0][0] - 2, before[0][1] + 1], [before[1][0] + 2, before[1][1] - 1]], '成交：2 枚钱换 1 件货');
      }, '应单');
    }),
  },

  [COUNTER]: {
    depletion: cell('还价拿出的钱至多是手上全部：多 1 枚被拒（带实有与所需）；恰拿出全部，对方听完接下后，钱恰归零、货恰多 1 件', async (act) => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const before = holdings(g, coin.resource, theirs.resource);
      const id = posted(g, theirs, 1, coin.resource, coin.balance + 5);
      refusedClean(g, () => play(g, act, { targets: { offer: id, goods: coin.resource }, numbers: { qty: coin.balance + 1, wantQty: 1 } }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_enough', facts: { have: coin.balance, want: coin.balance + 1 } }, '还价拿出的比手上多 1 枚');
      const t0 = now(g);
      ok(play(g, act, { targets: { offer: id, goods: coin.resource }, numbers: { qty: coin.balance, wantQty: 1 } }));
      const [said] = liveOf(g, g.who);
      assert.deepEqual([offer(g, said).replyTo, offer(g, said).counterparty, offer(g, said).give.qty, offer(g, said).expiresAtMinute], [id, g.partner, coin.balance, t0 + 2 * turn(g)], '这一句是冲那张单、对摊主说的，作数到对方听完再说完一句');
      ok(g.advance(turn(g)));
      ok(acceptBy(g, said, wares(g, g.partner)), '对方听完接下');
      assert.deepEqual(holdings(g, coin.resource, theirs.resource), [[0, before[0][1] + 1], [before[1][0] + coin.balance, before[1][1] - 1]], '钱恰归零、货恰多 1 件；对方反过来');
      conserved(g, '成交之后');
      whole(g, '成交之后', [g.who, g.partner]);
    }),
    'cross-village': cell('人在外村：老家摆着的那张单还不了价——不在候选里，隔空去还被拒（不在一处），零变化', async (act) => {
      const g = fork(await pairAbroad());
      const coin = purse(g);
      assert.equal(card(g, act)?.slots.offer.includes(g.homeOffer) ?? false, false, '老家的单不在还价候选里');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.counter', offer: g.homeOffer, from: coin.account, qty: 1, wantQty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '隔着村子还老家那张单的价');
      assert.deepEqual(liveOf(g, g.who), [], '没有说出任何话');
    }),
    'mid-change': cell('选好了要还价的单、提交前摊主走开了：照原先选的提交被拒（那张单已不在候选里），直接交原语也被拒（摊主不在）、零变化', async (act) => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const id = posted(g, theirs, 1, coin.resource, 5);
      assert.ok(card(g, act)?.slots.offer.includes(id), '前提：这张单在还价候选里');
      moveTo(g, g.partner, facilityOf(g));
      refusedClean(g, () => play(g, act, { targets: { offer: id, goods: coin.resource }, numbers: { qty: 3, wantQty: 1 } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '照原先选的单提交');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.counter', offer: id, from: coin.account, qty: 3, wantQty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_maker_away' }, '直接交还价原语');
    }),
    'empty-or-full': cell('钱放下了、手上拿不出：钱不在还价的出物里；直接交原语被拒（先拿起）、零变化', async (act) => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const id = posted(g, theirs, 1, coin.resource, 5);
      ok(stow(g, coin.account, coin.balance, 'put'), '前提：把钱整批放下');
      assert.equal(card(g, act)?.slots.goods.includes(coin.resource) ?? false, false, '放下了的钱不在还价的出物里');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.counter', offer: id, from: coin.account, qty: 3, wantQty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_already_put_down' }, '钱放下了还去还价');
      assert.deepEqual(liveOf(g, g.who), [], '没有说出任何话');
    }),
    twice: cell('一句一句来：还一句价之后、对方没答之前再还一句被拒（还在等答话）、零变化；作数的话只有头一句', async (act) => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const id = posted(g, theirs, 1, coin.resource, 5);
      ok(play(g, act, { targets: { offer: id, goods: coin.resource }, numbers: { qty: 3, wantQty: 1 } }));
      const [said] = liveOf(g, g.who);
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.counter', offer: id, from: coin.account, qty: 4, wantQty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_awaiting_answer' }, '对方没答就再还一句');
      assert.deepEqual([liveOf(g, g.who), offer(g, said).give.qty, inHandOf(g, coin.resource)], [[said], 3, coin.balance], '作数的话只有头一句（3 枚），钱一枚没动');
    }),
    'save-load': cell('还价前后各存读一次：读档后还与不存读直接还，那句话的内容、整份状态与存档摘要逐字节相同；话过期后两边仍相同', async (act) => {
      const g = fork(await pairBusy());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const id = posted(g, theirs, 1, coin.resource, 5);
      saveLoadCell(g, (w) => play(w, act, { targets: { offer: id, goods: coin.resource }, numbers: { qty: 3, wantQty: 1 } }), (w, r) => {
        assert.equal(r.ok, true);
        const [said] = liveOf(w, w.who);
        assert.deepEqual([offer(w, said).replyTo, offer(w, said).give.qty, offer(w, said).want.qty], [id, 3, 1], '说出一句：3 枚钱换 1 件');
      }, '还价');
    }),
  },

  [CANCEL]: {
    depletion: cell('撤到最后一张：撤一张剩一张，撤掉最后一张后一张不剩，撤单与续期都不再可点；再撤被拒、零变化', async (act) => {
      const g = fork(await pair());
      const [mine, coin] = [wares(g), purse(g)];
      const [a, b] = [posted(g, mine, 1, coin.resource, 2), posted(g, mine, 1, coin.resource, 3)];
      ok(play(g, act, { targets: { offer: a } }));
      assert.deepEqual(liveOf(g, g.who), [b], '撤一张剩一张');
      ok(play(g, act, { targets: { offer: b } }));
      assert.deepEqual([liveOf(g, g.who), offer(g, b).status, offer(g, b).closedAtMinute], [[], 'cancelled', now(g)], '最后一张也撤了：一张不剩');
      assert.deepEqual([card(g, act), card(g, RENEW)], [undefined, undefined], '没有单了：撤单与续期都不再可点');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.cancel', offer: b }] }), { code: 'E-ACT-PRECONDITION' }, '撤过的单再撤');
      assert.equal(inHandOf(g, mine.resource), mine.balance, '货一件没动');
      whole(g, '撤完之后', [g.who, g.partner]);
    }),
    'cross-village': cell('在老家挂了单、人真走去外村：动身那一刻单就撤了（人走了应不了），到了外村没有可撤的，直接交原语被拒、零变化', async (act) => {
      const g = fork(await pair());
      const [mine, coin] = [wares(g), purse(g)];
      const far = foreignPlace(g);
      const id = posted(g, mine, 1, coin.resource, 2);
      const t0 = now(g);
      walkTo(g, far);
      assert.deepEqual([offer(g, id).status, offer(g, id).closedAtMinute], ['cancelled', t0], '动身那一刻单就撤了');
      assert.equal(seen(g, id, g.partner), undefined, '留在老家的人眼前不再有这张单');
      assert.equal(card(g, act), undefined, '到了外村：没有可撤的单');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.cancel', offer: id }] }), { code: 'E-ACT-PRECONDITION' }, '在外村撤老家那张已经撤了的单');
    }),
    'mid-change': cell('选好了要撤的单、提交前它被人应走了：照原先选的提交被拒（那张单已不在候选里），直接交原语也被拒；成交照旧算数、只算一次', async (act) => {
      const g = fork(await pair());
      const [mine, coin, theirCoin] = [wares(g), purse(g), purse(g, g.partner)];
      const before = holdings(g, coin.resource, mine.resource);
      const id = posted(g, mine, 1, coin.resource, 2);
      assert.ok(card(g, act)?.slots.offer.includes(id), '前提：这张单在撤单候选里');
      ok(acceptBy(g, id, theirCoin), '提交前：对方把它应走了');
      refusedClean(g, () => play(g, act, { targets: { offer: id } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '照原先选的单提交');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.cancel', offer: id }] }), { code: 'E-ACT-PRECONDITION' }, '直接交撤单原语');
      assert.deepEqual([offer(g, id).status, holdings(g, coin.resource, mine.resource)], ['filled', [[before[0][0] + 2, before[0][1] - 1], [before[1][0] - 2, before[1][1] + 1]]], '成交照旧算数、只算一次');
    }),
    'empty-or-full': cell('自己一张单都没有：撤单不可点；别人摆的单不是自己的、撤不了（不在候选里），世界上没有的单号也撤不了，零变化', async (act) => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const id = posted(g, theirs, 1, coin.resource, 2);
      assert.equal(card(g, act), undefined, '自己没有单：撤单不可点');
      refusedClean(g, () => play(g, act, { targets: { offer: id } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '撤别人摆的单');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.cancel', offer: `${id}_none` }] }), { code: 'E-EFF-PARAM' }, '撤一张不存在的单');
      assert.equal(offer(g, id).status, 'open', '别人的单照旧摆着');
    }),
    twice: cell('同一张单撤一次成、再撤被拒：只撤一次，撤的时刻不被第二次改写', async (act) => {
      const g = fork(await pair());
      const [mine, coin] = [wares(g), purse(g)];
      const id = posted(g, mine, 1, coin.resource, 2);
      ok(play(g, act, { targets: { offer: id } }));
      const closed = offer(g, id).closedAtMinute;
      refusedClean(g, () => play(g, act, { targets: { offer: id } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '同一张单再撤一次');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.cancel', offer: id }] }), { code: 'E-ACT-PRECONDITION' }, '直接交原语再撤一次');
      assert.deepEqual([offer(g, id).status, offer(g, id).closedAtMinute, closed], ['cancelled', now(g), now(g)], '只撤一次');
    }),
    'save-load': cell('撤单前后各存读一次：读档后撤与不存读直接撤，单的状态、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await pairBusy());
      const [mine, coin] = [wares(g), purse(g)];
      const id = posted(g, mine, 1, coin.resource, 2);
      saveLoadCell(g, (w) => play(w, act, { targets: { offer: id } }), (w, r) => {
        assert.equal(r.ok, true);
        assert.deepEqual([offer(w, id).status, liveOf(w, w.who)], ['cancelled', []], '撤了');
      }, '撤单');
    }),
  },

  [RENEW]: {
    depletion: cell('离到期只剩最后 1 分钟时续期：到期时刻恰在原到期上加所续的分钟；到点那一分钟（剩 0 分钟）就失效、续不了，零变化', async (act) => {
      const base = await pair();
      const SHORT = 3;
      const MORE = 5;
      const g = fork(base);
      const id = posted(g, wares(g), 1, purse(g).resource, 2, SHORT);
      const until = now(g) + SHORT;
      ok(g.advance(SHORT - 1));
      assert.equal(seen(g, id)?.expiresIn, 1, '前提：离到期只剩最后 1 分钟');
      ok(play(g, act, { targets: { offer: id }, numbers: { minutes: MORE } }));
      assert.deepEqual([offer(g, id).status, offer(g, id).expiresAtMinute, seen(g, id)?.expiresIn], ['open', until + MORE, 1 + MORE], '到期时刻恰在原到期上加所续的分钟');
      whole(g, '续期之后', [g.who, g.partner]);
      // 另一局：等到到点那一分钟。
      const late = fork(base);
      const gone = posted(late, wares(late), 1, purse(late).resource, 2, SHORT);
      ok(late.advance(SHORT));
      assert.deepEqual([seen(late, gone), card(late, act)], [undefined, undefined], '到点：单失效，不在眼前，续期不可点');
      refusedClean(late, () => play(late, act, { targets: { offer: gone }, numbers: { minutes: MORE } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '到点之后照原先选的单续期');
      refusedClean(late, () => late.submitProposal({ effects: [{ op: 'offer.renew', offer: gone, minutes: MORE }] }), { code: 'E-ACT-PRECONDITION' }, '到点之后直接交续期原语');
    }),
    'cross-village': cell('单摆在老家、人已在外村：这张单不在续期候选里，隔空去续被拒（人不在摊前），到期时刻不变', async (act) => {
      const g = fork(await pair());
      const far = foreignPlace(g);
      const id = posted(g, wares(g), 1, purse(g).resource, 2);
      const until = offer(g, id).expiresAtMinute;
      // 摆位到外村（不经动身的离场收尾：单还摆在老家，核的是「人不在摊前续不了」）。
      moveTo(g, g.who, far);
      assert.equal(card(g, act)?.slots.offer.includes(id) ?? false, false, '人不在摊前：不在续期候选里');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.renew', offer: id, minutes: 5 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '隔着村子续老家那张单');
      assert.deepEqual([offer(g, id).status, offer(g, id).expiresAtMinute], ['open', until], '到期时刻不变');
    }),
    'mid-change': cell('选好了要续的单、提交前它被人应走了：照原先选的提交被拒（那张单已不在候选里），直接交原语也被拒，零变化', async (act) => {
      const g = fork(await pair());
      const [mine, coin, theirCoin] = [wares(g), purse(g), purse(g, g.partner)];
      const id = posted(g, mine, 1, coin.resource, 2);
      assert.ok(card(g, act)?.slots.offer.includes(id), '前提：这张单在续期候选里');
      ok(acceptBy(g, id, theirCoin), '提交前：对方把它应走了');
      refusedClean(g, () => play(g, act, { targets: { offer: id }, numbers: { minutes: 5 } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '照原先选的单提交');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.renew', offer: id, minutes: 5 }] }), { code: 'E-ACT-PRECONDITION' }, '直接交续期原语');
      assert.equal(offer(g, id).status, 'filled', '那张单已成交');
    }),
    'empty-or-full': cell('挂出的货放下了一件、手上交不出整单：这张单不在续期候选里，「此刻做不了」写明先拿起；直接交原语被拒、到期时刻不变', async (act) => {
      const g = fork(await pair());
      const [mine, coin] = [wares(g), purse(g)];
      const id = posted(g, mine, mine.balance, coin.resource, 2);
      const until = offer(g, id).expiresAtMinute;
      ok(stow(g, mine.account, 1, 'put'), '前提：把挂出的货放下一件');
      assert.equal(card(g, act)?.slots.offer.includes(id) ?? false, false, '交不出整单：不在续期候选里');
      assert.equal(blocked(g, act).find((/** @type {any} */ u) => u.slots.offer === id)?.facts.reason, 'why_already_put_down', '「此刻做不了」写明先拿起');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'offer.renew', offer: id, minutes: 5 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_already_put_down' }, '交不出还去续期');
      assert.equal(offer(g, id).expiresAtMinute, until, '到期时刻不变');
    }),
    twice: cell('连续两次各续 5 分钟：到期时刻恰在原到期上加 10 分钟，量、价、地点都没变', async (act) => {
      const g = fork(await pair());
      const [mine, coin] = [wares(g), purse(g)];
      const id = posted(g, mine, 1, coin.resource, 2);
      const first = offer(g, id);
      ok(play(g, act, { targets: { offer: id }, numbers: { minutes: 5 } }));
      ok(play(g, act, { targets: { offer: id }, numbers: { minutes: 5 } }));
      const after = offer(g, id);
      assert.deepEqual([after.expiresAtMinute, after.give.qty, after.want.qty, after.place, after.status], [first.expiresAtMinute + 10, first.give.qty, first.want.qty, first.place, 'open'], '到期恰往后 10 分钟，别的都没变');
      assert.deepEqual(liveOf(g, g.who), [id], '还是那一张单');
    }),
    'save-load': cell('续期前后各存读一次：读档后续与不存读直接续，到期时刻、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await pairBusy());
      const [mine, coin] = [wares(g), purse(g)];
      const id = posted(g, mine, 1, coin.resource, 2);
      const until = offer(g, id).expiresAtMinute;
      saveLoadCell(g, (w) => play(w, act, { targets: { offer: id }, numbers: { minutes: 5 } }), (w, r) => {
        assert.equal(r.ok, true);
        assert.equal(offer(w, id).expiresAtMinute, until + 5, '到期恰往后 5 分钟');
      }, '续期');
    }),
  },
};

/** 账本上经得起玩家直接提交的原语里，没有菜单入口（建档之外的动作够不着）的那些：各补守恒与关键边界。键是原语代号，值是 [{title, run}]。 */
export const PRIMITIVES = {
  transfer: [
    cell('把钱全数交给身边的人：自己恰归零、对方恰多这么多、并进他随身那一批；多交 1 枚被拒（余额不够）、零变化；守恒', async () => {
      const g = fork(await pair());
      const [coin, theirCoin] = [purse(g), purse(g, g.partner)];
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'transfer', from: coin.account, to: theirCoin.account, qty: coin.balance + 1 }] }), { code: 'E-LEDGER-NEGATIVE' }, '比手上多交 1 枚');
      ok(g.submitProposal({ effects: [{ op: 'transfer', from: coin.account, to: theirCoin.account, qty: coin.balance }] }));
      assert.deepEqual([total(g, coin.resource), carried(g, g.partner).filter((a) => a.resource === coin.resource).map((a) => a.balance)], [0, [theirCoin.balance + coin.balance]], '自己恰归零，对方随身那一批恰多这么多');
      conserved(g, '移交之后');
      whole(g, '移交之后', [g.who, g.partner]);
    }),
    cell('移交实物要当面：对方走开了（不在一处）被拒并说明「不在同一处」；别人名下的货玩家动不了；零变化', async () => {
      const g = fork(await pair());
      const [coin, theirCoin] = [purse(g), purse(g, g.partner)];
      const others = Object.keys(Object(g.state.accounts)).filter((h) => h !== g.who && h !== g.partner).flatMap((h) => laid(g, h)).find((a) => isLoose(g.engine, a.account));
      assert.ok(others !== undefined, '前提：世界里有别人名下的一批货');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'transfer', from: others.account, to: coin.account, qty: 1 }] }), { code: 'E-ACT-PRECONDITION' }, '把别人名下的货转给自己');
      moveTo(g, g.partner, facilityOf(g));
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'transfer', from: coin.account, to: theirCoin.account, qty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '对方不在跟前还去移交');
    }),
    cell('对方动身走在路上（位置还记在出发处）：不能隔空把钱交到他手里——被拒并说明「走在路上」、零变化；他还没动身时同样的移交是成的', async () => {
      const base = await pair();
      const still = fork(base);
      const [coin, theirCoin] = [purse(still), purse(still, still.partner)];
      ok(still.submitProposal({ effects: [{ op: 'transfer', from: coin.account, to: theirCoin.account, qty: 1 }] }), '对照：对方站在跟前时交得成');
      assert.equal(total(still, coin.resource, still.partner), theirCoin.balance + 1, '对照：对方恰多 1 枚');
      const g = fork(base);
      const dest = facilityOf(g);
      const started = ok(startActivity(g.engine, g.state, { effects: [{ op: 'walk', actor: g.partner, place: dest }] }, g.partner));
      assert.ok(started.minutes >= 2, '前提：这段路要走 2 分钟以上');
      ok(g.advance(1));
      assert.deepEqual([isBusy(g.engine, g.state, g.partner), spot(g, g.partner)], [true, spot(g)], '前提：对方已经在路上，位置还记在出发处');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'transfer', from: coin.account, to: theirCoin.account, qty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_on_road' }, '把钱隔空交给走在路上的人');
      assert.deepEqual([total(g, coin.resource), total(g, coin.resource, g.partner)], [coin.balance, theirCoin.balance], '两边的钱一枚没动');
      // 拒因给玩家看得懂：语言包里有这条拒因的说法（页面按拒因代号查它）。
      const said = JSON.parse(readFileSync(new URL('../../world/i18n/labels.zh.json', import.meta.url), 'utf8')).why_on_road?.label;
      assert.ok(typeof said === 'string' && said.length > 0, '语言包登记了「走在路上」这条拒因的说法');
    }),
    cell('穿戴和包里的逐件物先取下。不同实例不能并账，同一实例交出后只剩收方携带边', async () => {
      const g = fork(await pair());
      // 化身身上挂着持有边的逐件物，从世界里现找：一件穿着的（边是穿戴那一种），一件不是穿着的（随身带着或装在包里）。
      const held = carried(g).filter((a) => edges(g, a.account).length > 0);
      // 穿着的挑一件里面没装东西的（穿着的包里装着别的逐件物，脱不脱得下另有规矩，不在这一条里核）。
      const holding = new Set(held.flatMap((a) => edges(g, a.account).map(([holder]) => holder)));
      const worn = held.find((a) => edges(g, a.account).some(([, kind]) => kind === wornKind(g)) && !holding.has(a.key.slice(instancePrefix(g).length)));
      const borne = held.find((a) => edges(g, a.account).every(([, kind]) => kind !== wornKind(g)));
      assert.ok(worn !== undefined && borne !== undefined, '前提：化身身上有一件穿着的、一件带着的逐件物（各挂着持有边）');
      for (const [lot, what] of /** @type {Array<[any, string]>} */ ([[worn, '穿着的那一件'], [borne, '带着的那一件']])) {
        // 收货户一：对方已有的同种那一户（两个人同一来历，开局各有一件；只动余额的话他那一户会变成 2 件）。
        const theirs = carried(g, g.partner).find((a) => a.resource === lot.resource);
        assert.ok(theirs !== undefined && theirs.account !== lot.account, `前提：对方也有一件 ${lot.resource}`);
        // 收货户二：照这一件的键给对方新开的一户（空户、不挂任何边：收货那一头挑不出毛病，拦得住全靠转出这一头的守卫）。
        let fresh = '';
        ok(tx(g, (t) => { fresh = openAccount(g.engine, g.state, g.partner, { kind: lot.resource, key: lot.key }, lot.purpose, t); }));
        const before = [edges(g, lot.account), total(g, lot.resource), total(g, lot.resource, g.partner)];
        const carry = Object(ruleValue(g.engine.docData, 'social', 'stow')).carryKind;
        for (const to of [theirs.account, fresh]) {
          if (to === fresh && edges(g, lot.account).some(([holder, kind]) => holder === g.who && kind === carry)) {
            ok(g.submitProposal({ effects: [{ op: 'transfer', from: lot.account, to, qty: 1 }] }));
            assert.deepEqual(edges(g, fresh, g.partner), [[g.partner, carry]]);
            assert.deepEqual([total(g, lot.resource), total(g, lot.resource, g.partner)], [Number(before[1]) - 1, Number(before[2]) + 1]);
            continue;
          }
          refusedClean(g, () => g.submitProposal({ effects: [{ op: 'transfer', from: lot.account, to, qty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_held_piece' }, `把${what}（${lot.resource}）移交到 ${to}`);
          assert.deepEqual([edges(g, lot.account), total(g, lot.resource), total(g, lot.resource, g.partner)], before, `${what}：边原样挂着，两边名下的件数都没变`);
        }
      }
      // 物与账没被拆开：穿着的那一件物主照样脱得下来（余额要是被转走了，这一步会因为名下没有这一件而被拒）。
      ok(stow(g, worn.account, 1, 'doff'), '被拒之后物主照样脱得下那件衣服');
      assert.deepEqual(edges(g, worn.account).map(([holder]) => holder), [g.who], '脱下的那一件还在物主身上（换成随身带着）');
      const target = carried(g, g.partner).find((a) => a.key === worn.key);
      assert.equal(target, undefined);
      const transfer = { op: 'transfer', from: worn.account, to: worn.account.replace(g.who, g.partner), qty: 1 };
      ok(g.submitProposal({ effects: [transfer] }));
      assert.deepEqual(edges(g, transfer.to, g.partner), [[g.partner, Object(ruleValue(g.engine.docData, 'social', 'stow')).carryKind]]);
      conserved(g, '脱下之后移交');
      whole(g, '移交被拒、脱下之后', [g.who, g.partner]);
      const said = JSON.parse(readFileSync(new URL('../../world/i18n/labels.zh.json', import.meta.url), 'utf8')).why_held_piece?.label;
      assert.ok(typeof said === 'string' && said.length > 0, '语言包登记了这条拒因的说法');
    }),
    cell('水要容器装：对方把随身的容器全放下了，把水移交给他被拒并说明「没有装得下的容器」、零变化；他拿起一只空容器，同一笔就交得成，水恰到他手里', async () => {
      const { g, d, water, pickUp } = await waterForTheEmptyHanded();
      // 乙名下还没有水的户：照甲那一户的键给他开一户（空户）。
      let theirs = '';
      ok(tx(g, (t) => { theirs = openAccount(g.engine, g.state, g.partner, { kind: d.product, key: water.key }, water.purpose, t); }));
      const give = () => g.submitProposal({ effects: [{ op: 'transfer', from: water.account, to: theirs, qty: 1 }] });
      refusedClean(g, give, { code: 'E-ACT-PRECONDITION', reason: 'why_no_container' }, '把水移交给身上没有容器的人');
      assert.deepEqual([total(g, d.product), total(g, d.product, g.partner)], [DRAWN, 0], '水一件没动');
      pickUp();
      ok(give(), '他拿起容器之后，同一笔移交成了');
      assert.deepEqual([total(g, d.product), total(g, d.product, g.partner)], [DRAWN - 1, 1], '水恰有 1 件到了他手里');
      conserved(g, '移交水之后');
      whole(g, '移交水之后', [g.who, g.partner]);
    }),
  ],
  trade: [
    cell('两个受控的人当面以钱换货：甲恰少这么多钱、多 1 件货，乙反过来；记一笔成交（两腿的量照实）；多给 1 枚被拒、零变化；守恒', async () => {
      const g = fork(await pair());
      const [coin, theirs] = [purse(g), wares(g, g.partner)];
      const before = holdings(g, coin.resource, theirs.resource);
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'trade', from: coin.account, qty: coin.balance + 1, counterFrom: theirs.account, counterQty: 1 }] }), { code: 'E-LEDGER-NEGATIVE' }, '比手上多给 1 枚');
      const PRICE = 4;
      ok(g.submitProposal({ effects: [{ op: 'trade', from: coin.account, qty: PRICE, counterFrom: theirs.account, counterQty: 1 }] }));
      assert.deepEqual(holdings(g, coin.resource, theirs.resource), [[before[0][0] - PRICE, before[0][1] + 1], [before[1][0] + PRICE, before[1][1] - 1]], '甲少 4 枚钱多 1 件货，乙反过来');
      const records = tradeRecords(g.engine, g.state);
      assert.deepEqual(records.map((r) => [r.place, r.legs.map((/** @type {any} */ l) => [l.giver, l.resource, l.qty])]), [[spot(g), [[g.who, coin.resource, PRICE], [g.partner, theirs.resource, 1]]]], '记一笔成交，两腿的量照实');
      conserved(g, '成交之后');
      whole(g, '成交之后', [g.who, g.partner]);
    }),
    cell('成交要当面：对方不在一处被拒并说明「不在同一处」；对方走在路上（位置还记在出发处）同样被拒并说明「走在路上」；同一种货来回换被拒；零变化、不记成交', async () => {
      const base = await pair();
      const g = fork(base);
      const [coin, theirs, theirCoin] = [purse(g), wares(g, g.partner), purse(g, g.partner)];
      const deal = { effects: [{ op: 'trade', from: coin.account, qty: 2, counterFrom: theirs.account, counterQty: 1 }] };
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'trade', from: coin.account, qty: 1, counterFrom: theirCoin.account, counterQty: 1 }] }), { code: 'E-EFF-PARAM' }, '同一种钱来回换');
      const road = fork(base);
      const started = ok(startActivity(road.engine, road.state, { effects: [{ op: 'walk', actor: road.partner, place: facilityOf(road) }] }, road.partner));
      assert.ok(started.minutes >= 2, '前提：这段路要走 2 分钟以上');
      ok(road.advance(1));
      refusedClean(road, () => road.submitProposal(deal), { code: 'E-ACT-PRECONDITION', reason: 'why_on_road' }, '与走在路上的人成交');
      moveTo(g, g.partner, facilityOf(g));
      refusedClean(g, () => g.submitProposal(deal), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '对方不在跟前还去成交');
      assert.deepEqual([tradeRecords(g.engine, g.state).length, tradeRecords(road.engine, road.state).length], [0, 0], '不记成交');
    }),
    cell('换水、买水同理：对方身上没有容器，拿钱换水的成交被拒、他应卖水单被拒，都说明「没有装得下的容器」，菜单的「此刻做不了」与挂单视野里这张单的「应不了」也这么写，零变化、不记成交；他拿起一只空容器，应同一张单就成了，钱货恰按单上写的换手', async () => {
      const { g, d, water, pickUp } = await waterForTheEmptyHanded();
      const [coin, theirCoin] = [purse(g), purse(g, g.partner)];
      const PRICE = 2;
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'trade', from: water.account, qty: 1, counterFrom: theirCoin.account, counterQty: PRICE }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_no_container' }, '拿水换没带容器的人的钱');
      // 甲摆一张卖水单（1 件水换 2 枚钱）：乙看得见，却应不了——他收不下。
      const id = posted(g, water, 1, theirCoin.resource, PRICE);
      assert.equal(card(g, ACCEPT, g.partner)?.slots.offer.includes(id) ?? false, false, '没带容器：这张卖水单不进乙的应单候选');
      assert.equal(blocked(g, ACCEPT, g.partner).find((/** @type {any} */ u) => u.slots.offer === id)?.facts.reason, 'why_no_container', '乙的「此刻做不了」写明没有装得下的容器');
      assert.equal(seen(g, id, g.partner)?.cannot?.facts.reason, 'why_no_container', '乙的挂单视野里这张单标着应不了：同一条原因（与菜单一致）');
      const before = holdings(g, coin.resource, d.product);
      refusedClean(g, () => acceptBy(g, id, theirCoin), { code: 'E-ACT-PRECONDITION', reason: 'why_no_container' }, '没带容器的人应卖水单');
      assert.deepEqual([holdings(g, coin.resource, d.product), offer(g, id).status, tradeRecords(g.engine, g.state).length], [before, 'open', 0], '钱和水都没动，单还摆着，不记成交');
      pickUp();
      assert.ok(card(g, ACCEPT, g.partner)?.slots.offer.includes(id), '拿起容器之后：这张单进了乙的应单候选');
      assert.equal(seen(g, id, g.partner)?.cannot, undefined, '拿起容器之后：挂单视野里不再标应不了');
      ok(play(g, ACCEPT, { targets: { offer: id } }, g.partner), '乙拿起容器之后应单成了');
      assert.deepEqual(holdings(g, coin.resource, d.product), [[before[0][0] + PRICE, before[0][1] - 1], [before[1][0] - PRICE, before[1][1] + 1]], '甲少 1 件水多 2 枚钱，乙反过来');
      assert.equal(offer(g, id).status, 'filled', '单成交收走');
      conserved(g, '买水之后');
      whole(g, '买水之后', [g.who, g.partner]);
    }),
    cell('挂单求水的人自己没带容器：单挂得出（可以先摆着），但一挂出就标着成不了——带着水的人应不了这张单，拒因写明是挂单人收不下（不是应单的人缺什么），菜单的「此刻做不了」同一条，挂单人自己与旁人的挂单视野都标出来，居民看眼前作数的单里没有它，零变化；挂单人拿起一只空容器，同一张单就应得成', async () => {
      const { g, d, water, pickUp } = await waterForTheEmptyHanded();
      const [coin, theirCoin] = [purse(g), purse(g, g.partner)];
      const PRICE = 2;
      // 乙（没带容器）摆一张求水单：出 2 枚钱，求 1 件水。挂单不拒（他可以先摆着再去拿罐），但这张单眼下成不了，原因在挂单人那头——一挂出就看得见。
      const id = posted(g, theirCoin, PRICE, d.product, 1);
      assert.equal(card(g, ACCEPT)?.slots.offer.includes(id) ?? false, false, '这张求水单不进甲的应单候选');
      assert.equal(blocked(g, ACCEPT).find((/** @type {any} */ u) => u.slots.offer === id)?.facts.reason, 'why_maker_no_container', '甲的「此刻做不了」写明是挂单人收不下');
      assert.deepEqual([seen(g, id)?.makerCannot?.facts.reason, seen(g, id, g.partner)?.makerCannot?.facts.reason], ['why_maker_no_container', 'why_maker_no_container'], '甲与挂单人自己的挂单视野都标出这张单交不成、同一条原因（不是静默的死单）');
      assert.equal(offersStanding(g.engine, g.state, g.who, now(g)).some((o) => o.id === id), false, '居民拿主意看的「眼前作数的单」里没有它（不会一回回白试）');
      const before = holdings(g, coin.resource, d.product);
      refusedClean(g, () => acceptBy(g, id, water), { code: 'E-ACT-PRECONDITION', reason: 'why_maker_no_container' }, '应一张挂单人自己收不下的求水单');
      assert.deepEqual([holdings(g, coin.resource, d.product), offer(g, id).status], [before, 'open'], '钱和水都没动，单还摆着');
      pickUp();
      assert.deepEqual([seen(g, id)?.makerCannot, seen(g, id, g.partner)?.makerCannot], [undefined, undefined], '挂单人拿起容器之后：挂单视野里不再标交不成');
      assert.ok(offersStanding(g.engine, g.state, g.who, now(g)).some((o) => o.id === id), '挂单人拿起容器之后：这张单回到眼前作数的单里');
      ok(play(g, ACCEPT, { targets: { offer: id } }), '挂单人拿起容器之后，甲应单成了');
      assert.deepEqual(holdings(g, coin.resource, d.product), [[before[0][0] + PRICE, before[0][1] - 1], [before[1][0] - PRICE, before[1][1] + 1]], '甲少 1 件水多 2 枚钱，乙反过来');
      assert.ok(typeof labelOf('why_maker_no_container') === 'string' && labelOf('why_maker_no_container').length > 0, '语言包登记了「挂单人收不下」这条拒因的说法');
      conserved(g, '卖水之后');
      whole(g, '卖水之后', [g.who, g.partner]);
    }),
    cell('拿自己仅有的空罐换水换不成：没带别的容器的人身上只有一只散货空罐，拿它当货款换水——两腿不论谁写在前都被拒，应一张拿罐换水的单同样被拒，拒因说的是「装水的容器正是要交出去的」（不是笼统的没有容器），菜单的「此刻做不了」与挂单视野同一条，零变化、不记成交；他有两只罐、付出一只还剩一只时，同一笔就成了', async () => {
      // 反例：乙只有一只罐。
      const { g, d, water, jar } = await withLooseJars(1);
      const swap = (/** @type {any} */ w, /** @type {any} */ waterLot, /** @type {any} */ jarLot, /** @type {boolean} */ jarLegFirst) => w.submitProposal({ effects: [jarLegFirst
        ? { op: 'trade', from: jarLot.account, qty: 1, counterFrom: waterLot.account, counterQty: 1 }
        : { op: 'trade', from: waterLot.account, qty: 1, counterFrom: jarLot.account, counterQty: 1 }] });
      for (const jarLegFirst of [false, true]) {
        refusedClean(g, () => swap(g, water, jar, jarLegFirst), { code: 'E-ACT-PRECONDITION', reason: 'why_container_given_away' }, `拿仅有的一只空罐换水（${jarLegFirst ? '罐那一腿写在前' : '水那一腿写在前'}）`);
      }
      const id = posted(g, water, 1, jar.resource, 1);
      assert.equal(card(g, ACCEPT, g.partner)?.slots.offer.includes(id) ?? false, false, '付出这只罐就没处装水：这张拿罐换水的单不进乙的应单候选');
      assert.equal(blocked(g, ACCEPT, g.partner).find((/** @type {any} */ u) => u.slots.offer === id)?.facts.reason, 'why_container_given_away', '乙的「此刻做不了」写明装水的容器正是要交出去的');
      assert.equal(seen(g, id, g.partner)?.cannot?.facts.reason, 'why_container_given_away', '乙的挂单视野里这张单标着应不了：同一条原因');
      refusedClean(g, () => acceptBy(g, id, jar), { code: 'E-ACT-PRECONDITION', reason: 'why_container_given_away' }, '拿仅有的一只空罐应换水的单');
      assert.deepEqual([total(g, d.product), total(g, d.product, g.partner), looseJars(g, g.who, jar.resource), looseJars(g, g.partner, jar.resource), offer(g, id).status, tradeRecords(g.engine, g.state).length], [DRAWN, 0, 0, 1, 'open', 0], '水与罐都没动，单还摆着，不记成交');
      assert.ok(typeof labelOf('why_container_given_away') === 'string' && labelOf('why_container_given_away').length > 0, '语言包登记了这条拒因的说法');
      // 正例：乙有两只罐，付出一只还剩一只装水。
      const two = await withLooseJars(2);
      assert.deepEqual([looseJars(two.g, two.g.who, two.jar.resource), looseJars(two.g, two.g.partner, two.jar.resource)], [0, 2], '前提：散货罐甲没有、乙两只');
      ok(swap(two.g, two.water, two.jar, false), '还剩一只罐装水：拿一只罐换水成了');
      assert.deepEqual([total(two.g, two.d.product), total(two.g, two.d.product, two.g.partner), looseJars(two.g, two.g.who, two.jar.resource), looseJars(two.g, two.g.partner, two.jar.resource)], [DRAWN - 1, 1, 1, 1], '水恰有 1 件到了乙手里，罐恰有 1 只到了甲手里');
      assert.equal(tradeRecords(two.g.engine, two.g.state).length, 1, '记一笔成交');
      conserved(two.g, '拿罐换水之后');
      whole(two.g, '拿罐换水之后', [two.g.who, two.g.partner]);
    }),
    cell('挂单的人拿自己仅有的空罐求水同样成不了：身上只有一只散货空罐、挂「出 1 罐求 1 水」——单挂得出，但一挂出就标着成不了；带着水、带着容器的人应单被拒，拒因说的是「挂单人装水的容器正是单上要交出去的」（不是笼统的挂单人没有容器，更不是应单的人没有容器），菜单的「此刻做不了」同一条，挂单人自己与旁人的挂单视野都标出同一条，居民看眼前作数的单里没有它，零变化；挂单人另拿起一只容器，同一张单就应得成', async () => {
      const { g, d, water, jar, pickUp } = await withLooseJars(1);
      const id = posted(g, jar, 1, d.product, 1);
      assert.equal(offer(g, id).status, 'open', '单挂出去了');
      assert.equal(card(g, ACCEPT)?.slots.offer.includes(id) ?? false, false, '这张单不进甲的应单候选');
      const told = blocked(g, ACCEPT).find((/** @type {any} */ u) => u.slots.offer === id);
      assert.deepEqual([told?.code, told?.facts], ['E-ACT-PRECONDITION', { reason: 'why_maker_container_given_away' }], '甲的「此刻做不了」写明是挂单人交出罐就没处装（甲自己带着容器、也不收水）');
      const flagged = { code: 'E-ACT-PRECONDITION', facts: { reason: 'why_maker_container_given_away' } };
      assert.deepEqual([seen(g, id)?.makerCannot, seen(g, id, g.partner)?.makerCannot], [flagged, flagged], '甲与挂单人自己的挂单视野都标出这张单交不成、同一条原因——挂单人手里明明有罐，看得出是「罐交出去就没处装」（不是静默的死单，也不是笼统的没有容器）');
      assert.ok(typeof labelOf('why_maker_container_given_away') === 'string' && labelOf('why_maker_container_given_away').length > 0 && labelOf('why_maker_container_given_away') !== labelOf('why_maker_no_container'), '语言包登记了这条拒因的说法，与「挂单人没有容器」不是同一句');
      assert.equal(offersStanding(g.engine, g.state, g.who, now(g)).some((o) => o.id === id), false, '居民拿主意看的「眼前作数的单」里没有它（不会一回回白试）');
      const before = [total(g, d.product), total(g, d.product, g.partner), looseJars(g, g.who, jar.resource), looseJars(g, g.partner, jar.resource)];
      assert.deepEqual(before, [DRAWN, 0, 0, 1], '前提：水都在甲手里，散货罐只有乙那一只');
      const refused = refusedClean(g, () => acceptBy(g, id, water), { code: 'E-ACT-PRECONDITION', reason: 'why_maker_container_given_away' }, '应一张挂单人交出罐就收不下水的单');
      assert.deepEqual(refused.facts, { reason: 'why_maker_container_given_away' }, '应单被拒带的事实就是这一条拒因');
      assert.deepEqual([[total(g, d.product), total(g, d.product, g.partner), looseJars(g, g.who, jar.resource), looseJars(g, g.partner, jar.resource)], offer(g, id).status, tradeRecords(g.engine, g.state).length], [before, 'open', 0], '水与罐都没动，单还摆着，不记成交');
      // 乙另拿起一只容器（他放在脚下的那些里的一只）：交出单上那只罐之后还有地方装水，同一张单应得成。
      pickUp();
      assert.deepEqual([seen(g, id)?.makerCannot, seen(g, id, g.partner)?.makerCannot], [undefined, undefined], '另有容器之后：挂单视野里不再标交不成');
      assert.ok(offersStanding(g.engine, g.state, g.who, now(g)).some((o) => o.id === id), '另有容器之后：这张单回到眼前作数的单里');
      ok(play(g, ACCEPT, { targets: { offer: id } }), '另有容器之后，甲应单成了');
      assert.deepEqual([total(g, d.product), total(g, d.product, g.partner), looseJars(g, g.who, jar.resource), looseJars(g, g.partner, jar.resource)], [DRAWN - 1, 1, 1, 0], '甲少 1 件水多 1 只罐，乙多 1 件水、那只散货罐交出去了');
      conserved(g, '拿罐换水之后');
      whole(g, '拿罐换水之后', [g.who, g.partner]);
    }),
  ],
  provision: [
    cell('开局口粮只在建档那一次发：第 0 天再对同一个人提交一次，名下的货一件不多；过了第 0 天开局来源关闭，再提交被拒、零变化；守恒', async () => {
      const g = fork(await home());
      conserved(g, '建档之后');
      const before = snap(g);
      const again = g.submitProposal({ effects: [{ op: 'provision', holder: g.who }] });
      assert.equal(snap(g), before, `第 0 天再领一次：名下与世界的货一件不多（回包 ${JSON.stringify(again)}）`);
      const day = minutesPerDay(g.engine);
      ok(g.advance(day - (now(g) % day)));
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'provision', holder: g.who }] }), { code: 'E-LEDGER-CAPPED-DIRECT' }, '过了第 0 天再领开局口粮');
      conserved(g, '过了第 0 天之后');
    }),
  ],
};

/** 没有菜单入口的账本原语：原语目录里走账本通道、建档之外的动作够不着的那些（从世界数据现推，汇总门禁据此核 PRIMITIVES 一条不漏）。 @param {ReadonlyArray<{op: string, channel?: string}>} primitives */
export function offMenuLedgerOps(primitives) {
  const inPlay = new Set(actionRows().filter((row) => row.group !== 'menu_chargen').flatMap((row) => row.ops));
  return primitives.filter((p) => p.channel === 'ledger' && !inPlay.has(p.op)).map((p) => p.op).sort();
}

if (registering()) {
  registerCells(test, CELLS);
  for (const [op, cases] of Object.entries(PRIMITIVES)) for (const one of cases) test(`primitive｜${op}｜${one.title}`, () => one.run(op));
}
