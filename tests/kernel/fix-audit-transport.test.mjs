// 传输层三项修复的回归单测（审计 6 个 bug 之三项）：① 回应出门前按 reply-result-v1 核（wire-v1.json 补全真实输出的字段）；
// ② 读档换局后存档两路与 menu 路由用同一个可变会话（不留旧引用）；③ 请求体读流时按字节限长，超限立刻拒、停读、关连接。
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { express } from '../support/express.mjs';
import { startHost, view, act, saveAt, loadAt, exportAt, unpack } from '../support/wire-host.mjs';
import { testTempRoot } from '../support/temp-root.mjs';
import { createRouterCaps } from '../../tools/host/transport/router.mjs';

const WIRE = JSON.parse(readFileSync(new URL('../../world/schema/wire-v1.json', import.meta.url), 'utf8'));
const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

// 真实桥接初始化按世界配置安装字节常量。
before(async () => {
  const host = await startHost({saveRoot:testTempRoot('fat-boot')});
  await host.close();
});

/** 一个真 Router 上挂 menu 探针路由，合同指向真实 wire。handler 收 (raw, reply, replyCap)。 */
async function probe(/** @type {(raw: unknown, reply: object, caps: any) => unknown} */ handler, /** @type {{maxBodyBytes?: number, json?: boolean, onContract?: () => void}} */ o = {}) {
  const router = express.Router();
  const caps = createRouterCaps(router);
  const wire = WIRE;
  caps.requestCap.on('menu', (/** @type {unknown} */ raw, /** @type {object} */ reply) => handler(raw, reply, caps), () => { o.onContract?.(); return { wire, maxBodyBytes: o.maxBodyBytes ?? 1e9 }; });
  const app = express();
  if (o.json) app.use(express.json({ limit: '64mb' }));
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = /** @type {any} */ (server.address()).port;
  return { port, base: `http://127.0.0.1:${port}`, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r(undefined)); }) };
}
const postJson = async (/** @type {string} */ base, /** @type {string} */ text) => {
  const res = await fetch(`${base}/menu`, { method: 'POST', body: text });
  const body = await res.text();
  let json = null;
  try { json = JSON.parse(body); } catch { /* 非 JSON */ }
  return { status: res.status, text: body, json };
};

test('合同指向真 wire 的真 Router：带未声明字段的回应（顶层、嵌套）发不出去，客户端收到 error + E-WIRE-ENVELOPE，句柄未用掉', async () => {
  let contractCalls = 0;
  /** @type {string[]} */
  const log = [];
  const results = [
    { result: 'ok', leakTop: 'SECRET-TOP' },
    { result: 'ok', save: { slot: 0, clockMinute: 1, leakNested: 'SECRET-NESTED' } },
    { result: 'ok', events: { from: 1, to: 1 } },
  ];
  let n = 0;
  const h = await probe((_raw, reply, caps) => {
    const result = results[n++];
    try { caps.replyCap.postReply(reply, result); log.push('sent'); } catch (e) { log.push(/** @type {any} */ (e).code); throw e; }
  }, { onContract: () => { contractCalls += 1; } });
  try {
    for (const leak of ['SECRET-TOP', 'SECRET-NESTED']) {
      const r = await postJson(h.base, '{}');
      assert.deepEqual(r.json, { result: 'error', code: 'E-WIRE-ENVELOPE' });
      assert.ok(!r.text.includes(leak), '未声明字段的内容不得出现在响应里');
    }
    assert.deepEqual(log, ['E-WIRE-ENVELOPE', 'E-WIRE-ENVELOPE']);
    // 合法回应照常发出；合同每次请求取两次（读体前一次定读体上限，读完体后一次定回包用的合同，李白 12-06 裁定 E1）。
    assert.deepEqual((await postJson(h.base, '{}')).json, { result: 'ok', events: { from: 1, to: 1 } });
    assert.equal(contractCalls, 6, '合同每次请求调两次：读体前、读体后');
  } finally { await h.close(); }
});

test('核回应不动一次一用：坏回应被拒后同一句柄还能发好回应，发出后再用仍 E-WIRE-REPLY', async () => {
  /** @type {string[]} */
  const seen = [];
  const h = await probe((_raw, reply, caps) => {
    try { caps.replyCap.postReply(reply, { result: 'ok', bogus: 1 }); } catch (e) { seen.push(/** @type {any} */ (e).code); }
    caps.replyCap.postReply(reply, { result: 'ok' });
    try { caps.replyCap.postReply(reply, { result: 'ok' }); } catch (e) { seen.push(/** @type {any} */ (e).code); }
  });
  try {
    assert.deepEqual((await postJson(h.base, '{}')).json, { result: 'ok' });
    assert.deepEqual(seen, ['E-WIRE-ENVELOPE', 'E-WIRE-REPLY']);
  } finally { await h.close(); }
});

