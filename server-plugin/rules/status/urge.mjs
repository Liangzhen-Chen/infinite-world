// 个体多早响应身体信号（ALIVE-1；总纲 5.2 第二层，v1 只有这一个连续倾向）。只读，不写状态。
// 感知点 = 倾向 × 该需要状态行第一档的下界；倾向按五段抽取键从 rules.health.response 的区间连续抽一次（对象是本人，时刻取第 0 日），不分人格类型，同一个人始终同一个值。
// 区间下界是可感知刺激的下界，不是调参：没有它，抽到接近 0 的人会每隔几分钟就觉得渴。依据写在该规则的 basis。
import { dimInputsOf } from '../../kernel/dimensions.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { readPath } from '../../kernel/storage.mjs';
import { fixedUnits8, fixedMultiply8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { drawByKey } from '../gen/sample.mjs';
import { stageFloors8 } from './status.mjs';

/** 本文件读的 engine 字段。 @typedef {import('./need.mjs').NeedEngine & import('../gen/sample.mjs').SampleEngine} UrgeEngine */

const TENDENCY_MEMO = 'rules/status/urge.mjs#responseTendency';

/** 本人的响应倾向（区间内一个连续值）。 @param {UrgeEngine} engine @param {object} state @param {string} id @returns {number} */
export function responseTendency(engine, state, id) {
  const { P } = engine;
  // 同一个人始终同一个值（只取决于世界种子与第 0 日时刻），记住免得每次重算散列。
  return stateMemo(state, engine, [TENDENCY_MEMO, id], () => {
    const { min, max } = Object(ruleValue(engine.docData, 'health', 'response'));
    return Number(drawByKey('response', 'response_tendency', engine, Number(readPath(state, P.genesis_worldSeed())), id, Number(readPath(state, P.genesis_genesisMinute())), { dist: 'uniform', min, max }));
  }, [[P.genesis_worldSeed().segs[0]]]);
}

/**
 * 一条需要的感知点（10⁸）：醒着时严重度到了这里才会觉得要去管它。状态行没有档即 null。睡着时不看它（见 stageMarks8）。
 * @param {UrgeEngine} engine @param {object} state @param {string} id @param {import('./need.mjs').NeedRow} row @returns {bigint | null}
 */
export function perceivedAt8(engine, state, id, row) {
  const floors = stageFloors8(engine, state, row.status);
  return floors.length === 0 ? null : fixedMultiply8(fixedUnits8(responseTendency(engine, state, id)), floors[0]);
}

/**
 * 一条需要在身体上变重的各点（升序，10⁸）：状态行各档下界与致死点，人人一样。睡着时只有到了下一个这样的点才会醒。
 * @param {UrgeEngine} engine @param {object} state @param {import('./need.mjs').NeedRow} row @returns {ReadonlyArray<bigint>}
 */
export function stageMarks8(engine, state, row) {
  return stateMemo(state, engine, [MARKS_MEMO, row.lethal8], () => Object.freeze([...new Set([...stageFloors8(engine, state, row.status), ...(row.lethal8 === null ? [] : [row.lethal8])])]
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))), dimInputsOf(Object(engine), row.status));
}
const MARKS_MEMO = 'rules/status/urge.mjs#stageMarks8';
