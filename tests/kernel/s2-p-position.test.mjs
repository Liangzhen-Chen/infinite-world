// S2-P 单测：位置写者（placeSubject、move）、建筑足迹（外包盒与卷十九规则 7 旋转）、zoneAt、landCell 未建数据门、初次朝向两路、落脚处候选、菜单 here、
// 加载器叠 generated 节（卷二 :169）。写码方自补，不作验收依据。期望值按卷文公式在测试里手算，或先造数据前提再断言；不抄仓库基线计数。
// 世界数据经测试副本改动，不改 world/；存档根目录用 tests/accept/temp-root.mjs#testTempRoot。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testTempRoot } from '../accept/temp-root.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { buildRegistry } from '../../server-plugin/rules/load/registry.mjs';
import { mergeOwners } from '../../server-plugin/rules/load/registry-shards.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';
import { zoneAt, landCell } from '../../server-plugin/rules/place/zone.mjs';
import { isRegionFootprint } from '../../server-plugin/rules/place/footprint-kind.mjs';
import { surfaceAt, groundStoreyAt } from '../../server-plugin/rules/place/heightfield.mjs';
import { placeSubject } from '../../server-plugin/rules/travel/position.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
// 区域足迹烘焙产物（S2-G4a：mountKernel 的 caps.bakes 必填，同 index.mjs#capsOf 读 world/bake/grid-w0.json）。
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('../../world/bake/grid-w0.json', import.meta.url), 'utf8')) });

