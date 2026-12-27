// 所有报价、期限与去向都从 wire-v1 候选读。验证真实报价的续期、撤回、到期和离场。
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const {county:c,opening:[opening]}=JSON.parse(readFileSync(new URL('../target/day0/state.json',import.meta.url)));
const effect=a=>c.effects[c.actions[a.act].effects.success[0].family].outputs[0];
const env={...process.env,PORT:'0',IF_SAVE_ROOT:mkdtempSync(join(tmpdir(),'trade-'))};
const host=spawn(process.execPath,['../tools/host/serve.mjs'],{env,stdio:['ignore','pipe','inherit']});
try{
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('网页宿主未启动');})]);
  const {ready}=JSON.parse(line.toString());
  const send=async body=>{
    const response=await fetch(new URL('../menu',ready),{method:'POST',body:JSON.stringify(body)});
    assert.equal(response.status,200);
    return response.json();
  };
  const view=async()=>{
    const v=await send({payload:'ui',command:'view'});
    assert.equal(v.result,'ok');
    return v;
  };
  let v=await view();
  const action=(op,dir)=>v.menu.find(a=>effect(a).op===op&&(!dir||c.parameters.directions[effect(a).paramsRX.direction]===dir));
  async function act(row,slots,numbers={}){
    const result=await send({payload:'act',act:row.act,slots,numbers,stateSeq:v.stateSeq});
    assert.equal(result.result,'ok',JSON.stringify({row:row.act,slots,numbers,result}));
    v=await view();
    return result;
  }
  const home=c.homes[opening.slots.place[0]][0];
  await act(opening,{species:0,origin:0,place:0,lodge:opening.slots.lodge.indexOf(home)});
  const pick=action('stow','pick');
  const good=pick.slots.goods.findIndex(r=>c.items[r].trade&&Object.keys(c.items[r].fits).length===0);
  assert.ok(good>=0);
  await act(pick,{goods:good},{qty:1});
  const post=async duration=>{
    const a=action('offer.post');
    const goods=a.slots.goods.indexOf(pick.slots.goods[good]);
    const want=a.cascade.want.allow[goods][0];
    assert.notEqual(a.slots.goods[goods],a.slots.want[want]);
    const minutes=duration??a.numbers.minutes.default;
    const t=v.now.minute;
    await act(a,{goods,want},{qty:1,wantQty:1,minutes});
    const o=v.offers.find(o=>o.mine&&o.give.resource===a.slots.goods[goods]);
    assert.ok(o);
    assert.equal(o.expiresAtMinute,t+minutes);
    assert.equal(o.want.resource,a.slots.want[want]);
    assert.equal(o.maker,undefined);
    assert.equal(o.from,undefined);
    assert.equal(v.now.minute,t);
    return o;
  };
  const first=await post();
  const renew=action('offer.renew');
  const minutes=first.expiresIn+1;
  await act(renew,{offer:renew.slots.offer.indexOf(first.id)},{minutes});
  assert.equal(v.offers.find(o=>o.id===first.id).expiresAtMinute,first.expiresAtMinute+minutes);
  const cancel=action('offer.cancel');
  await act(cancel,{offer:cancel.slots.offer.indexOf(first.id)});
  assert.ok(!v.offers.some(o=>o.id===first.id));
  assert.equal(v.stall,undefined);
  const then=await post(1);
  await act(action('time'),{},{minutes:1});
  assert.ok(!v.offers.some(o=>o.id===then.id));
  assert.equal(v.stall,undefined);
  const live=await post();
  const old=v.here.place;
  const walk=action('walk');
  const other=walk.slots.place.findIndex(p=>c.places[p].town!==c.places[old].town);
  assert.ok(other>=0,JSON.stringify({origin:old,choices:walk.slots.place}));
  assert.equal(v.stall.count,1);
  assert.ok(v.stall.places.includes(walk.slots.place[other]));
  assert.ok(!v.stall.places.includes(old));
  await act(walk,{place:other});
  assert.equal(v.here.place,walk.slots.place[other]);
  assert.ok(!v.offers.some(o=>o.id===live.id));
  assert.equal(v.stall,undefined);
  assert.ok(v.memory.records.some(r=>r.event?.type==='closedOnDeparture'));
  assert.ok(v.self.stored.some(l=>l.place===old&&l.seenAgo>0));
  assert.ok(v.scene.sources.every(src=>src.place!==old));
  assert.equal((await send({payload:'ui',command:'view',subject:old})).result,'ok');
  const hidden=Object.keys(c.places).find(p=>!c.places[p].landmark&&p!==old&&!v.here.chain.includes(p)&&p!==c.places[p].town);
  assert.ok(hidden);
  assert.equal((await send({payload:'ui',command:'view',subject:hidden})).result,'rejected');
  console.log('MARKET listing renewed, cancelled, expired and withdrawn on travel',old,v.here.place,v.now.minute);
}finally{host.kill();}
