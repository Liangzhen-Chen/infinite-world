// S2-M1a（估值与价格路由）黑盒验收支撑。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-m1a。
// 只做四件事：临时根与隔离副本（夹具只改副本里的数据文件）；产品入口的薄包装（开局、选来历、推进、存读档）；
// 从状态里按键名 costBasis 扫记录（不依赖写码分支把它放在哪条路径）；从 world/ 数据手算期望值（卷三乙 V-1、V-2、V-4，卷六 §4.21）。
// 不 mock 任何内核、规则或入口；前提全部由真实动作或数据夹具造；期望值的物品、材料、数额、曲线都从 world/ 读，不写死。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { express } from '../../support/express.mjs';
import { withIsolatedRepo } from '../../support/isolated-repo.mjs';
import { init } from '../../../server-plugin/index.mjs';
import { testTempRoot, removeTempRoot, writeUnderTempRoot } from '../../accept/temp-root.mjs';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

// —— 数据（期望值来源；全部读 world/，不抄数）——
const dimension = (name) => JSON.parse(readFileSync(join(ROOT, 'world/ontology/dimensions', name), 'utf8'));
const ruleRows = (file) => JSON.parse(readFileSync(join(ROOT, 'world/rules/tables', file), 'utf8')).rows;
const ruleValue = (file, key) => {
  const row = ruleRows(file).find((r) => r.key === key);
  assert.ok(row, `${file} 应有规则行 ${key}`);
  return row.value;
};
export const VOCAB = dimension('_vocab.json').families;
export const ITEM_ROWS = dimension('item.json').rows;
export const MATERIAL_ROWS = dimension('material.json').rows;
export const PERSON_ROWS = dimension('person.json').rows;
export const ORIGIN_ENTRIES = VOCAB.origin.entries;
export const RESOURCE_IDS = JSON.parse(readFileSync(join(ROOT, 'world/rules/tables/economy/resources.json'), 'utf8')).rows.map((r) => r.key);
export const ACCOUNT_SEP = ruleValue('economy/ledger.json', 'account').sep;
// 价值换算参数（卷三乙 V-1 ②、V-3 成色与新鲜曲线；数值只从规则表读）。
export const UNIT_VALUE = ruleValue('valuation.json', 'unitValue');
export const BASE_COND_CURVE = ruleValue('valuation.json', 'conditionCurve');
export const BASE_FRESH_CURVE = ruleValue('valuation.json', 'freshnessCurve');
// 本卡夹具用的物品：一件可穿戴物（起始物，n 由出身条目给出）。
export const FX_ITEM = 'item_clothes';
export const FX_MATERIAL_GROUP = 'mgroup_body';
// 本卡的起始物：出身条目里出现过的全部物品（数据推出，去重）。
export const START_ITEMS = [...new Set(Object.values(ORIGIN_ENTRIES).flatMap((o) => (o.startingItems ?? []).map((s) => s.item)))];

export const valueMultOf = (materialRef) => {
  const row = MATERIAL_ROWS[materialRef];
  assert.ok(row, `材料 ${materialRef} 应在材料表里`);
  assert.equal(typeof row.valueMult, 'number', `材料 ${materialRef} 应有数值型 valueMult`);
  return row.valueMult;
};

