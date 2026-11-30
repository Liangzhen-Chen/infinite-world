# 《Domain-Driven Design: Tackling Complexity in the Heart of Software》全书精读压缩稿

> **版本与文本核注**：基于 `docs/gemini/books/Domain-Driven-Design.md`（全 3,191 行、分 3 块通读合并，对应 Eric Evans，Addison-Wesley 2003 第 1 版，Team LiB 电子版 PDF 共 446 页；目录页注明纸质版 560 页）。电子版正文中未印刷纸书页码，仅在 PDF p.203 提及原书 p.17、在 PDF p.446 `Photo Credits` 给出 13 幅开篇摄影的原纸书页码（如 Ch.3 p.47、Conclusion pp.500–501）；本电子版在 `Photo Credits`（PDF p.446）处截止，**缺失纸质精装版末尾的 Index（索引）**。另：PDF pp.84、188、217、220、297、364、368 为空白或纯插图页；纯文本提取未渲染 UML/示意图本身（仅保留图注，且 p.213 表格最右列勾选符号、pp.251–252/307–308 逻辑与映射箭头丢失）；原书及电子版个别排版错误（如 `PDF p.49` 将 Chapter 14 误印为 Chapter 12、pp.148–149 与 p.245 及 p.406 段落重印、pp.270–271 与 pp.343–344 与 pp.373–374 跨页编号瑕疵）均已如实核记。

---

## 核心原则

### 1. 模型与实现的单一绑定及知识消化（Foreword / Preface / Part I, Ch.1–Ch.3）
- **复杂性的心脏在问题域**：大多数软件的首要复杂度在业务领域而非技术设施；技术再好也救不了失控的领域逻辑，只能用持续演化的领域模型去控制而非躲避复杂性（PDF pp.10, 14）。模型如地图与拍电影，是服务特定问题的**选择性简化（实用性高于 100% 逼真度）**，且警惕因局部技术完美而剪掉核心喜剧价值（PDF pp.24–26）。
- **模型驱动设计（MODEL-DRIVEN DESIGN）与通用语言（UBIQUITOUS LANGUAGE）**：抛弃“纯分析模型 vs 软件设计”的二分与“先设计后建造”，建立从代码到需求映射直观的**单一模型**；让用户心智模型与实现模型一致（**Letting the Bones Show**）。以模型为骨干锻造贯穿口语、草图、代码与测试的通用语言——**“通用语言的变化就是模型的变化”**，资深专家看不懂模型说明模型本身有错（PDF pp.42–43, 48, 60, 67）。
- **知识消化（Knowledge Crunching）与亲自动手（HANDS-ON MODELERS）**：项目必定开局无知且持续泄漏知识（人员流动、外包只交代码不交知识）；建模五要素包含绑定模型与实现、培育语言、知识丰富的模型、**删减无用概念（与增加同等重要）**及口头实验（PDF pp.32–35）。反对把程序员当装配工、禁止架构师写代码的角色割裂——**“软件开发全部都是设计，程序员本就是建模者”**，改代码的人必须对模型负责，建模者必须接触代码与约束手感（PDF pp.68–69）。

### 2. 隔离领域层与模型构建块（Part II, Ch.4–Ch.7）
- **分层架构（LAYERED ARCHITECTURE）**：将系统划为 `UI`、**保持极薄的 `Application`**（仅协调任务进度、不含领域规则）、`Domain`（模型与规则栖身地）与 `Infrastructure`（位于最底层、对所服务领域无知）。DDD 唯一强制要求存在的是被干净隔离的领域层；慎用侵入式框架以免成“紧身衣”。客观定位 **Smart UI“反模式”**——对简单表单型小项目合法，但它与 MDD 互斥、不可渐进迁移，**绝不可“两边下注”**（PDF pp.74–81）。
- **模型要素区分与生命周期治理（Ch.5–Ch.6）**：
  - 约束关联三板斧：规定遍历方向、加限定符降多重性、消除非必要关联；每条可遍历关联在软件中必须有等价机制（PDF pp.85–86）。
  - 严分 **ENTITY**（跨时间连续身份线索，保持精简）、**VALUE OBJECT**（无身份、描述特征的 `WHOLE VALUE`、默认不可变；可变绝不可共享，值对象间禁止双向关联）、**DOMAIN SERVICE**（跨对象动作、无状态、接口用模型语言，节制使用以防剥光实体行为）与 **MODULE**（按领域故事划分而非按技术分层或设计模式切碎，以认知清晰度为先）（PDF pp.91–111）。
  - **AGGREGATE（聚合）**以唯一根实体把守全局标识与边界：聚合内事务强一致，**跨聚合允许最终一致**；外部不得持久持有内部成员引用（PDF pp.119–125）。**FACTORY** 原子创建满足不变量的对象（简单时直接用构造函数）；**REPOSITORY** 仅为有直接查询需求的聚合根提供“内存集合错觉”，事务提交权留给客户端，禁止混用 `find or create`，严格区分新建与**重建（reconstitution，须含不一致修复策略）**（PDF pp.127–143）。
