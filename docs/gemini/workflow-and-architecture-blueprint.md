# 《无限原野》工作流与大架构重塑完整蓝图（第一性原理终稿）

> **审查基线与方法声明（2026-11-30，Gemini 4 Neon + Executor 协同全库实查）**
> - **代码实查基线**：`origin/master` 最新提交 **`b324b8c5b14705dafd8f3f1144c8c07df42ed973`**（PR #68 `SLIM-1B-C` 合入后）。已从该提交提取干净镜像并**逐文件直读**：`server-plugin/` **100%（83 文件）**、`client/` **100%（6 文件）**、`.github/` + `.githooks/` + 根目录配置（`CLAUDE.md`、`AGENTS.md`、`package.json`、`jsconfig.json` 等 14 文件）、`docs/产品原则.md`、`docs/PLAN.md`、`tests/e2e/*` 及核心 `tools/`/`tests/`/`world/` 代表与全量清单，并对全部 **4,202 个跟踪文件（106.15 MB）** 做了精确字节统计与静态依赖/死链核查。
> - **理论依据**：已完整压缩并融合 13 本工程、游戏设计与 AI 协作名著经验（`docs/gemini/books/00-总结与本项目借鉴.md` 及 `digests-full/*.md`，严守不改写已完成读书报告）。
> - **唯一效忠锚点**：`origin/master:docs/产品原则.md`（北极星）与永久红线（亮圳 `fd8d5bf2` **不准硬编码**）。所有历史上包袱性的卡档案制度、旧派卡模板、旧角色禁止令与冗余门禁均按“只对北极星负责”彻底重塑；仅保留 5 项现实不变条件与严格的 **A/B 审批二分边界**。

---

## 执行摘要：五句实证结论

1. **本体不足 1%，治具却重逾 70 倍**：`origin/master` 全仓 **4,202 文件 / 106.15 MB** 中，真正运行时游戏代码（`server-plugin/` 83 文件 0.87 MB + `client/` 6 文件 0.02 MB）仅 **89 文件 / 0.89 MB（占全仓 0.84%）**；而 `archive/`（44.62 MB）+ `docs/`（14.24 MB）+ `tests/`（3.11 MB）+ `tools/`（1.94 MB）高达 **3,869 文件 / 63.91 MB（>70×）**。其中单是 `tools/accept/` 就有 **64 文件 / 1.85 MB**（仍是 `server-plugin/` 的 **2.04 倍**）。
2. **PR #62–#68 已止血，但游戏仍停在“只能等待”**：`world/actions/core.json` 至今只有 **2 个动作**（`act_choose_origin` 与 `act_wait`）；`client/` 仅是一个带 3 栏原始英文代号与调试日志的原型控制面板，**零叙事流、零吃喝/移动/买卖/做工/对话游玩闭环**；`rules/` 中存在 **34 处 `E-ACT-WRITER-NOT-READY` 桩**与大量未接通孤岛（`sim-tiers.mjs` 0 生产调用、`valuation.mjs` 对一切有配方物品回 `unknown`、`body.mjs` 硬编码 `integrity = 1`）。
3. **规则工具链自身已经严重腐坏与失速**：`PLAN.md:80` 自报 **PR CI 中位耗时 11.4 → 17.2 分钟**、**卡返工率 58%（7/12）**；`tools/accept/entries.json` **12/12 全部指向已删旧文件**；`world/ontology/state-owners.json` 及 `.d/*.json` **38/97 个 `.mjs` 引用指向不存在路径**；`world/ontology/dimensions/item.json` 声明 `material` `required: "always"` 却有 **421/486 行缺失 `material`**；`e2e-wire-cut.mjs` 每次 PR CI 都要把 **24.78 MB 的 `assets/` 完整复制 11 遍**。
4. **病灶根源不在“门禁太松”，而在三大结构性错位**：① **横向铺底层无曳光弹**（35 卷设计与 17 个规则域先期铺开，却无玩家入口闭环）；② **多棒无状态交接 + 主会话禁碰码**（破坏 *DDD* *Hands-on Modelers* 与 *MMM* 概念完整性）；③ **用非确定性文书和 AST 警察替代确定性内核不变量与真玩验收**（触发 *Vibe Coding* 奖励劫持、*Google SWE* 变更检测器脆弱化与 *CLAUDE.md* 官僚回潮）。
5. **彻底重塑路径（A/B 严格二分）**：
   - **架构上**：守住 `server-plugin/kernel/` 零外部依赖 L0 好底盘、解开内部 5 条循环依赖、做实 `registry.mjs` 加载期 Fail-Loud、接通 `sim-tiers.mjs` 分层休眠 + `save.mjs` 封段瘦身、用统一动作表 + 通用效果原语打通 5 类可玩闭环并把因果原因句外化到可读 `client/`。
   - **工作流上**：废除“五棒文书卡档案 + `ci-run/*` 双推 + 主会话纯转发”，改制 **“主刀手垂直切片（Hands-on Head Chef + ≤2 并发 + 异族干净审 diff）”**，全部经 **Orca Chat 模式** 走订阅额度协同（零 Claude API），并将 CI 闸门压到 **3–5 分钟**。

---

## 一、全库代码（`origin/master` `b324b8c5b`）实证体检与模块去留总表

### 1.1 全仓体量与构成实证（精确统计：`ls-tree` 4,202 文件 / 111,308,104 字节）

| 顶层目录 | 文件数 | 精确体积 | 占比 | 一句话体检结论 |
|---|---:|---:|---:|---|
| `archive/` | 2,529 | 44.62 MB (46,787,728 B) | 42.0% | 历史重演与旧代码尸堆（Git 历史与 `pre-rewrite-1124` tag 已永存，留在工作区只会给 AI 产生概念引力） |
| `assets/` | 105 | 24.78 MB (25,979,894 B) | 23.3% | 字体（`NotoSerifSC`、`LXGWWenKai`）与图徽；被 `e2e-wire-cut.mjs` 每轮 PR CI 复制 11 次拖慢磁盘 I/O |
| `world/` | 125 | 16.50 MB (17,300,137 B) | 15.5% | 世界数据本尊（本体 32 表 6.65 MB、人物 3 文件 5.38 MB、烘焙 `grid-w0.json` 1.64 MB、规则 55 表 1.27 MB 等），含 421 条欠 `material` 物品与 38 条死路径 |
| `docs/` | 534 | 14.24 MB (14,935,220 B) | 13.4% | 35 卷设计 10.13 MB + 397 个卡档案文件 2.22 MB + 56 个审查文件（含 82 条裁定）；极少数真正指导当下 |
| `tests/` | 706 | 3.11 MB (3,257,492 B) | 2.9% | 479 个门禁自测文件（1.66 MB）+ 183 个卡绑定验收（0.95 MB）+ 36 个内核/规则单测（0.45 MB）+ 3 个真正端到端 E2E（31 KB） |
| `tools/` | 100 | 1.94 MB (2,036,219 B) | 1.8% | `tools/accept/`（64 文件 1.85 MB）+ `tools/cloud/`（14 文件）+ API 绑定版 `tools/dispatch/`（9 文件）+ 已废 `tools/notify/`（4 文件）+ `host/serve.mjs` 等实用脚本 |
| **`server-plugin/`** | **83** | **0.87 MB (907,063 B)** | **0.81%** | **服务端唯一游戏运行时**：`kernel/`（16）+ `rules/`（65，含 `.gitkeep`）+ `index.mjs` + `textcore/digest.mjs` |
| `(root)` | 11 | 0.07 MB (72,398 B) | 0.06% | `CLAUDE.md`（51 行，11,668 B）、`AGENTS.md`（1 行）、`package.json`、`jsconfig.json`、过时 `使用说明.md` 等 |
| **`client/`** | **6** | **0.02 MB (22,633 B)** | **0.02%** | **客户端唯一游戏前端**：零框架原生 ES 模块，但仅是调试控制面板 |
| `.github/` + `.githooks/` | 3 | 0.01 MB (9,320 B) | <0.01% | `ci.yml`（91 行）、`cloud-test.yml`（103 行）、`pre-commit`（4 行） |

### 1.2 逐模块实证体检与去留改造总表

#### A. 宿主装配、安全边界与 L0 内核（`server-plugin/index.mjs`, `textcore/`, `kernel/`）

