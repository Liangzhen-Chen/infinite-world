# 《Spec-Driven Development: From Specs to Code with AI Agents》完整压缩要点

> **版本、完整性与提取细节交代**：Simon Martinelli 著，Apress Pocket Guides 系列，2026 年出版（完整 PDF 共 167 页，ISBN-13 979-8-8688-2850-8 / 979-8-8688-2851-5，涵盖 Front Matter、Introduction 与 Chapters 1–10 全部内容）。原精读笔记 6 单元（`u00–u05`，1,421 行）逐页读完。需如实注明原笔记记录的提取瑕疵与原书小矛盾：① 矢量图与界面截图（Fig. 1-1–1-3、2-1–2-3、3-2–3-5、4-1–4-2、5-1–5-3、6-1–6-2、8-1–8-2）在纯文本层未抽取图形内部文字；② 部分表格（Table 2-1、3-1、3-4、3-6、6-1、7-1、8.10 步 tag 表、9-1、9-2、10-1）及 Ch.6/Ch.8 部分代码片（`TaskServiceIT`、`TaskViewTest`、`create table task`）存在 PDF 纯文本单元格/行抽取截断；③ 多处页眉、二级小标题及 Ch.9 p.151 脚注[^1]正文未随纯文本抽出；④ 原书偶见前后不一致与排版笔误（如 Intro 把 Ch.5 和 Ch.6 顺序写反、`Table 3-4` 与 `UC-001` 状态名称微差、Ch.8 用例文件命名大小写微差、`Requierments`、`Assitance`、`browerless`、`/playwright_-est`、`prevent prevent`）。凡截断处均不臆补。

---

## 核心原则

### 一、为什么在 AI 时代必须转向“规格驱动开发（SDD）”（Intro & Ch.1–2）
1. **软件最难的从来不是敲代码，而是明确意图并持续对齐（Intro, Ch.1）**：代码只是历史临时决策的堆积（**阳台架构 Ballet/Balcony Architecture**），能解释“今天怎么写”却不解释“当初为什么”；测试只能证明实现自洽，不保留决策背景。当 AI 工具能在几秒内生成数百行代码时，瓶颈彻底从“写得慢”变成**“以空前速度造出错误系统，且没人知道意图为何”**。
2. **规格驱动的权力反转与“单向权威”（Ch.1）**：工作流从 Code-First 转为 **Spec → Tests + Code + Docs**。代码不再是隐藏做业务决策的地方，而是执行已审批决策的地方（*code changes from place where decisions are made to place where decisions are implemented*）。实现/测试中的发现可**双向反馈**回规约，但权威真相源（Source of Truth）始终在规约。
3. **AI Unified Process（AUP）五大核心原则与三件套（Ch.2）**：
   - **五大原则**：① **可执行规约（Executable Specifications）**（不需重型 UML/形式化符号——Markdown + 清晰结构化自然语言+无歧义行为即“可执行”，吸取了历史 MDD 在“80% 自动生成 + 20% 手写混杂复杂业务”中崩盘的教训）；② **极简主义（Minimalism）**（*“如果某件产物既不增加清晰度又不支撑自动化，它就不该存在”*）；③ **内建可追溯性（Traceability by Design）**（靠 `FR-### / NFR-### / C-### / UC-###` 稳定 ID 自然涌现，不靠重工具事后补）；④ **AI 辅助、人类掌舵**（规约为 AI 划出显式边界，阻止猜测）；⑤ **一切进 Git 版本控制**，与代码同库、同 PR 共演化。
   - **三件轻工件**：**Requirements Catalog（需求目录：功能 `FR` / 非功能 `NFR` / 约束 `C`）**、**Entity Model（实体模型，直接兼作统一术语表）**、**System Use Cases（系统用例，主可执行契约）**。**User Story 开启对话，System Use Case 将意图固化为可观察行为契约**。
   - **不求一步完备，严禁孤立修改（Ch.2）**：五步微循环（`Specify → Generate → Validate → Review → Refine`）每日可跑多次，**Nothing is changed in isolation**。

