// 与 Rust 同户交割场景同一开局，按真实账本选择两位同住者，各拿两件不同散货，立即试问能否还价。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {startActivity,activityOf,isBusy,runTransaction} from '../../server-plugin/kernel/transaction.mjs';
import {accountsOf,lotSpot,isLoose,isSpendable,takePairs} from '../../server-plugin/rules/economy/ledger.mjs';
import {receivingAccount} from '../../server-plugin/rules/economy/trade.mjs';
import {postOffer,requireAnswerable} from '../../server-plugin/rules/economy/offers.mjs';
import {atHand} from '../../server-plugin/rules/place/reach.mjs';
import {placeOf} from '../../server-plugin/rules/place/zone.mjs';
import {pickDirection} from '../../server-plugin/rules/act/work-mind.mjs';

const {county:c,opening:[row]}=JSON.parse(readFileSync(new URL('../target/day0/state.json',import.meta.url)));
const js=await init(Router());
const {engine:e,state:s}=js;
const lodge=row.slots.lodge.indexOf(c.homes[row.slots.place[0]][0]);
assert.ok(js.act({act:row.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
const show=value=>JSON.stringify(value,(_,v)=>typeof v==='bigint'?v.toString():v);
const homes=Map.groupBy(Object.keys(c.residents).sort(),id=>placeOf(e,s,id));
const stock=who=>{
  const reachable=new Set(atHand(e,s,who));
  return [who,...c.residents[who].body.household].flatMap(owner=>accountsOf(e,s,owner))
    .filter(l=>reachable.has(l.account)&&l.balance>1n&&isLoose(e,l.account)&&isSpendable(e,l.purpose)&&lotSpot(e,s,l.account)!==null
      &&c.items[l.resource]?.trade&&!c.items[l.resource].medium&&!Object.keys(c.items[l.resource].fits).length
      &&!takePairs(e).some(p=>p.product===l.resource))
    .sort((a,b)=>a.account<b.account?-1:a.account>b.account?1:0);
};
const pair=[...homes.keys()].sort().flatMap(place=>{
  const [a,b]=homes.get(place);
  if(!b)return [];
  const x=stock(a)[0];
  const y=x&&stock(b).find(l=>l.resource!==x.resource);
  return y?[[[a,x],[b,y]]]:[];
})[0];
assert.ok(pair);
const minutes=c.parameters.stow.minutes;
const report=()=>pair.map(([who,l])=>({minute:s.clock.minute,who,resource:l.resource,site:placeOf(e,s,who),
  busy:isBusy(e,s,who),activity:activityOf(e,s,who)}));
for(const [actor,lot] of pair){
  const started=startActivity(e,s,{actor,effects:[
    {op:'stow',actor,account:lot.account,qty:2,direction:pickDirection(e)},{op:'time',minutes}
  ]},actor);
  assert.ok(started.ok,show(started));
  const before=s.clock.minute;
  const advanced=js.advance(started.minutes);
  assert.equal(s.clock.minute,before+minutes,show(advanced));
  console.log('FROZEN-COUNTER',show(report()));
}
const [[maker],[receiver]]=pair;
const [from,pay]=pair.map(([id,lot])=>accountsOf(e,s,id)
  .find(l=>l.balance>0n&&l.resource===lot.resource&&lotSpot(e,s,l.account)===null)?.account);
if(from&&pay){
  let offer;
  const posted=runTransaction(e,s,tx=>{
    offer=postOffer(e,s,{from,qty:1,wantTo:receivingAccount(e,s,pay,maker),wantQty:2,
      expiresAtMinute:s.clock.minute+c.parameters.expiry},tx);
  });
  assert.ok(posted.ok,show(posted));
  let result='ok';
  try{requireAnswerable(e,s,{offer:offer.id,from:pay,qty:1,wantQty:2});}
  catch(err){if(!err.code)throw err;result=err.code;}
  console.log('FROZEN-ANSWER',maker,receiver,result);
  if(isBusy(e,s,receiver))assert.equal(result,'E-ACT-BUSY');
}else{
  console.log('FROZEN-ANSWER',maker,receiver,'carried',Boolean(from),Boolean(pay));
}
