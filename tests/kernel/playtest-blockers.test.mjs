// 12-04 盲审挡路硬故障清理（线 3，fix/playtest-blockers）：每条修复一组用例，改坏对应修复即红。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWaterBeds } from '../../server-plugin/rules/place/water-bed.mjs';

// ── 河床汇入格：两足迹零相接时按 x 排序剪枝求最近，结果与逐格暴力（表序最前的最小距离）一致，且大足迹不再 O(|D|·|X|)。
function bedsOf(xCells, dCells) {
  const list = (cells) => ({ xs: Int32Array.from(cells, (c) => c[0]), ys: Int32Array.from(cells, (c) => c[1]) });
  const cells = { X: xCells, D: dCells };
  // X 的 h₀ 都是 1（出口 1），D 的 h₀ 都是 100：D 的 bed 从汇入格起降到 1，之前仍是 100，据此读出汇入格下标。
  return createWaterBeds({ upstreamsOf: (id) => (id === 'D' ? ['X'] : []), orderedOf: (id) => list(cells[id]), cellsOf: (id) => list(cells[id]), h0At: (x, y) => (xCells.some((c) => c[0] === x && c[1] === y) ? 1n : 100n) });
}
function junctionByBed(xCells, dCells) {
  const wb = bedsOf(xCells, dCells);
  return dCells.findIndex(([x, y]) => wb.bedAt('D', x, y) === 1n);
}
function junctionBrute(xCells, dCells) {
  let best = -1; let bestD = Infinity;
  dCells.forEach(([dx, dy], i) => {
    const m = Math.min(...xCells.map(([x, y]) => Math.abs(x - dx) + Math.abs(y - dy)));
    if (m < bestD) { bestD = m; best = i; }
  });
  return best;
}

test('1 汇入格：足迹零相接时与逐格暴力结果一致（含平局取表序最前）', () => {
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 40; round += 1) {
    const used = new Set();
    const pick = (x0, w) => { for (;;) { const c = [x0 + rnd(w), rnd(30)]; const k = c.join('|'); if (!used.has(k)) { used.add(k); return c; } } };
    // X 在 x∈[0,20)，D 在 x∈[22,45)：两足迹间至少隔一列，必不四邻相接。
    const xCells = Array.from({ length: 1 + rnd(12) }, () => pick(0, 20));
    const dCells = Array.from({ length: 1 + rnd(12) }, () => pick(22, 23));
    assert.equal(junctionByBed(xCells, dCells), junctionBrute(xCells, dCells), `round ${round}`);
  }
});

test('1c 汇入格：前向、后向剪枝都不丢 |Δx| 恰比当前最小距离小 1 的候选（剪枝线放宽到 m-1、m-2 即错）', () => {
  // 两个 D 格（表序 0 在 x=0，表序 1 在 x=100，都在 y=0）。D0 到最近 X 的距离 6；D1 的最近距离应是 5，严格小于 D0，所以汇入格是表序 1。
  // 前向：X 在 D1 右侧，先遇到 (101,5)（距离 6），|Δx|=5 的 (105,0) 距离 5 须仍被扫到；后向同理（(99,5) 距离 6，(95,0) 距离 5）。
  const d = [[0, 0], [100, 0]];
  for (const x of [[[1, 5], [101, 5], [105, 0]], [[1, 5], [95, 0], [99, 5]]]) {
    assert.equal(junctionBrute(x, d), 1, '手算：D1 更近');
    assert.equal(junctionByBed(x, d), 1);
  }
});

test('1b 汇入格：大河量级足迹零相接不再卡死（旧算法 10⁹ 次以上比较）', () => {
  const n = 100000;
  const xCells = Array.from({ length: n }, (_, i) => [i * 2, 0]);
  const dCells = Array.from({ length: n }, (_, i) => [i * 2, 10]);
  const t0 = Date.now();
  const wb = createWaterBeds({ upstreamsOf: (id) => (id === 'D' ? ['X'] : []), orderedOf: (id) => ({ xs: Int32Array.from(id === 'X' ? xCells : dCells, (c) => c[0]), ys: Int32Array.from(id === 'X' ? xCells : dCells, (c) => c[1]) }), cellsOf: (id) => ({ xs: Int32Array.from(id === 'X' ? xCells : dCells, (c) => c[0]), ys: Int32Array.from(id === 'X' ? xCells : dCells, (c) => c[1]) }), h0At: (x, y) => (y === 0 ? 1n : 100n) });
  assert.equal(wb.bedAt('D', 0, 10), 1n);
  assert.ok(Date.now() - t0 < 3000, `耗时 ${Date.now() - t0} ms`);
});

