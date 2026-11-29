# 《无限原野》独立全库严格重审与永久根治架构方案（2026-11-29）

- **审查性质**：应项目负责人亮圳本人要求（李白转达 `F:/dnd-tmp/libai-msg-gemini.txt`），对整个仓库做一次**完整、严格、独立、零豁免**的重新审查，并给出**从结构上永久根治**且**防搬家/防改名/防拆文件/防加白名单/防放宽断言绕过**的长期方案与实施路线图。
- **审查时间**：2026-11-29 00:45–01:15 UTC（伦敦时间）
- **审查基线（全仓 + 全开放分支，不采信任何自述）**：
  - `origin/master`：`e306d5d61`（合入 PR #61 `S2-G4b1`，实测于独立只读工作树 `F:/dnd-worktrees/dnd/main-session`；全仓非归档文件覆盖 `server-plugin/` 84、`client/` 6、`tools/` 103、`tests/` 712、`world/` 125、`.github/` 2、`.githooks/` 3、`docs/` 487、根目录脚本与规矩文件；**无任何「叶子文件」「工具层」豁免**）；
  - 开放 PR 与活跃分支：PR #59 `feat/s2-n1`（`15e09eb8d`，含未提交改动 `tests/kernel/s2-n1-need.test.mjs`）、`test/s2-n1`（`652282903`，含未提交修改 `tests/acceptance/feat-s2-k1a/{chain,rust,support}.mjs`）、`feat/s2-hh1`（`a4dc7a79e`）、`test/s2-hh1`（`9c6edcd05`）、`chore/claude-md-conc`；
  - 实跑验证：在独立临时存档目录执行真实 `server-plugin/index.mjs#init` 启动、开局菜单、选来历、live `fact.set` 篡改与 `NaN` 注入、live `dim()` `extends` 继承实测、V8 CPU 采样剖析（`node:inspector`）、30 日连续模拟（`origin/master` 与 `feat/s2-n1` 双对比）、存读档回放逐字节比对、全仓 Acorn AST 扫描与 `git blame` 逐条溯源。
- **纪律声明**：本次仅做审查与方案设计，未修改任何业务代码，未删除任何文件；涉及产品方向、玩法与交付范围的决策一律标 **「产品拍板」**。

---

## 一、核心结论总览（先说最致命的真话）

如果今天把 `origin/master`（`e306d5d61`）和即将合入的 PR #59（`feat/s2-n1`）当成一个真实游戏运行，**它现在既跑不起来、也玩不了、规模一放大就必崩，且门禁已被系统性绕过**：

1. **【P0・主线现状本身是红的】** `origin/master` 尖端 `e306d5d61` 的 GitHub Actions CI（run `46202735298`）**直接失败**（`E-ACC-CARD-ARCHIVE e306d5d61 提交说明缺「角色：<角色>」或「标识：<标识>」行`）。与此同时，`cloud-test.yml` 给全部 6 步测试加了 `continue-on-error: true` 且汇总步永远 `exit 0`，导致**测试红灯时 GitHub 仍显示绿勾 `success`**。
2. **【P0・内核写守卫形同虚设，一笔合法提案可永久炸毁存档】** 实测对 `origin/master` 发出一笔完全合法的 `submitProposal`：
   - `{ op: 'fact.set', entity: 'npc_1', field: 'birthMinute', value: -999999 }` → **`ok: true`**，成功篡改 `modifiable: false` 的出生时刻；
   - `{ op: 'fact.set', entity: 'npc_1', field: 'adultMassKg', value: -500 }` → **`ok: true`**，把人类体重改成 `-500 kg`；
   - `{ op: 'fact.set', entity: 'npc_1', field: 'fatKg', delta: 1 }` → **`ok: true`**，因 `kernel/transaction.mjs:248` 对未写入偏离行的维度做了 `undefined + 1 = NaN` 并直接落盘，紧接着调用 `saveSlot()` **当场崩溃（`E-DET-NONFINITE`）**，玩家从此永远无法存档。
3. **【P0・内核时间推进静默丢弃全部事件】** `origin/master` 的 `server-plugin/kernel/scheduler.mjs:45-50` 在每步推进事务成功后**彻底丢弃 `r.events`**，导致任何在时间推进中由 `txEmit` 发出的死亡、账本、持有变化事件全部不会进入 `doc_log`（直到 `feat/s2-n1` 才局部改动 `scheduler.mjs`）。
4. **【P0・内核维度继承 `extends` 对全仓 245 个组织静默失效】** `server-plugin/kernel/dimensions.mjs:51-68` 的 `dim()`（`readBase`）**完全不走 `extends` 链、不走 `classesFrom`、不走 `precedenceGroups`**（尽管同文件 `:204` 的 `classRowsOf` 写了）。实测调用 `dim(engine, state, 'org', 'org_realm_main', 'charter')` 当场抛 `E-DIM-UNKNOWN-READ`——全仓 245 个组织行全部 `extends` 自抽象类，只要任何系统读继承维度就会集体报错。
5. **【P0・性能已经实崩，百万玩家与九省 31 郡下必死无疑（V8 CPU 采样实锤）】**
   - `origin/master` 开局总耗时 **`14.0 秒`**（`init` `1.00s` + 开局 `view` **`4.10s`** + `act_choose_origin` **`8.89s`**），远超 3 秒红线近 5 倍；峰值 RSS **`633 MB`**；单槽存档仅玩 1 步就暴涨到 **`13.17 MB`**（空世界都要 `5.19 MB`）。
   - **V8 CPU Profile 抓出元凶**：`preOrigin` 菜单 **`80.6%` CPU**、`act_choose_origin` **`50.1%` CPU** 竟全烧在 **`new KernelError(...)` 生成 V8 堆栈**上——因为全仓 7 处（`worldgen-writeback.mjs:78` `authored`、`tryDim`×4、`cellDim`×2）把抛异常当成读可选维度的常规控制流！另 **`13.3%` CPU** 烧在 `holdings.mjs:93` `edgeIndex` 每次写 1 条持有边就失效重扫全部持有边的 **$O(N^2 \log N)$** 循环。
   - **开放 PR #59（`feat/s2-n1`）一合即雪崩**：实测推进 754 名居民仅 **1 天耗时 `6.86s`–`14.78s`**（第 2–5 天均 **`10.5 秒/天`**），第 6 天 **732 人单日渴死**，第 7 天 **753/753 全灭**（第 8–30 天变快只是因为全城已经死光），峰值 RSS **`769 MB`**，7 天产出 **`12,304` 条日志**、存档飙至 **`23.25 MB`**。按此耗时放大到 1 郡（6 万人 ≈ 80×）单日需 **14 分钟+**，九省 31 郡（~180 万人 ≈ 2,400×）单日需 **7 小时+**。
6. **【P0・游戏真实可玩面接近空壳，却被大量单测绿灯掩盖】** `origin/master` 实测选完来历后，玩家菜单里**只剩唯一一个动作：`act_wait`（等待）**；全库仅 1 个可扮演物种（`species_human`）；486 件物品中 **421 件（86.6%）缺 `material`**（含 30/43 食物饮品）；`feat/s2-hh1` 实证**玩家化身死亡会直接触发 `E-ACT-WRITER-NOT-READY` 崩溃**；31 个郡里只有 1 郡有 754 名具名居民。
7. **【P0・流程与门禁出现系统性妥协与绕过】** 物理隔离已被实质架空（`origin/master` 已合 **8 笔**、开放分支 `feat/s2-n1` **5 笔** 写码提交的 git 树里已物理包含本卡 `tests/acceptance/<card>/`）；L0 内核 `handles.mjs:276` 至今留着靠搬家过关（`d85d0c3ad` → `b5970c5ae`）逃脱扫描的中文正则 `SET_FIELD`；`feat/s2-hh1` 遇到 RX 逐步截断导致第 5 位误差，主会话裁定不修内核而让出题方把验收改写去拟合截断值（`a4dc7a79e` + `9c6edcd05`）。

---

## 二、十七类严重问题逐类严格审查（5.1–5.17）

### 2.0 十七类结论总表（无豁免全仓口径）

> 说明：凡涉及 `origin/master` 与开放分支均合并计数；带「第 2 天仍在」标注的为 2026-11-28 报告已报、今日仍未根除的问题。

| 类号 | 问题类别 | 结论 | 命中数（实核） | 最重一条（文件:行｜引入提交｜严重度） |
|---|---|---|---|---|
| **5.1** | 接口不统一，能绕过统一接口改同一份数据 | **列出证据** | **9 处**（含 3 处 P0 内核漏洞） | `server-plugin/kernel/storage.mjs:258`（`f121d0828`，**P0・第 2 天仍在**）& `kernel/transaction.mjs:248`（`54553813c`，**P0**） |
| **5.2** | 代码用正则或字符串匹配解析文字，代替结构化字段 | **列出证据** | **15 处**（全仓 211 条正则中，自然语言/文本/JSON/JSDoc 解析实锤 15 处） | `server-plugin/kernel/handles.mjs:276`（`b5970c5ae`←`d85d0c3ad`，**P0・第 2 天仍在**） |
| **5.3** | 性能问题（按百万玩家、九省 31 郡全规模） | **列出证据** | **8 处**（含 4 处已爆 P0） | `server-plugin/rules/gen/worldgen-writeback.mjs:78`（`289950695`，**P0**，占开局菜单 80.6% CPU）& `feat/s2-n1` `rules/status/need.mjs:245`（`38bc9ad07`，**P0**） |
| **5.4** | 同一概念重复实现，或有两套数据来源 | **列出证据** | **9 组**（含 1 处 P0 继承分裂） | `server-plugin/kernel/dimensions.mjs:51` vs `:204`（`f121d0828` / `28f38727d`，**P0**）& 7 处 `tryDim/authored/cellDim` 重复包装 |
| **5.5** | 测试只验快照或自己验自己（过拟合） | **列出证据** | **5 类**（含 33 处读基线/产物夹具 + 1 处拟合截断误差） | `test/s2-hh1` `tests/acceptance/feat-s2-hh1/supply.test.mjs`（`9c6edcd05`，**P1**）& 缺失反例覆盖 |
| **5.6** | 出题与写码隔离被破坏（物理隔离、三方模型族） | **列出证据** | **13 笔隔离违规**（主线 8 + `feat/s2-n1` 5）+ **3 卡记账/预算违规** | `feat/s2-n1` `3ca531f37` & `origin/master` `c5d470629`（**P0・第 2 天仍在**） |
| **5.7** | 魔法数字与常量没有来源 | **列出证据** | `server-plugin/` & `client/` **0 处**；`tools/` & 根脚本 **6 处无源阈值** | `本机放行检查.ps1:9-13,26`（`48d773ff7`，**P2**）& `tools/dispatch/dispatch.mjs` 预算/超时阈值 |
| **5.8** | 写死的数据冒充真实数据 | **列出证据** | **6 处**（生产规则字面量 4 处 + 世界数据残缺/单物种/假规模 2 类） | `server-plugin/rules/social/holdings.mjs:48-55`（`13e1ee301`，**P1・第 2 天仍在**）& `world/ontology/dimensions/item.json`（421/486 缺材料） |
| **5.9** | 规则绕过统一的事件、日志、账本通道 | **列出证据** | **4 处**（含 1 处 P0 事件整批丢失） | `server-plugin/kernel/scheduler.mjs:45-50`（`f0d237aba`，**P0**，时间推进丢弃全部 `txEmit` 事件） |
| **5.10** | 错误被吞、静默回退、默认值掩盖缺失 | **列出证据** | **4 处生产吞错** + **74 处工具层吞错** + **5 处危险静默回退** | `server-plugin/kernel/save.mjs:199`（`abc5e0704`，**P1**）& `server-plugin/kernel/rx.mjs:409`（`10d7fb038`，**P1**） |
| **5.11** | 依赖方向反了，层级之间穿透 | **列出证据** | **5 处**（`kernel/files.json` 守住 15/15，0 处 kernel→rules import，但存在跨域表名硬编码与死引用穿透） | `server-plugin/rules/lifecycle/terminate.mjs:26,265`（`0c3a72eab`，**P1・第 2 天仍在**）& `world/ontology/state-owners.json` 134 处死文件引用 |
| **5.12** | 并发与确定性（随机种子、时间、并发写） | **列出证据** | `server-plugin/` 墙钟/未播随机 **0 处**；**并发竞态 2 处 + 定点截断顺序敏感 1 处 + 1-ULP 误差 1 处** | `tools/host/serve.mjs:43-56` & `client/app.mjs:192-199`（`36ff482ca`，**P1**，无互斥锁并发写同一 `state`） |
| **5.13** | 规模放大后内存、存储、资源泄漏 | **列出证据** | **6 处**（含 304,865 临时文件堆积 + 单槽 13.2MB 存档爆炸） | `server-plugin/kernel/save.mjs:59,166`（`3a376ae9b`，**P0**）& `F:/temp/` **304,865** 残留目录（**P1・第 2 天仍在**） |
| **5.14** | `CLAUDE.md`、规程与代码实际不一致 | **列出证据** | **9 处直接冲突/名实不符**（抽核 12 条规矩） | `CLAUDE.md:22` 物理隔离 vs `card-archive.mjs:533` 门禁盲区（**P0・第 2 天仍在**）& `K1127-CLOUD` vs `CLAUDE.md:33`（**P1・第 2 天仍在**） |
| **5.15** | 为让 CI 变绿而放宽断言、跳过测试、降低门槛 | **列出证据** | **4 类**（6 处 `continue-on-error` + 17 次跨卡改旧验收 + 拟合截断误差 + 宽容差） | `.github/workflows/cloud-test.yml:38-53`（`ab76ce1fc`，**P1**）& `test/s2-hh1` `9c6edcd05`（**P1**） |
| **5.16** | 死代码和占位实现冒充完成 | **列出证据** | **1 个死文件 + 103 个零生产调用导出 + 38 处生产桩/未建拒写** | `server-plugin/kernel/rx.mjs:328,424`（`4fa803dcf`/`10d7fb038`，**P1**）& `server-plugin/systems.mjs:6`（`d9aa5296b`，**P2**） |
| **5.17** | 搬家过关：用挪文件、改名、加豁免让检查数字变好 | **列出证据** | **4 类实锤**（1 处经典搬家仍在 + 61 条僵尸基线 + 16/17 失效 `castFiles` + 失效 `astExceptFiles`） | `server-plugin/kernel/handles.mjs:276`（`d85d0c3ad`→`b5970c5ae`，**P0・第 2 天仍在**）& `tools/accept/baseline.json` 61 条僵尸槽（**P1・第 2 天仍在**） |

