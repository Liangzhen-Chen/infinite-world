// 主观知情库 state.knowing 最小闭环（李白 12-07 线 6 裁定；总纲 6.1 黄金原语五、阶段三、G-08）。真实开局，不 mock、不改数据。
// 因果链：没见过就不知道 → 亲眼见过或听说过才知道 → 世界变了而没再看见，仍按旧的认知跑过去，到了才发现变化。
// 遗忘参数手算自 world/rules/tables/knowing.json（不调生产的稳定度函数）；田块成熟用生产的日界钩子 growthTick（同 town-livelihood.test.mjs 的做法）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { ASPECT, TALK, VIA, learn, recall, sweep, tell, witness } from '../../server-plugin/rules/social/knowing.mjs';
import { believedDraws, believedEmpty, commonKnowledge, knownPlaces, observe, priceBeliefs } from '../../server-plugin/rules/social/observer.mjs';
import { maySell } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { minuteMemo } from '../../server-plugin/rules/time_env/calendar.mjs';
import { supplyStep } from '../../server-plugin/rules/act/work-mind.mjs';
import { growthTick } from '../../server-plugin/rules/place/regrowth.mjs';
import { householdOf, householdView, marketOf, meetAtHome, selfReport } from '../../server-plugin/rules/economy/surplus.mjs';
import { acceptOffer, offersInView, postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { openAccount, post, takePairOfMaterial, postStockTake as ledgerTake, stockTakeAvailable as ledgerAvailable } from '../../server-plugin/rules/economy/ledger.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { openWorld, townOf } from '../support/alive1-world.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { decide } from '../../server-plugin/rules/act/mind.mjs';
import { drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { addStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const read = (rel) => JSON.parse(readFileSync(new URL(`../../world/${rel}`, import.meta.url), 'utf8'));
const KNOW = Object.fromEntries(read('rules/tables/knowing.json').rows.map((r) => [r.key, r.value]));
const FIELD = 'loc_hw_fields';
const OATS = { unit: FIELD, stockResource: 'res_mat_oat', product: 'res_oats' };
const DAY = 1440;

const tx = (g, f) => { let out; const r = runTransaction(g.engine, g.state, (t) => { out = f(t); }); assert.equal(r.ok, true, JSON.stringify(r.code)); return out; };
const now = (g) => clockMinute(g.engine, g.state);
const homeOf = (g, id) => String(dim(g.engine, g.state, 'person', id, 'homePlace').value);
/** 走到 place（submitProposal 与玩家同一入口）；居民自己拿主意时手上可能有事（E-ACT-BUSY），等他忙完再走。 */
const walk = (g, who, place) => {
  if (placeOf(g.engine, g.state, who) === place) return;
  let r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place }] });
  for (let i = 0; i < 100 && r.code === 'E-ACT-BUSY'; i += 1) { g.advance(30); r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place }] }); }
  if (r.ok !== true && placeOf(g.engine, g.state, who) === place) return;
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(placeOf(g.engine, g.state, who), place);
};
/** 生产的日界钩子把田推到成熟（不推世界时钟，只让田里真的有了熟粮）。 */
const ripen = (g) => { for (let d = 0; stockTakeAvailable(g.engine, g.state, OATS) === 0 && d < 400; d += 1) tx(g, (t) => growthTick(g.engine, g.state, t, (d + 1) * DAY)); };
/** 把 holder 名下合 pred 的账户清空（账本正式出口 sink_loss）。 */
const sinkOf = (g, holder, pred) => tx(g, (t) => {
  for (const a of accountsOf(g.engine, g.state, holder).filter((x) => x.balance > 0 && pred(x))) post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: a.resource, qty: a.balance }], reason: 'verb_take' }, t);
});
/** 把 who 的饥、渴、困、缺盐设成：只有口渴为 thirst（0–1），其余为 0（生产的状态入口）。 */
const bodyAt = (g, who, thirst) => tx(g, (t) => {
  for (const status of ['status_hungry', 'status_starving', 'status_thirsty', 'status_sleepy', 'status_salt_deficit']) {
    if (g.state.statuses?.[who]?.[status] === undefined) addStatus(g.engine, g.state, who, status, status, t, now(g));
    setSeverity(g.engine, g.state, who, status, status === 'status_thirsty' ? BigInt(Math.round(thirst * 1e8)) : 0n, t);
  }
});
/** 本聚落没手艺、家里还有别的居民的一个村民和他的一位家人。 */
function villagers(g, residents) {
  const hw = governorOf(g.engine, g.state, 'loc_hw').org;
  const worker = residents.find((r) => townOf(g, r) === hw && g.state.skills?.[r] === undefined && householdOf(g.engine, g.state, r).members.some((m) => m !== r && residents.includes(m) && homeOf(g, m) === homeOf(g, r)));
  assert.ok(worker !== undefined, '前提：有一个没手艺、家里还有别的居民的村民');
  const kin = householdOf(g.engine, g.state, worker).members.find((m) => m !== worker && residents.includes(m) && homeOf(g, m) === homeOf(g, worker));
  return { worker, kin: String(kin) };
}

