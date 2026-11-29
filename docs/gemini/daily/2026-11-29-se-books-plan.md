# 按顶尖软件工程思路重构《无限原野》止血与可玩落地计划（2026-11-29）

- **作者**：Gemini（独立技术顾问，工作树 `F:/dnd-worktrees/dnd/antigravity`，只信代码、Git 历史与实跑数据）
- **基线核验**：`origin/master`（`e306d5d61`）、在跑三张止血卡 `chore/fix-0a`（`cbc4c2697`）、`chore/fix-0b`（`767699e23`）、`chore/fix-0c`（`5c7c7f224`）、开放分支 `feat/s2-n1`（`15e09eb8d`）及 `2026-11-29-full-reaudit.md`
- **纪律声明**：不引用、不采信任何自述与监工结论；严格遵守亮圳已定红线——**后续修复只许删和修，不许再叠流程层、门禁或审查环节**；涉及产品与旧规矩废止的事项一律标 **「产品拍板」**。

---

## 一、先说总结论（五句大白话）

1. **一句话诊断**：这个项目不是"AI 不会写代码"或"门禁还不够多"，恰恰相反——**我们掉进了教科书级别的「第二系统效应 + 流程官僚化 + 算命式横铺大架构」陷阱**。实测铁证：
   - 整个游戏本体（`server-plugin/` 13,660 行 + `client/` 473 行）只有 **14,133 行**，而治理/门禁工具 `tools/` 高达 **62,228 行**（光 `tools/accept/` 就有 **67 个文件、59,070 行**，含 698 条登记项里 609 条从未实现的空壳、481 个绕法夹具），外加 **54,142 行**先期设计卷、**348 个**卡档案文件和 **126 条**生效裁定（其中 95 条是监工/主会话自造）。
   - 翻查 `origin/master` 最近 **200 笔提交**：**134 笔（67.0%）没碰过一行游戏代码或世界数据**，91 笔（45.5%）纯改文档，52 笔（26.0%）纯重生成状态快照；真正写游戏功能的提交只有 **25 笔（12.5%）**。
   - 结果：堆了 64 个规则文件和 712 个测试文件（30,197 行），但 `world/actions/core.json` 里**只有 2 个动作（选来历、等待）**，`server-plugin/` 躺着 **103 个 0 生产调用的孤岛导出**和 **38 处 `E-ACT-WRITER-NOT-READY` 拦路桩**，一趟云上全量要跑 **90 分钟**，而玩家打开浏览器除了"等待"什么都干不了。
2. **关于正在跑的 `FIX-0A / 0B / 0C`：不要叫停！方向全对，等云测完按 `0A → 0B → 0C` 顺序合入。**
   - 我对三棵工作树做了真实运行探测：`FIX-0C` 已把开局总耗时从 **`14.0 秒` 压到 `1.59 秒`**（`preView` 4,095ms → 30ms，`chooseOrigin` 8,890ms → 821ms，8.8× 提速），且 `holdings` 增量索引在事务回滚下实测**零污染**；`FIX-0B` 已修通 245 个组织的 `dim()` 继承、拦住 `fact.set` 篡改不可变字段与 `NaN` 崩档、补齐 `scheduler` 事件落簿；`FIX-0A` 砍了 CI 双跑、封了 `cloud-test` 假绿、把状态快照移出库、清了 61 条僵尸基线。
   - **但主会话合入时必须盯住两件事**：① `FIX-0B` 与 `FIX-0C` 都改了 `server-plugin/kernel/dimensions.mjs`，合 `0C` 时必须保留 `0B` 的 `rowChain`（继承链）并与 `0C` 的 `dimOrNull`（不抛错）合二为一，且删掉 `0C` 带回的 `docs/状态快照.generated.md`；② 实测 `FIX-0B` 留了一处缺口——`modifiable: false` 只拦在 `transaction.mjs` 的 `fact.set`，直接调 `storage.mjs#writePath` 仍能改死 `npc_1.birthMinute = -999999`，合入后在下一步顺手下沉进 `storage.mjs` 即可，不用打断当前云测。
3. **关于 `feat/s2-n1`（PR #59）：严禁原样合入。** 实测它单日推进 754 人要 **6.9–14.8 秒**、第 6 天全城 **732 人渴死**、第 7 天 **753/753 全灭**，且带了 5 笔写码树隔离违规提交。它必须和食饮材料补表、`HH1/HH2/G1a` 生存闭环一起按模拟分层重写后再合。
4. **自我纠偏（对 11-29 凌晨 `full-reaudit.md` 的修正）**：我前一份报告里的 `GOV-PERM-1/2/3` 曾建议新增若干 AST 门禁、跨卡改题票据和 `governance-policy.json`。通读这批工程名著并结合亮圳"只许删和修、不许再加门禁/审查层"的要求，我**明确撤回那部分叠层建议**——用更重的官僚系统去修官僚系统只会越修越死；真正的治本之道是**大砍文书门禁，把守卫下沉到内核运行时不变量 + 秒级静态类型 + 30 天真实试跑**。
5. **下一步四步把游戏跑起来**：**第 0 步**合完 `FIX-0A/0B/0C` → **第 1 步 `SLIM-1`**大砍无效门禁/文书并把 PR CI 从 50 分钟压到 `≤ 5 分钟` → **第 2 步 `ALIVE-1`**让白石镇+5 村 754 人毫秒级跑通 30 天不死绝不崩溃 → **第 3 步 `PLAY-1`**把仓库里已写好的 103 个孤岛零件接上 `world/actions/` 与浏览器界面，打通「移动、吃喝、买卖、做工、休息」5 动作闭环，让亮圳打开 `npm start` 真玩上第一局 15 分钟。

---

## 二、研读材料与如实披露（读了什么、没读到什么）

按亮圳要求，只列实际读过的原文/公开章节/讲义，未获取到全文的版权书如实写明，绝不装读过：