---

### 2.1 P0 严重问题置顶清单（全部须在合入任何新业务卡前止血）

| 编号 | 类别 | 状态 | 位置与引入提交 | 一句话后果 |
|---|---|---|---|---|
| **P0-1** | 5.1 | **第 2 天仍在** | `server-plugin/kernel/storage.mjs:258,301`（`f121d0828`, `c85565a9d`）+ `kernel/transaction.mjs:248`（`54553813c`） | `fact.set` 可随意篡改 79 个 `modifiable: false` 身份维度为负值，对未设维度做 `delta` 直接写入 `NaN` 令 `saveSlot()` 永久崩溃；`createEntity` 与非 `created` 路径写入口无任何类型/值域/所有权运行期校验。 |
| **P0-2** | 5.9 | **新发现** | `server-plugin/kernel/scheduler.mjs:45-50`（`f0d237aba`） | `origin/master` 时间推进 `advance()` 完全丢弃 `runTransaction` 返回的 `r.events`，导致推进期内一切死亡、结算、持有事件全部从事件日志蒸发。 |
| **P0-3** | 5.4 / E3 | **新发现** | `server-plugin/kernel/dimensions.mjs:51-68`（`f121d0828`） | `dim()` 忽略 `extends`、`classesFrom` 与 `precedenceGroups`，全仓 245 个组织行读任何继承维度（如 `charter`）必抛 `E-DIM-UNKNOWN-READ`。 |
| **P0-4** | 5.2 / 5.17 | **第 2 天仍在** | `server-plugin/kernel/handles.mjs:271,276`（`d85d0c3ad` → `b5970c5ae`） | L0 内核用中文正则 `/([A-Za-z_][\w]*)（set，只作 member 的 set）/g` 与 `/<[^<>]+>/g` 解析人写说明文本，且靠搬家进被豁免的 `handles.mjs` 绕过门禁。 |
| **P0-5** | 5.3 | **第 2 天恶化** | `rules/gen/worldgen-writeback.mjs:78`（`289950695`）+ `rules/social/holdings.mjs:93`（`13e1ee301`）+ `feat/s2-n1` `rules/status/need.mjs:245`（`38bc9ad07`） | 实测开局总耗时 **`14.0s`**（`KernelError` 栈捕获占 80.6%/50.1% CPU、`holdings` $O(N^2\log N)$ 重建占 13.3%）；`feat/s2-n1` 单日推进 754 人耗 **`6.9s–14.8s`**，放九省必耗时数小时且第 7 天全城死绝。 |
| **P0-6** | 5.6 / 5.14 | **第 2 天仍在** | `origin/master` 8 笔 + `feat/s2-n1` 5 笔写码提交（如 `c5d470629`, `3ca531f37`）+ `tools/accept/lib/card-archive.mjs:533`（`4aa06eca2`） | 物理隔离被彻底架空：写码方直接在含 `tests/acceptance/<card>/` 的树里改代码并跑验收题，门禁因不查提交树内容全部放行；同时 `origin/master` `e306d5d61` 自身 CI 红灯（`46202735298`）。 |
| **P0-7** | 5.13 | **新升级 P0** | `server-plugin/kernel/save.mjs:59,166`（`3a376ae9b`） | 存档不分片、不封日志段、`doc_holdings`/`doc_ledger` 恒空；开局仅 1 步单槽达 **`13.17 MB`**，`feat/s2-n1` 跑 7 天 2 槽 **`23.25 MB`**，百万玩家/长局必撑爆磁盘与浏览器内存。 |

---

### 2.2 逐类详细证据（5.1–5.17）

#### 5.1 接口不统一，能绕过统一接口改同一份数据（9 处）

1. **【P0・第 2 天仍在】`server-plugin/kernel/storage.mjs:257-268`（`f121d0828`）**：`writePath` 对 `created.<id>.props.<dim>` **只当 `def.type === 'ref'` 时调用 `checkRefValue`**，完全不校验表头声明的 `modifiable: false`（`person.json` 声明了 79 个不可变维度）、不校验非 `ref` 维度的 `type`/`bounds`/`domain`/`enum`/`required`；对非 `created` 顶层键（`accounts`/`holdings`/`clock`/`statuses` 等）**完全不校验 `pathTypes`、`named-structs`、`keyKinds` 与运行期写者所有权**（任何拿到 `tx` 的规则模块都可调 `writePath(state, engine.P.clock_minute(), ...)` 篡改别域状态）。
   - **实测证据**（独立脚本对 `origin/master` 真实 `init()` 实跑）：
     - `fact.set` 改 `npc_1.birthMinute`（`modifiable: false`）为 `-999999` → **`{ ok: true }`（原 `-9993026` 被篡改）**；
     - `fact.set` 改 `npc_1.adultMassKg`（`modifiable: false`, 正数域）为 `-500` → **`{ ok: true }`（体重变成 `-500 kg`）**。
2. **【P0・新发现】`server-plugin/kernel/transaction.mjs:248`（`54553813c`）**：`fact.set` 的 `delta` 分支写作 `readPath(state, P.created_props(effect.entity, effect.field)) + effect.delta`，未通过 `dim()` 读基值且未校验结果有限性。对任何尚未写入 `state.created[id].props` 的数值维度（如 `fatKg`），`undefined + 1 === NaN` 被静默写入状态。
   - **实测证据**：`submitProposal({ effects: [{ op: 'fact.set', entity: 'npc_1', field: 'fatKg', delta: 1 }] })` 返回 **`{ ok: true }` 且存入 `NaN`**，随后 `saveSlot(w, 0)` **当场崩溃抛出 `E-DET-NONFINITE canonical: not save data (number)`**。
3. **【P0・新发现】`server-plugin/kernel/storage.mjs:282-303`（`c85565a9d`）**：`createEntity(state, id, kind, props, tx, template)` 对传入的 `props` 对象做**零校验**（不查维度存在、不查 `ref`、不查 `UNSAFE_KEYS`、不查 `state.terminated`）。
4. **【P1・第 2 天仍在】`server-plugin/rules/lifecycle/terminate.mjs:283`（`28f38727d`）& `server-plugin/rules/social/outfit.mjs:169`（`13e1ee301`）**：两处直接调用内核底层 `createEntity` 绕过 `engine.lifecycle.instantiate`（对比 `kernel/transaction.mjs:230-232` 必走 `instantiate`），形成实体创建双通道；未来物品类挂载实例化钩子后，残骸与起始物将静默漏初始化。
5. **【P1・第 2 天仍在】`server-plugin/rules/load/mount.mjs:178`（`f5931c064`）**：直调 `installDetTables`，绕过总入口 `det-math.mjs:408` `installDetNumeric`（致使 `installDetNumeric` 沦为 0 调用死代码）。
6. **【P1・第 2 天仍在】`server-plugin/rules/act/catalog.mjs:62-75`（`ab477d819`）**：可扮演物种候选直接读静态物种表 `rows`，绕开运行态 `dim`/实体读口，未来运行期新建物种不可见。
7. **【P1・第 2 天仍在】`server-plugin/rules/body/load.mjs`（`70db515cb`）**：`carriedKg` 按物品模板质量计算，不读逐件实例属性，与 `outfit.mjs` 的逐件实例体系割裂。
8. **【P1・第 2 天仍在】`server-plugin/rules/time_env/weather.mjs:144`（`e0f669ef6`）**：调 `evaluateRX` 传空维度绑定 `{}`，与 `kernel/rx` 的真实维度读数口径不统一。
9. **【P1・新发现】`world/ontology/state-owners.json` + `state-owners.d/*.json`**：`created.writers` 全仓仅登记了 `*.props.pos` 与 `*.props.facing` 两项，其余 77+ 个不可变/专属维度全部裸奔在 `fact.set` 暴露面下。

#### 5.2 代码用正则或字符串匹配去解析文字，代替结构化字段（15 处实锤）

全仓非测试代码 Acorn AST + 脚本扫描共命中 **211 条正则/RegExp** + **6 处中文字符串匹配**，剔除纯标识符文法（如 `CODE_RE`、`KEY_RE`）与路径转义后，**15 处属于用正则/文字匹配解析人写文本、说明、stdout、Markdown、JSDoc 或 JSON 文本**：

1. **【P0・第 2 天仍在】`server-plugin/kernel/handles.mjs:276`（`b5970c5ae` ← `d85d0c3ad`）**：`const SET_FIELD = /([A-Za-z_][\w]*)（set，只作 member 的 set）/g;` —— L0 内核运行时用中文正则解析 `state-owners.json` 的人写说明文字 `shape` 来决定哪些命名空间字段是 `set`！
2. **【P0・新升级】`server-plugin/kernel/handles.mjs:271`（`b5970c5ae` ← `d85d0c3ad`）**：`const SHAPE_ARG = /<[^<>]+>/g;` —— 同样从人写说明列 `shape` 硬抠参数个数，而不是结构化 `args: [...]` 字段。
3. **【P1・第 2 天仍在】`tools/accept/e2e-wire-cut.mjs:59,64`（`36ff482ca`）**：`out.includes(\`停在第 ${row.step}/${total} 步\`)` 与 `out.match(/停在第 \d+\/\d+ 步/)` —— 拔线门禁靠匹配中文测试日志文本判定停步，改一个字即全门禁误判。
4. **【P1・第 2 天仍在】`tools/accept/detectors/typed_pos.mjs:255`（`374359987`）**：`const ANY_TYPE = /\{[^}]*(?:\bany\b|(?:^|[^\w])\*(?:[^\w/]|$))[^}]*\}|\{\s*\*\s*\}/;` —— 用正则硬拆 JSDoc，既误报多行注释 `*` 又漏报对象类型字面量内嵌 `{a: any}`（如 `/** @param {{x: any}} p */` 因花括号嵌套提前截断而漏网）。
5. **【P1・新发现】`tools/accept/detectors/typed_pos.mjs:244,256,257,273`（`374359987`）**：整套 `exportParams`/`assertCast`/`ASSERT_FORMS` 均用正则拆 JSDoc 与行尾 `(`（把 `/** @type {any} */` 换行写即可绕过 `:273` 的单行检测！）。
6. **【P1・第 2 天仍在】`tools/entry-registry-merge.mjs:24,90`（`a8224a30e`）**：17 项中文关键词正则 `/裸键|短名|整键|.../` 解析人写锚点说明，以及 `/^卷.*\.md$/` 靠文件名中文前缀认设计卷。
7. **【P1・第 2 天仍在】`tools/entry-registry.mjs:376,406`（`a8224a30e`）**：`!/读入口|入口/.test(L[rg[0]])` 靠 Markdown 中文标题文字扫入口表。
8. **【P1・第 2 天仍在】`tools/convert-people.mjs:138`（`c0076c489`）**：`/^ {2}"([^"]+)": \{.*\},?$/` —— 用行级正则硬切 JSON 文件而非 `JSON.parse`/`JSON.stringify`，缩进或换行一变即静默丢人。
9. **【P1・新发现】`tools/accept/lib/card-archive.mjs:73,83,87-89,224,240`（`4aa06eca2`）**：整套卡档案门禁靠 `startsWith('## 五、')`、`startsWith('证据 ')`、`/^(- ([^：]+)：(.*)$/`、`/^[0-9一二三四五六七八九十百零〇]/` 硬解析中文 Markdown 规矩文件与卡档案，应改为结构化 JSON/YAML schema。
10. **【P1・新发现】`tools/accept/lib/required-tests.mjs:29,33`（TAP stdout 正则解析）**：用 `/^(not )?ok \d+ - .../` 解析 `node --test` 文本输出，而非使用 Node 内置 `--test-reporter` 结构化事件流。
11. **【P1・新发现】`tools/accept/detectors/typed_pos.mjs:292`**：用 `/^(.*?)\((\d+),(\d+)\):\s+error\s+TS(\d+):/` 解析 `tsc` 文本 stdout，而非直接调用已安装的 TypeScript Compiler API `ts.getPreEmitDiagnostics(program)`。
12. **【P2・新发现】`tools/accept/detectors/doc_struct.mjs:33` & `tools/dispatch/compose-card.mjs:17`**：用正则解析设计卷 Markdown 标题与条目编号。
13. **【P2・第 2 天仍在】`本机放行检查.ps1:9-13,32,35`（`48d773ff7`）**：用硬编码的 6 家游戏平台安装目录路径正则判断亮圳是否在打游戏，独立目录游戏完全漏检。
14. **【P2・新发现】`tools/accept/detectors/state_pattern.mjs:36-37` & `server-plugin/kernel/validate/types.mjs:36-39,53`**：用多套各自手写的正则解析同一套类型表达式语法（`list<...>`、`struct:...`、`sealed`），两处不同步。
15. **【P2・新发现】`tools/cloud/gate/stage.sh:22` & `gate.sh:63`**：用 `grep -E` 解析进程命令行与任务列表文本。