test('遗忘闭式：只见过一次的知情稳定度 = stabilityMinutes，过了即忘；还记得时重温一次，稳定度乘 reinforce', async () => {
  const { g, residents } = await openWorld(root('forget-'));
  const who = residents[0];
  const t = now(g);
  tx(g, (x) => witness(g.engine, g.state, who, FIELD, ASPECT.stock, { probe: '1' }, t, VIA.saw, false, x));
  const S0 = KNOW.stabilityMinutes;
  assert.notEqual(recall(g.engine, g.state, who, FIELD, ASPECT.stock, t + S0), null, '离得知恰好 S0 分钟：还记得');
  assert.equal(recall(g.engine, g.state, who, FIELD, ASPECT.stock, t + S0 + 1), null, '过了 S0：忘了');
  // 还记得时又看见一样的：算重温一次（n = 1），稳定度 = S0 × reinforce（手算，向下取整到分钟）。
  const t2 = t + 10;
  tx(g, (x) => witness(g.engine, g.state, who, FIELD, ASPECT.stock, { probe: '1' }, t2, VIA.saw, true, x));
  const S1 = Math.floor(S0 * KNOW.reinforce);
  assert.equal(recall(g.engine, g.state, who, FIELD, ASPECT.stock, t2 + S1)?.n, 1);
  assert.equal(recall(g.engine, g.state, who, FIELD, ASPECT.stock, t2 + S1 + 1), null);
  // 看见的变了：按新内容重记，n 归 0。
  tx(g, (x) => witness(g.engine, g.state, who, FIELD, ASPECT.stock, { probe: '2' }, t2 + 1, VIA.saw, true, x));
  assert.equal(recall(g.engine, g.state, who, FIELD, ASPECT.stock, t2 + 1 + S0 + 1), null);
});

test('入睡清理：过了稳定度的知情从存档里真删掉（sweep），还在稳定度内的留着', async () => {
  const { g, residents } = await openWorld(root('sweep-'));
  const who = residents[0];
  const t = now(g);
  tx(g, (x) => witness(g.engine, g.state, who, FIELD, ASPECT.stock, { probe: '1' }, t, VIA.saw, false, x));
  const S0 = KNOW.stabilityMinutes;
  tx(g, (x) => sweep(g.engine, g.state, who, t + S0, x));
  assert.notEqual(g.state.knowing?.[who]?.[FIELD]?.[ASPECT.stock], undefined, '离得知恰好 S0 分钟：还记得，留着');
  tx(g, (x) => sweep(g.engine, g.state, who, t + S0 + 1, x));
  assert.equal(g.state.knowing?.[who]?.[FIELD]?.[ASPECT.stock], undefined, '过了 S0：从存档里删掉，不只是读不出');
});

test('按分钟的读数缓存：同一分钟只建一次；时钟走了就不读上一分钟建的（calendar.mjs#minuteMemo，李白 12-08 第 1 轮裁定二.3）', async () => {
  const { g } = await openWorld(root('minute-memo-'));
  let built = 0;
  // 依赖一条没人写的知情路径：时钟走了依赖也没变，只靠分钟核对重建。
  const read = () => minuteMemo(g.engine, g.state, ['tests/kernel/knowing-min-loop#probe'], now(g), () => { built += 1; return now(g); }, [['knowing', 'probe_nobody']]);
  const t = now(g);
  assert.equal(read(), t);
  assert.equal(read(), t);
  assert.equal(built, 1, '同一分钟共用一格');
  assert.equal(g.advance(1).ok, true);
  assert.equal(now(g), t + 1, '前提：时钟走了一分钟');
  assert.equal(read(), t + 1, '跨了分钟不读上一分钟建的');
  assert.equal(built, 2);
});

