import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readlinkSync,writeFileSync} from 'node:fs';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright-core';
import {express} from '../support/express.mjs';
import {testTempRoot,removeTempRoot} from '../accept/temp-root.mjs';
import {initRust} from '../../engine-rs/bridge.mjs';

const read=path=>JSON.parse(readFileSync(new URL('../../'+path,import.meta.url),'utf8'));
const {county:c,opening:[opening]}=read('engine-rs/target/day0/state.json');
const route=read('world/display/client-route.json'),layout=read('client/layout.json');
const children=()=>readFileSync('/proc/self/task/'+process.pid+'/children','utf8').trim().split(/\s+/).map(Number).filter(Boolean);

test('017 真实首日自称、约定和空槽；存活 RPC 故障后顶层恢复与新进程重启',async t=>{
  assert.equal(process.env.IF_RESIDENT,undefined);
  const root=testTempRoot('hardening-017-');
  const app=express(),router=express.Router();
  let requestId=1,arrived,saveSlotCount;
  router.use((req,res,next)=>{
    if(saveSlotCount!==undefined)res.set('Save-Slot-Count',String(saveSlotCount));
    if(req.method==='POST'&&req.path==='/menu'){requestId++;arrived?.();arrived=undefined;}
    next();
  });
  const prior=new Set(children());
  const engine=await initRust(router,root,route);
  saveSlotCount=engine.saveSlotCount;
  const pid=children().find(id=>!prior.has(id)&&readlinkSync('/proc/'+id+'/exe').endsWith('/county'));
  assert.ok(pid);
  app.use(router);
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(async()=>{
    try{process.kill(pid,'SIGCONT');}catch{}
    await browser.close();server.closeAllConnections();server.close();engine.close();removeTempRoot(root);
  });
  const url='http://127.0.0.1:'+server.address().port;
  const send=async body=>(await fetch(url+'/menu',{method:'POST',body:JSON.stringify(body)})).json();
  const show=()=>send({payload:'ui',command:'view'});
  const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
  assert.equal((await send({payload:'act',act:opening.act,slots:{place:0,lodge,species:0,origin:0}})).result,'ok');
  let view=await show();
  assert.equal(view.self.subject,c.avatar);
  const page=await browser.newPage({viewport:{width:1500,height:920}});page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const reload=async()=>{
    const reply=page.waitForResponse(r=>r.url()===url+'/menu'&&r.request().postDataJSON().payload==='ui');
    await page.goto(url+'/'+route.mount+'/');
    const next=await (await reply).json();
    await page.waitForFunction(()=>document.body.classList.contains('inworld'));
    return next;
  };
  view=await reload();
  const post=view.menu.find(a=>a.op==='obligation.post');assert.ok(post);
  assert.equal((await send({payload:'act',act:post.act,targets:{want:post.slots.want[0]},
    numbers:{qty:2000,reward:1000,minutes:c.day,duration:1}})).result,'ok');
  view=await reload();
  const own=view.obligations.find(r=>r.issuer===view.self.subject);assert.ok(own);
  const option=page.locator('option[data-code="'+own.id+'"]');
  assert.ok(await option.count());
  for(const text of await option.allTextContents()){
    assert.doesNotMatch(text,new RegExp(c.avatar));
    assert.match(text,/我.*报酬从产出中分取.*净交付/s);
    assert.doesNotMatch(text,/×1000|×2000/);
  }
  await page.locator('[data-module="memory"]').click();
  const book=page.locator('.notebook');assert.equal(await book.evaluate((/** @type {HTMLDialogElement} */ e)=>e.open),true);
  const memory=await book.textContent();
  assert.doesNotMatch(memory,new RegExp(c.avatar));
  assert.match(memory,/报酬从产出中分取.*净交付/s);
  const focusAction=view.menu.find(a=>a.slots.id?.includes(own.id));assert.ok(focusAction);
  assert.equal(focusAction.slots.id.indexOf(own.id),0);
  const select=page.locator('form[data-action="'+focusAction.actionId+'"] select[data-code="id"]');
  // DOM 对抗：空占位仍启用，第 0 项已被级联禁用，快捷选择不得穿透。
  await select.evaluate((/** @type {HTMLSelectElement} */ select)=>{
    const blank=document.createElement('option');blank.value='';select.prepend(blank);
    Array.from(select.options).find(o=>o.value==='0').disabled=true;select.value='';
  });
  const before=requestId;
  await book.locator('.bookmarks button').last().click();
  await book.getByRole('button',{name:'查看这项约定的操作'}).first().click();
  assert.equal(await select.inputValue(),'');
  assert.equal(requestId,before);
  view=await reload();

  const walk=view.menu.find(a=>a.op==='walk');
  const origin=view.spatial.scene.pos;
  const destinations=walk.slots.place.filter(id=>id!==view.here.place&&c.places[id].anchor)
    .sort((a,b)=>{
      const distance=id=>Math.abs(c.places[id].anchor.x-origin.x)+Math.abs(c.places[id].anchor.y-origin.y);
      return distance(b)-distance(a);
    });
  assert.ok(destinations.length);
  assert.equal((await send({payload:'act',act:walk.act,targets:{place:destinations[0]},leg:1})).result,'ok');
  view=await reload();
  assert.ok(view.spatial.county.travel);
  const busy=await page.locator('#uitok_blk_unavailable').innerText();
  assert.match(busy,/我正在赶路.*预计.*赶路栏停下/s);
  assert.doesNotMatch(busy,new RegExp(c.avatar));
  assert.equal((await send({payload:'act',act:walk.act,targets:{place:destinations[0]},stop:true})).result,'ok');
  view=await reload();

  const span=await page.evaluate(async view=>{
    const {paintMap}=await import(new URL('landscape.mjs',location.href).href);
    const canvas=document.createElement('canvas');canvas.style.width='800px';canvas.style.height='600px';document.body.append(canvas);
    const county=view.spatial.county;
    county.towns=county.towns.slice(0,1);county.roads=[];county.travel=null;
    const map=paintMap(canvas,view,'county',null,{biome:{},name:id=>id},1);
    const span=Math.abs(map.from(800,300).x-map.from(0,300).x);canvas.remove();return span;
  },view);
  assert.ok(span>=view.spatial.side,'单聚落视口至少覆盖一个真实网格跨度');

  await page.locator('[data-module="memory"]').click();
  assert.equal(await book.evaluate((/** @type {HTMLDialogElement} */ e)=>e.open),true);
  const save=layout.blocks.find(b=>b.kind==='save');
  process.kill(pid,'SIGSTOP');
  const reached=new Promise(resolve=>{arrived=()=>resolve(undefined);});
  const failed=page.waitForResponse(r=>r.url()===url+'/menu'&&r.request().postDataJSON().save==='save');
  await page.locator('button[data-code="'+save.buttons.save+'"]').evaluate((/** @type {HTMLButtonElement} */ button)=>button.click());
  await reached;await delay(50);
  // 协议故障注入：真实 Rust 子进程仍存活，向其 stdout 管道写一帧 RPC 错误。
  writeFileSync('/proc/'+pid+'/fd/1',JSON.stringify({jsonrpc:'2.0',id:requestId,error:{code:-32603,message:'Injected RPC failure'}})+'\n');
  assert.deepEqual(await (await failed).json(),{result:'error',code:'E-ENGINE-FAULT'});
  process.kill(pid,'SIGCONT');
  const atFault=requestId;await delay(100);
  assert.equal(requestId,atFault,'进入恢复态后不得继续刷新');
  const recovery=page.locator('dialog.recovery');
  assert.equal(await recovery.evaluate((/** @type {HTMLDialogElement} */ e)=>e.open),true);
  assert.equal(await book.evaluate((/** @type {HTMLDialogElement} */ e)=>e.open),true);
  assert.equal(await recovery.evaluate(e=>{
    const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.recovery')===e;
  }),true);
  await page.keyboard.press('Escape');assert.equal(await recovery.evaluate((/** @type {HTMLDialogElement} */ e)=>e.open),true);
  const restarted=page.waitForResponse(r=>r.url()===url+'/menu'&&r.request().postDataJSON().panel==='restart');
  await recovery.locator('button[data-code="'+layout.recovery.restart+'"]').click();
  const fresh=await (await restarted).json();assert.equal(fresh.result,'ok');assert.equal(fresh.self,null);
  assert.ok(children().some(id=>id!==pid&&readlinkSync('/proc/'+id+'/exe').endsWith('/county')));
  assert.deepEqual(errors,[]);
  t.diagnostic('017: first-day creation, self text, agreement quantities, disabled slot, one-town camera, live RPC error, modal recovery, fresh child');
});