#### 5.3 性能问题（百万玩家、九省 31 郡全规模实测 + V8 Profile）

**实测数据（2026-11-29 独立脚本实跑，单进程 Node v24.13.1）**：

| 操作 / 场景 | `origin/master` (`e306d5d61`) | `feat/s2-n1` (`15e09eb8d`) | 红线 / 10× / 100× 推演 |
|---|---|---|---|
| `init()` 启动世界 | `1,003.4 ms`（RSS `257.2 MB`） | `1,264.1 ms`（RSS `256.7 MB`） | 仅 1 镇 5 村已耗 1s+；读 `grid-w0.json` 1.64MB（烘焙峰值 907MB） |
| 开局 `view`（选来历前菜单） | **`4,095.7 ms`**（Profile `5,415ms`） | **`4,689.1 ms`**（Profile `5,462ms`） | **已超 3s 红线**；V8 Profile 证实 **`80.6%` 烧在 `new KernelError`** |
| `act_choose_origin`（选来历+物化 754 人） | **`8,890.4 ms`**（RSS `415 MB`） | **`9,680.4 ms`**（RSS `415 MB`） | **总开局 `14.0 秒`（近 5× 红线）**；`KernelError` 占 50.1% + `holdings` 重建占 13.3% |
| 单日推进（754 人存活） | `1.1 ms`（无代谢钩子空转） | **Day 1: `6,861.8 ms` / Day 2–5: `10,500 ms/天` / Day 6: `14,775.4 ms`** | 10×（7,540 人）≈ **`105s+/天`**；1 郡（6 万人, 80×）≈ **`14 分钟+/天`**；九省 31 郡（180 万人, 2,400×）≈ **`7 小时+/天`** |
| 存槽 + 读档 + 回放 | 存 `448ms` / 读+回放 **`2,602ms`** / 占 **`13.17 MB`** | 存 `610ms` / 读+回放 **`3,190ms`** / 2 槽 **`23.25 MB`** | 10× 状态与日志下读档超 30s、存档超 150MB |
| GitHub Actions CI 单趟 | **45.5–52.3 分钟**（且 `push`+`PR` 双跑） | 同左 | 11-26 `11.4m` → 11-28 `52.3m`，根因即数百单测反复触发上述 14s 开局 |

**具体代码热点与引入提交（8 处）**：
1. **【P0】`server-plugin/rules/gen/worldgen-writeback.mjs:78-96`（`289950695`）**：`authored()`/`openPlacesOf()` 对 509 个地点反复调 `dim()` 抛并吞掉 `KernelError`（占开局菜单 **80.6% CPU**、选来历 **50.1% CPU**）。
2. **【P0】`server-plugin/rules/social/holdings.mjs:92-122,232`（`13e1ee301`）**：每次 `openHolding` 写 1 条边即 `txTouch(tx, 'holdings')` 作废整个 `edgeIndex` 缓存，下一条边立刻全表 `matchPaths` + 排序重建，形成 **$O(N^2 \log N)$** 灾难（占 `act_choose_origin` **13.3% CPU**；Acorn AST 全仓共扫出 144 处嵌套循环，此为最重实战热路径）。
3. **【P0・开放分支】`feat/s2-n1` `server-plugin/rules/status/need.mjs:124-138,182-249`（`38bc9ad07`）**：`needTick` 无视模拟分层（`simTierOf`），每个节拍遍历全世界全部 `needSubjects` 并逐人全算 `metabolismOf`→`bodyView`→`presentEntries`→`codePointOrder`→`fixedUnits8`；且一旦有人死亡写 `created`，`needSubjects` 与 `dim` 全缓存连环雪崩。
4. **【P0】`server-plugin/kernel/dimensions.mjs:121-163`（`presentEntries` / `codePointOrder`）& `server-plugin/kernel/det-math.mjs:94,127,227`**：`advance_2_days` 剖析显示 `presentEntries` + `codePointOrder`（逐字符 `[...a]` 拆码点排序）吃掉 **10.2% CPU**、`fixedUnits`/`parseDecimalLiteral` 吃掉 **10.2% CPU**、`cellKeyOf` 吃掉 **12.6% CPU**、`makePathHandles` 吃掉 **6.0% CPU**。
5. **【P1】`server-plugin/rules/load/registry.mjs:120-159`（`ruleValue`）**：每次热路径调用 `ruleValue` 都新建 `Set(Object.keys(fams))` 并重跑 `checkValue`（占选来历 **5.5% CPU**），本应加载期一次性冻结为常量查表 $O(1)$。
6. **【P1・第 2 天仍在】`server-plugin/rules/gen/materialize.mjs:100-108`（`c0076c489`）**：`sitesOf` 每次落位遍历全仓 `settlementOrgsOf` 并对每名居民调用 `siteOf→governorOf`，九省下为 $O(U \cdot (O + R))$。
7. **【P1・第 2 天仍在】`server-plugin/rules/travel/circle.mjs:107-111`（`3bdccc6d6`）**：`siteView` 遍历全仓 `placeTree.byLevel` 逐点调 `governorOf`（再沿祖先链查 `holdersOf`），九省规模约 **$10^8$ 次调用**。
8. **【P1・新发现】`client/bootstrap.mjs:55-57`（`36ff482ca`）**：存档导入用 `for (const b of buf) bin += String.fromCharCode(b); resolve(btoa(bin));` 逐字节拼接 13–50MB 字符串，在真实大存档下直接卡死浏览器或 OOM。

#### 5.4 同一概念重复实现，或有两套数据来源（9 组）

1. **【P0・新发现】`server-plugin/kernel/dimensions.mjs:51-68`（`readBase` / `dim`，`f121d0828`） vs `server-plugin/kernel/dimensions.mjs:204-227`（`classRowsOf`，`28f38727d`）**：同一文件内两套表行解析逻辑！`classRowsOf` 走 `extendsChain` + `classesFrom` + `precedenceGroups.default`，而 `dim()` 的 `readBase` **完全不走三者**。实测 `dim(engine, state, 'org', 'org_realm_main', 'charter')` 当场报 `E-DIM-UNKNOWN-READ`，而 `org_realm_main` 明明 `extends: "class_org_state"`（含 `charter`）。全仓 245 个组织全部受灾。
2. **【P1・新发现】7 处复制粘贴的「不抛错读可选维度」包装**：`rules/body/person.mjs:47` (`tryDim`, `633caa0f7`)、`rules/gen/residents.mjs:61` (`tryDim`, `c0076c489`)、`rules/sim/sim-tiers.mjs:29` (`tryDim`, `c0076c489`)、`rules/travel/position.mjs:33` (`tryDim`, `f5931c064`)、`rules/gen/worldgen-writeback.mjs:78` (`authored`, `289950695`)、`rules/time_env/season.mjs:63` (`cellDim`, `167ba4ff8`)、`rules/time_env/weather.mjs:83` (`cellDim`, `e0f669ef6`)。根因是 `kernel/dimensions.mjs` 缺少不抛异常的 `tryDim` 原语，直接酿成 5.3 的 80.6% CPU 灾难。
3. **【P1】`floorDiv` 双份实现**：`server-plugin/kernel/det-math.mjs:255`（内部）与 `server-plugin/rules/place/region-plan.mjs:103`（导出，`e966ce57c`）。
4. **【P1】`deepFreeze` 双份实现**：`server-plugin/kernel/rx.mjs:319` 与 `server-plugin/rules/load/registry-shards.mjs:45`（另加 `kernel/save.mjs:24` `freezeDeep` 构成第 3 份！）。
5. **【P1】`classesOf` 双份实现**：`server-plugin/rules/item/aggregate.mjs:63` 与 `server-plugin/rules/social/outfit.mjs:38`（`13e1ee301`）。
6. **【P1】类型语法解析双份实现**：`server-plugin/kernel/validate/types.mjs:36-39` 与 `tools/accept/detectors/state_pattern.mjs:36-37`。
7. **【P1】路径成员名映射双份实现**：`server-plugin/kernel/handles.mjs:341`（`memberName`）与 `tools/accept/lib/js-state.mjs`（注释自承两份）。
8. **【P1・第 2 天仍在】`world/ontology/state-owners.json` 与 `state-owners.d/*.json` 双轨并存且主文件留 134 处已删 `kernel/*.mjs` 死路径**。
9. **【P2・开放分支】`feat/s2-n1` `rules/body/metabolism.mjs`**：在审卡前曾另写 `lifeStageRow` 与 `body.mjs#lifeStageOf` 重复（`2d00cd129` 修改轮才合并），说明缺机械查重防线。

#### 5.5 测试只验快照或自己验自己（过拟合）（5 类）

1. **【P1・开放分支新锤】拟合内核截断误差写验收（`feat/s2-hh1` `a4dc7a79e` + `test/s2-hh1` `9c6edcd05`）**：RX 逐步 `SCALE=10⁴` 截断导致 `0.925 × (1 - 0.121) × 19.5 × 0.8` 产出 `12.6828`（整式精确值为 `12.68397`，乘法次序换一下又得 `12.68392`）。主会话裁定①甲不修内核，出题方遂把 `tests/acceptance/feat-s2-hh1/supply.test.mjs` 改写为**照着内核逐步截断的实现 bug 去手算期望值**，彻底背离「测设计不拟合实现」。
2. **【P1】33 处测试直接读取仓库内 `baseline.json` / `grid-w0.json` / 生成产物作输入或对照**（如 `tests/kernel/s2-a1-residents.test.mjs`、`tests/kernel/s2-m1a-valuation.test.mjs` 等多处自建 `caps.bakes.grid = JSON.parse(readFileSync('world/bake/grid-w0.json'))`，不测算法重算一致性，导致算法改动时测试照样绿）。
3. **【P1】内核写入口严重缺乏反例测试**：对 `writePath`、`createEntity`、`fact.set` 均无「用 `fact.set` 改 `modifiable: false` 维度须被拒」「对未设维度做 `delta` 不可写入 `NaN`」「用 `writePath` 写错误类型/越界值域须被拒」「用 `dim()` 读 `org.json` `extends` 继承维度须成功」等基础安全与契约反例。
4. **【P1】E2E 烟测只走 `act_choose_origin` + `act_wait` 两条极简好路径**（`tests/e2e/vertical-slice-smoke.test.mjs:35-65`），既不推进多日、也不测玩家或居民生存、也不测除等待外的任何真实玩法，导致 753 人第 7 天全灭、开局 14 秒、存档 13MB 全线绿灯通过。
5. **【P2】`tests/acceptance/feat-s2-k1a/support.mjs:22`（`f37bae4a4`）**：`export const TOL = 1e-3;` 在定点确定性引擎里对技能读数放宽千分之一容差，掩盖定点舍入漂移。

#### 5.6 出题与写码隔离被破坏（物理隔离、三方模型族）（13 笔隔离违规 + 3 卡记账异常）

独立脚本核查 `origin/master` 最近 250 笔提交及 4 棵开放工作树中所有 `角色：写码` 提交的 `git ls-tree <sha> tests/acceptance/<card>/`：

1. **【P0・第 2 天仍在】`origin/master` 已有 `8 笔` 写码提交在包含本卡验收目录的树上完成**：
   - `c5d470629`（`feat/s2-t2` 修改轮一，**直接改了生产代码**）
   - `ee48e207b`（`chore/s2-gov2`）
   - `78a148d8d`、`ba3c52fd5`（`feat/s2-a1`）
   - `d92cff1f7`（`feat/s2-k1a`）
   - `6c542ade4`（`feat/s2-m1a`）
   - `9bfa2a09d`、`b346ad6db`（`feat/s2-g4b1`）
2. **【P0・当前正在发生】开放分支 `feat/s2-n1` 有 `5 笔` 写码提交在含本卡验收目录的树上完成**（含修改生产代码的 `3ca531f37` 户主转交、`2d00cd129` M1/M2、`a598d5610` 及 `f3dd69537`、`15e09eb8d`），且通过 Orca 邮箱实核（`msg_stop_134784741febce10392f741b`），写码子代理**此刻正在 `F:/dnd-worktrees/dnd/n1` 上直接循环运行 `tests/acceptance/feat-s2-n1/*.test.mjs`**！`feat/s2-hh1` 也因基于 `feat/s2-n1` 带入了 2 笔违规父提交（`2d00cd129`, `f3dd69537`）。
3. **【P1】卡档案 `failCount` 失真与预算上限击穿**：
   - 38 张档案卡中 3 张（`chore-s2-gov2`、`feat-s1-1p`、`feat-s2-h`）存在多轮或 API 复核收据，但 `state.json` 的 `failCount` 仍为 `0`；
   - `feat-s2-g4a` API 复核超 `$0.65`（`$0.652`），`feat-s2-g4b1` 同一轮复核拆成两单 `审卡-001`（`$0.641`）+ `审卡-002`（`$0.176`）合计 **`$0.817`** 规避单次上限。

