// ALIVE-1 PR-A 验收补充：来历起始物放置、负重、菜单总时间上限、断水、词表槽与固定取用点往返。真实引擎，不 mock；数据夹具用 bootRaw 在内存副本里改，仓库文件不动。
// 期望值按数据与规则独立推算（不抄引擎当前输出）：放置按 outfit 三条规则手推；负重 = 名下各账户余额 × 物品行 massKg；往返 = ⌈2d ÷ 82.02⌉（负重比 < 0.5，去回同速）。
// 清醒检查：现世界没有睡眠或昏迷的状态行，在副本里各加一行，经生产的状态写者 addStatus 写上（同 feat-s2-0a）；意识不足在副本里把意识贡献改为 0 造出。
import { pantryResources, stapleResource } from '../support/newcomer-reserve.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, readWorld } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { holdingsOf, holdersOf } from '../../server-plugin/rules/social/holdings.mjs';
import { stockTakeRule, lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { awake, can } from '../../server-plugin/rules/body/action-capacity.mjs';
import { bodyView } from '../../server-plugin/rules/body/body.mjs';
import { addStatus } from '../../server-plugin/rules/status/status.mjs';
import { loadOf } from '../../server-plugin/rules/body/load.mjs';
import { localWalk } from '../../server-plugin/rules/travel/trip.mjs';
import { landSeedKey } from '../../server-plugin/rules/travel/position.mjs';
import { landCell, placeChainOf } from '../../server-plugin/rules/place/zone.mjs';
import { express } from '../support/express.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const STOCK = 'mat_water';
const PRODUCT = 'res_water';
const WELL = 'bld_well_bs';
const rowsOf = (g, kind) => g.engine.registry.tables.get(kind).rows;
const snap = (g) => JSON.stringify({ s: g.state, c: clockMinute(g.engine, g.state) });
const personOf = (g) => Object.keys(g.state.created).find((id) => g.state.created[id].kind === 'person');

/** 选来历：place 槽取第 placeIdx 个出生地，落脚处取第一个被接受的；返回化身 id。 */
function spawn(g, placeIdx = 0, originIdx = 0) {
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  for (let lodge = 0; lodge < a.slots.lodge.length; lodge++) {
    if (g.act({ act: a.act, slots: { species: 0, origin: originIdx, place: placeIdx, lodge } }).ok) return personOf(g);
  }
  throw new Error(`no lodge accepted for place ${placeIdx}`);
}
async function boot(tag, placeIdx = 0, originIdx = 0) {
  const g = await init(express.Router(), { saveRoot: root(tag) });
  return { g, who: spawn(g, placeIdx, originIdx) };
}
const takeMenu = (g) => g.menu(null).affordances.find((a) => a.act === 'act_take_stock');
const act = (g, minutes, point = WELL) => g.act({ act: 'act_take_stock', slots: { point: takeMenu(g).slots.point.indexOf(point), stock: takeMenu(g).slots.stock.indexOf('mat_water'), method: 0 }, numbers: { minutes } });
const prop = (who, minutes) => ({ effects: [{ op: 'take', actor: who, place: WELL, stock: STOCK, method: 'hmethod_draw_liquid', effortMinutes: minutes }] });
const pieces = (g, who) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === PRODUCT).reduce((s, a) => s + a.balance, 0);
const stockOf = (g, unit) => Object.values(g.state.accounts[unit].purpose_stock_reserve.res_mat_water).reduce((a, b) => a + Number(b), 0);
/** 手算单程步行分钟：⌈d ÷ 82.02⌉，d 是起点到最近一格的直线距离（米，cellM 1）。 */
function walkMinutesTo(pos, cells) {
  const d = Math.min(...cells.map((c) => Math.hypot(c.x - pos.x, c.y - pos.y)));
  const t = d / 82.02;
  assert.ok(Math.abs(t - Math.round(t)) > 1e-6, '手算值离整数太近');
  return Math.ceil(t);
}
/** 用真实的步行原语走到井边（取用必须到场，李白 12-11 收口三裁定 a）；返回走了几分钟。 */
const walkToWell = (g, who) => { const r = g.submitProposal({ effects: [{ op: 'walk', actor: who, place: WELL }] }); assert.equal(r.ok, true, JSON.stringify(r)); return r.advancedMinutes; };
const posOf = (g, who) => dim(g.engine, g.state, 'person', who, 'pos').value;
/** 来历候选（place 槽之外的 origin 槽）对应的出身条目。 */
const originOf = (g, cand) => Object(Object(g.engine.vocab).families.origin.entries)[dim(g.engine, g.state, 'person', cand, 'origin').value];
const isWornBag = (classes) => classes.includes('comp_wearable') && classes.includes('comp_container');
/** 一个出身要发的起始物（出身清单 + baseKit 器具）展开成逐件物模板序列（按 rules.items.instancedComponents 分界）。 */
function instancedList(g, entry) {
  const o = Object(ruleValue(g.engine.docData, 'social', 'outfit'));
  const inst = Array.from(Object(ruleValue(g.engine.docData, 'items', 'instancedComponents')));
  const all = [...entry.startingItems, ...Object(g.engine.vocab).families.starter_kit.entries[o.baseKit].items];
  return all.flatMap(({ item, n }) => (rowsOf(g, 'item')[item].classes.some((c) => inst.includes(c)) ? Array(n).fill(item) : []));
}

