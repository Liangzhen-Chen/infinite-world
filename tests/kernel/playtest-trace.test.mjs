import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { prepare, panel, receiptHistory, saveControl } from '../../engine-rs/offline/point-click.mjs';
import { ROOT, testTempRoot, writeUnderTempRoot } from '../support/temp-root.mjs';
import { act, view, menu, saveAt, loadAt, exportAt, importAt } from '../support/wire-host.mjs';

const read = path => readFileSync(path, 'utf8');
const labels = JSON.parse(read(join(ROOT, 'world/i18n/labels.zh.json')));
test('试玩包包含日志模块，浏览器仍由游戏作业外的启动器打开', () => {
  const workflow = read(join(ROOT, '.github/workflows/county-rust.yml'));
  assert.match(workflow, /Copy-Item -LiteralPath client, world, assets .* -Recurse/);
  assert.match(workflow, /Copy-Item -LiteralPath tools\/host .* -Recurse/);
  const launcher = read(join(ROOT, 'tools/host/start-play.ps1'));
  assert.match(launcher, /tools\/host\/serve.mjs --trace-dir playtest-logs/);
  assert.match(launcher, /AssignProcessToJobObject\(job, child.Process\)[\s\S]*ResumeThread\(child.Thread\)[\s\S]*\[PlayProcessJob\]::Start[\s\S]*Start-Process \$ready/);
  assert.match(launcher, /\$\(\$startup.trace\)\.md.*\$\(\$startup.trace\)\.jsonl/);
});

async function launch(t, mode = 'enabled') {
  const root = testTempRoot('playtest-');
  const dir = join(root, 'playtest-logs');
  if (mode === 'failure') writeUnderTempRoot(root, 'playtest-logs', '占位文件');
  const args = [join(ROOT, 'tools/host/serve.mjs')];
  if (mode !== 'disabled') args.push('--trace-dir', dir);
  const env = {...process.env, PORT:'0', IF_SAVE_ROOT:join(root, 'saves')};
  delete env['INFINITE_WORLD_TRACE_DIR'];
  const host = spawn(process.execPath, args, {cwd:root, env, stdio:['ignore','pipe','pipe']});
  let stderr = '';
  host.stderr.on('data', chunk => { stderr += chunk; });
  t.after(async () => {
    if (host.exitCode === null && host.signalCode === null) {
      const exit = once(host, 'exit');
      host.kill();
      await exit;
    }
  });
  const [line] = await Promise.race([once(host.stdout, 'data'), once(host,'exit').then(() => {throw Error(stderr);})]);
  const {ready, trace} = JSON.parse(line.toString());
  const base = new URL('..', ready).href.slice(0,-1);
  const report = (data, headers = {}) => fetch(base + '/playtest-trace', {
    method:'POST', headers:{'content-type':'application/json', ...headers}, body:JSON.stringify(data),
  });
  const rows = () => read(trace + '.jsonl').trim().split('\n').map(line => JSON.parse(line));
  const timeline = () => read(trace + '.md');
  return {root, dir, base, ready, trace, report, rows, timeline, stderr:()=>stderr};
}

async function openWorld(base) {
  const opening = (await view(base)).json.menu[0];
  const slots = Object.fromEntries(Object.keys(opening.slots).map(key => [key, 0]));
  assert.equal((await act(base, opening.act, slots)).json.result, 'ok');
  return (await view(base)).json;
}

