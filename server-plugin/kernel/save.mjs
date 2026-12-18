// 存档写侧与公共序列化（S1-1 卡 B2；卷二十七 R27-4.1–4.11 :542–:563、R27-7.3 :742；卷二 :1012、:1212）。
// 日志簿（logBook）即卷二十七的事件日志 `doc_log`：与 state 并列、只追加，不随事务回滚（卷二十七 :742 条目先单独提交）。
// 输入与派生事件分离（12-06 盲审 Q2-1，李白裁定甲）：外来输入另记一份 doc_input，永久保留并进存档摘要；日志（输入与派生事件交错）按 segmentEvents 封段，
// 每段记内容摘要与链式摘要（本段链 = sha(canonical([上段链, 本段摘要]))），存档摘要只含链头与未封尾段的摘要；已封段的正文在快照点之前、且距末尾超出
// logWindowEntries 条即从内存与存档裁去（只留段的摘要与链），存档与内存不再随天数增长。复演从最近快照起，其后条目全在窗口内逐条核，窗口外由链头经存档摘要核。
// 序列化只有 storage.mjs 的 canonical 一种（:545；卷一:643 指 storage）；摘要只经注入的 engine.digestCap.sha256Hex（卷二 :1054，kernel 不 import node:crypto）。
// 布局名、分片方式、快照间隔、封段条数与保留数都读 engine.saveLayout（rules.saveLayout），槽位数读 engine.host.saveSlotCount（rules.host）。
// 不读墙钟（:562）；不放模块级状态，日志簿与 state 一律显式传参。

import { constants as BUFFER_LIMITS } from 'node:buffer';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { isAbsolute, relative } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { base64ToBytes, clone, utf8Length, utf8ToText } from './bytes.mjs';
import { KernelError, codeOf, reportError } from './errors.mjs';
import { GRAMMAR_TOKENS, T } from './handles.mjs';
import { stateMemo } from './memo.mjs';
import { canonical, readPath } from './storage.mjs';

const UTF8 = 'utf8';

/**
 * 一个已封日志段：末尾位置（全程绝对位置，不含）、到段末为止的输入条数、起止请求编号（含两端）、内容摘要、段内输入条目的摘要（段内没有输入为 null）、
 * 链式摘要（本段链 = sha(canonical([上段链, 内容摘要, 输入摘要]))）。
 * @typedef {{end: number, inputEnd: number, fromSeq: number, toSeq: number, digest: string, inputs: string | null, chain: string}} LogSegment
 */
/** 清单里的日志段：另记正文是否还在（kept；窗口外的段只有摘要与链、输入片，没有正文片）。 @typedef {LogSegment & {kept: boolean}} ManifestSegment */
/**
 * 日志簿。entries 是窗口内的日志条目（输入与派生事件交错），entries[0] 的全程绝对位置是 base（之前的已裁去）；inputs 是全部输入条目（永久，即 doc_input）；
 * segments 是全部已封日志段（含已裁去正文的）；snapshots 的 atEntry 是绝对位置。
 * @typedef {{entries: LogEntry[], base: number, inputs: LogEntry[], segments: LogSegment[], snapshots: Array<{atEntry: number, state: any}>}} LogBook
 */
/** 日志条目（输入或派生事件；形状由各写者定，内核只读 seq 与 kind）。 @typedef {any} LogEntry */
/** 校验与导入读到的清单字段。 @typedef {{slot: number, clockMinute: number, engineRulesDigest: string, dataPacksDigest: string, shardDigests: Record<string, string>, snapshotIndex: Array<{atEntry: number, state: string}>, logSegments: ManifestSegment[]}} SaveManifest */
/** 校验与导入用到的 engine 字段。 @typedef {{digestCap: {sha256Hex: (text: string, encoding: string) => string}, engineRulesDigest: string, dataPacksDigest: string, host: {saveImportMaxBytes: number, saveSlotCount: number}, docData: {wire: {exportFormat: string}}}} SaveEngine */

/** 接回日志时只看条目的请求编号与 kind。 @typedef {{seq: number, kind?: unknown}} SeqEntry */

/** 新建空日志簿（doc_log）。 @returns {LogBook} */
export function createLogBook() {
  return { entries: [], base: 0, inputs: [], segments: [], snapshots: [] };
}

/** 派生事件条目的 kind（其余 kind 都是外来输入，卷二十七 :742）；写日志的 transaction.mjs、scheduler.mjs 与本文件都只用这一处。 */
export const EVENT_KIND = 'event';
/** @param {{kind?: unknown}} e @returns {boolean} */
const isInput = (e) => e.kind !== EVENT_KIND;

/** 日志全程的末尾位置（已裁去的也计）。 @param {LogBook} book @returns {number} */
export function logEnd(book) {
  return book.base + book.entries.length;
}

/** @param {any} v @returns {any} */
function freezeDeep(v) {
  if (v !== null && typeof v === 'object') { for (const k of Object.keys(v)) freezeDeep(v[k]); Object.freeze(v); }
  return v;
}

/** 追加一条（深拷贝后冻结）；输入条目同一对象另记进 inputs。 @param {LogBook} book @param {Record<string, any>} entry @returns {void} */
export function appendEntry(book, entry) {
  const e = freezeDeep(clone(entry));
  book.entries.push(e);
  if (isInput(e)) book.inputs.push(e);
}

