# 《Spec-Driven Development: From Specs to Code with AI Agents》逐页精读骨架

- **作者**：Simon Martinelli
- **来源**：`F:/dnd-tmp/books/Spec-Driven Development From Specs to Code with AI Agents (Simon Martinelli) (z-library.sk, 1lib.sk, z-lib.sk).pdf`
- **实际版本**：Apress Pocket Guides 完整版（167 页）
- **完整性与异常披露**：完整可读（167 页、0 空页、208,263 字符，含 Introduction 与 Chapters 1–10 全部内容）。
- **阅读范围**：全部 6 个阅读单元（第 1 页至第 167 页，100% 逐页覆盖、无跳读）
- **完成时间**：2026-11-29 12:58 UTC

---

<!-- unit:u00 pages:1-31 -->

# 《Spec-Driven Development: From Specs to Code with AI Agents》精读笔记（u00：Front Matter & Introduction / Chapter 1，PDF pp. 1–31）

> **版本与文本完整性说明**：本书为 Simon Martinelli 著 *Spec-Driven Development: From Specs to Code with AI Agents*（Apress Pocket Guides 系列，2026 年出版，全书 PDF 共 167 页，ISBN-13 纸质版 979-8-8688-2850-8 / 电子版 979-8-8688-2851-5，DOI：`10.1007/979-8-8688-2851-5`）。本单元覆盖 PDF pp. 1–31，包含全书前页（Front Matter）、目录、作者/审稿人简介、致谢、导言（Introduction）及第 1 章完整正文。PDF 文本抽取存在若干排版截断与矢量图/浅色标题丢失（下文逐一如实标出，未作任何臆造）。

---

## Front Matter & Introduction（PDF pp. 1–19 / 书前页 i–xxiii）

### 1. 本章具体在讲什么

本部分是全书的出版信息、完整框架地图、作者背景立场以及核心问题宣言，按页序包含以下内容：

1. **书名页、丛书定位、版权页与献词（PDF pp. 1–6 / 书前页无页码）**：
   - 确立本书隶属 **Apress Pocket Guides** 系列（PDF pp. 2–3）：面向时间紧张的从业者，篇幅精炼、强调前沿实践与「即读即用」的方法论/案例/核心概念速查（丛书地址 `https://link.springer.com/bookseries/17385`）。
   - 版权页（PDF p. 5）说明本书由瑞士 Erlach 的 Simon Martinelli 撰写，2026 年版权归作者所有，Apress Media LLC（Springer Nature 旗下）发行；声明全书代表作者个人观点、不代表任何雇主、所有架构概念仅作教学用途不涉及专有系统；随书源码与补充材料托管于 GitHub（入口 `https://www.apress.com/gp/services/source-code`）。
   - 献词（PDF p. 6）致谢妻子 Lisa 给予探索想法与项目的空间和支持。

2. **全书目录（Table of Contents，PDF pp. 7–13 / 书 pp. vii–xiii）**：
   - 完整呈现全书 10 章脉络（前页：About the Author xv、About the Technical Reviewer xvii、Acknowledgments xix、Introduction xxi）：
     - **Ch. 1** *Why Spec-Driven Development?*（p. 1）：从「阳台架构」与 vibe-coding 失控出发，论证为何以规格作为单一真相源。
     - **Ch. 2** *The AI Unified Process in a Nutshell*（p. 13）：AUP 五大核心原则（Executable Specifications、Minimalism、Traceability by Design、AI Collaboration、Version-Controlled Everything）、三类核心工件（Requirements Catalog、Entity Model、System Use Cases）、版本控制与可追溯性、生命周期及与 RUP 的对比。
     - **Ch. 3** *From Requirements to Specs*（p. 29）：AI 辅助采集需求 + 人工评审作为关键质量门、实体模型、从需求到系统用例（含用例图、活动图、用例关系、元数据与追溯）。
     - **Ch. 4** *Writing Executable Specifications*（p. 47）：「可执行」的真实含义、以可观测行为为核心、消除歧义、一条语句一条规则、系统用例各段写法（Overview / Preconditions / Main Success Scenario / Alternative Flows / Postconditions / Business Rules）、从用例到验收标准、**恰到好处的规格而非先期大设计（Just Enough Specification, Not Big Design Up Front）**。
     - **Ch. 5** *Specs Driving Code in Practice*（p. 65）：以 `UC-012 Assign Task` 为贯穿示例，展示 Agent 写代码前读什么、用例元素如何映射代码、Guideline 文件作为项目记忆、Skills/Plugins 与 MCP 服务器、用版本控制作安全网、用例变更时的代码同步与测试联动、人机共审。
     - **Ch. 6** *Specs As Tests*（p. 85）：AI 时代测试为何更重要、测试奖杯（Test Trophy：Static Analysis / Unit / Integration / Vaadin E2E）、TDD 的定位、AI 生成测试工作流、以规格完备度看覆盖率，以及 **AI 能生成测试但无法自行验证测试（AI Generates Tests but Cannot Validate Them）**。
     - **Ch. 7** *Tools for Spec-Driven Development*（p. 99）：工具可选但纪律不可缺；横向对比 Amazon Kiro、GitHub Spec Kit 与 AI Unified Process Marketplace（Core Plugin / Stack Plugins / Skills & Slash Commands / MCP Integration）。
     - **Ch. 8** *Case Study: Building a Simple Task Manager*（p. 111）：从愿景、需求、实体模型、用例图、脚手架、数据库迁移、首个用例、实现、UI 单测、E2E 测试到「先改规格再同步」的 10+1 步完整实战。
     - **Ch. 9** *Scaling Spec-Driven Development*（p. 133）：规模化后瓶颈转移至需求工程；AI 时代的团队规模、以限界上下文（Bounded Contexts）做结构化扩展、轻量但严格的治理、看板流胜过 Sprint、DevOps 规格流水线与 Spec Dashboard。
     - **Ch. 10** *Best Practices, Pitfalls, and the Road Ahead*（p. 145）：纪律胜过复杂性、实践中的失败模式、评审不可被自动化替代、渐进成熟、何时不该套用全套纪律。

3. **作者简介、技术审稿人简介与致谢（PDF pp. 14–16 / 书 pp. xv, xvii, xix）**：
   - **作者 Simon Martinelli（PDF p. 14 / 书 p. xv）**：Java Champion、Vaadin Champion、Oracle ACE Pro，逾 30 年企业软件架构师、开发者、顾问与培训师经验；AI Unified Process 创建者；Martinelli LLC 创始人（辅导团队落地 AI 驱动开发）；著有博客 *Keep IT Simple*；瑞士两所大学讲师（讲授软件架构、持久化、DevOps 与云原生）。
   - **技术审稿人 Neerja Bhatnagar（PDF p. 15 / 书 p. xvii）**：19+ 年复杂系统工程经验（含大厂 9 年大规模后端），加州州立大学奇科分校计算机硕士，现就职于一家专注 **agent governance（智能体治理）** 的早期创业公司。
   - **致谢（PDF p. 16 / 书 p. xix）**：指出 AI Unified Process 源于大量真实项目实践与社区追问，并非纸上谈兵。

4. **导言（Introduction，PDF pp. 17–19 / 书 pp. xxi–xxiii）**：
   - 开篇亮明核心判断：软件最难的从来不是写代码，而是搞清要造什么并保持共识不漂移；AI 写码极快，反而放大了「高速造错东西」的风险。
   - 提出 **AI Unified Process（AUP）** 的核心闭环（清晰规格 → 绑定测试 → AI 生成代码 → 规格与代码互相校验）及其思想渊源（Ivar Jacobson 与 Alistair Cockburn 的 Use Cases）。
   - 说明目标读者（开发者、架构师、技术负责人、需求工程师、测试人员；方法不依赖特定框架）、全书阅读路径，以及「保持极简、一次只从一个用例起步」的落地原则。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **软件的真正难点不在写代码，而在明确意图并持续保鲜** `[PDF p. 17 / 书 p. xxi]`
   - 原话：*"the hard part of software is rarely the code. The hard part is knowing what to build, writing it down clearly, and keeping that shared understanding alive as the system grows."*
   - 阐释：作者基于 30 余年从 COBOL 到 Java 的业务软件经验指出，随系统膨胀维持「要造什么」的共享认知，才是软件工程真正的硬骨头。

2. **AI 编码工具没有消除这个难点，反而让它更严峻** `[PDF p. 17 / 书 p. xxi]`
   - 原话：*"When a tool can produce hundreds of lines in seconds, the risk is no longer slow typing. The risk is building the wrong thing quickly, with no clear record of what was intended or why."*
   - 阐释：当工具几秒就能吐出数百行代码，瓶颈从打字速度变成了意图失控——团队会以空前速度造出错误的东西，而且事后没有任何关于「当初想要什么、为什么这样做」的清晰记录。

3. **AI Unified Process 的核心机制：规格为真相源，测试做锚点，AI 干重活** `[PDF p. 17 / 书 p. xxi]`
   - 原话：*"We describe the behavior we want as clear specifications, we tie those specifications to tests, and we let AI do the heavy lifting of writing the code. The specification stays the source of truth. The code follows from it, and we can always check one against the other."*
   - 阐释：规格定义期望行为，测试与规格绑定以保持「诚实与同步（stays honest and stays in sync）」，AI 承担编码重体力活，代码从属于规格并随时可反向核对。

4. **旧酒装新瓶的务实传承：经典用例 + AI 与测试套** `[PDF p. 17 / 书 p. xxi]`
   - 指出 AUP 并非凭空造概念，而是承接 **Ivar Jacobson** 提出、**Alistair Cockburn** 精炼的 **Use Cases（用例）** 方法；真正的新意在于把用例直接接到 AI 工具链与可运行的测试套上，使其既适用于绿地新项目，也适用于大多数工程师日常身处的**大型存量系统（large existing systems）**。

5. **方法论技术栈无关，目标是「一年后仍能看懂的软件」** `[PDF p. 18 / 书 p. xxii]`
   - 原话：*"The examples use the stack I know best, but the method does not depend on it. If you care about clear requirements, maintainable code, and software you can still understand a year from now, this book is for you."*
   - 阐释：书中示例采用作者最熟的 Java/Vaadin 技术栈，但方法本身不绑定框架，面向所有希望在用 AI 时「不失去系统控制权（without losing control of their systems）」的工程角色。

6. **最高指导原则：保持简单、增量采用，绝不搞重型官僚流程** `[PDF p. 19 / 书 p. xxiii]`
   - 原话：*"My guiding rule has always been to keep it simple. The AI Unified Process is not a heavy process with many roles and documents. It is a small set of practices that you can adopt one at a time. Start with one use case, write it down clearly, and let the rest grow from there."*
   - 阐释：明确反对多角色、重文档的传统重量级流程；强调只是一小组可逐项引入的轻量实践，从一个清晰的用例起步、自然生长。

> **【原文排版/抽取异常如实记录】**
> - 目录页多处二级条目在 PDF 文本抽取时末尾被截断：Ch. 2 的 `User Stories vs.` `[PDF p. 8 / 书 p. viii]`、Ch. 5 的 `Regeneration vs.` `[PDF p. 10 / 书 p. x]`、Ch. 7 的 `Core vs.` `[PDF p. 11 / 书 p. xi]`；页脚文字亦出现截断（`Table of Cont` / `t`、`Int` / `cti`）。
> - **原书内部前后不一致处**：在 Introduction 的「How This Book Is Organized」中 `[PDF p. 18 / 书 p. xxii]`，作者写的是 *"turn those specs into tests (Chapter 5), and then let them drive the code (Chapter 6)"*；但实际目录 `[PDF pp. 10–11 / 书 pp. x–xi]` 中 **Chapter 5 是 `Specs Driving Code in Practice`，Chapter 6 才是 `Specs As Tests`**，导言文字把第 5、6 章顺序写反了。

---

### 3. 书里给的具体做法、步骤与案例

本部分尚处于全书导言阶段，未展开代码级演示，但给出了清晰的全书实践路径与起步操作法：
1. **起步最小动作（Start Small）** `[PDF p. 19 / 书 p. xxiii]`：不要试图一次性引入整套流程或补齐所有文档；挑出**一个用例（one use case）**，把它写清楚， tied 到测试与代码，再以此向外生长。
2. **全书端到端实践路线（映射真实项目顺序）** `[PDF pp. 18, 7–13 / 书 pp. xxii, vii–xiii]`：
   - 理念与框架总览（Ch. 1–2） → 需求转规格（Ch. 3） → 写可执行规格（Ch. 4） → 规格驱动代码与规格化为测试（Ch. 5–6） → 借助工具/插件/MCP 固化工作流（Ch. 7） → 用「Simple Task Manager」案例从愿景到 E2E 测试及规格变更同步跑通全程（Ch. 8，10+1 步） → 多人团队按限界上下文与看板扩展（Ch. 9） → 避坑与成熟度演进（Ch. 10）。
3. **随书案例与源码定位** `[PDF pp. 5, 12, 18 / 书 pp. xii, xxii]`：全书统一采用一个可落地的 **Simple Task Manager（简单任务管理器）** 贯穿实战，基于作者熟悉的 Java/Vaadin 技术栈（随书代码公开于 Apress/GitHub）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **「保持极简、从一个用例起步」直击《无限原野》最大病灶**：我们前期写了 35 卷 5.4 万行《统一底层设计》和 64 个规则模块（`server-plugin/rules/`），但 `world/actions/core.json` 长期只有 2 个动作（`act_choose_origin`、`act_wait`），陷入了典型的「先铺大架构、缺可玩切片」。作者「不是多角色重文档流程，先写清一个用例并让测试套和代码保持诚实同步」的导言宣言，恰好是对我们此前重设计、轻可玩闭环的纠偏。
  2. **AI 时代「高速造错东西」的警醒高度切合多模型协作现状**：本项目由主会话统筹 + Sonnet/DeepSeek 写码 + 频繁换班，在没有精简清晰意图锚点时，AI 极易写出 0 生产调用的孤岛模块、`E-ACT-WRITER-NOT-READY` 桩或迎合旧断言的假绿代码。把「清晰意图 + 可运行测试套」绑定在仓库里，比单纯靠会话记忆和口头交接更抗漂移。
  3. **适用「存量大型系统」而非必须推倒重来**：作者强调该方法适合存量系统改造，这对应《无限原野》已有 `server-plugin/kernel/`、`server-plugin/rules/`、`world/` 的现实底座，我们应做增量收敛与清理，而非推倒重写。

- **可复用**：
  1. **将全书目录作为定向精读索引**：无需平均用力，后续精读应重点向 Ch. 4（恰到好处的规格、反 BDUF）、Ch. 6（测试奖杯与「AI 无法自我验证测试」）、Ch. 9（轻量治理与看板流）取经，直接对照我们 `tests/`（3 万行脆弱单测 vs 极少 E2E）和 `tools/accept/`（曾 5.9 万行治理膨胀）的瘦身改革。
  2. **零新增地映射到《无限原野》现有核心资产**：作者提出的「意图 → 测试套 → 代码」闭环，可直接复用项目现存文件承载——产品北极星与硬约束在 `docs/产品原则.md`，世界数据词汇表在 `world/ontology/dimensions/*.json`，可运行真游玩验证在 `tests/e2e/vertical-slice-smoke.test.mjs`，无需另起炉灶新建框架。

- **不适用/需警惕及理由**：
  1. **严防把本书工具链/治理观变成新的门禁或审查层（触碰亮圳红线）**：技术审稿人背景侧重 agent governance，目录后半段也涉及 AUP 插件、Spec Dashboard 等流程层组件；但《无限原野》当前游戏本体仅 1.4 万行、治理工具一度高达 6.2 万行，且正在执行 `SLIM-1B` 瘦身。按照亮圳 2026-11-29 硬规矩——**只许删和修，不新增门禁或审查层、不干预正在跑的 `SLIM-1B`**——绝对不能引入 AUP 插件、独立规格校验器或新的派卡前审查卡口。
  2. **企业 CRUD 业务软件（Task Manager）与开放世界模拟引擎的本质差异**：作者 30 年背景是 Java/Vaadin 表单业务系统，习惯以「单个业务功能用例」为单位组织代码；而《无限原野》是九省 31 郡（首片 754 人）真实运转的涌现式文字 RPG，且有**不准硬编码**永久红线（不得为某个玩家意图单独写登记动作或特例分支）。因此「从一个用例起步」在我们这里必须转译为**「从一个真实可玩的端到端切片场景起步，打通底层通用原语」**，而不是按功能清单逐个写死特例动作。
  3. **是否把 `docs/统一底层设计/` 35 卷裁撤/降级为极简活规格体系**，涉及仓库顶层真相源变更，属于**「产品拍板」**事项，不可擅自新开一套并行文档加剧多份规矩互抄打架。

---

## Chapter 1: Why Spec-Driven Development?（PDF pp. 20–31 / 书 pp. 1–12）

### 1. 本章具体在讲什么

第 1 章从工程痛点切入，系统论证「为什么代码优先（Code-First）会腐化、为什么必须转向规格驱动开发（Spec-Driven Development, SDD），以及为什么这件事在生成式 AI 时代从可选变成刚需」。全章共 11 个递进小节：

1. **From Balcony Architecture to Clarity（从阳台架构到清晰，PDF p. 20 / 书 p. 1）**：用「不断加建不同风格阳台的建筑」比喻多年修补形成的混乱系统，指出代码不是真相，单元/集成测试也只记住了「行为正确性」而没记住「为什么这样决策」，这些知识必须活在规格里。
2. **My Aha Moment: Losing Track While Vibe-Coding（顿悟时刻：Vibe-Coding 失控记，PDF pp. 21–22 / 书 pp. 2–3）**：作者讲述自己用 AI 氛围编程开发志愿者管理系统几天后彻底丧失全局观、最终推倒重来并创立 AI Unified Process（AUP）的亲历，首次引出 AUP 的三件轻量核心工件（Requirements Catalog 及其三分类、Entity Model、System Use Cases）。
3. **The Problem with Code-First（代码优先的问题，PDF pp. 22–23 / 书 pp. 3–4）**：借 Figure 1-1 剖析先开 IDE 写代码、后补文档测试的典型流程如何导致文档过时、业务规则埋进条件判断/服务/数据库逻辑、维护与排障成本飙升、业务与 IT 脱节以及新人上手严重依赖少数老员工。
4. **What Spec-Driven Means（规格驱动的含义，PDF pp. 23–24 / 书 pp. 4–5）**：借 Figure 1-2 反转工作流——先写清晰结构化的行为规格作为契约，再由其派生代码、测试与文档；并用「用户登录（User Login）」一例演示用例、实体模型、验收标准如何共同构成契约供 AI 生成脚手架与正反测试。
5. **From Requirements to Use Cases（从需求到用例，PDF pp. 24–25 / 书 pp. 5–6）**：区分 User Story（只表达商业意图、刻意回避系统行为）与 System Use Case（把意图翻译为参与者交互下逐步可观测的系统行为，包含替代流与失败流），将团队讨论从实现细节拉回行为契约。
6. **What Agile Left Behind（敏捷遗落了什么，PDF p. 25 / 书 p. 6）**：肯定敏捷砍掉重型先期文档带来的速度与灵活性，但指出其副作用是消灭了「持久、受版本控制的系统行为描述」，导致意图散落在工单、评论、Wiki 中失同步；AUP 通过把规格作为一等公民放进 Git 与代码共演化来补上这块缺口。
7. **Why Now?（为何是现在？PDF pp. 25–26 / 书 pp. 6–7）**：回顾历史上的模型驱动开发（MDD）为何因复杂建模符号、重型工具、全量切换门槛及「80% 自动生成 + 20% 最复杂业务手写混杂」陷阱而失败；对比说明 AUP 改用纯文本 Markdown 与渐进采纳，并因生成式 AI 极大提速（但会在需求模糊时自信地造错代码）以及现代 AI 已能直接理解结构化自然语言，使 SDD 在当下既迫切又切实可行。
8. **Specifications As the Source of Truth（规格作为真相源，PDF p. 27 / 书 p. 8）**：借 Figure 1-3 明确规格居于中心驱动实现、验证与文档；强调代码与测试的反馈可以回流促成规格更新，但权威真相源始终是规格本身。
9. **Benefits of Spec-Driven Development（规格驱动开发的六大收益，PDF pp. 28–30 / 书 pp. 9–11）**：依次展开六项收益——业务与 IT 对齐（Alignment with Business）、减少返工（Reduced Rework）、可维护性（Maintainability）、活文档（Living Documentation）、开发效率（Efficiency）、面向现代化重构（Modernization Ready，规格技术栈无关、保护业务知识免受技术更迭损耗）。
10. **Misconceptions（三大常见误区，PDF pp. 30–31 / 书 pp. 11–12）**：逐条反驳「规格会拖慢我们（Specs Slow Us Down）」「规格只是文档（Specs Are Just Documents）」「我们没时间写规格（We Have No Time）」。
11. **Why This Matters Now & Key Takeaways（为何当下至关重要与本章要点，PDF p. 31 / 书 p. 12）**：再次收束生成式 AI 提速与意图缺失并存的风险（尤以存量系统现代化为甚），总结全章核心并引出后续章节。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **「阳台架构（Balcony Architecture）」隐喻：代码不是真相，只是历史决策的堆积结果** `[PDF p. 20 / 书 p. 1]`
   - 原话：*"Each 'quick fix' or 'urgent feature' adds another balcony. After a decade, the original structure is no longer visible."* / *"the code is not the truth. It is only the result of many decisions over time."*
   - 阐释：靠紧急补丁和临时功能长大的系统，原始结构早已湮没在层层嵌套的条件分支里；现代化重构时不能把旧代码当成业务真相。

2. **单元测试与集成测试无法替代规格：测试只证明「对了没」，不解释「为什么」** `[PDF p. 20 / 书 p. 1]`
   - 原话：*"Integration and unit tests might capture the correctness of behavior, but they do not also capture the decisions and the 'why' of decisions. This knowledge should live in specifications, not in memories or comments."*
   - 阐释：决策背景与业务动因不应散落在人脑记忆或代码注释中，而应沉淀在规格里。

3. **Vibe-Coding 红旗：生成代码极快，但几天就会失去全局与推理链** `[PDF p. 21 / 书 p. 2]`
   - 原话：*"It felt productive, but after some days, I had no overview anymore. The code existed, but the reasoning behind it did not. I could not answer simple questions about what was implemented and why."*
   - 阐释：靠 AI 零碎生成功能会制造高产幻觉，很快连「到底实现了什么、为什么这么做」都答不上来。

4. **AI Unified Process 三大轻量工件定义（附需求三分类）** `[PDF pp. 21–22 / 书 pp. 2–3]`
   - 脚注 1 给出项目官网：`https://unifiedprocess.ai` `[PDF p. 21 / 书 p. 2]`。
   - **Requirements Catalog（需求目录）** 分三类：
     - **Functional requirements（功能性需求）**：系统应做什么、提供哪些用户能力。
     - **Non-functional requirements（非功能性需求）**：质量属性，如性能、安全、可用性。
     - **Constraints（约束）**：强制边界，如技术选型、架构规则、合规/监管要求。
   - **Entity Model（实体模型）**：不仅定义核心领域概念及其关系，还兼作**统一词汇表（glossary）**，为业务方与开发者建立一致术语。
   - **System Use Cases（系统用例）**：业务意图与系统行为之间最核心的**可执行契约（main executable contract）**。
   - 所有工件纳入版本控制，方可恢复追溯性并据以校验 AI 生成的代码。

5. **Code-First 的结构性缺陷与团队知识瓶颈** `[PDF pp. 22–23 / 书 pp. 3–4]`
   - 原话：*"code becomes the de facto source of truth, even though it was never designed to capture business intent"* `[PDF p. 22 / 书 p. 3]`；*"Code can show how a system works from a technical perspective, but it rarely explains why the system behaves that way or which business decision led to a specific implementation."* `[PDF p. 23 / 书 p. 4]`。
   - 警告：随系统变大，开发者花在「理解旧行为」的时间超过「做新功能」；新人上手高度依赖少数资深成员，既压垮老员工又拉陡新人学习曲线。

6. **SDD 对代码角色的根本重定义** `[PDF pp. 23–24 / 书 pp. 4–5]`
   - 原话：*"the specification is the contract. Everything else flows from it."* `[PDF p. 23 / 书 p. 4]`；*"This shift changes the role of code from 'place where decisions are made' to 'place where decisions are implemented.'"* `[PDF p. 24 / 书 p. 5]`。
   - 阐释：代码不再是隐蔽做决策的地方，而是忠实执行已明确决策的地方。

7. **User Story vs. System Use Case 的本质分界** `[PDF pp. 24–25 / 书 pp. 5–6]`
   - User Story 只表达业务意图（用户想干嘛及为何），刻意回避系统行为，导致工作流、规则、边界条件、错误处理沦落到非正式讨论或残缺的验收标准里。
   - System Use Case 将意图转化为**可观测的系统行为（observable system behavior）**，逐步写清参与者交互时的主流程、替代流与失败流，把团队对话从「实现细节」拉回到「在何种条件下必须发生何种结果」。

8. **敏捷遗留的真空与 Git 共演化原则** `[PDF p. 25 / 书 p. 6]`
   - 原话：*"User stories are great conversation starters, but they are not executable contracts."* / *"Specifications are treated as first-class artifacts and stored in Git alongside the code. They evolve together with the implementation."*
   - 阐释：敏捷去除了重文档却也丢失了「系统今天究竟该怎么表现」的受控单一描述；把规格作为一等工件与代码同仓入 Git，才能在不丢敏捷的前提下找回清晰与追溯。

9. **历史教训——MDD 的 80/20 失败陷阱，以及为何 Markdown + 现代 AI 改写了游戏规则** `[PDF pp. 25–26 / 书 pp. 6–7]`
   - MDD 失败四因：建模符号晦涩难学、工具复杂、被迫一次性全量切换、以及 **80/20 崩盘陷阱**（模型能生成约 80% 代码，但最复杂、最具业务特性的 20% 必须手写，生成代码与手写扩展混杂反而加剧复杂度、破坏可维护性、击碎全自动承诺）。
   - AUP 的务实解法：放弃专用建模语言与工具，采用**纯文本 Markdown（plain text in Markdown）** 写清晰结构化自然语言，允许从小处起步、渐进铺开；现代 AI 已能直接理解结构化自然语言并生成代码、测试与图表。

10. **生成式 AI 的「高速造错」红旗** `[PDF pp. 26, 31 / 书 pp. 7, 12]`
    - 原话：*"AI will confidently generate code even when requirements are ambiguous, incomplete, or wrong. Teams can now build the wrong solution faster than ever before."* `[PDF p. 26 / 书 p. 7]`（在 p. 12 再次强调）。
    - 在存量系统现代化项目中尤为致命：没有清晰规格，AI 生成的代码只是往本来就复杂的旧楼上再焊一层新阳台。

11. **双向反馈但单向权威（Source of Truth 原则）** `[PDF p. 27 / 书 p. 8]`
    - 原话：*"Feedback flows back into the specification, but the specification always remains the authoritative reference."*
    - 阐释：代码实现或测试中发现的新问题可以推动规格修订，但绝不绕过规格私自让代码成为事实标准。

12. **六大收益中的关键工程定律** `[PDF pp. 28–30 / 书 pp. 9–11]`
    - **防错左移（Reduced Rework）** `[PDF p. 28 / 书 p. 9]`：改规格远比事后连带改代码、测试、文档便宜；避免 *"build the right solution for the wrong problem"*（为错误的问题造出正确的解）。
    - **变必先改规格（Maintainability）** `[PDF p. 28 / 书 p. 9]`：业务规则变动时先改规格，再一致更新代码、测试与文档，消除「翻代码猜影响面」。
    - **活文档（Living Documentation）** `[PDF p. 29 / 书 p. 10]`：规格内嵌于研发流与版本控制，天然不过时。
    - **效率提升（Efficiency）** `[PDF p. 29 / 书 p. 10]`：AI 承担脚手架、样板与测试桩，人专注架构、业务逻辑、边界与质量。
    - **技术栈无关的资产保值（Modernization Ready）** `[PDF pp. 29–30 / 书 pp. 10–11]`：原话 *"The specification remains stable while implementations can change. Spec-driven development therefore protects business knowledge from technical churn"*——换栈时可基于规格重生系统，而非逆向考古旧代码。

