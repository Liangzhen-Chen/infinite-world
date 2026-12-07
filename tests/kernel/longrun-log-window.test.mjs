// 线 8（12-06 盲审 Q2-1，李白裁定甲）：输入与派生事件分离、派生事件按段封存加链式摘要、按窗口裁去旧段正文、存档摘要改各片摘要的摘要。写码方自补，不作验收依据。
// 合成长局：真实开局的 engine 副本挂一个只发大事件的推进钩子（不写状态），累计事件文本超过 V8 单个字串上限（buffer.constants.MAX_STRING_LENGTH），
// 存档、读档、复演、导出导入都不撞字串上限，内存里的日志条目与存档引用的片总量有上界。
// 破坏即红：关掉裁剪（窗口无穷大）→ 1 的存档体积上界与内存条目数上界红；摘要计入窗口内正文 → 2 的「窗口不同摘要相同」红；篡改窗口内条目 / 链头 / 输入 → 3 各报 E-REPLAY-DIVERGE 或 E-SAVE-SHARD-DIGEST；读档编号核验放宽回「不小于上段止号」→ 4 红。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { constants as BUFFER_LIMITS } from 'node:buffer';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { init } from '../../server-plugin/index.mjs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { txEmit, processInput } from '../../server-plugin/kernel/transaction.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { advance } from '../../server-plugin/kernel/scheduler.mjs';
import { createLogBook, logEnd, saveDigest, shardDigestsOf, slotPaths, tickEnd, writeSlot } from '../../server-plugin/kernel/save.mjs';
import { readSlot, replayApply } from '../../server-plugin/kernel/load/save.mjs';
import { useReportSink } from '../../server-plugin/kernel/errors.mjs';

/** @type {string[]} */
const dirs = [];
after(() => { for (const d of dirs) removeTempRoot(d); });

const PAD = 16384; // 每条合成事件的填充长度（字符）
const EVENTS_PER_STEP = 40;
const WINDOW = 4000;

/**
 * 真实开局的 engine 副本：每个推进步发 EVENTS_PER_STEP 条带 PAD 长填充的事件（不写状态），窗口设为 window。
 * @param {number} window
 */
async function synthetic(window) {
  const dir = testTempRoot('longrun-log-');
  dirs.push(dir);
  const g = /** @type {any} */ (await init(express.Router(), { saveRoot: pathToFileURL(join(dir, '/')) }));
  const pad = 'p'.repeat(PAD);
  const step = Number(g.engine.host.heartbeatStepMinutes);
  const count = { events: 0 };
  // 推进一步的分钟数不定（没有节拍与活动时一步可跨整笔请求），按分钟数发：每 step 分钟 EVENTS_PER_STEP 条。
  const hook = (/** @type {any} */ engine, /** @type {any} */ state, /** @type {any} */ tx, /** @type {number} */ minutes) => {
    const n = Math.ceil((minutes * EVENTS_PER_STEP) / step);
    for (let i = 0; i < n; i++) txEmit(tx, { verb: 'verb_longrun_probe', payload: { i, minutes, pad }, targets: [] });
    count.events += n;
  };
  const engine = { ...g.engine, advanceHooks: Object.freeze([...g.engine.advanceHooks, hook]), saveLayout: { ...g.engine.saveLayout, logWindowEntries: window } };
  engine.advance = (/** @type {any} */ st, /** @type {any} */ book, /** @type {number} */ m, /** @type {any} */ actor, /** @type {any} */ stop) => advance(engine, st, book, m, actor, stop);
  const book = createLogBook();
  tickEnd(engine, g.state, book);
  const push = (/** @type {number} */ steps) => {
    const r = processInput(engine, g.state, book, { kind: 'advance', proposal: { effects: [{ op: 'time', minutes: steps * step }] } });
    assert.equal(r.ok, true, JSON.stringify(r));
  };
  return { dir, engine, state: g.state, book, push, count };
}

/** 一条合成事件的规范文本长度下界（填充本身）。 */
const charsPerEvent = PAD;

