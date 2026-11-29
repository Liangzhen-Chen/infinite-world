// SLIM-1A 黑盒验收 ① 写守卫（卷二:535 writePath、卷二:585 写守卫）。出题方：Claude Haiku 5.5（标识 haiku-orca-test-slim-1a）。
// 锁定维度不从代码写死：从 world/ontology/state-owners.json 与 state-owners.d/*.json 的 created 写者表读出
//   「*.props.<维度>」且 rewrite 为 null 的键（已有值再写拒、新建实体首写放行）；
//   派生维度从化身种类的表头读：带 derived 且无 allowExplicit 的一律拒写（E-DIM-DERIVED-WRITTEN）。
// 只经产品入口与 kernelApi 写口：init 开局、submitProposal 发 fact.set、runTransaction 内直调 kernelApi writePath / createEntity。
// 不 mock，不跳过：读不到锁定维度即断言失败（不 skip）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { express } from '../../support/express.mjs';
import { init } from '../../../server-plugin/index.mjs';
import { writePath, createEntity } from '../../../server-plugin/kernel/storage.mjs';
import { runTransaction } from '../../../server-plugin/kernel/transaction.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const NUMERIC = new Set(['number', 'integer']);

// 每个用例自建的临时根，用完即删（不留目录）。
async function withRoot(prefix, fn) {
  const root = testTempRoot(prefix);
  try {
    return await fn(root);
  } finally {
    removeTempRoot(root);
  }
}

// 开局：选来历，取新建的化身（kind 为 person）。
async function bootAvatar(root) {
  const g = await init(express.Router(), { saveRoot: root });
  const before = new Set(Object.keys(g.state.created ?? {}));
  const r = await g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } });
  assert.equal(r.ok, true, `前提：开局选来历应成功：${JSON.stringify(r)}`);
  const added = Object.keys(g.state.created ?? {}).filter((id) => !before.has(id) && g.state.created[id].kind === 'person');
  assert.equal(added.length, 1, '前提：开局应新建恰一个化身');
  return { g, avatar: added[0] };
}

const headerOf = (g, id) => g.engine.registry.tables.get(g.state.created[id].kind).dimensions;
const propsOf = (g, id) => g.state.created[id].props ?? g.state.created[id];

// 锁定维度：合并主文件与分片的 created 写者表，取 *.props.<维度> 且 rewrite 为 null 的维度名。
function lockedDims() {
  const files = ['world/ontology/state-owners.json', ...readdirSync(join(ROOT, 'world/ontology/state-owners.d'))
    .filter((f) => f.endsWith('.json')).map((f) => `world/ontology/state-owners.d/${f}`)];
  const dims = new Set();
  for (const rel of files) {
    const writers = JSON.parse(readFileSync(join(ROOT, rel), 'utf8'))?.stateKeys?.created?.writers ?? {};
    for (const [pat, spec] of Object.entries(writers)) {
      const m = /^\*\.props\.([^*.]+)$/.exec(pat);
      if (m && spec && spec.rewrite === null) dims.add(m[1]);
    }
  }
  return [...dims];
}

// 另一个合法取值：布尔取反；数值取 ±1 且落在表头 domain 数值界内；词表枚举取词表条目里不同于现值的一项（词表取自 docData.vocabDoc.families）。取不到即 undefined（前提失败）。
// ref 取同种表（dimensionDocs 按 kind）的另一行；词表取 vocabDoc.families[vocab] 的另一条目。
function altValueOf(cur, d, dd) {
  if (typeof cur === 'boolean') return !cur;
  if (typeof cur === 'number') {
    const dom = Array.isArray(d.domain) ? d.domain : [];
    const [lo, hi] = dom;
    const ok = (v) => Number.isFinite(v) && v !== cur && (typeof lo !== 'number' || v >= lo) && (typeof hi !== 'number' || v <= hi);
    return [cur + 1, cur - 1].find(ok);
  }
  if (typeof d.vocab === 'string') return Object.keys(dd.vocabDoc.families[d.vocab]?.entries ?? {}).find((k) => k !== cur);
  if (d.type === 'ref' && typeof d.kind === 'string') {
    const t = dd.dimensionDocs.find((x) => x.kind === d.kind);
    return Object.keys(t?.rows ?? {}).find((k) => k !== cur);
  }
  return undefined;
}

// 派生维度的合法取值（按表头类型）：布尔取 true；枚举/词表取 domain 首项；数值取 domain 下界，无则上界，再无则 0。
function inDomainValue(d) {
  if (d.type === 'boolean') return true;
  if (Array.isArray(d.domain) && d.domain.length > 0 && !NUMERIC.has(d.type)) return d.domain[0];
  const [lo, hi] = Array.isArray(d.domain) ? d.domain : [];
  if (typeof lo === 'number') return lo;
  if (typeof hi === 'number') return hi;
  return 0;
}

const isDerivedLocked = (d) => Boolean(d.derived) && d.allowExplicit !== true;

