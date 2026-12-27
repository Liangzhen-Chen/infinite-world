import { desktopBounds, panel } from '../../engine-rs/offline/point-click.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';
import { express } from '../support/express.mjs';
import { installByteConstants } from '../../tools/host/transport/bytes.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { connect } from '../../engine-rs/bridge.mjs';
import { mountClient } from '../../tools/host/transport/client-route.mjs';
import { createRouterCaps, routes } from '../../tools/host/transport/router.mjs';

const repo = new URL('../../',import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path,repo),'utf8'));
const {county:c} = read('engine-rs/target/day0/state.json');
const route = read('world/display/client-route.json');
const layout = read('client/layout.json');

test('真实桌面可收起引导、调宽行囊和从记事本定位人物地点与约定',async t => {
  const coin = c.inventory.find(l=>c.items[l.resource]?.medium&&l.spendable&&Number(l.qty)>=2).resource;
  const funded = Object.keys(c.residents).filter(id=>c.inventory.some(l=>l.owner===id&&l.resource===coin&&l.spendable&&Number(l.qty)>=2));
  const pair = funded.map(id=>funded.filter(peer=>c.residents[id].place===c.residents[peer].place&&
    c.residents[id].body.household.some(h=>c.residents[peer].body.household.includes(h)))).find(group=>group.length>=2);
  const [worker,maker] = pair;
  const home = c.residents[worker].place;
  const remote = funded.find(id=>c.places[c.residents[id].place].town!==c.places[home].town);
  const seats = [worker,maker,remote];
  const root = testTempRoot('desktop-polish-');
  const rpc = connect(root);
  const {wire,maxBodyBytes,saveSlotCount,kernelConstants} = await rpc.call('createSession',{seats});
  installByteConstants(kernelConstants);
  const app = express();
  for (const seat of seats) {
    const router = express.Router();
    router.use((req,res,next)=>{res.set('Save-Slot-Count',String(saveSlotCount));next();});
    const {requestCap,replyCap} = createRouterCaps(router);
    requestCap.on(routes.menu,async(raw,reply)=>{
      /** @type {{payload:string}} */
      const body = requestCap.narrow(wire,'wire-up-menu-v1',raw);
      replyCap.postReply(reply,await rpc.call(body.payload==='ui'?'snapshot':'act',{route:'menu',seat,body}));
    },()=>({wire,maxBodyBytes}));
    mountClient(router,route,path=>{try{return readFileSync(new URL(path,repo));}catch{return null;}});
    app.use('/'+seat,router);
  }
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const browser = await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(async()=>{await browser.close();server.closeAllConnections();server.close();rpc.close();removeTempRoot(root);});
  const page = await browser.newPage({viewport:{width:1500,height:920}});
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  const url = 'http://127.0.0.1:'+server.address().port+'/'+worker;
  let view;
  const reload = async()=>{
    const response = page.waitForResponse(r=>r.url()===url+'/menu'&&r.request().postDataJSON().payload==='ui');
    await page.goto(url+'/'+route.mount+'/');view = await (await response).json();
    await page.waitForFunction(()=>document.body.dataset.state==='');
    assert.equal(view.result,'ok');
  };
  const direct = async(seat,op,targets={},numbers={})=>{
    const v = await rpc.call('snapshot',{route:'menu',seat,body:{payload:'ui',command:'view'}});
    const a = v.menu.find(a=>a.op===op);
    assert.ok(a,op);
    const r = await rpc.call('act',{route:'menu',seat,body:{payload:'act',act:a.act,targets,numbers}});
    assert.equal(r.result,'ok',JSON.stringify(r));return r;
  };
  await reload();
  await desktopBounds(page);await panel(page,'pack');
  const guide = page.locator('.operation-guide');
  assert.match(await guide.innerText(),/按住 WASD.*点击街景地面.*拖动行囊左侧/);
  await guide.getByRole('button',{name:'收起提示'}).click();
  assert.equal(await guide.locator('.guide-body').isVisible(),false);
  await reload();await desktopBounds(page);await panel(page,'pack');
  assert.equal(await guide.locator('.guide-body').isVisible(),false);
  await guide.getByRole('button',{name:'操作提示'}).click();
  assert.equal(await guide.locator('.guide-body').isVisible(),true);
  await guide.getByRole('button',{name:'收起提示'}).click();
  const rail = page.locator('.rail'), grip = page.getByRole('separator');
  const before = (await rail.boundingBox()).width;
  const bounds = await grip.boundingBox();
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+50);await page.mouse.down();
  await page.mouse.move(bounds.x-100,bounds.y+50);await page.mouse.up();
  const wider = (await rail.boundingBox()).width;
  assert.ok(wider>before+75);
  await grip.focus();await page.keyboard.press('ArrowLeft');
  assert.ok((await rail.boundingBox()).width>wider);

  const open = async(tab)=>{
    await page.locator('[data-module="memory"]').click();
    await page.locator('.bookmarks button').nth(tab).click();
    return page.locator('.pages section').nth(tab);
  };
  const people = await open(1);
  const makerName = read('world/i18n/labels.zh.json')[maker].label;
  const person = people.locator('li').filter({hasText:makerName});
  assert.equal(await person.getByText('此刻就在同处',{exact:false}).count(),1);
  await person.getByRole('button',{name:'在街景中查看此人'}).click();
  assert.equal(await page.locator('.notebook').isVisible(),false);
  assert.equal(await page.locator('.dialogue h2').first().textContent(),makerName);
  const places = await open(2);
  await places.getByRole('button',{name:'查看当前地点'}).first().click();
  assert.equal(await page.locator('.dialogue').isVisible(),true);

  const food = view.menu.find(a=>a.direction==='pick').slots.goods.find(r=>c.items[r].trade&&!c.items[r].medium);
  assert.ok(food);
  const r = await direct(maker,'obligation.post',{want:food},{qty:2,reward:1,minutes:30,duration:30});
  await direct(worker,'obligation.accept',{id:r.facts.id});
  await reload();
  const agreements = await open(3);
  assert.match(await agreements.innerText(),/最先到期/);
  const focus = agreements.getByRole('button',{name:'查看这项约定的操作'});
  await focus.first().click();
  assert.equal(await page.locator('.notebook').isVisible(),false);
  assert.equal(await page.locator('#uitok_blk_unavailable').isVisible(),true);
  const outsider = await browser.newPage();
  await outsider.goto('http://127.0.0.1:'+server.address().port+'/'+remote+'/'+route.mount+'/');
  await outsider.locator('[data-module="memory"]').click();
  await outsider.locator('.bookmarks button').nth(1).click();
  assert.equal(await outsider.locator('.pages section').nth(1).locator('.memory-focus').count(),0);
  assert.doesNotMatch(await outsider.locator('.pages').innerText(),new RegExp(makerName));
  assert.deepEqual(errors,[]);
  t.diagnostic('DOM：同处人物 '+makerName+'；当前地点 '+home+'；约定 '+r.facts.id+'；行囊 '+before+'→'+wider+'；异村无定位入口');
});
