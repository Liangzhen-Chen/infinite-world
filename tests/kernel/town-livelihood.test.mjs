// 城镇日常生计与初级资源再生（李白 12-06 线 2 裁定）：野生柴堆逻辑斯蒂再生、农田作物按积温成熟后才可收割、零技能直取应单（真实开局，不 mock、不改数据）。
// 手算依据（全从数据读，不抄实现）：燕麦单产与积温在 world/rules/tables/growth.json；田块面积是 place 行 targetAreaM2；籽粒 1 m³ = 材料密度 × 1000 kg；季节 growth 是 season 词表（太原 1991–2020 实测）。
// 直接调 growthTick 是调生产代码本身（日界节拍钩子），只是不为每天都跑整个居民世界；另有一条真实推进（g.advance）证明钩子确实接在时间推进上。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { readPath, writePath } from '../../server-plugin/kernel/storage.mjs';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { marketOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { ordersSeen, supplyStep } from '../../server-plugin/rules/act/work-mind.mjs';
import { drawnAt, vesselHolds, drawnRoom } from '../../server-plugin/rules/place/resource-field.mjs';
import { growthTick, growthUnits } from '../../server-plugin/rules/place/regrowth.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';
import { openWorld, townOf } from '../support/alive1-world.mjs';
import { accountsOf, postStockTake, stockTakeAvailable, tradeRecords } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const read = (rel) => JSON.parse(readFileSync(new URL(`../../world/${rel}`, import.meta.url), 'utf8'));
const GROWTH = Object.fromEntries(read('rules/tables/growth.json').rows.map((r) => [r.key, r.value]));
const OAT = GROWTH.crop.byMaterial.mat_oat;
const PLACE = read('ontology/dimensions/place.json').rows;
const KG_PER_M3 = read('ontology/dimensions/material.json').rows.mat_oat.density.solid * 1000;
const DAY = 1440;
// 季节 growth 从数据手算：全世界只有一个天气单元（place.json 里 phaseOffset 唯一一行，0）；相位 0 = 春分（astro.json phaseEpochMinute 0）；
// 第 d 天的相位 = d ÷ 年长天数，四季各占相位 1/4（_vocab.json 季节词表 order 0..3）。不调生产的季节函数。
const YEAR_DAYS = (({ num, den }) => num / den)(read('rules/tables/astro.json').rows.find((r) => r.key === 'yearDays').value);
const SEASON_GROWTH = Object.values(read('ontology/dimensions/_vocab.json').families.season.entries).sort((a, b) => a.order - b.order).map((e) => e.growth);
const growthOn = (d) => SEASON_GROWTH[Math.floor((4 * d) / YEAR_DAYS)];
const FIELD = 'loc_hw_fields';
const OATS = { unit: FIELD, stockResource: 'res_mat_oat', product: 'res_oats' };
const WOOD = { unit: 'loc_bs', stockResource: 'res_mat_oak', product: 'res_wood' };
/** 田块一季整田的产量折成存量单位（m³）：面积 × 单产 ÷ 每 m³ 籽粒的质量，向下取整。 */
const yieldOf = (field) => Math.floor((PLACE[field].targetAreaM2 / 10000) * OAT.yieldKgPerHa / KG_PER_M3);

const tx = (g, f) => { let out; const r = runTransaction(g.engine, g.state, (t) => { out = f(t); }); assert.equal(r.ok, true, JSON.stringify(r.code)); return out; };
const total = (g, who, resource) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === resource).reduce((s, a) => s + a.balance, 0);
/** 从第 from 天到第 to 天（含 from、不含 to）逐日跑一遍生产的日界钩子；天序是从开局起的天数，第 d 天的钩子在第 d+1 个日界触发。 */
const ticks = (g, from, to) => { for (let d = from; d < to; d += 30) tx(g, (t) => { for (let i = d; i < Math.min(d + 30, to); i += 1) growthTick(g.engine, g.state, t, (i + 1) * DAY); }); };
/** 第 d 天的积温（毫度日）：数据里的日积温折算，和生产同一取整。 */
const milli = (g, d) => Math.round(OAT.gddPerGrowth * growthOn(d) * 1000);
const record = (g, unit) => readPath(g.state, g.engine.P.growth(unit));
const available = (g) => stockTakeAvailable(g.engine, g.state, OATS);
const reap = (g, actor, minutes) => g.submitProposal({ effects: [{ op: 'take', actor, place: FIELD, stock: 'mat_oat', method: 'hmethod_reap', effortMinutes: minutes }] });
/** 走到 place；居民自己拿主意时手上可能有事（E-ACT-BUSY），等他忙完再走。 */
const walk = (g, who, place) => {
  if (placeOf(g.engine, g.state, who) === place) return;
  let r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place }] });
  for (let i = 0; i < 100 && r.code === 'E-ACT-BUSY'; i += 1) { g.advance(30); r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place }] }); }
  if (r.ok !== true && placeOf(g.engine, g.state, who) === place) return; // 等的时候他自己已经走到了
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(placeOf(g.engine, g.state, who), place);
};

