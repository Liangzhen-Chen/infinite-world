// 收口六常识矩阵共用：共享只读底档、逐格隔离、六类常识的登记表与各格共用的核对。真实开局、真实入口，不 mock、不改世界数据。
// 底档与逐格隔离：一份开局（或由它经真实输入走出来的一份世界）只建一次、此后只读；每一格从它拷一份状态、另起一本日志簿（fork），
// 在自己的副本上经内核同一批入口（提交提案、提交意图、推进请求、菜单投影、存槽——与 rules/load/mount.mjs 挂在一局上的是同一批函数）往下走，不重复冷启世界。
// 存读档的格只用进输入日志的入口造前提（动作、提案、推进）：读档是「最近一份快照加其后的输入逐条复演」，不进日志的写入复演不出来。
// 地点、人、货一律从菜单、此处投影与世界数据里现找，本文件不写任何地名、人名、物名。
import assert from 'node:assert/strict';
import { init, loadSlot, readWorld, replay_apply } from '../../server-plugin/index.mjs';
import { restoreLogBook, saveDigest, writeSlot } from '../../server-plugin/kernel/save.mjs';
import { advanceRequest, clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { canonical } from '../../server-plugin/kernel/storage.mjs';
import { runTransaction, submitIntent, submitProposal } from '../../server-plugin/kernel/transaction.mjs';
import { menuOf } from '../../server-plugin/rules/act/catalog.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { lotSpot, openAccount, parseAccount, post, postStockTake, stockTakeRule } from '../../server-plugin/rules/economy/ledger.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { drawnAt, sourceHere } from '../../server-plugin/rules/place/resource-field.mjs';
import { placeOf, zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { holdersOf } from '../../server-plugin/rules/social/holdings.mjs';
import { express } from './express.mjs';
import { accountsOf } from './ledger-num.mjs';
import { splitLots } from './lot-invariant.mjs';
import { testTempRoot } from './temp-root.mjs';

/** 六类常识（矩阵的列）：见底、跨村、中途变化、空手满包、连做两次、存读档。 */
export const CATEGORIES = Object.freeze(['depletion', 'cross-village', 'mid-change', 'empty-or-full', 'twice', 'save-load']);

/** 矩阵按菜单组分成三份文件（动作行 menu.group → 域）；组代号是引擎词表，不是动作名单。 */
export const DOMAIN_GROUPS = Object.freeze({
  'time-consume': Object.freeze(['menu_chargen', 'menu_time', 'menu_consume']),
  'work-stow': Object.freeze(['menu_work']),
  trade: Object.freeze(['menu_trade']),
});

/** 世界数据里的全部动作行（world/actions/*.json，经装配层同一个读口）：[{act, group, ops 成功效果族输出的原语}]，按代号序。 */
export function actionRows() {
  const raw = readWorld();
  const families = Object(raw.effectsDoc);
  /** @type {Array<{act: string, group: string, ops: string[]}>} */
  const rows = [];
  for (const doc of raw.actionDocs) {
    for (const [act, row] of Object.entries(Object(doc))) {
      const ops = Object(row).effects.success.flatMap((/** @type {any} */ call) => Object(families[call.family]).outputs.map((/** @type {any} */ out) => String(out.op)));
      rows.push({ act, group: String(Object(row).menu.group), ops });
    }
  }
  return rows.sort((a, b) => (a.act < b.act ? -1 : 1));
}

/** 汇总门禁读登记表期间立的记号（进程内全局，按名登记的 Symbol）。 */
const TABLES_ONLY = Symbol.for('consol6-matrix/tables-only');

/** 域文件该不该登记用例：平时一律登记（怎么起这个文件都跑得到它的用例）；只有汇总门禁为读登记表而引入它的那一刻不登记（见 importTables）。 */
export const registering = () => Reflect.get(globalThis, TABLES_ONLY) !== true;

/**
 * 汇总门禁读各域文件的登记表：引入期间各域文件只交出登记表、不登记用例（它们的用例在各自的文件里跑，不在门禁文件里再跑一遍）。
 * @param {readonly string[]} urls 各域文件的 URL @returns {Promise<any[]>}
 */
export async function importTables(urls) {
  Reflect.set(globalThis, TABLES_ONLY, true);
  try {
    return await Promise.all(urls.map((u) => import(u)));
  } finally {
    Reflect.deleteProperty(globalThis, TABLES_ONLY);
  }
}

/** 一格：{title 这一格核什么, run 真实用例}。 @param {string} title @param {(act: string) => Promise<void>} run */
export const cell = (title, run) => Object.freeze({ title, run });

/** 用例名：动作｜常识类｜这一格核什么（破坏补丁按它单跑）。 @param {string} act @param {string} category @param {string} title */
export const cellName = (act, category, title) => `${act}｜${category}｜${title}`;

/** 把一张登记表的每一格登记成一条用例（缺的格不在这里报：汇总门禁逐格核）。 @param {Function} test @param {Record<string, Record<string, {title: string, run: (act: string) => Promise<void>}>>} cells */
export function registerCells(test, cells) {
  for (const [act, row] of Object.entries(cells)) {
    for (const category of CATEGORIES) {
      const one = Object(row)[category];
      if (one !== undefined) test(cellName(act, category, one.title), () => one.run(act));
    }
  }
}

/** 只算一次的异步值（底档）。 @template T @param {() => Promise<T>} make @returns {() => Promise<T>} */
export function once(make) {
  /** @type {Promise<T> | null} */
  let got = null;
  return () => (got ??= make());
}

export const text = (/** @type {unknown} */ v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x));
/** 按键名排序后的文本：读档回来的对象键序是规范序，与一路写出来的插入序不同，比内容不比键序。 */
export const norm = (/** @type {unknown} */ v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
export const ok = (/** @type {any} */ r, why = '') => { assert.equal(r.ok, true, `${why} ${text(r)}`); return r; };

/** 存读档的格用的槽位（每格存了随即读，同一文件里的用例串行跑，互不相扰）。 */
const SLOT = 1;

/**
 * 一局世界的操作面（与 rules/load/mount.mjs 返回的同一批内核函数，绑在这一份状态与日志簿上）。who 是这一局默认的行动者（玩家化身；还没建档为 null）。
 * @param {any} engine @param {any} state @param {any} logBook @param {{who: string | null, root: string}} meta @returns {any}
 */
function worldOn(engine, state, logBook, meta) {
  const live = { engine, state, logBook };
  return {
    ...meta, ...live,
    submitProposal: (/** @type {any} */ p) => submitProposal(engine, state, logBook, p),
    advance: (/** @type {number} */ m) => advanceRequest(engine, state, logBook, m),
    act: (/** @type {any} */ intent) => submitIntent(engine, state, logBook, intent),
    menu: (/** @type {string | null} */ subject = meta.who) => menuOf(engine, state, subject),
    save: (/** @type {number} */ slot = SLOT) => writeSlot(engine, live, slot),
  };
}

/** 从一份底档（或任一局世界）拷出一份互不相干的世界：状态整份拷贝，日志簿另起一本（条目与快照只读共用）。 @param {any} base @returns {any} */
export function fork(base) {
  return worldOn(base.engine, structuredClone(base.state), restoreLogBook(base.logBook), { ...metaOf(base) });
}

/** 一局世界的操作面上的键（其余的是随身带的说明：默认行动者、存档根目录，与各域自己记的地点、人）。 */
const WORLD_KEYS = Object.freeze(['engine', 'state', 'logBook', 'submitProposal', 'advance', 'act', 'menu', 'save']);
/** 一局世界随身带的说明。 @param {any} g @returns {any} */
const metaOf = (g) => Object.fromEntries(Object.entries(g).filter(([k]) => !WORLD_KEYS.includes(k)));

/** 把走到某一步的世界定成新的底档（此后只读、只拷），可另记这一步找到的地点、人。 @param {any} g @param {Record<string, unknown>} [extra] */
export const rebase = (g, extra = {}) => Object.freeze({ ...metaOf(g), engine: g.engine, state: g.state, logBook: g.logBook, ...extra });

/** 新开一局，还没有化身（开局建档之前）。 @param {string} tag @returns {Promise<any>} */
export async function openBare(tag) {
  const root = testTempRoot(tag);
  const world = await init(express.Router(), { saveRoot: root });
  return rebase({ engine: world.engine, state: world.state, logBook: world.logBook, who: null, root });
}

/**
 * 在还没有化身的世界上经菜单建档（开局菜单只有建档这一条）：物种、来历取头一个，出生地与落脚处取头一组写者接受的；origin 可指定来历的候选编号。
 * 返回带化身的世界（who 即化身）。 @param {any} g @param {number} [origin] @returns {any}
 */
export function chooseOrigin(g, origin = 0) {
  const [a] = g.menu(null).affordances;
  assert.ok(a !== undefined && Object.hasOwn(a.slots, 'lodge'), '前提：还没有化身时菜单给出建档动作');
  const taken = a.slots.lodge.some((/** @type {unknown} */ _, /** @type {number} */ i) => g.act({ act: a.act, slots: { species: 0, origin, place: 0, lodge: i } }).ok);
  assert.ok(taken, '前提：有一个落脚处被接受');
  return seated(g);
}

/** 建档之后把这一局的默认行动者定成刚建好的化身（玩家席位上的头一个）。 @param {any} g @returns {any} */
export function seated(g) {
  const [who] = controlledEntities(g.engine, g.state);
  return worldOn(g.engine, g.state, g.logBook, { ...metaOf(g), who });
}

/** 经菜单的真实入口提交一个动作（意图）：行动者缺省是这一局的化身；还没有化身（建档）不带行动者。 @param {any} g @param {string} act @param {{slots?: object, targets?: object, numbers?: object}} [spec] @param {string | null} [actor] */
export const play = (g, act, spec = {}, actor = g.who) => g.act({ act, ...(actor === null ? {} : { actor }), ...spec });

/**
 * 再建一个由玩家控制的人，摆到化身身边（同一来历模板经 create 原语建出、开玩家席位边，都进输入日志；只在第 0 天做得成）：买卖的另一方由他经同一批原语出面，读档复演得出来。
 * @param {any} g @returns {string}
 */
export function addPartner(g) {
  const { template, props } = g.state.created[g.who];
  const here = spot(g);
  const seat = String(ruleValue(g.engine.docData, 'control', 'seatKind'));
  ok(g.submitProposal({ effects: [{ op: 'create', kind: 'person', template, facts: { birthplace: here, species: props.species } }, { op: 'holding.open', holdingKind: seat, holder: { produced: 0 }, subject: { produced: 0 } }] }), '前提：再建一个受控的人');
  const second = String(controlledEntities(g.engine, g.state).find((/** @type {string} */ x) => x !== g.who));
  moveTo(g, second, here);
  return second;
}

/** 某个地点里放着的全部货（不论是谁的）：资源 → 件数，按资源代号序的 [资源, 件数] 表。 @param {any} g @param {string} place @returns {Array<[string, number]>} */
export function lyingAt(g, place) {
  /** @type {Map<string, number>} */
  const out = new Map();
  for (const holder of Object.keys(Object(g.state.accounts))) {
    for (const a of lots(g, holder)) if (a.zone === place) out.set(a.resource, (out.get(a.resource) ?? 0) + a.balance);
  }
  return [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/** 日志里最近一条某个动词、某个主体的事件的载荷；没有为 undefined。 @param {any} g @param {string} verb @param {string} subject */
export const lastEvent = (g, verb, subject) => g.logBook.entries.filter((/** @type {any} */ e) => e.verb === verb && Object(e.payload).subject === subject).at(-1)?.payload;

/** 开局并建好化身的底档。 @param {string} tag @returns {Promise<any>} */
export async function openHome(tag) {
  return rebase(chooseOrigin(fork(await openBare(tag))));
}

export const now = (/** @type {any} */ g) => clockMinute(g.engine, g.state);
/** 某人此刻所在的地点。 @param {any} g @param {string} [id] @returns {string} */
export const spot = (g, id = g.who) => String(placeOf(g.engine, g.state, id));
/** 聚落组织（地点的统治组织）；无主为 undefined。 @param {any} g @param {string} place */
export const townOf = (g, place) => governorOf(g.engine, g.state, place)?.org;

/** 名下有余额的各批货：账户、资源、件数、是否放下、放在哪个地点（随身为 null）。 @param {any} g @param {string} [holder] */
export function lots(g, holder = g.who) {
  return accountsOf(g.engine, g.state, holder).filter((a) => a.balance > 0).map((a) => {
    const at = lotSpot(g.engine, g.state, a.account);
    return { ...a, laid: at !== null, zone: at === null ? null : zoneAt(g.engine, g.state, at) };
  });
}
export const carried = (/** @type {any} */ g, /** @type {string} */ holder = g.who) => lots(g, holder).filter((a) => !a.laid);
export const laid = (/** @type {any} */ g, /** @type {string} */ holder = g.who) => lots(g, holder).filter((a) => a.laid);
const sum = (/** @type {Array<{balance: number}>} */ list) => list.reduce((n, a) => n + a.balance, 0);
/** 名下某种货的总件数（随身加放下的）。 */
export const total = (/** @type {any} */ g, /** @type {string} */ resource, /** @type {string} */ holder = g.who) => sum(lots(g, holder).filter((a) => a.resource === resource));
/** 随身的某种货的件数。 */
export const inHandOf = (/** @type {any} */ g, /** @type {string} */ resource, /** @type {string} */ holder = g.who) => sum(carried(g, holder).filter((a) => a.resource === resource));
/** 放下的某种货：[{account, balance, zone}]。 */
export const laidOf = (/** @type {any} */ g, /** @type {string} */ resource, /** @type {string} */ holder = g.who) => laid(g, holder).filter((a) => a.resource === resource);

/** 菜单里的一条可执行项；没有为 undefined。 */
export const card = (/** @type {any} */ g, /** @type {string} */ act, /** @type {string | null} */ subject = g.who) => g.menu(subject).affordances.find((/** @type {any} */ a) => a.act === act);
/** 「此刻做不了」里这个动作的各项。 */
export const blocked = (/** @type {any} */ g, /** @type {string} */ act, /** @type {string | null} */ subject = g.who) => g.menu(subject).unavailable.filter((/** @type {any} */ u) => u.act === act);

/** 做出某个原语的动作（动作目录里成功效果族输出它的那些，按代号序取头一个）；没有为 null。只读动作目录。 @param {any} engine @param {string} op @returns {string | null} */
export function actOfOp(engine, op) {
  const acts = [...engine.actions.rows.values()].filter((row) => row.calls.some((/** @type {any} */ c) => engine.actions.families.get(c.family).outputs.some((/** @type {any} */ out) => out.op === op))).map((row) => String(row.id)).sort();
  return acts[0] ?? null;
}

/** 存放方向的词表代号：按条目的 handler 字段找（不写代号）。 */
export const direction = (/** @type {any} */ g, /** @type {string} */ handler) => {
  const entries = g.engine.vocab.families.stow_direction.entries;
  return String(Object.keys(entries).sort().find((k) => entries[k].handler === handler));
};
/** 逐件物批次键的前缀（rules.economyLedger.account.instanceLotPrefix；后面跟的就是那一件实例的 id）。 */
export const instancePrefix = (/** @type {any} */ g) => String(Object(ruleValue(g.engine.docData, 'economyLedger', 'account')).instanceLotPrefix);
/** 穿在身上开的那种持有边（rules.social.outfit.placement 里 holder = self、带 whenClass 的那一条）。 */
export const wornKind = (/** @type {any} */ g) => String(Object(ruleValue(g.engine.docData, 'social', 'outfit')).placement.find((/** @type {any} */ r) => r.holder === 'self' && r.whenClass !== null).holdingKind);
/** 逐件物账户里那一件的持有边：[[持有者, 边种类]]（散货批次不是逐件物，没有持有边）。 @param {any} g @param {string} account @param {string} [holder] @returns {Array<[string, string]>} */
export function edges(g, account, holder = g.who) {
  const key = lots(g, holder).find((a) => a.account === account)?.key ?? '';
  return key.startsWith(instancePrefix(g)) ? holdersOf(g.engine, g.state, key.slice(instancePrefix(g).length)).map((e) => [e.holder, e.kind]) : [];
}
/** 存放原语（造前提用：不带耗时，进输入日志）。 */
export const stow = (/** @type {any} */ g, /** @type {string} */ account, /** @type {number} */ qty, /** @type {string} */ handler, /** @type {string} */ actor = g.who) => g.submitProposal({ effects: [{ op: 'stow', actor, account, qty, direction: direction(g, handler) }] });
/** 存放一次花的分钟（rules.social.stow.minutes）。 */
export const stowMinutes = (/** @type {any} */ g) => Number(Object(ruleValue(g.engine.docData, 'social', 'stow')).minutes);

/** 走过去：真实的 walk 原语（花时间，进输入日志）；返回回包。 */
export function walkTo(/** @type {any} */ g, /** @type {string} */ place, /** @type {string} */ who = g.who) {
  const r = ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place }] }), `走到 ${place}`);
  assert.equal(spot(g, who), place, `前提：走到了 ${place}`);
  return r;
}
/** 摆位：只写位置的 move 原语（不花时间、不经离场通知，进输入日志）。 */
export function moveTo(/** @type {any} */ g, /** @type {string} */ subject, /** @type {string} */ place) {
  ok(g.submitProposal({ effects: [{ op: 'move', subject, to: place }] }), `摆到 ${place}`);
  assert.equal(spot(g, subject), place, `前提：${subject} 到了 ${place}`);
}