const W = new URL('../../world/', import.meta.url);
const json = (rel) => JSON.parse(readFileSync(new URL(rel, W), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
const ruleOf = (raw, code, key) => raw.tableDocs[code].rows.find((r) => r.key === key).value;

function owners() {
  const dir = new URL('ontology/state-owners.d/', W);
  const names = existsSync(dir) ? readdirSync(dir).sort() : [];
  const shards = names.map((n) => ({ file: `world/ontology/state-owners.d/${n}`, doc: JSON.parse(readFileSync(new URL(n, dir), 'utf8')) }));
  return mergeOwners({ file: 'world/ontology/state-owners.json', doc: json('ontology/state-owners.json') }, shards).doc;
}
function rawWorld() {
  const dims = new URL('ontology/dimensions/', W);
  const acts = new URL('actions/', W);
  const registryRows = json('rules/registry.json').rows;
  return {
    dimensionDocs: readdirSync(dims).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort().map((f) => JSON.parse(readFileSync(new URL(f, dims), 'utf8'))),
    namedStructsDoc: json('ontology/named-structs.json'),
    owners: clone(owners()),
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
const caps = (tag, extra = {}) => ({ digestCap: createDigestCap(), saveRoot: pathToFileURL(join(testTempRoot(tag), '/')), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([]), bakes: BAKES, ...extra });
const code = (c) => (e) => e.code === c;
const placeDoc = (raw) => raw.dimensionDocs.find((d) => d.kind === 'place');
// 一行的有效值（生成节叠在实体行上，卷二 :169）。
const rowOf = (raw, id) => ({ ...placeDoc(raw).rows[id], ...(placeDoc(raw).generated[id] || {}) });
// 区域足迹（卷五 §4.1 规则 2 末项）：判据同区域划分，组件类代号取规则表句柄 rules.gen.roleFacility、roleZone、roleVolume，不看 id、不看排序。
const isRegion = (raw, id) => {
  const rows = placeDoc(raw).rows;
  const set = (x) => new Set(rows[x].classes || []);
  const roles = { facility: ruleOf(raw, 'gen', 'roleFacility'), zone: ruleOf(raw, 'gen', 'roleZone'), volume: ruleOf(raw, 'gen', 'roleVolume') };
  return isRegionFootprint(set(id), ancestors(raw, id).map(set), roles);
};
const isBuilding = (raw, id) => (placeDoc(raw).rows[id].classes || []).includes(ruleOf(raw, 'gen', 'roleFacility'));
const ancestors = (raw, id) => { const out = []; for (let p = placeDoc(raw).rows[id].parent; p; p = placeDoc(raw).rows[p].parent) out.push(p); return out; };
const choose = (g, lodge = 0) => {
  const r = g.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge } });
  assert.equal(r.ok, true, JSON.stringify(r));
  return controlledEntities(g.engine, g.state)[0];
};
const lodgeCandidates = (g) => g.menu(null).affordances.find((a) => a.act === 'act_choose_origin').slots.lodge;

// 卷十九 §4.5 规则 7 第 2 点手算：(x, y) = (u, −v)，顺时针转 floor(facing ÷ 2) 个四分之一圈（每次 (x, y) → (y, −x)），层号 ground + 1 + storeyBase + ℓ。
// ground = 锚点所在列地表层号 + groundOffsetStoreys（卷五:496；footprint.mjs:79、heightfield.mjs:393：anchor.z 不再作权威高度读），由调用方显式传入。
function expectCells(anchor, ground, facing, W0, D0, storeys, storeyBase) {
  const out = [];
  for (let u = 0; u < W0; u += 1) for (let v = 0; v < D0; v += 1) {
    let [x, y] = [u, -v];
    for (let k = 0; k < Math.floor(facing / 2) % 4; k += 1) [x, y] = [y, -x];
    for (let l = 0; l < storeys; l += 1) out.push(`${anchor.w},${anchor.x + x},${anchor.y + y},${ground + 1 + storeyBase + l}`);
  }
  return out.sort();
}
const keys = (cells) => cells.map((c) => `${c.w},${c.x},${c.y},${c.z}`).sort();

test('1 加载器叠 generated 节（卷二 :169）：生成值盖实体行同名值；未盖的字段仍取实体行；节里的 id 不在 rows 即 E-DIM-REF-MISSING；入参文档不改', () => {
  const doc = { kind: 'place', entity: { idPrefix: ['loc_'] }, rows: { loc_a: { parent: null, terrain: 't0', facing: 1 } }, generated: { loc_a: { facing: 3, storeys: 2 } } };
  const before = JSON.stringify(doc);
  const reg = buildRegistry([doc]);
  const row = Object(reg.tables.get('place').rows).loc_a;
  assert.equal(row.facing, 3);
  assert.equal(row.storeys, 2);
  assert.equal(row.terrain, 't0');
  assert.equal(JSON.stringify(doc), before);
  assert.throws(() => buildRegistry([{ ...clone(doc), generated: { loc_b: { facing: 0 } } }]), code('E-DIM-REF-MISSING'));
});

test('2 建筑足迹 = 外包盒按卷十九规则 7 旋转：世界数据里每栋建筑逐格等于手算；夹具改朝向（含奇数向下取偶）与层数照样相等', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('s2p-fp-'));
  const forms = raw.vocabDoc.families[placeDoc(raw).dimensions.form.vocab].entries;
  const buildings = Object.keys(placeDoc(raw).rows).filter((id) => isBuilding(raw, id));
  assert.ok(buildings.length > 0);
  for (const id of buildings) {
    const r = rowOf(raw, id);
    assert.deepEqual(keys(g.engine.bake.footprints.cellsOf(id)), expectCells(r.anchor, Number(groundStoreyAt(g.engine, r.anchor)) + r.groundOffsetStoreys, r.facing, r.planCells.widthCells, r.planCells.depthCells, r.storeys, forms[r.form].storeyBase), id);
  }
  // 夹具：把一栋挪到它原锚点所在区格的中心列、高出原锚点 1000 层（仍在父村区域足迹内、不与任何兄弟相交；所占区格不变，区域产物照用），
  // 朝向 3（奇数，取 2 即东）、2 层、宽 3 深 2。S2-G4a 前提失效改：原夹具挪到 (100000, 200000)，区域足迹建成后越出父行（卷五:462 规则 3、:496），加载即拒。
  const id = buildings[0];
  const fx = clone(raw);
  const gen = placeDoc(fx).generated[id];
  const per = ruleOf(raw, 'grid', 'regionCellM') / ruleOf(raw, 'grid', 'cellM');
  const a0 = rowOf(raw, id).anchor;
  const ax = Math.floor(a0.x / per) * per + per / 2;
  const ay = Math.floor(a0.y / per) * per + per / 2;
  const az = a0.z + 1000;
  Object.assign(gen, { anchor: { w: 0, x: ax, y: ay, z: az, coarse: false }, facing: 3, storeys: 2, planCells: { widthCells: 3, depthCells: 2 } });
  const g2 = mountKernel(fx, caps('s2p-fp2-'));
  const base = forms[rowOf(fx, id).form].storeyBase;
  // 手算：facing 3 → 转 1 次，(u, −v) → (−v, −u)。
  // S2-G4b1 修改轮二：落位层号派生 = 锚点所在列地表层号 + groundOffsetStoreys（卷五:496），anchor.z 不再读；夹具里抬高的 az 不影响落层，期望按派生式算。
  const ground = Number(groundStoreyAt(g2.engine, gen.anchor)) + gen.groundOffsetStoreys;
  assert.notEqual(ground, az);
  const want = [];
  for (const [dx, dy] of [[0, 0], [0, -1], [0, -2], [-1, 0], [-1, -1], [-1, -2]]) for (const l of [0, 1]) want.push(`0,${ax + dx},${ay + dy},${ground + 1 + base + l}`);
  assert.deepEqual(keys(g2.engine.bake.footprints.cellsOf(id)), want.sort());
});