test('没见过就不知道 → 亲眼见过才知道 → 世界变了仍按旧的认知 → 家人在家碰面原样转述 → 照听来的去取', async () => {
  const { g, residents } = await openWorld(root('field-'));
  const { worker, kin } = villagers(g, residents);
  const orders = { res_oats: '20000' };
  assert.equal(stockTakeAvailable(g.engine, g.state, OATS), 0, '前提：开局田里没有熟粮');
  assert.equal(recall(g.engine, g.state, worker, FIELD, ASPECT.stock, now(g)), null, '没见过：不知道田里有没有粮');
  assert.deepEqual(supplyStep(g.engine, g.state, worker, orders), [{ op: 'walk', actor: worker, place: FIELD }], '不知道就去看一眼（不读田里的真值）');
  walk(g, worker, FIELD);
  const seen = recall(g.engine, g.state, worker, FIELD, ASPECT.stock, now(g));
  assert.deepEqual(seen?.v, { mat_oat: '0' }, '到场即看见：田里 0 件');
  assert.equal(seen?.via, VIA.saw);
  assert.equal(supplyStep(g.engine, g.state, worker, orders), null, '亲眼看见没熟：不取');
  walk(g, worker, homeOf(g, worker));
  assert.equal(supplyStep(g.engine, g.state, worker, orders), null, '记得田是空的：不白跑');
  // 世界变了：田熟了。村民没再去看，仍按旧的认知。
  ripen(g);
  assert.ok(stockTakeAvailable(g.engine, g.state, OATS) > 0, '前提：田熟了');
  assert.equal(believedEmpty(g.engine, g.state, worker, FIELD, 'mat_oat', now(g)), true, '认知过时：还当田是空的');
  assert.equal(supplyStep(g.engine, g.state, worker, orders), null, '没看见、没听说：照旧不去');
  assert.equal(believedEmpty(g.engine, g.state, worker, FIELD, 'mat_oat', Number(seen?.got) + KNOW.stabilityMinutes + 1), false, '过了稳定度就忘了：忘了就不再当它是空的（会再去看）');
  // 听说：家人去田里看见熟了，回到家与村民碰面，原样转述（事实时刻是家人看见的那一刻）。
  walk(g, kin, FIELD);
  const kinSaw = recall(g.engine, g.state, kin, FIELD, ASPECT.stock, now(g));
  assert.ok(Number(Object(kinSaw?.v).mat_oat) > 0, '家人亲眼看见熟了');
  walk(g, worker, homeOf(g, worker));
  walk(g, kin, homeOf(g, kin));
  const heard = recall(g.engine, g.state, worker, FIELD, ASPECT.stock, now(g));
  assert.equal(heard?.via, VIA.told, '村民是听说的');
  assert.equal(heard?.from, kin);
  assert.equal(heard?.at, kinSaw?.at, '转述带着原来的事实时刻');
  assert.deepEqual(heard?.v, kinSaw?.v, '原样转述，不失真');
  assert.deepEqual(supplyStep(g.engine, g.state, worker, orders), [{ op: 'walk', actor: worker, place: FIELD }], '听说熟了：去取');
});

test('当面成交的双方：亲历的成交记进各自知情库，各自记得的见闻原样转给对方；priceBeliefs 只给事实', async () => {
  const { g, residents } = await openWorld(root('trade-'));
  const { worker, kin } = villagers(g, residents);
  const seller = worker;
  const hw = governorOf(g.engine, g.state, 'loc_hw').org;
  const buyer = residents.find((r) => r !== seller && r !== kin && townOf(g, r) === hw && householdOf(g.engine, g.state, r).house !== householdOf(g.engine, g.state, seller).house
    && accountsOf(g.engine, g.state, r).some((a) => a.resource.startsWith('res_coin') && a.balance > 1));
  assert.ok(buyer !== undefined, '前提：有一个别家、带钱的买主');
  walk(g, seller, FIELD);
  const sellerSaw = recall(g.engine, g.state, seller, FIELD, ASPECT.stock, now(g));
  assert.equal(recall(g.engine, g.state, buyer, FIELD, ASPECT.stock, now(g)), null, '前提：买主没见过这块田');
  const market = String(marketOf(g.engine, g.state, seller));
  // 两人同时站在市集上（move 原语即刻落位，免得一人走路时另一人自己拿主意走开）。
  for (const x of [seller, buyer]) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: x, to: market }] }).ok, true);
  // 卖方随身的一批燕麦（账本正式入口 src_genesis 入账）。
  const goods = { resource: 'res_oats', account: tx(g, (t) => {
    const account = openAccount(g.engine, g.state, seller, { kind: 'res_oats' }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_oats', qty: 10 }, { account, delta: 10 }], reason: 'verb_grant' }, t);
    return account;
  }) };
  const coin = accountsOf(g.engine, g.state, buyer).find((a) => a.resource.startsWith('res_coin') && a.balance > 1);
  const offer = tx(g, (t) => {
    const wantTo = openAccount(g.engine, g.state, seller, { kind: coin.resource }, 'purpose_general', t);
    return postOffer(g.engine, g.state, { from: goods.account, qty: 1, wantTo, wantQty: 1, expiresAtMinute: now(g) + 1000 }, t);
  });
  const before = priceBeliefs(g.engine, g.state, buyer, goods.resource, coin.resource, now(g));
  assert.deepEqual(before.asks.map((x) => x.offer), [offer.id], '买主眼前看得见这张卖单');
  assert.deepEqual(before.trades, [], '还没成交');
  assert.deepEqual(priceBeliefs(g.engine, g.state, seller, goods.resource, coin.resource, now(g)).asks, [], '自己挂的卖单不进自己的比价');
  const record = tx(g, (t) => acceptOffer(g.engine, g.state, { offer: offer.id, from: coin.account }, t));
  const facts = priceBeliefs(g.engine, g.state, buyer, goods.resource, coin.resource, now(g));
  assert.deepEqual(facts.asks, [], '成交了的卖单不再列');
  assert.deepEqual(facts.trades.map((x) => ({ seq: x.seq, side: x.side, qty: x.qty, price: x.price })), [{ seq: record.seq, side: 'bought', qty: 1n, price: 1n }], '亲历的成交，只给事实');
  assert.deepEqual(priceBeliefs(g.engine, g.state, seller, goods.resource, coin.resource, now(g)).trades.map((x) => x.side), ['sold']);
  const told = recall(g.engine, g.state, buyer, FIELD, ASPECT.stock, now(g));
  assert.equal(told?.via, VIA.told, '成交时当面说了见闻');
  assert.equal(told?.from, seller);
  assert.deepEqual(told?.v, sellerSaw?.v);
  assert.throws(() => priceBeliefs(g.engine, g.state, buyer, coin.resource, coin.resource, now(g)), (e) => Object(e).code === 'E-EFF-PARAM');
});

