// 收口六首期：动作 × 常识自动检验门。真实开局、真实入口，不 mock、不改世界数据。
// 结构：DIMENSIONS 是维度登记表，一行一条跨动作的常识；动作一轴从动作目录与此刻的菜单现读（firstIntent → engine.resolveIntent），
// 地点、存量、状态行、取法、配方都从世界数据读，本文件不写任何地名、物名。后续收口（可供性 = 准入、交易人机同构）往 DIMENSIONS 里追加一行即可。
// 首期六条：眼前与取用准入同一份余量；耗时活动被打断不留脏、不白得白丢、没走到的不算到；存读档后活动与投影逐项一致；玩家与居民同一条路；
// 规则层不读活动记录去猜自己在哪一步；每一个要花时间的原语（凡向内核领了阶段的写者登记的，加内核自带的耗时原语，从登记与源码现扫）到期都真的做成了事、
// 做到一半被打断都收得干净——SCENES 按原语代号登记「怎么在真实世界里凑出这件事」，扫到的原语没有情景即红；每个原语各一条用例（every-timed-op｜<原语>｜…），
// 一个原语坏了只在它自己那条里红，不挡别的原语，也可按名字单跑。
// 收口六收官（李白 12-14）：本文件同时是全矩阵的汇总门禁——
//   动作一轴从世界数据（world/actions/*.json）现读，逐个核它在三份域文件（consol6-matrix-time-consume / work-stow / trade）里登记了六类常识各一格、每格是带断言的真实用例；
//   新增动作没登记齐六格即红，格数 = 动作数 × 6（不写动作名单、不写格数）。没有菜单入口的账本原语（从原语目录与动作目录现推）须各有守恒与边界用例。
//   五大不变量：菜单即准入（menu-admits）、同处散货恒为一堆（各格做完自核，本文件核每个动账本的动作都有这样一格）、无全知泄露（no-omniscience：决策层静态扫描，扫描器自带正反样例）、
//   任意分钟打断守恒（every-timed-op）、位置全程真实（步行各格与 transfer / trade 的在途用例）。
// 静态门禁的理论边界（李白 12-15 R3 裁定：如实登记，不造解释器）——one-reader（dueJudged）与 no-omniscience（strayUses、leaksOut）按语法树认引入、取值与赋值，
//   认得出的写法各有正反自测；下面这些认不出，靠盲审读 diff 与导出登记（state-owners 的 callerFiles）兜：
//   ① 运行期才拼出代码的：eval、new Function、字符串里的动态引入；② 把活动记录或到期时刻当参数传进别的函数、在那个函数里再比（跨函数的数据流，如 late(activityOf(…))）；
//   ③ 不用比较号的等价改写（Math.max(due, at) === at、相减取符号、排序后取头）；④ 读口或它的结果经函数返回值、参数一路传给别的函数、别的模块后再存起来（含把模块级对象当实参传进回调、由形参去存；
//      先定义再调用的闭包 const put = (o) => sink.push(o)；经内核写者 writePath(state, …) 写进世界状态）；⑤ leaksOut 认不出的几种存法：在调用方交进来的对象上调名字不在常见存入方法之列的方法（engine.remember(x)）；
//      深拷贝、JSON 往返之后再往里写；浅拷贝的拷贝；同名变量在里层块里另起一个（只按函数分作用域，不分块）。
//   这几类在自测里各留一条「此刻扫不出」的样例（beyond），哪天扫得出了把它挪进正例。
// 数值槽的上下限哪些是准入承诺（menu-admits；只按菜单数据分，不认动作名）：
//   上限——读规则表给出的（小于安全整数上限）是真实上限，取上限必过准入；写成安全整数上限的是槽的结构上限（此刻有几件看 notes 与默认量），取上限只要求「要么接、要么由内核干净地拒」。
//   下限——槽没有声明 suggest 的（默认量就是下限或规则表缺省量）取下限必过准入；声明了 suggest 的（默认量随所选候选变，如取用的投入分钟：慢的取法一件要好几分钟）
//   下限是结构下限。结构边界（上、下限都一样）要么接、要么由内核干净地拒：内核登记的错误码、错误码与拒因在语言包里都有说法、必带拒因（facts.reason）。菜单对玩家的承诺是「按默认量提交必接」（act/catalog.mjs 的不变量）。
//   两头都经准入试写、不拷世界，不许崩、不许留痕。
//   阶段性简化（总纲 1.3.3；亮圳 12-15 Slack 拍板，转述见 pr151-approvals.md:61/73：本单先保证默认预填可做成、改极端数被干净拒绝并写明原因；另开小单在栏旁显示真实上下限，做完撤掉临时口径）：结构边界不作准入承诺。原因：菜单现只承诺「按默认量提交必接」，numbers 的 min / max 是槽声明的结构界限；
//   退场条件（同上转述）：另开小单在数值栏旁显示每个候选此刻真实的上下限（动 catalog 的槽声明、wire 形状、网页预填与读 range.max 的旧测），该单做完撤掉这里「结构边界要么接要么拒」的临时口径，两头一律必过准入。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { REGISTERED_CODES } from '../../server-plugin/kernel/errors.mjs';
import { saveDigest } from '../../server-plugin/kernel/save.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim, dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { admitProposal, handlesOp, runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { lotSpot, openAccount, physicalItemOf, post } from '../../server-plugin/rules/economy/ledger.mjs';
import { fixedToolsAt } from '../../server-plugin/rules/item/craft.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { drawHere, drawnAt, heapAvailable } from '../../server-plugin/rules/place/resource-field.mjs';
import { inPlace, placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf, placesOf } from '../../server-plugin/rules/polity/govern.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { addStatus, removeStatus, severityOf } from '../../server-plugin/rules/status/status.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { openWorld } from '../support/alive1-world.mjs';
import { readWorld } from '../../server-plugin/index.mjs';
import { CATEGORIES, DOMAIN_GROUPS, actionRows, importTables } from '../support/consol6-matrix.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
const SERVER = fileURLToPath(new URL('../../server-plugin/', import.meta.url));

const now = (g) => clockMinute(g.engine, g.state);
const text = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x));
const ok = (r) => assert.equal(r.ok, true, text(r));
/** 按键名排序后的文本：读档回来的对象键序是规范序，与一路写出来的插入序不同，比内容不比键序。 */
const sorted = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const tx = (g, f) => runTransaction(g.engine, g.state, f);
const cellOf = (g, id) => dim(g.engine, g.state, 'person', id, 'pos').value;
const sameCell = (a, b) => a.w === b.w && a.x === b.x && a.y === b.y && a.z === b.z;
/** 让人不清醒的那条状态行（rules.health.sleep.status；族 suppressesAwake）。 */
const sleepStatus = (g) => String(Object(ruleValue(g.engine.docData, 'health', 'sleep')).status);
/** 名下各种东西的总件数（资源 → 件数）。 */
const totals = (g, id) => {
  /** @type {Record<string, number>} */
  const out = {};
  for (const a of accountsOf(g.engine, g.state, id)) if (a.balance > 0) out[a.resource] = (out[a.resource] ?? 0) + a.balance;
  return out;
};
/** 这一处取得出什么（读不出的地点当作没有）。 */
const drawn = (g, place) => { try { return drawnAt(g.engine, g.state, place); } catch { return []; } };
/** 此刻菜单里步行能去的地方。 */
const walkable = (g, id) => g.menu(null).affordances.flatMap((a) => Object.values(a.slots).flat()).filter((p) => { try { return walkMinutes(g.engine, g.state, id, p) > 0; } catch { return false; } });

/**
 * 菜单条目 → 一个意图：各槽取头一个候选（有级联的取上一级选中后放行的头一个），各数取菜单给的默认量，没有就取下限。凑不出即 null。
 * @param {any} a 菜单条目
 */
function firstIntent(a) {
  const slotNames = Object.keys(a.slots);
  /** @type {Record<string, number>} */
  const slots = {};
  for (let pass = 0; pass <= slotNames.length && Object.keys(slots).length < slotNames.length; pass += 1) {
    for (const name of slotNames) {
      if (Object.hasOwn(slots, name)) continue;
      const rule = a.cascade?.[name];
      if (rule === undefined) { if (a.slots[name].length === 0) return null; slots[name] = 0; continue; }
      if (!Object.hasOwn(slots, rule.by)) continue;
      const first = rule.allow[slots[rule.by]]?.[0];
      if (first === undefined) return null;
      slots[name] = first;
    }
  }
  if (Object.keys(slots).length < slotNames.length) return null;
  return { act: a.act, slots, numbers: defaultNumbers(a, slots) };
}

/** 菜单条目在这组槽位下各数的默认量：菜单给了建议量的取它，没有就取下限。 @param {any} a @param {Record<string, number>} slots @returns {Record<string, number>} */
function defaultNumbers(a, slots) {
  /** @type {Record<string, number>} */
  const numbers = {};
  for (const [name, range] of Object.entries(a.numbers)) {
    const hint = a.suggest?.[name];
    const suggested = hint === undefined ? null : hint.by.reduce((/** @type {any} */ cell, /** @type {string} */ by) => cell?.[slots[by]], hint.values);
    numbers[name] = typeof suggested === 'number' ? suggested : /** @type {any} */ (range).min;
  }
  return numbers;
}

/**
 * 菜单条目 → 它放行的全部意图：各槽候选的全部组合（有级联的槽只取上一级选中后放行的那些；先填没有级联的，再按级联一级级往下填），各数取默认量。
 * 级联连不上（上一级不是本条目的槽）即空表。
 * @param {any} a 菜单条目 @returns {Array<{act: string, slots: Record<string, number>, numbers: Record<string, number>}>}
 */
function allIntents(a) {
  const names = Object.keys(a.slots);
  /** @type {string[]} */
  const order = [];
  for (let pass = 0; pass <= names.length && order.length < names.length; pass += 1) {
    for (const name of names) {
      const rule = a.cascade?.[name];
      if (!order.includes(name) && (rule === undefined || order.includes(rule.by))) order.push(name);
    }
  }
  if (order.length < names.length) return [];
  /** @type {Array<Record<string, number>>} */
  let combos = [{}];
  for (const name of order) {
    const rule = a.cascade?.[name];
    combos = combos.flatMap((slots) => {
      /** @type {number[]} */
      const open = rule === undefined ? a.slots[name].map((/** @type {unknown} */ _c, /** @type {number} */ i) => i) : rule.allow[slots[rule.by]] ?? [];
      return open.map((i) => ({ ...slots, [name]: i }));
    });
  }
  return combos.map((slots) => ({ act: a.act, slots, numbers: defaultNumbers(a, slots) }));
}

/** id 所在聚落里、他走得到的最远一处：{place, planned}；没有为 undefined。 */
function farthest(g, id) {
  const { engine, state } = g;
  const org = governorOf(engine, state, String(placeOf(engine, state, id)))?.org;
  const minutesTo = (p) => { try { return walkMinutes(engine, state, id, p); } catch { return 0; } };
  return (org === undefined ? [] : placesOf(engine, state, org)).map((place) => ({ place, planned: minutesTo(place) })).sort((a, b) => b.planned - a.planned || (a.place < b.place ? -1 : 1))[0];
}

/**
 * id 所在聚落里、他走得到且要走 least 分钟以上的最近一处：{place, planned}；没有为 undefined。走路的情景用它（李白 12-13 R7）：
 * 差一分钟打断时已经走了 1 分钟以上（打断一栏核人离开了起点那一格），又不必穿过全县——世界被破坏后（如走路到期不落位、居民走不到头反复拿主意）
 * 几分钟就撞上到期一栏的断言，不在长路上把时间耗完。
 */
function nearestAtLeast(g, id, least) {
  const { engine, state } = g;
  const org = governorOf(engine, state, String(placeOf(engine, state, id)))?.org;
  const minutesTo = (p) => { try { return walkMinutes(engine, state, id, p); } catch { return 0; } };
  return (org === undefined ? [] : placesOf(engine, state, org)).map((place) => ({ place, planned: minutesTo(place) })).filter((x) => x.planned >= least)
    .sort((a, b) => a.planned - b.planned || (a.place < b.place ? -1 : 1))[0];
}

/** 某个目录下的全部 .mjs（含子目录）。 @param {string} dir @returns {string[]} */
const sources = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.mjs') ? [join(dir, e.name)] : []));

/**
 * 源码的语法树各节点（acorn 解析：注释不进树，标识符、字符串、模板文本各是各的节点），按出现先后；每个节点记着父节点 parent。
 * 门禁按语法树认引入与取值，不按字面找词：改个名字引入、整个模块当命名空间引入、拿算出来的键取值，都换不掉节点的种类。拿来扫的样例片段顶层可以有 return。
 * @param {string} src @returns {any[]}
 */
function nodesOf(src) {
  const tree = parse(src, { ecmaVersion: 'latest', sourceType: 'module', allowReturnOutsideFunction: true });
  /** @type {any[]} */
  const out = [];
  const seen = new Set();
  const visit = (/** @type {any} */ v, /** @type {any} */ parent) => {
    if (Array.isArray(v)) { for (const x of v) visit(x, parent); return; }
    if (v === null || typeof v !== 'object' || typeof v.type !== 'string' || seen.has(v)) return;
    seen.add(v);
    v.parent = parent;
    out.push(v);
    for (const key of Object.keys(v)) if (key !== 'parent') visit(v[key], v);
  };
  visit(tree, null);
  return out;
}
/** 节点的各个子节点（不含 parent）。 @param {any} n @returns {any[]} */
const kids = (n) => Object.keys(n).filter((k) => k !== 'parent').flatMap((k) => (Array.isArray(n[k]) ? n[k] : [n[k]])).filter((v) => v !== null && typeof v === 'object' && typeof v.type === 'string');
/** 从 n 往上（含 n）头一个合 test 的节点；没有为 null。 @param {any} n @param {(p: any) => boolean} test @returns {any} */
const up = (n, test) => { for (let p = n; p !== null && p !== undefined; p = p.parent) if (test(p)) return p; return null; };
const isFn = (/** @type {any} */ n) => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';
/** n 的子树里（含 n）有没有合 pred 的节点；deep 为否时不进嵌套的函数。 @param {any} n @param {(d: any) => boolean} pred @param {boolean} deep @returns {boolean} */
const anyIn = (n, pred, deep) => pred(n) || kids(n).some((k) => (deep || !isFn(k)) && anyIn(k, pred, deep));
/** 引入、导出说明符里的名字（标识符或字符串）。 @param {any} id @returns {string} */
const specName = (id) => (id.type === 'Identifier' ? id.name : String(id.value));
/** 取属性的键：obj.k、obj['k']、obj[`k`]、obj[0] 交回写死的那个键；算出来的键（obj[x]、obj['a' + 'b']）为 null。 @param {any} m 成员表达式 @returns {string | null} */
function staticKey(m) {
  if (!m.computed) return String(m.property.name);
  if (m.property.type === 'Literal') return String(m.property.value);
  return m.property.type === 'TemplateLiteral' && m.property.expressions.length === 0 ? String(m.property.quasis[0].value.cooked) : null;
}
/** 标识符是不是在取一个名字的值（不是 obj.k 的 k，不是对象字面量、解构里不带方括号的键，不是引入导出说明符）。 @param {any} n @returns {boolean} */
const isRef = (n) => n.type === 'Identifier' && !(n.parent.type === 'MemberExpression' && n.parent.property === n && !n.parent.computed)
  && !(n.parent.type === 'Property' && n.parent.key === n && !n.parent.computed) && !/^(?:Import|Export)\w*Specifier$/.test(n.parent.type);
