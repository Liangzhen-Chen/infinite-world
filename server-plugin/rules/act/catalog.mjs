// 动作目录（卷九 §2.2 行格式、R9-1.1 目录是数据、R9-1.2 可做之事投影；S1-3a，S1-3 接口草案 §2）。
// loadActions：加载期把 world/actions/*.json 的动作行与 _effects.json 的效果族编成冻结目录（RX 编译、引用闭合、本阶段子集核对），不合即抛，不静默忽略。
// candidatesOf：槽位候选（R9-1.2：菜单投影与 resolve 的 shape 段是同一个函数）。menuOf：菜单投影。nsReadsFor：动作侧 RX 命名空间读数的唯一来源。
// 槽位种类、效果输出种类各一张处理表（加一种只添一项）；只认行字段与登记数据，不认任何动作、效果族、筛选、槽位或出身代号。

import { KernelError, factsOf } from '../../kernel/errors.mjs';
import { evaluateRX } from '../../kernel/rx.mjs';
import { T } from '../../kernel/handles.mjs';
import { dim, dimOrNull, templateOf } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { stateMemo, WHOLE_STATE } from '../../kernel/memo.mjs';
import { handlesOp, admitProposal } from '../../kernel/transaction.mjs';
import { ruleValue, ruleRow, worldMemo, requireUnitMultiple } from '../load/registry.mjs';
import { headerOf } from '../body/body-plan.mjs';
import { rxScopeOf, rulesViewOf, compileRuleRX } from '../load/rx-compile.mjs';
import { openPlacesOf, placeOpen } from '../gen/worldgen-writeback.mjs';
import { circlesOf } from '../travel/circle.mjs';
import { governorOf, isSettlementOrg, ORG_KIND } from '../polity/govern.mjs';
import { adjacentByRoad } from '../travel/routes.mjs';
import { postOf } from '../economy/surplus.mjs';
import { controlledByPlayer, controlledEntities } from '../social/control.mjs';
import { placeChainOf } from '../place/zone.mjs';
import { nowOf } from '../time_env/env.mjs';
import { LEDGER, accountsOf, balance, parseAccount, physicalItemOf, liquidStockOf, lotSpot, takeableMaterials, FAM as LEDGER_FAM } from '../economy/ledger.mjs';
import { accessible, drawablePoint, drawnAt, effortFor, methodWorks } from '../place/resource-field.mjs';
import { ingestFor, ingestStockFor } from '../status/ingest.mjs';
import { entitledHolders, graspable } from '../place/reach.mjs';
import { availablePiece } from '../economy/trade.mjs';
import { OFFER_RECORD, differs, offerHere, offersInView, payingAccount, tradable } from '../economy/offers.mjs';
import { commissionProducts } from '../economy/obligations.mjs';
import { obligationsKnown, hereDrawn, holdingsKnown, knownPlaces, offersKnown, sceneView, sourcesRecalled } from '../social/observer.mjs';
import { walkTarget } from '../travel/walk.mjs';
import { effects } from './effects.mjs';
import { ingestible } from '../status/ingest.mjs';
import { craftHint, stationHere } from '../item/craft.mjs';
import { wearSwap, takeoutSwap } from '../place/stow.mjs';
import { terminated } from '../body/action-capacity.mjs';
import { reshapingOf } from '../body/reshape.mjs';
import { playableRow } from '../body/species.mjs';
import { holdingsOf } from '../social/holdings.mjs';
import { skillsOf, skillBand } from '../skill/skill.mjs';
import { needCourses } from '../status/need.mjs';
import { needsGrant, zoneAt } from '../place/zone.mjs';
import { clockMinute } from '../../kernel/scheduler.mjs';
import { fixedToNumber8 } from '../../kernel/det-math.mjs';

// 卷九 §2.2 动作行全部字段 → S1 处置：use 本阶段实现；empty 本阶段未实现，行上必须写空（null、[] 或 {}），非空即 E-ACT-ROW（草案 §1 第 20 行）。
const ROW_FIELDS = Object.freeze({
  class: 'use', slots: 'use', optionalSlots: 'optional', whenRX: 'use', intimate: 'use', resumable: 'use', baseMinutes: 'use', effects: 'use', menu: 'use', basis: 'use',
  capability: 'empty', requirement: 'empty', consent: 'empty', answer: 'empty', workFromEdge: 'empty', stages: 'empty', check: 'empty',
  backlash: 'empty', costRows: 'empty', skillGain: 'empty', decision: 'empty', shapeFrom: 'empty', sourceStrength: 'empty',
});
const EMPTY = 'empty';
// 卷九 §2.1 代码内封闭枚举 degree 五档；check 为空时成功度恒为 success（R9-3.7），其余四档行上显式 null（卷九 :196）。
const DEGREES = Object.freeze(['critical_failure', 'failure', 'partial', 'success', 'critical_success']);
const NO_CHECK_DEGREE = 'success';
// code 槽的指向（卷九 §2.2 slots 行四种：entityKind、vocab、recordKind、tableRow；ownAccount 是 ALIVE-1 PR-B0 加的第五种）；本阶段实现 tableRow、vocab（候选取词表族条目，PR-A）与 ownAccount，其余加载即 E-ACT-ROW。
// recordKind 现亦实现（PLAY1 买卖入口）：候选是规则层登记的一种状态记录此刻对行动者摆着的那些（RECORD_SOURCES；PLAY1 买卖入口：要约），候选即记录 id，筛选照旧读命名空间读数。
// ownAccount：候选是行动者自己名下余额为正、用途可支配（spendable，托管一类不列）的账户（卷二 §1.5 accounts 的首段是实体，不是 recordKind 的槽位来源，卷二 §1.9 排除，所以另立一种指向）。线上只给每个候选的资源代号
// （按候选次序，可重复），不出账户串与批次键（同 selfOf）；意图里的值是候选下标，由 pick 换回账户串交效果族。
const CODE_TARGETS = Object.freeze(['entityKind', 'vocab', 'recordKind', 'tableRow', 'ownAccount']);
const HOLDER_RECORD = 'holder';
const TABLE_ROW = 'tableRow';
const VOCAB = 'vocab';
const OWN_ACCOUNT = 'ownAccount';
// 资源词表族名（槽的 vocab 指它时候选是资源代号；数据表 resources.json 的族），与默认量种类表。
const RESOURCE_FAMILY = 'resource';
const SUGGEST_KINDS = Object.freeze(['serving', 'effort']);
const RECORD_KIND = 'recordKind';
/**
 * 记录来源：记录种类 → 三样只读（加一种只添一项）。known：此刻对行动者摆着的那些记录（次序即候选次序）——要约只经此处投影与自知（social/observer.mjs#offersKnown：眼前的与自己挂的），
 * 本文件凡读一张要约都从这份里按 id 找（recordOf），不按 id 直查账簿：行动者看不见的单，筛选读数与槽位读数一概读不到（G-08；收口五）。
 * idOf：记录的 id。legs：记录上带资源的几条腿（腿名 → 那条腿的资源代号）；数值槽声明 of + ofLeg 时，界面按所选记录那条腿的资源显示计量。
 */
function agreementSource(accept) {
  return Object.freeze({
    known(e, state, who) { return obligationsKnown(e, state, who, clockMinute(e, state)).filter((r) => accept(r, who)); },
    idOf: (r) => r.id,
    legs: Object.freeze({}),
  });
}
const RECORD_SOURCES = Object.freeze({
  obligation_accept: agreementSource((r, who) => r.status === 'open' && r.issuer !== who),
  obligation_cancel: agreementSource((r, who) => r.status === 'open' && r.issuer === who),
  obligation_fulfill: agreementSource((r, who) => r.status === 'active' && r.counterparty === who),
  commission: agreementSource((r, who) => r.status === 'active' && r.counterparty === who && r.deliver.source && r.remaining > 0),
  commissionSource: Object.freeze({
    known(e, state, who) {
      const at = clockMinute(e, state);
      return who === null ? [] : knownPlaces(e, state, who, at).filter((place) =>
        commissionProducts(e, state, who, place, at).length > 0).map((id) => ({ id }));
    },
    idOf: (r) => r.id, legs: Object.freeze({}),
  }),
  // 接收人来自本人持有关系。无其他可选持有人时省略选择，放下仍归本人。
  [HOLDER_RECORD]: Object.freeze({
    known(/** @type {Parameters<typeof entitledHolders>[0]} */ engine, /** @type {object} */ state, /** @type {string | null} */ actor) {
      if (actor === null) return [];
      const { houses, grants } = entitledHolders(engine, state, actor);
      const ids = [...new Set([actor, ...houses.sort(), ...grants.sort()])];
      return ids.length > 1 ? ids.map((id) => ({ id })) : [];
    },
    idOf: (/** @type {{id: string}} */ r) => r.id,
    legs: Object.freeze({}),
  }),
  [OFFER_RECORD]: Object.freeze({
    known: (/** @type {Parameters<typeof offersKnown>[0]} */ engine, /** @type {object} */ state, /** @type {string | null} */ actor) => offersKnown(engine, state, actor, clockMinute(engine, state)).map((x) => x.offer),
    idOf: (/** @type {import('../economy/offers.mjs').Offer} */ o) => o.id,
    legs: Object.freeze({
      give: (/** @type {import('../economy/offers.mjs').Offer} */ o) => o.give.resource,
      want: (/** @type {import('../economy/offers.mjs').Offer} */ o) => o.want.resource,
    }),
  }),
});

/**
 * 行动者此刻知道的那张记录（按 id，在记录来源给的那份里找）；行动者看不见它、没有行动者即 null。
 * @template T
 * @param {{known: (e: typeof engine, state: object, actor: string) => T[], idOf: (x: T) => string}} source @param {unknown} actor @param {unknown} id
 */
function recordOf(engine, state, source, actor, id) {
  if (typeof actor !== 'string') return null;
  return source.known(engine, state, actor).find((x) => source.idOf(x) === id) ?? null;
}
/** 槽位是不是候选来自数据表、词表族或自己账户的 code 槽（三种指向都有候选，同一套筛选与下标）。 */
const hasCandidates = (slot) => Object.hasOwn(slot, 'table') || Object.hasOwn(slot, VOCAB) || Object.hasOwn(slot, OWN_ACCOUNT) || Object.hasOwn(slot, RECORD_KIND);
// 词表族名（卷九 §2.1；卷四 §2.4 origin 族）。
const FAM = Object.freeze({ actClass: 'act_class', menuGroup: 'menu_group', filter: 'target_filter', origin: 'origin' });
// 出身维度（卷四 §2.3 :226 person.origin）与出身条目的开关字段（设计册 14 §4.7；条目字段见 _vocab.json origin 族 basis）。
const ORIGIN_DIM = 'origin';
const GATE_FIELD = 'gate';
const ITEMS_FIELD = 'startingItems';
// id 型参数的明文来源前缀（卷二 :1530：target 或 ctx.<字段>）。
const ID_TARGET = 'target';
const CTX_PREFIX = 'ctx.';
// 本提案产物引用（S2-H 主会话 Q1 甲）：produced.<非负整数>。
const PRODUCED_ROOT = 'produced';
const isProducedRef = (src) => {
  const [root, k, ...rest] = typeof src === 'string' ? src.split(PATH_SEP) : [];
  return root === PRODUCED_ROOT && rest.length === 0 && typeof k === 'string' && Number.isSafeInteger(Number(k)) && String(Math.abs(Number(k))) === k;
};
const PATH_SEP = '.';
// 规则表代号与键（卷九 :324 rules.act.advanceMaxMinutes；设计册 14 §3.6 rules.playerOrigins）。
const ACT_RULES = 'act';
const ADVANCE_MAX = 'advanceMaxMinutes';
const ORIGINS = 'playerOrigins';
// 本模块提供读数的命名空间（登记行在 state-owners.json rxNamespaces；读数含义见那里的 entry 列）。
const NS = Object.freeze({ offerListing: 'offer.listing', walkable: 'place.walkable', slot: 'slot', avatarCount: 'player.avatarCount', present: 'actor.present', reshaping: 'actor.reshaping', originOpen: 'origin.open', speciesPlayable: 'species.playable', lodgeable: 'place.lodgeable', sameGovernor: 'place.sameGovernor', takeable: 'stock.takeable', drawable: 'place.drawable', here: 'place.here', methodUsable: 'method.usable', actMax: 'act.maxMinutes', physical: 'account.physical', putDown: 'account.putDown', wearable: 'account.wearable', worn: 'account.worn', contained: 'account.contained', ingestible: 'account.ingestible', resPhysical: 'resource.physical', offerHere: 'offer.here', offerMine: 'offer.mine', payFrom: 'offer.payFrom', station: 'recipe.station', drawnAt: 'stock.drawnAt', worksOn: 'method.worksOn', differs: 'resource.differs', answers: 'account.answers', loose: 'account.loose', tradable: 'resource.tradable' });
// 读数依赖别的槽位已选值的命名空间（菜单投影时槽位未选，缺这些读数不算不过，到 resolve 再判；同 whenHolds 的 slot.* 口径）。依赖槽位的判据只在此一处列。
const SLOT_DEPENDENT = Object.freeze([NS.slot, NS.sameGovernor, NS.drawnAt, NS.worksOn, NS.differs, NS.answers]);
const slotDependent = (/** @type {string} */ key) => SLOT_DEPENDENT.some((ns) => key.startsWith(`${ns}${PATH_SEP}`));
// 落脚处判据读的维度（卷五 §2.1 :144 accessClass；access 族条目字段 needsGrant，卷五 :1171）与化身位置维度（卷五 §4.1 规则 14）。
// 形制维度（卷十九 §2.1 :107，词表族取表头）与形制条目字段 roofed（卷十九 §2.4 :203）：露天形制（roofed 非真）不作落脚处。
const FORM_DIM = 'form';
const ROOFED = 'roofed';
const POS_DIM = 'pos';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isEmpty = (v) => v === null || (Array.isArray(v) && v.length === 0) || (isObj(v) && Object.keys(v).length === 0);
const rowErr = (id, why) => new KernelError('E-ACT-ROW', {}, `action ${id}: ${why}`);
// 求值缺读数（rx.mjs 的缺读数错误带 key）：与别的求值失败区分。
const missingKey = (e) => (e !== null && typeof e === 'object' && typeof e.key === 'string' ? e.key : undefined);

