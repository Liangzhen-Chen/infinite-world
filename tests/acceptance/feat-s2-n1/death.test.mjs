// S2-N1 黑盒验收 6、9：照实致死与虚弱档（卷二十一:428 R21-1.7、:300 死者不再写入、:690 R21-4.5；卷二 §3.3 求值管线）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-n1。
// 口径（主会话 11-28 裁定）：不求储备天数与增量，按行为判致死时点。逐拍推进（每次到下一整拍），每拍经 state 读需要实例的严重度，断言：
// 严重度逐拍不降；每个存活拍上严重度都低于 lethal（否则应当拍致死）；死亡恰发生在首次 ≥ lethal 的那一拍（同拍终止事件）；死因 = rules.health.statusDeathCause、source = 该状态行。
// 严重度与 lethal 均从 world 数据读，不写死。个体由真实 create 提案建（S.createPerson），不喂。
// 第 9 条的最高档半段在真实数据下取不到（真实数据里渴行先致死，见出题.md），故改用隔离副本夹具（只在副本里把渴行的 lethal 置 null）。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import * as S from './support.mjs';

after(S.cleanup);

const NEED_IDS = ['bneed_satiety', 'bneed_water', 'bneed_reserve', 'bneed_sleep'];
const MAX_TICKS = 5000;
const needStatuses = () => NEED_IDS.map((id) => S.needRow(id).status);
const sevOf = (/** @type {any} */ w, /** @type {string} */ av, /** @type {string} */ st) => {
  const xs = S.instancesOfStatus(w, av, st);
  return xs.length === 0 ? 0 : xs[0].severity;
};

/**
 * 逐拍推进到致死或 stop(world, sev) 为真。致死返回 {died: true, minute, status, n0}；停止返回 {died: false, sev, minute}。
 * 每个存活拍上断言：严重度不降；严重度 < lethal（≥ lethal 而未死即违反 R21-1.7）。
 * nullLethal：本次取证的数据前提（副本夹具里 lethal 置 null 的状态行），按无阈值看待。
 */
async function tickUntil(/** @type {any} */ world, /** @type {string} */ avatar, /** @type {(w: any, sev: Record<string, number>) => boolean} */ stop = () => false, /** @type {string[]} */ nullLethal = []) {
  const statuses = needStatuses();
  // lethal 为 null 的行无致死阈值（数据为 null，如饱腹行）：按 Infinity 看待，永不触发致死。
  const lethal = Object.fromEntries(statuses.map((s) => [s, nullLethal.includes(s) ? Infinity : (S.statusRow(s).severity.lethal ?? Infinity)]));
  const prev = Object.fromEntries(statuses.map((s) => [s, 0]));
  for (let k = 0; k < MAX_TICKS; k += 1) {
    const n0 = S.logLen(world);
    await S.advanceTo(world, S.boundaryAfter(S.clockOf(world)));
    const deaths = S.eventsWith(world, 'verb_entity_terminated', avatar, n0);
    if (deaths.length > 0) {
      const source = statuses.filter((s) => prev[s] < lethal[s] && S.eventsWith(world, S.deathCause(), s, n0).length > 0);
      assert.ok(source.length >= 1, `致死拍的死因 ${S.deathCause()} 应指向一个此前未达 lethal 的状态行`);
      return { died: true, minute: S.clockOf(world), status: source[0], n0 };
    }
    const sev = Object.fromEntries(statuses.map((s) => [s, sevOf(world, avatar, s)]));
    for (const s of statuses) {
      assert.ok(sev[s] >= prev[s] - S.TOL, `${s} 严重度逐拍不应下降（${prev[s]} → ${sev[s]}）`);
      assert.ok(sev[s] < lethal[s], `${s} 严重度 ${sev[s]} 已达 lethal ${lethal[s]} 却未在该拍致死`);
    }
    Object.assign(prev, sev);
    if (stop(world, sev)) return { died: false, sev, minute: S.clockOf(world) };
  }
  assert.fail(`${MAX_TICKS} 拍内既未致死也未达到停止条件`);
}

test('6a. 照实致死（卷二十一:428 R21-1.7）：逐拍看，每个存活拍严重度都低于 lethal；首次 ≥ lethal 的那一拍同一事务致死，死因取 statusDeathCause，source 取该状态行', async () => {
  const { world } = await S.bootWith();
  const avatar = S.createPerson(world);
  const r = await tickUntil(world, avatar);
  assert.equal(r.died, true, '应在有限拍内致死');
  assert.ok(S.eventsWith(world, 'verb_entity_terminated', avatar, r.n0).length >= 1, '致死拍应出现 verb_entity_terminated');
  assert.ok(S.eventsWith(world, S.deathCause(), r.status, r.n0).length >= 1, `死因应为 ${S.deathCause()}，source 为 ${r.status}`);
});