test('3 zoneAt：建筑足迹内的格给该建筑；同一列建筑外的格给该区格归属的区域行（S2-G4a 区域足迹已建，前提失效改）；不是格、别的格空间给 null', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('s2p-zone-'));
  const id = Object.keys(placeDoc(raw).rows).find((x) => isBuilding(raw, x));
  const c = g.engine.bake.footprints.cellsOf(id)[0];
  assert.equal(zoneAt(g.engine, g.state, c), id);
  assert.equal(zoneAt(g.engine, g.state, { ...c, coarse: true }), id);
  const region = g.engine.bake.regions.ownerAt(c);
  assert.notEqual(region, null);
  assert.equal(zoneAt(g.engine, g.state, { ...c, z: c.z + 1000 }), region);
  assert.equal(zoneAt(g.engine, g.state, { ...c, w: c.w + 1 }), null);
  assert.equal(zoneAt(g.engine, g.state, null), null);
  assert.equal(zoneAt(g.engine, g.state, { w: 0, x: 0.5, y: 0, z: 0 }), null);
});

test('4 landCell：建筑落代表格（coarse 真、在足迹内、同键同格）；区域地点落区格代表格（S2-G4b1 高度场已建，前提失效改：zoneAt 等于该区域、层号为该区格地表层）；coarse 假走未建数据门 E-ACT-WRITER-NOT-READY', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('s2p-land-'));
  const id = Object.keys(placeDoc(raw).rows).find((x) => isBuilding(raw, x));
  const a = landCell(g.engine, g.state, { place: id, kind: 'person', seedKey: 'k1', coarse: true });
  assert.equal(a.coarse, true);
  assert.equal(zoneAt(g.engine, g.state, a), id);
  assert.deepEqual(landCell(g.engine, g.state, { place: id, kind: 'person', seedKey: 'k1', coarse: true }), a);
  const region = Object.keys(placeDoc(raw).rows).find((x) => isRegion(raw, x));
  const r = landCell(g.engine, g.state, { place: region, kind: 'person', seedKey: 'k1', coarse: true });
  assert.equal(r.coarse, true);
  assert.equal(zoneAt(g.engine, g.state, r), region);
  assert.equal(r.z, surfaceAt(g.engine, g.state, r).storey);
  assert.throws(() => landCell(g.engine, g.state, { place: region, kind: 'person', seedKey: 'k1', coarse: false }), code('E-ACT-WRITER-NOT-READY'));
  assert.throws(() => landCell(g.engine, g.state, { place: id, kind: 'person', seedKey: 'k1', coarse: false }), code('E-ACT-WRITER-NOT-READY'));
});

test('5 兄弟建筑重叠即加载拒 E-GRID-SIBLING-OVERLAP（夹具：只改数据，把同父两栋锚点放在同一格）', () => {
  const raw = rawWorld();
  const rows = placeDoc(raw).rows;
  const byParent = {};
  for (const id of Object.keys(rows).filter((x) => isBuilding(raw, x))) (byParent[rows[id].parent] ??= []).push(id);
  const [a, b] = Object.values(byParent).find((ids) => ids.length >= 2);
  const fx = clone(raw);
  placeDoc(fx).generated[b].anchor = clone(placeDoc(fx).generated[a].anchor);
  assert.throws(() => mountKernel(fx, caps('s2p-overlap-')), code('E-GRID-SIBLING-OVERLAP'));
});

