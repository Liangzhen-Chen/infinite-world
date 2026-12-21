// 与 cloud.mjs 同一县、同一开局，累计 JS 真实成交与死亡原因。
import assert from 'node:assert/strict';
import {householdAudit} from './household-audit.mjs';
import {evidence} from './agreements.mjs';
import {slotPaths} from '../../server-plugin/kernel/save.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';
import {isPiece} from '../../server-plugin/rules/economy/ledger.mjs';
import {createReadStream,statSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {saveSlot,loadSlot,replay_apply} from '../../server-plugin/index.mjs';
import {testTempRoot,removeTempRoot} from '../../tests/support/temp-root.mjs';
import {advance,advanceRequest} from '../../server-plugin/kernel/scheduler.mjs';
import {activityOf} from '../../server-plugin/kernel/transaction.mjs';
import {placeOf} from '../../server-plugin/rules/place/zone.mjs';
import {pantryOf,householdView,householdOf} from '../../server-plugin/rules/economy/surplus.mjs';
import {lifeStageOf} from '../../server-plugin/rules/body/body.mjs';
import {materialNeeds,supplyStep} from '../../server-plugin/rules/act/work-mind.mjs';
import {lacksOf} from '../../server-plugin/rules/economy/trade-mind.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
import {ASPECT,recallAll} from '../../server-plugin/rules/social/knowing.mjs';
import {openWorld,dead,townOf,logTap,severity} from '../../tests/support/alive1-world.mjs';
import {parseAccount,takePairOfMaterial,stockTakeRule,vocabEntry} from '../../server-plugin/rules/economy/ledger.mjs';
import {tradeRecords,stockTakeAvailable,accountsOf} from '../../tests/support/ledger-num.mjs';
import {conservationCheck} from '../../server-plugin/rules/economy/ledger-check.mjs';
import {c} from './browser.mjs';
import {offersStanding} from '../../server-plugin/rules/social/observer.mjs';
import {offersInView} from '../../server-plugin/rules/economy/offers.mjs';
import {livelihood as classify} from './livelihood.mjs';

const saveRoot=testTempRoot('county-grain-');
const {g,residents}=await openWorld(saveRoot);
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
const postedPairs=new Map();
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
  }else if(line.startsWith('FOCUS ')||line.startsWith('BARTER-BASIS ')){
    const r=JSON.parse(line.slice(line.indexOf(' ')+1));
    detail.set(key(r.at,r.id),r);
  }
}
const native=evidence(kinds), js=evidence(kinds);
const primitive=ruleValue(e.docData,'economyLedger','primitiveReason');
const elapsed=[];
for await(const line of lines(process.argv[4])){
  native.line(line);
  if(line.startsWith('ESTATE ')){
    const [at,id]=JSON.parse(line.slice(7));
    estates.set(id,at);
  }else if(line.startsWith('{"minute":'))console.log('RUST-END',line);
}
native.summarize('Rust');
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
  if(at<=45*c.day)audit.before(state,id,at,first);
  const before=state.tradeOffers?.next??0;
  const facts=activity.get(id);
  if(facts&&offersStanding(e,state,id,at).some(o=>!c.items[o.want.resource]?.medium&&!facts.has('deliverable/'+o.want.resource))){
    for(const o of offersInView(e,state,id)){
      if(o.mine||o.counter||o.makerAway||o.makerCannot||c.items[o.want.resource]?.medium)continue;
      facts.add('buyer/'+o.want.resource);
      if(!o.cannot)facts.add('deliverable/'+o.want.resource);
    }
  }
  // 交割会把剩余授权归零。决定前按未结约的差额留证，不把销约当成采收。
  const commission=state.obligations?.rows.find(r=>r.status==='active'&&r.counterparty===id&&r.deliver.source);
  if(commission)js.progress(at,commission);
  let result;
  try{result=e.agenda.decide(state,id,at);}
  catch(error){
    console.error('JS-DECISION-ERROR',at,id,placeOf(e,state,id),error);
    throw error;
  }
  const job=state.minds[id]?.job;
  if(job)facts?.add('job/'+job.want.resource);
  if((state.tradeOffers?.next??0)>before)for(const o of state.tradeOffers.offers){
    if(o.seq<before||o.counterparty!==null)continue;
    if(at<=45*c.day)audit.post(o);
    const pair=o.give.resource+'/'+o.want.resource;
    postedPairs.set(pair,(postedPairs.get(pair)??0)+1);
  }
  if(state.obligations?.rows.some(r=>r.status==='active'&&r.counterparty===id)){
    const effect=activityOf(e,state,id)?.effects[0];
    if(effect)js.step(at,id,effect.op,effect.place);
  }
  if(at>30*c.day)return result;
  const a=activityOf(e,state,id);
  const orders=recallAll(e,state,id,ASPECT.orders,at).flatMap(x=>Object.keys(x.fact.v));
  const offers=state.tradeOffers;
  const r=column([at,id,placeOf(e,state,id),a?.effects[0].op??'idle',
    a?.due??state.minds[id]?.wake??null,(offers?.next??0)-before,orders]);
  const k=key(at,id);
  jsCount++;
  if(JSON.stringify(rs.get(k))===JSON.stringify(r))matched.push(at);
  else if(!first||at<first.at){
    // 决策后的只读快照。候选按本人记着的每处订单分别推算，不把多处订单合成一处。
    const courses=needCourses(e,state,id,at);
    const supply=recallAll(e,state,id,ASPECT.orders,at).map(({fact})=>{
      const materials=materialNeeds(e,state,id,fact.v,courses);
      return {order:fact.v,materials:[...materials],lacks:lacksOf(e,state,id,materials),
        next:supplyStep(e,state,id,fact.v,courses)};
    });
    difference(at,id,r,{
      supply,lots:accountsOf(e,state,id),stalls:recallAll(e,state,id,ASPECT.stall,at),
      listed:offers?.offers.filter(o=>o.seq>=before),
      courses:courses.map(n=>[n.row.id,n.s]),
      kin:householdView(e,state,id,at).kin,
      stock:[...pantryOf(e,state,id,at).stock].map(([g,q])=>[g,String(q)])
    });
  }
  if(focus.has(id)&&r[5])console.log('JS-POST',encode([r,offers.offers.filter(o=>o.seq>=before)]));
  previous.set(id,r);
  rs.delete(k);
  return result;
}}};
const units=new Set(fields.map(r=>r.unit));
const causes={};
// 与城乡长局验收同一开局年龄分组，按户内是否还有支付手段拆分缺盐人日。只记日末实账。
const adults=new Set(residents.filter(id=>vocabEntry(e,'life_stage',lifeStageOf(e,s,id)).adult===true));
const salt='res_salt';
const audit=householdAudit(e,s,c,residents,adults,focus,salt,encode);
const saltDays={};
for(let day=1;day<=140;day++){
  const start=performance.now();
  const out=advanceRequest(watched,s,g.logBook,c.day);
  elapsed.push(performance.now()-start);
  for(const r of s.obligations?.rows??[])js.agreement(r);
  if(day===30){
    for(const [at,id] of rs.values())difference(at,id,null);
    console.log('BRANCH',encode({rustCount,jsCount,same:matched.length,before:matched.filter(at=>!first||at<first.at).length,first}));
    audit.branch(first,detail);
    rs.clear();
  }
  const transfers=[],instances=[];
  assert.ok(out.ok,out.code);
  for(const {verb,payload:p} of tap()){
    if(verb===primitive&&p.legs?.length===2){
      const debit=p.legs.find(l=>l.account&&Number(l.delta)<0);
      if(debit&&isPiece(e,debit.account)){
        const from=parseAccount(e,debit.account);
        const to=parseAccount(e,p.legs.find(l=>l.account&&Number(l.delta)>0).account);
        assert.equal(from.key,to.key);
        if(kinds[from.holder]&&kinds[to.holder]&&from.holder!==to.holder)
          instances.push([day,from.holder,to.holder,from.key,from.resource]);
      }
    }
    if(verb===take.reason&&kinds[p.refs?.holder]){
      for(const l of p.legs)if(l.source===take.source)activity.get(p.refs.holder)?.add('draw/'+l.resource);
    }
    for(const leg of Array.isArray(p?.legs)?p.legs:[]){
      if(!leg.account)continue;
      const a=parseAccount(e,leg.account);
      if(day<=45)audit.flow(day,verb,a,leg.delta);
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
    if(day<=45)audit.trade(r);
    for(const l of r.legs){
      const i=instances.findIndex(([,from,to,,good])=>l.giver===from&&l.resource===good&&r.parties.includes(to));
      if(i>=0)js.piece(instances.splice(i,1)[0]);
    }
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
  assert.deepEqual(instances,[]);
  assert.deepEqual(conservationCheck(e,s),[]);
  if(day<=45)for(const id of residents){
    if(dead(g,id))continue;
    const {house,members}=householdOf(e,s,id);
    const goods=[house,...members].filter(Boolean).flatMap(h=>accountsOf(e,s,h));
    const cash=goods.some(a=>c.items[a.resource]?.medium&&a.balance>0);
    const key=[kinds[id],adults.has(id)?'adult':'child',cash?'cash':'empty'].join('/');
    const row=saltDays[key]??={days:0,lacking:0,withStock:0};
    row.days++;
    const lacking=severity(g,id,'status_salt_deficit')>=0.5;
    audit.close(day,id,goods,cash,lacking);
    if(lacking){
      row.lacking++;
      if(goods.some(a=>a.resource===salt&&a.balance>0))row.withStock++;
    }
  }
  if(day===45)audit.report();
  if(day===45)console.log('JS-SALT-DAYS',JSON.stringify(saltDays));
  if(day%10===0||day===68||day===69||day===71||day>=115){
    console.log(JSON.stringify({day,live:residents.filter(id=>!dead(g,id)).length,losses,causes,sold,received,harvest,delivered,stocks:stocks()}));
  }
}
for(const [kind,ids] of Map.groupBy(residents,id=>kinds[id]+'/'+(deaths.has(id)?'lost':'alive'))){
  const totals={people:ids.length};
  for(const key of ['income','barter','harvest'])totals[key]=ids.filter(id=>livelihood.get(id)[key]>0).length;
  console.log('JS-LIVELIHOOD',kind,JSON.stringify(totals));
}
console.log('JS-PAIRS',JSON.stringify(Object.fromEntries(products)));
console.log('JS-POST-PAIRS',JSON.stringify(Object.fromEntries(postedPairs)));
js.summarize('JS');
const windows=[];
for(let i=0;i<elapsed.length;i+=30){
  const w=elapsed.slice(i,i+30);
  windows.push([i+1,i+w.length,w.reduce((a,b)=>a+b)/w.length,Math.max(...w)]);
}
const saved=saveSlot(g,0);
const paths=slotPaths(e,0);
console.log('JS-WINDOWS',JSON.stringify({windows,stateBytes:statSync(paths.shard(saved.shardDigests.doc_state)).size}));
const restored=replay_apply(loadSlot(saved,{saveRoot}));
assert.equal(restored.saveDigest,saved.saveDigest);
assert.deepEqual(conservationCheck(restored.engine,restored.state),[]);
console.log('JS-ROUNDTRIP',restored.state.clock.minute,saved.saveDigest);
removeTempRoot(saveRoot);
await classify(c,activity,[...deaths].map(id=>({id})),'res_oats');
console.log('DEATH-COMPARE',JSON.stringify({rust:estates.size,js:deaths.size,
  onlyRust:[...estates].filter(([id])=>!deaths.has(id)),onlyJS:[...deaths].filter(id=>!estates.has(id))}));
