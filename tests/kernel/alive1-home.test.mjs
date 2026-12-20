// ALIVE-1 步3：步行、同处可取、当面移交、开局口粮与器具。真实引擎、真实入口，不 mock；期望值按数据与规则手算。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { lotSpot, openAccount, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { bootRaw } from '../support/raw-boot.mjs';
import { zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { moveSpeedOf } from '../../server-plugin/rules/body/load.mjs';
import { supplyOf } from '../../server-plugin/rules/body/edible.mjs';
import { holdersOf } from '../../server-plugin/rules/social/holdings.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { accountsOf } from '../support/ledger-num.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const WELL = 'bld_well_bs';
const OATS = 'res_oats';
const rowsOfOrg = (g) => g.engine.registry.tables.get('org').rows;
const POT = 'res_cooking_pot';

async function boot(tag) {
  const root = testTempRoot(tag);
  ROOTS.push(root);
  const g = await init(express.Router(), { saveRoot: root });
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  return { g, root, who: g.menu(null).self.subject };
}
const people = (g) => g.engine.registry.tables.get('person').rows;
const zoneOf = (g, id) => zoneAt(g.engine, g.state, g.state.created[id].props.pos);
const heldBy = (g, holder, resource) => accountsOf(g.engine, g.state, holder).filter((a) => a.resource === resource && a.balance > 0);
const snap = (g) => JSON.stringify({ s: g.state, c: clockMinute(g.engine, g.state) });
const propose = (g, effect) => g.submitProposal({ effects: [effect] });
const move = (g, subject, to) => assert.equal(propose(g, { op: 'move', subject, to }).ok, true);
const refused = (g, effect, code = 'E-ACT-PRECONDITION') => { const s = snap(g); const r = propose(g, effect); assert.deepEqual([r.ok, r.code], [false, code]); assert.equal(snap(g), s, '拒绝时状态与时钟不变'); };
/** 白石镇一户：户、成员、住处。 */
function townHouse(g) {
  const rows = people(g);
  const town = governorOf(g.engine, g.state, WELL).org;
  const id = Object.keys(rows).sort().find((x) => rows[x].household && rows[x].homePlace && g.state.created[x]?.props?.pos && governorOf(g.engine, g.state, rows[x].homePlace)?.org === town);
  const house = rows[id].household;
  const members = Object.keys(rows).filter((x) => rows[x].household === house && g.state.created[x]?.props?.pos).sort();
  return { house, members, home: rows[id].homePlace };
}

test('1. 步行：到期前还在原地，到了才换位置；耗时 = ⌈距离 ÷ 步速⌉（至少 1 分钟）；玩家与居民同一条', async () => {
  const { g, who } = await boot('home-walk-');
  const { members: [npc] } = townHouse(g);
  const expected = (id) => {
    const p = g.state.created[id].props.pos;
    const d = Math.min(...g.engine.bake.footprints.cellsOf(WELL).filter((c) => c.w === p.w).map((c) => Math.hypot(c.x - p.x, c.y - p.y)));
    const cellM = g.engine.docData.tableDocs.grid.rows.find((r) => r.key === 'cellM').value;
    return Math.max(1, Math.ceil((d * cellM) / moveSpeedOf(g.engine, g.state, id, 'gait_walk').value));
  };
  const want = expected(npc);
  const from = zoneOf(g, npc);
  const t = clockMinute(g.engine, g.state);
  const r = startActivity(g.engine, g.state, { effects: [{ op: 'walk', actor: npc, place: WELL }] }, npc);
  assert.deepEqual([r.ok, r.minutes], [true, want]);
  if (want > 1) assert.equal(g.advance(want - 1).ok, true);
  assert.equal(zoneOf(g, npc), from, '还在路上，位置没变');
  assert.equal(g.advance(1).ok, true);
  assert.equal(zoneOf(g, npc), WELL);
  assert.equal(clockMinute(g.engine, g.state), t + want);
  const walk = g.menu(null).affordances.find((x) => x.act === 'act_walk');
  const mine = expected(who);
  const w = g.act({ act: 'act_walk', slots: { place: walk.slots.place.indexOf(WELL) } });
  assert.deepEqual([w.ok, w.advancedMinutes], [true, mine]);
  assert.equal(zoneOf(g, who), WELL);
});

test('2. 走不到就拒：已在那里、别的聚落、不是地点；没有落脚处的含水层不列进目的地', async () => {
  const { g, who } = await boot('home-nowalk-');
  refused(g, { op: 'walk', actor: who, place: zoneOf(g, who) });
  // 路网走不到的地点（李白 12-03 批 T1）：从数据挑一处别的聚落里自己有可站格的地点（路通时走得过去），另开一局把通到它聚落驻地的路从路网里拿掉，必拒。不写地点代号。
  const orgs = rowsOfOrg(g);
  const townOrg = (game, place) => governorOf(game.engine, game.state, place)?.org;
  const cutOff = g.engine.bake.placeTree.byLevel.find((id) => g.engine.bake.footprints.cellsOf(id).length > 0 && townOrg(g, id) !== undefined && townOrg(g, id) !== townOrg(g, zoneOf(g, who)));
  assert.ok(cutOff, '前提：别的聚落有可站的地点');
  assert.ok(walkMinutes(g.engine, g.state, who, cutOff) > 0, '前提：路通时走得到');
  const seat = orgs[townOrg(g, cutOff)].seat;
  const root = testTempRoot('home-noroad-');
  ROOTS.push(root);
  const cut = bootRaw((world) => { world.tableDocs.routes = world.tableDocs.routes.filter((r) => r.from !== seat && r.to !== seat); }, root);
  const origin = cut.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(origin.slots.lodge.some((_, i) => cut.act({ act: origin.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok));
  refused(cut, { op: 'walk', actor: cut.menu(null).self.subject, place: cutOff });
  refused(g, { op: 'walk', actor: who, place: 'npc_bs_townhead' }, 'E-DIM-REF-MISSING');
  const places = g.menu(null).affordances.find((x) => x.act === 'act_walk').slots.place;
  assert.ok(places.includes(WELL));
  for (const id of ['loc_water_aquifer_bs', 'bld_well_sangban', zoneOf(g, who)]) assert.equal(places.includes(id), false, id);
});

test('3. 同处可取：放在住处的家户的东西，在场的人能吃能拿（拿起归自己）；离开就够不着；别人随身带的始终拿不到', async () => {
  const { g } = await boot('home-reach-');
  const { house, members: [a, b], home } = townHouse(g);
  assert.equal(zoneOf(g, a), home);
  const oats = heldBy(g, house, OATS)[0];
  const eat = (id) => ({ op: 'ingest', actor: id, account: oats.account, qty: 1 });
  assert.equal(propose(g, eat(a)).ok, true, '家户名下、放在住处的主食');
  assert.equal(heldBy(g, house, OATS)[0].balance, oats.balance - 1);
  // 一个人拿在手里的主食，同处的另一个人既吃不到也拿不走。
  assert.equal(propose(g, { op: 'stow', actor: b, account: oats.account, qty: 2, direction: 'stowdir_pick' }).ok, true);
  const inHand = heldBy(g, b, OATS)[0];
  assert.equal(lotSpot(g.engine, g.state, inHand.account), null);
  assert.equal(zoneOf(g, a), zoneOf(g, b), '前提：两人同处');
  refused(g, { op: 'ingest', actor: a, account: inHand.account, qty: 1 });
  refused(g, { op: 'stow', actor: a, account: inHand.account, qty: 1, direction: 'stowdir_pick' });
  const pot = heldBy(g, house, POT)[0];
  const pick = (id) => ({ op: 'stow', actor: id, account: pot.account, qty: 1, direction: 'stowdir_pick' });
  move(g, a, WELL);
  refused(g, eat(a));
  refused(g, pick(a));
  move(g, a, home);
  assert.equal(propose(g, pick(a)).ok, true);
  const mine = heldBy(g, a, POT)[0];
  assert.equal(lotSpot(g.engine, g.state, mine.account), null, '拿在身上，没有落点');
  assert.equal(mine.key, pot.key, '同一件实例');
  assert.deepEqual(holdersOf(g.engine, g.state, pot.key.slice('lot_i_'.length)).map((e) => [e.holder, e.kind]), [[a, 'hk_carrying']]);
  assert.equal(zoneOf(g, b), home, '前提：另一人也在场');
  refused(g, { op: 'stow', actor: b, account: mine.account, qty: 1, direction: 'stowdir_pick' });
  assert.equal(propose(g, { op: 'stow', actor: a, account: mine.account, qty: 1, direction: 'stowdir_put' }).ok, true, '放回住处');
  assert.equal(propose(g, { op: 'stow', actor: b, account: mine.account, qty: 1, direction: 'stowdir_pick' }).ok, true, '放下后另一人拿得起');
  assert.equal(propose(g, { op: 'stow', actor: b, account: heldBy(g, b, POT)[0].account, qty: 1, direction: 'stowdir_put' }).ok, true);
  assert.equal(propose(g, { op: 'stow', actor: a, account: heldBy(g, b, POT)[0].account, qty: 1, direction: 'stowdir_pick' }).ok, true, '转一圈又回到第一个人手里');
  assert.equal(heldBy(g, a, POT).length, 1);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('4. 移交实物要当面：不在一处、对方没有位置都拒，状态不变；走到一处就交得成。铜钱是实物，不豁免', async () => {
  const { g, who } = await boot('home-hand-');
  const { members: [npc] } = townHouse(g);
  const coin = heldBy(g, who, 'res_coin_civic')[0];
  const open = (holder) => { let to = ''; assert.equal(runTransaction(g.engine, g.state, (tx) => { to = openAccount(g.engine, g.state, holder, { kind: coin.resource }, coin.purpose, tx); }).ok, true); return to; };
  const give = (to) => ({ op: 'transfer', from: coin.account, to, qty: 1 });
  const theirs = open(npc);
  move(g, who, WELL);
  assert.notEqual(zoneOf(g, npc), zoneOf(g, who));
  refused(g, give(theirs));
  const far = Object.keys(people(g)).find((id) => people(g)[id].homePlace && g.state.created[id] === undefined);
  assert.ok(far, '前提：有还没落地、没有位置的人');
  refused(g, give(open(far)));
  move(g, npc, WELL);
  // 收口二唯一入账点（李白 12-11 批改准）：交到手的铜钱并进收方随身的那一批，不落进点名的那个空户。
  const carriedCoin = () => heldBy(g, npc, coin.resource).filter((a) => a.purpose === coin.purpose && lotSpot(g.engine, g.state, a.account) === null);
  const before = carriedCoin().reduce((n, a) => n + a.balance, 0);
  assert.equal(propose(g, give(theirs)).ok, true);
  assert.equal(carriedCoin().reduce((n, a) => n + a.balance, 0), before + 1, '收方这种钱的随身合计精确多 1');
  assert.equal(carriedCoin().length, 1, '收方这种钱有余额的随身账户恰一户（合堆不裂户）');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5. 开局口粮：每户件数 = ⌈天数（农庄 185、其余 30）× Σ 成员（基准日需 ÷ 每件供给）⌉，放在住处；1 锅 2 罐；化身同发主食、不重复发器具；第 0 日之后不能再发', async () => {
  const { g, who } = await boot('home-food-');
  const perDay = (id) => g.views.metabolismOf(id).food.base / supplyOf(g.engine, g.state, id, 'item_oats', Object(g.engine.registry.tables.get('item').rows).item_oats.massKg).get('bneed_satiety');
  const rows = people(g);
  const here = Object.keys(rows).filter((id) => rows[id].homePlace && g.state.created[id]?.props?.pos);
  const homes = new Map();
  for (const id of here) { const k = rows[id].household ?? id; homes.set(k, [...(homes.get(k) ?? []), id]); }
  // 天数按住处所归聚落组织的种类手推（亮圳 12-09 #76 越冬余粮拍板，农庄 185 天，集镇与其余 30 天）。
  const daysAt = (place) => (rowsOfOrg(g)[governorOf(g.engine, g.state, place)?.org]?.orgKind === 'orgkind_village' ? 185 : 30);
  assert.ok([...homes.values()].some((m) => daysAt(rows[m[0]].homePlace) === 185) && [...homes.values()].some((m) => daysAt(rows[m[0]].homePlace) === 30), '前提：两种住处都有');
  for (const [holder, members] of homes) {
    const oats = heldBy(g, holder, OATS);
    const exact = daysAt(rows[members[0]].homePlace) * members.reduce((s, id) => s + perDay(id), 0);
    assert.ok(Math.abs(exact - Math.round(exact)) > 1e-5, `${holder}：前提，不在整数边上`);
    assert.deepEqual(oats.map((a) => a.balance), [Math.ceil(exact)], holder);
    for (const [res, n] of [[POT, 1], ['res_clay_pot', 2]]) assert.equal(heldBy(g, holder, res).length, n, `${holder} ${res}`);
    for (const a of [...oats, ...heldBy(g, holder, POT), ...heldBy(g, holder, 'res_clay_pot')]) assert.equal(zoneAt(g.engine, g.state, lotSpot(g.engine, g.state, a.account)), rows[members[0]].homePlace);
  }
  assert.deepEqual(heldBy(g, who, OATS).map((a) => a.balance), [Math.ceil(30 * perDay(who))]);
  assert.equal(heldBy(g, who, POT).length, 1);
  assert.equal(heldBy(g, who, 'res_clay_pot').length, 2);
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  assert.equal(g.advance(1440).ok, true);
  const s = snap(g);
  assert.equal(propose(g, { op: 'provision', holder: who }).ok, false, '第 0 日之后开局来源关闭');
  assert.equal(snap(g), s);
});

test('6. 家户全员死亡：公库里随身与放在住处的货都转到残骸名下，落点不变，不卡推进，守恒零违例（审查 §6.1 回归）', async () => {
  const { g } = await boot('home-end-');
  const { house, members } = townHouse(g);
  assert.equal(runTransaction(g.engine, g.state, (tx) => {
    const account = openAccount(g.engine, g.state, house, { kind: 'res_bag' }, 'purpose_general', tx);
    post(g.engine, g.state, { legs: [{ source: 'src_genesis', resource: 'res_bag', qty: 2 }, { account, delta: 2 }], reason: 'verb_grant' }, tx);
  }).ok, true);
  const before = accountsOf(g.engine, g.state, house).filter((a) => a.balance > 0).map((a) => [a.resource, a.key, a.balance, JSON.stringify(lotSpot(g.engine, g.state, a.account))]);
  assert.ok(before.some((x) => x[3] === 'null') && before.some((x) => x[3] !== 'null'), '前提：有带落点的，也有不带的');
  for (const m of members) assert.equal(propose(g, { op: 'destroy', entity: m }).ok, true);
  assert.ok(g.state.terminated[house], '家户随最后一人解散');
  const wreck = g.logBook.entries.find((e) => e.verb === 'verb_entity_terminated' && e.payload.id === house).payload.successorId;
  assert.deepEqual(accountsOf(g.engine, g.state, wreck).filter((a) => a.balance > 0).map((a) => [a.resource, a.key, a.balance, JSON.stringify(lotSpot(g.engine, g.state, a.account))]), before);
  assert.deepEqual(accountsOf(g.engine, g.state, house).filter((a) => a.balance > 0), []);
  assert.equal(g.advance(1440).ok, true, '时间照常推进');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('7. 步行、拿起、吃过之后存读档，复演逐字节一致', async () => {
  const { g, root, who } = await boot('home-save-');
  const m = g.menu(null).affordances;
  assert.equal(g.act({ act: 'act_stow_pick', slots: { goods: m.find((x) => x.act === 'act_stow_pick').slots.goods.indexOf(OATS) }, numbers: { qty: 2 } }).ok, true);
  assert.equal(g.act({ act: 'act_walk', slots: { place: m.find((x) => x.act === 'act_walk').slots.place.indexOf(WELL) } }).ok, true);
  const carried = heldBy(g, who, OATS).find((a) => lotSpot(g.engine, g.state, a.account) === null);
  assert.equal(carried.balance, 2, '前提：随身带着两件，其余留在住处');
  assert.equal(propose(g, { op: 'ingest', actor: who, account: carried.account, qty: 1 }).ok, true);
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: root })).saveDigest, saved.saveDigest);
});