// ===================== ③ 请求体读流限长 =====================

/** 发 chunked 请求：parts 逐块写（块间让出事件循环），end 为真才结束请求。返回响应（含头、文本、socket）。 */
function chunkedPost(/** @type {number} */ port, /** @type {Array<string | Uint8Array>} */ parts, /** @type {boolean} */ end) {
  return new Promise((resolve, reject) => {
    let got = false;
    // 客户端明说 keep-alive（不能用 agent:false，它会替我们发 Connection: close，掩盖服务端不带该头的错）。
    const req = http.request({ host: '127.0.0.1', port, path: '/menu', method: 'POST', agent: new http.Agent({ keepAlive: true }), headers: { 'transfer-encoding': 'chunked', connection: 'keep-alive' } }, (res) => {
      got = true;
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { text += c; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text, socket: res.socket, req }));
    });
    req.on('error', (e) => { if (!got) reject(e); });
    (async () => {
      for (const p of parts) { req.write(p); await sleep(30); }
      if (end) req.end();
    })();
  });
}
const BYTES = (/** @type {string} */ s) => new TextEncoder().encode(s).length;

test('流式读体：分块累计超限后客户端不再发也不 end，仍很快收到 rejected + E-SAVE-IMPORT-SIZE，处理函数没执行，连接随回应关闭', async () => {
  let calls = 0;
  const h = await probe((_raw, reply, caps) => { calls += 1; caps.replyCap.postReply(reply, { result: 'ok' }); }, { maxBodyBytes: 100 });
  try {
    const t0 = Date.now();
    const r = /** @type {any} */ (await Promise.race([
      chunkedPost(h.port, ['{"a":"' + 'x'.repeat(50), 'x'.repeat(60)], false),
      sleep(5000).then(() => { throw new Error('超限后 5 秒仍无回应：不是读流时拒绝'); }),
    ]));
    assert.ok(Date.now() - t0 < 4000);
    assert.deepEqual(JSON.parse(r.text), { result: 'rejected', code: 'E-SAVE-IMPORT-SIZE' });
    assert.equal(r.headers.connection, 'close', '回应应带 Connection: close');
    assert.equal(calls, 0, '处理函数不能被调用');
    // 连接确实关闭：我们没 end、没 destroy，服务端发完回应后自己关。
    if (!r.socket.destroyed) await Promise.race([once(r.socket, 'close'), sleep(3000).then(() => { throw new Error('连接 3 秒内未关闭'); })]);
    assert.ok(r.socket.destroyed, '客户端连接应已关闭');
    r.req.destroy();
  } finally { await h.close(); }
});

test('限长边界：刚好等于上限放行，多一个字节拒绝；中文按字节计，含一个字符被拆在两块之间（流式与宿主已解析 req.body 两条路都测）', async () => {
  const body = JSON.stringify({ a: '中文测试x' });
  const size = BYTES(body);
  const bytes = new TextEncoder().encode(body);
  const cut = bytes.indexOf(0xe4) + 2; // 第一个汉字（3 字节）的中间
  const parts = [bytes.slice(0, cut), bytes.slice(cut)];
  // 拒绝形态：发出的是 events 之类的 ok；放行时处理函数收到的原文就是请求体原文。
  for (const parsed of [false, true]) {
    for (const [limit, pass] of [[size, true], [size - 1, false]]) {
      /** @type {unknown[]} */
      const got = [];
      const h = await probe((raw, reply, caps) => { got.push(raw); caps.replyCap.postReply(reply, { result: 'ok', advancedMinutes: BYTES(String(raw)) }); }, { maxBodyBytes: /** @type {number} */ (limit), json: parsed });
      try {
        const label = `${parsed ? '已解析 req.body' : '流式'} 上限 ${limit}`;
        const r = parsed
          ? await (async () => { const res = await fetch(`${h.base}/menu`, { method: 'POST', headers: { 'content-type': 'application/json' }, body }); return JSON.parse(await res.text()); })()
          : JSON.parse(/** @type {any} */ (await chunkedPost(h.port, parts, true)).text);
        if (pass) {
          assert.deepEqual(r, { result: 'ok', advancedMinutes: size }, label);
          assert.equal(got.length, 1, label);
        } else {
          assert.deepEqual(r, { result: 'rejected', code: 'E-SAVE-IMPORT-SIZE' }, label);
          assert.equal(got.length, 0, `${label}：处理函数不能被调用`);
        }
      } finally { await h.close(); }
    }
  }
});

