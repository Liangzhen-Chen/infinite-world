// 双端独立开局。冻结引擎作为对照，只运行在云端验收进程。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from 'express';
import { init } from '../../server-plugin/index.mjs';

const g = await init(Router());
const [opening] = g.menu(null).affordances;
let slots;
for (const lodge of opening.slots.lodge.keys()) {
  slots = { species: 0, origin: 0, place: 0, lodge };
  if (g.act({ act: opening.act, slots }).ok) break;
}
const view = g.menu(null);
assert.ok(view.self);
const env = { ...process.env, PORT:'0', IF_ENGINE:'rust', IF_SAVE_ROOT:mkdtempSync(join(tmpdir(),'host-')) };
const host = spawn(process.execPath, ['../tools/host/serve.mjs'], { env, stdio:['ignore','pipe','inherit'] });
try {
  const [line] = await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('宿主启动失败');})]);
  const { ready } = JSON.parse(line.toString());
  assert.equal((await fetch(ready)).status,200);
  const post = async (path,body) => {
    const response = await fetch(new URL('../'+path,ready),{ method:'POST',body:JSON.stringify(body) });
    assert.equal(response.status,200);
    return response;
  };
  const menu = async body => (await post('menu',body)).json();
  const show = () => menu({ payload:'ui',command:'view' });
  assert.deepEqual((await show()).menu,[opening]);
  assert.equal((await menu({ payload:'act',act:opening.act,slots })).result,'ok');
  const first = await show();
  assert.equal(first.result,'ok');
  assert.equal(first.self.subject,view.self.subject);
  assert.equal(first.here.place,view.here.place);
  assert.deepEqual(first.self.needs,view.self.needs);
  const balance = list => list.map(x=>[x.resource,x.purpose,x.balance]).sort();
  assert.deepEqual(balance(first.self.accounts),balance(view.self.accounts));
  assert.equal(first.now.season?.id,view.now.season?.id);
  assert.equal(first.now.weather?.state,view.now.weather?.state);
  const malformed = await menu({ payload:'ui',command:'view',extra:true });
  assert.equal(malformed.result,'rejected');
  assert.equal(malformed.code,'E-WIRE-ENVELOPE');
  assert.equal(malformed.advancedMinutes,undefined);
  assert.equal((await menu({ payload:'act',save:'save',saveSlot:0 })).result,'ok');
  const bytes = Buffer.from(await (await post('save_export',{slot:0})).arrayBuffer());
  assert.ok(JSON.parse(bytes).manifest);
  const restore = async bytes => (await post('save_import',{slot:0,bytes:bytes.toString('base64')})).json();
  assert.equal((await restore(bytes)).result,'ok');
  assert.equal((await restore(bytes.subarray(1))).result,'rejected');
  assert.equal((await menu({ payload:'act',save:'load',saveSlot:0 })).result,'ok');
  assert.deepEqual(await show(),first);
  console.log('网页宿主开局、上下行与存读对照通过');
} finally {
  host.kill();
}