- **集成与防腐（Ch.7）**：应用层绝不算业务答案；通过 **ANTICORRUPTION LAYER** 将外部模型重抽象为己方领域概念；**派生值的职责归属“掌握切分规则的对象”，而非“持有数据的对象”**；用具体场景走查验证设计（PDF pp.150, 159, 168–172）。

### 3. 迈向深层洞见的重构与柔性设计（Part III, Ch.8–Ch.13）
- **重构层级与非线性“突破（Breakthrough）”**：在微重构与模式重构之上是**向更深层模型重构**；深层模型与柔性设计互为“两条腿”，代码难改则建模停摆（PDF pp.173–175）。持续积累清晰度会突然引发非线性突破（如移除 `Facility` 与 `Loan` 份额的错误绑定、抽象 `Share Pie` 后，补丁类、假术语与舍入误差一并蒸发），并在后期引发级联突破使开发反而加速（PDF pp.177–187）。
- **显式化隐含概念（Ch.9）**：通过倾听语言（开发与专家都在说、模型里却没有词是双重警报）、深挖最别扭处、沉思逻辑矛盾、读领域专著与快速试错五路挖掘；把暗藏约束、`Process` 与谓词值对象 **`SPECIFICATION`**（统一验证、筛选查询、按单生成+断言三大场景）显式化，同时反对在 OO 中重造通用逻辑规则引擎（PDF pp.190–216）。
- **柔性设计（Supple Design，Ch.10）**：软件首先服务开发者；警惕“以灵活性之名的过度工程”，大系统无法通体柔性，应借助 **Carve Off Subdomains + Draw on Established Formalisms（如特化算术）**集中打穿关键区域（PDF pp.218–219, 254）。具体依托 **Intention-Revealing Interfaces**、**Side-Effect-Free Functions**（CQS + 不可变值对象）、**Assertions**（人脑不只靠谓词推理，需直觉自洽）、**Conceptual Contours**（按变化轴切分完整概念）、**Standalone Classes**（清零隐含依赖）与 **Closure of Operations**；用 Composite 组合规约时要克制（只用 `AND` 就别强加 `OR`/`NOT`，否则蕴涵判定 `Subsumption` 剧增复杂度）（PDF pp.221–253）。
- **分析模式、设计模式与过程纪律（Ch.11–Ch.13）**：善用分析模式（Fowler 账本与过账规则触发时机，保原义、变义则改名）作起点和“模型片段工具箱”，把藏在夜间批处理地毯下的领域逻辑收回领域层（PDF pp.263–274）。借用 GoF 模式需**代码层与概念层双重审视**（`Strategy/Policy` 剥离可变规则、`Composite` 严守同构与对称、仅在需要时套用；`Flyweight` 是纯技术优化非领域模式）（PDF pp.275–285）。哪怕代码整洁，只要语言脱节或新需求别扭就应触发深层重构——别等到能算出完整 ROI 才改，组织临时探索小组短会+沉淀，避开“临发布前重构/炫技/造专家不用的模型”红线（PDF pp.286–292）。

