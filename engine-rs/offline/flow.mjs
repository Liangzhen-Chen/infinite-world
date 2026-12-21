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
// 按原单号对账，按发单人及两个货种追踪下一次报价。续期不计新单。
const listings=new Map(),lastPair=new Map(),drafts=new Map(),traffic=[];
const deferred=new Map();
function marketFlow(tag,x,d){
  const [at,id,op,key]=x;
  const day=traffic[d]??={day:d+1,own:0,private:0,public:0,rows:{},posts:{},accepts:{}};
  const add=(map,k)=>{map[k]=(map[k]??0)+1;};
  if(tag==='TERMS'){
    day.own+=x[3];day.private+=x[4];day.public+=x[2].length;
    for(const [k,maker,buyer] of x[2]){
      const row=listings.get(k);
      if(!row)continue;
      add(day.rows,row.pair);
      row.views++;
      if(!maker&&!buyer)row.ready++;
      if(maker)row.blocked++;
    }
  }else if(tag==='NEED-BID'){
    drafts.set([id,op,key].join('/'),x);
  }else if(tag==='EXCHANGE'){
    const [,,,,,give,q,want,n,,until]=x;
    const pair=give+'/'+want;
    const old=listings.get(key);
    if(op==='offer.post'){
      add(day.posts,pair);
      const k=id+'/'+pair,prev=lastPair.get(k),basis=drafts.get(k);
      const same=prev?.n===n;
      const live=prev?.end===at&&prev.reason==='offer.cancel';
      const row={id,key,pair,at,until,end:until,q,n,reason:'expired',views:0,ready:0,blocked:0,renews:0,
        replace:live,same:live&&same,identical:live&&same&&prev.q===q,
        basis:basis?.[0]===at&&basis[8]===n&&basis[9]===q?basis:null};
      listings.set(key,row);lastPair.set(k,row);
    }else if(op==='offer.accept')add(day.accepts,pair);
    if(!old) return;
    if(op==='offer.renew'){old.end=x[5];old.renews++;}
    else{old.end=at;old.reason=op;}
  }
}
function printTraffic(){
  for(const [pair,makers] of deferred)console.log('DEFERRED-BID',pair,JSON.stringify({
    makers:makers.size,decisions:[...makers.values()].reduce((n,times)=>n+times.size,0)
  }));
  for(const row of listings.values()){
    if(row.end>ending.minute){row.reason='open';row.end=ending.minute;}
  }
  const summary=rows=>{
    const count=f=>rows.filter(f).length;
    const sum=f=>rows.reduce((s,r)=>s+f(r),0);
    const minutes=rows.map(r=>r.end-r.at).sort((a,b)=>a-b);
    return {posts:rows.length,makers:new Set(rows.map(r=>r.id)).size,renew:sum(r=>r.renews),
      replaced:count(r=>r.replace),sameWantQty:count(r=>r.same),sameBoth:count(r=>r.identical),
      expired:count(r=>r.reason==='expired'),open:count(r=>r.reason==='open'),away:count(r=>r.reason==='offer.away'),
      cancel:count(r=>r.reason==='offer.cancel'),taken:count(r=>r.reason==='offer.accept'),
      originalMinutes:sum(r=>r.until-r.at),minutes:sum(r=>r.end-r.at),median:minutes[minutes.length>>1],
      views:sum(r=>r.views),makerBlocked:sum(r=>r.blocked),bothReady:sum(r=>r.ready),notSeen:count(r=>!r.views),
      personal:count(r=>r.basis&&r.basis[5]>0&&r.basis[5]>=(r.basis[6]??0)),
      withKin:count(r=>r.basis&&r.basis[7]>r.basis[5]),withStock:count(r=>r.basis?.[12]>0),
      reference:count(r=>r.basis&&r.basis[11]!==null),alsoSought:count(r=>r.basis?.[13]>0)};
  };
  for(const [pair,rows] of Map.groupBy(listings.values(),r=>r.pair)){
    console.log('PAIR-FLOW',pair,JSON.stringify(summary(rows)));
    const [a,b]=pair.split('/');
    if(c.items[a]?.medium||c.items[b]?.medium)continue;
    for(const [id,group] of [...Map.groupBy(rows,r=>r.id)].sort((a,b)=>b[1].length-a[1].length))
      console.log('MAKER-FLOW',pair,id,JSON.stringify(summary(group)));
  }
  for(const day of traffic.filter(Boolean)){
    assert.equal(day.public,Object.values(day.rows).reduce((n,x)=>n+x,0));
    console.log('QUOTE-DAY',JSON.stringify(day));
  }
}
for await(const line of createInterface({input:createReadStream(process.argv[2])})){
  if(line.startsWith('{"minute":'))ending=JSON.parse(line);
  const i=line.indexOf(' ');
  if(i<0)continue;
  const tag=line.slice(0,i);
  if(tag==='DEFERRED-BID'){
    // 正忙时未发出的报价按人、分钟、货对去重。下一次决定会重新核对。
    const [at,id,pay,want]=JSON.parse(line.slice(i+1)),pair=pay+'/'+want;
    if(!deferred.has(pair))deferred.set(pair,new Map());
    const makers=deferred.get(pair);
    if(!makers.has(id))makers.set(id,new Set());
    makers.get(id).add(at);
    continue;
  }
  if(!['ESTATE','EXCHANGE','CREDIT','FOCUS','HARVEST','TERMS','JOB','NEED-BID'].includes(tag))continue;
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
  if(tag==='TERMS'||tag==='EXCHANGE'||tag==='NEED-BID')marketFlow(tag,x,d);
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
const lines=readFileSync(process.argv[3],'utf8').trim().split('\n');
const pure=JSON.parse(lines.at(-1));
for(const line of lines.filter(s=>s.startsWith('COUNTY '))){
  const {from,counts}=JSON.parse(line.slice(7)),day=traffic[from/c.day];
  assert.equal(day?day.public+day.private+day.own:0,counts.local_rows,`local rows after ${from}`);
}
printTraffic();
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
