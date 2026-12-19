// Linux 云端真实宿主。停住子进程，让写请求悬而未决，再中断通道，检查恢复后没有重放。
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,readlinkSync,copyFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {c,opening} from './browser.mjs';

async function verify(resident){
const root=mkdtempSync(join(tmpdir(),'county-recovery-'));
const env={...process.env,PORT:'0',IF_ENGINE:'rust',IF_SAVE_ROOT:root};
if(resident)env.IF_RESIDENT=resident;
const host=spawn(process.execPath,['../tools/host/serve.mjs'],{env,stdio:['ignore','pipe','inherit']});
const children=()=>readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim().split(/\s+/).map(Number);
try{
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('宿主启动失败');})]);
  const url=new URL('../menu',JSON.parse(line.toString()).ready);
  const send=async body=>{
    const reply=await fetch(url,{method:'POST',body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
    assert.equal(reply.status,200);
    return reply.json();
  };
  const show={payload:'ui',command:'view'};
  const save={payload:'act',saveSlot:0,save:'save'};
  const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
  const create={payload:'act',act:opening.act,slots:{species:0,origin:0,place:0,lodge}};
  if(!resident)assert.equal((await send(create)).result,'ok');
  const view=await send(show);
  const sleep=Object.keys(c.actions).find(k=>c.effects[c.actions[k].effects.success[0].family].outputs[0].op==='sleep');
  if(resident){
    assert.equal(view.self.subject,resident);
    const wait=view.menu.find(a=>c.effects[c.actions[a.act].effects.success[0].family].outputs[0].op==='time');
    const r=await send({payload:'act',act:wait.act,numbers:{minutes:wait.numbers.minutes.min}});
    assert.ok(r.result==='ok'&&r.advancedMinutes>0);
  }else{
    assert.ok(view.unavailable.some(row=>row.act===sleep&&row.facts.reason==='why_not_tired'));
    const tired=await send({payload:'act',act:sleep});
    assert.equal(tired.code,'E-ACT-PRECONDITION');
    assert.equal(tired.facts.reason,'why_not_tired');
  }
  const before=await send(show);
  assert.equal((await send(save)).result,'ok');
  const wait=before.menu.find(a=>c.effects[c.actions[a.act].effects.success[0].family].outputs[0].op==='time');
  const body={payload:'act',act:wait.act,stateSeq:before.stateSeq,numbers:{minutes:wait.numbers.minutes.min}};
  const [pid]=children();
  assert.ok(pid>0);
  assert.equal(readlinkSync('/proc/'+pid+'/exe'),resolve('target/release/county'));
  process.kill(pid,'SIGSTOP');
  try{
    const pending=send(body);
    await delay(100);
    process.kill(pid,'SIGKILL');
    const interrupted=await pending;
    const lost={result:'error',code:'E-ENGINE-LOST'};
    assert.deepEqual(interrupted,lost);
    assert.match(JSON.parse(readFileSync('../world/i18n/labels.zh.json'))[interrupted.code].hint,/未保存的进度无法接续.*读取之前的存档.*重新开局/);
    for(const request of [body,show,save,show])assert.deepEqual(await send(request),lost);
    assert.ok(children().every(child=>!child||child===pid));
    assert.equal((await send({...save,save:'load',saveSlot:1})).code,'E-SAVE-EMPTY');
    assert.deepEqual(await send(show),lost);
    assert.equal((await send({...save,save:'load'})).result,'ok');
    assert.ok(children().some(child=>child>0&&child!==pid));
    assert.deepEqual(await send(show),before);
    assert.equal((await send(body)).result,'ok');
    assert.equal((await send(body)).code,'E-ACT-STALE');
    assert.equal((await send(show)).now.minute,before.now.minute+body.numbers.minutes);
    if(!resident){
      const [next]=children().filter(child=>child>0&&child!==pid);
      process.kill(next,'SIGKILL');
      await onceExit(next);
      assert.deepEqual(await send(show),lost);
      assert.equal((await send(create)).result,'ok');
      assert.deepEqual(await send(show),view);
    }
    console.log('RECOVERY',resident??'create',interrupted.code,'explicit load, exactly one confirmed action');
  }finally{
    if(children().includes(pid))process.kill(pid,'SIGCONT');
  }
}finally{host.kill();}
async function onceExit(pid){
  for(let i=0;i<100&&children().includes(pid);i++)await delay(10);
  assert.ok(!children().includes(pid));
}
}
await verify();
const seat=Object.keys(c.residents).sort()[0];
assert.ok(seat);
await verify(seat);

// 只用云端单测产生的真实在途快照。HTTP 端从菜单选择制作，检查报错、时钟与再次读档一致。
const sample=JSON.parse(readFileSync('target/craft-case.json'));
const root=mkdtempSync(join(tmpdir(),'county-craft-'));
mkdirSync(join(root,'county'));
copyFileSync('target/craft-before.json',join(root,'county','0.json'));
const host=spawn(process.execPath,['../tools/host/serve.mjs'],{env:{...process.env,PORT:'0',IF_ENGINE:'rust',
  IF_SAVE_ROOT:root,IF_RESIDENT:sample.maker},stdio:['ignore','pipe','inherit']});
try{
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('网页宿主启动失败');})]);
  const url=new URL('../menu',JSON.parse(line.toString()).ready);
  const send=async body=>(await fetch(url,{method:'POST',body:JSON.stringify(body)})).json();
  const view=()=>send({payload:'ui',command:'view'});
  async function attempt(){
    assert.equal((await send({payload:'act',save:'load',saveSlot:0})).result,'ok');
    const before=await view();
    assert.equal(before.self.subject,sample.maker);
    assert.equal(before.now.minute,sample.start);
    const row=before.menu.find(r=>r.act===sample.act);
    const recipe=row.slots.recipe.indexOf(sample.recipe);
    assert.ok(recipe>=0);
    const result=await send({payload:'act',act:row.act,stateSeq:before.stateSeq,slots:{recipe},numbers:{batches:1}});
    assert.equal(result.result,'rejected');
    assert.equal(result.code,'E-ACT-CRAFT-INPUT');
    assert.deepEqual(result.facts,{batches:0,asked:1,failed:0,reason:'why_missing_input'});
    assert.equal(result.facts.reason,'why_missing_input');
    assert.equal(result.advancedMinutes,sample.dt);
    assert.ok(sample.dt<sample.duration);
    const after=await view();
    assert.equal(after.now.minute,sample.start+sample.dt);
    return {result,after};
  }
  const first=await attempt();
  assert.deepEqual(await attempt(),first);
  console.log('CRAFT-LOSS-WEB',sample,first.result);
}finally{host.kill();}