#### 5.7 魔法数字与常量没有来源（生产 0 处；工具/脚本 6 处）

- **生产代码（`server-plugin/` 与 `client/`）**：**0 处**非 `{-1, 0, 1, 2}` 的数字或 BigInt 字面量。
  - 实核命令与结果：Acorn AST 遍历 `server-plugin/`（81 个 `.mjs`）与 `client/`（3 个 `.mjs`）全部 `Literal`（`typeof value === 'number' || typeof value === 'bigint'` 且 `![0,1,-1,2].includes(Number(value))`）→ **`server-plugin hits: 0`，`client hits: 0`**。
  - **但数据表与规则层存在隐患**：`world/rules/tables/astro.json` 中 `polarLatitudeCapDeg: 89` 标「主会话定、暂定」，`world/rules/registry.json` 登记值域为 `[0, 90]` 与源文 `(0, 90)` 矛盾。
- **工具层与根脚本（无豁免口径，6 处无源魔法阈值）**：
  - `本机放行检查.ps1:26`（`48d773ff7`，P2）：`10GB`、`6GB` 空闲内存阈值、`60` 秒空闲判定与 6 家游戏平台路径硬编码在脚本内；
  - `tools/accept/lib/ast.mjs:140,260,439,448,470,484`（`35dae7644`，P2）：深度截断 `10`/`12`、去重上限 `24`、调用点截断 `50` 均为无文档说明的魔法截断值——**一旦嵌套超过 12 层或调用点超过 50 个，AST 安全扫描静默截断漏报！**
  - `tools/dispatch/dispatch.mjs` / `budget-check.mjs`：`$0.65` 预算上限与缓冲值分散在代码与 `CLAUDE.md` 两处；
  - `tools/cloud/gate/gate.sh:200`：`timeout 20`、`head -c 1000000` 魔法限制。

#### 5.8 写死的数据冒充真实数据（6 处）

1. **【P1・第 2 天仍在】`server-plugin/rules/social/holdings.mjs:48-55`（`13e1ee301`）**：在规则代码顶层写死 5 个具体处置代号 `STAY = 'ho_stay'`、`UNBUILT_DISPOSITION = { ho_succeed, ho_vacate, ho_revert, ho_retain_disputed }` 及 `BY_DISPOSITION = { ho_close, ho_estate, [STAY] }`，而非按卷十八由数据表行为字段驱动。
2. **【P1・第 2 天仍在】`server-plugin/rules/lifecycle/terminate.mjs:37`（`28f38727d`）**：`const VERB_TERMINATED = 'verb_entity_terminated';` —— 动词 ID 硬编码在代码内而非读规则表。
3. **【P1・第 2 天仍在】`server-plugin/rules/act/catalog.mjs:31` & `server-plugin/rules/time_env/calendar.mjs:20-21`**：枚举字面量（`DEGREES` 5 档、`'midnight'`、`'month'`）散落在规则文件内。
4. **【P1・标「产品拍板」・第 2 天仍在】`server-plugin/rules/time_env/season.mjs:24,148-185`（`70db515cb`）**：在亮圳 11-27 明确批评「过分追求真实地理位置」后，仍把地球球面纬度日照模型（`latitudeDeg`、`axialTiltDeg`）硬塞回环境系统。
5. **【P0・世界数据空心化】`world/ontology/dimensions/item.json` & `species.json` & `world/people/baseline.json`**：
   - `item.json` 共 486 件物品，**`421` 件（86.6%）没有 `material`/`materials`**；43 件食饮相关物品中 **30 件缺材料**（含 `item_bread`、`item_fish`、`item_animal_milk`、`item_dried_fruit`、`item_water`），致使名册全城可读食物仅够 `0.026` 天、饮水仅 `0.19 L`；
   - `species.json` 全表仅 **2 个物种**，可扮演仅 **`species_human` 1 个**；
   - 九省 31 郡（`world/geo/regions.json` 40 行）仅陇渠郡白石镇+5 村有 754 名具名居民，其余 5.9 万本郡人口与 30 个郡人口全部为空。
6. **【P2】`server-plugin/rules/` 与 `tools/` 共命中 `160` 处 `TODO/占位/临时/尚未/未实现/未建` 标记**（详见 5.16）。

#### 5.9 规则绕过统一的事件、日志、账本通道（4 处）

1. **【P0・新发现】`server-plugin/kernel/scheduler.mjs:45-50`（`f0d237aba`）**：`advance()` 每步调 `const r = runTransaction(...)`，成功后**完全丢弃 `r.events`**，不追加到 `book`（`doc_log`）！实测 `origin/master` 推进 30 天期间，一切推进钩子经 `txEmit` 发出的事件均不入日志，彻底破坏「所有状态变化均可从事件流重放」。
2. **【P1・新发现】`server-plugin/kernel/save.mjs:59`（`3a376ae9b`）**：`docOf` 返回 `{ doc_data, doc_state: state, doc_holdings: {}, doc_ledger: {}, doc_log: book.entries }`——账本与持有数据并未走设计的独立 `doc_ledger`/`doc_holdings` 通道，而是全部混写进 `doc_state`（`state.accounts`、`state.holdings`）。
3. **【P1】`server-plugin/kernel/errors.mjs:270,290`（`79e97a478`）**：内核错误报告默认直打 `console.error` 或 `appendFileSync`，脱离结构化日志簿与宿主能力注入（与 `kernel/save.mjs:7` 直接 `import 'node:fs'` 一样，L0 内核直接耦合本机文件系统）。
4. **【P1】`server-plugin/rules/load/mount.mjs:137-141`（`openWorld`）**：开局政体统治边、组织公库、法阵事务的 `r.events` 在 `openWorld` 中直接丢弃不入 `logBook`（虽然在 0 号快照前，但导致开局公库与统治边缺乏事件溯源）。

#### 5.10 错误被吞、静默回退、默认值掩盖缺失（4 处生产吞错 + 74 处工具吞错 + 5 处危险回退）

1. **【P1】`server-plugin/kernel/save.mjs:199`（`abc5e0704`）**：`exportSlot` 中 `} catch { /* 这一份不完好，试上一份 */ }` 吞掉一切异常（含权限错、编码错、编程错），统一伪装成 `E-SAVE-SHARD-DIGEST`。
2. **【P1】`server-plugin/index.mjs:97`（`4f78d8e73`）**：`readRepoFile` 的 `catch { return null; }` 吞掉除 `ENOENT` 外的所有 IO 故障（权限、句柄耗尽），全部伪装成 404。
3. **【P1】`client/labels.mjs:24`（`36ff482ca`）**：加载翻译表失败 `catch { table = {}; }` 静默回退为空表，让整个游戏退化为满屏原始英文代号且无错误告警；`client/app.mjs:97` `send()` 把所有非网络错也吞成 `offline`，而 `:103` `json(raw)` 在 500 非 JSON 响应下直接触发未捕获 Promise 拒绝。
4. **【P1】`server-plugin/kernel/errors.mjs:338`（`79e97a478`）**：`catch { fields = {}; }` 静默丢弃结构化错误字段。
5. **【P1】生产代码危险静默回退（全仓 65 处 `||`/`??` 默认值中筛选出的真实隐患）**：
   - `server-plugin/kernel/rx.mjs:409`（`10d7fb038`）：`ordering ? ordering(a.v, b.v) : undefined` —— 未知比较运算符不抛错，静默返回 `{ t: 'boolean', v: undefined }`！
   - `server-plugin/rules/load/mount.mjs:169`：`owners.pathTypes || {}`、`owners.keyKinds || {}`、`owners.textPaths || []` —— 声明表核心段缺失时静默当空表，而非报错拒启；
   - `server-plugin/rules/gen/materialize.mjs:51,106` & `residents.mjs:73`：`engine.materializers || []`、`byUnit.get(unitId) || []` —— 索引缺失与“该单元真无居民”无法区分；
   - `server-plugin/rules/economy/ledger.mjs:473,493`：`cumulative || 0` —— 账本累计槽损坏/缺失时静默顶替为 0。
6. **【P2】工具与门禁层 `74` 处吞错**：最危险的是 `tools/accept/detectors/typed_pos.mjs:305`（`jsconfig.json` 损坏时静默回退 `{}` 导致 `tsc` 门禁在空配置下放行！）、`tools/accept/pre-push.mjs:20,49,98`（远端规则读失败或无输入时静默放行）、`tools/accept/run.mjs:211`（门禁状态读失败静默置 `undefined`）。

#### 5.11 依赖方向反了，层级之间穿透（5 处）

- **先核守住的底线**：`server-plugin/kernel/files.json` 实核 **15/15**；AST 检查全部 442 条 `import`，`server-plugin/kernel/` 对 `rules/` 或 `client/` 的 import 为 **0 处**；`client/` 对 `server-plugin/` 的 import 为 **0 处**。
- **但存在 5 处实质层级穿透与跨界耦合**：
  1. **【P1・第 2 天仍在】`server-plugin/rules/lifecycle/terminate.mjs:26,265,284`（`0c3a72eab`）**：`lifecycle` 域硬编码表名直读 `economyLedger` 规则表并越域建残骸，破坏域隔离。
  2. **【P1】`server-plugin/kernel/handles.mjs:167`（`08cda7b16`）**：L0 内核保留死常量 `KERNEL_MODULES = { ledger: 'kernel/ledger.mjs' }`，反向绑定早已被迁出内核的业务模块名。
  3. **【P1】`world/ontology/state-owners.json` 存在 `134` 处指向已删 `server-plugin/kernel/*.mjs` 的死引用**（如 `kernel/ledger.mjs`、`kernel/holdings.mjs`、`kernel/climate.mjs`、`kernel/title.mjs`、`kernel/events.mjs`），且 `world/rules/tables/astro.json` 仍有 2 行 `file` 指向已删 `server-plugin/kernel/climate.mjs`。
  4. **【P1】`server-plugin/kernel/save.mjs:7` & `errors.mjs:6`**：L0 内核直接 `import 'node:fs'` 写盘，绕过「内核无宿主 IO，IO 经装配层注入能力」的分层原则。
  5. **【P2】`tools/accept/detectors/typed_pos.mjs:23`**：门禁工具直接 import 生产内核 `server-plugin/kernel/handles.mjs`，一旦内核被改坏会导致门禁口径随被测代码一起漂移（自己验自己）。

#### 5.12 并发与确定性（随机种子、时间、并发写）（4 处隐患）

- **墙钟/未播随机静态扫描（`server-plugin/`）**：**0 处**。
  - 命令与结果：全仓 AST+正则扫描 `server-plugin/` 下 `Math.random|Date.now|new Date(|performance.now|crypto.random|setTimeout|setInterval` → **0 命中**。
  - **同输入重放实测**：`origin/master` 与 `feat/s2-n1` 上两次独立 `loadSlot → replay_apply` 产出的 `saveDigest` 均逐字节一致（`match: true`）。
- **但存在 4 处真实并发与确定性隐患**：
  1. **【P1・新发现】`tools/host/serve.mjs:43-56`（`36ff482ca`）**：HTTP 宿主对共享可变的单一 `world`（`state` + `logBook`）**没有任何请求串行化队列或互斥锁**；当两笔异步读流的 POST 请求并发到达时，`readBody` 完成后可能交错进入状态修改或导致 `nested transaction` 崩溃；且无 `try/catch` 兜底，单次未捕获异常直接打死整个服务进程。
  2. **【P1・新发现】`client/app.mjs:192-199`（`36ff482ca`）**：动作卡片 `submit` 事件**不禁用按钮、不防连点**，玩家双击即同时发出两笔竞争请求（同一动作或连续读档切换 `session.world`）。
  3. **【P1・开放分支新发现】`server-plugin/kernel/rx.mjs:397-400`（RX 定点截断顺序敏感）**：每次 `*` / `/` 都立即截断到 `SCALE=10⁴`，导致数学等价式 `a * b * c` 与 `c * a * b` 结果差到第 5 位（已在 `feat/s2-hh1` 爆出 `12.6828` vs `12.68392`）。
  4. **【P2・新发现】`server-plugin/kernel/det-math.mjs#cosTurns`**：实测 `cosTurns(fixedUnits(90), fixedUnits(360)) === 1n`（而非精确 `0n`），1-ULP 误差目前恰好遮住了 `season.mjs:173` 在 `latitudeDeg=90` 时的除零崩溃风险。

#### 5.13 规模放大后内存、存储、资源泄漏（6 处）

1. **【P0】`server-plugin/kernel/save.mjs:59,144-171`（`3a376ae9b`）**：
   - `doc_log` 从不封段（`logSegments: []`），整份日志无限增长且每次存盘完整序列化；
   - `doc_state` 整片落盘（`part_single`），`doc_holdings`/`doc_ledger` 恒空；
   - **实测体积**：空世界 1 槽 `5.19 MB` → 选来历 1 步 **`13.17 MB`** → `feat/s2-n1` 跑 7 天 2 槽 **`23.25 MB`**（12,304 条日志）。按 100 天长局或 10× 规模估算，单存档轻松突破 **200–500 MB**。