/** 源码里下标 i 所在的那一行（空白压成一个空格）。 @param {string} src @param {number} i @returns {string} */
const lineAt = (src, i) => { const end = src.indexOf('\n', i); return src.slice(src.lastIndexOf('\n', i - 1) + 1, end < 0 ? src.length : end).replace(/\s+/g, ' ').trim(); };

/** 活动记录的内核读口（kernel/transaction.mjs#activityOf）与它所在的模块。 */
const READER = 'activityOf';
const READER_HOME = /(?:^|\/)kernel\/transaction\.mjs$/;
/** 包一层、抄一份还是那份活动记录的内建函数（Object(x)、structuredClone(x)、Object.freeze(x)、Object.assign({}, x) 等）。 */
const SAME_RECORD = ['Object', 'structuredClone'];
/**
 * 取属性的两种写法归一：成员表达式（obj.k、obj[k]）与 Reflect.get(obj, k)；交回 {object 被取的对象, key 写死的键（算出来的为 null）}，都不是为 null。
 * @param {any} n @returns {{object: any, key: string | null} | null}
 */
function readOf(n) {
  if (n.type === 'MemberExpression') return { object: n.object, key: staticKey(n) };
  if (n.type !== 'CallExpression' || n.callee.type !== 'MemberExpression' || n.callee.object.type !== 'Identifier' || n.callee.object.name !== 'Reflect' || staticKey(n.callee) !== 'get' || n.arguments.length < 2) return null;
  const k = n.arguments[1];
  return { object: n.arguments[0], key: k.type === 'Literal' ? String(k.value) : k.type === 'TemplateLiteral' && k.expressions.length === 0 ? String(k.quasis[0].value.cooked) : null };
}

/**
 * 源码里拿活动的到期时刻（内核读口 activityOf 交回的 due）比早晚的各处，连同绕开这把尺子的写法，一处一条：
 * ① 比较式（< > <= >=）的一边带着到期时刻——直接从读口交回的记录上取的 due（点号、方括号、可选链都认），或先起了名字的
 *   （取出 due 存成名字、解构出 due、整份记录存进名字再取或再解构、包一层 Object() 再取、写成一个交回 due 或交回整份记录的函数再调）；名字按起名的那个函数作用域认。
 *   取属性认点号、方括号、可选链与 Reflect.get(记录, 'due')（readOf）。
 * ② 拿算出来的键取活动记录的项（act[k]、act['du' + 'e']、Reflect.get(act, k)、解构里的 [k]）：键是什么扫不出来，一概不许。
 * ③ 读口改了名字引入、把内核事务模块整个当命名空间引入或动态引入、把读口转手导出、把读口另存成别的名字：一概不许（改了名的照样跟着认，量得出就再记一条）。
 * 原样交出去当时刻用的（如 activityOf(...)?.due ?? at 传给下一次拿主意、单子留到几时）不在其列。
 * @param {string} src @returns {string[]}
 */
function dueJudged(src) {
  const nodes = nodesOf(src);
  const show = (/** @type {any} */ n) => src.slice(n.start, n.end).replace(/\s+/g, ' ').trim();
  /** @type {string[]} */
  const out = [];
  // ---- 读口：只许照原名具名引入、只许直接调用 ----
  const readers = new Set([READER]);
  for (const n of nodes) {
    if (n.type === 'ImportSpecifier' && specName(n.imported) === READER && n.local.name !== READER) { readers.add(n.local.name); out.push(`读口改了名字引入：${show(n)}`); }
    if (n.type === 'ImportNamespaceSpecifier' && READER_HOME.test(String(n.parent.source.value))) out.push(`内核事务模块整个当命名空间引入：${show(n.parent)}`);
    if (n.type === 'ImportExpression' && (n.source.type !== 'Literal' || READER_HOME.test(String(n.source.value)))) out.push(`动态引入：${show(n)}`);
    if (n.type === 'ExportAllDeclaration' && READER_HOME.test(String(n.source.value))) out.push(`把读口转手导出：${show(n)}`);
    if (n.type === 'ExportSpecifier' && specName(n.local) === READER) out.push(`把读口转手导出：${show(n.parent)}`);
  }
  for (let grew = true; grew;) {
    grew = false;
    for (const n of nodes) {
      if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init !== null && n.init.type === 'Identifier' && readers.has(n.init.name) && !readers.has(n.id.name)) { readers.add(n.id.name); grew = true; }
    }
  }
  for (const n of nodes) {
    if (isRef(n) && readers.has(n.name) && !(n.parent.type === 'CallExpression' && n.parent.callee === n) && !(n.parent.type === 'VariableDeclarator' && n.parent.id === n)) out.push(`读口不是直接调用（另存、转交）：${lineAt(src, n.start)}`);
  }
  // ---- 活动记录、到期时刻各起了哪些名字（按起名处所在的函数作用域认；反复推到不再多出新名字）----
  /** @type {{record: Map<string, any[]>, due: Map<string, any[]>, dueFn: Map<string, any[]>, recordFn: Map<string, any[]>}} */
  const names = { record: new Map(), due: new Map(), dueFn: new Map(), recordFn: new Map() };
  const scopeOf = (/** @type {any} */ n) => up(n.parent, (p) => isFn(p) || p.type === 'Program');
  const bound = (/** @type {Map<string, any[]>} */ map, /** @type {any} */ n) => n.type === 'Identifier' && (map.get(n.name) ?? []).some((scope) => up(n, (p) => p === scope) !== null);
  const learn = (/** @type {Map<string, any[]>} */ map, /** @type {any} */ id, /** @type {any} */ at) => {
    if (id === null || id === undefined || id.type !== 'Identifier') return false;
    const scope = scopeOf(at);
    const known = map.get(id.name) ?? [];
    if (known.includes(scope)) return false;
    map.set(id.name, [...known, scope]);
    return true;
  };
  const readerCall = (/** @type {any} */ n) => n.type === 'CallExpression' && ((n.callee.type === 'Identifier' && readers.has(n.callee.name)) || (n.callee.type === 'MemberExpression' && staticKey(n.callee) === READER));
  /** 这个表达式的值是不是（可能是）一份活动记录。 @type {(n: any) => boolean} */
  const isRecord = (n) => {
    if (n === null || n === undefined) return false;
    if (n.type === 'ChainExpression' || n.type === 'ParenthesizedExpression') return isRecord(n.expression);
    if (n.type === 'AwaitExpression') return isRecord(n.argument);
    if (n.type === 'CallExpression') {
      const wraps = (n.callee.type === 'Identifier' && SAME_RECORD.includes(n.callee.name)) || (n.callee.type === 'MemberExpression' && n.callee.object.type === 'Identifier' && SAME_RECORD.includes(n.callee.object.name));
      return readerCall(n) || bound(names.recordFn, n.callee) || (wraps && n.arguments.some(isRecord));
    }
    if (n.type === 'LogicalExpression') return isRecord(n.left) || isRecord(n.right);
    if (n.type === 'ConditionalExpression') return isRecord(n.consequent) || isRecord(n.alternate);
    if (n.type === 'AssignmentExpression') return isRecord(n.right);
    if (n.type === 'ObjectExpression') return n.properties.some((/** @type {any} */ p) => p.type === 'SpreadElement' && isRecord(p.argument));
    return bound(names.record, n);
  };
  const dueRead = (/** @type {any} */ n) => { const r = readOf(n); return r !== null && r.key === 'due' && isRecord(r.object); };
  /** 这个表达式里（不进嵌套的函数）带着到期时刻：取 due、用了到期时刻的名字、调了交回到期时刻的函数。 */
  const carries = (/** @type {any} */ n) => anyIn(n, (d) => dueRead(d) || (isRef(d) && bound(names.due, d)) || (d.type === 'CallExpression' && bound(names.dueFn, d.callee)), false);
  const returnsDue = (/** @type {any} */ fn) => (fn.body.type !== 'BlockStatement' ? carries(fn.body) : anyIn(fn.body, (d) => d.type === 'ReturnStatement' && d.argument !== null && carries(d.argument), false));
  const returnsRecord = (/** @type {any} */ fn) => (fn.body.type !== 'BlockStatement' ? isRecord(fn.body) : anyIn(fn.body, (d) => d.type === 'ReturnStatement' && isRecord(d.argument), false));
  /** 解构记录时各项的键（写死的键或 null）与落进的名字。 @param {any} pattern @returns {Array<{key: string | null, local: any, rest: boolean}>} */
  const picked = (pattern) => pattern.properties.map((/** @type {any} */ p) => (p.type === 'RestElement' ? { key: null, local: p.argument, rest: true }
    : { key: p.computed ? (p.key.type === 'Literal' ? String(p.key.value) : null) : specName(p.key), local: p.value.type === 'AssignmentPattern' ? p.value.left : p.value, rest: false }));
  /** 起名的各处：[名字或解构式, 值, 所在节点]。 */
  const bindings = nodes.flatMap((n) => (n.type === 'VariableDeclarator' && n.init !== null ? [[n.id, n.init, n]] : n.type === 'AssignmentExpression' ? [[n.left, n.right, n]] : n.type === 'FunctionDeclaration' && n.id !== null ? [[n.id, n, n]] : []));
  for (let grew = true; grew;) {
    grew = false;
    for (const [target, value, at] of bindings) {
      if (isFn(value)) {
        if (returnsDue(value)) grew = learn(names.dueFn, target, at) || grew;
        if (returnsRecord(value)) grew = learn(names.recordFn, target, at) || grew;
        continue;
      }
      if (target.type === 'Identifier') {
        if (isRecord(value)) grew = learn(names.record, target, at) || grew;
        else if (carries(value)) grew = learn(names.due, target, at) || grew;
      } else if (target.type === 'ObjectPattern' && isRecord(value)) {
        for (const p of picked(target)) {
          if (p.rest) grew = learn(names.record, p.local, at) || grew;
          else if (p.key === 'due') grew = learn(names.due, p.local, at) || grew;
        }
      }
    }
  }
  // ---- 违例 ----
  for (const n of nodes) {
    const read = readOf(n);
    if (read !== null && read.key === null && isRecord(read.object)) out.push(`拿算出来的键取活动记录的项：${show(n)}`);
    if (n.type === 'BinaryExpression' && ['<', '>', '<=', '>='].includes(n.operator) && (carries(n.left) || carries(n.right))) out.push(`拿到期时刻比早晚：${show(n)}`);
  }
  for (const [target, value] of bindings) {
    if (target.type === 'ObjectPattern' && !isFn(value) && isRecord(value) && picked(target).some((p) => !p.rest && p.key === null)) out.push(`解构活动记录时拿算出来的键：${show(target)}`);
  }
  return out;
}

/** 源码顶层用 function 声明的各函数（含 export 的）：[名字, 函数体节点]。 @param {any[]} nodes @returns {Array<[string, any]>} */
const topFunctions = (nodes) => nodes.filter((n) => n.type === 'FunctionDeclaration' && n.id !== null && (n.parent.type === 'Program' || n.parent.type === 'ExportNamedDeclaration')).map((n) => /** @type {[string, any]} */ ([String(n.id.name), n.body]));

/**
 * 越界的用词：源码里（注释不进语法树，不算）碰了 words 中任一个名字、又不在许可范围里的各处，交回所在行（按出现先后，同一处只记一次）。
 * 「碰了」按语法树认：名字正好是它的标识符（调用、取值、obj.k 的 k、对象的键都算），含它的字符串与模板文本（拿字符串当键取：ns['openBook']）。
 * inside 列许可的范围：'import' 即各条 import 语句，其余是函数名（只许出现在顶层那个 function 声明的函数体里；没有这个函数即没有这块许可，嵌在别的函数里的同名函数不算）。
 * 不给 inside 即哪儿都不许出现。另有几样不看 inside、见了就算越界（绕开「按名字认」的写法）：
 *   把 words 里的名字改了名引入（import { x as y }；改成的名字此后也按越界的词认）；把定义这些名字的模块整个当命名空间引入（import * as ns）、整个转手导出（export * from）
 *   或动态引入（import()；引入的路径不是写死的字符串也算）；拿算出来的键从这样的命名空间上取东西（ns['open' + 'Book']）。
 * home 认「定义这些名字的模块」（按引入路径匹配）：扫全仓时给它，别的模块的命名空间引入、动态引入不相干、不算；不给即最严——任何命名空间引入、转手导出、动态引入都算（决策层三份文件用）。
 * @param {string} src @param {readonly string[]} words @param {readonly string[]} [inside] @param {RegExp | null} [home] @returns {string[]}
 */
function strayUses(src, words, inside = [], home = null) {
  const nodes = nodesOf(src);
  const word = new RegExp(String.raw`\b(?:${words.join('|')})\b`);
  const bodies = topFunctions(nodes).filter(([name]) => inside.includes(name)).map(([, body]) => body);
  const allowed = (/** @type {any} */ n) => up(n, (p) => (p.type === 'ImportDeclaration' && inside.includes('import')) || bodies.includes(p)) !== null;
  const renamed = nodes.filter((n) => n.type === 'ImportSpecifier' && words.includes(specName(n.imported)) && n.local.name !== specName(n.imported));
  const fromHome = (/** @type {any} */ source) => home === null || source === null || source === undefined || source.type !== 'Literal' || home.test(String(source.value));
  const whole = nodes.filter((n) => (n.type === 'ImportNamespaceSpecifier' && fromHome(n.parent.source)) || (n.type === 'ExportAllDeclaration' && fromHome(n.source)) || (n.type === 'ImportExpression' && fromHome(n.source)));
  const spaces = whole.filter((n) => n.type === 'ImportNamespaceSpecifier').map((n) => String(n.local.name));
  const watched = new Set([...words, ...renamed.map((n) => String(n.local.name))]);
  const hits = nodes.filter((n) => {
    if (whole.includes(n) || renamed.includes(n)) return true;
    if (n.type === 'MemberExpression' && n.computed && staticKey(n) === null && n.object.type === 'Identifier' && spaces.includes(n.object.name)) return true;
    const named = n.type === 'Identifier' ? watched.has(n.name) : n.type === 'Literal' ? typeof n.value === 'string' && word.test(n.value) : n.type === 'TemplateElement' && word.test(String(n.value.cooked));
    return named && !allowed(n);
  });
  return [...new Set(hits.map((n) => Number(n.start)))].sort((a, b) => a - b).map((i) => lineAt(src, i));
}