test('玩家视图只给知道的：开局知道出身聚落的公共地标与大路，别处的地点与挂单不列；走到挂单处才看得见', async () => {
  const { g, who, residents } = await openWorld(root('view-'));
  const town = governorOf(g.engine, g.state, String(placeOf(g.engine, g.state, who))).org;
  const visible = new Set(g.menu(who).visible);
  const known = knownPlaces(g.engine, g.state, who, now(g));
  for (const p of known) assert.ok(visible.has(p), `知道的 ${p} 在可见集里`);
  const chain = g.menu(who).here?.chain ?? [];
  const far = g.engine.bake.placeTree.byLevel.filter((p) => !known.includes(p) && !chain.includes(p) && governorOf(g.engine, g.state, p)?.org !== town);
  assert.ok(far.length > 0 && far.every((p) => !visible.has(p)), '没去过也没听说的外地地点不在可见集里');
  const market = String(marketOf(g.engine, g.state, who));
  assert.ok(known.includes(market), '本聚落的市集是公共地标，开局就知道');
  const seller = residents.find((r) => townOf(g, r) === town && accountsOf(g.engine, g.state, r).some((a) => a.balance > 0 && a.resource.startsWith('res_coin')));
  assert.ok(seller !== undefined);
  walk(g, seller, market);
  const coin = accountsOf(g.engine, g.state, seller).find((a) => a.balance > 0 && a.resource.startsWith('res_coin'));
  tx(g, (t) => postOffer(g.engine, g.state, { from: coin.account, qty: 1, wantTo: openAccount(g.engine, g.state, seller, { kind: 'res_oats' }, 'purpose_general', t), wantQty: 1, expiresAtMinute: now(g) + 10000 }, t));
  if (placeOf(g.engine, g.state, who) !== market) {
    assert.deepEqual(offersInView(g.engine, g.state, who), [], '人不在市集：别人挂的单看不见');
    walk(g, who, market);
  }
  assert.ok(Number(offersInView(g.engine, g.state, who)?.length) > 0, '走到市集才看得见');
});

test('存档：知情库完整进存档、读档复演逐字节一致', async () => {
  const saveRoot = root('save-');
  const { g, residents } = await openWorld(saveRoot);
  const { worker } = villagers(g, residents);
  walk(g, worker, FIELD);
  assert.equal(g.advance(DAY).ok, true);
  assert.ok(Object.keys(g.state.knowing ?? {}).length > 0, '前提：有人知道了些什么');
  const saved = saveSlot(g, 0);
  const loaded = replay_apply(loadSlot(saved, { saveRoot }));
  assert.equal(loaded.saveDigest, saved.saveDigest);
  assert.deepEqual(loaded.state.knowing, g.state.knowing);
});

test('G-08 孪生世界：远处的田被人收光，村民在到场之前的每一步与没被收的那一局逐条相同，到了才分叉', async () => {
  const worlds = [];
  for (const tag of ['g08a-', 'g08b-']) {
    const { g, residents } = await openWorld(root(tag));
    const { worker } = villagers(g, residents);
    ripen(g);
    walk(g, worker, FIELD);
    walk(g, worker, homeOf(g, worker));
    worlds.push({ g, worker, residents });
  }
  const [a, b] = worlds;
  assert.equal(a.worker, b.worker, '同一开局：同一个村民');
  // 只在 b 局：田里的熟粮经账本唯一取用入口被另一户收走（世界真的变了，村民没看见、也没人告诉他）。
  // 用账本受控取用入口 postStockTake 在同一分钟一次收光，不让收割的人走路去收：a、b 两局的时钟与受试村民的生理保持完全同步，两局只差田里有没有粮（李白 12-08 第 1 轮裁定一.4）。
  const reaper = String(b.residents.find((r) => r !== b.worker && townOf(b.g, r) === townOf(b.g, b.worker) && !householdOf(b.g.engine, b.g.state, b.worker).members.includes(r)));
  tx(b.g, (t) => postStockTake(b.g.engine, b.g.state, { ...OATS, qty: stockTakeAvailable(b.g.engine, b.g.state, OATS), holder: reaper, reason: 'verb_take' }, t));
  assert.equal(stockTakeAvailable(b.g.engine, b.g.state, OATS), 0, '前提：b 局的田已收光');
  assert.ok(stockTakeAvailable(a.g.engine, a.g.state, OATS) > 0, '前提：a 局的田还熟着');
  // 两局里村民各照自己的打算一步步走（与玩家同一入口），记下每一步，直到走到田里。
  const orders = { res_oats: '20000' };
  /** @param {{g: any, worker: string}} w */
  const run = (w) => {
    const steps = [];
    for (let i = 0; i < 20; i += 1) {
      const step = supplyStep(w.g.engine, w.g.state, w.worker, orders);
      steps.push(step);
      if (step === null || placeOf(w.g.engine, w.g.state, w.worker) === FIELD) break;
      if (step[0].op === 'walk') walk(w.g, w.worker, step[0].place);
      else assert.equal(w.g.submitProposal({ effects: step }).ok, true);
    }
    return steps;
  };
  const sa = run(a);
  const sb = run(b);
  const arrived = sa.findIndex((s) => s !== null && s[0].op !== 'walk');
  assert.ok(arrived > 0, `a 局村民走到田里后才开始取（${JSON.stringify(sa)}）`);
  assert.deepEqual(sb.slice(0, arrived), sa.slice(0, arrived), '到场之前：两局的每一步逐条相同（b 局村民不知道田被收光了）');
  assert.equal(sb[arrived], null, '到了才发现：b 局田里没粮，不取');
  assert.equal(believedEmpty(b.g.engine, b.g.state, b.worker, FIELD, 'mat_oat', now(b.g)), true, '看见了就改记');
});

