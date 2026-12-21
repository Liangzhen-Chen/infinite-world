// 城乡回流①陶罐链：见闻、堆有限、负重、同户缺件、无容器兜底（真实开局，不 mock、不改数据）。
// 数据手算：陶土 1 件 1 kg、堆 40 m³ × 1800 kg/m³ = 72000 件；一批 4 土 + 1 柴出 5 只罐；陶罐用满 ⌈1 ÷ wearPerUse⌉ 次碎（读物品数据）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { openAccount, post, physicalItemOf, parseAccount } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { acceptOffer, cancelOffer, postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { marketOf, meetAtHome, ownedCount } from '../../server-plugin/rules/economy/surplus.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { demandAt, lacksOf, reconcileBids } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { ordersSeen, pickDirection, supplyStep, workStep } from '../../server-plugin/rules/act/work-mind.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { wearOnce } from '../../server-plugin/rules/item/wear.mjs';
import { craftCost } from '../../server-plugin/rules/item/craft.mjs';
import { advanceCeiling } from '../../server-plugin/rules/place/resource-field.mjs';
import { atOwnHome, atHand } from '../../server-plugin/rules/place/reach.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { unslowedPieces } from '../../server-plugin/rules/travel/trip.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { adjacentByRoad } from '../../server-plugin/rules/travel/routes.mjs';
import { recordPractice, skillValue } from '../../server-plugin/rules/skill/skill.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf, dead, severity, lifeLog } from '../support/alive1-world.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const POTS = 'res_clay_pot';
const WORKSHOP = 'bld_bs_potter';
const CLAY = { unit: 'loc_bs', stockResource: 'res_mat_potter_clay', product: 'res_clay' };
const WOOD = { unit: 'loc_bs', stockResource: 'res_mat_oak', product: 'res_wood' };
const total = (g, who, resource) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === resource).reduce((s, a) => s + a.balance, 0);
const tx = (g, f) => { let out; const r = runTransaction(g.engine, g.state, (t) => { out = f(t); }); assert.equal(r.ok, true, JSON.stringify(r.code)); return out; };
const now = (g) => clockMinute(g.engine, g.state);
const potterOf = (g, residents) => residents.find((r) => g.state.skills?.[r]?.skill_craft_pottery !== undefined);
const walk = (g, who, place) => {
  const r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place }] });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(placeOf(g.engine, g.state, who), place);
};
const idle = (g, who) => assert.equal(g.state.activities?.[who]?.due, undefined, '前提：手上没事');
/** 镇上一个带铜钱、不是匠人的居民。 */
const buyerOf = (g, residents) => residents.find((r) => townOf(g, r) === 'org_town_bs' && total(g, r, 'res_coin_civic') > 1 && g.state.skills?.[r]?.skill_craft_pottery === undefined);
/** who 当场用铜钱挂一张要 2 只罐的求购单。 */
const bidForPots = (g, who) => tx(g, (t) => {
  const from = accountsOf(g.engine, g.state, who).find((a) => a.resource === 'res_coin_civic' && a.balance > 1).account;
  const wantTo = openAccount(g.engine, g.state, who, { kind: POTS }, 'purpose_general', t);
  postOffer(g.engine, g.state, { from, qty: 1, wantTo, wantQty: 2, expiresAtMinute: now(g) + 1000 }, t);
});

test('匠人只记亲眼见过的求购：人不在市集，别人挂的单不进记忆、也不据此备货；走到市集看见了才记', async () => {
  const { g, residents } = await openWorld(root('seen-'));
  const potter = potterOf(g, residents);
  const buyer = buyerOf(g, residents);
  const market = marketOf(g.engine, g.state, potter);
  walk(g, buyer, market);
  bidForPots(g, buyer);
  assert.notEqual(placeOf(g.engine, g.state, potter), market, '前提：匠人不在市集');
  idle(g, potter);
  decide(g.engine, g.state, potter, now(g));
  assert.equal(g.state.minds[potter].orders, undefined, '没到场，不记');
  const doing = g.state.activities?.[potter]?.effects?.[0];
  assert.ok(doing === undefined || (doing.op !== 'take' && doing.op !== 'craft' && doing.place !== CLAY.unit), `没记就不备货：${JSON.stringify(doing)}`);
  const courses = needCourses(g.engine, g.state, potter, now(g));
  assert.equal(demandAt(g.engine, g.state, potter, market, now(g), courses), null);
  assert.deepEqual(ordersSeen(g.engine, g.state, potter, market, now(g), courses, {}), {});
  // 对照：同一张单，人到了市集就看得见、记得下。
  const seller = residents.filter((r) => g.state.skills?.[r]?.skill_craft_pottery !== undefined).find((r) => g.state.activities?.[r]?.due === undefined);
  walk(g, seller, market);
  assert.deepEqual(ordersSeen(g.engine, g.state, seller, market, now(g), needCourses(g.engine, g.state, seller, now(g)), {}), { [POTS]: '2' });
});

