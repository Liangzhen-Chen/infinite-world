// 只读云端实证。约号、活动和账本三处对照，不能以走到地块推定有交付。
import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { c } from './browser.mjs';

function evidence(kinds) {
  const rows = new Map(), pieces = new Map(), journeys = new Map(), draws = new Map();
  const step = (minute, actor, op, place) => {
    if (!journeys.has(actor)) journeys.set(actor, []);
    journeys.get(actor).push([minute, op, place]);
  };
  const agreement = (r) => rows.set(r.id, r);
  const piece = ([at, from, to, instance, product, wear]) => {
    const p = pieces.get(product) ?? { trades: 0, example: [at, from, to, instance, wear] };
    p.trades++;
    pieces.set(product, p);
  };
  const line = (text) => {
    const i = text.indexOf(' ');
    const body = () => JSON.parse(text.slice(i + 1));
    switch (text.slice(0, i)) {
      case 'PIECE': piece(body()); break;
      case 'OBLIGATION': agreement(body()[1]); break;
      case 'DRAW': {
        const [at, id, n, left] = body();
        draws.set(id, [at, (draws.get(id)?.[1] ?? 0) + n, left]);
        break;
      }
      case 'ASSIGNMENT': {
        const [at, id, event] = body();
        if (event.Walk) step(at, id, 'walk', event.Walk.place);
        if (event.Work) step(at, id, 'take', event.Work.point);
        break;
      }
    }
  };
  const summarize = (engine) => {
    const entries = [...rows.values()];
    const count = (status) => entries.filter((r) => r.status === status).length;
    const paid = entries.filter((r) => r.status === 'fulfilled');
    assert.ok(paid.length > 0, '复跑没有真实履约记录');
    assert.ok(pieces.size > 0, '复跑没有原件交割记录');
    const complete = [];
    for (const r of paid) {
      const at = r.deadlineMinute - r.duration;
      const path = (journeys.get(r.counterparty) ?? []).filter(([m]) => m >= at && m < r.closedAtMinute);
      const gather = path.findIndex(([,op,p]) => op === 'take' && p === r.deliver.source);
      if (draws.get(r.id)?.[1] === r.deliver.qty && gather > 0 && path.slice(0, gather).some(([,op,p]) => op === 'walk' && p === r.deliver.source) &&
          path.slice(gather + 1).some(([,op,p]) => op === 'walk' && p === r.place)) {
        complete.push({r, path, draw: draws.get(r.id)});
      }
    }
    const byKind = (list) => Object.fromEntries([...Map.groupBy(list, ({r}) => kinds[r.counterparty])].map(([k, a]) =>
      [k, {count:a.length, people:new Set(a.map(({r}) => r.counterparty)).size}]));
    const routes = Map.groupBy(complete, ({r}) => [kinds[r.issuer],kinds[r.counterparty],r.deliver.resource,r.reward.resource].join('/'));
    const breakdown = Object.fromEntries([...routes].map(([k,a]) => [k,{
      count:a.length, people:new Set(a.map(({r}) => r.counterparty)).size,
      harvest:a.reduce((q,{r}) => q+r.deliver.qty,0), reward:a.reduce((q,{r}) => q+r.reward.qty,0),
      example:a[0],
    }]));
    console.log('AGREEMENTS',engine,JSON.stringify({observed:entries.length, accept:entries.filter(r=>r.counterparty).length,
      fulfilled:paid.length, breached:count('breached'), cancelled:count('cancelled'), active:count('active'), open:count('open'),
      locked:entries.filter(r=>r.reward.account).length, refunded:entries.filter(r=>r.reward.account&&['cancelled','breached'].includes(r.status)).length,
      visits:journeys.size, paid:byKind(paid.map(r=>({r}))), complete:byKind(complete),
      breakdown, pieces:Object.fromEntries(pieces)}));
  };
  return { line, summarize };
}

// 只处理 Rust 复跑进程实际写出的交割事件。全程约定计数及返场断言由原生 evidence 测试负责。
const kinds = Object.fromEntries(Object.entries(c.residents).map(([id,r])=>[id,r.settlement]));
const trace = evidence(kinds);
for await (const text of createInterface({input:createReadStream(process.argv[2]),crlfDelay:Infinity})) {
  trace.line(text);
}
trace.summarize('Rust');
