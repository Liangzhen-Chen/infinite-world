// feat/alive-1b 验收 第 3、4 条：照实死亡不崩；户主死后按通用全序转交（卷十八:712）。
// 依据：卷四:787、:789（日需量）、卷二十一:637 R21-4.1（亏空严重度 s = 已欠量 ÷ R）、R21-1.7（s' ≥ lethal 调 die，cause 取 statusDeathCause）、
//       卷四 §4.8（die：死亡、尸体/遗骸、终止协议）、卷十八:711 R18-2.8（户主继任）、卷十八:712 R18-2.9（通用全序）、卷二十一:428 R21-1.7。
// 出题方：Claude Haiku 5.5（haiku-orca-test-alive-1b）。黑盒：真实 act_wait 推进、真实存读槽路由。
// 致死日按数据手算：渴的严重度每天涨 1 ÷ rds（rds = reserveDaysRX，R = D0 × rds，R21-4.2 drv = D ÷ R），到 lethal 即死：
//   致死天数 t = lethal × rds（rds 随体重由 subject.massKg 与 need0 求，见 support.mjs evalRx）。
// 已知口径缺口（不在本文件编数）：bneed_water 的 reserveDaysRX、status 渴行的 lethal 若数据未登，本文件按「数据未找到」红。
// 户主排序：卷十八:712 全序的 weight 与 亲等 需要亲属记录，本文件只能从存档读出出生时刻与 id，见 出题.md 说明（亲等未核）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';
import { loadData, curve, evalRx, personsOf, bootOpened, waitMinutes, snapshot, loadAt, holdingEdgesOf } from './support.mjs';

const DAY = 1440;
const ROOTS = [];
const newRoot = () => { const r = testTempRoot('alive1b-death-'); ROOTS.push(r); return r; };
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });

const D = loadData();
const NEED = 'bneed_water';
const WATER = D.bodyNeed[NEED];
if (!WATER) throw new Error(`[数据未找到] body_need.${NEED}`);
const THIRST = WATER.status;
const DEATH_STATUS = Object.keys(D.statusRows).find((k) => D.statusRows[k].family === 'sfam_dead'); // 卷四 §4.8.1 :866，须恰一行
const HEAD = 'hk_household_head';   // 卷十八 hk_household_head（_vocab.json）
const MEMBER = 'hk_household_member';

/** 人物 id 集合 + 各人的死亡实例（任一 owner 下带 DEATH_STATUS 的实例）。 */
function deadSet(/** @type {any} */ pkg, /** @type {Set<string>} */ ids) {
  const dead = new Set();
  const walk = (/** @type {any} */ node, /** @type {string|undefined} */ owner) => {
    if (!node || typeof node !== 'object') return;
    if (node.status === DEATH_STATUS && owner) dead.add(owner);
    for (const [k, v] of Object.entries(node)) walk(v, ids.has(k) ? k : owner);
  };
  for (const text of Object.values(pkg.shards)) {
    try { walk(JSON.parse(text), undefined); } catch { /* 跳过 */ }
  }
  return dead;
}

/** 存档中 state.terminated 里该实体的终止标记（卷二 §2.6 第 2 步），找不到返回 undefined。 */
function terminatedMarkerOf(/** @type {any} */ pkg, /** @type {string} */ id) {
  let found;
  const walk = (/** @type {any} */ node) => {
    if (!node || typeof node !== 'object') return;
    if (node.terminated && typeof node.terminated === 'object' && node.terminated[id] !== undefined) found = node.terminated[id];
    for (const v of Object.values(node)) walk(v);
  };
  for (const text of Object.values(pkg.shards)) { try { walk(JSON.parse(text)); } catch { /* 跳过 */ } }
  return found;
}

/** 按数据算致死天数（渴）；lethal 未登则抛错。 */
function thirstDeathDays(/** @type {any} */ props) {
  const sp = D.species[props.species];
  const m = props.massKg;
  const base = curve(D.metabolism.waterCurve.points, m) * sp.metabolismMult; // 卷四:789 T-3
  const need0 = base * WATER.needRatio;
  if (need0 === 0) return Infinity;
  const rds = evalRx(WATER.reserveDaysRX, { subject: { massKg: m, fatKg: props.fatKg ?? 0 }, need0, health: D.health });
  const lethal = D.statusRows[THIRST]?.severity?.lethal;
  if (typeof lethal !== 'number') throw new Error(`[数据未找到] status.${THIRST}.severity.lethal（卷二十一 R21-1.7）`);
  return lethal * rds; // drv = D ÷ R = 1 ÷ rds，每天涨 drv
}

