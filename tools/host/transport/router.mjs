// 按完整请求体的到达顺序串行调度，一次响应只能消费一个句柄。
import { utf8Length } from './bytes.mjs';

export const routes = Object.freeze({ menu:'menu', save_export:'save_export', save_import:'save_import' });
const results = new Set(['ok', 'received', 'rejected', 'error', 'save_unavailable']);
class WireError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
export const codeOf = e => e instanceof WireError ? e.code : null;
function reportError(e) {
  console.error(e);
  return codeOf(e) ?? 'E-WIRE-REPLY';
}

/** @typedef {Readonly<object>} ReplyHandle 每请求一个、一次一用的不透明句柄（卷二 :993） */
/** @typedef {{result: string} & Record<string, unknown>} ReplyResult 只含代号、数值与实体 id（schema:reply-result-v1） */
/** @typedef {(raw: unknown, reply: ReplyHandle) => unknown} EntryHandler 入口处理函数：收请求体原文（unknown）与句柄 */
/** @typedef {{body?: unknown, setEncoding: (enc: string) => void, on: (event: string, fn: (chunk?: unknown) => void) => void, pause: () => void, complete?: boolean, destroyed?: boolean}} HostRequest 宿主请求（只用到的部分；complete/destroyed 可缺） */
/** @typedef {{set: (name: string, value: string) => HostResponse, send: (body: string | Uint8Array) => void, on?: (event: string, fn: () => void) => unknown, writableEnded?: boolean, destroyed?: boolean}} HostResponse 宿主响应（只用到的部分；on/writableEnded/destroyed 可缺，缺时不识别断连） */
/** @typedef {{observe:(route:string, body:object | undefined, result:ReplyResult) => void, needsView:(route?:string, raw?:string) => boolean, attach:(refresh:()=>Promise<void>)=>void}} Trace */
/** @typedef {{post: (path: string, fn: (req: HostRequest, res: HostResponse) => void) => void, playtest?: Trace}} HostRouter 宿主路由（只用到的部分） */
/** @typedef {{discriminator?: string, variants?: Record<string, Record<string, unknown>>} & Record<string, unknown>} WireSchema */
/** @typedef {{enums: Record<string, string[]>, exportFormat: string, schemas: Record<string, WireSchema>}} WireDoc world/schema/wire-v1.json */
/** @typedef {{wire: WireDoc, maxBodyBytes: number}} WireContract 一条路由的合同：本局的 wire 文档与请求体字节上限（rules.host.saveImportMaxBytes） */
/** @typedef {() => WireContract} ContractOf 每次请求开始时调一次，取当前这一局（读档换局后即新局）的合同 */

/** 请求体超限：读体阶段的拒收，run 回 rejected + 本码（不进处理函数）。 */
const SIZE_CODE = 'E-SAVE-IMPORT-SIZE';
const tooBig = () => new WireError(SIZE_CODE, 'request body exceeds the byte limit');

/**
 * 宿主请求体原文：宿主已解析过（req.body 已有）即按 JSON 还原，否则读流。
 * 给了上限 maxBodyBytes 时按 UTF-8 字节数（kernel/bytes.mjs#utf8Length，数不出即按超限）限长：读流每收一块就累加，一超限立刻丢已收文本、停读（pause）并拒，不等 end；
 * 上限不是有效数（NaN）时一律按超限拒，不当成不限；一块都没收到的空请求体在 end 时同样核一次。宿主已解析的 req.body 同口径核 JSON.stringify 后的字节数。超限 E-SAVE-IMPORT-SIZE。setEncoding 令多字节字符被拆在两块之间时由解码器接上，累加的是完整字符。
 * @param {HostRequest} req @param {number} [maxBodyBytes] @returns {Promise<string>}
 */
