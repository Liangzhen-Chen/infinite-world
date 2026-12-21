// 通过正式 Rust 桥接和 HTTP 接口测真实会话。
import { express } from './express.mjs';
import { readFileSync, cpSync } from 'node:fs';
import { once } from 'node:events';
import { testTempRoot } from './temp-root.mjs';
import { join } from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
const REPO=fileURLToPath(new URL('../../',import.meta.url));
export function copyRepo(){
  const root=testTempRoot('county-wire-');
  const repo=join(root,'repo');
  const exe=process.platform==='win32'?'county.exe':'county';
  for(const path of ['world','tools/host','engine-rs/bridge.mjs','engine-rs/target/release/'+exe]){
    cpSync(join(REPO,path),join(repo,path),{recursive:true});
  }
  return {root,repo};
}

export const MOUNT = '/api/plugins/if';
export async function startHost({saveRoot,repoDir=REPO}) {
  const {initRust}=await import(pathToFileURL(join(repoDir,'engine-rs/bridge.mjs')).href);
  const router = express.Router();
  const client = JSON.parse(readFileSync(join(repoDir,'world/display/client-route.json'),'utf8'));
  const world = await initRust(router, saveRoot, client);
  const app = express();
  app.use(express.json({ limit: '256mb' }));
  app.use(MOUNT, router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}${MOUNT}`;
  const close = () => new Promise((resolve) => {
    world.close();
    server.closeAllConnections?.();
    server.close(() => resolve(undefined));
  });
  return { base, world, close };
}

/** 发一条 POST 并把响应整理成 {status, wireBody, buf, text, json}。 */
export async function post(base, route, body) {
  const res = await fetch(`${base}/${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString('utf8');
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, wireBody: res.headers.get('wire_body'), buf, text, json };
}

export const menu = (base, body) => post(base, 'menu', body);
/** 界面命令 view：纯读，panel 与 subject 可为 null。 */
// 线上 ui 变体字段 panel、subject 为可选字串（wire-v1.json），不发 null；schema 未声明 args，不发。
export const view = (base, subject = null) => menu(base, { payload: 'ui', command: 'view', ...(subject === null ? {} : { subject }) });
/** 动作载荷：act 为动作代号，slots 为候选编号，numbers 为整数参数。 */
export const act = (base, actId, slots = {}, numbers = {}) => menu(base, { payload: 'act', act: actId, slots, numbers });
export const saveAt = (base, slot) => menu(base, { payload: 'act', save: 'save', saveSlot: slot });
export const loadAt = (base, slot) => menu(base, { payload: 'act', save: 'load', saveSlot: slot });
export const exportAt = (base, slot) => post(base, 'save_export', { slot });
export const importAt = (base, slot, buf) => post(base, 'save_import', { slot, bytes: Buffer.from(buf).toString('base64') });

/** 解存档字节为 {format, manifest, shards}。 */
export function unpack(buf) {
  return JSON.parse(Buffer.from(buf).toString('utf8'));
}

/** 在存档各片（片文本按 JSON 解析）里找满足 pred 的对象；解析失败的片跳过。 */
export function findInShards(pkg, pred) {
  const found = [];
  const walk = (node) => {
    if (node && typeof node === 'object') {
      if (pred(node)) found.push(node);
      for (const v of Object.values(node)) walk(v);
    }
  };
  for (const text of Object.values(pkg.shards)) {
    try { walk(JSON.parse(text)); } catch { /* 非 JSON 片忽略 */ }
  }
  return found;
}

export async function stateAt(base){
  const saved=await saveAt(base,0);
  if(saved.json?.result!=='ok')throw Error(saved.text);
  const pack=unpack((await exportAt(base,0)).buf);
  return JSON.parse(pack.shards[pack.manifest.shardDigests.state]);
}

export function tamperShardBytes(buf) {
  const pkg = unpack(buf);
  const key = Object.keys(pkg.shards)[0];
  const text = pkg.shards[key];
  const i = text.search(/[0-9a-zA-Z]/);
  const c = text[i];
  pkg.shards[key] = text.slice(0, i) + (c === '0' ? '1' : c === 'x' ? 'y' : 'x') + text.slice(i + 1);
  return Buffer.from(JSON.stringify(pkg), 'utf8');
}
