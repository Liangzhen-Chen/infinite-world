// 每次只从当时的真实投影重新打分。所有分支读同一个当前世界，绝不将另一选择写回或当成另一日的累计结果。
import assert from 'node:assert/strict';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual as equal } from 'node:util';
import { drawnAt,vesselHolds } from '../../server-plugin/rules/place/resource-field.mjs';
import { Router } from 'express';
import { init } from '../../server-plugin/index.mjs';
import {writePath} from '../../server-plugin/kernel/storage.mjs';
import {clone} from '../../server-plugin/kernel/bytes.mjs';
import {loadOf} from '../../server-plugin/rules/body/load.mjs';
import {bodyView} from '../../server-plugin/rules/body/body.mjs';
import { activityOf,runTransaction } from '../../server-plugin/kernel/transaction.mjs';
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
// 另用原版开局副本查询年龄，保留 js.advance 所用的开局时钟及状态。
const clock=clone(s);
function atDecision(d){
  const set=runTransaction(e,clock,tx=>writePath(clock,e.P.clock_minute(),d.at,tx));
  assert.ok(set.ok,set.code);
  assert.equal(clock.clock.minute,d.at);
  const {id,at}=d;
  const courses=needCourses(e,clock,id,at);
  const initial=c.residents[id].body;
  const stomach=Number(stomachRoom8(e,clock,id,at));
  const mass=Number(fixedUnits(bodyView(e,clock,id).massKg.value));
  const capacity=Number(fixedUnits(loadOf(e,clock,id).loadCapacityKg.value));
  assert.deepEqual([d.mass,d.capacity,d.stomach],[mass,capacity,stomach],JSON.stringify({id,at}));
  assert.equal(courses.length,d.needs.length);
  const needs=initial.needs.map((n,i)=>{
    const x=courses.find(v=>v.row.id===n.id);
    const awake=Number(x.awake),asleep=Number(x.asleep),reserve=Number(x.r);
    const actual=d.needs[i];
    assert.deepEqual([actual.id,actual.awake,actual.asleep,actual.r],[n.id,awake,asleep,reserve],JSON.stringify({id,at}));
    return {...n,awake,asleep,reserve};
  });
  return {...initial,mass,capacity,stomach,needs};
}
const unit=fixedUnits8(1);
const divUp=(n,d)=>(n+d-1n)/d;
const curves=Object.fromEntries(Object.entries(ruleValue(e.docData,'body','stomach').emptying).map(([k,v])=>[k,curvePoints(v)]));
const kind=p=>p.action ? typeof p.action==='string'?p.action:Object.keys(p.action)[0] : p.trade?'Trade':'Idle';
const simple=p=>kind(p)==='Walk'?{action:{Walk:{place:p.action.Walk.place}},time:p.time}:p;
const stages=['586029053','departure','freshness','piecePrecision','floor','reserve','benefit','market','vessel'];
const changes={}, transitions={}, firstByPerson=new Map(), examples=[];
const totals={rows:0,covered:0,routeSetsChanged:0,changes:0,duration:0,kind:0,room:0,fits:0,relief:0,minutes:0,alarm:0,mealChecks:0};
const add=(o,k)=>{o[k]=(o[k]??0)+1;};
const observations=new Map();
const checked=new Set();
const inFlight=new Map(),moves=new Map();
const log=(label,x)=>console.log('CHOICE',label,JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v));
let first,firstSwitch,firstRoom;