// ── 以下用真实引擎、真实菜单与 g.act，不 mock。
import { after } from 'node:test';
import { init, readWorld } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { openAccount, post, lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { holdersOf, holdingsOf, openHolding, closeHolding } from '../../server-plugin/rules/social/holdings.mjs';
import { terminated } from '../../server-plugin/rules/body/action-capacity.mjs';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { controlledEntities, controlledByPlayer } from '../../server-plugin/rules/social/control.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { readPath, writePath, setEntityProp } from '../../server-plugin/kernel/storage.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { sleepMinutes } from '../../server-plugin/rules/status/sleep.mjs';
import { dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { weatherAt } from '../../server-plugin/rules/time_env/weather.mjs';
import { cellOf } from '../../server-plugin/rules/time_env/season.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { roadBetween } from '../../server-plugin/rules/travel/routes.mjs';
import { drawnAt, vesselOf, vesselHoldsDrawn } from '../../server-plugin/rules/place/resource-field.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const JAR = 'res_clay_pot';
const WATER = 'res_water';
const COIN = 'res_coin_civic';
const INSTANCE = 'lot_i_';
const refused = (r, code) => assert.deepEqual([r.ok, r.code], [false, code], JSON.stringify(r));

/** 选来历开局；originIdx 选出身。 */
async function boot(tag, originIdx = 0) {
  const r = testTempRoot(tag);
  ROOTS.push(r);
  const g = await init(express.Router(), { saveRoot: r });
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  for (let lodge = 0; lodge < a.slots.lodge.length; lodge += 1) {
    if (g.act({ act: a.act, slots: { species: 0, origin: originIdx, place: 0, lodge } }).ok) return { g, who: controlledEntities(g.engine, g.state)[0], lodge: a.slots.lodge[lodge] };
  }
  throw new Error('no lodge accepted');
}
/** 第一个出身里把东西装进随身包的开局（找不到即抛）。 */
async function bootWithBag() {
  const g0 = await init(express.Router(), { saveRoot: (() => { const r = testTempRoot('pb-probe-'); ROOTS.push(r); return r; })() });
  const n = g0.menu(null).affordances.find((x) => x.act === 'act_choose_origin').slots.origin.length;
  for (let o = 0; o < n; o += 1) {
    const x = await boot(`pb-bag-${o}-`, o);
    const inBag = accountsOf(x.g.engine, x.g.state, x.who).find((a) => a.key.startsWith(INSTANCE) && holdersOf(x.g.engine, x.g.state, a.key.slice(INSTANCE.length), 'hk_containing').length > 0);
    if (inBag !== undefined) return { ...x, inBag };
  }
  throw new Error('no origin packs things into a bag');
}
const grant = (g, who, resource, qty) => {
  let account = '';
  const r = runTransaction(g.engine, g.state, (tx) => {
    account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, tx);
  });
  assert.equal(r.ok, true, JSON.stringify(r));
  return account;
};

test('2 取出：随身包里的东西经菜单取出，装入边换成随身边；已在身上的不再列；包不在身上不能取', async () => {
  const { g, who, inBag } = await bootWithBag();
  const instance = inBag.key.slice(INSTANCE.length);
  const bag = holdersOf(g.engine, g.state, instance, 'hk_containing')[0].holder;
  const menu = () => g.menu(who).affordances.find((a) => a.act === 'act_stow_takeout');
  const idx = menu().slots.goods.findIndex((_, i) => menu().slots.goods[i] === inBag.resource);
  assert.ok(idx >= 0, '菜单列出装在包里的东西');
  const r = g.act({ act: 'act_stow_takeout', slots: { goods: idx } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const edges = holdersOf(g.engine, g.state, instance);
  assert.deepEqual(edges.map((e) => [e.holder, e.kind]), [[who, 'hk_carrying']]);
  assert.equal(holdersOf(g.engine, g.state, instance, 'hk_containing').length, 0);
  assert.ok(holdingsOf(g.engine, g.state, bag).every((e) => e.subject !== instance));
  // 取出后可以放下（以前包里的东西放不下）：直接提案再取一次被拒。
  refused(g.submitProposal({ effects: [{ op: 'stow', actor: who, account: inBag.account, qty: 1, direction: 'stowdir_takeout' }] }), 'E-ACT-PRECONDITION');
});

/** 第二个受控实体走到化身所在地（不与化身同户）。 */
function addPartner(x) {
  const SEAT = readWorld().tableDocs.control.rows.find((r) => r.key === 'seatKind').value;
  const here = zoneAt(x.g.engine, x.g.state, dim(x.g.engine, x.g.state, 'person', x.who, 'pos').value);
  const { template, props } = x.g.state.created[x.who];
  const made = x.g.submitProposal({ effects: [{ op: 'create', kind: 'person', template, facts: { birthplace: here, species: props.species } }, { op: 'holding.open', holdingKind: SEAT, holder: { produced: 0 }, subject: { produced: 0 } }] });
  assert.equal(made.ok, true, JSON.stringify(made));
  const second = controlledEntities(x.g.engine, x.g.state).find((e) => e !== x.who);
  assert.equal(x.g.submitProposal({ effects: [{ op: 'move', subject: second, to: here }] }).ok, true);
  return second;
}
const partner = (x, coins) => grant(x.g, addPartner(x), COIN, coins);

test('2b 包不在身上不能取：容器没人持有（离身）时，里面的东西不在取出的候选里，直接提案也被拒', async () => {
  const { g, who, inBag } = await bootWithBag();
  const instance = inBag.key.slice(INSTANCE.length);
  const bag = holdersOf(g.engine, g.state, instance, 'hk_containing')[0].holder;
  assert.ok(g.menu(who).affordances.find((a) => a.act === 'act_stow_takeout')?.slots.goods.includes(inBag.resource), '前提：包在身上时能取');
  // 包离身：关掉持有它的边（随身或穿戴）。
  assert.equal(runTransaction(g.engine, g.state, (tx) => { for (const e of holdersOf(g.engine, g.state, bag)) closeHolding(g.engine, g.state, e.id, tx); }).ok, true);
  assert.equal(holdersOf(g.engine, g.state, bag).length, 0);
  const listed = g.menu(who).affordances.find((a) => a.act === 'act_stow_takeout')?.slots.goods ?? [];
  assert.equal(listed.includes(inBag.resource), false, '包不在身上，菜单不列');
  const before = JSON.stringify(g.state);
  const r = g.submitProposal({ effects: [{ op: 'stow', actor: who, account: inBag.account, qty: 1, direction: 'stowdir_takeout' }] });
  refused(r, 'E-ACT-PRECONDITION');
  assert.equal(r.facts?.reason, 'why_not_in_container');
  assert.equal(JSON.stringify(g.state), before);
});

test('3 卖容器：里面装着水的散货容器不许卖出（水不会浮空）；空的同样容器照卖', async () => {
  // 卖家是第二个受控实体：名下一只散货罐（没有持有边，requireLooseLot 拦不住），另有一份水装在罐里；买家是化身，带铜钱。
  const x = await boot('pb-wet-');
  const seller = addPartner(x);
  const jar = grant(x.g, seller, JAR, 1);
  // 取来的水（来源 src_take，同取用原语入账的口径）：50000 件，先装满化身起始的锅与两只罐（逐件器具在前），最后一只散货罐也装上。
  const drawn = runTransaction(x.g.engine, x.g.state, (tx) => {
    const account = openAccount(x.g.engine, x.g.state, seller, { kind: WATER }, 'purpose_general', tx);
    post(x.g.engine, x.g.state, { legs: [{ source: 'src_take', resource: WATER, qty: 50000 }, { account, delta: 50000 }], reason: 'verb_take' }, tx);
  });
  assert.equal(drawn.ok, true, JSON.stringify(drawn));
  const coin = accountsOf(x.g.engine, x.g.state, x.who).find((a) => a.resource === COIN).account;
  const sell = () => x.g.submitProposal({ effects: [{ op: 'trade', from: coin, qty: 1, counterFrom: jar, counterQty: 1 }] });
  assert.ok(vesselOf(x.g.engine, x.g.state, jar) !== null, '前提：罐是容器');
  assert.equal(vesselHoldsDrawn(x.g.engine, x.g.state, { holder: seller, account: jar, balance: 1n, qty: 1n, instance: null }), true, '前提：水装在罐里');
  const before = JSON.stringify(x.g.state);
  refused(sell(), 'E-ACT-PRECONDITION');
  assert.equal(JSON.stringify(x.g.state), before, '被拒不留痕');
  // 对照：同样的罐里没有水，同一笔交易放行。
  const dry = await boot('pb-dry-');
  const dryJar = grant(dry.g, addPartner(dry), JAR, 1);
  const dryCoin = accountsOf(dry.g.engine, dry.g.state, dry.who).find((a) => a.resource === COIN).account;
  const sold = dry.g.submitProposal({ effects: [{ op: 'trade', from: dryCoin, qty: 1, counterFrom: dryJar, counterQty: 1 }] });
  assert.equal(sold.ok, true, JSON.stringify(sold));
});

test('4 死后清理：死者随身的包连同里面装的东西一起留下，装入边关闭（东西成了无人持有的散物，不是锁在包里拿不出）', async () => {
  const { g, who, inBag } = await bootWithBag();
  const instance = inBag.key.slice(INSTANCE.length);
  const bag = holdersOf(g.engine, g.state, instance, 'hk_containing')[0].holder;
  assert.equal(holdersOf(g.engine, g.state, bag).length, 1, '前提：包在死者身上');
  const r = runTransaction(g.engine, g.state, (tx) => die(g.engine, g.state, who, { cause: 'verb_death_status', source: null }, tx));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(terminated(g.engine, g.state, who).ok, true);
  assert.deepEqual(holdersOf(g.engine, g.state, instance).map((e) => e.kind), [], '包里的东西不再被装入边锁住');
  assert.equal(holdersOf(g.engine, g.state, bag).length, 0, '包也没人持有');
});

test('5 时钟只进不退：逾期的、恰到期的活动落账，时钟不倒流、不重复写同一刻（也就不重复触发节拍）', async () => {
  // 记下时钟每一次被写成什么值；严格递增：倒流（<）与同刻重写（=）都不许。
  const track = (g) => {
    const writes = [];
    let value = g.state.clock.minute;
    Object.defineProperty(g.state.clock, 'minute', { enumerable: true, configurable: true, get: () => value, set: (n) => { writes.push(n); value = n; } });
    return writes;
  };
  for (const { label, dueAt } of [{ label: '逾期 3 分钟', dueAt: (/** @type {number} */ t) => t - 3 }, { label: '恰在此刻到期', dueAt: (/** @type {number} */ t) => t }]) {
    const { g, actor } = await bootActivity();
    const t = clockMinute(g.engine, g.state);
    assert.equal(startActivity(g.engine, g.state, drawOf(actor, 5), actor).ok, true);
    g.state.activities[actor].due = dueAt(t);
    const writes = track(g);
    const r = g.advance(10);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(writes.length > 0 && writes.every((n, i) => n > (i === 0 ? t : writes[i - 1])), `${label}：时钟写入序列须严格递增：${writes.join(',')}`);
    assert.equal(clockMinute(g.engine, g.state), t + 10);
    assert.equal(g.state.activities?.[actor], undefined, `${label}：活动已落账`);
  }
});

const WELL = 'bld_well_bs';
const drawOf = (actor, effortMinutes) => ({ effects: [{ op: 'take', actor, place: WELL, stock: 'mat_water', method: 'hmethod_draw_liquid', effortMinutes }] });
/** 开一局，挑一名与白石井同聚落的居民发一口锅（同 alive1-activity 的夹具）。 */
async function bootActivity() {
  const { g, who } = await boot('pb-act-');
  const town = governorOf(g.engine, g.state, WELL).org;
  const actor = Object.keys(g.state.created).sort().find((id) => {
    const pos = g.state.created[id].props?.pos;
    return pos !== undefined && id !== who && !controlledByPlayer(g.engine, g.state, id) && governorOf(g.engine, g.state, zoneAt(g.engine, g.state, pos))?.org === town;
  });
  assert.ok(actor, '前提：同聚落有居民');
  // 取用必须到场（李白 12-11 收口三裁定 a）：受测居民先挪到井边（同 alive1-activity 的夹具）。
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: actor, to: WELL }] }).ok, true);
  const r = runTransaction(g.engine, g.state, (tx) => {
    const account = openAccount(g.engine, g.state, actor, { kind: 'res_cooking_pot' }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_cooking_pot', qty: 1 }, { account, delta: 1 }], reason: 'verb_grant' }, tx);
  });
  assert.equal(r.ok, true);
  return { g, actor };
}

