// 跨日建档与跨郡懒物化：起始钱物从第 0 日存好的未物化储备划拨，src_genesis 仍只在第 0 日可用。写码方自补，不作验收依据。
// 期望值从 world/ 数据独立推算（tests/support/newcomer-reserve.mjs）；真实引擎，不 mock；数据副本只在内存里改。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { init, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { openAccount, post, postMaterialized, transfer } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { kitOfOrigin, newcomerReserve, reserveLeft, homeKitOf, stapleResource, pantryOfPeople, pantryResources } from '../support/newcomer-reserve.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const boot = (tag, mutate = (_raw) => {}) => { const r = testTempRoot(`day1-${tag}-`); ROOTS.push(r); return bootRaw(mutate, r); };

const json = (rel) => JSON.parse(readFileSync(new URL(`../../world/${rel}`, import.meta.url), 'utf8'));
const PERSONS = json('ontology/dimensions/person.json').rows;
const ORIGINS = json('ontology/dimensions/_vocab.json').families.origin.entries;
const R = newcomerReserve();
// 住处口粮（ALIVE-1 × 未物化储备，李白 12-02 批甲）：第 0 日按物种上界存，实发按真实身体；件数不在测试里另算代谢，只核至少 1 件、余量 = 存入 − 实发、不铸新。
const STAPLE = stapleResource();
// 按天备的存货（盐）与口粮同法：上界预存、按身体实发；genesisStockReserve 是镇上盐货那份，不在这两处储备里。
const PANTRY = Object.fromEntries(pantryResources().map((r) => [r, true]));
const DAY = 1440;
const CAPPED = 'E-LEDGER-CAPPED-DIRECT';
const clone = (v) => JSON.parse(JSON.stringify(v));

// 第二郡（桓城）：真实数据里有手写居民，化身开局不在这里。
const FAR_COUNTY = 'loc_county_xichui_huancheng';
const FAR_PLACE = 'loc_far_huancheng';
const FAR = Object.keys(PERSONS).filter((id) => PERSONS[id].homePlace === FAR_PLACE).sort();

/** 选第 index 条来历建化身，返回化身 id。 */
function choose(g, index = 0) {
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: index, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return controlledEntities(g.engine, g.state)[0];
}
/** 某人名下各资源合计（去掉 0）。 */
function heldBy(g, id) {
  const out = {};
  for (const a of accountsOf(g.engine, g.state, id)) if (a.balance > 0) out[a.resource] = (out[a.resource] ?? 0) + a.balance;
  return out;
}
/** 各资源的 src_genesis 累计。 */
const minted = (g) => Object.fromEntries(Object.entries(g.state.ledgerTotals).filter(([, t]) => t.src_genesis).map(([res, t]) => [res, t.src_genesis.cumulative]));
/** 起始钱种为 coin 的第一条来历模板行。 */
const templateWithCoin = (coin) => Object.keys(PERSONS).find((id) => typeof PERSONS[id].origin === 'string' && ORIGINS[PERSONS[id].origin].startingCoin === coin);

for (const days of [0, 1, 10]) {
  test(`1 第 ${days} 日选来历：化身拿到出身的全部钱物与落脚口粮，来自储备；src_genesis 累计不变；储备余额 = R − 已划拨；守恒`, () => {
    const g = boot(`choose${days}`);
    for (const [res, n] of Object.entries(R)) assert.equal(reserveLeft(g.state, res), n, `开局储备 ${res}`);
    for (let i = 0; i < days; i++) assert.equal(g.advance(DAY).ok, true);
    const before = minted(g);
    const stapleBefore = reserveLeft(g.state, STAPLE);
    const saltBefore = Object.fromEntries(Object.keys(PANTRY).map((res) => [res, reserveLeft(g.state, res)]));
    const avatar = choose(g);
    const kit = kitOfOrigin(dim(g.engine, g.state, 'person', avatar, 'origin').value);
    const pantry = pantryOfPeople(g, [avatar]);
    // 化身另在落脚处领一份口粮（不带器具），同样从外来者储备划拨。
    const { [STAPLE]: ate, res_ln: ln, ...rest } = heldBy(g, avatar);
    assert.deepEqual(rest, { ...kit, ...pantry });
    for (const [res, n] of Object.entries({ ...Object.fromEntries(Object.keys(PANTRY).map((r) => [r, 0])), ...pantry })) assert.equal(reserveLeft(g.state, res), saltBefore[res] - n, `${res} 储备余量 = 存入 − 实发`);
    assert.equal(ln, 1, '长生元核恰 1 枚');
    assert.equal(reserveLeft(g.state, 'res_ln'), 0, '元核已从储备认领');
    assert.ok(ate >= 1, '落脚口粮至少 1 件');
    assert.equal(reserveLeft(g.state, STAPLE), stapleBefore - ate, '口粮储备余量 = 存入 − 实发');
    assert.deepEqual(minted(g), before);
    for (const [res, n] of Object.entries(R)) assert.equal(reserveLeft(g.state, res), n - (kit[res] ?? 0), res);
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  });
}

