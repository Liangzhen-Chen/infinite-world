import { spawn } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRouterCaps, codeOf, routes } from '../tools/host/transport/router.mjs';
import { mountClient } from '../tools/host/transport/client-route.mjs';
import { installByteConstants } from '../tools/host/transport/bytes.mjs';

const repo = new URL('../', import.meta.url);
const file = path => fileURLToPath(new URL(path, repo));

// 按换行切出完整的行，按到达顺序逐行交出。半行留到下一块；某行处理出错时后面的行不再交出。
export function frames(take) {
  let rest = '';
  return {
    push(chunk) {
      rest += chunk;
      for (let at; (at = rest.indexOf('\n')) !== -1;) {
        const line = rest.slice(0, at);
        rest = rest.slice(at + 1);
        take(line);
      }
    },
    clear() { rest = ''; }
  };
}

// 每行一个 JSON-RPC 请求或响应。只有当前请求能写入；进程失效后绝不重放未确认的动作。
export function connect(saveRoot) {
  const exe = file('engine-rs/target/release/county' + (process.platform === 'win32' ? '.exe' : ''));
  const child = spawn(exe, [file('world/'), file('engine-rs/target/day0/'), saveRoot], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']
  });
  let serial = 0;
  let closed;
  let active;
  const queue = [];
  // 帧可能被拆开或几帧粘在一起。只有当前请求能认领一行；多出来的行是协议错，整条连接作废。
  const lines = frames(line => {
    if (closed) return;
    if (!active) throw Error('意外的响应帧');
    const reply = JSON.parse(line);
    if (reply?.jsonrpc !== '2.0' || reply.id !== active.id ||
        Object.hasOwn(reply, 'result') === Object.hasOwn(reply, 'error')) throw Error('响应不匹配');
    if (reply.error) active.reject(Error(reply.error.message));
    else if (Object.hasOwn(reply, 'result')) active.resolve(reply.result);
    else throw Error('无效的错误响应');
    active = undefined;
    pump();
  });
  function stop(error) {
    if (closed) return;
    closed = error;
    active?.reject(error);
    active = undefined;
    for (const task of queue.splice(0)) task.reject(error);
    lines.clear();
    child.stdin.destroy();
    child.stdout.destroy();
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
  function pump() {
    if (active || closed || !queue.length) return;
    active = queue.shift();
    try {
      child.stdin.write(active.frame + '\n', error => { if (error) stop(error); });
    } catch (error) { stop(error); }
  }
  for (const stream of [child, child.stdin, child.stdout]) stream.on('error', stop);
  child.once('exit', () => stop(Error('Rust 进程已退出')));
  child.stdout.once('end', () => stop(Error('Rust 响应流已结束')));
  child.stdout.once('close', () => stop(Error('Rust 响应流已关闭')));
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => {
    if (closed) return;
    try { lines.push(chunk); } catch (error) { stop(error); }
  });
  return {
    call(method, params) {
      if (closed) return Promise.reject(closed);
      return new Promise((resolve, reject) => {
        const id = ++serial;
        const frame = JSON.stringify({ jsonrpc: '2.0', id, method, params });
        queue.push({ frame, id, resolve, reject });
        pump();
      });
    },
    get closed() { return Boolean(closed); },
    close() { stop(Error('连接已关闭')); }
  };
}

// 只有引擎的写入回执能确认主档与备份。断线丢失回执时不能猜测，也不能重放导入。
function interrupted(code, route, body, receipt) {
  const failure = {result:'error', code};
  if (route !== routes.save_import) return failure;
  if (receipt?.facts?.written === true) {
    return {...failure, save:receipt.save, facts:{...receipt.facts, switched:false}};
  }
  return {...failure, facts:{slot:body.slot, written:'unknown', backupAvailable:'unknown', switched:false}};
}