test('原料堆有限：挖一件扣一件、挖空即拒、没料烧不成；堆枯没枯要走到现场才知道；守恒', async () => {
  const { g, who, residents } = await openWorld(root('dry-'));
  const potter = potterOf(g, residents);
  tx(g, (t) => postStockTake(g.engine, g.state, { ...CLAY, qty: 72000 - 8, holder: who, reason: 'verb_take' }, t));
  assert.equal(stockTakeAvailable(g.engine, g.state, CLAY), 8);
  walk(g, potter, CLAY.unit);
  const dig = (stock, method, effortMinutes, more = {}) => g.submitProposal({ effects: [{ op: 'take', actor: potter, place: CLAY.unit, stock, method, effortMinutes, ...more }] });
  // 挖一件扣一件：堆里 8 件，陶匠只挖 4 件，堆里还剩 4 件。
  assert.equal(dig('mat_potter_clay', 'hmethod_excavate', 1, { maxQty: '4' }).ok, true);
  assert.equal(total(g, potter, 'res_clay'), 4, '挖了 4 件');
  assert.equal(stockTakeAvailable(g.engine, g.state, CLAY), 4, '堆里只剩 4 件');
  assert.equal(dig('mat_oak', 'hmethod_gather_wood', 4).ok, true);
  // 陶匠走开（走开前看了一眼：堆里还有土）。
  walk(g, potter, WORKSHOP);
  const craft = () => g.submitProposal({ effects: [{ op: 'craft', actor: potter, recipe: 'recipe_fire_clay_pot', batches: 1 }] });
  const pots = total(g, potter, POTS);
  assert.equal(craft().ok, true, '陶作屋固定配着陶轮');
  assert.equal(total(g, potter, 'res_clay'), 0);
  assert.ok(total(g, potter, POTS) > pots);
  assert.equal(craft().ok, false, '没有陶土了');
  // 烧完陶，他走出这片镇地面，到大路直通的邻近聚落驻地（那儿不在这堆土所属的存量单元里；从世界数据挑，不认地名）。作坊就在这片地上，脚下的堆抬眼看得见
  // （此处取用点唯一判法，李白 12-12 裁定），所以「不在场」要真的走出这片地；动身那一刻他看见堆里还有 4 件土。（李白 12-12 批准改准。）
  const seat = String(dim(g.engine, g.state, 'org', governorOf(g.engine, g.state, CLAY.unit).org, 'seat').value);
  const outside = adjacentByRoad(g.engine, seat).map(String).find((p) => ![p, ...g.engine.bake.placeTree.ancestorsOf(p)].includes(CLAY.unit));
  assert.ok(outside !== undefined, '前提：有大路直通、不在这片镇地面上的邻近聚落驻地');
  assert.equal(stockTakeAvailable(g.engine, g.state, CLAY), 4, '前提：他动身时堆里还有 4 件土');
  walk(g, potter, outside);
  // 他不在场时别人把堆里剩下的挖空了（账本唯一取用入口）。
  tx(g, (t) => postStockTake(g.engine, g.state, { ...CLAY, qty: 4, holder: who, reason: 'verb_take' }, t));
  assert.equal(stockTakeAvailable(g.engine, g.state, CLAY), 0);
  assert.equal(total(g, CLAY.unit, CLAY.stockResource), 0, '40 m³ 全部扣完');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 人在镇外：不知道堆已经空了（离开时亲见还有土，之后的变化没看见），照样往堆那儿走；到了现场取不出才没有下一步。
  assert.deepEqual(supplyStep(g.engine, g.state, potter, { [POTS]: '20' }), [{ op: 'walk', actor: potter, place: CLAY.unit }]);
  walk(g, potter, CLAY.unit);
  assert.equal(supplyStep(g.engine, g.state, potter, { [POTS]: '20' }), null);
  assert.equal(dig('mat_potter_clay', 'hmethod_excavate', 1).ok, false, '挖空了');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

// 在家有现货时先取。让同一个人真实走到本聚落驻地，再测没有现货时的生产选择。
// 三例传入的都是确定的需求件数，未挂带期限的要约。步行只改变眼前可取的货。
function leaveFinishedStock(g, actor, orders) {
  const { engine:e, state:s } = g;
  const town = townOf(g,actor);
  const seat = String(dim(e,s,'org',town,'seat').value);
  const pots = () => atHand(e,s,actor).filter((a) => parseAccount(e,a).resource === POTS);
  const skill = () => Number(skillValue(e,s,actor,POT_RECIPE.skill).value);
  const initial = skill();
  const hand = () => [CLAY,WOOD].map((x) => total(g,actor,x.product));
  const before = hand();
  idle(g,actor);
  assert.ok(atOwnHome(e,s,actor));
  const pick = supplyStep(e,s,actor,orders)?.[0];
  assert.equal(pick?.op,'stow');
  assert.equal(pick.direction,pickDirection(e));
  assert.ok(typeof pick.account === 'string' && pots().includes(pick.account));
  assert.equal(pick.qty,1);
  assert.notEqual(seat,WORKSHOP);
  assert.equal(governorOf(e,s,seat).org,town);
  const start = now(g), travel = walkMinutes(e,s,actor,seat);
  walk(g,actor,seat);
  assert.equal(now(g)-start,travel);
  idle(g,actor);
  assert.equal(atOwnHome(e,s,actor),false);
  assert.deepEqual(pots(),[]);
  assert.deepEqual(hand(),before);
  assert.equal(skill(),initial);
  const mass = Number(dim(e,null,'item',physicalItemOf(e,POTS),'massKg').value);
  const room = unslowedPieces(e,s,actor,mass,1);
  assert.equal(room,1);
  const workshop = walkMinutes(e,s,actor,WORKSHOP);
  assert.ok(workshop > 0);
  const clay = seat === CLAY.unit ? 0 : walkMinutes(e,s,actor,CLAY.unit);
  assert.ok(clay >= 0);
  const cost = craftCost(e,'recipe_fire_clay_pot',initial,1).minutes;
  const limit = advanceCeiling(e,'craft');
  assert.ok(cost <= limit);
  console.log('SUPPLY-SETUP',JSON.stringify({actor,seat,orders,stock:pick.account,travel,workshop,clay,room,before,initial,cost,limit}));
}

test('备货受负重约束：料已齐、人还走得动，但再背一只成品步速就变慢，不接着做', async () => {
  const { g, residents } = await openWorld(root('load-'));
  const potter = potterOf(g, residents);
  const orders = { [POTS]: '20' };
  const give = (heap, qty) => tx(g, (t) => postStockTake(g.engine, g.state, { ...heap, qty, holder: potter, reason: 'verb_take' }, t));
  assert.notEqual(supplyStep(g.engine, g.state, potter, orders), null, '前提：空手时有下一步');
  give(CLAY, 4);
  give(WOOD, 1);
  leaveFinishedStock(g, potter, orders);
  assert.equal(supplyStep(g.engine, g.state, potter, orders)[0].op, 'walk', '料齐、背得动：去作坊');
  // 一公斤一公斤地加，加到再背一只 0.6 kg 的罐步速就变慢为止（此时人还走得动）。
  let added = 0;
  while (unslowedPieces(g.engine, g.state, potter, 0.6, 1) >= 1) {
    give(CLAY, 1);
    added += 1;
    assert.ok(added < 100, '前提：负重有上限');
  }
  assert.ok(walkMinutes(g.engine, g.state, potter, WORKSHOP) > 0, '前提：还走得到作坊');
  assert.equal(supplyStep(g.engine, g.state, potter, orders), null, '背满了，不再备货');
});

test('只认本人常住聚落的原料堆：村里人有手艺也不跨聚落取镇上的堆', async () => {
  const { g, residents } = await openWorld(root('town-'));
  const villager = residents.find((r) => townOf(g, r) !== 'org_town_bs' && g.state.activities?.[r]?.due === undefined);
  tx(g, (t) => recordPractice(g.engine, g.state, villager, 'skill_craft_pottery', 600, t));
  leaveFinishedStock(g, villager, { [POTS]: '2' });
  assert.notEqual(townOf(g,villager),governorOf(g.engine,g.state,CLAY.unit).org);
  assert.ok(goodPots(Number(skillValue(g.engine,g.state,villager,POT_RECIPE.skill).value)) >= 1);
  assert.equal(supplyStep(g.engine, g.state, villager, { [POTS]: '2' }), null);
});

const USES = Math.ceil(1 / JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/item.json', import.meta.url), 'utf8')).rows.item_clay_pot.wearPerUse);

test('同户两人各碎一只罐：缺件按户算两只；一人挂了单，另一人不再重复缺', async () => {
  const { g, residents } = await openWorld(root('house-'));
  const rows = rowsOf(g);
  const a = residents.find((r) => townOf(g, r) === 'org_town_bs' && total(g, r, 'res_coin_civic') > 1
    && residents.some((x) => x !== r && rows[x].household === rows[r].household && total(g, x, 'res_coin_civic') > 1));
  const b = residents.find((x) => x !== a && rows[x].household === rows[a].household && total(g, x, 'res_coin_civic') > 1);
  const newPot = (who) => tx(g, (t) => {
    const account = openAccount(g.engine, g.state, who, { kind: POTS }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: POTS, qty: 1 }, { account, delta: 1 }], reason: 'verb_grant' }, t);
    return account;
  });
  const mine = [newPot(a), newPot(b)];
  const had = ownedCount(g.engine, g.state, a, POTS);
  for (const [i, who] of [a, b].entries()) {
    let account = mine[i];
    // 开局那两只已经用过一阵，认新分出来的这只要看第一次用之前没有它。
    const had0 = new Set(accountsOf(g.engine, g.state, who).map((x) => x.account));
    for (let n = 1; n <= USES; n += 1) {
      const count = ownedCount(g.engine, g.state, who, POTS);
      const broke = tx(g, (t) => wearOnce(g.engine, g.state, { holder: who, account, item: 'item_clay_pot', had: count }, t));
      assert.equal(broke, n === USES);
      if (n === 1) account = accountsOf(g.engine, g.state, who).find((x) => x.resource === POTS && x.balance > 0 && x.key.startsWith('lot_i_') && !had0.has(x.account) && g.state.created[x.key.slice('lot_i_'.length)]?.props.durability < 1).account;
    }
  }
  assert.equal(Number(ownedCount(g.engine, g.state, a, POTS)), Number(had) - 2);
  const qty = (who) => lacksOf(g.engine, g.state, who).filter((l) => l.resource === POTS).reduce((s, l) => s + Number(l.q), 0);
  assert.deepEqual([qty(a), qty(b)], [2, 2], '一户缺两只');
  const bid = (who) => reconcileBids(g.engine, g.state, who, now(g), [], needCourses(g.engine, g.state, who, now(g)), {}, now(g) + 600, [], lacksOf(g.engine, g.state, who));
  bid(a);
  bid(b);
  const wanted = (g.state.tradeOffers?.offers ?? []).filter((o) => o.status === 'open' && o.want.resource === POTS && [a, b].includes(o.maker));
  assert.equal(wanted.reduce((s, o) => s + Number(o.want.qty), 0), 2, '两人合起来只求购两只');
  assert.deepEqual([qty(a), qty(b)], [2, 0]);
});