test('1. 起始物放置：全部来历，每件逐件物恰一条边：能穿的穿身上；否则有穿着的容器就放进它；否则背在身上；锅罐不是穿着；有包与无包两类来历都有', async () => {
  const g0 = await init(express.Router(), { saveRoot: root('acc-o-') });
  const cands = g0.menu(null).affordances.find((a) => a.act === 'act_choose_origin').slots.origin;
  let withBag = 0; let noBag = 0;
  for (let i = 0; i < cands.length; i++) {
    const { g, who } = await boot(`acc-p${i}-`, 0, i);
    const entry = originOf(g0, cands[i]);
    assert.equal(dim(g.engine, g.state, 'person', who, 'origin').value, dim(g0.engine, g0.state, 'person', cands[i], 'origin').value, '化身的来历就是所选候选的来历');
    const list = instancedList(g, entry);
    const bag = list.find((item) => isWornBag(rowsOf(g, 'item')[item].classes));
    bag === undefined ? noBag++ : withBag++;
    const want = list.map((item) => {
      const cls = rowsOf(g, 'item')[item].classes;
      return `${item}|${cls.includes('comp_wearable') ? 'hk_wearing|self' : bag !== undefined ? `hk_containing|${bag}` : 'hk_carrying|self'}`;
    }).sort();
    // 从本人出发顺着三种边收集：持有者是本人记 self，否则记容器的物品模板。
    const got = []; const seen = new Set(); const queue = [who];
    while (queue.length > 0) {
      const holder = queue.shift();
      for (const e of holdingsOf(g.engine, g.state, holder).filter((x) => ['hk_wearing', 'hk_containing', 'hk_carrying'].includes(x.kind))) {
        assert.equal(seen.has(e.subject), false, `${e.subject} 只有一条边`);
        seen.add(e.subject);
        assert.equal(holdersOf(g.engine, g.state, e.subject).length, 1, `${e.subject} 恰好一条持有边`);
        got.push(`${g.state.created[e.subject].template}|${e.kind}|${holder === who ? 'self' : g.state.created[holder].template}`);
        queue.push(e.subject);
      }
    }
    assert.deepEqual(got.sort(), want, `来历 ${i}`);
    assert.equal(got.some((s) => /item_(cooking|clay)_pot\|hk_wearing/.test(s)), false, '锅和陶罐不是穿着');
    assert.equal(got.filter((s) => s.startsWith('item_cooking_pot|')).length + got.filter((s) => s.startsWith('item_clay_pot|')).length, 3);
  }
  assert.ok(withBag > 0 && noBag > 0, `前提：有背包 ${withBag} 与没背包 ${noBag} 两类来历都要有`);
});

