// 同一 Rust 世界，宿主按路径分配席位。所有动作均通过真实表单提交。
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { join } from 'node:path';
import { express } from '../support/express.mjs';
import { installByteConstants } from '../../tools/host/transport/bytes.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { connect, initRust } from '../../engine-rs/bridge.mjs';
import { unpack } from '../../engine-rs/offline/save.mjs';
import { mountClient } from '../../tools/host/transport/client-route.mjs';
import { createRouterCaps, routes } from '../../tools/host/transport/router.mjs';

const repo=new URL('../../',import.meta.url);
const read=path=>JSON.parse(readFileSync(new URL(path,repo),'utf8'));
const {county:c,opening:[opening]}=read('engine-rs/target/day0/state.json');
const route=read('world/display/client-route.json'),layout=read('client/layout.json');
const labels=read('world/i18n/labels.zh.json');
const save=layout.blocks.find(b=>b.kind==='save');
const raw=/[a-z]+_[a-z0-9_]+|E-[A-Z]|undefined|null|NaN/i;
const ok=r=>assert.equal(r.result,'ok',JSON.stringify({code:r.code,facts:r.facts}));

async function launch(t){
  const root=testTempRoot('chronicle-');
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(async()=>{await browser.close();removeTempRoot(root);});
  return {root,browser};
}

async function player(browser,url){
  const page=await browser.newPage({viewport:{width:1500,height:920}});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const response=kind=>page.waitForResponse(r=>r.url()===url+'/menu'&&r.request().postDataJSON().payload===kind).then(r=>r.json());
  let v;
  const redraw=async click=>{
    [v]=await Promise.all([response('ui'),click()]);
    ok(v);
    await page.waitForFunction(()=>document.body.dataset.state==='');
    assert.deepEqual(errors,[]);
    if(v.self){
      assert.equal(v.memory.observerId,v.self.subject);
      assert.equal(new Set(v.memory.records.map(r=>r.id)).size,v.memory.records.length);
      for(const r of v.memory.records){
        assert.equal(r.at.day,Math.floor(r.at.minute/c.day));
        assert.equal(r.at.minuteOfDay,r.at.minute%c.day);
      }
    }
  };
  const reload=()=>redraw(()=>page.goto(url+'/'+route.mount+'/'));
  await reload();
  const row=op=>{
    const a=v.menu.find(a=>a.op===op||a.direction===op);
    assert.ok(a,JSON.stringify([op,v.here,v.unavailable]));
    return a;
  };
  const click=async button=>{
    const [r]=await Promise.all([response('act'),redraw(()=>button.click())]);
    ok(r);
    return r;
  };
  const act=async(op,slots={},numbers={})=>{
    const a=op==='create'?opening:row(op);
    const card=page.locator('form[data-action="'+(a.actionId??a.act)+'"]');
    for(const [key,value] of Object.entries(slots)){
      const index=typeof value==='string'?a.slots[key].indexOf(value):value;
      assert.ok(index>=0,JSON.stringify({op,key,value}));
      await card.locator('select[data-code="'+key+'"]').selectOption(String(index));
    }
    for(const [key,n] of Object.entries(numbers))await card.locator('input[data-code="'+key+'"]').fill(String(n));
    return click(card.locator('button[type="submit"]'));
  };
  const slot=op=>click(page.locator('button[data-code="'+save.buttons[op]+'"]'));
  const book=async()=>{
    await page.locator('[data-module="memory"]').click();
    const box=page.locator('.notebook');
    const sections=box.locator('.pages section');
    assert.equal(await sections.count(),4,await box.innerText());
    const result=[];
    for(let i=0;i<4;i++){
      await box.locator('.bookmarks button').nth(i).click();
      assert.equal(await sections.filter({visible:true}).count(),1);
      const text=await sections.nth(i).innerText();
      assert.doesNotMatch(text,raw);
      result.push(text);
      if(!i){
        const picker=box.locator('select');
        for(const key of ['work','sights','trade','all'])await picker.selectOption(key);
        assert.equal(await sections.first().innerText(),text);
      }
    }
    await box.locator('.close').click();
    return result;
  };
  return {get v(){return v;},act,row,slot,book,reload,page};
}