test('家人离家后挂的求购单，在家的人没听说就不当已有人去买：缺件照算；同在家当面看得见才不重复缺（sought 只读本人知道的家人近况，李白 12-07 线 6）', async () => {
  const { g, residents } = await openWorld(root('sought-'));
  const rows = rowsOf(g);
  const homeOf = (who) => String(dim(g.engine, g.state, 'person', who, 'homePlace').value);
  const a = residents.find((r) => townOf(g, r) === 'org_town_bs' && total(g, r, 'res_coin_civic') > 1
    && residents.some((x) => x !== r && rows[x].household === rows[r].household && homeOf(x) === homeOf(r)));
  assert.ok(a !== undefined, '前提：白石镇有钱、同住处还有家人的人');
  const b = residents.find((x) => x !== a && rows[x].household === rows[a].household && homeOf(x) === homeOf(a));
  for (const who of [a, b]) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: who, to: homeOf(a) }] }).ok, true);
  // a 的一只新罐用到碎（与上一条同一入口）。
  let account = tx(g, (t) => {
    const acct = openAccount(g.engine, g.state, a, { kind: POTS }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: POTS, qty: 1 }, { account: acct, delta: 1 }], reason: 'verb_grant' }, t);
    return acct;
  });
  const had0 = new Set(accountsOf(g.engine, g.state, a).map((x) => x.account));
  for (let n = 1; n <= USES; n += 1) {
    const count = ownedCount(g.engine, g.state, a, POTS);
    assert.equal(tx(g, (t) => wearOnce(g.engine, g.state, { holder: a, account, item: 'item_clay_pot', had: count }, t)), n === USES);
    if (n === 1) account = accountsOf(g.engine, g.state, a).find((x) => x.resource === POTS && x.balance > 0 && x.key.startsWith('lot_i_') && !had0.has(x.account) && g.state.created[x.key.slice('lot_i_'.length)]?.props.durability < 1).account;
  }
  const qty = (who) => lacksOf(g.engine, g.state, who).filter((l) => l.resource === POTS).reduce((s, l) => s + Number(l.q), 0);
  assert.equal(qty(b), 1, '前提：同在家，b 看得见 a 碎了一只，一户缺一只');
  // a 出门前两人互相说了近况（生产出门那一刻同一入口），然后 a 去市集挂了求购单。
  tx(g, (t) => meetAtHome(g.engine, g.state, a, now(g), true, t));
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: a, to: String(marketOf(g.engine, g.state, a)) }] }).ok, true);
  reconcileBids(g.engine, g.state, a, now(g), [], needCourses(g.engine, g.state, a, now(g)), {}, now(g) + 600, [], lacksOf(g.engine, g.state, a));
  const wanted = (g.state.tradeOffers?.offers ?? []).filter((o) => o.status === 'open' && o.want.resource === POTS && o.maker === a);
  assert.equal(wanted.reduce((s, o) => s + Number(o.want.qty), 0), 1, '前提：a 离家后挂了一只罐的求购单');
  assert.equal(qty(b), 1, 'b 在家没听说 a 已挂单：仍算一户缺一只');
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: a, to: homeOf(a) }] }).ok, true);
  assert.equal(qty(b), 0, 'a 回到家、当面看得见已挂单：不再重复缺');
});

