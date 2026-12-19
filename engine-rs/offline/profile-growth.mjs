// 诊断只读云端输出。纯计时不掺入剖析开销，按集日和普通日分别报告，不按墙钟设门禁。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const read=file=>{
  const lines=readFileSync(join(process.argv[2],file),'utf8').trim().split('\n');
  return {days:lines.filter(l=>l.startsWith('{"phase":')).map(l=>JSON.parse(l)),
    rows:lines.filter(l=>l.startsWith('COUNTY ')).map(l=>JSON.parse(l.slice(7))),
    save:JSON.parse(lines.at(-1))};
};
const pure=read('90.log'),profile=read('profile-90.log'),short=read('30.log');
assert.equal(pure.days.length,90);
assert.equal(profile.rows.length,pure.days.length);
assert.equal(pure.save.digest,profile.save.digest);
const days=pure.days.map((d,i)=>{
  const {counts,from,to,profile:{parts,size,projectionDetails,settlementDetails}}=profile.rows[i];
  assert.deepEqual([from,to,counts],[d.from,d.to,pure.rows[i].counts]);
  if(i<short.rows.length)assert.deepEqual(counts,short.rows[i].counts);
  assert.equal(size.groundLots,size.groundIndex);
  assert.ok(size.packedIndex<=size.groundLots);
  for(const key of ['byPlace','byMaker','until'])assert.equal(size[key],size.offers);
  const cost={};
  for(const [name,row] of Object.entries(parts))cost[name]=row.meanUs;
  // 投影分项嵌套在 Projection 里，不能再加进总时长。
  for(const [name,row] of Object.entries(projectionDetails)){
    assert.equal(row.calls,parts.Projection.calls);
    cost[name]=row.meanUs;
  }
  for(const [name,row] of Object.entries(settlementDetails)){
    cost[name]=row.meanUs;
    cost[name+'Ms']=row.us/1000;
  }
  const item={date:d.date,market:d.includesMarketOpen,seconds:d.seconds,personUs:d.microsecondsPerPersonDay,
    eventsAdded:counts.event_count,stowPlanned:counts.stow,stowSettled:counts.stow_settled,stowRefused:counts.stow_refused,
    ...cost,memoryPerDecision:parts.Memory.us/counts.decisions,rowsPerDecision:counts.local_rows/counts.decisions,
    marketDecisions:counts.at_market,projectionCalls:parts.Projection.calls,memoryCalls:parts.Memory.calls,
    decisions:counts.decisions,craftInterrupted:counts.craft_interrupted,...size};
  console.log('DAY',JSON.stringify(item));
  return item;
});
function report(label,rows){
  if(!rows.length)return;
  const mean=fn=>rows.reduce((s,r)=>s+fn(r),0)/rows.length;
  const mid=mean(r=>r.date);
  const moments={};
  for(const key of Object.keys(rows[0]).filter(k=>k!=='market'&&k!=='date')){
    const average=mean(r=>r[key]);
    const slope=mean(r=>(r.date-mid)*(r[key]-average))/mean(r=>(r.date-mid)**2);
    moments[key]={average,slope};
  }
  const peak=rows.reduce((a,b)=>a.seconds>b.seconds?a:b);
  console.log('WINDOW',JSON.stringify({label,count:rows.length,peak:peak.seconds,date:peak.date,
    over:rows.filter(d=>d.seconds>=0.3).map(r=>r.date),moments}));
}
for(const [label,sample] of [['all',days],['first30',days.slice(0,30)],['middle30',days.slice(30,60)],
  ['last30',days.slice(60)],['last60',days.slice(30)]]){
  report(label,sample);
  report(label+'-market',sample.filter(r=>r.market));
  report(label+'-ordinary',sample.filter(r=>!r.market));
}
console.log('SAVE',JSON.stringify({short:short.save,long:pure.save}));