/**
 * 槽位种类处理表（卷二 §1.9 slot_kind；本阶段 code、number 两种，text 未实现即不在表内，加载即拒）。每种三件事：
 * load 加载期核槽位声明并编成冻结槽位；offer 菜单投影给出该槽的候选或取值范围；pick 把意图里的值收窄成槽位值（不合即 E-ACT-SLOT）。
 * 意图里 code 槽的值放 slots、number 槽的值放 numbers（草案 §2.2 wire 形状），由 intentKey 指名。
 */
const SLOT_KINDS = Object.freeze({
  code: Object.freeze({
    intentKey: 'slots',
    load(ctx, s, at) {
      const targets = CODE_TARGETS.filter((t) => s[t] !== undefined && s[t] !== null);
      if (targets.length !== 1) throw new KernelError('E-ACT-ROW', {}, `${at}: exactly one of ${CODE_TARGETS.join(', ')}`);
      if (targets[0] === 'entityKind') throw new KernelError('E-ACT-ROW', {}, `${at}: ${targets[0]} slots not implemented in this stage`);
      if (targets[0] === OWN_ACCOUNT && s[OWN_ACCOUNT] !== true) throw new KernelError('E-ACT-ROW', {}, `${at}: ${OWN_ACCOUNT} must be true`);
      if (targets[0] === RECORD_KIND && !Object.hasOwn(RECORD_SOURCES, s[RECORD_KIND])) throw new KernelError('E-ACT-ROW', {}, `${at}: record kind ${JSON.stringify(s[RECORD_KIND])} has no source`);
      // 候选来源：数据表的行（tableRow）或词表族的条目（vocab）；筛选同一套（词表条目没有维度，筛选只能读命名空间读数，求值缺读数即不算过）。
      const source = s[targets[0]];
      if (targets[0] === TABLE_ROW && !ctx.registry.tables.has(source)) throw new KernelError('E-ACT-ROW', {}, `${at}: table ${JSON.stringify(source)} not registered`);
      if (targets[0] === VOCAB && !ctx.families.has(source)) throw new KernelError('E-ACT-ROW', {}, `${at}: vocab family ${JSON.stringify(source)} not registered`);
      const filters = s.filter === undefined ? [] : s.filter;
      if (!Array.isArray(filters)) throw new KernelError('E-ACT-ROW', {}, `${at}: filter must be a list`);
      // 词表族可与数据表同名：词表候选一律按没有维度编译，不借同名表的维度。
      const kind = targets[0] === TABLE_ROW ? source : null;
      // 记录候选同词表候选：没有维度，筛选只读命名空间读数。
      const filterTrees = Object.freeze(filters.map((f) => ctx.filterTree(f, kind, at)));
      // alike（可选，design_spec）：本槽各候选对「此刻做不做得成」没有差别（如挂单想要哪种货），准入只取第一个合格候选作证，不逐个试（见 offered）。
      if (s.alike !== undefined && typeof s.alike !== 'boolean') throw new KernelError('E-ACT-ROW', {}, `${at}: alike must be a boolean`);
      const alike = s.alike === true;
      if (targets[0] === OWN_ACCOUNT) return { [OWN_ACCOUNT]: true, filters: filterTrees, alike };
      if (targets[0] === RECORD_KIND) return { [RECORD_KIND]: source, filters: filterTrees, alike };
      return { [targets[0] === VOCAB ? VOCAB : 'table']: source, filters: filterTrees, alike };
    },
    offer(engine, state, row, slot, actor) {
      const ids = offeredOf(engine, state, row, actor).lists[slot.name];
      // 自己账户的候选线上只给资源代号（账户串、批次键不上线）；别的指向候选本身就是代号。ids 是同一份候选的原值，菜单的旁注与默认量接着用它，不再筛一遍。
      return { candidates: Object.hasOwn(slot, OWN_ACCOUNT) ? ids.map((id) => parseAccount(engine, id).resource) : ids, ids };
    },
    pick(engine, state, row, slot, v, actor) {
      const ids = offeredOf(engine, state, row, actor).lists[slot.name];
      if (!Number.isInteger(v) || v < 0 || v >= ids.length) throw new KernelError('E-ACT-SLOT', {}, `${row.id}: slot ${slot.name} candidate index out of range`);
      return ids[v];
    },
  }),
  number: Object.freeze({
    intentKey: 'numbers',
    load(ctx, s, at) {
      if (CODE_TARGETS.some((t) => s[t] !== undefined && s[t] !== null) || Object.hasOwn(s, 'filter')) throw new KernelError('E-ACT-ROW', {}, `${at}: number slot takes no code target or filter`);
      const min = ctx.boundOf(s.min, `${at} min`);
      const max = ctx.boundOf(s.max, `${at} max`);
      if (min > max || typeof s.unit !== 'string') throw new KernelError('E-ACT-ROW', {}, `${at}: needs min <= max and a unit`);
      // 默认量（可选）：suggest = {kind, from: [所依赖的 code 槽名…]}；kind 见 SUGGEST_KINDS，所依赖的槽种类在求默认量时核（suggestFor）。
      const suggest = s.suggest === undefined ? null : s.suggest;
      if (suggest !== null && (!isObj(suggest) || !SUGGEST_KINDS.includes(String(suggest.kind)) || !Array.isArray(suggest.from) || suggest.from.length < 1 || suggest.from.some((/** @type {unknown} */ n) => typeof n !== 'string'))) throw new KernelError('E-ACT-ROW', {}, `${at}: suggest must be {kind in ${SUGGEST_KINDS.join('/')}, from: [slot names]}`);
      // 这个数是哪个 code 槽所选资源的件数（of）：界面据此按所选资源的计量显示（measuresOf），不认哪个槽、哪种资源。
      // of 指的是记录槽（候选是记录 id，不是资源代号）时另给 ofLeg：这个数是所选记录哪条腿的资源的件数（腿名由记录来源的 legs 登记；如还价求量是所选那张单交出的货的件数）。
      if (s.of !== undefined && typeof s.of !== 'string') throw new KernelError('E-ACT-ROW', {}, `${at}: of must be a slot name`);
      if (s.ofLeg !== undefined && (typeof s.ofLeg !== 'string' || s.of === undefined)) throw new KernelError('E-ACT-ROW', {}, `${at}: ofLeg must be a leg name and goes with of`);
      // 缺省量（可选，design_spec）：数或读规则表的 RX（同上下限，加载期求成常数），须在上下限之内；没有 suggest 或 suggest 给不出时界面预填它、准入试解析取它（defaultOf），不写即退回下限。
      const preset = s.default === undefined ? null : ctx.boundOf(s.default, `${at} default`);
      if (preset !== null && (preset < min || preset > max)) throw new KernelError('E-ACT-ROW', {}, `${at}: default must lie within [min, max]`);
      return { min, max, unit: s.unit, ...(s.of === undefined ? {} : { of: s.of }), ...(s.ofLeg === undefined ? {} : { ofLeg: s.ofLeg }), ...(preset === null ? {} : { default: preset }), ...(suggest === null ? {} : { suggest: Object.freeze({ kind: suggest.kind, from: Object.freeze([...suggest.from]) }) }) };
    },
    offer(engine, state, row, slot, actor) {
      const of = row.slots.find((/** @type {{name: string}} */ x) => x.name === slot.of);
      const legs = of !== undefined && Object.hasOwn(of, RECORD_KIND) ? RECORD_SOURCES[of[RECORD_KIND]].legs : null;
      const byLeg = legs !== null && slot.ofLeg !== undefined && Object.hasOwn(legs, slot.ofLeg);
      if (slot.of !== undefined && (of === undefined || !(byLeg || (slot.ofLeg === undefined && (Object.hasOwn(of, OWN_ACCOUNT) || of[VOCAB] === RESOURCE_FAMILY))))) throw new KernelError('E-ACT-ROW', {}, `${row.id}.${slot.name}: of must name an own-account or resource slot of the same action, or a record slot together with one of its legs (ofLeg)`);
      // 记录槽的线上候选是记录 id：另按候选次序给每张记录那条腿的资源代号（ofResources），界面随所选记录换计量；候选与菜单同一份（offeredOf）。
      const ofResources = byLeg ? offeredOf(engine, state, row, actor).lists[of.name].map((/** @type {string} */ id) => {
        const rec = recordOf(engine, state, RECORD_SOURCES[of[RECORD_KIND]], actor, id);
        return rec === null ? null : legs[slot.ofLeg](rec);
      }) : null;
      return { range: Object.freeze({ min: slot.min, max: slot.max, unit: slot.unit, ...(slot.of === undefined ? {} : { of: slot.of }), ...(ofResources === null ? {} : { ofResources: Object.freeze(ofResources) }), ...(slot.default === undefined ? {} : { default: slot.default }) }) };
    },
    pick(engine, state, row, slot, v) {
      if (!Number.isInteger(v) || v < slot.min || v > slot.max) throw new KernelError('E-ACT-SLOT', {}, `${row.id}: slot ${slot.name} must be an integer in [${slot.min}, ${slot.max}]`);
      return v;
    },
  }),
});

/**
 * 效果族输出种类处理表（卷二 §3.9 outputs.kind）：本阶段只实现 primitive（草案 Q6：其余加载即 E-ACT-ROW）。
 * load 核 op 在原语目录、参数名是该原语的参数、idParams 只收两种明文来源，并编译 paramsRX。
 */
const OUTPUT_KINDS = Object.freeze({
  primitive: Object.freeze({
    load(ctx, out, at) {
      const prim = ctx.primitives.get(out.op);
      if (!prim) throw new KernelError('E-EFF-PRIMITIVE', {}, `${at}: op ${JSON.stringify(out.op)} not in primitives catalog`);
      const names = new Set([...Object.keys(prim.required || {}), ...Object.keys(prim.optional || {}),
        ...(prim.unless || []).flatMap((u) => [u.field, ...Object.keys(u.required || {})]),
        ...(prim.oneOf || []).flat().flatMap((alt) => Object.keys(alt))]);
      const paramsRX = isObj(out.paramsRX) ? out.paramsRX : {};
      const idParams = isObj(out.idParams) ? out.idParams : {};
      for (const p of [...Object.keys(paramsRX), ...Object.keys(idParams)]) {
        if (!names.has(p.split(PATH_SEP)[0])) throw new KernelError('E-EFF-PARAM', {}, `${at}: ${p} is not a parameter of ${out.op}`);
      }
      for (const [p, src] of Object.entries(idParams)) {
        if (src !== ID_TARGET && !(typeof src === 'string' && src.startsWith(CTX_PREFIX)) && !isProducedRef(src)) throw new KernelError('E-EFF-PARAM', {}, `${at}: idParams.${p} must be ${ID_TARGET}, ${CTX_PREFIX}<field> or ${PRODUCED_ROOT}${PATH_SEP}<k>`);
      }
      const trees = Object.fromEntries(Object.entries(paramsRX).map(([p, text]) => [p, ctx.compile(text, new Map(), 'E-EFF-RX', `${at} paramsRX.${p}`)]));
      return Object.freeze({ kind: out.kind, op: out.op, paramsRX: Object.freeze(trees), idParams: Object.freeze({ ...idParams }) });
    },
  }),
});

/**
 * 动作目录加载（卷九 §2.2 校验句；草案 §2、§6 第 12 条）。
 * @param world 装配期已有的登记 registry、世界数据副本 docData、词表 vocab、原语目录 primitives（Map）与规则层原语写者 primitiveWriters（Map，可缺；S2-L R0）
 */
