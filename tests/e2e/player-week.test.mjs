import assert from 'node:assert/strict';
import test from 'node:test';
import { playerWeek } from '../../engine-rs/offline/player-week.mjs';

test('单席七天每天五次到集市，实做工、睡眠，报价按店货去重且开局见闻过期',async t=>{
  let first,last,most=0;
  const run=await playerWeek((view,c)=>{
    const rows=view.memory.records;
    const quotes=rows.filter(r=>r.kind==='price');
    most=Math.max(most,quotes.length);
    assert.equal(new Set(quotes.map(q=>JSON.stringify([q.place,q.merchant,q.item,q.currency,q.bid]))).size,quotes.length);
    first??=rows.find(r=>r.event?.type==='arrive');
    assert.ok(first);
    const expired=view.now.minute-first.at.minute>c.parameters.stability;
    assert.equal(rows.some(r=>r.id===first.id),!expired);
    last={rows,expired};
  });
  t.diagnostic('WEEK '+JSON.stringify({snapshots:run.snapshots,most,days:run.days.map(d=>[d.day,d.arrivals.filter(a=>a.open).length,
    d.job.qty,d.slept,d.records,d.viewBytes,d.saveBytes]),afterWeek:run.afterWeek}));
  assert.equal(run.days.length,7);
  assert.ok(run.days.every(d=>d.arrivals.length===5&&d.slept>0&&d.job.minutes>0&&d.job.qty>0));
  assert.ok(most>0,'未见过真实报价');
  assert.ok(last.expired);
  assert.ok(last.rows.some(r=>r.kind==='visit'&&r.place===run.market));
});
