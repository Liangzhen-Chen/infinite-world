// 只看已验收的回执和玩家可见的 view。绝不持有存档、请求头或完整世界视图。
import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { displayLabel, formatGameTime, formatRefusal } from '../../client/chronicle.mjs';

const json = async path => JSON.parse(await readFile(new URL('../../' + path, import.meta.url), 'utf8'));
const [labels, layout] = await Promise.all([json('world/i18n/labels.zh.json'), json('client/layout.json')]);
const name = id => displayLabel(labels, id) ?? id;
const clock = date => date.toTimeString().slice(0, 8);
const stamp = () => {
  const date = new Date();
  return { iso: date.toISOString(), local: clock(date) };
};

// 浏览器只报可见控件与短消息，不接收任意对象、网址、堆栈或表单内容。
function clean(text) {
  return text.replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/(?:https?|file):\/\/\S+|(?:bearer\s+|(?:token|key|password|secret|cookie|authorization)["']?\s*[:=]\s*|\b[A-Z_][A-Z_0-9]+=\S).*/gi, '[已隐去]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[已隐去]').trim();
}
const scalarMap = obj => Object.fromEntries(Object.entries(obj ?? {}).slice(0, 24)
  .filter(([key]) => /^[a-z][\w.-]*$/i.test(key) && !/token|secret|password|key|cookie|authorization/i.test(key))
  .map(([key, value]) => [key, typeof value === 'string' ? clean(value) : value]));

function project(view) {
  const { self, here, now, spatial, scene } = view;
  const travel = spatial?.county.travel;
  const items = Object.create(null);
  for (const { resource, balance } of self?.carried ?? []) {
    items[resource] = String(BigInt(items[resource] ?? 0) + BigInt(balance));
  }
  const needs = Object.fromEntries((self?.needs ?? []).map(n => {
    const meter = layout.atlas.meters[n.status];
    return [meter ? name('atlas_' + meter.key) : name(n.status), Math.round((meter ? 1 - n.severity : n.severity) * 100)];
  }));
  const location = here ? name(here.place) : travel ? '前往' + name(travel.to) : self ? '地点不明' : '尚未开局';
  const people = scene?.people ?? [];
  const nearby = [
    name(scene?.facility), people.length ? '附近' + people.length + '人' : '',
    ...people.slice(0, 4).map(p => name(p.id)),
    ...(scene?.goods ?? []).slice(0, 4).map(g => name(g.resource) + ' × ' + g.qty),
    ...(scene?.sources ?? []).slice(0, 3).map(s => name(s.product)),
  ].filter(Boolean).join('、') || (scene ? '身边没看到人或物品' : '当前没有街景');
  return {
    stateSeq: view.stateSeq, subject: self?.subject, day: now?.day, minuteOfDay: now?.minuteOfDay,
    time: now && formatGameTime(now), place: here?.place, location, cell: spatial?.scene?.pos,
    travel, load: now?.loadRatio == null ? undefined : Math.round(now.loadRatio * 100), needs, items,
    money: Object.fromEntries((spatial?.currencies ?? []).map(id => [id, items[id] ?? '0'])), nearby,
  };
}

function changes(before, after) {
  if (!before || !after) return [];
  const out = [];
  const add = (key, a, b, unit = '') => {
    if (a != null && b != null && a !== b) out.push(key + a + unit + ' → ' + b + unit);
  };
  add('', before.time, after.time);
  add('', before.location, after.location);
  if (before.cell && after.cell) add('位置 ', xy(before.cell), xy(after.cell));
  add('负重 ', before.load, after.load, '%');
  for (const key of Object.keys(after.needs)) add(key + ' ', before.needs[key], after.needs[key], '%');
  for (const key of new Set([...Object.keys(before.items), ...Object.keys(after.items)])) {
    add(name(key) + ' ', before.items[key] ?? '0', after.items[key] ?? '0');
  }
  return out;
}
const xy = cell => [cell.x, cell.y].join(',');
const locationOf = state => state ? [state.time, state.location].join(' · ') : '等待画面';

function describe(route, body, result, choices, before) {
  const act = clean(body.actionId ?? body.act ?? body.save ?? body.command ?? route);
  const label = route === 'save_import' ? '导入存档' : route === 'save_export' ? '导出存档'
    : body.save ? name(layout.enumKeys.save + '.' + body.save)
    : body.payload === 'ui' ? (body.panel === 'restart' ? '重新开局' : '查看画面')
    : body.payload === 'report' ? '上报问题' : displayLabel(labels, act) ?? '提交操作';
  const slot = body.slot ?? body.saveSlot;
  const targets = scalarMap(body.targets);
  const slots = scalarMap(body.slots);
  const row = choices?.menu?.find(a => a.actionId === act);
  for (const [key, index] of Object.entries(slots)) {
    const id = row?.slots[key]?.[index];
    if (id && !Object.hasOwn(targets, key)) targets[key] = id;
  }
  const numbers = scalarMap(body.numbers);
  const offer = choices?.offers?.find(o => o.id === targets.offer);
  const lot = item => name(item.resource) + ' × ' + item.qty;
  const hints = [
    ...Object.values(targets).map(id => offer && id === offer.id ? lot(offer.give) + ' 换 ' + lot(offer.want) : name(id)),
    ...Object.entries(numbers).map(([key, v]) => name(layout.facts[key] ?? key) + ' ' + v),
    slot != null && '第' + slot + '格', body.cell && '目标 ' + xy(body.cell), body.stop && '停下',
  ].filter(Boolean);
  const { code, advancedMinutes, stoppedByWatch, watchSeat, save, stateSeq } = result;
  const reason = code && [...new Set([formatRefusal(labels, result, {self:before}, targets), labels[code]?.hint ?? name(code)])].filter(Boolean).join(' ');
  const success = result.result === 'ok' || result.result === 'received';
  const outcome = success ? (stoppedByWatch ? '中途停下' : save?.previous ? '读回上一份进度' : '成功')
    : [result.result === 'rejected' ? '拒绝' : '失败', reason, code].filter(Boolean).join(' · ');
  const facts = scalarMap(result.facts);
  const details = Object.entries(facts).filter(([key]) => Object.hasOwn(layout.facts, key))
    .map(([key, value]) => name(layout.facts[key]) + ' ' + value);
  const description = [label, ...hints, outcome, advancedMinutes && '用时 ' + advancedMinutes + ' 分钟', ...details].filter(Boolean).join(' · ');
  return {
    kind:'action', route, act, label, description, slot, targets, slots, numbers, cell:body.cell, leg:body.leg,
    stop:body.stop, panel:body.panel && clean(body.panel), requestedSeq:body.stateSeq, stateSeq,
    result:result.result, code, reason, facts, save, advancedMinutes, stoppedByWatch, watchSeat, before,
  };
}

function markdown(row) {
  const state = row.before ?? row.context ?? row.after;
  const line = [row.local, locationOf(state)];
  if (row.kind === 'action') {
    line.push(row.description, ...row.changes);
    if (!row.after) line.push('未取得操作后的画面');
  } else if (row.kind === 'mark') {
    line.push('**标记此刻**', row.text, state?.nearby, row.recent.length && '刚才做过　' + row.recent.join(' → '));
  } else if (row.kind === 'error') line.push('**网页报错**', row.text);
  else line.push(row.text);
  const text = line.filter(Boolean).join(' ｜ ').replace(/[<>\[\]\x60\\]/g, '\\$&');
  return '- ' + text + '\n';
}

export async function startTrace(dir) {
  const start = new Date();
  const date = [start.getFullYear(), start.getMonth() + 1, start.getDate()].map(n => String(n).padStart(2, '0')).join('');
  const session = randomUUID();
  const base = resolve(dir, ['playtest', date, clock(start).replaceAll(':',''), session.slice(0,8)].join('-'));
  await mkdir(resolve(dir), {recursive:true});
  // 一次独占创建，之后始终写同一对句柄，网页没有路径参数。
  const machine = await open(base + '.jsonl', 'wx', 0o600);
  const human = await open(base + '.md', 'wx', 0o600).catch(async error => { await machine.close(); throw error; });
  let failed = false, queued = 0, tail = Promise.resolve();
  function fail() {
    if (!failed) console.error('试玩日志写入失败，已停止记录，游戏照常运行。');
    failed = true;
    return false;
  }
  function write(row) {
    if (failed || queued >= 128) return Promise.resolve(false);
    queued++;
    const done = tail.then(async () => {
      if (failed) return false;
      const md = row.kind === 'start' ? '# 无限原野 · 试玩记录\n\n' + row.text + '\n\n' : markdown(row);
      await Promise.all([machine.writeFile(JSON.stringify(row) + '\n'), human.writeFile(md)]);
      return true;
    }).catch(fail);
    tail = done.then(() => { queued--; });
    return done;
  }
  let current, choices, pending, timer, origin, snapshot;
  const recent = [];
  // Preserve every host receipt inside the single player-visible trip.
  // Without a matching desktop summary, keep the original audit records.
  const legs = [];
  function flushLegs() {
    for (const leg of legs.splice(0)) void write(leg);
  }
  // act 只返回回执。优先复用桌面随后的 view；页面关闭或只调动作接口时才补读。
  function finish(after) {
    clearTimeout(timer);
    if (!pending) return;
    const step = pending;
    pending = undefined;
    const row = {...step, after, changes:changes(step.before, after)};
    const walk = choices?.menu?.some(a => a.op === 'walk' && (a.actionId === row.act || a.act === row.act));
    if (walk && Number.isSafeInteger(row.stateSeq)) legs.push(row);
    else {
      flushLegs();
      void write(row);
    }
  }
  function needsView(route, raw) {
    if (failed || current && !pending) return false;
    if (route !== 'menu' || raw.length > 4096) return true;
    try { return JSON.parse(raw)?.payload !== 'ui'; }
    catch { return true; }
  }
  function observe(route, body = {}, result) {
    if (failed) return;
    try {
      if (body.payload === 'ui' && result.result === 'ok') {
        const after = project(result);
        finish(after);
        if (!current || body.panel === 'restart') {
          void write({...stamp(), kind:'view', context:after, text:body.panel === 'restart' ? '重新开局' : '打开游戏'});
        }
        current = after;
        choices = {menu:result.menu, offers:result.offers};
        return;
      }
      finish(null);
      pending = {...stamp(), ...describe(route, body, result, choices, current)};
      recent.push(pending.description);
      if (recent.length > 3) recent.shift();
      if (body.payload === 'ui' || body.payload === 'report' || body.save === 'save' || route === 'save_export' || !body.payload && route === 'menu') {
        finish(current);
      } else {
        timer = setTimeout(snapshot, 250);
      }
    } catch { fail(); }
  }

  let reset = 0, errors = 0, events = 0, marks = 0;
  async function receive(req, res) {
    const reply = status => { res.writeHead(status); res.end(); };
    try {
      if (failed) return reply(503);
      if ('http://' + req.headers.host !== origin || req.headers.origin && req.headers.origin !== origin ||
          req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin' ||
          req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(403);
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        if ((size += chunk.length) > 4096) return reply(413);
        chunks.push(chunk);
      }
      const { kind, text = '', walkEnd } = JSON.parse(Buffer.concat(chunks).toString());
      if (!['mark','error','ui'].includes(kind) || typeof text !== 'string' || text.length > 500) return reply(400);
      if (Date.now() >= reset) { reset = Date.now() + 60000; errors = events = marks = 0; }
      const uiLimit=300;
      if (kind === 'error' ? ++errors > 30 : kind === 'mark' ? ++marks > 60 : ++events > uiLimit) return reply(429);
      if(kind==='ui'){
        res.setHeader('Trace-Remaining',uiLimit-events);
        res.setHeader('Trace-Reset',reset);
      }
      const at = stamp(), last = recent.slice();
      if (pending || !current && kind === 'mark') await snapshot();
      const end = kind === 'ui' && Number.isSafeInteger(walkEnd) ? legs.map(leg => leg.stateSeq).lastIndexOf(walkEnd) : -1;
      const steps = end < 0 ? undefined : legs.splice(0, end + 1);
      const ok = await write({...at, kind, text:clean(text) || '这里感觉怪', context:steps?.at(-1).after ?? current, steps, recent:kind === 'mark' ? last : undefined});
      reply(ok ? 204 : 503);
    } catch { if (!res.headersSent) reply(400); }
  }
  return {
    base, session, observe, receive, needsView,
    attach(refresh) { snapshot = refresh; },
    listen(ready) {
      origin = new URL(ready).origin;
      void write({...stamp(), kind:'start', text:'开局时间 ' + start.toLocaleString('zh-CN') + ' · 本机试玩 ' + origin});
    },
    async close() {
      finish(null);
      flushLegs();
      await tail;
      await Promise.allSettled([machine.close(), human.close()]);
    },
  };
}