export function loadActions(world) {
  const { registry, docData, vocab, primitives } = world;
  // 动作可达的原语有无处理函数：内核内置表（handlesOp）或规则层原语写者（S2-L 草案 §3 R0）。
  const writers = world.primitiveWriters instanceof Map ? world.primitiveWriters : new Map();
  const handled = (/** @type {string} */ op) => handlesOp(op) || writers.has(op);
  const families = isObj(vocab) && isObj(vocab.families) ? vocab.families : {};
  const entriesOf = (fam) => (isObj(families[fam]) && isObj(families[fam].entries) ? families[fam].entries : {});
  // RX 编译走规则层共用入口 rules/load/rx-compile.mjs（内部经公共部件 checkValue 的 rx 类型）；作用域 rules 供数据档读规则表值。
  const scope = rxScopeOf({ vocab, docData, rules: rulesViewOf(docData) });
  const compile = (text, dims, code, where) => compileRuleRX(scope, text, dims, where, code);
  const dimsOf = (kind) => {
    const doc = kind === null ? undefined : registry.tables.get(kind);
    return new Map(Object.entries(doc && isObj(doc.dimensions) ? doc.dimensions : {}));
  };
  const ctx = {
    registry, primitives, compile, handled, families: new Set(Object.keys(families)),
    // 对象筛选（卷九 §2.1 target_filter）：按候选所在表的维度编译，同一筛选用在不同表各编一次。
    filterTree(code, kind, at) {
      const entry = entriesOf(FAM.filter)[code];
      if (!isObj(entry)) throw new KernelError('E-ACT-ROW', {}, `${at}: filter ${JSON.stringify(code)} not in ${FAM.filter}`);
      const tree = compile(entry.whenRX, dimsOf(kind), 'E-ACT-ROW', `${at} filter ${code}`);
      return Object.freeze({ code, tree, dims: dimsOf(kind), knownDims: Object.freeze(knownDimsOf(tree)) });
    },
    // 数值槽上下限：数或 RX（读 rules.<代号>.<键>，加载期求成常数；卷九 :324 的上限经此引用规则表键），须为整数。
    boundOf(v, at) {
      const n = typeof v === 'number' ? v : evaluateRX(compile(v, new Map(), 'E-ACT-ROW', at), {}, {});
      if (!Number.isInteger(n)) throw new KernelError('E-ACT-ROW', {}, `${at}: bound must be an integer`);
      return n;
    },
  };

  // 效果族（卷二 §3.9）：族 id 与 family 字段一致；输出按种类处理表编。
  const effectsDoc = isObj(docData.effectsDoc) ? docData.effectsDoc : {};
  const effectFamilies = new Map();
  for (const [fid, fam] of Object.entries(effectsDoc)) {
    if (!isObj(fam) || fam.family !== fid || !Array.isArray(fam.outputs) || !isObj(fam.params)) throw new KernelError('E-EFF-OUTPUT', {}, `effect family ${fid}: needs family = id, outputs list and params map`);
    const outputs = fam.outputs.map((out, i) => {
      const at = `effect family ${fid} output ${i}`;
      const handler = isObj(out) && Object.hasOwn(OUTPUT_KINDS, out.kind) ? OUTPUT_KINDS[out.kind] : undefined;
      if (!handler) throw new KernelError('E-ACT-ROW', {}, `${at}: output kind ${JSON.stringify(out && out.kind)} not implemented in this stage`);
      return handler.load(ctx, out, at);
    });
    effectFamilies.set(fid, Object.freeze({ id: fid, params: Object.freeze({ ...fam.params }), outputs: Object.freeze(outputs) }));
  }

  const rows = new Map();
  for (const doc of Array.isArray(docData.actionDocs) ? docData.actionDocs : []) {
    for (const [id, row] of Object.entries(isObj(doc) ? doc : {})) {
      if (rows.has(id)) throw rowErr(id, 'appears twice');
      rows.set(id, loadRow(ctx, id, row, entriesOf, effectFamilies));
    }
  }
  // rules.act.advanceMaxMinutes 键须全覆盖 act_class（卷九 :324）。
  const classes = Object.keys(entriesOf(FAM.actClass)).sort();
  const covered = Object.keys(Object(ruleValue(docData, ACT_RULES, ADVANCE_MAX))).sort();
  if (classes.join() !== covered.join()) throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `rules.${ACT_RULES}.${ADVANCE_MAX} keys must cover ${FAM.actClass} exactly`);
  const origins = loadOrigins(registry, docData, entriesOf(FAM.origin));
  const groupOrder = (g) => Number(entriesOf(FAM.menuGroup)[g].order);
  const order = [...rows.values()].sort((a, b) => groupOrder(a.group) - groupOrder(b.group) || a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((r) => r.id);
  // 自主计划从目录里找出对应原语的动作类，避免用全局最长等待时间代替工时。
  const limits = new Map();
  for (const row of rows.values()) for (const call of row.calls) {
    for (const { op } of effectFamilies.get(call.family).outputs) {
      if (op !== 'craft' && op !== 'take') continue;
      const limit = Number(Object(ruleValue(docData, ACT_RULES, ADVANCE_MAX))[row.cls]);
      if (limits.has(op) && limits.get(op) !== limit) throw rowErr(row.id, 'ambiguous work limit for ' + op);
      limits.set(op, limit);
    }
  }
  return Object.freeze({ rows, families: effectFamilies, order: Object.freeze(order), origins, limits });
}

/** 一条动作行（卷九 §2.2 校验句的 S1 子集）。 */
function loadRow(ctx, id, row, entriesOf, effectFamilies) {
  if (!isObj(row)) throw rowErr(id, 'row must be an object');
  for (const k of Object.keys(row)) if (!Object.hasOwn(ROW_FIELDS, k)) throw rowErr(id, `unknown field ${k}`);
  for (const [k, use] of Object.entries(ROW_FIELDS)) {
    if (use === 'optional') continue;
    if (!Object.hasOwn(row, k)) throw rowErr(id, `missing field ${k}`);
    if (use === EMPTY && !isEmpty(row[k])) throw rowErr(id, `field ${k} must be empty (not implemented in this stage)`);
  }
  if (!Object.hasOwn(entriesOf(FAM.actClass), row.class)) throw rowErr(id, `class ${JSON.stringify(row.class)} not in ${FAM.actClass}`);
  if (!isObj(row.menu) || !Object.hasOwn(entriesOf(FAM.menuGroup), row.menu.group) || !Number.isInteger(row.menu.order)) throw rowErr(id, 'menu needs a registered group and an integer order');
  if (typeof row.intimate !== 'boolean' || typeof row.resumable !== 'boolean') throw rowErr(id, 'intimate and resumable must be booleans');
  // intimate 为真的行 consent 须非空（卷九 §2.2 校验句），consent 本阶段只收空 → 亲密行本阶段加载即拒。
  if (row.intimate) throw rowErr(id, 'intimate rows need consent, not implemented in this stage');
  // 活动记录（R9-1.3）本阶段未建：baseMinutes 只收 0（瞬时，耗时由效果给）。
  if (row.baseMinutes !== 0) throw rowErr(id, 'baseMinutes > 0 needs activities, not implemented in this stage');
  if (!isObj(row.slots)) throw rowErr(id, 'slots must be a map');
  // 固定槽是所有人都能操作的菜单形状。可选目标仅在有候选时列出，与固定槽共用编号、按 id 选择和准入。
  const targets = row.optionalSlots === undefined ? {} : row.optionalSlots;
  if (!isObj(targets)) throw rowErr(id, 'optionalSlots must be a map');
  for (const name of Object.keys(targets)) {
    const slot = targets[name];
    if (Object.hasOwn(row.slots, name) || !isObj(slot) || slot.kind !== 'code' || slot.required !== false) {
      throw rowErr(id, `optional target ${name} must be a distinct optional code slot`);
    }
  }
  const slotDefs = Object.freeze({ ...row.slots, ...targets });
  const slots = Object.keys(slotDefs).sort().map((name) => {
    const s = slotDefs[name];
    const at = `action ${id} slot ${name}`;
    if (!isObj(s) || typeof s.required !== 'boolean' || s.multi !== false) throw rowErr(id, `slot ${name}: needs required boolean and multi false (multi not implemented in this stage)`);
    const handler = Object.hasOwn(SLOT_KINDS, s.kind) ? SLOT_KINDS[s.kind] : undefined;
    if (!handler) throw rowErr(id, `slot ${name}: kind ${JSON.stringify(s.kind)} not implemented in this stage`);
    return Object.freeze({ name, kind: s.kind, required: s.required, ...handler.load(ctx, s, at) });
  });
  const when = row.whenRX === null ? null : ctx.compile(row.whenRX, new Map(), 'E-ACT-ROW', `action ${id} whenRX`);
  if (!isObj(row.effects) || Object.keys(row.effects).length !== DEGREES.length || !DEGREES.every((d) => Object.hasOwn(row.effects, d))) throw rowErr(id, 'effects must cover the five degrees');
  for (const d of DEGREES) {
    const ok = d === NO_CHECK_DEGREE ? Array.isArray(row.effects[d]) : row.effects[d] === null;
    if (!ok) throw rowErr(id, `effects.${d}: without check only ${NO_CHECK_DEGREE} is a list, the rest null`);
  }
  const calls = row.effects[NO_CHECK_DEGREE].map((call) => {
    const fam = isObj(call) ? effectFamilies.get(call.family) : undefined;
    if (!fam) throw new KernelError('E-EFF-FAMILY-UNKNOWN', {}, `action ${id}: effect family ${JSON.stringify(call && call.family)}`);
    if (!isObj(call.params)) throw new KernelError('E-EFF-PARAM', {}, `action ${id}: effectCall.params must be a map`);
    for (const [p, v] of Object.entries(call.params)) {
      const decl = fam.params[p];
      const dom = isObj(decl) && Array.isArray(decl.domain) ? decl.domain : null;
      if (dom === null || typeof v !== 'number' || (dom[0] !== null && v < dom[0]) || (dom[1] !== null && v > dom[1])) throw new KernelError('E-EFF-PARAM', {}, `action ${id}: ${call.family}.${p} not declared or out of domain`);
    }
    // 动作可达的原语都须有处理函数（草案 §2.2），否则菜单里会出现点了必拒的动作。
    for (const out of fam.outputs) if (!ctx.handled(out.op)) throw rowErr(id, `${call.family} outputs ${out.op}, which has no handler`);
    return Object.freeze({ family: call.family, params: Object.freeze({ ...call.params }) });
  });
  // 可选接收人记录槽只绑定到唯一一个声明了同名可选 id 的原语。拒绝覆盖效果族的显式赋值。
  const bindings = {};
  for (const s of slots.filter((slot) => !slot.required || slot[RECORD_KIND] === HOLDER_RECORD)) {
    const outputs = calls.flatMap((call) => effectFamilies.get(call.family).outputs)
      .filter((out) => ctx.primitives.get(out.op).optional?.[s.name] === (s[OWN_ACCOUNT] ? 'account' : 'id'));
    if (s.required || outputs.length !== 1 || Object.hasOwn(outputs[0].idParams, s.name) || Object.hasOwn(outputs[0].paramsRX, s.name)) {
      throw rowErr(id, 'ambiguous recipient slot ' + s.name);
    }
    bindings[s.name] = outputs[0].op;
  }
  return Object.freeze({ id, slotDefs, bindings: Object.freeze(bindings), cls: row.class, slots: Object.freeze(slots), when, calls: Object.freeze(calls), group: row.menu.group, order: row.menu.order, resumable: row.resumable });
}

/**
 * 出身条目（卷四 §2.4 origin 族；设计册 14 §3.6、§4.7）：gate 为空或是 rules.playerOrigins 的一个布尔键，起始物须是已登记的数据行。
 * 返回开放的出身代号集（开关为假的不进；只影响新建档的候选，设计册 §4.7 :238）。
 */
function loadOrigins(registry, docData, entries) {
  const open = new Set();
  for (const [code, e] of Object.entries(entries)) {
    const gate = isObj(e) ? e[GATE_FIELD] : undefined;
    const items = isObj(e) && Array.isArray(e[ITEMS_FIELD]) ? e[ITEMS_FIELD] : null;
    if (items === null || items.some((it) => !isObj(it) || !registry.hasLoaded(it.item) || !Number.isInteger(it.n) || it.n < 1)) {
      throw new KernelError('E-DIM-REF-MISSING', {}, `${FAM.origin} ${code}: ${ITEMS_FIELD} must list registered data rows with n >= 1`);
    }
    if (gate === null) { open.add(code); continue; }
    const v = typeof gate === 'string' ? ruleValue(docData, ORIGINS, gate) : undefined;
    if (typeof v !== 'boolean') throw new KernelError('E-DIM-DOMAIN-RANGE', {}, `${FAM.origin} ${code}: ${GATE_FIELD} must name a boolean key of rules.${ORIGINS}`);
    if (v) open.add(code);
  }
  return Object.freeze({ open: Object.freeze(open) });
}