test('2 份额只能领一次：第 1 日化身建档后，另一种钱还锁在根名下，用那种钱的来历再建人仍被拒，整笔回滚', () => {
  const g = boot('once');
  assert.equal(g.advance(DAY).ok, true);
  const avatar = choose(g);
  const mine = ORIGINS[dim(g.engine, g.state, 'person', avatar, 'origin').value].startingCoin;
  const other = Object.values(ORIGINS).map((o) => o.startingCoin).find((c) => c !== mine);
  assert.ok(other, '前提：来历里有另一种起始钱');
  assert.equal(reserveLeft(g.state, other), R[other], '前提：另一种钱的储备一枚没动');
  const snap = clone(g.state);
  for (const coin of [mine, other]) {
    const r = g.submitProposal({ effects: [{ op: 'create', kind: 'person', template: templateWithCoin(coin), facts: { species: 'species_human' } }] });
    assert.equal(r.code, CAPPED, coin);
    assert.deepEqual(clone(g.state), snap, coin);
  }
});

for (const days of [1, 10]) {
  test(`3 第 ${days} 日踏入第二郡：带出身的居民随落位物化，家当与住处器具口粮从该郡储备划拨，整笔成功；守恒`, () => {
    assert.ok(FAR.length >= 2, '前提：第二郡至少有两名手写居民');
    // 两人用不同出身，核逐人相加。
    const origins = [...new Set(Object.values(PERSONS).map((p) => p.origin).filter((o) => typeof o === 'string'))];
    const originOf = Object.fromEntries(FAR.map((id, i) => [id, origins[i % origins.length]]));
    const g = boot(`far${days}`, (raw) => {
      for (const id of FAR) tableOfKind(raw, 'person').rows[id].origin = originOf[id];
      tableOfKind(raw, 'place').rows[FAR_COUNTY].ledgerHolder = true;
    });
    const want = {};
    for (const id of FAR) for (const [res, n] of Object.entries(kitOfOrigin(originOf[id]))) want[res] = (want[res] ?? 0) + n;
    // 住处器具（ALIVE-1 × 未物化储备，李白 12-02 批）：每个住处一份（这两人都没有家户，各一份），与出身家当存进同一县份额。
    assert.ok(FAR.every((id) => PERSONS[id].household === null || PERSONS[id].household === undefined), '前提：第二郡两人都没有家户');
    const homeKit = homeKitOf();
    for (const [res, n] of Object.entries(homeKit)) want[res] = (want[res] ?? 0) + FAR.length * n;
    for (const [res, n] of Object.entries(want)) assert.equal(reserveLeft(g.state, res, FAR_COUNTY), n, `第二郡储备 ${res}`);
    for (const [res, n] of Object.entries(R)) assert.equal(reserveLeft(g.state, res), n, `居民的出身不并进外来者储备 ${res}`);
    for (let i = 0; i < days; i++) assert.equal(g.advance(DAY).ok, true);
    const avatar = choose(g);
    for (const id of FAR) assert.equal(g.state.created[id], undefined, `前提：${id} 还没物化`);
    const before = minted(g);
    const stapleBefore = reserveLeft(g.state, STAPLE, FAR_COUNTY);
    const pantryBefore = Object.fromEntries(Object.keys(PANTRY).map((res) => [res, reserveLeft(g.state, res, FAR_COUNTY)]));
    const r = g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: FAR_PLACE }] });
    assert.equal(r.ok, true, JSON.stringify(r));
    let ate = 0;
    const given = {};
    for (const id of FAR) {
      const { [STAPLE]: own, ...rest } = heldBy(g, id);
      const wantHeld = { ...kitOfOrigin(originOf[id]) };
      for (const [res, n] of Object.entries(homeKit)) wantHeld[res] = (wantHeld[res] ?? 0) + n;
      for (const [res, n] of Object.entries(pantryOfPeople(g, [id]))) { wantHeld[res] = (wantHeld[res] ?? 0) + n; given[res] = (given[res] ?? 0) + n; }
      assert.deepEqual(rest, wantHeld, id);
      assert.ok(own >= 1, `${id} 住处口粮至少 1 件`);
      ate += own;
    }
    assert.equal(reserveLeft(g.state, STAPLE, FAR_COUNTY), stapleBefore - ate, '县口粮余量 = 物化前余量 − 实发');
    for (const res of Object.keys(want)) assert.equal(reserveLeft(g.state, res, FAR_COUNTY), 0, res);
    for (const res of Object.keys(PANTRY)) assert.equal(reserveLeft(g.state, res, FAR_COUNTY), pantryBefore[res] - given[res], `县 ${res} 余量 = 物化前余量 − 实发`);
    assert.deepEqual(minted(g), before);
    assert.deepEqual(conservationCheck(g.engine, g.state), []);
  });
}