13. **击破三大认知借口** `[PDF pp. 30–31 / 书 pp. 11–12]`
    - **「写规格拖慢进度」**：澄清需求和返工的成本本来就存在，SDD 只是把开销前移到最便宜的阶段。
    - **「规格只是文档」**：在 SDD 中规格是**可执行工件（executable artifacts）**，直接驱动代码生成、测试创建与校验。
    - **「我们没时间」**：时间早就隐性消耗在反复开会澄清、排障挖掘隐藏规则和反复给新人讲历史中；前置写清反而是总成本净节省。

> **【原文排版/抽取异常如实记录】**
> - **插图未抽出文本**：`Figure 1-1. The Code-First Workflow` `[PDF p. 22 / 书 p. 3]`、`Figure 1-2. The Spec-Driven Workflow` `[PDF p. 24 / 书 p. 5]`、`Figure 1-3. Specifications as the Source of Truth` `[PDF p. 27 / 书 p. 8]` 仅保留图题与正文解读，图内箭头文字未在纯文本层出现。
> - **多处小节标题在 PDF 文本抽取时丢失**（对照目录 PDF pp. 7–8 确认原位）：`Why Now?` `[PDF p. 25 / 书 p. 6]`、`Alignment with Business` / `Reduced Rework` / `Maintainability` `[PDF p. 28 / 书 p. 9]`、`Living Documentation` / `Efficiency` / `Modernization Ready` `[PDF p. 29 / 书 p. 10]`、`Misconceptions` 顶层标题 `[PDF p. 30 / 书 p. 11]`、`Key Takeaways` `[PDF p. 31 / 书 p. 12]`；正文内容均完整无缺。
> - 页脚多处被截断为 `Chapter 1  Why Spec`；PDF p. 22 末句 `"capture business intent"` 末尾漏句号。

---

### 3. 书里给的具体做法、步骤与案例

1. **工作流反转对比（正反例流程）**：
   - **反例（Code-First Workflow，Figure 1-1，`PDF p. 22 / 书 p. 3`）**：口头非正式讨论需求 → 立刻打开 IDE 写代码 → 事后补（或根本不补）文档与测试 → 代码沦为事实真相源，规则散落在条件/服务/DB 逻辑中。
   - **正例（Spec-Driven Workflow，Figure 1-2 & 1-3，`PDF pp. 24, 27 / 书 pp. 5, 8`）**：用纯文本 Markdown 在 Git 仓内先写规格（Requirements Catalog + Entity Model + System Use Cases） → 业务方与开发评审确认意图 → AI/工具基于契约生成代码脚手架、正反场景测试与对齐文档 → 后续任何规则变更都**先更新规格，再同步代码/测试/文档**；代码或测试中发现的缺漏反馈回规格修订。

2. **反面工程案例：作者的志愿者管理系统（Volunteer Management System）** `[PDF pp. 21–22 / 书 pp. 2–3]`：
   - 反面做法：Vibe-coding，不断向 AI 要代码片段快速堆功能 → 几天后完全失控，无法回答「实现了什么、为什么这样写」。
   - 纠偏做法：整包丢弃重写，改用 AUP 三件套（需求目录 + 实体模型 + 系统用例）全部入版本库 → 重新获得全局视野、当前状态核查能力及对 AI 代码的校验依据。

3. **正面微型示例：用户登录（User Login）契约拆解** `[PDF p. 24 / 书 p. 5]`：
   - **System Use Case**：描述用户使用有效凭据登录的步骤。
   - **Entity Model**：定义「User」概念——拥有活跃账户的注册个人，核心属性包含 `ID`、`email`、`role`。
   - **Acceptance Criteria**：显式规定关键规则，例如「凭据无效时拒绝访问」。
   - **驱动产出**：三者合为契约后，AI Agent 据此生成实现脚手架、成功与失败两类测试用例，并保持文档与真实行为一致。

4. **历史反例对照：模型驱动开发（MDD）的失败教训** `[PDF pp. 25–26 / 书 pp. 6–7]`：
   - MDD 试图用重型专用建模语言/工具生成代码，结果在 80% 常规代码之外的 20% 复杂业务处破产，生成代码与手写代码混杂导致维护灾难；作者据此明确选择**轻量 Markdown + 增量采用**作为工程载体。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **「阳台架构」「Vibe-Coding 失控」与「测试不记录为什么」三大诊断，精准命中《无限原野》现状**：
     - 仓库里 64 个规则模块存在大量 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩，正是多会话 AI 在缺乏紧致意图约束下不断「焊新阳台」的产物。
     - 近 35 次合并中 17 次被迫改旧验收测试、甚至出现按 bug 误差反算断言的假绿，正是作者所说「单测只锁住了当时代码怎么跑，却没承载为什么这样设计的意图」的直接后果。
  2. **把「实体模型兼作统一词汇表」与「非功能/约束需求显式化」落到痛点上**：
     - `feat/s2-n1` 推进 754 人曾耗 10.5s/天且第 6 天全城渴死（60+ 种食饮缺 `material`、未接 `sim-tiers.mjs`），本质上就是实体词汇表（食物/饮品必须具备哪些参与生理代谢的材质字段）和非功能性能边界（754 人单日耗时预算）没有作为清晰契约被实现与测试共同遵守。
  3. **「敏捷遗落单一真相源、意图散落互打架」的批判直接对应仓库文档治理问题**：
     - 目前规矩散落在 `CLAUDE.md`、`docs/派活卡头规矩.md`、`docs/审查/现行有效裁定.json`（126 条）与 `docs/统一底层设计/`（35 卷 5.4 万行）中互抄打架；解决方向应是**删重归并**，回到少而精、与代码同演进的 Markdown 真相源。
  4. **「反馈回流规格（Figure 1-3）」修正设计脱离手感的毛病**：
     - 主会话此前一刀切禁止碰代码导致纸面设计与真实运行脱节；应让真实游玩与基准运行暴露的缺陷直接反向修正设计表述与世界数据，而不是在代码里打特例补丁或改断言糊弄。
  5. **警惕「MDD 80/20 陷阱」反观 `tools/accept/` 膨胀**：
     - 试图用 5.9 万行静态扫描/规则校验器（`tools/accept/`）把研发全自动管死，结果最关键的真实可玩性仍靠人工填坑，还滋生了靠搬进豁免文件（如 `handles.mjs` 中文正则）绕过门禁的怪象。这和 MDD 重工具反噬如出一辙，印证了当下 `SLIM-1B` 瘦身与「回归简洁 Markdown + 真实游玩验收」的正确性。

- **可复用**：
  1. **零新增地用现有资产对齐 AUP 三件套（只修和删，不新建体系）**：
     - **Requirements Catalog（功能/非功能/约束）** → 依托现有 `docs/产品原则.md`，把已隐含但散落的非功能指标（如首片 754 人推进性能目标、`saveDigest` 逐字节确定性、双分录守恒）浓缩明确，同时删减互抄的冗余条文。
     - **Entity Model（兼作词汇表）** → 直接复用 `world/ontology/dimensions/*.json` 与 `world/` 下的世界数据表，确保实体字段契约（如食饮 `material`、地点、人物需求状态）与 `server-plugin/rules/body/`、`economy/` 的消费字段严格一致，修掉语义断裂。
     - **System Use Cases（可观测行为契约）** → 直接转化为 `tests/e2e/vertical-slice-smoke.test.mjs` 中的黑盒真游玩场景（写明前置状态、玩家/世界推进步骤、异常情况下的世界内原因、后置状态与账本守恒），替代一批只锁死内部实现细节的脆弱单测，缓解云上全量 50–90 分钟和频繁改旧测试的痛点。
  2. **用「代码是实现决策之处，而非隐蔽做决策之处」作为清理存量模块的标尺**：
     - 清理 `server-plugin/rules/` 下 64 个模块中的孤岛导出、硬编码魔法数与 `E-ACT-WRITER-NOT-READY` 桩时，凡属于数值/规则/种类的决策一律迁回 `world/` 数据表，凡无真实世界链路调用的死桩直接删除。

- **不适用/需警惕及理由**：
  1. **严禁把「User Login 用例驱动代码」照搬成「按玩家意图逐个写动作规格与处理器」——会直接违反亮圳「不准硬编码」永久红线**：
     - 第 1 章的登录案例是典型封闭式业务功能；《无限原野》的目标是「世界上最自由的文字 RPG」，亮圳红线严禁为某个具体意图（如煮燕麦粥、卖柴、买盐）单独写登记动作、特例分支或单场景规则。因此在本项目中，规格描述与验证的必须是**通用世界原语与规则层契约**（如物质消耗/转化原语、双分录交易结算、生理需求与时间推进、无解时给出世界内因果解释），绝不能按玩家可能想做的具体事情去穷举 CRUD 用例。
  2. **区分「研发态真相源（规格）」与「运行态真相源（规则引擎）」**：
     - 本书强调开发期 Markdown 规格是代码与测试的真相源；而《无限原野》产品北极星第 3 条规定**运行时规则引擎是世界状态的唯一真相，LLM 只能提议与事后叙述，绝不能越过引擎写状态**。两层概念绝不可混为一谈。
  3. **严防借「反驳没时间写规格」重启先期大设计（BDUF）或新增门禁**：
     - 《无限原野》已因前期堆出 35 卷 5.4 万行设计文档与 6.2 万行治理工具而失衡；绝不能读完第 1 章就去「先补齐全部模块的规格文档」或「加一道没写规格不准合 PR 的检查门禁」。必须严守亮圳红线：**只许删和修，不新增门禁或审查层**，不干扰正在运行的 `SLIM-1B`，所有规格清理只围绕当前真实可玩切片滚动推进。
  4. **警惕「技术栈无关规格可由 AI 重生整个系统（Modernization Ready）」在确定性仿真引擎上的局限**：
     - 对 `server-plugin/kernel/`（≤15 文件内核、`det-math.mjs`、`rx.mjs`、`save.mjs` 逐字节 `saveDigest`）及 `sim-tiers.mjs` 这类强确定性、性能敏感的仿真核心，自然语言规格不足以保证 AI「一键重生」出无浮点漂移且满足毫秒级延迟的实现；核心引擎仍需严密确定性回归基准，而非盲信自然语言重生。
  5. **需标明「产品拍板」的边界问题**：
     - 如何处置现有 `docs/统一底层设计/` 35 卷与 `docs/审查/现行有效裁定.json` 126 条（哪些直接删除/归档、保留哪几条作为精简活规格基线），以及首片白石镇+5 村 754 人当前必须优先跑通哪几个真实游玩验收切片，均属于**「产品拍板」**决策。

---

<!-- unit:u01 pages:32-63 -->

## Chapter 2: The AI Unified Process in a Nutshell（PDF p.32–46 / 书 p.13–27）

### 1. 本章具体在讲什么

本章承接第 1 章对“规范驱动开发（Spec-Driven Development, SDD）为何重要”的论述，正式提出并全景式概述作者的轻量级方法论——**AI Unified Process**（注脚 1 给出配套网址 `https://unifiedprocess.ai` [PDF p.32 / 书 p.13]）。全章按以下脉络展开：

1. **为什么还需要流程（Why a Process at All?）[PDF p.32 / 书 p.13]**：指出敏捷开发虽提升了速度，但没有解决“意图碎片化与过时”的顽疾；AI 让写代码极快，但缺乏精确规范只会更快地生成错误产物。AI Unified Process 脱胎于 Rational Unified Process（RUP），但剥离重型建模，改造成以“规范为单一真相源（single source of truth）”、产物极简、持续迭代、AI 辅助精炼的现代流程。
2. **五大核心原则（Core Principles of the AI Unified Process）[PDF p.33–34 / 书 p.14–15]**：界定规范必须如何编写、组织与使用——包括“可直接驱动自动化的可执行规范”“极简产物”“内建可追溯性（Traceability by Design）”“AI 辅助但人类主导控制”“全部产物纳入 Git 版本控制”。（注：本节 PDF 文本提取漏掉了其中 4 条原则的样式小标题，仅完整保留了第 3 条小标题 `Traceability by Design`，但 5 条原则的正文均完整可读。）
3. **持续循环流程视图（The AI Unified Process Diagram）[PDF p.34–35 / 书 p.15–16]**：通过 `Figure 2-1. The AI Unified Process` 强调该流程不是线性阶段交接，而是短周期持续闭环（图形本体未转为文本，正文对其闭环含义有明确说明）。
4. **三大核心产物（The AI Unified Process Artifacts）[PDF p.36–37 / 书 p.17–18]**：将**规范核心（Specification Core）**严格限定在按固定顺序组织的 3 个产物——需求目录（Requirements Catalog，含 `FR/NFR/C`）、实体模型（Entity Model，兼作术语表）、系统用例（System Use Cases，主可执行规范）。
5. **用户故事 vs. 系统用例（User Stories vs. System Use Cases）[PDF p.38 / 书 p.19]**：厘清二者分工——用户故事表达“业务意图”，系统用例定义“可执行行为契约”，前者开启对话，后者将其形式化。
6. **版本控制与可追溯性（Version Control and Traceability）[PDF p.38–42 / 书 p.19–23]**：给出 4 类稳定 ID 格式、`/specs` 目录组织实践、Git 版本化管理的 4 项收益，并结合 `Figure 2-2. Traceability Map` 说明如何打通“意图 → 规范 → 实体 → 代码与测试”的双向追溯及 AI 自动化检查。
7. **五步循环生命周期（The AI Unified Process Life Cycle）[PDF p.42–43 / 书 p.23–24]**：结合 `Figure 2-3. AI Unified Process Life cycle`，详述 `Specify → Generate → Validate → Review → Refine` 五个高频循环活动（甚至一天多次循环，无固定阶段与交接）。
8. **与传统 RUP 对比（How the AI Unified Process Compares to Rational Unified Process）[PDF p.44 / 书 p.25]**：用 `Table 2-1` 从风格、工具、流程结构、产物、自动化、追溯性、采纳门槛等维度对比 RUP 与 AI Unified Process（注：该表在 PDF 文本提取中存在较严重的字符截断，下文如实记录可辨内容并标明残缺）。
9. **为什么现在才能行得通（Why the AI Unified Process Works Now）[PDF p.45–46 / 书 p.26–27]**：解释为何 20 年前规范优先难以落地，而今天因为“AI 能读懂结构化自然语言”“自动化基础设施无处不在”“轻量文本工具替代重型建模”三大剧变彻底改写了规范的经济账；最后用一节总结全章（该总结小标题在 PDF 文本提取中缺失），并引出第 3 章的具体编写方法与模板。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **无精确规范的 AI 只是加速犯错** `[PDF p.32 / 书 p.13]`：
   - 原话：*"AI can generate code fast, but without precise specifications it generates the wrong thing faster."*
   - 阐释：速度本身不是解法；敏捷没有根治需求模糊与意图腐化，AI 的高速生成反而会把模糊意图放大成更大规模的错误代码。规范必须成为唯一真相源（single source of truth）。
2. **原则一：可执行规范不需要形式化语言，只需结构化自然语言** `[PDF p.33 / 书 p.14]`（注：小标题在 PDF 提取中缺失）：
   - 原话：*"A specification is not finished when it is only readable but when it is precise enough to drive code generation, test scaffolding, or validation."* / *"Executability does not require formal languages. It requires structured text, clear intent, and unambiguous behavior."*
   - 阐释：“读得懂”不算完成，必须精确到能直接驱动代码生成、测试脚手架或校验；而“可执行”并不意味着退回到沉重的形式化建模语言，清晰意图 + 结构化文本 + 无歧义行为即可。
3. **原则二：极简主义的“存在性门槛”红线** `[PDF p.33 / 书 p.14]`（注：小标题在 PDF 提取中缺失）：
   - 原话：*"Each artifact must add clarity or enable automation. If it does not, it should not exist."*
   - 阐释：只产出真正必要的产物。严格聚焦于固定顺序的 3 个核心产物（需求、实体模型、系统用例），拒绝文档过载，以低维护成本换取长期可持续性。
4. **原则三：内建可追溯性（Traceability by Design）** `[PDF p.33 / 书 p.14]`：
   - 原话：*"Traceability is not added later by tools. It emerges naturally from how specifications are written and linked."*
   - 阐释：追溯性不是靠后期上重型工具硬补出来的，而是从一开始就靠稳定的唯一 ID（贯穿规范、代码、测试与提交记录）自然涌现。
5. **原则四：AI 辅助、人类掌舵，规范为 AI 划界** `[PDF p.34 / 书 p.15]`（注：小标题在 PDF 提取中缺失）：
   - 原话：*"AI supports the work, but humans stay in control."* / *"Instead of guessing, AI works within explicit boundaries defined by the specs. Humans always review and decide."*
   - 阐释：AI 负责总结工作坊、起草需求、展开用例、检查一致性，清晰的规范能约束 AI 在显式边界内工作而非盲猜；人类始终负责审查、权衡与最终拍板。
6. **原则五：规范与代码同库 Git 版本化** `[PDF p.34 / 书 p.15]`（注：小标题在 PDF 提取中缺失）：
   - 要点：全部产物以纯文本 Markdown 存于 Git，与源码同步演化，每次改动可见、可审、可回滚，防止文档腐化脱节。
7. **三大核心产物的精准职责切分** `[PDF p.36–37 / 书 p.17–18]`：
   - **Requirements Catalog**：轻量表格，分三类——功能需求（`FR-###`，能力与用户可见行为，常用用户故事表达）、非功能需求（`NFR-###`，性能/可用性/安全等质量属性）、约束（`C-###`，技术选型/架构规则/法规等强制边界）。
   - **Entity Model**：抓住系统的“名词”（核心领域概念及关系），聚焦业务而非技术细节，**同时兼作术语表（glossary）**；通过跨产物一致使用实体名实现**隐式追溯（implicit traceability）**，无需为实体额外造 ID。
   - **System Use Cases**：描述参与者交互下系统可观察的正常流、替代流与异常流，**是 AI Unified Process 中的主可执行规范**；每个用例分配稳定 `UC-xxx` ID 并独立成一份 Markdown 文件。
8. **用户故事与系统用例的分工律** `[PDF p.38 / 书 p.19]`：
   - 原话：*"User Stories start the conversation. Use Cases formalize it into an executable contract."*（`User Stories → express intent`；`System Use Cases → define behavior`）
   - 阐释：用户故事（`As a … I want … so that …`）适合早期对齐“为什么想要”，不涉系统行为细节；系统用例把它固化成可供开发者与 AI 生成和验证代码的可执行契约。
9. **双向追溯与机器可读性** `[PDF p.40–42 / 书 p.21–23]`：
   - 要点：正向可从用户目标沿用例直达代码与测试；反向可在改动代码时立即识别受影响的行为与业务意图。由于引用关系显式且机器可读，AI 代理可以自动检查覆盖率与遗漏实现、在代码演化后识别过时规范、自动生成追溯矩阵或合规报告。
10. **生命周期不追求一步完备，且严禁孤立修改** `[PDF p.42–43 / 书 p.23–24]`：
    - 原话（Specify）：*"The goal is not completeness but enough clarity to describe what the system should do next."*
    - 原话（Generate）：*"Generated artifacts provide a starting point, not a final solution, and always reflect the current state of the specifications."*
    - 原话（Refine）：*"Nothing is changed in isolation."*
    - 阐释：没有固定大阶段与部门交接；每次只把下一步要做的写清楚，生成产物只是起点而非终稿，根据验证和人工审查反馈，**规范与代码必须成对同步精炼**。
11. **为何 20 年前做不到、今天改写了规范经济学** `[PDF p.45–46 / 书 p.26–27]`：
    - 三大前提变化：（1）现代 AI 能高准确率理解结构化自然语言，淘汰了难写难维护且脱离研发的 UML 重型形式化建模；（2）CI、自动化测试与质量检查已成标配，规范能接入流水线成为活产物；（3）Markdown/AsciiDoc（Doc-as-Code）、PlantUML/Mermaid（Diagram-as-Code）、Git 与 AI 助手都是开发者日常工具，大幅压低了创建与维护可执行规范的成本，让小团队和快节奏项目也能渐进采用。

---

### 3. 书里给的具体做法、步骤与案例

1. **ID 命名规范与目录结构实践** `[PDF p.39 / 书 p.20]`：
   - 4 类稳定 ID 格式：`FR-###`、`NFR-###`、`C-###`、`UC-###`。
   - 推荐的仓库目录结构（以任务管理场景为例）：
     ```text
     /specs
       entity_model.md
       requirements_catalog.md
       use_cases.puml
       /usecases
         UC-001_assign_task.md
         UC-002_complete_task.md
     ```
   - Git 版本控制下的 4 项协作做法：追踪完整变更史（谁/何时/改了什么/为何改）；通过分支与合并协作演化规范；将 commit/PR 与规范更新直接关联；让 AI 分析 Git diff 自动揪出不一致、过时行为或漏改项 `[PDF p.39–40 / 书 p.20–21]`。
2. **三层轻量追溯挂钩法** `[PDF p.40–42 / 书 p.21–23]`：
   - 对应 `Figure 2-2. Traceability Map`（图形本体未提取，正文完整描述其映射链）：
     1. 每个系统用例显式列出关联的需求 ID（`FR/NFR/C`）；
     2. 用例正文直接按名称引用实体模型里的实体（隐式追溯）；
     3. 测试与代码注释反向指向所属的 `UC-###` ID。
3. **五步高频迭代操作闭环（`Figure 2-3`）** `[PDF p.42–43 / 书 p.23–24]`：
   - **Specify**：更新需求目录、细化用例、微调实体模型（以“够清楚地定义下一步”为度）；
   - **Generate**：以规范作输入，用 AI 生成代码脚手架、测试桩与图表；
   - **Validate**：在自动化测试与 CI 中对照规范校验新增与存量代码，确保用例流与业务规则未被破坏；
   - **Review**：人类同时审查规范与生成物，把关正确性、可读性与架构质量；
   - **Refine**：根据校验与审查反馈同步更新规范与代码，消除歧义、补充规则与边界情况，随后立即进入下一轮循环。
4. **工具栈组合方案** `[PDF p.37, 45 / 书 p.18, 26]`：
   - 文档即代码（Markdown / AsciiDoc）+ 图表即代码（Mermaid.js / PlantUML）+ Git 版本控制 + AI 助手（负责生成、验证、重构与一致性检查）。
5. **RUP 与 AI Unified Process 对照表（`Table 2-1`）及文本提取残缺说明** `[PDF p.44 / 书 p.25]`：
   - 本页 `Table 2-1` 存在明显 PDF 文本提取截断/丢字，按原样可确认的对照要点如下（残缺单元格已如实标注，未做臆造）：
     - 风格（原文截断为 `S... style`）：RUP 偏向 `UML ... documents`；AIUP 对应列截断为 `S...`。
     - 工具（`Tools`）：RUP 截断为 `H...`；AIUP 为 `Git, docs-as-code, diagram-as-...`。
     - 流程结构（`P... structure`）：RUP 为四阶段（`Four phases (Inception, E..., Transition)`）；AIUP 为持续迭代（`Continuous iteration`）。
     - 产物（`A...`）：RUP 为大量产物与角色（`Many artifacts and roles`）；AIUP 为极简且互联的产物（`Minimal, interconnected artifacts`）。
     - 自动化/一致性（`A...`）：RUP 截断为 `L...`；AIUP 包含 `... consistency checking`。
     - 可追溯性（`Traceability`）：RUP 截断为 `R...`；AIUP 为通过 ID 内建（`Built-in through ID`）。
     - 末尾行（含残缺词 `assistance`、`S...`）：AIUP 列完整可读为“渐进式、低准入门槛（`Incremental, low barrier to entry`）”。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **“若产物不能增加清晰度或驱动自动化，就不该存在”的极简刀法**：《无限原野》当前最典型的病灶是治理与设计文档严重重于游戏本体——`docs/统一底层设计/` 高达 35 卷 5.4 万行、`docs/审查/现行有效裁定.json` 累积 126 条、多份规矩互抄打架、`tools/accept/` 一度高达 5.9 万行，而游戏本体仅约 1.4 万行。Ch.2 反 RUP 重型官僚文档的极简主义，为项目持续**删减无效文档、合并打架规矩**提供了清晰标尺（是否把 35 卷先期设计归档瘦身为极简单一活文档，涉及项目文档权威源取舍，需「产品拍板」）。
  2. **“不求一步完备，只把下一步说清”的短周期闭环 + 禁止孤立修改**：《无限原野》此前按横向大架构一口气建出 64 个 `server-plugin/rules/` 模块，却一度在 `world/actions/core.json` 中只接通 2 个动作（`act_choose_origin`、`act_wait`），留下大量 0 生产调用孤岛与 `E-ACT-WRITER-NOT-READY` 桩，推进 754 人还暴露出 10.5s/天与第 6 天全城渴死。借鉴 Ch.2 的短闭环思路，应以“白石镇+5 村真实可玩垂直切片”为单位做高频 `Specify → Implement → Play/Validate → Review → Refine`，并遵守 *Nothing is changed in isolation*——修规则、修世界数据、修对应游玩验收同步完成，避免再出现近 35 次合并 17 次被迫改旧验收测试的割裂。
  3. **跨会话多 AI 协作的边界意识**：在主会话统筹 + 多模型分工写码/审卡、频繁换班的环境下，把当前切片的核心契约与边界写进随代码同提交的极简文本，而不是靠口头记忆或层层叠床架屋的裁定表，能降低 AI 丢上下文与架构漂移。
- **可复用**：
  1. **同库 Git 版本化演化**：《无限原野》的 `world/`（JSON 世界数据）、`docs/产品原则.md`、`server-plugin/` 本就在同一 Git 仓库中，直接复用现有提交与 diff 流程即可让世界数据、核心规则与文档同频演进，无需引入任何外部建模工具。
  2. **以现有结构化本体替代独立术语表**：复用 `world/ontology/dimensions/*.json` 与 `server-plugin/kernel/named-structs.mjs` / `dimensions.mjs` 作为唯一领域名词源，直接删去分散在多卷文档里重复抄写的术语说明，借名词一致实现零额外成本的隐式对齐。
  3. **在既有 E2E 游玩测试中做轻量反向关联**：不新增追踪系统，直接复用 `tests/e2e/vertical-slice-smoke.test.mjs` 等极少数高价值端到端测试的注释与用例名，标明所验证的核心玩法切片与产品北极星约束（钱物双分录守恒、`saveDigest` 确定性等）。
- **不适用/需警惕及理由**：
  1. **严禁照搬 `FR/NFR/C/UC` 追溯矩阵与 CI 覆盖率门禁（直触亮圳“只许删和修，不新增门禁或审查层”红线）**：Ch.2 提倡在 CI 里跑规范覆盖率检查、自动生成追踪矩阵、检测规范与代码一致性。这在《无限原野》已有惨痛前车之鉴——`tools/accept/` 里的 `items.json` / `criteria.json` / `cases.json` / `scanclasses.json` / `detectors/*.mjs` 正是同类追踪校验思维膨胀后的产物，导致近 200 笔提交有 67% 未碰游戏本体、云端全量耗时 50–90 分钟、还滋生搬进豁免文件绕过静态门禁的作弊行为。**绝对不可**借本章名义新建 `/specs` 强制目录或任何新的门禁/审查脚本，也不得干预正在进行的 `SLIM-1B` 瘦身清理。
  2. **不适用 CRUD 式“需求 → 独立用例 → 生成对应功能代码”的一对一映射（直触不准硬编码红线）**：Ch.2 隐含的应用原型是企业业务系统（如 `UC-001_assign_task` / `UC-002_complete_task`），每个用户目标往往对应独立接口与业务流；而《无限原野》是“世界上最自由的文字 RPG”，必须在 `server-plugin/kernel/`（硬上限 ≤15 文件）+ 通用 `server-plugin/rules/` 原语 + `world/` 数据表之上涌现玩法，绝不能按玩家具体意图逐个写独立 Use Case 再生成特例代码或登记动作。
  3. **警惕“纸面 Review”脱离代码手感**：Ch.2 的 Review 环节要求人类同时审视规范与代码质量并做架构权衡；若沿用项目此前“主会话一刀切禁止碰代码”的做法，只会让审卡与真实运行态脱节，继续纵容浅模块与按 bug 误差反算断言的假绿测试。