test('2. 负重：没背包的来历，carriedKg = 名下各账户余额 × 物品行质量之和（锅罐只计一次）；走到井边取 24 件水后增加 24 × 一件水的质量', async () => {
  const g0 = await init(express.Router(), { saveRoot: root('acc-l0-') });
  const cands = g0.menu(null).affordances.find((a) => a.act === 'act_choose_origin').slots.origin;
  const idx = cands.findIndex((c) => instancedList(g0, originOf(g0, c)).every((item) => !isWornBag(rowsOf(g0, 'item')[item].classes)));
  assert.ok(idx >= 0, '数据里有没背包的来历');
  const { g, who } = await boot('acc-load-', 0, idx);
  const res = Object(g.engine.vocab).families.resource.entries;
  const massOf = (item) => rowsOf(g, 'item')[item].massKg;
  // 随身重量只算没有落点的批次；开局放在住处的燕麦不在身上（ALIVE-1，李白 12-01 批甲2）。
  const placed = accountsOf(g.engine, g.state, who).filter((a) => lotSpot(g.engine, g.state, a.account) !== null);
  assert.deepEqual(placed.map((a) => a.resource), [stapleResource(), ...pantryResources()].sort());
  const sum = (skip = []) => accountsOf(g.engine, g.state, who).filter((a) => lotSpot(g.engine, g.state, a.account) === null).reduce((s, a) => (res[a.resource].item === undefined || skip.includes(res[a.resource].item) ? s : s + a.balance * massOf(res[a.resource].item)), 0);
  const carried = () => loadOf(g.engine, g.state, who).carriedKg.value;
  assert.ok(Math.abs(carried() - sum()) < 1e-6, `${carried()} vs ${sum()}`);
  assert.ok(Math.abs(carried() - (sum(['item_cooking_pot', 'item_clay_pot']) + massOf('item_cooking_pot') + 2 * massOf('item_clay_pot'))) < 1e-6, '锅 1 件、罐 2 件各计一次');
  assert.ok(placed[0].balance * massOf('item_oats') > 1 && Math.abs(carried() - (sum() + placed[0].balance * massOf('item_oats'))) > 1, '放在住处的燕麦不计入随身重量');
  const before = carried();
  walkToWell(g, who);
  assert.equal(Math.abs(carried() - before) < 1e-9, true, '走路不改随身重量');
  assert.equal(act(g, 1).ok, true);
  assert.equal(pieces(g, who), 6000);
  assert.ok(Math.abs(carried() - before - 6000 * massOf('item_water')) < 1e-6, '多出来的正是 24 件水');
});