### 二、需求转规约与编写可执行契约的手艺（Ch.3–4）
1. **AI 不替代人类协同建模，人工审查是防“自动化瞎猜”的关键关口（Ch.3）**：Domain Storytelling / Event Storming 等面对面工作坊产生的共享心智模型不可替代，AI 只在会后做 **总结 → 提取 → 分类**。轻信 AI “看起来完整工整”的输出跳过审查，必爆五大失效：**虚假信心、隐藏矛盾、歧义行为、错位自动化（AI 稳定且高速地大规模造错）、共享理解流失**。合格需求须正确无歧义、共同认同、内部一致、可审且版本受控。
2. **写好可执行规约的核心纪律（Ch.4）**：
   - **三项可执行检验**：两个人理解不同、测试员无法直接导出验收标准、AI 必须自行猜规则——满足其一即不合格。**好规约消除假设，而非依赖假设**。
   - **只写外部可观察行为（Observable Behavior）**：*“如果某条陈述无法从系统外部观察验证，它就不属于用例。”* 把 DB 事务、内部消息、仓储方法、UI 树刷新关在门外，外部契约才在跨架构演进中稳定。
   - **消除模糊词 + 一句一规则（One Rule per Statement）**：禁用 `normally` / `quickly` / `usually` / `if possible` / `as needed` / `should` 等遮蔽未决决策的词（*Specificity beats abstraction*）；拆分含 `and/or` 的复合句以换取原子演进 diff。
   - **用例六要素黄金法则**：Goal 写**成功结果**而非动作；Preconditions 只写起步前**必须已为真**的前提（禁混常规校验）；Main Flow **主动语态、每步一行为、人机交替节奏**；Alternative Flows 用**精确步骤号（如 step 4）**锚定业务偏离，**严禁与技术故障混写**；Postconditions **同时写明成功终态与失败不变态**（难写则必欠规约）；重要 Business Rules 须独立编号外提防埋没。
   - **刚好够用的规约（Just Enough Specification），反对 BDUF（Ch.4）**：**克制地只明确今天必须的行为，坚决拒绝猜测明天**；验收标准从用例结构中**直接派生**，而非另起炉灶重新发明。AI 由此从“爱猜的协作者”转变为**有边界的执行伙伴**。

### 三、从规约到代码、测试奖杯与工具定位（Ch.5–8）
1. **主动规约是变更的控制点（Ch.5）**：*“若写完规约后又回到即兴提示词，两周内一切重新腐化。”* AI 须在**有界上下文（需求+实体模型+目标用例+简短项目指南 `CLAUDE.md`/`AGENTS.md`+现有源码与测试）**中工作，改动严格做到不多也不少（no more, no less）；长期系统演进默认用**局部同步（Synchronization）**而非破坏性的整块重生成（Regeneration）；方法论与技术栈（Plugin）分离、规范与 API 查证（MCP）分离；**先审规约、再审代码**，人类责任并未消失而是前移到意图与契约层。
2. **规约即测试（Specs As Tests）与“测试奖杯”（Ch.6）**：测试不是后期质量门禁，而是同一契约的**验证视图**。
   - **保护可观察行为，绝不绑定内部结构**：否则重构就碎掉一群测试。
   - **Test Trophy（测试奖杯）**：静态分析（ArchUnit 等）打底、轻量单测、**以“集成测试（真实基础设施）+ Browserless 无浏览器全流程测试”为宽大核心中坚**，顶层极少量 Playwright 真实浏览器 E2E。TDD 只作用于纯业务逻辑与 API 局部设计，**勿在易变的 UI 布局上硬套 TDD**。
   - **覆盖率重新定义**：**“规格完备度（业务规则/场景流无遗漏）”高于代码行覆盖率**；**AI 能生成测试却绝不能验证业务意图**，必须靠人类用“故意破坏实现看测试是否挂”来验收。
3. **工具可选，纪律不可选（Ch.7–8）**：纯文本编辑器 + Git + AI 智能体即可实施 SDD，**从最少需要起步，痛点真出现了再加工具**；评判工具看**开放格式（Markdown）、智能体独立性（Agent 可替换）、可审查性、渐进采纳**。Ch.8 通过 **Simple Task Manager**（`One spec, three derived artifacts`）证明：**修 Bug 或改需求，第一步永远先查并更新 `/docs` 规约，再同步迁移、实现与测试**。

