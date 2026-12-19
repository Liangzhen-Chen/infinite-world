// 对比南京实跑的逐人轨迹。与计时分开，原始轨迹只读，不从缺失的原版字段推测成交或续期。
import {createReadStream} from 'node:fs';
import {createInterface} from 'node:readline';
import {isDeepStrictEqual} from 'node:util';
import assert from 'node:assert/strict';
import {c} from './browser.mjs';

const [rust,js,...extra]=process.argv.slice(2);
assert.ok(rust&&js&&!extra.length,'node offline/compare-trace.mjs rust-trace.log new-25ba.ndjson');
const names=Object.keys(c.residents);
const timeline=async(path,prefix)=>{
  const people=new Map(names.map(id=>[id,[]]));
  let count=0,last=-1;
  const first={};
  for await(const line of createInterface({input:createReadStream(path)})){
    if(!line.startsWith(prefix))continue;
    const [at,id,site,op,due,created,orders]=JSON.parse(line.slice(prefix.length));
    assert.ok(at>=last&&people.has(id)&&Array.isArray(orders));
    last=at;
    const row=[at,id,site,op,due,created,orders.sort()];
    const seq=people.get(id);
    assert.ok(!seq.length||seq.at(-1)[0]<at);
    seq.push(row);
    count++;
    const note=k=>{first[k]??={row,previous:seq.at(-2)};};
    if(created>0)note('listingOrCounter');
    if(orders.length)note('orderMemory');
    if(op==='craft')note('craft');
  }
  assert.ok(count&&Array.from(people.values()).every(seq=>seq.length));
  return {count,first,people};
};
const a=await timeline(rust,'DECISION '),b=await timeline(js,'');
const days=new Map();
const first={};
for(const id of names){
  const r=a.people.get(id),f=b.people.get(id);
  let i=0,j=0;
  while(i<r.length||j<f.length){
    const at=Math.min(r[i]?.[0]??Infinity,f[j]?.[0]??Infinity);
    const date=Math.floor(at/c.day);
    if(!days.has(date))days.set(date,{date,rust:0,js:0,same:0,op:0,offer:0,orders:0});
    const d=days.get(date);
    const x=r[i]?.[0]===at?r[i]:null,y=f[j]?.[0]===at?f[j]:null;
    if(x)d.rust++;
    if(y)d.js++;
    const diff=k=>{
      d[k]++;
      if(!first[k]||first[k].at>at)first[k]={at,id,rust:x,js:y,priorRust:r[i-1],priorJS:f[j-1]};
    };
    if(isDeepStrictEqual(x,y))d.same++;
    else{
      if(!isDeepStrictEqual(x?.slice(2,5),y?.slice(2,5)))diff('op');
      if((x?.[5]??0)!==(y?.[5]??0))diff('offer');
      if(!isDeepStrictEqual(x?.[6]??[],y?.[6]??[]))diff('orders');
    }
    if(x)i++;
    if(y)j++;
  }
}
for(const d of [...days.values()].sort((a,b)=>a.date-b.date))console.log(JSON.stringify(d));
console.log(JSON.stringify({first,rust:a.first,js:b.first,rustRows:a.count,jsRows:b.count}));
assert.deepEqual(first,{},'两端存在逐人轨迹偏差，以上为首处及上一次决策');
