// 只读离线轨迹。分开列实账与本人记忆，不能把另一人的实物当作当事人已知。
import {ASPECT,recallAll} from '../../server-plugin/rules/social/knowing.mjs';
import {unloadSteps} from '../../server-plugin/rules/act/mind.mjs';
import {matchPaths} from '../../server-plugin/kernel/storage.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';
import {accountsOf,isPiece,physicalItemOf} from '../../server-plugin/rules/economy/ledger.mjs';
import {householdOf,ownedCount} from '../../server-plugin/rules/economy/surplus.mjs';
import {availablePiece} from '../../server-plugin/rules/economy/trade.mjs';
import {stallsOf,goodsSpare,keptForUse,readyToSell,wantsOf} from '../../server-plugin/rules/economy/trade-mind.mjs';
import {vesselContents} from '../../server-plugin/rules/place/resource-field.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';

export function householdAudit(e,s,c,residents,adults,focus,salt,encode){
  const homes=new Map(),byId=new Map(),trace=new Map();
  const prefix=ruleValue(e.docData,'economyLedger','account').instanceLotPrefix;
  const vessel=r=>Object.keys(c.items[r]?.fits??{}).length>0;
  const memory=new Map();
  const watch=new Set([...focus].flatMap(id=>householdOf(e,s,id).members));
  for(const id of residents){
    if(!c.residents[id].body.household.length)watch.add(id);
    if(adults.has(id))continue;
    const {house,members}=householdOf(e,s,id);
    if(homes.has(house??id))continue;
    const h={house,members,days:[],short:[],trades:[],asks:[],memory:[],flows:[]};
    homes.set(house??id,h);
    for(const owner of [house,...members].filter(Boolean))byId.set(owner,h);
  }
  function balance(h,day,goods){
    const stock={};
    for(const {resource:r,balance:n} of goods)if(n>0&&(r===salt||c.items[r]?.medium||vessel(r)))
      stock[r]=(stock[r]??0)+Number(n);
    h.days.push([day,stock]);
  }
  for(const h of homes.values())balance(h,0,[h.house,...h.members].filter(Boolean).flatMap(id=>accountsOf(e,s,id)));

  return {
    before(state,id,at,first){
      const h=byId.get(id);
      const inspect=watch.has(id)&&(!first||first.id===id&&at<=first.at+c.day);
      if(!h&&!inspect)return;
      const own=matchPaths(e,state,e.P.wants(id,id).pattern,{0:id}).map(({keys,value})=>[keys[1],value]);
      const stamp=encode(own);
      if(h&&(memory.get(id)??'[]')!==stamp){
        memory.set(id,stamp);
        h.memory.push([at,id,own]);
      }
      if(!inspect)return;
      const courses=needCourses(e,state,id,at);
      const pieces=accountsOf(e,state,id).filter(a=>a.balance>0n&&vessel(a.resource)).map(a=>{
        const instance=isPiece(e,a.account)?a.key.slice(prefix.length):null;
        const load=[...vesselContents(e,state,{...a,holder:id,instance,qty:1n})];
        return [a.resource,a.key,a.balance,load,availablePiece(e,state,a.account)];
      });
      const stock=[...new Set(pieces.map(([r])=>r))].map(r=>{
        const item=physicalItemOf(e,r);
        return [r,ownedCount(e,state,id,r),wantsOf(e,state,id,item),keptForUse(e,state,id,r,item,courses),
          goodsSpare(e,state,id,r,courses),readyToSell(e,state,id,r,courses)];
      });
      const rows=trace.get(id)??[];
      const orders=Object.assign({},...recallAll(e,state,id,ASPECT.orders,at).map(x=>x.fact.v));
      const job=state.minds[id]?.job??null;
      const unloading=unloadSteps(e,state,id,job,orders);
      rows.push({at,id,own,pieces,stock,orders,job,unloading,stalls:stallsOf(e,state,id,at)});
      if(!first&&rows.length>12)rows.shift();
      trace.set(id,rows);
    },
    branch(first,detail){
      if(!first)return;
      for(const r of trace.get(first.id)??[]){
        console.log('JS-AT',encode(r));
        const rust=detail.get(r.at+' '+r.id);
        if(rust)console.log('RS-AT',encode([r.at,r.id,rust.own,rust.pieces,rust.stock,rust.action,rust.orders,rust.stall,rust.job]));
      }
    },
    post(o){
      if(o.want.resource===salt)byId.get(o.maker)?.asks.push([o.createdAtMinute,o.maker,o.give.resource,o.give.qty,o.want.qty,o.expiresAtMinute]);
    },
    trade(r){
      for(const h of new Set(r.parties.map(id=>byId.get(id)).filter(Boolean)))
        h.trades.push([r.atMinute,...r.legs.map(l=>[l.giver,l.resource,l.qty])]);
    },
    flow(day,verb,a,delta){
      if(a.resource===salt||c.items[a.resource]?.medium||vessel(a.resource))
        byId.get(a.holder)?.flows.push([day,verb,a.holder,a.resource,a.key,delta]);
    },
    close(day,id,goods,cash,lacking){
      const h=byId.get(id);
      if(!h)return;
      if(h.days.at(-1)[0]!==day)balance(h,day,goods);
      if(lacking&&!adults.has(id))h.short.push([day,id,cash]);
    },
    report(){
      for(const h of homes.values())if(h.short.some(([, ,cash])=>!cash)){
        for(const [k,v] of Object.entries(h))if(Array.isArray(v))
          for(let i=0;i<v.length;i+=40)console.log('JS-HOUSE',encode([h.house??h.members[0],k,v.slice(i,i+40)]));
      }
    }
  };
}
