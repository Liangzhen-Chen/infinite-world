import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {c} from './browser.mjs';
const food='res_oats';
const rural=id=>c.residents[id]?.settlement==='orgkind_village';
const fresh=new Map(),daily=[],deaths=[],focus=new Map();
let estate;
const asks=new Map();
for await(const line of createInterface({input:createReadStream(process.argv[2])})){
  if(line.startsWith('ESTATE ')){estate=line.slice(7);continue;}
  const i=line.indexOf(' ');
  if(i<0)continue;
  const tag=line.slice(0,i);
  if(!['BALANCE','EXCHANGE','CREDIT','FOCUS','HARVEST','TERMS'].includes(tag))continue;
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
  const r=daily[d]??={d,asks:0,villageAsks:0,bids:0,traded:0,toTown:0,cut:0,proven:0,observed:{},offered:0,accepted:0};
  if(tag==='TERMS'&&!rural(id)){
    for(const [key,maker,buyer] of x[2]){
      if(!asks.has(key))continue;
      const reason=maker??buyer??'ready';
      r.observed[reason]=(r.observed[reason]??0)+1;
    }
  }
  if(tag==='BALANCE'&&estate===id&&c.residents[id]){
    const res=fn=>x[2].filter(fn).reduce((n,l)=>n+l[3],0);
    const coin=l=>c.items[l[2]]?.medium,grain=l=>l[2]===food;
    deaths.push({id,d,kind:c.residents[id]?.settlement,personal:res(l=>l[0]===id&&coin(l)),money:res(coin),familyCoin:res(l=>coin(l)&&!c.residents[l[0]]),grain:res(grain),personalGrain:res(l=>l[0]===id&&grain(l)),tools:res(l=>Object.keys(c.items[l[2]]?.fits??{}).length>0),assets:res(l=>!coin(l)&&!grain(l))});
    console.log('ESTATE',JSON.stringify(x));estate=null;
  }
  if(tag==='CREDIT'&&x[2]===food){
    const [,actor,,qty,balance,source]=x;
    if(source.Field&&(balance===qty||fresh.has(actor)))fresh.set(actor,[at,source,balance]);
    else fresh.delete(actor);
  }
  if(tag==='HARVEST'&&x[3]===food)r.cut+=x[4];
  if(tag==='EXCHANGE'){
    const [,,op,,peer,give,q,want,n]=x;
    if(op==='offer.post'){
      if(give===food){r.asks+=q;if(rural(id)){r.villageAsks+=q;r.offered++;asks.set(x[3],q);}}
      if(want===food)r.bids+=n;
    }
    if(op!=='offer.accept'||give!==food&&want!==food)continue;
    const [seller,buyer,qty]=give===food?[peer,id,q]:[id,peer,n];
    r.traded+=qty;
    if(rural(seller)&&!rural(buyer)){r.toTown+=qty;r.accepted++;}
    if(fresh.has(seller)){
      r.proven+=qty;
      console.log('FIELD-SALE',JSON.stringify([fresh.get(seller),x]));
    }
  }
}
for(const r of focus.values())if(r.d>=25&&r.d<=75)console.log('HOME',JSON.stringify({...r,sites:[...r.sites]}));
for(const r of daily.filter(Boolean))console.log('MARKET',JSON.stringify(r));
for(const day of [30,90,116,140]){
  const rows=daily.filter(r=>r?.d<day);
  const totals=Object.fromEntries(['traded','toTown','cut','proven'].map(k=>[k,rows.reduce((n,r)=>n+r[k],0)]));
  console.log('TOTAL',day,JSON.stringify(totals));
}
for(const [kind,group] of Map.groupBy(deaths,r=>r.kind)){
  for(const key of ['personal','money','familyCoin','grain','personalGrain','tools','assets']){
    const a=group.map(r=>r[key]).sort((a,b)=>a-b);
    console.log('LOSS',kind,key,a.length,a.filter(x=>!x).length,a[0],a[a.length>>1],a.at(-1),a.reduce((n,x)=>n+x,0));
  }
}