test('6 落脚处候选从数据推出：开放地点子树内的建筑、去掉 accessClass 要许可的；夹具多开一个村，它的建筑就进候选', () => {
  const raw = rawWorld();
  const access = raw.vocabDoc.families[placeDoc(raw).dimensions.accessClass.vocab].entries;
  const forms = raw.vocabDoc.families[placeDoc(raw).dimensions.form.vocab].entries;
  const want = (w) => {
    const open = Object.keys(placeDoc(w).rows).filter((id) => placeDoc(w).rows[id].genOpen === true);
    // 形制有顶（roofed 真）才算落脚处（亮圳 11-30 12:06 批）：形制取行有效值 form 所指词表条目。
    return Object.keys(placeDoc(w).rows).filter((id) => isBuilding(w, id) && ancestors(w, id).some((p) => open.includes(p)) && forms[rowOf(w, id).form].roofed === true
      && !(rowOf(w, id).accessClass !== undefined && access[rowOf(w, id).accessClass].needsGrant === true)).sort();
  };
  const g = mountKernel(clone(raw), caps('s2p-lodge-'));
  assert.deepEqual([...lodgeCandidates(g)], want(raw));
  // 夹具：另一个有建筑的村设 genOpen。
  const fx = clone(raw);
  const open = Object.keys(placeDoc(fx).rows).filter((id) => placeDoc(fx).rows[id].genOpen === true);
  // 取开放后真能多出落脚处的那个（有有顶、不要许可的建筑）；只看数据推出的 want，不认 id。
  const opened = (p) => { const w = clone(fx); placeDoc(w).rows[p].genOpen = true; return w; };
  const other = [...new Set(Object.keys(placeDoc(fx).rows).filter((id) => isBuilding(fx, id)).map((id) => placeDoc(fx).rows[id].parent))]
    .find((p) => !open.includes(p) && !ancestors(fx, p).some((x) => open.includes(x)) && want(opened(p)).length > want(fx).length);
  placeDoc(fx).rows[other].genOpen = true;
  const g2 = mountKernel(fx, caps('s2p-lodge2-'));
  assert.deepEqual([...lodgeCandidates(g2)], want(fx));
  assert.ok(lodgeCandidates(g2).length > lodgeCandidates(g).length);
});

test('7 选来历落位：化身 pos 在所选落脚处、coarse 真；初次朝向取该建筑 facing；菜单 here = {place, chain}，chain 依次是祖先', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('s2p-spawn-'));
  const cands = lodgeCandidates(g);
  // 取法（S2-TP1 主会话授权改）：落脚处须与所选出生地（place 0）同属一个统治组织，取菜单列表里合这一条的最后一项（统治归属经 governorOf 推算）。
  const place0 = g.menu(null).affordances.find((a) => a.act === 'act_choose_origin').slots.place[0];
  const ruler = (id) => governorOf(g.engine, g.state, id)?.org;
  const k = cands.map((c, i) => [c, i]).filter(([c]) => ruler(c) !== undefined && ruler(c) === ruler(place0)).pop()[1];
  const av = choose(g, k);
  const props = g.state.created[av].props;
  assert.equal(props.pos.coarse, true);
  assert.equal(zoneAt(g.engine, g.state, props.pos), cands[k]);
  assert.equal(props.facing, rowOf(raw, cands[k]).facing);
  const here = g.menu(null).here;
  // S2-TP1（主会话授权）：here 在所属聚落有法阵时另带 circle（对错归 S2-TP1 单测与验收题）；本条只比 place、chain，且 here 的键只许 place、chain、circle。
  assert.deepEqual({ place: here.place, chain: here.chain }, { place: cands[k], chain: [cands[k], ...ancestors(raw, cands[k])] });
  assert.ok(Object.keys(here).every((key) => ['place', 'chain', 'circle'].includes(key)), `here 有未知键：${Object.keys(here)}`);
  assert.ok(here.chain.includes(props.birthplace));
  // 确定性：同一种子同一输入两次开局 pos 逐位相同。
  const g2 = mountKernel(clone(raw), caps('s2p-spawn2-'));
  assert.deepEqual(g2.state.created[choose(g2, k)].props.pos, props.pos);
});

