// 收口六首期：动作 × 常识自动检验门。真实开局、真实入口，不 mock、不改世界数据。
// 结构：DIMENSIONS 是维度登记表，一行一条跨动作的常识；动作一轴从动作目录与此刻的菜单现读（firstIntent → engine.resolveIntent），
// 地点、存量、状态行、取法都从世界数据读，本文件不写任何地名、物名、动作名。后续收口（可供性 = 准入、交易人机同构）往 DIMENSIONS 里追加一行即可。
// 首期五条：眼前与取用准入同一份余量；耗时活动被打断不留脏、不白得白丢、没走到的不算到；存读档后活动与投影逐项一致；玩家与居民同一条路；
// 规则层不读活动记录去猜自己在哪一步。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { clockMinute } from '../../server-plugin/kernel/scheduler.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';
import { runTransaction, startActivity } from '../../server-plugin/kernel/transaction.mjs';
import { awake } from '../../server-plugin/rules/body/action-capacity.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { drawnAt, heapAvailable } from '../../server-plugin/rules/place/resource-field.mjs';
import { inPlace, placeOf } from '../../server-plugin/rules/place/zone.mjs';
import { governorOf, placesOf } from '../../server-plugin/rules/polity/govern.mjs';
import { addStatus, removeStatus } from '../../server-plugin/rules/status/status.mjs';
import { walkMinutes } from '../../server-plugin/rules/travel/walk.mjs';
import { openWorld } from '../support/alive1-world.mjs';
import { accountsOf } from '../support/ledger-num.mjs';
import { testTempRoot, removeTempRoot } from '../support/temp-root.mjs';

const ROOTS = [];
after(() => { for (const r of ROOTS.splice(0)) removeTempRoot(r); });
const root = (tag) => { const r = testTempRoot(tag); ROOTS.push(r); return r; };
const SERVER = fileURLToPath(new URL('../../server-plugin/', import.meta.url));

const now = (g) => clockMinute(g.engine, g.state);
const text = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x));
const ok = (r) => assert.equal(r.ok, true, text(r));
/** 按键名排序后的文本：读档回来的对象键序是规范序，与一路写出来的插入序不同，比内容不比键序。 */
const sorted = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const tx = (g, f) => runTransaction(g.engine, g.state, f);
const cellOf = (g, id) => dim(g.engine, g.state, 'person', id, 'pos').value;
const sameCell = (a, b) => a.w === b.w && a.x === b.x && a.y === b.y && a.z === b.z;
/** 让人不清醒的那条状态行（rules.health.sleep.status；族 suppressesAwake）。 */
const sleepStatus = (g) => String(Object(ruleValue(g.engine.docData, 'health', 'sleep')).status);
/** 名下各种东西的总件数（资源 → 件数）。 */
const totals = (g, id) => {
  /** @type {Record<string, number>} */
  const out = {};
  for (const a of accountsOf(g.engine, g.state, id)) if (a.balance > 0) out[a.resource] = (out[a.resource] ?? 0) + a.balance;
  return out;
};
/** 这一处取得出什么（读不出的地点当作没有）。 */
const drawn = (g, place) => { try { return drawnAt(g.engine, g.state, place); } catch { return []; } };
/** 此刻菜单里步行能去的地方。 */
const walkable = (g, id) => g.menu(null).affordances.flatMap((a) => Object.values(a.slots).flat()).filter((p) => { try { return walkMinutes(g.engine, g.state, id, p) > 0; } catch { return false; } });

/**
 * 菜单条目 → 一个意图：各槽取头一个候选（有级联的取上一级选中后放行的头一个），各数取菜单给的默认量，没有就取下限。凑不出即 null。
 * @param {any} a 菜单条目
 */
function firstIntent(a) {
  const slotNames = Object.keys(a.slots);
  /** @type {Record<string, number>} */
  const slots = {};
  for (let pass = 0; pass <= slotNames.length && Object.keys(slots).length < slotNames.length; pass += 1) {
    for (const name of slotNames) {
      if (Object.hasOwn(slots, name)) continue;
      const rule = a.cascade?.[name];
      if (rule === undefined) { if (a.slots[name].length === 0) return null; slots[name] = 0; continue; }
      if (!Object.hasOwn(slots, rule.by)) continue;
      const first = rule.allow[slots[rule.by]]?.[0];
      if (first === undefined) return null;
      slots[name] = first;
    }
  }
  if (Object.keys(slots).length < slotNames.length) return null;
  /** @type {Record<string, number>} */
  const numbers = {};
  for (const [name, range] of Object.entries(a.numbers)) {
    const hint = a.suggest?.[name];
    const suggested = hint === undefined ? null : hint.by.reduce((cell, by) => cell?.[slots[by]], hint.values);
    numbers[name] = typeof suggested === 'number' ? suggested : range.min;
  }
  return { act: a.act, slots, numbers };
}

