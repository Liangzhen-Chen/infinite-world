// 冻结 JS 只指定买方的出价和卖方拿起的货。是否当场成交由正常居民唤醒决定。
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {isBusy,startActivity,runTransaction} from '../../server-plugin/kernel/transaction.mjs';
import {pantryOf} from '../../server-plugin/rules/economy/surplus.mjs';
import {accountsOf,lotSpot,isLoose,isSpendable,isMedium,takePairs} from '../../server-plugin/rules/economy/ledger.mjs';
import {tradable,postOffer,intoHand} from '../../server-plugin/rules/economy/offers.mjs';
import {atHand} from '../../server-plugin/rules/place/reach.mjs';
import {placeOf} from '../../server-plugin/rules/place/zone.mjs';
import {pickDirection} from '../../server-plugin/rules/act/work-mind.mjs';
import {c,opening} from './browser.mjs';

const js=await init(Router());
const {engine:e,state:s}=js;
const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
assert.ok(js.act({act:opening.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
const people=Map.groupBy(Object.keys(s.minds).sort().filter(id=>!isBusy(e,s,id)),id=>placeOf(e,s,id));
const held=id=>accountsOf(e,s,id).filter(l=>l.balance>0n&&isLoose(e,l.account)&&lotSpot(e,s,l.account)===null&&isSpendable(e,l.purpose));
const money=id=>held(id).filter(l=>isMedium(e,l.resource)&&tradable(e,l.resource));
function choose(){
  for(const [place,members] of people){
    if(!place||members.length<2)continue;
    for(const seller of members){
      const coin=money(seller)[0]?.resource;
      if(!coin)continue;
      const buyer=members.find(x=>x!==seller&&(s.minds[x].wake==null||s.minds[x].wake>s.clock.minute+c.parameters.stow.minutes)&&money(x).some(l=>l.resource===coin));
      if(!buyer)continue;
      const hand=new Set(atHand(e,s,seller));
      const pantry=pantryOf(e,s,seller,s.clock.minute);
      for(const house of c.residents[seller].body.household)for(const lot of accountsOf(e,s,house)){
        const item=lot.resource;
        if(lot.balance<1n||!hand.has(lot.account)||!isLoose(e,lot.account)||!tradable(e,item)||isMedium(e,item)||
          takePairs(e).some(p=>p.product===item)||pantry.spare(item)<1n)continue;
        return {seller,buyer,coin,item,lot,pay:money(buyer).find(l=>l.resource===coin)};
      }
    }
  }
}
const sample=choose();
assert.ok(sample,'需有能用同一种钱交易且有可卖余货的同地居民');
const {seller,buyer,coin,item,lot,pay}=sample;
const balance=(who,key)=>held(who).filter(l=>l.resource===key).reduce((n,l)=>n+l.balance,0n);
const balances=()=>[balance(seller,coin),balance(buyer,coin),balance(seller,item),balance(buyer,item)];
const [a,b,x,y]=balances();
const posted=runTransaction(e,s,tx=>postOffer(e,s,{from:pay.account,qty:1,wantTo:intoHand(e,s,buyer,item,lot.purpose,tx),
  wantQty:1,expiresAtMinute:s.clock.minute+c.parameters.expiry},tx));
assert.ok(posted.ok,posted.code);
const started=startActivity(e,s,{actor:seller,effects:[
  {op:'stow',actor:seller,account:lot.account,qty:1,direction:pickDirection(e)},{op:'time',minutes:c.parameters.stow.minutes}
]},seller);
assert.ok(started.ok,started.code);
assert.ok(js.advance(started.minutes).ok);
console.log('FROZEN-CASH',seller,buyer,coin,item,[a,b,x,y],balances());
assert.deepEqual(balances(),[a+1n,b-1n,x,y+1n]);
writeFileSync(new URL('../target/cash-sale.json',import.meta.url),JSON.stringify([seller,buyer,coin,item]));
