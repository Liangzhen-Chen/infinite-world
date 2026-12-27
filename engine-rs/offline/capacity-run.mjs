// Temporary #367 measurement entry: reuse the existing single-sided cloud trajectory.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const out=resolve('target/capacity-evidence');
mkdirSync(out,{recursive:true});
const source=readFileSync(new URL('./cloud.mjs',import.meta.url),'utf8');
const anchor='      census(read(),i);';
assert.equal(source.split(anchor).length,2,'sample hook must match exactly once');
const instrumented="import {capture} from './capacity-capture.mjs';\n"+source.replace(anchor,
  anchor+'\n      await capture({path,day:i,minute,initialAt:c.at,minutesPerDay:c.day,residentIds:Object.keys(c.residents),slots});');
const generated=new URL(`./.capacity-cloud-${process.pid}.mjs`,import.meta.url);
writeFileSync(generated,instrumented,{flag:'wx'});
writeFileSync(resolve(out,'instrumented-cloud.mjs'),instrumented);
process.env.COUNTY_CENSUS='45,140';
process.argv=[process.execPath,generated.pathname,'--days','140'];
await import(generated.href);
// Both captures must finish before a result is published; never infer a missing sample.
const {summarize}=await import('./capacity-capture.mjs');
summarize();
