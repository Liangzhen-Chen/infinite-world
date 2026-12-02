// 字节与文字的编解码 + 深拷贝（S1-1 卡 A 合并：原 clone.mjs 并入本文件）。
// 字节与文字（卷二 §2.9 第 1 条"专用项" :1047：kernel 自带 base64 码表逐字节查表，不用 Buffer、atob、TextDecoder；卷二 :983 导入的存档文件是 base64 的字节）。
// 三个函数：base64ToBytes（严格：非法字符、填充不合、长度不合、末位带非零残位都拒）、utf8ToText（严格：过长编码、代理区、越界、截断、孤立续字节都拒）、
// utf8Length（按 UTF-16 码元数出 UTF-8 字节数，导入长度上限的计量，卷二 :946 单位是 byte）。拒收一律返回 null，由调用方定码。
// 数值常数只从规则表 kernelConstants 来（与 det-math 同法，卷二 S10；加载入口 installByteConstants 收下，本文件不写 0、1、-1 以外的数值字面量）。
// 不读墙钟、不用随机数。

import { KernelError } from './errors.mjs';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const PAD = '=';
const CODE_STRUCT = 'E-DIM-STRUCT-FIELD';
const INT_KEYS = Object.freeze(['byteRadix', 'base64Radix', 'base64GroupChars', 'utf8ContinuationBase', 'utf8PayloadRadix', 'unicodeMax', 'surrogateFirst', 'surrogateLast']);
const LIST_KEYS = Object.freeze(['utf8LeadBases', 'utf8MinCodePoint']);

/** @type {Readonly<Record<string, any>> | null} */
let C = null;

/**
 * 加载入口收下 rules.kernelConstants 里的字节常数（kernel 组内用，不在 kernelApi）。缺键或类型不对即 E-DIM-STRUCT-FIELD。
 * @param {Record<string, any>} c
 * @returns {void}
 */
export function installByteConstants(c) {
  const bad = (k) => new KernelError(CODE_STRUCT, {}, `rules.kernelConstants.${k} missing or not usable by kernel/bytes.mjs`);
  /** @type {Record<string, any>} */
  const out = {};
  for (const k of INT_KEYS) { if (!Number.isInteger(c && c[k]) || c[k] < 1) throw bad(k); out[k] = c[k]; }
  for (const k of LIST_KEYS) { if (!Array.isArray(c && c[k]) || !c[k].every((v) => Number.isInteger(v) && v >= 1)) throw bad(k); out[k] = Object.freeze([...c[k]]); }
  // 码表长度就是 base64 的进制：两处不一致是登记错，启动即拒。
  if (ALPHABET[out.base64Radix - 1] === undefined || ALPHABET[out.base64Radix] !== undefined) throw bad('base64Radix');
  // 码元 → 码表下标（逐字节查表用）：表外的码元取到 -1 或 undefined。
  /** @type {number[]} */
  const digits = [];
  for (let i = 0; i < ALPHABET.length; i++) {
    const unit = ALPHABET.charCodeAt(i);
    while (digits.length <= unit) digits.push(-1);
    digits[unit] = i;
  }
  out.base64Digits = Object.freeze(digits);
  C = Object.freeze(out);
}

function k() {
  if (C === null) throw new Error('kernel/bytes.mjs: byte constants not installed (load order: installByteConstants)');
  return C;
}

/**
 * base64 文本 → 字节。字母表 A–Z a–z 0–9 + /，填充 `=` 只在末尾；字符数按组补齐；最后一组多出的位必须全零（规范编码，同字节同文本）。不合即 null。
 * @param {string} text
 * @returns {Uint8Array | null}
 */
export function base64ToBytes(text) {
  if (typeof text !== 'string') return null;
  const c = k();
  let end = text.length;
  while (end > 0 && PAD.indexOf(text[end - 1]) >= 0) end -= 1;
  const pads = text.length - end;
  const chars = end;
  const rest = chars % c.base64GroupChars;
  if (rest === 1 || pads !== (rest === 0 ? 0 : c.base64GroupChars - rest)) return null;
  const { base64Radix: radix, byteRadix, base64Digits: digits } = c;
  // 字节数不多于字符数：先按字符数开，末尾截到实际长度。
  const bytes = new Uint8Array(chars);
  let size = 0;
  let acc = 0;
  let scale = 1;
  for (let i = 0; i < chars; i++) {
    const v = digits[text.charCodeAt(i)];
    if (v === undefined || v < 0) return null;
    acc = acc * radix + v;
    scale *= radix;
    while (scale >= byteRadix) {
      scale /= byteRadix;
      bytes[size++] = Math.floor(acc / scale);
      acc %= scale;
    }
  }
  return acc === 0 ? bytes.subarray(0, size) : null;
}

