import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readlinkSync,writeFileSync} from 'node:fs';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright-core';
import {testTempRoot,removeTempRoot} from '../accept/temp-root.mjs';

const read=path=>JSON.parse(readFileSync(new URL('../../'+path,import.meta.url),'utf8'));
const {county:c,opening:[opening]}=read('engine-rs/target/day0/state.json');
const layout=read('client/layout.json');

test('017 真实首日自称、约定和空槽；存活 RPC 故障后顶层恢复与新进程重启',{timeout:120000},async t=>{
  assert.equal(process.env.IF_RESIDENT,undefined);
  const root=testTempRoot('hardening-017-');
  const arm=join(root,'rpc-arm'),receipt=join(root,'rpc-receipt.json');
  const local=path=>fileURLToPath(new URL('../../'+path,import.meta.url));
  const exe=local('engine-rs/target/release/county');
  const host=spawn(process.execPath,['--import',local('tests/support/blind-audit-017-rpc-preload.mjs'),local('tools/host/serve.mjs')],{
    env:{...process.env,PORT:'0',IF_SAVE_ROOT:root,COUNTY_017_EXE:exe,COUNTY_017_ARM:arm,COUNTY_017_RECEIPT:receipt},
    stdio:['ignore','pipe','inherit'],
  });
  let browser;
  t.after(async()=>{
    await browser?.close();
    if(host.exitCode===null&&host.signalCode===null){const exited=once(host,'exit');host.kill();await exited;}
    removeTempRoot(root);
  });
  const lines=createInterface({input:host.stdout});
  const [line]=await Promise.race([once(lines,'line'),once(host,'exit').then(()=>{throw Error('Test host exited before ready');})]);
  const {ready}=JSON.parse(line);
  const menu=new URL('../menu',ready).href;
  const children=()=>readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim().split(/\s+/).map(Number).filter(Boolean);
  const countyPids=()=>children().filter(id=>{try{return readlinkSync('/proc/'+id+'/exe')===exe;}catch{return false;}});
  const [pid]=countyPids();assert.ok(pid);
  browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  const send=async body=>(await fetch(menu,{method:'POST',body:JSON.stringify(body)})).json();
  const show=()=>send({payload:'ui',command:'view'});
  const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
  const create={payload:'act',act:opening.act,slots:{place:0,lodge,species:0,origin:0}};
  assert.equal((await send(create)).result,'ok');
  let view=await show();
  assert.equal(view.self.subject,c.avatar);
  const page=await browser.newPage({viewport:{width:1500,height:920}});page.setDefaultTimeout(15000);
  let requests=0;
  page.on('request',request=>{if(request.url()===menu)requests++;});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const reload=async()=>{
    const reply=page.waitForResponse(r=>r.url()===menu&&r.request().postDataJSON().payload==='ui');
    await page.goto(ready);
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
  const before=requests;
  await book.locator('.bookmarks button').last().click();
  await book.getByRole('button',{name:'查看这项约定的操作'}).first().click();
  assert.equal(await select.inputValue(),'');
  assert.equal(requests,before);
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
  writeFileSync(arm,'');
  const failed=page.waitForResponse(r=>r.url()===menu&&r.request().postDataJSON().save==='save');
  await page.locator('button[data-code="'+save.buttons.save+'"]').evaluate((/** @type {HTMLButtonElement} */ button)=>button.click());
  assert.deepEqual(await (await failed).json(),{result:'error',code:'E-ENGINE-FAULT'});
  const injected=JSON.parse(readFileSync(receipt,'utf8'));
  assert.equal(injected.pid,pid);assert.equal(injected.alive,true);assert.equal(injected.injections,1);
  assert.ok(Number.isSafeInteger(injected.id)&&injected.id>0);
  assert.equal(injected.original.id,injected.id);assert.equal(injected.original.result.result,'ok');
  const atFault=requests;await delay(100);
  assert.equal(requests,atFault,'进入恢复态后不得继续刷新');
  for(let i=0;i<100&&countyPids().includes(pid);i++)await delay(10);
  assert.ok(!countyPids().includes(pid),'旧进程须由真实 Bridge 关闭');
  const recovery=page.locator('dialog.recovery');
  assert.equal(await recovery.evaluate((/** @type {HTMLDialogElement} */ e)=>e.open),true);
  assert.equal(await book.evaluate((/** @type {HTMLDialogElement} */ e)=>e.open),true);
  assert.equal(await recovery.evaluate(e=>{
    const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.recovery')===e;
  }),true);
  await page.keyboard.press('Escape');assert.equal(await recovery.evaluate((/** @type {HTMLDialogElement} */ e)=>e.open),true);
  const restarted=page.waitForResponse(r=>r.url()===menu&&r.request().postDataJSON().panel==='restart');
  await recovery.locator('button[data-code="'+layout.recovery.restart+'"]').click();
  const fresh=await (await restarted).json();assert.equal(fresh.result,'ok');assert.equal(fresh.self,null);
  const [nextPid]=countyPids();assert.ok(nextPid&&nextPid!==pid);
  assert.equal((await send(create)).result,'ok');
  assert.equal((await send({payload:'act',save:'save',saveSlot:0})).result,'ok');
  assert.deepEqual(JSON.parse(readFileSync(receipt,'utf8')),injected,'新进程的同类请求不得再次注入');
  assert.deepEqual(errors,[]);
  t.diagnostic('017: first-day creation, self text, agreement quantities, disabled slot, one-town camera, live RPC error, modal recovery, fresh child');
});
