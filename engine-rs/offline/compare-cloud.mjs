// 仅读取李白保存的南京日志，不启动引擎。计时和逐决策跟踪应分别采集。
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../../server-plugin/kernel/storage.mjs';
import assert from 'node:assert/strict';
const [rust,js,history,...extra]=process.argv.slice(2);
assert.ok(rust&&js&&!extra.length,'node offline/compare-cloud.mjs rust.log frozen.log [baseline.log]');
function rows(path){
  const result={periods:new Map(),counts:new Map()};
  for(const raw of readFileSync(path,'utf8').split(/\r?\n/)){
    const counted=raw.startsWith('COUNTY ');
    if(!counted&&!raw.startsWith('{'))continue;
    const row=JSON.parse(counted?raw.slice('COUNTY '.length):raw);
    if(row.manifest)result.header=row;
    else if(row.from!==undefined){
      const table=counted?result.counts:result.periods;
      assert.ok(!table.has(row.from),'重复区间');
      table.set(row.from,row);
    }
  }
  assert.ok(result.header&&result.periods.size);
  assert.equal(result.periods.size,result.header.days+Number(result.header.mode==='--through-day'));
  return result;
}
const current=rows(rust),frozen=rows(js),prior=history&&rows(history);
const {header:h}=current;
for(const source of [frozen,prior].filter(Boolean)){
  const b=source.header;
  assert.equal(b.manifest.seed,h.manifest.seed);
  if(b.manifest.stateDigest!==h.manifest.stateDigest){
    // 南京首版没有导出磨损、成长与整口体积投影。只从当前快照移除新增字段后验原始摘要，不能跳过开局比对。
    const bytes=readFileSync('target/day0/state.json');
    const hash=data=>createHash('sha256').update(data).digest('hex');
    assert.equal(hash(bytes),h.manifest.stateDigest);
    const day=JSON.parse(bytes);
    assert.ok(day.county.usage);
    assert.ok(day.county.growth);
    delete day.county.growth;
    for(const it of Object.values(day.county.items)){
      assert.ok(Object.hasOwn(it,'mass8')&&Object.hasOwn(it,'volumeParts'));
      delete it.mass8;
      delete it.volumeParts;
    }
    delete day.county.usage;
    assert.equal(hash(canonical(day)),b.manifest.stateDigest);
    console.error('verified legacy Day-0 without growth, usage and portion volumes',b.manifest.stateDigest);
  }
  if(b.manifest.worldDigest!==h.manifest.worldDigest)console.error('worldDigest 不同，核对两个检出的 world 文件字节',b.manifest.worldDigest,h.manifest.worldDigest);
  for(const key of ['slots','market','at','people','minutesPerDay'])assert.deepEqual(b[key],h[key]);
}
const totals=new Map();
const fields=['decisions','work','craft','post','renew','counter','accept'];
const sum=()=>Object.fromEntries(fields.map(k=>[k,0]));
const sums={rust:sum(),js:sum()},firstDelta={};
let offerSeq=0,tradeSeq=0;
assert.equal(current.counts.size,current.periods.size);
let over=0,peak=0,profileUs=0,county=0,local=0,wall=0;
for(const [from,row] of current.periods){
  const f=frozen.periods.get(from),before=prior?.periods.get(from);
  const {counts:c,profile:p,to}=current.counts.get(from);
  assert.equal(row.to,to);
  assert.equal(f.to,to);
  assert.equal(c.work,c.take_vessel+c.take_solid);
  assert.equal(c.alarm+c.due+c.heard,c.decisions);
  assert.equal(f.work,f.actions.take??0);
  assert.equal(f.craft,f.actions.craft??0);
  assert.equal(f.decisions,f.traceRows);
  assert.equal(f.decisions,Object.values(f.actions).reduce((a,b)=>a+b,0));
  assert.equal(f.offerSeq-offerSeq,f.post+f.counter);
  assert.equal(f.tradeSeq-tradeSeq,f.accept);
  offerSeq=f.offerSeq;
  tradeSeq=f.tradeSeq;
  assert.equal(c.decisions,c.walk+c.stow+c.sleep+c.ingest+c.ingest_stock+c.idle+c.work+c.craft);
  if(p){
    profileUs+=p.totalUs;
    for(const [k,v] of Object.entries(p.parts))totals.set(k,(totals.get(k)??0)+v.us);
  }
  if(row.seconds>=0.3)over++;
  peak=Math.max(peak,row.seconds);
  wall+=row.seconds;
  county+=c.county_rows;
  local+=c.local_rows;
  for(const k of fields){
    sums.rust[k]+=c[k];sums.js[k]+=f[k];
    if(c[k]!==f[k])firstDelta[k]??={date:row.date,rust:c[k],js:f[k]};
  }
  const pairs=Object.fromEntries(fields.map(k=>[k,[c[k],f[k]]]));
  console.log(JSON.stringify({date:row.date,market:row.includesMarketOpen,seconds:row.seconds,previousSeconds:before?.seconds,
    worn:c.worn,broken:c.broken,spilled:c.spilled,vessel:c.take_vessel,solid:c.take_solid,takePosted:c.take_posted,craftPosted:c.craft_posted,
    heard:c.heard,early:c.woke_early,due:c.due,alarm:c.alarm,county:c.county_rows,visible:c.local_rows,us:row.microsecondsPerPersonDay,rustThenJS:pairs,marketDecisions:[c.at_market,f.atMarket],
    withOrders:[c.with_orders,f.withOrders],withJob:[c.with_job,f.withJob],first:f.first,wanted:f.wanted}));
}
const parts=profileUs?Object.fromEntries([...totals].sort((a,b)=>b[1]-a[1]).map(([k,t])=>[k,t*100/profileUs])):null;
console.log(JSON.stringify({sums,firstDelta,over,peak,days:current.periods.size,meanUs:wall*1e6/current.periods.size/h.people,
  countyRowsOnSameDecisions:county,visibleRows:local,profilePct:parts,
  otherPct:parts?100-Object.values(parts).reduce((n,x)=>n+x,0):null}));
