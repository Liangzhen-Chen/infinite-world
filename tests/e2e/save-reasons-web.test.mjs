import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeFileSync,readlinkSync,renameSync,chmodSync,statSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {testTempRoot} from '../support/temp-root.mjs';
import {saveControl} from '../../engine-rs/offline/point-click.mjs';
import {readSlot} from '../../engine-rs/offline/save.mjs';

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
  for(const slot of [0,1,2]){
    assert.equal((await send({payload:'act',save:'save',saveSlot:slot})).result,'ok');
    const file=join(dir(slot),'manifest.json');
    const text=readFileSync(file,'utf8');
    if(slot!==2){
      const field=slot===0?'engineVersion':'engineRulesDigest';
      const value=slot===0?'0.0.1':'0'.repeat(64);
      const changed=text.replace('"'+field+'":'+JSON.stringify(JSON.parse(text)[field]),
        '"'+field+'":'+JSON.stringify(value));
      assert.notEqual(changed,text);
      writeFileSync(file,changed);
    }
  }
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
  const prompt=page.locator('dialog.overwrite:visible');
  const open=async (op,i)=>{
    const button=await saveControl(page,op,i);
    const chooser=op==='import'&&page.waitForEvent('filechooser');
    await button.click();
    if(chooser)await (await chooser).setFiles({name:'valid.ind',mimeType:'application/octet-stream',buffer:good});
    await prompt.waitFor();
    assert.equal(await prompt.locator('strong').innerText(),'存档 '+(i+1));
  };
  const replace=async (route,i)=>{
    const done=page.waitForResponse(r=>r.url().endsWith('/'+route)&&r.request().postDataJSON().replaceDigest?.length===64);
    await prompt.getByRole('button',{name:'覆盖'}).click();
    const written=await (await done).json();
    assert.equal(written.result,'ok');
    assert.equal(written.save.slot,i);
    await page.waitForFunction(()=>document.body.dataset.state==='');
    await page.locator('.toast:visible').filter({hasText:'存档 '+(i+1)}).waitFor();
    assert.deepEqual(readSlot(dir(2)),good);
  };
  await open('save',0);
  assert.match(await prompt.innerText(),/这里存着旧版本的进度，这一版读不了。存进去，旧的就没了。/);
  await page.keyboard.press('Escape');
  await prompt.waitFor({state:'hidden'});
  assert.deepEqual(readSlot(dir(0)),old);
  await open('save',0);
  await prompt.getByRole('button',{name:'换一格'}).click();
  await prompt.waitFor({state:'hidden'});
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
  assert.match(await prompt.innerText(),/存档编号与所在位置不符/);
  await replace('menu',1);
  assert.equal(JSON.parse(readFileSync(file,'utf8')).slot,1);
  const backup=join(dir(1),'manifest.prev.json');
  writeFileSync(backup,valid);
  const files=()=>readdirSync(dir(1),{recursive:true}).sort().map(n=>join(dir(1),n))
    .filter(p=>statSync(p).isFile()).map(p=>[p,readFileSync(p)]);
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
        const failed=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().replaceDigest);
        await prompt.getByRole('button',{name:'覆盖'}).click();
        assert.equal((await (await failed).json()).result,'rejected');
      }finally{chmodSync(dir(1),mode);}
      assert.deepEqual(files(),initial);
      const read=await saveControl(page,'load',1);
      const fallback=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().save==='load');
      await read.click();
      assert.equal((await (await fallback).json()).save.previous,true);
      await page.waitForFunction(()=>document.body.dataset.state==='');
      assert.deepEqual(files(),initial);
    }
    await open('save',1);
    await replace('menu',1);
    assert.deepEqual(readFileSync(file),valid);
    preserved();
  }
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
