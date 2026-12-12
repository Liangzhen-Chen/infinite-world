// 开局住处的口粮与器具（ALIVE-1；亮圳已批每户、无家户者 1 锅 2 罐与 30 天基础口粮存住处，李白 12-01 批 L3c）。
// 【客观历史初始锚点】只在第 0 日经 src_genesis 按上界存进未物化储备一次（opening-reserve.mjs），个体物化时（哪天都行）按真实身体从储备划到住处；之后吃完就没有了，不补发；拆除条件写在 starter_kit 条目 basis：农产与交易闭环跑通，或开局改为历史预跑。
// 错峰（李白 12-04）：器具不是人人全新、存盐不是家家一样多——器具耐久与存货天数按户确定性抽取（总纲 2.6），账只经 src_genesis。
// 东西放在住处地上（批次落点），记在家户名下；没有家户的人记在本人名下。口粮件数 = ⌈天数 × Σ 成员（基准日需 ÷ 每件实得供给）⌉，按成员各自的身体算，不是人均配额。
// 发什么、几天在词表 starter_kit 的条目里（规则表不放实体代号），由 rules.gen.homeProvision 指名；不认任何物品、家户或来历代号。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimOrNull } from '../../kernel/dimensions.mjs';
import { governorOf, ORG_KIND } from '../polity/govern.mjs';
import { kindOfEntity, readPath } from '../../kernel/storage.mjs';
import { fixedUnits8, fixedDivide8 } from '../../kernel/det-math.mjs';
import { drawByKey } from './sample.mjs';
import { ageStartingPiece } from '../item/wear.mjs';
import { ruleValue } from '../load/registry.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { idStem } from '../lifecycle/terminate.mjs';
import { supplyOfSpecies } from '../body/edible.mjs';
import { ratesOf, ratesCeilingOf } from '../body/metabolism.mjs';
import { bodyOf } from '../body/body.mjs';
import { LEDGER, lotFor, openAccount, parseAccount, physicalItemOf, post, vocabEntry } from '../economy/ledger.mjs';
import { outfitPlan, outfitRule, resourceOfItem, genesisLot, startingInstance } from '../social/outfit.mjs';
import { claimShare, grantFromShare } from '../economy/unmaterialized-pool.mjs';

/** @typedef {import('../place/stow.mjs').StowEngine & import('../status/need.mjs').NeedEngine & import('../body/edible.mjs').IntakeEngine & import('../economy/unmaterialized-pool.mjs').PoolEngine} ProvisionEngine */

const KIT_FAMILY = 'starter_kit';
const INSTANCE_LOT = 'instanceLotPrefix';
const PERSON = 'person';

/** rules.gen.homeProvision 所指条目：{items 器具, staple 主食物品, stapleDays 天数, pantry 其它按天数备的存货（每户在 daysMin–days 天之间抽；没写 daysMin 即固定 days 天）}。 @param {ProvisionEngine} engine */
function kitOf(engine) {
  const kit = vocabEntry(engine, KIT_FAMILY, String(ruleValue(engine.docData, 'gen', 'homeProvision')));
  const pantry = (Array.isArray(kit.pantry) ? kit.pantry : []).map((x) => ({ item: String(Object(x).item), days: Number(Object(x).days), daysMin: Number(Object(x).daysMin ?? Object(x).days) }));
  return { items: Array.isArray(kit.items) ? kit.items : [], staple: String(kit.staple), days: Number(kit.stapleDays), pantry };
}

/** 一个人算口粮要的两样：物种（定每件供给）与三率（定日需）。 @typedef {{who: string, speciesId: string, rates: object}} Eater */

/**
 * 这些人吃 days 天主食要几件（向上取整）：每人每条能由它供给的需要，日需（基准）÷ 每件供给，取最大的一条；没有一条能供给即坏数据。
 * @param {ProvisionEngine} engine @param {object} state @param {readonly Eater[]} eaters @param {string} staple @param {number} days @returns {number}
 */
