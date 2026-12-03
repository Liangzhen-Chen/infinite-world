// 超限导出包 gzip（总纲 §1.3.3；李白 2026-12-03 裁定）：真实开局、真实 HTTP 往返，不 mock。
// 上限只在传给路由的 engine 上改小（规则指纹不变）；期望的分界由明文包装进请求体的字节数手算。
import test from 'node:test';
import assert from 'node:assert/strict';
import { constants } from 'node:buffer';
import { once } from 'node:events';
import { gunzipSync, gzipSync } from 'node:zlib';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { mountSaveRoutes } from '../../server-plugin/kernel/save.mjs';
import { createRouterCaps } from '../../server-plugin/rules/transport/router-caps.mjs';

/** 起一局存进槽 0，另挂一个只含存档两路的宿主；limit() 给 null 即用生产上限。 @param {import('node:test').TestContext} t */
async function boot(t) {
  const root = testTempRoot('export-gzip-');
  const g = /** @type {any} */ (await init(express.Router(), { saveRoot: root }));
  g.submitProposal({ effects: [{ op: 'time', minutes: 5 }] });
  const saved = saveSlot(g, 0);
  /** @type {number | null} */
  let max = null;
  const router = express.Router();
  const { requestCap, replyCap } = createRouterCaps(router);
  mountSaveRoutes(requestCap, replyCap, { get engine() { return max === null ? g.engine : { ...g.engine, host: { ...g.engine.host, saveImportMaxBytes: max } }; } });
  const app = express();
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); removeTempRoot(root); });
  const post = async (/** @type {string} */ route, /** @type {string} */ body) =>
    Buffer.from(await (await fetch(`http://127.0.0.1:${/** @type {any} */ (server.address()).port}/${route}`, { method: 'POST', body })).arrayBuffer());
  const exported = () => post('save_export', JSON.stringify({ slot: 0 }));
  const importBytes = async (/** @type {number} */ slot, /** @type {Buffer} */ bytes) =>
    JSON.parse((await post('save_import', JSON.stringify({ slot, bytes: bytes.toString('base64') }))).toString('utf8'));
  return { g, root, saved, exported, importBytes, limit: (/** @type {number | null} */ n) => { max = n; } };
}

test('明文包恰装得进导入请求体时原样发；上限少一字节即发 gzip，解开逐字节等于明文包，经真实导入、读档、复演得同一 saveDigest', async (t) => {
  const h = await boot(t);
  const plain = await h.exported();
  assert.equal(JSON.parse(plain.toString('utf8')).manifest.saveDigest, h.saved.saveDigest);
  const body = Buffer.byteLength(JSON.stringify({ slot: h.g.engine.host.saveSlotCount, bytes: plain.toString('base64') }));
  h.limit(body);
  assert.ok((await h.exported()).equals(plain));
  h.limit(body - 1);
  const packed = await h.exported();
  assert.ok(!packed.equals(plain));
  assert.ok(gunzipSync(packed).equals(plain), '二进制经路由原样到达');
  assert.equal((await h.importBytes(1, packed)).save?.slot, 1);
  assert.equal(replay_apply(loadSlot({ slot: 1 }, { saveRoot: h.root })).saveDigest, h.saved.saveDigest);
  // 压缩后仍超限的请求体照旧被拒。
  h.limit(packed.length);
  assert.deepEqual(await h.importBytes(2, packed), { result: 'rejected', code: 'E-SAVE-IMPORT-SIZE' });
});

test('坏的 gzip 包按坏档拒收，解出超过字串长度上限按超限拒收；都不写盘', async (t) => {
  const h = await boot(t);
  const good = gzipSync(await h.exported());
  const corrupt = { result: 'rejected', code: 'E-SAVE-SHARD-DIGEST' };
  const flipped = Buffer.from(good);
  flipped[flipped.length >> 1] ^= 1;
  for (const bad of [good.subarray(0, good.length >> 1), flipped, good.subarray(0, 1 + 1), gzipSync(Buffer.from([0xff, 0xfe])), gzipSync('not a package')]) {
    assert.deepEqual(await h.importBytes(1, bad), corrupt);
  }
  // 炸弹：许多个合法的小 gzip 成员首尾相接，请求体很小，解出刚超过上限。
  const chunk = 1 << 20;
  const member = gzipSync(Buffer.alloc(chunk, ' '));
  const bomb = Buffer.concat(Array(Math.floor(constants.MAX_STRING_LENGTH / chunk) + 1).fill(member));
  assert.ok(bomb.length * 2 < h.g.engine.host.saveImportMaxBytes, '前提：请求体本身没超限');
  assert.deepEqual(await h.importBytes(1, bomb), { result: 'rejected', code: 'E-SAVE-IMPORT-SIZE' });
  assert.throws(() => loadSlot({ slot: 1 }, { saveRoot: h.root }), (/** @type {any} */ e) => e.code === 'E-SAVE-EMPTY');
});
