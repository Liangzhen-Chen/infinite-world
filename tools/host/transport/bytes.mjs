const INT_KEYS = Object.freeze(['surrogateFirst', 'surrogateLast']);
const LIST_KEYS = Object.freeze(['utf8MinCodePoint']);

/** @type {Readonly<Record<string, any>> | null} */
let C = null;

/**
 * 加载入口收下 rules.kernelConstants 里的字节常数（kernel 组内用，不在 kernelApi）。缺键或类型不对即 E-DIM-STRUCT-FIELD。
 * @param {Record<string, any>} c
 * @returns {void}
 */
export function installByteConstants(c) {
  const bad = (k) => new TypeError( `rules.kernelConstants.${k} missing or not usable by kernel/bytes.mjs`);
  /** @type {Record<string, any>} */
  const out = {};
  for (const k of INT_KEYS) { if (!Number.isInteger(c && c[k]) || c[k] < 1) throw bad(k); out[k] = c[k]; }
  for (const k of LIST_KEYS) { if (!Array.isArray(c && c[k]) || !c[k].every((v) => Number.isInteger(v) && v >= 1)) throw bad(k); out[k] = Object.freeze([...c[k]]); }
  C = Object.freeze(out);
}

function k() {
  if (C === null) throw new Error('kernel/bytes.mjs: byte constants not installed (load order: installByteConstants)');
  return C;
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
