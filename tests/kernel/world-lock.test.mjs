// 宿主路由串行（12-09 盲审 Q1-5）：同一个 router 上的处理函数不交错。真 express Router + createRouterCaps，不 mock；
// 现有生产处理函数都是同步的，交错只有异步处理函数才做得出来，故这里挂探针处理函数。
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { createRouterCaps } from '../../server-plugin/rules/transport/router-caps.mjs';
import { express } from '../support/express.mjs';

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

test('前一个处理函数没结束，别的路由的处理函数不起；抛错也不堵队；排队的请求取轮到它时的合同', async () => {
  /** @type {string[]} */
  const log = [];
  const entered = deferred();
  const gate = deferred();
  const wire = { enums: { reply_result: ['ok', 'rejected', 'error', 'received'] }, exportFormat: '', schemas: { 'reply-result-v1': { type: 'struct', fields: { result: { type: 'enum', vocab: 'reply_result' }, code: { type: 'string', maxLength: 48 } }, required: ['result'] } } };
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
  }, () => { seen.push(world); return { wire, maxBodyBytes: 1000 }; });
  try {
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
  } finally { gate.resolve(undefined); await h.close(); }
});
