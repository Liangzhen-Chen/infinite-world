// craft 原语写者（做工练艺 v1，李白 12-02 拍板 Q2）：按配方行（world/ontology/dimensions/recipe.json）把行动者够得着的原料加工成成品，同一事务里扣原料、出成品、洒落落地，再按练习律长技能。
// 玩家与居民同一条规则；不认任何配方、物品、技能、设施代号，参数全在配方行、rules.crafting 与 rules.economyLedger.craft。
//
// 一次 craft = 配方的 batches 批：
//   原料：配方 inputs.groups 每一组须有一个备选满足。consumed 为真的备选要 qty × batches 件同一物品，只从行动者本人及本户手边的账户里取
//     （rules/place/reach.mjs#atHand，与居民打算同一口径；放着的还须就在此地。同地别人的货一律不动，李白 12-02 裁定 4），按账户串升序取够为止；
//     consumed 为假的是工具，不消耗：行动者够得着 qty 件，或此刻所在地点的设施类型固定配着它（facility_type.tools，每样算 1 件）即满足。
//   技能：读数 s = skillValue(行动者, 配方 skill)（已含身体折算）；读不出即拒。低于 skillMin 也许动手（线 9，亮圳 12-07 去硬门槛），手生只是更慢、更常做坏。
//   耗时：⌈配方 minutes × batches × lookup(rules.crafting.masteryTimeCurve, s)⌉ 分钟，如数推进；带 maxMinutes 时超出即拒。做坏的批次时间照花。
//   成败：每批做坏的概率 p = lookup(rules.crafting.gapFailCurve, s − skillMin)（差距 ≥ 0 时为 0，即达到门槛后与去门槛前逐字节同）；
//     逐批确定性抽签 drawByKey('craft','craft_batch')：对象段 [行动者, 配方]，第 i 批（从 0 数）时刻段取开工分钟 + i（内核经 ctx.start 交来：到期结算时是活动记录的开工时刻，开工试写即此刻；
//     骰值键成分只收代号与整数，批序放进时刻段；每批至少一分钟时与同人同配方下一次开工的时刻不重叠），[0,1] 均匀数 < p 即这批做坏。
//     做坏的批次原料照扣：产物有 breaksInto 的，坏件按质量守恒碎成残料（rules/item/wear.mjs#breakPieces，与器物用碎同一处），全部落在脚下，原料走成对的加工去处；
//     这批产物一样残料也没有的，原料整批损耗入 rules.economyLedger.craft.lossSink（不配对来源）。阶段性简化：不出“次品”件——散货批次没有品质与耐久的落点
//     （qualityTier 只挂逐件实例）；退场条件 = 实例化产出与品质档、或原料可回收属性建成后，改出次品或退回部分原料。
//   maxMinutes 与人清醒只在开工时查（准入）；开工把读到的熟练度随活动记录存着（写者交回 hold，内核到期结算时经 ctx.held 交还），到期按它结算：耗时、成败、产出即开工时的计划，
//   练习分钟按配方标准工时 × 批数（不按熟练度或减益拉长的实际耗时，做坏也照练），中途身体状态让读数降了不作废；到期只现核原料与工具够得着，按实有的批数做，
//   并交回事实 {batches 实做批数, failed 其中做坏的, asked 开工时要做的}。
//   做到一半人做不下去了（失去清醒、人没了）由内核打断（craftInterrupted；李白 12-13 裁 A，总纲 2.5 按实结算）：已经做完的整批照实落账——
//     做完的批数 = ⌊要做的批数 × 已过分钟 ÷ 原定分钟⌋（每批耗时相同，load/primitive-writers.mjs#wholeDone），再按此刻够得着的料取做得了的批数；
//     这几批与到期结算同一份计划、同一个写法（扣料、出成品与洒落、记练习，成败按开工锁定的熟练度与同一组逐批抽签的前几批），事实同样是 {batches, failed, asked}；
//     没成形的那半批不扣料、不出东西，一批都没做完的什么也不动。随活动存着的熟练度随活动记录一并删去。
//     阶段性简化（总纲 1.3.3）：半成品未建模——做到一半的那一批料原样还在、花掉的工夫不留痕迹；原因：散货批次没有「加工进度」的落点；
//     前置依赖与退场里程碑：引入半成品或废料系统后，半批改记半成品（或按进度损耗），本条撤除。
//   产出：做成的批次里每个产出行 qty（fixed 分布）× 成批数 件；洒落 = ⌊产出件数 × lookup(rules.crafting.skillYieldCurve, s)⌋ 件，落在行动者脚下这一格（脚下这一处已有本人同种的堆即并进去，
//     记在行动者名下，可再拾），其余是成品（并进行动者随身同用途的那一批散货）；记进哪一户都只问账本的唯一入账点 ledger.mjs#lotFor。成品 + 洒落 = 产出件数，一件不丢。
//     取整向下：件数 × 比例不足 1 即不洒（例：新手比例 0.1，一批 5 件洒 0 件，两批 10 件洒 1 件；李白 12-02 裁定 5）。
//   守恒：一笔 post 里原料各件入加工去处 rules.economyLedger.craft.sink、产出各件出加工来源 .source（两者在词表里成对，账本强制同笔），
//     质量 Σ 消耗原料件数 × 件质量 × yield 须逐位等于 Σ 产出件数 × 件质量（定点比较），不等即拒（E-DIM-STRUCT-FIELD），不凑零头。
//   练习：写入阶段在同一事务里调 rules/skill/learn.mjs#practice（技能 = 配方 skill，分钟 = 配方 minutes × batches（标准工时），难度 = 配方 skillMin，来源 = rules.crafting.practiceSource）。
// v1 没有读法的配方字段（inputs 为需求块引用、备选里 classes/matcats/abilities/where/req/times/per、产出的 materialFrom/templateFrom/attachTo/reaction、
// 非 fixed 的产出分布、wasteFraction ≠ 0、workstation 非空、toolWear 非空非 0）一律 E-ACT-WRITER-NOT-READY，不静默忽略（配方数据在加载期就核，checkRecipeMass）。
// 手边够得着的原料是逐件物（暂不能耗掉）是世界里此刻的情形，不是配方写坏了：E-ACT-PRECONDITION 带 why_piece_input，菜单照「此刻做不了」告诉玩家（收口五：菜单不再吞写者未建的码）。
// 缺口：工具磨损（item.wearPerUse、配方 toolWear）v1 不做，石臼无限并用、不磨损（李白 12-02 裁定 6）。居民经同一原语做工，何时做见 rules/act/work-mind.mjs。
// 归族（总纲 2.5「参数化标准复合模板」）：craft 不是新的正交原语族，只是 ledger.post（成对 sink_transform/src_transform、质量守恒）加 skill 练习律的复合模板，
// 原语目录挂现有 transfer 族，待内核瘦身期归并（李白 12-02 裁定 2）。
// 开工先判清醒（awake）不够即 E-ACT-CAPACITY；世界状态上的拒绝 E-ACT-PRECONDITION（带给玩家看的 reason）；参数不合 E-EFF-PARAM。解析阶段与写入阶段各核一遍，计划不同即拒。
import { KernelError } from '../../kernel/errors.mjs';
import { dim, dimOrNull, lookupCurve } from '../../kernel/dimensions.mjs';
import { kindOfEntity, readPath } from '../../kernel/storage.mjs';
import { PHASE } from '../../kernel/transaction.mjs';
import { fixedUnits, fixedMultiply, fixedScale, fixedToNumber } from '../../kernel/det-math.mjs';
import { ruleValue } from '../load/registry.mjs';
import { possible, registerInterruptWriter, registerPrimitiveWriter, wholeDone } from '../load/primitive-writers.mjs';
import { awake } from '../body/action-capacity.mjs';
import { LEDGER, accountsOf, drawAcross, lotFor, parseAccount, physicalItemOf, post } from '../economy/ledger.mjs';
import { distributionMax, drawByKey } from '../gen/sample.mjs';
import { breakPieces } from './wear.mjs';
import { advanceCeiling } from '../place/resource-field.mjs';
import { atHand, inReach } from '../place/reach.mjs';
import { placeOf } from '../place/zone.mjs';
import { resourceOfItem } from '../social/outfit.mjs';
import { skillValue } from '../skill/skill.mjs';
import { practice } from '../skill/learn.mjs';