/** leaksOut 里一个名字指着的函数外的一处：root 是函数外的那个名字，kind 是它的种类，shallow 即只是浅拷贝来的。 @typedef {{root: string, kind: 'module' | 'global' | 'param', shallow: boolean}} Reach */
/** 往容器里存东西的常见方法名（数组、Map、Set 等）：在调用方交进来的对象、全局对象上调它们而参数沾了读来的东西，算往外存。 */
const STORING = ['push', 'unshift', 'splice', 'fill', 'set', 'add', 'append'];
/** 第一个实参就是被写的对象的内建写法：Object.assign(target, …)、Object.defineProperty(target, …)、Reflect.set(target, …) 等。 */
const WRITES_FIRST_ARG = { Object: ['assign', 'defineProperty', 'defineProperties', 'setPrototypeOf'], Reflect: ['set', 'defineProperty'] };

/**
 * 许可的函数（顶层 function 声明的 fn）把 words 里的读口或它读来的东西存到函数外头去的各处，交回所在行：许可只给这个函数自己用，不给它替别的函数留一份。
 * 先认函数里「沾了」的名字：初值用到 words 的局部名、再由它们算出来的局部名（反复推到不再多），以及回调的形参（回调挂在沾了的表达式上，如 读口(…).forEach((o) => …) 的 o）。
 * 再认每个名字指着谁（reach）。函数外的东西分三种：module——模块级的名字（顶层声明的变量、引入的名字）；global——既不是函数里声明的、也不是模块级的名字（globalThis 等全局对象）；
 *   param——这个函数自己的形参（调用方交进来的对象：engine、state…，函数返回之后还在调用方手里）。名字按所在处的作用域认（isLocalAt：从所在的函数一层层往外找到 fn 为止），
 *   里层回调的形参与模块级的名字重名，不会把外层对那个模块级名字的写入当成局部的。
 *   局部名指着函数外对象的写法照样算（origins 反复推到不再多）：const sink = CACHE、解构、取属性、三目、逻辑式、别名的别名、先声明后指向、形参的默认值 (…, sink = CACHE)；
 *   浅拷贝（{ ...STORE }、[...CACHE]、Object.assign({}, STORE)）另记 shallow：拷贝自己是新的，它里头的对象还是原来那些——往拷贝本身写不算，往它的属性所指的对象里写算。
 *   调函数得来的值、新建的对象不指着谁。
 * 违例（右边或参数沾了才算）：
 *   ① 给名字本身赋值（x = …）：x 不是函数里声明的名字（模块级变量、全局）。
 *   ② 给属性赋值（x.k = …、x.a.b = …）：x 指着 module / global / param 任一种。
 *   ③ 在对象上调方法：指着 module 的，任何方法都算（push、set、add…）；指着 param 的，只认常见的存入方法名（STORING）——形参对象上别的方法（如拼路径的 P.minds_since(id)）是用不是存；
 *      指着 global 的，隔一层以上（globalThis.H.push）或存入方法名才算（Math.max、JSON.stringify 这类不算）。
 *   ④ 内建的「写第一个实参」（Object.assign(target, …)、Reflect.set(target, …) 等）：target 指着函数外的对象。
 * 经返回值交给调用方（调度本来就要把该叫醒的人交出去）、当参数传给别的函数（含内核写者 writePath(state, …)）、形参对象上名字不在 STORING 里的方法，不在其列（登记在文件头的理论边界）。没有这个函数即空表。
 * @param {string} src @param {readonly string[]} words @param {string} fn @returns {string[]}
 */
function leaksOut(src, words, fn) {
  const nodes = nodesOf(src);
  const body = topFunctions(nodes).find(([name]) => name === fn)?.[1];
  if (body === undefined) return [];
  const self = body.parent;
  const inside = nodes.filter((n) => n !== self && up(n, (p) => p === self) !== null);
  /** 解构式里落下的各个名字。 @type {(p: any) => string[]} */
  const namesIn = (p) => (p === null || p === undefined ? [] : p.type === 'Identifier' ? [String(p.name)] : p.type === 'ObjectPattern' ? p.properties.flatMap((/** @type {any} */ q) => namesIn(q.type === 'RestElement' ? q.argument : q.value))
    : p.type === 'ArrayPattern' ? p.elements.flatMap(namesIn) : p.type === 'AssignmentPattern' ? namesIn(p.left) : p.type === 'RestElement' ? namesIn(p.argument) : []);
  // ---- 作用域：各函数自己声明了哪些名字（形参；函数体里不进更里层函数的变量、catch 形参、里层函数声明的名字）----
  const fnOf = (/** @type {any} */ n) => up(n.parent, isFn);
  /** @type {Map<any, Set<string>>} */
  const declared = new Map();
  const declare = (/** @type {any} */ f, /** @type {string[]} */ names) => { const known = declared.get(f) ?? new Set(); for (const name of names) known.add(name); declared.set(f, known); };
  for (const n of [self, ...inside]) {
    if (isFn(n)) {
      declare(n, n.params.flatMap(namesIn));
      if (n !== self && n.id !== null && n.id !== undefined) declare(n.type === 'FunctionDeclaration' ? fnOf(n) : n, namesIn(n.id));
    } else if (n.type === 'VariableDeclarator') declare(fnOf(n), namesIn(n.id));
    else if (n.type === 'CatchClause') declare(fnOf(n), namesIn(n.param));
  }
  /** name 在 at 处指的是哪个函数里声明的名字；不是 fn 里（含各层里层函数）声明的为 null。 @type {(name: string, at: any) => any} */
  const declaredBy = (name, at) => { for (let f = isFn(at) ? at : fnOf(at); f !== null; f = f === self ? null : fnOf(f)) if (declared.get(f)?.has(name) === true) return f; return null; };
  const moduleLevel = new Set(nodes.flatMap((n) => (n.type === 'VariableDeclarator' && up(n.parent, isFn) === null ? namesIn(n.id) : /^Import\w*Specifier$/.test(n.type) ? [String(n.local.name)] : [])));
  // ---- 沾了读口的名字 ----
  /** @type {Set<string>} */
  const tainted = new Set();
  const touches = (/** @type {any} */ n) => anyIn(n, (d) => d.type === 'Identifier' && (words.includes(d.name) || (isRef(d) && tainted.has(d.name))), true);
  for (let grew = true; grew;) {
    grew = false;
    for (const n of inside) {
      const fresh = n.type === 'VariableDeclarator' && n.init !== null && touches(n.init) ? namesIn(n.id)
        : n.type === 'AssignmentExpression' && n.left.type === 'Identifier' && declaredBy(n.left.name, n) !== null && touches(n.right) ? [String(n.left.name)]
          : isFn(n) && n.parent.type === 'CallExpression' && n.parent.arguments.includes(n) && touches(n.parent.callee) ? n.params.flatMap(namesIn) : [];
      for (const name of fresh) if (!tainted.has(name)) { tainted.add(name); grew = true; }
    }
  }
  // ---- 每个名字指着谁 ----
  /** 赋值目标、方法调用最里头的那个对象。 @type {(n: any) => any} */
  const rootOf = (n) => (n.type === 'MemberExpression' ? rootOf(n.object) : n.type === 'ChainExpression' ? rootOf(n.expression) : n);
  /** 从最里头的名字到这个式子隔了几层属性（x 为 0，x.a 为 1，x.a.b 为 2）。 @type {(n: any) => number} */
  const hops = (n) => (n.type === 'MemberExpression' ? 1 + hops(n.object) : n.type === 'ChainExpression' ? hops(n.expression) : 0);
  /** 一个式子若只是「指着某个已有的对象」（名字、取属性、三目、逻辑式、赋值式的右边、Object(x) 与 Object.freeze(x) 这类原样交回的），它最里头可能是哪些名字；别的交回空表。 @type {(n: any) => string[]} */
  const pointsAt = (n) => (n === null || n === undefined ? [] : n.type === 'Identifier' ? [String(n.name)] : n.type === 'MemberExpression' ? pointsAt(n.object) : n.type === 'ChainExpression' || n.type === 'ParenthesizedExpression' ? pointsAt(n.expression)
    : n.type === 'ConditionalExpression' ? [...pointsAt(n.consequent), ...pointsAt(n.alternate)] : n.type === 'LogicalExpression' ? [...pointsAt(n.left), ...pointsAt(n.right)] : n.type === 'AssignmentExpression' ? pointsAt(n.right)
      : n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 'Object' ? n.arguments.flatMap(pointsAt)
        : n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.type === 'Identifier' && n.callee.object.name === 'Object' && ['freeze', 'seal', 'preventExtensions'].includes(String(staticKey(n.callee))) ? n.arguments.flatMap(pointsAt) : []);
  /** 一个式子若是浅拷贝（{ ...x }、[...x]、Object.assign({}, x, …)），被拷的那些对象最里头的名字；不是浅拷贝交回空表。 @type {(n: any) => string[]} */
  const copiedFrom = (n) => (n === null || n === undefined ? [] : n.type === 'ObjectExpression' ? n.properties.flatMap((/** @type {any} */ p) => (p.type === 'SpreadElement' ? pointsAt(p.argument) : []))
    : n.type === 'ArrayExpression' ? n.elements.flatMap((/** @type {any} */ e) => (e !== null && e.type === 'SpreadElement' ? pointsAt(e.argument) : []))
      : n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.type === 'Identifier' && n.callee.object.name === 'Object' && staticKey(n.callee) === 'assign' ? n.arguments.slice(1).flatMap(pointsAt) : []);
  /** 局部名 → 它指着的函数外的各处（别名的别名一路推到头）。 @type {Map<string, Map<string, Reach>>} */
  const origins = new Map();
  /** name 在 at 处指着函数外的哪些对象：不是函数里声明的即它自己（module 或 global）；是 fn 自己的形参即调用方交进来的那个对象（param），外加它的默认值所指；别的局部名看 origins。 @type {(name: string, at: any) => Reach[]} */
  const reach = (name, at) => {
    const owner = declaredBy(name, at);
    if (owner === null) return [{ root: name, kind: moduleLevel.has(name) ? 'module' : 'global', shallow: false }];
    const aliased = [...(origins.get(name)?.values() ?? [])];
    return owner === self && self.params.flatMap(namesIn).includes(name) ? [{ root: name, kind: 'param', shallow: false }, ...aliased] : aliased;
  };
  /** 起名的各处：[落下的名字, 值, 所在节点]——变量声明、给局部名赋值、形参的默认值。 */
  const bindings = [self, ...inside].flatMap((n) => (n.type === 'VariableDeclarator' ? [[namesIn(n.id), n.init, n]] : n.type === 'AssignmentExpression' && n.left.type === 'Identifier' && declaredBy(n.left.name, n) !== null ? [[[String(n.left.name)], n.right, n]]
    : isFn(n) ? n.params.filter((/** @type {any} */ p) => p.type === 'AssignmentPattern').map((/** @type {any} */ p) => [namesIn(p.left), p.right, n.body]) : []));
  for (let grew = true; grew;) {
    grew = false;
    for (const [targets, value, at] of bindings) {
      const found = [...pointsAt(value).flatMap((name) => reach(name, at)), ...copiedFrom(value).flatMap((name) => reach(name, at).map((r) => ({ ...r, shallow: true })))];
      for (const target of targets) {
        const known = origins.get(target) ?? new Map();
        for (const r of found) { const key = `${r.kind}:${r.root}:${r.shallow}`; if (!known.has(key)) { known.set(key, r); grew = true; } }
        origins.set(target, known);
      }
    }
  }
  // ---- 违例 ----
  /** 往 target 这个式子所指的对象里写，写到了函数外的哪些处（浅拷贝的要隔一层以上才算写到原来的对象）。 @type {(target: any, at: any) => Reach[]} */
  const written = (target, at) => { const root = rootOf(target); return root.type !== 'Identifier' ? [] : reach(root.name, at).filter((r) => !r.shallow || hops(target) >= 1); };
  const hits = inside.filter((n) => {
    if (n.type === 'AssignmentExpression') {
      if (!touches(n.right)) return false;
      return n.left.type === 'Identifier' ? declaredBy(n.left.name, n) === null : n.left.type === 'MemberExpression' && written(n.left.object, n).length > 0;
    }
    if (n.type !== 'CallExpression' || n.callee.type !== 'MemberExpression') return false;
    const method = String(staticKey(n.callee));
    const builtin = n.callee.object.type === 'Identifier' ? Object(WRITES_FIRST_ARG)[n.callee.object.name] : undefined;
    if (Array.isArray(builtin) && builtin.includes(method) && declaredBy(n.callee.object.name, n) === null) return n.arguments.length > 1 && written(n.arguments[0], n).length > 0 && n.arguments.slice(1).some(touches);
    if (!n.arguments.some(touches)) return false;
    return written(n.callee.object, n).some((r) => r.kind === 'module' || STORING.includes(method) || (r.kind === 'global' && hops(n.callee.object) >= 1));
  });
  return [...new Set(hits.map((n) => Number(n.start)))].sort((a, b) => a - b).map((i) => lineAt(src, i));
}

/** 生命周期协议的参与者：内核的事务与调度两处，加规则层里向内核领了「阶段、打断、状况变化」入口的文件（按 import 现扫，不列名单）。 */
function lifecycleFiles() {
  const takes = /import \{[^}]*\b(PHASE|interruptActivity|acrossChange|registerInterruptWriter)\b[^}]*\} from/;
  return sources(SERVER).filter((f) => /kernel[\\/](transaction|scheduler)\.mjs$/.test(f) || takes.test(readFileSync(f, 'utf8')));
}

/** 名下各批货连同放在哪儿（账户、件数、落点），与人站的那一格：只随人做的事变，不随时间变。 */
/** 身体各条需要此刻的严重度（只读推算到此刻）。 */
const feeling = (g, id) => text(needCourses(g.engine, g.state, id, now(g)).map((c) => [c.row.id, c.s]));
/**
 * 被打断时东西对不对（李白 12-13 裁 A：做完的整件照实落袋，没做完的那一件不算）：打断事实没报做完几件的，手上一件不变（不白得、不白丢）；
 * 报了的，报的数不超过原本要的，而且真的落了账——手上的东西变了，或身体的需要变了（就着水源喝不经手上）。
 */
function settledRight(g, id, facts, held, felt, what) {
  const done = Number(facts.qty ?? facts.batches ?? 0);
  if (done === 0) {
    assert.deepEqual(totals(g, id), held, `${what}：打断时一件都没做完，不白得、不白丢东西`);
    return;
  }
  assert.ok(done >= 1 && done <= Number(facts.asked), `${what}：报的做完件数 ${done} 在 1 与原本要的 ${facts.asked} 之间`);
  assert.ok(text(totals(g, id)) !== text(held) || feeling(g, id) !== felt, `${what}：打断事实报做完了 ${done} 件，却什么都没落下`);
}

const deeds = (g, id) => text({
  at: cellOf(g, id),
  lots: accountsOf(g.engine, g.state, id).filter((a) => a.balance > 0).map((a) => [a.account, a.balance, lotSpot(g.engine, g.state, a.account)]).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1)),
});