test('开局：每块粮田有生长记录，按开局季节从零长起，账上还没有粮；真实推进两天，积温按当日季节累积', async () => {
  const { g } = await openWorld(root('open-'));
  const fields = growthUnits(g.engine, g.state).filter((u) => PLACE[u].crop === 'mat_oat');
  assert.deepEqual(fields, ['loc_hw_fields', 'loc_lq_fields', 'loc_sb_fields', 'loc_yp_fields']);
  for (const f of fields) assert.deepEqual(record(g, f), { stage: 'growing', milli: 0 }, f);
  assert.equal(available(g), 0, '前提：开局田里没有熟粮');
  assert.equal(g.advance(DAY * 2).ok, true);
  assert.deepEqual(record(g, FIELD), { stage: 'growing', milli: milli(g, 0) + milli(g, 1) }, '钩子接在时间推进上，逐日累积');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('成熟前不能收割、成熟当日整季入账、收割扣账；成熟后入冬休眠、次年再播再熟，账上最多一季产量；守恒', async () => {
  const { g, who } = await openWorld(root('crop-'));
  // 手算成熟日：从开局第 0 天起逐日累计积温，第一次达到成熟积温的那一天。
  let sum = 0;
  let ripeDay = 0;
  while ((sum += milli(g, ripeDay)) < OAT.maturityGdd * 1000) ripeDay += 1;
  assert.ok(ripeDay > 30, `前提：成熟要几个月（第 ${ripeDay} 天）`);
  ticks(g, 0, ripeDay);
  assert.equal(available(g), 0, `第 ${ripeDay} 天之前田里没有熟粮`);
  assert.equal(reap(g, who, 1).ok, false, '没熟不能收');
  ticks(g, ripeDay, ripeDay + 1);
  assert.equal(record(g, FIELD).stage, 'ripe');
  const season = yieldOf(FIELD);
  assert.ok(season > 1, '前提：一季产量不止一个存量单位');
  assert.equal(total(g, FIELD, 'res_mat_oat'), season, '成熟当日整季产量入账');
  assert.equal(available(g), season * KG_PER_M3 * 1000, '每个存量单位折成的件数 = 籽粒质量（kg）× 1000 g/kg ÷ 一件 1 g');
  walk(g, who, FIELD);
  const before = available(g);
  const held = total(g, who, 'res_oats');
  assert.equal(reap(g, who, 10).ok, true, '熟了才收得了');
  const REAP = read('rules/tables/harvest-methods.json').rows.find((r) => r.key === 'hmethod_reap').value.rateKgPerMinute;
  assert.equal(total(g, who, 'res_oats') - held, REAP * 10 * 1000, '投入 10 分钟 × 速率 ÷ 一件 1 g');
  assert.equal(available(g), before - REAP * 10 * 1000, '收几件账上扣几件');
  // 只收了一点：入冬休眠，次年再播再熟时账上补到一季产量，不叠成两季。
  let day = ripeDay + 1;
  const phases = new Set();
  while (day < ripeDay + 1 + 400) { ticks(g, day, day + 10); day += 10; phases.add(record(g, FIELD).stage); }
  assert.ok(phases.has('dormant') && phases.has('growing'), `一年里经过休眠和再播：${[...phases]}`);
  assert.equal(total(g, FIELD, 'res_mat_oat'), season, '次年又熟：账上就是一季产量，没有叠加');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('野生柴堆：取走一半后按季节逻辑斯蒂再生（夏远多于冬）、不超过承载量；取到 0 就永远是 0（G-09）', async () => {
  const { g, who } = await openWorld(root('wild-'));
  const cap = PLACE.loc_bs.floraM3;
  tx(g, (t) => postStockTake(g.engine, g.state, { ...WOOD, qty: stockTakeAvailable(g.engine, g.state, WOOD) / 2, holder: who, reason: 'verb_take' }, t));
  assert.equal(total(g, 'loc_bs', 'res_mat_oak'), cap / 2, '前提：取走一半');
  // 一个存量单位以内的增量记在 rem 里：同一存量下夏季 30 天的增量 ÷ 冬季 30 天的增量 = 两季 growth 之比。
  const remOf = () => BigInt(record(g, 'loc_bs').rem);
  const g0 = remOf();
  ticks(g, 100, 130);
  const summer = remOf() - g0;
  const g1 = remOf();
  ticks(g, 280, 310);
  const winter = remOf() - g1;
  const gr = growthOn;
  const ratio = Number(summer) / Number(winter);
  assert.ok(Math.abs(ratio / (gr(115) / gr(295)) - 1) < 0.01, `夏冬增量比 ${ratio}，两季 growth 比 ${gr(115) / gr(295)}`);
  // 逐年：增量 ≈ 年增长率 × 存量 × (1 − 存量 ÷ 承载量)，十年内只增不减、不超承载量。
  const start = total(g, 'loc_bs', 'res_mat_oak');
  ticks(g, 0, 3600);
  const end = total(g, 'loc_bs', 'res_mat_oak');
  assert.ok(end > start && end <= cap, `十年后 ${end}（起 ${start}，承载 ${cap}）`);
  const predicted = GROWTH.wild.stk_flora.yearFraction * start * (1 - start / cap) * 10;
  assert.ok(end - start > predicted * 0.5 && end - start < predicted * 1.5, `十年增量 ${end - start}，逻辑斯蒂手算约 ${predicted.toFixed(2)}`);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('野生柴堆取到 0：之后推进十年仍是 0，没有迁入就不会凭空重生（总纲 G-09）', async () => {
  const { g, who } = await openWorld(root('gone-'));
  tx(g, (t) => postStockTake(g.engine, g.state, { ...WOOD, qty: stockTakeAvailable(g.engine, g.state, WOOD), holder: who, reason: 'verb_take' }, t));
  assert.equal(total(g, 'loc_bs', 'res_mat_oak'), 0);
  ticks(g, 0, 3600);
  assert.equal(total(g, 'loc_bs', 'res_mat_oak'), 0);
  assert.equal(stockTakeAvailable(g.engine, g.state, WOOD), 0);
  assert.equal(record(g, 'loc_bs').rem, '0', '连零头也没攒：0 处没有任何增量（整数余数恒为 0）');
});

test('零技能直取：本聚落田里熟了粮，没手艺的村民在市集见到求购后去田里取到够交货，应单卖给买主；田没熟不取', async () => {
  const { g, residents } = await openWorld(root('gather-'));
  const hw = governorOf(g.engine, g.state, 'loc_hw').org;
  const idle = (r) => g.state.activities?.[r]?.due === undefined;
  const rows = g.engine.registry.tables.get('person').rows;
  const worker = residents.find((r) => townOf(g, r) === hw && idle(r) && g.state.skills?.[r] === undefined);
  /** 带着至少 coins 枚钱、此刻醒着、手上没事的本聚落居民（不是那个村民）：挂单的人得清醒，当面成交的双方都得醒着、腾得出手（收口五，批文第 12 组）。 */
  const buyerNow = (coins) => residents.find((r) => r !== worker && townOf(g, r) === hw && idle(r) && awake(g.engine, g.state, r).ok && accountsOf(g.engine, g.state, r).some((a) => a.resource.startsWith('res_coin') && a.balance >= coins));
  /** 等到找得出这样一个买主（夜里人都睡着时等到有人醒来）。 */
  const awakeBuyer = (coins) => { for (let i = 0; i < 100 && buyerNow(coins) === undefined; i += 1) assert.equal(g.advance(30).ok, true); return buyerNow(coins); };
  let buyer = buyerNow(2);
  assert.ok(worker !== undefined && buyer !== undefined && rows[worker] !== undefined, '前提：有一个没手艺的村民和一个带钱的买主');
  // 备货量大过手上已有的（村民随身本就带着自家口粮）：备到够交货、交出后手上还剩、自家仍不缺才停。
  const orders = { res_oats: '20000' };
  // 主观知情（李白 12-07 线 6 裁定）：没见过这块田就不知道熟没熟，去看一眼；亲眼看见没熟才不去。
  assert.deepEqual(supplyStep(g.engine, g.state, worker, orders), [{ op: 'walk', actor: worker, place: FIELD }], '没见过这块田：去看一眼（不读田里的真值）');
  walk(g, worker, FIELD);
  assert.equal(supplyStep(g.engine, g.state, worker, orders), null, '亲眼看见庄稼没熟：不白跑一趟，也没有下一步');
  // 见闻：买主在市集挂单，村民到了市集才记得下。
  const market = marketOf(g.engine, g.state, worker);
  walk(g, worker, market);
  // 买主：前面真实走路过了几个钟头，原先挑的人可能睡着或正忙——取此刻醒着、手上没事的那一个，即刻落到市集（move 原语，不过时间）；村民也确保还在市集上。
  buyer = awakeBuyer(2);
  assert.ok(buyer !== undefined, '前提：等得到一个醒着、手上没事、带钱的买主');
  for (const x of [buyer, worker]) if (placeOf(g.engine, g.state, x) !== market) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: x, to: market }] }).ok, true);
  tx(g, (t) => {
    const from = accountsOf(g.engine, g.state, buyer).find((a) => a.resource.startsWith('res_coin') && a.balance > 1).account;
    const wantTo = openAccount(g.engine, g.state, buyer, { kind: 'res_oats' }, 'purpose_general', t);
    postOffer(g.engine, g.state, { from, qty: 1, wantTo, wantQty: 30, expiresAtMinute: clockMinute(g.engine, g.state) + 1000 }, t);
  });
  assert.equal(placeOf(g.engine, g.state, worker), market, '前提：村民此刻在市集上');
  const now = clockMinute(g.engine, g.state);
  assert.deepEqual(ordersSeen(g.engine, g.state, worker, market, now, needCourses(g.engine, g.state, worker, now), {}), {}, '田没熟：见到求购也备不了货，不记');
  // 田熟了：没配方、零技能，照样记下见到的求购，去取到够交货。
  let sum = 0;
  let ripeDay = 0;
  while ((sum += milli(g, ripeDay)) < OAT.maturityGdd * 1000) ripeDay += 1;
  ticks(g, 0, ripeDay + 1);
  assert.deepEqual(ordersSeen(g.engine, g.state, worker, market, now, needCourses(g.engine, g.state, worker, now), {}), {}, '田熟了但没看见：仍记着田是空的（认知过时），见到求购也不记');
  // 再去看一眼，看见熟了，回到市集（move 原语即刻落位、到场即看见；不过时间，买主的单还是那一张）。
  for (const to of [FIELD, market]) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: worker, to }] }).ok, true);
  assert.deepEqual(ordersSeen(g.engine, g.state, worker, market, clockMinute(g.engine, g.state), needCourses(g.engine, g.state, worker, clockMinute(g.engine, g.state)), {}), { res_oats: '30' });
  const step = supplyStep(g.engine, g.state, worker, orders);
  assert.deepEqual(step, [{ op: 'walk', actor: worker, place: FIELD }]);
  walk(g, worker, FIELD);
  const held = total(g, worker, 'res_oats');
  const mark = g.logBook.entries.length;
  let gathered = 0;
  // 村民到了田里自己拿主意（饿了先吃、困了就睡）：等他手上的事做完再看下一步。
  const idleNow = () => { for (let i = 0; i < 100 && g.state.activities?.[worker]?.due !== undefined; i += 1) assert.equal(g.advance(30).ok, true); };
  idleNow();
  for (let step = supplyStep(g.engine, g.state, worker, orders); step !== null && gathered < 20; idleNow(), step = supplyStep(g.engine, g.state, worker, orders)) {
    assert.equal(step[0].op, 'take', `人已在田里，下一步就是取：${JSON.stringify(step)}`);
    const r = g.submitProposal({ effects: step });
    assert.equal(r.ok, true, JSON.stringify(r));
    gathered += 1;
  }
  // 取的次数按日志里本人的取用事件数（等他忙完的那会儿，他也可能照同一步自己取了）。
  const takes = g.logBook.entries.slice(mark).filter((e) => e.verb === 'verb_take' && e.payload.refs?.holder === worker).length;
  assert.ok(takes >= 1 && takes < 20 && gathered <= takes, `取了 ${takes} 次后停下`);
  assert.ok(total(g, worker, 'res_oats') > held, '手上的粮多了');
  assert.equal(supplyStep(g.engine, g.state, worker, orders), null, '够了就停');
  // 应单成交：带着采来的粮回市集，买主挂 30 件、出 3 枚铜钱的新单；村民自己拿主意（生产的应单路径）就把粮卖给买主，工钱恰是买主出的数。
  // 两人同时站在市集上（等村民手上的事做完，再用 move 原语即刻落位，免得一人走路时另一人自己拿主意走开）。
  idleNow();
  const bid = 3;
  // 买主同上：取此刻醒着、手上没事、付得起这张单的那一个（等的时候村民可能又有了事，再等他忙完）。
  buyer = awakeBuyer(bid);
  assert.ok(buyer !== undefined, '前提：等得到一个醒着、手上没事、付得起的买主');
  idleNow();
  for (const x of [worker, buyer]) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: x, to: market }] }).ok, true);
  const coins = (id) => accountsOf(g.engine, g.state, id).filter((a) => a.resource.startsWith('res_coin')).reduce((n, a) => n + a.balance, 0);
  const before = { oats: total(g, buyer, 'res_oats'), earned: coins(worker), paid: coins(buyer) };
  tx(g, (t) => {
    const from = accountsOf(g.engine, g.state, buyer).find((a) => a.resource.startsWith('res_coin') && a.balance >= bid).account;
    const wantTo = accountsOf(g.engine, g.state, buyer).find((a) => a.resource === 'res_oats' && a.purpose === 'purpose_general')?.account ?? openAccount(g.engine, g.state, buyer, { kind: 'res_oats' }, 'purpose_general', t);
    postOffer(g.engine, g.state, { from, qty: bid, wantTo, wantQty: 30, expiresAtMinute: clockMinute(g.engine, g.state) + 1000 }, t);
  });
  const sales = tradeRecords(g.engine, g.state).length;
  decide(g.engine, g.state, worker, clockMinute(g.engine, g.state));
  const sold = tradeRecords(g.engine, g.state).slice(sales);
  assert.equal(sold.length, 1, '成交了一笔');
  assert.equal(total(g, buyer, 'res_oats') - before.oats, 30, '买主拿到 30 件粮');
  assert.equal(coins(worker) - before.earned, bid, '工钱就是买主出的数，没有别的来源');
  assert.equal(before.paid - coins(buyer), bid, '钱从买主出');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('存档：推进几天后存档、读档、复演，状态摘要逐字节一致（生长记录进 saveDigest）', async () => {
  const dir = root('save-');
  const { g } = await openWorld(dir);
  assert.equal(g.advance(DAY * 3).ok, true);
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: dir })).saveDigest, saved.saveDigest);
});

