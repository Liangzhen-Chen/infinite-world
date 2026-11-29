// feat/alive-1b 黑盒验收共用支撑（出题方 haiku-orca-test-alive-1b）。
// 只做：读数据表（运行期现读，不写死数值）、按卷文公式手算期望、从真实存档字节里找人物与状态实例。
// 不 mock 任何内核、规则或入口；全部推进经真 express 宿主 + fetch（wire-host.mjs）。
// 数据表缺口（如 bneed_water 的 reserveDaysRX、metabolism 曲线）按「未找到」抛错，测试红，不编数。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { startHost, act, saveAt, loadAt, exportAt, unpack, view } from '../../support/wire-host.mjs';
import * as plugin from '../../../server-plugin/index.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const readJson = (/** @type {string} */ rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));

/** 运行期现读的数据表。缺哪个键就抛「未找到」。 */
export function loadData() {
  const health = readJson('world/rules/tables/health.json');
  const body = readJson('world/rules/tables/body.json');
  const species = readJson('world/ontology/dimensions/species.json');
  const vocab = readJson('world/ontology/dimensions/_vocab.json');
  const status = readJson('world/ontology/dimensions/status.json');
  const item = readJson('world/ontology/dimensions/item.json');
  const rowOfTable = (/** @type {any} */ doc, /** @type {string} */ key) => {
    const r = (doc.rows ?? []).find((x) => x.key === key);
    if (!r) throw new Error(`[数据未找到] ${key}`);
    return r.value;
  };
  const metabolism = rowOfTable(body, 'metabolism');
  if (metabolism === undefined) throw new Error('[数据未找到] rules.body.metabolism（卷四 §4.7）');
  const tickMinutes = health.tickMinutes;
  if (!Number.isInteger(tickMinutes)) throw new Error('[数据未找到] rules.health.tickMinutes（卷二十一 §2.5）');
  const bodyNeed = vocab.families?.body_need?.entries;
  if (!bodyNeed) throw new Error('[数据未找到] 词表族 body_need（卷二十一 §2.4、§4.4.5）');
  return { health, metabolism, tickMinutes, species: species.rows, bodyNeed, statusRows: status.rows, itemRows: item.rows };
}

/** 分段线性查表（卷四 T-1、T-3 的曲线；端外按端点取值）。 */
export function curve(/** @type {number[][]} */ points, /** @type {number} */ x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x <= x1) return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

/**
 * 求 RX 式（只许数字、四则、括号，以及 subject.<维度>、need0、rules.health.<键> 三类名字）。
 * 字串 "1" 之类的纯数直接是常数。出现其他名字即抛错（与 R21-4.2 的收窄一致，不静默求值）。
 */
export function evalRx(/** @type {string|number} */ expr, /** @type {{subject: Record<string, number>, need0: number, health: Record<string, number>}} */ env) {
  if (typeof expr === 'number') return expr;
  let s = String(expr).replace(/subject\.(\w+)/g, (_, k) => {
    if (typeof env.subject[k] !== 'number') throw new Error(`[数据未找到] subject.${k}`);
    return `(${env.subject[k]})`;
  });
  s = s.replace(/rules\.health\.(\w+)/g, (_, k) => {
    if (typeof env.health[k] !== 'number') throw new Error(`[数据未找到] rules.health.${k}`);
    return `(${env.health[k]})`;
  });
  s = s.replace(/\bneed0\b/g, `(${env.need0})`);
  if (!/^[\d\s.+\-*/()e]*$/.test(s)) throw new Error(`RX 式含未识别名字：${expr}`);
  // eslint-disable-next-line no-new-func
  return Function(`"use strict"; return (${s});`)();
}

/** 稳定序列化（键排序），用于逐位比较。 */
export function canon(/** @type {any} */ v) {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/** 在存档各片里找所有 kind 为 person 的记录，返回 Map<id, props>。id 取其外层键名。 */
export function personsOf(/** @type {any} */ pkg) {
  const out = new Map();
  const walk = (/** @type {any} */ node, /** @type {string|null} */ key) => {
    if (!node || typeof node !== 'object') return;
    if (node.kind === 'person' && key !== null) out.set(key, node.props ?? node);
    for (const [k, v] of Object.entries(node)) walk(v, k);
  };
  for (const text of Object.values(pkg.shards)) {
    try { walk(JSON.parse(text), null); } catch { /* 非 JSON 片跳过 */ }
  }
  return out;
}

/**
 * 找所有 status 为 statusId 且带数值 severity 的实例，按外层最近的人物 id 归属。
 * 返回 Map<personId, severity[]>（同一人同一状态可能多条，按出现序）。
 */
export function instancesOf(/** @type {any} */ pkg, /** @type {Set<string>} */ personIds, /** @type {string[]} */ statusIds) {
  const want = new Set(statusIds);
  const out = new Map();
  const walk = (/** @type {any} */ node, /** @type {string|undefined} */ owner) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.status === 'string' && want.has(node.status) && typeof node.severity === 'number' && owner) {
      if (!out.has(owner)) out.set(owner, []);
      out.get(owner).push({ status: node.status, severity: node.severity, raw: node });
    }
    for (const [k, v] of Object.entries(node)) walk(v, personIds.has(k) ? k : owner);
  };
  for (const text of Object.values(pkg.shards)) {
    try { walk(JSON.parse(text), undefined); } catch { /* 跳过 */ }
  }
  return out;
}

/** 存档中的全部 hk_* 持有边，返回数组 {kind, holder, subject}。 */
export function holdingEdgesOf(/** @type {any} */ pkg) {
  const edges = [];
  const walk = (/** @type {any} */ node) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.kind === 'string' && node.kind.startsWith('hk_') && 'holder' in node && 'subject' in node) {
      edges.push({ kind: node.kind, holder: node.holder, subject: node.subject });
    }
    for (const v of Object.values(node)) walk(v);
  };
  for (const text of Object.values(pkg.shards)) {
    try { walk(JSON.parse(text)); } catch { /* 跳过 */ }
  }
  return edges;
}

/** 开局：新建化身（与 vertical-slice-smoke 第 2 步同一真实动作），返回 {host, B}。 */
export async function bootOpened(/** @type {string} */ saveRoot) {
  const h = await startHost({ plugin, saveRoot });
  const v = await view(h.base);
  if (v.json?.result !== 'ok') throw new Error(`开局 view 未 ok：${v.text}`);
  const r = await act(h.base, 'act_choose_origin', { species: 0, origin: 0, place: 0, lodge: 0 });
  if (r.json?.result !== 'ok') throw new Error(`act_choose_origin 未 ok：${r.text}`);
  return h;
}

/** 推进若干分钟（真实动作 act_wait），返回响应；不 ok 即抛错并带原文。 */
export async function waitMinutes(/** @type {string} */ base, /** @type {number} */ minutes) {
  const r = await act(base, 'act_wait', {}, { minutes });
  if (r.json?.result !== 'ok') throw new Error(`act_wait ${minutes} 未 ok：${r.text}`);
  return r;
}

/** 存档一份并导出，返回解包后的存档。 */
export async function snapshot(/** @type {string} */ base, /** @type {number} */ slot) {
  const s = await saveAt(base, slot);
  if (s.json?.result !== 'ok') throw new Error(`存槽 ${slot} 未 ok：${s.text}`);
  const e = await exportAt(base, slot);
  return unpack(e.buf);
}

export { saveAt, loadAt, exportAt, unpack, act, view };