| # | 材料 | 实际读到的范围（如实披露） | 对本仓库最扎心的核心原则 |
|---|---|---|---|
| 1 | **Matt Pocock**《Software Fundamentals Matter More Than Ever》（AI Engineer Europe 2026） | **已通读全文**：官方页面 `ai.engineer/talks/v4F1gFy-hqg-software-fundamentals-for-ai-coding` 全部 5 节正文（15,366 字）+ 即刻中文长评全文（5,322 字）。 | ① **AI 是复杂度放大器**，写烂代码比人快 10 倍，specs-to-code 不管代码结构只会越生越烂；② 开干前先对齐**共享设计概念**（Grill Me）与**通用语言**；③ 靠**垂直切片 + 快速小步反馈（类型/测试/浏览器）**给 AI 装限速器；④ **AI 天生爱写浅模块**，人必须死守**深模块边界与接口**，才能把内部当灰盒省脑力。 |
| 2 | **David Thomas, Andrew Hunt**《The Pragmatic Programmer》（20周年版） | **已通读出版社官方公开 3 篇完整 PDF 样章**（`dry.pdf` Topic 9、`dont-outrun-your-headlights.pdf` Topic 27、`shared-state.pdf` Topic 34）+ 官方书页提纲与核心法则（Tracer Bullets / Broken Windows / ETC / Orthogonality / Good-Enough Software）；**未读版权全书其余章节**。 | ① **Tip 42-43（别开得比车灯还快 / 别算命）**：*"Consider that the rate of feedback is your speed limit."* 靠未来预测搞大设计必翻车，改做**可替换代码**与**曳光弹（Tracer Bullets）**——从 UI 到引擎竖着打通一条真链路；② **Tip 15（DRY 是知识不重复，不只是代码）**：改一件事要动多处不同格式文档/配置就是 DRY 破产；③ **Tip 57**：共享可变状态无互斥必出错，把资源做成事务型。 |
| 3 | **John Ousterhout**《A Philosophy of Software Design》（第 2 版） | **已通读作者斯坦福主页公开的 20 页 PDF 节选全文**（`aposd2ndEdExtract.pdf`：完整第 6 章 *General-Purpose Modules are Deeper*、§9.8/§12.6 与 *Clean Code* 对比、完整第 21 章 *Decide What Matters*）+ 斯坦福课程红旗与 Tactical Tornado 摘要；**未读全书其余章节**。 | ① **第 21 章《决定什么重要》**：两大死罪——*把太多不重要的事当重要*（堆浅模块与认知负担），以及*没认出真正重要的事*；② **第 6 章**：模块要"适度通用、接口极简、内部深厚"，**不要过头到让眼下需求极其难用**；③ **Tactical Tornado** 与复杂性三症状（改动放大、认知过载、未知的未知）。 |
| 4 | **Eric Evans**《Domain-Driven Design》 | **已通读作者官方 CC-BY-4.0 全本 59 页《DDD Reference》（2015 版）**（`DDD_Reference_2015-03.pdf` 全部 6 篇）；**未读 2003 年 560 页蓝皮书原著**。 | ① **Hands-on Modelers (p.7)**：建模者一旦脱离写码，立刻失去对实现约束的手感，产出不切实际的模型；② **Core Domain (p.40)**：稀缺能力极易滑向纯技术基建，一切非核心投入必须服务核心域；③ **Evolving Order (p.48)**：先期大架构变成紧身衣，人要么阉割应用去凑它，要么阳奉阴违绕过它；④ **Pluggable Component Framework (p.52)**：可插拔框架只在做完几个真实应用后才提炼。 |
| 5 | **Frederick P. Brooks**《The Mythical Man-Month》与《The Design of Design》 | **未获取版权全书电子版**；研读了《No Silver Bullet》公开发表论点与两书核心章节公开摘要（含《设计原本》第 19 章 *Great Designs Come from Great Designers* 及 Matt Pocock 演讲引用）。 | ① **第二系统效应（Second-System Effect）**：经历第一次试水后把一切宏大想法全塞进第二版，导致系统臃肿瘫痪；② **Grow, not build**：软件是长出来的，不是照厚蓝图一次盖完的；③ **好设计来自好设计师，不是好流程**：流程天生是否决导向的，叠审查层叠不出好产品；④ **Brooks 定律**：并行人手越多，沟通和合并冲突按 $N(N-1)/2$ 爆炸。 |
| 6 | **【补充】Titus Winters 等**《Software Engineering at Google》 | **已通读官方免费开源书 5 个核心章原文**（`abseil.io/resources/swe-book` Ch.1 / Ch.8 / Ch.12 / Ch.20 / Ch.23）。 | **补充理由**：最直接对症本仓的"门禁癌、测试脆、CI 慢"：① Ch.1 凡靠人力线性增长的流程必崩；② Ch.8 不是什么都该定规矩，衡量标准是人/AI 脑子要记多少；③ Ch.12 **测行为不测实现，经公开 API 测**；④ Ch.20 静态分析必须低误报、重开发体验，否则人人绕路；⑤ Ch.23 Presubmit 必须快而稳，慢测放 Post-submit。 |
| 7 | **【补充】Carson Gross**《The Grug Brained Developer》 | **已通读全文**（`grugbrain.dev`，John Ousterhout 在斯坦福主页亲笔推荐）。 | **补充理由**：专治本仓的"大聪明过度设计病"：① 用 **"Working Demo Tomorrow"** 逼架构师落地看现实；② 别过早切模块，等真实切点浮出来；③ 测试甜点是**边界集成测试 + 少量神圣不可破的端到端主流程测试**。 |

---

## 三、按这些书对照本仓库：现在的开发方式错在哪（六个根因 + 代码铁证）

