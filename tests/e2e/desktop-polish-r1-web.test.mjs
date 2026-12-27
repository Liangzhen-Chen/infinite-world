import { desktopBounds, panel, inspectPanel } from '../../engine-rs/offline/point-click.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readFileSync,mkdirSync} from 'node:fs';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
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
const labels=read('world/i18n/labels.zh.json');

test('R1 真实词表与引擎不可达拒因，展开引导避开人物和地面，点人可交谈',async t=>{
  const pair=Object.keys(c.residents).map(id=>Object.keys(c.residents).filter(peer=>c.residents[id].place===c.residents[peer].place))
    .find(ids=>ids.length>=2);
  const [seat,peer]=pair;
  const root=testTempRoot('desktop-r1-');
  const rpc=connect(root);
  const {wire,maxBodyBytes,saveSlotCount,kernelConstants}=await rpc.call('createSession',{seats:[seat,peer]});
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
  const page=await browser.newPage({viewport:{width:1500,height:920}});page.setDefaultTimeout(12000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url='http://127.0.0.1:'+server.address().port;
  const initial=page.waitForResponse(r=>r.url()===url+'/menu'&&r.request().postDataJSON().payload==='ui');
  await page.goto(url+'/'+route.mount+'/');const view=await (await initial).json();
  await page.waitForFunction(()=>document.body.dataset.state==='');
  await desktopBounds(page);await panel(page,'pack');
  const guide=page.locator('.operation-guide');
  assert.match(await guide.innerText(),/点人物可交谈.*点摊主可交易.*县图去邻村/);
  const guideBox=await guide.boundingBox(),bag=await page.locator('.rail').boundingBox();
  assert.ok(guideBox.x>=bag.x&&guideBox.x+guideBox.width<=bag.x+bag.width);
  assert.ok(guideBox.y>=bag.y&&guideBox.y+guideBox.height<=bag.y+bag.height);
  await page.keyboard.press('Escape');await desktopBounds(page);
  assert.equal(await guide.isVisible(),false);
  const unobstructed=await page.locator('.pins .pin').evaluateAll(pins=>pins.map(pin=>{
    const r=pin.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    const hit=document.elementFromPoint(x,y);return !hit||!hit.closest('.operation-guide');
  }));
  assert.ok(unobstructed.length>0);assert.ok(unobstructed.every(Boolean));
  mkdirSync(new URL('engine-rs/target/street-play/',repo),{recursive:true});
  await page.screenshot({path:fileURLToPath(new URL('engine-rs/target/street-play/015-r1-guide.png',repo)),fullPage:true});
  const pin=page.locator('.pin.resident,.pin.seller').first();
  assert.ok(await pin.count());
  const person=await pin.getAttribute('data-place');
  const sent=[];
  page.on('request',r=>{if(r.url()===url+'/menu'&&r.postDataJSON().payload==='act')sent.push(r.postDataJSON());});
  await pin.click();
  await page.locator('.dialogue').waitFor({state:'visible'});
  assert.match(await page.locator('.dialogue').innerText(),new RegExp(labels[person].label));

  assert.deepEqual(sent,[]);
  const stationary=await rpc.call('snapshot',{route:'menu',seat,body:{payload:'ui',command:'view'}});
  assert.equal(stationary.stateSeq,view.stateSeq);
  assert.deepEqual(stationary.spatial.scene.pos,view.spatial.scene.pos);
  assert.deepEqual(stationary.offers,view.offers);
  // 独立桌面部件仍发送真实 HTTP 请求，不替换引擎回执；仅将目的格设到县域外。
  const hints=await page.evaluate(async({view,url,route})=>{
    const base=location.href;
    const {desktop}=await import(new URL('desktop.mjs',base).href);
    const {loadLabels}=await import(new URL('labels.mjs',base).href);
    const layout=await (await fetch(new URL('layout.json',base))).json();
    const labels=await loadLabels({getJson:async path=>(await fetch(url+'/'+route.mount+'/'+path)).json()},layout.i18n);
    const root=document.createElement('div'),main=document.createElement('main');root.append(main);
    document.body.replaceChildren(root);
    const el=(tag,{cls}={cls:''})=>Object.assign(document.createElement(tag),{className:cls});
    const send=async body=>(await fetch(url+'/menu',{method:'POST',body:JSON.stringify(body)})).json();
    let response;
    const stage=desktop({root,main,el,layout,viewport:window,notice:el('div'),show:()=>{},labels,
      amountNode:()=>el('span'),perform:async action=>{
        response=await send({payload:'act',act:action.act,cell:{x:Number.MAX_SAFE_INTEGER,y:Number.MAX_SAFE_INTEGER}});
        const next=await send({payload:'ui',command:'view'});
        stage.update(next);return {view:next,reply:response};
      }});
    stage.update(view);
    document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',bubbles:true}));
    document.body.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW',bubbles:true}));
    const deadline=performance.now()+9000;
    const expected=labels.labelOf('atlas_unreachable').text;
    while(root.querySelector('.hint').textContent!==expected&&performance.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
    const line=root.querySelector('.hint');
    return {text:line.textContent,visible:line.getBoundingClientRect().height>0,response};
  },{view,url,route});
  assert.equal(hints.response.result,'rejected');assert.equal(hints.response.code,'E-ACT-PRECONDITION');
  assert.equal(hints.response.facts?.reason,undefined);
  assert.equal(hints.text,labels.atlas_unreachable.label);
  assert.ok(hints.visible);
  const current=await rpc.call('snapshot',{route:'menu',seat,body:{payload:'ui',command:'view'}});
  const walking=current.menu.find(a=>a.op==='walk');
  const origin=current.spatial.scene.pos;
  const destinations=walking.slots.place.filter(id=>id!==current.here.place&&c.places[id].anchor)
    .sort((a,b)=>{
      const distance=id=>Math.abs(c.places[id].anchor.x-origin.x)+Math.abs(c.places[id].anchor.y-origin.y);
      return distance(b)-distance(a);
    });
  assert.ok(destinations.length);
  const journey=await rpc.call('act',{route:'menu',seat,body:{payload:'act',act:walking.act,targets:{place:destinations[0]},leg:1}});
  assert.equal(journey.result,'ok');
  const underway=await rpc.call('snapshot',{route:'menu',seat,body:{payload:'ui',command:'view'}});
  assert.ok(underway.spatial.county.travel);
  const refusal=underway.unavailable.find(r=>r.code==='E-ACT-BUSY');
  assert.equal(refusal.facts.busySubject,seat);assert.equal(refusal.facts.busyActivity,'walking');
  assert.equal(refusal.facts.busyCanStop,true);
  await page.goto(url+'/'+route.mount+'/');
  await page.waitForFunction(()=>document.body.dataset.state==='');
  await inspectPanel(page,'unavailable');
  assert.match(await page.locator('#uitok_blk_unavailable').innerText(),/正在赶路.*预计.*结束.*赶路栏停下/s);
  const save=await rpc.call('act',{route:'menu',seat,body:{payload:'act',save:'save',saveSlot:1}});
  assert.equal(save.result,'ok');
  const load=await rpc.call('act',{route:'menu',seat,body:{payload:'act',save:'load',saveSlot:1}});
  assert.equal(load.result,'ok');
  const restored=await rpc.call('snapshot',{route:'menu',seat,body:{payload:'ui',command:'view'}});
  assert.deepEqual(restored.unavailable,underway.unavailable);
  await page.screenshot({path:fileURLToPath(new URL('engine-rs/target/street-play/015-r1-busy.png',repo)),fullPage:true});
  const onward=restored.menu.find(a=>a.op==='walk');
  const stop=await rpc.call('act',{route:'menu',seat,body:{payload:'act',act:onward.act,targets:{place:destinations[0]},stop:true}});
  assert.equal(stop.result,'ok');assert.equal(stop.advancedMinutes,0);
  assert.deepEqual(errors,[]);
  t.diagnostic('R1：真实 engine E-ACT-PRECONDITION → atlas_unreachable；引导避让与点人已核；本人忙碌 DOM、真实中止及存读一致；截图 street-play/015-r1-guide.png 与 015-r1-busy.png');
});
