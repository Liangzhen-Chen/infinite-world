// 城乡回流①陶罐链的规则单测（真实开局，不 mock、不改数据）。期望值按数据行手算：
// 素面陶罐单次磨损 w 读物品数据，用满 N = ⌈1 ÷ w⌉ 次归零碎裂（w = 0.0025 时 N = 400，倒数第二次后剩 0.0025）；罐 0.6 kg、碎陶片 0.05 kg，碎出 12 片。
// 固体取用：陶土 1 件 1 kg，挖土 7 kg/分钟；白石镇陶土堆 40 m³ × 1800 kg/m³ = 72000 件。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { lotSpot, openAccount, post, takePairs } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { ownedCount } from '../../server-plugin/rules/economy/surplus.mjs';
import { unslowedPieces } from '../../server-plugin/rules/travel/trip.mjs';
import { wearOnce } from '../../server-plugin/rules/item/wear.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld } from '../support/alive1-world.mjs';
import { accountsOf, stockTakeAvailable } from '../support/ledger-num.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const POT = 'item_clay_pot';
const PER = JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/item.json', import.meta.url), 'utf8')).rows[POT].wearPerUse;
/** 用满几次碎；用了 n 次后剩的耐久（按万分之一整数算，避开浮点尾差）。 */
const USES = Math.ceil(10000 / Math.round(PER * 10000));
const after_ = (n) => (10000 - n * Math.round(PER * 10000)) / 10000;
const lots = (g, who, resource) => accountsOf(g.engine, g.state, who).filter((a) => a.resource === resource && a.balance > 0);
const total = (g, who, resource) => lots(g, who, resource).reduce((s, a) => s + a.balance, 0);
const tx = (g, f) => { let out; const r = runTransaction(g.engine, g.state, (t) => { out = f(t); }); assert.equal(r.ok, true, JSON.stringify(r.code)); return out; };

/** 给 who 两只没用过的散货罐（开局来源，第 0 日）。 */
function twoNewPots(g, who) {
  return tx(g, (t) => {
    const account = openAccount(g.engine, g.state, who, { kind: 'res_clay_pot' }, 'purpose_general', t);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_clay_pot', qty: 2 }, { account, delta: 2 }], reason: 'verb_grant' }, t);
    return account;
  });
}

test('磨损：散货头一次用分出一件建实例；用满次数碎成 12 片等质量碎陶落脚下，记下原有件数；守恒', async () => {
  const { g, who } = await openWorld(root('wear-'));
  const account = twoNewPots(g, who);
  const had = ownedCount(g.engine, g.state, who, 'res_clay_pot');
  const use = (acct) => tx(g, (t) => wearOnce(g.engine, g.state, { holder: who, account: acct, item: POT, had }, t));
  const before = lots(g, who, 'res_clay_pot').map((a) => a.account);
  assert.equal(use(account), false);
  const made = lots(g, who, 'res_clay_pot').map((a) => a.account).filter((a) => !before.includes(a));
  assert.equal(made.length, 1, '分出一件实例');
  const piece = made[0];
  const instance = piece.split('/').at(-1).replace(/^lot_i_/, '');
  assert.equal(g.state.accounts[who].purpose_general.res_clay_pot[account.split('/').at(-1)], '1', '散货剩一件没用过');
  assert.equal(g.state.created[instance].props.durability, after_(1));
  for (let n = 2; n < USES; n += 1) assert.equal(use(piece), false, `第 ${n} 次`);
  assert.equal(g.state.created[instance].props.durability, after_(USES - 1));
  assert.equal(total(g, who, 'res_potsherd'), 0);
  assert.equal(use(piece), true, `第 ${USES} 次碎`);
  assert.equal(lots(g, who, 'res_clay_pot').some((a) => a.account === piece), false);
  assert.equal(Number(ownedCount(g.engine, g.state, who, 'res_clay_pot')), Number(had) - 1);
  const shards = lots(g, who, 'res_potsherd');
  assert.equal(shards.reduce((s, a) => s + a.balance, 0), 12, '0.6 kg ÷ 0.05 kg');
  assert.ok(shards.every((a) => lotSpot(g.engine, g.state, a.account) !== null), '碎片落在脚下');
  assert.equal(g.state.wants[who][POT], Number(had));
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('固体取用：站在白石镇地面挖陶土，7 kg/分钟，散着背走不占容器；堆有限、守恒；别处挖不到', async () => {
  const { g, who } = await openWorld(root('dig-'));
  const effect = { op: 'take', actor: who, place: 'loc_bs', stock: 'mat_potter_clay', method: 'hmethod_excavate', effortMinutes: 1 };
  assert.equal(g.submitProposal({ effects: [{ ...effect, place: 'loc_bs_sangban' }] }).ok, false, '那里没有陶土堆');
  assert.equal(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: 'loc_bs' }] }).ok, true);
  const heap = { unit: 'loc_bs', stockResource: 'res_mat_potter_clay', product: 'res_clay' };
  assert.equal(stockTakeAvailable(g.engine, g.state, heap), 72000);
  const carry = Math.min(7, unslowedPieces(g.engine, g.state, who, 1, 72000));
  assert.ok(carry >= 1, '前提：还背得动');
  const got = g.submitProposal({ effects: [effect] });
  assert.equal(got.ok, true, JSON.stringify(got));
  assert.equal(total(g, who, 'res_clay'), carry, '1 分钟挖得 7 kg，但只拿走背着不变慢的件数');
  assert.equal(stockTakeAvailable(g.engine, g.state, heap), 72000 - carry);
  assert.equal(takePairs(g.engine).some((p) => p.product === 'res_clay'), false, '散装固体不算要容器装的取用产物');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
