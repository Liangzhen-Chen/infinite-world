// 仅供李白在 Linux 云机使用。在新临时目录构建一次性故障版本，正式检出与发布二进制保持原样。
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {cpSync,mkdirSync,readFileSync,writeFileSync,mkdtempSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {c,opening} from './browser.mjs';

const root=mkdtempSync(join(tmpdir(),'county-panic-'));
const crate=join(root,'engine-rs');
mkdirSync(crate);
for(const file of ['src','Cargo.toml','Cargo.lock','bridge.mjs'])cpSync(file,join(crate,file),{recursive:true});
cpSync('../tools/host',join(root,'tools/host'),{recursive:true});
for(const name of ['world','client','server-plugin'])symlinkSync(resolve('..',name),join(root,name),'dir');
const menu=join(crate,'src/menu.rs');
const source=readFileSync(menu,'utf8');
const marker='let actor=&self.actors()[id];';
assert.equal(source.split(marker).length,2);
writeFileSync(menu,source.replace(marker,marker+`
        static ONCE:std::sync::atomic::AtomicBool=std::sync::atomic::AtomicBool::new(true);
        if ONCE.swap(false,std::sync::atomic::Ordering::SeqCst){panic!("cloud menu fault");}
`));
execFileSync('cargo',['build','--release','--locked','--target-dir',join(crate,'target')],{cwd:crate,stdio:'inherit'});
symlinkSync(resolve('target/day0'),join(crate,'target/day0'),'dir');
const host=spawn(process.execPath,[join(root,'tools/host/serve.mjs')],{cwd:crate,
  env:{...process.env,PORT:'0',IF_ENGINE:'rust',IF_SAVE_ROOT:root},stdio:['ignore','pipe','inherit']});
try{
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('宿主未启动');})]);
  const url=new URL('../menu',JSON.parse(line.toString()).ready);
  const send=async body=>(await fetch(url,{method:'POST',body:JSON.stringify(body)})).json();
  const show={payload:'ui',command:'view'};
  const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
  const start=await send({payload:'act',act:opening.act,slots:{place:0,lodge,species:0,origin:0}});
  assert.equal(start.result,'ok');
  const failure=await send(show);
  assert.deepEqual(failure,{result:'error',code:'E-ENGINE-FAULT',stateSeq:start.stateSeq});
  const hint=JSON.parse(readFileSync('../world/i18n/labels.zh.json'))[failure.code].hint;
  assert.match(hint,/查看失败.*再看一次.*暂停.*不能继续操作或保存.*读取之前的存档/);
  const recovered=await send(show);
  assert.equal(recovered.result,'ok');
  assert.equal(recovered.stateSeq,start.stateSeq);
  assert.equal(recovered.here.place,opening.slots.lodge[lodge]);
  console.log('PANIC-WEB',JSON.stringify({root,failure,hint,after:recovered.result,seq:recovered.stateSeq}));
}finally{host.kill();}
