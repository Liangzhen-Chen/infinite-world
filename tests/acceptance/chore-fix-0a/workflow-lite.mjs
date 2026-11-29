// chore/fix-0a 出题的工作流文件解析小工具（仓库没有 YAML 库，不新装依赖）。
// 按缩进解析 GitHub 工作流用到的子集：映射（key: value）、列表（- 项，含 - key: value）、行内列表（[a, b]）、| 与 > 块标量。
// 解析结果：节点 {key, value, children, indent, block}；列表项的 key 是该项的第一个键（纯标量项 key 为 null），其余键是它的子节点。
export function parseYamlLite(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const root = { key: null, value: '', children: [], indent: -1, block: null };
  const stack = [root];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const body = raw.trim();
    if (!body || body.startsWith('#')) continue;
    const indent = raw.length - raw.trimStart().length;
    while (stack.length > 1 && stack.at(-1).indent >= indent) stack.pop();
    const parent = stack.at(-1);
    const isItem = body === '-' || body.startsWith('- ');
    const rest = isItem ? body.slice(1).trim() : body;
    const m = /^([\w.-]+):(?:\s+(.*)|$)/.exec(rest);
    const node = { key: m ? m[1] : null, value: (m ? (m[2] ?? '') : rest).trim(), children: [], indent, block: null };
    if (/^[|>][-+]?$/.test(node.value)) {
      const buf = [];
      while (i + 1 < lines.length && (lines[i + 1].trim() === '' || lines[i + 1].length - lines[i + 1].trimStart().length > indent)) buf.push(lines[++i]);
      node.block = buf.join('\n');
    }
    parent.children.push(node);
    stack.push(node);
  }
  return root;
}

const unquote = (s) => s.replace(/^['"]|['"]$/g, '');

// 子节点里 key 等于给定值的第一个节点。
export const one = (node, key) => node?.children.find((c) => c.key === key);

// 列表值：行内 [a, b] 或 - 项；没有返回 undefined。
export function listValues(node) {
  if (!node) return undefined;
  if (node.value.startsWith('[')) return node.value.slice(1, -1).split(',').map((s) => unquote(s.trim())).filter(Boolean);
  return node.children.filter((c) => c.key === null).map((c) => unquote(c.value));
}

// 步骤的全部字段：列表项自身（若它的第一个键是该字段）加上其子节点。
export const stepFields = (item) => [item, ...item.children];
export const stepField = (item, key) => stepFields(item).find((f) => f.key === key);

// 分支名 glob：* 不跨 /，** 可跨。
export function globMatch(pattern, name) {
  const re = pattern.split('**').map((part) => part.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*');
  return new RegExp(`^${re}$`).test(name);
}
