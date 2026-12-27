import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,readlinkSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {ROOT,testTempRoot} from '../support/temp-root.mjs';
import {act,view,saveAt} from '../support/wire-host.mjs';
import {panel,saveControl} from '../../engine-rs/offline/point-click.mjs';

test('摘要断线只提示一次，取消读档与迟到摘要保留当前局，宿主失联保留原拒因',{timeout:120000},async t=>{
  const root=testTempRoot('save-summary-');
  const host=spawn(process.execPath,[join(ROOT,'tools/host/serve.mjs')],{
    cwd:ROOT,env:{...process.env,PORT:'0',IF_SAVE_ROOT:root},stdio:['ignore','pipe','inherit'],
  });
  t.after(()=>{host.kill();});
  const [line]=await once(host.stdout,'data');
  const {ready}=JSON.parse(line.toString());
  const base=new URL('..',ready).href.slice(0,-1),menu=base+'/menu';
  const opening=(await view(base)).json.menu[0];
  assert.equal((await act(base,opening.act,Object.fromEntries(Object.keys(opening.slots).map(k=>[k,0])))).json.result,'ok');
  const saved=(await view(base)).json;
  assert.equal((await saveAt(base,0)).json.result,'ok');
  const wait=saved.menu.find(a=>a.op==='time');
  assert.equal((await act(base,wait.act,{},{minutes:1})).json.result,'ok');
  const current=(await view(base)).json;
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url()===menu)requests.push(r.postDataJSON());});
  await page.goto(ready);
  await page.locator('.pin.self').waitFor();
  const storage=page.locator('#uitok_blk_save');
  const controls=storage.locator('[data-storage], [data-save-slot]');
  const first=storage.locator('[data-save-slot="0"]:enabled');
  const close=()=>storage.locator('button.close').click();
  const summary=body=>body.payload==='ui'&&body.panel==='save';
  // Retain the actual host reply and control only its delivery order.
  const deferSummary=async()=>{
    let capture,resume,deliver,taken=false,released=false;
    const response=new Promise(r=>{capture=r;});
    const release=new Promise(r=>{resume=r;});
    const delivered=new Promise(r=>{deliver=r;});
    const delay=async route=>{
      if(taken||!summary(route.request().postDataJSON()))return route.fallback();
      taken=true;
      const reply=await route.fetch();
      capture(await reply.json());
      await release;
      await route.fulfill({response:reply});
      deliver(undefined);
    };
    await page.route(menu,delay);
    return {response,release:async()=>{
      if(released)return;
      released=true;
      resume(undefined);
      if(taken)await delivered;
      await page.unroute(menu,delay);
    }};
  };

  await page.context().setOffline(true);
  await panel(page,'save');
  const offline=page.locator('.toast:visible[data-kind="offline"]');
  await offline.waitFor();
  assert.equal(await offline.count(),1);
  assert.equal(await page.locator('.toast:visible[data-kind="error"]').count(),0);
  const recovered=page.waitForResponse(r=>r.url()===menu&&summary(r.request().postDataJSON()));
  await page.context().setOffline(false);
  assert.equal((await (await recovered).json()).stateSeq,current.stateSeq);
  await offline.waitFor({state:'hidden'});
  await first.waitFor();
  assert.deepEqual((await view(base)).json.now,current.now);
  assert.equal(requests.filter(b=>b.payload==='act').length,0);

  await saveControl(page,'load',0);
  const confirmation=page.locator('[data-confirm="load"]');
  await confirmation.waitFor();
  const cancelled=await deferSummary();
  const beforeCancel=requests.filter(summary).length;
  try{
    await confirmation.locator('..').locator('button').last().click();
    assert.equal((await cancelled.response).result,'ok');
    assert.equal(requests.filter(summary).length,beforeCancel+1);
    assert.ok(await controls.evaluateAll(nodes=>nodes.length>0&&nodes.every(n=>n.matches(':disabled'))));
    assert.equal(requests.filter(b=>b.save==='load').length,0);
  }finally{await cancelled.release();}
  await first.waitFor();
  assert.equal(await page.locator('[data-confirm="load"]:visible').count(),0);
  assert.equal(await page.locator('.drawer').evaluate(node=>/** @type {HTMLElement} */(node).hidden),true);
  assert.equal(await confirmation.evaluateAll(nodes=>nodes.some(node=>node.closest('dialog[open]'))),false);
  assert.equal(await confirmation.evaluateAll(nodes=>nodes.some(node=>{
    /** @type {HTMLElement} */(node).focus({preventScroll:true});
    return node===document.activeElement;
  })),false);
  await assert.rejects(confirmation.click({trial:true}),{name:'TimeoutError'});
  assert.ok(await storage.isVisible());
  assert.ok(await first.isEnabled());
  assert.deepEqual((await view(base)).json.now,current.now);

  await close();
  const late=await deferSummary();
  const beforeReopen=requests.filter(summary).length;
  try{
    await panel(page,'save');
    await late.response;
    await close();
    await panel(page,'save');
    await first.waitFor();
    assert.equal(requests.filter(summary).length,beforeReopen+2);
    const fresh=await storage.locator('[data-save-slot]').allTextContents();
    await late.release();
    assert.deepEqual(await storage.locator('[data-save-slot]').allTextContents(),fresh);
  }finally{await late.release();}
  assert.equal(requests.filter(b=>b.payload==='act').length,0);
  assert.deepEqual((await view(base)).json.now,current.now);

  await close();
  const pid=Number(readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim());
  assert.equal(readlinkSync('/proc/'+pid+'/exe'),join(ROOT,'engine-rs/target/release/county'));
  process.kill(pid,'SIGKILL');
  const failed=page.waitForResponse(r=>r.url()===menu&&summary(r.request().postDataJSON()));
  await panel(page,'save');
  const denial=await (await failed).json();
  assert.equal(denial.result,'error');
  assert.equal(denial.code,'E-ENGINE-LOST');
  await page.locator('.recovery:visible [data-code="'+denial.code+'"]').waitFor();
  assert.equal(await page.locator('.feedback').getAttribute('data-result'),'error');
  assert.equal(await page.locator('.toast:visible[data-kind="offline"]').count(),0);
  assert.deepEqual(errors,[]);
});
