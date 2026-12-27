// 同一局的分支只靠真实存读。按试玩记录选来历、拾柴、等开集，来客由引擎决定。
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {testTempRoot} from '../support/temp-root.mjs';
import {prepare,saveControl,panel} from '../../engine-rs/offline/point-click.mjs';
import {inspect as inspectSave} from '../../engine-rs/offline/save.mjs';

// 身毁后视图只展示重塑进度。按旧身的账逐笔追到遗产户，不从新身的空行囊推断去向。
function checkEstate(before,after,id,items){
  const old=before.actors[id],body=after.actors[id];
  assert.equal(old.lost,false);
  assert.equal(body.lost,true);
  assert.equal(body.site,old.site);
  assert.ok(body.reshape.since>before.minute&&body.reshape.since<=after.minute);
  const estates=body.reshape.owners.filter(owner=>after.abandoned.includes(owner)&&!before.abandoned.includes(owner));
  assert.equal(estates.length,1);
  const [owner]=estates;
  const original=Object.entries(before.ledger.goods[id]).filter(([,lot])=>lot.place===null&&Object.hasOwn(items,lot.resource));
  assert.ok(original.length>0);
  const inherited=after.ledger.goods[owner];
  const all=Object.values(after.ledger.goods).flatMap(row=>Object.values(row));
  const totals=lots=>{
    const sums=new Map();
    for(const lot of lots)sums.set(lot.resource,(sums.get(lot.resource)??0n)+BigInt(lot.qty));
    return sums;
  };
  for(const [key,lot] of original){
    assert.equal(lot.owner,id);
    assert.deepEqual(inherited[key],{...lot,owner,holding:null,place:old.site});
    assert.ok(!Object.hasOwn(after.ledger.goods[id]??{},key));
    if(lot.instance!==null)assert.equal(all.filter(other=>other.instance===lot.instance).length,1);
  }
  const atSite=goods=>Object.values(goods??{}).filter(l=>l.place===old.site&&Object.hasOwn(items,l.resource));
  const expected=[...original.map(([,lot])=>lot),...atSite(before.ledger.goods[id])];
  assert.deepEqual(totals(atSite(inherited)),totals(expected));
  assert.deepEqual(Object.values(after.ledger.goods[id]??{}).filter(l=>Object.hasOwn(items,l.resource)),[]);
}

