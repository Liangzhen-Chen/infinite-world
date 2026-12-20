// 同一份 JS 真账。先按开工时负重封存工量，再过账另一批实货。
import assert from 'node:assert/strict';
import {PHASE,runTransaction} from '../../server-plugin/kernel/transaction.mjs';
import {takeWriter,takeInterrupted} from '../../server-plugin/rules/place/resource-field.mjs';
import {pickDirection,putDirection} from '../../server-plugin/rules/act/work-mind.mjs';
import {stowWriter} from '../../server-plugin/rules/place/stow.mjs';
import {placeSubject} from '../../server-plugin/rules/travel/position.mjs';
import {lacksOf,reconcileBids} from '../../server-plugin/rules/economy/trade-mind.mjs';
import {ownOffers} from '../../server-plugin/rules/economy/offers.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
import {accountsOf,lotSpot,takePairOfMaterial,postStockTake,stockTakeRule} from '../../server-plugin/rules/economy/ledger.mjs';
import {unslowedPieces} from '../../server-plugin/rules/travel/trip.mjs';
import {conservationCheck} from '../../server-plugin/rules/economy/ledger-check.mjs';
import {c} from './browser.mjs';
import {lotFor,post} from '../../server-plugin/rules/economy/ledger.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';
import {ownedCount} from '../../server-plugin/rules/economy/surplus.mjs';
import {knownSupplies,seeGoods} from '../../server-plugin/rules/social/observer.mjs';
import {settleWants} from '../../server-plugin/rules/item/wear.mjs';

export function settlement(js,move,cut,grain,visible){
  const {engine:e,state:s}=js;
  function write(f){
    let facts;
    const r=runTransaction(e,s,t=>{facts=f(t);});
    assert.ok(r.ok,r.code);
    assert.deepEqual(conservationCheck(e,s),[]);
    return facts;
  }
  const balance=(id,res,ground=false)=>accountsOf(e,s,id).filter(l=>l.resource===res&&
    (lotSpot(e,s,l.account)!==null)===ground).reduce((n,l)=>n+Number(l.balance),0);
  const effect={...cut,effortMinutes:60};
  const {actor}=cut;
  const {unit,stock,product}=grain;
  const {hold}=takeWriter(e,s,effect,{});
  assert.ok(hold>1);
  const max=unslowedPieces(e,s,actor,c.items[product].mass/c.scale,visible());
  write(t=>postStockTake(e,s,{holder:actor,unit,stockResource:takePairOfMaterial(e,stock).stockResource,
    product,qty:max,reason:stockTakeRule(e).reason},t));
  assert.throws(()=>takeWriter(e,s,effect,{}),err=>err.fields?.reason==='why_too_heavy');
  const hand=balance(actor,product);
  const ground=balance(actor,product,true);
  const before=visible();
  const facts=write(takeWriter(e,s,effect,{phase:PHASE.settle,held:hold}).write);
  assert.deepEqual(facts,{asked:hold,qty:0,ground:hold});
  assert.equal(balance(actor,product),hand);
  assert.equal(balance(actor,product,true)-ground,hold);
  assert.equal(before-visible(),hold);
  const half=write(takeInterrupted(e,s,effect,{held:hold,elapsed:30,planned:60}));
  assert.deepEqual(half,{asked:hold,qty:0,ground:Math.floor(hold/2)});
  assert.equal(before-visible(),hold+half.ground);
  assert.equal(balance(actor,product,true)-ground,hold+half.ground);
  console.log('JS-GROUND',actor,JSON.stringify({facts,half}));

  const candidates=[];
  for(const l of c.inventory){
    const wear=c.usage.aged[l.instance];
    if(!wear||!l.place)continue;
    const uses=Math.ceil(wear[0]/c.usage.rules[l.resource].per);
    if(uses<2)continue;
    for(const [id,r] of Object.entries(c.residents)){
      if(id===actor||!r.body.household.includes(l.owner)||r.place!==l.place)continue;
      const [place,rows]=Object.entries(c.sources).find(([p,rs])=>c.places[p].anchor&&
        c.places[p].town===c.places[l.place].town&&rs.some(a=>a.vessel))??[];
      if(!place)continue;
      const row=rows.find(a=>a.vessel);
      if(balance(id,row.product)>0)continue;
      const source=accountsOf(e,s,l.owner).find(a=>a.key===l.key&&a.balance>0n);
      if(source)candidates.push({id,place,row,uses,source});
    }
  }
  const {id,place,row,uses,source}=candidates.sort((a,b)=>a.uses-b.uses)[0];
  const original=ownedCount(e,s,id,source.resource);
  const spot=lotSpot(e,s,source.account);
  assert.ok(spot);
  const picked=js.submitProposal({effects:[{op:'stow',actor:id,direction:pickDirection(e),account:source.account,qty:1}]});
  assert.ok(picked.ok,picked.code);
  // move 只发落位通知。补齐真实出门时的观察，避免把刚取走的那件再算进家中。
  write(t=>seeGoods(e,s,id,s.clock.minute,t));
  move(id,place);
  assert.equal(ownedCount(e,s,id,source.resource),original);
  const method=Object.keys(c.parameters.methods).find(k=>c.parameters.methods[k].kinds.includes(row.kind));
  const draw={actor:id,op:'take',place,method,stock:row.stock,maxQty:'1',effortMinutes:1};
  for(let i=1;i<=uses;i++){
    const {hold}=takeWriter(e,s,draw,{});
    assert.equal(hold,1);
    const old=balance(id,row.product);
    const receipt=write(takeWriter(e,s,draw,{phase:PHASE.settle,held:hold}).write);
    assert.equal(balance(id,row.product)-old,receipt.qty);
    if(i===uses){
      assert.deepEqual(receipt,{qty:1-uses,asked:1,broken:1,spill:uses});
      console.log('JS-BROKEN',id,place,JSON.stringify(receipt));
      const item=c.items[source.resource].item;
      const need=()=>s.wants?.[id]?.[item];
      assert.ok(need()>0);
      const house=c.residents[id].body.household[0];
      const home=c.residents[id].home;
      const wanted=need();
      replacementOffer(e,structuredClone(s),id,source.resource);
      const donor=c.inventory.find(l=>l.instance&&l.place&&l.resource===source.resource&&l.owner!==house&&
        accountsOf(e,s,l.owner).some(a=>a.key===l.key&&a.balance>0n));
      const piece=accountsOf(e,s,donor.owner).find(a=>a.key===donor.key&&a.balance>0n);
      // 实物从另一户转入住处。本人仍在水源，不能凭后台交割知道补齐了。
      write(t=>{
        const dest=lotFor(e,s,{holder:house,resource:piece.resource,purpose:piece.purpose,spot,from:piece.account},t);
        post(e,s,{legs:[{account:piece.account,delta:-1},{account:dest.account,delta:1,lot:{splitFrom:piece.key,spot:dest.spot}}],
          reason:ruleValue(e.docData,'social','stow').reason,refs:{holder:id}},t);
        settleWants(e,s,id,t);
      });
      assert.ok(need()>0);
      move(id,home);
      assert.equal(ownedCount(e,s,id,source.resource),BigInt(wanted),JSON.stringify({house,home,id,item,wanted,actual:String(balance(house,source.resource,true))}));
      assert.equal(need(),undefined);
      console.log('JS-REPLACED',id,source.resource);
    }else assert.deepEqual(receipt,{qty:1,asked:1});
  }
}

