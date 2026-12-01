// 提交与 CI 共用的 4 条结构底线：没有豁免名单、没有基线、没有跳过开关，任一命中即退出码 1。
// 用法：node tools/guard/check.mjs
//  1 内核边界：kernel/ 实际文件与 files.json 逐一对应且不超过 15 个；只引用内核自己的文件与 Node 内置模块
//  2 内核循环：内核文件之间没有循环引用
//  3 归档隔离：生产代码、世界数据、工具、核心测试与 CI 配置不引用归档仓
//  4 中文判断：运行代码不拿写死的中文做判断（正则、比较、case、字串匹配方法的实参）
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const KERNEL = 'server-plugin/kernel/';
const KERNEL_LIST = `${KERNEL}files.json`;
const KERNEL_MAX = 15;
const RUNTIME_ROOTS = ['server-plugin', 'client', 'tools/host'];
const ISOLATED_ROOTS = [...RUNTIME_ROOTS, 'world', 'tools', 'tests/kernel', 'tests/e2e', 'tests/support', '.github', '.githooks'];
const TEXT = /\.(mjs|js|json|ts|html|css|ya?ml|sh|py|md)$|\/pre-commit$/;
const ARCHIVE = /\barchive[\\/]/;
const HAN = /\p{Script=Han}/u;
const COMPARE = new Set(['==', '===', '!=', '!==']);
const MATCHERS = new Set(['includes', 'startsWith', 'endsWith', 'indexOf', 'lastIndexOf', 'match', 'matchAll', 'search', 'split', 'replace', 'replaceAll', 'test']);

const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));

/** 逐个访问语法树节点。 */
function visit(node, fn) {
  if (Array.isArray(node)) { for (const n of node) visit(n, fn); return; }
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') fn(node);
  for (const key of Object.keys(node)) if (key !== 'loc') visit(node[key], fn);
}

/** 表达式里直接写出的文字（字面量、模板串、拼接、数组、条件式）；不是字面写法的部分不算。 */
function textOf(node) {
  if (!node) return '';
  if (node.type === 'Literal') return node.regex ? node.regex.pattern : String(node.value);
  if (node.type === 'TemplateLiteral') return node.quasis.map((q) => q.value.cooked ?? q.value.raw).join('');
  if (node.type === 'BinaryExpression' && node.operator === '+') return textOf(node.left) + textOf(node.right);
  if (node.type === 'ArrayExpression') return node.elements.map(textOf).join('');
  if (node.type === 'ConditionalExpression') return textOf(node.consequent) + textOf(node.alternate);
  return '';
}
const han = (...nodes) => nodes.some((n) => HAN.test(textOf(n)));

function judgesByHan(n) {
  if (n.type === 'Literal' && n.regex) return han(n);
  if (n.type === 'BinaryExpression' && COMPARE.has(n.operator)) return han(n.left, n.right);
  if (n.type === 'SwitchCase') return han(n.test);
  if (n.type !== 'CallExpression' && n.type !== 'NewExpression') return false;
  if (n.callee.type === 'Identifier') return n.callee.name === 'RegExp' && han(n.arguments[0]);
  if (n.callee.type !== 'MemberExpression') return false;
  const method = n.callee.computed ? textOf(n.callee.property) : n.callee.property.name;
  // 替换类方法只看被匹配的第一个实参；被匹配的一方写死中文（如 ['甲','乙'].includes(x)）同样算判断。
  return MATCHERS.has(method) && han(n.arguments[0], n.callee.object);
}

const errors = [];
const fail = (rule, where, why) => errors.push(`[${rule}] ${where} ${why}`);

// 读与解析运行代码；解析失败直接抛错，不跳过。
const trees = new Map();
for (const file of RUNTIME_ROOTS.flatMap(walk).filter((f) => /\.m?js$/.test(f))) {
  trees.set(file, parse(read(file), { ecmaVersion: 'latest', sourceType: 'module', locations: true }));
}

// 1 内核边界
const listed = JSON.parse(read(KERNEL_LIST));
const actual = walk(KERNEL.slice(0, -1)).filter((f) => f !== KERNEL_LIST);
if (actual.length > KERNEL_MAX) fail('内核边界', KERNEL, `有 ${actual.length} 个文件，上限 ${KERNEL_MAX}`);
for (const f of actual) if (!listed.includes(f)) fail('内核边界', f, `不在 ${KERNEL_LIST}`);
for (const f of listed) if (!actual.includes(f)) fail('内核边界', f, `在 ${KERNEL_LIST} 里但文件不存在`);

const kernelEdges = new Map();
for (const [file, tree] of trees) {
  if (!file.startsWith(KERNEL)) continue;
  const edges = new Set();
  kernelEdges.set(file, edges);
  visit(tree, (n) => {
    if (!['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression'].includes(n.type) || !n.source) return;
    const spec = n.source.type === 'Literal' ? String(n.source.value) : null;
    const where = `${file}:${n.loc.start.line}`;
    if (spec === null) { fail('内核边界', where, '动态引用的路径不是字面量'); return; }
    if (spec.startsWith('node:')) return;
    const target = spec.startsWith('.') ? posix.join(posix.dirname(file), spec) : spec;
    if (!target.startsWith(KERNEL)) fail('内核边界', where, `引用了内核以外的 ${spec}`);
    else edges.add(target);
  });
}

// 2 内核循环：反复去掉不再引用任何剩余文件的节点，再去掉不再被引用的节点，剩下的就在循环上或循环之间。
const left = new Set(kernelEdges.keys());
for (let changed = true; changed;) {
  changed = false;
  for (const f of [...left]) {
    const out = [...kernelEdges.get(f)].some((t) => left.has(t));
    const into = [...left].some((s) => kernelEdges.get(s).has(f));
    if (!out || !into) { left.delete(f); changed = true; }
  }
}
for (const f of [...left].sort()) fail('内核循环', f, `在循环里，引用 ${[...kernelEdges.get(f)].filter((t) => left.has(t)).join('、')}`);

// 3 归档隔离
for (const file of new Set([...ISOLATED_ROOTS.flatMap(walk), 'package.json'])) {
  if (!TEXT.test(file)) continue;
  read(file).split('\n').forEach((line, i) => { if (ARCHIVE.test(line)) fail('归档隔离', `${file}:${i + 1}`, '引用了归档仓'); });
}

// 4 中文判断
for (const [file, tree] of trees) {
  visit(tree, (n) => { if (judgesByHan(n)) fail('中文判断', `${file}:${n.loc.start.line}`, '拿写死的中文做判断，改为读数据表'); });
}

if (errors.length) {
  process.stderr.write(`结构检查未通过，共 ${errors.length} 处：\n${errors.map((e) => `  ${e}`).join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`结构检查通过：4 条，运行代码 ${trees.size} 个文件，内核 ${actual.length}/${KERNEL_MAX}\n`);
}