test('饿了的人把熟粮田当取用点算：不装容器、背着走——空容器装 0 件，余量按负重算（不抛错）', async () => {
  const { g, who } = await openWorld(root('solid-'));
  const d = drawnAt(g.engine, g.state, FIELD).find((x) => x.product === 'res_oats');
  assert.ok(d !== undefined && d.matter.needsContainer === false, '前提：粮田的熟粮是散装固体');
  const vessel = { id: 'item_clay_pot', kind: 'item' };
  assert.equal(vesselHolds(g.engine, g.state, vessel, d), 0, '散装固体不进容器');
  assert.ok(drawnRoom(g.engine, g.state, who, d) > 1000, '余量看负重：一个人背得动好几公斤');
});

test('生长记录进 saveDigest：改动一块田的生长记录或野生再生余数，摘要就变（排除出摘要则此条变红）', async () => {
  const dir = root('digest-');
  const { g } = await openWorld(dir);
  assert.equal(g.advance(DAY).ok, true);
  const d0 = saveSlot(g, 0).saveDigest;
  tx(g, (t) => writePath(g.state, g.engine.P.growth(FIELD), { stage: 'growing', milli: record(g, FIELD).milli + 1 }, t));
  const d1 = saveSlot(g, 0).saveDigest;
  assert.notEqual(d1, d0, '农田生长进度进摘要');
  tx(g, (t) => writePath(g.state, g.engine.P.growth('loc_bs'), { rem: String(BigInt(record(g, 'loc_bs').rem) + 1n) }, t));
  assert.notEqual(saveSlot(g, 0).saveDigest, d1, '野生再生余数进摘要');
});

