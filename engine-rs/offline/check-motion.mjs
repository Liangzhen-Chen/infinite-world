// 用真实出发切片调用冻结 JS。只输入时钟、已结算状态、所在格和随身账，
// 不把 Rust 的负重、步速、距离或档位当作预期值。原版自然轨迹另核出发和到达时刻。
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
import {createReadStream} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {runTransaction} from '../../server-plugin/kernel/transaction.mjs';
import {writePath,setEntityProp} from '../../server-plugin/kernel/storage.mjs';
import {dim} from '../../server-plugin/kernel/dimensions.mjs';
import {fixedToNumber8,fixedUnits,fixedMultiply,fixedSqrtInt} from '../../server-plugin/kernel/det-math.mjs';
import {loadOf,moveSpeedOf,dimKeyOf} from '../../server-plugin/rules/body/load.mjs';
import {bodyOf,capabilityFact} from '../../server-plugin/rules/body/body.mjs';
import {SPECIES_KIND} from '../../server-plugin/rules/body/body-plan.mjs';
import {ruleValue} from '../../server-plugin/rules/load/registry.mjs';
import {governorOf} from '../../server-plugin/rules/polity/govern.mjs';
import {roadBetween} from '../../server-plugin/rules/travel/routes.mjs';
import {localWalk} from '../../server-plugin/rules/travel/trip.mjs';
import {landSeedKey} from '../../server-plugin/rules/travel/position.mjs';
import {landCell,zoneAt} from '../../server-plugin/rules/place/zone.mjs';
import {groundStoreyAt} from '../../server-plugin/rules/place/heightfield.mjs';
import {c,opening} from './browser.mjs';

const game=await init(Router());
const {engine:e,state:s}=game;
const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
assert.ok(game.act({act:opening.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
const gait=ruleValue(e.docData,'travel','localTripGait');
const driver=dimKeyOf(e,e.vocab.families.gait.entries[gait].drivenBy);
const seat=p=>dim(e,s,'org',governorOf(e,s,p).org,'seat').value;
const gate=p=>landCell(e,s,{place:p,kind:e.bake.placeTree.kind,coarse:true,seedKey:landSeedKey(e,s,p,0)});
const cell=fixedUnits(ruleValue(e.docData,'grid','cellM'));
function segment(a,to,speed){
  const footprint=e.bake.footprints.cellsOf(to);
  const squares=(footprint.length?footprint:[gate(to)]).filter(b=>a.w===b.w)
    .map(b=>BigInt(b.x-a.x)**2n+BigInt(b.y-a.y)**2n).reduce((x,y)=>x<y?x:y);
  return squares===0n?0:Number(1n+fixedSqrtInt(squares*cell*cell-1n)/speed);
}
let total=0,modified=0,between=0;
for await(const line of createInterface({input:createReadStream(process.argv[2]).pipe(createGunzip())})){
  if(!line.startsWith('DEPART '))continue;
  const d=JSON.parse(line.slice('DEPART '.length));
  const {id,at,from,to,held,levels}=d;
  const tag=JSON.stringify({at,id,from,to});
  const cellAt=e.bake.footprints.cellsOf(from).find(p=>p.w===d.pos.w&&p.x===d.pos.x&&p.y===d.pos.y);
  const pos={...d.pos,z:cellAt?.z??groundStoreyAt(e,d.pos),coarse:true};
  assert.ok(Number.isInteger(pos.z),tag);
  const book={};
  for(const [purpose,resource,key,qty] of held){
    const account=((book[purpose]??={})[resource]??={});
    assert.ok(Number.isSafeInteger(qty)&&qty>0&&!Object.hasOwn(account,key),tag);
    account[key]=String(qty);
  }
  const result=runTransaction(e,s,tx=>{
    writePath(s,e.P.clock_minute(),at,tx);
    setEntityProp(s,id,'pos',pos,tx);
    writePath(s,e.P.accounts(id),book,tx);
    // 切片只含在身上的批次，不能再读创世时同号批次的落点。
    writePath(s,e.P.stockLots(id),{},tx);
    for(const [status,level] of levels){
      writePath(s,e.P.statuses_status(id,status),status,tx);
      writePath(s,e.P.statuses_severity(id,status),fixedToNumber8(BigInt(level)),tx);
    }
  });
  assert.ok(result.ok,tag+result.code);
  const load=loadOf(e,s,id);
  const speed=fixedUnits(moveSpeedOf(e,s,id,gait).value);
  const species=k=>dim(e,s,SPECIES_KIND,bodyOf(e,s,id).speciesId,k).value;
  const stride=fixedMultiply(fixedMultiply(fixedUnits(species('speedBase')),fixedUnits(species('gaits')[gait])),
    fixedUnits(capabilityFact(e,s,id,driver).value));
  const minutes=localWalk(e,s,{subject:id,place:to});
  const start=seat(zoneAt(e,s,pos)),end=seat(to);
  const road=roadBetween(e,s,start,end,at).metres;
  const segments=[segment(pos,start,speed),Number((road+speed-1n)/speed),end===to?0:segment(gate(end),to,speed)];
  const observed=[d.mass,d.capacity,d.stride,d.expectedSpeed,d.departureSpeed,d.minutes];
  const expected=[Number(fixedUnits(load.carriedKg.value)),Number(fixedUnits(load.loadCapacityKg.value)),
    Number(stride),Number(speed),Number(speed),minutes];
  assert.deepEqual(observed,expected,tag);
  assert.equal(segments.reduce((x,y)=>x+y),minutes,tag);
  total++;
  if(d.settled<at)between++;
  if(d.capacity!==d.base[0]||d.stride!==d.base[1]){
    modified++;
    console.log('MOTION',JSON.stringify({at,id,from,to,segments,expected,settled:d.settled,levels,held}));
  }
}
assert.ok(total>0&&modified>0&&between>0,JSON.stringify({total,modified,between}));
console.log('COVERAGE',JSON.stringify({total,modified,between}));