test('6 活动开始时的写入就致死：死亡照样提交，不被后面效果的试写误回滚', async () => {
  const { g, actor } = await bootActivity();
  // 结算锚点拉到很久以前：入睡前结算亏空（begin）即越过致死线。
  assert.equal(runTransaction(g.engine, g.state, (tx) => writePath(g.state, g.engine.P.needSettled(actor), -200000, tx)).ok, true);
  const r = startActivity(g.engine, g.state, { effects: [{ op: 'sleep', actor }, ...drawOf(actor, 5).effects] }, actor);
  assert.equal(terminated(g.engine, g.state, actor).ok, true, `开始时已致死，死亡应提交：${JSON.stringify(r)}`);
  assert.equal(g.state.activities?.[actor], undefined, '活动没有开始');
});

test('7 建档锚定结算：整拍之间建的人，亏空从建档那一刻算，不是从上一整拍', async () => {
  const { g, who } = await boot('pb-settle-');
  const tick = 360;
  assert.equal(g.advance(tick - 1 - clockMinute(g.engine, g.state)).ok, true);
  const here = zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', who, 'pos').value);
  const { template, props } = g.state.created[who];
  const before = new Set(Object.keys(g.state.created));
  assert.equal(g.submitProposal({ effects: [{ op: 'create', kind: 'person', template, facts: { birthplace: here, species: props.species } }] }).ok, true);
  const born = Object.keys(g.state.created).find((id) => !before.has(id) && g.state.created[id].kind === 'person');
  assert.equal(clockMinute(g.engine, g.state), tick - 1);
  assert.equal(readPath(g.state, g.engine.P.needSettled(born)), tick - 1, '建档时锚在此刻');
  // 到下一整拍：只结算 1 分钟，亏空远小于化身（它从 0 起整整 360 分钟）。
  assert.equal(g.advance(1).ok, true);
  const rowsOf = (id) => needCourses(g.engine, g.state, id, tick);
  const water = (id) => rowsOf(id).find((c) => c.row.id === 'bneed_water').s;
  assert.ok(water(born) < water(who) / 100n, `新生者 ${water(born)} 应远小于化身 ${water(who)}`);
});