/**
 * 这段时间里身体有没有哪一条需要比「干等着」更轻（吃了、喝了、睡了才会）：before 是事前各条需要的去向，minutes 是过了几分钟。
 * 干等着的话每条需要照醒着的速率涨（course.awake，每天，10⁸ 定点）；事后实际的比它低出一截（万分之一）才算。
 */
function relieved(g, id, before, minutes) {
  const after = new Map(needCourses(g.engine, g.state, id, now(g)).map((c) => [c.row.id, c.s]));
  return before.some((c) => after.has(c.row.id) && Number(after.get(c.row.id)) + 10000 < Number(c.s) + (Number(c.awake) * minutes) / 1440);
}

/** 要花时间的原语：向内核领了阶段（PHASE）的写者文件所登记的原语（state-owners 的 systems.*.primitiveWriter），加内核自带、参数是分钟数的原语。从登记与源码现扫。 */
function timedOps(engine) {
  const phased = new Set(sources(join(SERVER, 'rules')).filter((f) => /import \{[^}]*\bPHASE\b[^}]*\} from/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(SERVER.length).split('\\').join('/')));
  const systems = Object(Object(Object(engine.docData).owners).systems);
  const fromWriters = Object.values(systems).flatMap((sys) => {
    const w = Object(sys).primitiveWriter;
    return w !== undefined && phased.has(String(w.handler).split('#')[0]) ? w.ops : [];
  });
  const builtIn = [...engine.primitives.values()].filter((prim) => handlesOp(prim.op) && Object.hasOwn(Object(prim.required), 'minutes')).map((prim) => prim.op);
  return [...new Set([...fromWriters, ...builtIn])].sort();
}

/** 一口喝多少件：按世界数据里喝的速率要喝 2 分钟以上（rules.body.intake 的液体速率 0.3 千克每分钟、水 1 件 1 克 ⇒ 600 件 2 分钟），做到一半已经喝下了整件。 */
const SIP = 600;

/** 头一个做得成的提案：{proposal, result}；都不成为 null。 */
const firstOk = (attempt, proposals) => {
  for (const proposal of proposals) {
    const result = attempt(proposal);
    if (result.ok) return { proposal, result };
  }
  return null;
};

/** 走到本聚落一处取用设施跟前，随身容器装得下两件以上：{point, d, take}；没有为 null。 */
function atSource(g, who) {
  const { engine } = g;
  const org = governorOf(engine, g.state, String(placeOf(engine, g.state, who)))?.org;
  const points = (org === undefined ? [] : placesOf(engine, g.state, org)).filter((p) => dimOrNull(engine, g.state, 'place', p, 'accessStock') !== null);
  const fit = (point) => drawn(g, point).map((d) => ({ point, d, take: drawHere(engine, g.state, who, point, d) })).find((x) => x.take !== null && x.take.qty >= 2);
  for (const point of points) {
    const here = fit(point);
    if (here !== undefined) return here;
    if (!g.submitProposal({ effects: [{ op: 'walk', actor: who, place: point }] }).ok) continue;
    // 走过去了却不在那儿：这个世界里走路没落位，往下一处走也一样，不再一处处空走（情景凑不出，由调用的用例在自己的前提上红）。
    if (!inPlace(engine, g.state, cellOf(g, who), point)) return null;
    const there = fit(point);
    if (there !== undefined) return there;
  }
  return null;
}

/** 先让世界走 100 分钟、攒出一截身体亏空，再凑这个情景（睡、吃喝用）。 */
const indebted = (scene) => (/** @type {{g: any, who: string}} */ h, /** @type {(proposal: any) => any} */ attempt) => { ok(h.g.advance(100)); return scene(h, attempt); };

/**
 * 每个耗时原语在真实世界里怎么凑出来：(h, attempt) → {proposal, result, pieces?} 或 null。attempt(proposal) 是这一回的做法（到期一栏是玩家的真实入口，打断一栏是开始活动的入口），
 * 情景只管把人带到做得成的地方、备好东西、给出提案。地点、存量、配方、物品都从世界数据与被拒时给的事实里读。
 * 一件件（一批批）做的事开两件以上、工时不少于 2 分钟，并交回 pieces（开的件数；取用要开工后才知道打算取几件，交回 null）：打断一栏据此核「做完的整件真的落袋」。
 * 被打断后这个原语自己该落什么账，情景可登记 after({r 引起打断的那笔写入的结果, elapsed 已过分钟})，打断一栏在通用核对之后调。
 * 冲着身体亏空去的事（睡、吃喝）经 indebted 包一层：每回凑情景前先让世界走 100 分钟，攒出一截亏空，睡了、喝了才有东西可还（到期一栏据此核「身体轻了」）；
 * 别的原语不先空跑世界——世界被破坏后（如走路不落位、居民走不到头反复拿主意）空跑的那段会先把时间耗完，到不了该红的断言。
 * @type {Record<string, (h: {g: any, who: string}, attempt: (proposal: any) => any) => ({proposal: any, result: any, pieces?: number | null, after?: (cut: {r: any, elapsed: number}) => void} | null)>}
 */
const SCENES = {
  walk: ({ g, who }, attempt) => {
    const near = nearestAtLeast(g, who, 2);
    return near === undefined ? null : firstOk(attempt, [{ effects: [{ op: 'walk', actor: who, place: near.place }] }]);
  },
  sleep: indebted(({ g, who }, attempt) => {
    const got = firstOk(attempt, [{ effects: [{ op: 'sleep', actor: who }] }]);
    if (got === null) return null;
    const { engine } = g;
    // 睡着时会还的那条亏空（睡眠债）：入睡那一刻已结算到此刻，这就是睡前欠的。
    const row = engine.needs.rows.find((x) => x.asleep8 > 0n);
    const debt = () => Number(severityOf(engine, g.state, who, row.status)) / 1e8;
    const owed = debt();
    const need = g.views.metabolismOf(who).sleep.base;
    // 被弄醒之后：醒来这件事是睡眠的打断写者落的账——亏空结算到醒来这一刻（这段按睡着算），并发了睡眠状态结案的事件。
    const after = ({ r, elapsed }) => {
      const status = sleepStatus(g);
      const removed = String(Object(ruleValue(engine.docData, 'health', 'statusVerbs')).removed);
      assert.equal((r.events ?? []).filter((e) => e.verb === removed && Object(e.payload).subject === who && Object(e.payload).instance === status && Object(e.payload).at === now(g)).length, 1, 'sleep：被弄醒由打断写者落账，恰发一条睡眠状态结案事件');
      // 结算到醒来这一刻：两拍之间记在 needSettled；恰在整拍上的由整拍钩子结算，不另留记录。
      const tick = Number(ruleValue(engine.docData, 'health', 'tickMinutes'));
      assert.equal(g.state.needSettled?.[who], now(g) % tick === 0 ? undefined : now(g), 'sleep：亏空结算到醒来这一刻');
      // 手算（同生命周期用例 5）：睡着时睡眠债每天的净变化 =（日需睡眠 − 24）÷（日需睡眠 × 3），睡了 elapsed 分钟就还这么多，还到 0 为止。
      const want = Math.max(0, owed + (elapsed / 1440) * ((need - 24) / (3 * need)));
      assert.ok(Math.abs(debt() - want) < 1e-5, `sleep：睡眠债 ${debt()}，按睡着 ${elapsed} 分钟手算应为 ${want}（睡前 ${owed}）`);
    };
    return { ...got, after };
  }),
  time: ({ who }, attempt) => firstOk(attempt, [{ actor: who, effects: [{ op: 'time', minutes: 3 }] }]),
  take: ({ g, who }, attempt) => {
    const at = atSource(g, who);
    // 同一个取用原语，投入的分钟加倍：工时不少于 2 分钟，差一分钟做完时已经取到了一件以上。
    const got = at === null ? null : firstOk(attempt, [{ effects: [{ ...at.take.effect, effortMinutes: 2 * Number(at.take.effect.effortMinutes) }] }]);
    return got === null ? null : { ...got, pieces: null };
  },
  'ingest.stock': indebted(({ g, who }, attempt) => {
    const at = atSource(g, who);
    const got = at === null ? null : firstOk(attempt, drawn(g, at.point).map((d) => ({ effects: [{ op: 'ingest.stock', actor: who, place: at.point, stock: d.stock, qty: SIP }] })));
    return got === null ? null : { ...got, pieces: SIP };
  }),
  ingest: indebted(({ g, who }, attempt) => {
    // 先在取用设施打一点上身，再吃喝手上这批。
    const at = atSource(g, who);
    if (at === null || !g.submitProposal({ effects: [{ ...at.take.effect, maxQty: SIP }] }).ok) return null;
    // 喝刚打来的这种东西（手上别的货不算）：一口 SIP 件。
    const mine = accountsOf(g.engine, g.state, who).filter((a) => a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null && drawn(g, at.point).some((d) => d.product === a.resource));
    const got = firstOk(attempt, mine.map((a) => ({ effects: [{ op: 'ingest', actor: who, account: a.account, qty: SIP }] })));
    return got === null ? null : { ...got, pieces: SIP };
  }),
  stow: ({ g, who }, attempt) => {
    const entries = Object(Object(Object(g.engine.vocab).families).stow_direction).entries;
    const put = Object.keys(entries).sort().find((k) => Object(entries[k]).handler === 'put');
    const minutes = Number(Object(ruleValue(g.engine.docData, 'social', 'stow')).minutes);
    const mine = accountsOf(g.engine, g.state, who).filter((a) => a.balance > 0 && lotSpot(g.engine, g.state, a.account) === null);
    return firstOk(attempt, mine.map((a) => ({ effects: [{ op: 'stow', actor: who, account: a.account, qty: 1, direction: put }, { op: 'time', minutes }] })));
  },
  craft: ({ g, who }, attempt) => {
    const { engine } = g;
    const resources = Object.keys(Object(Object(Object(engine.vocab).families).resource).entries);
    // 缺什么料由被拒时给的事实说（物品与件数）：照它经账本补上（开局来源），再试。
    const grant = (item, qty) => {
      const resource = resources.find((r) => physicalItemOf(engine, r) === item);
      if (resource === undefined || !Number.isSafeInteger(qty) || qty < 1) return false;
      return tx(g, (t) => {
        const account = openAccount(engine, g.state, who, { kind: resource }, 'purpose_general', t);
        post(engine, g.state, { legs: [{ source: 'src_genesis', resource, qty }, { account, delta: qty }], reason: 'verb_grant' }, t);
      }).ok;
    };
    const tools = (place) => { try { return fixedToolsAt(engine, g.state, place); } catch { return []; } };
    for (const place of [...engine.bake.placeTree.parentOf.keys()].sort().filter((x) => tools(x).length > 0)) {
      if (!g.submitProposal({ effects: [{ op: 'move', subject: who, to: place }] }).ok) continue;
      // 此时此地有关的配方：可执行菜单里的，加上同一趟准入里被拒进「此刻做不了」的（如缺料，收口四）——只当选情景的来源，期望不从这里推。
      const view = g.menu(null);
      const recipes = [...new Set([...view.affordances.flatMap((a) => (Object.hasOwn(a.slots, 'recipe') ? a.slots.recipe : [])), ...view.unavailable.flatMap((u) => (Object.hasOwn(u.slots, 'recipe') ? [u.slots.recipe] : []))])];
      for (const recipe of recipes) {
        for (let round = 0; round < 8; round += 1) {
          const proposal = { effects: [{ op: 'craft', actor: who, recipe, batches: 2 }] };
          const result = attempt(proposal);
          if (result.ok) return { proposal, result, pieces: 2 };
          if (result.facts?.reason !== 'why_missing_input' || !grant(String(result.facts.item), Number(result.facts.want))) break;
        }
      }
    }
    return null;
  },
};