test('8 初次朝向第二路：目标格不在任何建筑里即取 rules.travel.initialFacing（夹具改值随数据走）', () => {
  const raw = rawWorld();
  for (const want of [ruleOf(raw, 'travel', 'initialFacing'), 6]) {
    const fx = clone(raw);
    fx.tableDocs.travel.rows.find((r) => r.key === 'initialFacing').value = want;
    const g = mountKernel(fx, caps('s2p-face-'));
    const av = choose(g);
    const tpl = g.state.created[av].template;
    const made = g.submitProposal({ effects: [{ op: 'create', kind: 'person', template: tpl, facts: { birthplace: g.state.created[av].props.birthplace, species: g.state.created[av].props.species } }] });
    assert.equal(made.ok, true, JSON.stringify(made));
    const p = Object.keys(g.state.created).find((id) => id !== av && g.state.created[id].kind === 'person');
    const r = runTransaction(g.engine, g.state, (tx) => placeSubject(g.engine, g.state, p, { pos: { w: 0, x: 900000, y: 900000, z: 0 } }, null, null, tx));
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(g.state.created[p].props.facing, want);
    assert.deepEqual(g.state.created[p].props.pos, { w: 0, x: 900000, y: 900000, z: 0, coarse: true });
  }
});

test('9 move：换屋后 here 随之变；朝向 = 旧→新方位角折成的档（按 grid 常数手算）；给定 facing 即用它', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('s2p-move-'));
  const av = choose(g, 0);
  const from = g.state.created[av].props.pos;
  const to = lodgeCandidates(mountKernel(clone(raw), caps('s2p-move-c-')))[1];
  const r = g.submitProposal({ effects: [{ op: 'move', subject: av, to }] });
  assert.equal(r.ok, true, JSON.stringify(r));
  const pos = g.state.created[av].props.pos;
  assert.equal(g.menu(null).here.place, to);
  const n = ruleOf(raw, 'grid', 'facingDirections');
  const full = ruleOf(raw, 'grid', 'fullTurnDeg');
  const deg = ((Math.atan2(pos.x - from.x, pos.y - from.y) * 180) / Math.PI + full) % full;
  assert.equal(g.state.created[av].props.facing, Math.floor((deg + full / n / 2) / (full / n)) % n);
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: av, to, facing: 5 }] }).ok, true);
  assert.equal(g.state.created[av].props.facing, 5);
});

test('10 move 拒收（state 逐位不变）：缺 subject E-EFF-PARAM；to 不是地点 E-DIM-REF-MISSING；facing 越界 E-EFF-PARAM；已终止 E-TERM-RESIDUE（to 是区域已可落位，S2-G4b1 前提失效移出，正例见 s2-g4b1 单测）', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('s2p-reject-'));
  const av = choose(g, 0);
  const to = lodgeCandidates(mountKernel(clone(raw), caps('s2p-reject-c-')))[1];
  const n = ruleOf(raw, 'grid', 'facingDirections');
  const snap = () => canonical(g.state.created);
  /** @type {Array<[Record<string, unknown>, string]>} */
  const cases = [
    [{ op: 'move', to }, 'E-EFF-PARAM'],
    [{ op: 'move', subject: av, to: av }, 'E-DIM-REF-MISSING'],
    [{ op: 'move', subject: av, to, facing: n }, 'E-EFF-PARAM'],
  ];
  for (const [effect, want] of cases) {
    const before = snap();
    assert.equal(g.submitProposal({ effects: [effect] }).code, want, JSON.stringify(effect));
    assert.equal(snap(), before);
  }
  assert.equal(g.submitProposal({ effects: [{ op: 'destroy', entity: av }] }).ok, true);
  const before = snap();
  assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: av, to }] }).code, 'E-TERM-RESIDUE');
  assert.equal(snap(), before);
});

test('11 烘焙层可重建：verifyBake 开着照常开局（足迹两次构建摘要相等）', () => {
  assert.ok(mountKernel(rawWorld(), caps('s2p-verify-', { verifyBake: true })).engine.bake.footprints);
});

