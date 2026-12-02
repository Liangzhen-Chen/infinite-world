// S2-N1 修改轮三单测：户主终止时户主边按候补顺序移交（卷十八 R18-1.8、R18-2.8 最小版；李白 11-28 22:12 裁 Q9 甲）。
// 写码方自补，不作验收依据。前提全由真实开局（mountKernel → act_choose_origin 物化居民）与真实提案（destroy 原语）产生，不 mock；期望从测试读到的世界数据副本推算。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testTempRoot } from '../accept/temp-root.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { mergeOwners, shardDirOf } from '../../server-plugin/rules/load/registry-shards.mjs';
import { readPath } from '../../server-plugin/kernel/storage.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { holdersOf, holdingsOf } from '../../server-plugin/rules/social/holdings.mjs';
import { simUnitOf } from '../../server-plugin/rules/sim/sim-tiers.mjs';
import { sitesOf } from '../../server-plugin/rules/gen/materialize.mjs';
import { householdOrder } from '../../server-plugin/rules/gen/residents.mjs';

const W = new URL('../../world/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, W), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));

/** state-owners = 主文件与分片的合并（只调生产入口 shardDirOf、mergeOwners）。 */
function owners() {
  const main = 'world/ontology/state-owners.json';
  const dir = new URL(`../../${shardDirOf(main)}/`, import.meta.url);
  const names = existsSync(dir) ? readdirSync(dir).sort() : [];
  const shards = names.map((n) => ({ file: `${shardDirOf(main)}/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return clone(mergeOwners({ file: main, doc: json('ontology/state-owners.json') }, shards).doc);
}
function rawWorld() {
  const dims = new URL('ontology/dimensions/', W);
  const acts = new URL('actions/', W);
  const registryRows = json('rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dims).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dims), 'utf8'))),
    namedStructsDoc: json('ontology/named-structs.json'),
    owners: owners(),
    registryRows,
    tableDocs: Object.fromEntries(registryRows.map((r) => [r.code, json(`rules/${r.file}`)])),
    digestExclude: json('rules/tables/digest-exclude.json').paths,
    primitivesDoc: json('ontology/primitives.json'),
    vocabDoc: json('ontology/dimensions/_vocab.json'),
    unitsDoc: json('ontology/dimensions/_units.json'),
    distributionsDoc: json('ontology/dimensions/_distributions.json'),
    effectsDoc: json('ontology/dimensions/_effects.json'),
    actionDocs: readdirSync(acts).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(new URL(f, acts), 'utf8'))),
  };
}
// 区域足迹烘焙产物（S2-G4a：mountKernel 的 caps.bakes 必填，同 index.mjs#capsOf 读 world/bake/grid-w0.json）。
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('../../world/bake/grid-w0.json', import.meta.url), 'utf8')) });
const caps = (tag) => ({ digestCap: createDigestCap(), saveRoot: pathToFileURL(join(testTempRoot(tag), '/')), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([]), bakes: BAKES });

const rule = (raw, code, key) => raw.tableDocs[code].rows.find((r) => r.key === key).value;
const holderOf = (g, house, kind) => holdersOf(g.engine, g.state, house, kind).map((e) => e.holder);
const destroy = (g, id) => g.submitProposal({ effects: [{ op: 'destroy', entity: id }] });

test('户主终止：户主边转给 householdOrder 首位在世成员（其成员边同笔让出）；再无成员时家户按清算式终止（卷十八 R18-2.8 :711）', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('n1-succession'));
  assert.equal(g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 } }).ok, true);
  const [avatar] = controlledEntities(g.engine, g.state);
  assert.ok(sitesOf(g.engine, g.state, simUnitOf(g.engine, g.state, avatar)).length > 0);
  const head = rule(raw, 'gen', 'householdHeadKind');
  const member = rule(raw, 'gen', 'householdMemberKind');
  // 本局已物化、成员不止户主一人的家户（数据推出，不点名 id）。
  const houses = [...new Set(Object.values(raw.dimensionDocs.find((d) => d.kind === 'person').rows).map((r) => r.household).filter((h) => typeof h === 'string'))].sort();
  const house = houses.find((h) => holderOf(g, h, head).length === 1 && holderOf(g, h, member).length >= 1);
  assert.ok(house, '前提：化身所在单元应有一户多人家户');
  const [oldHead] = holderOf(g, house, head);
  const members = holderOf(g, house, member);
  const [heir] = householdOrder(g.engine, g.state, members);

  const r = destroy(g, oldHead);
  assert.equal(r.ok, true, `户主终止应成功：${r.code}`);
  assert.deepEqual(holderOf(g, house, head), [heir], '户主边转给 householdOrder 首位');
  assert.equal(holdingsOf(g.engine, g.state, heir, member).length, 0, '承接者原有的成员边同笔让出');
  assert.deepEqual(holderOf(g, house, member).sort(), members.filter((m) => m !== heir).sort(), '其余成员边不动');

  // 依次终止到只剩户主一人，再终止户主：没有候补，户主边关闭，家户经 destroy 原语终止（卷十八:711『无合格成员则家户终止（清算式）』，
  // ALIVE-1B 主会话13 11-29 更正；原 N1 期望「家户行保留」与卷文相反），原因代号取 rules.polity.rolesVerbs.dissolve（卷八 :557）。
  for (;;) {
    const [h] = holderOf(g, house, head);
    const rest = holderOf(g, house, member);
    assert.equal(destroy(g, h).ok, true);
    if (rest.length === 0) break;
    assert.deepEqual(holderOf(g, house, head), [householdOrder(g.engine, g.state, rest)[0]]);
  }
  assert.deepEqual(holderOf(g, house, head), [], '无在世成员：户主边关闭');
  assert.deepEqual(holderOf(g, house, member), []);
  const mark = readPath(g.state, g.engine.P.terminated(house));
  assert.notEqual(mark, undefined, '无合格成员：家户终止');
  assert.equal(Object(mark).cause, rule(raw, 'polity', 'rolesVerbs').dissolve, '终止原因取 rules.polity.rolesVerbs.dissolve');
});