test('在集市亲见的报价、双方约定、外村隔离和逐条读档',async t=>{
  const {browser,root}=await launch(t);
  const coin=c.inventory.find(l=>c.items[l.resource]?.medium&&l.spendable&&Number(l.qty)>=2).resource;
  const funded=Object.keys(c.residents).filter(id=>c.inventory.some(l=>l.owner===id&&l.resource===coin&&l.spendable&&Number(l.qty)>=2));
  const family=funded.map(id=>funded.filter(peer=>c.residents[id].place===c.residents[peer].place&&
    c.residents[id].body.household.some(h=>c.residents[peer].body.household.includes(h)))).find(group=>group.length>=2);
  const [worker,maker]=family;
  const town=c.places[c.residents[worker].place].town;
  const market=Object.keys(c.places).find(k=>c.places[k].town===town&&c.places[k].landmark&&layout.atlas.markets.includes(c.places[k].facility));
  assert.ok(market);
  const remote=funded.find(id=>c.places[c.residents[id].place].town!==town);
  assert.ok(remote);
  const seats=[worker,maker,remote];
  const rpc=connect(root);
  const {wire,maxBodyBytes,saveSlotCount,kernelConstants}=await rpc.call('createSession',{seats});
  installByteConstants(kernelConstants);
  const app=express();
  const controls=new Map(seats.map(seat=>[seat,seat]));
  for(const path of seats){
    const router=express.Router();
    router.use((req,res,next)=>{res.set('Save-Slot-Count',String(saveSlotCount));next();});
    const {requestCap,replyCap}=createRouterCaps(router);
    requestCap.on(routes.menu,async(raw,reply)=>{
      /** @type {{payload:string}} */
      const body=requestCap.narrow(wire,'wire-up-menu-v1',raw);
      const seat=controls.get(path);
      replyCap.postReply(reply,await rpc.call(body.payload==='ui'?'snapshot':'act',{route:'menu',seat,body}));
    },()=>({wire,maxBodyBytes}));
    mountClient(router,route,path=>{try{return readFileSync(new URL(path,repo));}catch{return null;}});
    app.use('/'+path,router);
  }
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();rpc.close();});
  const base='http://127.0.0.1:'+server.address().port+'/';
  const a=await player(browser,base+worker);
  const pick=a.row('pick');
  const i=pick.slots.goods.findIndex((r,i)=>c.items[r].trade&&!c.items[r].medium&&Number(pick.notes.goods[i].qty)>=2&&!Object.keys(c.items[r].fits).length);
  assert.ok(i>=0);
  const food=pick.slots.goods[i];
  await a.act('pick',{goods:i},{qty:2});
  await a.act('walk',{place:market});
  const b=await player(browser,base+maker);
  await b.act('walk',{place:market});
  await a.reload();
  await a.act('offer.post',{goods:food,want:coin},{qty:1,wantQty:1,minutes:30});
  await b.reload();
  await b.page.locator('.inspect').click();
  const quote=b.v.offers.find(o=>!o.mine&&o.give.resource===food&&o.want.resource===coin);
  assert.equal(quote.place,market);
  const price=b.v.memory.records.find(r=>r.kind==='price'&&r.place===market&&r.item===food&&r.currency===coin);
  assert.equal(price.source,'firsthand');
  assert.equal(price.amount,quote.want.qty);
  assert.equal(price.quantity,quote.give.qty);
  assert.equal(price.at.minute,b.v.now.minute);
  assert.ok(b.v.memory.records.some(r=>r.kind==='encounter'&&r.person===worker&&r.place===market));
  const outsider=await player(browser,base+remote);
  assert.ok(!outsider.v.memory.records.some(r=>r.place===market||r.person===worker||r.person===maker));
  assert.ok(!a.v.memory.records.some(r=>r.person===remote));
  await a.act('offer.cancel',{offer:quote.id});
  await a.act('offer.post',{goods:food,want:coin},{qty:1,wantQty:2,minutes:30});
  await b.reload();
  const revised=b.v.memory.records.filter(r=>r.kind==='price'&&r.merchant===worker&&r.place===market&&r.item===food&&r.currency===coin&&!r.bid);
  assert.equal(revised.length,1);
  assert.equal(revised[0].amount,'2');
  assert.notEqual(revised[0].id,price.id);
  const replacement=a.v.offers.find(o=>o.mine&&o.give.resource===food&&o.want.resource===coin);
  assert.notEqual(replacement.id,quote.id);
  await a.act('offer.cancel',{offer:replacement.id});
  await b.reload();
  assert.deepEqual(b.v.memory.records.find(r=>r.id===revised[0].id),revised[0]);
  const posted=await b.act('obligation.post',{goods:coin,want:food},{qty:2,reward:1,minutes:30,duration:60});
  await a.reload();
  const key=posted.facts.id;
  const terms=p=>p.v.memory.records.filter(r=>r.agreement?.id===key);
  assert.equal(terms(a).length,0);
  await a.act('obligation.accept',{id:key});
  await b.reload();
  assert.equal(terms(b).length,1);
  assert.equal(terms(b)[0].agreement.counterparty,worker);
  assert.equal(terms(b)[0].agreement.expiresIn,60);
  await b.act('time',{},{minutes:1});
  assert.equal(terms(b)[0].agreement.expiresIn,59);
  const records=b.v.memory;
  const pages=await b.book();
  assert.match(pages[0],/发起/);
  assert.match(pages[0],/第\d+天 · \d\d:\d\d[^\n]*等了1分钟/);
  assert.match(pages[0],/接下了/);
  assert.match(pages[1],/接下了/);
  assert.equal(records.records.find(r=>r.person===worker).interaction.type,'acceptAgreement');
  assert.ok(pages[1].includes(labels[worker].label));
  assert.match(pages[2],/第\d+天 · \d\d:\d\d在.+亲眼见到/);
  assert.ok(pages[2].includes(labels[food].label));
  assert.match(pages[3],/59分钟/);
  t.diagnostic('四栏 DOM '+JSON.stringify(pages.map(text=>text.slice(0,230))));
  await b.slot('save');
  const bytes=async()=>Buffer.from((await rpc.call('act',{route:'save_export',body:{slot:0}})).bytes,'base64');
  const packed=await bytes();
  await a.reload();
  await a.act('obligation.fulfill',{id:key,goods:food});
  assert.equal(terms(a)[0].agreement.status,'fulfilled');
  await b.reload();
  assert.equal(terms(b)[0].agreement.status,'fulfilled');
  const delivered=await b.book();
  assert.match(delivered[0],/照约交付了/);
  assert.match(delivered[1],/照约交付了/);
  t.diagnostic('发约人交割 DOM '+delivered[0].slice(0,135));
  await b.slot('load');
  assert.deepEqual(b.v.memory,records);
  assert.deepEqual(await b.book(),pages);
  await b.slot('save');
  assert.deepEqual(await bytes(),packed);
  await a.reload();
  assert.equal(terms(a)[0].agreement.status,'active');
  await outsider.reload();
  assert.equal(terms(outsider).length,0);
  // 由宿主改派同一页，浏览器不开新标签、不重载脚本。
  controls.set(maker,remote);
  await b.slot('load');
  assert.equal(b.v.self.subject,remote);
  assert.deepEqual(b.v.memory,outsider.v.memory);
  assert.deepEqual(await b.book(),await outsider.book());
  assert.equal(await b.page.locator('#'+layout.blocks.find(x=>x.kind==='log').block+' li').count(),0);
  controls.set(maker,maker);
  await b.slot('load');
  assert.deepEqual(await b.book(),pages);
  t.diagnostic('存读逐条一致 '+records.records.length+' '+unpack(packed).manifest.saveDigest);

  // 正常往返完成后，仅破坏浏览器本次收到的一行，下一次从同一服务器重读。
  const damaged=records.records.find(r=>r.event?.type==='arrive');
  assert.ok(damaged);
  const warning=b.page.waitForEvent('console',m=>m.type()==='warning'&&m.text().startsWith('memory'));
  await b.page.route('**/menu',async route=>{
    const response=await route.fetch();
    const json=await response.json();
    json.memory.records.find(r=>r.id===damaged.id).at.day=-1;
    await route.fulfill({response,json});
  },{times:1});
  await b.page.reload();
  await b.page.locator('.entries').getByText(/有些记录没能读出来/).waitFor({state:'attached'});
  const diagnostic=await (await warning).args()[1].evaluate(({field,id})=>({field,id}));
  assert.deepEqual(diagnostic,{field:'at.day',id:damaged.id});
  const partial=await b.book();
  assert.match(partial[0],/等了1分钟/);
  assert.notEqual(partial[0],pages[0]);
  assert.deepEqual(partial.slice(1),pages.slice(1));
  t.diagnostic('坏行 DOM '+JSON.stringify(diagnostic)+' '+(await b.page.locator('.entries').textContent()).slice(0,130));
  await b.reload();
  assert.deepEqual(await b.book(),pages);
});

