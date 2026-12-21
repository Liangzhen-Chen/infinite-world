// SLIM-1A 黑盒验收 ③ 宿主防崩：起真宿主子进程 node tools/host/serve.mjs（PORT=0，IF_SAVE_ROOT 指向本用例临时根），
// 并发 20 个 POST 提案（menu 路由，payload:act），宿主不崩、每个请求都有回应（result 为 ok 或 rejected）；
// 之后存档、导出字节，再用 loadSlot + replay_apply 在进程内读档复演，saveDigest 逐字节一致。出题方：Claude Haiku 5.5（标识 haiku-orca-test-slim-1a）。
// 只经 HTTP 发真请求；不 mock；不调内部函数（读档复演用产品入口 loadSlot / replay_apply）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { unpack } from '../../support/wire-host.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const BURST = 20;
const READY_LIMIT_MS = 10000;
const RESULTS = new Set(['ok', 'rejected']);

function startHost(saveRoot) {
  /** @type {Record<string, string | undefined>} */
  const env = { ...process.env, PORT: '0', IF_SAVE_ROOT: saveRoot };
  delete env.NODE_TEST_CONTEXT; // 否则子进程按父子协议跑（见 tests/acceptance/feat-s1-4/host-route.test.mjs）。
  const child = spawn(process.execPath, ['tools/host/serve.mjs'], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    let out = '';
    let err = '';
    let settled = false;
    const done = (fn, v) => { if (settled) return; settled = true; clearTimeout(timer); fn(v); };
    const timer = setTimeout(() => done(reject, new Error(`${READY_LIMIT_MS} ms 内未打出 ready 行；stderr 末段：${err.slice(-400)}`)), READY_LIMIT_MS);
    child.stdout.on('data', (d) => {
      out += d;
      const line = out.split(/\r?\n/).find((l) => l.trim().startsWith('{'));
      if (!line) return;
      try {
        const obj = JSON.parse(line);
        if (typeof obj?.ready === 'string') done(resolve, { child, ready: obj.ready });
      } catch { /* 行未完整，继续等 */ }
    });
    child.stderr.on('data', (d) => { err += d; });
    child.on('exit', (code) => done(reject, new Error(`宿主提前退出，退出码 ${code}；stderr 末段：${err.slice(-400)}`)));
  });
}

const stopChild = (child) => new Promise((resolve) => {
  if (child.exitCode !== null || child.signalCode !== null) return resolve(undefined);
  child.once('exit', () => resolve(undefined));
  child.kill();
});

// ready 行给的是 .../api/plugins/if/client/，菜单与存档路由在其上一级。
const routeOf = (ready, name) => new URL(name, new URL('../', ready)).href;

async function postJson(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, json: await res.json().catch(() => null) };
}

test('3. 宿主连发 20 个提案不崩、每个都有回应；存档、读档复演 saveDigest 逐字节一致', async () => {
  const root = testTempRoot('slim1a-host-');
  let child = null;
  try {
    const started = await startHost(root);
    child = started.child;
    const menu = routeOf(started.ready, 'menu');

    // 前提：先经真实菜单动作开局选来历，化身存在后才有可发的 act_wait 提案。
    const origin = await postJson(menu, { payload: 'act', act: 'act_choose_origin', slots: { species: 0, origin: 0, place: 0, lodge: 0 }, numbers: {} });
    assert.equal(origin.json?.result, 'ok', `前提：act_choose_origin 应 ok：${JSON.stringify(origin.json)}`);

    // 并发 20 个提案。每个都必须拿到 HTTP 响应与可解析的 JSON，result 为 ok 或世界内拒绝 rejected。
    /** @type {any[]} 成功为 {status, json}，失败为 {error}；两种形状都只用 error 与 json 读。 */
    const replies = await Promise.all(Array.from({ length: BURST }, () =>
      postJson(menu, { payload: 'act', act: 'act_wait', slots: {}, numbers: { minutes: 30 } }).catch((e) => ({ error: String(e) }))));
    const bad = replies.map((r, i) => ({ i, r })).filter(({ r }) => r.error || !RESULTS.has(r.json?.result));
    assert.deepEqual(bad.map(({ i, r }) => `#${i}: ${JSON.stringify(r).slice(0, 200)}`), [], `20 个并发提案中以下未得到 ok/rejected 回应`);
    assert.equal(child.exitCode, null, '宿主进程不应在并发提案后退出');

    // 宿主仍可服务：界面命令 view 返回 ok。
    const view = await postJson(menu, { payload: 'ui', command: 'view' });
    assert.equal(view.json?.result, 'ok', `并发后 view 应 ok：${JSON.stringify(view.json).slice(0, 200)}`);

    // 存槽 0，导出字节；清单里的 saveDigest 为存盘时的摘要。
    const saved = await postJson(menu, { payload: 'act', save: 'save', saveSlot: 0 });
    assert.equal(saved.json?.result, 'ok', `存槽 0 应 ok：${JSON.stringify(saved.json).slice(0, 200)}`);
    const exp = await fetch(routeOf(started.ready, 'save_export'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slot: 0 }) });
    assert.equal(exp.status, 200, 'save_export 应为 200');
    const buf = Buffer.from(await exp.arrayBuffer());
    const savedDigest = unpack(buf).manifest.shardDigests.state;
    assert.equal(typeof savedDigest, 'string', '清单应带 saveDigest');

    // 读档复演（产品入口，同一存档根）：复演得到的 saveDigest 须与存盘时逐字节相同。
    const load=await postJson(menu,{payload:'act',save:'load',saveSlot:0});
    assert.equal(load.json.result,'ok');
    assert.equal((await postJson(menu,{payload:'act',save:'save',saveSlot:0})).json.result,'ok');
    const again=await fetch(routeOf(started.ready,'save_export'),{method:'POST',body:JSON.stringify({slot:0})});
    const replayed=Buffer.from(await again.arrayBuffer());
    assert.equal(unpack(replayed).manifest.shardDigests.state,savedDigest);
    assert.deepEqual(replayed,buf);
  } finally {
    if (child) await stopChild(child);
    removeTempRoot(root);
  }
});
