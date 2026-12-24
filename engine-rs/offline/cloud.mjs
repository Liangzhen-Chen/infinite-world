// 李白安排云机执行。每段只计一次真实 release 进程 RPC，存读和输出在推进计时之外。
import assert from 'node:assert/strict';
import {mkdtempSync,statSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connect} from '../bridge.mjs';
import {c,opening} from './browser.mjs';

const [mode,arg,...extra]=process.argv.slice(2);
const days=Number(arg);
assert.ok(!extra.length && Number.isSafeInteger(days) && days>0 && ['--through-day','--days'].includes(mode));
const calendar=mode==='--through-day';
const root=mkdtempSync(join(tmpdir(),'county-cloud-'));
process.env.COUNTY_METRICS='1';
// 轨迹按既有关注者的同户展开，保留家属各自的主观库存。
if(process.env.COUNTY_TRACE&&process.env.COUNTY_FOCUS){
  const focus=process.env.COUNTY_FOCUS.split(',');
  const family=new Set(focus.flatMap(id=>c.residents[id]?.body.household??[]));
  const kin=Object.keys(c.residents).filter(id=>!c.residents[id].body.household.length||c.residents[id].body.household.some(h=>family.has(h)));
  process.env.COUNTY_FOCUS=[...new Set([...focus,...kin])].join(',');
}
const rpc=connect(root);
const ok=r=>{assert.equal(r.result,'ok',JSON.stringify({code:r.code,facts:r.facts,elapsed:r.advancedMinutes}));return r;};
const act=async body=>ok(await rpc.call('act',{route:'menu',body:{payload:'act',...body}}));
const view=async()=>ok(await rpc.call('snapshot',{route:'menu',body:{payload:'ui',command:'view'}}));
const people=Object.keys(c.residents).length+1;
const log=row=>console.log(JSON.stringify(row));
try{
  await rpc.call('createSession',{});
  const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
  const slots={place:0,lodge,species:0,origin:0};
  await act({act:opening.act,slots});
  const manifest=JSON.parse(readFileSync('target/day0/manifest.json'));
  const market=c.parameters.market;
  log({manifest,root,slots,people,market,mode,days,at:c.at,minutesPerDay:c.day});
  const path=join(root,'county','0.json');
  const read=()=>{
    const pack=JSON.parse(readFileSync(path));
    return JSON.parse(pack.shards[pack.manifest.shardDigests.state]);
  };
  // 取样按运行参数给出的日界。存档在 RPC 计时之外，不回读、不推进时间。
  const sampleDays=new Set(process.env.COUNTY_CENSUS?.split(',').map(Number));
  const replayDay=Math.min(...sampleDays);

  let minute=c.at;
  const elapsedDays=[];
  async function advance(minutes,phase){
    const from=minute;
    const start=performance.now();
    const result=await rpc.call('step',{minutes});
    const elapsed=performance.now()-start;
    assert.equal(ok(result).advancedMinutes,minutes);
    minute+=minutes;
    if(phase==='day')elapsedDays.push(elapsed/1000);
    const date=Math.floor(from/c.day);
    const open=date*c.day+market.openMinute;
    log({phase,date,from,to:minute,minutes,people,
      includesMarketOpen:date>=market.periodDays && date%market.periodDays===0 && open>=from && open<minute,
      seconds:elapsed/1000,microsecondsPerPersonDay:elapsed*1000*c.day/(people*minutes)});
  }
  if(calendar) {
    assert.equal(Math.floor(minute/c.day),0);
    await advance(c.day-minute,'opening');
  }
  for(let i=1;i<=days;i++){
    await advance(c.day,'day');
    if(sampleDays.has(i)){
      await act({save:'save',saveSlot:0});
      census(read(),i);
      if(i===replayDay)await act({save:'save',saveSlot:1});
    }
  }
  assert.equal(minute,calendar?(days+1)*c.day:c.at+days*c.day);
  const before=await view();
  assert.equal(before.now.minute,minute);
  const start=performance.now();
  const saved=await act({save:'save',saveSlot:0});
  const written=performance.now();
  const bytes=statSync(path).size;
  const load=performance.now();
  const loaded=await act({save:'load',saveSlot:0});
  const end=performance.now();
  assert.deepEqual(saved.save,loaded.save);
  assert.deepEqual(before,await view());
  const pack=JSON.parse(readFileSync(path));
  const state=JSON.parse(pack.shards[pack.manifest.shardDigests.state]);
  const routes=JSON.parse(readFileSync(new URL('../../world/rules/tables/economy/ledger.json',import.meta.url))).rows
    .find(row=>row.key==='externalMarkets').value;
  const locals=[...Object.keys(c.residents),before.self.subject];
  const manifestIds=[...locals,...routes.flatMap(r=>r.party.map(p=>p.id))];
  assert.equal(new Set(manifestIds).size,manifestIds.length);
  const visitors=[];
  const period=market.periodDays*c.day;
  for(const route of routes){
    const first=Math.ceil((Math.floor(c.at/c.day)+route.journeyDays)/market.periodDays)*market.periodDays*c.day;
    assert.ok(first>=c.day);
    for(const {id} of route.party){
      assert.ok(!locals.includes(id)&&!visitors.includes(id));
      if(minute<first){assert.ok(!Object.hasOwn(state.actors,id));continue;}
      // 缺装或体能不足的首达顺延到下一集日，此前名下不得有任何实物。
      if(!Object.hasOwn(state.actors,id)){assert.ok(!Object.hasOwn(state.ledger.goods,id));continue;}
      visitors.push(id);
      const v=state.actors[id].visit;
      assert.ok(v.first>=first&&v.first%period===0);
      assert.ok(v.entered>=v.first&&v.entered<=minute);
      if(v.departed!==null){
        assert.ok(v.departed>=v.entered&&v.departed<=minute);
        assert.equal(state.actors[id].site,route.gate);
        assert.ok(!Object.hasOwn(state.ledger.goods,id));
      }
    }
  }
  assert.equal(locals.length,people);
  assert.equal(new Set(locals).size,locals.length);
  for(const id of locals)assert.equal(state.actors[id].visit,undefined);
  assert.deepEqual(Object.keys(state.actors).sort(),[...locals,...visitors].sort());
  assert.ok(state.inputs.length<=c.day+1 && state.events.length<=c.day);
  const {live,lost,causes}=census(state,days);
  const plots=Object.entries(c.regrowth.plots).map(([unit,p])=>({
    unit,stock:p.stock,progress:state.fields.plots[unit],remaining:state.ledger.reserves[unit][p.stock],
    credited:state.ledger.regrowth[c.regrowth.flow.source]?.[unit]??0,capacity:p.cap*p.ratio
  }));
  const peak=Math.max(...elapsedDays);
  const windows=[];
  for(let i=0;i<days;i+=30){
    const slice=elapsedDays.slice(i,i+30);
    windows.push({from:i+1,through:i+slice.length,mean:slice.reduce((a,b)=>a+b)/slice.length,peak:Math.max(...slice)});
  }
  log({days,peak,peakDay:elapsedDays.indexOf(peak)+1,windows,alive:live,lost,causes,seatLost:state.actors[before.self.subject].lost,flow:c.regrowth.flow,plots});
  log({minute,saveMs:written-start,loadMs:end-load,bytes,inputs:state.inputs.length,events:state.events.length,
    offset:state.offset,offerSeq:state.offer_seq,digest:pack.manifest.shardDigests.state,viewMatches:true});
} finally {rpc.close();}

