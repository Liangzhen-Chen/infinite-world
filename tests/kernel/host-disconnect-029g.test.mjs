// 029-G：客户端在回应前断开（刷新、弱网）时，已排队的请求作废，不进入口、不向引擎提交动作。
// 两种真实宿主形状各测一遍：express（SillyTavern 宿主与测试宿主）与 node:http + wrapRes（tools/host/serve.mjs）。
// 全程走真实 TCP 连接；断连由客户端 destroy 套接字产生，服务端以真实 close 事件感知。
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { express } from '../support/express.mjs';
import { createRouterCaps } from '../../tools/host/transport/router.mjs';
import { wrapRes } from '../../tools/host/transport/node-response.mjs';

/** @typedef {{port: number, server: import('node:http').Server, close: () => Promise<void>}} Served */

/** express 宿主：路由挂在真 Router 上。 @param {(router: any) => void} mount @returns {Promise<Served>} */
async function viaExpress(mount) {
  const router = express.Router();
  mount(router);
  const app = express();
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return served(server);
}

/** serve.mjs 宿主形状：node:http 原生服务，POST 路由按路径分发，响应经 wrapRes 包装。 @param {(router: any) => void} mount @returns {Promise<Served>} */
async function viaNodeHttp(mount) {
  /** @type {Map<string, (req: any, res: any) => void>} */
  const posts = new Map();
  mount({ post: (/** @type {string} */ path, /** @type {(req: any, res: any) => void} */ fn) => { posts.set(path, fn); } });
  const server = http.createServer((req, raw) => {
    const fn = req.method === 'POST' ? posts.get(String(req.url)) : undefined;
    if (fn === undefined) { raw.statusCode = 404; raw.end(); return; }
    fn(req, wrapRes(raw));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return served(server);
}

/** @param {import('node:http').Server} server @returns {Served} */
function served(server) {
  const port = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
  return { port, server, close: () => new Promise((r) => { server.closeAllConnections(); server.close(() => r()); }) };
}

/** 每个请求一条独立连接（agent:false），可单独 destroy。 @param {number} port @param {string} tag */
function post(port, tag) {
  const body = JSON.stringify({ tag });
  const req = http.request({ host: '127.0.0.1', port, path: '/menu', method: 'POST', agent: false,
    headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), 'x-tag': tag } });
  /** @type {Promise<{status: number | undefined, text: string}>} */
  const done = new Promise((resolve, reject) => {
    req.on('response', (resp) => {
      let text = '';
      resp.setEncoding('utf8');
      resp.on('data', (c) => { text += c; });
      resp.on('end', () => resolve({ status: resp.statusCode, text }));
    });
    req.on('error', reject);
  });
  req.end(body);
  return { req, done };
}

/**
 * 起一个宿主：A 进入口后挂起，直到 release()；其余请求直接回 ok。
 * 记下每个请求在服务端的读体完成（end）与响应关闭（close）时刻，供测试等到「已排队」「已感知断连」。
 * @param {(mount: (router: any) => void) => Promise<Served>} host
 */
async function setup(host) {
  /** @type {string[]} */
  const calls = [];
  /** @type {() => void} */
  let release = () => {};
  const gate = new Promise((r) => { release = () => r(undefined); });
  /** @type {() => void} */
  let enteredA = () => {};
  const aEntered = new Promise((r) => { enteredA = () => r(undefined); });
  const h = await host((router) => {
    const caps = createRouterCaps(router);
    caps.requestCap.on('menu', async (/** @type {unknown} */ raw, /** @type {object} */ reply) => {
      const { tag } = JSON.parse(String(raw));
      calls.push(tag);
      if (tag === 'A') { enteredA(); await gate; }
      caps.replyCap.postReply(reply, { result: 'ok' });
    });
  });
  /** @type {Map<string, {ended: Promise<unknown>, closed: Promise<unknown>}>} */
  const seen = new Map();
  /** @type {Map<string, (v: {ended: Promise<unknown>, closed: Promise<unknown>}) => void>} */
  const waiting = new Map();
  h.server.on('request', (req, res) => {
    const tag = String(req.headers['x-tag']);
    // 断连时 req 会发 error，once 随之拒绝；这里只用作时刻标记，拒绝即视为已结束。
    const marks = { ended: once(req, 'end').catch(() => undefined), closed: once(res, 'close').catch(() => undefined) };
    seen.set(tag, marks);
    waiting.get(tag)?.(marks);
  });
  /** @param {string} tag @returns {Promise<{ended: Promise<unknown>, closed: Promise<unknown>}>} */
  const arrived = (tag) => seen.has(tag) ? Promise.resolve(/** @type {any} */ (seen.get(tag))) : new Promise((r) => waiting.set(tag, r));
  return { ...h, calls, release, aEntered, arrived };
}

