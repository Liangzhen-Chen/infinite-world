// B4 第一刀：存档摘要与编解码提速后的等价核对。期望值按 RFC 4648 §10、UTF-8 编码规则手算，或由不走缓存的整份重算给出，不抄仓库读数。
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { express } from '../support/express.mjs';
import { testTempRoot } from '../support/temp-root.mjs';
import { init } from '../../server-plugin/index.mjs';
import { base64ToBytes, utf8Length, utf8ToText } from '../../server-plugin/kernel/bytes.mjs';
import { dataPacksDigestOf, docOf, saveDigest } from '../../server-plugin/kernel/save.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';

const digestCap = createDigestCap();
const sha = (/** @type {unknown} */ v) => digestCap.sha256Hex(canonical(v), 'utf8');
/** @type {any} */
let g;
before(async () => { g = await init(express.Router(), { saveRoot: pathToFileURL(`${testTempRoot('b4-perf-')}/`) }); });

test('base64ToBytes：RFC 4648 向量逐字节相等；非规范末位、填充、字母表不合一律 null', () => {
  for (const [text, want] of [['', ''], ['Zg==', 'f'], ['Zm8=', 'fo'], ['Zm9v', 'foo'], ['Zm9vYg==', 'foob'], ['Zm9vYmE=', 'fooba'], ['Zm9vYmFy', 'foobar']]) {
    assert.deepEqual([.../** @type {any} */ (base64ToBytes(text))], [...want].map((ch) => ch.charCodeAt(0)), text);
  }
  assert.deepEqual([.../** @type {any} */ (base64ToBytes('+/+/'))], [0xfb, 0xff, 0xbf]);
  for (const bad of ['Z', 'Zg', 'Zg=', 'Zh==', 'Zm9=', 'Zm9v=', 'Zm 9', 'Zm9_', 'Z=g=', 'Zm9中', 'Zm9\ud800', '====']) assert.equal(base64ToBytes(bad), null, JSON.stringify(bad));
});

test('utf8ToText：各长度档的边界码点、BOM、跨批的四字节字符都还原；过长、代理、越界、截断、孤立续字节一律 null', () => {
  assert.equal(utf8ToText([]), '');
  for (const [bytes, want] of /** @type {Array<[number[], string]>} */ ([
    [[0x7f], '\u007f'], [[0xc2, 0x80], '\u0080'], [[0xdf, 0xbf], '߿'], [[0xe0, 0xa0, 0x80], 'ࠀ'], [[0xed, 0x9f, 0xbf], '퟿'],
    [[0xef, 0xbb, 0xbf, 0x41], '﻿A'], [[0xef, 0xbf, 0xbf], '￿'], [[0xf0, 0x90, 0x80, 0x80], '\u{10000}'], [[0xf4, 0x8f, 0xbf, 0xbf], '\u{10ffff}'],
  ])) {
    assert.equal(utf8ToText(bytes), want);
    assert.equal(utf8ToText(Uint8Array.from(bytes)), want);
  }
  for (const n of [254, 255, 256, 257, 511, 512, 513]) {
    assert.equal(utf8ToText([...Array(n).fill(0x61), 0xf0, 0x9f, 0x98, 0x80, 0x62]), `${'a'.repeat(n)}\u{1f600}b`, `前置 ${n} 字节`);
  }
  for (const bad of [[0x80], [0xc0, 0x80], [0xc1, 0xbf], [0xe0, 0x9f, 0xbf], [0xed, 0xa0, 0x80], [0xf0, 0x8f, 0xbf, 0xbf], [0xf4, 0x90, 0x80, 0x80], [0xf5, 0x80, 0x80, 0x80], [0xe4, 0xb8], [0xe4, 0x41, 0x41], [0xff]]) {
    assert.equal(utf8ToText([...Array(300).fill(0x61), ...bad]), null, bad.join());
  }
});

test('utf8Length：1、2、3、4 字节档按编码规则计；孤立代理仍按 2 计', () => {
  for (const [s, n] of /** @type {Array<[string, number]>} */ ([['', 0], ['\u007f', 1], ['\u0080', 2], ['߿', 2], ['ࠀ', 3], ['퟿', 3], ['', 3], ['￿', 3], ['\u{1f600}', 4], ['a中\u{1f600}é', 10], ['\ud800', 2], ['\udfff', 2]])) {
    assert.equal(utf8Length(s), n, JSON.stringify(s));
  }
});

test('存档摘要与各片摘要等于不走缓存的整份重算；状态变了摘要跟着变，世界数据那一片不变', () => {
  const full = () => {
    const doc = docOf(g.engine, g.state, g.logBook);
    // 排除表所列显示字段本局没有，整份文档即摘要的输入。
    for (const p of g.engine.digestExclude) assert.equal(Object.hasOwn(doc.doc_state, p.split('.')[0]), false, p);
    return { doc, digest: sha(doc) };
  };
  const first = g.save(0);
  const a = full();
  assert.equal(first.saveDigest, a.digest);
  assert.equal(saveDigest(g.engine, a.doc), a.digest);
  for (const part of Object.keys(a.doc)) assert.equal(first.shardDigests[part], sha(a.doc[part]), part);
  assert.equal(g.engine.dataPacksDigest, first.shardDigests.doc_data);
  assert.equal(g.advance(10).ok, true);
  const second = g.save(0);
  const b = full();
  assert.equal(second.saveDigest, b.digest);
  assert.notEqual(second.saveDigest, first.saveDigest);
  assert.notEqual(second.shardDigests.doc_state, first.shardDigests.doc_state);
  assert.equal(second.shardDigests.doc_data, first.shardDigests.doc_data);
});

test('世界数据文本只对每层都冻结的对象缓存：只冻顶层的、没冻的，内层改动后摘要跟着变；换一份世界数据不取旧文本', () => {
  const engine = { digestCap, digestExclude: [] };
  for (const top of [{ t: { n: 1 } }, Object.freeze({ t: { n: 1 } })]) {
    assert.equal(dataPacksDigestOf(engine, top), sha({ t: { n: 1 } }));
    top.t.n = 2;
    assert.equal(dataPacksDigestOf(engine, top), sha({ t: { n: 2 } }));
    assert.equal(saveDigest(engine, { doc_data: top, doc_state: {} }), sha({ doc_data: { t: { n: 2 } }, doc_state: {} }));
    // 记过「没冻透」的对象之后才冻透，结果仍对。
    Object.freeze(top.t); Object.freeze(top);
    assert.equal(dataPacksDigestOf(engine, top), sha({ t: { n: 2 } }));
  }
  const other = { ...g.engine.docData, extra: 1 };
  assert.notEqual(dataPacksDigestOf(g.engine, other), g.engine.dataPacksDigest);
  assert.equal(dataPacksDigestOf(g.engine, other), sha(other));
});