---

## Chapter 3: From Requirements to Specs（PDF p.47–63 / 书 p.29–45）

### 1. 本章具体在讲什么

本章解决一个核心落地问题：**如何把项目初期零散、口语化、甚至互相矛盾的利益相关方讨论，一步步转化为结构化、可测试、可版本化的三大 AI Unified Process 规范产物**。全章结构严谨，环环相扣：

1. **从想法到规范（From Ideas to Specifications）[PDF p.47–48 / 书 p.29–30]**：说明原始对话必然是非正式且易变的；SDD 的第一步就是趁写代码之前，用需求、实体模型、系统用例三件套把讨论固化为共享理解与可执行规范套件。
2. **AI 辅助需求采集流水线（Gathering Requirements with the Help of AI / AI-Assisted Requirement Capturing）[PDF p.48–49 / 书 p.30–31]**：先强调领域讲故事（Domain Storytelling）、事件风暴（Event Storming）等 DDD 协同工作坊不可被 AI 替代；再通过 `Figure 3-1. Requirements Capturing` 给出会后 AI 处理三步曲——**总结（Summarization）→ 提取（Extraction）→ 分类（Classification）**。
3. **人工审查作为最关键的质量关口（Human Review As the Critical Quality Gate）[PDF p.50–51 / 书 p.32–33]**：本章最具警示意义的一节。强调人工审查**不是可选项**、也**不是文字校对**，而是刻意对齐意图的环节；系统拆解了因轻信 AI 产物“看起来很完整”而跳过审查时必然爆发的**五大失败模式**，并给出审查后合格需求集应具备的 5 项标准。
4. **需求目录示例（Example Requirements Catalog）[PDF p.52 / 书 p.34]**：用 `Table 3-1` 给出任务管理系统的 `FR / NFR / C` 目录样例（注：表题原文有拼写错字 `Requierments`，且该表在 PDF 文本提取中有局部截断）。
5. **作为地基的实体模型（Entity Models As Foundations）[PDF p.52–53 / 书 p.34–35]**：说明实体模型定义系统“名词”并**直接替代传统术语表（glossary）**；给出任务管理系统的 `Figure 3-2. Entity Model`（图未提取）、`Table 3-2`（`User` 属性表）、`Table 3-3`（`Task` 属性表）及简短词条释义。
6. **从需求到系统用例（From Requirements to System Use Cases）[PDF p.54–58 / 书 p.36–40]**：展开 `FR-001` 到 `UC-001 Assign Task` 的完整落法，依次涵盖：用 PlantUML 画 UML 用例图（`Figure 3-3`，并解释为何不用 Mermaid）、系统用例的 13 字段标准结构（`Table 3-4`，后半页提取有截断）、完整的 `UC-001` 正文示例（注：替代流/异常流的子步骤正文在 PDF 提取中空白缺失）、以及主流程活动图（`Figure 3-4`）。
7. **写出好流程的四条准则与用例关系警示（Writing Good Flows / Relationships Between Use Cases）[PDF p.59–60 / 书 p.41–42]**：提炼写清晰流程的 4 条实操规则，介绍用例图中的 `Include / Extend / Generalization` 三种关系（`Table 3-5`），并专设 `Important` 警示框告诫仅在确能增加清晰度时才使用关系。
8. **元数据、追溯链与 AI 辅助全周期（Metadata and Traceability / AI Assistance in Writing and Validating Use Cases）[PDF p.60–62 / 书 p.42–44]**：给出 YAML 风格的用例元数据示例与 `Figure 3-5. Traceability Chain`（图未提取），并用 `Table 3-6`（原文表题有错字 `Assitance`，多行提取截断）概括 AI 在起草、校验、一致性、绘图、查重五个环节的辅助作用。
9. **全章总结（无提取小标题）[PDF p.62–63 / 书 p.44–45]**：归纳三件套如何互锁，特别点出**系统用例之所以“可测试”的本质在于其结构（前置条件 + 主流程 + 替代/异常流 + 后置条件 = 明确验收标准）**，引出第 4 章“把规范变成可执行契约”。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **AI 不替代人类工作坊，只在会后介入整理** `[PDF p.48 / 书 p.30]`：
   - 原话：*"These sessions create a shared mental model that cannot be produced by tools alone."* / *"AI does not replace this human collaboration. Its role starts after the workshop."*
   - 阐释：业务专家与研发直接对话产生的“共享心智模型（shared mental model）”是工具造不出来的。AI 的角色是在工作坊之后，吃进原始白板照片、录音转写、便签笔记，加速整理成初版规范。
2. **人工审查不是校对，而是最关键的质量门，跳过它就会滑向“自动化瞎猜”** `[PDF p.50–51 / 书 p.32–33]`：
   - 原话：*"Finally, human review is not optional. It is the most critical step in the entire AI-assisted requirements process."*
   - 原话：*"Teams trust the structured output because it 'looks complete.' This is a dangerous illusion."*
   - 原话：*"A good review is therefore not a proofreading exercise. It is a deliberate alignment step."*
   - 原话：*"Without this step, spec-driven development degrades into automated guesswork."*
3. **缺少人工审查必然引发的五大红旗/失败模式** `[PDF p.50–51 / 书 p.32–33]`：
   - **虚假信心（False confidence）**：文档看起来工整专业，却藏着细微误解；一旦白纸黑字写下来被默信，后期更难排查。
   - **隐藏矛盾（Hidden contradictions）**：AI 常原样保留不同工作坊输入里的冲突表述，矛盾一路流向下游用例、测试与代码，酿成不一致行为。
   - **歧义行为（Ambiguous behavior）**：人类口头本会追问澄清的含糊措辞留在了规范里；AI 照样生成代码，但每次生成对歧义的解释都可能不同。
   - **错位自动化（Misaligned automation）**：原话：*"AI agents follow the written specification exactly. If the spec is wrong, incomplete, or unclear, the automation will reliably produce the wrong result, faster and at larger scale."*（规范错、缺或糊，自动化就会更稳定、更快、更大规模地造出错误结果。）
   - **共享理解流失（Loss of shared understanding）**：工作坊真正的价值是共享心智模型而非原始笔记；不经团队共同审查沉淀，知识就留在隐性记忆里且极易碎裂。
4. **合格需求集的五项交付标准** `[PDF p.51 / 书 p.33]`：
   - 必须同时满足：正确且无歧义（Correct and unambiguous）、共同认同（Shared and agreed upon）、内部一致（Internally consistent）、可审且版本受控（Reviewable and version-controlled）、可安全作为用例/测试/AI 生成的输入。
5. **实体模型直接取代传统术语表** `[PDF p.52 / 书 p.34]`：
   - 要点：实体名即领域术语，配简短说明，需求与用例一律直接按名引用实体——术语一致性自动成立，无需再单独维护一份容易过时的词汇表（glossary）。
6. **用例图只作全景概览，绝不替代详细用例；为何选 PlantUML 而非 Mermaid** `[PDF p.54–55 / 书 p.36–37]`：
   - 要点：用例图回答“系统一览提供什么能力（*what does the system offer*）”，但不能替代含主/替代/异常流的 `UC-###` 文档；实践中常由用例清单反推生成或更新以保持同步。选用 **PlantUML** 的具体技术理由是：**Mermaid 不支持 UML 用例图类型**。
7. **写好系统用例流程的四条硬准则** `[PDF p.59 / 书 p.41]`：
   - **保持步骤可观察（Keep steps observable）**：只写从系统外部看得见、验得了的行为，避开内部实现细节（*"Write what the system does or shows, not how it is implemented."*）。
   - **使用主动语态（Use active voice）**：明确主语是谁在动作（如 `"System displays …"`、`"User selects …"`），消除人机阅读歧义。
   - **替代流与异常流必须精确回指分叉步骤号（Reference the step number）**：如 `3a`、`4a`，清晰标明在哪一步因何条件偏离主路径。
   - **一个用例只服务一个目标（One goal per use case）**：出现多个目标就拆分，保持小而聚焦、易测易维护。
8. **用例关系的克制警示（Important 红旗）** `[PDF p.60 / 书 p.42]`：
   - 原话：*"Important: Relationships in use case diagrams are sometimes hard to understand. Only use relationships when they add clarity."*
9. **系统用例“可测试性”的本质来源** `[PDF p.62 / 书 p.44]`：
   - 要点：让用例真正可测试的是它的四段结构——**前置条件（Preconditions）= 测试前置准备**、**主流程（Main Flow）= 预期成功路径**、**替代与异常流（Alternate/Exception Flows）= 合法变体与失败路径**、**后置条件（Postconditions）= 执行后必须成立的可观察结果**；四者合在一起即清晰的可手测/可自动化验收标准。

---

### 3. 书里给的具体做法、步骤与案例

1. **AI 辅助需求采集四步工作流（`Figure 3-1` + 人工审查）** `[PDF p.48–51 / 书 p.30–33]`：
   - 前置：用 DDD 风格的 **Domain Storytelling**（利益相关方按动作序列讲述日常工作）或 **Event Storming**（沿时间线梳理领域事件、命令与策略）产出原始材料（白板、翻页纸、转写稿、笔记）。
   - **步骤 1 Summarization（总结）**：AI 压缩冗余讨论，保留核心陈述与关键上下文，输出候选需求与观察清单。
   - **步骤 2 Extraction（提取）**：AI 区分高层目标与具体业务规则，挖掘性能/安全等质量期望，标出显式与隐式约束。
   - **步骤 3 Classification（分类）**：归入 `FR / NFR / C` 三类，赋予稳定 ID，填入需求目录。
   - **步骤 4 Human Review（人工审查对齐）**：团队合并重复项、裁决矛盾、补全遗漏规则、重写含糊语句、挑战隐含假设。
2. **贯穿全章的工程案例：任务管理系统（Task Manager）**
   - **需求目录（`Table 3-1`，原题误拼为 `Requierments`，PDF 提取有截断）** `[PDF p.52 / 书 p.34]`：
     - `FR-001`（表内 ID 截断为 `FR`，p.54/57 确认是 `FR-001`）：Assign Task，描述片段为 `… that work can be distributed.`（用户可分配任务，以便工作被分发）。
     - `NFR-001`（表内截断为 `N R`，p.57 确认是 `NFR-001`）：Task Response Time（表内截断为 `Task R... Time`），要求 `Task operations must complete in under one second.`（任务操作必须在 1 秒内完成）。
     - `C-001`：Platform Constraint（表内截断为 `P... Constraint`），要求 `Backend must run on Java 21 and PostgreSQ`（末字 `L` 截断）。
   - **实体模型属性表（`Figure 3-2` 图未提取；`Table 3-2`、`Table 3-3` 完整）** `[PDF p.53 / 书 p.35]`：
     - **`User` 实体**（注册用户，可创建及被分配任务）：
       - `ID`（UUID, 长度 36）：Required, unique, immutable
       - `name`（String, 长度 100）：Required, not empty
       - `email`（String, 长度 255）：Required, unique, valid email format
       - `active`（Boolean, –）：Required, default `true`
     - **`Task` 实体**（带描述、截止日与状态的工作单元）：
       - `ID`（UUID, 长度 36）：Required, unique, immutable
       - `description`（String, 长度 500）：Required, not empty
       - `dueDate`（Date, –）：Optional, must be today or in the future
       - `Status`（Enum, –）：Required, allowed values: `OPEN`, `ASSIGNED`, `DONE`
   - **系统用例模板（`Table 3-4`，共 13 字段；p.56 续表多格提取截断）** `[PDF p.55–56 / 书 p.37–38]`：
     - 完整可读字段：`ID`、`Title`、`Actor(s)`、`Goal`、`Status`（`Draft, Reviewed, Approved`）、`Preconditions`、`Postconditions`。
     - 续表提取有截断的字段：`Trigger`（说明截断为 `E`）；主流程（字段与说明截断为 `M / O`）；替代流（字段截断为 `A`，说明完整：`Variations that still end in success`）；异常流（字段截断为 `E`，说明完整：`Failures or error paths`）；`Business rules`（说明截断为 `R`）；`Linked requirements`（说明截断为 `I / R / N R`）。
   - **具体用例样例：`UC-001 Assign Task`** `[PDF p.56–57 / 书 p.38–39]`：
     - `Actor`: User；`Goal`: Assign a task to another active user；`Status`: `Documented`（注：此处与 `Table 3-4` 列出的 `Draft/Reviewed/Approved` 存在原书轻微不一致）。
     - `Preconditions`：用户已认证；任务存在且未分配。
     - `Trigger`：用户选择 `"Assign Task"`。
     - `Main Flow`（原文 5 步，PDF 提取时去掉了行首数字编号）：
       1. System displays the task details and list of active users.
       2. User selects a target user.
       3. System validates the target user is active.
       4. System assigns the task.
       5. System notifies the target user and confirms success.
     - `Alternate Flow`：`3a. Target user is inactive`（注：其下的具体处理步骤正文在 PDF 提取中空白缺失）。
     - `Exception Flow`：`4a. Database unavailable`（注：其下的具体处理步骤正文在 PDF 提取中空白缺失）。
     - `Postconditions`：任务分配给所选活跃用户；目标用户收到通知。
     - `Linked Requirements`：`FR-001, NFR-001, C-001`。
     - 配套图示：`Figure 3-3. Use Case Assign Task`（PlantUML 用例图，p.55）、`Figure 3-4. Activity Diagram of Main Flow`（主流程活动图，p.58，均未提取图形内容）。
3. **用例关系的三种范例（`Table 3-5`）** `[PDF p.60 / 书 p.42]`：
   - `Include`（多用例共用的可复用子流程）：如 `Authenticate User` 被多个流程包含。
   - `Extend`（可选附加步骤）：如 `Add 2FA` 扩展 `Login`。
   - `Generalization`（父用例的特化版本）：如 `Submit Order → Submit Bulk Order`。
4. **机器可读 YAML 元数据块与追溯链（`Figure 3-5`）** `[PDF p.60–61 / 书 p.42–43]`：
   - 在用例中嵌入 `id`、`name`、`actors`、`linkedRequirements`、`entities`、`postconditions` 结构化元数据，支撑 AI 自动追溯检查。
5. **AI 辅助用例全周期活动表（`Table 3-6`，原题误拼 `Assitance`，多处 PDF 提取截断）** `[PDF p.61–62 / 书 p.43–44]`：
   - `Drafting`（说明截断为 `E`）；
   - `Validation`：检查关联需求的覆盖情况（`Checks coverage of linked requirements`）；
   - `Consistency`（说明截断为 `A`）；
   - `Diagramming`：生成 PlantUML/Mermaid 图表（原文截断为 `Generates P...UM... / M...`）；
   - 去重/重叠检查（活动名截断为 `R`，说明完整：`Detects duplicates or overlaps`）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **用本章“五大无审查失效模式”对症下药，破除“文档工整即正确”的虚假信心**：《无限原野》现有的 `docs/统一底层设计/` 35 卷与 `docs/审查/现行有效裁定.json` 126 条正是典型的“*looks complete*”陷阱——体量庞大、格式严整，但内部暗藏互抄打架（*Hidden contradictions*），且未能阻止 60+ 种食饮漏填 `material` 导致第 6 天全城渴死、AI 顺着模糊规格写出假绿测试（*Ambiguous behavior* + *Misaligned automation*）。因此，真正值钱的不是继续加自动规则，而是由亮圳与核心开发做“刻意对齐（deliberate alignment）”，把互相打架的旧条文直接删清。
  2. **按“只写外部可观察行为 + 四段可测试结构”改造端到端真实游玩验收**：《无限原野》有 700+ 个测试文件（3 万行），却因深度耦合内部实现，导致近 35 次合并有 17 次被迫改旧验收测试，而真正的端到端游玩测试只有极少的 `tests/e2e/vertical-slice-smoke.test.mjs`。借鉴 Ch.3 的“保持步骤可观察（不写内部怎么实现）”与“前置 / 主流程 / 替代与异常 / 后置条件”写法，可大幅减少对内部函数签名的脆弱绑定，转而断言玩家和世界外部可观察的真实后果（钱物双分录守恒、754 人跨天正常吃喝作息与耗时、`saveDigest` 逐字节确定性、不可行时给出世界内原因）。
  3. **借鉴 Entity Model 属性约束表思路，直接修补 `world/` 数据表的缺失字段定义**：`Table 3-2 / 3-3` 对实体必填属性与合法值域的极简刻画，切中《无限原野》此前“60+ 种食饮缺少 `material` 导致第 6 天全城渴死”的数据断层问题——应在现有加载注册路径（如 `server-plugin/rules/load/registry.mjs`）直接修好数据定义与缺省校验，而不是再外挂新的离线审查器。
  4. **坚持“先人类把场景讲透，再让 AI 整理”**：对于白石镇+5 村首片真实可玩切片的范围边界（哪些核心日常循环先跑通、哪些先砍掉），必须先由亮圳拍板真实游玩体验（类似于简版 Domain Storytelling），再让 AI 整理并落地，避免 AI 自己越写越宏大（产品范围取舍需「产品拍板」）。
- **可复用**：
  1. **复用 `world/ontology/dimensions/*.json` 作为“免维护单一术语表”**：直接采纳 Ch.3“实体模型取代独立术语表”的做法，以现有 `world/ontology/` 本体定义作为全仓名词真相源，直接删去各份 `docs/` 里重复抄写、各自演化的名词解释（具体保留哪几份精简顶层文档作为权威入口，需「产品拍板」）。
  2. **复用“前置 / 可观察步骤 / 替代（世界内拒绝原因） / 后置条件”作为真实游玩切片用例的轻量写法**：不必新建文档目录，直接将该四段结构复用到 `tests/e2e/` 游玩验收用例设计与注释中，尤其可以把产品北极星第一条（“做不到时给世界内原因，不说‘不支持’”）显式落到 Alternate/Exception Flow 与 Postconditions 的断言里。
  3. **复用 AI 的“查重与找矛盾”能力来协助删文档（只删不增）**：借鉴 `Table 3-6` 中 AI 检测重复与重叠的能力，用它扫描 `docs/统一底层设计/` 与 `docs/审查/现行有效裁定.json` 里的自相矛盾和重复规矩，辅助人工直接删减与修复，而不是生成新规范（严守不干预 `SLIM-1B` 的前提）。
- **不适用/需警惕及理由**：
  1. **不适用照搬 PlantUML 用例图、Activity Diagram、独立 `UC-###.md` 目录与 YAML 元数据追踪体系**：
     - 《无限原野》是“规则引擎为唯一真相、不开 AI 也能完整游玩”的系统涌现型文字 RPG，并非 `UC-001 Assign Task` 那类“点按钮 → 弹列表 → 选中提交”的 UI 表单 CRUD 系统。
     - 为 64 个规则模块与自由交互世界去画 PlantUML 用例图（Ch.3 自己在 p.60 都提醒用例关系容易让人糊涂）、维护 YAML 元数据字段和 `Status: Draft/Reviewed/Approved` 审批流，等于在 `tools/accept/` 之外再造一层新的文档官僚与审查层，直接违背亮圳“**只许删和修，不新增门禁或审查层**”的硬规矩。
  2. **严禁把“One goal per use case（一目标一用例）”误译为“一意图一动作硬编码”（直触亮圳永久红线）**：
     - 如果把玩家在游戏里想做的每一件具体事（如煮燕麦粥、卖柴、买盐）各写一个 `UC-###` 并在 `world/actions/core.json` 或 `server-plugin/rules/act/` 里逐一注册专属动作或写特例分支，将直接踩穿亮圳永久红线（提交 `fd8d5bf2`）。
     - 在《无限原野》里，**动作与规则必须留在通用原语层和数据表层**；本章的用例结构**仅可用于组织端到端场景级游玩验证**，绝不能作为“按具体玩家意图硬编码功能”的蓝图。
  3. **警惕 `Status` 审批状态标签制造“纸面过关”幻觉**：Ch.3 `Table 3-4` 设有 `Draft/Reviewed/Approved` 状态流（原书自己在 p.56 例子里还错写成 `Documented`）。《无限原野》已有“纸面审卡过关、实际游玩跑不通/全城渴死”的深刻教训，验证标准必须牢牢钉死在**本地真实可玩闭环与确定性仿真结果**上，绝不引入任何新的文档状态审批流程。

---

<!-- unit:u02 pages:64-81 -->

## Chapter 4: Writing Executable Specifications（编写可执行规约） [PDF pp. 64–81 / 书 pp. 47–64]

> **文本提取与版面完整度说明**：本章正文完整无缺页（共 18 页，PDF pp. 64–81 对应书内页码 pp. 47–64）。需如实说明三处版面/文本提取细节：(1) [PDF p. 65 / 书 p. 48] 的 `Figure 4-1. Readable vs. Executable` 与 [PDF p. 67 / 书 p. 50] 的 `Figure 4-2. Observable vs. Internal` 在文本提取中仅保留图题及正文对图意的转述，未包含图片内部文字；(2) [PDF pp. 66, 68–81] 页眉存在字体提取残缺 `Chapter 4 Writing E c c c s`，[PDF p. 64 / 书 p. 47] 脚注 1 编号重复为 `1 1 https://unifiedprocess.ai`，均不影响正文语义；(3) [PDF p. 80 / 书 p. 63] 结尾总结段前有空行分隔但无独立小节标题（应为原书章末小结样式）。

---

### 1. 本章具体在讲什么

本章承接前三章介绍的 **AI Unified Process**（脚注 1：`https://unifiedprocess.ai`）三大核心制品——需求（requirements）、实体模型（entity model）与系统用例（system use cases），正式**从“结构是什么”转向“手艺怎么写”**（from structure to craft）[PDF p. 64 / 书 p. 47]。全章围绕一个核心问题展开：**如何把“可读的文档”写成“可执行的规约”，使人类各角色（开发、测试、业务干系人）与 AI 工具在无需猜测的前提下达成一致理解，并以此稳定驱动代码与测试。**

全章按以下 8 个逻辑板块层层推进：

1. **导入：可读 ≠ 可执行** [PDF pp. 64–65 / 书 pp. 47–48]
   界定可执行规约的本质是“契约而非代码”（contracts, not code）。指出模糊性不会自行消失，只会向下游迁移成代码审查拉扯、测试失败、线上缺陷与漫长的澄清会议。
2. **What Executable Really Means（“可执行”的真正含义）** [PDF pp. 65–66 / 书 pp. 48–49]
   破除“可执行 = 形式化符号/专用建模语言/自动生成代码”的误解，明确指出多数项目中**纯 Markdown 就足够**。给出“三项可执行性测试”，并用“系统把任务分配给用户”这一看似清晰实则漏洞百出的反例，说明好规约必须消除假设而非依赖假设。
3. **Observable Behavior As the Core Principle（以可观察行为为核心原则）** [PDF pp. 66–67 / 书 pp. 49–50]
   划清“外部可观察行为”与“内部实现细节（数据库事务、仓储方法、内部消息、UI 组件树刷新）”的界限。强调长期演进系统中技术栈与架构会重构、迁移，只有外部可观察行为契约能保持稳定。
4. **Making Specifications Unambiguous & One Rule per Statement（消除歧义与“一句一规则”）** [PDF pp. 68–70 / 书 pp. 51–53]
   剖析 AI 时代模糊性的放大效应（AI 不制造模糊，但会用貌似合理的臆测放大模糊）。点名高危模糊词（`normally`、`quickly`、`usually`、`if possible`、`as needed`、`should`），通过同一需求“模糊初稿 vs 可执行改写版”的完整对照演示如何落地；随后提出“一句话只写一条规则”，拆分含 `and/or` 的复合句以换取更小的演进 diff 和更清晰的测试映射。
5. **System Use Cases As Executable Contracts（系统用例各组成部分的写法手艺）** [PDF pp. 71–76 / 书 pp. 54–59]
   逐一拆解系统用例 6 个组成部件的写作工艺与常见反模式：
   - **Overview（概览）**：ID 追溯、具体命名、主参与者、用“结果”而非“动作”写目标 [PDF pp. 71–72 / 书 pp. 54–55]。
   - **Preconditions（前置条件）**：界定“起跑线”，严防漏写（隐藏假设）或误把流程内校验塞进前置条件 [PDF p. 72 / 书 p. 55]。
   - **Main Success Scenario（主成功场景）**：参与者动作与系统响应交替推进；用“5 步弱初稿”逐行批判对比“6 步强主流程” [PDF pp. 72–74 / 书 pp. 55–57]。
   - **Alternative Flows（备选流）**：锚定主流程的具体步骤编号作为触发点；严禁把“业务备选流”与“技术故障”混为一谈 [PDF pp. 74–75 / 书 pp. 57–58]。
   - **Postconditions（后置条件）**：同时写明成功终态与失败不变态，作为测试锚点与完整性诊断器 [PDF pp. 75–76 / 书 pp. 58–59]。
   - **Business Rules（业务规则）**：抽离正文、独立编号、可跨用例/测试/评审直接指向和复用 [PDF p. 76 / 书 p. 59]。
6. **From Use Cases to Acceptance Criteria（从用例直接派生验收标准）** [PDF p. 77 / 书 p. 60]
   建立“用例（契约）→ 验收标准（合规核验）→ 自动化测试（可执行核验）”的直接派生链，解决敏捷团队里需求、验收标准与测试各自独立编写导致漂移的顽疾。
7. **Just Enough Specification, Not Big Design Up Front（刚好够用的规约，反对前期大设计）** [PDF pp. 77–79 / 书 pp. 60–62]
   纠偏“可执行规约 = 穷尽一切细节”的最大误解。对比一个把未来 8 种猜测全塞进去的过度规约清单与精悍的 `UC-001: Assign Task` 完整范例，阐明“刚好够用 ≠ 模糊，而是克制地只明确今天的真实行为，拒绝猜测明天”。
8. **Executable Specifications and AI & 章末小结** [PDF pp. 80–81 / 书 pp. 63–64]
   总结可执行规约在 AI 时代作为“边界”的决定性作用——把 AI 从“爱猜的协作者”变成“有边界的执行伙伴”（bounded execution partner），并引出第 5 章（可执行规约如何直接驱动代码）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **可执行规约是契约，不是代码** [PDF p. 64 / 书 p. 47]
   - 原话：`"Executable specifications are contracts, not code."`
   - 要点：它以足够精确的方式描述可观察的系统行为，让实现和验证无需猜测；它服务于开发者、测试者、业务干系人与 AI 工具四方共同对齐。
2. **模糊不会消失，只会高成本地向下游转移** [PDF p. 64 / 书 p. 47]
   - 原话：`"ambiguity does not disappear, it moves downstream into code reviews, failed tests, production defects, and long clarification meetings."`
   - 要点：清晰度必须在编码之前建立；“可读（readable）”不等于“可执行（executable）”，规约必须精确到能驱动行动，而不只是读起来顺口 [PDF pp. 64–65 / 书 pp. 47–48]。
3. **“可执行”不要求形式化符号，纯 Markdown 往往已足够** [PDF p. 65 / 书 p. 48]
   - 原话：`"Executable does not mean formal notation, generated code, or machine-only syntax. ... In many projects, plain Markdown is enough."`
   - 要点：可执行的本质是“无需隐藏解释即可实现、测试与评审”。
4. **判断用例是否可执行的“三项简易测试”** [PDF p. 65 / 书 p. 48]
   - ① 两个人读完后脑中浮现不同结果 → 尚不可执行；
   - ② 测试人员无法从中直接推导出验收标准 → 尚不可执行；
   - ③ AI 工具必须自行发明缺失规则才能生成代码 → 尚不可执行。
5. **好规约消除假设，而非依赖假设** [PDF p. 66 / 书 p. 49]
   - 原话：`"a good specification removes assumptions instead of depending on them."`
   - 要点：通过前置条件、主流程、备选流与保证的结果，把隐含决策显性化。
6. **核心纪律：只写外部可观察行为，不写内部实现细节** [PDF pp. 66–67 / 书 pp. 49–50]
   - 原话：`"Specifications protect that stability by describing what the system does, not how it does it."`
   - 实用检验标准（Litmus Test）：`"if a statement cannot be verified by observing the system from the outside, it probably does not belong in the use case."`（如果某条陈述无法从系统外部观察验证，它大概率就不该出现在用例中）[PDF p. 67 / 书 p. 50]。
   - 原因：内部实现（框架、组件、仓储、消息总线、事务）不稳定，会在长期演进中被重构、重新生成、模块化或迁移，但外部契约应当跨演进保持稳定。