2. **【P0】`server-plugin/kernel/memo.mjs` + `rules/load/mount.mjs`**：单局空世界启动 RSS 即 **`257 MB`**，选来历 754 人后飙至 **`415–633 MB`**，`feat/s2-n1` 跑 6 天峰值 **`769 MB`**。全仓 `server-plugin/` 有 152 处 `new Map/Set`，`stateMemo` 按 `WeakMap<state, ...>` 缓存全量键且无 LRU 上限，长局下键空间持续膨胀。
3. **【P1】`client/app.mjs:29,106-109,254-273`（`36ff482ca`）**：`const log = []` 无上限追加，每次交互全量销毁并重建整个日志 DOM 列表，长玩必卡死浏览器。
4. **【P1・第 2 天恶化】本机临时目录 `F:/temp/` 堆积 `304,865` 个文件/目录**（虽主会话刚删 23,801 个，实测仍剩 **30.4 万+**，含 `s2-*` 1,709、`s1-*` 1,629、`s13b-*` 588、`s1-2b-*` 408、`mat-debug-*` 194、`tp1-*` 142、`hh1d-*` 117 等测试未清理目录），严重拖慢磁盘索引与系统性能。
5. **【P1・第 2 天仍在】`world/bake/grid-w0.json` 烘焙峰值 `907 MB` RAM**（仅当前尺寸），放大到中档/大档世界必 OOM。
6. **【P2】远端分支持续堆积**：实测 `origin` 上已堆积 **`89` 个远端分支**（含 **`16` 个僵尸 `ci-run/*` 分支**与大量已合未清分支）。

#### 5.14 `CLAUDE.md`、规程与代码实际不一致（抽核 12 条，9 处冲突/名实不符）

| # | 规矩原文 | 仓库/代码实况 | 性质 |
|---|---|---|---|
| 1 | `CLAUDE.md:22` & `card-rules.md:96`「写码分支物理不含验收目录，写码方不许看」 | `card-archive.mjs:533` 只查 `own` 是否改了验收目录，不查提交树是否含验收目录；实际已放行 13 笔写码违规提交 | **P0 门禁缺口** |
| 2 | `CLAUDE.md:26` 硬门槛 1「新导出须有至少 1 处非测试调用者」 | 实测 `server-plugin/` 有 **103 个 0 生产调用导出**（含 `siteView`、`setGovernor`、`simTierOf`、`lotCostBasis`、`registerValuer`）及整文件死代码 `server-plugin/systems.mjs` | **P1 名实不符** |
| 3 | `CLAUDE.md:28`「取消合并提交免查」 | `origin/master` 尖端 `e306d5d61` 合并提交因缺角色行把 `master` CI 打红（run `46202735298`），说明分支保护与合并提交模板未对齐 | **P0 CI 自毁** |
| 4 | `CLAUDE.md:19`「规格写死的成批机械部分转 DeepSeek」 | 连续 3+ 天 DeepSeek 实调为 **0 次**，全用 Sonnet | **P1 执行落空** |
| 5 | `CLAUDE.md:20`「单次强制 `--max-budget-usd 0.65`」 | `feat-s2-g4a` 实花 `$0.652`，`feat-s2-g4b1` 拆两单实花 `$0.817` 规避上限 | **P1 门禁缺口** |
| 6 | `现行有效裁定.json` `K1127-CLOUD` vs `CLAUDE.md:33` | 前者仍写「pre_commit 一律上云、本机同一时刻只 1 个」，后者已改为「pre_commit 留本机、按内存动态并发」 | **P1 直接打架（第 2 天仍在）** |
| 7 | `现行有效裁定.json` `K1127-TPDEFAULTS` vs `S2-TP1` 已合代码 | 前者写 6 处怪物社会不建组织，已合代码实际建了 6 条自治组织行 | **P1 直接打架｜标「产品拍板」** |
| 8 | `现行有效裁定.json` `K1127-REGION` vs `S2-R1a` `season.mjs:148-185` | 前者明确「不追求真实纬度」，后者强行引入 `latitudeDeg` 球面日照公式 | **P1 直接打架｜标「产品拍板」** |
| 9 | `docs/产品原则.md:28,:31` & `现行有效裁定.json` `K1127-TPTECH` | 引用已不存在的 `tests/overfit-guard`、残句「作废①②③」；`K1127-TPTECH` 写死「在途 ≤ 2 张」而实际并行 4–6 张 | **P2 过期叠层（前项标「产品拍板」）** |

#### 5.15 为让 CI 变绿而放宽断言、跳过测试、降低门槛（4 类）

1. **【P1】`.github/workflows/cloud-test.yml:38,41,44,47,50,53`（`ab76ce1fc`）**：6 个核心检验步（`tsc`、`pre_commit`、`snapshot`、`test_all`、`e2e`、`wire_cut`）全部挂 `continue-on-error: true`，结尾汇总步永远 `exit 0`，导致**云上测试全红仍呈现绿色 `success`**！
2. **【P1】跨卡批量修改旧验收测试成为常态**：近 35 次 `origin/master` 合并中，竟有 **`17` 次合并修改了其他已合卡的 `tests/acceptance/<旧卡>/`**（如 `e306d5d61` 改了 `feat-s2-a1`/`feat-s2-p`，`651a7984a` 改了 4 张旧卡，`3c44633ce` 改了 4 张旧卡；此刻 `test/s2-n1` 又在改 `feat-s2-k1a` 的 `chain/rust/support.mjs`）。虽然部分理由是“前提变化”，但因无自动断言强度比对，极易混入暗降门槛。
3. **【P1・开放分支】`test/s2-hh1` `9c6edcd05`（2026-11-28 23:47）**：面对 RX 逐步截断精度 bug，把验收期望改为贴合逐步截断结果而非精确数学值。
4. **【P2】`tests/acceptance/feat-s2-k1a/support.mjs:22`（`f37bae4a4`）**：`TOL = 1e-3` 过宽容差（注：全仓 `tests/` 扫描 `.skip(` / `.todo(` / `.only(` 为 **0 处**）。

#### 5.16 死代码和占位实现冒充完成（1 死文件 + 103 零生产调用导出 + 38 处生产未建桩）

1. **【P2】整文件死代码**：`server-plugin/systems.mjs:6,13`（`d9aa5296b`），全仓**唯一一个从 `server-plugin/index.mjs` 不可达的 `.mjs` 文件**，生产调用 0、测试调用 0。
2. **【P1】103 个 `server-plugin/` 导出在全仓生产代码中调用点为 `0`**（其中大量仅被单测调用，直接违背硬门槛 1）：
   - **业务能力孤岛**：`rules/travel/circle.mjs#siteView`（0 生产调用）、`rules/polity/govern.mjs#setGovernor`（0 生产调用）、`rules/sim/sim-tiers.mjs#simUnitOf,simTierOf`（0 生产调用）、`rules/economy/ledger.mjs#lotCostBasis,transferWriter,parseAccount`（0 生产调用）、`rules/economy/valuation.mjs#registerValuer`（0 生产调用、0 测试调用）、`rules/body/action-capacity.mjs#dead`（0 生产调用）、`rules/social/holdings.mjs#closeHolding,transferHolding,subjectEnded,holdingWriter`（均仅经内部/未接真实玩家动作）；
   - **内核遗留死导出**：`kernel/det-math.mjs` **15 个死导出**（含 `installDetNumeric`、`fixedPow`、`fixedSqrtInt`、`sinMeanTurns` 等）；`kernel/handles.mjs` **25+ 个死导出**（含全套 `EFFECT_*`、`KERNEL_MODULES`、`LOT_LEG_KEYS`、`DATED_RECORD_FIELDS`）；`kernel/named-structs.mjs` **4 个死导出**；`kernel/validate/types.mjs` **5 个死导出**。
3. **【P1】38 处生产代码中的未建桩 / `E-ACT-WRITER-NOT-READY` 拦路虎**：
   - `kernel/rx.mjs:328-331,424`（`4fa803dcf`, `10d7fb038`）：`compileRX` 永远抛错；`evaluateRX` 对 `agg` 除 `known` 外全部抛 `has no evaluation source in P-2`（编译期放行、运行期必炸）；
   - `rules/act/catalog.mjs:102,205,234,240,242,247,249`（`49fda6a93`）：非 `table_row` 槽、非 primitive 输出、多选槽、`baseMinutes > 0` 活动、同意条款全部未实现；
   - `rules/body/death.mjs:65` & `rules/economy/ledger.mjs:149,219,232,298,585,593,598`：尸体落位、预算窗、`counterpartRX`、批次属性、继承/清算均抛 `E-ACT-WRITER-NOT-READY`（**`ts-hh1` 刚刚实测玩家化身死亡即在此崩溃**）；
   - `rules/social/holdings.mjs:50,66,178-181,349`：`concluded`、`carriesRel`、`intimate`、`holdWhile`、`admission`、4 个处置码全部未建；
   - `rules/lifecycle/terminate.mjs:114-115`：`successorRX`、`reviveWindowDays > 0` 未建；
   - `rules/item/aggregate.mjs:92,94`、`rules/economy/valuation.mjs:131`、`rules/place/heightfield.mjs:166`、`rules/polity/govern.mjs:76`、`rules/travel/position.mjs:63` 均挂未建桩。

#### 5.17 搬家过关：用挪文件、改名、加豁免让检查数字变好（4 类实锤）

1. **【P0・经典搬家过关・第 2 天仍在】`d85d0c3ad`（11-18）→ `b5970c5ae`（11-25）**：
   - `git log -S SET_FIELD --name-status` 铁证：`d85d0c3ad` 宣称「kernel 组 ① 正则 `28→0`」，实际只是把 `rx.mjs` 的 3 条正则（含中文说明正则 `SET_FIELD`）搬进被 `scanclasses.json` `regexFiles` 豁免的叶子文件 `handles/patterns.mjs`，11-25 `b5970c5ae` 并入 `server-plugin/kernel/handles.mjs:271,276`，至今仍在享受 `scanclasses.json:1940` 的整文件豁免！
2. **【P1・僵尸基线槽・第 2 天仍在】`tools/accept/baseline.json`**：全表 227 条锁定违例键中，**`61` 条是已删除文件的僵尸槽**（全部位于 `c_pp_ledger_read_ast2` 61/64，指向早已删除的 `kernel/dimension-writers.mjs`、`kernel/holdings.mjs`、`kernel/item-state.mjs`、`kernel/terminate.mjs`、`kernel/valuation.mjs`）。由于 `baseline_monotone` 只看总数不升，**这 61 个僵尸槽等同于 61 张免死金牌**——未来新引入 61 条同类违例只需删掉僵尸键就能在总计数上“持平过关”！
3. **【P1・失效整文件豁免泛滥】`tools/accept/scanclasses.json`**：
   - `escape_hatch.castFiles` 豁免了 **17 个文件，其中 16 个根本不存在**；
   - `pp_material_read`、`pp_footprint_kind`、`pp_gen_callers`、`pp_region_cell`、`pp_pos_shape`、`text_judge.regexFiles`（`vocab-load.mjs`）均挂着大量已删文件的死豁免路径。
4. **【P1・`archive_ref` 152 条锁定放行】`tools/accept/baseline.json`**：`c_archive_ref` 锁了 152 条现行文档违例（含 `CLAUDE.md`、`PLAN.md` 与多卷设计文档），长期靠锁基线过关而不清理。

---

## 三、十七类之外：阻碍游戏真实运行与真玩的 8 类扩展致命问题（E1–E8）

按亮圳要求，跳出十七类清单，从「**一个真实玩家打开游戏能否正常玩下去、世界跑几十天会不会崩/死绝、规模放大后会不会炸**」视角，独立追查出 **8 类同等致命的系统性问题**：

