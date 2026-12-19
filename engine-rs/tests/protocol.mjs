import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from '../bridge.mjs';

const { county, opening } = JSON.parse(readFileSync(new URL('../target/day0/state.json', import.meta.url)));
const [row] = opening;
const { slots } = row;
const lodge = slots.lodge.indexOf(county.homes[slots.place[0]][0]);
const start = { payload:'act', act:row.act, slots:{ species:0, origin:0, place:0, lodge } };
const view = { route:'menu', body:{ payload:'ui', command:'view' } };
const root = () => mkdtempSync(join(tmpdir(),'county-'));
const ok = result => {assert.equal(result.result,'ok',JSON.stringify({code:result.code, facts:result.facts}));return result;};

test('串行开局、完整一日推进与存档复演',async t=>{
  const rpc=connect(root());
  t.after(()=>rpc.close());
  const act=body=>rpc.call('act',{route:'menu',body});
  const [,base,created,first]=await Promise.all([rpc.call('createSession',{}),rpc.call('snapshot',view),act(start),rpc.call('snapshot',view)]);
  assert.deepEqual(ok(base).menu,opening);
  ok(created);
  assert.equal(ok(first).self.subject,county.avatar);
  assert.equal(first.here.place,slots.lodge[lodge]);
  console.log('opening',first.now,first.menu.map(r=>r.act));
  const people=Object.keys(county.residents).length+1;
  assert.equal(people,753);
  const begin=performance.now();
  const day=ok(await rpc.call('step',{minutes:county.day}));
  const ms=performance.now()-begin;
  assert.equal(day.advancedMinutes,county.day);
  console.log({people,secondsPerDay:ms/1000,microsecondsPerPersonDay:ms*1000/people});
  const save=save=>act({payload:'act',save,saveSlot:0});
  ok(await save('save'));
  const data=await rpc.call('act',{route:'save_export',body:{slot:0}});
  const pack=JSON.parse(data.bytes);
  const state=JSON.parse(pack.shards[pack.manifest.shardDigests.state]);
  assert.equal(Object.keys(state.actors).length,people);
  assert.ok(Object.keys(state.ledger.outflow).length);
  console.log('consumption',state.ledger.outflow,'active',Object.values(state.actors).filter(a=>a.activity).length);
  console.log('observations',Object.values(state.actors).flatMap(a=>Object.values(a.observations)).reduce((n,x)=>n+x.encounters+1,0),
    'failures',state.events.length,'maxMeals',Math.max(...Object.values(state.actors).map(a=>a.body.meals.length)));
  const after=ok(await rpc.call('step',{minutes:1}));
  const seen=ok(await rpc.call('snapshot',view));
  ok(await save('load'));
  assert.deepEqual(await rpc.call('step',{minutes:1}),after);
  assert.deepEqual(await rpc.call('snapshot',view),seen);
});

test('关闭时清空当前与排队请求',async()=>{
  const rpc=connect(root());
  const work=[rpc.call('createSession',{}),rpc.call('snapshot',view)];
  rpc.close();
  for(const result of await Promise.allSettled(work))assert.equal(result.status,'rejected');
  await assert.rejects(rpc.call('snapshot',view));
});