// 只数原始居民。存活、仍有自主权、正在行动、已安排下次醒来与达到致死阈值各自独立计数。
function census(state,day){
  const residents=Object.entries(state.actors).filter(([id])=>Object.hasOwn(c.residents,id));
  const live=residents.filter(([,a])=>!a.lost);
  const active=live.filter(([,a])=>a.autonomous!==null&&!a.body.needs.some(n=>n.lethal!==null&&n.severity>=n.lethal));
  const deaths=residents.filter(([,a])=>a.lost).map(([id,a])=>{
    assert.ok(state.abandoned.includes(id+'@'+a.settled));
    return {id,at:a.settled,place:a.site,cause:a.body.needs.filter(n=>n.lethal!==null&&n.severity>=n.lethal).map(n=>n.status)};
  }).sort((a,b)=>a.at-b.at);
  const causes={};
  for(const death of deaths){
    const cause=death.cause.sort().join('+');
    assert.ok(cause);
    causes[cause]=(causes[cause]??0)+1;
  }
  const symptoms={},foods=new Set();
  for(const [,a] of residents){
    for(const n of a.body.needs){
      if(n.lethal===null)continue;
      const stats=symptoms[n.status]??={present:0,lethal:0,aliveWithStatus:0};
      if(n.severity>0){stats.present++;if(!a.lost)stats.aliveWithStatus++;}
      if(n.severity>=n.lethal)stats.lethal++;
      if(n.overflow!==null)continue;
      for(const upstream of a.body.needs.filter(x=>x.overflow===n.id)){
        for(const [key,item] of Object.entries(c.items)){
          if(item.supply[a.body.species]?.[upstream.id]>0)foods.add(key);
        }
      }
    }
  }
  const food={},remaining={},initial={},restricted={};
  const classes={};
  const owners=new Map();
  for(const [id,a] of live){
    const kind=c.residents[id].settlement;
    owners.set(id,kind+'-personal');
    for(const h of a.body.household)owners.set(h,kind+'-family');
  }
  for(const l of c.inventory)if(l.spendable&&foods.has(l.resource))initial[l.resource]=(initial[l.resource]??0)+Number(l.qty);
  for(const [owner,row] of Object.entries(state.ledger.goods)){
    for(const l of Object.values(row)){
      if(!foods.has(l.resource))continue;
      const site=l.place??state.actors[owner]?.site??owner;
      const classification=l.spendable?(owners.get(owner)??(state.abandoned.includes(owner)?'abandoned':'other')):l.purpose;
      const group=classes[l.resource]??={};
      group[classification]=(group[classification]??0)+Number(l.qty);
      if(!l.spendable){
        const locked=restricted[l.resource]??={};
        const row=locked[l.purpose]??={};
        row[site]=(row[site]??0)+Number(l.qty);
        continue;
      }
      remaining[l.resource]=(remaining[l.resource]??0)+Number(l.qty);
      const totals=food[l.resource]??={};
      totals[site]=(totals[site]??0)+Number(l.qty);
    }
  }
  const source={};
  for(const [point,list] of Object.entries(c.sources))for(const r of list){
    if(!foods.has(r.product))continue;
    const plot=source[r.unit]??={stock:r.stock,product:r.product,pieces:state.ledger.reserves[r.unit][r.stock],
      credited:state.ledger.regrowth[c.regrowth.flow.source]?.[r.unit]??0,points:[]};
    plot.points.push(point);
  }
  const byKind={};
  for(const [id,a] of residents){
    const kind=c.residents[id].settlement;
    const totals=byKind[kind]??={live:0,lost:0};
    totals[a.lost?'lost':'live']++;
  }
  log({stocksAtDay:day,classes});
  const estates=state.abandoned.filter(owner=>Object.hasOwn(state.ledger.goods,owner));
  const empty=estates.filter(owner=>!Object.keys(state.ledger.goods[owner]).length);
  assert.deepEqual(empty,[]);
  log({estatesAtDay:day,registered:state.abandoned.length,holding:estates.length,empty:empty.length});
  log({census:day,byKind,live:live.length,lost:deaths.length,active:active.length,busy:active.filter(([,a])=>a.activity!==null).length,
    scheduled:active.filter(([,a])=>a.wake!==null).length,causes,firstDeath:deaths[0],lastDeath:deaths.at(-1),symptoms,initial,remaining,food,restricted,source});
  return {live:live.length,lost:deaths.length,causes};
}
