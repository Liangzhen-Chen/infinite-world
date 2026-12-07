// 存档孤儿片清理与日志封段。全部真实开局、真实读写临时目录；导出导入走真 HTTP 路由，不 mock。
// 阈值一律读 rules.saveLayout（生产值，不放宽）；期望值由清单引用集合、不走封段的整份重算、或不封段的对照局给出，不抄仓库读数。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { express } from '../support/express.mjs';
import { testTempRoot, writeUnderTempRoot } from '../support/temp-root.mjs';
import { init, saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { useReportSink } from '../../server-plugin/kernel/errors.mjs';
import { createLogBook, docOf, shardDigestsOf, slotPaths, tickEnd, writeSlot } from '../../server-plugin/kernel/save.mjs';
import { readSlot } from '../../server-plugin/kernel/load/save.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { processInput } from '../../server-plugin/kernel/transaction.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { createDigestCap } from '../../server-plugin/textcore/digest.mjs';

const sha = (/** @type {string} */ text) => createDigestCap().sha256Hex(text, 'utf8');
const readJson = (/** @type {URL} */ file) => JSON.parse(readFileSync(file, 'utf8'));

/** @param {string} name */
async function boot(name) {
  const root = testTempRoot(name);
  const g = /** @type {any} */ (await init(express.Router(), { saveRoot: root }));
  return { root, g };
}

/** 跑 fn 并收集期间上报的码。 @template V @param {() => V} fn @returns {{value: V, codes: string[]}} */
function captureReports(fn) {
  /** @type {string[]} */
  const codes = [];
  const prev = useReportSink((/** @type {any} */ rec) => codes.push(rec.code));
  try { return { value: fn(), codes }; } finally { useReportSink(prev); }
}

/** 跑异步 fn，期间不打印上报。 @template V @param {() => Promise<V>} fn @returns {Promise<V>} */
async function captureAsync(fn) {
  const prev = useReportSink(() => {});
  try { return await fn(); } finally { useReportSink(prev); }
}

/** 存档根下的相对路径（writeUnderTempRoot 用）。 @param {any} g @param {URL} file */
const relOf = (g, file) => file.href.slice(g.engine.saveRoot.href.length);

/** 目录里的片文件名（排序）。 @param {URL} dir */
const namesIn = (dir) => readdirSync(dir).sort();

/** 各槽当前与上一份清单引用的片文件名并集（排序）。 @param {any} engine @param {number[]} slots */
function referenced(engine, slots) {
  const names = new Set();
  for (const s of slots) {
    const paths = slotPaths(engine, s);
    for (const file of [paths.current, paths.prev]) for (const d of shardDigestsOf(readJson(file))) names.add(`${d}${engine.saveLayout.files.shardExt}`);
  }
  return [...names].sort();
}

/** 用真实输入把日志推到拍下下一个快照，再多几笔留作尾段：多数是被拒请求（也占日志），隔一段推进一步时间。同一起点推出的输入相同。 @param {any} g */
function driveToNextSnapshot(g) {
  const step = Number(g.engine.host.heartbeatStepMinutes);
  captureReports(() => {
    const from = g.logBook.snapshots.at(-1).atEntry;
    for (let i = 0, extra = 0; extra < 10; i++) {
      if (g.logBook.snapshots.at(-1).atEntry !== from) extra += 1;
      if (i % 100 === 0) assert.equal(g.submitProposal({ effects: [{ op: 'time', minutes: step }] }).ok, true);
      else assert.equal(g.submitProposal({ effects: [{ op: 'no.such.op' }] }).ok, false);
    }
  });
}

/** 落盘的活跃尾段。 @param {any} engine @param {any} manifest */
const tailText = (engine, manifest) => readFileSync(slotPaths(engine, manifest.slot).shard(manifest.shardDigests.doc_log), 'utf8');

test('独立目录：两槽交替存 12 次，每槽留存的片恰为当前与上一份清单引用的并集，旧片确已删除；两份清单都能读', async (t) => {
  const { root, g } = await boot('gc-own-');
  const ever = [new Set(), new Set()];
  for (let i = 0; i < 12; i++) {
    g.submitProposal({ effects: [{ op: 'time', minutes: 1 }] });
    for (const d of shardDigestsOf(saveSlot(g, i % 2))) ever[i % 2].add(d);
  }
  for (const slot of [0, 1]) {
    const left = namesIn(slotPaths(g.engine, slot).shardDir);
    assert.deepEqual(left, referenced(g.engine, [slot]));
    assert.ok(ever[slot].size > left.length, '前提：写过的片比留存的多');
    t.diagnostic(`own dir slot ${slot}: ${ever[slot].size} distinct shards written, ${left.length} on disk, ${referenced(g.engine, [slot]).length} referenced`);
  }
  // 当前清单写坏后仍能从上一份读出：清理没有删掉回退用的片。
  const paths = slotPaths(g.engine, 0);
  const prev = readJson(paths.prev);
  writeUnderTempRoot(root, relOf(g, paths.current), 'not json');
  const { value, codes } = captureReports(() => readSlot(g.engine, 0));
  assert.ok(codes.includes('E-SAVE-TORN'), codes.join(','));
  assert.equal(value.manifest.saveDigest, prev.saveDigest);
});

test('共用目录：三槽共用一个 shards/ 存 15 次，留存的片恰为全部槽位引用的并集；别的槽位停留在旧档也不被误删', async (t) => {
  const { root, g } = await boot('gc-shared-');
  const engine = { ...g.engine, saveLayout: { ...g.engine.saveLayout, files: { ...g.engine.saveLayout.files, shardDir: '../shards' } } };
  const { shardDir } = slotPaths(engine, 0);
  assert.equal(slotPaths(engine, 1).shardDir.href, shardDir.href, '前提：各槽同一个片目录');
  const ever = new Set();
  for (let i = 0; i < 6; i++) {
    g.submitProposal({ effects: [{ op: 'time', minutes: 1 }] });
    for (const d of shardDigestsOf(writeSlot(engine, g, i % 3))) ever.add(d);
  }
  const oldDigests = [1, 2].map((s) => readSlot(engine, s).manifest.saveDigest);
  for (let i = 0; i < 9; i++) {
    g.submitProposal({ effects: [{ op: 'time', minutes: 1 }] });
    for (const d of shardDigestsOf(writeSlot(engine, g, 0))) ever.add(d);
  }
  t.diagnostic(`shared dir, 3 slots: ${ever.size} distinct shards written, ${namesIn(shardDir).length} on disk, ${referenced(engine, [0, 1, 2]).length} referenced`);
  assert.deepEqual(namesIn(shardDir), referenced(engine, [0, 1, 2]));
  const { value, codes } = captureReports(() => [1, 2].map((s) => readSlot(engine, s).manifest.saveDigest));
  assert.deepEqual(value, oldDigests);
  assert.deepEqual(codes, []);

  // 别的槽位有一份清单读不懂：不知道它引用了什么，本次一片不删，存档照常成功。
  writeUnderTempRoot(root, relOf(g, slotPaths(engine, 1).prev), '{');
  const before = namesIn(shardDir);
  g.submitProposal({ effects: [{ op: 'time', minutes: 1 }] });
  const kept = captureReports(() => writeSlot(engine, g, 0));
  assert.ok(kept.codes.includes('E-SAVE-WRITE-FAIL'), kept.codes.join(','));
  for (const name of before) assert.ok(namesIn(shardDir).includes(name), name);
  assert.equal(readSlot(engine, 0).manifest.saveDigest, kept.value.saveDigest);
});

test('目录链接共用：槽 1 的 shards/ 链接到槽 0 的，按真实路径认出共用，互不误删', async () => {
  const { root, g } = await boot('gc-link-');
  const f = g.engine.saveLayout.files;
  const first = saveSlot(g, 0);
  mkdirSync(join(root, `${f.slotDirPrefix}1`));
  symlinkSync(join(root, `${f.slotDirPrefix}0`, f.shardDir), join(root, `${f.slotDirPrefix}1`, f.shardDir), 'junction');
  for (let i = 0; i < 3; i++) {
    g.submitProposal({ effects: [{ op: 'time', minutes: 1 }] });
    saveSlot(g, 1);
  }
  const { value, codes } = captureReports(() => readSlot(g.engine, 0));
  assert.equal(value.manifest.saveDigest, first.saveDigest);
  assert.deepEqual(codes, []);
});

test('清理只删认得的片：写盘残留一并清掉，别的文件与子目录不动；片目录链接到存档根之外时一个文件也不删', async () => {
  const { root, g } = await boot('gc-bounds-');
  const f = g.engine.saveLayout.files;
  saveSlot(g, 0);
  const dir = `${f.slotDirPrefix}0/${f.shardDir}`;
  const orphan = `${sha('orphan')}${f.shardExt}`;
  const dirLike = `${sha('dir')}${f.shardExt}`;
  for (const name of [orphan, `${orphan}${f.tmpSuffix}`, 'note.json', `${dirLike}/inner.json`]) writeUnderTempRoot(root, `${dir}/${name}`, 'x');
  saveSlot(g, 0);
  const left = namesIn(slotPaths(g.engine, 0).shardDir);
  assert.deepEqual(left, [...referenced(g.engine, [0]), 'note.json', dirLike].sort());

  const outside = testTempRoot('gc-outside-');
  writeUnderTempRoot(outside, orphan, 'x');
  mkdirSync(join(root, `${f.slotDirPrefix}1`));
  symlinkSync(outside, join(root, `${f.slotDirPrefix}1`, f.shardDir), 'junction');
  const { codes } = captureReports(() => saveSlot(g, 1));
  assert.ok(codes.includes('E-SAVE-WRITE-FAIL'), codes.join(','));
  assert.ok(readdirSync(outside).includes(orphan));
});

test('封段切点：每满 segmentEvents 条切一刀（可切在同一请求内，一次长推进不成一个巨片）；到快照点为止；已封的切点不再变', () => {
  const engine = { digestCap: createDigestCap(), saveLayout: { snapshotEveryEvents: 10, segmentEvents: 4, keepSnapshots: 2, logWindowEntries: Number.MAX_SAFE_INTEGER } };
  const book = createLogBook();
  const ends = () => book.segments.map((s) => s.end);
  tickEnd(engine, {}, book);
  assert.deepEqual(ends(), [], '开局 0 号快照之前没有条目');
  const request = (/** @type {number} */ n) => {
    const seq = (book.entries.at(-1)?.seq ?? 0) + 1;
    for (let i = 0; i < n; i++) book.entries.push({ seq });
    tickEnd(engine, {}, book);
  };
  // 每个请求 3 条：请求边界 3、6、9、12，快照在首个不少于 10 的边界 12；从 0 起每 4 条一刀：4、8、12。
  for (let i = 0; i < 3; i++) request(3);
  assert.deepEqual(ends(), [], '没到快照点不封');
  request(3);
  assert.deepEqual(ends(), [4, 8, 12]);
  // 再来 2+7+2 条：边界 14、21、23，快照点 23；从 12 起每 4 条一刀：16、20，快照点 23 收尾。7 条的那个请求跨了 16、20 两刀。
  for (const n of [2, 7, 2]) request(n);
  assert.deepEqual(ends(), [4, 8, 12, 16, 20, 23]);
  assert.deepEqual(book.segments.map((s) => [s.fromSeq, s.toSeq]), [[1, 2], [2, 3], [3, 4], [5, 6], [6, 6], [6, 7]]);
});

test('多轮封段：每轮存、重开读档、复演、接着玩；段不可变、尾段受控、守恒成立，摘要与窗口为 0 的对照局逐字节相同', async (t) => {
  const { root, g } = await boot('seg-rounds-');
  const { snapshotEveryEvents: every, segmentEvents } = g.engine.saveLayout;
  let live = /** @type {any} */ (g);
  /** @type {any[]} */
  let earlier = [];
  for (let round = 1; round <= 2; round++) {
    driveToNextSnapshot(live);
    const m = saveSlot(live, 0);
    const doc = docOf(live.engine, live.state, live.logBook);
    assert.ok(m.logSegments.length >= 2 * round, `第 ${round} 轮段数 ${m.logSegments.length}`);
    assert.deepEqual(m.logSegments.slice(0, earlier.length), earlier, '已封的段不变');
    earlier = m.logSegments;

    // 段与尾段首尾相接，接起来就是整份日志；每段内容与它的编号、摘要相符。
    const texts = m.logSegments.map((/** @type {any} */ s) => readFileSync(slotPaths(live.engine, 0).shard(s.digest), 'utf8'));
    texts.forEach((/** @type {string} */ text, /** @type {number} */ i) => {
      const seg = JSON.parse(text);
      assert.equal(sha(text), m.logSegments[i].digest);
      assert.deepEqual([seg[0].seq, seg.at(-1).seq], [m.logSegments[i].fromSeq, m.logSegments[i].toSeq]);
    });
    const tail = JSON.parse(tailText(live.engine, m));
    assert.equal(canonical([...texts.flatMap((/** @type {string} */ x) => JSON.parse(x)), ...tail]), canonical(doc.doc_log));
    assert.ok(tail.length > 0 && tail.length < every, `尾段 ${tail.length} 条`);
    const whole = canonical(doc.doc_log);
    t.diagnostic(`round ${round}: full log ${doc.doc_log.length} entries / ${Buffer.byteLength(whole)} bytes; doc_log tail ${tail.length} entries / ${Buffer.byteLength(tailText(live.engine, m))} bytes; ${m.logSegments.length} segments (segmentEvents ${segmentEvents}); ${namesIn(slotPaths(live.engine, 0).shardDir).length} shards on disk`);
    assert.ok(Buffer.byteLength(tailText(live.engine, m)) * 2 < Buffer.byteLength(whole), '活跃尾段不到整份日志的一半');
    // 存档摘要的整份重算（线 8 Q2-1：各部分摘要的摘要，已封段经链计入）：链由各段正文逐段重算，不读清单里的链。
    let chain = null;
    let end = 0;
    let inputEnd = 0;
    for (const [i, text] of texts.entries()) {
      const ins = JSON.parse(text).filter((/** @type {any} */ e) => e.kind !== 'event');
      assert.equal(m.logSegments[i].inputs, ins.length === 0 ? null : sha(canonical(ins)));
      // 链的一环含段位置（线 8 第 1 轮退修）：末尾与输入条数按各段正文累计现算，起止编号读正文。
      const seg = JSON.parse(text);
      end += seg.length;
      inputEnd += ins.length;
      chain = sha(canonical([chain, sha(text), m.logSegments[i].inputs, end, inputEnd, seg[0].seq, seg.at(-1).seq]));
    }
    const parts = Object.fromEntries(['doc_data', 'doc_state', 'doc_holdings', 'doc_ledger'].map((k) => [k, sha(canonical(doc[k]))]));
    const want = sha(canonical({ ...parts, doc_input: sha(canonical(tail.filter((/** @type {any} */ e) => e.kind !== 'event'))), doc_log: { chain, tail: sha(canonical(tail)) } }));
    assert.equal(m.saveDigest, want, '存档摘要等于各部分与逐段重算的链的整份重算');

    const back = /** @type {any} */ (replay_apply(loadSlot(m, { saveRoot: root })));
    assert.equal(back.saveDigest, m.saveDigest);
    assert.deepEqual(back.logBook.segments, live.logBook.segments);
    assert.deepEqual(conservationCheck(back.engine, back.state), []);
    const before = readFileSync(slotPaths(live.engine, 0).current, 'utf8');
    saveSlot(back, 0);
    assert.equal(readFileSync(slotPaths(live.engine, 0).current, 'utf8'), before, '读档后立即再存，清单逐字节相同');
    live = back;
  }

  // 对照局：同一批输入，窗口设为 0（快照点之前的已封段正文全部裁去）：状态、段表与存档摘要都与原局相同，摘要与窗口大小无关（线 8 Q2-1）。
  const { g: control } = await boot('seg-control-');
  const engine = { ...control.engine, saveLayout: { ...control.engine.saveLayout, logWindowEntries: 0 } };
  captureReports(() => {
    let last = 0;
    for (const { seq, ...input } of live.logBook.entries) {
      if (seq === last) continue;
      last = seq;
      processInput(engine, control.state, control.logBook, input);
    }
  });
  const plain = writeSlot(engine, control, 0);
  assert.ok(control.logBook.base > 0 && control.logBook.entries.length < live.logBook.entries.length, '前提：对照局确已裁去旧段正文');
  assert.ok(plain.logSegments.some((/** @type {any} */ s) => !s.kept));
  assert.equal(canonical(control.state), canonical(live.state));
  assert.equal(canonical(control.logBook.entries), canonical(live.logBook.entries.slice(control.logBook.base - live.logBook.base)));
  assert.deepEqual(control.logBook.segments, live.logBook.segments);
  assert.equal(plain.saveDigest, saveSlot(live, 0).saveDigest);
  // 裁过窗口的存档照样读档复演，摘要一致。
  const reread = /** @type {any} */ (replay_apply(loadSlot(plain, { saveRoot: control.engine.saveRoot })));
  assert.equal(reread.saveDigest, plain.saveDigest);
});

test('带封段的存档：经真路由导出、导入，读档接着玩与原局逐字节一致；缺一段即拒；坏段回退不了就报错，再存一次即补好', async () => {
  const root = testTempRoot('seg-export-');
  const app = express();
  const router = express.Router();
  const g = /** @type {any} */ (await init(router, { saveRoot: root }));
  app.use(router);
  const server = /** @type {any} */ (await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); }));
  try {
    const post = async (/** @type {string} */ route, /** @type {unknown} */ body) =>
      (await fetch(`http://127.0.0.1:${server.address().port}/${route}`, { method: 'POST', body: JSON.stringify(body) })).text();
    const importTo = async (/** @type {number} */ slot, /** @type {string} */ text) =>
      JSON.parse(await post('save_import', { slot, bytes: Buffer.from(text, 'utf8').toString('base64') }));
    driveToNextSnapshot(g);
    const saved = saveSlot(g, 0);
    assert.ok(saved.logSegments.length >= 2, '前提：已封至少两段');

    const text = await post('save_export', { slot: 0 });
    const pkg = JSON.parse(text);
    assert.deepEqual(Object.keys(pkg.shards).sort(), [...new Set(shardDigestsOf(saved))].sort(), '导出包恰含清单引用的全部片（含已封段）');
    assert.equal((await importTo(1, text)).save.slot, 1);
    assert.deepEqual(namesIn(slotPaths(g.engine, 1).shardDir), [...new Set(shardDigestsOf(saved))].map((d) => `${d}${g.engine.saveLayout.files.shardExt}`).sort());

    // 导入的存档重开后与原局做同样的事，直到再封一轮，状态、日志与清单都一致。
    const back = /** @type {any} */ (replay_apply(loadSlot({ slot: 1 }, { saveRoot: root })));
    assert.equal(back.saveDigest, saved.saveDigest);
    for (const w of [g, back]) driveToNextSnapshot(w);
    assert.deepEqual(conservationCheck(back.engine, back.state), []);
    const [a, b] = [saveSlot(g, 2), saveSlot(back, 3)];
    assert.ok(a.logSegments.length > saved.logSegments.length);
    assert.deepEqual({ ...b, slot: a.slot }, a);

    // 缺段、段序颠倒：导入即拒，不写盘。
    const digest = saved.logSegments[0].digest;
    const { [digest]: dropped, ...rest } = pkg.shards;
    assert.ok(dropped);
    const swapped = { ...pkg.manifest, logSegments: [...pkg.manifest.logSegments].reverse() };
    const cut = { ...pkg.manifest, logSegments: pkg.manifest.logSegments.slice(0, -1) };
    // 片摘要都对得上、只有形状是伪造的：尾段换成空串、末段换成空数组、末段首尾编号倒挂（条目与清单一致，尾段清空）。
    const forge = (/** @type {unknown} */ content) => {
      const body = canonical(content);
      return { digest: sha(body), shards: { ...pkg.shards, [sha(body)]: body } };
    };
    const { logSegments, shardDigests } = pkg.manifest;
    const last = logSegments.at(-1);
    const withLast = (/** @type {object} */ seg) => [...logSegments.slice(0, -1), { ...last, ...seg }];
    const textTail = forge('');
    const emptySeg = forge([]);
    const lastSeg = JSON.parse(pkg.shards[last.digest]);
    const toSeq = last.fromSeq - 1;
    const inverted = forge([...lastSeg.slice(0, -1), { ...lastSeg.at(-1), seq: toSeq }]);
    const emptyTail = forge([]);
    const forged = [
      { ...pkg, shards: textTail.shards, manifest: { ...pkg.manifest, shardDigests: { ...shardDigests, doc_log: textTail.digest } } },
      { ...pkg, shards: emptySeg.shards, manifest: { ...pkg.manifest, logSegments: withLast({ digest: emptySeg.digest }) } },
      {
        ...pkg,
        shards: { ...inverted.shards, ...emptyTail.shards },
        manifest: { ...pkg.manifest, shardDigests: { ...shardDigests, doc_log: emptyTail.digest }, logSegments: withLast({ toSeq, digest: inverted.digest }) },
      },
    ];
    for (const bad of [{ ...pkg, shards: rest }, { ...pkg, manifest: swapped }, { ...pkg, manifest: cut }, ...forged]) {
      const r = await captureAsync(() => importTo(4, canonical(bad)));
      assert.equal(r.code, 'E-SAVE-SHARD-DIGEST');
    }
    assert.ok(!readdirSync(root).includes(`${g.engine.saveLayout.files.slotDirPrefix}4`));

    // 槽 2 的一段在盘上坏了（只有一份清单，无可回退）：读档拒绝；再存一次把坏段补好，可读。
    writeUnderTempRoot(root, relOf(g, slotPaths(g.engine, 2).shard(digest)), '[]');
    const broken = captureReports(() => { assert.throws(() => readSlot(g.engine, 2), { code: 'E-SAVE-SHARD-DIGEST' }); });
    assert.ok(broken.codes.includes('E-SAVE-SHARD-DIGEST'));
    saveSlot(g, 2);
    assert.equal(readSlot(g.engine, 2).manifest.saveDigest, a.saveDigest);
  } finally { await new Promise((r) => server.close(r)); }
});