/** 目录（装配期挂 engine.actions）；没有即本局世界数据未带动作目录，调用即拒。 */
function catalogOf(engine) {
  if (!engine.actions) throw new KernelError('E-ACT-UNKNOWN', {}, 'no action catalog in this world data');
  return engine.actions;
}

/** 某实体行（或以它为模板新建的实体）的出身代号；没有即 null。表取登记（不写表名）。 */
function originOf(engine, state, id) {
  const kind = engine.registry.kindOfLoaded(id);
  if (kind === undefined) return null;
  const v = dimOrNull(engine, state, kind, id, ORIGIN_DIM)?.value;
  return typeof v === 'string' ? v : null;
}

/**
 * 动作侧 RX 的命名空间读数（唯一来源；行与筛选的 whenRX、效果族 paramsRX 同用）：键即命名空间读数键。
 * 化身集合 = 有在世玩家席位边的实体（rules/social/control.mjs#controlledEntities；卷九 R9-3.9）。
 * @param {{act?: string, actor?: string | null, slots?: Record<string, string | number>, candidate?: string}} at
 * @returns {Record<string, string | number | boolean>}
 */
export function nsReadsFor(engine, state, at) {
  const avatars = controlledEntities(engine, state);
  /** @type {Record<string, string | number | boolean>} */
  const reads = { [NS.avatarCount]: avatars.length };
  // 行动者在不在世界里（物理前提，玩家与居民同一处判；惰性求，只有动作行的可用条件读它）。只给玩家看菜单由 menuOf 核观察者，不在这里判。
  Object.defineProperty(reads, NS.present, { enumerable: true, get: () => typeof at.actor === 'string' && presentInWorld(engine, state, at.actor) });
  Object.defineProperty(reads, NS.reshaping, { enumerable: true, get: () => typeof at.actor === 'string' && reshapingOf(engine, state, at.actor) !== null });
  // 本动作所属动作类一次推进的上限（卷九 :324 rules.act.advanceMaxMinutes）：效果族经它把总时间上限交给写者，不在效果族里写死动作类。
  if (typeof at.act === 'string') reads[NS.actMax] = Number(Object(ruleValue(engine.docData, ACT_RULES, ADVANCE_MAX))[catalogOf(engine).rows.get(at.act).cls]);
  // 候选的出身开放与否惰性求（只有读它的筛选才求，别的表的候选不读出身维度）。
  if (typeof at.candidate === 'string') {
    Object.defineProperty(reads, NS.originOpen, { enumerable: true, get: () => {
      const origin = originOf(engine, state, at.candidate);
      return origin !== null && catalogOf(engine).origins.open.has(origin);
    } });
    // 候选物种可否扮演：判据在 body/species.mjs#playableRow（开局储备同用）；表取登记（不写表名）。
    Object.defineProperty(reads, NS.speciesPlayable, { enumerable: true, get: () => {
      const kind = engine.registry.kindOfLoaded(at.candidate);
      const doc = kind === undefined ? undefined : engine.registry.tables.get(kind);
      const row = doc && isObj(doc.rows) ? doc.rows[String(at.candidate)] : undefined;
      return isObj(row) && playableRow(engine, row);
    } });
    // 候选可否作开局落脚处（S2-P 主会话 Q1 甲）：有建筑足迹（卷五规则 2、11）、某个祖先是已开放地点（卷十 R10-12.7），形制有顶（form 所指词表条目 roofed 为真），且不是已知要许可才能进的地点
    // （accessClass 读得到且所指 access 条目 needsGrant 为真即筛掉，卷五 §4.13；读不到不筛，进入权判定待 S2-R2）。落脚处判据只在此一处。
    Object.defineProperty(reads, NS.lodgeable, { enumerable: true, get: () => lodgeable(engine, state, String(at.candidate)) });
    // 候选材料可否作取用水源（ALIVE-1 PR-A）：被登记成取用水源资源的材料（rules/economy/ledger.mjs#takeableMaterials，从资源条目的 material 字段与去处推出，不认材料代号）。
    Object.defineProperty(reads, NS.takeable, { enumerable: true, get: () => typeof at.actor === 'string' && takeableMaterials(engine).includes(String(at.candidate)) && accessible(engine, state, sightOf(engine, state, at.actor)).stocks.has(String(at.candidate)) });
    // 候选地点能不能作取用点（resource-field.mjs#drawablePoint，与写者 planTake 同一处判在场）：人此刻就在那儿的取用设施，或人就站在其中、有散装固体可取的存量单元。
    // 取用必须到场（李白 12-11 收口三裁定 a）：不在跟前的井不列，要打水先走过去；没有行动者即假。
    Object.defineProperty(reads, NS.drawable, { enumerable: true, get: () => typeof at.actor === 'string' && placeTreeHas(engine, String(at.candidate)) && sightOf(engine, state, at.actor).includes(String(at.candidate)) && drawablePoint(engine, state, at.actor, String(at.candidate)) });
    // 候选地点是不是行动者此刻的此处取用点（人就在那个取用点上，standsIn）：就地吃喝取用点的存量（ingest.stock 要人在取用点上，不替人走路）；没有行动者即假。
    Object.defineProperty(reads, NS.here, { enumerable: true, get: () => typeof at.actor === 'string' && placeTreeHas(engine, String(at.candidate)) && standsIn(engine, state, at.actor, String(at.candidate)) });
    // 候选取用方法做得了某个取用点接着的存量（harvest-methods 行的 stockKinds）。
    Object.defineProperty(reads, NS.methodUsable, { enumerable: true, get: () => {
      if (typeof at.actor !== 'string') return false;
      const { kinds } = accessible(engine, state, sightOf(engine, state, at.actor));
      return Object(ruleRow(engine.docData, 'harvestMethods', String(at.candidate))).stockKinds.some((/** @type {string} */ k) => kinds.has(k));
    } });
    // 候选账户是不是实物（资源条目有物品字段，ledger.mjs#physicalItemOf 与存放写者同一处判）、是不是已放下（落点有值，ledger.mjs#lotSpot；ALIVE-1 PR-B0）。只有账户候选读，别的候选不碰。
    Object.defineProperty(reads, NS.physical, { enumerable: true, get: () => physicalItemOf(engine, parseAccount(engine, at.candidate).resource) !== null });
    Object.defineProperty(reads, NS.putDown, { enumerable: true, get: () => lotSpot(engine, state, String(at.candidate)) !== null });
    // 候选账户里那一件行动者能不能穿上、是不是正穿着（place/stow.mjs#wearSwap，与存放写者同一处判）；没有行动者即假。
    Object.defineProperty(reads, NS.wearable, { enumerable: true, get: () => typeof at.actor === 'string' && wearSwap(engine, state, at.actor, String(at.candidate), false) !== null });
    Object.defineProperty(reads, NS.contained, { enumerable: true, get: () => typeof at.actor === 'string' && takeoutSwap(engine, state, at.actor, String(at.candidate)) !== null });
    Object.defineProperty(reads, NS.worn, { enumerable: true, get: () => typeof at.actor === 'string' && wearSwap(engine, state, at.actor, String(at.candidate), true) !== null });
    // 候选账户里的货对行动者有没有供给（能吃或能喝；ingest.mjs#ingestible 与摄入写者同一处判）；没有行动者即假。
    // 候选地点算不算步行的目的地（认得、在所列范围内、是走得到的别处；见 walkable，travel/walk.mjs#walkTarget 与步行写者同一处判）；没有行动者即假。
    Object.defineProperty(reads, NS.walkable, { enumerable: true, get: () => typeof at.actor === 'string' && walkable(engine, state, at.actor, String(at.candidate)) });
    Object.defineProperty(reads, NS.ingestible, { enumerable: true, get: () => typeof at.actor === 'string' && ingestible(engine, state, at.actor, String(at.candidate)) });
    // 候选资源是不是实物（资源条目有物品字段，ledger.mjs#physicalItemOf；铜钱也是）；不是资源条目即假。
    Object.defineProperty(reads, NS.resPhysical, { enumerable: true, get: () => Object.hasOwn(Object(Object(engine.vocab.families[LEDGER_FAM.resource]).entries), String(at.candidate)) && physicalItemOf(engine, String(at.candidate)) !== null });
    // 候选要约挂在行动者此刻所在地点、是行动者自己挂的（economy/offers.mjs#offerHere 与视图同一处判）；不是要约或没有行动者即假。
    Object.defineProperty(reads, NS.offerHere, { enumerable: true, get: () => {
      const o = recordOf(engine, state, RECORD_SOURCES[OFFER_RECORD], at.actor, at.candidate);
      return o !== null && typeof at.actor === 'string' && offerHere(engine, state, at.actor, o);
    } });
    // 候选要约是不是摆着的单（不是议价串里当面说的话；续期只列摆着的单，economy/offers.mjs#requireRenewable 同一条）；行动者看不见它即假。
    Object.defineProperty(reads, NS.offerListing, { enumerable: true, get: () => recordOf(engine, state, RECORD_SOURCES[OFFER_RECORD], at.actor, at.candidate)?.replyTo === null });
    // 候选配方要的工具此刻齐不齐（item/craft.mjs#stationHere 与写者同一处判工具）；不是配方行或没有行动者即假。
    Object.defineProperty(reads, NS.station, { enumerable: true, get: () => typeof at.actor === 'string' && engine.registry.kindOfLoaded(at.candidate) === 'recipe' && stationHere(engine, state, at.actor, String(at.candidate)) });
    // 候选资源能不能在持有人之间换主（economy/offers.mjs#tradable，与挂单预核同一张转让性表）；不是资源条目即假。
    Object.defineProperty(reads, NS.tradable, { enumerable: true, get: () => Object.hasOwn(Object(Object(engine.vocab.families[LEDGER_FAM.resource]).entries), String(at.candidate)) && tradable(engine, String(at.candidate)) });
    Object.defineProperty(reads, NS.offerMine, { enumerable: true, get: () => typeof at.actor === 'string' && recordOf(engine, state, RECORD_SOURCES[OFFER_RECORD], at.actor, at.candidate)?.maker === at.actor });
    // 候选账户里的货能不能当面交出（economy/trade.mjs#availablePiece，与成交写者同一处判）：挂单、还价的出物候选读它。
    Object.defineProperty(reads, NS.loose, { enumerable: true, get: () => availablePiece(engine, state, String(at.candidate)) });
  }
  for (const [name, v] of Object.entries(at.slots || {})) {
    reads[`${NS.slot}${PATH_SEP}${name}`] = v;
    // 该槽所选要约由行动者应单时付的账户（economy/offers.mjs#payingAccount）；该槽选的不是要约或没有行动者即缺读数。
    if (typeof v === 'string' && typeof at.actor === 'string') {
      const actor = at.actor;
      Object.defineProperty(reads, `${NS.payFrom}${PATH_SEP}${name}`, { enumerable: true, get: () => {
        const o = recordOf(engine, state, RECORD_SOURCES[OFFER_RECORD], actor, v);
        return o === null ? undefined : payingAccount(engine, state, actor, o);
      } });
    }
    // 候选与该槽所选地点同属一个统治组织（S2-TP1 C；主会话问2 丑：子站点按坐标改挂后「属于某村」由卷八辖区定，不看包含树，卷八 :1708 勘误 1123k32、卷十 :499）。
    // 统治归属只经 rules/polity/govern.mjs#governorOf；任一端无主即假。
    if (typeof at.candidate === 'string' && typeof v === 'string') {
      const candidate = at.candidate;
      Object.defineProperty(reads, `${NS.sameGovernor}${PATH_SEP}${name}`, { enumerable: true, get: () => {
        const a = placeTreeHas(engine, candidate) ? governorOf(engine, state, candidate) : null;
        const b = placeTreeHas(engine, v) ? governorOf(engine, state, v) : null;
        return a !== null && b !== null && a.org === b.org;
      } });
      // 以下几项把子槽的候选与该槽所选联动起来（收口四）：判法都在各自的规则模块里，这里只转交。
      // 候选存量是该槽所选取用点取得出的（place/resource-field.mjs#drawnAt）；该槽选的不是地点即假。
      Object.defineProperty(reads, `${NS.drawnAt}${PATH_SEP}${name}`, { enumerable: true, get: () => placeTreeHas(engine, v) && drawnAt(engine, state, v).some((d) => d.stock === candidate) });
      // 候选取用方法做得了该槽所选的存量（place/resource-field.mjs#methodWorks，与取用写者同一处读）；没有行动者即假。
      Object.defineProperty(reads, `${NS.worksOn}${PATH_SEP}${name}`, { enumerable: true, get: () => typeof at.actor === 'string' && methodWorks(engine, state, at.actor, v, candidate) });
      // 候选资源与该槽所选账户里的货不是同一种（economy/offers.mjs#differs：一张单两头不能是同一种货）。
      Object.defineProperty(reads, `${NS.differs}${PATH_SEP}${name}`, { enumerable: true, get: () => differs(engine, v, candidate) });
      // 候选账户里的货与该槽所选要约交出的不是同一种（还价拿出来的不能就是对方卖的那种；同 differs）；该槽选的不是要约即假。
      Object.defineProperty(reads, `${NS.answers}${PATH_SEP}${name}`, { enumerable: true, get: () => {
        const o = recordOf(engine, state, RECORD_SOURCES[OFFER_RECORD], at.actor, v);
        return o !== null && differs(engine, candidate, o.give.resource);
      } });
    }
  }
  return reads;
}

