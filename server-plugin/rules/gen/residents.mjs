// 居民安置阶段（卷十 R10-4.10 :558 状态类阶段；R10-3.6 :493 首批四阶段之一；S2-A1 接口稿 §0「怎么物化」、§3.1）。
// 手写居民是 person 表作者行（卷十 R10-1.7 :383、R10-9.3 :775）：本阶段不建行，只写状态部分——经与化身同一套写者：
//   instantiateEntity（路由到 instantiatePerson，卷四 P-4 :984）→ openHolding（常住边）→ placeSubject（落到住处的泡外代表格，卷十七 :288）→ openHolding（家户户主与成员边，卷十八）。
// 户主取家户成员按卷十八 R18-2.9 :712 全序的第一位（householdOrder 一处）；住处读作者维度 homePlace、家户读 household（勘误 C2）。规则层不按手写或生成分支（卷十 :775）。
// 住处不是建筑的居民（区域足迹未建，卷五 §4.1 规则 14）落位走未建数据门：照常实体化、开边，不写 pos，记进返回的缺口（主会话 S2-A1 问2）；区域落格卡（G4b）合入后补。
// 烘焙层「单元 → 手写居民」索引（bakeResidents）加载时建一次，不进存档、可重建核对（CLAUDE.md §2 确定性边界）。换居民安置只改本文件。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { canonical } from '../../kernel/storage.mjs';
import { ruleValue } from '../load/registry.mjs';
import { instantiateEntity } from '../lifecycle/terminate.mjs';
import { placeSubject } from '../travel/position.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { openMinds } from '../act/mind.mjs';
import { provisionHome } from './provision.mjs';
import { openHolding, holdingsOf, holdingsOfKind } from '../social/holdings.mjs';
import { staticUnitOf, unitOfPlace } from '../sim/sim-tiers.mjs';
import { terminated } from '../body/action-capacity.mjs';
import { requireMaterialized, materialized, siteOf, registerMaterializer } from './materialize.mjs';
import { registerSuccessionOrder } from '../social/succession.mjs';

// 人物表与本阶段读的作者维度（S2-A1 接口稿 §2.2）、出生时刻与位置维度（卷四 §2.3、卷五 §4.1 规则 14）。
const PERSON_KIND = 'person';
const DIM = Object.freeze({ home: 'homePlace', household: 'household', pos: 'pos' });
// rules.gen 的句柄（world/rules/tables/worldgen.json）。
const GEN = 'gen';
const KEY = Object.freeze({ resides: 'residesKind', head: 'householdHeadKind', member: 'householdMemberKind', stage: 'residentsStage', orderDims: 'householdOrderDims' });
// 户主候补的顺序来源（种类行 succeedBy 的 succession_source 取值，卷十八 R18-1.8 :524、R18-2.9 :712）：本文件为它登记顺序提供入口。
const HEAD_SOURCE = 'regime_head';
// 落位未建数据门（rules/place/zone.mjs#landCell 非建筑）与读不到维度的码。
const NOT_READY = 'E-ACT-WRITER-NOT-READY';

const cmp = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);

/** @typedef {import('./materialize.mjs').GenEngine} GenEngine */
/** 烘焙层索引：单元 → 手写居民（升序）、居民 → 住处。 @typedef {Readonly<{byUnit: ReadonlyMap<string, readonly string[]>, homeOf: ReadonlyMap<string, string>}>} ResidentsBake */

/**
 * 烘焙层索引（加载期纯函数）：person 表里写了 homePlace 的行（手写居民），按住处所在单元分组。O(手写居民)。
 * @param {{tables: Map<string, unknown>}} registry @param {Parameters<typeof staticUnitOf>[1]} docData @param {Parameters<typeof staticUnitOf>[2]} placeTree
 * @returns {ResidentsBake}
 */
export function bakeResidents(registry, docData, placeTree) {
  const rows = Object(Object(registry.tables.get(PERSON_KIND)).rows);
  const unitOf = staticUnitOf(registry, docData, placeTree);
  /** @type {Map<string, string[]>} */
  const byUnit = new Map();
  /** @type {Map<string, string>} */
  const homeOf = new Map();
  for (const id of Object.keys(rows).sort(cmp)) {
    const home = Object(rows[id])[DIM.home];
    if (typeof home !== 'string') continue;
    homeOf.set(id, home);
    const u = unitOf(home);
    const l = byUnit.get(u);
    if (l) l.push(id); else byUnit.set(u, [id]);
  }
  return Object.freeze({ byUnit: new Map([...byUnit].map(([u, l]) => [u, Object.freeze(l)])), homeOf });
}

/** 索引的摘要（只供两次构建核对）。 @param {{digestCap: {sha256Hex: (data: string, encoding: 'utf8') => string}}} engine @param {ResidentsBake} bake @returns {string} */
export function residentsDigest(engine, bake) {
  return engine.digestCap.sha256Hex(canonical({ byUnit: [...bake.byUnit].sort((a, b) => cmp(a[0], b[0])), homeOf: [...bake.homeOf].sort((a, b) => cmp(a[0], b[0])) }), 'utf8');
}