function readBody(req, maxBodyBytes) {
  /** @param {string} text */
  const over = (text) => {
    if (maxBodyBytes === undefined) return false;
    const n = utf8Length(text);
    return typeof n !== 'number' || !(n <= maxBodyBytes);
  };
  if (req.body !== undefined) {
    const text = JSON.stringify(req.body);
    return over(text) ? Promise.reject(tooBig()) : Promise.resolve(text);
  }
  return new Promise((resolve, reject) => {
    let text = '';
    let bytes = 0;
    let settled = false;
    const refuse = () => {
      settled = true;
      text = '';
      req.pause();
      reject(tooBig());
    };
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      if (settled) return;
      const part = String(chunk);
      // 没给上限就不数字节：字节常数由 mountKernel 装入，没装入时 utf8Length 会在事件回调里抛出。
      if (maxBodyBytes !== undefined) {
        const n = utf8Length(part);
        bytes = typeof n === 'number' ? bytes + n : Infinity;
      }
      if (maxBodyBytes !== undefined && !(bytes <= maxBodyBytes)) { refuse(); return; }
      text += part;
    });
    req.on('end', () => {
      if (settled) return;
      if (maxBodyBytes !== undefined && !(bytes <= maxBodyBytes)) { refuse(); return; }
      settled = true;
      resolve(text);
    });
    req.on('error', (e) => { if (!settled) { settled = true; reject(e); } });
  });
}

// 下行回应的 schema 名（wire-v1.json）。
const REPLY_SCHEMA = 'reply-result-v1';
// 不成对的 UTF-16 代理项写不成合法的 UTF-8，引擎读到会报帧错误并断线，须在宿主拒收。
const LONE_SURROGATE = /\p{Surrogate}/u;
// 宿主只解释 wire-v1 数据中的结构。未知字段、未知类型和无效判别值均拒绝。
function valid(wire, spec, v) {
  if (!spec) return false;
  if (v === null) return spec.nullable === true;
  const object = typeof v === 'object' && !Array.isArray(v);
  switch (spec.type) {
    case 'struct':
      return object && (spec.required ?? []).every(k => Object.hasOwn(v,k)) &&
        Object.entries(v).every(([k,x]) => Object.hasOwn(spec.fields,k) && valid(wire,spec.fields[k],x));
    case 'map':
      return object && Object.entries(v).every(([k,x]) => valid(wire,spec.key,k) && valid(wire,spec.value,x));
    case 'list': return Array.isArray(v) && v.every(x => valid(wire,spec.of,x));
    case 'union': return spec.oneOf.some(s => valid(wire,s,v));
    case 'string': return typeof v === 'string' && (spec.maxLength == null || v.length <= spec.maxLength) && !LONE_SURROGATE.test(v);
    case 'enum': return spec.vocab === 'reply_result' ? results.has(v) : wire.enums[spec.vocab]?.includes(v) === true;
    case 'integer': return Number.isSafeInteger(v) && v >= (spec.domain?.[0] ?? -Infinity) && v <= (spec.domain?.[1] ?? Infinity);
    case 'number': return Number.isFinite(v);
    case 'boolean': return typeof v === 'boolean';
    default: return false;
  }
}
function checkWire(wire, name, body) {
  const spec = wire.schemas[name];
  const tag = body?.[spec.discriminator];
  const fields = spec.discriminator === undefined ? spec :
    typeof tag === 'string' && Object.hasOwn(spec.variants, tag) ? spec.variants[tag] : null;
  if (!valid(wire, fields, body)) throw new WireError('E-WIRE-ENVELOPE',name);
}

/**
 * 按 world/schema/wire-v1.json 收窄请求体（卷二 :983）：JSON 解析 → checkWire。不合一律 E-WIRE-ENVELOPE。
 * 收窄后的形状由调用方按所用 schema 声明（B）。
 * @template {object} B
 * @param {WireDoc} wire 世界数据里的 wire 文档 @param {string} name schema 名 @param {unknown} raw 请求体原文 @returns {B}
 */
function narrow(wire, name, raw) {
  let body;
  try { body = JSON.parse(String(raw)); } catch { throw new WireError('E-WIRE-ENVELOPE', `${name}: body is not JSON`); }
  checkWire(wire, name, body);
  return body;
}