/** 本文件读的 engine 字段。 @typedef {import('../place/stow.mjs').StowEngine & import('../skill/skill.mjs').SkillEngine} CraftEngine */

const RECIPE_KIND = 'recipe';
const ITEM_KIND = 'item';
const FACILITY_KIND = 'facility_type';
// 配方行的列（recipe.json dimensions）。
const COL = Object.freeze({ inputs: 'inputs', outputs: 'outputs', minutes: 'minutes', skill: 'skill', skillMin: 'skillMin', yield: 'yield', wasteFraction: 'wasteFraction', workstation: 'workstation', toolWear: 'toolWear' });
// 原料备选里 v1 读的字段与没有读法的字段。
const OPT = Object.freeze({ items: 'items', qty: 'qty', consumed: 'consumed' });
const OPT_UNREAD = Object.freeze(['classes', 'matcats', 'abilities', 'where', 'req', 'times', 'per']);
// 产出行 v1 读的字段与没有读法的字段。
const OUT = Object.freeze({ item: 'item', qty: 'qty' });
const OUT_UNREAD = Object.freeze(['materialFrom', 'templateFrom', 'attachTo', 'reaction']);
const FIXED_DIST = 'fixed';
const GROUPS = 'groups';
const MASS = 'massKg';
const POS = 'pos';
const INTENDED_TYPE = 'intendedType';
const TOOLS = 'tools';
const CRAFTING = 'crafting';
const RULE = Object.freeze({ masteryTimeCurve: 'masteryTimeCurve', skillYieldCurve: 'skillYieldCurve', gapFailCurve: 'gapFailCurve', confidenceBands: 'confidenceBands', practiceSource: 'practiceSource' });
// 逐批成败抽签的分布：[0, 1] 均匀。
const BATCH_DRAW = Object.freeze({ dist: 'uniform', min: 0, max: 1 });
const LEDGER_CRAFT = 'craft';
const ACCOUNT = 'account';
const INSTANCE_LOT = 'instanceLotPrefix';