test('野生再生：有种子（别处迁来的少量存量，迁入未建，这里用账本来源 src_regrow 入一笔代替）从种子起照常长；没有种子就是 0 不长', async () => {
  const { g } = await openWorld(root('seed-'));
  tx(g, (t) => postStockTake(g.engine, g.state, { ...WOOD, qty: stockTakeAvailable(g.engine, g.state, WOOD), holder: 'loc_bs', reason: 'verb_take' }, t));
  assert.equal(total(g, 'loc_bs', 'res_mat_oak'), 0);
  const account = accountsOf(g.engine, g.state, 'loc_bs').find((a) => a.resource === 'res_mat_oak').account;
  const SEED = 10;
  tx(g, (t) => post(g.engine, g.state, { legs: [{ source: 'src_regrow', resource: 'res_mat_oak', qty: BigInt(SEED) }, { account, delta: BigInt(SEED) }], reason: 'verb_grow' }, t));
  ticks(g, 0, 3600);
  const end = total(g, 'loc_bs', 'res_mat_oak');
  assert.ok(end > SEED && end <= PLACE.loc_bs.floraM3, `十年后 ${end}（种子 ${SEED}）`);
});

/** 内存里改世界数据后真实开一局（选来历让居民落地），不写盘。 */
function openMutated(tag, mutate) {
  const g = bootRaw(mutate, root(tag));
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  return { g, who: g.menu(null).self.subject };
}
const CELL = 'loc_county_xichui_longqu';
const noScheme = (raw) => { delete tableOfKind(raw, 'place').rows[CELL].seasonScheme; };

