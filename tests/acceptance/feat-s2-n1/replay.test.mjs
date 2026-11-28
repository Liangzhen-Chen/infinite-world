// S2-N1 黑盒验收 10：复演一致（卷二十七 :740 复演，草案 §5 第 10 条）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-n1。
// 经 index.mjs#init 的 world 与存读档薄壳取证，不 mock 内核与入口。第 12 条（零 mock 冒烟）归写码方，不在本文件。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './support.mjs';

after(S.cleanup);

const MPD = S.MINUTES_PER_DAY;

test('10. 复演一致（卷二十七 :740）：开局→等 2 天→存槽→读档复演→再等 1 天，与开局→一次等 3 天，state 逐位相同；读档前后 saveDigest 逐字节相同', async () => {
  const A = await S.startAt();
  await S.advanceBy(A.world, 2 * MPD);
  const { saved, replayed } = await S.reloadFromSlot(A.world, A.saveRoot);
  assert.equal(replayed.saveDigest, saved.saveDigest, '读档复演的 saveDigest 应与存档前逐字节相同');
  await S.advanceBy(replayed, MPD);

  const B = await S.startAt();
  await S.advanceBy(B.world, 3 * MPD);
  assert.equal(S.stateJson(replayed.state), S.stateJson(B.world.state), '分两段（中间存读）与一次推进的 state 应逐位相同');
  assert.equal(replayed.save(0).saveDigest, B.world.save(0).saveDigest, '两路 saveDigest 应相同');
});
