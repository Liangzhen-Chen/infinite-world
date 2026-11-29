// SLIM-1B-A 黑盒验收 ② 三方模型族判据仍在且仍拦：从 tools/ 下按导出名找到判据模块（不写死文件名），
// 写码与审卡同族 → 给出违规；三族互异 → 空。tools/dispatch/dispatch.mjs 仍 import 该模块，派前入口 checkRoleModel 行为不变。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-a。依据：卷十二:108、卷十二:163（见 出题.md）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const JUDGE_EXPORT = /^export\s+function\s+modelFamilyReasons\b/m;

function modulesUnder(dir) {
  const out = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const p = join(ROOT, dir, name);
    if (statSync(p).isDirectory()) out.push(...modulesUnder(join(dir, name)));
    else if (/\.(mjs|js)$/.test(name)) out.push(p);
  }
  return out;
}

// 导出 modelFamilyReasons 的定义点：按导出名找，不看文件名。
const defining = modulesUnder('tools').filter((p) => JUDGE_EXPORT.test(readFileSync(p, 'utf8')));

test('2a 模型族判据只定义一处（恰一个模块 export 了 modelFamilyReasons）', () => {
  assert.equal(defining.length, 1, `定义点应恰一个，实际：${defining.map((p) => p.slice(ROOT.length)).join('、') || '无'}`);
});

const mod = defining.length === 1 ? await import(pathToFileURL(defining[0]).href) : {};

test('2b 判据模块导出 modelFamilies 与 modelFamilyReasons 两个函数', () => {
  assert.equal(typeof mod.modelFamilies, 'function', '判据模块应导出 modelFamilies');
  assert.equal(typeof mod.modelFamilyReasons, 'function', '判据模块应导出 modelFamilyReasons');
});

// 最小规矩形状：判据只读 party.modelField 与 party.roles（写码、出题、其后为审卡）。
const RULES = { party: { modelField: '模型', roles: ['写码', '出题', '审卡'] } };
const families = (model) => mod.modelFamilies(model);
const judge = (writer, tester, reviewer) => mod.modelFamilyReasons(
  RULES,
  { 写码: families(writer), 出题: families(tester), 审卡: families(reviewer) },
  '派卡.md',
  '三方标识',
);

test('2c 写码与审卡同族（都是 Sonnet）→ 给出违规', () => {
  const reasons = judge('claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-sonnet-5-5');
  assert.ok(reasons.length > 0, '写码与审卡同族应报违规');
});

test('2d 写码与出题同族（都是 Haiku）→ 给出违规', () => {
  const reasons = judge('claude-haiku-5-5', 'claude-haiku-5-5', 'claude-opus-5-5');
  assert.ok(reasons.length > 0, '写码与出题同族应报违规');
});

test('2e 三族互异（Sonnet / Haiku / Opus）→ 空', () => {
  assert.deepEqual(judge('claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'), []);
});

test('2f 三族互异且含 DeepSeek 族（写码 deepseek-flash）→ 空', () => {
  assert.deepEqual(judge('deepseek-flash', 'claude-haiku-5-5', 'claude-opus-5-5'), []);
});

test('2g 派前入口：tools/dispatch/dispatch.mjs 仍 import 判据模块，checkRoleModel 对本卡派卡.md 的行为正确', async () => {
  const dispatchPath = join(ROOT, 'tools/dispatch/dispatch.mjs');
  const src = readFileSync(dispatchPath, 'utf8');
  const dir = dirname(dispatchPath);
  const specs = [...src.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]).filter((s) => s.startsWith('.'));
  const importsJudge = specs.some((s) => {
    const base = resolve(dir, s);
    return base === defining[0] || base === defining[0].replace(/\.(mjs|js)$/, '');
  });
  assert.ok(importsJudge, 'tools/dispatch/dispatch.mjs 应 import 模型族判据所在模块');

  const { checkRoleModel } = await import(pathToFileURL(dispatchPath).href);
  assert.equal(typeof checkRoleModel, 'function', 'dispatch.mjs 应仍导出 checkRoleModel');
  const archive = readFileSync(join(ROOT, 'docs/卡档案/chore-slim-1b-a/派卡.md'), 'utf8');
  assert.deepEqual(checkRoleModel(archive, '写码', 'claude-sonnet-5-5'), [], '写码用登记的 Sonnet 应放行');
  assert.ok(checkRoleModel(archive, '写码', 'claude-opus-5-5').length > 0, '写码换成未登记族应拒');
  assert.ok(checkRoleModel(archive, '审卡', 'claude-sonnet-5-5').length > 0, '审卡与写码同族应拒');
});
