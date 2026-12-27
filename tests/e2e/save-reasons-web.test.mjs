import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeFileSync,readlinkSync} from 'node:fs';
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
  assert.deepEqual(errors,[]);
});