test('4 窗口没放开：第 0 日可以直接走 src_genesis（对照），第 1 日起每种储备资源都被拒，整笔回滚', () => {
  const g = boot('window');
  const avatar = choose(g);
  const mint = (resource) => runTransaction(g.engine, g.state, (tx) => {
    const account = openAccount(g.engine, g.state, avatar, { kind: resource }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty: 1 }, { account, delta: 1 }], reason: 'verb_grant' }, tx);
  });
  for (const res of Object.keys(R)) assert.equal(mint(res).ok, true, `第 0 日 ${res}`);
  assert.equal(g.advance(DAY).ok, true);
  const snap = clone(g.state);
  for (const res of Object.keys(R)) assert.equal(mint(res).code, CAPPED, `第 1 日 ${res}`);
  assert.deepEqual(clone(g.state), snap);
});

test('5 限制转让（tr_bound）的起始钱：第 1 日照样从储备物化；同样两腿走公开 post、transfer 仍被拒；别的分区或别的形状走 postMaterialized 被拒', () => {
  const coins = [...new Set(Object.values(ORIGINS).map((o) => o.startingCoin))];
  const g = boot('bound', (raw) => {
    for (const row of raw.tableDocs.economyResources.rows) if (coins.includes(row.key)) row.value.transferable = 'tr_bound';
  });
  assert.equal(g.advance(DAY).ok, true);
  const avatar = choose(g);
  const { startingCoin: coin, startingMoney: money } = ORIGINS[dim(g.engine, g.state, 'person', avatar, 'origin').value];
  assert.equal(heldBy(g, avatar)[coin], money);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);

  // 另一种钱还锁在储备里，拿它和化身名下新开的账户做同样的两腿。
  const locked = coins.find((c) => c !== coin);
  const pool = accountsOf(g.engine, g.state, 'loc_world').find((a) => a.resource === locked && a.balance > 0).account;
  const mine = accountsOf(g.engine, g.state, avatar).find((a) => a.resource === coin && a.balance > 0).account;
  const attempt = (holder, resource, write) => runTransaction(g.engine, g.state, (tx) => {
    write(openAccount(g.engine, g.state, holder, { kind: resource }, 'purpose_general', tx), tx);
  });
  const legs = (from, to) => [{ account: from, delta: -1 }, { account: to, delta: 1 }];
  const reason = 'verb_grant';
  const viaPost = (to, tx) => post(g.engine, g.state, { legs: legs(pool, to), reason }, tx);
  const viaTransfer = (to, tx) => transfer(g.engine, g.state, { from: pool, to, resource: locked, qty: 1, reason }, tx);
  const materialize = (make) => (to, tx) => postMaterialized(g.engine, g.state, { legs: make(to), reason }, tx);
  const snap = clone(g.state);
  const rejected = [
    ['公开 post', avatar, locked, viaPost, 'E-LEDGER-TRANSFER-RESTRICTED'],
    ['公开 transfer', avatar, locked, viaTransfer, 'E-LEDGER-TRANSFER-RESTRICTED'],
    ['出账腿不在未物化分区', 'loc_world', coin, materialize((to) => legs(mine, to)), 'E-EFF-PARAM'],
    ['两腿资源不同', avatar, coin, materialize((to) => legs(pool, to)), 'E-EFF-PARAM'],
    ['两腿数量不等', avatar, locked, materialize((to) => [{ account: pool, delta: -1 }, { account: to, delta: 2 }]), 'E-EFF-PARAM'],
    ['带来源腿', avatar, locked, materialize((to) => [...legs(pool, to), { source: 'src_genesis', resource: locked, qty: 1 }]), 'E-EFF-PARAM'],
    ['没有出账腿', avatar, locked, materialize((to) => [{ source: 'src_genesis', resource: locked, qty: 1 }, { account: to, delta: 1 }]), 'E-EFF-PARAM'],
  ];
  for (const [what, holder, resource, write, want] of rejected) {
    assert.equal(attempt(holder, resource, write).code, want, what);
    assert.deepEqual(clone(g.state), snap, `${what}：整笔回滚`);
  }
  // 对照：同样两腿走 postMaterialized 能过，上面的拒收不是因为账户没开或余额不够。
  assert.equal(attempt(avatar, locked, materialize((to) => legs(pool, to))).ok, true);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

/** state.accounts 每个（持有者/分区/资源）格子里批次键的遍历顺序。 */
const lotOrder = (state) => Object.fromEntries(Object.entries(state.accounts).flatMap(([h, byP]) => Object.entries(byP).flatMap(([p, byR]) =>
  Object.entries(byR).map(([r, byK]) => [`${h}/${p}/${r}`, Object.keys(byK)]))));

test('6 开局认领后存读档复演：saveDigest 一致，各格子里批次键的顺序也与存前一致（存档按键名排序，认领批次键须排在开放批次之后）', async () => {
  const saveRoot = testTempRoot('day1-replay-'); ROOTS.push(saveRoot);
  const g = await init(express.Router(), { saveRoot });
  choose(g);
  const before = lotOrder(g.state);
  assert.ok(Object.values(before).some((keys) => keys.length > 1), '前提：认领后根名下应有同格的开放批次与认领批次');
  const manifest = g.save(0);
  const back = replay_apply(loadSlot({ slot: 0 }, { saveRoot }));
  assert.equal(back.saveDigest, manifest.saveDigest);
  assert.deepEqual(lotOrder(back.state), before);
});

test('7 反向：第 1 日踏入第二郡、县储备的住处口粮先被合法划走，物化触发 provisionHome 份额不够 → E-LEDGER-CAPPED-DIRECT，整笔回滚（不少发、不留半截账户与物品、不铸新、守恒）', () => {
  assert.ok(FAR.length >= 1, '前提：第二郡有手写居民');
  const g = boot('far-short', (raw) => { tableOfKind(raw, 'place').rows[FAR_COUNTY].ledgerHolder = true; });
  assert.equal(g.advance(DAY).ok, true);
  const avatar = choose(g);
  for (const id of FAR) assert.equal(g.state.created[id], undefined, `前提：${id} 还没物化`);
  // 先把该县储备里的住处口粮经 postMaterialized（储备 → 可支配分区的唯一合法出口）整份划给化身，制造「县储备不足」的真实前提。
  const purpose = String(Object(g.engine.docData.tableDocs.economyLedger.rows.find((r) => r.key === 'unmaterialized').value).purpose);
  const pools = accountsOf(g.engine, g.state, FAR_COUNTY).filter((a) => a.purpose === purpose && a.resource === STAPLE && a.balance > 0);
  assert.ok(pools.length > 0, '前提：第二郡储备里存有住处口粮');
  const drained = runTransaction(g.engine, g.state, (tx) => {
    const to = openAccount(g.engine, g.state, avatar, { kind: STAPLE }, 'purpose_general', tx);
    for (const a of pools) postMaterialized(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { account: to, delta: a.balance }], reason: 'verb_grant' }, tx);
  });
  assert.equal(drained.ok, true, JSON.stringify(drained));
  assert.equal(reserveLeft(g.state, STAPLE, FAR_COUNTY), 0, '前提：县储备口粮已空');
  const before = minted(g);
  const snap = clone(g.state);
  const r = g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: FAR_PLACE }] });
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.equal(r.code, CAPPED);
  assert.deepEqual(clone(g.state), snap, '整笔回滚：居民未物化、没有半截账户或物品、化身没挪动');
  for (const id of FAR) assert.equal(g.state.created[id], undefined, `${id} 未物化`);
  assert.deepEqual(minted(g), before, 'src_genesis 不铸新');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
