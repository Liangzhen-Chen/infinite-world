// FIX-0B 维度继承黑盒验收（卡「3. 维度继承」，依据卷二:562）。出题方：Claude Haiku 5.5（haiku-orca-test-fix-0b）。
// 真实数据测不到，原因（已逐项核对 origin/master）：组织表的继承字段 charter、covert、tenure 在规则代码里无读者，
// 经公开入口（world.views、菜单、导出包）都读不到；termination 走 classRowsOf 已认 extends，与 dim() 无关；
// genesisFunds、seat、orgKind 在现行数据里都由行自己写，没有靠 extends 继承。
// 故本条只在临时副本（copyRepo，只改副本，不改仓库）里给一个类别行写 genesisFunds，再经公开入口 world.views.accountsOf 读 extends 它的组织行。
// 组织行与类别行都从数据里找，不写死行 id（org_realm_main 不作特判）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { express } from '../../support/express.mjs';
import { copyRepo } from '../../support/wire-host.mjs';
import { removeTempRoot, writeUnderTempRoot } from '../../accept/temp-root.mjs';

const ROOT_PATH = fileURLToPath(new URL('../../../', import.meta.url));
const ORG_REL = 'world/ontology/dimensions/org.json';
const LEDGER_REL = 'world/rules/tables/economy/ledger.json';
const loadJson = (/** @type {string} */ p) => JSON.parse(readFileSync(p, 'utf8'));

const ORG = loadJson(join(ROOT_PATH, ORG_REL));
const FUNDS = loadJson(join(ROOT_PATH, LEDGER_REL)).rows.find((r) => r.key === 'orgEndowment').value.fundsDimension;
const ROWS = ORG.rows;
const CLASSES = ORG.classes ?? {};

// 组织行：extends 一个类别行、自己不写公库维度、且该类别行也不写公库维度（找到时让继承值只能来自类别行）。
const inheritor = Object.keys(ROWS).find((k) => typeof ROWS[k].extends === 'string' && ROWS[k][FUNDS] === undefined
  && Object.hasOwn(CLASSES, ROWS[k].extends) && CLASSES[ROWS[k].extends][FUNDS] === undefined);
// 资源种类：取数据里任一组织行写的公库资源（不写死资源 id）。
const ownFunds = Object.values(ROWS).find((r) => r[FUNDS] !== undefined && Object.keys(r[FUNDS]).length > 0);
const RES = ownFunds ? Object.keys(ownFunds[FUNDS]).sort()[0] : undefined;
const AMOUNT = 77;

test('3a. 前提：数据里有一个组织行靠 extends 继承公库维度（自己不写，类别行写）', () => {
  assert.ok(inheritor, `前提：组织表应有 extends 类别行且自身不写 ${FUNDS} 的行（类别行也不写）`);
  assert.ok(RES, '前提：组织表应有写了公库的组织行，以取资源种类');
});

test('3b. 类别行写了公库维度时，extends 它的组织行经公开入口 accountsOf 读到继承的公库（副本数据）', async (t) => {
  const { root, repo } = copyRepo();
  t.after(() => removeTempRoot(root));
  // 只改副本：给组织行所 extends 的类别行写公库维度。
  const cls = ROWS[inheritor].extends;
  const doc = loadJson(join(repo, ORG_REL));
  doc.classes[cls][FUNDS] = { [RES]: AMOUNT };
  writeUnderTempRoot(repo, ORG_REL, JSON.stringify(doc, null, 1));

  const mod = await import(pathToFileURL(join(repo, 'server-plugin', 'index.mjs')).href);
  const world = await mod.init(express.Router(), { saveRoot: root });
  const accounts = world.views.accountsOf(inheritor);
  const sum = accounts.filter((a) => a.resource === RES).reduce((s, a) => s + a.balance, 0n);
  assert.equal(sum, BigInt(AMOUNT), `组织 ${inheritor} 应读到继承自 ${cls} 的 ${FUNDS}.${RES} = ${AMOUNT}，实得 ${sum}`);
});