test('12 就近折档在半档两侧（卷十七 :304 floor((方位角 + 半档) ÷ 档宽)）：格向量的方位角到不了恰好半档，取紧贴 22.5° 两侧各一例，折向与手算一致', () => {
  const raw = rawWorld();
  const g = mountKernel(clone(raw), caps('s2p-half-'));
  const av = choose(g);
  const tpl = g.state.created[av].template;
  assert.equal(g.submitProposal({ effects: [{ op: 'create', kind: 'person', template: tpl, facts: { birthplace: g.state.created[av].props.birthplace, species: g.state.created[av].props.species } }] }).ok, true);
  const p = Object.keys(g.state.created).find((id) => id !== av && g.state.created[id].kind === 'person');
  const n = ruleOf(raw, 'grid', 'facingDirections');
  const full = ruleOf(raw, 'grid', 'fullTurnDeg');
  const o = { w: 0, x: 900000, y: 900000, z: 0 };
  // (41, 99) 方位角约 22.4987°（半档之下，折 0）；(29, 70) 约 22.5012°（半档之上，折 1）。
  for (const [dx, dy] of [[41, 99], [29, 70]]) {
    const deg = (Math.atan2(dx, dy) * 180) / Math.PI;
    const want = Math.floor((deg + full / n / 2) / (full / n)) % n;
    for (const pos of [o, { ...o, x: o.x + dx, y: o.y + dy }]) {
      const r = runTransaction(g.engine, g.state, (tx) => placeSubject(g.engine, g.state, p, { pos }, null, null, tx));
      assert.equal(r.ok, true, JSON.stringify(r));
    }
    assert.equal(g.state.created[p].props.facing, want, `${dx},${dy}`);
  }
});

test('13 fact.set 守卫（卷二 :815、:828 单项登记名单；S2-P 修改轮 Q8 乙）：名单里有专属改写写者的维度（pos、facing）fact.set 即 E-EFF-PARAM、state 逐位不变；普通维度照常；夹具删去 facing 那条单项登记，fact.set 写 facing 即照常', () => {
  const raw = rawWorld();
  const writers = raw.owners.stateKeys.created.writers;
  const generic = writers['*.props.*'];
  const dedicated = Object.keys(writers).filter((k) => k !== '*.props.*' && k.startsWith('*.props.') && Object(writers[k]).rewrite !== Object(generic).rewrite).map((k) => k.split('.').pop());
  assert.ok(dedicated.length > 0, '前提：名单里应有专属写者维度');
  const g = mountKernel(clone(raw), caps('s2p-guard-'));
  const av = choose(g);
  const snap = () => canonical(g.state.created);
  for (const field of dedicated) {
    const before = snap();
    assert.equal(g.submitProposal({ effects: [{ op: 'fact.set', entity: av, field, value: 5 }] }).code, 'E-EFF-PARAM', field);
    assert.equal(snap(), before, field);
  }
  // 普通维度（名单里没有单项登记的数值维度，取化身已有的一个）照常可写。
  // FIX-0B 前提变更：fact.set 只许写表头 modifiable:true 的维度，普通维度取化身已有的可改数值维度。
  const avHeader = g.engine.registry.tables.get(g.state.created[av].kind).dimensions;
  const plain = Object.keys(g.state.created[av].props).find((k) => !dedicated.includes(k) && typeof g.state.created[av].props[k] === 'number' && avHeader[k]?.modifiable === true);
  assert.ok(plain, '前提：化身应有一个普通数值维度');
  const r = g.submitProposal({ effects: [{ op: 'fact.set', entity: av, field: plain, value: g.state.created[av].props[plain] }] });
  assert.equal(r.ok, true, JSON.stringify(r));
  // 夹具：只删 facing 的单项登记（数据），同一提案即照常被接受——判据来自名单，不认维度名。
  const fx = clone(raw);
  const facingKey = Object.keys(fx.owners.stateKeys.created.writers).find((k) => k.endsWith('.facing'));
  delete fx.owners.stateKeys.created.writers[facingKey];
  // FIX-0B 前提变更：facing 表头 modifiable:false，fact.set 另会因不可改被拒；本条只验名单判据，夹具同时把 facing 表头标为可改（修正键须带 stacking、bounds，卷二 :111–:112）。
  const facingDef = fx.dimensionDocs.find((d) => d.kind === 'person').dimensions.facing;
  Object.assign(facingDef, { modifiable: true, stacking: 'none', bounds: facingDef.domain });
  const g2 = mountKernel(fx, caps('s2p-guard2-'));
  const av2 = choose(g2);
  const ok = g2.submitProposal({ effects: [{ op: 'fact.set', entity: av2, field: 'facing', value: 3 }] });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(g2.state.created[av2].props.facing, 3);
});