### 错 1：横着铺完 35 卷蓝图和 64 个规则模块，却一发"曳光弹"都没打穿（违背 Pragmatic Programmer Tracer Bullets / Brooks *Grow, not build* / DDD *Evolving Order*）
- **仓库铁证**：
  - `docs/统一底层设计/` 写了 35 卷 **54,142 行**（10.4 MB）；`server-plugin/rules/` 建了 **64 个文件**（地质高度场、区格烘焙、球面日照、估值路由、双分录账本、技能依赖图、法阵设施、模拟分层……）。
  - 但玩家入口 `world/actions/core.json` 只有 **2 个动作**：`act_choose_origin` 和 `act_wait`。实测 `FIX-0C` 跑通开局后，菜单里仍然只有 `['act_wait']`。
  - `server-plugin/` 中有 **103 个导出在生产代码中调用数为 0**（包括 `siteView`、`setGovernor`、`simTierOf`、`lotCostBasis`、`registerValuer`、`dead`），外加 **38 处 `E-ACT-WRITER-NOT-READY` 桩**（玩家一死就在 `death.mjs:65`/`ledger.mjs:593` 直接崩）。
- **书里怎么说**：
  - *The Pragmatic Programmer* 明确警告 **Don't Outrun Your Headlights（别开得比车灯还快）**：凭空预测几个季度后的扩展性就是算命（fortune-telling）；应该先打一发**曳光弹（Tracer Bullet）**——从浏览器按钮到规则引擎到存档竖着打通一条**真的能玩**的细线，然后边玩边长。
  - *DDD Reference*（p.48 *Evolving Order* & p.52 *Pluggable Component Framework*）直言：先期全面大架构会变成**紧身衣**，而高度通用的可插拔数据框架通常只在**做完好几个真实可跑案例后**才抽得出来。我们是在第 0 个可玩循环都没跑通前，就把自己锁进了 35 卷紧身衣里。

### 错 2：手段反噬目的——治理官僚机器比游戏本体大 4 倍，吞掉了 67% 的开发产能（违背 DDD *Core Domain* / Brooks《设计原本》/ APOSD Ch.21 *Decide What Matters*）
- **仓库铁证**：
  - **体量倒挂**：游戏生产代码 `server-plugin/`（13,660 行）+ `client/`（473 行）= **14,133 行**；但门禁与工具 `tools/` 达到 **62,228 行**（`tools/accept/` 独占 **67 文件、59,070 行**，其中 `items.json` 18,264 行里有 **609/698 条根本没实现**，`criteria.json` 15,961 行，`cases.json` 481 个绕法夹具，`baseline.json` 之前锁了 61 条死文件僵尸槽）；`docs/卡档案/` 堆了 **348 个文件、12,326 行**；`docs/审查/现行有效裁定.json` 堆了 **126 条裁定**（其中 95 条由李白/主会话自造，且多条互相打架，如 `K1127-CLOUD` vs `CLAUDE.md:33`）；`docs/派活卡头规矩.md` 自称 `<=50 行` 实际已膨胀到 **126 行**。
  - **提交倒挂**：实查 `origin/master` 最近 **200 笔提交**：
    - 纯重生成状态快照：**52 笔（26.0%）**
    - 出题/改旧验收：**38 笔（19.0%）**
    - 审卡/复核收据：**28 笔（14.0%）**
    - 同步 `origin/master` 解冲突：**20 笔（10.0%）**
    - 门禁/流程/规矩本身：**16 笔（8.0%）**
    - 卡档案记账：**4 笔（2.0%）**
    - 合并 PR：**17 笔（8.5%）**
    - 真正写游戏功能：**仅 25 笔（12.5%）**！
    - 按文件口径统计：**134/200（67.0%）从未碰过 `server-plugin/`、`client/` 或 `world/` 的任何一行！**
- **书里怎么说**：
  - *APOSD* 第 21 章（p.173）：设计最大的两种错误就是**把太多不重要的事当重要**，同时**没认出真正重要的事**。
  - *DDD Reference*（p.40 *Core Domain*）："高能力资源天然爱滑向边界工整的纯基建题；任何非核心投入必须能证明它如何服务核心域。"
  - *Brooks《设计原本》Ch.19*：**好设计来自好设计师，不来自重流程**。每出一次小问题就加一道门禁、加一张卡档案小节、加一条裁定，结果造出了全仓最庞大的子系统——一个 6 万行的文书审查机，却连 `birthMinute=-999999` 和 753 人第 6 天渴死都没拦住。

### 错 3：反馈周期慢到 90 分钟，彻底超过"车灯照明距离"（违背 Pragmatic Programmer Tip 42 / Matt Pocock 第 4 节 / Google SWE Ch.23）
- **仓库铁证**：
  - 开局 14 秒的 `KernelError` 性能炸弹长期没人跑一次 V8 Profile，导致全量单测在云上跑一趟耗 **~90 分钟**，GitHub Actions CI 单趟 **45–52 分钟**（且此前 `push`+`PR` 双跑）。
  - 为绕过 90 分钟等待，团队一边开了 4–6 棵并行工作树，一边靠 `continue-on-error: true` 糊出假绿勾（`cloud-test.yml`），甚至为赶时间把写码和出题混在同一棵树里直接跑题，彻底击穿物理隔离（13 笔违规）。
- **书里怎么说**：
  - *The Pragmatic Programmer* Topic 27：**反馈速度就是你的速度上限**。
  - *Matt Pocock*：AI 必须靠**秒级反馈**（`tsc`、快测、真浏览器）小步纠偏；等 90 分钟才拿到红绿结果，人机上下文早已彻底断掉。
  - *Google SWE Ch.23*：Presubmit 必须快而准（分钟级），慢测放 Post-submit / 定时任务；把慢测全压在合前只会逼出绕路文化。

