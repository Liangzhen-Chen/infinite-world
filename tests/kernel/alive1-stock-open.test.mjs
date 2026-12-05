// ALIVE-1 PR-A 第 1、2 步单测：存量单元开局开户（openStocks）。写码方自补，不作验收依据。
// 期望值按 P 表手算（PR-A 参数表 P1、P14；李白依亮圳 2026-11-30 11:05 授权批复 Q2：开局装满），不抄仓库此刻的输出；真实引擎初始化，不 mock。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { init, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { express } from '../support/express.mjs';
import { bootRaw, tableOfKind } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOTS = [];
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const W = new URL('../../world/', import.meta.url);
const placeDoc = JSON.parse(readFileSync(new URL('ontology/dimensions/place.json', W), 'utf8'));
// P14：只有 ledgerHolder 为真的存量单元行开户（现数据：大河）。P1：大河 capacityM3 = 2,384,304,000（现有 generated 数据，不改）。
const RIVER = 'loc_water_river_dahe';
const RIVER_CAPACITY_M3 = 2384304000;
const STOCK_RES = 'res_mat_water';

// 五个主点（白石、桑坂、苇汀、砾泉、榆坡）与各自含水层（P2：capacityM3 = floor(10000 m2 × 等效水深 0.8 m) = 8000）、水井（9 m2 = 3×3 细格）。
const MAINS = ['loc_bs', 'loc_bs_sangban', 'loc_bs_weiting', 'loc_bs_liquan', 'loc_bs_yupo'];
const AQUIFER_OF = Object.fromEntries(MAINS.map((m) => [m, Object.keys(placeDoc.rows).find((id) => placeDoc.rows[id].classes?.includes('comp_volume') && placeDoc.rows[id].parent === m)]));
const AQUIFER_M3 = Math.floor(10000 * 0.8);
const WELL_CELLS = 3 * 3;

test('1. 开局开户：6 处水源（大河 + 5 个含水层）各开一户，余额按 P1、P2 手算，src_genesis 累计 = 余额之和，守恒核对为空', async () => {
  const w = await init(express.Router(), { saveRoot: root('alive1-open-') });
  const aquifers = MAINS.map((m) => AQUIFER_OF[m]);
  assert.equal(aquifers.every((id) => typeof id === 'string'), true, '每个主点各有一个含水层行');
  const holders = [...aquifers, RIVER].sort();
  const holdersWithStock = Object.keys(w.state.accounts).filter((h) => Object.values(w.state.accounts[h]).some((byRes) => STOCK_RES in byRes)).sort();
  assert.deepEqual(holdersWithStock, holders, '水源账户只开在 ledgerHolder 为真的存量单元上，且恰 6 处（P14）');
  for (const id of aquifers) assert.deepEqual(Object.values(w.state.accounts[id].purpose_stock_reserve[STOCK_RES]), [String(AQUIFER_M3 * 1000000)], `${id}：8,000 m3 按毫升记（1 单位 = 1 mL）`);
  assert.deepEqual(Object.values(w.state.accounts[RIVER].purpose_stock_reserve[STOCK_RES]), [String(BigInt(RIVER_CAPACITY_M3) * 1000000n)], '大河一户，余额 = capacityM3（P1）');
  assert.equal(w.state.ledgerTotals[STOCK_RES].src_genesis.cumulative, String(BigInt(RIVER_CAPACITY_M3 + 5 * AQUIFER_M3) * 1000000n), 'src_genesis 累计 = 6 处余额之和');
  assert.deepEqual(conservationCheck(w.engine, w.state), []);
});

test('1b. 5 口井：accessStock 指向各自主点的含水层；占地 9 格；与其他所有建筑占格互不相交，且在主点所在区格内', async () => {
  const w = await init(express.Router(), { saveRoot: root('alive1-wells-') });
  const fp = w.engine.bake.footprints;
  const wells = MAINS.map((m) => Object.keys(placeDoc.rows).filter((id) => placeDoc.rows[id].intendedType === 'fac_well' && placeDoc.rows[id].parent === m));
  assert.deepEqual(wells.map((l) => l.length), [1, 1, 1, 1, 1], '每个主点一口井');
  const key = (c) => `${c.x},${c.y}`;
  for (const [i, m] of MAINS.entries()) {
    const id = wells[i][0];
    assert.equal(dimOrNull(w.engine, w.state, 'place', id, 'accessStock')?.value, AQUIFER_OF[m]);
    const mine = fp.cellsOf(id);
    assert.equal(mine.length, WELL_CELLS);
    const xy = new Set(mine.map(key));
    for (const other of fp.ids) {
      if (other === id) continue;
      assert.equal(fp.cellsOf(other).some((c) => xy.has(key(c))), false, `${id} 与 ${other} 占格相交`);
    }
    const [cx0, cy0, cx1, cy1] = w.engine.bake.regions.geometryOf(m).bbox;
    for (const c of mine) assert.equal(c.x >= cx0 * 100 && c.x < cx1 * 100 && c.y >= cy0 * 100 && c.y < cy1 * 100, true, `${id} 在 ${m} 区格内`);
  }
});

test('2. 取用点读数：loc_hw_dock 的 accessStock 指向大河；没写的行读不到（onUnknown skip，不是默认值）', async () => {
  const w = await init(express.Router(), { saveRoot: root('alive1-access-') });
  assert.equal(dimOrNull(w.engine, w.state, 'place', 'loc_hw_dock', 'accessStock')?.value, RIVER);
  assert.equal(dimOrNull(w.engine, w.state, 'place', 'loc_hw', 'accessStock'), null);
});

test('3. 存读档复演：saveDigest 逐字节一致，水源余额不另存、复演后相同', async () => {
  const saveRoot = root('alive1-replay-');
  const w = await init(express.Router(), { saveRoot });
  const manifest = w.save(0);
  const back = replay_apply(loadSlot({ slot: 0 }, { saveRoot }));
  assert.equal(back.saveDigest, manifest.saveDigest);
  assert.deepEqual(back.state.accounts[RIVER], w.state.accounts[RIVER]);
  assert.deepEqual(back.state.ledgerTotals[STOCK_RES], w.state.ledgerTotals[STOCK_RES]);
});

/** 在内存里的世界数据副本上改一处后装配一局（加载或开局被拒则抛；仓库文件不动）。 */
async function bootEdited(mutate) {
  return bootRaw(mutate, root('alive1-bad-'));
}

test('4. 坏数据整笔开局拒收：液体找不到恰一条资源条目，或装满量不是正整数，开局即抛，不静默跳过', async () => {
  // 水体行装的液体在资源词表里找不到对应条目：openStocks 自己拒（E-DIM-REF-MISSING）。
  await assert.rejects(bootEdited((raw) => { tableOfKind(raw, 'place').rows[AQUIFER_OF.loc_bs].liquid = 'mat_soil'; }), /E-DIM-REF-MISSING/);
  // 水源资源条目丢了 material：第 2 步加载期取用配对核对先拒（该产物没有配对的水源资源，E-DIM-STRUCT-FIELD）。
  await assert.rejects(bootEdited((raw) => { delete raw.vocabDoc.families.resource.entries[STOCK_RES].material; }), /E-DIM-STRUCT-FIELD/);
  await assert.rejects(bootEdited((raw) => { tableOfKind(raw, 'place').generated[RIVER].capacityM3 = 0; }));
  // 对照：不动数据的副本照常开局。
  const ok = await bootEdited(() => {});
  assert.equal(ok.state.accounts[RIVER].purpose_stock_reserve[STOCK_RES] !== undefined, true);
});
