// 经与网页相同的 HTTP 入口操作。所有后续选项取自刚刷新的界面。
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export const {county:c,opening:[opening]}=JSON.parse(readFileSync(new URL('../target/day0/state.json',import.meta.url)));
const effect=a=>c.effects[c.actions[a.act].effects.success[0].family].outputs[0];

export async function browser(run){
  const env={...process.env,PORT:'0',IF_ENGINE:'rust',IF_SAVE_ROOT:mkdtempSync(join(tmpdir(),'county-'))};
  const host=spawn(process.execPath,['../tools/host/serve.mjs'],{env,stdio:['ignore','pipe','inherit']});
  try{
    const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('网页宿主未启动');})]);
    const {ready}=JSON.parse(line.toString());
    async function send(body){
      const response=await fetch(new URL('../menu',ready),{method:'POST',body:JSON.stringify(body)});
      assert.equal(response.status,200);
      return response.json();
    }
    const ok=v=>{assert.equal(v.result,'ok',JSON.stringify({code:v.code,facts:v.facts}));return v;};
    const view=async()=>ok(await send({payload:'ui',command:'view'}));
    let v=await view();
    function row(op,dir){
      return v.menu.find(a=>effect(a).op===op&&(!dir||c.parameters.directions[effect(a).paramsRX.direction]===dir));
    }
    async function act(a,slots,numbers={}){
      const result=ok(await send({payload:'act',act:a.act,slots,numbers,stateSeq:v.stateSeq}));
      v=await view();
      return result;
    }
    const balance=(resource,field='carried')=>v.self[field].filter(l=>l.resource===resource).reduce((n,l)=>n+BigInt(l.balance),0n);
    await run({get v(){return v;},send,view,row,act,balance});
  }finally{host.kill();}
}
