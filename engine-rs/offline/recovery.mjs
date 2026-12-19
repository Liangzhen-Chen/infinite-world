// Linux 云端真实宿主。停住子进程，让写请求悬而未决，再中断通道，检查恢复后没有重放。
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,readlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {c,opening} from './browser.mjs';

const root=mkdtempSync(join(tmpdir(),'county-recovery-'));
const env={...process.env,PORT:'0',IF_ENGINE:'rust',IF_SAVE_ROOT:root};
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
  assert.equal((await send({payload:'act',act:opening.act,slots:{species:0,origin:0,place:0,lodge}})).result,'ok');
  const view=await send(show);
  const sleep=Object.keys(c.actions).find(k=>c.effects[c.actions[k].effects.success[0].family].outputs[0].op==='sleep');
  assert.ok(view.unavailable.some(row=>row.act===sleep&&row.facts.reason==='why_not_tired'));
  const tired=await send({payload:'act',act:sleep});
  assert.equal(tired.code,'E-ACT-PRECONDITION');
  assert.equal(tired.facts.reason,'why_not_tired');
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
    assert.ok(['E-EFF-RX','E-ACT-STALE'].includes(interrupted.code),JSON.stringify(interrupted));
    assert.ok(JSON.parse(readFileSync('../world/i18n/labels.zh.json'))[interrupted.code].hint);
    assert.equal((await send(body)).code,'E-ACT-STALE');
    const fresh=await send(show);
    assert.equal(fresh.result,'ok');
    assert.equal(fresh.self,null);
    assert.notEqual(children()[0],pid);
    assert.equal((await send({...save,save:'load'})).result,'ok');
    assert.deepEqual(await send(show),before);
    assert.equal((await send(body)).result,'ok');
    assert.equal((await send(body)).code,'E-ACT-STALE');
    assert.equal((await send(show)).now.minute,before.now.minute+body.numbers.minutes);
    console.log('RECOVERY',interrupted.code,'fresh session, explicit load, exactly one confirmed action');
  }finally{
    if(children().includes(pid))process.kill(pid,'SIGCONT');
  }
}finally{host.kill();}
