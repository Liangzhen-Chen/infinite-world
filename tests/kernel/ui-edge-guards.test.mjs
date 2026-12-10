// 12-08 盲审 Q1-2a、Q3-4：菜单旁注按批次的真实持有人给件数；重塑算不出目标量时给受控拒收。真实引擎、真实写者，不 mock。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf } from '../support/alive1-world.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { openHolding } from '../../server-plugin/rules/social/holdings.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { beginReshape } from '../../server-plugin/rules/body/reshape.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = async (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return openWorld(r); };

test('入了户的化身站在住处：下拉里家户放着的粮与器物给的是那一批的实际件数，不是 ×0', async () => {
  const { g, who, residents } = await open('ui-edge-notes-');
  const rows = rowsOf(g);
  const lying = (holder, home) => accountsOf(g.engine, g.state, holder).filter((a) => {
    const spot = lotSpot(g.engine, g.state, a.account);
    return a.balance > 0 && spot !== null && zoneAt(g.engine, g.state, spot) === home;
  });
  const mate = residents.find((r) => rows[r].household && rows[r].homePlace && townOf(g, r) !== undefined && lying(rows[r].household, rows[r].homePlace).length > 0);
  assert.ok(mate, '前提：有一户在住处放着东西');
  const { household: house, homePlace: home } = rows[mate];
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: who, to: home }] }).ok, true);
  const kind = String(ruleValue(g.engine.docData, 'gen', 'householdMemberKind'));
  const joined = runTransaction(g.engine, g.state, (tx) => openHolding(g.engine, g.state, { kind, holder: who, subject: house, terms: {} }, tx));
  assert.equal(joined.ok, true, JSON.stringify(joined));
  const lots = lying(house, home);
  const entry = g.menu(null).affordances.find((a) => a.act === 'act_stow_pick');
  assert.ok(entry, '菜单有拿起');
  assert.equal(entry.notes.goods.length, entry.slots.goods.length, '旁注与候选逐项对应');
  assert.ok(entry.notes.goods.every((n) => BigInt(n.qty) > 0n), `拿得起的批次件数都大于 0：${JSON.stringify(entry.notes.goods)}`);
  const shown = entry.slots.goods.map((resource, i) => `${resource}:${entry.notes.goods[i].qty}`);
  for (const lot of lots) {
    const at = shown.indexOf(`${lot.resource}:${lot.balance}`);
    assert.ok(at >= 0, `家户的 ${lot.resource} × ${lot.balance} 应照实列出：${shown.join()}`);
    shown.splice(at, 1);
  }
});

test('身毁时体重读不出：重塑按受控错误码整笔拒收，不抛裸错', async () => {
  const { g, who } = await open('ui-edge-mass-');
  // 独立副本（不带派生缓存）上抹掉个体成年体重，体重即未知。
  const state = structuredClone(g.state);
  assert.ok(Object.hasOwn(state.created[who].props, 'adultMassKg'), '前提：化身的成年体重记在自己身上');
  delete state.created[who].props.adultMassKg;
  assert.equal(dimOrNull(g.engine, state, 'person', who, 'adultMassKg'), null, '前提：别处也读不到');
  const r = runTransaction(g.engine, state, (tx) => { beginReshape(g.engine, state, { id: who, successorId: null }, tx); });
  assert.equal(r.ok, false);
  assert.equal(r.code, 'E-DIM-UNKNOWN-READ');
});
