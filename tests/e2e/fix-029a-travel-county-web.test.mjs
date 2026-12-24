import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {express} from '../support/express.mjs';
import {installByteConstants} from '../../tools/host/transport/bytes.mjs';
import {testTempRoot,removeTempRoot} from '../accept/temp-root.mjs';
import {connect} from '../../engine-rs/bridge.mjs';
import {mountClient} from '../../tools/host/transport/client-route.mjs';
import {createRouterCaps,routes} from '../../tools/host/transport/router.mjs';

const repo=new URL('../../',import.meta.url);
const read=path=>JSON.parse(readFileSync(new URL(path,repo),'utf8'));
const {county:c}=read('engine-rs/target/day0/state.json');
const route=read('world/display/client-route.json');

test('029a 赶路途中停下没有街景时，县图点镇子照样发出赶路，不被静默吞掉',async t=>{
  const seat=Object.keys(c.residents).sort()[0];
  const root=testTempRoot('travel-county-');
  const rpc=connect(root);
  const {wire,maxBodyBytes,saveSlotCount,kernelConstants}=await rpc.call('createSession',{seats:[seat]});
  installByteConstants(kernelConstants);
  const app=express(),router=express.Router();
  router.use((req,res,next)=>{res.set('Save-Slot-Count',String(saveSlotCount));next();});
  const {requestCap,replyCap}=createRouterCaps(router);
  requestCap.on(routes.menu,async(raw,reply)=>{
    /** @type {{payload:string}} */
    const body=requestCap.narrow(wire,'wire-up-menu-v1',raw);
    replyCap.postReply(reply,await rpc.call(body.payload==='ui'?'snapshot':'act',{route:'menu',seat,body}));
  },()=>({wire,maxBodyBytes}));
  mountClient(router,route,path=>{try{return readFileSync(new URL(path,repo));}catch{return null;}});
  app.use(router);
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(async()=>{await browser.close();server.closeAllConnections();server.close();rpc.close();removeTempRoot(root);});
  const show={route:'menu',seat,body:{payload:'ui',command:'view'}};

  // 真实引擎走出一段就停在路上：此时没有所在聚落，也没有街景。
  const start=await rpc.call('snapshot',show);
  const walking=start.menu.find(a=>a.op==='walk');
  const origin=start.spatial.scene.pos;
  const towns=new Map(start.spatial.county.towns.map(town=>[town.id,town.pos]));
  const far=id=>Math.abs(towns.get(id).x-origin.x)+Math.abs(towns.get(id).y-origin.y);
  const [destination]=walking.slots.place.filter(id=>id!==start.spatial.county.from&&towns.has(id)).sort((a,b)=>far(b)-far(a));
  assert.ok(destination,'县图上须有可走去的别的镇子');
  const leg=await rpc.call('act',{route:'menu',seat,body:{payload:'act',act:walking.act,targets:{place:destination},leg:1}});
  assert.equal(leg.result,'ok');
  const paused=await rpc.call('snapshot',show);
  assert.equal(paused.spatial.county.travel?.to,destination);
  assert.equal(paused.spatial.scene,null);
  assert.equal(paused.spatial.settlement,null);
  const onward=paused.menu.find(a=>a.op==='walk');
  assert.ok(onward.slots.place.includes(destination));

  const page=await browser.newPage({viewport:{width:1500,height:920}});page.setDefaultTimeout(12000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url='http://127.0.0.1:'+server.address().port;
  await page.goto(url+'/'+route.mount+'/');
  await page.waitForFunction(()=>document.body.dataset.state==='');
  const clicked=await page.evaluate(async({view,url,route,destination})=>{
    const base=location.href;
    const {desktop}=await import(new URL('desktop.mjs',base).href);
    const {loadLabels}=await import(new URL('labels.mjs',base).href);
    const layout=await (await fetch(new URL('layout.json',base))).json();
    const labels=await loadLabels({getJson:async path=>(await fetch(url+'/'+route.mount+'/'+path)).json()},layout.i18n);
    const root=document.createElement('div'),main=document.createElement('main');root.append(main);
    document.body.replaceChildren(root);
    const el=(tag,{cls}={cls:''})=>Object.assign(document.createElement(tag),{className:cls});
    const send=async body=>(await fetch(url+'/menu',{method:'POST',body:JSON.stringify(body)})).json();
    /** @type {any[]} */
    const calls=[];
    let reply;
    const stage=desktop({root,main,el,layout,viewport:window,notice:el('div'),show:()=>{},labels,
      amountNode:()=>el('span'),perform:async(action,params)=>{
        calls.push({act:action.act,...params});
        // 只放行第一段真实赶路，之后让续走循环停下。
        if(calls.length>1)return null;
        reply=await send({payload:'act',act:action.act,...params});
        const next=await send({payload:'ui',command:'view'});
        stage.update(next);return {view:next,reply};
      }});
    stage.update(view);
    const selector='.pins .pin.town[data-place="'+destination+'"]';
    for(const deadline=performance.now()+9000;!root.querySelector(selector)&&performance.now()<deadline;)await new Promise(r=>setTimeout(r,20));
    const pin=root.querySelector(selector);
    if(pin){
      /** @type {HTMLButtonElement} */ (pin).click();
      for(const deadline=performance.now()+9000;!reply&&performance.now()<deadline;)await new Promise(r=>setTimeout(r,20));
    }
    return {pin:Boolean(pin),calls,reply};
  },{view:paused,url,route,destination});
  assert.equal(clicked.pin,true,'在途县图须画出目的镇子的图钉');
  assert.ok(clicked.calls.length>=1,'点镇子必须发出赶路，不能静默返回');
  assert.equal(clicked.calls[0].act,onward.act);
  assert.deepEqual(clicked.calls[0].targets,{place:destination});
  assert.equal(clicked.reply.result,'ok');
  assert.ok(clicked.reply.advancedMinutes>0);
  const after=await rpc.call('snapshot',show);
  assert.equal(after.now.minute,paused.now.minute+clicked.reply.advancedMinutes);
  assert.ok(after.spatial.county.travel===null||after.spatial.county.travel.elapsed>paused.spatial.county.travel.elapsed);
  assert.deepEqual(errors,[]);
  t.diagnostic('029a：在途停下 scene=null、settlement=null 时，点县图目的镇子发出真实赶路并推进时间');
});
