// 验收：卡 chore/slim-1b-b（rx 命名空间结构化：参数段数与 set 字段进数据列，黑盒验收）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-b；未参与写码与审卡，未看写码分支 chore/slim-1b-b。
// 依据：卷二:1256（登记行五列封闭改七列封闭，args 与 setFields 为新增两列）、卷二:3429（勘误 1129b1：set 字段登 setFields 列，形状列只作说明）。
// 黑盒：直接读登记数据文件（主文件 world/ontology/state-owners.json 与分片目录 state-owners.d/ 下每个 .json），逐行核两列的类型。
// 不写死行数或命名空间名：遍历全部文件与全部 rxNamespaces 行；另断言至少有一行，防止空跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const OWNERS_DIR = join(ROOT, 'world/ontology');
const SHARD_DIR = join(OWNERS_DIR, 'state-owners.d');

/** 主文件与全部分片，各带 file 名。 @returns {{file: string, rows: any[]}[]} */
function ownerFiles() {
  const main = { file: 'world/ontology/state-owners.json', doc: JSON.parse(readFileSync(join(OWNERS_DIR, 'state-owners.json'), 'utf8')) };
  const shards = readdirSync(SHARD_DIR).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ file: `world/ontology/state-owners.d/${f}`, doc: JSON.parse(readFileSync(join(SHARD_DIR, f), 'utf8')) }));
  return [main, ...shards].map((x) => ({ file: x.file, rows: Array.isArray(x.doc.rxNamespaces) ? x.doc.rxNamespaces : [] }));
}

test('3 主文件与分片里每个 rxNamespaces 行都有整数 args 与字符串数组 setFields', () => {
  const files = ownerFiles();
  const total = files.reduce((n, f) => n + f.rows.length, 0);
  assert.ok(total > 0, '登记里应至少有一行 rxNamespaces（空跑即失败）');
  const bad = [];
  for (const { file, rows } of files) {
    for (const r of rows) {
      if (!Number.isInteger(r.args) || r.args < 0) bad.push(`${file} ${r.ns}：args 应为非负整数，实为 ${JSON.stringify(r.args)}`);
      if (!Array.isArray(r.setFields) || !r.setFields.every((s) => typeof s === 'string')) bad.push(`${file} ${r.ns}：setFields 应为字符串数组，实为 ${JSON.stringify(r.setFields)}`);
    }
  }
  assert.equal(bad.length, 0, bad.slice(0, 20).join('\n'));
});
