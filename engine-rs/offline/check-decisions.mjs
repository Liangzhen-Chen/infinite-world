// 每次只从当时的真实投影重新打分。所有分支读同一个当前世界，绝不将另一选择写回或当成另一日的累计结果。
import assert from 'node:assert/strict';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual as equal } from 'node:util';
import { Router } from 'express';
import { init } from '../../server-plugin/index.mjs';
import { activityOf } from '../../server-plugin/kernel/transaction.mjs';
import { fixedUnits, fixedUnits8, fixedToNumber, fixedMultiply8, fixedCurveAt } from '../../server-plugin/kernel/det-math.mjs';
import { pieceRelief, mealAhead } from '../../server-plugin/rules/status/ingest.mjs';
import { needCourses, minutesToReach } from '../../server-plugin/rules/status/need.mjs';
import { stomachRoom8 } from '../../server-plugin/rules/status/stomach.mjs';
import { intakeMinutes } from '../../server-plugin/rules/body/edible.mjs';
import { curvePoints } from '../../server-plugin/rules/body/body.mjs';
import { ruleValue } from '../../server-plugin/rules/load/registry.mjs';

const {county:c,opening:[row]}=JSON.parse(readFileSync(new URL('../target/day0/state.json',import.meta.url)));
const js=await init(Router());
const {engine:e,state:s}=js;
const lodge=row.slots.lodge.indexOf(c.homes[row.slots.place[0]][0]);
assert.ok(js.act({act:row.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
assert.equal(s.clock.minute,c.at);
const unit=fixedUnits8(1);
const divUp=(n,d)=>(n+d-1n)/d;
const curves=Object.fromEntries(Object.entries(ruleValue(e.docData,'body','stomach').emptying).map(([k,v])=>[k,curvePoints(v)]));
const kind=p=>p.action ? typeof p.action==='string'?p.action:Object.keys(p.action)[0] : p.trade?'Trade':'Idle';
const simple=p=>kind(p)==='Walk'?{action:{Walk:{place:p.action.Walk.place}},time:p.time}:p;
const stages=['586029053','departure','freshness','piecePrecision','floor','reserve','benefit','market'];
const changes={}, transitions={}, firstByPerson=new Map(), examples=[];
const totals={rows:0,covered:0,routeSetsChanged:0,changes:0,duration:0,kind:0,room:0,fits:0,relief:0,minutes:0,alarm:0,mealChecks:0};
const add=(o,k)=>{o[k]=(o[k]??0)+1;};
const observations=new Map();
const checked=new Set();
const log=(label,x)=>console.log('CHOICE',label,JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v));
let first,firstSwitch,firstRoom;

// 586029053 的取量与收益分别是 ceil(亏空/单件供给) 和 min(整份收益,严重度)。
// 后续每一列只换一个因素。顺序有关，差额只适用于本次选择。
function score(d,body,stage){
  let best=null;
  const routes=stage===0&&d.previous!==null?d.previous:d.trips;
  for(const n of d.needs.filter(n=>n.felt)){
    let pick=null;
    const consider=(p,benefit,cost,resource,qty)=>{
      const den=BigInt(cost)*BigInt(n.left);
      if(!pick||benefit*pick.den>pick.benefit*den)pick={p,benefit,den,resource,qty,need:n.id};
    };
    const r=BigInt(n.r),s=BigInt(n.s);
    const meal=(resource,from,have,trip)=>{
      const item=c.items[resource];
      const supply=BigInt(item?.supply[body.species]?.[n.id]??0);
      if(supply<=0n)return;
      const volume=Object.values(item.volumes).reduce((a,b)=>a+b,0);
      if(volume<=0)return;
      const piece=supply*unit/r;
      if(stage>=3&&piece===0n)return;
      const needed=stage<3?divUp(r*s/unit,supply):stage===3?divUp(s,piece):
        (stage===4?s:BigInt(n.takes))/piece;
      const qty=Math.min(Number(needed),Math.floor(d.room/volume),Number(have));
      if(!qty)return;
      const pace=c.parameters.pace[Object.keys(item.volumes).sort()[0]];
      const time=Number(divUp(BigInt(item.mass)*BigInt(qty),BigInt(pace)));
      const batch=supply*BigInt(qty)*unit/r;
      const benefit=stage>=6?piece*BigInt(qty):batch<s?batch:s;
      if(trip){
        const {place,minutes,won,lost}=trip;
        consider({action:{Walk:{place}},time:minutes},benefit*BigInt(won+1),(minutes+time)*(won+lost+2),resource,qty);
      }else{
        consider({action:{Ingest:{from,resource,qty}},time},benefit,time,resource,qty);
      }
    };
    if(n.sleep&&d.sleep)consider({action:'Sleep',time:d.sleep},s,d.sleep);
    for(const [from,resource,have] of d.hand)meal(resource,from,have);
    for(const [action,time,resource,qty] of d.harvest){
      const supply=BigInt(c.items[resource].supply[body.species][n.id]??0);
      if(supply>0n)consider({action,time},supply*BigInt(qty)*unit/r,time,resource,qty);
    }
    if(!pick)for(const [site,place,minutes,products,stored] of routes){
      const seen=d.recall.find(([i,j,,,,fresh])=>i===site&&j===n.i&&(stage<2||fresh));
      const trip={place,minutes,won:seen?.[3]??0,lost:seen?.[4]??0};
      for(const resource of [...products,...(seen?[seen[2]]:[]),...stored])meal(resource,null,Infinity,trip);
    }
    if(pick&&(!best||pick.benefit*best.den>best.benefit*pick.den))best=pick;
  }
  if(best)return best;
  const home=routes.find(([,place])=>place===d.home);
  if(home)return {p:{action:{Walk:{place:d.home}},time:home[2]}};
  const idle=stage===7&&d.market!==null?Math.min(d.idle??Infinity,d.market):d.idle;
  return {p:{idle}};
}

function checkFrozen(d,body,choice){
  // 从冻结 JS 的真实规则行取出原单位、排空曲线与阈值，代入已记录的分钟和身体状态。
  const rest=d.meals.reduce((sum,m)=>{
    const share=fixedToNumber(fixedCurveAt(curves[m.matter],fixedUnits(d.at-m.at)));
    return sum+fixedMultiply8(BigInt(m.liters),fixedUnits8(share));
  },0n);
  const room=Math.max(0,body.stomach-Number(rest));
  if(room!==d.room){totals.room++;firstRoom??={id:d.id,at:d.at,room,rust:d.room};}
  if(kind(choice.p)==='Idle'){
    const waits=body.needs.flatMap((n,i)=>[...n.marks,n.feel].filter(x=>x!==null&&x>d.needs[i].s)
      .map(x=>minutesToReach(e,BigInt(d.needs[i].s),BigInt(x),BigInt(n.awake))).filter(x=>x!==null));
    if((waits.length?Math.min(...waits):null)!==d.idle)totals.alarm++;
  }
  if(kind(choice.p)!=='Ingest')return;
  totals.mealChecks++;
  const {resource,qty}=choice;
  const it=c.items[resource];
  const key=JSON.stringify([d.id,choice.need,resource]);
  if(!checked.has(key)){
    checked.add(key);
    const course=needCourses(e,s,d.id,c.at).find(x=>x.row.id===choice.need);
    const piece=pieceRelief(e,s,d.id,it.item,course);
    if(piece*BigInt(qty)!==choice.benefit)totals.relief++;
  }
  const volume=Object.values(it.volumes).reduce((a,b)=>a+b,0);
  const need=d.needs.find(n=>n.id===choice.need);
  const piece=choice.benefit/BigInt(qty);
  const have=d.hand.find(([from])=>equal(from,choice.p.action.Ingest.from))[2];
  if(Math.min(Number(have),Number(BigInt(need.takes)/piece),Math.floor(room/volume))!==qty)totals.fits++;
  if(intakeMinutes(e,s,it.item,fixedToNumber(BigInt(it.mass)*BigInt(qty)))!==choice.p.time)totals.minutes++;
}

for await(const line of createInterface({input:createReadStream(process.env.COUNTY_DECISIONS)})){
  const d=JSON.parse(line), body=c.residents[d.id].body;
  totals.rows++;
  if(d.offers||d.actual.trade)continue; // 只归因不含交易的可比决策。
  const variants=stages.map((_,i)=>score(d,body,i));
  const initial=variants[0],final=variants.at(-1);
  assert.deepEqual(final.p,simple(d.actual),JSON.stringify({at:d.at,id:d.id,computed:final.p,actual:d.actual}));
  totals.covered++;
  checkFrozen(d,body,final);
  if(d.previous!==null)totals.routeSetsChanged++;
  const delta=stages.filter((_,i)=>i&&!equal(variants[i-1].p,variants[i].p));
  for(const name of delta)add(changes,name);
  const event={id:d.id,at:d.at,elapsed:d.at-c.at,old:initial.p,current:final.p,delta};
  if(!equal(initial.p,final.p)){
    totals.changes++;
    const type=kind(initial.p)+'->'+kind(final.p);
    add(transitions,type);
    if(initial.p.time!==final.p.time)totals.duration++;
    if(kind(initial.p)!==kind(final.p)){totals.kind++;firstSwitch??=event;}
    if(!firstByPerson.has(d.id))firstByPerson.set(d.id,event);
    first??={...event,site:d.site,room:d.room,need:d.needs.find(n=>n.id===(final.need??initial.need)),
      oldEstimate:initial.qty,newEstimate:final.qty,resource:final.resource??initial.resource};
  }
  if(first?.id===d.id&&examples.length<5)examples.push(event);
  if(first&&d.at===first.at)observations.set(d.id,final.p);
}
assert.ok(totals.covered>0);
log('coverage',{...totals,pieceChecks:checked.size,peopleWithChanges:firstByPerson.size});
log('stages',{changes,transitions});
log('first',first);
log('firstSwitch',firstSwitch);
log('subsequentActualInputs',examples);
log('firstRoomDifference',firstRoom);
if(first){
  // 冻结 JS 只走真实开局到首次分歧这一小段，单独查当刻的决定和供给。没有历史 Rust 进程。
  const result=js.advance(first.elapsed);
  assert.equal(s.clock.minute,first.at,JSON.stringify(result));
  const a=activityOf(e,s,first.id);
  const course=needCourses(e,s,first.id,first.at).find(x=>x.row.id===first.need?.id);
  const item=c.items[first.resource]?.item;
  const food=item&&course?mealAhead(e,s,first.id,item,course):null;
  const piece=item&&course?pieceRelief(e,s,first.id,item,course):null;
  const effect=a?.effects[0];
  log('frozenFirst',{at:s.clock.minute,id:first.id,start:a?.start,due:a?.due,effect,
    wake:s.minds[first.id]?.wake,room:stomachRoom8(e,s,first.id,first.at),
    s:course?.s,takes:course?.takes,r:course?.r,piece,
    meal:food&&piece?{qty:food.relief/piece,minutes:food.minutes}:null});
  log('sameMinute',{decisions:observations.size,jsActivitiesStarted:[...observations.keys()].filter(id=>activityOf(e,s,id)?.start===first.at).length});
}
