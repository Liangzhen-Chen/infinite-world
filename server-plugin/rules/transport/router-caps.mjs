// 宿主路由能力（卷二 :972–:983、:993、:1010、:1017、:1050；S1-3b）：RequestCap、ReplyCap 与 ReplyHandle，回应通道 postReply 并入本文件。
// 落位勘误（主会话裁定，S1-3 接口草案 §1 kernel 落位 A）：卷二 kernel/transport/router-caps.mjs、reply-channel.mjs → rules/transport/router-caps.mjs（kernel 15/15）。
// 阶段性缺环（裁定 Q4）：outputGate（第 3–5 环）未迁回，postReply 直接经本文件的 send 发 ReplyResult（无文字，不需筛查）；迁回时 postReply 改交 onReply 订阅者，入口文件不动。
// 句柄表与 responseId 计数都是 createRouterCaps 的闭包局部，不放模块顶层。
// 串行：同一个 router（一个宿主会话）上的各路由，读完请求体后排一条队，前一个处理函数（连同它返回的 Promise）结束才起下一个——处理函数读写共享的当前世界，不许交错。读体在队外，慢请求体不堵别人。
// 合同（contract，可选，requestCap.on 的第三参数）：每次请求调用两次（读体前一次，只取读体上限；读完体后一次，回包与入口处理按换局后的这一局），从当前这一局取 {wire, maxBodyBytes}；有合同的路由，请求体读流时按字节数限长（超限 E-SAVE-IMPORT-SIZE），
// 回应发出前按 schema:reply-result-v1 核一遍（不合 E-WIRE-ENVELOPE，坏内容不发出）。不传合同的路由（测试探针）不核、不限长。

import { KernelError, reportError, codeOf } from '../../kernel/errors.mjs';
import { T } from '../../kernel/handles.mjs';
import { checkValue } from '../../kernel/validate/types.mjs';
import { canonical } from '../../kernel/storage.mjs';
import { stateMemo } from '../../kernel/memo.mjs';
import { utf8Length } from '../../kernel/bytes.mjs';

/** @typedef {Readonly<object>} ReplyHandle 每请求一个、一次一用的不透明句柄（卷二 :993） */
/** @typedef {{result: string} & Record<string, unknown>} ReplyResult 只含代号、数值与实体 id（schema:reply-result-v1） */
/** @typedef {(raw: unknown, reply: ReplyHandle) => unknown} EntryHandler 入口处理函数：收请求体原文（unknown）与句柄 */
/** @typedef {{body?: unknown, setEncoding: (enc: string) => void, on: (event: string, fn: (chunk?: unknown) => void) => void, pause: () => void}} HostRequest 宿主请求（只用到的部分） */
/** @typedef {{set: (name: string, value: string) => HostResponse, send: (body: string | Uint8Array) => void}} HostResponse 宿主响应（只用到的部分） */
/** @typedef {{post: (path: string, fn: (req: HostRequest, res: HostResponse) => void) => void}} HostRouter 宿主路由（只用到的部分） */
/** @typedef {{discriminator?: string, variants?: Record<string, Record<string, unknown>>} & Record<string, unknown>} WireSchema */
/** @typedef {{enums: Record<string, string[]>, exportFormat: string, schemas: Record<string, WireSchema>}} WireDoc world/schema/wire-v1.json */
/** @typedef {{wire: WireDoc, maxBodyBytes: number}} WireContract 一条路由的合同：本局的 wire 文档与请求体字节上限（rules.host.saveImportMaxBytes） */
/** @typedef {() => WireContract} ContractOf 每次请求开始时调一次，取当前这一局（读档换局后即新局）的合同 */

/** 请求体超限：读体阶段的拒收，run 回 rejected + 本码（不进处理函数）。 */
const SIZE_CODE = 'E-SAVE-IMPORT-SIZE';
const tooBig = () => new KernelError(SIZE_CODE, {}, 'request body exceeds the byte limit');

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
// 枚举核对环境的缓存名与依赖：wire 文档随世界数据深冻结，按文档对象经 stateMemo 只建一次（同 rules/load/registry.mjs 的 ruleValue）；没冻结的文档可能被原地改，现建不缓存。
const WIRE_ENV_MEMO = 'rules/transport/router-caps.mjs#wireEnv';
const WIRE_ENV_INPUTS = Object.freeze([Object.freeze(['enums'])]);

