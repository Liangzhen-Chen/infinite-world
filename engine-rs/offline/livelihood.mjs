// 开局能力与整局真实交割分别取证。道路测量仅作反事实对照，不写入任何人的知情库。
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {fixedScale} from '../../server-plugin/kernel/det-math.mjs';
import {craftCost,hasTool,reachable} from '../../server-plugin/rules/item/craft.mjs';
import {skillValue} from '../../server-plugin/rules/skill/skill.mjs';
import {advanceCeiling} from '../../server-plugin/rules/place/resource-field.mjs';
import {knownPlaces} from '../../server-plugin/rules/social/observer.mjs';
import {canSupply} from '../../server-plugin/rules/act/work-mind.mjs';
import {lotSpot,isPiece,parseAccount} from '../../server-plugin/rules/economy/ledger.mjs';
import {tradable} from '../../server-plugin/rules/economy/offers.mjs';
import {goodsSpare} from '../../server-plugin/rules/economy/trade-mind.mjs';
import {pantryOf} from '../../server-plugin/rules/economy/surplus.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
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
  const groups=new Map(),families=new Map(),strata=new Map();
  const products=new Set(Object.values(c.sources).flat().filter(x=>!x.vessel).map(x=>x.product));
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
    const town=c.places[r.home??r.place].town;
    const stations=known.filter(p=>c.places[p]?.town===town&&c.places[p].tools.length&&walk(p));
    const pool=reachable(e,s,id),hand=pool.filter(a=>lotSpot(e,s,a.account)===null);
    const provides=new Set(),courses=needCourses(e,s,id,s.clock.minute);
    const pantry=pantryOf(e,s,id,s.clock.minute);
    const spare=[],bulk=pool.filter(l=>!isPiece(e,l.account));
    for(const name of new Set(bulk.map(l=>parseAccount(e,l.account).resource))){
      if(!name||!tradable(e,name))continue;
      const lots=bulk.filter(l=>parseAccount(e,l.account).resource===name);
      const total=lots.reduce((n,l)=>n+l.balance,0n);
      const available=pantry.spare(name)||goodsSpare(e,s,id,name,courses);
      const q=total<available?total:available;
      if(q<=0n)continue;
      spare.push([name,String(q),lots.map(l=>[parseAccount(e,l.account).holder,lotSpot(e,s,l.account),String(l.balance)])]);
      provides.add(name);
      count('spare/'+name);
    }
    for(const product of products){
      if(canSupply(e,s,id,product)){count('supply/'+product);provides.add(product);}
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
        for(const o of recipe.outputs)if(canSupply(e,s,id,o.resource))provides.add(o.resource);
      }
    }
    if(capable)count(acts.has('earned')?'craftWithIncome':'craftNoIncome');
    const buyers=[...provides].filter(r=>acts.has('buyer/'+r));
    const ready=buyers.filter(r=>acts.has('deliverable/'+r));
    const home=r.body.household[0]??id;
    const other=spare.filter(([name])=>name!==food).map(([name])=>name);
    const raw=[...products].filter(g=>provides.has(g)&&!Object.keys(c.items[g].supply[r.body.species]).length);
    const rawBuyers=raw.filter(g=>buyers.includes(g));
    const rawSales=raw.filter(g=>[...acts].some(a=>a.startsWith('sold/'+g+'/')));
    if(raw.length){
      count(rawBuyers.length?'sawRawBuyer':'noRawBuyer');
      if(raw.some(g=>ready.includes(g)))count('readyRaw');
      if(rawSales.length)count('soldRaw');
      if(raw.some(g=>acts.has('draw/'+g)))count('tookRaw');
    }
    const row={id,home,capable,spare,other,provides:[...provides],buyers,ready,rawBuyers,rawSales,lost:lost.has(id),acts:[...acts]};
    console.log('LIVELIHOOD',JSON.stringify(row));
    if(!families.has(home))families.set(home,[]);
    families.get(home).push(row);
    const tag=[group,capable?'craft':'noCraft',other.length?'spare':'noSpare',ready.length?'ready':buyers.length?'buyer':'none'].join('/');
    const z=strata.get(tag)??{people:0,income:0,job:0,barter:0,draw:0};
    z.people++;
    if(acts.has('earned'))z.income++;
    if(acts.has('barter'))z.barter++;
    if(row.acts.some(a=>a.startsWith('job/')))z.job++;
    if(acts.has('draw/'+food))z.draw++;
    strata.set(tag,z);
  }
  const households=new Map();
  for(const [home,rows] of families){
    const any=key=>rows.some(x=>x[key]?.length);
    const tag=[c.residents[rows[0].id].settlement,rows.some(x=>x.capable)?'craft':'noCraft',any('other')?'spare':'noSpare',any('buyers')?'buyer':'none'].join('/');
    const z=households.get(tag)??{homes:0,people:0,lost:0,allLost:0,income:0,barter:0,rawBuyer:0,rawSale:0};
    z.homes++;
    z.people+=rows.length;
    z.lost+=rows.filter(x=>x.lost).length;
    if(rows.every(x=>x.lost))z.allLost++;
    if(rows.some(x=>x.acts.includes('earned')))z.income++;
    if(rows.some(x=>x.acts.includes('barter')))z.barter++;
    if(any('rawBuyers'))z.rawBuyer++;
    if(any('rawSales'))z.rawSale++;
    households.set(tag,z);
  }
  for(const [group,data] of households)console.log('HOUSEHOLDS',group,JSON.stringify(data));
  for(const [group,data] of strata)console.log('STRATUM',group,JSON.stringify(data));
  for(const [group,data] of groups)console.log('LIVELIHOOD-GROUP',group,JSON.stringify(data));
}