/** 维度值，读不到即 undefined。 @param {GenEngine} engine @param {object} state @param {string} id @param {string} key @returns {unknown} */
function tryDim(engine, state, id, key) {
  return dimOrNull(engine, state, PERSON_KIND, id, key)?.value;
}

/** rules.gen 的一个句柄。 @param {GenEngine} engine @param {string} key @returns {string} */
const handle = (engine, key) => String(ruleValue(engine.docData, GEN, key));

/** 站点的手写居民（id 升序）：住处所在单元的索引里，住处所属站点就是它的那些。 @param {GenEngine} engine @param {object} state @param {string} siteId @returns {string[]} */
function authoredResidentsOf(engine, state, siteId) {
  const cands = engine.bake.residents.byUnit.get(unitOfPlace(engine, state, siteId)) || [];
  return cands.filter((id) => siteOf(engine, state, String(dim(engine, state, PERSON_KIND, id, DIM.home).value)) === siteId);
}

/**
 * 家户成员的全序（卷十八 R18-2.9 :712：先比权重，再比亲等，再比出生时刻早者在前，最后比实体 id 字典序；开局户主与户主死后候补都按这）。
 * 依次比的维度读 rules.gen.householdOrderDims（数值小者在前），最后比 id。权重、亲属写者未建，表里现只有出生时刻。户主 = 第一位。
 * @param {GenEngine} engine @param {object} state @param {readonly string[]} members @returns {string[]}
 */
export function householdOrder(engine, state, members) {
  const dimsRaw = ruleValue(engine.docData, GEN, KEY.orderDims);
  // 非列表即拒收（N1 审查第三轮遗留：原写法静默退成只比 id）。
  if (!Array.isArray(dimsRaw)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `rules.${GEN}.${KEY.orderDims} must be a list of person dimensions`);
  const dims = dimsRaw.map(String);
  const val = (/** @type {string} */ id, /** @type {string} */ d) => Number(dim(engine, state, PERSON_KIND, id, d).value);
  return [...members].sort((a, b) => dims.reduce((acc, d) => acc || (val(a, d) - val(b, d)), 0) || cmp(a, b));
}

/** 户主候补的顺序提供入口登记项（rules/social/succession.mjs；gen 域 manifest 收齐）：候补按家户全序排。 */
export const HEAD_SUCCESSION_ORDER = registerSuccessionOrder(HEAD_SOURCE, 'rules/gen/residents.mjs#householdOrder', householdOrder);

/**
 * 这个手写居民还等不等安置（居民安置跳过谁只在这里判）：还不是常住居民、人也还在的才等。
 * 是不是常住居民只认常住边（rules.gen.residesKind），与「谁是常住居民」的读法（residentsHere）同一个事实。安置一步给一个人写下的东西里只有它是人人必有、又只属于安置的：
 *   采样维度与出生时刻（偏离行）——作者写明的不写，别的规则也能改属性，有偏离行不等于安置过；
 *   位置——住处落不了位的人没有；起始钱——只发成年人；家户边、住处的口粮器具——没有家户、没有位置的人没有；自己拿主意的记录——没有位置的人没有；
 *   常住边——每个人必开（建档后紧接着开，先于落位、钱粮、记录；同一笔事务全成或全败），只经持有写入口开，改属性、挪位置都造不出来。
 * 人已不在的（终止谓词）不等：人没了常住边随之关闭，但不会再被安置一次。只读。
 * @param {GenEngine} engine @param {object} state @param {string} id @returns {boolean}
 */
function awaitsSettling(engine, state, id) {
  return holdingsOf(engine, state, id, handle(engine, KEY.resides)).length === 0 && !terminated(engine, state, id).ok;
}

/**
 * 居民安置阶段（gstage 行 generator gen/residents.mjs；由 materialize.mjs#requireMaterialized 调）：站点里还等着安置的手写居民按 id 升序逐个实体化、落到住处、开常住边，
 * 再按家户 id 升序开户主边与成员边。返回 {gaps}：住处没有建筑足迹、落位走未建数据门的居民（每条带 id 与原因代号），这些人不写 pos。
 * 每人只安置一次（awaitsSettling）：一个人只建一次档、只领一次开局钱粮与器具（未物化储备按「每人只实体化一次」预存，economy/unmaterialized-pool.mjs）。
 * 本函数对同一批人再跑一遍——另一条阶段行的 generator 也指本文件，或住处改归别的站点后那个站点才物化——已是常住居民的人一个字不再写。
 * @param {GenEngine} engine @param {object} state @param {string} siteId @param {unknown} tx @returns {{gaps: Array<{id: string, code: string}>}}
 */