test('手里还有用过的单件罐也收得到货：求购单的收货账户不挑单件账户，对方当面交得出', async () => {
  const { g, residents } = await openWorld(root('recv-'));
  const rows = rowsOf(g);
  const a = residents.find((r) => townOf(g, r) === 'org_town_bs' && total(g, r, 'res_coin_civic') > 1
    && residents.some((x) => x !== r && rows[x].household === rows[r].household && placeOf(g.engine, g.state, x) === placeOf(g.engine, g.state, r)));
  const b = residents.find((x) => x !== a && rows[x].household === rows[a].household && placeOf(g.engine, g.state, x) === placeOf(g.engine, g.state, a));
  const give = (who, qty) => tx(g, (t) => {
    const account = openAccount(g.engine, g.state, who, { kind: POTS }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: POTS, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
    return account;
  });
  // a 从家里拿起一只单件罐：名下只有单件账户，没有散货账户。
  const athome = atHand(g.engine, g.state, a).find((x) => x.includes(`/${POTS}/lot_i_`) && !x.startsWith(`${a}/`));
  assert.ok(athome, '前提：家里放着单件罐');
  const picked = g.submitProposal({ effects: [{ op: 'stow', actor: a, account: athome, qty: 1, direction: pickDirection(g.engine) }] });
  assert.equal(picked.ok, true, JSON.stringify(picked));
  const mine = accountsOf(g.engine, g.state, a).filter((x) => x.resource === POTS);
  assert.ok(mine.length > 0 && mine.every((x) => x.key.startsWith('lot_i_')), '前提：只有单件账户');
  const lack = [{ resource: POTS, q: 1n, s: 100000000n, n: 10n }];
  reconcileBids(g.engine, g.state, a, now(g), [], needCourses(g.engine, g.state, a, now(g)), {}, now(g) + 600, [], lack);
  const bid = (g.state.tradeOffers?.offers ?? []).find((o) => o.maker === a && o.status === 'open' && o.want.resource === POTS);
  assert.ok(bid, '挂出了单');
  const from = give(b, 1);
  const had = total(g, a, POTS);
  tx(g, (t) => acceptOffer(g.engine, g.state, { offer: bid.id, from }, t));
  assert.equal(total(g, a, POTS), had + 1);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('容器全坏：居民没有任何容器和存水，仍走到水源直接喝，两天后活着且不缺水', async () => {
  const { g, residents } = await openWorld(root('nocup-'));
  const rows = rowsOf(g);
  const one = residents.find((r) => townOf(g, r) === 'org_town_bs');
  const holders = [rows[one].household, ...residents.filter((r) => rows[r].household === rows[one].household)];
  const items = g.engine.registry.tables.get('item').rows;
  const isContainer = (resource) => (items[physicalItemOf(g.engine, resource)]?.classes ?? []).includes('comp_container');
  const bare = () => holders.flatMap((h) => accountsOf(g.engine, g.state, h)).filter((a) => a.balance > 0 && (isContainer(a.resource) || a.resource === 'res_water'));
  tx(g, (t) => {
    for (const a of bare()) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: a.resource, qty: a.balance }], reason: 'verb_take' }, t);
  });
  assert.deepEqual(bare(), []);
  for (let day = 1; day <= 2; day += 1) assert.equal(g.advance(1440).ok, true);
  assert.deepEqual(bare().filter((a) => isContainer(a.resource)), [], '两天里没有得到容器');
  assert.equal(dead(g, one), false);
  assert.ok((lifeLog(g).get(one)?.drank ?? 0) > 0, '喝过水');
  assert.ok(severity(g, one, 'status_thirsty') < 0.5, `缺水 ${severity(g, one, 'status_thirsty')}`);
});

