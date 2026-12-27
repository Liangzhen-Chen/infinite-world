import {prepare,choose,inspectPanel,receiptHistory} from './point-click.mjs';
// 用开局真实同户席位操作默认宿主，验证背包入口会回填物品并保留可选接收方。
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const read=file=>JSON.parse(readFileSync(file,'utf8'));
const {seller,house,outsider,resource,home}=read('target/order.json');
const {county:c}=read('target/day0/state.json');
const labels=read('../world/i18n/labels.zh.json');
const env={...process.env,PORT:'0',IF_RESIDENT:seller,IF_SAVE_ROOT:mkdtempSync(join(tmpdir(),'county-share-'))};
const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
const host=spawn(process.execPath,['../tools/host/serve.mjs'],{env,stdio:['ignore','pipe','inherit']});
try{
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('宿主未就绪');})]);
  const {ready}=JSON.parse(line.toString());
  const page=await browser.newPage({viewport:{width:1500,height:920}});
  page.setDefaultTimeout(10000);
  const response=payload=>page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().payload===payload);
  const [first]=await Promise.all([response('ui'),page.goto(ready)]);
  let v=await first.json();
  assert.equal(v.self.subject,seller);
  const card=a=>page.locator('form[data-action="'+a.actionId+'"]');
  const submit=async a=>{
    const f=card(a);
    await f.locator('input[data-code="qty"]').fill('1');
    const [reply,view]=await Promise.all([response('act'),response('ui'),f.locator('button[type=submit]').click()]);
    const r=await reply.json();
    assert.equal(r.result,'ok',JSON.stringify(r));
    v=await view.json();
    return reply.request().postDataJSON();
  };
  const carried=()=>v.self.carried.filter(x=>x.resource===resource).reduce((sum,x)=>sum+Number(x.balance),0);
  const initial=carried();
  const {pos}=c.residents[seller];
  const side=c.parameters.region/c.parameters.metre;
  const tile=c.terrain.find(t=>t.w===pos.w&&t.x<=pos.x&&pos.x<t.x+side&&t.y<=pos.y&&pos.y<t.y+side);
  const expected={cellClass:tile.class,elevationM:tile.z};
  await inspectPanel(page,'now');
  assert.equal(v.now.calendar,null);
  assert.equal(v.now.dayPart,null);
  assert.ok(v.now.gaps.includes('calendar_from'));
  for(const path of ['calendar.id','dayPart']){
    assert.equal(await page.locator('dd[data-path="now.'+path+'"]').count(),0);
  }
  const gaps=await page.locator('dd[data-path="now.gaps"]').textContent();
  assert.ok(gaps.includes(labels.calendar_from.label)&&!gaps.includes('calendar_from'));
  for(const path of ['cellClass','elevationM']){
    assert.equal(v.now[path],expected[path]);
    const value=path.split('.').reduce((row,key)=>row[key],v.now);
    assert.ok(value!==null&&value!==undefined,path);
    const field=page.locator('dd[data-path="now.'+path+'"]');
    if(typeof value==='string')assert.equal(await field.locator('[data-code]').getAttribute('data-code'),value);
    else assert.equal(await field.locator('[data-value]').getAttribute('data-value'),String(value),path);
  }
  const pick=v.menu.find(a=>a.direction==='pick');
  const catalog=c.inventory.filter(l=>l.owner===house&&l.place===home&&l.spendable)
    .sort((a,b)=>[a.purpose,a.resource,a.key].join('/')<[b.purpose,b.resource,b.key].join('/')?-1:1)
    .map(l=>[l.resource,c.usage.aged[l.instance]?c.usage.aged[l.instance][0]/c.scale:null]);
  assert.deepEqual(pick.slots.goods.map((name,i)=>[name,pick.notes.goods[i].durability]),catalog);
  console.log('CATALOG-DURABILITY',seller,catalog);
  const pieces=pick.slots.goods.map((name,i)=>({name,i,wear:pick.notes.goods[i].durability}))
    .filter(p=>typeof p.wear==='number'&&pick.slots.goods.some((name,i)=>name===p.name&&pick.notes.goods[i].durability!==p.wear));
  assert.ok(pieces.length>=2);
  const verify=receiptHistory(page,page.locator('.messages-list li'));
  for(const {i,wear} of pieces){
    await prepare(page,pick,{goods:i});
    const text=await card(pick).locator('select[data-code="goods"] option[value="'+i+'"]').textContent();
    assert.ok(text.endsWith(Math.round(wear*100)+'%'),text);
    const title=card(pick).locator('h3:visible');
    assert.ok((await title.innerText()).includes(text));
    const tooMany=Number(pick.notes.goods[i].qty)+1;
    assert.ok(tooMany<=pick.numbers.qty.max);
    await card(pick).locator('input[data-code="qty"]').fill(String(tooMany));
    const [reply,updated]=await Promise.all([response('act'),response('ui'),card(pick).locator('button[type=submit]').click()]);
    const refused=await reply.json();
    assert.equal(refused.result,'rejected');
    const next=await updated.json();
    assert.ok(next.stateSeq>v.stateSeq);
    assert.deepEqual(next.self.carried,v.self.carried);
    assert.deepEqual(next.scene.goods,v.scene.goods);
    assert.equal(reply.request().postDataJSON().slots.goods,i);
    assert.ok((await card(pick).locator('.refusal:visible').innerText()).trim());
    assert.ok((await title.innerText()).includes(text));
    assert.equal(await card(pick).locator('input[data-code="qty"]').inputValue(),String(tooMany));
    await verify(pick.act,refused);
    v=next;
  }
  console.log('WEB-READINGS',v.now.calendar,v.now.dayPart,v.now.cellClass,v.now.elevationM,pieces);
  await prepare(page,pick,{goods:resource});
  await submit(pick);
  assert.equal(carried(),initial+1);
  const put=v.menu.find(a=>a.direction==='put');
  await prepare(page,put,{goods:resource});
  const form=card(put);
  assert.equal(put.slots.goods[Number(await form.locator('select[data-code="goods"]').inputValue())],resource);
  const to=form.locator('select[data-code="to"]');
  assert.equal(put.slots.to[Number(await to.inputValue())],seller);
  assert.ok(put.slots.to.includes(house)&&!put.slots.to.includes(outsider));
  await choose(page,form,'to',put.slots.to.indexOf(house));
  assert.ok((await form.locator('[data-pick="to"]:visible').innerText()).includes(labels.uitok_share_home.label));
  assert.ok((await to.locator('option:checked').textContent()).includes(labels.uitok_share_home.label));
  const sent=await submit(put);
  assert.equal(sent.targets.to,house);
  assert.equal(carried(),initial);
  console.log('DESKTOP-HOUSE',seller,resource,house,'returned via bag');
}finally{host.kill();await browser.close();}
