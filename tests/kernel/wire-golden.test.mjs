// 宿主与引擎各有一份 wire-v1 校验器。两端用同一份原文向量对拍，Rust 侧在 engine-rs/src/wire.rs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRouterCaps, codeOf } from '../../tools/host/transport/router.mjs';

const json = (/** @type {string} */ path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const wire = json('../../world/schema/wire-v1.json');
/** @type {Array<{name: string, schema: string, raw: string, valid: boolean}>} */
const rows = json('../support/wire-v1-golden.json');
const { requestCap } = createRouterCaps({ post() {} });

test('宿主校验器逐条符合共享向量', () => {
  const wrong = rows.filter(({ schema, raw, valid }) => {
    let got = true;
    try { requestCap.narrow(wire, schema, raw); }
    catch (error) {
      if (codeOf(error) !== 'E-WIRE-ENVELOPE') throw error;
      got = false;
    }
    return got !== valid;
  });
  assert.deepEqual(wrong.map(row => row.name), []);
});