/** 手算（线 9）：读数 s 的人烧一批陶罐的期望良品整件数 = ⌊(一批件数 − ⌊一批件数 × 洒落比例⌋) × (1 − 失败率)⌋，两条曲线与配方行都读数据表。 */
const DATA = (file) => JSON.parse(readFileSync(new URL(`../../world/${file}`, import.meta.url), 'utf8'));
const CRAFTING = DATA('rules/tables/crafting.json').rows;
const POT_RECIPE = DATA('ontology/dimensions/recipe.json').rows.recipe_fire_clay_pot;
const curveAt = (pts, x) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
};
/** 读数 s 的人烧 b 批的全产成品件数（扣洒落）与期望良品整件数。 */
const potsOf = (s, b) => {
  const made = POT_RECIPE.outputs[0].qty.value * b;
  const kept = made - Math.floor(made * curveAt(CRAFTING.find((r) => r.key === 'skillYieldCurve').value, s));
  return { kept, good: Math.floor(kept * (1 - curveAt(CRAFTING.find((r) => r.key === 'gapFailCurve').value, s - POT_RECIPE.skillMin))) };
};
const goodPots = (s) => potsOf(s, 1).good;

test('线 9：没到门槛也能试做，但一批期望良品不足一件的不去备货（不空跑）；练到一批期望够一件就去取料', async () => {
  const { g, residents } = await openWorld(root('try-'));
  const villager = residents.find((r) => townOf(g, r) === 'org_town_bs' && g.state.skills?.[r]?.skill_craft_pottery === undefined && g.state.activities?.[r]?.due === undefined);
  assert.ok(villager !== undefined, '前提：镇上有个不会烧陶、手上没事的人');
  const read = () => Number(skillValue(g.engine, g.state, villager, POT_RECIPE.skill).value);
  leaveFinishedStock(g, villager, { [POTS]: '2' });
  assert.equal(goodPots(read()), 0, `前提：读数 ${read()} 一批期望不足一件`);
  assert.equal(supplyStep(g.engine, g.state, villager, { [POTS]: '2' }), null, '不试');
  tx(g, (t) => recordPractice(g.engine, g.state, villager, POT_RECIPE.skill, POT_RECIPE.skillMin / 2, t));
  assert.ok(goodPots(read()) >= 1, `前提：读数 ${read()} 一批期望至少一件`);
  assert.notEqual(supplyStep(g.engine, g.state, villager, { [POTS]: '2' }), null, '门槛没到也去备货试做（同一个人、同一张单，只差手艺）');
});

