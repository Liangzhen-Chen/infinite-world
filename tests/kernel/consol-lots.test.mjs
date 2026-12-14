// 收口二：唯一资源入账与合堆（ledger.mjs#lotFor；李白 12-11 裁定）。不变量二：同持有人、同种、同用途、同落点（随身，或同一地点）的散货恒为一批。
// 真实开局、真实写者，不 mock、不改世界数据；玩家一侧只经正式原语提案与菜单动作，居民一侧经他们自己用的规则入口（应单 acceptOffer）与同一个 stow 原语（到家安顿交给家户用它的 to 参数）。
// 手算前提（数据行）：一件水 1 g；一件木头 2 kg，拾柴 0.5 kg/分钟（4 分钟恰 1 件）；一次取用带 maxQty 即恰取这么多件。
// 每条配一个故意改坏核心规则的补丁（随 PR 交云机核对），改坏后对应用例必须变红。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { runTransaction, settleActivity, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';
import { reshapingOf } from '../../server-plugin/rules/body/reshape.mjs';
import { lotSpot, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { acceptOffer, intoHand, payingAccount, postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { endowOrgs } from '../../server-plugin/rules/economy/org-endow.mjs';
import { householdOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { orgIdsOf, ORG_KIND } from '../../server-plugin/rules/polity/govern.mjs';
import { drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { openWorld, rowsOf } from '../support/alive1-world.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { splitLots } from '../support/lot-invariant.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { STANDS, standsUntil } from '../support/offer-window.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = async (tag) => { const dir = testTempRoot(tag); ROOTS.push(dir); return { dir, ...(await openWorld(dir)) }; };

const WELL = 'bld_well_bs';
const TOWN = 'loc_bs';
const WATER = 'res_water';
const WOOD = 'res_wood';
const OATS = 'res_oats';
const COIN = 'res_coin_civic';
const VESSELS = ['res_cooking_pot', 'res_clay_pot'];
const PUT = 'stowdir_put';
const PICK = 'stowdir_pick';

const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));
const tx = (g, f) => { const r = runTransaction(g.engine, g.state, f); assert.equal(r.ok, true, JSON.stringify(r.code)); };
const take = (g, who, place, stock, method, effortMinutes, more = {}) => g.submitProposal({ effects: [{ op: 'take', actor: who, place, stock, method, effortMinutes, ...more }] });
/** 在井上打恰 maxQty 件水（10 kg/分钟，一分钟远多于这几件）。 */
const draw = (g, who, maxQty) => take(g, who, WELL, 'mat_water', 'hmethod_draw_liquid', 1, { maxQty });
/** 取用必须到场（李白 12-11 收口三裁定 a）：先用真实的步行原语走到井边；后面的打水、拾柴、放下、拿起都在井边做（拾柴取的是脚下这片地上的，放下拿起不挑地点）。 */
const toWell = (g, who) => ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: WELL }] }));
/** 在镇地面拾 4 分钟柴：0.5 kg/分钟 × 4 ÷ 2 kg = 1 件。 */
const gather = (g, who) => take(g, who, TOWN, 'mat_oak', 'hmethod_gather_wood', 4);
const stow = (g, who, account, qty, direction) => g.submitProposal({ effects: [{ op: 'stow', actor: who, account, qty, direction }] });
const drink = (g, who, account, qty) => g.submitProposal({ effects: [{ op: 'ingest', actor: who, account, qty }] });
/** 某人这种货有余额的批次（按账户串序）：账户串、件数、是不是放下了。 */
const lots = (g, holder, resource) => accountsOf(g.engine, g.state, holder).filter((a) => a.resource === resource && a.balance > 0)
  .map((a) => ({ account: a.account, balance: a.balance, placed: lotSpot(g.engine, g.state, a.account) !== null }));
/** 各批的样子：「carried:件数」或「placed:件数」，排好序。 */
const shape = (g, holder, resource) => lots(g, holder, resource).map((a) => `${a.placed ? 'placed' : 'carried'}:${a.balance}`).sort();
const sum = (g, holder, resource) => lots(g, holder, resource).reduce((n, a) => n + a.balance, 0);
const carriedSum = (g, holder, resource) => lots(g, holder, resource).filter((a) => !a.placed).reduce((n, a) => n + a.balance, 0);
/** 造前提：以开局来源多给一批货（账本唯一写入口，第 0 日窗口内；与各测试的 grant 同一写法）。 */
function grant(g, who, resource, qty) {
  let account = '';
  tx(g, (t) => {
    account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
  });
  return account;
}
/** 找一个此刻随身带着铜钱、不在走路的居民，用正式 move 原语请到 place，返回 {id, pay（他随身那批铜钱）}。 */
function buyerAt(g, residents, place) {
  const id = residents.find((r) => placeOf(g.engine, g.state, r) !== null && carriedSum(g, r, COIN) >= 1 && (g.state.activities?.[r]?.effects ?? []).every((e) => e.op !== 'walk'));
  assert.ok(id, '前提：有随身带着铜钱、不在路上的居民');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: id, to: place }] }));
  return { id, pay: lots(g, id, COIN).find((a) => !a.placed).account };
}

