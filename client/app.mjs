// 摆放（S1-4 草案 §3.2；卷二十九 R29-7.1 前端只做三件事）：按 layout.json 的块与行把 view 回复摆成画面，把点选变成代号与候选 id 上行。
// 稳定线（PLAY1 李白 12-02 全甲）：动作带菜单条目的 actionId、所选候选 id（targets）与上次 view 的 stateSeq 上行（旧的 act 与候选编号照带，服务端核两者一致）；
// 画面过期即被拒（E-ACT-STALE），重画后亮「画面可能已过期」。
// 每次动作之后重发 view 整页重画。操作回执只留在本页显示，见闻随当前视图投影。
// 本文件不碰宿主全局（window、document、fetch 只在 bootstrap.mjs，卷二:1035）；字面量只有 wire 结构键与枚举值、layout 的 kind、DOM 标签名与类名。
// 显示名一律经 labels.mjs#labelOf；DOM 元素挂 data-code（代号）与 data-value（数值、候选编号）。

import { loadLabels } from './labels.mjs';

/** @typedef {{wireBody: string | null, bytes: Uint8Array, saveSlotCount?: number}} RawReply */
/** @typedef {{post: (route: string, body: unknown) => Promise<RawReply>, getJson: (path: string) => Promise<any>, decode: (bytes: Uint8Array) => string}} Net */
/** @typedef {{root: () => any, el: (tag: string) => any, setTitle: (text: string) => void, viewport?: Window, trace?: ReturnType<typeof import('./playtest-trace.mjs').installTrace>}} Dom */
/** @typedef {{download: (name: string, bytes: Uint8Array) => void, pick: () => Promise<string | null>}} Files */
/** @typedef {{net: Net, dom: Dom, files: Files, modules?: Array<{key:string, open:Function, render?:Function}>}} Caps */

const WIRE_BODY_BYTES = 'bytes';
const UNTRANSLATED = 'untranslated';
const HINT = 'hint';
const RESULT_OK = 'ok';
const STALE = 'E-ACT-STALE';
const ENUM_SEP = '.';

/** 按点分路径取值；途中缺即 undefined。 @param {any} obj @param {string} path */
function at(obj, path) {
  return path.split(ENUM_SEP).reduce((v, k) => (v !== null && v !== undefined && typeof v === 'object' ? v[k] : undefined), obj);
}

/** 一块菜单里各卡片此刻的填写：动作 → 槽位 → {value, code, typed}（下拉框另记所选候选的代号；数值框另记是不是玩家亲手填的）。 @param {any} body @returns {Map<string, Map<string, {value: string, code?: string, typed?: boolean}>>} */
function draftsOf(body) {
  const out = new Map();
  for (const card of body.querySelectorAll('form')) {
    const fields = new Map();
    for (const f of card.querySelectorAll('select, input')) fields.set(f.dataset.code, { value: f.value, code: f.selectedOptions?.[0]?.dataset.code, typed: f.dataset.typed !== undefined });
    out.set(card.dataset.code, fields);
  }
  return out;
}

/** 按候选代号找回上次所选：原位置还是同一代号就选原位置，否则该代号只出现一次才选它；都不是就保持第一项。 @param {any} select @param {{value: string, code?: string} | undefined} draft */
function restoreChoice(select, draft) {
  if (draft === undefined) return;
  const same = [...select.options].filter((o) => o.dataset.code === draft.code);
  const hit = same.find((o) => o.value === draft.value) ?? (same.length === 1 ? same[0] : undefined);
  if (hit !== undefined) select.value = hit.value;
}