const isObj = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const cmp = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
const refuse = (/** @type {string} */ why, /** @type {Record<string, string | number>} */ facts = {}) => new KernelError('E-ACT-PRECONDITION', facts, why);
const notReady = (/** @type {string} */ why) => new KernelError('E-ACT-WRITER-NOT-READY', {}, why);

/** rules.economyLedger.craft。 @param {CraftEngine} engine @returns {{source: string, sink: string, lossSink: string, purpose: string, reason: string}} */
const craftLedger = (engine) => Object(ruleValue(engine.docData, LEDGER, LEDGER_CRAFT));

/** 配方行的一列（加载数据，不读运行态）。 @param {CraftEngine} engine @param {string} recipe @param {string} col */
const recipeCol = (engine, recipe, col) => dim(engine, null, RECIPE_KIND, recipe, col).value;

/** 一件物品的质量（定点 kg）。 @param {CraftEngine} engine @param {string} item @returns {bigint} */
const pieceKg = (engine, item) => fixedUnits(Number(dim(engine, null, ITEM_KIND, item, MASS).value));

/** 正安全整数。 @param {unknown} v @returns {boolean} */
const isCount = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 1;

/**
 * 配方的原料组（v1 读法，见文件头）：[[{items, qty, consumed}…]…]。
 * @param {CraftEngine} engine @param {string} recipe @returns {ReadonlyArray<ReadonlyArray<{items: readonly string[], qty: number, consumed: boolean}>>}
 */
export function inputGroups(engine, recipe) {
  const inputs = recipeCol(engine, recipe, COL.inputs);
  if (!isObj(inputs) || !Array.isArray(Object(inputs)[GROUPS])) throw notReady(`craft ${recipe}: ${COL.inputs} as a requirement reference is not built yet`);
  return Object(inputs)[GROUPS].map((/** @type {unknown} */ g) => (Array.isArray(g) ? g : []).map((/** @type {unknown} */ o) => {
    const opt = Object(o);
    const unread = OPT_UNREAD.filter((k) => Object.hasOwn(opt, k));
    if (unread.length > 0) throw notReady(`craft ${recipe}: input option fields ${unread.join(', ')} are not built yet`);
    const items = Array.isArray(opt[OPT.items]) ? opt[OPT.items].map(String) : [];
    if (items.length === 0 || !isCount(opt[OPT.qty])) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `craft ${recipe}: each input option needs items and a whole qty >= 1`);
    return { items, qty: Number(opt[OPT.qty]), consumed: opt[OPT.consumed] !== false };
  }));
}

/**
 * 配方的产出行（v1 读法）：[{item, qty}]，qty 是一批的件数。
 * @param {CraftEngine} engine @param {string} recipe @returns {ReadonlyArray<{item: string, qty: number}>}
 */
export function outputRows(engine, recipe) {
  const outs = recipeCol(engine, recipe, COL.outputs);
  return (Array.isArray(outs) ? outs : []).map((o) => {
    const row = Object(o);
    const unread = OUT_UNREAD.filter((k) => Object.hasOwn(row, k) && row[k] !== null);
    if (unread.length > 0) throw notReady(`craft ${recipe}: output fields ${unread.join(', ')} are not built yet`);
    if (typeof row[OUT.item] !== 'string') throw notReady(`craft ${recipe}: an output without an item is not built yet`);
    if (Object(row[OUT.qty]).dist !== FIXED_DIST) throw notReady(`craft ${recipe}: drawn output counts are not built yet`);
    const qty = distributionMax(row[OUT.qty]);
    if (!isCount(qty)) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `craft ${recipe}: output qty must be a whole count >= 1`);
    return { item: String(row[OUT.item]), qty: Number(qty) };
  });
}

/**
 * 配方的质量守恒与 v1 读法核对（加载期与写者同用）：Σ 消耗原料件数 × 件质量 × yield = Σ 产出件数 × 件质量（定点逐位相等），否则 E-DIM-STRUCT-FIELD。
 * @param {CraftEngine} engine @param {string} recipe
 */
