// transfer 原语的转出权（账本安全加固）：直接经 submitProposal 构造 transfer（绕过菜单），转出账户须可支配、且持有人是玩家控制的实体；
// 拒收的码稳定（不可支配 E-LEDGER-TRANSFER-RESTRICTED、不是玩家控制的持有人 E-ACT-PRECONDITION），state 逐位不变；本人账户照常转、守恒。
// 另核 postMaterialized 的入账腿不得同在未物化分区。真实引擎，不 mock；目标账户都从开局后的 state 里按种类与用途找，不写实体 id。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { kindOfEntity } from '../../server-plugin/kernel/storage.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { openAccount, isSpendable, isPiece, postMaterialized, lotSpot } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { controlledEntities, controlledByPlayer } from '../../server-plugin/rules/social/control.mjs';
import { holdersOf } from '../../server-plugin/rules/social/holdings.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { bootRaw } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const clone = (v) => JSON.parse(JSON.stringify(v));
const RESTRICTED = 'E-LEDGER-TRANSFER-RESTRICTED';
const NOT_MINE = 'E-ACT-PRECONDITION';

/** 第 0 日选来历建化身，再以同一来历模板建第二个 person（他人）。together 为真时他人建在化身所在的同一格（实物须当面交，ALIVE-1 #84）。 */
function boot(tag, together = false) {
  const root = testTempRoot(`xfer-guard-${tag}-`);
  ROOTS.push(root);
  const g = bootRaw(() => {}, root);
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const [avatar] = controlledEntities(g.engine, g.state);
  const before = new Set(Object.keys(g.state.created));
  const c = g.submitProposal({ effects: [{ op: 'create', kind: 'person', template: personTemplate(g, avatar), facts: { species: g.state.created[avatar].props.species, ...(together ? { pos: dim(g.engine, g.state, 'person', avatar, 'pos').value } : {}) } }] });
  assert.equal(c.ok, true, JSON.stringify(c));
  const other = Object.keys(g.state.created).find((id) => !before.has(id) && kindOfEntity(g.engine, g.state, id) === 'person');
  assert.ok(other, '前提：建出第二个 person');
  assert.equal(controlledByPlayer(g.engine, g.state, other), false, '前提：第二个 person 不归玩家控制');
  return { g, avatar, other };
}
/** 起始钱种与化身相同的第一条带来历的 person 模板行（第 0 日以它建人，同 s2-l-ledger 的建人方式）。 */
function personTemplate(g, avatar) {
  const origins = Object(g.engine.vocab).families.origin.entries;
  const coin = origins[dim(g.engine, g.state, 'person', avatar, 'origin').value].startingCoin;
  const rows = Object(g.engine.docData.dimensionDocs.find((d) => d.kind === 'person')).rows;
  const id = Object.keys(rows).sort().find((k) => typeof rows[k].origin === 'string' && origins[rows[k].origin]?.startingCoin === coin);
  assert.ok(id, '前提：有与化身同钱种的 person 模板行');
  return id;
}
/** 余额为正的账户（按持有人种类与用途筛）。 */
function accountWhere(g, pred) {
  for (const holder of Object.keys(g.state.accounts).sort()) {
    const hit = accountsOf(g.engine, g.state, holder).find((a) => a.balance > 0 && pred(holder, a));
    if (hit) return { holder, ...hit };
  }
  return undefined;
}
/** 在 holder 名下为 resource 开一个可支配分区的户（用途取 holder 已有的可支配分区），返回账户串。 */
function openSpendable(g, holder, resource) {
  const purpose = accountsOf(g.engine, g.state, holder).map((a) => a.purpose).find((p) => isSpendable(g.engine, p));
  assert.ok(purpose, `前提：${holder} 有可支配分区`);
  let to = '';
  const r = runTransaction(g.engine, g.state, (tx) => { to = openAccount(g.engine, g.state, holder, { kind: resource }, purpose, tx); });
  assert.equal(r.ok, true, JSON.stringify(r));
  return to;
}
const unmaterializedPurpose = (g) => String(Object(ruleValue(g.engine.docData, 'economyLedger', 'unmaterialized')).purpose);
const snap = (g) => clone({ state: g.state });
const steal = (g, from, to, qty = 1) => g.submitProposal({ effects: [{ op: 'transfer', from, to, qty }] });

function assertRefused(g, r, code, what) {
  assert.equal(r.ok, false, `${what}：应拒收 ${JSON.stringify(r)}`);
  assert.equal(r.code, code, what);
}

