// ALIVE-1 居民自己拿主意：真实开局、真实账本与原语，不 mock，不替居民下指令；前提只用账本正式入口造。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { ASPECT, keyedAspect, recall } from '../../server-plugin/rules/social/knowing.mjs';
import { perceivedAt8, stageMarks8 } from '../../server-plugin/rules/status/urge.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { openWorld, rowsOf, townOf, dead, severity, held, drain, loseStaple, lifeLog } from '../support/alive1-world.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const open = (tag) => { const root = testTempRoot(tag); ROOTS.push(root); return openWorld(root).then((w) => ({ ...w, root })); };
const WELL = 'bld_well_bs';
const AQUIFER = 'loc_water_aquifer_bs';

/** 本人为各条需要去某处的成败（主观知情库 knowing.<本人>.<地点>.tries，李白 12-07 线 6 迁入；没去过的需要按没试过算）。 */
const tries = (g, id, place) => new Proxy(Object(g.state.knowing?.[id]?.[place]?.tries?.v), { get: (o, k) => o[k] ?? { won: 0, lost: 0 } });

test('1. 两天里人人自己喝过、吃过、睡够过；没人死；守恒零违例；粮只吃自己家户的；不按整点扎堆', async () => {
  const { g, residents } = await open('mind-two-days-');
  assert.equal(g.advance(2880 - clockMinute(g.engine, g.state)).ok, true);
  const log = lifeLog(g);
  for (const id of residents) {
    const x = log.get(id);
    assert.ok(!dead(g, id) && x.drank > 0 && x.ate > 0 && x.slept > 0, `${id} ${JSON.stringify(x)}`);
  }
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
  const rows = rowsOf(g);
  const minds = new Set(residents);
  const minutes = new Map();
  let meals = 0;
  for (const e of g.logBook.entries) {
    if (e.verb === 'verb_consume' && minds.has(e.payload.subject)) minutes.set(e.payload.at % 1440, (minutes.get(e.payload.at % 1440) ?? 0) + 1);
    if (e.verb !== 'verb_ingest') continue;
    const leg = e.payload.legs.find((l) => typeof l.account === 'string' && l.delta < 0);
    const eater = e.payload.refs.holder;
    if (!minds.has(eater) || !leg.account.includes('/res_oats/')) continue;
    meals += 1;
    assert.ok([eater, rows[eater].household].includes(leg.account.split('/')[0]), `${eater} 吃了 ${leg.account}`);
  }
  assert.ok(meals > residents.length);
  // 没有时间表：吃喝散在几百个不同的分钟上，任何一分钟都占不到一成。
  const total = [...minutes.values()].reduce((s, n) => s + n, 0);
  assert.ok(minutes.size > 400 && Math.max(...minutes.values()) < total * 0.1, `${minutes.size} 个分钟，最挤 ${Math.max(...minutes.values())}/${total}`);
});

test('2. 分段等价与存读档：一次推一天与零碎分段，权威状态逐位相同；玩家穿插行动后的档复演逐字节一致', async () => {
  const run = async (tag, segments) => {
    const { g } = await open(tag);
    for (const m of segments) assert.equal(g.advance(m).ok, true);
    return JSON.stringify(g.state);
  };
  assert.equal(await run('mind-seg-b-', [1, 59, 293, 360, 7, 720]), await run('mind-seg-a-', [1440]));
  const { g, root } = await open('mind-save-');
  assert.equal(g.act({ act: 'act_wait', numbers: { minutes: 600 } }).ok, true);
  const walk = g.menu(null).affordances.find((x) => x.act === 'act_walk');
  assert.equal(g.act({ act: 'act_walk', slots: { place: walk.slots.place.indexOf(WELL) } }).ok, true);
  const sip = g.menu(null).affordances.find((x) => x.act === 'act_ingest_stock');
  assert.equal(g.act({ act: 'act_ingest_stock', slots: { point: sip.slots.point.indexOf(WELL), stock: sip.slots.stock.indexOf('mat_water') }, numbers: { qty: 2 } }).ok, true);
  const saved = saveSlot(g, 0);
  assert.equal(replay_apply(loadSlot(saved, { saveRoot: root })).saveDigest, saved.saveDigest);
});