### 四、规模化扩展、轻量化治理与实战避坑（Ch.9–10）
1. **规模化转移瓶颈 & AI 时代最优团队变小（Ch.9）**：AI 把编码压到分钟级，移除了传统数月周期的“纠错缓冲垫”，**需求工程（把模糊业务转化为无矛盾精确契约）成为速度天花板**，最强角色变为能与业务对话排矛盾的人。澄清了意图并消除协调返工后，**最优团队规模反而变小**。
2. **有界上下文（Bounded Context）与 4 条严格治理原则（Ch.9）**：人脑与 AI 上下文窗口皆有硬上限，规模化靠**新增有界能力（自包含系统 SCS + 显式契约）**而非撑大单体；规约必须由小队**端到端拥有而非分段转手**；团队扩大人数时清晰的衰退不是因为规则太少，而是少数铁律未被一贯执行——**4 条铁律足矣**（先改规约再改行为；稳定 ID 不复用；只写可观察行为；每个上下文独立管好自己规约）。**Kanban 按单个用例流动胜过两周 Sprint**，以行为对齐度而非关单数/LOC 度量进度。
3. **没有意图的加速只是更快的混乱（Ch.10）**：漂移从“无人留意的单次绕过规约小修补”开始；SDD 悄然死于五大失效模式（模糊措辞、过度规约内部细节、弱化追溯、绕过规约让 AI `"improve this"`、代码改了规格冻结不动）。重申**自动化不能取代人类对意图与测试有效性的审查**；务实取舍适用边界（一次性脚本/原型不套重流程，长期演进/交接系统必须守纪），**“保护有界上下文、保护稳定标识符、保护可观测行为”**（Ch.10 结语）。

---

## 具体做法

1. **需求采集与规约写作流水线（Ch.3–4）**：
   - 先用 **Domain Storytelling / Event Storming** 对齐共享心智模型，会后 AI 做 Summarization → Extraction → Classification（`FR/NFR/C`）→ **人工逐项消歧、拆 `and/or` 复合规则、去模糊词**。
   - **Entity Model** 兼作术语表（表内定义核心名词、类型、必填/值域约束），用例按名称直接隐式引用实体。
   - **System Use Case 13/6 字段写法**：ID/Goal（结果化）→ Preconditions → 主成功场景（6 步人机交替）→ 精确锚定步骤号 `3a/4a` 的备选/异常流 → 双向 Postconditions（成功终态 + 失败不变态）→ 独立编号 Business Rules（`BR-###`）。
   - **四对一派生测试链**：Main Flow → Happy Path；Alt/Exception Flows → 变体/负向用例；Business Rules → 规则断言；Postconditions → 终态核验。
2. **每日协同、同步与防假绿实操（Ch.5–6, Ch.8）**：
   - 保持 `CLAUDE.md`/`AGENTS.md` 短小（示例仅 8 条全局硬规则：如业务逻辑位置、同步不重生成、限制变更作用域），把具体栈规则放入 Stack Plugin / Skill，用 MCP 查最新框架 API 防幻觉。
   - 同库同 PR 按 **5 步评审顺序**（先审规约 → 定行为 → 审实现 → 对契约 → 核测试）；UC 变更时对比规约 diff，仅同步受影响处（如 `UC-012` 仅改 5 处），拒绝无故推倒重生成。
   - **人类验收测试“黄金三问”**：① 断言是否紧扣后置条件？② Setup 是否只含声明前置条件？③ **故意删掉规则/写坏实现重跑，测试是否真会失败？** 类/注解标注 `UC` ID 追踪规格完整度。
   - **Task Manager 10+1 步 Git Tag 示范（Ch.8）**：`init`（手写愿景）→ `requirements` → `entity_model` → `use_cases_diagram`（PlantUML，因 Mermaid 不支持用例图）→ `scaffolding` → `database_migration`（Flyway 按模型生成）→ `spec_UC-006` → `implement_UC-006` → `test_UC-006`（Vaadin Browserless）→ `e2e_UC-006`（Playwright）→ 先改 `UC-006` 加 `priority` 再增量同步。
3. **工具梯次、有界协作与渐进引入（Ch.7, Ch.9–10）**：
   - 选型按痛点递进：纯 Markdown + Git + `AGENTS.md` → 轻量 CLI（GitHub Spec Kit `.specify`）→ IDE（Amazon Kiro）→ 流程插件层（AIUP Marketplace `aiup-core` + 栈插件）。
   - 多团队按 Bounded Context 切分 UI/逻辑/数据与独立流水线；用 Kanban 六列（`Draft → Review → Approved → Implemented → Verified → Deployed`）+ 定期用例精炼会 + 仓库内轻量 `Spec Dashboard` 替代 Sprint。
   - 新引入团队避开大爆炸改革：挑**最模糊、争议最多的小切片**（1 小时对齐写短用例 + 找非编写者交叉评审暴露隐含假设 + 编码落地），允许从“写完后补契约”逐步过渡到“先契约后实现”。

---

## 反模式