export function residentsStage(engine, state, siteId, tx) {
  const mine = authoredResidentsOf(engine, state, siteId).filter((id) => awaitsSettling(engine, state, id));
  const homes = new Map(mine.map((id) => [id, String(dim(engine, state, PERSON_KIND, id, DIM.home).value)]));
  /** @type {Array<{id: string, code: string}>} */
  const gaps = [];
  for (const id of mine) {
    instantiateEntity(state, id, tx);
    const home = String(homes.get(id));
    openHolding(engine, state, { kind: handle(engine, KEY.resides), holder: id, subject: home }, tx);
  }
  // 住处边全站开完再逐个落位：落位那一刻他已经是这儿的住户，不当作初次到访（social/observer.mjs#seeTown）；
  // 两趟之间持有边不再变，按持有边缓存的聚落公共地标每个聚落只算一次。
  for (const id of mine) {
    const home = String(homes.get(id));
    try {
      placeSubject(engine, state, id, { place: home }, null, null, tx);
    } catch (e) {
      if (!(e instanceof KernelError && e.code === NOT_READY)) throw e;
      gaps.push({ id, code: e.code });
    }
  }
  /** @type {Map<string, string[]>} */
  const houses = new Map();
  for (const id of mine) {
    const h = tryDim(engine, state, id, DIM.household);
    if (typeof h !== 'string') continue;
    const l = houses.get(h);
    if (l) l.push(id); else houses.set(h, [id]);
  }
  for (const house of [...houses.keys()].sort(cmp)) {
    const [head, ...rest] = householdOrder(engine, state, houses.get(house) || []);
    openHolding(engine, state, { kind: handle(engine, KEY.head), holder: head, subject: house }, tx);
    for (const m of rest) openHolding(engine, state, { kind: handle(engine, KEY.member), holder: m, subject: house }, tx);
  }
  // 开局口粮与器具（provision.mjs）：每户一份放在户主住处；没有家户的人各一份。没有位置的人（见 gaps）没有住处可放，不发。
  const spotOf = (/** @type {string} */ id) => tryDim(engine, state, id, DIM.pos);
  for (const house of [...houses.keys()].sort(cmp)) {
    const members = householdOrder(engine, state, houses.get(house) || []).filter((id) => spotOf(id) !== undefined);
    if (members.length > 0) provisionHome(engine, state, { holder: house, members, spot: Object(spotOf(members[0])), withKit: true }, tx);
  }
  for (const id of mine) {
    if (typeof tryDim(engine, state, id, DIM.household) !== 'string' && spotOf(id) !== undefined) provisionHome(engine, state, { holder: id, members: [id], spot: Object(spotOf(id)), withKit: true }, tx);
  }
  // 口粮入账之后才建：各人记得自己家里有什么。没有位置的人没法行动，不建。
  openMinds(engine, state, mine.filter((id) => spotOf(id) !== undefined).map((id) => ({ id, home: String(homes.get(id)) })), clockMinute(engine, state), tx);
  return { gaps };
}

/** 站点此刻的常住居民（id 升序，冻结）：常住边（rules.gen.residesKind）的持有者里，常住处所属站点是它的。只读。 @param {GenEngine} engine @param {object} state @param {string} siteId @returns {readonly string[]} */
function residentsHere(engine, state, siteId) {
  const ids = holdingsOfKind(engine, state, handle(engine, KEY.resides)).filter((e) => siteOf(engine, state, e.subject) === siteId).map((e) => e.holder);
  return Object.freeze([...new Set(ids)].sort(cmp));
}

/**
 * residentsOf（S2-A1 接口稿 §3.1；门②，卷十 R10-3.7 ②）：先 requireMaterialized(site, rules.gen.residentsStage)，在调用方的事务里物化（入日志、可复演），再返回常住居民。
 * @param {GenEngine} engine @param {object} state @param {string} siteId @param {unknown} tx @returns {readonly string[]}
 */
export function residentsOf(engine, state, siteId, tx) {
  requireMaterialized(engine, state, siteId, handle(engine, KEY.stage), tx);
  return residentsHere(engine, state, siteId);
}

/**
 * 只读的居民读入口（world.views.residentsOf；主会话 S2-A1 问1）：站点已做过居民安置即返回常住居民；未做即 E-GEN-NOT-MATERIALIZED，不写状态。
 * @param {GenEngine} engine @param {object} state @param {string} siteId @returns {readonly string[]}
 */
export function residentsView(engine, state, siteId) {
  const stage = handle(engine, KEY.stage);
  if (!materialized(engine, state, siteId).includes(stage)) throw new KernelError('E-GEN-NOT-MATERIALIZED', {}, `${siteId}: ${stage} not done yet`);
  return residentsHere(engine, state, siteId);
}

/**
 * 已物化站点里没有位置的常住居民（id 升序，冻结；world.views.residentGapsOf）：落位走了未建数据门的那些。未物化同 residentsView 拒。只读。
 * @param {GenEngine} engine @param {object} state @param {string} siteId @returns {readonly string[]}
 */
export function residentGapsOf(engine, state, siteId) {
  return Object.freeze(residentsView(engine, state, siteId).filter((id) => tryDim(engine, state, id, DIM.pos) === undefined));
}

/** 居民安置阶段函数的登记项（gstage 行 generator 所指；gen 域 manifest 收齐）。 */
export const RESIDENTS_STAGE = registerMaterializer('rules/gen/residents.mjs#residentsStage', residentsStage);