export function checkRecipeMass(engine, recipe) {
  if (Number(recipeCol(engine, recipe, COL.wasteFraction)) !== 0) throw notReady(`craft ${recipe}: ${COL.wasteFraction} other than 0 is not built yet`);
  if (recipeCol(engine, recipe, COL.workstation) !== null) throw notReady(`craft ${recipe}: ${COL.workstation} is not built yet (tools come from inputs)`);
  const wear = dimOrNull(engine, null, RECIPE_KIND, recipe, COL.toolWear)?.value ?? 0;
  if (Number(wear) !== 0) throw notReady(`craft ${recipe}: ${COL.toolWear} is not built yet`);
  const consumed = inputGroups(engine, recipe).map((g) => {
    const used = g.filter((o) => o.consumed);
    if (used.length === 0) return 0n;
    const masses = used.flatMap((o) => o.items.map((it) => pieceKg(engine, it) * BigInt(o.qty)));
    if (masses.some((m) => m !== masses[0]) || used.length !== g.length) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `craft ${recipe}: alternatives in one input group must weigh the same and all be consumed or all be tools`);
    return masses[0];
  }).reduce((a, b) => a + b, 0n);
  const made = outputRows(engine, recipe).reduce((s, o) => s + pieceKg(engine, o.item) * BigInt(o.qty), 0n);
  const kept = fixedMultiply(consumed, fixedUnits(Number(recipeCol(engine, recipe, COL.yield))));
  if (kept !== made) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `craft ${recipe}: inputs keep ${fixedToNumber(kept)} kg, outputs weigh ${fixedToNumber(made)} kg`);
}

/** kernelApi checkRecipeTable：装配期（rules/load/mount.mjs）核全部配方行与把握档表，坏配方、坏档表开局即拒。 @param {CraftEngine} engine */
export function checkRecipeTable(engine) {
  const doc = engine.registry.tables.get(RECIPE_KIND);
  for (const id of Object.keys(Object(Object(doc).rows)).sort(cmp)) checkRecipeMass(engine, id);
  confidenceBands(engine);
}

/**
 * rules.crafting.confidenceBands（见 craftHint）：边界严格升序、最后一档到 1，否则 E-DIM-STRUCT-FIELD。
 * @param {CraftEngine} engine @returns {ReadonlyArray<{upTo: bigint, label: string}>}
 */
function confidenceBands(engine) {
  const raw = ruleValue(engine.docData, CRAFTING, RULE.confidenceBands);
  const bands = (Array.isArray(raw) ? raw : []).map((b) => ({ upTo: fixedUnits(Number(Object(b).upTo)), label: String(Object(b).label) }));
  const rising = bands.every((b, i) => i === 0 || b.upTo > bands[i - 1].upTo);
  if (bands.length === 0 || !rising || bands[bands.length - 1].upTo !== fixedScale()) throw new KernelError('E-DIM-STRUCT-FIELD', {}, `rules.${CRAFTING}.${RULE.confidenceBands} must rise strictly and end at 1`);
  return bands;
}

/**
 * kernelApi craftHint：菜单给本人看的做一批这张配方的预计分钟与把握档（李白 12-07 裁定④：只给档不给百分比）。
 * 读本人此刻的技能读数（本人对自己手艺的感觉），与写者、居民同用 craftCost；把握档 = rules.crafting.confidenceBands 里 upTo 不小于失败率的第一档的显示代号。读不出技能即 null。只读。
 * @param {CraftEngine} engine @param {object} state @param {string} actor @param {string} recipe @returns {{minutes: number, sure: string} | null}
 */
export function craftHint(engine, state, actor, recipe) {
  const read = skillValue(engine, state, actor, String(recipeCol(engine, recipe, COL.skill)));
  if (!read.known) return null;
  const { minutes, failRate } = craftCost(engine, recipe, Number(read.value), 1);
  const band = confidenceBands(engine).find((b) => failRate <= b.upTo);
  return band === undefined ? null : { minutes, sure: band.label };
}

/**
 * 可取用的账户（见文件头）：本人及本户手边（reach.mjs#atHand）且此刻伸手拿得到的（reach.mjs#inReach：随身的，或就放在此地的；与吃喝合计同一处判）实物，按账户串升序，带余额与物品。
 * @param {CraftEngine} engine @param {object} state @param {string} actor @returns {ReadonlyArray<{account: string, item: string, balance: bigint, instanced: boolean}>}
 */
export function reachable(engine, state, actor) {
  const prefix = String(Object(ruleValue(engine.docData, LEDGER, ACCOUNT))[INSTANCE_LOT]);
  return [...atHand(engine, state, actor)].filter((a) => inReach(engine, state, actor, a)).sort(cmp).flatMap((account) => {
    const { holder, resource, key } = parseAccount(engine, account);
    const item = physicalItemOf(engine, resource);
    const bal = accountsOf(engine, state, holder).find((a) => a.account === account)?.balance ?? 0n;
    return item === null || bal < 1n ? [] : [{ account, item, balance: bal, instanced: key.startsWith(prefix) }];
  });
}

