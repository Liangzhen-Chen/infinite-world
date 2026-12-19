// 相同创世、相同开局。核过原始摘要和每笔拒绝的请求边界后才比较分段。
import {readFileSync,readdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const root=process.env.COUNTY_PROTOCOL_TEMP;
const files=readdirSync(root,{recursive:true}).filter(n=>n.endsWith('/county/0.json'));
assert.equal(files.length,1);
const read=path=>readFileSync(path,'utf8');
const checksum=text=>createHash('sha256').update(text).digest('hex');
const pack=JSON.parse(read(join(root,files[0])));
const bytes=pack.shards[pack.manifest.shardDigests.state];
assert.equal(checksum(bytes),pack.manifest.shardDigests.state);
const minutePath=process.env.COUNTY_AUDIT_STATE;
const minuteText=read(minutePath);
const minuteHash=read(minutePath+'.sha256').trim().split(/\s+/)[0];
assert.equal(checksum(minuteText),minuteHash);
console.log('AUDIT raw digests',pack.manifest.shardDigests.state,minuteHash);

const daily=JSON.parse(bytes),piecewise=JSON.parse(minuteText);
const genesis=read('target/day0/state.json');
assert.equal(checksum(genesis),pack.manifest.day0);
const {county:{at,day:total}}=JSON.parse(genesis);
assert.deepEqual(daily.inputs[0],piecewise.inputs[0]);
assert.equal(daily.inputs.length,2);
assert.deepEqual(daily.inputs.slice(1),[{step:total}]);
assert.deepEqual(piecewise.inputs.slice(1),Array.from({length:total},()=>({step:1})));
assert.equal(pack.manifest.clockMinute,at+total);

// 独立原版错误簿给行动者、时间和请求量，内核 stderr 给拒因明细。不得从 Rust 事件构造预期。
const folder=dirname(minutePath);
const {errors,meals}=JSON.parse(read(join(folder,'frozen-meals.json')));
const diagnostics=read(join(folder,'frozen-reports.log')).split(/\r?\n/)
  .filter(line=>line.startsWith('{')).map(line=>JSON.parse(line)).filter(x=>Object.hasOwn(x,'code'));
assert.equal(diagnostics.length,errors.length);
assert.equal(meals.filter(m=>m.code!==null).length,errors.length);
const seen=new Set();
const reference=errors.map(([actor,start,due,op,resource,asked,code],index)=>{
  assert.ok(Number.isSafeInteger(due)&&at<=start&&start<due&&due<=at+total);
  assert.ok(!index||errors[index-1][2]<=due);
  const id=JSON.stringify([actor,due]);
  assert.ok(!seen.has(id));
  seen.add(id);
  assert.deepEqual(meals.filter(m=>m.id===actor&&m.start===start),[
    {id:actor,start,due,op,resource,asked,code,actual:0}
  ]);
  const report=diagnostics[index];
  assert.equal(report.code,code);
  assert.equal(report.fields.want,asked);
  assert.equal(report.fields.have,0);
  assert.ok(typeof report.fields.reason==='string'&&report.fields.reason.length>0);
  return {actor,code,reason:report.fields.reason,minute:due};
});
assert.ok(reference.length>0,'本次对照需要原版真实拒绝事件');

function checkEvents(game){
  assert.equal(game.offset,0);
  assert.equal(game.minute,at+total);
  let from=at;
  const bounds=game.inputs.slice(1).map(({step},i)=>{
    const until=from+step;
    const span={from,until,seq:i+2};
    from=until;
    return span;
  });
  assert.equal(from,game.minute);
  assert.equal(game.events.length,reference.length);
  for(const [i,{actor,code,reason,minute}] of reference.entries()){
    const span=bounds.find(b=>b.from<minute&&minute<=b.until);
    assert.ok(span);
    assert.deepEqual(game.events[i],{kind:'event',ok:false,actor,code,reason,seq:span.seq});
  }
}

function comparison(text,game){
  checkEvents(game);
  const [first,...tail]=game.events;
  for(const events of [[{...first,seq:first.seq+1},...tail],tail,[first,...game.events],
      [{...first,reason:''},...tail]]){
    assert.throws(()=>checkEvents({...game,events}),assert.AssertionError);
  }
  // 只在副本中换序号，先要求事件原文能逐字节复现。其他字段不经 JS 数值再序列化。
  const normalized=game.events.map((e,i)=>({...e,seq:reference[i].minute}));
  const replace=(s,k,before,after)=>{
    const field='"'+k+'":'+JSON.stringify(before);
    assert.equal(s.split(field).length,2);
    return s.replace(field,()=>'"'+k+'":'+JSON.stringify(after));
  };
  return replace(replace(text,'events',game.events,normalized),'inputs',game.inputs,[]);
}
const a=comparison(bytes,daily),b=comparison(minuteText,piecewise);
if(a!==b){
  let k=0;
  while(a[k]===b[k])k++;
  const excerpt=text=>text.slice(Math.max(0,k-60),k+90);
  console.error('AUDIT first byte mismatch',Buffer.byteLength(a.slice(0,k)),excerpt(a),excerpt(b));
}
assert.equal(checksum(a),checksum(b));
assert.ok(a===b,'分段规范化后存在其他字节差异');
console.log('AUDIT byte-identical state excluding input segmentation',checksum(a),'verified events',reference.length);