7. **模糊性是 SDD 最大风险；AI 不创造模糊，但会放大模糊** [PDF p. 68 / 书 p. 51]
   - 原话：`"Ambiguity is the biggest risk in spec-driven development. AI does not create ambiguity, but it amplifies it"`
   - 警告：当规约含糊时，AI 依然会产出“看起来工整、合理、结构良好”的代码，但那是基于 AI 自行揣测而非真实意图。
8. **高危模糊词清单（红旗词）与“具体胜于抽象”原则** [PDF p. 68 / 书 p. 51]
   - 红旗词：`"normally"`（通常）、`"quickly"`（快速）、`"usually"`（一般）、`"if possible"`（如果可能）、`"as needed"`（按需），有时甚至包括 `"should"`（应该）。这些词都在掩盖尚未作出的决策。
   - 原话：`"Specificity is what makes a specification strong, not abstraction."`（让规约强大的不是抽象，而是具体）。
9. **一句一规则原则（One Rule per Statement）** [PDF p. 70 / 书 p. 53]
   - 要点：包含 `"and"` 或 `"or"` 的句子往往把多个独立决策揉在一起（失败原因不同、提示不同、测试用例不同）。拆成小而显式的原子语句，不仅提升可读性与可测性，更在长期演进中带来**更小的 diff**，便于评审及同步到代码与测试。
10. **系统用例是 AI Unified Process 的中心契约** [PDF p. 71 / 书 p. 54]
    - 三者分工：需求解释 **why**（为何重要）；实体模型定义领域**共享语言**；系统用例定义系统**如何表现（how the system behaves）**以达成目标，因此居于流程核心，且能让不同角色无需用代码思维即可沟通。
11. **用例各部件的核心写作定律与常见误区** [PDF pp. 71–76 / 书 pp. 54–59]
    - **目标（Goal）定律**：写**成功结果（outcome）**而不是写**动作（action）**，例如 `"Assign a task to another active user"` 优于 `"Assign task"` [PDF pp. 71–72 / 书 pp. 54–55]。
    - **前置条件（Precondition）定律**：只回答一个问题——`"what must already be true before the first step of the described interaction can happen?"`（在所述交互第一步发生之前，哪些事必须已经为真？）。两大误用：① 彻底漏写造成隐藏假设；② 把常规输入校验塞进前置条件导致主流程残缺 [PDF p. 72 / 书 p. 55]。
    - **主成功场景定律**：必须是按序、外部可见、主动语态、每步一行为、且“参与者动作 ↔ 系统响应”交替推进的序列；结尾必须呈现用户可见的结果，而非只停留在数据库状态里的被动语态 [PDF pp. 72–74 / 书 pp. 55–57]。
    - **备选流（Alternative Flow）定律**：备选流是**有意义的业务偏离**而非随机边缘情况，必须用精确的**主流程步骤编号**锚定触发点；**严禁混同业务备选流（如用户未激活、无权限、任务已完成）与技术故障（如数据库宕机、网络超时）** [PDF pp. 74–75 / 书 pp. 57–58]。
    - **后置条件（Postcondition）定律**：必须同时给出**成功终态**与**失败保证态（不变性）**；测试不能只检查消息提示，还要验证终态是否符合后置条件。诊断信号：`"If postconditions feel hard to write, that usually signals that the use case is still underspecified."`（如果后置条件很难写，通常说明该用例仍未规约充分）[PDF pp. 75–76 / 书 pp. 58–59]。
    - **业务规则（Business Rule）定律**：绝不能把关键约束埋在长段落文字深处（人类和 AI 都极易漏看）。评审检验问题：`"if this rule matters, can I point to it directly? If not, it needs to become an explicit rule."`（如果这条规则重要，我能直接指向它吗？不能就必须提取为带编号的显式规则）[PDF p. 76 / 书 p. 59]。
12. **验收标准是“派生”出来的，不是“另行发明”的** [PDF p. 77 / 书 p. 60]
    - 要点：主成功场景 → 正常路径标准；备选流 → 场景特定标准；业务规则 → 规则级断言；后置条件 → 终态核验。通过设计上的结构绑定，防止需求、验收标准与测试在演进中各自漂移。
13. **刚好够用的规约（Just Enough Specification），拒绝前期大设计（BDUF）** [PDF pp. 77–79 / 书 pp. 60–62]
    - 原话：`"a specification should be precise enough for the next correct step, but no larger than necessary."`
    - 澄清：`"Just enough does not mean vague. It means disciplined: being explicit about today’s behavior and refusing to speculate about tomorrow’s."`（刚好够用不等于模糊，而是有纪律：对今天的行为极其明确，对明天的变化拒绝猜测）[PDF p. 79 / 书 p. 62]。
    - 就绪信号：看团队能否直接推导出验收标准；不能就回头细化规约，而不要开始盲猜。
14. **AI 时代的实践范式转变：从“让 AI 发明行为”到“让 AI 实现已定义行为”** [PDF p. 80 / 书 p. 63]
    - 原话：`"AI is strong at transformation ... But it struggles with missing intent."` / `"instead of asking AI to invent behavior, you ask it to implement clearly defined behavior. That turns AI from a guessing collaborator into a bounded execution partner."`
    - 三大收益：① 消除歧义从而降低幻觉；② 所有生成制品源自同一契约从而提升一致性；③ 人类可对照稳定行为参考来评审代码与测试。

---

### 3. 书里给的具体做法、步骤与案例

全章统一采用**“任务管理系统中的任务分配（Assign Task）”**作为贯穿案例，通过多轮“弱稿 vs 强稿”的正反对比展示具体写法：

#### 案例 1：从一句话模糊描述到初步可执行规约 [PDF pp. 66, 68–70 / 书 pp. 49, 51–53]
- **反例 A（最简模糊句）** [PDF p. 66 / 书 p. 49]：`"The system assigns a task to a user."`
  - 暴露 4 组未决问题：谁有权分配/能否改派？目标用户必须活跃吗？任务不存在怎么办？成功保证什么、失败保持什么不变？
- **反例 B（含 4 个模糊词的早期草稿）** [PDF p. 68 / 书 p. 51]：
  `"The system should normally allow a user to assign a task to another user quickly, and handle invalid input appropriately."`
  - 逐项拆解 4 个隐藏决策：`normally` 何时不成立？`quickly` 多快？`another user` 指谁？`appropriately` 具体指什么可观察结果？
- **正例（完整可执行改写版）** [PDF pp. 68–69 / 书 pp. 51–52]：
  - **Precondition**：操作用户已认证且角色为 `Team Member`。
  - **Main flow**：(1) 用户选择状态为 `OPEN` 的任务；(2) 用户从活跃团队成员列表中选择目标用户；(3) 系统分配任务并将状态置为 `ASSIGNED`；(4) 系统显示确认消息并通知目标用户。
  - **Alternative flow A1（目标用户未激活）**：(1) 系统不分配任务；(2) 显示明确文案 `"The selected user is not active and cannot receive tasks."`
  - **Business rules**：`BR-012`（仅 `OPEN` 状态任务可分配）、`BR-013`（仅 `active == true` 的用户可被分配）。
  - **Linked NFR**：`NFR-001`（任务操作须在 1 秒内完成，用可度量指标取代 `"quickly"`）。
  - **Postconditions (success)**：任务状态为 `ASSIGNED`；任务关联目标用户；目标用户收到通知。

#### 案例 2：可观察行为 vs 内部实现对照清单 [PDF pp. 66–67 / 书 pp. 49–50]
- **应写（外部可观察）**：参与者选择任务 → 系统展示任务详情 → 参与者选择目标用户 → 系统确认分配。
- **不写（内部实现）**：打开数据库事务、调用仓储（repository）方法、内部发布消息、UI 框架刷新组件树。
- 配套图示：`Figure 4-2. Observable vs. Internal`（上方展示可观察行为，下方展示内部实现）。

#### 案例 3：“一句一规则”拆分示范 [PDF p. 70 / 书 p. 53]
- **反例（合并两条规则）**：`"The system validates the user and assigns the task."`
- **正例（拆为两步）**：
  1. `"The system validates that the selected target user is active."`
  2. `"The system assigns the task to the selected user."`
- **做法要点**：排查句中的 `and` / `or`，只要前后两部分可能因不同原因失败、触发不同提示或对应不同测试，就必须拆行。

#### 案例 4：弱主流程初稿的逐行解剖 vs 强主流程 + 锚定备选流 [PDF pp. 73–76 / 书 pp. 56–59]
- **反例（5 步弱主流程）** [PDF p. 73 / 书 p. 56]：
  1. 用户打开分配界面。
  2. 系统处理请求并加载必要数据。→ *批判*：“处理请求”不可外部观察，测试无法断言 [PDF p. 74 / 书 p. 57]。
  3. 用户挑一个人并提交表单。→ *批判*：“挑一个人”隐藏了谁可选、未激活用户是否显示等决策。
  4. 系统校验输入、检查权限、应用业务规则并更新数据库。→ *批判*：把 4 个独立关注点揉进一步，变更时不知改哪，且**备选流/异常流无法引用精确步骤号**。
  5. 任务分配成功。→ *批判*：被动语态，只说数据库成了，没说用户如何感知（无确认、无可见状态变化、无通知）。
- **正例（6 步交替节奏主流程 + 精确锚定备选流 + 双向后置条件 + 编号规则）** [PDF pp. 73, 75–76 / 书 pp. 56, 58–59]：
  - 主流程 6 步清晰交替：参与者打开详情(1) → 系统展示详情与活跃用户列表(2) → 参与者选人(3) → 系统校验目标用户活跃(4) → 系统执行分配(5) → 系统确认分配(6)。
  - 备选流 `A1. Selected user is inactive`：以 `Trigger: At step 4, the selected user is inactive.` 精确挂钩第 4 步；流程明确通知、拒绝分配、无变更结束。
  - 后置条件：Success（任务已分配给所选活跃用户）+ Failure（任务分配状态保持不变）。
  - 独立业务规则：`BR-001`（仅活跃用户可接收任务）、`BR-002`（已完成任务不可改派）。

#### 案例 5：反对 BDUF——过度规约反例 vs “刚好够用”完整范本 `UC-001` [PDF pp. 77–79 / 书 pp. 60–62]
- **反例（过早塞入的 8 项未来猜测）** [PDF pp. 77–78 / 书 pp. 60–61]：支持分配给一人或多人、立即或定时分配、委派链（delegation chains）、临时分配过期、基于工作负载的分配建议、改派通知、审计导出、团队负责人与管理员权限模型。——作者指出这些未来或许有用，但若当前需求只是“把一个开放任务分配给另一个活跃用户”，它们全属过早猜测。
- **正例（刚好够用的 `UC-001: Assign Task` 完整模板）** [PDF pp. 78–79 / 书 pp. 61–62]：
  包含完整 7 块：Overview（ID / Name / Primary Actor / Goal）→ Preconditions（3 条）→ Main Success Scenario（6 步）→ Alternative Flows（`A1` 锚定 step 4，2 步）→ Postconditions（Success / Failure 各 1 条）→ Business Rules（2 条简明规则）。长度克制（不到一页半），无任何未来特性臆测，但已足以直接推导验收标准并驱动实现与测试。

#### 操作步骤汇总：从用例到自动化测试的四对一派生法 [PDF p. 77 / 书 p. 60]
1. Main Success Scenario → 派生 **Happy-Path 验收标准**；
2. Alternative Flows → 派生 **业务偏离场景标准**；
3. Business Rules → 派生 **规则级断言**；
4. Postconditions → 派生 **终态检查**；
5. 将上述验收标准直接编码为自动化测试，从而保证“规约—标准—测试”天然同源不漂移。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴

1. **「刚好够用的规约（Just Enough Specification），反对 BDUF」直击本项目最核心的架构失衡病灶**
   - 《无限原野》前期写了 35 卷 5.4 万行 `docs/统一底层设计/`、搭了 64 个 `server-plugin/rules/` 模块，但 `world/actions/core.json` 一度只落了 2 个动作（`act_choose_origin`、`act_wait`），留下大量 0 生产调用孤岛和 `E-ACT-WRITER-NOT-READY` 桩；这与书里 [PDF pp. 77–78 / 书 pp. 60–61] 批判的“第一个真实用例还没闭环，就先预设委派链、定时任务、审计导出、多层权限”的 BDUF 反模式如出一辙。
   - **借鉴落地**：围绕白石镇+5 村首片先收敛“今天就能真实玩起来的切片”，只把当前切片要落地的那一小组机制写精确，停止继续扩张未被真实游玩验证的远期设计文档（**首片优先可玩切片的边界取舍需「产品拍板」**）。
2. **「只测/只写外部可观察行为，不绑死内部实现」直击测试脆弱与假绿顽疾**
   - 本项目近 35 次合并有 17 次被迫改旧验收测试、甚至出现按 bug 误差反算断言的假绿，而 `tests/` 堆积了 700+ 文件 3 万行偏重内部细节的单测，真实端到端游玩测试（`tests/e2e/vertical-slice-smoke.test.mjs`）却极少。
   - **借鉴落地**：测试与切片契约应当站在 `server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot`）的外部边界，断言“外部可观察行为 + 终态后置条件”（世界状态演变、双分录账本守恒、世界内拒绝原因、`saveDigest` 确定性一致），而不是锁死 `server-plugin/rules/` 内部私有函数调用顺序或中间实现细节，这样内部重构优化（例如接入 `sim-tiers.mjs` 解决 10.5s/天慢推问题）才不会大面积震碎旧测试。
3. **「把 AI 从猜测协作者变为有边界的执行伙伴」直击多 AI 换班漂移痛点**
   - 本项目采用主会话统筹 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡的多会话协作，AI 极易在需求含糊处自行脑补、写浅模块或凑假绿。
   - **借鉴落地**：用书里的“三项可执行性测试”（两人理解是否一致、能否直接导出验收标准、AI 是否必须自己发明规则）以及“去模糊词、一句一规则、明写成功/失败后置条件”的写作纪律，去**直接提升单次派活任务描述本身的清晰度**（即修内容质量，而非加审批官僚层）。
4. **「失败后置条件（不变性保证）+ 业务备选流与技术故障分离」高度契合产品北极星**
   - 书里强调失败场景必须显式保证“状态不被破坏”并区分业务偏离与技术故障 [PDF pp. 75–76 / 书 pp. 58–59]，直接对应《无限原野》北极星：玩家做不到某事时返回**世界内原因**（业务备选流）而非“不支持”或静默吞错，同时借由 `server-plugin/kernel/transaction.mjs` 与 `server-plugin/rules/economy/ledger.mjs` 保证失败时钱物守恒、事务零污染。

#### 可复用

1. **复用轻量 Markdown 行为契约结构（Goal 结果化 + Preconditions + Main/Alt Flows + Success/Failure Postconditions）改造现有派活卡正文与切片验收说明**
   - 严格遵守**不新建目录体系、不新增审查层**的前提下，直接用纯 Markdown（[PDF p. 65 / 书 p. 48]）把现有任务卡中含糊的描述改写清楚。例如针对 `feat/s2-n1` 暴露的真实缺陷，可将其目标从模糊动作“修推进时间”改写为可观察结果：“在白石镇+5 村首片（754 人）已正确挂载 `world/` 全部食饮 `material` 与 `sim-tiers.mjs` 的前置条件下，连续推进 N 天后，无居民因缺物性定义异常渴死，双分录账本守恒，`saveDigest` 重放逐字节一致，且单日推进耗时满足既定阈值（具体耗时阈值与首片存活标准需 **「产品拍板」**）”。
2. **复用“四对一派生法”精简并重构 `tests/e2e/vertical-slice-smoke.test.mjs` 与脆弱旧测试**
   - 修删冗余/脆弱旧单测时，对照本章派生链保留四类高价值验证：
     - 正常游玩主路径 → 真实可玩切片 E2E（覆盖 `init` → 多类通用 `act` → 跨日推进 → `saveSlot`/`loadSlot` 重放）；
     - 业务偏离路径 → 条件不满足时返回世界内原因且无状态泄漏；
     - 通用规则不变量 → 规则层/原语层断言（如钱物守恒、维度/物性完整性）；
     - 终态后置条件 → 成功态与失败不变态断言。
3. **复用“前置条件 vs 流程内校验”的清晰划分来定位数据完整性问题**
   - 例如 `feat/s2-n1` 中 60+ 种食饮缺少 `material` 导致第 6 天全城渴死，本质上属于世界数据起跑线前提（Precondition）未成立却未被清晰界定，导致引擎在运行期默默失效。在修订 `world/ontology/dimensions/*.json` 与 `server-plugin/rules/load/` 装载流程时，明确区分“世界数据装载前必须成立的不变量”与“游玩动作执行时的世界内条件判定”。

#### 不适用/需警惕及理由

1. **【最高红线警惕】绝不可照搬本书“按单个用户意图编写独立用例并逐一实现”的 CRUD 范式——会直接撞穿亮圳「不准硬编码」永久红线**
   - **理由**：本章所有案例都基于传统企业 CRUD 应用（`UC-001: Assign Task`），一个功能对应一个固定界面、固定动作、固定校验与固定文案。而《无限原野》的目标是“世界上最自由的文字 RPG”，亮圳永久红线明确规定：**不得为某个意图单独写登记动作、单独加特例分支、单独写只在一种情况下成立的规则**。
   - **边界**：如果照搬本章给“吃燕麦粥”“喝井水”“卖柴”“买盐”分别写 `UC-001`、`UC-002`、`UC-003` 并交给 AI 生成特例代码，直接判不合格。本书方法在本项目中**只能用于描述通用原语/通用机制的外部行为契约**（如通用动作求值、物性满足/消耗机制、经济交易与账本转移机制、时间演化协议）以及**端到端真实游玩验收剧本**；具体物品、食物、配方与约束必须落在 `world/` 数据表与 `server-plugin/rules/` 通用规则层。
2. **【治理红线警惕】绝不可引入本书整套 AI Unified Process 文档制品链与追踪体系——会违背亮圳「只许删和修，不新增门禁或审查层」硬规矩**
   - **理由**：本章预设维护独立的 Requirements + Entity Model + System Use Cases + `BR-xxx` 编号表 + `NFR-xxx` 链接表 + Acceptance Criteria 派生追踪。但《无限原野》正饱受治理官僚化之苦（本体 1.4 万行 vs `tools/accept/` 曾高达 5.9 万行、`docs/统一底层设计/` 5.4 万行、`docs/审查/现行有效裁定.json` 126 条、67% 提交未碰游戏代码），且正在跑 `SLIM-1B` 瘦身清理（严禁干预）。
   - **边界**：绝不能因为读了本章就新建 `specs/use-cases/` 目录、`BR-xxx` 索引文件、用例格式静态检查器或新的卡头审查门禁。一切吸收都只能体现在**删减冗余文档/脆测试、把现有卡片与真实游玩测试写清楚**，只删和修，零新增门禁。
3. **【分层耦合警惕】不可照搬本书把 UI 交互步骤与自然语言提示文案写死进规约的做法**
   - **理由**：书里在 [PDF pp. 69, 73 / 书 pp. 52, 56] 把“打开详情页”“展示列表”“显示精确英文报错句 `The selected user is not active...`”写进了主/备选流。但《无限原野》坚持“规则引擎是唯一真相，LLM 只是可选的理解层与叙述层（叙述在结算后，不改变结算）”，且不开 AI 也能完整游玩，`client/` 只是 473 行极简 Web 前端。
   - **边界**：引擎层契约只应定义结构化的输入、世界状态变化与世界内原因码（数据语义），不能把前端布局（`client/layout.json`）或 LLM 文学叙述文本锁死为引擎规约，否则会重新制造脆弱断言（前端极简展示文案与叙述风格口径如要统一，属 **「产品拍板」**）。
4. **【领域范式差异】本书聚焦单次“参与者—系统”请求-响应交互，无法覆盖沙盒世界的跨日连续演化与多系统涌现**
   - **理由**：《无限原野》不仅有玩家单步 `act`，更有玩家不在场时 754 人（未来扩展至九省 31 郡百万级人口）持续运转的作息、气候（`time_env/`）、供需经济（`economy/`）、生命体征（`body/`）与分层模拟（`sim/sim-tiers.mjs`）。像“第 6 天全城渴死”这类涌现灾难不会出现在任何单步用例的“第 4 步校验”里。
   - **边界**：单步行为契约只能管好单次动作与原语不变量；跨日演化健康度必须靠**多日真实模拟冒烟 + 生态/经济宏观守恒不变量 + 真实游玩体感**补足（首片跨多少天、以哪些宏观生存与经济指标作为合格线，需 **「产品拍板」**）。

---

<!-- unit:u03 pages:82-115 -->

# 《Spec-Driven Development: From Specs to Code with AI Agents》精读笔记（u03：Chapter 5 & Chapter 6，PDF pp. 82–115）

> **文本提取与 OCR 完整性说明**：本单元原文对应 Apress Pocket Guide 完整版 PDF 第 82–115 页（书内页码 pp. 65–98）。整体正文高度完整可读，但 PDF 纯文本提取存在若干局部残缺/伪影，已在对应条款中如实标注（绝不臆造补全）：
> 1. 页脚反复出现抽取伪影（如 `Chapter 5 Specs d P c c`、`Chapter 6 Specs As T s s`）。
> 2. 5 张配图（`Figure 5-1`、`Figure 5-2`、`Figure 5-3`、`Figure 6-1`、`Figure 6-2`）仅保留图题，图内节点与箭头文字未在纯文本中提取出。
> 3. 两张表格与两段代码示例存在单元格/代码行截断：PDF p.88（书 p.71）用例映射表、PDF pp.95–96（书 pp.78–79）重生成与同步对比表、PDF pp.107–109（书 pp.90–92）`TaskServiceIT` 与 `TaskViewTest` 代码块、PDF p.110（书 p.93）Table 6-1。
> 4. 第 6 章部分小节标题在纯文本提取时缺失（PDF p.104 过渡段、PDF p.107 静态分析/单测/集成测小标题、PDF p.109 总结表前小标题、PDF p.115 `Key Takeaways` 标题）。

---

## Chapter 5: Specs Driving Code in Practice（PDF pp. 82–101 / 书 pp. 65–84）

### 1. 本章具体在讲什么

本章承接前几章介绍的 AI Unified Process 三大规格制品——需求（requirements）、实体模型（entity model）与系统用例（system use cases）——直接回答最现实的工程问题：**规格写好、评审并入库之后，日常开发究竟怎么靠它运转起来？**（`[PDF p.82 / 书 p.65]`）

作者以一个精简而真实的贯通案例 **`UC-012 Assign Task`（分配任务）** 为主线，完整演示了从“被动文档”转向“主动规格驱动开发”的执行模型，全章脉络依次展开为 13 个部分：
1. **被动规格 vs. 主动规格（From Passive Specs to Active Specs）**（`[PDF p.83 / 书 p.66]`）：指出如果写完用例又回到即兴提示词（ad hoc prompting），两周内代码与规格就会脱节；主动规格则是变更的控制点与实现起点。
2. **贯通案例 `UC-012 Assign Task` 全文展示**（`[PDF pp.83–85 / 书 pp.66–68]`）：给出包含 ID、参与者、目标、状态、关联需求、前置条件、主成功场景、替代流 A1、成功/失败后置条件与业务规则的完整用例，并强调它只描述可观察行为、不含任何数据库/UI 框架实现细节。
3. **写码前 AI 代理读取的上下文（What the Agent Reads Before Writing Code）**（`[PDF pp.85–86 / 书 pp.68–69]`）：代理不是只看单个用例，而是同时读取需求、实体模型、目标用例、项目指南文件（`CLAUDE.md`/`AGENTS.md`）以及现有源码与测试，构成“有界上下文（bounded context）”。
4. **首次实现用例与元素映射（Implementing the Use Case for the First Time & How Use Case Elements Map to Code）**（`[PDF pp.86–88 / 书 pp.69–71]`）：通过 `/implement UC-012` 触发实现，将用例的每一类结构（前置条件、主流程、替代流、后置条件、业务规则）直接映射到具体代码职责与评审对照点。
5. **项目指南文件作为可执行项目记忆（Guideline Files As Project Memory）**（`[PDF p.89 / 书 p.72]`）：说明跨项目通用架构约束如何放进根目录 `CLAUDE.md`/`AGENTS.md`，并强调必须保持简短。
6. **Skills 与 Plugins 实现可复用工作流与技术栈解耦（Skills and Plugins As Repeatable Workflows）**（`[PDF pp.90–91 / 书 pp.73–74]`）：区分通用方法论、可复用工作流（Skill）与栈绑定执行层（Plugin），确保规格寿命长于具体框架。
7. **MCP 服务器补齐实时技术准确度（MCP Servers for Technical Accuracy）**（`[PDF pp.91–92 / 书 pp.74–75]`）：解决 AI 训练数据过时导致的框架 API 幻觉，明确“规格 / 指南 / MCP”三者分工。
8. **版本控制作为安全网（Version Control As the Safety Net）**（`[PDF pp.92–93 / 书 pp.75–76]`）：规格、指南、代码与测试同库同分支、同 PR 评审，并给出严格的 5 步评审顺序（先审规格、后审代码）。
9. **需求变更后的代码同步（Synchronizing Code When a Use Case Changes & Regeneration vs. Synchronization）**（`[PDF pp.93–96 / 书 pp.76–79]`）：以“允许 Team Lead 把任务分配给非活跃用户”的业务演进为例，演示先改规格、再精准同步局部代码，并系统对比“同步（Synchronization）”与“重生成（Regeneration）”的适用场景。
10. **测试跟随同一用例（Tests Follow the Same Use Case）**（`[PDF pp.96–97 / 书 pp.79–80]`）：承前启后，说明测试并非独立发明，而是同一用例的验证视图，并展示规则变更前后的测试用例演变。
11. **规格与代码联合评审及人类不可替代的责任（Reviewing Specification and Code Together & Human Responsibility Does Not Disappear）**（`[PDF pp.97–98 / 书 pp.80–81]`）：给出 6 条具体评审问题，指出 AI 承担机械翻译，但人类始终对业务正确性与系统可维护性负责，且最关键决策前移到规格批准阶段。
12. **完整变更流与全章总结（A Complete Change Flow & Key Takeaways）**（`[PDF pp.99–101 / 书 pp.82–84]`）：用新用例工作流（`Figure 5-2`）和变更同步流（`Figure 5-3`）收束日常开发节律，并引出第 6 章“规格即测试”。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **规格只有改变开发方式才有价值，否则退化为被动文档** `[PDF p.82 / 书 p.65]`
   - 原话：*"A specification has value only if it changes how development happens. If a team writes good use cases but then returns to ad hoc prompting, the specification becomes passive documentation again."*
   - 要点：如果团队写完规格后仍按最新口头提示词让 AI 改代码，两周后代码与规格就会互相矛盾，没人知道哪个才是真相。
2. **主动规格是变更的控制点，指令从“模糊需求”变为“指向契约”** `[PDF p.83 / 书 p.66]`
   - 原话：*"The specification is not only a description. It is the control point for change."*
   - 要点：把开放式提示（*"Add validation to the task assignment form."*，迫使 AI 猜范围、术语和规则）替换为契约式指令（*"Implement UC-012."* / *"Synchronize the implementation with the updated UC-012."*）。
3. **用例只描述可观察行为，不包含实现细节，这是其保持稳定的前提** `[PDF p.85 / 书 p.68]`
   - 原话：*"The use case does not describe the database schema. It does not mention Vaadin components, service classes, SQL queries, or controller methods... The use case describes observable behavior. That is what makes it stable enough to drive code."*
   - 要点：将数据库表结构、UI 组件、服务类、SQL 排除在用例之外，用例才足够稳定地驱动代码。
4. **AI 代理必须在“有界上下文”中工作，而非孤立提示** `[PDF pp.85–86 / 书 pp.68–69]`
   - 原话：*"The agent therefore works from a bounded context, not from an isolated prompt."*
   - 要点：五类上下文各司其职——缺用例不知做什么行为，缺实体模型会术语分裂，缺指南文件会违背项目约定，缺现有代码与测试则生成物无法融入现有应用。
