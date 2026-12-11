// ALIVE-1 PR-A 第 2 步单测：账本取用入口 postStockTake / stockTakeAvailable 与跨资源守恒（接口稿 §3；李白裁定 F4）。写码方自补，不作验收依据。
// 期望值按规则手算。余数边界用换算比不是 1 的实有资源堆（李白 12-05 裁定 #121 Q5）：陶土 1800 kg/m3 ÷ 一件 1 kg = 1800 件/m3，取 T 件整扣 ⌊T ÷ 1800⌋ m3、余数 T mod 1800；
// 水账户按毫升记、一件 1 mL，换算比 1（第 1b 条；超过 2^53 的大水域见 ledger-bigint.test.mjs）。真实引擎、真实事务，不 mock；
// 正常前提一律经 postStockTake 造，只在“坏例”里直接改状态副本。数据夹具：副本里改一处含水层 capacityM3（同 alive1-stock-open 做法）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { express } from '../support/express.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const W = new URL('../../world/', import.meta.url);
const SRC = 'res_mat_potter_clay';
const PRODUCT = 'res_clay';
const CLAY = 'loc_bs';
const CLAY_M3 = 40;
const WOOD = { stockResource: 'res_mat_oak', product: 'res_wood' };
const WOOD_D = 375; // 柞木 750 kg/m3 ÷ 一件 2 kg
const REASON = 'verb_grant';
const D = 1800;
// 五个含水层（各自 8,000 m3，P2）：同一世界里互相独立的水源单元。
const AQUIFERS = ['loc_water_aquifer_bs', 'loc_water_aquifer_sangban', 'loc_water_aquifer_weiting', 'loc_water_aquifer_liquan', 'loc_water_aquifer_yupo'];
const clone = (v) => JSON.parse(JSON.stringify(v));

/** 开局选来历得到化身（取用者）。 */
function spawn(g) {
  const a = g.menu(null).affordances[0];
  const r = g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return Object.keys(g.state.created).find((id) => g.state.created[id].kind === 'person');
}

async function boot(tag) {
  const g = await init(express.Router(), { saveRoot: root(tag) });
  return { g, who: spawn(g) };
}

/** 一次取用（真实事务）：返回 runTransaction 的结果。 */
const take = (g, who, unit, qty, extra = {}) => runTransaction(g.engine, g.state, (tx) => postStockTake(g.engine, g.state, { unit, stockResource: SRC, product: PRODUCT, qty, holder: who, reason: REASON, ...extra }, tx));
const lastCode = (r) => (r.ok ? 'ok' : r.code);
const stockOf = (g, unit) => Object.values(g.state.accounts[unit].purpose_stock_reserve[SRC]).reduce((a, b) => a + Number(b), 0);
const piecesOf = (g, who) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === PRODUCT).reduce((s, a) => s + a.balance, 0);
const remOf = (g, unit) => { const v = g.state.stockRemainders?.[unit]?.[PRODUCT]; return v === undefined ? v : Number(v); };
const total = (g, resource, code) => Number(g.state.ledgerTotals[resource][code].cumulative);
// 取水累计只在账本：储备分区下水源资源的 outflowTotals（post 对 trackOutflow 分区自动记）。
const withdrawnOf = (g, unit) => Object.values(g.state.outflowTotals?.[unit]?.purpose_stock_reserve?.[SRC] ?? {}).reduce((a, c) => a + Number(c.cumulative), 0);
const avail = (g, unit) => stockTakeAvailable(g.engine, g.state, { unit, stockResource: SRC, product: PRODUCT });

