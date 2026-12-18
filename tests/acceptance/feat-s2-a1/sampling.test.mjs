// S2-A1 黑盒验收 第 3 条：与化身同一套采样。依据 卷四:984 P-4（出生时刻必给，作者值保留）、卷十:559 R10-4.11（采样按种子键得出）。
// 出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-a1。口径见 09de055ac:docs/卡档案/feat-s2-a1/出题.md（drawByKey 逐值比对的口径说明）。
import { decimalQty } from '../../support/ledger-num.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { FOCUS, PERSON, SPECIES, ROOT, WORLDGEN, freshWorld, chooseFocusOrigin, cleanup, propsOf, posOf, canon, isOk, tableRowsOf } from './support.mjs';
import { vocabOf } from '../../support/governor-of-data.mjs';
import { dim } from '../../../server-plugin/kernel/dimensions.mjs';
import { residentMoney } from '../../support/resident-money.mjs';
import { pantryOfPeople } from '../../support/newcomer-reserve.mjs';

after(cleanup);

// ALIVE-1（PR #81）起开局住处存粮：每户一份（记在家户组织名下）、没有家户的人各一份（记在本人名下），内容由数据表推出：
// worldgen.homeProvision → 词表 starter_kit 条目（器具 items 与主食 staple）；物品 → 资源经词表 resource 的 outfit.resourceItemField 字段反查。
// 手写居民 origin 为空，没有出身给予（无随身起始物），故本人账户只可能是住处器具与口粮（outfit.purpose 用途、批次放在住处落脚处），
// 外加成年居民的开局铜钱（李白 12-02；钱种与枚数由数据表推出，随身、不落 spot）。
const KIT = vocabOf(ROOT).starter_kit.entries[WORLDGEN.homeProvision];
const OUTFIT = tableRowsOf(ROOT, 'social.json').outfit;
const RESOURCES = vocabOf(ROOT).resource.entries;
const MONEY = residentMoney();
const MONEY_PURPOSE = tableRowsOf(ROOT, 'economy/ledger.json').endowment.purpose;
const resourceOf = (item) => {
  const hits = Object.keys(RESOURCES).filter((k) => RESOURCES[k][OUTFIT.resourceItemField] === item);
  assert.equal(hits.length, 1, `${item} 应恰对应一个资源条目`);
  return hits[0];
};