// 在真实来历中找能把家中原粮加工成食材，再加水和燃料烹制的组合。
function kitchen(){
  const slots=opening.slots;
  for(const town of slots.place){
    const home=c.homes[town][0];
    if(!home)continue;
    const near=Object.keys(c.places).filter(k=>c.places[k].town===town&&c.places[k].landmark&&c.places[k].anchor);
    const well=near.find(k=>c.sources[k]?.some(x=>x.vessel&&Number(x.qty)>0));
    if(!well)continue;
    const water=c.sources[well].find(x=>x.vessel);
    for(const species of slots.species)for(const origin of slots.origin){
      const lots=c.templates[species][origin].lots;
      const vessel=lots.find(l=>!l.place&&Number(c.items[l.resource]?.fits[water.product])>0)?.resource;
      if(!vessel)continue;
      for(const [first,r] of Object.entries(/** @type {Record<string,any>} */(c.recipes))){
        const ingredients=r.inputs.map(g=>g[0]).filter(i=>i.consumed);
        if(!ingredients.length||!r.outputs.length)continue;
        const materials=ingredients.map(i=>({item:lots.find(l=>l.place&&l.spendable&&i.items.includes(c.items[l.resource]?.item)&&Number(l.qty)>=i.qty)?.resource,n:i.qty}));
        if(materials.some(m=>!m.item))continue;
        const raw=r.outputs[0].resource;
        const eat=(rule,key)=>rule.inputs.flat().find(i=>i.consumed&&i.items.includes(c.items[key].item));
        for(const second of Object.keys(c.recipes)){
          const cook=c.recipes[second];
          if(!eat(cook,water.product)||!eat(cook,raw))continue;
          const fuel=Object.keys(c.usage.home.fuels).find(k=>eat(cook,k));
          if(!fuel)continue;
          const need=eat(cook,fuel).qty;
          const station=near.find(k=>[r,cook].every(recipe=>recipe.inputs.every(g=>g.some(i=>i.consumed||i.items.some(it=>c.places[k].tools.includes(it))))));
          const wood=near.find(k=>c.sources[k]?.some(x=>x.product===fuel&&Number(x.qty)>=need));
          if(station&&wood)return {town,home,species,origin,station,first,second,materials,well,water,vessel,raw,wood,fuel,need};
        }
      }
    }
  }
}