/**
 * 活跃窗口上界（save-layout.json logWindowEntries 的 basis；trimLog 刚裁过时成立）：已封段末尾不晚于留着的最早快照点、且距日志末尾超出窗口才裁，
 * 故留下的条目数 ≤ max(窗口 + segmentEvents − 1, 日志末尾 − 最早快照点)。
 * @param {{engine: any, book: any}} w
 */
const windowBound = (w) => Math.max(w.engine.saveLayout.logWindowEntries + w.engine.saveLayout.segmentEvents - 1, logEnd(w.book) - w.book.snapshots[0].atEntry);

test('1 合成长局：累计事件文本超过 V8 字串上限，内存里的日志条目与存档引用的片总量有上界；存档、读档、复演摘要一致', { timeout: 30 * 60 * 1000 }, async (t) => {
  const w = await synthetic(WINDOW);
  const perRequest = 60; // 每笔请求 60 步 = 2400 条事件 ≥ snapshotEveryEvents，请求末拍快照、封段、裁窗口
  const target = BUFFER_LIMITS.MAX_STRING_LENGTH + 64 * 1024 * 1024;
  let emitted = 0;
  let maxBound = 0;
  let tailEntries = 0;
  const prev = useReportSink(() => {});
  try {
    while (emitted < target) {
      const shots = w.book.snapshots.at(-1);
      w.push(perRequest);
      assert.notEqual(w.book.snapshots.at(-1), shots, '前提：每笔请求都拍快照、裁窗口');
      const bound = windowBound(w);
      assert.ok(w.book.entries.length <= bound, `窗口 ${w.book.entries.length} 条超过上界 ${bound}`);
      maxBound = Math.max(maxBound, bound);
      emitted = w.count.events * charsPerEvent;
    }
    const before = logEnd(w.book);
    w.push(1); // 尾段：不足一个快照间隔，复演要从最近快照重跑它
    tailEntries = logEnd(w.book) - before;
    assert.ok(w.book.entries.length <= windowBound(w) + tailEntries, '尾段只加尾段本身的条目');
  } finally { useReportSink(prev); }
  t.diagnostic(`events ${w.count.events} entries ${logEnd(w.book)} base ${w.book.base} segments ${w.book.segments.length} window ${w.book.entries.length} maxBound ${maxBound} tail ${tailEntries}`);
  assert.ok(emitted > BUFFER_LIMITS.MAX_STRING_LENGTH, `累计事件文本 ${emitted} 字符超过 ${BUFFER_LIMITS.MAX_STRING_LENGTH}`);
  const m = writeSlot(w.engine, { state: w.state, logBook: w.book }, 0);
  const paths = slotPaths(w.engine, 0);
  const bytes = [...new Set(shardDigestsOf(m))].reduce((n, d) => n + statSync(paths.shard(d)).size, 0);
  // 存档体积上界：窗口上界加尾段的条目（每条填充 PAD，另计 1 KB 结构余量），加世界数据、状态与两份快照的余量 32 MB；与累计事件量（已超 5 亿字符）无关。
  const cap = (maxBound + tailEntries) * (PAD + 1024) + 32 * 1024 * 1024;
  t.diagnostic(`saved ${bytes} bytes, cap ${cap}`);
  assert.ok(bytes < cap, `存档引用的片总量 ${bytes} 字节超过上界 ${cap}`);
  assert.ok(w.book.base > 0 && w.book.segments.length > 0);
  assert.ok(m.logSegments.some((/** @type {any} */ s) => !s.kept), '前提：确有段已裁去正文');
  const loaded = readSlot(w.engine, 0);
  assert.equal(logEnd(loaded.book), logEnd(w.book));
  assert.equal(loaded.book.inputs.length, w.book.inputs.length, '全部输入永久保留');
  const back = replayApply(w.engine, loaded);
  assert.equal(back.saveDigest, m.saveDigest);
  assert.equal(saveDigest(w.engine, w.state, w.book), m.saveDigest);
});

