import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { initRust } from '../../engine-rs/bridge.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { express } from '../support/express.mjs';

const route=JSON.parse(readFileSync(new URL('../../world/display/client-route.json',import.meta.url),'utf8'));
const ok=reply=>assert.equal(reply.result,'ok',JSON.stringify(reply));

async function cold(trial){
  const root=testTempRoot('dawn-g7-');
  const app=express(),router=express.Router();
  const host=await initRust(router,root,route);
  app.use((req,res,next)=>{res.set('Save-Slot-Count',String(host.saveSlotCount));next();});
  app.use(router);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:1500,height:920}});
    const menu=url+'/menu';
    const view=()=>page.request.post(menu,{data:{payload:'ui',command:'view'}}).then(r=>r.json());
    const send=data=>page.request.post(menu,{data:{payload:'act',...data}}).then(r=>r.json());
    await page.goto(url+'/'+route.mount+'/');
    const start=page.locator('[data-opening="start"]:visible');
    await start.waitFor();
    assert.equal(await page.locator('.opening-save:visible').count(),0);
    const action=page.waitForResponse(r=>r.url()===menu&&r.request().postDataJSON().payload==='act');
    const ready=page.waitForResponse(r=>r.url()===menu&&r.request().postDataJSON().payload==='ui'&&r.ok()
      ?r.json().then(v=>v.self?.subject&&v.menu.some(a=>a.op==='walk')):false);
    // Subscribe before clicking so either response can arrive before the click promise settles.
    void ready.catch(()=>{});
    const begin=performance.now();
    await start.click();
    const reply=await (await action).json();
    console.log('G7_START_REPLY',JSON.stringify({trial,reply}));
    ok(reply);
    const response=await ready;
    await page.locator('.visual.inworld .field').waitFor();
    const elapsed=performance.now()-begin;
    const world=await response.json();
    assert.equal(world.now.minuteOfDay,world.spatial.day*7/24);
    assert.notEqual(world.here.place,world.opening.identity.lodge);
    assert.equal(world.opening.identity.generation,0);
    console.log('G7_COLD',JSON.stringify({trial,elapsedMs:Math.round(elapsed),minute:world.now.minute,site:world.here.place}));

    if(trial===5){
      ok(await send({save:'save',saveSlot:0}));
      let landed;
      let repeated;
      await page.route(menu,async interception=>{
        const request=interception.request().postDataJSON();
        if(request.restart===undefined){await interception.continue();return;}
        repeated=request;
        const result=await interception.fetch();
        landed=await result.json();
        await interception.abort('connectionreset');
      });
      const missed=page.waitForEvent('requestfailed',r=>r.url()===menu&&r.postDataJSON().restart===0);
      await page.locator('[data-module="restart"]').click();
      await missed;
      await page.unroute(menu);
      ok(landed);
      await page.reload();
      await page.locator('.visual.inworld .field').waitFor();
      const restarted=await view();
      assert.equal(restarted.now.minute,world.now.minute);
      assert.equal(restarted.opening.identity.generation,1);
      assert.equal((await send(repeated)).code,'E-ACT-STALE');
      assert.deepEqual((await view()).opening.identity,restarted.opening.identity);
      ok(await send({save:'load',saveSlot:0}));
      const loaded=await view();
      assert.equal(loaded.now.minute,world.now.minute);
      assert.deepEqual(loaded.opening.identity,world.opening.identity);
      assert.deepEqual(loaded.self.carried,world.self.carried);
      console.log('G7_RECONNECT one restart committed despite a lost receipt, original save restores');
    }
    return elapsed;
  }finally{
    await browser.close();
    server.closeAllConnections();
    server.close();
    host.close();
    removeTempRoot(root);
  }
}

test('G7 五次冷启动一键可走，回执丢失后重连只接管一次',async ()=>{
  const samples=[];
  for(let trial=1;trial<=5;trial++)samples.push(await cold(trial));
  assert.ok(samples.every(ms=>ms<=5000),JSON.stringify(samples));
});
