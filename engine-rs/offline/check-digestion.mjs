// 把观测到的真实摄入记录交给冻结 JS 的 stomachRoom8，直接查余量。只重建单个主体的胃，不推进旧世界。
import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { readFileSync, createReadStream } from 'node:fs';
import { Router } from 'express';
import { init } from '../../server-plugin/index.mjs';
import { fixedUnits8, fixedToNumber8, fixedMultiply8, fixedCurveAt } from '../../server-plugin/kernel/det-math.mjs';
import { writePath } from '../../server-plugin/kernel/storage.mjs';
import { runTransaction } from '../../server-plugin/kernel/transaction.mjs';
import { stomachRoom8 } from '../../server-plugin/rules/status/stomach.mjs';
import { pieceRelief } from '../../server-plugin/rules/status/ingest.mjs';
import { needCourses } from '../../server-plugin/rules/status/need.mjs';
import { intakeVolumes } from '../../server-plugin/rules/body/edible.mjs';
import { physicalItemOf } from '../../server-plugin/rules/economy/ledger.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';
import { dim } from '../../server-plugin/kernel/dimensions.mjs';

const game=await init(Router());
const {engine:e,state:s}=game;
const {county:c,opening:[row]}=JSON.parse(readFileSync(new URL('../target/day0/state.json',import.meta.url)));
const lodge=row.slots.lodge.indexOf(c.homes[row.slots.place[0]][0]);
assert.ok(game.act({act:row.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
const curves=ruleValue(e.docData,'body','stomach').emptying;
const end=m=>m.at+curves[m.matter].at(-1)[0];
const nonzero=m=>curves[m.matter].at(-1)[1]!==0;
function verify({at,id,meals,room}){
  const entries=meals.map(m=>({...m,liters:fixedToNumber8(BigInt(m.liters))}));
  const written=runTransaction(e,s,tx=>{
    writePath(s,e.P.clock_minute(),at,tx);
    writePath(s,e.P.stomach(id),entries,tx);
  });
  assert.ok(written.ok,written.code);
  assert.equal(s.clock.minute,at);
  const expected=stomachRoom8(e,s,id,at);
  assert.equal(BigInt(room),expected,JSON.stringify({id,at,meals,room}));
  return expected;
}

const boundary=JSON.parse(readFileSync(process.env.COUNTY_DIGESTION));
const [initial]=boundary.projected;
assert.equal(initial.meals.length,1);
assert.ok(nonzero(initial.meals[0]));
const deadline=end(initial.meals[0]);
for(const group of Object.values(boundary)){
  assert.deepEqual(group.map(d=>d.at),[deadline-1,deadline,deadline+1]);
  group.forEach(verify);
}
assert.deepEqual(boundary.original,boundary.restored);
console.log('DIGEST targeted',JSON.stringify({deadline,oneMeal:boundary.projected.map(d=>d.room),
  live:boundary.original.map(d=>d.room),restored:boundary.restored.map(d=>d.room)}));

const counts={decisions:0,meals:0,atNonzeroEnd:0,pastNonzeroEnd:0,precisionOnly:0,quantityPrecisionOnly:0,quantityWithExpired:0};
const people=new Set(),expired=new Set();
const oldPoints=Object.fromEntries(Object.entries(curves).map(([name,points])=>
  [name,points.map(([minute,share])=>[BigInt(minute),fixedUnits8(share)])]));
let example;
for await(const line of createInterface({input:createReadStream(process.env.COUNTY_DECISIONS)})){
  const d=JSON.parse(line);
  const {id,at,meals}=d;
  const reset=runTransaction(e,s,tx=>{
    writePath(s,e.P.clock_minute(),at,tx);
    writePath(s,e.P.stomach(id),[],tx);
  });
  assert.ok(reset.ok,reset.code);
  const capacity=stomachRoom8(e,s,id,at);
  assert.equal(Number(capacity),d.stomach);
  const actual=verify(d);
  counts.decisions++;
  people.add(id);
  const newest=Math.max(...meals.map(m=>m.at));
  for(const m of meals){
    assert.ok(newest<end(m),'过期记录在下一餐后仍被保存');
    if(at>=end(m)&&nonzero(m)){
      expired.add(JSON.stringify([id,m.at,m.matter]));
      if(at===end(m))counts.atNonzeroEnd++;
      else counts.pastNonzeroEnd++;
    }
  }
  // 两个只读对照，分别只换插值、以及连同已到期但还没到下次摄入清理的记录一起计算。
  const oldRoom=keep=>meals.reduce((r,m)=>!keep&&at>=end(m)?r:
    r-fixedMultiply8(BigInt(m.liters),fixedCurveAt(oldPoints[m.matter],BigInt(at-m.at))),
    capacity);
  const earlier=oldRoom(false);
  if(earlier!==actual)counts.precisionOnly++;
  const eat=d.actual.action?.Ingest;
  if(!eat)continue;
  counts.meals++;
  const it=physicalItemOf(e,eat.resource);
  const mass=Number(dim(e,s,'item',it,'massKg').value);
  const volume=[...intakeVolumes(e,s,it,mass).values()].reduce((v,n)=>v+n,0n);
  const stock=BigInt(d.hand.find(([from])=>JSON.stringify(from)===JSON.stringify(eat.from))[2]);
  const courses=needCourses(e,s,id,at);
  const supported=d.needs.filter(n=>n.felt).flatMap(n=>{
    const piece=pieceRelief(e,s,id,it,courses.find(o=>o.row.id===n.id));
    if(!piece)return [];
    const take=room=>[BigInt(n.takes)/piece,stock,room/volume].reduce((a,b)=>a<b?a:b);
    return [{qty:take(actual),old:take(earlier),stale:take(oldRoom(true))}];
  });
  const matches=supported.filter(q=>q.qty===BigInt(eat.qty));
  assert.ok(matches.length,JSON.stringify({id,at,eat,room:d.room}));
  if(matches.every(q=>q.old!==q.qty)){
    counts.quantityPrecisionOnly++;
    example??={id,at,resource:eat.resource,previous:String(matches[0].old),corrected:eat.qty};
  }
  if(matches.every(q=>q.stale!==q.qty))counts.quantityWithExpired++;
}
assert.equal(people.size,Object.keys(c.residents).length);
assert.ok(counts.meals>0);
console.log('DIGEST natural',JSON.stringify({...counts,residents:people.size,distinctExpired:expired.size,example}));