test('8 睡梦中的饥饿：上级还没涨满时下级储备的警报按两段式算（先涨满上级，再按折叠速率走），睡眠在警报处结束', async () => {
  const { g, who } = await boot('pb-sleep-');
  const cs = needCourses(g.engine, g.state, who, clockMinute(g.engine, g.state));
  const by = (id) => cs.find((c) => c.row.id === id);
  const sat = by('bneed_satiety');
  const res = by('bneed_reserve');
  const sleep = by('bneed_sleep');
  assert.equal(sat.row.overflowTo, 'bneed_reserve', '前提：储备是饱腹的溢出下级');
  assert.ok(sat.asleep > 0n && res.asleep === 0n, '前提：储备此刻速率为 0（上级没满）');
  // 睡眠债 0.9、饱腹 0.6（已过 0.5 档，之后没有更重的档）、储备 0.59（下一档 0.6）；渴、盐的警报与本例无关，不让它们先响。
  const courses = [{ ...sat, s: 60000000n }, { ...res, s: 59000000n }, { ...sleep, s: 90000000n }];
  // 手算（定点 10⁸ 标度，一日 1440 分钟，向上取整、至少 1 分钟；速率取需要表读数，见下）：
  //   饱腹涨满：(1.0 − 0.6) ÷ 饱腹睡着时每日增速；储备按折叠速率 = 增速 × 饱腹储备量 ÷ 储备储备量 走 (0.6 − 0.59)。
  const E8 = 10n ** 8n;
  const ceil = (n, d) => (n + d - 1n) / d;
  const lead = ceil((E8 - 60000000n) * 1440n, sat.asleep);
  const fold = (sat.asleep * sat.r / E8) * E8 / res.r;
  const tail = ceil((60000000n - 59000000n) * 1440n, fold);
  const rest = ceil(90000000n * 1440n, -sleep.asleep);
  assert.ok(lead + tail < rest, '前提：警报比睡完债早');
  assert.equal(BigInt(sleepMinutes(g.engine, g.state, who, courses)), lead + tail);
});