// 分段线性查表，两端之外取端点值（与卷三乙 lookup 的口径一致）。
export function lookupCurve(curve, x) {
  const pts = [...curve].sort((a, b) => a[0] - b[0]);
  if (x <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return last[1];
}

// 卷三乙 V-1 ②（M-1 sum 口径）：valueBase = massKg × Σ(share × valueMult) × unitValue。
export function handValueBase(massKg, materials) {
  const sum = materials.reduce((s, m) => s + m.share * valueMultOf(m.materialRef), 0);
  return massKg * sum * UNIT_VALUE;
}
// 卷三乙 V-2 单件内在值（不含稀缺项、装饰项）。全新实例：durability = 1（卷三乙 §4.10 :1372）、spoilage = 0（§4.12 P-1）；
// 不适用的项（不记耐久或腐坏的物）不乘，与"曲线在 0/1 处取值为 1"的数据一致。
export function handInstanceValue(massKg, materials, condCurve = BASE_COND_CURVE, freshCurve = BASE_FRESH_CURVE) {
  return handValueBase(massKg, materials) * lookupCurve(condCurve, 1) * lookupCurve(freshCurve, 0);
}

// 一件物品在出身条目里的起始数量（数据推出；同一物品出现多条时求和）。
export const grantOf = (rowId, item) => (originOf(rowId).startingItems ?? [])
  .filter((s) => s.item === item).reduce((n, s) => n + s.n, 0);
export const originOf = (rowId) => ORIGIN_ENTRIES[PERSON_ROWS[rowId].origin];
export const startingCoinOf = (rowId) => ({ res: originOf(rowId).startingCoin, amount: originOf(rowId).startingMoney });

// 物品的资源种类：_vocab resource 族里 item 字段指向该物品的行（找不到则 null，由调用方决定）。
export function resOfItemOrNull(item) {
  const found = Object.keys(VOCAB.resource.entries).filter((k) => VOCAB.resource.entries[k].item === item);
  return found.length === 1 ? found[0] : null;
}

// —— 临时根与夹具 ——
const m1aTempRoots = [];
const m1aNewSaveRoot = () => {
  const r = testTempRoot('m1a-save-');
  m1aTempRoots.push(r);
  return r;
};
export function cleanup() {
  for (const r of m1aTempRoots.splice(0)) removeTempRoot(r);
}

// 干净开局：真 init，存档根为临时根。
export async function freshWorld() {
  const saveRoot = m1aNewSaveRoot();
  const world = await init(express.Router(), { saveRoot });
  return { world, saveRoot };
}

// 在 HEAD 的隔离副本里改数据（只改副本里的 JSON，改完用副本里的 server-plugin 装配一局）。
// edits: [{ file: 仓库相对路径, mutate(doc) }]；fn({ mod, world, saveRoot }) 的返回值原样返回。
export async function withFixture(edits, fn) {
  return withIsolatedRepo(async (copyRoot) => {
    for (const e of edits) {
      const p = join(copyRoot, e.file);
      const doc = JSON.parse(readFileSync(p, 'utf8'));
      e.mutate(doc);
      writeUnderTempRoot(copyRoot, e.file, JSON.stringify(doc, null, 1));
    }
    const mod = await import(pathToFileURL(join(copyRoot, 'server-plugin', 'index.mjs')).href);
    const saveRoot = m1aNewSaveRoot();
    const world = await mod.init(express.Router(), { saveRoot });
    return fn({ mod, world, saveRoot });
  });
}

// 夹具一：起始物的材料行（数据：物品表该行加一条 material，份额 1）。
export const materialEdit = (materialRef) => ({
  file: 'world/ontology/dimensions/item.json',
  mutate: (d) => { d.rows[FX_ITEM].material = [{ group: FX_MATERIAL_GROUP, materialRef, share: 1 }]; },
});
// 夹具二：成色曲线（数据：规则表 valuation.json 的 conditionCurve 行）。
export const condCurveEdit = (curve) => ({
  file: 'world/rules/tables/valuation.json',
  mutate: (d) => { d.rows.find((r) => r.key === 'conditionCurve').value = curve; },
});
export const fixtureMaterials = (materialRef) => [{ group: FX_MATERIAL_GROUP, materialRef, share: 1 }];

// —— 结果与状态的通用读法 ——
export const isOk = (r) => r?.ok === true || r?.result === 'ok';
export const stateJson = (s) => JSON.stringify(s, (_k, v) => (typeof v === 'bigint' ? `${v}n` : v));

// 开局菜单里选来历的候选（person 来历行 id 的数组，下标即 act 的 origin 槽值）。
export function offered(world) {
  const a = world.menu(null).affordances.find((x) => (x.act ?? x.id) === 'act_choose_origin');
  assert.ok(a, '开局菜单应含 act_choose_origin');
  assert.ok(Array.isArray(a.slots?.origin), 'act_choose_origin 应给出 origin 候选');
  return a.slots.origin;
}
export const chooseOrigin = (world, index) =>
  world.act({ act: 'act_choose_origin', slots: { species: 0, origin: index, place: 0, lodge: 0 } });
export const chooseRow = (world, rowId) => chooseOrigin(world, offered(world).indexOf(rowId));
// 候选里带某件起始物的来历行（数据推出）。
export function rowWithItem(world, item) {
  const row = offered(world).find((r) => (originOf(r).startingItems ?? []).some((s) => s.item === item));
  assert.ok(row, `候选来历中应有带起始物 ${item} 的来历（数据推出）`);
  return row;
}
export const newPersons = (world, before) => Object.keys(world.state.created ?? {})
  .filter((id) => !before.includes(id) && world.state.created[id].kind === 'person');
export const createdIds = (world) => Object.keys(world.state.created ?? {});

// —— costBasis 取证（写码方定的路径：stockLots.<持有人>.<用途>.<资源种类>.<批次键>.costBasis，整数，卷三乙 §2.3）——
// 批次键即账户串的末段：批次的账户余额在 accounts.<持有人>.<用途>.<资源种类>.<批次键>。
// 估不出时批次上不写 costBasis 键：严格形状只有两种，键不存在＝未知（known:false, value:null）；键存在＝必须是非负整数（known:true）。
// 其余任何表示（0、null、字符串、对象）一律报错，不当作未知。
const lotKeyStr = (e) => [e.holder, e.purpose, e.res, e.key].join('|');
// 当前全部批次账户的键集合（开局前取一份，作"开局之后新出现"的基线）。
export const costKeysOf = (state) => new Set(accountEntries(state).map(lotKeyStr));
export function lotCostOf(state, e) {
  const lot = state.stockLots?.[e.holder]?.[e.purpose]?.[e.res]?.[e.key];
  if (lot === undefined || lot === null || !Object.prototype.hasOwnProperty.call(lot, 'costBasis')) {
    return { known: false, value: null };
  }
  assert.ok(Number.isInteger(lot.costBasis) && lot.costBasis >= 0,
    `批次 ${lotKeyStr(e)} 的 costBasis 应为非负整数，实得 ${JSON.stringify(lot.costBasis)}`);
  return { known: true, value: lot.costBasis };
}

// 某资源种类（物品）上、开局之后新出现的批次：{ holder, purpose, res, key, known, value }。
export function lotsOfItem(state, item, freshKeys) {
  const res = resOfItemOrNull(item);
  if (res === null) return [];
  return accountEntries(state)
    .filter((e) => e.res === res && !freshKeys.has(lotKeyStr(e)))
    .map((e) => ({ holder: e.holder, purpose: e.purpose, res: e.res, key: e.key, ...lotCostOf(state, e) }));
}
// 已知批次的 costBasis 数值。
export const numbersOf = (recs) => recs.filter((r) => r.known).map((r) => r.value);
// 前提断言：要求的批次必须存在且每一条都读得到 costBasis；读不到即失败，不许把空列表求和成 0。
export function knownValues(recs) {
  assert.ok(recs.length > 0, '前提：应有起始物的批次账户（读不到批次即失败）');
  for (const rec of recs) assert.equal(rec.known, true, `批次 ${rec.key} 应有 costBasis，实得 ${JSON.stringify(rec)}`);
  return recs.map((r) => r.value);
}
export const sumNums = (xs) => xs.reduce((s, x) => s + x, 0);

// —— 守恒与账户（卷六 :365 守恒式）——
export function accountEntries(state) {
  const out = [];
  for (const [holder, byPurpose] of Object.entries(state.accounts ?? {})) {
    for (const [purpose, byRes] of Object.entries(byPurpose ?? {})) {
      for (const [res, byKey] of Object.entries(byRes ?? {})) {
        for (const [key, v] of Object.entries(byKey ?? {})) {
          assert.equal(typeof v, 'number', '账户余额应为 integer（struct:holderAccounts）');
          out.push({ str: [holder, purpose, res, key].join(ACCOUNT_SEP), amount: v, holder, purpose, res, key });
        }
      }
    }
  }
  return out;
}
const cumOf = (v) => (typeof v === 'number' ? v : v?.cumulative);
export function assertConserved(state, res) {
  const t = state.ledgerTotals?.[res] ?? {};
  let inflow = 0;
  let outflow = 0;
  for (const [code, v] of Object.entries(t)) {
    if (code.startsWith('src_')) inflow += cumOf(v);
    else if (code.startsWith('sink_')) outflow += cumOf(v);
  }
  const bal = accountEntries(state).filter((e) => e.res === res).reduce((s, e) => s + e.amount, 0);
  assert.equal(bal, inflow - outflow, `资源 ${res} 违反守恒式（卷六:365）`);
}
export const balanceOf = (state, holder, res) => accountEntries(state)
  .filter((e) => e.holder === holder && e.res === res).reduce((s, e) => s + e.amount, 0);

// 逐位比较用的规范形式（键按字典序）。
export const canon = (v) => JSON.stringify(v, (_k, x) => {
  if (typeof x === 'bigint') return `${x}n`;
  if (x && typeof x === 'object' && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]));
  return x;
});