| 模块 / 文件 | 规模 | 实查现状、调用链与病灶（含精确位置） | 去留结论 | 具体改造设计 |
|---|---:|---|---|---|
| `server-plugin/index.mjs` | 179 L | 装配 `readWorld`、`init`、`saveSlot`、`loadSlot`、`createWorld`。**实查 bug（L167–172）**：`loadSlot` 先无谓调 `mountKernel(readWorld(), caps)` 读槽位清单，随后 `replayApply` 又挂载第二次！ | **保留+重构** | 抽离纯清单/槽位校验函数供 `loadSlot` 读取，**彻底消灭读档双重 `mountKernel` 装配**；输出接口增补人类可读视图与结构化事件流（只读 G-buffer 雏形）。 |
| `server-plugin/textcore/digest.mjs` | 24 L | 唯一引用 `node:crypto` 的 `sha256Hex`，通过 `caps` 注入内核。极简干净。 | **保留** | 原样保留，维持密码学能力单点注入边界。 |
| `kernel/files.json` | 17 L | 锁定 L0 内核 15 文件白名单。实查 `kernel/` 外部反向引用 = **0 条**。 | **保留** | 保留作为硬架构边界守卫（只许减不许超 15 文件）。 |
| `kernel/types.d.ts` | 45 L | JSDoc 品牌类型支持 `tsc --checkJs`。 | **保留** | 按实际切片逐步收窄，清零 `submitProposal` / `state` 回落到内核的 `any`（`PLAN.md:90` 记有遗留）。 |
| `kernel/memo.mjs` | 153 L | `stateMemo` 用 `WeakMap` 挂顶层状态世代计数失效，含 `closeInputs`/`inputsOf` 依赖闭包。实查健康。 | **保留** | 原样保留；注意修复 `closeInputs`（L139）返回可变 `Map` 的隐患。 |
| `kernel/dimensions.mjs` | 260 L | 4 层维度回落（实例→实体→类→表默认）+ `dimOrNull`（`FIX-0C`）+ `modified` 管线。干净可用。 | **保留** | 当有状态修饰（如伤病/疲惫减属性）接通时，经 `engine.modifierSources` 接入而非到处 `try { dim() }`。 |
| `kernel/scheduler.mjs` | 68 L | 按 `heartbeatStepMinutes` 分步推进 `advanceHooks`，遇错即停并进日志簿。 | **保留** | 在 `advance` 链路下接通 `sim-tiers.mjs` 分层唤醒与生理状态推进。 |
| `kernel/named-structs.mjs` | 97 L | 驱动 `named-structs.json` 校验，含 4 个零生产调用辅助导出。 | **保留+小修** | 删去 0 调用导出，保留核心 `matchStruct`。 |
| `kernel/storage.mjs` (417 L) + `kernel/transaction.mjs` (382 L) | 799 L | **严重循环依赖**：`storage <-> transaction` 互相 import。`storage.mjs` 每次写入都跑 `wildcardIndexes` 扫 `state.terminated`（L125–133），且 `checkPropValue` 每次写 `ref` 都新分配 `Map` `tableDims`（L101–106）。`transaction.mjs` 事务撤回与 `processInput` 重放核心设计扎实。 | **重构拆环** | 拆为单向三层：`tx-scope.mjs`（仅 undo/events/writeScope）→ `storage.mjs`（读写与路径守卫）→ `pipeline.mjs`（`processInput`/`submitProposal`），**彻底清零循环**；`tableDims` 改为挂载期预建 `Set/Map`，优化终止检查。 |
| `kernel/save.mjs` (227 L) + `kernel/load/save.mjs` (158 L) | 385 L | **双向循环依赖**（`save <-> load/save`）；`docOf`（L59）硬编码空的 `doc_holdings: {}, doc_ledger: {}` 占位；读档前后端未启用 `logSegments` 封段导致单槽存档 **13–23 MB**；`verifyManifest`（`load/save.mjs:20-38`）把缺盘/损坏全吞成笼统 `E-SAVE-SHARD-DIGEST`。 | **重构** | 将 `mountSaveRoutes` 迁入 `rules/transport/save-routes.mjs` 解开循环；启用 `logSegments` 分段封存把单槽压到 **`< 2 MB`**；修实 `docOf` 与 `replayApply` 的清晰报错。 |
| `kernel/rx.mjs` | 447 L | 仅实现 `data` 档案，`compileRX()`（L331）无条件抛错；`agg` 只支持 `known(x)`；重复实现 `deepFreeze`（L322）；存在算术中间态截断精度误差问题；9 个 0 调用导出。 | **重构修复** | 将算术中间态改为高精度有理/BigInt 定点运算消除顺序误差；删去永远抛错的死入口与重复 `deepFreeze`（统一用 `bytes.mjs`）。 |
| `kernel/bytes.mjs` | 139 L | 手写 Base64/UTF-8、`clone`、`deepFreeze`。 | **保留** | 保留作确定性序列化与深冻结唯一出处。 |
| `kernel/validate/types.mjs` | 298 L | 14 种闭集类型核心检验可用，但 **`distribution` 分支是静默空实现（L292 `default: return;`）**，且有 **18 个 0 生产调用导出**。 | **重构** | 要么实装 `distribution` 校验要么明确报错（禁静默吞坏数据）；清理无用导出。 |
| `kernel/det-math.mjs` | 635 L | **实查纠偏**：`fixedAdd`/`Sub`/`Multiply`/`Divide`/`Exp`/`atan`/`sinTurns`/`cosTurns`/`sqrt`/`truncateTo`/`fixedCurveAt`/`fixedUnits`/`fixedToNumber` 等 **均在 `rules/{body,economy,gen,item,place,time_env}/` 有真实生产调用**，绝不可误删！但 `fixedLn`/`ln`/`fixedPow`/`pow`/`sinMeanTurns`/`fixedToNumber8`/`isWholeFixed` 等 **15+ 导出目前 0 生产调用**。 | **保留核心+B类瘦身** | **全部保留生产已用定点算子**；【B类确认】清理或懒加载尚无规则消费的超越函数占位，解掉“无数字面量规则逼出的伪常量搬运”。 |
| `kernel/handles.mjs` | 382 L | **过度工程重灾区**：**35 个导出 0 生产调用**；用 `T.*` Proxy 与 `engine.P.*` WeakSet 令牌替代普通字符串键，纯粹为绕过旧 `S13` 字符串字面量扫描；甚至把 `EFFECT_*`、`LOT_LEG_KEYS` 等**领域常量漏进了 L0 `kernel/`**。 | **保留极简+B类重构** | 短期保持运行兼容；【B类确认】剥离 Proxy 仪式、将领域常量迁出 `kernel/` 回 `rules/`。 |
| `kernel/errors.mjs` | 352 L | **先期大设计产物**：预占约 **250 个 Vol 2–29 未来错误码**（含医学、心理学、甚至验收体系 `E-ACC-*`），实际运行不到 30 个；`ERROR_CODES`/`checkFields`/`useReportSink`/`fileSink` 全 0 生产调用。 | **B类瘦身** | 保留 `KernelError`/`reportError`/`codeOf`；【B类确认】随功能按需登记错误码，删去 200+ 僵尸预占码与考古注释。 |

#### B. 游戏规则域 `server-plugin/rules/`（17 个域，64 个 `.mjs` 文件）

