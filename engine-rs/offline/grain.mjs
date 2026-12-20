// 与 cloud.mjs 同一县、同一开局，累计 JS 真实成交与死亡原因。
import assert from 'node:assert/strict';
import {openWorld,dead,townOf,logTap} from '../../tests/support/alive1-world.mjs';
import {parseAccount,takePairOfMaterial,stockTakeRule} from '../../server-plugin/rules/economy/ledger.mjs';
import {tradeRecords,stockTakeAvailable} from '../../tests/support/ledger-num.mjs';
import {conservationCheck} from '../../server-plugin/rules/economy/ledger-check.mjs';
import {c} from './browser.mjs';

const {g,residents}=await openWorld();
const {engine:e,state:s}=g;
assert.deepEqual(residents,Object.keys(c.residents).sort());
const kinds=Object.fromEntries(residents.map(id=>[id,e.registry.tables.get('org').rows[townOf(g,id)].orgKind]));
for(const k of new Set(Object.values(kinds))){
  const group=residents.filter(id=>kinds[id]===k);
  console.log(k,group.length,new Set(group.flatMap(id=>c.residents[id].body.household)).size);
}
const family=new Set(c.residents[process.argv[2]]?.body.household);
const watch=residents.filter(id=>c.residents[id].body.household.some(h=>family.has(h)));
const tap=logTap(g);
const balances=new Map(),fresh=new Set();
const losses={};
const fields=Object.values(c.sources).flat().filter(r=>r.product==='res_oats');
const stocks=()=>Object.fromEntries(fields.map(r=>[r.unit,Number(stockTakeAvailable(e,s,{unit:r.unit,stockResource:takePairOfMaterial(e,r.stock).stockResource,product:r.product}))]));
const take=stockTakeRule(e);
let seq=0,sold=0,received=0,harvest=0;
const units=new Set(fields.map(r=>r.unit));
const causes={};
for(let day=1;day<=140;day++){
  const out=g.advance(c.day);
  assert.ok(out.ok,out.code);
  for(const {verb,payload:p} of tap()){
    for(const leg of Array.isArray(p?.legs)?p.legs:[]){
      if(!leg.account)continue;
      const a=parseAccount(e,leg.account);
      if(a.resource!=='res_oats')continue;
      const prior=balances.get(leg.account)??0;
      const delta=Number(leg.delta);
      balances.set(leg.account,prior+delta);
      if(delta>0){
        if(verb===take.reason&&units.has(p.refs?.unit)&&(prior===0||fresh.has(leg.account)))fresh.add(leg.account);
        else fresh.delete(leg.account);
      }else if(fresh.has(leg.account)&&p.legs.some(l=>l.account&&Number(l.delta)>0&&kinds[parseAccount(e,l.account).holder]&&parseAccount(e,l.account).holder!==a.holder)){
        console.log('NEW-DELIVERY',day,a.holder,-delta,verb,JSON.stringify(p.legs));
      }
      if(watch.includes(a.holder)||family.has(a.holder))console.log('WATCH',day,verb,leg.account,delta,prior+delta);
    }
    if(verb===take.reason&&units.has(p.refs?.unit)&&kinds[p.refs.holder]){
      for(const l of p.legs)if(l.source===take.source&&l.resource==='res_oats'){
        harvest+=Number(l.qty);
        console.log('HARVEST',day,p.refs.holder,p.refs.unit,l.qty);
      }
    }
    if(verb==='verb_entity_terminated'&&kinds[p.id]){
      const kind=kinds[p.id];
      losses[kind]=(losses[kind]??0)+1;
      causes[p.source]=(causes[p.source]??0)+1;
      console.log('JS-DEATH',day,p.id,p.source);
    }
  }
  for(const r of tradeRecords(e,s)){
    if(r.seq<seq)continue;
    assert.equal(r.seq,seq++);
    for(const l of r.legs)if(l.resource==='res_oats'){
      sold+=l.qty;
      if(r.parties.some(id=>watch.includes(id)))console.log('JS-DEAL',JSON.stringify(r));
      if(kinds[l.giver]==='orgkind_village'&&r.parties.some(id=>kinds[id]==='orgkind_town'))received+=l.qty;
    }
  }
  if(day%10===0||day>=115){
    assert.deepEqual(conservationCheck(e,s),[]);
    console.log(JSON.stringify({day,live:residents.filter(id=>!dead(g,id)).length,losses,causes,sold,received,harvest,stocks:stocks()}));
  }
}