const stowFx = (who, account, qty, direction) => ({ op: 'stow', actor: who, account, qty, direction });
const move = (g, who, to) => assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: who, to }] }).ok, true);

test('9a 超重在野外：放下东西后能再走（以前只许在自己住处放下，超重就是死锁）', async () => {
  const x = await boot('pb-heavy-');
  const { g, who, lodge } = x;
  const pots = grant(g, who, 'res_cooking_pot', 40); // 40 × 1.5 kg，远超承载的两倍
  move(g, who, WELL);
  const walkTo = () => {
    const m = g.menu(who).affordances.find((a) => a.act === 'act_walk');
    return m === undefined ? { ok: false, code: 'NO-MENU' } : g.act({ act: 'act_walk', slots: { place: m.slots.place.indexOf(lodge) } });
  };
  const stuck = walkTo();
  assert.equal(stuck.ok, false, '前提：超重走不动');
  const put = g.submitProposal({ effects: [stowFx(who, pots, 40, 'stowdir_put')] });
  assert.equal(put.ok, true, `水井不是住处也放得下：${JSON.stringify(put)}`);
  const free = walkTo();
  assert.equal(free.ok, true, JSON.stringify(free));
});

test('9b 非同户的邻居拿不走别人放着的东西；物主授权（持有边）后拿得走', async () => {
  const x = await boot('pb-theft-');
  const { g, who } = x;
  const stick = accountsOf(g.engine, g.state, who).find((a) => a.resource === 'res_ration').account;
  move(g, who, WELL);
  assert.equal(g.submitProposal({ effects: [stowFx(who, stick, 2, 'stowdir_put')] }).ok, true);
  const placed = accountsOf(g.engine, g.state, who).filter((a) => a.resource === 'res_ration' && lotSpot(g.engine, g.state, a.account) !== null)[0].account;
  const neighbour = addPartner(x);
  const snap = JSON.stringify(g.state);
  const steal = g.submitProposal({ effects: [stowFx(neighbour, placed, 1, 'stowdir_pick')] });
  refused(steal, 'E-ACT-PRECONDITION');
  assert.equal(steal.facts?.reason, 'why_not_yours');
  assert.equal(JSON.stringify(g.state), snap, '被拒不动账');
  // 吃喝同一判断：邻居也不能把别人放下的口粮现场吃掉（Q1-7「现场吃光」）。
  const eat = g.submitProposal({ effects: [{ op: 'ingest', actor: neighbour, account: placed, qty: 1 }] });
  refused(eat, 'E-ACT-PRECONDITION');
  assert.equal(eat.facts?.reason, 'why_not_yours');
  assert.equal(JSON.stringify(g.state), snap, '被拒不动账');
  // 物主以授权类持有边授权给他，就拿得走。
  const opened = runTransaction(g.engine, g.state, (tx) => openHolding(g.engine, g.state, { kind: 'hk_permit', holder: who, subject: neighbour, terms: {} }, tx));
  assert.equal(opened.ok, true, JSON.stringify(opened));
  const eatNow = g.submitProposal({ effects: [{ op: 'ingest', actor: neighbour, account: placed, qty: 1 }] });
  assert.notEqual(eatNow.facts?.reason, 'why_not_yours', '授权后不再因物权被拒（吃不吃得下是另一回事）');
  const taken = g.submitProposal({ effects: [stowFx(neighbour, placed, 1, 'stowdir_pick')] });
  assert.equal(taken.ok, true, JSON.stringify(taken));
});