/**
 * 交 checkValue 的枚举核对环境。checkValue 按「值 → 所属族」查枚举（同词表族的查法），故 wire.enums 各族的值须互不相同，重了是登记错（抛出的不缓存）。
 * @param {WireDoc} wire
 */
function wireEnv(wire) {
  const build = () => {
    const index = new Map();
    for (const [family, values] of Object.entries(wire.enums)) {
      for (const v of values) {
        if (index.has(v)) throw new KernelError('E-DIM-ID-DUPLICATE', {}, `wire enum value ${v} appears in two families`);
        index.set(v, { family });
      }
    }
    return { vocab: { families: new Set(Object.keys(wire.enums)), index } };
  };
  return Object.isFrozen(wire) && Object.isFrozen(wire.enums) ? stateMemo(wire, undefined, [WIRE_ENV_MEMO], build, WIRE_ENV_INPUTS) : build();
}

/**
 * 按 schema 核一个已是 JSON 值的内容（上行收窄与下行回应共用，卷二 :983 上下行 schema 只有一份数据源）：有判别字段的取对应变体 → kernel/validate/types.mjs#checkValue 核字段。
 * 枚举族取 wire.enums（数据），卷二 §1.9 的代码内封闭枚举由 checkValue 自查 CODE_ENUMS。不合一律 E-WIRE-ENVELOPE。
 * @param {WireDoc} wire 世界数据里的 wire 文档 @param {string} name schema 名 @param {unknown} body JSON 值
 */
function checkWire(wire, name, body) {
  const fail = (/** @type {string} */ why) => new KernelError('E-WIRE-ENVELOPE', {}, `${name}: ${why}`);
  const schema = wire.schemas[name];
  const tag = schema.discriminator === undefined ? undefined : body !== null && typeof body === 'object' ? Reflect.get(body, schema.discriminator) : undefined;
  const def = schema.discriminator === undefined ? schema : typeof tag === 'string' && Object.hasOwn(schema.variants, tag) ? schema.variants[tag] : null;
  if (def === null) throw fail('unknown payload variant');
  const env = wireEnv(wire);
  /** @type {unknown[]} */
  const errs = [];
  checkValue(def, body, env, { path: '' }, (/** @type {unknown} */ e) => errs.push(e));
  if (errs.length > 0) throw fail(JSON.stringify(errs[0]));
}

/**
 * 按 world/schema/wire-v1.json 收窄请求体（卷二 :983）：JSON 解析 → checkWire。不合一律 E-WIRE-ENVELOPE。
 * 收窄后的形状由调用方按所用 schema 声明（B）。
 * @template {object} B
 * @param {WireDoc} wire 世界数据里的 wire 文档 @param {string} name schema 名 @param {unknown} raw 请求体原文 @returns {B}
 */
