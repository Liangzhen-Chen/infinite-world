// 通过正式 Rust 桥接和 HTTP 接口测真实会话。
import { express } from './express.mjs';
import { readFileSync, cpSync } from 'node:fs';
import { once } from 'node:events';
import { testTempRoot } from './temp-root.mjs';
import { join } from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { inspect, repack, unpack } from '../../engine-rs/offline/save.mjs';
export { inspect, repack, unpack };
const REPO=fileURLToPath(new URL('../../',import.meta.url));
export function copyRepo(){
  const root=testTempRoot('county-wire-');
  const repo=join(root,'repo');
  const exe=process.platform==='win32'?'county.exe':'county';
  for(const path of ['world','tools/host','engine-rs/bridge.mjs','engine-rs/offline/save.mjs','engine-rs/target/release/'+exe]){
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

/** 在存档局面里找满足 pred 的对象。 */
export function findInState(state, pred) {
  const found = [];
  const walk = (node) => {
    if (node && typeof node === 'object') {
      if (pred(node)) found.push(node);
      for (const v of Object.values(node)) walk(v);
    }
  };
  walk(state);
  return found;
}

export async function stateAt(base){
  const saved=await saveAt(base,0);
  if(saved.json?.result!=='ok')throw Error(saved.text);
  return inspect((await exportAt(base,0)).buf).state;
}

/** 一个人的持有清单按规则独立推出：身上登记的关系在前，账本里的随身件按账本键序在后，模板取创建记录，没有记录的取物品本身。 */
export function holdingsOf(state, county, id) {
  const own = state.actors[id].body.holdings;
  const carry = county.parameters.stow.carryKind;
  const goods = state.ledger.goods[id] ?? {};
  const carried = Object.keys(goods).sort().map(key=>goods[key]).filter(l=>l.place===null&&l.holding===carry)
    .map(l=>({kind:l.holding,subject:l.instance,template:state.created[l.instance]?.template??county.items[l.resource].item}));
  if(own.some(e=>e.kind===carry))throw Error('随身件不应再登记在身上：'+id);
  return [...own,...carried];
}

/** 翻转一个块正中的一个字节，清单原样不动。 */
export function tamperBlockByte(buf) {
  const pkg = unpack(buf);
  const name = Object.keys(pkg.blocks).find(k=>pkg.blocks[k].length>0);
  const bytes = Buffer.from(pkg.blocks[name]);
  bytes[bytes.length >> 1] ^= 1;
  pkg.blocks[name] = bytes;
  return repack(pkg);
}