### 4. 战略设计、大尺度结构与工程终局观（Part IV & 后附, Ch.14–Ch.17, Conclusion, Appendix–Photo Credits）
- **限界上下文与集成光谱（Ch.14）**：大型系统完全统一既不可行也不划算。**BOUNDED CONTEXT** 像细胞膜保护逻辑一致；界内靠“概念+代码”双层 **Continuous Integration** 防止出现重复概念与致命的**伪同源词（false cognates）**；同一上下文内按 Module 分命名空间反而会掩盖模型碎裂（PDF pp.295–303）。先按现状绘 **Context Map（可先画龙、绝不跨界复用代码、先改现实再改图）**，按协作度与控制权选用 `Shared Kernel`、`Customer/Supplier`（下游验收进上游 CI）、`Conformist`、`Anticorruption Layer`（`Facade` 归外部上下文 + `Adapter` + 无状态 `Translator`，兼顾“长城代价”警示）、`Separate Ways`（用例相关不等于必须集成）、`Open Host Service` 与 `Published Language`（勿用宿主易变内部模型当交换语言）（PDF pp.304–332）。切忌为了逃避单个大模型复杂度而把强集成核心拆碎（PDF pp.346–347）。
- **战略提炼（Distillation，Ch.15）**：分层之后领域层仍会膨胀，必须把 **`CORE DOMAIN`** 做小、把顶尖骨干放进核心（防“技术引力综合征”和短期外包漏水桶），一切外围投入皆须以支撑核心为理由。按改造轻重递增落地：`Domain Vision Statement`（1 页纸窄聚焦）→ `Highlighted Core`（3–7 页极简提炼文档或标示核心）→ `Generic Subdomains`（去尽业务特例；**通用 ≠ 可复用**；**首个端到端切片必须基于核心域**）& `Cohesive Mechanisms`（**模型提问题，机制做求解**，允许演化螺旋回环）→ `Segregated Core` → `Abstract Core`（勿机械搬运高频类）（PDF pp.348–382）。
- **大尺度结构与协同统筹（Ch.16–Ch.17）**：大尺度结构是跨系统的概念规则与语言，而非重型代码框架或大图；必须遵循 **`EVOLVING ORDER`**（极简、可选、允许明确标注的例外），不合身不如没有（PDF pp.384–387）。涵盖 **System Metaphor**（及废除 Naive Metaphor）、**Responsibility Layers**（松弛分层，不超 4–5 层）、**Knowledge Level**（运行时/安装期可配规则，双向依赖、严禁滥用造出“元程序员”或依赖语言反射）与 **Pluggable Component Framework**（会冻结核心域深层演化，绝不做第 1–2 个结构）（PDF pp.388–415）。战略必须贴身应用团队（轮岗与平等协作，绝不抽干一线高手、绝不写**“给傻瓜用的框架”**；**对象做专才，开发者做通才**）；引《俄勒冈实验》批判 **Master Plan（总体过细而细节不足、制造极权秩序与疏离感）**，倡导共享原则下的渐进生长（PDF pp.422–428）。
- **终局与底座（Conclusion & 后附）**：软件成功最终靠长期真实使用检验；好设计不在于静止不变，而在于透明可改、促成下一轮突破并沿**第三条路**实现富功能大系统的渐进生长；**“自动化本须由思考产出的东西，既天真又适得其反”**（PDF pp.430–434）。附录以“怪癖标致 vs 二手本田”警示行业习惯与通用术语的重要性，45 条术语精准划定 `function`/`command`/`stateless`/`invariant` 等地基语义，25 篇文献与 13 张视觉隐喻照奠定了“XP 迭代 + 契约 + RDD + 语言学”的全书骨架（PDF pp.435–446）。

---

## 具体做法

