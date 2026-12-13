// 12-10 盲审眼前真故障：跨聚落知情、低余量喝水、步行到期结算、天气缓存。真实开局、真实写者，不 mock、不改世界数据。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction, settleActivity, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { init } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim, dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf, isSettlementOrg, placesOf, ORG_KIND } from '../../server-plugin/rules/polity/govern.mjs';
import { adjacentByRoad } from '../../server-plugin/rules/travel/routes.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { drawnAt } from '../../server-plugin/rules/place/resource-field.mjs';
import { postOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { openAccount, post, postStockTake as takeStock } from '../../server-plugin/rules/economy/ledger.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { ingestStockFor, pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { addStatus, removeStatus, setSeverity } from '../../server-plugin/rules/status/status.mjs';
import { weatherAt } from '../../server-plugin/rules/time_env/weather.mjs';
import { openWorld, townOf } from '../support/alive1-world.mjs';
import { express } from '../support/express.mjs';
import { postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = async (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return openWorld(r); };

const tx = (g, f) => { let out; const r = runTransaction(g.engine, g.state, (t) => { out = f(t); }); assert.equal(r.ok, true, JSON.stringify(r.code)); return out; };
const seatOf = (g, org) => String(dim(g.engine, g.state, ORG_KIND, org, 'seat').value);
const destinations = (g) => g.menu(null).affordances.find((a) => a.act === 'act_walk')?.slots.place ?? [];
const walk = (g, who, place) => {
  const r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place }] });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(placeOf(g.engine, g.state, who), place);
};

test('走到邻镇驻地：菜单立刻列出邻镇的公共地标与二跳邻镇驻地，并能继续走过去；没到之前不列', async () => {
  const root = testTempRoot('blind-1210-neighbor-');
  ROOTS.push(root);
  const g = await init(express.Router(), { saveRoot: root });
  const { engine, state } = g;
  // 落脚在“邻镇那头还接着别的聚落”的村里（只按路网与统治边挑，不写地名）。
  const settled = (p) => { const org = governorOf(engine, state, p)?.org; return org !== undefined && isSettlementOrg(engine, state, org) ? org : null; };
  const onward = (org) => adjacentByRoad(engine, seatOf(g, org)).filter((seat) => {
    const town = settled(seat);
    return town !== null && town !== org && seatOf(g, town) === seat && adjacentByRoad(engine, seat).some((x) => { const o = settled(x); return o !== null && o !== org && o !== town && seatOf(g, o) === x; });
  });
  const choose = g.menu(null).affordances.find((a) => a.act === 'act_choose_origin');
  // 落脚处须与所选来历地点同属一个聚落，两个槽一起挑。
  const picked = choose.slots.lodge.some((p, i) => settled(p) !== null && onward(settled(p)).length > 0
    && choose.slots.place.some((_, j) => g.act({ act: choose.act, slots: { species: 0, origin: 0, place: j, lodge: i } }).ok));
  assert.ok(picked, '前提：有一个这样的落脚处被接受');
  const who = g.menu(null).self.subject;
  const home = settled(String(placeOf(engine, state, who)));
  const placed = Object.values(state.knowing ?? {}).flatMap((subjects) => Object.values(subjects)).filter((facts) => facts.place !== undefined);
  assert.equal(placed.length, 0, '开局落位不是到访：住户与化身都不为本聚落另记地点');
  const landmark = (p) => engine.bake.footprints.cellsOf(p).length > 0 && (drawnAt(engine, state, p).length > 0 || dimOrNull(engine, state, engine.bake.placeTree.kind, p, 'intendedType') !== null);
  const seat = onward(home)[0];
  const town = settled(seat);
  const post = postOf(engine, state, town);
  assert.ok(post !== null && post !== seat, '前提：邻镇另有一处集市');
  const beyond = adjacentByRoad(engine, seat).filter((x) => { const o = settled(x); return o !== null && o !== home && o !== town && seatOf(g, o) === x; });
  const inside = placesOf(engine, state, town).filter((p) => p !== seat && landmark(p));
  const before = destinations(g);
  assert.ok(before.includes(seat), '开局知道大路方向：邻镇驻地可去');
  for (const p of [post, ...inside, ...beyond]) assert.ok(!before.includes(p), `没走到之前不知道 ${p}`);
  const start = String(placeOf(engine, state, who));
  walk(g, who, seat);
  const there = destinations(g);
  assert.ok(there.includes(post), `到了就看得见邻镇集市：${there}`);
  const wells = inside.filter((p) => drawnAt(engine, state, p).length > 0);
  for (const p of wells) assert.ok(there.includes(p), `到了就看得见邻镇的取用点 ${p}：${there}`);
  for (const p of beyond) assert.ok(there.includes(p), `到了就看得见二跳大路 ${p}：${there}`);
  walk(g, who, start);
  const back = destinations(g);
  for (const p of [seat, post]) assert.ok(back.includes(p), `走回家后仍认得邻镇驻地与集市 ${p}：${back}`);
  walk(g, who, seat);
  walk(g, who, beyond[0]);
});