test('1. D = 1800：1,799 件 + 1 件，与一次取 1,800 件，在两个独立世界里最终余额、余数、累计、持有件数、账本累计都一致', async () => {
  const unit = CLAY;
  const a = await boot('take-a-');
  const b = await boot('take-b-');
  assert.equal(avail(a.g, unit), CLAY_M3 * D, '可取件数 = 余额 40 × D − 余数 0');
  const r1 = take(a.g, a.who, unit, 1799);
  assert.equal(r1.ok, true, String(r1.code));
  assert.deepEqual(r1.value, { qty: 1799, whole: 0, remainder: 1799, account: r1.value.account });
  assert.equal(stockOf(a.g, unit), CLAY_M3, '1,799 件不足 1 m3，堆不扣');
  assert.equal(remOf(a.g, unit), 1799);
  assert.equal(withdrawnOf(a.g, unit), 0);
  assert.equal(a.g.state.outflowTotals?.[unit], undefined, 'whole = 0：堆没有流出');
  assert.equal(a.g.state.ledgerTotals[SRC]?.sink_take, undefined, 'whole = 0：不写去处腿');
  assert.equal(avail(a.g, unit), CLAY_M3 * D - 1799);
  const r2 = take(a.g, a.who, unit, 1);
  assert.equal(r2.ok, true, String(r2.code));
  assert.equal(r2.value.whole, 1);
  assert.equal(stockOf(a.g, unit), CLAY_M3 - 1);
  assert.equal(remOf(a.g, unit), 0, '余数恰为 0 也有记录');
  assert.equal(withdrawnOf(a.g, unit), 1);
  const r3 = take(b.g, b.who, unit, 1800);
  assert.equal(r3.ok, true, String(r3.code));
  for (const w of [a, b]) {
    assert.equal(stockOf(w.g, unit), CLAY_M3 - 1);
    assert.equal(remOf(w.g, unit), 0);
    assert.equal(withdrawnOf(w.g, unit), 1);
    assert.equal(piecesOf(w.g, w.who), 1800);
    assert.equal(total(w.g, PRODUCT, 'src_take'), 1800);
    assert.equal(total(w.g, SRC, 'sink_take'), 1);
    assert.deepEqual(conservationCheck(w.g.engine, w.g.state), []);
  }
  assert.deepEqual(a.g.state.stockRemainders, b.g.state.stockRemainders);
  assert.deepEqual(a.g.state.outflowTotals[unit], b.g.state.outflowTotals[unit]);
  assert.deepEqual(a.g.state.accounts[unit], b.g.state.accounts[unit]);
});