/**
 * 菜单列不列这处目的地（李白 12-03 第二轮裁定 Q7）：本聚落（或无主地）的地点照旧交步行读法判；别的聚落只列步行路网与本聚落驻地直连的邻近聚落的驻地与公共交易点。
 * 只管菜单列什么，走不走得动仍由步行读法与写者判。
 * 邻镇的公共交易点（postOf）不进开局的群体先验（commonOf 只带邻镇驻地）：走到邻镇亲眼见了才认得（social/observer.mjs#seeTown），认得之后这里才列得出（菜单先按 sightOf 收）。
 * 阶段性简化 H：act_walk 菜单只列本聚落地点与一跳邻聚落驻地、市集；原因：多跳长途行程规划（宿营、补给、分段中断、地图点选）未建（前置依赖；底层 walk 原语已支持多跳）；退场里程碑：多跳旅途规划与地图导航界面落地后拆除一跳限制，改按主观已知地图自由选点。
 * @param {string} actor @param {string} place @returns {boolean}
 */
function listedDestination(engine, state, actor, place) {
  if (obligationsKnown(engine, state, actor, clockMinute(engine, state)).some((r) => r.place === place || r.deliver.source === place)) return true;
  const there = governorOf(engine, state, place);
  if (there === null) return true;
  const pos = dim(engine, state, kindOfEntity(engine, state, actor), actor, POS_DIM).value;
  const here = zoneAt(engine, state, pos);
  const home = here === null ? null : governorOf(engine, state, here);
  if (home === null || home.org === there.org || !isSettlementOrg(engine, state, home.org) || !isSettlementOrg(engine, state, there.org)) return true;
  const seatOf = (/** @type {string} */ org) => String(dim(engine, state, ORG_KIND, org, 'seat').value);
  const seat = seatOf(there.org);
  return adjacentByRoad(engine, seatOf(home.org)).includes(seat) && (place === seat || place === postOf(engine, state, there.org));
}

/**
 * 行动者知道的地点与此刻所在地点链（菜单的可见集、目的地、取用点与取用对象只列这些；G-08，李白 12-07 线 6 裁定，亮圳 12-07 a 项方案一：开局只知道出身聚落的公共地标与通往邻近聚落的大路，
 * 别处须走过去亲见或听人说；social/observer.mjs#knownPlaces）。
 * @param {string} actor @returns {string[]}
 */
function sightOf(engine, state, actor) {
  const pos = dimOrNull(engine, state, kindOfEntity(engine, state, actor), actor, POS_DIM)?.value;
  const chain = pos === undefined || pos === null ? [] : placeChainOf(engine, state, pos);
  const at = clockMinute(engine, state);
  const disclosed = obligationsKnown(engine, state, actor, at).flatMap((r) => [r.place, ...(r.deliver.source ? [r.deliver.source] : [])]);
  return [...new Set([...knownPlaces(engine, state, actor, at), ...disclosed, ...chain])];
}

/**
 * 这处算不算步行的目的地候选（place.walkable 读数；只定范围，不判此刻走不走得动）：行动者认得、在菜单列的范围内（listedDestination），而且是走得到的别处
 * （travel/walk.mjs#walkTarget：不是此刻站着的那一处、平常有路可走，与步行写者同一处判）。此刻走不动（超重、不清醒）由准入试解析带写者的原因说明。
 * @param {string} actor @param {string} place @returns {boolean}
 */
function walkable(engine, state, actor, place) {
  return sightOf(engine, state, actor).includes(place) && listedDestination(engine, state, actor, place) && walkTarget(engine, state, actor, place);
}

/**
 * 行动者在不在世界里（actor.present 读数）：没有终止，且位置 pos 读得到（组织、没有实体化的人没有位置）。
 * @param {string} id @returns {boolean}
 */
function presentInWorld(engine, state, id) {
  return !terminated(engine, state, id).ok && dimOrNull(engine, state, kindOfEntity(engine, state, id), id, POS_DIM) !== null;
}

/**
 * 地点候选可否作开局落脚处（place.lodgeable 读数，见 nsReadsFor）。不是地点行即假。
 * @param {string} id @returns {boolean}
 */
function lodgeable(engine, state, id) {
  const { placeTree, footprints } = engine.bake;
  if (!placeTree.parentOf.has(id) || footprints.cellsOf(id).length === 0) return false;
  if (!placeTree.ancestorsOf(id).some((/** @type {string} */ p) => placeOpen(engine, state, p))) return false;
  // 形制须有顶（roofed 为真）：露天形制（井、露天场）不是落脚处。有足迹的建筑必有 form（bakeFootprints 的 need 加载期核过），读不到即数据坏，同它报 E-DIM-STRUCT-FIELD，不拿默认值顶替。
  const form = dimOrNull(engine, state, placeTree.kind, id, FORM_DIM);
  if (form === null) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `lodgeable: ${placeTree.kind} ${id} has a footprint but no ${FORM_DIM}`);
  const formFam = Object(Object(engine.registry.tables.get(placeTree.kind).dimensions)[FORM_DIM]).vocab;
  if (Object(Object(Object(engine.vocab.families[formFam]).entries)[form.value])[ROOFED] !== true) return false;
  return needsGrant(engine, state, id) !== true;
}

/**
 * 行动者此刻是不是就在 place 这个取用点上（place.here 读数；读不到位置为假）：place 是他的此处取用点之一（social/observer.mjs#hereDrawn →
 * place/resource-field.mjs#drawPointsAt 唯一判法，与就地吃喝写者的 sourceHere、取用写者的在场核对、眼前的取用点余量同一处判）。
 * @param {string} actor @param {string} place @returns {boolean}
 */
function standsIn(engine, state, actor, place) {
  return hereDrawn(engine, state, actor).includes(place);
}

/**
 * 化身此刻所在（菜单 here）：{place: zoneAt(pos), chain: [place, …祖先]}；pos 读不到或不在任何已建足迹里为 null。
 * 此处所属聚落（here.place 的统治组织）持有现役法阵时另带 circle {holder 掌管组织, host 宿主建筑（告诉玩家法阵在哪）, tier 档}（S2-TP1）；所属聚落没有法阵即不带此键（主会话 TP 接口约定）。
 * @param {string} subject @returns {Readonly<{place: string, chain: readonly string[], circle?: Readonly<{holder: string, host: string, tier: unknown}>}> | null}
 */
function hereOf(engine, state, subject) {
  const fact = dimOrNull(engine, state, kindOfEntity(engine, state, subject), subject, POS_DIM);
  if (fact === null) return null;
  const pos = fact.value;
  const chain = placeChainOf(engine, state, pos);
  if (chain.length === 0) return null;
  // 此处所属聚落（here.place 的统治组织，governorOf）持有现役法阵时带 circle；判定只调 governorOf、circlesOf（主会话审 diff 必须改 2）。
  const ruler = governorOf(engine, state, chain[0]);
  const circle = ruler === null ? undefined : circlesOf(engine, state).find((c) => c.holder === ruler.org);
  return Object.freeze({ place: chain[0], chain, ...(circle === undefined ? {} : { circle }) });
}

/**
 * 筛选树里 known(维度) 读的维度名（升序去重）。known 对缺读数回假而不抛缺读数（kernel/rx.mjs），passes 逐个补读的办法补不到它，所以这些维度在求值前先读好。
 * @param {unknown} node @returns {string[]}
 */
function knownDimsOf(node) {
  /** @type {Set<string>} */
  const out = new Set();
  const walk = (/** @type {unknown} */ n) => {
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (!isObj(n)) return;
    const o = Object(n);
    if (o.op === T.rx_op.agg && o.rel === null && Array.isArray(o.args)) for (const a of o.args) if (isObj(a) && Object(a).op === T.rx_op.dim) out.add(String(Object(a).key));
    Object.values(o).forEach(walk);
  };
  walk(node);
  return [...out].sort();
}

/**
 * 一个候选过不过本槽全部筛选：缺哪个维度读数就经 dim 补读哪个（读不到即缺读数，不算过）；缺的不是本表维度也不算过。known(维度) 读的维度先读好（读不到就不绑定，known 为假）。
 */
function passes(engine, state, slot, id, actor, chosen) {
  const reads = nsReadsFor(engine, state, { actor, candidate: id, slots: chosen });
  return slot.filters.every((f) => {
    const bound = {};
    for (const key of f.knownDims) {
      if (!f.dims.has(key)) continue;
      const fact = dimOrNull(engine, state, slot.table, id, key);
      if (fact !== null) bound[key] = fact.value;
    }
    for (;;) {
      try { return evaluateRX(f.tree, { dim: bound }, reads) === true; } catch (e) {
        const key = missingKey(e);
        if (key === undefined) throw e;
        if (chosen === undefined && slotDependent(key)) return true;
        // 分成时没有托管账户，差异筛选没有对照物。已选了账户时仍须核对。
        if (chosen && key.startsWith(NS.differs + PATH_SEP) && !Object.hasOwn(chosen, key.slice(NS.differs.length + 1))) return true;
        if (Object.hasOwn(bound, key) || !f.dims.has(key)) return false;
        const fact = dimOrNull(engine, state, slot.table, id, key);
        if (fact === null) return false;
        bound[key] = fact.value;
      }
    }
  });
}

/**
 * 槽位候选的范围（R9-1.2）：tableRow 槽取该数据表的行、vocab 槽取该词表族的条目（按 id 排序），经各筛选 whenRX 筛过。这只是「与此时此地有关的」那些；
 * 菜单与 resolve 的 shape 段给出、认的候选，是其中过了写者准入的（offeredOf），两处读同一份。
 * @param {string} actId @param {string} slotName @param {string | null} actor @returns {string[]}
 */
function candidatesOf(engine, state, actId, slotName, actor) {
  const row = catalogOf(engine).rows.get(actId);
  const slot = row ? row.slots.find((s) => s.name === slotName && hasCandidates(s)) : undefined;
  if (!slot) throw new KernelError('E-ACT-SLOT', {}, `${actId}: no code slot ${slotName}`);
  // 自己账户：行动者此刻能上手的账户（place/reach.mjs#graspable：本人名下伸手拿得到的，后面接同放在这一处、有权拿的别人的；放在别处的不在内）；没有行动者即没有候选。
  const ids = Object.hasOwn(slot, OWN_ACCOUNT)
    ? (actor === null ? [] : graspable(engine, state, actor))
    : Object.hasOwn(slot, RECORD_KIND) ? RECORD_SOURCES[slot[RECORD_KIND]].known(engine, state, actor).map(RECORD_SOURCES[slot[RECORD_KIND]].idOf)
    : Object.keys(Object.hasOwn(slot, 'table') ? engine.registry.tables.get(slot.table).rows : Object(Object(engine.vocab.families[slot.vocab]).entries)).sort();
  return ids.filter((id) => passes(engine, state, slot, id, actor));
}

/** 是否烘焙层地点树上的地点。 @param {string} id */
const placeTreeHas = (engine, id) => engine.bake.placeTree.parentOf.has(id);

/**
 * 意图收窄的 shape 段（与菜单投影同一套槽位处理表）：意图里每个值按所在槽的种类收窄；未声明、种类不对、缺必填一律 E-ACT-SLOT。
 * @returns {{values: Record<string, string | number>, tables: Record<string, string>}}
 */
export function shapeOf(engine, state, actId, intent, actor) {
  const row = catalogOf(engine).rows.get(actId);
  const byName = new Map(row.slots.map((s) => [s.name, s]));
  for (const [kind, h] of Object.entries(SLOT_KINDS)) {
    const given = intent[h.intentKey] === undefined ? {} : intent[h.intentKey];
    if (!isObj(given)) throw new KernelError('E-ACT-SLOT', {}, `${h.intentKey} must be a map`);
    for (const name of Object.keys(given)) if (!byName.has(name) || SLOT_KINDS[byName.get(name).kind] !== h) throw new KernelError('E-ACT-SLOT', {}, `${row.id}: no ${kind} slot ${name}`);
  }
  const values = {};
  const tables = {};
  for (const s of row.slots) {
    const h = SLOT_KINDS[s.kind];
    const given = isObj(intent[h.intentKey]) ? intent[h.intentKey] : {};
    if (!Object.hasOwn(given, s.name)) {
      if (s.required) throw new KernelError('E-ACT-SLOT', {}, `${row.id}: slot ${s.name} is required`);
      continue;
    }
    values[s.name] = h.pick(engine, state, row, s, given[s.name], actor);
    if (Object.hasOwn(s, 'table')) tables[s.name] = s.table;
  }
  // 下标按菜单投影的同一列表取（列表不随已选槽变，下标稳定）；全部槽取定后，带已选槽位值把每个 code 槽的所选候选再过一次筛选，
  // 依赖别的槽位的读数（SLOT_DEPENDENT）此时才判，不合即 E-ACT-SLOT（主会话 TP1 C 问1 乙；同 whenHolds 的 slot.* 口径）。
  for (const s of row.slots) {
    if (!hasCandidates(s) || !Object.hasOwn(values, s.name)) continue;
    if (!passes(engine, state, s, String(values[s.name]), actor, values)) throw new KernelError('E-ACT-SLOT', {}, `${row.id}: slot ${s.name} candidate ${values[s.name]} does not fit the chosen slots`);
  }
  return { values, tables };
}