function countFor(engine, state, eaters, staple, days) {
  const massKg = Number(dim(engine, state, kindOfEntity(engine, state, staple), staple, 'massKg').value);
  const perDay = eaters.reduce((sum, { who, speciesId, rates }) => {
    const supply = supplyOfSpecies(engine, state, speciesId, staple, massKg);
    const shares = engine.needs.rows.filter((row) => supply.has(row.id)).map((row) => {
      const fact = Object(Reflect.get(rates, row.rate));
      if (fact.known !== true) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${who}: ${row.needDim} unknown`);
      return fixedDivide8(fixedUnits8(Number(fact.base)), fixedUnits8(Number(supply.get(row.id))));
    });
    if (shares.length === 0) throw new KernelError('E-DIM-REF-MISSING', {}, `${staple} supplies nothing to ${who}`);
    return sum + shares.reduce((x, y) => (y > x ? y : x));
  }, 0n);
  const one = fixedUnits8(1);
  return Number((perDay * BigInt(days) + one - 1n) / one);
}

/** 这些人（已实体化）按各自真实身体吃 days 天主食要几件。 @param {ProvisionEngine} engine @param {object} state @param {readonly string[]} members @param {string} staple @param {number} days @returns {number} */
export function stapleCount(engine, state, members, staple, days) {
  return countFor(engine, state, members.map((id) => ({ who: id, speciesId: bodyOf(engine, state, id).speciesId, rates: ratesOf(engine, state, id) })), staple, days);
}

/**
 * 一个住处开局存几天主食（李白 12-03：农庄 60 天，其余按条目天数）：按住处所归聚落组织的种类读 rules.gen.homeProvisionDays；没有住处、无主或种类不在表里即条目的天数。
 * 阶段性简化 F（总纲 1.3.3 冷启动局部历史种子锚点）：开局存粮农庄 60 天、其余 30 天；原因：城乡货币双循环与 1–3 年历史真跑预热未建（前置依赖），实跑集镇 14 天会在镇民零收入下爆饥荒；退场里程碑：①城乡货币双循环与理性出价落地后复核城乡初储梯度 ②历史种子 + 1–3 年真跑预热与农耕收获周期落地后拆除 homeProvisionDays 静态天数种子。
 * @param {ProvisionEngine} engine @param {object} state @param {string | null} home @param {number} otherwise @returns {number}
 */
function stapleDaysOf(engine, state, home, otherwise) {
  const org = home === null ? undefined : governorOf(Object(engine), state, home)?.org;
  if (org === undefined) return otherwise;
  const byKind = Object(ruleValue(engine.docData, 'gen', 'homeProvisionDays'));
  return byKind[String(dim(engine, state, ORG_KIND, org, 'orgKind').value)] ?? otherwise;
}

/**
 * 一个住处的口粮与器具的上界（资源 → 件数；件数为 0 的不列）：给第 0 日还没实体化的人预存（opening-reserve.mjs）。
 * 口粮按每人所属物种的三率上界算（body/metabolism.mjs#ratesCeilingOf），不小于此后任何一天按真实身体实发的件数；withKit 时另加器具（按户件数，与实发同数）。只读。
 * @param {ProvisionEngine} engine @param {object} state @param {readonly string[]} speciesIds 每人一项 @param {boolean} withKit @param {string | null} [home] 住处 @returns {Map<string, number>}
 */
export function provisionCeiling(engine, state, speciesIds, withKit, home = null) {
  const kit = kitOf(engine);
  /** @type {Map<string, number>} */
  const out = new Map();
  const add = (/** @type {string} */ item, /** @type {number} */ n) => { const r = resourceOfItem(engine, item); if (n > 0) out.set(r, (out.get(r) ?? 0) + n); };
  if (withKit) for (const x of kit.items) add(String(Object(x).item), Number(Object(x).n));
  const eaters = speciesIds.map((sp) => ({ who: sp, speciesId: sp, rates: ratesCeilingOf(engine, state, sp) }));
  add(kit.staple, countFor(engine, state, eaters, kit.staple, stapleDaysOf(engine, state, home, kit.days)));
  for (const p of kit.pantry) add(p.item, countFor(engine, state, eaters, p.item, p.days));
  return out;
}

/** 这些人开局手上的存货合计（person.genesisStock：资源 → 件数；没写即空）。 @param {ProvisionEngine} engine @param {object} state @param {readonly string[]} members @returns {Map<string, number>} */
export function genesisStockOf(engine, state, members) {
  /** @type {Map<string, number>} */
  const out = new Map();
  for (const id of members) {
    const held = Object(dimOrNull(engine, state, PERSON, id, 'genesisStock')?.value);
    for (const resource of Object.keys(held).sort()) if (held[resource] > 0) out.set(resource, (out.get(resource) ?? 0) + Number(held[resource]));
  }
  return out;
}

/** 开局抽取键的种子、对象、时刻三段（时刻固定取第 0 日，晚实体化的人抽到的一样）。 @param {ProvisionEngine} engine @param {object} state @param {string | string[]} subject @returns {[number, string | string[], number]} */
const genesisKey = (engine, state, subject) => [Number(readPath(state, engine.P.genesis_worldSeed())), subject, Number(readPath(state, engine.P.genesis_genesisMinute()))];

/**
 * 给一个住处入账：主食、按天备的存货、成员开局手上的存货，以及 withKit 时的器具。spot 是住处里的一格。
 * 件数按成员此刻的真实身体算（stapleCount）。东西第 0 日已按上界存进未物化储备（opening-reserve.mjs#provisionCeiling），这里从成员的份额划出（unmaterialized-pool.mjs#grantFromShare），哪天物化都一样，不新铸；
 * 份额不够即走开局来源，第 0 日之后由账本窗口拒绝、整笔回滚（不悄悄少发）。余量留在储备里。
 * @param {ProvisionEngine} engine @param {object} state
 * @param {{holder: string, members: readonly string[], spot: import('../economy/ledger.mjs').Spot, withKit: boolean}} p @param {unknown} tx
 */
export function provisionHome(engine, state, { holder, members, spot, withKit }, tx) {
  const kit = kitOf(engine);
  const o = outfitRule(engine);
  const lotPrefix = String(Object(ruleValue(engine.docData, LEDGER, 'account'))[INSTANCE_LOT]);
  const share = claimShare(engine, state, members[0], tx);
  // 先逐笔从份额划进住处的账户，再一笔写上落点（落点只能经 {splitFrom, spot} 的批次腿写，不能与划拨同笔）。
  /** @type {unknown[]} */
  const places = [];
  // 客观算出 0 件（如不进食的物种、零代谢）即这一项本就没有东西可发：不开户、不估值、不向账本提交 0 数量（与 provisionCeiling 只存正数同口径）。
  const give = (/** @type {string} */ resource, /** @type {string | undefined} */ key, /** @type {string} */ item, /** @type {number} */ n) => {
    if (n <= 0) return;
    // 逐件物一件一户（键即那一件）；散货记进住处这一处的那一批（账本的唯一入账点，按要落的这一格问：不与随身的货混堆，现成的空户先用）。
    const landing = key === undefined ? lotFor(engine, state, { holder, resource, purpose: String(o.purpose), spot }, tx) : { account: openAccount(engine, state, holder, { kind: resource, key }, String(o.purpose), tx), spot };
    const { attrs } = genesisLot(engine, state, String(o.costPurpose), item, n);
    grantFromShare(engine, state, share, { account: landing.account, resource, qty: n, lot: { attrs }, source: o.source, reason: String(o.reason), refs: { holder } }, tx);
    places.push({ account: landing.account, delta: -n }, { account: landing.account, delta: n, lot: { splitFrom: parseAccount(engine, landing.account).key, spot: landing.spot } });
  };
  /** 资源 → {item, n}：同一资源（散装器具、按天备的与成员开局手上的）一户只开一笔。 @type {Map<string, {item: string, n: number}>} */
  const stores = new Map();
  const store = (/** @type {string} */ resource, /** @type {string} */ item, /** @type {number} */ n) => stores.set(resource, { item, n: n + (stores.get(resource)?.n ?? 0) });
  if (withKit) {
    const plan = outfitPlan(engine, kit.items);
    const stem = idStem(engine, kindOfEntity(engine, state, holder), holder);
    for (const x of plan.instances) {
      const id = startingInstance(engine, state, x, stem, tx);
      give(resourceOfItem(engine, x.item), `${lotPrefix}${id}`, id, 1);
      ageStartingPiece(engine, state, { instance: id, item: x.item, draw: (min) => Number(drawByKey('provision', 'worn_durability', engine, ...genesisKey(engine, state, id), { dist: 'uniform', min, max: 1 })) }, tx);
    }
    for (const b of plan.bulk) store(resourceOfItem(engine, b.item), b.item, b.n);
  }
  const home = dimOrNull(engine, state, kindOfEntity(engine, state, members[0]), members[0], 'homePlace')?.value;
  const days = withKit ? stapleDaysOf(engine, state, typeof home === 'string' ? home : null, kit.days) : kit.days;
  store(resourceOfItem(engine, kit.staple), kit.staple, stapleCount(engine, state, members, kit.staple, days));
  for (const p of kit.pantry) {
    // 按户错峰：天数在 [daysMin, days] 均匀抽，件数按上界件数折算、向上取整（不超过 provisionCeiling 预存的）。
    const drawn = p.daysMin < p.days ? Number(drawByKey('provision', 'pantry_days', engine, ...genesisKey(engine, state, [holder, p.item]), { dist: 'uniform', min: p.daysMin, max: p.days })) : p.days;
    store(resourceOfItem(engine, p.item), p.item, Math.ceil((stapleCount(engine, state, members, p.item, p.days) * drawn) / p.days));
  }
  for (const [resource, n] of genesisStockOf(engine, state, members)) store(resource, String(physicalItemOf(engine, resource)), n);
  for (const [resource, { item, n }] of stores) give(resource, undefined, item, n);
  if (places.length > 0) post(engine, state, { legs: places, reason: String(o.reason), refs: { holder } }, tx);
}

/**
 * provision 原语的写者：给刚建好的化身按同一规则发主食，放在 TA 此刻所在的落脚处；器具化身已随起始物领过，不重复发。只在开局建档动作里用。
 * @param {ProvisionEngine} engine @param {object} state @param {{holder: string}} effect
 */
export function provisionWriter(engine, state, effect) {
  return {
    write: (/** @type {unknown} */ tx) => {
      const holder = String(effect.holder);
      const spot = Object(dim(engine, state, kindOfEntity(engine, state, holder), holder, 'pos').value);
      provisionHome(engine, state, { holder, members: [holder], spot, withKit: false }, tx);
    },
  };
}

/** provision 原语写者的登记项（systems.provision.primitiveWriter；gen 域 manifest 收齐）。 */
export const PROVISION_WRITER = registerPrimitiveWriter('rules/gen/provision.mjs#provisionWriter', provisionWriter);
