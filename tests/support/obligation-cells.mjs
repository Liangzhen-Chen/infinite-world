import assert from 'node:assert/strict';
import { die } from '../../server-plugin/rules/body/death.mjs';
import { isSpendable, isMedium, isLoose } from '../../server-plugin/rules/economy/ledger.mjs';
import { commission } from '../../server-plugin/rules/economy/obligations.mjs';
import { addPartner, once, rebase, carried, cell, card, conserved, foreignPlace, fork, moveTo, ok, play, roundTrip, snap, total, tx, whole } from './consol6-matrix.mjs';

export function obligationCells(home) {
  const pair = once(async () => {
    const g = fork(await home());
    return rebase(g, { partner: addPartner(g) });
  });
  const purse = (g) => {
    const cash = carried(g).find((a) => isMedium(g.engine,a.resource) && isLoose(g.engine,a.account) && a.balance >= 6);
    assert.ok(cash);
    return cash;
  };
  const wares = (g,who) => {
    const goods = card(g,'act_offer_post',who)?.slots.goods ?? [];
    const lot = carried(g,who).find((a) => !isMedium(g.engine,a.resource) && isLoose(g.engine,a.account)
      && goods.includes(a.resource) && a.balance >= 2 && total(g,a.resource,who) === a.balance);
    assert.ok(lot);
    return lot;
  };
  const start = async () => fork(await pair());
  const rows = (g) => g.state.obligations?.rows ?? [];
  const row = (g) => rows(g).find((r) => r.issuer === g.who);
  const funds = (g) => carried(g).filter((a) => isSpendable(g.engine, a.purpose) && a.resource === purse(g).resource).reduce((n, a) => n + a.balance, 0);
  const post = (g, { duration = 30, minutes = 30, qty = 2, reward = 1, split = false } = {}) =>
    play(g, 'act_obligation_post', { targets: { want: wares(g, g.partner).resource, ...(split ? {} : { goods: purse(g).resource }) }, numbers: { duration, minutes, qty, reward } });
  const act = (g, op, who = g.partner, goods = undefined) =>
    play(g, 'act_obligation_' + op, { targets: { id: row(g).id, ...(op === 'fulfill' ? { goods: goods ?? row(g).deliver.resource } : {}) } }, who);
  const accept = (g) => act(g, 'accept');
  const fulfill = (g) => act(g, 'fulfill');
  const cancel = (g) => act(g, 'cancel', g.who);
  const opened = async (args = {}) => { const g = await start(); ok(post(g, args)); return g; };
  const active = async (args = {}) => { const g = await opened(args); ok(accept(g)); return g; };
  const reject = (g, f) => {
    const before = snap(g);
    assert.equal(f(g).ok, false);
    assert.equal(snap(g), before);
    conserved(g, '拒收');
  };
  const apart = (g) => moveTo(g, g.partner, foreignPlace(g));
  const check = (g, status) => {
    assert.equal(row(g).status, status);
    conserved(g, status);
    whole(g, status, [g.who, g.partner]);
  };
  const kill = (g, id) => ok(tx(g, (t) => die(g.engine, g.state, id, { cause: 'verb_death_status', source: null }, t)));
  return {
    act_obligation_post: {
      depletion: cell('超出实有不能托管', async () => {
        const g = await start(); const reward = funds(g) + 1;
        reject(g, (w) => post(w, { reward }));
        assert.equal(row(g), undefined);
      }),
      'cross-village': cell('异地看不到招约', async () => {
        const g = await opened(); apart(g);
        assert.equal(card(g, 'act_obligation_accept', g.partner), undefined);
      }),
      'mid-change': cell('招约到期自动退款', async () => {
        const g = await start(); const n = funds(g); ok(post(g, { minutes: 1 }));
        assert.equal(funds(g), n - 1); ok(g.advance(1)); check(g, 'cancelled'); assert.equal(funds(g), n);
      }),
      'empty-or-full': cell('分成须给交货人和收货人都留实物', async () => {
        const g = await start(); reject(g, (w) => post(w, { split: true, reward: 2 }));
        ok(post(g, { split: true })); assert.equal(row(g).reward.account, null);
      }),
      twice: cell('同一账户两约分开锁，不裂堆', async () => {
        const g = await start(); const n = funds(g); ok(post(g)); ok(post(g));
        assert.equal(funds(g), n - 2); assert.equal(new Set(rows(g).map((r) => r.id)).size, 2);
        whole(g, '两份托管'); conserved(g, '两份托管');
      }),
      'save-load': cell('锁款复演后余额仍不可用', async () => {
        const g = await opened(); const w = roundTrip(g, '招约'); assert.equal(funds(w), funds(g)); check(w, 'open');
      }),
    },
    act_obligation_accept: {
      depletion: cell('承约不预支报酬', async () => {
        const g = await opened(); const n = funds(g); ok(accept(g));
        assert.equal(funds(g), n); whole(g, '承约'); check(g, 'active');
      }),
      'cross-village': cell('记得约号也不能异地接约', async () => {
        const g = await opened(); apart(g); reject(g, accept); assert.equal(row(g).counterparty, null);
      }),
      'mid-change': cell('承约人死亡退回报酬', async () => {
        const g = await active(); const n = funds(g); kill(g, g.partner); assert.equal(funds(g), n + 1); check(g, 'cancelled');
      }),
      'empty-or-full': cell('无作业条款不能凭约号代采', async () => {
        const g = await active(); const r = row(g);
        assert.throws(() => commission(g.engine, g.state, r.id, g.partner, r.place, r.deliver.resource, 1));
      }),
      twice: cell('立约人不能自接，承约人不能重接', async () => {
        const g = await opened(); reject(g, (w) => act(w, 'accept', w.who)); ok(accept(g));
        reject(g, accept); assert.equal(row(g).counterparty, g.partner);
      }),
      'save-load': cell('复演后仍用接约期限', async () => {
        const g = await active({ duration: 1 }); const w = roundTrip(g, '接约');
        assert.equal(row(w).deadlineMinute, row(g).deadlineMinute); ok(w.advance(1)); check(w, 'breached');
      }),
    },
    act_obligation_fulfill: {
      depletion: cell('交货量超出余额不会释放托管', async () => {
        const g = await start(); const qty = wares(g, g.partner).balance + 1;
        ok(post(g, { qty })); ok(accept(g)); reject(g, fulfill); assert.equal(row(g).status, 'active');
      }),
      'cross-village': cell('异地交货拒绝且不支付', async () => {
        const g = await active(); apart(g); reject(g, fulfill); assert.equal(row(g).status, 'active');
      }),
      'mid-change': cell('逾期只退款，承约人没有罚款', async () => {
        const g = await active({ duration: 1 }); const r = row(g).reward.resource, n = total(g, r, g.partner);
        ok(g.advance(1)); reject(g, fulfill); assert.equal(total(g, r, g.partner), n); check(g, 'breached');
      }),
      'empty-or-full': cell('按毛量验货，按净量分账', async () => {
        const g = await active({ split: true }); const r = row(g).deliver.resource;
        const n = total(g, r); ok(fulfill(g)); assert.equal(total(g, r), n + 1); check(g, 'fulfilled');
      }),
      twice: cell('履约只付一次', async () => {
        const g = await active(); const r = row(g).reward.resource; const n = total(g, r, g.partner);
        ok(fulfill(g)); reject(g, fulfill); assert.equal(total(g, r, g.partner), n + 1); whole(g, '交付'); check(g, 'fulfilled');
      }),
      'save-load': cell('支付实物与收货经菜单复演', async () => {
        const g = await active(); const r = row(g).deliver.resource, n = total(g, r); ok(fulfill(g));
        const w = roundTrip(g, '履约'); assert.equal(total(w, r), n + 2); check(w, 'fulfilled');
      }),
    },
    act_obligation_cancel: {
      depletion: cell('退款解锁原余额', async () => {
        const g = await start(); const n = funds(g); ok(post(g)); ok(cancel(g));
        assert.equal(funds(g), n); whole(g, '撤约'); check(g, 'cancelled');
      }),
      'cross-village': cell('异地非立约人不能撤约', async () => {
        const g = await opened(); apart(g); reject(g, (w) => act(w, 'cancel')); assert.equal(row(g).status, 'open');
      }),
      'mid-change': cell('接约后立约人无权单撤', async () => {
        const g = await active(); reject(g, cancel); assert.equal(row(g).status, 'active');
      }),
      'empty-or-full': cell('分成约撤约无款可退', async () => {
        const g = await opened({ split: true }); const n = funds(g); ok(cancel(g)); assert.equal(funds(g), n);
      }),
      twice: cell('撤约不重复解锁', async () => {
        const g = await opened(); ok(cancel(g)); reject(g, cancel); assert.equal(row(g).status, 'cancelled');
      }),
      'save-load': cell('复演后不可接回已撤约', async () => {
        const g = await opened(); ok(cancel(g)); const w = roundTrip(g, '撤约');
        assert.equal(row(w).remaining, 0); check(w, 'cancelled'); reject(w, accept);
      }),
    },
  };
}