test('浏览器断网时保留一条可关闭的提示，恢复后只重读画面并补记提示',async t=>{
  const h=await launch(t),start=await openWorld(h.base);
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(h.ready);
  const wait=start.menu.find(a=>a.op==='time');
  const confirm=await prepare(page,wait,{},{minutes:1});
  const toast=page.locator('.toast[data-kind="offline"]:visible');
  let disconnects=0;
  for(const dismiss of [false,true]){
    await page.context().setOffline(true);
    await confirm.click();
    await toast.waitFor();
    const text=await toast.locator('.notice').innerText();
    assert.ok(text.length>0);
    assert.ok(await toast.locator('.close').isVisible());
    if(dismiss)await toast.locator('.close').click();
    await page.waitForTimeout(4100);
    assert.equal(await toast.count(),dismiss?0:1);
    const log=page.waitForResponse(r=>r.url()===h.base+'/playtest-trace'&&r.request().postDataJSON().text.includes(' · offline · '));
    const recovered=page.waitForResponse(r=>r.url()===h.base+'/menu'&&r.request().postDataJSON().payload==='ui');
    await page.context().setOffline(false);
    assert.equal((await log).status(),204);
    assert.equal((await (await recovered).json()).stateSeq,start.stateSeq);
    await toast.waitFor({state:'hidden'});
    assert.ok(h.rows().some(row=>row.kind==='ui'&&row.text.includes(text)));
    assert.equal(h.rows().filter(row=>row.kind==='ui'&&row.text.includes(' · offline · ')).length,++disconnects);
    assert.deepEqual((await view(h.base)).json.now,start.now);
  }
  await panel(page,'memory');
  await page.locator('.notebook .messages').click();
  assert.equal(await page.locator('.messages-list li[data-kind="offline"]:visible').count(),disconnects);
});

test('开局读档不确认覆盖空进度，存档摘要断线后重读而不回滚当前游戏',async t=>{
  const h=await launch(t);
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(h.ready);
  await page.locator('.opening-save').waitFor();
  const saved=await openWorld(h.base);
  assert.equal((await saveAt(h.base,0)).json.result,'ok');
  await page.locator('.opening-save').click();
  const first=page.locator('[data-save-slot="0"]:enabled');
  await first.waitFor();
  assert.match(await first.innerText(),/第\s*\d+\s*天/);
  assert.equal(await page.locator('[data-storage="save"]:visible').count(),0);
  assert.equal(await page.locator('[data-confirm="load"]').count(),0);
  const [reply]=await Promise.all([
    page.waitForResponse(r=>r.url()===h.base+'/menu'&&r.request().postDataJSON().save==='load'),
    page.locator('[data-storage="load"]').click(),
  ]);
  const loaded=await reply.json();
  assert.equal(loaded.result,'ok');
  await page.locator('.pin.self').waitFor();
  assert.equal(await page.locator('[data-confirm="load"]').count(),0);
  assert.equal((await view(h.base)).json.self.subject,saved.self.subject);
  await receiptHistory(page,page.locator('.messages-list li'))('save_op.load',loaded);
  const wait=saved.menu.find(a=>a.op==='time');
  assert.equal((await act(h.base,wait.act,{},{minutes:1})).json.result,'ok');
  await page.context().setOffline(true);
  await panel(page,'save');
  const warning=page.locator('.toast:visible[data-kind="offline"]');
  await warning.waitFor();
  await page.context().setOffline(false);
  await warning.waitFor({state:'hidden'});
  await first.waitFor();
  assert.match(await first.innerText(),/第\s*\d+\s*天/);
  assert.equal((await view(h.base)).json.now.minute,saved.now.minute+1);
});

test('另一页放完这一批后，旧页保留拒因并清空提交入口，不挪到下一件货',async t=>{
  const h=await launch(t),start=await openWorld(h.base);
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(h.ready);
  const put=start.menu.find(a=>a.direction==='put');
  const goods=put.slots.goods.findIndex((id,i)=>put.slots.goods.indexOf(id)===put.slots.goods.lastIndexOf(id)&&
    Number(put.notes.goods[i].qty)<=put.numbers.qty.max);
  assert.ok(goods>=0);
  const confirm=await prepare(page,put,{goods},{qty:1});
  const dropped=await act(h.base,put.act,{goods},{qty:Number(put.notes.goods[goods].qty)});
  assert.equal(dropped.json.result,'ok');
  const changed=(await view(h.base)).json;
  assert.ok(!changed.menu.find(m=>m.act===put.act)?.slots.goods.includes(put.slots.goods[goods]));
  const [response,written]=await Promise.all([
    page.waitForResponse(r=>r.url()===h.base+'/menu'&&r.request().postDataJSON().payload==='act'),
    page.waitForResponse(r=>r.url()===h.base+'/playtest-trace'&&r.request().postDataJSON().text.includes(' · bad · ')),
    confirm.click(),
  ]);
  const reply=await response.json();
  assert.equal(reply.code,'E-ACT-STALE');
  const card=page.locator('.dialogue:visible');
  const refusal=await card.locator('.refusal:visible').innerText();
  assert.equal(refusal,labels[JSON.parse(read(join(ROOT,'client/layout.json'))).notices.stale].label);
  assert.match(await card.locator('h2').innerText(),/重新选择/);
  assert.equal(await page.locator('button[type=submit]:visible').count(),0);
  assert.equal(written.status(),204);
  assert.ok(written.request().postDataJSON().text.includes(refusal));
  await receiptHistory(page,page.locator('.messages-list li'))(put.act,reply);
  assert.deepEqual((await view(h.base)).json,changed);
});

