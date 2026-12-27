import test from 'node:test';
import { saveControl, panel } from '../../engine-rs/offline/point-click.mjs';
import assert from 'node:assert/strict';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { connect } from 'node:net';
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
  const save=testTempRoot('hardening-host-');
  const host=spawn(process.execPath,[join(root,'tools/host/serve.mjs')],{
    env:{...process.env,PORT:'0',IF_SAVE_ROOT:save},stdio:['ignore','pipe','inherit']});
  t.after(()=>{host.kill();});
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(([code])=>{throw Error('host exited '+code);})]);
  const {ready}=JSON.parse(line.toString());
  const send=async body=>(await fetch(new URL('../menu',ready),{method:'POST',body:JSON.stringify(body)})).json();
  assert.equal((await send(create)).result,'ok');
  return {ready,send,host,save};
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
  // 仅在试验副本里删掉调度层早返。要求第二次同刻结算确实被反证捕获。
  const scheduler=join(crate,'src/scheduler.rs');
  const round=readFileSync(scheduler,'utf8'), early='if cause=="Panic"{return Err(cause);}';
  assert.equal(round.split(early).length,2);
  writeFileSync(scheduler,round.replace(early,''));
  // 主机和正式原生门禁仍跑 release，临时删行副本用短单测，不重复链接发布程序。
  const mutation=spawnSync('cargo',['test','--locked','--lib','round_stops_on_first_panic'],{cwd:crate,encoding:'utf8'});
  assert.notEqual(mutation.status,0);
  assert.match(mutation.stdout,/second settlement after panic/,mutation.stderr);
  console.log(mutation.stdout.split('\n').find(line=>line.includes('second settlement after panic')));
  const {send}=await launch(t,root);
  assert.equal((await send({payload:'act',save:'save',saveSlot:0})).code,'E-ENGINE-FAULT');
  assert.equal((await send({payload:'ui',command:'view'})).code,'E-ENGINE-FAULT');
  assert.equal((await send(create)).result,'ok');
  assert.equal((await send({payload:'ui',command:'view'})).here.place,first.slots.lodge[lodge]);
});

async function pageFor(t){
  const {ready,send,host,save}=await launch(t);
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1500,height:920}});
  page.setDefaultTimeout(15000);
  await page.goto(ready);
  await page.locator('.world').waitFor();
  return {page,send,host,save};
}

function childOf(host){
  const child=Number(readFileSync('/proc/'+host.pid+'/task/'+host.pid+'/children','utf8').trim());
  assert.ok(child>0);
  return child;
}

test('SIGINT closes a persistent connection and its county process',{skip:process.platform!=='linux'},async t=>{
  const {host,ready}=await launch(t);
  const child=childOf(host), url=new URL(ready);
  const socket=connect(Number(url.port),url.hostname);
  t.after(()=>{socket.destroy();});
  await once(socket,'connect');
  const response=once(socket,'data');
  socket.write('GET '+url.pathname+' HTTP/1.1\r\nHost: '+url.host+'\r\nConnection: keep-alive\r\n\r\n');
  assert.match((await response)[0].toString(),/^HTTP\/1.1 200/);
  // 复用连接，下一次请求只发到一半，不能依赖空闲超时。
  socket.write('GET '+url.pathname+' HTTP/1.1\r\nHost: '+url.host+'\r\n');
  await new Promise(resolve=>setTimeout(resolve,100));
  const done=once(host,'exit');
  host.kill('SIGINT');
  const timeout=new Promise((_,reject)=>setTimeout(()=>reject(Error('SIGINT timeout')),4000).unref());
  assert.deepEqual(await Promise.race([done,timeout]),[0,null]);
  assert.throws(()=>process.kill(child,0),{code:'ESRCH'});
});

test('missing slot header is visible and cannot silently select slot zero',async t=>{
  const {page}=await pageFor(t);
  await page.route('**/menu',async route=>{
    const response=await route.fetch();
    const headers=response.headers();
    delete headers['save-slot-count'];
    await route.fulfill({response,headers});
  });
  await page.reload();
  await page.locator('.world').waitFor();
  const layout=read('client/layout.json'),code=layout.notices.slots;
  const save=layout.blocks.find(b=>b.kind==='save');
  assert.equal(await page.locator('#'+save.block+' select').count(),0);
  for(const action of Object.values(save.buttons)){
    assert.equal(await page.locator('button[data-code="'+action+'"]').count(),0);
  }
  assert.ok(code);
  assert.ok(await page.locator('.notice [data-code="'+code+'"]').isVisible());
  assert.equal(await page.locator('body').getAttribute('data-state'),'');
});