test('1 偷转未物化储备：持有人是地点、用途是未物化分区，经 transfer 原语转给化身 → E-LEDGER-TRANSFER-RESTRICTED，储备与整份 state 不变', () => {
  const { g, avatar } = boot('pool');
  const pool = accountWhere(g, (_h, a) => a.purpose === unmaterializedPurpose(g));
  assert.ok(pool, '前提：开局有未物化储备');
  assert.equal(isSpendable(g.engine, pool.purpose), false, '前提：未物化分区登记为不可支配');
  const to = openSpendable(g, avatar, pool.resource);
  const before = snap(g);
  assertRefused(g, steal(g, pool.account, to), RESTRICTED, '未物化储备');
  assert.deepEqual(snap(g), before, '整笔回滚');
  assert.equal(accountsOf(g.engine, g.state, pool.holder).find((a) => a.account === pool.account).balance, pool.balance);
});

test('1b 偷转别的不可支配分区（地点名下的存量储备）→ E-LEDGER-TRANSFER-RESTRICTED，state 不变', () => {
  const { g, avatar } = boot('reserve');
  const reserve = accountWhere(g, (_h, a) => !isSpendable(g.engine, a.purpose) && a.purpose !== unmaterializedPurpose(g));
  assert.ok(reserve, '前提：开局有别的不可支配分区账户');
  const to = openSpendable(g, avatar, reserve.resource);
  const before = snap(g);
  assertRefused(g, steal(g, reserve.account, to), RESTRICTED, '存量储备');
  assert.deepEqual(snap(g), before, '整笔回滚');
});

test('2 偷转组织公库：可支配分区、持有人是组织（不归玩家控制）→ E-ACT-PRECONDITION，公库与整份 state 不变', () => {
  const { g, avatar } = boot('treasury');
  const treasury = accountWhere(g, (h, a) => g.engine.registry.kindOfLoaded(h) === 'org' && isSpendable(g.engine, a.purpose));
  assert.ok(treasury, '前提：开局有组织公库余额');
  const to = openSpendable(g, avatar, treasury.resource);
  const before = snap(g);
  assertRefused(g, steal(g, treasury.account, to), NOT_MINE, '组织公库');
  assert.deepEqual(snap(g), before, '整笔回滚');
  assert.equal(accountsOf(g.engine, g.state, treasury.holder).find((a) => a.account === treasury.account).balance, treasury.balance);
});

test('3 偷转他人私户：另一个 person 名下的可支配账户转给化身 → E-ACT-PRECONDITION，他人账户与整份 state 不变；与合法一笔同提案也整笔拒', () => {
  const { g, avatar, other } = boot('other', true);
  const theirs = accountsOf(g.engine, g.state, other).find((a) => a.balance > 0 && isSpendable(g.engine, a.purpose));
  assert.ok(theirs, '前提：他人名下有钱物');
  const mine = accountsOf(g.engine, g.state, avatar).find((a) => a.resource === theirs.resource && isSpendable(g.engine, a.purpose)) ?? { account: openSpendable(g, avatar, theirs.resource) };
  const before = snap(g);
  assertRefused(g, steal(g, theirs.account, mine.account), NOT_MINE, '他人私户');
  assert.deepEqual(snap(g), before, '整笔回滚');
  // 前一笔是本人合法转出、后一笔偷他人：整个提案拒收，前一笔也不生效。
  const legit = accountsOf(g.engine, g.state, avatar).find((a) => a.balance > 0 && isSpendable(g.engine, a.purpose));
  const back = accountsOf(g.engine, g.state, other).find((a) => a.resource === legit.resource) ?? { account: openSpendable(g, other, legit.resource) };
  const before2 = snap(g);
  const r = g.submitProposal({ effects: [{ op: 'transfer', from: legit.account, to: back.account, qty: 1 }, { op: 'transfer', from: theirs.account, to: mine.account, qty: 1 }] });
  assertRefused(g, r, NOT_MINE, '混在合法转出后的偷转');
  assert.deepEqual(snap(g), before2, '整笔回滚');
});