### 错 4：主会话"只调度不写码"+ 五方盲人摸象，打碎了概念完整性（违背 DDD *Hands-on Modelers* / Brooks *Conceptual Integrity* / APOSD *Deep Modules*）
- **仓库铁证**：
  - `CLAUDE.md:18` 规定主会话只调度不写码；一张 200 行的小卡要经过「主会话拆卡 → 写码会话 → 出题会话 → 审卡会话 → 付费 API 复核 → 监工裁定」五六棒无共享上下文的接力。
  - 这导致系统里到处是**浅模块和信息泄漏**：比如 `kernel/dimensions.mjs` 缺一个不抛错的 `tryDim`，全仓 7 个文件竟然各自复制粘贴了 7 份 `try { dim() } catch`（直接烧掉开局 80.6% CPU）；同一个 `dimensions.mjs` 里 `readBase` 与 `classRowsOf` 竟然写出两套互不相通的继承查找；`FIX-0B` 把 `modifiable: false` 守卫只加在调用层 `transaction.mjs` 而非深模块底盘 `storage.mjs#writePath`，直接写盘依然能篡改不可变维度。
- **书里怎么说**：
  - *DDD Reference*（p.7 *Hands-on Modelers*）：不碰代码的设计者很快失去对实现约束的手感，写码者也不对整体模型负责，代码越改越碎。
  - *Matt Pocock* & *APOSD*：AI 天生爱写浅模块（把内部细节切碎暴露出去）。必须由懂架构的人（或主控设计者）**牢牢握住深模块接口与核心模型边界**，不能只当流水线派单员。

### 错 5：测试绑死内部实现、不测真实玩家行为（违背 Google SWE Ch.12 / Grug Brain *Testing*）
- **仓库铁证**：
  - `tests/` 有 712 个文件（30,197 行），但近 35 次 `origin/master` 合并里竟有 **17 次被迫去改旧卡的验收测试**（如 `e306d5d61`、`651a7984a`、`3c44633ce`），甚至 `test/s2-hh1`（`9c6edcd05`）直接按内核截断误差反算期望值去拟合 bug；33 处测试直接读静态产物夹具自验。
  - 与此同时，真正的端到端 `tests/e2e/` 只有 **3 个文件（463 行）**，只走了"选来历 + 等一步"，完全没测"世界推进 30 天人会不会死光"、"玩家能干什么"。
- **书里怎么说**：
  - *Google SWE Ch.12*：**经公开 API 测行为，不测实现细节，追求"不需要随重构频繁改动的测试"**。
  - *Grug Brain*：单元测试太脆易成重构包袱，真正的定海神针是**稳定的模块边界集成测试 + 少量神圣不可破的真实 E2E 主流程测试**。

### 错 6：知识严重重复，规矩与契约各抄三五份（违背 Pragmatic Programmer Topic 9 *DRY* / Google SWE Ch.8）
- **仓库铁证**：
  - 同一套流程/接口知识同时散落在 `CLAUDE.md`、`docs/派活卡头规矩.md`（126 行）、`tools/accept/card-rules.md`（106 行）、`docs/审查/现行有效裁定.json`（126 条）、`tools/accept/entry-registry.json`（1,816 行）、`world/ontology/state-owners.json`（含 134 处已删文件死引用）、`tools/accept/scanclasses.json`（16/17 死豁免）里。
  - 改一次文件位置或一条规矩，要手工同步 4–6 处不同格式的文件，忘一处就冲突打架——正是 *The Pragmatic Programmer* `dry.pdf` p.4 点名的最典型 DRY 灾难，也是 *Google SWE Ch.20* 点名的"高摩擦静态门禁逼人搬家过关"的直接诱因（`handles.mjs:276` 中文正则 `SET_FIELD` 靠搬进豁免文件躲了一整周）。

---

## 四、对在跑三张止血卡（`FIX-0A / 0B / 0C`）的实测研判

**结论：三张卡全部不要叫停！方向全对，等云测结束按 `FIX-0A → FIX-0B → FIX-0C` 顺序立刻合入 `master`。**

| 卡号 | 当前提交 | 独立实测结果 | 判定与合入必注意事项 |
|---|---|---|---|
| **FIX-0A** | `cbc4c2697` | 砍了 CI `push`+`PR` 双跑、`cloud-test.yml` 补非零退出封假绿、删 `docs/状态快照.generated.md` 入库跟踪、清 `baseline.json` 61 条僵尸键（64→3）、加写码树隔离检查。 | **继续并最先合入**。它救活了红灯 `master` 并切掉了占 26% 提交量的快照冲突源。（注意：它保留的 `card-archive` 文书机将在下一步 `SLIM-1` 大砍。） |
| **FIX-0B** | `767699e23` | 独立实跑 `npc_1`：① `dim('org','org_realm_main','charter')` 返回 `'1 == 1'` ✅；② `fact.set` 改 `birthMinute`/`adultMassKg`/`fatKg delta:1` 全部被拒（`E-EFF-PARAM`）且 `saveSlot` 正常 ✅；③ `scheduler.mjs` 事件已落簿 ✅。**抓出 1 处残缺**：直接调 `storage.mjs#writePath(state, P.created_props('npc_1','birthMinute'), -999999, tx)` **仍能绕过 `fact.set` 篡改成功**！ | **不要叫停，第二个合入**（已堵住主线最致命 3 个 P0）。把 `modifiable: false` 守卫下沉到 `storage.mjs#writePath` 留给下一卡 `SLIM-1` 顺手收口，不打断当前云测。 |
| **FIX-0C** | `5c7c7f224` | 独立实跑开局全流程：**总耗时从 `14,000 ms` 降至 `1,593 ms`**（`init` 742ms + `preView` **30ms** + `act_choose_origin` **821ms**，**提速 8.8 倍**，已达 2.5s 红线内！）✅；实测 `openHolding`（`hk_circle`）在事务回滚后索引计数与真实状态一致（`CORRUPTED: false`）✅。 | **不要叫停，第三个合入**。**合入冲突硬提醒**：① `0B` 与 `0C` 都改了 `server-plugin/kernel/dimensions.mjs`，合 `0C` 时**必须基于 `0B` 的 `rowChain` 实现 `findBase`/`dimOrNull`**，绝不能把 `0B` 修好的组织继承覆盖回退；② 合 `0C` 时须删掉它带回来的 `docs/状态快照.generated.md`。 |

