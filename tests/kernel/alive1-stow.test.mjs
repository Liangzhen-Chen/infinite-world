// ALIVE-1 PR-B0：通用住处存放（落点 spot、原语 stow、动作 act_stow_put / act_stow_pick、化身落脚处住处边）。真实引擎、真实菜单与 g.act，不 mock；数据夹具用 bootRaw 在内存副本里改，仓库文件不动。
// 期望值按规则手算，不抄引擎输出：物品质量取物品行（锅 1.5 kg、陶罐 0.6 kg、干粮 0.2 kg）；开局随身 4.725 kg、承载能力 22.7483 kg（alive1-take 第 8 条手算）；
// 速度系数 = 1 − (比值 − 0.5) ÷ 0.5 × 0.3（比值 > 0.5；alive1-take 第 8 条；比值与曲线插值都按四位定点截断，步速按同样取整手算、全等比较，见 slowSpeed）；一件水 0.25 kg，锅装 12 件、陶罐各 6 件；成本拆分按末份取差：⌊成本 × 拆出 ÷ 总量⌋。
// 化身起始：落脚处是第一个被接受的落脚处（hk_lodges 住处边的标的），随身 1 锅 2 罐（逐件物、hk_carrying 边）、衣服（hk_wearing）、拐杖、干粮 3、铜钱 15。
import { pantryResources, stapleResource } from '../support/newcomer-reserve.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { openAccount, post, lotSpot, transfer } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { loadOf, moveSpeedOf } from '../../server-plugin/rules/body/load.mjs';
import { holdingsOf, holdersOf, openHolding } from '../../server-plugin/rules/social/holdings.mjs';
import { addStatus } from '../../server-plugin/rules/status/status.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { express } from '../support/express.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf, lotCostBasis } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const POT = 'res_cooking_pot';
const JAR = 'res_clay_pot';
const RATION = 'res_ration';
const OATS = 'res_oats';
const WATER = 'res_water';
const BULK_STOCK = 'res_mat_water'; // 存量资源（立方米）：只指向材料，没有物品字段
const LODGE_KIND = 'hk_lodges';
const CARRY = 'hk_carrying';
const personOf = (g) => Object.keys(g.state.created).find((id) => g.state.created[id].kind === 'person');
const snap = (g) => JSON.stringify({ s: g.state, c: clockMinute(g.engine, g.state) });
const posOf = (g, who) => dim(g.engine, g.state, 'person', who, 'pos').value;
const zoneOfWho = (g, who) => zoneAt(g.engine, g.state, posOf(g, who));
const accts = (g, who, resource) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === resource);
const sumOf = (g, who, resource) => accts(g, who, resource).reduce((s, a) => s + a.balance, 0);
const carriedKg = (g, who) => loadOf(g.engine, g.state, who).carriedKg.value;
const speedOf = (g, who) => moveSpeedOf(g.engine, g.state, who, 'gait_walk').value;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

/** 选来历；返回 {化身, 所选落脚处}。originIdx 选出身，lodgeFirst 取第一个被接受的落脚处。 */
function spawn(g, placeIdx = 0, originIdx = 0) {
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  for (let lodge = 0; lodge < a.slots.lodge.length; lodge++) {
    if (g.act({ act: a.act, slots: { species: 0, origin: originIdx, place: placeIdx, lodge } }).ok) return { who: personOf(g), lodge: a.slots.lodge[lodge] };
  }
  throw new Error('no lodge accepted');
}
async function boot(tag, placeIdx = 0, originIdx = 0) {
  const dir = root(tag);
  const g = await init(express.Router(), { saveRoot: dir });
  return { g, dir, ...spawn(g, placeIdx, originIdx) };
}
/** 经真实菜单放下或拿起：goods 取该资源在候选里的第 nth 个（候选与账户串序一一对应，线上只有资源代号）。 */
function stow(g, who, dir, resource, qty = 1, nth = 0) {
  const a = g.menu(who).affordances.find((x) => x.act === `act_stow_${dir}`);
  if (a === undefined) return { ok: false, code: 'NO-MENU' };
  const idx = a.slots.goods.map((r, i) => [r, i]).filter(([r]) => r === resource).map(([, i]) => i)[nth];
  if (idx === undefined) return { ok: false, code: 'NO-CANDIDATE' };
  return g.act({ act: `act_stow_${dir}`, slots: { goods: idx }, numbers: { qty } });
}
/** 开局放在住处的资源：主食与按天备的存货（数据推出，排序）。 */
const HOME_STORES = [stapleResource(), ...pantryResources()].sort();
/** 除开局放在住处的主食与存货外，逐个账户都没有落点；这些各恰一批，落在住处（ALIVE-1，李白 12-01 批甲4、甲5）。 */
function onlyOatsPlaced(g, who, lodge) {
  const stores = HOME_STORES.map((resource) => {
    const lots = accts(g, who, resource);
    assert.equal(lots.length, 1, resource);
    assert.equal(zoneAt(g.engine, g.state, lotSpot(g.engine, g.state, lots[0].account)), lodge, resource);
    return lots[0].account;
  });
  for (const a of accountsOf(g.engine, g.state, who)) if (!stores.includes(a.account)) assert.equal(lotSpot(g.engine, g.state, a.account), null);
}
/** 直接提案（造非法或同提案多效果用）。 */
const stowFx = (who, account, qty, direction) => ({ op: 'stow', actor: who, account, qty, direction });
const acctOf = (g, who, resource, nth = 0) => accts(g, who, resource)[nth].account;
const move = (g, who, to) => { const r = g.submitProposal({ effects: [{ op: 'move', subject: who, to }] }); assert.equal(r.ok, true, JSON.stringify(r)); };
/** 起始之外多给一批货（真实 post，src_genesis 第 0 日窗口内，同开局入账）；返回账户串。 */
function grant(g, who, resource, qty, costBasis) {
  let account = '';
  const r = runTransaction(g.engine, g.state, (tx) => {
    account = openAccount(g.engine, g.state, who, { kind: resource }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty, ...(costBasis === undefined ? {} : { lot: { attrs: { costBasis } } }) }], reason: 'verb_grant' }, tx);
  });
  assert.equal(r.ok, true, JSON.stringify(r));
  return account;
}
/** 手算压慢的步速（米/分钟；比值在 0.5 与 1 之间）：万分位整数，比值 = ⌊负重 ÷ 承载⌋，系数 = 1 − ⌊(比值 − 0.5) × 0.3 ÷ 0.5⌋，步速 = ⌊82.02 × 系数⌋，⌊⌋ 都截到第四位。 */
function slowSpeed(kg, capKg) {
  const ratio = Math.floor((Math.round(kg * 1e4) * 1e4) / Math.round(capKg * 1e4));
  assert.ok(ratio > 5000 && ratio < 10000, `前提：负重比 ${ratio / 1e4} 在 0.5 与 1 之间`);
  const factor = 10000 - Math.floor(((ratio - 5000) * 3000) / 5000);
  return Math.floor((820200 * factor) / 1e4) / 1e4;
}
const waterLots = (g, who) => accts(g, who, WATER).filter((a) => a.balance > 0);
const carriedWater = (g, who) => waterLots(g, who).find((a) => lotSpot(g.engine, g.state, a.account) === null).account;
const placedWater = (g, who) => waterLots(g, who).find((a) => lotSpot(g.engine, g.state, a.account) !== null).account;
/** 水分两处合计：身上的、放着的。 */
const waterAt = (g, who) => waterLots(g, who).reduce((n, a) => { n[lotSpot(g.engine, g.state, a.account) === null ? 'carried' : 'placed'] += a.balance; return n; }, { carried: 0, placed: 0 });
const refused = (r, code) => assert.deepEqual([r.ok, r.code], [false, code], JSON.stringify(r));
/** 可执行菜单里没有这一项（收口四，李白 12-13 批）：这个动作不在菜单里，或它的候选里没有这种货。 */
const unlisted = (r) => assert.ok(r.ok === false && ['NO-MENU', 'NO-CANDIDATE'].includes(r.code), JSON.stringify(r));
/** 「此刻做不了」清单里某个动作各项的原因代号（写者的原拒因）。 */
const blockedWhy = (g, who, act) => g.menu(who).unavailable.filter((u) => u.act === act).map((u) => u.facts.reason);

