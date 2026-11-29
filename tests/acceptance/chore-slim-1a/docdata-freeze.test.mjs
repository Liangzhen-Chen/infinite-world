// SLIM-1A 黑盒验收 ④ 世界数据深冻结：开局后 engine.docData 的任一深层对象，赋值（改已有键、加新键）要么抛 TypeError（本文件是 ESM，即严格模式），要么不生效。
// 出题方：Claude Haiku 5.5（标识 haiku-orca-test-slim-1a）。依据卷二:535（kernelApi 写口只经受控路径）、卷十二:108（见 出题.md）。
// 不写死任何键名：深层对象与键都从 docData 的实际结构遍历得到。若某次赋值真的生效，立即还原，不让本测试污染同进程其它用例。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { express } from '../../support/express.mjs';
import { init } from '../../../server-plugin/index.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

// 收集 docData 中所有深层（深度 ≥ 1）的对象与数组；seen 防环。
function deepObjectsOf(root) {
  const out = [];
  const seen = new WeakSet();
  const walk = (v, depth) => {
    if (v === null || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (depth >= 1) out.push(v);
    for (const k of Object.keys(v)) walk(v[k], depth + 1);
  };
  walk(root, 0);
  return out;
}

// 试写一次：返回 'threw:TypeError' | 'threw:<其它>' | 'no-effect' | 'took-effect'（took-effect 即违规，调用方还原）。
function probeWrite(obj, key, probe) {
  const before = obj[key];
  try {
    obj[key] = probe;
  } catch (e) {
    return e instanceof TypeError ? 'threw:TypeError' : `threw:${e && e.name}`;
  }
  return obj[key] === before ? 'no-effect' : 'took-effect';
}

test('4. 开局后 engine.docData 任一深层对象：改已有键、加新键，都抛 TypeError 或不生效（深冻结）', async () => {
  const root = testTempRoot('slim1a-freeze-');
  try {
    const g = await init(express.Router(), { saveRoot: root });
    const docData = g.engine.docData;
    assert.ok(docData && typeof docData === 'object', '前提：开局后 engine.docData 应为对象');
    const deep = deepObjectsOf(docData);
    assert.ok(deep.length > 0, '前提：docData 应有深层对象');

    const violations = [];
    const PROBE_KEY = 'slim1aProbe';
    for (const obj of deep) {
      // 改已有键：取该对象第一个原始值键（数值加一，字符串加后缀，布尔取反）。
      const key = Object.keys(obj).find((k) => ['number', 'string', 'boolean'].includes(typeof obj[k]));
      if (key !== undefined) {
        const cur = obj[key];
        const probe = typeof cur === 'number' ? cur + 1 : typeof cur === 'string' ? `${cur}#slim1a` : !cur;
        const outcome = probeWrite(obj, key, probe);
        if (outcome === 'took-effect') { violations.push(`改已有键 ${key} 生效`); obj[key] = cur; }
        else if (outcome.startsWith('threw:') && outcome !== 'threw:TypeError') violations.push(`改已有键 ${key} 抛非 TypeError：${outcome}`);
      }
      // 加新键：本探针键不应出现在冻结对象上。
      if (Object.hasOwn(obj, PROBE_KEY)) continue;
      const added = probeWrite(obj, PROBE_KEY, 1);
      if (added === 'took-effect') { violations.push(`加新键生效（${Array.isArray(obj) ? '数组' : '对象'}）`); delete obj[PROBE_KEY]; }
      else if (added.startsWith('threw:') && added !== 'threw:TypeError') violations.push(`加新键抛非 TypeError：${added}`);
    }
    assert.deepEqual(violations.slice(0, 20), [], `docData 深层对象上以下写入未被拒（共 ${violations.length} 处）`);
  } finally {
    removeTempRoot(root);
  }
});
