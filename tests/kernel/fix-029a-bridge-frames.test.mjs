import test from 'node:test';
import assert from 'node:assert/strict';
import { frames } from '../../engine-rs/bridge.mjs';

const reply = (/** @type {number} */ id) => JSON.stringify({ jsonrpc: '2.0', id, result: { result: 'ok', n: id } });

test('029a 桥接按换行切帧：半行等下一块，粘在一起的多行按序逐行交出', () => {
  /** @type {string[]} */
  const seen = [];
  const lines = frames(line => { seen.push(line); });
  const [a, b, c] = [reply(1), reply(2), reply(3)];
  lines.push(a.slice(0, 7));
  assert.deepEqual(seen, [], '没收到换行前不交出半行');
  lines.push(a.slice(7, 20));
  assert.deepEqual(seen, []);
  lines.push(a.slice(20) + '\n' + b + '\n' + c.slice(0, 5));
  assert.deepEqual(seen, [a, b], '一块里含一行半：完整的两行按序交出，剩下的半行留着');
  lines.push(c.slice(5) + '\n');
  assert.deepEqual(seen, [a, b, c]);
  // 换行单独成块到达也照样切出。
  const wide = JSON.stringify({ jsonrpc: '2.0', id: 4, result: { label: '汉字' } });
  lines.push(wide);
  lines.push('\n');
  assert.deepEqual(seen.at(-1), wide);
  assert.deepEqual(seen.map(line => JSON.parse(line).id), [1, 2, 3, 4]);
});

test('029a 某行处理出错时立刻抛出，同块后面的行不再交出；清空后不残留半行', () => {
  /** @type {string[]} */
  const seen = [];
  const lines = frames(line => {
    if (JSON.parse(line).id !== seen.length + 1) throw Error('意外的响应帧');
    seen.push(line);
  });
  assert.throws(() => lines.push(reply(1) + '\n' + reply(9) + '\n' + reply(2) + '\n'), /意外的响应帧/);
  assert.deepEqual(seen, [reply(1)], '多出的帧之后的行不得被认领');

  /** @type {string[]} */
  const fresh = [];
  const reset = frames(line => { fresh.push(line); });
  reset.push(reply(5).slice(0, 10));
  reset.clear();
  reset.push(reply(6) + '\n');
  assert.deepEqual(fresh, [reply(6)], '连接作废时丢掉的半行不能拼到之后的数据上');
});
