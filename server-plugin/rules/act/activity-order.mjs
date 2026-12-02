// 同一分钟到期的几件活动谁先落账（ALIVE-1；总纲 2.6 统一五段抽取键）：按 (世界种子, 流, 行动者, 到期时刻, 抽取点) 的散列升序。
// 不按 id 排：否则抢最后一点东西时 id 小的总占先。只读，不写状态。
import { readPath } from '../../kernel/storage.mjs';
import { seedKeyHex } from '../gen/sample.mjs';

/**
 * @param {import('../gen/sample.mjs').SampleEngine & {P: Readonly<Record<string, (...args: string[]) => import('../../kernel/types.d.ts').StatePath<string>>>}} engine
 * @param {object} state @param {string} subject @param {number} minute @returns {string}
 */
export function activityTie(engine, state, subject, minute) {
  return seedKeyHex('activity', 'activity_tie', engine, Number(readPath(state, engine.P.genesis_worldSeed())), subject, minute);
}