/**
 * createRouterCaps(router)（卷二 :1050；装配文件把宿主 router 原样交入）：返回 {requestCap, replyCap}。
 * requestCap.on(route, handler, contract?) 在 POST /<route> 上挂入口（route 只收 wire_route 枚举值）；contract 见文件头（生产路由都传）；requestCap.narrow 按 wire schema 收窄。
 * replyCap.send(reply, body, wireBody) 发一次响应（响应头 wire_body）；replyCap.postReply(reply, result) 发 ReplyResult（wire_body=envelope，发 responseId）：
 * 该请求有合同时，按 reply-result-v1 核要发出的那份 JSON，不合 E-WIRE-ENVELOPE，此时句柄未用掉，坏内容不发出（run 的 catch 回 error + E-WIRE-ENVELOPE）。
 * 每个句柄恰用一次，二次即 E-WIRE-REPLY；入口处理完仍未回应，本层报 E-WIRE-REPLY 并补回一条 error（卷二 :1017）。
 * 读体阶段超限（E-SAVE-IMPORT-SIZE）回 rejected + 该码，不调处理函数；并停读请求流、响应带 Connection: close，发完回应即关连接（不再收客户端还在发的数据）。
 * 客户端在回应写完前断开（res 先于写完 close）：这条请求作废，读体中即弃，排队中则轮到时不调处理函数，不回包也不记错；处理函数已在跑的照常跑完。
 * @param {HostRouter} router 宿主（SillyTavern）交入的 express Router
 */
