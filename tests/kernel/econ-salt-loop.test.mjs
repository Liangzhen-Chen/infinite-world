// 城乡铜钱回流②：人每天要盐 → 自家存盐吃完 → 带铜钱进镇向有盐货的镇上人家买 → 吃上；真实开局只推进时间。
// 期望值按数据手算（钠 AI 1.5 g/日 = 3.813 g 盐；可用储备 10.5 mmol/kg），不抄实跑出来的数。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { supplyOf } from '../../server-plugin/rules/body/edible.mjs';
import { ratesOf } from '../../server-plugin/rules/body/metabolism.mjs';
import { bodyView } from '../../server-plugin/rules/body/body.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { accountsOf, lotSpot, parseAccount } from '../../server-plugin/rules/economy/ledger.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { reconcileBids } from '../../server-plugin/rules/economy/trade-mind.mjs';
import { tradeRecords } from '../../server-plugin/rules/economy/trade.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf, dead, severity } from '../support/alive1-world.mjs';

const ROOT = testTempRoot('econ-salt-');
after(() => removeTempRoot(ROOT));
const SALT = 'res_salt';
const coin = (r) => r.startsWith('res_coin');
const massKgOf = (item) => JSON.parse(readFileSync(new URL('../../world/ontology/dimensions/item.json', import.meta.url), 'utf8')).rows[item].massKg;

test('盐分只来自带盐分的东西；成人日需与储备按生理数据算', async () => {
  const { g, residents } = await openWorld(ROOT);
  const supply = (item) => supplyOf(g.engine, g.state, residents[0], item, 1).get('bneed_salt') ?? 0;
  assert.equal(supply('item_oats'), 0, '净需口径：主食不算补盐');
  assert.equal(supply('item_water'), 0);
  // 1 kg 粗盐：可食 0.925 × 干物 0.99 × 200 份 × 吸收 0.98。
  assert.ok(Math.abs(supply('item_salt') - 0.925 * 0.99 * 200 * 0.98) < 0.02, String(supply('item_salt')));
  const adult = residents.find((id) => Math.abs(bodyView(g.engine, g.state, id).massKg.value - 65) < 10);
  const mass = bodyView(g.engine, g.state, adult).massKg.value;
  const need = ratesOf(g.engine, g.state, adult).salt.base;
  // 70 kg 成人 3.813 g/日 = 0.7626 份；按能量代谢缩放，65 kg 上下在其 0.85–1.1 倍内。
  assert.ok(need > 0.65 && need < 0.84, String(need));
  const course = needCourses(g.engine, g.state, adult, g.state.clock?.minute ?? 0).find((c) => c.row.id === 'bneed_salt');
  const days = Number(10n ** 8n) / Number(course.awake);
  assert.ok(Math.abs(days - (mass * 0.12273) / need) < 0.1, `储备够吃 ${days} 天`);
});

test('小件廉价货一铜多件：钱不多的人缺一件的盐量，求购单是一枚钱要好几件', async () => {
  const { g, residents } = await openWorld(ROOT);
  // 农庄成人开局铜钱数（规则表 residentMoney）：村里手上就这点钱的人。
  const little = Object(ruleValue(g.engine.docData, 'economyLedger', 'residentMoney')).byOrgKind.orgkind_village;
  const buyer = residents.find((id) => townOf(g, id) !== 'org_town_bs' && accountsOf(g.engine, g.state, id).filter((a) => coin(a.resource)).reduce((n, a) => n + a.balance, 0) === little);
  assert.ok(buyer, '前提：有手上只有农庄开局那点钱的村民');
  const now = g.state.clock?.minute ?? 0;
  const courses = needCourses(g.engine, g.state, buyer, now);
  const salt = courses.find((c) => c.row.id === 'bneed_salt');
  const home = rowsOf(g)[buyer].homePlace;
  const known = { [home]: { bneed_salt: { item: 'item_salt', won: 1, lost: 0 }, bneed_satiety: { item: 'item_oats', won: 1, lost: 0 } } };
  // 亏空恰一件盐能填平（手算：一件的质量读物品数据 × 每千克实得 ÷ 储备份数），照说只要买一件。
  const one = BigInt(Math.floor(supplyOf(g.engine, g.state, buyer, 'item_salt', massKgOf('item_salt')).get('bneed_salt') / (bodyView(g.engine, g.state, buyer).massKg.value * 0.12273) * 1e8));
  reconcileBids(g.engine, g.state, buyer, now, [{ ...salt, s: one - 1000n }], courses, known, now + 600, []);
  const offer = g.state.tradeOffers.offers.find((o) => o.maker === buyer && o.want.resource === SALT);
  assert.ok(offer, '挂出了求购单');
  assert.equal(offer.give.qty, 1, JSON.stringify([offer.give, offer.want]));
  assert.ok(offer.want.qty >= 2, `一枚钱要 ${offer.want.qty} 件`);
});

