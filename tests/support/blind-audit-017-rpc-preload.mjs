// Loaded only by the dedicated test host through --import. All engine work is real.
import assert from 'node:assert/strict';
import {createRequire,syncBuiltinESMExports} from 'node:module';
import {existsSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {StringDecoder} from 'node:string_decoder';

const builtin=createRequire(import.meta.url)('node:child_process');
const spawn=builtin.spawn;
const {COUNTY_017_EXE:exe,COUNTY_017_ARM:arm,COUNTY_017_RECEIPT:receipt}=process.env;
assert.ok(exe&&arm&&receipt);
let injected=false;

// Preserve writes and their callbacks, and observe complete request frames only.
builtin.spawn=function(...args){
  const child=spawn.apply(this,args);
  if(typeof args[0]!=='string'||resolve(args[0])!==resolve(exe))return child;
  const inputDecoder=new StringDecoder('utf8'),outputDecoder=new StringDecoder('utf8');
  let input='',output='',target;
  const write=child.stdin.write;
  child.stdin.write=function(chunk,...rest){
    const encoding=typeof rest[0]==='string'?/** @type {BufferEncoding} */(rest[0]):'utf8';
    input+=inputDecoder.write(typeof chunk==='string'?Buffer.from(chunk,encoding):chunk);
    for(let at;(at=input.indexOf('\n'))>=0;){
      const line=input.slice(0,at);input=input.slice(at+1);
      const request=JSON.parse(line);
      if(!injected&&target===undefined&&existsSync(arm)&&request.method==='act'
          &&request.params?.route==='menu'&&request.params.body?.save==='save'){
        target=request.id;
      }
    }
    return write.call(this,chunk,...rest);
  };

  // Reassemble bytes before parsing, including UTF-8 and newline boundaries.
  function frames(text,ended=false){
    output+=text;
    let ready='';
    for(let at;(at=output.indexOf('\n'))>=0;){
      const line=output.slice(0,at);output=output.slice(at+1);
      const response=JSON.parse(line);
      if(!injected&&target!==undefined&&response.id===target){
        assert.equal(response.jsonrpc,'2.0');
        assert.ok(Object.hasOwn(response,'result')&&!Object.hasOwn(response,'error'));
        assert.equal(response.result.result,'ok');
        assert.equal(child.exitCode,null);
        assert.equal(child.signalCode,null);
        process.kill(child.pid,0);
        injected=true;
        writeFileSync(receipt,JSON.stringify({pid:child.pid,id:target,alive:true,injections:1,original:response}));
        ready+=JSON.stringify({jsonrpc:'2.0',id:target,error:{code:-32603,message:'Injected RPC failure'}})+'\n';
      }else ready+=line+'\n';
    }
    if(ended){ready+=output;output='';}
    return ready;
  }
  const emit=child.stdout.emit;
  child.stdout.emit=function(event,...args){
    if(event==='data'){
      const chunk=args[0];
      const ready=frames(outputDecoder.write(typeof chunk==='string'?Buffer.from(chunk):chunk));
      return ready?emit.call(this,event,ready):true;
    }
    if(event==='end'){
      const ready=frames(outputDecoder.end(),true);
      if(ready)emit.call(this,'data',ready);
    }
    return emit.call(this,event,...args);
  };
  return child;
};
syncBuiltinESMExports();