/** 下一个请求编号 = 最后一条输入的编号 + 1（从日志派生，不另存计数器；派生事件与它的输入同号）；空簿从 1 起。 @param {LogBook} book @returns {number} */
export function nextRequestSeq(book) {
  const n = book.inputs.length;
  return n === 0 ? 1 : book.inputs[n - 1].seq + 1;
}

/**
 * 从存档或另一本日志簿的一段恢复日志簿：条目与输入原样冻结、不再深拷贝（读档时它们刚由 JSON 解出，复演时来自已冻结的原簿），段表与快照表另起数组。
 * @param {Pick<LogBook, 'entries' | 'base' | 'inputs' | 'segments' | 'snapshots'>} from @returns {LogBook}
 */
export function restoreLogBook(from) {
  return {
    entries: from.entries.map(freezeDeep),
    base: from.base,
    inputs: from.inputs.map(freezeDeep),
    segments: from.segments.map(({ end, inputEnd, fromSeq, toSeq, digest, inputs, chain }) => ({ end, inputEnd, fromSeq, toSeq, digest, inputs, chain })),
    snapshots: [...from.snapshots],
  };
}

/** 是否外来输入条目（派生事件以外的 kind）。 @param {{kind?: unknown}} e @returns {boolean} */
export function isInputEntry(e) {
  return isInput(e);
}

/**
 * 链式摘要的下一环：上段链、本段内容摘要、段内输入摘要，连同段的位置（末尾、到段末的输入条数、起止编号）一起入链——裁去正文的段，位置与输入也由链核。
 * @param {{digestCap: {sha256Hex: (text: string, encoding: string) => string}}} engine @param {string | null} prev @param {Omit<LogSegment, 'chain'>} s @returns {string}
 */
function chainNext(engine, prev, s) {
  return engine.digestCap.sha256Hex(canonical([prev, s.digest, s.inputs, s.end, s.inputEnd, s.fromSeq, s.toSeq]), UTF8);
}

/**
 * 一笔请求处理完（刻边界）时调（卷二十七 :551 快照只在刻边界）：还没有快照、或距上个快照的条目数达 snapshotEveryEvents 即拍一个
 * {atEntry, state}；只留最近 keepSnapshots 个。拍下快照即把快照点之前还没封的条目封段（sealUpTo），再按窗口裁去旧段正文（trimLog）。
 * 未登记异常时撤回本次尚未封段的输入。若已有事务提交，原有事实与收尾事件必须保留，序号位置只记不可执行的中止回执，
 * 就地封段并拍快照。复演从该边界之后开始，不再执行失败的命令；没有写入时连同试记的事件一起撤回，不占序号。
 * @param {any} engine @param {any} state @param {LogBook} book @param {{start: number, changed: boolean}} [aborted] @returns {void}
 */
export function tickEnd(engine, state, book, aborted) {
  if (aborted) {
    const { start, changed } = aborted;
    const input = book.inputs.pop();
    if (!changed) {
      book.entries.length = start;
      return;
    }
    const receipt = Object.freeze({ seq: input.seq, kind: 'halt' });
    book.entries[start] = receipt;
    book.inputs.push(receipt);
  }
  const { snapshotEveryEvents, keepSnapshots } = engine.saveLayout;
  const shots = book.snapshots;
  const last = shots.length === 0 ? null : shots[shots.length - 1];
  const end = logEnd(book);
  if (!aborted && last !== null && end - last.atEntry < snapshotEveryEvents) return;
  shots.push({ atEntry: end, state: clone(state) });
  while (shots.length > keepSnapshots) shots.shift();
  sealUpTo(engine, book, end);
  trimLog(engine, book);
}

/**
 * 把 [上一段末尾, at) 每满 segmentEvents 条封成一段，余下的到快照点 at 为一段（同一请求的条目可分在两段，12-06 盲审 Q2-1：一次长推进不再是一个巨片）。
 * 封段即记内容摘要与链；已封的不再变，条目只追加且冻结，所以各段内容不变。
 * @param {{saveLayout: {segmentEvents: number}, digestCap: {sha256Hex: (text: string, encoding: string) => string}}} engine @param {LogBook} book @param {number} at 快照点（请求边界，绝对位置）
 */
function sealUpTo(engine, book, at) {
  const { segmentEvents } = engine.saveLayout;
  const { entries, base, segments } = book;
  for (let from = segments.at(-1)?.end ?? 0; from < at;) {
    const end = Math.min(from + segmentEvents, at);
    const seg = entries.slice(from - base, end - base);
    const ins = seg.filter(isInput);
    const prev = segments.at(-1);
    const digest = shaText(engine, canonical(seg));
    const inputs = ins.length === 0 ? null : shaText(engine, canonical(ins));
    const s = { end, inputEnd: (prev?.inputEnd ?? 0) + ins.length, fromSeq: seg[0].seq, toSeq: seg[seg.length - 1].seq, digest, inputs };
    segments.push({ ...s, chain: chainNext(engine, prev?.chain ?? null, s) });
    from = end;
  }
}

/**
 * 按窗口裁去旧段正文：末尾不晚于留着的最早快照点、且距日志末尾超出 logWindowEntries 条的已封段，从内存里删去条目（base 前移到段边界），只留段的摘要与链；段内输入仍在 inputs。
 * 留着的每份快照（keepSnapshots 份，最近的坏了回退上一份，卷二十七 R27-4.8）之后的条目一律留着，从哪一份起复演都能逐条核。
 * @param {{saveLayout: {logWindowEntries: number}}} engine @param {LogBook} book
 */