/** 白石镇一户：户、成员、住处（同 alive1-home 的夹具写法）。 */
function townHouse(g) {
  const rows = g.engine.registry.tables.get('person').rows;
  const town = governorOf(g.engine, g.state, WELL).org;
  const id = Object.keys(rows).sort().find((k) => rows[k].household && rows[k].homePlace && g.state.created[k]?.props?.pos && governorOf(g.engine, g.state, rows[k].homePlace)?.org === town);
  const house = rows[id].household;
  return { house, members: Object.keys(rows).filter((k) => rows[k].household === house && g.state.created[k]?.props?.pos).sort(), home: rows[id].homePlace };
}

test('15 同户成员拿得走、吃得了本户放在住处的东西；非成员（化身）拿不走也吃不了（反例③）', async () => {
  const { g, who } = await boot('pb-house-');
  const { house, members: [a, b], home } = townHouse(g);
  assert.ok(b !== undefined, '前提：这一户至少两人');
  const lying = (res) => accountsOf(g.engine, g.state, house).find((e) => e.resource === res && e.balance > 0 && lotSpot(g.engine, g.state, e.account) !== null);
  const oats = lying('res_oats');
  const pot = lying('res_cooking_pot');
  assert.ok(oats && pot, '前提：户里放在住处的口粮与锅');
  move(g, who, home);
  const snap = JSON.stringify(g.state);
  for (const effect of [stowFx(who, pot.account, 1, 'stowdir_pick'), { op: 'ingest', actor: who, account: oats.account, qty: 1 }]) {
    const r = g.submitProposal({ effects: [effect] });
    refused(r, 'E-ACT-PRECONDITION');
    assert.equal(r.facts?.reason, 'why_not_yours');
  }
  assert.equal(JSON.stringify(g.state), snap, '非成员被拒不动账');
  // 成员：同一户的东西，拿得走、吃得了。
  assert.equal(g.submitProposal({ effects: [stowFx(b, pot.account, 1, 'stowdir_pick')] }).ok, true, '同户成员拿得走');
  assert.equal(g.submitProposal({ effects: [{ op: 'ingest', actor: a, account: oats.account, qty: 1 }] }).ok, true, '同户成员吃得了');
});

test('10 晴、阴、雾天降水为 0 mm（不是缺口）；下雨天仍按分布抽、为正', async () => {
  const { g } = await boot('pb-weather-');
  const tree = g.engine.bake.placeTree;
  const cell = tree.byLevel.find((p) => dimOrNull(g.engine, g.state, tree.kind, p, 'weatherCommonality') !== null);
  assert.ok(cell, '前提：有填了天气数据的单元');
  const dry = new Set(['wx_clear', 'wx_cloudy', 'wx_fog']);
  const seen = { dry: 0, wet: 0 };
  for (let day = 0; day < 120; day += 1) {
    const w = weatherAt(g.engine, g.state, cell, day);
    assert.equal(w.known, true, `${cell} 第 ${day} 天：${w.gaps}`);
    const { state, precipMm, gaps } = w.value;
    if (dry.has(state)) {
      seen.dry += 1;
      assert.equal(precipMm, 0, `${state} 第 ${day} 天`);
      assert.equal(gaps.includes('weather_precip'), false, `${state} 第 ${day} 天不该有降水缺口：${gaps.join(',')}`);
    } else if (state === 'wx_rain') {
      seen.wet += 1;
      assert.ok(precipMm > 0);
    }
  }
  assert.ok(seen.dry > 0 && seen.wet > 0, `前提：120 天里既有不降水的天也有雨天 ${JSON.stringify(seen)}`);
});