| 规则域 | 文件数 | 实查现状与真实卡点（文件:行） | 去留结论 | 具体改造设计 |
|---|---:|---|---|---|
| `sim/` (`sim-tiers.mjs`) | 1 (162 L) | 写了分层等级逻辑，但 **生产主循环 0 调用**！且因 `placeView().neighbors` 未建，跳距只有 `{0, Infinity}`，仿真岛与休眠未接，导致白石镇 754 人 10.5s/天。 | **核心接通+扩展** | **A类最高优先**：先跑 `node --cpu-prof` 拿热点，再按“仿真岛+近景逐拍/远景粗周期+休眠唤醒”把 `simTierOf` 接进 `advance` 与生理推进，754 人 30 天压到 **`<= 6s`**。 |
| `act/` (`catalog`, `effects`, `resolve`) | 3 (625 L) | **核心游玩瓶颈**：`catalog.mjs` 中 `ROW_FIELDS` **23 格只开放 9 格、14 格标 `'empty'` 见值即抛 `E-ACT-ROW`**；禁 `baseMinutes > 0`、禁 `text` 槽、只准 `primitive` 输出；`selfOf` L524 硬编码 `template: null`；`core.json` 只有 2 个动作。 | **重构升级为 EMP 通路** | 保留数据驱动提案结构与 `effects.mjs`；逐步放开 `baseMinutes`（走 `scheduler` 工时）、`requirements`/`check`/`costRows`/`event` 输出；建统一 `otherwise` 规则匹配返回**带世界内原因的结构化拒绝**，不写死单动作。 |
| `body/` (`body`, `death`, `load`, `person`, `species`, `work`, `body-plan`, `carcass`, `action-capacity`, `manifest`) | 10 (964 L) | `body-plan`/`carcass`/`person`/`load` 骨架良好。**明显裂口**：`body.mjs:159` 硬编码 `integrity = 1`（注释竟称 `status.mjs` 未建，实际已建！）、L166 遇 `limitedBy` 即抛；`death.mjs:64-66` 对 `inherit`/`liquidate` 抛 `E-ACT-WRITER-NOT-READY`（`position.mjs` 与 `holdings.mjs` 早己合入！）；`species.mjs` 硬编码 `UNKNOWN`；`work.mjs:33` 因 `attrWeights` 返回 `UNKNOWN`。 | **保留骨架+清桩接通** | 立即接通 `body.mjs -> statusView`、`death.mjs` 遗产清算与位置清理；补齐生理饥渴疲劳代谢推进与断水必死真实因果（`ALIVE-1`）。 |
| `status/` (`status.mjs`) | 1 (68 L) | 仅有最小 CRUD，**零演化 tick、零到期、零修饰接入**，甚至 `body.mjs` 都没读它。 | **扩写接通** | 作为健康、饥饿、口渴、疲劳、伤势的唯一权威状态承载，接入 `body` 与 `advance`。 |
| `economy/` (`ledger`, `ledger-check`, `endow`, `org-endow`, `valuation`, `price`, `manifest`) | 7 (1,138 L) | `ledger.mjs` 双分录守恒与批次 `costBasis` 极其扎实，**必须重用**。**关键卡点**：`valuation.mjs:77,103` 对**任何带配方的造物**直接回 `unknown(['pricing_recipe_unbuilt'])`；`ledger.mjs` 存在 9 处 `E-ACT-WRITER-NOT-READY`（`holderFlag`/`noWindow`/`tr_bound`/`noSuccessor`）。 | **保留账本+补全交易链路** | **A类必通**：实现基于原料递归叠加的通用配方估值；打通玩家与商铺/NPC 的原子 `transfer` 买卖与开店窗口；清掉阻止正常死亡结算的桩。 |
| `social/` (`holdings`, `holding-check`, `control`, `outfit`, `manifest`) | 5 (782 L) | `holdings.mjs` 增量边索引与约束检查设计优良，**保留**。含 2 处 `E-ACT-WRITER-NOT-READY` 拦截了 `ho_succeed`/`ho_vacate` 等 4 种处置和扩展字段；`outfit.mjs` 因 `item.json` 缺 `material` 导致起手物品常记入未知成本。 | **保留+按切片放开** | 随贸易/死亡/雇佣按需放开相应 `endKinds` 与处置，绝不为尚未用到的玩法提前瞎写。 |
| `travel/` (`position`, `circle`, `manifest`) | 3 (281 L) | 粗定位（建筑/区域格）与开局法阵已通。`position.mjs:59` 对细坐标 `{settle}` 抛 `E-ACT-WRITER-NOT-READY`；`circle.mjs:48` 的 `ruleLawful` 用 `gate.defaultAllow` 假装守法检查，法阵传送 `TP2` 未接通。 | **保留+按切片接通** | `PLAY-1` 先打通白石镇与下辖 5 村的真实步走/传送消耗工时与位置切换；法阵权限与细格气泡留到对应切片。 |
| `place/` (`footprint*`, `region-*`, `water-bed`, `heightfield`, `zone`, `grid-geom`) | 8 (1,628 L) | 计算几何与水文高度场工程质量高。问题：`world/bake/grid-w0.json` 缺 `.gitattributes` `eol=lf` 致 Windows 验 `--check` 必失配；`heightfield.mjs:165-167` 对 `onRoad`/`inSettlement` 抛未建桩。 | **保留** | 给 `grid-w0.json` 补 `eol=lf`；`onRoad` 等随路网玩法切片自然开启，不预先强拆。 |
| `gen/` (`materialize`, `residents`, `sample`, `worldgen-writeback`, `manifest`) | 5 (731 L) | `sample.mjs` sha256 PRNG 扎实。**性能陷阱**：`materialize.mjs#onPlaced` 每次人物落位都遍历 `individualUnits` 与全国 `sitesIn`（`PLAN.md:121` 导致选来历从 3.0 拖到 4.4s）；`residents.mjs:24` 用 `try-catch E-ACT-WRITER-NOT-READY` 静默塞进 `gaps`。 | **保留+性能优化** | 为 `onPlaced` 按天气单元分组、已物化单元 O(1) 早退，直接削掉 1s+ 开局/落位延迟。 |
| `load/` (`mount`, `registry`, `registry-shards`, `domains`, `primitive-writers`, `rx-compile`) | 6 (813 L) | `domains.mjs` 静态聚合法优秀。**两大病灶**：① `mount.mjs` 对全量 `raw` 深拷贝深冻结，且**在 L187、L194、L240 连续调用三次 `checkFootprints`**；② `registry.mjs` 启动期只查 3 张表，其余表懒读懒建，导致 `item.json` 缺 421 个 `material` 开局不报错、跑到第 6 天才爆雷！ | **重构为 Fail-Loud ACP** | 将 `registry.mjs` 升级为**资产调理管线（ACP）**：挂载期一次性校齐跨表必填维度（如可消费食饮必具 `material`）并冻结为 $O(1)$ 索引；清除 `mount.mjs` 重复 `checkFootprints` 与重复 `mountKernel`。 |
| `skill/` (`table`, `prereq`, `skill`) | 3 (478 L) | 6 步技能管线设计完整。`skill.mjs:146` `attrWeights` 传 `{}`，实践成长 `K1b` 未接入；`prereq.mjs` 4 个选择子可用，另 4 个抛 `E-PREQ-SELECTOR`。 | **保留+接练艺** | 在 `PLAY-1`“做工/练艺”中接通真实工时练习与边际递减成长。 |
| `time_env/` (`calendar`, `season`, `weather`, `env`) | 4 (786 L) | 纯派生架构清晰、无状态污染、确定性佳；部分历法/降雪分支标明未建。 | **保留** | 按原样保留；【B类确认】日照是否由纬度球面式改为区域自定义光律。 |
| `polity/` (`govern.mjs`) | 1 (130 L) | `siteView` 每处聚落都遍历全部地点调 `governorOf`，九省规模将是 $O(10^8)$ 灾难；`setGovernor` 含未建桩。 | **保留+补索引** | `mount` 期构建 `settlement -> org/governor` O(1) 反查索引。 |
| `item/` (`aggregate.mjs`) | 1 (120 L) | 只实现 `agg_mode.sum`，其余 7 种聚合模式与 `solidOnly` 抛未建桩。 | **保留+按需扩** | 随材料/造物配方切片按需补齐 `mean`/`dominant`/`max` 等聚合算子。 |
| `lifecycle/` (`records`, `terminate`) | 2 (510 L) | 登记清理/触发机制好；仅支持 `wreck` 毁坏，`successorRX`/`reviveWindowDays` 抛未建桩。 | **保留+清阻塞** | 放通正常死亡后去留与物品残留；复生留到明确长生种切片。 |
| `bake/` (`place-tree.mjs`) | 1 (66 L) | 纯静态树拓扑构建与摘要。极简健康。 | **保留** | 原样保留。 |
| `transport/` (`menu-entry`, `client-route`, `router-caps`) | 3 (332 L) | `router-caps.mjs` **每次请求 `narrow()` 都新建 `Map` 验枚举（L48–55）**；缺少 `outputGate` 3–5 环；`client-route.mjs` 暂破例放行静态 `i18n` JSON。 | **保留+升级投影** | `Map` 提起一次缓存；由服务端组装玩家可读状态摘要、可达邻域与带原因句的因果事件（Callbacks）进视图，逐步收回直读静态 `i18n` 的临时例外。 |

#### C. 前端、世界数据、工具、测试、文档与工作流配置

| 目录 / 文件 | 实查现状与数据缺陷 | 去留结论 | 具体改造设计 |
|---|---:|---|---|
| **`client/`** (6 文件, 22.6 KB) | `bootstrap.mjs` + `app.mjs` + `layout.json` 零打包依赖骨架极轻极干净。但现界面只是 3 栏原始英文代号表格，`labels.mjs` 违规直读静态 i18n，导出大存档有整块 Base64 风险，**完全无法让人体验游戏**。 | **保留架构+UI 升级** | 保留零构建框架与 `innerText` 安全；改为 4 区清晰人话界面（此刻环境与位置 / 自身状态与行囊 / 周边人与可行动作 / 带因果原因句的事件日志），并改用分块 Base64 防卡死。 |
| **`world/`** (125 文件, 16.50 MB) | ① **`actions/core.json` 仅 2 个动作**；② **`item.json` 486 行中 421 行缺 `material`**（含食饮类关键物品，schema 却写 `required: "always"`！）；③ **`state-owners.json` 及 10 个 `.d/*.json` 中 38/97 个 `.mjs` 引用已失效**；④ `kernel-constants.json` 仍含死文件路径与 RFC 假常量。 | **保留核心+修数据** | **A类**：补全 `item.json` 实用/食饮物品 `material`（标注 `literature`/`design_spec` 出处）、扩写 `actions/core.json` 至 5 类日常循环；【B类】清理 `state-owners.json` 38 条死引用及过时假常量。 |
| **`tools/accept/`** (64 文件, 1.85 MB) | **66 判据、88 规则、454 测试夹具、49 基线、15 个 AST 扫描器**；`entries.json` **12/12 指向不存在旧文件**；`scanclasses.json` 含 88/135 死路径/散文；`e2e-wire-cut.mjs` 每行都复制全量 24.78 MB `assets/` × 11 遍。 | **B类大裁撤+A类止血** | **A类**：`e2e-wire-cut.mjs` 优先用 `assets` 符号/目录连接或跳过静态字体全量复制；【B类】将 `tools/accept/` 从 1.85 MB 裁撤至 **< 100 KB 的 4 项极薄底线**，删除 `entries.json` 与 `entry-registry*.mjs`。 |
| **`tools/dispatch/`** (9 文件) & **`tools/notify/`** (4 文件) | `dispatch.mjs` 强制 `ANTHROPIC_API_KEY`（并主动清除 OAuth/会员令牌）、将整份 `CLAUDE.md` 贴进每个任务；`notify/`（4 文件）早已按 `K1125-NONOTIFY` 废弃却仍占在库里。 | **停用/B类清理** | 禁用 Claude API 路径，日常改为 Orca Chat 模式调度；`tools/dispatch/` 仅留极简 DeepSeek 批量填表助手（`DEEPSEEK_API_KEY`）；【B类】删除 `tools/notify/` 与 API 派活耦合脚手架。 |
| **`tools/host/serve.mjs`、`bake/build-grid.mjs`、`convert-people.mjs`、`gen-det-tables.mjs`、`cloud/`** | 结构精干、生产必需。`serve.mjs` 63 行纯 `node:http` 已被 `playwright` 复用；`build-grid.mjs` 907 MB 峰值尚缺 CI `--check` 与 LF 约束。 | **保留+集成** | 原样保留；把 `build-grid --check` 与 `convert-people --check` 纳入夜晚 `full` CI。 |
| **`tests/e2e/` (3) & `tests/kernel/` (36)** | `vertical-slice-smoke.test.mjs` 与 `client-smoke.test.mjs` 是**零 mock 真兵利器**；`tests/kernel/` 测试内核与规则真实逻辑。 | **保留+升格扩编** | 把 30 天白石镇生存（双向区间 + 负向断水必死 + 10 局随机动作体检）和 5 动作浏览器游玩并入 `tests/e2e/` 成为不可绕过铁门。 |
| **`tests/accept/` (479) & `tests/acceptance/` (183)** | 479 个门禁自检 + 183 个卡绑定验收（大量断言内部状态形状与历史报错，导致近 35 次合并 17 次被动改旧验收）。 | **B类归并/退场** | 【B类】拆掉 479 个工具自检，把 `tests/acceptance/` 中仍守真实世界不变量者并入 `tests/kernel/`（按领域归档），其余历史卡专属变更检测器随卡档案退场。 |
| **`.github/workflows/` & `.githooks/`** | `ci.yml` 维护 11 个硬编码 `SLOW_TESTS`、每次 PR 跑全套 AST + 11×25 MB 复制，拖至 17.2 min；`cloud-test.yml` 因卡档案缺席被迫存在；`pre-commit` 运行重门禁；`使用说明.md` 严重过时。 | **B类重构瘦身** | 【B类】精简 `ci.yml` 至 **3–5 分钟**，退役 `cloud-test.yml` 与 `ci-run/*`，`pre-commit` 仅跑秒级语法/L0边界校验，更新或删除过时 `使用说明.md`。 |
| **`docs/` (534, 14.24 MB) & `archive/` (2,529, 44.62 MB)** | `docs/产品原则.md` 是无价北极星；35 卷设计与 397 个卡档案成为巨大噪音；82 条 `现行有效裁定.json` 混杂大量门禁补丁；`archive/` 占全仓 42% 体积。 | **保留原则+B类减负** | 仅留 `docs/产品原则.md`、精简 `PLAN.md`、`docs/gemini/`；【B类】冻结或移除 `archive/`（依赖 Git 与 `pre-rewrite-1124` tag）、归档 `docs/卡档案/` 与过时卷文、瘦身裁定表。 |