/** 常识矩阵的维度登记表：{id, title, run}。 */
const DIMENSIONS = [
  {
    id: 'scene-take',
    title: '眼前与取用准入是同一份余量：眼前列出的余量就是取用写者读到的；不在眼前的取用点动手取不到，被拒不花时间也不改眼前',
    run: async () => {
      const { g, who } = await openWorld(root('c6-scene-'));
      const { engine } = g;
      const stocked = (p) => drawn(g, p).some((d) => heapAvailable(engine, g.state, p, d) > 0n);
      const point = [...new Set(walkable(g, who))].sort().find(stocked);
      assert.ok(point !== undefined, '前提：走得到一处此刻取得出东西的取用点');
      ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: point }] }));
      const shown = () => g.menu(null).scene.sources;
      const rows = shown();
      assert.ok(rows.length > 0, '到了取用点就看得见余量');
      for (const s of rows) {
        const d = drawn(g, s.place).find((x) => x.stock === s.stock);
        assert.ok(d !== undefined, `眼前列出的 ${s.place} ${s.stock} 是那里真取得出的东西`);
        assert.equal(s.qty, String(heapAvailable(engine, g.state, s.place, d)), `眼前的余量与取用准入读到的是同一个数（${s.place} ${s.stock}）`);
      }
      // 不在眼前的取用点：按每种取法各试一次，都被拒，不花时间；拒因说得清（人不在那儿）。
      const seen = new Set(rows.map((s) => s.place));
      const here = cellOf(g, who);
      const elsewhere = [...engine.bake.placeTree.parentOf.keys()].sort().find((p) => !seen.has(p) && !inPlace(engine, g.state, here, p) && drawn(g, p).length > 0);
      assert.ok(elsewhere !== undefined, '前提：世界里另有一处不在眼前的取用点');
      const before = text(g.state.activities ?? {}) + now(g);
      const methods = Object.keys(Object(Object(Object(engine.vocab).families).hmethod).entries).sort();
      const replies = methods.map((method) => g.submitProposal({ effects: [{ op: 'take', actor: who, place: elsewhere, stock: drawn(g, elsewhere)[0].stock, method, effortMinutes: 1 }] }));
      for (const r of replies) assert.deepEqual([r.ok, r.advancedMinutes], [false, 0], text(r));
      assert.ok(replies.some((r) => r.facts?.reason === 'why_not_same_place'), `拒因里说了人不在那儿：${text(replies.map((r) => [r.code, r.facts?.reason]))}`);
      assert.equal(text(g.state.activities ?? {}) + now(g), before, '被拒不占人、不花时间');
      assert.deepEqual(shown(), rows, '被拒的取用不改眼前');
    },
  },
  {
    id: 'interrupt-clean',
    title: '菜单上每个要花时间的动作做到一半失去（或恢复）清醒：活动就此打断，不留活动记录，不白得白丢东西，没走到的不算到，账目守恒；发起被拒、当场做完的不占人不花时间',
    run: async () => {
      const { g, who } = await openWorld(root('c6-cut-'));
      const { engine } = g;
      ok(g.advance(100));
      const status = sleepStatus(g);
      /** @type {string[]} 跑到了的耗时原语 */
      const timedOps = [];
      const outcomes = { timed: 0, instant: 0, refused: 0, waits: 0 };
      for (const act of g.menu(null).affordances.map((a) => a.act)) {
        const entry = g.menu(null).affordances.find((a) => a.act === act);
        const intent = entry === undefined ? null : firstIntent(entry);
        /** @type {any} */
        const plan = intent === null ? { ok: false } : engine.resolveIntent(g.state, intent);
        if (!plan.ok) continue;
        // 只让时间过去的事（等待）不占人，但同样不能在人做不了主之后空转：它的停止判据与打断读同一个谓词，失去清醒即该停，恢复原样即不停。
        if (plan.proposal.actor === undefined && plan.proposal.effects.length > 0 && plan.proposal.effects.every((e) => handlesOp(String(e.op)) && Object.hasOwn(e, 'minutes'))) {
          outcomes.waits += 1;
          assert.equal(typeof plan.stopWhen, 'function', `${act}：等待带着停止判据`);
          assert.equal(plan.stopWhen(g.state, now(g)), false, `${act}：人好好的，不停`);
          ok(tx(g, (t) => addStatus(engine, g.state, who, status, status, t, now(g))));
          const planned = plan.proposal.effects.reduce((n, e) => n + Number(e.minutes), 0);
          assert.deepEqual(plan.stopWhen(g.state, now(g)), { cause: status, planned }, `${act}：失去清醒，该停表，并说出原因与原本要等的分钟`);
          ok(tx(g, (t) => removeStatus(engine, g.state, who, status, t)));
          assert.equal(plan.stopWhen(g.state, now(g)), false, `${act}：恢复清醒，不停`);
          continue;
        }
        // 其余只看由这个人亲手做的事。
        if (plan.proposal.actor !== who) continue;
        const start = now(g);
        const from = cellOf(g, who);
        const started = startActivity(engine, g.state, plan.proposal, who);
        if (!started.ok || started.minutes === 0) {
          outcomes[started.ok ? 'instant' : 'refused'] += 1;
          assert.equal(g.state.activities?.[who], undefined, `${act}：被拒或当场做完的不占人`);
          assert.equal(now(g), start, `${act}：被拒或当场做完的不花时间`);
          continue;
        }
        outcomes.timed += 1;
        timedOps.push(...plan.proposal.effects.map((e) => String(e.op)));
        assert.equal(g.state.activities[who].due, start + started.minutes, `${act}：占着人直到做完`);
        if (started.minutes > 1) ok(g.advance(1));
        const elapsed = now(g) - start;
        // 做不下去的那一刻：清醒的人失去清醒，睡着的人被弄醒（同一条状态行，方向相反）。
        const up = awake(engine, g.state, who).ok;
        const held = totals(g, who);
        const felt = feeling(g, who);
        const r = tx(g, (t) => (up ? addStatus(engine, g.state, who, status, status, t, now(g)) : removeStatus(engine, g.state, who, status, t)));
        ok(r);
        assert.equal(r.ended.length, 1, `${act}：这笔写入里恰打断一件活动`);
        const [cut] = r.ended;
        assert.deepEqual([cut.actor, cut.code, cut.facts.elapsed, cut.facts.planned, typeof cut.facts.cause], [who, 'E-ACT-CAPACITY', elapsed, started.minutes, 'string'], `${act}：带原因、已过分钟与原定分钟`);
        assert.equal(g.state.activities?.[who], undefined, `${act}：不留活动记录`);
        settledRight(g, who, cut.facts, held, felt, act);
        for (const e of plan.proposal.effects) {
          if (typeof e.place === 'string' && !inPlace(engine, g.state, from, e.place)) assert.equal(inPlace(engine, g.state, cellOf(g, who), e.place), false, `${act}：没走到 ${e.place} 的不算到`);
        }
        assert.deepEqual(conservationCheck(engine, g.state), [], `${act}：账目守恒`);
        if (up) ok(tx(g, (t) => removeStatus(engine, g.state, who, status, t)));
        assert.equal(awake(engine, g.state, who).ok, true, `${act}：醒过来接着试下一个`);
      }
      assert.ok(outcomes.timed > 0, `菜单里至少有一个要花时间的动作被跑到（${text(outcomes)}）`);
      assert.ok(outcomes.waits > 0, `菜单里的等待被跑到（${text(outcomes)}）`);
      assert.ok(timedOps.length > 0, '菜单里跑到了要花时间的原语');
    },
  },
  {
    id: 'save-load',
    title: '有人的活动进行到一半时存档再读档：进行中的活动与给玩家的投影逐项一致；读档后接着推进，与不存读一口气推进的世界内容相同',
    run: async () => {
      const dir = root('c6-save-');
      const { g } = await openWorld(dir);
      ok(g.advance(700));
      const doing = Object.values(g.state.activities ?? {});
      assert.ok(doing.length > 0, '前提：此刻有人的活动正进行到一半');
      const saved = saveSlot(g, 0);
      const back = replay_apply(loadSlot(saved, { saveRoot: dir }));
      assert.equal(back.saveDigest, saved.saveDigest);
      assert.equal(sorted(back.state.activities), sorted(g.state.activities), '进行中的活动（连同随活动存着的进行中数据）逐项一致');
      assert.equal(sorted(back.menu(null)), sorted(g.menu(null)), '给玩家的投影逐项一致');
      ok(g.advance(300));
      ok(back.advance(300));
      assert.equal(sorted(back.state), sorted(g.state), '读档后接着推进，与不存读的世界相同');
    },
  },
  {
    id: 'same-entry',
    title: '玩家与居民同一条路：同一个原语经同一个入口开始，同一笔写入里同样被打断，不清醒时谁都开始不了新的事；生命周期各处不认是不是玩家',
    run: async () => {
      const { g, who, residents } = await openWorld(root('c6-same-'));
      const { engine } = g;
      const status = sleepStatus(g);
      const idle = residents.find((id) => g.state.activities?.[id] === undefined && awake(engine, g.state, id).ok && (farthest(g, id)?.planned ?? 0) >= 2);
      assert.ok(idle !== undefined && (farthest(g, who)?.planned ?? 0) >= 2, '前提：玩家与一位闲着的居民各有一处要走 2 分钟以上');
      const pair = [who, idle].map((id) => ({ id, ...farthest(g, id) }));
      const started = pair.map((p) => startActivity(engine, g.state, { effects: [{ op: 'walk', actor: p.id, place: p.place }] }, p.id));
      for (const s of started) ok(s);
      ok(g.advance(1));
      const r = tx(g, (t) => { for (const p of pair) addStatus(engine, g.state, p.id, status, status, t, now(g)); });
      ok(r);
      assert.deepEqual(r.ended.map((e) => [e.actor, e.code, e.facts.cause, e.facts.elapsed]), pair.map((p) => [p.id, 'E-ACT-CAPACITY', status, 1]), '两个人在同一笔写入里同样被打断');
      assert.deepEqual(r.ended.map((e) => e.facts.planned), started.map((s) => s.minutes));
      for (const p of pair) {
        assert.equal(g.state.activities?.[p.id], undefined);
        assert.equal(inPlace(engine, g.state, cellOf(g, p.id), p.place), false, '没走到的不算到');
      }
      // 不清醒时：玩家提交动作被拒、不花时间；居民过了半个钟头也没开始任何事、没挪地方。
      const refused = g.submitProposal({ effects: [{ op: 'walk', actor: who, place: pair[0].place }] });
      assert.deepEqual([refused.ok, refused.code, refused.advancedMinutes], [false, 'E-ACT-CAPACITY', 0]);
      const lying = cellOf(g, pair[1].id);
      ok(g.advance(30));
      assert.equal(g.state.activities?.[pair[1].id], undefined, '不清醒的居民同样开始不了新的事');
      assert.equal(sameCell(cellOf(g, pair[1].id), lying), true);
      // 生命周期各处的源码里不出现任何「是不是玩家」的判断。
      const files = lifecycleFiles();
      assert.ok(files.length > 2, `前提：扫到了生命周期协议的参与者（${files.length} 个文件）`);
      for (const f of files) assert.equal(/controlledByPlayer|isAvatar|isPlayer/.test(readFileSync(f, 'utf8')), false, `${f} 里出现了玩家身份判断`);
    },
  },
  {
    id: 'one-reader',
    title: '规则层不读活动记录去猜自己是开工还是到期：活动记录的各项只有内核读写，规则层问「在不在忙、忙到几时、在做什么」只经内核的一个读口；也不拿到期时刻比早晚另判忙不忙',
    run: async () => {
      const files = sources(join(SERVER, 'rules'));
      assert.ok(files.length > 0, '前提：扫到了规则层的源码');
      const peeking = files.filter((f) => /\bactivities_[a-z]+\b/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(SERVER.length));
      assert.deepEqual(peeking, [], '这些规则层文件直接碰了活动记录的路径');
      // 「是不是正忙」只问内核的 isBusy（kernel/transaction.mjs）：规则层不拿 activityOf 交回的到期时刻比早晚，另判一套「到点了、只是没收尾的不算忙」。
      // 到期时刻只许原样交出去当时刻用（定下一次拿主意、单子留到几时）。先核这把尺子自己量得出：点号与方括号各种写法都认得，原样交出去的、与到期时刻无关的不误伤。
      const judging = [
        'const free = (o) => !inTalk.has(o.maker) && (!isBusy(engine, state, o.maker) || Number(activityOf(engine, state, o.maker)?.due) <= at);',
        'const due = activityOf(engine, state, id)?.due;\nif (due > at) return [];',
        'const { due } = activityOf(engine, state, id) ?? {};\nreturn at < due;',
        'const act = activityOf(engine, state, id);\nconst busy = act !== null && act.due > at;',
        // 方括号取 due（PR #146 R8）：直接比、存成名字再比、整份活动存下来再用方括号取、解构时键带引号。
        "const free = (o) => Number(activityOf(engine, state, o.maker)?.['due']) <= at;",
        'const due = activityOf(engine, state, id)["due"];\nif (due > at) return [];',
        "const act = activityOf(engine, state, id);\nconst busy = act !== null && act['due'] > at;",
        'const act = activityOf(engine, state, id);\nconst late = act?.["due"] < at;',
        "const { 'due': till } = activityOf(engine, state, id) ?? {};\nreturn at < till;",
      ];
      for (const src of judging) assert.equal(dueJudged(src).length, 1, `前提：这种拿到期时刻比早晚的写法扫得出：${src}`);
      const passing = [
        'trade(activityOf(engine, state, id)?.due ?? at);',
        'const expires = activityOf(engine, state, id)?.due ?? at;\nreconcile(expires);\nif (n < 2) return;',
        // 方括号取出来原样交出去的同样不算；与 due 无关的方括号取值、别的名字带方括号比大小也不误伤。
        "trade(activityOf(engine, state, id)?.['due'] ?? at);",
        'const expires = activityOf(engine, state, id)?.["due"] ?? at;\nreconcile(expires);\nif (n < 2) return;',
        "const act = activityOf(engine, state, id);\nconst many = act['effects'].length > 1;",
      ];
      for (const src of passing) assert.deepEqual(dueJudged(src), [], `前提：原样交出去当时刻用的不算：${src}`);
      // 换着法子绕这把尺子的写法（PR #151 盲审）：按语法树认，绕不过去。每行 [写法, 该扫出几处, 说明]。样例里的模块路径故意不写成相对路径（这是拿来扫的文本，不是本文件的引入）。
      /** @type {Array<[string, number, string]>} */
      const dodging = [
        ["import { activityOf as peek } from 'kernel/transaction.mjs';\nconst busy = Number(peek(engine, state, id)?.due) > at;", 2, '读口改了名字引入（引入一处、改名后照样认出的比较一处）'],
        ["import * as kernel from 'kernel/transaction.mjs';\nconst late = kernel.activityOf(engine, state, id).due < at;", 2, '内核事务模块当命名空间引入（引入一处、经命名空间调读口的比较一处）'],
        ["import * as kernel from 'kernel/transaction.mjs';\nconst read = kernel['activity' + 'Of'];\nconst late = read(engine, state, id).due < at;", 1, '命名空间上拿算出来的键取读口（命名空间引入本身就不许）'],
        ["const kernel = await import('kernel/transaction.mjs');", 1, '动态引入内核事务模块'],
        ['const peek = activityOf;\nconst late = peek(engine, state, id).due < at;', 2, '把读口另存成别的名字（另存一处、改名后照样认出的比较一处）'],
        ['const act = activityOf(engine, state, id);\nconst late = act[key] < at;', 1, '拿算出来的键取活动记录的项'],
        ["const late = activityOf(engine, state, id)?.['du' + 'e'] < at;", 1, '拿拼出来的键直接取'],
        ['const { [key]: till } = activityOf(engine, state, id) ?? {};\nreturn at < till;', 1, '解构时拿算出来的键'],
        ['const act = activityOf(engine, state, id);\nconst { due } = act;\nreturn due <= at;', 1, '整份存下来再解构出 due'],
        ['const late = Object(activityOf(engine, state, id)).due < at;', 1, '包一层 Object() 再取'],
        ['const till = (id) => activityOf(engine, state, id)?.due;\nconst free = till(who) <= at;', 1, '写成一个交回到期时刻的函数再比'],
        ['function inner(engine, state, id, at) {\n  const act = activityOf(engine, state, id);\n  return act.due > at;\n}\nconst act = { due: 1 };', 1, '函数里起的名字在函数里认'],
        // R3：Reflect.get 取、交回整份记录的函数。
        ["const late = Reflect.get(activityOf(engine, state, id), 'due') <= at;", 1, 'Reflect.get 取 due 直接比'],
        ["const act = activityOf(engine, state, id);\nconst till = Reflect.get(act, 'due');\nif (till > at) return [];", 1, 'Reflect.get 取出来存成名字再比'],
        ['const act = activityOf(engine, state, id);\nconst late = Reflect.get(act, key) < at;', 1, 'Reflect.get 拿算出来的键取活动记录的项'],
        ['const rec = (id) => activityOf(engine, state, id);\nconst late = rec(who)?.due <= at;', 1, '写成一个交回整份记录的函数再取 due 比'],
      ];
      for (const [src, count, why] of dodging) assert.equal(dueJudged(src).length, count, `前提：${why}——扫得出 ${count} 处：${src} → ${text(dueJudged(src))}`);
      const harmless = [
        // 照原名具名引入、别的名字改名引入、别的模块当命名空间引入、与活动记录无关的算出来的键、与读口无关的 due：都不误伤。
        "import { activityOf, isBusy as busy } from 'kernel/transaction.mjs';\nconst doing = activityOf(engine, state, id)?.effects ?? [];\nconst idle = !busy(engine, state, id);",
        "import * as path from 'node:path';\nconst many = list[i] > 1;",
        'const act = activityOf(engine, state, id);\nconst first = act.effects[0];\nconst slow = act.effects[i].minutes > 1;',
        'const due = row.due;\nif (due > at) return [];',
        'function inner(engine, state, id) {\n  const due = activityOf(engine, state, id)?.due;\n  return due ?? null;\n}\nfunction other(due, at) {\n  return due > at;\n}',
      ];
      for (const src of harmless) assert.deepEqual(dueJudged(src), [], `前提：不相干的写法不误伤：${src}`);
      assert.deepEqual(dueJudged("const doing = Reflect.get(activityOf(engine, state, id) ?? {}, 'effects') ?? [];\nconst many = doing.length > 1;\nconst size = Reflect.get(list, i) > 1;"), [], '前提：Reflect.get 取别的项、在别的对象上取，不误伤');
      // 登记在文件头的静态门禁理论边界：这几种此刻扫不出（跨函数传参、不用比较号的等价改写、运行期才拼出的代码）。哪天扫得出了，把它挪进上面的正例。
      const beyond = [
        'const late = (rec, at) => rec.due <= at;\nconst busy = late(activityOf(engine, state, id), at);',
        'const due = activityOf(engine, state, id)?.due;\nconst free = Math.max(due, at) === at;',
        'const late = eval("activityOf(engine, state, id).due <= at");',
      ];
      for (const src of beyond) assert.deepEqual(dueJudged(src), [], `登记在案的理论边界（此刻扫不出）：${src}`);
      const second = files.flatMap((f) => dueJudged(readFileSync(f, 'utf8')).map((s) => `${f.slice(SERVER.length)}: ${s}`));
      assert.deepEqual(second, [], '这些规则层语句拿活动的到期时刻比早晚（正忙的第二套判法）');
    },
  },
  {
    id: 'menu-admits',
    title: '菜单即准入：菜单列出的每一条动作，各槽候选经级联放行的全部组合（各数取默认量），在同一状态下逐组收窄、逐组问准入都过，问完状态原样；每个槽的每个候选至少真开工一次也都被接受；数值槽的上下限里属准入承诺的（没有随候选变的默认量的下限、读规则表的真实上限）必过准入，属结构边界的要么接要么由内核干净地拒——在住处、走到取用点跟前、过了两个钟头之后各核一遍',
    run: async () => {
      const { g, who } = await openWorld(root('c6-admit-'));
      const { engine } = g;
      /** 语言包里这条拒因有没有说法（页面按拒因代号查它）。 */
      const labels = JSON.parse(readFileSync(new URL('../../world/i18n/labels.zh.json', import.meta.url), 'utf8'));
      const said = (/** @type {unknown} */ reason) => typeof reason === 'string' && typeof labels[reason]?.label === 'string' && labels[reason].label.length > 0;
      /**
       * 此刻菜单上每一条、每一组候选都开得了工。每条动作的全部组合（allIntents）逐组过两关：意图收窄（engine.resolveIntent）被接受；
       * 带行动者的再问内核的提案准入（admitProposal：与开工同一份写入试写一遍后整笔撤回）不拒。全部问完本局状态一字不变。
       * 另挑一组覆盖组合——每个槽的每个候选至少出现一次，头一组默认组合必在内——在本局状态的副本上真开工（startActivity，写入照实提交），都被接受。
       * 返回核了几条动作。
       */
      const admitted = (/** @type {string} */ label) => {
        const list = g.menu(null).affordances;
        assert.ok(list.length > 0, `${label}：菜单是空的`);
        const before = sorted(g.state);
        const digest = saveDigest(engine, g.state, g.logBook);
        let combos = 0;
        let edges = 0;
        /** @type {string[]} */
        const wrong = [];
        for (const a of list) {
          const intents = allIntents(a);
          assert.ok(intents.length > 0, `${label}：菜单列出的 ${a.act} 凑不出一组候选`);
          assert.deepEqual(intents[0], firstIntent(a), `${label}：${a.act} 的头一组就是各槽头一个放行候选的默认组合`);
          combos += intents.length;
          /** 还没真开工核过的（槽, 候选）。 */
          const uncovered = new Set(Object.entries(a.slots).flatMap(([name, options]) => /** @type {unknown[]} */ (options).map((_c, i) => `${name}:${i}`)));
          for (const intent of intents) {
            /** @type {any} */
            const plan = engine.resolveIntent(g.state, { ...intent, actor: who });
            assert.equal(plan.ok, true, `${label}：菜单列出的 ${a.act} ${text(intent)} 收窄即被拒 ${text(plan)}`);
            // 只是等时间过去的提案不带行动者（不占活动），没有开工这一步。
            if (typeof plan.proposal.actor !== 'string') continue;
            assert.doesNotThrow(() => admitProposal(engine, g.state, plan.proposal, who), `${label}：菜单列出的 ${a.act} ${text(intent)} 问准入被拒`);
            const fresh = Object.entries(intent.slots).map(([name, i]) => `${name}:${i}`).filter((k) => uncovered.has(k));
            if (fresh.length === 0 && intent !== intents[0]) continue;
            for (const k of fresh) uncovered.delete(k);
            const started = startActivity(engine, structuredClone(g.state), plan.proposal, who);
            assert.equal(started.ok, true, `${label}：菜单列出的 ${a.act} ${text(intent)} 点下去被写者拒：${started.code} ${text(started.facts ?? {})}`);
          }
          // 数值槽的两头（头一组默认组合下，别的数取默认量）：哪些是准入承诺、哪些只是槽的结构边界，按菜单数据分（见文件头）。
          // 承诺的必过准入；结构边界要么接、要么由内核干净地拒（内核登记的错误码、码与拒因在语言包里都有说法、必带拒因；不是崩溃）。都经准入试写，不拷世界；问完状态与存档摘要原样（下面统一核）。
          for (const [name, range] of Object.entries(a.numbers)) {
            for (const edge of ['min', 'max']) {
              const value = Number(Object(range)[edge]);
              const promised = edge === 'min' ? a.suggest?.[name] === undefined : value < Number.MAX_SAFE_INTEGER;
              const probe = { ...intents[0], numbers: { ...intents[0].numbers, [name]: value } };
              /** @type {any} */
              const plan = engine.resolveIntent(g.state, { ...probe, actor: who });
              const at = `${label}：${a.act} 的 ${name} 取${edge === 'min' ? '下限' : '上限'} ${value}（${promised ? '准入承诺' : '结构边界'}）`;
              edges += 1;
              /** 问准入：过了为 null，被拒交回抛出的错误。 @type {any} */
              let refusal = null;
              if (plan.ok === true && typeof plan.proposal.actor === 'string') { try { admitProposal(engine, g.state, plan.proposal, who); } catch (e) { refusal = e; } }
              if (promised) {
                if (plan.ok !== true) wrong.push(`${at}：收窄即被拒 ${text(plan)}`);
                else if (refusal !== null) wrong.push(`${at}：问准入被拒 ${String(refusal)}`);
                continue;
              }
              // 结构边界被拒要拒得干净，逐项核：是内核登记的错误码（不是崩溃）、这个码在语言包里有说法；上限下限被拒都必须带拒因、拒因在语言包里有说法（玩家把数调到头，得看得懂为什么不行）。
              const code = plan.ok !== true ? String(plan.code) : refusal === null ? null : String(Object(refusal).code);
              const reason = plan.ok !== true ? plan.facts?.reason : Object(refusal).fields?.reason;
              const shown = plan.ok !== true ? text(plan) : String(refusal);
              if (code === null) continue;
              if (!REGISTERED_CODES.has(code)) wrong.push(`${at}：被拒得不干净（不是内核登记的错误码）：${shown}`);
              else if (!said(code)) wrong.push(`${at}：错误码 ${code} 在语言包里没有说法：${shown}`);
              else if (reason === undefined) wrong.push(`${at}：被拒却没带拒因：${shown}`);
              else if (!said(reason)) wrong.push(`${at}：拒因 ${text(reason)} 在语言包里没有说法：${shown}`);
            }
          }
        }
        assert.equal(sorted(g.state), before, `${label}：问完准入，本局状态一字不变`);
        assert.equal(saveDigest(engine, g.state, g.logBook), digest, `${label}：问完准入，存档摘要一字不变`);
        assert.ok(edges > 0, `${label}：核到了数值槽的上下限（${edges} 处）`);
        assert.deepEqual(wrong, [], `${label}：数值槽的上下限有不合的（一次列全）`);
        assert.ok(combos > list.length, `${label}：核到的组合（${combos}）多于动作条数（${list.length}）——不是只核了头一组`);
        return list.length;
      };
      const atHome = admitted('住处');
      const stocked = (/** @type {string} */ p) => drawn(g, p).some((d) => heapAvailable(engine, g.state, p, d) > 0n);
      const point = [...new Set(walkable(g, who))].sort().find(stocked);
      assert.ok(point !== undefined, '前提：走得到一处此刻取得出东西的取用点');
      ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: point }] }));
      const atPoint = admitted('取用点跟前');
      ok(g.advance(120));
      const later = admitted('过了两个钟头');
      assert.ok(atHome > 1 && atPoint > 1 && later > 1, `三处各核到了不止一条动作（${atHome}、${atPoint}、${later}）`);
    },
  },
  {
    id: 'no-omniscience',
    title: '无全知泄露：要约账簿的全局读口除定义文件外全仓零引用，听达读口除定义文件外只许 mind.mjs 的调度函数（decidersAt 函数体内）用、且不许存到函数外头；居民的决策层（mind、work-mind、trade-mind）不直读账簿，玩家身份只许排停表时刻用（nextDecisionAt 函数体内）；扫描器自带正反样例',
    run: async () => {
      /** 要约账簿的全局读口（economy/offers.mjs）：决策层一概不许碰。 */
      const BOOK = ['openBook', 'liveOffers', 'liveIndex', 'offerOrNull'];
      /** 当面的话听到了没有的全局读口：只许调度（谁该被叫醒）用。 */
      const HEARD = ['counterHeard'];
      const IDENTITY = ['controlledByPlayer', 'isAvatar', 'isPlayer'];
      // ---- 扫描器自测：函数体边界取得对，越界的写法抓得到，许可范围里的不误伤 ----
      const sample = [
        // 样例里的模块路径故意不写成相对路径（不以点开头）：这是一段拿来扫的文本，不是本文件真的引入。
        "import { counterHeard, nextHearing } from 'rules/economy/offers.mjs';",
        "import { controlledByPlayer } from 'rules/social/control.mjs';",
        'export function decide(engine, state, id, at) {',
        '  return pick(engine, state, id, at);',
        '}',
        'export function nextDecisionAt(engine, state) {',
        '  const hear = nextHearing(engine, state, now, (who) => known(who) || controlledByPlayer(engine, state, who));',
        '  return hear === null ? wake : Math.min(wake, hear);',
        '}',
        '// counterHeard 与 controlledByPlayer 在注释里提到不算',
        'export function decidersAt(engine, state, at, ended) {',
        '  const spoken = counterHeard(engine, state, at).flatMap((o) => (o.counterparty !== null ? [o.counterparty] : []));',
        '  return [...new Set([...ended, ...spoken])].sort();',
        '}',
      ].join('\n');
      assert.deepEqual(strayUses(sample, HEARD, ['import', 'decidersAt']), [], '样例：听达读口只在 import 行与调度函数体里，不算越界');
      assert.deepEqual(strayUses(sample, IDENTITY, ['import', 'nextDecisionAt']), [], '样例：玩家身份只在 import 行与排时刻的函数体里，不算越界');
      assert.deepEqual(strayUses(sample, BOOK), [], '样例：没碰账簿的全局读口');
      const inDecide = sample.replace('  return pick(engine, state, id, at);', '  return pick(engine, state, id, counterHeard(engine, state, at).length);');
      assert.deepEqual(strayUses(inDecide, HEARD, ['import', 'decidersAt']), ['return pick(engine, state, id, counterHeard(engine, state, at).length);'], '反例：decide 里读听达读口，抓得到，指到那一行');
      const afterBody = `${sample}\nfunction later(engine, state, at) {\n  return counterHeard(engine, state, at).length > 0 && controlledByPlayer(engine, state, self);\n}`;
      assert.equal(strayUses(afterBody, HEARD, ['import', 'decidersAt']).length, 1, '反例：许可的函数体结束之后（另一个函数里）再读，抓得到');
      assert.equal(strayUses(afterBody, IDENTITY, ['import', 'nextDecisionAt']).length, 1, '反例：排时刻的函数体之外判玩家身份，抓得到');
      assert.equal(strayUses(sample, HEARD, ['decidersAt']).length, 1, '反例：没给 import 这块许可时，import 行也算');
      assert.equal(strayUses(sample, HEARD, ['import', 'noSuchFunction']).length, 1, '反例：许可的函数不存在时不放行（函数体里那一处照抓）');
      assert.equal(strayUses(sample, IDENTITY, ['import', 'decidersAt']).length, 1, '反例：许可给错了函数（身份判断在另一个函数体里），照抓');
      assert.equal(strayUses("const o = offerOrNull(engine, state, id);\nconst all = openBook(engine, state).filter((x) => liveOffers(engine, state, at).includes(x));", BOOK).length, 3, '反例：账簿的全局读口出现几处抓几处');
      assert.deepEqual(strayUses('const openBooks = 1;\nconst myOfferOrNull = 2;', BOOK), [], '只是名字里含这几个字的别的标识符不误伤');
      // 换着法子绕「按名字认」的写法（PR #151 盲审）：改名引入、命名空间引入、拿算出来的键取、动态引入、嵌在别的函数里冒名的许可函数——都抓得到；不相干的同类写法不误伤。
      const importLine = "import { counterHeard, nextHearing } from 'rules/economy/offers.mjs';";
      const aliasLine = "import { counterHeard as h, nextHearing } from 'rules/economy/offers.mjs';";
      const aliased = sample.replace(importLine, aliasLine).replace('  return pick(engine, state, id, at);', '  return pick(engine, state, id, h(engine, state, at).length);');
      assert.notEqual(aliased, sample, '前提：样例换成了改名引入');
      assert.deepEqual(strayUses(aliased, HEARD, ['import', 'decidersAt']), [aliasLine, 'return pick(engine, state, id, h(engine, state, at).length);'], '反例：听达读口改了名字引入，再在 decide 里用改成的名字调——引入那一行与调用那一行都抓得到');
      assert.deepEqual(strayUses(sample.replace(importLine, aliasLine), HEARD, ['import', 'decidersAt']), [aliasLine], '反例：改名引入本身就不许（哪怕改成的名字没在许可范围外用）');
      assert.deepEqual(strayUses(sample.replace(importLine, "import { counterHeard, nextHearing as soon } from 'rules/economy/offers.mjs';").replace('nextHearing(engine', 'soon(engine'), HEARD, ['import', 'decidersAt']), [], '不相干的名字改名引入不误伤');
      const spaced = [
        "import * as book from 'rules/economy/offers.mjs';",
        'export function decide(engine, state, key) {',
        "  const all = book['open' + 'Book'](engine, state);",
        '  const one = book[key];',
        '  return all.length + one;',
        '}',
      ].join('\n');
      assert.deepEqual(strayUses(spaced, BOOK), ["import * as book from 'rules/economy/offers.mjs';", "const all = book['open' + 'Book'](engine, state);", 'const one = book[key];'], '反例：整个模块当命名空间引入、再拿拼出来的键取读口——引入那一行与两处取值都抓得到（词本身一次也没出现）');
      assert.deepEqual(strayUses("import * as book from 'rules/economy/offers.mjs';\nconst all = book.openBook(engine, state);\nconst one = book['offerOrNull'](engine, state, id);", BOOK),
        ["import * as book from 'rules/economy/offers.mjs';", 'const all = book.openBook(engine, state);', "const one = book['offerOrNull'](engine, state, id);"], '反例：命名空间上点号取、拿字符串当键取，都抓得到');
      assert.deepEqual(strayUses("const book = await import('rules/economy/offers.mjs');", BOOK), ["const book = await import('rules/economy/offers.mjs');"], '反例：动态引入抓得到');
      assert.deepEqual(strayUses('const row = table[key];\nconst next = list[i + 1];\nconst name = `open ${kind} book`;', BOOK), [], '普通对象上拿算出来的键取值、不含这几个词的模板文本不误伤');
      const nested = `${sample}\nexport function act(engine, state, at) {\n  function decidersAt() {\n    return counterHeard(engine, state, at);\n  }\n  return decidersAt().length;\n}`;
      assert.deepEqual(strayUses(nested, HEARD, ['import', 'decidersAt']), ['return counterHeard(engine, state, at);'], '反例：嵌在别的函数里、冒用许可函数名字的函数不算许可范围');
      // ---- 自测：只认「定义这些名字的模块」的那一档（扫全仓用）----
      const OFFERS_HOME = /(?:^|\/)offers\.mjs$/;
      const middle = "import { offerOrNull } from 'rules/economy/offers.mjs';\nexport const peekOffer = (engine, state, id) => offerOrNull(engine, state, id);";
      assert.deepEqual(strayUses(middle, BOOK, [], OFFERS_HOME), ["import { offerOrNull } from 'rules/economy/offers.mjs';", 'export const peekOffer = (engine, state, id) => offerOrNull(engine, state, id);'], '反例：中间模块引入账簿读口、换个名字转手导出——引入与调用两行都抓得到');
      assert.deepEqual(strayUses("export { openBook as everyOffer } from 'rules/economy/offers.mjs';", BOOK, [], OFFERS_HOME), ["export { openBook as everyOffer } from 'rules/economy/offers.mjs';"], '反例：中间模块改名转手导出，抓得到');
      assert.deepEqual(strayUses("export * from 'rules/economy/offers.mjs';", BOOK, [], OFFERS_HOME), ["export * from 'rules/economy/offers.mjs';"], '反例：中间模块把要约模块整个转手导出，抓得到');
      assert.deepEqual(strayUses("import * as o from 'rules/economy/offers.mjs';\nexport const post = (engine, state, q, tx) => o.postOffer(engine, state, q, tx);", BOOK, [], OFFERS_HOME), ["import * as o from 'rules/economy/offers.mjs';"], '反例：把要约模块整个当命名空间引入，哪怕眼下只用了别的导出，也抓得到');
      assert.deepEqual(strayUses("const o = await import(where);", BOOK, [], OFFERS_HOME), ['const o = await import(where);'], '反例：动态引入的路径不是写死的字符串，抓得到');
      assert.deepEqual(strayUses("import * as path from 'node:path';\nimport { postOffer as post, acceptOffer } from 'rules/economy/offers.mjs';\nexport * from 'rules/economy/trade.mjs';\nconst lib = await import('node:fs');\nconst row = path[key];", BOOK, [], OFFERS_HOME), [], '别的模块的命名空间引入、转手导出、动态引入，要约模块别的导出照名或改名引入：都不误伤');
      assert.deepEqual(strayUses('const book = new Function("return import(\'rules/economy/offers.mjs\')")();', BOOK, [], OFFERS_HOME), [], '登记在案的理论边界（此刻扫不出）：运行期才拼出的引入');
      // ---- 自测：许可的函数不许把读口或读来的东西存到函数外头（leaksOut）----
      assert.deepEqual(leaksOut(sample, HEARD, 'decidersAt'), [], '样例：调度函数只在自己里面用读来的东西、经返回值交出去，不算外泄');
      const stash = (/** @type {string} */ top, /** @type {string} */ line) => `${top}\n${sample.replace("  return [...new Set([...ended, ...spoken])].sort();", `${line}\n  return [...new Set([...ended, ...spoken])].sort();`)}`;
      assert.notEqual(stash('', '  void 0;'), `\n${sample}`, '前提：样例里插得进一行');
      assert.deepEqual(leaksOut(stash('let lastHeard = [];', '  lastHeard = counterHeard(engine, state, at);'), HEARD, 'decidersAt'), ['lastHeard = counterHeard(engine, state, at);'], '反例：把读口的返回值赋给模块级变量');
      assert.deepEqual(leaksOut(stash('let lastHeard = [];', '  lastHeard = spoken;'), HEARD, 'decidersAt'), ['lastHeard = spoken;'], '反例：先存成局部名、再赋给模块级变量');
      assert.deepEqual(leaksOut(stash('let peek = null;', '  peek = counterHeard;'), HEARD, 'decidersAt'), ['peek = counterHeard;'], '反例：把读口本身赋给模块级变量');
      assert.deepEqual(leaksOut(stash('const HEARD_LOG = [];', '  HEARD_LOG.push(...spoken);'), HEARD, 'decidersAt'), ['HEARD_LOG.push(...spoken);'], '反例：往模块级的容器里塞');
      assert.deepEqual(leaksOut(stash('const HEARD_BY = new Map();', '  counterHeard(engine, state, at).forEach((o) => { HEARD_BY.set(o.counterparty, o); });'), HEARD, 'decidersAt'), ['counterHeard(engine, state, at).forEach((o) => { HEARD_BY.set(o.counterparty, o); });'], '反例：在回调里把读来的每一项塞进模块级的容器');
      assert.deepEqual(leaksOut(stash('', '  globalThis.lastHeard = spoken;'), HEARD, 'decidersAt'), ['globalThis.lastHeard = spoken;'], '反例：挂到全局对象上');
      assert.deepEqual(leaksOut(stash('const SEEN = new Set();', '  const mine = new Set(spoken);\n  mine.add(at);\n  SEEN.add(at);\n  let n = 0;\n  n = spoken.length;'), HEARD, 'decidersAt'), [], '函数里自己的容器随便用、模块级的容器里放不相干的东西、给局部名赋值：都不误伤');
      // R3 盲审：函数里给模块级对象起个局部别名再存——别名照样算函数外的。
      assert.deepEqual(leaksOut(stash('const CACHE = [];', '  const sink = CACHE;\n  sink.push(...spoken);'), HEARD, 'decidersAt'), ['sink.push(...spoken);'], '反例：模块级数组经局部别名转存');
      assert.deepEqual(leaksOut(stash('const STORE = { heard: [] };', '  const { heard } = STORE;\n  heard.push(...spoken);'), HEARD, 'decidersAt'), ['heard.push(...spoken);'], '反例：解构出模块级对象里的容器再塞');
      assert.deepEqual(leaksOut(stash('const STORE = { heard: [] };', '  const list = STORE.heard;\n  list.push(...spoken);'), HEARD, 'decidersAt'), ['list.push(...spoken);'], '反例：取模块级对象的属性存成局部名再塞');
      assert.deepEqual(leaksOut(stash('const STORE = {};', '  const box = STORE;\n  box.last = spoken;'), HEARD, 'decidersAt'), ['box.last = spoken;'], '反例：经局部别名给模块级对象的属性赋值');
      assert.deepEqual(leaksOut(stash('const CACHE = [];', '  const a = CACHE;\n  const b = a;\n  b.push(...spoken);'), HEARD, 'decidersAt'), ['b.push(...spoken);'], '反例：别名的别名');
      assert.deepEqual(leaksOut(stash('const A = [];\nconst B = [];', '  let sink = null;\n  sink = at > 0 ? A : B;\n  sink.push(...spoken);'), HEARD, 'decidersAt'), ['sink.push(...spoken);'], '反例：先声明、后来才指到模块级对象上（三目两头都是）');
      assert.deepEqual(leaksOut(stash('', '  const g = globalThis;\n  g.lastHeard = spoken;'), HEARD, 'decidersAt'), ['g.lastHeard = spoken;'], '反例：全局对象的局部别名');
      assert.deepEqual(leaksOut(stash('const CACHE = [];', '  let sink = CACHE;\n  sink = spoken;'), HEARD, 'decidersAt'), [], '给局部别名本身改指向（不是往它指着的对象里写）不误伤');
      assert.deepEqual(leaksOut(stash('const CACHE = [];', '  const mine = [];\n  const sink = mine;\n  sink.push(...spoken);\n  const { P: paths } = engine;\n  paths.minds_since(spoken[0]);\n  const copy = CACHE.slice();\n  copy.push(...spoken);\n  const old = CACHE;\n  old.push(at);'), HEARD, 'decidersAt'), [],
        '函数里自己的对象的别名、形参里解构出来的对象、调函数得来的新对象随便用；模块级对象的别名里放不相干的东西：都不误伤');
      // 第 4 轮盲审点的五种余漏：浅拷贝、写进形参对象、形参默认值别名、全局对象上的容器、里层回调形参与模块级名字重名。
      assert.deepEqual(leaksOut(stash('const STORE = { heard: [] };', '  const box = { ...STORE };\n  box.heard.push(...spoken);'), HEARD, 'decidersAt'), ['box.heard.push(...spoken);'], '反例：浅拷贝出来的对象，里头的容器还是模块级那一只');
      assert.deepEqual(leaksOut(stash('const STORE = { heard: [] };', '  const box = Object.assign({}, STORE);\n  box.heard.last = spoken;'), HEARD, 'decidersAt'), ['box.heard.last = spoken;'], '反例：Object.assign 浅拷贝后，给里头对象的属性赋值');
      assert.deepEqual(leaksOut(stash('', '  engine.heardMemo = spoken;'), HEARD, 'decidersAt'), ['engine.heardMemo = spoken;'], '反例：写进调用方交进来的对象（形参）');
      assert.deepEqual(leaksOut(stash('', '  engine.memo.set(at, spoken);'), HEARD, 'decidersAt'), ['engine.memo.set(at, spoken);'], '反例：往形参对象里的容器存');
      assert.deepEqual(leaksOut(stash('', '  const { cache } = engine;\n  cache.push(...spoken);'), HEARD, 'decidersAt'), ['cache.push(...spoken);'], '反例：从形参里解构出容器再存');
      assert.deepEqual(leaksOut(stash('', '  Object.assign(state, { heard: spoken });'), HEARD, 'decidersAt'), ['Object.assign(state, { heard: spoken });'], '反例：Object.assign 往形参对象上写');
      assert.deepEqual(leaksOut(stash('const STORE = {};', '  Reflect.set(STORE, "heard", spoken);'), HEARD, 'decidersAt'), ['Reflect.set(STORE, "heard", spoken);'], '反例：Reflect.set 往模块级对象上写');
      assert.deepEqual(leaksOut(stash('', '  globalThis.H.push(...spoken);'), HEARD, 'decidersAt'), ['globalThis.H.push(...spoken);'], '反例：全局对象上挂着的容器');
      assert.deepEqual(leaksOut(stash('const CACHE = [];', '  [at].forEach((CACHE) => CACHE);\n  CACHE.push(...spoken);'), HEARD, 'decidersAt'), ['CACHE.push(...spoken);'], '反例：里层回调的形参与模块级容器重名，外层往那只模块级容器里存照样抓');
      const defaulted = `const CACHE = [];\n${sample.replace('export function decidersAt(engine, state, at, ended) {', 'export function decidersAt(engine, state, at, ended, sink = CACHE) {').replace('  return [...new Set([...ended, ...spoken])].sort();', '  sink.push(...spoken);\n  return [...new Set([...ended, ...spoken])].sort();')}`;
      assert.deepEqual(leaksOut(defaulted, HEARD, 'decidersAt'), ['sink.push(...spoken);'], '反例：形参的默认值指着模块级容器');
      assert.deepEqual(leaksOut(stash('const STORE = { heard: [] };\nconst CACHE = [];', '  const box = { ...STORE };\n  box.mine = spoken;\n  const xs = [...CACHE];\n  xs.push(...spoken);\n  const { P } = engine;\n  P.minds_since(spoken[0]);\n  Math.max(...spoken.map((x) => x.length));\n  JSON.stringify(spoken);\n  ended.forEach((CACHE) => CACHE.push(spoken));'), HEARD, 'decidersAt'), [], '往浅拷贝自己身上写、形参对象上不是存入的方法、Math 与 JSON 这类全局函数、回调里与模块级重名的形参本身：都不误伤');
      // 登记在文件头的 leaksOut 理论边界：这几种此刻扫不出。哪天扫得出了，把它挪进上面的反例。
      const beyondLeaks = [
        stash('', '  engine.remember(spoken);'),
        stash('const HEARD_LOG = [];', '  const put = (x) => HEARD_LOG.push(x);\n  spoken.forEach(put);'),
        stash('', '  writePath(state, engine.P.heard(), spoken, tx);'),
      ];
      for (const src of beyondLeaks) assert.deepEqual(leaksOut(src, HEARD, 'decidersAt'), [], `登记在案的理论边界（此刻扫不出）：${src.split('\n').filter((line) => line.includes('spoken') && !line.includes('counterHeard') && !line.includes('return')).join(' / ')}`);
      assert.deepEqual(leaksOut(sample, HEARD, 'noSuchFunction'), [], '没有这个函数即没有可查的');
      // ---- 真扫 ----
      const read = (/** @type {string} */ rel) => readFileSync(join(SERVER, ...rel.split('/')), 'utf8');
      // 全仓（server-plugin 下每一份 .mjs）：要约账簿的三个全局读口（按代号查单、整本账簿、全部作数的单）除定义文件外零引用——中间模块转手也在其列；
      // 听达读口除定义文件外只许 mind.mjs 用（下面再核它只在 import 行与调度函数体里、且不外泄）。
      const OFFERS = 'rules/economy/offers.mjs';
      const MIND = 'rules/act/mind.mjs';
      const GLOBAL_BOOK = ['openBook', 'liveOffers', 'offerOrNull'];
      const all = sources(SERVER).map((f) => ({ rel: f.slice(SERVER.length).replace(/\\/g, '/'), src: readFileSync(f, 'utf8') }));
      assert.ok([OFFERS, MIND, 'index.mjs'].every((rel) => all.some((x) => x.rel === rel)) && all.some((x) => x.rel.startsWith('kernel/')), '前提：扫到了全仓（入口、内核、规则层都在内）');
      const defined = all.find((x) => x.rel === OFFERS)?.src ?? '';
      for (const name of [...GLOBAL_BOOK, ...HEARD]) assert.ok(strayUses(defined, [name]).length > 0, `前提：${name} 在定义文件 ${OFFERS} 里`);
      const strays = all.filter((x) => x.rel !== OFFERS).flatMap((x) => strayUses(x.src, x.rel === MIND ? GLOBAL_BOOK : [...GLOBAL_BOOK, ...HEARD], [], OFFERS_HOME).map((line) => `${x.rel}: ${line}`));
      assert.deepEqual(strays, [], '全仓：定义文件之外有模块碰了要约账簿的全局读口（或 mind.mjs 之外碰了听达读口）——含引进来再转手');
      const mind = read(MIND);
      assert.deepEqual(leaksOut(mind, HEARD, 'decidersAt'), [], 'mind.mjs 的调度函数把听达读口或它读来的东西存到了函数外头（模块级变量、全局对象）');
      const declared = topFunctions(nodesOf(mind)).map(([name]) => name);
      for (const fn of ['decidersAt', 'nextDecisionAt', 'decide']) assert.ok(declared.includes(fn), `前提：mind.mjs 顶层有函数 ${fn}（许可范围按它的函数体取）`);
      assert.deepEqual(strayUses(mind, BOOK), [], 'mind.mjs 直读了要约账簿的全局读口');
      assert.deepEqual(strayUses(mind, HEARD, ['import', 'decidersAt']), [], 'mind.mjs 在调度函数 decidersAt 之外读了听达读口（决策不许读）');
      assert.deepEqual(strayUses(mind, IDENTITY, ['import', 'nextDecisionAt']), [], 'mind.mjs 在 nextDecisionAt 之外判了玩家身份');
      for (const rel of ['rules/act/work-mind.mjs', 'rules/economy/trade-mind.mjs']) {
        const src = read(rel);
        assert.ok(src.length > 0, `前提：读到了 ${rel}`);
        assert.deepEqual(strayUses(src, [...BOOK, ...HEARD]), [], `${rel} 直读了要约账簿或听达的全局读口`);
        assert.deepEqual(strayUses(src, IDENTITY), [], `${rel} 里出现了玩家身份判断`);
      }
    },
  },
];