test('最小窗口逐格存入不同时间，刷新后逆序跨页读回原进度',async t=>{
  const h=await launch(t),start=await openWorld(h.base);
  const count=JSON.parse(read(join(ROOT,'world/rules/tables/host.json'))).rows.find(r=>r.key==='saveSlotCount').value;
  assert.ok(Number.isSafeInteger(count)&&count>1);
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:800,height:420}});
  await page.goto(h.ready);
  const saved=[];
  async function click(control){
    const response=payload=>page.waitForResponse(r=>r.url()===h.base+'/menu'&&r.request().postDataJSON().payload===payload);
    const [act,ui]=await Promise.all([response('act'),response('ui'),control.click()]);
    const result=await act.json(),state=await ui.json();
    await page.waitForFunction(()=>document.body.dataset.state==='');
    assert.equal(result.result,'ok');
    assert.equal(state.result,'ok');
    return {request:act.request().postDataJSON(),result,state};
  }
  async function storage(op,slot){
    const control=await saveControl(page,op,slot);
    assert.equal(await control.getAttribute('data-confirm'),null);
    const {request,result,state}=await click(control);
    assert.equal(request.save,op);
    assert.equal(Number(request.saveSlot),slot);
    assert.equal(result.save.slot,slot);
    await page.keyboard.press('Escape');
    return state;
  }
  for(let slot=0;slot<count;slot++){
    const {state}=await click(await prepare(page,start.menu.find(a=>a.op==='time'),{},{minutes:1}));
    assert.equal(state.now.minute,start.now.minute+slot+1);
    const stored=await storage('save',slot);
    assert.deepEqual(stored.now,state.now);
    saved.push(state);
  }
  await page.reload();
  await page.locator('.world').waitFor();
  for(let slot=count-1;slot>=0;slot--){
    const state=await storage('load',slot);
    for(const key of ['now','here','self','stateSeq'])assert.deepEqual(state[key],saved[slot][key],key+' '+slot);
  }
  t.diagnostic(JSON.stringify({slots:count,minutes:saved.map(v=>v.now.minute)}));
});

test('连续相同操作填满记事本后，最新一条仍来自本次点击',async t=>{
  const h=await launch(t);
  const start=await openWorld(h.base);
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(h.ready);
  const verify=receiptHistory(page,page.locator('.messages-list li'));
  const wait=start.menu.find(a=>a.op==='time');
  for(let i=0;i<21;i++){
    const control=await prepare(page,wait,{},{minutes:1});
    const sent=page.waitForResponse(r=>r.url()===h.base+'/menu'&&r.request().postDataJSON().payload==='act');
    await control.click();
    const reply=await (await sent).json();
    assert.equal(reply.advancedMinutes,1);
    await verify(wait.act,reply);
  }
  assert.equal((await view(h.base)).json.now.minute,start.now.minute+21);
});