/** 步行菜单里别的聚落的一处（邻近聚落的驻地）；没有即断言失败。 @param {any} g @returns {string} */
export function foreignPlace(g) {
  const home = townOf(g, spot(g));
  const walk = card(g, String(actOfOp(g.engine, 'walk')));
  const far = (walk?.slots.place ?? []).find((/** @type {string} */ p) => { const org = townOf(g, p); return org !== undefined && org !== home; });
  assert.ok(home !== undefined && far !== undefined, '前提：步行菜单里有别的聚落的地点');
  return String(far);
}

/** 本聚落里带取用设施、走得到的一处（井）：步行候选里地点行带 accessStock 的。 @param {any} g @returns {string} */
export function facilityOf(g) {
  const rows = g.engine.registry.tables.get('place').rows;
  const home = townOf(g, spot(g));
  const well = (card(g, String(actOfOp(g.engine, 'walk')))?.slots.place ?? []).find((/** @type {string} */ p) => rows[p]?.accessStock !== undefined && townOf(g, p) === home);
  assert.ok(well !== undefined, '前提：步行候选里有本聚落带取用设施的地点');
  return String(well);
}

/** 推进到世界里有人的活动正进行到一半（存读档的格据此在「别人的活动在途」时存档）：先走 step 分钟，还没有就接着走，至多 max 分钟。 @param {any} g */
export function untilBusy(g, step = 30, max = 720) {
  let gone = 0;
  do {
    assert.ok(gone < max, `前提：${max} 分钟内世界里有人的活动进行到一半`);
    ok(g.advance(step));
    gone += step;
  } while (Object.keys(Object(g.state.activities)).length === 0);
}