/** 这个地点的设施类型固定配着的器具（没有地点、没有设施或没写为空）。kernelApi fixedToolsAt。 @param {CraftEngine} engine @param {object} state @param {string | null} here @returns {readonly string[]} */
export function fixedToolsAt(engine, state, here) {
  if (here === null) return [];
  const type = dimOrNull(engine, state, engine.bake.placeTree.kind, here, INTENDED_TYPE)?.value;
  if (typeof type !== 'string') return [];
  const tools = dimOrNull(engine, null, FACILITY_KIND, type, TOOLS)?.value;
  return Array.isArray(tools) ? tools.map(String) : [];
}

/** 工具备选里的一样物品够不够：手边有 qty 件，或只要 1 件且此地设施固定配着。 @param {ReadonlyArray<{item: string, balance: bigint}>} pool @param {readonly string[]} tools @param {string} item @param {number} qty */
export const hasTool = (pool, tools, item, qty) => pool.filter((a) => a.item === item).reduce((sum, a) => sum + a.balance, 0n) >= qty || (qty === 1 && tools.includes(item));

/**
 * kernelApi stationHere（读数 recipe.station；菜单只在这时列出做工，李白 12-02 裁定 7）：这条配方要的工具（只用不消耗的各组）此刻是否齐备（手边或此地设施配着）。
 * 不要工具的配方恒为真。不看原料与技能：缺了照列，提交时由写者拒并说明。
 * @param {CraftEngine} engine @param {object} state @param {string} actor @param {string} recipe @returns {boolean}
 */
export function stationHere(engine, state, actor, recipe) {
  const pool = reachable(engine, state, actor);
  const tools = fixedToolsAt(engine, state, placeOf(engine, state, actor));
  return inputGroups(engine, recipe).filter((g) => g.every((o) => !o.consumed)).every((g) => g.some((o) => o.items.some((it) => hasTool(pool, tools, it, o.qty))));
}

/**
 * 技能读数 s 的人做 batches 批要几分钟、每批做坏的概率、其中 failed 批做坏时成品与洒落各几件、期望良品（见文件头）。
 * 写者、居民打算（rules/act/work-mind.mjs）与菜单提示同一处算，不另写一份。kernelApi craftCost。
 * failRate、expected 是定点数（bigint，fixedScale 标度）：expected = 全部 batches 批都做成时的成品件数 × (1 − failRate)，居民按它掂量值不值得试。
 * @param {CraftEngine} engine @param {string} recipe @param {number} s @param {number} batches @param {number} [failed] 做坏的批数（缺省 0）
 * @returns {{minutes: number, failRate: bigint, outputs: Array<{item: string, made: number, spilled: number, expected: bigint}>}}
 */
export function craftCost(engine, recipe, s, batches, failed = 0) {
  const sFixed = fixedUnits(s);
  const timeMult = lookupCurve(ruleValue(engine.docData, CRAFTING, RULE.masteryTimeCurve), sFixed);
  const raw = fixedMultiply(fixedUnits(Number(recipeCol(engine, recipe, COL.minutes)) * batches), timeMult);
  const minutes = Math.max(1, Number((raw + fixedScale() - 1n) / fixedScale()));
  const spillFrac = lookupCurve(ruleValue(engine.docData, CRAFTING, RULE.skillYieldCurve), sFixed);
  const failRate = lookupCurve(ruleValue(engine.docData, CRAFTING, RULE.gapFailCurve), sFixed - fixedUnits(Number(recipeCol(engine, recipe, COL.skillMin))));
  const kept = (/** @type {number} */ n) => BigInt(n) - (BigInt(n) * spillFrac) / fixedScale();
  const outputs = outputRows(engine, recipe).map((o) => {
    const made = o.qty * (batches - failed);
    return { item: o.item, made, spilled: Number(BigInt(made) - kept(made)), expected: fixedMultiply(kept(o.qty * batches) * fixedScale(), fixedScale() - failRate) };
  });
  return { minutes, failRate, outputs };
}

/**
 * 逐批确定性抽签（见文件头）：batches 批里做坏几批。失败率为 0 不抽。
 * @param {CraftEngine} engine @param {object} state @param {string} actor @param {string} recipe @param {bigint} rate @param {number} batches @param {number} minute 开工分钟 @returns {number}
 */
function failedBatches(engine, state, actor, recipe, rate, batches, minute) {
  if (rate <= 0n) return 0;
  const seed = Number(readPath(state, engine.P.genesis_worldSeed()));
  let failed = 0;
  for (let i = 0; i < batches; i += 1) {
    const u = fixedUnits(Number(drawByKey('craft', 'craft_batch', engine, seed, [actor, recipe], minute + i, BATCH_DRAW)));
    if (u < rate || rate >= fixedScale()) failed += 1;
  }
  return failed;
}