/** 45 天实跑只跑一次，下面各条各看一件事：一条红不挡住别条。 */
let run45;
const world45 = () => (run45 ??= (async () => {
  const { g, residents } = await openWorld(ROOT);
  const village = (id) => townOf(g, id) !== 'org_town_bs';
  const purse = () => residents.filter(village).reduce((n, id) => n + accountsOf(g.engine, g.state, id).filter((a) => coin(a.resource)).reduce((s, a) => s + a.balance, 0), 0);
  const coins0 = purse();
  const lacked = new Set();
  const broken = [];
  for (let day = 1; day <= 45; day += 1) {
    assert.equal(g.advance(1440).ok, true, `第 ${day} 天`);
    for (const id of residents) if (severity(g, id, 'status_salt_deficit') >= 0.5) lacked.add(id);
    broken.push(...conservationCheck(g.engine, g.state));
  }
  const bought = tradeRecords(g.engine, g.state).filter((r) => r.legs.some((l) => l.resource === SALT));
  const fromVillage = bought.filter((r) => r.legs.some((l) => coin(l.resource) && village(l.giver)) && r.legs.some((l) => l.resource === SALT && !village(l.giver)));
  const paid = fromVillage.reduce((n, r) => n + r.legs.filter((l) => coin(l.resource)).reduce((s, l) => s + l.qty, 0), 0);
  return { g, residents, coins0, coins1: purse(), lacked, broken, bought, fromVillage, paid };
})());

test('45 天前提：盐货在镇上人家手里', async () => {
  const { g, residents } = await world45();
  const merchants = residents.filter((id) => rowsOf(g)[id].genesisStock?.[SALT] > 0);
  assert.ok(merchants.length > 0 && merchants.every((id) => townOf(g, id) === 'org_town_bs'));
});

test('45 天：有人缺过盐、没人死、账天天守恒', async () => {
  const { g, residents, lacked, broken } = await world45();
  assert.ok(lacked.size > 0, '有人缺过盐');
  assert.deepEqual(residents.filter((id) => dead(g, id)), []);
  assert.deepEqual(broken, []);
});

test('45 天：村里的铜钱经买盐流到镇上', async () => {
  const { paid } = await world45();
  // 村庄铜钱总额还受卖粮收入影响，只在诊断里记录。
  assert.ok(paid > 0, `村付盐钱 ${paid}`);
});

test('45 天：有村民一枚钱买到两件以上的盐', async () => {
  const { fromVillage } = await world45();
  assert.ok(fromVillage.some((r) => r.legs.find((l) => coin(l.resource)).qty === 1 && r.legs.find((l) => l.resource === SALT).qty >= 2));
});

/** 村民每笔买盐的每件价（铜/件）的中位数。 */
const medianPrice = (fromVillage) => {
  const prices = fromVillage.map((r) => r.legs.find((l) => coin(l.resource)).qty / r.legs.find((l) => l.resource === SALT).qty).sort((a, b) => a - b);
  const mid = prices.length >> 1;
  return prices.length % 2 === 1 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
};

test('45 天：盐价在合理量级——村民买盐的中位每件价不到 1 铜', async (t) => {
  const { fromVillage } = await world45();
  assert.ok(fromVillage.length > 0, '前提：村民买过盐');
  const median = medianPrice(fromVillage);
  t.diagnostic(`村民买盐中位每件价 ${median} 铜（${fromVillage.length} 笔）`);
  assert.ok(median < 1, `中位每件价 ${median} 铜`);
});

test('45 天：村民买到盐之后吃的正是随身买来的那批', async () => {
  const { g, fromVillage } = await world45();
  const eaten = g.logBook.entries.filter((e) => e.verb === 'verb_consume' && e.payload.item === 'item_salt');
  // 买来的盐进买主自己名下随身（没有落点）的账户；家里的存盐记在家户名下或放在住处。
  const carried = (id) => new Set(accountsOf(g.engine, g.state, id).filter((a) => a.resource === SALT && lotSpot(g.engine, g.state, a.account) === null).map((a) => parseAccount(g.engine, a.account).key));
  const ateBought = fromVillage.some((r) => {
    const buyer = r.parties.find((x) => x !== r.legs.find((l) => l.resource === SALT).giver);
    const lots = carried(buyer);
    return eaten.some((e) => e.payload.subject === buyer && e.payload.at >= r.atMinute && lots.has(e.payload.lot));
  });
  assert.ok(ateBought, '有村民吃下了买来的盐');
});

test('45 天：存读档复演逐字一致', async (t) => {
  const { g, coins0, coins1, lacked, bought, fromVillage, paid } = await world45();
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: ROOT })).saveDigest, saved.saveDigest);
  t.diagnostic(`缺过盐 ${lacked.size} 人、盐成交 ${bought.length}（村买镇卖 ${fromVillage.length}）、村付盐钱 ${paid}、村铜钱总额 ${coins0}→${coins1}`);
});
