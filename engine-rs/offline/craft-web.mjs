import {prepare,saveControl,panel} from './point-click.mjs';
// 从真实宿主读档，在浏览器里选配方和批数。固定设施转可拾取工具的现场只在单测副本中使用。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { inspect } from './save.mjs';

const json = path => JSON.parse(readFileSync(path,'utf8'));
const sample = json('target/craft-case.json');
const labels = json('../world/i18n/labels.zh.json');
const layout = json('../client/layout.json');
const save = layout.blocks.find(b=>b.kind==='save');
const saveSlotCount = json('../world/rules/tables/host.json').rows.find(r=>r.key==='saveSlotCount').value;
assert.ok(saveSlotCount>1);

// 不改工作树中的 Day-0。让相同的宿主、桥和 release 从隔离目录加载单测配套现场。
const site = mkdtempSync(join(tmpdir(),'county-craft-site-'));
for (const dir of ['tools/host','engine-rs/target']) mkdirSync(join(site,dir),{recursive:true});
for (const dir of ['world','assets','client','tools/host/transport','engine-rs/target/release'])
  symlinkSync(resolve('..',dir),join(site,dir),'dir');
symlinkSync(resolve('target/craft-site'),join(site,'engine-rs/target/day0'),'dir');
for (const file of ['tools/host/serve.mjs','tools/host/host.json','engine-rs/bridge.mjs'])
  copyFileSync(resolve('..',file),join(site,file));

async function play(browser,tag,code,reason,batches,asked) {
  const original = tag==='zero';
  const {at,dt} = original ? {at:sample.start,dt:sample.dt} : json('target/craft-'+tag+'-time.json');
  const root = mkdtempSync(join(tmpdir(),'county-craft-save-'));
  cpSync('target/craft-'+tag,join(root,'county'),{recursive:true});
  const host = spawn(process.execPath,[join(original?'..':site,'tools/host/serve.mjs')],{
    env:{...process.env,PORT:'0',IF_RESIDENT:sample.maker,IF_SAVE_ROOT:root},
    stdio:['ignore','pipe','inherit']
  });
  try {
    const [line] = await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('宿主未就绪');})]);
    const {ready} = JSON.parse(line.toString());
    const page = await browser.newPage();
    const menu = new URL('../menu',ready).href;
    const response = payload => page.waitForResponse(r=>r.url()===menu && r.request().method()==='POST'
      && r.request().postDataJSON().payload===payload).then(r=>r.json());
    const click = async button => {
      const reply = response('act'), view = response('ui');
      await button.click();
      return Promise.all([reply,view]);
    };
    const initial = response('ui');
    await page.goto(ready);
    assert.equal((await initial).result,'ok');
    await panel(page,'save');
    await page.locator('[data-save-slot]:visible:enabled').first().waitFor();
    const visibleSlots=[];
    for(;;){
      visibleSlots.push(...await page.locator('[data-save-slot]:visible').evaluateAll(buttons=>buttons.map(b=>b.dataset.saveSlot)));
      const next=page.locator('.reading [data-next]:visible:enabled');
      if(!await next.count())break;
      await next.click();
    }
    assert.deepEqual(visibleSlots,Array.from({length:saveSlotCount},(_,i)=>String(i)));
    assert.deepEqual(await page.locator('select[data-code="'+save.slotToken+'"] option').evaluateAll(options=>options.map(o=>o.getAttribute('value'))),
      Array.from({length:saveSlotCount},(_,i)=>String(i)));
    const [load,view] = await click(await saveControl(page,'load',1));
    assert.equal(load.result,'ok',JSON.stringify(load));
    assert.equal(view.now.minute,at);
    assert.equal(view.self.subject,sample.maker);
    const index = view.menu.find(a=>a.act===sample.act).slots.recipe.indexOf(sample.recipe);
    assert.ok(index>=0);
    const [reply,after] = await click(await prepare(page,view.menu.find(a=>a.act===sample.act),{recipe:index},{batches:asked}));
    assert.equal(reply.result,'rejected',JSON.stringify(reply));
    assert.equal(reply.code,code);
    assert.deepEqual(reply.facts,{reason,batches,asked,failed:0});
    assert.equal(reply.advancedMinutes,dt);
    assert.equal(after.now.minute,at+dt);
    const row = page.locator('.feedback[data-result="rejected"]');
    const shown = key => row.locator('[data-code="'+key+'"]');
    await shown(code).waitFor({state:'visible'});
    assert.equal(await shown(code).innerText(),labels[code].hint);
    assert.ok(await shown(reason).isVisible());
    assert.equal(await shown(reason).innerText(),labels[reason].label);
    const text = await row.innerText();
    assert.match(text,reason==='why_missing_input' ? /原料不够/ : /缺了要用的工具/);
    assert.match(text,/停手/);
    assert.ok(!text.includes(labels['E-ACT-PRECONDITION'].hint));
    for(const [key,count] of [['batches',batches],['asked',asked]]){
      const label = layout.facts[key];
      const field = shown(label).locator('..');
      assert.ok(await field.isVisible());
      assert.equal((await field.innerText()).replace(/\s+/g,''),labels[label].label+count);
    }
    assert.equal(await shown(layout.facts.failed).count(),0);
    console.log('CRAFT-DISPLAY',tag,code,text.replace(/\s+/g,' '));
    if(tag==='partial'){
      const expected = json('target/craft-expected.json');
      const [saved] = await click(page.locator('button[data-code="'+save.buttons.save+'"]'));
      assert.equal(saved.result,'ok');
      const game = inspect(join(root,'county','slot-1'),join(site,'engine-rs/target/day0')).state;
      assert.equal(game.minute,at+dt);
      const skill = game.actors[sample.maker].body.skills[expected.skill].stored;
      assert.equal(skill,expected.expected);
      assert.ok(skill>expected.base);
      const goods = Object.values(game.ledger.goods[sample.maker]);
      for(const [resource,qty] of expected.outputs){
        assert.equal(goods.filter(l=>l.resource===resource).reduce((s,l)=>s+Number(l.qty),0),qty);
      }
      console.log('CRAFT-SAVED',skill,expected.outputs);
    }
    await page.close();
  } finally { host.kill(); }
}

const browser = await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
try {
  await play(browser,'zero','E-ACT-CRAFT-INPUT','why_missing_input',0,1);
  await play(browser,'tool','E-ACT-CRAFT-TOOL','why_missing_tool',0,3);
  await play(browser,'partial','E-ACT-CRAFT-INPUT','why_missing_input',2,3);
} finally { await browser.close(); }
