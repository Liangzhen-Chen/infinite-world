// 真实网页宿主，经 wire-v1 的菜单动作连续取料、做工、打水、进食与存读。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const {county:c,opening:[opening]}=JSON.parse(readFileSync(new URL('../target/day0/state.json',import.meta.url)));
const primitive=a=>c.effects[c.actions[a.act].effects.success[0].family].outputs[0];
const op=a=>primitive(a).op;
const direction=a=>c.parameters.directions[primitive(a).paramsRX.direction];
const {slots}=opening;
const sites=Object.entries(c.places);
function choose(){
  for(const [place,town] of slots.place.entries()){
    const home=c.homes[town][0];
    if(!home)continue;
    const near=sites.filter(([,p])=>p.town===c.places[home].town&&p.landmark&&p.anchor);
    const water=near.find(([id])=>c.sources[id]?.some(x=>x.vessel&&Number(x.qty)>0));
    if(!water)continue;
    for(const [species,s] of slots.species.entries())for(const [origin,o] of slots.origin.entries()){
      const {lots}=c.templates[s][o];
      const draw=c.sources[water[0]].find(x=>x.vessel);
      if(!lots.some(l=>!l.place&&Number(c.items[l.resource]?.fits[draw.product])>0))continue;
      for(const [recipe,r] of Object.entries(c.recipes)){
        const inputs=r.inputs.filter(g=>g[0].consumed).map(g=>g[0]);
        const tools=r.inputs.filter(g=>!g[0].consumed).map(g=>g[0]);
        const station=near.find(([,p])=>tools.every(t=>t.items.some(item=>p.tools.includes(item))));
        if(!station||!inputs.length)continue;
        const materials=inputs.map(i=>[lots.find(l=>l.place&&l.spendable&&i.items.includes(c.items[l.resource]?.item)&&Number(l.qty)>=i.qty),i.qty]);
        if(materials.every(([l])=>l))return {start:{place,species,origin,lodge:slots.lodge.indexOf(home)},station:station[0],recipe,
          materials:materials.map(([l,n])=>[l.resource,n]),water:water[0],draw};
      }
    }
  }
}
const plan=choose();
assert.ok(plan,'真实开局应有可备料制作且能装水的来历和住处');
const env={...process.env,PORT:'0',IF_SAVE_ROOT:mkdtempSync(join(tmpdir(),'play-'))};
const host=spawn(process.execPath,['../tools/host/serve.mjs'],{env,stdio:['ignore','pipe','inherit']});
try{
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('宿主启动失败');})]);
  const {ready}=JSON.parse(line.toString());
  const post=async body=>{
    const reply=await fetch(new URL('../menu',ready),{method:'POST',body:JSON.stringify(body)});
    assert.equal(reply.status,200);
    return reply.json();
  };
  const ok=v=>{assert.equal(v.result,'ok',JSON.stringify({code:v.code,facts:v.facts}));return v;};
  let v;
  const show=async()=>{v=ok(await post({payload:'ui',command:'view'}));};
  const find=(name,dir)=>{
    const action=v.menu.find(a=>op(a)===name&&(!dir||direction(a)===dir));
    assert.ok(action,JSON.stringify({name,dir,place:v.here?.place,available:v.menu.map(a=>a.act),why:v.unavailable}));
    return action;
  };
  const act=async(a,slots,numbers={})=>{
    for(const [name,i] of Object.entries(slots))assert.ok(i>=0&&i<a.slots[name].length,JSON.stringify({act:a.act,name,i,slots:a.slots}));
    const result=ok(await post({payload:'act',act:a.act,slots,numbers,stateSeq:v.stateSeq}));
    await show();
    console.log('PLAY',a.act,JSON.stringify({at:v.now.minute,facts:result.facts,place:v.here.place}));
    return result;
  };
  const walk=async where=>{
    const a=find('walk');
    await act(a,{place:a.slots.place.indexOf(where)});
    assert.equal(v.here.place,where);
  };
  const carried=resource=>v.self.carried.filter(x=>x.resource===resource).reduce((n,l)=>n+Number(l.balance),0);
  const move=async(dir,resource,qty)=>{
    const a=find('stow',dir);
    return act(a,{goods:a.slots.goods.indexOf(resource)},{qty});
  };
  await show();
  await act(opening,plan.start);
  for(const [resource,qty] of plan.materials){
    const before=carried(resource);
    await move('pick',resource,qty);
    assert.equal(carried(resource),before+qty);
  }
  await walk(plan.station);
  const make=find('craft');
  const i=make.slots.recipe.indexOf(plan.recipe);
  const hint=make.notes.recipe[i];
  assert.ok(hint?.minutes>0&&hint.sure);
  const inputs=plan.materials.map(([id])=>carried(id));
  const beforeMake=v.now.minute;
  const made=await act(make,{recipe:i},{batches:1});
  assert.equal(made.facts.batches,1);
  assert.equal(v.now.minute-beforeMake,hint.minutes);
  for(const [i,[resource,qty]] of plan.materials.entries())assert.equal(inputs[i]-carried(resource),qty);
  for(const out of c.recipes[plan.recipe].outputs){
    const onFloor=v.scene.goods.filter(x=>x.mine&&x.resource===out.resource).reduce((n,x)=>n+Number(x.qty),0);
    assert.equal(carried(out.resource)+onFloor,out.qty*(1-made.facts.failed));
  }
  for(const out of c.recipes[plan.recipe].outputs){
    const left=v.scene.goods.filter(x=>x.mine&&x.resource===out.resource).reduce((n,x)=>n+Number(x.qty),0);
    if(left)await move('pick',out.resource,left);
    assert.equal(carried(out.resource),out.qty*(1-made.facts.failed));
  }
  await walk(plan.water);
  const take=find('take');
  const point=take.slots.point.indexOf(plan.water);
  const stock=take.slots.stock.indexOf(plan.draw.stock);
  assert.ok(take.cascade.stock.allow[point].includes(stock));
  const method=take.cascade.method.allow[stock][0];
  const minutes=take.suggest.minutes.values[stock][method];
  assert.ok(minutes>0);
  const before=carried(plan.draw.product);
  const got=await act(take,{point,stock,method},{minutes});
  assert.ok(got.facts.qty>0);
  assert.equal(carried(plan.draw.product),before+got.facts.qty);
  const amount=carried(plan.draw.product);
  const put=find('stow','put');
  const vessel=put.slots.goods.find(r=>Number(c.items[r]?.fits[plan.draw.product])>0);
  assert.ok(vessel);
  await move('put',vessel,1);
  assert.ok(carried(plan.draw.product)<amount);
  await move('pick',vessel,1);
  assert.equal(carried(plan.draw.product),amount);
  const drink=find('ingest');
  const goods=drink.slots.goods.indexOf(plan.draw.product);
  assert.ok(goods>=0);
  const qty=drink.suggest.qty.values[goods][0]??drink.numbers.qty.min;
  await act(drink,{goods},{qty});
  assert.equal(carried(plan.draw.product),amount-qty);
  const save=async save=>ok(await post({payload:'act',save,saveSlot:0}));
  await save('save');
  const saved=v;
  const sleep=find('sleep');
  await act(sleep,{});
  const rested=v;
  await save('load');
  await show();
  assert.deepEqual(v,saved);
  await act(find('sleep'),{});
  assert.deepEqual(v,rested);
  console.log('PLAY save/load resumed sleep matched');
  // 回到备好水和上一道产物的时间点，再由同一个玩家从菜单选下游加工。
  await save('load');
  await show();
  await walk(plan.station);
  const raw=c.recipes[plan.recipe].outputs[0].resource;
  const input=(r,k)=>r.inputs.flat().find(i=>i.consumed&&i.items.includes(c.items[k].item));
  const [wet,r]=Object.entries(c.recipes).find(([,r])=>input(r,raw)&&input(r,plan.draw.product));
  const reachable=k=>carried(k)+v.scene.goods.filter(x=>x.mine&&x.resource===k).reduce((n,l)=>n+Number(l.qty),0);
  const required=[raw,plan.draw.product].map(k=>[k,reachable(k),input(r,k).qty]);
  const fuel=Object.keys(c.usage.home.fuels).find(k=>input(r,k));
  const need=input(r,fuel).qty;
  assert.equal(reachable(fuel),0);
  const denied=v.unavailable.find(a=>a.act===make.act);
  assert.equal(denied?.facts?.reason,'why_missing_fuel',JSON.stringify(v.unavailable));
  const rejected=await post({payload:'act',act:make.act,slots:{recipe:0},numbers:{batches:1},stateSeq:v.stateSeq});
  assert.equal(rejected.facts.reason,'why_missing_fuel');
  await show();
  for(const [k,n] of required)assert.equal(reachable(k),n);
  const [firewood]=sites.find(([id,p])=>p.landmark&&p.anchor&&p.town===c.places[plan.station].town&&
    c.sources[id]?.some(s=>s.product===fuel&&Number(s.qty)>=need))??[];
  assert.ok(firewood,JSON.stringify(Object.keys(c.sources).filter(k=>c.sources[k].some(s=>s.product===fuel))));
  // 先把粉和盛水容器放到灶边，腾出背柴的余量。原料仍在本人落地批次上。
  if(carried(raw)>0)await move('put',raw,carried(raw));
  await move('put',vessel,1);
  for(const [k,n] of required)assert.equal(reachable(k),n);
  await walk(firewood);
  const gather=find('take');
  const tree=c.sources[firewood].find(s=>s.product===fuel);
  const t=gather.slots.stock.indexOf(tree.stock);
  const m=gather.cascade.method.allow[t][0];
  const duration=Math.ceil(need*c.items[fuel].mass/c.parameters.methods[gather.slots.method[m]].rate);
  await act(gather,{point:gather.slots.point.indexOf(firewood),stock:t,method:m},{minutes:duration});
  assert.ok(carried(fuel)>=need);
  await walk(plan.station);
  required.push([fuel,reachable(fuel),need]);
  const batch=find('craft');
  const wetResult=await act(batch,{recipe:batch.slots.recipe.indexOf(wet)},{batches:1});
  assert.equal(wetResult.facts.batches,1);
  assert.ok(v.self.notices.some(e=>e.code==='notice_firing'&&e.resource===fuel&&e.qty===need));
  for(const [k,before,n] of required)assert.equal(reachable(k),before-n);
  for(const out of r.outputs){
    const floor=v.scene.goods.filter(x=>x.mine&&x.resource===out.resource).reduce((n,l)=>n+Number(l.qty),0);
    assert.equal(carried(out.resource)+floor,out.qty*(1-wetResult.facts.failed));
  }
  await save('save');
  await save('load');
  console.log('PLAY chained wet craft',wet,required,wetResult.facts);
}finally{host.kill();}