test('紧凑编码无损：事实时刻等于得知时刻、没重温、不是转述的，存档里不另存 at、n、from，读出还原成完整的一条', async () => {
  const { g, residents } = await openWorld(root('pack-'));
  const who = residents[0];
  const t = now(g);
  tx(g, (x) => witness(g.engine, g.state, who, FIELD, ASPECT.stock, { probe: '7' }, t, VIA.saw, false, x));
  const raw = g.state.knowing[who][FIELD].stock;
  assert.deepEqual(Object.keys(raw).sort(), ['got', 'v', 'via'], '存档里只有内容、得知时刻与来路');
  assert.deepEqual({ ...recall(g.engine, g.state, who, FIELD, ASPECT.stock, t) }, { v: { probe: '7' }, at: t, got: t, via: VIA.saw, n: 0 });
  tx(g, (x) => witness(g.engine, g.state, who, FIELD, ASPECT.stock, { probe: '7' }, t + 5, VIA.saw, true, x));
  assert.deepEqual({ ...recall(g.engine, g.state, who, FIELD, ASPECT.stock, t + 5) }, { v: { probe: '7' }, at: t + 5, got: t + 5, via: VIA.saw, n: 1 }, '重温一次：n 存下、读出为 1');
});

test('离家碰面：家人近况里空着的单子、扑空、缺件不写；同一刻再碰一次内容没变即不重写；家里人此刻的近况与记下的一致', async () => {
  const { g, residents } = await openWorld(root('meet-'));
  const { worker, kin } = villagers(g, residents);
  walk(g, worker, homeOf(g, worker));
  walk(g, kin, homeOf(g, kin));
  const at = now(g);
  tx(g, (t) => meetAtHome(g.engine, g.state, worker, at, true, t));
  const raw = g.state.knowing[worker][kin].self;
  assert.equal(raw.from, kin);
  for (const k of ['give', 'want', 'stall', 'wants']) if (Object.keys(selfReport(g.engine, g.state, kin, at)[k] ?? {}).length === 0) assert.equal(Object.hasOwn(raw.v, k), false, `空的 ${k} 不写`);
  assert.deepEqual(raw.v, selfReport(g.engine, g.state, kin, at), '记下的就是家里人此刻说的');
  const before = JSON.stringify(g.state.knowing);
  const record = g.state.knowing[worker][kin];
  tx(g, (t) => meetAtHome(g.engine, g.state, worker, at, true, t));
  assert.equal(JSON.stringify(g.state.knowing), before, '内容没变');
  assert.equal(g.state.knowing[worker][kin], record, '内容没变：这条记录没被重写（仍是同一份）');
});

test('家户视图缓存不过时：家里放着的东西变了，在家的人立刻看见；不在家的人仍是离家前看见的', async () => {
  const { g, residents } = await openWorld(root('view-cache-'));
  const { worker, kin } = villagers(g, residents);
  walk(g, worker, homeOf(g, worker));
  walk(g, kin, homeOf(g, kin));
  const house = String(householdOf(g.engine, g.state, worker).house);
  const salt = () => Number(householdView(g.engine, g.state, worker, now(g)).goods?.res_salt ?? 0);
  const had = salt();
  // 家户多出来的盐放在家里（家户的货都带落点；眼前看得见的才算数，收口三）：落点取在家的这位成员脚下的那一格。
  const atHome = dim(g.engine, g.state, 'person', kin, 'pos').value;
  const stockHome = (/** @type {number} */ qty, /** @type {unknown} */ t) => {
    const account = openAccount(g.engine, g.state, house, { kind: 'res_salt' }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_salt', qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
    post(g.engine, g.state, { legs: [{ account, delta: -qty }, { account, delta: qty, lot: { splitFrom: account.slice(account.lastIndexOf('/') + 1), spot: atHome } }], reason: 'verb_stow' }, t);
  };
  tx(g, (t) => stockHome(7, t));
  assert.equal(salt(), had + 7, '在家：家里多了 7 件盐，视图立刻看见（缓存随家户账户作废）');
  // 离家前碰面记下家里，出门后家里又变了：离家的人不知道。
  tx(g, (t) => meetAtHome(g.engine, g.state, worker, now(g), true, t));
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: worker, to: FIELD }] }).ok, true);
  tx(g, (t) => stockHome(5, t));
  assert.equal(salt(), had + 7, '不在家：仍是离家前看见的（G-08）');
});