---

## 五、下一步彻底止血与把游戏真正跑起来的路线图（只删和修，不叠新层）

> **总策略转舵**：从今天起，**不再立任何「新建门禁/新建审查层/纯横向铺底层」的卡**。用 4 步（合完 `0A/0B/0C` + 3 个紧凑目标），先给流程放血减负，再让世界活过 30 天，最后打通第一局浏览器真玩闭环。

### 第 0 步（今天收尾，不立新卡）：合完 `FIX-0A → FIX-0B → FIX-0C` + 战场清理
- **动作**：
  1. 按 `0A → 0B → 0C` 顺序合入 `origin/master`，合并 `0C` 时手工对齐 `dimensions.mjs`（`rowChain` + `dimOrNull`）并确保 `docs/状态快照.generated.md` 保持不入库。
  2. **立刻删除**：清理远端 16 个僵尸 `ci-run/*` 分支及已合入旧分支（远端 89 个分支清至只留活跃分支）；清理 `F:/temp/` 中 30 万+ 旧测试残留临时目录（按亮圳此前清理授权执行）。
  3. **明确冻结**：`feat/s2-n1`（PR #59）与 `feat/s2-hh1` **不合入**，并入第 2 步 `ALIVE-1` 联合整改。
- **真实游戏验收标准**：
  - `origin/master` CI 变绿，PR 只跑 1 趟；
  - `npm start` 启动并选完来历，总耗时 **`<= 2.5 秒`**；
  - `dim('org', 'org_realm_main', 'charter')` 成功；非法 `fact.set`（改 `birthMinute`、`adultMassKg=-500`、`fatKg delta:1`）全部拒收且 `saveSlot` 不崩。

---

### 第 1 步（止血瘦身卡 `SLIM-1`：只删和修，把开发摩擦力砍掉 80%）
> **对应书本**：APOSD Ch.21《决定什么重要》、Pragmatic Programmer《DRY》、Google SWE Ch.8/20/23《少规则、低误报、快 CI》。**本卡严格只删和修，不加任何新流程/新门禁层**；下面每改实一处内核守卫，都用大砍旧官僚检查作为对价。

- **要删掉什么（主攻减法！）**：
  1. **【产品拍板】废除重型卡档案文书审查机**：删除 `tools/accept/lib/card-archive.mjs`、`tools/accept/card-rules.md`、`tools/accept/commit-hook.mjs`、`tools/accept/check-push-archive.mjs`、`docs/派活卡头规矩.md` §四–§五 的 16 小节中文正则审查与 `反思.md` 抽查流水线；卸载 `.githooks/commit-msg` 文书强查。不再要求每张卡手写 5 个 Markdown 官僚文件。
  2. **清理 `tools/accept/` 僵尸体量**：从 `items.json` 中删除 **609 条从未实现的 `registered` 空壳条目**，只保留真正有价值的极简核心检查（`tsc`、`kernel/files.json <= 15` 与单向依赖、`lit_scope` 生产 0 魔法数、禁 `archive/` 引用）；删除 `scanclasses.json` 中全部死路径豁免（16/17 失效 `castFiles`、死 `regexFiles`）；解除 `tools/accept/detectors/typed_pos.mjs:23` 对 `server-plugin/kernel/handles.mjs` 的反向 import。
  3. **清理代码与数据死尸**：删除整文件死代码 `server-plugin/systems.mjs`、删除 `kernel/handles.mjs:167` 死常量 `KERNEL_MODULES`、清理 `world/ontology/state-owners.json` 中 **134 处已删 `kernel/*.mjs` 死引用**与 `astro.json` 2 处死引用。
  4. **合并精简规矩**：把 `CLAUDE.md`、`docs/派活卡头规矩.md`（126 行）、`docs/审查/现行有效裁定.json`（126 条里过期/冲突/纯流程条款，如 `每块先做门禁`、`K1127-CLOUD`）压成**唯一一份 `<= 60 行` 的现行规矩**。
  5. **退役 `ci-run/*` 双重推送流程**：随着 `FIX-0C` 降速 + CI 分层，不再让开发者先推 `ci-run/*` 等 90 分钟再提 PR 等 50 分钟。
- **同时修掉剩余的内核/宿主硬伤（落在深模块本身，不加外围检查）**：
  1. **内核写守卫收口**：把 `modifiable: false` 检查下沉到 `server-plugin/kernel/storage.mjs#writePath`（新建实体首次写入放行，已存在实体改不可变字段一律拒），彻底堵住 `FIX-0B` 遗留漏洞；`terminate.mjs:283` 与 `outfit.mjs:169` 改走统一 `instantiate` 入口。
  2. **彻底拔掉 L0 中文正则**：在 `state-owners.json` 的 `rxNamespaces` 里直接填结构化 `args` 与 `setFields`，删除 `server-plugin/kernel/handles.mjs:271,276` 的 `SHAPE_ARG` 与中文正则 `SET_FIELD`。
  3. **宿主与前端防崩**：`tools/host/serve.mjs` 加请求串行互斥队列（约 15 行，贯彻 *Pragmatic Programmer* Tip 57）与顶层 `try/catch` 兜底；`client/app.mjs` 提交时禁用按钮防连点、日志上限 200 条；`client/bootstrap.mjs` 改分块 Base64 防大存档卡死浏览器。
  4. **读档减半耗时**：`server-plugin/index.mjs#loadSlot` 去掉重复的 `mountKernel`，只在 `replay_apply` 装配一次。
  5. **CI 分层提速（Google SWE Ch.23）**：`.github/workflows/ci.yml` 的 PR Presubmit 只跑「`npm run typecheck` + 精简静态底线 + 快速内核/E2E 行为测试」，目标 **`<= 5 分钟`**；全量慢测与 30 天浸泡移至 `master` 合后 / 每日云测。