test('4 合法：化身把自己名下（随身）的每一种可支配钱物各转 1 给他人——钱与散货逐笔通过，两边一减一增；随身实例过户，穿戴及包内物被拒且两边不变；来源去处累计不变、守恒', () => {
  const { g, avatar, other } = boot('legit', true);
  // 随身 = 批次没有落点（放在落脚处的口粮不算随身，ALIVE-1 #84）。
  const own = accountsOf(g.engine, g.state, avatar).filter((a) => a.balance > 0 && isSpendable(g.engine, a.purpose) && lotSpot(g.engine, g.state, a.account) === null);
  const carry = Object(ruleValue(g.engine.docData, 'social', 'stow')).carryKind;
  const prefix = String(Object(ruleValue(g.engine.docData, 'economyLedger', 'account')).instanceLotPrefix);
  const heldPiece = (a) => isPiece(g.engine, a.account) && holdersOf(g.engine, g.state, a.key.slice(prefix.length)).length > 0;
  assert.ok(own.filter((a) => !heldPiece(a)).length >= 2, '前提：化身有至少两种不挂持有边的钱物');
  assert.ok(own.filter(heldPiece).length >= 1, '前提：化身有至少一件挂着持有边的逐件物');
  const totals = clone(g.state.ledgerTotals);
  for (const a of own) {
    const to = accountsOf(g.engine, g.state, other).find((x) => x.resource === a.resource && x.key === a.key)?.account ?? (() => {
      let t = '';
      const r = runTransaction(g.engine, g.state, (tx) => { t = openAccount(g.engine, g.state, other, { kind: a.resource, key: a.key }, a.purpose, tx); });
      assert.equal(r.ok, true, JSON.stringify(r));
      return t;
    })();
    // 收口二唯一入账点（李白 12-11 批改准）：收方这种钱物随身的合计精确多 1；散货并进收方随身的那一批，有余额的随身账户恰一户（合堆不裂户）。
    // 逐件物一件一户（键即那一件），不在合堆之列，只核合计。
    const carried = () => accountsOf(g.engine, g.state, other).filter((x) => x.resource === a.resource && x.purpose === a.purpose && lotSpot(g.engine, g.state, x.account) === null);
    const sum = () => carried().reduce((n, x) => n + x.balance, 0);
    const before = sum();
    const held = heldPiece(a);
    const piece = a.key.slice(prefix.length);
    const edge = held && holdersOf(g.engine, g.state, piece)[0];
    const r = steal(g, a.account, to, 1);
    if (edge && (edge.kind !== carry || edge.holder !== avatar)) {
      assert.equal(r.ok, false, `${a.account}：${JSON.stringify(r)}`);
      assert.equal(r.code, 'E-ACT-PRECONDITION', `${a.account}：${JSON.stringify(r)}`);
      assert.equal(r.facts?.reason, 'why_held_piece', `${a.account}：${JSON.stringify(r)}`);
      assert.equal(accountsOf(g.engine, g.state, avatar).find((x) => x.account === a.account).balance, a.balance, a.account);
      assert.equal(sum(), before, to);
      continue;
    }
    assert.equal(r.ok, true, `${a.account}：${JSON.stringify(r)}`);
    assert.equal(accountsOf(g.engine, g.state, avatar).find((x) => x.account === a.account).balance, a.balance - 1, a.account);
    assert.equal(sum(), before + 1, to);
    if (edge) assert.deepEqual(holdersOf(g.engine, g.state, piece).map((e) => [e.kind, e.holder]), [[carry, other]]);
    if (!isPiece(g.engine, a.account)) assert.equal(carried().filter((x) => x.balance > 0).length, 1, `${a.resource}：收方有余额的随身账户恰一户`);
  }
  assert.deepEqual(g.state.ledgerTotals, totals, '转让不动来源去处累计');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5 postMaterialized 入账腿也在未物化分区（同区自转）→ E-EFF-PARAM，state 不变；对照：入到可支配分区照常兑现', () => {
  const { g, avatar } = boot('self-move');
  const purpose = unmaterializedPurpose(g);
  const pool = accountWhere(g, (_h, a) => a.purpose === purpose);
  assert.ok(pool, '前提：开局有未物化储备');
  let into = '';
  const opened = runTransaction(g.engine, g.state, (tx) => { into = openAccount(g.engine, g.state, pool.holder, { kind: pool.resource }, purpose, tx); });
  assert.equal(opened.ok, true, JSON.stringify(opened));
  const legs = (to) => [{ account: pool.account, delta: -1 }, { account: to, delta: 1 }];
  const before = snap(g);
  const r = runTransaction(g.engine, g.state, (tx) => postMaterialized(g.engine, g.state, { legs: legs(into), reason: 'verb_grant' }, tx));
  assert.equal(r.code, 'E-EFF-PARAM');
  assert.deepEqual(snap(g), before, '整笔回滚');
  const to = openSpendable(g, avatar, pool.resource);
  const ok = runTransaction(g.engine, g.state, (tx) => postMaterialized(g.engine, g.state, { legs: legs(to), reason: 'verb_grant' }, tx));
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
