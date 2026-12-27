import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeFileSync,readlinkSync,renameSync,chmodSync,mkdirSync,statSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {testTempRoot} from '../support/temp-root.mjs';
import {saveControl} from '../../engine-rs/offline/point-click.mjs';
import {readSlot} from '../../engine-rs/offline/save.mjs';
import {formatGameTime} from '../../client/chronicle.mjs';

test('旧版、规则不同、空档和备份导入在真实面板及恢复卡上的区别',async t=>{
  const root=testTempRoot('save-reasons-');
  const path=f=>fileURLToPath(new URL('../../'+f,import.meta.url));
  const host=spawn(process.execPath,[path('tools/host/serve.mjs')],{
    env:{...process.env,PORT:'0',IF_SAVE_ROOT:root},stdio:['ignore','pipe','inherit']
  });
  t.after(()=>{host.kill();});
  const [line]=await once(host.stdout,'data');
  const {ready}=JSON.parse(line.toString());
  const menu=new URL('../menu',ready).href;
  const send=async body=>(await fetch(menu,{method:'POST',body:JSON.stringify(body)})).json();
  const {county,opening:[first]}=JSON.parse(readFileSync(path('engine-rs/target/day0/state.json'),'utf8'));
  const lodge=first.slots.lodge.indexOf(county.homes[first.slots.place[0]][0]);
  assert.equal((await send({payload:'act',act:first.act,slots:{place:0,lodge,species:0,origin:0}})).result,'ok');
  const view=()=>send({payload:'ui',command:'view'});
  const before=await view();
  const dir=i=>join(root,'county','slot-'+i);
  const mismatch=new Map([[0,['engineVersion','0.0.1']],[1,['engineRulesDigest','0'.repeat(64)]],
    [4,['dataPacksDigest','0'.repeat(64)]]]);
  for(const slot of [0,1,2,4,5,6]){
    assert.equal((await send({payload:'act',save:'save',saveSlot:slot})).result,'ok');
    const file=join(dir(slot),'manifest.json');
    const text=readFileSync(file,'utf8');
    if(mismatch.has(slot)){
      const [field,value]=mismatch.get(slot);
      const changed=text.replace('"'+field+'":'+JSON.stringify(JSON.parse(text)[field]),
        '"'+field+'":'+JSON.stringify(value));
      assert.notEqual(changed,text);
      writeFileSync(file,changed);
    }
  }
  renameSync(join(dir(5),'manifest.json'),join(root,'detached-fragments.json'));
  const old=readSlot(dir(0)),good=readSlot(dir(2));
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:911,height:433}});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(ready);
  const oldText='这是旧版本的存档，现在读不了';
  const check=async(button,route,buffer=undefined)=>{
    const response=page.waitForResponse(r=>r.url().endsWith('/'+route)&&
      (route!=='menu'||r.request().postDataJSON().save==='load'));
    const chooser=buffer&&page.waitForEvent('filechooser');
    await button.click();
    if(chooser)await (await chooser).setFiles({name:'save.ind',mimeType:'application/octet-stream',buffer});
    const reply=await (await response).json();
    assert.equal(reply.result,'rejected');
    assert.equal(reply.facts.reason,'why_save_old');
    await page.locator('.toast:visible').filter({hasText:oldText}).waitFor();
  };
  const load=await saveControl(page,'load');
  assert.ok((await page.locator('[data-save-slot="0"]').textContent()).includes(oldText));
  assert.match(await page.locator('[data-save-slot="1"]').textContent(),/规则版本不同/);
  assert.match(await page.locator('[data-save-slot="3"]').textContent(),/空/);
  assert.match(await page.locator('[data-save-slot="5"]').textContent(),/这格的存档不完整，读不了。/);
  assert.doesNotMatch(await page.locator('[data-save-slot="5"]').textContent(),/空|没有存档/);
  await check(load,'menu');
  await check(await saveControl(page,'export'),'save_export');
  await check(await saveControl(page,'import',2),'save_import',old);
  assert.deepEqual(await view(),before);
  if(process.platform==='linux'){
    const pid=Number(readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim());
    assert.equal(readlinkSync('/proc/'+pid+'/exe'),path('engine-rs/target/release/county'));
    process.kill(pid,'SIGKILL');
    await page.reload();
    const dialog=page.locator('.recovery:visible');
    await dialog.waitFor();
    await dialog.locator('select').selectOption('0');
    await check(dialog.locator('button[data-code="uitok_btn_load"]'),'menu');
    await dialog.locator('p').filter({hasText:oldText}).waitFor();
    await dialog.locator('select').selectOption('2');
    await check(dialog.getByRole('button',{name:'导入备份存档'}),'save_import',old);
    await dialog.locator('p').filter({hasText:oldText}).waitFor();
    await dialog.locator('button[data-code="uitok_btn_load"]').click();
    await dialog.waitFor({state:'hidden'});
    assert.deepEqual(await view(),before);
  }
  assert.deepEqual(readSlot(dir(0)),old);
  assert.deepEqual(readSlot(dir(2)),good);
  const panel=page.locator('#uitok_blk_save');
  const slotRow=i=>panel.locator('[data-save-slot="'+i+'"]');
  const prompt=page.locator('dialog.overwrite:visible');
  const onDisk=i=>readdirSync(dir(i),{recursive:true}).sort().map(n=>join(dir(i),n))
    .filter(p=>statSync(p).isFile()).map(p=>[p,readFileSync(p)]);
  const assertProgress=async i=>{
    await slotRow(i).filter({hasText:'存档 '+(i+1)+' · '+formatGameTime(before.now)}).waitFor();
    assert.equal(await slotRow(i).textContent(),'存档 '+(i+1)+' · '+formatGameTime(before.now));
    assert.equal(await slotRow(i).getAttribute('aria-pressed'),'true');
  };
  // 延后交付真实宿主回包，让玩家可以先关面板或换格。
  const deferMenu=async (match,url=menu,decode=response=>response.json())=>{
    let capture,resume,deliver;
    const captured=new Promise(resolve=>{capture=resolve;});
    const release=new Promise(resolve=>{resume=resolve;});
    const delivered=new Promise(resolve=>{deliver=resolve;});
    let taken=false;
    /** @param {import('playwright-core').Route} route */
    const delay=async route=>{
      if(taken||!match(route.request().postDataJSON()))return route.fallback();
      taken=true;
      const response=await route.fetch();
      capture(await decode(response));
      await release;
      await route.fulfill({response});
      deliver(undefined);
    };
    await page.route(url,delay);
    return {response:captured,release:async()=>{
      resume(undefined);
      if(taken)await delivered;
      await page.unroute(url,delay);
    }};
  };
  const assertLocked=async()=>{
    assert.equal(await page.locator('body').getAttribute('data-state'),'waiting');
    const controls=panel.locator('[data-storage], [data-save-slot]');
    assert.ok(await controls.count()>0);
    const disabled=await controls.evaluateAll(nodes=>nodes.every(node=>node.matches(':disabled')));
    assert.ok(disabled);
  };
  const open=async (op,i)=>{
    const button=await saveControl(page,op,i);
    const chooser=op==='import'&&page.waitForEvent('filechooser');
    await button.click();
    if(chooser)await (await chooser).setFiles({name:'valid.ind',mimeType:'application/octet-stream',buffer:good});
    await prompt.waitFor();
    assert.equal(await prompt.locator('strong').innerText(),'存档 '+(i+1));
    assert.ok(await prompt.getByRole('button',{name:'换一格'}).evaluate(b=>b===document.activeElement));
  };
  const replace=async (route,i)=>{
    const held=await deferMenu(body=>body.panel==='save');
    const writes=[];
    const track=request=>{
      if(request.url().endsWith('/'+route)&&(route!=='menu'||request.postDataJSON()?.save))writes.push(request);
    };
    page.on('request',track);
    const done=page.waitForResponse(r=>r.url().endsWith('/'+route)&&r.request().postDataJSON().replaceDigest?.length===64);
    const refreshed=page.waitForResponse(r=>r.url()===menu&&r.request().postDataJSON().panel==='save');
    try{
      await prompt.getByRole('button',{name:'覆盖'}).click();
      const written=await (await done).json();
      assert.equal(written.result,'ok');
      assert.equal(written.save.slot,i);
      await held.response;
      await assertLocked();
      await panel.locator('[data-storage="save"]').evaluate(button=>/** @type {HTMLButtonElement} */ (button).click());
      assert.equal(writes.length,1);
    }finally{
      await held.release();
      page.off('request',track);
    }
    const projected=(await (await refreshed).json()).saveInfo[i];
    assert.equal(projected.previous,false);
    assert.equal(formatGameTime(projected),formatGameTime(before.now));
    await page.waitForFunction(()=>document.body.dataset.state==='');
    await page.locator('.toast:visible').filter({hasText:'存档 '+(i+1)}).waitFor();
    await assertProgress(i);
    assert.deepEqual(readSlot(dir(2)),good);
  };
  const visited=await saveControl(page,'save',0);
  const captured=await deferMenu(body=>body.save==='save'&&body.saveSlot===0);
  try{
    await visited.click();
    assert.equal((await captured.response).facts.reason,'why_save_old');
    await panel.locator('button.close').click();
    await page.locator('[data-module="save"]').click();
    await assertLocked();
  }finally{await captured.release();}
  await page.waitForFunction(()=>document.body.dataset.state==='');
  assert.equal(await prompt.count(),0);
  assert.deepEqual(readSlot(dir(0)),old);

  await open('save',0);
  assert.match(await prompt.innerText(),/这里存着旧版本的进度，这一版读不了。存进去，旧的就没了。/);
  await page.keyboard.press('Escape');
  await prompt.waitFor({state:'hidden'});
  assert.deepEqual(readSlot(dir(0)),old);
  await open('save',0);
  await prompt.getByRole('button',{name:'换一格'}).click();
  await prompt.waitFor({state:'hidden'});
  assert.equal(await slotRow(0).getAttribute('aria-pressed'),'true');
  assert.ok(await panel.isVisible());
  assert.deepEqual(readSlot(dir(0)),old);
  await open('save',0);
  await replace('menu',0);
  assert.notDeepEqual(readSlot(dir(0)),old);
  await open('import',1);
  assert.match(await prompt.innerText(),/规则版本不同/);
  await replace('save_import',1);
  const file=join(dir(1),'manifest.json');
  const valid=readFileSync(file);
  writeFileSync(file,readFileSync(join(dir(0),'manifest.json')));
  await open('save',1);
  assert.match(await prompt.innerText(),/这格里放的是别格的存档，读不了。/);
  await replace('menu',1);
  assert.equal(JSON.parse(readFileSync(file,'utf8')).slot,1);
  const backup=join(dir(1),'manifest.prev.json');
  writeFileSync(backup,valid);
  const files=()=>onDisk(1);
  const preserved=()=>assert.deepEqual(readFileSync(backup),valid);
  for(const missing of [false,true]){
    const pending=await saveControl(page,'save',1);
    // 打开面板以后才发生变化，不能依赖刚才的按钮状态。
    if(missing)renameSync(file,join(root,'detached.json'));
    else writeFileSync(file,'{');
    const initial=files();
    await pending.click();
    await prompt.waitFor();
    assert.ok((await prompt.innerText()).includes('这格最近的存档'+(missing?'不见了':'坏了')+'，上一份还能读。想要上一份，先点读档。现在存进去，这格以后读到的就是新进度。'));
    await page.keyboard.press('Escape');
    await prompt.waitFor({state:'hidden'});
    assert.deepEqual(files(),initial);
    await open('import',1);
    await prompt.getByText('换一格').click();
    await prompt.waitFor({state:'hidden'});
    assert.deepEqual(files(),initial);
    if(process.platform==='linux'){
      await open('save',1);
      const mode=statSync(dir(1)).mode&0o777;
      chmodSync(dir(1),0o555);
      try{
        const held=await deferMenu(body=>body.panel==='save');
        try{
          const failed=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().replaceDigest);
          await prompt.getByRole('button',{name:'覆盖'}).click();
          const denial=await (await failed).json();
          assert.equal(denial.result,'rejected');
          assert.equal(denial.facts.reason,'why_save_access');
          await page.locator('.toast:visible [data-result="rejected"]').filter({hasText:/权限/}).waitFor();
          assert.ok(await panel.isVisible());
          await held.response;
          await assertLocked();
        }finally{await held.release();}
        await page.waitForFunction(()=>document.body.dataset.state==='');
      }finally{chmodSync(dir(1),mode);}
      assert.deepEqual(files(),initial);
      const read=await saveControl(page,'load',1);
      let reads=0;
      const countRead=request=>{
        if(request.url()===menu&&request.postDataJSON()?.save==='load')reads++;
      };
      page.on('request',countRead);
      const fallback=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().save==='load');
      await read.click();
      assert.equal((await (await fallback).json()).save.previous,true);
      await page.waitForFunction(()=>document.body.dataset.state==='');
      page.off('request',countRead);
      assert.equal(reads,1);
      assert.deepEqual(files(),initial);
    }
    await open('save',1);
    await replace('menu',1);
    assert.deepEqual(readFileSync(file),valid);
    preserved();
  }
  const other=onDisk(6);
  await open('save',4);
  assert.match(await prompt.innerText(),/世界数据版本不同.*存进去，旧的就没了。/);
  const world=onDisk(4);
  await page.keyboard.press('Escape');
  await prompt.waitFor({state:'hidden'});
  assert.deepEqual(onDisk(4),world);
  await open('save',4);
  await replace('menu',4);
  const fragments=onDisk(5);
  assert.ok(fragments.length>0);
  await open('import',5);
  assert.match(await prompt.innerText(),/这格的存档不完整，读不了。存进去，剩下的部分也会被换掉。/);
  assert.doesNotMatch(await prompt.innerText(),/还没有存档|已有进度/);
  await page.keyboard.press('Escape');
  await prompt.waitFor({state:'hidden'});
  assert.deepEqual(onDisk(5),fragments);
  await open('import',5);
  await replace('save_import',5);
  assert.deepEqual(onDisk(6),other);

  await panel.locator('button.close').click();
  const summary=await deferMenu(body=>body.panel==='save');
  try{
    await page.locator('[data-module="save"]').click();
    assert.equal((await summary.response).saveInfo[3].reason,'E-SAVE-EMPTY');
    assert.ok(await panel.locator('[data-storage], [data-save-slot]').evaluateAll(nodes=>nodes.every(node=>node.matches(':disabled'))));
    await panel.locator('button.close').click();
    const empty=await saveControl(page,'save',3);
    assert.match(await slotRow(3).textContent(),/空/);
    const fresh=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().saveSlot===3);
    const held=await deferMenu(body=>body.panel==='save');
    try{
      await empty.click();
      const saved=await (await fresh).json();
      assert.equal(saved.result,'ok');
      assert.equal(saved.save.slot,3);
      await held.response;
      await assertLocked();
    }finally{await held.release();}
    await assertProgress(3);
  }finally{await summary.release();}
  await assertProgress(3);
  assert.equal(await prompt.count(),0);
  assert.deepEqual(onDisk(6),other);

  const blocked=join(dir(6),'manifest.json');
  const detached=join(root,'detached-access.json');
  renameSync(blocked,detached);
  mkdirSync(blocked);
  const blockedFiles=onDisk(6);
  const denied=await saveControl(page,'save',6);
  const refusal=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().saveSlot===6);
  await denied.click();
  const rejected=await (await refusal).json();
  assert.equal(rejected.result,'rejected');
  assert.equal(rejected.facts.reason,'why_save_access');
  assert.equal(rejected.replaceDigest,undefined);
  await page.locator('.toast:visible [data-result="rejected"]').filter({hasText:/权限/}).waitFor();
  assert.equal(await prompt.count(),0);
  assert.deepEqual(onDisk(6),blockedFiles);
  renameSync(blocked,join(root,'blocked-access'));
  renameSync(detached,blocked);
  assert.deepEqual(onDisk(6),other);

  const exportButton=await saveControl(page,'export',3);
  const download=page.waitForEvent('download');
  const exportUrl=new URL('../save_export',ready).href;
  const heldExport=await deferMenu(()=>true,exportUrl,response=>response.body());
  try{
    await exportButton.click();
    await heldExport.response;
    await assertLocked();
  }finally{await heldExport.release();}
  assert.equal((await download).suggestedFilename(),'if-save-slot-4.ind');
  if(process.platform==='linux'){
    const pid=Number(readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim());
    assert.equal(readlinkSync('/proc/'+pid+'/exe'),path('engine-rs/target/release/county'));
    process.kill(pid,'SIGKILL');
    writeFileSync(file,'{');
    const initial=files();
    await page.reload();
    const dialog=page.locator('.recovery:visible');
    await dialog.waitFor();
    await dialog.locator('select').selectOption('1');
    const choose=async()=>{
      const picker=page.waitForEvent('filechooser');
      await dialog.getByRole('button',{name:'导入备份存档'}).click();
      await (await picker).setFiles({name:'valid.ind',mimeType:'application/octet-stream',buffer:good});
      await prompt.waitFor();
      assert.match(await prompt.innerText(),/上一份还能读/);
    };
    await choose();
    await page.keyboard.press('Escape');
    await prompt.waitFor({state:'hidden'});
    assert.deepEqual(files(),initial);
    assert.ok(await dialog.isVisible());
    await choose();
    const incoming=page.waitForResponse(r=>r.url().endsWith('/save_import')&&r.request().postDataJSON().replaceDigest);
    await prompt.getByRole('button',{name:'覆盖'}).click();
    const result=await (await incoming).json();
    assert.equal(result.result,'ok');
    assert.equal(result.facts.switched,true);
    await dialog.waitFor({state:'hidden'});
    preserved();
  }
  assert.deepEqual(await view(),before);
  assert.deepEqual(errors,[]);
});
