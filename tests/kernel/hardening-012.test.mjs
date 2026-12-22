import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { testTempRoot } from '../support/temp-root.mjs';

const repo=fileURLToPath(new URL('../../',import.meta.url));
const read=f=>JSON.parse(readFileSync(join(repo,f),'utf8'));
const {county,opening:[first]}=read('engine-rs/target/day0/state.json');
const lodge=first.slots.lodge.indexOf(county.homes[first.slots.place[0]][0]);
const create={payload:'act',act:first.act,slots:{place:0,lodge,species:0,origin:0}};

async function launch(t,root=repo){
  const host=spawn(process.execPath,[join(root,'tools/host/serve.mjs')],{
    env:{...process.env,PORT:'0',IF_SAVE_ROOT:testTempRoot('hardening-host-')},stdio:['ignore','pipe','inherit']});
  t.after(()=>{host.kill();});
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([code])=>{throw Error('host exited '+code);})]);
  const {ready}=JSON.parse(line.toString());
  const send=async body=>(await fetch(new URL('../menu',ready),{method:'POST',body:JSON.stringify(body)})).json();
  assert.equal((await send(create)).result,'ok');
  return {ready,send,host};
}

test('write panic followed directly by create recovers in a fresh process',async t=>{
  // 与独立恢复演练使用相同的临时编译方式，不改变正式宿主或工作区的二进制。
  const root=testTempRoot('hardening-fault-');
  const crate=join(root,'engine-rs');
  mkdirSync(crate);
  for(const path of ['engine-rs/src','engine-rs/Cargo.toml','engine-rs/Cargo.lock','engine-rs/bridge.mjs','tools/host']){
    cpSync(join(repo,path),join(root,path),{recursive:true});
  }
  for(const path of ['world','client'])symlinkSync(join(repo,path),join(root,path),'dir');
  const file=join(crate,'src/session.rs');
  const source=readFileSync(file,'utf8'), marker='let result = match method {';
  assert.equal(source.split(marker).length,2);
  writeFileSync(file,source.replace(marker,'if params["body"]["save"]=="save" {panic!("write fault");}\n'+marker));
  execFileSync('cargo',['build','--release','--locked'],{cwd:crate,stdio:'inherit'});
  symlinkSync(join(repo,'engine-rs/target/day0'),join(crate,'target/day0'),'dir');
  const {send}=await launch(t,root);
  assert.equal((await send({payload:'act',save:'save',saveSlot:0})).code,'E-ENGINE-FAULT');
  assert.equal((await send({payload:'ui',command:'view'})).code,'E-ENGINE-FAULT');
  assert.equal((await send(create)).result,'ok');
  assert.equal((await send({payload:'ui',command:'view'})).here.place,first.slots.lodge[lodge]);
});

async function pageFor(t){
  const {ready,send}=await launch(t);
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1500,height:920}});
  page.setDefaultTimeout(15000);
  await page.goto(ready);
  await page.locator('.world').waitFor();
  return {page,send};
}

test('stop pressed during a real leg is sent after that leg settles',async t=>{
  const {page,send}=await pageFor(t);
  const v=await send({payload:'ui',command:'view'});
  const action=v.menu.find(a=>a.op==='walk');
  const dest=v.spatial.county.towns.find(p=>p.id!==v.spatial.settlement.id&&action.slots.place.includes(p.id));
  const calls=[];
  let resume;
  const gate=new Promise(resolve=>{resume=()=>resolve(undefined);});
  let legs=0;
  const waiting=page.waitForRequest(r=>r.url().endsWith('/menu')&&r.postDataJSON().leg&&++legs===2);
  await page.route('**/menu',async route=>{
    const body=route.request().postDataJSON();
    if(body.leg||body.stop)calls.push(body);
    if(body.leg&&calls.length===2)await gate;
    await route.continue();
  });
  const map=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().panel==='county');
  await page.locator('[data-level="county"]').click();
  await (await map).finished();
  await page.waitForFunction(()=>document.body.dataset.state!=='waiting');
  await page.locator('.town[data-place="'+dest.id+'"]').click();
  await waiting;
  const stop=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().stop===true);
  try{await page.locator('.journey button').last().click();}finally{resume();}
  assert.equal((await (await stop).json()).result,'ok');
  assert.deepEqual(calls.map(r=>!!r.stop),[false,false,true]);
  assert.equal((await send({payload:'ui',command:'view'})).spatial.county.travel,null);
});

for(const reason of ['watch','stale','batch']){
  test('desktop unit preserves '+reason,async t=>{
    const {page,send}=await pageFor(t);
    const v=await send({payload:'ui',command:'view'});
    const hint=await page.evaluate(async ({v,reason})=>{
      // 单独挂载桌面部件，把真实快照和指定回执交给其动作回调，不替换宿主请求。
      const {desktop}=await import(new URL('desktop.mjs',location.href).href);
      const layout=await (await fetch('layout.json')).json();
      const root=document.createElement('div'),main=document.createElement('main');
      root.append(main);
      document.body.replaceChildren(root);
      const el=(tag,{cls}={cls:''})=>Object.assign(document.createElement(tag),{className:cls});
      const reply=reason==='watch'?{result:'ok',stoppedByWatch:true}:{result:'rejected',code:'E-ACT-STALE'};
      const stage=desktop({root,main,el,layout,viewport:window,notice:el('div'),show:()=>{},
        labels:{labelOf:k=>({translated:true,text:k})},amountNode:()=>el('span'),perform:async()=>({view:v,reply})});
      if(reason==='batch'){
        // 两个同名批次按相反的菜单顺序排列，点第二条必须选中其对应的批次。
        const put=v.menu.find(a=>a.direction==='put');
        const item=v.self.carried.find(l=>put.slots.goods.includes(l.resource));
        v.self.carried=[item,{...item}];
        put.slots.goods=[item.resource,item.resource];
        put.notes.goods=[{carried:true,carriedIndex:1},{carried:true,carriedIndex:0}];
        v.menu=[put];
        const form=document.createElement('form'),select=document.createElement('select');
        form.dataset.action=put.actionId;
        select.dataset.code='goods';
        select.append(new Option('0','0'),new Option('1','1'));
        form.append(select);main.append(form);
        stage.update(v);
        return Array.from(root.querySelectorAll('.kit .item button'),button=>{
          if(!(button instanceof HTMLButtonElement))throw Error('invalid shortcut');
          select.selectedIndex=-1;
          button.click();
          return select.value;
        });
      }
      stage.update(v);
      const event=new KeyboardEvent('keydown',{code:'KeyW',bubbles:true});
      document.body.dispatchEvent(event);
      document.body.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW',bubbles:true}));
      await new Promise(resolve=>setTimeout(resolve,0));
      return root.querySelector('.hint').textContent;
    },{v,reason});
    if(reason==='batch')return assert.deepEqual(hint,['1','0']);
    assert.equal(hint,read('client/layout.json').notices[reason==='watch'?'interrupted':'stale']);
  });
}