for (const d of DIMENSIONS) test(`${d.id}｜${d.title}`, d.run);

/**
 * 一个要花时间的原语的常识检验（每个原语一条用例，互不牵连：一个原语的情景凑不出、或世界被破坏后跑得慢，不挡别的原语各自在自己的断言上红）：
 * 打断一栏——做到一半人做不了主了，不留记录、不白得白丢、没到的不算到、守恒；到期一栏——走玩家的真实入口一口气做完，花了时间、留下了东西或身体轻了、人能接着做事。
 * @param {string} op
 */
async function timedOpRun(op) {
  const h = await openWorld(root('c6-op-'));
  const { g, who } = h;
  const { engine } = g;
  const status = sleepStatus(g);
  // ---- 打断：开始活动的入口（居民拿主意走的也是它），做到一半人做不了主了 ----
  const begun = SCENES[op](h, (proposal) => startActivity(engine, g.state, proposal, who));
  assert.ok(begun !== null, `${op}：凑不出做得成的情景`);
  const started = begun.result;
  assert.ok(begun.proposal.effects.some((e) => e.op === op), `${op}：情景给的提案里有这个原语`);
  assert.ok(started.minutes > 0, `${op}：开始的是一件要花时间的活动`);
  const start = now(g);
  const from = cellOf(g, who);
  // 差一分钟做完时打断（只要 1 分钟的事一开工就打断）：一件件做的事这时已经做完了一件以上。
  if (started.minutes > 1) ok(g.advance(started.minutes - 1));
  const elapsed = now(g) - start;
  // 清醒的人失去清醒，睡着的人被弄醒（同一条状态行，方向相反）。
  const up = awake(engine, g.state, who).ok;
  const held = totals(g, who);
  const felt = feeling(g, who);
  const r = tx(g, (t) => (up ? addStatus(engine, g.state, who, status, status, t, now(g)) : removeStatus(engine, g.state, who, status, t)));
  ok(r);
  assert.deepEqual(r.ended.map((e) => [e.actor, e.code, e.facts.elapsed, e.facts.planned, typeof e.facts.cause]), [[who, 'E-ACT-CAPACITY', elapsed, started.minutes, 'string']], `${op}：恰打断这一件，带原因、已过分钟与原定分钟`);
  assert.equal(g.state.activities?.[who], undefined, `${op}：被打断不留活动记录`);
  const cut = r.ended[0].facts;
  if (Object.hasOwn(begun, 'pieces')) {
    // 一件件做的事：做完的整件数按规则手算 ⌊原本要的件数 × 已过分钟 ÷ 原定分钟⌋，至少一件，打断事实照实报、东西真的落袋。
    assert.ok(started.minutes >= 2, `${op}：情景开的工时不少于 2 分钟（${started.minutes}）`);
    const asked = begun.pieces ?? Number(cut.asked);
    assert.equal(Number(cut.asked), asked, `${op}：打断事实里「原本要」的件数`);
    const done = Math.floor((asked * elapsed) / started.minutes);
    assert.ok(done >= 1, `${op}：差一分钟做完时至少做完了一件（原本要 ${asked}）`);
    assert.equal(Number(cut.qty ?? cut.batches), done, `${op}：做完的整件照实报（手算 ${done}）`);
  }
  settledRight(g, who, cut, held, felt, op);
  // 这个原语被打断后自己该落的账（情景登记的 after：如睡眠的打断写者把亏空结算到醒来这一刻）。
  if (typeof begun.after === 'function') begun.after({ r, elapsed });
  // 走了路的：人离开了起点那一格（落在已经走到的地方）。
  if (elapsed > 0 && begun.proposal.effects.some((e) => e.op === op && typeof e.place === 'string' && !inPlace(engine, g.state, from, e.place))) {
    assert.equal(sameCell(cellOf(g, who), from), false, `${op}：朝别处走了 ${elapsed} 分钟，人不在起点那一格`);
  }
  for (const e of begun.proposal.effects) {
    if (typeof e.place === 'string' && !inPlace(engine, g.state, from, e.place)) assert.equal(inPlace(engine, g.state, cellOf(g, who), e.place), false, `${op}：没走到 ${e.place} 的不算到`);
  }
  assert.deepEqual(conservationCheck(engine, g.state), [], `${op}：被打断后账目守恒`);
  if (up) ok(tx(g, (t) => removeStatus(engine, g.state, who, status, t)));
  assert.equal(awake(engine, g.state, who).ok, true, `${op}：醒过来`);
  // ---- 到期：同一个情景再起一次，这回走玩家的真实入口一口气做完 ----
  /** @type {any} */
  let seen = null;
  const done = SCENES[op](h, (proposal) => {
    seen = { deeds: deeds(g, who), courses: needCourses(engine, g.state, who, now(g)), at: now(g) };
    return g.submitProposal(proposal);
  });
  assert.ok(done !== null && seen !== null, `${op}：第二回凑不出做得成的情景`);
  const { proposal, result } = done;
  assert.ok(result.advancedMinutes > 0 && now(g) === seen.at + result.advancedMinutes, `${op}：要花时间的事花了时间（${text(result)}）`);
  assert.equal(g.state.activities?.[who], undefined, `${op}：做完不留活动记录`);
  assert.equal(awake(engine, g.state, who).ok, true, `${op}：做完之后人能接着做事`);
  const onlyTime = proposal.effects.every((e) => handlesOp(String(e.op)) && Object.hasOwn(e, 'minutes'));
  const left = deeds(g, who) !== seen.deeds || relieved(g, who, seen.courses, result.advancedMinutes);
  // 只是让时间过去的事什么都不该留下；其余的做完了总得留下点什么：人挪了地方、货动了，或身体哪一条需要比干等着轻了。
  assert.equal(left, !onlyTime, `${op}：到期${onlyTime ? '不该' : '应当'}留下做过的事`);
  assert.deepEqual(conservationCheck(engine, g.state), [], `${op}：到期后账目守恒`);
}

