// 单位整数比公共入口（rules/load/registry.mjs#unitMultiple）的分母守卫：分母单位的 si 为 0 时不做除法，调用方按自己的错误码拒。真实开局后只在世界数据副本里改。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { unitMultiple } from '../../server-plugin/rules/load/registry.mjs';
import { minutesPerDay } from '../../server-plugin/rules/time_env/calendar.mjs';
import { KernelError } from '../../server-plugin/kernel/errors.mjs';
import { bootRaw } from '../support/raw-boot.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';

const ROOT = testTempRoot('unit-multiple-');
after(() => removeTempRoot(ROOT));
const g = bootRaw(() => {}, ROOT);

/** 引擎换一份世界数据副本，时钟单位（分钟）的 si 改成 si。 */
function engineWith(si) {
  const docData = structuredClone(g.engine.docData);
  Object(docData).unitsDoc.units.find((u) => u.id === 'minute').si = si;
  return { ...g.engine, docData };
}

test('好数据：一日合 1440 分钟', () => {
  const engine = engineWith(60);
  assert.equal(unitMultiple(engine.docData, 'day', 'minute'), 1440);
  assert.equal(minutesPerDay(engine), 1440);
});

test('分母单位为 0：入口给 null，历法抛 E-DIM-UNIT-UNKNOWN', () => {
  const engine = engineWith(0);
  assert.equal(unitMultiple(engine.docData, 'day', 'minute'), null);
  assert.throws(() => minutesPerDay(engine), (e) => e instanceof KernelError && e.code === 'E-DIM-UNIT-UNKNOWN');
});
