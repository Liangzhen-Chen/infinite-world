// 线 8（12-06 盲审 Q2-1）真局长跑：默认世界零注水、只推进时间，跑过旧版约 130 天的存档字串墙（默认 140 天，LONGRUN_DAYS 可改，本机只许小天数试跑）。
// 不在 CI 的测试范围（tests/kernel、tests/acceptance 之外），只在云机单独跑：node --test tests/longrun/real-140d.test.mjs
// 看：每天推进成功、账天天守恒；内存里的日志条目不超过窗口加两天的量，存档里日志一侧的体积有上界（状态与快照随 state 长期表涨，另列）；每 35 天与最后存档、读档复演 saveDigest 一致；最后经真路由导出再导入，导入的存档复演摘要一致。
// 逐日打印条目数、窗口起点、堆用量与存档片总量，供与旧版对照（旧版约 3.45 MB/天线性增长）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { express } from '../support/express.mjs';
import { testTempRoot, removeTempRoot } from '../accept/temp-root.mjs';
import { saveSlot, loadSlot, replay_apply } from '../../server-plugin/index.mjs';
import { conservationCheck } from '../../server-plugin/rules/economy/ledger-check.mjs';
import { shardDigestsOf, slotPaths } from '../../server-plugin/kernel/save.mjs';
import { useReportSink } from '../../server-plugin/kernel/errors.mjs';
import { openWorld } from '../support/alive1-world.mjs';

const DAYS = Number(process.env.LONGRUN_DAYS ?? 140);
const SAVE_EVERY = 35;
const ROOT = testTempRoot('longrun-140d-');
after(() => removeTempRoot(ROOT));

/** 存档引用的片总字节数。 @param {any} engine @param {any} m */
const savedBytes = (engine, m) => [...new Set(shardDigestsOf(m))].reduce((n, d) => n + statSync(slotPaths(engine, m.slot).shard(d)).size, 0);
/** 存档里日志一侧的字节数：窗口内段正文、各段输入片、日志与输入尾段、清单。状态与快照另计（它们随 state 自身的长期表涨，不归日志）。 @param {any} engine @param {any} m */
function logBytes(engine, m) {
  const P = slotPaths(engine, m.slot);
  const ds = [m.shardDigests.doc_log, m.shardDigests.doc_input, ...m.logSegments.flatMap((/** @type {any} */ s) => [...(s.kept ? [s.digest] : []), ...(s.inputs === null ? [] : [s.inputs])])];
  return [...new Set(ds)].reduce((n, d) => n + statSync(P.shard(d)).size, 0) + statSync(P.current).size;
}

test(`真局 ${DAYS} 天：日志窗口封顶、存档有上界，存读复演与导出导入摘要一致`, { timeout: 6 * 60 * 60 * 1000 }, async (t) => {
  assert.ok(Number.isInteger(DAYS) && DAYS > 0);
  const { g } = await openWorld(ROOT);
  const window = Number(g.engine.saveLayout.logWindowEntries);
  let maxDay = 0;
  let maxEntries = 0;
  let maxLogBytes = 0;
  const prev = useReportSink(() => {});
  try {
    for (let day = 1; day <= DAYS; day += 1) {
      const before = g.logBook.base + g.logBook.entries.length;
      assert.equal(g.advance(1440).ok, true, `第 ${day} 天`);
      assert.deepEqual(conservationCheck(g.engine, g.state), [], `第 ${day} 天守恒`);
      const end = g.logBook.base + g.logBook.entries.length;
      maxDay = Math.max(maxDay, end - before);
      maxEntries = Math.max(maxEntries, g.logBook.entries.length);
      const heap = Math.round(process.memoryUsage().heapUsed / 1e6);
      let line = `day ${day}: log ${end} (+${end - before}) window ${g.logBook.entries.length} base ${g.logBook.base} inputs ${g.logBook.inputs.length} segments ${g.logBook.segments.length} heapMB ${heap}`;
      if (day % SAVE_EVERY === 0 || day === DAYS) {
        const m = saveSlot(g, 0);
        const back = /** @type {any} */ (replay_apply(loadSlot(m, { saveRoot: ROOT })));
        assert.equal(back.saveDigest, m.saveDigest, `第 ${day} 天存读复演`);
        const log = logBytes(g.engine, m);
        maxLogBytes = Math.max(maxLogBytes, log);
        line += ` | saved ${Math.round(savedBytes(g.engine, m) / 1e6)} MB (log ${Math.round(log / 1e6)} MB, state+snapshots+data ${Math.round((savedBytes(g.engine, m) - log) / 1e6)} MB), replay ok`;
      }
      t.diagnostic(line);
    }
  } finally { useReportSink(prev); }
  assert.ok(maxEntries <= window + 2 * maxDay, `内存里的日志条目最多 ${maxEntries}，窗口 ${window}、单日最多 ${maxDay}`);
  // 日志一侧的存档体积有上界：窗口加两天的条目、每条按 1 KB 计（实测约 0.25 KB），另给清单与输入片 8 MB 余量；与天数无关。
  assert.ok(maxLogBytes < (window + 2 * maxDay) * 1024 + 8 * 1024 * 1024, `存档日志一侧最多 ${maxLogBytes} 字节`);

  // 经真路由导出再导入另一个槽，读档复演摘要一致。
  const app = express();
  const router = express.Router();
  const host = /** @type {any} */ (await (await import('../../server-plugin/index.mjs')).init(router, { saveRoot: ROOT }));
  app.use(router);
  const server = /** @type {any} */ (await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); }));
  try {
    const url = (/** @type {string} */ route) => `http://127.0.0.1:${server.address().port}/${route}`;
    const exported = Buffer.from(await (await fetch(url('save_export'), { method: 'POST', body: JSON.stringify({ slot: 0 }) })).arrayBuffer());
    t.diagnostic(`export ${Math.round(exported.length / 1e6)} MB`);
    const reply = JSON.parse(await (await fetch(url('save_import'), { method: 'POST', body: JSON.stringify({ slot: 1, bytes: exported.toString('base64') }) })).text());
    assert.equal(reply.save?.slot, 1, JSON.stringify(reply));
    const m0 = saveSlot(g, 0);
    const imported = /** @type {any} */ (replay_apply(loadSlot({ slot: 1 }, { saveRoot: ROOT })));
    assert.equal(imported.saveDigest, m0.saveDigest);
    void host;
  } finally { await new Promise((r) => server.close(r)); }
});