test('2 存档摘要与窗口大小无关；复演途中按窗口裁去的条目由段摘要核，读档复演照样一致', async () => {
  const run = async (/** @type {number} */ window) => {
    const w = await synthetic(window);
    const prev = useReportSink(() => {});
    try { for (const n of [30, 30, 30, 1]) w.push(n); } finally { useReportSink(prev); }
    return w;
  };
  const wide = await run(Number.MAX_SAFE_INTEGER);
  const none = await run(0);
  assert.equal(wide.book.base, 0);
  assert.ok(none.book.base > 0, '前提：窗口 0 的局裁去了旧段正文');
  assert.deepEqual(none.book.segments, wide.book.segments);
  assert.equal(saveDigest(none.engine, none.state, none.book), saveDigest(wide.engine, wide.state, wide.book));
  // 窗口 0 的存档：留着的最早快照（keepSnapshots 份里最旧那份，最近的坏了回退用）之前的段正文全裁，两份快照都能起复演；快照点落在窗口之外即拒。
  const m = writeSlot(none.engine, { state: none.state, logBook: none.book }, 0);
  const loaded = readSlot(none.engine, 0);
  assert.equal(loaded.book.snapshots.length, none.engine.saveLayout.keepSnapshots);
  assert.equal(loaded.book.base, loaded.book.snapshots[0].atEntry, '窗口 0 恰裁到最早快照点');
  for (const snapshot of loaded.book.snapshots) assert.equal(replayApply(none.engine, { ...loaded, snapshot }).saveDigest, m.saveDigest);
  assert.throws(() => replayApply(none.engine, { ...loaded, snapshot: { atEntry: loaded.book.base - 1, state: loaded.snapshot.state } }), { code: 'E-REPLAY-DIVERGE' }, '快照点在窗口之外（正文已裁，无从逐条核）');
  // 宽窗口的存档从较早的快照起、用只留一份快照且窗口 0 的 engine 复演：复演途中旧段即被裁去，逐条比不到的由段摘要与链核，摘要照样一致。
  const mw = writeSlot(wide.engine, { state: wide.state, logBook: wide.book }, 0);
  const lw = readSlot(wide.engine, 0);
  const early = { ...lw, snapshot: lw.book.snapshots[0] };
  assert.ok(early.snapshot.atEntry < lw.snapshot.atEntry);
  const back = replayApply({ ...none.engine, saveLayout: { ...none.engine.saveLayout, keepSnapshots: 1 } }, early);
  assert.ok(back.logBook.base > early.snapshot.atEntry, '前提：复演途中确已裁去');
  assert.equal(back.saveDigest, mw.saveDigest);
});