test('1. 化身选落脚处即得一条 hk_lodges 住处边：恰一条、标的是所选落脚处、条款里没有 rate（不写 0）；开局随身的东西都没有落点', async () => {
  const { g, who, lodge } = await boot('stow-lodge-');
  const edges = holdingsOf(g.engine, g.state, who, LODGE_KIND);
  assert.equal(edges.length, 1);
  assert.equal(edges[0].subject, lodge);
  assert.equal(Object.hasOwn(edges[0].terms, 'rate'), false);
  assert.equal(zoneOfWho(g, who), lodge, '前提：化身落在所选落脚处这一栋里');
  onlyOatsPlaced(g, who, lodge);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('2. 放下锅与陶罐：随身重量恰降它们的质量（1.5、1.2 kg），重物压慢的步速恢复，拿起后重量与步速都回到原值；每次 1 分钟；逐件物 hk_carrying 放下即关、拿起即重开；账本守恒；落点是化身当时那一格', async () => {
  const { g, who, lodge } = await boot('stow-load-');
  assert.equal(carriedKg(g, who), 4.725, '前提：开局 4.725 kg（alive1-take 第 8 条）');
  // 造一个被压慢的前提：真实 post 再入账 40 份干粮（0.2 kg 每份 = 8 kg），随身 4.725 + 8 = 12.725 kg，比值 12.725 ÷ 22.7483 = 0.5594 > 0.5。
  const ration = acctOf(g, who, RATION);
  assert.equal(runTransaction(g.engine, g.state, (tx) => post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: RATION, qty: 40 }, { account: ration, delta: 40 }], reason: 'verb_grant' }, tx)).ok, true);
  assert.ok(near(carriedKg(g, who), 12.725));
  assert.equal(speedOf(g, who), slowSpeed(12.725, 22.7483), '压慢的步速');
  const pot = acctOf(g, who, POT);
  const potId = pot.split('/').pop().replace('lot_i_', '');
  const pos = posOf(g, who);
  let t = clockMinute(g.engine, g.state);
  let r = stow(g, who, 'put', POT);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.advancedMinutes, 1);
  assert.equal(clockMinute(g.engine, g.state) - t, 1);
  assert.ok(near(carriedKg(g, who), 12.725 - 1.5), '放下锅，随身恰降 1.5 kg');
  assert.deepEqual({ ...lotSpot(g.engine, g.state, pot) }, { w: pos.w, x: pos.x, y: pos.y, z: pos.z, coarse: pos.coarse });
  assert.equal(holdersOf(g.engine, g.state, potId, CARRY).length, 0, '放下即关 hk_carrying');
  for (const nth of [0, 1]) { t = clockMinute(g.engine, g.state); r = stow(g, who, 'put', JAR); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(clockMinute(g.engine, g.state) - t, 1); }
  assert.ok(near(carriedKg(g, who), 12.725 - 2.7), '锅、两罐共 2.7 kg');
  assert.equal(speedOf(g, who), 82.02, '10.025 ÷ 22.7483 = 0.4407 < 0.5，系数 1：步速恢复');
  assert.equal(holdingsOf(g.engine, g.state, who, CARRY).length, 0);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 拿起：重量、步速、边都回来。
  for (const res of [POT, JAR, JAR]) { t = clockMinute(g.engine, g.state); r = stow(g, who, 'pick', res); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.advancedMinutes, 1); assert.equal(clockMinute(g.engine, g.state) - t, 1); }
  assert.ok(near(carriedKg(g, who), 12.725));
  // 开局已成年，承载能力不再随时间变（22.7483），仍按此刻的承载能力重算系数。
  const capNow = loadOf(g.engine, g.state, who).loadCapacityKg.value;
  assert.equal(speedOf(g, who), slowSpeed(12.725, capNow), '拿起后又被压慢');
  assert.equal(holdersOf(g.engine, g.state, potId, CARRY).length, 1);
  assert.equal(holdingsOf(g.engine, g.state, who, CARRY).length, 3);
  onlyOatsPlaced(g, who, lodge);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('3. 放下与拿起的地点（李白 12-06 批）：放下在任意可达的所在地点，落点记当前格、物主不变；拿起只能在放着的那一格', async () => {
  const { g, who, lodge } = await boot('stow-home-');
  const well = 'bld_well_bs';
  assert.ok(g.engine.bake.placeTree.ancestorsOf(well).includes('loc_bs'), '前提：水井在 loc_bs 之内');
  // 在落脚处放下锅。
  assert.equal(stow(g, who, 'put', POT).ok, true);
  // 去水井（既不是住处，旧口径放不下）：罐放得下，落点是水井这一格，物主仍是自己；锅放在落脚处，这里拿不起。
  move(g, who, well);
  assert.equal(zoneOfWho(g, who), well);
  let before = snap(g);
  // 收口四（李白 12-13 批）：放在别处的不进拿起候选；同一件事直接交存放写者，照原样被拒。
  unlisted(stow(g, who, 'pick', POT));
  refused(g.submitProposal({ effects: [stowFx(who, acctOf(g, who, POT), 1, 'stowdir_pick')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), before);
  assert.equal(stow(g, who, 'put', JAR).ok, true, '任意可达地点都能放下');
  const placed = accts(g, who, JAR).filter((a) => lotSpot(g.engine, g.state, a.account) !== null);
  assert.equal(placed.length, 1);
  assert.equal(zoneAt(g.engine, g.state, lotSpot(g.engine, g.state, placed[0].account)), well);
  // 回落脚处：水井放着的罐拿不起，自己的锅拿得起；回水井罐拿得起。
  move(g, who, lodge);
  before = snap(g);
  unlisted(stow(g, who, 'pick', JAR));
  refused(g.submitProposal({ effects: [stowFx(who, placed[0].account, 1, 'stowdir_pick')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), before);
  assert.equal(stow(g, who, 'pick', POT).ok, true);
  move(g, who, well);
  assert.equal(stow(g, who, 'pick', JAR).ok, true, '陶罐放在水井这一格，在这里拿得起');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('4. 睡着、能力不够、别人的账户、数量超过余额、空账户、非实物：各自被拒，状态与时钟不变。清醒与能力是 E-ACT-CAPACITY，世界状态上的拒绝是 E-ACT-PRECONDITION', async () => {
  // 睡着：加一个只压清醒的状态行（sfam_sleep），经生产的状态写者 addStatus。
  const id = 'status_test_sfam_sleep';
  const gs = bootRaw((raw) => { tableOfKind(raw, 'status').rows[id] = { family: 'sfam_sleep', basis: '测试副本' }; }, root('stow-sleep-'));
  const s = spawn(gs);
  assert.equal(stow(gs, s.who, 'put', POT).ok, true, '前提：醒着时放得下');
  assert.equal(stow(gs, s.who, 'pick', POT).ok, true);
  assert.equal(runTransaction(gs.engine, gs.state, (tx) => addStatus(gs.engine, gs.state, s.who, 'inst_1', id, tx)).ok, true);
  let before = snap(gs);
  refused(gs.submitProposal({ effects: [stowFx(s.who, acctOf(gs, s.who, POT), 1, 'stowdir_put')] }), 'E-ACT-CAPACITY');
  assert.equal(snap(gs), before);
  // 能力不够：身体图里手的能力贡献改成 0（醒着，但操作不了）。
  const gc = bootRaw((raw) => { for (const row of Object.values(tableOfKind(raw, 'body_plan').rows)) for (const p of row.parts) if (p.contributes.cap_manipulation !== undefined) p.contributes.cap_manipulation = 0; }, root('stow-hand-'));
  const c = spawn(gc);
  before = snap(gc);
  refused(gc.submitProposal({ effects: [stowFx(c.who, acctOf(gc, c.who, POT), 1, 'stowdir_put')] }), 'E-ACT-CAPACITY');
  assert.equal(snap(gc), before);
  // 别人的账户、超过余额、空账户、不是实物、未知方向。
  const { g, who } = await boot('stow-refuse-');
  const other = [...g.engine.registry.idIndex].find(([pid, k]) => k === 'person' && pid !== who)[0];
  const theirs = runTransaction(g.engine, g.state, (tx) => { const a = openAccount(g.engine, g.state, other, { kind: JAR }, 'purpose_general', tx); post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: JAR, qty: 1 }, { account: a, delta: 1 }], reason: 'verb_grant' }, tx); });
  assert.equal(theirs.ok, true, JSON.stringify(theirs));
  const otherAcct = accountsOf(g.engine, g.state, other).find((a) => a.resource === JAR).account;
  let empty = '';
  assert.equal(runTransaction(g.engine, g.state, (tx) => { empty = openAccount(g.engine, g.state, who, { kind: JAR }, 'purpose_general', tx); }).ok, true);
  assert.equal(Object(Object(Object(Object(g.engine.vocab).families).resource).entries)[BULK_STOCK].item, undefined, '前提：这种资源没有物品字段，不是实物');
  const abstract = grant(g, who, BULK_STOCK, 1);
  before = snap(g);
  refused(g.submitProposal({ effects: [stowFx(who, empty, 1, 'stowdir_put')] }), 'E-ACT-PRECONDITION'); // 开了户但一件也没有
  refused(g.submitProposal({ effects: [stowFx(who, abstract, 1, 'stowdir_put')] }), 'E-ACT-PRECONDITION'); // 不是实物
  refused(g.submitProposal({ effects: [stowFx(who, otherAcct, 1, 'stowdir_put')] }), 'E-ACT-PRECONDITION');
  refused(g.submitProposal({ effects: [stowFx(who, acctOf(g, who, RATION), 4, 'stowdir_put')] }), 'E-ACT-PRECONDITION'); // 只有 3 份
  refused(g.submitProposal({ effects: [stowFx(who, `${who}/purpose_general/${JAR}/lot_nope`, 1, 'stowdir_put')] }), 'E-ACT-PRECONDITION'); // 没开户
  refused(g.submitProposal({ effects: [stowFx(who, acctOf(g, who, JAR), 0, 'stowdir_put')] }), 'E-EFF-PARAM');
  refused(g.submitProposal({ effects: [stowFx(who, acctOf(g, who, JAR), 1, 'stowdir_nope')] }), 'E-EFF-PARAM');
  refused(g.submitProposal({ effects: [stowFx(who, 'not-an-account', 1, 'stowdir_put')] }), 'E-EFF-PARAM');
  assert.equal(snap(g), before);
  // 已放下的再放、没放下的拿起：拒。
  assert.equal(stow(g, who, 'put', POT).ok, true);
  before = snap(g);
  refused(g.submitProposal({ effects: [stowFx(who, acctOf(g, who, POT), 1, 'stowdir_put')] }), 'E-ACT-PRECONDITION');
  refused(g.submitProposal({ effects: [stowFx(who, acctOf(g, who, JAR), 1, 'stowdir_pick')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), before);
});

test('5. 放下的容器不再盛水（take 没地方；人在井边）：只放锅则取量 = 两罐 6 + 6 = 12 件；全放下则被拒；装了水的容器连水放下、拿起，取来的水本身不能散放、没处装时单独拿不起；拿起后又能装', async () => {
  const { g, who } = await boot('stow-take-');
  const point = 'bld_well_bs';
  // 取用必须到场（李白 12-11 收口三裁定 a）：先用真实的步行原语走到井边，下面的放下、取水、拿起都在井边做（放下拿起不挑地点）。
  const walkToWell = (/** @type {any} */ world, /** @type {string} */ id) => { const walked = world.submitProposal({ effects: [{ op: 'walk', actor: id, place: point }] }); assert.equal(walked.ok, true, JSON.stringify(walked)); };
  walkToWell(g, who);
  const takeIt = () => { const m = g.menu(who).affordances.find((a) => a.act === 'act_take_stock'); return g.act({ act: 'act_take_stock', slots: { point: m.slots.point.indexOf(point), stock: m.slots.stock.indexOf('mat_water'), method: 0 }, numbers: { minutes: 1 } }); };
  assert.equal(stow(g, who, 'put', POT).ok, true);
  let r = takeIt();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(sumOf(g, who, WATER), 3000, '锅放下了：两只罐各 1500 件');
  // 装着水的逐件罐连水一起放下：同一落点、不计随身负重；水账户本身不能散放。
  const kg = carriedKg(g, who);
  const jar = acctOf(g, who, JAR);
  assert.equal(g.submitProposal({ effects: [stowFx(who, jar, 1, 'stowdir_put')] }).ok, true);
  assert.deepEqual(waterAt(g, who), { carried: 1500, placed: 1500 }, '罐里的 1500 件跟着罐走');
  assert.equal(zoneAt(g.engine, g.state, lotSpot(g.engine, g.state, placedWater(g, who))), zoneAt(g.engine, g.state, lotSpot(g.engine, g.state, jar)), '水与罐同一落点');
  assert.ok(near(carriedKg(g, who), kg - 0.6 - 1.5), '罐 0.6 kg、水 1.5 kg 都不再算随身');
  const before = snap(g);
  refused(g.submitProposal({ effects: [stowFx(who, carriedWater(g, who), 12, 'stowdir_put')] }), 'E-ACT-PRECONDITION');
  // 身上剩的一只罐是满的：单拿地上的水没处装。
  refused(g.submitProposal({ effects: [stowFx(who, placedWater(g, who), 1, 'stowdir_pick')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), before);
  // 按装载次序这 1500 件算在先放下的锅里（锅排在罐前）：拿起罐是空的，水留在原处；再单独拿水装得进。
  assert.equal(g.submitProposal({ effects: [stowFx(who, jar, 1, 'stowdir_pick')] }).ok, true);
  assert.deepEqual(waterAt(g, who), { carried: 1500, placed: 1500 }, '空罐拿起来，水还在原处');
  assert.equal(g.submitProposal({ effects: [stowFx(who, placedWater(g, who), 1500, 'stowdir_pick')] }).ok, true);
  assert.deepEqual(waterAt(g, who), { carried: 3000, placed: 0 });
  assert.ok(near(carriedKg(g, who), kg));
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 锅拿起来：又有 12 件的地方。
  assert.equal(stow(g, who, 'pick', POT).ok, true);
  r = takeIt();
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(sumOf(g, who, WATER), 6000);
  // 装满的锅：连锅里的 3000 件一起放下、再拿起（按装载次序水本来就在锅里，拿锅连水带起）。
  assert.equal(stow(g, who, 'put', POT).ok, true);
  assert.deepEqual(waterAt(g, who), { carried: 3000, placed: 3000 });
  assert.equal(stow(g, who, 'pick', POT).ok, true);
  assert.deepEqual(waterAt(g, who), { carried: 6000, placed: 0 });
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 重开一局：三件容器全放下后取水被拒。
  const b = await boot('stow-take2-');
  walkToWell(b.g, b.who);
  for (const res of [POT, JAR, JAR]) assert.equal(stow(b.g, b.who, 'put', res).ok, true);
  // 收口四（李白 12-13 批）：没有容器，取水不进可执行菜单，「此刻做不了」里带取用写者的原因；同一件事直接交取用写者，照原样被拒。
  const mm = b.g.menu(b.who).affordances.find((a) => a.act === 'act_take_stock');
  assert.equal(mm?.slots.stock.includes('mat_water') ?? false, false, '没有容器：取水不进可执行菜单');
  assert.ok(blockedWhy(b.g, b.who, 'act_take_stock').includes('why_no_container'), JSON.stringify(b.g.menu(b.who).unavailable));
  const snapBefore = snap(b.g);
  refused(b.g.submitProposal({ effects: [{ op: 'take', actor: b.who, place: point, stock: 'mat_water', method: 'hmethod_draw_liquid', effortMinutes: 1 }] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(b.g), snapBefore);
  assert.deepEqual(conservationCheck(b.g.engine, b.g.state), []);
  // 散货容器走同一装载规则：逐件容器都放下后，另给 2 只散货罐取水 1500 × 2，两只都有水：放一只带走一只的水，放两只水全走；没装水的散货罐放得下。
  const full = await boot('stow-bulk-full-');
  walkToWell(full.g, full.who);
  for (const res of [POT, JAR, JAR]) assert.equal(stow(full.g, full.who, 'put', res).ok, true);
  grant(full.g, full.who, JAR, 2);
  const fm = full.g.menu(full.who).affordances.find((a) => a.act === 'act_take_stock');
  assert.equal(full.g.act({ act: 'act_take_stock', slots: { point: fm.slots.point.indexOf(point), stock: fm.slots.stock.indexOf('mat_water'), method: 0 }, numbers: { minutes: 1 } }).ok, true);
  assert.equal(sumOf(full.g, full.who, WATER), 3000, '两只散货罐各 1500 件');
  // 装过一次水的散货罐成了用过的单件（rules/item/wear.mjs）。
  const used = accts(full.g, full.who, JAR).filter((x) => x.balance > 0 && lotSpot(full.g.engine, full.g.state, x.account) === null).map((x) => x.account);
  assert.equal(used.length, 2);
  assert.equal(full.g.submitProposal({ effects: [stowFx(full.who, used[0], 1, 'stowdir_put')] }).ok, true);
  assert.deepEqual(waterAt(full.g, full.who), { carried: 1500, placed: 1500 });
  assert.equal(full.g.submitProposal({ effects: [stowFx(full.who, used[1], 1, 'stowdir_put')] }).ok, true);
  assert.deepEqual(waterAt(full.g, full.who), { carried: 0, placed: 3000 });
  // 手上没有容器了：地上的水单独拿不起。
  const bare = snap(full.g);
  refused(full.g.submitProposal({ effects: [stowFx(full.who, placedWater(full.g, full.who), 1, 'stowdir_pick')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(full.g), bare);
  // 同处还放着先前的空锅空罐，按装载次序水算在它们里面：拿起后放下的那只是空的，水再单独拿。
  assert.equal(full.g.submitProposal({ effects: [stowFx(full.who, used[0], 1, 'stowdir_pick')] }).ok, true);
  assert.deepEqual(waterAt(full.g, full.who), { carried: 0, placed: 3000 });
  const lot = waterLots(full.g, full.who).find((x) => x.balance >= 1500).account;
  assert.equal(full.g.submitProposal({ effects: [stowFx(full.who, lot, 1500, 'stowdir_pick')] }).ok, true);
  assert.deepEqual(waterAt(full.g, full.who), { carried: 1500, placed: 1500 });
  assert.deepEqual(conservationCheck(full.g.engine, full.g.state), []);
  // 还没用过的散货罐（一户两只）：真实 post 直接给水，装进两只里，放一只带走一只的水。
  const bulk = await boot('stow-bulk-new-');
  for (const res of [POT, JAR, JAR]) assert.equal(stow(bulk.g, bulk.who, 'put', res).ok, true);
  const jars = grant(bulk.g, bulk.who, JAR, 2);
  assert.equal(runTransaction(bulk.g.engine, bulk.g.state, (tx) => {
    const account = openAccount(bulk.g.engine, bulk.g.state, bulk.who, { kind: WATER }, 'purpose_general', tx);
    post(bulk.g.engine, bulk.g.state, { legs: [{ source: 'src_take', resource: WATER, qty: 3000 }, { account, delta: 3000 }], reason: 'verb_take' }, tx);
  }).ok, true);
  // 直给的水没有取用记录，守恒检查对它的结论放下前后一字不变。
  const issued = conservationCheck(bulk.g.engine, bulk.g.state);
  assert.equal(bulk.g.submitProposal({ effects: [stowFx(bulk.who, jars, 1, 'stowdir_put')] }).ok, true);
  assert.deepEqual(waterAt(bulk.g, bulk.who), { carried: 1500, placed: 1500 });
  assert.equal(bulk.g.submitProposal({ effects: [stowFx(bulk.who, jars, 1, 'stowdir_put')] }).ok, true);
  assert.deepEqual(waterAt(bulk.g, bulk.who), { carried: 0, placed: 3000 });
  assert.deepEqual(conservationCheck(bulk.g.engine, bulk.g.state), issued);
  const dry = await boot('stow-bulk-dry-');
  assert.equal(dry.g.submitProposal({ effects: [stowFx(dry.who, grant(dry.g, dry.who, JAR, 2), 1, 'stowdir_put')] }).ok, true);
});

test('6. 穿在身上、装在别的容器里、里头有东西的容器：不能放下（还没有脱下、取出、倒空的动作，勘误欠着）', async () => {
  // 穿着的衣服。
  const { g, who } = await boot('stow-worn-');
  let before = snap(g);
  // 收口四（李白 12-13 批）：正穿着的不进放下候选；同一件事直接交存放写者，照原样被拒。
  unlisted(stow(g, who, 'put', 'res_clothes'));
  refused(g.submitProposal({ effects: [stowFx(who, acctOf(g, who, 'res_clothes'), 1, 'stowdir_put')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), before);
  // 持有边里有东西：给锅开一条 hk_containing（锅 → 罐），锅不空，不能放下；罐被装在锅里，也不能放下。
  const pot = acctOf(g, who, POT).split('/').pop().replace('lot_i_', '');
  const jar = acctOf(g, who, JAR, 0).split('/').pop().replace('lot_i_', '');
  assert.equal(runTransaction(g.engine, g.state, (tx) => { openHolding(g.engine, g.state, { kind: 'hk_containing', holder: pot, subject: jar, terms: {} }, tx); }).ok, true);
  assert.equal(holdersOf(g.engine, g.state, jar, 'hk_containing').length, 1);
  before = snap(g);
  refused(g.submitProposal({ effects: [stowFx(who, acctOf(g, who, POT), 1, 'stowdir_put')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), before);
  // 装在随身包里的东西：换一个出身（带包），起始物里装进包的不能放下。
  const g0 = await init(express.Router(), { saveRoot: root('stow-packed0-') });
  const origins = g0.menu(null).affordances[0].slots.origin.length;
  let found = 0;
  for (let o = 0; o < origins && found === 0; o++) {
    const x = await boot(`stow-packed-${o}-`, 0, o);
    const accounts = accountsOf(x.g.engine, x.g.state, x.who);
    const account = accounts.find((a) => a.key.startsWith('lot_i_') && holdersOf(x.g.engine, x.g.state, a.key.slice('lot_i_'.length), 'hk_containing').length > 0);
    if (account === undefined) continue;
    found += 1;
    assert.ok(account !== undefined && account.balance === 1, '前提：装在包里的逐件物');
    const b4 = snap(x.g);
    refused(x.g.submitProposal({ effects: [stowFx(x.who, account.account, 1, 'stowdir_put')] }), 'E-ACT-PRECONDITION');
    assert.equal(snap(x.g), b4);
  }
  assert.equal(found, 1, '前提：至少有一个出身把东西装进了随身包');
});

test('7. 账本批次：整个账户放下在原账户上改落点（成本原值不动、不留空账户）；一部分放下新开批次、成本按末份取差拆（7 份成本 100：放 3 份得 ⌊100×3÷7⌋ = 42，余 58）；落点不同的批次不并；拿起一部分同样拆；转账拒绝落点有值的批次', async () => {
  const { g, who } = await boot('stow-lot-');
  const acct = grant(g, who, RATION, 7, 100);
  const n0 = accts(g, who, RATION).length;
  assert.equal(lotCostBasis(g.engine, g.state, acct).value, 100);
  const total = () => sumOf(g, who, RATION);
  const cost = () => accts(g, who, RATION).reduce((s, a) => s + (lotCostBasis(g.engine, g.state, a.account).value ?? 0), 0);
  const base = sumOf(g, who, RATION) - 7; // 开局 3 份成本未知
  // 放 3 份：新开批次。
  const idx = (res) => g.menu(who).affordances.find((a) => a.act === 'act_stow_put').slots.goods.map((r, i) => [r, i]).filter(([r]) => r === res).map(([, i]) => i);
  const rations = idx(RATION);
  const sevenIdx = rations[accts(g, who, RATION).findIndex((a) => a.account === acct)];
  let r = g.act({ act: 'act_stow_put', slots: { goods: sevenIdx }, numbers: { qty: 3 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(accts(g, who, RATION).length, n0 + 1, '部分放下新开一个批次');
  const moved = accts(g, who, RATION).filter((a) => lotSpot(g.engine, g.state, a.account) !== null);
  assert.equal(moved.length, 1);
  assert.equal(moved[0].balance, 3);
  assert.equal(lotCostBasis(g.engine, g.state, moved[0].account).value, 42);
  assert.equal(lotCostBasis(g.engine, g.state, acct).value, 58);
  assert.equal(lotSpot(g.engine, g.state, acct), null);
  assert.equal(total(), base + 7);
  assert.equal(cost(), 100);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 把剩下的 4 份整个放下（收口二不变量二，李白 12-11 批改准）：这一处已有同种的那一批，并进去——不开新账户，并成 7 份、成本 42 + 58 = 100，落点还是原来那一格；腾空的原账户不留落点。
  const nBefore = accts(g, who, RATION).length;
  const spotBefore = lotSpot(g.engine, g.state, moved[0].account);
  r = stow(g, who, 'put', RATION, 4, accts(g, who, RATION).filter((a) => a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null).findIndex((a) => a.account === acct));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(accts(g, who, RATION).length, nBefore, '整账户放下不新开账户');
  assert.deepEqual(accts(g, who, RATION).filter((a) => a.balance > 0 && lotSpot(g.engine, g.state, a.account) !== null).map((a) => [a.account, a.balance]), [[moved[0].account, 7]], '同一处同种只一批');
  assert.deepEqual(lotSpot(g.engine, g.state, moved[0].account), spotBefore, '并进原来那一堆，落点不变');
  assert.equal(lotCostBasis(g.engine, g.state, moved[0].account).value, 100);
  assert.equal(accts(g, who, RATION).find((a) => a.account === acct).balance, 0);
  assert.equal(lotSpot(g.engine, g.state, acct), null);
  assert.equal(cost(), 100);
  // 拿起 2 份（放着的那一批 7 份）：成本按末份取差拆，拿走 ⌊100×2÷7⌋ = 28、原批余 72；拿起的并进随身那一批开局干粮（成本未知）：随身只一批、base + 2 份、成本未知（任一方未知即未知，不当零）。
  const putDown = accts(g, who, RATION).filter((a) => lotSpot(g.engine, g.state, a.account) !== null && a.balance > 0);
  const sevenIdx2 = putDown.findIndex((a) => a.balance === 7);
  r = stow(g, who, 'pick', RATION, 2, sevenIdx2);
  assert.equal(r.ok, true, JSON.stringify(r));
  const carried = accts(g, who, RATION).filter((a) => lotSpot(g.engine, g.state, a.account) === null && a.balance > 0);
  assert.equal(carried.length, 1, '随身同种只一批');
  assert.equal(carried[0].balance, base + 2);
  assert.equal(lotCostBasis(g.engine, g.state, carried[0].account).known, false);
  assert.equal(accts(g, who, RATION).find((a) => a.account === moved[0].account).balance, 5, '放着的那批余 5 份');
  assert.equal(lotCostBasis(g.engine, g.state, moved[0].account).value, 72);
  assert.equal(lotSpot(g.engine, g.state, moved[0].account) !== null, true);
  assert.equal(cost(), 72);
  assert.equal(total(), base + 7);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  // 落点不同的批次不合并：往有落点的批次里 post 一个不带落点的入账腿被拒；往随身批次里 post 一个落到别处的批次腿被拒（留 2 份，部分改落点）。
  const mv = (legs) => runTransaction(g.engine, g.state, (tx) => post(g.engine, g.state, { legs, reason: 'verb_transfer' }, tx));
  const putAcct = moved[0].account;
  let b4 = snap(g);
  assert.equal(mv([{ source: 'src_genesis', resource: RATION, qty: 1 }, { account: putAcct, delta: 1 }]).ok, false, '平白入账并进有落点的批次：拒');
  assert.equal(snap(g), b4);
  const here = { ...lotSpot(g.engine, g.state, putAcct) };
  const elsewhere = { ...here, x: here.x + 1 };
  const carriedAcct = carried[0].account;
  const key = carriedAcct.split('/').pop();
  assert.equal(mv([{ account: carriedAcct, delta: -1 }, { account: carriedAcct, delta: 1, lot: { splitFrom: key, spot: elsewhere } }]).ok, false, '一份留着随身、一份落到别处却同账户：拒');
  assert.equal(snap(g), b4);
  // 落点形状按登记的 struct:pos 核：缺字段、多字段、类型不对、非整数都拒，状态不变；同样的腿给合法落点则成功（对照）。
  const whole = (spot) => mv([{ account: carriedAcct, delta: -carried[0].balance }, { account: carriedAcct, delta: carried[0].balance, lot: { splitFrom: key, spot } }]);
  const { coarse: _coarse, ...noCoarse } = here;
  for (const bad of [noCoarse, { ...here, extra: 1 }, { ...here, coarse: 1 }, { ...here, x: 0.5 }, 'here']) {
    const r2 = whole(bad);
    assert.deepEqual([r2.ok, r2.code], [false, 'E-DIM-STRUCT-FIELD'], JSON.stringify(bad));
    assert.equal(snap(g), b4);
  }
  assert.equal(whole(elsewhere).ok, true, '对照：同样的腿、合法的落点成功');
  assert.equal(whole(null).ok, true, '清回随身');
  assert.equal(lotSpot(g.engine, g.state, carriedAcct), null);
  // 转账：放着的批次一律不转（出或入）。
  const other = [...g.engine.registry.idIndex].find(([pid, k]) => k === 'person' && pid !== who)[0];
  let to = '';
  assert.equal(runTransaction(g.engine, g.state, (tx) => { to = openAccount(g.engine, g.state, other, { kind: RATION }, 'purpose_general', tx); }).ok, true);
  b4 = snap(g);
  refused(g.submitProposal({ effects: [{ op: 'transfer', from: putAcct, to, qty: 1 }] }), 'E-ACT-PRECONDITION');
  refused(g.submitProposal({ effects: [{ op: 'transfer', from: carriedAcct, to: putAcct, qty: 1 }] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), b4);
  // 内核入口 transfer() 本身同样拒（原语写者与 kernelApi 都经它）。
  b4 = snap(g);
  assert.equal(runTransaction(g.engine, g.state, (tx) => { transfer(g.engine, g.state, { from: putAcct, to, resource: RATION, qty: 1, reason: 'verb_transfer' }, tx); }).ok, false);
  assert.equal(snap(g), b4);
});

// PR #72 修复轮 1：异族审阅给出的 6 个反例（2a、2b、3a、3b、4a、4b），照原样走真实 post。
async function lotWorld(tag) {
  const { g, who } = await boot(tag);
  const here = { ...posOf(g, who) };
  const spot = (dx) => ({ ...here, x: here.x + dx });
  const keyOf = (account) => account.split('/').pop();
  const mv = (legs) => runTransaction(g.engine, g.state, (tx) => post(g.engine, g.state, { legs, reason: 'verb_transfer' }, tx));
  const open = () => { let a = ''; assert.equal(runTransaction(g.engine, g.state, (tx) => { a = openAccount(g.engine, g.state, who, { kind: RATION }, 'purpose_general', tx); }).ok, true); return a; };
  const putAt = (account, qty, at) => assert.equal(mv([{ account, delta: -qty }, { account, delta: qty, lot: { splitFrom: keyOf(account), spot: at } }]).ok, true);
  const costOf = (account) => { const c = lotCostBasis(g.engine, g.state, account); return c.known ? c.value : null; };
  return { g, who, spot, keyOf, mv, open, putAt, costOf };
}
const genesis = (qty) => ({ source: 'src_genesis', resource: RATION, qty });
const eaten = (qty) => ({ sink: 'sink_consume', resource: RATION, qty });

test('7b. 同一目标账户有多条拆批入账腿：各拿各的那份，成本守恒（2a）；继承的落点不同即拒、状态不变（2b）', async () => {
  const { g, who, spot, keyOf, mv, open, putAt, costOf } = await lotWorld('stow-multi-');
  // 2a：10 件成本 100，出 6 件，分两腿 2 + 4 进同一账户：20 + 40 = 60，余 40，合计仍是 100。
  const a = grant(g, who, RATION, 10, 100);
  const b = open();
  assert.equal(mv([{ account: a, delta: -6 }, { account: b, delta: 2, lot: { splitFrom: keyOf(a), spot: spot(1) } }, { account: b, delta: 4, lot: { splitFrom: keyOf(a), spot: spot(1) } }]).ok, true);
  assert.deepEqual([costOf(a), costOf(b)], [40, 60]);
  assert.deepEqual({ ...lotSpot(g.engine, g.state, b) }, spot(1));
  // 2b：两批各 2 件、落点不同，不写 spot（各自继承）进同一空账户：K-3 拒。
  const a1 = grant(g, who, RATION, 2, 10);
  const a2 = grant(g, who, RATION, 2, 10);
  putAt(a1, 2, spot(1));
  putAt(a2, 2, spot(2));
  const b2 = open();
  const into = (x, y) => mv([{ account: x, delta: -2 }, { account: y, delta: -2 }, { account: b2, delta: 2, lot: { splitFrom: keyOf(x) } }, { account: b2, delta: 2, lot: { splitFrom: keyOf(y) } }]);
  const before = snap(g);
  for (const [x, y] of [[a1, a2], [a2, a1]]) refused(into(x, y), 'E-DIM-STRUCT-FIELD');
  assert.equal(snap(g), before);
  // 对照：落点相同就能并，成本 10 + 10 = 20。
  putAt(a2, 2, spot(1));
  assert.equal(into(a1, a2).ok, true);
  assert.deepEqual([costOf(b2), { ...lotSpot(g.engine, g.state, b2) }], [20, spot(1)]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('7c. 清空的账户不影响后来入账的已知成本：跨事务（3a）、同一笔先出后入（3b）都保留 50；账户里真有成本未知的货时，合并后仍是未知', async () => {
  const { g, who, spot, mv, putAt, costOf } = await lotWorld('stow-refill-');
  const refill = { delta: 2, lot: { attrs: { costBasis: 50 } } };
  // 3a：成本未知的 3 件放下、吃光，再入 2 件成本 50。
  const c = grant(g, who, RATION, 3);
  putAt(c, 3, spot(1));
  assert.equal(mv([{ account: c, delta: -3 }, eaten(3)]).ok, true);
  assert.equal(mv([genesis(2), { account: c, ...refill }]).ok, true);
  assert.deepEqual([costOf(c), lotSpot(g.engine, g.state, c)], [50, null]);
  // 3b：同一笔里成本未知的 3 件全出，同时入 2 件成本 50；批次有没有属性记录（放下过就有）都一样。
  for (const placed of [false, true]) {
    const d = grant(g, who, RATION, 3);
    if (placed) putAt(d, 3, spot(1));
    assert.equal(mv([{ account: d, delta: -3 }, eaten(3), genesis(2), { account: d, ...refill }]).ok, true);
    assert.deepEqual([costOf(d), lotSpot(g.engine, g.state, d)], [50, null], `placed ${placed}`);
  }
  // 对照：没清空（留 1 件成本未知），合并后是未知，不当 0。
  const kept = grant(g, who, RATION, 3);
  assert.equal(mv([{ account: kept, delta: -2 }, eaten(2), genesis(2), { account: kept, ...refill }]).ok, true);
  assert.equal(costOf(kept), null);
  // 对照：清空后同一笔里落进两条腿，一条成本未知、一条 50，不论先后，合并后都是未知。
  for (const unknownFirst of [true, false]) {
    const e = grant(g, who, RATION, 3);
    const legs = [{ account: e, delta: 1 }, { account: e, ...refill }];
    if (!unknownFirst) legs.reverse();
    assert.equal(mv([{ account: e, delta: -3 }, eaten(3), genesis(3), ...legs]).ok, true);
    assert.equal(costOf(e), null, `unknownFirst ${unknownFirst}`);
  }
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('7d. 同一笔里动用刚入账的货（出账总量超过出账前余额）即拒：不抹掉留存货的落点（4a），不凭空多出成本（4b）', async () => {
  const { g, who, spot, keyOf, mv, open, putAt, costOf } = await lotWorld('stow-overdraw-');
  const d = grant(g, who, RATION, 1, 100);
  putAt(d, 1, spot(1));
  const e = grant(g, who, RATION, 1, 100);
  const u = grant(g, who, RATION, 1); // 成本未知的批次同样拒
  const f = open();
  const before = snap(g);
  refused(mv([genesis(2), { account: d, delta: 2 }, { account: d, delta: -2 }, eaten(2)]), 'E-LEDGER-NEGATIVE');
  refused(mv([genesis(2), { account: e, delta: 2 }, { account: e, delta: -3 }, { account: f, delta: 2, lot: { splitFrom: keyOf(e) } }, eaten(1)]), 'E-LEDGER-NEGATIVE');
  refused(mv([genesis(2), { account: u, delta: 2 }, { account: u, delta: -2 }, eaten(2)]), 'E-LEDGER-NEGATIVE');
  assert.equal(snap(g), before);
  assert.deepEqual([{ ...lotSpot(g.engine, g.state, d) }, costOf(d), costOf(e)], [spot(1), 100, 100]);
  // 对照：出账总量等于出账前余额的整户改落点照常成功。
  putAt(e, 1, spot(2));
  assert.deepEqual([{ ...lotSpot(g.engine, g.state, e) }, costOf(e)], [spot(2), 100]);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('7e. 不可支配的用途分区（托管）：放下、拿起都拒，也不进菜单候选；可支配分区的同种货照常', async () => {
  const { g, who, putAt } = await lotWorld('stow-escrow-');
  const entries = Object(Object(Object(Object(g.engine.vocab).families).purpose).entries);
  assert.deepEqual([entries.purpose_escrow.spendable, entries.purpose_general.spendable], [false, true], '前提');
  const listed = (dir) => (g.menu(who).affordances.find((a) => a.act === `act_stow_${dir}`)?.slots.goods ?? []).filter((r) => r === RATION).length;
  assert.equal(listed('put'), 1, '前提：开局一批干粮');
  let held = '';
  assert.equal(runTransaction(g.engine, g.state, (tx) => {
    held = openAccount(g.engine, g.state, who, { kind: RATION }, 'purpose_escrow', tx);
    post(g.engine, g.state, { legs: [genesis(2), { account: held, delta: 2 }], reason: 'verb_grant' }, tx);
  }).ok, true);
  assert.equal(listed('put'), 1, '托管的不列');
  let before = snap(g);
  refused(g.submitProposal({ effects: [stowFx(who, held, 1, 'stowdir_put')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), before);
  putAt(held, 2, { ...posOf(g, who) }); // 账本直接写落点（stow 写不出来），人就在这一格
  assert.equal(listed('pick'), 0, '托管的不列');
  before = snap(g);
  refused(g.submitProposal({ effects: [stowFx(who, held, 1, 'stowdir_pick')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), before);
  assert.equal(stow(g, who, 'put', RATION, 1).ok, true, '可支配分区照常放下');
  assert.equal(listed('pick'), 1);
  assert.equal(stow(g, who, 'pick', RATION, 1).ok, true);
});

test('8. 成本未知的批次也能放下拿起：落点照写、成本仍未知（不当 0）；拿起清掉落点后不留键；余额归 0 的账户不留落点（后来并进去的货不带旧落点）', async () => {
  const { g, who } = await boot('stow-unknown-');
  const acct = acctOf(g, who, RATION); // 开局 3 份，成本记录是空对象（成本未知）
  assert.equal(lotCostBasis(g.engine, g.state, acct).known, false);
  assert.equal(stow(g, who, 'put', RATION, 3, 0).ok, true);
  assert.notEqual(lotSpot(g.engine, g.state, acct), null);
  assert.equal(lotCostBasis(g.engine, g.state, acct).known, false);
  assert.equal(stow(g, who, 'pick', RATION, 3, 0).ok, true);
  assert.equal(lotSpot(g.engine, g.state, acct), null);
  assert.equal(Object.hasOwn(g.state.stockLots[who].purpose_general[RATION][acct.split('/').pop()], 'spot'), false, '清落点不留 null 键');
  // 放下后经终止协议之外的合法出账把它清空（post 转给别人是被拦的，用消耗去处），再往同账户入新货：不带旧落点。
  assert.equal(stow(g, who, 'put', RATION, 3, 0).ok, true);
  const drop = runTransaction(g.engine, g.state, (tx) => post(g.engine, g.state, { legs: [{ account: acct, delta: -3 }, { sink: 'sink_consume', resource: RATION, qty: 3 }], reason: 'verb_take' }, tx));
  assert.equal(drop.ok, true, JSON.stringify(drop));
  assert.equal(lotSpot(g.engine, g.state, acct), null, '余额归 0 不留落点');
  const back = runTransaction(g.engine, g.state, (tx) => post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: RATION, qty: 2 }, { account: acct, delta: 2 }], reason: 'verb_grant' }, tx));
  assert.equal(back.ok, true, JSON.stringify(back));
  assert.equal(lotSpot(g.engine, g.state, acct), null);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('9. 同一提案里两次放同一件货：第二次到写入时已不合法（落点已有值），整个提案回滚——状态、时钟都不变', async () => {
  const { g, who } = await boot('stow-twice-');
  const pot = acctOf(g, who, POT);
  const before = snap(g);
  const r = g.submitProposal({ effects: [stowFx(who, pot, 1, 'stowdir_put'), stowFx(who, pot, 1, 'stowdir_put')] });
  refused(r, 'E-ACT-PRECONDITION');
  assert.equal(snap(g), before);
  assert.equal(lotSpot(g.engine, g.state, pot), null);
  // 放下后同提案里先拿起再拿起，同理。
  assert.equal(stow(g, who, 'put', POT).ok, true);
  const mid = snap(g);
  refused(g.submitProposal({ effects: [stowFx(who, pot, 1, 'stowdir_pick'), stowFx(who, pot, 1, 'stowdir_pick')] }), 'E-ACT-PRECONDITION');
  assert.equal(snap(g), mid);
  // 对照：不同的货在同一提案里各放一次合法，整笔成功。
  const both = g.submitProposal({ effects: [stowFx(who, acctOf(g, who, JAR, 0), 1, 'stowdir_put'), stowFx(who, acctOf(g, who, JAR, 1), 1, 'stowdir_put')] });
  assert.equal(both.ok, true, JSON.stringify(both));
  assert.notEqual(lotSpot(g.engine, g.state, acctOf(g, who, JAR, 1)), null);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('10. 菜单：放下列随身实物、拿起列就放在脚下的东西（放在别处的不列），线上只有资源代号（不出账户串、批次键）；没有放下的东西时拿起不出现；非实物（经 account.physical）不在放下里', async () => {
  const { g, who } = await boot('stow-menu-');
  // 造一个非实物账户：它在名下且余额为正，但不进候选（下面的全等比较会看出来）。
  grant(g, who, BULK_STOCK, 1);
  assert.equal(sumOf(g, who, BULK_STOCK), 1, '前提：名下有一个余额为正的非实物账户');
  const m0 = g.menu(who);
  assert.deepEqual([...m0.affordances.find((a) => a.act === 'act_stow_pick').slots.goods], HOME_STORES, '开局放着的只有住处那批主食与盐');
  const put0 = m0.affordances.find((a) => a.act === 'act_stow_put');
  const resources = new Set(Object.keys(Object(Object(Object(g.engine.vocab).families).resource).entries));
  // 开局账户按账户串序：拐杖、陶罐、陶罐、衣服、铜钱、锅、干粮；衣服正穿在身上，放不下（先脱下），不进放下候选（收口四，李白 12-13 批）。
  assert.deepEqual([...put0.slots.goods], ['res_ash_walking_stick', JAR, JAR, 'res_coin_civic', POT, RATION]);
  for (const c of put0.slots.goods) assert.ok(resources.has(c));
  assert.equal(put0.numbers.qty.min, 1);
  // 把放着的全拿起来：没有放着的东西，拿起不出现；再全放回去。
  const counts = HOME_STORES.map((resource) => [resource, sumOf(g, who, resource)]);
  for (const [resource, n] of counts) assert.equal(stow(g, who, 'pick', resource, n).ok, true, resource);
  assert.equal(g.menu(who).affordances.some((a) => a.act === 'act_stow_pick'), false, '没有放着的东西，拿起不出现');
  for (const [resource, n] of counts) assert.equal(stow(g, who, 'put', resource, n).ok, true, resource);
  assert.equal(stow(g, who, 'put', POT).ok, true);
  const m1 = g.menu(who);
  assert.equal(JSON.stringify(m1).includes('lot_'), false, '线上没有批次键');
  assert.equal(JSON.stringify(m1).includes(`${who}/`), false, '线上没有账户串');
  assert.deepEqual([...m1.affordances.find((a) => a.act === 'act_stow_pick').slots.goods], [POT, ...HOME_STORES]);
  assert.equal(m1.affordances.find((a) => a.act === 'act_stow_put').slots.goods.includes(POT), false);
  // 离开住处（收口四，李白 12-13 批）：放在住处的东西伸手拿不到，不再是拿起候选；同一件事直接交存放写者，照原样被拒。
  move(g, who, 'bld_well_bs');
  assert.equal(g.menu(who).affordances.some((a) => a.act === 'act_stow_pick'), false, '人不在住处：放在住处的不列');
  unlisted(stow(g, who, 'pick', POT));
  refused(g.submitProposal({ effects: [stowFx(who, acctOf(g, who, POT), 1, 'stowdir_pick')] }), 'E-ACT-PRECONDITION');
  // 候选下标越界：被拒（E-ACT-SLOT）。
  refused(g.act({ act: 'act_stow_pick', slots: { goods: 5 }, numbers: { qty: 1 } }), 'E-ACT-SLOT');
});

test('11. 存读档与复演：放下后存档、读档复演，saveDigest 与落点都一致；账本守恒', async () => {
  const { g, who, dir } = await boot('stow-save-');
  assert.equal(stow(g, who, 'put', POT).ok, true);
  assert.equal(stow(g, who, 'put', RATION, 2).ok, true);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const saved = saveSlot(g);
  const rep = replay_apply(loadSlot(saved, { saveRoot: dir }));
  assert.equal(rep.saveDigest, saved.saveDigest);
  const sorted = (v) => (v !== null && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
  const spots = (s) => JSON.stringify(sorted(Object.fromEntries(Object.entries(s.stockLots[who].purpose_general).map(([res, byKey]) => [res, Object.fromEntries(Object.entries(byKey).map(([k, v]) => [k, v.spot ?? null]))]))));
  assert.equal(spots(rep.state), spots(g.state));
  assert.notEqual(spots(rep.state).indexOf('"x":'), -1, '落点还在');
});
