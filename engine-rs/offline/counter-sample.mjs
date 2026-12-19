// 只给单测写入取样结果。身份、归户、余量、是否空闲都由冻结 JS 计算。
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {isBusy,startActivity,runTransaction} from '../../server-plugin/kernel/transaction.mjs';
import {householdOf,pantryOf} from '../../server-plugin/rules/economy/surplus.mjs';
import {accountsOf,lotSpot,isLoose,isSpendable,isMedium,takePairs} from '../../server-plugin/rules/economy/ledger.mjs';
import {tradable,postOffer,requireAnswerable} from '../../server-plugin/rules/economy/offers.mjs';
import {receivingAccount} from '../../server-plugin/rules/economy/trade.mjs';
import {atHand} from '../../server-plugin/rules/place/reach.mjs';
import {placeOf} from '../../server-plugin/rules/place/zone.mjs';
import {pickDirection} from '../../server-plugin/rules/act/work-mind.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';

const {county:c,opening:[row]}=JSON.parse(readFileSync(new URL('../target/day0/state.json',import.meta.url)));
const js=await init(Router());
const {engine:e,state:s}=js;
const lodge=row.slots.lodge.indexOf(c.homes[row.slots.place[0]][0]);
assert.ok(js.act({act:row.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
const size=2;
const homes=Map.groupBy(Object.keys(s.minds).sort(),who=>householdOf(e,s,who).house);
function sample(){
  for(const [house,members] of homes){
    if(!house||members.length<2)continue;
    const lots=accountsOf(e,s,house).filter(l=>l.balance>=BigInt(size)&&isLoose(e,l.account)&&isSpendable(e,l.purpose)
      &&lotSpot(e,s,l.account)!==null&&tradable(e,l.resource)&&!isMedium(e,l.resource)
      &&!takePairs(e).some(p=>p.product===l.resource));
    if(lots.length<2)continue;
    const candidates=members.filter(who=>!isBusy(e,s,who)).map(who=>{
      const hand=new Set(atHand(e,s,who));
      const pantry=pantryOf(e,s,who,s.clock.minute);
      return {who,place:placeOf(e,s,who),lots:lots.filter(l=>hand.has(l.account)&&pantry.spare(l.resource)>=BigInt(size))};
    });
    for(const a of candidates)for(const b of candidates){
      if(a.who===b.who||a.place!==b.place)continue;
      for(const x of a.lots)for(const y of b.lots){
        if(x.resource!==y.resource)return [[a.who,x],[b.who,y]];
      }
    }
  }
}
const pair=sample();
assert.ok(pair,'没有找到同户同地、双方空闲且两种散货各有两件余量的居民');
const minutes=ruleValue(e.docData,'social','stow').minutes;
for(const [actor,lot] of pair){
  const started=startActivity(e,s,{actor,effects:[
    {op:'stow',actor,account:lot.account,qty:size,direction:pickDirection(e)},{op:'time',minutes}
  ]},actor);
  assert.ok(started.ok);
  assert.ok(js.advance(started.minutes).ok);
}
const [[a,x],[b,y]]=pair;
const [from,pay]=pair.map(([id,lot])=>{
  assert.equal(isBusy(e,s,id),false);
  const spare=pantryOf(e,s,id,s.clock.minute).spare(lot.resource);
  assert.ok(spare>=BigInt(size));
  console.log('FROZEN-FREE',id,lot.resource,'spare',String(spare),'at',s.clock.minute);
  const held=accountsOf(e,s,id).find(l=>l.balance>=BigInt(size)&&l.resource===lot.resource&&lotSpot(e,s,l.account)===null);
  assert.ok(held);
  return held.account;
});
let offer;
assert.ok(runTransaction(e,s,tx=>{
  offer=postOffer(e,s,{from,qty:1,wantTo:receivingAccount(e,s,pay,a),wantQty:2,
    expiresAtMinute:s.clock.minute+ruleValue(e.docData,'economyLedger','offerDefaultMinutes')},tx);
}).ok);
requireAnswerable(e,s,{offer:offer.id,from:pay,qty:1,wantQty:2});
writeFileSync(new URL('../target/counter-sample.json',import.meta.url),JSON.stringify([a,b,x.resource,y.resource]));
