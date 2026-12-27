import {panels,windows,lastSlot,shortLists} from './window-matrix.mjs';
import { prepare, panel, reveal, saveControl, desktopBounds, inspectPanel } from './point-click.mjs';
// 云端首次上手验收：真实宿主与 Chrome，所有改变世界的操作都由页面控件提交。
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {c,opening} from './browser.mjs';
import {unpack,repack} from './save.mjs';

const output='target/street-play/mvp/';
mkdirSync(output,{recursive:true});
const labels=JSON.parse(readFileSync('../world/i18n/labels.zh.json'));
const layout=JSON.parse(readFileSync('../client/layout.json'));
const copy=JSON.parse(readFileSync('../client/chronicle.zh.json'));
const name=id=>labels[id]?.label??id;
const saveBlock=layout.blocks.find(b=>b.kind==='save');
const env={...process.env,PORT:'0',IF_SAVE_ROOT:mkdtempSync(join(tmpdir(),'mvp-'))};
const host=spawn(process.execPath,['../tools/host/serve.mjs'],{env,stdio:['ignore','pipe','pipe']});
const report={sha:process.env.GITHUB_SHA,checks:[],screenshots:[],actions:[],consoleErrors:[],pageErrors:[],requestFailures:[],httpErrors:[],hostErrors:[]};
host.stderr.on('data',bytes=>report.hostErrors.push(bytes.toString()));
const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
const page=await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:true});
page.setDefaultTimeout(15000);
page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
page.on('pageerror',e=>report.pageErrors.push(e.stack));
page.on('requestfailed',r=>report.requestFailures.push({url:r.url(),error:r.failure()}));
let v;
page.on('response',async response=>{
  if(response.status()>=400)report.httpErrors.push({url:response.url(),status:response.status()});
  if(!response.url().endsWith('/menu'))return;
  const request=response.request().postDataJSON(),reply=await response.json();
  if(request.payload==='ui'&&reply.result==='ok')v=reply;
  if(request.payload==='act')report.actions.push({request,reply});
});
const response=(tail,payload)=>page.waitForResponse(r=>r.url().endsWith('/'+tail)&&(!payload||r.request().postDataJSON().payload===payload)).then(r=>r.json());
const idle=()=>page.waitForFunction(()=>document.body.dataset.state==='');
const row=(op,dir)=>v.menu.find(a=>a.op===op&&(!dir||a.direction===dir));
const check=(key,facts)=>report.checks.push({key,minute:v?.now?.minute,facts});
const noCodes=async()=>assert.doesNotMatch(await page.locator('body').innerText(),/[A-Za-z0-9]+_[A-Za-z0-9_]+|\bE-[A-Z]|\uFFFD/);
const shot=async key=>{
  await idle();await noCodes();await page.screenshot({path:output+key+'.png'});
  report.screenshots.push(key+'.png');
};
const act=async run=>{
  const [receipt,next]=await Promise.all([response('menu','act'),response('menu','ui'),run()]);
  v=next;await idle();
  assert.equal(receipt.result,'ok',JSON.stringify(receipt));
  assert.equal(v.result,'ok');
  assert.ok(v.now.minute<c.day*3,'轻量验收限制在开局前三天');
  return receipt;
};
const play=async(a,choices={},numbers={})=>{
  const confirm=await prepare(page,a,choices,numbers);
  return act(()=>confirm.click());
};
const walk=async site=>{
  const a=row('walk'),own=v.offers.filter(o=>o.mine&&!o.counter),leaving=v.here.place!==site;
  const control=await prepare(page,a,{place:a.slots.place.indexOf(site)});
  assert.ok(await control.isVisible());
  const expected=leaving?own.length:0;
  assert.equal(await control.getAttribute('data-withdraw'),expected?String(expected):null);
  const label=await control.innerText();
  if(expected)assert.ok(label.includes('会收摊')&&label.includes(expected+'张单'),label);
  else assert.ok(!label.includes('收摊'),label);
  const sequence=v.stateSeq;
  await act(()=>control.click());
  assert.equal(v.here.place,site);
  assert.equal(v.stateSeq,sequence+1);
  assert.equal(await page.locator('.departure:visible').count(),0);
  for(const o of own)assert.equal(v.offers.some(q=>q.id===o.id),!leaving);
  if(expected)assert.ok(v.memory.records.some(r=>r.event?.type==='closedOnDeparture'));
};
const enterByMap=async site=>{
  await page.locator('.mini').click();
  await page.locator('.plot[data-place="'+site+'"]').click();
  await waitFor(()=>v.here.place===site);
};
const save=async(op,slot=0,confirm)=>{
  const control=await saveControl(page,op,slot);
  if(confirm!==undefined)assert.equal(await control.getAttribute('data-confirm'),confirm?'load':null);
  const result=await act(()=>control.click());
  await page.keyboard.press('Escape');
  return result;
};
const balance=resource=>v.self.carried.filter(l=>l.resource===resource).reduce((n,l)=>n+Number(l.balance),0);
const reachable=resource=>balance(resource)+v.scene.goods.filter(l=>l.mine&&l.resource===resource).reduce((n,l)=>n+Number(l.qty),0);
const identity=()=>({now:v.now,self:v.self,here:v.here,memory:v.memory,stateSeq:v.stateSeq});
const waitFor=async predicate=>{
  const end=Date.now()+45000;
  while(!predicate()){assert.ok(Date.now()<end,'等待页面真实动作完成超时');await page.waitForTimeout(80);}
  await idle();
};