test('第 3 条：成批渴死不崩，死者留下死亡实例与尸体；存读后 saveDigest 一致（卷二十一:428；卷四 §4.8）', async () => {
  const h = await bootOpened(newRoot());
  try {
    const pkg0 = await snapshot(h.base, 0);
    const persons = personsOf(pkg0);
    assert.ok(persons.size > 0, '开局存档中无居民');
    const days = [...persons.values()].map(thirstDeathDays).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    assert.ok(days.length > 0, '没有可算致死日的居民');
    const median = days[Math.floor(days.length / 2)];
    const targetDays = Math.ceil(median) + 1; // 成批致死日的其后一天
    await waitMinutes(h.base, Math.round(targetDays * DAY)); // 不抛错即满足「无 E-ACT-WRITER-NOT-READY」
    const pkg1 = await snapshot(h.base, 1);
    const ids = new Set(personsOf(pkg1).keys());
    const dead = deadSet(pkg1, ids);
    // 每个理想上应已致死（t < 目标天数 − 0.5，留半天余量避开截断边界）的居民都有死亡实例；
    // 理想上远未到致死（t > 目标天数 + 0.5）的居民不得有死亡实例。
    let mustDie = 0;
    for (const [pid, props] of personsOf(pkg0)) {
      const t = thirstDeathDays(props);
      if (!Number.isFinite(t)) continue;
      if (t < targetDays - 0.5) { mustDie++; assert.ok(dead.has(pid), `居民 ${pid} 按数据致死日 ${t.toFixed(2)} 天应已死亡（目标 ${targetDays} 天）`); }
      if (t > targetDays + 0.5) assert.ok(!dead.has(pid), `居民 ${pid} 按数据致死日 ${t.toFixed(2)} 天，目标 ${targetDays} 天时不应已死亡`);
    }
    assert.ok(mustDie > 0, '按数据没有居民应在目标日前渴死，前提不成立');
    // 死者留下尸体：物品表里挂 comp_corpse 的模板实例（卷四 §4.8，尸体是物品实例）。
    const corpseIds = new Set(Object.keys(D.itemRows).filter((k) => (D.itemRows[k].classes ?? []).includes('comp_corpse')));
    assert.ok(corpseIds.size > 0, '物品表没有 comp_corpse 类行（卷四 §2.5 :318）');
    let corpses = 0;
    const walk = (/** @type {any} */ node) => {
      if (!node || typeof node !== 'object') return;
      const tag = node.item ?? node.template ?? node.kind;
      if (typeof tag === 'string' && corpseIds.has(tag)) corpses++;
      for (const v of Object.values(node)) walk(v);
    };
    for (const text of Object.values(pkg1.shards)) { try { walk(JSON.parse(text)); } catch { /* 跳过 */ } }
    assert.ok(corpses >= dead.size, `死者 ${dead.size} 人，尸体实例仅 ${corpses} 个（每人一具，卷四 §4.8 D-4 与 §2.6 终止协议）`);
    // 存读：saveSlot → loadSlot → 再存，saveDigest 逐字节一致。
    const l = await loadAt(h.base, 1);
    assert.equal(l.json?.result, 'ok', `读档未 ok：${l.text}`);
    const pkg2 = await snapshot(h.base, 2);
    assert.equal(pkg2.manifest.saveDigest, pkg1.manifest.saveDigest, '读档后再存的 saveDigest 应与读档前逐字节相同');
  } finally {
    await h.close();
  }
});