/** 事务里做一笔不进输入日志的写入（造世界里别人的变故：存读档的格不用它）。 */
export const tx = (/** @type {any} */ g, /** @type {(t: unknown) => unknown} */ f) => runTransaction(g.engine, g.state, f);

/** 经开局来源给 holder 入账 qty 件 resource（随身的一批散货；只在第 0 天开窗），返回账户串；这种货给不了即 null。不进输入日志。 */
export function grant(/** @type {any} */ g, /** @type {string} */ holder, /** @type {string} */ resource, /** @type {number} */ qty) {
  const o = Object(ruleValue(g.engine.docData, 'social', 'outfit'));
  let account = '';
  const r = tx(g, (t) => {
    account = openAccount(g.engine, g.state, holder, { kind: resource }, String(o.purpose), t);
    post(g.engine, g.state, { legs: [{ source: String(o.source), resource, qty }, { account, delta: qty }], reason: String(o.reason) }, t);
  });
  return r.ok === true ? account : null;
}
/** 一个账户里的 qty 件没了（洒了、被拿走了：账本的损耗去处）。不进输入日志。 */
export function gone(/** @type {any} */ g, /** @type {string} */ account, /** @type {number} */ qty) {
  const rule = stockTakeRule(g.engine);
  ok(tx(g, (t) => post(g.engine, g.state, { legs: [{ account, delta: -qty }, { sink: rule.spillSink, resource: parseAccount(g.engine, account).resource, qty }], reason: rule.reason }, t)), '前提：这批货少了几件');
}

