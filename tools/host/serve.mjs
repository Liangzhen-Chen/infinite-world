// 本机网页宿主。世界状态只由 Rust 子进程持有。
import { initRust } from '../../engine-rs/bridge.mjs';
// 参数取 tools/host/host.json；端口可由环境变量 PORT 覆盖（0 为系统分配），存档根可由环境变量 IF_SAVE_ROOT 覆盖（主会话补充约定）。
// 启动后在 stdout 打一行 JSON {"ready": "<前端页面地址>"}。
import { createServer } from 'node:http';
import { wrapRes } from './transport/node-response.mjs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REPO = new URL('../../', import.meta.url);
const HOST = JSON.parse(readFileSync(new URL('tools/host/host.json', REPO), 'utf8'));
const CLIENT = JSON.parse(readFileSync(new URL('world/display/client-route.json', REPO), 'utf8'));
const NOT_FOUND = CLIENT.notFound;
const flag = process.argv.indexOf('--trace-dir');
const traceDir = flag < 0 ? process.env.INFINITE_WORLD_TRACE_DIR : process.argv[flag + 1];
const trace = traceDir && HOST.bind === '127.0.0.1'
  ? await import('./playtest-trace.mjs').then(m => m.startTrace(traceDir)).catch(() => {
    console.error('无法启动试玩日志，游戏照常运行。');
    return null;
  }) : null;

/** @typedef {(req: any, res: any) => void} Handler */
/** @type {Map<string, Handler>} POST 路由：路径 → 处理函数 */
const posts = new Map();
/** @type {Array<{path: RegExp | string, fn: Handler}>} GET 路由 */
const gets = [];
const router = {
  playtest: trace,
  /** @param {string} path @param {Handler} fn */
  post(path, fn) { posts.set(path, fn); },
  /** @param {RegExp | string} path @param {Handler} fn */
  get(path, fn) { gets.push({ path, fn }); },
};

const saveRoot = process.env.IF_SAVE_ROOT ?? fileURLToPath(new URL(HOST.saveRoot, REPO));
const rust = await initRust(router, saveRoot, CLIENT);

const server = createServer((req, raw) => {
  const url = String(req.url);
  if (!url.startsWith(`${HOST.mount}/`)) { raw.statusCode = NOT_FOUND; raw.end(); return; }
  const inner = url.slice(HOST.mount.length);
  const path = inner.split('?')[0];
  if (trace && path === '/playtest-trace' && req.method === 'POST') {
    void trace.receive(req, raw);
    return;
  }
  // 交给路由的请求：url 去掉挂载前缀（与 express Router 挂在前缀上时一致）；请求体不预解析，由插件读流。
  req.url = inner;
  // 进程失联后首次打开恢复页也需要配置，不能依赖一次成功的快照。
  raw.setHeader('Save-Slot-Count', rust.saveSlotCount);
  const res = wrapRes(raw);
  if (trace && req.method === 'GET' && (path === `/${CLIENT.mount}/` || path === `/${CLIENT.mount}/${CLIENT.index}`)) {
    res.send = body => raw.end((typeof body === 'string' ? body : Buffer.from(body).toString('utf8')).replace('<body ', '<body data-playtest="'+trace.session+'" '));
  }
  const post = req.method === 'POST' ? posts.get(path) : undefined;
  const get = req.method === 'GET' ? gets.find((g) => (typeof g.path === 'string' ? g.path === path : g.path.test(path))) : undefined;
  const fn = post ?? get?.fn;
  if (fn === undefined) { raw.statusCode = NOT_FOUND; raw.end(); return; }
  fn(req, res);
});

const port = process.env.PORT === undefined ? HOST.port : Number(process.env.PORT);
function shutdown() {
  server.close();
  server.closeAllConnections();
  rust.close();
  void trace?.close();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
server.once('error', () => rust.close());
server.listen(port, HOST.bind, () => {
  const addr = server.address();
  const bound = addr !== null && typeof addr === 'object' ? addr.port : port;
  const ready = `http://${HOST.bind}:${bound}${HOST.mount}/${CLIENT.mount}/`;
  trace?.listen(ready);
  process.stdout.write(`${JSON.stringify({ ready, trace: trace?.base })}\n`);
});