/**
 * 可用条件（whenRX，只读命名空间读数）：空即恒真。菜单投影时槽位未选，读 slot.* 的缺读数不算不过（到 resolve 再判）。
 * @param {{actor: string | null, slots?: Record<string, string | number>}} at @param {boolean} slotsKnown
 */
export function whenHolds(engine, state, actId, at, slotsKnown) {
  const row = catalogOf(engine).rows.get(actId);
  if (row.when === null) return true;
  try { return evaluateRX(row.when, {}, nsReadsFor(engine, state, { ...at, act: actId })) === true; } catch (e) {
    const key = missingKey(e);
    if (key === undefined) throw e;
    return !slotsKnown && key.startsWith(`${NS.slot}${PATH_SEP}`);
  }
}

// 准入试解析里写者的拒收分三种（按错误码，不认动作与原语）：
// 带原因的世界内拒绝（E-ACT-PRECONDITION 且带 reason 事实）与行动者自身做不了（E-ACT-CAPACITY 不清醒或能力不够、E-ACT-BUSY 正忙）——要告诉玩家「此刻做不了」；
// 世界里这个组合此刻不成立而拒因没有给玩家看的 reason（E-ACT-PRECONDITION 不带 reason）、这种货不可转让（E-LEDGER-TRANSFER-RESTRICTED）——不列也不说。
// 别的错一律照抛，不当作做不了（收口五，李白 12-13）：参数不合（E-EFF-PARAM）、所指的行不存在（E-DIM-REF-MISSING）、写者未建（E-ACT-WRITER-NOT-READY）是配置或调用写坏了——
// 菜单给出的候选与默认量本该都是合法的组合，合法组合在世界里做不成须由写者按世界内的原因拒；把这三种码悄悄吞成「不列」会把数据与代码的错藏起来。数据坏、读不出同样照抛。
const ADMIT_REFUSED = Object.freeze(['E-ACT-PRECONDITION', 'E-ACT-CAPACITY', 'E-ACT-BUSY', 'E-LEDGER-TRANSFER-RESTRICTED']);
const ADMIT_UNABLE = Object.freeze(['E-ACT-CAPACITY', 'E-ACT-BUSY']);
const ADMIT_WORLD = 'E-ACT-PRECONDITION';
const REASON = 'reason';

/** 写者的拒收：码与给玩家看的事实（reason 代号与数）。 @typedef {Readonly<{code: string, facts: Readonly<Record<string, null | boolean | number | string>>}>} Refusal */
/** 一组取定的 code 槽（槽名 → 候选原值）与写者对它的答复（null 即做得成）。 @typedef {{ids: Record<string, string>, verdict: Refusal | null}} Leaf */
/** 一行动作此刻给出的候选（见 offered）。 @typedef {{ok: boolean, lists: Record<string, string[]>, admitted: Leaf[] | null, told: ReadonlyArray<Readonly<{act: string, actionId: string, group: string, slots: Readonly<Record<string, string>>, code: string, facts: Refusal['facts']}>>}} Offered */

/** 这条拒收要不要告诉玩家（见 ADMIT_REFUSED 上的说明）。 @param {Refusal} v @returns {boolean} */
const tellable = (v) => ADMIT_UNABLE.includes(v.code) || (v.code === ADMIT_WORLD && typeof v.facts[REASON] === 'string');

/** 用到才算、只算一次。 @template T @param {() => T} read @returns {() => T} */
function once(read) {
  /** @type {{value: T} | null} */
  let got = null;
  return () => (got ??= { value: read() }).value;
}

/** 行动者此刻感觉到的各条需要，压得重的在前（默认量按它挑先补哪条；status/need.mjs#needCourses）。 @param {Parameters<typeof needCourses>[0]} engine @param {object} state @param {string} actor */
const pressing = (engine, state, actor) => needCourses(engine, state, actor, clockMinute(engine, state)).filter((c) => c.s > 0n).sort((a, b) => (a.s > b.s ? -1 : a.s < b.s ? 1 : 0));

/**
 * 准入试解析（收口四：可供性 = 准入，李白 12-13 裁定）：把一行动作在这组槽位值下展开成的效果原语提案，交内核唯一的准入入口 kernel/transaction.mjs#admitProposal——
 * 核正忙、解析段与写入期试写：与提交时 startActivity 同一处判正忙（isBusy）、同一个 resolve（原语目录、参数、内置处理函数与规则层写者的准入解析段），
 * 再把提交时那一笔事务里的写入（开工写入 begin、落账试写、记活动记录）由内核试写一遍、无条件整笔撤回——问完状态原样，事件、日志簿、请求编号都不留痕。
 * 数值槽取菜单的默认量（defaultOf）。解析段过得了、只在写入期才拒的，在这里就拦下，不上菜单。开工写入里行动者没了的不算拒收（如开工那一刻把亏空结算到此刻、已过致死线：
 * 提交时那是真发生的、照样提交，回包说原因；李白 12-13 R7），菜单照列。
 * 做得成为 null；被拒为拒收的码与事实（见 ADMIT_REFUSED）；别的错照抛。本文件不自己写任何「能不能做」的条件。
 * @param {string} actor @param {Record<string, string>} chosen 取定的 code 槽 @param {() => ReturnType<typeof pressing>} courses @returns {Refusal | null}
 */
function verdictOf(engine, state, row, actor, chosen, courses) {
  try {
    /** @type {Record<string, string | number>} */
    const values = { ...chosen };
    /** @type {Record<string, string>} */
    const tables = {};
    for (const s of row.slots) {
      if (SLOT_KINDS[s.kind] === SLOT_KINDS.number) values[s.name] = defaultOf(engine, state, row, s, actor, chosen, courses);
      if (Object.hasOwn(s, 'table')) tables[s.name] = String(s.table);
    }
    const ctx = { act: row.id, actor, target: actor, slot: values, slotTable: tables };
    // 与提交同一个内核准入入口（正忙、原语与参数核对、处理函数查找与准入解析段，加写入期试写后整笔撤回）；缺处理函数照抛 E-EFF-PRIMITIVE（不在 ADMIT_REFUSED 里），不静默放行上菜单。
    admitProposal(engine, state, { effects: row.calls.flatMap((call) => effects(engine, state, call.family, ctx)).map((out) => ({ op: out.op, ...out.params })) }, actor);
    return null;
  } catch (e) {
    if (!(e instanceof KernelError) || !ADMIT_REFUSED.includes(e.code)) throw e;
    return Object.freeze({ code: e.code, facts: factsOf(e) });
  }
}

/**
 * 槽位的父槽：它的筛选读了哪个槽的所选值（slotReadBy）；没有为 null。子槽的候选随父槽所选联动（级联），准入按「父槽在前」逐层取值。
 * @returns {string | null}
 */
const parentOf = (slot) => (slot.filters ?? []).map((f) => slotReadBy(f.tree)).find((x) => x !== null && x !== undefined) ?? null;

/**
 * 一行动作此刻给出的候选（菜单投影与 resolve 的 shape 段同读这一份，R9-1.2；状态没变只算一次）：
 * lists 各 code 槽的候选原值（下标即意图里的候选编号）；ok 这一行此刻做不做得成（有一组取值过了写者的准入）；admitted 过了准入的各组取值；
 * told 是范围内、写者此刻拒了、要告诉玩家原因的（「此刻做不了」，见 toldOf）。
 * 做法：各槽先按筛选取范围（candidatesOf：与此时此地有关的），再按父槽在前的次序逐层取值（子槽的筛选带着已选的父槽再过一遍），每一组完整取值交写者试解析（verdictOf）。
 * 声明 alike 的槽（各候选对做不做得成没有差别）只取第一个合格的作证，候选仍给范围内的全部。
 * 还没有行动者（开局建档）谈不上「此刻做不做得了」：候选即范围，不试解析。
 * @param {string | null} actor @returns {Offered}
 */
function offeredOf(engine, state, row, actor) {
  return stateMemo(state, engine, [OFFERED_MEMO, row.id, String(actor)], () => offered(engine, state, row, actor), WHOLE_STATE);
}
const OFFERED_MEMO = 'rules/act/catalog.mjs#offeredOf';

/** offeredOf 的取值（不缓存）。 @param {string | null} actor @returns {Offered} */
function offered(engine, state, row, actor) {
  const slots = row.slots.filter(hasCandidates);
  /** @type {Record<string, string[]>} */
  const scope = Object.fromEntries(slots.map((s) => [s.name, candidatesOf(engine, state, row.id, s.name, actor)]));
  if (actor === null) return { ok: slots.every((s) => !s.required || scope[s.name].length > 0), lists: scope, admitted: null, told: [] };
  // 父槽在前：每轮取出父槽已经排好（或没有父槽）的那些；筛选互相引用成环的行排不完，是动作行写坏了。
  const order = [];
  while (order.length < slots.length) {
    const ready = slots.filter((s) => !order.includes(s) && (parentOf(s) === null || !slots.some((x) => x.name === parentOf(s)) || order.some((x) => x.name === parentOf(s))));
    if (ready.length === 0) throw new KernelError('E-ACT-ROW', {}, `${row.id}: slot filters depend on each other in a cycle`);
    order.push(...ready.filter((s) => s[RECORD_KIND] === 'commissionSource'), ...ready.filter((s) => s[RECORD_KIND] !== 'commissionSource'));
  }
  const courses = once(() => pressing(engine, state, actor));
  /** @type {Leaf[]} */
  const leaves = [];
  const descend = (/** @type {number} */ depth, /** @type {Record<string, string>} */ chosen) => {
    if (depth === order.length) {
      leaves.push({ ids: chosen, verdict: verdictOf(engine, state, row, actor, chosen, courses) });
      return;
    }
    const s = order[depth];
    if (!s.required) descend(depth + 1, chosen);
    // 没有父槽的槽，范围已经筛过（candidatesOf），不必再筛一遍；有父槽的带着已选的父槽把筛选再过一遍。
    const fits = parentOf(s) === null ? scope[s.name] : scope[s.name].filter((id) => passes(engine, state, s, id, actor, chosen));
    const allowed = chosen.source && s.name === 'want'
      ? commissionProducts(engine, state, actor, chosen.source, clockMinute(engine, state)).filter((id) => fits.includes(id))
      : fits;
    for (const id of s.alike === true ? allowed.slice(0, 1) : allowed) descend(depth + 1, { ...chosen, [s.name]: id });
  };
  descend(0, {});
  const admitted = leaves.filter((l) => l.verdict === null);
  /** @type {Record<string, string[]>} */
  const lists = Object.fromEntries(slots.map((s) => [s.name, admitted.length === 0 ? [] : s.alike === true ? scope[s.name] : scope[s.name].filter((id) => admitted.some((l) => l.ids[s.name] === id))]));
  return { ok: admitted.length > 0, lists, admitted, told: toldOf(engine, row, slots, leaves) };
}

/**
 * 「此刻做不了」的清单（李白 12-13 裁定：外地、无关的不列；此处相关、写者此刻拒了的，带写者的原拒因告诉玩家）：范围内被拒、拒因说得出的各组取值，
 * 按同一条拒因（码与事实都相同）合成一项，只带这几组里取值相同的槽——全部目的地都因超重走不了，就是一项「走不了：超重」，不逐个地点重复。
 * alike 的槽只是作证用的那一个，不带。槽值给线上的代号（自己账户槽给资源代号，不出账户串）。
 * @param {ReadonlyArray<Leaf>} leaves @returns {Offered['told']}
 */
function toldOf(engine, row, slots, leaves) {
  /** @type {Map<string, Array<{ids: Record<string, string>, verdict: Refusal}>>} */
  const groups = new Map();
  for (const l of leaves) {
    if (l.verdict === null || !tellable(l.verdict)) continue;
    const key = JSON.stringify([l.verdict.code, l.verdict.facts]);
    groups.set(key, [...(groups.get(key) ?? []), { ids: l.ids, verdict: l.verdict }]);
  }
  return [...groups.values()].map((ls) => {
    const [first] = ls;
    const shared = slots.filter((s) => Object.hasOwn(first.ids, s.name) && s.alike !== true && ls.every((l) => l.ids[s.name] === first.ids[s.name]));
    const shown = Object.fromEntries(shared.map((s) => [s.name, Object.hasOwn(s, OWN_ACCOUNT) ? parseAccount(engine, first.ids[s.name]).resource : first.ids[s.name]]));
    return Object.freeze({ act: row.id, actionId: actionIdOf(row), group: row.group, slots: Object.freeze(shown), code: first.verdict.code, facts: first.verdict.facts });
  });
}