function narrow(wire, name, raw) {
  let body;
  try { body = JSON.parse(String(raw)); } catch { throw new KernelError('E-WIRE-ENVELOPE', {}, `${name}: body is not JSON`); }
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
 * @param {HostRouter} router 宿主（SillyTavern）交入的 express Router
 */
export function createRouterCaps(router) {
  /** @type {Map<ReplyHandle, {res: HostResponse, contract: WireContract | null}>} 未回应的句柄 → 宿主响应对象与这次请求的合同 */
  const pending = new Map();
  let responseId = 0;
  const R = T.code_enum.reply_result;
  const BODY = T.code_enum.wire_body;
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
    if (entry === undefined) throw new KernelError('E-WIRE-REPLY', {}, 'ReplyHandle already used or unknown');
    return entry;
  };
  /** @param {ReplyHandle} reply */
  const take = (reply) => {
    const { res } = peek(reply);
    pending.delete(reply);
    return res;
  };
  /** @param {ReplyHandle} reply @param {string | Uint8Array} body 字节须是 Buffer（express 原样发） @param {string} wireBody */
  const send = (reply, body, wireBody) => {
    if (!BODY.is(wireBody)) throw new KernelError('E-WIRE-ENVELOPE', {}, 'wire_body must be a wire_body code');
    take(reply).set('wire_body', wireBody).send(body);
  };
  /** @param {ReplyHandle} reply @param {ReplyResult} result */
  const postReply = (reply, result) => {
    if (result === null || typeof result !== 'object' || !R.is(result.result)) throw new KernelError('E-WIRE-ENVELOPE', {}, 'ReplyResult.result must be a reply_result code');
    const { contract } = peek(reply);
    const text = canonical(result);
    // 核的是真正发出去的那份 JSON；核不过时句柄还没用掉。
    if (contract !== null) checkWire(contract.wire, REPLY_SCHEMA, JSON.parse(text));
    const res = take(reply);
    responseId += 1;
    res.set('wire_body', BODY.envelope).set('responseId', String(responseId)).send(text);
  };
  /**
   * 入口抛出的错误（卷二:1017 回应必只含错误代号）：带登记码的报 report 并回 error + 该码；不带登记码的按「处理结束时还没有回应」同一情形，
   * 报并回 error + E-WIRE-REPLY（与下面未回应补回同码，不自造码）。
   * @param {unknown} e @returns {ReplyResult}
   */
  const failed = (e) => ({ result: R.error, code: reportError(codeOf(e) === null ? new KernelError('E-WIRE-REPLY', {}, 'entry handler threw without a registered code') : e) });

  /** @param {EntryHandler} handler @param {ContractOf | undefined} contractOf @param {HostRequest} req @param {HostResponse} res */
  const run = async (handler, contractOf, req, res) => {
    const reply = Object.freeze({});
    /** @type {{res: HostResponse, contract: WireContract | null}} */
    const entry = { res, contract: null };
    pending.set(reply, entry);
    try {
      // 读体前取的合同只管读体上限；读体要等网络，其间读档或导入可能换了一局，所以读完体后重取，回包与入口处理都按换局后的这一局。
      const early = contractOf === undefined ? null : contractOf();
      entry.contract = early;
      /** @type {string} */
      let raw;
      try {
        raw = await readBody(req, early === null ? undefined : early.maxBodyBytes);
      } catch (e) {
        if (!(e instanceof KernelError) || e.code !== SIZE_CODE) throw e;
        // 读体阶段超限：流已停读；响应带 Connection: close，发完即关连接，不等客户端发完。
        res.set('Connection', 'close');
        postReply(reply, { result: R.rejected, code: e.code });
        return;
      }
      // 合同在轮到自己时才重取：排队期间前一个请求可能换了一局。
      await inTurn(async () => {
        entry.contract = contractOf === undefined ? null : contractOf();
        await handler(raw, reply);
      });
    } catch (e) {
      if (pending.has(reply)) postReply(reply, failed(e));
      else if (codeOf(e) !== null) reportError(e);
    }
    if (pending.has(reply)) {
      postReply(reply, { result: R.error, code: reportError(new KernelError('E-WIRE-REPLY', {}, 'entry handler ended without a reply')) });
    }
  };

  const requestCap = Object.freeze({
    /** @param {string} route @param {EntryHandler} handler @param {ContractOf} [contract] */
    on(route, handler, contract) {
      if (!T.code_enum.wire_route.is(route)) throw new KernelError('E-WIRE-ENVELOPE', {}, 'route must be a wire_route code');
      // 兜底回包本身也可能抛（如连接已断）：接住并记账，不让未处理的拒绝带垮进程。
      router.post(`/${route}`, (req, res) => { run(handler, contract, req, res).catch(failed); });
    },
    narrow,
  });
  const replyCap = Object.freeze({ send, postReply });
  return { requestCap, replyCap };
}