function trimLog(engine, book) {
  const { logWindowEntries } = engine.saveLayout;
  const end = logEnd(book);
  const snapAt = book.snapshots[0]?.atEntry ?? 0;
  let cut = book.base;
  for (const s of book.segments) {
    if (s.end <= cut) continue;
    if (s.end > snapAt || end - s.end < logWindowEntries) break;
    cut = s.end;
  }
  if (cut === book.base) return;
  book.entries.splice(0, cut - book.base);
  book.base = cut;
}

/**
 * 组装逻辑文档各部分（卷二十七 :542；持有与账本尚无，留空对象；doc_input 是全部输入，doc_log 是窗口内的日志条目）。分片表覆盖的核对在装配期（rules/load/mount.mjs）。
 * @param {any} engine @param {any} state @param {LogBook} book @returns {Record<string, any>}
 */
export function docOf(engine, state, book) {
  return { doc_data: engine.docData, doc_state: state, doc_holdings: {}, doc_ledger: {}, doc_input: book.inputs, doc_log: book.entries };
}

/** 按排除表剔除子树（卷二 :1212；模式按 `.` 分段、`*` 恰配一段）：返回新对象，不改原值。 @param {any} v @param {string[][]} pats @returns {any} */
function prune(v, pats) {
  if (v === null || typeof v !== 'object' || Array.isArray(v) || pats.length === 0) return v;
  /** @type {Record<string, any>} */
  const out = {};
  for (const k of Object.keys(v)) {
    const here = pats.filter((p) => p[0] === GRAMMAR_TOKENS.wildcard || p[0] === k);
    if (here.some((p) => p.length === 1)) continue;
    out[k] = prune(v[k], here.map((p) => p.slice(1)));
  }
  return out;
}

/** @param {any} engine @param {string} text @returns {string} */
const shaText = (engine, text) => engine.digestCap.sha256Hex(text, UTF8);

// 世界数据副本的规范文本缓存：装配后它每层都冻结、不会再变，按对象经 stateMemo 只序列化一次（同 rules/transport/router-caps.mjs 的 wireEnv）。
// 有任何一层没冻结的（如装配前的原文）可能被原地改，格里记 null，每次现算；逐层核只在建格时做一次（冻结不可撤销，核过的文本一直有效）。
const STATIC_TEXT_MEMO = 'kernel/save.mjs#staticText';
const STATIC_TEXT_INPUTS = Object.freeze([Object.freeze([GRAMMAR_TOKENS.wildcard])]);
/** @param {unknown} v @returns {boolean} */
const frozenThrough = (v) => v === null || typeof v !== 'object' || (Object.isFrozen(v) && Object.values(v).every(frozenThrough));

/** 世界数据副本的规范文本。 @param {object} docData @returns {string} */
function staticText(docData) {
  const build = () => (frozenThrough(docData) ? canonical(docData) : null);
  return (Object.isFrozen(docData) ? stateMemo(docData, undefined, [STATIC_TEXT_MEMO], build, STATIC_TEXT_INPUTS) : null) ?? canonical(docData);
}

/**
 * 存档摘要（卷二十七 :542 只此一种；12-06 盲审 Q2-1 李白裁定改为各片摘要的摘要，不再把整份文档拼成一个字串）：
 * sha256(canonical({doc_data、doc_state（剔除排除表后）、doc_holdings、doc_ledger 各自的摘要, doc_input: 未封尾段里输入的摘要, doc_log: {chain: 链头, tail: 未封尾段摘要}}))。
 * 已封段的条目与输入都由链头计入，与窗口大小无关（裁去正文的段同样计入）。known 是调用方同一时刻已算好的各部分规范文本（canonical 的 known），可省一次序列化。
 * @param {any} engine @param {any} state @param {LogBook} book @param {ReadonlyMap<unknown, string>} [known] @returns {string}
 */
export function saveDigest(engine, state, book, known = new Map()) {
  const pats = engine.digestExclude.map((/** @type {string} */ p) => p.split(GRAMMAR_TOKENS.pathSep));
  const digestOf = (/** @type {unknown} */ v) => shaText(engine, known.get(v) ?? canonical(v, known));
  const { tail, inputTail } = tailsOf(book);
  return shaText(engine, canonical({
    doc_data: shaText(engine, staticText(engine.docData)),
    doc_state: digestOf(prune(state, pats)),
    doc_holdings: digestOf({}),
    doc_ledger: digestOf({}),
    doc_input: digestOf(inputTail),
    doc_log: { chain: book.segments.at(-1)?.chain ?? null, tail: digestOf(tail) },
  }));
}

/** 未封尾段：日志尾段条目与其中的输入（同一批对象）。 @param {LogBook} book */
function tailsOf(book) {
  const last = book.segments.at(-1);
  return { tail: book.entries.slice((last?.end ?? 0) - book.base), inputTail: book.inputs.slice(last?.inputEnd ?? 0) };
}

/** 世界数据副本摘要（卷二十七 :543 的 dataDigest，清单字段 dataPacksDigest）。 @param {any} engine @param {any} docData @returns {string} */
export function dataPacksDigestOf(engine, docData) {
  return shaText(engine, staticText(docData));
}