test('单元没配季节方案：开局与逐日推进都不崩，田停在休眠、进度 0、账上没粮，柴堆取走后也不凭空长（季节未知不编默认值）', async () => {
  const { g, who } = openMutated('nosea-', noScheme);
  const fields = growthUnits(g.engine, g.state).filter((u) => PLACE[u].crop === 'mat_oat');
  assert.equal(fields.length, 4);
  for (const f of fields) assert.deepEqual(record(g, f), { stage: 'dormant', milli: 0 }, f);
  assert.equal(g.advance(DAY * 2).ok, true);
  tx(g, (t) => postStockTake(g.engine, g.state, { ...WOOD, qty: stockTakeAvailable(g.engine, g.state, WOOD) / 2, holder: who, reason: 'verb_take' }, t));
  const wood = total(g, 'loc_bs', 'res_mat_oak');
  ticks(g, 0, 400);
  for (const f of fields) assert.deepEqual(record(g, f), { stage: 'dormant', milli: 0 }, f);
  assert.equal(available(g), 0, '田里没长出粮');
  assert.equal(total(g, 'loc_bs', 'res_mat_oak'), wood, '柴堆没长');
  assert.equal(record(g, 'loc_bs').rem, '0', '连零头也没攒');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('配了季节方案却是坏数据：缺 growth 的季节行开局即报错；全年 growth 为 0 时结算野生再生报错，不吞坏数据', async () => {
  const seasons = (raw) => Object.values(raw.vocabDoc.families.season.entries);
  assert.throws(() => openMutated('badrow-', (raw) => { for (const e of seasons(raw)) delete e.growth; }), (e) => Object(e).code === 'E-DIM-REF-MISSING');
  const { g, who } = openMutated('zero-', (raw) => { for (const e of seasons(raw)) e.growth = 0; });
  tx(g, (t) => postStockTake(g.engine, g.state, { ...WOOD, qty: stockTakeAvailable(g.engine, g.state, WOOD) / 2, holder: who, reason: 'verb_take' }, t));
  const r = runTransaction(g.engine, g.state, (t) => growthTick(g.engine, g.state, t, DAY));
  assert.equal(r.ok, false);
  assert.equal(r.code, 'E-DIM-DOMAIN-RANGE');
});
