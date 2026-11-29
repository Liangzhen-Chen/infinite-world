// 验收：卡 chore/slim-1b-b（rx 结构化后行为不变，黑盒验收）。出题方：Claude Haiku 5.5（Orca 会员会话），标识 haiku-orca-test-slim-1b-b；未参与写码与审卡，未看写码分支 chore/slim-1b-b。
// 依据：卷二:1251（set 型字段只许作 member 的 set）、卷二:1256（参数段数由登记行 args 决定）、卷二:3429（勘误 1129b1）。
// 黑盒：真实 init（不 mock）+ 宿主真实提案 act_choose_origin（经 wire-host 的 menu 路由）。
// 取 setFields 非空的登记行（从真实装配的 owners 读，不写死命名空间名）；对每个 set 字段编 member(<词表代号>, <ns>.<字段>)，
// 编译须通过，求值时集合含该代号为真、不含为假；再编一条段数多一段的同类 RX，须被拒，错误码取实际返回，必须是已有的 RX 错误码。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from '../../support/express.mjs';
import * as plugin from '../../../server-plugin/index.mjs';
import { startHost, act } from '../../support/wire-host.mjs';
import { rxScopeOf, compileRuleRX } from '../../../server-plugin/rules/load/rx-compile.mjs';
import { evaluateRX } from '../../../server-plugin/kernel/rx.mjs';
import { testTempRoot, removeTempRoot } from '../../accept/temp-root.mjs';

// 已有的 RX 编译错误码（卷二 §4.3 登记；server-plugin/kernel/rx.mjs 现用的码）。被拒时须落在其中之一，不许出现新码。
const EXISTING_RX_CODES = new Set(['E-MOD-RX', 'E-RX-NS-UNKNOWN']);

/** @param {() => unknown} fn @returns {string} 抛出时的错误码，未抛为 'ok' */
function codeOf(fn) {
  try { fn(); return 'ok'; } catch (e) { return /** @type {any} */ (e).code || String(/** @type {any} */ (e).message); }
}

test('4 真实开局与真实提案后，set 型命名空间字段作 member 参数的 RX 能编译并求值；段数错的 RX 被拒', async (t) => {
  const root = testTempRoot('slim1bb-rx-');
  let h = null;
  t.after(async () => { if (h) await h.close(); removeTempRoot(root); });

  // 真实宿主开局，再走一步真实提案（菜单动作 act_choose_origin）。
  h = await startHost({ plugin, saveRoot: root });
  const r = await act(h.base, 'act_choose_origin', { species: 0, origin: 0, place: 0, lodge: 0 });
  assert.equal(r.json?.result, 'ok', `真实提案 act_choose_origin 未 ok：${r.text}`);

  // 同一份装配的世界数据（真实 init），取登记与词表作编译作用域。
  const world = await plugin.init(express.Router(), { saveRoot: root });
  // 装配结果按 unknown 进来，Object(...) 包一层取具体形状（只改类型标注，不改取值）。
  const engine = Object(world.engine);
  const owners = engine.docData.owners.rxNamespaces;
  const setRows = owners.filter((row) => Array.isArray(row.setFields) && row.setFields.length > 0);
  assert.ok(setRows.length > 0, '装配的登记里应至少有一行 setFields 非空的命名空间（否则本项无可测对象）');

  const family = Object.values(engine.vocab.families).find((f) => Object.keys(f?.entries ?? {}).length > 0);
  assert.ok(family, '词表应至少有一个含代号的族');
  const code = Object.keys(family.entries)[0];

  const scope = rxScopeOf({ vocab: engine.vocab, docData: engine.docData, rules: undefined });
  const compile = (/** @type {string} */ text) => compileRuleRX(scope, text, new Map(), `slim1bb:${text}`, 'E-MOD-RX');

  const checked = [];
  for (const row of setRows) {
    for (const field of row.setFields) {
      const key = `${row.ns}.${field}`;
      const text = `member(${code}, ${key})`;
      const tree = compile(text);
      assert.equal(evaluateRX(tree, {}, { [key]: [code] }), true, `${text}：集合含代号时应为真`);
      assert.equal(evaluateRX(tree, {}, { [key]: [] }), false, `${text}：集合为空时应为假`);

      const bad = `member(${code}, ${key}.extra)`;
      const got = codeOf(() => compile(bad));
      assert.ok(EXISTING_RX_CODES.has(got), `${bad}：段数错应被拒并返回已有错误码，实际为 ${got}`);
      checked.push(key);
    }
  }
  assert.ok(checked.length > 0, '至少应有一个 set 字段被实际编译求值');
});