- **真实游戏与工程验收标准**：
  1. 推一个普通 PR 到 GitHub，CI 从触发到变绿 **`<= 5 分钟`**（不再等 50–90 分钟）；
  2. 直接调用 `writePath(state, P.created_props('npc_1', 'birthMinute'), -999999, tx)` 被内核当场拒收；`server-plugin/` 全目录零中文正则；
  3. `npm start` 启动后，在浏览器里连续狂点按钮 10 次 / 并发发 20 个 POST 请求，0 报错、0 进程崩溃、读档 `< 1 秒`；
  4. 新写一张改动只需要改代码+行为测试+简短 PR 说明，**0 份官僚反思文档、0 笔纯快照提交**。

---

### 第 2 步（世界活起来切片 `ALIVE-1`：让白石镇+5 村 754 人毫秒级跑过 30 天不死绝）
> **对应书本**：Brooks《No Silver Bullet》渐进生长、APOSD《深模块+性能设计》、Google SWE Ch.12《测真实行为》、Grug Brain《真实集成/E2E 测试》。

- **做什么（把孤立拆碎的 `N1`、`HH1`、`HH2`、`G1a` + 补表拧成一个闭环，不再逐张合半成品！）**：
  1. **批量机械补表（用 `deepseek-flash` 执行）**：一次性补齐 `world/ontology/dimensions/item.json` 里 **60+ 种食饮物品缺失的 `material`**（含 `item_water`、`item_bread`、`item_fish`、`item_animal_milk`、`item_dried_fruit` 等），终结"全城只有 0.19 升水、0.026 天粮"的数据空壳。
  2. **重构 `S2-N1` 生理推进（从干净 `master` 分支重起，绝不沿用违规树）**：
     - `needTick` 必须接上已经写好却 0 生产调用的 `rules/sim/sim-tiers.mjs#simTierOf`——只有活跃/玩家附近个体逐拍细算，其余按粗周期批量折算；
     - 修掉 `rules/body/death.mjs:65` 与 `rules/economy/ledger.mjs:593` 在玩家/居民死亡时抛 `E-ACT-WRITER-NOT-READY` 的崩溃。
  3. **修 `kernel/rx.mjs` 数值精度 + 合并家户供给闭环（`HH1 + HH2 + G1a`）**：
     - `kernel/rx.mjs` 算术改为统一高精度/有理数中间态，彻底消灭乘法次序影响第 5 位（同时**删除** `test/s2-hh1` 里拟合截断 bug 的假断言，恢复精确手算期望）；
     - 补齐开局家户合理存粮（`HH2`，`coverDays` 暂定值见拍板项）与基础取水/日常消耗循环（`G1a`），让居民日常有水喝、有饭吃。
  4. **存档封段瘦身（修 `save.mjs`）**：启用已预留的 `logSegments` 封段机制，不再每次存盘重写全量历史日志，压住存档体积爆炸。
- **删掉什么**：
  - 放弃/删除带 5 笔隔离违规且 10.5s/天、7 天全灭的旧 PR #59 分支树及拟合 bug 的 `test/s2-hh1` 旧验收；
  - 清理 `rules/load/registry.mjs#ruleValue` 每次热路径重复建 `Set` 与重复校验（加载期冻结为 $O(1)$ 查表）。
- **真实游戏验收标准（硬性游戏行为，一条都不能放水）**：
  1. 跑通真实 `index.mjs#init` → 选来历 → 连续推进 **30 天**（纳入 `tests/e2e/` 作为神圣不可破的主流程测试之一）；
  2. 30 天推进总耗时 **`<= 6 秒`**（`< 200 ms/天`，较当前 `feat/s2-n1` 的 10.5 秒/天提速 **50 倍以上**）；
  3. **0 崩溃、0 `E-ACT-WRITER-NOT-READY`**（含专门测玩家化身死亡的用例，必须能正常结算不报错）；
  4. 白石镇+5 村 754 名居民 30 天内**无成批非正常渴死/饿死**（正常老病死亡率合乎常理）；
  5. 30 天后存槽 → 读档 → `replay_apply` `saveDigest` 逐字节一致，且单槽存档体积 **`< 2.0 MB`**（较当前 13.2–23.25 MB 降 85%+）。

---

### 第 3 步（第一局真玩竖切片 `PLAY-1`：消灭"只剩等待"，做出能玩 15 分钟的游戏！）
> **对应书本**：Pragmatic Programmer《Tracer Bullets》、Matt Pocock《垂直切片 + 浏览器反馈》、Grug Brain《Working Demo Tomorrow》。

- **为什么这一步能极快出成果**：仓库里其实**已经写好了移动、估值、账本、做工、技能、持有、天气、历法等底层规则**（只是 103 个导出没人调、`world/actions/` 里只有 2 个动作！）。这一步**不造新底层框架**，而是把已有零件拧到玩家面前的菜单与画面上：
  1. **在 `world/actions/` 补齐第一局 5 个核心日常动作**（全按数据表驱动、全走规则引擎，严禁按 ID/场景硬编码特例）：
     - **① 移动**：去当前地点相邻的建筑/村镇（接现有 `rules/travel/position.mjs` + `circle.mjs`，按距离耗时间与体力）；
     - **② 吃 / 喝**：从随身/家户取食饮消耗（接 `ALIVE-1` 生理与材料表，真实减少库存、缓解饥渴）；
     - **③ 买 / 卖（交易）**：在集市/店铺按派生价格买卖物品（接现有 `rules/economy/valuation.mjs` + `ledger.mjs`，钱物严格守恒）；
     - **④ 做工 / 练手艺**：在工坊/农田花时间干活，按现有 `rules/body/work.mjs` + `rules/skill/skill.mjs` 结算产出/工钱与技能微涨；
     - **⑤ 休息 / 等待**：复用并完善已有 `act_wait`。
  2. **补齐浏览器最小可玩信息面（改 `view` 数据与 `client/app.mjs`）**：
     - 玩家一眼能看见：① 我现在在哪、当前日期/时辰/天气；② 我的状态（饥饿、口渴、体力、健康、铜钱、随身物品）；③ 周围有哪些人、哪些可去地点；④ 最近几条清晰的人话事件反馈（做了什么、花了多少钱/时间、发生了什么结果），不再只有冷冰冰的错误码与 `from/to` 数字。
  3. **【视产品拍板】补 1–2 个非人类可扮演物种数据行**：让开局选种族不再只有 `species_human` 一个孤选项。
