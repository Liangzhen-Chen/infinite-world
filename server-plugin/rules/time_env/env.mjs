// 环境读入口 envAt 与菜单读数「此刻」nowOf（卷二十 §2.7、§3.1 :439「本卷唯一的环境读入口」；S2-T1 草案 §4、§5）。
// 季节与天气模型只由本文件 import（门禁 pp_envat_import）。envAt 给 env.solarPhase、env.season、env.daylightMinutes（卷二十 :692，S2-R1a）与天气六键 env.weather、env.precipMm、env.windMps、env.windDirDeg、env.cloud、env.humidity（S2-T2，卷二十 §4.3.1）：
// 天气按地点所在天气单元、该时刻的世界日序求（weather.mjs#weatherAt）；某量读不到即该键未知带缺口。
// at 是地点 id 或位置 struct:pos；位置一律按 zoneAt(pos) 的地点层求（泡内按格求未建），zoneAt 为 null 整组未知。
// 全部是种子 + 时间 + 数据的纯派生，不落状态、不进 saveDigest（卷二十 :462），不缓存（主会话 Q10 甲）。

import { dimOrNull } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { zoneAt } from '../place/zone.mjs';
import { surfaceAt, cellClassAt } from '../place/heightfield.mjs';
import { systemTimeView, calendarFrom, calendarDayIndex, calendarView, dayPartOf } from './calendar.mjs';
import { localPhase, seasonAt, solarTermAt, cellOf, daylightAt } from './season.mjs';
import { loadOf } from '../body/load.mjs';
import { weatherAt } from './weather.mjs';

/** 地点所在的天气单元（season.mjs#cellOf 的出口；季节与天气模型只经本文件引入，路网封路季核对读它）。 */
export const weatherCellOf = cellOf;

// 天气权重式的装配期编译经本文件转出给 rules/load/mount.mjs（季节与天气模型只由本文件 import，门禁 pp_envat_import；S2-T2 修改轮一）。
export { compileWeather } from './weather.mjs';
// 一年 growth 的时间加权均值与当日季节行 seasonAt（rules/place/regrowth.mjs 每日结算只要季节 growth，不要天气六键，envAt 每次都递推天气太贵；季节模型只经本文件转出）。
export { yearMeanGrowth, seasonAt, unconfigured } from './season.mjs';

// env 键（卷二十 §2.7）。
const KEY = Object.freeze({ solarPhase: 'env.solarPhase', season: 'env.season', weather: 'env.weather', daylightMinutes: 'env.daylightMinutes' });
// 天气当日量：env 键 → 当日天气值上的字段（卷二十 §2.7、§4.3.1；字段同 weather.mjs#weatherAt 的 WeatherDay，缺口代号只在 weather.mjs）。
/** @type {ReadonlyArray<Readonly<{key: string, field: 'precipMm' | 'windMps' | 'windDirDeg' | 'cloud' | 'humidity'}>>} */
const WEATHER_QTY = Object.freeze([
  Object.freeze({ key: 'env.precipMm', field: 'precipMm' }),
  Object.freeze({ key: 'env.windMps', field: 'windMps' }),
  Object.freeze({ key: 'env.windDirDeg', field: 'windDirDeg' }),
  Object.freeze({ key: 'env.cloud', field: 'cloud' }),
  Object.freeze({ key: 'env.humidity', field: 'humidity' }),
]);
const POS_DIM = 'pos';
const GAP = Object.freeze({ place: 'zone_unknown', cell: 'weather_cell', subject: 'no_subject', calendar: 'calendar_from', dayStart: 'day_start', dayParts: 'day_parts', elevation: 'surface_unknown', cellClass: 'cellclass_unknown' });

/** @template T @typedef {import('./season.mjs').Fact<T>} Fact */
/** @typedef {import('./weather.mjs').WeatherEngine} EnvEngine */
/** @typedef {import('../body/load.mjs').LoadEngine} LoadEngine */
/** @typedef {import('./calendar.mjs').TimeState} TimeState */
/** @param {readonly string[]} gaps @returns {Fact<null>} */
const unknown = (gaps) => Object.freeze({ known: false, value: null, gaps: Object.freeze([...gaps]) });
/** @template T @param {T} value @returns {Fact<T>} */
const known = (value) => Object.freeze({ known: true, value, gaps: Object.freeze([]) });

/**
 * 天气六键（卷二十 §4.3.1）：地点所在单元、该时刻世界日序的当日天气；状态未知则六键同未知，状态已知而某量为 null 则该键未知、缺口取当日天气值上的缺口。
 * @param {EnvEngine} engine @param {TimeState} state @param {string} place @param {number} minute @returns {Record<string, Fact<unknown>>}
 */
function weatherKeys(engine, state, place, minute) {
  const cell = cellOf(engine, place);
  const w = cell === null ? unknown([GAP.cell]) : weatherAt(engine, state, cell, systemTimeView(engine, minute).day);
  const day = w.known ? w.value : null;
  /** @type {Record<string, Fact<unknown>>} */
  const out = { [KEY.weather]: day !== null ? known(day.state) : unknown(w.gaps) };
  for (const q of WEATHER_QTY) {
    const v = day !== null ? day[q.field] : null;
    out[q.key] = v !== null ? known(v) : unknown(day !== null ? day.gaps : w.gaps);
  }
  return out;
}
/** 地点未知时的天气六键。 @param {readonly string[]} gaps */
const unknownWeather = (gaps) => Object.fromEntries([KEY.weather, ...WEATHER_QTY.map((q) => q.key)].map((k) => [k, unknown(gaps)]));