/** @param {Caps} caps */
export async function mount(caps) {
  const { net, dom, files } = caps;
  const layout = await net.getJson('layout.json');
  const labels = await loadLabels(net, layout.i18n);
  const logBlock = layout.blocks.find((/** @type {any} */ b) => b.kind === 'log');
  /** @type {number | undefined} 上次 view 回复的世界状态序号；动作上行带它，服务端据此拒过期画面上的点选 */
  let stateSeq;
  /** @type {ReturnType<typeof import('./desktop.mjs').desktop> | undefined} */
  let stage;
  let displayView;
  /** @type {typeof import('./chronicle.mjs')} */
  let chronicle;
  /** @type {typeof import('./desktop.mjs').desktop} */
  let desktop;
  const loadDisplay = async () => {
    [chronicle, { desktop }] = await Promise.all([import('./chronicle.mjs'), import('./desktop.mjs')]);
  };

  /** 一个元素：标签名、类名、代号与数值属性。 @param {string} tag @param {{cls?: string, code?: string, value?: string | number}} [o] */
  const el = (tag, o = {}) => {
    const e = dom.el(tag);
    if (o.cls !== undefined) e.className = o.cls;
    if (o.code !== undefined) e.dataset.code = o.code;
    if (o.value !== undefined) e.dataset.value = String(o.value);
    return e;
  };
  /** 显示名节点：查不到即显示代号并挂未译类（卷二十九 R29-1.6）；给了 form 先取该形态（如错误码的 hint，R29-1.7）。 @param {string} tag @param {string} code @param {string} [form] */
  const named = (tag, code, form) => {
    const shown = labels.labelOf(code, form);
    const e = el(tag, { code, cls: shown.translated ? undefined : UNTRANSLATED });
    e.textContent = shown.text;
    return e;
  };
  /** 数值节点。 @param {string} tag @param {number} n */
  const num = (tag, n) => {
    const e = el(tag, { value: n });
    e.textContent = String(n);
    return e;
  };
  /** 数值的显示文字：整数四舍五入、百分比、时刻（两位补零）；data-value 总是原数。 @type {Record<string, (n: number, row: any) => string>} */
  const format = {
    int: (n) => String(Math.round(n)),
    percent: (n) => [String(Math.round(n * 100)), '%'].join(''),
    clock: n => chronicle.formatGameClock(n),
    day: n => chronicle.formatGameDay(n),
    duration: n => chronicle.formatGameDuration(n),
  };
  // 语言包读到了没有：读到了就不把没有显示名的代号露给玩家；读不到时全部显示代号，照样能玩（卷二十九 总则 2）。
  const packed = labels.labelOf(layout.title).translated;
  /** @param {string} code */
  const nameable = (code) => !packed || labels.labelOf(code).translated;
  /** 封闭枚举值的显示名键（卷二十九:244「枚举名.值」；枚举名取 layout.enumKeys）。 @param {string} which @param {string} value */
  const enumCode = (which, value) => [layout.enumKeys[which], value].join(ENUM_SEP);

  // 外壳：页头（图标与提示）+ 三栏，每块一个容器，id 与 data-code 都是块代号。
  const root = dom.root();
  // 正式桌面先装好语言包与视图。首个菜单响应到达后即可同步绘制和接收操作。
  if (root.dataset.desktop !== undefined) await loadDisplay();
  root.replaceChildren();
  dom.setTitle(labels.labelOf(layout.title).text);
  const head = el('header');
  const logo = el('img', { cls: 'logo' });
  logo.src = layout.logo;
  logo.alt = '';
  const notice = el('span', { cls: 'notice' });
  head.append(logo, named('h1', layout.title), notice);
  root.append(head);
  dom.trace?.mount(head);
  const main = el('main');
  root.append(main);
  /** @type {Record<string, any>} */
  const bodies = {};
  const blockOf = Object.fromEntries(layout.blocks.map((/** @type {any} */ b) => [b.block, b]));
  for (const col of layout.columns) {
    const c = el('div', { cls: 'col' });
    for (const code of col) {
      const section = el('section', { cls: 'block', code });
      section.id = code;
      const body = el('div', { cls: 'body' });
      section.append(named('h2', code), body);
      c.append(section);
      bodies[code] = body;
    }
    main.append(c);
  }
  /** @type {Map<string, {kind: string, perUnit: number, per: number}>} 本次 view 回复给的物理资源计量（resource → 种类与账本一件合几个基本单位；每次重画前换成这一次的） */
  let measures = new Map();
  /** @type {Set<string>} 正在自动续跑的动作（actionId）；点「停止」即移出，续跑循环见到就收手 */
  const looping = new Set();
  /** @type {Map<string, () => Record<string, unknown>>} actionId → 照当前画面上那张卡的选择与数拼上行载荷；每次画菜单整表换新，续跑的下一段从这里取，不读已经换掉的旧卡 */
  const intents = new Map();
  /**
   * 一个资源的数量按其计量显示（layout.measures 给各计量种类的单位词键名，换算倍率 perUnit、per 由服务端随计量下发）：数量 × perUnit 换成基本单位总量（散料 g、液体 mL、成件的就是件数）、够一个大单位就换大单位（两位小数）；
   * 没有计量（不是物品的份额、权益）或 layout 没有该种类的写法时原样显示数。 @param {string} resource @param {string | number} v
   * @returns {{text: string, unit: string | null}}
   */
  const amountOf = (resource, v) => {
    const m = measures.get(resource);
    const spec = m === undefined ? undefined : layout.measures?.[m.kind];
    if (m === undefined || spec === undefined || !isCount(v)) return { text: String(v), unit: null };
    const total = Number(v) * m.perUnit;
    if (spec.large !== undefined && total >= m.per) return { text: String(Math.round((total / m.per) * 100) / 100), unit: spec.large };
    return { text: String(Math.round(total * 100) / 100), unit: spec.small };
  };
  /** 数量节点：data-value 是原数（测试与脚本读它），文字按计量显示，单位词经语言包。 @param {string} resource @param {string | number} v */
  const amountNode = (resource, v) => {
    const out = el('span');
    const n = num('span', /** @type {any} */ (v));
    const shown = amountOf(resource, v);
    n.textContent = shown.text;
    out.append(n);
    if (shown.unit !== null) out.append(' ', named('span', shown.unit));
    return out;
  };

  // 最近一次操作的反馈（成败、原因、用时），样式上固定在窗口底部。
  const recovery = el('dialog', { cls: 'recovery' });
  recovery.hidden = true;
  recovery.setAttribute('role', 'alert');
  recovery.addEventListener('cancel', (event) => event.preventDefault());
  root.append(recovery);
  /** @type {(code:string)=>void} */
  let showRecovery;
  const feedback = el('div', { cls: 'feedback' });
  feedback.setAttribute('role', 'status');
  root.append(feedback);

  /** 页头提示（R29-7.8 四条之一，或清空）。 @param {string | null} key */
  const setNotice = (key) => {
    if(!stage)notice.replaceChildren(...(key === null ? [] : [named('span', layout.notices[key])]));
    root.dataset.state = key ?? '';
    stage?.notify(key,notice.textContent);
  };

  /** 发一条上行并解出回复；连不上返回 null 并亮「连不上」。 @param {string} route @param {unknown} body */
  // 从发请求到整页重画期间锁住重复操作。只有在途停步可等到本次刷新后再核对目标。
  /** @type {Promise<void> | undefined} */
  let inFlight;
  const syncStorage = () => {
    for(const control of root.querySelectorAll('[data-storage], .recovery button, .recovery select'))control.disabled=!!inFlight;
    stage?.syncStorage();
  };
  /** @type {(() => void) | undefined} */
  let pendingStop;
  /** @type {string | undefined} */
  let travellingTo;
  /** @template T @param {() => Promise<T>} work @returns {Promise<T | null>} */
  const exclusive = async (work) => {
    if (inFlight) return null;
    /** @type {() => void} */
    let release;
    inFlight = new Promise(resolve=>{release=resolve;});
    syncStorage();
    setNotice('waiting');
    try {
      return await work();
    } finally {
      inFlight = undefined;
      syncStorage();
      if(root.dataset.state==='waiting')setNotice(null);
      release();
      const stop = pendingStop;
      pendingStop = undefined;
      stop?.();
    }
  };
  const send = async (route, body) => {
    setNotice('waiting');
    try {
      const raw = await net.post(layout.routes[route], body);
      if(!inFlight)setNotice(null);
      return raw;
    } catch {
      setNotice('offline');
      return null;
    }
  };
  /** 信封回复（JSON 文本）→ 对象。 @param {RawReply} raw */
  const json = (raw) => JSON.parse(net.decode(raw.bytes));


  /** 数，或账本数量的十进制整数串（线上账本数量一律是串）。 @param {unknown} v */
  const isCount = (v) => typeof v === 'number' || (typeof v === 'string' && /^-?\d+$/.test(v));

  /** 两个数（isCount）前一个是不是比后一个少：整数按精确的大整数比（账本数量串可以很长），带小数的按数比。 @param {number | string} a @param {number | string} b */
  const fewer = (a, b) => (Number.isInteger(Number(a)) && Number.isInteger(Number(b)) ? BigInt(a) < BigInt(b) : Number(a) < Number(b));

  /**
   * 事实（facts；被拒时是拒收事实，做成时是结算事实）的显示节点：代号值显示其名（如为什么不行），数值配 layout.facts 里该键的显示名；没有显示名的键不露给玩家。
   * 记录栏里的回复、要约栏的不可成交原因、「此刻做不了」清单同用这一处；quiet 是这回不说的键（见 outcome）。 @param {unknown} facts @param {ReadonlySet<string>} [quiet] @returns {any[]}
   */
  const factNodes = (facts, quiet = new Set()) => {
    const out = [];
    for (const [k, v] of Object.entries(facts ?? {})) {
      if (quiet.has(k)) continue;
      if (typeof v === 'string' && nameable(v)) out.push(named('span', v));
      else if (isCount(v) && Object.hasOwn(layout.facts, k)) {
        const f = el('span');
        const net = Object.entries(layout.netFacts).find(([loss, labels]) => Object.hasOwn(labels, k)
          && isCount(Object(facts)[loss]) && fewer(0, Object(facts)[loss]));
        const value = num('span', k==='slot'?Number(v)+1:v);
        if (layout.durationFacts.includes(k) && chronicle) value.textContent = chronicle.formatGameDuration(Number(v));
        f.append(named('span', net?.[1][k] ?? layout.facts[k]), ' ', value);
        out.push(f);
      }
    }
    return out;
  };
  /**
   * 一条写者拒收（服务端给的 {code, facts}）的显示节点：事实里带原因代号的显示原因与数；没有原因的显示拒收码的名。
   * @param {{code?: unknown, facts?: Record<string, unknown>, refusalText?: string}} refusal
   * @param {any} [targets] @param {ReadonlySet<string>} [quiet] @returns {any[]}
   */
  const refusalNodes = (refusal, targets = {}, quiet = new Set()) => {
    const text = refusal.refusalText ?? chronicle?.formatRefusal(labels, refusal, displayView, targets);
    if (text) {
      const code = refusal.facts?.reason ?? refusal.code;
      const line = el('span', typeof code === 'string' ? {code} : {});
      line.textContent = text;
      return [line, ...factNodes(refusal.facts, new Set([...quiet, 'reason', 'busySubject', 'busyActivity',
        'busyUntilDay', 'busyUntilMinuteOfDay', 'busyMine', 'busyCanStop']))];
    }
    const shown = factNodes(refusal.facts, quiet);
    return shown.length === 0 && typeof refusal.code === 'string' && nameable(refusal.code) ? [named('span', refusal.code)] : shown;
  };

  /** 一条回复的显示节点：操作、结果、原因（错误码的 hint）、用时与单位、存档槽。 @param {Record<string, any>} r */
  const outcome = (r) => {
    const out = [named('span', String(r.op))];
    if (!r.save?.previous && typeof r.result === 'string') out.push(named('span', enumCode('result', r.result)));
    if (typeof r.code === 'string' && nameable(r.code) && !r.storageReason) out.push(named('span', r.code, HINT));
    // 时间走了就先说用时（做成了的，和做到一半没做成的都说：没做成不等于什么都没发生，李白 12-13 R2），再说结算的事实（实际比原本要的少时：实际几件、原本要几件）。
    if (r.advancedMinutes > 0) {
      const took = num('span', r.advancedMinutes);
      if (chronicle) took.textContent = chronicle.formatGameDuration(r.advancedMinutes);
      else took.append(' ', named('span', layout.timeUnit));
      out.push(took);
    }
    // 拿来对比的事实（layout.shortfall：原本要的那个键 → 与它比的键，李白 12-13 裁定）：只有实际比原本要的少才说；一样多就是照常做完，这两个数都不显示。
    const facts = r.facts ?? {};
    const quiet = new Set();
    for (const [base, measured] of Object.entries(layout.shortfall)) {
      const got = measured.find((/** @type {string} */ k) => isCount(facts[k]));
      if (got !== undefined && isCount(facts[base]) && !fewer(facts[got], facts[base])) [base, got].forEach((k) => quiet.add(k));
    }
    // 只在大于 0 时才说的事实（layout.positiveOnly，如做坏的批数）：是 0 就是没有这回事，不显示。
    for (const k of layout.positiveOnly) if (isCount(facts[k]) && !fewer(0, facts[k])) quiet.add(k);
    if (r.result === 'rejected') out.push(...refusalNodes(r, {}, quiet));
    else out.push(...factNodes(facts, quiet));
    if (r.stoppedByWatch && r.watchSeat) {
      const peer = named('span', layout.notices.peer);
      peer.textContent = peer.textContent.replace('{0}', () => labels.labelOf(r.watchSeat).text);
      out.unshift(peer);
    }
    if (r.save?.previous) {
      const warning = named('strong', layout.notices.previous);
      const restored = num('span', r.save.clockMinute);
      restored.textContent = chronicle.rollbackText(r.save);
      warning.append(restored);
      out.unshift(warning);
    }
    if (r.save) {
      const slot = el('span');
      slot.append(named('span', layout.saveSlot), ' ', num('span', r.save.slot+1));
      out.push(slot);
    }
    return out;
  };

  /** 显示当前回执和本页操作记录。 @param {string} op 发起的动作或操作代号 @param {any} reply */
  const record = (op, reply, targets = {}) => {
    if (reply.result === 'rejected' && chronicle) reply.refusalText = chronicle.formatRefusal(labels, reply, displayView, targets);
    if (layout.recovery.codes.includes(reply.code) && reply.stateSeq === undefined) showRecovery(reply.code);
    stage?.detach();
    feedback.dataset.result = reply.save?.previous ? 'previous' : String(reply.result);
    feedback.replaceChildren(...outcome({ op, ...reply }));
    if (stage) stage.receipt(op,reply);
    else if (logBlock) {
      const panel = bodies[logBlock.block];
      const list = panel.firstElementChild ?? el('ul');
      const li = el('li', { code: op });
      li.textContent = chronicle ? chronicle.formatReceipt(labels, op, reply) : labels.labelOf(op).text;
      list.prepend(li);
      if (!panel.firstElementChild) panel.append(list);
      while (list.childElementCount > logBlock.keep) list.lastChild.remove();
    }
    return layout.recovery.codes.includes(reply.code) && reply.stateSeq === undefined;
  };

  /** 数的一格：列带 token 时在数前画它的显示名（如「剩余分钟 2」），不带的只画数。 @param {any} col @param {any} n 数值节点 */
  const titled = (col, n) => {
    if (typeof col.token !== 'string') return n;
    const out = el('span');
    out.append(named('span', col.token), ' ', n);
    return out;
  };
  /**
   * 表格一格（layout 表格列）：按列的 paths 取第一个有值的，int 与 format 里的种类画数（列带 token 即先画它的显示名），code 画显示名，flag 为真时画列的 token 名；取不到或种类对不上为 null。
   * row 种类的格指向同一张表里的另一行（值是那一行的 key，如这句还价是冲哪张摆着的单来的）：画列的显示名，后跟那一行里 col.cols 所指几格；那一行不在表里即不画。
   * @param {any} col @param {any} r @param {any} [t] 所在的表（row 种类的格要查同表的别的行） @param {any[]} [rows] 这张表此刻的各行 @returns {any}
   */
  const cellOf = (col, r, t, rows) => {
    const v = col.paths.map((/** @type {string} */ p) => at(r, p)).find((/** @type {unknown} */ x) => x !== null && x !== undefined);
    if (col.kind === 'int' && isCount(v)) return titled(col, num('span', v));
    if (Object.hasOwn(format, col.kind) && typeof v === 'number') {
      const n = num('span', v);
      n.textContent = format[col.kind](v, col);
      return titled(col, n);
    }
    // 物理资源的数量（col.by 指同一行里资源代号的路径）：按计量显示。
    if (col.kind === 'amount' && isCount(v)) return amountNode(String(at(r, col.by)), v);
    if (col.kind === 'code' && typeof v === 'string') return named('span', v);
    if (col.kind === 'flag' && v === true) return named('span', col.token);
    if (col.kind === 'tradeLoad' && v && chronicle) {
      const warning = chronicle.formatTradeLoad(v);
      if (!warning) return null;
      const out = el('span', { cls: 'refusal' });
      out.textContent = warning;
      return out;
    }
    // 写者的拒收（{code, facts}，如这张单此刻为什么成不了）：列的显示名后跟原因与数。
    // 列的显示名可随同一行的一项换（col.tokenWhen：那一项为真时用它的 token，如自己挂的单交不出时说「你这张单」，别人的说「摊主」）。
    if (col.kind === 'refusal' && v !== null && typeof v === 'object') {
      const out = el('span', { cls: 'refusal' });
      out.append(named('span', col.tokenWhen !== undefined && at(r, col.tokenWhen.path) === true ? col.tokenWhen.token : col.token));
      for (const n of refusalNodes(v, { offer: r.id })) out.append(' ', n);
      return out;
    }
    if (col.kind === 'row' && typeof v === 'string' && t !== undefined && Array.isArray(rows)) {
      const other = rows.find((/** @type {any} */ x) => String(at(x, t.key[0])) === v);
      if (other === undefined) return null;
      const out = el('span', { cls: 'ref', code: v });
      out.append(named('span', col.token));
      for (const i of col.cols) {
        const c = cellOf(t.cols[i], other);
        if (c !== null) out.append(' ', c);
      }
      return out;
    }
    return null;
  };
  /**
   * 候选的描述行（layout 菜单块 describe：指某表格块里的一张表）：候选 id 在那张表里有行（按表的 key 对上）即用那一行各格的文字作选项文字，
   * 让没有显示名的记录候选（如要约）不以代号露出。没有 describe 或对不上的候选照旧查显示名。 @param {any} block @param {any} view @returns {Map<string, string>}
   */
  const describedOf = (block, view) => {
    /** @type {Map<string, string>} */
    const out = new Map();
    for (const row of view.obligations ?? []) {
      out.set(row.id, chronicle.formatAgreement(row, {...labels, amountOf}, view));
    }
    for (const d of block.describe ?? []) {
      const t = blockOf[d.block].tables.find((/** @type {any} */ x) => x.token === d.table);
      const rows = at(view, t.path);
      for (const r of Array.isArray(rows) ? rows : []) {
        const text = t.cols.map((/** @type {any} */ col) => cellOf(col, r, t, Array.isArray(rows) ? rows : [])?.textContent).filter((/** @type {unknown} */ x) => typeof x === 'string').join(' ');
        out.set(String(at(r, t.key[0])), text);
      }
    }
    return out;
  };

  /** 给续跑中的卡片挂「停止」（已有则不重挂）：点了移出续跑集合，续跑循环见到就收手。 @param {any} card @param {string} actionId */
  const addStop = (card, actionId) => {
    if (card.querySelector(`button[data-code="${layout.stop}"]`) !== null) return;
    const stop = named('button', layout.stop);
    stop.type = 'button';
    stop.addEventListener('click', () => { looping.delete(actionId); stop.remove(); });
    card.append(stop);
  };

  // ---- 各种块的画法（kind 来自 layout.json） ----
  /** @type {Record<string, (block: any, view: any) => void>} */
  const draw = {
    fields(block, view) {
      const list = el('dl');
      for (const row of block.rows) {
        const v = at(view, row.path);
        const dd = el('dd', { code: row.token });
        dd.dataset.path = row.path;
        if (Object.hasOwn(format, row.kind) && typeof v === 'number') {
          const n = num('span', v);
          n.textContent = format[row.kind](v, row);
          if (row.unit !== undefined) n.append(' ', named('span', row.unit));
          dd.append(n);
        } else if (row.kind === 'code' && typeof v === 'string') dd.append(named('span', v));
        else if (row.kind === 'codeList' && Array.isArray(v)) dd.append(...v.map((c) => named('span', c)));
        // 没有读数的行不画；为什么没有，看「尚不知道」那一行。
        if (dd.childElementCount > 0) list.append(named('dt', row.token), dd);
      }
      bodies[block.block].replaceChildren(list);
    },
    chain(block, view) {
      const ol = el('ol');
      const ids = at(view, block.path);
      for (const id of Array.isArray(ids) ? ids : []) {
        const li = named('li', id);
        ol.append(li);
      }
      bodies[block.block].replaceChildren(ol);
    },
    table(block, view) {
      const out = [];
      for (const t of block.tables) {
        const rows = at(view, t.path);
        if (!Array.isArray(rows) || rows.length === 0) continue;
        const ul = el('ul', { code: t.token });
        /** @type {Map<string, any>} 没有显示名的对象：种类 → 计数节点 */
        const unnamed = new Map();
        for (const r of rows) {
          const key = String(at(r, t.key[0]));
          const li = el('li', { code: key });
          if (t.countUnnamed) {
            // 下行没给模板（template 为 null）的生成物查不到名字：不露 id、不编名字，按种类只报几个；指自己的一行只写种类。
            const target = t.cols.at(-1).paths.map((/** @type {string} */ p) => at(r, p)).find((/** @type {unknown} */ x) => typeof x === 'string');
            if (target !== undefined && !nameable(target)) {
              const count = unnamed.get(key);
              if (count !== undefined) {
                count.dataset.value = String(Number(count.dataset.value) + 1);
                count.textContent = count.dataset.value;
                continue;
              }
              li.append(named('span', key));
              if (target !== at(view, t.selfPath)) {
                unnamed.set(key, num('span', 1));
                li.append(unnamed.get(key));
              }
              ul.append(li);
              continue;
            }
          }
          for (const col of t.cols) {
            const c = cellOf(col, r, t, rows);
            if (c !== null) li.append(c);
          }
          ul.append(li);
        }
        out.push(named('h3', t.token), ul);
      }
      bodies[block.block].replaceChildren(...out);
    },
    menu(block, view) {
      // 整页重画前读下各卡片正选着的候选与填着的数，重画后填回，连续做同一件事不必重填（只读 DOM，不另存）。
      const drafts = draftsOf(bodies[block.block]);
      const editors = [];
      const rows = at(view, block.path);
      const described = describedOf(block, view);
      intents.clear();
      for (const a of Array.isArray(rows) ? rows : []) {
        const card = el('form', { cls: 'card', code: a.act });
        card.dataset.action = a.actionId;
        card.append(named('h3', a.act));
        if (a.optional?.goods) for (const row of view.obligations ?? []) {
          const detail = el('p');
          detail.textContent = described.get(row.id) ?? '';
          card.append(detail);
        }
        /** @type {Array<() => [string, string]>} 槽 → 所选候选的 id（服务端核编号所指正是它，菜单变了不会点错） */
        const slotReads = [];
        /** @type {Array<() => [string, number]>} 槽 → 所选编号（同样的东西有几份时 id 不唯一，靠编号区分） */
        const indexReads = [];
        /** @type {Map<string, any>} */
        const selects = new Map();
        /** @type {Array<() => void>} 所选候选变了要跟着变的东西（默认量、数量的单位提示） */
        const picked = [];
        /** @type {Array<{by: string, child: string, apply: () => void}>} 级联：父槽 by 变了先收窄子槽 child */
        const cascades = [];
        /** 父槽的所选变了：依赖它的子槽收窄到合格候选；子槽的所选可能跟着换了，再往下收窄它的子槽（取用点 → 对象 → 方法）。 @param {string} slot */
        const narrow = (slot) => {
          for (const c of cascades) if (c.by === slot) { c.apply(); narrow(c.child); }
        };
        /** 某槽的所选变了：先一路收窄依赖它的各层子槽，再让跟着所选走的东西读最后的结果。 @param {string} slot */
        const chose = (slot) => {
          narrow(slot);
          for (const f of picked) f();
        };
        for (const [slot, cands] of Object.entries(a.slots)) {
          const label = el('label', { code: slot });
          const select = el('select', { code: slot });
          selects.set(slot, select);
          select.addEventListener('change', () => chose(slot));
          cands.forEach((/** @type {string} */ id, /** @type {number} */ i) => {
            const own = view.self?.subject === id;
            const related = view.self?.holdings?.some((/** @type {any} */ edge) => edge.subject === id);
            const recipient = own ? 'uitok_keep_mine' : related ? 'uitok_share_home' : 'uitok_authorized';
            const text = slot === 'to' ? labels.labelOf(recipient).text + (own ? '' : nameable(id) ? ' · ' + labels.labelOf(id).text : cands.length > 2 ? ' ' + i : '') : described.get(id);
            const opt = text === undefined ? named('option', id) : el('option', { code: id });
            if (text !== undefined) opt.textContent = text;
            // 同名的几批货、几件器物：加注件数与耐久，下拉里才分得清（服务端 notes 与候选逐项对应）。
            const note = a.notes?.[slot]?.[i];
            // 配方：做一批的预计分钟与把握档（服务端只给档代号，不给百分比）。
            if (note?.sure !== undefined) opt.textContent = `${opt.textContent} · ${chronicle.formatGameDuration(note.minutes)} · ${labels.labelOf(note.sure).text}`;
            else if (note !== undefined && note !== null && (note.durability != null || cands.filter((/** @type {string} */ c) => c === id).length > 1)) opt.textContent = `${opt.textContent} ×${note.qty}${note.durability === null ? '' : ` ${Math.round(note.durability * 100)}%`}`;
            opt.value = String(i);
            opt.dataset.value = String(i);
            select.append(opt);
          });
          // 候选很多（如想要的货全部物理资源）：旁注里有 pin 的（手边有的、此地有人挂的）按 layout.pins 的次序归到各自的分组置前，下拉前加搜索框按显示名筛；
          // 只是整理与收窄显示，服务端候选与核对不变，不限制想要什么。
          const pinned = a.notes?.[slot]?.map((/** @type {any} */ n) => n.pin ?? null);
          if (pinned?.some((/** @type {unknown} */ p) => p !== null)) {
            const options = Array.from(select.options);
            const grouped = Object.entries(layout.pins ?? {}).flatMap(([kind, token]) => {
              const mine = options.filter((o, i) => pinned[i] === kind);
              if (mine.length === 0) return [];
              const grp = el('optgroup', { code: String(token) });
              grp.label = labels.labelOf(String(token)).text;
              grp.append(...mine);
              return [grp];
            });
            select.prepend(...grouped);
          }
          if (a.optional?.[slot]) {
            const empty = named('option', 'uitok_no_' + slot);
            empty.value = '';
            select.prepend(empty);
            select.value = '';
          }
          restoreChoice(select, drafts.get(a.act)?.get(slot));
          label.append(named('span', slot === 'goods' && a.optional?.goods ? 'uitok_post_goods' : slot));
          if (cands.length >= (layout.searchFrom ?? Infinity)) {
            const search = el('input', { code: layout.searchToken });
            search.type = 'search';
            search.addEventListener('input', () => {
              const q = search.value.trim().toLowerCase();
              for (const opt of Array.from(select.options)) opt.hidden = opt.disabled || (q !== '' && !String(opt.textContent).toLowerCase().includes(q));
              if (select.selectedOptions[0]?.hidden) select.value = String(Array.from(select.options).find((o) => !o.hidden)?.value ?? select.value);
              chose(slot);
            });
            label.append(search);
          }
          label.append(select);
          card.append(label);
          slotReads.push(() => [slot, String(select.selectedOptions[0]?.dataset.code)]);
          indexReads.push(() => [slot, Number(select.value)]);
        }
        // 级联（服务端 cascade：子槽的候选依赖父槽所选）：父槽一变，子槽只留合格的候选；服务端 resolve 仍完整核对。
        for (const [child, { by, allow }] of Object.entries(a.cascade ?? {})) {
          const parent = selects.get(by);
          const target = selects.get(child);
          if (parent === undefined || target === undefined) continue;
          const apply = () => {
            const ok = new Set(allow[Number(parent.value)] ?? []);
            for (const opt of Array.from(target.options)) { const off = opt.value !== '' && parent.value !== '' && !ok.has(Number(opt.value)); opt.hidden = off; opt.disabled = off; }
            // 原来选着的不合格了（或原来就没得选）：换成第一个合格的；一个合格的也没有就空着。
            if (target.selectedOptions[0]?.disabled !== false) target.selectedIndex = Array.from(target.options).findIndex((o) => !o.disabled);
          };
          cascades.push({ by, child, apply });
        }
        if (!view.self && view.opening?.act === a.act) {
          const preview = el('p', { cls: 'opening-kit' });
          card.append(preview);
          const kit = () => {
            const selected = (/** @type {string} */ key) => selects.get(key)?.selectedOptions[0]?.dataset.code;
            const option = view.opening.choices.find((/** @type {any} */ row) => row.species === selected('species') && row.origin === selected('origin'));
            preview.replaceChildren();
            if (!option) return;
            preview.append(named('span','atlas_opening_kit'));
            for (const [i,good] of option.goods.entries()) {
              preview.append(i ? '、' : ' ',named('span',good.resource),' ',amountNode(good.resource,good.qty));
            }
          };
          picked.push(kit);
          kit();
        }
        // 各层级联都登记好了再从每个父槽往下收窄一遍：次序无关，链上的孙槽最后停在与父槽、祖槽都对得上的候选上。
        for (const c of cascades) narrow(c.by);
        /** @type {Array<() => [string, number]>} */
        const numReads = [];
        for (const [name, spec] of Object.entries(a.numbers)) {
          const label = el('label', { code: name });
          const input = el('input', { code: name });
          input.type = 'number';
          input.min = String(spec.min);
          input.max = String(spec.max);
          input.step = String(1);
          const draft = drafts.get(a.act)?.get(name);
          // 没填过的数预填服务端给的缺省量（spec.default，如挂单的缺省时长），没有即槽的下限；与服务端准入试解析取的是同一个数。
          const preset = spec.default ?? spec.min;
          const before = Number(draft?.value ?? preset);
          const fits = before >= spec.min && before <= spec.max;
          input.value = String(fits ? before : preset);
          label.append(named('span', name), input, named('span', spec.unit));
          // 这个数是所选资源的件数（spec.of）：旁边按该资源的计量显示总量（g / kg / 件）；数据说的件数不变。
          // spec.of 指的槽候选不是资源代号时（如要约），服务端另按候选次序给每个候选对应的资源（spec.ofResources）：随所选候选换成那种资源的计量。
          const hint = spec.of === undefined ? null : el('span', { cls: 'amount' });
          if (hint !== null) label.append(hint);
          const showHint = () => {
            if (hint === null) return;
            const val = selects.get(spec.of)?.value;
            const chosenAt = val !== '' && val !== undefined ? Number(val) : NaN;
            const resource = spec.ofResources === undefined ? a.slots[spec.of]?.[chosenAt] : spec.ofResources[chosenAt] ?? undefined;
            const shown = resource === undefined ? null : amountOf(String(resource), input.value);
            if (shown === null || shown.unit === null) { hint.replaceChildren(); return; }
            const amount = el('span');
            amount.textContent = `${shown.text} `;
            hint.replaceChildren(amount, named('span', shown.unit));
          };
          // 服务端给的默认量（a.suggest：随所选候选变）：一餐的量，不是最小的 1；给不出的退回槽的下限或上次填的。
          const sg = a.suggest?.[name];
          // 玩家亲手填的数重画后仍是他的（data-typed 随草稿带过去），不被默认量盖掉；但默认量所依的那几样换了东西（如吃完了，下拉落到别的上），那个数就不再算数。
          if (fits && draft?.typed && (sg?.by ?? []).every((/** @type {string} */ s) => drafts.get(a.act)?.get(s)?.code === selects.get(s)?.selectedOptions[0]?.dataset.code)) input.dataset.typed = '';
          const suggested = () => {
            if (sg === undefined) return;
            const values = sg.by.map(s => selects.get(s)?.value);
            if (values.some(val => val === '' || val === undefined)) return;
            const v = sg.values[Number(values[0])]?.[sg.by.length > 1 ? Number(values[1]) : 0];
            if (typeof v === 'number' && v >= spec.min && v <= spec.max) input.value = String(v);
          };
          // 默认量按哪几样算的：只有玩家换了其中一样，手填的数才作废、换成新那样的默认量（搜索框敲字、别的槽变动不算）。
          const basis = () => (sg?.by ?? []).map((/** @type {string} */ s) => selects.get(s)?.value).join();
          let shownFor = basis();
          picked.push(() => {
            if (basis() !== shownFor) {
              shownFor = basis();
              delete input.dataset.typed;
              suggested();
            }
            showHint();
          });
          input.addEventListener('input', () => { input.dataset.typed = ''; showHint(); });
          if (input.dataset.typed === undefined) suggested();
          showHint();
          card.append(label);
          numReads.push(() => [name, Number(input.value)]);
        }
        const submit = named('button', block.submit);
        submit.dataset.group=a.group;
        submit.type = 'submit';
        card.append(submit);
        /** 有哪个槽没得选（没有候选，或级联收窄后一个不剩）：这张卡交不出去。 */
        const blocked = () => Array.from(selects.values()).some((s) => s.selectedOptions[0] === undefined);
        const gate = () => { submit.disabled = blocked(); };
        picked.push(gate);
        gate();
        intents.set(a.actionId, () => blocked() ? undefined : ({ payload: 'act', act: a.act, actionId: a.actionId, ...(stateSeq === undefined ? {} : { stateSeq }), targets: Object.fromEntries(slotReads.map((f) => f()).filter(([k]) => selects.get(k)?.value !== '')), slots: Object.fromEntries(indexReads.map((f) => f()).filter(([k]) => selects.get(k)?.value !== '')), numbers: Object.fromEntries(numReads.map((f) => f())) }));
        // 续跑中的动作（a.resumable，如静待重塑）：一次请求只推进一段，界面在还没完时自己接着再发，玩家点一次即可；旁边给「停止」，每段之间都能打断、看记录栏。
        if (looping.has(a.actionId)) addStop(card, a.actionId);
        card.addEventListener('submit', async (/** @type {any} */ ev) => {
          ev.preventDefault();
          await exclusive(async () => {
            if (intents.get(a.actionId)?.() === undefined) return;
            // 续跑的动作第一段发出前就给「停止」：第一段还没回也能叫停。
            if (a.resumable === true) { looping.add(a.actionId); addStop(card, a.actionId); }
            let elapsed = 0;
            try {
              for (;;) {
                const intent = intents.get(a.actionId)?.();
                if (intent === undefined) return;
                const raw = await send('menu', intent);
                if (raw === null) return;
                const reply = json(raw);
                const continuing = stage && a.resumable === true && reply.result === RESULT_OK && !reply.stoppedByWatch;
                if (continuing) elapsed += reply.advancedMinutes;
                else if (record(a.act, reply, intent.targets)) return;
                const view = await refresh();
                if (reply.code === STALE) { setNotice('stale'); return; }
                // 服务端说是中途被打断（现场有变）且事还没完：交回给玩家，不续发。提示放在最后一次重画之后，免得被它清掉。
                if (a.resumable === true && reply.stoppedByWatch === true && view?.menu?.some((/** @type {any} */ m) => m.actionId === a.actionId)) {
                  looping.delete(a.actionId);
                  await refresh();
                  if (!reply.contact) setNotice('interrupted');
                  return;
                }
                // 续：还在跑（动作还在菜单里）、这一段确实推进了（没推进就停，防空转）、没被点停止。
                const again = a.resumable === true && reply.result === RESULT_OK && reply.advancedMinutes > 0 && looping.has(a.actionId)
                  && Array.isArray(view?.menu) && view.menu.some((/** @type {any} */ m) => m.actionId === a.actionId);
                if (!again) {
                  if (continuing && view) record(a.act, { ...reply, advancedMinutes:elapsed }, intent.targets);
                  return;
                }
              }
            } finally {
              // 自然收尾（动作不在菜单了、没推进、出错）：重画一次，卡片上不再留「停止」键；是玩家点的停止则键已摘掉。
              if (looping.delete(a.actionId) && recovery.hidden) await refresh();
            }
          });
        });
        if(view.visual){
          const editor=el('dialog',{cls:'order'});
          editor.setAttribute('aria-label',labels.labelOf(a.act).text);
          editor.append(card);
          editors.push(editor);
        }else editors.push(card);
      }
      bodies[block.block].replaceChildren(...editors);
    },
    quick(block, view) {
      // 快捷操作：layout.groups 列出的菜单组里的每个菜单条目一个按钮，点了即提交菜单块里同一 actionId 的卡片（用卡片此刻的选择与数），不另写动作逻辑。
      // 按钮不挂 data-code（那是卡片的），挂 data-action；名字照样经语言包。
      const buttons = [];
      const rows = at(view, block.path);
      for (const a of Array.isArray(rows) ? rows : []) {
        if (!block.groups.includes(a.group)) continue;
        const shown = labels.labelOf(a.act);
        const b = el('button', { cls: shown.translated ? 'quick' : `quick ${UNTRANSLATED}` });
        b.type = 'button';
        b.dataset.action = a.actionId;
        b.textContent = shown.text;
        if(stage)stage.warnButton(b,a,view);
        b.addEventListener('click', () => {
          const card = [...bodies[block.menu].querySelectorAll('form')].find((f) => f.dataset.action === a.actionId);
          if (card !== undefined) {
            if(stage)stage.quick(a);
            else card.requestSubmit();
          }
        });
        buttons.push(b);
      }
      bodies[block.block].replaceChildren(...buttons);
    },
    save(block, view) {
      const panel = bodies[block.block];
      const valid = Number.isSafeInteger(view.saveSlotCount) && view.saveSlotCount > 0;
      // 槽配置错误不占用请求状态，其他菜单动作仍可正常结束。
      if (!valid) {
        if(stage)stage.notify('slots',labels.labelOf(layout.notices.slots).text);
        else notice.replaceChildren(named('span', layout.notices.slots));
      }
      if (valid && panel.dataset.count === String(view.saveSlotCount)) return;
      panel.dataset.count = valid ? String(view.saveSlotCount) : '';
      const label = el('label', { code: block.slotToken });
      const select = el('select', { code: block.slotToken });
      const slotName = labels.labelOf(block.slotToken).text;
      select.setAttribute('aria-label', slotName);
      for (let n = 0; n < view.saveSlotCount; n++) {
        const opt = el('option', { value: n });
        opt.value = String(n);
        // 与面板同名，避免显示编号恰好也是另一格的内部值。
        opt.textContent = slotName + ' ' + (n+1);
        select.append(opt);
      }
      label.append(select);
      const slot = () => Number(select.value);
      /** @param {string} token @param {() => Promise<void>} fn */
      const button = (token, fn) => {
        const b = named('button', token);
        b.type = 'button';
        b.addEventListener('click', fn);
        return b;
      };
      /** @param {string} token @param {any} reply */
      const storageReceipt = (token,reply) => {
        record(token,{...reply,storageReason:reply.facts?.reason});
        if(recovery.hidden || reply.result===RESULT_OK)return true;
        const reason=reply.facts?.reason??reply.code;
        if(reason)recovery.querySelector('p')?.replaceChildren(named('span',reason,HINT));
        return false;
      };
      /** @param {number} target */
      const storageSelection = (target) => {
        const recovering = !recovery.hidden;
        const selection = stage?.saveSelection();
        return () => select.isConnected && slot() === target && recovering === !recovery.hidden
          && (recovering || selection === stage?.saveSelection());
      };
      // 引擎核实目标档后才询问，恢复卡与平时共用。
      /** @param {string} route @param {Record<string, any>} body @param {() => boolean} [selected] */
      const storageRequest = async (route,body,selected) => {
        if(selected){
          if(!selected())return null;
          body={...body,guardBackup:true};
        }
        const raw=await send(route,body);
        if(!raw)return null;
        const reply=json(raw);
        if(reply.result!=='rejected'||!reply.replaceDigest)return reply;
        if(!selected?.())return null;
        const prompt=el('dialog',{cls:'departure overwrite'});
        const text=layout.notices;
        const agreed=await new Promise(resolve=>{
          const close=(replace=false)=>{
            prompt.close();
            resolve(replace);
          };
          const cancel=button(text.otherSlot,async()=>close());
          const accept=button(text.overwrite,async()=>close(true));
          accept.dataset.confirm='overwrite';
          const heading=named('strong',layout.saveSlot);
          heading.append(' '+((body.saveSlot??body.slot)+1));
          const reason=reply.facts?.reason??reply.code;
          const missing='E-SAVE-EMPTY';
          const incomplete='why_save_incomplete';
          const details=el('p');
          if(reply.replacePrevious)details.append(named('span',reply.code===missing?text.replaceMissing:text.replaceBackup));
          else if(reason==='why_save_old')details.append(named('span',text.replaceWarning));
          // 有覆盖凭据就有残留。缺清单时引擎仍可能返回空档码。
          else if(reason===missing||reason===incomplete)details.append(named('span',incomplete,'overwrite'));
          else details.append(named('span',reason),' ',named('span',text.replaceUnreadable));
          prompt.append(heading,details,cancel,accept);
          prompt.addEventListener('cancel',event=>{event.preventDefault();close();});
          prompt.addEventListener('close',()=>resolve(false),{once:true});
          root.append(prompt);
          prompt.showModal();
          cancel.focus();
        });
        prompt.remove();
        if(!agreed||!selected())return null;
        const written=await send(route,{...body,replaceDigest:reply.replaceDigest});
        return written?json(written):null;
      };
      /** @param {string} route @param {Record<string, any>} body @param {string} token @param {() => boolean} [selected] */
      const completeStorage = async (route,body,token,selected) => {
        const reply=await storageRequest(route,body,selected);
        if(reply===null||!storageReceipt(token,reply))return;
        await refresh();
      };
      /** 存档、读档走 menu 路由的 act 载荷（卷二 :1012），按钮键即 save_op 值。 @param {string} op */
      const saveOp = (op) => async () => {
        const target=slot();
        const selected=op==='save'?storageSelection(target):undefined;
        await exclusive(async()=>{
          if(op==='load'&&stage&&recovery.hidden&&!await stage.confirmLoad())return;
          await completeStorage('menu',{payload:'act',save:op,saveSlot:target},enumCode('save',op),selected);
        });
      };
      const doExport = () => exclusive(async () => {
        const target=slot();
        const raw = await send('export', { slot:target });
        if (raw === null) return;
        if (raw.wireBody === WIRE_BODY_BYTES) {
          files.download([block.exportName.prefix,target+1,block.exportName.suffix].join(''),raw.bytes);
          record(block.buttons.export,{result:null,save:{slot:target}});
        } else storageReceipt(block.buttons.export, json(raw));
      });
      const doImport = async () => {
        // 挑文件不占着请求锁（对话框开着多久都行），挑好了才发。
        const target=slot();
        const selected=storageSelection(target);
        let bytes;
        try { bytes = await files.pick(); }
        catch {
          storageReceipt(block.buttons.import,{result:'rejected',code:layout.notices.fileRead});
          return;
        }
        if (bytes === null) return;
        while(inFlight)await inFlight;
        // 恢复态下宿主导入成功即已接管该盘，不再补发读档。
        await exclusive(()=>completeStorage('import',{slot:target,bytes},block.buttons.import,selected));
      };
      const b = block.buttons;
      showRecovery = (code) => {
        looping.clear();
        label.hidden=false;
        const message = named('p', code, HINT);
        const restart = button(layout.recovery.restart, async () => {
          await exclusive(() => refresh(true));
        });
        if (valid) recovery.replaceChildren(message, button(layout.recovery.import, doImport), restart, label, button(b.load, saveOp('load')));
        else recovery.replaceChildren(message, named('p', layout.notices.slots), restart);
        recovery.hidden = false;
        if (!recovery.open) recovery.showModal();
        syncStorage();
        restart.scrollIntoView?.({block:'center'});
      };
      if (!valid) {
        panel.replaceChildren(named('p', layout.notices.slots));
        return;
      }
      const buttons=[button(b.save, saveOp('save')), button(b.load, saveOp('load')), button(b.export, doExport), button(b.import, doImport)];
      for(const [i,op] of ['save','load','export','import'].entries())buttons[i].dataset.storage=op;
      panel.replaceChildren(label,...buttons);
      syncStorage();
    },
    /**
     * 「此刻做不了」（服务端 unavailable：与此时此地有关、写者此刻拒了的动作，带写者的原拒因）：只读、灰显，没有可点的东西。
     * 每项画动作名、相关的候选（查不到显示名的记录候选用 describe 指的那张表里的文字）与原因、数。
     */
    unavailable(block, view) {
      const rows = at(view, block.path);
      const described = describedOf(block, view);
      const ul = el('ul', { cls: 'unavailable' });
      for (const r of Array.isArray(rows) ? rows : []) {
        const li = el('li', { code: String(r.act) });
        if (r.slots?.id) li.dataset.agreement = String(r.slots.id);
        li.setAttribute('aria-disabled', 'true');
        li.append(named('span', String(r.act)));
        for (const id of Object.values(r.slots ?? {})) {
          const text = described.get(String(id));
          const what = text === undefined ? named('span', String(id)) : el('span', { code: String(id) });
          if (text !== undefined) what.textContent = text;
          li.append(' ', what);
        }
        const why = el('span', { cls: 'refusal' });
        for (const n of refusalNodes(r)) why.append(' ', n);
        li.append(why);
        ul.append(li);
      }
      bodies[block.block].replaceChildren(ul);
    },
    log() {},
  };


  /** 重发 view，按 layout 整页重画（不缓存上一次的回复）。 */
  const refresh = async (restart = false) => {
    const renderStorage = !restart ? stage?.readStorage() : undefined;
    const options = restart ? {panel:'restart'} : renderStorage || !displayView?.self ? {panel:'save'} : stage?.panel();
    const raw = await send('menu', { payload: 'ui', command: 'view', ...(dom.viewport?{bindings:true}:{}), ...options });
    if (raw === null) { renderStorage?.(null); return null; }
    const view = json(raw);
    // 纯菜单宿主只提供动作表。世界视图和故障恢复页才需要时钟及其语言包。
    if (!chronicle && (view.visual || view.now || view.result !== RESULT_OK)) await loadDisplay();
    travellingTo = view.spatial?.county?.travel?.to;
    if (dom.viewport && !stage && (view.visual || view.result !== RESULT_OK)) mountDesktop();
    for (const b of layout.blocks) if (b.kind === 'save') draw.save(b, raw);
    if (view.result !== 'ok') {
      record(layout.title, view);
      renderStorage?.(null);
      return null;
    }
    if (!recovery.hidden) {
      const block = layout.blocks.find((/** @type {any} */ b) => b.kind === 'save');
      const slot = recovery.querySelector('label');
      if (slot && !bodies[block.block].querySelector('select') && bodies[block.block].dataset.count) bodies[block.block].prepend(slot);
      recovery.hidden = true;
      recovery.close();
      recovery.replaceChildren();
      intents.clear();
    }
    stateSeq = typeof view.stateSeq === 'number' ? view.stateSeq : undefined;
    measures = new Map((Array.isArray(view.measures) ? view.measures : []).map((/** @type {any} */ m) => [m.resource, m]));
    if(displayView?.self?.subject!==view.self?.subject||stage?.loaded()) {
      for(const b of layout.blocks)if(b.kind==='menu')bodies[b.block].replaceChildren();
    }
    displayView = view;
    for (const b of layout.blocks) if (b.kind !== 'save') draw[b.kind](b, view);
    stage?.update(view);
    renderStorage?.(view.saveInfo);
    return view;
  };

  function mountDesktop() {
      stage=desktop({root,main,el,labels,amountNode,amountOf,layout,viewport:dom.viewport,trace:dom.trace,notice,feedback,busy:()=>!!inFlight,show:()=>exclusive(refresh),
        startGame: (/** @type {boolean} */ restart) => exclusive(async()=>{
          const action=displayView?.opening?.act;
          if(!action)return null;
          const raw=await send('menu',{payload:'act',act:action,stateSeq,
            ...(restart?{restart:displayView.opening.identity.generation}:{})});
          if(raw===null)return null;
          const reply=json(raw);
          if(record(action,reply))return null;
          return refresh();
        }),
        saveInfo:async()=>{
          const raw=await send('menu',{payload:'ui',command:'view',panel:'save',bindings:true});
          if(!raw)return null;
          const summary=json(raw);
          if(summary.result!==RESULT_OK){record(layout.title,summary);return null;}
          return summary.saveInfo;
        },
        preview: async cell=>exclusive(async()=>{
          const raw=await send('menu',{payload:'ui',command:'view',previewCell:cell});
          if(!raw)return null;
          const next=json(raw);
          if(next.stateSeq!==stateSeq){await refresh();setNotice('stale');return null;}
          return next.stall;
        }),
        perform: async (a,params) => {
          if(params.stop&&inFlight){
            if(pendingStop)return null;
            await new Promise(resolve=>{pendingStop=()=>resolve(undefined);});
            if(travellingTo!==params.targets.place)return null;
          }
          return exclusive(async () => {
            const raw=await send('menu',{payload:'act',act:a.act,actionId:a.actionId,stateSeq,...params});
            if(!raw)return null;
            const reply=json(raw);
            if(record(a.act,reply,params.targets))return {view:null,reply};
            const next=await refresh();
            if(reply.code===STALE)setNotice('stale');
            return { view: next, reply };
          });
        }
      });
      for(const mod of caps.modules??[])stage.register(mod.key,mod.open,mod.render);
  }

  await exclusive(refresh);
}
