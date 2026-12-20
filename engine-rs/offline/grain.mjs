// 与 cloud.mjs 同一县、同一开局，累计 JS 真实成交与死亡原因。
import assert from 'node:assert/strict';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {advance,advanceRequest} from '../../server-plugin/kernel/scheduler.mjs';
import {activityOf} from '../../server-plugin/kernel/transaction.mjs';
import {placeOf} from '../../server-plugin/rules/place/zone.mjs';
import {pantryOf,householdView} from '../../server-plugin/rules/economy/surplus.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
import {ASPECT,recallAll} from '../../server-plugin/rules/social/knowing.mjs';
import {openWorld,dead,townOf,logTap} from '../../tests/support/alive1-world.mjs';
import {parseAccount,takePairOfMaterial,stockTakeRule} from '../../server-plugin/rules/economy/ledger.mjs';
import {tradeRecords,stockTakeAvailable} from '../../tests/support/ledger-num.mjs';
import {conservationCheck} from '../../server-plugin/rules/economy/ledger-check.mjs';
import {c} from './browser.mjs';
import {offersStanding} from '../../server-plugin/rules/social/observer.mjs';
import {offersInView} from '../../server-plugin/rules/economy/offers.mjs';
import {livelihood as classify} from './livelihood.mjs';

const {g,residents}=await openWorld();
const {engine:e,state:s}=g;
assert.deepEqual(residents,Object.keys(c.residents).sort());
const kinds=Object.fromEntries(residents.map(id=>[id,e.registry.tables.get('org').rows[townOf(g,id)].orgKind]));
for(const k of new Set(Object.values(kinds))){
  const group=residents.filter(id=>kinds[id]===k);
  console.log(k,group.length,new Set(group.flatMap(id=>c.residents[id].body.household)).size);
}
const family=new Set(c.residents[process.argv[2]]?.body.household);
const watch=residents.filter(id=>c.residents[id].body.household.some(h=>family.has(h)));
const tap=logTap(g);
const balances=new Map(),fresh=new Set();
const losses={};
const fields=Object.values(c.sources).flat().filter(r=>r.product==='res_oats');
const stocks=()=>Object.fromEntries(fields.map(r=>[r.unit,Number(stockTakeAvailable(e,s,{unit:r.unit,stockResource:takePairOfMaterial(e,r.stock).stockResource,product:r.product}))]));
const take=stockTakeRule(e);
let seq=0,sold=0,received=0,harvest=0,delivered=0;
const livelihood=new Map(residents.map(id=>[id,{income:0,barter:0,harvest:0}]));
const products=new Map();
const activity=new Map(residents.map(id=>[id,new Set()]));
// 两条路径分别实跑。离线比较按人和分钟归并，不能用逐行错位来判分歧。
const lines=file=>createInterface({input:createReadStream(file)});
const key=(at,id)=>at+' '+id;
const focus=new Set(process.env.COUNTY_FOCUS?.split(','));
const rs=new Map(),detail=new Map(),estates=new Map(),deaths=new Set();
const column=([at,id,site,op,due,created,orders])=>[at,id,site,op,due,created,[...orders].sort()];
for await(const line of lines(process.argv[3])){
  if(line.startsWith('DECISION ')){
    const r=column(JSON.parse(line.slice(9)));
    rs.set(key(r[0],r[1]),r);
  }else if(line.startsWith('FOCUS ')){
    const r=JSON.parse(line.slice(6));
    detail.set(key(r.at,r.id),r);
  }
}
for await(const line of lines(process.argv[4])){
  if(line.startsWith('ESTATE ')){
    const [at,id]=JSON.parse(line.slice(7));
    estates.set(id,at);
  }else if(line.startsWith('{"minute":'))console.log('RUST-END',line);
}
assert.ok(rs.size>0);
let first,jsCount=0;
const rustCount=rs.size;
const encode=value=>JSON.stringify(value,(_,x)=>typeof x==='bigint'?String(x):x);
const matched=[],previous=new Map();
const difference=(at,id,actual,more={})=>{
  if(!first||at<first.at){
    const k=key(at,id);
    first={at,id,prior:previous.get(id),rust:rs.get(k),js:actual,detail:detail.get(k),...more};
  }
};
// 与 frozen-cloud 同一调度委托。只记录决定，不替换任何规则或交易。
const watched={...e,advance:(...args)=>advance(watched,...args),agenda:{...e.agenda,decide(state,id,at){
  const before=state.tradeOffers?.next??0;
  const facts=activity.get(id);
  if(facts&&offersStanding(e,state,id,at).some(o=>!c.items[o.want.resource]?.medium&&!facts.has('deliverable/'+o.want.resource))){
    for(const o of offersInView(e,state,id)){
      if(o.mine||o.counter||o.makerAway||o.makerCannot||c.items[o.want.resource]?.medium)continue;
      facts.add('buyer/'+o.want.resource);
      if(!o.cannot)facts.add('deliverable/'+o.want.resource);
    }
  }
  let result;
  try{result=e.agenda.decide(state,id,at);}
  catch(error){
    console.error('JS-DECISION-ERROR',at,id,placeOf(e,state,id),error);
    throw error;
  }
  const job=state.minds[id]?.job;
  if(job)facts?.add('job/'+job.want.resource);
  if(at>30*c.day)return result;
  const a=activityOf(e,state,id);
  const orders=recallAll(e,state,id,ASPECT.orders,at).flatMap(x=>Object.keys(x.fact.v));
  const offers=state.tradeOffers;
  const r=column([at,id,placeOf(e,state,id),a?.effects[0].op??'idle',
    a?.due??state.minds[id]?.wake??null,(offers?.next??0)-before,orders]);
  const k=key(at,id);
  jsCount++;
  if(JSON.stringify(rs.get(k))===JSON.stringify(r))matched.push(at);
  else if(!first||at<first.at)difference(at,id,r,{
    listed:offers?.offers.filter(o=>o.seq>=before),
    courses:needCourses(e,state,id,at).map(n=>[n.row.id,n.s]),
    kin:householdView(e,state,id,at).kin,
    stock:[...pantryOf(e,state,id,at).stock].map(([g,q])=>[g,String(q)])
  });
  if(focus.has(id)&&r[5])console.log('JS-POST',encode([r,offers.offers.filter(o=>o.seq>=before)]));
  previous.set(id,r);
  rs.delete(k);
  return result;
}}};
const units=new Set(fields.map(r=>r.unit));
const causes={};
for(let day=1;day<=140;day++){
  const out=advanceRequest(watched,s,g.logBook,c.day);
  if(day===30){
    for(const [at,id] of rs.values())difference(at,id,null);
    console.log('BRANCH',encode({rustCount,jsCount,same:matched.length,before:matched.filter(at=>!first||at<first.at).length,first}));
    rs.clear();
  }
  const transfers=[];
  assert.ok(out.ok,out.code);
  for(const {verb,payload:p} of tap()){
    if(verb===take.reason&&kinds[p.refs?.holder]){
      for(const l of p.legs)if(l.source===take.source)activity.get(p.refs.holder)?.add('draw/'+l.resource);
    }
    for(const leg of Array.isArray(p?.legs)?p.legs:[]){
      if(!leg.account)continue;
      const a=parseAccount(e,leg.account);
      if(a.resource!=='res_oats')continue;
      const prior=balances.get(leg.account)??0;
      const delta=Number(leg.delta);
      balances.set(leg.account,prior+delta);
      if(delta>0){
        if(verb===take.reason&&units.has(p.refs?.unit)&&(prior===0||fresh.has(leg.account)))fresh.add(leg.account);
        else fresh.delete(leg.account);
      }else if(verb==='verb_transfer'&&kinds[a.holder]){
        for(const l of p.legs)if(l.account&&Number(l.delta)>0){
          const peer=parseAccount(e,l.account).holder;
          if(peer!==a.holder&&kinds[peer])transfers.push([a.holder,peer,-delta,fresh.has(leg.account)]);
        }
      }
      if(watch.includes(a.holder)||family.has(a.holder))console.log('WATCH',day,verb,leg.account,delta,prior+delta);
    }
    if(verb===take.reason&&units.has(p.refs?.unit)&&kinds[p.refs.holder]){
      for(const l of p.legs)if(l.source===take.source&&l.resource==='res_oats'){
        harvest+=Number(l.qty);
        if(livelihood.has(p.refs.holder))livelihood.get(p.refs.holder).harvest+=Number(l.qty);
        console.log('HARVEST',day,p.refs.holder,p.refs.unit,l.qty);
      }
    }
    if(verb==='verb_entity_terminated'&&kinds[p.id]){
      deaths.add(p.id);
      const kind=kinds[p.id];
      losses[kind]=(losses[kind]??0)+1;
      causes[p.source]=(causes[p.source]??0)+1;
      console.log('JS-DEATH',day,p.id,p.source);
    }
  }
  for(const r of tradeRecords(e,s)){
    if(r.seq<seq)continue;
    assert.equal(r.seq,seq++);
    const exchange=r.legs.every(l=>!c.items[l.resource]?.medium);
    const key=r.legs.map(l=>l.resource).sort().join('/');
    products.set(key,(products.get(key)??0)+1);
    for(const id of r.parties){
      if(!livelihood.has(id))continue;
      const row=livelihood.get(id);
      if(exchange)row.barter++;
      for(const l of r.legs)if(l.giver!==id&&c.items[l.resource]?.medium)row.income+=Number(l.qty);
      if(row.barter)activity.get(id).add('barter');
      if(row.income)activity.get(id).add('earned');
      for(const l of r.legs)if(l.giver===id)activity.get(id).add('sold/'+l.resource+'/'+r.legs.find(t=>t.giver!==id).resource);
    }
    for(const l of r.legs)if(l.resource==='res_oats'){
      if(!sold)console.log('JS-FIRST-SALE',encode(r));
      sold+=l.qty;
      // 按账本顺序逐笔核对成交记录的双方和件数，再按转出批次判定是否纯新粮。
      const leg=transfers.shift();
      assert.deepEqual(leg?.slice(0,3),[l.giver,r.parties.find(id=>id!==l.giver),l.qty]);
      if(leg[3]){delivered+=l.qty;console.log('JS-FIELD-SALE',JSON.stringify(r));}
      if(r.parties.some(id=>watch.includes(id)))console.log('JS-DEAL',JSON.stringify(r));
      if(kinds[l.giver]==='orgkind_village'&&r.parties.some(id=>kinds[id]==='orgkind_town'))received+=l.qty;
    }
  }
  assert.equal(transfers.length,0);
  if(day%10===0||day===68||day===69||day===71||day>=115){
    assert.deepEqual(conservationCheck(e,s),[]);
    console.log(JSON.stringify({day,live:residents.filter(id=>!dead(g,id)).length,losses,causes,sold,received,harvest,delivered,stocks:stocks()}));
  }
}
for(const [kind,ids] of Map.groupBy(residents,id=>kinds[id]+'/'+(deaths.has(id)?'lost':'alive'))){
  const totals={people:ids.length};
  for(const key of ['income','barter','harvest'])totals[key]=ids.filter(id=>livelihood.get(id)[key]>0).length;
  console.log('JS-LIVELIHOOD',kind,JSON.stringify(totals));
}
console.log('JS-PAIRS',JSON.stringify(Object.fromEntries(products)));
await classify(c,activity,[...deaths].map(id=>({id})),'res_oats');
console.log('DEATH-COMPARE',JSON.stringify({rust:estates.size,js:deaths.size,
  onlyRust:[...estates].filter(([id])=>!deaths.has(id)),onlyJS:[...deaths].filter(id=>!estates.has(id))}));
