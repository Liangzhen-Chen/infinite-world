// Temporary evidence only. Production save codec and existing capacity checks are unchanged.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {constants,gzipSync,gunzipSync} from 'node:zlib';
import {connect} from '../bridge.mjs';
import {inspect,readSlot,repack,unpack} from './save.mjs';

const out=resolve('target/capacity-evidence');
const samples=[];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2)+'\n');
const same=(a,b,label)=>assert.ok(Buffer.from(a).equals(Buffer.from(b)),label);
const layout=JSON.parse(readFileSync(new URL('../../world/rules/tables/save-layout.json',import.meta.url)))
  .rows.find(row=>row.key==='files').value;
const compression={purpose:'external diagnostic only; not a production codec',
  tool:'node:zlib gzipSync',node:process.version,zlib:process.versions.zlib,
  level:9,memLevel:9,windowBits:15,strategy:constants.Z_DEFAULT_STRATEGY,mtime:0};

function closure(source,target,manifest){
  mkdirSync(join(target,layout.shardDir),{recursive:true});
  copyFileSync(join(source,layout.manifest),join(target,layout.manifest));
  const seen=new Set();
  const references=[];
  for(const [name,row] of Object.entries(manifest.blocks)){
    assert.match(row.rawSha256,/^[a-f0-9]{64}$/);
    assert.equal(row.codec,'none','this evidence is pinned to production IdentityCodec');
    const relative=join(layout.shardDir,row.rawSha256+layout.shardExt);
    const bytes=readFileSync(join(source,relative));
    assert.equal(bytes.length,row.encLen);
    assert.equal(bytes.length,row.rawLen);
    assert.equal(hash(bytes),row.rawSha256);
    if(!seen.has(relative))copyFileSync(join(source,relative),join(target,relative));
    seen.add(relative);
    references.push({name,...row,file:relative.replaceAll('\\','/')});
  }
  assert.equal(readdirSync(target).length,2,'only current manifest and its block directory');
  assert.equal(readdirSync(join(target,layout.shardDir)).length,seen.size);
  return references;
}

export async function capture({path,day,minute,initialAt,minutesPerDay,residentIds,slots}){
  assert.ok([45,140].includes(day));
  assert.ok(!samples.some(sample=>sample.day===day));
  assert.equal(initialAt,0,'reuse the existing midnight opening, do not shift the sample boundary');
  assert.equal(minute,initialAt+day*minutesPerDay);
  const folder=join(out,`day-${day}`);
  mkdirSync(folder,{recursive:true});
  const original=readSlot(path);
  const pack=unpack(original);
  assert.equal(pack.manifest.clockMinute,minute);
  same(repack(pack),original,'IND2 envelope reassembly');
  const snapshot=join(folder,'snapshot',layout.slotDirPrefix+'0');
  const references=closure(path,snapshot,pack.manifest);
  same(readSlot(snapshot),original,'standalone recovery closure');
  writeFileSync(join(folder,'save.ind'),original);
  const fromSlot=inspect(snapshot);
  const fromPackage=inspect(original);
  assert.deepEqual(fromSlot.manifest,pack.manifest);
  assert.deepEqual(fromPackage.manifest,pack.manifest);
  assert.equal(fromSlot.text,fromPackage.text,'slot and package use the production decoder');
  writeFileSync(join(folder,'decoded-state.json'),fromSlot.text+'\n');

  // A separate connection loads only this snapshot; it never steps or alters the continuing run.
  const recoveryRoot=mkdtempSync(join(tmpdir(),'capacity-readback-'));
  const recoverySlot=join(recoveryRoot,'county',layout.slotDirPrefix+'0');
  closure(snapshot,recoverySlot,pack.manifest);
  const verifier=connect(recoveryRoot);
  const ok=result=>{assert.equal(result.result,'ok',JSON.stringify(result));return result;};
  try{
    await verifier.call('createSession',{});
    const act=save=>verifier.call('act',{route:'menu',body:{payload:'act',save,saveSlot:0}}).then(ok);
    const loaded=await act('load');
    const saved=await act('save');
    assert.deepEqual(loaded.save,saved.save);
    const restored=readSlot(recoverySlot);
    same(restored,original,'real load/save must be byte identical without advancing time');
    writeFileSync(join(folder,'roundtrip.ind'),restored);
    assert.equal(inspect(restored).text,fromSlot.text);
  }finally{verifier.close();}
  same(readSlot(path),original,'verification must not write the original advancing session');

  const compressed=gzipSync(original,{level:compression.level,memLevel:compression.memLevel,
    windowBits:compression.windowBits,strategy:compression.strategy});
  assert.equal(compressed.readUInt32LE(4),0,'gzip header mtime is fixed');
  same(gunzipSync(compressed),original,'external gzip lossless byte comparison');
  writeFileSync(join(folder,'save.ind.gz'),compressed);
  const actors=Object.entries(fromSlot.state.actors);
  const originalResidents=new Set(residentIds);
  const roster=actors.map(([id,a])=>({id,alive:!a.lost,originalResident:originalResidents.has(id),
    visitor:a.visit!==undefined}));
  for(const id of residentIds)assert.ok(Object.hasOwn(fromSlot.state.actors,id));
  const originalResidentAlive=roster.filter(a=>a.originalResident&&a.alive).length;
  const allActorAlive=roster.filter(a=>a.alive).length;
  const population={originalResidentCount:residentIds.length,originalResidentAlive,allActorCount:roster.length,
    allActorAlive,otherActorAlive:allActorAlive-originalResidentAlive,roster};
  json(join(folder,'population.json'),population);
  const uniqueFiles=[...new Set(references.map(row=>row.file))];
  const currentSlotBytes=readFileSync(join(snapshot,layout.manifest)).length+
    uniqueFiles.reduce((sum,file)=>sum+readFileSync(join(snapshot,file)).length,0);
  const sample={day,minute,initialAt,minutesPerDay,calendarDay:minute/minutesPerDay,slots,
    head:process.env.GITHUB_SHA,base:'7208249480581ec3276427ebab39f584b79a8461',
    runId:process.env.GITHUB_RUN_ID,attempt:process.env.GITHUB_RUN_ATTEMPT,
    manifest:pack.manifest,population:{...population,roster:undefined},references,
    rawPackageBytes:original.length,currentManifestAndUniqueBlocksBytes:currentSlotBytes,
    diagnosticGzipBytes:compressed.length,compression,
    sha256:{raw:hash(original),roundtrip:hash(original),gzip:hash(compressed),
      currentManifest:hash(readFileSync(join(snapshot,layout.manifest)))},
    verified:{allCurrentReferencesIncluded:true,slotAndPackageDecoded:true,
      realLoadSaveByteEqual:true,gzipDecompressionByteEqual:true,originalSessionUnchanged:true},
    exclusions:'previous manifests, backup-only blocks, other slots and prior residual files are excluded'};
  json(join(folder,'sample.json'),sample);
  samples.push(sample);
  console.log(JSON.stringify({capacitySample:sample}));
}

