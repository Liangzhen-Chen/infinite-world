// 只读两个指定家庭。日推进、创世输入与 frozen-cloud 一致，最后一天截到指定分钟。
// 真账只在外层取证，未交给家庭自述或决策函数。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {advance,advanceRequest} from '../../server-plugin/kernel/scheduler.mjs';
import {activityOf} from '../../server-plugin/kernel/transaction.mjs';
import {fixedMultiply8} from '../../server-plugin/kernel/det-math.mjs';
import {accountsOf,isSpendable,lotSpot,physicalItemOf,inHand,isMedium} from '../../server-plugin/rules/economy/ledger.mjs';
import {householdDaily,householdOf,householdView,kinCourses,pantryOf} from '../../server-plugin/rules/economy/surplus.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';
import {placeOf} from '../../server-plugin/rules/place/zone.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
import {pieceRelief} from '../../server-plugin/rules/status/ingest.mjs';
import {perceivedAt8} from '../../server-plugin/rules/status/urge.mjs';
import {c,opening} from './browser.mjs';

const [resource,minutes,...subjects]=process.argv.slice(2);
const marks=new Set(minutes.split(',').map(Number)),end=Math.max(...marks);
assert.ok(subjects.length&&[...marks].every(t=>Number.isSafeInteger(t)&&t>c.at));
const original=await init(Router());
const {engine:e,state:s,logBook}=original;
const slots={place:0,lodge:opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]),species:0,origin:0};
assert.equal(s.genesis.worldSeed,JSON.parse(readFileSync('target/day0/manifest.json')).seed);
assert.ok(original.act({act:opening.act,slots}).ok);
assert.equal(s.clock.minute,c.at);
assert.deepEqual(Object.keys(s.minds).sort(),Object.keys(c.residents).sort());
const watching=new Set(subjects.flatMap(id=>householdOf(e,s,id).members));
const item=physicalItemOf(e,resource);
assert.ok(item&&subjects.every(id=>Object.hasOwn(s.minds,id)));
const log=row=>console.log(JSON.stringify(row,(_,v)=>typeof v==='bigint'?String(v):v));
const consumption=ruleValue(e.docData,'health','ingest').eventVerb;
const ceil=(x,y)=>(x+y-1n)/y;
function snapshot(id,at){
  const {house,members,goods,kin}=householdView(e,s,id,at);
  const {stock,days}=pantryOf(e,s,id,at);
  const others=kinCourses(e,s,id,at);
  const known=stock.get(resource)??0n;
  const sought=kin.reduce((n,k)=>n+BigInt(k.report?.want[resource]??0),0n);
  const cash=inHand(e,s,id).filter(a=>isMedium(e,a.resource)).map(a=>[a.resource,a.balance]);
  const courses=needCourses(e,s,id,at).flatMap(course=>{
    const piece=pieceRelief(e,s,id,item,course);
    if(piece<=0n)return [];
    const daily=householdDaily(others,course);
    const n=ceil(fixedMultiply8(daily,days),piece)||1n;
    const feel=perceivedAt8(e,s,id,course.row);
    const deficit=ceil(course.s,piece);
    return [{need:course.row.id,severity:course.s,feel,awake:course.awake,reserve:course.r,takes:course.takes,
      piece,daily,n,deficit,room:n-known-sought}];
  });
  const actual=[house,...members].filter(Boolean).flatMap(owner=>accountsOf(e,s,owner)
    .filter(a=>a.resource===resource&&a.balance>0n&&isSpendable(e,a.purpose))
    .map(a=>[owner,lotSpot(e,s,a.account),a.balance]));
  const current=activityOf(e,s,id);
  return {at,id,site:placeOf(e,s,id),pending:current?.effects[0].op,until:current?.due??s.minds[id].wake,
    known,house,home:goods?.[resource],kin:kin.map(k=>[k.id,k.report?.carried[resource],k.report?.medium,k.report?.needs]),
    actual,cash,sought,days,courses};
}
const watched={...e,advance:(...args)=>advance(watched,...args),agenda:{...e.agenda,decide(state,id,at){
  if(marks.delete(at))for(const who of subjects)log({kind:'checkpoint',...snapshot(who,at)});
  if(!watching.has(id))return e.agenda.decide(state,id,at);
  const before=snapshot(id,at);
  const seq=s.tradeOffers?.next??0;
  const result=e.agenda.decide(state,id,at);
  const a=activityOf(e,s,id);
  const listings=(s.tradeOffers?.offers??[]).filter(o=>o.seq>=seq).map(o=>[o.seq,o.give.resource,o.give.qty,o.want.resource,o.want.qty,o.expiresAtMinute]);
  log({kind:'decision',...before,op:a?.effects[0].op??'idle',due:a?.due??state.minds[id].wake,delta:(s.tradeOffers?.next??0)-seq,listings});
  return result;
}}};
while(s.clock.minute<end){
  const span=Math.min(c.day,end-s.clock.minute);
  const cursor=logBook.entries.length;
  const out=advanceRequest(watched,s,logBook,span);
  assert.ok(out.ok,out.code);
  assert.equal(out.advancedMinutes,span);
  for(const x of logBook.entries.slice(cursor)){
    if(x.verb!==consumption||x.ok===false||!watching.has(x.payload.subject)||x.payload.item!==item)continue;
    const {subject:id,at,qty,asked}=x.payload;
    log({kind:'meal',id,at,qty,asked});
  }
}
assert.equal(s.clock.minute,end);
if(marks.delete(end))for(const who of subjects)log({kind:'checkpoint',...snapshot(who,end)});
assert.equal(marks.size,0);
for(const id of subjects)log({kind:'end',...snapshot(id,end)});