// 在碎罐后的独立副本里验证缺件求购，钱放下，实物从现有料堆取，挂单本身不动货。
function replacementOffer(e,s,id,want){
  const at=s.clock.minute;
  const tx=f=>{const result=runTransaction(e,s,f);assert.ok(result.ok,result.code);};
  const r=c.residents[id];
  const raw=Object.values(c.sources).flat().find(x=>!x.vessel&&BigInt(x.qty)>0n&&c.items[x.product].trade&&
    !Object.keys(c.items[x.product].supply[r.body.species]).length);
  for(const lot of accountsOf(e,s,id).filter(l=>c.items[l.resource]?.medium&&l.balance>0n&&!lotSpot(e,s,l.account))){
    tx(stowWriter(e,s,{actor:id,account:lot.account,qty:Number(lot.balance),direction:putDirection(e)},{}).write);
  }
  tx(t=>postStockTake(e,s,{holder:id,unit:raw.unit,stockResource:takePairOfMaterial(e,raw.stock).stockResource,
    product:raw.product,qty:1,reason:stockTakeRule(e).reason},t));
  tx(t=>placeSubject(e,s,id,{place:r.market},null,null,t));
  const missing=lacksOf(e,s,id);
  assert.equal(missing.find(l=>l.resource===want)?.q,1n);
  // 在同一份现场单独核日常补给。只有一件付货，已扑空时不重复摆出，已有原单则续。
  const courses=needCourses(e,s,id,at);
  const known=knownSupplies(e,s,id,at);
  const reserve=new Set(accountsOf(e,s,id).map(l=>l.resource).filter(g=>g!==raw.product));
  const provisions=(needs,stalls)=>{
    reconcileBids(e,s,id,at,needs,courses,known,null,[],[],false,reserve,stalls);
    return ownOffers(e,s,id,at).find(o=>o.give.resource===raw.product);
  };
  const tried=[{[raw.product]:'1'}];
  assert.equal(provisions(courses,tried),undefined);
  const first=provisions(courses,[]);
  assert.ok(first);
  assert.equal(provisions(courses,tried)?.id,first.id);
  assert.equal(provisions([],tried),undefined);
  assert.equal(provisions(courses,tried),undefined);
  const bid=(protect,next=null)=>{
    reconcileBids(e,s,id,at,[],needCourses(e,s,id,at),{},next,[],missing,false,protect,tried);
    return ownOffers(e,s,id,at).find(o=>o.want.resource===want);
  };
  assert.equal(bid(new Set([raw.product])),undefined);
  const offer=bid(new Set());
  assert.equal(offer?.give.resource,raw.product);
  assert.equal(offer.give.qty,1n);
  assert.equal(offer.want.qty,1n);
  const until=offer.expiresAtMinute;
  tx(t=>postStockTake(e,s,{holder:id,unit:raw.unit,stockResource:takePairOfMaterial(e,raw.stock).stockResource,
    product:raw.product,qty:Number(missing.find(l=>l.resource===want).n),reason:stockTakeRule(e).reason},t));
  const renewed=bid(new Set(),until);
  assert.deepEqual([renewed.id,renewed.give.qty,renewed.want.qty,renewed.expiresAtMinute],[offer.id,1n,1n,until+1]);
  assert.equal(bid(new Set([raw.product])),undefined);
  assert.ok(bid(new Set()).give.qty>1n);
  assert.equal(bid(new Set([raw.product])),undefined);
  assert.deepEqual(conservationCheck(e,s),[]);
  console.log('JS-BARTER',id,raw.product,want);
}
