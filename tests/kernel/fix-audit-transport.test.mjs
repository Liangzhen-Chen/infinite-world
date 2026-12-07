// 传输层三项修复的回归单测（审计 6 个 bug 之三项）：① 回应出门前按 reply-result-v1 核（wire-v1.json 补全真实输出的字段）；
// ② 读档换局后存档两路与 menu 路由用同一个可变会话（不留旧引用）；③ 请求体读流时按字节限长，超限立刻拒、停读、关连接。
// 全程真 express 宿主 + 真 init / mountKernel，不 mock。期望按规则手算或先造好前提；上限只经 contract 改小，不改生产数据。写码方自补，不作验收依据。
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { express } from '../support/express.mjs';
import { startHost, post, view, act, saveAt, loadAt, exportAt, importAt, unpack, tamperShardBytes } from '../support/wire-host.mjs';
import { testTempRoot } from '../support/temp-root.mjs';
import * as plugin from '../../server-plugin/index.mjs';
import { mountKernel } from '../../server-plugin/rules/load/mount.mjs';
import { createRouterCaps } from '../../server-plugin/rules/transport/router-caps.mjs';
import { mountMenuEntry } from '../../server-plugin/rules/transport/menu-entry.mjs';
import { mountSaveRoutes, slotPaths } from '../../server-plugin/kernel/save.mjs';
import { checkValue } from '../../server-plugin/kernel/validate/types.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';

const WIRE = JSON.parse(readFileSync(new URL('../../world/schema/wire-v1.json', import.meta.url), 'utf8'));
const BAKES = Object.freeze({ grid: JSON.parse(readFileSync(new URL('../../world/bake/grid-w0.json', import.meta.url), 'utf8')) });
const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** 本测试自己的 schema 核对（独立于生产的 postReply）：直接用 kernel 的 checkValue 按 wire 文档里的 reply-result-v1 核一份 JSON，返回错误列表。 */
function replyErrors(/** @type {unknown} */ json) {
  const index = new Map();
  for (const [family, values] of Object.entries(WIRE.enums)) for (const v of /** @type {string[]} */ (values)) index.set(v, { family });
  const env = { vocab: { families: new Set(Object.keys(WIRE.enums)), index } };
  /** @type {unknown[]} */
  const errs = [];
  checkValue(WIRE.schemas['reply-result-v1'], json, env, { path: '' }, (/** @type {unknown} */ e) => errs.push(e));
  return errs;
}
/** 断言一个响应是合 schema 的 ReplyResult JSON，并返回它。 */
function validReply(/** @type {string} */ label, /** @type {{status?: number, json: any, text: string}} */ r) {
  assert.notEqual(r.json, null, `${label}: 响应不是 JSON：${r.text.slice(0, 200)}`);
  assert.deepEqual(replyErrors(r.json), [], `${label}: 响应不合 reply-result-v1`);
  return r.json;
}

// utf8Length 的字节常数在 mountKernel 时装入，先真开一局；wire 取这一局的 doc_data。
/** @type {any} */
let WORLD;
before(async () => { WORLD = await plugin.init(express.Router(), { saveRoot: testTempRoot('fat-boot') }); });

// ===================== ① 回应按 reply-result-v1 核 =====================

