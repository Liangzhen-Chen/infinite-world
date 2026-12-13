// 盐回流链的三条决策规则（李白 12-04 裁定）：饿狠了照样出门买粮；打水不绕远；一种货补几条需要时出价整组取致死那条。
// 真实开局与原语；身体亏空与记忆这类前提经正式写者在事务里造。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { readPath, writePath } from '../../server-plugin/kernel/storage.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { pickDirection } from '../../server-plugin/rules/act/work-mind.mjs';
import { reconcileBids } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { marketDay, marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { lotSpot, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { pantryOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { atHand } from '../../server-plugin/rules/place/reach.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { perceivedAt8 } from '../../server-plugin/rules/status/urge.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf, loseStaple, severity } from '../support/alive1-world.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { bodyOf, bodyView } from '../../server-plugin/rules/body/body.mjs';
import { ASPECT, VIA, learn, witness } from '../../server-plugin/rules/social/knowing.mjs';
import { commonKnowledge } from '../../server-plugin/rules/social/observer.mjs';
import { householdOf } from '../../server-plugin/rules/economy/surplus.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return openWorld(root); };
const now = (g) => clockMinute(g.engine, g.state);
const tx = (g, f) => { const r = runTransaction(g.engine, g.state, f); assert.equal(r.ok, true, JSON.stringify(r.code)); };
const coins = (g, id) => accountsOf(g.engine, g.state, id).filter((a) => a.resource.startsWith('res_coin')).reduce((s, a) => s + a.balance, 0);
/** 把一条需要的亏空设成 value（0 到 1）。 */
const deficit = (g, id, status, value) => tx(g, (t) => {
  if (g.state.statuses?.[id]?.[status] === undefined) addStatus(g.engine, g.state, id, status, status, t, now(g));
  setSeverity(g.engine, g.state, id, status, BigInt(Math.round(value * 1e8)), t);
});
/** 第 5 天（集日）早上，一个此刻在自己住处、手上没事、有钱、能走到本聚落市集的人。 */
/** 此刻在自己住处、手上没事、有钱、能走到本聚落市集，且合 accept 的人（pick 与开集前挑人同一组前提）。 */
const ready = (g, r, accept) => {
  const market = marketOf(g.engine, g.state, r);
  return readPath(g.state, g.engine.P.activities_due(r)) === undefined && coins(g, r) > 0 && market !== null
    && placeOf(g.engine, g.state, r) === rowsOf(g)[r].homePlace && placeOf(g.engine, g.state, r) !== market && accept(r, market);
};
function pick(g, residents, accept) {
  assert.equal(g.advance(5 * 1440 + 420 - now(g)).ok, true);
  const fits = (r) => ready(g, r, accept);
  // 手上没事的人随时刻变：集日白天里每十分钟看一次。
  let id = residents.find(fits);
  while (id === undefined && now(g) < 5 * 1440 + 960) {
    assert.equal(g.advance(10).ok, true);
    id = residents.find(fits);
  }
  assert.ok(id, '前提：找得到这样的人');
  return id;
}
/** 家里主食没了、饿到动用储备（≥ 0.6），盐与睡眠不缺。 */
function starve(g, id) {
  loseStaple(g, [id, rowsOf(g)[id].household].filter(Boolean));
  deficit(g, id, 'status_hungry', 1);
  deficit(g, id, 'status_starving', 0.7);
  deficit(g, id, 'status_salt_deficit', 0);
  deficit(g, id, 'status_sleepy', 0);
}
/** 本人拿一次主意，返回走完这一步后人在哪（walkTo 的步行分钟之后）。 */
function after1(g, id, walkTo) {
  const minutes = walkMinutes(g.engine, g.state, id, walkTo);
  decide(g.engine, g.state, id, now(g));
  assert.equal(g.advance(minutes).ok, true);
  return placeOf(g.engine, g.state, id);
}

test('重度饥饿、口渴正常、手上有钱的人仍会出门去市集买粮', async () => {
  const { g, residents } = await open('salt-rule-starve-');
  // 挑人时机（李白 12-13 批文第 15 组；同下面 brokeSellerReaches 的做法）：首个集日开集前 1 分钟，按与 pick 完全相同的前提（ready）挑人。
  // 开集那一刻闲着的居民（有钱的也一样，收口五拆了「没钱才去找活」）会出门去市集看行情，开集后再挑，在家、手上没事的人就挑不到了。
  assert.equal(g.advance(marketDay(g.engine, 0).next - 1 - now(g)).ok, true);
  const id = residents.find((r) => ready(g, r, (x) => townOf(g, x) === 'org_town_bs'));
  assert.ok(id, '前提：找得到这样的人');
  const market = marketOf(g.engine, g.state, id);
  starve(g, id);
  deficit(g, id, 'status_thirsty', 0);
  // 跨入开集那一分钟（同 brokeSellerReaches），照原口径本人拿一次主意。
  assert.equal(g.advance(1).ok, true);
  assert.equal(after1(g, id, market), market);
});

/** 新开一局：手上没钱、只缺储备的农庄居民（补不了又没钱，唯一的路是挑余货去卖）；拿主意后够走一趟单程的时间里到没到过市集。 */
async function brokeSellerReaches(tag, reserve) {
  const { g, residents } = await open(tag);
  // 挑人时机（李白 12-08 裁定方案丁；亮圳 11-30 19:56 授权改准过时前提、不降门槛、不动断言）：首个集日开集前 1 分钟，按与 pick 完全相同的前提（ready）挑人。
  // 开集那一刻居民按 marketDay.next 被叫醒（mind.mjs），合条件的农户同时出门赶集；开集后再挑只剩扑空回家的人（云机实证 F:/dnd-tmp/line6-diag-99da85811/）。
  assert.equal(g.advance(marketDay(g.engine, 0).next - 1 - now(g)).ok, true);
  // 身上没背水和粮的人（背满了就拿不起余货，看不出守卫）。
  const id = residents.find((who) => ready(g, who, (r) => townOf(g, r) !== 'org_town_bs' && pantryOf(g.engine, g.state, r, now(g)).spare('res_oats') > 0
    // 前提：全户没有这样货的扑空记录（有的话按规矩不挑去卖；扑空记在主观知情库 knowing.<本人>.<市集>.stall，李白 12-07 线 6 迁入）。
    && householdOf(g.engine, g.state, r).members.every((m) => Object.values(g.state.knowing?.[m] ?? {}).every((f) => f.stall?.v?.res_oats === undefined))
    && !accountsOf(g.engine, g.state, r).some((x) => ['res_water', 'res_oats'].includes(x.resource) && x.balance > 0)));
  assert.ok(id, '前提：找得到这样的人');
  const market = marketOf(g.engine, g.state, id);
  tx(g, (t) => {
    for (const a of accountsOf(g.engine, g.state, id).filter((x) => x.resource.startsWith('res_coin') && x.balance > 0)) {
      post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: a.resource, qty: a.balance }], reason: 'verb_take' }, t);
    }
  });
  for (const status of ['status_hungry', 'status_salt_deficit', 'status_sleepy', 'status_thirsty']) deficit(g, id, status, 0);
  deficit(g, id, 'status_starving', reserve);
  // 观察窗口：基准 = 跨入开集那一分钟 + 单程步行分钟 + 60。人若已启程去市集（手上这件事是走向市集），等这一趟走完再判定
  // （李白 12-08 裁定、云机实证 F:/dnd-tmp/line6-diag-8beeca008/：背着燕麦与盛水陶罐时负重拖慢步速，真实单程超过基准窗口）。
  let until = now(g) + 1 + walkMinutes(g.engine, g.state, id, market) + 60;
  // 跨入开集那一分钟，照原口径本人拿一次主意，再按 5 分钟步进看走没走到市集。
  assert.equal(g.advance(1).ok, true);
  decide(g.engine, g.state, id, now(g));
  while (now(g) < until) {
    assert.equal(g.advance(5).ok, true);
    if (placeOf(g.engine, g.state, id) === market) return true;
    const act = g.state.activities?.[id];
    if (act?.effects?.[0]?.op === 'walk' && act.effects[0].place === market) until = Math.max(until, Number(readPath(g.state, g.engine.P.activities_due(id)) ?? 0));
  }
  return false;
}