// 用实际出身持有与当地工具选择可做的一道工序，避免虚构原料或指定配方。
function planBirth(){
  const town=opening.slots.place.find(id=>name(id)==='白石镇');
  assert.ok(town,'本单指定的出身聚落必须可选');
  const sites=Object.entries(c.places).filter(([,p])=>p.town===town&&p.landmark&&p.anchor);
  const water=sites.find(([id])=>c.sources[id]?.some(s=>s.vessel&&Number(s.qty)>0));
  assert.ok(water);
  const draw=c.sources[water[0]].find(s=>s.vessel);
  for(const home of c.homes[town])for(const [species,s] of opening.slots.species.entries())for(const [origin,o] of opening.slots.origin.entries()){
    const lots=c.births[town][home][s][o].lots;
    if(!lots.some(l=>!l.place&&Number(c.items[l.resource]?.fits[draw.product])>0))continue;
    if(!lots.some(l=>!l.place&&c.items[l.resource]?.medium&&Number(l.qty)>0))continue;
    for(const [recipe,r] of Object.entries(c.recipes)){
      const inputs=r.inputs.filter(g=>g[0].consumed).map(g=>g[0]);
      const tools=r.inputs.filter(g=>!g[0].consumed).map(g=>g[0]);
      if(!inputs.length||!tools.length)continue;
      const station=sites.find(([,p])=>tools.every(t=>t.items.some(item=>p.tools.includes(item))));
      if(!station)continue;
      const materials=inputs.map(i=>[lots.find(l=>l.spendable&&i.items.includes(c.items[l.resource]?.item)&&Number(l.qty)>=i.qty),i.qty]);
      if(materials.every(([l])=>l))return {town,home,recipe,station:station[0],water:water[0],draw,
        materials:materials.map(([l,qty])=>({resource:l.resource,qty,stored:!!l.place})),
        choices:{place:opening.slots.place.indexOf(town),lodge:opening.slots.lodge.indexOf(home),species,origin}};
    }
  }
  assert.fail('真实出身中应有能备料、做工并装水的组合');
}