test('3a. 作者值不被改写：物化后居民的 birthMinute 与 species 等于作者行的值（作者行与偏离合并读，经公开维度读入口 dim）；本人账户只可能是住处器具、口粮与成年居民开局铜钱', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  const read = (id, d) => dim(world.engine, world.state, 'person', id, d).value;
  const kitWant = new Map(KIT.items.map((x) => [resourceOf(x.item), x.n]));
  const staple = resourceOf(KIT.staple);
  let single = 0;
  let paid = 0;
  for (const id of FOCUS) {
    assert.equal(read(id, 'birthMinute'), PERSON[id].birthMinute, `${id} 的 birthMinute 应等于作者行`);
    assert.equal(read(id, 'species'), PERSON[id].species, `${id} 的 species 应等于作者行`);
    assert.equal(PERSON[id].origin, null, `前提：${id} 是手写居民（origin 为空）`);
    const acct = world.state.accounts?.[id];
    const money = MONEY[id]?.adult ? MONEY[id] : null;
    const coinKeys = money === null ? [] : [money.coin];
    if (money !== null) {
      paid += 1;
      const lots = acct?.[MONEY_PURPOSE]?.[money.coin] ?? {};
      assert.equal(Object.values(lots).reduce((a, b) => a + decimalQty(b), 0), money.n, `${id} 的开局铜钱应为 ${money.n} 枚 ${money.coin}`);
      for (const key of Object.keys(lots)) assert.equal(world.state.stockLots?.[id]?.[MONEY_PURPOSE]?.[money.coin]?.[key]?.spot, undefined, `${id} 的铜钱随身，不落 spot`);
    }
    if (typeof PERSON[id].household === 'string') {
      if (money === null) assert.equal(acct, undefined, `${id} 有家户，住处存粮记在家户名下，本人不应开户`);
      else {
        assert.deepEqual(Object.keys(acct), [MONEY_PURPOSE], `${id} 有家户，本人账户只应有铜钱用途`);
        assert.deepEqual(Object.keys(acct[MONEY_PURPOSE]), coinKeys, `${id} 有家户，本人账户只应有开局铜钱`);
      }
      continue;
    }
    single += 1;
    assert.equal(MONEY_PURPOSE, OUTFIT.purpose, '前提：铜钱与住处器具同一用途');
    assert.deepEqual(Object.keys(acct ?? {}), [OUTFIT.purpose], `${id} 没有家户，应单人开户且只有 ${OUTFIT.purpose} 用途`);
    const book = acct[OUTFIT.purpose];
    const pantry = pantryOfPeople(world, [id]);
    assert.deepEqual(Object.keys(book).sort(), [...kitWant.keys(), staple, ...Object.keys(pantry), ...coinKeys].sort(), `${id} 账户应恰为住处器具、口粮、存盐与应得铜钱，无其他随身物`);
    const spot = posOf(world, id);
    assert.ok(spot && typeof spot === 'object', `前提：${id} 有位置`);
    for (const [res, lots] of Object.entries(book)) {
      if (coinKeys.includes(res)) continue;
      const qtys = Object.values(lots);
      const total = qtys.reduce((a, b) => a + decimalQty(b), 0);
      if (kitWant.has(res)) {
        assert.equal(total, kitWant.get(res), `${id} 的 ${res} 应为 ${kitWant.get(res)} 件`);
        assert.ok(qtys.every((q) => q === '1'), `${id} 的器具 ${res} 应逐件成批（每批 1 件）`);
      } else if (Object.hasOwn(pantry, res)) {
        assert.equal(total, pantry[res], `${id} 的 ${res} 应为 ${pantry[res]} 件`);
      } else {
        assert.ok(Number.isInteger(total) && total > 0, `${id} 的口粮 ${res} 应为正整数件`);
      }
      for (const key of Object.keys(lots)) {
        assert.deepEqual(world.state.stockLots?.[id]?.[OUTFIT.purpose]?.[res]?.[key]?.spot, spot, `${id} 的 ${res} 批次 ${key} 应放在住处落脚处`);
      }
    }
  }
  assert.ok(single > 0, '前提：落脚郡里应有没有家户的手写居民（数据推出），否则单人开户分支未被覆盖');
  assert.ok(paid > 0, '前提：落脚郡里应有领开局铜钱的成年手写居民（数据推出）');
});

test('3b. 采样值落在物种的 bodyMassKg.clamp 内：adultMassKg 为有限数且在所选物种的 clamp 区间里', async () => {
  const { world } = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(world)).r), true);
  let checked = 0;
  for (const id of FOCUS) {
    const v = propsOf(world, id)?.adultMassKg;
    if (v === undefined) continue;
    checked += 1;
    assert.ok(Number.isFinite(v), `${id} 的 adultMassKg 应为有限数`);
    const [lo, hi] = SPECIES[PERSON[id].species].bodyMassKg.clamp;
    assert.ok(v >= lo && v <= hi, `${id} 的 adultMassKg ${v} 应落在 [${lo}, ${hi}] 内`);
  }
  assert.ok(checked > 0, '物化居民应写出 adultMassKg（与化身同一采样维度）');
});

test('3c. 确定性：同一种子两次独立开局 + 同一选择，每个物化居民的全部维度逐位相同', async () => {
  const a = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(a.world)).r), true);
  const b = await freshWorld();
  assert.equal(isOk((await chooseFocusOrigin(b.world)).r), true);
  for (const id of FOCUS) {
    assert.equal(canon(propsOf(a.world, id)), canon(propsOf(b.world, id)), `${id} 两次开局的偏离行应逐位相同`);
  }
});
