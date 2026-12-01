// 开局住处的口粮与器具（ALIVE-1；亮圳已批每户、无家户者 1 锅 2 罐与 30 天基础口粮存住处，李白 12-01 批 L3c）。
// 【客观历史初始锚点】只在第 0 日经 src_genesis 入账一次，之后吃完就没有了，不补发；拆除条件写在 starter_kit 条目 basis：农产与交易闭环跑通，或开局改为历史预跑。
// 东西放在住处地上（批次落点），记在家户名下；没有家户的人记在本人名下。口粮件数 = ⌈天数 × Σ 成员（基准日需 ÷ 每件实得供给）⌉，按成员各自的身体算，不是人均配额。
// 发什么、几天在词表 starter_kit 的条目里（规则表不放实体代号），由 rules.gen.homeProvision 指名；不认任何物品、家户或来历代号。
import { KernelError } from '../../kernel/errors.mjs';
import { dim } from '../../kernel/dimensions.mjs';
import { kindOfEntity } from '../../kernel/storage.mjs';
import { fixedUnits8, fixedDivide8 } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { registerPrimitiveWriter } from '../load/primitive-writers.mjs';
import { idStem } from '../lifecycle/terminate.mjs';
import { supplyOf } from '../body/edible.mjs';
import { ratesOf } from '../body/metabolism.mjs';
import { LEDGER, openAccount, parseAccount, post, vocabEntry } from '../economy/ledger.mjs';
import { outfitPlan, outfitRule, resourceOfItem, genesisLot, startingInstance } from '../social/outfit.mjs';

/** @typedef {import('../place/stow.mjs').StowEngine & import('../status/need.mjs').NeedEngine & import('../body/edible.mjs').IntakeEngine} ProvisionEngine */

const KIT_FAMILY = 'starter_kit';
const INSTANCE_LOT = 'instanceLotPrefix';

/** rules.gen.homeProvision 所指条目：{items 器具, staple 主食物品, stapleDays 天数}。 @param {ProvisionEngine} engine */
function kitOf(engine) {
  const kit = vocabEntry(engine, KIT_FAMILY, String(ruleValue(engine.docData, 'gen', 'homeProvision')));
  return { items: Array.isArray(kit.items) ? kit.items : [], staple: String(kit.staple), days: Number(kit.stapleDays) };
}

/**
 * 这些人吃 days 天主食要几件（向上取整）：每人每条能由它供给的需要，日需（基准）÷ 每件供给，取最大的一条；没有一条能供给即坏数据。
 * @param {ProvisionEngine} engine @param {object} state @param {readonly string[]} members @param {string} staple @param {number} days @returns {number}
 */
export function stapleCount(engine, state, members, staple, days) {
  const massKg = Number(dim(engine, state, kindOfEntity(engine, state, staple), staple, 'massKg').value);
  const perDay = members.reduce((sum, id) => {
    const rates = ratesOf(engine, state, id);
    const supply = supplyOf(engine, state, id, staple, massKg);
    const shares = engine.needs.rows.filter((row) => supply.has(row.id)).map((row) => {
      const fact = Object(Reflect.get(rates, row.rate));
      if (fact.known !== true) throw new KernelError('E-DIM-UNKNOWN-READ', {}, `${id}: ${row.needDim} unknown`);
      return fixedDivide8(fixedUnits8(Number(fact.base)), fixedUnits8(Number(supply.get(row.id))));
    });
    if (shares.length === 0) throw new KernelError('E-DIM-REF-MISSING', {}, `${staple} supplies nothing to ${id}`);
    return sum + shares.reduce((x, y) => (y > x ? y : x));
  }, 0n);
  const one = fixedUnits8(1);
  return Number((perDay * BigInt(days) + one - 1n) / one);
}

/**
 * 给一个住处入账：主食，以及 withKit 时的器具。spot 是住处里的一格。
 * @param {ProvisionEngine} engine @param {object} state
 * @param {{holder: string, members: readonly string[], spot: import('../economy/ledger.mjs').Spot, withKit: boolean}} p @param {unknown} tx
 */
export function provisionHome(engine, state, { holder, members, spot, withKit }, tx) {
  const kit = kitOf(engine);
  const o = outfitRule(engine);
  const lotPrefix = String(Object(ruleValue(engine.docData, LEDGER, 'account'))[INSTANCE_LOT]);
  // 全部物品合成两笔：一笔从开局来源入账，一笔写上落点（落点只能经 {splitFrom, spot} 的批次腿写，不能与入账同笔）。
  /** @type {unknown[]} */
  const grants = [];
  /** @type {unknown[]} */
  const places = [];
  const give = (/** @type {string} */ resource, /** @type {string | undefined} */ key, /** @type {string} */ item, /** @type {number} */ n) => {
    const account = openAccount(engine, state, holder, key === undefined ? { kind: resource } : { kind: resource, key }, String(o.purpose), tx);
    const { attrs } = genesisLot(engine, state, String(o.costPurpose), item, n);
    grants.push({ source: o.source, resource, qty: n }, { account, delta: n, lot: { attrs } });
    places.push({ account, delta: -n }, { account, delta: n, lot: { splitFrom: parseAccount(engine, account).key, spot } });
  };
  if (withKit) {
    const plan = outfitPlan(engine, kit.items);
    const stem = idStem(engine, kindOfEntity(engine, state, holder), holder);
    for (const x of plan.instances) {
      const id = startingInstance(engine, state, x, stem, tx);
      give(resourceOfItem(engine, x.item), `${lotPrefix}${id}`, id, 1);
    }
    for (const b of plan.bulk) give(resourceOfItem(engine, b.item), undefined, b.item, b.n);
  }
  give(resourceOfItem(engine, kit.staple), undefined, kit.staple, stapleCount(engine, state, members, kit.staple, kit.days));
  for (const legs of [grants, places]) post(engine, state, { legs, reason: String(o.reason), refs: { holder } }, tx);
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