try{
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('网页宿主启动失败');})]);
  const {ready}=JSON.parse(line.toString());report.ready=ready;
  const initial=response('menu','ui');await page.goto(ready);v=await initial;await idle();
  await shot('00-opening');
  const plan=planBirth();report.plan=plan;
  await play(opening,plan.choices);await shot('01-first-home');
  assert.equal(v.spatial.settlement.id,plan.town);
  assert.ok(v.spatial.settlement.buildings.length>0);
  assert.ok(v.spatial.county.towns.some(t=>t.id!==plan.town));
  assert.ok(v.spatial.county.towns.every(t=>Object.keys(t).every(key=>['id','pos'].includes(key))));
  assert.ok(v.scene.sources.every(s=>c.places[s.place].town===plan.town));
  assert.ok(v.offers.every(o=>c.places[o.place].town===plan.town));
  assert.ok(v.scene.people.every(p=>c.places[p.place??v.here.place]?.town===plan.town));
  const hidden=Object.keys(c.places).find(id=>c.places[id].town&&c.places[id].town!==plan.town&&id!==c.places[id].town&&!c.places[id].landmark);
  assert.ok(hidden);
  const denied=await page.evaluate(async({hidden})=>(await fetch('../menu',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({payload:'ui',command:'view',subject:hidden})})).json(),{hidden});
  assert.equal(denied.result,'rejected');
  check('birth-visibility',{publicBuildings:v.spatial.settlement.buildings.length,foreignPrivateRefused:denied.code,sceneKeys:Object.keys(v.scene)});

  const born=identity(),beforeActions=report.actions.length;
  await panels({page,shot,row});
  assert.equal(report.actions.length,beforeActions);
  assert.deepEqual(identity(),born);
  check('panel-cycles-cancel-and-resize');
  const count=JSON.parse(readFileSync('../world/rules/tables/host.json')).rows.find(r=>r.key==='saveSlotCount').value;
  await lastSlot({page,shot,save,count});
  assert.deepEqual(identity(),born);
  await save('save',1);
  await save('load',1,false);
  assert.deepEqual(identity(),born);
  await page.reload();await page.locator('.world').waitFor();await idle();
  await save('load',1,false);
  assert.deepEqual(identity(),born);
  const put=row('stow','put'),placed=put.slots.goods.findIndex(id=>!c.items[id].medium);
  assert.ok(placed>=0);
  const resource=put.slots.goods[placed],initialBalance=balance(resource);
  await play(put,{goods:placed},{qty:1});
  assert.equal(balance(resource),initialBalance-1);
  await windows({page,shot,save,kind:'pick',run:async capture=>{
    const pick=row('stow','pick');
    const binding=pick.bindings.find(({target,slots})=>pick.slots.goods[slots.goods]===resource&&v.scene.goods[target.key].mine);
    assert.ok(binding);
    const confirm=await prepare(page,pick,binding.slots,{qty:1});
    await capture();
    await act(()=>confirm.click());
    assert.equal(balance(resource),initialBalance);
  }});
  await save('load',1,false);
  assert.deepEqual(identity(),born);
  check('window-pick-and-save');
  await desktopBounds(page);await panel(page,"pack");
  const grip=await page.locator('.split').boundingBox(),oldRail=await page.locator('.rail').boundingBox();
  await page.mouse.move(grip.x+3,grip.y+80);await page.mouse.down();
  await page.mouse.move(grip.x-110,grip.y+80,{steps:10});await page.mouse.up();
  assert.ok((await page.locator('.rail').boundingBox()).width>oldRail.width+80);
  await shot('02-wide-pack');
  const beforeReload=identity();
  const fresh=response('menu','ui');await page.reload();v=await fresh;await idle();
  assert.deepEqual(identity(),beforeReload);check('refresh-preserves-live-world');
  await desktopBounds(page);await panel(page,'pack');
  assert.ok((await page.locator('.rail').boundingBox()).width>oldRail.width+80);
  await page.keyboard.press('Escape');await page.locator('.mini').click();await shot('03-town-map');
  await page.locator('[data-level="county"]').click();await waitFor(()=>v.spatial.county.backdrop);
  await shot('04-county-map');await page.locator('[data-level="street"]').click();

  const district=v.spatial.settlement.districts.find(d=>v.here.chain.includes(d.id));
  assert.ok(district);await walk(district.id);
  const position={...v.spatial.scene.pos};
  await page.keyboard.down('d');
  try{await waitFor(()=>v.spatial.scene.pos.x>position.x+4);}finally{await page.keyboard.up('d');}
  await page.waitForTimeout(700);await idle();
  assert.notDeepEqual(v.spatial.scene.pos,position);await shot('05-wasd');
  const box=await page.locator('.world').boundingBox(),clicked={...v.spatial.scene.pos};
  await act(()=>page.mouse.click(box.x+box.width/2+90,box.y+box.height/2+45));
  await page.waitForTimeout(700);await idle();
  assert.notDeepEqual(v.spatial.scene.pos,clicked);await shot('06-click-path');
  check('held-and-click-movement',{from:position,to:v.spatial.scene.pos});

  await walk(plan.home);
  for(const material of plan.materials.filter(m=>m.stored)){
    const pick=row('stow','pick');await play(pick,{goods:pick.slots.goods.indexOf(material.resource)},{qty:material.qty});
  }
  await enterByMap(plan.station);await page.keyboard.press('Escape');await page.locator('.inspect').click();
  assert.ok((await page.locator('.facts').textContent()).includes('工具'));
  await shot('07-workshop-tools');
  const make=row('craft'),recipe=make.slots.recipe.indexOf(plan.recipe);
  assert.ok(recipe>=0);const inputs=plan.materials.map(m=>reachable(m.resource));
  const products=c.recipes[plan.recipe].outputs.map(o=>reachable(o.resource));
  const beforeWork={minute:v.now.minute,needs:v.self.needs};
  const made=await play(make,{recipe},{batches:1});
  assert.equal(made.facts.batches,1);
  plan.materials.forEach((m,i)=>assert.equal(reachable(m.resource),inputs[i]-m.qty));
  c.recipes[plan.recipe].outputs.forEach((o,i)=>assert.equal(reachable(o.resource),products[i]+o.qty*(1-made.facts.failed)));
  assert.ok(v.now.minute>beforeWork.minute);
  await shot('08-real-output');check('work-input-output',{before:beforeWork,after:{minute:v.now.minute,needs:v.self.needs},facts:made.facts});
  for(const out of c.recipes[plan.recipe].outputs){
    const floor=v.scene.goods.filter(l=>l.mine&&l.resource===out.resource).reduce((n,l)=>n+Number(l.qty),0);
    if(floor){const pick=row('stow','pick');await play(pick,{goods:pick.slots.goods.indexOf(out.resource)},{qty:floor});}
  }

  await walk(plan.water);await page.keyboard.press('Escape');await page.locator('.inspect').click();await shot('09-water-source');
  const atWater=identity();
  await save('save',2);
  const direct=row('ingest.stock');
  const sip=await play(direct,{point:plan.water,stock:plan.draw.stock},{qty:direct.numbers.qty.min});
  assert.equal(sip.result,'ok');
  assert.deepEqual(v.self.carried,atWater.self.carried);
  await save('load',2,true);
  assert.deepEqual(identity(),atWater);
  check('drink-directly-from-source');
  const take=row('take'),stock=take.slots.stock.indexOf(plan.draw.stock),method=take.cascade.method.allow[stock][0];
  const beforeWater=balance(plan.draw.product);
  await play(take,{point:take.slots.point.indexOf(plan.water),stock,method},{minutes:take.suggest.minutes.values[stock][method]});
  assert.ok(balance(plan.draw.product)>beforeWater);
  const full=balance(plan.draw.product),ingest=row('ingest'),goods=ingest.slots.goods.indexOf(plan.draw.product);
  await play(ingest,{goods},{qty:ingest.suggest.qty.values[goods][0]??ingest.numbers.qty.min});
  assert.ok(balance(plan.draw.product)<full);await shot('10-drink');check('draw-and-drink');
  const food=row('ingest'),edible=food.notes.goods.findIndex((l,i)=>l.carried&&food.slots.goods[i]!==plan.draw.product);
  assert.ok(edible>=0,'随身应有可吃的食物');
  const beforeFood=balance(food.slots.goods[edible]);
  await play(food,{goods:edible},{qty:food.suggest.qty.values[edible][0]??food.numbers.qty.min});
  assert.ok(balance(food.slots.goods[edible])<beforeFood);check('eat');

  await walk(plan.home);
  // 和既有连续游玩验证一样，先把原料与盛水容器放在家里，腾出背柴的空间。
  while(true){
    const put=row('stow','put');
    const goods=put?.slots.goods.findIndex(id=>Number(c.items[id]?.fits[plan.draw.product])>0);
    if(goods===undefined||goods<0)break;
    await play(put,{goods},{qty:1});
  }
  for(const out of c.recipes[plan.recipe].outputs)if(balance(out.resource)>0){
    const put=row('stow','put');await play(put,{goods:put.slots.goods.indexOf(out.resource)},{qty:balance(out.resource)});
  }
  const firewood=row('take');assert.ok(firewood);
  const fuelSource=v.scene.sources.find(s=>c.usage.home.fuels[s.product]&&Number(s.qty)>0&&firewood.slots.stock.includes(s.stock)&&
    firewood.cascade.stock.allow[firewood.slots.point.indexOf(s.place)]?.includes(firewood.slots.stock.indexOf(s.stock)));
  assert.ok(fuelSource,'眼前应有可实际取用的燃料来源');
  const fuelStock=firewood.slots.stock.indexOf(fuelSource.stock);
  const fuelMethod=firewood.cascade.method.allow[fuelStock][0];
  const oldFuel=balance(fuelSource.product);
  await play(firewood,{point:firewood.slots.point.indexOf(fuelSource.place),stock:fuelStock,method:fuelMethod},
    {minutes:firewood.suggest.minutes.values[fuelStock][fuelMethod]});
  assert.ok(balance(fuelSource.product)>oldFuel);
  const putFuel=row('stow','put'),fuelQty=balance(fuelSource.product);
  await play(putFuel,{goods:putFuel.slots.goods.indexOf(fuelSource.product)},{qty:fuelQty});
  const fuelBeforeSleep=reachable(fuelSource.product),beforeSleep=v.now.minute;
  await play(row('sleep'));
  assert.ok(v.now.minute>beforeSleep);
  assert.ok(reachable(fuelSource.product)<fuelBeforeSleep,'取暖应真实消耗家中燃料');
  assert.ok(v.self.notices.some(n=>n.code==='notice_heating'&&n.resource===fuelSource.product&&n.qty>0));
  await shot('15-sleep-at-home');check('sleep-and-heat',{fuel:fuelSource.product,before:fuelBeforeSleep,after:reachable(fuelSource.product)});

  // 在真实库存上挂一张交易单，不等待遥远集日或人为补货。
  const market=Object.entries(c.places).find(([,p])=>p.town===plan.town&&p.landmark&&layout.atlas.markets.includes(p.facility));
  assert.ok(market);await walk(market[0]);await page.keyboard.press('Escape');await page.locator('.inspect').click();await shot('11-market');
  // 玩家通过同一挂单入口求购菜单所允许的最大数量，真实玩家投影应提前说明背不动。
  // 随后撤单，不替他人造库存，也不把无法成交的挂单留在后续验收里。
  const buy=row('offer.post');assert.ok(buy);
  const pay=buy.slots.goods.findIndex((id,i)=>c.items[id].medium&&buy.cascade.want.allow[i].some(j=>c.items[buy.slots.want[j]].mass>0&&!c.items[buy.slots.want[j]].medium));
  assert.ok(pay>=0);
  const heavyGood=buy.cascade.want.allow[pay].find(j=>c.items[buy.slots.want[j]].mass>0&&!c.items[buy.slots.want[j]].medium);
  await shortLists(page,async()=>{
    await prepare(page,buy,{goods:pay});
    await page.locator('.order:visible [data-pick="want"]').click();
    assert.equal(await page.locator('.picker [data-choice]').count(),buy.cascade.want.allow[pay].length);
  });
  await play(buy,{goods:pay,want:heavyGood},{qty:buy.numbers.qty.min,wantQty:buy.numbers.wantQty.max});
  const heavy=v.offers.find(o=>o.mine&&o.want.resource===buy.slots.want[heavyGood]);
  assert.ok(heavy);assert.ok(heavy.afterTrade.loadRatio>1);assert.equal(heavy.afterTrade.speed,0);
  assert.equal(heavy.makerCannot,undefined,'普通玩家仍允许约定超重交割，提示不能冒充拒收');
  await page.keyboard.press('Escape');await page.locator('.inspect').click();
  const warning=copy.tradeLoad.stopped.replace('{percent}',String(Math.round(heavy.afterTrade.loadRatio*100)));
  assert.ok((await page.locator('.facts:visible').innerText()).includes(warning));
  const offersPanel=await inspectPanel(page,'offers');
  assert.ok((await offersPanel.innerText()).includes(warning));
  await shot('11-overload-before-exchange');check('overload-prompt',{offer:heavy});
  const cancel=row('offer.cancel');await play(cancel,{offer:cancel.slots.offer.indexOf(heavy.id)});
  const post=row('offer.post');assert.ok(post);
  const good=post.slots.goods.findIndex((id,i)=>!c.items[id].medium&&post.cascade.want.allow[i].some(j=>c.items[post.slots.want[j]].medium));
  assert.ok(good>=0,'持有的货应可挂牌换钱');
  const want=post.cascade.want.allow[good].find(j=>c.items[post.slots.want[j]].medium);
  await play(post,{goods:good,want},{qty:post.numbers.qty.min,wantQty:post.numbers.wantQty.min});
  const listed=v.offers.find(o=>o.mine&&o.give.resource===post.slots.goods[good]);
  async function inspectWhileSelling(listing){
    const prior=identity(),index=report.actions.length;
    const nearby=v.scene.people.find(p=>p.pos.x!==v.spatial.scene.pos.x||p.pos.y!==v.spatial.scene.pos.y)??v.scene.people[0];
    await page.keyboard.press('Escape');await page.locator('.pin.self').click();
    await (await reveal(page,page.locator('.company:visible'))).click();
    await (await reveal(page,page.locator('.crowd [data-place="'+nearby.id+'"]:visible'))).click();
    await page.locator('.dialogue:visible .speech').waitFor();
    assert.equal(report.actions.length,index);
    assert.deepEqual(identity(),prior);
    const actual=await (await page.request.post(new URL('../menu',page.url()).href,{data:{payload:'ui',command:'view'}})).json();
    assert.equal(actual.stateSeq,prior.stateSeq);
    assert.deepEqual(actual.spatial.scene.pos,v.spatial.scene.pos);
    assert.ok(actual.offers.some(o=>o.id===listing.id&&o.mine));
    check('inspect-without-withdrawing',{id:nearby.id,pos:nearby.pos,at:v.spatial.scene.pos,offer:listing.id});
    await page.keyboard.press('Escape');
  }
  assert.ok(listed);await page.keyboard.press('Escape');await page.locator('.inspect').click();await shot('12-player-listing');
  check('market-listing',{offer:listed,balance:v.self.carried.filter(l=>c.items[l.resource].medium)});
  if(!v.scene.people.length){
    for(const site of row('walk').slots.place.filter(id=>c.places[id]?.town===plan.town&&c.places[id].landmark)){
      await walk(site);
      if(v.scene.people.length)break;
    }
  }
  if(v.scene.people.length){
    if(v.offers.some(o=>o.mine&&o.id===listed.id))await inspectWhileSelling(listed);
    else{
      // The market can be empty. A real walk withdraws that listing,
      // so exercise the same action at the place we met the next person.
      const local=row('offer.post');
      const goods=local.slots.goods.findIndex((id,i)=>!c.items[id].medium&&local.cascade.want.allow[i].some(j=>c.items[local.slots.want[j]].medium));
      assert.ok(goods>=0);
      const want=local.cascade.want.allow[goods].find(j=>c.items[local.slots.want[j]].medium);
      await play(local,{goods,want},{qty:local.numbers.qty.min,wantQty:local.numbers.wantQty.min});
      const current=v.offers.find(o=>o.mine&&o.give.resource===local.slots.goods[goods]);
      assert.ok(current);
      await inspectWhileSelling(current);
      const remove=row('offer.cancel');
      await play(remove,{offer:remove.slots.offer.indexOf(current.id)});
      assert.ok(!v.offers.some(o=>o.id===current.id));
      assert.equal(v.stall,undefined);
      assert.equal(await page.locator('button[data-withdraw]:visible').count(),0);
    }
    await shortLists(page,async()=>{
      await page.locator('.pin.self').click();
      await (await reveal(page,page.locator('.company:visible'))).click();
      assert.equal(await page.locator('.crowd [data-place]').count(),v.scene.people.length);
    });
    check('small-screen-pickers-and-crowd',{people:v.scene.people.length,goods:buy.cascade.want.allow[pay].length});
    await page.keyboard.press('Escape');await page.locator('.pin.self').click();await page.locator('.company').click();
    const person=v.scene.people.find(p=>p.listings.length)||v.scene.people[0];
    const at=identity(),index=report.actions.length;
    await (await reveal(page,page.locator('.crowd [data-place="'+person.id+'"]:visible'))).click();
    await page.locator('.speech').waitFor();
    assert.equal(report.actions.length,index);assert.deepEqual(identity(),at);
    assert.ok((await page.locator('.speech').textContent()).trim());
    assert.ok((await page.locator('.facts').textContent()).trim());
    assert.ok(await page.locator('.choices button').count());
    for(const offer of v.offers.filter(o=>person.listings.includes(o.id))){
      for(const key of ['cannot','makerCannot'])if(offer[key]){
        const expected=offer[key].refusalText??name(offer[key].facts?.reason??offer[key].code);
        assert.ok((await page.locator('.facts').textContent()).includes(expected));
      }
    }
    await shot('13-person-three-parts');check('person-three-parts',{person:person.id,activity:person.activity,offers:person.listings});
    await page.locator('.dialogue .close').click();
  }else assert.fail('本单验收需要实际遇见当地人物');

  await page.locator('[data-module="memory"]').click();await page.locator('.notebook[open]').waitFor();
  assert.ok((await page.locator('.pages').textContent()).includes('。'));
  assert.equal(await page.locator('.pages').getByText('这次的见闻没能读全。',{exact:false}).count(),0);
  await shot('14-memory');await page.locator('.notebook .close').click();
  check('memory-and-events',{entries:await page.locator('.entries li').count()});

  await walk(plan.home);
  await save('save');const saved=identity();
  const downloaded=page.waitForEvent('download');await (await saveControl(page,'export')).click();
  const file=await downloaded,exportPath=output+'player-save.ind';await file.saveAs(exportPath);await idle();
  const bytes=readFileSync(exportPath);assert.ok(bytes.length>0);
  await play(row('time'),{},{minutes:row('time').numbers.minutes.min});
  assert.ok(v.now.minute>saved.now.minute);await save('load',0,true);assert.deepEqual(identity(),saved);
  const importFile=async buffer=>{
    const control=await saveControl(page,'import');
    const chooser=page.waitForEvent('filechooser'),reply=response('save_import'),next=response('menu','ui');
    await control.click();await (await chooser).setFiles({name:'试玩存档.ind',mimeType:'application/octet-stream',buffer});
    const result=await reply;v=await next;
    await idle();return result;
  };
  await play(row('time'),{},{minutes:row('time').numbers.minutes.min});
  assert.equal((await importFile(bytes)).result,'ok');await save('load',0,true);assert.deepEqual(identity(),saved);
  await panel(page,'save');await shot('16-save-restored');check('save-export-load-import',{bytes:bytes.length});
  await play(row('time'),{},{minutes:row('time').numbers.minutes.min});
  const broken=unpack(bytes);broken.manifest.saveDigest='0'.repeat(broken.manifest.saveDigest.length);
  const live=identity(),bad=await importFile(repack(broken));
  assert.equal(bad.result,'rejected');assert.deepEqual(identity(),live);
  const malformed=await importFile(Buffer.from('这不是一份游戏存档。'));
  assert.equal(malformed.result,'rejected');assert.deepEqual(identity(),live);
  await panel(page,'save');await shot('17-bad-save-refused');
  await save('load',0,true);assert.deepEqual(identity(),saved);check('bad-import-preserves-live-and-slot',{bad:bad.code,malformed:malformed.code});

  // 真正关闭 Rust 子进程后验证恢复入口，不拦截请求、不伪造宿主响应。
  const children=readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim().split(/\s+/).filter(Boolean).map(Number);
  assert.equal(children.length,1);process.kill(children[0],'SIGKILL');
  const lost=response('menu','act');await (await prepare(page,row('time'))).click();
  const failed=await lost;assert.equal(failed.code,'E-ENGINE-LOST');
  const persistent=page.locator('.toast:visible[data-kind="error"]');
  assert.equal(failed.result,'error');
  await persistent.waitFor();
  assert.ok(await persistent.locator('.close').isVisible());
  const failureText=await persistent.locator('.notice').innerText();
  assert.ok(failureText.trim());
  await page.waitForTimeout(3300);
  assert.equal(await persistent.locator('.notice').innerText(),failureText);
  await page.locator('.recovery[open]').waitFor();await shot('18-disconnected');
  const recovery=page.locator('.recovery[open]');
  for(const code of [layout.recovery.restart,saveBlock.buttons.load])await recovery.locator('[data-code="'+code+'"]').waitFor();
  const logDownload=page.waitForEvent('download');
  await recovery.locator('.export-log').click();
  const path=await (await logDownload).path();
  assert.ok(readFileSync(path,'utf8').includes(await recovery.locator('p').innerText()));
  await act(()=>page.locator('.recovery button[data-code="'+saveBlock.buttons.load+'"]').click());
  assert.equal(await persistent.count(),0);
  assert.equal(await recovery.count(),0);
  assert.deepEqual(identity(),saved);await shot('19-recovered');check('real-engine-disconnect-and-restore');

  // 由县图真实走到邻村，途中不显示出发地的人货与报价。
  const dest=v.spatial.county.towns.find(t=>t.id!==plan.town&&row('walk').slots.place.includes(t.id));
  assert.ok(dest);await page.locator('.mini').click();await page.locator('[data-level="county"]').click();await waitFor(()=>v.spatial.county.backdrop);
  await page.locator('.town[data-place="'+dest.id+'"]').click();
  await waitFor(()=>v.spatial.county.travel||v.spatial.settlement?.id===dest.id);
  if(v.spatial.county.travel){
    assert.equal(v.scene,null);assert.equal(v.offers,null);await shot('20-travelling');
  }
  await waitFor(()=>v.spatial.settlement?.id===dest.id);await page.locator('.mini').click();
  await shot('21-village-map');check('county-town-village-linked',{destination:dest.id,position:v.spatial.scene.pos});
  await noCodes();
  assert.deepEqual(report.consoleErrors,[]);assert.deepEqual(report.pageErrors,[]);
  assert.deepEqual(report.requestFailures,[]);assert.deepEqual(report.httpErrors,[]);
  report.result='passed';console.log('MVP-PLAYTEST',JSON.stringify(report.checks));
}catch(error){
  report.result='failed';report.failure=error.stack;
  await page.screenshot({path:output+'failed.png'}).catch(()=>{});throw error;
}finally{
  writeFileSync(output+'report.json',JSON.stringify(report,null,2));
  await browser.close();host.kill();
}