function comparison(denominator,field){
  const [early,late]=samples;
  const a=BigInt(early[field]),b=BigInt(late[field]);
  const n=BigInt(early.population[denominator]),m=BigInt(late.population[denominator]);
  assert.ok(n>0n&&m>0n);
  return {denominator,bytes:field,
    day45:{bytes:String(a),alive:String(n),bytesPerAlive:{numerator:String(a),denominator:String(n)},
      within2800Bytes:a<=2800n*n,within2Point8KiB:5n*a<=14336n*n},
    day140:{bytes:String(b),alive:String(m),bytesPerAlive:{numerator:String(b),denominator:String(m)},
      within2800Bytes:b<=2800n*m,within2Point8KiB:5n*b<=14336n*m},
    perAlive140Over45:{numerator:String(b*n),denominator:String(a*m)},
    growthLimit:{left:String(b*n*10n),right:String(a*m*11n),operator:'<=',within110Percent:b*n*10n<=a*m*11n}};
}

export function summarize(){
  assert.deepEqual(samples.map(sample=>sample.day),[45,140]);
  const [early,late]=samples;
  for(const key of ['seed','day0','engineRulesDigest','dataPacksDigest'])
    assert.equal(early.manifest[key],late.manifest[key]);
  const comparisons=['originalResidentAlive','allActorAlive'].flatMap(denominator=>
    ['rawPackageBytes','diagnosticGzipBytes'].map(field=>comparison(denominator,field)));
  const summary={head:process.env.GITHUB_SHA,base:early.base,runId:process.env.GITHUB_RUN_ID,
    attempts:process.env.GITHUB_RUN_ATTEMPT,trajectory:'one unmodified cloud.mjs --days 140 run; samples after elapsed days 45 and 140',
    productionCodec:'none / IdentityCodec',productionCompressedRequirement:'unverified: no production compression selected',
    unitAmbiguity:'spec says 2.8 KB without defining decimal or binary; exact comparisons to both are retained',
    denominators:'originalResidentAlive matches the existing cloud census; allActorAlive also includes the player and external actors',
    compression,comparisons,samples};
  json(join(out,'summary.json'),summary);
  const rows=comparisons.map(c=>`|${c.denominator}|${c.bytes}|${c.day45.bytes}/${c.day45.alive}|${c.day140.bytes}/${c.day140.alive}|${c.perAlive140Over45.numerator}/${c.perAlive140Over45.denominator}|${c.growthLimit.left} <= ${c.growthLimit.right}: ${c.growthLimit.within110Percent}|`).join('\n');
  writeFileSync(join(out,'report.md'),`# #367 capacity evidence\n\nBase: ${early.base}. Head: ${summary.head}. Run: ${summary.runId}.\n\nOne single-sided trajectory, seed ${early.manifest.seed}, minutes ${early.minute} and ${late.minute}. All current manifest references are included in each independent snapshot; previous manifests and backup-only blocks are excluded. Each sample passed production inspection and actual load/save byte equality, and the external gzip roundtrip passed byte equality.\n\nProduction uses IdentityCodec and has no compression scheme selected. Gzip is diagnostic only; these results cannot establish production compliance with the compressed-size requirement. Exact integers and fractions control comparisons. Absolute comparisons to 2800 bytes and 2.8 KiB are in summary.json because the specification does not define the KB unit.\n\n|Population denominator|Bytes measured|Day 45 bytes/alive|Day 140 bytes/alive|140/45 per-alive ratio|110% cross-product comparison|\n|---|---|---|---|---|---|\n${rows}\n\nGzip tool and version: Node ${compression.node}, zlib ${compression.zlib}; level 9, memLevel 9, windowBits 15, default strategy, mtime 0. Original-resident and all-actor rosters are retained separately. This run does not establish other seeds, interventions, Step 2 behavior or any change in production codec.\n`);
  console.log(JSON.stringify({capacitySummary:summary}));
}
