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

test('1 合成长局：累计事件文本超过 V8 字串上限，内存里的日志条目与存档引用的片总量有上界；存档、读档、复演摘要一致', { timeout: 30 * 60 * 1000 }, async (t) => {
  const w = await synthetic(WINDOW);
  const perRequest = 60; // 每笔请求 60 步 = 2400 条事件 ≥ snapshotEveryEvents，请求末拍快照、封段、裁窗口
  const target = BUFFER_LIMITS.MAX_STRING_LENGTH + 64 * 1024 * 1024;
  let emitted = 0;
  let maxEntries = 0;
  let perRequestEntries = 0;
  const prev = useReportSink(() => {});
  try {
    while (emitted < target) {
      const before = logEnd(w.book);
      w.push(perRequest);
      perRequestEntries = Math.max(perRequestEntries, logEnd(w.book) - before);
      emitted = w.count.events * charsPerEvent;
      maxEntries = Math.max(maxEntries, w.book.entries.length);
    }
    w.push(1); // 尾段：不足一个快照间隔，复演要从最近快照重跑它
  } finally { useReportSink(prev); }
  t.diagnostic(`events ${w.count.events} entries ${logEnd(w.book)} base ${w.book.base} segments ${w.book.segments.length} maxEntries ${maxEntries} perRequest ${perRequestEntries}`);
  assert.ok(emitted > BUFFER_LIMITS.MAX_STRING_LENGTH, `累计事件文本 ${emitted} 字符超过 ${BUFFER_LIMITS.MAX_STRING_LENGTH}`);
  const m = writeSlot(w.engine, { state: w.state, logBook: w.book }, 0);
  const paths = slotPaths(w.engine, 0);
  const bytes = [...new Set(shardDigestsOf(m))].reduce((n, d) => n + statSync(paths.shard(d)).size, 0);
  // 存档体积上界：窗口加至多两笔请求的条目（每条填充 PAD，另计 1 KB 结构余量），加世界数据、状态与两份快照的余量 32 MB；与累计事件量（已超 5 亿字符）无关。
  const cap = (WINDOW + 2 * perRequestEntries) * (PAD + 1024) + 32 * 1024 * 1024;
  t.diagnostic(`saved ${bytes} bytes, cap ${cap}`);
  assert.ok(bytes < cap, `存档引用的片总量 ${bytes} 字节超过上界 ${cap}`);
  assert.ok(maxEntries <= WINDOW + 2 * perRequestEntries, `内存里的条目数上界：最多 ${maxEntries}`);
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

test('4 请求编号有缺口即读档拒绝（不拖到复演）：尾段整体错一号、某个已裁段起号跳一号（链按改后全量重算），读档都报 E-SAVE-SHARD-DIGEST', async () => {
  const w = await synthetic(2 * EVENTS_PER_STEP);
  const prev = useReportSink(() => {});
  try {
    for (const n of [30, 30, 30, 2]) w.push(n);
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
    // 某个已裁段（不是第一段、起号承接上段止号 + 1 的那种）起号再跳一号，链按改后位置全量重算。
    const segGap = JSON.parse(text);
    const k = segGap.logSegments.findIndex((/** @type {any} */ s, /** @type {number} */ i) => i > 0 && !s.kept && s.fromSeq === segGap.logSegments[i - 1].toSeq + 1);
    assert.ok(k > 0, '前提：有已裁段以新请求起头');
    segGap.logSegments[k].fromSeq += 1;
    segGap.logSegments[k].toSeq = Math.max(segGap.logSegments[k].toSeq, segGap.logSegments[k].fromSeq);
    rechain(segGap);
    reject(segGap, '已裁段起号跳号');
    writeFileSync(paths.current, text, 'utf8');
    writeFileSync(paths.prev, text, 'utf8');
    assert.ok(readSlot(w.engine, 0).book.inputs.every((/** @type {any} */ e, /** @type {number} */ i) => e.seq === i + 1), '原样写回可读，输入编号从 1 起连续');
  } finally { useReportSink(prev); }
});