export function createRouterCaps(router) {
  const trace = router.playtest;
  /** @typedef {{route:string, body?:object, res?:HostResponse, contract:WireContract | null}} Entry */
  /** @type {Map<ReplyHandle, Entry>} 未回应的句柄 → 宿主响应对象与这次请求的合同 */
  const pending = new Map();
  /** 只有 inTurn 正在执行的入口可交出已校验的参数。 @type {Entry | undefined} */
  let current;
  /** @type {()=>Promise<void>} */
  let refresh;
  let responseId = 0;
  /** 队尾：只增长的一条 Promise 链；前一个失败不拖累后一个。 @type {Promise<unknown>} */
  let tail = Promise.resolve();
  /** @param {() => Promise<void>} task @returns {Promise<void>} */
  const inTurn = (task) => {
    const done = tail.then(task);
    tail = done.catch(() => undefined);
    return done;
  };

  /** 句柄还在待回应表里才返回其项（不取出）；已用过或不认识 E-WIRE-REPLY。 @param {ReplyHandle} reply */
  const peek = (reply) => {
    const entry = pending.get(reply);
    if (entry === undefined) throw new WireError('E-WIRE-REPLY', 'ReplyHandle already used or unknown');
    return entry;
  };
  /** @param {ReplyHandle} reply @param {ReplyResult} result */
  const take = (reply, result) => {
    const { res, route, body } = peek(reply);
    pending.delete(reply);
    trace?.observe(route, body, result);
    return res;
  };
  /** @param {ReplyHandle} reply @param {string | Uint8Array} body 字节须是 Buffer（express 原样发） @param {string} wireBody */
  const send = (reply, body, wireBody) => {
    if (!['bytes','envelope'].includes(wireBody)) throw new WireError('E-WIRE-ENVELOPE', 'wire_body must be a wire_body code');
    take(reply, {result:'ok'})?.set('wire_body', wireBody).send(body);
  };
  /** @param {ReplyHandle} reply @param {ReplyResult} result */
  const postReply = (reply, result) => {
    if (result === null || typeof result !== 'object' || !results.has(result.result)) throw new WireError('E-WIRE-ENVELOPE', 'ReplyResult.result must be a reply_result code');
    const { contract } = peek(reply);
    const text = JSON.stringify(result);
    // 核的是真正发出去的那份 JSON；核不过时句柄还没用掉。
    if (contract !== null) checkWire(contract.wire, REPLY_SCHEMA, JSON.parse(text));
    const res = take(reply, result);
    if (!res) return;
    responseId += 1;
    res.set('wire_body', 'envelope').set('responseId', String(responseId)).send(text);
  };
  /**
   * 入口抛出的错误（卷二:1017 回应必只含错误代号）：带登记码的报 report 并回 error + 该码；不带登记码的按「处理结束时还没有回应」同一情形，
   * 报并回 error + E-WIRE-REPLY（与下面未回应补回同码，不自造码）。
   * @param {unknown} e @returns {ReplyResult}
   */
  const failed = (e) => ({ result: 'error', code: reportError(codeOf(e) === null ? new WireError('E-WIRE-REPLY', 'entry handler threw without a registered code') : e) });

  /** @param {string} route @param {EntryHandler} handler @param {ContractOf | undefined} contractOf @param {HostRequest} req @param {HostResponse} res */
  const run = async (route, handler, contractOf, req, res) => {
    const reply = Object.freeze({});
    /** @type {Entry} */
    const entry = { route, res, contract: null };
    pending.set(reply, entry);
    // 客户端在回应写完之前断开（刷新、弱网）：响应先于写完就 close。读完请求体后 req 自己也会 close，那不是断连，所以只听 res。
    // 断开后这条请求作废：读体阶段即弃，排队轮到时不进入口，不向引擎提交任何动作，也不回包、不记错。
    // 前面的中间件若是异步的，进到这里时连接可能已断：先看一次 destroyed。
    let gone = res.destroyed === true && res.writableEnded !== true;
    /** @type {Promise<void>} */
    const lost = new Promise((resolve) => {
      res.on?.('close', () => { if (res.writableEnded !== true) { gone = true; resolve(); } });
    });
    const drop = () => { pending.delete(reply); };
    try {
      if (gone) { drop(); return; }
      // 读体前取的合同只管读体上限；读体要等网络，其间读档或导入可能换了一局，所以读完体后重取，回包与入口处理都按换局后的这一局。
      const early = contractOf === undefined ? null : contractOf();
      entry.contract = early;
      /** @type {string} */
      let raw;
      try {
        const body = await Promise.race([readBody(req, early === null ? undefined : early.maxBodyBytes), lost.then(() => null)]);
        if (gone || body === null) { drop(); return; }
        raw = body;
      } catch (e) {
        // 读体中途断开：req 报 aborted 错，可能先于 res 的 close 到达，所以也看 req 自己是否未读完就已销毁。
        if (gone || (req.destroyed === true && req.complete === false)) { drop(); return; }
        if (!(e instanceof WireError) || e.code !== SIZE_CODE) throw e;
        // 读体阶段超限：流已停读；响应带 Connection: close，发完即关连接，不等客户端发完。
        res.set('Connection', 'close');
        postReply(reply, { result: 'rejected', code: e.code });
        return;
      }
      // 合同在轮到自己时才重取：排队期间前一个请求可能换了一局。
      await inTurn(async () => {
        if (gone) { drop(); return; }
        entry.contract = contractOf === undefined ? null : contractOf();
        if (trace) {
          if (refresh && trace.needsView(route, raw)) await refresh();
          if (gone) { drop(); return; }
          current = entry;
        }
        try { await handler(raw, reply); }
        finally { current = undefined; }
      });
    } catch (e) {
      if (pending.has(reply)) postReply(reply, failed(e));
      else if (codeOf(e) !== null) reportError(e);
    }
    if (pending.has(reply)) {
      postReply(reply, { result: 'error', code: reportError(new WireError('E-WIRE-REPLY', 'entry handler ended without a reply')) });
    }
  };

  const requestCap = Object.freeze({
    /** @param {string} route @param {EntryHandler} handler @param {ContractOf} [contract] */
    on(route, handler, contract) {
      if (!Object.hasOwn(routes,route)) throw new WireError('E-WIRE-ENVELOPE', 'route must be a wire_route code');
      if (trace && route === routes.menu) {
        // 若两次写操作间没有桌面刷新，从同一串行入口补读一次。绝不重放玩家的请求。
        refresh = async () => {
          const reply = Object.freeze({});
          const body = {payload:'ui', command:'view'};
          try {
            pending.set(reply, {route, body, contract:contract?.() ?? null});
            await handler(JSON.stringify(body), reply);
          } catch { trace.observe(route, body, {result:'error'}); }
          finally { pending.delete(reply); }
        };
        trace.attach(() => inTurn(async () => { if (trace.needsView()) await refresh(); }));
      }
      // 兜底回包本身也可能抛（如连接已断）：接住并记账，不让未处理的拒绝带垮进程。
      router.post(`/${route}`, (req, res) => { run(route, handler, contract, req, res).catch(failed); });
    },
    /** @template {object} B @param {WireDoc} wire @param {string} name @param {unknown} raw @returns {B} */
    narrow(wire, name, raw) {
      /** @type {B} */
      const body = narrow(wire, name, raw);
      if (current) current.body = current.route === routes.save_import ? {slot:Reflect.get(body,'slot')} : body;
      return body;
    },
  });
  const replyCap = Object.freeze({ send, postReply });
  return { requestCap, replyCap };
}