/**
 * 可做之事投影（R9-1.2）：可用（whenRX）且此刻做得成的行（offeredOf.ok：有一组取值过了写者的准入），按菜单组序、组内序；
 * 每行给 code 槽候选 id 列表（slots）与数值槽取值范围（numbers），只代号与数值，显示名由前端查语言包。
 * 不变量（收口四）：这里列出的每一行、每一组经级联放行的候选，按默认量提交，写者必接。可用但此刻做不成的，原因在 unavailable 里（toldOf），不进可执行清单。
 * @param {string | null} actor
 */
function affordances(engine, state, actor) {
  const cat = catalogOf(engine);
  const out = [];
  /** @type {Array<Offered['told'][number]>} */
  const unavailable = [];
  for (const id of cat.order) {
    if (!whenHolds(engine, state, id, { actor }, false)) continue;
    const row = cat.rows.get(id);
    const off = offeredOf(engine, state, row, actor);
    unavailable.push(...off.told);
    if (!off.ok) continue;
    const slots = {};
    const numbers = {};
    for (const s of row.slots) {
      const given = SLOT_KINDS[s.kind].offer(engine, state, row, s, actor);
      if (given.range) numbers[s.name] = given.range;
      if (given.candidates && (s.required || given.candidates.length > 0)) slots[s.name] = Object.freeze(given.candidates);
    }
    const cascade = cascadeOf(engine, state, row, off, actor);
    const notes = notesOf(engine, state, row, actor, off.lists);
    const suggest = suggestOf(engine, state, row, actor, off.lists);
    const optional = Object.fromEntries(row.slots.filter((x) => !x.required && x[RECORD_KIND] !== HOLDER_RECORD && Object.hasOwn(slots, x.name)).map((x) => [x.name, true]));
    out.push(Object.freeze({ act: id, actionId: actionIdOf(row), group: row.group, ...(Object.keys(optional).length ? { optional } : {}), slots: Object.freeze(slots), numbers: Object.freeze(numbers), ...(cascade === null ? {} : { cascade }), ...(notes === null ? {} : { notes }), ...(suggest === null ? {} : { suggest }), ...(row.resumable === true ? { resumable: true } : {}) }));
  }
  return { list: Object.freeze(out), unavailable: Object.freeze(unavailable) };
}

/**
 * 候选的旁注（李白 12-06 批；同名的多批货、多件器物在下拉里分不清；想要的货太多要把手边的排前面）：与槽的线上候选逐项对应。
 * 自己账户槽：该批的件数 qty（按账户串里的持有人读余额，家户的、无主的批次照实给）与逐件物的耐久 durability（没磨过或不是逐件物为 null）。资源词表槽（候选是资源代号）：qty 是本人名下这种资源的总件数，durability 恒 null，pin = 'held'（本人名下有）、
 * 'offered'（此地有人挂着拿它换东西的单）或 null；服务端候选仍然全开（不限议价），pin 只供界面排序与分组，不参与任何判定。界面只给重名的几项加注、把 pin 的置前。
 * @param {{id: string, slots: ReadonlyArray<{name: string}>}} row @param {string | null} actor @param {Record<string, string[]>} ids 本次菜单各槽的候选原值
 * 表行槽候选是配方行（线 9，李白 12-07 裁定④）：做一批的预计分钟 minutes 与把握档 sure（item/craft.mjs#craftHint，本人读数，只给档不给百分比；读不出技能为 null）。
 * @returns {Record<string, Array<{qty: string, durability: number | null, pin?: string | null} | {minutes: number, sure: string} | null>> | null}
 */
function notesOf(engine, state, row, actor, ids) {
  /** @type {Record<string, Array<{qty: string, durability: number | null, pin?: string | null} | {minutes: number, sure: string} | null>>} */
  const out = {};
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, 'account')).instanceLotPrefix);
  for (const s of row.slots) {
    if (actor === null) continue;
    // 数据表槽装配后存成 table 键（见上 load）。
    if (Object.hasOwn(s, 'table') && ids[s.name] !== undefined && ids[s.name].some((id) => engine.registry.kindOfLoaded(id) === 'recipe')) {
      out[s.name] = ids[s.name].map((recipe) => (engine.registry.kindOfLoaded(recipe) === 'recipe' ? craftHint(engine, state, actor, recipe) : null));
      continue;
    }
    const mine = accountsOf(engine, state, actor);
    if (Object.hasOwn(s, OWN_ACCOUNT)) {
      out[s.name] = ids[s.name].map((account) => {
        const { key } = parseAccount(engine, account);
        const instance = key.startsWith(prefix) ? key.slice(prefix.length) : null;
        const durability = instance === null ? null : dimOrNull(engine, state, kindOfEntity(engine, state, instance), instance, 'durability')?.value;
        return { qty: String(balance(engine, state, account)), durability: typeof durability === 'number' ? durability : null };
      });
    } else if (Object.hasOwn(s, VOCAB) && s[VOCAB] === RESOURCE_FAMILY) {
      const held = new Set(mine.filter((a) => a.balance > 0n).map((a) => a.resource));
      const offered = new Set((offersInView(engine, state, actor) ?? []).filter((o) => !o.mine).map((o) => o.give.resource));
      out[s.name] = ids[s.name].map((resource) => ({
        qty: String(mine.filter((a) => a.resource === resource).reduce((n, a) => n + a.balance, 0n)), durability: null, pin: held.has(resource) ? 'held' : offered.has(resource) ? 'offered' : null,
      }));
    }
  }
  return Object.keys(out).length === 0 ? null : out;
}

/**
 * 数值槽对一组取定的 code 槽的默认量（李白 12-06 批 B2；收口四）：槽声明了 suggest 时由它的种类给——
 * serving：物品与存量的「一餐」「一饮」，身体吸收得了的、胃装得下的、现有的取最少，压得最重的需要优先（status/ingest.mjs#ingestFor、ingestStockFor，与居民自己拿主意用的同一份）；
 *   依赖一个自己账户槽，或（地点槽，存量槽）。
 * effort：取用的投入分钟，把这一趟取得到的取完要多久（place/resource-field.mjs#effortFor，问的是取用写者自己的计划）；依赖（存量槽，方法槽）。
 * 给不出（对任何需要都没用、人不在场、取不到）为 null。依赖的槽对不上即动作行写坏了（E-ACT-ROW）。
 * @param {string} actor @param {Record<string, string>} chosen @param {() => ReturnType<typeof pressing>} courses @returns {number | null}
 */
function suggestFor(engine, state, row, slot, actor, chosen, courses) {
  const deps = slot.suggest.from.map((/** @type {string} */ n) => row.slots.find((x) => x.name === n));
  const [first, second, ...more] = slot.suggest.from.map((/** @type {string} */ n) => chosen[n]);
  const bad = () => new KernelError('E-ACT-ROW', {}, `${row.id}.${slot.name}: suggest ${slot.suggest.kind} does not fit the slots it names (${slot.suggest.from.join(', ')})`);
  if (deps.includes(undefined) || first === undefined || more.length > 0) throw bad();
  const serve = (/** @type {(c: ReturnType<typeof pressing>[number]) => {effect: Record<string, unknown>} | null} */ plan) => {
    for (const c of courses()) {
      const got = plan(c);
      if (got !== null) return Number(got.effect.qty);
    }
    return null;
  };
  if (slot.suggest.kind === SUGGEST_KINDS[0]) {
    if (second === undefined && Object.hasOwn(deps[0], OWN_ACCOUNT)) return serve((c) => ingestFor(engine, state, actor, first, c));
    if (second === undefined || !placeTreeHas(engine, first)) throw bad();
    const d = drawnAt(engine, state, first).find((x) => x.stock === second);
    return d === undefined ? null : serve((c) => ingestStockFor(engine, state, actor, first, d, c));
  }
  if (second === undefined) throw bad();
  return effortFor(engine, state, actor, first, second);
}

/**
 * 数值槽在一组取定的 code 槽下的默认量（准入试解析与界面预填同一个数）：槽的默认量（suggestFor）收在槽的上下限里；没有声明或给不出即槽声明的缺省量（default，如挂单的缺省时长），再没有即槽的下限。
 * @param {string} actor @param {Record<string, string>} chosen @param {() => ReturnType<typeof pressing>} courses @returns {number}
 */
function defaultOf(engine, state, row, slot, actor, chosen, courses) {
  const v = slot.suggest === undefined ? null : suggestFor(engine, state, row, slot, actor, chosen, courses);
  return v === null ? slot.default ?? slot.min : Math.min(Math.max(v, slot.min), slot.max);
}

/**
 * 给界面的默认量表（wire 形状不变）：数值槽声明了 suggest 时，按所依赖的 code 槽的每个候选给一个默认量（suggestFor，收在槽的上下限里），界面据所选候选预填；给不出的为 null，界面退回槽的下限。
 * 值总是整数矩阵 values[第一个槽的候选下标][第二个槽的候选下标 | 0]。
 * @param {string | null} actor @param {Record<string, string[]>} ids 本次菜单各槽的候选原值
 * @returns {Record<string, {by: string[], values: Array<Array<number | null>>}> | null}
 */
function suggestOf(engine, state, row, actor, ids) {
  if (actor === null) return null;
  /** @type {Record<string, {by: string[], values: Array<Array<number | null>>}>} */
  const out = {};
  const courses = once(() => pressing(engine, state, actor));
  for (const s of row.slots) {
    if (s.suggest === undefined) continue;
    const [a, b] = s.suggest.from;
    if (ids[a] === undefined || (b !== undefined && ids[b] === undefined)) throw new KernelError('E-ACT-ROW', {}, `${row.id}.${s.name}: suggest.from names a slot the action offers no candidates for`);
    const cell = (/** @type {Record<string, string>} */ chosen) => {
      const v = suggestFor(engine, state, row, s, actor, chosen, courses);
      return v === null ? null : Math.min(Math.max(v, Number(s.min)), Number(s.max));
    };
    out[s.name] = { by: [...s.suggest.from], values: ids[a].map((x) => (b === undefined ? [cell({ [a]: x })] : ids[b].map((y) => cell({ [a]: x, [b]: y })))) };
  }
  return Object.keys(out).length === 0 ? null : out;
}

/** 筛选树里读了哪个槽（slot.<槽> 或 place.sameGovernor.<槽>）；没有为 null。 @param {unknown} tree @returns {string | null} */
function slotReadBy(tree) {
  const t = Object(tree);
  if (t.op === 'ns' && SLOT_DEPENDENT.includes(t.ns) && Array.isArray(t.arg) && typeof t.arg[0] === 'string') return t.arg[0];
  for (const child of [...(Array.isArray(t.items) ? t.items : []), ...(Array.isArray(t.args) ? t.args : []), t.left, t.right, t.arg0].filter((x) => x !== undefined && x !== null && typeof x === 'object')) {
    const hit = slotReadBy(child);
    if (hit !== null) return hit;
  }
  return null;
}

/**
 * 级联（李白 12-06 批 F；收口四）：某槽的候选依赖另一个槽的所选值（如落脚处依赖所选出生地、取用对象依赖所选取用点）时，菜单给出对应关系
 * {子槽: {by: 父槽, allow: [对每个父候选，子候选里合格的下标…]}}，前端据此随父槽的选择只列合格的子候选。服务端 resolve 照旧完整核对。
 * 合格 = 这一对取值出现在某一组过了写者准入的取值里（off.admitted）；没有试解析的（还没有行动者）与 alike 的槽按筛选带父槽所选再过一遍。没有依赖即 null。
 * @param {Offered} off @param {string | null} actor
 * @returns {Record<string, {by: string, allow: number[][]}> | null}
 */
function cascadeOf(engine, state, row, off, actor) {
  /** @type {Record<string, {by: string, allow: number[][]}>} */
  const out = {};
  for (const s of row.slots) {
    if (!hasCandidates(s)) continue;
    if (actor !== null && s.name === 'want' && off.lists.source?.length) {
      out[s.name] = { by: 'source', allow: off.lists.source.map((p) => {
        const goods = commissionProducts(engine, state, actor, p, clockMinute(engine, state));
        return off.lists[s.name].flatMap((id, i) => goods.includes(id) ? [i] : []);
      }) };
      continue;
    }
    const by = parentOf(s);
    if (by === null || off.lists[by] === undefined) continue;
    const parent = row.slots.find((x) => x.name === by);
    const byFilter = off.admitted === null || s.alike === true || parent.alike === true;
    const together = (/** @type {string} */ p, /** @type {string} */ c) => (byFilter ? passes(engine, state, s, c, actor, { [by]: p }) : off.admitted.some((l) => l.ids[by] === p && l.ids[s.name] === c));
    out[s.name] = { by, allow: off.lists[by].map((p) => off.lists[s.name].flatMap((c, i) => (together(p, c) ? [i] : []))) };
  }
  return Object.keys(out).length === 0 ? null : out;
}

