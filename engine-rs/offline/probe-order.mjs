// 只读投影选出具备开工条件的住处，再经冻结 JS 的真实开局、挂单与 workStep 核实。
import {Router} from 'express';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {init} from '../../server-plugin/index.mjs';
import {runTransaction} from '../../server-plugin/kernel/transaction.mjs';
import {accountsOf,lotSpot,isSpendable,isLoose,isMedium,physicalItemOf} from '../../server-plugin/rules/economy/ledger.mjs';
import {intoHand,postOffer,tradable} from '../../server-plugin/rules/economy/offers.mjs';
import {inputGroups,outputRows,fixedToolsAt,hasTool} from '../../server-plugin/rules/item/craft.mjs';
import {resourceOfItem} from '../../server-plugin/rules/social/outfit.mjs';
import {placeOf,zoneAt} from '../../server-plugin/rules/place/zone.mjs';
import {householdOf} from '../../server-plugin/rules/economy/surplus.mjs';
import {workStep} from '../../server-plugin/rules/act/work-mind.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
import {c,opening} from './browser.mjs';
const {slots}=opening;
const candidates=[];
const stages={lodges:0,people:0,payers:0,materials:0,station:0,trade:0};
for(const [place,town] of slots.place.entries())for(const home of c.homes[town]){
  const lodge=slots.lodge.indexOf(home);
  if(lodge<0)continue;
  stages.lodges++;
  for(const [id,r] of Object.entries(c.residents).filter(([,r])=>r.place===home)){
    stages.people++;
    const goods=c.inventory.filter(l=>l.spendable&&BigInt(l.qty)>0n&&
      (l.owner===id&&l.place===null||l.place===home&&(l.owner===id||r.body.household.includes(l.owner))));
    const payment=goods.find(l=>c.items[l.resource]?.medium);
    if(!payment)continue;
    stages.payers++;
    const coin=payment.resource;
    for(const [recipe,rule] of Object.entries(c.recipes)){
      if(!rule.inputs.filter(g=>g.every(x=>x.consumed)).every(g=>g.some(x=>
        goods.some(l=>x.items.includes(c.items[l.resource]?.item)&&BigInt(l.qty)>=x.qty))))continue;
      stages.materials++;
      const fixed=Object.entries(c.places).filter(([k,p])=>c.places[home].town===p.town&&(k===home||p.landmark&&p.anchor))
        .find(([,p])=>rule.inputs.every(g=>g.some(x=>x.items.some(i=>!x.consumed&&p.tools.includes(i)||
          goods.some(l=>c.items[l.resource]?.item===i&&BigInt(l.qty)>=x.qty)))));
      if(!fixed)continue;
      stages.station++;
      for(const output of rule.outputs.filter(x=>c.items[x.resource]?.trade)){
        stages.trade++;
        candidates.push({id,home,place,lodge,station:fixed[0],recipe,coin,want:output.resource});
      }
    }
  }
}
console.log('ORDER sites',candidates.length,JSON.stringify(candidates.slice(0,2)));
console.log('ORDER lodging selection',stages);
assert.ok(stages.lodges&&stages.people&&stages.payers&&stages.materials);
// 从原版开局账户反查有料的住户。直接问设施和配方，不使用被核查的投影库存或工具表。
const original=await init(Router());
const {engine:e,state:s}=original;
const first=slots.place.findIndex(town=>c.homes[town].length);
assert.ok(original.act({act:opening.act,slots:{place:first,lodge:slots.lodge.indexOf(c.homes[slots.place[first]][0]),origin:0,species:0}}).ok);
function eligible(id,home){
  const {house}=householdOf(e,s,id);
  const held=[id,...(house?[house]:[])].flatMap(holder=>accountsOf(e,s,holder).filter(a=>{
    const spot=lotSpot(e,s,a.account);
    return a.balance>0n&&isSpendable(e,a.purpose)&&(spot===null?holder===id:zoneAt(e,s,spot)===home);
  }));
  if(!held.some(a=>isMedium(e,a.resource)))return [];
  const pool=held.map(a=>({item:physicalItemOf(e,a.resource),balance:a.balance}));
  return Object.keys(e.registry.tables.get('recipe').rows).flatMap(recipe=>{
    const groups=inputGroups(e,recipe);
    if(!groups.every(g=>g.some(x=>!x.consumed||pool.some(a=>x.items.includes(a.item)&&a.balance>=x.qty))))return [];
    const site=Object.keys(c.places).find(k=>{
      const p=c.places[k];
      if(k!==home&&(!p.anchor||!p.landmark||p.town!==c.places[home].town))return false;
      const tools=fixedToolsAt(e,s,k);
      return groups.every(g=>g.some(x=>x.items.some(item=>hasTool(pool,x.consumed?[]:tools,item,x.qty))));
    });
    const outputs=outputRows(e,recipe).map(o=>resourceOfItem(e,o.item)).filter(r=>tradable(e,r));
    return [{recipe,site,outputs}];
  });
}
const material=[],ready=[],expected=[];
for(const id of Object.keys(s.minds)){
  const home=placeOf(e,s,id);
  if(!slots.lodge.includes(home))continue;
  for(const {recipe,site,outputs} of eligible(id,home)){
    material.push([id,home,recipe]);
    if(!site)continue;
    ready.push([id,home,recipe,site]);
    for(const want of outputs)expected.push(JSON.stringify([id,home,recipe,site,want]));
  }
}
assert.equal(stages.materials,material.length);
assert.equal(stages.station,ready.length);
assert.equal(stages.trade,expected.length);
assert.deepEqual(candidates.map(x=>JSON.stringify([x.id,x.home,x.recipe,x.station,x.want])).sort(),expected.sort());
// 与可选旅舍分开核实。order.mjs 从全县同住者中真实挂单，调用冻结 workStep 选出愿意接单者。
const positive=JSON.parse(readFileSync('target/day0/order.json'));
const {buyer,seller,home,recipe,coin,want,qty,pick,minutes}=positive;
assert.notEqual(buyer,seller);
assert.equal(c.residents[buyer].place,home);
assert.equal(c.residents[seller].place,home);
assert.ok(c.items[coin].medium&&c.items[want].trade&&qty>0&&pick>0&&minutes<c.day&&minutes>0);
assert.ok(c.recipes[recipe].outputs.some(o=>o.resource===want&&o.qty>0));
const tools=c.recipes[recipe].inputs.filter(group=>group.every(x=>!x.consumed));
const station=Object.entries(c.places).find(([,p])=>p.town===c.places[home].town&&p.anchor&&p.landmark&&
  tools.every(group=>group.some(x=>x.items.some(i=>p.tools.includes(i)))));
