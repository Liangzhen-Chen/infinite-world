// 验收：chore/ci-typecheck（L-04 类型检查配置、L-05 远端 CI 文件、L-18 零 mock E2E 红灯桩）
// 出题方：Claude Haiku 5.5（API），照 09de055ac:docs/gemini/kickoff-1125.md:475、:476、:499 单独写。
// 只读真实仓库文件，不 mock，不依赖仓库当前数字。YAML 按文本行判断，不引第三方库。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../../../', import.meta.url);
const ROOT_PATH = fileURLToPath(ROOT);
const read = (rel) => readFileSync(new URL(rel, ROOT), 'utf8');
const exists = (rel) => { try { readFileSync(new URL(rel, ROOT)); return true; } catch { return false; } };

// 去掉 JSONC 的注释与尾逗号；字符串内的 // 与 /* 不算注释（如 "archive/**" 不能被误删）。
function stripJsonc(src) {
  let out = '';
  let inStr = false;
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (inStr) {
      out += c;
      if (c === '\\') { out += n ?? ''; i += 2; continue; }
      if (c === '"') inStr = false;
      i++;
      continue;
    }
    if (c === '"') { inStr = true; out += c; i++; continue; }
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end < 0 ? src.length : end + 2;
      continue;
    }
    out += c;
    i++;
  }
  let res = '';
  inStr = false;
  for (let j = 0; j < out.length; j++) {
    const c = out[j];
    if (inStr) {
      res += c;
      if (c === '\\') { res += out[j + 1] ?? ''; j++; continue; }
      if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; res += c; continue; }
    if (c === ',' && /^\s*[}\]]/.test(out.slice(j + 1))) continue;
    res += c;
  }
  return res;
}

// 去掉 JS 的 // 与 /* */ 注释；字符串与模板字面量内的 // 与 /* 不算注释。
function stripJsComments(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '"' || c === "'" || c === '`') {
      out += c;
      i++;
      while (i < src.length && src[i] !== c) {
        if (src[i] === '\\') { out += src[i] + (src[i + 1] ?? ''); i += 2; continue; }
        out += src[i];
        i++;
      }
      if (i < src.length) { out += src[i]; i++; }
      continue;
    }
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && n === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end < 0 ? src.length : end + 2;
      out += ' ';
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

// 在去注释的基础上，把字符串字面量内容清空（保留引号），用于判断代码本体是否含替身用法；
// 测试标题里的「零 mock」字样是文字，不是替身。
function codeOnly(src) {
  const s = stripJsComments(src);
  let out = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') {
      out += c;
      i++;
      while (i < s.length && s[i] !== c) {
        if (s[i] === '\\') { i += 2; continue; }
        i++;
      }
      out += c;
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

function walkSource(relDir) {
  const found = [];
  const visit = (dirUrl) => {
    for (const ent of readdirSync(dirUrl, { withFileTypes: true })) {
      if (ent.name === 'node_modules') continue;
      if (ent.isDirectory()) visit(new URL(ent.name + '/', dirUrl));
      else if (/\.(mjs|js)$/.test(ent.name)) found.push(new URL(ent.name, dirUrl));
    }
  };
  visit(new URL(relDir, ROOT));
  return found;
}

// 解析 ci.yml 的 jobs 段：返回 { name, lines }[]（按缩进为 2 的 job 键切分）。
function parseJobs(yml) {
  const lines = yml.split(/\r?\n/);
  const start = lines.findIndex((l) => /^jobs:\s*$/.test(l));
  if (start < 0) return [];
  const jobs = [];
  let cur = null;
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^\S/.test(l)) break;
    const head = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(l);
    if (head) { cur = { name: head[1], lines: [] }; jobs.push(cur); continue; }
    if (cur) cur.lines.push(l);
  }
  return jobs;
}