- **删掉什么**：
  - 顺手清理 `server-plugin/` 中接入后仍无任何生产用途的死导出（如 `kernel/det-math.mjs` 15 个死导出、`kernel/handles.mjs` 25+ 个死导出），减少 AI 读代码的认知噪音。
- **真实游戏验收标准（由亮圳亲自 `npm start` 打开浏览器试玩验收！）**：
  1. 打开浏览器 **`<= 2 秒`** 加载完成 → 选来历开局；
  2. 画面信息一目了然，**0 满屏原始英文代号**；
  3. 真人能顺畅走完一整套日常循环：**从住处走到集市/工坊 → 做工赚铜钱 → 买水买干粮 → 吃喝恢复饥渴 → 休息推进到第二天（看到时间、天气与镇民状态真实变化）→ 存槽 → 关页重开读档，位置、钱、物资、时间丝毫不差**；
  4. 每次点按钮响应 **`< 200 ms`**，全程 **0 报错、0 `E-ACT-WRITER-NOT-READY`**；
  5. 这套 5 动作完整旅程同步固化为 `tests/e2e/playable-loop.test.mjs`，以后每次改动敢把它弄红直接拒合。

---

### 第 4 步（真玩起来之后，再按需长肌肉）
等第 3 步亮圳亲手玩顺了、确认手感与规则底子稳了，再按「每一步都连着真实玩家体验」的竖切片继续长：
1. **接入 AI 理解与叙述层**（LLM 只提议结构化动作 + 事后叙述，规则引擎守死唯一真相；此时因为无 AI 版已经完全可玩，LLM 的好坏立即可测）；
2. **扩充玩法切片**（社交/对话/打听/委托/战斗/修仙，每做一片都让游戏多一种真实玩法，不再攒一堆 0 调用孤岛）；
3. **九省 31 郡全规模压测与人口自动生成**（在已经接好 `simTierOf` 分层与分片存档的底座上，用腾讯云 `dnd-runner` 压 1 郡 6 万人 → 九省 180 万人，用真实压测数据调优，不做纸上谈兵）。

---

## 六、现有规矩 / 门禁 / 审查层的删减与合并清单

按亮圳拍板，**只删和合，不叠新层**。以下是精确到文件与条款的瘦身表：

| 现行规矩 / 门禁 / 审查层 | 涉及位置 | 处理动作 | 工程理由（对照名著） | 替代/保留什么（绝不降质量底线） |
|---|---|---|---|---|
| **1. `docs/状态快照.generated.md` 入库强校验** | `.github/workflows/ci.yml`、`tools/gen-status-snapshot.mjs` | **已删（`FIX-0A` 保持不入库）** | 占近 200 笔提交的 **26%**，是并行 PR 冲突的头号制造机（Google SWE Ch.1 不可扩展流程）。 | 需要看状态时本机跑一条命令生成，绝不进 Git。 |
| **2. 卡档案 5 文件 16 小节中文正则检查 + 反思抽查机** | `tools/accept/lib/card-archive.mjs`、`card-rules.md`、`commit-hook.mjs`、`check-push-archive.mjs`、`docs/派活卡头规矩.md` §四–§五、`.githooks/commit-msg` | **删除（需「产品拍板」废止 `Q-14`/`Q-15` 文书部分）** | 用中文正则审 5 份 Markdown 官僚文书，没拦住任何 P0 内核漏洞，反而吞掉大半开发注意力、催生假合规（Brooks《设计原本》、Google SWE Ch.20）。 | 改为 **PR 描述 3 行**（目标、实测命令、写/审模型）+ 代码 diff 审查本身。 |
| **3. `tools/accept/` 609 条未实现空壳条目 + 失效豁免表** | `tools/accept/items.json`（18,264 行）、`criteria.json`（15,961 行）、`scanclasses.json`、`cases.json` | **大删瘦身（砍掉 80%+ 僵尸体量）** | 698 条里 609 条是空壳、16/17 `castFiles` 是死文件，制造巨大维护负担和"搬家过关"空子（APOSD Ch.21、Pragmatic Programmer DRY）。 | **只留 4 个硬检查**：`tsc`、L0 内核 15 文件与单向依赖、`lit_scope` 生产 0 魔法数、禁引 `archive/` 与零中文正则。 |
| **4. "每块先做门禁再写码"裁定** | `docs/审查/现行有效裁定.json`（`每块先做门禁`） | **删除（需「产品拍板」）** | 典型手段取代目的：还没搞清玩法就先写几千行静态规则（DDD *Evolving Order*、Grug Brain）。 | 改为 **先写可跑的行为测试/E2E，再写实现**（Matt Pocock TDD）。 |
| **5. "主会话只调度不写码"一刀切** | `CLAUDE.md:18` | **放宽修改（需「产品拍板」）** | 割裂设计者与代码手感，导致接口碎片化和 5 棒传话失真（DDD *Hands-on Modelers*、Brooks *Surgical Team*）。 | 主会话可亲手定接口、修内核/整合冲突、跑浏览器试玩；成批机械活（如补 60 种材料表）派 DeepSeek/子代理。 |
| **6. `ci-run/*` 手推 90 分钟云测 + PR 50 分钟 CI 双重等待** | `.github/workflows/cloud-test.yml`、工作流习惯 | **合并退役** | 反馈速度是开发速度上限（Pragmatic Programmer Tip 42、Google SWE Ch.23）。 | Presubmit CI 压到 `<= 5 分钟`；重型 30 天浸泡/九省压测放 Post-submit 定时或发布前云跑。 |
| **7. 三方物理隔离的复杂多分支合并体操** | `feat/<card>` + `test/<card>` 手工对合 + 两轮付费 API 收据 | **简化合并（需「产品拍板」）** | 繁琐到实际已出现 13 笔隔离违规、17/35 次改旧验收；真正防自测作弊的不是物理藏单测，而是**独立 E2E 真实游戏测试 + 异族代码审阅**。 | **保留"写码模型 ≠ 审卡模型"** + 禁止写码改弱 `tests/e2e/` + 每日独立黑盒实跑审计（跑真游戏，不信自述）。 |
| **8. 重复打架的多份规矩文档** | `CLAUDE.md` + `派活卡头规矩.md`（126 行）+ `现行有效裁定.json`（126 条） | **合并为唯一 `<= 60 行` 规矩** | 违反知识 DRY，且超过人/AI 注意力上限（Google SWE Ch.8）。 | 过时/冲突条款（如 `K1127-CLOUD`、旧归档引用）一次清零，**产品决策与技术底线各占半页**。 |