1. **Vibe-Coding“高产失控”与阳台架构**：跳过契约靠零碎提示猛写代码，几天后答不上来实现了什么、为什么这么写（作者亲历 Volunteer Management System 被迫推倒重来，Ch.1、10）。
2. **轻信“AI 产出的规约很工整”而跳过人工审查**：导致隐藏矛盾原样透传、歧义被 AI 高速放大、错位自动化加速造错、共享心智模型流失（Ch.3）。
3. **模糊规约、复合长句与过度规约内部细节**：在规约里写 `normally`/`should`/`quickly`、混塞数据库事务/UI 树/仓库调用方法或在一开始硬塞 8 项未来猜测特性（BDUF），使规约和代码一样一重构就碎（Ch.4、10）。
4. **隔离修改、无节制整片“重生成”与绕过规约**：规则改了不回写规约（**冻结规约 Frozen Spec**）、跳过规约直接对 AI 喊 `"improve this"`、一点小改动让 AI 重生成冲毁既有手工设计、只审代码不先审规约（Ch.2、5、10）。
5. **脆弱内部测试与只看行覆盖率**：绑定实现细节导致一重构碎一片；在 UI 强推 TDD；拿代码行覆盖率掩盖未保护业务规则；让 AI 自己批准自己生成的测试却不做“破坏实现必挂”检验（Ch.6、10）。
6. **流程与工具重型化**：迷信专属建模工具与封闭格式（重蹈 MDD 80/20 崩盘）；把 `CLAUDE.md` 写得又长又臭导致每次请求上下文过载；用开不完的会、厚文档、两周 Sprint 和关闭工单数掩盖意图漂移（Ch.1、5、7、9）。

---

## 出处

- Simon Martinelli, *Spec-Driven Development: From Specs to Code with AI Agents*, Apress Pocket Guides, 2026（完整版 PDF 共 167 页；以下同时标出 PDF 页码与书内印刷页码）：
  - **Front Matter & Introduction**：书前页、目录与导言（PDF pp. 1–19 / 书 pp. i–xxiii）
  - **Ch. 1 Why Spec-Driven Development?**：PDF pp. 20–31 / 书 pp. 1–12（Balcony Architecture、Volunteer Mgmt 失控、MDD 80/20、SDD 六大收益、三大误区）
  - **Ch. 2 The AI Unified Process in a Nutshell**：PDF pp. 32–46 / 书 pp. 13–27（AUP 5 原则、3 工件、Table 2-1、5 步周期）
  - **Ch. 3 From Requirements to Specs**：PDF pp. 47–63 / 书 pp. 29–45（Domain Storytelling/Event Storming、人工审查 5 败相、Task Manager 实例与 Table 3-1–3-6）
  - **Ch. 4 Writing Executable Specifications**：PDF pp. 64–81 / 书 pp. 47–64（Observable Behavior、去模糊、一句一规则、用例 6 部件、Just Enough vs BDUF）
  - **Ch. 5 Specs Driving Code in Practice**：PDF pp. 82–101 / 书 pp. 65–84（`UC-012`、有界上下文、`CLAUDE.md` 8 条指南、Skill/Plugin/MCP、Synchronization vs Regeneration）
  - **Ch. 6 Specs As Tests**：PDF pp. 102–115 / 书 pp. 85–98（Test Firewall、Test Trophy Table 6-1、Browserless 测试、三问验证与 AI 无法自证测试意图）
  - **Ch. 7 Tools for Spec-Driven Development**：PDF pp. 116–126 / 书 pp. 99–109（Amazon Kiro、GitHub Spec Kit、AIUP Marketplace、Table 7-1、未来工具 4 属性）
  - **Ch. 8 Case Study: Building a Simple Task Manager**：PDF pp. 127–147 / 书 pp. 111–131（10 步 Git Tag、`UC-006` 一规三物、变更 4 步同步）
  - **Ch. 9 Scaling Spec-Driven Development**：PDF pp. 148–159 / 书 pp. 133–144（需求瓶颈、小团队最优、Bounded Contexts/SCS、4 原则治理、Kanban、Spec Dashboard Table 9-1–9-2）
  - **Ch. 10 Best Practices, Pitfalls, and the Road Ahead**：PDF pp. 160–167 / 书 pp. 145–152（Table 10-1 五失效模式、渐进成熟、适用边界、6 步练习、最终三守护原则）

---

## 与本项目可能相关的要点

> 紧密对照《无限原野》/ `dnd`（Node.js ESM + JSON 表驱动规则引擎，游戏本体 1.4 万行曾配 6.2 万行治理工具与 5.4 万行先期设计）的教训，严守亮圳红线：**不准硬编码、只许删和修且不新增门禁或审查层、不干预正在跑的 `SLIM-1B`**。