test('3. 没粮又要喝水的人不在家和井之间来回空跑：饿着也照样喝上水；扑空之后身体没更重就不再去', async () => {
  const { g, residents } = await open('mind-loop-');
  const rows = rowsOf(g);
  const town = townOf(g, residents.find((id) => rows[id].homePlace.startsWith('bld_bs_home')));
  const house = rows[residents.find((id) => townOf(g, id) === town && rows[id].household && residents.filter((x) => rows[x].household === rows[id].household).length === 4)].household;
  const family = residents.filter((id) => rows[id].household === house);
  assert.ok(loseStaple(g, [house]) > 0);
  // 前提：全户先在井边（家里存着水，不挪出去有人整几天不出门、谈不上回家找吃的）。
  for (const id of family) assert.equal(g.submitProposal({ effects: [{ op: 'move', subject: id, to: WELL }] }).ok, true);
  assert.equal(g.advance(1440).ok, true);
  for (const id of family) assert.ok(severity(g, id, 'status_hungry') >= 0.5, '前提：都饿了');
  const started = new Map(family.map((id) => [id, []]));
  const last = new Map();
  for (let i = 0; i < 720; i += 1) {
    assert.equal(g.advance(1).ok, true);
    for (const id of family) {
      const a = g.state.activities?.[id];
      if (a !== undefined && a.start !== last.get(id)) { last.set(id, a.start); started.get(id).push(a.effects[0].op); }
    }
  }
  const log = lifeLog(g);
  for (const id of family) {
    assert.ok(started.get(id).length < 40, `${id} 半天做了 ${started.get(id).length} 件事：${started.get(id).slice(0, 12).join(' ')}`);
    assert.ok(log.get(id).drank > 0 && severity(g, id, 'status_thirsty') < 0.15, `${id} 照样喝水`);
  }
  // 再过两天：越过一个登记的档（饱腹各档加储备各档）或睡醒翻篇才允许再回家找一次，另加第一次；醒着时同一档内不越档，绝不重跑（李白 12-05 裁定：入睡遗忘扑空）。
  assert.equal(g.advance(2880).ok, true);
  const lived = lifeLog(g);
  for (const id of family) {
    const crossed = ['bneed_satiety', 'bneed_reserve'].reduce((sum, need) => {
      const row = g.engine.needs.rows.find((r) => r.id === need);
      return sum + stageMarks8(g.engine, g.state, row).filter((m) => Number(m) / 1e8 <= severity(g, id, row.status)).length;
    }, 0);
    const home = tries(g, id, rows[id].homePlace).bneed_satiety;
    // 入睡次数从本次实跑的日志里数（与扑空次数同一段时间）。
    const sleeps = lived.get(id).slept;
    assert.ok(sleeps >= 1, `${id} 三天里睡过觉`);
    // 主观知情（李白 12-07 线 6 裁定 5）：家里的粮没了，要么回家扑空才知道，要么在家亲眼看见（或家人在家碰面时说了）家里已没有燕麦，就不再为它白跑。
    // 没回家扑空过的，必须真记得家里放着什么（经知情库读口，不靠缺省的空表），而且记得的里头没有燕麦（白居易第 1 轮第 2 条）。
    if (home.lost < 1) {
      // 知情挂在地点上（李白 12-11 收口三裁定 b）：住处这一处、家户放着的货（goods.<家户> 面）。
      const goods = recall(g.engine, g.state, id, rows[id].homePlace, keyedAspect(ASPECT.goods, house), clockMinute(g.engine, g.state));
      assert.ok(goods !== null, `${id} 没回家扑空过，却不记得家里放着什么`);
      assert.equal(Object.hasOwn(Object(goods.v), 'res_oats'), false, `${id} 没回家扑空过，记得的家里却还有燕麦`);
    }
    assert.ok(home.lost <= crossed + 1 + sleeps, `${id} 为找吃的扑空 ${home.lost} 次，只越过 ${crossed} 档、睡了 ${sleeps} 次`);
  }
});

test('3b. 家里有粮、井里有水时也不来回空跑：全部居民两小时里各自只做几件事', async () => {
  const { g, residents } = await open('mind-busy-');
  // 这个时段有人又饿又渴、两样都马上补得了：去别处若只算走路的分钟，这里就会有人每分钟跑一趟。
  assert.equal(g.advance(1300).ok, true);
  const count = new Map();
  const last = new Map();
  for (let i = 0; i < 120; i += 1) {
    assert.equal(g.advance(1).ok, true);
    for (const id of residents) {
      const a = g.state.activities?.[id];
      if (a !== undefined && a.start !== last.get(id)) { last.set(id, a.start); count.set(id, (count.get(id) ?? 0) + 1); }
    }
  }
  const most = Math.max(...count.values());
  assert.ok(most <= 12, `最忙的人两小时做了 ${most} 件事`);
});

test('3c. 到了本人的决策时刻就动，不等推进调用或心跳步的边界：开局后还没有别的事时，逐分钟推与一次推过去，第一件事在同一分钟开始，状态逐位相同', async () => {
  const slow = await open('mind-wake-a-');
  const t0 = clockMinute(slow.g.engine, slow.g.state);
  while (Object.keys(slow.g.state.activities ?? {}).length === 0) assert.equal(slow.g.advance(1).ok, true);
  const first = clockMinute(slow.g.engine, slow.g.state);
  const [id] = Object.keys(slow.g.state.activities);
  assert.equal(slow.g.state.activities[id].start, first);
  assert.ok((first - t0) % 10 !== 0 && first % 360 !== 0, `前提：第 ${first} 分钟不在心跳步、整拍的边界上`);
  const fast = await open('mind-wake-b-');
  assert.equal(clockMinute(fast.g.engine, fast.g.state), t0);
  assert.equal(fast.g.advance(first + 1 - t0).ok, true);
  assert.equal(slow.g.advance(1).ok, true);
  assert.equal(JSON.stringify(fast.g.state), JSON.stringify(slow.g.state));
});

