// 出价与分钱规则不得依赖计量单位（李白 12-04）：把盐和燕麦里的一种按另一个单件质量重新计量，同一个人、同样的亏空与钱，求购单动用的钱不该跟着变。
// 真实开局与正式挂单入口；单件质量只在内存里的数据副本上改（tests/support/raw-boot.mjs），仓库数据不动。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bidTotal, reconcileBids } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { accountsOf, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf } from '../support/alive1-world.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const ONE8 = 10n ** 8n;
const massKg = (item) => JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/item.json', import.meta.url), 'utf8')).rows[item].massKg;

test('出价上限只看比例：件数 q 与安全边际件数 n 同乘 20，出价逐位相同（n 大于钱数时也不进位成整个钱包）', async () => {
  const root = testTempRoot('bid-units-pure-');
  ROOTS.push(root);
  await openWorld(root);
  for (const [w, q, n] of [[15, 4, 18], [5, 1, 6], [40, 7, 9], [800, 3, 14]]) {
    for (const s of [ONE8 / 100n, ONE8 / 2n, ONE8]) assert.equal(bidTotal(w, q * 20, n * 20, null, s), bidTotal(w, q, n, null, s), `W=${w} q=${q} n=${n} s=${s}`);
  }
  assert.equal(bidTotal(15, 80, 360, null, ONE8), 4, '15 × 80 ÷ 360 = 3.33，向上取整');
});

/** 同一缺盐缺粮的买方挂盐单；priced 时同地先有人挂着盐与燕麦的卖单（两样都有参照价，按花钱成本分；否则按物理质量分）。 */
async function saltBid(mass, priced) {
  const root = testTempRoot(`bid-units-${priced ? 'priced' : 'blind'}-`);
  ROOTS.push(root);
  const g = await bootRaw((raw) => { tableOfKind(raw, 'item').rows.item_salt.massKg = mass; }, root);
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  const residents = Object.keys(g.state.minds).sort();
  const buyer = residents.find((id) => townOf(g, id) === 'org_town_bs' && accountsOf(g.engine, g.state, id).some((x) => x.resource.startsWith('res_coin') && x.balance >= 10));
  const now = clockMinute(g.engine, g.state);
  if (priced) {
    const seller = residents.find((id) => id !== buyer && townOf(g, id) === 'org_town_bs');
    assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: seller, to: placeOf(g.engine, g.state, buyer) }] }).ok, true);
    const coin = accountsOf(g.engine, g.state, buyer).find((x) => x.resource.startsWith('res_coin')).resource;
    const r = runTransaction(g.engine, g.state, (tx) => {
      const wantTo = openAccount(g.engine, g.state, seller, { kind: coin }, 'purpose_general', tx);
      // 盐故意标得很贵（100 克 40 铜），燕麦 2 件（1 千克）3 铜：花钱成本里盐占一大份，和按质量分明显不同。盐的件数按单件质量折。
      /** @type {Array<[string, number, number]>} 资源、件数、要价 */
      const asks = [['res_salt', Math.round(0.1 / mass), 40], ['res_oats', 2, 3]];
      for (const [resource, qty, price] of asks) {
        const from = openAccount(g.engine, g.state, seller, { kind: resource }, 'purpose_general', tx);
        post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account: from, delta: qty }], reason: 'verb_grant' }, tx);
        postOffer(g.engine, g.state, { from, qty, wantTo, wantQty: price, expiresAtMinute: null }, tx);
      }
    });
    assert.equal(r.ok, true, JSON.stringify(r.code));
  }
  const courses = needCourses(g.engine, g.state, buyer, now);
  const lacking = (id) => ({ ...courses.find((c) => c.row.id === id), s: ONE8 });
  const home = rowsOf(g)[buyer].homePlace;
  const known = { [home]: { bneed_salt: { item: 'item_salt', won: 1, lost: 0 }, bneed_satiety: { item: 'item_oats', won: 1, lost: 0 } } };
  reconcileBids(g.engine, g.state, buyer, now, [lacking('bneed_salt')], courses, known, now + 600, []);
  const offer = g.state.tradeOffers.offers.find((o) => o.maker === buyer && o.status === 'open' && o.want.resource === 'res_salt');
  assert.ok(offer, '挂出了求购单');
  return { coins: offer.give.qty, kg: offer.want.qty * mass };
}

for (const priced of [false, true]) {
  test(`盐按 1 克或按 20 克计量（${priced ? '有参照价：按花钱成本分' : '无参照价：按物理质量分'}）：盐单出的钱与要的质量同一量级`, async (t) => {
    const unit = massKg('item_salt');
    const small = await saltBid(unit, priced);
    const big = await saltBid(unit * 20, priced);
    t.diagnostic(JSON.stringify([small, big]));
    if (priced) assert.ok(small.coins > 1, `贵盐按成本分到的钱多于一枚 ${JSON.stringify(small)}`);
    // 大单位下件数向上取整（要得多一点），钱与质量各至多差这点零头：钱差一枚、质量差一件大单位。
    assert.ok(Math.abs(small.coins - big.coins) <= 1, JSON.stringify([small, big]));
    assert.ok(Math.abs(small.kg - big.kg) <= unit * 20, JSON.stringify([small, big]));
  });
}
