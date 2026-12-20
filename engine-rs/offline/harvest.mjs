// 从首熟前的真档复跑，记录存活居民的实际见闻、动作与进食。放在纯计时进程之外。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {connect} from '../bridge.mjs';
import {c} from './browser.mjs';

const lines=readFileSync(process.argv[2],'utf8').trim().split('\n');
const {root}=JSON.parse(lines.find(l=>l.startsWith('{"manifest":')));
const target=JSON.parse(lines.at(-1));
const read=()=>JSON.parse(readFileSync(join(root,'county','1.json')));
const pack=read();
const state=JSON.parse(pack.shards[pack.manifest.shardDigests.state]);
const live=Object.keys(c.residents).filter(id=>!state.actors[id].lost);
process.env.COUNTY_METRICS='1';
process.env.COUNTY_TRACE='1';
process.env.COUNTY_FOCUS=live.join(',');
const rpc=connect(root);
const save=async op=>{
  const r=await rpc.call('act',{route:'menu',body:{payload:'act',save:op,saveSlot:1}});
  assert.equal(r.result,'ok',JSON.stringify(r));
};
try{
  await rpc.call('createSession',{});
  await save('load');
  console.log('START',state.minute,live);
  for(let at=state.minute;at<target.minute;at+=c.day){
    const r=await rpc.call('step',{minutes:c.day});
    assert.equal(r.result,'ok',JSON.stringify(r));
    assert.equal(r.advancedMinutes,c.day);
  }
  await save('save');
  assert.equal(read().manifest.shardDigests.state,target.digest);
  console.log('HARVEST-REPLAY',target.minute,target.digest);
}finally{rpc.close();}