// 586029053 的取量与收益分别是 ceil(亏空/单件供给) 和 min(整份收益,严重度)。
// 后续每一列只换一个因素。顺序有关，差额只适用于本次选择。
const draws=new Map();
for(const place of Object.keys(c.sources))for(const d of drawnAt(e,s,place))draws.set(d.product,d);
const social=ruleValue(e.docData,'social','stow');
const isVessel=l=>c.items[l.resource]?.classes.includes(c.parameters.outfit.containerClass);
const keyOf=l=>[l.purpose,l.resource,l.key].join('/');
const stow=(l,direction,to=null,count=1)=>({action:{Stow:{owner:l.owner,key:keyOf(l),qty:direction==='pick'?1:Number(l.qty),direction,to}},time:count*social.minutes});
function available(d,l){
  const used=d.picking.filter(([owner,key])=>owner===l.owner&&key===keyOf(l)).reduce((n,[,,q])=>n+q,0);
  if(used)totals.contested=(totals.contested??0)+1;
  return Number(l.qty)>used;
}
function holds(l,draw){
  if(!isVessel(l))return 0;
  const qty=vesselHolds(e,s,{kind:'item',id:c.items[l.resource].item},draw);
  assert.equal(qty,c.items[l.resource].fits[draw.product]);
  return qty;
}
function roomFor(d,body,draw){
  const carried=d.lots.filter(l=>l.place===null);
  if(!draw.matter.needsContainer){
    const mass=BigInt(c.items[draw.product].mass);
    const load=carried.reduce((a,l)=>a+BigInt(l.qty)*BigInt(c.items[l.resource]?.mass??0),0n);
    const speed=q=>{
      const x=(load+q*mass)*BigInt(c.scale)/BigInt(body.capacity);
      let [a,b]=c.parameters.speed[0].map(BigInt);
      if(x<=a)return b;
      for(const p of c.parameters.speed.slice(1)){
        const [u,v]=p.map(BigInt);
        if(x<=u)return b+(v-b)*(x-a)/(u-a);
        a=u;b=v;
      }
      return b;
    };
    let lo=0n,hi=divUp(BigInt(body.capacity),mass)+1n;
    while(lo<hi){
      const mid=(lo+hi+1n)/2n;
      if(speed(mid)>=speed(0n))lo=mid;else hi=mid-1n;
    }
    return Number(lo);
  }
  const reserved=new Set(carried.filter(l=>l.instance&&d.orders.includes(l.resource)).map(l=>l.resource));
  const room=carried.reduce((sum,l)=>sum+Number(l.qty)*(l.resource===draw.product?-1:
    l.loose&&reserved.has(l.resource)?0:holds(l,draw)),0);
  assert.ok(room>=0);
  return room;
}
function tidy(d,body){
  if(d.site!==c.residents[d.id].home)return;
  const lots=d.lots.filter(l=>l.owner===d.id&&l.place===null&&isVessel(l)&&
    (l.loose?!d.orders.includes(l.resource)&&d.job!==l.resource:l.holding===social.carryKind));
  assert.deepEqual(d.extra,lots.slice(1).map(l=>[keyOf(l),Number(l.qty)]));
  if(lots.length)return {p:stow(lots[0],'put',body.household[0]??null,lots.length)};
}
// forHome 只归户能补需要、不能从取用点直接取得的散货，先留出全户富余量。
function homeCargo(d,body){
  const holder=body.household[0];
  if(!holder||!c.residents[d.id].home)return;
  const piece=(r,n)=>BigInt(c.items[r]?.supply[body.species]?.[n.id]??0)*unit/BigInt(n.r);
  const stock=new Map(d.pantry);
  for(const l of d.lots){
    const item=c.items[l.resource];
    if(l.place!==null||!l.loose||l.owner!==d.id||!item?.trade||item.medium||draws.has(l.resource))continue;
    const margins=d.needs.flatMap(n=>{
      const p=piece(l.resource,n);
      if(p<=0n||d.daily[n.i]<=0)return [];
      const energy=d.pantry.reduce((a,[r,q])=>a+BigInt(q)*piece(r,n),0n);
      const excess=energy-BigInt(d.daily[n.i])*BigInt(c.residents[d.id].buffer)/unit;
      return [Number(excess>0n?excess/p:0n)];
    });
    if(!margins.length)continue;
    const qty=Number(l.qty)-Math.min(stock.get(l.resource),...margins);
    if(qty>0)return stow({...l,qty},'put',holder);
  }
}
function safeReturn(d,body,time){
  return body.needs.every((n,i)=>{
    if(n.lethal===null)return true;
    const mark=n.marks.filter(m=>m<n.lethal).at(-1)??n.lethal;
    const left=minutesToReach(e,BigInt(d.needs[i].s),BigInt(mark),BigInt(n.awake));
    return d.needs[i].s<mark&&(left===null||left>2*time);
  });
}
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
        const draw=stage===8&&trip.products.includes(resource)?draws.get(resource):null;
        const holdsExtra=trip.lot&&draw?holds(trip.lot,draw):0;
        const spare=draw&&(!trip.lot||holdsExtra)?roomFor(d,body,draw)+holdsExtra:0;
        const plan=trip.lot?stow(trip.lot,'pick'):{action:{Walk:{place}},time:minutes};
        const cost=minutes+time+Number(spare>0)+(trip.lot?social.minutes:0);
        consider(plan,(benefit+piece*BigInt(spare))*BigInt(won+1),cost*(won+lost+2),resource,qty);
      }else{
        consider({action:{Ingest:{from,resource,qty}},time},benefit,time,resource,qty);
      }
    };
    if(n.sleep&&d.sleep)consider({action:'Sleep',time:d.sleep},s,d.sleep);
    for(const [from,resource,have] of d.hand)meal(resource,from,have);
    for(const [action,time,resource,qty] of d.harvest){
      const supply=BigInt(c.items[resource].supply[body.species][n.id]??0);
      if(supply>0n){
        const gain=stage===8?supply*unit/r*BigInt(qty):supply*BigInt(qty)*unit/r;
        if(stage===8){
          const w=action.Work, draw=draws.get(resource);
          const src=c.sources[w.point].find(x=>x.stock===w.stock);
          const have=d.hand.find(([f])=>equal(f.Field,[src.unit,src.stock]))[2];
          const method=Object.keys(c.parameters.methods).sort().find(k=>c.parameters.methods[k].kinds.includes(src.kind));
          assert.equal(w.method,method);
          assert.equal(qty,Math.min(roomFor(d,body,draw),Number(have)));
          assert.equal(w.asked,qty);
          assert.equal(time,Number(divUp(BigInt(c.items[resource].mass)*BigInt(qty),BigInt(c.parameters.methods[method].rate))));
        }
        consider({action,time},gain,time,resource,qty);
      }
    }
    const vessels=!pick&&stage===8?d.lots.filter(l=>l.place!==null&&isVessel(l)&&available(d,l)):[];
    if(!pick)for(const lot of [null,...vessels])for(const [site,place,minutes,products,stored] of routes){
      const seen=d.recall.find(([i,j,,,,fresh])=>i===site&&j===n.i&&(stage<2||fresh));
      const trip={place,minutes,lot,products,won:seen?.[3]??0,lost:seen?.[4]??0};
      if(stage===8){
        const gravity=i=>{
          const m=body.needs[i],j=body.needs.findIndex(x=>x.id===m.overflow);
          return m.marks.filter(k=>k<=d.needs[i].s).length+(j<0?0:gravity(j));
        };
        if(seen?.[6]!=null&&gravity(n.i)<=seen[6])continue;
        if(c.sources[place]?.length&&!products.length)continue;
        const helps=r=>Object.hasOwn(c.items[r]?.supply[body.species]??{},n.id);
        const home=c.residents[d.id].home===place?
          [...d.lots.filter(l=>l.owner===d.id).map(l=>l.resource),...d.personal,...d.house].sort().find(helps):null;
        const resource=seen?.[2]??home??(c.residents[d.id].known.includes(place)?products.find(helps):null);
        if(resource)meal(resource,null,Infinity,trip);
      }else for(const resource of [...products,...(seen?[seen[2]]:[]),...stored])meal(resource,null,Infinity,trip);
    }
    if(pick&&(!best||pick.benefit*best.den>best.benefit*pick.den))best=pick;
  }
  const cargo=stage===8&&homeCargo(d,body);
  if(cargo&&d.site===c.residents[d.id].home)return {p:cargo};
  if(stage===8&&(!best||kind(best.p)==='Sleep')){
    const put=tidy(d,body);
    if(put)return put;
  }
  if(best)return best;
  const home=routes.find(([,place])=>place===d.home);
  if(home&&(stage!==8||cargo&&safeReturn(d,body,home[2])))return {p:{action:{Walk:{place:d.home}},time:home[2]}};
  const idle=stage>=7&&d.market!==null?Math.min(d.idle??Infinity,d.market):d.idle;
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
  const key=JSON.stringify([d.id,d.at,choice.need,resource]);
  if(!checked.has(key)){
    checked.add(key);
    const course=needCourses(e,clock,d.id,d.at).find(x=>x.row.id===choice.need);
    const piece=pieceRelief(e,clock,d.id,it.item,course);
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
  const d=JSON.parse(line), body=atDecision(d);
  totals.rows++;
  for(const l of d.lots){
    assert.ok(l.owner===d.id||body.household.includes(l.owner)&&l.place===d.site&&d.site===c.residents[d.id].home);
    assert.ok(l.place===null||l.place===d.site);
  }
  const previous=moves.get(d.id);
  if(previous){
    const {due,instance,owner,place}=previous;
    assert.equal(d.at,due);
    const landed=d.lots.filter(l=>l.instance===instance);
    assert.equal(landed.length,1);
    assert.equal(landed[0].owner,owner);
    assert.equal(landed[0].place,place);
    moves.delete(d.id);
    if(inFlight.get(instance)===due)inFlight.delete(instance);
    add(totals,'landed');
  }
  const move=d.actual.action?.Stow;
  if(move){
    const l=d.lots.find(l=>move.owner===l.owner&&keyOf(l)===move.key);
    assert.ok(l);
    if(l.instance){
      assert.equal(move.qty,1);
      assert.ok(!inFlight.has(l.instance)||inFlight.get(l.instance)<=d.at);
      const owner=move.to??d.id,place=move.direction==='pick'?null:d.site;
      moves.set(d.id,{due:d.at+d.actual.time,instance:l.instance,owner,place});
      inFlight.set(l.instance,d.at+d.actual.time);
    }
  }
  if(d.offers||d.actual.trade)continue; // 只归因不含交易的可比决策。
  const variants=stages.map((_,i)=>score(d,body,i));
  const initial=variants[0],final=variants.at(-1);
  assert.deepEqual(final.p,simple(d.actual),JSON.stringify({at:d.at,id:d.id,computed:final.p,actual:d.actual}));
  totals.covered++;
  if(kind(final.p)==='Stow')add(totals,final.p.action.Stow.direction);
  if(kind(final.p)==='Work')add(totals,'take');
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
assert.equal(totals.covered,totals.rows);
for(const {due} of moves.values())assert.ok(due>c.at+c.day);
assert.ok(totals.landed>0);
assert.ok(totals.take>0&&totals.pick>0&&totals.put>0);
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
