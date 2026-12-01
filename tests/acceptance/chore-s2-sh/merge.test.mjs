// 验收：S2-SH 登记分片 state-owners.d/ 的合并规则。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-s2sh；未参与写码与审卡。
// 依据：卷二:57（state-owners 系统声明表）、卷二:512–:513（加载期机器生成、算一次冻结，合并结果确定）、卷二:408–:409（登记文件重复条目与结构字段不合）；草案 F:/dnd-tmp/draft-s2-sh.md §2、§8.1。
// 黑盒：纯函数 mergeOwners，不 mock。
// 期望值按草案手算成字面量；不把仓库此刻的计数抄进断言（真实主文件只取它的内容当底本，不取计数）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeOwners } from '../../../server-plugin/rules/load/registry-shards.mjs';

const REPO = new URL('../../../', import.meta.url);
const MAIN_OWNERS = readFileSync(new URL('world/ontology/state-owners.json', REPO), 'utf8');

// 报错取码：KernelError 带 code；其余错误取 message。
const codeOf = (e) => (e && typeof e.code === 'string' ? e.code : String(e && e.message));
// 报错里是否带某段文字（参数 fields 或 message 任一处）。
const mentions = (e, s) => `${e.message} ${JSON.stringify(e.fields ?? {})}`.includes(s);
// 必须抛错，且码与文字都对。
function expectRejected(fn, code, mustMention) {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  assert.ok(err, `应拒收（${code}），实际未报错`);
  assert.equal(codeOf(err), code, `报错码应为 ${code}，实际为 ${codeOf(err)}：${err.message}`);
  if (mustMention) assert.ok(mentions(err, mustMention), `报错参数应带「${mustMention}」：${err.message}`);
}

// ---------- 纯函数 mergeOwners（shards 已按次序排好，形如 [{file, doc}]） ----------

// 实现签名：主文件以 {file, doc} 传入（与分片同形）；读取结果 registry 为合并后的对象。
const asMain = (doc) => ({ file: 'world/ontology/state-owners.json', doc });
const SYNTH_MAIN = () => ({
  version: 1,
  pathTypes: { 'clock.minute': 'integer:minute' },
  rxNamespaces: [{ ns: 'n1' }],
});

test('M-1 mergeOwners：分片新增的 pathTypes 键并入结果，主文件原有键保留', () => {
  const r = mergeOwners(asMain(SYNTH_MAIN()), [{ file: 'a.json', doc: { pathTypes: { 'zz.probe': 'integer' } } }]);
  assert.equal(/** @type {any} */ (r.doc).pathTypes['zz.probe'], 'integer');
  assert.equal(/** @type {any} */ (r.doc).pathTypes['clock.minute'], 'integer:minute');
});

test('M-2 mergeOwners：数组按「主文件 → 分片次序」追加，不重排', () => {
  const r = mergeOwners(asMain(SYNTH_MAIN()), [
    { file: 'a.json', doc: { rxNamespaces: [{ ns: 'n2' }] } },
    { file: 'b.json', doc: { rxNamespaces: [{ ns: 'n3' }] } },
  ]);
  assert.deepEqual(/** @type {any} */ (r.doc).rxNamespaces.map((x) => x.ns), ['n1', 'n2', 'n3']);
});

test('M-3 mergeOwners：无分片时原样返回主文件（键序与字节同一份），不重建不重排', () => {
  const main = JSON.parse(MAIN_OWNERS);
  const r = mergeOwners(asMain(main), []);
  assert.equal(JSON.stringify(r.doc), JSON.stringify(main));
});

test('M-4 mergeOwners：同一 pathTypes 键在主文件与分片各出现一次 → E-DIM-DUPLICATE-KEY，参数带分片文件名', () => {
  expectRejected(
    () => mergeOwners(asMain(SYNTH_MAIN()), [{ file: 'a.json', doc: { pathTypes: { 'clock.minute': 'integer:minute' } } }]),
    'E-DIM-DUPLICATE-KEY',
    'a.json',
  );
});

test('M-5 mergeOwners：同一 pathTypes 键在两个分片各出现一次 → E-DIM-DUPLICATE-KEY', () => {
  expectRejected(
    () => mergeOwners(asMain(SYNTH_MAIN()), [
      { file: 'a.json', doc: { pathTypes: { 'zz.p': 'integer' } } },
      { file: 'b.json', doc: { pathTypes: { 'zz.p': 'integer' } } },
    ]),
    'E-DIM-DUPLICATE-KEY',
  );
});

test('M-6 mergeOwners：同一输入两次合并，canonical 文本逐字相同（确定性）', () => {
  const input = () => [
    { file: 'a.json', doc: { pathTypes: { 'zz.a': 'integer' }, rxNamespaces: [{ ns: 'n2' }] } },
    { file: 'b.json', doc: { pathTypes: { 'zz.b': 'integer' }, rxNamespaces: [{ ns: 'n3' }] } },
  ];
  const x = JSON.stringify(mergeOwners(asMain(SYNTH_MAIN()), input()).doc);
  const y = JSON.stringify(mergeOwners(asMain(SYNTH_MAIN()), input()).doc);
  assert.equal(x, y);
});

test('M-15 mergeOwners：分片里登记与主文件同 ns、内容不同的 rxNamespaces 行 → E-DIM-DUPLICATE-KEY（ns 为行键，卷二:408 登记文件重复条目）', () => {
  // rxNamespaces 按 ns 判重（rx 按 ns 取行）：同 ns 即重复，哪怕内容不同也拒，不靠「内容相同才拒」。
  expectRejected(
    () => mergeOwners(asMain({ version: 1, rxNamespaces: [{ ns: 'zz.same', type: 'number' }] }), [
      { file: 'a.json', doc: { rxNamespaces: [{ ns: 'zz.same', type: 'integer' }] } },
    ]),
    'E-DIM-DUPLICATE-KEY',
    'a.json',
  );
});