/**
 * 菜单条目的稳定动作标识（PLAY1 李白 12-02 全甲）：取动作行代号（每行在菜单里至多一条，代号不随候选次序与菜单下标变）。
 * 标识与动作的对应只在这一处：投影用 actionIdOf，上行用 actOfActionId。
 * @param {{id: string}} row @returns {string}
 */
const actionIdOf = (row) => row.id;

/**
 * 上行的 actionId 换回动作代号：不是本局目录里任何一行的标识即 null（由调用方按 E-ACT-UNKNOWN 拒）。
 * @param {string} actionId @returns {string | null}
 */
export function actOfActionId(engine, actionId) {
  const cat = catalogOf(engine);
  for (const row of cat.rows.values()) if (actionIdOf(row) === actionId) return row.id;
  return null;
}

/**
 * 按候选 id 选槽（PLAY1 李白 12-02 全甲）：targets {槽: 候选 id} 在菜单投影给该槽的同一份线上候选表（SLOT_KINDS.code.offer，内经 candidatesOf）里换成候选编号，与 slots 合并后交 shapeOf；
 * 不随菜单下标漂移。自己账户槽线上只给资源代号，同一代号可出现多次（两件同样的锅）：此时按 id 选不出唯一一件，拒并带 why_target_ambiguous，调用方改按编号选（有 stateSeq 护着，编号对得上它看到的那份菜单）。
 * 同一槽也给了编号（slots）时两者须指同一候选，对不上即拒（why_target_gone）。槽不是 code 槽、id 此刻不在候选之列或对不上，一律 E-ACT-SLOT（后几种带 reason 事实）。
 * @param {string} actId @param {unknown} targets @param {unknown} slots @param {string | null} actor @returns {Record<string, unknown>}
 */
export function slotsOfTargets(engine, state, actId, targets, slots, actor) {
  if (!isObj(targets)) throw new KernelError('E-ACT-SLOT', {}, 'targets must be a map');
  /** @type {Record<string, unknown>} */
  const out = isObj(slots) ? Object.assign({}, slots) : {};
  const row = catalogOf(engine).rows.get(actId);
  for (const [name, id] of Object.entries(targets)) {
    const slot = row.slots.find((s) => s.name === name && hasCandidates(s));
    if (slot === undefined) throw new KernelError('E-ACT-SLOT', {}, `${actId}: no code slot ${name}`);
    const shown = SLOT_KINDS.code.offer(engine, state, row, slot, actor).candidates;
    // 同一槽编号与 id 都给了：编号所指须正是这个 id（页面看到的那份菜单与此刻对不上即拒），编号照用。
    if (Object.hasOwn(out, name)) {
      const given = out[name];
      if (typeof given !== 'number' || shown[given] !== String(id)) throw new KernelError('E-ACT-SLOT', { reason: 'why_target_gone' }, `${actId}: slot ${name} index ${out[name]} is not ${JSON.stringify(id)} now`);
      continue;
    }
    const at = shown.indexOf(String(id));
    if (at < 0) throw new KernelError('E-ACT-SLOT', { reason: 'why_target_gone' }, `${actId}: ${JSON.stringify(id)} is not a candidate of slot ${name} now`);
    if (shown.lastIndexOf(String(id)) !== at) throw new KernelError('E-ACT-SLOT', { reason: 'why_target_ambiguous' }, `${actId}: ${JSON.stringify(id)} names more than one candidate of slot ${name}, pick by index`);
    out[name] = at;
  }
  return out;
}

/**
 * 未指名行动者时的缺省行动者（审卡第一轮 ① 选 A）：本局尚无玩家化身即 null（开局建档），恰一个即取它，多于一个不唯一即拒（码由调用方给）。
 * 化身认定读玩家席位边（rules/social/control.mjs#controlledEntities；S2-H）。
 * @param {string} code 不唯一时的拒收码 @returns {string | null}
 */
export function defaultActor(engine, state, code) {
  const avatars = controlledEntities(engine, state);
  if (avatars.length > 1) throw new KernelError(code, {}, 'no actor given and the player avatar is not unique');
  return avatars.length === 1 ? avatars[0] : null;
}

/**
 * 菜单（S1-3b 经 world.menu 调；主会话 11-26 裁定）：subjectId 为空即取缺省行动者（尚无化身为开局菜单，已有唯一化身即按化身投影）；给了须是本局玩家化身，否则 E-DISPLAY-SUBJECT。
 * visible：S1 的可见集 = 主体（若有）与已开放地点（主观视图卷二十二未建，草案 §1 第 18 行）。self：身上（钱与持有，S1-4）。纯读，不写状态、不进日志。
 * @param {string | null} subjectId
 */
export function menuOf(engine, state, subjectId) {
  const subject = subjectId === undefined || subjectId === null ? defaultActor(engine, state, 'E-DISPLAY-SUBJECT') : subjectId;
  if (subject !== null && !controlledByPlayer(engine, state, subject)) throw new KernelError('E-DISPLAY-SUBJECT', {}, 'menu subject must be null or a player avatar');
  // 我在哪（S2-P 主会话 Q12 甲）：化身 pos 所在地点与祖先链，只给 id；没有化身或没有 pos 为 null。链并入可见集。
  const here = subject === null ? null : hereOf(engine, state, subject);
  // 可见集：有化身即化身与 TA 知道的地点（含所在地点链，sightOf）；还没有化身的开局菜单列已开放地点（选出生地用，不是世界内的知情）。
  const visible = subject === null ? [...openPlacesOf(engine, state)] : [...new Set([subject, ...sightOf(engine, state, subject)])];
  // 此刻（S2-T1 草案 §5）：第几天、日内分钟、历法、季节、节气、天气，纯派生；没有化身只给系统时间。
  // 要约（PLAY1 买卖入口）：此地对我摆着的与我自己挂的（economy/offers.mjs#offersInView），没有化身为 null。
  // 眼前（scene）与记得的别处（recalled）：都出自此处投影与知情库（social/observer.mjs#sceneView、sourcesRecalled；总纲 G-08：眼前的现看，别处只给上次亲见的），没有化身为 null。
  const at = clockMinute(engine, state);
  const recalled = subject === null ? null : Object.freeze({ sources: sourcesRecalled(engine, state, subject, at) });
  // 可执行的清单与「此刻做不了」的清单出自同一趟准入（affordances）：前者按默认量提交必成，后者带写者的原拒因，只读、不可点。
  const can = affordances(engine, state, subject);
  return Object.freeze({ affordances: can.list, unavailable: can.unavailable, visible: Object.freeze(visible), here, now: nowOf(engine, state, subject), self: selfOf(engine, state, subject), obligations: obligationsKnown(engine, state, subject, at), offers: offersInView(engine, state, subject), scene: subject === null ? null : sceneView(engine, state, subject, at), recalled, measures: measuresOf(engine) });
}

/**
 * 物理资源的计量（李白 12-06 批 B1，12-07 终裁）：账本里一件就是一个计量单位，界面不能把 24005 当 24005 件显示。每个资源给 {kind, perUnit, per}：
 * perUnit = 账本一件合多少个小单位，per = 一个大单位合几个小单位。展示用的大小单位代号在规则数据（rules.act.measureUnits），换算倍率一律由单位表 _units.json 派生
 * （requireUnitMultiple，不是整数倍即报错），代码与界面都不写换算数。不认任何物品代号：
 * volume：液体取用的产物（ledger.mjs#liquidStockOf）——一件合「一个存量单位折成的小单位数 ÷ 一个存量单位折几件」；
 * mass：物品行有 bulkForm 的散料——一件的 massKg（单位取维度表头）换成质量小单位；
 * piece：成件的东西，一件就是一件（没有大单位，per 为 1）。
 * 阶段性简化：取用配对之外的液体（油、蜜、奶、醋）还按质量显示——物品行没有常态物态（item.json 的 possibleMatterStates 489 行全空，材料同时列固态与液态密度，推不出常态）；
 * 退场条件：物品行填了常态物态后，按它与材料密度给 volume。不是物品的资源（份额、权益）不列。按资源代号升序，世界数据不变即不变（memo）。
 * @returns {ReadonlyArray<Readonly<{resource: string, kind: string, perUnit: number, per: number}>>}
 */
function measuresOf(engine) {
  return worldMemo(engine.docData, [MEASURE_MEMO], () => {
    const units = Object(ruleValue(engine.docData, 'act', 'measureUnits'));
    const times = (/** @type {unknown} */ unit, /** @type {unknown} */ base) => requireUnitMultiple(engine.docData, unit, base);
    const per = Object.freeze({ mass: times(units.mass.large, units.mass.small), volume: times(units.volume.large, units.volume.small) });
    return Object.freeze(Object.keys(Object(Object(engine.vocab.families[RESOURCE_FAMILY]).entries)).sort().flatMap((resource) => {
      const item = physicalItemOf(engine, resource);
      if (item === null) return [];
      const measure = (/** @type {string} */ kind, /** @type {number} */ perUnit, /** @type {number} */ big) => [Object.freeze({ resource, kind, perUnit, per: big })];
      const liquid = liquidStockOf(engine, resource);
      if (liquid !== null) return measure('volume', times(liquid.unit, units.volume.small) / liquid.ratio, per.volume);
      if (dimOrNull(engine, null, 'item', item, 'bulkForm') === null) return measure('piece', 1, 1);
      const massKg = Number(dim(engine, null, 'item', item, 'massKg').value);
      return measure('mass', massKg * times(headerOf(engine, 'item', 'massKg').unit, units.mass.small), per.mass);
    }));
  });
}
const MEASURE_MEMO = 'rules/act/catalog.mjs#measures';

/**
 * 身上（S1-4 主会话 Q2 甲；S2-K1a 加 skills）：化身名下的账户（ledger.mjs#accountsOf，去掉账户串与批次键）与持有边（holdings.mjs#holdingsOf 全列，不按种类筛），只给代号、id 与数。
 * 没有化身为 null。template 是被持物品建档时记的模板行 id（kernel/dimensions.mjs#templateOf），供界面查物品名；不是物品的（地点、组织、人）或手写行为 null。
 * carried、stored 只列余额大于 0 的账户（全账仍看 accounts）。放在别处的货只凭记得的：上次看见之后那里的变化不反映，忘了就不列（去全知，总纲 G-08）。
 * @param {string | null} subject
 */
function selfOf(engine, state, subject) {
  if (subject === null) return null;
  // 名下的账户按本人此刻知道的给（social/observer.mjs#holdingsKnown；李白 12-11 收口三裁定 d）：随身的与不是实物的自知现读，放在脚下的现看，放在别处的只给上次亲见的数。
  const at = clockMinute(engine, state);
  const known = holdingsKnown(engine, state, subject, at);
  const accounts = known.map((a) => Object.freeze({ resource: a.resource, purpose: a.purpose, balance: String(a.balance) }));
  // 随身与存放（PLAY1）：同一批账户分两表，accounts 照旧全列，所以三者恒一致。随身只列实物：不是物品的账户（份额、元核）不在身上拿着，全账仍看 accounts。
  const carried = known.filter((a) => !a.put && a.balance > 0n && physicalItemOf(engine, a.resource) !== null).map((a) => Object.freeze({ resource: a.resource, purpose: a.purpose, balance: String(a.balance) }));
  // 存放的另给所在地点；不在跟前、凭记得给出的另带 seenAgo：这个数是多少分钟之前看见的（此刻就在跟前现看的不带）。
  const stored = known.filter((a) => a.put && a.balance > 0n).map((a) => Object.freeze({ resource: a.resource, purpose: a.purpose, balance: String(a.balance), place: a.place, ...(a.seenAt === null ? {} : { seenAgo: at - a.seenAt }) }));
  // 需要（PLAY1）：need.mjs#needCourses 全列（需要表的行 id、所挂状态与此刻严重度 0–1），不点名任何一项生理读数；不适用的条目本来就不列。
  const needs = terminated(engine, state, subject).ok ? [] : needCourses(engine, state, subject, clockMinute(engine, state)).map((c) => Object.freeze({ need: c.row.id, status: c.row.status, severity: fixedToNumber8(c.s) }));
  const holdings = holdingsOf(engine, state, subject).map((e) => Object.freeze({ kind: e.kind, subject: e.subject, template: kindOfEntity(engine, state, e.subject) === 'item' ? templateOf(state, e.subject) : null }));
  // 技能（卷十四 :480 skillsOf 的列表，按代号升序；band 是 skillBand 的显示档，SK-7 只供显示）。
  const skills = skillsOf(engine, state, subject).map((x) => Object.freeze({ skill: x.skill, base: x.base, value: x.value, band: skillBand(engine, state, subject, x.skill) }));
  return Object.freeze({ subject, reshape: reshapingOf(engine, state, subject), accounts: Object.freeze(accounts), carried: Object.freeze(carried), stored: Object.freeze(stored), needs: Object.freeze(needs), holdings: Object.freeze(holdings), skills: Object.freeze(skills) });
}