/** 源码清单摘要（清单字段 engineRulesDigest；卷二十七 :544）。 @param {any} engine @param {Array<{path: string, text: string}>} sources @returns {string} */
export function engineRulesDigestOf(engine, sources) {
  return shaText(engine, canonical(sources));
}

/** 槽位核对（卷二十七 :562：取值 [0, saveSlotCount)）。 @param {any} engine @param {unknown} slot @returns {number} */
export function checkSlot(engine, slot) {
  if (!Number.isInteger(slot) || /** @type {number} */ (slot) < 0 || /** @type {number} */ (slot) >= engine.host.saveSlotCount) {
    throw new KernelError('E-SAVE-SLOT-INVALID', {}, 'slot must be an integer in [0, saveSlotCount)');
  }
  return /** @type {number} */ (slot);
}

/** 槽位的目录与文件 URL（名字全读 rules.saveLayout.files）。 @param {any} engine @param {number} slot */
export function slotPaths(engine, slot) {
  const f = engine.saveLayout.files;
  const dir = new URL(`${f.slotDirPrefix}${slot}/`, engine.saveRoot);
  const shardDir = new URL(`${f.shardDir}/`, dir);
  return {
    dir, shardDir,
    current: new URL(f.manifest, dir), prev: new URL(f.prevManifest, dir), tmp: new URL(`${f.manifest}${f.tmpSuffix}`, dir),
    shard: (/** @type {string} */ digest) => new URL(`${digest}${f.shardExt}`, shardDir),
  };
}

/** 这一片是否已在盘上且内容完好。 @param {URL} file @param {string} text */
function shardOnDisk(file, text) {
  try { return readFileSync(file, UTF8) === text; } catch { return false; }
}

const DIGEST_HEX = /^[0-9a-f]{64}$/;

/** 一个槽位现存清单（当前与上一份）引用的片摘要；文件不存在跳过，读不出或解不开即抛。 @param {ReturnType<typeof slotPaths>} paths @returns {string[]} */
function slotRefs(paths) {
  return [paths.current, paths.prev].flatMap((file) => {
    let text;
    try { text = readFileSync(file, UTF8); } catch (e) {
      if (Object(e).code === 'ENOENT') return [];
      throw e;
    }
    return shardDigestsOf(JSON.parse(text));
  });
}

/**
 * 清孤儿片：清单提交之后调。凡分片目录的真实路径与本槽相同的槽位（含目录链接），其当前与上一份清单引用的片都保留；
 * 有一份清单读不懂就不知道它引用了什么，本次一片不删。分片目录的真实路径须在存档根目录之内，否则不删。
 * 只删目录里名为「摘要 + 片扩展名」（或再加临时后缀的写盘残留）的普通文件，其余一律不碰。
 * 存档已提交，清理失败不抛：报一次 E-SAVE-WRITE-FAIL，留待下次存档再清。
 * @param {{saveLayout: {files: {shardExt: string, tmpSuffix: string}}, saveRoot: URL, host: {saveSlotCount: number}}} engine @param {number} n 刚提交的槽位
 */
function sweepShards(engine, n) {
  const { shardExt, tmpSuffix } = engine.saveLayout.files;
  const { shardDir } = slotPaths(engine, n);
  let failed = false;
  try {
    const real = realpathSync(shardDir);
    const rel = relative(realpathSync(engine.saveRoot), real);
    if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) throw new KernelError('E-SAVE-WRITE-FAIL', {}, 'shard directory is outside the save root');
    /** @type {Set<string>} */
    const kept = new Set();
    for (let s = 0; s < engine.host.saveSlotCount; s++) {
      const paths = slotPaths(engine, s);
      // 只有确实没有这个目录才跳过；别的错（如没权限）就不知道它是否与本槽共用，交外层按读不懂处理，一片不删。
      try { if (realpathSync(paths.shardDir) !== real) continue; } catch (e) {
        if (Object(e).code === 'ENOENT') continue;
        throw e;
      }
      for (const digest of slotRefs(paths)) kept.add(`${digest}${shardExt}`);
    }
    for (const item of readdirSync(shardDir, { withFileTypes: true })) {
      const { name } = item;
      const stem = name.endsWith(tmpSuffix) ? name.slice(0, -tmpSuffix.length) : name;
      if (!item.isFile() || kept.has(name) || !stem.endsWith(shardExt) || !DIGEST_HEX.test(stem.slice(0, -shardExt.length))) continue;
      try { unlinkSync(new URL(name, shardDir)); } catch { failed = true; }
    }
  } catch { failed = true; }
  if (failed) reportError(new KernelError('E-SAVE-WRITE-FAIL', { slot: n }, 'orphan shard sweep incomplete'));
}

/**
 * 把一份清单及其各片提交进槽位（卷二十七 :558）：写各片（按内容摘要寻址，已存在且完好即不重写；已封段跨多份清单共用，坏片须在此补好）
 * → 写临时清单 → 旧清单改名为上一份 → 原子改名提交 → 清孤儿片（sweepShards）。
 * writeSlot 与导入 importSlot 共用这一条写盘流程。写盘失败 E-SAVE-WRITE-FAIL。
 * @param {any} engine @param {number} n 已核过的槽位 @param {Map<string, string>} texts 片摘要 → 片文本 @param {Record<string, any>} manifest
 */