test('水源余量不到一口：就地喝的默认量是剩下的那几件，喝得成', async () => {
  const { g, who, residents } = await open('blind-1210-sip-');
  const { engine, state } = g;
  const town = governorOf(engine, state, String(placeOf(engine, state, who))).org;
  const well = placesOf(engine, state, town).find((p) => dimOrNull(engine, state, engine.bake.placeTree.kind, p, 'accessStock') !== null && drawnAt(engine, state, p).some((d) => d.product === 'res_water'));
  assert.ok(well !== undefined, '前提：本聚落有取水设施');
  const d = drawnAt(engine, state, well).find((x) => x.product === 'res_water');
  walk(g, who, well);
  tx(g, (t) => {
    if (g.state.statuses?.[who]?.status_thirsty === undefined) addStatus(engine, g.state, who, 'status_thirsty', 'status_thirsty', t, clockMinute(engine, g.state));
    setSeverity(engine, g.state, who, 'status_thirsty', 50000000n, t);
  });
  const water = { unit: String(dim(engine, state, engine.bake.placeTree.kind, well, 'accessStock').value), stockResource: 'res_mat_water', product: 'res_water' };
  const left = 3;
  const other = residents.find((r) => townOf(g, r) === town);
  tx(g, (t) => postStockTake(engine, g.state, { ...water, qty: stockTakeAvailable(engine, g.state, water) - left, holder: other, reason: 'verb_take' }, t));
  const course = needCourses(engine, g.state, who, clockMinute(engine, g.state)).find((c) => pieceRelief(engine, g.state, who, 'item_water', c) > 0n);
  assert.ok(course !== undefined && course.takes / pieceRelief(engine, g.state, who, 'item_water', course) > BigInt(left), '前提：渴得一口喝得下的比剩下的多');
  const sip = ingestStockFor(engine, g.state, who, well, d, course);
  assert.equal(sip?.effect.qty, left);
  const entry = g.menu(null).affordances.find((a) => a.act === 'act_ingest_stock');
  assert.equal(entry.suggest.qty.values[entry.slots.point.indexOf(well)][entry.slots.stock.indexOf(d.stock)], left, '菜单默认量也是剩下的量');
  const r = g.submitProposal({ effects: [sip.effect] });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(stockTakeAvailable(engine, g.state, water), 0);
  // 喝光以后：不再给默认量，硬要再喝一件也按“水不够”拒，什么都不记。
  assert.equal(ingestStockFor(engine, g.state, who, well, d, course), null);
  const dry = g.menu(null).affordances.find((a) => a.act === 'act_ingest_stock');
  assert.equal(dry?.suggest?.qty.values[dry.slots.point.indexOf(well)]?.[dry.slots.stock.indexOf(d.stock)] ?? null, null, '界面不再给喝多少');
  const more = g.submitProposal({ effects: [{ ...sip.effect, qty: 1 }] });
  assert.equal(more.ok, false);
  assert.equal(more.facts?.reason, 'why_source_short');
});