/** 菜单时间上限的一组检查：cap 是 acls_work 上限；人先走到井边（手算单程步行），取用时间 = 投入。每一步都在新开的一局里做，被拒时状态与时钟不变。返回走到井边的分钟。 */
async function capChecks(mk, cap) {
  const fresh = async (tag) => mk(tag);
  const probe = await fresh('acc-cap0-');
  assert.deepEqual({ ...takeMenu(probe.g).numbers.minutes }, { min: 1, max: cap, unit: 'minute' }, '菜单分钟上限读 acls_work');
  const walk = walkMinutesTo(posOf(probe.g, probe.who), probe.g.engine.bake.footprints.cellsOf(WELL));
  assert.ok(walk >= 1 && walk < cap, `前提：走到井边 ${walk} 分钟`);
  const atWell = async (tag) => {
    const x = await fresh(tag);
    assert.equal(walkToWell(x.g, x.who), walk, '走到井边 = 手算单程');
    return x;
  };
  const refused = async (tag, attempt, code) => {
    const { g, who } = await atWell(tag);
    const before = snap(g);
    const r = attempt(g, who);
    assert.deepEqual([r.ok, r.code], [false, code], tag);
    assert.equal(snap(g), before, `${tag} 被拒不改状态与时钟`);
  };
  // 写者自己的上限（菜单经效果族给的 maxMinutes = cap）：投入比它多一分钟即拒，带世界内原因（不靠数值槽挡）。
  await refused('acc-cap1-', (g, who) => g.submitProposal({ effects: [{ ...prop(who, cap + 1).effects[0], maxMinutes: cap }] }), 'E-ACT-PRECONDITION');
  await refused('acc-cap2-', (g) => act(g, cap + 1), 'E-ACT-SLOT'); // 数值槽自己就拒
  const { g, who } = await atWell('acc-cap3-');
  const t0 = clockMinute(g.engine, g.state);
  const r = act(g, cap);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.advancedMinutes, cap, '投入恰好等于上限即成功，时间 = 投入');
  assert.equal(clockMinute(g.engine, g.state) - t0, cap);
  assert.equal(pieces(g, who), 6000);
  return walk;
}

test('3. 菜单时间上限来自动作类 acls_work（480）：人在井边，480 恰好成功、481 被槽拒、写者按上限 480 拒 481；直接提案同样 480 分钟可成功（上限 1440）；改表值上限跟着变', async () => {
  const cap = (await init(express.Router(), { saveRoot: root('acc-cap-') })).engine.docData;
  assert.equal(Object(ruleValue(cap, 'act', 'advanceMaxMinutes')).acls_work, 480);
  const walk = await capChecks((tag) => boot(tag), 480);
  // 直接提案不带 maxMinutes：上限取各类别最大值 1440，人在井边 480 分钟成功，时间 = 投入。
  const { g, who } = await boot('acc-direct-');
  assert.equal(walkToWell(g, who), walk);
  const r = g.submitProposal(prop(who, 480));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.advancedMinutes, 480);
  // 把 acls_work 改成 300：槽上限、总时间上限都跟着变（core.json 的槽上限读同一个表值）。
  const mk = (tag) => { const g2 = bootRaw((raw) => { raw.tableDocs.act.rows.find((x) => x.key === 'advanceMaxMinutes').value.acls_work = 300; }, root(tag)); return { g: g2, who: spawn(g2) }; };
  assert.equal(await capChecks(mk, 300), walk, '同一落脚处走到井边的分钟不变');
});

test('4. 断水：用唯一入口 postStockTake 把白石那口井的含水层按容量取空，之后走到井边菜单打水 E-ACT-PRECONDITION（井枯了）、状态与时钟不变；守恒仍成立，其他水源余额不动', async () => {
  const { g, who } = await boot('acc-dry-');
  const unit = dim(g.engine, g.state, 'place', WELL, 'accessStock').value;
  const others = Object.keys(g.state.accounts).filter((u) => u !== unit && g.state.accounts[u].purpose_stock_reserve?.res_mat_water !== undefined);
  assert.ok(others.length >= 5, '还有别的水源（四个含水层 + 河）');
  const was = Object.fromEntries(others.map((u) => [u, stockOf(g, u)]));
  // 每立方米的件数 = 水密度（kg/m3）÷ 一件水质量；总件数 = 容量 × 它。
  const perM3 = rowsOf(g, 'material').mat_water.density.liquid * 1000 / rowsOf(g, 'item').item_water.massKg;
  const total = rowsOf(g, 'place')[unit].capacityM3 * perM3;
  const takerNpc = [...g.engine.registry.idIndex].find(([id, k]) => k === 'person' && id !== who)[0]; // 世界里的另一个真实人物
  assert.equal(stockTakeAvailable(g.engine, g.state, { unit, stockResource: 'res_mat_water', product: PRODUCT }), total, '可取件数 = 容量 × 每立方米件数');
  const r = runTransaction(g.engine, g.state, (tx) => postStockTake(g.engine, g.state, { unit, stockResource: 'res_mat_water', product: PRODUCT, qty: total, holder: takerNpc, reason: stockTakeRule(g.engine).reason }, tx));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(stockOf(g, unit), 0);
  walkToWell(g, who);
  // 收口四（李白 12-13 批）：井枯了，取水不进可执行菜单，「此刻做不了」里带取用写者的原因；同一件事直接交取用写者，照原样被拒。
  assert.equal(takeMenu(g)?.slots.stock.includes(STOCK) ?? false, false, '井枯了：取水不进可执行菜单');
  assert.ok(g.menu(null).unavailable.some((u) => u.act === 'act_take_stock' && u.facts.reason === 'why_source_dry'), JSON.stringify(g.menu(null).unavailable));
  const before = snap(g);
  const res = g.submitProposal(prop(who, 1));
  assert.deepEqual([res.ok, res.code, res.facts?.reason], [false, 'E-ACT-PRECONDITION', 'why_source_dry']);
  assert.equal(snap(g), before);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  for (const u of others) assert.equal(stockOf(g, u), was[u], `${u} 余额不变`);
});