test('11 季节封路：端点没有气候数据时寻路返回结构化的未知（不崩）；单元填了气候数据却缺 seasonScheme 则开局即拒', async () => {
  const { g } = await boot('pb-route-');
  const first = roadBetween(g.engine, g.state, 'loc_capital', 'loc_far_jijie');
  assert.ok(first !== null && first.unknown !== undefined && first.unknown.length > 0, JSON.stringify(first, (_k, v) => (typeof v === 'bigint' ? String(v) : v)));
  const second = roadBetween(g.engine, g.state, 'loc_far_tongji', 'loc_far_xuedeng');
  assert.ok(second !== null && second.unknown !== undefined);
  // 不封路的路照走（同一聚落内的路不受影响）：随便取一条无封路季的边验证有米数。
  const cell = cellOf(g.engine, 'loc_capital');
  const row = Object(g.engine.registry.tables.get(g.engine.bake.placeTree.kind).rows[cell]);
  assert.ok(cell !== null && row.phaseOffset === undefined && row.termScheme === undefined && row.seasonScheme === undefined, '前提：王都挂着天气单元，但那个单元还是空壳（没填任何气候数据）');
  const root = testTempRoot('pb-route-mut-');
  ROOTS.push(root);
  assert.throws(() => bootRaw((raw) => { tableOfKind(raw, 'place').rows[cell].phaseOffset = 0.25; }, root), (e) => Object(e).code === 'E-DIM-STRUCT-FIELD' && /seasonScheme/.test(String(Object(e).message)));
});

test('11b 步行经过封路边而端点季节未知：显式拒行 why_road_season_unknown（李白 12-06 批，取代 #112「读不出即报错」；不崩、不当走不到）', async () => {
  // 取别的聚落里一处可站的地点（同 alive1-home 用例 2 的取法）；另开一局：把通到它聚落驻地的边都写上封路季，并把驻地所在天气单元还原成空壳（未建气象）。
  const { g, who } = await boot('pb-trip-');
  const town = (id) => governorOf(g.engine, g.state, id)?.org;
  const here = zoneAt(g.engine, g.state, dim(g.engine, g.state, 'person', who, 'pos').value);
  const there = g.engine.bake.placeTree.byLevel.find((id) => g.engine.bake.footprints.cellsOf(id).length > 0 && town(id) !== undefined && town(id) !== town(here));
  assert.ok(there, '前提：别的聚落有可站的地点');
  assert.ok(walkMinutes(g.engine, g.state, who, there) > 0, '前提：路通且不封时走得到');
  const seat = g.engine.registry.tables.get('org').rows[town(there)].seat;
  const cell = cellOf(g.engine, seat);
  assert.ok(cell !== null, '前提：驻地挂着天气单元');
  // 白石县这个天气单元是全县共用的（农田的作物生长开局就要读它的季节，openGrowth 缺季节即拒、不放宽），不能清空；
  // 改为只让目的地驻地自己成为一个没填气候数据的空壳天气单元（驻地行加天气单元组件类），白石县单元原样不动；不动包含树，区域烘焙输入不变。
  const root = testTempRoot('pb-trip-mut-');
  ROOTS.push(root);
  const shut = bootRaw((raw) => {
    for (const r of raw.tableDocs.routes) if (r.from === seat || r.to === seat) r.closedSeasons = [0];
    const row = tableOfKind(raw, 'place').rows[seat];
    assert.ok(['phaseOffset', 'termScheme', 'seasonScheme'].every((d) => row[d] === undefined), '前提：驻地行本身没有气候数据');
    row.classes = [...(row.classes ?? []), 'comp_weather_cell'];
  }, root);
  const a = shut.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => shut.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  const who2 = shut.menu(null).self.subject;
  const before = JSON.stringify(shut.state);
  const r = shut.submitProposal({ effects: [{ op: 'walk', actor: who2, place: there }] });
  refused(r, 'E-ACT-PRECONDITION');
  assert.equal(r.facts?.reason, 'why_road_season_unknown');
  assert.equal(JSON.stringify(shut.state), before, '被拒不动账');
  const listed = shut.menu(who2).affordances.find((x) => x.act === 'act_walk')?.slots.place ?? []; // 菜单投影不抛
  assert.equal(listed.includes(there), false, 'walkable 为假：不列进目的地');
});