/** 收集测试期间的未捕获异常、未处理拒绝与错误日志。 */
function watchFaults() {
  /** @type {unknown[]} */
  const faults = [];
  /** @type {unknown[][]} */
  const logged = [];
  const onFault = (/** @type {unknown} */ e) => { faults.push(e); };
  const original = console.error;
  console.error = (...args) => { logged.push(args); };
  process.on('uncaughtException', onFault);
  process.on('unhandledRejection', onFault);
  return { faults, logged, stop() {
    console.error = original;
    process.off('uncaughtException', onFault);
    process.off('unhandledRejection', onFault);
  } };
}

const hosts = /** @type {const} */ ([['express', viaExpress], ['node:http + wrapRes', viaNodeHttp]]);

for (const [name, host] of hosts) {
  test(`${name}：排队中的 B 断开后轮到它时不进入口，A 与随后的 C 照常回包，零异常零错误日志`, async () => {
    const w = watchFaults();
    const h = await setup(host);
    try {
      const a = post(h.port, 'A');
      await h.aEntered;
      const b = post(h.port, 'B');
      b.done.catch(() => undefined);
      const bMarks = await h.arrived('B');
      await bMarks.ended; // B 请求体已读完，正排在 A 后面
      b.req.destroy();
      await bMarks.closed; // 服务端已感知 B 断开
      h.release();
      const ra = await a.done;
      assert.equal(ra.status, 200);
      assert.deepEqual(JSON.parse(ra.text), { result: 'ok' });
      const rc = await post(h.port, 'C').done;
      assert.equal(rc.status, 200);
      assert.deepEqual(JSON.parse(rc.text), { result: 'ok' });
      assert.equal(h.calls.filter((t) => t === 'B').length, 0, 'B 断开后入口不得被调用');
      assert.deepEqual(h.calls, ['A', 'C']);
      assert.deepEqual(w.faults, []);
      assert.deepEqual(w.logged, [], '断连作废不记 E-WIRE-REPLY 之类的错误');
    } finally { w.stop(); h.release(); await h.close(); }
  });

  test(`${name}：读体中途断开的请求不进入口、不记错，后续请求照常`, async () => {
    const w = watchFaults();
    const h = await setup(host);
    try {
      const half = http.request({ host: '127.0.0.1', port: h.port, path: '/menu', method: 'POST', agent: false,
        headers: { 'content-type': 'application/json', 'content-length': 64, 'x-tag': 'H' } });
      half.on('error', () => undefined);
      half.write('{"tag":"H"');
      const marks = await h.arrived('H');
      half.destroy();
      await marks.closed;
      const rc = await post(h.port, 'C').done;
      assert.equal(rc.status, 200);
      assert.deepEqual(h.calls, ['C']);
      assert.deepEqual(w.faults, []);
      assert.deepEqual(w.logged, []);
    } finally { w.stop(); h.release(); await h.close(); }
  });

  test(`${name}：完整 POST 读完体后 req 自身 close 不算断连，排队后入口照调一次并完整回包`, async () => {
    const w = watchFaults();
    const h = await setup(host);
    try {
      const a = post(h.port, 'A');
      await h.aEntered;
      const d = post(h.port, 'D');
      const dMarks = await h.arrived('D');
      await dMarks.ended;
      await new Promise((r) => setTimeout(r, 50)); // 让读完体后的 req close 先发生
      h.release();
      assert.equal((await a.done).status, 200);
      const rd = await d.done;
      assert.equal(rd.status, 200);
      assert.deepEqual(JSON.parse(rd.text), { result: 'ok' });
      assert.deepEqual(h.calls, ['A', 'D']);
      assert.deepEqual(w.faults, []);
      assert.deepEqual(w.logged, []);
    } finally { w.stop(); h.release(); await h.close(); }
  });
}
