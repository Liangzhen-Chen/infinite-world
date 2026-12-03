// 存档写侧与公共序列化（S1-1 卡 B2；卷二十七 R27-4.1–4.11 :542–:563、R27-7.3 :742；卷二 :1012、:1212）。
// 日志簿（logBook）即卷二十七的事件日志 `doc_log`：与 state 并列、只追加，不随事务回滚（卷二十七 :742 条目先单独提交）。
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

/** sealedEnds：各已封日志段的末尾位置（不含），递增、只追加。 @typedef {{entries: any[], snapshots: Array<{atEntry: number, state: any}>, sealedEnds: number[]}} LogBook */
/** 清单里的一个已封日志段：起止请求编号（含两端）与片摘要。 @typedef {{fromSeq: number, toSeq: number, digest: string}} LogSegment */
/** 校验与导入读到的清单字段。 @typedef {{slot: number, clockMinute: number, engineRulesDigest: string, dataPacksDigest: string, shardDigests: Record<string, string>, snapshotIndex: Array<{atEntry: number, state: string}>, logSegments: LogSegment[]}} SaveManifest */
/** 校验与导入用到的 engine 字段。 @typedef {{digestCap: {sha256Hex: (text: string, encoding: string) => string}, engineRulesDigest: string, dataPacksDigest: string, host: {saveImportMaxBytes: number, saveSlotCount: number}, docData: {wire: {exportFormat: string}}}} SaveEngine */

/** 接回日志时只看条目的请求编号。 @typedef {{seq: number}} SeqEntry */

/** 新建空日志簿（doc_log）。 @returns {LogBook} */
export function createLogBook() {
  return { entries: [], snapshots: [], sealedEnds: [] };
}

/** @param {any} v @returns {any} */
function freezeDeep(v) {
  if (v !== null && typeof v === 'object') { for (const k of Object.keys(v)) freezeDeep(v[k]); Object.freeze(v); }
  return v;
}

/** 只追加一条（深拷贝后冻结）；无删改接口（卷二十七 :551）。 @param {LogBook} book @param {Record<string, any>} entry @returns {void} */
export function appendEntry(book, entry) {
  book.entries.push(freezeDeep(clone(entry)));
}

/** 下一个请求编号 = 最后一条条目的编号 + 1（从日志派生，不另存计数器）；空簿从 1 起。 @param {LogBook} book @returns {number} */
export function nextRequestSeq(book) {
  const n = book.entries.length;
  return n === 0 ? 1 : book.entries[n - 1].seq + 1;
}

/**
 * 一笔请求处理完（刻边界）时调（卷二十七 :551 快照只在刻边界）：还没有快照、或距上个快照的条目数达 snapshotEveryEvents 即拍一个
 * {atEntry, state}；只留最近 keepSnapshots 个。拍下快照即把快照点之前还没封的条目封段（sealUpTo）。
 * @param {any} engine @param {any} state @param {LogBook} book @returns {void}
 */
export function tickEnd(engine, state, book) {
  const { snapshotEveryEvents, keepSnapshots } = engine.saveLayout;
  const shots = book.snapshots;
  const last = shots.length === 0 ? null : shots[shots.length - 1];
  if (last !== null && book.entries.length - last.atEntry < snapshotEveryEvents) return;
  shots.push({ atEntry: book.entries.length, state: clone(state) });
  while (shots.length > keepSnapshots) shots.shift();
  sealUpTo(engine, book, book.entries.length);
}

/**
 * 把 [上一段末尾, at) 封成若干段：每满 segmentEvents 条就在下一个请求边界切一刀（同一请求的条目不拆到两段），余下的到快照点 at 为一段。
 * 只记位置，已封的位置不再变；条目本身只追加且冻结，所以各段内容不变。
 * @param {{saveLayout: {segmentEvents: number}}} engine @param {LogBook} book @param {number} at 快照点（请求边界）
 */
function sealUpTo(engine, book, at) {
  const { segmentEvents } = engine.saveLayout;
  const { entries, sealedEnds } = book;
  let from = sealedEnds.at(-1) ?? 0;
  for (let i = from + 1; i <= at; i++) {
    if (i < at && (i - from < segmentEvents || entries[i].seq === entries[i - 1].seq)) continue;
    sealedEnds.push(i);
    from = i;
  }
}

/**
 * 组装逻辑文档五部分（卷二十七 :542；持有与账本尚无，留空对象）。分片表覆盖的核对在装配期（rules/load/mount.mjs）。
 * @param {any} engine @param {any} state @param {LogBook} book @returns {Record<string, any>}
 */