test('4. 白石断水：抽干含水层后，人走到井边才知道没水，七天内全部渴死；别的聚落没人死；守恒', async () => {
  const { g, who, residents } = await open('mind-dry-');
  const rows = rowsOf(g);
  const town = townOf(g, residents.find((id) => rows[id].homePlace.startsWith('bld_bs_home')));
  const mine = residents.filter((id) => townOf(g, id) === town);
  assert.ok(mine.length > 100 && mine.length < residents.length);
  drain(g, AQUIFER, who);
  assert.equal(g.advance(1440).ok, true);
  for (const id of mine) {
    const memory = tries(g, id, WELL).bneed_water;
    const felt = Number(perceivedAt8(g.engine, g.state, id, g.engine.needs.rows.find((r) => r.id === 'bneed_water'))) / 1e8;
    // 渴了的人要么走到井边扑空才知道没水，要么听家人或成交对手说了井里没水（原样转述，主观知情库）；没有人凭空知道。
    const heard = g.state.knowing?.[id]?.[WELL]?.stock;
    const toldDry = heard?.via === 'told' && Object.values(heard.v).every((q) => q === '0');
    if (severity(g, id, 'status_thirsty') > felt + 0.06) assert.ok((memory.lost > 0 || toldDry) && memory.won === 0, `${id} 去过井边扑空或听说井干了：${JSON.stringify(memory)} ${JSON.stringify(heard)}`);
  }
  assert.ok(mine.filter((id) => tries(g, id, WELL).bneed_water.lost > 0).length > mine.length / 2);
  assert.equal(g.advance(6 * 1440).ok, true);
  const ends = new Map(g.logBook.entries.filter((e) => e.verb === 'verb_entity_terminated').map((e) => [e.payload.id, e.payload.source]));
  for (const id of mine) assert.equal(ends.get(id), 'status_thirsty', id);
  for (const id of residents.filter((x) => !mine.includes(x))) assert.equal(dead(g, id), false, id);
  assert.equal(mine.some((id) => lifeLog(g).get(id)?.drank > 0), false, '没有人喝到过水');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});

test('5. 就地饮用：站在井边不用容器就能喝，不留账户，水源如数扣；人不在、枯了、超过胃容量、组织都拒，状态不变', async () => {
  const { g, who } = await open('mind-sip-');
  const sip = (actor, qty, place = WELL) => g.submitProposal({ effects: [{ op: 'ingest.stock', actor, place, stock: 'mat_water', qty }] });
  const refused = (r, code) => assert.deepEqual([r.ok, r.code], [false, code], JSON.stringify(r));
  const s0 = JSON.stringify(g.state);
  refused(sip(who, 1), 'E-ACT-PRECONDITION');
  refused(sip(who, 0), 'E-EFF-PARAM');
  assert.equal(JSON.stringify(g.state), s0);
  // 组织不在世界里：菜单动作在收窄槽位之前就按可用条件拒（审查 §6.2）。
  const org = Object.keys(g.state.accounts).find((id) => id.startsWith('org_house'));
  refused(g.act({ act: 'act_ingest', actor: org, slots: { goods: 0 }, numbers: { qty: 1 } }), 'E-ACT-PRECONDITION');
  assert.equal(JSON.stringify(g.state), s0);
  const walk = g.menu(null).affordances.find((x) => x.act === 'act_walk');
  assert.equal(g.act({ act: 'act_walk', slots: { place: walk.slots.place.indexOf(WELL) } }).ok, true);
  const accounts = JSON.stringify(g.state.accounts[who]);
  const totals = () => [Number(g.state.ledgerTotals.res_water?.src_take?.cumulative ?? 0), Number(g.state.ledgerTotals.res_water?.sink_consume?.cumulative ?? 0)];
  const before = totals();
  const t = clockMinute(g.engine, g.state);
  const mark = g.logBook.entries.length;
  assert.equal(sip(who, 1000).ok, true);
  assert.equal(clockMinute(g.engine, g.state) - t, Math.ceil((1000 * 0.001) / 0.3));
  assert.equal(JSON.stringify(g.state.accounts[who]), accounts, '不经本人账户');
  // 这几分钟里居民也可能在喝：只数自己的那一笔，总账的增加不小于它且来源去处都记了。
  const mineNow = g.logBook.entries.slice(mark).filter((e) => e.verb === 'verb_take' && e.payload.refs?.holder === who);
  assert.equal(mineNow.length, 1);
  assert.ok(mineNow[0].payload.legs.some((l) => l.source === 'src_take' && l.qty === '1000') && mineNow[0].payload.legs.some((l) => l.sink === 'sink_consume' && l.qty === '1000'));
  assert.ok(totals().every((v, i) => v - before[i] >= 1000));
  assert.equal(held(g, who, 'res_water'), 0);
  refused(sip(who, 3000), 'E-ACT-PRECONDITION');
  assert.equal(g.advance(60).ok, true);
  drain(g, AQUIFER, 'org_town_bs');
  refused(sip(who, 1), 'E-ACT-PRECONDITION');
  assert.deepEqual(conservationCheck(g.engine, g.state), []);
});