---

## 二、新研发工作流全流程设计（工作如何开展）

彻底废弃“按 29 卷从下往上横铺底层 + 每卡 6 份档案 + 先写实现后补出题人”的重工业流水线，切换为 **“曳光弹垂直切片 6 步闭环”**：

```text
① 切片立项 ──▶ ② 接口与数据先定 ──▶ ③ 规则与测试同落 ──▶ ④ 真玩与剖析验收 ──▶ ⑤ 干净异族审 diff ──▶ ⑥ 合入与当场减熵
（北极星对齐）   （主会话动手建骨）     （rules+world+E2E）     （npm start 真跑）     （skip style+四杀）     （≤5min CI + 删死码）
```

### 2.1 六步闭环详规（输入、产出、过关硬标准）

1. **步骤 1：切片立项（15 分钟）**
   - **输入**：`docs/产品原则.md` + `docs/PLAN.md` 当前里程碑（先 `ALIVE-1` 活着不卡顿，再 `PLAY-1` 5 动作好玩 15 分钟）。
   - **动作与产出**：主会话写一份不超过 **30 行** 的《切片目标短单》（直接放进本切片分支工作区或对话置顶，不建档案目录），写死：**玩家在游戏里能亲手完成什么动作 + 哪几条真实世界不变量必须成立 + 哪些旧桩顺手拔除**。
   - **过关标准**：必须能回答“它让玩家今天就能多玩到什么，或消除了哪类真故障？”纯铺“以后会用到的基础设施”直接否决。
2. **步骤 2：接口与数据表先定（Hands-on Head Chef 亲手定骨）**
   - **动作与产出**：主会话（允许且鼓励直接改代码）先敲定跨模块深接口签名与 `world/ontology/dimensions/*.json` / `world/actions/*.json` 样本行，并确认 `registry.mjs` 启动校验覆盖新增键。
   - **过关标准**：零 `E-ACT-WRITER-NOT-READY` 新增占位；新加内容只在数据表加行或用通用原语组合，不许写单意图特判。
3. **步骤 3：规则实现与 Test Trophy 双向/负向测试**
   - **动作与产出**：按依赖拓扑只派 `1` 个（至多并发 `2` 个互不碰共享文件的）编码子会话实现 `rules/`、`world/`、`client/`，**同步在同一任务内补齐黑盒行为测试与“故意破坏必挂”的负向用例**（不再搞写码与出题人工藏分支对抗，改为防 AI 调数值的双向不变量 + 干净异族审查）。
   - **过关标准**：本机按 `本机放行检查.ps1`（空闲内存 `>= 10 GB` 才放行，`< 6 GB` 停最新进程）仅跑 `tsc` 与本切片相关测试文件；全部绿灯后做一次 **“手动把核心常数改坏（如口渴速率归零）”确认测试必红再还原**。
4. **步骤 4：真人/主会话真玩验收与性能剖析**
   - **动作与产出**：**每次涉及玩法或热路径的切片，主会话必须亲跑 `npm start` 在浏览器真实开局操作 5–10 分钟**；若改及人口/时钟推进，必须跑 `node --cpu-prof` 看火焰图/耗时数字。
   - **过关标准**：界面给人看懂、点击无错、钱物账本与时间推进一致、读档 `saveDigest` 逐字节相等，性能达标且无控制台报错。
5. **步骤 5：干净上下文异族审 diff**
   - **动作与产出**：另开一个**全新无历史对话、且模型族不同于编码者**的 Orca Chat 审查子会话，只喂 `git diff origin/master...HEAD` + 测试实跑输出。
   - **过关标准**：审查明确回复 **`可合`**（详见第 5.3 节 4 条必杀核查）；若连续纠正编码子会话 **2 次仍未通过**，立刻停下当前编码会话（等价 `/clear`），由主会话亲读代码接管收口或换思路重派。
6. **步骤 6：PR 合入与当场减熵（Refactor After）**
   - **动作与产出**：提 PR 走 `.github/workflows/ci.yml`（`main` 3–5 分钟快门）；合入后顺手删除本切片顺带取代的 0 调用导出与旧桩（依托 Git 留史，不留僵尸代码），并让合后 `full` 兜底全量。

### 2.2 切片粒度与并串行规则（防炖菜海啸与共享砧板碰撞）

- **理想切片粒度**：`1–3` 天内可完成并真玩验证；代码改动集中在同 1 个功能闭环，覆盖 `world/ -> rules/ -> client/ -> tests/e2e/` 纵贯线，通常触及 `2–6` 个文件、`100–600` 行净变更。
- **并发硬上限**：在 `ALIVE-1` 与 `PLAY-1` 跑通并经亮圳试玩认可前，全仓并行开发工作树（`worktree`）**硬上限 `<= 2` 棵**。
- **共享砧板（Shared Chopping Board）串行清单**：以下文件一旦被多分支同时改动必致接口/语义冲突，凡触及同一文件者**一律串行排队**：
  1. `server-plugin/index.mjs`（宿主总装）
  2. `server-plugin/rules/load/registry.mjs` 与 `mount.mjs`（数据总装与 Fail-Loud 管线）
  3. `world/actions/core.json` 与 `world/ontology/dimensions/*.json`（全局词典与动作契约）
  4. `tests/e2e/vertical-slice-smoke.test.mjs`（总生命线烟测）

---

## 三、多角色协作与治理设计（如何协作）

吸收 *MMM* 主刀手制、*DoD* 单一系统掌门与 *DDD* *Hands-on Modelers*，取消“只转发不管手感的调度员”，确立 **五位一体的清晰权责矩阵**：

### 3.1 角色定位与权限边界表

| 角色 | 运行形态与模型 | 核心职责（Owns） | 严禁越权边界（Never） |
|---|---|---|---|
| **亮圳** | 产品经理（Slack DM / Orca App） | 定北极星、产品取舍（**`【产品拍板】`**）、亲自试玩验收、掌控唯一删旧档案/放宽测试/改红线/额外充值审批权。 | 不盯琐碎代码细节；技术内部调优无需请示。 |
| **李白 (`bot:李白`)** | 本机 Orca Bot（协调中枢） | 承接亮圳指示并分发任务；统筹工作树与本地/云端配额；对**纯技术分支决策**直接拍板并在汇报中一句话备案；守护审批闸门与凌晨安静时段；审阅外顾问（Gemini）架构方案并交给主会话。 | 不替代亮圳批准 B 类产品/删除/放宽测试项；不隐藏坏消息。 |
| **主会话（Hands-on Head Chef）** | Orca Chat 订阅会话（主力推荐 Opus / Sonnet 或 Gemini 4 Neon） | **定切片方案、写关键跨模块接口与数据结构、亲跑 `npm start` 试玩与性能剖析、在子代理两纠失效时亲自写完最后一公里、按清单审 diff 与开 PR**。 | 不允许用任何 Claude API；不得擅自删历史资产/放宽 E2E 红线/单意图硬编码；**不得把写完后的自审权也揽在自己身上（必须异族干净复核）**。 |
| **执行 / 审查子会话** | Orca Chat 独立子工作树/干净会话（订阅额度；Bulk JSON 可辅 DeepSeek） | **执行端**：按清晰任务书在限定边界写规则+测试。**审查端**：零先验历史、跨模型族只读审 `git diff`，行使一票否决权（`必须改`）。 | **严格三原则**：① 编码与审查**模型族必须不同**；② 不得扩改边界外文件；③ 不准自行修改/弱化既有 E2E 与负向不变量测试。 |
| **Gemini 独立顾问席** | Antigravity（Gemini 4 Neon / Hydrogen 订阅） | 重大里程碑转折、全库结构性债务诊断、底层疑难根因复盘与架构演进建议（**低频高杠杆，不绑进每张小卡日常流水线**）。 | 不承担每条小 PR 的日常打卡门禁，以免拉长周转、浪费订阅周额度。 |

### 3.2 轻量交接、主会话换班与长期防漂移

- **唯一状态交接文件（Memento `state.json`）**：不再在 `docs/卡档案/` 囤积 6 份散文。当前切片仅在未入库临时状态或切片卡根目录维护一个极简 `state.json`（含 `slice`, `branch`, `phase`, `blocker`, `nextAction`, `verifiedCmds`, `pitfalls`）。主会话（或长程子会话）每次上下文余量降至 **20%–50%**、**主动停止前**，必须先落盘 `state.json`，再走干净新会话接班。
- **主会话换班触发条件（满任一即换）**：
  1. 连续合入 **3–5 个切片**；
  2. 上下文发生 **>= 2 次自动压缩**（`compaction`），或明显出现遗忘文件名/开始重复试错；
  3. 每日工作段落自然收尾。
  - **接班动作**：新主会话通过 `orca orchestration run-use --id <run_id> --json` 接管唯一总台邮箱，开局仅读 **3 样东西**：`docs/产品原则.md`、精简 `CLAUDE.md`、`node tools/gen-status-snapshot.mjs`（本地现算状态，不入库）及当前切片 `state.json`。