export function docOf(engine, state, book) {
  return { doc_data: engine.docData, doc_state: state, doc_holdings: {}, doc_ledger: {}, doc_log: book.entries };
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
 * 存档摘要（卷二十七 :542 只此一种）：对逻辑文档（doc_state 剔除排除表后）取 canonical 的 sha256。
 * known 是调用方同一时刻已算好的各部分规范文本（canonical 的 known）；不给就只复用世界数据副本那一份。
 * @param {any} engine @param {Record<string, any>} doc @param {ReadonlyMap<unknown, string>} [known] @returns {string}
 */
export function saveDigest(engine, doc, known = new Map([[doc.doc_data, staticText(doc.doc_data)]])) {
  const pats = engine.digestExclude.map((/** @type {string} */ p) => p.split(GRAMMAR_TOKENS.pathSep));
  return shaText(engine, canonical({ ...doc, doc_state: prune(doc.doc_state, pats) }, known));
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
  const doc = docOf(engine, world.state, world.logBook);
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
  // 日志落盘分两处：已封段各一片（logSegments），其后的活跃尾段在 shardDigests.doc_log。
  // 存档摘要仍对整份日志算，封不封段都一样；整份日志的规范文本由各片文本拼成，不再序列化一遍。
  const { entries, sealedEnds } = world.logBook;
  const sealed = sealedEnds.map((end, i) => entries.slice(sealedEnds[i - 1] ?? 0, end));
  const tail = entries.slice(sealedEnds.at(-1) ?? 0);
  const logSegments = sealed.map((seg) => ({ fromSeq: seg[0].seq, toSeq: seg[seg.length - 1].seq, digest: put(seg) }));
  /** @type {Record<string, string>} */
  const shardDigests = {};
  for (const [part, content] of Object.entries({ ...doc, doc_log: tail })) shardDigests[part] = put(content);
  known.set(entries, `[${[...sealed, tail].filter((p) => p.length > 0).map((p) => String(known.get(p)).slice(1, -1)).join(',')}]`);
  const manifest = {
    slot: n,
    clockMinute: readPath(world.state, engine.P.clock_minute()),
    engineRulesDigest: engine.engineRulesDigest,
    dataPacksDigest: engine.dataPacksDigest,
    snapshotIndex: world.logBook.snapshots.map((s) => ({ atEntry: s.atEntry, state: put(s.state) })),
    shardDigests,
    logSegments,
    saveDigest: saveDigest(engine, doc, known),
  };
  commitSlot(engine, n, texts, manifest);
  return manifest;
}

/** 清单引用的全部片摘要（各部分、各快照与各已封日志段）。 @param {any} manifest @returns {string[]} */
export function shardDigestsOf(manifest) {
  return [
    ...Object.values(manifest.shardDigests),
    ...manifest.snapshotIndex.map((/** @type {any} */ s) => s.state),
    ...manifest.logSegments.map((/** @type {LogSegment} */ s) => s.digest),
  ];
}

/**
 * 把各已封段与活跃尾段接回整份日志：各段须是非空数组、尾段须是数组，起止编号为整数且不倒挂；每段起止编号须与内容相符、首尾相接（从 1 起），尾段紧接最后一段，且封到的位置恰是最近快照点；不合即抛。
 * @param {LogSegment[]} logSegments @param {SeqEntry[][]} sealed 各段条目 @param {SeqEntry[] | undefined} tail @param {number} atEntry 最近快照点
 */
function joinLog(logSegments, sealed, tail, atEntry) {
  if (!Array.isArray(tail)) throw new KernelError('E-SAVE-SHARD-DIGEST');
  /** @type {SeqEntry[]} */
  const entries = [];
  /** @type {number[]} */
  const sealedEnds = [];
  let next = 1;
  for (const [i, { fromSeq, toSeq }] of logSegments.entries()) {
    const seg = sealed[i];
    if (!Array.isArray(seg) || seg.length === 0 || !Number.isInteger(toSeq) || toSeq < fromSeq) throw new KernelError('E-SAVE-SHARD-DIGEST');
    if (fromSeq !== next || seg[0].seq !== fromSeq || seg[seg.length - 1].seq !== toSeq) throw new KernelError('E-SAVE-SHARD-DIGEST');
    for (const e of seg) entries.push(e);
    sealedEnds.push(entries.length);
    next = toSeq + 1;
  }
  if (entries.length !== atEntry || (tail.length > 0 && tail[0].seq !== next)) throw new KernelError('E-SAVE-SHARD-DIGEST');
  for (const e of tail) entries.push(e);
  return { entries, sealedEnds };
}

/**
 * 核一份清单与它引用的每一片（按内容摘要寻址），并把日志各段接回整份（parts.doc_log 是完整日志，sealedEnds 是各段末尾位置）：清单文本与片文本都经 read 取（磁盘或导入包，同一套校验，卷二 :1016）；不完好返回 null。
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
    /** @type {{doc_log?: SeqEntry[], doc_data?: object}} */
    const parts = {};
    for (const [name, digest] of Object.entries(manifest.shardDigests)) parts[name] = part(/** @type {string} */ (digest));
    const snapshots = manifest.snapshotIndex.map((/** @type {SaveManifest['snapshotIndex'][number]} */ s) => ({ atEntry: s.atEntry, state: part(s.state) }));
    const sealed = manifest.logSegments.map((/** @type {LogSegment} */ s) => part(s.digest));
    const { entries, sealedEnds } = joinLog(manifest.logSegments, sealed, parts.doc_log, snapshots[snapshots.length - 1].atEntry);
    parts.doc_log = entries;
    return { manifest, parts, snapshots, sealedEnds };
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
// 前置依赖：整包仍须拼成单个字串，解压后不能超过 Node 的 MAX_STRING_LENGTH（按实测增速约 130 天撞上）。
// 退场里程碑：分片流式导出导入，或过程事件在源头治理使整包不再随天数线性膨胀；任一落地即删本段与 packExport、unpackImport。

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
