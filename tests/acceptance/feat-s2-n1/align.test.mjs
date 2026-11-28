// S2-N1 黑盒验收 2、3：整拍对齐与分段无关（卷二十一:429 R21-1.8、卷二十一:293、卷二十:505–:506）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-n1。
// 期望值按公开时钟与 health.json 的 tickMinutes 推出；不写死拍长与天数。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

// 需要行的状态 id 从词表读：饱腹、渴、乏（卷二十一:705、:708 的前三行中的 satiety、water、sleep）。
const ONSET_NEEDS = ['bneed_satiety', 'bneed_water', 'bneed_sleep'];

test('2a. 未越过整拍：开局后等 30 分钟（未越过整拍时），没有需要类实例，日志没有需要类动词', async () => {
  const { world, avatar } = await S.startAt();
  const m0 = S.clockOf(world);
  const step = Math.min(30, S.boundaryAfter(m0) - m0 - 1); // 始终停在整拍之前一分钟以内，不越拍
  assert.ok(step >= 1, '前提：开局离下一个整拍至少 2 分钟（否则本例无法在未越拍时取证）');
  const n0 = S.logLen(world);
  await S.advanceBy(world, step);
  assert.ok(S.clockOf(world) < S.boundaryAfter(m0), '前提：本段推进未越过整拍');
  for (const id of ONSET_NEEDS) {
    assert.equal(S.instancesOfStatus(world, avatar, S.needRow(id).status).length, 0, `未越拍时 ${id} 不应建实例`);
  }
  const needVerbs = S.NEED_VERBS.flatMap((v) => S.eventsWith(world, v, null, n0));
  assert.deepEqual(needVerbs, [], '未越拍时日志里不得有需要类动词');
});

test('2b. 越过第一个整拍：每个在世且对应三率非零的个体各建一条该需要实例，onset 动词条数等于其数（数据推出，不写死）；化身那一条须存在（卷二十一:429 ①，驱动行 :430）', async () => {
  const { world, avatar } = await S.startAt();
  const boundary = S.boundaryAfter(S.clockOf(world));
  const n0 = S.logLen(world);
  await S.advanceTo(world, boundary);
  // 个体与在世见下；在世：未出现 verb_entity_terminated（payload.id）的个体；三率非零由公开 view 的 metabolismOf 读出。
  const dead = new Set(S.eventsWith(world, 'verb_entity_terminated').map((e) => e.payload?.id));
  // 个体 = 公开 view 能读出三率的主体（居民与化身都经 metabolismOf 读数；物品等读不出则不计）；在世 = 未出现在终止事件里。
  const readRate = (/** @type {string} */ x, /** @type {string} */ key) => { try { return S.ratesOf(world, x)[key].value; } catch { return null; } };
  const RATE_OF = { bneed_satiety: 'food', bneed_water: 'water', bneed_sleep: 'sleep' };
  for (const id of ONSET_NEEDS) {
    const status = S.needRow(id).status;
    const expected = Object.keys(world.state.created).filter((x) => !dead.has(x)).map((x) => readRate(x, RATE_OF[id])).filter((v) => v !== null && v > 0).length;
    const onsets = S.eventsWith(world, 'verb_status_onset', status, n0);
    assert.equal(onsets.length, expected, `${status} 的 verb_status_onset 应等于在世且三率非零的个体数`);
    assert.ok(onsets.some((e) => JSON.stringify(e).includes(avatar)), `化身的 ${status} onset 应存在`);
    assert.equal(S.instancesOfStatus(world, avatar, status).length, 1, `越过整拍后化身应恰有一个 ${status} 实例`);
  }
});

test('3. 分段无关（卷二十一:429 R21-1.8）：一次等到 3 天后，与分段（第一段跨过整拍、再 10 分钟、余下）推进到同一分钟，state 与 saveDigest 逐字节相同', async () => {
  const total = 3 * S.MINUTES_PER_DAY;
  const A = await S.startAt();
  const start = S.clockOf(A.world);
  await S.advanceBy(A.world, total);

  const B = await S.startAt();
  const boundary = S.boundaryAfter(S.clockOf(B.world));
  // 第一段故意跨过整拍 7 分钟：钩子节拍落在段内，切步若错会改结果（§0 第 3 条）。
  const cut1 = boundary - start + 7;
  await S.advanceBy(B.world, cut1);
  await S.advanceBy(B.world, 10);
  await S.advanceBy(B.world, total - cut1 - 10);

  assert.equal(S.clockOf(B.world), S.clockOf(A.world), '前提：两局时钟相同');
  assert.equal(S.canon(B.world.state), S.canon(A.world.state), '分段与一次推进的 state 应逐位相同（canonical，键序不计）');
  // saveDigest 含日志簿（kernel/load/save.mjs:155；S2-0b 11b 先例）：分段多出的推进输入条目使 digest 不同，属设计如此。
  // 故改比日志：排除两类推进记录——推进输入条目（kind === 'advance'）与每段一条的推进结果记录（kind === 'event' 且带 advanceMinutes）；
  // 其余领域事件按出现顺序逐条比，比对时去掉 seq（日志序号随输入条数变化，S2-0b 11b 同口径）。
  const isAdvanceRecord = (/** @type {any} */ e) => e.kind === 'advance' || (e.kind === 'event' && 'advanceMinutes' in e);
  const domain = (/** @type {any} */ w) => w.logBook.entries
    .filter((/** @type {any} */ e) => !isAdvanceRecord(e))
    .map((/** @type {any} */ { seq, ...rest }) => rest);
  assert.equal(S.canon(domain(B.world)), S.canon(domain(A.world)), '排除推进记录、去掉 seq 后，领域事件应按序逐条相同');
});