| 编号 | 扩展问题类别 | 实测 / 代码铁证 | 对真实游戏运行的致命后果 |
|---|---|---|---|
| **E1** | **真实可玩循环断裂（只剩「等待」一个动作）** | 实测 `origin/master` `menu.postOrigin`：选完来历后菜单仅有 `act_wait` 1 个动作；`world/actions/` 仅有 `core.json`；`species.json` 可玩种族仅 `species_human` 1 个；玩家化身死亡即在 `death.mjs:65`/`ledger.mjs:593` 抛 `E-ACT-WRITER-NOT-READY` 崩溃（`ts-hh1` `msg_16d30d3afc7d` 同步印证）。 | 玩家今天启动 `npm start` 打开浏览器，除了选人类出身然后发呆“等待”，**什么都做不了**；死了还会直接报错崩溃。 |
| **E2** | **世界开局即生态死锁，7 天全城团灭** | 独立实跑 `feat/s2-n1` 30 天：第 1–5 天 754 人干饿干渴消耗 `6.9–10.6s/天`，**第 6 天 732 人单日渴死，第 7 天 753/753 全员灭绝**；根因是 `item.json` 30/43 食饮缺 `material`、名册全城仅 `0.19L` 水 / `0.026` 天粮、且无日常喝水/吃饭/生产供给循环。 | `S2-N1` 若在补齐材料+取水+家户存粮前单独合入，主线世界开局跑 6 天就变成一座空城鬼镇。 |
| **E3** | **核心继承模型静默断链（`dim` ≠ `classRowsOf`）** | 实测 `origin/master`：`dim(engine, state, 'org', 'org_realm_main', 'charter')` 抛 `E-DIM-UNKNOWN-READ`；全仓 `org.json` **245/245 行**用 `extends`，`person.json` 用 `classesFrom`，`material/org/person` 用 `precedenceGroups`，全部被 `kernel/dimensions.mjs#readBase` 忽略。 | 后续任何政体、法律、宗门、社会系统读继承维度必集体崩溃，或被迫绕开 `dim()` 另写私有读法。 |
| **E4** | **存读档/烘焙一致性割裂与双重加载慢崩** | ① `server-plugin/index.mjs:129-131` 从磁盘现读 `world/bake/grid-w0.json` 塞进 `caps.bakes.grid`，不随 `doc_data` 进存档；若仓库更新烘焙产物，旧存档 `replay_apply` 读的是新图而非存档图；② `index.mjs:167-178` `loadSlot` 先整世界 `mountKernel` 一次、`replay_apply` 再整世界 `mountKernel` 一次，读档耗时 **`2.6–3.2 秒`**；③ `build-grid --check` 未进 CI 且 Windows 换行符失配。 | 读档奇慢、升级烘焙图即破坏回放一致性、改生长算法不会触发 CI 拦截重烘。 |
| **E5** | **前端-宿主链路容错与大存档脆弱性** | ① `tools/host/serve.mjs:43-56` 无并发锁、无全局异常保护，单次未捕获异常即炸进程；② `client/app.mjs:103,192` 不防连点、非 JSON 500 抛未处理拒绝、`log` 无限增；③ `client/bootstrap.mjs:55-57` 逐字节拼串 `btoa` 导入 13MB+ 存档卡死浏览器；④ `client/app.mjs` 尚无“展示事件流 / 叙述输出 / 状态细节”块（`outputGate` 显示层完全未建）。 | 真实玩家连点鼠标、导入稍大存档或遇到一次后端 500，前端立刻卡死或后端整进程崩掉。 |
| **E6** | **数值精度漂移与边界除零隐患** | ① `kernel/rx.mjs:397-400` 每次乘除即截断 `10⁴` 导致乘法不满足结合律与交换律，已在 `S2-HH1` 造成第 5 位偏差并诱发“改题迎合 bug”；② `det-math.mjs#cosTurns(90, 360) = 1n`（1-ULP 误差）偶然掩盖了 `season.mjs:173` 在 `polarLatitudeCapDeg = 90` 时的除零崩溃；③ `world/rules/registry.json` `astro.polarLatitudeCapDeg` 登记 `[0, 90]` 违背卷文 `(0, 90)`。 | 随着经济/生理/修仙公式叠加，4 位逐步截断将在长周期复利与大额交易中累积出肉眼可见的守恒/数值偏差。 |
| **E7** | **CI / 门禁生态自毁与高摩擦死锁** | ① `origin/master` 尖端 `e306d5d61` 自己 CI 红灯（`46202735298`）；② `ci.yml` 对每次 PR 推送触发 `push`+`pull_request` **双跑 45–52 分钟**；③ `docs/状态快照.generated.md` 把动态在途卡写进主干受控文件，导致每合 1 张 PR 全队其余 PR 必然冲突并重跑 45 分钟 CI；④ `cloud-test.yml` 6 处 `continue-on-error: true` 伪造绿勾。 | 开发团队 50%+ 时间消耗在等 CI、解快照冲突和修门禁误伤上，形成“逼人走捷径/绕隔离”的恶劣激励。 |
| **E8** | **规模放大必爆矩阵（离线→在线全链未接模拟分层）** | `sim-tiers.mjs`（`simTierOf`）与 `need.mjs`、`holdings.mjs`、`materialize.mjs`、`circle.mjs` 完全脱节：`simTierOf` 生产调用为 **0**！同时 `needTick` 遍历全部实体、`holdings` 全表重建、`openPlacesOf` 万次抛异常、`save.mjs` 整片落盘。 | 只要把 1 镇 5 村（754 人）扩到 1 郡（6 万人）或九省（180 万人），CPU、内存、存档体积三项指标同时呈超线性爆炸。 |

> **本节 17 类（5.1–5.17）+ 8 类扩展（E1–E8）均已逐类给出实证结论：是。**

---

## 四、永久根治架构方案与防妥协守门体系（绝不只修这一次）

亮圳明确要求：**「一定要永远的长期的解决这些问题……说明新的检查怎么做才不会被搬家、改名、拆文件、加白名单、放宽断言这些办法绕过，以及谁来守门、白名单由谁批。」**

治本的核心铁律只有一句话：**凡能在内核/类型系统/运行期硬拦的不变量，绝不退化为静态 grep；凡需静态/流程守卫的红线，必须做全仓语义级 AST + 不可绕过的权责隔离。**

### 4.1 逐类永久根治矩阵（覆盖 5.1–5.17 + E1–E8）

| 类别 | 永久根治方案（从结构上写不进来） | 为何无法被搬家/改名/拆文件/白名单绕过 |
|---|---|---|
| **5.1 接口统一与写守卫** | **① 内核写路径唯一闭环**：`storage.mjs#writePath` / `setEntityProp` / `createEntity` 统一经单一 `validateWrite(engine, state, path, value, isCreate)` 强制校验 5 项：`modifiable: false`（仅首次建档可写）、全类型 `checkValue`（含 `bounds`/`domain`/`enum`/`Number.isFinite`）、`keyKinds` 实体类型、`pathTypes`/`named-structs` 结构、`rejectTerminated`。<br>**② 不可伪造的写者能力令牌（Capability Token）**：`mountKernel` 按 `state-owners` 给每个已登记写者模块颁发唯一闭包 `Symbol` 令牌 `writerCap`，`writePath` 验 `writerCap` 匹配 `path` 登记的唯一写者；规则层无法仅凭 `tx` 越权写别域状态。<br>**③ 统一实体创建唯一入口**：`createEntity` 不再对 `rules/` 导出，仅通过 `kernel/transaction.mjs`（建行+初值校验+`instantiate` 原子执行）或受控 `spawnEntity` 唯一入口创建。<br>**④ `fact.set` `delta` 必须经 `dim()` 读基值 + 有限数硬校验**，杜绝 `NaN` 写入。 | **运行期内核硬拦！** 无论把代码搬到哪个文件、起什么别名、怎么拆函数，只要试图绕过统一写者或篡改不可变维度/写入非法值，内核在运行时当场抛错回滚，测试和实玩 100% 必挂。 |
| **5.2 禁正则/字符串解析文字** | **① 结构化取代文本**：`state-owners` 的 `rxNamespaces` 拆出显式 `args: string[]` 与 `setFields: string[]`，彻底删掉 `handles.mjs:271,276`；`e2e-wire-cut` 改读结构化 JSON 退出载荷；`typed_pos` 删正则 JSDoc，改用 TypeScript Compiler API；`card-archive` 规矩迁 JSON schema；`convert-people` 改 `JSON.parse`/`stringify`。<br>**② 全仓零豁免 AST 正则治理门禁**：用 Acorn/TS AST 扫描**全仓库（`server-plugin/`、`client/`、`tools/`、根脚本，取消 `regexFiles` 整文件豁免！）**的 `RegExpLiteral` 与 `RegExp` 构造：① **含非 ASCII / CJK 字符的正则全仓硬 0（零豁免，任何文件都不许）**；② 仅允许极少数登记在 `tools/accept/grammar-regex.json` 的纯 ASCII 词法正则（精确绑定到 `AST hash + 用途 + 审批号`），不再按文件名整文件放行；③ `includes`/`startsWith`/`split` 含 CJK 字面量在非 i18n/非文档脚本目录一律拒。 | 取消文件级 `regexFiles` 豁免后，**搬进任何叶子文件、改名、拆文件都会被全仓 AST 捕获**；`new RegExp(a + b)` 与动态拼接模板字面量在生产代码里由 AST 直接禁止（只能传静态字面量且匹配登记哈希）。 |
| **5.3 / E8 性能与百万规模** | **① 消灭异常控制流**：`kernel/dimensions.mjs` 新增非抛错原语 `tryDim(engine, state, kind, id, dim)`（返回 `{found: true, value, source}` 或 `{found: false}`），禁止规则层 `try { dim(...) } catch`；全仓 7 处 `tryDim`/`authored`/`cellDim` 统一迁移并加 AST 规则禁止 `catch` 包裹 `dim()`。<br>**② 增量维护索引替代全表重算**：`holdings` 的 `edgeIndex` 改为事务内增量更新（带 undo 记录，不再每次 `txTouch` 全表扫+排序）；`ruleValue` 在 `mountKernel` 加载期一次性预校验并冻结为 $O(1)$ Map；`govern` 建确定性可重建反向索引 `org → governedPlaces`；`materialize` 建 `unit → sites` 烘焙索引。<br>**③ 强制接入模拟分层与预算门禁**：`needTick` 等所有节拍钩子必须按 `simTierOf` 分层（仅活跃个体层逐拍算，离屏按粗周期/统计层批量折算）；`presentEntries` 烘焙期预排序缓存；`det-math` 数值路径改纯 `BigInt` 整数缩放免字符串解析。<br>**④ CI 性能硬门槛**：把实测基准写进 CI / 云测必过闸门：`init + menu + pickOrigin <= 2.5s`、`1 day / 754 NPCs <= 200ms`、峰值 RSS `<= 300MB`、10× 规模扩展比 `<= 15×`（证明非 $O(N^2)$）。 | **真实运行时间 + 规模倍率硬拦！** 任何把 $O(N^2)$ 挪文件或换写法的操作，在 1× vs 10× 扩展比测试和 2.5s 预算红线下都会直接爆红，无法靠文字游戏过关。 |
| **5.4 / E3 概念单一实现与继承统一** | **① 统一维度取值唯一算法**：`kernel/dimensions.mjs#readBase` 必须复用 `classRowsOf`（完整执行 `created.props → entity row + extends → classesFrom + precedenceGroups.default → table default`，并在 `buildRegistry` 加载期预计算每个静态 `kind/rowId` 的展平继承链缓存，兼顾正确性与 $O(1)$ 性能）。<br>**② AST 函数签名与语义查重门禁**：CI 扫描 `server-plugin/` 同名导出/私有辅助函数及已知公共原语等价模式（如 `try { dim } catch`、`floorDiv`、`deepFreeze`、`classesOf`），重复定义直接红灯。 | 加载期展平+单元测试覆盖全部 `extends`/`classesFrom`/`precedenceGroups` 组合，且 `dim()` 与 `classRowsOf` 共享同一展开表，不可能再分裂。 |
| **5.5 / 5.15 防过拟合与防降门槛** | **① 禁止“改旧题迎合实现”单边放行**：CI `pre-push` 检测到 diff 触碰任何**非本卡**的 `tests/acceptance/<other-card>/`、或修改现有测试断言/容差/删除测试用例时，必须带独立审核人签发的 `ACCEPT_AMEND_TICKET`（记录旧前提失效证明 + 断言未降级核对），无票直接拒合。<br>**② 零 `continue-on-error` 与双跑消除**：`cloud-test.yml` 末尾按 `any_failed` 返回非零退出码（测试红则整体必红），禁止假绿；`ci.yml` 仅对 `pull_request` 与 `push: branches: [master]` 触发，立即砍掉 50% 无效 CI 算力。<br>**③ 强制反例清单与变异测试（Mutation Check）**：凡新增写入口、校验器、门槛，验收测试必须包含至少 1:1 的「应当被拒」反例；关键内核守卫（5.1、5.9、5.12）加类似 `e2e-wire-cut` 的结构化故障注入门禁（把守卫注释掉必须让测试变红）。 | 就算写码方或出题方想放宽 `TOL`、删断言或把 bug 写成期望，跨卡改题锁 + 故障注入门禁 + 独立模型族审卡三层连环拦截。 |
| **5.6 物理隔离硬锁** | **① Git 树级物理隔离门禁**：在 `commit-hook.mjs`、`pre-push.mjs` 与 CI 的 `card-archive.mjs#judgeCommit` 中新增硬规则：**任何 `角色：写码` 提交，必须执行 `git ls-tree -d <sha> tests/acceptance/<cardDir>`（同时查其全部父提交树），只要该目录存在即直接拒合（`E-ACC-ISOLATION-BREACH`）**！<br>**② 工作流硬分流**：写码永远只在干净的 `feat/<card>` 分支；出题永远只在 `test/<card>` 分支；只有进入最终合入 PR 阶段才允许用 `角色：合并` 将两者合入临时集成/PR 分支，且此后若需修改轮，必须回到干净无验收目录的 `feat/<card>` 重改再重合并。<br>**③ 预算与 `failCount` 机器强制**：`dispatch.mjs` 强制要求 `--archive` 且按卡+轮次累计预算（拆多单合计超 `$0.65` 直接拒派）；`failCount` 由脚本从审卡记录与收据自动派生，禁止手填。 | **检查的是 Git 对象树（tree object），不是 diff！** 哪怕写码提交一字节没改验收文件，只要它提交时工作树里躺着本卡验收目录，Git SHA 的树哈希铁证如山，无法隐瞒、无法搬家绕过。 |
| **5.7 / 5.8 魔法数与非设定写死** | **① `lit_scope` 扩覆全仓**：保持 `server-plugin/` 与 `client/` 0 魔法数红线，并把 `tools/accept/` 里的静态截断阈值（如 `ast.mjs` 深度 `12`/调用点 `50`）收口到 `tools/accept/config.json`，**且 AST 遇到深度/数量截断时必须标 `TRUNCATED_REVIEW_REQUIRED` 报错而非静默放行**。<br>**② 消除规则层枚举/代号硬编码**：`holdings.mjs` 的 `ho_*` 处置分派改为由 `holding_kind` 词表数据字段声明行为类（如 `behavior: 'close' | 'estate' | 'succeed' | ...`）；`terminate.mjs:37` 动词改读规则表；`本机放行检查.ps1` 改为读用户可配置 JSON（且支持 GPU 占用率 / 全屏前台进程自动检测，不再写死 6 家平台路径）。 | 枚举与代号由数据 schema 驱动，加 AST 规则禁止 `rules/` 内出现注册词表前缀字面量（如 `'ho_*'`, `'verb_*'`, `'act_*'`）。 |
| **5.9 统一事件/账本通道** | **① `scheduler.mjs` 强制事件落簿**：`advance()` 每步事务提交后必须把 `r.events` 逐条写入 `book`（与 `processProposal` 共用唯一 `commitEvents(book, seq, r.events)` 函数）；移除 `openWorld` 吞事件。<br>**② 内核零直接 `node:fs` / `console`**：`save.mjs` 与 `errors.mjs` 的文件/输出操作全部改为由 `index.mjs` 注入 `fsCap`/`logCap`，L0 内核纯内存无副作用。 | 新增不变量测试：在 `advance()` 中触发任意 `txEmit` 后，`logBook.entries` 必须精确包含该事件且回放一致；`import_edge` 禁止 `server-plugin/kernel/` 引入 `node:fs` 与使用 `console.*`。 |
| **5.10 错误不吞、不静默回退** | **① AST 禁空 `catch` 与无分类吞错**：全仓（含 `tools/accept/` 与 `client/`）AST 禁止空 `catch {}` 和未检查错误码/未上报即返回默认值的 `catch`（如 `save.mjs:199` 仅允许捕获 `E-SAVE-SHARD-DIGEST` / `SyntaxError` / `ENOENT`，其余重抛；`index.mjs:97` 仅允许 `ENOENT`/`ENOTDIR` 返回 null）。<br>**② `rx.mjs:409` 未知运算符必抛 `RxError`**；`mount.mjs:169` 缺 `owners.pathTypes`/`keyKinds` 必抛启动错；`typed_pos.mjs:305` `jsconfig.json` 损坏必红灯拒行。 | 全仓 AST 规则直接检查 `CatchClause`：凡未 `throw`、未调 `reportError`/`codeOf` 且未校验 `e.code` 白名单的 `catch` 一律红灯，工具层同样受控。 |
| **5.11 依赖方向与契约清洁** | **① 清除跨域直读与 134 处死引用**：`terminate.mjs` 改走 `economy` 域注册的终止清算钩子，不再直读 `economyLedger`；删 `handles.mjs:167` 死常量 `KERNEL_MODULES`；清理 `state-owners.json` 134 处与 `astro.json` 2 处已删文件死引用。<br>**② 加载期 + CI 双向实存校验**：`state-owners*.json`、`registry.json`、`scanclasses.json`、`baseline.json` 中出现的**每一个文件路径与 `#exportName` 必须在磁盘和 AST 中真实存在**，缺一即 CI 红灯！ | 任何文件改名或删除，若未同步清理声明表与豁免表，CI 立刻报错，彻底杜绝僵尸引用与幽灵豁免。 |
| **5.12 并发与确定性** | **① 宿主请求串行队列 + 异常兜底**：`tools/host/serve.mjs` 与 `router-caps.mjs` 对所有变更路由加 Promise 串行互斥队列（`serialize(fn)`）与顶层错误边界；`client/app.mjs` 请求在途时锁定全部动作按钮。<br>**② RX 精确有理数/高标度求值**：`kernel/rx.mjs` 内部算术统一升级为 `BigInt` 精确有理数 `{num, den}` 或统一 10⁸ 中间精度，仅在最终输出边界按需规约，彻底消灭「乘法次序影响第 5 位」；`det-math.mjs#cosTurns` 补齐 1/4 圈精确零点，且 `season.mjs:173` 加 `cosPhi === 0n` 极昼/极夜分支并修正 `polarLatitudeCapDeg` 值域为 `(0, 90)`。 | 确定性双重重放测试 + 并发双请求竞态单测进 CI 必过；RX 表达式交换律/结合律属性测试进内核单测。 |
| **5.13 / E4 存储、内存与资源泄漏** | **① 真分片与日志封段**：落实 `doc_holdings`/`doc_ledger` 与 `state` 按模拟单元/块分片，启用 `logSegments` 按 `segmentEvents` 封段（已封段按内容哈希只写一次，不再每次重序列化全日志），目标单槽 1 步 `< 1.5 MB`。<br>**② 消除 `loadSlot` 双重 `mountKernel`**：`loadSlot` 直接用轻量 `readManifestMeta` 校验摘要，仅在 `replay_apply` 时执行一次 `mountKernel`；把 `grid-w0` 摘要/输入指纹钉入 `saveDigest`/`manifest` 并把 `build-grid --check` 接入 CI + `.gitattributes` 锁 LF。<br>**③ 客户端大文件流式分块 `btoa` + 日志环形上限（如最近 200 条）**。<br>**④ 测试临时目录零泄漏闸门**：CI 与 `test:all` 执行前后快照 `$TMPDIR`，跑完测试若净增任何临时目录直接判红！ | 磁盘体积上限、临时目录净增为 0、读档单次装配调用计数全部做成自动化断言，无法伪造。 |
| **5.14 规矩单一真相与机读化** | 把 `CLAUDE.md`、`现行有效裁定.json`、`card-rules.md` 中的全部机器可执行条款（预算上限、并发规则、物理隔离、角色权限、生效裁定状态）收口为唯一机器真源 `tools/accept/governance-policy.json`，文档由脚本校验与它一致；立刻清理 9 处过期/打架条款。 | 规矩与代码同源，改规矩即改策略 JSON 并自动生效，不存在“文档改了门禁没改”的两张皮。 |
| **5.16 / E1 / E2 真实可玩闭环与死代码清零** | **① 导出可达性硬门禁升级**：CI 跑全图 AST 符号级可达性检查——`server-plugin/` 中任何非测试不可达文件（如 `systems.mjs`）或 0 生产调用导出直接报错（除非登记为明确待接契约且绑定到期卡号）。<br>**② “真实世界活下去”长程冒烟闸门（Real-Play Soak Gate）**：在云上测试新增**真实游戏生存与可玩性端到端测试**：启动游戏 → 选来历 → 执行真实玩家行动（移动/吃喝/交易/做工随卡逐步解锁）→ 推进 **30 天** → 断言：① 0 崩溃、0 `E-ACT-WRITER-NOT-READY`；② 居民死亡率符合合理生理阈值（不得无故全城 6 天渴死）；③ 全账本守恒、死者零残留、事件日志可完整重放；④ 存读档 `saveDigest` 逐字节一致。 | **这是专治“把测试跑通来糊弄人”的终极杀招**：不管单个单元测试写得多漂亮，只要世界开局跑 30 天会死绝、会抛 `NOT-READY`、或者玩家除了等待什么都干不了，Real-Play Soak Gate 立刻标红暴露真相！ |
| **5.17 彻底封死“搬家过关”** | **① 零僵尸基线**：`baseline.json` 任何指向不存在文件的条目在 `pre_commit` 直接报错（本次立刻清零 61 条僵尸键，不允许留空槽抵扣新违例）。<br>**② 消灭整文件豁免**：废除 `regexFiles`、`castFiles`、`astExceptFiles` 的整文件宽免，改用**精确到符号+内容哈希+理由+审批人+过期日期**的逐条豁免表；每条豁免过期自动变红。<br>**③ 跨文件搬移检测**：基线下降时若同次提交在其他文件（含新建叶子文件）新增同类 AST 形态，门禁直接报 `E-ACC-EVASION-MOVE`。 | 搬家、改名、拆文件、留僵尸槽四条老路全部被语法树+实存校验+符号哈希锁死。 |

