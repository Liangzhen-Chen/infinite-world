// 两套真实开局在完全相同时间和人物上的动作对照。每人分开比，避免错一行导致余下全部错位。
import assert from 'node:assert/strict';
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {isDeepStrictEqual} from 'node:util';
import {c} from './browser.mjs';
const [rust,js]=process.argv.slice(2);
const read=path=>createInterface({input:createReadStream(path)});
const rows=new Map(),counts={},points={},effects=new Map(),details=new Map();
const tag=p=>{
  const a=p.action;
  if(!a)return 'idle';
  if(a.Ingest)return a.Ingest.from.Field?'ingest.stock':'ingest';
  if(a.Work)return 'take';
  return (typeof a==='string'?a:Object.keys(a)[0]).toLowerCase();
};
let first,firstTake,firstAmount,firstBody,matched=0,decisions=0;
const mismatch=(at,actual,frozen,more)=>{
  if(!first||at<first.at)first={at,actual,frozen,...more};
};
for await(const line of read(js)){
  const row=JSON.parse(line);
  const [at,id,,op]=row;
  assert.ok(c.residents[id]);
  const key=JSON.stringify([at,id]);
  assert.ok(!rows.has(key));
  rows.set(key,row.slice(0,5));
  effects.set(key,row[7]);
  details.set(key,row[8]);
  if(op==='take')firstTake??=row;
}
assert.ok(firstTake);
const size=rows.size;
const previous=new Map();
for await(const line of read(rust)){
  const d=JSON.parse(line);
  const {at,id,site,actual:p}=d;
  const op=tag(p);
  const actual=[at,id,site,op,p.time?at+p.time:p.idle?at+p.idle:null];
  const k=JSON.stringify([at,id]);
  const frozen=rows.get(k);
  decisions++;
  counts[op]=(counts[op]??0)+1;
  const effect=effects.get(k);
  const detail=details.get(k);
  if(detail&&!firstBody){
    for(const [need,severity,takes,awake,reserve] of detail.courses){
      const n=d.needs.find(v=>v.id===need);
      if(awake!==n.awake||reserve!==n.r||severity!==n.s||takes!==n.takes||d.room!==detail.room){
        firstBody={at,id,js:{need,severity,takes,awake,reserve,room:detail.room},rust:{n,room:d.room}};
        break;
      }
    }
  }
  const amount=p.action?.Ingest?.qty??p.action?.Stow?.qty;
  if(!firstAmount&&effect?.qty!=null&&Number(effect.qty)!==amount)firstAmount={at,id,p,effect,detail:details.get(k),rsNeeds:d.needs,hand:d.hand,room:d.room,initial:c.residents[id].body.needs};
  const work=p.action?.Work;
  if(work){
    const src=c.sources[work.point].find(x=>x.stock===work.stock);
    const key=JSON.stringify([src.product,src.vessel]);
    points[key]=(points[key]??0)+1;
  }
  if(isDeepStrictEqual(actual,frozen))matched++;
  else mismatch(at,actual,frozen??null,{previous:previous.get(id),p,effect,needs:d.needs,
    routes:d.trips.map(t=>t.slice(1,4)),picking:d.picking});
  rows.delete(k);
  previous.set(id,actual);
}
for(const row of rows.values())mismatch(row[0],null,row);
assert.equal(previous.size,Object.keys(c.residents).length);
assert.ok(decisions>0&&size>0&&counts.take>0);
console.log('FROZEN-VS-RUST',JSON.stringify({size,decisions,matched,counts,points,firstTake,firstAmount,firstBody,first:first??null}));
