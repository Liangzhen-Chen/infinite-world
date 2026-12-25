// 诊断只读云端输出。纯计时不掺入剖析开销，按集日和普通日分别报告，不按墙钟设门禁。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {cpus} from 'node:os';

const read=file=>{
  const lines=readFileSync(join(process.argv[2],file),'utf8').trim().split('\n');
  return {days:lines.filter(l=>l.startsWith('{"phase":')).map(l=>JSON.parse(l)),
    census:lines.filter(l=>l.startsWith('{"census":')).map(l=>JSON.parse(l)).at(-1),
    pickups:lines.filter(l=>l.startsWith('PICKUP ')).map(l=>JSON.parse(l.slice(7))),
    rows:lines.filter(l=>l.startsWith('COUNTY ')).map(l=>JSON.parse(l.slice(7))),
    save:JSON.parse(lines.at(-1))};
};
const pure=read('90.log'),profile=read('profile-90.log'),short=read('30.log');
assert.equal(pure.days.length,90);
assert.equal(profile.rows.length,pure.days.length);
assert.equal(pure.save.digest,profile.save.digest);
// 同一人的开工前拒绝与在途结算分开记。每笔同时核对地面扣量、随身增量和余量。
const starts=new Set(),outcomes={declined:0,refused:0,received:0,qty:0};
for(const p of profile.pickups){
  assert.equal(p.before-p.after,p.received,JSON.stringify(p));
  if(p.opening){
    const key=JSON.stringify([p.minute,p.actor,p.owner,p.key]);
    assert.ok(!starts.has(key),key);
    starts.add(key);
    assert.ok(p.reason&&p.next>p.minute,JSON.stringify(p));
    outcomes.declined++;
  }else if(p.reason)outcomes.refused++;
  else outcomes.received++;
  const qty=p.opening?p.asked:Math.min(p.before,p.asked);
  if(p.reason==='why_no_container')assert.ok(p.room!==null&&p.room<qty,JSON.stringify(p));
  assert.equal(p.received,p.reason?0:qty,JSON.stringify(p));
  outcomes.qty+=p.received;
}
console.log('PICKUPS',JSON.stringify(outcomes));
const days=pure.days.map((d,i)=>{
  const {counts,from,to,profile:{parts,size,projectionDetails,settlementDetails}}=profile.rows[i];
  assert.deepEqual([from,to,counts],[d.from,d.to,pure.rows[i].counts]);
  if(i<short.rows.length)assert.deepEqual(counts,short.rows[i].counts);
  assert.equal(size.groundLots,size.groundIndex);
  assert.ok(size.packedIndex<=size.groundLots);
  assert.equal(size.staleGoods,0);
  assert.equal(size.stalePacked,0);
  for(const key of ['byPlace','byMaker','until'])assert.equal(size[key],size.offers);
  const cost={};
  for(const [name,row] of Object.entries(parts))cost[name]=row.meanUs;
  // 投影分项嵌套在 Projection 里，不能再加进总时长。
  for(const [name,row] of Object.entries(projectionDetails)){
    // 四项在首次读取时计时；overlay 可新建 Belief，调用数不等于 Projection。
    if(['Household','Packing','Skills','Draws'].includes(name)){
      assert.ok(Number.isSafeInteger(row.calls)&&row.calls>=0);
      cost[name+'Calls']=row.calls;
      cost[name+'Ms']=row.us/1000;
    }else assert.equal(row.calls,parts.Projection.calls);
    cost[name]=row.meanUs;
  }
  for(const [name,row] of Object.entries(settlementDetails)){
    cost[name]=row.meanUs;
    cost[name+'Ms']=row.us/1000;
  }
  const item={date:d.date,market:d.includesMarketOpen,seconds:d.seconds,personUs:d.microsecondsPerPersonDay,
    eventsAdded:counts.event_count,stowPlanned:counts.stow,stowSettled:counts.stow_settled,stowRefused:counts.stow_refused,
    pickDeclined:counts.pick_declined,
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

// 与 90 日复用同一窗口统计，死亡后没有行动的日子单列，防止把停活动误读作提速。
const longRun=read('140.log');
const timeline=longRun.days.map((d,i)=>{
  const {counts,from,to}=longRun.rows[i];
  assert.deepEqual([from,to],[d.from,d.to]);
  if(i<pure.rows.length)assert.deepEqual(counts,pure.rows[i].counts);
  return {date:d.date,seconds:d.seconds,decisions:counts.decisions};
});
report('all140',timeline);
const firstLoss=longRun.census.firstDeath?.at??Infinity;
const full=timeline.filter((_,i)=>longRun.days[i].to<firstLoss);
report('full roster',full);
report('full roster from 31',full.slice(30));
report('first 65 full days',full.slice(0,65));
report('days 31–65 full',full.slice(30,65));
for(const [name,rows] of [['90',pure.days],['140',longRun.days]]){
  for(const [first,last] of [[1,70],[31,60],[31,70],[71,rows.length],[31,69],[70,rows.length],[31,rows.length]]){
    const sample=rows.slice(first-1,last).map(({date,seconds,includesMarketOpen})=>({date,seconds,market:includesMarketOpen}));
    report(name+' days '+first+'–'+last,sample);
    report(name+' market '+first+'–'+last,sample.filter(d=>d.market));
  }
}
report('withDecisions140',timeline.filter(x=>x.decisions>0));
const last=longRun.rows.findLast(row=>row.last);
const lastChoice=longRun.rows.findLast(row=>row.counts.decisions>0);
console.log('ACTIVITY',JSON.stringify({lastCompleted:last?.last,
  lastDecisionWindow:lastChoice&&[lastChoice.from,lastChoice.to],lastCount:lastChoice?.counts.decisions}));

// 单县常规推进上限与十万人规划的人日预算分别列出，剖析不计入墙钟样本。
// A-133（承亮圳12-22 22:12与12-25 A-130）阶段性异机标定：EPYC 7763维持0.42秒；8573C/8370C/9V74
// 近60轮在origin/master与零漂移PR上实测0.301–0.336秒误红，取0.38秒；其余机型0.30秒。
// 退场：Phase 2A-3多线程落地后统一重标。
const cpu=cpus()[0]?.model??'';
const ceiling=/EPYC 7763/i.test(cpu)?0.42:/8573C|8370C|9V74/i.test(cpu)?0.38:0.30;
for(const {days} of [short,pure,longRun]){
  for(let i=0;i+30<=days.length;i+=30){
    const full=days.slice(i,i+30);
    const mean=full.reduce((a,b)=>a+b.seconds,0)/full.length;
    const us=mean*1e6/full[0].people;
    console.log('FULL-ROSTER',JSON.stringify({days:days.length,first:i+1,last:i+30,mean,personDayUs:us,cpu,ceiling,blueprintUs:[80,105],
      overBlueprint:us>105,peak:Math.max(...full.map(d=>d.seconds))}));
    assert.ok(mean<ceiling,`regular county day mean=${mean}s ceiling=${ceiling}s cpu=${cpu}`);
  }
}
