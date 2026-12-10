// 宿主路由串行（12-09 盲审 Q1-5）：同一个 router 上的处理函数不交错。真 express Router + createRouterCaps，不 mock；
// 现有生产处理函数都是同步的，交错只有异步处理函数才做得出来，故这里挂探针处理函数。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { init } from '../../server-plugin/index.mjs';
import { createRouterCaps } from '../../server-plugin/rules/transport/router-caps.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { express } from '../support/express.mjs';

// 先装一局：读体限长要用的字节常数由装载写入，合同也用这一局的真 wire。
const ROOT = testTempRoot('world-lock-');
after(() => removeTempRoot(ROOT));
const WIRE = (await init(express.Router(), { saveRoot: ROOT })).engine.docData.wire;

/** 外面能放行的 Promise。 */
function deferred() {
  /** @type {(v?: unknown) => void} */
  let resolve = () => {};
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

/** 几条路由挂在同一个 router 上。 */
async function host(/** @type {Record<string, (raw: unknown, reply: object, caps: any) => unknown>} */ routes, /** @type {() => any} */ contract) {
  const router = express.Router();
  const caps = createRouterCaps(router);
  for (const [route, handler] of Object.entries(routes)) caps.requestCap.on(route, (raw, reply) => handler(raw, reply, caps), contract);
  const app = express();
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
  const post = async (/** @type {string} */ route) => (await fetch(`${base}/${route}`, { method: 'POST', body: '{}' })).json();
  return { post, close: () => new Promise((r) => { server.closeAllConnections(); server.close(() => r(undefined)); }) };
}

test('前一个处理函数没结束，别的路由的处理函数不起；抛错也不堵队；排队的请求取轮到它时的合同', { timeout: 60000 }, async (t) => {
  /** @type {string[]} */
  const log = [];
  const entered = deferred();
  const gate = deferred();
  let world = 'old';
  /** @type {string[]} 每次取合同时看到的局 */
  const seen = [];
  const h = await host({
    menu: async (_raw, reply, caps) => {
      log.push('a:in');
      entered.resolve(undefined);
      await gate.promise;
      world = 'new';
      log.push('a:out');
      caps.replyCap.postReply(reply, { result: 'ok' });
    },
    save_export: (_raw, reply, caps) => {
      log.push(`b:${world}`);
      assert.equal(seen.at(-1), 'new', '轮到自己时重取合同');
      caps.replyCap.postReply(reply, { result: 'ok' });
    },
    save_import: () => { throw new Error('boom'); },
  }, () => { seen.push(world); return { wire: WIRE, maxBodyBytes: 1000 }; });
  // 超时或断言失败也要放行并关服务器，不让用例挂住整轮。
  t.after(async () => { gate.resolve(undefined); await h.close(); });
  const a = h.post('menu');
  await entered.promise;
  const b = h.post('save_export');
  const c = h.post('save_import');
  await sleep(200);
  assert.deepEqual(log, ['a:in'], '前一个没结束，后面的不许进');
  gate.resolve(undefined);
  assert.equal((await a).result, 'ok');
  assert.equal((await b).result, 'ok');
  assert.equal((await c).result, 'error');
  assert.deepEqual(log, ['a:in', 'a:out', 'b:new']);
  assert.equal((await h.post('save_export')).result, 'ok', '抛错之后队列照走');
});
