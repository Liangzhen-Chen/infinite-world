// 跨日建档 + 第二郡居民延迟物化之后存档、读档复演：saveDigest 逐字节相同，accounts、ledgerTotals、ledgerCounters、created 与整份 state 逐位相同。
// 数据改动同 day1-lazy-materialize.test.mjs 用例 3（只在内存里改：第二郡居民带出身、该郡开账本持有人）；读档用同一份改过的世界数据装配复演。真实引擎，不 mock。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readWorld, saveSlot } from '../../server-plugin/index.mjs';
import { mountKernel, slotReader } from '../../server-plugin/rules/load/mount.mjs';
import { readSlot } from '../../server-plugin/kernel/load/save.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { accountsOf } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { tableOfKind } from '../support/raw-boot.mjs';
import { kitOfOrigin, reserveLeft, homeKitOf, stapleResource, pantryOfPeople } from '../support/newcomer-reserve.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('../../world/bake/grid-w0.json', import.meta.url), 'utf8')) });
const json = (rel) => JSON.parse(readFileSync(new URL(`../../world/${rel}`, import.meta.url), 'utf8'));
const PERSONS = json('ontology/dimensions/person.json').rows;
const DAY = 1440;
// 第二郡（同 day1-lazy-materialize.test.mjs）：真实数据里有手写居民，化身开局不在这里。
const FAR_COUNTY = 'loc_county_xichui_huancheng';
const FAR_PLACE = 'loc_far_huancheng';
const FAR = Object.keys(PERSONS).filter((id) => PERSONS[id].homePlace === FAR_PLACE).sort();

function heldBy(g, id) {
  const out = {};
  for (const a of accountsOf(g.engine, g.state, id)) if (a.balance > 0) out[a.resource] = (out[a.resource] ?? 0) + a.balance;
  return out;
}

test('第 1 日跨日建档 + 第二郡居民延迟物化后存读档复演：saveDigest 相同，账本各键、created 与整份 state 逐位相同，守恒', () => {
  assert.ok(FAR.length >= 2, '前提：第二郡至少有两名手写居民');
  const origins = [...new Set(Object.values(PERSONS).map((p) => p.origin).filter((o) => typeof o === 'string'))];
  const originOf = Object.fromEntries(FAR.map((id, i) => [id, origins[i % origins.length]]));
  const raw = readWorld();
  for (const id of FAR) tableOfKind(raw, 'person').rows[id].origin = originOf[id];
  tableOfKind(raw, 'place').rows[FAR_COUNTY].ledgerHolder = true;
  const root = testTempRoot('day1-replay-');
  ROOTS.push(root);
  const caps = { digestCap: createDigestCap(), saveRoot: pathToFileURL(`${root}/`), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([]), bakes: BAKES };
  const g = mountKernel(raw, caps);

  assert.equal(g.advance(DAY).ok, true);
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  const [avatar] = controlledEntities(g.engine, g.state);
  for (const id of FAR) assert.equal(g.state.created[id], undefined, `前提：${id} 还没物化`);
  const moved = g.submitProposal({ effects: [{ op: 'move', subject: avatar, to: FAR_PLACE }] });
  assert.equal(moved.ok, true, JSON.stringify(moved));
  // 物化时另领住处那份（ALIVE-1 × 未物化储备，李白 12-02 批）：两人都没有家户，各一份器具（homeKitOf 从 starter_kit 推）；口粮按真实身体实发，只核至少 1 件。
  assert.ok(FAR.every((id) => typeof json('ontology/dimensions/person.json').rows[id].household !== 'string'), '前提：第二郡两人都没有家户');
  for (const id of FAR) {
    const { [stapleResource()]: ate, ...rest } = heldBy(g, id);
    const want = { ...kitOfOrigin(originOf[id]) };
    for (const [res, n] of [...Object.entries(homeKitOf()), ...Object.entries(pantryOfPeople(g, [id]))]) want[res] = (want[res] ?? 0) + n;
    assert.deepEqual(rest, want, `前提：${id} 物化并拿到家当`);
    assert.ok(ate >= 1, `前提：${id} 拿到住处口粮`);
  }
  for (const res of Object.keys(kitOfOrigin(originOf[FAR[0]]))) assert.equal(reserveLeft(g.state, res, FAR_COUNTY), 0, `前提：第二郡储备 ${res} 已划完`);
  assert.equal(g.advance(60).ok, true);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);

  const saved = saveSlot(g);
  assert.equal(typeof saved.saveDigest, 'string');
  const back = mountKernel(raw, caps, readSlot(slotReader(raw, caps), 0));
  assert.equal(back.saveDigest, saved.saveDigest, '复演后的 saveDigest 应与存前逐字节相同');
  for (const k of ['accounts', 'ledgerTotals', 'ledgerCounters', 'created']) assert.deepEqual(back.state[k], g.state[k], k);
  assert.deepEqual(back.state, g.state, '整份 state');
  assert.deepEqual(conservationCheck(back.engine, back.state), []);
});
