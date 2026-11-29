// FIX-0B 写守卫黑盒验收（卡「1. 写守卫」，依据卷二:585）。出题方：Claude Haiku 5.5（haiku-orca-test-fix-0b）。
// 只经产品入口：init 返回的 world.act 开局、world.submitProposal 发 fact.set、saveSlot / loadSlot / replay_apply 存读复演。
// 不 mock 任何内核或规则，不调内部函数；可写性、取值域、数值有限性全部从 world/ontology/dimensions/person.json 表头读，不写死维度名。
// 临时根用 tests/accept/temp-root.mjs#testTempRoot，清理只用 removeTempRoot。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { express } from '../../support/express.mjs';
import { init, saveSlot, loadSlot, replay_apply } from '../../../server-plugin/index.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const PERSON_DIMS = JSON.parse(readFileSync(join(ROOT, 'world/ontology/dimensions/person.json'), 'utf8')).dimensions;
const NUMERIC = new Set(['number', 'integer']);
// 写者表锁定集合：state-owners 主文件与分片 created 段里 *.props.<维度> 且 rewrite:null 的维度（一次性读，不写死维度名）。
const OWNER_FILES = ['world/ontology/state-owners.json', ...readdirSync(join(ROOT, 'world/ontology/state-owners.d')).filter((f) => f.endsWith('.json')).map((f) => `world/ontology/state-owners.d/${f}`)];
const LOCKED = new Set(OWNER_FILES.flatMap((rel) => Object.entries(JSON.parse(readFileSync(join(ROOT, rel), 'utf8')).stateKeys?.created?.writers ?? {})
  .filter(([pat, spec]) => spec?.rewrite === null && /^\*\.props\.[^*.]+$/.test(pat)).map(([pat]) => pat.slice('*.props.'.length))));

const ROOTS = [];
const newRoot = (prefix) => {
  const r = testTempRoot(prefix);
  ROOTS.push(r);
  return r;
};
after(() => {
  for (const r of ROOTS.splice(0)) removeTempRoot(r);
});

// 开局：与 tests/e2e/vertical-slice-smoke.test.mjs 步 2 同一组选项（act_choose_origin 0/0/0/0），取新建的化身。
async function bootAvatar(root) {
  const env = await init(express.Router(), { saveRoot: root });
  const before = new Set(Object.keys(env.state.created ?? {}));
  const r = await env.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, `前提：开局选来历应成功：${JSON.stringify(r)}`);
  const added = Object.keys(env.state.created ?? {}).filter((id) => !before.has(id) && env.state.created[id].kind === 'person');
  assert.equal(added.length, 1, '前提：开局应新建恰一个化身');
  return { env, avatar: added[0] };
}

const propsOf = (env, id) => {
  const rec = env.state.created[id];
  return rec.props ?? rec;
};

const setFact = (env, avatar, field, payload) =>
  env.submitProposal({ effects: [{ op: 'fact.set', entity: avatar, field, ...payload }] });

// 存读复演：存槽 → 读档 → replay_apply，saveDigest 须逐字节相同。
function saveReplayDigests(env, root) {
  const saved = saveSlot(env, 0);
  const replayed = replay_apply(loadSlot(saved, { saveRoot: root }));
  return { saved: saved.saveDigest, replayed: replayed.saveDigest };
}

test('1a. 表头 modifiable:false 的数值维度拒写：fact.set 被拒，化身该维度值不变', async () => {
  const root = newRoot('fix0b-guard-frozen-');
  const { env, avatar } = await bootAvatar(root);
  // 受测集合：表头 modifiable:false 的数值维度中，写者表锁定（rewrite:null）的那些。modifiable:false 不再等于锁定（如 focusSince 已解锁可写）。
  const frozen = Object.keys(PERSON_DIMS).filter((k) => PERSON_DIMS[k].modifiable === false && NUMERIC.has(PERSON_DIMS[k].type) && LOCKED.has(k));
  assert.ok(frozen.includes('birthMinute') && frozen.includes('adultMassKg'), '前提：表头应把 birthMinute、adultMassKg 标为 modifiable:false');
  const failed = [];
  for (const dim of frozen) {
    const before = propsOf(env, avatar)[dim];
    const r = await setFact(env, avatar, dim, { value: 1 });
    if (r.ok !== false) failed.push(`${dim}（返回 ${JSON.stringify(r)}）`);
    assert.deepEqual(propsOf(env, avatar)[dim], before, `被拒的写入不应改动 ${dim}`);
  }
  assert.deepEqual(failed, [], '以下写者表锁定的维度的 fact.set 未被拒');
});

