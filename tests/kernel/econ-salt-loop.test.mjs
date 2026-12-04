// 城乡铜钱回流②：人每天要盐 → 自家存盐吃完 → 带铜钱进镇向有盐货的镇上人家买 → 吃上；真实开局只推进时间。
// 期望值按数据手算（钠 AI 1.5 g/日 = 3.813 g 盐；可用储备 10.5 mmol/kg），不抄实跑出来的数。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { supplyOf } from '../../server-plugin/rules/body/edible.mjs';
import { ratesOf } from '../../server-plugin/rules/body/metabolism.mjs';
import { bodyView } from '../../server-plugin/rules/body/body.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { accountsOf } from '../../server-plugin/rules/economy/ledger.mjs';
import { tradeRecords } from '../../server-plugin/rules/economy/trade.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf, dead, severity } from '../support/alive1-world.mjs';

const ROOT = testTempRoot('econ-salt-');
after(() => removeTempRoot(ROOT));
const SALT = 'res_salt';
const coin = (r) => r.startsWith('res_coin');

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

test('45 天：缺盐、进镇买盐、铜钱从村流到镇；没人死、账守恒、存读档复演一致', async (t) => {
  const { g, residents } = await openWorld(ROOT);
  const village = (id) => townOf(g, id) !== 'org_town_bs';
  const purse = () => residents.filter(village).reduce((n, id) => n + accountsOf(g.engine, g.state, id).filter((a) => coin(a.resource)).reduce((s, a) => s + a.balance, 0), 0);
  const coins0 = purse();
  const merchants = residents.filter((id) => rowsOf(g)[id].genesisStock?.[SALT] > 0);
  assert.ok(merchants.length > 0 && merchants.every((id) => townOf(g, id) === 'org_town_bs'), '前提：盐货在镇上人家手里');
  const lacked = new Set();
  for (let day = 1; day <= 45; day += 1) {
    assert.equal(g.advance(1440).ok, true, `第 ${day} 天`);
    for (const id of residents) if (severity(g, id, 'status_salt_deficit') >= 0.5) lacked.add(id);
    assert.deepEqual(conservationCheck(g.engine, g.state), [], `第 ${day} 天守恒`);
  }
  assert.deepEqual(residents.filter((id) => dead(g, id)), []);
  const bought = tradeRecords(g.engine, g.state).filter((r) => r.legs.some((l) => l.resource === SALT));
  const fromVillage = bought.filter((r) => r.legs.some((l) => coin(l.resource) && village(l.giver)) && r.legs.some((l) => l.resource === SALT && !village(l.giver)));
  assert.ok(lacked.size > 0, '有人缺过盐');
  // 买到 → 吃上：至少一名村民在向镇上人买到盐之后，真的吃下了盐。
  const eaten = g.logBook.entries.filter((e) => e.verb === 'verb_consume' && e.payload.item === 'item_salt');
  const ateBought = fromVillage.some((r) => r.legs.some((l) => l.resource === SALT && eaten.some((e) => e.payload.subject === r.parties.find((x) => x !== l.giver) && e.payload.at >= r.atMinute)));
  assert.ok(ateBought, '有村民买到盐之后吃上了');
  assert.ok(fromVillage.length > 0, '村民向镇上人买到了盐');
  // 回流通道本身：村民付给镇上盐家的铜钱。村庄 45 天铜钱总额还受卖粮收入影响，只记录不断言。
  const paid = fromVillage.reduce((n, r) => n + r.legs.filter((l) => coin(l.resource)).reduce((s, l) => s + l.qty, 0), 0);
  assert.ok(paid > 0, '村里的铜钱经买盐流到镇上');
  // 小件廉价货：一枚钱买得到不止一件，不被整数钱抬到一件一枚以上。
  assert.ok(bought.some((r) => r.legs.find((l) => l.resource === SALT).qty > r.legs.find((l) => coin(l.resource)).qty), '有一枚钱换多件的盐成交');
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: ROOT })).saveDigest, saved.saveDigest);
  t.diagnostic(`缺过盐 ${lacked.size} 人、盐成交 ${bought.length}（村买镇卖 ${fromVillage.length}）、村付盐钱 ${paid}、村铜钱总额 ${coins0}→${purse()}`);
});