export function commitSlot(engine, n, texts, manifest) {
  const paths = slotPaths(engine, n);
  const fail = () => new KernelError('E-SAVE-WRITE-FAIL', {}, 'save write failed');
  // 片目录可按布局表放在槽目录之外（多槽共用），两个目录各建各的。
  try { for (const d of [paths.dir, paths.shardDir]) mkdirSync(d, { recursive: true }); } catch { throw fail(); }
  for (const [digest, text] of texts) {
    const file = paths.shard(digest);
    if (shardOnDisk(file, text)) continue;
    const tmp = new URL(`${file.href}${engine.saveLayout.files.tmpSuffix}`);
    try { writeFileSync(tmp, text, UTF8); renameSync(tmp, file); } catch { throw fail(); }
  }
  try {
    writeFileSync(paths.tmp, canonical(manifest), UTF8);
    if (existsSync(paths.current)) renameSync(paths.current, paths.prev);
    renameSync(paths.tmp, paths.current);
  } catch { throw fail(); }
  sweepShards(engine, n);
}

/**
 * 存槽 writeSlot（index.mjs 的公共入口 saveSlot 与菜单存档 menu-entry 经 world.save 调它；卷二十七 :556–:558、:562）：各片按内容摘要寻址，经 commitSlot 落盘。
 * 清单只含 slot、clockMinute、两个指纹、快照索引、片摘要、日志段、存档摘要，不含任何墙钟。写盘失败 E-SAVE-WRITE-FAIL。
 * @param {any} engine @param {{state: any, logBook: LogBook}} world @param {number} slot @returns {{slot: number} & Record<string, any>} 清单
 */
export function writeSlot(engine, world, slot) {
  const n = checkSlot(engine, slot);
  const book = world.logBook;
  const doc = docOf(engine, world.state, book);
  /** @type {Map<string, string>} */
  const texts = new Map();
  /** @type {Map<unknown, string>} 各部分的规范文本：写片与存档摘要共用，只序列化一次（本函数同步，其间内容不变） */
  const known = new Map([[doc.doc_data, staticText(doc.doc_data)]]);
  const put = (/** @type {unknown} */ content) => {
    const text = known.get(content) ?? canonical(content);
    known.set(content, text);
    const digest = shaText(engine, text);
    texts.set(digest, text);
    return digest;
  };
  // 日志落盘：窗口内的已封段各一片正文（片名即封段时记的摘要），段内有输入的另一片输入（窗口外的段只剩这一片，doc_input 永久保留）；
  // 未封尾段的条目在 shardDigests.doc_log，其中的输入在 shardDigests.doc_input。
  const { entries, base, inputs, segments } = book;
  let prev = { end: 0, inputEnd: 0 };
  for (const s of segments) {
    if (s.end > base) texts.set(s.digest, canonical(entries.slice(prev.end - base, s.end - base)));
    if (s.inputs !== null) texts.set(s.inputs, canonical(inputs.slice(prev.inputEnd, s.inputEnd)));
    prev = s;
  }
  const { tail, inputTail } = tailsOf(book);
  /** @type {Record<string, string>} */
  const shardDigests = {};
  for (const [part, content] of Object.entries({ ...doc, doc_input: inputTail, doc_log: tail })) shardDigests[part] = put(content);
  const manifest = {
    slot: n,
    clockMinute: readPath(world.state, engine.P.clock_minute()),
    engineRulesDigest: engine.engineRulesDigest,
    dataPacksDigest: engine.dataPacksDigest,
    snapshotIndex: book.snapshots.map((s) => ({ atEntry: s.atEntry, state: put(s.state) })),
    shardDigests,
    logSegments: segments.map(({ end, inputEnd, fromSeq, toSeq, digest, inputs, chain }) => ({ end, inputEnd, fromSeq, toSeq, digest, inputs, chain, kept: end > base })),
    saveDigest: saveDigest(engine, world.state, book, known),
  };
  commitSlot(engine, n, texts, manifest);
  return manifest;
}

/** 清单引用的全部片摘要（各部分、各快照、窗口内的已封日志段正文与各段的输入片）。 @param {any} manifest @returns {string[]} */
export function shardDigestsOf(manifest) {
  return [
    ...Object.values(manifest.shardDigests),
    ...manifest.snapshotIndex.map((/** @type {any} */ s) => s.state),
    ...manifest.logSegments.flatMap((/** @type {ManifestSegment} */ s) => [...(s.kept ? [s.digest] : []), ...(s.inputs === null ? [] : [s.inputs])]),
  ];
}

/**
 * 把窗口内各已封段与活跃尾段接回窗口日志、把各段输入与输入尾段接回全部输入；不合即抛（调用方按片摘要不符论）。结构核验（不放宽到复演时才发现）：
 * 段末尾位置严格递增、输入条数不减；请求编号首段从 1 起，其后每段起号是上段止号或止号 + 1，止号不小于起号；每个请求恰有一条输入（在它的第一条），
 * 故段内输入条数 = 本段止号 − 上段止号；链式摘要（含段位置）逐环重算相符；正文还在（kept）的段是一段后缀，条目数与位置相符，逐条编号只在输入处加 1、其余同号，
 * 段内输入与输入片相同；最后一段末尾恰是最近快照点；尾段同样逐条接续；全部输入的编号从 1 起连续。
 * @param {Pick<SaveEngine, 'digestCap'>} engine @param {SaveManifest} manifest @param {(digest: string) => SeqEntry[]} part 按摘要取片（已核摘要；是否数组由本函数核） @param {number} atEntry 最近快照点
 * @returns {{entries: SeqEntry[], base: number, inputs: SeqEntry[]}}
 */