test('5. 清醒检查：意识 0（低于清醒线 0.5）、睡着（can 仍可行，只有 awake 拦得住）、昏迷，打水都被拒 E-ACT-CAPACITY，状态与时钟不变；没有这些时 awake 为真', async () => {
  const HAND = 'cap_manipulation';
  const ok = { ok: true, reason: null };
  const base = await boot('acc-awake0-');
  assert.deepEqual({ ...awake(base.g.engine, base.g.state, base.who) }, ok);
  const refused = (g) => {
    // 取用必须到场：这几种人不清醒、走不了路，前提里用只写位置的 move 原语把人放到井边，再核打水被清醒检查拦下（不是被「不在场」拦下）。
    const placed = g.submitProposal({ effects: [{ op: 'move', subject: personOf(g), to: WELL }] });
    assert.equal(placed.ok, true, JSON.stringify(placed));
    // 收口四（李白 12-13 批）：不清醒的人取用不进可执行菜单，「此刻做不了」里带取用写者的拒收码；同一件事直接交取用写者，照原样被清醒检查拦下。
    assert.equal(takeMenu(g), undefined, '不清醒：取用不进可执行菜单');
    assert.ok(g.menu(null).unavailable.some((u) => u.act === 'act_take_stock' && u.code === 'E-ACT-CAPACITY'), JSON.stringify(g.menu(null).unavailable));
    const before = snap(g);
    const r = g.submitProposal(prop(personOf(g), 1));
    assert.deepEqual([r.ok, r.code], [false, 'E-ACT-CAPACITY']);
    assert.equal(snap(g), before);
  };
  // 意识不足：每个身体图里贡献意识的部位改成 0（加载期要求各部位贡献之和为 0 或 1，造不出中间值）。
  const low = bootRaw((raw) => {
    for (const row of Object.values(tableOfKind(raw, 'body_plan').rows)) for (const p of row.parts) if (p.contributes.cap_consciousness !== undefined) p.contributes.cap_consciousness = 0;
  }, root('acc-awake1-'));
  const sleepy = spawn(low);
  assert.equal(bodyView(low.engine, low.state, sleepy).dims.consciousness.value, 0);
  assert.deepEqual({ ...awake(low.engine, low.state, sleepy) }, { ok: false, reason: 'cap_consciousness' });
  assert.deepEqual({ ...can(low.engine, low.state, sleepy, HAND) }, ok, '手还能用，拒绝来自清醒检查');
  refused(low);
  // 睡着（sfam_sleep 只有 suppressesAwake）与昏迷（sfam_unconscious 另有 incapacitating）。
  for (const [family, canDo] of [['sfam_sleep', true], ['sfam_unconscious', false]]) {
    const id = `status_test_${family}`;
    const g = bootRaw((raw) => { tableOfKind(raw, 'status').rows[id] = { family, basis: '测试副本' }; }, root(`acc-${family}-`));
    const who = spawn(g);
    assert.equal(runTransaction(g.engine, g.state, (tx) => addStatus(g.engine, g.state, who, 'inst_1', id, tx)).ok, true);
    assert.deepEqual({ ...awake(g.engine, g.state, who) }, { ok: false, reason: id });
    assert.deepEqual({ ...can(g.engine, g.state, who, HAND) }, canDo ? ok : { ok: false, reason: id });
    refused(g);
  }
});