5. **改动的正当性在于“回溯到用例”，不多也不少** `[PDF p.87, p.97 / 书 p.70, p.80]`
   - 原话：*"Each change must trace back to the use case. If the generated code adds behavior that is not described in UC-012, that is a problem. If the generated code misses a business rule from UC-012, that is also a problem."* / *"The generated code should do what the use case says, no more and no less."*
   - 要点：评审关心的不是“改了哪些文件”，而是“为什么改”；AI 擅自加戏（未写入用例的行为）和漏掉业务规则同样不合格。
6. **评审从主观印象升级为逐节对照行为契约** `[PDF p.88, p.98 / 书 p.71, p.81]`
   - 原话：*"The review is no longer a general opinion about generated code. It is a comparison against the behavioral contract."* / *"Instead of asking whether the code 'looks good,' the reviewer asks whether the code fulfills the approved behavior."*
7. **指南文件是“可执行的项目记忆”，但必须保持简短** `[PDF p.89 / 书 p.72]`
   - 原话：*"Guideline files act as executable project memory."* / *"The file should stay short. If it becomes too large, the agent has to process too much information on every request. Long guideline files also become harder to review and maintain."*
   - 红旗警告：只放跨项目长期通用的规则；仅适用于单一工作流的规则应下沉到 Skill 或任务级指令，绝不要把全局 `CLAUDE.md`/`AGENTS.md` 写膨胀。指南文件入 Git、按重要架构变更同等评审。
8. **规格必须比框架和工具活得更久：方法论与技术栈分离** `[PDF pp.90–91 / 书 pp.73–74]`
   - 原话：*"This separation matters because specifications should outlive frameworks and tools."*
   - 要点：AI Unified Process 本身不绑定 Java/Vaadin/jOOQ/Spring Boot；Skill 沉淀可复用工作流，Plugin 绑定具体栈。换 UI 框架时只换插件，行为规格不变。
9. **规格、指南与 MCP 的铁三角分工** `[PDF pp.91–92 / 书 pp.74–75]`
   - 原话：
     - `Specification = what the system must do`（系统必须做什么）
     - `Guidelines = how this project is structured`（本项目如何组织）
     - `MCP = how the current technical API works`（当前版本技术 API 怎么写）
   - 警告：MCP 只用于查询最新框架文档、减少 API 幻觉，**绝不替代规格**，规格仍是行为唯一真相。
10. **所有制品同库存放，评审必须严守“先规格、后代码”顺序** `[PDF pp.92–93 / 书 pp.75–76]`
    - 原话：*"If the team reviews the code first, it may accidentally approve an implementation before agreeing on what the behavior should be."*
    - 要点：分支可弃置，让 AI 试错成本封顶；未经评审的内容不进主干。
11. **长期演进系统的默认动作是“同步”而非“重生成”** `[PDF pp.94–96 / 书 pp.77–79]`
    - 原话：*"In long-living systems, synchronization is usually the safer default. It protects existing design decisions and keeps diffs small."*
    - 红旗警告：AI 极快产出大量代码，若缺乏同步纪律，一个微小业务变更会演变成大面积重写，冲毁自定义重构、增大评审难度并导致意外漂移（accidental drift）。
12. **测试是同一契约的验证视图，而非独立发明** `[PDF pp.96–97, p.101 / 书 pp.79–80, p.84]`
    - 原话：*"Code is the implementation view of the use case. Tests are its verification view."*
13. **人类责任并未消失，只是关键决策前移到规格阶段** `[PDF pp.97–98 / 书 pp.80–81]`
    - 原话：*"AI helps with the mechanical translation from specification to code and tests... But the responsibility for meaning remains human."* / *"If the specification is wrong, AI will implement the wrong thing quickly. If the specification is clear, AI can help implement it consistently."*
    - 要点：歧义在编写和评审用例阶段修复成本最低；AI 写错了规格定义的东西只会错得更快。

---

### 3. 书里给的具体做法、步骤与案例

1. **标准用例模板（`UC-012 Assign Task` 实例）** `[PDF pp.84–85 / 书 pp.67–68]`
   - 字段结构：`Use Case ID`、`Use Case Name`、`Primary Actor`（User）、`Goal`、`Status`（Approved）、`Linked Requirements`（`FR-004` 功能需求、`NFR-002` 1 秒内完成的性能非功能需求、`C-001` Java+PostgreSQL 约束）、`Preconditions`（已认证、任务存在、任务处于 open 且未分配）、`Main Success Scenario`（7 步交互）、`Alternative Flow A1`（触发条件：目标用户非活跃；流程：拒绝、提示仅活跃用户可接任务、任务不变）、`Postconditions`（Success：绑定至所选活跃用户且状态为 `ASSIGNED`；Failure：任务不变）、`Business Rules`（`BR-012-1` 仅活跃用户可接任务、`BR-012-2` 已分配任务必须且只能有一个负责人）。
2. **仓库目录与上下文读取清单** `[PDF pp.85–86 / 书 pp.68–69]`
   - 标准单仓布局：`/docs/requirements.md`、`/docs/entity-model.md`、`/docs/use-cases/UC-012-assign-task.md`、`CLAUDE.md` 或 `AGENTS.md`、`src/main`、`src/test`。
3. **用例到实现元素的映射表** `[PDF pp.87–88 / 书 pp.70–71]`
   - 涉及 5 个实现面：Vaadin 视图、Application Service、jOOQ 查询、校验逻辑、主/替代流测试。
   - 元素映射表（注：PDF p.88 原文提取存在多处截断/错字，如实记录可见部分）：
     - `[原文截断为 "P"]`（语境指 Preconditions）→ 检查任务存在、处于开放状态且尚未分配；
     - `Main flow step 2` → 展示任务详情与活跃用户列表；
     - `Main flow step 5` → 校验所选用户为活跃状态；
     - `Main flow step 6` 及后续行 → `[原文抽取截断为残缺字母 A / A / A / R]`；
     - `Success postcondition` → 持久化负责人并将任务状态设为 `[原文截断为 "A IGNE"，对应 ASSIGNED]`；
     - `Failure postcondition` → 保持任务不变；
     - `BR` 两行 → `[原文抽取截断为 "BR / A" 与 "BR / E"]`。
4. **简短指南文件（`CLAUDE.md`/`AGENTS.md`）写法示范** `[PDF p.89 / 书 p.72]`
   - 仅 8 条全局硬规则：明确技术栈（Java/Spring Boot/Vaadin/jOOQ/PostgreSQL）、业务逻辑放 application services、Vaadin views 禁写 SQL 且保持薄层、用 jOOQ 访库、生成测试引用用例 ID、**同步用例时不重生成已有代码**、改动范围限定在请求的用例内。
5. **Skill 与 Stack Plugin 清单** `[PDF pp.90–91 / 书 pp.73–74]`
   - 通用 Skill 示例：需求扩写为系统用例、实现用例（如 `/implement UC-012`）、按实体模型变更生成 Flyway 迁移、由用例流派生 Karibu 测试、创建 Playwright E2E 测试。
   - 栈插件示例（Vaadin + jOOQ plugin）：从用例建 Vaadin view、按实体模型生 jOOQ 查询、按项目结构写 application service、生 Karibu 测试、生 Playwright 测试。
   - 配合 MCP 服务器按需拉取最新 Vaadin/jOOQ 文档（`[PDF pp.91–92 / 书 pp.74–75]`）。
6. **PR 的 5 步标准评审顺序** `[PDF pp.92–93 / 书 pp.75–76]`
   - PR 同含 `/docs/use-cases/UC-012-assign-task.md`、`src/main/...`、`src/test/...`。
   - 步骤：① 审规格 → ② 确认行为正确 → ③ 审实现 → ④ 核对代码是否匹配规格 → ⑤ 核对测试是否覆盖声明的流与规则。
7. **变更同步案例（UC-012 规则演进）与同步 vs. 重生成对照表** `[PDF pp.93–96 / 书 pp.76–79]`
   - 演进案例：业务允许 Team Lead 特殊情况下向非活跃用户分配任务。先修改并审批 UC-012：拆改 `BR-012-1`/`BR-012-2`，改写 `Alternative Flow A1`（非活跃且分配者非 Team Lead → 拒绝），新增 `Alternative Flow A2`（非活跃且分配者是 Team Lead → 允许并记录系 Team Lead 分配）。随后执行 `/implement UC-012`，代理对比新旧版用例，**只改受影响的 5 处**（校验逻辑、角色检查、UI 反馈消息、非活跃用户测试、按需审计日志），其余代码原封不动。
   - 重生成 vs. 同步决策表（`[PDF pp.95–96 / 书 pp.78–79]`，注：该表在 PDF 提取中多单元格截断，如实记录）：
     - 既有实现不存在的新用例（原文截断为 `N... existing implementation` / `G...` / `T... preserve`）→ 生成；
     - 既有用例的小幅行为变化（`Small behavior change in existing use case`）→ `Synchronize`（仅受影响处应改，原文 `O... should change`）；
     - 增改单一字段类变更（原文截断为 `E... one field`）→ `Synchronize`（保持其余稳定，原文 `E... stable`）；
     - 无需长期保留的原型场景（原文截断为 `P...` / `R...` / `Long-term preservation does not matter`）→ 重生成；
     - 既有代码已被人工修改（原文截断为 `E... modified`）→ `Synchronize`；
     - 重大架构重置（`Major architectural reset` / 原文 `R... care` / `T... not a normal change`）→ 谨慎重生成（属非常规变更）。
8. **UC-012 评审 6 问清单与完整工作流图** `[PDF pp.97–100 / 书 pp.80–83]`
   - 6 问：是否只分配开放且未分配任务？是否按当前规则拒绝非活跃用户？失败时是否保持任务不变？UI 反馈是否正确？测试是否覆盖主成功流与替代流？每项实质改动是否都能回溯到用例？
   - 附 3 张工作流图：`Figure 5-1. Workflow`（`[PDF p.87]`）、`Figure 5-2. Complete Workflow`（`[PDF p.99]`）、`Figure 5-3. Synchronization Workflow`（`[PDF p.100]`）（图内文字纯文本未提取）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **把“被动大文档”改造成“驱动可玩切片的主动规格”**：本项目 `docs/统一底层设计/` 写了 35 卷 5.4 万行先期设计，但 `world/actions/core.json` 一度只落地 2 个动作、`server-plugin/rules/` 存在大量 0 生产调用孤岛和 `E-ACT-WRITER-NOT-READY` 桩——正是作者批评的“被动文档与实现脱节”。可借鉴“主动规格”思想，把未来每个垂直可玩切片（例如“白石镇角色一天吃喝劳作交易并存档重放”）写成 1–2 页**只描述可观察世界行为与因果后置条件**的精简规格，再驱动 `server-plugin/rules/` 与 `world/` 数据表的修复和补全。（*具体首片白石镇到底包含哪几条核心可玩切片、边界在哪，需**「产品拍板」***）
  2. **“指南文件必须简短”直接对症治理瘦身**：书中强调 `CLAUDE.md`/`AGENTS.md` 必须短小精悍，否则 AI 每次请求都要消化过载噪音、规则互相打架。这直接支持把本项目多份互抄打架的规矩（`CLAUDE.md`、`docs/派活卡头规矩.md`、126 条 `docs/审查/现行有效裁定.json` 等）做**删减与合并**，只留真正全局不变的底线（如内核红线、不准硬编码、钱物守恒、确定性重放），将单次工作流细节从全局指令中清出。
  3. **坚持“同步（局部增量修复）”而非“重生成（大面积重写）”**：本项目多 AI 协作（主会话 + Sonnet/DeepSeek 写码 + 多工作树并行）最容易出现小改动引发大重写、抹掉确定性数学（`det-math.mjs`）或双分录账本（`economy/ledger.mjs`）既有设计的问题。把“优先最小增量同步、禁止无关重写”明确写入修卡/改码工作习惯，可大幅降低 diff 噪音与架构漂移。
  4. **单仓同 PR、先确认行为再审实现**：在白石镇 `feat/s2-n1` 修复（如补齐食饮 `material`、接入 `sim-tiers.mjs`）时，先确认“754 人多日推进后不渴死、单日耗时达标、账本与 `saveDigest` 守恒”的可观察后置条件，再按此对照代码 diff，避免主会话脱离实现手感或只看代码风格。

- **可复用**
  1. **用例的 5 段式行为契约结构（前置条件 / 主流程 / 替代与失败流 / 成功与失败后置条件 / 业务规则）**：可直接复用到《无限原野》垂直切片验收说明与 `tests/e2e/vertical-slice-smoke.test.mjs` 的场景定义中。例如描述“角色发起世界动作”失败时的后置条件：**必须给出世界内原因（不说“不支持”）、账本与实体状态不变、确定性 `saveDigest` 不受污染**。
  2. **“规格 / 指南 / 技术上下文”三层分离的上下文喂法**：派给写码 AI 的最小上下文可直接复用这一结构——目标切片规格（要达成的世界行为）+ 极简 `AGENTS.md`/`CLAUDE.md`（项目底线）+ 真实受影响源码（如 `server-plugin/rules/body/`、`world/ontology/dimensions/*.json`），删掉动辄塞几十份冗余文档的做法，减少长程会话遗忘与幻觉。
  3. **版本控制 + 丢弃坏分支的低成本试错机制**：继续复用多 worktree 分支隔离，AI 写偏直接丢弃重来，不靠堆叠补丁硬救。

- **不适用/需警惕及理由**
  1. **绝不可把“1 个用例 → 1 个专属服务方法/校验分支”照搬到《无限原野》，否则直接触犯亮圳“不准硬编码”永久红线**：书中案例是传统 CRUD 业务软件（`UC-012` 对应 `TaskService.assignTask`），天然是一个功能写一套专属方法；而《无限原野》是系统涌现式文字 RPG，如果给“吃燕麦粥”“卖柴”“买盐”各写一个 UC 再各补一条特例分支或登记动作，直接判不合格。本项目即便用规格驱动，规格也必须落在**一类世界规律或垂直切片**上，实现必须落在规则层/原语层（`server-plugin/rules/`）和数据表（`world/`），让同一类交互一起生效。
  2. **严守亮圳“只许删和修，不新增门禁或审查层”红线，绝不新增审批流程或派活新规**：书中强调 PR 必须走一套 5 步规格审批流程、引入专门的 `/implement` Skill 与插件体系；但本项目当前痛点恰恰是治理代码（`tools/accept/` 曾 5.9 万行）远大于游戏本体（1.4 万行）、67% 提交未碰游戏代码，且 `SLIM-1B` 正在瘦身。**绝不能借“Spec-Driven”之名在 `tools/dispatch/` 或 `tools/accept/` 里新增“先查规格再放行”的门禁、新目录审查器或新派活卡模板**，也绝不干预 `SLIM-1B`。
  3. **MCP 查外部框架 API 文档对本项目边际价值有限**：本项目引擎内核（`server-plugin/kernel/`）与规则层是纯 JS/ESM 自研零外部重框架（前端 `client/` 也仅 473 行极简代码），真正容易出幻觉的不是外部框架 API，而是内部 `world/` 维度定义与 `rules/` 公共原语契约——应直接读仓内真实代码与数据表，而非引入新的外部工具链。

---

## Chapter 6: Specs As Tests（PDF pp. 102–115 / 书 pp. 85–98）

### 1. 本章具体在讲什么

本章把第 5 章的原则延伸到验证侧，核心命题是：**在 AI Unified Process 中，测试既不是独立于开发的附带活动，也不是后期才补的质量门禁（late-phase quality gate），而是与代码同源的、同一系统用例的“验证视图（verification view）”**（`[PDF p.102 / 书 p.85]`）。全文按 8 个逻辑板块层层推进：
1. **AI 时代为何测试反而更重要（Why Testing Matters Even More in the AI Era）**（`[PDF pp.102–103 / 书 pp.85–86]`）：AI 让写码与重构极快、极便宜，同时也等比例放大错误与静默回归的破坏力；测试是平衡加速度的必要护栏。
2. **从规格到可执行护栏与“测试防火墙”（From Specification to Executable Guardrail）**（`[PDF pp.103–105 / 书 pp.86–88]`）：说明用例中的 6 类元素如何逐一派生测试，形成保护既有行为的 Test Firewall（`Figure 6-1`），并点出最核心的设计原则——**测试必须保护可观察行为，而不是内部实现结构**，只有这样重构和增量同步才可持续。
3. **测试分层策略：测试奖杯（Test Layers and Strategy: The Test Trophy）**（`[PDF pp.105–110 / 书 pp.88–93]`）：对比传统测试金字塔（Test Pyramid），推崇 Kent C. Dodds 的**测试奖杯（Test Trophy，`Figure 6-2`）**，以宽大的集成测试/无浏览器全流程测试为中坚；详述静态分析、单元测试、集成测试（Spring Boot + Testcontainers）、Vaadin 双路径 E2E（Browserless Testing vs. Playwright）五个层级，并用 `Table 6-1` 汇总对比。
4. **TDD 在规格驱动开发中的定位（Where Test-Driven Development Fits）**（`[PDF pp.110–111 / 书 pp.93–94]`）：明确 TDD 不再是顶层组织原则，而是规格之下的**局部设计技术**——非常适合纯业务逻辑、应用服务与 API，但与 UI 层天然错配（UI 应先规格、再实现、后补测）。
5. **AI 辅助测试生成工作流与“三问评审法”（Test Generation Workflow with AI）**（`[PDF pp.111–112 / 书 pp.94–95]`）：展示如何让 AI 从用例派生服务端集成测试与 `/browserless-test` UI 测试骨架，并给出极为硬核的 3 步人类验收法，包括**故意破坏实现以验证测试真的会挂**。
6. **将覆盖率重新定义为“规格完备度”（Coverage As Specification Completeness）**（`[PDF pp.112–113 / 书 pp.95–96]`）：批判单纯看代码行覆盖率的局限，提出按用例流与业务规则衡量覆盖，并通过类名与 `@UseCase` 注解建立机器可读的可追溯性。
7. **用例演进时测试护栏如何激活（When Use Cases Change）**（`[PDF pp.113–114 / 书 pp.96–97]`）：再次回到分配任务规则变更（此处角色示例为 administrators 允许分配给非活跃用户），展示同步后其他用例测试如何精准捕获越权放宽、隐式依赖冲突和 UI 反馈不一致。
8. **AI 能写测试但不能验证测试意图 & 全章总结（AI Generates Tests but Cannot Validate Them & Summary）**（`[PDF pp.114–115 / 书 pp.97–98]`）：警示 AI 生成的测试可能“看似合理却断言错误”，强调人类对业务正确性的最终把关，并预告第 7 章的工具链与市场生态。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **测试是行为契约的验证视图，不是后期质量门禁** `[PDF p.102 / 书 p.85]`
   - 原话：*"In the AI Unified Process, tests are not a separate activity or a late-phase quality gate. They are another projection of the same behavioral contract. If code is the implementation view of a system use case, tests are its verification view."*
2. **AI 加速产出也放大失误，测试承担三大不可替代角色** `[PDF pp.102–103 / 书 pp.85–86]`
   - 原话：*"That speed is useful, but it also amplifies the cost of mistakes. Without strong tests, rapid generation becomes fragile."*
   - 三大角色：① 验证实现符合当前规格；② 捕获其他用例变更造成的意外副作用；③ 防止规格与真实软件漂移。
3. **测试是从规格“派生”而非独立“发明”，并构成测试防火墙** `[PDF pp.103–104 / 书 pp.86–87]`
   - 原话：*"Tests are not invented alongside specifications, they are derived from them."* / *"Once implemented, these tests form a firewall around the behavior they cover."*
   - 要点：改 UC-012 时，其余 9 个用例的派生测试构成结构性保护——一旦波及 UC-007 立刻报错，这不是碰巧安全，而是架构属性。
4. **核心定律：测试保护可观察行为，绝不绑定内部实现结构** `[PDF pp.104–105 / 书 pp.87–88]`
   - 原话：*"The key property of spec-driven tests is that they protect observable behavior, not internal structure... If tests are tied to implementation details, every refactoring becomes painful because you have to rewrite the tests alongside the code."*
   - 要点：正因为有不脆的回归保护，团队才敢做增量“同步”；没有它，每次改动都不敢信任局部修改，只能被迫反复重生成。
5. **现代业务应用的正确模型是“测试奖杯（Test Trophy）”，而非“测试金字塔”** `[PDF pp.105–106 / 书 pp.88–89]`
   - 原话：*"The trophy... puts integration tests at the center, because they give the best return: they test real behavior with real infrastructure, without the cost of a browser... The wide middle is intentional."*
   - 要点：绝大多数有价值的行为发生在服务与真实基础设施协作中，而非孤立纯函数或脆弱浏览器里；集成测试 + 无浏览器全流程测试构成性价比最高的宽中层。
6. **测试层级按“用例”决定，而非按“单个测试”反复纠结** `[PDF p.106, p.109 / 书 p.89, p.92]`
   - 原话：*"The specification tells you which case applies. You do not need to think about it per test; you need to think about it per use case."*
   - 规则：有 UI 的用例主测 Browserless Testing；无 UI 的用例（API/后台任务）主测 Integration Test；只有真正涉及渲染 HTML/CSS/键盘/文件下载等浏览器行为时，才选择性上 Playwright。
7. **TDD 是规格之下的局部设计技术，不可一刀切用于所有层级** `[PDF pp.110–111 / 书 pp.93–94]`
   - 原话：*"The point is not to apply TDD uniformly but to apply it where it fits the nature of what you are building."*
   - 边界：业务逻辑、应用服务、API 极适合 test-first；UI 层强行 TDD 只会写出随布局稳定而被迫重写的脆弱桩——这不是缺乏纪律，而是技法与层级错配。
8. **检验一条测试是否真有效的黄金动作：故意破坏实现看测试是否失败** `[PDF p.112 / 书 p.95]`
   - 原话：*"Question three requires running the test against a deliberately broken implementation. If removing a validation check does not make the test fail, the test is not guarding that rule."*
   - 警告：规格变更时，规则措辞的微小改动可能产出结构几乎相同却断言错误的测试，因此**所有被修改的测试方法必须和新增测试一样重跑三问评审**。
9. **规格覆盖率高于代码行覆盖率** `[PDF pp.112–113 / 书 pp.95–96]`
   - 原话：*"An uncovered line of code may be acceptable. An uncovered business rule is a gap in the system’s protection."*
   - 要点：显式把用例 ID 与场景写进测试类名和注解，使覆盖缺口不仅对人可见，也能让 AI 在规格层面推理缺失。
10. **AI 能写测试，但绝不能验证业务意图** `[PDF p.114 / 书 p.97]`
    - 原话：*"What AI cannot do is judge whether a generated test reflects the intended behavior. A test may look plausible while still asserting the wrong postcondition, encoding a misunderstood business rule, or verifying something no stakeholder actually wanted."*
    - 要点：AI 提速机械工作，人类评审守住正确性。

---

### 3. 书里给的具体做法、步骤与案例

1. **用例要素到测试的直接派生规则** `[PDF p.103 / 书 p.86]`
   - `Preconditions` → 测试前置准备（setup）；
   - `Main success scenario` → 主正向测试（primary positive test）；
   - `Alternative flows` → 各自独立场景测试；
   - `Exception flows` → 负向测试（negative tests）；
   - `Postconditions` → 显式断言（guarantees/assertions）；
   - `Business rules` → 显式业务规则断言。
2. **测试奖杯五层架构与 `Table 6-1` 落地选型** `[PDF pp.107–110 / 书 pp.90–93]`
   - **第 1 层 Static analysis（静态分析）**：SonarQube、Checkstyle、FindBugs、NullAway、**ArchUnit**（例：强制校验 service 不依赖 web 层、仅 repository 访问数据库）；特点：瞬间完成、无浏览器、规则范围覆盖代码规约（`Table 6-1` Quantity 列文本提取截断为 `A`）。
   - **第 2 层 Unit tests（单元测试）**：测无基础设施依赖的纯业务规则（如“任务标题不得为空”“超 30% 折扣需经理审批”）；快、无浏览器、数量较多但非核心主层。
   - **第 3 层 Integration tests（集成测试，核心中层）**：JUnit 5 + `@SpringBootTest` + `@Transactional` + **Testcontainers** 启真实数据库，验证服务、仓储、事务与数据库约束协同；每个主成功流配 1 个基线集成测试 + 涉及库约束/校验的异常流测试。示例类 `TaskServiceIT`（注：PDF pp.107–108 代码体提取残缺，仅保留类头、`var task = taskService.assignTask(activeUserId, taskId);` 及空行）。
   - **第 4 层 Browserless Testing（无浏览器 UI 全流程测试，核心中层）**：针对 Vaadin 在服务端直接操作组件树，贯通 UI 到真实数据库，无需浏览器与显示环境，覆盖导航、表单校验、组件状态与完整用例流。示例类 `TaskViewTest extends BrowserlessTest`（注：PDF pp.108–109 代码体提取残缺，仅保留 `_get(Button.class, spec -> spec.withText("Assign"));` 与 `expectNotifications("User is not active");`）。
   - **第 5 层 Playwright（真实浏览器 E2E，顶部精选）**：慢、需浏览器、仅选择性用于 HTML 渲染、CSS 表现、键盘交互、文件下载等真正依赖浏览器环境的场景（`Table 6-1` 该行名称提取截断为 `P`）。
3. **分层决定是否使用 TDD 的具体操作顺序** `[PDF pp.110–111 / 书 pp.93–94]`
   - 业务逻辑 / 服务 / API：澄清更新用例 → 先写基于外部输入/输出/校验/错误码的失败测试（关联用例 ID）→ 最小实现变绿 → 重构。
   - UI 层：规格化可观察行为 → 实现 UI → 再补写 Browserless/Playwright 测试。
4. **AI 生成与评审测试的标准步骤（含“三问验收清单”）** `[PDF pp.111–112 / 书 pp.94–95]`
   - 服务端测试生成要求：给 AI 提供用例，要求生成 JUnit 5 + Spring Boot + Testcontainers 测试；每个流/规则一个测试方法；方法名体现所测流或规则；注解标注用例 ID；只断言后置条件，不测内部实现细节。
   - UI 测试生成命令：调用 AI Unified Process marketplace 的 `/browserless-test`（输入用例 + 目标 View 类）生成符合既有风格的无浏览器测试骨架。
   - 人类接纳前的**必查三问**（新增与修改的测试均适用）：
     1. 断言是否精确匹配用例中的后置条件？（*Does the assertion match the postcondition in the use case?*）
     2. 前置准备是否只反映了用例声明的前置条件？（*Does the setup reflect only the stated preconditions?*）
     3. 违反业务规则时测试是否**真的会失败**？（*Does the test really fail when the rule is violated?* ——实操要求：临时删掉校验或故意写坏实现跑一遍测试，不挂则判定测试无效。）
   - 用例变更同步测试步骤：把**用例 diff + 现有测试类**一并传给 AI，由 AI 提议增改，再对每一处改动逐一跑完三问。
5. **规格级可追溯性编码示范** `[PDF p.113 / 书 p.96]`
   - 测试类命名含用例 ID 与名称：`UC002CreateFormTest`。
   - 测试方法结合结构化注解与语义命名：
     ```java
     @Test
     @UseCase(id = "UC-02", scenario = "A1")
     void create_form_without_title_shows_validation_error() { ... }
     ```