test('真实宿主全流程：每个 JSON 响应都合 reply-result-v1（开局前后 view、成功与被拒的 act、save、load、report、导入）', async () => {
  const h = await startHost({ plugin, saveRoot: testTempRoot('fat-schema') });
  try {
    const v0 = validReply('开局 view', await view(h.base));
    assert.equal(v0.here, null, '尚无化身 here 为 null');
    assert.equal(v0.self, null, '尚无化身 self 为 null');
    assert.notEqual(v0.now, null, '尚无化身也有系统时间 now');
    // 选一个出身条目写了 startingSkills 的来历（期望从世界数据副本推，不写死下标）。
    const dd = h.world.engine.docData;
    const personRows = dd.dimensionDocs.find((/** @type {any} */ d) => d.kind === 'person').rows;
    const origins = dd.vocabDoc.families.origin.entries;
    const offered = v0.menu.find((/** @type {any} */ m) => m.act === 'act_choose_origin').slots.origin;
    const originIdx = offered.findIndex((/** @type {string} */ id) => Object.keys(origins[personRows[id].origin].startingSkills ?? {}).length > 0);
    assert.ok(originIdx >= 0, '世界数据里应有带起始技能的来历');
    const made = validReply('选来历', await act(h.base, 'act_choose_origin', { species: 0, origin: originIdx, place: 0, lodge: 0 }));
    assert.equal(made.result, 'ok');
    const v1 = validReply('建角后 view', await view(h.base));
    assert.notEqual(v1.here, null, '建角后 here 不为 null');
    assert.notEqual(v1.now, null, '建角后 now 不为 null');
    assert.notEqual(v1.self, null, '建角后 self 不为 null');
    assert.ok(v1.here.circle !== undefined, '出生聚落有现役法阵：here 应带 circle {holder, host, tier}');
    assert.ok(v1.self.skills.length > 0, '带起始技能的来历：self.skills 非空');
    assert.ok(v1.now.weather !== null && typeof v1.now.weather.state === 'string', 'now.weather 应是带 state 的天气');
    // 自检：核对器不是空转——在真实输出上加一个未声明字段（顶层、嵌套各一次）必报错。
    assert.ok(replyErrors({ ...v1, bogus: 1 }).length > 0, '顶层未声明字段应被核出');
    assert.ok(replyErrors({ ...v1, here: { ...v1.here, circle: { ...v1.here.circle, bogus: 1 } } }).length > 0, '嵌套未声明字段应被核出');

    const ok = validReply('成功的 act', await act(h.base, 'act_wait', {}, { minutes: 30 }));
    assert.equal(ok.result, 'ok');
    const rej = validReply('被拒的 act', await act(h.base, 'act_wait', {}, { minutes: 0 }));
    assert.equal(rej.result, 'rejected');
    assert.equal(validReply('save', await saveAt(h.base, 1)).result, 'ok');
    assert.equal(validReply('load', await loadAt(h.base, 1)).result, 'ok');
    assert.equal(validReply('读空槽', await loadAt(h.base, 7)).result, 'rejected');
    const rep = validReply('report', await post(h.base, 'menu', { payload: 'report', code: 'E-SAVE-EMPTY', fields: { slot: 1 } }));
    assert.equal(rep.result, 'received');
    const exp = await exportAt(h.base, 1);
    assert.equal(exp.wireBody, 'bytes');
    assert.equal(validReply('导入', await importAt(h.base, 3, exp.buf)).result, 'ok');
    assert.equal(validReply('导入被拒', await importAt(h.base, 4, tamperShardBytes(exp.buf))).result, 'rejected');
    const v2 = validReply('读档后 view', await view(h.base));
    assert.notEqual(v2.self, null);
  } finally { await h.close(); }
});