test('步行启程后负重变得超限：走完的路照常到期落位，不退回原点；超限时启程仍被拒', async () => {
  const { g, who } = await open('blind-1210-walk-');
  const { engine } = g;
  const from = placeOf(engine, g.state, who);
  const place = destinations(g)[0];
  assert.ok(place !== undefined && place !== from, '前提：有地方可走');
  const started = startActivity(engine, g.state, { effects: [{ op: 'walk', actor: who, place }] }, who);
  assert.equal(started.ok, true, JSON.stringify(started));
  assert.ok(started.minutes > 0);
  tx(g, (t) => {
    const account = openAccount(engine, g.state, who, { kind: 'res_oats' }, 'purpose_general', t);
    post(engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_oats', qty: 1000000 }, { account, delta: 1000000 }], reason: 'verb_grant' }, t);
  });
  assert.throws(() => walkMinutes(engine, g.state, who, place), (e) => Object(Object(e).fields).reason === 'why_overloaded', '前提：此刻这份负重已经走不动了');
  const settled = settleActivity(engine, g.state, who);
  assert.equal(settled.ok, true, JSON.stringify(settled));
  assert.equal(placeOf(engine, g.state, who), place);
  const again = startActivity(engine, g.state, { effects: [{ op: 'walk', actor: who, place: from }] }, who);
  assert.equal(again.ok, false, '启程准入照旧核负重');
});

// 走到半路失去清醒（李白 12-12 批改准；原用例没让时钟走就断言「留在原处」，把走了半路退回起点当成了正确预期）。
// 同聚落里挑最远的一处走过去（只按统治边与步行分钟挑，不写地名）；期望按规则手算：人落在起点到目的地之间、已经走到的地方——
// 不在起点那一格、不在任何屋子里、还没进目的地；从落点接着走剩下的分钟数不少于「原定 − 已走」（没有白送路），从落点走回出发处不多于已走的分钟数（没有多走）。
const farthestInTown = (g, who) => {
  const { engine, state } = g;
  const org = governorOf(engine, state, String(placeOf(engine, state, who)))?.org;
  const minutesTo = (p) => { try { return walkMinutes(engine, state, who, p); } catch { return 0; } };
  return destinations(g).filter((p) => governorOf(engine, state, p)?.org === org).map((place) => ({ place, planned: minutesTo(place) })).sort((a, b) => b.planned - a.planned)[0];
};
const cellOf = (g, who) => dim(g.engine, g.state, 'person', who, 'pos').value;
const sameCell = (a, b) => a.w === b.w && a.x === b.x && a.y === b.y && a.z === b.z;

test('走到半路失去清醒：按已走的进度落在路上，不回起点也不到终点；醒来从落点接着走', async () => {
  const { g, who } = await open('blind-1210-asleep-');
  const { engine } = g;
  const from = cellOf(g, who);
  const home = String(placeOf(engine, g.state, who));
  const far = farthestInTown(g, who);
  assert.ok(far !== undefined && far.planned >= 3, `前提：同聚落里有一处要走 3 分钟以上（最远 ${far?.planned}）`);
  const { place, planned } = far;
  const elapsed = Math.floor(planned / 2);
  assert.equal(startActivity(engine, g.state, { effects: [{ op: 'walk', actor: who, place }] }, who).ok, true);
  assert.equal(g.advance(elapsed).ok, true);
  assert.notEqual(g.state.activities?.[who], undefined, '前提：还在路上');
  const r = runTransaction(engine, g.state, (t) => addStatus(engine, g.state, who, 'status_asleep', 'status_asleep', t, clockMinute(engine, g.state)));
  assert.equal(r.ok, true, JSON.stringify(r.code));
  assert.deepEqual(r.ended, [{ actor: who, code: 'E-ACT-CAPACITY', facts: { cause: 'status_asleep', elapsed, planned } }], '打断与失去清醒同一笔事务，带原因、已过分钟与原定分钟');
  assert.equal(g.state.activities?.[who], undefined, '活动记录已清');
  const landed = cellOf(g, who);
  assert.equal(sameCell(landed, from), false, '不在起点那一格');
  assert.deepEqual(engine.bake.footprints.claimantsAt(landed), [], '落在露天，不在谁的屋子里');
  assert.notEqual(placeOf(engine, g.state, who), place, '没走到的不算到');
  // 醒来：从落点接着走，剩下的路与已走的对得上。
  tx(g, (t) => removeStatus(engine, g.state, who, 'status_asleep', t));
  const rest = walkMinutes(engine, g.state, who, place);
  assert.ok(rest >= planned - elapsed && rest <= planned, `剩 ${rest} 分钟，应在 [${planned - elapsed}, ${planned}]`);
  if (placeOf(engine, g.state, who) !== home) assert.ok(walkMinutes(engine, g.state, who, home) <= elapsed, `走回出发处要 ${walkMinutes(engine, g.state, who, home)} 分钟，不该多于已走的 ${elapsed} 分钟`);
  walk(g, who, place);
});

test('刚启程一步没走就失去清醒：人还在起点那一格，活动照样清掉', async () => {
  const { g, who } = await open('blind-1210-asleep0-');
  const { engine } = g;
  const from = cellOf(g, who);
  const place = destinations(g)[0];
  assert.ok(place !== undefined && place !== placeOf(engine, g.state, who), '前提：有地方可走');
  const started = startActivity(engine, g.state, { effects: [{ op: 'walk', actor: who, place }] }, who);
  assert.equal(started.ok, true, JSON.stringify(started));
  const r = runTransaction(engine, g.state, (t) => addStatus(engine, g.state, who, 'status_asleep', 'status_asleep', t, clockMinute(engine, g.state)));
  assert.equal(r.ok, true, JSON.stringify(r.code));
  assert.deepEqual(r.ended, [{ actor: who, code: 'E-ACT-CAPACITY', facts: { cause: 'status_asleep', elapsed: 0, planned: started.minutes } }]);
  assert.equal(g.state.activities?.[who], undefined);
  assert.equal(sameCell(cellOf(g, who), from), true, '一步没走，位置没动');
});

test('天气缓存：同一份状态同日读到同一份值；与无缓存重算逐字段一致；换种子、另一份状态都不串味', async () => {
  const { g } = await open('blind-1210-weather-');
  const { engine, state } = g;
  const cell = engine.bake.placeTree.byLevel.find((p) => dimOrNull(engine, state, engine.bake.placeTree.kind, p, 'weatherCommonality') !== null && weatherAt(engine, state, p, 0).known);
  assert.ok(cell !== undefined, '前提：有带天气数据的单元');
  // 独立副本上没有任何缓存格，读出来的就是重算值。
  const fresh = (day, edit) => { const copy = structuredClone(g.state); edit?.(copy); return weatherAt(engine, copy, cell, day); };
  const days = Array.from({ length: 60 }, (_, i) => i);
  const forward = days.map((d) => weatherAt(engine, state, cell, d));
  for (const d of [...days].reverse()) {
    assert.equal(weatherAt(engine, state, cell, d), forward[d], '第二次读的是缓存里那一份');
    assert.deepStrictEqual(forward[d], fresh(d), `第 ${d} 日缓存值与重算值一致`);
  }
  const other = (s) => { s.genesis.worldSeed = Number(s.genesis.worldSeed) + 1; };
  const reseeded = days.map((d) => fresh(d, other));
  assert.notDeepStrictEqual(reseeded, forward, '前提：换种子天气不同');
  assert.deepStrictEqual(days.map((d) => weatherAt(engine, state, cell, d)), forward, '另一份状态读过之后，本份不变');
  other(state);
  assert.deepStrictEqual(days.map((d) => weatherAt(engine, state, cell, d)), reseeded, '本份状态换了种子，不能读到旧种子的缓存');
});

test('散装固体分两次取：并在随身一户里，整单挂得出去', async () => {
  const { g, who } = await open('blind-1210-bulk-');
  const { engine } = g;
  const clay = { unit: 'loc_bs', stockResource: 'res_mat_potter_clay', product: 'res_clay', holder: who, reason: 'verb_take' };
  const first = tx(g, (t) => takeStock(engine, g.state, { ...clay, qty: 3 }, t));
  const second = tx(g, (t) => takeStock(engine, g.state, { ...clay, qty: 2 }, t));
  assert.equal(second.account, first.account);
  const shown = g.menu(who).self.carried.filter((x) => x.resource === 'res_clay');
  assert.deepEqual(shown.map((x) => x.balance), ['5'], '身上这一样只列一行');
  const offer = tx(g, (t) => postOffer(engine, g.state, { from: first.account, qty: 5, wantTo: openAccount(engine, g.state, who, { kind: 'res_oats' }, 'purpose_general', t), wantQty: 1, expiresAtMinute: clockMinute(engine, g.state) + 1000 }, t));
  assert.equal(offer.give.qty, 5n);
});