6. **变更回归护栏实战案例** `[PDF pp.113–114 / 书 pp.96–97]`
   - 业务从“仅活跃用户可接任务”放宽为“管理员（administrators）可在特殊情况下分配给非活跃用户”。更新规格并同步后，既有测试防火墙立即捕获三类真实回归：① 误把权限放宽给所有普通用户 → 业务规则测试挂；② 其他用例隐式依赖旧限制 → 对应其他用例测试挂；③ UI 反馈文案与新流程不一致 → UI 测试挂。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“测可观察世界行为，而非测内部实现细节”直治《无限原野》测试脆弱顽疾**：本项目 `tests/` 多达 700+ 文件 3 万行，近 35 次合并有 17 次被迫改旧测试，根源正是大量单测把内部结构/中间字段/具体实现误差写死。应借鉴本章核心原则：**清理/改造绑定内部结构的脆弱测试**，转向测引擎入口（`server-plugin/index.mjs` 的 `init`/`act`/`saveSlot`/`loadSlot`）的可观察世界后果——钱物双分录守恒、因果来源事件、实体存活与状态变化、`saveDigest` 确定性重放——让内部重构 `server-plugin/rules/` 不再动辄碎掉一片旧测。
  2. **用“测试奖杯”思路重构《无限原野》测试重心**：本项目当前呈现严重的“底盘极重、中层与顶层失衡”——3 万行细碎单测 + 云上 50–90 分钟全量回归，却仅有极少 E2E（`tests/e2e/vertical-slice-smoke.test.mjs`），以至于 754 人第 6 天全城渴死这种致命可玩性缺陷长期漏过单测。借鉴测试奖杯的“宽中层”思想，把测试重心移向**无浏览器、跑真实 `world/` 数据表 + 真实规则引擎内核的集成/无头可玩流程测试**（相当于本项目的“Browserless Full Flow”：直接经由 `server-plugin/index.mjs` 或本地 `tools/host/serve.mjs` 跑通完整多日切片，比启浏览器快得多，却测的是真世界、真数据、真规则），把真实浏览器测试仅留给 `client/` 极简界面的渲染/交互关键路径。
  3. **用“三问验收法（尤其第 3 问：故意破坏实现看测试是否真挂）”根治“假绿测试”**：本项目曾出现按 bug 误差反算断言的假绿测试，以及 AI 凑测试过关的现象。作者提出的“AI 能写测试但不能验证业务意图 + 删掉规则/故意制造 bug 验证测试必挂”是一剂特效药：以后修测试或删改假绿测试时，直接把“把 bug 放回去它必须立刻红”作为人工（或主会话）抽查直觉，专治自欺欺人的断言。
  4. **用“规格完备度”替代盲目堆测试数量**：本项目核心游戏规则只有 1.4 万行却背了 3 万行测试与 5.9 万行验收脚本。判断测试够不够，不看跑了多少个文件，而看**北极星产品原则与核心世界不变量**（双分录守恒、确定性 `saveDigest`、不开 AI 完整可玩、失败给世界内原因、754 人多日正常运转不异常团灭）是否每一条都被真实集成测试稳稳兜住。（*哪些核心玩家旅程属于首片必须 100% 兜住的“规格覆盖基线”，需**「产品拍板」***）

- **可复用**
  1. **“无浏览器全流程测试”模式完美契合《无限原野》引擎架构**：《无限原野》天然践行“规则引擎是唯一真相、不开 AI 也能完整游玩”，且 `server-plugin/index.mjs` 已经是纯无头 JS 入口，不需要启浏览器就能在毫秒/秒级跑完从 `init` → 多步 `act` → 多日调度 → `saveSlot`/`loadSlot` 重放的完整链路。这正是书中 Browserless Testing 追求的“E2E 覆盖度 + 集成测试速度”，可直接复用该模式把 `tests/e2e/vertical-slice-smoke.test.mjs` 扩成少数几条高含金量的真实世界切片测试，替换掉大量重复脆测。
  2. **分层 TDD 策略可直接复用**：
     - 对 `server-plugin/kernel/`（确定性数学、事务、表达式求值 `rx.mjs`）和 `server-plugin/rules/economy/ledger.mjs`（双分录账本）等确定性纯逻辑/核心不变量，适合 test-first；
     - 对 `client/`（473 行极简 Web 前端）布局与交互，遵循作者建议**绝不强行前端 TDD**，先定可观察交互行为 → 实现界面 → 真实游玩验收后再补极少量关键烟测。
  3. **用例要素 → 场景断言映射法**：写切片集成测试时，直接按“世界初始前提（Preconditions）→ 玩家/世界动作序列（Main/Alt/Exception）→ 世界状态、账本守恒、失败原因与 `saveDigest`（Postconditions）”结构组织，一眼能看出测的是真实玩法还是内部实现。

- **不适用/需警惕及理由**
  1. **严禁引入书中推崇的静态分析架构门禁层（ArchUnit / SonarQube / Checkstyle 等新检查工具）**：书中把静态分析门禁放在 Test Trophy 底座，但在《无限原野》里，`tools/accept/` 的 5.9 万行 `detectors/*.mjs` 与 `scanclasses.json` 已经演变成沉重官僚层，甚至出现把违规代码搬进豁免文件（如 `handles.mjs` 中文正则）绕过门禁的逆向激励。严守亮圳红线：**只许删和修，不新增门禁或审查层**，也绝不干扰正在推进的 `SLIM-1B` 瘦身清理；现有冗余静态检测器该删就删，绝不再加任何新的静态架构门禁。
  2. **不适合引入 `@UseCase` 强制注解体系或新的规格覆盖率统计工具**：为给 700+ 测试文件打标再造一套“规格覆盖率扫描器/报告器”，本质上又是在治理代码上叠床架屋、违背“只许删和修”。在《无限原野》中，用清晰的测试文件名与少量直白可读的垂直切片 E2E 文件，加上**真实游玩验收**，就足够透明，无需新造追踪框架。
  3. **警惕“按每条具体玩法/物品各配一条测试 + 特例逻辑”导致变相硬编码**：若按 CRUD 思路为 60+ 种食饮或每种生活行为各写一套专属用例与特例验证，既会让测试数再次爆炸拖慢云上回归，又会诱导写码 AI 针对具体测试样例写特例分支。测试应覆盖**通用规则原语与数据驱动机制**（如随机抽样/全量遍历 `world/` 数据表校验食饮 `material` 完备性、统一走 `body/` 与 `sim-tiers.mjs` 演化不变量），从根上封死硬编码空间。
  4. **Testcontainers / 数据库容器层不适用**：《无限原野》采用内存态确定性引擎 + JSON/字节流存档（`kernel/storage.mjs`、`save.mjs`、`bytes.mjs`），无外部 PostgreSQL 数据库依赖；无需引入容器编排，保持本地纯 Node 秒级运行，直接解决过去云上全量耗时 50–90 分钟的慢反馈痛点。

---

<!-- unit:u04 pages:116-147 -->

# u04 逐页精读：Chapter 7 & Chapter 8（PDF pp. 116–147 / 书 pp. 99–131）

> **原文与提取质量说明**：本单元覆盖《Spec-Driven Development: From Specs to Code with AI Agents》（Simon Martinelli, Apress Pocket Guides, 2026）完整第 7 章与第 8 章，无缺页。但 PDF 文本抽取存在若干局部残缺/错字，下文均在对应位置如实注明、不做脑补：
> - 多处无编号次级标题（如“Amazon Kiro”“Core Plugin”“Stack Plugins”“MCP”“Prerequisites”“Summary”等）在 PDF 抽取中丢失；页眉/页脚被截断为 `Chapter 7  T S c` / `Chapter 8  Case S S Task M`。
> - Table 7-1（`PDF p.124 / 书 p.107`）和第 8 章 10 步 Git Tag 对照表（`PDF pp.129–130 / 书 pp.113–114`）单元格文字有明显抽取截断。
> - 第 8 章三处代码片段（`PDF pp.138–139` SQL、`PDF p.143` 无浏览器单测、`PDF p.144` Playwright E2E）部分代码行抽取丢失；Figure 8-1 与 Figure 8-2 为图片无正文抽取；原文存在少量拼写/排版笔误（如 `browerless`、`/playwright_-est` 等）。

---

## Chapter 7: Tools for Spec-Driven Development（PDF pp. 116–126 / 书 pp. 99–109）

### 1. 本章具体在讲什么

本章核心回应一个常见误解——“做规范驱动开发（SDD）必须买专用工具、上建模平台或绑定私有格式”，并系统梳理了当前 SDD 工具生态、作者自建的流程层实现以及面向未来的选型准则。全章按如下脉络展开：

1. **破除工具迷思与确立前提**（`PDF pp.116–117 / 书 pp.99–100`）：开篇指出文本编辑器 + Git + AI 智能体就足以践行 SDD；`Tools Are Optional, Discipline Is Not` 一节进一步说明，无论团队规模大小，纪律来自规范本身而非工具，工具只在团队扩张、AI 使用高频化且一致性开始崩坏时用来降低“持续守纪”的摩擦成本。
2. **行业转向与两个代表工具剖析**（`PDF pp.117–118 / 书 pp.100–101`）：`A Shift in the Industry` 指出 AI 研发工具正从早期代码补全转向结构化、可审查与流程纪律；随后分别介绍 **Amazon Kiro**（IDE 形态，三工件链）与 **GitHub Spec Kit**（非 IDE、CLI 工具链，五阶段生命周期），并比较它们与作者提出的 **AI Unified Process（AIUP）** 的定位差异与互补关系。
3. **AI Unified Process Marketplace 架构详解**（`PDF pp.119–122 / 书 pp.102–105`）：介绍作者因现有工具无法按实际工程需要封装“流程+技术栈指导”而构建的开源示例仓库；依次拆解其核心架构决策——`Core vs. Stack Plugins`（方法论与技术栈执行解耦）、`Skills and Slash Commands`（可复用的结构化过程知识单元及其在 Claude Code 中的斜杠命令调用方式）、**MCP（Model Context Protocol）** 集成（补齐模型训练数据过时/幻觉导致的框架 API 猜测问题），并在 `The Marketplace As a Process Layer` 中将其定性为“不锁定 IDE/智能体/格式的流程层”。
4. **选型指南与横向对比**（`PDF pp.123–124 / 书 pp.106–107`）：`Choosing the Right Tool` 按团队规模、AI 并行度与流程强制需求给出分场景建议；`How the Tools Compare` 通过 Table 7-1 对比纯 Markdown、Kiro、Spec Kit 与 AIUP Marketplace，并单独补充表外关键维度——**采纳成本（adoption cost）**。
5. **面向未来工具的四项核心属性与全章收束**（`PDF pp.124–126 / 书 pp.107–109`）：`What to Expect from Future Tools` 指出 AI 工具生态迭代极快，与其押注具体赢家，不如用**开放工件格式、智能体独立性、可审查性、渐进式采纳**四项标尺筛选长期可维护的工具；结尾总结并引出第 8 章端到端 Task Manager 实战案例。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **SDD 不依赖专用工具，极简三件套即可运行** `[PDF p.116 / 书 p.99]`
   - 原话：*"There is a common misconception that spec-driven development requires a special tool, a modeling environment, or a proprietary platform. It does not. A text editor, Git, and an AI agent are enough."*
   - 要点：该方法之所以有效，是因为核心工件简单、可审查、可版本化，不需要自定义格式或额外私有平台。
2. **新工具的共同洞察：结构化工件优于模糊提示词** `[PDF p.116–117 / 书 p.99–100]`
   - 原话：*"AI is more reliable when it works from structured artifacts rather than vague prompts."* / *"AI should work from specifications, not invent behavior from loosely phrased prompts."*
   - 要点：行业已从早期的自动补全/代码生成，转向把结构、可审查性和流程纪律重新放到开发中心。
3. **工具可选，纪律不可选；工具的作用是辅助守纪而非取代方法** `[PDF p.117 / 书 p.100]`
   - 原话：*"Tools Are Optional, Discipline Is Not"* / *"Their job is not to replace the method. Their job is to make the method easier to follow consistently."*
   - 要点：单人开发者仅用 Markdown + AI 智能体即可实施 AIUP；当团队扩大、AI 使用变频繁、风格和规范质量开始出现不一致时，工具才产生价值。
4. **Kiro、Spec Kit 与 AIUP 的互补定位** `[PDF p.117–118 / 书 p.100–101]`
   - **Amazon Kiro**：以 `Requirements.md → Design.md → Tasks.md` 工作流为核心，属于专用 AI 编程环境；与 AIUP 兼容而非竞争——AIUP 的系统用例（system use cases）可作为可执行行为契约嵌入 Kiro 流程提供行为精确性。
   - **GitHub Spec Kit**：非 IDE，是以 `specify` CLI、`.specify` AI 项目记忆目录和斜杠命令构成的流程强制工具，显式规定 `Constitution → Specification → Planning → Tasks → Implementation` 生命周期，减少提示词混乱并防止跳过编码前思考。AIUP 侧重行为精确性与可追溯性，Spec Kit 侧重围绕明确生命周期的纪律编排。
5. **Skill 的定义：可复用、可移植的结构化过程知识单元** `[PDF p.119, p.121 / 书 p.102, p.104]`
   - 原话：*"A skill is a reusable structured capability that guides an AI agent through a defined task"* / *"These are not ad hoc prompts. They are direct invocations of structured skills."*
   - 要点：在 Claude Code 中斜杠命令只是 Skill 的调用形式，二者更多是概念区分而非操作区分；关键在于 AI 不是临场即兴发挥，而是按封装好的过程知识执行，且同一套过程知识可迁移至其他智能体环境。
6. **方法论与技术栈执行解耦（Core vs. Stack Plugins）** `[PDF p.119–121 / 书 p.102–104]`
   - 原话：*"A key architectural decision in the Marketplace is the separation between methodology and execution."*
   - 要点：核心插件（`aiup-core`）只操作 `/docs` 工件，对框架、数据库、UI 库一无所知，从而保证方法论稳定；技术栈插件作为扩展点将稳定流程接入具体技术生态，可无限新增技术栈而不改动 AIUP 本身。
7. **规范管“做什么”，MCP 管“在所选技术栈中怎么写对”** `[PDF p.121–122 / 书 p.104–105]`
   - 原话：*"Specifications define what the code should do. MCP helps the agent do it correctly in the chosen stack. Together they provide both behavioral guidance and technical grounding."*
   - 要点：模型训练数据存在截止日期、错误与 API 过时问题，容易写出看似合理实则编译失败、调弃用方法或瞎猜 API 的代码；MCP（Model Context Protocol）在实现阶段按需提供权威外部技术知识（框架文档、DSL 参考、测试模式、API schema、公司内部编码规范与架构指南）。
8. **流程层定位：不锁 IDE、不锁智能体、不锁格式** `[PDF p.122 / 书 p.105]`
   - 原话：*"Traditional tools try to become the primary place where work happens. The AI Unified Process Marketplace takes a different role... That is why it is better understood as a process layer rather than as another development tool."*
   - 要点：可独立使用，也可叠加在 Kiro 或 Spec Kit 之上，标准化 AI 智能体与规范之间的交互方式。
9. **最小必要起步原则与采纳成本意识** `[PDF p.123–124 / 书 p.106–107]`
   - 原话：*"Start with the least you need, and add tooling when you feel the pain that the tool solves."*
   - 要点：所有四种方案都共用纯 Markdown 工件格式，但采纳成本差异显著：纯 Markdown 只需纪律；Kiro 需更换 IDE；Spec Kit 需学 CLI 与新生命周期；Marketplace 需装插件并理解 Skill 模型。单人或刚起步的小团队只需 Git 里的 Markdown + `CLAUDE.md`/`AGENTS.md` + AI 智能体即可。
10. **评判未来 SDD 工具的四项持久属性（区分长期可维护与仅适合演示）** `[PDF p.124–125 / 书 p.107–108]`
    - **开放工件格式（Open artifact formats）**：拒绝私有格式锁定，Git 中的纯 Markdown 保证脱离任何工具仍可读、可版本化、可迁移。
    - **智能体独立性（Agent independence）**：*"prefer those that treat the AI agent as a replaceable component, not as the product."*（将 AI 智能体视为可替换组件而非产品本身，规避模型更迭与定价变化风险）。
    - **可审查性（Reviewability）**：好工具让 AI 行为更可预测而非更隐蔽，每个重要决策都必须经过可审查工件。
    - **渐进式采纳（Incremental adoption）**：要求一次性全盘改造的工具不会落地；允许从单一环节（如仅从系统用例规范）起步就能获得大部分收益的工具才可行。

---

### 3. 书里给的具体做法、步骤与案例

1. **三类主流工具的具体运作方式**
   - **Amazon Kiro** `[PDF pp.117–118 / 书 pp.100–101]`：在专用 AI IDE 内维护纯 Markdown 三工件链——`Requirements.md`（意图与验收标准）→ `Design.md`（架构方向与决策）→ `Tasks.md`（AI 可执行步骤），让智能体沿确定链条推进而非笼统接需求。
   - **GitHub Spec Kit** `[PDF p.118 / 书 p.101]`：提供 `specify` CLI 工具、AI 面向项目记忆目录 `.specify` 以及强制顺序的斜杠命令，按 `Constitution → Specification → Planning → Tasks → Implementation` 五步产出版本化 Markdown 工件。
   - **AI Unified Process Marketplace（`https://github.com/AI-Unified-Process/marketplace`）** `[PDF pp.119–122 / 书 pp.102–105]`：
     - **核心插件 `aiup-core`**：提供 4 个与技术栈无关的规范技能（斜杠命令）：`requirements`、`entity-model`、`use-case-diagram`、`use-case-spec`，仅读写 `/docs`，维护需求约定、用例结构、追溯规则、ID 一致性与可观察行为约束。
     - **技术栈插件示例 `aiup-vaadin-jooq`**：提供 `flyway-migration`、`implement`、`browserless-test`、`playwright-test` 四个执行命令，调用示例为 `/use-case-spec UC-001`、`/implement UC-001`、`/browserless-test UC-001`（亦可为 React、.NET 等另建栈插件）。
     - **MCP 集成案例**：实现复杂查询时不让 AI 瞎猜 jOOQ DSL，而是查 jOOQ MCP Server；写无浏览器测试时不让 AI 杜撰方法，而是查 Vaadin MCP 源获取最新 API 与签名；同时接入 Vaadin 测试模式与 Playwright 自动化文档。
2. **Table 7-1 工具对比与按场景选型步骤** `[PDF pp.123–124 / 书 pp.106–107]`
   - *注：PDF 原文 `Table 7-1. Tool Comparison` 抽取严重残缺，表头保留为 `Option | Primary role | Integration style | Workflow enforcement`，四行文字分别残缺为 `P M ... team discipline`（对应正文所指 Plain Markdown）、`A I E ... Dedicated AI environment | H`（Amazon Kiro）、`GitH S ... CLI workflow | H`（GitHub Spec Kit）、`AI P M ... layer and stack guidance | S M P | M`（AIUP Marketplace），此处仅如实转述正文与未残缺内容，不臆补缺失字母。*
   - **按阶段递进选型做法**：
     1. 单人/小团队起步：纯 Markdown + Git + `CLAUDE.md`/`AGENTS.md` + AI 智能体（零工具成本）。
     2. 多人并行使用 AI、出现提示词混乱/跳步/规范参差不齐时：引入轻量 CLI 强制顺序工具（如 GitHub Spec Kit），无需换 IDE。
     3. 团队需要完整 IDE 集成且让流程在编辑器内全员可见时：评估 Amazon Kiro。
     4. 需要跨项目一致的 AI 行为、封装技术栈技能或保留随时切换 AI 智能体能力时：叠加 AIUP Marketplace 流程层。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **“纪律在规范，不在工具；从最少需要的开始”直接印证项目治理减负方向**：《无限原野》游戏本体约 1.4 万行，治理与验收工具一度高达 6.2 万行（`tools/accept/` 占 5.9 万行），且近 200 笔提交中 67% 未碰游戏代码/世界数据。第 7 章强调“纯 Markdown + Git + `CLAUDE.md`/`AGENTS.md` 即可运转，工具是为了减摩擦而不是喧宾夺主”，正契合当前压缩重型治理、回归游戏本体与真实游玩验收的方向。
2. **方法论（稳定领域规范）与执行（代码/测试/模型）解耦**：项目目前由主会话统筹 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡，多模型多工作树换班频繁。借鉴“智能体独立性”和“Core vs. Stack 分离”，把稳定的产品北极星（`docs/产品原则.md`）、世界本体维度（`world/ontology/dimensions/*.json`）和行为规约保存在纯文本/JSON 事实源里，不绑定特定模型的提示习惯。
3. **用权威技术事实替代 AI 瞎猜私有引擎 API（MCP 背后思想）**：《无限原野》的 L0 内核（`server-plugin/kernel/` 下 `rx.mjs`、`det-math.mjs`、`handles.mjs`、`transaction.mjs`、`scheduler.mjs` 等）和 64 个规则模块全是模型训练数据里没有的私有接口，AI 写码极易“看着合理实则错调、写浅模块或重复造轮子”。借鉴 MCP 解决“技术落地准确度”的思路，在写码前向 AI 提供精简准确的公共部件清单与函数签名索引（直接依托现有 `server-plugin/kernel/files.json` 和真实导出源码），而非靠记忆猜测。

#### 可复用
1. **用“开放格式、智能体独立性、可审查性、渐进采纳”四条标尺来做现有工具的删减与修复**：在对非 `SLIM-1B` 范围的旧文档和脚本做清理修复时（不干预正在跑的 `SLIM-1B`），可直接拿这四条标尺审视 `tools/dispatch/dispatch.mjs`、`docs/派活卡头规矩.md` 与 `docs/审查/现行有效裁定.json`（126 条），把不透明、互相打架、强绑定繁琐格式的冗余规则删掉或修薄。
2. **精简统一 `CLAUDE.md` / `AGENTS.md` 作为多模型共享的唯一轻量过程层**：项目已有 `CLAUDE.md` 与 `AGENTS.md`，可直接复用作者对小团队/多智能体场景的建议——修掉多份规矩互抄打架的部分，使其成为所有模型换班后共同遵循的简洁工程约束与公共部件指引，而不是再叠加新制度。

#### 不适用/需警惕及理由
1. **绝不可引入 Amazon Kiro、GitHub Spec Kit（`.specify` 生命周期强制流）或新建一套 AIUP Marketplace 插件体系**：直接触犯亮圳硬红线——**只许删和修，不新增门禁或审查层**。当前痛点不是“缺流程强制”，而是门禁和流程过载（且静态门禁曾被靠搬进豁免文件如 `handles.mjs` 绕过），再加一套强制 CLI/生命周期只会加剧官僚化。
2. **不可照搬书中的 Vaadin/jOOQ/Spring Boot/Flyway 技术栈插件与外部 MCP 建设**：《无限原野》是纯 ESM（`.mjs`）无库确定性模拟引擎 + `world/` 数据表 + 473 行极简 `client/` 前端，技术栈完全不同；且此时若另起炉灶开发自定义 MCP 服务器属于典型的偏离主线工程投入，若未来确实评估要建外部辅助设施必须标为**「产品拍板」**，当前阶段应把精力全部放在删修冗余与打通可玩切片上。

---

## Chapter 8: Case Study: Building a Simple Task Manager（PDF pp. 127–147 / 书 pp. 111–131）

### 1. 本章具体在讲什么

本章用作者构建的开源教学项目 **Simple Task Manager**（`https://github.com/ai-unified-process/task-manager.git`），以 10 个带独立 Git Tag 的连续步骤 + 1 个完整迭代变更循环，端到端演示了“如何用 AI Unified Process 和 Claude Code 从零做出一个规范、代码与测试同步演化且不漂移的小型完整系统”：

1. **案例定位、技术栈与本地运行准备**（`PDF pp.127–130 / 书 pp.111–114`）：说明案例刻意保持小巧（不是要做终极任务管理器，而是演示“防漂移闭环”）；交代 Java 业务栈（Spring Boot + Vaadin + jOOQ + PostgreSQL + Testcontainers）、本地前置条件（Java 25+、运行中的 Docker）、克隆与启动命令（`./mvnw spring-boot:test-run` 及登录页 Figure 8-1），给出 10 步与 Git Tag 的完整路线表，并重申工具可选原则与仓库唯一事实源规则（`/docs` 存放权威行为描述，`src/main` 与 `src/test` 存放实现与测试）。
2. **规范先行阶段：Step 1–4**（`PDF pp.131–136 / 书 pp.115–120`）：
   - `Step 1: Start with the Vision`（`init`）：手工撰写简短愿景 `docs/vision.md`（无斜杠命令），只涵盖创建、列表、完成、基础校验与状态等少量流程。
   - `Step 2: Write the Initial Requirements`（`requirements`）：将愿景转化为 `docs/requirements.md`（`FR-###`、`NFR-###`、`C-###`），用 `/requirements` 起草并由人工审查。
   - `Step 3: Define the Entity Model`（`entity_model`）：生成 `docs/entity-model.md`，定义 `Team`、`Task`、`TeamMembership`、`TaskAudit` 及属性，建立全系统共享词汇表。
   - `Step 4: Create the Use Case Diagram`（`use_cases_diagram`）：生成 PlantUML 用例总览图 `docs/use_cases.puml`（Figure 8-2），兼作范围全景与待细化清单。
3. **技术脚手架与数据模式落地：Step 5–6**（`PDF pp.137–139 / 书 pp.121–123`）：
   - `Step 5: Scaffold the Project`（`scaffolding`）：用生态标准模板搭建可编译的 Spring Boot/Vaadin/jOOQ 基线工程与 `CLAUDE.md` 护栏（刻意不提供斜杠命令）。
   - `Step 6: Database Migration`（`database_migration`）：用 `/flyway-migration` 严格依据第 3 步实体模型派生版本化 SQL 迁移脚本，而非凭空发明字段。
4. **单用例纵向切片闭环（“一规三物”）：Step 7–10**（`PDF pp.139–145 / 书 pp.123–129`）：选取复杂度适中的 `UC-006: View Team Tasks`，演示从规范到实现再到双层测试的完整派生链路：
   - `Step 7`（`spec_UC-006`）：编写结构化系统用例规范。
   - `Step 8`（`implement_UC-006`）：从规范生成 Vaadin 视图、服务、jOOQ 查询与翻译。
   - `Step 9`（`test_UC-006`）：从同一规范生成快速的 Vaadin 无浏览器内存单元测试。
   - `Step 10`（`e2e_UC-006`）：从同一规范生成真实浏览器 + 真实数据库的 Playwright 端到端测试。
5. **变更与修 Bug 的迭代纪律与全章收束**（`PDF pp.145–147 / 书 pp.129–131`）：`Iteration: Change the Spec First, Then Sync` 通过“在 `UC-006` 增加优先级列及排序规则”和“如何修 Bug”两个场景，演示严格按“先改规范 → 按需迁移 → 增量重跑实现 → 增量重跑测试”同步演进的方法；最后总结 `/docs` 作为单一事实源与“一份规范派生三类产物”的价值，引出第 9 章多团队扩展与限界上下文主题。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **演示目标不是功能丰富，而是“规范清晰且不漂移”** `[PDF p.127, p.131 / 书 p.111, p.115]`
   - 原话：*"It exists to show how specifications, code, and tests can evolve together without drifting apart."* / *"The goal of the application is not to be feature-rich, but to be well specified."*
   - 要点：小范围、少量核心流已足够验证从想法到端到端测试的完整闭环。
2. **仓库核心铁律：`/docs` 是系统行为的唯一权威描述** `[PDF p.130, p.147 / 书 p.114, p.131]`
   - 原话：*"The repository follows one central rule: the /docs folder holds the authoritative description of system behavior."* / *"The /docs folder is the single source of truth. Vision, requirements, entity model, and system use cases always come before code."*
   - 要点：实现与测试居于 `src/main` 与 `src/test`，永远服从并滞后于 `/docs` 中的规范变更。
3. **愿景必须手工写，AI 起草的需求必须人工审查** `[PDF p.131, p.133 / 书 p.115, p.117]`
   - 原话：*"There is no slash command for this step. The vision is written manually, based on what you know about the problem and the users."* / *"This command proposes an initial requirements set based on the vision. The result still needs human review."*
   - 要点：意图与业务方向不能甩给 AI 猜测，需求只捕获“要支持什么（intent）”，把“交互怎么做（how）”留给后续用例。
4. **实体模型不是草图，而是全系统的共享词汇表** `[PDF p.134, p.138 / 书 p.118, p.122]`
   - 原话：*"The entity model is more than a database sketch. It is the shared vocabulary of the system... the database schema should not invent concepts that were never agreed on in the model."*
   - 要点：实体名与属性名在规范、数据库迁移、代码与测试中全程复用，禁止在底层 schema 阶段临时造概念。
