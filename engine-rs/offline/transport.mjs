// 用真实常驻程序检查 Day-0 拒载、逐行请求与 EOF，再通过网页宿主原有入口跨进程存读。
import {spawnSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {copyFileSync,readFileSync,mkdtempSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {c,opening} from './browser.mjs';

const binary='./target/release/county'+(process.platform==='win32'?'.exe':'');
const base=mkdtempSync(join(tmpdir(),'manifest-'));
const manifest=JSON.parse(readFileSync('target/day0/manifest.json'));
const file=join(base,'manifest.json');
const state=join(base,'state.json');
copyFileSync('target/day0/state.json',state);
const frame=(id,method)=>JSON.stringify({id,method,params:{},jsonrpc:'2.0'});
const create=frame(1,'createSession');
const frames=lines=>{
  const proc=spawnSync(binary,['../world',base,base],{encoding:'utf8',input:lines.join('\n')+'\n'});
  assert.equal(proc.status,0,proc.stderr);
  const replies=proc.stdout.trimEnd().split('\n').map(line=>JSON.parse(line));
  assert.equal(replies.length,lines.length);
  assert.ok(replies.every(r=>r.jsonrpc==='2.0'));
  return replies;
};
const broken=x=>(x.startsWith('0')?'1':'0')+x.slice(1);
for(const [key,value] of Object.entries({schema:manifest.schema+'!',version:manifest.version+1,
  wireVersion:manifest.wireVersion+1,seed:manifest.seed+1,worldDigest:broken(manifest.worldDigest),stateDigest:broken(manifest.stateDigest)})){
  writeFileSync(file,JSON.stringify({...manifest,[key]:value}));
  const [reply,after]=frames([create,frame(2,'snapshot')]);
  assert.equal(reply.error.code,-32000,key);
  assert.equal(after.error.code,-32001,key);
}
writeFileSync(file,JSON.stringify(manifest));
const [bad,ok,dup,unknown]=frames(['{',create,create,frame(3,'unknown')]);
assert.equal(bad.error.code,-32700);
assert.equal(ok.result.wire.version,manifest.wireVersion);
assert.equal(dup.error.code,-32602);
assert.equal(unknown.error.code,-32601);
console.log('TRANSPORT invalid schema, versions, seed and both digests refused, one reply per line and clean EOF');

const routes=JSON.parse(readFileSync('../client/layout.json')).routes;
async function visit(run){
  const env={...process.env,PORT:'0',IF_ENGINE:'rust',IF_SAVE_ROOT:mkdtempSync(join(tmpdir(),'import-'))};
  const host=spawn(process.execPath,['../tools/host/serve.mjs'],{env,stdio:['ignore','pipe','inherit']});
  try{
    const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('宿主启动失败');})]);
    const {ready}=JSON.parse(line.toString());
    const post=async(route,body)=>{
      const response=await fetch(new URL(routes[route],ready),{method:'POST',body:JSON.stringify(body)});
      assert.equal(response.status,200);
      return route==='export'?Buffer.from(await response.arrayBuffer()):response.json();
    };
    const menu=async body=>{
      const r=await post('menu',body);
      assert.equal(r.result,'ok',JSON.stringify({code:r.code,facts:r.facts}));
      return r;
    };
    return await run(post,menu);
  }finally{host.kill();}
}
const show={payload:'ui',command:'view'};
const save={payload:'act',save:'save',saveSlot:0};
const advance=async(menu,v)=>{
  const row=v.menu.find(r=>c.effects[c.actions[r.act].effects.success[0].family].outputs[0].op==='time');
  await menu({payload:'act',act:row.act,slots:{},numbers:{minutes:row.numbers.minutes.min},stateSeq:v.stateSeq});
  const result=await menu(show);
  await menu(save);
  return result;
};
const [bytes,view,after,next]=await visit(async(post,menu)=>{
  const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
  await menu({payload:'act',act:opening.act,slots:{place:0,lodge,species:0,origin:0}});
  const first=await advance(menu,await menu(show));
  const bytes=await post('export',{slot:0});
  const next=await advance(menu,first);
  return [bytes,first,next,await post('export',{slot:0})];
});
await visit(async(post,menu)=>{
  const imported=await post('import',{slot:0,bytes:bytes.toString('base64')});
  assert.equal(imported.result,'ok',String(imported.code));
  const invalid=JSON.parse(bytes);
  invalid.manifest.shardDigests.state=broken(invalid.manifest.shardDigests.state);
  const bad=await post('import',{slot:0,bytes:Buffer.from(JSON.stringify(invalid)).toString('base64')});
  assert.equal(bad.result,'rejected');
  assert.equal(bad.code,'E-SAVE-SHARD-DIGEST');
  assert.ok((await post('export',{slot:0})).equals(bytes));
  await menu({...save,save:'load'});
  const current=await menu(show);
  assert.deepEqual(current,view);
  assert.deepEqual(await advance(menu,current),after);
  assert.ok((await post('export',{slot:0})).equals(next));
});
console.log('TRANSPORT separate hosts matched exports before and after resume, failed import preserved slot',bytes.length,next.length);
