// 收口六常识矩阵（一）：建档、等待、静待重塑、睡觉、吃喝随身的货、就地吃喝——每个动作 × 六类常识（见底、跨村、中途变化、空手满包、连做两次、存读档）各一格。
// 真实开局、真实入口，不 mock、不改世界数据。底档只建一次（tests/support/consol6-matrix.mjs），每格从它拷一份世界走自己的情景；
// 地点、人、货、数量一律从菜单、此处投影与世界数据里现找，本文件不写任何地名、人名、物名。
// 期望值由世界数据与规则推出（来历行写的钱物、规则表里的分钟数、造前提时放进去的件数），不读被测动作的回包反推；每格都核具体后果（件数、位置、时刻、拒因与事实），不只核成不成。
// 存读档的格只用进输入日志的入口造前提（见支撑文件）；玩家自己的耗时动作在一次请求里走到到期或被打断（kernel/transaction.mjs#processActed），
// 请求边界上不会停在半截，所以「进行中」取世界里别人的活动正在途的时刻存档；静待重塑一次只推进到日界（resumable），另测停在日界时存读档、再续等到苏醒（李白 12-14 裁定）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { isBusy, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { awake, terminated } from '../../server-plugin/rules/body/action-capacity.mjs';
import { metabolismOf } from '../../server-plugin/rules/body/metabolism.mjs';
import { reshapingOf } from '../../server-plugin/rules/body/reshape.mjs';
import { isLoose, isMedium, postStockTake, stockTakeRule } from '../../server-plugin/rules/economy/ledger.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { drawHere, drawnAt, sourceHere } from '../../server-plugin/rules/place/resource-field.mjs';
import { resourceOfItem } from '../../server-plugin/rules/social/outfit.mjs';
import { controlledEntities } from '../../server-plugin/rules/social/control.mjs';
import { removeStatus, severityOf, statusView } from '../../server-plugin/rules/status/status.mjs';
import { minutesPerDay } from '../../server-plugin/rules/time_env/calendar.mjs';
import {
  actOfOp, addPartner, blocked, card, carried, cell, chooseOrigin, conserved, direction, facilityOf, foreignPlace, fork, gone, inHandOf, isEntry, laid, lastEvent, lyingAt, moveTo, now, ok, once, openBare,
  play, rebase, refusedClean, registerCells, roundTrip, sameWorlds, saveLoadCell, seated, spot, stow, total, townOf, tx, untilBusy, walkTo, whole,
} from '../support/consol6-matrix.mjs';

export const DOMAIN = 'time-consume';

// ---- 底档（各只建一次，此后只读、逐格拷贝）----
/** 还没有化身的开局。 */
const bare = once(() => openBare('c6t-'));
/** 建好化身、人在落脚处的开局（第 0 天第 0 分钟）。 */
const home = once(async () => rebase(chooseOrigin(fork(await bare()))));
/** 推进到世界里有人的活动正进行到一半（人醒着过了一阵，欠着一点觉）。 */
const busy = once(async () => { const g = fork(await home()); untilBusy(g); return rebase(g); });
/** 人真走到本聚落的取用设施（井）跟前。 @param {() => Promise<any>} from */
const atFacility = (from) => once(async () => { const g = fork(await from()); const well = facilityOf(g); walkTo(g, well); return rebase(g, { well }); });
const atWell = atFacility(home);
const busyWell = atFacility(busy);
/** 人真走到邻近聚落的一处（far），homeAt 是出身的落脚处。 */
const abroad = once(async () => { const g = fork(await home()); const homeAt = spot(g); const far = foreignPlace(g); walkTo(g, far); return rebase(g, { far, homeAt }); });
/** 静待重塑各格的底档：人在外村身毁，世界推进到离日界还差 LEAD 分钟（一次静待只到日界，各格不必各跑一整天）。 */
const LEAD = 30;
const late = once(async () => {
  const g = fork(await abroad());
  ok(g.submitProposal({ effects: [{ op: 'destroy', entity: g.who }] }), '前提：身毁');
  const day = minutesPerDay(g.engine);
  const rest = day - (now(g) % day);
  assert.ok(rest > LEAD, '前提：身毁时离日界还远');
  ok(g.advance(rest - LEAD));
  return rebase(g);
});