test('6b. 终止后不再写入（卷二十一:300）：致死之后再推进多拍，该主体的需要类动词与实例都不再增加', async () => {
  const { world } = await S.bootWith();
  const avatar = S.createPerson(world);
  const r = await tickUntil(world, avatar);
  assert.equal(r.died, true, '应在有限拍内致死');
  const n1 = S.logLen(world);
  const inst0 = S.instancesOf(world, avatar).length;
  await S.advanceBy(world, 3 * S.tickMinutes());
  const after = S.NEED_VERBS.flatMap((v) => S.eventsWith(world, v, avatar, n1));
  assert.deepEqual(after, [], '致死后不得再有需要类动词');
  assert.equal(S.instancesOf(world, avatar).length, inst0, '致死后不得再新建或移除实例');
});

// 身体能力表（body_plan.json 的 capabilities，stacking none、bounds、precision 从表读）。
const CAPS = S.loadJson(join(S.ROOT, 'world/ontology/dimensions/body_plan.json')).capabilities;
/**
 * 按数据算一项能力的期望有效值（卷二 §3.3 求值管线、stacking none：不罚，乘子 1 + value）：
 * 基值 × 当时所有在世实例（exclude 状态除外）的当前档 stage 为 mul 且 target 为 body.<能力> 的修正之连乘，
 * 夹在 bounds 内，按该能力的 precision 向零截断。档由实例严重度与该行 stages 的 minSeverity 推出（取最后一个 ≤ 严重度的档）。
 */
function expectedCap(/** @type {any} */ w, /** @type {string} */ av, /** @type {string} */ key, /** @type {number} */ base, /** @type {string | null} */ exclude = null) {
  const cap = CAPS[key];
  assert.ok(cap && Number.isInteger(cap.precision) && Array.isArray(cap.bounds), `body_plan.json 的能力 ${key} 应声明 precision 与 bounds`);
  let f = 1;
  for (const inst of S.instancesOf(w, av)) {
    if (inst.status === exclude) continue;
    const cur = currentStage(inst);
    if (!cur) continue;
    for (const m of cur.modifiers) if (m.target === `body.${key}` && m.stage === 'mul') f *= 1 + m.value;
  }
  const v = Math.min(Math.max(base * f, cap.bounds[0]), cap.bounds[1]);
  const p = 10 ** cap.precision;
  return Math.trunc(v * p + 1e-9) / p;
}
/** 实例当前档：数据 stages 中最后一个 minSeverity ≤ 严重度的行（无则 null）。 */
function currentStage(/** @type {any} */ inst) {
  const stages = [...S.statusRow(inst.status).stages].sort((a, b) => a.minSeverity - b.minSeverity);
  return stages.filter((st) => inst.severity >= st.minSeverity).at(-1) ?? null;
}
/** 全部数值能力：有效值等于按数据算出的期望（exclude 为空即计全部在世实例）。 */
function checkEquation(/** @type {any} */ w, /** @type {string} */ av, /** @type {string | null} */ exclude, /** @type {string} */ when) {
  for (const [k, f] of Object.entries(S.dimsOf(w, av))) {
    if (typeof f?.value !== 'number') continue;
    assert.equal(f.value, expectedCap(w, av, k, f.base, exclude), `${when}：能力 ${k} 有效值应等于基值按当时在世实例当前档修正的结果（数据推出）`);
  }
}
/** 当前是否有任一在世实例处于带修正的档（其他行入档的判据）。 */
const anyModifiedStage = (/** @type {any} */ w, /** @type {string} */ av) =>
  S.instancesOf(w, av).some((inst) => (currentStage(inst)?.modifiers.length ?? 0) > 0);

