// 收口六常识矩阵（二）：步行、取用、做工、放下、拿起、穿上、脱下、取出——每个动作 × 六类常识（见底、跨村、中途变化、空手满包、连做两次、存读档）各一格。
// 真实开局、真实入口，不 mock、不改世界数据。底档只建一次（tests/support/consol6-matrix.mjs），每格从它拷一份世界走自己的情景；
// 地点、人、货、配方、数量一律从菜单、此处投影与世界数据里现找，本文件不写任何地名、人名、物名。
// 期望值由世界数据与规则推出（配方行写的每批用料与出货、规则表里存放一次的分钟、造前提时放进去的件数），不读被测动作的回包反推；
// 每格都核具体后果（件数、落点、持有边、时刻、拒因与事实）。改动库存的格末了另核「同处同种的散货恒为一堆」。
// 存读档的格只用进输入日志的入口造前提；玩家自己的耗时动作在一次请求里走到到期，「进行中」取世界里别人的活动正在途的时刻存档（见支撑文件与李白 12-14 裁定）。
import test from 'node:test';
import { obligationCells } from '../support/obligation-cells.mjs';
import assert from 'node:assert/strict';
import { dim, dimOrNull } from '../../server-plugin/kernel/dimensions.mjs';
import { isBusy, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { isLoose, isMedium, physicalItemOf, stockTakeAvailable } from '../../server-plugin/rules/economy/ledger.mjs';
import { fixedToolsAt, inputGroups, outputRows } from '../../server-plugin/rules/item/craft.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { drawHere, drawnAt, drawnRoom, vesselOf } from '../../server-plugin/rules/place/resource-field.mjs';
import { groundStoreyAt } from '../../server-plugin/rules/place/heightfield.mjs';
import { needsGrant, zoneAt } from '../../server-plugin/rules/place/zone.mjs';
import { placesOf } from '../../server-plugin/rules/polity/govern.mjs';
import { resourceOfItem } from '../../server-plugin/rules/social/outfit.mjs';
import { addStatus, removeStatus } from '../../server-plugin/rules/status/status.mjs';
import { roadBetween } from '../../server-plugin/rules/travel/routes.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import {
  blocked, card, carried, cell, chooseOrigin, conserved, drainTo, edges, facilityOf, foreignPlace, fork, gone, grant, inHandOf, instancePrefix, laid, laidOf, liquidAt, moveTo, norm, now, ok, once, openBare, play, rebase,
  refusedClean, registerCells, registering, saveLoadCell, sourceOf, spot, stow, stowMinutes, total, townOf, tx, untilBusy, walkTo, whole, wornKind,
} from '../support/consol6-matrix.mjs';

export const DOMAIN = 'work-stow';

// 本域各格互相要点名的动作行（登记表的键）。
const WALK = 'act_walk';
const TAKE = 'act_take_stock';
const CRAFT = 'act_craft';
const PUT = 'act_stow_put';
const PICK = 'act_stow_pick';
const WEAR = 'act_stow_wear';
const DOFF = 'act_stow_doff';
const TAKEOUT = 'act_stow_takeout';

// ---- 底档（各只建一次，此后只读、逐格拷贝）----
const bare = once(() => openBare('c6w-'));
const home = once(async () => rebase(chooseOrigin(fork(await bare()))));
const busy = once(async () => { const g = fork(await home()); untilBusy(g); return rebase(g); });
/** 人真走到本聚落的取用设施（井）跟前。 @param {() => Promise<any>} from */
const atFacility = (from) => once(async () => { const g = fork(await from()); const well = facilityOf(g); walkTo(g, well); return rebase(g, { well }); });
const atWell = atFacility(home);
const busyWell = atFacility(busy);
/** 人真走到邻近聚落的一处（far），homeAt 是出身的落脚处。 */
const abroad = once(async () => { const g = fork(await home()); const homeAt = spot(g); const far = foreignPlace(g); walkTo(g, far); return rebase(g, { far, homeAt }); });
/** 包里装着逐件物的开局（逐个来历试，头一个菜单里有「取出」的）。 */
const packed = once(async () => {
  const b = await bare();
  const [a] = fork(b).menu(null).affordances;
  for (let origin = 0; origin < a.slots.origin.length; origin += 1) {
    const g = chooseOrigin(fork(b), origin);
    if (card(g, TAKEOUT) !== undefined) return rebase(g);
  }
  throw new assert.AssertionError({ message: '前提：有一种来历把逐件物装在随身的包里' });
});
const packedBusy = once(async () => { const g = fork(await packed()); untilBusy(g); return rebase(g); });

// ---- 各格共用的读法 ----
const pos = (/** @type {any} */ g) => dim(g.engine, g.state, 'person', g.who, 'pos').value;
const sameCell = (/** @type {any} */ a, /** @type {any} */ b) => a.w === b.w && a.x === b.x && a.y === b.y && a.z === b.z;
const sleepStatus = (/** @type {any} */ g) => String(Object(ruleValue(g.engine.docData, 'health', 'sleep')).status);
const stowRule = (/** @type {any} */ g) => Object(ruleValue(g.engine.docData, 'social', 'stow'));
/** 菜单某个存放动作列出的头一件（只此一件同名的）：{resource, account}。 */
function piece(/** @type {any} */ g, /** @type {string} */ act) {
  const listed = card(g, act)?.slots.goods ?? [];
  const resource = listed.find((/** @type {string} */ r) => listed.filter((/** @type {string} */ x) => x === r).length === 1 && carried(g).filter((a) => a.resource === r).length === 1);
  const lot = carried(g).find((a) => a.resource === resource);
  assert.ok(lot !== undefined, `前提：菜单 ${act} 列出一件随身的、只此一件的逐件物`);
  return { resource: lot.resource, account: lot.account };
}
/** 随身的钱袋：一批钱（四枚以上），脚下没有同种的。 */
function purse(/** @type {any} */ g) {
  const lot = carried(g).find((a) => isMedium(g.engine, a.resource) && isLoose(g.engine, a.account) && a.balance >= 4 && laidOf(g, a.resource).length === 0);
  assert.ok(lot !== undefined, '前提：随身有一批钱（四枚以上），脚下没有同种的');
  return lot;
}
/** 存放提案（带耗时，与菜单动作展开出的同形）。 */
const stowing = (/** @type {any} */ g, /** @type {string} */ account, /** @type {number} */ qty, /** @type {string} */ handler) => {
  const entries = g.engine.vocab.families.stow_direction.entries;
  const direction = Object.keys(entries).sort().find((k) => entries[k].handler === handler);
  return { effects: [{ op: 'stow', actor: g.who, account, qty, direction }, { op: 'time', minutes: stowMinutes(g) }] };
};
/** 让人失去清醒（不进输入日志）。 */
const faint = (/** @type {any} */ g) => tx(g, (t) => addStatus(g.engine, g.state, g.who, sleepStatus(g), sleepStatus(g), t, now(g)));

/** 取用提案：在井边用头一种做得了的方法取至多 max 件，投入 1 分钟。 */
function drawing(/** @type {any} */ g, /** @type {any} */ d, /** @type {number} */ max) {
  const fill = drawHere(g.engine, g.state, g.who, g.well, d);
  assert.ok(fill !== null && fill.qty >= max, '前提：随身容器装得下这么多');
  return { effects: [{ op: 'take', actor: g.who, place: g.well, stock: d.stock, method: fill.effect.method, effortMinutes: 1, maxQty: max }] };
}
/** 取用卡在这处取用点、这种存量下的默认意图（方法取级联放行的头一个，投入分钟取菜单的默认量）。 */
function takeSpec(/** @type {any} */ g, /** @type {any} */ d) {
  const c = card(g, TAKE);
  const si = c.slots.stock.indexOf(d.stock);
  const mi = c.cascade.method.allow[si][0];
  return { targets: { point: g.well, stock: d.stock, method: c.slots.method[mi] }, numbers: { minutes: c.suggest.minutes.values[si][mi] } };
}

/**
 * 直线 from → to 上按 num ÷ den 比例的那一格（向线头取整）归哪个聚落管：那一列的地表层格所在的地点的统治组织；不在格空间里、没有地表、无主即 undefined。
 * @param {any} g @param {any} from @param {any} to @param {number} num @param {number} den
 */