/**
 * envAt（卷二十 :439）：{<env 键>: Fact}。at 为位置时取 zoneAt(pos) 的地点层；地点未知时各键未知（zone_unknown）。
 * @param {EnvEngine} engine @param {TimeState} state @param {string | object} at @param {number} minute
 * @returns {Readonly<Record<string, Fact<unknown>>>}
 */
export function envAt(engine, state, at, minute) {
  const place = typeof at === 'string' ? at : zoneAt(engine, state, at);
  if (place === null) return Object.freeze({ [KEY.solarPhase]: unknown([GAP.place]), [KEY.season]: unknown([GAP.place]), [KEY.daylightMinutes]: unknown([GAP.place]), ...unknownWeather([GAP.place]) });
  return Object.freeze({
    [KEY.solarPhase]: localPhase(engine, state, place, minute),
    [KEY.season]: seasonAt(engine, state, place, minute),
    [KEY.daylightMinutes]: daylightAt(engine, state, place, minute),
    ...weatherKeys(engine, state, place, minute),
  });
}

/**
 * 主体此刻的位置（pos 维度）；读不到为 null。
 * @param {EnvEngine} engine @param {TimeState} state @param {string} subject
 */
function posOf(engine, state, subject) {
  const fact = dimOrNull(engine, state, kindOfEntity(engine, state, subject), subject, POS_DIM);
  return fact === null ? null : fact.value;
}

/**
 * nowOf（菜单「此刻」，产品原则 一.5、B38；草案 §4 Now 形状）：
 * {minute, day, minuteOfDay, calendar: {id, year, month, day, leap, weekOfMonth} | null, dayPart, season: {id, growth, wetness, warmth} | null, solarTerm, weather,
 *  daylightMinutes, loadRatio, speedFactor, cellClass, elevationM, gaps}。cellClass、elevationM 是本人所在区格的地形类代号与代表地表高（米），只经 heightfield.mjs 求（卷五 §4.3 规则 8、9；S2-G4b1 主会话定字段名）。daylightMinutes 取 envAt 的 env.daylightMinutes（卷二十 :340）；loadRatio、speedFactor 取本人 loadOf 的负重比与速度系数（卷四 §4.6 M-3；S2-R1a 主会话 Q8 甲）。
 * 只给数与代号，显示名交显示层。读不到的项为 null、原因代号进 gaps，不给缺省值。主体为 null（尚无化身）只给系统时间。
 * @param {EnvEngine & LoadEngine} engine @param {TimeState} state @param {string | null} subjectId
 */
export function nowOf(engine, state, subjectId) {
  const minute = clockMinute(engine, state);
  const sys = systemTimeView(engine, minute);
  /** @type {string[]} */
  const gaps = [];
  let calendar = null;
  let dayPart = null;
  let season = null;
  let solarTerm = null;
  /** @type {Readonly<Record<string, unknown>> | null} */
  let weather = null;
  /** @type {number | null} */
  let daylightMinutes = null;
  /** @type {number | null} */
  let loadRatio = null;
  /** @type {number | null} */
  let speedFactor = null;
  /** @type {string | null} */
  let cellClass = null;
  /** @type {number | null} */
  let elevationM = null;
  if (subjectId === null) gaps.push(GAP.subject);
  else {
    const load = loadOf(engine, state, subjectId);
    if (load.ratio.known) loadRatio = load.ratio.value;
    else gaps.push(...load.ratio.gaps);
    if (load.speedFactor.known) speedFactor = load.speedFactor.value;
    else gaps.push(...load.speedFactor.gaps);
    const calId = calendarFrom(engine, state, subjectId);
    if (calId === null) gaps.push(GAP.calendar);
    else {
      const dayIndex = calendarDayIndex(engine, calId, minute);
      if (dayIndex === null) gaps.push(GAP.dayStart);
      else {
        calendar = Object.freeze({ id: calId, ...calendarView(engine, calId, dayIndex) });
        dayPart = dayPartOf(engine, calId, minute);
        if (dayPart === null) gaps.push(GAP.dayParts);
      }
    }
    const pos = posOf(engine, state, subjectId);
    const place = pos === null ? null : zoneAt(engine, state, pos);
    const surface = pos === null ? null : surfaceAt(engine, state, pos);
    if (surface === null) gaps.push(GAP.elevation); else elevationM = surface.heightM;
    cellClass = pos === null ? null : cellClassAt(engine, state, pos);
    if (cellClass === null) gaps.push(GAP.cellClass);
    if (place === null) gaps.push(GAP.place);
    else {
      const env = envAt(engine, state, place, minute);
      const s = env[KEY.season];
      const v = Object(s.value);
      if (s.known) season = Object.freeze({ id: v.season, growth: v.growth, wetness: v.wetness, warmth: v.warmth });
      else gaps.push(...s.gaps);
      const t = solarTermAt(engine, state, place, minute);
      if (t.known) solarTerm = t.value;
      else gaps.push(...t.gaps);
      const w = env[KEY.weather];
      if (w.known) {
        weather = Object.freeze({ state: w.value, ...Object.fromEntries(WEATHER_QTY.map((q) => [q.field, env[q.key].value])) });
        for (const q of WEATHER_QTY) gaps.push(...env[q.key].gaps);
      } else gaps.push(...w.gaps);
      const d = env[KEY.daylightMinutes];
      if (d.known) daylightMinutes = Number(d.value);
      else gaps.push(...d.gaps);
    }
  }
  return Object.freeze({
    minute, day: sys.day, minuteOfDay: sys.minuteOfDay, calendar, dayPart, season, solarTerm, weather, daylightMinutes, loadRatio, speedFactor, cellClass, elevationM,
    gaps: Object.freeze([...new Set(gaps)].sort()),
  });
}
