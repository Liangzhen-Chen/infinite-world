// 对照旧统计的同一批行。旧 check-decisions 保留所有餐次，冻结 mealsOf 在曲线末点即排除。
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
import {createReadStream,readFileSync} from 'node:fs';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {fixedUnits,fixedUnits8,fixedToNumber,fixedMultiply8,fixedCurveAt} from '../../server-plugin/kernel/det-math.mjs';
import {curvePoints} from '../../server-plugin/rules/body/body.mjs';
import {pieceRelief} from '../../server-plugin/rules/status/ingest.mjs';
import {needCourses} from '../../server-plugin/rules/status/need.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';
import {c,opening} from './browser.mjs';

const js=await init(Router());
const {engine:e,state:s}=js;
const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
assert.ok(js.act({act:opening.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
const emptying=ruleValue(e.docData,'body','stomach').emptying;
const curves=new Map(Object.entries(emptying).map(([k,v])=>[k,curvePoints(v)]));
const counts={rows:0,meals:0,expiredRoom:0,expiredFits:0,room:0,fits:0};
for await(const line of createInterface({input:createReadStream(process.env.COUNTY_DECISIONS)})){
  const d=JSON.parse(line);
  const body=c.residents[d.id].body;
  const used=m=>fixedMultiply8(BigInt(m.liters),fixedUnits8(fixedToNumber(fixedCurveAt(curves.get(m.matter),fixedUnits(d.at-m.at)))));
  const live=m=>d.at-m.at<emptying[m.matter].at(-1)[0];
  const room=meals=>Math.max(0,body.stomach-Number(meals.reduce((sum,m)=>sum+used(m),0n)));
  const exact=room(d.meals.filter(live)),stale=room(d.meals);
  counts.rows++;
  if(stale!==d.room)counts.expiredRoom++;
  if(exact!==d.room)counts.room++;
  assert.equal(exact,d.room,JSON.stringify({at:d.at,id:d.id}));
  const meal=d.actual.action?.Ingest;
  if(!meal)continue;
  counts.meals++;
  const it=c.items[meal.resource];
  const courses=needCourses(e,s,d.id,c.at);
  const stock=BigInt(d.hand.find(([from])=>JSON.stringify(from)===JSON.stringify(meal.from))[2]);
  const volume=BigInt(Object.values(it.volumes).reduce((a,b)=>a+b));
  const fits=available=>d.needs.some(n=>{
    if(!n.felt)return false;
    const piece=pieceRelief(e,s,d.id,it.item,courses.find(o=>o.row.id===n.id));
    if(!piece)return false;
    return [stock,BigInt(n.takes)/piece,BigInt(available)/volume].reduce((x,y)=>x<y?x:y)===BigInt(meal.qty);
  });
  if(!fits(stale))counts.expiredFits++;
  if(!fits(exact))counts.fits++;
}
const prefix='CHOICE coverage ';
const old=JSON.parse(readFileSync(process.env.COUNTY_CHOICE,'utf8').split('\n').find(x=>x.startsWith(prefix)).slice(prefix.length));
assert.deepEqual([counts.rows,counts.meals,counts.expiredRoom,counts.expiredFits],[old.covered,old.mealChecks,old.room,old.fits]);
assert.ok(counts.rows>0&&counts.meals>0);
assert.deepEqual([counts.room,counts.fits],[0,0]);
console.log('EXACT',JSON.stringify(counts));