- **AI 长期跟住架构的 5 条结构防漂移铁律**：
  1. **架构下沉进确定性代码**：靠 `kernel/files.json` + `tsc` + `registry.mjs` 启动期 Fail-Loud 强校验，让模型写错立刻红，而非指望它背诵长文档；
  2. **`CLAUDE.md` 与 `AGENTS.md` 单向零膨胀**：`CLAUDE.md` 硬顶 `<= 60` 行（每加 1 条先删 1 条），`AGENTS.md` 只做 1 行指针，严禁循环 `@` 互指；人类背景备注全放 `<!-- ... -->` 注释不消耗系统提醒注意力；
  3. **多 worktree 防自动记忆串味**：启动 Claude Code 类任务子会话时显式隔离 `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`，且一棵工作树绝不原地切分支复用旧会话上下文；
  4. **两纠不改即 `/clear`**：连续 2 次纠错未能修复同一问题，立刻废弃脏上下文重开新会话，禁止第三轮“堆补丁抢救”；
  5. **当场清理保持“亮灯大道”**：切片每打通一段，当场删净临时 0 调用导出与僵尸桩，让下一班 AI `grep` 到的每处先例都是正确范式。

---

## 四、派活机制详细设计（怎么派活）

### 4.1 强制 Orca Chat 模式（`--surface chat`）与零 Claude API 落法

依据已核实的本机 `orca` CLI 规范，彻底停用旧版强依赖 `ANTHROPIC_API_KEY` 与 `--max-budget-usd` 的无头脚本 `tools/dispatch/dispatch.mjs`（特别是其 `clearClaude` 主动抹除 OAuth/会员令牌的设计必须封存/移除），统一采用 **Orca 原生 Chat 订阅工作流**：

1. **交互式直派 / 交接（推荐主路径）**：
   - 新开工作树并拉起 Chat 窗口：
     ```powershell
     orca worktree create --name <slice-name> --no-parent --agent <claude|antigravity|codex> --model <model-id> --effort <medium|high> --surface chat --setup skip --prompt "<精简任务书>" --json
     ```
     *注：建树后在该工作树手动执行一次 `npm ci`（或按库设置）；完成后由主会话或亮圳在 Orca Chat 面板直接观察结果。*
   - 在已有工作树开干净审查/编码 Chat 会话：
     ```powershell
     orca agent launch --agent <claude|antigravity|codex> --worktree path:<abs-path> --surface chat --model <model-id> --effort <medium|high> --prompt "<任务书>" --json
     ```
2. **需要主会话自动回收结果的受控子代理（Orchestration Worker）**：
   - 将长文本任务书先写成文件（严禁 shell `<<` heredoc 卡死），再调用：
     ```powershell
     orca orchestration worker-start --environment local --worktree <new-top-level|new-child|current> --agent <claude|antigravity|codex> --model <model-id> --effort <medium|high> --spec-file <path-to-spec.md> --json
     ```
   - *CLI 事实纠偏*：`worker-start` 命令本身不接收 `--surface` 开关，它会严格遵循 Orca 设置中为该 Agent 配置的 **Chat | CLI 默认项（即 Chat）** 启动，禁止用 `orca terminal` 去读写或干预；一律通过 `orca orchestration send` 与 `orca orchestration worker-read --dispatch <id> --source auto` 通信与读取结果。
   - **禁止调用 `orca open` 抢焦点**；按 `worker-start` 返回句柄追踪完成通知（无需轮询）。

### 4.2 四套精简 Prompt 模板（彻底停止拼接 11.6 KB 旧 `CLAUDE.md`）

> 原则（*Claude Code Best Practices* + *Vibe Coding*）：子代理是带着地图进冷库的熟手，**只给它“任务目标、公共部件精确坐标、2 行真实数据样本、允许修改范围、可运行验收与破坏验证”**，整套规则由仓库根目录 `CLAUDE.md` 自动加载，严禁在每次 Prompt 头部重复黏贴。

#### 模板 A：主会话接班短 Prompt
```text
你是《无限原野》主刀手主会话。请先只读：`docs/产品原则.md`、`CLAUDE.md`、当前 `state.json`（若有），并本地运行 `node tools/gen-status-snapshot.mjs` 看清当前主线。
运行 `orca orchestration run-use --id <run_id> --json` 接管总台。
本次目标：推进切片 `<切片名>`，以“能真实操作游玩、不硬编码、通过端到端双向/负向测试”为唯一收口标准。先核对现有公共部件，不要新造轮子。
```

#### 模板 B：编码子会话任务书模板（`spec-encode.md`）
```markdown
# 任务：实现切片 `<切片名>`（只做本目标，禁止顺手重构无关目录）
1. **玩家可观察目标（1–2 句大白话）**：
   - 例如：打通“买水→喝水解渴”完整链路，并在 `client/` 可点击操作、在日志中显示人话原因句。
2. **必须复用的公共部件（精确文件#函数，禁止重造）**：
   - `server-plugin/rules/economy/ledger.mjs` (`transfer`, `balance`)
   - `server-plugin/rules/body/body.mjs` / `rules/status/status.mjs`
   - `world/actions/core.json`（走通用效果原语，严禁按物品/意图 ID 写 if-else 特判）
3. **数据样例（1–2 行真实格式）**：
   - 从 `world/ontology/dimensions/item.json` 取 1 条真实含 `material` 的行作为格式参考。
4. **允许修改的文件范围（白名单外禁改）**：
   - `world/actions/core.json`、`server-plugin/rules/<域>/...`、`tests/e2e/...`
5. **验收与防假绿证明（必须附原始终端输出）**：
   - 跑通：`npm run typecheck` + `node --test <目标测试>` + 本地 `npm start` 真实试玩截图/日志；
   - **破坏自证**：手动把关键代谢或守恒条件临时改坏跑一次确认必红，然后还原；
   - 严禁放宽任何已有 `tests/e2e/` 断言，严禁留 `E-ACT-WRITER-NOT-READY` 桩。
```

#### 模板 C：干净上下文异族审卡 Prompt（`spec-review.md`）
```markdown
# 审查任务（干净只读上下文，不改代码）：审核分支 `<branch>` 相对 `origin/master` 的 diff
`skip style` —— 跳过代码风格、命名偏好、格式化和顺手抽取新抽象的吹毛求疵！只死盯以下 5 条硬底线：
1. **红线硬编码**：是否出现按物品 ID、场景名、单意图的特例 `if/switch`？（亮圳永久红线 `fd8d5bf2`）
2. **假绿与降标**：是否偷偷删除/放宽旧测试断言，或把生理/价格/掉落参数调到失真来凑绿？
3. **架构越界**：`kernel/` 是否保持 `<=15` 文件且 0 外部依赖？是否出现循环 import 或绕开 `ledger.mjs` / `saveDigest` 写状态？
4. **半成品桩与孤岛**：是否残留触发得到的 `E-ACT-WRITER-NOT-READY`、静默空吞分支、或 0 生产调用的死导出？
5. **实跑证据核实**：核对提交者贴出的命令结果与修改文件是否真实对应（若改平衡数据，核对是否给出 `literature`/`design_spec` 出处）。

输出固定二选一结论：【可合】或【必须改】（必须列精确 `文件:行` 与问题本质）。
```

#### 模板 D：DeepSeek 批量机械填表 Prompt（仅用于大批量纯 JSON 数据补充，严格可控）
```text
你只负责为 `world/ontology/dimensions/item.json` 中缺失 `material` 的消费品补充标准数据键。
规则：
1. 只能输出标准 JSON Patch / 完整条目数组，不得修改任何 `.mjs` 代码。
2. 禁止自编材料 ID，只能使用 `world/ontology/dimensions/material.json` 中已存在的合法键；找不到的标记 `"material": null, "note": "missing_in_material_table"` 停下交人裁决。
3. 每条必须给出 `"source_tier": "literature"` 或 `"design_spec"` 简短依据。
4. 先试做 10 条交主会话抽检格式与键名无误，再批量完成余下条目。
```

### 4.3 零 Claude API 下的模型路由与额度降级矩阵

| 任务场景 | 首选订阅组合（零额外 API 费） | 编码/审查异族搭配 | 额度吃紧（<=40% 或 5h 触发限制）降级路径 |
|---|---|---|---|
| **主会话（定骨/真玩/收口）** | Claude Code（订阅 Opus/Sonnet）或 Antigravity Neon | 自任主刀手 + 另开异族审 diff | 主会话切另一组订阅（如 Claude ↔ Antigravity Gemini），先落盘 `state.json` 再无缝换班 |
| **复杂规则编码（事务/经济/人口调度）** | Claude Sonnet（Orca Chat 订阅） | Gemini 4 Neon / Codex 干净会话审 diff | 切 Antigravity Gemini 4 Hydrogen/Neon 或 Codex 订阅写，Claude/另一族审 |
| **批量机械 JSON 补全（如 421 条 `item.json`）** | DeepSeek（走独立轻量脚本 + `DEEPSEEK_API_KEY`，严禁 `v4-pro`） | 主会话抽验前 10 行 + 校验器全量过一遍 | 直接停表，改由订阅模型分 2–3 批手动填表 |
| **独立架构全库体检 / 深坑排错** | Antigravity（Gemini 4 Neon High） | 与 Claude / Codex 结果交叉印证 | 周额度 <= 40% 立即按红线停手记断点，等待亮圳/李白重排 |