test('1. 分两次打水、分两次拾柴：身上各只一批、界面只列一行；整批挂出去，一张单就成交', async () => {
  const { g, who, residents } = await open('consol-take-');
  toWell(g, who);
  for (const maxQty of [300, 200]) ok(draw(g, who, maxQty));
  assert.deepEqual(shape(g, who, WATER), ['carried:500'], '两次打的水并在随身一批');
  for (let i = 0; i < 2; i += 1) ok(gather(g, who));
  assert.deepEqual(shape(g, who, WOOD), ['carried:2'], '两次拾的柴并在随身一批');
  assert.deepEqual(g.menu(who).self.carried.filter((x) => x.resource === WOOD).map((x) => x.balance), ['2'], '身上这一样只列一行');
  // 整批 2 件挂卖换 1 枚铜钱：从身上这一批挂得出整单（碎成两批各 1 件就挂不出 2 件）。
  const coins = sum(g, who, COIN);
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: lots(g, who, WOOD)[0].account, qty: 2, wantResource: COIN, wantQty: 1, minutes: STANDS }] }));
  const offer = g.state.tradeOffers.offers.find((o) => o.maker === who);
  assert.deepEqual([offer.give.resource, offer.give.qty, offer.want.resource, offer.want.qty], [WOOD, '2', COIN, '1']);
  const buyer = buyerAt(g, residents, placeOf(g.engine, g.state, who));
  const before = [sum(g, buyer.id, WOOD), sum(g, buyer.id, COIN)];
  tx(g, (t) => acceptOffer(g.engine, g.state, { offer: offer.id, from: buyer.pay }, t));
  assert.deepEqual([sum(g, who, WOOD), sum(g, who, COIN), sum(g, buyer.id, WOOD), sum(g, buyer.id, COIN)], [0, coins + 1, before[0] + 2, before[1] - 1]);
  assert.deepEqual(shape(g, who, COIN), [`carried:${coins + 1}`], '收来的钱并进随身那一批');
  assert.deepEqual(splitLots(g.engine, g.state, [who, buyer.id]), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('2. 放下一堆再取同样的货：放下的那堆不并进身上；放回同一处并进原来那堆，落点不变；拿起一部分再放回还是那一堆', async () => {
  const { g, who } = await open('consol-put-');
  for (let i = 0; i < 2; i += 1) ok(gather(g, who));
  const [first] = lots(g, who, WOOD);
  ok(stow(g, who, first.account, 2, PUT));
  const spot = lotSpot(g.engine, g.state, first.account);
  assert.notEqual(spot, null, '整批放下：原批次写上落点');
  ok(gather(g, who));
  assert.deepEqual(shape(g, who, WOOD), ['carried:1', 'placed:2'], '放下的那堆不被并进身上，新拾的另是随身一批');
  ok(stow(g, who, lots(g, who, WOOD).find((a) => !a.placed).account, 1, PUT));
  assert.deepEqual(lots(g, who, WOOD), [{ account: first.account, balance: 3, placed: true }], '放回同一处：并进原来那堆');
  assert.deepEqual(lotSpot(g.engine, g.state, first.account), spot, '落点不变');
  ok(stow(g, who, first.account, 1, PICK));
  assert.deepEqual(shape(g, who, WOOD), ['carried:1', 'placed:2']);
  ok(stow(g, who, lots(g, who, WOOD).find((a) => !a.placed).account, 1, PUT));
  assert.deepEqual(lots(g, who, WOOD), [{ account: first.account, balance: 3, placed: true }], '拿起一件再放回，还是那一堆');
  assert.deepEqual(lotSpot(g.engine, g.state, first.account), spot);
  assert.deepEqual(splitLots(g.engine, g.state, [who]), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

/** 造「身上 5 件水、脚下罐里 10 件水」的前提（全用正式动作），返回身上那一批的账户。 */
function fiveAndTen(g, who) {
  const vessels = () => accountsOf(g.engine, g.state, who).filter((a) => VESSELS.includes(a.resource) && a.balance > 0);
  const placedVessels = () => vessels().filter((a) => lotSpot(g.engine, g.state, a.account) !== null);
  toWell(g, who);
  // 三只空容器放在井边脚下，拿起一只打 10 件水，连水放回地上。
  for (const v of vessels()) ok(stow(g, who, v.account, 1, PUT));
  const [vessel] = placedVessels();
  ok(stow(g, who, vessel.account, 1, PICK));
  ok(draw(g, who, 10));
  ok(stow(g, who, vessel.account, 1, PUT));
  assert.deepEqual(shape(g, who, WATER), ['placed:10'], '水跟着容器放在脚下');
  // 再拿起一只空的（地上的水盛在哪只里由装载规则定：拿起来带着水的就放回去，换一只）。
  const empty = placedVessels().find((v) => {
    ok(stow(g, who, v.account, 1, PICK));
    if (carriedSum(g, who, WATER) === 0) return true;
    ok(stow(g, who, v.account, 1, PUT));
    return false;
  });
  assert.ok(empty, '前提：地上有一只没盛水的容器');
  ok(draw(g, who, 5));
  assert.deepEqual(shape(g, who, WATER), ['carried:5', 'placed:10'], '前提：身上 5 件、脚下 10 件');
  return lots(g, who, WATER).find((a) => !a.placed).account;
}

test('3. 喝到见底：身上 5 件、脚下罐里 10 件，一口 12 件喝得成（先喝身上的、不够再喝脚下的）；合计不够即拒；剩下 3 件一口喝干', async () => {
  const { g, who } = await open('consol-drink-');
  const mine = fiveAndTen(g, who);
  // 16 件：身上加脚下只有 15 件，拒。
  const short = drink(g, who, mine, 16);
  assert.deepEqual([short.ok, short.code], [false, 'E-ACT-PRECONDITION']);
  assert.deepEqual(shape(g, who, WATER), ['carried:5', 'placed:10'], '被拒时一件不动');
  // 12 件：身上的 5 件喝完，再喝脚下的 7 件。
  ok(drink(g, who, mine, 12));
  assert.deepEqual(shape(g, who, WATER), ['placed:3']);
  // 点的还是身上那一批（已见底）：脚下还有 3 件，照样喝得成，喝干。
  ok(drink(g, who, mine, 3));
  assert.deepEqual(shape(g, who, WATER), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('4. 存档读档之后：堆数不变、各堆件数与落点不变、守恒；saveDigest 逐字节一致', async () => {
  const { g, who, dir } = await open('consol-save-');
  toWell(g, who);
  for (let i = 0; i < 2; i += 1) ok(gather(g, who));
  ok(stow(g, who, lots(g, who, WOOD)[0].account, 2, PUT));
  ok(gather(g, who));
  ok(stow(g, who, lots(g, who, WOOD).find((a) => !a.placed).account, 1, PUT));
  for (const maxQty of [300, 200]) ok(draw(g, who, maxQty));
  // 手算：柴 2 + 1 件并成脚下一堆；水 300 + 200 件并成随身一批。
  assert.deepEqual([shape(g, who, WOOD), shape(g, who, WATER)], [['placed:3'], ['carried:500']]);
  const saved = saveSlot(g);
  const rep = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(rep.saveDigest, saved.saveDigest);
  assert.deepEqual([shape(rep, who, WOOD), shape(rep, who, WATER)], [['placed:3'], ['carried:500']], '读档后堆数与件数不变');
  for (const resource of [WOOD, WATER]) {
    assert.deepEqual(lots(rep, who, resource), lots(g, who, resource), resource);
    for (const a of lots(g, who, resource)) assert.deepEqual(lotSpot(rep.engine, rep.state, a.account), lotSpot(g.engine, g.state, a.account), a.account);
  }
  assert.deepEqual(splitLots(rep.engine, rep.state, [who]), []);
  assert.deepEqual(conservationCheck(rep.engine, rep.state), []);
});

test('5. 挂单之后合堆：挂单的那批整批并进脚下的堆、再全拿起，账户换了，单子照样交割；货全放下时交不出，单子原样留着', async () => {
  const { g, who, residents } = await open('consol-offer-');
  ok(gather(g, who));
  const [floor] = lots(g, who, WOOD);
  ok(stow(g, who, floor.account, 1, PUT));
  for (let i = 0; i < 2; i += 1) ok(gather(g, who));
  const hand = lots(g, who, WOOD).find((a) => !a.placed);
  assert.deepEqual([hand.balance, hand.account === floor.account], [2, false], '前提：脚下一堆 1 件，随身另一批 2 件');
  ok(g.submitProposal({ effects: [{ op: 'offer.post', from: hand.account, qty: 2, wantResource: COIN, wantQty: 1, minutes: STANDS }] }));
  const offer = g.state.tradeOffers.offers.find((o) => o.maker === who);
  assert.equal(offer.give.account, hand.account, '单上记的是挂单时随身的那一批');
  // 挂单的那批整批放下：并进脚下原来那堆，随身一件不剩。
  ok(stow(g, who, hand.account, 2, PUT));
  assert.deepEqual(lots(g, who, WOOD), [{ account: floor.account, balance: 3, placed: true }]);
  const early = buyerAt(g, residents, placeOf(g.engine, g.state, who));
  const down = runTransaction(g.engine, g.state, (t) => acceptOffer(g.engine, g.state, { offer: offer.id, from: early.pay }, t));
  assert.equal(down.ok, false, '货全放下了：当面交不出');
  assert.equal(g.state.tradeOffers.offers.find((o) => o.id === offer.id).status, 'open', '交不出时单子原样留着');
  // 全拿起：货回到身上，账户已不是单上记的那一户，单子仍可应。
  ok(stow(g, who, floor.account, 3, PICK));
  assert.deepEqual(shape(g, who, WOOD), ['carried:3']);
  assert.notEqual(lots(g, who, WOOD)[0].account, offer.give.account, '前提：货现在记在另一户');
  // 拿起花了工夫，居民各有各的事：重新请一位此刻有空的到跟前。
  const buyer = buyerAt(g, residents, placeOf(g.engine, g.state, who));
  const before = [sum(g, who, COIN), sum(g, buyer.id, WOOD), sum(g, buyer.id, COIN)];
  tx(g, (t) => acceptOffer(g.engine, g.state, { offer: offer.id, from: buyer.pay }, t));
  assert.deepEqual([sum(g, who, WOOD), sum(g, who, COIN), sum(g, buyer.id, WOOD), sum(g, buyer.id, COIN)], [1, before[0] + 1, before[1] + 2, before[2] - 1]);
  assert.equal(g.state.tradeOffers.offers.some((o) => o.id === offer.id), false, '成交后不再是未结的单');
  assert.deepEqual(splitLots(g.engine, g.state, [who, buyer.id]), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('6. 归户：居民两次把随身的粮交给家户放在家里，家里这一样还是原来那一堆、落点不变', async () => {
  const { g, residents } = await open('consol-home-');
  const houseOf = (r) => householdOf(g.engine, g.state, r).house;
  const who = residents.find((r) => placeOf(g.engine, g.state, r) !== null && placeOf(g.engine, g.state, r) === rowsOf(g)[r].homePlace && houseOf(r) !== null
    && awake(g.engine, g.state, r).ok && shape(g, houseOf(r), OATS).length === 1 && lots(g, houseOf(r), OATS)[0].placed);
  assert.ok(who, '前提：有在自己家里、醒着、家户存粮放在家里一堆的居民');
  const house = String(houseOf(who));
  const [heap] = lots(g, house, OATS);
  const spot = lotSpot(g.engine, g.state, heap.account);
  for (const qty of [300, 500]) {
    const account = grant(g, who, OATS, qty);
    ok(g.submitProposal({ effects: [{ op: 'stow', actor: who, account, qty, direction: PUT, to: house }] }));
  }
  assert.deepEqual(lots(g, house, OATS), [{ account: heap.account, balance: heap.balance + 800, placed: true }], '两趟都并进家里原来那堆');
  assert.deepEqual(lotSpot(g.engine, g.state, heap.account), spot);
  assert.deepEqual(splitLots(g.engine, g.state, [house]), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('7. 身毁留物：生前放在这儿的一堆与随身的同种货，落地后在残骸名下是一堆，落点还是原来那堆的，件数不变', async () => {
  const { g, who } = await open('consol-wreck-');
  const RATION = 'res_ration';
  const total = sum(g, who, RATION);
  assert.deepEqual(shape(g, who, RATION), [`carried:${total}`], '前提：开局干粮都在身上一批');
  assert.ok(total >= 2, '前提：干粮至少 2 件，放得下一件、身上还留着');
  ok(stow(g, who, lots(g, who, RATION)[0].account, 1, PUT));
  const down = lots(g, who, RATION).find((a) => a.placed);
  const spot = lotSpot(g.engine, g.state, down.account);
  assert.deepEqual(shape(g, who, RATION), [`carried:${total - 1}`, 'placed:1']);
  ok(g.submitProposal({ effects: [{ op: 'destroy', entity: who }] }));
  const wreck = Object.keys(g.state.created).find((id) => g.state.created[id].kind === 'item' && g.state.created[id].props.ofPerson === who);
  assert.ok(wreck, '前提：留下了残骸');
  assert.deepEqual(shape(g, wreck, RATION), [`placed:${total}`], '随身的落地后并进生前放着的那一堆');
  assert.deepEqual(lotSpot(g.engine, g.state, lots(g, wreck, RATION)[0].account), spot, '落点是原来那堆的');
  assert.deepEqual(splitLots(g.engine, g.state, [wreck]), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('8. 不变量二：开局即成立；全世界照常过三天，每两小时一个检查点，任何持有人名下都没有分裂成几批的散货；守恒', async () => {
  const { g, who } = await open('consol-invariant-');
  assert.deepEqual(splitLots(g.engine, g.state), [], '开局（第 0 日入账之后）');
  // 化身也照常过日子：打水、拾柴、放下一部分，夹在居民的日常里一起核。
  toWell(g, who);
  ok(draw(g, who, 300));
  ok(gather(g, who));
  ok(stow(g, who, lots(g, who, WOOD)[0].account, 1, PUT));
  ok(gather(g, who));
  const step = 120;
  const days = 3;
  for (let t = 0; t < days * 1440; t += step) {
    ok(g.advance(step));
    assert.deepEqual(splitLots(g.engine, g.state), [], `第 ${t + step} 分钟`);
  }
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

// ---- 白居易第 1 轮退修（李白 12-12 裁定）----

/** 开喝（只开工，不推进时间）：玩家与居民开始一件活动的同一入口（kernel/transaction.mjs#startActivity）。 */
const beginDrink = (g, who, account, qty) => startActivity(g.engine, g.state, { effects: [{ op: 'ingest', actor: who, account, qty }] }, who);
/** 一批水中途少了 n 件（经账本正式写入口记进损耗去处：被人拿走还是洒了，对正喝着的人是一回事）。 */
const lose = (g, account, n, resource = WATER) => tx(g, (t) => post(g.engine, g.state, { legs: [{ account, delta: -n }, { sink: 'sink_loss', resource, qty: n }], reason: 'verb_take' }, t));
/** 到期结算里实际喝下的克数（摄入事件记的质量；一件水 1 g）。 */
const grams = (settled, who) => settled.events.map((e) => Object(e.payload)).filter((p) => p.subject === who && typeof p.massKg === 'number').map((p) => Math.round(p.massKg * 1000));
/** 到期结算的摄入事件里记的 [实际吃喝的件数, 原请求的件数]。 */
const sips = (settled, who) => settled.events.map((e) => Object(e.payload)).filter((p) => p.subject === who && typeof p.massKg === 'number').map((p) => [p.qty, p.asked]);
const refusedFor = (r, reason) => assert.deepEqual([r.ok, r.code, r.facts?.reason], [false, 'E-ACT-PRECONDITION', reason], JSON.stringify(r.facts));

test('9. 喝到一半脚下的水少了：到期按还拿得到的喝——脚下剩 2 件喝到 7 件，脚下全没了喝到身上的 5 件；一件也拿不到才算没喝成，活动照常收尾', async () => {
  // 手算：开喝 12 件（开工时身上 5 + 脚下 10 = 15 件，够）。到期：脚下少了 8 件，还拿得到 5 + 2 = 7 件，喝 7 件；脚下 10 件全没了，喝身上的 5 件。
  for (const [gone, left, drunk] of [[8, ['carried:5', 'placed:2'], 7], [10, ['carried:5'], 5]]) {
    const { g, who } = await open('consol-sip-');
    const mine = fiveAndTen(g, who);
    const started = beginDrink(g, who, mine, 12);
    ok(started);
    assert.ok(started.minutes > 0, '前提：喝水要花时间');
    lose(g, lots(g, who, WATER).find((a) => a.placed).account, gone);
    assert.deepEqual(shape(g, who, WATER), left, `前提：脚下少了 ${gone} 件`);
    const settled = settleActivity(g.engine, g.state, who);
    ok(settled);
    assert.deepEqual(sips(settled, who), [[drunk, 12]]);
    assert.deepEqual(grams(settled, who), [drunk], `喝到 ${drunk} 件`);
    assert.deepEqual(shape(g, who, WATER), [], '还拿得到的都喝了');
    assert.equal(g.state.activities?.[who]?.due, undefined, '活动收了尾');
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  }
  // 身上、脚下都没了：一件也拿不到，这一口没喝成（时间已经花了），带「数量不够」与实有 0、所需 12；活动照常收尾，不卡住人。
  const { g, who } = await open('consol-sip-none-');
  const mine = fiveAndTen(g, who);
  ok(beginDrink(g, who, mine, 12));
  for (const a of lots(g, who, WATER)) lose(g, a.account, a.balance);
  const none = Object(settleActivity(g.engine, g.state, who));
  assert.deepEqual([none.ok, none.code, none.facts], [false, 'E-ACT-PRECONDITION', { reason: 'why_not_enough', have: 0, want: 12 }]);
  assert.equal(g.state.activities?.[who]?.due, undefined, '活动收了尾');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('10. 身上不够、脚下够的买卖：挂卖与应单都说「先拿起」；身上加脚下仍不够才说「数量不够」并带实有与所需；拿起来就成交', async () => {
  const { g, who, residents } = await open('consol-feet-');
  for (let i = 0; i < 3; i += 1) ok(gather(g, who));
  ok(stow(g, who, lots(g, who, WOOD)[0].account, 2, PUT));
  assert.deepEqual(shape(g, who, WOOD), ['carried:1', 'placed:2'], '前提：身上 1 件、脚下 2 件');
  const hand = lots(g, who, WOOD).find((a) => !a.placed).account;
  // 挂卖：3 件（身上 1 + 脚下 2 够）说先拿起；4 件（合计 3 件不够）说数量不够。
  const sell = (qty) => g.submitProposal({ effects: [{ op: 'offer.post', from: hand, qty, wantResource: COIN, wantQty: 1, minutes: STANDS }] });
  refusedFor(sell(3), 'why_already_put_down');
  const short = sell(4);
  assert.deepEqual([short.ok, short.code, short.facts], [false, 'E-ACT-PRECONDITION', { reason: 'why_not_enough', have: 3, want: 4 }]);
  assert.equal((g.state.tradeOffers?.offers ?? []).some((o) => o.maker === who), false, '被拒的单不进账簿');
  // 应单：一位居民当面各出 1 枚铜钱收 3 件、收 4 件柴（居民自己挂单的同一入口）。
  const bid = (b, wantQty) => {
    let o;
    tx(g, (t) => { o = postOffer(g.engine, g.state, { from: b.pay, qty: 1, wantTo: intoHand(g.engine, g.state, b.id, WOOD, b.pay.split('/')[1], t), wantQty, expiresAtMinute: standsUntil(g) }, t); });
    return o;
  };
  const buyer = buyerAt(g, residents, placeOf(g.engine, g.state, who));
  const [want3, want4] = [bid(buyer, 3), bid(buyer, 4)];
  assert.equal(payingAccount(g.engine, g.state, who, want3), hand, '应单的付款账户只从随身的挑');
  const accept = (o, from) => g.submitProposal({ effects: [{ op: 'offer.accept', offer: o.id, from }] });
  refusedFor(accept(want3, hand), 'why_already_put_down');
  const few = accept(want4, hand);
  assert.deepEqual([few.ok, few.code, few.facts], [false, 'E-ACT-PRECONDITION', { reason: 'why_not_enough', have: 3, want: 4 }]);
  assert.deepEqual(shape(g, who, WOOD), ['carried:1', 'placed:2'], '被拒时一件不动');
  // 拿起脚下的 2 件：身上 3 件，要 3 件的单应得了。拿起花了工夫，重新请一位此刻有空的居民到跟前挂单。
  ok(stow(g, who, lots(g, who, WOOD).find((a) => a.placed).account, 2, PICK));
  assert.deepEqual(shape(g, who, WOOD), ['carried:3']);
  const again = buyerAt(g, residents, placeOf(g.engine, g.state, who));
  const fresh = bid(again, 3);
  const before = [sum(g, who, COIN), sum(g, again.id, WOOD), sum(g, again.id, COIN)];
  ok(accept(fresh, payingAccount(g.engine, g.state, who, fresh)));
  assert.deepEqual([sum(g, who, WOOD), sum(g, who, COIN), sum(g, again.id, WOOD), sum(g, again.id, COIN)], [0, before[0] + 1, before[1] + 3, before[2] - 1]);
  assert.deepEqual(splitLots(g.engine, g.state, [who, again.id]), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

// 重塑规则表：凝质的资源、批次键前缀与元核的资源、分区都从数据读，不写在测试里。
const RESHAPE_RULES = Object.fromEntries(JSON.parse(readFileSync(new URL('../../world/rules/tables/reshape.json', import.meta.url), 'utf8')).rows.map((r) => [r.key, r.value]));

test('11. 同一地点两人身毁重塑：各人的凝质批次各记各的（键即身份，不并堆，也不算分裂的散货）；活人从里面拿出来的，到手是普通散货', async () => {
  const { g, who, residents } = await open('consol-reshape-');
  const { engine } = g;
  const { matter, core } = RESHAPE_RULES;
  const root = engine.bake.placeTree.byLevel[0];
  const alive = (r) => g.state.terminated?.[r] === undefined && placeOf(engine, g.state, r) !== null && (g.state.activities?.[r]?.effects ?? []).every((e) => e.op !== 'walk');
  const other = residents.find(alive);
  assert.ok(other, '前提：有一位不在路上的居民');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: other, to: placeOf(engine, g.state, who) }] }));
  // 另一位持元核者：任何持有元核的个体同样重塑（body/core.mjs，不读玩家席位）。第 0 日经账本正式写入口给这位居民一枚。
  tx(g, (t) => {
    const account = openAccount(engine, g.state, other, { kind: core.resource }, core.purpose, t);
    post(engine, g.state, { legs: [{ source: core.source, resource: core.resource, qty: core.count }, { account, delta: core.count }], reason: core.reason }, t);
  });
  for (const id of [other, who]) ok(g.submitProposal({ effects: [{ op: 'destroy', entity: id }] }));
  ok(g.advance(1440));
  const view = (id) => reshapingOf(engine, g.state, id);
  assert.ok(view(who) !== null && view(other) !== null, '前提：两人都在重塑');
  assert.equal(view(who).place, view(other).place, '前提：两人倒在同一地点');
  const keyOf = (a) => a.account.split('/')[3];
  for (const resource of [matter.water, matter.tissue]) {
    const mine = (id) => lots(g, root, resource).filter((a) => a.placed && keyOf(a) === `${matter.lotPrefix}${id}`);
    assert.deepEqual([mine(who).length, mine(other).length, lots(g, root, resource).length], [1, 1, 2], `${resource}：世界根名下同一处两批，一人一批`);
  }
  assert.deepEqual(splitLots(engine, g.state), [], '键即身份的批次不算分裂的散货；全世界别的散货也没有分裂');
  assert.deepEqual(conservationCheck(engine, g.state), []);
  // 找一个手头没事、到得了现场的活人，经通用拿起原语从化身那一批里拿走 100 件。
  const lot = lots(g, root, matter.water).find((a) => keyOf(a) === `${matter.lotPrefix}${who}`);
  const place = view(who).place;
  const taker = residents.find((r) => r !== other && alive(r) && g.submitProposal({ effects: [{ op: 'move', subject: r, to: place }] }).ok
    && g.submitProposal({ effects: [{ op: 'stow', actor: r, account: lot.account, qty: 100, direction: PICK }] }).ok);
  assert.ok(taker, '前提：有另一个活人能到场拿走');
  const got = lots(g, taker, matter.water);
  assert.deepEqual(got.map((a) => [a.balance, a.placed]), [[100, false]], '拿到手是随身一批');
  assert.equal(keyOf(got[0]).startsWith(matter.lotPrefix), false, '到手是普通散货批次，不带重塑批次的身份键');
  assert.deepEqual(splitLots(engine, g.state, [taker, root]), []);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('12. 开局公库：同一入口在第 0 日再入一次账，钱并进公库原来那一批，不另开一户', async () => {
  const { g } = await open('consol-treasury-');
  const { engine } = g;
  const general = Object(ruleValue(engine.docData, 'polity', 'rolesPurposes')).general;
  const { fundsDimension } = Object(ruleValue(engine.docData, 'economyLedger', 'orgEndowment'));
  const orgs = [...orgIdsOf(engine)];
  // 开局公库的数只读组织行的维度（资源 → 枚数），非零的才入账。
  const funded = orgs.flatMap((org) => Object.entries(Object(dim(engine, g.state, ORG_KIND, org, fundsDimension).value)).filter(([, n]) => n !== 0).map(([resource, n]) => ({ org, resource, n: Number(n) })));
  assert.ok(funded.length > 0, '前提：有组织开局带公库');
  const treasury = (f) => accountsOf(engine, g.state, f.org).filter((a) => a.purpose === general && a.resource === f.resource && a.balance > 0).map((a) => ({ account: a.account, balance: a.balance }));
  const before = funded.map(treasury);
  assert.deepEqual(before.map((lot) => lot.length), funded.map(() => 1), '前提：开局公库每种钱一批');
  tx(g, (t) => endowOrgs(engine, g.state, t));
  assert.deepEqual(funded.map(treasury), funded.map((f, i) => [{ account: before[i][0].account, balance: before[i][0].balance + f.n }]), '再入的钱并进原来那一批');
  assert.deepEqual(splitLots(engine, g.state, orgs), []);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});

test('13. 在井边就地喝到一半井水被打走：到期按井里还剩的喝——剩 7 件喝到 7 件，事件里记着实际 7 件、原要 12 件；一件不剩才算没喝成，带「来源剩得不够」', async () => {
  // 手算：开喝 12 件（开工时井里远多于 12 件）。到期：井里只剩 7 件，喝 7 件、井见底；井里一件不剩，这一口没喝成（实有 0、所需 12）。
  for (const left of [7, 0]) {
    const { g, who, residents } = await open('consol-well-');
    const { engine } = g;
    ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: WELL }] }));
    const d = drawnAt(engine, g.state, WELL).find((x) => x.product === WATER);
    assert.ok(d, '前提：这口井出水');
    const water = { unit: String(dim(engine, g.state, engine.bake.placeTree.kind, WELL, 'accessStock').value), stockResource: 'res_mat_water', product: WATER };
    const started = startActivity(engine, g.state, { effects: [{ op: 'ingest.stock', actor: who, place: WELL, stock: d.stock, qty: 12 }] }, who);
    ok(started);
    assert.ok(started.minutes > 0, '前提：喝水要花时间');
    // 中途别人把井水打走，只剩 left 件（账本的唯一取用入口）。
    const other = residents.find((r) => g.state.terminated?.[r] === undefined);
    tx(g, (t) => { postStockTake(engine, g.state, { ...water, qty: stockTakeAvailable(engine, g.state, water) - left, holder: other, reason: 'verb_take' }, t); });
    assert.equal(stockTakeAvailable(engine, g.state, water), left, `前提：井里只剩 ${left} 件`);
    const settled = Object(settleActivity(engine, g.state, who));
    if (left > 0) {
      ok(settled);
      assert.deepEqual(sips(settled, who), [[left, 12]], '事件里记着实际喝下的件数与原要的件数');
      assert.deepEqual(grams(settled, who), [left]);
      assert.equal(stockTakeAvailable(engine, g.state, water), 0, '井里剩的都喝了');
    } else {
      assert.deepEqual([settled.ok, settled.code, settled.facts], [false, 'E-ACT-PRECONDITION', { reason: 'why_source_short', have: 0, want: 12 }]);
    }
    assert.equal(g.state.activities?.[who]?.due, undefined, '活动收了尾');
    assert.deepEqual(conservationCheck(engine, g.state), []);
  }
});

// ---- 白居易第 2 轮退修（李白 12-12 裁定）----

test('14. 挂单之后货少了再被应单：两条腿同一处预核——挂单方真少了说「数量不够」并带他实有与所需（不留到交割时报账本余额为负），两边都不够先说挂单方的；货放下了说「先拿起」；连应两张，第二张照实拒；成交过的单不谈够不够', async () => {
  const { g, who, residents } = await open('consol-two-legs-');
  // 化身先拾 2 件柴（应单时拿它付）。拾柴花工夫，所以先做，后面请人、挂单、应单都不花时间。
  for (let i = 0; i < 2; i += 1) ok(gather(g, who));
  assert.deepEqual(shape(g, who, WOOD), ['carried:2'], '前提：化身随身 2 件柴');
  // 一位醒着、不在路上、随身那批铜钱不少于 7 枚的居民，用正式 move 原语请到跟前。他拿铜钱收柴：出物那一腿是他随身的铜钱。
  const purse = (r) => lots(g, r, COIN).find((a) => !a.placed);
  const buyer = residents.find((r) => placeOf(g.engine, g.state, r) !== null && awake(g.engine, g.state, r).ok && (purse(r)?.balance ?? 0) >= 7
    && (g.state.activities?.[r]?.effects ?? []).every((e) => e.op !== 'walk'));
  assert.ok(buyer, '前提：有醒着、不在路上、随身铜钱不少于 7 枚的居民');
  ok(g.submitProposal({ effects: [{ op: 'move', subject: buyer, to: placeOf(g.engine, g.state, who) }] }));
  const till = purse(buyer).account;
  // 居民挂求购单（居民自己挂单的同一入口）：出 qty 枚铜钱，收 wantQty 件柴。挂单不锁钱。
  const bid = (qty, wantQty) => {
    let o;
    tx(g, (t) => { o = postOffer(g.engine, g.state, { from: till, qty, wantTo: intoHand(g.engine, g.state, buyer, WOOD, till.split('/')[1], t), wantQty, expiresAtMinute: standsUntil(g) }, t); });
    return o;
  };
  const five = bid(5, 1);
  const dear = bid(5, 3);
  const pay = payingAccount(g.engine, g.state, who, five);
  const accept = (o) => g.submitProposal({ effects: [{ op: 'offer.accept', offer: o.id, from: pay }] });
  const tally = () => [sum(g, buyer, COIN), sum(g, buyer, WOOD), sum(g, who, COIN), sum(g, who, WOOD)];
  const status = (o) => g.state.tradeOffers.offers.find((x) => x.id === o.id)?.status;
  // 挂出 5 枚之后花掉一些、随身只剩 3 枚：化身应这张单，被拒的是挂单方那一腿——实有 3、所需 5，不是账本余额为负。
  lose(g, till, purse(buyer).balance - 3, COIN);
  assert.equal(carriedSum(g, buyer, COIN), 3, '前提：挂单方随身只剩 3 枚');
  const before = tally();
  const short = accept(five);
  assert.deepEqual([short.ok, short.code, short.facts], [false, 'E-ACT-PRECONDITION', { reason: 'why_maker_not_enough', have: 3, want: 5 }]);
  // 两边都不够（这张要 3 件柴，化身只有 2 件）：先说挂单方的——这张单眼下成不了，化身凑够柴也没用。
  const both = accept(dear);
  assert.deepEqual([both.ok, both.code, both.facts], [false, 'E-ACT-PRECONDITION', { reason: 'why_maker_not_enough', have: 3, want: 5 }]);
  assert.deepEqual([tally(), status(five), status(dear)], [before, 'open', 'open'], '被拒时两边一件不动，单子原样留着');
  // 挂单方把钱放下一部分（随身 1 枚、脚下 2 枚）：出 2 枚的单，他连同脚下的够——先拿起。
  const two = bid(2, 1);
  const lying = () => lots(g, buyer, COIN).filter((a) => a.placed).map((a) => a.account);
  const elsewhere = lying();
  ok(g.submitProposal({ effects: [{ op: 'stow', actor: buyer, account: till, qty: 2, direction: PUT }] }));
  const [floor] = lying().filter((a) => !elsewhere.includes(a));
  assert.deepEqual([carriedSum(g, buyer, COIN), lots(g, buyer, COIN).find((a) => a.account === floor)?.balance], [1, 2], '前提：挂单方随身 1 枚、脚下 2 枚');
  refusedFor(accept(two), 'why_maker_put_down');
  // 连应两张各出 1 枚的单：头一张成交（挂单方随身的 1 枚交出来），第二张他随身没有了、脚下还有——先拿起；成交过的那张再应，照「单已不作数」拒，不谈够不够。
  const [first, second] = [bid(1, 1), bid(1, 1)];
  ok(accept(first));
  assert.deepEqual(tally(), [before[0] - 1, before[1] + 1, before[2] + 1, before[3] - 1], '头一张成交：1 件柴换 1 枚铜钱');
  refusedFor(accept(second), 'why_maker_put_down');
  const again = accept(first);
  assert.deepEqual([again.ok, again.code, again.facts?.reason], [false, 'E-ACT-PRECONDITION', undefined]);
  // 脚下那 2 枚也没了：第二张是真不够——实有 0、所需 1。
  lose(g, floor, 2, COIN);
  const none = accept(second);
  assert.deepEqual([none.ok, none.code, none.facts], [false, 'E-ACT-PRECONDITION', { reason: 'why_maker_not_enough', have: 0, want: 1 }]);
  assert.deepEqual(tally(), [before[0] - 3, before[1] + 1, before[2] + 1, before[3] - 1], '被拒的几次都没动账（挂单方少的 3 枚：成交 1 枚、脚下没了 2 枚）');
  assert.deepEqual(splitLots(g.engine, g.state, [who, buyer]), []);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('15. 眼前的井余量就是取得到的数：井里被打到只剩 7 件，画面上这口井写着 7；要 8 件被拒、拒因里的实有也是 7；要 7 件喝得成，喝完画面写 0', async () => {
  const { g, who, residents } = await open('consol-seen-');
  const { engine } = g;
  toWell(g, who);
  const d = drawnAt(engine, g.state, WELL).find((x) => x.product === WATER);
  assert.ok(d, '前提：这口井出水');
  const water = { unit: String(dim(engine, g.state, engine.bake.placeTree.kind, WELL, 'accessStock').value), stockResource: 'res_mat_water', product: WATER };
  // 画面上此处这口井的水还有几件（菜单视图的「眼前」：此处投影）。
  const seen = () => g.menu(who).scene.sources.filter((x) => x.place === WELL && x.product === WATER).map((x) => x.qty);
  assert.deepEqual(seen(), [String(stockTakeAvailable(engine, g.state, water))], '眼前的余量与账本取得出的数一致');
  // 别人把井水打走，只剩 7 件（账本的唯一取用入口）。
  const other = residents.find((r) => g.state.terminated?.[r] === undefined);
  tx(g, (t) => { postStockTake(engine, g.state, { ...water, qty: stockTakeAvailable(engine, g.state, water) - 7, holder: other, reason: 'verb_take' }, t); });
  assert.deepEqual(seen(), ['7'], '井水少了，画面跟着变');
  const sip = (qty) => ({ effects: [{ op: 'ingest.stock', actor: who, place: WELL, stock: d.stock, qty }] });
  const over = g.submitProposal(sip(8));
  assert.deepEqual([over.ok, over.code, over.facts], [false, 'E-ACT-PRECONDITION', { reason: 'why_source_short', have: 7, want: 8 }]);
  // 看到 7 件就开得了 7 件的工；到期喝下 7 件，井见底，画面写 0。
  ok(startActivity(engine, g.state, sip(7), who));
  const settled = Object(settleActivity(engine, g.state, who));
  ok(settled);
  assert.deepEqual(sips(settled, who), [[7, 7]]);
  assert.deepEqual(seen(), ['0']);
  assert.deepEqual(conservationCheck(engine, g.state), []);
});