/**
 * 一次 craft 的计划（见文件头）。解析与写入各算一遍。
 * @param {CraftEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {number} minute 开工分钟（抽签时刻）
 * @param {number} [locked] 到期结算时给开工记下的熟练度；不给即开工准入
 */
function planCraft(engine, state, effect, minute, locked) {
  const actor = String(effect.actor);
  const recipe = String(effect.recipe);
  const batches = Number(effect.batches);
  if (!isCount(effect.batches)) throw new KernelError('E-EFF-PARAM', {}, 'craft.batches must be a positive safe integer');
  if (effect.maxMinutes !== undefined && !isCount(effect.maxMinutes)) throw new KernelError('E-EFF-PARAM', {}, 'craft.maxMinutes must be a positive safe integer');
  if (engine.registry.kindOfLoaded(recipe) !== RECIPE_KIND) throw new KernelError('E-EFF-PARAM', {}, `craft.recipe ${JSON.stringify(recipe)} is not a recipe row`);
  kindOfEntity(engine, state, actor);
  if (locked === undefined) {
    const up = awake(engine, state, actor);
    if (!up.ok) throw new KernelError('E-ACT-CAPACITY', {}, `${actor} is not awake (${up.reason})`);
  }
  checkRecipeMass(engine, recipe);
  const skill = String(recipeCol(engine, recipe, COL.skill));
  const skillMin = Number(recipeCol(engine, recipe, COL.skillMin));
  const read = locked === undefined ? skillValue(engine, state, actor, skill) : { known: true, value: locked };
  if (!read.known) throw new KernelError('E-ACT-CAPACITY', {}, `${actor}: ${skill} cannot be read now`);
  const s = Number(read.value);
  // 原料：开工须够全部批数；到期少了按手上实有的料做最多的批数（1..batches，逐批抽签只看前 n 批），一批也做不成或缺工具才作废（李白 12-08 Q1-4）。
  // 阶段性简化：开工不占料，所以到期才按实有结算；退场条件 = 开工即占料。
  const pool = reachable(engine, state, actor);
  const tools = fixedToolsAt(engine, state, placeOf(engine, state, actor));
  let pick = pickInputs(engine, recipe, actor, pool, tools, batches);
  if ('error' in pick && !pick.tool && locked !== undefined) {
    // 能做的批数单调（少做几批要的料只少不多）：在 [1, batches) 里二分找最多的一个。
    let lo = 0;
    let hi = batches;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (pickInputs(engine, recipe, actor, pool, tools, mid).ok) lo = mid; else hi = mid;
    }
    if (lo > 0) pick = pickInputs(engine, recipe, actor, pool, tools, lo);
  }
  if ('error' in pick) throw pick.error;
  const { draws, used, n } = pick;
  const { minutes, failRate } = craftCost(engine, recipe, s, batches);
  if (locked === undefined && effect.maxMinutes !== undefined) {
    // 整单报价可能跨趟，不能把报价的通用提案上限当成本趟工时。
    const limit = Math.min(Number(effect.maxMinutes), advanceCeiling(engine, 'craft'));
    if (minutes > limit) throw refuse(`${recipe} × ${batches} takes ${minutes} minutes, more than ${limit}`, { reason: 'why_too_long', minutes, limit });
  }
  const failed = failedBatches(engine, state, actor, recipe, failRate, n, minute);
  const outputs = craftCost(engine, recipe, s, n, failed).outputs.map((o) => ({ resource: resourceOfItem(engine, o.item), made: o.made, spilled: o.spilled }));
  // 坏件碎成的残料：整批落在脚下（made = spilled）。
  const broken = failed === 0 ? [] : outputRows(engine, recipe).flatMap((o) => {
    const b = breakPieces(engine, state, o.item);
    return b === null ? [] : [{ resource: resourceOfItem(engine, b.residue), made: o.qty * failed * b.qty, spilled: o.qty * failed * b.qty }];
  });
  return { actor, recipe, batches: n, failed, skill, skillMin, s, minutes, draws, used, outputs: [...outputs, ...broken], lost: failed > 0 && broken.length === 0 };
}

/**
 * 做 n 批要取的原料（见文件头）：逐组找第一个满足的备选，消耗的按账户串升序取够。够即 {ok, draws, used, n}；
 * 不够即 {ok: false, tool, error}（tool 为真是缺工具，与批数无关）。只读。
 * @param {CraftEngine} engine @param {string} recipe @param {string} actor @param {ReadonlyArray<{account: string, item: string, balance: bigint, instanced: boolean}>} pool @param {readonly string[]} tools @param {number} n
 * @returns {{ok: true, n: number, draws: Array<{account: string, resource: string, qty: bigint}>, used: Array<{resource: string, perBatch: number}>} | {ok: false, tool: boolean, error: KernelError}}
 */