function ownerAlong(g, from, to, num, den) {
  const column = { w: from.w, x: from.x + Math.trunc(((to.x - from.x) * num) / den), y: from.y + Math.trunc(((to.y - from.y) * num) / den) };
  const z = groundStoreyAt(g.engine, column);
  const zone = z === null ? null : zoneAt(g.engine, g.state, { ...column, z, coarse: true });
  return zone === null ? undefined : townOf(g, zone);
}

/**
 * 朝 place 走到一半（原定分钟的一半，向下取整）人昏过去，醒来接着走完。核半路打断的通用后果：恰打断这一段并带已走与原定的分钟、不留活动记录、身上的货一件不少、
 * 没到的不算到、账目守恒，醒来走得到。交回各时刻的位置与分钟，落在哪儿、剩多少工夫由各情景按它的落位规则核。
 * @param {any} g @param {string} place
 */
function fallMidway(g, place) {
  const from = pos(g);
  const started = ok(startActivity(g.engine, g.state, { effects: [{ op: 'walk', actor: g.who, place }] }, g.who));
  assert.ok(started.minutes >= 4, `前提：走到 ${place} 要 4 分钟以上`);
  const half = Math.floor(started.minutes / 2);
  ok(g.advance(half));
  assert.notEqual(spot(g), place, `走向 ${place}：还在路上，没到的不算到`);
  const held = norm(carried(g));
  const r = ok(faint(g));
  assert.deepEqual(r.ended.map((/** @type {any} */ e) => [e.actor, e.code, e.facts.elapsed, e.facts.planned]), [[g.who, 'E-ACT-CAPACITY', half, started.minutes]], `走向 ${place}：恰打断这段路，带已走与原定的分钟`);
  assert.deepEqual([isBusy(g.engine, g.state, g.who), spot(g) === place], [false, false], `走向 ${place}：不留活动记录，没到的不算到`);
  assert.equal(norm(carried(g)), held, `走向 ${place}：身上的货一件不少`);
  conserved(g, `走向 ${place} 半路昏倒之后`);
  const [fell, fellAt] = [pos(g), spot(g)];
  ok(tx(g, (t) => removeStatus(g.engine, g.state, g.who, sleepStatus(g), t)));
  const rest = ok(g.submitProposal({ effects: [{ op: 'walk', actor: g.who, place }] }));
  assert.equal(spot(g), place, `走向 ${place}：醒来接着走到了`);
  return { from, fell, fellAt, end: pos(g), planned: Number(started.minutes), half, rest: Number(rest.advancedMinutes) };
}

/**
 * 凑出做得成的做工情景，只用进输入日志的入口（摆位、存放）：找一处配着工具的地点、一张只缺一样料的配方，那样料化身的住处放着——拿上够做 batches 批的件数，站到那处。
 * 每批用料 per 取配方行的数据（rules/item/craft.mjs#inputGroups 的 v1 读法），与写者拒收时报的所缺件数互相对得上。返回 {station, recipe, resource 那样料, per, outs 每批出货}。
 * @param {any} g @param {number} batches
 */
function craftScene(g, batches) {
  const { engine } = g;
  const homeAt = spot(g);
  const resources = Object.keys(engine.vocab.families.resource.entries);
  const tools = (/** @type {string} */ place) => { try { return fixedToolsAt(engine, g.state, place); } catch { return []; } };
  for (const station of [...engine.bake.placeTree.parentOf.keys()].sort().filter((p) => tools(p).length > 0)) {
    const probe = fork(g);
    if (!probe.submitProposal({ effects: [{ op: 'move', subject: g.who, to: station }] }).ok) continue;
    for (const u of blocked(probe, CRAFT).filter((/** @type {any} */ x) => x.facts.reason === 'why_missing_input' && typeof x.slots.recipe === 'string')) {
      const item = String(u.facts.item);
      const resource = resources.find((r) => physicalItemOf(engine, r) === item);
      const per = inputGroups(engine, u.slots.recipe).flat().find((o) => o.consumed && o.items.includes(item))?.qty;
      const stock = laid(g).find((a) => a.resource === resource && a.zone === homeAt && isLoose(engine, a.account) && per !== undefined && a.balance >= per * batches && inHandOf(g, a.resource) === 0);
      if (stock === undefined || per !== Number(u.facts.want)) continue;
      const trial = fork(g);
      ok(stow(trial, stock.account, per * batches, 'pick'));
      moveTo(trial, g.who, station);
      if (!(card(trial, CRAFT)?.slots.recipe ?? []).includes(u.slots.recipe)) continue;
      ok(stow(g, stock.account, per * batches, 'pick'), '前提：从住处拿上料');
      moveTo(g, g.who, station);
      const outs = outputRows(engine, u.slots.recipe).map((o) => ({ resource: resourceOfItem(engine, o.item), qty: o.qty }));
      return { station, recipe: String(u.slots.recipe), resource: String(resource), per, outs, homeAt };
    }
  }
  throw new assert.AssertionError({ message: '前提：有一张配方只缺住处放着的一样料、工具齐备' });
}
const crafting = (/** @type {any} */ g, /** @type {string} */ recipe, /** @type {number} */ batches) => play(g, CRAFT, { targets: { recipe }, numbers: { batches } });

