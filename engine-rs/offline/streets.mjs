import {windows} from './window-matrix.mjs';
import {formatGameDuration,formatGameTime} from '../../client/chronicle.mjs';
import {streetScale} from '../../client/landscape.mjs';
import { prepare, panel, reveal, saveControl, desktopBounds } from './point-click.mjs';
// PR smoke and manual evidence share real Chrome and the default host. No request interception.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { c,opening } from './browser.mjs';

const smoke=process.argv.includes('--smoke');
const output='target/street-play/';
mkdirSync(output,{recursive:true});
const labels=JSON.parse(readFileSync('../world/i18n/labels.zh.json'));
const layout=JSON.parse(readFileSync('../client/layout.json'));
const name=k=>labels[k]?.label??k;
const env={...process.env,PORT:'0',IF_SAVE_ROOT:mkdtempSync(join(tmpdir(),'streets-'))};
const host=spawn(process.execPath,['../tools/host/serve.mjs','--trace-dir',join(env.IF_SAVE_ROOT,'logs')],{env,stdio:['ignore','pipe','inherit']});
const errors=[], actions=[], notes=[];
const note=(...message)=>{console.log(...message);notes.push(message);};
const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
const page=await browser.newPage({viewport:{width:1500,height:920}});
page.setDefaultTimeout(9500);
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack);});
let v,verifyWalk;
const shot=async key=>{
  if(!smoke){
    await page.waitForTimeout(200);
    await page.screenshot({path:output+key+'.png'});
  }
  const s=v?.spatial;
  note(key,name(v?.here?.place),v?.now?.minute,s?.scene?.pos,name(s?.settlement?.id),s?.settlement?.buildings.length,
    v?.scene?.people.length,v?.offers?.length,v?.now?.loadRatio,v?.self?.needs.map(n=>n.severity));
};
const response=payload=>page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().payload===payload).then(r=>r.json());
const row=(op,dir)=>v.menu.find(a=>a.op===op&&(!dir||a.direction===dir));
const act=async run=>{
  const [receipt,next]=await Promise.all([response('act'),response('ui'),run()]);
  v=next;
  await page.waitForTimeout(130);
  assert.equal(receipt.result,'ok',JSON.stringify(receipt));
  assert.equal(v.result,'ok');
  return receipt;
};
const play=async(a,choices={},numbers={})=>{
  const confirm=await prepare(page,a,choices,numbers);
  return act(()=>confirm.click());
};
const walk=async site=>{
  const a=row('walk'),control=await prepare(page,a,{place:a.slots.place.indexOf(site)});
  assert.equal(await control.getAttribute('data-immediate'),'');
  await act(()=>control.click());assert.equal(v.here.place,site);
  await verifyWalk();
};
const cash=r=>v.self.carried.filter(l=>l.resource===r).reduce((n,l)=>n+Number(l.balance),0);
const level=k=>page.locator('[data-level="'+k+'"]').click();
const inspect=async()=>{await page.keyboard.press('Escape');await page.locator('.inspect').click();};
async function reopenSelf(){
  const places=v.spatial.scene.exits.map(e=>e.id);
  const crowd=Number(v.scene.people.length>0);
  for(const other of ['pack','memory',null]){
    await page.keyboard.press('Escape');
    await page.locator('.pin.self').click();
    const card=page.locator('.dialogue:visible');
    await card.waitFor();
    const exits=[];
    let companies=0;
    do{
      companies+=await card.locator('.company:visible').count();
      exits.push(...await card.locator('.exit:visible').evaluateAll(rows=>rows.map(row=>row.dataset.place)));
      if(exits.length>=places.length&&companies>=crowd)break;
      await card.locator('[data-next]:visible:enabled').click();
    }while(true);
    assert.equal(companies,crowd);
    assert.deepEqual(exits,places);
    if(other)await panel(page,other);
  }
  await page.keyboard.press('Escape');
}
const save=async(op,slot=1)=>{
  const control=await saveControl(page,op,slot);
  const result=await act(()=>control.click());
  await page.keyboard.press('Escape');
  return result;
};
const waitFor=async(test,timeout=30000)=>{
  const start=Date.now();
  while(!test()){
    assert.ok(Date.now()-start<timeout,'timed out '+String(test));
    await page.waitForTimeout(100);
  }
};
// Use measured one-metre edges in the server receipt. Endpoint distance
// alone would miss a detour, and elapsed wall time isn't a game clock.
const origin=()=>({pos:v.spatial.scene.pos,minute:v.now.minute,speed:v.spatial.speed,offset:actions.length});
function measured(key,start){
  const steps=actions.slice(start.offset);
  let p=start.pos,metres=0,charged=0;
  for(const r of steps){
    assert.equal(r.result,'ok');
    assert.ok(r.cells?.length);
    for(const next of r.cells){
      const d=Math.abs(next.x-p.x)+Math.abs(next.y-p.y);
      assert.equal(d,1);
      metres+=d;p=next;
    }
    charged+=r.elapsed;
    assert.equal(charged,Math.floor(metres/start.speed),key+' at '+metres+'m');
  }
  const minutes=v.now.minute-start.minute;
  note(key,{from:start.pos,to:v.spatial.scene.pos,at:start.minute,until:v.now.minute,metres,speed:start.speed,minutes,segments:steps.length});
  assert.deepEqual(p,v.spatial.scene.pos);assert.equal(v.spatial.speed,start.speed);
  assert.equal(minutes,charged);assert.ok(metres>0);
  return {metres,minutes,end:p};
}
const problems=[];
async function tryPlay(key,fn){
  try{await fn();}catch(error){
    console.error(key,error);problems.push(key+' '+error.stack);
    await shot('failed-'+key);
    await page.keyboard.press('Escape');
  }
}
try{
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('host');})]);
  const {ready,trace}=JSON.parse(line.toString());
  assert.ok(trace);
  page.on('response',async r=>{
    if(!r.url().endsWith('/menu'))return;
    const request=r.request().postDataJSON(),reply=await r.json();
    if(request.payload==='ui')v=reply;
    else{
      const cell=request.cell;
      const roof=cell&&v?.spatial?.settlement?.buildings.some(b=>!b.id&&cell.x>=b.x&&cell.x<b.x+b.width&&cell.y>=b.y&&cell.y<b.y+b.depth);
      actions.push({request,roof,pathDone:reply.pathDone,seq:reply.stateSeq,from:v?.spatial?.county.from,start:v?.spatial?.scene?.pos,minute:v?.now?.minute,result:reply.result,stopped:reply.stoppedByWatch,reason:reply.code,elapsed:reply.advancedMinutes,facts:reply.facts,trail:reply.trail?.length,cells:reply.trail});
    }
  });
  const initial=response('ui');
  await page.goto(ready);
  v=await initial;
  assert.ok(v.visual);
  await shot('00-birth');
  const slots=opening.slots;
  const town=slots.place.find(k=>name(k)==='白石镇');
  const home=c.homes[town].find(k=>c.places[k].chain.some(i=>name(i).includes('南市')))??c.homes[town][0];
  const near=Object.entries(c.places).filter(([,p])=>p.town===town&&p.landmark&&p.anchor);
  const water=near.find(([k])=>c.sources[k]?.some(x=>x.vessel&&Number(x.qty)>0));
  const drink=c.sources[water[0]].find(x=>x.vessel).product;
  const market=near.find(([,p])=>layout.atlas.markets.includes(p.facility));
  const start=slots.species.flatMap((s,species)=>slots.origin.map((o,origin)=>{
    const lots=c.births[town][home][s][o].lots.filter(l=>!l.place);
    return {species,origin,can:lots.some(l=>Number(c.items[l.resource]?.fits[drink])>0),money:lots.filter(l=>c.items[l.resource]?.medium).reduce((n,l)=>n+Number(l.qty),0)};
  })).filter(x=>x.can).sort((a,b)=>b.money-a.money)[0];
  note('start',town,home,water[0],market?.[0],start,c.parameters.market,near.map(([id,p])=>[name(id),p.facility]));
  await play(opening,{place:slots.place.indexOf(town),lodge:slots.lodge.indexOf(home),species:start.species,origin:start.origin});
  await page.locator('.world').waitFor();
  await shot('01-home');
  note('atlas',v.spatial.settlement.districts,v.spatial.scene.exits,v.spatial.county.towns,v.spatial.settlement.tiles.filter(t=>t.wet).length,v.self.carried);
  assert.equal(v.spatial.settlement.buildings.length,Object.values(c.places).filter(p=>p.town===town&&p.cells.length).length);
  const districts=v.spatial.settlement.districts.map(d=>d.id);
  const townPlots=Object.entries(c.places).filter(([,p])=>p.town===town&&p.cells.length);
  note('footprints',Object.fromEntries(districts.map(k=>[name(k),townPlots.filter(([,p])=>p.chain.includes(k)).length])),
    townPlots.filter(([,p])=>!p.chain.some(k=>districts.includes(k))).map(([k,p])=>[name(k),p.facility]));
  await tryPlay('resize',async()=>{
    await desktopBounds(page);await panel(page,'pack');
    const before=await page.locator('.split').boundingBox();
    await page.mouse.move(before.x+3,before.y+50);await page.mouse.down();
    await page.mouse.move(before.x-122,before.y+50,{steps:14});await page.mouse.up();
    const changed=await page.locator('.rail').boundingBox();
    assert.ok(changed.width>1500-before.x+90);
    await page.reload();await page.locator('.world').waitFor();await desktopBounds(page);await panel(page,'pack');await page.locator('.split').waitFor();
    assert.equal((await page.locator('.rail').boundingBox()).width,changed.width);
    await shot('02-drag');await page.keyboard.press('Escape');
  });
  // Observe the same on-screen toast for every movement route. A long
  // walk can submit multiple legs before the Playwright click returns.
  const walking=row('walk').act;
  const offset=actions.length;
  const shown=await page.evaluateHandle(op=>{
    const toast=document.querySelector('.toast'),received=[];
    new MutationObserver(()=>{
      if(toast.dataset.code!==op||toast.hidden)return;
      const box=toast.getBoundingClientRect();
      const visible=box.width>0&&box.height>0&&box.top>=0&&box.bottom<=innerHeight&&
        box.left>=0&&box.right<=innerWidth&&getComputedStyle(toast).visibility==='visible';
      const message=toast.querySelector('.notice').innerText.trim();
      received.push(visible&&message?toast.dataset.kind:'missing');
    }).observe(toast,{subtree:true,childList:true});
    return received;
  },walking);
  const inserts=await page.evaluateHandle(op=>{
    const list=document.querySelector('.messages-list'),entries=[];
    let previous=list.firstElementChild,total=list.children.length;
    new MutationObserver(changes=>{
      for(const change of changes)for(const item of change.addedNodes){
        total=Math.min(total+1,20);
        if(item.dataset.code===op)entries.push({item,previous,total});
        previous=item;
      }
    }).observe(list,{childList:true});
    return entries;
  },walking);
  const expectedToasts=[];
  let checked=offset,trips=0;
  const journal=()=>readFileSync(trace+'.jsonl','utf8').split('\n').slice(0,-1).map(JSON.parse)
    .filter(r=>r.steps?.length||r.act===walking);
  verifyWalk=async (event='')=>{
    await page.waitForFunction(()=>document.body.dataset.state!=='waiting');
    await waitFor(()=>journal().length>trips,5000);
    const legs=actions.slice(checked).filter(a=>a.request.act===walking);
    checked=actions.length;
    assert.ok(legs.length);
    const first=legs[0],last=legs.at(-1),minutes=v.now.minute-first.minute;
    const moved=minutes>0||JSON.stringify(v.spatial.scene?.pos)!==JSON.stringify(first.start);
    const blocked=event==='blocked'||last.roof;
    if(last.request.cell&&last.result==='ok'&&!last.stopped&&last.pathDone){
      const {x,y}=v.spatial.scene.pos;
      if(blocked)assert.notDeepEqual({x,y},last.request.cell);
      else assert.deepEqual({x,y},last.request.cell);
    }
    const failed=last.result!=='ok'||last.stopped||last.request.stop||event==='pause'||blocked||v.now.loadRatio>1;
    const arrival=v.spatial.settlement&&v.spatial.settlement.id!==first.from;
    if(failed||arrival)expectedToasts.push(failed?'bad':'ok');
    assert.deepEqual(await shown.jsonValue(),expectedToasts);
    const rows=journal();
    assert.equal(rows.length,++trips);
    assert.equal(rows.at(-1).kind,'ui');
    assert.deepEqual(rows.at(-1).steps.map(s=>s.stateSeq),legs.map(a=>a.seq));
    assert.equal(minutes,legs.reduce((sum,l)=>sum+(l.elapsed??0),0));
    await panel(page,'memory');await page.locator('.notebook .messages').click();
    const newest=page.locator('.messages-list li').first();
    await newest.waitFor();
    assert.equal(await newest.getAttribute('data-code'),walking);
    const kind=failed?'bad':'ok';
    assert.equal(await newest.getAttribute('data-kind'),kind);
    const text=(await newest.innerText()).trim(),at=formatGameTime(v.now);
    assert.ok(text.startsWith(at+' · '),text);
    const body=text.slice(at.length+3);
    assert.ok(body.trim()&&rows.at(-1).text.startsWith(at+' · '+kind+' · '+body),text);
    assert.ok(await newest.evaluate((el,entries)=>{
      const {item,previous,total}=entries.at(-1);
      return item===el&&item!==previous&&item.nextElementSibling===previous&&el.parentElement.children.length===total;
    },inserts));
    assert.equal(await inserts.evaluate(entries=>entries.length),trips);
    if(blocked)assert.match(body,/过不去/);
    if(!failed||event==='pause'||blocked&&last.result==='ok'){
      assert.ok(moved);
      assert.ok(body.includes(name(v.spatial.county.travel?.to??v.here.place)),body);
      assert.ok(body.includes(minutes?formatGameDuration(minutes):'不到一分钟'),body);
    }
    if(arrival&&!failed)assert.ok(body.includes(name(v.spatial.settlement.id)),body);
    if(!moved)assert.doesNotMatch(body,/走到了/);
    await page.keyboard.press('Escape');
  };
  await tryPlay('maps',async()=>{
    await page.locator('.mini').click();await shot('03-town');
    await level('county');await waitFor(()=>v.spatial.county.backdrop);
    note('relief',v.spatial.county.backdrop.relief.length,v.spatial.county.backdrop.water.length);
    await shot('04-roads');await level('street');
  });
  if(!smoke)await tryPlay('bank',async()=>{
    const river=v.spatial.county.towns.find(t=>name(t.id)==='河湾村');
    await save('save');
    await walk(river.id);
    const wet=v.spatial.settlement.tiles.filter(t=>t.wet);
    note('bank',river.id,wet.length,v.spatial.settlement.tiles.filter(t=>t.cover.length).length);
    const pos=v.spatial.scene.pos;
    const bank=wet.find(t=>t.y<=pos.y&&pos.y<t.y+v.spatial.side&&Math.abs(t.x-pos.x)<2*v.spatial.side);
    assert.ok(bank);
    const key=bank.x<pos.x?'ArrowLeft':'ArrowRight';
    await page.keyboard.down(key);
    await waitFor(()=>Math.abs(v.spatial.scene.pos.x-pos.x)>=v.spatial.side/4);
    await page.keyboard.up(key);await page.waitForTimeout(550);
    await shot('17-river');await verifyWalk();
    const start=v.spatial.scene.pos,box=await page.locator('.world').boundingBox();
    const edge=bank.x<start.x?bank.x+v.spatial.side:bank.x-1;
    const target=edge+Math.sign(bank.x-start.x);
    const x=box.x+box.width/2+(target-start.x)*streetScale(box.width,box.height);
    assert.ok(x>box.x&&x<box.x+box.width);
    const blocked=await act(()=>page.mouse.click(x,box.y+box.height/2));
    assert.equal(actions.at(-1).request.cell.x,target);
    assert.ok(blocked.pathDone&&blocked.trail.length);
    assert.equal(v.spatial.scene.pos.x,edge);
    assert.equal(v.spatial.scene.pos.y,start.y);
    await verifyWalk('blocked');
    await shot('17-blocked');
    await page.locator('.mini').click();await shot('18-bank');
    await save('load');
    assert.equal(v.here.place,home);
  });
  await tryPlay('pace',async()=>{
    await save('save');
    const district=v.spatial.settlement.districts.find(d=>v.here.chain.includes(d.id));
    await walk(district.id);
    await save('save',2);
    const start=origin();
    await shot('05-corridor-start');
    await page.keyboard.down('d');
    try{
      await waitFor(()=>v.spatial.scene.pos.x-start.pos.x>start.speed*(smoke?1:2),65000);
    }finally{await page.keyboard.up('d');}
    await page.waitForTimeout(600);
    const held=measured('corridor-held',start);await verifyWalk();
    assert.ok(held.minutes>=(smoke?1:2));
    await shot('05-corridor-held');
    assert.deepEqual(v.spatial.scene.pos,held.end,'motion after release');
    await save('load',2);
    assert.deepEqual(v.spatial.scene.pos,start.pos);
    assert.equal(v.now.minute,start.minute);
    const still=actions.length,canvas=await page.locator('.world').boundingBox();
    await page.mouse.click(canvas.x+canvas.width/2,canvas.y+canvas.height/2);
    await page.waitForTimeout(300);
    assert.equal(actions.length,still);assert.equal(journal().length,trips);
    assert.equal(await inserts.evaluate(entries=>entries.length),trips);
    assert.deepEqual(await shown.jsonValue(),expectedToasts);
    const arrow=await act(()=>page.keyboard.press('ArrowRight'));
    assert.ok(arrow.trail.length);await verifyWalk();
    assert.ok(v.spatial.scene.pos.x>start.pos.x);
    await page.waitForTimeout(300);
    for(let i=0;i<21;i++){
      const prior=v.spatial.scene.pos.x;
      await act(()=>page.keyboard.press('ArrowRight'));
      assert.ok(v.spatial.scene.pos.x>prior);
      await verifyWalk();
      await page.waitForTimeout(300);
    }
    const repeated=journal().slice(-22).map(r=>r.text.split(' · ')[2]);
    assert.ok(repeated.some((s,i)=>i&&s===repeated[i-1]));
    assert.equal(await inserts.evaluate(entries=>entries.at(-1).total),20);
    const turn=v.spatial.scene.pos.x;
    await page.keyboard.down('d');
    await waitFor(()=>v.spatial.scene.pos.x>turn);
    await page.keyboard.down('a');await page.keyboard.up('d');
    await waitFor(()=>v.spatial.scene.pos.x<turn);
    await page.keyboard.up('a');
    await verifyWalk();
    assert.ok(journal().at(-1).steps.length>1);
    await save('load',2);
    assert.deepEqual(v.spatial.scene.pos,start.pos);
    assert.equal(v.now.minute,start.minute);
    if(!smoke){
      const again=origin(),box=await page.locator('.world').boundingBox();
      // Click the same straight stretch on the street canvas. Each target
      // stays inside the viewport; the host still finds and settles the path.
      while(v.spatial.scene.pos.x<held.end.x){
        const x=v.spatial.scene.pos.x,step=Math.min(24,held.end.x-x);
        const expected={x:x+step,y:v.spatial.scene.pos.y};
        const sent=page.waitForRequest(r=>r.url().endsWith('/menu')&&r.postDataJSON().payload==='act',{timeout:5000});
        await page.mouse.click(box.x+box.width/2+step*streetScale(box.width,box.height),box.y+box.height/2);
        assert.deepEqual((await sent).postDataJSON().cell,expected);
        await waitFor(()=>v.spatial.scene.pos.x===x+step,5000);
        await page.waitForTimeout(800);await verifyWalk();
      }
      const clicked=measured('corridor-click',again);
      assert.deepEqual(clicked,held);
      await shot('05-corridor-click');
    }
    await save('load');
    assert.equal(v.here.place,home);
  });
  await tryPlay('movement',async()=>{
    const before=v.spatial.scene.pos;
    const start=origin();
    await shot('05-before');
    await page.evaluate(()=>{
      const frames=window.framesSeen=[];
      const sample=now=>{frames.push(now);if(now-frames[0]<1400)requestAnimationFrame(sample);};
      requestAnimationFrame(sample);
    });
    await page.keyboard.down('d');await page.waitForTimeout(1300);await page.keyboard.up('d');
    await page.waitForTimeout(600);await shot('05-held');
    measured('short-held',start);await verifyWalk();
    const frames=await page.evaluate(()=>window.framesSeen);
    note('movement-frames',frames.length,Math.max(...frames.slice(1).map((f,i)=>f-frames[i])));
    note('steps',actions.slice(-7));assert.notDeepEqual(v.spatial.scene.pos,before);
    await save('save',2);
    const box=await page.locator('.world').boundingBox();
    const p=v.spatial.scene.pos;
    await act(()=>page.mouse.click(box.x+box.width/2+88,box.y+box.height/2+82));
    await page.waitForTimeout(900);
    assert.notDeepEqual(v.spatial.scene.pos,p);
    await shot('06-click');await verifyWalk();
    await save('load',2);
    assert.deepEqual(v.spatial.scene.pos,p);
    assert.equal(v.now.minute,start.minute);
    await act(()=>page.mouse.click(box.x+box.width/2+88,box.y+box.height/2+82));
    await page.waitForTimeout(900);await verifyWalk();
  });
  if(!smoke)await tryPlay('crossing',async()=>{
    const exits=v.spatial.scene.exits;
    assert.equal(exits.length,4);
    await reopenSelf();
    await save('save');
    for(const [i,target] of exits.entries()){
      if(i)await save('load');
      const before=v.now.minute;
      await page.locator('.pin.self').click();
      await (await reveal(page,page.locator('.exit[data-place="'+target.id+'"]:visible'))).click();
      await waitFor(()=>v.spatial.scene?.pos.x===target.x&&v.spatial.scene?.pos.y===target.y);
      assert.equal(v.here.place,target.id);
      assert.ok(v.now.minute>before);
      await page.waitForTimeout(800);await shot('07-neighbour-'+i);await verifyWalk();
    }
  });
  await tryPlay('water',async()=>{
    if(v.here.place!==water[0]){
      await page.locator('.mini').click();
      await page.locator('.plot[data-place="'+water[0]+'"]').click();
      await page.locator('.choices [data-op="take"]').first().waitFor();
      await verifyWalk();await inspect();
    }
    assert.equal(v.here.place,water[0]);
    await shot('08-well');
    const before=cash(drink);note('spring-before',v.scene.sources);
    await page.locator('.choices [data-op="take"]').first().click();
    const taken=await act(()=>page.locator('form:visible button[type=submit]').click());
    note('draw',drink,before,taken.facts,cash(drink),v.scene.sources);
    assert.ok(cash(drink)>before);
    await shot('09-filled');
    const full=cash(drink);
    await panel(page,'pack');
    const item=page.locator('.item').filter({hasText:name(drink)}).first();
    await (await reveal(page,item.locator('.use').first())).click();
    await act(()=>page.locator('form:visible button[type=submit]').click());
    assert.ok(cash(drink)<full);
    note('drink',full,cash(drink));await shot('10-drink');
  });
  await tryPlay('trade',async()=>{
    await walk(market[0]);
    const time=async minutes=>{const a=row('time');await play(a,{},{minutes:Math.min(minutes,a.numbers.minutes.max)});};
    await inspect();await shot('11-market');
    assert.ok((await page.locator('.speech').textContent()).includes(name('atlas_nightGreeting')));
    const original=v.self.carried;
    for(let i=0;i<150&&!row('offer.accept');i++){
      const m=v.scene.marketDay;
      note('market',v.now.minute,m,v.scene.people.length,v.offers.length,v.offers[0]);
      if(!m.open&&v.now.minute>=c.parameters.market.periodDays*c.day+c.parameters.market.closeMinute)break;
      const ingest=row('ingest');
      const need=v.self.needs.filter(n=>v.spatial.urgent.includes(n.need)).sort((a,b)=>b.severity-a.severity)
        .find(n=>ingest?.notes.goods.some(l=>l.carried&&l.supplies.includes(n.need)));
      if(need){
        const goods=ingest.notes.goods.findIndex(l=>l.carried&&l.supplies.includes(need.need));
        await play(ingest,{goods});
      }else if(row('sleep')&&!m.open&&m.opensIn>c.day/2&&v.spatial.urgent.length)await play(row('sleep'));
      else await time(m.open?12:m.opensIn||1);
    }
    const a=row('offer.accept');
    assert.ok(a,'no executable offers');
    const o=v.offers.find(o=>o.id===a.slots.offer[0]);
    const person=v.scene.people.find(p=>p.listings.includes(o.id));
    note('offer',o,person);
    note('depleted',original.filter(l=>cash(l.resource)===0));
    await reopenSelf();
    await page.keyboard.press('Escape');await page.locator('.pin.self').click();await page.locator('.company').click();
    const seller=page.locator('.stall[data-place="'+person.id+'"]').first();
    await (await reveal(page,seller)).click();await page.locator('.choices [data-op="offer.accept"]').first().waitFor();
    assert.ok((await page.locator('.speech').textContent()).includes(name('atlas_dayGreeting')));
    await shot('12-offer');
    const before=[cash(o.give.resource),cash(o.want.resource)];
    if(!smoke){
      await windows({page,shot,save,kind:'trade',run:async capture=>{
        const buy=row('offer.accept'),choice=buy.slots.offer.indexOf(o.id);
        const confirm=await prepare(page,buy,{offer:choice});
        await capture();
        await act(()=>confirm.click());
        assert.ok(!v.offers.some(q=>q.id===o.id));
        assert.deepEqual([cash(o.give.resource),cash(o.want.resource)],[before[0]+Number(o.give.qty),before[1]-Number(o.want.qty)]);
      }});
      await (await prepare(page,row('offer.accept'),{offer:o.id})).waitFor();
    }
    await act(()=>page.locator('.choices [data-op="offer.accept"]').first().click());
    note('exchange',before,[cash(o.give.resource),cash(o.want.resource)]);
    assert.ok(!v.offers.some(q=>q.id===o.id));
    assert.deepEqual([cash(o.give.resource),cash(o.want.resource)],[before[0]+Number(o.give.qty),before[1]-Number(o.want.qty)]);
    await shot('13-deal');
    note('deal-speech',await page.locator('.speech').textContent());
    if(smoke)return;
    const post=row('offer.post');
    await play(post,{goods:post.slots.goods.indexOf(o.give.resource),want:post.slots.want.indexOf(o.want.resource)},
      {qty:Number(o.give.qty),wantQty:Number(o.want.qty)});
    const listing=v.offers.find(q=>q.mine&&q.give.resource===o.give.resource);
    assert.ok(listing);note('listed',listing);
    await inspect();await shot('13-listed');
    for(let i=0;i<8&&v.offers.some(q=>q.id===listing.id);i++)await time(Math.min(10,listing.expiresIn));
    note('sale-check',v.now.minute,[cash(o.give.resource),cash(o.want.resource)],v.offers.some(q=>q.id===listing.id));
    assert.deepEqual([cash(o.give.resource),cash(o.want.resource)],before);
    assert.ok(!v.offers.some(q=>q.id===listing.id));
    await shot('13-sold');
  });
  if(!smoke)await tryPlay('village',async()=>{
    const a=row('walk'),prior=v.spatial.settlement.id;
    const dest=v.spatial.county.towns.find(t=>a.slots.place.includes(t.id)&&t.id!==prior);
    await page.locator('.mini').click();await level('county');await page.waitForTimeout(300);
    await page.locator('.town[data-place="'+dest.id+'"]').click();
    await waitFor(()=>v.spatial.county.travel);
    await page.locator('.journey button').first().click();
    assert.equal(v.scene,null);assert.equal(v.spatial.settlement,null);
    assert.equal(v.offers,null);
    const progress=v.spatial.county.travel;
    assert.equal(typeof progress.marker,'number');
    await shot('14-road');await verifyWalk('pause');
    await save('save');
    await act(()=>page.locator('.journey button').last().click());
    assert.equal(v.spatial.county.travel,null);
    await shot('14-stop');await verifyWalk();
    await save('load');
    assert.deepEqual(v.spatial.county.travel,progress);
    assert.equal(v.scene,null);
    note('restored',progress,v.spatial.county.travel);
    await shot('14-resume');
    // Stop an active journey as well as a paused one. The last leg must
    // not reappear in the toast or history after the stop receipt.
    const from=actions.length,priorMessages=await shown.jsonValue();
    await page.locator('.journey button').first().click();
    await page.locator('.journey button').last().click();
    await waitFor(()=>actions.slice(from).some(a=>a.request.stop)&&!v.spatial.county.travel);
    await page.waitForFunction(()=>document.body.dataset.state==='');
    const segment=actions.slice(from);
    assert.ok(segment[0].request.leg);
    assert.equal(segment.at(-1).request.stop,true);
    assert.equal(segment.at(-1).result,'ok');
    await verifyWalk();
    assert.equal((await shown.jsonValue()).length,priorMessages.length+1);
    await save('load');
    assert.deepEqual(v.spatial.county.travel,progress);
    assert.equal(v.scene,null);
    await page.locator('.journey button').first().click();
    await waitFor(()=>v.spatial.settlement?.id===dest.id,65000);
    await verifyWalk();
    await shot('15-arrival');await page.locator('.mini').click();await shot('16-village');
    note('arrival-terrain',v.spatial.settlement.tiles.filter(t=>t.cover.length).length,v.spatial.settlement.tiles.filter(t=>t.wet).length);
    assert.ok(v.scene.people.every(p=>!p.listings.some(id=>!v.offers.some(o=>o.id===id))));
  });
  await page.waitForFunction(()=>document.body.dataset.state!=='waiting');
  const moves=actions.slice(offset).filter(a=>a.request.act===walking);
  assert.ok(moves.some(a=>a.request.cell)&&moves.some(a=>a.request.targets?.place));
  if(!smoke)assert.ok(moves.some(a=>a.request.stop)&&moves.some(a=>a.request.leg));
  const receipts=await shown.jsonValue();
  note('walk-receipts',{actions:moves.length,trips,visible:receipts.length});
  assert.deepEqual(receipts,expectedToasts);
  assert.equal(journal().length,trips);
  assert.equal(await inserts.evaluate(entries=>entries.length),trips);
  assert.deepEqual(journal().flatMap(r=>r.steps.map(s=>s.stateSeq)),moves.map(a=>a.seq));
  assert.deepEqual(problems,[]);
  assert.deepEqual(errors,[]);
  note('desktop-pass',{smoke,commands:actions.length,errors,problems});
}finally{
  writeFileSync(output+'report.json',JSON.stringify({sha:process.env.GITHUB_SHA,errors,problems,notes,actions},null,2));
  await browser.close();host.kill();
}
