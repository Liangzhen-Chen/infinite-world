// ALIVE-1 生存验收的共用：化身过一天（玩家正式动作）与“一口不吃”的手算。
import assert from 'node:assert/strict';
import { dead, severity } from '../../support/alive1-world.mjs';

const WELL = 'bld_well_bs';

// 账本按克、毫升记件（#121），一次喝多少、吃多少从数据表换算：一杯 = 陶杯容积 × 水的液态密度（kg/L）÷ 一件水的质量；一顿 = 燕麦材料的一餐上限（g）÷ 一件燕麦的质量。
function servings(g) {
  const rows = (kind) => g.engine.registry.tables.get(kind).rows;
  const row = (id) => rows('item')[id];
  const matOf = (id) => rows('material')[row(id).material[0].materialRef];
  return {
    cup: Math.floor((row('item_clay_cup').volumeCapacity * matOf('item_water').density.liquid) / row('item_water').massKg),
    meal: Math.floor(matOf('item_oats').mealCap / 1000 / row('item_oats').massKg),
  };
}

/** 化身过一天：走到井边喝到喝不下，等水排空再喝一次，回落脚处吃一顿主食（不够一顿就减半再试），欠觉就睡。全是菜单里的正式动作。 */
export function playAvatarDay(g, who) {
  const find = (act) => g.menu(null).affordances.find((x) => x.act === act);
  const goTo = (place) => {
    const at = find('act_walk')?.slots.place.indexOf(place) ?? -1;
    if (at >= 0) assert.equal(g.act({ act: 'act_walk', slots: { place: at } }).ok, true, `走到 ${place}`);
  };
  const { cup, meal } = servings(g);
  goTo(WELL);
  for (let round = 0; round < 3; round += 1) {
    const sip = find('act_ingest_stock');
    const point = sip.slots.point.indexOf(WELL);
    const stock = sip.slots.stock.indexOf('mat_water');
    const qty = [8, 5, 3, 1].map((cups) => cups * cup).find((n) => g.act({ act: 'act_ingest_stock', slots: { point, stock }, numbers: { qty: n } }).ok);
    assert.ok(qty !== undefined || round > 0, '第一轮喝得到水');
    assert.equal(g.advance(45).ok, true);
  }
  goTo(Object.values(g.state.holdings[who]).find((e) => e.kind === 'hk_lodges').subject);
  for (let n = 0; n < 2; n += 1) {
    const goods = find('act_ingest')?.slots.goods.indexOf('res_oats') ?? -1;
    if (goods >= 0 && severity(g, who, 'status_hungry') > 0.3) {
      for (let qty = meal; qty >= 1 && !g.act({ act: 'act_ingest', slots: { goods }, numbers: { qty } }).ok; qty = Math.floor(qty / 2));
    }
    if (n === 0) g.act({ act: 'act_sleep' });
  }
}

/**
 * “一口不吃”的手算：先用第 1 天把饱腹耗空，之后每天的日需从体脂出（每千克 fatSatietyPerKg）。
 * 逐日按当天的代谢累加（每天推进前调一次 day）：有人会在这段时间里进入老年，日需系数变了，只拿最后一天的代谢倒推会算错。
 * @returns {{day: () => void, of: (id: string) => number}}
 */
export function foodlessLedger(g, ids) {
  const perKg = g.engine.docData.tableDocs.health.rows.find((r) => r.key === 'fatSatietyPerKg').value;
  const sums = new Map();
  let days = 0;
  return {
    day: () => {
      days += 1;
      if (days === 1) return;
      for (const id of ids) {
        if (dead(g, id)) continue;
        const m = g.views.metabolismOf(id);
        sums.set(id, (sums.get(id) ?? 0) + m.food.base / (m.fatKg.value * perKg));
      }
    },
    of: (id) => Math.min(1, sums.get(id) ?? 0),
  };
}