// ---- 各格共用的读法 ----
/** 重塑进度（没在重塑为 null）。 */
const reshape = (/** @type {any} */ g) => reshapingOf(g.engine, g.state, g.who);
/** 睡着时还的那条亏空（睡眠债）的需要行与此刻记着的严重度（0–1）。 */
const sleepRow = (/** @type {any} */ g) => g.engine.needs.rows.find((/** @type {any} */ x) => x.asleep8 > 0n);
const debt = (/** @type {any} */ g) => Number(severityOf(g.engine, g.state, g.who, sleepRow(g).status)) / 1e8;
const sleepStatus = (/** @type {any} */ g) => String(Object(ruleValue(g.engine.docData, 'health', 'sleep')).status);
const asleep = (/** @type {any} */ g) => statusView(g.engine, g.state, g.who).some((/** @type {any} */ s) => s.instance === sleepStatus(g));
/** 摄入事件的动词（rules.health.ingest.eventVerb）与消耗去处。 */
const ingestRule = (/** @type {any} */ g) => Object(ruleValue(g.engine.docData, 'health', 'ingest'));
/** 一口水的件数：同 consol6-commonsense-matrix 的 SIP（液体速率 0.3 千克每分钟、水 1 件 1 克 ⇒ 600 件要喝 2 分钟）。 */
const SIP = 600;
/** 这处取用设施取得出的、要容器装的那种东西（水）。 */
const liquidAt = (/** @type {any} */ g, /** @type {string} */ place) => {
  const d = drawnAt(g.engine, g.state, place).find((x) => x.matter.needsContainer);
  assert.ok(d !== undefined, '前提：这处设施取得出要容器装的东西');
  return d;
};
/** 人站在取用点上看到的这种存量（哪个单元、哪对资源、现有几件）。 */
const sourceOf = (/** @type {any} */ g, /** @type {string} */ place, /** @type {string} */ stock) => sourceHere(g.engine, g.state, g.who, place, stock);
/** 别人把这口井喝到只剩 leave 件（账本唯一取用入口，取出即消耗；不进输入日志）。 */
function drainTo(/** @type {any} */ g, /** @type {string} */ place, /** @type {string} */ stock, /** @type {number} */ leave) {
  const s = sourceOf(g, place, stock);
  const other = Object.keys(g.state.minds).sort()[0];
  assert.ok(s.available > BigInt(leave) && other !== undefined, '前提：井里的存量比要留下的多，世界里另有居民');
  ok(tx(g, (t) => postStockTake(g.engine, g.state, { unit: s.unit, stockResource: s.stockResource, product: s.product, qty: s.available - BigInt(leave), holder: other, reason: stockTakeRule(g.engine).reason, useUp: ingestRule(g).sink }, t)), '前提：别人把井喝到只剩几件');
  assert.equal(sourceOf(g, place, stock).available, BigInt(leave), '前提：井里恰剩这么多');
}
/** 住处放着的一批吃得了的散货（菜单吃喝候选里的、就放在脚下的）。 */
function homeFood(/** @type {any} */ g, /** @type {string} */ act) {
  const listed = card(g, act)?.slots.goods ?? [];
  const lot = laid(g).find((a) => a.zone === spot(g) && listed.includes(a.resource) && isLoose(g.engine, a.account) && a.balance >= 8 && inHandOf(g, a.resource) === 0);
  assert.ok(lot !== undefined, '前提：住处放着一批吃得了的散货（八件以上，身上没有同种的）');
  return lot;
}
/** 随身的一种吃得了的散货（不是钱；两件以上）。 */
function pocketFood(/** @type {any} */ g, /** @type {string} */ act) {
  const listed = card(g, act)?.slots.goods ?? [];
  const lot = carried(g).find((a) => listed.includes(a.resource) && isLoose(g.engine, a.account) && !isMedium(g.engine, a.resource) && a.balance >= 2 && total(g, a.resource) === a.balance);
  assert.ok(lot !== undefined, '前提：随身有一种吃得了的散货（两件以上，只此一批）');
  return lot;
}

/** 建档动作的菜单项与经级联放行的（出生地, 落脚处）各组候选编号。 */
function chargenOf(/** @type {any} */ g) {
  const [a] = g.menu(null).affordances;
  assert.ok(a !== undefined && a.cascade?.lodge?.by === 'place', '前提：开局菜单给出建档，落脚处随出生地联动');
  const pairs = a.slots.place.flatMap((/** @type {string} */ _, /** @type {number} */ p) => a.cascade.lodge.allow[p].map((/** @type {number} */ l) => ({ place: p, lodge: l })));
  return { a, pairs };
}
/** 来历模板行写的来历条目（起始钱、钱种、起始物）与化身的基础器具。 */
function originKit(/** @type {any} */ g, /** @type {string} */ template) {
  const families = g.engine.vocab.families;
  const entry = families.origin.entries[String(dim(g.engine, g.state, 'person', template, 'origin').value)];
  const base = families.starter_kit.entries[String(Object(ruleValue(g.engine.docData, 'social', 'outfit')).baseKit)];
  return { entry, items: [...entry.startingItems, ...base.items] };
}