test('slot rollback shows the actual earlier minute, also after process loss',async t=>{
  const {page,send,save,host}=await pageFor(t);
  const store={payload:'act',save:'save',saveSlot:0};
  const old=(await send(store)).save.clockMinute;
  const view={payload:'ui',command:'view'};
  const wait=(await send(view)).menu.find(r=>r.op==='time');
  assert.equal((await send({payload:'act',act:wait.act,numbers:{minutes:wait.numbers.minutes.min}})).result,'ok');
  assert.ok((await send(store)).save.clockMinute>old);
  const slot=join(save,'county','slot-0','manifest.json');
  writeFileSync(slot,'partial');
  const load=async selector=>{
    const done=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().save==='load');
    if(selector)await page.locator(selector+'button[data-code="uitok_btn_load"]').click();
    else await (await saveControl(page,'load',0)).click();
    const result=await (await done).json();
    assert.equal(result.save.clockMinute,old);
    assert.equal(result.save.previous,true);
    const alert=page.locator('.feedback [data-code="'+read('client/layout.json').notices.previous+'"]');
    await alert.waitFor();
    await page.locator('.recovery').waitFor({state:'hidden'});
    assert.ok((await alert.innerText()).includes(String(old)));
    assert.equal(await alert.locator('[data-value="'+old+'"]').count(),1);
    assert.equal((await send(view)).now.minute,old);
  };
  await load('');
  if(process.platform==='linux'){
    process.kill(childOf(host),'SIGKILL');
    await page.reload();
    await page.locator('.recovery:visible').waitFor();
    await load('.recovery ');
  }
  writeFileSync(join(save,'county','slot-0','manifest.prev.json'),'partial');
  assert.equal((await send({...store,save:'load'})).code,'E-SAVE-SHARD-DIGEST');
});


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
  await panel(page,'map');
  await page.locator('[data-map-level="county"]').click();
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

for(const reason of ['watch','stale','batch','refusals']){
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
      /** @type {any} */
      let reply=reason==='watch'?{result:'ok',stoppedByWatch:true}:{result:'rejected',code:'E-ACT-STALE'};
      const stage=desktop({root,main,el,layout,viewport:window,notice:el('div'),show:()=>{},
        labels:{labelOf:k=>({translated:true,text:k==='atlas_peerStop'?'peer {0}':k})},amountNode:()=>el('span'),perform:async()=>({view:v,reply})});
      if(reason==='refusals'){
        stage.update(v);
        const hints=[];
        for(const r of [{result:'rejected',code:'E-ACT-PRECONDITION'},
          {result:'rejected',code:'E-ACT-PRECONDITION',facts:{reason:'why_overloaded'}},
          {result:'rejected',code:'E-ACT-CAPACITY',facts:{reason:'why_unconscious'}},
          {result:'rejected',code:'E-ACT-BUSY'},{result:'ok',stoppedByWatch:true,watchSeat:v.self.subject}]){
          reply=r;
          document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',bubbles:true}));
          document.body.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW',bubbles:true}));
          await new Promise(resolve=>setTimeout(resolve,0));
          const shown=root.querySelector('.hint');
          if(!shown.getBoundingClientRect().height)throw Error('hidden reason');
          hints.push(shown.textContent);
        }
        return hints;
      }
      if(reason==='batch'){
        // 两个同名批次按相反的菜单顺序排列，点第二条必须选中其对应的批次。
        const put=v.menu.find(a=>a.direction==='put');
        const item=v.self.carried.find(l=>put.slots.goods.includes(l.resource));
        v.self.carried=[item,{...item}];
        put.slots.goods=[item.resource,item.resource];
        put.notes.goods=[{carried:true,carriedIndex:1},{carried:true,carriedIndex:0}];
        put.bindings=put.notes.goods.map(({carriedIndex},goods)=>({target:{kind:'carried',key:carriedIndex},slots:{goods}}));
        v.menu=[put];
        const form=document.createElement('form'),select=document.createElement('select');
        form.dataset.action=put.actionId;
        select.dataset.code='goods';
        select.append(new Option('0','0'),new Option('1','1'));
        const editor=document.createElement('dialog'),label=document.createElement('label');
        editor.className='order';label.append(select);
        form.append(document.createElement('h3'),label);editor.append(form);main.append(editor);
        stage.update(v);
        const pack=root.querySelector('[data-module="pack"]');
        if(!(pack instanceof HTMLButtonElement))throw Error('missing inventory entry');
        pack.click();
        return Array.from(root.querySelectorAll('.kit .item button[data-command]'),button=>{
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
      const shown=root.querySelector('.hint');
      if(!shown.getBoundingClientRect().height)throw Error('hidden interruption');
      return shown.textContent;
    },{v,reason});
    if(reason==='refusals')return assert.deepEqual(hint,['atlas_unreachable','why_overloaded','why_unconscious','E-ACT-BUSY','peer '+v.self.subject]);
    if(reason==='batch')return assert.deepEqual(hint,['1','0']);
    assert.equal(hint,read('client/layout.json').notices[reason==='watch'?'interrupted':'stale']);
  });
}