test('传闻按事发时刻遗忘：一条见闻在人与人之间反复转述，过了事发时刻 + stabilityMinutes 必然被忘，不能靠转述续命', async () => {
  const { g, residents } = await openWorld(root('rumor-'));
  const [x, y, z] = residents;
  const S0 = KNOW.stabilityMinutes;
  const t0 = now(g);
  const talk = new Set([ASPECT.stock]);
  tx(g, (t) => witness(g.engine, g.state, x, FIELD, ASPECT.stock, { probe: '1' }, t0, VIA.saw, false, t));
  // 快到期时 x 告诉 y，y 又告诉 z、z 再告诉 y：每次听到都是“刚听说”，但事情本身发生在 t0。
  tx(g, (t) => tell(g.engine, g.state, x, y, t0 + S0 - 20, talk, t));
  tx(g, (t) => tell(g.engine, g.state, y, z, t0 + S0 - 10, talk, t));
  const heard = recall(g.engine, g.state, z, FIELD, ASPECT.stock, t0 + S0 - 10);
  assert.equal(heard?.via, VIA.told);
  assert.equal(heard?.at, t0, '转述带着原来的事发时刻');
  assert.equal(recall(g.engine, g.state, y, FIELD, ASPECT.stock, t0 + S0 + 1), null, '过了事发时刻 + S0：y 忘了（不按听说的时刻续命）');
  assert.equal(recall(g.engine, g.state, z, FIELD, ASPECT.stock, t0 + S0 + 1), null, 'z 也忘了');
  // 过期之后再转：不记、不转。
  const before = JSON.stringify(g.state.knowing?.[residents[3]] ?? null);
  tx(g, (t) => tell(g.engine, g.state, z, residents[3], t0 + S0 + 1, talk, t));
  assert.equal(JSON.stringify(g.state.knowing?.[residents[3]] ?? null), before, '旧事不再转出去');
  // 说话人自己看得牢（亲见、重温过两次，稳定度 S0 × reinforce²）还记得，可事情已过一个稳定度：听的人随即就忘，不记。
  const w = residents[4];
  tx(g, (t) => learn(g.engine, g.state, x, 'loc_hw', ASPECT.stock, { v: { probe: '2' }, at: t0, got: t0, via: VIA.saw, n: 2 }, t));
  assert.notEqual(recall(g.engine, g.state, x, 'loc_hw', ASPECT.stock, t0 + S0 + 1), null, '前提：说话人还记得');
  tx(g, (t) => tell(g.engine, g.state, x, w, t0 + S0 + 1, talk, t));
  assert.equal(g.state.knowing?.[w]?.loc_hw, undefined, '事发已过一个稳定度的旧事：听的人不记');
});

test('空市集：原来就记着“没人挂单”的地方，再到场不刷新、不重温；“没人挂单了”只更正以为那里还有挂单的人，不向没听说过的人广播', async () => {
  const { g, residents } = await openWorld(root('quiet-'));
  const [s, stale, stranger] = residents;
  const spot = String(placeOf(g.engine, g.state, s));
  const quiet = { bids: {}, asks: {} };
  const t0 = now(g);
  assert.equal((g.state.tradeOffers?.offers ?? []).some((o) => o.status === 'open' && o.place === spot), false, '前提：这处此刻没人挂单');
  tx(g, (t) => witness(g.engine, g.state, s, spot, ASPECT.market, quiet, t0, VIA.saw, false, t));
  // 货的知情也挂在这一处（goods.<持有人> 面，李白 12-11 收口三裁定 b）：到场重温自家存货会换掉这条地点记录的外壳，所以逐面核——除自家存货那一面外，各面（含 market）都仍是原来那一份。
  const record = { ...g.state.knowing[s][spot] };
  const kept = Object.keys(record).filter((aspect) => !aspect.startsWith(`${ASPECT.goods}.`));
  assert.ok(kept.includes(ASPECT.market), '前提：这处记着 market 面');
  tx(g, (t) => observe(g.engine, g.state, s, t0 + 30, true, t));
  for (const aspect of kept) assert.equal(g.state.knowing[s][spot][aspect], record[aspect], `原来就记着没人挂单：到场不刷新 at、不叠 n（${aspect} 面仍是同一份）`);
  // stale 以为这处有人求购（旧消息），stranger 从没听说这处有买卖。
  tx(g, (t) => witness(g.engine, g.state, stale, spot, ASPECT.market, { bids: { res_oats: '1' }, asks: {} }, t0 - 10, VIA.saw, false, t));
  tx(g, (t) => {
    tell(g.engine, g.state, s, stale, t0 + 40, TALK.trade, t);
    tell(g.engine, g.state, s, stranger, t0 + 40, TALK.trade, t);
  });
  assert.deepEqual(recall(g.engine, g.state, stale, spot, ASPECT.market, t0 + 40)?.v, quiet, '更正了以为这处还有挂单的人');
  assert.equal(recall(g.engine, g.state, stranger, spot, ASPECT.market, t0 + 40), null, '没听说过的路人不被告知“这里没人卖货”');
});