export const CELLS = {
  act_choose_origin: {
    depletion: cell('来历带的钱与随身物恰是那一行来历数据写的数，一枚不多一件不少；候选编号越出最后一个即拒、不建档', async (act) => {
      const g = fork(await bare());
      const { a } = chargenOf(g);
      refusedClean(g, () => play(g, act, { slots: { species: 0, origin: 0, place: 0, lodge: a.slots.lodge.length } }), { code: 'E-ACT-SLOT' }, '落脚处编号越出最后一个候选');
      refusedClean(g, () => play(g, act, { slots: { species: 0, origin: a.slots.origin.length, place: 0, lodge: 0 } }), { code: 'E-ACT-SLOT' }, '来历编号越出最后一个候选');
      assert.deepEqual(controlledEntities(g.engine, g.state), [], '被拒不建档');
      const w = chooseOrigin(g);
      const { entry, items } = originKit(w, a.slots.origin[0]);
      assert.equal(total(w, entry.startingCoin), entry.startingMoney, '起始钱恰是来历条目写的数');
      // 起始物：来历条目与基础器具两张表按物品合计；每样恰这么多件。
      /** @type {Map<string, number>} */
      const want = new Map();
      for (const it of items) want.set(it.item, (want.get(it.item) ?? 0) + it.n);
      assert.ok(want.size > 0, '前提：来历带起始物');
      for (const [item, n] of want) assert.equal(total(w, resourceOfItem(w.engine, item)), n, `起始物 ${item} 恰 ${n} 件`);
      conserved(w, '建档之后');
    }),
    'cross-village': cell('在两处不同的落脚处各建一局：化身、住处的货都落在自己选的那一处，眼前此处就是它，落脚处归所选出生地的聚落，互不串', async (act) => {
      const base = await bare();
      const { a, pairs } = chargenOf(fork(base));
      /** @type {Array<{g: any, lodge: string, place: string}>} */
      const made = [];
      for (const pick of [...pairs, ...[...pairs].reverse()]) {
        if (made.length === 2) break;
        if (made.some((m) => m.lodge === a.slots.lodge[pick.lodge])) continue;
        const g = fork(base);
        if (!play(g, act, { slots: { species: 0, origin: 0, ...pick } }).ok) continue;
        made.push({ g: seated(g), lodge: a.slots.lodge[pick.lodge], place: a.slots.place[pick.place] });
      }
      assert.equal(made.length, 2, '前提：有两处不同的落脚处建得了档');
      for (const m of made) {
        assert.equal(spot(m.g), m.lodge, '化身落在所选的落脚处');
        assert.equal(m.g.menu().here.place, m.lodge, '眼前的此处就是所选的落脚处');
        assert.equal(townOf(m.g, m.lodge), townOf(m.g, m.place), '落脚处归所选出生地的聚落');
        const put = laid(m.g);
        assert.ok(put.length > 0 && put.every((x) => x.zone === m.lodge), `住处的货都放在所选的落脚处 ${m.lodge}`);
        const seen = m.g.menu().scene.goods.filter((/** @type {any} */ r) => r.mine).map((/** @type {any} */ r) => r.resource);
        assert.deepEqual(seen, [...new Set(put.map((x) => x.resource))].sort(), '眼前自己的货恰是放在这一处的那几种');
      }
      assert.notEqual(spot(made[0].g), made[1].lodge, '甲局的人不在乙局选的落脚处');
    }),
    'mid-change': cell('已有化身后再提交建档：被拒，席位、余额、位置零变化；菜单不再列建档', async (act) => {
      const g = fork(await home());
      assert.equal(card(g, act), undefined, '已有化身：菜单不列建档');
      refusedClean(g, () => play(g, act, { slots: { species: 0, origin: 0, place: 0, lodge: 0 } }), { code: 'E-ACT-PRECONDITION' }, '已有化身再建档');
      assert.deepEqual(controlledEntities(g.engine, g.state), [g.who], '席位上仍只有原来的化身');
    }),
    'empty-or-full': cell('槽没选全、落脚处不在所选出生地之下：一律拒，不建档、世界零变化', async (act) => {
      const g = fork(await bare());
      const { a, pairs } = chargenOf(g);
      refusedClean(g, () => play(g, act, { slots: { species: 0, origin: 0, place: 0 } }), { code: 'E-ACT-SLOT' }, '没选落脚处');
      refusedClean(g, () => play(g, act, {}), { code: 'E-ACT-SLOT' }, '一个槽都没选');
      const mismatch = a.slots.place.flatMap((/** @type {string} */ _, /** @type {number} */ p) => a.slots.lodge.map((/** @type {string} */ __, /** @type {number} */ l) => ({ place: p, lodge: l }))).find((/** @type {any} */ x) => !pairs.some((y) => y.place === x.place && y.lodge === x.lodge));
      if (mismatch !== undefined) refusedClean(g, () => play(g, act, { slots: { species: 0, origin: 0, ...mismatch } }), { code: 'E-ACT-SLOT' }, '落脚处不在所选出生地的聚落里');
      assert.deepEqual(controlledEntities(g.engine, g.state), [], '被拒不建档');
      assert.equal(Object.keys(Object(g.state.minds)).length, 0, '被拒不落地任何居民');
    }),
    twice: cell('建档只有一次：第二次被拒，席位仍只一个，起始钱不翻倍', async (act) => {
      const bareWorld = fork(await bare());
      const { a } = chargenOf(bareWorld);
      const g = chooseOrigin(bareWorld);
      const { entry } = originKit(g, a.slots.origin[0]);
      refusedClean(g, () => play(g, act, { slots: { species: 0, origin: 0, place: 0, lodge: 0 } }), { code: 'E-ACT-PRECONDITION' }, '第二次建档');
      assert.deepEqual(controlledEntities(g.engine, g.state), [g.who], '席位仍只一个');
      assert.equal(total(g, entry.startingCoin), entry.startingMoney, '起始钱没有再发一遍');
    }),
    'save-load': cell('建档之前存读档，两边各建档：化身、整份状态与存档摘要逐字节相同；建档之后再存读、接着推进，仍相同', async (act) => {
      const g0 = fork(await bare());
      const { a, pairs } = chargenOf(g0);
      const back0 = roundTrip(g0, '建档之前存读档');
      const pick = pairs.find((p) => { const probe = fork(g0); return play(probe, act, { slots: { species: 0, origin: 0, ...p } }).ok; });
      assert.ok(pick !== undefined, '前提：有一组出生地与落脚处建得了档');
      const [r1, r2] = [play(g0, act, { slots: { species: 0, origin: 0, ...pick } }), play(back0, act, { slots: { species: 0, origin: 0, ...pick } })];
      assert.deepEqual([r1.ok, r2.ok], [true, true], '两边都建得了档');
      const [g, back] = [seated(g0), seated(back0)];
      assert.equal(back.who, g.who, '两边建出的是同一个化身');
      assert.equal(spot(back), a.slots.lodge[pick.lodge], '读档后建的档同样落在所选的落脚处');
      sameWorlds(g, back, '建档之后');
      const again = roundTrip(g, '建档之后存读档');
      for (const w of [g, back, again]) ok(w.advance(7));
      sameWorlds(g, again, '建档之后存读档再推进');
      sameWorlds(g, back, '建档之前存读档、建完再推进');
    }),
  },

  act_wait: {
    depletion: cell('等待的分钟数：恰取下限走成、时钟恰走这么多；比下限少 1、比上限多 1 即拒，时钟不动', async (act) => {
      const g = fork(await home());
      const range = card(g, act).numbers.minutes;
      assert.equal(range.max, Number(Object(ruleValue(g.engine.docData, 'act', 'advanceMaxMinutes')).acls_rest), '上限就是规则表里休息类一次推进的上限');
      refusedClean(g, () => play(g, act, { numbers: { minutes: range.min - 1 } }), { code: 'E-ACT-SLOT' }, '比下限少 1 分钟');
      refusedClean(g, () => play(g, act, { numbers: { minutes: range.max + 1 } }), { code: 'E-ACT-SLOT' }, '比上限多 1 分钟');
      const t0 = now(g);
      const r = ok(play(g, act, { numbers: { minutes: range.min } }));
      assert.deepEqual([r.advancedMinutes, now(g)], [range.min, t0 + range.min], '恰取下限：时钟恰走这么多');
      assert.equal(isBusy(g.engine, g.state, g.who), false, '等完不留活动记录');
    }),
    'cross-village': cell('在外村等待：人还在外村，家里的货只凭记得——记得的件数不变，「多久以前看见的」恰多出等的这几分钟', async (act) => {
      const g = fork(await abroad());
      const WAIT = 5;
      const before = g.menu().self.stored;
      assert.ok(before.length > 0 && before.every((/** @type {any} */ s) => s.place === g.homeAt && typeof s.seenAgo === 'number'), '前提：家里的货此刻只凭记得（带多久以前看见的）');
      const r = ok(play(g, act, { numbers: { minutes: WAIT } }));
      assert.equal(r.advancedMinutes, WAIT);
      assert.deepEqual([spot(g), g.menu().here.place], [g.far, g.far], '等完人还在外村');
      assert.deepEqual(g.menu().self.stored, before.map((/** @type {any} */ s) => ({ ...s, seenAgo: s.seenAgo + WAIT })), '家里的货：件数照记得的，离上次看见恰多了这几分钟');
    }),
    'mid-change': cell('等到一半有人当面还了价：听完那一句的那一分钟就停，回包说明原因与原本要等的分钟；接着再等不被同一句话再打断', async (act) => {
      const g = fork(await home());
      const partner = addPartner(g);
      const turn = Number(ruleValue(g.engine.docData, 'economyLedger', 'bargainTurnMinutes'));
      const postAct = String(actOfOp(g.engine, 'offer.post'));
      const goods = carried(g).find((a) => !isMedium(g.engine, a.resource) && isLoose(g.engine, a.account) && (card(g, postAct)?.slots.goods ?? []).includes(a.resource));
      const coin = carried(g, partner).find((a) => isMedium(g.engine, a.resource));
      assert.ok(goods !== undefined && coin !== undefined && turn >= 1, '前提：化身随身有挂得出的货，对方随身有钱');
      ok(g.submitProposal({ effects: [{ op: 'offer.post', from: goods.account, qty: 1, wantResource: coin.resource, wantQty: 2, minutes: 60 }] }));
      const listing = g.state.tradeOffers.offers.find((/** @type {any} */ o) => o.maker === g.who);
      ok(g.submitProposal({ effects: [{ op: 'offer.counter', offer: listing.id, from: coin.account, qty: 1, wantQty: 1 }] }));
      const PLANNED = 30;
      const t0 = now(g);
      const r = ok(play(g, act, { numbers: { minutes: PLANNED } }));
      assert.deepEqual([r.advancedMinutes, r.stoppedByWatch, r.facts?.cause, r.facts?.planned], [turn, true, actOfOp(g.engine, 'offer.counter'), PLANNED], '听完那一句（一句话的时长）就停，带原因与原本要等的分钟');
      assert.equal(now(g), t0 + turn, '时钟停在听到的那一分钟');
      const next = ok(play(g, act, { numbers: { minutes: 1 } }));
      assert.deepEqual([next.advancedMinutes, next.stoppedByWatch], [1, undefined], '同一句话只打断一回');
    }),
    'empty-or-full': cell('手上正有一件事没做完（腾不出手）：等待被拒正忙，时钟与那件事的到期时刻都不动；菜单没有可点的', async (act) => {
      const g = fork(await home());
      const t0 = now(g);
      const BUSY = 5;
      ok(startActivity(g.engine, g.state, { actor: g.who, effects: [{ op: 'time', minutes: BUSY }] }, g.who));
      assert.deepEqual([...g.menu().affordances], [], '在忙：菜单没有可点的动作');
      assert.ok(blocked(g, act).some((/** @type {any} */ u) => u.code === 'E-ACT-BUSY'), '等待在「此刻做不了」里写明正忙');
      refusedClean(g, () => play(g, act, { numbers: { minutes: 1 } }), { code: 'E-ACT-BUSY' }, '在忙时点等待');
      assert.deepEqual([now(g), g.state.activities[g.who].due], [t0, t0 + BUSY], '时钟没动，手上那件事照旧到原定的时刻');
    }),
    twice: cell('连等两次：各走各的分钟，时钟恰是两次之和，不留活动记录', async (act) => {
      const g = fork(await home());
      const t0 = now(g);
      const [a, b] = [ok(play(g, act, { numbers: { minutes: 3 } })), ok(play(g, act, { numbers: { minutes: 4 } }))];
      assert.deepEqual([a.advancedMinutes, b.advancedMinutes, now(g)], [3, 4, t0 + 7]);
      assert.deepEqual([a.stoppedByWatch, b.stoppedByWatch], [undefined, undefined], '两次都自然等满');
      assert.equal(isBusy(g.engine, g.state, g.who), false);
    }),
    'save-load': cell('等待前后各存读一次：读档后等与不存读直接等，回包、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busy());
      const t0 = now(g);
      saveLoadCell(g, (w) => play(w, act, { numbers: { minutes: 5 } }), (w, r) => {
        assert.deepEqual([r.ok, r.advancedMinutes, now(w)], [true, 5, t0 + 5], '等了 5 分钟，时钟恰走 5 分钟');
      }, '等待');
    }),
  },

  act_await_reshape: {
    depletion: cell('离日界只剩最后 1 分钟时静待：恰走这 1 分钟、停在日界，人还在重塑，已聚拢的不减；仍可续等', async (act) => {
      const g = fork(await late());
      const day = minutesPerDay(g.engine);
      assert.equal(day - (now(g) % day), LEAD, '前提：离日界还差这么多分钟');
      ok(g.advance(LEAD - 1));
      const before = reshape(g);
      const r = ok(play(g, act));
      assert.deepEqual([r.advancedMinutes, now(g) % day], [1, 0], '恰走最后 1 分钟，停在日界');
      const after = reshape(g);
      assert.ok(after !== null, '人还在重塑');
      after.parts.forEach((/** @type {any} */ p, /** @type {number} */ i) => assert.ok(Number(p.have) >= Number(before.parts[i].have), `已聚拢的 ${p.resource} 不减`));
      assert.equal(card(g, act)?.resumable, true, '还没醒：静待仍在菜单里，可续等');
    }),
    'cross-village': cell('在外村身毁：重塑就在身毁的那一处（不是老家），静待到日界后仍在原处；家里放着的货一件不动', async (act) => {
      const g = fork(await late());
      const at = reshape(g);
      assert.equal(at.place, g.far, '重塑的地点就是身毁的外村那一处');
      assert.notEqual(townOf(g, g.far), townOf(g, g.homeAt), '前提：那一处不归老家的聚落');
      const kept = lyingAt(g, g.homeAt);
      assert.ok(kept.length > 0, '前提：老家的落脚处还放着货');
      const r = ok(play(g, act));
      assert.equal(r.advancedMinutes, LEAD, '一次静待恰到日界');
      const after = reshape(g);
      assert.ok(after !== null && after.parts.every((/** @type {any} */ p) => p.place === g.far), '聚拢的批次仍落在身毁的那一处');
      assert.deepEqual(lyingAt(g, g.homeAt), kept, '隔着村子，家里放着的货一件不动');
    }),
    'mid-change': cell('静待到一半聚拢的批次被人拿走：就在那一分钟交还控制权，进度当场倒退为零，拿走的件数恰在那人手上', async (act) => {
      const g = fork(await late());
      const at = reshape(g);
      const part = at.parts.find((/** @type {any} */ p) => Number(p.have) > 0);
      assert.ok(part !== undefined, '前提：已经聚拢了一些');
      const TAKES = 11;
      const thief = stealing(g, at.place, part.resource, Number(part.have), TAKES);
      const t0 = now(g);
      const r = ok(play(g, act));
      assert.deepEqual([r.advancedMinutes, r.stoppedByWatch, now(g)], [TAKES, true, t0 + TAKES], '批次被拿走的那一分钟就停');
      const after = reshape(g);
      assert.ok(after !== null, '人还在重塑');
      assert.equal(after.parts.find((/** @type {any} */ p) => p.resource === part.resource).have, '0', '那一类聚拢的进度当场归零');
      assert.equal(total(g, part.resource, thief), Number(part.have), '拿走的件数恰在那人名下');
      conserved(g, '被拿走之后');
    }),
    'empty-or-full': cell('人好好活着（没有可等的重塑）：菜单不列静待；点了、直接交原语都被拒，世界零变化', async (act) => {
      const g = fork(await home());
      assert.equal(reshape(g), null, '前提：没在重塑');
      assert.equal(card(g, act), undefined, '活着：菜单不列静待');
      refusedClean(g, () => play(g, act), { code: 'E-ACT-PRECONDITION' }, '活着时点静待');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'await', subject: g.who }] }), { code: 'E-ACT-PRECONDITION' }, '活着时直接交静待原语');
    }),
    twice: cell('连着静待两次：头一次被人拿走批次而早停，第二次接着走到日界——各花各的分钟，合计恰到日界；下一拍照天然底线又聚起来', async (act) => {
      const g = fork(await late());
      const at = reshape(g);
      const part = at.parts.find((/** @type {any} */ p) => Number(p.have) > 0);
      assert.ok(part !== undefined, '前提：已经聚拢了一些');
      const TAKES = 7;
      stealing(g, at.place, part.resource, Number(part.have), TAKES);
      const day = minutesPerDay(g.engine);
      const first = ok(play(g, act));
      const second = ok(play(g, act));
      assert.deepEqual([first.advancedMinutes, first.stoppedByWatch, second.advancedMinutes, now(g) % day], [TAKES, true, LEAD - TAKES, 0], '头一次停在被拿走的那一分钟，第二次接着走完到日界');
      const after = reshape(g);
      assert.ok(after !== null && Number(after.parts.find((/** @type {any} */ p) => p.resource === part.resource).have) > 0, '日界那一拍照天然底线又聚起一些（规则表的天然速率大于零）');
    }),
    'save-load': cell('静待之前存读档，两边各等到日界逐字节相同；人身毁在水源边、带着口粮时，停在日界存读档，两边各续等一段仍相同，读回的那一局续等到苏醒、原地醒来', async (act) => {
      // (a) 之前：外村身毁、离日界 LEAD 分钟的世界。
      const g = fork(await late());
      const back0 = roundTrip(g, '静待之前存读档');
      const [r1, r2] = [ok(play(g, act)), ok(play(back0, act))];
      assert.deepEqual([r1.advancedMinutes, r2.advancedMinutes], [LEAD, LEAD], '两边都恰等到日界');
      sameWorlds(g, back0, '静待到日界之后');
      // (b)(c) 重塑中途停在日界：人带着住处的口粮死在井边（现场有水有粮，聚得快），全走进输入日志的入口。
      const rich = fork(await home());
      const well = facilityOf(rich);
      for (const a of laid(rich).filter((x) => isLoose(rich.engine, x.account))) ok(stow(rich, a.account, a.balance, 'pick'), '前提：拿起住处的口粮');
      moveTo(rich, rich.who, well);
      ok(rich.submitProposal({ effects: [{ op: 'destroy', entity: rich.who }] }), '前提：身毁');
      const day = minutesPerDay(rich.engine);
      const first = ok(play(rich, act));
      assert.deepEqual([first.advancedMinutes, now(rich) % day], [day, 0], '第 0 分钟身毁：头一次静待恰走一整天，停在日界');
      assert.ok(reshape(rich) !== null, '前提：停在日界时人还在重塑（中途）');
      const back = roundTrip(rich, '重塑中途停在日界时存读档');
      const [c1, c2] = [ok(play(rich, act)), ok(play(back, act))];
      assert.deepEqual([c2.advancedMinutes, c2.stoppedByWatch], [c1.advancedMinutes, c1.stoppedByWatch], '两边续等的这一段走了同样多分钟');
      sameWorlds(rich, back, '日界存读档后两边各续等一段');
      // 读回的那一局续等到苏醒。
      let segments = 0;
      while (reshape(back) !== null) {
        assert.ok(segments < 60, '静待应在有限段内苏醒');
        const r = ok(play(back, act));
        assert.ok(r.advancedMinutes > 0 && r.advancedMinutes <= day, '每段不超过一日');
        segments += 1;
      }
      assert.equal(terminated(back.engine, back.state, back.who).ok, false, '读回的那一局续等到苏醒');
      assert.equal(spot(back), well, '原地苏醒');
      assert.equal(card(back, act), undefined, '醒了：菜单不再列静待');
      assert.equal(isBusy(back.engine, back.state, back.who), false, '身上不留活动记录');
      conserved(back, '苏醒之后');
    }),
  },

  act_sleep: {
    depletion: cell('睡到自然醒：睡眠债恰好还清归零，再睡即拒不困；再熬 1 分钟只欠最后一点，又能睡、又恰还清', async (act) => {
      const g = fork(await busy());
      const first = ok(play(g, act));
      assert.ok(first.advancedMinutes >= 1, '睡觉花了时间');
      assert.equal(debt(g), 0, '睡到自然醒：睡眠债恰好归零');
      assert.equal(awake(g.engine, g.state, g.who).ok, true, '醒了');
      refusedClean(g, () => play(g, act), { code: 'E-ACT-PRECONDITION', reason: 'why_not_tired' }, '债为零时再睡');
      ok(g.advance(1));
      const last = ok(play(g, act));
      assert.ok(last.advancedMinutes >= 1, '只欠最后一点也要睡上至少 1 分钟');
      assert.deepEqual([debt(g), asleep(g), isBusy(g.engine, g.state, g.who)], [0, false, false], '又恰还清：债为零、人醒着、不留活动记录');
    }),
    'cross-village': cell('在外村睡一觉：醒来人还在外村那一处，时钟恰走睡的分钟数，债还清；家里放着的货一件不动', async (act) => {
      const g = fork(await abroad());
      const kept = lyingAt(g, g.homeAt);
      const t0 = now(g);
      const r = ok(play(g, act));
      assert.ok(r.advancedMinutes >= 1 && now(g) === t0 + r.advancedMinutes, '睡觉花了时间，时钟恰走这么多');
      assert.deepEqual([spot(g), g.menu().here.place, debt(g), asleep(g)], [g.far, g.far, 0, false], '醒在外村那一处，债还清');
      assert.deepEqual(lyingAt(g, g.homeAt), kept, '家里放着的货一件不动');
    }),
    'mid-change': cell('睡到一半被弄醒：就在那一分钟醒来，不留活动记录，睡眠债按睡着的这几分钟手算（没还清，也不白睡）', async (act) => {
      const g = fork(await busy());
      const plan = g.engine.resolveIntent(g.state, { act, actor: g.who });
      assert.equal(plan.ok, true, '前提：此刻能睡');
      const started = ok(startActivity(g.engine, g.state, plan.proposal, g.who));
      assert.ok(started.minutes >= 2, '前提：这一觉要睡 2 分钟以上');
      const owed = debt(g);
      const half = Math.floor(started.minutes / 2);
      ok(g.advance(half));
      const r = ok(tx(g, (t) => removeStatus(g.engine, g.state, g.who, sleepStatus(g), t)));
      assert.deepEqual(r.ended.map((/** @type {any} */ e) => [e.actor, e.code, e.facts.elapsed, e.facts.planned]), [[g.who, 'E-ACT-CAPACITY', half, started.minutes]], '恰打断这一觉，带已睡与原定的分钟');
      assert.deepEqual([isBusy(g.engine, g.state, g.who), asleep(g), awake(g.engine, g.state, g.who).ok], [false, false, true], '醒了，不留活动记录');
      // 手算：睡着时睡眠债每天的净变化 =（日需睡眠 − 24）÷（日需睡眠 × 3），睡了 half 分钟就还这么多。
      const need = metabolismOf(g.engine, g.state, g.who).sleep.base;
      const want = owed + (half / 1440) * ((need - 24) / (3 * need));
      assert.ok(want > 0 && Math.abs(debt(g) - want) < 1e-5, `睡眠债 ${debt(g)}，按睡着 ${half} 分钟手算应为 ${want}（睡前 ${owed}）`);
    }),
    'empty-or-full': cell('不困（没有睡眠债）：睡觉不在可执行清单里，「此刻做不了」写明不困；点了、直接交原语都被拒，世界零变化', async (act) => {
      const g = fork(await busy());
      ok(play(g, act));
      assert.equal(debt(g), 0, '前提：刚睡醒，没有睡眠债');
      assert.equal(card(g, act), undefined, '不困：睡觉不在可执行清单里');
      assert.deepEqual(blocked(g, act).map((/** @type {any} */ u) => [u.code, u.facts.reason]), [['E-ACT-PRECONDITION', 'why_not_tired']], '「此刻做不了」写明不困');
      refusedClean(g, () => play(g, act), { code: 'E-ACT-PRECONDITION', reason: 'why_not_tired' }, '不困时点睡觉');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'sleep', actor: g.who }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_tired' }, '不困时直接交睡眠原语');
    }),
    twice: cell('睡醒、醒着过一个钟头、再睡：两觉各花各的时间，时钟恰是两觉加中间这一个钟头，两次都还清、都不留睡眠状态', async (act) => {
      const g = fork(await busy());
      const t0 = now(g);
      const one = ok(play(g, act));
      assert.deepEqual([debt(g), asleep(g)], [0, false], '头一觉还清');
      ok(g.advance(60));
      const two = ok(play(g, act));
      assert.ok(one.advancedMinutes >= 1 && two.advancedMinutes >= 1, '两觉都花了时间');
      assert.equal(now(g), t0 + one.advancedMinutes + 60 + two.advancedMinutes, '时钟恰是两觉加中间的一个钟头');
      assert.deepEqual([debt(g), asleep(g), isBusy(g.engine, g.state, g.who)], [0, false, false], '第二觉也还清，不留睡眠状态与活动记录');
    }),
    'save-load': cell('睡觉前后各存读一次：读档后睡与不存读直接睡，睡的分钟数、整份状态与存档摘要逐字节相同', async (act) => {
      saveLoadCell(fork(await busy()), (w) => play(w, act), (w, r) => {
        assert.ok(r.ok === true && r.advancedMinutes >= 1, '睡了一觉');
        assert.deepEqual([debt(w), asleep(w)], [0, false], '睡到自然醒，债还清');
      }, '睡觉');
    }),
  },

  act_ingest: {
    depletion: cell('随身只剩最后 1 件：要吃 2 件被拒（带实有 1、所需 2），吃 1 件成、余额恰归零，吃喝候选里不再有它', async (act) => {
      const g = fork(await home());
      const food = pocketFood(g, act);
      gone(g, food.account, food.balance - 1);
      refusedClean(g, () => play(g, act, { targets: { goods: food.resource }, numbers: { qty: 2 } }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_enough', facts: { have: 1, want: 2 } }, '只剩 1 件却要吃 2 件');
      const r = ok(play(g, act, { targets: { goods: food.resource }, numbers: { qty: 1 } }));
      assert.ok(r.advancedMinutes >= 1, '吃东西花了时间');
      assert.deepEqual([r.facts?.qty, r.facts?.asked, total(g, food.resource)], [1, 1, 0], '吃下最后 1 件，余额恰归零');
      assert.equal(card(g, act)?.slots.goods.includes(food.resource) ?? false, false, '吃光了：候选里不再有它');
      conserved(g, '吃光之后');
    }),
    'cross-village': cell('人在外村：家里放着的口粮不进吃喝候选，直接点名去吃被拒（不在一处）、零变化；随身的照吃，人还在外村', async (act) => {
      const g = fork(await abroad());
      const stored = laid(g).find((a) => a.zone === g.homeAt && isLoose(g.engine, a.account) && inHandOf(g, a.resource) === 0);
      assert.ok(stored !== undefined, '前提：家里放着一批身上没有的散货');
      assert.equal(card(g, act)?.slots.goods.includes(stored.resource) ?? false, false, '家里的货不进外村的吃喝候选');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'ingest', actor: g.who, account: stored.account, qty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '隔着村子吃家里的货');
      const food = pocketFood(g, act);
      ok(play(g, act, { targets: { goods: food.resource }, numbers: { qty: 1 } }));
      assert.deepEqual([inHandOf(g, food.resource), spot(g)], [food.balance - 1, g.far], '随身的吃掉 1 件，人还在外村');
    }),
    'mid-change': cell('喝到一半水被洒掉大半：到期只喝到剩下的那几件，余额恰归零、不欠账，摄入事件如实记实喝的件数', async (act) => {
      const g = fork(await atWell());
      const d = liquidAt(g, g.well);
      const fill = drawHere(g.engine, g.state, g.who, g.well, d);
      assert.ok(fill !== null && fill.qty >= SIP, '前提：随身容器装得下一口水');
      ok(g.submitProposal({ effects: [{ ...fill.effect, maxQty: SIP }] }), '前提：打一口水上身');
      const water = carried(g).find((a) => a.resource === d.product);
      assert.equal(water?.balance, SIP, '前提：身上恰有这一口水');
      const started = ok(startActivity(g.engine, g.state, { effects: [{ op: 'ingest', actor: g.who, account: water.account, qty: SIP }] }, g.who));
      assert.ok(started.minutes >= 1, '喝水要花时间');
      const LEFT = 100;
      gone(g, water.account, SIP - LEFT);
      ok(g.advance(started.minutes));
      assert.deepEqual([total(g, d.product), isBusy(g.engine, g.state, g.who)], [0, false], '到期喝掉剩下的，余额归零，不留活动记录');
      const drunk = lastEvent(g, ingestRule(g).eventVerb, g.who);
      assert.deepEqual([drunk?.qty, drunk?.asked], [LEFT, SIP], '摄入事件记实喝的件数与原本要的件数');
      conserved(g, '喝完之后');
    }),
    'empty-or-full': cell('胃装不下：一口气要把住处整批口粮吃完被拒（胃满，带装得下与要的升数），一件不少、不花时间', async (act) => {
      const g = fork(await home());
      const lot = homeFood(g, act);
      const viaMenu = refusedClean(g, () => play(g, act, { targets: { goods: lot.resource }, numbers: { qty: lot.balance } }), { code: 'E-ACT-PRECONDITION', reason: 'why_stomach_full' }, '经菜单要吃整批');
      assert.ok(Number(viaMenu.facts.want_l) > Number(viaMenu.facts.room_l), '要的升数超过胃里剩的地方');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'ingest', actor: g.who, account: lot.account, qty: lot.balance }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_stomach_full' }, '直接交吃喝原语要吃整批');
      assert.equal(total(g, lot.resource), lot.balance, '一件不少');
    }),
    twice: cell('连吃两口（各 1 件）：每口各少 1 件、各花同样的分钟，时钟恰是两口之和，不留活动记录，那批货仍是一堆', async (act) => {
      const g = fork(await home());
      const lot = homeFood(g, act);
      const t0 = now(g);
      const bite = () => ok(play(g, act, { targets: { goods: lot.resource }, numbers: { qty: 1 } }));
      const [a, b] = [bite(), bite()];
      assert.ok(a.advancedMinutes >= 1 && a.advancedMinutes === b.advancedMinutes, '同样的一口花同样的分钟');
      assert.deepEqual([total(g, lot.resource), now(g), isBusy(g.engine, g.state, g.who)], [lot.balance - 2, t0 + 2 * a.advancedMinutes, false], '两口恰少 2 件，时钟恰是两口之和');
      whole(g, '连吃两口之后');
    }),
    'save-load': cell('吃东西前后各存读一次：读档后吃与不存读直接吃，件数、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busy());
      const lot = homeFood(g, act);
      saveLoadCell(g, (w) => play(w, act, { targets: { goods: lot.resource }, numbers: { qty: 1 } }), (w, r) => {
        assert.deepEqual([r.ok, r.facts?.qty, total(w, lot.resource)], [true, 1, lot.balance - 1], '吃掉 1 件');
      }, '吃东西');
    }),
  },

  act_ingest_stock: {
    depletion: cell('井里只剩最后一口：多要 1 件被拒（带实有与所需），恰喝完这一口后井里归零；就地喝不再可点并写明原因，再喝 1 件也被拒', async (act) => {
      const g = fork(await atWell());
      const d = liquidAt(g, g.well);
      const LAST = 300;
      drainTo(g, g.well, d.stock, LAST);
      const pick = { point: g.well, stock: d.stock };
      refusedClean(g, () => play(g, act, { targets: pick, numbers: { qty: LAST + 1 } }), { code: 'E-ACT-PRECONDITION', reason: 'why_source_short', facts: { have: LAST, want: LAST + 1 } }, '比井里剩的多要 1 件');
      const r = ok(play(g, act, { targets: pick, numbers: { qty: LAST } }));
      assert.ok(r.advancedMinutes >= 1, '喝水花了时间');
      assert.deepEqual([r.facts?.qty, sourceOf(g, g.well, d.stock).available], [LAST, 0n], '恰喝完最后一口，井里归零');
      assert.equal(card(g, act)?.slots.stock.includes(d.stock) ?? false, false, '井空了：就地喝不再可点');
      assert.ok(blocked(g, act).some((/** @type {any} */ u) => u.facts.reason === 'why_source_short'), '「此刻做不了」写明存量不够');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'ingest.stock', actor: g.who, place: g.well, stock: d.stock, qty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_source_short', facts: { have: 0, want: 1 } }, '井空了再喝 1 件');
    }),
    'cross-village': cell('人在外村：老家那口井不在就地喝的候选里，隔空去喝被拒（不在一处），井里一件不少', async (act) => {
      const { well } = await atWell();
      const g = fork(await abroad());
      const d = liquidAt(g, well);
      assert.equal(card(g, act)?.slots.point.includes(well) ?? false, false, '老家的井不进外村的就地喝候选');
      refusedClean(g, () => g.submitProposal({ effects: [{ op: 'ingest.stock', actor: g.who, place: well, stock: d.stock, qty: 1 }] }), { code: 'E-ACT-PRECONDITION', reason: 'why_not_same_place' }, '隔着村子喝老家的井');
      assert.equal(spot(g), g.far, '人还在外村');
    }),
    'mid-change': cell('喝到一半井被别人喝得只剩几件：到期只喝到剩下的，井里恰归零，摄入事件如实记实喝的件数', async (act) => {
      const g = fork(await atWell());
      const d = liquidAt(g, g.well);
      const started = ok(startActivity(g.engine, g.state, { effects: [{ op: 'ingest.stock', actor: g.who, place: g.well, stock: d.stock, qty: SIP }] }, g.who));
      assert.ok(started.minutes >= 1, '喝水要花时间');
      const LEFT = 100;
      drainTo(g, g.well, d.stock, LEFT);
      ok(g.advance(started.minutes));
      assert.deepEqual([sourceOf(g, g.well, d.stock).available, isBusy(g.engine, g.state, g.who)], [0n, false], '到期喝掉剩下的，井里归零，不留活动记录');
      const drunk = lastEvent(g, ingestRule(g).eventVerb, g.who);
      assert.deepEqual([drunk?.qty, drunk?.asked], [LEFT, SIP], '摄入事件记实喝的件数与原本要的件数');
      conserved(g, '喝完之后');
    }),
    'empty-or-full': cell('胃装不下：站在井边一口气要喝下远超胃容量的水被拒（胃满），井里一件不少、不花时间', async (act) => {
      const g = fork(await atWell());
      const d = liquidAt(g, g.well);
      const before = sourceOf(g, g.well, d.stock).available;
      const HUGE = 200000;
      assert.ok(before >= BigInt(HUGE), '前提：井里的水比这一大口还多');
      const r = refusedClean(g, () => play(g, act, { targets: { point: g.well, stock: d.stock }, numbers: { qty: HUGE } }), { code: 'E-ACT-PRECONDITION', reason: 'why_stomach_full' }, '一口气要喝远超胃容量的水');
      assert.ok(Number(r.facts.want_l) > Number(r.facts.room_l), '要的升数超过胃里剩的地方');
      assert.equal(sourceOf(g, g.well, d.stock).available, before, '井里一件不少');
    }),
    twice: cell('连喝两口（各 300 件）：井里恰少 600 件，两口各花同样的分钟，时钟恰是两口之和，不留活动记录', async (act) => {
      const g = fork(await atWell());
      const d = liquidAt(g, g.well);
      const before = sourceOf(g, g.well, d.stock).available;
      const t0 = now(g);
      const sip = () => ok(play(g, act, { targets: { point: g.well, stock: d.stock }, numbers: { qty: SIP / 2 } }));
      const [a, b] = [sip(), sip()];
      assert.ok(a.advancedMinutes >= 1 && a.advancedMinutes === b.advancedMinutes, '同样的一口花同样的分钟');
      assert.deepEqual([sourceOf(g, g.well, d.stock).available, now(g), isBusy(g.engine, g.state, g.who)], [before - BigInt(SIP), t0 + 2 * a.advancedMinutes, false], '井里恰少两口的件数');
    }),
    'save-load': cell('就地喝水前后各存读一次：读档后喝与不存读直接喝，井里余量、整份状态与存档摘要逐字节相同', async (act) => {
      const g = fork(await busyWell());
      const d = liquidAt(g, g.well);
      const before = sourceOf(g, g.well, d.stock).available;
      saveLoadCell(g, (w) => play(w, act, { targets: { point: g.well, stock: d.stock }, numbers: { qty: SIP / 2 } }), (w, r) => {
        assert.deepEqual([r.ok, r.facts?.qty, sourceOf(w, g.well, d.stock).available], [true, SIP / 2, before - BigInt(SIP / 2)], '喝掉 300 件，井里恰少 300 件');
      }, '就地喝水');
    }),
  },
};

/**
 * 找一个手上没事的居民到 place 去拿那批聚拢的批次（经通用活动入口，做完要 takes 分钟；不进输入日志）：返回那个居民。
 * @param {any} g @param {string} place @param {string} resource @param {number} qty @param {number} takes @returns {string}
 */
function stealing(g, place, resource, qty, takes) {
  const lot = Object.keys(Object(g.state.accounts)).flatMap((h) => laid(g, h)).find((a) => a.resource === resource && a.zone === place);
  assert.equal(lot?.balance, qty, '前提：找得到那批聚拢的批次，恰是已聚拢的件数');
  const pick = direction(g, 'pick');
  const thief = Object.keys(g.state.minds).sort().find((id) => !isBusy(g.engine, g.state, id) && awake(g.engine, g.state, id).ok
    && g.submitProposal({ effects: [{ op: 'move', subject: id, to: place }] }).ok
    && startActivity(g.engine, g.state, { effects: [{ op: 'stow', actor: id, account: lot.account, qty, direction: pick }, { op: 'time', minutes: takes }] }, id).ok);
  assert.ok(thief !== undefined, '前提：有另一个活人能到场动手');
  return thief;
}

if (isEntry(import.meta.url)) registerCells(test, CELLS);
