import { spawn } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRouterCaps } from '../server-plugin/rules/transport/router-caps.mjs';
import { mountClient } from '../server-plugin/rules/transport/client-route.mjs';
import { installByteConstants, base64ToBytes, utf8ToText } from '../server-plugin/kernel/bytes.mjs';
import { T } from '../server-plugin/kernel/handles.mjs';
import { codeOf } from '../server-plugin/kernel/errors.mjs';

const repo = new URL('../', import.meta.url);
const file = path => fileURLToPath(new URL(path, repo));

// 每行一个 JSON-RPC 请求或响应。只有当前请求能写入；进程失效后绝不重放未确认的动作。
export function connect(saveRoot) {
  const exe = file('engine-rs/target/release/county' + (process.platform === 'win32' ? '.exe' : ''));
  const child = spawn(exe, [file('world/'), file('engine-rs/target/day0/'), saveRoot], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']
  });
  let serial = 0;
  let reading = '';
  let closed;
  let active;
  const queue = [];
  function stop(error) {
    if (closed) return;
    closed = error;
    active?.reject(error);
    active = undefined;
    for (const task of queue.splice(0)) task.reject(error);
    reading = '';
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
    reading += chunk;
    if (!chunk.includes('\n')) return;
    try {
      if (!active || reading.indexOf('\n') !== reading.length - 1) throw Error('意外的响应帧');
      const reply = JSON.parse(reading);
      reading = '';
      if (reply?.jsonrpc !== '2.0' || reply.id !== active.id ||
          Object.hasOwn(reply, 'result') === Object.hasOwn(reply, 'error')) throw Error('响应不匹配');
      if (reply.error) active.reject(Error(reply.error.message));
      else if (Object.hasOwn(reply, 'result')) active.resolve(reply.result);
      else throw Error('无效的错误响应');
      active = undefined;
      pump();
    } catch (error) { stop(error); }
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

// 只复用宿主的静态白名单与上下行校验。这里不装配 JS 引擎，也不持有世界状态。
export async function initRust(router, saveRoot, client) {
  let rpc = connect(saveRoot);
  let stopped = false;
  let needsView = false;
  const creation = process.env.IF_RESIDENT ? {seats:[process.env.IF_RESIDENT]} : {};
  // 路由器已串行化。失联后只允许新发的查看或读档重建会话，不能自动重交写请求。
  async function recover() {
    const next = connect(saveRoot);
    try {
      await next.call('createSession', creation);
      if (stopped) throw Error('宿主已关闭');
      rpc = next;
    } catch (error) { next.close(); throw error; }
  }
  try {
    const { wire, kernelConstants, maxBodyBytes } = await rpc.call('createSession', creation);
    installByteConstants(kernelConstants);
    const { requestCap, replyCap } = createRouterCaps(router);
    const contract = () => ({ wire, maxBodyBytes });
    const routes = T.code_enum.wire_route;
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
        if (route === routes.save_import) {
          const bytes = base64ToBytes(body.bytes);
          const text = bytes && utf8ToText(bytes);
          if (text === null) return replyCap.postReply(reply, { result: 'rejected', code: 'E-SAVE-SHARD-DIGEST' });
          body.bytes = text;
        }
        const method = body.payload === 'ui' ? 'snapshot' : 'act';
        // 连接丢失时无法断言时间或成果已经保留。只有引擎明确返回推进停机才附那条提示。
        let result;
        try {
          if (rpc.closed) needsView = true;
          if (needsView && method !== 'snapshot' && body.save !== 'load') {
            return replyCap.postReply(reply, {result:'rejected',code:'E-ACT-STALE'});
          }
          if (rpc.closed && !stopped) await recover();
          result = await rpc.call(method, { route, body });
          if (method === 'snapshot' && result.result === 'ok') needsView = false;
        } catch (error) {
          console.error('Rust RPC',method,error.message);
          needsView = true;
          const code = body.save === 'save' ? 'E-SAVE-WRITE-FAIL' : 'E-EFF-RX';
          return replyCap.postReply(reply, { result:'error', code });
        }
        if (route === routes.save_export && typeof result.bytes === 'string') {
          return replyCap.send(reply, Buffer.from(result.bytes), T.code_enum.wire_body.bytes);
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
    return { close() { stopped = true; rpc.close(); } };
  } catch (error) { rpc.close(); throw error; }
}