test('记得哪儿能白取就不花钱买：家里人口渴、家里没水，家长记得井没枯，站在井边也不挂买水单；记得的出水处都枯了才挂（自己与替家人同一处筛）', async () => {
  const { g, residents } = await openWorld(root('free-water-'));
  const coins = (id) => accountsOf(g.engine, g.state, id).filter((a) => a.resource.startsWith('res_coin')).reduce((n, a) => n + a.balance, 0);
  const sink = (holder, pred) => sinkOf(g, holder, pred);
  const body = (who, thirst) => bodyAt(g, who, thirst);
  const payer = residents.find((r) => householdOf(g.engine, g.state, r).house !== null && coins(r) > 0 && townOf(g, r) === 'org_town_bs'
    && householdOf(g.engine, g.state, r).members.some((m) => m !== r && residents.includes(m) && homeOf(g, m) === homeOf(g, r)));
  assert.ok(payer !== undefined, '前提：白石镇有钱、家里还有别的居民的人');
  const kin = String(householdOf(g.engine, g.state, payer).members.find((m) => m !== payer && residents.includes(m) && homeOf(g, m) === homeOf(g, payer)));
  const house = String(householdOf(g.engine, g.state, payer).house);
  const home = homeOf(g, payer);
  // 家里人没钱、口渴；全户（家里放着的、各人随身的）一滴水都没有；家长自己不渴。
  sink(kin, (a) => a.resource.startsWith('res_coin'));
  for (const h of [house, ...householdOf(g.engine, g.state, payer).members]) sink(h, (a) => a.resource === 'res_water');
  for (const m of householdOf(g.engine, g.state, payer).members) body(m, 0);
  body(kin, 0.8);
  for (const x of [payer, kin]) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: x, to: home }] }).ok, true);
  tx(g, (t) => meetAtHome(g.engine, g.state, payer, now(g), true, t));
  const waterBids = () => (g.state.tradeOffers?.offers ?? []).filter((o) => o.maker === payer && o.status === 'open' && o.want.resource === 'res_water');
  // 家长到了井边：记得这口井没枯（站在井边照现看），不为家里人掏钱买水。
  const well = 'bld_well_bs';
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: payer, to: well }] }).ok, true);
  assert.equal(believedEmpty(g.engine, g.state, payer, well, Object(drawnAt(g.engine, g.state, well)[0]).stock, now(g)), false, '前提：井没枯');
  decide(g.engine, g.state, payer, now(g));
  assert.deepEqual(waterBids(), [], '记得哪儿能白取水，不挂买水单');
  // 记得的出水处都枯了（亲眼看过是 0 件），走到市集：替口渴的家里人挂买水单。
  tx(g, (t) => {
    for (const p of commonKnowledge(g.engine, g.state, payer)) {
      const draws = drawnAt(g.engine, g.state, p).filter((d) => d.product === 'res_water');
      if (draws.length > 0) witness(g.engine, g.state, payer, p, ASPECT.stock, Object.fromEntries(draws.map((d) => [d.stock, '0'])), now(g), VIA.saw, false, t);
    }
  });
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: payer, to: String(marketOf(g.engine, g.state, payer)) }] }).ok, true);
  decide(g.engine, g.state, payer, now(g));
  assert.equal(waterBids().length, 1, '记得的白取处都枯了：替家里人挂一张买水单');
});

