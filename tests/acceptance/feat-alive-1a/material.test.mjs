// ALIVE-1a 黑盒验收：物品材料组成的数据合规（卷三乙:158、卷二 §3.3 定点口径、卷三乙 I-5）与新增材料行的出处分档（卷二 §1.7、contracts.json 的 provenanceTiers）。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-alive-1a。依据与每条测的是什么见 docs/卡档案/feat-alive-1a/出题.md。
// 只读仓库数据：期望值全部从 world/ 现算，不写死行数、不写死 id 列表（除基线提交号，见 BASE）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const dimDoc = (name) => JSON.parse(readFileSync(join(ROOT, 'world/ontology/dimensions', name), 'utf8'));

const ITEM_DOC = dimDoc('item.json');
const ITEMS = ITEM_DOC.rows;
const MATERIAL_DOC = dimDoc('material.json');
const MATERIALS = MATERIAL_DOC.rows;
const VOCAB = dimDoc('_vocab.json').families;
const CONTRACTS = JSON.parse(readFileSync(join(ROOT, 'world/ontology/contracts.json'), 'utf8'));

// 物品表的 material 列声明（卷三乙:158）：maxSize 与 share 的精度都从数据读，不在测试里写死。
const MATERIAL_DIM = ITEM_DOC.dimensions.material;
const MAX_SIZE = MATERIAL_DIM.domain.maxSize;
const SHARE_FIELD = MATERIAL_DIM.of.fields.share;
const PRECISION = SHARE_FIELD.precision;
const MATGROUP = Object.keys(VOCAB.matgroup.entries);

// 卷二 §3.3「定点算术」：一切输入先转定点，小数第 PRECISION+1 位起截断（不四舍五入）。
const fixedOf = (x) => BigInt(Math.floor(Number((x * 10 ** PRECISION).toPrecision(15))));
const SCALE = 10n ** BigInt(PRECISION);
// 卷二:407 第 4 点「份额之和 = 1」：前几条各自转定点，末条取差（SCALE − 前几条之和）；数据里写的末条只作核对，
// 与取差结果相差不得超过 条数 × 10⁻⁴（即 条数 个定点单位）。
const portionSumOk = (list) => {
  const head = list.slice(0, -1).reduce((acc, e) => acc + fixedOf(e.share), 0n);
  const diff = SCALE - head;
  const last = fixedOf(list[list.length - 1].share);
  const tol = BigInt(list.length);
  const gap = last > diff ? last - diff : diff - last;
  return gap <= tol;
};

// 基线提交：派卡时 origin/master 的提交号（派卡.md 依赖核查）。新增材料行 = 当前 material.json 相对基线多出的 id。
// 对比须读固定提交（不读工作区，避免随写码分支变动）。
const BASE = 'b324b8c5b';
const baseMaterials = JSON.parse(execFileSync('git', ['show', `${BASE}:world/ontology/dimensions/material.json`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 })).rows;
const NEW_MATERIALS = Object.keys(MATERIALS).filter((id) => !Object.hasOwn(baseMaterials, id));

// 营养字段（卷三甲 §2.1 与卷三乙 :546）：新增行的这些字段须带出处，且出处分档不得是设计档。
const NUTRITION_FIELDS = ['energyDensity', 'moisture', 'carbContent', 'fiberContent', 'edibleFraction', 'nutrients', 'mealCap'];

// 写了 material 的物品行（本卡范围：食饮物品补材料；其余物品的必填核对在 ALIVE-1A2）。
const WITH_MATERIAL = Object.entries(ITEMS).filter(([, row]) => row.material !== undefined);
// 本卡的食饮物品（主会话 13 收窄范围后的必有材料名单）。
// item_animal_milk 畜种未注明，写码方报未找到，移交 ALIVE-1A2，本卡不列。
const FOOD_ITEMS = ['item_water', 'item_bread', 'item_fish', 'item_dried_fruit'];

test('1a. 前提与必有：食饮四件都写了 material，且非空（卷三乙:158，本卡范围）', () => {
  const bad = FOOD_ITEMS.filter((id) => !Array.isArray(ITEMS[id]?.material) || ITEMS[id].material.length === 0);
  assert.deepEqual(bad, [], '缺 material 或 material 为空的食饮物品');
  assert.ok(WITH_MATERIAL.length > 0, '前提：应有写了 material 的物品行');
});

test('1b. 凡写了 material 的物品：条数非空且不超过 maxSize（卷三乙:158）', () => {
  const bad = WITH_MATERIAL
    .filter(([, row]) => !Array.isArray(row.material) || row.material.length === 0 || row.material.length > MAX_SIZE)
    .map(([id]) => id);
  assert.deepEqual(bad, [], `material 非列表、为空或超过 ${MAX_SIZE} 条的物品`);
});