function joinLog(engine, manifest, part, atEntry) {
  const bad = () => new KernelError('E-SAVE-SHARD-DIGEST');
  const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => canonical(a) === canonical(b);
  const { logSegments } = manifest;
  if (!Array.isArray(logSegments)) throw bad();
  /** @type {SeqEntry[]} */
  const entries = [];
  /** @type {SeqEntry[]} */
  const inputs = [];
  // 逐条接续：输入条目编号 = 上一条编号 + 1，派生事件与上一条同号（首条之前视为 0 号）。
  let lastSeq = 0;
  const follow = (/** @type {SeqEntry[]} */ list) => {
    for (const e of list) {
      if (e === null || typeof e !== 'object' || e.seq !== (isInput(e) ? lastSeq + 1 : lastSeq) || lastSeq + (isInput(e) ? 1 : 0) === 0) throw bad();
      lastSeq = e.seq;
    }
  };
  let prev = { end: 0, inputEnd: 0, toSeq: 0, kept: false };
  /** @type {string | null} */
  let chain = null;
  let base = 0;
  for (const s of logSegments) {
    const ok = [s.end, s.inputEnd, s.fromSeq, s.toSeq].every(Number.isInteger) && s.end > prev.end && s.inputEnd >= prev.inputEnd
      && (prev.end === 0 ? s.fromSeq === 1 : s.fromSeq === prev.toSeq || s.fromSeq === prev.toSeq + 1) && s.toSeq >= s.fromSeq
      && s.inputEnd - prev.inputEnd === s.toSeq - prev.toSeq && typeof s.kept === 'boolean' && (s.inputs === null) === (s.inputEnd === prev.inputEnd);
    if (!ok || (prev.kept && !s.kept)) throw bad();
    chain = chainNext(engine, chain, s);
    if (chain !== s.chain) throw bad();
    const ins = s.inputs === null ? [] : part(s.inputs);
    if (!Array.isArray(ins) || ins.length !== s.inputEnd - prev.inputEnd) throw bad();
    for (const e of ins) inputs.push(e);
    if (s.kept) {
      const seg = part(s.digest);
      if (!Array.isArray(seg) || seg.length !== s.end - prev.end || seg[0].seq !== s.fromSeq || seg[seg.length - 1].seq !== s.toSeq || !same(seg.filter(isInput), ins)) throw bad();
      lastSeq = prev.toSeq;
      follow(seg);
      for (const e of seg) entries.push(e);
    } else {
      base = s.end;
    }
    prev = { ...s };
  }
  if (prev.end !== atEntry) throw bad();
  const tail = part(String(manifest.shardDigests.doc_log));
  const inputTail = part(String(manifest.shardDigests.doc_input));
  if (!Array.isArray(tail) || !Array.isArray(inputTail) || !same(tail.filter(isInput), inputTail)) throw bad();
  lastSeq = prev.toSeq;
  follow(tail);
  for (const e of tail) entries.push(e);
  for (const e of inputTail) inputs.push(e);
  if (!inputs.every((e, i) => e.seq === i + 1)) throw bad();
  return { entries, base, inputs };
}

/**
 * 核一份清单与它引用的每一片（按内容摘要寻址），并接回窗口日志与全部输入（parts.doc_log、parts.doc_input，base 是窗口起点）：清单文本与片文本都经 read 取（磁盘或导入包，同一套校验，卷二 :1016）；不完好返回 null。
 * @param {Pick<SaveEngine, 'digestCap'>} engine @param {() => string} readManifestText @param {(digest: string) => string} readShard
 */
export function verifyManifest(engine, readManifestText, readShard) {
  try {
    const manifest = JSON.parse(readManifestText());
    /** @param {string} digest */
    const part = (digest) => {
      const text = readShard(digest);
      if (engine.digestCap.sha256Hex(text, UTF8) !== digest) throw new KernelError('E-SAVE-SHARD-DIGEST');
      return JSON.parse(text);
    };
    /** @type {{doc_log?: SeqEntry[], doc_input?: SeqEntry[], doc_data?: object}} */
    const parts = {};
    for (const [name, digest] of Object.entries(manifest.shardDigests)) if (name !== 'doc_log' && name !== 'doc_input') parts[name] = part(/** @type {string} */ (digest));
    const snapshots = manifest.snapshotIndex.map((/** @type {SaveManifest['snapshotIndex'][number]} */ s) => ({ atEntry: s.atEntry, state: part(s.state) }));
    const { entries, base, inputs } = joinLog(engine, manifest, part, snapshots[snapshots.length - 1].atEntry);
    parts.doc_log = entries;
    parts.doc_input = inputs;
    return { manifest, parts, snapshots, base };
  } catch {
    reportError(new KernelError('E-SAVE-SHARD-DIGEST'));
    return null;
  }
}

/** 规则指纹比较（卷二十七 R27-4.3 :544）：两个指纹任一不等即 E-SAVE-RULES-MISMATCH。读档与导入共用。 @param {Pick<SaveEngine, 'engineRulesDigest' | 'dataPacksDigest'>} engine @param {Pick<SaveManifest, 'engineRulesDigest' | 'dataPacksDigest'>} manifest */
export function checkFingerprints(engine, manifest) {
  if (manifest.engineRulesDigest !== engine.engineRulesDigest || manifest.dataPacksDigest !== engine.dataPacksDigest) {
    throw new KernelError('E-SAVE-RULES-MISMATCH', {}, 'save fingerprints differ from the running rules and data');
  }
}