**合并瘦身后，全仓库只留 5 条极简硬护栏（零新叠层、全自动、跑得飞快）**：
1. **`npm run typecheck`（`tsc`）必绿**；
2. **L0 内核运行时守卫必开**（`storage.mjs` 守 `modifiable`/类型/值域/有限数、`scheduler.mjs` 必落日志、`kernel/` ≤15 文件且零反向依赖、生产代码零中文正则）；
3. **亮圳不硬编码红线必守**（数值/种类放数据表、生产 0 魔法数、调用公共部件不另抄）；
4. **两条神圣 E2E 真实游戏行为测试必绿**（`30 天世界不崩不团灭 + 存读档逐字节一致`、`5 动作完整玩一局`，严禁降断言）；
5. **异族模型审 diff + 每日独立实跑审计**（只审真实代码与真实运行结果，不审官僚文书）。

---

## 七、需要亮圳拍板的产品与治理决策清单（全部标「产品拍板」）

以下 5 项涉及旧规矩废止、近期交付重心与玩法口径，**必须亮圳本人拍板**，主会话与任何代理不得代定：

1. **【产品拍板・废止文书门禁与流程大减负】**
   - 是否批准在 `SLIM-1` 中**删除**此前定下的「每卡 5 份卡档案与反思中文正则审查（`Q-14`/`Q-15` 文书部分）」「每块先做门禁」「主会话禁止碰代码」「繁琐的 `feat/` 与 `test/` 双分支物理藏题体操」，改行上文**5 条极简硬护栏**（仍保留「写码与审卡异族分离」「不硬编码红线」「禁改 E2E 降门槛」「每日独立实跑审计」）？
   - *代价说明*：不删这层，仓库 67% 的提交和大量上下文仍会被文书与门禁消耗，游戏很难在短期内真正跑起来。
2. **【产品拍板・聚焦第一局真玩竖切片】**
   - 是否批准合完 `FIX-0A/0B/0C` 后，**暂停所有新底层横向扩建与九省 30 郡人口/怪物自治等远期卡**，集中全部火力按 **`SLIM-1`（瘦身+CI≤5分）→ `ALIVE-1`（30 天世界活起来）→ `PLAY-1`（5 动作浏览器真玩一局）** 三步直出可玩版本？（九省全规模北极星不动，先让白石镇+5 村这发竖切片真能玩，再往外长。）
3. **【产品拍板・第一局真玩的动作与种族范围】**
   - `PLAY-1` 首批先打通 **移动、吃喝、买卖、做工、等待/休息** 这 5 个核心动作是否认可？
   - 开局可玩物种是先只留人类跑通第一局试玩，还是在 `PLAY-1` 顺手加 1–2 个非人类物种数据行（如果是，优先哪 1–2 个）？
4. **【产品拍板・两个悬而未决的世界口径】**
   - ① **`S2-HH2` 开局家户存粮天数 `coverDays`**：建议先按暂定值 **30 天** 落地（遵循您此前"不用给我表，玩一下就知道合不合理"原则），试玩后再调，是否同意？
   - ② **`S2-R1a` 日照系统（`season.mjs:148-185`）**：是否把强塞的地球球面纬度公式删掉，改按地区自定义光照方案（方便修仙/奇幻极昼永夜设定）？
5. **【产品拍板・不可妥协底线的审批权】**
   - 减负后保留的 5 条硬护栏中，涉及**放宽不硬编码红线、放宽/删改 `tests/e2e/` 真实游玩验收、修改 L0 内核写守卫**的改动，是否明确锁定为**仅亮圳本人可批准**，主会话与任何代理一律无权自批？

---

## 八、给在岗主会话的立刻执行指令摘要（今天就能动）

1. **别停 `FIX-0A / 0B / 0C`**：等当前 3 趟云测结束，按 **`0A → 0B → 0C`** 顺序合入 `master`；合 `0C` 时手工核对 `server-plugin/kernel/dimensions.mjs`（保留 `0B` 的 `rowChain` + 接上 `0C` 的 `dimOrNull`），且别把 `docs/状态快照.generated.md` 合回库里。
2. **立刻停住 PR #59（`feat/s2-n1`）与 `feat/s2-hh1` 的单独合入**：不要把 10.5 秒/天、7 天全灭的半成品合上刚救活的 `master`。
3. **等亮圳对第七节 5 条「产品拍板」表态后**，立刻按 **`SLIM-1 → ALIVE-1 → PLAY-1`** 推进，并把在途并行卡控在 **≤ 2 张**（告别 6 棵工作树互踩）。在亮圳未拍板废止旧规矩前，主会话不得私自跳过现行硬规则，但可以先准备 `SLIM-1` 的代码清理清单（删死文件 `systems.mjs`、拔 `handles.mjs` 中文正则、下沉 `storage.mjs` `modifiable` 守卫、给 `serve.mjs` 加串行队列）。