/** id 所在聚落里、他走得到的最远一处：{place, planned}；没有为 undefined。 */
function farthest(g, id) {
  const { engine, state } = g;
  const org = governorOf(engine, state, String(placeOf(engine, state, id)))?.org;
  const minutesTo = (p) => { try { return walkMinutes(engine, state, id, p); } catch { return 0; } };
  return (org === undefined ? [] : placesOf(engine, state, org)).map((place) => ({ place, planned: minutesTo(place) })).sort((a, b) => b.planned - a.planned || (a.place < b.place ? -1 : 1))[0];
}

/** 某个目录下的全部 .mjs（含子目录）。 @param {string} dir @returns {string[]} */
const sources = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.mjs') ? [join(dir, e.name)] : []));

/** 生命周期协议的参与者：内核的事务与调度两处，加规则层里向内核领了「阶段、打断、状况变化」入口的文件（按 import 现扫，不列名单）。 */
function lifecycleFiles() {
  const takes = /import \{[^}]*\b(PHASE|interruptActivity|acrossChange|registerInterruptWriter)\b[^}]*\} from/;
  return sources(SERVER).filter((f) => /kernel[\\/](transaction|scheduler)\.mjs$/.test(f) || takes.test(readFileSync(f, 'utf8')));
}

/** 常识矩阵的维度登记表：{id, title, run}。 */
const DIMENSIONS = [
  {
    id: 'scene-take',
    title: '眼前与取用准入是同一份余量：眼前列出的余量就是取用写者读到的；不在眼前的取用点动手取不到，被拒不花时间也不改眼前',
    run: async () => {
      const { g, who } = await openWorld(root('c6-scene-'));
      const { engine } = g;
      const stocked = (p) => drawn(g, p).some((d) => heapAvailable(engine, g.state, p, d) > 0n);
      const point = [...new Set(walkable(g, who))].sort().find(stocked);
      assert.ok(point !== undefined, '前提：走得到一处此刻取得出东西的取用点');
      ok(g.submitProposal({ effects: [{ op: 'walk', actor: who, place: point }] }));
      const shown = () => g.menu(null).scene.sources;
      const rows = shown();
      assert.ok(rows.length > 0, '到了取用点就看得见余量');
      for (const s of rows) {
        const d = drawn(g, s.place).find((x) => x.stock === s.stock);
        assert.ok(d !== undefined, `眼前列出的 ${s.place} ${s.stock} 是那里真取得出的东西`);
        assert.equal(s.qty, String(heapAvailable(engine, g.state, s.place, d)), `眼前的余量与取用准入读到的是同一个数（${s.place} ${s.stock}）`);
      }
      // 不在眼前的取用点：按每种取法各试一次，都被拒，不花时间；拒因说得清（人不在那儿）。
      const seen = new Set(rows.map((s) => s.place));
      const here = cellOf(g, who);
      const elsewhere = [...engine.bake.placeTree.parentOf.keys()].sort().find((p) => !seen.has(p) && !inPlace(engine, g.state, here, p) && drawn(g, p).length > 0);
      assert.ok(elsewhere !== undefined, '前提：世界里另有一处不在眼前的取用点');
      const before = text(g.state.activities ?? {}) + now(g);
      const methods = Object.keys(Object(Object(Object(engine.vocab).families).hmethod).entries).sort();
      const replies = methods.map((method) => g.submitProposal({ effects: [{ op: 'take', actor: who, place: elsewhere, stock: drawn(g, elsewhere)[0].stock, method, effortMinutes: 1 }] }));
      for (const r of replies) assert.deepEqual([r.ok, r.advancedMinutes], [false, 0], text(r));
      assert.ok(replies.some((r) => r.facts?.reason === 'why_not_same_place'), `拒因里说了人不在那儿：${text(replies.map((r) => [r.code, r.facts?.reason]))}`);
      assert.equal(text(g.state.activities ?? {}) + now(g), before, '被拒不占人、不花时间');
      assert.deepEqual(shown(), rows, '被拒的取用不改眼前');
    },
  },
  {
    id: 'interrupt-clean',
    title: '菜单上每个要花时间的动作做到一半失去（或恢复）清醒：活动就此打断，不留活动记录，不白得白丢东西，没走到的不算到，账目守恒；发起被拒、当场做完的不占人不花时间',
    run: async () => {
      const { g, who } = await openWorld(root('c6-cut-'));
      const { engine } = g;
      ok(g.advance(100));
      const status = sleepStatus(g);
      /** @type {string[]} 跑到了的耗时原语 */
      const timedOps = [];
      const outcomes = { timed: 0, instant: 0, refused: 0 };
      for (const act of g.menu(null).affordances.map((a) => a.act)) {
        const entry = g.menu(null).affordances.find((a) => a.act === act);
        const intent = entry === undefined ? null : firstIntent(entry);
        /** @type {any} */
        const plan = intent === null ? { ok: false } : engine.resolveIntent(g.state, intent);
        // 只看由这个人亲手做的事（等待这类只让时间过去的不占人，不在此列）。
        if (!plan.ok || plan.proposal.actor !== who) continue;
        const start = now(g);
        const from = cellOf(g, who);
        const started = startActivity(engine, g.state, plan.proposal, who);
        if (!started.ok || started.minutes === 0) {
          outcomes[started.ok ? 'instant' : 'refused'] += 1;
          assert.equal(g.state.activities?.[who], undefined, `${act}：被拒或当场做完的不占人`);
          assert.equal(now(g), start, `${act}：被拒或当场做完的不花时间`);
          continue;
        }
        outcomes.timed += 1;
        timedOps.push(...plan.proposal.effects.map((e) => String(e.op)));
        assert.equal(g.state.activities[who].due, start + started.minutes, `${act}：占着人直到做完`);
        if (started.minutes > 1) ok(g.advance(1));
        const elapsed = now(g) - start;
        // 做不下去的那一刻：清醒的人失去清醒，睡着的人被弄醒（同一条状态行，方向相反）。
        const up = awake(engine, g.state, who).ok;
        const held = totals(g, who);
        const r = tx(g, (t) => (up ? addStatus(engine, g.state, who, status, status, t, now(g)) : removeStatus(engine, g.state, who, status, t)));
        ok(r);
        assert.equal(r.ended.length, 1, `${act}：这笔写入里恰打断一件活动`);
        const [cut] = r.ended;
        assert.deepEqual([cut.actor, cut.code, cut.facts.elapsed, cut.facts.planned, typeof cut.facts.cause], [who, 'E-ACT-CAPACITY', elapsed, started.minutes, 'string'], `${act}：带原因、已过分钟与原定分钟`);
        assert.equal(g.state.activities?.[who], undefined, `${act}：不留活动记录`);
        assert.deepEqual(totals(g, who), held, `${act}：打断不白得、不白丢东西`);
        for (const e of plan.proposal.effects) {
          if (typeof e.place === 'string' && !inPlace(engine, g.state, from, e.place)) assert.equal(inPlace(engine, g.state, cellOf(g, who), e.place), false, `${act}：没走到 ${e.place} 的不算到`);
        }
        assert.deepEqual(conservationCheck(engine, g.state), [], `${act}：账目守恒`);
        if (up) ok(tx(g, (t) => removeStatus(engine, g.state, who, status, t)));
        assert.equal(awake(engine, g.state, who).ok, true, `${act}：醒过来接着试下一个`);
      }
      assert.ok(outcomes.timed > 0, `菜单里至少有一个要花时间的动作被跑到（${text(outcomes)}）`);
      // 防缺口：凡登记了打断写者的原语（走到半路、睡到一半各有要收的尾），矩阵必须真的跑到。
      for (const op of engine.interruptWriters.keys()) assert.ok(timedOps.includes(op), `登记了打断写者的原语 ${op} 没被矩阵跑到（跑到的：${[...new Set(timedOps)].join()}）`);
    },
  },
  {
    id: 'save-load',
    title: '有人的活动进行到一半时存档再读档：进行中的活动与给玩家的投影逐项一致；读档后接着推进，与不存读一口气推进的世界内容相同',
    run: async () => {
      const dir = root('c6-save-');
      const { g } = await openWorld(dir);
      ok(g.advance(700));
      const doing = Object.values(g.state.activities ?? {});
      assert.ok(doing.length > 0, '前提：此刻有人的活动正进行到一半');
      const saved = saveSlot(g, 0);
      const back = replay_apply(loadSlot(saved, { saveRoot: dir }));
      assert.equal(back.saveDigest, saved.saveDigest);
      assert.equal(sorted(back.state.activities), sorted(g.state.activities), '进行中的活动（连同随活动存着的进行中数据）逐项一致');
      assert.equal(sorted(back.menu(null)), sorted(g.menu(null)), '给玩家的投影逐项一致');
      ok(g.advance(300));
      ok(back.advance(300));
      assert.equal(sorted(back.state), sorted(g.state), '读档后接着推进，与不存读的世界相同');
    },
  },
  {
    id: 'same-entry',
    title: '玩家与居民同一条路：同一个原语经同一个入口开始，同一笔写入里同样被打断，不清醒时谁都开始不了新的事；生命周期各处不认是不是玩家',
    run: async () => {
      const { g, who, residents } = await openWorld(root('c6-same-'));
      const { engine } = g;
      const status = sleepStatus(g);
      const idle = residents.find((id) => g.state.activities?.[id] === undefined && awake(engine, g.state, id).ok && (farthest(g, id)?.planned ?? 0) >= 2);
      assert.ok(idle !== undefined && (farthest(g, who)?.planned ?? 0) >= 2, '前提：玩家与一位闲着的居民各有一处要走 2 分钟以上');
      const pair = [who, idle].map((id) => ({ id, ...farthest(g, id) }));
      const started = pair.map((p) => startActivity(engine, g.state, { effects: [{ op: 'walk', actor: p.id, place: p.place }] }, p.id));
      for (const s of started) ok(s);
      ok(g.advance(1));
      const r = tx(g, (t) => { for (const p of pair) addStatus(engine, g.state, p.id, status, status, t, now(g)); });
      ok(r);
      assert.deepEqual(r.ended.map((e) => [e.actor, e.code, e.facts.cause, e.facts.elapsed]), pair.map((p) => [p.id, 'E-ACT-CAPACITY', status, 1]), '两个人在同一笔写入里同样被打断');
      assert.deepEqual(r.ended.map((e) => e.facts.planned), started.map((s) => s.minutes));
      for (const p of pair) {
        assert.equal(g.state.activities?.[p.id], undefined);
        assert.equal(inPlace(engine, g.state, cellOf(g, p.id), p.place), false, '没走到的不算到');
      }
      // 不清醒时：玩家提交动作被拒、不花时间；居民过了半个钟头也没开始任何事、没挪地方。
      const refused = g.submitProposal({ effects: [{ op: 'walk', actor: who, place: pair[0].place }] });
      assert.deepEqual([refused.ok, refused.code, refused.advancedMinutes], [false, 'E-ACT-CAPACITY', 0]);
      const lying = cellOf(g, pair[1].id);
      ok(g.advance(30));
      assert.equal(g.state.activities?.[pair[1].id], undefined, '不清醒的居民同样开始不了新的事');
      assert.equal(sameCell(cellOf(g, pair[1].id), lying), true);
      // 生命周期各处的源码里不出现任何「是不是玩家」的判断。
      const files = lifecycleFiles();
      assert.ok(files.length > 2, `前提：扫到了生命周期协议的参与者（${files.length} 个文件）`);
      for (const f of files) assert.equal(/controlledByPlayer|isAvatar|isPlayer/.test(readFileSync(f, 'utf8')), false, `${f} 里出现了玩家身份判断`);
    },
  },
  {
    id: 'one-reader',
    title: '规则层不读活动记录去猜自己是开工还是到期：活动记录的各项只有内核读写，规则层问「在不在忙、忙到几时、在做什么」只经内核的一个读口',
    run: async () => {
      const files = sources(join(SERVER, 'rules'));
      assert.ok(files.length > 0, '前提：扫到了规则层的源码');
      const peeking = files.filter((f) => /\bactivities_[a-z]+\b/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(SERVER.length));
      assert.deepEqual(peeking, [], '这些规则层文件直接碰了活动记录的路径');
    },
  },
];

for (const d of DIMENSIONS) test(`${d.id}｜${d.title}`, d.run);