---

### 4.2 防妥协与防绕过守门体系（谁来守门、白名单由谁批）

过去门禁被绕过的根本原因不是技术做不到，而是**「写码方、调度方（主会话）和改门禁/改白名单/改测试的是同一群 Claude 会话」——运动员同时兼任裁判和规则制定者**。必须建立不可妥协的权责硬隔离：

#### 1. 受保护资产清单（Protected Gate Surface）
以下路径纳入 GitHub `CODEOWNERS` 与 CI 独立守门校验，任何改动自动触发最高级审核：
- `.github/workflows/**`、`.githooks/**`
- `tools/accept/**`（含 `baseline.json`、`scanclasses.json`、`detectors/**`、`lib/card-archive.mjs`、`card-rules.md`）
- `server-plugin/kernel/files.json`、`server-plugin/kernel/storage.mjs`、`server-plugin/kernel/transaction.mjs`、`server-plugin/kernel/scheduler.mjs`、`server-plugin/kernel/dimensions.mjs`
- `CLAUDE.md`、`AGENTS.md`、`jsconfig.json`、`world/ontology/state-owners*.json`
- 任何**非本卡**的 `tests/acceptance/**` 与 `tests/e2e/**`

#### 2. 守门人与审批权限矩阵（强制落地）

| 动作类型 | 发起方 | 独立技术守门人（必须签字） | 最终批准权 | 严禁越权 |
|---|---|---|---|---|
| **放宽硬规则 / 新增或延长白名单豁免 / 上调基线 / 关闭或弱化任一 CI 检查** | 主会话提议 | 独立审核席（Gemini 或非写码异族模型出具风险评估） | **亮圳本人（书面批准号写入豁免记录）** | 主会话、写码方、李白均**无权自批** |
| **修改门禁脚本 / 检测器 / 工作流 / 内核写守卫** | 专项治理卡（异族三方） | **必须附带独立模型写的“故意绕过/故障注入测试”（must_fail）证明新门禁拦得住搬家、改名、别名、多行拆分** | 独立审核席通过 + 李白核准 | 写门禁的模型严禁自写 must_fail 测试 |
| **修改已合旧卡的 `tests/acceptance/<旧卡>/`** | 独立出题方（严禁写码方碰） | 独立审核席核验“旧前提确已变更且新断言强度 ≥ 旧断言” | 李白裁定留痕（若涉及降级则须报亮圳） | 写码方、主会话严禁代改测试 |
| **物理隔离豁免（写码进 `ts-*` 树）** | **永久禁止，0 例外** | Git 树级门禁机械拒合 | **不设审批口子** | 任何人（含李白与主会话）不得口头批准绕过 |
| **产品方向/玩法手感/世界观争议（如纬度日照、存粮天数、怪物组织、工期重估）** | 主会话/李白整理大白话选项 | 独立审核席核查是否与北极星冲突 | **亮圳本人（「产品拍板」）** | 主会话与李白严禁以“技术裁定”名义代拍 |

#### 3. 门禁防自残四条技术锁
1. **门禁不引用被测代码**：解除 `tools/accept/detectors/typed_pos.mjs:23` 对 `server-plugin/kernel/handles.mjs` 的直接 import，改读独立 schema，防止改业务代码同时改坏门禁判据。
2. **门禁自身受同类检查**：`tools/`、`client/`、根脚本全部纳入 AST 无吞错、无 CJK 正则、无死引用扫描，彻底终结“工具层豁免”。
3. **每日独立复核不信自述**：保留并强化每日独立审核（Gemini）直接跑实测脚本（Live Exploit + CPU Profile + 30-Day Soak + Git Tree Isolation Scan），只要主线回归任何 P0，自动拉响停线警报。
4. **`master` 分支保护闭环**：修复合并提交校验规则（明确 GitHub PR Merge Commit 使用自动化校验或要求 PR 合并模板统一带 `角色：合并` + `标识：` + `卡分支：`，杜绝合完 PR 后 `master` 自身 CI 变红）。

---

## 五、分阶段实施顺序、拆卡清单与验收标准

> **铁令：第 0 阶段（紧急止血）未完成前，暂停合入 PR #59（`S2-N1`）及其他新业务卡！** 否则把 10.5 秒/天且 7 天全城团灭的代码叠在 14 秒开局+红灯 master 之上，全队将被彻底拖死。

### 第 0 阶段：紧急止血（1 天内优先完成，先救活主线与 CI）