test('12 玩家能采陶土、柴火：人在含散装固体的存量单元之内，菜单列出该点，取用成功、东西入账', async () => {
  const { g, who } = await boot('pb-gather-');
  const unit = g.engine.bake.placeTree.byLevel.find((p) => drawnAt(g.engine, g.state, p).some((d) => d.stock === 'mat_potter_clay') && typeof dimOrNull(g.engine, g.state, g.engine.bake.placeTree.kind, p, 'accessStock')?.value !== 'string');
  assert.ok(unit, '前提：世界里有含陶土的地表存量单元');
  const have = () => accountsOf(g.engine, g.state, who).filter((a) => a.resource !== COIN).reduce((n, a) => n + a.balance, 0);
  const menu = () => g.menu(who).affordances.find((a) => a.act === 'act_take_stock');
  const m = menu();
  assert.ok(m.slots.point.includes(unit), '人站在这个存量单元里（开局落脚处所在的镇地面）就列');
  const before = have();
  const r = g.act({ act: 'act_take_stock', slots: { point: m.slots.point.indexOf(unit), stock: m.slots.stock.indexOf('mat_potter_clay'), method: m.slots.method.indexOf('hmethod_excavate') }, numbers: { minutes: 5 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(have() > before, '陶土入了账');
});

test('13 开局级联：菜单给出 place→lodge 的对应表，选哪个出生地就只列那个聚落的落脚处；表里的每一项服务端都认，表外的服务端拒', async () => {
  const g = await init(express.Router(), { saveRoot: (() => { const r = testTempRoot('pb-cascade-'); ROOTS.push(r); return r; })() });
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.cascade?.lodge, '菜单带 lodge 对 place 的级联表');
  const { by, allow } = a.cascade.lodge;
  assert.equal(by, 'place');
  assert.equal(allow.length, a.slots.place.length);
  assert.ok(allow.some((x, i) => x.length > 0 && x.length < a.slots.lodge.length), '至少一个出生地只对应一部分落脚处');
  const gov = (id) => governorOf(g.engine, g.state, id)?.org;
  allow.forEach((idxs, p) => { for (const i of idxs) assert.equal(gov(a.slots.lodge[i]), gov(a.slots.place[p]), `${a.slots.lodge[i]} 与 ${a.slots.place[p]} 同属一个统治组织`); });
  // 表外：换到第二个出生地，却取第一个出生地的落脚处，服务端拒（完整校验保留）。
  const p = allow.findIndex((x, i) => i > 0 && x.length > 0 && !x.includes(allow[0][0]));
  assert.ok(p > 0);
  refused(g.act({ act: a.act, slots: { species: 0, origin: 0, place: p, lodge: allow[0][0] } }), 'E-ACT-SLOT');
  assert.equal(g.act({ act: a.act, slots: { species: 0, origin: 0, place: p, lodge: allow[p][0] } }).ok, true);
});

test('14 同名多批货：菜单给出逐项旁注（件数、耐久），与候选一一对应', async () => {
  const { g, who } = await boot('pb-notes-');
  const a = g.menu(who).affordances.find((x) => x.act === 'act_stow_put');
  const notes = a.notes?.goods;
  assert.ok(notes, '放下的菜单带旁注');
  assert.equal(notes.length, a.slots.goods.length);
  const jars = a.slots.goods.flatMap((r, i) => (r === JAR ? [i] : []));
  assert.ok(jars.length >= 2, '前提：开局随身有不止一只陶罐（同名）');
  for (const i of jars) assert.equal(notes[i].qty, '1', '逐件物每件 1');
  // 开局的器物没用过，耐久没写：为 null。
  assert.ok(notes.every((n) => n.durability === null));
  // 用过的逐件物：把第一只陶罐的耐久写成 0.6（同磨损写者落盘的字段），旁注给 0.6，另一只仍是 null。
  const jarAccounts = accountsOf(g.engine, g.state, who).filter((e) => e.resource === JAR && e.balance > 0 && e.key.startsWith(INSTANCE));
  assert.ok(jarAccounts.length >= 2);
  const worn = jarAccounts[0].key.slice(INSTANCE.length);
  assert.equal(runTransaction(g.engine, g.state, (tx) => setEntityProp(g.state, worn, 'durability', 0.6, tx)).ok, true);
  const b = g.menu(who).affordances.find((x) => x.act === 'act_stow_put');
  const at = b.slots.goods.flatMap((r, i) => (r === JAR ? [i] : []));
  assert.deepEqual(at.map((i) => b.notes.goods[i].durability), [0.6, null, ...at.slice(2).map(() => null)]);
});