/** 一个真 Router 上挂 menu 探针路由，合同指向真实 wire。handler 收 (raw, reply, replyCap)。 */
async function probe(/** @type {(raw: unknown, reply: object, caps: any) => unknown} */ handler, /** @type {{maxBodyBytes?: number, json?: boolean, onContract?: () => void}} */ o = {}) {
  const router = express.Router();
  const caps = createRouterCaps(router);
  const wire = WORLD.engine.docData.wire;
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

test('生产路由都带合同：把 rules.host.saveImportMaxBytes 在世界数据副本里改小，menu、save_import 在读体阶段即拒（走真 mountMenuEntry 与 mountSaveRoutes）', async () => {
  const limit = 64;
  const raw = readWorldCopy(limit);
  const caps = capsAt(testTempRoot('fat-limit'));
  const world = mountKernel(raw, caps);
  const router = express.Router();
  const { requestCap, replyCap } = createRouterCaps(router);
  const session = { world, caps };
  mountMenuEntry(requestCap, replyCap, session);
  mountSaveRoutes(requestCap, replyCap, { get engine() { return session.world.engine; } });
  const app = express();
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
  try {
    const big = JSON.stringify({ payload: 'ui', command: 'view', panel: 'p'.repeat(40), subject: 's'.repeat(40) });
    assert.ok(BYTES(big) > limit);
    for (const route of ['menu', 'save_import', 'save_export']) {
      const res = await fetch(`${base}/${route}`, { method: 'POST', body: big });
      assert.deepEqual(JSON.parse(await res.text()), { result: 'rejected', code: 'E-SAVE-IMPORT-SIZE' }, route);
    }
    const small = await fetch(`${base}/menu`, { method: 'POST', body: JSON.stringify({ payload: 'ui', command: 'view' }) });
    assert.equal(JSON.parse(await small.text()).result, 'ok', '不超限照常');
  } finally { server.closeAllConnections?.(); await new Promise((r) => server.close(r)); }
});

// ===================== ② 读档后不留旧引用 =====================

const slotState = (/** @type {any} */ pkg) => pkg.shards[pkg.manifest.shardDigests.doc_state];

test('真实 HTTP：开局存槽 0 → 推进改状态 → 读槽 0 → 当前局存槽 1 → 导出槽 1，与槽 0 的摘要、时钟、doc_state 一致，与推进后的不同', async () => {
  const h = await startHost({ plugin, saveRoot: testTempRoot('fat-load') });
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
    assert.equal(slot1.manifest.saveDigest, slot0.manifest.saveDigest);
    assert.equal(slot1.manifest.clockMinute, slot0.manifest.clockMinute);
    assert.equal(slotState(slot1), slotState(slot0));
    assert.notEqual(slot1.manifest.saveDigest, advanced.manifest.saveDigest);
    assert.equal(advanced.manifest.clockMinute, slot0.manifest.clockMinute + 30);
    assert.notEqual(slotState(slot1), slotState(advanced));
  } finally { await h.close(); }
});

/** 两局真实装配（init，各自的 saveRoot），各存槽 0，内容不同：局 2 先选来历再存。 */
async function twoWorlds() {
  const w1 = await plugin.init(express.Router(), { saveRoot: testTempRoot('fat-w1') });
  const w2 = await plugin.init(express.Router(), { saveRoot: testTempRoot('fat-w2') });
  assert.equal(w2.act({ act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 }, numbers: {} }).ok, true);
  w1.save(0);
  w2.save(0);
  return [w1, w2];
}
async function saveHost(/** @type {(requestCap: any, replyCap: any) => void} */ mount) {
  const router = express.Router();
  const { requestCap, replyCap } = createRouterCaps(router);
  mount(requestCap, replyCap);
  const app = express();
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
  const post = async (/** @type {string} */ route, /** @type {unknown} */ body) => {
    const res = await fetch(`${base}/${route}`, { method: 'POST', body: JSON.stringify(body) });
    const buf = new Uint8Array(await res.arrayBuffer());
    return { wireBody: res.headers.get('wire_body'), buf, json: res.headers.get('wire_body') === 'bytes' ? null : JSON.parse(new TextDecoder().decode(buf)) };
  };
  return { post, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r(undefined)); }) };
}

