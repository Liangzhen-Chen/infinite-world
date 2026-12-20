// 由 JS 真实写者给出逐日地块和逐档技能读数。Rust 用同一份开局独立推进后对照。
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {readPath} from '../../server-plugin/kernel/storage.mjs';
import {admitProposal,runTransaction} from '../../server-plugin/kernel/transaction.mjs';
import {dim} from '../../server-plugin/kernel/dimensions.mjs';
import {workInputs} from '../../server-plugin/rules/body/work.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';
import {fixedUnits} from '../../server-plugin/kernel/det-math.mjs';
import {growthTick} from '../../server-plugin/rules/place/regrowth.mjs';
import {advanceCeiling,drawHere,drawnAt,heapAvailable,sourceHere} from '../../server-plugin/rules/place/resource-field.mjs';
import {atHand} from '../../server-plugin/rules/place/reach.mjs';
import {accountsOf,stockTakeRule,stockTakeAvailable,postStockTake,takePairOfMaterial,lotSpot} from '../../server-plugin/rules/economy/ledger.mjs';
import {conservationCheck} from '../../server-plugin/rules/economy/ledger-check.mjs';
import {yearLengthDays} from '../../server-plugin/rules/time_env/calendar.mjs';
import {addStatus,setSeverity,stageFloors8} from '../../server-plugin/rules/status/status.mjs';
import {skillValue} from '../../server-plugin/rules/skill/skill.mjs';
import {craftCost} from '../../server-plugin/rules/item/craft.mjs';
import {pickDirection,putDirection} from '../../server-plugin/rules/act/work-mind.mjs';
import {resolveIntent} from '../../server-plugin/rules/act/resolve.mjs';
import {c,opening} from './browser.mjs';

const js=await init(Router());
const {engine:e,state:s}=js;
const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
const ok=r=>assert.equal(r.ok,true,JSON.stringify(r,(_,v)=>typeof v==='bigint'?String(v):v));
ok(js.act({act:opening.act,slots:{species:0,origin:0,place:0,lodge}}));
const tx=f=>ok(runTransaction(e,s,f));
const {seller,buyer,recipe,home}=JSON.parse(readFileSync('target/day0/order.json'));
const cost=(id,name,n)=>craftCost(e,name,skillValue(e,s,id,c.recipes[name].skill).value,n);
const limit=advanceCeiling(e,'craft');
assert.equal(limit,advanceCeiling(e,'take'));
const house=c.residents[seller].body.household.find(h=>c.residents[buyer].body.household.includes(h));
const material=c.recipes[recipe].inputs.flat().find(o=>o.consumed);
const raw=accountsOf(e,s,house).find(l=>l.balance>0n&&material.items.includes(c.items[l.resource]?.item));
const sum=()=>accountsOf(e,s,house).filter(l=>l.resource===raw.resource).reduce((n,l)=>n+l.balance,0n);
const initial=sum();
const act=(op,dir)=>Object.keys(c.actions).find(a=>{
  const p=c.effects[c.actions[a].effects.success[0].family].outputs[0];
  return p.op===op&&(!dir||p.paramsRX.direction===dir);
});
const move=(actor,to)=>ok(js.submitProposal({effects:[{op:'move',subject:actor,to}]}));
const pick=qty=>ok(js.submitProposal({effects:[{op:'stow',actor:seller,direction:pickDirection(e),account:raw.account,qty}]}));
pick(1);
const held=accountsOf(e,s,seller).find(l=>l.resource===raw.resource&&lotSpot(e,s,l.account)===null&&l.balance>0n);
const outsider=Object.values(c.residents).flatMap(r=>r.body.household).find(h=>!c.residents[seller].body.household.includes(h));
const put={actor:seller,act:act('stow',putDirection(e)),numbers:{qty:1}};
const give=to=>resolveIntent(e,s,{...put,targets:{goods:raw.resource,...(to?{to}:{})}});
const back=give(house);
ok(back);
assert.equal(back.proposal.effects[0].to,house);
assert.equal(give(outsider).ok,false);
assert.equal(give().proposal.effects[0].to,undefined);
assert.throws(()=>admitProposal(e,s,{effects:[{...back.proposal.effects[0],to:outsider}]},seller),{code:'E-ACT-PRECONDITION'});
assert.equal(sum(),initial-1n);
assert.equal(back.proposal.effects[0].account,held.account);
admitProposal(e,s,back.proposal,seller);
ok(js.submitProposal({effects:[back.proposal.effects[0]]}));
assert.equal(sum(),initial);
assert.equal(readPath(s,e.P.minds_wake(buyer)),s.clock.minute);
const food=atHand(e,s,buyer).find(a=>accountsOf(e,s,house).some(l=>l.account===a&&l.resource===raw.resource&&l.balance>0n));
assert.ok(food);
const meal={effects:[{op:'ingest',actor:buyer,account:food,qty:1}]};
admitProposal(e,s,meal,buyer);


