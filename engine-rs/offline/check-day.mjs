// 相同创世、相同开局。核过原始摘要和每笔拒绝的请求边界后才比较分段。
import {readFileSync,readdirSync} from 'node:fs';
import {join,dirname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspect} from './save.mjs';
const root=process.env.COUNTY_PROTOCOL_TEMP;
const files=readdirSync(root,{recursive:true}).filter(n=>n.endsWith(sep+'county'+sep+'slot-0'+sep+'manifest.json'));
assert.equal(files.length,1);
const read=path=>readFileSync(path,'utf8');
const checksum=text=>createHash('sha256').update(text).digest('hex');
// 引擎读档时已核过各块。这里另算一遍盘上每块的摘要，并核它报出的清单就是盘上那一份。
const slot=join(root,dirname(files[0]));
const pack=inspect(slot);
assert.deepEqual(pack.manifest,JSON.parse(read(join(root,files[0]))));
for(const {rawSha256} of Object.values(pack.manifest.blocks))
  assert.equal(checksum(readFileSync(join(slot,'blocks',rawSha256+'.bin'))),rawSha256);
const bytes=pack.text;
const minutePath=process.env.COUNTY_AUDIT_STATE;
const minuteText=read(minutePath);
const minuteHash=read(minutePath+'.sha256').trim().split(/\s+/)[0];
assert.equal(checksum(minuteText),minuteHash);
console.log('AUDIT raw digests',pack.manifest.saveDigest,minuteHash);

const daily=JSON.parse(bytes),piecewise=JSON.parse(minuteText);
const genesis=read('target/day0/state.json');
assert.equal(checksum(genesis),pack.manifest.day0);
const {county:{at,day:total}}=JSON.parse(genesis);
assert.deepEqual(daily.inputs[0],piecewise.inputs[0]);
assert.equal(daily.inputs.length,2);
assert.deepEqual(daily.inputs.slice(1),[{step:total}]);
assert.deepEqual(piecewise.inputs.slice(1),Array.from({length:total},()=>({step:1})));
assert.equal(pack.manifest.clockMinute,at+total);

// 逐分钟推进记录每个拒绝时刻，以它核对整日推进的事件边界和原因。
const reference=piecewise.events.map(event=>{
  const {reason,seq}=event;
  assert.ok(typeof reason==='string'&&reason.length>0);
  assert.ok(seq>=2&&seq<=total+1);
  return {event,minute:at+seq-1};
});
assert.ok(reference.length>0);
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
  for(const [i,{event,minute}] of reference.entries()){
    const span=bounds.find(b=>b.from<minute&&minute<=b.until);
    assert.ok(span);
    assert.deepEqual(game.events[i],{...event,seq:span.seq});
  }
}

function comparison(text,game){
  checkEvents(game);
  const [first,...tail]=game.events;
  for(const events of [[{...first,seq:first.seq+1},...tail],tail,[first,...game.events],
      [{...first,reason:''},...tail],[{...first,facts:{...first.facts,tampered:true}},...tail]]){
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
