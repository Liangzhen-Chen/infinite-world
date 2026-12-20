// 正例只在云机临时世界副本里显式声明文化行。不修改正式开局，也不拦截请求或替换读数。
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {cpSync,readFileSync,writeFileSync,mkdtempSync,symlinkSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Router} from 'express';
import {c,opening} from './browser.mjs';
import {chromium} from 'playwright-core';

const root=mkdtempSync(join(tmpdir(),'county-culture-'));
const crate=join(root,'engine-rs');
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const {seller}=read('target/day0/order.json');
const labels=read('../world/i18n/labels.zh.json');
for(const path of ['world','server-plugin','tools/host','engine-rs/offline','engine-rs/bridge.mjs']){
  cpSync(resolve('..',path),join(root,path),{recursive:true});
}
for(const path of ['node_modules','client'])symlinkSync(resolve('..',path),join(root,path),'dir');
mkdirSync(join(crate,'target','release'),{recursive:true});
symlinkSync(resolve('target/release/county'),join(crate,'target/release/county'));
const dir=join(root,'world/ontology/dimensions');
const person=read(join(dir,'person.json'));
const culture=person.rows[seller].culture;
assert.ok(culture);
const kind=person.dimensions.culture.kind;
const calendar='cal_default';
assert.ok(read(join(dir,'_vocab.json')).families.calendar.entries[calendar]);
// 所有本县文化行合法注册，本例只给受测者所属文化指定历法。
const rows=Object.fromEntries(Object.values(person.rows).filter(r=>r.culture).map(r=>[r.culture,{}]));
rows[culture]={calendar};
writeFileSync(join(dir,kind+'.json'),JSON.stringify({
  $schema:person.$schema,kind,namespace:person.namespace,version:person.version,
  behaviors:[],classes:{},generated:{},entity:{classPrefix:'class_',idPrefix:['culture_'],instanceTable:null,singletonIds:[]},
  dimensions:{calendar:{type:'ref',vocab:'calendar',required:'never',onUnknown:'gap',modifiable:false,
    source:'卷二十 calendarFrom 有来源对拍',owner:'卷七'}},rows
}));
const load=path=>import(pathToFileURL(join(root,'server-plugin',path)));
const {init}=await load('index.mjs');
const {nowOf}=await load('rules/time_env/env.mjs');
const game=await init(Router());
const {engine,state}=game;
// 开局才实置居民坐标。与自然局逐人核对共用同一开局选择。
const lodge=opening.slots.lodge.indexOf(c.homes[opening.slots.place[0]][0]);
assert.ok(game.act({act:opening.act,slots:{species:0,origin:0,place:0,lodge}}).ok);
const js=nowOf(engine,state,seller);
assert.equal(js.calendar.id,calendar);
assert.ok(Number.isInteger(js.dayPart));
assert.ok(js.cellClass&&js.elevationM!==null);
execFileSync(process.execPath,['offline/day0.mjs'],{cwd:crate,stdio:'inherit'});
const host=spawn(process.execPath,['../tools/host/serve.mjs'],{cwd:crate,stdio:['ignore','pipe','inherit'],
  env:{...process.env,PORT:'0',IF_ENGINE:'rust',IF_RESIDENT:seller,IF_SAVE_ROOT:root}});
try{
  const [line]=await Promise.race([once(host.stdout,'data'),once(host,'exit').then(()=>{throw Error('host');})]);
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  try{
    const page=await browser.newPage();
    const reply=page.waitForResponse(r=>r.url().endsWith('/menu')&&r.request().postDataJSON().payload==='ui');
    await page.goto(JSON.parse(line.toString()).ready);
    const v=await (await reply).json();
    assert.equal(v.self.subject,seller);
    for(const k of ['calendar','dayPart','cellClass','elevationM'])assert.deepEqual(v.now[k],js[k],k);
    assert.ok(!v.now.gaps.includes('calendar_from'));
    assert.equal(await page.locator('dd[data-path="now.calendar.id"]').textContent(),labels[calendar].label);
    assert.equal(await page.locator('dd[data-path="now.dayPart"]').textContent(),String(js.dayPart));
    console.log('WEB-CULTURE',seller,culture,js.calendar,js.dayPart);
  }finally{await browser.close();}
}finally{host.kill();}