test('1b. 水按毫升 1:1 取用：取多少毫升扣多少毫升，没有余数，守恒', async () => {
  const { g, who } = await boot('take-water-');
  const unit = AQUIFERS[0];
  const t = { stockResource: 'res_mat_water', product: 'res_water' };
  const r = take(g, who, unit, 4001, t);
  assert.equal(r.ok, true, String(r.code));
  assert.deepEqual(r.value, { qty: 4001, whole: 4001, remainder: 0, account: r.value.account });
  assert.equal(Object.values(g.state.accounts[unit].purpose_stock_reserve.res_mat_water).reduce((x, y) => x + Number(y), 0), 8000000000 - 4001);
  assert.equal(total(g, 'res_mat_water', 'sink_take'), 4001);
  assert.equal(total(g, 'res_water', 'src_take'), 4001);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('2. 不同拆分：陶土堆与薪柴堆各自累计，总件数相同则余额、余数、累计相同（整扣 = ⌊T ÷ D⌋，余数 = T mod D），两堆互不影响', async () => {
  // 陶土 1 + 3599 + 1800 = 5400 = 3 × 1800；薪柴 5 × 100 = 500 = 1 × 375 + 125。
  for (const [i, parts] of [[1, 3599, 1800], [1800, 1800, 1800], [5400]].entries()) {
    const { g, who } = await boot(`take-split-${i}-`);
    for (const q of parts) assert.equal(take(g, who, CLAY, q).ok, true);
    for (let k = 0; k < 5; k += 1) assert.equal(take(g, who, CLAY, 100, WOOD).ok, true);
    assert.deepEqual([stockOf(g, CLAY), remOf(g, CLAY), withdrawnOf(g, CLAY)], [CLAY_M3 - 3, 0, 3]);
    assert.equal(Number(g.state.stockRemainders[CLAY][WOOD.product]), 500 % WOOD_D);
    assert.equal(total(g, WOOD.stockResource, 'sink_take'), 1);
    assert.equal(piecesOf(g, who), 5400);
    assert.equal(total(g, PRODUCT, 'src_take'), 5400);
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  }
});

/** 在内存里的世界数据副本上改一处后装配一局（加载被拒则抛；仓库文件不动）。 */
async function bootWith(mutate) {
  const g = bootRaw(mutate, root('take-edit-'));
  return { g, who: spawn(g) };
}

/** 陶土堆改小（真实数据夹具）：1 m3 = 1,800 件。 */
const small = (cap) => bootWith((raw) => { tableOfKind(raw, 'place').rows[CLAY].mineralM3 = cap; });

test('3. 水源见底：容量 1 m3，取 1,799 + 1 正好取空；再取 1 件被拒（E-LEDGER-NEGATIVE），状态不变；超取同样被拒', async () => {
  const unit = CLAY;
  const { g, who } = await small(1);
  assert.equal(avail(g, unit), D);
  assert.equal(lastCode(take(g, who, unit, D + 1)), 'E-LEDGER-NEGATIVE', '一次超取：1,801 > 1,800');
  assert.equal(stockOf(g, unit), 1);
  assert.equal(take(g, who, unit, 1799).ok, true);
  assert.equal(avail(g, unit), 1);
  assert.equal(lastCode(take(g, who, unit, 2)), 'E-LEDGER-NEGATIVE', '余 1 件时取 2 件');
  assert.equal(take(g, who, unit, 1).ok, true);
  assert.equal(stockOf(g, unit), 0, '正好见底');
  assert.equal(remOf(g, unit), 0);
  assert.equal(withdrawnOf(g, unit), 1);
  assert.equal(avail(g, unit), 0);
  const snap = clone(g.state);
  assert.equal(lastCode(take(g, who, unit, 1)), 'E-LEDGER-NEGATIVE', '水源已空，再取 1 件');
  assert.deepEqual(g.state, snap, '被拒不改任何状态');
  assert.equal(piecesOf(g, who), D);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('4. 同一事务里连取两次：第二次读到第一次的写入（不超取）；第二步失败时整笔回滚', async () => {
  const unit = CLAY;
  const { g, who } = await small(1);
  const both = (q1, q2) => runTransaction(g.engine, g.state, (tx) => {
    const t = { unit, stockResource: SRC, product: PRODUCT, holder: who, reason: REASON };
    const one = postStockTake(g.engine, g.state, { ...t, qty: q1 }, tx);
    const seen = stockTakeAvailable(g.engine, g.state, t);
    const two = postStockTake(g.engine, g.state, { ...t, qty: q2 }, tx);
    return { one, two, seen };
  });
  const snap = clone(g.state);
  // 第一步 1,000 件成功，第二步 801 件超出剩余 800 件：整笔回滚，第一步的写入也撤回（含余数、累计、持有人账户）。
  assert.equal(lastCode(both(1000, 801)), 'E-LEDGER-NEGATIVE');
  assert.deepEqual(g.state, snap);
  // 1,000 + 800 正好取空：事务里第一步之后看到的可取件数是 800；第二步跨过整立方米边界，扣 1 m3。
  const ok = both(1000, 800);
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(Number(ok.value.seen), 800);
  assert.equal(Number(ok.value.one.whole), 0);
  assert.equal(Number(ok.value.two.whole), 1);
  assert.equal(stockOf(g, unit), 0);
  assert.equal(remOf(g, unit), 0);
  assert.equal(piecesOf(g, who), D);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5. 非法参数与读不到：件数非正、非整数、非安全整数，水源账户、资源、产物配对、取用者读不到，都被拒且状态不变', async () => {
  const { g, who } = await boot('take-bad-');
  const unit = CLAY;
  const snap = clone(g.state);
  for (const q of [0, -1, 1.5, '3.0', '1e3', NaN, Infinity, undefined, null, Number.MAX_SAFE_INTEGER + 2]) assert.equal(lastCode(take(g, who, unit, q)), 'E-EFF-PARAM', `qty ${String(q)}`);
  assert.equal(lastCode(take(g, who, 'loc_hw', 1)), 'E-DIM-REF-MISSING', '没有水源账户的地点');
  assert.equal(lastCode(take(g, who, '', 1)), 'E-EFF-PARAM');
  assert.equal(lastCode(take(g, who, unit, 1, { holder: '' })), 'E-EFF-PARAM');
  assert.equal(lastCode(take(g, who, unit, 1, { product: 'res_no_such' })), 'E-DIM-REF-MISSING', '产物资源不存在');
  assert.equal(lastCode(take(g, who, unit, 1, { stockResource: 'res_no_such' })), 'E-DIM-REF-MISSING', '水源资源不存在');
  assert.equal(lastCode(take(g, who, unit, 1, { product: SRC })), 'E-EFF-PARAM', '没有登记取用配对的产物（水源资源本身）');
  assert.equal(lastCode(take(g, who, unit, 1, { stockResource: PRODUCT })), 'E-EFF-PARAM', '产物资源当水源');
  const itemId = [...g.engine.registry.idIndex].find(([, k]) => k === 'item')[0];
  assert.equal(lastCode(take(g, who, unit, 1, { holder: itemId })), 'E-LEDGER-HOLDER-NOT-SUBJECT', '取用者必须是账本主体');
  assert.equal(lastCode(take(g, who, unit, 1, { reason: 'verb_no_such' })), 'E-DIM-REF-MISSING', '事由不在动词表');
  assert.deepEqual(g.state, snap, '所有拒绝都不写状态');
  assert.throws(() => avail(g, 'loc_hw'), /no res_mat_potter_clay account/);
});

test('6. 余数进 saveDigest：只改余数，保存摘要变（用现有保存入口）；取水累计在账本的 outflowTotals，本就在摘要里', async () => {
  const { g, who } = await boot('take-digest-');
  const unit = CLAY;
  assert.equal(take(g, who, unit, 1801).ok, true);
  const base = g.save(0).saveDigest;
  const edit = (path, value) => runTransaction(g.engine, g.state, (tx) => writePath(g.state, path, value, tx));
  assert.equal(edit(g.engine.P.stockRemainders(unit, PRODUCT), '2').ok, true);
  assert.notEqual(g.save(1).saveDigest, base, '余数变，摘要变');
  // 存读档复演要经生产流程（take 原语写者，第 3 步）才进日志；本步不伪造日志，复演测试留给第 3 步。
});

test('7. 破坏守恒必红：正常取用后在状态副本里分别改坏，核对必须报对应违例（原状态核对为空）', async () => {
  const { g, who } = await boot('take-break-');
  const unit = CLAY;
  assert.equal(take(g, who, unit, 1801).ok, true); // 整扣 1 m3，余数 1
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const accKey = Object.keys(g.state.accounts[unit].purpose_stock_reserve[SRC])[0];
  const heldKey = Object.keys(g.state.accounts[who].purpose_general[PRODUCT])[0];
  /** @type {(mutate: (s: any) => void) => any[]} */
  const bad = (mutate) => { const s = clone(g.state); mutate(s); return [...conservationCheck(g.engine, s)]; };
  const add = (o, k, d) => { o[k] = String(BigInt(o[k]) + BigInt(d)); };
  const flow = (s) => s.outflowTotals[unit].purpose_stock_reserve[SRC][accKey];
  // A 少扣 1 m3 水源：余额加回 1，去处累计与 outflowTotals 一并减 1（两种资源各自仍平衡，旧核对看不出），只有跨资源核对能报。
  assert.deepEqual(bad((s) => { add(s.accounts[unit].purpose_stock_reserve[SRC], accKey, 1); add(s.ledgerTotals[SRC].sink_take, 'cumulative', -1); add(flow(s), 'cumulative', -1); }), [{ product: PRODUCT, held: '1', issued: '1801' }]);
  // A2 只改余额：旧的单资源核对就报。
  assert.equal(bad((s) => { add(s.accounts[unit].purpose_stock_reserve[SRC], accKey, 1); }).some((v) => v.resource === SRC && BigInt(v.balances) === BigInt(v.net) + 1n), true);
  // A3 只改 outflowTotals（+1）：产物一侧多 4,000、去处累计对不上。
  assert.deepEqual(bad((s) => { add(flow(s), 'cumulative', 1); }), [{ product: PRODUCT, held: '3601', issued: '1801' }, { stockResource: SRC, withdrawn: '2', sunk: '1' }]);
  // B 余数改坏（+1）。
  assert.deepEqual(bad((s) => { add(s.stockRemainders[unit], PRODUCT, 1); }), [{ product: PRODUCT, held: '1802', issued: '1801' }]);
  // D 产物累计改坏：取水来源累计与持有人账户各减 1（单资源仍平衡）。
  assert.deepEqual(bad((s) => { add(s.ledgerTotals[PRODUCT].src_take, 'cumulative', -1); add(s.accounts[who].purpose_general[PRODUCT], heldKey, -1); }), [{ product: PRODUCT, held: '1801', issued: '1800' }]);
  // E 双向：有余数记录没来源累计；有来源累计没余数记录；有流出没有余数记录。
  assert.deepEqual(bad((s) => { delete s.ledgerTotals[PRODUCT].src_take; add(s.accounts[who].purpose_general[PRODUCT], heldKey, -1801); }), [{ product: PRODUCT, problem: 'record-without-issued' }]);
  assert.deepEqual(bad((s) => { delete s.stockRemainders; }), [{ unit, product: PRODUCT, problem: 'outflow-without-remainder' }, { product: PRODUCT, problem: 'issued-without-record' }, { stockResource: SRC, withdrawn: '0', sunk: '1' }]);
  // F 范围与形状：余数 = D、非整数、没登记换算比的产物出现在余数记录里、余数记录所在单元没有水源账户。
  assert.equal(bad((s) => { s.stockRemainders[unit][PRODUCT] = String(D); }).some((v) => v.problem === 'remainder-range'), true);
  assert.equal(bad((s) => { s.stockRemainders[unit][PRODUCT] = '-1'; }).some((v) => v.problem === 'remainder-range'), true);
  assert.equal(bad((s) => { s.stockRemainders[unit].res_coin_civic = '1'; }).some((v) => v.problem === 'unregistered-product' && v.product === 'res_coin_civic'), true);
  assert.equal(bad((s) => { s.stockRemainders.loc_hw = { [PRODUCT]: '0' }; }).some((v) => v.problem === 'stock-account' && v.unit === 'loc_hw'), true);
});

test('7b. 产物批次：随身连续取用并进同一户；放下的批次不再并进去，另开随身的一户', async () => {
  const { g, who } = await boot('take-lot-');
  const unit = CLAY;
  const lots = (product) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === product);
  assert.equal(take(g, who, unit, 10).ok, true);
  assert.equal(take(g, who, unit, 5).ok, true);
  assert.deepEqual(lots(PRODUCT).map((a) => a.balance), [15], '陶土两次取并在一户');
  const water = { stockResource: 'res_mat_water', product: 'res_water' };
  for (const q of [300, 200]) assert.equal(take(g, who, AQUIFERS[0], q, water).ok, true);
  assert.deepEqual(lots(water.product).map((a) => a.balance), [500], '水两次取同样并在一户');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const put = g.submitProposal({ effects: [{ op: 'stow', actor: who, account: lots(PRODUCT)[0].account, qty: 15, direction: 'stowdir_put' }] });
  assert.equal(put.ok, true, JSON.stringify(put));
  assert.equal(take(g, who, unit, 4).ok, true);
  const all = lots(PRODUCT);
  assert.equal(all.length, 2, '放下的一户之外另开随身的一户');
  assert.deepEqual(all.filter((a) => lotSpot(g.engine, g.state, a.account) !== null).map((a) => a.balance), [15], '放下的批次余额不变');
  assert.deepEqual(all.filter((a) => lotSpot(g.engine, g.state, a.account) === null).map((a) => a.balance), [4]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('8. 坏数据加载失败：换算比 D 不是正整数（物品质量、材料密度）、取水来源的产物没有配对水源，开局即抛', async () => {
  // 一件水改 0.3 kg：1 mL 水 0.001 kg ÷ 0.3 不是整数。
  await assert.rejects(bootWith((raw) => { tableOfKind(raw, 'item').rows.item_water.massKg = 0.3; }), /E-DIM-DOMAIN-RANGE|positive integer/);
  // 陶土密度改 1.5：1500 ÷ 1 = 1500，是整数，照常加载（对照：D 合法时不拒，且 D 随数据变）。
  const ok = await bootWith((raw) => { tableOfKind(raw, 'material').rows.mat_potter_clay.density.solid = 1.5; });
  assert.equal(avail(ok.g, CLAY), CLAY_M3 * 1500);
  // 物品组成改成别的材料：取水来源的产物没有配对的水源资源。
  await assert.rejects(bootWith((raw) => { tableOfKind(raw, 'item').rows.item_water.material[0].materialRef = 'mat_soil'; }), /no stock resource pairs/);
});

test('9. 加载期配对：一种水源资源对应两种产物，加载时被拒（D 非正整数见 8）', async () => {
  // res_milk 的物品也改成纯水、0.001 kg：水源资源 res_mat_water 对应两种产物。
  await assert.rejects(bootWith((raw) => {
    tableOfKind(raw, 'item').rows.item_milk.material = [{ group: 'mgroup_body', materialRef: 'mat_water', share: 1 }];
    tableOfKind(raw, 'item').rows.item_milk.massKg = 0.001;
    raw.tableDocs.economyResources.rows.find((r) => r.key === 'res_milk').value.sources.push('src_take');
    raw.tableDocs.economyResources.rows.find((r) => r.key === 'res_milk').value.sources.sort();
  }), /pairs with 2 product resources/);
});