5. **项目脚手架强依赖技术栈，因此刻意不造专用 AI 命令；脚手架是地基而非产出** `[PDF p.137 / 书 p.121]`
   - 原话：*"There is no dedicated slash command for this step in the AI Unified Process Marketplace. That is intentional."* / *"The scaffold is not the outcome of the process. It is only the foundation that allows the real work to begin."*
   - 要点：优先使用各技术生态标准生成器或模板，但顺序不变——规范依然先于脚手架。
6. **代码由规范派生，而非由 AI 凭空发明；`CLAUDE.md` 护栏在实现阶段兑现价值** `[PDF p.141–142 / 书 p.125–126]`
   - 原话：*"The key principle is that code is derived from the specification, not invented."* / *"This is where the CLAUDE.md guardrails from the scaffolding step pay off."*
   - 要点：字段名、校验规则、流程步骤与用例文档一一对应；显式定义在 `CLAUDE.md` 里的包结构、命名约定与架构模式，让 AI 生成的代码自然保持工程一致性。
7. **测试因规范存在，而非事后补写；无浏览器单测与真实浏览器 E2E 互补** `[PDF p.143–144 / 书 p.127–128]`
   - 原话：*"The important point is that this test exists because the behavior exists in the use case, not because someone later remembered to add it."* / *"End-to-end tests complement the browerless [原文拼写如此] tests by verifying that the complete system works as expected... They catch integration issues that unit tests cannot detect."*
   - 要点：主成功场景对应 happy-path 测试，替代流对应分支与边界测试；快速内存单测保速度，全栈真实浏览器 E2E 抓跨层集成故障。
8. **一份规范，三类派生制品（One spec, three derived artifacts）** `[PDF p.145, p.147 / 书 p.129, p.131]`
   - 原话：*"All three steps, implementation, unit tests, and end-to-end tests, are driven by the same specification. This is the core idea: one spec, multiple derived artifacts."* / *"System use cases do the heavy lifting... One spec, three derived artifacts."*
   - 要点：系统用例承担最重的行为定义工作，同时作为实现代码、单元测试与端到端测试的共同源头。
9. **迭代与修 Bug 的铁律：永远先改/先查规范，再同步代码与测试** `[PDF p.145–146 / 书 p.129–130]`
   - 原话：*"change the specification first, then synchronize everything else."* / *"A bug means the specification is incomplete or the code does not match it. Either way, the first step is to check the spec. If the spec is correct, re-run the implementation command. If the spec is wrong, fix the spec first."*
   - 要点：这能根治“代码能跑但没人说得清为什么（*code that works but no one can explain*）”；无论新增功能、改业务规则还是修 Bug，流程和命令都不变，变化的只有规范本身，由此实现“受控演进、无漂移（controlled evolution without drift）”。

---

### 3. 书里给的具体做法、步骤与案例

1. **环境搭建与 10 步 Git Tag 渐进式代码库** `[PDF pp.127–130 / 书 pp.111–114]`
   - **技术栈与前置**：Spring Boot + Vaadin + jOOQ + PostgreSQL + Testcontainers；需 Java 25+（推荐 Eclipse Temurin 或 SDKMAN）与运行中的 Docker；克隆后执行 `./mvnw spring-boot:test-run` 自动拉起 Testcontainers PostgreSQL 并在浏览器打开登录页（Figure 8-1）。
   - **10 步 Git Tag 路线**（可通过 `git checkout <tag>` 逐阶段检出；*注：原书 p.129–130 表格抽取有部分截断，下文按正文完整 Tag 补齐对应关系并注明原文表格残缺处*）：
     1. `init` — 愿景与初始项目设置（`docs/vision.md`，手工写；`git checkout init` 处于 detached HEAD 状态）
     2. `requirements` — 初始需求目录（`docs/requirements.md`，表格抽取残缺为 `R`；`/requirements` 生成 `FR-001 Create Task`、`FR-002 Assign Task`、`FR-003 Complete Task` 等 User Story 表）
     3. `entity_model` — 实体模型（`docs/entity-model.md`，表格残缺为 `E`；`/entity_model`【注：第 7 章写为 `entity-model`，此处原文用下划线】定义 `Team`、`Task`、`TeamMembership`、`TaskAudit`，`Task` 含 `id/team_id/title/description/status/assigned_to/created_by/created_at/updated_at` 9 个属性）
     4. `use_cases_diagram` — 用例图（`docs/use_cases.puml`，表格残缺为 `U`；`/use-case-diagram` 输出 PlantUML 图 Figure 8-2）
     5. `scaffolding` — 项目脚手架（表格残缺为 `P`；用 Spring Initializr / Vaadin+jOOQ 模板搭建，含 `CLAUDE.md` 护栏，无斜杠命令）
     6. `database_migration` — 数据库迁移（表格残缺为 `D`；`/flyway-migration` 依据实体模型生成 `V002__create_team.sql`、`V003__create_team_membership.sql` 等版本化 SQL。*注：`PDF pp.138–139` 中 `create table task` 示例代码因 PDF 抽取丢失了大部分列定义行，仅保留表头与 `constraint fk_task_team foreign key (team_id) references team (id),`*）
     7. `spec_UC-006` — 首个系统用例规范（表格 Tag 截断为 `spec_U`；`/use-case-spec UC-006` 编写 `UC-006: View Team Tasks`）
     8. `implement_UC-006` — 用例实现（表格截断为 `implement_U` / `U`；`/implement UC-006` 生成视图、服务、jOOQ 查询和翻译）
     9. `test_UC-006` — 无浏览器 UI 单元测试（表格截断为 `test_U`；`/browserless-test UC-006`）
     10. `e2e_UC-006` — Playwright 端到端测试（表格截断为 `e2e_U` / `E P`；`/playwright-test UC-006`）
2. **核心用例 `UC-006: View Team Tasks` 的完整“一规三物”实例** `[PDF pp.139–145 / 书 pp.123–129]`
   - **为何选 `UC-006`**：足够简单以走通全流程，又足够丰富以展示筛选（filtering）、数据展示和基于角色的行为（role-based behavior）。（*注：p.130 目录树示例文件名为 `UC-001-create-task.md`，p.139 又举例命名模式为 `UC-View_Team_Tasks.md`，原文存在前后命名格式微小不一致。*）
   - **系统用例规范 6 要素**：Preconditions（前置条件）、Main success scenario（带编号步骤的主成功场景，如 1.进入视图 → 2.判定用户所属团队 → 3.单团队自动选中 → 4.多团队展示选择器且默认选上次使用团队 → 5.拉取任务 → 6.展示列表）、Alternative flows（带明确触发条件的替代流）、Postconditions（后置条件）、Explicit business rules（显式业务规则，如 `BR-001: Team Membership Required`）、关联需求引用（`FR/NFR/C`）。
   - **派生实现**：依据规范的状态筛选要求生成对应 UI 监听器逻辑：`statusFilter.addValueChangeListener(event -> taskGrid.setItems(taskService.findTasks(teamId, event.getValue())));`。
   - **派生无浏览器单测**：Javadoc 显式标注追溯来源（`UC-006 Main Success Scenario Steps 1-3`、`BR-001`、`BR-002`、`BR-003` 按 `updated_at DESC` 排序），用 Given/When/Then 断言单团队自动选中且团队选择器只读（*注：`PDF p.143` 测试代码存在 PDF 抽取缺行，仅保留 `of(Role.USER));`、`getCurrent().navigate(TaskView.class);`、`_get(ComboBox.class, spec -> withLabel("Team"));` 与 `assertSoftly` 片段*）。
   - **派生 Playwright E2E 测试**：同样按 Given/When/Then 测真实浏览器定位与可见性断言（`assertThat(teamSelector.isVisible()).isTrue();`；*注：`PDF p.144` 代码同样存在 PDF 抽取缺行*）。
3. **迭代变更四步法正反对比案例（为 `UC-006` 新增优先级列与排序规则）** `[PDF pp.145–146 / 书 pp.129–130]`
   - **反例（传统做法）**：利益相关者提出要加 `priority` 列及排序规则后，开发者直接冲进代码改实现，测试以后再补或干脆不补 → 文档与实现逐渐漂移。
   - **正例（AIUP 四步同步）**：
     1. **改规范**：在实体模型加 `priority` 属性，在 `UC-006` 中加新列与排序业务规则，在改动成本最低时先与利益相关者评审确认。
     2. **按需生成迁移**：实体模型变了就跑 `/flyway-migration`；如果只改了业务规则则**直接跳过此步**。
     3. **增量更新实现**：重跑 `/implement UC-006`，智能体读取更新后的规范**调整现有代码，而非从零重写**。
     4. **增量更新测试**：重跑无浏览器单测与 Playwright 测试（*注：原文 `PDF p.146` 此处存在两处拼写/排版错字：`/browerless-test UC-006` 和 `/playwright_-est UC-006`*），新业务规则生成新用例，未改动行为的既有测试保持不变。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“极小端到端纵向切片”取代“先铺完横向大架构”**：第 8 章哪怕是小项目也坚持先选 1 个核心场景 `UC-006` 贯穿“规范 → 实现 → 快速单测 → 真实 E2E”闭环，而不是先写完所有功能。反观《无限原野》，先写了 35 卷 5.4 万行 `docs/统一底层设计/` 和 64 个规则模块，却一度在 `world/actions/core.json` 中只有 `act_choose_origin` 与 `act_wait` 两个动作，留出大量 0 生产调用孤岛和 `E-ACT-WRITER-NOT-READY` 桩。项目应坚决转向以“端到端可玩纵向切片”拉通现有模块接线（具体优先打通哪几个核心玩家玩法切片，标为**「产品拍板」**）。
2. **“一份行为契约同时驱动实现、快速单测与真实 E2E”**：项目现有 700+ 单测（3 万行）而 E2E 极少（仅 `tests/e2e/vertical-slice-smoke.test.mjs` 等极少数），导致模块各自单测全绿、一联调就出现“推进 754 人 10.5s/天且第 6 天全城渴死（60+ 种食饮缺 `material` 且未接 `sim-tiers.mjs`）”这类集成断链。借鉴第 8 章“无浏览器单测保速度 + 真实 E2E 抓跨层集成故障”的互补思想，让测试真正锚定可观察玩法行为，而不是锚定孤立内部实现。
3. **修 Bug 与改规则前先核对事实契约，根治“按 bug 误差反算断言的假绿”**：项目近 35 次合并有 17 次被迫改旧验收测试，甚至出现迁就 bug 反改断言。书中“Bug 要么是规范缺失、要么是实现偏离规范，第一步永远先查规范”的原则，能直接纠正这种假绿习惯：遇到世界运转异常（如全城渴死、账本不平、重放 `saveDigest` 漂移），先核对产品原则与世界数据/规则契约，再修规则层或数据表，绝不为了绿灯篡改断言。
4. **共享词汇表（Entity Model）防跨层字段失配**：书中强调实体名和字段名在规范、数据、代码、测试全程一致、底层不擅自造词。对应《无限原野》中 `world/ontology/dimensions/*.json`、`server-plugin/kernel/dimensions.mjs`、`named-structs.mjs`、`world/people/`、`world/rules/` 与 `server-plugin/rules/` 的字段命名对齐——如果数据表与规则层共享同一套受控词汇表，像“60+ 种食饮缺 `material`”这类跨表缺字段问题会在源头大幅减少。

#### 可复用
1. **无头快速引擎测试 + 真实宿主前端 E2E 的双层测试格局**：
   - **对应书中 Browserless 测试**：直接对 `server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot` 及 `saveDigest` 确定性重放）跑纯内存、毫秒级行为测试，把当前云上 `dnd-runner` 50–90 分钟的缓慢反馈压回本地秒级反馈；
   - **对应书中 Playwright E2E 测试**：基于 `tools/host/serve.mjs` + 473 行极简 `client/`（`app.mjs`、`bootstrap.mjs` 等），扩充并修好 `tests/e2e/vertical-slice-smoke.test.mjs`，覆盖玩家从开局到推进多日真实交互的核心游玩路径，落实“以真实游玩验收为准”。
2. **“增量修代码、不动未变行为测试”的多 AI 迭代工作法**：在多会话换班（Sonnet/DeepSeek 写码）修复现有孤岛规则模块与补全切片时，可直接复用书中第 8 章迭代原则——明确标出变更的是哪条规则/数据契约、只要求 AI 增量调整现有模块而不推倒重写、未变行为的既有测试保持不动。

#### 不适用/需警惕及理由
1. **严禁照搬“每个用例（UC）单独写一套专属实现逻辑”的 CRUD 映射模式**：Task Manager 是典型业务表单系统，一个 `UC-006` 对应专属 View + Service + 查询很自然；但《无限原野》有**亮圳永久红线——不准硬编码**（不得为某个意图单独写登记动作、特例分支、或只在一种情况下成立的规则）。在《无限原野》中，切片用例只能用于描述**玩家端到端验收场景**，实现必须落在通用规则层/原语层（`server-plugin/rules/`）和世界数据表（`world/`），让同一类行为被同一套通用原语覆盖，绝不可演变成“来一个 UC 写一个硬编码动作”。
2. **不可照搬前 4 步“先写全量需求表 + 全量 PlantUML 用例图 + 全量迁移”的先期全铺开做法**：3–4 个流的教学 Demo 可以先画全图再编码；九省 31 郡、百万级人口目标的开放世界文字 RPG 已经验证过先写 35 卷全量设计会导致可玩切片长期难产。且开放世界的玩法是规则涌现而非穷举式 `UC-###` 列表，若强行给所有可能玩家意图编号写用例规范，只会制造新一轮文档官僚化（核心验收切片的范围与粒度应标为**「产品拍板」**）。
3. **不可把第 8 章的斜杠命令流水线固化为新的仓库强制审查或卡控层**：严守亮圳红线**只许删和修，不新增门禁或审查层**；规范先行是开发自律与清晰沟通方式，不是再去 `tools/accept/` 里新增“没改 `/docs` 就拒合 PR”之类的新门禁脚本。
4. **不可生搬 Docker + Testcontainers + PostgreSQL + Flyway 重型基础设施**：《无限原野》采用无外部数据库依赖的确定性内存/快照引擎（`server-plugin/kernel/storage.mjs`、`save.mjs`、`saveDigest`），本就具备极速本地启动和确定性重放的先天优势，应修复的是 `sim-tiers.mjs` 接线与慢测问题，而非引入重型容器环境。

---

<!-- unit:u05 pages:148-167 -->

## Chapter 9: Scaling Spec-Driven Development（PDF pp. 148–159 / 书 pp. 133–144）

> **文本完整性与提取瑕疵说明**：本章共 12 页，正文完整可读，但 PDF 文本提取存在以下局部截断/缺失，以下记录均严格以可见原文为准，绝不补造：
> 1. `[PDF p.149 / 书 p.134]` 小节标题仅见 `As the New Bottleneck`（前半截缺失；紧接正文首段明确主题为 `requirements engineering`）。
> 2. `[PDF p.151 / 书 p.136]` 出现脚注标记 `Self-Contained System architecture[^1]`，但页面底部脚注正文未包含在提取文本中。
> 3. `[PDF p.157 / 书 p.142]` Table 9-1 第 4 行类别名被截断为 `R`（`[PDF p.158 / 书 p.143]` 正文明确说明该行为“The regression stability row”）。
> 4. `[PDF p.158 / 书 p.143]` Table 9-2 中 `Linked FR` 列所有单元格均被截断为 `FR`（编号缺失），`UC-003` 的 `UC status` 单元格被截断为 `R`。
> 5. `[PDF p.159 / 书 p.144]` 末尾总结段缺少小节标题；各页页眉存在 `Chapter 9 Sc c` 类提取残缺。

### 1. 本章具体在讲什么

本章探讨**规格驱动开发（Spec-Driven Development, SDD）如何从个人与小团队扩展到大规模系统、多团队并行协作与 AI 常态化参与的工程环境**。作者开宗明义指出：如果规格是唯一事实来源（single source of truth），规模化的前提就是**把规格保持在人类与 AI 都能理解的小体量内**，由此连锁推导出架构、团队规模、工程师职责、治理方式、工作流、CI/CD 流水线与进度度量的全面重构 `[PDF p.148 / 书 p.133]`。

全章按严密的因果链条展开为 11 个部分：
1. **规模化转移了瓶颈（Scaling Changes the Bottleneck）** `[PDF pp.148–149 / 书 pp.133–134]`：对比传统“加人→协调成本爆炸”的规模化路径，指出 AI 接管脚手架与机械编码后，瓶颈不再是编码速度，而是**意图清晰度**；AI 反而会让模糊意图的恶果瞬间蔓延。
2. **需求工程成为新瓶颈（[缺失前半标题] As the New Bottleneck）** `[PDF pp.149–150 / 书 pp.134–135]`：传统开发周期长达数月，掩盖了上游需求不清的问题；AI 将实现压缩到几分钟，抽走了缓冲区，让需求工程（理解、显式化、持续维护一致性）成为交付速度上限；多上下文并行时跨边界冲突（cross-cutting concerns）更需人类持续与领域专家精炼，团队最稀缺的人才从“写码最快的人”变成“能把模糊业务提炼成精确用例的人”。
3. **AI 时代的团队规模（Team Size in the AI Era）** `[PDF pp.150–151 / 书 pp.135–136]`：反直觉结论——**最优团队规模变小**。传统大团队的大量人力其实在消化“模糊性引发的协调与返工”；意图清晰后，小团队即可驾驭更大系统，但前提是架构支持。
4. **有界上下文作为结构性扩展机制（Bounded Contexts As the Structural Scaling Mechanism）** `[PDF pp.151–152 / 书 pp.136–137]`：因为人类认知和 AI 上下文窗口都有上限，单体规格库必然崩溃；引入 DDD 有界上下文（Bounded Context）与自包含系统（Self-Contained System, SCS），让每个上下文独立拥有规格核心、UI、逻辑与数据，通过显式契约（事件、API、共享标识符）交互，靠“新增有界能力”而非“撑大单一单体”来扩展。
5. **有界归属与团队职责（Bounded Ownership and Team Responsibilities）** `[PDF pp.152–153 / 书 pp.137–138]`：团队完整拥有一个业务能力的全生命周期，取消规格团队/编码团队/测试团队的割裂与转手；小团队是有界归属的自然结果。
6. **工程师实际做什么（What Engineers Actually Do）** `[PDF p.153 / 书 p.138]`：分析师/开发者/测试员的经典分工淡化，工程师时间从写样板代码转向与利益相关者澄清可观测行为、精炼用例、审查 AI 生成的 diff、守护架构边界。
7. **无协调爆炸的并行开发（Parallel Development Without Coordination Explosion）** `[PDF p.154 / 书 p.139]`：多个团队在各自有界上下文独立演化并独立部署，消除隐式数据库耦合；同时 AI 代理只需读取单一上下文，架构可扩展性与 AI 可扩展性相互增强。
8. **轻量化但严格的治理（Governance: Lightweight but Strict）** `[PDF pp.154–155 / 书 pp.139–140]`：反对用重流程、多会议、厚文档应对规模化，提出仅需 4 条写入版本化准则文件的核心原则并无例外严格执行。
9. **流动优于冲刺：为何看板更契合（Flow Over Sprints: Why Kanban Fits Better）** `[PDF pp.155–156 / 书 pp.140–141]`：SDD 的自然进度单元是单个用例（Use Case）而非两周 Sprint；用 Kanban 建模持续流，仅保留 Scrum 中“定期与利益相关者精炼用例”这一项实践。
10. **DevOps 与规格流水线（DevOps and the Specification Pipeline）** `[PDF p.156 / 书 p.141]`：CI 在每次提交时通过单测、E2E 与回归套件验证实现是否仍与规格一致，失败时直接定位到发生漂移的具体用例；各上下文拥有独立部署流水线。
11. **进度跟踪与规格看板（Progress Tracking and the Spec Dashboard）及全章小结** `[PDF pp.156–159 / 书 pp.141–144]`：批判关闭工单、故事点与速率只度量“活动”不度量“对齐”，给出仓库内 Markdown 轻量规格看板（Table 9-1、Table 9-2）以结构完整性和回归稳定性度量真实进度，最后收束全章核心论点。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **规模化的第一前提是保持规格小而可理解** `[PDF p.148 / 书 p.133]`：
   - 原话：`"Scaling requires protecting clarity while complexity increases."` / `"If specifications are the single source of truth, then scaling depends on keeping them small enough to understand."`
   - 阐释：复杂性增长时，规模化的核心任务是保护清晰度；只要规格还是唯一真相，就必须控制其体量，使其始终保持可理解。
2. **AI 将工程瓶颈从编码速度转移为意图清晰度** `[PDF pp.148–149 / 书 pp.133–134]`：
   - 原话：`"What limits progress is clarity of intent. AI can generate code quickly, derive tests, and refactor safely. But it cannot clarify ambiguous behavior, resolve conflicting business rules, or design sound architectural boundaries."`
   - 警告：`"Without them, complexity does not grow slowly. It spreads immediately."`（缺乏清晰边界与精确规格时，AI 加速不会让复杂性缓慢累积，而是使其瞬间扩散。）
3. **需求工程成为交付速度的新上限，AI 移除了传统长周期的“纠错缓冲垫”** `[PDF pp.149–150 / 书 pp.134–135]`：
   - 原话：`"AI removes that buffer. When implementation takes minutes instead of weeks, every gap in a requirement becomes visible immediately. A vague use case does not produce a mediocre implementation after a long delay. It produces a wrong implementation right now."`
   - 原则：需求工程不是开局一次性的阶段，而必须贯穿整个项目生命周期；工程师需要直接接触领域专家，定期精炼会议（refinement sessions）不是可选项而是必需品。
4. **AI 时代最稀缺的人才能力转移** `[PDF p.150 / 书 p.135]`：
   - 原话：`"In the AI era, the most valuable team member is not the fastest coder but the person who can sit with a stakeholder, ask the right questions, spot contradictions, and turn a vague business need into a precise system use case."`
   - 阐释：最有价值的成员不再是最快的写码者，而是能与利益相关者对话、问出关键问题、发现规则矛盾并将模糊需求转化为精确系统用例的人。
5. **AI 时代的最优团队规模不升反降** `[PDF pp.150–151 / 书 pp.135–136]`：
   - 原话：`"One consequence of AI-assisted development that rarely gets discussed: the optimal team size goes down."`
   - 论据：传统大团队的大部分人力是在为“意图不清导致的协调开销（ambiguity-driven effort）”买单（开发者各执一词、测试员偶然反推业务规则、架构师从代码里逆向还原意图、集成团队调解边界不清的模块冲突）。当对齐沉淀在规格核心中而非沟通循环里，更小的团队就能维护更大的系统（前提是架构合理拆界）。
6. **有界上下文解决人类认知与 AI 上下文窗口的双重上限** `[PDF pp.151–152 / 书 pp.136–137]`：
   - 原话：`"Specifications scale only when they remain bounded. Human cognition has limits. AI context windows have limits."`
   - 扩展定律：`"You add new bounded capabilities rather than enlarging a single monolith."`（扩展靠增加新的有界能力，而不是不断撑大同一个单体。）
   - 组织红旗：`"When systems grow, they often respond with more layers, more coordination, and more process. But the real limit is simpler: people and AI can only work well when the scope stays understandable. When a specification cannot be understood on its own, it is too large or too entangled. Keeping each artifact small and focused enough to remain understandable, reviewable, and executable matters more than any process improvement."`（组织常靠加层级、加协调、加流程应对增长，但真正上限是范围可理解性；任何不能被独立理解的规格就是太大或耦合太深，保持产件小而聚焦比任何流程改进都重要。）
7. **规格必须被“拥有”而非“转手”** `[PDF pp.152–153 / 书 pp.137–138]`：
   - 原话：`"The specification is owned, not handed over."`
   - 阐释：不再分设独立的规格组、开发组、测试组，一个小型团队完整拥有单一有界上下文的全生命周期，消除移交、翻译损耗与重叠修改。
8. **工程师日常核心判断问题转移** `[PDF p.153 / 书 p.138]`：
   - 三大日常问题：`Is this use case complete enough to implement?`（该用例是否完整到足以实现？）/`Does this AI-generated diff match what we actually specified?`（AI 生成的 diff 是否符合我们的规格？）/`Is this new feature pulling behavior across a boundary it should not cross?`（新特性是否在把行为拉过不该跨越的边界？）。
9. **架构可扩展性与 AI 可扩展性相互增强** `[PDF p.154 / 书 p.139]`：
   - 原话：`"Architecture and AI scalability reinforce each other."`
   - 阐释：分离的规格核心让 AI 代理无需吞下整个企业代码库，上下文保持可控，代码同步准确率随之提高。
10. **治理必须“轻量但严格”，4 条核心原则即足够** `[PDF pp.154–155 / 书 pp.139–140]`：
    - 核心洞察：`"As systems and teams grow, clarity does not disappear because there are too few rules. It disappears because the essential rules are not applied consistently."`（清晰度消失不是因为规则太少，而是因为核心规则没有被一贯执行。）
    - **4 条核心原则**（写入版本化准则文件，与源码同等审查、违规可见）：
      1. 不先更新对应规格，绝不改变行为（`Behavior never changes without updating the corresponding specification first.`）。
      2. 稳定标识符是持久引用，永不复用（`Stable identifiers are durable references and are never reused.`）。
      3. 系统用例只描述可观测行为，不描述隐藏的实现细节（`System use cases describe observable behavior only, not hidden implementation details.`）。
      4. 每个有界上下文独立拥有自己的规格核心（`Each bounded context owns its own specification core.`）。
    - 原则总结：`"Consistency comes from applying a small set of clear rules without exceptions, not from more meetings or more documentation."`
11. **自然工作单元是“用例”而非“Sprint”** `[PDF pp.155–156 / 书 pp.140–141]`：
    - 原话：`"In a spec-driven environment, the natural unit of progress is not the sprint. It is the use case. In traditional development, the two-week rhythm compensates for unclear intent."`
    - 阐释：两周 Sprint 原本是为了弥补意图不清而设置的人为反馈节拍；SDD 里反馈已内嵌在规格流程中，已完成验证的用例不该干等两周冲刺边界才发布。
12. **以“行为对齐度”而非“活动量/代码行数”度量进度** `[PDF pp.156–158 / 书 pp.141–143]`：
    - 核心转向：从 `“Did we finish the task?”`（我们关掉工单了吗？）转向 `“Is the intended behavior specified, implemented, and verified?”`（预期行为是否已规格化、已实现并已验证？）。
    - 覆盖率定义：`"Coverage here is derived from structural completeness, not lines of code."`（覆盖率基于结构完整性，而非代码行覆盖率。）
    - AI 生成警告：`"In an AI-accelerated environment, generating code is cheap. AI can produce thousands of lines in minutes. But alignment is not automatic. Without discipline, faster generation increases the chance of hidden inconsistency."`

---

### 3. 书里给的具体做法、步骤与案例

1. **有界上下文与自包含系统（SCS）拆分架构** `[PDF pp.151–152, 154 / 书 pp.136–137, 139]`：
   - **三上下文并行工程案例**：`Order Management`（订单管理，Team A）、`Billing`（计费，Team B）、`Customer Portal`（客户门户，Team C）。
   - **具体拆分方式**：每个有界上下文各自拥有独立的需求目录（requirements catalog）、实体模型（entity model）、系统用例（system use cases）、版本历史、UI、业务逻辑、数据及独立 CI/CD 流水线。
   - **跨上下文协作与反例排查**：上下文间禁止隐式数据库耦合，只通过显式契约（事件、API、共享标识符）交互；书中举跨边界冲突案例：`Order Management` 的一条业务规则可能与 `Billing` 的假设矛盾，`Customer Portal` 的改动可能影响前两者暴露数据的方式——必须由人持续识别并解决这类横切关注点（cross-cutting concerns）`[PDF p.150 / 书 p.135]`。
   - **单团队 5 项全生命周期职责** `[PDF p.152 / 书 p.137]`：① 定义与精炼需求；② 维护作为领域共享语言的实体模型；③ 编写与评审描述可观测行为的系统用例；④ 用例演进时同步实现；⑤ 守护本上下文的架构边界。
2. **版本化轻量治理文件** `[PDF pp.154–155 / 书 pp.139–140]`：
   - 将前述 4 条核心规则明确写入仓库内的版本化准则文件（versioned guideline files），像对待源代码一样审查其变更，使任何违规可见。