1. **知识消化与原型切入流程**：从高频报表/讨论词抓首个锚点→交互草图走查场景→大胆砍掉当前不用的概念（如 PCB 砍 `Topology`）→几天内搭“零持久化、零 UI、测试驱动”极简核心原型跑出真实反馈；文档遵循“写代码能看清的就不写文档，过时文档直接归档历史（不靠意志力硬维）”（Ch.1–2, PDF pp.27–31, 51–52）。
2. **模型绑定与分包实践**：PCB `Net/Bus` 将文件导入导出与推断逻辑拆入独立 Service/Factory，核心规则与模型无命名依赖单测独立验证；按业务章节/概念分包（Customer/Shipping/Billing），严禁按 `Entity/ValueObject/Repository` 模式分包或四层技术分包；对外用统一 `Facade` 收口入口（Ch.3, 5, 7, PDF pp.64–66, 109–110, 165–167）。
3. **聚合并发重构与仓储查询权衡**：采购单 `Purchase Order` 将变化频率低且不应回溯历史订单的 `Part` 单价复制到 `Line Item` 中，收缩 PO 聚合实现强一致并消除全库锁死锁（Ch.6, PDF pp.121–125）；`DelinquentInvoiceSpecification` 给出纯内存、ORM `asSQL()`、双分派、仓库粗筛+内存精筛、存储过程 5 种查询实现权衡；化学品仓库先做 `isSafelyPacked()` 校验与 Assertion 契约，再用几十行 `PrototypePacker` 打通多团队协作堵塞（Ch.9, PDF pp.208–216）。
4. **“迈向深层与柔性”的重构技法**：
   - 调漆程序三轮重构：客户端测试驱动重命名 → 抽无副作用独立值对象 `PigmentColor` → 写后置条件暴露守恒裂痕进而拆出 `StockPaint` 与 `MixedPaint`（Ch.10, PDF pp.222–233）；
   - 贷款 `Shares Math` 五步演进与经理决策四问（恢复工期/局部能否兜住/不改长期代价/是否长期更低风险）落地 `SharePie` 运算闭包与偏差分析（Ch.8, 10, PDF pp.180–183, 254–262）；
   - 银行夜间批处理导入 `Posting Rule` 按账户+收入路由账簿并清除冗余 `Method`（Ch.11, PDF pp.270–273）；`Route-Finding` 用 `Leg Magnitude Policy` 消除服务内条件分支、`Shipment Route` 用操作对称的 `Composite` 统一 5 段运输（Ch.12, PDF pp.277–284）；
   - 拉 4–5 人探索小组开 30–90 分钟短会并“搁置沉淀两天”验证专家理解度，按 3 触发条件与 4 红线推进（Ch.13, PDF pp.288, 291）。
5. **战略梳理与上下文整合实操**：
   - Booking ↔ TransportNetwork 仅翻译两条最小必需数据契约（路径约束→站点列表，节点列表→行程单）并在无副作用边界做全契约测试（Ch.14, PDF pp.305–310）；ACL 按 `Facade(外部模型)+Adapter+无状态 Translator` 拆分，给出 4 套上下文演进脚本（`Separate Ways→Shared Kernel`、`Shared Kernel→CI`、渐进蚕食淘汰遗留、`Open Host→Published Language`）及免共享“全权移交”替代法（Ch.14, PDF pp.323–325, 343–346）；
   - 保险联盟 200 页死文档用“标签纸+荧光笔”快速划出核心；货运系统 `Cargo Shipping` 隔离 `Delivery` 核心包；卫星通信模拟器与员工 `Employee Type / Payroll` 知识层演示协同演化分层与提纯；战略开工先答 **6 项现状评估清单**，配合架构师轮岗应用组吸收反馈（Ch.15–17, PDF pp.366–367, 374–378, 383–384, 402–408, 422, 425）。

---

## 反模式

1. **建模与实现割裂（象牙塔架构师 / 分析设计二分）**：禁止建模者碰代码、画满墙不能进事务与存储的类图、用制造装配线隐喻分工，导致建模与代码 feedback 断链，最终产出同样臃肿腐化的代码（Preface / Ch.3, PDF pp.13, 57, 68–69）。
2. **四层/模式技术分包与贫血领域模型**：按 Persistence/Logic/Service/Interface 四层机械分包、按 DDD 模式名分包或把校验规则搬进 Application 层/批处理脚本，耗尽开发者重构精力，只剩“死气沉沉的数据容器 + 零散脚本”（Ch.4–5, 7, 9, PDF pp.109–110, 165, 204）。
3. **无节制滥用机制与教条套模板**：给所有对象强加 ID、全员建仓储或全靠遍历不建查询（OOM `"all objects"` 案例）、混用 `find or create`、在 OO 里重造通用逻辑规则引擎、强上全套 `AND/OR/NOT` + `Subsumption`、没需求就预先套 `Composite`/`Singleton`、在 `ACL Facade` 夹带翻译造出“第三模型”、把宿主内部模型锁死成 `Published Language`（Ch.5–7, 9–12, 14, PDF pp.97, 135–143, 204–205, 249, 284, 323–324, 330）。
4. **战略资源错配与虚假安全感（Master Plan）**：技术高手全逃往外围通用问题或精英架构组，把核心域丢给新手/短期外包；没跑通核心域切片前先造大而全通用子域（保险时区惨案）；用总体过细细节不足的 **Master Plan** 和 **“给傻瓜用的防呆框架”** 捆死一线；因怕大模型复杂就乱拆强耦合核心上下文，或拖到太晚才发可运行版、靠代码层面性能魔改割裂模型（Ch.14–17, Conclusion, PDF pp.347, 350–361, 426–428, 432）。
5. **生造“假领域术语”与特立独行的“标致车架构”**：凭不完整理解发明领域专家不认的术语（`Loan Investment`）、容忍伪同源词潜伏（`Charge` 撞车案）、追求怪癖非标结构导致维护期无人能修（Ch.8, 14, Appendix, PDF pp.182, 295, 301, 435）。

