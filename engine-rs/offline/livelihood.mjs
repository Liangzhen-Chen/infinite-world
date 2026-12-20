// 开局能力与整局真实交割分别取证。道路测量仅作反事实对照，不写入任何人的知情库。
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {fixedScale} from '../../server-plugin/kernel/det-math.mjs';
import {craftCost,hasTool,reachable} from '../../server-plugin/rules/item/craft.mjs';
import {skillValue} from '../../server-plugin/rules/skill/skill.mjs';
import {advanceCeiling} from '../../server-plugin/rules/place/resource-field.mjs';
import {knownPlaces} from '../../server-plugin/rules/social/observer.mjs';
import {canSupply} from '../../server-plugin/rules/act/work-mind.mjs';
import {lotSpot} from '../../server-plugin/rules/economy/ledger.mjs';
import {walkMinutes} from '../../server-plugin/rules/travel/walk.mjs';
import {opening} from './browser.mjs';

export async function livelihood(c,activity,deaths,food){
  const game=await init(Router());
  const {engine:e,state:s}=game;
  const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
  const ready=game.act({act:opening.act,slots:{species:0,origin:0,place:0,lodge}});
  if(!ready.ok)throw Error(ready.code);
  const lost=new Set(deaths.map(d=>d.id));
  const fields=Object.keys(c.sources).filter(k=>c.sources[k].some(x=>x.product===food));
  const groups=new Map();
  for(const [id,r] of Object.entries(c.residents)){
    const group=r.settlement+'/'+(lost.has(id)?'lost':'alive');
    if(!groups.has(group))groups.set(group,{});
    const counts=groups.get(group);
    const count=k=>counts[k]=(counts[k]??0)+1;
    count('people');
    const acts=activity.get(id)??new Set();
    for(const fact of acts)count(fact);
    const known=knownPlaces(e,s,id,s.clock.minute);
    const walk=p=>{
      if(p===r.place)return true;
      try{return walkMinutes(e,s,id,p)>=0;}
      catch(err){
        if(['E-ACT-CAPACITY','E-ACT-PRECONDITION'].includes(err.code))return false;
        throw err;
      }
    };
    if(fields.some(p=>known.includes(p)))count('knowsField');
    if(fields.some(walk))count('routeToField');
    const home=c.places[r.home??r.place].town;
    const stations=known.filter(p=>c.places[p]?.town===home&&c.places[p].tools.length&&walk(p));
    const pool=reachable(e,s,id),hand=pool.filter(a=>lotSpot(e,s,a.account)===null);
    for(const product of new Set(Object.values(c.sources).flat().filter(x=>!x.vessel).map(x=>x.product))){
      if(canSupply(e,s,id,product))count('supply/'+product);
    }
    let capable=false;
    for(const [key,recipe] of Object.entries(c.recipes)){
      const value=skillValue(e,s,id,recipe.skill);
      if(!value.known)continue;
      const plan=craftCost(e,key,value.value,1);
      if(plan.minutes>advanceCeiling(e,'craft')||!plan.outputs.some(o=>o.expected>=fixedScale()))continue;
      count('yield/'+key);
      const tools=recipe.inputs.filter(g=>g.every(o=>!o.consumed));
      const fits=(place,lots)=>tools.every(g=>g.some(o=>o.items.some(it=>hasTool(lots,c.places[place].tools,it,o.qty))));
      if(!fits(r.place,pool)&&!stations.some(p=>fits(p,hand)))continue;
      count('station/'+key);
      const used=recipe.inputs.filter(g=>g.every(o=>o.consumed));
      if(used.length&&used.every(g=>g.some(o=>o.items.some(it=>hasTool(pool,[],it,o.qty)))))count('stock/'+key);
      if(recipe.outputs.some(o=>canSupply(e,s,id,o.resource))){
        count('supplyOutput/'+key);
        capable=true;
      }
    }
    if(capable)count(acts.has('earned')?'craftWithIncome':'craftNoIncome');
    if(lost.has(id))console.log('LIVELIHOOD',JSON.stringify([id,capable,[...acts]]));
  }
  for(const [group,data] of groups)console.log('LIVELIHOOD-GROUP',group,JSON.stringify(data));
}