test('9a. 等式（真实数据）：储备行刚建、以及其他行（睡眠等）首次入带修正的档时，每个能力有效值等于按数据算出的期望；入档处至少一项低于基值', async () => {
  const { world } = await S.bootWith();
  const avatar = S.createPerson(world);
  const reserve = S.needRow('bneed_reserve').status;
  let firstSeen = false;
  let enteredOther = false;
  const stop = (/** @type {any} */ w, /** @type {Record<string, number>} */ sev) => {
    if (!firstSeen && sev[reserve] > 0) {
      firstSeen = true;
      checkEquation(w, avatar, null, '储备行刚建');
    }
    if (!enteredOther && anyModifiedStage(w, avatar)) {
      enteredOther = true;
      checkEquation(w, avatar, null, '其他行入带修正的档');
      const lowered = Object.entries(S.dimsOf(w, avatar)).some(([k, f]) => typeof f?.value === 'number' && f.value < f.base);
      assert.ok(lowered, '其他行入带修正的档后，应至少一项能力低于基值');
    }
    return firstSeen && enteredOther;
  };
  const r = await tickUntil(world, avatar, stop);
  assert.equal(r.died, false, '两处取证应在致死前完成');
  assert.ok(firstSeen && enteredOther, '储备行与其他行入档两处都应取到');
});

test('9b. 最高档（隔离副本夹具）：副本里把渴行 lethal 置 null（真实数据渴先致死，见出题.md），储备行进入最高档时每个能力有效值等于数据期望；且至少一项因储备行本身修正低于未计储备行时的值；verb_status_stage 保留', () => S.withCopy(async (copy) => {
  const thirst = S.needRow('bneed_water').status;
  const reserve = S.needRow('bneed_reserve').status;
  S.editCopyJson(copy, 'world/ontology/dimensions/status.json', (j) => {
    assert.ok(j.rows[thirst], `副本的 status.json 应有渴行 ${thirst}`);
    j.rows[thirst].severity.lethal = null;
  });
  const { world } = await S.bootWith(await S.initOfCopy(copy));
  const avatar = S.createPerson(world);
  const stages = S.statusRow(reserve).stages;
  assert.ok(Array.isArray(stages) && stages.length > 0, `${reserve} 应有档（stages）`);
  const top = stages.reduce((a, b) => (b.minSeverity > a.minSeverity ? b : a));
  let topSeen = false;
  const stop = (/** @type {any} */ w, /** @type {Record<string, number>} */ sev) => {
    if (sev[reserve] >= top.minSeverity) {
      topSeen = true;
      checkEquation(w, avatar, null, '储备行最高档');
      const lowered = Object.entries(S.dimsOf(w, avatar)).some(([k, f]) => typeof f?.value === 'number' && f.value < expectedCap(w, avatar, k, f.base, reserve));
      assert.ok(lowered, '最高档：应至少一项因储备行本身的修正低于未计储备行时的值');
    }
    return topSeen;
  };
  const r = await tickUntil(world, avatar, stop, [thirst]);
  assert.equal(r.died, false, '应在致死前达到最高档');
  assert.ok(topSeen, '最高档取证应完成');
  // 卷二十一:1375 只定载荷 {subject, status, stage, prevStage, at}，未定 stage 的类型；实现口径（主会话裁定）：
  // stage、prevStage 为档在该状态行 stages 中的序号，0 表示未入档，第一档为 1。
  const topIdx = stages.indexOf(top) + 1;
  const stageEv = world.logBook.entries.filter((e) => e.verb === 'verb_status_stage' && e.payload?.status === reserve);
  assert.ok(stageEv.some((e) => e.payload.stage === topIdx && stages[e.payload.stage - 1].id === top.id && e.payload.prevStage === topIdx - 1),
    `${reserve} 进入最高档应写 verb_status_stage：stage 为序号 ${topIdx}（${top.id}），prevStage 为 ${topIdx - 1}`);
}));

test('6c. 正常代谢不吃不喝（真实数据，裁定 4）：化身按期渴死，致死源为渴行；死后 menu(avatar) 被拒（E-DISPLAY-SUBJECT，席位已结束）', async () => {
  const { world, avatar } = await S.startAt();
  const thirst = S.needRow('bneed_water').status;
  let died = null;
  for (let guard = 0; guard < 400 && !died; guard += 1) {
    const n0 = S.logLen(world);
    await S.advanceTo(world, S.boundaryAfter(S.clockOf(world)));
    if (S.eventsWith(world, 'verb_entity_terminated', avatar, n0).length > 0) died = { n0 };
  }
  assert.ok(died, '400 拍内化身应渴死');
  assert.ok(S.eventsWith(world, S.deathCause(), thirst, died.n0).length >= 1,
    `死因应为 ${S.deathCause()}，source 为渴行 ${thirst}`);
  assert.throws(() => world.menu(avatar), (/** @type {any} */ e) => e.code === 'E-DISPLAY-SUBJECT',
    '死后 menu(avatar) 应被拒（E-DISPLAY-SUBJECT）');
});