test('3 篡改即拒：窗口内一条事件被改 → E-REPLAY-DIVERGE；清单链头或已裁段的摘要被改 → E-SAVE-SHARD-DIGEST；窗口外输入片被改 → E-SAVE-SHARD-DIGEST', async () => {
  const w = await synthetic(2 * EVENTS_PER_STEP);
  const prev = useReportSink(() => {});
  try {
    for (const n of [30, 30, 2]) w.push(n);
    const m = writeSlot(w.engine, { state: w.state, logBook: w.book }, 0);
    const paths = slotPaths(w.engine, 0);
    // 窗口内（快照点之后的尾段）改一条事件：读档过关（片摘要按改后重算），复演逐条比对即拒。
    const loaded = readSlot(w.engine, 0);
    const at = loaded.book.entries.findIndex((/** @type {any} */ e, /** @type {number} */ i) => loaded.book.base + i >= loaded.snapshot.atEntry && e.verb === 'verb_longrun_probe');
    assert.ok(at >= 0);
    const forged = { ...loaded, book: { ...loaded.book, entries: loaded.book.entries.map((/** @type {any} */ e, /** @type {number} */ i) => (i === at ? { ...e, payload: { ...e.payload, i: -1 } } : e)) } };
    assert.throws(() => replayApply(w.engine, forged), { code: 'E-REPLAY-DIVERGE' });
    // 清单改链头、改一个已裁段的摘要：读档时链逐环重算不符即拒。
    const text = readFileSync(paths.current, 'utf8');
    const manifest = JSON.parse(text);
    const pruned = manifest.logSegments.findIndex((/** @type {any} */ s) => !s.kept);
    assert.ok(pruned >= 0, '前提：确有段已裁去正文');
    for (const edit of [
      (/** @type {any} */ x) => { x.logSegments.at(-1).chain = x.logSegments[0].chain; },
      (/** @type {any} */ x) => { x.logSegments[pruned].digest = x.logSegments.at(-1).digest; },
    ]) {
      const bad = JSON.parse(text);
      edit(bad);
      writeFileSync(paths.current, JSON.stringify(bad), 'utf8');
      writeFileSync(paths.prev, JSON.stringify(bad), 'utf8');
      assert.throws(() => readSlot(w.engine, 0), { code: 'E-SAVE-SHARD-DIGEST' });
    }
    // 窗口外的输入片：换成同长度的别的输入（片名按内容重算、清单改指它），链里记的输入摘要对不上即拒。
    const seg = manifest.logSegments.find((/** @type {any} */ s) => !s.kept && s.inputs !== null);
    assert.ok(seg, '前提：有已裁段带输入');
    const ins = JSON.parse(readFileSync(paths.shard(seg.inputs), 'utf8'));
    const swapped = canonical(ins.map((/** @type {any} */ e) => ({ ...e, proposal: { effects: [{ op: 'time', minutes: 1 }] } })));
    const digest = w.engine.digestCap.sha256Hex(swapped, 'utf8');
    writeFileSync(paths.shard(digest), swapped, 'utf8');
    const bad = JSON.parse(text);
    bad.logSegments.find((/** @type {any} */ s) => s.inputs === seg.inputs).inputs = digest;
    writeFileSync(paths.current, JSON.stringify(bad), 'utf8');
    writeFileSync(paths.prev, JSON.stringify(bad), 'utf8');
    assert.throws(() => readSlot(w.engine, 0), { code: 'E-SAVE-SHARD-DIGEST' });
    // 原样写回即可读、复演摘要一致。
    writeFileSync(paths.current, text, 'utf8');
    assert.equal(replayApply(w.engine, readSlot(w.engine, 0)).saveDigest, m.saveDigest);
  } finally { useReportSink(prev); }
});

