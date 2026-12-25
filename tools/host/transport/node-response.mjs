// node:http 原生响应包成路由层要的 HostResponse 形状（serve.mjs 的宿主用；express 宿主的 res 本身即合此形状）。
/** 把 node 的响应包成插件要的形状（set 可链式，send 结束响应）。 @param {import('node:http').ServerResponse} raw */
export function wrapRes(raw) {
  const res = {
    /** @param {number} code */
    status(code) { raw.statusCode = code; return res; },
    /** @param {string} name @param {string} value */
    set(name, value) { raw.setHeader(name, value); return res; },
    /** @param {string | Uint8Array} body */
    send(body) { raw.end(body); },
    /** 透出底层响应的事件（路由层只听 close，借以识别客户端在回应前断开）。 @param {string} event @param {() => void} fn */
    on(event, fn) { raw.on(event, fn); return res; },
    /** 回应是否已写完：close 时未写完即客户端先断。 */
    get writableEnded() { return raw.writableEnded; },
    /** 底层连接是否已销毁。 */
    get destroyed() { return raw.destroyed; },
  };
  return res;
}
