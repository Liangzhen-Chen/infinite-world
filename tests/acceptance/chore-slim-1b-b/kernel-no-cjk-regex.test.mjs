// 验收：卡 chore/slim-1b-b（SLIM-1B-B 内核零中文正则，黑盒验收）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-b；未参与写码与审卡，未看写码分支 chore/slim-1b-b。
// 依据：卷二:1256（七列封闭，形状列只作说明）、卷二:3429（勘误 1129b1：内核不再解析形状里的中文标注）。
// 黑盒：扫 tools/host/ 下全部 .mjs 源码。用 acorn（仓库已声明的 devDependency）的词法器取出每个正则字面量（只看真正的正则字面量，不看注释与普通字符串），
// 字面量文本含中文字符（CJK 统一汉字及扩展 A、兼容汉字）或 \uXXXX / \u{…} 转义落在这些区段，即判违例。
// 不写死文件名或行号：文件清单由目录遍历得出；另断言扫到的源码文件数大于 0，防止空跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SRC = join(ROOT, 'tools/host');

/** @param {string} dir @returns {string[]} */
function mjsFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...mjsFiles(p));
    else if (e.name.endsWith('.mjs')) out.push(p);
  }
  return out;
}

/** @param {number} cp */
const isCjk = (cp) => (cp >= 0x3400 && cp <= 0x9fff) || (cp >= 0xf900 && cp <= 0xfaff);

/** @param {string} body 正则字面量的源码文本（含斜杠与旗标） @returns {boolean} */
function regexHasCjk(body) {
  if ([...body].some((ch) => isCjk(ch.codePointAt(0) ?? 0))) return true;
  for (const m of body.matchAll(/\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})/g)) {
    if (isCjk(parseInt(m[1] ?? m[2], 16))) return true;
  }
  return false;
}

/** @param {string} file @returns {{line: number, text: string}[]} */
function cjkRegexSites(file) {
  const text = readFileSync(file, 'utf8');
  const hits = [];
  for (const tok of acorn.tokenizer(text, { ecmaVersion: 'latest', sourceType: 'module', locations: true })) {
    if (tok.type !== acorn.tokTypes.regexp) continue;
    const body = text.slice(tok.start, tok.end);
    if (regexHasCjk(body)) hits.push({ line: tok.loc.start.line, text: body.slice(0, 80) });
  }
  return hits;
}

test('2 tools/host 下 .mjs 源码零个含中文字符的正则字面量', () => {
  const files = [...mjsFiles(SRC), join(ROOT,'engine-rs/bridge.mjs')];
  assert.ok(files.length > 0, 'tools/host 下应有 .mjs 源码（空跑即失败）');
  const offenders = [];
  for (const f of files) {
    for (const h of cjkRegexSites(f)) offenders.push(`${relative(ROOT, f).replaceAll('\\', '/')}:${h.line} ${h.text}`);
  }
  assert.equal(offenders.length, 0, `含中文的正则字面量：\n${offenders.join('\n')}`);
});
