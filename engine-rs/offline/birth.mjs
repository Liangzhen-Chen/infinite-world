// 同一出身在不同真实住处分别走两端菜单，核对脚下与离开后的本人存货。
import assert from 'node:assert/strict';
import {Router} from 'express';
import {init} from '../../server-plugin/index.mjs';
import {browser,c,opening} from './browser.mjs';

const {slots}=opening;
const locations=slots.place.flatMap((town,place)=>c.homes[town].map(home=>({place,lodge:slots.lodge.indexOf(home)})));
assert.ok(new Set(locations.map(x=>x.lodge)).size>1);
const first=locations[0],other=locations.findLast(x=>x.lodge!==first.lodge);
function stored(rows){
  return rows.map(({resource,purpose,balance,place,seenAgo})=>[resource,purpose,balance,place,seenAgo]).sort();
}
for(const [i,location] of [first,other].entries()){
  const choice={...location,species:0,origin:i*(slots.origin.length-1)};
  const js=await init(Router());
  assert.ok(js.act({act:opening.act,slots:choice}).ok);
  const old=js.menu(null);
  const home=slots.lodge[choice.lodge];
  assert.ok(old.self.stored.length>0&&old.self.stored.every(x=>x.place===home));
  await browser(async ui=>{
    await ui.act(opening,choice);
    assert.equal(ui.v.self.subject,old.self.subject);
    assert.equal(ui.v.here.place,home);
    assert.deepEqual(stored(ui.v.self.stored),stored(old.self.stored));
    assert.deepEqual(stored(ui.v.self.carried),stored(old.self.carried));
    const walk=ui.row('walk');
    const original=old.affordances.find(r=>r.act===walk.act);
    const dest=walk.slots.place.find(id=>c.places[id].town===c.places[home].town&&c.places[id].anchor&&
      !c.places[home].chain.includes(id)&&original.slots.place.includes(id));
    assert.ok(dest);
    assert.ok(js.act({act:walk.act,slots:{place:original.slots.place.indexOf(dest)}}).ok);
    await ui.act(walk,{place:walk.slots.place.indexOf(dest)});
    const recalled=js.menu(null).self.stored;
    assert.ok(recalled.length>0&&recalled.every(x=>x.seenAgo>0));
    assert.deepEqual(stored(ui.v.self.stored),stored(recalled));
    console.log('BIRTH',JSON.stringify({choice,home,dest,stored:stored(recalled)}));
  });
}
