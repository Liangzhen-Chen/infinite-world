// 完成交易只计成交腿。随身粮入手时若全为新收，此后没有异源入账，才给卖出的粮标新。
// 首割后无燕麦入账的卖家只能交旧粮，其他来源和混批单列。
import assert from 'node:assert/strict';
import {createReadStream,readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {c} from './browser.mjs';
import {livelihood} from './livelihood.mjs';
const activity=new Map();
function note(id,fact){
  if(!activity.has(id))activity.set(id,new Set());
  activity.get(id).add(fact);
}
const food='res_oats';
const rural=id=>c.residents[id]?.settlement==='orgkind_village';
const fresh=new Map(),daily=[],deaths=[],focus=new Map();
const pairings=new Map(),receipts=new Map();
const availability=new Map(),posted=new Map();
let firstHarvest,ending;
const asks=new Map();
for await(const line of createInterface({input:createReadStream(process.argv[2])})){
  if(line.startsWith('{"minute":'))ending=JSON.parse(line);
  const i=line.indexOf(' ');
  if(i<0)continue;
  const tag=line.slice(0,i);
  if(!['ESTATE','EXCHANGE','CREDIT','FOCUS','HARVEST','TERMS','JOB'].includes(tag))continue;
  const x=JSON.parse(line.slice(i+1));
  if(tag==='FOCUS'){
    const {id,at,action,site,lots,market,offers,pantry}=x;
    const d=Math.floor(at/c.day);
    const k=id+' '+d;
    const r=focus.get(k)??{id,d,market,visits:0,seen:0,sites:new Set(),reasons:{},bids:0};
    r.sites.add(site);
    if(site===market)r.visits++;
    for(const [,give,,,,,,reason,cannot] of offers)if(give===food){
      r.seen++; const key=reason??cannot??'ok'; r.reasons[key]=(r.reasons[key]??0)+1;
    }
    r.lots=lots.filter(l=>l[0]===food||c.items[l[0]]?.medium);
    r.pantry=pantry.find(l=>l[0]===food);
    r.bids+=x.bids.filter(l=>l[0]===food).length;
    focus.set(k,r);continue;
  }
  if(!Array.isArray(x))continue;
  const [at,id]=x,d=Math.floor((at-1)/c.day);
  if(tag==='JOB')note(id,'job/'+x[5]);
  if(tag==='HARVEST')note(id,'draw/'+x[3]);
  const r=daily[d]??={d,asks:0,villageAsks:0,bids:0,traded:0,toTown:0,cut:0,proven:0,old:0,mixed:0,observed:{},offered:0,accepted:0};
  if(tag==='TERMS'){
    for(const [key,maker,buyer] of x[2]){
      const product=posted.get(key);
      if(!product||maker)continue;
      note(id,'buyer/'+product);
      if(!buyer)note(id,'deliverable/'+product);
    }
  }
  if(tag==='TERMS'&&!rural(id)){
    for(const [key,maker,buyer] of x[2]){
      if(!asks.has(key))continue;
      const reason=maker??buyer??'ready';
      r.observed[reason]=(r.observed[reason]??0)+1;
    }
  }
  if(tag==='ESTATE'){
    const res=fn=>x[2].filter(fn).reduce((n,l)=>n+l[3],0);
    const coin=l=>c.items[l[2]]?.medium,grain=l=>l[2]===food;
    const containers=l=>Object.keys(c.items[l[2]]?.fits??{}).length>0;
    const direct=l=>l[4]===null;
    const me=l=>l[0]===id;
    deaths.push({id,d,kind:c.residents[id].settlement,personal:res(l=>me(l)&&coin(l)),money:res(coin),
      familyCoin:res(l=>coin(l)&&!c.residents[l[0]]),grain:res(grain),personalGrain:res(l=>me(l)&&grain(l)),
      tools:res(containers),ownTools:res(l=>me(l)&&containers(l)),assets:res(l=>!coin(l)&&!grain(l)),
      canGive:res(direct),ownGive:res(l=>me(l)&&direct(l)),
      verified:x[2].reduce((n,l)=>n+l[5],0),personalVerified:x[2].reduce((n,l)=>n+(me(l)?l[5]:0),0),
      householdStored:res(l=>containers(l)&&!c.residents[l[0]]&&l[1]!==null),looseTools:res(l=>containers(l)&&l[6])});
    for(const [owner,,name,qty,reason] of x[2]){
      const k=[name,reason??'ready',owner===id?'self':c.residents[owner]?'kin':'house'].join('/');
      availability.set(k,(availability.get(k)??0)+qty);
    }
    console.log('ESTATE',JSON.stringify(x));
  }
  if(tag==='CREDIT'&&x[2]===food){
    const [,actor,,qty,balance,source]=x;
    receipts.set(actor,at);
    if(source.Field&&(balance===qty||fresh.has(actor)))fresh.set(actor,[at,source,balance]);
    else fresh.delete(actor);
  }
  if(tag==='HARVEST'&&x[3]===food){
    if(!firstHarvest)console.log('FIRST-HARVEST',JSON.stringify(x));
    firstHarvest??=at;
    r.cut+=x[4];
  }
  if(tag==='EXCHANGE'){
    const [,,op,,peer,give,q,want,n]=x;
    if(op==='offer.post'){
      note(id,'post/'+give+'/'+want);
      if(!c.items[want]?.medium)posted.set(x[3],want);
    }
    if(!c.items[give]?.medium&&!c.items[want]?.medium){
      if(op==='offer.post')note(id,'barterPost');
      if(op==='offer.accept'){note(id,'barter');note(peer,'barter');}
    }
    if(op==='offer.accept'){
      note(peer,'sold/'+give+'/'+want);
      note(id,'sold/'+want+'/'+give);
      if(c.items[give]?.medium)note(id,'earned');
      if(c.items[want]?.medium)note(peer,'earned');
    }
    if((op==='offer.post'||op==='offer.accept')&&(give===food||want===food)){
      const k=[op,give,want].join('/');
      pairings.set(k,(pairings.get(k)??0)+1);
    }
    if(op==='offer.post'){
      if(give===food){r.asks+=q;if(rural(id)){r.villageAsks+=q;r.offered++;asks.set(x[3],q);}}
      if(want===food)r.bids+=n;
    }
    if(op!=='offer.accept'||give!==food&&want!==food)continue;
    const [seller,buyer,qty]=give===food?[peer,id,q]:[id,peer,n];
    r.traded+=qty;
    if(rural(seller)&&!rural(buyer)){r.toTown+=qty;r.accepted++;}
    if(!firstHarvest||(receipts.get(seller)??0)<firstHarvest)r.old+=qty;
    else if(!fresh.has(seller))r.mixed+=qty;
    else{
      r.proven+=qty;
      console.log('FIELD-SALE',JSON.stringify([fresh.get(seller),x]));
    }
  }
}
const pure=JSON.parse(readFileSync(process.argv[3],'utf8').trim().split('\n').at(-1));
await livelihood(c,activity,deaths,food);
assert.equal(ending.digest,pure.digest);
console.log('FLOW-DIGEST',ending.digest);
console.log('LEGS',JSON.stringify(Object.fromEntries(pairings)));
console.log('HANDOVER',JSON.stringify(Object.fromEntries(availability)));
for(const r of focus.values())if(r.d>=25&&r.d<=75)console.log('HOME',JSON.stringify({...r,sites:[...r.sites]}));
for(const r of daily.filter(Boolean))console.log('MARKET',JSON.stringify(r));
for(const day of [30,70,71,90,116,140]){
  const rows=daily.filter(r=>r?.d<day);
  for(const [kind,people] of Map.groupBy(Object.values(c.residents),r=>r.settlement)){
    console.log('LIVING',day,kind,people.length-deaths.filter(r=>r.kind===kind&&r.d<day).length);
  }
  const totals=Object.fromEntries(['traded','toTown','cut','proven','old','mixed'].map(k=>[k,rows.reduce((n,r)=>n+r[k],0)]));
  assert.equal(totals.traded,totals.proven+totals.old+totals.mixed);
  console.log('TOTAL',day,JSON.stringify(totals));
}
for(const [kind,group] of Map.groupBy(deaths,r=>r.kind)){
  const most=Math.max(...group.map(r=>r.tools));
  console.log('MOST',JSON.stringify(group.filter(r=>r.tools===most)));
  for(const key of ['personal','money','familyCoin','grain','personalGrain','tools','ownTools','assets','canGive','ownGive','verified','personalVerified','householdStored','looseTools']){
    const a=group.map(r=>r[key]).sort((a,b)=>a-b);
    console.log('LOSS',kind,key,a.length,a.filter(x=>!x).length,a[0],a[a.length>>1],a.at(-1),a.reduce((n,x)=>n+x,0));
  }
}