test('卖货出门不享受买救命粮的放行：储备亏空越过最重档的人不挑余货上市', async () => {
  // 对照先行：亏空还没到最重档，同样的处境会走到市集。
  assert.equal(await brokeSellerReaches('salt-rule-sell-ok-', 0.5), true, '没到最重档：走到市集');
  assert.equal(await brokeSellerReaches('salt-rule-sell-', 0.7), false, '越过最重档：不为卖货出远门');
});

test('打水不绕远：记得的取用点只剩别的聚落里比市集还远的一处时，直接去市集', async () => {
  const { g, residents } = await open('salt-rule-water-');
  const farWater = (r, market) => g.engine.bake.placeTree.byLevel.find((p) => drawnAt(g.engine, g.state, p).length > 0
    && governorOf(g.engine, g.state, p)?.org !== townOf(g, r)
    && (() => { try { return walkMinutes(g.engine, g.state, r, p) > walkMinutes(g.engine, g.state, r, market); } catch { return false; } })());
  // 手上要有一只空罐（有空容器，别处的取用点才走得成）：身上拿着的、或住处放着能拿起的。
  const potOf = (r) => atHand(g.engine, g.state, r).find((a) => a.includes('res_clay_pot'));
  const waterAtHand = (r) => atHand(g.engine, g.state, r).filter((a) => a.includes('/res_water/'));
  const id = pick(g, residents, (r, market) => townOf(g, r) !== 'org_town_bs' && potOf(r) !== undefined && waterAtHand(r).length > 0 && farWater(r, market) !== undefined);
  const market = marketOf(g.engine, g.state, id);
  const far = farWater(id, market);
  const pot = potOf(id);
  if (lotSpot(g.engine, g.state, pot) !== null) assert.equal(g.submitProposal({ effects: [{ op: 'stow', actor: id, account: pot, qty: 1, direction: pickDirection(g.engine) }] }).ok, true);
  starve(g, id);
  const thirst = needCourses(g.engine, g.state, id, now(g)).find((c) => c.row.status === 'status_thirsty');
  // 差一点到本人的感知点：去市集这一路会渴起来，够得上出门前装水。
  deficit(g, id, 'status_thirsty', Number(perceivedAt8(g.engine, g.state, id, thirst.row)) / 1e8 * 0.999);
  // 胃里是空的（李白 12-13 批）：一次喝得下多少受胃里剩的地方限制，下面手算的首步件数只算缺水量；开局先演化的那几天里他吃喝过什么不归本用例管，与各条亏空一样在这里定死。
  tx(g, (t) => writePath(g.state, g.engine.P.stomach(id), [], t));
  // 记得的取用点只剩远处那一口（李白 12-07 批 b）：本聚落可出水的取用点都记作亲眼看过是 0 件，远处那口记作去过、打到过水（经知情库唯一写者）。
  tx(g, (t) => {
    for (const p of commonKnowledge(g.engine, g.state, id)) {
      const draws = drawnAt(g.engine, g.state, p).filter((d) => d.product === 'res_water');
      if (draws.length > 0) witness(g.engine, g.state, id, p, ASPECT.stock, Object.fromEntries(draws.map((d) => [d.stock, '0'])), now(g), VIA.saw, false, t);
    }
    for (const [place, facts] of Object.entries(g.state.knowing?.[id] ?? {})) {
      const v = facts.tries?.v;
      if (v?.bneed_water !== undefined) {
        const { bneed_water: _water, ...rest } = v;
        learn(g.engine, g.state, id, place, ASPECT.tries, Object.keys(rest).length === 0 ? null : { v: rest, at: now(g), got: now(g), via: VIA.did, n: 0 }, t);
      }
    }
    learn(g.engine, g.state, id, far, ASPECT.tries, { v: { bneed_water: { item: 'item_water', won: 1, lost: 0 } }, at: now(g), got: now(g), via: VIA.did, n: 0 }, t);
  });
  // 第一步是在家喝掉身上的一口水（李白 12-04 批复），然后直接走向市集：逐分钟看着，不到别处取水。
  const home = placeOf(g.engine, g.state, id);
  const toMarket = walkMinutes(g.engine, g.state, id, market);
  const toFar = walkMinutes(g.engine, g.state, id, far);
  const carried = () => accountsOf(g.engine, g.state, id).filter((a) => a.resource === 'res_water').reduce((s, a) => s + a.balance, 0);
  // 手算首步饮水件数，只读数据表与身体事实，不经生产的缓解量与需要计划：
  // 缺水 kg（1 L ≈ 1 kg，水不转存下级）= 记下的严重度 × 体重 × 词表 bneed_water 的储备系数 + 上次结算到此刻又耗掉的日需水量（下手喝时先结算）；
  // 一件水供水 kg = 件质量 × 水的含水率 × 本物种食性对水这种本源成分的利用比例；件数向下取整。
  const json = (path) => JSON.parse(readFileSync(new URL(`../../world/ontology/dimensions/${path}`, import.meta.url), 'utf8'));
  const families = json('_vocab.json').families;
  const reserve = Object.values(families).map((f) => f.entries?.bneed_water).find(Boolean).reserveDaysRX;
  const perKg = Number(/^subject\.massKg \* ([0-9.]+) \/ need0$/.exec(reserve)[1]);
  const water1 = json('item.json').rows.item_water;
  const water = json('material.json').rows[water1.material[0].materialRef];
  const diets = json('species.json').rows[bodyOf(g.engine, g.state, id).speciesId].diet;
  const taken = Math.max(...diets.map((d) => families.diet.entries[d].assimilation.bySubstance[water.substance] ?? families.diet.entries[d].assimilation.other));
  // 整拍结算后不留 needSettled 记录，没有记录即结算到最近那个整拍（李白线 11 裁定，同 need.mjs#needCourses）。
  const tick = JSON.parse(readFileSync(new URL('../../world/rules/tables/health.json', import.meta.url), 'utf8')).rows.find((r) => r.key === 'tickMinutes').value;
  const sipNow = () => {
    const settled = g.state.needSettled[id] ?? Math.floor(now(g) / tick) * tick;
    const days = (now(g) - settled) / 1440;
    const need = severity(g, id, 'status_thirsty') * bodyView(g.engine, g.state, id).massKg.value * perKg + g.views.metabolismOf(id).water.base * days;
    return Math.floor(need / (water1.massKg * water.moisture * taken));
  };
  // 前提：身上恰好带这一口水、家里一滴不剩（多带一点就走不到“绕不绕远”那一步，家里还有水就先回头提罐）。
  const lots = (holder) => accountsOf(g.engine, g.state, holder).filter((a) => a.resource === 'res_water' && a.balance > 0);
  const house = householdOf(g.engine, g.state, id).house;
  const holders = [id, house].filter(Boolean);
  const down = () => holders.flatMap(lots).filter((a) => lotSpot(g.engine, g.state, a.account) !== null);
  while (carried() < sipNow() && down().length > 0) {
    const from = down()[0];
    const r = g.submitProposal({ effects: [{ op: 'stow', actor: id, account: from.account, qty: Math.min(from.balance, sipNow() - carried()), direction: pickDirection(g.engine) }] });
    assert.equal(r.ok, true, JSON.stringify(r));
  }
  const sip = sipNow();
  const drop = (a, n) => tx(g, (t) => post(g.engine, g.state, { legs: [{ account: a.account, delta: -n }, { sink: 'sink_loss', resource: 'res_water', qty: n }], reason: 'verb_take' }, t));
  for (const a of down()) drop(a, a.balance);
  // 这一户此刻全部的水还不够一口时（世界先过了五天，各户存水随演化而变），差额经账本的真实取用入口从本人知道的一处水源补到身上；够的照旧只挪现有的水。
  if (carried() < sip) {
    const pair = { stockResource: 'res_mat_water', product: 'res_water' };
    const unit = [...commonKnowledge(g.engine, g.state, id)].filter((p) => drawnAt(g.engine, g.state, p).some((d) => d.product === pair.product))
      .map((p) => dimOrNull(g.engine, g.state, 'place', p, 'accessStock')?.value)
      .find((u) => typeof u === 'string' && stockTakeAvailable(g.engine, g.state, { unit: u, ...pair }) >= sip);
    assert.ok(unit, '前提：本人知道的水源里有一处够补这一口');
    tx(g, (t) => { postStockTake(g.engine, g.state, { unit, ...pair, qty: sip - carried(), holder: id, reason: 'verb_take' }, t); });
  }
  for (const a of lots(id)) if (carried() > sip) drop(a, Math.min(a.balance, carried() - sip));
  const had = carried();
  assert.equal(had, sip, '前提：身上恰好一口');
  assert.ok(sip >= 1 && sip <= had, `前提：身上的水够喝这一口 ${sip} / ${had}`);
  decide(g.engine, g.state, id, now(g));
  const first = g.state.activities[id];
  assert.deepEqual(first.effects.map((e) => [e.op, e.qty]), [['ingest', sip]]);
  const drink = first.due - first.start;
  const seen = [placeOf(g.engine, g.state, id)];
  let spent = 0;
  while (placeOf(g.engine, g.state, id) !== market && spent < toMarket + drink) {
    assert.equal(g.advance(1).ok, true);
    spent += 1;
    seen.push(placeOf(g.engine, g.state, id));
    if (spent === drink) assert.deepEqual([placeOf(g.engine, g.state, id), carried()], [home, had - sip], '在家喝了一口');
  }
  assert.equal(seen.includes(far), false, `沿途落点 ${[...new Set(seen)].join()}`);
  assert.ok(spent <= toMarket + drink && spent < toFar, `用了 ${spent} 分钟（到市集 ${toMarket}、喝水 ${drink}、到远处 ${toFar}）`);
  assert.equal(placeOf(g.engine, g.state, id), market);
});