// 每一个要花时间的原语（凡向内核领了阶段的写者登记的，加内核自带、参数是分钟数的原语；从登记与源码现扫）各登记一条用例。
const OPS_PROBE = await openWorld(root('c6-ops-'));
const OPS = timedOps(OPS_PROBE.g.engine);
/** 登记了用例的原语（防缺口一条据此核）。 @type {string[]} */
const REGISTERED = [];
for (const op of OPS) {
  REGISTERED.push(op);
  test(`every-timed-op｜${op}｜到期真的做成了事（花了时间、留下了东西或身体轻了、人能接着做事），做到一半被打断收得干净（不留记录、不白得白丢、没到的不算到、守恒）`, () => timedOpRun(op));
}
test('every-timed-op｜防缺口：扫到的每个耗时原语都有情景、都登记了用例；凡登记了打断写者的原语（走到半路、睡到一半、做工取用吃喝做完的整件各有要收的尾）都在其中，各自的用例里真的被打断一次', () => {
  assert.ok(OPS.length > 0, '前提：扫到了要花时间的原语');
  for (const op of OPS) {
    assert.equal(typeof SCENES[op], 'function', `要花时间的原语 ${op} 在矩阵里没有情景（扫到的：${OPS.join()}）`);
    assert.ok(REGISTERED.includes(op), `要花时间的原语 ${op} 没登记用例（登记了的：${REGISTERED.join()}）`);
  }
  for (const op of OPS_PROBE.g.engine.interruptWriters.keys()) assert.ok(REGISTERED.includes(op), `登记了打断写者的原语 ${op} 没有用例去真的打断它（登记了的：${REGISTERED.join()}）`);
});