test('1b. 表头 modifiable:false 的维度，取值为负或越界也拒写（birthMinute=-999999、adultMassKg=-500 为复现用例）', async () => {
  const root = newRoot('fix0b-guard-value-');
  const { env, avatar } = await bootAvatar(root);
  const rA = await setFact(env, avatar, 'birthMinute', { value: -999999 });
  assert.equal(rA.ok, false, `birthMinute=-999999 应被拒：${JSON.stringify(rA)}`);
  const rB = await setFact(env, avatar, 'adultMassKg', { value: -500 });
  assert.equal(rB.ok, false, `adultMassKg=-500 应被拒：${JSON.stringify(rB)}`);
});

test('1c. 表头 modifiable:true 且有有限下界的数值维度，越下界的 fact.set 被拒（取值域来自表头 domain）', async () => {
  const root = newRoot('fix0b-guard-domain-');
  const { env, avatar } = await bootAvatar(root);
  const bounded = Object.keys(PERSON_DIMS).filter((k) => {
    const d = PERSON_DIMS[k];
    return d.modifiable === true && NUMERIC.has(d.type) && Array.isArray(d.domain) && typeof d.domain[0] === 'number';
  });
  assert.ok(bounded.length > 0, '前提：表头应有带有限下界的可写数值维度');
  const failed = [];
  for (const dim of bounded) {
    const lo = PERSON_DIMS[dim].domain[0];
    const r = await setFact(env, avatar, dim, { value: lo - 1 });
    if (r.ok !== false) failed.push(`${dim}=${lo - 1}（返回 ${JSON.stringify(r)}）`);
  }
  assert.deepEqual(failed, [], '以下越下界的写入未被拒');
});

test('1d. 对未设的数值维度做 delta:1 不产生 NaN：若成功则值有限；随后存槽、读档 saveDigest 逐字节一致', async () => {
  const root = newRoot('fix0b-guard-nan-');
  const { env, avatar } = await bootAvatar(root);
  const props = propsOf(env, avatar);
  // 从表头找一个可写、数值、化身上未设的维度（不写死名字）。
  const unset = Object.keys(PERSON_DIMS).find((k) => PERSON_DIMS[k].modifiable === true && NUMERIC.has(PERSON_DIMS[k].type) && !Object.hasOwn(props, k));
  assert.ok(unset, '前提：化身上应有一个未设的可写数值维度');
  const r = await setFact(env, avatar, unset, { delta: 1 });
  if (r.ok === true) {
    const v = propsOf(env, avatar)[unset];
    assert.equal(typeof v, 'number', `delta 成功后 ${unset} 应为数`);
    assert.ok(Number.isFinite(v), `delta 成功后 ${unset} 应为有限值，实得 ${v}`);
  }
  // 无论提案成败，存档都不能毁：存槽与读档复演必须成功且摘要一致。
  const { saved, replayed } = saveReplayDigests(env, root);
  assert.equal(replayed, saved, 'saveDigest 应逐字节相同');
});

test('1e. 对未设的、表头 modifiable:false 的 fatKg 做 delta:1 被拒，存读复演仍一致', async () => {
  const root = newRoot('fix0b-guard-fatkg-');
  const { env, avatar } = await bootAvatar(root);
  assert.equal(PERSON_DIMS.fatKg?.modifiable, false, '前提：表头 fatKg 应为 modifiable:false');
  assert.equal(Object.hasOwn(propsOf(env, avatar), 'fatKg'), false, '前提：化身上 fatKg 未设');
  const r = await setFact(env, avatar, 'fatKg', { delta: 1 });
  assert.equal(r.ok, false, `对 fatKg 的 delta 写入应被拒：${JSON.stringify(r)}`);
  const { saved, replayed } = saveReplayDigests(env, root);
  assert.equal(replayed, saved, 'saveDigest 应逐字节相同');
});