test('1g. 凡写了 material 的物品：份额和按卷二:407 第 4 点（末条取差，核对偏差不超过条数×10⁻⁴）', () => {
  const bad = WITH_MATERIAL
    .filter(([, row]) => Array.isArray(row.material) && row.material.length > 0)
    .filter(([, row]) => !portionSumOk(row.material))
    .map(([id]) => id);
  assert.deepEqual(bad, [], `份额和偏离 1 超过条数×10⁻⁴ 的物品（定点 SCALE=${SCALE}）`);
});

test('1c. 每件物品的 share 都在 [0,1] 内（卷三乙:158 的 fraction 域）', () => {
  const bad = Object.entries(ITEMS)
    .filter(([, row]) => Array.isArray(row.material))
    .filter(([, row]) => row.material.some((e) => typeof e.share !== 'number' || e.share < 0 || e.share > 1))
    .map(([id]) => id);
  assert.deepEqual(bad, [], 'share 不是 [0,1] 内数值的物品');
});

test('1d. 每件物品的 (group, materialRef) 不重复（卷三乙 I-5）', () => {
  const bad = Object.entries(ITEMS)
    .filter(([, row]) => Array.isArray(row.material))
    .filter(([, row]) => new Set(row.material.map((e) => `${e.group}|${e.materialRef}`)).size !== row.material.length)
    .map(([id]) => id);
  assert.deepEqual(bad, [], '同一（组，材料）重复出现的物品');
});

test('1e. 每条 materialRef 都在 material.json 里，每条 group 都在 matgroup 词表里（卷三乙 I-5）', () => {
  const badRef = [];
  const badGroup = [];
  for (const [id, row] of Object.entries(ITEMS)) {
    for (const e of Array.isArray(row.material) ? row.material : []) {
      if (!Object.hasOwn(MATERIALS, e.materialRef)) badRef.push(`${id}:${e.materialRef}`);
      if (!MATGROUP.includes(e.group)) badGroup.push(`${id}:${e.group}`);
    }
  }
  assert.deepEqual(badRef, [], '引用了 material.json 里不存在的材料');
  assert.deepEqual(badGroup, [], '使用了 matgroup 词表外的材料组');
});

test('1f. 前提：本卡有新增材料行（派卡依据：基线缺豌豆、卷心菜等食饮材料，须补入）', () => {
  assert.ok(NEW_MATERIALS.length > 0, '相对基线应有新增的材料行');
});

test('4a. 新增材料行都带非空出处（citation 在 cellGrades 或 sources 里）', () => {
  const bad = NEW_MATERIALS.filter((id) => citationsOf(MATERIALS[id]).length === 0);
  assert.deepEqual(bad, [], '没有任何非空出处的新增材料行');
});

test('4b. 新增材料行的营养值带 USDA FDC 出处（卷二十五 能:食；派卡依据）', () => {
  const bad = NEW_MATERIALS
    .filter((id) => NUTRITION_FIELDS.some((f) => Object.hasOwn(MATERIALS[id], f)))
    .filter((id) => !citationsOf(MATERIALS[id]).some((c) => /USDA|FDC/i.test(c)));
  assert.deepEqual(bad, [], '有营养字段却不含 USDA/FDC 出处的新增材料行');
});

test('4c. 新增材料行的 USDA 实测营养格（grade 为 measured）分档属于 literature，且 citation 带 FDC 条目号（读 contracts.json 的 provenanceTiers，不写死档名以外的规则）', () => {
  const allowed = CONTRACTS.provenanceTiers.literature.cellGrades;
  assert.ok(Array.isArray(allowed) && allowed.length > 0, '前提：contracts.json 应登记 literature 档的 cellGrades');
  const bad = [];
  for (const id of NEW_MATERIALS) {
    const cells = MATERIALS[id].cellGrades ?? {};
    for (const [key, cell] of Object.entries(cells)) {
      if (!NUTRITION_FIELDS.some((f) => key === f || key.startsWith(`${f}.`))) continue;
      // 设计格（designed，如 edibleFraction、mealCap、fiberContent）不在本条范围，与原 101 行同体例（出题.md 说明）。
      if (cell.grade !== 'measured') continue;
      if (!allowed.includes(cell.grade)) bad.push(`${id}:${key}=${cell.grade}`);
      if (!(typeof cell.citation === 'string' && /FDC\s*\d+/.test(cell.citation))) bad.push(`${id}:${key} 实测格 citation 无 FDC 条目号`);
    }
  }
  assert.deepEqual(bad, [], '新增材料行的 USDA 实测营养格分档不属于 literature，或 citation 无 FDC 条目号');
});

/** 一行上所有非空出处文本（cellGrades 的 citation、sources[] 的 citation）。 @param {any} row */
function citationsOf(row) {
  const fromCells = Object.values(row.cellGrades ?? {}).map((c) => c?.citation);
  const fromSources = (Array.isArray(row.sources) ? row.sources : []).map((s) => s?.citation);
  return [...fromCells, ...fromSources].filter((c) => typeof c === 'string' && c.trim() !== '');
}
