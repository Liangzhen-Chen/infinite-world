// 出价与分钱规则不得依赖计量单位（李白 12-04）：把盐和燕麦里的一种按另一个单件质量重新计量，同一个人、同样的亏空与钱，求购单动用的钱不该跟着变。
// 真实开局与正式挂单入口；单件质量只在内存里的数据副本上改（tests/support/raw-boot.mjs），仓库数据不动。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bidTotal, reconcileBids } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { kindOfEntity } from '../../server-plugin/kernel/storage.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { householdOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { postOffer } from '../../server-plugin/rules/economy/offers.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf } from '../support/alive1-world.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const ONE8 = 10n ** 8n;
const massKg = (item) => JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/item.json', import.meta.url), 'utf8')).rows[item].massKg;

test('出价上限只看比例：件数 q 与安全边际件数 n 同乘 20，出价逐位相同（n 大于钱数时也不进位成整个钱包）', async () => {
  const root = testTempRoot('bid-units-pure-');
  ROOTS.push(root);
  await openWorld(root);
  for (const [w, q, n] of [[15n, 4n, 18n], [5n, 1n, 6n], [40n, 7n, 9n], [800n, 3n, 14n]]) {
    for (const s of [ONE8 / 100n, ONE8 / 2n, ONE8]) assert.equal(bidTotal(w, q * 20n, n * 20n, null, s), bidTotal(w, q, n, null, s), `W=${w} q=${q} n=${n} s=${s}`);
  }
  assert.equal(bidTotal(15n, 80n, 360n, null, ONE8), 4n, '15 × 80 ÷ 360 = 3.33，向上取整');
});

/** 同一缺盐缺粮的买方挂一张单（缺哪条、买哪样、哪样改单件质量由参数定）；priced 时同地先有人挂着盐与燕麦的卖单（两样都有参照价，按花钱成本分；否则按物理质量分）。 */
async function bidFor({ need, resource, measured }, mass, priced, deficit8 = ONE8, bare = false) {
  const root = testTempRoot(`bid-units-${priced ? 'priced' : 'blind'}-`);
  ROOTS.push(root);
  const g = await bootRaw((raw) => { tableOfKind(raw, 'item').rows[measured].massKg = mass;
    // 改燕麦单件质量时配方的原料件数按同一质量（2 kg）折算，否则加载期质量守恒拒收。
    if (measured === 'item_oats') tableOfKind(raw, 'recipe').rows.recipe_pound_oat_meal.inputs.groups[0][0].qty = Math.round(2 / mass); }, root);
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
      // 盐故意标得很贵（100 克 40 铜），燕麦 1 千克 3 铜：花钱成本里盐占一大份，和按质量分明显不同。两样的件数都按单件质量折。
      /** @type {Array<[string, number, number]>} 资源、件数、要价 */
      const asks = [['res_salt', Math.round(0.1 / (measured === 'item_salt' ? mass : massKg('item_salt'))), 40], ['res_oats', Math.round(1 / (measured === 'item_oats' ? mass : massKg('item_oats'))), 3]];
      for (const [goods, qty, price] of asks) {
        const from = openAccount(g.engine, g.state, seller, { kind: goods }, 'purpose_general', tx);
        post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: goods, qty }, { account: from, delta: qty }], reason: 'verb_grant' }, tx);
        postOffer(g.engine, g.state, { from, qty, wantTo, wantQty: price, expiresAtMinute: now + 1440 }, tx);
      }
    });
    assert.equal(r.ok, true, JSON.stringify(r.code));
  }
  if (bare) {
    // 全户这种货经账本记入损耗（同户有存粮时只补本人亏空，不再备全户的量）。
    const { house, members } = householdOf(g.engine, g.state, buyer);
    const r = runTransaction(g.engine, g.state, (tx) => {
      for (const holder of [house, ...members]) for (const x of accountsOf(g.engine, g.state, holder).filter((y) => y.resource === resource && y.balance > 0)) post(g.engine, g.state, { legs: [{ account: x.account, delta: -x.balance }, { sink: 'sink_loss', resource, qty: x.balance }], reason: 'verb_take' }, tx);
    });
    assert.equal(r.ok, true, JSON.stringify(r.code));
  }
  const courses = needCourses(g.engine, g.state, buyer, now);
  const lacking = (id) => ({ ...courses.find((c) => c.row.id === id), s: deficit8 });
  const home = rowsOf(g)[buyer].homePlace;
  const known = { [home]: { bneed_salt: { item: 'item_salt', won: 1, lost: 0 }, bneed_satiety: { item: 'item_oats', won: 1, lost: 0 } } };
  reconcileBids(g.engine, g.state, buyer, now, [lacking(need)], courses, known, now + 600, []);
  const offer = g.state.tradeOffers.offers.find((o) => o.maker === buyer && o.status === 'open' && o.want.resource === resource);
  assert.ok(offer, '挂出了求购单');
  return { coins: Number(offer.give.qty), kg: Number(offer.want.qty) * mass, pieces: BigInt(offer.want.qty), g, buyer, now, course: courses.find((c) => c.row.id === need) };
}

