// 选距工坊可达、同住且有实钱的普通居民。由冻结 JS 认定谁愿接单，不要求买家住在可选外来者旅舍。
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {isBusy,runTransaction} from '../../server-plugin/kernel/transaction.mjs';
import {accountsOf,lotSpot,isLoose,isSpendable,isMedium} from '../../server-plugin/rules/economy/ledger.mjs';
import {postOffer,intoHand,tradable} from '../../server-plugin/rules/economy/offers.mjs';
import {workStep} from '../../server-plugin/rules/act/work-mind.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
import {placeOf} from '../../server-plugin/rules/place/zone.mjs';
import {c,opening} from './browser.mjs';

const js=await init(Router());
const {engine:e,state:s}=js;
const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
assert.ok(js.act({act:opening.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
const people=Map.groupBy(Object.keys(s.minds).sort().filter(id=>!isBusy(e,s,id)),id=>placeOf(e,s,id));
const pay=id=>accountsOf(e,s,id).find(l=>l.balance>0n&&isLoose(e,l.account)&&lotSpot(e,s,l.account)===null&&
  isSpendable(e,l.purpose)&&isMedium(e,l.resource)&&tradable(e,l.resource));
function choose(){
  for(const [home,ids] of people){
    if(!home||ids.length<2)continue;
    const group=ids.filter(id=>pay(id));
    if(group.length<2)continue;
    const buyer=group.at(-1),money=pay(buyer);
    for(const [recipe,r] of Object.entries(c.recipes)){
      const tools=r.inputs.filter(g=>g.every(x=>!x.consumed));
      const used=r.inputs.filter(g=>g.every(x=>x.consumed));
      if(!used.length||!Object.values(c.places).some(p=>p.town===c.places[home].town&&p.landmark&&p.anchor&&
        tools.every(g=>g.some(x=>x.items.some(i=>p.tools.includes(i))))))continue;
      const sellers=group.filter(id=>id!==buyer&&c.residents[id].body.household.some(h=>c.residents[buyer].body.household.includes(h))&&
        used.every(g=>g.some(x=>c.inventory.some(l=>l.place===home&&l.loose&&l.spendable&&
          c.residents[id].body.household.includes(l.owner)&&x.items.includes(c.items[l.resource]?.item)&&Number(l.qty)>=x.qty))));
      if(!sellers.length)continue;
      for(const {resource:want} of r.outputs.filter(o=>tradable(e,o.resource))){
        const qty=Number(money.balance);
        const posted=runTransaction(e,s,tx=>postOffer(e,s,{from:money.account,qty,wantTo:intoHand(e,s,buyer,want,money.purpose,tx),
          wantQty:1,expiresAtMinute:s.clock.minute+c.day},tx));
        assert.ok(posted.ok,posted.code);
        for(const seller of sellers){
          const step=workStep(e,s,seller,null,needCourses(e,s,seller,s.clock.minute),s.clock.minute);
          if(step?.effects[0].op!=='stow')continue;
          const first=step.effects[0];
          return {seller,buyer,recipe,home,coin:money.resource,qty,want,minutes:step.minutes,pick:Number(first.qty)};
        }
      }
    }
  }
}
const example=choose();
assert.ok(example,'冻结 JS 未找到愿意取料接单的真实同户居民');
writeFileSync('target/day0/order.json',JSON.stringify(example));
console.log('FROZEN-ORDER',JSON.stringify(example));