test('6. 词表槽不借同名数据表的维度：method 槽指向与数据表 place 同名的词表族并带读 accessStock 的筛选，加载即被拒（E-ACT-ROW，词表条目没有维度）；去掉筛选则正常加载并列出词表条目', async () => {
  const slot = (filter) => (raw) => {
    raw.vocabDoc.families.place = { closed: false, entries: { pl_a: {}, pl_b: {} }, prefix: 'pl_' };
    raw.actionDocs.find((d) => d.act_take_stock).act_take_stock.slots.method = { kind: 'code', multi: false, vocab: 'place', ...(filter ? { filter: ['tf_stock_here'] } : {}), required: true };
  };
  assert.ok(Object(tableOfKind(readWorld(), 'place').dimensions).accessStock !== undefined, '前提：数据表 place 确有 accessStock 维度');
  assert.throws(() => bootRaw(slot(true), root('acc-vocab1-')), (e) => Object(e).code === 'E-ACT-ROW' && /accessStock/.test(Object(e).message));
  const g = bootRaw(slot(false), root('acc-vocab2-'));
  spawn(g);
  // 收口四（李白 12-13 批）：正常加载，槽的候选来源是这个词表族。
  // 收口五（李白 12-13 批文第 14 组）：这两个条目不是取用方法——动作行把槽指到了不是取用方法的词表族，是配置写坏了；菜单在准入试解析时照抛所指的行不存在（E-DIM-REF-MISSING），不再悄悄不列。
  const methodSlot = g.engine.actions.rows.get('act_take_stock').slots.find((s) => s.name === 'method');
  assert.deepEqual([methodSlot.vocab, Object.hasOwn(methodSlot, 'table')], ['place', false], '候选来源是词表族，不是同名数据表');
  assert.throws(() => takeMenu(g), (e) => Object(e).code === 'E-DIM-REF-MISSING', '配置写坏了（槽指到不是取用方法的词表条目）：取菜单即显式报错，不静默不列');
});

test('7. 固定取用点步行稳定：河湾码头没有建筑足迹，代表格只由世界种子与地点决定；化身没动、时刻不同，走过去的分钟相同，且等于 landCell(种子键时刻 0) 手算值', async () => {
  const { g, who } = await boot('acc-dock-', 5);
  const e = g.engine;
  const pos = posOf(g, who);
  assert.equal(e.bake.footprints.cellsOf('loc_hw_dock').length, 0, '前提：码头没有建筑足迹');
  assert.equal(placeChainOf(e, g.state, pos).includes('loc_hw_dock'), false, '前提：化身不在码头里');
  const cell = landCell(e, g.state, { place: 'loc_hw_dock', kind: e.bake.placeTree.kind, seedKey: landSeedKey(e, g.state, 'loc_hw_dock', 0), coarse: true });
  const want = walkMinutesTo(pos, [cell]);
  const trips = [];
  for (const wait of [0, 37, 1400]) {
    if (wait > 0) assert.equal(g.act({ act: 'act_wait', numbers: { minutes: wait } }).ok, true);
    assert.deepEqual(posOf(g, who), pos, '等待不改位置');
    trips.push(localWalk(e, g.state, { subject: who, place: 'loc_hw_dock' }));
  }
  assert.deepEqual(trips, [want, want, want]);
});
