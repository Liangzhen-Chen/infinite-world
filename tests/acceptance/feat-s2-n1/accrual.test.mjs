// S2-N1 黑盒验收 4、5：亏空涨速、饱腹钳住与溢出转存，睡眠债（卷二十一:637 R21-4.1、:650 R21-4.2、:677 R21-4.4、:714、:658）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-n1。
// 期望值按卷文公式、需要行数据、health.json 常数与公开 view 的 D0、fatKg 手算；不写死严重度数值。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

// 储备天数在本测试只读常数行（卷二十一:705、:708 的 reserveDaysRX 字面常数）；表达式行不在本例取证范围。
const constRX = (/** @type {unknown} */ v) => {
  const n = typeof v === 'number' ? v : Number(v);
  assert.ok(typeof v !== 'string' || v.trim() !== '' && Number.isFinite(n), `储备天数应为常数，实为 ${JSON.stringify(v)}`);
  assert.ok(Number.isFinite(n) && n > 0, `储备天数应为正常数，实为 ${JSON.stringify(v)}`);
  return n;
};

test('4a. 饱腹不吃就涨（卷二十一:650 R21-4.2、:429 ②）：第一拍建实例、起点 0 照常推进，每拍涨 T ÷ (日分钟 × 储备天数)，四拍后 s 等于 1', async () => {
  const { world, avatar } = await S.startAt();
  const T = S.tickMinutes();
  const MPD = S.MINUTES_PER_DAY;
  const sat = S.needRow('bneed_satiety');
  const rd = constRX(sat.reserveDaysRX);
  const t0 = S.boundaryAfter(S.clockOf(world));
  await S.advanceTo(world, t0 + 3 * T); // 整拍 t0 .. t0+3T，共四拍
  S.near(S.severityOf(world, avatar, sat.status), (4 * T) / (MPD * rd), '四拍后饱腹严重度');
});

test('4b. 饱腹钳在 1，被钳掉的部分溢出到储备行（卷二十一:677 R21-4.4）：储备行每拍加 e × R_饱腹 ÷ R_储备，本身不自行驱动（卷二十一:660 下级条目驱动项恒为 0）', async () => {
  const { world, avatar } = await S.startAt();
  const T = S.tickMinutes();
  const MPD = S.MINUTES_PER_DAY;
  const sat = S.needRow('bneed_satiety');
  const res = S.needRow('bneed_reserve');
  const rdSat = constRX(sat.reserveDaysRX);
  const t0 = S.boundaryAfter(S.clockOf(world));
  await S.advanceTo(world, t0 + 4 * T); // 第五拍：饱腹刚到 1
  S.near(S.severityOf(world, avatar, sat.status), 1, '第五拍起饱腹应钳在 1');

  const D0 = S.ratesOf(world, avatar).food.base; // R21-4.1 基准日需量（未经修正）
  const fat = S.fatKgOf(world, avatar);
  const fatPerKg = S.fatSatietyPerKg();
  await S.advanceTo(world, t0 + 6 * T); // 再两拍溢出
  S.near(S.severityOf(world, avatar, sat.status), 1, '溢出期间饱腹仍钳在 1');
  // 饱腹每拍被钳掉的严重度 e = T ÷ (MPD × rdSat)；换成储备的严重度 = e × (D0 × rdSat) ÷ (fat × fatPerKg)，两个 rdSat 相消。
  // 溢出拍是 t0+4T、t0+5T、t0+6T 三拍（t0+4T 已在上一段推进里结算），共三拍。
  const perTickInRes = (T * D0) / (MPD * fat * fatPerKg);
  S.near(S.severityOf(world, avatar, res.status), 3 * perTickInRes, '三拍溢出后储备严重度（R21-4.4 溢出，无自行驱动）');
});

test('5. 睡眠债不睡就涨（卷二十一:714、:708）：每天涨 1 ÷ 储备天数，即 RD 天后涨满到 1', async () => {
  const { world, avatar } = await S.startAt();
  const T = S.tickMinutes();
  const MPD = S.MINUTES_PER_DAY;
  const sleep = S.needRow('bneed_sleep');
  const rd = constRX(sleep.reserveDaysRX);
  const t0 = S.boundaryAfter(S.clockOf(world));
  await S.advanceTo(world, t0 + MPD - T); // 一天的整拍：每拍 T ÷ (MPD × rd)，共 MPD ÷ T 拍
  S.near(S.severityOf(world, avatar, sleep.status), 1 / rd, '一天后睡眠债严重度应为 1 ÷ 储备天数');
  await S.advanceTo(world, t0 + rd * MPD - T); // 储备天数到达：恰涨满到 1
  S.near(S.severityOf(world, avatar, sleep.status), 1, `${rd} 天后睡眠债应涨满到 1`);
});