export const CELLS = {
  ...obligationCells(home),
  [WALK]: {
    depletion: cell('走到了就是到了：人恰落在目的地，时钟恰走路上的分钟；剩下的路为零——目的地不再是候选，再走被拒（已经在那儿）、零变化', async (act) => {
      const g = fork(await home());
      const dest = facilityOf(g);
      const t0 = now(g);
      const r = ok(play(g, act, { targets: { place: dest } }));
      assert.ok(r.advancedMinutes >= 1 && now(g) === t0 + r.advancedMinutes, '走路花了时间，时钟恰走这么多');
      assert.deepEqual([spot(g), g.menu().here.place, isBusy(g.engine, g.state, g.who)], [dest, dest, false], '人恰落在目的地，不留活动记录');
      assert.equal(card(g, act).slots.place.includes(dest), false, '已经在那儿：不再是步行候选');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'walk', actor: g.who, place: dest }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_already_there' }, '已经在目的地再走');
    }),
    'cross-village': cell('真走到邻近聚落：眼前换成当地，那个聚落的公共地标到了就认得（出发前不认得的也在内）；家里的货只凭记得（带多久以前看见的）、不在眼前也拿不到；回老家的路在候选里', async (act) => {
      const g = fork(await home());
      const homeAt = spot(g);
      const homeTown = townOf(g, homeAt);
      const far = foreignPlace(g);
      const farTown = String(townOf(g, far));
      // 那个聚落摆在明处的公共地标，按世界数据推：它管着的地点里不要许可就能进、又是取用点或有设施类型的（常住者共知的那些；到了才认得）。
      const landmarks = placesOf(g.engine, g.state, farTown).filter((p) => needsGrant(g.engine, g.state, p) !== true
        && (drawnAt(g.engine, g.state, p).length > 0 || dimOrNull(g.engine, g.state, g.engine.bake.placeTree.kind, p, 'intendedType') !== null)).sort();
      const unseen = landmarks.filter((p) => !g.menu().visible.includes(p));
      assert.ok(landmarks.length > 0 && unseen.length > 0, `前提：邻近聚落有公共地标（${landmarks.length} 处），其中有出发前不认得的（${unseen.length} 处）`);
      const lying = laid(g).filter((a) => a.zone === homeAt);
      assert.ok(lying.length > 0 && g.menu().self.stored.every((/** @type {any} */ s) => s.seenAgo === undefined), '前提：住处放着货，人在跟前是现看');
      const t0 = now(g);
      const r = ok(play(g, act, { targets: { place: far } }));
      assert.ok(r.advancedMinutes >= 1 && now(g) === t0 + r.advancedMinutes, '走路花了时间');
      const v = g.menu();
      assert.deepEqual([spot(g), v.here.place], [far, far], '人到了邻近聚落那一处');
      assert.notEqual(farTown, homeTown, '那一处不归老家的聚落');
      assert.deepEqual(landmarks.filter((p) => !v.visible.includes(p)), [], '到了就认得：那个聚落的公共地标都在认得的地点里');
      assert.ok(unseen.some((p) => card(g, act).slots.place.includes(p)), '新认得的公共地标里有走得过去的');
      assert.ok(v.self.stored.length > 0 && v.self.stored.every((/** @type {any} */ s) => s.place === homeAt && s.seenAgo === now(g) - t0), '家里的货只凭记得：离上次看见恰是走路的这些分钟');
      assert.deepEqual(v.scene.goods.filter((/** @type {any} */ x) => x.mine), [], '眼前没有自己放着的货');
      const away = lying.filter((a) => inHandOf(g, a.resource) === 0).map((a) => a.resource);
      assert.ok(away.length > 0, '前提：家里放着身上没有的货');
      for (const resource of away) assert.equal(card(g, PICK)?.slots.goods.includes(resource) ?? false, false, `隔着村子：家里的 ${resource} 不进拿起候选`);
      assert.ok(card(g, act).slots.place.some((/** @type {string} */ p) => townOf(g, p) === homeTown), '回老家聚落的地点在步行候选里');
      // 眼前的取用点是当地的：站到那个聚落的一处取用点地标上（人已在的这一处就是的话不用再走），眼前列出的取用点不为空、脚下这一处在其中、没有一处是老家聚落的。
      const point = drawnAt(g.engine, g.state, far).length > 0 ? far : landmarks.find((p) => drawnAt(g.engine, g.state, p).length > 0 && card(g, act).slots.place.includes(p));
      assert.ok(point !== undefined, '前提：那个聚落有一处走得到的取用点地标');
      if (point !== far) walkTo(g, point);
      const sources = g.menu().scene.sources;
      assert.ok(sources.length > 0, '到了取用点：眼前列出的取用点不为空');
      assert.ok(sources.some((/** @type {any} */ x) => x.place === point), '脚下这一处取用点在眼前列出的取用点里');
      assert.deepEqual(sources.filter((/** @type {any} */ x) => townOf(g, x.place) === homeTown), [], '眼前的取用点没有一处是老家聚落的');
    }),
    'mid-change': cell('走到半路人昏过去的三种落位：聚落里的近路按已走比例落在线上（走过的路算数，剩下的工夫比全程短）；直线走出本聚落地界的远路退回地界之内、走出去的那截不记（登记的阶段性简化 DEBT-151-1）；聚落之间的路网段退回身后的节点（登记的阶段性简化 C）；三种都不留活动记录、货不少、没到不算到', async (act) => {
      const base = await home();
      const probe = fork(base);
      const town = String(townOf(probe, spot(probe)));
      const minutesTo = (/** @type {string} */ place) => { try { return walkMinutes(probe.engine, probe.state, probe.who, place); } catch { return 0; } };
      // 本聚落里步行候选中要走 4 分钟以上的各处，由近到远（只用来挑情景：最近的一处是近路，最远的一处是直线走出地界的远路）。
      const inTown = card(probe, act).slots.place.filter((/** @type {string} */ p) => townOf(probe, p) === town).map((/** @type {string} */ place) => ({ place, planned: minutesTo(place) }))
        .filter((/** @type {any} */ x) => x.planned >= 4).sort((/** @type {any} */ x, /** @type {any} */ y) => x.planned - y.planned || (x.place < y.place ? -1 : 1));
      assert.ok(inTown.length >= 2 && inTown[inTown.length - 1].planned > inTown[0].planned, '前提：本聚落里有远近两处，都要走 4 分钟以上');
      const gap = (/** @type {any} */ a, /** @type {any} */ b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

      // 一、聚落里的近路（按已走比例的那一格在地界内）：落在线上那一格（向线头取整、遇建筑或水往回退，永不前移）——走过的路算数：剩下的工夫不少于全程减已走，又比全程短。
      const near = fallMidway(fork(base), inTown[0].place);
      assert.equal(sameCell(near.fell, near.from), false, '近路：倒下处不在起点那一格');
      assert.equal(townOf(probe, near.fellAt), town, '近路：倒下处在本聚落地界之内');
      assert.ok(gap(near.fell, near.end) < gap(near.from, near.end), `近路：倒下处离终点（距离平方 ${gap(near.fell, near.end)}）比出发处（${gap(near.from, near.end)}）近`);
      assert.equal(ownerAlong(probe, near.from, near.end, near.half, near.planned), town, '近路的前提：直线上按已走比例的那一格在本聚落地界之内');
      assert.ok(near.rest >= near.planned - near.half && near.rest < near.planned, `近路：走过的路算数、落点不前移——剩下的工夫（${near.rest} 分钟）不少于全程（${near.planned}）减已走（${near.half}），又比全程短`);

      // 二、直线走出本聚落地界的远路——登记在案的阶段性简化 DEBT-151-1（李白 12-15 裁定；travel/trip.mjs 文件头与 spotOnLine）：
      // 按比例的那一格出了地界落不了位，沿线退回本聚落地界之内；走出地界的那截路程不记，醒来接着走的工夫多于「全程减已走」、至多重走全程。
      // 退场条件：二期引擎连续坐标与地理路网统一。到那时这一段断言应改成与近路同一条（恰是全程减已走）。
      const wide = fallMidway(fork(base), inTown[inTown.length - 1].place);
      assert.equal(sameCell(wide.fell, wide.from), false, '远路：倒下处不在起点那一格');
      assert.notEqual(ownerAlong(probe, wide.from, wide.end, wide.half, wide.planned), town, '远路的前提：直线上按已走比例的那一格已经出了本聚落地界');
      assert.equal(townOf(probe, wide.fellAt), town, '远路（DEBT-151-1）：倒下处退回在本聚落地界之内');
      assert.ok(gap(wide.fell, wide.end) < gap(wide.from, wide.end), `远路：倒下处离终点（距离平方 ${gap(wide.fell, wide.end)}）仍比出发处（${gap(wide.from, wide.end)}）近`);
      assert.ok(wide.rest > wide.planned - wide.half + 1 && wide.rest <= wide.planned, `远路（DEBT-151-1）：走出地界的那截不记——剩下的工夫（${wide.rest} 分钟）多于全程（${wide.planned}）减已走（${wide.half}），至多重走全程`);

      // 三、聚落之间的路网段——登记在案的阶段性简化 C（李白 12-12 裁定乙；travel/trip.mjs 文件头、travel/routes.mjs）：
      // 路网边内部不落位，退到身后已经走过的节点（聚落管着的地点；两个驻地直接相连时就是出发聚落的驻地）；路段上已走的工夫不记，醒来接着走的工夫多于「全程减已走」、至多重走全程。
      // 退场条件：野外连续地形格网与分层跨区寻路落地。到那时这一段断言应改成按已走比例落在路段上。
      const far = foreignPlace(probe);
      const [seat, farSeat] = [town, String(townOf(probe, far))].map((org) => String(dim(probe.engine, probe.state, 'org', org, 'seat').value));
      const behind = (roadBetween(probe.engine, probe.state, seat, farSeat, now(probe))?.path ?? []).slice(0, -1);
      assert.ok(behind.length > 0 && behind[0] === seat, '前提：两个驻地之间有路，路从出发聚落的驻地起');
      const road = fallMidway(fork(base), far);
      assert.ok(behind.includes(road.fellAt) && townOf(probe, road.fellAt) !== undefined, `路网段（简化 C）：倒下处（${road.fellAt}）是这条路上身后的节点（${behind.join('、')}）之一，聚落管着的地点，不是终点那一头`);
      assert.ok(road.rest > road.planned - road.half + 1 && road.rest <= road.planned, `路网段（简化 C）：路段内部不落位——剩下的工夫（${road.rest} 分钟）多于全程（${road.planned}）减已走（${road.half}），至多重走全程`);
    }),
    'empty-or-full': cell('背得太重走不动：步行不在可执行清单里，「此刻做不了」只有一项写明超重；直接交步行原语被拒、零变化；把重货放下又能走', async (act) => {
      const g = fork(await home());
      const dest = facilityOf(g);
      // 随身的散货里按一件的质量从重到轻试，头一种经开局来源给得了一百万件的（压得人一步都走不动）。
      const massOf = (/** @type {string} */ resource) => Number(dim(g.engine, g.state, 'item', String(physicalItemOf(g.engine, resource)), 'massKg').value);
      const heavy = carried(g).filter((a) => isLoose(g.engine, a.account) && !isMedium(g.engine, a.resource) && physicalItemOf(g.engine, a.resource) !== null).sort((a, b) => massOf(b.resource) - massOf(a.resource))
        .find((a) => grant(g, g.who, a.resource, 1000000) !== null);
      assert.ok(heavy !== undefined, '前提：随身有一种散货经开局来源给得了一大批');
      assert.equal(card(g, act), undefined, '超重：步行不在可执行清单里');
      assert.deepEqual(blocked(g, act).map((/** @type {any} */ u) => [u.code, u.facts.reason]), [['E-ACT-PRECONDITION', 'why_overloaded']], '全部目的地同一个原因，只写一项：超重');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'walk', actor: g.who, place: dest }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_overloaded' }, '超重时直接交步行原语');
      for (const a of carried(g).filter((x) => x.resource === heavy.resource)) ok(stow(g, a.account, a.balance, 'put'), '把重货放下');
      assert.ok(card(g, act)?.slots.place.includes(dest), '放下重货：又能走了');
    }),
    twice: cell('走过去再走回来：两段各花各的分钟，时钟恰是两段之和，人回到原处，身上的货不变，不留活动记录', async (act) => {
      const g = fork(await home());
      const from = spot(g);
      const dest = facilityOf(g);
      const held = norm(carried(g));
      const t0 = now(g);
      const there = ok(play(g, act, { targets: { place: dest } }));
      assert.equal(spot(g), dest, '头一段走到了');
      const back = ok(g.submitProposal({ effects: [{ op: 'walk', actor: g.who, place: from }] }));
      assert.ok(there.advancedMinutes >= 1 && back.advancedMinutes >= 1, '两段都花了时间');
      assert.deepEqual([spot(g), now(g), isBusy(g.engine, g.state, g.who)], [from, t0 + there.advancedMinutes + back.advancedMinutes, false], '回到原处，时钟恰是两段之和');
      assert.equal(norm(carried(g)), held, '身上的货不变');
    }),
    'save-load': cell('走路前后各存读一次：读档后走与不存读直接走，落点、分钟数、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busy());
      const dest = facilityOf(g);
      saveLoadCell(g, (w) => play(w, act, { targets: { place: dest } }), (w, r) => {
        assert.ok(r.ok === true && r.advancedMinutes >= 1, '走了一段路');
        assert.equal(spot(w), dest, '人落在目的地');
      }, '走路');
    }),
  },

  [TAKE]: {
    depletion: cell('井里只剩最后几件：照菜单的默认量去取，恰取到这几件、井里归零；再取被拒（枯了）、零变化，取水不再可点并写明原因', async (act) => {
      const g = fork(await atWell());
      const d = liquidAt(g, g.well);
      const LAST = 5;
      assert.ok(drawnRoom(g.engine, g.state, g.who, d) > LAST, '前提：随身容器装得下不止这几件');
      drainTo(g, g.well, d.stock, LAST);
      const spec = takeSpec(g, d);
      const r = ok(play(g, act, spec));
      assert.ok(r.advancedMinutes >= 1, '取水花了时间');
      assert.deepEqual([inHandOf(g, d.product), sourceOf(g, g.well, d.stock).available], [LAST, 0n], '恰取到最后这几件，井里归零');
      assert.equal(card(g, act)?.slots.stock.includes(d.stock) ?? false, false, '井空了：取水不再可点');
      assert.ok(blocked(g, act).some((/** @type {any} */ u) => u.facts.reason === 'why_source_dry' && u.slots.point === g.well), '「此刻做不了」写明这口井枯了');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'take', actor: g.who, place: g.well, stock: d.stock, method: spec.targets.method, effortMinutes: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_source_dry' }, '井空了再取');
      whole(g, '取完之后');
    }),
    'cross-village': cell('人在外村：老家那口井不是取用点，隔空去取被拒（不在一处），井里一件不少、身上一件不多', async (act) => {
      const well = await atWell();
      const d = liquidAt(fork(well), well.well);
      const s = sourceOf(fork(well), well.well, d.stock);
      const method = drawHere(well.engine, well.state, well.who, well.well, d)?.effect.method;
      const g = fork(await abroad());
      const left = () => stockTakeAvailable(g.engine, g.state, { unit: s.unit, stockResource: s.stockResource, product: s.product });
      const before = left();
      assert.equal(card(g, act)?.slots.point.includes(well.well) ?? false, false, '老家的井不进外村的取用点候选');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'take', actor: g.who, place: well.well, stock: d.stock, method, effortMinutes: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '隔着村子取老家的井');
      assert.deepEqual([left(), inHandOf(g, d.product), spot(g)], [before, 0, g.far], '井里一件不少，身上一件不多，人还在外村');
    }),
    'mid-change': cell('取到一半井被别人喝得只剩几件：到期只取到剩下的，井里恰归零，身上恰多这几件，不留活动记录', async (act) => {
      const g = fork(await atWell());
      const d = liquidAt(g, g.well);
      const started = ok(startActivity(g.engine, g.state, drawing(g, d, 50), g.who));
      assert.ok(started.minutes >= 1, '取水要花时间');
      const LEFT = 3;
      drainTo(g, g.well, d.stock, LEFT);
      ok(g.advance(started.minutes));
      assert.deepEqual([inHandOf(g, d.product), sourceOf(g, g.well, d.stock).available, isBusy(g.engine, g.state, g.who)], [LEFT, 0n, false], '到期只取到剩下的这几件');
      conserved(g, '取完之后');
    }),
    'empty-or-full': cell('空手（没有容器）：取水不在可执行清单里，「此刻做不了」写明没有容器并指明是哪口井；直接交取用原语被拒、零变化；拿起一件容器立刻又能取', async (act) => {
      const g = fork(await atWell());
      const d = liquidAt(g, g.well);
      const method = takeSpec(g, d).targets.method;
      const vessels = carried(g).filter((a) => vesselOf(g.engine, g.state, a.account) !== null);
      assert.ok(vessels.length > 0, '前提：开局随身有容器');
      for (const a of vessels) ok(stow(g, a.account, a.balance, 'put'), '把容器放下');
      assert.equal(drawnRoom(g.engine, g.state, g.who, d), 0, '前提：身上再没有装得下它的地方');
      assert.equal(card(g, act)?.slots.stock.includes(d.stock) ?? false, false, '空手：取水不进可执行清单');
      const told = blocked(g, act).find((/** @type {any} */ u) => u.slots.stock === d.stock);
      assert.deepEqual([told?.facts.reason, told?.slots.point], ['why_no_container', g.well], '「此刻做不了」写明没有容器，指明是哪口井');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'take', actor: g.who, place: g.well, stock: d.stock, method, effortMinutes: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_no_container' }, '空手直接交取用原语');
      const down = laid(g).find((a) => vesselOf(g.engine, g.state, a.account) !== null);
      ok(stow(g, down.account, 1, 'pick'), '拿起一件容器');
      assert.ok(card(g, act)?.slots.stock.includes(d.stock), '拿起容器后取水立刻能点');
    }),
    twice: cell('连取两次（各 5 件）：身上恰多 10 件、并成一堆，井里恰少 10 件，两次各花 1 分钟，不留活动记录', async (act) => {
      const g = fork(await atWell());
      const d = liquidAt(g, g.well);
      const before = sourceOf(g, g.well, d.stock).available;
      const t0 = now(g);
      const [a, b] = [ok(g.submitProposal(drawing(g, d, 5))), ok(g.submitProposal(drawing(g, d, 5)))];
      assert.deepEqual([a.advancedMinutes, b.advancedMinutes, now(g)], [1, 1, t0 + 2], '两次各投入 1 分钟');
      assert.deepEqual([inHandOf(g, d.product), sourceOf(g, g.well, d.stock).available, isBusy(g.engine, g.state, g.who)], [10, before - 10n, false], '身上恰多 10 件，井里恰少 10 件');
      assert.equal(carried(g).filter((x) => x.resource === d.product).length, 1, '两次取来的并成一堆');
      whole(g, '连取两次之后');
    }),
    'save-load': cell('取水前后各存读一次：读档后取与不存读直接取，件数、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busyWell());
      const d = liquidAt(g, g.well);
      const proposal = drawing(g, d, 5);
      saveLoadCell(g, (w) => w.submitProposal(proposal), (w, r) => {
        assert.deepEqual([r.ok, r.facts?.qty, inHandOf(w, d.product)], [true, 5, 5], '取到 5 件');
      }, '取水');
    }),
  },

  [CRAFT]: {
    depletion: cell('料恰够做一批：做完那样料恰归零，出货件数与配方行对得上（成品加洒落）；再做一批被拒（缺料，带所缺的件数）、零变化', async (act) => {
      const g = fork(await home());
      const s = craftScene(g, 1);
      assert.equal(inHandOf(g, s.resource), s.per, '前提：身上恰有一批的料');
      const had = s.outs.map((o) => total(g, o.resource));
      const r = ok(crafting(g, s.recipe, 1));
      assert.ok(r.advancedMinutes >= 1, '做工花了时间');
      assert.deepEqual([r.facts?.batches, r.facts?.asked, inHandOf(g, s.resource)], [1, 1, 0], '做了一批，料恰用完');
      // 出货只有两种可能：这一批做成，成品加洒落恰是配方行写的件数；或做坏了不出。回包报的做坏批数须与账上实得的对得上。
      s.outs.forEach((o, i) => {
        const gained = total(g, o.resource) - had[i];
        assert.ok([0, o.qty].includes(gained), `出货 ${o.resource}：恰是配方行写的 ${o.qty} 件（成品加洒落），或做坏了不出；实得 ${gained}`);
        assert.equal(Number(r.facts.failed), gained === 0 ? 1 : 0, `回包报的做坏批数与 ${o.resource} 账上实得的对得上`);
      });
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'craft', actor: g.who, recipe: s.recipe, batches: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_missing_input', facts: { want: s.per } }, '料用完了再做一批');
      conserved(g, '做完之后');
      whole(g, '做完之后');
    }),
    'cross-village': cell('人在外村：老家那处作坊的活做不了——直接交做工原语被拒（工具或料不在这儿）、零变化，家里的料一件不动', async (act) => {
      const s = craftScene(fork(await home()), 1);
      const g = fork(await abroad());
      const kept = total(g, s.resource);
      const r = refusedClean(g, () => g.submitProposal({ effects: [{ op: 'craft', actor: g.who, recipe: s.recipe, batches: 1 }] }), { code: 'E-ACT-PRECONDITION' }, '隔着村子做老家作坊的活');
      assert.ok(['why_missing_tool', 'why_missing_input'].includes(String(r.facts?.reason)), `拒因是工具或料不在这儿：${String(r.facts?.reason)}`);
      assert.deepEqual([total(g, s.resource), spot(g)], [kept, g.far], '家里的料一件不动，人还在外村');
      assert.equal(card(g, act)?.slots.recipe.includes(s.recipe) ?? false, false, '那张配方不在外村的做工候选里');
    }),
    'mid-change': cell('开工做两批、半路少了一批的料：到期只做成一批，剩下的料恰用完、不欠账，不留活动记录', async (act) => {
      const g = fork(await home());
      const s = craftScene(g, 2);
      const lot = carried(g).find((a) => a.resource === s.resource);
      assert.equal(lot?.balance, 2 * s.per, '前提：身上恰有两批的料');
      const had = s.outs.map((o) => total(g, o.resource));
      const plan = g.engine.resolveIntent(g.state, { act, actor: g.who, targets: { recipe: s.recipe }, numbers: { batches: 2 } });
      assert.equal(plan.ok, true, '前提：两批开得了工');
      const started = ok(startActivity(g.engine, g.state, plan.proposal, g.who));
      assert.ok(started.minutes >= 1, '做工要花时间');
      gone(g, lot.account, s.per);
      ok(g.advance(started.minutes));
      assert.deepEqual([inHandOf(g, s.resource), isBusy(g.engine, g.state, g.who)], [0, false], '到期按实有的料做：剩下的一批料恰用完');
      s.outs.forEach((o, i) => assert.ok([had[i], had[i] + o.qty].includes(total(g, o.resource)), `出货 ${o.resource} 至多一批的件数（做成 ${o.qty} 件或做坏不出）`));
      conserved(g, '做完之后');
    }),
    'empty-or-full': cell('空手到作坊（没带料）：那张配方不在可执行清单里，「此刻做不了」写明缺哪样料、缺几件（配方行的每批用量）；直接交原语被拒、零变化', async (act) => {
      const s = craftScene(fork(await home()), 1);
      const g = fork(await home());
      moveTo(g, g.who, s.station);
      assert.equal(card(g, act)?.slots.recipe.includes(s.recipe) ?? false, false, '没带料：那张配方不在可执行清单里');
      const told = blocked(g, act).find((/** @type {any} */ u) => u.slots.recipe === s.recipe);
      assert.deepEqual([told?.code, told?.facts.reason, told?.facts.item, Number(told?.facts.want)], ['E-ACT-PRECONDITION', 'why_missing_input', physicalItemOf(g.engine, s.resource), s.per], '「此刻做不了」写明缺哪样料、缺几件');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'craft', actor: g.who, recipe: s.recipe, batches: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_missing_input', facts: { want: s.per } }, '没带料直接交做工原语');
    }),
    twice: cell('带两批的料、连做两次各一批：每次恰用一批的料，两次的出货合计与配方行对得上，各花各的时间，成品仍是一堆', async (act) => {
      const g = fork(await home());
      const s = craftScene(g, 2);
      const had = s.outs.map((o) => total(g, o.resource));
      const t0 = now(g);
      const one = ok(crafting(g, s.recipe, 1));
      assert.equal(inHandOf(g, s.resource), s.per, '头一批用掉一批的料');
      const two = ok(crafting(g, s.recipe, 1));
      assert.deepEqual([inHandOf(g, s.resource), now(g), isBusy(g.engine, g.state, g.who)], [0, t0 + one.advancedMinutes + two.advancedMinutes, false], '第二批又用掉一批的料，时钟恰是两次之和');
      // 两次各一批：出货合计只能是配方行每批件数的 0、1、2 倍（成品加洒落，做坏的批不出）；回包报的做坏批数须与账上实得的对得上。
      s.outs.forEach((o, i) => {
        const gained = total(g, o.resource) - had[i];
        assert.ok([0, o.qty, 2 * o.qty].includes(gained), `出货 ${o.resource}：两次合计是每批 ${o.qty} 件的整数倍，实得 ${gained}`);
        assert.equal(Number(one.facts.failed) + Number(two.facts.failed), 2 - gained / o.qty, `回包报的做坏批数与 ${o.resource} 账上实得的对得上`);
      });
      whole(g, '连做两次之后');
    }),
    'save-load': cell('做工前后各存读一次：读档后做与不存读直接做，用料、出货、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busy());
      const s = craftScene(g, 1);
      saveLoadCell(g, (w) => crafting(w, s.recipe, 1), (w, r) => {
        assert.deepEqual([r.ok, r.facts?.batches, inHandOf(w, s.resource)], [true, 1, 0], '做了一批，料恰用完');
      }, '做工');
    }),
  },

  [PUT]: {
    depletion: cell('随身的钱放到只剩最后 1 枚：要放 2 枚被拒（带实有 1、所需 2），放 1 枚成、身上恰归零；放下的并成一堆，件数一枚不少', async (act) => {
      const g = fork(await home());
      const lot = purse(g);
      const n = lot.balance;
      const here = spot(g);
      const first = ok(play(g, act, { targets: { goods: lot.resource }, numbers: { qty: n - 1 } }));
      assert.equal(first.advancedMinutes, stowMinutes(g), '放下一次花规则表里写的分钟');
      assert.equal(inHandOf(g, lot.resource), 1, '身上只剩最后 1 枚');
      refusedClean(g, () => play(g, act, { targets: { goods: lot.resource }, numbers: { qty: 2 } }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_enough', facts: { have: 1, want: 2 } }, '只剩 1 枚却要放 2 枚');
      ok(play(g, act, { targets: { goods: lot.resource }, numbers: { qty: 1 } }));
      assert.equal(inHandOf(g, lot.resource), 0, '身上恰归零');
      assert.deepEqual(laidOf(g, lot.resource).map((a) => [a.balance, a.zone]), [[n, here]], '放下的并成一堆，一枚不少，就在脚下这一处');
      assert.equal(card(g, act)?.slots.goods.includes(lot.resource) ?? false, false, '身上没有了：不再是放下候选');
      whole(g, '放完之后');
    }),
    'cross-village': cell('在外村放下 2 枚钱：货落在外村脚下那一处、眼前看得见是自己的；老家放着的货一件不动', async (act) => {
      const g = fork(await abroad());
      const lot = purse(g);
      const atHome = norm(laid(g).filter((a) => a.zone === g.homeAt));
      ok(play(g, act, { targets: { goods: lot.resource }, numbers: { qty: 2 } }));
      assert.deepEqual(laidOf(g, lot.resource).map((a) => [a.balance, a.zone]), [[2, g.far]], '放下的落在外村脚下这一处');
      assert.deepEqual(g.menu().scene.goods.filter((/** @type {any} */ x) => x.mine), [{ resource: lot.resource, mine: true, qty: '2' }], '眼前看得见自己放下的这 2 枚');
      assert.equal(norm(laid(g).filter((a) => a.zone === g.homeAt)), atHome, '老家放着的货一件不动');
      assert.equal(inHandOf(g, lot.resource), lot.balance - 2, '身上恰少 2 枚');
    }),
    'mid-change': cell('开始放 3 枚、半路身上只剩 1 枚：到期只放下剩的这 1 枚，身上归零、不欠账，不留活动记录', async (act) => {
      const g = fork(await home());
      const lot = purse(g);
      const started = ok(startActivity(g.engine, g.state, stowing(g, lot.account, 3, 'put'), g.who));
      assert.equal(started.minutes, stowMinutes(g), '放下要花规则表里写的分钟');
      gone(g, lot.account, lot.balance - 1);
      ok(g.advance(started.minutes));
      assert.deepEqual([inHandOf(g, lot.resource), laidOf(g, lot.resource).map((a) => a.balance), isBusy(g.engine, g.state, g.who)], [0, [1], false], '到期只放下剩的 1 枚');
      conserved(g, '放完之后');
    }),
    'empty-or-full': cell('已经放下的货不能再「放下」：被拒（已放下）、零变化；菜单的放下候选只列随身的', async (act) => {
      const g = fork(await home());
      const lot = purse(g);
      ok(stow(g, lot.account, lot.balance, 'put'), '前提：把钱整批放下');
      const down = laidOf(g, lot.resource)[0];
      assert.equal(card(g, act)?.slots.goods.includes(lot.resource) ?? false, false, '放下了的不进放下候选');
      refusedClean(g, () => g.submitProposal(stowing(g, down.account, 1, 'put')), { code: 'E-ACT-PRECONDITION', reason: 'why_already_put_down' }, '已经放下的再放');
      assert.deepEqual([down.balance, inHandOf(g, lot.resource)], [lot.balance, 0], '一枚不多一枚不少');
    }),
    twice: cell('分两次各放 1 枚：脚下恰是一堆 2 枚（不裂成两行），身上恰少 2 枚，两次各花规则表里写的分钟', async (act) => {
      const g = fork(await home());
      const lot = purse(g);
      const t0 = now(g);
      const put = () => ok(play(g, act, { targets: { goods: lot.resource }, numbers: { qty: 1 } }));
      const [a, b] = [put(), put()];
      assert.deepEqual([a.advancedMinutes, b.advancedMinutes, now(g)], [stowMinutes(g), stowMinutes(g), t0 + 2 * stowMinutes(g)]);
      assert.deepEqual(laidOf(g, lot.resource).map((x) => x.balance), [2], '脚下恰是一堆 2 枚');
      assert.equal(g.menu().scene.goods.filter((/** @type {any} */ x) => x.resource === lot.resource && x.mine).length, 1, '眼前只列一行');
      assert.equal(inHandOf(g, lot.resource), lot.balance - 2, '身上恰少 2 枚');
      whole(g, '分两次放下之后');
    }),
    'save-load': cell('放下前后各存读一次：读档后放与不存读直接放，件数、落点、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busy());
      const lot = purse(g);
      const here = spot(g);
      saveLoadCell(g, (w) => play(w, act, { targets: { goods: lot.resource }, numbers: { qty: 2 } }), (w, r) => {
        assert.equal(r.ok, true);
        assert.deepEqual([laidOf(w, lot.resource).map((a) => [a.balance, a.zone]), inHandOf(w, lot.resource)], [[[2, here]], lot.balance - 2], '放下 2 枚，就在脚下');
      }, '放下');
    }),
  },

  [PICK]: {
    depletion: cell('脚下那堆钱拿到只剩最后 1 枚：要拿 2 枚被拒（带实有 1、所需 2），拿 1 枚成、脚下恰归零；拿起的并进随身那一批', async (act) => {
      const g = fork(await home());
      const lot = purse(g);
      const n = lot.balance;
      ok(stow(g, lot.account, n, 'put'), '前提：把钱整批放下');
      const first = ok(play(g, act, { targets: { goods: lot.resource }, numbers: { qty: n - 1 } }));
      assert.equal(first.advancedMinutes, stowMinutes(g), '拿起一次花规则表里写的分钟');
      assert.deepEqual(laidOf(g, lot.resource).map((a) => a.balance), [1], '脚下只剩最后 1 枚');
      refusedClean(g, () => play(g, act, { targets: { goods: lot.resource }, numbers: { qty: 2 } }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_enough', facts: { have: 1, want: 2 } }, '只剩 1 枚却要拿 2 枚');
      ok(play(g, act, { targets: { goods: lot.resource }, numbers: { qty: 1 } }));
      assert.deepEqual([laidOf(g, lot.resource), carried(g).filter((a) => a.resource === lot.resource).map((a) => a.balance)], [[], [n]], '脚下恰归零，拿起的并成随身的一批');
      assert.equal(card(g, act)?.slots.goods.includes(lot.resource) ?? false, false, '脚下没有了：不再是拿起候选');
      whole(g, '拿完之后');
    }),
    'cross-village': cell('人在外村：老家放着的货不进拿起候选，隔空去拿被拒（不在一处）、零变化', async (act) => {
      const g = fork(await abroad());
      const stored = laid(g).find((a) => a.zone === g.homeAt && isLoose(g.engine, a.account) && inHandOf(g, a.resource) === 0);
      assert.ok(stored !== undefined, '前提：家里放着一批身上没有的散货');
      assert.equal(card(g, act)?.slots.goods.includes(stored.resource) ?? false, false, '家里的货不进外村的拿起候选');
      refusedClean(g, () => g.submitProposal(stowing(g, stored.account, 1, 'pick')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '隔着村子拿家里的货');
      assert.deepEqual([laidOf(g, stored.resource).map((a) => [a.balance, a.zone]), spot(g)], [[[stored.balance, g.homeAt]], g.far], '家里那一堆原样在老家，人还在外村');
    }),
    'mid-change': cell('开始拿 3 枚、半路脚下那堆只剩 1 枚：到期只拿到这 1 枚，脚下归零、不欠账，不留活动记录', async (act) => {
      const g = fork(await home());
      const lot = purse(g);
      ok(stow(g, lot.account, lot.balance, 'put'), '前提：把钱整批放下');
      const down = laidOf(g, lot.resource)[0];
      const started = ok(startActivity(g.engine, g.state, stowing(g, down.account, 3, 'pick'), g.who));
      gone(g, down.account, down.balance - 1);
      ok(g.advance(started.minutes));
      assert.deepEqual([inHandOf(g, lot.resource), laidOf(g, lot.resource), isBusy(g.engine, g.state, g.who)], [1, [], false], '到期只拿到剩的 1 枚');
      conserved(g, '拿完之后');
    }),
    'empty-or-full': cell('随身的货不能「拿起」、别人家里放着的货拿不走：各带原因被拒、零变化，别人的货不进拿起候选', async (act) => {
      const g = fork(await home());
      const lot = purse(g);
      refusedClean(g, () => g.submitProposal(stowing(g, lot.account, 1, 'pick')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_put_down' }, '随身的货再拿起');
      const theirs = Object.keys(Object(g.state.accounts)).filter((h) => h !== g.who).flatMap((h) => laid(g, h).map((a) => ({ ...a, holder: h })))
        .find((a) => a.zone !== null && a.zone !== spot(g) && isLoose(g.engine, a.account));
      assert.ok(theirs !== undefined, '前提：别处放着别人的一批散货');
      const mine = total(g, theirs.resource);
      moveTo(g, g.who, theirs.zone);
      assert.ok(g.menu().scene.goods.some((/** @type {any} */ x) => x.resource === theirs.resource && !x.mine), '眼前看得见别人放着的这批货');
      assert.equal(card(g, act)?.slots.goods.includes(theirs.resource) ?? false, false, '别人的货不进拿起候选');
      refusedClean(g, () => g.submitProposal(stowing(g, theirs.account, 1, 'pick')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_yours' }, '拿别人家里放着的货');
      assert.deepEqual([laidOf(g, theirs.resource, theirs.holder).find((a) => a.account === theirs.account)?.balance, total(g, theirs.resource)], [theirs.balance, mine], '别人的货一件不少，自己名下一件不多');
    }),
    twice: cell('放下 2 枚再分两次各拿 1 枚：脚下恰归零，随身仍是一批、件数还原，两次各花规则表里写的分钟', async (act) => {
      const g = fork(await home());
      const lot = purse(g);
      ok(stow(g, lot.account, 2, 'put'), '前提：放下 2 枚');
      const t0 = now(g);
      const pick = () => ok(play(g, act, { targets: { goods: lot.resource }, numbers: { qty: 1 } }));
      const [a, b] = [pick(), pick()];
      assert.deepEqual([a.advancedMinutes, b.advancedMinutes, now(g)], [stowMinutes(g), stowMinutes(g), t0 + 2 * stowMinutes(g)]);
      assert.deepEqual([laidOf(g, lot.resource), carried(g).filter((x) => x.resource === lot.resource).map((x) => x.balance)], [[], [lot.balance]], '脚下恰归零，随身仍是一批、件数还原');
      whole(g, '分两次拿起之后');
    }),
    'save-load': cell('拿起前后各存读一次：读档后拿与不存读直接拿，件数、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busy());
      const lot = purse(g);
      ok(stow(g, lot.account, 2, 'put'), '前提：放下 2 枚');
      saveLoadCell(g, (w) => play(w, act, { targets: { goods: lot.resource }, numbers: { qty: 2 } }), (w, r) => {
        assert.equal(r.ok, true);
        assert.deepEqual([laidOf(w, lot.resource), inHandOf(w, lot.resource)], [[], lot.balance], '2 枚拿回身上');
      }, '拿起');
    }),
  },

  [WEAR]: {
    depletion: cell('只此一件能穿的：穿上后它成了穿着的，穿上候选里不再有它；再穿被拒（没有可穿的）、零变化', async (act) => {
      const g = fork(await home());
      const p = piece(g, DOFF);
      ok(stow(g, p.account, 1, 'doff'), '前提：先脱下');
      assert.deepEqual(edges(g, p.account), [[g.who, stowRule(g).carryKind]], '前提：那一件是随身带着的');
      const r = ok(play(g, act, { targets: { goods: p.resource } }));
      assert.equal(r.advancedMinutes, stowMinutes(g), '穿上花规则表里写的分钟');
      assert.deepEqual(edges(g, p.account), [[g.who, wornKind(g)]], '穿上了：持有边换成穿戴');
      assert.equal(card(g, act)?.slots.goods.includes(p.resource) ?? false, false, '穿着的不再是穿上候选');
      assert.ok(card(g, DOFF)?.slots.goods.includes(p.resource), '成了脱下候选');
      refusedClean(g, () => g.submitProposal(stowing(g, p.account, 1, 'wear')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_wearable' }, '已经穿着再穿');
      assert.equal(total(g, p.resource), 1, '还是那一件');
      whole(g, '穿上之后');
    }),
    'cross-village': cell('衣服脱下放在老家、人真走到外村：隔着村子穿不上——不在穿上候选里，直接交原语被拒、零变化，衣服还放在老家', async (act) => {
      const g = fork(await home());
      const homeAt = spot(g);
      const p = piece(g, DOFF);
      ok(stow(g, p.account, 1, 'doff'), '前提：先脱下');
      ok(stow(g, p.account, 1, 'put'), '前提：放在老家');
      walkTo(g, foreignPlace(g));
      assert.equal(card(g, act)?.slots.goods.includes(p.resource) ?? false, false, '放在老家的衣服不进外村的穿上候选');
      refusedClean(g, () => g.submitProposal(stowing(g, p.account, 1, 'wear')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_wearable' }, '隔着村子穿老家的衣服');
      assert.deepEqual(laidOf(g, p.resource).map((a) => [a.balance, a.zone]), [[1, homeAt]], '衣服还放在老家');
    }),
    'mid-change': cell('选好了要穿的那一件、提交前它被放下了：照原先选的提交被拒（那一件已不在候选里）、零变化', async (act) => {
      const g = fork(await home());
      const p = piece(g, DOFF);
      ok(stow(g, p.account, 1, 'doff'), '前提：先脱下');
      assert.ok(card(g, act)?.slots.goods.includes(p.resource), '前提：菜单列出这一件可穿');
      ok(stow(g, p.account, 1, 'put'), '提交前：这一件被放下了');
      refusedClean(g, () => play(g, act, { targets: { goods: p.resource } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '照原先选的那一件提交');
      refusedClean(g, () => g.submitProposal(stowing(g, p.account, 1, 'wear')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_wearable' }, '直接交穿上原语');
      assert.deepEqual(edges(g, p.account), [], '放下的那一件不挂任何持有边');
    }),
    'empty-or-full': cell('身上没有可穿的（唯一那件正穿着）：穿上候选里没有它；拿钱去「穿」、把穿着的再「穿」都被拒、零变化', async (act) => {
      const g = fork(await home());
      const p = piece(g, DOFF);
      assert.equal(card(g, act)?.slots.goods.includes(p.resource) ?? false, false, '正穿着的不在穿上候选里');
      refusedClean(g, () => g.submitProposal(stowing(g, p.account, 1, 'wear')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_wearable' }, '把穿着的再穿');
      refusedClean(g, () => g.submitProposal(stowing(g, purse(g).account, 1, 'wear')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_wearable' }, '拿钱去穿');
      assert.deepEqual(edges(g, p.account), [[g.who, wornKind(g)]], '穿着的照旧穿着');
    }),
    twice: cell('穿上一次成、紧接着再穿被拒：只穿上一次，持有边恰一条，时钟只走一次存放的分钟', async (act) => {
      const g = fork(await home());
      const p = piece(g, DOFF);
      ok(stow(g, p.account, 1, 'doff'), '前提：先脱下');
      const t0 = now(g);
      ok(play(g, act, { targets: { goods: p.resource } }));
      refusedClean(g, () => play(g, act, { targets: { goods: p.resource } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '紧接着再穿同一件');
      assert.deepEqual([edges(g, p.account), now(g), isBusy(g.engine, g.state, g.who)], [[[g.who, wornKind(g)]], t0 + stowMinutes(g), false], '只穿上一次');
    }),
    'save-load': cell('穿上前后各存读一次：读档后穿与不存读直接穿，持有边、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busy());
      const p = piece(g, DOFF);
      ok(stow(g, p.account, 1, 'doff'), '前提：先脱下');
      saveLoadCell(g, (w) => play(w, act, { targets: { goods: p.resource } }), (w, r) => {
        assert.equal(r.ok, true);
        assert.deepEqual(edges(w, p.account), [[w.who, wornKind(w)]], '穿上了');
      }, '穿上');
    }),
  },

  [DOFF]: {
    depletion: cell('只此一件穿着的：脱下后它成了随身带着的，脱下候选里不再有它；再脱被拒（没穿着）、零变化', async (act) => {
      const g = fork(await home());
      const p = piece(g, act);
      assert.deepEqual(edges(g, p.account), [[g.who, wornKind(g)]], '前提：那一件正穿着');
      const r = ok(play(g, act, { targets: { goods: p.resource } }));
      assert.equal(r.advancedMinutes, stowMinutes(g), '脱下花规则表里写的分钟');
      assert.deepEqual(edges(g, p.account), [[g.who, stowRule(g).carryKind]], '脱下了：持有边换成随身携带');
      assert.equal(card(g, act)?.slots.goods.includes(p.resource) ?? false, false, '脱下的不再是脱下候选');
      assert.ok(card(g, WEAR)?.slots.goods.includes(p.resource), '成了穿上候选');
      refusedClean(g, () => g.submitProposal(stowing(g, p.account, 1, 'doff')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_worn' }, '已经脱下再脱');
      assert.equal(total(g, p.resource), 1, '还是那一件');
      whole(g, '脱下之后');
    }),
    'cross-village': cell('在外村脱下并放下：衣服落在外村脚下那一处，不挂任何持有边；老家放着的货一件不动', async (act) => {
      const g = fork(await abroad());
      const p = piece(g, act);
      const atHome = norm(laid(g).filter((a) => a.zone === g.homeAt));
      ok(play(g, act, { targets: { goods: p.resource } }));
      ok(play(g, PUT, { targets: { goods: p.resource }, numbers: { qty: 1 } }));
      assert.deepEqual([laidOf(g, p.resource).map((a) => [a.balance, a.zone]), edges(g, p.account)], [[[1, g.far]], []], '衣服落在外村脚下这一处');
      assert.equal(norm(laid(g).filter((a) => a.zone === g.homeAt)), atHome, '老家放着的货一件不动');
    }),
    'mid-change': cell('选好了要脱的那一件、提交前它已经被脱下了：照原先选的提交被拒（那一件已不在候选里）、零变化', async (act) => {
      const g = fork(await home());
      const p = piece(g, act);
      ok(stow(g, p.account, 1, 'doff'), '提交前：这一件已经脱下了');
      refusedClean(g, () => play(g, act, { targets: { goods: p.resource } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '照原先选的那一件提交');
      refusedClean(g, () => g.submitProposal(stowing(g, p.account, 1, 'doff')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_worn' }, '直接交脱下原语');
      assert.deepEqual(edges(g, p.account), [[g.who, stowRule(g).carryKind]], '那一件照旧随身带着');
    }),
    'empty-or-full': cell('没穿着的东西脱不了：拿钱去「脱」被拒（没穿着）、零变化；钱不在脱下候选里', async (act) => {
      const g = fork(await home());
      const lot = purse(g);
      assert.equal(card(g, act)?.slots.goods.includes(lot.resource) ?? false, false, '钱不在脱下候选里');
      refusedClean(g, () => g.submitProposal(stowing(g, lot.account, 1, 'doff')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_worn' }, '拿钱去脱');
      assert.equal(inHandOf(g, lot.resource), lot.balance, '钱一枚不少');
    }),
    twice: cell('脱下一次成、紧接着再脱被拒：只脱下一次，持有边恰一条，时钟只走一次存放的分钟', async (act) => {
      const g = fork(await home());
      const p = piece(g, act);
      const t0 = now(g);
      ok(play(g, act, { targets: { goods: p.resource } }));
      refusedClean(g, () => play(g, act, { targets: { goods: p.resource } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '紧接着再脱同一件');
      assert.deepEqual([edges(g, p.account), now(g), isBusy(g.engine, g.state, g.who)], [[[g.who, stowRule(g).carryKind]], t0 + stowMinutes(g), false], '只脱下一次');
    }),
    'save-load': cell('脱下前后各存读一次：读档后脱与不存读直接脱，持有边、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busy());
      const p = piece(g, act);
      saveLoadCell(g, (w) => play(w, act, { targets: { goods: p.resource } }), (w, r) => {
        assert.equal(r.ok, true);
        assert.deepEqual(edges(w, p.account), [[w.who, stowRule(w).carryKind]], '脱下了');
      }, '脱下');
    }),
  },

  [TAKEOUT]: {
    depletion: cell('包里的东西一件件取出：取完最后一件后菜单不再列取出，每件都换成随身携带；再取被拒（不在容器里）、零变化', async (act) => {
      const g = fork(await packed());
      const inside = card(g, act).slots.goods.length;
      const carry = stowRule(g).carryKind;
      const before = carried(g).filter((a) => edges(g, a.account).some(([, kind]) => kind !== carry && kind !== wornKind(g)));
      assert.equal(before.length, inside, '前提：菜单列出的就是装在包里的那几件');
      const t0 = now(g);
      for (let i = 0; i < inside; i += 1) ok(play(g, act, { slots: { goods: 0 } }), `取出第 ${i + 1} 件`);
      assert.equal(now(g), t0 + inside * stowMinutes(g), '每取一件花规则表里写的分钟');
      assert.equal(card(g, act), undefined, '取完最后一件：菜单不再列取出');
      for (const a of before) assert.deepEqual(edges(g, a.account), [[g.who, carry]], `${a.resource} 换成随身携带`);
      refusedClean(g, () => g.submitProposal(stowing(g, before[0].account, 1, 'takeout')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_in_container' }, '已经取出的再取');
      whole(g, '取完之后');
    }),
    'cross-village': cell('人真走到外村再取出、放下：东西落在外村脚下那一处；老家放着的货一件不动', async (act) => {
      const g = fork(await packed());
      const homeAt = spot(g);
      const far = foreignPlace(g);
      const p = piece(g, act);
      const atHome = norm(laid(g).filter((a) => a.zone === homeAt));
      walkTo(g, far);
      ok(play(g, act, { targets: { goods: p.resource } }));
      assert.deepEqual(edges(g, p.account), [[g.who, stowRule(g).carryKind]], '在外村取出：换成随身携带');
      ok(play(g, PUT, { targets: { goods: p.resource }, numbers: { qty: 1 } }));
      assert.deepEqual(laidOf(g, p.resource).map((a) => [a.balance, a.zone]), [[1, far]], '放下的落在外村脚下这一处');
      assert.equal(norm(laid(g).filter((a) => a.zone === homeAt)), atHome, '老家放着的货一件不动');
    }),
    'mid-change': cell('选好了要取的那一件、提交前它已经被取出了：照原先选的提交被拒（那一件已不在候选里）、零变化', async (act) => {
      const g = fork(await packed());
      const p = piece(g, act);
      ok(stow(g, p.account, 1, 'takeout'), '提交前：这一件已经取出了');
      refusedClean(g, () => play(g, act, { targets: { goods: p.resource } }), { code: 'E-ACT-SLOT', reason: 'why_target_gone' }, '照原先选的那一件提交');
      refusedClean(g, () => g.submitProposal(stowing(g, p.account, 1, 'takeout')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_in_container' }, '直接交取出原语');
      assert.deepEqual(edges(g, p.account), [[g.who, stowRule(g).carryKind]], '那一件照旧随身带着');
    }),
    'empty-or-full': cell('不在容器里的东西取不出：拿钱去「取出」被拒（不在容器里）、零变化；里面还装着东西的包放不下', async (act) => {
      const g = fork(await packed());
      const p = piece(g, act);
      const lot = purse(g);
      refusedClean(g, () => g.submitProposal(stowing(g, lot.account, 1, 'takeout')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_in_container' }, '拿钱去取出');
      const [[bag]] = edges(g, p.account);
      const bagLot = carried(g).find((a) => a.key === `${instancePrefix(g)}${bag}`);
      assert.ok(bagLot !== undefined, '前提：装着它的包是化身随身的一件');
      const r = refusedClean(g, () => g.submitProposal(stowing(g, bagLot.account, 1, 'put')), { code: 'E-ACT-PRECONDITION' }, '把还装着东西的包放下');
      assert.ok(['why_container_not_empty', 'why_not_simply_carried'].includes(String(r.facts?.reason)), `拒因说明包放不下：${String(r.facts?.reason)}`);
    }),
    twice: cell('同一件取出一次成、紧接着再取被拒：只取出一次，持有边恰一条，时钟只走一次存放的分钟', async (act) => {
      const g = fork(await packed());
      const p = piece(g, act);
      const t0 = now(g);
      ok(play(g, act, { targets: { goods: p.resource } }));
      refusedClean(g, () => g.submitProposal(stowing(g, p.account, 1, 'takeout')), { code: 'E-ACT-PRECONDITION', reason: 'why_not_in_container' }, '紧接着再取同一件');
      assert.deepEqual([edges(g, p.account), now(g), isBusy(g.engine, g.state, g.who)], [[[g.who, stowRule(g).carryKind]], t0 + stowMinutes(g), false], '只取出一次');
    }),
    'save-load': cell('取出前后各存读一次：读档后取与不存读直接取，持有边、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await packedBusy());
      const p = piece(g, act);
      saveLoadCell(g, (w) => play(w, act, { targets: { goods: p.resource } }), (w, r) => {
        assert.equal(r.ok, true);
        assert.deepEqual(edges(w, p.account), [[w.who, stowRule(w).carryKind]], '取出了');
      }, '取出');
    }),
  },
};

if (registering()) registerCells(test, CELLS);