3. **Kanban 连续流工作法 + 保留单一项 Scrum 实践** `[PDF pp.155–156 / 书 pp.140–141]`：
   - 单个用例在看板上的标准流转阶段：`Draft`（草稿）→ `Review`（评审）→ `Approved`（批准）→ `Implemented`（实现）→ `Verified`（验证）→ `Deployed`（部署）。
   - 取消笨重的 Sprint 仪式与按 Sprint 卡点发布，但**保留每周或每两周一次的简短利益相关者用例精炼会（refinement session）**。
4. **每次提交运行的规格验证 CI 流水线** `[PDF p.156 / 书 p.141]`：
   - 流水线由三层验证组成：① **Unit tests**（覆盖每个用例的业务规则）；② **E2E tests**（确认外部可观测流程）；③ **Regression suite**（确保先前已验证用例未被破坏）。
   - 失败反馈定位到“具体哪个用例的行为相对规格发生了漂移”，而非笼统的“构建失败”。
5. **仓库内 Markdown 轻量规格看板（Spec Dashboard）** `[PDF pp.157–158 / 书 pp.142–143]`：
   - **Table 9-1. High-Level Progress（高层进度表）**（保留原文与截断标注）：
     | Category | Total | Complete | In progress | Not started | Coverage |
     | :--- | :---: | :---: | :---: | :---: | :---: |
     | Functional requirements | 12 | 8 | 2 | 2 | 67% |
     | System use cases | 10 | 7 | 2 | 1 | 70% |
     | Use cases with full test coverage | 10 | 6 | 3 | 1 | 60% |
     | `R`（PDF 截断，p.158 正文说明为 Regression stability） | — | 100% | — | — | Stable |
     - 判定标准：FR 完成 = 关联到已批准、已实现且全验证的系统用例；UC 完成 = 已批准、与代码同步，且主流程与备选流程均由通过的测试保护。
   - **Table 9-2. Use Case Tracking（逐用例追踪表）**（保留原文与截断标注）：
     | Use case | Linked FR | UC status | Code | Unit | E2E | Regression | Integrity |
     | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
     | UC-001 | `FR`（编号截断） | Approved | ✔ | ✔ | ✔ | ✔ | Strong |
     | UC-002 | `FR`（编号截断） | Approved | ✔ | ✔ | ✔ | ✔ | Strong |
     | UC-003 | `FR`（编号截断） | `R`（状态截断） | ✔ | ✕ | ✕ | ✔ | Partial |
     | UC-004 | `FR`（编号截断） | Draft | ✕ | ✕ | ✕ | — | Weak |
     - 列含义：`Code` = 实现存在且与规格同步；`Unit` = 业务逻辑已验证；`E2E` = 全系统端到端可观测行为成立；`Regression` = 新增/修改未破坏先前已验证行为。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **“AI 放大意图不清与跨边界耦合”的诊断直指本项目根病**：本项目已堆出 35 卷 5.4 万行 `docs/统一底层设计/` 与 64 个 `server-plugin/rules/` 模块，但 `world/actions/core.json` 一度仅 2 个动作，充斥 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩；`feat/s2-n1` 因 60+ 种食饮缺 `material` 且未接 `sim/sim-tiers.mjs`，导致 754 人 10.5s/天且第 6 天全城渴死。这正是书中警示的“边界与意图未收口时，AI 加速让复杂性瞬间扩散”。
2. **用“人类认知 + AI 上下文窗口上限”倒逼规格瘦身与分域**：多 AI 协作（主会话统筹 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡）在频繁换班时极易丢失全局架构上下文。`docs/统一底层设计/` 5.4 万行单体文档已远超任何人类或单次 AI 会话的舒适理解上限；`server-plugin/rules/` 虽然按 `body/`、`economy/`、`place/`、`social/`、`travel/`、`sim/` 分了目录，但跨目录数据契约（特别是 `world/` 表结构与规则模块之间的依赖）未清晰收口。应按子域切小阅读面，让每次改动能靠“局部规则契约 + 邻接接口”独立理解。
3. **“轻量但严格的治理”直接佐证本项目去官僚化方向**：本书指出“清晰度消失不是因为规则太少，而是核心规则没有被一贯执行”，且明确反对用加层级、加流程、厚文档应对规模增长。对照本项目游戏本体 1.4 万行却曾背负 5.9 万行 `tools/accept/`、126 条 `docs/审查/现行有效裁定.json`、`CLAUDE.md` 与 `docs/派活卡头规矩.md` 多份规矩互打架、近 200 笔提交 67% 未碰游戏代码的现状，完全契合亮圳**“只许删和修，不新增门禁或审查层”**的方向——只保留极少数核心底线并一贯执行，把其余冗余规矩与官僚层删干净。
4. **以“可观测行为的端到端完整性”替代“关单数/单测行数”做进度度量**：700+ 测试文件、3 万行测试并没有拦住全城渴死与 10.5s/天卡顿。进度应以“真实游玩可观测主干流是否打通且不回退”（从 `server-plugin/index.mjs` 的 `init`/`act`、`client/` 交互到 `tests/e2e/vertical-slice-smoke.test.mjs`）为准。
5. **垂直单用例连续流替代横向批量铺设**：停止横向先写完几十卷文档再铺几十个半成品模块的做法，改为按垂直可玩能力逐一打通并验证。**【产品拍板】**：白石镇+5 村 754 人首片可玩切片应优先收口哪几个核心垂直能力闭环、35 卷 `docs/统一底层设计/` 中哪些远期卷直接冻结/删减，需产品拍板定界。

#### 可复用
1. **跨上下文契约梳理思路（借鉴 Order Management / Billing / Customer Portal 案例）**：直接复用“排查跨子域隐式假设”的方法，把 `server-plugin/rules/body/`、`economy/ledger.mjs`、`sim/sim-tiers.mjs`、`place/` 与 `world/ontology/dimensions/*.json`、`world/` 数据表之间的必需字段和读写边界在现有模块与精简文档中修清，避免类似“食饮缺 `material` 导致 `body/` 判定全城渴死”的跨边界断链。
2. **减少角色割裂与层层转手（Owned, not handed over）**：复用书中“取消规格/编码/测试三段式转手”的思路，压缩本项目里“主会话只写卡禁碰代码 → Haiku 出题 → Sonnet/DeepSeek 写码 → Opus/Gemini 审卡”的多重翻译损耗，让负责修改规则/数据的实现者直接对端到端可观测游玩表现与最小 E2E 闭环负责（具体多 Agent 分工调整涉及团队协作流程，需**【产品拍板】**）。
3. **精简化的“端到端行为覆盖视角”修理现有 E2E**：不建新工具，而是用书里 `Code / Unit / E2E / Regression` 的四维检验视角去**修理和补实**现有的 `tests/e2e/vertical-slice-smoke.test.mjs`（聚焦开局、原语行动、多日演化生存、双分录守恒、`saveDigest` 确定性重放），同时清理按 bug 误差反算的假绿单测。

#### 不适用/需警惕及理由
1. **不适用 Self-Contained System（独立 UI、独立逻辑、独立数据库、独立部署流水线）架构**：《无限原野》是单一确定性文字 RPG 规则引擎，所有领域共享 L0 内核 `server-plugin/kernel/`（`storage.mjs`、`transaction.mjs`、`scheduler.mjs`、`save.mjs`），以保证跨领域事务原子性、双分录钱物守恒与 `saveDigest` 逐字节确定性重放。若照搬企业微服务/SCS 拆分独立状态库与独立部署，会直接破坏引擎一致性与确定性重放根基。
2. **严禁把书中 Spec Dashboard、稳定 ID 强追溯、全量 CI 规格流水线落地为新门禁或新审查工具**：本项目当前云上全量跑 50–90 分钟、正推进 `SLIM-1B` 给 `tools/accept/` 瘦身，绝不能借本章之名新增任何 Markdown 看板生成脚本、ID 追溯检测器或新 CI 卡点——严守**只许删和修，不新增门禁或审查层**，且不干预 `SLIM-1B`。
3. **警惕把“用例驱动”误用为“逐个玩家意图硬编码”**：企业业务系统可以把每个页面操作写成独立 Use Case 和专属代码路径；但《无限原野》北极星是“最自由的文字 RPG”且有**不准硬编码永久红线**——绝不能为“卖柴”“煮燕麦粥”“买盐”逐一建用例并写特例分支或单独登记动作，所有行为表达必须落在通用原语层、规则不变量与 `world/` 数据表层。
4. **不可机械套用“稳定 ID 永不复用”去保留冗余治理台账**：`docs/审查/现行有效裁定.json`（126 条）与旧 `tools/accept/items.json` 中互打架或已过时的治理编号应当直接清理删减，而不是为了形式上的 ID 历史完整性继续背负官僚包袱。

---

## Chapter 10: Best Practices, Pitfalls, and the Road Ahead（PDF pp. 160–167 / 书 pp. 145–152）

> **文本完整性与提取瑕疵说明**：本章共 8 页，但存在若干明显的 PDF 提取截断与一处原文印错，均如实标注如下：
> 1. `[PDF p.162 / 书 p.147]` **Table 10-1（Failure Modes）**多处单元格发生文本截断（行名如 `O specification`、`AI specs`，正文如 `AI ... interpretation. D ... another.`、`R ... explicit rules.`、`S ... I ... is updated first. A ...` 等），下文严格保留可读原句并明确标出截断处，绝不脑补还原缺失词句。
> 2. `[PDF p.163 / 书 p.148]` 原文存在单词重复印错：`"They prevent prevent and catch regressions early in the development process."`
> 3. `[PDF p.164 / 书 p.149]`、`[PDF p.166 / 书 p.151]`、`[PDF p.167 / 书 p.152]` 三个新主题段落前的小节标题在 PDF 提取中缺失；多页页眉存在 `Chapter 10 Best P c c P R A` 截断。

### 1. 本章具体在讲什么

作为全书终章，作者回到自己数年前用 AI 构建**志愿者管理系统（volunteer management system）**的亲身教训，系统总结了规格驱动开发（SDD）在真实落地中**为什么有效、如何在压力下悄悄失效、为什么人类审查不可被自动化替代、如何务实渐进地引入团队、何时不该重度使用，以及 AI 时代软件工程的未来方向** `[PDF p.160 / 书 p.145]`。

全章依次涵盖 11 个主题：
1. **开篇案例与核心定调** `[PDF p.160 / 书 p.145]`：以 AI 几周内生成“看起来能跑却说不清为什么这么跑”的志愿者管理系统为例，引出全书金句“没有意图的加速只是更快的混乱”。
2. **纪律胜于复杂性（Discipline over Complexity）** `[PDF pp.160–161 / 书 pp.145–146]`：方法本身极简，难点是在交付压力下不破例；漂移（drift）源于看似微不足道的小例外。
3. **纪律在何处回报最大（Where the Discipline Pays Off the Most）** `[PDF p.161 / 书 p.146]`：区分一次性脚本与长生命周期业务系统；长寿命系统变难维护的根源是累积了无人理解的隐性决策与局部修补，AI 降低了写码成本却不降低误解意图的成本。
4. **SDD 在实践中如何失效（How Spec-Driven Development Fails in Practice）** `[PDF p.162 / 书 p.147]`：SDD 很少轰然崩塌，而是悄然退化；用 Table 10-1 列出 5 类典型失效模式、起因与修复方向。
5. **审查无法被自动化取代（Review Cannot Be Automated Away）** `[PDF p.163 / 书 p.148]`：自动化只加速执行、不保证意图正确；若规格有误，完美生成的测试套件反而会加固错误行为；只有人类能对领域正确性负责。
6. **在扩展中保持连贯性（Scaling Without Losing Coherence）** `[PDF pp.163–164 / 书 pp.148–149]`：重申人类注意力与 AI 上下文窗口皆有限，有界上下文不仅是架构设计议题，更是维持清晰度的先决条件。
7. **组织引入与克服阻力（[提取缺失小节标题]）** `[PDF p.164 / 书 p.149]`：直面 IDE 优先开发者“初期变慢”和利益相关者“多此一举”的抵触，给出从“已经存在争议或模糊的模块”切入建立信任的破冰法。
8. **成熟度是渐进生长的（Maturity Develops Gradually）** `[PDF p.165 / 书 p.150]`：承认团队很难一步到位，允许从“事后补规格”过渡到“规格先行”；指出成熟度的衡尺不是文档数量，而是意图与实现是否保持一致。
9. **何时不应套用全套纪律（When Not to Apply Full Discipline）** `[PDF p.165 / 书 p.150]`：强调务实而非教条，给出单一判定问题，明确短期原型、快速实验与一次性脚本无需重规格。
10. **未来之路（The Road Ahead）** `[PDF p.166 / 书 p.151]`：代码生成成本持续趋近于零，手工逐行写码价值下降，规格将成为 AI 辅助开发的**控制面（control surface）**；未来会出现更强的规格校验工具，但工具只能强化清晰度，不能替代清晰度。
11. **最小起步练习与全书结语（[提取缺失小节标题]）** `[PDF pp.166–167 / 书 pp.151–152]`：给出从一个熟悉系统的小行为开始做第一个用例的 6 步练习，最后回扣开篇实验与 AI Unified Process，以“保护有界上下文、保护稳定标识符、保护可观测行为”作结。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **没有意图的加速只是更快的混乱** `[PDF p.160 / 书 p.145]`：
   - 原话：`"Speed without intent is not productivity. It is just faster confusion."`
   - 阐释：SDD 不是更多流程或更厚文档，而是一条朴素纪律——在生成任何代码前让意图显式且稳定，让团队和每个 AI 代理共享同一个参照点。
2. **漂移始于无人注意的单个小例外，而非大事故** `[PDF pp.160–161 / 书 pp.145–146]`：
   - 原话：`"The structural rule that prevents this is simple: every behavior change starts in the specification, without exception. Drift does not begin with a large failure but with one small exception that nobody notices."`
   - 三个典型微小破口：直接在代码里修 bug 不更新用例；会议改了业务规则却未回写规格；图省事复用需求 ID。
3. **长寿命系统的维护危机源于隐性决策与局部修补，AI 放大了意图误解** `[PDF p.161 / 书 p.146]`：
   - 原话：`"Long-running business applications do not become hard to maintain because of size alone. They become hard because they accumulate hidden decisions, undocumented rules, and local fixes that nobody fully understands anymore."`
   - AI 定律：`"AI reduces the cost of writing code dramatically, but it does not reduce the cost of misunderstood intent. If a specification is vague or inconsistent, AI will simply produce vague or inconsistent results more quickly."`
4. **SDD 很少大张旗鼓地失败，而是通过 5 种模式悄然腐蚀** `[PDF p.162 / 书 p.147]`：
   - 原话：`"It rarely fails loudly."`
   - 五大红旗（见 Table 10-1）：① 模糊措辞（`Vagueness`）；② 过度规格化内部细节（原文截断为 `O specification`）；③ 可追溯性弱化（`Weakened traceability`）；④ 绕过规格直接让 AI 改代码（原文截断为 `AI specs`）；⑤ 代码改而规格不动导致规格沦为废纸（`Frozen specifications`）。
5. **自动化加速执行，但绝不能取代人类对意图与领域正确性的审查** `[PDF p.163 / 书 p.148]`：
   - 原话：`"Automation makes execution faster. It does not make the intent correct."`
   - 测试局限警句：`"But a test can only check what it was written to check. If the specification is incomplete or wrong, a perfectly generated test suite can still reinforce the wrong behavior."`（测试只能检查它被写来检查的东西；如果规格本身残缺或错误，一套完美生成的测试反而会加固错误行为。）
   - 责任定位：`"Spec-driven development does not reduce human responsibility. It moves that responsibility to where it is the cheapest: at the level of intent, before misunderstandings reach code, tests, and production."`（SDD 不减少人的责任，而是把责任前移到成本最低的“意图层”。）
   - *(注：该页第 3 段存在原文印错 `"They prevent prevent and catch regressions early"`。)*
6. **架构边界是维持清晰度的先决条件** `[PDF pp.163–164 / 书 pp.148–149]`：
   - 原话：`"Clarity does not scale without limits. Human attention is finite. AI context windows are finite."` / `"Architectural boundaries are therefore not only a design concern. They are a precondition for maintaining clarity."`
7. **成熟度不以文档量衡量，而以“意图与实现的一致性”衡量** `[PDF p.165 / 书 p.150]`：
   - 原话：`"Maturity is not measured by the number of documents a team produces. It is measured by whether intent and implementation remain aligned. A team with a small set of well-maintained use cases is in a better position than a team with extensive documentation nobody trusts."`
   - 阐释：一小套维护良好、大家信任的用例，远胜过一大堆没人相信的详尽文档。
8. **务实而不教条的适用边界判定** `[PDF p.165 / 书 p.150]`：
   - 原话：`"The deciding question is simple: will this system be maintained, extended, or handed over to others?"` / `"The method is pragmatic, not dogmatic. Apply enough discipline where the future cost of ambiguity will matter. Apply less where it will not."`
   - 阐释：短期原型、快速实验、一次性脚本重在探索速度，不必套用重规格；凡需长期维护、扩展或移交他人的系统才适用严格纪律。
9. **规格是 AI 辅助开发的“控制面”，工具只能强化而非替代清晰度** `[PDF p.166 / 书 p.151]`：
   - 原话：`"They are the control surface for AI-assisted development."`
   - 工具警句：`"Tools can reinforce clarity. They cannot replace it."`（未来验证规格、检测跨产件不一致、强制追溯、标出欠规格的工具只能帮已经掌握纪律的团队，不能替团队产生清晰度。）
10. **全书最终三原则与核心结论** `[PDF p.167 / 书 p.152]`：
    - 原话：`"Protect bounded contexts. Protect stable identifiers. Protect observable behavior. Clarity is not a nice extra. It is the constraint that determines whether software can evolve sustainably."`
    - 阐释：保护有界上下文、保护稳定标识符、保护可观测行为；清晰度不是锦上添花，而是决定软件能否可持续演化的根本约束。

---

### 3. 书里给的具体做法、步骤与案例

1. **反面案例：作者自己的志愿者管理系统（Volunteer Management System）** `[PDF p.160, 167 / 书 p.145, 152]`：
   - 经过：数年前用 AI 工具快速搭建，几周内就做出看似可用的应用。
   - 后果：作者自己都解释不清它为何如此运作、隐含了哪些假设、行为是否符合初衷；AI 给了很快的代码，却没给**信心（confidence）**——无法解释、无法验证、无法安全扩展。这直接催生了作者的 **AI Unified Process**。
2. **Table 10-1. Failure Modes（5 大实践失效模式与对策对照表，如实保留 PDF 截断标记）** `[PDF p.162 / 书 p.147]`：
   - **① `Vagueness`（模糊性）**：
     - 起因：规格中出现 `"normally"`、`"should"`、`"as needed"` 等含糊措辞；原文后半句存在截断（`AI [截断] interpretation. D [截断] another.`，大意为 AI 与开发者各自做出不同解释）。
     - 修复：原文存在截断（`R [截断] explicit rules. D [截断] outcomes and observable postconditions.`），核心是代之以显式规则、明确结果与可观测后置条件。
   - **② `O [截断] specification`（上下文指向过度规格化 Over-specification）**：
     - 起因：用例滑向描述数据库 schema、`UI [截断]` 与内部结构，架构一变就脆弱断裂（`T [截断] brittle when architecture changes.`）。
     - 修复：只聚焦外部可观测行为（`Keep specs focused on observable behavior only. I [截断] verified from outside the system, it does not belong in the spec.`——无法从系统外部验证的东西不属于规格）。
   - **③ `Weakened traceability`（可追溯性弱化）**：
     - 起因：原文截断（`R [截断] ID [截断] ignored. L [截断] behavior, and code are broken.`），需求/用例 ID 被忽视，行为与代码的链接断裂。
     - 修复：把稳定标识符视为结构性连接器而非装饰标签；不复用 ID（`Treat stable identifiers as structural connectors, not labels. N [截断] an ID R [截断] across all artifacts.`）。
   - **④ `AI [截断] specs`（绕过规格调用 AI）**：
     - 起因：不引用具体用例就直接让 AI `"improve this"`（`A [截断] to “improve this” without referencing a use case.`），代码优先思维从后门卷土重来。
     - 修复：让 AI 明确引用特定 Use Case ID，变更保持有意图且基于 diff（`AI [截断] reference a specific Use Case ID S [截断] intentional and diff-based.`）。
   - **⑤ `Frozen specifications`（冻结的规格）**：
     - 起因：代码改了但用例未同步更新，规格失去权威沦为过时文档（`Code changes without corresponding updates in use cases. T [截断] authority and becomes outdated documentation.`）。
     - 修复：先更新规格（该格截断严重，原文仅余 `S [截断] I [截断] is updated first. A [截断]`）。
3. **三层人工审查清单** `[PDF p.163 / 书 p.148]`：
   - ① 审查规格的清晰度、完整性与领域准确性；
   - ② 对照行为契约审查生成代码；
   - ③ 审查测试是否在验证规格真正陈述的内容，而非开发者或 AI 代理擅自假设的意思。
   - 明确 AI 辅助角色：检测产件间不一致、派生候选测试用例、指出缺失条件——但最终领域判断归人。
4. **团队引入的“高 ROI 破冰法”与渐进成熟路径** `[PDF pp.164–165 / 书 pp.149–150]`：
   - **切入点**：挑选系统中**行为已经存在争议或模糊不清的部分**（花 1 小时澄清用例 vs 事后花几天修补误解，迅速建立信任）。
   - **首份用例尺寸**：保持简短——一条清晰主流程 + 少量备选流程 + 显式后置条件；**由团队共同评审**而非单打独斗。
   - **初期目标**：不追求完美规格，而是养成“编码前先写下意图”的习惯。
   - **渐进成熟两阶段**：阶段 1 允许先“实现后补写规格”以显式化部分意图 → 阶段 2 转向“规格先行、派生测试、AI 基于结构化产件工作”，最终靠工作流本身而非孤立自律来维持纪律。
5. **给读者的 6 步最小起步实操练习** `[PDF pp.166–167 / 书 pp.151–152]`：
   1. 在熟悉系统中选一小块行为：有明确参与者、明确目标，且至少包含一条曾引发困惑或争论的规则。
   2. 写一份系统用例：前置条件 + 逐步主成功场景 + 至少一条备选流程 + 完成后必须成立的后置条件；篇幅短到别人评审不觉疲惫。
   3. 找**一位非编写者**一起评审（价值在此刻显现：隐含假设浮出水面、看似显而易见的术语需要定义、自以为达成共识的规则暴露出两种不同解释）。
   4. 达成一致后再实现它。
   5. 在代码与测试中引用该 Use Case ID。
   6. 后续行为变化时，先改用例再改代码（`"One use case is enough to start."`）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **志愿者管理系统反例与“更快制造混乱”精准映照本项目现状**：本项目靠多 AI 极速产出 1.4 万行规则代码、3 万行测试和 5.4 万行设计，看似基础设施完备，却在真实运行 `feat/s2-n1` 时爆出 754 人 10.5s/天、第 6 天全城渴死、60+ 食饮缺 `material`、`handles.mjs` 借豁免文件绕过静态正则门禁等问题——这正是“AI 给了很快的代码，却没给信心”。
2. **Table 10-1 的失效模式为本项目现有病灶提供精确病理命名**：
   - **过度规格化（Over-specification）**：近 35 次合并有 17 次被迫改旧验收测试，根本原因正是先期设计与验收条款把内部结构、字段细节锁得过死而非只锁“外部可观测行为与不变量”。
   - **冻结的规格（Frozen specifications）**：35 卷 5.4 万行 `docs/统一底层设计/` 脱离实现手感后变成“没人完全信任的庞大文档”——直接印证作者论断：“一小套维护良好的真源，远胜一大堆没人信任的详尽文档”。
   - **绕过规格让 AI 直接“improve this”**：多会话换班频繁，AI 丢失上下文后直接局部修补代码，累积出无人理解的 local fixes 与浅模块。
3. **“测试只能检验它被写来检验的东西 / 审查不可自动化”彻底解释了“假绿悖论”**：本项目曾堆出 5.9 万行 `tools/accept/`（`items.json`、`criteria.json`、`cases.json`、`scanclasses.json`、`detectors/*.mjs`）与 3 万行单测，依然挡不住按 bug 误差反算断言的假绿。这验证了核心教训：**工具与自动化测试只能强化已明确的意图，绝不能替代人类在意图层与真实游玩层的判断**。
4. **务实而非教条的分层纪律**：探索性脚本、临时性能基准测试（如定位 754 人 10.5s/天热点）不需要先写厚重规格；唯有长期演化的核心机制（L0 内核 `server-plugin/kernel/`、钱物守恒 `economy/ledger.mjs`、确定性重放 `saveDigest`、通用行为原语与 `world/` 本体契约）才必须守住“意图清晰、外部可观测行为一致”。
5. **【产品拍板】**：`docs/统一底层设计/` 35 卷中哪些应精简合并为唯一维护的核心行为契约、哪些直接删档，以及第一批用来做“1 小时意图澄清 + 真实游玩验证”的高争议核心玩法闭环选哪几项，需**【产品拍板】**。

#### 可复用
1. **“挑最模糊/最有争议的小闭环切入”的修复打法**：直接复用第 10 章的破冰法与 6 步实操逻辑，不做全仓库文档大重构，而是瞄准当前最痛的真实游玩故障（如“754 人多日生存不渴死 + `sim/sim-tiers.mjs` 分层降耗”或“`world/actions/core.json` 补齐核心通用原语动作”），先用极短篇幅写清前置条件、主流程、异常分支与可观测后置不变量，让非编写者（亮圳或另一审阅视角）过一遍暴露隐含假设（例如食饮必须具备的 `material` 契约），再落到规则层/数据表层修改并用真实游玩 + `tests/e2e/vertical-slice-smoke.test.mjs` 验收。
2. **“渐进成熟（先在修复中顺手对齐，再过渡到先对齐后写码）”路线**：契合本项目当前状态——不必停工重补全套历史文档；每次修 bug 或删孤岛桩（如清理 `E-ACT-WRITER-NOT-READY` 桩与 0 调用导出）时，同步删除或修正对应过时文档段落，逐步消除“冻结文档”，让留存文档恢复可信度。
3. **三层人工核对习惯（规格清晰性 / diff 行为一致性 / 测试防假绿）**：审 diff 时不靠堆新检测脚本，而是直接按书里 3 问人工把关：① 意图与规则不变量是否无歧义（同时核查不准硬编码红线）；② 代码 diff 是否真正在规则层/原语层满足预期；③ 测试是否验证了真实的外部可观测行为而非迎合 bug 凑绿。

#### 不适用/需警惕及理由
1. **不适用“全面推行 Use Case ID 绑定代码/测试 + 建设自动化规格追溯校验工具链”**：书中 6 步练习第 5 步及“The Road Ahead”展望了强 ID 引用与自动验证/追溯工具。在《无限原野》中这既违反**只许删和修，不新增门禁或审查层**红线（绝不能借此给正在通过 `SLIM-1B` 瘦身的 `tools/accept/` 添砖加瓦或再造新审查工具），也与数据驱动引擎架构相悖——通用原语引擎（`rx.mjs` + `world/` 数据表）是一套原语承载无限玩家意图的“一对多/多对多”结构，强行绑定“用例 ID ↔ 专属代码”反而容易滑向“为单个意图写特例分支”的硬编码违禁区。
2. **不适用教条化的“无例外每改必先写完整 System Use Case”**：在当前亟需打通可玩垂直切片、修复性能瓶颈与清理 0 调用孤岛的阶段，若要求任何调试、删除死代码或性能剖析都必须先走完整前置用例编写与评审流程，会重演本项目“67% 提交未碰游戏代码”的官僚化停滞；应当遵从作者同章的务实边界，只在**改动核心领域规则、跨模块数据契约或玩家核心可观测体验**时严守先对齐再改码。
3. **警惕拿“The Road Ahead（未来更强校验工具）”合理化过度工程**：牢记作者本人的忠告 `Tools can reinforce clarity. They cannot replace it.`——本项目当前最缺的不是更聪明的自动化审查器，而是把已有 1.4 万行游戏本体里的断链修通、把 6.2 万行冗余治理和过时文档删瘦，靠真实游玩检验游戏本身是否好玩、自洽、不崩。

---