/** 一口水的件数：同 consol6-commonsense-matrix 的 SIP（rules.body.intake 的液体速率 0.3 千克每分钟、水 1 件 1 克 ⇒ 600 件要喝 2 分钟）。 */
export const SIP = 600;
/** 这处取用设施取得出的、要容器装的那种东西（水）：{stock, product, matter}。 @param {any} g @param {string} place */
export function liquidAt(g, place) {
  const d = drawnAt(g.engine, g.state, place).find((x) => x.matter.needsContainer);
  assert.ok(d !== undefined, '前提：这处设施取得出要容器装的东西');
  return d;
}
/** 人站在取用点上看到的这种存量（哪个单元、哪对资源、现有几件 available，BigInt）。 */
export const sourceOf = (/** @type {any} */ g, /** @type {string} */ place, /** @type {string} */ stock, /** @type {string} */ who = g.who) => sourceHere(g.engine, g.state, who, place, stock);
/** 别人把这口井喝到只剩 leave 件（账本唯一取用入口，取出即消耗；不进输入日志）。 @param {any} g @param {string} place @param {string} stock @param {number} leave */
export function drainTo(g, place, stock, leave) {
  const s = sourceOf(g, place, stock);
  const other = Object.keys(Object(g.state.minds)).sort()[0];
  assert.ok(s.available > BigInt(leave) && other !== undefined, '前提：井里的存量比要留下的多，世界里另有居民');
  const sink = String(Object(ruleValue(g.engine.docData, 'health', 'ingest')).sink);
  ok(tx(g, (t) => postStockTake(g.engine, g.state, { unit: s.unit, stockResource: s.stockResource, product: s.product, qty: s.available - BigInt(leave), holder: other, reason: stockTakeRule(g.engine).reason, useUp: sink }, t)), '前提：别人把井喝到只剩几件');
  assert.equal(sourceOf(g, place, stock).available, BigInt(leave), '前提：井里恰剩这么多');
}