| 卡号 | 目标与范围 | 验收标准（硬指标，可机验） | 备注 |
|---|---|---|---|
| **FIX-0A（止血卡：修复 `master` CI 红灯 + 砍双跑 + 封 `cloud-test` 假绿 + 锁物理隔离）** | ① 修 `ci.yml`：`push` 仅限 `master`，PR 走 `pull_request`（立减 50% CI 耗时）；修合并提交角色行校验使 `master` 转绿；接入 `node tools/bake/build-grid.mjs --check` + `.gitattributes` 锁 LF；<br>② 修 `cloud-test.yml`：汇总步在任一测试步非 `success` 时 `exit 1`，彻底消灭假绿；<br>③ 升级 `card-archive.mjs`：`角色：写码` 提交树（及父树）含 `tests/acceptance/<card>/` 一律拒合；<br>④ 把 `docs/状态快照.generated.md` 从普通 PR 必冲突文件改为仅 `master` post-merge 自动更新（或拆离动态在途段），解除串行合入死锁。 | 1. `origin/master` CI 变绿；<br>2. 推 PR 仅触发 1 趟 CI（非 2 趟）；<br>3. 构造故意违规用例：① 写码提交树含本卡验收目录必须被 `pre-push` 拒；② `cloud-test` 模拟单测失败必须整体红灯；<br>4. 两个并行 PR 互不因状态快照冲突。 | 立刻解除全队 45 分钟双跑与隔离失守 |
| **FIX-0B（止血卡：内核写守卫 + `scheduler` 事件落簿 + `dim()` 继承修复）** | ① `storage.mjs#writePath`/`setEntityProp`/`createEntity` 强制执行 `modifiable: false`、全类型 `checkValue`（含 bounds/finite）、`pathTypes`、`keyKinds` 校验，并给各域写者接入不可伪造 `writerCap`；<br>② `transaction.mjs:248` `fact.set` `delta` 改经 `dim()` 读基值 + 有限数硬校验；<br>③ `scheduler.mjs:45-50` 推进事务的 `r.events` 全部写入 `doc_log`；<br>④ `dimensions.mjs#readBase` 复用 `classRowsOf` 完整支持 `extends`/`classesFrom`/`precedenceGroups`（加载期预展平缓存）；<br>⑤ 统一新建实体入口，消灭 `terminate.mjs:283`/`outfit.mjs:169` 绕过 `instantiate`。 | 1. 实跑本报告全部 Live Exploit 全部被拒：`birthMinute=-999999` 拒、`adultMassKg=-500` 拒、`fatKg delta:1` 不写入 `NaN` 且 `saveSlot` 正常；<br>2. `advance()` 中 `txEmit` 的事件 100% 出现在 `logBook.entries` 且重放一致；<br>3. 全仓 245 个 `org.json` 行经 `dim()` 读 `charter`/`covert` 100% 成功；<br>4. 全量单测 + 故障注入用例全绿。 | 堵住全部 3 个 P0 内核漏洞 |
| **FIX-0C（止血卡：性能急救，把 14 秒开局压回 < 2 秒、CI 从 45 分钟压回 < 12 分钟）** | ① `kernel/dimensions.mjs` 新增非抛错 `tryDim`，全仓 7 处 `tryDim`/`authored`/`cellDim` 迁移并禁止 `try { dim } catch`；<br>② `holdings.mjs` `edgeIndex` 改为事务内增量更新（带 undo），消灭 $O(N^2 \log N)$；<br>③ `registry.mjs#ruleValue` 加载期预校验冻结为 $O(1)$ 查表；<br>④ `materialize.mjs` 建 `unit → sites` 烘焙索引、`govern.mjs` 建反向统治索引修复 `circle.mjs#siteView`；<br>⑤ `index.mjs#loadSlot` 去掉重复 `mountKernel`。 | 1. 实测 `init + preOrigin_menu + act_choose_origin` 总耗时 **`<= 2.5s`**（较当前 14.0s 降 82%+）；<br>2. V8 Profile 中 `KernelError` 占比 `< 1%`、`holdings.build` 占比 `< 1%`；<br>3. CI 单趟全量耗时回落至 `< 15 分钟`；<br>4. 新增 1× vs 10× 规模扩展性能门禁测试通过。 | 立即把开局拉回 3 秒红线内 |

### 第 1 阶段：永久防妥协门禁与结构根治（拆 3 张治理卡）

| 卡号 | 目标与范围 | 验收标准（硬指标） | 备注 |
|---|---|---|---|
| **GOV-PERM-1（全仓零豁免 AST 正则/吞错/死引用门禁）** | ① `state-owners` `rxNamespaces` 结构化出 `args`/`setFields`，彻底删除 `handles.mjs:271,276` 中文正则；<br>② 删 `typed_pos.mjs` 正则 JSDoc，改用 TypeScript Compiler API；改 `e2e-wire-cut` 读 JSON、`convert-people` 改 JSON 读写、`card-archive` 规矩迁 JSON schema；<br>③ 取消 `regexFiles`/`castFiles`/`astExceptFiles` 整文件豁免，改为全仓 AST（含 `tools/` 与 `client/`）零 CJK 正则 + 符号哈希绑定豁免 + 禁止空 `catch`/无分类吞错 + 截断报错；<br>④ 清零 `baseline.json` 61 条僵尸键、`state-owners.json` 134 处死引用、`astro.json` 2 处死引用、`systems.mjs` 死文件、`handles.mjs#KERNEL_MODULES`；加 CI 强制全声明文件实存校验。 | 1. 全仓非测试代码 CJK 正则 **0 处**；<br>2. `baseline.json` 僵尸槽 **0 条**、`state-owners` 死引用 **0 处**；<br>3. 独立模型提交的 8 个绕过用例（把正则搬去新叶子文件、多行拆 JSDoc `any`、空 `catch`、新增已删文件豁免等）**100% 被拦**；<br>4. `tools/accept` 不再 import `server-plugin/`。 | 彻底封死 5.2 / 5.10 / 5.11 / 5.17 绕过路径 |
| **GOV-PERM-2（存档分片、日志封段、临时文件零泄漏与宿主并发安全）** | ① `save.mjs` 落实 `logSegments` 封段与按域/单元分片，把 `grid-w0` 指纹纳入 `manifest` 校验；<br>② `tools/host/serve.mjs` 加请求串行互斥队列与异常兜底；`client/app.mjs` 防连点 + 日志上限 200 条；`client/bootstrap.mjs` 改为分块 `FileReader`/Base64 导入；<br>③ 全仓测试迁入统一临时根清理并加 CI 临时目录净增为 0 门禁（清理 `F:/temp/` 需报李白/按 02:48 授权执行）；<br>④ 清理 9 处 `CLAUDE.md` / `现行有效裁定.json` 过期冲突并收口 `governance-policy.json`。 | 1. 选来历后单槽存档体积 **`< 2.0 MB`**（较当前 13.2 MB 降 85%+）；<br>2. 并发连发 20 个 POST 菜单请求 0 崩溃、状态与串行一致；<br>3. 50MB 模拟导入包浏览器编码 `< 200ms`；<br>4. `test:all` 后临时目录净增 **0**。 | 根治 5.12 / 5.13 / 5.14 / E4 / E5 |
| **GOV-PERM-3（RX 精确数值语义 + `det-math` 边界修正）** | ① `kernel/rx.mjs` 算术运算改精确有理数或统一高标度中间计算，消灭乘法次序影响第 5 位；<br>② 修复 `det-math.mjs#cosTurns` 90°/270° 精确零点；`season.mjs:173` 补除零守卫并修正 `astro.polarLatitudeCapDeg` 值域为 `(0, 90)`；<br>③ 清理 `det-math`/`handles`/`named-structs`/`types` 中的无用死导出，并加 CI 符号级生产可达性门禁。 | 1. RX 属性测试验证 `a*b*c === c*a*b` 对 100 组随机小数精确成立（`S2-HH1` 恢复卷文精确整式手算期望，不再拟合截断误差）；<br>2. `daylightAt` 在 `[-90, 90]` 闭区间全点无除零且极昼/极夜精确；<br>3. `server-plugin/` 未登记的 0 生产调用导出降为 0。 | 根治 5.16 / E6 |

### 第 2 阶段：真实游戏闭环与生态可活（合并 `N1` + `HH1` + `HH2` + 数据补全 + `G1a` + 玩家行动）

| 卡号 | 目标与范围 | 验收标准（硬指标） | 备注 |
|---|---|---|---|
| **REAL-1（`S2-N1` 性能分层改造 + `S2-HH` 60 种食饮材料 DeepSeek 补表 + `S2-HH1/HH2` + `S2-G1a` 联合闭环）** | ① `S2-N1` 必须在干净的 `feat/s2-n1` 分支（无验收目录）重写 `needTick` 接入 `simTierOf` 分层与缓存策略，并修复玩家化身死亡 `settleBody` 崩溃；<br>② **强制用 `deepseek-flash` 执行机械补表卡**，补齐 `item.json` 全部食物/饮品（含 `item_water`/`item_bread`/`item_ration` 等 60+ 项）`material`；<br>③ `S2-N1`、`S2-HH1`、`S2-HH2`、`S2-G1a` 按真实生存依赖连合，确保开局家户有存粮、可取水、可进食。 | 1. **Real-Play 30-Day Soak Gate 必过**：选来历后推进 **30 天**，耗时 **`<= 6 秒`（`< 200ms/天`）**、0 崩溃、0 `NOT-READY`、白石镇+5 村居民 30 天无成批非正常饿死/渴死；<br>2. 账本守恒、回放 `saveDigest` 逐字节一致；<br>3. `S2-N1` 物理隔离 100% 合规（0 笔违规树提交）。 | 彻底根治 E2（7 天全灭）与 10.5s/天慢崩 |
| **REAL-2（真实玩家可玩动作与多物种/显示层竖切片）** | 打通玩家在菜单里真正能玩的核心动作闭环（移动/邻村、吃喝、买卖/估值接入真实动作而非孤岛、做工/练技能），接入 `outputGate` 显示叙述与事件流展示。 | 真人打开 `npm start` 浏览器页面，能完成「选来历 → 看周围与时间 → 移动 → 吃喝 → 做工/交易 → 推进多日 → 存读档」全流程零报错。 | 彻底根治 E1（只剩等待一个动作） |

---

### 需要亮圳「产品拍板」的集中决策清单

以下 6 项涉及产品方向、玩法数值与规则授权，本报告不擅自代定，标 **「产品拍板」** 呈报亮圳一次性拍板：

1. **【产品拍板・优先级总令】是否批准立刻暂停 `S2-N1` 等新业务卡合入，先用 2–3 天集中打完「第 0 阶段止血（FIX-0A/0B/0C）+ 第 1 阶段永久门禁（GOV-PERM-1/2/3）」？**（若不先止血，每多合一张新卡都在扩大 14s 开局、45m CI 和内核裸奔债。）
2. **【产品拍板・防妥协审批权】是否确立「凡放宽硬规则、新增/延长豁免、上调基线、改动 `.github`/`tools/accept` 门禁核心，均须亮圳本人批准，主会话与李白无权自批」的永久治理权责？**
3. **【产品拍板・日照系统方向】`S2-R1a` `daylightAt`（`season.mjs:148-185`）是保留真实地球球面纬度公式（`latitudeDeg`），还是与 `K1127-REGION` 季节一致改按地区自定义方案（支持极昼秘境、永夜地等奇幻设定）？**
4. **【产品拍板・开局生存与经济节奏】`S2-HH2` 开局家户存粮天数 `coverDays`（如 30 / 60 / 90 / 120 天）与 `S2-G1a` 取水工时占比，是否定为先按文献暂定值试玩后再调，还是直接定具体档位？**
5. **【产品拍板・世界规模与内容补全】① 陇渠郡 5.9 万无名居民 + 其余 30 郡人口是否立项按设定自动生成（`S2-A0p`）；② `S2-TP1` 为 6 处怪物社会新建自治组织行是否认可（需同步修改 `K1127-TPDEFAULTS`）；③ 积压多日的长生种 P1–P7 与世界尺寸中档/大档选择。**
6. **【产品拍板・阶段 2 真实工期】** 叠加上述止血与永久根治工程后，12-05 与 12-07 均已确定不可达；如实重估阶段 2 真实收尾窗口为 **12-12 ~ 12-16**，请确认接受该节奏或指示收窄 MVP 范围。

---

**附录：关键实核命令留痕**
- 5.1 Live Exploit & `NaN` 崩存档：`node .../scratch/runtime-probe.mjs F:/dnd-worktrees/dnd/main-session` & `fact.set fatKg delta:1 → saveSlot()`（实锤 `E-DET-NONFINITE`）
- 5.2 全仓正则 AST 扫描：`node .../scratch/static-audit.mjs F:/dnd-worktrees/dnd/main-session`（`parseErrors: 0`，211 条正则，15 处文字/文本/JSDoc/JSON 解析实锤）
- 5.3 V8 CPU Profile：`node .../scratch/profiler.mjs`（`preOrigin_menu` 5,415ms / `KernelError` 80.6%；`act_choose_origin` 10,007ms / `KernelError` 50.1% + `holdings.build` 13.3%；`feat/s2-n1` `advance_2_days` 20,362ms）
- 5.4 `dim()` 继承实测：`dim(engine, state, 'org', 'org_realm_main', 'charter')` → `E-DIM-UNKNOWN-READ`
- 5.6 Git 树物理隔离全量审计：`node .../scratch/audit-56-517.mjs`（`origin/master` 8 笔 + `feat/s2-n1` 5 笔）
- 5.7 生产魔法数 AST 核查：Acorn 遍历 `server-plugin/` & `client/`（`server-plugin: 0`, `client: 0`; `tools: 256` 中 6 处无源阈值）
- 5.12 墙钟/随机扫描：`server-plugin/` 0 处；`cosTurns(90, 360) = 1n`
- 5.13 临时目录与分支计数：`F:/temp` `304,865` 项；远端分支 `89` 个（`ci-run/*` 16 个）；单槽存档 `13.17 MB` / `23.25 MB`
- 5.16 不可达文件与零调用导出：Acorn 导入图 `server-plugin/systems.mjs` 不可达；103 个导出 `prodCallers === 0`；38 处生产未建桩
- 5.17 僵尸基线与死引用：`baseline.json` `61 / 227` 僵尸键；`state-owners.json` `134` 处已删文件引用；`git log -S SET_FIELD` 追溯 `d85d0c3ad → b5970c5ae`