function pickInputs(engine, recipe, actor, pool, tools, n) {
  /** @type {Map<string, bigint>} */
  const taken = new Map();
  /** @type {Array<{account: string, resource: string, qty: bigint}>} */
  const draws = [];
  /** 每批耗的原料（资源 → 一批件数），分做成与做坏两份入去处。 @type {Array<{resource: string, perBatch: number}>} */
  const used = [];
  for (const group of inputGroups(engine, recipe)) {
    const free = (/** @type {string} */ item) => pool.filter((a) => a.item === item).reduce((sum, a) => sum + a.balance - (taken.get(a.account) ?? 0n), 0n);
    const hit = group.find((opt) => opt.items.some((item) => (opt.consumed ? free(item) >= opt.qty * n : hasTool(pool, tools, item, opt.qty))));
    if (hit === undefined) {
      const want = group[0];
      const error = refuse(`${actor} cannot reach ${want.consumed ? want.qty * n : want.qty} of ${want.items.join(' / ')} for ${recipe}`, { reason: want.consumed ? 'why_missing_input' : 'why_missing_tool', item: want.items[0], want: want.consumed ? want.qty * n : want.qty });
      return { ok: false, tool: !want.consumed, error };
    }
    if (!hit.consumed) continue;
    const item = String(hit.items.find((it) => free(it) >= hit.qty * n));
    used.push({ resource: resourceOfItem(engine, item), perBatch: hit.qty });
    // 跨批取够（账本的 drawAcross，与吃喝同一处扣法）：各批按账户串序，先扣去本配方别的组已占的。
    const lots = pool.filter((x) => x.item === item).map((a) => ({ account: a.account, balance: a.balance - (taken.get(a.account) ?? 0n), instanced: a.instanced }));
    for (const d of drawAcross(lots, BigInt(hit.qty * n))) {
      // 手边够得着的这批原料是逐件物（用过的器具等）：这是世界里此刻的情形，不是配方或调用写坏了——带原因拒（菜单进「此刻做不了」），不报写者未建。
      // 阶段性简化（总纲 1.3.3）：逐件物暂不能当原料耗掉；原因与前置依赖：逐件物的耐久、持有边随加工销毁的规则未建；退场里程碑：该规则落地后拆掉这一拒。
      if (lots.some((a) => a.account === d.account && a.instanced)) throw refuse(`craft ${recipe}: consuming individual pieces (${d.account}) is not built yet`, { reason: 'why_piece_input', item });
      taken.set(d.account, (taken.get(d.account) ?? 0n) + d.qty);
      draws.push({ account: d.account, resource: parseAccount(engine, d.account).resource, qty: d.qty });
    }
  }
  return { ok: true, n, draws, used };
}

/** 一份计划的比较串（解析与写入两次计划须相同）。 @param {ReturnType<typeof planCraft>} p */
const planKey = (p) => JSON.stringify([p.minutes, p.failed, p.draws.map((d) => ({ ...d, qty: String(d.qty) })), p.outputs]);

/** 行动者此刻的位置值（struct:pos）；读不到即拒。 @param {CraftEngine} engine @param {object} state @param {string} actor */
function hereOf(engine, state, actor) {
  const v = dimOrNull(engine, state, kindOfEntity(engine, state, actor), actor, POS)?.value;
  if (!isObj(v)) throw refuse(`${actor} has no known place to work in`, { reason: 'why_no_place' });
  return { ...Object(v) };
}

/**
 * 落一份计划：一笔 post 扣原料（做成的批次与有残料的坏批入加工去处，无残料的坏批入损耗去处）、出产物与残料（出加工来源）到行动者名下新批次；
 * 有洒落（残料全算洒落）再一笔把那几件分出新批次、落点为行动者脚下；最后练习（做坏也照练）。
 * @param {CraftEngine} engine @param {object} state @param {ReturnType<typeof planCraft>} p @param {unknown} tx
 */