test('真实点击的即时提示、记事本与本地日志逐条一致，拒绝、过期和刷新均不重放', async t => {
  const h = await launch(t);
  const start = await openWorld(h.base);
  const browser = await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL || 'chrome'});
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:1366,height:650}});
  page.setDefaultTimeout(15000);
  const sent = [];
  page.on('request', r => {
    if (r.url() === h.base+'/menu' && r.postDataJSON().payload === 'act') sent.push(r.postDataJSON());
  });
  await page.goto(h.ready);
  const toast = page.locator('.toast:visible');
  const expected = [];
  async function click(control, kind) {
    const index = sent.length;
    const [action, written] = await Promise.all([
      page.waitForResponse(r=>r.url()===h.base+'/menu'&&r.request().postDataJSON().payload==='act'),
      page.waitForResponse(r=>r.url()===h.base+'/playtest-trace'&&r.request().postDataJSON().text.includes(' · '+kind+' · ')),
      control.click(),
    ]);
    assert.equal(written.status(),204);
    await page.waitForFunction(()=>document.body.dataset.state!=='waiting');
    assert.equal(sent.length,index+1);
    assert.equal(await toast.count(),1);
    assert.equal(await toast.getAttribute('data-kind'),kind);
    assert.equal(await toast.getAttribute('data-code'),sent[index].act);
    const message=await toast.locator(':scope > span').innerText();
    const count=await toast.locator(':scope > b').innerText();
    assert.ok(message.length>0);
    const text=written.request().postDataJSON().text;
    assert.ok(text.includes(message)&&text.includes(count)&&text.endsWith('1366×650'),text);
    assert.ok(h.rows().some(row=>row.kind==='ui'&&row.text===text));
    expected.unshift({message,count});
    return action.json();
  }
  const wait=start.menu.find(a=>a.op==='time');
  const ok=await click(await prepare(page,wait,{},{minutes:1}),'ok');
  assert.equal(ok.advancedMinutes,1);
  assert.equal(await toast.locator('.close').isVisible(),false);
  await toast.waitFor({state:'hidden',timeout:4000});
  const before=(await view(h.base)).json;
  const put=before.menu.find(a=>a.direction==='put');
  const qty=before.self.accounts.reduce((n,a)=>n+Number(a.balance),1);
  const confirm=await prepare(page,put,{},{qty});
  const refused=await click(confirm,'bad');
  assert.equal(refused.result,'rejected');
  assert.ok(expected[0].message.includes(labels[refused.code].hint));
  await page.locator('.order:visible .refusal').waitFor();
  assert.equal((await click(confirm,'bad')).code,refused.code);
  assert.equal(expected[0].message,expected[1].message);
  assert.match(expected[0].count,/2\s*次/);
  assert.deepEqual((await view(h.base)).json.now,before.now);
  await toast.locator('.close').click();
  assert.equal(await toast.count(),0);
  const pending=await prepare(page,wait,{},{minutes:1});
  assert.equal((await act(h.base,wait.act,{},{minutes:2})).json.result,'ok');
  const moved=(await view(h.base)).json;
  const stale=await click(pending,'bad');
  assert.equal(stale.code,'E-ACT-STALE');
  assert.equal(stale.stateSeq,moved.stateSeq);
  assert.equal(expected[0].message,labels[JSON.parse(read(join(ROOT,'client/layout.json'))).notices.stale].label);
  await toast.waitFor({state:'hidden',timeout:4000});
  await panel(page,'memory');
  await page.locator('.notebook .messages').click();
  const rows=page.locator('.messages-list:visible li');
  assert.equal(await rows.count(),expected.length);
  for (const [i,{message,count}] of expected.entries()) {
    const entry=rows.nth(i);
    assert.ok(await entry.isVisible());
    const text=await entry.innerText();
    assert.ok(text.includes(message)&&text.includes(count),text);
  }
  await page.reload();
  await page.locator('.world').waitFor();
  assert.equal(await toast.count(),0);
  assert.equal(sent.length,4);
  assert.deepEqual((await view(h.base)).json.now,moved.now);
  assert.equal(h.rows().filter(row=>row.kind==='ui'&&/ · (ok|bad) · /.test(row.text)).length,expected.length);
});

