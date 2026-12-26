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
for(const file of ['src','Cargo.toml','Cargo.lock','bridge.mjs'])cpSync(file,join(crate,file),{recursive:true});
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
// 在临时副本的落盘与接管之间注入故障。另在宿主收到成功回执后关掉候选连接。
const adopting='||self.adopt(restored)';
const patched=readFileSync(session,'utf8');
assert.equal(patched.split(adopting).length,2);
writeFileSync(session,patched.replace(adopting,`||{
    match std::env::var("IMPORT_INTERRUPT").as_deref(){
        Ok("adopt")=>panic!("adoption fault"),
        Ok("exit")=>std::process::exit(1),
        _=>self.adopt(restored),
    }
}`));
const bridge=join(crate,'bridge.mjs');
const attaching='if (stopped || next.closed)';
const hostSource=readFileSync(bridge,'utf8');
assert.equal(hostSource.split(attaching).length,2);
writeFileSync(bridge,hostSource.replace(attaching,`
        if (route === routes.save_import && process.env.IMPORT_INTERRUPT === 'attach') next.close();
        ${attaching}`));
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

async function recoveryImport(phase){
  const save=mkdtempSync(join(tmpdir(),'county-import-'));
  const host=spawn(process.execPath,['../tools/host/serve.mjs'],{cwd:crate,
    env:{...process.env,PORT:'0',IF_SAVE_ROOT:save,IMPORT_INTERRUPT:phase},stdio:['ignore','pipe','inherit']});
  try{
    const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('host');})]);
    const {ready}=JSON.parse(line.toString());
    const send=async(body,route='menu')=>{
      const response=await fetch(new URL('../'+route,ready),{method:'POST',body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
      assert.equal(response.status,200);
      return response.json();
    };
    const show={payload:'ui',command:'view'};
    const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
    assert.equal((await send({payload:'act',act:opening.act,slots:{place:0,lodge,species:0,origin:0}})).result,'ok');
    const initial=await send(show);
    const store={payload:'act',save:'save',saveSlot:1};
    const dir=join(save,'county','slot-1');
    assert.equal((await send(store)).result,'ok');
    const original=readSlot(dir);
    const wait=initial.menu.find(r=>r.op==='time');
    assert.equal((await send({payload:'act',act:wait.act,numbers:{minutes:wait.numbers.minutes.min}})).result,'ok');
    const live=await send(show);
    assert.ok(live.now.minute>initial.now.minute);
    assert.equal((await send(store)).result,'ok');
    const incoming=readSlot(dir);
    const upload=bytes=>send({slot:1,bytes:bytes.toString('base64')},'save_import');
    const healthy=await upload(original);
    assert.equal(healthy.result,'ok');
    assert.equal(healthy.facts.switched,false);
    assert.deepEqual(await send(show),live);
    assert.deepEqual(readSlot(dir),original);
    const isolated=phase==='quarantine';
    if(isolated){
      assert.equal((await send({...store,saveSlot:0})).code,'E-ENGINE-FAULT');
    }else{
      const child=Number(readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim());
      assert.ok(child>0);
      assert.equal(readlinkSync('/proc/'+child+'/exe'),resolve(crate,'target/release/county'));
      process.kill(child,'SIGKILL');
    }
    const code=isolated?'E-ENGINE-FAULT':'E-ENGINE-LOST';
    assert.equal((await send(show)).code,code);
    assert.equal((await upload(incoming.subarray(0,-1))).result,'rejected');
    assert.equal((await send(show)).code,code);
    assert.deepEqual(readSlot(dir),original);
    const result=await upload(incoming);
    const switched=isolated||phase==='recover';
    assert.equal(result.result,switched?'ok':'error');
    assert.equal(result.facts.switched,switched);
    if(switched)assert.deepEqual(await send(show),live);
    else{
      assert.equal(result.code,phase==='adopt'?'E-ENGINE-FAULT':'E-ENGINE-LOST');
      assert.equal((await send(show)).code,'E-ENGINE-LOST');
    }
    if(phase==='exit'){
      assert.equal(result.facts.slot,1);
      assert.equal(result.facts.written,'unknown');
      assert.equal(result.facts.backupAvailable,'unknown');
    }else{
      assert.equal(result.save.slot,1);
      assert.equal(result.save.clockMinute,live.now.minute);
      assert.equal(result.facts.written,true);
      assert.equal(result.facts.backupAvailable,true);
    }
    assert.deepEqual(readSlot(dir),incoming);
    // 不再导入。损坏新主档后，从轮换出的旧主档恢复并实际推进。
    writeFileSync(join(dir,'manifest.json'),'{}');
    const rollback=await send({...store,save:'load'});
    assert.equal(rollback.save.previous,true);
    assert.deepEqual(await send(show),initial);
    assert.equal((await send(store)).result,'ok');
    assert.deepEqual(readSlot(dir),original);
    assert.equal((await send({payload:'act',act:wait.act,numbers:{minutes:wait.numbers.minutes.min}})).result,'ok');
    assert.deepEqual(await send(show),live);
    console.log('IMPORT-RECOVERY',phase,JSON.stringify(result),'previous restored and advanced');
  }finally{host.kill();}
}
for(const phase of ['recover','quarantine','adopt','attach','exit'])await recoveryImport(phase);