/**
 * 被拒且世界原样：回包是拒收、码与拒因（与要核的事实数）对得上、不花时间，整份状态（余额、落点、活动记录、时钟）与提交前逐字节相同。返回回包。
 * @param {any} g @param {() => any} submit @param {{code?: string, reason?: string, facts?: Record<string, unknown>}} want @param {string} why
 */
export function refusedClean(g, submit, want, why) {
  const before = canonical(g.state);
  const r = submit();
  assert.equal(r.ok, false, `${why}：应当被拒 ${text(r)}`);
  if (want.code !== undefined) assert.equal(r.code, want.code, `${why}：拒收码 ${text(r)}`);
  if (want.reason !== undefined) assert.equal(r.facts?.reason, want.reason, `${why}：拒因 ${text(r)}`);
  for (const [k, v] of Object.entries(want.facts ?? {})) assert.equal(Number(r.facts?.[k]), v, `${why}：拒因带的 ${k} ${text(r)}`);
  assert.equal(r.advancedMinutes, 0, `${why}：被拒不花时间`);
  assert.equal(canonical(g.state), before, `${why}：被拒后余额、落点、活动记录、时钟零变化`);
  return r;
}

/** 整份状态的规范文本（核「零变化」「逐字节相同」）。 */
export const snap = (/** @type {any} */ g) => canonical(g.state);