// ---- 全矩阵汇总门禁：动作 × 六类常识 ----
/** 三份域文件各自交出的登记表（经 importTables 引入：引入期间它们只交表、不在本文件里再登记一遍用例）。 */
const [timeConsumeCells, workStowCells, tradeCells] = await importTables(['./consol6-matrix-time-consume.test.mjs', './consol6-matrix-work-stow.test.mjs', './consol6-matrix-trade.test.mjs'].map((f) => new URL(f, import.meta.url).href));
const DOMAINS = [timeConsumeCells, workStowCells, tradeCells];
/** 登记了这个动作的域文件。 @param {string} act */
const ownersOf = (act) => DOMAINS.filter((d) => Object.hasOwn(d.CELLS, act));
/** 一格是不是带断言的真实用例（有标题、是函数、函数体里直接写了断言）。 @param {any} one */
const realCase = (one) => one !== undefined && one !== null && typeof one.title === 'string' && one.title.length > 0 && typeof one.run === 'function' && /\bassert\.\w+\(/.test(String(one.run));

test('matrix｜防缺口：世界数据里的每个动作（world/actions 现读，不写名单）都在矩阵里登记了六类常识各一格，每格是带断言的真实用例；动作落在它菜单组所属的那份域文件里；总格数 = 动作数 × 6', () => {
  const rows = actionRows();
  assert.ok(rows.length > 0, '前提：世界数据里有动作');
  assert.deepEqual(rows.map((r) => r.act), [...OPS_PROBE.g.engine.actions.rows.keys()].sort(), '前提：现读的动作行就是引擎加载的全部动作');
  let cells = 0;
  for (const row of rows) {
    const owners = ownersOf(row.act);
    assert.equal(owners.length, 1, `动作 ${row.act} 应恰在一份域文件里登记（登记了它的：${owners.map((d) => d.DOMAIN).join() || '没有'}）`);
    const [owner] = owners;
    assert.ok(Object(DOMAIN_GROUPS)[owner.DOMAIN]?.includes(row.group), `动作 ${row.act}（菜单组 ${row.group}）登记在了 ${owner.DOMAIN}，不是它的菜单组所属的域`);
    for (const category of CATEGORIES) {
      assert.ok(realCase(Object(owner.CELLS)[row.act][category]), `动作 ${row.act} 的「${category}」一格没登记，或不是带断言的真实用例`);
      cells += 1;
    }
    assert.deepEqual(Object.keys(Object(owner.CELLS)[row.act]).sort(), [...CATEGORIES].sort(), `动作 ${row.act} 登记的格恰是六类常识`);
  }
  const stale = DOMAINS.flatMap((d) => Object.keys(d.CELLS)).filter((act) => !rows.some((r) => r.act === act));
  assert.deepEqual(stale, [], '矩阵里登记了世界数据里没有的动作');
  assert.equal(cells, rows.length * CATEGORIES.length, '总格数 = 动作数 × 常识类数');
});

test('matrix｜原语登记无遗漏：动作展开出的每个原语都在原语目录里、都有处理函数；要花时间的都在 every-timed-op 里；走账本通道、建档之外的动作够不着的原语（没有菜单入口）各有守恒与边界用例', () => {
  const primitives = readWorld().primitivesDoc.primitives;
  const known = new Set(primitives.map((/** @type {any} */ p) => String(p.op)));
  const { engine } = OPS_PROBE.g;
  const reached = [...new Set(actionRows().flatMap((r) => r.ops))].sort();
  assert.ok(reached.length > 0, '前提：动作展开得出原语');
  for (const op of reached) {
    assert.ok(known.has(op), `动作展开出的原语 ${op} 不在原语目录里`);
    assert.ok(handlesOp(op) || engine.primitiveWriters.has(op), `动作展开出的原语 ${op} 没有处理函数`);
  }
  for (const op of OPS) assert.ok(known.has(op), `耗时原语 ${op} 不在原语目录里`);
  for (const op of reached.filter((x) => engine.interruptWriters.has(x))) assert.ok(REGISTERED.includes(op), `动作展开出的、登记了打断写者的原语 ${op} 不在 every-timed-op 里`);
  const offMenu = tradeCells.offMenuLedgerOps(primitives);
  assert.ok(offMenu.length > 0, '前提：有走账本通道而没有菜单入口的原语');
  assert.deepEqual(Object.keys(tradeCells.PRIMITIVES).sort(), offMenu, '没有菜单入口的账本原语，恰好各有一组用例');
  for (const op of offMenu) assert.ok(Object(tradeCells.PRIMITIVES)[op].length > 0 && Object(tradeCells.PRIMITIVES)[op].every(realCase), `原语 ${op} 的用例是带断言的真实用例`);
});

test('matrix｜同处散货恒为一堆：凡展开出账本原语的动作（做完会动货的），矩阵里都有一格在做完之后核「同持有人、同种、同用途、同落点的散货只有一批」', () => {
  const ledger = new Set(readWorld().primitivesDoc.primitives.filter((/** @type {any} */ p) => p.channel === 'ledger').map((/** @type {any} */ p) => String(p.op)));
  const movers = actionRows().filter((r) => r.ops.some((op) => ledger.has(op)));
  assert.ok(movers.length > 0, '前提：有展开出账本原语的动作');
  for (const row of movers) {
    const [owner] = ownersOf(row.act);
    assert.ok(owner !== undefined, `动作 ${row.act} 没在矩阵里登记`);
    const checked = CATEGORIES.filter((category) => /\bwhole\(/.test(String(Object(owner.CELLS)[row.act][category]?.run)));
    assert.ok(checked.length > 0, `动作 ${row.act} 会动货，矩阵里却没有一格核「散货不裂堆」`);
  }
});
