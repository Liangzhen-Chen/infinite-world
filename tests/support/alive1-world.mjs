// ALIVE-1 居民行为测试共用：真实开局（化身选来历后居民落地），不 mock、不改数据。
import { bufferDays8, householdOf } from '../../server-plugin/rules/economy/surplus.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { init } from '../../server-plugin/index.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { post } from '../../server-plugin/rules/economy/ledger.mjs';
import { governorOf } from '../../server-plugin/rules/polity/govern.mjs';
import { express } from './express.mjs';
import { accountsOf, postStockTake, stockTakeAvailable } from './ledger-num.mjs';

/** 开一局并选来历；residents 是会自己拿主意的居民（已落地的手写居民）。 */
export async function openWorld(saveRoot) {
  const g = await init(express.Router(), { saveRoot });
  const a = g.menu(null).affordances.find((x) => x.act === 'act_choose_origin');
  assert.ok(a.slots.lodge.some((_, i) => g.act({ act: a.act, slots: { species: 0, origin: 0, place: 0, lodge: i } }).ok), '有一个落脚处被接受');
  return { g, who: g.menu(null).self.subject, residents: Object.keys(g.state.minds).sort() };
}
export const rowsOf = (g) => g.engine.registry.tables.get('person').rows;
export const townOf = (g, id) => governorOf(g.engine, g.state, rowsOf(g)[id].homePlace)?.org;
export const dead = (g, id) => g.state.terminated?.[id] !== undefined;
export const severity = (g, id, status) => g.state.statuses?.[id]?.[status]?.severity ?? 0;
/** 某人名下或其家户名下某资源的总件数。 */
export const held = (g, holder, resource) => accountsOf(g.engine, g.state, holder).filter((a) => a.resource === resource).reduce((s, a) => s + a.balance, 0);

/** 用账本唯一取用入口把一处存量单元抽干（同 alive1-accept 第 4 条），抽出来的记到 to 名下。 */
export function drain(g, unit, to) {
  const t = { unit, stockResource: 'res_mat_water', product: 'res_water' };
  const qty = stockTakeAvailable(g.engine, g.state, t);
  assert.ok(qty > 0);
  const r = runTransaction(g.engine, g.state, (tx) => postStockTake(g.engine, g.state, { ...t, qty, holder: to, reason: 'verb_take' }, tx));
  assert.equal(r.ok, true, JSON.stringify(r.code));
  assert.equal(stockTakeAvailable(g.engine, g.state, t), 0);
}

/** 把这些持有人名下的主食记入损耗去处（账本唯一写入口，守恒照核），当作没有口粮；返回去掉的件数。 */
export function loseStaple(g, holders) {
  let n = 0;
  const r = runTransaction(g.engine, g.state, (tx) => {
    for (const holder of holders) {
      for (const a of accountsOf(g.engine, g.state, holder).filter((x) => x.resource === 'res_oats' && x.balance > 0)) {
        post(g.engine, g.state, { legs: [{ account: a.account, delta: -a.balance }, { sink: 'sink_loss', resource: a.resource, qty: a.balance }], reason: 'verb_take' }, tx);
        n += a.balance;
      }
    }
  });
  assert.equal(r.ok, true, JSON.stringify(r.code));
  return n;
}

const dimensionRows = (name) => JSON.parse(readFileSync(new URL(`../../world/ontology/dimensions/${name}.json`, import.meta.url), 'utf8')).rows;
const ITEMS = dimensionRows('item');
const MATERIALS = dimensionRows('material');
/** 这件东西带不带能量：只读物品的材料构成与材料数据。 */
const carriesEnergy = (item) => (ITEMS[item]?.material ?? []).some(({ materialRef }) => {
  const m = MATERIALS[materialRef];
  return (m.edibleFraction ?? 0) * (1 - (m.moisture ?? 0)) * (m.energyDensity ?? 0) > 0;
});

/** 每人吃喝睡的记录（从日志读）：drank 是喝水次数，ate 是吃带能量的食料（能补饱腹的；吃盐这类不算吃饭）的次数，slept 是睡着的次数；waterKg、foodKg 是按事件累计的质量（千克）。
 * 只读内存里的日志窗口；跨多天统计用 addLife 配 logTap 逐日累计。 */
export function lifeLog(g) {
  return addLife(new Map(), g.logBook.entries);
}

/** 把一批日志条目里的吃喝睡记进 out（lifeLog 的累计写法）。 @param {Map<string, {drank: number, ate: number, slept: number, waterKg: number, foodKg: number}>} out @param {Iterable<any>} entries */
export function addLife(out, entries) {
  const of = (id) => { let x = out.get(id); if (!x) out.set(id, (x = { drank: 0, ate: 0, slept: 0, waterKg: 0, foodKg: 0 })); return x; };
  for (const e of entries) {
    if (e.verb === 'verb_consume') {
      const x = of(e.payload.subject);
      if (e.payload.item === 'item_water') { x.drank += 1; x.waterKg += e.payload.massKg; }
      else if (carriesEnergy(e.payload.item)) { x.ate += 1; x.foodKg += e.payload.massKg; }
    } else if (e.verb === 'verb_status_onset' && e.payload.status === 'status_asleep') of(e.payload.subject).slept += 1;
  }
  return out;
}

/**
 * 逐段收日志：日志簿只在内存留最近的窗口（rules.saveLayout.logWindowEntries；线 8 Q2-1 起旧段正文按窗口裁去），跨多天的统计须每隔一段收一次。
 * 返回的函数每调一次，交出上次以来新记的全部条目（首次从全程位置 from 起，缺省为日志开头）；两次之间若已被窗口裁去一部分即断言失败（收得太稀，不静默漏数）。
 */
export function logTap(g, from = 0) {
  let at = from;
  return () => {
    const { base, entries } = g.logBook;
    assert.ok(at >= base, `两次收日志之间已被窗口裁去 ${base - at} 条`);
    const out = entries.slice(at - base);
    at = base + entries.length;
    return out;
  };
}

/** 让 id 这一户的存盐够过本人安全边际要几件盐（按户内各人日需与本人安全边际天数现算）：补进这么多，id 手上含盐的别的货就确有富余。 */
export function saltCushion(g, id) {
  const at = g.state.clock?.minute ?? 0;
  const salt = (who) => needCourses(g.engine, g.state, who, at).find((c) => c.row.id === 'bneed_salt');
  // 各人 awake 按各自的 r 归一：乘回他的 r（实物日耗）再除以本人的 r。
  const daily = householdOf(g.engine, g.state, id).members.reduce((s, m) => { const c = salt(m); return s + (c === undefined ? 0n : (c.awake * c.r) / salt(id).r); }, 0n);
  const piece = pieceRelief(g.engine, g.state, id, 'item_salt', salt(id));
  const need = (daily * bufferDays8(g.engine, g.state, id)) / 10n ** 8n;
  return Number((need + piece - 1n) / piece);
}
