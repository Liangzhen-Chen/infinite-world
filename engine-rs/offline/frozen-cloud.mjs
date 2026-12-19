// 南京离线对照。沿用冻结调度器、原有规则与事务。只在每次真实 decide 返回后读取活动、记忆和单据。
import assert from 'node:assert/strict';
import {readFileSync,appendFileSync,statSync} from 'node:fs';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {advance,advanceRequest} from '../../server-plugin/kernel/scheduler.mjs';
import {activityOf} from '../../server-plugin/kernel/transaction.mjs';
import {ASPECT,recallAll} from '../../server-plugin/rules/social/knowing.mjs';
import {placeOf} from '../../server-plugin/rules/place/zone.mjs';
import {marketOf} from '../../server-plugin/rules/economy/surplus.mjs';
import {c,opening} from './browser.mjs';

const [mode,arg,...rest]=process.argv.slice(2);
const days=Number(arg);
assert.ok(!rest.length && ['--through-day','--days'].includes(mode) && Number.isSafeInteger(days) && days>0);
const manifest=JSON.parse(readFileSync('target/day0/manifest.json'));
const js=await init(Router());
const {engine:e,state:s,logBook}=js;
const slots={place:0,lodge:opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]),species:0,origin:0};
assert.equal(s.genesis.worldSeed,manifest.seed);
// 与 county.mjs 一致，init 只建世界。创建角色的动作给居民配物并调用 openMinds。
const created=js.act({act:opening.act,slots});
assert.ok(created.ok,created.code);
const residents=Object.keys(c.residents).sort();
assert.ok(residents.length>0);
assert.deepEqual(Object.keys(s.minds).sort(),residents);
for(const id of residents)assert.equal(s.minds[id].since,c.residents[id].since);
assert.equal(s.clock.minute,c.at);
assert.equal(c.at,0);
const market=c.parameters.market;
const people=Object.keys(s.minds).length+1;
const log=row=>console.log(JSON.stringify(row));
log({node:process.version,residents:residents.length,manifest,slots,people,market,mode,days,at:c.at,minutesPerDay:c.day});
let day,trace,seen,readEntry;
const started=new Map();
const path=process.env.COUNTY_TRACE;
const count=(table,k)=>{table[k]=(table[k]??0)+1;};
// 首次挂单与首次成交才建立各自的账簿。初始序号与冻结 bookOf / logOf 一致。
const empty=Object.freeze({next:0,offers:[]});
const next=()=>(s.tradeOffers??empty).next;
const book=()=>(s.tradeOffers??empty).offers;
const trades=()=>(s.tradeLog??empty).next;
// 只替换外层调度回调，委托给原装配的闭包，保留同一状态、日志、处理次序和全部写者。
const watched={...e,advance:(...args)=>advance(watched,...args),agenda:{...e.agenda,decide(state,id,at){
  for(;readEntry<logBook.entries.length;readEntry++){
    const x=logBook.entries[readEntry];
    if(x.actor&&x.ok===false)day.rejections.push([at,x.actor,x.code,started.get(x.actor)]);
  }
  const prior=book(),seq=next();
  const result=e.agenda.decide(state,id,at);
  day.decisions++;
  seen.add(id);
  const a=activityOf(e,state,id);
  const op=a?.effects[0].op??'idle';
  if(a)assert.equal(a.start,at);
  count(day.actions,op);
  const site=placeOf(e,state,id);
  if(site!==null&&site===marketOf(e,state,id))day.atMarket++;
  const orders=recallAll(e,state,id,ASPECT.orders,at).flatMap(x=>Object.keys(x.fact.v));
  if(orders.length)day.withOrders++;
  for(const k of orders)count(day.orders,k);
  if(state.minds[id]?.job)day.withJob++;
  if(prior!==book()){
    const now=new Map(book().map(o=>[o.id,o]));
    for(const o of prior){
      const live=now.get(o.id);
      if(live?.expiresAtMinute>o.expiresAtMinute)day.renew++;
      if(!live&&state.tradeOffersClosed?.[o.id]?.status==='filled')day.accept++;
    }
    for(const o of book())if(o.seq>=seq){
      if(o.replyTo===null){day.post++;count(day.wanted,o.want.resource);}
      else day.counter++;
    }
  }
  const row=[at,id,site,op,a?.due??state.minds[id]?.wake??null,next()-seq,orders];
  const effect=a?.effects[0];
  if(a)started.set(id,[at,a.due,effect]);
  else started.delete(id);
  if(op==='take'){
    const src=c.sources[effect.place].find(x=>x.stock===effect.stock);
    count(day.draws,src.product);
    if(src.vessel)day.takeVessel++;else day.takeSolid++;
  }
  trace.push(JSON.stringify([...row,effect]));
  if((op==='take'||op==='craft')&&!day.first[op])day.first[op]=row;
  return result;
}}};
for(let date=0;date<days+Number(mode==='--through-day');date++){
  const from=s.clock.minute,seq=next(),sales=trades();
  seen=new Set();
  trace=[];
  readEntry=logBook.entries.length;
  day={date,rejections:[],takeVessel:0,takeSolid:0,draws:{},from,decisions:0,atMarket:0,withOrders:0,withJob:0,actions:{},post:0,counter:0,renew:0,accept:0,wanted:{},orders:{},first:{}};
  const start=performance.now();
  const out=advanceRequest(watched,s,logBook,c.day);
  const seconds=(performance.now()-start)/1000;
  assert.ok(out.ok,out.code);
  assert.equal(out.advancedMinutes,c.day);
  assert.equal(s.clock.minute,from+c.day);
  day.work=day.actions.take??0;
  day.craft=day.actions.craft??0;
  assert.equal(day.work,day.takeVessel+day.takeSolid);
  assert.equal(day.decisions,Object.values(day.actions).reduce((sum,n)=>sum+n,0));
  assert.equal(trace.length,day.decisions);
  assert.equal(next()-seq,day.post+day.counter);
  assert.equal(trades()-sales,day.accept);
  if(date===0){
    assert.deepEqual([...seen].sort(),residents);
    assert.ok(trace.length>0&&day.decisions>(day.actions.idle??0));
  }
  if(path&&trace.length){
    appendFileSync(path,trace.join('\n')+'\n',{flag:date===0?'wx':'a'});
    assert.ok(statSync(path).size>0);
  }
  log({...day,to:s.clock.minute,covered:seen.size,traceRows:trace.length,offerSeq:next(),tradeSeq:trades(),seconds});
}