// 超限导出包 gzip（总纲 §1.3.3 阶段性简化，李白 2026-12-03 裁定选 A）。
// 原因：日志只追加且逐拍记过程事件，约三十天长局的明文导出包经 base64 后超过 rules.host.saveImportMaxBytes，自己导出的档导不回去。
// 只改传输形态：盘上分片、日志、saveDigest、复演都不变。装得下的包仍发明文，字节与从前相同。
// 前置依赖：整包仍须拼成单个字串，解压后不能超过 Node 的 MAX_STRING_LENGTH。线 8（12-06 盲审 Q2-1）起窗口外的段不落正文片，整包只含世界数据、快照、
// 窗口内日志与全部输入，不再随天数线性膨胀（不再有约 130 天的墙）；但窗口内日志加两份快照仍可能超过 saveImportMaxBytes，故 gzip 仍留。
// 退场里程碑：分片流式导出导入落地，或整包稳定小于 saveImportMaxBytes（实测证明）；任一落地即删本段与 packExport、unpackImport。

/**
 * 导出字节：明文包装进导入请求体（信封里的槽位取位数最多的 saveSlotCount）不超 saveImportMaxBytes 即原样发，否则发它的 gzip。
 * @param {SaveEngine} engine @param {string} text @returns {string | Buffer}
 */
function packExport(engine, text) {
  const { saveImportMaxBytes: max, saveSlotCount } = engine.host;
  const plain = Buffer.from(text, UTF8);
  // 先比原文长度：原文已超限就不必再编 base64（也免得编出超长字串）。
  const fits = plain.length <= max && utf8Length(JSON.stringify({ slot: saveSlotCount, bytes: '' })) + plain.toString('base64').length <= max;
  return fits ? text : gzipSync(plain);
}

/**
 * 导入字节 → 包文本。明文包是合法 UTF-8；gzip 流头两字节不是合法 UTF-8，故解不成文字的才按 gzip 解。
 * 解出超过 MAX_STRING_LENGTH 即 E-SAVE-IMPORT-SIZE；不是完好的 gzip 或解出的不是 UTF-8 返回 null（调用方按坏包论）。
 * @param {Uint8Array} bytes @returns {string | null}
 */
function unpackImport(bytes) {
  const plain = utf8ToText(bytes);
  if (plain !== null) return plain;
  let unpacked;
  try {
    unpacked = gunzipSync(bytes, { maxOutputLength: BUFFER_LIMITS.MAX_STRING_LENGTH });
  } catch (e) {
    if (Object(e).code === 'ERR_BUFFER_TOO_LARGE') throw new KernelError('E-SAVE-IMPORT-SIZE', {}, 'unpacked import exceeds the string length limit');
    return null;
  }
  return utf8ToText(unpacked);
}

/**
 * 导入 importSlot（卷二 :1016 存档四路第 5 点）：请求体原文先核长度（UTF-8 字节数超 rules.host.saveImportMaxBytes 即 E-SAVE-IMPORT-SIZE），
 * 再按 schema:wire-up-import-v1 收窄（narrow 由 requestCap 交入）、核槽位（E-SAVE-SLOT-INVALID）；bytes 经 base64 解码、按需解压（unpackImport）与 UTF-8 严格解码成导出包
 * （格式见 kernel/save.mjs#exportSlot），format 不符或解不开按片摘要不符论（E-SAVE-SHARD-DIGEST）；清单与各片走 readSlot 同一个 verifyManifest，
 * 再比规则指纹（checkFingerprints）。全部通过才经 commitSlot 写进目标槽位（清单的 slot 改为目标槽位），不改 state；返回写入的清单。
 * @param {SaveEngine} engine @param {(wire: object, name: string, raw: unknown) => {slot: unknown, bytes: string}} narrow @param {unknown} raw
 * @returns {SaveManifest}
 */
function importSlot(engine, narrow, raw) {
  if (typeof raw !== 'string' || utf8Length(raw) > engine.host.saveImportMaxBytes) throw new KernelError('E-SAVE-IMPORT-SIZE', {}, 'import body exceeds saveImportMaxBytes');
  const body = narrow(engine.docData.wire, 'wire-up-import-v1', raw);
  const n = checkSlot(engine, body.slot);
  const corrupt = () => new KernelError('E-SAVE-SHARD-DIGEST', {}, 'import bytes are not an intact save package');
  const bytes = base64ToBytes(body.bytes);
  const text = bytes === null ? null : unpackImport(bytes);
  if (text === null) throw corrupt();
  let pkg;
  try { pkg = JSON.parse(text); } catch { throw corrupt(); }
  if (pkg === null || typeof pkg !== 'object' || pkg.format !== engine.docData.wire.exportFormat || pkg.shards === null || typeof pkg.shards !== 'object') throw corrupt();
  /** @param {string} digest */
  const shard = (digest) => {
    if (!Object.hasOwn(pkg.shards, digest) || typeof pkg.shards[digest] !== 'string') throw corrupt();
    return pkg.shards[digest];
  };
  const got = verifyManifest(engine, () => canonical(pkg.manifest), shard);
  if (got === null) throw corrupt();
  checkFingerprints(engine, got.manifest);
  const manifest = { ...got.manifest, slot: n };
  commitSlot(engine, n, new Map(shardDigestsOf(manifest).map((d) => [d, shard(d)])), manifest);
  return manifest;
}