/** 不变量二：这几个人名下同种、同用途、同落点的散货恒为一批。 */
export const whole = (/** @type {any} */ g, /** @type {string} */ why, /** @type {readonly string[]} */ holders = [g.who]) => assert.deepEqual(splitLots(g.engine, g.state, holders), [], `${why}：同处同种的散货裂成了几堆`);
/** 账目守恒。 */
export const conserved = (/** @type {any} */ g, /** @type {string} */ why) => assert.deepEqual(conservationCheck(g.engine, g.state), [], `${why}：账目守恒`);

/**
 * 存档再读档（真实的存槽与读档复演）：复演出的存档摘要与存档时一致，读回的整份状态、进行中的活动、给玩家的投影与存档那一刻逐项相同。返回读回的那一局。
 * @param {any} g @param {string} why @returns {any}
 */
export function roundTrip(g, why) {
  const saved = g.save();
  const back = replay_apply(loadSlot(saved, { saveRoot: g.root }));
  assert.equal(back.saveDigest, saved.saveDigest, `${why}：读档复演出的存档摘要与存档时一致`);
  assert.equal(canonical(back.state), canonical(g.state), `${why}：读回的整份状态与存档那一刻逐字节相同`);
  assert.equal(norm(back.state.activities ?? {}), norm(g.state.activities ?? {}), `${why}：进行中的活动（连同随活动存着的进行中数据）逐项一致`);
  const subject = g.who;
  assert.equal(norm(back.menu(subject)), norm(g.menu(subject)), `${why}：给玩家的投影逐项一致`);
  return worldOn(back.engine, back.state, back.logBook, { ...metaOf(g) });
}