test('真宿主记录动作与随后的权威视图、拒因和存读档，不保存文件内容', async t => {
  const h = await launch(t);
  const before = await openWorld(h.base);
  const waited = await act(h.base, 'act_wait', {}, {minutes:30});
  assert.equal(waited.json.result, 'ok');
  const after = (await view(h.base)).json;
  const stale = await menu(h.base, {payload:'act', act:'act_wait', stateSeq:before.stateSeq, numbers:{minutes:30}});
  assert.equal(stale.json.code, 'E-ACT-STALE');
  await view(h.base);
  assert.equal((await saveAt(h.base, 0)).json.result, 'ok');
  const bytes = (await exportAt(h.base, 0)).buf;
  assert.equal((await importAt(h.base, 0, bytes)).json.result, 'ok');
  await view(h.base);
  assert.equal((await loadAt(h.base, 0)).json.result, 'ok');
  await view(h.base);
  assert.equal((await h.report({kind:'mark'})).status, 204);
  const files = readdirSync(h.dir);
  assert.equal(files.length, 2);
  for (const file of files) assert.match(file, /^playtest-\d{8}-\d{6}-[a-f0-9]{8}\.(md|jsonl)$/);
  const rows = h.rows();
  const [ok, denied] = rows.filter(row => row.act === 'act_wait');
  assert.equal(ok.result, 'ok');
  assert.equal(ok.numbers.minutes, 30);
  assert.equal(ok.before.place, before.here.place);
  assert.equal(ok.after.minuteOfDay, after.now.minuteOfDay);
  assert.equal(ok.after.load, Math.round(after.now.loadRatio * 100));
  assert.equal(ok.advancedMinutes, 30);
  assert.equal(denied.result, 'rejected');
  assert.equal(denied.code, stale.json.code);
  assert.ok(denied.reason.includes(labels[denied.code].hint));
  assert.deepEqual(rows.filter(r => r.slot === 0).map(r => r.act), ['save','save_export','save_import','load']);
  assert.ok(!JSON.stringify(rows).includes(bytes.toString('base64').slice(0, 64)));
  const md = h.timeline();
  assert.match(md, /等待.*成功.*用时 30 分钟/);
  assert.match(md, /拒绝.*E-ACT-STALE/);
  assert.ok(md.includes(labels[denied.code].hint));
  assert.ok(md.includes(labels[after.here.place].label));
  assert.doesNotMatch(md, /"stateSeq"|"\w+":/);
});

test('只发动作且没有网页刷新的连续请求也能逐步还原', async t => {
  const h = await launch(t);
  const before = await openWorld(h.base);
  for (const minutes of [10, 20]) {
    assert.equal((await act(h.base, 'act_wait', {}, {minutes})).json.result, 'ok');
  }
  assert.equal((await h.report({kind:'mark'})).status, 204);
  const rows = h.rows();
  const [first, second] = rows.filter(row => row.act === 'act_wait');
  assert.equal(first.before.minuteOfDay, before.now.minuteOfDay);
  assert.equal(first.after.minuteOfDay, before.now.minuteOfDay + 10);
  assert.deepEqual(first.after, second.before);
  assert.equal(second.after.minuteOfDay, before.now.minuteOfDay + 30);
  assert.deepEqual(rows.at(-1).context, second.after);
  assert.equal(rows.at(-1).recent.length, 3);
});

test('同一宿主的日志额度跨刷新，窗口用尽后按原顺序补交未发的点击',async t=>{
  const h=await launch(t);
  const initial=await openWorld(h.base);
  const browser=await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL||'chrome'});
  t.after(()=>browser.close());
  const context=await browser.newContext(),page=await context.newPage();
  const replies=[];
  context.on('response',r=>{if(r.url()===h.base+'/playtest-trace')replies.push(r.status());});
  const start=Date.now();
  await page.goto(h.ready);
  await page.locator('.world').waitFor();
  const rows=()=>h.rows().filter(r=>r.kind==='ui');
  for(let i=rows().length;i<299;i++)assert.equal((await h.report({kind:'ui',text:String(i)})).status,204);
  const last=page.waitForResponse(r=>r.url()===h.base+'/playtest-trace');
  await panel(page,'pack');
  const headers=(await last).headers();
  assert.equal(headers['trace-remaining'],'0');
  assert.equal((await h.report({kind:'ui',text:'超出额度'})).status,429);
  await page.reload();
  await panel(page,'memory');
  await page.goto('about:blank');
  await page.close();
  const reopened=await context.newPage();
  await reopened.goto(h.ready);
  await panel(reopened,'map');
  assert.equal(rows().length,300);
  const end=start+70000;
  const clicks=()=>rows().filter(r=>r.text.startsWith('点击')).map(r=>r.text.split(' · ').at(-1));
  while(clicks().length<3&&Date.now()<end)await reopened.waitForTimeout(100);
  assert.deepEqual(clicks(),['pack','memory','map']);
  assert.ok(Number(headers['trace-reset'])>=start+60000);
  assert.ok(Date.parse(rows()[300].iso)>=Number(headers['trace-reset']));
  assert.ok(replies.every(status=>status===204),JSON.stringify(replies));
  assert.deepEqual((await view(h.base)).json.now,initial.now);
});