test('一种货既填肚子又带盐：求购单整组按填肚子那条出，加上缺盐也一字不变', async () => {
  const { g, residents } = await open('salt-rule-bid-');
  const buyer = residents.find((r) => townOf(g, r) !== 'org_town_bs' && coins(g, r) > 0);
  const courses = needCourses(g.engine, g.state, buyer, now(g)).map((c) => (['bneed_satiety', 'bneed_salt'].includes(c.row.id) ? { ...c, s: 50000000n } : c));
  const [food, salt] = ['bneed_satiety', 'bneed_salt'].map((n) => courses.find((c) => c.row.id === n));
  const known = { [rowsOf(g)[buyer].homePlace]: { bneed_satiety: { item: 'item_goat_milk', won: 1, lost: 0 }, bneed_salt: { item: 'item_goat_milk', won: 1, lost: 0 } } };
  const offers = () => g.state.tradeOffers.offers.filter((o) => o.maker === buyer && o.status === 'open').map((o) => [o.give.qty, o.want.resource, o.want.qty]);
  reconcileBids(g.engine, g.state, buyer, now(g), [food], courses, known, now(g) + 600, []);
  const alone = offers();
  assert.equal(alone.length, 1);
  reconcileBids(g.engine, g.state, buyer, now(g), [food, salt], courses, known, now(g) + 600, []);
  assert.deepEqual(offers(), alone);
  // 缺盐排在前面也一样：不是先到先得。
  reconcileBids(g.engine, g.state, buyer, now(g), [salt, food], courses, known, now(g) + 600, []);
  assert.deepEqual(offers(), alone);
});
