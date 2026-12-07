// 城乡铜钱回流因果链①（陶罐链）验收（李白 12-03 裁定第 5 问）：默认世界零注水、只推进时间实跑 45 天——
// 打水把陶罐用坏 → 缺件的人赶集求购 → 镇上陶匠见单后取土拾柴烧制 → 市集成交 → 村民的铜钱流到镇上。
// 同时守住：0 死亡、守恒 0 违例、同一份存档两次复演 saveDigest 逐字一致。
// 阶段性简化（总纲 1.3.3）：只验 45 天。原因与前置依赖：粮食种植收割未建，村里开局存粮 60 天；退场里程碑：农耕产出落地后改验多月稳态。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { saveSlot, loadSlot, replay_apply } from '../../../server-plugin/index.mjs';
import { conservationCheck } from '../../../server-plugin/rules/economy/ledger-check.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';
import { openWorld, dead, townOf, logTap } from '../../support/alive1-world.mjs';
import { tradeRecords } from '../../support/ledger-num.mjs';

const ROOT = testTempRoot('pot-chain-');
after(() => removeTempRoot(ROOT));
const DAYS = 45;
const POT = 'res_clay_pot';

test('45 天零注水：陶罐用坏、镇上烧新罐、村民拿铜钱买走；没人死、账平、两次复演一致', async (t) => {
  const { g, residents } = await openWorld(ROOT);
  // 成交记录只留最近一段观测窗口，逐日按序号收齐。
  const records = new Map();
  const legsOf = (e) => (Array.isArray(e.payload?.legs) ? e.payload.legs : []);
  // 带账腿的事件逐日收：日志簿只在内存留最近的窗口（线 8 Q2-1），45 天的事件不会一直都在。
  const legged = [];
  const tap = logTap(g);
  for (let day = 1; day <= DAYS; day += 1) {
    assert.equal(g.advance(1440).ok, true, `第 ${day} 天`);
    assert.deepEqual(conservationCheck(g.engine, g.state), [], `第 ${day} 天守恒`);
    for (const r of tradeRecords(g.engine, g.state)) records.set(r.seq, r);
    for (const e of tap()) if (legsOf(e).length > 0) legged.push(e);
  }
  assert.deepEqual(residents.filter((id) => dead(g, id)), []);
  const sum = (pick) => legged.reduce((n, e) => n + legsOf(e).filter(pick).reduce((s, l) => s + BigInt(l.qty), 0n), 0n);
  // 磨毁：残片只从碎裂来（加工来源出残料）。
  const shards = sum((l) => l.source !== undefined && l.resource === 'res_potsherd');
  // 烧制：成品罐从加工来源出，原料陶土、薪柴入加工去处，且都先从有限堆里取来。
  const fired = sum((l) => l.source !== undefined && l.resource === POT);
  const clayUsed = sum((l) => l.sink !== undefined && l.resource === 'res_clay');
  const woodUsed = sum((l) => l.sink !== undefined && l.resource === 'res_wood');
  assert.ok(shards > 0n && shards % 12n === 0n, `碎陶 ${shards} 片（每只 0.6 kg 碎 12 片）`);
  assert.ok(fired > 0n, '镇上烧出了新罐');
  // 配方一批：4 件陶土（各 1 kg）+ 1 件薪柴（2 kg）→ 5 只罐（各 0.6 kg）。
  assert.deepEqual([clayUsed, woodUsed], [fired / 5n * 4n, fired / 5n], `烧成 ${fired} 只`);
  // 村 → 镇：卖方住在镇上，买方的聚落隶属于卖方的镇，付的是钱。
  const parentOf = (org) => g.engine.registry.tables.get('org').rows[org]?.parent;
  let villageToTown = 0;
  let coins = 0n;
  for (const r of records.values()) {
    const pot = r.legs.find((l) => l.resource === POT);
    const money = r.legs.find((l) => l.resource !== POT);
    if (pot === undefined || money === undefined || money.giver === pot.giver) continue;
    if (parentOf(townOf(g, money.giver)) === townOf(g, pot.giver)) {
      villageToTown += 1;
      coins += BigInt(money.qty);
    }
  }
  assert.ok(villageToTown > 0, '村里人从镇上买到了罐');
  const saved = saveSlot(g);
  for (let n = 1; n <= 2; n += 1) {
    const replayed = replay_apply(loadSlot(saved, { saveRoot: ROOT }));
    assert.equal(replayed.saveDigest, saved.saveDigest, `第 ${n} 次复演`);
  }
  const trades = [...records.values()].filter((r) => r.legs.some((l) => l.resource === POT)).length;
  t.diagnostic(`磨毁 ${shards / 12n} 只、烧成 ${fired} 只（陶土 ${clayUsed} kg、薪柴 ${woodUsed} 件）、陶罐成交 ${trades} 笔、村→镇 ${villageToTown} 笔铜钱 ${coins}、死亡 0/${residents.length}`);
});
