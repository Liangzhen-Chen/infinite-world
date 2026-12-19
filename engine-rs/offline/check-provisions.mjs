// 真账与主观数分列。只把开局规则、本人需要和家属自述交给原版定点运算。
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
import {createReadStream} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {fixedDivide8,fixedMultiply8} from '../../server-plugin/kernel/det-math.mjs';
import {householdDaily} from '../../server-plugin/rules/economy/surplus.mjs';
import {bidTotal} from '../../server-plugin/rules/economy/trade-mind.mjs';
import {c} from './browser.mjs';

const [file,...subjects]=process.argv.slice(2);
const houses=new Set(subjects.flatMap(id=>c.residents[id].body.household));
const people=Object.keys(c.residents).filter(id=>c.residents[id].body.household.some(h=>houses.has(h)));
assert.ok(subjects.length&&subjects.every(id=>people.includes(id)));
if(file==='--members'){
  console.log(people.join(','));
}else{
  // 冻结引擎在装配时按世界表安装定点常量。此处既不创建角色，也不推进时钟。
  await init(Router());
  const ceil=(a,b)=>(a+b-1n)/b;
  const min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
  let bids=0;
  for await(const line of createInterface({input:createReadStream(file).pipe(createGunzip())})){
    if(!line.startsWith('BID '))continue;
    const x=JSON.parse(line.slice(4));
    if(!people.includes(x.id))continue;
    const course=(awake,reserve)=>({row:{id:x.need},awake:BigInt(awake),r:BigInt(reserve)});
    const daily=householdDaily(x.family.map(([a,r])=>course(a,r)),course(x.awake,x.reserve));
    const relief=(name,species,r)=>fixedDivide8(BigInt(c.items[name].supply[species][x.need]??0),BigInt(r));
    const piece=relief(x.good,x.species,x.reserve);
    assert.ok(piece>0n);
    const stock=x.pantry.filter(([name])=>name===x.good).reduce((n,[,q])=>n+BigInt(q),0n);
    // 原版 withDependents 只代买没钱且已感到短缺的家人所需，逐人进位后折回本人单位。
    const threshold=c.residents[x.id].body.needs.find(n=>n.id===x.need).feel;
    let wanted=x.severity>0&&x.severity>=(threshold??0)?BigInt(x.severity):0n;
    for(const [,reserve,,severity,felt,medium,species] of x.family){
      if(!felt||medium)continue;
      if(x.pantry.some(([name,q])=>q>0&&relief(name,species,reserve)>0n))continue;
      const each=relief(x.good,species,reserve);
      if(each>0n)wanted+=ceil(BigInt(severity),each)*piece;
    }
    assert.deepEqual([x.feel,x.stock,x.wanted],[threshold,Number(stock),Number(wanted)],line);
    const n=max(1n,ceil(fixedMultiply8(daily,BigInt(c.residents[x.id].buffer)),piece));
    const sought=x.family.reduce((sum,k)=>sum+BigInt(k[2]),0n);
    const room=n-stock-sought;
    const needs=c.residents[x.id].body.needs;
    const lethal=id=>{
      const row=needs.find(n=>n.id===id);
      return row.lethal!==null||row.overflow!==null&&lethal(row.overflow);
    };
    assert.equal(x.deadly,lethal(x.need));
    const purse=BigInt(x.deadly?x.wallet:x.purse);
    const deficit=ceil(wanted,piece);
    const qty=max(deficit,min(n/purse,max(0n,room)));
    const price=bidTotal(purse,qty,n,x.reference===null?null:BigInt(x.reference),wanted);
    assert.deepEqual([x.daily,x.count,x.purse,x.qty,x.price],[daily,n,purse,qty,price].map(Number),line);
    console.log(JSON.stringify({...x,piece:Number(piece),sought:Number(sought),room:Number(room),deficit:Number(deficit)}));
    bids++;
  }
  assert.ok(bids>0,'受查家庭必须发生真实报价');
}