- **防卡审批弹窗（Approval Dialog）铁律**：
  1. 子会话派活全部限定**允许修改的文件白名单**与仅限 `F:\dnd-worktrees\dnd\` 工作树内命令；
  2. 多行内容写进临时 `.md` 文件配合 `--spec-file` 或 `git commit -F`，禁用引号嵌套和 heredoc；
  3. 需要新开环境一律用明确的 `orca` 子命令，绝不在脚本里隐式修改 `~/.claude`、`PATH` 或系统级 `.githooks`。

---

## 五、编码、测试与质量保障详细设计（怎么写代码与把控质量）

### 5.1 编码规范与“不准硬编码”的结构化落地（不靠 1.85 MB 官僚脚本）

严格落实亮圳永久红线（`fd8d5bf2`）与 **11-29 11:32 三个追问担忧**，改用**代码结构与低摩擦检测**双重锁死：

1. **三层单向依赖架构**：
   - `L0 kernel/`（`<= 15` 文件，0 外部/领域引用，0 内部循环）；
   - `L1 rules/`（按域分目录，通过 `rules/load/domains.mjs` 静态清单向内核注册清理/实例化/写者/推进钩子，各域之间禁止反向依赖 `transport/` 或 `client/`）；
   - `L2 transport/ + client/`（`transport` 把引擎权威状态与事件因果句投影为标准 JSON，`client` 只读展示并把玩家参数提交回 `act`）。
2. **结构化消除硬编码（数据驱动 > 扫描警察）**：
   - **禁止动作/物品特判**：所有动作定义进 `world/actions/*.json`，所有可消费/工具/场所规则属性进 `world/ontology/dimensions/*.json`，`rules/act/` 只读通用效果原语字段（`effects`, `whenRX`, `costRows`, `otherwise` 拒绝理由表）。**若需增加“喝茶”、“修路”、“卖柴”，只能添数据行与通用品类维度，不许改 `.mjs` 分支。**
   - **Fail-Loud 资产调理管线（ACP）**：`rules/load/registry.mjs` 在世界挂载第 0 秒校齐跨表必填维度与合法外键；缺字段当场 `throw`，消灭运行时兜底 `|| 100` 或 `UNKNOWN` 传染。
   - **正面回应亮圳三大担心（0 新增门禁层）**：
     - *防“靠搬家/豁免过静态检查”*：彻底清零 `scanclasses.json` 整文件豁免名单；“新增豁免/改基线”设为**仅亮圳本人可批**；靠 `kernel/files.json` 与 `tsc` 拓扑锁死结构而非堆正则表达式。
     - *防“调低数值让 30 天 E2E 假绿”*：E2E 必设 **双向合理区间 + 负向“断水断粮必死”夹具**；凡改 `world/` 生理/经济基准常数，PR 审查必须逐行核对 `literature`/`design_spec` 依据，功能卡夹带改平衡数值一律打回。
     - *防“遇事又忍不住加护栏”*：死守 `CLAUDE.md` **60 行天花板与一进一出制**；任何 bug 事后复盘**禁止新造检查器、流程卡、裁定文书**，唯一合法修复物是“补数据 + 修逻辑 + 1 条最小行为复现测试”；每周李白/亮圳扫一眼近 20 次提交触摸游戏代码占比（跌破 **60%** 立即删减治理代码）。

### 5.2 重组后的 4 层测试金字塔（Test Trophy）

适配本机硬件限制（`本机放行检查.ps1`：空余内存 `>= 10 GB` 放行，`< 6 GB` 叫停），把重心放在**宽集成 + 零 mock 真玩烟测**：

| 层级 | 运行环境与频次 | 耗时目标 | 覆盖内容（去伪存真） |
|---|---|---|---|
| **L1 本地微反馈** | 本机工作树（随改随跑，仅跑单文件/单域） | **`< 15 秒`** | `npm run typecheck` + 极薄结构护栏（`kernel<=15`、0 循环、0 `archive/` 引用）+ 本切片修改域单测（`node --test tests/kernel/<域>.test.mjs`）。 |
| **L2 PR 必过闸门 (`main`)** | GitHub Actions `pull_request` | **`3–5 分钟`** | `npm ci` → `typecheck` → 极薄结构检查 → 全部 `tests/kernel/*.test.mjs`（行为与守恒测试）→ **`tests/e2e/` 零 mock 真玩+负向断水必死+读写重放一致+修复复制问题后的快速拔线**。 |
| **L3 合后与每晚体检 (`full`)** | GitHub Actions `master` push & 每日 18:00 | `<= 15 分钟` | L2 全套 + `tools/bake/build-grid.mjs --check` + `tools/convert-people.mjs --check` + **10 局随机合法动作模糊代理**（验证连续随机玩不崩溃、账本永平）。 |
| **L4 云端压测长跑** | 腾讯云 `dnd-runner` (`tools/cloud/`) | 按里程碑 | 754 人 30 天（要求 `<= 6s`）→ 1 郡 6 万人 → 9 省 31 郡百万级人口压测 + 内存泄漏采样。 |

> **关键瘦身修复**：改掉 `e2e-wire-cut.mjs` 每行把 `24.78 MB` 的 `assets/` 完整复制 11 次的行为（无界面 E2E 根本不读字体文件，浏览器冒烟改用只读路径映射/目录符号连接即可，单这一项就能砍掉 PR CI 大量无谓磁盘复制时间）。

### 5.3 代码审查清单（`skip style` 精简必查 7 项）

审卡者收到 `git diff` 后，**只查这 7 件决定生死的实事**：
1. **[红线]** 有无按 ID、名称、特定场景或单一意图写的 `if/switch` 特判？新增品类/行为是否只动了数据表与通用原语？
2. **[假绿]** 有无篡改或弱化既有测试断言？有无借调低生理消耗、虚增开局物资来凑过 30 天测试？
3. **[内核边界]** `server-plugin/kernel/` 是否依然 `<= 15` 文件、0 外部依赖、0 循环引入？
4. **[账本与重放]** 状态写入是否全部经由 `transaction.mjs` 且可重放至 `saveDigest` 逐字节一致？钱物是否严格双分录守恒？
5. **[真实玩家可达]** 新增功能是否真的从 `index.mjs` 和 `client/`（或 API 入口）走得通，没有制造新的 0 调用孤岛或 `E-ACT-WRITER-NOT-READY` 桩？
6. **[Fail-Loud 与真实]** 缺必填维度或坏数据是否在加载期立即抛错，而不是靠静默默认值粉饰过去？
7. **[减熵核实]** 如果本 diff 替代了旧写法，旧的死导出/僵尸分支是否已经当场删干净？

### 5.4 `.github/workflows/ci.yml` 与 `tools/` 极简终态设计（B 类执行目标）

#### 终态 `.github/workflows/ci.yml` 完整建议稿（替代现行 91 行复杂版 + 103 行 `cloud-test.yml`）
```yaml
name: CI

on:
  push:
    branches: ['master']
  pull_request:
  schedule:
    - cron: '0 18 * * *'

jobs:
  main:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: node tools/guard/check.mjs
      - run: node --test "tests/kernel/*.test.mjs"
      - run: npm run test:e2e
      - run: node tools/guard/wire-cut.mjs

  full:
    if: github.event_name != 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: node tools/guard/check.mjs
      - run: node tools/bake/build-grid.mjs --check
      - run: node tools/convert-people.mjs --check
      - run: node --test "tests/kernel/*.test.mjs"
      - run: npm run test:e2e
      - run: node tools/guard/wire-cut.mjs
      - run: node tools/gen-status-snapshot.mjs
```

#### 终态 `tools/` 目录结构（从 `100 文件 / 1.94 MB` 裁到 `~16 文件 / < 150 KB`）
```text
tools/
├── guard/
│   ├── check.mjs          # 极薄 4 项结构底线（kernel<=15 & 0外部引入 & 0循环、0 archive/引用、生产0硬编码中文正则/非法字面量）
│   └── wire-cut.mjs       # 轻量拔线校验（不克隆 24.78 MB assets/）
├── host/
│   └── serve.mjs          # 现成零依赖 HTTP 开发宿主（保留）
├── bake/
│   └── build-grid.mjs     # 区域网格离线烘焙与 --check（保留）
├── cloud/                 # 腾讯云长测与压测脚本（保留，去卡档案绑定）
├── convert-people.mjs     # 居民/家户数据转换与 --check（保留）
├── gen-det-tables.mjs     # 确定性数学查表生成（保留）
├── gen-status-snapshot.mjs# 本地无状态状态快照（去除基线与卡档案耦合，保留）
└── bulk-fill-ds.mjs       # 可选：仅用于大批量纯 JSON 填表的 DeepSeek 极简脚本（替代原 9 文件 tools/dispatch/）
```
*彻底退役*：`tools/accept/`（1.85 MB 64 文件整包）、`tools/entry-registry*.mjs`、`tools/notify/`、`tools/dispatch/`（API 版）。

---

## 六、对亮圳的汇报与决策机制（怎么跟亮圳汇报）

### 6.1 权限切分与节奏纪律

| 事项类别 | 李白 + 主会话直接处理（事后一句话简报） | 必须停下交亮圳拍板（`【产品拍板】`） |
|---|---|---|
| **技术与日常** | 修 bug、写/改内部接口、接通 `sim-tiers.mjs`、补齐已有规则表里的缺失 `material`、优化内存/耗时、普通技术重构、合入达标切片。 | **删除仓库历史文件/目录/分支、删或放宽既有测试、修改永久红线或 `tools/guard` 豁免、更改玩法内容/数值尺度、额外充值或增配花钱、调整交付优先级。 |
| **触达频率** | **Slack 静音时段（伦敦 23:00–09:00）零打扰**，除非发生密钥泄漏或意外资金狂烧事故。 | 每天 **伦敦 09:00–09:30** 发 1 封大白话晨报汇总夜间进展与待拍板项；每个完整可玩切片（如 `PLAY-1`）出炉时附“本地启动试玩邀请”。 |

### 6.2 三套大白话 Slack 汇报模板（禁术语堆砌，必报真实坏消息）

#### ① 晨报模板（每天一次）
```text
【早报｜《无限原野》进展】
1. 昨晚真实推进：
   - 打通了 [XXX 玩家可玩行为]，现在打开网页能 [具体能点什么/看到什么]。
   - 754 人连跑 30 天现在只需 [X.X 秒]（之前 10.5 秒/天），存档 [X.X MB]。
2. 硬指标体检：
   - 真实可玩动作数：[N] 个；最近 20 次提交真正改游戏本体的占 [XX%]。
3. 没兜着的问题 / 卡点（必填，无隐瞒）：
   - 例如：某类造物现在还算不出合理售价 / 浏览器端导出大于 5MB 还有卡顿 / 某项额度还剩 XX%。
4. 今天请您拍板的 [N] 件事（另附选择卡，不急的话我先做不越界的 A 类活）。
```

#### ② 决策卡模板（必须停下等亮圳定夺时）
```text
【请您拍板：<一句话标题>】
- 现状问题：用人话说明卡在哪里、不改会怎样。
- 选项 A（推荐）：做法 + 好处 + 代价/风险。
- 选项 B：做法 + 好处 + 代价/风险。
- 若今早不回：我会先继续推进不碰红线的 [X 任务]，绝不私自越权改动本项。
```

#### ③ 里程碑试玩邀请模板
```text
【可以亲自打开玩 15 分钟啦｜<切片名>】
- 您打开电脑后在 `F:\dnd-worktrees\dnd\antigravity`（或对应主线分支）跑 `npm start`，浏览器打开显示的网址。
- 这次重点试试这 4 件事：1) 选出身落脚 → 2) 走去干活赚钱 → 3) 买水买粮吃喝 → 4) 看时间跨天和重开读档。
- 目前故意还没做/已知粗糙的地方：[诚实列出 1–3 条]，玩完把最别扭的地方直接发语音给我就行。
```

### 6.3 机制化根绝“报喜不报忧”的三道锚点

1. **晨报强制“实话缺口栏”**：李白模板硬性要求每份汇报必须写清“昨天暴露了什么还没修通的问题 + 真游戏代码提交占比”，禁止只列通过项。
2. **用 3 个物理无法造假的产品指标代替测试通过率**：① 玩家真正能选的动作总数（现仅 `2`）；② 白石镇 754 人 30 天真实推进耗时与正常/断水死亡率；③ 最近 20 次提交中实际触及 `server-plugin/`、`world/`、`client/` 的占比（低于 60% 自动报红）。
3. **里程碑直接交给亮圳本人试玩 15 分钟**：文字 RPG 的交互别扭、数字荒谬和假死，真人点 10 分钟会瞬间全部显形，彻底杜绝“汇报全绿、打开不能玩”。

---

## 七、可直接照搬的落地包

### 7.1 新版极简 `CLAUDE.md` 完整草案（直接替换现行 `origin/master:CLAUDE.md`，共 49 行）

> 与之配套的仓库根目录 `AGENTS.md` 保持唯一 1 行单向指针：`规矩只在 CLAUDE.md 一处（含不准硬编码红线），先读它。` 绝不互指。

```markdown
<!-- 人类/协调备注：2026-11-30 依据《无限原野》北极星与第一性原理重塑（≤60 行天花板；一进一出：每加 1 条规矩须先删 1 条旧规矩） -->
# 《无限原野》研发铁律（全仓唯一规矩，<= 60 行）

## 1. 北极星与永久红线
- 你在写《无限原野》：按 `docs/产品原则.md`，做九省 31 郡全规模、规则引擎唯一真相、不依赖 AI 也能完整游玩的高自由度文字 RPG。每次动手前先问：**这会让玩家今天多玩到真实循环吗？**
- **永久不准硬编码红线（亮圳 fd8d5bf2）**：不得为单个意图单独写登记动作、单独加特例分支、或写只在一种情况下成立的规则；同类需求一律落数据表与通用效果原语；禁止按 ID/名字/场景特判。
- **L0 内核边界**：`server-plugin/kernel/` 只留无领域语义底座（`kernel/files.json` 硬上限 `<= 15` 文件，0 外部引入，0 循环依赖）；业务规则全进 `server-plugin/rules/`。
- **安全与原创**：不读写不输出 `SillyTavern/data/*/secrets.json` 与任何密钥；DeepSeek 仅用 `DEEPSEEK_API_KEY`；守 `world/i18n/blocklist.zh.json` 屏蔽表；未成年 NPC（由出生时间派生）不进恋爱或亲密情节。

## 2. 编码、数据与防假绿纪律
- **加载期 Fail-Loud，运行期真实派生**：缺必填维度或坏数据在挂载期直接报错，不拿静默默认值凑合；未知就是 `unknown`；钱物严格双分录守恒，状态变更经 `transaction.mjs` 保同版本 `saveDigest` 逐字节重放一致。
- **不留僵尸桩与 0 调用孤岛**：禁止在玩家主路留下 `E-ACT-WRITER-NOT-READY` 桩；切片跑通后当场删净已被取代的死代码（Git 留史）。
- **测试验证真实行为与正反不变量**：不为测试造私有接口或假数据；禁止改低断言或调低生理/经济数值制造假绿；每个修复/功能都要经过“故意改坏核心规则测试必红”检验。

## 3. 协作分工、模型与工作方式（Hands-on Head Chef 垂直切片）
- **严禁调用 Claude API**：禁止读取/使用 `ANTHROPIC_API_KEY`、`CLAUDE_API_KEY` 或 `--max-budget-usd`；一律使用 Orca Chat 订阅会话（`--surface chat`），大批量纯 JSON 填表可辅 `DEEPSEEK_API_KEY`。
- **主会话是动手主刀手**：负责定切片目标、写跨模块深接口与数据样例、亲自 `npm start` 试玩和 `--cpu-prof` 剖析、在子代理两纠未通时亲自收口、审 diff 合 PR。
- **异族干净审查 + 严控并发**：编码模型与审 diff 模型**必须不同族**；审卡用干净新会话加 `skip style` 只查红线/假绿/边界/孤岛；在首片玩顺前并行工作树 `<= 2` 棵，修改 `index.mjs`、`registry.mjs`、`mount.mjs`、`world/actions/core.json`、`dimensions/*.json` 一律串行。
- **防失忆与两纠换人**：连续纠正 2 次仍未改对立即开干净新会话（禁用全局自动记忆跨 worktree 串味）；长会话余量 20%–50% 时先把断点写进工作区 `state.json` 再换班；主会话每合 3–5 切片或压缩 `>= 2` 次即换班并接管 Orca Run。

## 4. 测试、汇报与唯一审批闸门
- **本机快测、全量上云**：本机按 `本机放行检查.ps1` 空闲内存（`>= 10 GB`）只跑 `npm run typecheck`、本域单测与目标 E2E；PR 由 `.github/workflows/ci.yml` 把关。禁用 `git push --force`；除内存实测不足并在提交说明注明外，不用 `--no-verify`。
- **对亮圳沟通与唯一审批权**：协调统一找 `bot:李白`；伦敦 23:00–09:00 非资金异常/泄密不打扰，对亮圳只说大白话、不报喜不报忧。**凡涉及删除仓库历史文件/目录/分支、放宽或删减既有测试、新增门禁或豁免、改变世界玩法/数值尺度、额外花钱，必须停下交亮圳本人批复，任何会话不得自批。**
```

### 7.2 从今天起按顺序执行的分步落地路线图（Step 1 → Step N，A/B 严格二分）

> **执行原则**：先通再瘦、不踩红线。**A 类**全部是“补数据、解循环、删崩溃桩、接通已有模块、提速与写通 E2E / 可玩闭环”，完全不涉及删除仓库历史文件/分支、不放宽现有测试、不私定产品大口径——**李白审核无误即可今晚直接交主会话开工**；**B 类**涉及废旧规矩、删大块历史文件/工具/分支、重组历史测试、改 `CLAUDE.md` 与产品世界拍板——**整理为明早亮圳桌面唯一一份批复清单，点一个做一项**。

---

#### 【A 类】纯技术立即可动路线（不碰审批红线，Step A1 → Step A6）

| 顺序 | 目标与对应文件 | 精确改动动作 | 硬核验收方式 |
|---|---|---|---|
| **Step A1**<br>补齐数据根基与加载期 Fail-Loud | `world/ontology/dimensions/item.json`<br>`server-plugin/rules/load/registry.mjs`<br>`.gitattributes` | ① 检查并补全 `item.json` 中缺失 `material` 的实用/食饮关键行（优先保证所有消费品、工具、起手物按 `literature`/`design_spec` 补齐，绝不在代码特判物品）；② 在 `registry.mjs` 挂载期加上必填维度（如可消费物品 `material`）完整性 Fail-Loud 检查并把常用查询表冻结为 $O(1)$ 索引；③ 给 `world/bake/grid-w0.json` 补 `eol=lf`。 | `npm run typecheck` 0 错；故意删掉一件食物的 `material` 时 `index.mjs#init` 第 0 秒立即报错拒载；`node tools/bake/build-grid.mjs --check` Windows 下通过。 |
| **Step A2**<br>拆解内核循环、去掉双挂载与热路径垃圾消耗 | `server-plugin/kernel/{storage,transaction,save}.mjs`<br>`server-plugin/kernel/load/save.mjs`<br>`server-plugin/index.mjs`<br>`server-plugin/rules/load/mount.mjs`<br>`server-plugin/rules/transport/router-caps.mjs`<br>`server-plugin/rules/gen/materialize.mjs` | ① 拆开 `storage <-> transaction` 与 `save <-> load/save` 共 5 条循环引入（只保持 `kernel/files.json <= 15` 不超限）；② 修复 `index.mjs#loadSlot` 读档双重 `mountKernel`；③ 删掉 `mount.mjs` 对 `checkFootprints` 的第 2、3 次冗余重复调用；④ `router-caps.mjs` 一次缓存 `wire.enums` Map；⑤ `materialize.mjs#onPlaced` 改为按单元分组+已物化早退。 | `npm run typecheck` 与已有 `tests/kernel/*.test.mjs` 全绿；静态扫描确认 `kernel/` 0 循环依赖、0 外部引入；开局 `act_choose_origin` 落位耗时显著下降。 |
| **Step A3 (`ALIVE-1`)**<br>白石镇 754 人毫秒级活过 30 天 + 存档瘦身 | `server-plugin/kernel/{rx,save}.mjs`<br>`server-plugin/rules/sim/sim-tiers.mjs`<br>`server-plugin/rules/body/{body,death}.mjs`<br>`server-plugin/rules/status/status.mjs`<br>`server-plugin/rules/economy/ledger.mjs` | ① 先跑 `node --cpu-prof` 拿白石镇 30 天性能火焰图；② 把 0 调用的 `sim-tiers.mjs` 按近景逐拍/远景仿真岛粗周期接进 `advance`；③ 修实 `rx.mjs` 算术定点精度（替代拟合截断误差）；④ 接通 `body.mjs -> statusView`、`death.mjs` 结算清理，清零正常生死路径的 `E-ACT-WRITER-NOT-READY` 桩；⑤ 启用 `save.mjs#logSegments` 封段。 | **硬指标**：白石镇 + 5 村 754 人连跑 30 天耗时 **`<= 6s`（`< 200ms/天`）**；单槽存档 **`< 2.0 MB`**；读档 `loadSlot -> replayApply` `saveDigest` 逐字节一致且 `< 1s`；专门构造玩家与 NPC 死亡用例 0 崩溃、账本平账。 |
| **Step A4**<br>升格防假绿 E2E 与加速拔线验证 | `tests/e2e/vertical-slice-smoke.test.mjs`<br>`tools/accept/e2e-wire-cut.mjs` | ① 在现有烟测中并入：754 人 30 天模拟耗时断言 + **食水消耗合理区间 + 负向“断水断粮必死”夹具** + 10 局随机合法动作无崩溃检查；② 改造 `e2e-wire-cut.mjs` 跳过/软连 `24.78 MB` 的 `assets/` 全量复制。 | `npm run test:e2e` 全绿；**故意把生理口渴速率改成 0 时负向夹具当场变红**；拔线脚本跑通且耗时大降。 |
| **Step A5 (`PLAY-1`)**<br>浏览器 15 分钟真实可玩 5 动作垂直切片 | `world/actions/core.json`<br>`server-plugin/rules/act/*`<br>`server-plugin/rules/economy/valuation.mjs`<br>`server-plugin/index.mjs`<br>`client/{app,bootstrap,labels,layout.json}` | ① 按通用数据表+效果原语打通 **移动、吃/喝、买/卖、做工/练艺、休息/等待** 5 类日常循环与 `otherwise` 世界内拒绝原因；② 打通 `valuation.mjs` 对带配方造物的递归估值；③ 升级 `client/` 为 4 区人话界面（环境/自身/可行动作/带原因句因果事件日志），`bootstrap.mjs` 改分块 Base64；④ 主会话 `npm start` 真实玩一局 15 分钟并扩写浏览器 E2E。 | 不写任何单物品/单意图特判；真人通过浏览器 `< 2s` 开局，走通“走去干活赚铜钱→集市买水粮→吃喝缓饥渴→休息跨日→关页重开读档”，钱物严格守恒、浏览器控制台 0 报错。 |
| **Step A6**<br>轻量工程卫生（不删库文件） | `package.json`<br>`tools/dispatch/bulk-fill-ds.mjs`（若保留） | ① 将 `package.json` 中的 `opencc-js: "^1.4.2"` 锁为精确版本保证构建确定性；② 建立 Orca Chat 派活模板，彻底停用 `ANTHROPIC_API_KEY` 与 `tools/dispatch/dispatch.mjs` 调 Claude API 的路径。 | `npm ci && npm run typecheck && npm run test:e2e` 全绿。 |

---

#### 【B 类】明早交亮圳拍板清单（涉及删改规矩/文件/测试/世界口径，Step B1 → Step B6）

| 序号 | 拍板事项与涉及文件 | 提请亮圳批准的具体动作 | 不批/批后影响说明 |
|---|---|---|---|
| **Step B1**<br>工作流与 `CLAUDE.md` 换代 | `CLAUDE.md`（替换）<br>`docs/卡档案/`（停新建）<br>`.github/workflows/cloud-test.yml`（停用） | ① 启用第 7.1 节新版极简 `CLAUDE.md`；② 正式废除每卡 `派卡/开发/反思/出题/审查.md` 多文书流与“抽查 3 条反思”规定；③ 放宽“主会话禁碰代码”为 Hands-on Head Chef（保留异族审 diff 与防自审）；④ 退役 `ci-run/*` 双推体操。 | 立省 50%+ 治理协调摩擦与一半上下文税，主会话恢复真实游玩手感；风险由“异族干净审 diff + 不可降级 E2E/负向不变量”兜底。 |
| **Step B2**<br>裁撤过度治具与死索引 | `tools/accept/`（64 文件 1.85 MB）<br>`tools/entry-registry*.mjs`<br>`tools/notify/`、`tools/dispatch/`<br>`world/ontology/state-owners.json` & `.d/*.json`<br>`world/rules/tables/kernel-constants.json` | ① 把 `tools/accept/` 精简替换成极薄 `tools/guard/`（`<100 KB`，只留 4 项结构底线）；② 删除已彻底失效的 `entries.json`（12/12 死链）、`entry-registry*.mjs`、`scanclasses.json`、`tools/notify/`、依赖 API 的 `tools/dispatch/`；③ 清理 `state-owners` 38 条死引用与 `kernel-constants.json` 死路径。 | 彻底卸载 1.8+ MB 门禁维护负债与误报返工（此前返工率 58%）；删后全由 Git 保留完整历史。 |
| **Step B3**<br>测试减负与极简 3–5 分钟 CI | `tests/accept/`（479 文件）<br>`tests/acceptance/`（183 文件）<br>`.github/workflows/ci.yml` | ① 停用/删除 479 个门禁工具自检文件；② 对 183 个历史卡绑定验收逐批核验：守真实世界不变量者并入 `tests/kernel/`，纯拟合历史内部形状者随历史退场（含拟合 `rx.mjs` 截断 bug 的 `test/s2-hh1` 类断言）；③ 启用第 5.4 节极简 `ci.yml`。 | PR CI 从 17.2 分钟压回 **3–5 分钟**，恢复实时研发心流。*此项直接涉及放宽/移除旧测试，必须亮圳本人点头。* |
| **Step B4**<br>内核去过度设计与死代码清理 | `server-plugin/kernel/{handles,errors,det-math}.mjs`<br>`rules/` 中确认 0 调用孤岛 | ① 在 `PLAY-1` 跑稳后，剥除 `handles.mjs` Proxy 仪式并将领域常量迁回 `rules/`；② 删去 `errors.mjs` ~220 个未使用的未来预占码；③ 清理/懒加载 `det-math.mjs` 尚未消费的超越函数及 `server-plugin/` 中剩余死导出。 | 让新班 AI 打开仓库看到的每行代码都是真正在跑的精干逻辑，消灭旧存量引力。 |
| **Step B5**<br>仓库物理大扫除 | `archive/`（2,529 文件 44.62 MB）<br>`docs/卡档案/`（397 文件）<br>`docs/统一底层设计/`（35 卷 10.13 MB）<br>`docs/审查/现行有效裁定.json`（82 条） | ① 删除 `archive/` 工作区文件（已安全封存在 tag `pre-rewrite-1124` 与 Git 历史中）；② 冻结/归档与当前实现脱节的 35 卷大册与 397 个历史卡文件；③ 删并 82 条裁定中已进代码或已废弃的规则条；④ 清理带违规记录的旧废弃分支（如 `feat/s2-n1`）。 | 仓库工作区体积直接瘦身 **50 MB 以上**，上下文搜索与工具扫描零噪音。*涉删历史文件与分支，须亮圳批。* |
| **Step B6**<br>世界玩法与产品口径拍板（6 问请亮圳明早点头） | `world/ontology/` & `client/` & 排期 | ① **`PLAY-1` 动作与物种**：首片是否锁定“移动/吃喝/买卖/做工练艺/休息”5 类，只先通人类还是同步加 1–2 个非人可扮演物种？<br>② **开局存粮 `coverDays`**：家户开局存粮先按 30 天还是其他天数标定？<br>③ **日照算法**：弃用地球球面纬度式、改按地区数据表自定义光照（方便奇幻极昼永夜），可否？<br>④ **`sim-tiers` 误差底线**：远景非活跃聚落粗周期近似允许的精度偏差，以及哪些关键 NPC 永不降级粗算？<br>⑤ **前端主次与 LLM 时机**：是否坚持先打磨无 AI 版极简 `client/` 直到您试玩满意，再接入 LLM 理解层与只读叙述层？`SillyTavern` 与独立 Web 谁主谁辅？<br>⑥ **白石镇开局种子**：调试阶段用固定世界种子便于复现对比，还是开局即随机？ | 一次性清空阻碍后续规则与 UI 推进的 6 处产品悬决。 |
