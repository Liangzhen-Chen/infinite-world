import { chromium } from 'playwright-core';
import {readlinkSync,rmSync,existsSync} from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {cpSync,mkdirSync,readFileSync,writeFileSync,mkdtempSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {c,opening} from './browser.mjs';
import {readSlot} from './save.mjs';

const root=mkdtempSync(join(tmpdir(),'county-rescue-'));
const crate=join(root,'engine-rs');
mkdirSync(crate);
for(const file of ['src','benches','Cargo.toml','Cargo.lock','bridge.mjs'])cpSync(file,join(crate,file),{recursive:true});
cpSync('../tools/host',join(root,'tools/host'),{recursive:true});
for(const name of ['world','client'])symlinkSync(resolve('..',name),join(root,name),'dir');
// 只在独立临时编译目录内注入写请求 panic。常规发布二进制另验进程失联。
const session=join(crate,'src/session.rs');
const marker='let result = match method {';
const src=readFileSync(session,'utf8');
assert.equal(src.split(marker).length,2);
writeFileSync(session,src.replace(marker,`
        if params["body"]["save"]=="save" && params["body"]["saveSlot"]==0 {panic!("write fault");}
        ${marker}`));
execFileSync('cargo',['build','--release','--locked','--target-dir',join(crate,'target')],{cwd:crate,stdio:'inherit'});
symlinkSync(resolve('target/day0'),join(crate,'target/day0'),'dir');
const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
async function exercise(fault){
  const cwd=fault?crate:process.cwd();
  const save=mkdtempSync(join(tmpdir(),'county-restart-'));
  const host=spawn(process.execPath,['../tools/host/serve.mjs'],{cwd,
    env:{...process.env,PORT:'0',IF_SAVE_ROOT:save},stdio:['ignore','pipe','inherit']});
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',err=>{errors.push(err);console.error(err);});
  try{
    const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('host');})]);
    const {ready}=JSON.parse(line.toString());
    const menu=new URL('../menu',ready);
    const send=async body=>(await fetch(menu,{method:'POST',body:JSON.stringify(body)})).json();
    const show={payload:'ui',command:'view'};
    const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
    const create={payload:'act',act:opening.act,slots:{place:0,lodge,species:0,origin:0}};
    assert.equal((await send(create)).result,'ok');
    const initial=await send(show);
    const slot=join(save,'county','slot-1');
    assert.equal((await send({payload:'act',save:'save',saveSlot:1})).result,'ok');
    const backup=readSlot(slot);
    rmSync(slot,{recursive:true});
    const code=fault?'E-ENGINE-FAULT':'E-ENGINE-LOST';
    const fail=async()=>{
      if(!fault){
        const child=Number(readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim());
        assert.ok(child>0);
        assert.equal(readlinkSync('/proc/'+child+'/exe'),resolve(cwd,'target/release/county'));
        process.kill(child,'SIGKILL');
      }else assert.equal((await send({payload:'act',save:'save',saveSlot:0})).code,code);
      assert.equal((await send(show)).code,code);
      await page.goto(ready);
      await page.locator('.recovery:visible').waitFor();
    };
    const button=name=>page.locator('.recovery').getByRole('button',{name,exact:true});
    const upload=async buffer=>{
      const slots=page.locator('.recovery select');
      assert.equal(await slots.locator('option[value="0"]').count(),1);
      await slots.selectOption('1');
      const reply=page.waitForResponse(r=>r.url().endsWith('/save_import'));
      const dialog=page.waitForEvent('filechooser');
      await button('导入备份存档').click();
      await (await dialog).setFiles({name:'backup.ind',mimeType:'application/octet-stream',buffer});
      return (await reply).json();
    };
    const engines=()=>readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim().split(/\s+/).filter(Boolean);
    const engine=engines();
    await fail();
    assert.equal((await upload(Buffer.from('{}'))).result,'rejected');
    assert.equal((await send(show)).code,code);
    assert.ok(!existsSync(slot));
    assert.equal((await upload(backup)).result,'ok');
    await page.locator('.recovery').waitFor({state:'hidden'});
    assert.deepEqual(await send(show),initial);
    assert.deepEqual(readSlot(slot),backup);
    // 隔离中的进程还活着：导入由它自己核验接管，不另起子进程；失联时只起一个新进程。
    if(fault)assert.deepEqual(engines(),engine);
    else{assert.equal(engines().length,1);assert.notDeepEqual(engines(),engine);}
    const wait=initial.menu.find(r=>r.op==='time');
    assert.equal((await send({payload:'act',act:wait.act,numbers:{minutes:wait.numbers.minutes.min}})).result,'ok');
    rmSync(slot,{recursive:true});
    await fail();
    await button('重新开局').click();
    await page.locator('.recovery').waitFor({state:'hidden'});
    assert.ok((await send(show)).menu.some(r=>r.act===opening.act));
    assert.equal((await send(create)).result,'ok');
    assert.deepEqual(errors,[]);
    console.log('RECOVERY',code,'invalid rejected, valid restored, played, restarted');
  }finally{host.kill();await page.close();}
}
try{await exercise(false);await exercise(true);}finally{await browser.close();}
