// 与 cloud.mjs 同一县、同一开局，累计 JS 真实成交与死亡原因。
import assert from 'node:assert/strict';
import {openWorld,dead,townOf,logTap} from '../../tests/support/alive1-world.mjs';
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
const tap=logTap(g);
const fields=Object.values(c.sources).flat().filter(r=>r.product==='res_oats');
const stocks=()=>Object.fromEntries(fields.map(r=>[r.unit,Number(stockTakeAvailable(e,s,{unit:r.unit,stockResource:r.stock,product:r.product}))]));
let seq=0,sold=0,received=0;
const causes={};
for(let day=1;day<=140;day++){
  const out=g.advance(c.day);
  assert.ok(out.ok,out.code);
  for(const {verb,payload:p} of tap()){
    if(verb==='verb_entity_terminated'&&kinds[p.id])causes[p.source]=(causes[p.source]??0)+1;
  }
  for(const r of tradeRecords(e,s)){
    if(r.seq<seq)continue;
    assert.equal(r.seq,seq++);
    for(const l of r.legs)if(l.resource==='res_oats'){
      sold+=l.qty;
      if(kinds[l.giver]==='orgkind_village'&&r.parties.some(id=>kinds[id]==='orgkind_town'))received+=l.qty;
    }
  }
  if(day%10===0||day>=115){
    assert.deepEqual(conservationCheck(e,s),[]);
    console.log(JSON.stringify({day,live:residents.filter(id=>!dead(g,id)).length,causes,sold,received,stocks:stocks()}));
  }
}