const view = ({ coins, kg }) => ({ coins, kg });

const SALT = { need: 'bneed_salt', resource: 'res_salt', measured: 'item_salt' };
for (const priced of [false, true]) {
  test(`盐按 1 克或按 20 克计量（${priced ? '有参照价：按花钱成本分' : '无参照价：按物理质量分'}）：盐单出的钱与要的质量同一量级`, async (t) => {
    const unit = massKg('item_salt');
    const small = await bidFor(SALT, unit, priced);
    const big = await bidFor(SALT, unit * 20, priced);
    t.diagnostic(JSON.stringify([view(small), view(big)]));
    if (priced) assert.ok(small.coins > 1, `贵盐按成本分到的钱多于一枚 ${JSON.stringify(view(small))}`);
    // 大单位下件数向上取整（要得多一点），钱与质量各至多差这点零头：钱差一枚、质量差一件大单位。
    assert.ok(Math.abs(small.coins - big.coins) <= 1, JSON.stringify([view(small), view(big)]));
    assert.ok(Math.abs(small.kg - big.kg) <= unit * 20, JSON.stringify([view(small), view(big)]));
  });
}

// 致死口粮（李白 12-05 裁定 #121 甲）：燕麦按 1 克与按 500 克计量，求购单的钱与质量同一量级；成交批量不随单位变细。
const OATS = { need: 'bneed_satiety', resource: 'res_oats', measured: 'item_oats' };
for (const priced of [false, true]) {
  test(`致死口粮按 1 克或按 500 克计量（${priced ? '有参照价' : '无参照价'}）：出的钱与要的质量同一量级`, async (t) => {
    const unit = massKg('item_oats');
    const small = await bidFor(OATS, unit, priced);
    const big = await bidFor(OATS, unit * 500, priced);
    t.diagnostic(JSON.stringify([view(small), view(big)]));
    assert.ok(Math.abs(small.coins - big.coins) <= 1, JSON.stringify([view(small), view(big)]));
    assert.ok(Math.abs(small.kg - big.kg) <= unit * 500, JSON.stringify([view(small), view(big)]));
  });
}

// 致死需要的收尾（李白 12-05 裁定 #121 甲）：亏空小到一件就填平时，仍按一枚钱在安全边际内换得到的件数 ⌊n ÷ w⌋ 要货。
// n、w 手算：安全边际天数按规则表 economyLedger.sellBuffer 由本人属性线性取值；n = ⌈醒着的日耗严重度 × 天数 ÷ 一件减的严重度⌉；w = 本人余额最多的一户铜钱。
test('致死口粮亏空只差一件时，求购单仍按一铜多件要货：件数 = ⌊n ÷ w⌋', async () => {
  const { g, buyer, course, pieces, now } = await bidFor(OATS, massKg('item_oats'), false, 1n, true);
  const rule = g.engine.docData.tableDocs.economyLedger.rows.find((r) => r.key === 'sellBuffer').value;
  const attr = Number(dim(g.engine, g.state, kindOfEntity(g.engine, g.state, buyer), buyer, 'attributes').value[rule.attr]);
  const [lo, hi] = rule.attrRange;
  const days = rule.days[0] + (rule.days[1] - rule.days[0]) * (Math.min(hi, Math.max(lo, attr)) - lo) / (hi - lo);
  const piece = pieceRelief(g.engine, g.state, buyer, 'item_oats', course);
  const others = householdOf(g.engine, g.state, buyer).members.filter((m) => m !== buyer).flatMap((m) => needCourses(g.engine, g.state, m, now));
  // 全户日耗直接从 needCourses 手算（本人 awake + 各人 awake × r ÷ 本人 r，向下取整），不调生产函数。
  const daily = others.filter((o) => o.row.id === course.row.id).reduce((sum, o) => sum + (o.awake * o.r) / course.r, course.awake);
  const n = BigInt(Math.ceil(Number(daily) * days / Number(piece)));
  const w = accountsOf(g.engine, g.state, buyer).filter((a) => a.resource.startsWith('res_coin')).reduce((m, a) => Math.max(m, a.balance), 0);
  const each = n / BigInt(w);
  assert.ok(each > 1n, `前提：一枚钱换得到多件（n=${n} w=${w}）`);
  assert.equal(pieces, each, `n=${n} w=${w} now=${now}`);
});