test('上限不是有效数（NaN）时一律拒收，不当成不限（流式与已解析 req.body 都拒，处理函数不执行）', async () => {
  for (const json of [false, true]) {
    let calls = 0;
    const h = await probe((_raw, reply, caps) => { calls += 1; caps.replyCap.postReply(reply, { result: 'ok' }); }, { maxBodyBytes: NaN, json });
    try {
      const res = await fetch(`${h.base}/menu`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"a":1}' });
      assert.deepEqual(JSON.parse(await res.text()), { result: 'rejected', code: 'E-SAVE-IMPORT-SIZE' }, `json=${json}`);
      assert.equal(calls, 0);
    } finally { await h.close(); }
  }
});

test('空请求体也核上限：上限是 NaN 时流式与已解析两条路都拒、处理函数不执行；上限是有效数时流式空体照常交给处理函数', async () => {
  for (const [limit, json, pass] of /** @type {Array<[number, boolean, boolean]>} */ ([[NaN, false, false], [NaN, true, false], [0, false, true], [100, false, true]])) {
    /** @type {unknown[]} */
    const got = [];
    const h = await probe((raw, reply, caps) => { got.push(raw); caps.replyCap.postReply(reply, { result: 'ok' }); }, { maxBodyBytes: limit, json });
    try {
      const res = await fetch(`${h.base}/menu`, { method: 'POST' });
      const label = `上限 ${limit} json=${json}`;
      assert.deepEqual(JSON.parse(await res.text()), pass ? { result: 'ok' } : { result: 'rejected', code: 'E-SAVE-IMPORT-SIZE' }, label);
      assert.deepEqual(got, pass ? [''] : [], label);
    } finally { await h.close(); }
  }
});

// ===================== ② 读档后不留旧引用 =====================

const slotState = (/** @type {any} */ pkg) => pkg.shards[pkg.manifest.shardDigests.state];

test('真实 HTTP：开局存槽 0 → 推进改状态 → 读槽 0 → 当前局存槽 1 → 导出槽 1，与槽 0 的摘要、时钟、state 一致，与推进后的不同', async () => {
  const h = await startHost({ saveRoot: testTempRoot('fat-load') });
  try {
    assert.equal((await saveAt(h.base, 0)).json.result, 'ok');
    assert.equal((await act(h.base, 'act_choose_origin', { species: 0, origin: 0, place: 0, lodge: 0 })).json.result, 'ok');
    assert.equal((await act(h.base, 'act_wait', {}, { minutes: 30 })).json.result, 'ok');
    assert.equal((await saveAt(h.base, 2)).json.result, 'ok');
    assert.notEqual((await view(h.base)).json.self, null, '推进后有化身');
    assert.equal((await loadAt(h.base, 0)).json.result, 'ok');
    assert.equal((await view(h.base)).json.self, null, '读档后回到开局：尚无化身');
    assert.equal((await saveAt(h.base, 1)).json.result, 'ok');
    const slot0 = unpack((await exportAt(h.base, 0)).buf);
    const slot1 = unpack((await exportAt(h.base, 1)).buf);
    const advanced = unpack((await exportAt(h.base, 2)).buf);
    assert.equal(slot1.manifest.shardDigests.state, slot0.manifest.shardDigests.state);
    assert.equal(slot1.manifest.clockMinute, slot0.manifest.clockMinute);
    assert.equal(slotState(slot1), slotState(slot0));
    assert.notEqual(slot1.manifest.shardDigests.state, advanced.manifest.shardDigests.state);
    assert.equal(advanced.manifest.clockMinute, slot0.manifest.clockMinute + 30);
    assert.notEqual(slotState(slot1), slotState(advanced));
  } finally { await h.close(); }
});

test('读体期间换局：回包按读完体之后取的合同，不用读体前取的旧合同', async () => {
  // 读体要等网络：体收完之前只取过读体前那一次合同，收完后再取一次，入口处理看到的是第二次之后的状态（破坏试验：删掉读体后重取，两处断言都红）。
  let calls = 0;
  let handlerSawCalls = -1;
  const h = await probe((_raw, reply, caps) => { handlerSawCalls = calls; caps.replyCap.postReply(reply, { result: 'ok' }); }, { onContract: () => { calls += 1; } });
  try {
    const url = new URL('/menu', h.base);
    const req = http.request(url, { method: 'POST', headers: { 'content-length': '2' } });
    const done = once(req, 'response');
    req.write('{');
    await sleep(150);
    assert.equal(calls, 1, '体还没收完，只取过读体前那一次合同');
    req.end('}');
    const [res] = await done;
    res.resume();
    await once(res, 'end');
    assert.equal(calls, 2);
    assert.equal(handlerSawCalls, 2, '入口处理时读体后的合同已取过');
  } finally { await h.close(); }
});