function writeCraft(engine, state, p, tx) {
  const rule = craftLedger(engine);
  const here = hereOf(engine, state, p.actor);
  /** @type {unknown[]} */
  const legs = p.draws.map((d) => ({ account: d.account, delta: -d.qty }));
  for (const u of p.used) {
    const done = BigInt(u.perBatch * (p.batches - p.failed));
    const bad = BigInt(u.perBatch * p.failed);
    if (done > 0n) legs.push({ sink: rule.sink, resource: u.resource, qty: done });
    if (bad > 0n) legs.push({ sink: p.lost ? rule.lossSink : rule.sink, resource: u.resource, qty: bad });
  }
  // 产物并进本人随身同用途的那一批散货（账本的唯一入账点 ledger.mjs#lotFor，与成交、要约收货、拾取同一口径；李白 12-08 Q1-1）：一批一户会碎到凑不够一张单。
  const made = p.outputs.filter((o) => o.made > 0).map((o) => ({ ...o, account: lotFor(engine, state, { holder: p.actor, resource: o.resource, purpose: rule.purpose, spot: null }, tx).account }));
  for (const o of made) legs.push({ source: rule.source, resource: o.resource, qty: o.made }, { account: o.account, delta: o.made });
  post(engine, state, { legs, reason: rule.reason, refs: { holder: p.actor, recipe: p.recipe } }, tx);
  for (const o of made) {
    if (o.spilled === 0) continue;
    // 洒落的落在脚下：脚下这一处已有本人同种的堆即并进去（同一入账点），没有才另记一批。
    const spill = lotFor(engine, state, { holder: p.actor, resource: o.resource, purpose: rule.purpose, spot: here, from: o.account }, tx);
    const { key } = parseAccount(engine, o.account);
    post(engine, state, { legs: [{ account: o.account, delta: -o.spilled }, { account: spill.account, delta: o.spilled, lot: { splitFrom: key, spot: spill.spot } }], reason: rule.reason, refs: { holder: p.actor, recipe: p.recipe } }, tx);
  }
  // 练习按配方标准工时算（不按熟练度或减益拉长的实际耗时）。
  practice(engine, state, { subject: p.actor, skill: p.skill, source: String(ruleValue(engine.docData, CRAFTING, RULE.practiceSource)), minutes: Number(recipeCol(engine, p.recipe, COL.minutes)) * p.batches, difficulty: p.skillMin }, tx);
}

/**
 * craft 的写者（见文件头）。开工准入与到期结算由内核明说（ctx.phase）；到期结算按开工时读到的熟练度（ctx.held，开工时经 hold 交给内核随活动存着）。
 * 抽签时刻 = 开工分钟 ctx.start：开工准入与试写即此刻，到期结算是活动记录的开工时刻。
 * @param {CraftEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {{phase: string, start: number, held?: unknown}} ctx
 */
export function craftWriter(engine, state, effect, ctx) {
  const settling = ctx.phase === PHASE.settle;
  if (settling && typeof ctx.held !== 'number') throw new KernelError('E-DIM-STRUCT-FIELD', {}, `craft ${String(effect.recipe)}: the skill read when it began was not kept with the activity`);
  const locked = settling ? Number(ctx.held) : undefined;
  const minute = ctx.start;
  const plan = planCraft(engine, state, effect, minute, locked);
  hereOf(engine, state, plan.actor);
  return {
    advanceMinutes: plan.minutes,
    hold: plan.s,
    write: (/** @type {unknown} */ tx) => {
      const now = planCraft(engine, state, effect, minute, locked);
      if (planKey(now) !== planKey(plan)) throw refuse(`craft ${plan.recipe}: what can be had or how long it takes changed since it was planned`, { reason: 'why_plan_changed' });
      writeCraft(engine, state, now, tx);
      return { batches: now.batches, failed: now.failed, asked: Number(effect.batches) };
    },
  };
}

/**
 * craft 的打断写者（见文件头）：已经做完的整批照实落账，交回事实 {batches, failed, asked}；一批都没做完、料或工具已够不着即没有要落的账。
 * @param {CraftEngine} engine @param {object} state @param {Record<string, unknown>} effect @param {{start: number, elapsed: number, planned: number, held?: unknown}} ctx
 * @returns {((tx: unknown) => Record<string, number>) | undefined}
 */
export function craftInterrupted(engine, state, effect, ctx) {
  const asked = Number(effect.batches);
  const done = wholeDone(asked, ctx);
  if (done < 1 || typeof ctx.held !== 'number') return undefined;
  const locked = ctx.held;
  // 与到期结算同一份核对：按开工锁定的熟练度排前 done 批的计划，人还得有个落脚处（洒落要落地）。
  const plan = possible(() => {
    const p = planCraft(engine, state, { ...effect, batches: done }, ctx.start, locked);
    hereOf(engine, state, p.actor);
    return p;
  });
  if (plan === null) return undefined;
  return (tx) => {
    writeCraft(engine, state, plan, tx);
    return { batches: plan.batches, failed: plan.failed, asked };
  };
}

/** craft 原语写者的登记项（systems.craft.primitiveWriter；item 域 manifest 收齐）。 */
export const CRAFT_WRITER = registerPrimitiveWriter('rules/item/craft.mjs#craftWriter', craftWriter);
/** craft 打断写者的登记项（systems.craft.interruptWriter；item 域 manifest 收齐）。 */
export const CRAFT_INTERRUPTED = registerInterruptWriter('rules/item/craft.mjs#craftInterrupted', craftInterrupted);