test('1a. 锁定维度（state-owners 写者表 rewrite:null）：化身已有值时，经 kernelApi writePath 直写被拒，值不变', async () => {
  await withRoot('slim1a-guard-direct-', async (root) => {
    const { g, avatar } = await bootAvatar(root);
    const locked = lockedDims();
    assert.ok(locked.length > 0, '前提：state-owners 写者表（主文件或分片）应登出至少一个 created.*.props.<维度> 且 rewrite 为 null 的锁定维度');
    const header = headerOf(g, avatar);
    const props = propsOf(g, avatar);
    const held = locked.filter((k) => Object.hasOwn(props, k));
    assert.ok(held.length > 0, `前提：化身上应至少有一个锁定维度已有值（锁定集 ${locked.join(',')}）`);
    for (const dim of held) {
      const cur = props[dim];
      const alt = altValueOf(cur, header[dim] ?? {}, g.engine.docData);
      assert.notEqual(alt, undefined, `前提：${dim} 应能取到一个与现值不同的合法值`);
      const r = runTransaction(g.engine, g.state, (tx) => writePath(g.state, g.engine.P.created_props(avatar, dim), alt, tx));
      assert.equal(r.ok, false, `writePath 直写已有值的锁定维度 ${dim}=${JSON.stringify(alt)} 应被拒：${JSON.stringify(r).slice(0, 300)}`);
      assert.deepEqual(propsOf(g, avatar)[dim], cur, `被拒的直写不应改动 ${dim}`);
    }
  });
});

test('1b. 同一锁定维度经 world.submitProposal 的 fact.set 改写，也被拒，值不变', async () => {
  await withRoot('slim1a-guard-proposal-', async (root) => {
    const { g, avatar } = await bootAvatar(root);
    const locked = lockedDims();
    assert.ok(locked.length > 0, '前提：state-owners 写者表应登出锁定维度');
    const header = headerOf(g, avatar);
    const props = propsOf(g, avatar);
    const held = locked.filter((k) => Object.hasOwn(props, k));
    assert.ok(held.length > 0, '前提：化身上应至少有一个锁定维度已有值');
    for (const dim of held) {
      const cur = props[dim];
      const alt = altValueOf(cur, header[dim] ?? {}, g.engine.docData);
      assert.notEqual(alt, undefined, `前提：${dim} 应能取到一个与现值不同的合法值`);
      const r = await g.submitProposal({ effects: [{ op: 'fact.set', entity: avatar, field: dim, value: alt }] });
      assert.equal(r.ok, false, `fact.set 改锁定维度 ${dim} 应被拒：${JSON.stringify(r).slice(0, 300)}`);
      assert.deepEqual(propsOf(g, avatar)[dim], cur, `被拒的提案不应改动 ${dim}`);
    }
  });
});

test('1c. 锁定维度的新建实体首写放行：同一事务内 createEntity 后 writePath 首写该维度成功，读回值相等', async () => {
  await withRoot('slim1a-guard-first-', async (root) => {
    const { g, avatar } = await bootAvatar(root);
    const locked = lockedDims();
    const props = propsOf(g, avatar);
    const dim = locked.find((k) => Object.hasOwn(props, k));
    assert.ok(dim, '前提：化身上应有一个已设的锁定维度，用它的现值做新建实体的首写值');
    const kind = g.state.created[avatar].kind;
    const prefix = g.engine.registry.kindIds.get(kind)?.idPrefix?.[0];
    assert.equal(typeof prefix, 'string', `前提：kind ${kind} 应有 idPrefix`);
    const id = `${prefix}slim1a-fresh`;
    const value = props[dim];
    const r = runTransaction(g.engine, g.state, (tx) => {
      createEntity(g.state, id, kind, {}, tx);
      writePath(g.state, g.engine.P.created_props(id, dim), value, tx);
    });
    assert.equal(r.ok, true, `新建实体首写锁定维度 ${dim} 应成功：${JSON.stringify(r).slice(0, 300)}`);
    assert.deepEqual(propsOf(g, id)[dim], value, '首写后读回值应相等');
  });
});

test('1d. 表头带 derived 且无 allowExplicit 的派生维度一律拒写（writePath 直写码 E-DIM-DERIVED-WRITTEN，fact.set 亦拒）', async () => {
  await withRoot('slim1a-guard-derived-', async (root) => {
    const { g, avatar } = await bootAvatar(root);
    const header = headerOf(g, avatar);
    const derived = Object.keys(header).filter((k) => isDerivedLocked(header[k]));
    assert.ok(derived.length > 0, '前提：人种表头应有带 derived 且无 allowExplicit 的派生维度');
    for (const dim of derived) {
      const before = structuredClone(propsOf(g, avatar));
      const v = inDomainValue(header[dim]);
      const r1 = runTransaction(g.engine, g.state, (tx) => writePath(g.state, g.engine.P.created_props(avatar, dim), v, tx));
      assert.equal(r1.ok, false, `writePath 直写派生维度 ${dim} 应被拒：${JSON.stringify(r1).slice(0, 300)}`);
      // 码只在能按表头造出合法值的类型上断言（数值、布尔）；其它类型的派生维度，值的类型不合也会被拒，那时码不能证明派生规则。
      if (NUMERIC.has(header[dim].type) || header[dim].type === 'boolean') assert.equal(r1.code, 'E-DIM-DERIVED-WRITTEN', `${dim} 直写的错误码`);
      const r2 = await g.submitProposal({ effects: [{ op: 'fact.set', entity: avatar, field: dim, value: v }] });
      assert.equal(r2.ok, false, `fact.set 派生维度 ${dim} 应被拒：${JSON.stringify(r2).slice(0, 300)}`);
      // fact.set 只收数值 value/delta：数值派生维度到内核派生拒写（E-DIM-DERIVED-WRITTEN）；其它类型在原语形状处即被拒，码不证明派生规则，不断言。
      if (NUMERIC.has(header[dim].type)) assert.equal(r2.code, 'E-DIM-DERIVED-WRITTEN', `${dim} 提案的错误码`);
      assert.deepEqual(propsOf(g, avatar), before, `派生维度 ${dim} 被拒后化身props 不应变`);
    }
  });
});