/**
 * save_import 路由的入口处理函数（卷二 :998 第 1 环、:1002 第 2d 环）：importSlot 成功回 ok 带 {slot, clockMinute}（卷二 :1014 存档清单只此两项），
 * 带登记码的失败回 rejected 加拒收代号；每条路径恰调一次 postReply。无登记码的错误原样上抛，由 router-caps 回 error。
 * @param {SaveEngine} engine @param {{narrow: (wire: object, name: string, raw: unknown) => {slot: unknown, bytes: string}}} requestCap @param {{postReply: Function}} replyCap
 * @param {unknown} raw @param {object} reply
 */
export function importEntry(engine, requestCap, replyCap, raw, reply) {
  const R = T.code_enum.reply_result;
  /** @type {Record<string, unknown>} */
  let result;
  try {
    const m = importSlot(engine, requestCap.narrow, raw);
    result = { result: R.ok, save: { slot: m.slot, clockMinute: m.clockMinute } };
  } catch (e) {
    const code = codeOf(e);
    if (code === null) throw e;
    result = { result: R.rejected, code };
  }
  replyCap.postReply(reply, result);
}

/**
 * 导出 exportSlot（卷二 :1015；格式按主会话裁定 Q5）：取槽位里完好的清单（当前一份坏了退上一份，同 readSlot 的回退）及它引用的各片原文，
 * 打成 canonical({format, manifest, shards:{摘要: 片文本}})，其 UTF-8 即存档字节（装不进导入请求体时发 gzip，见 packExport）。format 读 world/schema/wire-v1.json 的 exportFormat。
 * 只核片摘要、不比规则指纹（导出是原样收发，卷二十七 :563）。槽位越界 E-SAVE-SLOT-INVALID；两份清单都没有 E-SAVE-EMPTY；都不完好 E-SAVE-SHARD-DIGEST。
 * @param {any} engine @param {unknown} slot @returns {string | Buffer}
 */
function exportSlot(engine, slot) {
  const paths = slotPaths(engine, checkSlot(engine, slot));
  const files = [paths.current, paths.prev].filter((f) => existsSync(f));
  if (files.length === 0) throw new KernelError('E-SAVE-EMPTY', {}, 'slot has no manifest');
  /** @type {string | null} */
  let pkg = null;
  for (const file of files) {
    try {
      const manifest = JSON.parse(readFileSync(file, UTF8));
      /** @type {Record<string, string>} */
      const shards = {};
      for (const digest of shardDigestsOf(manifest)) {
        const text = readFileSync(paths.shard(digest), UTF8);
        if (engine.digestCap.sha256Hex(text, UTF8) !== digest) throw new KernelError('E-SAVE-SHARD-DIGEST');
        shards[digest] = text;
      }
      pkg = canonical({ format: engine.docData.wire.exportFormat, manifest, shards });
      break;
    } catch { /* 这一份不完好，试上一份 */ }
  }
  if (pkg === null) throw new KernelError('E-SAVE-SHARD-DIGEST', {}, 'no intact manifest in slot');
  return packExport(engine, pkg);
}

/**
 * mountSaveRoutes（卷二 :1033、:1015–:1016；kernelApi 只对 index.mjs 开放）：在 requestCap 上挂 save_export 与 save_import 两路。
 * save_export：收窄 schema:wire-up-save-v1 → exportSlot → 成功经 replyCap.send 发字节（wire_body=bytes，第 5s 环），失败经 postReply 交拒收代号（第 2c 环）。
 * save_import：入口在 kernel/load/save.mjs#importEntry（第 2d 环）。两路都只用本局 engine（指纹与槽位目录），不改 state。
 * world 只要有 engine 属性：装配层交一个读当前会话局的 getter，engine 在每次请求时读（读档换局后即新局），本函数不提前解构、不留旧引用；
 * 两路都带合同（读当前 engine 的 wire 与 saveImportMaxBytes），请求体读流限长、回应按 reply-result-v1 核。
 * @param {{on: Function, narrow: (wire: any, name: string, raw: unknown) => any}} requestCap @param {{send: Function, postReply: Function}} replyCap @param {{readonly engine: any}} world
 */
export function mountSaveRoutes(requestCap, replyCap, world) {
  const route = T.code_enum.wire_route;
  const contract = () => ({ wire: world.engine.docData.wire, maxBodyBytes: world.engine.host.saveImportMaxBytes });
  requestCap.on(route.save_export, (/** @type {unknown} */ raw, /** @type {object} */ reply) => {
    const { engine } = world;
    /** @type {string | Buffer} */
    let bytes;
    try {
      bytes = exportSlot(engine, requestCap.narrow(engine.docData.wire, 'wire-up-save-v1', raw).slot);
    } catch (e) {
      const code = codeOf(e);
      if (code === null) throw e;
      replyCap.postReply(reply, { result: T.code_enum.reply_result.rejected, code });
      return;
    }
    replyCap.send(reply, bytes, T.code_enum.wire_body.bytes);
  }, contract);
  requestCap.on(route.save_import, (/** @type {unknown} */ raw, /** @type {object} */ reply) => importEntry(world.engine, requestCap, replyCap, raw, reply), contract);
}