test('从存粮加工、取水、采柴到开火，回退只读已核验的存档时间',async t=>{
  const {browser,root}=await launch(t);
  const app=express(),router=express.Router();
  const host=await initRust(router,root,route);
  app.use((req,res,next)=>{res.set('Save-Slot-Count',String(host.saveSlotCount));next();});
  app.use(router);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();host.close();});
  const p=await player(browser,'http://127.0.0.1:'+server.address().port);
  const plan=kitchen();
  assert.ok(plan);
  const {town,home,species,origin,station,first,second,materials,well,water,vessel,raw:ingredient,wood,fuel,need}=plan;
  const walk=place=>p.act('walk',{place});
  const move=(dir,goods,qty)=>p.act(dir,{goods},{qty});
  const amount=resource=>p.v.self.carried.filter(l=>l.resource===resource).reduce((s,l)=>s+Number(l.balance),0);
  const take=async(place,src,count)=>{
    const a=p.row('take');
    const stock=a.slots.stock.indexOf(src.stock);
    const method=a.cascade.method.allow[stock][0];
    const minutes=count?Math.ceil(count*c.items[src.product].mass/c.parameters.methods[a.slots.method[method]].rate):a.suggest.minutes.values[stock][method];
    const r=await p.act('take',{point:place,stock,method},{minutes});
    assert.ok(r.facts.qty>0);
    assert.ok(p.v.memory.records.some(f=>f.event?.type==='gather'&&f.event.item===src.product&&f.at.minute===p.v.now.minute&&Number(f.event.itemQuantity.qty)===r.facts.qty));
  };
  await p.act('create',{place:town,lodge:home,species,origin});
  for(const {item,n} of materials)await move('pick',item,n);
  await walk(station);
  await p.act('craft',{recipe:first},{batches:1});
  const floor=p.v.scene.goods.find(l=>l.mine&&l.resource===ingredient);
  if(floor)await move('pick',ingredient,floor.qty);
  await walk(well);
  await take(well,water,null);
  await move('put',vessel,1);
  await move('pick',vessel,1);
  const ingest=p.row('ingest');
  const goods=ingest.slots.goods.indexOf(water.product);
  await p.act('ingest',{goods},{qty:ingest.suggest.qty.values[goods][0]??ingest.numbers.qty.min});
  await walk(station);
  if(amount(ingredient))await move('put',ingredient,amount(ingredient));
  await move('put',vessel,1);
  await walk(wood);
  await take(wood,c.sources[wood].find(x=>x.product===fuel),need);
  await walk(station);
  const before=amount(fuel);
  await p.act('craft',{recipe:second},{batches:1});
  assert.equal(amount(fuel),before-need);
  const fires=p.v.memory.records.filter(f=>f.event?.type==='notice_firing'&&f.event.item===fuel);
  assert.equal(fires.reduce((s,r)=>s+Number(r.event.itemQuantity.qty),0),need);
  assert.ok(fires.every(f=>f.source==='self'&&f.event.location===station));
  const dom=await p.book();
  assert.match(dom[0],/烧掉了/);
  assert.match(dom[0],/采到了/);
  assert.doesNotMatch(dom[0],/单位不详|单位没有记下/);
  assert.match(dom[0],/毫升|升/);
  const rows=p.v.memory;
  const saved=await p.slot('save');
  await p.act('time',{},{minutes:1});
  const latest=await p.slot('save');
  writeFileSync(join(root,'county','slot-0','manifest.json'),'partial');
  const back=await p.slot('load');
  assert.equal(back.save.rollbackMinutes,latest.save.clockMinute-saved.save.clockMinute);
  assert.equal(back.save.clockMinute,saved.save.clockMinute);
  const message=await p.page.locator('.feedback strong').innerText();
  assert.match(message,/第\d+天 · \d\d:\d\d.*早了1分钟/);
  assert.deepEqual(p.v.memory,rows);
  assert.deepEqual(await p.book(),dom);
  t.diagnostic('做饭 DOM '+dom[0].slice(0,350)+' 回档 '+message);
});