test('线 9：低技能接单按期望良品（不是全产）凑够交货的批数；一批期望不足 1 件不接单', async () => {
  const { g, residents } = await openWorld(root('expect-'));
  const buyer = buyerOf(g, residents);
  const maker = residents.find((r) => townOf(g, r) === 'org_town_bs' && r !== buyer && g.state.skills?.[r]?.skill_craft_pottery === undefined && g.state.activities?.[r]?.due === undefined);
  assert.ok(maker !== undefined, '前提：镇上有个不会烧陶、手上没事的人');
  for (const who of [buyer, maker]) if (placeOf(g.engine, g.state, who) !== WORKSHOP) walk(g, who, WORKSHOP);
  const take = (heap, qty) => tx(g, (t) => postStockTake(g.engine, g.state, { ...heap, qty, holder: maker, reason: 'verb_take' }, t));
  take(CLAY, 4 * 4);
  take(WOOD, 4);
  // 出价（12-07 盲审 Q1-1，李白 12-10 批准改准前提，依据亮圳 11-30 授权）：陶工没卖过罐、泥是白取的，保留价 = 买回价 min(W, ⌈W × 件数 ÷ max(现有件数, ⌈边际天数⌉)⌉) ≤ W，
  // 出陶工手上本地铜钱合计 W 恰在规则上限、必够（旧的 1 枚是照「保留价至少 1 枚」的旧地板写的）。买方铜钱不够即在第 0 日经开局来源补齐到一户里。
  const coinsOf = (who) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === 'res_coin_civic').reduce((n, a) => n + a.balance, 0);
  const w = coinsOf(maker);
  assert.ok(w >= 1, `前提：陶工手上有本地铜钱（${w}）`);
  const purse = tx(g, (t) => {
    const account = openAccount(g.engine, g.state, buyer, { kind: 'res_coin_civic' }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_coin_civic', qty: w }, { account, delta: w }], reason: 'verb_grant' }, t);
    return account;
  });
  const order = (wantQty) => tx(g, (t) => postOffer(g.engine, g.state, { from: purse, qty: w, wantTo: openAccount(g.engine, g.state, buyer, { kind: POTS }, 'purpose_general', t), wantQty, expiresAtMinute: now(g) + 5000 }, t));
  const step = () => workStep(g.engine, g.state, maker, null, needCourses(g.engine, g.state, maker, now(g)), now(g));
  const read = () => Number(skillValue(g.engine, g.state, maker, POT_RECIPE.skill).value);
  // 一批期望不足 1 件：同地有单、料与工具都齐，也不接。
  assert.equal(goodPots(read()), 0, `前提：读数 ${read()} 一批期望不足一件`);
  const early = order(1);
  assert.equal(step(), null, '不接');
  tx(g, (t) => cancelOffer(g.engine, g.state, { offer: early.id, by: buyer }, t));
  // 练到门槛的一半（失败率约一半）：要的件数 = 一批期望 + 1，全产一批就够，按期望要多批。
  tx(g, (t) => recordPractice(g.engine, g.state, maker, POT_RECIPE.skill, POT_RECIPE.skillMin / 2, t));
  const s = read();
  const want = potsOf(s, 1).good + 1;
  assert.ok(potsOf(s, 1).good >= 1 && potsOf(s, 1).kept >= want, `前提：读数 ${s}，全产一批 ${potsOf(s, 1).kept} 件就够 ${want}，期望一批只有 ${potsOf(s, 1).good}`);
  let n = 1;
  while (potsOf(s, n).good < want + 1) n += 1;
  assert.ok(n >= 2 && n <= 4 && potsOf(s, n - 1).good < want, `前提：按期望要 ${n} 批，前一批数凑不够`);
  const paid = order(want);
  const ceiling = Math.max(...Object.values(DATA('rules/tables/act.json').rows.find((r) => r.key === 'advanceMaxMinutes').value));
  const got = step();
  assert.equal(got?.offer, paid.id, '接这张单');
  assert.deepEqual(got.effects, [{ op: 'craft', actor: maker, recipe: 'recipe_fire_clay_pot', batches: n, maxMinutes: ceiling }], '按期望良品凑够的批数开工');
});