test('当面还价可回绝、答应或再还价，读回与过期都不重做交易',async t=>{
  const path=f=>fileURLToPath(new URL('../../'+f,import.meta.url));
  const labels=JSON.parse(readFileSync(path('world/i18n/labels.zh.json'),'utf8'));
  const name=id=>labels[id]?.label;
  const root=testTempRoot('stall-');
  const host=spawn(process.execPath,[path('tools/host/serve.mjs')],{
    env:{...process.env,PORT:'0',IF_SAVE_ROOT:root},stdio:['ignore','pipe','inherit']
  });
  t.after(()=>{host.kill();});
  const [line]=await once(host.stdout,'data');
  const {ready}=JSON.parse(line.toString());
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1500,height:920}});
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const response=payload=>page.waitForResponse(r=>r.url().endsWith('/menu')&&
    r.request().postDataJSON().payload===payload).then(r=>r.json());
  let v;
  const redraw=async run=>{
    [v]=await Promise.all([response('ui'),run()]);
    assert.equal(v.result,'ok');
    await page.waitForFunction(()=>document.body.dataset.state==='');
    assert.deepEqual(errors,[]);
  };
  const click=async b=>{
    const reply=response('act');
    await redraw(()=>b.click());
    const result=await reply;
    assert.equal(result.result,'ok',JSON.stringify(result));
    return result;
  };
  const row=op=>v.menu.find(a=>a.op===op);
  const play=async(op,slots={},numbers={})=>click(await prepare(page,row(op),slots,numbers));
  const number=(a,key,word)=>{
    const i=a.slots[key].findIndex(k=>name(k)===word);
    assert.ok(i>=0,word);
    return i;
  };
  const wait=minutes=>play('time',{},{minutes:Math.min(minutes,row('time').numbers.minutes.max)});
  const save=async op=>click(await saveControl(page,op,0));
  const balance=id=>v.self.carried.filter(l=>l.resource===id).reduce((n,l)=>n+Number(l.balance),0);
  await redraw(()=>page.goto(ready));
  const first=v.menu[0];
  await click(await prepare(page,first,{place:number(first,'place','白石镇'),lodge:number(first,'lodge','栈西车行'),
    species:number(first,'species','人'),origin:number(first,'origin','中陆阶庭人·行路人')}));
  const take=row('take');
  await play('take',{point:number(take,'point','白石镇'),method:number(take,'method','拾柴'),
    stock:number(take,'stock','橡木柴')},{minutes:12});
  const market=5*v.spatial.day+6*60+13;
  while(v.now.minute<market){
    const before=v.now.minute;
    await wait(market-before);
    assert.ok(v.now.minute>before);
  }
  const offer=v.offers.find(o=>name(o.give.resource)==='普通衣服'&&o.give.qty==='1'&&o.want.qty==='3'
    &&name(o.want.resource)==='阶庭方孔钱'&&row('offer.accept').slots.offer.includes(o.id));
  assert.ok(offer);
  const cloth=offer.give.resource,coin=offer.want.resource;
  const inventory=()=>[balance(cloth),balance(coin)];
  assert.deepEqual(inventory(),[1,15]);
  await play('offer.accept',{offer:offer.id});
  assert.deepEqual(inventory(),[2,12]);
  await play('offer.post',{goods:cloth,want:coin},{qty:1,wantQty:4,minutes:600});
  const listing=v.offers.find(o=>o.mine&&o.give.resource===cloth&&!o.counter);
  assert.ok(listing);
  const bid=()=>v.offers.find(o=>!o.mine&&o.thread===listing.id);
  let stopped;
  while(!bid()&&v.now.minute<listing.expiresAtMinute){
    const before=v.now.minute;
    stopped=await wait(10);
    assert.ok(v.now.minute>before);
    assert.ok(v.offers.some(o=>o.id===listing.id));
  }
  assert.equal(stopped.stoppedByWatch,true);
  assert.equal(stopped.contact,true);
  const quote=bid();
  assert.equal(quote.give.qty,'2');
  const heard=v.memory.records.find(r=>r.reference===quote.id&&r.source==='heard');
  assert.equal(heard.until,quote.expiresAtMinute);
  const who=name(heard.event.actor);
  assert.ok(who);
  const matter=page.locator('.matter:visible');
  const answer=op=>matter.locator('[data-op="offer.'+op+'"]');
  const check=async()=>{
    await matter.waitFor();
    const text=await matter.innerText();
    for(const word of [who,name(cloth),name(coin),'还剩','答应','再还价','不卖'])assert.ok(text.includes(word),text);
    assert.match(text,/2.*4/s);
    assert.equal(await matter.locator('[data-command]').count(),3);
    assert.deepEqual(inventory(),[2,12]);
  };
  await check();
  await save('save');
  await page.setViewportSize({width:911,height:433});
  await redraw(()=>page.reload());
  await check();
  await click(answer('cancel'));
  assert.deepEqual(inventory(),[2,12]);
  assert.equal(bid(),undefined);
  assert.ok(v.offers.some(o=>o.id===listing.id));
  assert.ok(v.memory.records.some(r=>r.event?.type==='declined'&&r.event.counterparty===heard.event.actor));
  const load=async()=>{await save('load');await check();};
  await load();
  await click(answer('accept'));
  const sold=async price=>{
    assert.deepEqual(inventory(),[1,12+price]);
    assert.ok(!v.offers.some(o=>o.thread===listing.id||o.id===quote.id));
    const original=v.offers.find(o=>o.id===listing.id);
    assert.equal(original?.makerCannot?.facts.reason,'why_maker_not_enough');
    assert.ok(original.mine);
    const sales=v.memory.records.filter(r=>r.event?.type==='trade'&&r.event.item===cloth&&r.event.wanted===coin);
    assert.equal(sales.length,1);
    const sale=sales[0].event;
    assert.equal(sale.counterparty,heard.event.actor);
    assert.equal(sale.itemQuantity.qty,'1');
    assert.equal(sale.wantedQuantity.qty,String(price));
    const toast=page.locator('.toast:visible');
    const text=await toast.locator('.notice').innerText();
    for(const word of [who,'实收',name(cloth),String(price)])assert.ok(text.includes(word),text);
    await panel(page,'memory');
    await page.locator('.notebook .messages').click();
    assert.ok((await page.locator('.messages-list').textContent()).includes(text));
    await page.keyboard.press('Escape');
  };
  await sold(2);
  await load();
  await answer('counter').click();
  const form=page.locator('form:visible');
  await form.locator('input[data-code="qty"]').fill('1');
  await form.locator('input[data-code="wantQty"]').fill('3');
  await click(form.locator('button[type="submit"]'));
  assert.ok(v.offers.some(o=>o.id===listing.id));
  const sale=await wait(10);
  assert.equal(sale.stoppedByWatch,true);
  assert.equal(sale.contact,true);
  await sold(3);
  await load();
  await wait(quote.expiresAtMinute-v.now.minute);
  assert.deepEqual(inventory(),[2,12]);
  assert.equal(bid(),undefined);
  assert.ok(v.offers.some(o=>o.id===listing.id));
  await panel(page,'memory');
  await page.locator('.notebook .messages').click();
  const message=page.locator('.messages-list [data-event="'+heard.id+'"] button');
  assert.ok((await message.textContent()).includes(who));
  await message.click();
  assert.match(await matter.innerText(),/期限已过/);
  assert.equal(await matter.locator('[data-command]').count(),0);
  await page.keyboard.press('Escape');
  // 只读预览不得偷偷先迈一步。直接点击远处和选择面板命令走两条真实路径。
  await page.setViewportSize({width:1500,height:920});
  await save('save');
  await page.keyboard.press('Escape');
  const before=v;
  const destination=v.spatial.settlement.buildings.find(b=>b.id&&b.id!==v.here.place&&
    row('walk').slots.place.includes(b.id));
  assert.ok(destination);
  const acts=[];
  page.on('request',r=>{
    if(!r.url().endsWith('/menu'))return;
    const data=r.postDataJSON();
    if(data.payload==='act')acts.push(data);
  });
  const inspect=async()=>{
    const current=await (await page.request.post(new URL('../menu',ready).href,
      {data:{payload:'ui',command:'view',bindings:true}})).json();
    for(const key of ['stateSeq','now','self','offers','here','memory'])assert.deepEqual(current[key],before[key]);
    assert.deepEqual(current.spatial.scene.pos,before.spatial.scene.pos);
    assert.equal(acts.length,0);
  };
  const prompt=page.locator('.departure:visible');
  const direct=async()=>{
    await page.locator('.mini').click();
    await page.locator('.plot[data-place="'+destination.id+'"]').click();
    await prompt.waitFor();
    assert.match(await prompt.innerText(),/过去就要收摊.*1张单/);
    await inspect();
  };
  await direct();
  await prompt.getByText('留下').click();
  await inspect();
  await direct();
  await page.keyboard.press('Escape');
  await prompt.waitFor({state:'hidden'});
  await inspect();
  await direct();
  const arrived=page.waitForResponse(async r=>r.url().endsWith('/menu')&&
    r.request().postDataJSON().payload==='ui'&&(await r.json()).here?.place===destination.id);
  await prompt.getByText('收摊过去').click();
  v=await (await arrived).json();
  await page.locator('.dialogue:visible').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(v.stall,undefined);
  assert.equal(v.memory.records.filter(r=>r.event?.type==='closedOnDeparture').length,1);
  assert.ok(acts.length>0&&acts.every(a=>a.cell));
  assert.equal(new Set(acts.map(a=>a.stateSeq)).size,acts.length);
  assert.equal(await prompt.count(),0);
  await save('load');
  const walk=await prepare(page,row('walk'),{place:destination.id});
  assert.match(await walk.innerText(),/会收摊.*1张单/);
  await click(walk);
  assert.equal(v.here.place,destination.id);
  assert.equal(v.stall,undefined);
  assert.ok(!v.offers.some(o=>o.id===listing.id));
  assert.equal(v.memory.records.filter(r=>r.event?.type==='closedOnDeparture').length,1);
  await save('load');
  const beforeSleep={now:v.now,self:v.self,offers:v.offers};
  const aliveWithGoods=()=>{
    assert.equal(v.self.reshape,null);
    assert.ok(v.self.needs.length>0);
    assert.deepEqual(inventory(),[2,12]);
  };
  aliveWithGoods();
  // 已等了五天。沿用同局、原价和原数量，真实去井边喝水后再测睡觉收摊。
  const {county}=JSON.parse(readFileSync(path('engine-rs/target/day0/state.json'),'utf8'));
  const town=county.places[v.here.place].town;
  const water=Object.keys(county.places).find(id=>county.places[id].town===town&&
    county.places[id].landmark&&county.places[id].anchor&&row('walk').slots.place.includes(id)&&
    county.sources[id]?.some(s=>s.vessel&&Number(s.qty)>0));
  assert.ok(water);
  await play('walk',{place:water});
  assert.equal(v.here.place,water);
  assert.ok(!v.offers.some(o=>o.id===listing.id));
  const departed=v.memory.records.filter(r=>r.event?.type==='closedOnDeparture').length;
  assert.equal(departed,1);
  const source=county.sources[water].find(s=>s.vessel&&Number(s.qty)>0);
  const thirst=()=>v.self.needs.find(n=>n.need==='bneed_water').severity;
  const dry=thirst();
  await play('ingest.stock',{point:water,stock:source.stock});
  assert.ok(thirst()<dry,JSON.stringify([dry,thirst()]));
  await play('offer.post',{goods:cloth,want:coin},{qty:1,wantQty:4,minutes:600});
  aliveWithGoods();
  const own=v.offers.filter(o=>o.mine&&!o.counter);
  assert.equal(own.length,1);
  assert.deepEqual([own[0].give,own[0].want],[listing.give,listing.want]);
  assert.equal(v.stall.count,1);
  const sleep=await prepare(page,row('sleep'));
  assert.match(await sleep.innerText(),/会收摊.*1张单/);
  await click(sleep);
  assert.equal(v.stall,undefined);
  assert.equal(v.memory.records.filter(r=>r.event?.type==='closedBeforeSleep').length,1);
  assert.ok(!v.offers.some(o=>o.id===own[0].id));
  assert.equal(v.memory.records.filter(r=>r.event?.type==='closedOnDeparture').length,departed);
  aliveWithGoods();
  assert.deepEqual(inventory(),[2,12]);
  // 复放原来不喝水的分支，避免把活人丢货误报为重塑。
  const readState=receipt=>{
    assert.equal(receipt.save.clockMinute,v.now.minute);
    const {state}=inspectSave(join(root,'county','slot-'+receipt.save.slot));
    assert.equal(state.minute,v.now.minute);
    return state;
  };
  const prior=readState(await save('load'));
  assert.deepEqual({now:v.now,self:v.self,offers:v.offers},beforeSleep);
  aliveWithGoods();
  const id=v.self.subject;
  assert.equal(prior.actors[id].lost,false);
  assert.equal(prior.offers[listing.id].maker,id);
  assert.equal(v.stall.count,1);
  const input={minute:v.now.minute,needs:v.self.needs,goods:inventory()};
  const drySleep=await prepare(page,row('sleep'));
  assert.match(await drySleep.innerText(),/会收摊.*1张单/);
  const result=await click(drySleep);
  console.log('STALL-SLEEP',JSON.stringify({input,until:v.now.minute,elapsed:result.advancedMinutes,
    reshape:v.self.reshape?.since,goods:inventory(),hydratedBefore:dry}));
  assert.equal(v.stall,undefined);
  assert.equal(v.memory.records.filter(r=>r.event?.type==='closedBeforeSleep').length,1);
  assert.equal(v.now.minute,input.minute+result.advancedMinutes);
  const slept=v;
  const after=readState(v.self.reshape
    ?await (await fetch(new URL('../menu',ready),{method:'POST',body:JSON.stringify({payload:'act',save:'save',saveSlot:0})})).json()
    :await save('save'));
  assert.ok(!Object.hasOwn(after.offers,listing.id));
  assert.deepEqual(v.self,slept.self);
  assert.equal(v.self.subject,id);
  if(after.actors[id].lost){
    assert.ok(v.self.reshape&&v.self.reshape.since>input.minute);
    assert.equal(v.self.reshape.since,after.actors[id].reshape.since);
    assert.equal(v.self.reshape.place,prior.actors[id].site);
    assert.deepEqual(inventory(),[0,0]);
    checkEstate(prior,after,id,county.items);
  }else{
    assert.equal(after.actors[id].lost,false);
    aliveWithGoods();
  }
  assert.deepEqual(errors,[]);
});