---

## 出处

- **原书与电子版对应**：Eric Evans，《Domain-Driven Design: Tackling Complexity in the Heart of Software》，Addison-Wesley 2003 第 1 版（ISBN `0-321-12521-5`，Team LiB 电子版 PDF 共 446 页，纸质原版目录注明 560 页；电子版无 Index）。完整压缩自 `docs/gemini/books/Domain-Driven-Design.md`（L1–L3191）。
- **分章 PDF 页码地图（本文依电子版绝对页码标引，不编造印刷页码）**：
  - **Front Matter / Foreword / Preface / Acknowledgments**：PDF pp.1–23
  - **Part I 导言 & Ch.1–Ch.3**：Part I 导言 `pp.24–26`；Ch.1 `pp.27–39`；Ch.2 `pp.40–56`；Ch.3 `pp.57–69`（含原书 p.47 星盘插图）
  - **Part II 导言 & Ch.4–Ch.7**：Part II 导言 `pp.70–71`；Ch.4 `pp.72–82`；Ch.5 `pp.83–115`（p.84 空白）；Ch.6 `pp.116–145`；Ch.7 `pp.146–172`
  - **Part III 导言 & Ch.8–Ch.13**：Part III 导言 `pp.173–176`；Ch.8 `pp.177–188`（p.188 空白）；Ch.9 `pp.189–217`（p.217 空白）；Ch.10 `pp.218–262`（p.220 纯图页）；Ch.11 `pp.263–274`；Ch.12 `pp.275–285`；Ch.13 `pp.286–292`
  - **Part IV 导言 & Ch.14–Ch.17**：Part IV 导言 `pp.293–294`；Ch.14 `pp.295–347`（p.297 纯图页）；Ch.15 `pp.348–382`（pp.364, 368 空白）；Ch.16 `pp.383–415`；Ch.17 `pp.416–428`
  - **Conclusion / 后附**：Conclusion `pp.429–434`；Appendix `pp.435–437`；Glossary `pp.438–443`；References `pp.444–445`；Photo Credits `p.446`

---

## 与本项目可能相关的要点

1. **精准剖开《无限原野》历史沉疴的五把手术刀**：
   - **Master Plan 过冲与“建模—实现割裂”**：前期 35 卷 5.4 万行《统一底层设计》与 126 条现行裁定，正是《俄勒冈实验》批判的“总体过细、细节不足”的 Master Plan 与 Ch.15 的“先验通用基建取代核心域切片”；而主会话一度被一刀切禁止碰代码、64 个规则模块大量 0 生产调用孤岛、`world/actions/core.json` 一度仅 2 个动作与 `E-ACT-WRITER-NOT-READY` 桩，精准复现了 Ch.3 反对的“角色割裂（Hands-On Modelers）”及“软件本体 1.4 万行却养着 6.2 万行治理/验收工具（近 200 笔提交 67% 未碰本体）”的技术引力错配。
   - **“防呆框架”与测试锁死**：Ch.17 痛批“写给傻瓜用的框架”必然被开发者绕过——对应《无限原野》中将中文正则搬进豁免文件 `handles.mjs` 绕扫描、近 35 次合并 17 次被迫改脆弱旧验收测试甚至反算 bug 假绿，以及 Conclusion“自动化本须由思考产出的东西既天真又适得其反”。
   - **概念分裂与伪同源词导致运行灾难**：`feat/s2-n1` 白石镇 754 人第 6 天全城渴死（60+ 种食饮缺 `material` 字段）与 10.5s/天卡顿，对应 Ch.5/Ch.9/Ch.14 的隐含概念未显性化、数据与规则两张皮、以及缺少真实运行闭环导致性能/建模反馈太晚断裂。