/** 两局世界此刻逐字节等价：整份状态相同，存档摘要（状态加日志链）也相同。 */
export function sameWorlds(/** @type {any} */ a, /** @type {any} */ b, /** @type {string} */ why) {
  assert.equal(canonical(a.state), canonical(b.state), `${why}：整份状态逐字节相同`);
  assert.equal(saveDigest(a.engine, a.state, a.logBook), saveDigest(b.engine, b.state, b.logBook), `${why}：存档摘要相同`);
}

/**
 * 存读档一格的通用三段（李白 12-14 裁定）：(a) 动作前存档、读档，两边各经真实入口做同一件事，回包、投影、整份状态与存档摘要逐字节一致；
 * (b) 动作后再存档、读档（此刻世界里别人的活动正进行到一半：前提断言），活动与投影逐项一致；(c) 两边再接着推进一段，整份状态与存档摘要仍逐字节一致。
 * act(世界) 在给它的那一局上经真实入口做这件事并交回回包；check(世界, 回包) 核这件事留下的具体后果（两边各核一次）。返回不存读的那一局。
 * @param {any} g @param {(w: any) => any} act @param {(w: any, r: any) => void} check @param {string} what @param {number} [more] 末了再推进几分钟
 */
export function saveLoadCell(g, act, check, what, more = 7) {
  assert.ok(Object.keys(Object(g.state.activities)).length > 0, `前提：${what}存档时世界里有人的活动正进行到一半`);
  const back = roundTrip(g, `${what}之前存读档`);
  const [r1, r2] = [act(g), act(back)];
  assert.equal(norm(r2), norm(r1), `${what}：读档后做与不存读直接做，回包逐项相同`);
  check(g, r1);
  check(back, r2);
  sameWorlds(g, back, `${what}之后`);
  assert.ok(Object.keys(Object(g.state.activities)).length > 0, `前提：${what}之后存档时世界里仍有人的活动正进行到一半`);
  const again = roundTrip(g, `${what}之后存读档`);
  ok(g.advance(more));
  ok(again.advance(more));
  ok(back.advance(more));
  sameWorlds(g, again, `${what}之后存读档再推进 ${more} 分钟`);
  sameWorlds(g, back, `${what}之前存读档、做完再推进 ${more} 分钟`);
  return g;
}
