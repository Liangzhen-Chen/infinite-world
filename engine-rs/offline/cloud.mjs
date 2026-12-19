// 李白安排云机执行。每段只计一次真实 release 进程 RPC，存读和输出在推进计时之外。
import assert from 'node:assert/strict';
import {mkdtempSync,statSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {connect} from '../bridge.mjs';
import {c,opening} from './browser.mjs';

assert.equal(process.env.IF_ENGINE,'rust');
const [mode,arg,...extra]=process.argv.slice(2);
const days=Number(arg);
assert.ok(!extra.length && Number.isSafeInteger(days) && days>0 && ['--through-day','--days'].includes(mode));
const calendar=mode==='--through-day';
const root=mkdtempSync(join(tmpdir(),'county-cloud-'));
process.env.COUNTY_METRICS='1';
const rpc=connect(root);
const ok=r=>{assert.equal(r.result,'ok',JSON.stringify({code:r.code,facts:r.facts,elapsed:r.advancedMinutes}));return r;};
const act=async body=>ok(await rpc.call('act',{route:'menu',body:{payload:'act',...body}}));
const view=async()=>ok(await rpc.call('snapshot',{route:'menu',body:{payload:'ui',command:'view'}}));
const people=Object.keys(c.residents).length+1;
const log=row=>console.log(JSON.stringify(row));
try{
  await rpc.call('createSession',{});
  const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
  const slots={place:0,lodge,species:0,origin:0};
  await act({act:opening.act,slots});
  const manifest=JSON.parse(readFileSync('target/day0/manifest.json'));
  const market=c.parameters.market;
  log({manifest,root,slots,people,market,mode,days,at:c.at,minutesPerDay:c.day});
  let minute=c.at;
  async function advance(minutes,phase){
    const from=minute;
    const start=performance.now();
    const result=await rpc.call('step',{minutes});
    const elapsed=performance.now()-start;
    assert.equal(ok(result).advancedMinutes,minutes);
    minute+=minutes;
    const date=Math.floor(from/c.day);
    const open=date*c.day+market.openMinute;
    log({phase,date,from,to:minute,minutes,people,
      includesMarketOpen:date>=market.periodDays && date%market.periodDays===0 && open>=from && open<minute,
      seconds:elapsed/1000,microsecondsPerPersonDay:elapsed*1000*c.day/(people*minutes)});
  }
  if(calendar) {
    assert.equal(Math.floor(minute/c.day),0);
    await advance(c.day-minute,'opening');
  }
  for(let i=1;i<=days;i++)await advance(c.day,'day');
  assert.equal(minute,calendar?(days+1)*c.day:c.at+days*c.day);
  const before=await view();
  assert.equal(before.now.minute,minute);
  const start=performance.now();
  const saved=await act({save:'save',saveSlot:0});
  const written=performance.now();
  const path=join(root,'county','0.json');
  const bytes=statSync(path).size;
  const load=performance.now();
  const loaded=await act({save:'load',saveSlot:0});
  const end=performance.now();
  assert.deepEqual(saved.save,loaded.save);
  assert.deepEqual(before,await view());
  const pack=JSON.parse(readFileSync(path));
  const state=JSON.parse(pack.shards[pack.manifest.shardDigests.state]);
  assert.equal(Object.keys(state.actors).length,people);
  assert.ok(state.inputs.length<=c.day+1 && state.events.length<=c.day);
  log({minute,saveMs:written-start,loadMs:end-load,bytes,inputs:state.inputs.length,events:state.events.length,
    offset:state.offset,offerSeq:state.offer_seq,digest:pack.manifest.shardDigests.state,viewMatches:true});
} finally {rpc.close();}