1. **对“BDUF 文档膨胀、测试假绿与 AI 换班漂移”的高精度诊断（Ch.1–6, 9–10）**：
   - **病灶对号入座**：35 卷 5.4 万行 `docs/统一底层设计/`、126 条 `现行有效裁定`、64 个 `server-plugin/rules/` 模块却曾只有 2 个玩家动作+大量 `E-ACT-WRITER-NOT-READY` 桩，完全符合 Ch.4/8/10 批判的 **BDUF（先铺大设计再缺可玩切片）+ Frozen Specifications（代码与设计脱离）+ 阳台架构**；`feat/s2-n1` 第 6 天全城渴死（60+ 食饮缺 `material`）、754 人 10.5s/天未接 `sim-tiers.mjs`、近 35 次合并 17 次被迫改旧测试以及按 bug 误差反算断言的假绿，正是 Ch.3/4/6 警告的 **实体模型词汇失配、模糊前置假设、测试绑死内部实现、以及 AI 写测试缺“故意破坏必挂”验收**。
2. **高杠杆改造方向（纯删减与修复，绝不叠新系统）**：
   - **精简权威文档与 `CLAUDE.md`（Ch.2、5、9–10）**：删重合并互抄打架的多份规矩，只留短小全局铁律（L0 内核、不准硬编码、确定性守恒）；直接用现有 `world/ontology/dimensions/*.json` 作为“免维护单一术语表”，避免文档再写第二份；派活时按“目标切片可观察行为 + 简短规则底线 + 关联真实源码/数据文件”喂给 AI 有界上下文（不塞 5.4 万行全集），默认做**局部增量同步修复**而非推倒重生成，发现即挑最痛小切片做“1 小时意图对齐 + 非编写者审阅暴露隐含假设”。
   - **用“Test Trophy 宽中层 + 无浏览器完整流 + 黄金三问”重塑验证（Ch.4、6、8）**：本引擎 `server-plugin/index.mjs`（`init`/`act`/`saveSlot`/`loadSlot`）天然就是零浏览器开销的“Browserless 完整流程”测试入口！重点清理按内部实现或 bug 误差反算的脆弱单测，把主力拉到跑真实 `world/`（白石镇+5 村 754 人）的多日无头集成与 `tests/e2e/vertical-slice-smoke.test.mjs`（对照“前置条件 / 玩家与世界动作 / 世界内拒绝原因 / 成功与失败不变态 `saveDigest` + 双分录账本”四段结构），外加极少量基于 `tools/host/serve.mjs` + 473 行 `client/` 的真界面冒烟；审修测试必做第 3 问——**“把食饮缺 `material` 或扣款 bug 放回去，测试是不是真能立刻变红？”**
   - **减少多角色转手损耗（Ch.9）**：借鉴 *Owned, not handed over*，收缩“只写卡不碰代码 → 出题 → 写码 → 审卡”的多层翻译折损，先审清行为契约再核对 diff 与真实试玩录屏/结果。
3. **【最高红线防呆】必须彻底拒斥本书的 CRUD 映射与工具流程加法**：
   - **严防借“用例驱动”滑向硬编码**：《无限原野》是自由涌现文字 RPG，绝不能把“煮燕麦粥”“卖柴”“买盐”写成独立 `UC-###` 再生成专属登记动作或特例分支（直踩亮圳永久红线 `fd8d5bf2`）。本书“用例结构”在本项目中**仅限用于描述端到端真实游玩验收切片与通用原语/数据契约**。
   - **严防新增任何门禁、审查层、目录体系或外部基础设施**：坚决不引入 `/specs` 强制目录、`UC`/`BR` 编号追踪扫描器、Amazon Kiro / GitHub Spec Kit（`.specify`）/ AIUP 插件、ArchUnit 式新静态检查器、Spec Dashboard 生成脚本、自定义 MCP 服务器或 Testcontainers/PostgreSQL；不干预 `SLIM-1B`，只删和修现有 `docs/`、`rules/`、`world/` 与 `tests/`。
   - **认清“运行时真相（规则引擎）”与“研发态真相（规格）”分层**，及多日沙盒演化涌现问题单靠单步请求-响应模型无法穷尽。
4. **需「产品拍板」的边界**：① `docs/统一底层设计/` 35 卷与 126 条裁定的最终裁撤/保留清单；② 首片白石镇+5 村 754 人优先打通的核心垂直游玩切片列表与多日存活/耗时合格线；③ 面向多 Agent 角色分工与转手流程的具体收缩调整方案。