test('应单与不买同一白取判据：家里断了水、记得本聚落的井没枯，多给水也不拿口粮换；记得的出水处都枯了才换（worthTaking 与 withoutFree 同用 trade-mind.mjs#freeFor）', async () => {
  const { g, residents } = await openWorld(root('free-pay-'));
  const seller = residents.find((r) => townOf(g, r) === 'org_town_bs' && householdOf(g.engine, g.state, r).house !== null);
  assert.ok(seller !== undefined, '前提：白石镇有家户的人');
  const { house, members } = householdOf(g.engine, g.state, seller);
  const buyer = residents.find((r) => r !== seller && !members.includes(r));
  // 全户都在家（家人近况当面看得见）、全户一滴水都没有、谁都不饿不渴；卖方手上有口粮。
  for (const m of members) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: m, to: homeOf(g, seller) }] }).ok, true);
  for (const h of [String(house), ...members]) sinkOf(g, h, (a) => a.resource === 'res_water');
  for (const m of members) bodyAt(g, m, 0);
  tx(g, (t) => {
    const account = openAccount(g.engine, g.state, seller, { kind: 'res_oats' }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_oats', qty: 200000 }, { account, delta: 200000 }], reason: 'verb_grant' }, t);
  });
  const wet = /** @type {never} */ ({ maker: buyer, give: { resource: 'res_water', qty: 10000n }, want: { resource: 'res_oats', qty: 1n } });
  const sell = () => maySell(g.engine, g.state, seller, wet, new Map([['res_oats', -1n]]), needCourses(g.engine, g.state, seller, now(g)), now(g));
  const wells = knownPlaces(g.engine, g.state, seller, now(g)).filter((p) => believedDraws(g.engine, g.state, seller, p, now(g)).some((d) => d.product === 'res_water'));
  assert.ok(wells.length > 0, '前提：记得本聚落有没枯的出水处');
  assert.equal(sell(), false, '记得哪儿能白打水：多给水也不拿口粮换');
  // 记得的出水处都枯了（亲眼看过是 0 件）：同一张单子就值得换了。
  tx(g, (t) => {
    for (const p of wells) witness(g.engine, g.state, seller, p, ASPECT.stock, Object.fromEntries(drawnAt(g.engine, g.state, p).filter((d) => d.product === 'res_water').map((d) => [d.stock, '0'])), now(g), VIA.saw, false, t);
  });
  assert.equal(sell(), true, '记得的出水处都枯了：拿口粮换水');
});

test('白取判据的缓存不读脏：站在出水处，同一分钟里这口出水处当场被取空，立刻不再当水能白取（trade-mind.mjs#freeFor 登记站着那处的存量，李白 12-09 裁定）', async () => {
  const { g, residents } = await openWorld(root('free-drain-'));
  const seller = residents.find((r) => townOf(g, r) === 'org_town_bs' && householdOf(g.engine, g.state, r).house !== null);
  assert.ok(seller !== undefined, '前提：白石镇有家户的人');
  const { house, members } = householdOf(g.engine, g.state, seller);
  const buyer = String(residents.find((r) => r !== seller && !members.includes(r)));
  // 全户在家、一滴水都没有、谁都不饿不渴；离家前互相说了近况（卖方记着家里人此刻也没水）；卖方手上有口粮。
  for (const m of members) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: m, to: homeOf(g, seller) }] }).ok, true);
  for (const h of [String(house), ...members]) sinkOf(g, h, (a) => a.resource === 'res_water');
  for (const m of members) bodyAt(g, m, 0);
  tx(g, (t) => {
    const account = openAccount(g.engine, g.state, seller, { kind: 'res_oats' }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_oats', qty: 200000 }, { account, delta: 200000 }], reason: 'verb_grant' }, t);
  });
  tx(g, (t) => meetAtHome(g.engine, g.state, seller, now(g), true, t));
  const water = (p) => drawnAt(g.engine, g.state, p).filter((d) => d.product === 'res_water');
  const wells = knownPlaces(g.engine, g.state, seller, now(g)).filter((p) => water(p).length > 0);
  assert.ok(wells.length > 0, '前提：记得本聚落有出水处');
  const [well, ...others] = wells;
  // 别处的出水处都记得是枯的（亲眼看过是 0 件）；卖方站到剩下这一处旁边。
  tx(g, (t) => {
    for (const p of others) witness(g.engine, g.state, seller, p, ASPECT.stock, Object.fromEntries(water(p).map((d) => [d.stock, '0'])), now(g), VIA.saw, false, t);
  });
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: seller, to: well }] }).ok, true);
  const wet = /** @type {never} */ ({ maker: buyer, give: { resource: 'res_water', qty: 10000n }, want: { resource: 'res_oats', qty: 1n } });
  const sell = () => maySell(g.engine, g.state, seller, wet, new Map([['res_oats', -1n]]), needCourses(g.engine, g.state, seller, now(g)), now(g));
  const t0 = now(g);
  assert.equal(sell(), false, '站在没枯的出水处旁：水能白打，不拿口粮换');
  // 同一分钟里，这口出水处的水经账本唯一取用入口被别人取光（件数可能超出安全整数，直接用账本的 bigint 入口）。
  const unit = String(dim(g.engine, g.state, g.engine.bake.placeTree.kind, well, 'accessStock').value);
  tx(g, (t) => {
    for (const d of water(well)) {
      const pair = takePairOfMaterial(g.engine, d.stock);
      const take = { unit, stockResource: String(pair?.stockResource), product: String(pair?.product) };
      const left = ledgerAvailable(g.engine, g.state, take);
      if (left > 0n) ledgerTake(g.engine, g.state, { ...take, qty: left, holder: buyer, reason: 'verb_take' }, t);
    }
  });
  assert.equal(now(g), t0, '前提：还是同一分钟');
  assert.equal(sell(), true, '眼看着取空了：同一分钟里立刻不再当水能白取，拿口粮换水');
});
