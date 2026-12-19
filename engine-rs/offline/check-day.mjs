// 同一创世、同一开局。比较逐分钟自然推进与实际桥接一次推进一日的全部状态。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const root = process.env.COUNTY_PROTOCOL_TEMP;
const paths = readdirSync(root,{recursive:true}).filter(n=>n.endsWith('/county/0.json'));
assert.equal(paths.length,1);
const pack = JSON.parse(readFileSync(join(root,paths[0])));
const bytes = pack.shards[pack.manifest.shardDigests.state];
const checksum = text => createHash('sha256').update(text).digest('hex');
assert.equal(checksum(bytes),pack.manifest.shardDigests.state);
const daily = JSON.parse(bytes);
const minuteText = readFileSync(process.env.COUNTY_AUDIT_STATE,'utf8');
const piecewise = JSON.parse(minuteText);
const total = daily.inputs[1].step;
assert.deepEqual(daily.inputs[0],piecewise.inputs[0]);
assert.equal(daily.inputs.length,2);
assert.deepEqual(piecewise.inputs.slice(1),Array.from({length:total},()=>({ step:1 })));
const withoutInputs = (text,game) => {
  // 去掉唯一不同的输入日志，保留其余字段原字节，包括可能超出 JS 整数精度的余额。
  const field = '"inputs":'+JSON.stringify(game.inputs);
  assert.equal(text.split(field).length,2);
  return checksum(text.replace(field,'"inputs":[]'));
};
const hash = withoutInputs(bytes,daily);
assert.equal(hash,withoutInputs(minuteText,piecewise));
console.log('AUDIT byte-identical state excluding input segmentation',hash);