test('mountSaveRoutes 每次请求读当前 engine：来源对象从第一局换成第二局后，导出读第二局目录、导入写第二局目录（提前解构则红）', async () => {
  const [w1, w2] = await twoWorlds();
  const source = { cur: w1 };
  const h = await saveHost((requestCap, replyCap) => mountSaveRoutes(requestCap, replyCap, { get engine() { return source.cur.engine; } }));
  try {
    const d1 = unpack((await h.post('save_export', { slot: 0 })).buf).manifest.saveDigest;
    assert.equal(d1, w1.save(0).saveDigest);
    source.cur = w2;
    const e2 = await h.post('save_export', { slot: 0 });
    assert.equal(e2.wireBody, 'bytes');
    const d2 = unpack(e2.buf).manifest.saveDigest;
    assert.equal(d2, w2.save(0).saveDigest, '换局后导出应读到第二局目录里的内容');
    assert.notEqual(d2, d1, '前提：两局槽 0 内容不同');
    // 导入：把第一局的包导进槽 4，只应落在第二局目录。
    const pkg = (await h.post('save_export', { slot: 0 })).buf;
    const imp = await h.post('save_import', { slot: 4, bytes: Buffer.from(pkg).toString('base64') });
    assert.deepEqual(imp.json.result, 'ok');
    assert.ok(existsSync(slotPaths(w2.engine, 4).current), '导入应写进第二局目录');
    assert.ok(!existsSync(slotPaths(w1.engine, 4).current), '不得写进第一局目录');
  } finally { await h.close(); }
});

test('同一个会话对象：menu 读档换局改的就是交入的 session.world，存档两路随之读新局（两处各自留旧引用都会红）', async () => {
  // 会话的 caps 另指一个存档根：读档复演出的新局落在根 B，旧局在根 A；前提造好后，只有「读 session.world 当前 engine」的路径才看得到根 B。
  const rootA = testTempRoot('fat-sa');
  const rootB = testTempRoot('fat-sb');
  const world = mountKernel(readWorldCopy(), capsAt(rootA));
  const session = { world, caps: capsAt(rootB) };
  const h = await saveHost((requestCap, replyCap) => {
    mountMenuEntry(requestCap, replyCap, session);
    mountSaveRoutes(requestCap, replyCap, { get engine() { return session.world.engine; } });
  });
  try {
    assert.equal((await h.post('menu', { payload: 'act', save: 'save', saveSlot: 0 })).json.result, 'ok');
    assert.equal((await h.post('save_export', { slot: 0 })).wireBody, 'bytes', '换局前读根 A');
    assert.equal((await h.post('menu', { payload: 'act', save: 'load', saveSlot: 0 })).json.result, 'ok');
    assert.notEqual(session.world, world, 'menu 读档应改交入的 session.world');
    assert.deepEqual((await h.post('save_export', { slot: 0 })).json, { result: 'rejected', code: 'E-SAVE-EMPTY' }, '换局后存档两路读新局（根 B 尚无槽 0）');
    assert.equal((await h.post('menu', { payload: 'act', save: 'save', saveSlot: 1 })).json.result, 'ok');
    assert.equal((await h.post('save_export', { slot: 1 })).wireBody, 'bytes', '新局存的槽 1 导得出');
    assert.ok(existsSync(slotPaths(session.world.engine, 1).current) && !existsSync(slotPaths(world.engine, 1).current), '槽 1 落在根 B，不在根 A');
  } finally { await h.close(); }
});

// ---------- 装配夹具（与 index.mjs 同口径）----------
function capsAt(/** @type {string} */ root) {
  return { digestCap: createDigestCap(), saveRoot: pathToFileURL(`${root}/`), sources: [{ path: 'x.mjs', text: '' }], modifierSources: Object.freeze([]), bakes: BAKES };
}
/** 世界数据原文（plugin.readWorld，与 index.mjs 同一读法）；给了 limit 就在副本里把 host.saveImportMaxBytes 改成它。 */
function readWorldCopy(/** @type {number} */ limit = -1) {
  const raw = plugin.readWorld();
  if (limit < 0) return raw;
  const hostCode = raw.registryRows.find((/** @type {any} */ r) => r.file === 'tables/host.json').code;
  const doc = raw.tableDocs[hostCode];
  return { ...raw, tableDocs: { ...raw.tableDocs, [hostCode]: { ...doc, rows: doc.rows.map((/** @type {any} */ r) => (r.key === 'saveImportMaxBytes' ? { ...r, value: limit } : r)) } } };
}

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
