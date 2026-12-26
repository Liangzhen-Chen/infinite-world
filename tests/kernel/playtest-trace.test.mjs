import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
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
  await page.getByText('已记入本次试玩日志').waitFor();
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