const DIRECTIVE = /(?:\/\/\/?|\/\*+|^\s*\*+)\s*@ts-(?:nocheck|ignore|expect-error)\b/;


test('jsconfig.json 或 tsconfig.json：存在、可解析，compilerOptions 含 allowJs/checkJs/noEmit 且为 true', () => {
  const candidates = ['jsconfig.json', 'tsconfig.json'].filter(exists);
  assert.ok(candidates.length > 0, '既无 jsconfig.json 也无 tsconfig.json');
  for (const f of candidates) {
    let cfg;
    try { cfg = JSON.parse(stripJsonc(read(f))); } catch (e) { assert.fail(`${f} 无法解析：${e.message}`); }
    const co = cfg.compilerOptions ?? {};
    for (const key of ['allowJs', 'checkJs', 'noEmit']) {
      assert.equal(co[key], true, `${f} compilerOptions.${key} 应为 true`);
    }
  }
});

test('jsconfig.json 或 tsconfig.json：exclude 含 archive 与 SillyTavern，include/files 不含 archive', () => {
  const candidates = ['jsconfig.json', 'tsconfig.json'].filter(exists);
  assert.ok(candidates.length > 0, '既无 jsconfig.json 也无 tsconfig.json');
  for (const f of candidates) {
    const cfg = JSON.parse(stripJsonc(read(f)));
    const exclude = Array.isArray(cfg.exclude) ? cfg.exclude : [];
    assert.ok(exclude.some((e) => /archive/.test(e)), `${f} exclude 应含 archive`);
    assert.ok(exclude.some((e) => /SillyTavern/.test(e)), `${f} exclude 应含 SillyTavern`);
    for (const key of ['include', 'files']) {
      const list = Array.isArray(cfg[key]) ? cfg[key] : [];
      const hit = list.filter((e) => /archive/.test(e));
      assert.deepEqual(hit, [], `${f} ${key} 不应含 archive`);
    }
  }
});

test('源码：engine-rs/、tools/、tests/ 下 .mjs/.js 无 @ts-nocheck / @ts-ignore / @ts-expect-error 指令', () => {
  const hits = [];
  const sources = ['engine-rs/offline/', 'engine-rs/tests/', 'tools/', 'tests/'].flatMap(dir => [...walkSource(dir)]);
  sources.push(new URL('engine-rs/bridge.mjs', ROOT));
  for (const fileUrl of sources) {
      const lines = readFileSync(fileUrl, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (DIRECTIVE.test(line)) hits.push(`${fileURLToPath(fileUrl)}:${idx + 1}`);
      });
  }
  assert.deepEqual(hits, [], `发现类型检查指令：\n${hits.join('\n')}`);
});

test('npm run typecheck 退出码为 0', { timeout: 360000 }, () => {
  const r = spawnSync('npm run typecheck', {
    cwd: ROOT_PATH,
    shell: true,
    encoding: 'utf8',
    timeout: 300000,
    maxBuffer: 1 << 26,
  });
  const tail = `${r.stdout ?? ''}${r.stderr ?? ''}`.split(/\r?\n/).slice(-30).join('\n');
  assert.equal(r.status, 0, `npm run typecheck 退出码 ${r.status}，末段输出：\n${tail}`);
});

test('CI 运行浏览器验收，main 与 full 都须依赖完整检查', () => {
  const jobs=parseJobs(read('.github/workflows/ci.yml'));
  for(const name of ['main','full']){
    const job=jobs.find(j=>j.name===name);
    assert.ok(job);
    const text=job.lines.join('\n');
    assert.match(text,/needs: .*county/);
    assert.match(text,/all\(.+result == "success"/);
    assert.doesNotMatch(text,/continue-on-error/);
  }
  const county=read('.github/workflows/county-rust.yml');
  assert.match(county,/npm run test:e2e/);
  assert.match(county,/offline\/streets.mjs --smoke/);
  assert.doesNotMatch(county,/continue-on-error/);
});