test('日志接口限定来源、大小和频率，忽略路径和无关字段', async t => {
  const h = await launch(t);
  const mark = {kind:'mark', text:'想买光全镇盐', path:'../outside.md', token:'should-never-appear'};
  assert.equal((await h.report(mark, {origin:'http://localhost'})).status, 403);
  assert.equal((await h.report({...mark,text:'字'.repeat(2000)})).status, 413);
  for (let i=0; i<30; i++) assert.equal((await h.report({kind:'error',text:'坏了 token=should-never-appear'})).status, 204);
  assert.equal((await h.report({kind:'error',text:'循环'})).status, 429);
  assert.equal((await h.report(mark)).status, 204);
  assert.equal(existsSync(join(h.root,'outside.md')), false);
  assert.equal(h.rows().at(-1).text, mark.text);
  assert.doesNotMatch(JSON.stringify(h.rows()) + h.timeline(), /should-never-appear|outside\.md/);
});

for (const mode of ['disabled','failure']) {
  test('日志关闭或无法创建时仍能开局与行动 · ' + mode, async t => {
    const h = await launch(t, mode);
    await openWorld(h.base);
    assert.equal((await act(h.base,'act_wait',{}, {minutes:30})).json.result, 'ok');
    assert.equal(h.trace, undefined);
    assert.equal((await h.report({kind:'mark'})).status, 404);
    assert.doesNotMatch(await (await fetch(h.ready)).text(), /data-playtest/);
    if (mode === 'disabled') assert.equal(existsSync(h.dir), false);
    else {
      assert.equal(read(h.dir), '占位文件');
      assert.equal(h.stderr().match(/无法启动试玩日志/g)?.length, 1);
    }
  });
}

test('浏览器快标与回车记录意图，聚焦时不移动，网页异常和请求失败写到同一时间线', async t => {
  const h = await launch(t);
  const state = await openWorld(h.base);
  const browser = await chromium.launch({channel:process.env.IF_BROWSER_CHANNEL || 'chrome'});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(h.ready);
  await page.locator('.world').waitFor();
  const button = page.getByRole('button',{name:'标记此刻'});
  const input = page.getByRole('textbox',{name:'想记下什么'});
  const mark = () => page.waitForResponse(r => r.url().endsWith('/playtest-trace') && r.request().postDataJSON().kind === 'mark');
  await page.locator('[data-module="save"]').click();await button.click();
  const quick = mark();
  await page.getByRole('button',{name:'记下',exact:true}).click();
  assert.equal((await quick).status(), 204);
  await page.locator('.toast:visible .notice').getByText('已记入本次试玩日志',{exact:true}).waitFor();
  await page.locator('[data-module="map"]').click();await page.locator('[data-map-level="settlement"]').click();
  await page.locator('[data-level="street"]').click();
  await page.evaluate(async () => {
    setTimeout(()=>{throw Error('脚本出错');},0);
    void Promise.reject(Error('异步出错'));
    await fetch('missing.mjs?token=private-query');
    const controller = new AbortController();
    controller.abort();
    await fetch('layout.json',{signal:controller.signal}).catch(()=>{});
  });
  await page.waitForFunction(() => document.body.dataset.state !== 'waiting');
  await page.locator('[data-module="save"]').click();await button.click();
  await input.pressSequentially('wasd ');
  await input.press('End');
  await page.keyboard.insertText('想把全镇盐买光');
  const intent = mark();
  await input.press('Enter');
  assert.equal((await intent).status(), 204);
  assert.equal((await view(h.base)).json.stateSeq, state.stateSeq);
  const rows = h.rows();
  const marks = rows.filter(r=>r.kind==='mark');
  assert.deepEqual(marks.map(m=>m.text), ['这里感觉怪','wasd 想把全镇盐买光']);
  assert.equal(marks[0].context.place, state.here.place);
  assert.equal(marks[0].context.time, marks[1].context.time);
  assert.equal(marks[0].recent.length, 1);
  assert.equal(rows.filter(r=>r.kind==='error').length, 4);
  for (const word of ['切换地图','脚本出错','异步出错','HTTP 404','layout.json','这里感觉怪','想把全镇盐买光']) {
    assert.ok(h.timeline().includes(word), word);
  }
  assert.doesNotMatch(h.timeline(), /private-query/);
});