assert.ok(station,'同住接单人必须有可用工坊');
assert.ok(eligible(seller,home).some(x=>x.recipe===recipe&&x.site&&x.outputs.includes(want)),
  '原版核验还必须能从真实接单人识别出可用工坊和目标成品');
console.log('ORDER resident',positive,station[0]);
if(candidates.length){
  const {place,lodge,coin,want}=candidates[0];
  const starts=slots.species.flatMap((s,species)=>slots.origin.flatMap((o,origin)=>c.templates[s][o].lots
    .filter(l=>l.spendable&&l.loose&&!l.place&&l.resource===coin).map(l=>({species,origin,qty:Number(l.qty)}))));
  starts.sort((a,b)=>b.qty-a.qty);
  if(starts.length){
    const {species,origin,qty}=starts[0];
    const game=await init(Router());
    const {engine:e,state:s}=game;
    const created=game.act({act:opening.act,slots:{species,origin,place,lodge}});
    if(!created.ok)throw Error(created.code);
    const pay=accountsOf(e,s,c.avatar).find(l=>l.resource===coin&&l.balance>0n&&lotSpot(e,s,l.account)===null&&isSpendable(e,l.purpose)&&isLoose(e,l.account));
    const posted=runTransaction(e,s,tx=>postOffer(e,s,{from:pay.account,qty,
      wantTo:intoHand(e,s,c.avatar,want,pay.purpose,tx),wantQty:1,expiresAtMinute:s.clock.minute+c.day},tx));
    if(!posted.ok)throw Error(posted.code);
    for(const entry of candidates.filter(x=>x.place===place&&x.lodge===lodge&&x.want===want)){
      const {id}=entry;
      const step=workStep(e,s,id,null,needCourses(e,s,id,s.clock.minute),s.clock.minute);
      console.log('ORDER proposal',JSON.stringify({id,species,origin,qty,step},(_,v)=>typeof v==='bigint'?String(v):v));
    }
  }
}
