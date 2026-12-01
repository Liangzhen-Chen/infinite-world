// 跨日建档与跨郡懒物化：起始钱物从第 0 日存好的未物化储备划拨，src_genesis 仍只在第 0 日可用。写码方自补，不作验收依据。
// 期望值从 world/ 数据独立推算（tests/support/newcomer-reserve.mjs）；真实引擎，不 mock；数据副本只在内存里改。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { accountsOf, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { kitOfOrigin, newcomerReserve, reserveLeft } from '../support/newcomer-reserve.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const boot = (tag, mutate = (_raw) => {}) => { const r = testTempRoot(`day1-${tag}-`); ROOTS.push(r); return bootRaw(mutate, r); };

const json = (rel) => JSON.parse(readFileSync(new URL(`../../world/${rel}`, import.meta.url), 'utf8'));
const PERSONS = json('ontology/dimensions/person.json').rows;
const ORIGINS = json('ontology/dimensions/_vocab.json').families.origin.entries;
const R = newcomerReserve();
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
  test(`1 第 ${days} 日选来历：化身拿到出身的全部钱物，来自储备；src_genesis 累计不变；储备余额 = R − 已划拨；守恒`, () => {
    const g = boot(`choose${days}`);
    for (const [res, n] of Object.entries(R)) assert.equal(reserveLeft(g.state, res), n, `开局储备 ${res}`);
    for (let i = 0; i < days; i++) assert.equal(g.advance(DAY).ok, true);
    const before = minted(g);
    const avatar = choose(g);
    const kit = kitOfOrigin(dim(g.engine, g.state, 'person', avatar, 'origin').value);
    assert.deepEqual(heldBy(g, avatar), kit);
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
  test(`3 第 ${days} 日踏入第二郡：带出身的居民随落位物化，家当从该郡储备划拨，整笔成功；守恒`, () => {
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
    for (const [res, n] of Object.entries(want)) assert.equal(reserveLeft(g.state, res, FAR_COUNTY), n, `第二郡储备 ${res}`);
    for (const [res, n] of Object.entries(R)) assert.equal(reserveLeft(g.state, res), n, `居民的出身不并进外来者储备 ${res}`);
    for (let i = 0; i < days; i++) assert.equal(g.advance(DAY).ok, true);
    const avatar = choose(g);
    for (const id of FAR) assert.equal(g.state.created[id], undefined, `前提：${id} 还没物化`);
    const before = minted(g);
    const r = g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: FAR_PLACE }] });
    assert.equal(r.ok, true, JSON.stringify(r));
    for (const id of FAR) assert.deepEqual(heldBy(g, id), kitOfOrigin(originOf[id]), id);
    for (const res of Object.keys(want)) assert.equal(reserveLeft(g.state, res, FAR_COUNTY), 0, res);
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