// 从同一户取足料到装有固定工具的作坊，只让工时成为拒因。
let batches=1;
while(cost(seller,recipe,batches).minutes<=limit)batches++;
pick(batches*material.qty);
const tools=c.recipes[recipe].inputs.filter(g=>g.every(x=>!x.consumed));
const station=Object.keys(c.places).find(k=>c.places[k].town===c.places[home].town&&c.places[k].anchor&&
  tools.every(g=>g.some(x=>x.items.some(i=>c.places[k].tools.includes(i)))));
move(seller,station);
const craft=n=>({actor:seller,op:'craft',recipe,batches:n,maxMinutes:limit});
const admit=effect=>admitProposal(e,s,{effects:[effect]},effect.actor);
admit(craft(1));
assert.throws(()=>admit(craft(batches)),error=>error.fields?.reason==='why_too_long');
const [point,[src]]=Object.entries(c.sources).find(([k,rows])=>rows[0]&&!rows[0].vessel&&BigInt(rows[0].qty)>0n&&c.places[k].anchor);
const method=Object.keys(c.parameters.methods).find(k=>c.parameters.methods[k].kinds.includes(src.kind));
move(seller,point);
const take=effortMinutes=>({actor:seller,op:'take',place:point,stock:src.stock,method,effortMinutes,maxMinutes:limit});
admit(take(limit));
assert.throws(()=>admit(take(limit+1)),error=>error.fields?.reason==='why_outing_too_long');
const beforeMeal=sum();
ok(js.submitProposal(meal));
assert.equal(sum(),beforeMeal-1n);
console.log('JS-HOUSE',seller,buyer,house,raw.resource,'shared, consumed, unauthorized refused');
console.log('JS-WORK',limit,recipe,cost(seller,recipe,batches).minutes,point,method,'limits enforced');

// 选初始有技能的同一人，逐条跨过真实表的每道状态阈值，再解除该状态。
const skills=[];
for(const skill of Object.keys(c.learning.skills)){
  const entry=Object.entries(c.residents).filter(([,r])=>r.body.skills[skill]?.stored>0)
    .sort((a,b)=>b[1].body.skills[skill].stored-a[1].body.skills[skill].stored)[0];
  // 即使开局没人练过这门技能，零分也必须逐档核对折算前的能力系数。
  const [id,{body}]=entry??[seller,c.residents[seller]];
  const weights={capabilityWeights:dim(e,null,'skill',skill,'capabilityWeights').value,attrWeights:{}};
  const read=()=>{
    const score=skillValue(e,s,id,skill);
    assert.ok(score.known);
    const costs=Object.entries(c.recipes).filter(([,r])=>r.skill===skill).map(([key])=>{
      const plan=craftCost(e,key,score.value,1);
      return {key,minutes:plan.minutes,fail:Number(plan.failRate),spilled:plan.outputs.map(o=>o.spilled)};
    });
    const f=workInputs(e,s,id,weights).capabilityFactor;
    assert.ok(f.known);
    const factor=Number(fixedUnits(Math.max(ruleValue(e.docData,'skill','bodyFloor'),f.value)));
    return {value:Number(fixedUnits(score.value)),factor,costs};
  };
  const set=(status,n)=>tx(t=>{
    if(!s.statuses?.[id]?.[status])addStatus(e,s,id,status,status,t,s.clock.minute);
    setSeverity(e,s,id,status,BigInt(n),t);
  });
  for(const {status} of body.needs)set(status,0);
  const base=read();
  const rows=[];
  for(const {status,lethal} of body.needs){
    for(const floor of stageFloors8(e,s,status)){
      if(floor<=0n||lethal!==null&&Number(floor)>=lethal)continue;
      set(status,floor);
      rows.push({status,level:Number(floor),...read()});
    }
    set(status,0);
    assert.deepEqual(read(),base);
  }
  skills.push({id,skill,base,rows});
}
assert.ok(skills.some(x=>x.rows.some(r=>r.value<x.base.value)));
console.log('JS-SKILL',skills.length,'skills',skills.reduce((n,x)=>n+x.rows.length,0),'stage comparisons');
for(const {id,skill,base,rows} of skills.filter(x=>x.base.value>0)){
  console.log('JS-STATUS',id,skill,JSON.stringify({base,penalized:rows.filter(r=>r.value<base.value)}));
}

