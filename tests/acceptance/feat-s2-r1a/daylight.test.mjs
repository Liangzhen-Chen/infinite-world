// S2-R1a 黑盒验收第 2 条：日照按纬度与日期符合卷二十:692 球面公式，极昼极夜成立，纬度超上限按上限算。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-r1a。
// 依据与每条测的是什么见 09de055ac:docs/卡档案/feat-s2-r1a/出题.md。
// 期望值全部按卷二十:692 公式从数据算（astro.json 的 axialTiltDeg、polarLatitudeCapDeg、phaseEpochMinute、yearDays；纬度改在隔离副本里的天气单元行上）。
// 定点三角的宽容区间：±DAYLIGHT_TOL_MIN 分钟（support.mjs），来源卷二十:692「三角函数用卷二十七 §4.5 的定点实现」。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';
import { zeroSpeciesIn } from '../../support/zero-metabolism.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';

after(S.cleanup);

const PLACE = 'world/ontology/dimensions/place.json';

// 化身落脚处（lodge 下标 0）所在的天气单元 id：原始数据口径，副本里只改这一行的 latitudeDeg。
async function avatarCellId() {
  const { world } = await S.freshWorld();
  const lodge = S.lodgeOffer(world)[0];
  const cell = S.cellOfPlace(lodge);
  assert.ok(cell, `落脚处 ${lodge} 应能沿祖先链找到天气单元（卷二十:635 单元解析）`);
  return cell;
}

// 在隔离副本里把化身所在单元的 latitudeDeg 改为 lat，装配一局、开局，交给 fn(world, avatar, cell) 取证。
async function atLatitude(lat, fn) {
  const cell = await avatarCellId();
  return withIsolatedRepo(async (copy) => {
    await zeroSpeciesIn(copy);
    S.editJson(copy, PLACE, (doc) => {
      assert.ok(doc.rows[cell], `place.json 应有天气单元行 ${cell}`);
      doc.rows[cell].latitudeDeg = lat;
    });
    const { world } = await S.bootIn(copy);
    const { avatar } = await S.startIn(world, 0);
    return fn(world, avatar, cell);
  });
}

// 把世界时钟推到某分钟所在的日（日起始分钟），再读 now.daylightMinutes。
async function dayReadingAt(world, avatar, phase) {
  const minute = S.dayStartOfPhase(phase, world.state.clock.minute);
  await S.advanceTo(world, minute);
  return { minute, got: S.readNow(world, avatar).daylightMinutes };
}

test('2a. 高纬（纬度 70 度，夹住后不超过极区上限）：冬至日照与球面公式手算值一致（极夜附近为 0），夏至为极昼附近的 1440', async () => {
  await atLatitude(70, async (world, avatar) => {
    const eff = Math.min(70, S.capDeg());
    const w = await dayReadingAt(world, avatar, S.SOLSTICE_PHASE.winter);
    const wantW = S.daylightExpected(eff, w.minute, S.tiltDeg(), S.capDeg());
    assert.ok(Math.abs(w.got - wantW) <= S.DAYLIGHT_TOL_MIN, `冬至日照应约为 ${wantW.toFixed(1)} 分钟（公式，纬度夹到 ${eff}），实得 ${w.got}`);
    const s = await dayReadingAt(world, avatar, S.SOLSTICE_PHASE.summer);
    const wantS = S.daylightExpected(eff, s.minute, S.tiltDeg(), S.capDeg());
    assert.ok(Math.abs(s.got - wantS) <= S.DAYLIGHT_TOL_MIN, `夏至日照应约为 ${wantS.toFixed(1)} 分钟（公式），实得 ${s.got}`);
    if (eff === 70) {
      // 纬度 70 度、倾角 23.44 度时公式给出冬至极夜、夏至极昼（卷二十:707 原例）；只在未被上限夹住时断言端点值。
      assert.ok(w.got <= S.DAYLIGHT_TOL_MIN, `冬至极夜应约为 0，实得 ${w.got}`);
      assert.ok(s.got >= S.MIN_PER_DAY - S.DAYLIGHT_TOL_MIN, `夏至极昼应约为 ${S.MIN_PER_DAY}，实得 ${s.got}`);
    }
  });
});

test('2b. 赤道（纬度 0）：任何日期日照约为一半（720 分钟，按公式 arccos(0) = π/2），冬至与春分各测一次', async () => {
  await atLatitude(0, async (world, avatar) => {
    const half = S.MIN_PER_DAY / 2;
    const w = await dayReadingAt(world, avatar, S.SOLSTICE_PHASE.winter);
    assert.ok(Math.abs(w.got - half) <= S.DAYLIGHT_TOL_MIN, `赤道冬至日照应约为 ${half}（公式），实得 ${w.got}`);
    const e = await dayReadingAt(world, avatar, 0); // 相位 0 为北半球春分（卷二十:689）
    assert.ok(Math.abs(e.got - half) <= S.DAYLIGHT_TOL_MIN, `赤道春分日照应约为 ${half}，实得 ${e.got}`);
  });
});

test('2c. 纬度超过 polarLatitudeCapDeg 的按上限算：纬度 cap+5 与纬度 cap 在冬至的日照相同，且等于按 cap 算的公式值', async () => {
  const over = Math.min(S.capDeg() + 5, 89.9);
  assert.ok(over > S.capDeg(), `前提：cap（${S.capDeg()}）应小于 89.9（纬度上限 90 处公式退化，不取），否则本条无意义`);
  const readWinter = (lat) => atLatitude(lat, async (world, avatar) => {
    const w = await dayReadingAt(world, avatar, S.SOLSTICE_PHASE.winter);
    return { minute: w.minute, got: w.got };
  });
  const a = await readWinter(over);
  const b = await readWinter(S.capDeg());
  assert.ok(Math.abs(a.got - b.got) <= S.DAYLIGHT_TOL_MIN, `纬度 ${over} 与 ${S.capDeg()} 应按上限同值：${a.got} 对 ${b.got}`);
  const want = S.daylightExpected(S.capDeg(), b.minute, S.tiltDeg(), S.capDeg());
  assert.ok(Math.abs(b.got - want) <= S.DAYLIGHT_TOL_MIN, `按上限算的冬至日照应约为 ${want.toFixed(1)}，实得 ${b.got}`);
});