test('4 请求编号有缺口即读档拒绝（不拖到复演）：尾段整体错一号；已裁段起号跳一号、相邻已裁段止号与起号同挪一号（链都按改后全量重算），读档都报 E-SAVE-SHARD-DIGEST', async () => {
  const w = await synthetic(2 * EVENTS_PER_STEP);
  const prev = useReportSink(() => {});
  try {
    // 多笔小请求：每笔约 42 条，满 snapshotEveryEvents 才拍快照封段，故已裁段里有含多笔请求的段（止号 > 起号）；拍过三次以上快照，最早几段确已裁去。
    for (let i = 0; i < 80; i++) w.push(1);
    w.push(2);
    writeSlot(w.engine, { state: w.state, logBook: w.book }, 0);
    const paths = slotPaths(w.engine, 0);
    const text = readFileSync(paths.current, 'utf8');
    const sha = (/** @type {string} */ body) => w.engine.digestCap.sha256Hex(body, 'utf8');
    /** 写一片，返回摘要。 @param {unknown} content */
    const put = (content) => { const body = canonical(content); const d = sha(body); writeFileSync(paths.shard(d), body, 'utf8'); return d; };
    /** 链按改后的段位置全量重算（同 kernel/save.mjs 的链式摘要口径），只留结构核验能拦。 @param {any} x */
    const rechain = (x) => { let chain = null; for (const s of x.logSegments) { chain = sha(canonical([chain, s.digest, s.inputs, s.end, s.inputEnd, s.fromSeq, s.toSeq])); s.chain = chain; } };
    const reject = (/** @type {any} */ bad, /** @type {string} */ why) => {
      writeFileSync(paths.current, JSON.stringify(bad), 'utf8');
      writeFileSync(paths.prev, JSON.stringify(bad), 'utf8');
      assert.throws(() => readSlot(w.engine, 0), { code: 'E-SAVE-SHARD-DIGEST' }, why);
    };
    // 尾段（快照点之后的 2 步）整体错一号：尾段内部自洽，与最后一段止号之间缺一号。
    const tailGap = JSON.parse(text);
    const tail = JSON.parse(readFileSync(paths.shard(tailGap.shardDigests.doc_log), 'utf8'));
    assert.ok(tail.length > 0, '前提：尾段非空');
    const shifted = tail.map((/** @type {any} */ e) => ({ ...e, seq: e.seq + 1 }));
    tailGap.shardDigests.doc_log = put(shifted);
    tailGap.shardDigests.doc_input = put(shifted.filter((/** @type {any} */ e) => e.kind !== 'event'));
    reject(tailGap, '尾段起号与最后一段止号之间有缺口');
    // 已裁段 s：不是第一段、以新请求起头（起号 = 上段止号 + 1）、含多笔请求（止号 > 起号）。
    const segs = JSON.parse(text).logSegments;
    const k = segs.findIndex((/** @type {any} */ s, /** @type {number} */ i) => i > 0 && !s.kept && s.fromSeq === segs[i - 1].toSeq + 1 && s.toSeq > s.fromSeq);
    assert.ok(k > 0, '前提：有含多笔请求、以新请求起头的已裁段');
    // (a) 只把 s 的起号加一，止号不动：只有「起号 ∈ {上段止号, 上段止号 + 1}」这条能拦（输入条数照旧对得上止号）。
    const fromGap = JSON.parse(text);
    fromGap.logSegments[k].fromSeq += 1;
    rechain(fromGap);
    reject(fromGap, '已裁段起号跳号');
    // (b) 相邻两段 k−1、k：k−1 的止号与 k 的起号同挪一号，输入条数不动：起号承接照旧成立，只有「段内输入条数 = 止号 − 上段止号」这条能拦。
    const countGap = JSON.parse(text);
    countGap.logSegments[k - 1].toSeq += 1;
    countGap.logSegments[k].fromSeq += 1;
    rechain(countGap);
    reject(countGap, '段内输入条数与编号跨度对不上');
    writeFileSync(paths.current, text, 'utf8');
    writeFileSync(paths.prev, text, 'utf8');
    assert.ok(readSlot(w.engine, 0).book.inputs.every((/** @type {any} */ e, /** @type {number} */ i) => e.seq === i + 1), '原样写回可读，输入编号从 1 起连续');
  } finally { useReportSink(prev); }
});

test('5 单笔请求的条目多于窗口：窗口按「日志末尾 − 最早快照点」贴齐（裁到最早快照点为止），两份快照都能复演，摘要一致', async () => {
  const w = await synthetic(2 * EVENTS_PER_STEP);
  const prev = useReportSink(() => {});
  try {
    for (const n of [30, 30, 30]) {
      w.push(n);
      const { atEntry } = w.book.snapshots[0];
      assert.ok(logEnd(w.book) - atEntry > w.engine.saveLayout.logWindowEntries + w.engine.saveLayout.segmentEvents - 1, '前提：最早快照以来的条目多于窗口');
      assert.equal(w.book.base, atEntry, '裁到最早快照点为止');
      assert.equal(w.book.entries.length, logEnd(w.book) - atEntry);
    }
    const m = writeSlot(w.engine, { state: w.state, logBook: w.book }, 0);
    const loaded = readSlot(w.engine, 0);
    assert.equal(loaded.book.snapshots.length, 2);
    for (const snapshot of loaded.book.snapshots) assert.equal(replayApply(w.engine, { ...loaded, snapshot }).saveDigest, m.saveDigest);
  } finally { useReportSink(prev); }
});