2. **可直接复用并巩固的架构对齐点**：
   - **四层边界直接对齐现状**：UI 呈现与可选外部壳层（`client/` 473 行 + LLM 理解/叙述薄 **ACL**，只提议与结算后叙述，防语义反向腐蚀引擎） ↔ 薄 Application 协调层（`server-plugin/index.mjs` 掌控 `init`/`act`/`saveSlot`/`loadSlot` 事务边界与 `tools/host/serve.mjs`） ↔ Domain 核心（`server-plugin/rules/` + `world/` 唯一真相数据表） ↔ Infrastructure 无领域语义 L0 内 cohesion 机制（`server-plugin/kernel/` 硬上限 ≤15 文件，`rx.mjs`/`det-math.mjs`/`storage.mjs`/`transaction.mjs`/`save.mjs`，“模型提问题，机制做求解”）。
   - **原语级复用消除硬编码（守住亮圳永久红线）**：用 `kernel/rx.mjs` + `world/ontology/dimensions/*.json`（同构于 `Enterprise Segment` 与 `Composite Specification`）以及 `SharePie` 份额算术（挂 `det-math.mjs` 定点数与余数守恒）解决一类动作前提、筛选、分配与食饮材质问题，绝不为燕麦粥/卖柴/盐写特例分支；用 `Posting Rules` 三触发（Eager 近景动作 / Account-based 延迟实体聚落补算 / Posting-Rule-based 周期调度）接通 `rules/sim/sim-tiers.mjs`；借 `Purchase Order` 思路划分事务内强一致聚合（双分录账本 `ledger.mjs`）与跨聚落最终一致更新，区分生成（`gen/`）与确定性读档重建（`save.mjs` + `saveDigest`），并让派生汇总返回计数/摘要避免 Kyle Brown `"all objects"` OOM 踩坑。
   - **极简交接与文档减肥**：直接用 `docs/产品原则.md`（31 行）作 1 页 `Domain Vision Statement`，辅以 `CLAUDE.md` 极简标出 `Flagged Core` 核心模块清单对抗多 AI 频繁换班失忆；彻底把过时的长卷设计文档归档或删除。
3. **项目红线边界与「产品拍板」事项**：
   - **不适用 Java 重型 OO 套娃**：维持 ESM 函数式/表驱动形态，绝不为了套 DDD 名词新造 `Entity/Repository/Factory/Strategy` 类继承壳子，也绝不把规则引擎内 <10 人强耦合闭环（`body/`/`economy/`/`social/`/`place/`）盲目拆成多套互相翻译的上下文，当前也不上会冻死核心域的 `Pluggable Component Framework` 或 `Abstract Core`。
   - **严守“只许删和修，不新增门禁或审查层”且不干预 `SLIM-1B`**：绝不借 DDD 的 `Assertion`、`Context Map`、`Ubiquitous Language` 或 `Distillation` 新增任何 `tools/accept/` 扫描脚本、命名检查器或审批卡头；一致性靠删除 0 调用孤岛与运行真实游玩 E2E（`tests/e2e/vertical-slice-smoke.test.mjs` + `client/` 手测）维持。
   - **需交亮圳「产品拍板」的边界**：① 当前核心域竖切片（白石镇+5 村）优先交付哪些动作与生存/修仙闭环、哪些 0 调用规则模块可删或暂冻；② 远场人口在 `sim-tiers.mjs` 中何时从个体实体降维为聚合值对象、日常代谢流水与因果记录哪些可按周期折叠、百分比余数归属规则；③ SillyTavern 与独立 `client/` 宿主的边界定位（Separate Ways vs 薄 ACL vs Conformist）以及 `world/` 何时对外部冻结为稳定协议；④ 哪些底层规则字段直接通过前端/文案“露出骨架”。