// 从野地取走部分整单位再多取一件，同时观测枯竭地块、未动过的地块和跨冬的田。
const plots=Object.entries(c.regrowth.plots);
const wild=plots.filter(([,p])=>!p.crop);
const cases=[];
const observe=(s,unit,p)=>{
  const pair=takePairOfMaterial(e,p.stock);
  const stock={unit,stockResource:pair.stockResource,product:pair.product};
  return {stock,available:()=>Number(stockTakeAvailable(e,s,stock))};
};
const run=(unit,p,qty,days)=>{
  const s=structuredClone(openingState);
  const tx=f=>ok(runTransaction(e,s,f));
  const {stock,available}=observe(s,unit,p);
  const remove=n=>tx(t=>postStockTake(e,s,{...stock,holder:seller,qty:n,reason:stockTakeRule(e).reason},t));
  if(qty)remove(qty);
  const rows=[];
  let mature=0,previous;
  for(let d=1;d<=days;d++){
    tx(t=>growthTick(e,s,t,d*c.day));
    const progress=readPath(s,e.P.growth(unit));
    const remaining=available();
    const ripe=progress.stage==='ripe'&&previous!=='ripe';
    if(ripe)mature++;
    previous=progress.stage;
    const harvest=ripe&&mature===1?Math.min(remaining,p.ratio+1):0;
    rows.push({progress,remaining,harvest});
    if(harvest)remove(harvest);
    if(!p.crop&&qty===p.ratio&&remaining===p.cap*p.ratio)break;
  }
  if(p.crop)assert.equal(mature,2);
  else if(qty===p.cap*p.ratio)assert.equal(available(),0);
  else assert.ok(available()>p.cap*p.ratio-qty);
  console.log('JS-GROWTH',unit,rows.length,qty,mature,available(),rows.findIndex(x=>x.progress.stage==='ripe')+1);
  assert.deepEqual(conservationCheck(e,s),[]);
  cases.push({unit,qty,rows});
};
const year=Math.ceil(yearLengthDays(e));
// 每个地块独立，钩子会更新所有地块，因此从同一份开局分别推进。
const [field,crop]=plots.find(([,p])=>p.crop&&p.cap>0);
const [forest,tree]=wild.find(([,p])=>p.cap>2);
const openingState=structuredClone(s);
run(field,crop,0,year*2);
assert.deepEqual(conservationCheck(e,s),[]);
for(const qty of [Math.floor(tree.cap/2)*tree.ratio+1,tree.cap*tree.ratio]){
  run(forest,tree,qty,year*3);
}
// 只取走一个存量单位，按全年最小正增量推导宽松观测上界，到补足即停。
const positive=Math.min(...Object.values(tree.daily).filter(x=>x>0));
run(forest,tree,tree.ratio,year*Math.ceil(tree.cap*tree.scale/((tree.cap-1)*positive)));
const ripeDay=cases[0].rows.findIndex(x=>x.progress.stage==='ripe')+1;
const [access,rows]=Object.entries(c.sources).find(([site,list])=>site===field&&c.places[site].anchor&&list.some(r=>r.unit===field&&r.stock===crop.stock));
const grain=rows.find(r=>r.unit===field&&r.stock===crop.stock);
const reaper=Object.keys(c.parameters.methods).find(k=>c.parameters.methods[k].kinds.includes(grain.kind));
move(seller,access);
const seen=drawnAt(e,s,access).find(d=>d.stock===crop.stock);
const visible=()=>Number(heapAvailable(e,s,access,seen));
const plan=()=>drawHere(e,s,seller,access,seen);
assert.equal(visible(),0);
assert.equal(plan(),null);
for(let d=1;d<=ripeDay;d++)tx(t=>growthTick(e,s,t,d*c.day));
const full=visible();
assert.equal(full,crop.cap*crop.ratio);
const offered=plan();
assert.ok(offered.qty>0&&offered.minutes<=limit);
assert.equal(offered.effect.maxMinutes,limit);
admit(offered.effect);
const cut={op:'take',actor:seller,place:access,stock:crop.stock,method:reaper,effortMinutes:1,maxMinutes:limit};
admit(cut);
const pocket=()=>accountsOf(e,s,seller).filter(l=>l.resource===grain.product&&lotSpot(e,s,l.account)===null)
  .reduce((n,l)=>n+Number(l.balance),0);
const previous=pocket();
ok(js.submitProposal({effects:[cut]}));
const collected=pocket()-previous;
assert.ok(collected>0);
assert.equal(visible(),full-collected);
assert.throws(()=>sourceHere(e,s,seller,access,crop.stock),{code:'E-ACT-PRECONDITION'});
const harvested=accountsOf(e,s,seller).find(l=>l.resource===grain.product&&lotSpot(e,s,l.account)===null&&l.balance>0n);
const bite={op:'ingest',actor:seller,account:harvested.account,qty:1};
admit(bite);
ok(js.submitProposal({effects:[bite]}));
assert.equal(pocket(),previous+collected-1);
assert.equal(visible(),full-collected);
assert.deepEqual(conservationCheck(e,s),[]);
console.log('JS-REAP',access,crop.stock,full,collected,visible(),'autonomous offer',offered.qty,offered.minutes);
writeFileSync('target/day0/parity.json',JSON.stringify({ripeDay,access,reaper,collected,skills,cases,limit,point,stock:src.stock,method,station,recipe,batches,house,outsider,resource:raw.resource}));