/**
 * UTF-8 字节 → 文字，严格：最短编码、不含代理区码点、不超 U+10FFFF、续字节齐全、无孤立续字节；不合即 null。
 * @param {ArrayLike<number>} bytes
 * @returns {string | null}
 */
export function utf8ToText(bytes) {
  const c = k();
  const { byteRadix, utf8LeadBases: leads, utf8ContinuationBase: continuation } = c;
  let out = '';
  // 码点攒满一批（byteRadix 个）再拼成串：逐个拼会留下很深的拼接链，大文本展开很慢。
  /** @type {number[]} */
  let batch = [];
  let i = 0;
  while (i < bytes.length) {
    if (batch.length >= byteRadix) { out += String.fromCodePoint(...batch); batch = []; }
    const b = bytes[i];
    if (b < continuation) { batch.push(b); i += 1; continue; }
    let n = 0;
    for (let j = 1; j < leads.length; j++) if (b >= leads[j - 1] && b < leads[j]) n = j;
    if (n === 0) return null;
    let cp = b - leads[n - 1];
    for (let j = 1; j <= n; j++) {
      const x = bytes[i + j];
      if (x === undefined || x < continuation || x >= leads[0]) return null;
      cp = cp * c.utf8PayloadRadix + (x - continuation);
    }
    if (cp < c.utf8MinCodePoint[n - 1] || cp > c.unicodeMax || (cp >= c.surrogateFirst && cp <= c.surrogateLast)) return null;
    batch.push(cp);
    i += n + 1;
  }
  return out + String.fromCodePoint(...batch);
}

/**
 * 一个字串编成 UTF-8 的字节数（按 UTF-16 码元累加：1 字节、2 字节、3 字节三档，代理对每个码元记 2，两个码元共 4 字节，与 UTF-8 一致；孤立代理按同一档，只会多算）。
 * @param {string} s
 * @returns {number}
 */
export function utf8Length(s) {
  const c = k();
  const [oneMax, twoMax] = c.utf8MinCodePoint;
  const { surrogateFirst, surrogateLast } = c;
  let total = s.length;
  for (let i = 0; i < s.length; i++) {
    const u = s.charCodeAt(i);
    if (u < oneMax) continue;
    total += 1;
    if (u >= twoMax && (u < surrogateFirst || u > surrogateLast)) total += 1;
  }
  return total;
}

// kernelApi `clone`（原 clone.mjs 并入；卷二 §2.7 kernelApi :599）：全仓库唯一可用 structuredClone 的文件（§2.9 第 1 条"专用项"、
// 全局对象白名单 kernel 行；B2-14）。别的文件要深拷贝一律调本函数。
/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function clone(value) {
  return /** @type {T} */ (copyOf(value));
}

/** 普通对象、数组与原始值逐层复制（存档数据都是这样，比 structuredClone 快得多）；别的（Map、Date、函数等）照旧交 structuredClone。 @param {unknown} v @returns {unknown} */
function copyOf(v) {
  if (v === null || typeof v !== 'object') return typeof v === 'function' || typeof v === 'symbol' ? structuredClone(v) : v;
  if (Array.isArray(v)) return Object.keys(v).length === v.length ? v.map(copyOf) : structuredClone(v);
  if (Object.getPrototypeOf(v) !== Object.prototype || Object.hasOwn(v, '__proto__')) return structuredClone(v);
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const k of Object.keys(v)) out[k] = copyOf(Reflect.get(v, k));
  return out;
}

/**
 * 深冻结（就地 Object.freeze 递归到每层，返回原值）：装配后的世界数据 docData（SLIM-1A）用。kernel/rx.mjs 另有一份私有同名函数未并过来：
 * rx.mjs 在门禁检测器的导入闭包里，改它会动全部相关判据指纹（S12-13），待判据升版时再并。
 * @template T
 * @param {T} v
 * @returns {T}
 */
export function deepFreeze(v) {
  if (v && typeof v === 'object') { Object.values(v).forEach(deepFreeze); Object.freeze(v); }
  return v;
}