test('第 4 条：户主已死的家户，户主边落到按 R18-2.9 排第一的在世成员；户主死后无合格成员则家户经终止路径清算（卷十八:711–:712）', async () => {
  const h = await bootOpened(newRoot());
  try {
    const pkg0 = await snapshot(h.base, 0);
    const ids0 = new Set(personsOf(pkg0).keys());
    const days = [...personsOf(pkg0).values()].map(thirstDeathDays).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    const targetDays = Math.ceil(days[Math.floor(days.length / 2)]) + 1;
    await waitMinutes(h.base, Math.round(targetDays * DAY));
    const pkg1 = await snapshot(h.base, 1);
    const personMap = personsOf(pkg1);
    const ids1 = new Set(personMap.keys());
    const dead = deadSet(pkg1, ids1);
    // 家户 → 户主 / 成员（边的两端：一端是人、一端是家户；人端由 ids 判定）。
    const sideOf = (/** @type {any} */ e, /** @type {Set<string>} */ ids) => {
      const hp = ids.has(e.holder), sp = ids.has(e.subject);
      if (hp === sp) throw new Error(`边 ${e.kind} 两端口径不明：holder=${e.holder} subject=${e.subject}`);
      return hp ? { person: e.holder, household: e.subject } : { person: e.subject, household: e.holder };
    };
    const index = (/** @type {any[]} */ edges, /** @type {Set<string>} */ ids) => {
      const heads = new Map(), members = new Map();
      for (const e of edges) {
        if (e.kind !== HEAD && e.kind !== MEMBER) continue;
        const s = sideOf(e, ids);
        const tbl = e.kind === HEAD ? heads : members;
        if (!tbl.has(s.household)) tbl.set(s.household, []);
        tbl.get(s.household).push(s.person);
      }
      return { heads, members };
    };
    const before = index(holdingEdgesOf(pkg0), ids0);
    const after1 = index(holdingEdgesOf(pkg1), ids1);
    let withSuccessor = 0, withoutSuccessor = 0;
    // 户主在开局（pkg0）时是某家户的户主，且在 pkg1 已死：检验之后的户主边。
    for (const [household, oldHeads] of before.heads) {
      const deadHeads = oldHeads.filter((p) => dead.has(p));
      if (deadHeads.length === 0) continue;
      const newHeads = after1.heads.get(household) ?? [];
      assert.ok(!newHeads.some((p) => dead.has(p)), `家户 ${household} 的死亡户主 ${deadHeads[0]} 的户主边未关闭`);
      const livingMembers = [...new Set(after1.members.get(household) ?? [])].filter((p) => !dead.has(p));
      if (livingMembers.length === 0) {
        withoutSuccessor++;
        // 卷十八:711 R18-2.8：无合格成员则家户终止（清算式）。终止后的可见结果：家户不再作为键出现在存档状态中，
        // 户主边与成员边都不再指向它（终止原语清掉其持有边）。
        assert.equal(newHeads.length, 0, `无在世成员的家户 ${household} 终止后不应再有户主边（实有 ${newHeads.join(',')}）`);
        assert.equal((after1.members.get(household) ?? []).length, 0, `无在世成员的家户 ${household} 终止后不应再有成员边`);
        // 卷二 §2.6 第 2 步：终止标记 state.terminated[id] = {day, cause, mode}；卷十八:159 家户类别行 termination.mode = liquidate。
        assert.equal(terminatedMarkerOf(pkg1, household)?.mode, 'liquidate', `无在世成员的家户 ${household} 应有终止标记 state.terminated[id].mode = liquidate（卷二 §2.6、卷十八:159）`);
        assert.ok(Number.isInteger(terminatedMarkerOf(pkg1, household)?.day), '终止标记的 day 应为整数日（卷二 §2.6 struct:terminated）');
        continue;
      }
      // R18-2.9 全序：weight 均无（视为相等），亲等需亲属记录（见 出题.md 说明，此处未核）；再比出生时刻，早者在前；最后比 id 字典序。
      const ranked = [...livingMembers].sort((a, b) => {
        const ba = personMap.get(a).birthMinute, bb = personMap.get(b).birthMinute;
        if (ba !== bb) return ba - bb;
        return a < b ? -1 : a > b ? 1 : 0;
      });
      assert.deepEqual(newHeads, [ranked[0]], `家户 ${household} 户主已死，户主边应恰给按全序排第一的在世成员 ${ranked[0]}（实为 ${newHeads.join(',')}）`);
      withSuccessor++;
    }
    assert.ok(withSuccessor > 0, '没有户主已死且仍有在世成员的家户，第 4 条前提不成立（家户数据或死亡数据不足）');
    assert.ok(withSuccessor + withoutSuccessor > 0, '没有任何户主已死的家户');
  } finally {
    await h.close();
  }
});