// 只复用宿主的静态白名单与上下行校验。这里不装配 JS 引擎，也不持有世界状态。
export async function initRust(router, saveRoot, client) {
  let rpc = connect(saveRoot);
  let stopped = false;
  const creation = process.env.IF_RESIDENT ? {seats:[process.env.IF_RESIDENT]} : {};
  // 失联进程不重放任何请求。新进程先独立校验，成功后再接管。
  let fault = false;
  let recovering = false;
  let pending;
  // 只在进程已死、或要重开一局时另起子进程。新进程先独立校验，成功后再接管。
  async function recover(route, body, restart) {
    if (recovering) return {result:'error',code:rpc.closed?'E-ENGINE-LOST':'E-ENGINE-FAULT'};
    const next = connect(saveRoot);
    pending = next;
    recovering = true;
    let result;
    try {
      await next.call('createSession', creation);
      const {panel,...fresh} = body;
      const method = route === routes.save_import ? 'recoverImport' : restart ? 'snapshot' : 'act';
      result = await next.call(method, {route,body:restart?fresh:body});
      if (result.result === 'ok') {
        if (stopped || next.closed) throw Error('恢复连接已关闭');
        if (route === routes.save_import && result.facts?.switched !== true) throw Error('导入后未接管');
        rpc.close();
        rpc = next;
        fault = false;
      }
      return result;
    } catch (error) {
      // 恢复失败只作废新进程。原连接（死的或隔离中的）保持原样，绝不连带关闭。
      console.error('Rust recover',route,error.message);
      return interrupted(rpc.closed?'E-ENGINE-LOST':'E-ENGINE-FAULT', route, body, result);
    } finally {
      pending = undefined;
      recovering = false;
      if (rpc !== next) next.close();
    }
  }
  try {
    const { wire, kernelConstants, maxBodyBytes, opening, saveSlotCount } = await rpc.call('createSession', creation);
    installByteConstants(kernelConstants);
    const { requestCap, replyCap } = createRouterCaps(router);
    const contract = () => ({ wire, maxBodyBytes });
    async function forward(method, route, body) {
      const result = await rpc.call(method, { route, body });
      if (route === routes.save_import && result.result === 'ok' && (stopped || rpc.closed)) {
        return interrupted('E-ENGINE-LOST', route, body, result);
      }
      if (result.code === 'E-ENGINE-FAULT' && result.stateSeq === undefined) fault = true;
      if (result.result === 'ok') fault = false;
      return result;
    }
    for (const [route, schema] of [
      [routes.menu, 'wire-up-menu-v1'],
      [routes.save_export, 'wire-up-save-v1'],
      [routes.save_import, 'wire-up-import-v1']
    ]) {
      requestCap.on(route, async (raw, reply) => {
        let body;
        try { body = requestCap.narrow(wire, schema, raw); }
        catch (error) {
          if (codeOf(error) !== 'E-WIRE-ENVELOPE') throw error;
          return replyCap.postReply(reply, { result: 'rejected', code: codeOf(error) });
        }
        const method = body.payload === 'ui' ? 'snapshot' : 'act';
        // 连接丢失时无法断言时间或成果已经保留。只有引擎明确返回推进停机才附那条提示。
        let result;
        try {
          if (recovering) return replyCap.postReply(reply, {result:'error',code:rpc.closed?'E-ENGINE-LOST':'E-ENGINE-FAULT'});
          const lost = rpc.closed;
          // 进程健康时不拦任何请求，包括重开：原样交给 Rust，由它按协议拒收，绝不杀掉活引擎。
          if (lost || fault) {
            const restart = route === routes.menu && method === 'snapshot' && body.panel === 'restart';
            const load = route === routes.menu && body.payload === 'act' && body.save === 'load';
            const create = route === routes.menu && body.payload === 'act' && !creation.seats &&
              !Object.hasOwn(body,'save') && opening.includes(body.actionId ?? body.act);
            const restore = load || route === routes.save_import;
            if (stopped || !(restart || create || restore)) {
              return replyCap.postReply(reply, {result:'error',code:lost?'E-ENGINE-LOST':'E-ENGINE-FAULT'});
            }
            // 进程还活着时，读档与导入由 Rust 会话自己核验并接管，不另起子进程。
            result = !lost && restore ? await forward(method, route, body) : await recover(route,body,restart);
          } else {
            result = await forward(method, route, body);
          }
        } catch (error) {
          console.error('Rust RPC',method,error.message);
          const code = rpc.closed ? 'E-ENGINE-LOST' : 'E-ENGINE-FAULT';
          fault = true;
          rpc.close();
          return replyCap.postReply(reply, interrupted(code, route, body, result));
        }
        if (route === routes.save_export && typeof result.bytes === 'string') {
          return replyCap.send(reply, Buffer.from(result.bytes, 'base64'), 'bytes');
        }
        replyCap.postReply(reply, result);
      }, contract);
    }
    mountClient(router, client, relative => {
      const url = new URL(relative, repo);
      if (!url.href.startsWith(repo.href)) return null;
      try { return statSync(url).isFile() ? readFileSync(url) : null; }
      catch { return null; }
    });
    return { saveSlotCount, close() { stopped = true; pending?.close(); rpc.close(); } };
  } catch (error) { rpc.close(); throw error; }
}
