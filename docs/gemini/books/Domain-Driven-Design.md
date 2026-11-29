# 《Domain-Driven Design: Tackling Complexity in the Heart of Software》逐页精读骨架

- **作者**：Eric Evans
- **来源**：`F:/dnd-tmp/books/Eric Evans 2003 - Domain-Driven Design - Tackling Complexity in the Heart of Software.pdf`
- **实际版本**：Addison-Wesley 2003 第 1 版（446 页）
- **完整性与异常披露**：完整可读（446 页、0 空页、879,389 字符，含 Foreword + Preface + Parts I–IV, Ch.1–17 + Conclusion + Appendix + Glossary）。
- **阅读范围**：全部 11 个阅读单元（第 1 页至第 446 页，100% 逐页覆盖、无跳读）
- **完成时间**：2026-11-29 17:05 UTC

---

<!-- unit:u00 pages:1-56 -->

> **版本与文本完整性说明**：本单元对应 Addison-Wesley 2003 第 1 版（ISBN `0-321-12521-5`，Team LiB 电子版 PDF 共 446 页，目录页注明纸质版 560 页）的 `PDF pp. 1–56`。本电子版原文未印纸质版正文页码，故下文统一以 `[PDF p.X]` 精确标注；原文中所有 UML/示意图（`Figure 1.1`–`1.10`、`Figure 2.1`–`2.5`）在纯文本提取中仅保留图号与图题，图形本身未渲染，下文均已如实注明并严格依据正文描述还原，绝不编造。原文存在若干排版连字符（如 `over-came`、`muchneeded`、`misinter-preted`、`un-ambiguously`、`in-sight`、`else-where`、`over-booking`、`over-whelm`）以及一处明确章号误印（`PDF p. 49` 将 Chapter 14 误印为 Chapter 12），均已在对应条目中如实注明。

---

## Front Matter、Foreword & Preface（PDF pp. 1–23）

### 1. 本章具体在讲什么

这一部分涵盖全书的出版信息、内容导览、完整目录、同行赞誉、Martin Fowler 序言、Eric Evans 前言以及致谢，确立了整本书的问题意识、方法论定位与读者路线图：

1. **封面/封底简介与完整目录（PDF pp. 1–6）**：交代本书于 2003 年 8 月 20 日由 Addison-Wesley 出版（版权声明 2004，首印 2003 年 8 月），目标读者是面对复杂领域的面向对象开发者、系统分析师与设计师；列出了 16 项核心议题，并呈现全书四大部分（Part I–IV，共 17 章）+ Conclusion + Appendix（模式写法）+ Glossary + References + Photo Credits（原书 p. 517）的完整目录结构。
2. **版权页、献词与行业赞誉（PDF pp. 7–9）**：记录图书编目信息与对父母的献词；收录 Kent Beck、Ralph Johnson、Ward Cunningham、Kyle Brown、Dave Collins、Luke Hohmann 六位软件工程领军人物的推荐语，共同指出本书与极限编程（XP）兼容、系统化了领域逻辑构建之道。
3. **Martin Fowler 序言（Foreword，PDF pp. 10–11，p.11 为空白页尾）**：点出软件复杂性的本质来自问题域自身，提出“好领域模型是控制复杂性的钥匙”，并高度提炼出本书两大基石：概念与实现不可分离、领域模型不是“先设计后建造”而是随发布后演化成长。
4. **Eric Evans 前言（Preface，PDF pp. 12–21）**：分六个小节展开全书立意：
   - *Contrasting Three Projects*（p.13）：用三个亲历的真实项目对比，说明缺乏模型、善用模型、以及“建模与实现割裂”三种截然不同的命运。
   - *The Challenge of Complexity*（p.14）：指出大多数应用的头号复杂性在业务领域而非技术设施，给出全书两大前提。
   - *Design Versus Development Process*（pp.15–16）：打破“设计书不谈流程、流程书不谈设计”的人为边界，说明本书以敏捷/XP 为语境，阐明迭代开发与专家协作两大前提，并辩证剖析 XP 极简主义被误读的隐患。
   - *The Structure of This Book*（pp.17–18）：逐一说明 Part I（让模型运转）、Part II（模型驱动设计构建块）、Part III（迈向更深洞见的重构）、Part IV（战略设计三元组：上下文、提炼、大尺度结构）的逻辑递进，以及采用真实案例与“模式”体裁的理由。
   - *Who Should Read This Book*（p.19）：界定面向中高级开发者、分析师、技术型项目经理的阅读建议与跳读路线（必读 Part I 导言 + Ch.1；核心 Ch.2、3、9、14）。
   - *A Domain-Driven Team*（pp.20–21）：强调团队共同将领域模型置于讨论中心所带来的倍增效应。
5. **致谢（Acknowledgments，PDF pp. 22–23）**：回溯逾四年成书历程，列出评审社区（硅谷模式组、伊利诺伊大学 Ralph Johnson 阅读组）、关键合作者（Josh Kerievsky 引入亚历山大模式格式及 1999 年 PLoP 指导奠定 Part II 雏形，Martin Fowler、Kyle Brown、Ward Cunningham、Rob Mee 等）以及其化学反应动力学硕士导师对“建模即建模”思维的启蒙。

### 2. 核心观点、原则与原话要点（附页码）

1. **领域学习贯穿全程而非只在开局** `[PDF p. 9]`：Ralph Johnson 在赞誉中点明，本书不是关于画领域图的，而是关于思维方式、谈论领域的语言以及随认知演进组织软件；*"learning about your problem domain is as likely to happen at the end of your project as at the beginning, and so refactoring is a big part of his technique."*（对问题域的学习发生在项目后期的可能性与初期一样大，因此重构是核心技法）。
2. **复杂性的心脏在问题域，只能控制不能躲避** `[PDF p. 10]`：Martin Fowler 指出 *"the heart of this complexity is the essential intricacy of the problem domain itself... your software cannot dodge this complexity—all it can do is control it."*（复杂性的核心是问题域本身的本质错综复杂，软件无法躲避，只能通过超越表象、提供底层结构的好领域模型来控制）。
3. **概念与实现绝不可分离** `[PDF p. 10]`：Martin Fowler 强调 *"in domain modeling, you shouldn't separate the concepts from the implementation."*（有效建模者既能与会计在白板交流，也能与程序员写 Java）。首要原因在于：领域模型的最大价值是提供连接领域专家与技术人员的通用语言（ubiquitous language）。
4. **否定“先设计后建造”，强模型是演化出来的** `[PDF p. 10]`：Fowler 反对分阶段的 *"design, then build"* 思维，指出真正强大的领域模型随时间演化，即便最有经验的建模者也是在首个版本发布之后才获得最佳洞见。
5. **诚实面对失败与教训** `[PDF p. 10]`：Fowler 特别推崇 Evans 不装作全知全能，敢于讲述失败与受挫的真实项目，并从中提炼经验。
6. **本书两大核心前提** `[PDF p. 14]`：
   - *"For most software projects, the primary focus should be on the domain and domain logic."*（对大多数软件项目而言，首要关注点应是领域和领域逻辑。）
   - *"Complex domain designs should be based on a model."*（复杂的领域设计应当基于一个模型。）
7. **技术再好也救不了失控的领域复杂性** `[PDF p. 14]`：当领域复杂性未在设计中系统处理时，底层网络、数据库等技术基础设施构思得再精良也无济于事（*"it won't matter that the infrastructural technology is well conceived"*）。
8. **设计与开发流程密不可分** `[PDF p. 15]`：*"design and process are inextricable. Design concepts must be implemented successfully or else they will dry up into academic discussion."*（设计概念必须成功落地，否则会枯萎为学院派空谈）。
9. **实践 DDD 的两项流程前提** `[PDF p. 15]`：
   - **迭代开发**（*Development is iterative*）；
   - **开发者与领域专家保持紧密且持续全生命周期的协作**（*Developers and domain experts have a close relationship... must continue throughout the project's life*）。
10. **警惕对 XP“极简主义”的误读（红旗警告）** `[PDF pp. 15–16]`：反对沉重静态文档与“分析瘫痪”（*analysis paralysis*）是对的，但 *"Each person has a different definition of 'simplest.' ... developers without solid design principles will produce a code base that is hard to understand or change—the opposite of agility."*（缺少扎实设计原则的持续重构会造出难懂难改的代码——与敏捷背道而驰）；同时警惕 *"the attempt to avoid overengineering can develop into another fear: a fear of doing any deep design thinking at all."*（对过度设计的恐惧演变为对一切深度设计思考的恐惧）。XP 最适合拥有敏锐设计感的开发者，DDD 与敏捷互相强化。
11. **战略设计三元组** `[PDF p. 17]`：面对复杂系统、大组织和外部/遗留系统，Part IV 聚焦三大系统级原则：**上下文（context）**、**提炼（distillation）**与**大尺度结构（large-scale structure）**。
12. **团队级回报：打破僵化为遗留系统的宿命** `[PDF p. 20]`：*"Domain-driven design is a difficult technical challenge that can pay off big, opening opportunities just when most software projects begin to ossify into legacy."*（DDD 是一项高难度技术挑战，但回报巨大——就在大多数项目开始僵化为遗留系统的关口，它反而打开新的可能性）。
13. **建模的普适性** `[PDF p. 22]`：Evans 在致谢中回忆从化学反应动力学数学建模得到的启发：*"Modeling is modeling"*（建模之道相通）。

### 3. 书里给的具体做法、步骤与案例

1. **三项目成败对照案例（Contrasting Three Projects）** `[PDF p. 13]`：
   - **反例 A（无模型的 Web 交易系统）**：初期凭感觉快跑（*flying by the seat of their pants*），因为软件简单所以首版交付很快、期望暴涨；但缺乏领域模型和共同语言、设计无结构。Evans 评估 v2 时领导层不认同其诊断而婉拒；一年后团队被业务逻辑彻底压垮（原文排版连字符 `over-came`），无法交付 v2，首版过早僵化为高维护遗留系统。
   - **正例 B（持续演进的机构交易员应用）**：同样在复杂领域，初期只交付温和的简单应用，但重视领域设计；之后连续加速，每次迭代都在前版基础上打开整合与扩展的新机会。核心做法是：持续精炼敏锐的领域模型并将其直接表达在代码中，使代码越来越容易修改和扩展，形成正向良性循环。
   - **反例 C（建模与实现割裂的全球企业系统）**：工具好、懂业务、也认真建模，但**错误的角色划分将建模与实现割裂**（*a poorly chosen separation of developer roles disconnected modeling from implementation*），深入分析未能落进设计；业务对象细节设计不够严谨以致无法组合；开发者水平不均且不懂如何把模型对象做成可运行的实用软件，反复迭代代码零改善。多年后被迫放弃雄心和模型聚焦，退守平庸。
2. **推荐的阅读与落地路径** `[PDF p. 19]`：
   - 全体读者先读 Part I 导言与 Chapter 1；
   - 全书核心主干章节为 **Ch.2、Ch.3、Ch.9、Ch.14**；
   - 有基础的速览者可读标题与加粗正文；非常资深的读者可略读 Part I–II，主攻 Part III（深度重构）和 Part IV（战略设计）；
   - 配套补充代码与社区讨论地址：`http://domaindrivendesign.org` `[PDF p. 17]`。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **反例 C 精准照见本仓库的核心病灶**：本仓库先期写就 35 卷 5.4 万行设计文档（`docs/统一底层设计/`）和 64 个规则模块（`server-plugin/rules/`），主会话曾被一刀切禁止碰代码，由多个子代理按卡零散实现——这正是 Evans 警示的“角色割裂导致建模与实现脱节、反复迭代难以形成可组合的高质量运行软件”。当前必须彻底结束“先大设计再建造（design, then build）”惯性，转向 Fowler/Evans 倡导的“首个真实可玩切片先跑通→由真实游玩反馈驱动模型与代码共同演化”。
  - **敏捷极简与深度设计的平衡**：在清理臃肿治理层的同时，既不能陷入先期 35 卷设计的“分析瘫痪”，也不能滑向反例 A 的“凭感觉乱改、为单个场景打补丁”（严格守住亮圳“不准硬编码、修复落在规则层/原语层”红线）。
- **可复用**：
  - **“把领域模型移到团队讨论中心”的协作方式**：面对主会话 + Sonnet/DeepSeek/Haiku/Opus/Gemini 多会话换班的架构漂移问题，可用精简且与代码强一致的领域概念骨架（直接对齐 `server-plugin/rules/` 与 `world/` 真实结构）替代冗长分散的二手文档，降低跨会话认知成本。
  - **诚实复盘失败样本**：借鉴 Evans 不粉饰失败的态度，把 `feat/s2-n1` 754 人推进 10.5s/天、第 6 天全城渴死（60+ 种食饮缺 `material` 且未接 `sim-tiers.mjs`）作为核心反馈案例，直接驱动规则层和世界数据修复。
- **不适用/需警惕及理由**：
  - **不要照搬书中的纯 Java 面向对象模型实现形态**：本书默认 OO 类体系，而《无限原野》采用“零领域语义 L0 内核（`server-plugin/kernel/`，硬上限 ≤15 文件）+ 函数式/表驱动规则层（`server-plugin/rules/`）+ JSON 世界数据（`world/`）”，以保证双分录守恒与 `saveDigest` 逐字节确定性重放；借鉴的是其领域建模原则，而非套用重型类继承树。
  - **警惕借“领域设计严谨性”新增审查层**：严守亮圳 2026-11-29 硬规矩——**只许删和修，不新增门禁或审查层**，不干预正在跑的 `SLIM-1B`；不得因为读了 DDD 前言就新设“模型一致性评审卡/门禁”。

---

## Part I 导言：Putting the Domain Model to Work（PDF pp. 24–26）

### 1. 本章具体在讲什么

Part I 的开篇导言奠定了整部 Part I（Ch.1–3）的理论总纲：

1. **地图隐喻与“领域/模型”的基本定义（PDF pp. 24–25）**：以一幅 18 世纪中国世界地图（中国居中占绝大部分、外国草草带过）开篇，说明一切地图都是服务特定意图的模型；进而界定什么是软件的“领域”（domain）与“模型”（model），澄清“模型不是某张图，也不是追求 100% 逼真现实，而像拍电影一样按用途选择性抽象”。
2. **DDD 中模型的三大用途（The Utility of a Model in Domain-Driven Design，PDF p. 25）**：提炼出将贯穿 Ch.1–3 的三大支柱——绑定模型与实现（Ch.3）、作为通用语言骨干（Ch.2）、作为提炼后的知识（Ch.1）。
3. **软件的心脏（The Heart of Software，PDF pp. 25–26）**：直指软件工程界的普遍偏航——优秀技术人员往往逃避“杂乱”的业务领域而沉迷技术框架；借喜剧演员 John Cleese 拍摄《巨蟒与圣杯》被剪辑师换掉搞笑镜头的真实轶事，警示项目不能因追逐局部技术完美而丢掉核心价值；最后指出驾驭现实领域的复杂性本身就是极具成就感的高阶技术挑战。

### 2. 核心观点、原则与原话要点（附页码）

1. **模型的本质是面向特定问题的选择性简化** `[PDF p. 24]`：*"A model is a simplification. It is an interpretation of reality that abstracts the aspects relevant to solving the problem at hand and ignores extraneous detail."*（模型是对现实的一种解释，它抽象出与解决手头问题相关的方面，忽略无关细节）；也是 *"a selectively simplified and consciously structured form of knowledge"*（有选择地简化、有意识地结构化的知识形态）。
2. **领域的定义** `[PDF p. 24]`：*"That subject area to which the user applies the program is the domain of the software."*（用户应用该程序的主题活动领域就是软件的领域——既可能是有形物理世界如航空订票，也可能是无形概念如会计金融，仅极少数如源码控制系统以软件开发自身为领域）。
3. **模型 ≠ 图表，也 ≠ 专家脑中的原始知识** `[PDF p. 25]`：*"A domain model is not a particular diagram; it is the idea that the diagram is intended to convey. It is not just the knowledge in a domain expert's head; it is a rigorously organized and selective abstraction of that knowledge."*（图表、精心编写的代码、自然语言句子都可以表达和传递模型）。
4. **建模如拍电影，追求的是实用性（utility）而非逼真度（realistic）** `[PDF p. 25]`：*"Domain modeling is not a matter of making as 'realistic' a model as possible... It is more like moviemaking, loosely representing reality to a particular purpose... a domain modeler chooses a particular model for its utility."*（哪怕纪录片也不放未剪辑的生活全貌，建模者为实用目的而取舍）。
5. **模型在 DDD 中的三大基本用途** `[PDF p. 25]`：
   - **塑形实现（Ch.3）**：*"The model and the heart of the design shape each other."*（模型与设计核心彼此塑造，确保分析成果落入可运行程序并助力后续维护）。
   - **语言骨干（Ch.2）**：*"The model is the backbone of a language used by all team members."*（开发者与专家无需翻译直接沟通，并借人类自然语言能力反过来精炼模型）。
   - **提炼知识（Ch.1）**：*"The model is distilled knowledge."*（团队达成共识的领域知识结构，早期软件运行体验可回流反馈建模）。
6. **软件的心脏与技术人逃避领域的红旗警告** `[PDF pp. 25–26]`：*"The heart of software is its ability to solve domain-related problems for its user. All other features, vital though they may be, support this basic purpose."* 警告：大多数有才华的技术人员偏爱可量化的纯技术难题，嫌业务领域“脏乱”，于是去堆砌精巧框架企图用技术解决领域问题、把领域学习推给别人——*"Complexity in the heart of software has to be tackled head-on. To do otherwise is to risk irrelevance."*（必须直面软件心脏处的复杂性，否则将面临变得无关紧要的风险）。
7. **驯服现实复杂性本身是顶尖技术能力** `[PDF p. 26]`：正如众多科学学科把“复杂性”视作最激动人心的前沿，把从未形式化的复杂现实提炼为清晰模型同样是极高阶的技术挑战，能显著提升开发者在陌生领域中的价值。

### 3. 书里给的具体做法、步骤与案例

1. **18 世纪中国世界地图案例** `[PDF p. 24]`：地图把中国画在中央并占据绝大部分空间，周边各国草草带过。这反映了当时内向型社会的世界观——在特定目的下“自洽”，但在对外交往和现代中国完全失效。用来说明：**没有绝对正确的模型，只有匹配当前问题与目的的模型**。
2. **反例案例：John Cleese 与《巨蟒与圣杯》（*Monty Python and the Holy Grail*）剪辑师** `[PDF p. 26]`（引自 CBS *The Late Late Show with Craig Kilborn*, Sept. 2001）：
   - John Cleese 与 Michael Palin 反复重拍一场不怎么好笑的戏，终于微调拍出一条真正好笑的镜头；
   - 次日看粗剪，发现剪辑师竟用了早先不好笑的那条。追问原因，剪辑师说“有人穿帮走入镜头了”，停帧反复指认才看到画面边缘一闪而过的一只**衣袖（coat sleeve）**；
   - 剪辑师一心盯着本专业同行会如何挑剔其“技术完美度”，却把这场戏的核心——喜剧效果——给剪没了；幸亏懂喜剧的导演把搞笑那条换了回来。
   - **启示做法**：团队里必须有理解“领域核心价值”的领导者，在项目迷失于局部技术完美主义或次要细节时，把开发拉回“让软件真正解决用户核心问题”的轨道上。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **《巨蟒与圣杯》剪辑师寓言直击本仓库的治理膨胀痛点**：游戏本体约 1.4 万行，治理与验收工具（`tools/accept/` 等）一度高达 6.2 万行，近 200 笔提交中 67% 未碰游戏代码与世界数据——这就是为了“画面边缘不出现一只衣袖（静态门禁/文档格式/孤立规则完美）”而丢掉了“世界真的能玩、好玩”这场喜剧本身。应坚决以真实游玩验收为准，回到产品北极星。
  - **“拍电影而非 1:1 复刻现实”的抽象取舍**：修仙社会模拟目标是从 754 人扩展至百万级人口，必然不可能对每个 NPC 的每个生理/经济微细节做无差别全量物理仿真。哪些机制进高频仿真、哪些进 `server-plugin/rules/sim/sim-tiers.mjs` 粗粒度聚合、哪些直接忽略，必须按“玩家自由体验与因果真实”的实用性做主动取舍（具体世界模拟精细度边界需**「产品拍板」**）。
- **可复用**：
  - **三大用途作为模块存废检视清单**：逐一审视 `server-plugin/rules/` 下 64 个模块及 `world/` 数据，凡是既未绑定到真实游玩路径（0 生产调用、孤岛导出、`E-ACT-WRITER-NOT-READY` 桩），又未在当前可玩切片里承担核心知识提炼的模块，应进入删减或接通清单（只删和修）。
- **不适用/需警惕及理由**：
  - **不可借“别沉迷技术设施”放松本项目核心不变量**：虽然书里批判沉迷技术框架，但《无限原野》的 `server-plugin/kernel/`（确定性数学 `det-math.mjs`、事务 `transaction.mjs`、存读档 `save.mjs`、`saveDigest` 逐字节一致）与 `economy/ledger.mjs`（双分录守恒）本身就是产品北极星第 3、4 条（规则引擎是唯一真相、后果真实可追溯）的直接支撑，不能为了“快出玩法”破坏内核确定性与钱物守恒。

---

## Chapter One. Crunching Knowledge（PDF pp. 27–39）

### 1. 本章具体在讲什么

本章阐述 DDD 的第一大支柱——**模型如何作为“提炼后的知识”被共同打磨出来（知识消化 / Knowledge Crunching）**，全章由一个贯穿性实战故事与五个递进小节构成：

1. **开篇实战：印制电路板（PCB）设计工具建模全过程（PDF pp. 27–31）**：Evans 讲述自己作为电子硬件门外汉，如何放弃“让领域专家直接指定软件功能”的失败路线，通过草图对话、追问场景、统一术语、果断删减暂不使用的概念（`Topology`），并在几天内写出“无持久化、无 UI、测试驱动”的极简 Java 原型来验证信号探针仿真（probe simulation），从而启动与 PCB 专家的高效双向反馈。
2. **有效建模的五要素（Ingredients of Effective Modeling，PDF p. 32）**：从 PCB 案例中提炼出促使建模成功的五个关键成分。
3. **知识消化（Knowledge Crunching，PDF pp. 33–34）**：借金融分析师“crunch numbers”类比建模者的“crunch knowledge”，剖析开发与专家协作提炼知识的过程，并批判“旧瀑布法”“只迭代不抽象”“纯技术闭门抽象”三种失效模式。
4. **持续学习（Continuous Learning，PDF p. 35）**：揭示软件项目的两大常态——开局必然无知、项目持续泄漏知识（离职、重组、外包、口耳相传断裂）；强调自觉培养稳定核心团队持续学习；并揭晓 PCB 案例的意外后续——最初做的 probe simulation 后来因优先级低被整体砍掉，但早期探索绝非浪费。
5. **知识丰富的设计（Knowledge-Rich Design，PDF pp. 36–38）**：指出建模不止于“找名词”，业务规则和活动同样关键；通过集装箱航运“允许 10% 超售（Overbooking）”案例，展示如何把隐蔽在应用层里的卫语句提炼为显性的 `OverbookingPolicy` 策略对象，让规则对业务专家和技术人员都清晰可见。
6. **深层模型（Deep Models，PDF p. 39）**：指出有价值的模型很少浮于表层；用集装箱航运项目历经数月终于从“物理搬运集装箱/行程”顿悟到“各方之间法律与实际责任转移”的突破收尾，点明知识消化是一场不可预知终点的探索。

### 2. 核心观点、原则与原话要点（附页码）

1. **不要让领域专家直接设计软件操作** `[PDF p. 27]`：让 PCB 专家直接告诉开发者软件该做什么是个 *"Bad idea"*——他们脑中只能想到“读 ASCII 文件、排序、加注释写回、出报表”，无法带来生产力跃升。
2. **有效建模的五大要素（Ingredients of Effective Modeling）** `[PDF p. 32]`：
   1. **绑定模型与实现**（*Binding the model and the implementation*）：尽早用简陋原型锻造连接并在后续迭代中维持；
   2. **基于模型培育语言**（*Cultivating a language based on the model*）：双方直接取模型术语造句，无需翻译（原文排版连字符 `un-ambiguously`）；
   3. **开发知识丰富的模型**（*Developing a knowledge-rich model*）：对象既有行为也强制执行规则，不只是数据 schema；
   4. **提炼模型**（*Distilling the model*）：增加重要概念与**删掉无用/非核心概念同等重要**；若无用概念与有用概念捆绑，须找到新模型拆分出本质再丢弃冗余；
   5. **头脑风暴与实验**（*Brainstorming and experimenting*）：把讨论变成模型实验室，靠“耳朵听口头表述是顺畅还是别扭”做快速可行性测试。
3. **知识消化的本质与协作主导权** `[PDF p. 33]`：*"Effective domain modelers are knowledge crunchers. They take a torrent of information and probe for the relevant trickle."*（从信息洪流中淘洗出相关细流）。知识消化不是孤立活动，而是**通常由开发者主导**、与领域专家共同协作的过程。
4. **三种失败的开发模式（反例警示）** `[PDF p. 33]`：
   - **旧瀑布法（专家→分析师→程序员）**：知识单向滴流、完全缺乏从实现和早期版本回流的反馈，知识无法累积；
   - **只迭代不抽象**：开发者按专家描述逐个做功能，即使重构保持代码整洁，也只学会软件“做什么”而非背后的领域原则，永远不会迎来“强新特性作为旧特性推论自然涌现（*unfold as corollaries to older features*）”的红利；
   - **脱离专家的纯技术抽象**：好程序员会自发抽象，但没有领域专家参与时概念往往天真肤浅（*naive*），与专家思维方式脱节。
5. **模型永不完美，持续演化** `[PDF p. 34]`：*"These models are never perfect; they evolve. They must be practical and useful in making sense of the domain. They must be rigorous enough to make the application simple to implement and understand."*（原文排版连字符 `in-sight`）。
6. **项目必然开局无知且持续泄漏知识（红旗警告）** `[PDF p. 35]`：
   - 看似技术门槛不高的领域极具欺骗性，容易让人因不知自己无知而做出错误假设；
   - *"all projects leak knowledge."*（人员变动、重组、只交代码不交知识的外包，以及无法以可用形态表达知识的代码与文档，一旦口耳相传中断，辛苦挣来的知识就会彻底流失）；
   - 高效团队自觉践行**持续学习**（*continuous learning*，引 Kerievsky 2003），将技术、通用建模与特定领域知识沉淀在稳定核心团队中。
7. **被砍掉的早期探索仍有不可替代的价值** `[PDF p. 35]`：哪怕早期核心特性最终被证明优先级低而被删掉（如 PCB 的 probe simulation，原文排版连字符 `else-where`），早期工作仍然启动了知识消化机制、催生了共享语言并打通了实现反馈闭环——*"A voyage of discovery has to start somewhere."*
8. **建模超越“找名词”，必须直面规则矛盾** `[PDF p. 36]`：业务活动与规则与实体同等核心。领域专家在日常工作中常靠常识悄然调和规则矛盾、填补漏洞，但软件不能靠常识糊弄；必须通过深度协作把规则澄清、补全、消解矛盾或明确划出范围。
9. **将重要业务规则显性化为领域对象（如 Policy/Strategy），但需节制** `[PDF pp. 37–38]`：把业务规则藏在应用层方法的一个 `if` 卫语句里会导致两大问题：（1）领域专家即使在引导下也看不懂、没法校验规则；（2）技术人员无法把需求文字与代码建立联系。用 `Policy`（GoF 的 `STRATEGY` 模式）即使当前**不需要多策略切换**，仅为了**显性表达领域概念**也是充分的 DDD 动机；但不可对所有琐碎细节滥用（须结合 Ch.15 提炼聚焦核心）。
10. **深层模型很少浮于表面** `[PDF p. 39]`：*"Useful models seldom lie on the surface."* 随着理解加深，往往需要丢弃初期看似重要的表层元素或转换观察视角；*"Knowledge crunching is an exploration, and you can't know where you will end up."*

### 3. 书里给的具体做法、步骤与案例

1. **案例 1：PCB 设计工具的知识消化与极简原型法（PDF pp. 27–31，含 Figures 1.1–1.7 文本对应关系，纯文本无图）**：
   - **步骤 1（从高频报表词抓首个锚点）**：从专家要求的报表中揪出反复出现的 `Net`（连接任意多组件并传递电信号的导线网络，对应 `Figure 1.1`）。
   - **步骤 2（非正式对象交互草图走查场景）**：用非正式对象交互图边画边问（`Figure 1.2`），让专家不断纠错：把“chip”改为 `Component Instance`（组件实例），消除同义词冲突（`ref-des` 只是某旧工具里的别名），精确关系——`Pin` 仅属于一个 `Component Instance` 且仅连一个 `Net`，并一度引入 `Topology`（`Figure 1.3`）。
   - **步骤 3（单特性聚焦与大胆简化）**：锁定单一特性 `probe simulation`（追踪信号传播路径找长延迟风险）。拒绝模拟芯片内部复杂数字电路，改为简化清单“从某些 pin 到另一些 pin 的 `push-throughs`”（`Figure 1.4`）；把专家经验法则“超过 2–3 跳可能错过时钟周期”转化为“每经一个 `Net` 计 1 hop”并在路径中累加（`Figure 1.5`）。
   - **步骤 4（区分类型与实例 + 果断砍掉无关概念）**：追问 `push-throughs` 存哪里后，拆出 `Component`（类型，存共用推穿规则）与 `Component Instance`（`Figure 1.6`）；追问发现 `Topology` 在探针仿真里用不到，**当场砍掉**（日后需要再加回），收敛为简洁早期类图（`Figure 1.7`）。
   - **步骤 5（极简无基建原型闭环反馈）**：兼职讨论几天后立刻用自动化测试驱动写出极简 Java 原型——**零基础设施、无持久化、无 UI**，用假数据向控制台输出纯文本，但用反映共享模型的 Java 对象真实算出路径长度。专家看到活的运行结果，双向讨论立刻升温；数月后交付超预期工具。
   - **真实结局反转（p.35）**：后来团队发现 probe simulation 优先级很低并彻底砍掉，连同 push-throughs 和 hop 计数模型一并删除，重心转向更核心的能力。

2. **案例 2：航运超售规则显性化（Extracting a Hidden Concept，PDF pp. 36–38，含 Figures 1.8–1.10，纯文本无图）**：
   - **初始状态（`Figure 1.8`）**：`makeBooking(Cargo, Voyage)` 仅做关联并返回确认号。
   - **反例做法（`Figure 1.9`）**：接到需求 *"Allow 10% overbooking."* 后，直接在 `makeBooking` 里塞入卫语句：
     ```java
     double maxBooking = voyage.capacity() * 1.1;
     if ((voyage.bookedCargoSize() + cargo.size()) > maxBooking) return -1;
     ```
     重要业务策略退化成应用方法里隐蔽的魔数判断。
   - **正例做法（`Figure 1.10`）**：引入独立的 `OverbookingPolicy` 类，将规则显性表达为 `if (!overbookingPolicy.isAllowed(cargo, voyage)) return -1;`，其内部实现 `isAllowed`。收益：一是逼着团队认清超售是独立业务策略而非晦涩算式；二是开发者可以把代码展示给业务专家核对，闭合反馈环。

3. **案例 3：集装箱航运系统的深层视角突破（PDF p. 39）**：
   - **浅层初期模型**：从下单订舱出发，围绕 `Cargo`、物理装卸、港口移动和 `Itinerary`（行程）建模——能用，但专家始终不满意。
   - **深层突破**：数月知识消化后发现，物理搬运多由分包商和基层操作员完成，航运公司决策层眼里的业务本质是**各方之间法律与实际责任的连续转移**（托运人→当地承运人→下一承运人→收货人），提单（bill of lading）与付款放行流程才是核心。模型并未删掉 `Itinerary`，但核心视角转为“责任转移”，原本别扭地硬挂在装卸操作上的特性豁然开朗。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **PCB 的“零基建、极简场景原型→真实反馈驱动演化”**：与其继续横向完善 64 个规则模块与 35 卷设计文档，不如像 PCB 原型那样，紧盯最小可玩垂直切片（通过 `tools/host/serve.mjs` + `client/` 与 `tests/e2e/vertical-slice-smoke.test.mjs`），先让白石镇+5 村 754 人的“起床→饮食→劳作/交易→时间推进→存读档”完整闭环跑顺、跑快、不渴死，再靠真实游玩体验做下一轮知识消化。
  - **像砍掉 `Topology` 和 `probe simulation` 一样敢于做减法**：`server-plugin/rules/` 中存在大量 0 生产调用孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩，应该果断清理或移出当前核心回路，而不是背着历史包袱负重前行（哪些非核心玩法子系统暂缓/裁剪需**「产品拍板」**）。
  - **反“知识泄漏”的实战对策**：多 AI 会话频繁换班 + 多工作树并行，本质上就是“超高频人员流动 + 外包只交代码不交知识”。必须把领域规则清晰沉淀在可读的规则代码（`server-plugin/rules/`）与结构化数据表（`world/`）中，而非散落在 126 条历史裁定和口头对话里。
  - **航运“责任转移”式的深层抽象检视**：反思《无限原野》动作系统为何一度只有 `act_choose_origin` 与 `act_wait`——是不是停留在“为每个表面动作建桩”的浅层思路，而没有抓住世界深层通用原语（如 `economy/ledger.mjs` 的价值流转、`social/holdings.mjs` 与 `control.mjs` 的控制权转移、`body/` 的代谢与消耗闭环）？
- **可复用**：
  - **Overbooking Policy 的显性规则思想（与亮圳红线高度契合）**：不要把“某种食饮补水、卖柴定价、盐的交易”写成散落在 `act/` 或应用入口里的特例 `if` 卫语句（这直接踩中亮圳“不准硬编码”红线），而是把定价、消耗、归属校验显性化为统一的规则原语 + `world/` 数据表配置（如统一补齐 `world/` 食饮的 `material` 属性并由 `body/` 消耗规则统一消费，让一类问题全部被覆盖）。
- **不适用/需警惕及理由**：
  - **警惕过度效仿 `OverbookingPolicy` 制造“浅包装类爆炸”**：Evans 自己在 p.38 也强调不必处处这么包装；AI 写码极易为简单规则造出几十个浅模块/薄包装文件。本仓库已有 `kernel/rx.mjs`（表达式求值器）与 `world/rules/` 数据表，简单策略应直接进数据表或已有规则模块，不新增冗余封装文件。
  - **绝不借“防止知识泄漏”新设文档审查门禁**：严守亮圳红线——**只许删和修，不新增门禁或审查层**；防知识泄漏靠的是删冗余文档、修清晰代码与真实 E2E 游玩验证，而非增加知识入库校验脚本。

---

## Chapter Two. Communication and the Use of Language（PDF pp. 40–56）

### 1. 本章具体在讲什么

本章全面展开 DDD 的第二大支柱——**以领域模型为骨干的通用语言（Ubiquitous Language）及其在口语、图表、文档、代码和教学辅助中的落地方式**，共分五个小节：

1. **通用语言（Ubiquitous Language，PDF pp. 41–45）**：揭示语言割裂（领域专家行话 vs 开发者技术/功能词 vs 同一人说写不一）如何带来高昂翻译成本、双语瓶颈、隐蔽概念分裂与破坏性重构；正式提出 `UBIQUITOUS LANGUAGE` 模式，并通过“货物路由（Cargo Router）”的正反两段平行对话，直观演示拥有显性领域模型语言前后沟通精度与设计简洁度的巨大落差。
2. **大声建模（Modeling Out Loud，PDF pp. 46–47）**：指出口语是人类应对复杂性的天赋武器，但在软件会议中却最常被闲置；通过三句递进表述、语言学洋泾浜语（pidgin）现象与西班牙语沉浸课经历，补充倡导“边说边摆弄模型、用耳朵检测模型粗糙处”。
3. **一个团队，一种语言（One Team, One Language，PDF pp. 48–49）**：逐一驳斥技术人试图把领域专家“隔离”在模型之外的常见借口，阐明专家应如何用通用语言写用例和验收测试；回应“需求应独立于设计”的质疑；界定技术行话、广义业务行话与通用语言的边界（`Figure 2.3`）。
4. **文档与图表（Documents and Diagrams，PDF pp. 50–53）**：冷静剖析 UML 的能力边界（长于画结构关系、拙于表达语义与约束，反对 UML 代码生成）；提出“文字为主、极简草图为辅”的反转写法；随后在 *Written Design Documents* 中提出评估书面文档的两大黄金准则（“互补代码与口语”“靠干活维生并保持鲜活”）；最后在 *Executable Bedrock* 中辩证审视 XP“只信代码与测试”的利弊——代码行为确凿，但其命名和结构所讲的“故事”仍会撒谎。
5. **解释性模型（Explanatory Models，PDF pp. 54–56）**：承认在单一核心设计模型之外，为了教学和跨背景理解，可以使用范围更广、风格更自由的“解释性模型”（建议非对象、非 UML，以免与实现模型混淆），并以航运路线类图 vs 直观路径示意图（`Figure 2.4` vs `Figure 2.5`）作示范。

### 2. 核心观点、原则与原话要点（附页码）

1. **模型语言必须渗透每一种沟通媒介** `[PDF p. 40]`：不限于 UML 图，必须贯穿书面文档、非正式草图、日常交谈、代码本身以及代码的测试。
2. **语言割裂的危害（问题诊断）** `[PDF p. 41]`：
   - 少数双语成员沦为信息流瓶颈且翻译失真；
   - 间接沟通掩盖概念分裂（*schisms*——成员对同一词理解不同却不自知），导致软件拼不起来、引发破坏性代码重构；
   - 同一人在口头和书面用词不一，最犀利的洞见转瞬即逝而未落入代码；
   - *"Translation blunts communication and makes knowledge crunching anemic."*（翻译钝化沟通，令知识消化变得贫血）。
3. **UBIQUITOUS LANGUAGE 的构成与语法** `[PDF p. 42]`：词汇涵盖类名、核心操作名、显性规则术语、高层组织原则（如 `CONTEXT MAPS`、大尺度结构）及常用设计模式名；模型关系即语言的组合语法规则。
4. **UBIQUITOUS LANGUAGE 模式核心指令（Therefore）** `[PDF pp. 42–43]`：
   - *"Use the model as the backbone of a language. Commit the team to exercising that language relentlessly in all communication within the team and in the code. Use the same language in diagrams, writing, and especially speech."*
   - 用替代措辞做实验来磨平困难，随即重构代码重命名类、方法与模块以符合新模型；
   - **黄金原则**：*"Recognize that a change in the UBIQUITOUS LANGUAGE is a change to the model."*（通用语言的变化就是模型的变化）；
   - 领域专家应反对别扭或不足以表达领域理解的术语/结构；开发者应警惕会绊倒设计的歧义或不一致。
5. **UL 承载代码中不可见的高层设计** `[PDF p. 43]`：大尺度结构（Ch.16）、限界上下文关系（Ch.14）等不会直接显现在单段代码中的设计，主要依靠通用语言承载。
6. **大声建模（Modeling Out Loud）增补模式** `[PDF pp. 46–47]`：人类大脑天生擅长在口语中处理复杂性（引 Steven Pinker《语言本能》与商业洋泾浜语 pidgin）；*"Play with the model as you talk about the system. Describe scenarios out loud using the elements and interactions of the model... Rough edges are easy to hear."*（大声用模型元素和交互口述场景，粗糙的棱角一听就能听出来，找到更顺口的说法后再反推回图表和代码）。
7. **绝不“保护”领域专家远离模型（核心红旗）** `[PDF p. 48]`：驳斥“太抽象”“他们不懂对象”“必须用他们的词收需求”三大借口。红旗准则：*"If sophisticated domain experts don't understand the model, there is something wrong with the model."*（如果资深领域专家看不懂模型，那一定是模型出了问题）。
8. **“需求独立于设计”的迷思** `[PDF p. 48]`：一切语言都隐含某种模型；领域模型通常源于专家行话并经“清理提纯”得到更锐利清晰的定义；在敏捷迭代中，需求应随认知演进不断用精炼后的通用语言重述，并可直接用于编写用例与验收测试。
9. **语言鸿沟绝不应划在专家与开发者之间** `[PDF pp. 48–49]`：项目上可能需要多种语言共存，但绝不能按“业务专家 vs 开发者”划线。技术行话与超范围业务行话只是各自外延，通用语言培育在二者交集处，不能对同一领域并存两套反映不同模型的词汇（`Figure 2.3`）。
   - *【原文勘误注明】*：`PDF p. 49` 括号交叉引用误印为 `Chapter 12, "Maintaining Model Integrity"`，而本书目录（`PDF p. 5`）及 `PDF p. 43` 均证实 `"Maintaining Model Integrity"` 实为 **Chapter 14**（Chapter 12 实为 *Relating Design Patterns to the Model*）。
10. **UML 的能力极限与“模型不是图”** `[PDF pp. 50–51]`：
    - 试图把整个模型塞进一张大 UML 图会“太全又漏太多”（只见树木不见森林）；
    - UML 无法表达模型最核心的两件事：**概念的含义**与**对象的行为职责/约束**；
    - 反对用 UML 工具生成代码（受限于图形能力会丢掉关键规则，若 UML 可执行它就沦为另一种编程语言，丧失“简化模型”意义）；
    - *"Always remember that the model is not the diagram."*（图只是为了沟通、解释和头脑风暴的极简骨架，细节留在透明的代码里）。
11. **书面设计文档的两大准则** `[PDF pp. 51–52]`：
    - **准则一（互补代码与口语）**：*"A document shouldn't try to do what the code already does well."* 代码已精确提供行为细节，但容易淹没意图、难显大尺度结构；口语转瞬即逝且局部化；文档应阐明含义、大尺度结构和核心焦点。
    - **准则二（干活维生、保持鲜活，过期即归档）**：*"Documents Should Work for a Living and Stay Current."* 用通用语言检验文档生命力：若文档术语未进入日常交谈和代码，说明它太大、偏题或无用；若通用语言演进却没人更新该文档，说明它已不重要，**应直接归档为历史（archive as history），而非靠意志力硬维护，留在活跃区只会制造混乱伤及项目**。
12. **可执行基石（Executable Bedrock）的清醒认知** `[PDF pp. 52–53]`：代码行为固然不会撒谎，但方法名、变量名与代码组织所讲的“故事”仍可能含糊、误导或过时；测试断言很严格，但故事未必准确。*"It takes fastidiousness to write code that doesn't just do the right thing but also says the right thing."*（写出不仅做对事、而且说对话的代码需要近乎苛刻的自律）。
13. **解释性模型（Explanatory Models）须与设计模型划清界限** `[PDF pp. 54–55]`：设计驱动模型必须严格精简到实现最小集；为了教学可另做包含更广背景和领域视觉隐喻的解释性模型，但**最好不是对象模型、最好不用 UML**，避免让人产生与软件设计一一对应的错觉。

### 3. 书里给的具体做法、步骤与案例

1. **正反对照案例：货物路由器（Working Out a Cargo Router，PDF pp. 43–45，含 Figures 2.1–2.2，纯文本无图）**：
   - **场景 1（最小领域抽象，`Figure 2.1`）**：开发者满口实现细节（`delete all the rows in the shipment table`、`Boolean in the Cargo`、`query the table to find the old derived customs clearance point`）。当业务提出“如果首次填报关点恰好和旧的默认一致，不想白白重做整套辅助计划”时，讨论陷入按字段打补丁（“改起点终点不用查、首次填报关点要查表比对”）的繁琐泥潭。
   - **场景 2（丰富领域模型支持讨论，`Figure 2.2`）**：引入显性概念 `Route Specification`（路线规约）与 `Itinerary`（行程）。同一业务诉求立刻化繁为简：给 `Route Specification` 加上判断方法，无论改了规约里的哪项属性，都统一检查原 `Itinerary` 是否仍满足（*satisfies*）该 `Route Specification`，不满足才让 `Routing Service` 重新生成。**不仅对话更简明精准，还顺势消灭了按字段区分处理的特例分支！**
2. **口语演进三步示例（PDF p. 46）**：
   - 糟糕（含糊且偏技术）：*"If we give the Routing Service an origin, destination, and arrival time, it can look up the stops the cargo will have to make and, well... stick them in the database."*
   - 过渡（较完整但啰嗦）：*"The origin, destination, and so on... it all feeds into the Routing Service, and we get back an Itinerary that has everything we need in it."*
   - 理想（简洁精准）：*"A Routing Service finds an Itinerary that satisfies a Route Specification."*
   - **沉浸练习类比**：Evans 以大学西班牙语沉浸课（课堂禁用英语，初期别扭费力但最终突破纸面练习永远达不到的流利度）类比团队坚持说通用语言的训练过程。
3. **图与文档的反常规做法（PDF pp. 50–52）**：
   - 白板只画 **3–5 个核心对象**锚定讨论，随谈随改；
   - 把常规的“UML 大图配零星文字注释”**反过来做**：写成**以自然语言为主、穿插精选极简小图（甚至手绘草图、清晰的非标准记法）**的轻量文档，刻意保留“临时可演进”的质感；
   - 定期听团队口语和看代码，按 UL 活性淘汰并归档僵尸文档。
4. **解释性模型案例：航运作业与路线（Shipping Operations and Routes，PDF pp. 54–55，含 Figures 2.4–2.5，纯文本无图）**：
   - `Figure 2.4` 是给软件用的航运路线类图，外行很难一眼看懂；
   - `Figure 2.5` 是非 UML 的解释性模型示意图，用线条直观区分港口装卸作业、货在陆地堆场停留、货在船上航行三类阶段；
   - 二者配合自然语言说明一起使用，比单独看任一张都更易理解，且全员明确 `Figure 2.5` 不要求与类图一一对应。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **Cargo Router 场景 2 完美演绎亮圳“不准硬编码”红线**：在场景 1 里，开发差一点就为“报关点首次填写 vs 起点/终点修改”写特例分支；而场景 2 引入 `RouteSpecification.isSatisfiedBy(Itinerary)` 原语后，所有字段变更统一走一条通用规则。这对《无限原野》极具指导意义：修 `act/`、`body/`、`economy/` 的问题时，绝不为单一意图（燕麦粥、卖柴、盐）加特例分支，而是找出缺失的通用规约/原语，让整类问题一次被覆盖。
  - **用 Evans 的“文档活体检验法”大刀阔斧清理僵尸文档**：本仓库有 35 卷 5.4 万行 `docs/统一底层设计/`、126 条 `docs/审查/现行有效裁定.json` 和多份互抄打架的规矩。按 Evans 准则：凡是术语早已脱离 `server-plugin/rules/` 和 `world/` 真实代码、演进时没人去改的文档，**果断归档为历史或删掉**，绝不靠意志力硬同步，更不留着误导新会话的 AI（完全契合亮圳“只许删和修”要求）。
  - **Executable Bedrock 对本仓库“假绿测试”的警示**：近 35 次合并 17 次被迫改旧验收测试，甚至出现按 bug 误差反算断言的假绿——正如 Evans 所言，测试断言表面严格，但代码与测试讲的“故事”已经在撒谎。应把测试重心从脆弱的内部实现单测转向讲清世界语义的真实游玩 E2E 测试。
  - **消除隐蔽概念分裂（schisms）**：`feat/s2-n1` 第 6 天全城渴死的根因之一，就是 60+ 种食饮数据缺 `material` 字段——数据侧对“可饮用/食饮”的定义与规则侧消费逻辑使用的概念发生了无声分裂。统一 `world/ontology/dimensions/*.json`、`world/` 实例数据与 `server-plugin/rules/` 的核心词义，是消灭这类静默灾难的根本。
- **可复用**：
  - **用通用语言编写验收测试与核心场景**：借鉴“专家用通用语言写验收测试”，把 `tests/e2e/vertical-slice-smoke.test.mjs` 及后续核心游玩测试直接写成可读的世界语义场景（如“白石镇+5 村 754 人推进 N 天：生理代谢正常、无人因数据缺失渴死、账本守恒、`saveDigest` 确定性一致”），让亮圳直接可读可拍板，也减少内部重构引发的旧单测崩塌。
  - **Explanatory Models 区分世界观文档与规则实现**：`world/lore/`、玩家向玩法介绍可以大胆使用中文修仙隐喻和通俗图示来解释世界观，不必强行绑定 `server-plugin/rules/` 内部数据结构，但需明确区分“解释性设定”与“引擎真相数据（`world/` 规则表 + `server-plugin/`）”。
- **不适用/需警惕及理由**：
  - **“Modeling Out Loud”的口语假设不直接适用于多 AI 短会话协作**：书中假定人类团队长期口耳相传、在会议室反复打磨口语流利度；而《无限原野》是“亮圳 + 多模型（Sonnet/DeepSeek/Haiku/Opus/Gemini）短会话并行”，AI 换班即清零口语记忆。因此通用语言必须**直接固化在简洁准确的代码命名、`world/` schema 与精炼的核心概念对照中**，不能指望口头默契自然留存。
  - **中英文双语与 LLM 叙述层的映射边界**：代码标识符以英文为主，玩家体验与产品设计以中文修仙世界为主（此前 `handles.mjs` 甚至出现过为绕过中文正则静态门禁把代码挪进豁免文件的畸形案例）。代码英文词、世界数据键名与中文玩家术语之间的精简对应口径，以及 LLM 理解层将玩家自由中文映射为引擎通用动作的词表边界，属于核心产品与体验决策，需**「产品拍板」**。
  - **严禁借 Ubiquitous Language 新建静态命名/术语扫描门禁**：绝不可在 `tools/accept/` 下新增“术语一致性检查器”“文档-代码词汇比对 detector”等审查层（严守亮圳红线：**只许删和修，不新增门禁或审查层**，不干预正在跑的 `SLIM-1B`）。

---

<!-- unit:u01 pages:57-82 -->

# 《Domain-Driven Design: Tackling Complexity in the Heart of Software》精读笔记（u01：Ch.3–Ch.4，PDF pp. 57–82）

> **版本与文本完整性说明**：本单元对应 Addison-Wesley 2003 第 1 版（Team LiB 电子版 PDF，总 446 页）的 **PDF pp. 57–82**，涵盖 **Chapter Three（PDF pp. 57–69）**、**Part II 导言（PDF pp. 70–71）** 与 **Chapter Four（PDF pp. 72–82）**。原文未印刷纸书页码，故下文统一精确标注 `[PDF p.XX]`（不编造纸书页码）。正文完整可读，仅存在少量断词连字符排印痕迹（如 `in-efficient` [PDF p.68]、`data-base` [PDF p.73]、`else-where` [PDF p.79]）及若干插图仅保留图题、未含图内文字（Figure 3.1 [PDF p.61]、Figure 3.2 [PDF p.62]、Figure 3.3 [PDF p.64]、Part II 导航图 [PDF p.70]、Figure 4.1 [PDF p.75]），均已在相应位置如实注明。

---

## Chapter Three. Binding Model and Implementation（PDF pp. 57–69）

### 1. 本章具体在讲什么

本章解决第一部分（Putting the Domain Model to Work）最核心的落地难题：**如何把领域模型与软件实现牢牢绑定，而不是让模型沦为墙上的纸面画作，或让代码退化成毫无概念支撑的功能堆砌。**

全章围绕“模型与代码为何脱节、如何用单一模型打通分析与设计、需要何种范式与组织方式保障绑定”层层展开：
1. **开篇反例对比（PDF p. 57）**：用作者亲历的两个极端失败项目破题——一个拥有挂满整面墙的“正确”领域类图却无法落入事务与存储边界，最终开发另起炉灶写临时设计；另一个从老旧 C++ 无建模堆砌重构成 Java——结果殊途同归：系统臃肿、难以理解、无法维护，对象仅沦为“花哨的数据结构”。
2. **核心模式：Model-Driven Design（模型驱动设计，PDF pp. 58–60）**：以中世纪天文计算器“星盘（astrolabe）”类比模型与机械实现的紧耦合，批判传统软件工程将“分析模型（analysis model）”与“软件设计（design）”割裂的做法，提出抛弃二分法、寻找同时服务于领域理解与软件实现的**单一模型**，并让建模、设计与编码成为一个持续迭代闭环。
3. **Modeling Paradigms and Tool Support（建模范式与工具支持，PDF pp. 61–66）**：讨论要让代码字面精确映射模型，必须依赖支持建模范式的语言与工具（OOP 与逻辑编程 Prolog 契合，C/Fortran 等纯过程式语言受限），并用一个贯穿 5 页的 **PCB（印刷电路板）布线规则（Net 与 Bus）** 完整正反案例，演示从“排序+字符串匹配脚本”演进到“显式领域对象 + 仓储 + 工厂 + 导入导出服务 + 单元测试 + Façade”的全过程。
4. **Letting the Bones Show: Why Models Matter to Users（露出骨架：模型为何对用户重要，PDF p. 67）**：将“单一模型”原则从“分析 vs 设计”延伸到“用户心智模型 vs 实现模型”，借用 Internet Explorer 收藏夹（Favorites）的反例说明：界面强行包装一层与底层实现不符的虚假模型，会导致莫名其妙的报错或静默篡改用户数据；诚实暴露贴合领域关切的底层模型骨架，反而能给用户带来更强能力与可预测性。
5. **组织模式：Hands-On Modelers（亲自动手的建模者，PDF pp. 68–69）**：批判把软件开发类比为“工程师画图、低技能工人装配”的制造业隐喻，以作者自己被管理层禁止写代码导致核心模型彻底流产的亲身教训为证，强调**“软件开发全部都是设计”**、**“程序员无论愿不愿意都是建模者”**，要求任何参与建模的技术人员都必须碰代码，所有改代码的人都必须承担表达和维护模型的责任。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **纸面模型与无模型堆砌的殊途同归 [PDF p. 57]**
   - 即使有专家耗时数月画出“正确”的领域类图，只要它无法直接转化为可存储、可检索、具备事务完整性的软件单元（即便使用对象数据库、无需 O/R 映射也一样会失败），开发者就会抛弃模型改写 ad hoc 设计。
   - 原话：*"The project had a domain model, but what good is a model on paper unless it directly aids the development of running software?"*（纸面上的模型若不能直接辅助可运行软件的开发，有何用处？）
   - 警告：过度复杂的纸面分析模型与毫无建模的功能堆砌，最终产出的软件惊人相似——臃肿、读代码看不出系统意图、把面向对象仅当成“fancy data structures（花哨的数据结构）”。

2. **模型与代码紧耦合的双向价值 [PDF p. 58]**
   - 原话：*"Tightly relating the code to an underlying model gives the code meaning and makes the model relevant."*（把代码与底层模型紧密关联，赋予代码以意义，也让模型具有现实相关性。）
   - 隐喻：星盘（astrolabe）不是星空的静态示意图，而是天空面向对象模型的机械实现——模型本身就是能算出星位与时间的机器。

3. **批判“纯分析模型（Analysis Model）”二分法的四大弊病 [PDF pp. 58–59]**
   - 传统方法论刻意让分析模型不考虑实现细节，以为混入实现关切会“搅浑水（muddy the waters）”。
   - 弊病一：编码时开发者被迫另起一套设计抽象，前期知识消化（knowledge crunching）的成果随之流失，维护松散映射不具成本效益 [PDF p. 59]。
   - 弊病二：纯分析模型连“理解领域”这一首要目标都达不到，因为关键领域洞察往往在设计与实现遇到具体意外问题时才会浮现；前期模型常常在无关主题上钻得太深，却遗漏关键主题或采用对应用无用的表达方式 [PDF p. 59]。
   - 弊病三：分析模型在编码后很快被抛弃，二次建模缺乏纪律，且管理者若以为“分析阶段已结束”，便不再给开发团队接触领域专家的机会 [PDF p. 59]。
   - 弊病四（红旗）：*"Whatever the cause, software that lacks a concept at the foundation of its design is, at best, a mechanism that does useful things without explaining its actions."*（缺乏概念根基的软件，充其量是个能干活却无法解释自己行为的机器。）
   - 核心警句 [PDF p. 59]：*"A deadly divide opens between analysis and design so that insight gained in each of those activities does not feed into the other."*（分析与设计之间一旦裂开致命鸿沟，两者的洞察就再也无法相互反哺。）

4. **Model-Driven Design（模型驱动设计）核心定义与原则 [PDF pp. 59–60]**
   - 抛弃分析模型与设计的二分法，追求**单一模型**同时满足领域表达与软件实现：既不能为了技术迁就而阉割领域分析，也不能为了照搬领域概念而容忍笨拙违背软件设计原则的代码 [PDF p. 59]。
   - 迭代筛选准则：如果模型不便实现，就换模型；如果模型不能忠实表达核心领域概念，也换模型——建模与设计合并为单一迭代闭环 [PDF pp. 59–60]。
   - 模式处方（Therefore）[PDF p. 60]：
     - *"Design a portion of the software system to reflect the domain model in a very literal way, so that mapping is obvious."*（让软件系统的核心部分以非常字面的方式映射领域模型，使映射显而易见。）
     - 持续修订模型，使其既更自然地用软件实现，又更深刻地洞察领域，并支撑健壮的 **UBIQUITOUS LANGUAGE（通用语言）**。
     - 设计中的术语与基本职责分配均直接取自模型；**代码即模型的表达**，改代码可能意味着改模型，其影响必须传导至项目所有活动（*"The code becomes an expression of the model, so a change to the code may be a change to the model. Its effect must ripple through the rest of the project's activities accordingly."*）。
   - 范围澄清 [PDF p. 60]：不同子系统可以有不同模型（见第 14 章），但**系统的同一个特定部分从代码到需求分析只能适用唯一一个模型**。

5. **建模范式与语言/工具边界 [PDF pp. 61–62]**
   - 模型与设计的对应必须在人类误差范围内做到字面精确（*"literal, exact within bounds of human error"*），因此几乎必须依托支持建模范式的工具/语言（注：此处提及 Figure 3.1，原文提取未含该图图像文字）[PDF p. 61]。
   - **面向对象（OOP，如 Java）**：突破点不仅在于技术上组织代码，而在于内存中的对象、类、关联与消息机制能直接充当概念模型的软件对应物 [PDF p. 61]。
   - **逻辑编程（Prolog）**：天然适配 MDD，以逻辑规则和事实构成模型，只是未达主流普及度 [PDF p. 61]。
   - **纯过程式语言（如 C、Fortran）的局限**：程序本质是一连串操作数据的技术步骤；即便有复杂数据类型，也只能组织静态数据而无法捕捉领域的主动行为，导致复杂函数按“预期执行路径”而非“领域概念关联”串联起来 [PDF pp. 61–62]。作者以早年用 `fortran`（原文小写）写数学模型的经历说明：数学函数本身恰是数学领域的核心概念，所以 Fortran 尚可胜任，但也仅限于此，绝大多数非数学领域无法概念化为数学函数或过程步骤 [PDF p. 62]。

6. **从机制脚本到模型驱动的权衡边界 [PDF pp. 64, 66]**
   - 如果只有单一简单需求（例如仅做一次规则追加），写一个文件解析脚本非常合理；但一旦衍生出几十个脚本、多种文件格式、20+ 种操作、规则组合约束或交互需求，脚本方式会让你“每一寸扩展都付出高昂代价（*pay for every inch*）”，且只能靠端到端文件输入/输出对比来测试 [PDF pp. 64, 66]。
   - 模型驱动设计不会一步到位，需要经过多轮重构与知识消化才能提炼出简洁犀利的模型 [PDF p. 66]。

7. **Letting the Bones Show（露出骨架：用户模型与实现模型的统一）[PDF p. 67]**
   - 单一模型不仅针对“分析 vs 设计”，同样针对“用户模型 vs 实现模型”。
   - 警告：在 UI 中强行制造一套不同于底层领域模型的假象，除非假象做到滴水不漏，否则轻则让用户困惑，重则导致 bug 或静默篡改数据（*"Quietly changing data is completely unacceptable in most applications."*）。
   - 原则：当设计基于反映用户与领域专家基本关切的模型时，在更大程度上向用户展示设计骨架，能释放软件潜力并带来一致、可预期的行为（*"Revealing the model gives the user more access to the potential of the software and yields consistent, predictable behavior."*）。

8. **Hands-On Modelers（亲自动手的建模者）定律与红旗 [PDF pp. 68–69]**
   - 批判制造业隐喻：*"This metaphor has messed up a lot of projects for one simple reason—software development is all design."*（软件开发全部都是设计，不存在高技能工程师画图+低技能工人装配的分工。）
   - 两大断裂机制（源自作者被禁写代码的失败经历）[PDF p. 68]：
     1. **交接失真**：整体设计效果对细粒度实现细节高度敏感，UML 图与泛泛讨论无法传达这些细节。
     2. **反馈延迟**：模型与平台/技术的交互问题（例如原文提到的 `in-efficient` 性能灾难）需数月才传回象牙塔架构师，届时一线开发早已放弃模型、把模型降格为数据结构，为了活命“连洗澡水带婴儿一起倒掉”。
   - 红旗 [PDF p. 68]：
     - 写代码的人若不对模型负责、或不知道改代码就是改模型，他们的重构只会削弱模型而非强化模型。
     - 脱离实现的建模者永远无法获得（或很快丧失）对实现约束的手感，导致 MDD 的一半约束凭空消失，产出的模型不切实际。
   - 核心论断 [PDF p. 69]：*"Programmers are modelers, whether anyone likes it or not. So it is better to set up the project so that the programmers do good modeling work."*（不管谁喜欢与否，程序员本来就是建模者，因此最好把项目组织成能让程序员做好建模工作的样子。）
   - 模式处方（Therefore）[PDF p. 69]：任何为模型做贡献的技术人员，无论主职是什么，都必须花时间接触代码；任何负责改代码的人都必须学会通过代码表达模型；每位开发者都必须参与模型讨论并接触领域专家；不同角色通过 **UBIQUITOUS LANGUAGE** 与写代码的人保持动态交流。
   - 澄清 [PDF pp. 68–69]：这不意味着取消角色分工（敏捷与 XP 也有角色分工），而是禁止把**建模**与**实现**这两项强耦合任务强行拆开；大型项目仍需要高层技术负责人协调战略决策（见第四部分 Strategic Design）。

---

### 3. 书里给的具体做法、步骤与案例

#### 案例 1：反例对比——“贴满墙的类图” vs “无建模的 C++→Java 重写”（PDF p. 57）
- **案例 A**：分析师与业务专家耗时数月画出覆满整面墙的完整类图，每个对象与 3–4 个对象错综相连、缺乏自然边界。进入实现后（即便用对象数据库），无法切分出可存储、可检索、具事务完整性的单元；开发遂弃模型不用，自写临时设计。
- **案例 B**：用 Java 重写一个长期无建模补丁堆砌出来的旧 C++ 系统。
- **结论**：两个极端产出高度相似的不可维护系统。

#### 案例 2：星盘（Astrolabe）类比（PDF p. 58）
- 古希腊发明、中世纪伊斯兰科学家完善的机械天体计算器：旋转星网（rete）代表天球恒星位置，可更换的纬度刻度板（plates）代表当地球面坐标系。转动星网相对刻度板即可由时间算星位、或由星位算时间——是“模型即实现”的经典物化隐喻。

#### 案例 3：PCB 布线规则——从过程式脚本到模型驱动设计（PDF pp. 62–66）
- **领域问题**：PCB 上有数万条电气连线（net），专业布线工具支持给单条 net 设规则，却没有工程师日常使用的“总线（bus，把 8/16/256 条 net 归为一组共享规则）”概念（提及 Figure 3.2 示意总线的图，原文提取无图内文字）。
- **反面做法（Mechanistic Design，PDF pp. 63–64）**：
  - 数据文件：Net List 文件（`Net Name | Component.Pin`，如 `Xyz0 A.0, B.0`）与 Layout Rules 文件（`Net Name | Rule Type | Parameters`，如 `Xyz1 min_linewidth 5`）。
  - 靠工程师严格遵守 net 命名前缀约定，脚本按 5 步过程操作文件：
    1. 按 net 名对 net list 文件排序；
    2. 逐行查找以 bus 名前缀开头的第一行；
    3. 对每个匹配行解析出 net 名；
    4. 将 net 名 + 规则文本追加到 rules 文件；
    5. 重复步骤 3 直到行首不再匹配该 bus 名。
  - 输入 `Xyz max_vias 3` 展开为 `Xyz0 / Xyz1 / Xyz2 max_vias 3`。
  - 缺陷：衍生出几十个文件处理脚本，本质是靠排序和字符串匹配“隐式推断”bus，换文件格式就得重写，无法优雅支持交互与规则约束，只能靠文件进/文件出做端到端测试。
- **正面做法（Model-Driven Design，PDF pp. 64–66）**：
  - **显式核心模型**（提及 Figure 3.3 类图，原文提取无图内文字）：定义 `abstract class AbstractNet`（维护 `Set rules`，提供 `assignRule(LayoutRule)` 与 `assignedRules()`）与 `class Net extends AbstractNet`（持有 `private Bus bus`，重写 `assignedRules()` 合并自身规则与 `bus.assignedRules()`）。
  - **隔离技术与推断细节的配套组件表**：
    - `Net List import`（Service）：读 Net List 文件，为每条记录创建 `Net` 实例。
    - `Net Rule export`（Service）：给定 `Net` 集合，遍历每条 `Net` 的 `assignedRules()` 并展开写入 Rules 文件。
    - `Net Repository`：按名称存取 `Net`。
    - `Inferred Bus Factory`：专门隔离“按命名约定从 `Net` 集合推断并创建 `Bus` 实例”的逻辑。
    - `Bus Repository`：按名称存取 `Bus`。
  - **启动装配流程**：`NetListImportService.read` → `NetRepository.addAll` → `InferredBusFactory.groupIntoBuses` → `BusRepository.addAll`。
  - **领域单元测试（JUnit `testBusRuleAssignment`）**：显式构造 `Net a0/a1` 与 `Bus a`，调用 `a.addNet(...)`、`a.assignRule(minWidth4)`，断言 `a0.assignedRules().contains(minWidth4)` 及 `getRule(MIN_WIDTH)`。代码注释特意点出关键原则：`Bus` 在概念上不依赖命名识别，因此其测试也绝不依赖命名识别。
  - **Façade 统一入口**：`assignBusRule(busName, ruleType, parameter)` 同时支持交互式 UI 选总线配规则，以及向后兼容地从旧规则文件读取。

#### 案例 4：Internet Explorer "Favorites" 收藏夹（PDF p. 67，注脚 [1] 致谢 Brian Marick）
- **冲突**：用户以为“收藏夹”是跨会话保存的网站名称列表；实际实现是 Windows 文件系统里的 URL 快捷方式文件，且直接拿文件名当收藏名。
- **恶果**：用户手动保存 `"Laziness: The Secret to Happiness"` 时，弹出莫名报错 `"A filename cannot contain any of the following characters: \/ : * ? " < > |"`（用户疑惑：什么文件名？）；而当网页标题本身含非法字符时，IE 会静默删掉这些字符（悄悄篡改用户数据）。
- **两种“单一模型”修正路径**：
  1. **直接露出底层模型**：明确告诉用户收藏夹就是快捷方式文件，让用户能直接用文件资源管理器整理、把网址快捷方式存到文件系统任意位置，化约束为能力；
  2. **改造底层以匹配用户模型**：改用独立数据文件存储收藏夹，使其遵循网页标题自身的命名规则，同样达成单一模型。

#### 案例 5：作者亲历的“禁碰代码”象牙塔架构师失败案（PDF p. 68）
- 即使作者本人技术经验极深、甚至此前在同一项目带过开发小组，但转任跨团队协调与建模角色后，管理层以“写代码浪费建模人才”为由禁止其写代码或深入实现细节。结果精心提炼的核心模型从未真正落地，团队因平台性能反馈滞后数月而自行绕开模型写代码。由此导出 **Hands-On Modelers** 模式。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“单一迭代闭环”终结“35 卷先期设计 vs 2 个可执行动作”的纯分析模型困局**：`docs/统一底层设计/` 累积了 35 卷 5.4 万行先期设计、`server-plugin/rules/` 铺开了 64 个模块，但 `world/actions/core.json` 一度仅有 `act_choose_origin` 与 `act_wait`，存在大量 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩；真跑到 `feat/s2-n1` 754 人切片时才暴露出 10.5s/天、60+ 种食饮缺 `material` 导致第 6 天全城渴死、未接 `sim-tiers.mjs` 等只能在实现与运行期浮现的真实问题。这正是书中“纯分析模型在无关处钻得过深、关键处反而脱节”的现实翻版。后续应以可玩的白石镇+5 村切片为核心驱动，边跑真实游玩边反向删改过时设计文档与孤岛规则模块，保持文档、数据表与代码指向同一套模型（只删和修）。
  2. **用 Hands-On Modelers 纠正“主会话禁碰代码”导致的架构漂移**：过去主会话被一刀切禁止碰代码、纯靠派卡让多模型写码，完美复现了 Evans 在 PDF p.68 的亲身惨剧——意图在派卡交接中丢失、实现约束与性能反馈滞后、下游 AI 为过测试写浅模块甚至按 bug 误差反算断言。架构决策者必须直接接触真实代码手感并跑真实游玩验证；写码的 AI 也必须理解领域概念而非按卡面机械拼桩。
  3. **用 Letting the Bones Show 对齐“做不到时给世界内原因，不说‘不支持’”的北极星**：如果前端 `client/` 或可选 LLM 叙述层营造出的心智模型与引擎规则（`server-plugin/rules/` + `world/`）不一致（例如叙述暗示可吃可买，底层却因缺 `material`、缺所有权 `social/holdings.mjs` 或账本余额不足静默失败），就会出现 IE Favorites 式的认知割裂。前端 `client/labels.mjs`、`client/app.mjs` 与叙述层应如实映照引擎的真实规则骨架。
- **可复用**
  1. **复用 PCB 案例“隔离外部装载/推断 + 纯净核心领域单测”的拆分手法**：把从 `world/` JSON 读取、装配与世界生成物化的脏活集中在 `server-plugin/rules/load/`（`registry.mjs`、`mount.mjs`、`rx-compile.mjs`）和 `server-plugin/rules/gen/`（`materialize.mjs`、`residents.mjs`、`worldgen-writeback.mjs`），让 `economy/ledger.mjs`、`body/body.mjs`、`social/holdings.mjs`、`travel/position.mjs` 等核心规则模块及单测直接针对显式领域概念验证，从而清理掉 `tests/` 里大量脆弱的、依赖旧快照或凑假绿的测试，配合少量真实游玩 E2E（如 `tests/e2e/vertical-slice-smoke.test.mjs`）提速反馈。
  2. **复用 Façade 统一入口模式**：像 `assignBusRule` 同时承接交互式 UI 与文件输入一样，继续以 `server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot`）作为唯一入口，统一承接 `client/` 无 AI 游玩、可选 LLM 提议层与 E2E 确定性重放（`saveDigest` 逐字节一致），确保不开 AI 也能完整游玩。
- **不适用/需警惕及理由**
  1. **不可照搬书中的“Java 式 OOP 类继承（`AbstractNet` / `Net`）”范式**：《无限原野》是以数据表（`world/` JSON）+ 无语义 L0 内核（`server-plugin/kernel/`，硬上限 ≤15 文件）+ 确定性纯规则模块（`server-plugin/rules/`）构成的数据驱动模拟引擎，且要求确定性序列化与 `saveDigest` 逐字节重放。硬套深层 OOP 对象图与类继承不仅会破坏序列化确定性、增加 GC 与模拟开销（754 人→百万级），还极易滑向为单个意图/物种写特例子类（直接触犯亮圳“不准硬编码”红线）。我们应取其“代码与数据字面表达领域模型”之神，而非 OOP class 之形。
  2. **绝不借“模型与代码一致”之名新增治理门禁或审查层**：严守亮圳红线“只许删和修，不新增门禁或审查层”，绝不能去 `tools/accept/` 新增文档-代码一致性扫描器或模型对齐契约门禁；一致性靠删去孤岛代码与过期设计、并在真实游玩中持续修订来维持。
  3. **前端与叙述层“露骨”的尺度需「产品拍板」**：文字修仙 RPG 兼具“规则透明可预测”与“世界沉浸感”双重诉求——到底哪些底层模型数据直接以数值/结构露给玩家（如双分录账目、具体饱腹/口渴阈值、NPC 作息与持有关系），哪些转译为世界内自然措辞，需「产品拍板」。

---

## Part II: The Building Blocks of a Model-Driven Design（导言，PDF pp. 70–71）

### 1. 本章具体在讲什么

这两页是全书第二部分（第 4–6 章）的总起导言，起承上启下作用：第一部分讲清了知识消化、通用语言与模型驱动设计的宏观原则，但要在混乱现实中让软件实现始终与模型保持同步（in lockstep），必须把注意力落实到**微观构建块（individual elements）**的精细设计决策上。

导言交代了第二部分的理论渊源、组织形式与核心逻辑：
1. **定位**：本书不是面向对象设计入门，也不鼓吹颠覆性的激进设计公理，而是重新调整既有最佳实践的着力点，使之服务于模型驱动设计。
2. **理论基石**：声明本书设计风格主要遵循**责任驱动设计（Responsibility-Driven Design）**，大量借鉴**契约式设计（Design by Contract，尤其在第三部分）**，并与经典面向对象最佳实践保持一致。
3. **韧性原则**：承认现实项目总会撞上让教科书原则“看起来用不上”的坑，强调只有理解基础原则如何支撑 MDD，开发者才能在必要妥协时不至于让整体设计脱轨。
4. **模式语言组织与导航图**：预告接下来三章将以“模式语言（pattern language，见附录 A）”形式呈现，并给出全篇构建块的导航图（注：PDF p. 70 含图题 *"A navigation map of the language of MODEL-DRIVEN DESIGN"*，原文文本提取未包含图内节点文字），说明共享标准模式既能带来设计秩序、方便团队彼此读懂代码，又能直接丰富 **UBIQUITOUS LANGUAGE**。
5. **三步落地抓手**：先隔离领域设计（第 4 章），再用精准区分界定模型元素含义（第 5 章），再遵循成熟元素模式管理生命周期（第 6 章）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **小尺度基础决定大尺度架构成败 [PDF pp. 70–71]**
   - 原话：*"Careful crafting at this small scale gives developers a steady platform from which to apply the modeling approaches of Parts III and IV."*（在小尺度元素上的精心打磨，才为开发者提供了应用第三、四部分深层建模与战略设计的稳固平台。）
   - 结语 [PDF p. 71]：*"Elaborate models can cut through complexity only if care is taken with the fundamentals, resulting in detailed elements that the team can confidently combine."*（复杂精妙的模型唯有立足于扎实的基础要素、产出团队能放心组合的细粒度元素，才能真正劈开复杂度。）

2. **三大既有设计理论谱系 [PDF p. 70]**
   - **Responsibility-Driven Design（责任驱动设计）**：引用 Wirfs-Brock et al. 1990 及更新版 Wirfs-Brock 2003。
   - **Design by Contract（契约式设计）**：引用 Meyer 1988（特别指出第三部分将大量运用）。
   - **通用面向对象最佳实践**：引用 Larman 1998。

3. **懂原理才能“有章法地妥协而不脱轨” [PDF p. 70]**
   - 原话：*"To make the domain-driven design process resilient, developers need to understand how the well-known fundamentals support MODEL-DRIVEN DESIGN, so they can compromise without derailing."*（要让 DDD 过程具备韧性，开发者必须理解经典基础原则如何支撑模型驱动设计，从而在现实妥协时不致脱轨。）

4. **标准模式语言即通用语言的扩充 [PDF p. 70]**
   - 团队共享一套标准构建块模式（第 4–6 章，按附录 A 的 pattern language 组织），既让设计有序、让成员更易看懂彼此的代码，又把这些模式词汇直接融入 **UBIQUITOUS LANGUAGE**，便于讨论模型与设计决策。

5. **建模的艺术性与实现的系统性 [PDF p. 70]**
   - 原话：*"Developing a good domain model is an art. But the practical design and implementation of a model's individual elements can be relatively systematic."*（构思出好领域模型是一门艺术，但单个模型元素的工程设计与实现可以相对系统化。）

---

### 3. 书里给的具体做法、步骤与案例

本导言不含独立代码案例，主要给出第二部分（第 4–6 章）的三步系统化实施路线与方法论工具：
1. **步骤一：隔离领域（Isolating the domain）**——将领域设计与软件系统中的大量非领域关切（UI、基础设施等）隔离开，使代码与模型的对应关系清晰可见（第 4 章主题）[PDF p. 70]。
2. **步骤二：明晰元素区分（Defining model elements according to distinctions）**——按明确的概念区分界定不同模型元素，使其语义更锐利（对应第 5 章等）[PDF p. 70]。
3. **步骤三：套用成熟单元素模式（Following proven patterns for individual elements）**——依据验证过的元素模式组织实现，产出具可实现性的模型，并用导航图（Navigation Map）把握各模式间的关联关系（注：原图节点文字未在文本提取中呈现）[PDF pp. 70–71]。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“责任驱动 + 契约式不变量”守住核心规则质量**：《无限原野》的 `server-plugin/rules/` 涵盖经济、生理、社交、地理、时间等子域，真正决定系统可信度的是每个模块内部清晰的职责与不可违背的不变量（如 `economy/ledger.mjs` 的双分录钱物守恒、因果来源事件、`transaction.mjs` 原子提交），而不是外围堆积 6.2 万行的检查工具。
  2. **“有章法地妥协而不脱轨”直接指导性能与仿真分级**：从白石镇 754 人扩展到百万级人口，不可能对全图所有人逐帧跑同精度结算；理解领域核心不变量（哪些守恒与因果不能妥协）与表现细节（哪些可由 `sim/sim-tiers.mjs` 按远近/重要度分级近似）的边界，才能在性能达标的同时不破坏世界真实感。
- **可复用**
  1. **在多 AI 协作中复用精简统一的构建块术语**：面对主会话统筹 + 多模型写码/审卡的频繁换班，把现有代码结构收束成几类人人（每轮会话）一眼能懂的标准词汇——“L0 无语义原语（`kernel/`）”“领域规则（`rules/`）”“世界数据表（`world/`）”“薄入口与宿主（`index.mjs`、`serve.mjs`）”“前端（`client/`）”——可直接在现有 `CLAUDE.md` 与精简后的任务卡中沿用，降低上下文交接损耗。
- **不适用/需警惕及理由**
  1. **严禁把模式导航图当成“必须凑齐的目录清单”**：《无限原野》当前已经有 64 个规则模块、大量 0 生产调用孤岛，绝不需要为了套齐书里的模式语言而新造 Factory/Repository/Service 目录或抽象层；应借其思路**删减并打通**现有代码，而非增加新结构。
  2. **不新增任何契约审查工具或静态门禁**：契约式思维应用于把规则函数与数据校验本身写清楚，绝不转化为 `tools/accept/` 里的新检测器（严守亮圳“只许删和修，不新增门禁或审查层”红线）。

---

## Chapter Four. Isolating the Domain（PDF pp. 72–82）

### 1. 本章具体在讲什么

本章阐述实施模型驱动设计的**第一先决条件**：把直接解决领域问题的代码从庞杂的技术与界面代码中彻底隔离出来。

全章结构紧凑，从正反两面讲透“为何隔离、怎么隔离、框架怎么用、何时不该隔离、还有哪些隔离”：
1. **开篇定调（PDF p. 72）**：指出软件中真正解决领域问题的代码往往只占很小比例，却承载着不成比例的重要性；不能迫使开发者“像在满天繁星里辨认星座一样”从海量杂项对象中挑出领域对象。
2. **核心模式：Layered Architecture（分层架构，PDF pp. 73–77）**：
   - 先用“航运应用为货物选择目的城市”拆解一个极简交互背后的五段代码，揭示把 UI、数据库和业务逻辑混写在一起（虽短期省事）带来的长期灾难。
   - 给出业界收敛出的**四层概念架构**（User Interface、Application、Domain、Infrastructure）及单向依赖规则。
   - 以**在线银行资金转账（Online Banking Funds Transfer）**为例，具体演示各层职责分配，并点出“领域层拥有根本业务规则”“解耦的价值首先在于易理解易维护而非频繁换 UI”。
   - **Relating the Layers（层间连接，PDF pp. 76–77）**：说明向下直接调用、向上靠回调/观察者（Observer），综述 MVC / Model-View Separation / Application Coordinator 等 UI 连接模式，以及基础设施层以 Service 形态供上层调用的机制。
   - **Architectural Frameworks（架构框架，PDF p. 77）**：剖析侵入式基础设施框架的双刃剑效应，借早期 J2EE 把所有领域对象硬做成 Entity Bean 的反面教训，倡导**选择性、最小化使用框架**，防止框架变成束缚领域设计的“紧身衣（straitjacket）”。
3. **画龙点睛：The Domain Layer Is Where the Model Lives（领域层即模型栖身之所，PDF p. 78）**：明确指出分层架构千变万化，但 DDD 唯一强制要求存在的就是被干净隔离的**领域层**。
4. **反面对照：The Smart UI "Anti-Pattern"（智能 UI“反模式”，PDF pp. 79–81）**：坦诚剖析为何大量项目没做分层却依然可行——对需求简单、以表单录入展示为主、团队缺乏高级建模经验、工期紧迫的小项目，把逻辑直接写进 UI + 关系型数据库 + 4GL 工具反而是合理选择。详细列举其 7 条优势与 4 条致命劣势，给出关键战略忠告：**Smart UI 与 MDD 是互斥分岔路，既不要在 Smart UI 里硬上重型语言/基础设施“两边下注”，也不要指望先写 Smart UI 再渐进迁移到 MDD**；同时点出中间方案（如 Transaction Script）。
5. **延伸预告：Other Kinds of Isolation（其他形式的隔离，PDF p. 82）**：提醒读者除了 UI 与基础设施，未整合的外部领域组件、其他团队的不同领域模型以及领域模型自身膨胀同样会腐化模型，为第 14 章（Bounded Context、Anticorruption Layer）与第 15 章（Distillation）埋下伏笔。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **领域代码占比虽小，却是系统灵魂，必须单独成片 [PDF p. 72]**
   - 原话：*"The part of the software that specifically solves problems from the domain usually constitutes only a small portion of the entire software system, although its importance is disproportionate to its size."*（专门解决领域问题的软件部分通常只占整个系统的一小块，但其重要性与体量完全不成比例。）
   - 隐喻：不能被迫像“在夜空中辨认星座（*like trying to identify constellations in the night sky*）”一样从混杂对象里费力找出领域模型。

2. **混写逻辑的短期诱惑与长期灾难 [PDF p. 73]**
   - 把 UI、数据库（原文排印 `data-base`）和支持代码直接塞进业务对象，或把业务逻辑塞进 UI 控件和数据库脚本，短期看似最快见效。
   - 恶果：领域代码四散难寻、难以推理；肤浅的 UI 改动竟会悄悄改变业务规则；改一条业务规则要翻遍 UI 与数据库代码；无法建立连贯的模型驱动对象；自动化测试变得别扭；系统只要稍微复杂就彻底不可理解。

3. **Layered Architecture（分层架构）核心规则与四层定义 [PDF pp. 74–75]**
   - 引用 Buschmann et al. 1996 (pp. 31–51) 分层模式。
   - 依赖法则 [PDF p. 74]：*"The essential principle is that any element of a layer depends only on other elements in the same layer or on elements of the layers 'beneath' it. Communication upward must pass through some indirect mechanism."*（任一层元素只能依赖同层或下层元素；向上通信必须经过间接机制。）
   - **四层标准职责表 [PDF p. 74]**：
     - **User Interface（表现层）**：向用户展示信息、解释用户命令；外部参与者也可以是另一个计算机系统，而不限于人类。
     - **Application Layer（应用层）**：定义软件要完成的任务并指挥领域对象协作求解。**必须保持薄（*"This layer is kept thin."*）**——**不含业务规则或领域知识**，不持有反映业务状况的状态（但**可以**持有反映用户/程序任务进度的状态）。
     - **Domain Layer（领域层 / 模型层）**：表达业务概念、业务状况信息与业务规则；控制并使用反映业务状况的状态（技术持久化委托给基础设施层）。这是业务软件的心脏。
     - **Infrastructure Layer（基础设施层）**：提供支撑上层的通用技术能力（给应用层发消息、给领域层做持久化、给 UI 画控件、提供跨层交互的架构框架）。
   - 模式处方（Therefore）[PDF pp. 74–75]：按层切分复杂程序，层内高内聚、仅向下依赖、向上松耦合；把**全部**与领域模型相关的代码集中到领域层，使领域对象彻底摆脱“展示自己、存储自己、管理应用任务”的包袱。
   - 演化与部署收益 [PDF p. 75]：各层因不同原因、以不同速率演化，隔离可大幅降低维护成本；并便于在分布式系统中将不同层灵活部署到不同服务端/客户端以降低通信开销（引用 Fowler 1996）。

4. **解耦 UI 的真正意义 [PDF pp. 75–76]**
   - 根本业务规则必须归属领域层而非应用层（例：*"Every credit has a matching debit."*）。
   - 解耦 UI（例如能把界面表单换成 XML 线协议请求而不改应用层与下层）的真正价值：**"not because projects frequently need to replace user interfaces with wire requests but because a clean separation of concerns keeps the design of each layer easy to understand and maintain."**（主要不是因为项目真会频繁拿 XML 换掉 UI，而是因为清晰的关注点分离让每一层都更易理解与维护。）

5. **层间连接与基础设施的“领域无知”原则 [PDF pp. 76–77]**
   - 向上通信靠回调（callbacks）或观察者（OBSERVERS，引用 Gamma et al. 1995）[PDF p. 76]。
   - UI 连接模式：MVC（20 世纪 70 年代 Smalltalk 首创）、Fowler (2002) 的诸多变体、Larman (1998) 的 MODEL-VIEW SEPARATION PATTERN 与 APPLICATION COORDINATOR——只要能让设计领域对象时不必同时操心 UI，采用哪种风格都可以 [PDF p. 76]。
   - 基础设施层的底线 [PDF p. 76]：通常不主动发起领域层动作；**身处领域层“之下”，它不应对所服务的具体领域有任何特定知识（*"Being 'below' the domain layer, it should have no specific knowledge of the domain it is serving."*）**；常以接口良好的 **SERVICES** 提供能力，让调用方只管“何时调用”，不管“如何实现”。

6. **Architectural Frameworks（架构框架）的克制与最小化原则 [PDF p. 77]**
   - 解释了一个看似反直觉的现象：当领域对象继承框架抽象基类时，子类位于父类之上的更高层，因为“哪一方知道另一方更多”（子类依赖并知晓父类，反之不然）。
   - 警告：框架极易碍事——要么做出过多假设限制领域设计选择，要么沉重拖慢开发速度；必须警惕对技术方案的盲目热情，***"elaborate frameworks can also straitjacket application developers."***（精致繁复的框架同样会把应用开发者捆进紧身衣。）
   - 最佳实践：选择性地只使用框架最有价值的功能，不求“一刀切（one-size-fits-all）”，保持极简主义以维持业务对象的可读性与表达力。

7. **领域层是 DDD 唯一不可缺的隔离层 [PDF p. 78]**
   - 原话：*"However, domain-driven design requires only one particular layer to exist."* / *"Isolating the domain implementation is a prerequisite for domain-driven design."*（不同项目分层方案可异，但 DDD 唯一必须存在的是领域层；隔离领域实现是 DDD 的先决条件。）

8. **Smart UI “反模式”的客观定位与互斥警告 [PDF pp. 79–81]**
   - 客观承认：只在 DDD 语境下带点调侃地称其为“反模式（anti-pattern）”，在简单数据录入/展示型项目、短工期、低预期、团队缺乏高级建模能力时，它反而是正当且高效的模式 [PDF p. 79]。
   - 适用判断 [PDF p. 79]：*"Domain-driven design pays off best for ambitious projects, and it does require strong skills. Not all projects are ambitious. Not all project teams can muster those skills."*（DDD 在雄心勃勃的复杂项目上回报最高，且确实需要强技能；并非所有项目都有此野心或团队能力。）
   - **禁止两边下注（Don't hedge your bet）[PDF p. 80]**：
     - 选了 Smart UI 就用 4GL / 可视化快速工具，不要硬上 Java 等重型灵活语言与复杂基础设施（*"Just using a flexible language doesn't create a flexible system, but it may well produce an expensive one."*）。
     - **不可渐进迁移**：一旦走了 Smart UI，无法平滑重构到 MDD，只能整块替换应用 [PDF p. 80]。
     - **立志做 MDD 必须从第一步就隔离领域层**：即便雄心勃勃的团队也要从简单功能起步，但最初几步就必须是模型驱动 + 隔离领域层，否则极易被锁死在 Smart UI 里 [PDF pp. 80–81]。
   - 中间路线与底线 [PDF p. 81]：提及 Fowler (2002) 的 **TRANSACTION SCRIPT（事务脚本）**（分离了 UI 与应用，但不建对象模型）。底线是：只要架构能隔离领域代码、允许内聚的领域设计与系统其余部分松耦合，就能支撑 DDD；做复杂应用就应咬牙配齐专家、远离 Smart UI。

9. **警惕领域之外的其他腐化源 [PDF p. 82]**
   - 即使彻底隔离了 UI 和基础设施，仍有三大威胁会模糊和破坏领域模型：(1) 未完全融入当前模型的其他领域组件；(2) 其他开发团队对同一领域采用的不同模型；(3) 过于庞大的领域模型自身失控臃肿。分别指向第 14 章（**BOUNDED CONTEXT**、**ANTICORRUPTION LAYER**）与第 15 章（**Distillation**）。

---

### 3. 书里给的具体做法、步骤与案例

#### 案例 1：航运系统“选择货物目的城市”（PDF p. 73）
- 一个极简单的用户动作包含 5 类代码：(1) 屏幕绘制控件；(2) 查询数据库获取所有可选城市；(3) 解释并校验用户输入；(4) 将所选城市关联到货物对象；(5) 提交变更到数据库。
- 其中只有第 (4) 步真正属于航运业务领域，其余皆为 UI、应用与基础设施代码——直观证明了领域代码占比小、极易被淹没。

#### 案例 2：在线银行资金转账分层设计（PDF pp. 75–76）
- **场景**：用户输入/选择两个账号与金额并发起转账（略去安全等技术特性，简化领域以便展示；提及 Figure 4.1，原文提取无图内交互细节文字，仅含图题 *"Objects carry out responsibilities consistent with their layer and are more coupled to other objects in their layer."*）。
- **分层职责**：
  - UI 层负责表单/按钮展示与命令接收（可无感替换为 XML 线请求）；
  - Application 层协调转账流程与事务边界，不知请求来源、不含业务规则；
  - Domain 层掌控核心业务规则（如 `"Every credit has a matching debit."` 每一笔贷记必有对应借记）；
  - Infrastructure 层承担底层持久化等通用技术能力。
- **元反思（PDF p. 76）**：作者自嘲 Figure 4.1 恰好反证了不隔离领域的弊端——因为一张图里不得不塞进从请求到事务控制的一切，领域层被迫“降智简化（dumbed down）”；一旦隔离领域层，纸面和脑力空间才足以容下真正的账本（ledgers）、借贷对象（credit and debit objects）或货币交易对象（monetary transaction objects）。

#### 案例 3：基础设施作为 Service 的邮件发送解耦（PDF p. 76）
- 在基础设施层定义一个通用的消息发送接口，由应用层调用。底层可挂接电子邮件发送器、传真发送器或其他实现；主要收益在于简化应用层，使其只管“何时发送”，不管“怎么发送”。

#### 案例 4：早期 J2EE Entity Bean 的架构框架反例（PDF p. 77）
- **反例**：早期 J2EE 应用把所有领域对象一律实现为 Entity Bean，结果同时拖垮运行性能与开发速度。
- **正确做法**：将 J2EE 框架仅用于较粗粒度对象，绝大部分业务逻辑用普通 Java 对象（generic Java objects）实现，减少与框架的耦合，保持业务对象简洁可读。

#### 案例 5：Smart UI 模式的实施配方与利弊清单（PDF pp. 79–81）
- **实施做法**：把所有业务逻辑直接写进 UI；把应用切碎成一个个独立的小界面功能并内嵌规则；以关系型数据库作为共享数据仓库；使用最高度自动化的 UI 构建工具与 4GL 可视化编程工具。
- **7 项优势（PDF p. 80）**：
  1. 简单应用立即可获高生产力；
  2. 经验较浅的开发者几乎无需培训即可上手；
  3. 需求分析不足可通过快速出原型给用户试用并就地修改来弥补；
  4. 小应用间彼此解耦，排期准确，增加新的简单功能容易；
  5. 关系型数据库擅长在数据层做集成；
  6. 4GL 工具非常契合；
  7. 交接维护时，程序员看不懂某块可直接推倒重写，因为改动局限在单个 UI 内。
- **4 项劣势（PDF p. 80）**：
  1. 除数据库外难以做应用集成；
  2. 毫无行为复用与业务抽象，同一条业务规则要在每个用到的操作里重复写；
  3. 缺乏抽象导致无法重构，快速原型与迭代很快撞上天花板；
  4. 复杂度迅速将团队淹没，系统只能横向堆更多简单表单，没有任何平滑演进到丰富行为的路径。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用四层职责对照《无限原野》现有架构并严守边界**：
     - **UI 层（表现与解释）**：`client/`（473 行极简 Web 前端）+ 可选的 LLM 理解/叙述层。只做信息呈现与意图提议，严禁把世界规则写入 `client/app.mjs` 或让 LLM 越权改状态（与北极星第 3 条“规则引擎是唯一真相”完全一致）。
     - **Application 层（必须保持薄）**：`server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot`）与 `tools/host/serve.mjs`。只负责编排单次交互/存档流程，不写游戏业务规则。
     - **Domain 层（核心模型栖身地）**：`server-plugin/rules/` + `world/` 数据表。集中全部修仙世界规则、经济守恒、身体代谢、社交持有、时空环境与模拟分级逻辑。
     - **Infrastructure 层（位于下方、无领域语义）**：`server-plugin/kernel/`（`storage.mjs`、`transaction.mjs`、`det-math.mjs`、`scheduler.mjs`、`save.mjs`、`rx.mjs` 等，硬上限 ≤15 文件且无领域语义）。书中“基础设施层不应含任何具体领域知识”的原则，直接解释了为何此前把中文正则塞进 `handles.mjs` 绕过豁免是严重的架构逆向污染——问题应通过在正确层修复来解决，而非靠豁免表遮羞。
  2. **借鉴 J2EE Entity Bean 教训，警惕底层机制成为领域设计的“紧身衣”**：不要让通用基础设施（如事务包装、表达式引擎 `rx.mjs`、状态序列化）强加过细粒度的重型开销到每一个微小实体更新上；`feat/s2-n1` 推进 754 人曾耗 10.5s/天，核心症结之一正是未按粒度接入 `sim/sim-tiers.mjs` 分层模拟。选择性、粗细得当地运用底层机制，才能兼顾模型表达力与百万级扩展目标。
  3. **明确拒绝 Smart UI，哪怕现在只打通首片最小可玩切片**：《无限原野》的目标是极自由、真实运转、钱物守恒、因果可追溯的修仙世界，绝不能为了图快让白石镇+5 村先“能点能玩”，就把临时逻辑硬塞进 `client/` 或 `serve.mjs`。正如 Evans 警示：一旦走了 Smart UI 便无法平滑迁移，哪怕第一步只有几个可玩动作（补齐 `world/actions/core.json`），也必须在隔离好的领域层内通过通用规则原语实现。
  4. **直面“其他形式的隔离”预警**：PDF p.82 提到的“庞大领域模型自身臃肿”与“多团队模型不一致”，正对应当前 `server-plugin/rules/` 64 个模块并行扩张、多 AI 工作树并发导致的模型漂移与缺字段断链（如 60+ 种食饮缺 `material`）。下一步的重点不是继续加新子系统，而是把已有领域子域的契约接通、把 0 调用孤岛删干净。
- **可复用**
  1. **复用在线银行转账示例的“领域层独掌守恒不变量”模式**：就像 `"Every credit has a matching debit"` 归属 Domain Layer 且需用 Ledger/Credit/Debit 表达一样，《无限原野》的钱物守恒必须全部收敛在 `server-plugin/rules/economy/ledger.mjs` 双分录账本与统一原语中，所有消费、贸易、生产、消耗动作统一走同一领域原语，绝不在 `index.mjs` 或单个动作里特例增减余额（直接落实亮圳“不准硬编码”红线）。
  2. **复用 UI 无关的薄应用接口**：像银行示例可同时接 UI 与 XML 线协议一样，保持 `client/` Web 前端、`tests/e2e/vertical-slice-smoke.test.mjs` 自动化真实游玩、以及未来可选 LLM 提议层全部共用 `server-plugin/index.mjs` 的同一套 `act` 协议，杜绝“前端一套规则、AI 一套规则、测试一套规则”。
  3. **用四条极简分层心法人工审 diff**：后续评审代码改动时，直接对照“UI 不含规则 / 应用层保持薄 / 领域层集中不变量 / kernel 无领域语义”四句话即可快速识别越界耦合，无需任何额外自动化治理框架。
- **不适用/需警惕及理由**
  1. **切忌照搬企业级 Java 的“多层样板套娃”**：书成于 2003 年企业级应用语境，若把四层机械放大成 Controller → Facade → ApplicationService → DomainService → Repository → DAO 等层层透传文件，会与《无限原野》1.4 万行核心代码的精悍体量背道而驰，反而加重当前“横向大架构超前、可玩切片滞后”的病灶。保持现有 `client/`、`index.mjs + serve.mjs`、`rules/ + world/`、`kernel/` 四块清晰边界即可，不新造中间层。
  2. **严禁为落实分层而新增静态依赖扫描门禁或审查层**：严守亮圳红线“只许删和修，不新增门禁或审查层”，绝不向 `tools/accept/` 增加新的层级 import 检查器、白名单或豁免规则；正在进行的 `SLIM-1B` 瘦身不受干预。
  3. **内部只读调试工具 vs 正式游玩界面的边界，以及可选 LLM 层的交互定位需「产品拍板」**：仅供开发者排查 754 人世界状态的临时只读检查页面可以简单直出，不必大动干戈套分层；但面向玩家的 UI 交互范式（纯极简文字面板还是带结构化状态栏/指令快捷入口）以及可选 LLM 在表现层与叙述层的确切边界，属于产品体验抉择，需「产品拍板」。

---

<!-- unit:u02 pages:83-115 -->

## Chapter Five. A Model Expressed in Software（PDF pp. 83–115；原分段 Part 1 pp. 83–108 / Part 2 pp. 109–115）

> **文本完整性与版面说明**：本单元原文来自 Team LiB 电子版文本提取，仅含 `PDF_PAGE` 页码、不含纸书页码，下文严格以 `[PDF p.XX]` 标注，不编造纸书页码。`[PDF p.84]` 为空白过渡页（仅含 `[ Team LiB ]` 标记，无正文）；文中的 `Figure 5.1`–`Figure 5.6` 在纯文本提取中仅保留图题、缺失图形内容，但周围正文完整说明了各图含义，下文均按原文如实记录。

---

### 1. 本章具体在讲什么

本章解决的核心问题是：**如何在代码细节层面把领域模型真实地表达出来，并在面对持久化、性能、技术框架等现实妥协时，仍不丧失“模型驱动设计（Model-Driven Design, MDD）”的威力** `[PDF p.83]`。全章由浅入深分为六个核心板块（也是后续第 6 章生命周期管理与第四部分战略设计的地基）：

1. **导言（`[PDF p.83]`；`[PDF p.84]` 空白页）**：交代模型与实现的连接必须在细节层落实。概览全章脉络：先以“关联（Associations）”展示细节实现如何决定 MDD 的生死；再区分表达模型的三大元素模式——**实体（Entities）**、**值对象（Value Objects）**、**服务（Services）**；接着把高内聚低耦合提升到领域概念层面讨论**模块（Modules）**；最后讨论**建模范式（Modeling Paradigms）**与多范式混合的务实权衡。
2. **关联（Associations，`[PDF pp.85–90]`）**：指出现实世界和早期头脑风暴中遍地都是多对多双向关联，但它们既难实现维护又信息贫乏。给出约束关联的三种方法（规定遍历方向、添加限定符降多重性、消除非必要关联），并通过“国家—总统”与“证券账户（Brokerage Account）”的内存/SQL 双实现对比，说明模型关联必须与软件遍历机制一一对应。
3. **实体（Entities，又称 Reference Objects，`[PDF pp.91–96]`）**：论述由“跨时间与跨形态的身份连续性”而非属性定义的对象。包含三大层次：（1）为什么身份重要（房东误诉案、跨系统客户、银行交易对账、`==` 内存身份的局限、体育场指定座位 vs 自由入座）；（2）**如何建模实体（Modeling ENTITIES）**——保持实体精简，只保留身份标识、常用匹配属性与核心行为，其余下放到关联实体或值对象；（3）**如何设计身份操作（Designing the Identity Operation）**——比较自然复合键、不可变系统生成 ID（内部/对外）、外部跨系统 ID（如 SSN、电话号码）以及人机协同判定（支票对账）的利弊与坑点。
4. **值对象（Value Objects，`[PDF pp.97–102]`）**：论述没有概念身份、专门描述事物特征的对象。破除“给每个对象都配 ID”的惯性思维，借“儿童画笔”和“地址是不是值对象（邮购/邮政/电力三场景）”阐明身份取决于领域语境；说明值对象可以很复杂（含算法、组合结构，甚至引用实体）且应构成“完整值（WHOLE VALUE）”；深入展开**设计值对象（拷贝 vs 共享、不可变性、享元优化、何时破例允许可变性、数据库物理聚集与反规范化调优）**，并指出**值对象之间不应存在双向关联**。
5. **服务（Services，`[PDF pp.103–106]`）**：处理“本质上是动作/过程、不属于任何单一实体或值对象”的领域概念。在“滑向过程式编程”和“强塞给对象导致污染/造出无意义 `*Manager` 伪对象”之间划清界限；给出好服务的三大特征（领域概念、以模型元素定义接口、无状态）；明确区分**应用服务、领域服务、基础设施服务**三层边界（以银行转账与邮件通知为例）；讨论服务的**粒度控制**（防领域知识泄漏到应用/UI 层）与**访问方式**（反对为逻辑分层滥用 J2EE/CORBA）。
6. **模块（Modules，又称 Packages，`[PDF pp.107–111]`）**：将模块视为模型的一等公民和“领域故事的章节”，把低耦合高内聚从机械技术指标升华为人类认知负荷管理；指出模块应随模型共同演化（**Agile MODULES**），并以 Java 导入规范为例展示如何降低重构阻力；重点剖析**基础设施驱动分包的陷阱（The Pitfalls of Infrastructure-Driven Packaging）**（J2EE Entity/Session Bean 割裂、真实项目 4 层分包把模型毁成贫血模型的教训），提出“仅用包分离领域层与其他层，领域内部把分包自由还给领域开发者”的原则，并说明声明式生成代码这一例外；最后总结本章四模式并预告第 6 章的支撑对象（仓库/工厂）。
7. **建模范式（Modeling Paradigms，`[PDF pp.112–115]`）**：解释面向对象范式为何占主导（内在平衡+生态与社区成熟度），以 1990 年代初大规模采用不成熟面向对象数据库（OODB）的惨痛教训警示技术冒进风险；讨论**对象世界中的非对象元素**（如 Prolog、数学计算、规则引擎、工作流引擎、关系数据库），剖析混合规则引擎容易裂成“静态数据存储+零散规则小程序”两张皮的病灶，最终总结出混用非对象元素的**四条经验法则**，并过渡到第 6 章的关系数据库持久化议题。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 一、总纲与关联（Associations）
- **细节决定模型驱动设计的成败** `[PDF p.83]`：*"Connecting model and implementation has to be done at the detail level."*（模型与实现的连接必须在细节层面完成，否则面对实现妥协时就会丢掉 MDD 的穿透力。）
- **模型关联与软件机制等价律** `[PDF p.85]`：*"For every traversable association in the model, there is a mechanism in the software with the same properties."*（模型中每一条可遍历关联，在软件中都必须有一个具备相同性质的机制——无论是内存指针/集合，还是封装好的数据库查询。）
- **约束关联的三板斧** `[PDF p.85]`：
  1. 施加遍历方向（Imposing a traversal direction）——双向关联意味着两个对象必须绑在一起理解，单向化既降耦合又表达领域中的天然方向偏向；
  2. 添加限定符降低多重性（Adding a qualifier, effectively reducing multiplicity）——把领域规则直接嵌进模型与代码；
  3. 消除非必要关联（Eliminating nonessential associations）——终极简化 `[PDF p.86]`。
- **普遍约束赋予双向关联语义分量** `[PDF p.86]`：当你一贯按领域偏向约束关联后，少数被保留下来的双向关联就会清晰传达“双向性本身就是领域语义与应用必需”。

#### 二、实体（Entities / Reference Objects）
- **实体的本质是身份连续性而非属性** `[PDF p.91–92]`：*"Many objects are not fundamentally defined by their attributes, but rather by a thread of continuity and identity."*（许多对象本质上不是由属性定义的，而是由贯穿生命周期、甚至跨越不同形态/系统/存储形式的连续身份线索定义的。）身份错认（mistaken identity）在软件里会直接导致数据损坏和程序错误 `[PDF p.91–92]`。
- **模型 ENTITY ≠ Java Entity Bean** `[PDF p.92, 脚注 1]`：脚注明确澄清，模型里的 ENTITY 是领域模型的基本语义分类，绝大多数实体就是普通对象，与 J2EE 的 Entity Bean 框架概念不是一回事。
- **语言内置对象身份（如 Java `==`）不可靠** `[PDF p.92, p.94]`：比较内存地址只对 JVM 或本地缓存框架有意义；一旦经历数据库存取、网络传输或分布式多版本同步，每次都会生成新实例，内存身份立刻丢失。身份定义必须源于领域模型。
- **“相同”的定义权归模型所有** `[PDF p.93]`：*"The model must define what it means to be the same thing."* 两个属性完全不同的对象（甚至不同类，如银行对账单记录与支票簿记录）可以拥有同一身份；两个属性完全相同的对象（同日同账户同金额的两笔存款）也可以是不同实体 `[PDF p.93]`。
- **身份不是物理世界固有的，而是按用途叠加的** `[PDF p.93]`：*"Identity is not intrinsic to a thing in the world; it is a meaning superimposed because it is useful."* 同一现实事物在不同场景下既可能是实体也可能不是实体（如指定座位的体育场座位 vs 自由入座的座位）。
- **实体建模原则：保持精简（spare）** `[PDF p.93–94]`：把实体定义剥离到最本质的特征——尤其是用于标识、查找或匹配的属性，加上核心行为及该行为必需的属性；其余属性与行为移交给关联的其他实体或值对象。除维护身份外，实体主要靠协调它所拥有的对象来履行职责。
- **ID 设计与不可变纪律** `[PDF p.94–96]`：
  - 标识属性必须在整个系统范围内保证唯一（含分布式与归档场景）`[PDF p.94]`；
  - 复合自然键要注意业务例外（如日报的“报社+城市+日期”会遇到号外与改名）`[PDF p.95]`；
  - 分配的 ID 符号一旦创建必须被视为**不可变（immutable）**，跨越数据库扁平化与重建仍须保留，框架不强制时要靠工程纪律守住 `[PDF p.95]`；
  - 外部 ID 有盲区与变更风险（如美国 SSN 缺儿童/非居民且涉隐私，电话号码可共享/更换/回收再分配），系统采用外部 ID 时须由用户承担唯一性责任并提供异常处理工具 `[PDF p.95]`；
  - 别迷失在纯技术发号里：若 ID 不对应领域中有意义的区分，只会更添混乱；必要时应引入人工确认（如支票对账软件给出候选匹配、用户最终拍板）`[PDF p.95–96]`。

#### 三、值对象（Value Objects）
- **值对象的正面定义** `[PDF p.97–98]`：*"An object that represents a descriptive aspect of the domain with no conceptual identity is called a VALUE OBJECT."* 值对象不是“仅仅没有身份的残缺物”，而是用来**描述事物特征**的模型元素——我们只关心它“是什么（what）”，不关心它是“谁/哪一个（who/which）”。
- **反对一刀切给所有对象分配 ID（对抗复杂度原则）** `[PDF p.97]`：*"Software design is a constant battle with complexity. We must make distinctions so that special handling is applied only where necessary."* 给非实体强加 ID 会扼杀性能优化、增加分析/分布式追踪成本、并把模型搅成一团浆糊。
- **值对象不等于简单基本类型** `[PDF p.98]`：值对象可以拥有复杂算法（混色）、可以层层组合（窗型→窗户→墙体），甚至可以**引用实体**（地图算出的 `Route` 是值对象，却引用了洛杉矶、旧金山、太平洋海岸公路三个实体）。
- **概念完整性（WHOLE VALUE 模式）** `[PDF p.99, 脚注 2]`：引用 Ward Cunningham 的 `WHOLE VALUE` 模式——构成值对象的属性应当组成一个概念整体（如街道、城市、邮编聚成 `Address`，而不是散落在 `Person` 上）。
- **不可变性是值对象安全共享与传参的基石** `[PDF p.98–100]`：可修改的值对象一旦在多个拥有者之间共享、或作为参数/返回值流转到外部（"wandering object"），就可能被篡改从而破坏原拥有者的不变量；因此应默认设计为**不可变（只能整体替换）**，或传递拷贝。
- **何时共享 vs 拷贝** `[PDF p.100]`：共享可借助享元模式（FLYWEIGHT）省下海量冗余对象，但在分布式系统中传引用会导致频繁远程通信，反而不如传完整拷贝。仅在满足三条件时优先共享：（1）节省空间/数据库对象数至关重要；（2）通信开销低（如集中式服务器）；（3）共享对象**严格不可变**。
- **语言不支持不等于概念无用** `[PDF p.100]`：主流语言无法直接声明“实体”或全面强制不可变，这不代表区分没用，而是需要通过命名约定、精选文档和充分讨论来靠纪律维系。
- **红旗警告——可变值对象绝对不可共享** `[PDF p.101]`：*"Just to reiterate: If a VALUE's implementation is to be mutable, then it must not be shared. Whether you will be sharing or not, design VALUE OBJECTS as immutable when you can."*
- **通用设计律：去掉非必要约束以释放纯技术调优空间** `[PDF p.101]`：*"Avoiding unnecessary constraints in a model leaves developers free to do purely technical performance tuning. Explicitly defining the essential constraints lets developers tweak the design while keeping safe from changing meaningful behavior."*
- **值对象之间禁止双向关联（红旗信号）** `[PDF p.102]`：没有身份就谈不上“指回同一个值对象”，只能叫“相等”。若你觉得两个值对象之间非要双向关联不可，说明判断有误——**重新审视它是不是其实拥有尚未识别的身份，本该是 ENTITY**。

#### 四、服务（Services）
- **有些领域概念天然不是“东西”而是“动作”** `[PDF p.103]`：*"Sometimes, it just isn't a thing."* 既要警惕“太轻易放弃面向对象而滑向过程式编程”（更常见），也要警惕“硬把跨对象动作塞进实体/值对象导致概念扭曲、依赖纠缠”或造出毫无领域意义的 `*Manager` 伪对象。
- **好服务的三大特征** `[PDF p.104]`：
  1. 操作对应某个领域概念，但不自然归属于任何实体或值对象；
  2. 接口以领域模型的其他元素（领域对象）和通用语言（Ubiquitous Language）定义，命名倾向动词/活动；
  3. **无状态（stateless）**——任何客户端使用任意实例都不受该实例历史影响；服务可以读取甚至修改全局可访问状态（即允许有副作用），但自身不保存影响自身行为的实例状态。
- **节制使用服务，防止剥光实体和值对象的行为** `[PDF p.104]`：*"SERVICES should be used judiciously and not allowed to strip the ENTITIES and VALUE OBJECTS of all their behavior."*（例如判断账户余额是否低于阈值应留在 `Account` 实体上，不必做成服务 `[PDF p.104]`。）
- **三层服务的清晰边界** `[PDF p.104–105]`：
  - **基础设施服务（Infrastructure Service）**：纯技术能力，毫无业务含义（如发邮件/信件通知）；
  - **应用服务（Application Service）**：解析输入（如 XML）、编排调用领域服务、听取确认、决定调用通知，或导出电子表格文件（银行业务里没有“文件格式”概念）；
  - **领域服务（Domain Service）**：承载重要业务规则且属于领域通用语言（如“资金转账”协调两个 `Account` 与 `Ledger` 记借贷），必要时用外观（FACADE）包装外部网络服务并返回领域对象。
- **中粒度领域服务防止领域知识泄漏** `[PDF p.105–106]`：过于细粒度的领域对象会迫使应用层或 UI 层去编排复杂交互细节，导致领域知识悄悄渗漏到应用/UI 代码中并从领域层流失；适度引入中粒度无状态领域服务能守住分层亮线，并在接口简洁性与客户端灵活控制之间偏向简洁性。
- **拒绝过度架构（Overkill）** `[PDF p.106]`：若目标只是逻辑关注点分离而非真实分布式部署，J2EE/CORBA 等重型服务发布框架就是杀鸡用牛刀，简单的“执行器”对象或 `SINGLETON` 配命名约定即可。

#### 五、模块（Modules / Packages）
- **模块化的首要动因是认知负荷** `[PDF p.107]`：模块提供双重视角——深入模块内部细节而不被全局淹没，或在隐藏内部细节时鸟瞰模块间关系。
- **模块是模型的一部分，是故事的章节** `[PDF p.107–108]`：*"If your model is telling a story, the MODULES are chapters."* 模块名称必须进入通用语言（Ubiquitous Language），而非按技术架构或人员分工随手切分。
- **概念层面的高内聚与低耦合** `[PDF p.107–108]`：引用 Larman 1998，指出低耦合对应人类工作记忆上限（能够独立理解与推理的概念块），高内聚对应避免碎片化或混沌一锅粥。当机械耦合度与概念清晰度发生权衡时，**优先选概念清晰度**，即便多一些跨模块引用或偶发波及，开发者只要读懂模型故事就能驾驭 `[PDF p.108]`。
- **敏捷模块（Agile MODULES）必须与模型共同演化** `[PDF p.107–108]`：早期模块划分难免出错，若因害怕改导入/碰版本控制而僵化，高耦合惯性只会越来越大；必须根据痛点咬牙重组模块，并用工具和编码约定降低重构成本。
- **基础设施驱动分包的两大代价与红旗警告** `[PDF p.109–110]`：
  1. 若框架分包规范把实现同一概念对象的元素撕裂到不同包中（如把数据与逻辑拆散），代码就不再揭示模型；
  2. 人脑能重新拼接的分块预算有限，框架分包一旦把预算耗尽，领域开发者就再也无法把模型切分成有意义的领域块，最终必然沦为**贫血领域模型（anemic domain model）** `[PDF p.110]`。
- **模块分包黄金准则** `[PDF p.110–111]`：
  - *"Unless there is a real intention to distribute code on different servers, keep all the code that implements a single conceptual object in the same MODULE, if not the same object."*（除非真打算把代码部署到不同服务器，否则把实现同一概念对象的代码留在同一模块、甚至同一对象里；不要为“万一以后要分布式”这种伪需求买单。）
  - *"Use packaging to separate the domain layer from other code. Otherwise, leave as much freedom as possible to the domain developers to package the domain objects in ways that support their model and design choices."*（只用包隔离领域层与其他层，其余分包自由留给领域开发者。）
  - **唯一例外** `[PDF p.111]`：由声明式设计自动生成、开发者无需阅读的代码（第 10 章），应放入独立包中以免干扰视听。
- **模型与实现的直映检验** `[PDF p.111]`：若代码里的对象、指针与检索机制不能直观对应模型元素，就清理代码、改模型，或两者一起改。

#### 六、建模范式（Modeling Paradigms）
- **对象范式占优的原因** `[PDF p.112–113]`：内在原因是在简洁与表达力之间取得平衡（非技术人员也能看懂对象图，从而保住通用语言）；环境原因是工具链、现成基础设施、生态互操作性与开发者社区高度成熟，能避免团队深陷技术研发泥潭。
- **对象范式不是万能的** `[PDF p.113–114]`：高度数学化或全局逻辑推理主导的领域并不适合封装成离散对象；模型驱动设计不一定非得是面向对象的（例如 Prolog 的逻辑规则与事实）。
- **混合范式的头号风险：模型断裂成两张皮** `[PDF p.114]`：以规则引擎为例，若工具缺乏跨范式表达力，系统极易分裂成“纯静态数据对象库 + 与对象模型失联的零散规则小程序”，从而彻底丢掉 MDD。
- **混用非对象元素的四条经验法则** `[PDF p.115]`：
  1. **不要对抗实现范式（Don't fight the implementation paradigm）**：换一种契合该范式的视角寻找领域概念；
  2. **紧靠通用语言（Lean on the ubiquitous language）**：即便工具之间没有硬性衔接，跨环境严格一致的命名也能防止设计分叉；
  3. **别死磕 UML（Don't get hung up on UML）**：不要为了迁就 UML 好画而扭曲模型，必要时用该范式惯用图示或纯文字（plain English）描述约束；
  4. **保持怀疑（Be skeptical）**：新工具真的物有所值吗？多范式会极大推高复杂度；在引入额外范式前，先穷尽主流范式内的表达手段（预告第 9 章）。

---

### 3. 书里给的具体做法、步骤与案例

1. **关联精炼与双实现对照案例**
   - **国家与总统（`Figure 5.1`–`5.2`，`[PDF pp.85–86]`）**：
     - 原始模型：国家 ↔ 总统（双向一对多）。
     - 第 1 步（单向化）：极少从“George Washington”反查他是哪国总统 → 改为单向 `Country → President`，让 `Person` 类脱离相对次要的 `President` 概念。
     - 第 2 步（加限定符）：除内战等极端情况外，一国在同一时期只有一位总统 → 加时期/年份限定符（如 `1790`），将多重性降为 1 对 1，把业务规则直接刻进模型。
   - **证券账户 Brokerage Account（`Figure 5.3`–`5.4`，`[PDF pp.86–90]`）**：
     - 同一模型（`BrokerageAccount` 关联 `Customer` 与 `Set<Investment>`）既可用 Java 内存引用实现，也可用三张关系表（`BROKERAGE_ACCOUNT`、`CUSTOMER`、`INVESTMENT`）+ `QueryService` 执行 SQL 懒查询实现（作者特意备注 `QueryService` 仅作教学简化，真实项目未必是好设计 `[PDF p.88]`）。
     - 发现约束“每只股票最多一条持仓”后（作者亦提醒若需追踪批次 lot 则不成立 `[PDF p.89]`），在模型上以 `stockSymbol` 限定关联；Java 实现随之由 `Set investments` 变为 `Map investments` + `getInvestment(String stockSymbol)`，SQL 实现随之加上 `AND STOCK_SYMBOL='...'` 返回单条 `Investment`。
2. **实体识别、瘦身与身份方案选型案例**
   - **误诉案与电话簿（`[PDF p.91]`）**：作者因同名被房东起诉破坏公寓，靠去年旧电话簿并排的两个同名条目自证清白——说明人脑能变通，软件错认身份则会直接坏账。
   - **银行交易与支票对账（`[PDF p.93, p.96]`）**：同日同额两笔存款是两个独立实体，金额是值对象；支票号用于把银行账单与个人支票簿里不同日期、不同录入人的两条记录匹配为同一实体；无编号的存取款由对账软件推荐匹配、人工做最终判定。
   - **体育场座位正反例（`[PDF p.93]`）**：对号入座活动里，座位按座位号/排号标识，是实体；自由入座（general admission）活动里，哪怕物理椅子上刻着号，系统也只需记录总座位数，把座位建为实体反而是模型错误。
   - **客户与销售联系人（`Figure 5.5`，`[PDF p.94]`）**：`customerID` 是 `Customer` 唯一标识，若电话与地址常用于查找/核对客户身份则放进 `Customer`；若一个客户在不同用途下有多个联系电话，则电话留在 `Sales Contact`。
   - **ID 机制实战利弊清单（`[PDF pp.94–96]`）**：自然键（日报：报名+城市+日期，怕号外与改名）→ 不可变内部生成 ID（通讯录内部区分重名，界面展示公司/地点）→ 对外生成 ID（快递追踪号、机票/酒店确认号）→ 外部公共 ID（医院用 SSN 漏儿童与外国人且涉隐私；录像带租借用电话号易共享/变更/回收）→ 专用会员号（常旅客号）配描述属性核验。
3. **值对象设计与性能调优案例**
   - **儿童画笔（`[PDF p.97]`）**：孩子不在乎同色同笔尖的两支彩笔哪支是哪支（值对象），但清楚区分自己和妹妹以及冰箱上的每一幅成品画（实体）。
   - **“地址是值对象吗？”三行业对比（`[PDF p.98]`）**：邮购公司→值对象；邮政投递层级（区/市/邮区/街区/地址，邮编随上级变）→实体；电力公司（同居室友报装需识别同一供电点）→实体（或拆出 `Dwelling` 实体 + `Address` 值对象属性）。
   - **复杂值对象三案例（`[PDF p.98]`）**：混色算法 `Color`；房屋平面图 `window style`→`window`→`wall`；在线地图 `Route`（值对象引用两个城市和一条公路三个实体）。
   - **`WHOLE VALUE` 封装（`Figure 5.6`，`[PDF p.99]`）**：把 `street`、`city`、`postal code` 聚成 `Address` 值对象挂在 `Person` 下。
   - **享元（FLYWEIGHT）与数据库调优（`[PDF pp.100–101]`）**：房屋平面图 100 个同款插座共享 1 个不可变实例；相反，在关系数据库或磁盘聚集场景中，为避免跨页寻道或分布式远程调用，故意**反规范化拷贝**值对象，把值对象字段直接内联进拥有者实体的同一张表/同一磁盘页。
   - **破例可变值对象判定清单（`[PDF p.101]`）**：变化极频繁 + 创建/销毁昂贵 + 替换破坏存储聚集 + 共享极少时，可允许可变但**严禁共享**。
4. **服务分层表格与代码职责划分案例**
   - **银行资金转账与余额预警（`[PDF pp.104–105]`）**：
     - 余额是否低于阈值：属于 `Account` 实体方法，不做服务。
     - 导出交易到电子表格：无银行领域规则，属**应用服务**。
     - 资金转账三层拆分表（`[PDF p.105]`）：
       - **Application 层 `Funds Transfer App Service`**：解析 XML 输入 → 发消息给领域服务执行 → 监听确认 → 决定调用基础设施服务发通知；
       - **Domain 层 `Funds Transfer Domain Service`**：协调相关 `Account` 与 `Ledger` 记借贷 → 返回允许/结果确认（如需调银行间外部网络，套一层 `FACADE` 收发模型对象如 `Funds Transfer`）；
       - **Infrastructure 层 `Send Notification Service`**：按应用指令发送邮件/信件。
5. **模块重构手法与反面工程案例**
   - **Java 包导入约定（`[PDF pp.108–109]`）**：用 `import packageB.*;` 替代逐类罗列 `import packageB.ClassB1; ClassB2; ...`，表达对高内聚模块的整体依赖并减轻改包工作量；若某类只依赖另一个包里的单个类而两模块无概念依赖，则视为**重构信号**（移动该类或重划模块）。
   - **反例 1：J2EE Entity Bean / Session Bean 割裂（`[PDF p.109]`）**：把单个概念对象的数据和逻辑拆到两个组件且分放不同包，破坏封装；正确做法是让 EJB 处于比单个实体更粗的粒度。
   - **反例 2：四层技术分包项目复盘（`[PDF pp.109–110]`）**：每个概念对象被拆成（1）持久化/RDBMS 映射、（2）通用内在行为、（3）应用特定功能、（4）解耦公共接口四层，且框架强制每层独立分包命名。结果每建一个模块工作量×4，开发者拒绝新建和重构模块，追查单个概念的数据与行为耗光精力，项目最终只交付了一个**贫血领域模型**（数据库访问壳子 + 零散服务）。
6. **技术范式翻车案例与多范式治理**
   - **1990 年代初 OODB 大规模项目失控复盘（`[PDF pp.112–113]`）**：团队自豪地部署该技术史上最大对象数据库，却发现仅测试数据就吃掉可观容量（生产规模与并发将放大几十倍）。高薪请来全球屈指可数的专家排查出**三大根因**：（1）现成数据库基础设施无法扩展；（2）细粒度对象存储成本远超预期；（3）对象模型关系网过度纠缠，少量并发事务就引发严重锁竞争。修复耗时数月加上前期弯路，导致组织此后走向保守。
   - **规则引擎整合做法（`[PDF pp.114–115]`）**：拒绝让对象层沦为哑数据存储、规则层沦为游离脚本；坚持在两种范式下维护同一个概念模型，用强一致的通用语言命名桥接两者，并在投入前先检验规则能否留在主流范式内直接表达。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“实体 vs 值对象”与“体育场指定座位 vs 自由入座”思路指导百万级人口与模拟分层（涉及「产品拍板」）**
   - 项目现状：`feat/s2-n1` 推进白石镇+5村 754 人曾耗 10.5s/天，目标还要扩展到九省 31 郡百万级人口，且 `server-plugin/rules/sim/sim-tiers.mjs` 尚未全面接入主模拟闭环。
   - 借鉴落地：严格区分“必须追踪跨生命周期连续身份的 **ENTITY**”（如有名有姓的人物/精怪、地块/居所、双分录账本流水 `economy/ledger.mjs`、因果来源事件）与“只关心属性值的 **VALUE OBJECT**”（如坐标 `struct:pos`、天气/季节快照 `time_env/`、价格报价、散装同质物资如谷物/盐/柴火的数量与材质描述）。不给同质消耗品或临时计算中间态发放全局实体 ID，借助不可变共享/享元或直接内联存储来压缩内存与存档体积。
   - **「产品拍板」**：在 `sim-tiers.mjs` 的远景低频模拟层中，非玩家周边区域的人群究竟需要全量保留个体 ENTITY 身份，还是可以像书里“自由入座（General Admission）”一样退化为人口/资源聚合值对象、待玩家接近或触发事件时再由 `gen/materialize.mjs` 实体化？这直接关系北极星“人和精怪有自己的需要、作息、记忆与关系”，需产品拍板。
2. **用“关联约束三招”瘦身 64 个规则模块间的数据引用与状态图**
   - 项目现状：`server-plugin/rules/` 下 64 个模块（如 `social/holdings.mjs`、`social/control.mjs`、`place/zone.mjs`、`travel/position.mjs`）存在大量跨模块关联与 0 生产调用孤岛，拖慢模拟也放大 `saveDigest` 确定性重放的维护面。
   - 借鉴落地：在修补真实可玩切片时，对发现的非必要双向多对多关联直接**删和修**——施加天然单向遍历（例如优先从地块/户籍查归属，而非到处互指）、加限定符（如按 `(actor, itemKind)` 或 `(place, tick)` 索引降低多重性）、删除无真实玩法消费的冗余索引。
3. **以“四层分包毁掉模型”为镜，治理多 AI 协作下的“横向切片过碎 + 孤岛导出”病灶**
   - 项目现状：仓库既有 35 卷 5.4 万行先期设计，又把规则层拆成 64 个细碎模块，加上曾达 5.9 万行的 `tools/accept/` 与 126 条裁定文档；结果换班频繁的 AI（Sonnet/DeepSeek/Opus 等）耗光上下文预算去拼接跨模块规则，反而漏掉“60+ 种食饮缺 `material` 导致第 6 天全城渴死”这种最基本的领域断链，`world/actions/core.json` 一度只剩 2 个动作。
   - 借鉴落地：遵循书里“人脑分块预算有限，把实现同一领域故事的代码收拢在内聚模块里”的原则，借着可玩切片修复，逐步**删除** 0 生产调用孤岛导出与 `E-ACT-WRITER-NOT-READY` 空壳桩，把彼此高度耦合的规则合并回能讲清一个完整领域故事的模块中（**只做删和修，绝不新增任何新的目录规范门禁或静态审查规则**）。
4. **用“多范式混合四法则”审视本项目的 `world/` JSON 数据表 + `kernel/rx.mjs` 规则引擎 + JS 规则层**
   - 项目现状：《无限原野》天然是混合范式——JS 状态事务内核（`server-plugin/kernel/`）+ 受限表达式求值器（`kernel/rx.mjs`）+ 声明式世界数据表（`world/ontology/`、`world/actions/core.json`、`world/rules/`）。
   - 借鉴落地：防住书里警告的“对象存储与规则小程序裂成两张皮”：
     - 保持 `world/` 维度字段名、`rx.mjs` 命名空间与 `server-plugin/rules/` 逻辑术语的**通用语言完全一致**（消除像 `material` 漏填且静默失效的断层）；
     - 坚持 **Be skeptical**：遇到新玩法需求先用现有 `rx.mjs` 表达式和数据表原语表达，不轻易发明新 DSL、新规则子引擎或新治理工具；
     - 不迷信纸面宏大设计（对应书中“别死磕 UML”），以真实可玩切片和代码事实反向修订过期文档。

#### 可复用
1. **三层服务边界模板（Application / Domain / Infrastructure）直接映射到现有代码结构**
   - **Infrastructure（无领域语义 L0 内核）**：`server-plugin/kernel/`（`storage.mjs`、`transaction.mjs`、`det-math.mjs`、`save.mjs`、`scheduler.mjs`、`rx.mjs` 等，≤15 文件）。
   - **Domain Services（无状态、面向一类规则的领域原语）**：`server-plugin/rules/` 中的核心跨实体结算（最典型即 `economy/ledger.mjs` 的双分录钱物转移——正对应书中 `Funds Transfer Domain Service`，跨双方账户与全局守恒律；以及通用动作结算、物品转化、移动结算）。
   - **Application Services（宿主/薄入口）**：`server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot`）与 `tools/host/serve.mjs`，只负责接收输入、调用领域层、执行存档/回传，确保领域规则绝不泄漏进 `client/app.mjs` 或外部 LLM 提示词层。
2. **值对象 `WHOLE VALUE` 与无身份共享校验模式**
   - 仓库已有 `server-plugin/kernel/named-structs.mjs` 对 `struct:pos` 这类整体值做单一来源形状定义（从 `world/ontology/named-structs.json` 派生）。该模式可直接沿用到其他复合值（如时间历法点、价格/货币量、区域几何框 `place/grid-geom.mjs`），保持概念完整且不赋予多余实体 ID。
3. **实体身份不可变与外部/内部 ID 分离原则**
   - 对人物、地块、双分录流水、因果事件继续坚持不可变稳定 ID（且保证确定性生成，满足 `saveDigest` 逐字节一致），内部句柄不直接暴露给玩家叙事，叙事展示通过 `world/i18n/` 与 `client/labels.mjs` 映射；同时把“值对象间若出现双向引用则说明漏识别实体”作为代码评审与排错的实用启发式检查（人工/审 diff 思维检查，不写成自动化门禁）。
4. **书里的“可变值对象四条件例外”可直接用于性能热路径调优**
   - 在 `body/`、`sim/`、`travel/` 等每昼夜高频迭代的模拟循环里，对于变化极频繁、创建开销大且严格**不共享**的局部临时值，可复用书中 `[PDF p.101]` 明确允许的“局部可变但不共享”原则，避免高频构造短命对象拖垮 754 人→百万级推进性能。

#### 不适用/需警惕及理由
1. **不适用 2003 年 Java / J2EE / RDBMS / CORBA / UML 具象实现**
   - 书中大量示例（Java 类指针、EJB Entity/Session Bean、`QueryService` 拼 SQL、关系表反规范化、分布式 RPC、UML 类图）属于企业级 Java 服务端语境。《无限原野》是纯 JS（ESM）确定性单机/本地宿主引擎，以 `storage.mjs` + 确定性快照（`saveDigest`）而非 RDBMS 运行；**绝不能**为了“像 DDD”而把函数式/数据驱动的 `kernel/` 与 `rules/` 重写成厚重的面向对象类继承体系或引入 ORM/分布式服务壳。
2. **不适用 Java `import package.*;` 通配导入做法（`[PDF pp.108–109]`）**
   - ESM `.mjs` 依赖显式命名导入来进行静态分析与清晰溯源，不应把 Java 的星号导包照搬到 JS 里；只需吸取其背后思想（模块边界内聚、出现诡异跨模块单点依赖时反思模块归属）。
3. **需警惕把“领域服务（Domain Service）”误用为硬编码特例动作（踩亮圳永久红线）**
   - 书中用 `Funds Transfer` 等具体业务动词示例领域服务，若机械套用到文字 RPG，极易写成 `sellFirewoodService`、`cookOatmealService` 等针对单一意图的硬编码动作/特例分支——这直接违反项目永久红线（不得为某个意图单独写登记动作、特例分支或只成立一次的规则）。在《无限原野》中，领域服务必须落在**原语与通用规则层**（如双分录转移、配方/材质转化、物理消耗与补充），具体物品与行动由 `world/` 数据表驱动。
4. **需警惕借“敏捷模块重构（Agile MODULES）”之名大搞脱离游玩的横向重排，或新增治理门禁**
   - 书里强调咬牙重组早期模块，但在《无限原野》当前“67% 提交未碰游戏玩法、正在跑 `SLIM-1B` 瘦身、可玩动作匮乏”的现实下，**禁止**以“对齐 DDD 模块分层”为由新开大型横向重构工程，更**严禁**把本章的“实体/值对象/服务/模块”规范写成新的静态扫描器、检测脚本或裁定门禁（严守“只许删和修，不新增门禁或审查层”且不干预 `SLIM-1B`）。一切结构清理必须服务于让玩家在真实游玩中跑通完整闭环。
5. **需警惕 OODB 教训重演：在未验证 754 人→大规模性能前盲目堆细粒度对象与深层关联**
   - 书中 `[PDF pp.112–113]` 的 OODB 惨败（测试数据就吃满容量、细粒度对象开销失控、关系网纠缠）正是《无限原野》“754 人跑一天要 10.5 秒”的早期警钟。继续往规则层堆细粒度实体或无界关联只会让百万级目标彻底失守，必须优先通过删冗余关联、数据驱动批处理与 `sim-tiers.mjs` 分级来破局。

---

<!-- unit:u03 pages:116-176 -->

> **版本与页码说明**：本单元覆盖 Eric Evans《Domain-Driven Design: Tackling Complexity in the Heart of Software》（Addison-Wesley 2003 第 1 版完整版）**PDF p.116–176**，包含 **Chapter Six（PDF p.116–145）**、**Chapter Seven（PDF p.146–172）** 以及 **Part III 导言（PDF p.173–176）**。因本电子版文本仅保留 PDF 绝对页码、未印制纸质书页码，下文均精确标注 `[PDF p.XXX]`，不编造书页码；原文中的排版重复与笔误亦如实注明。

---

## Chapter Six. The Life Cycle of a Domain Object（PDF p.116–145）

### 1. 本章具体在讲什么

本章解决领域驱动设计（MDD）落地时最容易失控的一类问题：**长生命周期领域对象的完整生命周期管理**（诞生 → 多种状态变迁 → 持久化/重建 → 归档或删除）[PDF p.116]。简短的瞬态对象用构造函数创建、算完交由垃圾回收即可，不必复杂化；但大量持久实体和关联对象不仅生命周期长、不全在内存中存活，还伴随复杂依赖与必须始终成立的**不变量（invariants）**。管理它们面临两大挑战：（1）在整个生命周期中维护一致性/完整性；（2）防止生命周期管理的技术复杂度淹没领域模型本身 [PDF p.116]。

全章围绕三个彼此配合的核心模式展开，并补上关系型数据库映射的设计取舍：
1. **引言（PDF p.116–117）**：用 Figure 6.1 展示领域对象生命周期全貌，阐明虽然 `FACTORY` 和 `REPOSITORY` 本身并非来自业务领域，但它们是领域设计中的关键构件，以 `AGGREGATE` 为操作单元，为模型对象提供受控抓手。
2. **Aggregates（聚合，PDF p.118–126）**：从删除 `Person` 牵连 `Address`、并发修改破坏不变量和过度加锁导致死锁切入，系统阐述聚合根（root）、边界（boundary）、全局标识 vs 局部标识、事务内强一致性 vs 跨聚合最终一致性的完整规则，并用“采购单（Purchase Order）完整性”完整演示从行级锁崩溃到死锁、再到用业务认知重构边界的全过程。
3. **Factories（工厂，PDF p.127–134）**：聚焦生命周期起点（新建与重建）。用汽车发动机与装配机器人的类比说明为何不能把复杂装配塞进对象本身或客户端；系统讨论工厂的两条基本要求、工厂安放位置（聚合根工厂方法、衍生源对象工厂方法、独立工厂/服务）、何时只需普通构造函数（含 Java 集合库分析）、接口与参数设计、不变量逻辑归属、Entity 工厂 vs Value Object 工厂差异，以及从数据库/XML **重建（reconstitution）** 已存对象时的特殊问题。
4. **Repositories（仓储，PDF p.135–143）**：聚焦生命周期中段与终点（查找、取回、增删持久化对象）。比较获取对象引用的三种方式（创建、关联遍历、数据库查询），批评“只靠遍历不要查询”与“客户端直写 SQL/ORM 查询”两种极端，定义仓储作为“内存集合错觉”的全局访问接口；详述硬编码查询 vs Specification 声明式查询、开发者不可忽视底层性能（Kyle Brown 内存耗尽案例）、仓储实现要点（抽象类型、解耦优化、事务控制交还客户端）、与既有框架（J2EE EJB Home）共处原则、与工厂的分工协作，以及为何应避免 `find or create`。
5. **Designing Objects for Relational Databases（面向关系型数据库设计对象，PDF p.144–145）**：区分三种常见数据库角色（专属对象存储、他系统遗留库、身兼多职的共享库），提出当数据库仅作为对象存储时应保持对象模型与表结构简单透明、不让两者过度背离的原则，同时讨论规范化折中、外部直连禁令、通用语言命名对齐、数据库重构阻力与有意识分离的适用前提。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 生命周期总论
- **两大核心挑战** `[PDF p.116]`：维护整个生命周期的完整性（"Maintaining integrity throughout the life cycle"），以及防止生命周期管理复杂度淹没模型（"Preventing the model from getting swamped by the complexity of managing the life cycle"）。
- **瞬态对象无需过度设计** `[PDF p.116]`：简单、短命的对象只需直接调构造函数、用完丢给垃圾回收，不必套用复杂模式。
- **非领域概念也可属于领域设计** `[PDF p.117, p.128]`：`FACTORIES` 与 `REPOSITORIES` 本身通常不对应业务模型中的概念，但属于领域层职责（"Although REPOSITORIES and FACTORIES do not themselves come from the domain, they have meaningful roles in the domain design."），其作用是守住模型对象的纯净并给出受控操作句柄。

#### Aggregates（聚合）
- **问题根源在模型缺少边界，而非纯数据库锁技术** `[PDF p.118–119]`：仅靠临时加锁和补丁式测试会让人回到“瞎改碰运气”（"hacking and hoping"）；正确方案来自更深的领域理解（例如实例变更频率），"We need to find a model that leaves high-contention points looser and strict invariants tighter."（让高争用点更松散，让严格不变量更紧密）。
- **学术/工程出处注脚** `[PDF p.119 脚注 1]`：书中提炼的这套所有权与事务规则源自 David Siegel 在 1990 年代项目中的实践（未公开发表）。
- **聚合定义** `[PDF p.119]`："An AGGREGATE is a cluster of associated objects that we treat as a unit for the purpose of data changes. Each AGGREGATE has a root and a boundary."（聚合是一组在数据变更时作为整体对待的关联对象，拥有唯一作为实体的**根**与**边界**）。
- **聚合内强一致 vs 跨聚合最终一致** `[PDF p.120]`：聚合内部的不变量必须在每次事务提交时强制满足；跨越聚合的规则**不要求时刻最新**（"Any rule that spans AGGREGATES will not be expected to be up-to-date at all times"），可通过事件处理、批处理或其他更新机制在规定时间内解决。
- **聚合落地的八项硬规则** `[PDF p.120–121]`：
  1. 根 ENTITY 拥有**全局标识（global identity）**，并对检查不变量负最终责任。
  2. 边界内其他 ENTITY 只有**局部标识（local identity）**，仅在聚合内部唯一。
  3. 聚合外部任何对象都**不得持有**聚合内部非根成员的持久引用；根可将内部实体的**瞬态引用（transient reference）**交出，但调用方只能在单次操作中使用，不得保存。
  4. 根可自由传递内部 **VALUE OBJECT 的副本**，因为值对象脱手后与聚合无关联。
  5. **推论**：只有聚合根能通过数据库查询直接获取，其余对象只能通过从根遍历关联获得。
  6. 聚合内部对象可以持有**其他聚合根**的引用。
  7. 删除操作必须一次性移除聚合边界内的所有对象。
  8. 对边界内任意对象的修改提交时，整个聚合的全部不变量必须同时满足。
- **框架支持 vs 团队自律** `[PDF p.121]`：有声明聚合与自动锁的技术框架很好；若无框架支撑，团队必须依靠自律就聚合边界达成共识并严格按规则编码。

#### Factories（工厂）
- **装配与运行分离** `[PDF p.127]`：汽车发动机负责转轴而非自己拧火花塞，“汽车绝不会在装配的同时被驾驶”（"Because cars are never assembled and driven at the same time, there is no value in combining both of these functions into the same mechanism"），因此复杂对象的组装职责不应塞给对象自身。
- **更糟的反模式：让客户端负责装配** `[PDF p.128]`：客户端（尤其是应用层）亲自拼装领域对象会破坏封装、把领域不变量泄漏到应用层、把客户端与具体实现类紧耦合，导致后续重构极其昂贵。
- **好工厂的两条基本要求** `[PDF p.129]`：
  1. **原子性与不变量守卫**：每次创建方法必须是原子的，产出的对象或整个聚合处于一致状态（值对象须完全初始化为终态；实体须满足聚合全部不变量；若入参无法合法创建则抛异常或用统一失败机制，绝不返回残缺对象）。
  2. **抽象到目标类型而非具体实现类**：解耦客户端与具体子类。
- **工厂安放原则** `[PDF p.129–131]`：想隐藏细节就建工厂，想把控控制权就把工厂放哪里；工厂与其产物高度耦合，**只应挂在有紧密自然关系的宿主对象上**（聚合根，或数据/规则主导生成过程的衍生源对象），没有自然宿主就做独立工厂/服务。
- **何时只需公开构造函数（防过度封装红线）** `[PDF p.131]`：满足全部四条件时直接用构造函数更清晰：（1）类本身就是类型，无多态/继承层级；（2）客户端明确关心具体实现（例如选定某种 Strategy）；（3）所有属性客户端都具备，不会在构造函数内部嵌套创建其他对象；（4）构造过程不复杂。同时强调：**"Avoid calling constructors within constructors of other classes. Constructors should be dead simple."**（避免在构造函数里嵌套调其他类的构造函数，构造函数应极其简单；公开构造函数也必须原子满足全部不变量）。
- **工厂接口设计两要点** `[PDF p.132]`：（1）单次调用原子传入全部必需参数，并就失败处理（抛异常 vs 返回 null）建立统一编码规范；（2）警惕参数耦合——直接塞进产物耦合轻，从参数里拆零件耦合重；最安全的参数来自**更低设计层/基础层**或**模型中本就紧密关联的对象**；参数应声明为**抽象类型**而非具体类。
- **不变量逻辑归属权衡** `[PDF p.132–133]`：通常优先把校验委托给产物对象本身，但以下情形放进工厂可减少产物杂乱：（1）跨多对象的聚合级规则；（2）仅在创建期生效、运行期永不再触发的规则（如实体不可变标识的校验、不可变值对象的校验）。但若工厂方法挂在另一个领域对象上，把产物规则放宿主工厂里很不理想。
- **Entity 工厂 vs Value Object 工厂** `[PDF p.133]`：（1）值对象不可变，工厂须一次接收完整描述；实体工厂只需接收维持合法聚合的必要属性，可选细节可后补；（2）仅实体涉及标识分配（外部传入或工厂调用数据库序列等基础设施生成）。
- **重建（Reconstitution）与新建（Creation）的两大本质区别** `[PDF p.133]`：
  1. 重建已存实体**绝不可分配新追踪 ID**，否则丢失身份连续性，必须把标识属性作为入参传入。
  2. 面对不变量违背的处理截然不同：新建时直接拒绝对话/抛错；重建时对象已在库中存在，既不能装作不存在，也不能放任违规，必须设计**修复不一致的策略**（"There has to be some strategy for repairing such inconsistencies, which can make reconstitution more challenging than the creation of new objects"）。

#### Repositories（仓储）
- **获取引用的三种途径** `[PDF p.135–136]`：创建、关联遍历、数据库查询。必须在关联内聚性与查询解耦性之间做设计权衡。
- **极端反例警告** `[PDF p.135]`：切忌全靠创建和关联遍历访问所有对象，否则会逼出无法收拾的对象网；反过来，客户端直接拼 SQL、操作结果集甚至直接调元数据映射层，也会让开发者丧失模型焦点、绕过聚合封装，使实体和值对象退化成**纯数据容器（mere data containers）** `[PDF p.136]`。
- **概念辨析：取回已存对象不是新建** `[PDF p.136, p.142]`：技术上是从数据组装新实例，但概念上属于实体生命周期中段——称为**重建（reconstitution）**。
- **严格限定全局搜索范围** `[PDF p.136–137]`：瞬态对象不需要查询；宜由遍历获得的对象不需要查询；**聚合内部对象严禁绕过根直接查询**；持久化值对象极少需要全局搜索（例外：与用户关联的复杂保存值如备选旅行行程、固定枚举集合）。**红旗信号**：如果你发现需要去数据库检索一个已存在的 VALUE OBJECT，要怀疑它其实是一个尚未识别出来的 ENTITY `[PDF p.137]`。
- **仓储核心定义与四大收益** `[PDF p.138]`：仅为**确实需要直接访问的聚合根**提供仓储，向外营造“内存中该类型全量对象集合”的错觉，提供增删与按条件查询（含计数、数值汇总等摘要查询）。四大收益：（1）简化客户端持久对象获取与生命周期管理；（2）将应用/领域与持久化技术、多库策略、多数据源解耦；（3）明确传达对象访问设计意图；（4）极易用内存假实现（dummy in-memory implementation）替换以支持测试。
- **灵活查询框架仍须允许特化硬编码查询** `[PDF p.139]`：即使引入了基于 `SPECIFICATION` 的声明式通用查询，仍应允许补充常用便捷查询或数学汇总查询，否则框架要么扭曲模型，要么被开发者绕过。
- **客户端忽略实现，但开发者绝不能忽略实现** `[PDF p.139–140]`："Client Code Ignores REPOSITORY Implementation; Developers Do Not." 封装不等于对性能与存储约束闭眼，仓储使用方式与底层查询实现之间必须有双向反馈。
- **仓储实现三准则** `[PDF p.140–141]`：（1）抽象仓储承载的类型（基类/接口/具体类，注意数据库对多态的支持限制）；（2）善用解耦做查询优化、内存缓存、持久化策略切换和测试替身；（3）**事务控制留给客户端**（"Leave transaction control to the client"）——仓储只管增删，通常**不要自动 commit**，由掌握完整工作单元上下文的客户端提交或回滚。
- **不要对抗既有架构框架** `[PDF p.141–142]`："In general, don't fight your frameworks." 若项目已绑定某框架（如 J2EE 的实体 Bean 与 EJB Home，注意 EJB Entity Bean ≠ DDD ENTITY），应寻找概念亲和点、保留 DDD 核心原则、放下与框架冲突的表面形态；若可自由选型，则选与 MDD 契合的框架。
- **工厂与仓储的分工及反模式警告** `[PDF p.142–143]`："The FACTORY makes new objects; the REPOSITORY finds old objects." 仓储在重建对象时可委托工厂完成实例化，从而彻底剥离工厂的持久化职责。**明确禁止/避免 `"find or create"`** `[PDF p.143]`：这至多是微小便利，区分清楚实体与值对象后大多需求会消失；“新建还是已有”往往是重要领域语义，混为一谈只会搅浑业务。

#### 面向关系型数据库设计对象
- **对象存储场景下严防模型分裂** `[PDF p.144–145]`：当数据库主要作为本系统对象存储时，**不要仗着映射工具强大就让数据模型和对象模型大幅背离**（"don't let the data model and the object model diverge far, regardless of the powers of the mapping tools"），宁可适度牺牲对象关系丰富度，或选择性打破规范化（反规范化），也要保持映射**简单且透明**。
- **对象存储库的外部禁入规则** `[PDF p.144]`：本系统之外的进程不应直接读写此类对象存储库，否则会绕过对象破坏不变量，还会锁死表结构阻碍对象重构。
- **通用语言贯穿对象与表结构** `[PDF p.145]`：对象中的命名与关联应与关系表细致对应；注意数据库因数据迁移成本往往滞后于对象重构，极易导致“无意识漂移”；若确需表结构与对象模型分离（例如多系统共享库或高稳表结构配高速演进对象），应当是**有意识的选择**而非拖延失修的结果。

---

### 3. 书里给的具体做法、步骤与案例

1. **汽车修理厂模型（全局标识 vs 局部标识，Figure 6.2）** `[PDF p.119]`：
   - **Car** 是聚合根（以车辆识别号 VIN 为全局标识）；四个 **Tire** 是内部实体（追踪换位历史、里程、胎纹磨损，仅有局部标识，没人会脱离某辆车去全局查某条轮胎，换下回收后也不再追踪）；而刻有序列号且有时会独立追踪的 **Engine Block** 在某些应用中则可能独立成自己的聚合根。
2. **采购单（Purchase Order）并发完整性重构案例（Figure 6.4–6.11）** `[PDF p.121–125]`：
   - *初始模型*：PO → Line Item → Part，不变量为“所有行项目总价 ≤ PO 审批上限”。暴露三大问题：不变量失效、删档边界与改价传播不明、并发争用。
   - *演进 1（锁单行）*：George 改行 001、Amanda 改同单另一行（Figure 6.5–6.6），双方提交后总价超限（Figure 6.7），业务规则静默破坏。
   - *演进 2（锁整张 PO）*：拦截了同单冲突（Figure 6.8），但多人同时改大订单受阻，且别人修改长号（trombone）单价仍会击穿不变量。
   - *演进 3（连 Part 一起锁）*：George、Amanda、Sam 操作不同订单却因共享乐器零件相互阻塞（Figure 6.9），最终爆发**死锁**（Figure 6.10）。
   - *最终模型重构（Figure 6.11）*：引入三条业务洞察——零件被大量订单共享（高争用）、零件改价频率低于订单变更、零件改价不应自动回溯既有订单（尤其已交付归档订单必须保留成交时单价）。**做法**：将单价**复制到 Line Item 中**，收紧 `PO + Line Item` 为同一聚合强制执行上限不变量，放松 `Line Item` 与 `Part` 的实时一致性；对未完结订单的过时价格改由每日队列通知人工更新或豁免。
3. **三种工厂落地形态（Figure 6.12–6.15）** `[PDF p.128–131]`：
   - *聚合根上的工厂方法*（Figure 6.13）：向既有聚合内添加成员，由根隐藏内部结构并守卫完整性。
   - *衍生源对象上的工厂方法*（Figure 6.14）：`Brokerage Account` 生成不属于自身聚合的 `Trade Order`（后者还要参与交易执行系统），因账户掌握账户 ID 和交易准入规则，且可隐藏 `Buy Order` / `Sell Order` 子类。
   - *独立工厂/服务*（Figure 6.15）：无自然宿主时独立建厂，整块产出聚合并返回聚合根。
4. **Java 集合库的构造函数权衡案例** `[PDF p.131–132]`：
   - 虽有接口抽象，但集合仍通过具体构造函数实例化，原因在于性能敏感选择、具体类数量有限，以及“在一处创建、在别处按接口使用”的使用模式（由持有集合的对象或其工厂负责选型）。
5. **重建（Reconstitution）双场景（Figure 6.16–6.17）** `[PDF p.133–134]`：
   - 分别图示从关系型数据库表行、以及从网络传输的扁平 XML 重建领域实体的工厂流程，强调传入既有标识与内置不一致修复策略。
6. **对象数据库“纯遍历无查询”失败案例** `[PDF p.135]`：
   - 某项目在对象数据库上激进要求全部对象只能靠创建或关联遍历获取，结果被迫编织出巨型缠绕关联网，最终放弃并退化成拼凑临时方案。
7. **仓储查询的两种演进形态（Figure 6.19–6.20）** `[PDF p.138–139]`：
   - 轻量起步用**硬编码查询方法**（按 ID、属性、日期区间、返回计数/求和）；复杂查询密集时引入基于 **SPECIFICATION** 的声明式查询框架，同时保留特化汇总方法。
8. **Kyle Brown 的 WebSphere 制造系统 OOM 事故** `[PDF p.140]`：
   - 上线几小时即内存耗尽，追查发现统计全厂物料摘要时调用了仓储的 `"all objects"` 查询，把整个数据库实例化进了内存；因测试数据量太小未暴露。反面论证开发者必须理解仓储底层代价。
9. **仓储委托工厂重建与保存新对象协作流（Figure 6.22–6.23）** `[PDF p.142]`：
   - 查询旧对象：`Client → Repository → (DB) → Factory.reconstitute → 返回实体`；保存新对象：`Client → Factory.create → Repository.add → (DB)`。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
- **按“强不变量 vs 跨聚合最终一致”拆解百万人口模拟瓶颈**：当前 `feat/s2-n1` 推进 754 人耗 10.5s/天且第 6 天全城渴死，核心痛点之一是没有按业务争用与一致性强度划清更新边界。可借鉴 PO 与 Part 的边界重构思路：将「单次动作必须严格原子守恒的规则」（如 `economy/ledger.mjs` 双分录借贷守恒、单人 `body.mjs`/`holdings.mjs` 变更）收紧在单次事务聚合内；将「跨群体/跨地域演化」（如物价 `price.mjs` 传导、远距人群在 `sim/sim-tiers.mjs` 中的分层结算）明确定义为按周期/事件推进的弱一致更新。哪些跨聚落或远距经济/生存规则允许延迟汇总，需交由**「产品拍板」**。
- **清晰区分“世界生成工厂（Creation）”与“读档重建（Reconstitution）”**：`gen/materialize.mjs` / `gen/residents.mjs` 承担新建实体（分配唯一句柄、初始化完整不变量），而 `save.mjs` 承担确定性读档重建（严禁重新分配句柄或消费新随机流，保证 `saveDigest` 逐字节一致）；面对历史数据缺字段（类似 60+ 食饮缺 `material`），重建路径应具备明确的校验或修补策略，而不是静默吞掉导致第 6 天才爆发全城渴死。
- **汲取 Kyle Brown 事故教训，杜绝“全量实体拉起做统计/推进”**：向九省 31 郡百万级人口扩展时，任何查询和模拟推进（尤其是 `sim-tiers.mjs`、`place/` 区域统计、`economy/` 供需汇总）都绝不能像 `"all objects"` 那样全量实例化所有实体再过滤，必须支持按区域/层级过滤和摘要计算。
- **坚持事务提交权留在用例协调层**：`server-plugin/index.mjs`（`act`）统一控制 `kernel/transaction.mjs` 事务边界，各 `rules/` 模块与 `kernel/storage.mjs` 不私自提交状态，确保一次动作的因果事件与双分录账本要么全成、要么全回滚。
- **不混用 `find or create`**：区分查既有句柄与新生成实体，避免把缺失数据掩盖成静默创建，破坏因果可追溯原则。

#### 可复用
- **现有内核原语可直接承接生命周期职责**：`server-plugin/kernel/` 中的 `storage.mjs`、`transaction.mjs`、`handles.mjs`、`save.mjs` 已经天然提供了持久化/句柄/事务/重建原语，不必推倒重写，只需在 `server-plugin/rules/` 中收清各领域聚合根边界，禁止跨聚合绕过根直接篡改内部字段。
- **历史成交快照复用 PO 改价方案**：`economy/ledger.mjs` 记账与历史交易事件可直接记录成交时的价格/估值快照，不再动态倒查会波动的 `price.mjs`，天然满足“后果真实、可追溯”。
- **内存替身加速测试**：本书推崇用轻量内存集合替代重型存储以加速测试；《无限原野》引擎本身就是确定性纯内存内核，可直接借此清理臃肿外围测试夹具，把动辄 50–90 分钟的云上全量跑测拉回到本地毫秒/秒级的真实场景验收。

#### 不适用/需警惕及理由
- **不适用多用户并发数据库行锁、重型 ORM 与 J2EE 框架适配**：本项目是单世界确定性状态机（`det-math.mjs` + `saveDigest` 逐字节一致），并非多客户端并发直连关系型数据库的商业 Web 系统，没有并发死锁与 ORM 表映射包袱；强行照搬 Java 风格 Repository 抽象类框架或数据库映射层会直接违背 `kernel/` 硬上限 ≤15 文件与轻量化原则。
- **警惕“为了 DDD 而造工厂/仓储空壳”并严守红线**：本书明确指出简单对象无需工厂（"When a Constructor Is All You Need"）。本仓已有 64 个规则模块与 35 卷先期设计而一度仅 2 个动作的过度抽象教训；更绝不能为了“强制执行聚合访问规则”而新增静态扫描器或 `tools/accept/` 门禁（严守亮圳**只许删和修，不新增门禁或审查层**红线，不干预正在跑的 `SLIM-1B`）。

---

## Chapter Seven. Using the Language: An Extended Example（PDF p.146–172）

### 1. 本章具体在讲什么

本章是 Part II 的综合实战总演练。前几章都是孤立介绍单个构建块模式，而本章通过一个贯穿始终的**货运航运系统（Cargo Shipping System）**案例，一步步展示团队如何把分层架构、实体/值对象、关联设计、聚合、仓储、工厂、模块、服务、规约（Specification）与防腐层（Anticorruption Layer）组合起来，并在遭遇设计摩擦和新需求时通过重构打磨出紧贴模型的实现 [PDF p.146]。

全章按时间推进分为九个演进阶段：
1. **引入货运系统初始模型（PDF p.147–149）**：提出三大初始需求（追踪货物关键处理、提前订舱、到达指定节点自动开发票），给出 Figure 7.1 初始类图，逐一界定 `Cargo`、`Customer`、`Role`、`Delivery Specification`、`Delivery History`、`Handling Event`、`Carrier Movement`、`Location` 的领域语义。（*原文勘误注*：PDF p.148 末段与 p.149 首段出现几乎重复的说明段落，且 p.149 首行存在拼写错误 `"is should also be refined"`，系原书排版遗留。）
2. **隔离领域层，引入应用层（PDF p.150）**：应用分层架构，划出三个应用层协调类（`Tracking Query`、`Booking Application`、`Incident Logging Application`），确立“应用层只协调、不计算业务答案”的边界。
3. **区分 ENTITY 与 VALUE OBJECT（PDF p.151–152）**：逐个审视模型元素并咨询领域专家，确定每个实体的标识来源，辨析 `Delivery History`（借用标识的实体）与 `Delivery Specification`（可共享的值对象）的微妙差别。
4. **设计关联方向（PDF p.153–154）**：砍掉不必要的双向遍历，精简关联复杂度，同时直面 `Cargo → Delivery History → Handling Event → Cargo` 这一循环引用的取舍。
5. **划定 AGGREGATE 边界（PDF p.155–156）**：确定 5 个聚合根，重点论证为何 `Delivery History` 归入 `Cargo` 聚合，而 `Handling Event` 必须独立成聚合根。
6. **按需求选择 REPOSITORY（PDF p.157–158）**：从 5 个聚合根中按当前应用需求只为 4 个建立仓储，暂不为 `Handling Event` 建仓储。
7. **场景走查与对象创建（PDF p.159–162）**：用“更改目的地”和“回头客复用旧订单（Prototype 模式）”两个真实场景校验边界，再具体写出 `Cargo` 与 `Handling Event` 的原始构造函数与工厂方法代码，并暴露出新增 `Handling Event` 必须回写 `Delivery History` 的别扭之处。
8. **暂停重构：Cargo 聚合的替代设计（PDF p.163–164）**：因为并发争用与写多读少特征，果断重构——新增 `Handling Event Repository`，用查询代替集合，将 `Delivery History` 变为无持久状态的按需派生对象，展示好模型赋予设计的“自由度”。
9. **模块划分与新需求“配额检查（Allocation Checking）”（PDF p.165–172）**：先以反例批判“按 DDD 模式分包”（Figure 7.7），展示“按业务概念分包”（Figure 7.8）；再接入外部销售管理系统的收益配额检查功能，引入防腐层 `Allocation Checker`（作为领域服务）与分析模式 `Enterprise Segment`（值对象），纠正业务规则漏到应用层的错误，探讨分布式缓存调优，并在结尾深度剖析为何不应把派生 `Enterprise Segment` 的职责放到 `Cargo` 上。

---

### 2. 核心观点、原则与原话要点（附页码）

- **单模式易懂，组合运用才是真功夫** `[PDF p.146]`：真实项目必须把 Part II 的模式联合作战，以化解相互牵制的设计力。
- **抽出 `Delivery Specification`（Specification 模式）的三大收益** `[PDF p.148]`：（1）避免目标属性和关联塞满 `Cargo`；（2）画高层模型图时能安全隐藏细节，方便后续演变；（3）表达力更强——明确表达“运送方式未定，但必须达成既定目标”。
- **限定关联（qualified association）化多对多为多对一** `[PDF p.148]`：用 `Role`（发货人、收货人、付款人等）限定 `Cargo` 与 `Customer` 的关系，使复杂的多对多关系降维为带键的多对一。
- **应用层只是协调者，绝不算业务答案** `[PDF p.150, p.170]`："These application classes are coordinators. They should not work out the answers to the questions they ask. That is the domain layer's job." 当后续在 `Booking Application` 里写出“已订+新货 < 配额”判定时，Evans 立刻指正这是领域规则泄漏，必须移回领域服务 `Allocation Checker`。
- **标识方案必须找领域专家对账，而非开发者闭门造车** `[PDF p.151]`：例如 `Customer` 若擅用税号（Tax ID）会在跨国公司失效，询问业务专家后复用全公司已有客户编号从而打通跨系统身份连续性；`Handling Event` 经专家确认可用 `(Cargo ID, 完成时间, 事件类型)` 联合唯一标识。
- **实体 vs 值对象的关键判据：可否共享** `[PDF p.152]`：两票去同一地点的货物可以共享同一个 `Delivery Specification`（值对象），但哪怕起初都是空的，也**绝不能共享**同一个 `Delivery History`（实体，哪怕其标识是从 `Cargo` 借来的）。
- **限制关联遍历方向既降复杂度又深化模型** `[PDF p.153]`：不让 `Customer` 持有全部历史 `Cargo` 引用（否则老客户极度臃肿且污染通用的 `Customer`）；不让 `Carrier Movement` 反向指向 `Handling Event`（本业务追踪的是货而非船舱库存），直接把一对多降维成单向简单对象引用。
- **循环引用的工程务实态度** `[PDF p.154]`：领域里客观存在循环逻辑，但代码里维护两处同步状态很脆弱；同一模型下可按读写频率在“内存集合直连”与“数据库按需查询”间做性能/复杂度权衡。
- **聚合边界的判定标准：脱离宿主后是否仍有独立业务含义与查询路径** `[PDF p.155]`：`Delivery History` 没人会脱离 `Cargo` 单独查它，故留在 `Cargo` 聚合内；而装货准备等 `Handling Event` 脱离单票货物、按航次查看时也有独立业务意义，故独立成为聚合根。
- **仓储不搞“全员标配”，严格由应用需求驱动** `[PDF p.157]`：只有聚合根有资格拥有仓储，但并非每个聚合根一上来都要建仓储；首轮无需求就不建 `Handling Event Repository`，需求或性能变化时再加。
- **必须靠具体场景走查交叉验证设计** `[PDF p.159]`："To cross-check all these decisions, we have to constantly step through scenarios to confirm that we can solve application problems effectively." 复制聚合根时必须逐项区分边界内实体（新建空历史）、边界内指向外部实体的集合（复制 Map 但绝不复制外部 `Customer` 实体）、以及新标识生成。
- **建模与设计不是单向直行，不频繁重构就会停滞** `[PDF p.163]`："Modeling and design is not a constant forward process. It will grind to a halt unless there is frequent refactoring to take advantage of new insights to improve the model and the design."
- **好模型带来封装内的“设计自由度”** `[PDF p.164]`：把 `Delivery History` 改成按需派生并引入 `Handling Event Repository` 后，所有改动被完美封装在 `Cargo` 聚合边界内，无需重新设计 `Handling Event` 本身（"these are degrees of freedom within the same model"）。
- **模块分包禁区：绝不按技术模式或持久化属性分包** `[PDF p.165–166]`：按 `Entities`、`Value Objects`、`Repositories` 等设计模式分包会导致低内聚高耦合——"The packages tell a story, but it is not the story of shipping; it is the story of what the developer was reading at the time."（这种包结构讲的不是航运业务的故事，而是开发者当时正在看什么书）。分离持久对象与瞬态对象犯的也是同样错误；模块应按业务概念划分，直接丰富通用语言。
- **防腐层（Anticorruption Layer）要选择性重抽象，不要透传外部语言** `[PDF p.168–170]`：绝不让 `Booking Application` 直接对接外部销售系统的关键词字符串列表，也不把翻译层平庸地命名为 `"Sales Management Interface"`，而是按我方业务职责命名为领域服务 **`Allocation Checker`**，把底层通信机械细节藏在 `Sales Management System Interface` 之后；借助分析模式 **`Enterprise Segment`** 将外部字符串重抽象为我方一等值对象，把外部变更的波及范围锁死在防腐层门面（Facade）之内。
- **派生值的职责归属原则（全章点睛之笔）** `[PDF p.172]`：**"the responsibility for deriving this value lies properly with the object that knows the rules for segmentation, rather than the object that has the data to which those rules apply."**（派生值的职责理应归属于“掌握切分规则的对象”，而非“持有被切分数据的对象”）。因为同一份 `Cargo` 在订舱配额和税务会计下有截然不同的切分方式，且策略随时会变，强塞进 `Cargo` 会造成严重耦合与职责膨胀。

---

### 3. 书里给的具体做法、步骤与案例

1. **货运系统从概念到落地的完整建模流水线（Figure 7.1–7.4）** `[PDF p.147–158]`：
   - 步 1：用领域概念建图并用通用语言造句验证（Figure 7.1）。
   - 步 2：划出三个应用协调类（`Tracking Query`、`Booking Application`、`Incident Logging Application`）。
   - 步 3：逐类判别 Entity/Value Object 与 ID 策略（外部既有客户号、自动追踪号、复合事件键、内部地名 ID、借用标识的 `Delivery History`、值对象 `Delivery Specification` & `Role`）。
   - 步 4：裁剪遍历方向（Figure 7.2），仅留必要方向，标记循环引用。
   - 步 5：画聚合边界（Figure 7.3）：`Cargo` 包容 `Delivery History` + `Delivery Specification`；其余 `Customer`、`Location`、`Carrier Movement`、`Handling Event` 各自为根。
   - 步 6：按真实用例挑选 4 个仓储（Figure 7.4），暂缓 `Handling Event Repository`。
2. **双场景步进验证（Walkthrough）** `[PDF p.159]`：
   - *场景一（改目的地：Hackensack → Hoboken）*：因 `Delivery Specification` 是不可变值对象，直接丢弃旧对象、建新对象、调 `Cargo` setter 替换。
   - *场景二（回头客复用旧货单，GoF Prototype 模式）*：拷贝 `Cargo` 时新建空 `Delivery History`、复制 `customerRoles` 映射表但保留指向原 `Customer` 实例的引用、生成新 `Tracking ID`，确保不扰动聚合边界外任何对象。
3. **构造与工厂代码实战** `[PDF p.160–162]`：
   - `Cargo` 工厂签名演进：`copyPrototype(newTrackingID)` → 独立工厂 `newCargo(prototype, newTrackingID)` → 封装自动取号的 `newCargo(prototype)`。
   - `Cargo(String id)` 原始构造函数内同步构造 `new DeliveryHistory(this)` 与 `new HashMap()`，保证 1:1 双向引用出生即完整，且 `DeliveryHistory` 构造器仅限根 `Cargo` 调用。
   - `HandlingEvent` 原始构造函数接收三大标识属性 `(Cargo c, String eventType, Date timeStamp)`，并在基类上按事件类型提供静态工厂方法如 `HandlingEvent.newLoading(Cargo c, CarrierMovement loadedOnto, Date timeStamp)`，隐藏潜在子类树。
4. **解除写入争用的关键重构（Figure 7.5 → Figure 7.6）** `[PDF p.161–164]`：
   - *痛点*：录入操作型 `HandlingEvent` 时必须写入 `Cargo` 的 `DeliveryHistory` 集合，拖累 `Cargo` 聚合参与事务，引发并发冲突与循环指针维护负担。
   - *重构做法*：新增 `HandlingEventRepository` 提供按 `Cargo` 查询及针对“最后一次装卸事件”的优化查询；去掉 `DeliveryHistory` 持久化集合，改为按需派生对象；精简 `Cargo` 工厂。同时客观权衡对象数据库或高频全历史读取下的反方向取舍。
5. **模块重构对比（Figure 7.7 vs Figure 7.8）** `[PDF p.165–167]`：
   - *反例（Figure 7.7）*：按 DDD 模式分包，模块间连线错乱如麻。
   - *正例（Figure 7.8）*：按业务故事分为客户/销售协议（Customer）、航运操作（Shipping）、账单后台（Billing）三大高内聚模块。
6. **接入外部销售配额系统的三步演进（Figure 7.9 → 7.10 → 7.11）** `[PDF p.168–172]`：
   - *步 1（信息流梳理，Figure 7.9）*：明确 `Booking Application` 需结合外部销售系统配额与内部仓储已订数量。
   - *步 2（建防腐层与概念重抽象，Figure 7.10）*：建 `Allocation Checker` 翻译外部关键词，引入 Fowler《Analysis Patterns》的 `Enterprise Segment` 值对象，让 `Cargo Repository` 支持按 `Enterprise Segment` 返回聚合计数（而非拉回实体集合）。
   - *步 3（把规则从应用层迁回领域层，Figure 7.11）*：发现 `Booking Application` 自行比较配额且不知如何派生 `Enterprise Segment`，遂把两项职责重构为 `Allocation Checker` 上的两个明确领域服务。
   - *性能调优选项* `[PDF p.171]`：针对跨服务器两次远程调用，把相对静态的“派生 `Enterprise Segment`”数据本地缓存到 `Allocation Checker` 所在节点，网络开销减半（以缓存同步复杂度为代价）。
   - *后续演进预留* `[PDF p.172]`：若日后确需由 `Cargo` 配合执行多策略切分，可传入 `Strategy` 对象而不必让 `Cargo` 反向依赖 `Allocation Checker`。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
- **以真实游玩场景走查（Walkthrough）倒逼 64 个规则模块连通与瘦身**：本章全篇仅靠 3 个初始需求 + 2 个变更场景就完整校验了所有聚合、工厂与仓储，发现冗余和阻塞立刻动手重构。对比《无限原野》一度写了 64 个规则模块但 `world/actions/core.json` 只有 2 个动作、充斥 0 生产调用孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩的现状，最立竿见影的做法就是：**围绕一批真实可玩的玩家动作切片逐个走查跑通**，跑通中暴露的卡点（如 60+ 食饮缺 `material`、未接 `sim-tiers.mjs`）直接修规则和世界数据，用不到的孤岛接口直接删。
- **用防腐层（Anticorruption Layer）严守 LLM 与规则引擎边界**：《无限原野》北极星明确“规则引擎是唯一真相，LLM 只是可选的理解层与叙述层”。LLM 自由文本输出与外部 SillyTavern 上下文正相当于本章的外部“销售管理系统”——必须经由薄而清晰的防腐翻译服务将玩家自然语言意图映射为引擎通用原语与领域概念，绝不把 LLM 提示词词表或外部格式渗进 `server-plugin/rules/`，同时严守不准硬编码红线（不给单个玩家意图写特例分支）。
- **“派生规则归属懂规则的对象”直接指导多维度系统拆分**：同一人物或物品在商业估值（`economy/valuation.mjs`）、政体税役（`polity/`）、模拟分层（`sim/sim-tiers.mjs`）中的归类各不相同且随时随政策演化；不应把这些派生归类硬塞进基础人物/物品结构，而应归属各领域规则服务与 `world/ontology/dimensions/*.json` 数据驱动表。
- **应用层只做协调、领域规则全留规则层**：`server-plugin/index.mjs`、`tools/host/serve.mjs` 与 `client/` 极简前端只负责调用入口与呈现，任何生存、交易、移动判定都不允许泄漏到宿主或前端代码中。
- **按需派生替代易漂移的双向冗余集合**：对于因果历史、某地当前在场名单等读少写多或易同步出错的派生状态，借鉴 `Delivery History` 重构，改为基于主索引或来源事件按需派生，减少跨模块状态不同步 bug。

#### 可复用
- **`Enterprise Segment` 与本项目维度系统高度同构**：本书借助多维业务切片 `Enterprise Segment` 化解了外部字符串类别爆炸，这与本项目已有的 `kernel/dimensions.mjs` + `world/ontology/dimensions/*.json` 完全同源！可复用于统一表达物品材质/食饮属性、动作前置条件与模拟分组，从原语层一次性解决 60+ 食饮缺属性等整类缺口，彻底杜绝“燕麦粥、卖柴、盐各补一次”的硬编码反模式。
- **按业务领域划分模块目录**：`server-plugin/rules/` 现有的 `body/`、`economy/`、`place/`、`polity/`、`social/`、`travel/`、`time_env/` 分包方向与 Figure 7.8 高度一致，应继续保留这种讲清世界运转故事的领域分包，删掉违背业务语义的纯技术转手壳。
- **仓储返回摘要计算（count/汇总）而非全量对象**：在 `economy/` 供需计算或 `polity/` 人口统计中可直接复用这一模式，避免高频实例化海量个体。

#### 不适用/需警惕及理由
- **不适用 Java 面向对象子类树与重型工厂方法体系**：本章示例用 Java 为 `HandlingEvent` 预设继承子类树和多个静态工厂方法；《无限原野》采用“数据表（`world/`）+ 表达式求值器（`rx.mjs`）+ 规则原语”的数据驱动架构，若照搬 OOP 为每种事件/动作建 JS 子类，极易滑向“按意图硬编码”红线。
- **核心动作范围与拒绝反馈标准需「产品拍板」**：哪些玩家动作进入首片可玩闭环、外部 LLM 提议被规则引擎拒绝时给怎样的世界内原因粒度，属于产品体验边界，须标明**「产品拍板」**，不要由开发凭空预埋未需求的功能。
- **切忌借“防腐层/模块化规范”新增审查或门禁层**：遵循亮圳硬规矩——**只许删和修，不新增门禁或审查层**，通过真实游玩 E2E 验收（`tests/e2e/`）验证模块边界是否好用，而非新增静态扫描脚本。

---

## Part III 导言：Refactoring Toward Deeper Insight（PDF p.173–176）

### 1. 本章具体在讲什么

这四页是 Part III（第 8–13 章）的总纲，承上启下地把重心从 Part II“如何让代码忠实表达模型”推进到更难的核心问题：**如何发现真正深刻、切中业务要害的领域模型（Deep Model），并通过持续重构让软件不断逼近这种洞察** [PDF p.173]。

导言包含四个紧凑的小节：
1. **Part III 总论（PDF p.173）**：提出开发有用模型的三项成功要素（深度模型值得追求、只能靠与领域专家合作的迭代重构得到、需要高超设计技艺支撑）。
2. **Levels of Refactoring（重构的层级，PDF p.173–174）**：区分三种重构层级——Fowler 的代码级微重构、Kerievsky/GoF 的向设计模式重构，以及叠加其上的最高杠杆层级：**向更深层模型重构（refactoring to a deeper model）**，指出领域建模是无法压缩成菜谱或标准目录的探索性创造活动。
3. **Deep Models（深层模型，PDF p.174–175）**：戳破“从需求找名词当类、找动词当方法”的教科书浅层建模错觉，以作者亲历的航运系统演进（从表层的“船与集装箱”蜕变为核心的“航次与提单”）给出“深层模型”的准确定义。
4. **Deep Model/Supple Design 与 The Discovery Process（深层模型/柔性设计与发现过程，PDF p.175–176）**：用“戴旧的手套”比喻阐释反复重构如何自然造就柔性设计，点出“深层模型 ↔ 柔性设计”双向反馈闭环，并预告 Part III 后续章节（Ch.8 突破、Ch.9 显性化隐含概念、Ch.10 柔性设计、Ch.11–12 分析与设计模式）。

---

### 2. 核心观点、原则与原话要点（附页码）

- **开发有用模型的三大成功条件** `[PDF p.173]`：（1）精深的领域模型既可实现也值得投入；（2）几乎**只能**通过迭代重构过程形成，且必须有领域专家与渴望理解领域的开发者紧密协作；（3）可能需要高超的设计技巧才能有效实现和运用。
- **重构的三个递进层级** `[PDF p.173–174]`：
  1. **微重构（micro-refactorings）**（Fowler 1999）：以自动化单元测试为安全网，基于代码局部坏味道的小步改进，免去过度超前设计。
  2. **向模式重构（refactoring to patterns）**（Gamma et al. 1995；Kerievsky 2003 `[PDF p.173 脚注 1]`）：更高一层的纯技术设计目标。
  3. **向更深层模型重构（refactoring to a deeper model）**（叠加在前两者之上，而非替代）：驱动力来自新的领域洞察或更清晰的模型表达，以微重构为操作单位。终极目标不仅是让开发者看懂代码**做什么（what）**，更能看懂**为什么这么做（why）**，并与领域专家的持续沟通接轨。
- **领域建模拒绝“菜谱化/工具箱化”** `[PDF p.174]`："Modeling is as inherently unstructured as any exploration... we shouldn't get sidetracked trying to reduce domain modeling to a cookbook or a toolkit. Modeling and design call for creativity." 无法编出一本包罗万象的领域模型重构目录。
- **“找名词建类”只产出浅层初版模型** `[PDF p.174]`：传统名词/动词分析法仅适合入门教学，初始模型几乎总是幼稚且停留在表层知识的（"initial models usually are naive and superficial, based on shallow knowledge"）。
- **深层模型的精确定义** `[PDF p.174]`："A deep model provides a lucid expression of the primary concerns of the domain experts and their most relevant knowledge while it sloughs off the superficial aspects of the domain."（深层模型清晰表达领域专家最核心的关切与最相关的知识，同时**剥离**领域的表层细节）。注意：深层模型**不等于一味抽象**，当具体元素直击问题核心时也会包含具体元素；它的标志特征是拥有一套业务专家爱用的简洁语言 `[PDF p.174–175]`。
- **“戴旧的手套”比喻（柔性设计的演化本质）** `[PDF p.175]`："A well-worn glove becomes supple at the points where the fingers bend, while other parts are stiff and protective." 只要每次改代码都基于新理解，反复变更自然会在最常变化的地方磨出柔韧度，在需要保护的地方保持刚硬，改动反而越做越轻松。
- **模型驱动设计的“两条腿”双向闭环** `[PDF p.175]`："A MODEL-DRIVEN DESIGN stands on two legs." 一条腿是深层模型催生富有表达力的设计；另一条腿是**柔性设计反哺模型发现**——只有代码足够灵活便于实验、足够清晰便于观察，开发者才能从中反推出更深的领域洞察；**一旦代码难以重构，建模过程就会彻底停摆**（"the modeling process comes to a halt when the code is hard to refactor"）。
- **关于分析模式、设计模式与“突破（Breakthrough）”的定位** `[PDF p.175–176]`：已有模式不是拿来即用的现成答案，而是喂养知识消化过程、缩小搜索空间的材料；当显性概念与 MDD 铺好舞台时，可能迎来无法提前规划却价值巨大的“突破”——用简洁灵活的深层模型替换一大坨僵硬代码，必须敏锐识别并抓住。

---

### 3. 书里给的具体做法、步骤与案例

1. **航运领域“从浅层走向深层”的真实演进案例** `[PDF p.174]`：
   - *浅层初始模型*：`Ship`（船）与 `Container`（集装箱）——船在港口间移动，集装箱通过装卸与船关联/解绑。虽然物理上准确，但对航运业务软件几乎没用。
   - *历时数月迭代后的深层模型*：
     - 船被抽象为 **`Vessel Voyage`（航次）**——船本身退居次要位置，维修或晚点时可临时换船，但航次按计划照常推进。
     - **`Container` 几乎从模型中消失**（仅在专门的货物装卸应用中以另一种复杂形态出现，在原核心业务里只是操作细节）。
     - 货物的物理移动退居次位，核心转向**法律责任的转移**，原本不显眼的 **`Bill of Lading`（提单）** 跃居舞台中央。
   - *新人盲区现象*：此后每当有聪明的新建模者加入项目，他们提的第一个建议总是“你们漏了 `Ship` 和 `Container` 这两个类！”——并非他们不够聪明，而是他们没亲历前面的探索与取舍过程。
2. **Part III 发现与重构的四步路线图** `[PDF p.175–176]`：
   - 先借 Ch.8 真实项目案例建立“突破”的体感认知；
   - 再用 Ch.9 主动挖掘隐含概念并显性化；
   - 同步以 Ch.10 的柔性设计手法让代码对开发者友好、可低成本实验；
   - 辅以 Ch.11–12 的分析模式与设计模式缩小探索空间。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
- **破除“先期大设计万能论”，正视《无限原野》的深层模型发现过程**：项目前期写了 35 卷 5.4 万行 `docs/统一底层设计/`，但在真实跑白石镇 754 人 6 天模拟时仍立刻暴露出“全城渴死”与“10.5s/天”的核心矛盾，正是导言所说“初始模型往往停留在表层物理想象，深层模型只能靠实战迭代与重构浮现”。必须立刻把重心从纸面大设计转回“跑真实游玩 → 暴露真问题 → 重构核心抽象”。
- **警惕多 AI 换班下的“新人重添 Ship 与 Container”陷阱**：本书指出聪明的新人总想把已刻意剥离的表层概念加回来。本项目多会话、多模型并行协作时，新接手会话的 AI 极易因为不懂前人为何精简某机制而反复加回冗余字段、特例动作或旧抽象；解法不是继续堆砌 126 条互抄打架的规矩文件，而是让代码本身简洁直白地表达“为什么这么做”，并用真实游玩主线把模型钉实。
- **恢复 MDD 的“两条腿”——设计者绝不能脱离代码手感**：导言点明柔性设计与模型发现是双向闭环，代码改不动或设计者不摸代码就会掐断另一条腿。此前主会话一刀切禁止碰代码导致设计与实现脱节的教训，与此论断完全吻合。
- **区分“真重构”与“凑测试假绿”**：重构的目的是让模型更深、代码更柔韧，而不是按 bug 误差反算断言去糊弄旧验收测试（近 35 次合并中 17 次被迫改旧测试就是代码僵化与测试锁死实现的典型症状）。

#### 可复用
- **围绕不变量与真实游玩的精干测试安全网**：复用导言中“自动化测试支撑小步重构”的思路，但要大刀阔斧修剪锁死内部实现的 3 万行脆弱单测，把安全网聚焦到核心不变量（双分录钱物守恒、因果可追溯、确定性 `saveDigest`）和 `tests/e2e/` 真实游玩端到端切片上，让重构成木低到敢于持续演进。
- **“剥离表层细节、聚焦核心矛盾”的减法原则**：用“哪些是物理细节的集装箱、哪些是驱动玩法的提单”审视现有 64 个规则模块与 `sim-tiers.mjs` 的粒度，把拖慢每 tick 且对当前自由文字 RPG 体验无贡献的过细模拟降级或剥离；具体哪些拟真维度在首片白石镇+5 村保留、哪些降维聚合，交由**「产品拍板」**。

#### 不适用/需警惕及理由
- **警惕借口“追求深层模型/等待突破”再搞停工重构或新一轮大设计**：Evans 明确说突破无法提前计划，前提是已经有一个扎实运转的模型。当前头号任务是让白石镇+5 村真正活起来、玩家可自由游玩，绝不能为了幻想中的“终极完美模型”推倒现有引擎或重开 35 卷式设计文档。
- **严禁以“防止模型退化/防止新人乱加类”为由增加新审查流程或新门禁**：坚持亮圳硬规矩——**只许删和修，不新增门禁或审查层**，不干预正在进行的 `SLIM-1B`，靠更简洁的规则原语和真实的游玩验收自然淘汰坏抽象。

---

<!-- unit:u04 pages:177-217 -->

> **版本与文本说明**：本单元对应《Domain-Driven Design: Tackling Complexity in the Heart of Software》（Eric Evans, Addison-Wesley 2003 第 1 版）PDF pp. 177–217，含 Chapter Eight（PDF pp. 177–188，其中 p. 188 为章节空白尾页 `[ Team LiB ]`）与 Chapter Nine（PDF pp. 189–217，其中 p. 217 为章节空白尾页 `[ Team LiB ]`）。原文文本提取未包含每页印刷页码（仅 PDF p. 203 正文内明确交叉引用了书内 `page 17`），故以下一律精确标注 `[PDF p.xxx]`，不推算或编造印刷页码；文中 UML 图（Figure 8.1–8.9、Figure 9.1–9.16）在文本流中仅保留图号与图注、不含图内方框连线文字，以及 PDF p. 213 表格最右列（`Specification Satisfied?`）在提取文本中为空白（原书应为图形化勾叉符号），均按原文如实记录。

---

## Chapter Eight. Breakthrough（PDF pp. 177–188）

### 1. 本章具体在讲什么

本章以**“重构带来的非线性突破（Breakthrough）”**为主题，讲述软件团队如何在漫长的渐进式重构与知识提炼之后，突然迎来一次颠覆性的领域洞察跃迁，并直面这一跃迁带来的工程风险与管理抉择。全章脉络清晰，分为五个部分：

1. **开篇定调（PDF p. 177）**：指出重构回报并非线性。小步持续重构对抗系统熵增，同时不断擦亮开发者的视野；当清晰度积累到临界点，可能突然触发“洞察突破”——模型在更深层次贴合用户的真实业务与优先级，通用性与解释力飙升而复杂度骤减。作者明确：突破不是一种可按步骤执行的技术，而是一个**事件（event）**。
2. **核心亲历案例：Story of a Breakthrough（PDF pp. 178–184）**：完整复盘作者早年在纽约一家投资银行开发**银团贷款（syndicated loans）**系统的全过程：
   - **A Decent Model, and Yet . . .（pp. 178–179）**：接手烂尾遗留代码四个月后，建立了看似还不错的模型（默认 `Loan` 份额固定按 `Facility` 份额派生，**Figure 8.1**）；并用侧栏解释了商业银行术语 `Facility`（授信额度，类比信用卡）。但随后意外需求接踵而至——实际提款时贷款人常互相协商增减份额，团队被迫打补丁引入 `Loan Adjustment`（**Figure 8.2**），结果复杂度失控、收敛缓慢，且出现怎么改算法都按不下去的**细微舍入误差（subtle rounding inconsistencies）**。
   - **The Breakthrough & A Deeper Model（pp. 180–182）**：某一周团队豁然发现错把 `Facility` 份额和 `Loan` 份额强绑定了。在白板上与业务专家推演提款、某贷款人退出二次提款、还本付息、支付额度费四大场景（**Figure 8.3–8.6**），提炼出两大深层洞察：（1）原有多种“投资”只是更本质概念 **`Share`（份额）** 的特例；（2）抽象出 **`Share Pie`** 与“份额数学（shares math）”（**Figure 8.7–8.8**），移除不恰当约束后，`Loan Adjustment`、大量特例逻辑和生造的非业务词 `Loan Investment` 一并消失，舍入顽疾也被连根拔起。
   - **A Sobering Decision（p. 183）**：面对惊人的好模型，团队却因严重延期、没有自动化测试、重构过程缺少稳定中间点、全员疲惫而深感恐惧。最终由一位有胆识的项目经理通过“四问四答”拍板放行并扛住外部压力。
   - **The Payoff（p. 184）**：拼搏三周完成改造。意外需求变更停止、舍入逻辑稳定、v1 顺利交付；到 v2 时，`Share Pie` 成为技术、业务、市场乃至客户共同使用的核心通用语言。
3. **Opportunities（PDF p. 185）**：总结突破事件的本质——高机会、高风险、时机常不凑巧；进步不是平滑曲线，真正的深层模型跃迁往往意味着思维的深刻转向与设计的重大改动。
4. **Focus on Basics（PDF p. 186）**：告诫读者不要为了强求突破而陷入瘫痪。大多数时间仍应做温和的渐进改进，把精力放在可控的“可预测杠杆”上（知识提炼、通用语言、显式化概念、柔性设计、核心域提炼），提升清晰度并保持警觉。
5. **Epilogue: A Cascade of New Insights（PDF p. 187）**：揭示真正突破的“级联效应”。Share Pie 上线仅几周后，因视野变清晰，团队立刻看出另一处原本难以察觉的别扭：提款、付费等规则都塞在 `Facility` 和 `Loan` 的方法里，而讨论中频繁出现模型里却没有的词 **`transaction`**。在压力小得多的条件下，团队顺势将隐式概念显式化为各类 `Transactions`，并把 `Facility` 与 `Loan` 统一抽象为 `Positions`（**Figure 8.9**），结果在多数项目开始陷入泥潭的阶段，开发速度反而越走越快。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **重构的非线性回报与对抗熵增**：
   - *"The returns from refactoring are not linear."* `[PDF p. 177]`
   - 小幅重构通常带来边际收益，积少成多用以对抗熵增（*"fight entropy"*），是防止代码沦为僵化遗留系统（*"fossilized legacy"*）的第一道防线 `[PDF p. 177]`。
2. **持续清晰度孕育突破，且突破让复杂度蒸发**：
   - *"Versatility and explanatory power suddenly increase even as complexity evaporates."* `[PDF p. 177]`
   - 每次代码与模型的精炼都会给开发者更清晰的视野，这种清晰为洞察突破创造了前提 `[PDF p. 177]`。
3. **突破是事件，不是技术**：
   - *"This sort of breakthrough is not a technique; it is an event. The challenge lies in recognizing what is happening and deciding how to deal with it."* `[PDF p. 177]`
4. **“补丁越打越复杂 + 顽固边缘缺陷”是底层模型失配的红旗**：
   - 团队不断撞上“意外需求”、用 `Loan Adjustment` 增量修补后复杂度持续攀升却不收敛，外加用复杂算法始终压不死的几美分舍入不一致——尽管 $100MM 交易里没人真在乎几美分去向，但银行家绝不信任算不清零头的软件。这些困难并非实现技巧不够，而是**根本性设计问题的症状（symptomatic of a basic design problem）** `[PDF p. 179]`。
5. **核心突破往往来自“移除不恰当的约束”与“提炼统一抽象”**：
   - 旧模型错误地把 `Facility` 份额与 `Loan` 份额绑死；新模型抽象出普遍概念 `Share` / `Share Pie` 与 `shares math`，最大价值在于**移除了不恰当的约束（removed an inappropriate constraint）**，同时保留有效约束（总额、费用分配等），使大量特例逻辑和补丁类直接消失 `[PDF pp. 180–182]`。
6. **警惕开发者生造的“假领域术语”**：
   - 当 `Loan Investment` 消失后团队才醒悟：它根本不是银行业术语！业务专家曾多次表示看不懂，只是出于对软件专业性的敬畏，以为这是技术设计必需品。实际上它源于开发者对领域的不完整理解 `[PDF p. 182]`。
7. **突破期与“小步安全重构”信条的现实冲突**：
   - 重构的常规信条是小步前进、始终保持一切可用；但迈向深层模型的突破往往牵动大量支撑代码、中间缺少稳定停靠点，甚至在改造途中让部分功能暂时不可用，在缺乏自动化测试时尤其令人恐惧 `[PDF p. 183]`。
8. **高风险重构的理性决策标准（长期更低风险）**：
   - 即使在延期、政治局势不稳与团队疲惫的情况下，若旧模型导致下阶段推进缓慢且有了上线客户群（`installed base`）后改造成本倍增，而新模型更简单、更贴合业务，那么**从长远看做这次突破反而是更低风险的选择（In the long run it was lower risk）** `[PDF p. 183]`。
9. **真正击中领域本质的模型会自动统治通用语言**：
   - 好的深层抽象（如 `Share Pie`）不仅让研发和业务顺畅沟通，连市场人员和外部客户都能一眼听懂并用来讨论需求，说明它真正触及了领域核心 `[PDF p. 184]`。
10. **进步不是平滑曲线，勿因强求突破而瘫痪**：
    - *"Much as we might like it to be otherwise, progress isn't a smooth ride."* `[PDF p. 185]`
    - *"Don't become paralyzed trying to bring about a breakthrough."* `[PDF p. 186]`
    - 大多数时候应继续做温和的渐进改进（即使局限在当前概念框架内），集中发力于**可预测的杠杆**：知识提炼（knowledge crunching）、培育强健的 UBIQUITOUS LANGUAGE、显式化领域概念（Ch.9）、精炼柔性设计（Ch.10）、提炼模型（Ch.15），以清晰度为突破铺路，同时保持警觉 `[PDF p. 186]`。
11. **突破引发“洞察级联”与后期开发加速**：
    - 一次真正突破带来的清晰设计与增强的通用语言，会立刻暴露此前被噪声掩盖的下一个缺失概念（如 `Transaction` 和 `Position`），形成一连串突破，让团队在大多数项目因历史包袱停滞的阶段反而**开发提速（pace of development was accelerating）** `[PDF p. 187]`。

---

### 3. 书里给的具体做法、步骤与案例

#### 完整工程案例：投行银团贷款（Syndicated Loans）系统的两轮突破
1. **第一轮演化（反例 -> 突破 -> 重构）**：
   - **背景与业务术语**：银团共同承诺授信额度 `Facility`（如 $100MM），借款人按需提款 `drawdown` 形成未偿贷款 `Loan`，还本付息，并支付与 `Facility` 挂钩的额度费（侧栏类比信用卡额度与年费） `[PDF pp. 178–179]`。
   - **反例（v0 模型，Figure 8.1 -> Figure 8.2）**：假设贷款人出资比例严格绑定 `Facility` 份额，将 `Loan Investment` 设为派生对象；遇到贷款人私下协商调整单次提款份额时，靠外挂 `Loan Adjustment` 记录偏差。结果需求越补越乱，几美分舍入问题无解 `[PDF pp. 178–179]`。
   - **白板场景推演法（Figure 8.3–8.6）**：打破绑定假设后，用四个具体业务场景逐一验证新思路：
     - 场景 1（Figure 8.3）：$100MM Facility 首笔提款 $50MM，三家按 Facility 比例出资；
     - 场景 2（Figure 8.4）：二笔提款 $30MM（总 Loan $80MM ≤ $100MM），Lender B 退出由 A 多吃一份，导致 Loan 份额脱离 Facility 比例；
     - 场景 3（Figure 8.5）：还本与付息始终按 **Loan** 份额分配；
     - 场景 4（Figure 8.6）：额度费始终按 **Facility** 份额分配，且不影响 Loan（甚至可单独交易费用份额与利息份额） `[PDF pp. 180–181]`。
   - **正例（v1 深层模型，Figure 8.7–8.8）**：将各类份额统一为抽象概念 **`Share Pie`** 与通用份额运算（`shares math`）。删除 `Loan Adjustment` 与非业务术语 `Loan Investment`，直接调整 Loan 的 `Share Pie`；删除复杂舍入代码，业务专家第一次完全看懂模型图 `[PDF pp. 181–183]`。
2. **应对高风险大重构的管理决策流程（“四问清单”，PDF p. 183）**：
   - Q1：用新设计恢复到当前功能需要多久？（答：约三周）
   - Q2：不做这次改造能解决当前问题吗？（答：可能行，但毫无把握）
   - Q3：现在不改，下一版能顺利推进吗？（答：会很慢，且有了上线客户群 `installed base` 后再改难得多）
   - Q4：你们认为这是正确的事吗？（答：尽管政治形势不稳且疲惫，但方案更简单、更贴合业务、长期风险更低）
   - 经理据此决策放行并承担外部压力，团队集中三周攻坚完成切换 `[PDF pp. 183–184]`。
3. **第二轮级联突破（PDF p. 187，Figure 8.9）**：
   - Share Pie 上线几周后，发现提款、付费规则都堆在 `Facility` 与 `Loan` 的臃肿方法中，而口头讨论频频提到 `transaction`；
   - 将各类金融交易显式化为 `Transactions` 实体，同时把 `Facility` 和 `Loan` 统一抽象为 `Positions`，使交易规则、协商程序和审批流程都能用简洁自解释的代码精准表达。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **用“补丁失控 + 诡异边缘缺陷”反向诊断深层模型失配**：《无限原野》此前出现 `feat/s2-n1` 推进 754 人耗 10.5s/天且第 6 天全城渴死（60+ 种食饮缺 `material` 且未接 `sim-tiers.mjs`）、64 个规则模块大量 0 生产调用孤岛、`world/actions/core.json` 一度仅 2 个动作及 `E-ACT-WRITER-NOT-READY` 桩。这和银团贷款系统不断加 `Loan Adjustment` 却越改越乱如出一辙——应先排查是否有不恰当的底层约束把本该独立变化的概念绑死了，或者生造了玩家/规则都不认的“假术语”（类似 `Loan Investment`），再决定删减或重塑原语。
  2. **“抓基本功、等视野清晰”而非空等大突破**：不要因为 35 卷设计宏大就再次陷入纸上重画架构的瘫痪；先做温和但直击要害的清理与修补（删 0 调用孤岛、接通 `sim-tiers.mjs`、补齐基础动作让垂直切片跑起来），在真实游玩与迭代中攒出清晰度，突破才会水到渠成。
  3. **重大模型重构采用“项目经理四问法”提请决策**：当真实游玩暴露出某项核心抽象（例如多层级模拟与个体状态的关系、或动作结算与世界推进的耦合）需要跨模块大改且会暂时影响部分功能时，按 Q1（恢复工期）/ Q2（局部修能否兜住）/ Q3（不改对全规模演进的影响）/ Q4（长期风险）整理客观评估，直接交亮圳做「产品拍板」。
- **可复用**：
  1. **`Share Pie` + `shares math` 的“统一可组合份额原语”思想**：可直接复用于 `server-plugin/rules/economy/`（`ledger.mjs`、`valuation.mjs`、`price.mjs`、`endow.mjs`）以及 `social/holdings.mjs`、`polity/` 中所有涉及比例分配、田租税收、合股分红、战利品/遗产分配、多方出资的场景。配合 `server-plugin/kernel/det-math.mjs` 确定性数学，用一套通用份额运算原语替代零散的分配特例，天然守住“钱物守恒（双分录账本）”与“不准硬编码红线”（不会再为某一种贸易或分成单独加特例分支）。
  2. **第二轮突破的 `Transaction` 与 `Position` 分离思路**：契合《无限原野》“后果真实、因果有来源事件、确定性重放（`saveDigest` 逐字节一致）”的北极星。将各类状态变化（交易、消耗、生产、移动、赋予）建模为显式一等变动记录/事件（对应 `ledger.mjs` 及统一事件流），而把当前持有/状态（`holdings.mjs`、`body/`、`item/`）保持为清晰纯净的 `Position`，可避免规则方法在实体上无限膨胀。
- **不适用/需警惕及理由**：
  1. **严禁借“寻找突破”之名再搞新一轮脱离游玩的横向大架构重写**：Evans 的突破是在已有运转业务上苦改四个月后从真实痛点里长出来的；《无限原野》当前最大矛盾恰恰是“先期 35 卷设计与 64 模块太重、可玩切片太薄”。绝不能脱离真实可玩切片去构想“更完美的 36 卷”，必须严守**只许删和修，不新增门禁或审查层**。
  2. **不可照搬“无测试硬扛三周大改”的高危做法，也不可靠脆弱旧单测兜底**：本书案例发生在自动化测试尚未普及的年代；而本项目虽然有 700+ 测试，但近 35 次合并有 17 次被迫改旧验收测试甚至出现按 bug 误差反算断言的假绿。若确需做突破级重构，应以扩充后的端到端真实游玩切片（`tests/e2e/vertical-slice-smoke.test.mjs` + `saveDigest` 确定性重放）为真实护栏，同时直接**删除**过时、锁死内部实现的脆弱旧测试，绝不新加静态门禁脚本。
  3. **涉及推翻既有 35 卷设计边界或暂停功能推进数周的底层大换血**，属于重大路线取舍，必须标「产品拍板」，不得由开发会话擅自停工大重写。

---

## Chapter Nine. Making Implicit Concepts Explicit（PDF pp. 189–217）

### 1. 本章具体在讲什么

上一章讲突破是“事件”，本章正面回答落地问题：**“深层模型到底怎么做出来？”（How do you actually do it?）** 答案是：先学会识别讨论中被暗示、代码中隐式存在的领域概念，并将它们**显式化（Making Implicit Concepts Explicit）**为模型中的对象或关系，再借持续重构逐步收敛聚焦。全章分为两大板块：

1. **挖掘隐式概念的五条实操路径（Digging Out Concepts，PDF pp. 190–200）**：
   - **Listen to Language（倾听语言，pp. 190–193）**：从领域专家的词汇、纠错、释然表情中捕捉缺失概念，避免“名词即对象”的机械理解，以**航运系统补出 `Itinerary`（行程单）**为完整对话与重构案例。
   - **Scrutinize Awkwardness（审视别扭处，pp. 194–198）**：当概念没有浮在口头上时，直奔设计中最别扭、最难解释、每加需求就变复杂的部位深挖，以**商业贷款算利息重构出 `Accrual`（权责发生制应计）与 `Accrual Schedule`**为四步演化对话案例。
   - **Contemplate Contradictions（沉思矛盾，p. 198）**：把专家陈述间的逻辑矛盾视作穿透表层的线索（类比伽利略通过落球思想实验提出惯性参考系破解地动悖论），同时承认并非所有矛盾都需强行统一（留待 Ch.14 处理）。
   - **Read the Book（查阅领域文献，pp. 199–200）**：专家不配合或没时间时，去读领域入门书或同行总结的分析模式书（如 Caplan 会计入门书、Fowler《Analysis Patterns》），用**看书学权责发生制的平行情景**说明即便只先分离核心矛盾也能大幅推进，还能赢得专家尊重。
   - **Try, Try Again（不断试错，p. 200）**：坦诚展示真实建模充满试错，强调不迷恋自己的旧点子，把每次转向视为嵌入式学习与提升设计柔性的必经之路。
2. **建模三类“不那么显而易见”的概念（How to Model Less Obvious Kinds of Concepts，PDF pp. 201–216）**：突破 OO 初学者只关注“名词与动词”的局限，深入讲解三类极能磨利设计的概念：
   - **Explicit Constraints（显式约束，pp. 201–203）**：从简单方法抽取（`Bucket.constrainedToCapacity`）到独立约束对象（回顾 Ch.1 书 p. 17 的 `Overbooking Policy`），给出约束正在扭曲宿主对象的 3 个红旗。
   - **Processes as Domain Objects（作为领域对象的过程，p. 203）**：用 `SERVICE` 或 `STRATEGY` 显式建模领域内真实存在的过程，并给出区分“领域过程”与“程序机制”的唯一黄金判据。
   - **Specification（规约模式，pp. 204–216）**：全章篇幅最重、技术细节最丰富的部分。从布尔测试方法膨胀（`Invoice.isDelinquent()`）与“把规则迁到应用层”的反模式切入，对比逻辑编程谓词的利弊，正式定义 **SPECIFICATION**，并系统拆解它在**验证（Validation）**、**筛选/查询（Selection/Querying，含内存、SQL、双分派、粗筛+精筛、存储过程五种实现权衡）**、**按单生成（Building to Order/Generating）**三大场景的统一应用，最后以**化学品仓库装箱器（Chemical Warehouse Packer）**及其极简可运行原型 **`PrototypePacker`**，阐明模型驱动原型如何疏通多团队开发堵塞。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **隐式转显式是深层建模的真正起点**：
   - 领域模型与代码的许多蜕变，始于开发者认出对话中暗示或设计中隐含的概念，并用对象或关系将其显式表达出来——哪怕起初形式粗糙，后续多次重构调职责、改关系、换命名后终将聚焦 `[PDF p. 189]`。
2. **倾听语言的三大线索与“双重强烈警报”**：
   - 关注专家是否用简洁词概括复杂事物、是否（委婉地）纠正你的措辞、当你说出某个短语时他们脸上的困惑是否消散 `[PDF p. 190]`。
   - **反对机械“名词即对象”**：*"This is not the old 'nouns are objects' notion."* 新词只是线索（lead），必须经对话与知识提炼雕琢出干净有用的概念 `[PDF p. 190]`。
   - **红旗**：专家用的词在设计中找不到是警告；**开发者和专家都在用、设计里却没有**则是**双重强烈警报（doubly strong warning）**，同时也是丰富 UBIQUITOUS LANGUAGE 的良机 `[PDF p. 190]`。
3. **直奔最别扭处深挖，把不热衷脑暴的专家当验证者**：
   - *"The place to dig is the most awkward part of your design. The place where procedures are doing complicated things that are hard to explain. The place where every new requirement seems to add complexity."* `[PDF p. 194]`
   - 若专家不爱一起脑暴，开发者应主动构造方案并拿专家作验证者（validator），敏锐观察其表情是别扭还是恍然大悟 `[PDF p. 194]`。
4. **矛盾是深层洞察的入口，但并非必须全部强行消除**：
   - 专家说法中剔除术语差异与误解后残留的事实矛盾，常能刺穿表层直达更深抽象（伽利略惯性参考系类比）；即便出于实际考量保留矛盾（Ch.14），思考“两句话为何能同时描述同一外部现实”依然极具启发 `[PDF p. 198]`。
5. **读书不是照抄，但能避免重造轮子并打开专家话匣子**：
   - 阅读领域书籍与《Analysis Patterns》不会直接给出现成代码，但提供连贯起点与多条实验路径；哪怕只靠书本先解决最痛的一层，也能让开发者提出高质量问题，从而赢得原本冷淡的领域专家的重视与配合 `[PDF pp. 199–200]`。
6. **设计师绝不能迷恋自己的想法，快速试错胜过谨小慎微**：
   - *"A modeler/designer cannot afford to get attached to his own ideas."* `[PDF p. 200]`
   - 试错与改向不是瞎折腾（not just thrashing），每次重构都在提升设计柔性；企图避免失误反而因缺乏实验经验导致质量更低、耗时更长 `[PDF p. 200]`。
7. **显式约束及其扭曲宿主对象的 3 个红旗**：
   - 简单约束应抽成带意图揭示名称的方法，既贴合 MODEL-DRIVEN DESIGN，又为规则成长留出空间 `[PDF p. 202]`。
   - 当出现以下 **3 个警示信号**时，应把约束抽成独立对象（或对象组） `[PDF p. 202]`：
     1. 评估约束需要的数据本不属于宿主对象的定义；
     2. 相关规则散落在多个对象中，迫使代码复制或非同类对象间强行继承；
     3. 大量设计与需求讨论围绕这些约束展开，但实现中却藏在过程代码里。
8. **区分“该显式化的领域过程”与“该隐藏的程序机制”的唯一准则**：
   - *"The key to distinguishing a process that ought to be made explicit from one that should be hidden is simple: Is this something the domain experts talk about, or is it just part of the mechanism of the computer program?"* `[PDF p. 203]`
   - 领域过程可用 `SERVICE` 封装复杂算法，存在多种执行方式时可将其建模为 `STRATEGY` 对象 `[PDF p. 203]`。
9. **把业务规则迁出领域层是比实体臃肿更糟的反模式**：
   - *"Business rules often do not fit the responsibility of any of the obvious ENTITIES or VALUE OBJECTS... But moving the rules out of the domain layer is even worse, since the domain code no longer expresses the model."* `[PDF pp. 204–205]`
   - 把 `isDelinquent()` 移到应用层只会留下“死气沉沉的数据对象（dead data object）” `[PDF p. 204]`。
10. **警惕在 OO 中重造完整通用逻辑规则引擎**：
    - 逻辑编程的谓词很有启发，但完整用对象实现通用逻辑编程工程极其浩大、多次拖垮项目，且过于通用反而丧失业务意图表达力；借用谓词思想打造**专用的（specialized）**规则对象即可收获绝大部分收益 `[PDF pp. 204–205]`。
11. **SPECIFICATION 模式定义与三大用途的概念统一**：
    - *"Create explicit predicate-like VALUE OBJECTS for specialized purposes. A SPECIFICATION is a predicate that determines if an object does or does not satisfy some criteria."* `[PDF p. 205]`
    - 强调模式不是菜谱（*"A pattern is not a cookbook"*），MODEL-DRIVEN DESIGN 要求实现与模型同步 `[PDF p. 206]`。
    - 统一三大看似不同的功能：**验证（Validation）**、**筛选/查询（Selection）**、**按单生成（Building to Order）**，防止同一业务规则以互相矛盾的不同形态散落各处 `[PDF pp. 206–207]`。
12. **模型不变前提下的实现自由与分层防泄漏**：
    - *"MODEL-DRIVEN DESIGN demands that the model stay in lockstep with the implementation, but it allows freedom to choose any implementation that faithfully captures the meaning of the model."* `[PDF p. 208]`
    - 在规约里直接写 SQL 会导致数据库表结构泄漏进 DOMAIN LAYER、造成映射隐式重复；应通过 ORM、双分派（double dispatch）或“仓库粗筛 + 内存规约精筛”在性能与职责纯净之间做权衡 `[PDF pp. 209–211]`。
13. **声明式生成器接口的“输入即校验（Assertion）”优势**：
    - 用 SPECIFICATION 约束生成器接口，不仅解耦实现、显式沟通规则、把请求表达权交给调用方，更关键的是**同一个 SPECIFICATION 既作输入约束，又能作为输出验证（ASSERTION）** `[PDF p. 212]`。
14. **精巧模型让“最简单可行原型”真正成为可能**：
    - 侧栏原则 **Clearing Development Logjams with Working Prototypes**：当接口与实现因模型驱动设计而解耦，只需几十行朴素代码做出遵守规则与 ASSERTION 的工作原型，就能打破多团队互相等待的僵局、尽早形成端到端用户反馈闭环，并为日后无缝替换复杂优化算法铺平道路 `[PDF pp. 215–216]`。

---

### 3. 书里给的具体做法、步骤与案例

#### 案例 1：航运系统听出缺失概念 `Itinerary`（PDF pp. 190–193）
- **原状（Figure 9.1）**：预订应用用路由引擎规划航程，直接把每段航程写进数据库表（cargo ID、vessel voyage ID、装卸港）；另有一个“打印/邮件行程单”的报表菜单。
- **发现过程**：构建作业支持（operations support）应用时，专家连连提到 `itinerary` 并追问装卸日期；开发者先以“表已规范化”“那只是个报表”搪塞，随后顿悟 `Itinerary` 才是连接预订、作业支持与客户关系的核心纽带。
- **落地步骤（Figure 9.2 -> Figure 9.3）**：
  1. 显式建模 `Itinerary` 及其组成的 `Leg`（从船期派生装卸时间）；
  2. 改写 `Routing Service` 接口直接返回 `Itinerary` 对象，由预订应用统一落库，彻底把路由引擎与预订数据库表解耦；
  3. 一周内分 2–3 次连续小重构完成主干，次周初顺带用 `Itinerary` 简化预订报表。
- **收获的 6 大好处（PDF p. 193）**：路由接口更具表达力；解耦路由服务与数据库表；厘清两个应用共享 `Itinerary` 的关系；消除装卸时间派生逻辑重复；把领域逻辑从报表移回领域层；扩充通用语言。

#### 案例 2：费劲地算利息 -> 显式化 `Accrual`（PDF pp. 194–198）
- **原状（Figure 9.4）**：每晚批处理脚本遍历 `Asset`，调用 `calculateInterestForDate()`，再把金额连同硬编码的账本名交给会计 `SERVICE`；费用（fees）照抄一套。`Interest Calculator` 因“未按期付息特例”失控。
- **四步对话重构**：
  1. 打破误解：专家指出还款时间灵活不是特例，赚取利息与收款本来就是分开入账；
  2. 试探拆分（Figure 9.5）：把 `Payment` 从 `Interest Calculator` 拆出，触发专家提及“利息历史”与**权责发生制会计（accrual basis accounting）**；
  3. 建模应计（Figure 9.6）：按日/按期生成并保存 `Accrual`，专家顺势点破“资产的价值在于它能产生的利息、费用等应计收益”；
  4. 统一费用与利息（Figure 9.7 -> Figure 9.8）：合并消除 `Fee Calculator` 的大量重复，批处理简化为对每个 `Asset` 调 `calculateAccrualsThroughDate()`，返回自带目标账本信息的 `Accruals` 集合。
- **落地速度与 5 大收益（PDF pp. 197–198）**：因原 Calculator 未紧耦合，几小时改完单测、次日晚跑通；收获新通用词 `accrual`、应计与付款解耦、账本知识从脚本回归领域层、利息与费用统一去重、通过 `Accrual Schedules` 轻松扩展新费用/利息变体。

#### 案例 3：看书学算利息（平行场景，PDF pp. 199–200）
- **做法**：当专家主业繁忙不配合时，开发者翻阅 Suzanne Caplan 的入门会计书读懂权责发生制定义，与同事脑暴画出 **Figure 9.9**。虽暂未将账本知识移入领域层，也未发现资产是收益生成器，但成功把最痛的“付款 vs 应计”分离并引入 `accrual` 术语；后续与专家碰面时因能提出内行问题，反而扭转了专家态度。作者同时推荐参考 Martin Fowler《Analysis Patterns》第 6 章以获取建模起点。

#### 案例 4：显式约束的正反代码对比与策略回顾（PDF pp. 201–203）
- **正反对比（`Bucket`，Figure 9.10）**：
  - 反例：在 `pourIn()` 内直接用 `if (contents + addedVolume > capacity)` 隐式截断；
  - 正例：抽出意图揭示方法 `constrainedToCapacity(float volumePlacedIn)`，保持 `pourIn()` 聚焦主流程、给约束留出演化空间。
- **复杂约束对象化（Figure 9.11，引用书 p. 17）**：航运业 10% 超订规则不能塞进 `Voyage` 或 `Cargo`，单独建 `Overbooking Policy` 类显式约束两者关联。

#### 案例 5：`DelinquentInvoiceSpecification` 的验证与五种查询实现（PDF pp. 204–211）
- **背景（Figure 9.12–9.13）**：`Invoice.isOverdue()` 很简单，但 `isDelinquent()` 牵扯客户宽限期、催收策略、历史记录等，不能塞死 `Invoice` 也不能踢给应用层。
- **验证实现（Figure 9.14，pp. 207–208）**：`DelinquentInvoiceSpecification(Date currentDate)` 在构造时内置评估日期，`isSatisfiedBy(Invoice)` 结合客户宽限期算 `firmDeadline` 判真假；客户端 `accountIsDelinquent(Customer)` 遍历发票逐一检验。
- **查询/筛选的 5 种实现权衡（Figure 9.15，pp. 208–211）**：
  1. **纯内存过滤**：`InvoiceRepository.selectSatisfying(spec)` 遍历调用 `spec.isSatisfiedBy(candidate)`——最简洁，只适合小规模内存集合；
  2. **规约内嵌 `asSQL()`**：规则集中在一处，但数据库表结构泄漏进领域层，破坏维护性（若有支持对象查询的 ORM 则最优）；
  3. **双分派（Double Dispatch）+ 专用仓库查询**：`repository.selectSatisfying(spec)` 反调 `spec.satisfyingElementsFrom(this)`，规约内部调 `repository.selectWhereGracePeriodPast(currentDate)`——SQL 留在仓库、业务定义留在规约，代价是仓库多了一个专用查询法；
  4. **仓库通用粗筛 + 内存规约精筛**：仓库只提供通用的 `selectWhereDueDateIsBefore(currentDate)`，规约先拉回所有逾期发票再用 `isSatisfiedBy()` 内存精筛——性能略降，但仓库保持通用且规约自解释性强；
  5. **存储过程**：规约只承载存储过程允许的参数，牺牲便利性换取性能/安全，但模型层面不变。

#### 案例 6：化学品仓库装箱器与可运行原型（PDF pp. 212–216）
- **场景（Figure 9.16 & p. 213 约束表）**：TNT 需装甲容器、Sand 无特殊要求、生物样本不得与爆炸物同箱、Ammonia 需通风容器。（注：p. 213 表格最右列 `Specification Satisfied?` 在原文文本流中为空白，未提取出勾叉符号。）
- **反其道而行之的设计步骤**：
  1. **不先写装箱过程代码，先解验证问题**：实现 `ContainerSpecification.isSatisfiedBy(Container)`（检查所需 `ContainerFeature`）与 `Container.isSafelyPacked()`；顺手即可派生出“库存安全监控”副产品功能 `[PDF pp. 213–214]`；
  2. **用规约与 Assertion 定义生成器 SERVICE 接口**：`WarehousePacker.pack(containersToFill, drumsToPack) throws NoAnswerFoundException`，以 Assertion 约定结束后每个 Drum 的规约均被其 Container 满足，把复杂优化求解器与领域模型解耦 `[PDF p. 214]`；
  3. **几十行代码造 `PrototypePacker` 疏通开发堵塞（pp. 215–216）**：利用 `Container.hasSpaceFor()`、`remainingSpace()`、`canAccommodate()` 写出顺序贪心塞入的朴素实现（注释注明异常回滚由上层负责）。虽不优化空间与收益（可能把沙子塞进装甲箱导致后面装不下危险品），但严格遵守已声明规则，使应用团队与优化算法团队并行推进、尽早获得真实用户反馈，最终无缝切换专业求解器。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **用“可运行模型驱动原型（`PrototypePacker` 模式）”立破当前开发堵塞**：这是本章对《无限原野》当下痛点最切中要害的方法论。本项目一度陷入“先写 35 卷终极设计、先铺 64 个规则模块、先堆 6.2 万行验收门禁，结果 `world/actions/core.json` 只有 2 个动作、满地 `E-ACT-WRITER-NOT-READY` 桩、根本玩不起来”的典型堵塞。应立即可借鉴 `WarehousePacker -> PrototypePacker` 思路：围绕已确定的规则契约与不变量（钱物守恒、确定性重放、世界内拒绝原因），先用最朴素、几十行可读的原型实现补齐核心动作执行器、`sim-tiers.mjs` 日常推演与 NPC 基础决策，**马上打通端到端真实游玩闭环**；等真实游玩反馈反哺清楚瓶颈和优先级后，再原地替换更精巧的仿真/AI 策略。
  2. **倾听语言 & 把漏到脚本/外层的领域知识收回 `server-plugin/rules/`**：对照 `Itinerary` 从报表回归领域层、`Accrual` 账本归属从批处理脚本回归领域层，审视本项目在 `tools/`、前端 `client/` 或 `gen/` 编排脚本中是否隐藏了本该属于 `server-plugin/rules/` 的领域判断，同时倾听策划/游玩中高频出现却在代码里缺席的概念（如“补给满足条件”“行为前置约束与世界内拒绝理由”）。
  3. **“先做验证，再做生成”的逆向切入法**：像化学品仓库先写 `isSafelyPacked()` 再写 `WarehousePacker`，在修复“第 6 天全城渴死”和 `rules/gen/`（`materialize.mjs`、`residents.mjs`）世界生成问题时，先显式写清楚“一个活得下去的聚落/居民/食饮物资清单应满足什么约束”，再拿同一套约束去检验并驱动生成与写回（`worldgen-writeback.mjs`）。
  4. **用“沉思矛盾”处理 754 人精细模拟 vs 百万级规模扩展的张力**：不把高精细度模拟（10.5s/天）硬拖去跑全图，也不胡乱妥协失真；像伽利略思考惯性系一样，在 `sim-tiers.mjs` 中审视“玩家在场个体模拟”与“远端群体聚合演化”如何在同一套资源守恒和因果现实下自洽衔接。
- **可复用**：
  1. **把现有 `server-plugin/kernel/rx.mjs` + `world/` 数据表直接用作三位一体的 `SPECIFICATION` 原语**：项目内核已有纯函数受限表达式求值器 `rx.mjs`（已支持 `and`/`or`/`not`、比较运算、`has` 成员判断、`exists`/`count` 聚合）以及 `world/ontology/dimensions/*.json`、`world/rules/`。无需新造框架，即可把 `SPECIFICATION` 的三大用途统一落到现有机制上：
     - **验证（Validation）**：动作前置与合法性规则写成显式数据规约，校验失败时直接由未通过的规约项输出**世界内原因**（精准落实北极星第 1 条“做不到时给世界内原因，不说不支持”）；
     - **筛选（Selection）**：NPC 觅食/找水、交易撮合、区域交互筛选统一走规约筛选而非硬编码特例品类——只要数据满足“可饮用/补水”规约即可被选中，从原语层杜绝“60+ 种食饮漏配某字段就全城渴死”及“燕麦粥/卖柴/盐各补一次”的红线违例；
     - **按单生成与自检（Building to Order + Assertion）**：`rules/gen/` 生成角色、物品、聚落时用显式规约约束初始配置，并用同一规约作生成后校验（确保出生点与白石镇+5 村 754 人开局不缺水缺粮）。
  2. **“索引/层级粗筛 + 内存规约精筛”查询模式**：对应本章 `InvoiceRepository` 方案 D。在 `kernel/storage.mjs`、`place/grid-geom.mjs`、`travel/circle.mjs` 与 `sim/sim-tiers.mjs` 中，由底层做空间/层级粗筛（不把存储结构泄漏进 `rules/`），再交由上层领域规约精确判定，在保持领域层纯净的同时把 754 人单日推进耗时从 10.5s/天压下来。
  3. **用“领域专家是否谈论它”的黄金判据划分 `rules/` 与 `kernel/` 边界**：凡修仙世界与玩家真实谈论的过程（历法气象 `time_env/`、估价撮合 `economy/valuation.mjs` 与 `price.mjs`、旅行 `travel/`），在 `server-plugin/rules/` 用清晰的 Service/Strategy 显式表达；纯计算、存储、序列化、哈希重放等程序机制严格留在 ≤15 文件的 `server-plugin/kernel/`。
- **不适用/需警惕及理由**：
  1. **严禁借 `SPECIFICATION` 概念重造重型通用逻辑规则引擎**：Evans 在 `[PDF pp. 204–205]` 亲自敲响警钟——试图在代码里实现完整逻辑编程范式极其沉重且容易拖垮项目。本项目已有轻量的 `kernel/rx.mjs` 且内核有 ≤15 文件硬上限，绝不可在其上叠建新的通用规则引擎、推理机或复杂元语言，只做面向数据表的专用化、轻量化规约组合。
  2. **绝不把“显式约束 / Assertion”异化成新的静态门禁或治理审查层**：本章的 Constraint / Specification / Assertion 全部运行在**游戏领域层内部**，服务于世界规则运转与端到端行为契约；必须严守亮圳红线——**只许删和修，不新增门禁或审查层**，不得借此往正在瘦身（`SLIM-1B`）的 `tools/accept/` 或派活规矩里再加一条静态扫描器或审查规则。
  3. **警惕机械“名词即对象”加重多 AI 协作的“浅模块与孤岛文件”顽疾**：Evans 明确反对“名词即对象” `[PDF p. 190]`。当前仓库 64 个规则模块已存在大量 0 生产调用孤岛导出，多 AI 分工换班时极易每看到一个业务名词就新建一个空壳 `.mjs` 文件。显式化概念时，应优先合并、重构或删改已有模块，让每一个显式原语都在真实游玩路径上被实际调用。
  4. **确定哪些系统先上 `PrototypePacker` 式极简原型、哪些必须一次做实**（例如：基础衣食住行/交易/移动先用完整闭环原型跑通，而高阶修仙功法、复杂政体博弈与跨郡大经济是先用简化原型顶上还是同期做深），涉及产品体验底线与迭代节奏，需标「产品拍板」。

---

<!-- unit:u05 pages:218-274 -->

# 《Domain-Driven Design: Tackling Complexity in the Heart of Software》精读笔记（u05：PDF pp. 218–274）

> **版本与文本说明**：Addison-Wesley 2003 第 1 版（446 页）。本单元覆盖 **Chapter Ten. Supple Design（Part 1: PDF pp. 218–248；Part 2: PDF pp. 249–262）** 与 **Chapter Eleven. Applying Analysis Patterns（PDF pp. 263–274）**。
> **文本提取注记**：本 PDF 文本层完整可读，但文中所有 UML 图/示意图图像本体未随纯文本提取（仅保留图注 Figure 10.1–10.20、Figure 11.1–11.11，其中 PDF p. 220 仅含 `[ Team LiB ]` 页眉，对应原书 Figure 10.1 整页图示）；正文存在少量原版排版/提取痕迹（如 p. 232 代码缺少 `()`、p. 245 末尾重复 Scheme 段落、p. 247 变量名误作 `aContainer`、p. 249 `animplementation` 缺空格、pp. 251–252 逻辑蕴涵箭头符号丢失为空白、p. 263 `outofthe-box` 缺空格、pp. 270–271 跨页编号重复），均已在对应要点中如实标出。

---

## Chapter Ten. Supple Design [Part 1, PDF pp. 218–248]

### 1. 本章具体在讲什么

本章 Part 1（PDF pp. 218–248）解决的核心问题是：**挖出隐含领域概念（第 9 章）只是拿到原材料，如何通过一套严谨而简明的详细设计风格，把模型锤炼成“开发者愿意改、改得动、组合起来安全可预期”的柔性设计（Supple Design），从而打破复杂系统的行为丰富度天花板？**

全段按“问题缘起 → 六大基础柔性设计模式 → 声明式设计与 DSL 反思 → 声明式风格与组合规约”严密推进：
1. **引言：为何需要柔性设计（PDF pp. 218–220）**：软件先服务开发者再服务用户；设计僵硬会逼出重复代码并封死重构。区分开发者的双重角色（客户端调用者 vs. 设计修改者），警示“以灵活性之名的过度工程”，并引出柔性设计模式图谱（Figure 10.1，原图位于 p. 220）。
2. **Intention-Revealing Interfaces（意图揭示接口，PDF pp. 221–224）**：把复杂规则与计算封装在只表述“做什么/目的”、不暴露“怎么做/手段”的公共接口之后，用“先写客户端视角测试”驱动接口重命名（调漆程序第一次重构）。
3. **Side-Effect-Free Functions（无副作用函数，PDF pp. 225–229）**：严分命令与查询（CQS），尽可能把复杂计算抽成无副作用函数并迁入不可变值对象（Value Object），让调漆程序的 `Paint.mixIn()` 瘦身为极简命令，复杂混色逻辑移入 `PigmentColor.mixedWith()`。
4. **Assertions（断言，PDF pp. 230–233）**：用契约式设计的前置条件、后置条件与类/聚合不变量把残留命令的副作用显式化（语言不支持则用单元测试与文档表达）。给 `Paint.mixIn()` 写后置条件时暴露出违背直觉的概念裂痕，进而发现缺失概念，拆分为 `StockPaint` 与 `MixedPaint`。
5. **Conceptual Contours（概念轮廓，PDF pp. 234–238）**：反对机械的“细切/粗打包/统一粒度”，主张顺着领域内在一致性（变化轴与稳定轴）划分内聚单元（Whole Value）。以第 9 章贷款应计利息（Accruals）为例，展示顺着概念轮廓拆分 `Accrual Schedule`、合并 `Payment` 后，竟自然吸纳了事先未预料到的“早付/迟付规则”需求。
6. **Standalone Classes（独立类，PDF pp. 239–240）**：类间依赖（含参数、返回值与隐含概念）会引发指数级认知过载；审视每条依赖，将最复杂的计算尽可能抽成零领域依赖的独立类（常为值对象，如 `PigmentColor`）。
7. **Closure of Operations（运算闭包，PDF pp. 241–243）**：借鉴数学闭包概念（返回值与参数/接收者同类型），在不引入额外依赖概念的前提下提供高表达力且可串联的接口（对比 Java `Iterator` 与 Smalltalk `Collection.select:`）。
8. **Declarative Design 与 Domain-Specific Languages（声明式设计与领域特定语言，PDF pp. 244–245）**：客观剖析代码生成、反射、规则引擎与外部 DSL 的收益与现实陷阱（表达力不足导致模型降智、破坏迭代、控制谓词破坏声明性、语言/维护割裂、Scheme 函数式对比）。
9. **A Declarative Style of Design：用逻辑算子扩展 Specification（PDF pp. 246–248）**：不必借助重型框架，只要结合前述模式即可写出声明式风格的客户端代码。把第 9 章的 `Specification` 结合运算闭包，扩展出 `and`/`or`/`not` 逻辑组合算子，并给出基于 Composite 模式的参考实现（Figure 10.14）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **软件首要服务开发者，糟糕设计会封死行为丰富度上限** `[PDF p. 218]`
   - 原话：*"The ultimate purpose of software is to serve users. But first, that same software has to serve developers."*
   - 重复代码（duplication）的根源之一：一旦开发者对某段计算的完整后果失去预测信心，或设计元素呈单体铁板无法重组，重复就会立刻滋生；切太碎又会追踪不过来，最终脆弱性给系统可承载的行为丰富度加上天花板，中止重构与迭代。
   - **柔性设计是深度建模的互补面**：*"Supple design is the complement to deep modeling."*（先挖隐含概念，再经迭代锤炼为易用的设计，反过来又启发更深的模型洞察）。
2. **警惕以“灵活性”为借口的过度工程；简单并不容易** `[PDF p. 219]`
   - 原话：*"A lot of overengineering has been justified in the name of flexibility. But more often than not, excessive layers of abstraction and indirection get in the way... Simple is not easy."*
   - 开发者同时扮演两种角色：**客户端开发者**（需要最少、低耦合、可自由组合且结果可预期的概念）与**设计修改者**（需要顺着深层模型轮廓、改动落在柔性弯折点、后果透明可预判）。
   - **现实主义原则**：早期设计通常僵硬；作者直言 *"I've never seen a large program that had this quality throughout."*（从未见过通体柔性的大系统）。只应把**最核心、最纠缠的部分**打磨出柔性，以冲破复杂度天花板。
   - `[PDF pp. 219–220]` 注：Figure 10.1（*Some patterns that contribute to supple design*）图注在 p. 219，p. 220 为仅含 `[ Team LiB ]` 的空文本页（原版图像未提取）。
3. **Intention-Revealing Interfaces（意图揭示接口）原则** `[PDF pp. 221–222]`
   - 红旗警告：*"If a developer must consider the implementation of a component in order to use it, the value of encapsulation is lost."* 若后继者靠读实现去反推用途，很可能依赖上只是“碰巧成立”的效果，导致概念根基腐化、开发者南辕北辙。
   - 借鉴 Kent Beck (1997) 的 `INTENTION-REVEALING SELECTOR`，扩展至所有公开类型名、方法名、参数名。
   - 行动法则（Therefore）：按**效果与目的**命名类与操作，**绝不提及实现手段**；遵循统一语言（Ubiquitous Language）；**在实现行为之前先写测试**，强迫自己切入客户端开发者视角。
   - 公共接口表述准则 `[PDF pp. 221–222]`：声明关系与规则，不写如何强制执行；描述事件与动作，不写如何逐步搬运；列出方程，不写数值求解法；提出问题，不暴露找答案的手段。
4. **Side-Effect-Free Functions（无副作用函数）原则** `[PDF pp. 225–226]`
   - 术语界定：将“副作用（side effect）”收窄定义为 **"any change in the state of the system that will affect future operations"**（任何会影响后续操作的系统状态变更）。多层嵌套调用下，二、三层操作的蓄意改动对顶层调用者来说就是名副其实的“意外副作用”。
   - 组合爆炸警告：若必须刺破抽象面纱去读所有被委派层的实现才能预测结果，开发者就被迫限制组合，压低系统行为丰富度上限。
   - 缓解不可避免的命令（Commands）的两种手段：
     1. 严格执行**命令-查询分离（CQS）**（引 Meyer 1988；重构手法引 Fowler 1999, p. 279）：修改状态的命令不返回领域数据且尽量极简；所有查询和计算不产生可观察副作用。
     2. **以不可变值对象（Value Object）替代原地修改**：值对象除构造器外所有方法天然是纯函数，可“为响应查询而创建、交出后即遗忘”，无需像实体（Entity）那样小心翼翼管控生命周期；在实体上完成命令与查询分离后，进一步考虑把复杂计算迁入值对象。
5. **Assertions（断言）与人类直觉原则** `[PDF pp. 230–231]`
   - 封装与多态的漏洞：接口无法约束副作用，实现同一接口的两个子类可能有不同副作用，迫使调用者顺着分支路径追踪具体执行（*"The necessity of tracing concrete execution defeats abstraction."*）。
   - 引入契约式设计（Design by Contract，引 Meyer 1988）：**后置条件（post-conditions）**说明副作用与保证结果，**前置条件（preconditions）**是契约生效前提，**类不变量与聚合不变量（invariants）**约束操作结束后的状态完整性。断言描述的是**状态而非过程**，被委派层的效果应汇总进断言中。
   - 行动法则（Therefore）：声明操作后置条件及类/聚合不变量；若语言不原生支持，**用自动化单元测试来弥补**（setup 设前置条件，执行后校验后置条件），或记入适配流程的文档/图示。
   - 人的认知红线 `[PDF p. 231]`：*"Theoretically, any noncontradictory set of assertions would work. But humans don't just compile predicates in their heads."* 人类会按概念模型外推与内插，因此必须追求**符合人直觉且概念自洽**的模型；别扭的后置条件往往是**缺失领域概念**的信号。
6. **Conceptual Contours（概念轮廓）原则** `[PDF pp. 234–235]`
   - 反机械规则：一味切碎、一味打包或追求整齐划一的粒度都行不通；单体导致重复与概念混杂，过碎则让客户端拼积木甚至毁掉概念本身——名言：*"Half of a uranium atom is not uranium. And of course, it isn't just grain size that counts, but just where the grain runs."*（半个铀原子不再是铀；关键不只是粒度大小，而是纹理走向）。
   - 每个操作应对应领域中有完整意义的动作单元，每个对象应是一个完整概念（**WHOLE VALUE**，注脚 `[1]` 标明出自 Ward Cunningham 的 WHOLE VALUE 模式）。同时，应把用户不关心的细节（如油漆店用户不配单色颜料，而涂料化学家才关心）打包在一起，避免无关选项造成干扰。
   - **模型贴合度诊断指标** `[PDF p. 235]`：若连续重构都能**局部化**而不震动多个大概念，说明模型贴合领域轮廓；若一个新需求迫使大面积拆改对象与方法，这是明确信号——**我们对领域的理解需要深化**。概念轮廓很难事前画出来，而是经由“面向深度洞察的重构”（非纯技术重构）观察变化轴与稳定轴浮现的。
7. **Standalone Classes（独立类）原则** `[PDF pp. 239–240]`
   - 依赖滚雪球效应：每条关联、每个方法参数类型、每个返回值类型都是依赖；1 个依赖牵涉 2 类+1 关系，2 个依赖牵涉 3 类+两两关系，3 个依赖便滚雪球。
   - **隐含概念的认知负荷更重**：*"Implicit concepts contribute to this load even more than explicit references."*（如 `Paint` 中用三个公开 `int` 存红黄蓝，依然暗含三个色彩分量概念；而 `Collection.size()` 返回 `int` 只是纯粹计数，不增加概念）。基础原语与标准库（数、字符串、集合）不增加心智负担。
   - 行动法则：*"Every dependency is suspect until proven basic to the concept behind the object."* 尽量走到底，消除一切非必要依赖，将最繁复的计算提取到完全自包含、可单独研究与测试的**独立类**中（但不是靠把模型粗暴退化成原始类型来降依赖）。
8. **Closure of Operations（运算闭包）原则** `[PDF pp. 241–243]`
   - 引用 Drexel University The Math Forum 定义：实数在乘法下封闭。软件类比：XSLT 把 XML 变换为另一个 XML。
   - 行动法则（Therefore）：合适时定义**返回类型与参数（含使用自身状态的接收者）相同类型**的操作（可在抽象类型下闭合）。既提供高层次接口，又不引入其他概念依赖，且天然支持链式组合。
   - 适用范围：主要用于**值对象**（实体因生命周期受领域约束，极少通过计算凭空造新实体，偶有如 `Employee.supervisor()` 返回 `Employee`）；当只达到“半闭包”（参数或返回值之一匹配接收者，另一方为原语或基础库类型如 Smalltalk block）时，同样能获得大部分益处。
   - **团队能力警示** `[PDF p. 242]`：柔性设计对详细设计与编码质量高度敏感，甚至写客户端代码也需要较高设计功力——*"it only takes a few confused developers to derail a project from the goal."*（只需几个糊涂的开发者就足以让项目脱轨）。
9. **Declarative Design 与 DSL 的陷阱与边界** `[PDF pp. 244–245]`
   - 声明式设计（executable specification，通过反射或编译期代码生成）是模型驱动设计的“圣杯”，但实战中有两大高频陷阱：
     1. 声明语言表达力不足，框架又极难在其自动化范围之外扩展，迫使开发者为了交付搞“设计妥协（design triage）”，反而把模型和应用**降智（dumbing-down）**；
     2. 代码生成把生成代码与手写代码混并，导致重新生成极具破坏性，**废掉迭代周期**。
   - **规则引擎/推理机陷阱**：为调优性能加入的“控制谓词（control predicates）”会引入副作用，导致增删改规则顺序出现意外错误，破坏声明式承诺。框架太难用或太受限还会诱使开发者绕过框架，令声明式保障彻底失效。
   - **最大成功区**：**窄范围（narrowly scoped）框架**，专门自动化枯燥易错的脏活（如持久化与 ORM），同时把完整的设计自由留给开发者。
   - **DSL 利弊与警示** `[PDF p. 245]`：在 OO 体系下，改模型就得改文法/编译器/解释器+底层类库，割裂单语言无缝性且极难重构客户端；须清醒评估当前与未来维护团队技能。边栏 *"From the Ground Up"* 指出 Scheme 等函数式语言天生可将 DSL 风格融入标准编程而不割裂系统（注：p. 245 末尾一段重复了边栏里的 Scheme 句子，属原书编辑重复）。另警示多团队分工中“高技术框架构建者 vs. 低技术应用构建者”的**有毒割裂（poisonous distinction）**。
10. **声明式风格与规约组合（Composite Specification）** `[PDF pp. 246–248]`
    - 具备意图揭示接口 + 无副作用函数 + 断言之后，普通代码就能自然步入声明式领地。
    - `Specification` 本质是谓词（predicate），逻辑算子 `AND`、`OR`、`NOT` 在谓词集上封闭（体现 **Closure of Operations**），可用简单元素以声明式风格拼装复杂业务约束。

---

### 3. 书里给的具体做法、步骤与案例

1. **贯穿案例一：调漆店程序（Paint-Mixing Application）的三轮渐进重构** `[PDF pp. 222–233]`
   - **第 1 轮（意图揭示接口 + 测试先行的客户端视角，pp. 222–223）**：
     - 初始反例（Figure 10.2）：单类 `Paint`，方法签名 `public void paint(Paint paint)`，内部累加 `v` 并改写 `r, b, y`，不读源码完全猜不出作用。
     - 具体做法：先为现状写通 JUnit 测试 `testPaint()` 作为安全网 → 按“假如我是客户端希望怎么调用”重写该测试（先编译不过）：把 `paint()` 改为 `mixIn(blue)`，`getV/R/B/Y` 改为 `getVolume/Red/Blue/Yellow` → 重构 `Paint` 让测试通过（Figure 10.3）。
   - **第 2 轮（无副作用函数 + 不可变值对象 + 独立类，pp. 226–229）**：
     - 问题（Figures 10.4–10.5）：`mixIn(Paint other)` 虽已分出命令与查询，但内部混杂大段复杂混色算法，且留下隐患：参数 `other` 的体积没减少。
     - 具体做法：按知识消化发现“颜料混色 ≠ RGB 光混色”，提炼显式概念 **`PigmentColor`**（不叫泛泛的 `Color`）。第一步仅抽数据仍留算法在 `Paint` 中（Figure 10.6，不够）；第二步把混色行为迁入不可变值对象 `PigmentColor.mixedWith(PigmentColor other, double ratio)`，返回新 `PigmentColor`（Figures 10.7–10.8）。`Paint` 保留实体身份，`mixIn()` 缩成 3 行极简代码，`PigmentColor` 成为可单独测试的独立类且具备运算闭包。
   - **第 3 轮（断言暴露概念缺失 → 拆分实体职责，pp. 231–233）**：
     - 问题（Figure 10.9）：明确写出 `p1.mixIn(p2)` 后置条件（`p1.volume` 增加，`p2.volume` 不变）后，发现违背物理直觉；若为了维持“总漆量守恒”去修改参数 `p2.volume = 0`，既犯了修改入参的大忌，又发现违背真实业务需求——应用最终要报告**加入了哪些未混合的原漆配方**！
     - 具体做法：把承担双重职责的 `Paint` 拆分为 **`StockPaint`**（原漆）与 **`MixedPaint`**（混合漆，持有一个原漆集合）。唯一命令 `MixedPaint.mixIn(StockPaint)` 仅向集合追加元素；`getVolume()` 与 `getColor()` 全改为按需调用无副作用函数重算（Figure 10.10）。给出 JUnit 断言测试 `testMixingVolume` 验证不变量（注：原书 p. 232 片段漏写了 `()`：`public void testMixingVolume {`）。
2. **案例二：贷款应计利息与付款的概念轮廓（The CONTOURS of Accruals）** `[PDF pp. 235–238]`
   - 承接第 9 章贷款追踪系统重构（Figure 10.11）：新模型仅比旧模型多 1 个对象，但职责划分彻底翻转——把原 `Calculator` 里的条件分支炸开为独立的 `Accrual Schedule` 类族（区分不同费用/利息计划），同时把原先分开的两种 `Payment History` **合并**为统一的 `Payment` 类。
   - 验证效果：不仅轻松应对已预见的新增 `Accrual Schedule`（Figure 10.12），更在后来突发**未预料到的“早付/迟付详细规则”**需求时，因为利息与费用付款适用几乎相同的规则，新要素直接自然挂接到统一的 `Payment` 上，避免了旧设计必然造成的双重重复（Figure 10.13）。
3. **案例三：集合筛选的闭包对比（Selecting from Collections）** `[PDF p. 242]`
   - 反例（Java）：为了从 `Set` 筛选低薪员工，必须引入额外概念 `Iterator`，手动 `while (it.hasNext())` 并累加到新 `HashSet`。
   - 正例（Smalltalk）：`employees select: [:anEmployee | anEmployee salary < 40000]` 直接返回派生集合，仅传入基础库类型 block（半闭包），可像过滤器一样串联，无无关机械概念。
4. **案例四：用逻辑算子声明式组合化学品容器规约（Composite Specification）** `[PDF pp. 246–248]`
   - 承接第 9 章 p. 236 的 `ContainerSpecification`：抽象通用接口 `Specification`（`isSatisfiedBy(Object)` + `and`/`or`/`not`），在具体类开头加 `instanceof` 守卫子句（注：p. 247 代码有一处印刷笔误，参数名为 `candidate`，体内误写成 `(Container)aContainer.getFeatures()`）。
   - 客户端声明式组合：易挥发且易爆化学品 `ventilated.and(armored)`；两种通风箱任选 `ventilatedType1.or(ventilatedType2)`；防止把沙子装进昂贵特种箱 `cheap = (ventilated.not()).and(armored.not())`。
   - 参考实现（p. 248，Figure 10.14）：`AbstractSpecification` 封装三种组合方法，分别构造 `AndSpecification`、`OrSpecification`、`NotSpecification` 组合节点。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
- **反“以灵活性之名过度工程”，聚焦核心主干打磨柔性**：Evans 坦言从未见过通体柔性的大系统，并警示抽象层过多反而挡路。这直指《无限原野》“35 卷先期设计 + 64 个规则模块 + 大量 0 生产调用孤岛导出 + `E-ACT-WRITER-NOT-READY` 桩”的横向膨胀痛点。应聚焦当前首片白石镇+5 村（754 人）真实可玩的几条核心主干（`server-plugin/rules/act/`、`body/`、`economy/`、`sim/sim-tiers.mjs`），删减孤岛代码并把主干磨顺，而不是试图把 64 个模块一次全部做成完美架构。
- **意图揭示接口 + 先写客户端/游玩视角测试，纠偏脆弱白盒测试**：本项目曾出现“近 35 次合并有 17 次被迫改旧验收测试、甚至按 bug 误差反算断言假绿”的问题，且多 AI 换班时常被迫通读内部实现才能猜意图。借鉴调漆重构法，重构 `server-plugin/rules/act/` 与 `server-plugin/index.mjs` 时，应先从玩家/前端（`client/app.mjs`）或 E2E（`tests/e2e/vertical-slice-smoke.test.mjs`）视角写明期望的意图调用与状态后置断言，再重构内部实现。
- **用无副作用函数 + 不可变值对象隔离复杂计算，压低多 AI 协作认知过载**：将 `server-plugin/rules/economy/price.mjs`、`valuation.mjs`、`body/body.mjs` 里的生理/经济推导与 `place/grid-geom.mjs` 的几何运算收拢为无副作用纯函数与独立值计算模块，把真正改写状态的操作收缩为经由 `kernel/transaction.mjs` / `storage.mjs` 提交的极简命令，能大幅降低多 AI 并行改码时的连锁副作用与 `saveDigest` 确定性破坏风险。
- **用领域不变量暴露缺失概念（而非补特例）**：正如 `Paint.mixIn` 的别扭后置条件暴露了缺失的 `StockPaint`/`MixedPaint` 概念，本项目“第 6 天全城渴死（60+ 种食饮缺 `material`）”本质上也是概念模型与状态不变量脱节。修复应落在统一原料/营养结算规则原语与数据完整性上，而**绝不**为某几种食饮写特例分支（严守亮圳不准硬编码红线）。
- **按 Conceptual Contours 审视模块边界**：在真实可玩迭代中观察 64 个规则模块的变化轴，若一次简单玩法迭代要同时大改多个模块，说明边界没贴合领域轮廓，应趁重构果断合并或重划，而非机械维持先期文档里的切分。

#### 可复用
- **声明式组合规约（Composite Specification）直接复用现有 `kernel/rx.mjs`**：本项目 `server-plugin/kernel/rx.mjs` 已实现纯函数求值器 `evaluateRX(tree, bindings, nsReads)`，并原生支持冻结表达式树与 `and`/`or`/`not`/`cmp`/`member`（以及 `world/` 侧由 `rules/load/rx-compile.mjs` 编译）。这套机制天然具备 Side-Effect-Free Function 与 Closure of Operations 特性，应直接复用它来声明式表达动作前置条件（`world/actions/core.json`）、饮食匹配、社会控制权判定（`rules/social/control.mjs`）等一类规则，避免重复造轮子或写硬编码分支。
- **客户端视角测试驱动接口重命名**：可直接复用于扩展 `world/actions/core.json` 中除 `act_choose_origin`、`act_wait` 以外的新核心玩法动作，确保接口命名直映修仙世界统一语言而非底层技术步骤。

#### 不适用/需警惕及理由
- **严禁借“声明式设计/DSL”另起炉灶或扩编审查/门禁**：Evans 警告过严或表达力不足的声明式框架会逼开发者绕路（本项目此前已有将中文正则搬进豁免文件 `handles.mjs` 绕过静态门禁的教训），且维护外部 DSL 成本高昂。因此 `kernel/rx.mjs` 应保持“窄范围受限表达式”，**绝不**扩成通用脚本语言，也**绝不**借“落 Assertions”之名往 `tools/accept/` 或 `docs/审查/现行有效裁定.json` 新增任何门禁或审查层（严守亮圳“只许删和修，不新增门禁或审查层”硬规矩，且不干预 `SLIM-1B`）。
- **不机械照搬 Java/OO 继承样板**：本项目是 ESM（`.mjs`）+ JSON 数据驱动 + 确定性内核架构，实现 Closure of Operations 与 Value Object 时无需生搬 `AbstractSpecification`/`AndSpecification` 类层次，沿用冻结纯数据对象 + 纯函数即可。
- **「产品拍板」边界**：哪些世界物品/交互需要拆细到成分级建模、哪些按 Conceptual Contours 作为不可再分的 Whole Value 打包（如日常食饮是否必须细化到每种食材原料还是按完整品类结算），直接决定内容制作量与模拟复杂度，需**「产品拍板」**。

---

## Chapter Ten. Supple Design [Part 2, PDF pp. 249–262]

### 1. 本章具体在讲什么

本章 Part 2（PDF pp. 249–262）把前半段的柔性设计模式推向实战落地与系统级整合，回答三个问题：**组合规约如何兼顾性能与克制？规约之间如何做严苛度比较？面对庞大遗留系统从哪切入，才能把全章模式融会贯通？**

全段分为三个递进板块：
1. **组合规约的实现权衡与替代方案（PDF pp. 249–250）**：强调“模型忠实而实现多变”以及 YAGNI 克制（只用 `AND` 就别硬做全套）；通过 Evans 亲历的对象数据库性能灾难案例，展示如何用“栈/数组 + 享元算子（Flyweight）”替代海量细粒度组合对象。
2. **Subsumption（规约包含/蕴涵关系，PDF pp. 250–253）**：面对化学品监管条例收紧、需找出“所有要求变严的化学品（含当前无库存者）”的难题，引入 `subsumes(Specification)` 运算并映射到逻辑蕴涵（`A → B`）；给出两个实用特例（参数化阈值比较、仅含 `AND` 的叶子集合超集判定），明确划出加入 `OR`/`NOT` 后的复杂度红线，并以“苏格拉底三段论”边栏收尾。
3. **Angles of Attack（进攻切入角）与综合大案例 Shares Math（PDF pp. 254–262）**：提出两大攻坚策略——**切出子域逐个击破（Carve Off Subdomains）**与**借用成熟形式体系（Draw on Established Formalisms，尤其是特化算术）**；随后以第 8 章银团贷款（Syndicated Loan）本金按份额分配为蓝本，完整演示 5 步演进：从混合读写的大方法 → 分离命令与查询 → 抽出局部实体 `SharePie` → 跃迁为不可变值对象并引入运算闭包（`plus`/`minus`/`prorated`）→ 形成“Shares Math（份额算术）”，让 `Loan`、`Facility` 与偏差分析代码蜕变为几行可读的声明式业务定义。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **忠实模型与灵活实现分离；克制不造无用功能（YAGNI）** `[PDF p. 249]`
   - 原话：*"The important thing is a model that captures the key concepts of the domain, along with animplementation [原文缺空格] that is faithful to that model. That leaves a lot of room to solve performance problems."*
   - **实用克制原则**：全套 `AND`/`OR`/`NOT` 很多时候根本用不上；**`AND` 的使用频率远高于其他算子且实现复杂度低得多**——*"Don't be afraid to implement only AND, if that is all you need."* 回顾第 2 章 p. 30 对话，团队前期甚至连 `isSatisfiedBy` 都没实现，只要概念不混浊，后续随时容易补加。
2. **细粒度对象爆炸的性能教训与权衡意识** `[PDF pp. 249–250]`
   - Evans 自曝真实踩坑：在给每个对象都分配 OID 并追踪的对象数据库（object database）项目中，套用复杂版细粒度 Composite Specification 导致**数百万个微小对象拖垮内存与性能**。
   - 结论：同一模式与模型可以对应截然不同的底层实现（如享元栈解释器），必须按当前环境权衡利弊（低对象数、高内存效率 vs. 需要更资深开发者）。
3. **Subsumption（包含/蕴涵）的本质与实用边界** `[PDF pp. 250–253]`
   - 定义：若任何满足新规约的候选者必然满足旧规约，则称新规约 **subsumes** 旧规约，等价于谓词逻辑的**逻辑蕴涵（logical implication）**（注：PDF pp. 251–252 文本提取时将蕴涵箭头 `→`/`⇒` 丢失为空白，原意分别为 `A → B`、`New Spec → Old Spec`、`A AND B → A`、`A AND B AND C → A AND B`）。
   - **复杂度止损线** `[PDF p. 252]`：通用逻辑蕴涵证明极其困难；在参数化阈值特例或**仅含 `AND` 的组合规约**下证明非常简单（超集判定），但一旦混入 `OR` 与 `NOT`，证明就会剧烈复杂化。多数情况下必须果断二选一：**要么放弃 `OR`/`NOT`，要么放弃 `subsumes`**。
4. **攻坚庞大系统的两大“进攻切入角（Angles of Attack）”** `[PDF p. 254]`
   - **切入角一：Carve Off Subdomains（切出子域）**——绝不能盯着庞大系统空喊“让它变柔性”，要一点点啃：把可看作特化数学或复杂状态校验的部分剥离出来精雕细琢；新模块干净的同时，留下的部分也变小、变清晰且能写成声明式风格。*"It is more useful to make a big impact on one area, making a part of the design really supple, than to spread your efforts thin."*（集中兵力打穿一点，远胜于平均用力撒胡椒面；呼应第 15 章）。
   - **切入角二：Draw on Established Formalisms, When You Can（尽可能借用成熟形式体系）**——从零发明严谨概念体系可遇不可求，应优先借用历经百年提炼的体系（如会计学，以及作者最推崇的**数学/特化算术**）。特化算术规则清晰、易组合、人人都懂，既免去“从头发明”的高风险，也免去“每个新人重新学习一套私有协议”的培训成本（p. 261–262）。
5. **动手实现引发“洞察级联（Cascade of Insights）”** `[PDF pp. 258–259]`
   - 原话：*"Often, the hands-on experience of implementing a new design will trigger a new insight into the model itself."*（正是把 `SharePie` 当作局部实体落地编码的手感，才暴露出它与 `Loan` 耦合过紧，触发将其转为不可变值对象并赋予运算闭包的突破）。
   - **命名细微处传达无副作用**：将 `prorate()` 改名为过去分词 **`prorated()`**，一眼强调其不修改自身状态。
6. **柔性设计使“分析型衍生功能”近乎零成本涌现** `[PDF p. 261]`
   - 在无副作用值对象出现之前，计算方法因夹带状态修改，只能在真正执行资金分配时调用；改为无副作用闭包的 `SharePie` 后，可以随时自由组合用于中间推导与分析（如 3 行代码算出各放贷人实际持仓与原始协议的偏差）。
7. **柔性设计的四大核心特征总结与战略价值** `[PDF pp. 261–262]`
   - （1）复杂逻辑封装进带无副作用函数的特化值对象；
   - （2）修改状态的操作极简且由断言清晰刻画；
   - （3）模型概念解耦，操作缠绕极少类型（运算闭包 + 近乎独立类，如 `SharePie` 仅紧耦合 `Share`）；
   - （4）借用熟悉的形式体系，并严格保持与算术规则一致，绝不误导读者。
   - 战略价值：柔性设计虽取决于精细的设计与编码决策，却直接服务于第 15 章提炼核心域（Core Domain），让大型复杂项目变得可控。

---

### 3. 书里给的具体做法、步骤与案例

1. **案例一：享元栈编码替代细粒度组合规约** `[PDF pp. 249–250]`
   - 做法：不再为每个 `and`/`or`/`not` 节点新建持久对象，而是把组合规约编码成字符串或数组栈结构，算子采用 **Flyweight（享元）** 单例（如 `AndSpecificationOperator`、`NotSpecificationOperator`），叶子节点为特征标识（`Armored`、`Ventilated`）。
   - 求值步骤：测试候选者时逐项弹出栈顶元素并递归解释求值，得到 `and(not(armored), not(ventilated))`（即“廉价容器”规约）。
2. **案例二：化学品监管收紧的 Subsumption 判定与苏格拉底示例** `[PDF pp. 250–253]`
   - 业务痛点（Figure 10.15）：仅对库存现有货桶跑新规约校验，会漏掉当前零库存或碰巧已装入更严容器的化学品；需要直接比较新旧两条规约。
   - 实现 1（参数化规约，pp. 251–252）：`MinimumAgeSpecification(threshold)` 的 `subsumes(other)` 只需返回 `threshold >= other.getThreshold()`；JUnit 验证 `votingAge(18).subsumes(drivingAge(16))` 为真。
   - 实现 2（仅含 `AND` 的组合规约，p. 252）：`CompositeSpecification` 收集所有被 `AND` 串联的叶子规约 `leafSpecifications()`，`subsumes(other)` 只需判断自身叶子集是否为 `other` 叶子集的**超集**。
   - 哲学类比边栏（p. 253，*Socrates on SPECIFICATIONS*）：`assert manSpec.subsumes(mortalSpec);` + `assert manSpec.isSatisfiedBy(socrates);` ⇒ `assert mortalSpec.isSatisfiedBy(socrates);`。
3. **综合大案例：银团贷款“Shares Math（份额算术）”五步演进** `[PDF pp. 254–262]`
   - **Step 1：初始混杂实现**（pp. 255–256，Figure 10.16）：`Loan` 直接持有 `Map shares`，`distributePrincipalPayment(double)` 一边循环算每位放贷人的还款份额，一边原地覆写 `loanShares` 并返回 `paymentShares`。
   - **Step 2：命令与查询分离**（pp. 256–257，Figure 10.17）：拆成纯函数 `calculatePrincipalPaymentShares(double)` 与无返回值命令 `applyPrincipalPaymentShares(Map)`。但新增 `applyDrawdown()`、`calculateFeePaymentShares()` 时，低层 `Map` 遍历循环开始成倍复制。
   - **Step 3：挖出隐含概念 `SharePie`**（pp. 257–258，Figures 10.18–10.19）：发现规则针对的不是单个被动 `Share`，而是构成整体的“份额饼图（`SharePie`）”。先将其建模为 `Loan` 聚合内的局部实体（带可变方法 `decrease(Map)` 与查询 `prorated(double)`），使 `Loan` 代码变薄（注：p. 258 原文在讨论 `Loan` 简化时顺笔写了一句 "centralized in a VALUE OBJECT"，随即在下一小节才正式把它从 Entity 转为 Value Object，属原文行文小疏漏）。
   - **Step 4：跃迁为不可变值对象 + 运算闭包 + 显式断言**（pp. 258–260，Figure 10.20）：放弃可变 `increase`/`decrease`，定义 `SharePie` 四大无副作用方法并逐一附带断言：
     - `getAmount()`（整体等于各部分之和）；
     - `minus(SharePie)`（两饼之差等于各持有者份额之差，闭合）；
     - `plus(SharePie)`（两饼之和等于各持有者份额之和，闭合）；
     - `prorated(double)`（金额按各股东占比等比例切分，半闭合）。
   - **Step 5：声明式业务表达与衍生分析能力**（pp. 260–262）：
     - `Loan.applyPrincipalPayment(SharePie)` 缩为一行 `setShares(shares.minus(paymentShares));`；
     - `Facility.calculateDrawdownDefaultDistribution(double)` 缩为 `return shares.prorated(drawdownAmount);`；
     - `Loan.applyDrawdown(SharePie)` 缩为 `setShares(shares.plus(drawdownShares));`；
     - 新增“计算各放贷人持仓与原始协议偏差”仅需 3 行：`originalAgreement = aFacility.getShares().prorated(aLoan.getAmount());` → `actual = aLoan.getShares();` → `deviation = actual.minus(originalAgreement);`。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
- **集中火力切穿单个核心子域，停止撒胡椒面**：呼应“Carve Off Subdomains”原则——把有限精力集中到让白石镇+5 村先“真实好玩、不渴死、不卡顿”的少数核心子域（经济结算、身体生存循环、基础行动流），把这些子域打磨成声明式易调用的原语，而不是同时维护几十个无人调用的边角模块。
- **性能灾难预警：模型忠实，但底层绝不放任百万级细粒度对象爆炸**：Evans 在对象数据库上被数百万个小 Specification 对象拖垮的教训，与《无限原野》`feat/s2-n1` 推进 754 人耗 10.5s/天、以及未来扩展到九省 31 郡百万级人口的目标高度同构。必须坚持“概念层清晰，存储/运行层紧凑”——用冻结数组/句柄编码、Flyweight 规则实例与 `rules/sim/sim-tiers.mjs` 分层降载来保性能。
- **克制原则（只做 `AND` 就不做多余算子）**：清理 `server-plugin/rules/` 中无人调用的“为未来预留”的泛型扩展与桩代码，一切先服务于真实可玩垂直切片。
- **借用成熟数学形式体系消除硬编码**：正如 `Shares Math` 靠 4 个算术原语覆盖还款、提款、偏差分析等一类金融动作，本项目应将散落在各规则里的加权分配、时间周期、空间距离等提炼为无副作用微算术原语，以原语层覆盖一整类业务，从根上践行亮圳“不准硬编码”红线。

#### 可复用
- **`SharePie` 份额算术原语可直接复用于钱物/税赋/权益分配**：在 `server-plugin/rules/economy/`（`endow.mjs`、`valuation.mjs`）、`rules/polity/`、`rules/social/holdings.mjs` 中涉及税粮摊派、合股分红、产出分配、遗产/封地份额的场景，可直接抽象类似 `SharePie` 的不可变纯函数集合（`plus`、`minus`、`prorated`），底层挂接 `server-plugin/kernel/det-math.mjs` 定点数，使外层业务规则像声明式定义一样简短透明。
- **轻量级 `Subsumption` 特例（阈值 / `AND` 超集）**：在判定修仙境界门槛、权限等级覆盖或由纯 `AND` 构成的装备/任务前置资格是否“严于”另一组条件时，可直接复用单调阈值比较或叶子超集判断。

#### 不适用/需警惕及理由
- **绝不照搬浮点 `double` 切分，必须守住定点守恒与确定性**：书里 `SharePie.prorated` 使用 `double` 浮点，而《无限原野》要求双分录钱物守恒与 `saveDigest` 逐字节确定性重放（`kernel/det-math.mjs` 为 BigInt 定点向零截断）。按比例分配必然产生截断余数，必须把“余数守恒分配策略”内建到分摊原语中，否则账本必不平。
- **不适用通用 `OR`/`NOT` + `Subsumption` 蕴涵证明**：切忌在 `kernel/rx.mjs` 或规则加载器里引入复杂逻辑证明器去静态校验数据表规则冲突，既过度工程又容易滑向新增门禁/审查层的红线。
- **「产品拍板」边界**：当按份额分配（如分税、分红、分战利品）因最小货币/计量单位不可整除而产生余数时，余数按“归主导者/归最大份额者/按确定性序列轮分/留存公账”哪一种世界内规则处理，属于经济体验设计，需**「产品拍板」**。

---

## Chapter Eleven. Applying Analysis Patterns [PDF pp. 263–274]

### 1. 本章具体在讲什么

第 11 章（PDF pp. 263–274）回答的问题是：**深度模型和柔性设计试错成本极高，如何借用前人沉淀的分析模式（Analysis Patterns，特别是 Martin Fowler 1997 的著作），站在巨人肩膀上起跑，同时又不沦为脱离实现、生搬硬套的纸上谈兵？**

全章以极强的实战对话感展开，共四部分：
1. **引言：什么是分析模式及其定位（PDF pp. 263–264）**：区分分析模式与第 2 部分构建块/第 10 章柔性设计模式——分析模式更偏高层与特定业务领域；引用 Fowler 的定义与运行时配置过账规则的维护考量，强调好的分析模式**融合模型洞察与实现/运维后果**，避免重新撕开“分析与设计的致命鸿沟”。
2. **实战案例一：用账户模型重构计息应用（Earning Interest with Accounts，PDF pp. 265–269）**：先简述 Fowler《库存与会计》章的**基础账户模型（Account/Entry）**与**复式记账交易模型（Transaction）**；再通过两位开发者与领域专家的真实碰撞对话，展示如何从生搬 `Transaction` 的死胡同退回、捕捉领域专家口中的核心术语 **`accruals`（应计项）**、保留专家钟爱的 `Account` 视图，最终落地为“无 Transaction 的账户模型”，并坦承面对关系型数据库可读性规范与 ORM 限制所做的实用妥协（分表派生具体子类）。
3. **实战案例二：洞察夜间批处理中的隐式领域逻辑（Insight into the Nightly Batch，PDF pp. 270–273）**：新模型带来的清晰度，反过来照亮了过去被当成“纯过程式脚本垃圾桶”的夜间批处理程序。引入 Fowler 的**过账规则（Posting Rules）**与**三种触发模式（Eager / Account-based / Posting-Rule-based）**，通过两位开发者讨论，选定 Posting-Rule-based 触发、果断砍掉用不上的 `Method` 计算对象、聚焦目标账簿路由（按收入类型 + 资产类别），把复杂逻辑从批处理脚本收回领域层，同时诚实记录“暂由 `Asset` 经由 `Singleton` 查找规则”的阶段性权衡。
4. **总结：分析模式是供汲取的知识，而非现成框架（Analysis Patterns Are Knowledge to Draw On，PDF p. 274）**：阐明分析模式的核心价值（调查线索、凝练词汇、预警下游实现后果）、提出**不篡改成熟模式术语核心含义**的铁律，并辨析分析模式与代码框架复用的本质差异。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **分析模式是高起点，绝非开箱即用的现成方案** `[PDF p. 263]`
   - 原话：*"They let us cut through expensive trial and error to start with a model that is already expressive and implementable and addresses subtleties that might be costly to learn. From that starting point, we refactor and experiment. These are not outofthe-box [原文缺空格] solutions."*
   - 引 Martin Fowler (1997, p. 8) 定义：分析模式是代表业务建模中常见构造的一组概念，可能专属于单一领域，也可能跨越多个领域。
2. **警惕“分析与设计的致命鸿沟”** `[PDF p. 263]`
   - “分析模式”这个名字容易让人误以为只谈概念不管落地；实际上优秀的分析模式包含大量实现讨论与长期运维视野（引 Fowler 1997, p. 151：新增会计实务时只需在运行中创建新的 `Posting Rule` 实例网络，无需重编译重建，极少需要新增子类）。
   - 红旗警示：脱离设计方向与实现后果空谈模型概念，会重新撕开与模型驱动设计水火不容的 **"deadly divide between analysis and design"**。
3. **基础账户模型与复式记账守恒的适用边界** `[PDF pp. 265–266]`
   - **基础账户模型（Account/Entry）**：增减价值全靠插入正/负 `Entry`，**永不删除条目**以保留完整历史；余额（balance）是全部条目的汇总效果，按需计算还是缓存完全封装在 `Account` 接口之后。
   - **守恒原则（Double-Entry Bookkeeping）**：钱不会凭空出现也不会无痕消失，只能从一个账户流向另一个账户（每笔贷方必有对应借方）。
   - **重要边界警示** `[PDF p. 266]`：*"Of course, like other conservation principles, it applies only to a closed system, one that includes all sources and sinks. Many simple applications do not require this rigor."*（守恒定律只对包含全部源与汇的封闭系统成立；许多简单应用并不需要这种严苛度）。
4. **面对现实约束做出“清醒计算的妥协”，而不丢掉 MDD 方向** `[PDF pp. 268–269, 273]`
   - 例 1 中为满足关系表人工可读标准与 ORM 限制被迫拆出 `Fee Payment`、`Interest Payment` 具体子类；例 2 中为避免每次批处理实例化都要跨对象协作，暂让 `Asset` 通过 `Singleton` 查找 `Posting Rule` 而非直接关联 `Account`。
   - 原话 `[PDF p. 269]`：*"We have to make calculated compromises and then move on without letting it throw us off our MODEL-DRIVEN DESIGN."*
5. **分析模式能照亮“被扫到过程脚本地毯下”的领域盲点** `[PDF pp. 269, 271]`
   - 许多起初简单、后来机械膨胀的程序模块（如夜间批处理脚本），常被误认为只是繁琐的应用过程代码，实则藏着日益复杂的隐式领域逻辑；主模型理顺后，这些盲点更容易暴露出来。
6. **触发时机词汇进入统一语言，与模型对象本身同等重要** `[PDF pp. 270–271]`
   - 依赖更新中最棘手的是**更新的时机与控制**。Fowler 给出三种触发模式（注：PDF pp. 270–271 跨页处编号排版出错，出现 `1. 2. 3.` 后紧接 `2. 3.`）：
     1. **Eager firing（急切触发）**：插入 Entry 立刻触发规则更新——最直观，但通常最不实用；
     2. **Account-based firing（基于账户触发）**：延迟处理，收到指令后由 Account 触发规则处理自上次触发以来的全部新 Entry；
     3. **Posting-Rule-based firing（基于过账规则触发）**：由外部代理指令 Posting Rule 触发，规则自行查询输入账户自上次触发后的新 Entry。
   - 核心观点 `[PDF p. 271]`：*"The addition of the three firing modes to the UBIQUITOUS LANGUAGE is as important to the success of the pattern as the model object definitions themselves."*（清晰词汇消除歧义，把决策直接导向明确选项）。
7. **借用成熟模式术语的铁律：保概念原义，若偏离则改名** `[PDF p. 274]`
   - 原话：*"When you use a term from a well-known analysis pattern, take care to keep the basic concept it designates intact, however much the superficial form might change... If your model definitions change through the natural evolution of the model, take the trouble to change the names too."*
   - 两大理由：（1）模式里浓缩了避坑智慧；（2）借用广为人知或解释清晰的术语能极大增强统一语言威力。
8. **分析模式 vs. 框架/组件复用的本质区别** `[PDF p. 274]`
   - 真正最有价值的分析模式不仅给类图，更记录**选择背后的理由及下游后果**。
   - 本质区别：*"A model, even a generalized framework, is a complete working whole, while an analysis is a kit of model fragments."*（通用框架是一个完整可运行的整体，而分析模式是一套**模型片段工具箱**，聚焦最关键、最难的决策，照亮备选方案并提前预警高昂的下游后果）。

---

### 3. 书里给的具体做法、步骤与案例

1. **案例一：贷款计息应用的账户模型改造（Earning Interest with Accounts）** `[PDF pp. 265–269]`
   - **现状（Figure 11.1）**：系统计算利息/费用并跟踪还款，夜间批处理把数字及目标账簿名传给遗留会计系统；能跑但难用、难改、不表意。
   - **步骤 1（研读模式 & 起草方案，pp. 265–266）**：Dev 1 读 Fowler 第 6 章（Figures 11.2–11.3），与写批处理的 Dev 2 联手画草案（Figure 11.4），试图同时引入 `Account`、`Entry` 与 `Transaction`（想用 `Transaction` 把一笔应计利息和对应还款绑在一起）。
   - **步骤 2（拉领域专家做知识消化，pp. 267–268）**：
     - 纠错 1：Dev 2 反思 `Transaction` 被误用——标准语义是**跨账户**同时转账，而非同一账户里相隔数日的两笔抵消记录；专家证实还款灵活，并非一笔应计对应一笔还款。
     - 词汇捕获：Dev 1 敏锐抓住专家反复说的 **`accruals`**（权责发生制下“应计项”），明确定义并纳入统一语言。
     - 方案迭代：先画去掉 `Account` 和 `Transaction` 的版本（Figure 11.5），专家抗议“我还盼着在 `Account` 里统一看到应计、还款和余额呢！”→ 立刻调整为**保留 `Account`/`Entry`、去掉 `Transaction`** 的方案（Figure 11.6），三方拍板。
   - **步骤 3（落地编码与现实妥协，pp. 268–269，Figure 11.7）**：编码中把 `Entry` 细分为 `Payment` 与 `Accrual`；因关系库分表规范与 ORM 限制，务实妥协拆出 `Fee Payment`、`Interest Payment` 等具体子类。最终复杂逻辑全入无副作用函数，剩余命令极简且配断言，测试可读性大增。
2. **案例二：把夜间批处理脚本改造为领域过账规则模型（Insight into the Nightly Batch）** `[PDF pp. 270–273]`
   - **痛点**：夜间批处理长期充当隐藏领域逻辑的“地毯”，逻辑越来越乱；Dev 2 先前已把遗留会计系统 API 包成了 `Posting Service`（作为 Facade 呈现为带意图揭示接口的 Service）。
   - **步骤 1（对照 Posting Rules 起草并校准，pp. 270–272，Figures 11.8–11.9）**：
     - 选定触发模式：Eager 无法处理白天录入的还款且会把利息计算绑死到批处理；最终选定 **Posting-Rule-based firing**（批处理保持控制权、避免反向依赖）。
     - 删减误用元素：Dev 1 指出 Fowler 里的 `Method` 是用来按公式算衍生金额（如 20% 预扣税），而本项目永远全额过账，真正复杂的业务逻辑是根据“收入类型（费用/利息）+ 资产类别（asset class）”**选定目标账簿（Ledger）**。于是直接砍掉 `Method`，让 `Posting Rule` 专司按账户属性选账簿。
   - **步骤 2（重构与务实折中，pp. 272–273，Figures 11.10–11.11）**：
     - 批处理脚本大幅瘦身：仅遍历 `Asset`，发送几条自解释消息，提交数据库事务；复杂选择逻辑全部升格进领域对象模型。
     - 折中记录：未把 `Posting Rule` 直接挂在 `Account` 上（因每次批处理从库重建对象都需向 `Asset` 问清账户性质），而是暂由 `Asset` 经由 `Singleton` 查找两条对应规则并传入 `Account`；同时明确记下理想形态留待后续更深洞察重构。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
- **把 35 卷先期设计与外部模式当作“模型片段工具箱”，敢删敢改**：正如案例 1 砍掉 `Transaction`、案例 2 砍掉 `Method`，《无限原野》现有的 35 卷先期设计文档（5.4 万行）不应被当成一字不可改的教条。在真实游玩和代码实现中发现概念冗余或水土不服时，应做清醒的裁剪与务实妥协，只要不背离核心产品原则与模型驱动方向即可。
- **审视双分录守恒的“封闭系统（sources and sinks）”边界**：Evans 强调双分录守恒只适用于包含全部源与汇的封闭系统。对照本项目 `server-plugin/rules/economy/ledger.mjs` 与“60+ 种食饮缺 `material` 导致全城渴死”的故障，必须确保自然产出（水井、农田、采集等源）与生理消耗/损耗（汇）和账本在同一套封闭规则口径下接通，而不是账本自己守恒、现实物资链路却断裂。
- **把藏在“每日世界推进大循环”里的隐式领域逻辑抽回清晰的触发模型**：本项目推进 754 人曾耗 10.5s/天，本质上类似书里把一切都堆进“夜间批处理地毯”的问题——没有按触发时机把急切交互、延迟个体补算与宏观周期规则清晰分层。
- **守护跨会话统一术语，防止多 AI 换班语义漂移**：遵循 p. 274 铁律，项目里借用了会计、地理、社会等成熟术语（如 `ledger`、`holdings`、`sim-tiers`、`endow`）的地方，必须保持概念内核一致；一旦规则演进改变了含义，务必同步更名并清理旧注释，防止后续接班的 AI 望文生义写歪实现。

#### 可复用
- **直接复用 Posting Rules 的三种触发模式词汇，打通 `sim-tiers.mjs` 与 `scheduler.mjs`**：
  - **Eager firing（急切触发）**：仅用于当前玩家在场/近景交互的动作结算（`server-plugin/rules/act/`），保证实时因果反馈；
  - **Account-based firing（基于实体/聚落的延迟补算）**：复用于 `server-plugin/rules/sim/sim-tiers.mjs` 中离场/远景 NPC 与聚落——平时不逐日逐人跑全量细节循环，仅记录时间差或重大宏观事件，待玩家靠近、交互或切换视野时再由目标实体/聚落一次性按增量补算，是支撑从 754 人迈向九省 31 郡百万级人口的关键机制；
  - **Posting-Rule-based firing（基于规则的定期批触发）**：复用于跨聚落宏观调度（如 `rules/time_env/season.mjs` 换季、`rules/economy/price.mjs` 市场重估、`rules/polity/` 征税），由 `kernel/scheduler.mjs` 统一按期触发。
- **复用 `Posting Service`（Facade + 意图揭示服务）模式隔离可选 LLM 层**：将可选的 LLM 理解/叙述层与核心规则引擎（`server-plugin/index.mjs`）彻底隔开，确保 LLM 只能提议与叙述、引擎保持唯一真相且离线可完整游玩。

#### 不适用/需警惕及理由
- **不适用把“永不删除 Entry 的全量金融账本”原样套用到百万级人口日常代谢**：金融审计要求永不删除每笔 Entry，但《无限原野》需面向百万级人口长程演化；若对每个 NPC 每天的饮水、进食、微小位移都永久保存不可删 `Entry` 而不做周期汇总与快照折叠，内存、存档体积与 `saveDigest` 校验都会彻底失控。
- **不适用案例 2 中的 `Singleton` 规则查找写法**：模块级可变单例会破坏多存档槽位隔离（`saveSlot` / `loadSlot`）与并发测试确定性；本项目应继续通过显式加载与挂载上下文（`server-plugin/rules/load/registry.mjs`、`mount.mjs`）传递规则表，不引入隐式全局单例。
- **警惕借“引入分析模式”新增文档体系或术语审查门禁**：分析模式用于解决真实编码与性能痛点（如接通 `sim-tiers.mjs`、理顺经济/生存闭合），严守亮圳“只许删和修，不新增门禁或审查层”的硬规矩，不新增审查脚本，不干扰 `SLIM-1B`。
- **「产品拍板」边界**：哪些游戏内因果流水需要**永久保留逐笔可追溯 Entry**（如重大财物易手、命案、恩怨契约，支撑玩家侦查追因），哪些日常微额消费与生理代谢可以**按周期折叠为余额/汇总快照**以换取百万级人口存档可控，需**「产品拍板」**。

---

<!-- unit:u06 pages:275-322 -->

# 《Domain-Driven Design》逐页精读笔记 —— 单元 u06（PDF pp.275–322）

> **版本与文本勘误说明**：本单元覆盖 Addison-Wesley 2003 第 1 版（Team LiB 电子版文本）**PDF pp.275–322**，包含：
> - **Chapter Twelve. Relating Design Patterns to the Model**（PDF pp.275–285）
> - **Chapter Thirteen. Refactoring Toward Deeper Insight**（PDF pp.286–292）
> - **Part IV: Strategic Design（战略设计导言）**（PDF pp.293–294，原文紧接在 Ch.13 之后）
> - **Chapter Fourteen. Maintaining Model Integrity [Part 1]**（PDF pp.295–322，第 322 页句末截断于 `"This assumption is"`，余下内容属 Part 2）
>
> **页码与提取残缺如实记录**：
> 1. 原文提取稿仅提供 PDF 页码（`PDF_PAGE xxx / 446`），未保留纸质版印刷页码，故全文严格标注 `[PDF p.xxx]`，不编造印刷页码。
> 2. 书中的 UML/示意图（Figures 12.1–12.9、14.1–14.7）在纯文本提取中仅保留图注，不含图形；其中 **PDF p.297** 仅为 Figure 14.1 的图片页（文本提取为空白 `[ Team LiB ]`）。
> 3. 文本中的原始排版/提取瑕疵：PDF p.305 原文拼写 `situaions`（应为 `situations`）；PDF pp.307–308 的映射箭头符号在文本提取中丢失为换行；PDF p.309 代码第 3 行末尾多出一个提取字符 `]`（`new Booking_TransportNetwork_Translator();]`）；PDF p.322 末尾截断于 `"This assumption is"`。

---

## Chapter Twelve. Relating Design Patterns to the Model（PDF pp.275–285）

### 1. 本章具体在讲什么

本章承接前面关于领域模型模式与柔性设计的讨论，专门澄清一个长期令开发者困惑的问题：**经典软件工程里的"技术设计模式"（如 GoF《Design Patterns》）与 DDD 的"领域模式"到底是什么关系？哪些可以拿来做领域建模，怎么拿，哪些不能？**

全章脉络清晰，分为四个部分：
1. **引言：设计模式与领域模式的双重身份**（PDF p.275）：先引用 GoF 对设计模式的经典界定，再提出核心视角转换——技术设计模式中有一部分对应着跨领域反复浮现的深层概念，在 DDD 中必须**同时在两个层面审视它们**：代码层是技术设计模式，模型层是概念模式。
2. **Strategy（又名 Policy）作为领域模式**（PDF pp.276–278）：展示如何把领域流程中"多变但有业务含义的规则/政策"从稳定主流程中分离出来，并以航运"寻路策略（Route-Finding Policies）"为例展示接口演化、领域语言表达、性能妥协说明及 GoF 实现代价（如无状态共享策略对象）。
3. **Composite 作为领域模式**（PDF pp.279–284）：讨论嵌套的"部分-整体"层次结构，强调真正能用 Composite 的前提是**概念同构**与**操作对称性**；并以"由子路线构成的货运路线（Shipment Routes Made of Routes）"为例，完整演示从"扁平航段数组"→"按业务五段细化导致代码变复杂"→"Composite 统一抽象"的建模演进，最后明确警告"只在需要时才引入模式"。
4. **反例剖析：为什么 Flyweight 不是领域模式（Why Not FLYWEIGHT?）**（PDF p.285）：回应第 5 章提到过的享元模式，划出"纯技术实现优化"与"模型+实现双重对应的领域模式"之间的清晰界线，并拒绝开列僵化的"可用模式白名单"。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **设计模式本身的抽象层级界定** `[PDF p.275]`：
   - 引用 GoF（Gamma et al. 1995, p.3）：*"One person's pattern can be another person's primitive building block... The design patterns in this book are descriptions of communicating objects and classes that are customized to solve a general design problem in a particular context."*
   - 含义：设计模式既不是链表/哈希表这类可直接原样复用的基础数据结构，也不是覆盖整个应用或子系统的复杂领域专用方案，而是针对特定上下文中通用设计问题的对象通信描述。
2. **将设计模式用于 DDD 必须"双重审视"** `[PDF p.275]`：
   - *"To make use of such patterns in domain-driven design, we have to look at the patterns on two levels simultaneously. On one level, they are technical design patterns in the code. On the other level, they are conceptual patterns in the model."*
   - 只有一部分设计模式能作为领域模式，而且使用时需要**转变侧重点**（shift in emphasis）。
3. **Strategy（Policy）在技术视角与领域视角的本质差异** `[PDF p.276]`：
   - 痛点：领域流程常有多种合法做法，把"选择哪种做法的复杂度"与"多个做法本身的复杂度"混在一起，会掩盖行为选项、让主流程笨拙混乱。
   - 处方（Therefore）：*"Factor the varying part of a process into a separate 'strategy' object in the model. Factor apart a rule and the behavior it governs."*（把流程中变化的部分拆成独立的策略对象，将规则与其支配的行为分离。）
   - 侧重点差异：*"Whereas the conventional view of STRATEGY as a design pattern focuses on the ability to substitute different algorithms, its use as a domain pattern focuses on its ability to express a concept, usually a process or a policy rule."*（技术视角看重算法可替换，领域视角看重显式表达"流程"或"业务政策/规则"这一概念。）
4. **引入技术设计模式时，其原有工程权衡与实现经验全部继承** `[PDF p.278]`：
   - 客户端必须知晓不同 Strategy 的存在——这**既是实现后果也是建模关注点**；
   - 对象数量增加是纯实现关注点，可通过将 Strategy 实现为可被上下文共享的**无状态对象（stateless objects）**来降低开销。
   - 领域动机是"新增的一层意义"，并不废除 GoF 已沉淀的实现技巧。
5. **概念清晰但可能低效的原型策略，允许以后保留接口换实现** `[PDF p.278]`：
   - 寻路服务逐段评估 `Leg` 的方式概念直观、适合原型，但真实运行可能性能不可接受；作者明确预告第 14 章会保持相同领域接口而彻底更换底层实现（引出双 Bounded Context）。
6. **使用 Composite 前的头号概念校验** `[PDF p.279]`：
   - 不是只要能递归遍历关联对象就该用 Composite；必须先追问：*"is there a true whole-part hierarchy? Have you found an abstraction under which all the parts truly are the same conceptual type?"*（是否存在真正的部分-整体层次？是否找到了让所有部分在概念上确实属于同一类型的抽象？）
7. **Composite 的真正威力在于"操作层的严格对称性"** `[PDF pp.279–280]`：
   - 结构层嵌套显而易见，但设计师往往止步于结构层而未打磨操作层。
   - *"The COMPOSITE offers the same behavior at every structural level, and meaningful questions can be asked of small or large parts that transparently reflect their makeup. That rigorous symmetry is the key to the power of the pattern."*（在每个结构层级都提供相同行为，对大块和小块都能透明地提出有意义的业务问题——这种严格对称性才是威力所在。）
8. **模型不止是静态类图** `[PDF p.283]`：
   - *"But the model is more than a static class diagram."* 引入 Composite 后，静态类图不再像细化类图那样直白展示"门到门段（door legs）"与其他子段如何拼装，但拼装规则可以通过实例图（Figure 12.9）和大大简化的代码更清楚地传达。
9. **反过度设计警告：只在真正需要时才套用设计模式** `[PDF p.284]`：
   - *"Of course, we don't yet need such options. And before we needed those route segments and distinct door legs, we were doing just fine without COMPOSITE. A design pattern should be applied only when it is needed."*（在我们尚未需要分段和区分门到门段之前，不用 Composite 同样活得很好；不能为了"以后也许有用的任意嵌套/拼接能力"提前套模式。）
10. **Flyweight 不是领域模式——判断某模式能否作领域模式的唯一标准** `[PDF p.285]`：
    - Flyweight（如第 5 章房屋平面图中的电源插座）**仅是值对象（VALUE OBJECTS）的纯技术实现优化选项，绝不适用于实体（ENTITIES）**，在领域模型中没有任何对应概念。
    - 对比 Composite：概念对象由概念对象构成，同时作用于模型与实现，这才是领域模式的本质特征。
    - 拒绝列死清单（即使作者目前想不到 Interpreter 作领域模式的例子，也不断言世上不存在匹配它的领域）：*"The only requirement is that the pattern should say something about the conceptual domain, not just be a technical solution to a technical problem."*（唯一要求是该模式能表达概念领域的某些本质，而不仅仅是技术问题的技术解。）

---

### 3. 书里给的具体做法、步骤与案例

#### 案例一：航运寻路政策（Route-Finding Policies，Strategy / Policy）`[PDF pp.277–278]`
- **反例（Figure 12.1）**：`Routing Service` 接收 `Route Specification` 和选项参数（最快 / 最便宜）生成 `Itinerary`。表面看似简洁，但寻路代码内部处处充斥"最快 vs 最便宜"的条件分支；一旦新增复杂权衡（如速度与成本折中、优先预订本公司自营船只而非转包外司承运），判断逻辑会渗透进服务内部、撑爆接口。
- **正例与改造步骤（Figure 12.2）**：
  1. 将单航段（`Leg`）的评估规则抽离为独立的策略对象 `Leg Magnitude Policy`（把航段的特定属性或派生属性浓缩为一个可比较的单一数值 magnitude）；
  2. 将所选 Policy 作为参数传入 `Routing Service`；
  3. `Routing Service` 内部消除所有条件分支，以完全统一、无条件的方式寻找令所有 `Leg` 的总 magnitude 最小的航段序列；
  4. 形成一句清晰可交流的统一语言陈述：*"The Routing Service chooses an Itinerary with a minimum total magnitude of the Legs based on the chosen STRATEGY."*
  5. 若策略实例过多影响内存，把策略实现为无状态共享对象；若单步遍历性能不足，则保留该无条件接口、在后台替换为高效算法（见第 14 章）。

#### 案例二：由子路线构成的货运路线（Shipment Routes Made of Routes，Composite）`[PDF pp.280–284]`
- **背景**：完整海陆联运路线极复杂——卡车运到铁路站 → 铁路运到港口 → 装船运到另一港口 → 可能换船中转 → 目的端地面配送（Figure 12.3）。
- **三阶段演进**：
  1. **初始扁平模型（Figures 12.4–12.5）**：开发者以为路线是一串无差别的 `Leg` 列表，足以按订单生成分步作业计划。
  2. **需求细化后的僵硬模型（Figures 12.6–12.7）**：与领域专家沟通后发现，业务方把路线看作 **5 个逻辑分段（five logical segments）**，由不同人员在不同时间分别规划；且两端的"门到门段（door legs）"涉及当地雇车甚至客户自提，与严格排班的铁路/海运截然不同。若直接把这些区分画成多层特化类（Figure 12.7），结构上虽说得通，但作业计划生成的统一性彻底丧失，遍历路线不得不处理多种不同类型的集合，行为代码和描述急剧复杂化。
  3. **Composite 统一重构（Figures 12.8–12.9）**：
     - 抓住共同概念本质——**每一层级的 Route 都是"将集装箱从一点移动到另一点"**，一直细化到单个 `Leg`；
     - 定义统一抽象类型 `Route`，容器型路线汇总子路线信息，叶子型（单航段）基于自身值实现相同方法；
     - 用实例图（Figure 12.9）和简洁代码表达五段及 door legs 的拼装方式；
     - 作业计划生成与路线遍历立刻恢复简洁，同时天然具备裁剪/拼接末尾路段、不同详略粒度等能力（但作者提醒：没需求时别提前做这些花活）。

#### 反例对比：Flyweight 享元模式 `[PDF p.285]`
- 第 5 章"房屋图纸里的电源插座"用 Flyweight 共享有限个值对象实例，只是省内存的技术技巧，模型层绝不说"客厅和卧室共享同一个物理插座"，也不能对有独立身份的 Entity 使用。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **用 Strategy（Policy）守住亮圳"不准硬编码红线"**：项目中 `server-plugin/rules/economy/price.mjs`（定价）、`valuation.mjs`（估值）、`body/work.mjs`（劳作结算）、`travel/circle.mjs` 与 `position.mjs`（行程规划）等，一旦面对不同物种、身份、天气或宗门规则，极易滑向写 `if (species === ...)` 特例分支。将"变化规则/政策"显式外置为数据表（`world/rules/`）或经由 `kernel/rx.mjs` 求值的策略参数，让主规则引擎保持无条件统一骨架，与 Evans 对 Policy 的定位完全契合。
  - **严格区分技术原语与领域概念（Flyweight 教训）**：《无限原野》已将 L0 `server-plugin/kernel/`（`handles.mjs`、`memo.mjs`、`named-structs.mjs`、`bytes.mjs`）限定为无领域语义的 ≤15 文件内核。Flyweight 的辨析提醒我们：内存优化、缓存、句柄池化属于内核技术实现，绝不可把有独立身份和因果轨迹的 NPC/物品实体当值对象合并共享，避免破坏双分录账本守恒与因果追溯。
  - **以"只在需要时应用"整治过度设计**：仓库已有 35 卷先期设计与 64 个规则模块，但 `world/actions/core.json` 一度仅 2 个可玩动作、存在大量 0 生产调用孤岛。Evans 在 p.284 的告诫直接支持当前"只许删和修"路线——删掉为假想未来预留的空壳抽象，只为当前真实游玩闭环保留必要结构。
- **可复用**：
  - **`Routing Service` + `Leg Magnitude Policy` 模式**：可直接复用到 `server-plugin/rules/travel/` 与 `rules/transport/`，把移动耗时、体力消耗、路费、危险度等不同出行考量抽成可组合的 Policy，同一套寻路服务无缝服务赶路农夫、商队、修士等各类主体，零特例分支。
  - **Composite 的"概念同构 + 操作对称"双检法**：审视 `rules/place/zone.mjs` / `region-bake.mjs`（省→郡→镇→村→地块空间层级）与 `rules/social/holdings.mjs`（个人/家户/聚落资产统计）时，直接用此标准检查：若查询人口、库存、通行属性在各层级确实同构，才保持统一递归聚合；否则就简化，不必强凑树形抽象。
- **不适用/需警惕及理由**：
  - **警惕在当前"修通首片可玩切片"阶段把 GoF 模式当重构 KPI**：项目当务之急是打通真实游玩动作、修好白石镇 754 人饮水食物供给与 `sim-tiers.mjs` 性能，而不是为了"模式优雅"重写 64 个规则模块或引入复杂 JS 类继承体系（尤其多 AI 会话极易在深层 OOP 继承里丢失上下文、产出浅模块）。
  - **不新增模式审查门禁**：禁止把"是否符合 Strategy/Composite"写进 `tools/accept/` 的静态扫描器或审卡门禁（严守"只许删和修，不新增门禁或审查层"，不干预 `SLIM-1B`）。
  - **涉及【产品拍板】点**：在出行寻路、市场定价、NPC 劳作决策中，哪些策略需要作为"世界内可被玩家感知和博弈的显式规则/政策"（例如官府税率政策、商队偏好），哪些只需隐藏为内部数值公式，需由产品拍板定界。

---

## Chapter Thirteen. Refactoring Toward Deeper Insight（PDF pp.286–292）

> 注：原文提取稿中 `# Chapter Thirteen` 标题囊括了 PDF pp.286–294，但第 13 章正文实际结束于 **PDF p.292**，PDF pp.293–294 为 `Part IV: Strategic Design` 导言，下文将其单独成章完整记录。

### 1. 本章具体在讲什么

本章是对全书第 8–12 章（突破、隐式概念显式化、柔性设计、分析模式、设计模式与模型的关系）的**过程论总收束**，阐述如何把传统代码级微重构（micro-refactoring）升维为"迈向更深洞察的重构（Refactoring Toward Deeper Insight）"。

全章围绕 6 个操作环节展开：
1. **三大核心心法**（PDF p.286）：点明超越常规微重构的三个长期着力点——扎根领域、持续换视角、保持与领域专家不间断对话。
2. **启动契机（Initiation）**（PDF p.287）：重构不仅源于代码难看，即使代码很整洁，只要语言脱节、新需求别扭或认知加深，就应启动。
3. **探索小组（Exploration Teams）**（PDF p.288）：给出超越个人键盘微重构的小规模、临时性、短节奏头脑风暴方法与三大高效原则。
4. **先验知识（Prior Art）**（PDF p.289）：如何吸收领域书籍、分析模式、设计模式与数学/逻辑形式化体系，喂给知识消化（knowledge-crunching）过程，避免重复造轮子。
5. **为开发者而设计（A Design for Developers）**（PDF p.290）：说明深层重构与柔性设计的双向正反馈——软件不仅服务用户，更服务反复集成与修改代码的开发者。
6. **时机与纪律（Timing）**（PDF p.291）：批判过度保守与强求 ROI 论证导致的"重构被扼杀或转入地下"，给出 3 条明确重构触发条件和 4 条防失控红线。
7. **危机即契机（Crisis as Opportunity）**（PDF p.292）：借生物学"间断平衡（punctuated equilibrium）"理论解释模型突破为何常以"危机"面貌出现，指出那其实是团队认知跃升的信号。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **迈向深层洞察重构的三大聚焦点** `[PDF p.286]`：
   - 1. *"Live in the domain."*（活在领域里）
   - 2. *"Keep looking at things a different way."*（不断换个角度看问题）
   - 3. *"Maintain an unbroken dialog with domain experts."*（与领域专家保持不间断对话）
   - 传统的 1–2 人结对键盘微重构+单测应时刻发生，但那只是底盘，不是全部。
2. **代码整洁不代表不需要重构** `[PDF p.287]`：
   - 与传统重构观的分水岭：*"this same realization could come when the code looks tidy, if the language of the model seems disconnected from the domain experts, or if new requirements are not fitting in naturally."*（即使代码看着很整洁，只要模型语言与领域专家脱节，或新需求无法自然贴合，或开发者学到了更透彻的理解，就该重构。）
   - **发现症结（seeing the trouble spot）**往往是最难、最不确定的环节。
3. **探索小组（Exploration Teams）的三条高效铁律** `[PDF p.288]`：
   - **自决临时性（Self-determination）**：按需临时拉起小队运作几天、事毕即解散，**不需要长期、繁复的组织架构**（*"There is no need for long-term, elaborate organizational structures."*）。
   - **控范围与沉淀（Scope and sleep）**：隔几天开 2–3 次短会（每次 0.5–1.5 小时）就应产出值得写代码验证的设计；拖拉无益；卡住了说明一口吃太大，缩小切面再攻。
   - **演练统一语言（Exercising the UBIQUITOUS LANGUAGE）**：头脑风暴的最终产物不只是图纸，而是精炼后的统一语言，再由发起开发者带回代码正式固化。
4. **先验知识是知识消化的原料，而非照搬菜谱** `[PDF p.289]`：
   - 分析模式（Analysis patterns）能给微妙的模型概念、帮避坑，*"But they don't give you a cookbook recipe. They feed the knowledge-crunching process."*
   - 当算术、谓词逻辑等**通用形式化体系（common formalism）**契合某部分领域时，把那部分拆出来套用形式系统规则，可得到极其紧致、易懂的模型。
5. **软件也是写给开发者看的** `[PDF p.290]`：
   - *"Software isn't just for users. It's also for developers."*
   - 柔性设计（Supple design）的五大特征：传达意图；让人容易预判运行效果及修改后果；通过**减少依赖与副作用**控制心智过载；立足深层模型；**只在对用户最关键处做细粒度建模**（*"fine-grained only where most critical to the users"*），从而在高频变化处保持灵活、其余地方保持简单。
6. **等到能拿出完整论证才重构，早就晚了** `[PDF p.291]`：
   - *"If you wait until you can make a complete justification for a change, you've waited too long."*
   - 团队普遍对重构过于保守，因为修改风险与工时肉眼可见，而**保留蹩脚设计的风险与到处绕弯打补丁（working around）的代价却隐而不显**。
   - 要求开发者事前写清重构收益论证看似合理，实则会**扼杀重构或逼其转入地下（squelch refactoring or drive it underground）**，因为软件开发根本无法精确预估改与不改的账。
7. **应该重构的 3 个触发条件** `[PDF p.291]`：
   - 设计不再表达团队当前对领域的理解；
   - 重要概念隐含在设计中，且你看到了将其显式化的方法；
   - 你看到了让设计中某个重要部分更柔顺（suppler）的机会。
8. **积极重构的 4 条反失控红线** `[PDF p.291]`：
   - 不要在发布前一天重构（*"Don't refactor the day before a release."*）；
   - 不要引入只为炫技却切不到领域核心的"柔性设计"（*"demonstrations of technical virtuosity"*）；
   - 不要引入哪怕再优雅、却**说服不了领域专家去使用的"深层模型"**；
   - 不要教条绝对化，但要主动走出舒适区偏向重构。
9. **模型演化遵循"间断平衡"，危机往往是认知升级的爆发点** `[PDF p.292]`：
   - 引用达尔文渐进论 vs 1970 年代古生物学**"间断平衡（punctuated equilibrium）"**：长期平缓微调会被短暂剧烈的突破打断，随后进入新的平衡态。
   - 当旧模型突然暴露出巨大表达空洞、关键区域晦涩难懂或直接说出错误断言时，表面看似"危机"，实则意味着**团队站上了更高认知台阶**，从新高度回头看旧模型才显得拙劣，也因此才能构想出好得多的深层模型。

---

### 3. 书里给的具体做法、步骤与案例

本章为方法论综合章节，未引入新的完整业务代码案例，但给出了可直接照做的**探索重构标准操作流程**：
1. **识别触发点** `[PDF p.287]`：嗅出代码别扭背后是模型缺概念/错关系，或察觉"代码虽整洁但术语与专家脱节、新需求塞不进去"。
2. **判断规模决定路径** `[PDF p.288]`：
   - 显而易见的小改 → 按传统重构在几小时内直接改代码+跑单测。
   - 深层模型难题 → 拉起 **4–5 人探索小组**（发起人 + 2–3 名擅长思考/熟领域/强建模的开发者 + 若涉及微妙业务则加 1 名领域专家）。
3. **短会 + 间隔沉淀循环** `[PDF p.288]`：
   - 找会议室或咖啡馆头脑风暴 **30–90 分钟**；
   - 画草图 UML + 用对象走查具体业务场景；
   - 现场验证领域专家是否听得懂、觉得有用；
   - 若已笃定直接回去写码；若未定则**先搁置几天去做别的工作（sleep on it）**，隔两天再碰头走查一次，拍板后编码落地；
   - 若连续 2–3 次短会仍卡壳，立刻**缩小范围**切分更小问题。
4. **吸收四类先验知识喂给讨论** `[PDF p.289]`：
   - 查领域专业书 → 借分析模式避坑 → 并行引入匹配模型概念的设计模式 → 识别可抽离为算术/谓词逻辑等形式化系统的子问题。
5. **用 3 条触发条件 + 4 条红线把控重构边界** `[PDF p.291]`，并在模型遭遇表达危机时借机完成"隐式→显式→声明式/柔性→跃迁→再微调"的循环 `[PDF p.292]`。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **"代码整洁不等于模型正确"直击《无限原野》最大假象**：仓库拥有 700+ 测试文件和 64 个看似整齐的 `rules/` 模块，但 `feat/s2-n1` 真跑白石镇 754 人时，第 6 天全城渴死（60+ 种食饮缺 `material` 字段）且 10.5s/天（未接 `sim-tiers.mjs`）。这正是 Evans 所说"局部代码工整但领域语义存在盲洞、缺乏真实闭环验证"的教科书级案例。
  - **用"危机即契机"代替打补丁与凑假绿**：历史上近 35 次合并有 17 次被迫改旧验收测试，甚至按 bug 误差反算断言。面对"全城渴死""2 个动作玩不起来""6.2 万行治理工具压垮 1.4 万行本体"，不应逐个补某碗燕麦粥或某口水井的 `material`（违反亮圳不准硬编码红线），而应把这次危机当作**模型认知跃升点**：在规则层/原语层理清"可消耗物—成分材质—生理需求—分级模拟"的统一显式概念。
  - **"软件也是写给开发者看的"与细粒度节制**：项目采用多 AI 会话轮班协作，AI 最怕高耦合、隐式副作用与过早细粒度建模。落实 Evans 的"只在对玩家最关键处细粒度，其余保持简单"，删减无生产调用的孤岛模块，比写再多设计文档都能降低 AI 上下文漂移。
- **可复用**：
  - **先验形式化体系复用**：项目已有 `rules/economy/ledger.mjs`（双分录账本）和 `kernel/det-math.mjs`（确定性数学）两个优秀的形式化样板；后续重构 `body/`（水分/热量守恒）、`time_env/`（日历/节气）或 `sim/sim-tiers.mjs`（多尺度人口演化）时，应继续直接复用守恒律/状态机/确定性数学等成熟形式化模型，避免写散落条件判断。
  - **3 条触发条件 + 4 条红线作为删改准绳**：在"只许删和修"阶段，每动一块 `rules/` 代码，直接用 Evans 的三条尺子自检（是否落后于真实游玩认知？有无隐式概念如食饮材质未显式化？能否减少依赖副作用让后续 AI 更易改？），同时严守"不做炫技式柔性设计、不做玩家和亮圳不买账的抽象"。
- **不适用/需警惕及理由**：
  - **不能照搬人类团队"咖啡馆聊完睡几天"的默会知识机制**：AI 会话换班即清空工作记忆，无法靠人脑"睡一觉"保持洞察连贯；探索结论必须极短周期内落到真实代码、统一命名与极简可玩切片上，且主会话不可一刀切禁碰代码而脱离实现手感。
  - **绝不借"探索小组"或"重构规范"新建组织流程或门禁**：Evans 本人明确反对长期繁复的组织架构（p.288），《无限原野》严禁再造新的评审卡、重构审批流或 `tools/accept/` 门禁，更不得干预正在运行的 `SLIM-1B`。
  - **涉及【产品拍板】点**：白石镇首片切片中，生理消耗（渴/饿/累）、经济流通与修仙机制各自的建模细粒度应精细到哪一层、哪些外围规则先删减简化，属于核心体验权衡，需由【产品拍板】。

---

## Part IV: Strategic Design（战略设计导言，PDF pp.293–294）

### 1. 本章具体在讲什么

这两页是全书第四部分《战略设计（Strategic Design）》的总纲，标志着视角从"单个对象与局部模型的战术设计"跃升到"**当系统庞大到无人能从对象级完全掌握时的全局治理与演进策略**"。

核心脉络如下：
1. **规模困境与两大极端陷阱**（PDF p.293）：指出雄心勃勃的企业系统既想紧密集成，又不可能作为单一整体来理解和管理；剖析了"大一统单体模型"与"零散子系统临时胶水拼接"两种极端的死胡同。
2. **战略设计的现实底线**（PDF p.293）：战略决策依然必须直接影响真实代码开发，否则毫无意义；目标是在不丧失关键互操作与协同的前提下降低耦合、提升清晰度、守住系统概念愿景，且不能把项目拖死。
3. **Part IV 三大主题蓝图与协同效应**（PDF pp.293–294）：预告后续章节的三大支柱——**上下文（Context）**、**精炼/提炼（Distillation）**、**大尺度结构（Large-Scale Structure）**，并阐明三者合用并融入统一语言后的整体威力。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **战略级决策往往是设计与组织政治的交汇点** `[PDF p.293]`：
   - *"Most such decisions must be made at team level or even negotiated between teams. These are the decisions where design and politics often intersect."*
2. **大型系统的两大极端陷阱** `[PDF p.293]`：
   - **大一统单体模型陷阱**：*"A monolithic, all-encompassing domain model will be unwieldy and loaded with subtle duplications and contradictions."*（庞大笨重，暗藏微妙重复与矛盾。）
   - **胶水拼凑子系统陷阱**：*"A set of small, distinct subsystems glued together with ad hoc interfaces will lack the power to solve enterprise-wide problems and allows consistency problems to arise at every integration point."*（无力解决全局问题，每个集成点都滋生一致性故障。）
3. **战略设计绝不能脱离代码实现** `[PDF p.293]`：
   - *"Even at this scale, domain-driven design does not produce models unconnected to the implementation. Every decision must have a direct impact on system development, or else it is irrelevant."*（即便在战略尺度，每一个决策也必须对系统开发产生直接影响，否则毫无意义。）
4. **战略设计三大核心支柱** `[PDF pp.293–294]`：
   - **上下文（Context）——最不明显却最根本**：通过显式定义 `BOUNDED CONTEXT` 及上下文间关系，保障局部模型逻辑自洽，避免强行统一异构子系统而把模型搞成四不像（*"avoid bastardizing the model"*）。
   - **精炼（Distillation）——去芜存菁聚焦核心**：把团队精力从外围杂务拉回到最具差异化价值的核心域（`CORE DOMAIN`），同时把支撑组件放到恰当位置，守住系统愿景。
   - **大尺度结构（Large-Scale Structure）——见树亦见林**：用贯通系统的主题/结构模式（如 `RESPONSIBILITY LAYERS`）理清复杂关系，且不是僵化目录，而是通过**演进秩序（`EVOLVING ORDER`）**按需发明或修改。
5. **三者协同并纳入统一语言** `[PDF p.294]`：
   - 即使在无人能完全看懂的庞大系统里，三者合力也能让不同部分顺畅咬合；把这些战略概念加入团队的 `UBIQUITOUS LANGUAGE`，开发者就能自主推导出合理方案。

---

### 3. 书里给的具体做法、步骤与案例

本导言为概念总览，未展开具体代码案例，但给出了战略落地的**三步协同框架** `[PDF pp.293–294]`：
1. **先划界（Context）**：显式界定各 `BOUNDED CONTEXT`，允许不同部分独立演进而不互相污染或无意碎裂；
2. **再提炼（Distillation）**：识别并凸显 `CORE DOMAIN`，将关键但非核心的支撑组件归位，消除噪音；
3. **立秩序并允许演化（Large-Scale Structure + Evolving Order）**：在必要处采用或自创跨系统的统一结构隐喻（如职责分层 `RESPONSIBILITY LAYERS`），随项目理解加深不断演进，并把这些术语写进日常交流语言。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **"不直接影响代码实现的模型决策毫无意义"（p.293）**：直接照出 `docs/统一底层设计/`（35 卷 5.4 万行先期设计）与 126 条历史裁定中大量"只停留在文档、未进可玩切片"部分的真实成本。战略设计必须立刻反馈到 `server-plugin/`、`world/`、`client/` 的真实运行中。
  - **用 Distillation（精炼）治横向摊大饼**：《无限原野》把九省 31 郡百万人口、地理烘焙、经济、政治、修仙、气候全部铺开成 64 个模块，结果核心可玩闭环却长期只有 2 个动作。引入"核心域 vs 支撑子域"分级视野，有助于集中修通"玩家自由行动→规则结算→世界真实演化"这一核心域。
  - **用 Evolving Order（演进秩序）取代一次性顶层冻结**：架构秩序应当在真实游玩切片推进中逐步演进，而非企图在写出第 3 个可玩动作之前就把 35 卷终局蓝图钉死。
- **可复用**：
  - 将"上下文划界 + 核心域提炼 + 演进秩序"三视角直接用来盘点现有 64 个 `server-plugin/rules/` 文件：清晰标记哪些处于核心可玩链路（必保高内聚与真测）、哪些属于暂未启用的外围/孤岛（可删或搁置），让多 AI 协作不再迷失在文件海洋里。
- **不适用/需警惕及理由**：
  - **警惕照搬大型企业多部门政治语境**：《无限原野》不是几十个业务部门博弈的跨国银行 IT，切忌为了追求"大尺度企业架构"人为拆出繁重的治理层、审查层或过度复杂的分层包装（严守"只许删和修，不新增门禁或审查层"）。
  - **涉及【产品拍板】点**：在《无限原野》的 Distillation 中，首片白石镇+5 村切片究竟以哪几条核心玩法链作为第一优先 `CORE DOMAIN`（例如生存劳作与交易闭环 vs 社交关系演化 vs 初步修仙成长），以及哪些外围系统先裁撤不写，需由【产品拍板】。

---

## Chapter Fourteen. Maintaining Model Integrity [Part 1]（PDF pp.295–322）

### 1. 本章具体在讲什么

本章是战略设计第一支柱"上下文（Context）"的完整展开。**Part 1（PDF pp.295–322）** 从一个真实惨案切入，系统回答：为什么大系统不可能靠"单一完美统一模型"运转？如何划界、如何在界内保一致、如何画出全局地图、以及两个不同模型之间在合作度从高到低的光谱上有哪些关系模式？

Part 1 的逐节脉络如下：
1. **开篇事故与核心命题**（PDF pp.295–297）：讲述两个团队盲目复用同一个 `Charge` 对象导致税务报表崩溃的真实案例，定义"统一性（unification）"，论证"大型系统追求全盘单一模型既不可行也不划算"及其四大风险，并给出全章模式导航图（Figure 14.1，图在 p.297 未提取出文本）。
2. **限界上下文（Bounded Context）**（PDF pp.298–301）：用"细胞膜"比喻定义模型适用边界；区分 `BOUNDED CONTEXT` 与 `MODULE`；以"货运预订上下文（Booking Context）"演示如何如实审视现状划界；总结界内模型分裂的两大病症——**重复概念（duplicate concepts）**与**伪同源词（false cognates）**。
3. **持续集成（Continuous Integration）**（PDF pp.302–303）：解决单一限界上下文内部（哪怕只有 3–4 人）极易分裂的问题，阐明 CI 在**概念层**与**实现层**的双重运作及作用范围边界。
4. **上下文映射图（Context Map）**（PDF pp.304–311）：建立全局视野，强调"先画出现实地形，再谈改造"与"先标龙"策略；通过"航运预订上下文 ↔ 运输网络计算上下文"的完整翻译器代码案例，展示如何为性能引入独立计算上下文、设计窄翻译接口并在上下文边界编写自动化测试，最后给出上下文地图的命名与文档建议。
5. **限界上下文之间的关系光谱（Relationships Between BOUNDED CONTEXTS）**（PDF p.312）：总览影响关系选择的三大变量（控制权、协作度、集成深度），并逐一展开光谱前段和中段的 4 种关系模式：
   - **共享内核（Shared Kernel）**（PDF pp.313–314）：双方紧密协商共享一小块模型+代码+库表，同步运行双方测试；
   - **客户/供应商开发团队（Customer/Supplier Development Teams）**（PDF pp.315–318）：单向上下游依赖下的正式客户关系与联合自动化验收测试，附"收益分析 vs 预订"案例；
   - **遵奉者（Conformist）**（PDF pp.319–321）：上游无动力配合时的三种现实选择，指出在面对大接口优质上游/现成组件时"甘当遵奉者"反而是明智之举；
   - **防腐层（Anticorruption Layer）开篇**（PDF p.322）：进入最悲观场景（上游既不配合、设计又差或语义异构），剖析外部模型悄悄腐蚀新模型的机制——**本段在第 322 页末尾句中截断**（下文接 Part 2 PDF p.323）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **模型统一性（Unification）定义与大型系统的根本铁律** `[PDF pp.295–296]`：
   - **定义**：模型内部逻辑一致，每个术语含义唯一无歧义、不存在互相矛盾的规则，称为 `unification`。没有逻辑一致性的模型毫无意义。
   - **铁律**：*"Total unification of the domain model for a large system will not be feasible or cost-effective."*（对大型系统而言，整个领域模型的完全统一既不可行也不划算。）
2. **强行用单一模型覆盖全系统的 4 大风险** `[PDF p.296]`：
   - 1. 同时试图替换太多遗留系统；
   - 2. 协调开销超出团队能力，大项目陷入泥潭；
   - 3. 有特化需求的应用被迫使用不合身的模型，只好把业务逻辑塞到模型之外；
   - 4. 反过来，试图讨好所有人的单一模型会堆满复杂选项，变得极难使用。
   - 此外，模型分歧同样源于组织政治割裂、管理优先级不同和团队结构，即使没有技术障碍也会自然分化。
3. **Bounded Context 的细胞膜法则** `[PDF pp.298–299]`：
   - 题记：*"Cells can exist because their membranes define what is in and out and determine what can pass."*（细胞之所以存在，是因为细胞膜定义了内外边界并决定了什么能通过。）
   - 数据格式转换只是机械表层，**两套系统隐含领域模型的差异**才是根本；这种差异发生在同一代码库内部时更加隐蔽，甚至单个团队也会因沟通断档或新旧代码代差而分裂出多个模型。
   - 处方（Therefore）：显式按**团队组织、应用内使用范围、物理载体（代码库、数据库 Schema）**划定模型边界；界内严格保持一致，不被界外事务干扰，跨界交互一律显式翻译。
4. **Bounded Context ≠ Module** `[PDF p.299]`：
   - 不同上下文的对象通常确实放在不同 Module 中，但 Module 也用于组织**同一个模型内部**的元素，本身并不传达"隔离模型上下文"的意图；恰恰相反，**同一上下文内不同 Module 提供的独立命名空间，反而会让意外的模型碎裂更难被发现**。
5. **识别界内模型裂片的早期信号与两类病灶** `[PDF p.301]`：
   - 早期预警通常是**语言混乱（confusion of language）**，其次是接口不匹配与诡异运行时行为。
   - **重复概念（Duplicate concepts）**：两个模型元素和实现代表同一概念 → 改动要改两处并做转换，现实中往往只改一处导致规则与数据分叉，团队还要学两套做法。
   - **伪同源词（False cognates，更隐蔽更致命）**：两拨人用同一个词/同一个类以为在说同一件事，实则含义不同（如开篇的 `Charge`；类比英语母语者误把西班牙语 `embarazada` 当"尴尬 embarrassed"，其实意为"怀孕 pregnant"）→ 互相踩烂代码、数据库出现诡异矛盾、沟通鸡同鸭讲。
6. **单上下文内部必须有双层持续集成（Continuous Integration）** `[PDF pp.302–303]`：
   - 哪怕只有 **3–4 人**在同一个上下文干活，模型也会强烈倾向于碎裂；但一味拆成更小的上下文又会丧失宝贵的集成度与连贯性。
   - 开发者破坏模型的 3 种常见心理/行为：没理解别人意图把原功能改坏；不知道已有概念而做了不精确的重复实现；**明知已有但怕改坏不敢动，于是复制一份**。
   - CI 必须双管齐下：
     1. **概念集成**：持续高频沟通，不懈锤炼统一语言；
     2. **实现集成**：可复现的合并/构建步骤 + 自动化测试套件 + 对未集成代码存活时间设严格上限（如每日合并）。
   - **范围克制**：CI 只在**单个 Bounded Context 内部**（且大于 2 人任务时）必不可少，跨上下文翻译无需保持同样的高频节奏。
7. **跨上下文代码复用是危险陷阱；Context Map 必须"先如实绘图、后图谋改造"** `[PDF pp.304–305]`：
   - *"Code reuse between BOUNDED CONTEXTS is a hazard to be avoided. Integration of functionality and data must go through a translation."*（跨限界上下文直接复用代码是必须避开的隐患，跨界集成必须走翻译。）
   - 上下文边界天然沿着团队组织、沟通频度乃至办公物理距离（大楼两端、不同城市）形成。
   - 处方（Therefore）：识别项目里所有在起作用的模型（**包括非面向对象子系统的隐式模型**），为每个上下文命名并纳入统一语言；写明接触点、翻译方式与共享关系；**先绘制现状地形，改造留到后面（*"Map the existing terrain. Take up transformations later."*）**。
   - 遇到纠缠混乱的裂片怎么办？**"在地图上画条龙（Put a dragon on the map）"然后继续把全局画完**；在全局清晰之前只修明面上的直接矛盾，别顺手搞大拆大改。
   - 地图纪律：*"Remember, don't change the map until the change in reality is done."*（现实未改完，绝不先改地图。）
8. **边界测试与"信任，但要核查"** `[PDF p.310]`：
   - 引用里根援引的俄国谚语 *"Trust, but verify"*（脚注 `[1]` 指出这正是跨上下文桥接的绝佳隐喻）。
   - **上下文边界测试（Testing at the CONTEXT Boundaries）**至关重要：用于弥补跨界翻译的微妙误差和较低的跨团队沟通频率，充当你依赖不受控外部模型时的预警雷达。
9. **上下文地图文档的唯二硬要求与语言改造** `[PDF pp.310–311]`：
   - 1. 每个上下文必须有名字并进入统一语言；2. 所有人都能明确边界所在，拿到任何一段代码或讨论任何场景都能立刻认出它属于哪个上下文（格式可灵活，草图、列表、口头共识皆可）。
   - 语言示范：别说 *"George's team's stuff is changing, so we're going to have to change our stuff that talks to it."*，而要说 *"The Transport Network model is changing, so we're going to have to change the translator for the Booking context."*
10. **上下文间关系选择的三变量与四种模式核心原则** `[PDF pp.312–322]`：
    - 三大决策变量：对对方模型的**控制程度**、团队间**协作方式与意愿**、功能与数据的**集成紧密程度** `[PDF p.312]`。
    - **Shared Kernel** `[PDF pp.313–314]`：划出一小块双方共同同意共享的领域模型+代码+库表，赋予特殊地位——**未经另一方协商不得擅改**；集成频率略低于团队内 CI（如内日更、核周更），但集成时必须**跑通双方全部测试**；目的是减少（而非彻底消除）重复。
    - **Customer/Supplier** `[PDF pp.315–318]`：单向上下游关系下，打破"下游像穷亲戚（poor-cousin）到处求爷爷告奶奶"或"上游畏首畏尾被下游否决权卡死"的僵局；两大基石缺一不可：① 下游在迭代计划会中扮演正式客户协商排期与取舍；② 双方联合编写的**接口自动化验收测试**必须放进**上游的 CI 测试套件**（接力赛隐喻：前棒不能总回头看，必须信任交棒）。成败前提：两队需有共同上级或真实的商业甲乙方动力。
    - **Conformist** `[PDF pp.319–321]`：上游毫无配合动力时，别指望对方出于善意画的饼；现实只有三条路——彻底脱钩（Separate Ways）、自建模型+防腐层（ACL）、或者彻底遵奉上游模型（Conformist）。遵奉虽然在情感上让人抗拒（因此常被低估少用），但能彻底消除翻译复杂度并共享供应商的统一语言；尤其面对**接口庞大且质量尚可的现成组件**时，遵奉其凝练了领域知识的模型甚至能把你拉进更好的设计（*"Following Isn't Always Bad"*，`[PDF p.320]`）；接口小时才适合翻译，接口大时往往适合追随。与 Shared Kernel 的区别不在结构而在治理：前者是双向紧协作，后者是单边遵从。
    - **Anticorruption Layer（Part 1 开篇）** `[PDF p.322]`：既无合作又面对糟糕/异构遗留大接口时，不能盲目重写全部遗留系统；跨系统集成最阴险的陷阱不是协议或数据类型转换，而是我们总误以为在系统间传递的是"含义毫无歧义的原始数据（primitive data）"——*【原文于 PDF p.322 末尾 `"This assumption is"` 处截断】*。

---

### 3. 书里给的具体做法、步骤与案例

#### 案例一：开篇反面教材——客户开票与应付账单盲目复用 `Charge` `[PDF p.295]`
- **经过**：客户开票（customer-invoicing）团队需要 `Charge` 对象，发现应付账单（bill-payment）团队已写过一个，便"勤勉地"直接复用：加了 `expense code`、把 `posted amount` 改名为 `amount due`、添了几个方法和关联、忽略掉自己不用的关联。
- **恶果**：几天后应付账单的月度税务报表崩溃——汇总可抵扣金额时遇到大量来历不明的 `Charge` 记录，其 `percent deductible` 字段为空（原账单录入界面原本强制校验并给默认值）。
- **事后反思**：两队事后把类拆成 `Customer Charge` 和 `Supplier Charge` 了事，却没有建立上下文边界和检测机制，照旧干活。

#### 案例二：Booking Context 的现状边界盘点 `[PDF pp.299–300]`
- **做法**（坚持看现状而非理想）：
  - **界内（In Bounds）**：预订领域模型团队 + 消费该模型的预订应用团队 + 由模型直接驱动 ORM 映射的数据库 Schema；
  - **界外（Out of Bounds）**：遗留货物追踪系统，其翻译机制故意**不放在新模型上下文内**，交由遗留维护团队主责、建模团队配合；
  - **暴露出的高危灰区**：航次排班（voyage scheduling）团队原本与预订团队一起启动打算做统一系统，如今仅靠随口沟通偶尔共享对象——按现状盘点他们**其实并不在同一个 Bounded Context 内**，必须立即停止随意共享代码，权衡利弊后再决定是否正式采用 `Shared Kernel` 等机制。

#### 案例三：航运预订上下文 ↔ 运输网络计算上下文的翻译器实现 `[PDF pp.305–310]`
- **背景与契机**：预订上下文中的 `Routing Service`（Figure 14.2）暴露无副作用接口（输入 `Route Specification` → 输出满足断言的 `Itinerary`）。作者坦承自己起初太教条，硬想在领域模型里直接遍历航次与航段做寻路；但寻路团队指出必须用优化网络矩阵算法才能达标，因此拆出独立的 `Transport Network` 上下文（Figure 14.3）。
- **最小化精准翻译步骤**（不需要映射整个模型，只做两条精准翻译）：
  1. **入参翻译（Figure 14.4）**：`Route Specification` → `List of location codes`（列表首项为起点、末项为终点、中间若有清关地则放入清关地编码；两队恰好共用同一套地点编码省去一层翻译；并顺带指出为何反向翻译有歧义/不可逆，因为网络寻路允许任意多个中间点）；
  2. **出参翻译（Figure 14.5）**：`List of Node IDs` → `Itinerary`（用 `Repository` 按 ID 查出 `Node` 和 `Shipping Operation`，按 `operationTypeCode` 拆成出发/到达节点对，每对生成一个 `Leg`，精确映射 5 个字段：`vesselVoyageId`、`loadDate`、`loadLocationCode`、`unloadDate`、`unloadLocationCode`）；
  3. **落地代码结构（Figures 14.6–14.7，`[PDF pp.309–310]`）**：
     - 创建双方共同维护、共同编写单测的双向翻译器 `Booking_TransportNetwork_Translator`；
     - `RoutingService.route(RouteSpecification spec)` 仅做薄委派：调用 `translator.convertConstraints(spec)` → 调 `traversalService.findPath(constraintLocations)` → 调 `translator.convert(pathNodes)` 返回 `Itinerary`；
     - 借助接口无副作用特性，在 `Routing Service` 边界直接灌入各种 `Route Specification` 断言返回 `Itinerary` 满足契约。

#### 案例四：收益分析（Yield Analysis）vs 预订（Booking）的 Customer/Supplier 实践 `[PDF pp.316–317]`
- **场景**：收益分析团队用数据仓库与分析模型优化超售和定价，单向依赖预订数据，需要两样东西：① 预订日常业务本身不需要的额外数据；② 数据库 Schema 稳定性（或可靠变更通知 / 导出工具）。
- **为何不用 Shared Kernel**：两边技术栈不同，且分析团队需要频繁拿不同分析模型做实验。
- **如何落地**：虽然两边的业务部门分属不同副总裁，但高层特意把两个软件团队的项目经理放到了同一位上司麾下；由此在 XP 迭代中让下游代表像业务客户一样参与上游的"计划游戏（planning game）"，把下游需求纳入正常排期预算，并把联合验收测试放进上游持续集成。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **承认大一统模型的四重过冲，立刻如实画一张现状 Context Map**：《无限原野》当前的真实上下文其实是几块性质迥异的领地——① **L0 无语义技术内核**（`server-plugin/kernel/`）、② **确定性世界规则结算上下文**（`server-plugin/rules/` + `world/` 唯一真相）、③ **离线世界生成与地理烘焙上下文**（`rules/gen/`、`rules/bake/`、`place/region-bake.mjs`）、④ **可选 LLM 理解/叙述上下文**（外部概率自然语言世界）、⑤ **极简前端展示上下文**（`client/` + `tools/host/serve.mjs`）。先如实画清现状谁调谁、哪些接缝是断桥（"标龙"，如 `E-ACT-WRITER-NOT-READY` 桩和 0 调用孤岛），再针对性修通，彻底告别先写 35 卷理想蓝图再空转的模式。
  - **识别并清除"重复概念"与"伪同源词"**：白石镇第 6 天全城渴死（60+ 种食饮在 `world/` 数据表缺 `material`，而 `body/` 消耗逻辑依赖 `material`），以及治理规矩多处互抄打架、豁免绕过检测，都是典型的**跨模块/跨数据表的模型裂片与伪同源词**。`server-plugin/rules/` 下分了 17 个目录（Modules），并不自动保证它们处于统一口径——相反，分目录掩盖了概念断裂，必须靠统一语言和真实运行闭环拉齐。
  - **用"边界契约测试 + 高频真跑"替代脆弱内部单测**：Evans 的 `Continuous Integration` 与 `Testing at the CONTEXT Boundaries` 指出：测试重心应在稳定边界与无副作用契约（《无限原野》的 `init`/`act`/`saveSlot`/`loadSlot`、`saveDigest` 确定性重放、`tests/e2e/vertical-slice-smoke.test.mjs` 真实游玩闭环），而不是把 3 万行单测死死锁在内部私有实现细节上导致"35 次合并 17 次改旧测、云上跑 50–90 分钟"。
  - **用防腐层（Anticorruption Layer）严守"规则引擎是唯一真相"**：LLM（理解层/叙述层）与确定性规则引擎是两个完全不同的世界模型。必须用窄而明确的翻译/防腐层将自然语言意图翻译为合法引擎提议、将结算事实翻译为叙事输入，防止 LLM 的模糊语义（"以为传的都是无歧义原始文本"的经典陷阱）反向腐蚀引擎状态。
- **可复用**：
  - **航运 `RoutingService` + `Translator` 双上下文性能隔离模式**：直接复用到 `server-plugin/rules/sim/sim-tiers.mjs`（解决 754 人 10.5s/天瓶颈的分层宏观模拟）与 `place/heightfield.mjs` / `grid-geom.mjs`（地形几何计算）——允许性能敏感子系统采用矩阵/压缩态等高效数据结构，通过小型双向 `Translator` 挂接在规则领域接口背后，既不污染领域语义又吃透性能，并在接口边界做确定性验证。
  - **Customer/Supplier 的"下游验收测试进上游 CI"机制**：`client/` 与真实游玩场景作为引擎（`server-plugin/index.mjs`）的下游，直接把少数关键端到端游玩契约测试（如选出身→干活→买卖→吃喝过 10 天不渴死→存读档 `saveDigest` 一致）作为引擎改动的必过安全网，解放上游放手删修内部孤岛而不用怕悄悄弄坏游玩主链路。
  - **在多 AI 派卡中直接用 Context 名称取代模糊指代**：按 p.311 做法，把各上下文名称纳入项目日常语言（如明确标注"仅修改世界结算上下文的 `body/` 与 `world/` 食饮数据，不触碰内核原语上下文"），大幅降低多 AI 会话轮班时的跨界改坏与架构漂移。
- **不适用/需警惕及理由**：
  - **绝不借 Shared Kernel / Customer-Supplier 增设治理门禁或审批流程**：书中跨团队协商机制是为人类多部门政治博弈设计的；在《无限原野》中严禁把它们异化成新的 `tools/accept/` 扫描器、跨目录修改锁或审查层（严守亮圳红线：**只许删和修，不新增门禁或审查层**，不干预 `SLIM-1B`）。
  - **警惕把规则层内部拆成过多碎小的 Bounded Context**：Evans 在 p.302 明确警告过度切分上下文会摧毁集成度与连贯性。《无限原野》的核心卖点是"钱物守恒、因果可追溯、万物互通的真实世界"，`body/`、`economy/`、`item/`、`social/`、`place/` 等核心结算规则**必须留在同一个统一结算上下文内**，通过真实闭环与统一数据本体（`world/ontology/`）消除伪同源词，绝不能互相割裂成"各走各路"。
  - **注意原文未完待续**：Anticorruption Layer 在本单元 PDF p.322 句中截断，其具体技术构件（Facade/Adapter/Translator 细则）留待下一单元（Part 2, PDF p.323 起）继续精读，此处不做臆测展开。
  - **涉及【产品拍板】点**：① 离线世界生成（`rules/gen/`、`worldgen-writeback.mjs`）与运行时结算引擎是保持 Shared Kernel 还是单向导出翻译（Customer/Supplier）；② 未来全规模（九省 31 郡百万级人口）宏观演化与白石镇微观模拟之间，采用何种信息折算粒度与边界策略，需由【产品拍板】。

---

<!-- unit:u07 pages:323-347 -->

## Chapter Fourteen. Maintaining Model Integrity（Part 2–3，PDF pp. 323–347）

> **版本与文本完整性说明**：本单元为第 14 章《Maintaining Model Integrity（维护模型完整性）》的后半部分，其中 Part 2 为 `PDF pp. 323–346`，Part 3 为 `PDF p. 347`（仅承接 p. 346 末尾断句的最后三段总结，过渡至第 15–16 章，故合并为一章完整记录并标明分段）。提取文本仅保留 PDF 页码（无原书印刷页码），均严格按 `[PDF p.xxx]` 标注，不编造书页码；文中的图 `Figure 14.8`–`14.13` 仅保留图注、不含图形本体；多处演进标题中的箭头符号（`→`）在文本提取中丢失为空白/换行，正文存在个别排版/OCR 瑕疵（如 p. 331 `GLO\n.ENT=`、p. 337 `Infact`、p. 340 `in-dependent`、pp. 343–344 步骤编号 `5.` 重复且误回指 `step 3`），以及电子版页脚标记 `[ Team LiB ]`，下文均已如实核对标注。

---

### 1. 本章具体在讲什么

本段（PDF pp. 323–347）承接第 14 章 Part 1 对上下文映射（Context Map）及前几种关系模式的讨论，完整收束了**跨限界上下文（Bounded Context）集成的其余核心战略模式、模型统一隐喻、上下文策略选型指南、上下文边界演进路线图，以及防止“为降复杂度而误拆上下文”的章末警示**。全段脉络由 7 个紧密衔接的部分组成：

1. **Anticorruption Layer（防腐层，承接前文，PDF pp. 323–326）**
   - 承接 p. 322 末尾，驳斥“直接按底层原始数据跨系统对接”的误区，给出防腐层的正式模式定义，澄清它不是技术传输通道而是概念与协议翻译层。
   - 细拆接口设计（对外呈一组 Services，偶为 Entity）与内部实现三组件（Facade + Adapter + Translator），讨论双向通信、网络链路部署位置、何时可略过 Facade、何时可反哺重构外部系统、何时退回 Conformist，以及可在防腐层放置审计/追踪逻辑。
   - 给出“遗留订舱系统”正面案例与“万里长城”警示寓言，指出一切集成皆有代价，必须权衡隔离收益与维护成本。

2. **Separate Ways（各行其道，PDF pp. 327–328）**
   - 当集成收益微薄、成本高昂或团队/技术难以磨合时，果断砍掉非必需的集成关系，让各限界上下文彻底解耦、各自采用简单专用的解法（最多在 UI/门户层做入口聚合）。
   - 用“保险理赔项目瘦身”正反复合案例说明：去掉多余集成能迅速交付价值，但团队若复发“大一统分析瘫痪”旧习仍会前功尽弃。同时提示该策略会关闭部分未来合并选项。

3. **Open Host Service（开放主机服务，PDF p. 329）**
   - 转向“规模化合作”：当某子系统被大量外部系统高频集成时，为每个调用方定制一次性翻译层会把团队拖入维护泥潭。此时应将其内聚能力提炼为一组公开、规范的 Service 协议供所有调用方复用，仅对单个团队的古怪特殊需求用一次性外挂翻译器兜底。

4. **Published Language（发布语言，PDF pp. 330–332）**
   - 解决开放主机服务或跨系统/跨企业交互中“直接拿某一方内部领域模型当通信媒介导致模型冻结、晦涩、难复用”的问题。主张采用文档完备、向社区公开的共享交换语言（如基于 XML 的行业方言）作为公共媒介。
   - 通过两个案例展开：作者亲历的“Smalltalk 产品从 DB2 迁至 Btrieve”（反思自己当年没直接复用 DB2 SQL 子集这一现成发布语言）和化学界的“CML（化学标记语言）+ JUMBO 浏览器”正面案例。

5. **Unifying an Elephant（整合一头大象，PDF pp. 333–336）**
   - 借 John Godfrey Saxe《盲人摸象》长诗，生动剖析多模型从“完全不集成 → 仅就共同关注点（位置）做最小集成 → 部件拼接的粗糙统一 → 面对新需求/冲突视图时通过极简主义提炼出更深层统一模型”的演进规律。重点剖析了同一部位出现矛盾隐喻（象鼻=蛇 vs 消防水带）时的抽象难度。

6. **Choosing Your Model Context Strategy（选择模型上下文策略，PDF pp. 337–342）**
   - 从实操决策出发，系统梳理影响上下文边界与关系的全部力量：组织政治与团队决策、区分“设计中系统”与“外部系统”、倾向扩大 vs 倾向缩小上下文的八大张力、外部系统三选一（Separate Ways / Conformist / ACL）、内部系统按团队规模（10 人阈值）与思维差异选型、照顾特殊业务行话的风险与收益、部署与数据迁移对上下文边界的反向约束，以及“项目已在进行中”时的三步落地起点（先画真实地图，不画理想地图）。

7. **Transformations（上下文关系转换路线图，PDF pp. 343–346）与章末总警告（Part 3，PDF pp. 346–347）**
   - 拆分上下文容易，合并或重构关系极难且往往跨多个迭代。作者给出 4 套分步演进脚本：
     1. `Separate Ways → Shared Kernel`（含“直接移交子域归属”的免共享替代方案）；
     2. `Shared Kernel → Continuous Integration`（强调人员轮动与合并核心域要快）；
     3. `Phasing Out a Legacy System`（借 ACL 渐进蚕食并下线遗留系统）；
     4. `Open Host Service → Published Language`（强调发布语言稳定与宿主内部持续重构必须解耦）。
   - **Part 3（PDF p. 347）收尾与过渡**：警示切勿把 Bounded Context 误用于解决“单个大模型太复杂难懂”的问题——因怕复杂而强行切碎原本有强烈集成需求的上下文，会造成碎片化并错失良机；解决大模型自身复杂度应依靠后两章的 **Distillation（提炼，第 15 章）** 与 **Large-Scale Structure（大型结构，第 16 章）**。

---

### 2. 核心观点、原则与原话要点（附页码）

#### A. 防腐层（Anticorruption Layer）
1. **禁止用低层原始数据直连冒充集成** `[PDF p. 323]`
   - 即使两个系统里的原始数据元素字面含义相同，让跨系统接口工作在原始数据层也通常是错误的：“A low-level interface takes away the power of the other system's model to explain the data and constrain its values and relationships, while saddling the new system with the burden of interpreting primitive data that is not in terms of its own model.”（低层接口剥夺了对方模型解释数据与约束关系的能力，同时把按外部语义解析原始数据的重担强加给了新系统。）
2. **防腐层定义与本质：是概念翻译层，不是消息传输机制** `[PDF p. 323]`
   - 原话：“Create an isolating layer to provide clients with functionality in terms of their own domain model. The layer talks to the other system through its existing interface, requiring little or no modification to the other system. Internally, the layer translates in both directions as necessary between the two models.”
   - 明确区分：“...an ANTICORRUPTION LAYER, which is not a mechanism for sending messages to another system. Rather, it is a mechanism that translates conceptual objects and actions from one model and protocol to another.”
3. **Facade 必须严守外部系统模型，归属外部上下文** `[PDF pp. 323–324]`
   - 原话：“The FACADE does not change the model of the underlying system. It should be written strictly in accordance with the other system's model... The FACADE belongs in the BOUNDED CONTEXT of the other system.”
   - **红旗警示**：若 Facade 试图夹带翻译或改写底层模型，轻则导致翻译职责四散、Facade 臃肿过载，重则凭空造出既不属于对方也不属于己方的“第三个模型”。
4. **Adapter 与 Translator 职责分离** `[PDF p. 324]`
   - Adapter 负责协议转换（知道如何向对方或其 Facade 发起语义等价请求，每个 Service 配一个 Adapter）；Translator 负责纯粹的对象/数据概念转换，应独立成轻量、无状态、无需分布式的对象，紧跟所服务的 Adapter。
   - Evans 特别说明他借用 GoF（Gamma et al. 1995）的 Adapter 时较为宽松：GoF 侧重让被包装对象符合既有标准接口，此处我们可自主设计适配后的接口，且被适配方甚至未必是对象。
5. **网络通信链路的摆放是纯部署权衡，不影响 ACL 的概念职责** `[PDF pp. 324–325]`
   - 链路可放在 Facade 与外部系统之间、Adapter 与 Facade 之间，或己方系统与 ACL 的 Service 接口之间，视对外部系统的访问权限与部署方便而定。
6. **高翻译成本时的退路与适用边界** `[PDF p. 325]`
   - 若集成面极大导致翻译成本失控，可极其谨慎地让己方模型局部向外部靠近（前提是不破坏模型完整性）；若核心问题大部分自然贴合对方模型，干脆转为 **CONFORMIST（遵奉者）** 以消除翻译。
   - 若外部系统本身简洁清晰，可省去 Facade；ACL 也适用于**自己设计的两个不同模型子系统之间**（尤其是曾走 Separate Ways 但又需部分集成的场景）。
   - 与“两系统关系本身”相关的能力（如外部调用审计日志 audit trail、调试追踪 trace logic）适合放在 ACL 中。
7. **“长城警示”：隔离防护不能压垮自身** `[PDF p. 326]`
   - 原话：“Although China might not have become so distinct a culture without the Great Wall, the Wall's construction was immensely expensive and bankrupted at least one dynasty, probably contributing to its fall. The benefits of isolation strategies must be balanced against their costs. There is a time to be pragmatic and make measured revisions to the model, so that it can fit more smoothly with foreign ones.”
   - **普遍定律**：“Integration can be very valuable, but it is always expensive. We should be sure it is really needed.”（集成无论采用哪种模式都有开销，务必先确认真的需要。）

#### B. 各行其道（Separate Ways）
8. **冷酷裁剪需求：用例相关不等于必须集成** `[PDF p. 327]`
   - 原话：“We must ruthlessly scope requirements. Two sets of functionality with no indispensable relationship can be cut loose from each other.”
   - 金句：“Just because features are related in a use case does not mean they must be integrated.”（仅仅因为某些功能在同一个用例里出现，并不意味着它们必须在模型和代码上集成。）
   - 模式定义：“Declare a BOUNDED CONTEXT to have no connection to the others at all, allowing developers to find simple, specialized solutions within this small scope.”
   - 判定标准：若两部分功能不互相调用、不操作共同交互的对象、运行期不共享数据，就无需集成（哪怕通过翻译层也不必），最多在中间件或 UI 菜单层聚合入口，零逻辑共享、尽量零数据传输。
9. **各行其道的代价** `[PDF p. 328]`
   - 会封堵部分未来选项：虽然持续重构理论上可逆转任何决定，但合并两个完全隔离演化出来的模型非常困难；日后若真要集成，仍得面对复杂翻译层。

#### C. 开放主机服务（Open Host Service）与发布语言（Published Language）
10. **开放主机服务的启用条件与“特例不污染主协议”原则** `[PDF p. 329]`
    - 仅当（1）子系统资源可抽象为内聚的一组 Services 且（2）集成方数量可观时，设计公共协议的高昂成本才划算——此时它是“陷入纯维护模式”与“保持持续开发”的分水岭。
    - 原话：“Define a protocol that gives access to your subsystem as a set of SERVICES. Open the protocol so that all who need to integrate with you can use it. Enhance and expand the protocol to handle new integration requirements, except when a single team has idiosyncratic needs. Then, use a one-off translator to augment the protocol for that special case so that the shared protocol can stay simple and coherent.”
    - **防污染红线**：绝不为单一团队的古怪需求扭曲共享协议，改用一次性翻译器补足特例。
11. **直接用应用内部模型作交换媒介会导致“模型冻结”** `[PDF p. 330]`
    - 原话：“If one is used as a data interchange language, it essentially becomes frozen and cannot respond to new development needs.”
    - 且现有内部模型往往复杂、划分不佳、缺乏文档；商业机构之间也既不现实也不应该强迫一方接受另一方的内部模型。
12. **发布语言的定义、生态红利与“勿重复造第三种语言”** `[PDF pp. 330–331]`
    - 原话：“Use a well-documented shared language that can express the necessary domain information as a common medium of communication, translating as necessary into and out of that language.”
    - “发布（publish）”的含义：目标社区易于获取，且文档充分到各方独立实现仍能互相兼容。
    - 复用原则：“Because one of the models in the collaboration is already a PUBLISHED LANGUAGE, there is no need to introduce a third language.”（若合作一方本身已是成熟发布语言，如 SQL/DB2 子集，无需再造第三语言；该原则同样适用于非业务的技术领域。）
    - 元语言双重红利（以 XML 为例）：借用“已发布的元语言”可同时拉平学习曲线、复用现成解析工具、共享海量生态文档，并催生跨系统通用工具（如 JUMBO 浏览器）。

#### D. 整合一头大象（Unifying an Elephant）
13. **正视分歧本身就有巨大价值** `[PDF pp. 333–334, 336]`
    - 即使无法统一什么是“大象”，仅凭划清各自 Bounded Context、意识到彼此理解不一致，就能避免在不知情的情况下鸡同鸭讲（talk at cross-purposes）。
    - 原话：“Recognizing multiple, clashing domain models is really just facing reality... There is no way for the blind men to see the whole elephant, but their problem would be manageable if only they recognized the incompleteness of their perception.”
14. **合并多模型几乎必然意味着创造新模型** `[PDF p. 334]`
    - 原话：“Unifying multiple models almost always means creating a new model.”（摸尾巴的人绝不会接受“大象是棵树”。）
15. **同一部位的冲突隐喻比拼装不同部位难得多** `[PDF p. 335]`
    - 仅拼装不同部位（墙+树干+绳+蛇）属于特例，第一版可先粗糙整合；但当两个模型对**同一部位**看法矛盾（象鼻=蛇 vs 象鼻=消防水带）时，必须提炼全新抽象，保留各自正确特征（活体柔韧 + 喷水），剥离错误推论（有毒牙、可拆下卷进消防车）。
16. **模型统一的极简主义定律（核心金句）** `[PDF p. 335]`
    - 原话：“Successful model unification, to a large extent, hinges on minimalism. An elephant trunk is both more and less than a snake, but the 'less' is probably more important than the 'more.' Better to lack the water-spewing ability than to have an incorrect poison-fang feature.”（成功的模型统一极大依赖极简主义；“减去错误属性”比“加上完整能力”更重要——宁可缺少喷水能力，也绝不能带有错误的“毒牙”特性。）
17. **新需求驱动深层模型突破，不必强求初版完美** `[PDF pp. 335–336]`
    - 当大象开始移动，“树干”理论瞬间破产，迫使建模者突破到“腿（legs）”与“动物（animal）”的深层统一模型；但初版粗糙整合往往足够先用起来，随新需求与认知加深再持续精炼。

#### E. 选择模型上下文策略（Choosing Your Model Context Strategy）
18. **上下文地图必须先画现状，再谈演进；政治现实不可忽视** `[PDF p. 337]`
    - 原话：“It is important always to draw the CONTEXT MAP to reflect the current situation at any given time.”
    - 决策需达团队级或更高层级并全员周知；理论上权衡“团队独立行动价值 vs 直接深度集成价值”，现实中汇报线与组织政治常起决定作用——即使无法按技术最优方案落地，也应评估、传达代价并采取缓解措施。
    - 也要自觉意识到“我们身处主上下文中”带来的视角偏差。
19. **大上下文 vs 小上下文的八大张力与跨上下文深集成禁区** `[PDF pp. 337–338]`
    - **倾向扩大**：(1) 用户任务流更顺滑；(2) 理解一个一致模型比理解两套模型加映射容易；(3) 跨模型翻译困难甚至不可能；(4) 共享语言促进清晰沟通。
    - **倾向缩小**：(1) 降低开发者间沟通开销；(2) 小团队小代码库更易持续集成（CI）；(3) 大上下文需要高通用性抽象模型，依赖稀缺建模人才；(4) 可贴合特定用户群的专门需求与专业行话方言。
    - **重要限制**：“Deep integration of functionality between different BOUNDED CONTEXTS is impractical.”（跨上下文做深度功能集成不切实际，仅限可严格互相表达的小接口。）
20. **切勿默认外部/遗留系统内部是统一上下文** `[PDF p. 338]`
    - Bounded Context 的前提是有“统一模型的意图”并辅以持续集成。许多遗留系统并无此约束，其内部不同区域可能充满**语义自相矛盾（semantic contradictions）**，对接时务必核查并保持警惕。
21. **遵奉者（Conformist）只适合“大主导系统的边缘扩展”且须彻底贯彻** `[PDF pp. 338–339]`
    - 当应用只是主导大系统的外围扩展（如 Excel 决策支持小工具）且接口面庞大（翻译工作量超过业务本身）时，遵奉者是务实之选；即便遵奉，仍可把旧系统隐含的模型更清晰地表达出来，但必须全心全意——**只做扩展，不改原有模型**。
22. **团队规模与上下文对应经验法则** `[PDF p. 339]`
    - **10 人阈值**：高度关联的功能，**少于 10 人**的团队适合共用单个 Bounded Context；超过后 CI 变难，可提取 Shared Kernel 并拆出多个 <10 人的子上下文；单向依赖则用 Customer/Supplier。
    - **一对一常态**：“Generally speaking, there is a correspondence of one team per BOUNDED CONTEXT. One team can maintain multiple BOUNDED CONTEXTS, but it is hard (though not impossible) for multiple teams to work on one together.”（一队可维护多上下文，但多队共管一个上下文很难。）
    - 内部两队思维严重冲突时可走 Separate Ways，并把**共同维护的翻译层**作为唯一的 CI 汇合点。
23. **专门行话（地方方言）的四大风险与“深层模型不可计划”定律** `[PDF pp. 339–340]`
    - 强行推行全企业统一术语可能事倍功半，允许不同上下文保留精炼的本地行话方言有其价值，但有四大成本/风险：(1) 丧失共享语言降低沟通；(2) 额外集成开销；(3) 重复建模与开发；(4) **最大风险**——沦为拒绝变革、替各种怪异狭隘模型（quirky, parochial model）辩护的借口，必须警惕为毫无价值的术语差异找理由。
    - **核心认知**：“You can't plan on a deep model; you just have to accept the opportunity when it arises, change your strategy, and refactor.”（深层统一模型只能在大量开发与知识消化后涌现，无法提前规划，只能抓住时机顺势重构。）
24. **部署可行性必须反向约束上下文边界划分** `[PDF pp. 340–341]`
    - 打包部署与数据迁移协调远比表面困难：Customer/Supplier 需联合测试协同发版；分布式场景宜将跨上下文翻译层置于同一进程以避免多版本并存；即便单一上下文在渐进数据迁移时也会出现两版代码与数据并存。
    - **结构影响**：翻译层隔离允许单侧独立升级；Shared Kernel 带来沉重部署协同负担；Separate Ways 最轻松。
25. **存量项目改进铁律：先承认现状、扎紧篱笆，再小步挪边界** `[PDF pp. 341–342]`
    - 必须按“团队当前真实做法”而非“理想组织”画上下文地图；先做好现有上下文内的 CI、把散落各处的翻译代码收拢进 ACL、把现有上下文命名并纳入通用语言（Ubiquitous Language），之后再以小步高性价比方式渐进调整边界。

#### F. 上下文演进（Transformations）与章末反碎片化警示
26. **拆容易、合极难；发布语言必须与宿主模型解耦** `[PDF pp. 343, 346]`
    - 边界决策并非不可逆，但合并或改造关系通常超越单次重构甚至单次迭代，须分阶段推进。
    - 合并的核心警告：进入合并核心域（Core Domain）阶段后开销高、易出错，**一旦启动就要快速推进**，优先级高于大多数新需求 `[PDF pp. 344–345]`。
    - **讽刺定律（遗留系统下线）** `[PDF p. 346]`：“Ironically, the better designed the legacy system is, the easier it will be to phase it out. But badly designed software is hard to dismantle a little at a time.”（设计越好的遗留系统越容易逐步淘汰；烂系统极难逐块拆解，往往只能先搁置死模块直到整套关停。）
    - **发布语言解耦律** `[PDF p. 346]`：“Remember, the PUBLISHED LANGUAGE must be stable, yet you'll still need the freedom to change the host's model as you continue your relentless refactoring. Therefore, do not equate the interchange language and the model of the host.”（发布语言须保持稳定，宿主内部模型须保留持续重构自由，绝不可将二者画等号。）
27. **章末总警示（Part 3）：不可为了降低模型复杂度而盲目切分上下文** `[PDF pp. 346–347]`
    - 上下文边界和地图是用来保护**逻辑一致性**、暴露沟通问题的，不是用来逃避“大模型太复杂难以通览”的工具。
    - 原话：“...if a large BOUNDED CONTEXT addresses compelling integration needs, and if it seems feasible apart from the complexity of the model itself, then breaking up the CONTEXT may not be the best answer.”（如果组织/政治上确实维系不住而正在事实分裂，应诚实重画边界；但若强集成需求真实且组织可行，仅因模型本身复杂就拆碎上下文，是牺牲统一性、错失良机的下策——此时应先用第 15 章的“提炼”与第 16 章的“大型结构”。）

---

### 3. 书里给的具体做法、步骤与案例

#### 一、具体设计结构与操作流程

1. **防腐层（ACL）内部四层协作结构（Figure 14.8，PDF pp. 323–325）**
   - **对外接口**：按己方领域模型拆分为多个职责内聚的 `SERVICES`（偶用 `ENTITY`），不强行把外部系统映射为单一组件。
   - **内部三件套**：
     - `FACADE`（归属外部上下文，仅简化外部杂乱接口，严守外部模型；若外部接口本就干净可省去）；
     - `ADAPTER`（每个己方 Service 对应一个，负责协议调用转译，调向外部系统或其 Facade）；
     - `Translator`（轻量、无状态、非分布式对象，专职双向转换领域概念与数据，供 Adapter 调用）。
   - **双向扩展**：若外部系统需回调或发事件，可在 ACL 两侧均设 Services 与 Adapters，复用对称 Translator（可能需对外部系统做小改动以触发回调）。
   - **顺手加固**：若能修改外部系统代码，先补自动化测试并提炼更显式的外部接口，可显著减轻 ACL 负担。

2. **存量项目引入上下文治理的 3 步起手式（PDF pp. 341–342）**
   - Step 1：按团队当下**真实实践**划定 Bounded Contexts 并绘制 Context Map（禁止画成理想架构）。
   - Step 2：围绕现状收紧纪律——强化各上下文内部 CI；将散落四处的零碎翻译代码重构归拢进 ACL；给现有 Bounded Context 正式命名并纳入 Ubiquitous Language。
   - Step 3：小步务实地调整边界与关系，优先挑选投入最小、破坏最小、价值最高的切口。

3. **演进路线图 1：`SEPARATE WAYS → SHARED KERNEL`（7 步 + 1 替代方案，PDF pp. 343–344）**
   - *注：原文中即使终极目标是完全合并为 CI，也必须先经由 Shared Kernel 过渡。*
   - Step 1：**评估前置条件**——确认两个上下文各自内部已真正统一，再谈彼此合并。
   - Step 2：**先建流程再写代码**——定好代码共享方式与模块命名规范；强制**至少每周集成一次** Shared Kernel；在写任何共享代码之前先建好测试套件（起初为空，天然全绿）。
   - Step 3：**选一个小的非核心子域试水**——挑两侧重复建模、非核心域（non-CORE DOMAIN）、简单通用的子域，最好选**已有翻译层覆盖**的模块（既有现成映射参考，又能顺手削薄翻译层）。
   - Step 4：**组建 2–4 人联合小组**（两侧抽人）细化共享模型与基础测试，彻底核对同义词与未翻译术语。三种合并模型手法：(a) 全盘选定一方模型并重构另一方（保持整体内聚）；(b) 逐块择优拼合（警惕拼成大杂烩）；(c) 创造更深层的新模型取代双方。
   - Step 5（*原文此处页末/页首均标为 `5.` 且回指 `step 3`，实指上述联合小组*）：任一团队开发者落地实现或改造共享代码；遇模型卡壳则召回联合小组修订概念。
   - Step 6：双方团队各自将自身代码集成到新 Shared Kernel。
   - Step 7：删除不再需要的旧翻译代码。
   - **迭代扩展**：后续迭代重复 Steps 3–7，逐步推进到更复杂或多个子域乃至核心域；但涉及不同用户群专有行话的部分宜推迟，除非出现深层模型突破。
   - **免共享替代方案（PDF p. 344）**：若其中一方模型明显更优，不必搞 Shared Kernel，而是系统性地把公共子域的**全部职责移交**给更优上下文，让另一方应用直接调用它并按需增强——无持续共享集成开销也能消除冗余，最终甚至可能自然演变为全面接管。

4. **演进路线图 2：`SHARED KERNEL → CONTINUOUS INTEGRATION`（6 步，PDF pp. 344–345）**
   - Step 1：确保两支团队各自已落地 CI 全部实践（代码共管、高频集成等），并把两队集成流程拉齐。
   - Step 2：**跨队轮岗流动**（circulate team members），培养同时懂两套模型的骨干并打通人际联结。
   - Step 3：各自厘清模型的提炼层次（Distillation，见第 15 章）。
   - Step 4：**快节奏合并核心域**——将 Core Domain 迁入 Shared Kernel（中间可对已共享与未共享部分建临时翻译层），此阶段高开销高风险，应优先于多数新需求尽快收口；同时警惕丢失原各自面向特殊用户的表达力（完全合并后不再允许多方言，必要时须创造深层统一模型）。
   - Step 5：随 Shared Kernel 扩大，把集成频率提高到每日集成，最终达到持续集成（CI）。
   - Step 6：当 Shared Kernel 覆盖原两上下文全部范围时，自然演变为一个大团队或两个高频人员轮换、共用代码库做 CI 的小团队。

5. **演进路线图 3：渐进淘汰遗留系统（`Phasing Out a Legacy System`，测试前置 + 6 步循环，PDF pp. 345–346）**
   - **前置**：确定测试策略（新系统写自动化单测；视需要安排新旧系统并行试跑一段时间）。
   - **单轮迭代循环**：
     1. 挑选一个能在单次迭代内迁入新系统的具体遗留功能；
     2. 识别 ACL 中需新增的临时翻译逻辑；
     3. 实现新功能与 ACL 增量；
     4. 部署上线（必要时可跨多迭代攒齐一个可发布单元，配合用户培训、并行期与运维切换）；
     5. 线上稳定运行后，立即清理 ACL 中不再需要的翻译代码；
     6. 评估切除遗留系统中已废弃的模块（若遗留系统设计太烂难以剥离，则先搁置待整体关停）。
   - **ACL 呼吸规律与优先级**：迁移过程中 ACL 会随模块依赖组合交替**膨胀与收缩**；其他条件相同时，优先迁移能让 ACL 缩小的模块，但常受业务因素主导而需忍受过渡期棘手翻译。

6. **演进路线图 4：`OPEN HOST SERVICE → PUBLISHED LANGUAGE`（7 步，PDF p. 346）**
   - Step 1：先评估是否有现成行业标准语言，能用则用。
   - Step 2：若无，先打磨锐化宿主系统的核心域（Core Domain，见第 15 章）。
   - Step 3：以核心域为蓝本设计交换语言，尽量基于标准交换范式（如 XML）。
   - Step 4：至少向所有参与协作方正式发布该语言文档。
   - Step 5：若伴随新系统架构，一并发布。
   - Step 6：为每个协作系统构建对应翻译层。
   - Step 7：切换上线，后续新接入方即可低摩擦接入。
   - *后续维护*：可先让宿主贴近交换语言（甚至暂当 Conformist）以省翻译，但务必保留随重构加厚翻译层、与发布语言分道扬镳的权利。

---

#### 二、书中的工程、历史与寓言案例（含正反对比）

| 案例名称 | 页码 | 性质 | 核心经过与启示 |
| :--- | :--- | :--- | :--- |
| **遗留订舱系统（The Legacy Booking Application）** | `PDF p. 325` | 正面案例（ACL） | 为尽快交付轻量首版，新应用只负责建货单，经 ACL 翻译后交由遗留系统订舱与支持，再将确认单翻译回新模型。支持持续双轨运行、逐版蚕食遗留功能或叠加新价值。 |
| **中国万里长城（The Great Wall）** | `PDF p. 326` | 历史警示寓言 | 长城两千年来保护农耕文明边界并实现受控贸易，却耗资巨大、拖垮至少一个朝代。告诫隔离策略必须核算成本，适时务实微调己方模型以降低摩擦。 |
| **保险理赔项目瘦身（An Insurance Project Slims Down）** | `PDF pp. 327–328` | 正反复合案例（Separate Ways） | 原团队花 1 年搞大一统理赔系统与重型前期基建，陷入分析瘫痪毫无交付。新 PM 关屋一周砍需求，发现理赔员查旧库等功能无需与主系统集成，改用内网 HTML 报表、标准查询工具加桌面/菜单按钮聚合，几乎一夜交付多项实用能力。**反面结局**：团队随后故态复萌再次瘫痪，最终项目留下的唯一遗产竟只是那些走 Separate Ways 的小工具。 |
| **Smalltalk 产品 DB2 → Btrieve 迁移** | `PDF pp. 330–331` | 反思/正反对比（Published Language） | **实际做法（反面教训）**：复用客户在 DB2 上自建的持久化对象抽象当 Btrieve 接口，虽跑通但因缺乏正式规格文档导致摸索极累、无法复用于其他迁移，还把客户内部持久化模型钉死得更难重构。<br>**更优方案（正面对比）**：直接模拟客户实际用到的那一小块 DB2 接口子集（SQL + 专有协议）——文档严密、应用免改、不额外锁死持久化重构，因为 DB2 本身就是现成 Published Language。 |
| **化学标记语言 CML 与 JUMBO 浏览器** | `PDF pp. 331–332` | 正面案例（Published Language） | 学术界与工业界（Murray-Rust et al. 1995）用 XML 定义 CML 统一描述分子式、蛋白序列、光谱、物理量（附 `<CML.ARR>` 电子布居数组代码片段），打破各 FORTRAN 软件数据孤岛，并催生通用可视化工具 JUMBO Browser，享受 XML“元语言”的解析器与学习曲线红利。 |
| **盲人摸象（Blind Men and the Elephant）** | `PDF pp. 333–336` | 隐喻演化模型（Figures 14.9–14.12） | 从四上下文零集成（墙/蛇/树/绳）→ 仅翻译位置信息的最小集成 → 部件拼接的粗糙单上下文 → 面对“大象移动”及“象鼻=蛇 vs 消防水带”冲突时，借极简主义剔除毒牙/可拆卸等错误特征，跃迁为 `animal(trunk, leg, body, tail)` 深层统一模型。 |

---

### 4. 与本项目（《无限原野》infinite-world）的关系

结合《无限原野》`origin/master`（2026-11-29）现实代码基线与亮圳红线（**只许删和修，不新增门禁或审查层**；不准硬编码；不干预在跑的 `SLIM-1B`；需要产品决策的标「产品拍板」），逐项对照如下：

#### 一、可借鉴（架构认知与止损原则）

1. **用“薄防腐层 + 长城警示”校准 LLM 理解/叙述层与规则引擎的边界**
   - 《无限原野》北极星明确“规则引擎是唯一真相，LLM 只是可选理解层与叙述层（只提议不写状态，叙述在结算后）”。按本章框架，外部 LLM（DeepSeek 调用与自然语言对话流）与 `server-plugin/index.mjs`（`init`/`act`/`saveSlot`/`loadSlot`）之间天然需要一层**轻量防腐层**：将自由文本提议翻译为规则原语驱动的通用动作调用，将结算后的确定性事件翻译为叙述素材，严防提示词里的临时剧情概念反向污染 `server-plugin/rules/` 或诱发违反红线的“按某个意图单独写登记动作/特例分支”。
   - 同时紧记“长城警示（PDF p. 326）”：防腐层建太厚会压垮本体。既然“不开 AI 也能完整游玩全部玩法”，AI 侧翻译层必须保持极薄，绝不叠多层抽象框架。
2. **用“各行其道（Separate Ways）”与“保险项目瘦身”反思横向大架构与治理膨胀**
   - 书里保险团队花一年搭基建却零交付、反而是剥离多余集成后的小切片立刻产生价值的教训，精准映照了本项目此前的痛点：写了 35 卷《统一底层设计》、铺了 64 个 `server-plugin/rules/` 模块、堆了 6.2 万行治理/验收工具（`tools/accept/` 曾占 5.9 万行），但 `world/actions/core.json` 一度只有 `act_choose_origin` 与 `act_wait` 两个动作，充斥 0 生产调用孤岛和 `E-ACT-WRITER-NOT-READY` 桩。
   - **直接启发**：把游戏核心可玩切片与外围辅助脚本彻底走 Separate Ways（辅助工具不与内部规则模型强绑定，顺应正在跑的 `SLIM-1B` 瘦身方向但不干预它），并且把精力死磕在能真实游玩跑通的竖切片上，杜绝“用例沾边就先做横向大集成”导致再次分析瘫痪。
3. **用“盲人摸象的极简主义统一（PDF pp. 333–336）”治好跨规则模块语义断裂**
   - `feat/s2-n1` 中白石镇 754 人第 6 天全城渴死（60+ 种食饮缺 `material`，且未接 `sim-tiers.mjs`），本质就是 `body/`、`item/`、`gen/`、`sim/` 四个“盲人”各按局部假设建模，彼此没对齐最小公共语义。
   - 借鉴 Evans 的“少比多重要（宁缺喷水，勿带毒牙）”与渐进统一观：修补这类问题不必推倒重写宏大本体论，只需在 `world/ontology/dimensions/*.json` 与核心规则原语上把“可饮用/食饮材质/消费来源/仿真层级”这一最小公共契约对齐并删掉错误假设，先把白石镇 754 人稳稳活过数十天，再随新玩法深化模型。
4. **用“发布语言 ≠ 宿主内部模型（PDF p. 346）”破除“改代码就炸旧验收测试”的脆弱耦合**
   - 过去近 35 次合并有 17 次被迫改旧验收测试，根本原因正是外部测试与验收工具直接焊死了内部实现细节（把内部模型当成了冻结的外部契约，如同 Smalltalk/DB2 案例中的反面教训）。
   - `server-plugin/index.mjs` 对 `client/`、`tools/host/serve.mjs` 暴露的会话接口，以及 `world/` 数据表与存档快照（`saveDigest`），才应是相对稳定的轻量“发布语言”；而 `server-plugin/rules/` 内部实现必须保留随时重构的自由，测试与真实游玩验收应面向稳定外部行为与守恒/确定性不变量，而非锁死内部结构。
5. **谨记章末警告（PDF p. 347）：不要因 64 个规则模块复杂就把它拆成互不通气的上下文**
   - 修仙世界里的钱物双分录账本（`economy/ledger.mjs`）、身体代谢死亡（`body/`）、物产持有（`social/holdings.mjs`）、天气历法（`time_env/`）、分级仿真（`sim/sim-tiers.mjs`）存在强因果闭环与确定性重放（`saveDigest` 逐字节一致）要求，属于典型的“强集成需求单一核心上下文”。当前大量 0 调用孤岛和桩是**事实上的碎片化**，应该靠“删死桩 + 修通调用链 + 提炼核心域”（对应下一章）来化繁为简，而不是把规则引擎拆成多套彼此翻译的子系统。

#### 二、可复用（可直接落地的“删与修”做法，不新增门禁）

1. **“现状优先”三步整理法（PDF pp. 341–342）直接用于当前仓库清淤**
   - ① 不再扩写理想设计卷，按现实代码诚实认清 4 个真实边界：`kernel/`（无领域语义 L0 内核） / `rules/` + `world/`（唯一真相领域核心） / `tools/host/serve.mjs` + `client/`（极简交互壳） / 可选 LLM 壳层；
   - ② 在核心边界内收紧集成——修通断链（接通 `sim-tiers.mjs`、补齐 `world/` 食饮 `material` 数据而非写特例分支），直接**删除** 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩；
   - ③ 只在真实游玩暴露出摩擦时小步微调边界。
2. **ACL 三件套（Facade + Adapter + 无状态 Translator，PDF pp. 323–325）用于理顺 SillyTavern/LLM 接入与前端适配**
   - 仅当需要对接外部宿主（如 SillyTavern 插件协议或 DeepSeek API）时，将外部杂乱回调收口于薄 Facade，用 Adapter 映射到 `server-plugin/index.mjs` 的 `init`/`act`/`saveSlot`/`loadSlot`，用无状态 Translator 完成事件快照与文本/UI 展示（`client/labels.mjs`、`layout.json`）的转换；调试日志（trace）只放此壳层，保持 `kernel/` 与 `rules/` 纯净确定。
3. **“整块移交归属”替代复杂共享内核（PDF p. 344）消灭规则层重复逻辑**
   - 当发现 `rules/` 下不同子目录对同一概念（如资产估值 `economy/valuation.mjs` vs 持有 `social/holdings.mjs`，或位置 `travel/position.mjs` vs 区域 `place/zone.mjs`）出现重复建模时，直接把该公共概念完整收口归属到单一规则原语模块并删掉重复副本，既遵守“调用已有公共部件、不硬编码”，又免去维护双份同步的开销。
4. **“渐进下线遗留 6 步循环（PDF pp. 345–346）”用于清理旧桩与老旧过渡脚本**
   - 每修通一个可玩动作或原语切片（经真实游玩验收通过），当场删除对应的旧桩、过渡适配代码与废弃测试，确保过渡代码只减不增、不留死代码。

#### 三、不适用 / 需警惕及理由

1. **不适用“按 10 人团队规模拆分多 Bounded Context 与跨队轮岗（PDF pp. 339, 344–345）”**
   - **理由**：Evans 明确指出 <10 人做强关联功能应保持**单一 Bounded Context**。本项目由亮圳单人统筹、多 AI 协作开发，引擎本体仅 ~1.4 万行且强依赖单一事务与确定性重放（`saveDigest`）。强行拆成多上下文加翻译层，不仅会徒增胶水代码、拖慢 754 人乃至百万人口的仿真性能（此前 754 人已耗 10.5s/天），还会加剧多 AI 换班时的上下文割裂。
2. **不适用“重型行业标准 Published Language（如 XML/DTD/Schema 委员会规范，PDF pp. 330–332）”与任何新增静态校验门禁**
   - **理由**：书中 CML/XML 面向跨机构生态协作；本项目当前痛点恰是治理官僚化与门禁膨胀（6.2 万行工具压过 1.4 万行游戏）。严守亮圳红线——**只许删和修，不新增门禁或审查层**，切忌借“发布语言/上下文地图”名义在 `tools/accept/` 或 CI 中新增任何 schema 门禁、依赖扫描器或边界检查规则。
3. **警惕拿“不同上下文允许不同方言（PDF pp. 339–340）”替 AI 换班产生的术语漂移开脱**
   - **理由**：多 AI（Sonnet/DeepSeek/Haiku/Opus）跨工作树换班时极易对同一概念造出局部新词或变体字段，这正是 Evans 警告的“最大风险：替毫无价值的怪异狭隘模型辩护”。解决之道不是承认它们是独立上下文，而是直接删改归并回 `world/ontology/dimensions/` 与既有原语的唯一术语。
4. **警惕照搬企业遗留系统的“长期并行双跑 + 大批次集中发布（PDF pp. 345–346）”**
   - **理由**：《无限原野》尚在打磨首个可玩切片阶段，没有不可停机的企业旧账，无需搞新旧双跑并行期；应坚持小步改完即用真实游玩（本地宿主 `tools/host/serve.mjs` + `client/` + 轻量冒烟 E2E）直接验收。
5. **涉及战略边界的待定项——须「产品拍板」**
   - **【产品拍板】SillyTavern 宿主定位（Separate Ways vs 薄 ACL vs Conformist）**：当前既支持独立本地宿主 `tools/host/serve.mjs` + 极简 Web `client/`，又在仓库中保留 SillyTavern 插件形态。未来主战场是独立 Web 游玩为主、SillyTavern 仅作薄 ACL 外壳（甚至各行其道），还是深度贴合 SillyTavern 协议？这直接决定集成投入上限。
   - **【产品拍板】白石镇 754 人切片与九省 31 郡百万级规模的模型演进节奏**：按“盲人摸象”原则，当前是先以极简分层抽象（跑通 `sim-tiers.mjs` 近景个体 + 远景聚合）交付白石镇完整可玩闭环、后续再随真实需求深化，还是在首片阶段就要求支撑全规模深模型？需明确取舍以防再次陷入大一统瘫痪。
   - **【产品拍板】`world/` 数据表与动作/事件协议何时冻结为面向外部作者的“发布语言”**：在核心玩法与规则原语尚未稳定前，若过早将其作为外部 MOD 公共协议冻结，会触发 Evans 警告的“模型冻结”困境；何时开放、开放到哪一层，需产品拍板。

---

<!-- unit:u08 pages:348-382 -->

## Chapter Fifteen. Distillation（提炼）[PDF pp.348–382（含 Part 1: pp.348–373、Part 2: pp.374–382）]

> **文本提取说明**：本单元原文由文本提取工具按 `PDF_PAGE 348 / 446` 至 `PDF_PAGE 382 / 446` 给出，未保留原书印刷页眉页脚，因此下文统一以 `[PDF p.xxx]` 标示精确页码，绝不臆造书页码。另外：
> - 原文中的图表 **Figure 15.1**（p.349）、**Figure 15.2**（p.374）、**Figure 15.3**（p.375）、**Figure 15.4**（p.377）仅保留了图题与正文解析，图内可视化连线未转出文本；
> - **PDF p.364** 与 **PDF p.368** 为排版换页空白页（仅含 `[ Team LiB ]` 标记）；
> - 存在两处轻微排版/提取断页编号重复：**PDF p.352** 末尾多出一个孤立的 `1.`（紧接 p.353 的 `1. 2. 3.`），以及 **PDF p.373** 末尾的 `5.` 在 **PDF p.374** 顶部重复出现一次（恰好是 Part 1 与 Part 2 的切分处，实际属于同一小节 `Segregated Core`）。

---

### 1. 本章具体在讲什么

本章是《领域驱动设计》第四部分“战略设计”的核心章节之一，聚焦一个在大型复杂软件中极为致命的问题：**即便已经用分层架构（Layered Architecture）把领域概念和技术基础设施隔离开了，在一个大系统里，单单“领域层”本身依然庞大到不可驾驭。如何在一片次要问题的汪洋大海中聚焦核心问题，把最有商业价值的那一小块“核心域（Core Domain）”提炼出来？** [PDF p.348]

作者用两个经典隐喻奠定全章基调：
1. **麦克斯韦方程组**（章首题记，1873）：四个方程加术语定义与数学基础，便浓缩了全部 19 世纪经典电磁学——模型本身就是知识的提炼 [PDF p.348]；
2. **化学蒸馏与园丁修剪** [PDF pp.348–349]：化学蒸馏把混合物分离以萃取最具价值的精华（核心域），同时分离出来的副产物（通用子域、内聚机制）本身也因提纯而更有价值；园丁修剪枝叶是为了给主干生长让路。

全章先明确“战略提炼”的五大价值，再按**“由轻到重、改造力度递增（An Escalation of Distillations）”**的战略地图展开 **7 个核心模式**，并在章末用两节收束到“深层模型即提炼”与“如何挑选重构目标”。完整脉络如下：

1. **开篇导论与导航地图（Distillation & Figure 15.1）**[PDF pp.348–349]：界定“战略提炼”的含义、五大收益及全章模式总览图（Figure 15.1，图注为“战略提炼导航图”）。
2. **模式 1：核心域（Core Domain）**[PDF pp.350–353]：揭示大型系统中“高水平开发者逃避核心业务、扎堆技术基建或外围通用问题，而核心模块被新手/DBA 写成烂摊子”的致命病灶；给出识别核心域的原则（视角相关、随迭代演化），并剖析“谁来做核心域”（反对短期外包、慎用限制性行业框架、靠稳定团队长期做知识消化）。
3. **提炼的渐进阶梯（An Escalation of Distillations）**[PDF p.354]：将后续 6 个模式按对代码/设计的改动深度由浅入深排列：`Domain Vision Statement` → `Highlighted Core` → `Generic Subdomains` & `Cohesive Mechanisms` → `Segregated Core` → `Abstract Core`。
4. **模式 2：通用子域（Generic Subdomains）**[PDF pp.355–361]：从外围剥离不含专属业务知识的通用模型（如组织架构、通用账本、时区），对比四种实现途径（现成产品、已发表模型/设计、外包实现、自研），用“两个时区项目”做正反对比，并重点澄清两大误区：**“通用不等于可复用（Generic Doesn't Mean Reusable）”**与**“项目风险管理（首个端到端切片必须基于核心域而非通用子域）”**。
5. **模式 3：领域愿景声明（Domain Vision Statement）**[PDF pp.362–364]：用一页纸极简阐明核心域的价值主张、平衡各方利益，避免普通管理层愿景书拿完预算就被束之高阁；用“航空订票系统”和“半导体晶圆厂自动化”两张对照表，严格区分什么该写进领域愿景声明、什么虽然重要但不该写进去。
6. **模式 4：突出核心（Highlighted Core）**[PDF pp.365–368]：在短期内不便大刀阔斧改代码结构时，用极低成本把核心域标示出来。给出两种形式——**提炼文档（The Distillation Document，3–7 页极简篇幅）**与**标记核心（The Flagged Core，如用荧光笔/标签页或代码注释标记）**，并提出把提炼文档当作团队协作的**流程边界工具（Process Tool）**。
7. **模式 5：内聚机制（Cohesive Mechanisms）**[PDF pp.369–372]：当复杂算法/计算细节（“how”）淹没概念表达（“what”）时，将概念上内聚的计算机制抽离为轻量级框架（优先复用形式化理论或成熟算法类别），暴露意图显露接口（Intention-Revealing Interface）。辨析 `Generic Subdomain` 与 `Cohesive Mechanism` 的区别，讨论专有算法属于核心域的例外情形、机制在演进后被重新吸收的“闭环（Full Circle）”案例，以及如何借此走向**声明式风格（Declarative Style）**。
8. **模式 6：隔离核心（Segregated Core）**[PDF pp.373–378，横跨 Part 1 末页与 Part 2 前 5 页]：反过来直接把核心概念从残渣中切分到独立模块中，给出 5 步重构法，坦承其成本（可能破坏非核心模块内聚、全系统改造成本大），强调这是必须由整个团队共识推进但又不可僵化锁死的演进决策，并以“货运交付系统（Cargo Shipping）”完整演示如何依愿景声明提炼出 `Delivery` 核心包、引发模型洞察重构，再整理残余支撑包。
9. **模式 7：抽象核心（Abstract Core）**[PDF pp.379–380]：最激进也最雄心勃勃的提炼——当纵向切分模块导致跨模块引用密集、交互晦涩时，改用**横向切片**，将真正代表领域最根本概念的多态接口/抽象类抽进独立核心模块，让各子域具体实现都只依赖抽象核心而非彼此纠缠。同时警告：这绝非机械搬运高频类，而是深层建模重构。
10. **深层模型即提炼（Deep Models Distill）**[PDF p.381]：点明提炼不只是粗粒度的分包切割，更是在核心域内部持续向深层模型与柔性设计（Supple Design）重构，让核心域成为改变项目命运的杠杆点。
11. **选择重构目标（Choosing Refactoring Targets）**[PDF p.382]：批驳 XP 社区常见的两种极端重构策略（“随便从哪开始全重构”和“哪痛改哪”），给出以核心域为锚点的双轨重构决策法则，以获得最高的重构投入产出比。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 2.1 战略提炼总纲
1. **分层不够，大系统还必须对领域层做战略提炼** [PDF p.348]：即便 `LAYERED ARCHITECTURE` 隔离了技术逻辑，大系统的领域层本身也会复杂到无法管理。提炼（Distillation）是分离混合物以萃取最具价值精华的过程。
2. **战略提炼的五大功效** [PDF p.348]：(1) 帮助全体成员把握系统全局设计与装配方式；(2) 识别出规模可控的核心模型进入通用语言（`UBIQUITOUS LANGUAGE`），促进沟通；(3) 指导重构方向；(4) 把人力聚焦到价值最高的模型区域；(5) 指导外包、外购组件与人员分配决策。
3. **副产物增值效应** [PDF p.348]：如同化学蒸馏，被剥离出来的副产物（`GENERIC SUBDOMAINS` 与 `COHESIVE MECHANISMS`）自身也会因为去除了业务杂质而变得更有价值。

#### 2.2 核心域（Core Domain）
4. **冷酷的现实：不可能所有设计都同等精良，必须定优先级** [PDF p.350]：
   - 原话：*"The harsh reality is that not all parts of the design are going to be equally refined. Priorities must be set."*
5. **【红旗】顶尖人才逃避核心域的“技术引力”综合征** [PDF p.350–351]：稀缺的高水平开发者天然偏向技术基础设施或边界清晰、无需专业业务知识的通用问题（在计算机科学上更有趣、技能更易迁移、简历更好看）；结果真正形成商业壁垒的核心业务域被扔给经验不足的开发者去和 DBA 凑表结构、逐条硬写功能，毫无模型概念力量。无论基建多稳、外围多精致，软件都不会为用户做出真正有冲击力的东西。
6. **核心域铁律：把核心做小、顶尖人才上核心、其余投入皆须以支撑核心为理由** [PDF p.351]：
   - 原话：*"Boil the model down. Find the CORE DOMAIN and provide a means of easily distinguishing it from the mass of supporting model and code. Bring the most valuable and specialized concepts into sharp relief. Make the CORE small."*
   - 原话：*"Apply top talent to the CORE DOMAIN, and recruit accordingly. Spend the effort in the CORE to find a deep model and develop a supple design—sufficient to fulfill the vision of the system. Justify investment in any other part by how it supports the distilled CORE."*
7. **提炼核心带来的连带简单决策** [PDF p.351]：核心域要力求独特，其余部分尽量通用；如需商业保密只保核心域，无需浪费精力隐藏其他部分；时间紧张二选一重构时，优先做最影响核心域的那个。
8. **核心域是相对视角，且随迭代演化** [PDF p.352]：
   - 原话：*"One application's CORE DOMAIN is another application's generic supporting component."*（一个应用的核心域，可能是另一个应用的通用支撑组件——例如“货币模型”在多数系统是通用的，在货币交易系统却是核心，且随着洞察加深还能继续把通用货币部分从交易核心中剥离。）
   - 初期看似核心的对象，迭代后可能只是支撑角色，核心边界要持续演化。
9. **打破“技术高手不懂业务→派去干外围→更不懂业务”的恶性循环** [PDF p.352]：必须把有长期承诺、愿沉淀领域知识的强开发者与深度领域专家配对。
10. **【红旗】短期外包是核心域的“漏水桶”** [PDF p.352]：
    - 原话：*"a temporary member is a leak in the bucket."* 不能靠短期外部人员操刀核心域开发（会流失知识沉淀）；外部专家适合担任**教练/导师（teaching/mentoring）**角色帮助团队提升建模能力。
11. **核心域几乎不可能靠买框架解决，定制软件最大价值来自对核心域的完全掌控** [PDF pp.352–353]：
    - 原话：*"The greatest value of custom software comes from the total control of the CORE DOMAIN."*
    - 若某行业框架对你的约束超过“提供可特化的高层抽象”，只有三种可能：(1) 你正在丧失关键软件资产→撤出限制性框架；(2) 该区域其实并非核心→重划核心边界；(3) 你的核心域本就没有特殊需求→干脆采购现成软件集成，降低风险。
    - 结语原话：*"No shortcuts. No magic bullets."*（打造独特软件没有捷径、没有银弹，归根结底靠稳定团队持续消化专业知识并凝炼成丰富模型。）

#### 2.3 提炼阶梯与通用子域（Generic Subdomains）
12. **磨刀隐喻** [PDF p.354]：*"a knife gets sharper as its blade is ground finer."* 从轻到重的渐进提炼赋予项目速度、敏捷度与执行精度。
13. **通用子域原则：彻底剥离，不留业务特色痕迹，降低优先级** [PDF p.355]：
    - 原话：*"Identify cohesive subdomains that are not the motivation for your project. Factor out generic models of these subdomains and place them in separate MODULES. Leave no trace of your specialties in them."*
    - 剥离后：降低持续开发优先级、避免派核心开发者去做（学不到核心领域知识）、优先评估外购或已发表模型。
14. **关于现成组件与已发表模型的务实判断** [PDF pp.356–357]：
    - 现成方案（Off-the-Shelf）值得调研，但**“通常不值得折腾（usually not worth the trouble）”**，因为集成成本、边界上下文割裂、过度设计、质量不可控与平台依赖常常得不偿失；越通用、自身模型越精炼的组件成功概率越高。
    - 已发表模型/成熟形式化体系（如会计学、物理学、Fowler《分析模式》）能直接借用前人智慧并附带高质量文档与低培训成本，且**只需取用满足需求的自洽子集，不必全盘照搬**。引用 Tom Lehrer 调侃名言：“Plagiarize! ... Only be sure always to call it please, research.”
15. **外包通用子域的强效保障：自动化验收测试** [PDF p.357]：外包能解放核心团队并倒逼接口化设计；除了要求交付方写单元测试，更强力的是由己方制定甚至编写**自动化验收测试（automated acceptance tests）**来明确规约、保障质量并降低收回维护的成本。
16. **【红旗】技术人的诱惑：沉迷边界清晰的外围难题** [PDF p.360]：
    - 原话：*"We technical people tend to enjoy definable problems like time zone conversion, and we can easily justify spending our time on them. But a disciplined look at priorities usually points to the CORE DOMAIN."*
17. **【关键辨析】通用 ≠ 可复用（Generic Doesn't Mean Reusable）** [PDF p.360]：
    - 自研或外包通用子域时，**明确不要为“代码复用”费心**——那违背提炼初衷（精力必须投向核心域）。真正高价值的是**模型复用**，实现时只做业务当前需要的子集，不追求大而全的完备通用性。
    - 但必须严格守住“概念通用、不掺行业特例”的边界，原因有二：(1) 掺杂杂质会阻碍未来扩展（迫使推倒重做及大改调用方）；(2) 更重要的是，行业专属概念本应放进核心域或专属子域，放在那里价值大得多。
18. **【红旗】敏捷风险管理的常见陷阱：拿通用子域做首个端到端切片** [PDF pp.360–361]：
    - 项目同时存在技术风险与**领域建模风险**（后者极易被低估：未预见的业务复杂度、缺乏专家接触、团队技能缺口）。
    - 原话原则：*"Therefore, except when the team has proven skills and the domain is very familiar, the first-cut system should be based on some part of the CORE DOMAIN, however simple."*（除非团队久经沙场且领域极度熟悉，否则首个端到端切片必须基于核心域的某一部分，哪怕极简，绝不能图省事挑外围通用子域充数。）

#### 2.4 领域愿景声明与突出核心（Domain Vision Statement & Highlighted Core）
19. **领域愿景声明原则：一页纸、窄聚焦、全周期活文档** [PDF p.362]：
    - 原话：*"Write a short description (about one page) of the CORE DOMAIN and the value it will bring, the 'value proposition.' Ignore those aspects that do not distinguish this domain model from others. Show how the domain model serves and balances diverse interests. Keep it narrow. Write this statement early and revise it as you gain new insight."*
    - 特别适合项目初期（模型尚未成形）以及核心域横跨多个 `BOUNDED CONTEXTS`（代码结构本身无法展示共同焦点）的场景。
20. **突出核心的必要性与双形态** [PDF pp.365–367]：
    - 仅有愿景声明时，不同人甚至同一人在不同天选出的核心元素都不一致；持续在脑中过滤模型消耗大量设计注意力。
    - **提炼文档（Distillation Document）**：*"Write a very brief document (three to seven sparse pages) that describes the CORE DOMAIN and the primary interactions among CORE elements."* 须警惕独立文档的**三大风险**：(1) 没人维护过期；(2) 没人读；(3) 多源信息反而增加复杂度。唯一解药是**极致极简**——远离琐碎细节，聚焦稳定的核心抽象与主干交互，并让非技术人员也能看懂。
    - **标记核心（Flagged Core）**：*"Flag the elements of the CORE DOMAIN within the primary repository of the model, without particularly trying to elucidate its role. Make it effortless for a developer to know what is in or out of the CORE."*（直接标在模型主仓库里，介质不限：纸质荧光笔、UML 构造型、代码注释/JavaDoc、IDE 工具。）
21. **提炼文档作为自治与协作的“变更风向标”** [PDF p.367]：
    - 当代码或模型改动**触及提炼文档**（改变核心元素/关系或核心边界）时，必须触发团队协商、立即通告全员并发布新版提炼文档；
    - 当改动落在核心之外或文档未涵盖的细节时，开发者无需请示或通知即可自主集成，完整保留 XP 式的开发自治。

#### 2.5 内聚机制（Cohesive Mechanisms）
22. **当“how”淹没“what”时，剥离概念上内聚的计算机制** [PDF p.369]：
    - 原话：*"The conceptual 'what' is swamped by the mechanistic 'how'."*
    - 首先应尝试通过深层模型让计算变简单；若计算机制本身概念内聚（绝非大杂烩式“万能计算器”），则抽成独立轻量框架，优先寻找**形式化理论或成熟算法类别**，以 `INTENTION-REVEALING INTERFACE` 暴露给领域层。
23. **通用子域 vs 内聚机制的本质分界** [PDF p.370]：
    - 原话金句：***"A model proposes; a COHESIVE MECHANISM disposes."***（模型提出事实、规则或问题；内聚机制负责求解规则或完成计算。）
    - 通用子域仍是表达领域认知的模型（只是较次要）；内聚机制不表达领域，只解决表达性模型提出的棘手计算问题。
24. **例外：何时机制本身就是核心域** [PDF pp.370–371]：当算法机制本身属于专有核心竞争力时（如顶级航运排班算法、投行高度机密的风险评级算法），它就是核心域的一部分。是否进一步重构为显式规则+独立求解器，取决于务实的成本收益分析（新设计难度、当前修改痛度、接手人能力、以及是否真有人想出了更好的模型）。
25. **螺旋回环（Full Circle）并不等于白干** [PDF p.371]：有时剥离出去的机制后来会被重新吸收回实体内部以减少对象数和分包复杂度，但并非回到原点——它保留了声明式公开接口与更清晰的“事实/目标/机制”边界，务实重构应留精华、去冗余复杂度。
26. **提炼通往声明式风格（Declarative Style）** [PDF p.371]：配合 `INTENTION-REVEALING INTERFACE`、`ASSERTIONS` 与 `SIDE-EFFECT-FREE FUNCTIONS`，当核心域本身突破到深层模型+柔性设计时，元素像词组合成句子般无歧义地拼装，客户端代码即呈现高度提炼的声明式风格。

#### 2.6 隔离核心与抽象核心（Segregated Core & Abstract Core）
27. **隔离核心（Segregated Core）：反向抽取核心，不必先完美整理残渣** [PDF pp.373–374]：
    - 当逐一剥离通用子域费力且残渣仍纠缠核心时，直接把核心概念拉出来建独立模块；对剩下的未分化部分先采取省事放法，日后再逐步提纯为通用子域。
    - 宁可牺牲某个非核心模块原有的优雅内聚，也要换取核心域的强内聚与低耦合，因为企业软件最大增值在专属核心。
    - 适用时机：庞大且关键的 `BOUNDED CONTEXT` 中，核心模型已被大量支撑能力淹没。
28. **核心边界是团队契约，必须“共识统一而不僵化”** [PDF p.374]：个人或结对不得单方面修改核心边界，但实践产生的新洞察必须能敏捷回流、持续校正全队对核心域的共同认知。
29. **抽象核心（Abstract Core）：横向多态切片，绝非机械提取公共类** [PDF pp.379–380]：
    - 当纵向子域模块间交互极其密集、导致大量跨模块引用或晦涩间接调用时，尝试按多态接口/抽象类**横向切分**，把表达组件间主要交互的根本领域概念放入 `ABSTRACT CORE` 模块，具体子域实现只依赖它而不再互指。
    - **【警告】**切忌机械把“被高频引用的类”一锅端搬进独立模块——那样只会造出一团毫无意义的垃圾（*"meaningless mess"*）。成功的 `ABSTRACT CORE` 应像代码化、更严谨完整的提炼文档。

#### 2.7 深层模型与重构目标选择
30. **深层模型在核心域产生的杠杆效应可改变整个项目命运** [PDF p.381]：
    - 原话：*"Although a breakthrough to a deep model provides value anywhere it happens, it is in the CORE DOMAIN that it can change the trajectory of an entire project."*
31. **批驳两种盲目重构策略，给出核心域导向的双轨重构法** [PDF p.382]：
    - 反对“全都要重构，随便从哪开始”（除非全员顶尖高手，否则不现实）；
    - 反对“纯粹哪痛改哪”（只修边缘治标不治本，避开最烂的死结，越改越难改）；
    - **正确法则**：(1) 痛点驱动重构时，先追查根因是否牵涉**核心域**或**核心与支撑的关系**——若是，咬牙先治这个根；(2) 有余裕自由重构时，优先投资于**核心域精炼、核心隔离加固、以及把支撑子域提纯为通用子域**。

---

### 3. 书里给的具体做法、步骤与案例

#### 3.1 具体做法与操作流程
1. **战略提炼的五级渐进操作路径** [PDF p.354]：
   - **第 1 级（最低投入）**：写 1 页纸的 `DOMAIN VISION STATEMENT`，明确价值主张、忽略非差异化项、平衡多方利益、随认知修订 [PDF p.362]。
   - **第 2 级（几乎不改代码）**：做 `HIGHLIGHTED CORE`——写 3–7 页留白极简的**提炼文档**（给技术与非技术人员共用，并作为变更是否需要全队协商的触发器），或在主模型库中直接**标记核心**（标签/荧光笔/构造型/JavaDoc）[PDF pp.365–367]。
   - **第 3 级（剥离外围干扰）**：
     - 识别 `GENERIC SUBDOMAINS` 迁入独立 `MODULES`，清除所有业务特例，从“外购 / 已发表模型 / 外包(+自动验收测试) / 自研最小子集”四选一 [PDF pp.355–358]；
     - 识别复杂算法中的 `COHESIVE MECHANISMS`，按形式化理论/标准算法抽成独立轻量框架，用 `INTENTION-REVEALING INTERFACE` 暴露，实现“模型提问题、机制做求解”的声明式风格 [PDF pp.369–371]。
   - **第 4 级（显性隔离核心——`SEGREGATED CORE` 五步法）** [PDF p.373]：
     1. 识别一个核心子域（可参照提炼文档）；
     2. 将相关类移入以该核心概念命名的新 `MODULE`；
     3. 重构切断不直接表达该概念的数据与功能，移往其他包（外围摆放不必求完美，重点是把核心刷干净，且跨包引用显式自解释）；
     4. 持续重构新建的 `SEGREGATED CORE MODULE`，简化内部交互并最小化、明晰化它对外的依赖；
     5. 对下一个核心子域重复上述步骤，直至隔离核心完成。
   - **第 5 级（最高阶——`ABSTRACT CORE`）** [PDF pp.379–380]：识别表达系统主交互的最根本领域概念，提炼为抽象类/接口置入独立 `ABSTRACT CORE` 模块，让各专业子域模块只依赖该抽象核心而不互相网状纠缠。
2. **首个端到端原型切片规则** [PDF pp.360–361]：立项首版端到端系统必须选核心域的一小块打穿（哪怕极简），借此尽早暴露高危的领域建模风险，而不是拿容易分析的通用子域充当架构验证。
3. **重构目标选择流程** [PDF p.382]：遇痛点→先问根因是否在核心域或核心-支撑接口→是则咬牙先解根因；空闲重构→按“核心重构 > 核心隔离 > 支撑提纯”排优先级。

#### 3.2 书中完整正反案例清单
1. **【反例】银团贷款系统（Syndicated Loan System）的人才错配** [PDF p.351]：
   - 高手们沉迷于数据库映射层和消息接口；唯一在领域层干活的资深面向对象开发者，又把精力投入到设计一个非常优雅、通用的“给任意长生命周期对象挂评论”的功能与炫酷 UI（成功上线但纯属外围）；与此同时，最致命的核心 `loan` 模块交给了不胜任的开发者，被写成了几乎拖垮整个项目的烂泥潭。
2. **【反例/警示】行业通用模型框架（SEMATECH CIM & IBM San Francisco）** [PDF p.352]：
   - 半导体联盟 SEMATECH 的 CIM 框架、IBM 覆盖多行业的 San Francisco 框架，虽理念诱人，但在充当核心域方面收效不佳（最多在 Ch.14 意义下作为数据交换的 `PUBLISHED LANGUAGE` 有一定价值），佐证核心域难以靠买现成框架替代。
3. **【正反对比案例】两个时区项目（A Tale of Two Time Zones）** [PDF pp.358–360]：
   - **正面（国际货运排班系统）**：跨国本地时间转换确属关键支撑；团队先用已有时间类+假数据把**核心域与早期迭代做成熟**；需求彻底明朗且确认无现成方案后，派一名**短期合同顶尖程序员**（不占用长期业务骨干）逆向适配 BSD Unix 公共领域时区库与 C 逻辑，写入库导入器，顺利集成交付。唯一小代价是短期抽调了一名高手。
   - **反面（保险理赔系统）**：连第一轮迭代和核心域原型都没做，就提前（a priori）派聪明新人从零打造“能应付一切情况的通用时区模型”，随后又把资深长期开发者拉下水；写出没人用、没法验的复杂代码，最终项目搁浅。事后看理赔时间多为参考数据（存本地时间+标签即可），就算转换也仅限北美简单时区；最惨重代价是**核心域被荒废、长期骨干错失保险业务沉淀**。
   - **两者共同做对的一点**：都把通用时区模块和核心域干净解耦，没有把航运或保险业务混进时区代码。
4. **【正反对比表】两份领域愿景声明示例** [PDF p.363]：
   - **航空订票系统**：该写的是“乘客优先级与灵活订票策略平衡、常旅客关系历史与大客户归属、乘客/代理/经理角色丰富关系模型、高效航线/座位检索与既有订票系统集成”；**不该写**的是“UI 易用性、Web/XML 转换层架构、客户端缓存彩色动画 Logo、5 秒视觉确认、安全框架鉴权实现”。
   - **半导体晶圆厂自动化**：该写的是“表示晶圆厂物料与设备状态以支持审计追踪与自动产品路由、明确不含人力资源但支持配方下载实现选择性工艺自动化、让人类管理者可理解工厂状态辅助决策”；**不该写**的是“用 Servlet 支持 Web、优先开源/Apache、独立 Web 服务器与单台专用应用服务器部署”。
5. **【正面案例】保险公司 200 页行业联盟文档的“荧光笔救场”** [PDF pp.366–367]：
   - 公司花重金买来 200 页厚重行业联盟领域模型，前任团队陷入学院派超抽象人/物/关系框架无法产出真实应用。管理层因沉没成本和权威光环拒绝大砍文档。Evans 放弃推倒重构，拉上懂业务的商业分析师，用**几张标签纸和黄色荧光笔**标出真正差异化的核心章节并给出导航，迅速启动精简原型跑出了真实业务功能——把“两磅废纸”变成了商业资产。
6. **【正面 + 演化案例】组织架构图与图遍历框架（含 Full Circle 闭环）** [PDF pp.369–371]：
   - 组织架构频繁需要回答“审批链上谁有权批准”“部门里谁能处理此事”→识别出**图论形式化模型（节点/边/遍历）**→外包人员实现只覆盖所需功能的轻量图遍历框架作为 `COHESIVE MECHANISM`，组织模型以声明式表达人=节点、关系=边，复杂图算法被隔离单测。
   - 配套提及第二例：`SPECIFICATION` 框架（封装比较与组合机制，让业务层声明式编写规约）[PDF p.370]。
   - **一年后的 Full Circle**：后续开发者认为单独分包导致对象数量与间接层得不偿失，把节点行为重新合并进组织实体的基类中，但**保留了声明式公开接口与内部封装**，获得比起点更深更清的模型。
7. **【例外案例】投行专有风险评级算法** [PDF p.371]：
   - 极度机密、构成核心壁垒的风险评级计算机制属于 `CORE DOMAIN` 本身（严密到连多数核心开发者都无权查看），说明并非一切机制都必须剥离。
8. **【完整重构案例】货运模型隔离核心（Cargo Shipping → `Delivery`）** [PDF pp.374–378，对应 Figure 15.2 / 15.3 / 15.4]：
   - 初始模型混杂在一起（Fig. 15.2）；若只看“财务底线”易误把计费发票当核心，对照愿景声明（“为一线运营提供更快速可靠履约工具”）将 `Billing` 定为支撑角色，抽出 `Delivery` 作为 `SEGREGATED CORE`（Fig. 15.3）。
   - 隔离过程催生两个模型优化：(a) 让 `Customer Agreement` 显式约束 `Handling Step`；(b) 务实地把 `Customer Agreement` 在订舱时直接挂到 `Cargo` 上，省去每次履约都要按角色查 `Customer` 再取协议的繁琐路径，从而把通用的 `Customer` 请出核心域。
   - 展示 `Leg` 的边界权衡：作者倾向极简核心，因 `Leg` 与 `Transport Schedule`、`Routing Service`、`Location`（皆非核心）更内聚而将其留在外围；但若核心故事大量围绕 `Leg` 展开，也应果断拉入核心并承担外围割裂的代价。
   - 收尾（Fig. 15.4）：将残余 `Shipping` 包后续整理为清晰的非核心模块，最终形成 **1 个隔离核心包 + 1 个通用子域 + 2 个领域支撑包**。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

结合 `origin/master`（2026-11-29 基线）、`docs/产品原则.md` 及亮圳红线（**只许删和修，不新增门禁或审查层**；**不准硬编码**；**不干预 `SLIM-1B`**；**以真实游玩验收为准**），本章几乎就是给《无限原野》当前架构困境量身定做的诊断书。

#### 4.1 可借鉴（战略认知与避坑警钟）
1. **直击当前两大核心病灶的“双反例镜像”**：
   - **“银团贷款系统”镜像**：本书 p.350–351 痛陈的“高手/算力扎堆外围优雅基建、核心业务空心化”，正对应《无限原野》游戏本体 ~1.4 万行而治理/验收工具曾膨胀到 6.2 万行、近 200 笔提交有 67% 未碰游戏代码/世界数据的严重资源错配。必须用“一切外围投入皆须以支撑核心域为理由”来校正后续派卡与算力（Opus/Sonnet/DeepSeek）分配——高档模型和主会话注意力应优先砸在核心玩法闭环，而非外围工具或规矩打磨。
   - **“保险理赔时区”与“敏捷风险管理陷阱”镜像**：本书 p.359–361 警示“没做出核心域端到端切片前，就先验地打造大而全的通用子系统”，精准命中了我们写了 35 卷 5.4 万行先期设计、铺了 64 个规则模块，却长期在 `world/actions/core.json` 里只有 2 个动作、大量 0 生产调用孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩、且推进 754 人第 6 天全城渴死的现状。**首要风险是“自由规则闭环能否真实运转并好玩”的领域建模风险，而不是横向铺全 64 个模块。**
2. **“通用 ≠ 可复用”精准治“过度抽象与过早完备”**：
   - 本书 p.360 提醒，像 `time_env/calendar.mjs`、`place/heightfield.mjs`、`economy/ledger.mjs` 这类通用支撑子域，只需实现当前可玩闭环需要的**自洽最小子集**，不要追求“覆盖未来九省 31 郡一切可能”的全通用设计——只需保证里面**不混入修仙/剧情硬编码特例**（守住不准硬编码红线）即可。
3. **“两步重构法”指导清理孤岛与修全城渴死**：
   - 面对 64 个规则模块和 `feat/s2-n1` 的 10.5s/天、第 6 天全城渴死问题，不能按“随便从哪开始全重构”铺开，也不能只给 60+ 种食饮打零散补丁；要按 p.382 追查痛点根因是否卡在**核心域及核心与支撑的接口**上（例如“行动提案/结算主链路”与 `body/`、`item/`、`sim/sim-tiers.mjs` 的衔接），咬牙先修通核心接口。
4. **Full Circle 务实观**：
   - 本书 p.371 的组织架构图回环案例告诉我们：如果某些为了“架构纯洁”强行拆出的薄层模块或空桩在真实游玩中只增加跳转成本（如 0 调用孤岛导出、空壳包装），大胆删减或内聚回核心实体并不丢人，只要保住清晰的声明式接口和规则层边界。

#### 4.2 可复用（直接落到真实目录/文件，严守“只删和修、不新增门禁或审查层”）
1. **直接复用 `docs/产品原则.md` 作为《无限原野》的 `DOMAIN VISION STATEMENT`（不另起新文档）**：
   - 现有 `docs/产品原则.md` 只有 31 行，已经具备“一页纸、聚焦价值主张（世界上最自由文字 RPG + 真实运转世界 + 规则引擎唯一真相 + 后果真实可追溯 + 派生/自由度/阶乘玩法）”的绝佳雏形。
   - **可落地的“修/删”动作**：直接修订精简 `docs/产品原则.md` 即可（删掉过时的开发过程琐碎条目或把已作废的旧条款清理干净，保留纯粹的领域愿景声明），绝不新增第二份愿景文件。
2. **用“荧光笔标记法（Flagged Core）”盘活 35 卷设计与 64 个规则模块（不新增文档层与门禁）**：
   - 面对 `docs/统一底层设计/`（35 卷 5.4 万行）和 `server-plugin/rules/`（64 文件），多 AI 换班最痛的是“进来不知道哪几块是真正的核心域、哪几块是外围支撑或未启用残渣”，就像 Evans 面对的 200 页保险联盟文档。
   - **【产品拍板】建议由亮圳明确当前阶段的 `CORE DOMAIN` 边界**（例如：核心域 = “自由动作提案解析→世界状态约束/前提派生→因果效果原语结算→角色日常生存/社交/世界时间推进闭环”，对应 `server-plugin/index.mjs` + `rules/act/` + `rules/body/` + `rules/sim/sim-tiers.mjs` + `rules/economy/` 主结算链 + `world/actions/` 与核心规则数据表；而 `place/heightfield.mjs`、`place/region-bake.mjs`、`time_env/calendar.mjs`、`gen/` 等归为支撑/通用子域）。
   - **极简落地方式**：无需新增任何审查工具或长篇文档，只需在已有入口文件（如 `CLAUDE.md` 或现有索引）里用不到 20 行的清单把 **核心域模块 / 通用支撑子域 / L0 内聚机制** 标清楚（`Flagged Core`），让换班的 Sonnet/DeepSeek/Opus 一眼分清主次，集中火力修核心、删 0 调用死桩。
3. **巩固 `server-plugin/kernel/` 作为纯粹的 `COHESIVE MECHANISMS`（模型提问题，机制做求解）**：
   - `server-plugin/kernel/`（目前 `files.json` 列有 15 项：`bytes.mjs`、`clone.mjs`、`det-math.mjs`、`error-codes.mjs`、`errors.mjs`、`handles/*`、`named-struct-match.mjs`、`named-structs.mjs`、`report.mjs`、`rx.mjs`、`types.d.ts`、`validate/types.mjs`）无领域语义，且 `rx.mjs`（表达式求值）、`det-math.mjs`（确定性数学）、`named-struct-match.mjs`（结构匹配）天然就是典型的**内聚机制**——规则层和数据表声明“what”（规则公式、结构体约束），内核机制解决“how”（确定性求值与匹配）。
   - **可落地的“修”动作**：保持 `kernel/` 严守 ≤15 文件与零领域语义；在修补 `rules/` 时，凡是规则模块里重复写的表达式计算、确定性数值运算或结构匹配代码，统一收敛回已有 `kernel/` 机制调用，不另造杂烩工具类，也契合“不准硬编码、调用已有公共部件”的红线。
4. **把成熟的支撑能力视作“已发表模型”的最小子集，严防业务杂质渗入**：
   - `server-plugin/rules/economy/ledger.mjs`（复式记账/双分录账本，源自会计学成熟形式化模型）、`rules/place/grid-geom.mjs`（几何计算）、`rules/time_env/calendar.mjs`（历法）属于典型的 `GENERIC SUBDOMAINS`。
   - **可落地的“修”动作**：修复其中缺陷时，严守“不留修仙特例痕迹”原则（不在 `ledger.mjs` 里特判某种丹药或某个动作，不在 `calendar.mjs` 里耦合剧情事件），只维护当前真实游玩需要的最小自洽子集。
5. **借鉴 `SEGREGATED CORE` 的“先抽干净核心、残渣缓处理”务实节奏**：
   - 当下无需强迫自己把 64 个 `server-plugin/rules/` 文件一次性全部重构得天衣无缝。先把支撑“首片真实可玩闭环”（白石镇+5 村 754 人正常吃喝住工交易、玩家自由行动与世界演化）的核心模块理顺、清理其中的 `E-ACT-WRITER-NOT-READY` 桩和死耦合；其余尚未进入可玩切片的模块（如远期 `polity/`、`transport/` 等）暂时保留现状或视情况删减无用孤岛，待后续竖切片推进时再处理。**【产品拍板】需确认哪些 0 调用孤岛规则模块可直接删除，哪些暂留冻结。**

#### 4.3 不适用 / 需警惕及理由
1. **【绝对禁止照搬】把“提炼文档作为流程门禁/审批层”** [PDF p.367]：
   - 书中提出“改动触及提炼文档时须团队协商与全员通告”。在《无限原野》当前“治理工具 6.2 万行远超游戏本体、亮圳明确下令**只许删和修，不新增门禁或审查层**”的背景下，**绝不能**把这一条演变成新的静态扫描器、CI 拦截规则、强制审批卡或又一份必须同步维护的官僚文档（如在 `tools/accept/` 或 `docs/审查/` 里再加一层“核心域变更审查”）。应只保留轻量人工共识，绝不加码治理机器。
2. **【暂不适用/警惕过早使用】急于重构出大而全的 `ABSTRACT CORE`（抽象核心）** [PDF pp.379–380]：
   - 书中明确警告 `ABSTRACT CORE` 是最激进、最耗大改的模式，且如果核心领域交互尚未通过真实游玩验证成熟，强行抽抽象接口极易滑向作者批评的“学院派框架构建”和“无意义的杂烩（meaningless mess）”。《无限原野》之前写 35 卷先期大架构的教训正是过早抽象——**在真实可玩竖切片彻底跑顺、玩家日常/生存/交易/演化真正闭环之前，不应再去大搞横向抽象核心重构。**
3. **【需结合多 AI 协作模式改造】“固定人类团队长期沉淀知识、禁止短期人员”** [PDF p.352]：
   - Evans 针对的是人类软件团队，“短期外包是漏水桶”的逻辑完全正确；但《无限原野》的开发模式天然是**多 AI 频繁换班（主会话 + Sonnet/DeepSeek/Opus）**，每次新会话本质上都是“零记忆的短期工”。
   - **警惕点**：如果不主动对抗这种结构性“漏水”，AI 就会不断重犯“写浅模块、凑假绿、漂移核心设计”的老毛病。对策不是堆更多规矩，而是把核心域做小、让代码本身（命名、数据表、核心模块边界）极度直观，并用极简的北极星 + 真实端到端试玩用例替代长篇累牍的历史文档，降低每次换班的认知负载。
4. **【谨慎看待】“外购现成子域 / 外包写通用子域+写大量验收测试”** [PDF pp.355–357]：
   - 一方面，本作要求确定性重放（`saveDigest` 逐字节一致）与零依赖轻内核，引入外部重型库风险极高（正好印证 Evans 自己说的“现成方案通常不值得折腾”）；
   - 另一方面，书中推荐给外包子域写大量自动化验收测试，在《无限原野》已有 700+ 测试文件、且出现“近 35 次合并 17 次被迫改旧验收测试、甚至按 bug 误差反算断言假绿”的当下，**切忌借口“测通用子域”继续膨胀脆弱的单测/验收题库**，测试重心应转向极简、防漂移的真实游玩端到端验证（如扩展 `tests/e2e/vertical-slice-smoke.test.mjs`），并且**绝不干预正在执行的 `SLIM-1B` 瘦身清理**。

---

<!-- unit:u09 pages:383-434 -->

# 《Domain-Driven Design: Tackling Complexity in the Heart of Software》精读笔记（u09）

> **阅读单元**：u09 —— Chapter Sixteen. Large-Scale Structure（Part 1 [PDF pp. 383–410] + Part 2 [PDF pp. 411–415]）/ Chapter Seventeen. Bringing the Strategy Together（PDF pp. 416–428）/ Conclusion（PDF pp. 429–434）  
> **版本与文本完整性说明**：Addison-Wesley 2003 第 1 版完整版（全书 446 PDF 页）。本单元原文仅标明 PDF 页码（`PDF pp. 383–434`），未保留纸书页眉页码，下文严格只标注精确 PDF 页码，不编造纸书页码。另需如实说明两处原文特征：① 所有图示（Figure 16.1–16.25、Figure 17.1–17.6）在文本提取中仅保留图题文字，不含图形细节；② `PDF p. 406` 中关于 `KNOWLEDGE LEVEL` 两个区别的段落（“The KNOWLEDGE LEVEL provides two useful distinctions...”）在原文中逐字重复出现了两次（属原电子版排版重印现象）；③ `PDF p. 410` 末尾与 `PDF p. 411` 开头在 SEMATECH CIM 案例中跨句衔接（原分块 Part 1 / Part 2 切分点），本章按完整章节整合梳理并清楚标注 Part 1 / Part 2 页码范围。

---

## Chapter Sixteen. Large-Scale Structure（大尺度结构，PDF pp. 383–415，含 Part 1 [pp. 383–410] 与 Part 2 [pp. 411–415]）

### 1. 本章具体在讲什么

本章解决战略设计中的第三大支柱问题：**即使系统已经按模块（MODULE）拆解、按限界上下文（BOUNDED CONTEXT）隔离、并做了精炼（Distillation），大型复杂模型依然可能因为模块数量庞大、设计风格各异而“只见树木不见森林”**。全章围绕“如何用一套跨越全局的高层概念与规则（即大尺度结构，Large-Scale Structure）在不扼杀局部灵活性的前提下建立整体可理解性”展开，具体脉络如下：

- **引子与核心问题定义（Part 1, PDF pp. 383–385）**：以“数千人独立协作织成艾滋病纪念被（AIDS Quilt）”开篇，随后讲述一家硅谷小公司开发卫星通信系统模拟器的真实经历——模块化之后反而难以看清全局故事，最终靠抽象出通信分层规则抬升复杂度上限。由此界定“大尺度结构”的概念、适用前提（中小型清晰系统不需要）与风险（不合适的结构弊大于利），并给出全章模式概览（Figure 16.1）。
- **演化秩序（Evolving Order，Part 1, PDF pp. 386–387）**：阐述大尺度结构最根本的元原则——既不能放任无序自由发挥，也不能在前期强加冻结架构（紧身衣），而必须让大尺度结构随应用与领域理解同步演化，保持可选、极简、容许显式标记的少数例外。
- **模式一：系统隐喻（System Metaphor，Part 1, PDF pp. 388–389）**：剖析极限编程（XP）中的系统隐喻模式，用 Ward Cunningham 的“防火墙”案例说明隐喻的双刃剑效应（直观但必然不精确、自带包袱）；并专节批判和建议废除 XP 社区中“朴素隐喻（Naive Metaphor）”这一误导性术语，指出通用语言（UBIQUITOUS LANGUAGE）本身就能承担该角色。
- **模式二：职责分层（Responsibility Layers，Part 1, PDF pp. 390–401）**：将分层架构（具体采用松弛分层系统 Relaxed Layered System）与职责驱动设计结合到宏观领域层。通过深入完整的“国际货运航运系统”案例，演示从两层（Operations / Capability）演化出三层（新增 Decision Support）、重构出 `Route Bias Policy`、处理危险品（HazMat）路由新需求时的架构权衡；最后总结选择分层的三大标准与企业软件中常见的五类职责层（Potential、Operation、Decision Support、Policy、Commitment）。
- **模式三：知识层（Knowledge Level，Part 1, PDF pp. 402–408）**：源自 Martin Fowler 的《分析模式》与 POSA 的反射（REFLECTION）模式，解决“实体角色与关系需要在安装期或运行期由用户灵活配置、却又必须受更高层规则约束”的难题。通过“员工薪资与养老金（Part 1 & Part 2）”两阶段案例，展示如何将隐含的元规则分离为 `Employee Type`、`Retirement Plan` 与重构浮现的 `Payroll`，并郑重警示知识层的滥用风险（元编程门槛、数据迁移难题），同时辨析它与职责分层的本质区别（双向依赖而非单向分层）。
- **模式四：可插拔组件框架（Pluggable Component Framework，Part 1–Part 2, PDF pp. 409–411）**：面向高度成熟、深层精炼的领域，在多个独立应用间提炼抽象核心（ABSTRACT CORE）与接入协议以实现组件互换。以半导体制造执行系统（MES）的 SEMATECH CIM 框架为例展示其威力，但也直言其致命代价：极难设计，且一旦冻结抽象核心，核心域的持续深化重构几乎被彻底冻住。
- **协作隐喻收束：艾滋病纪念被（AIDS Memorial Quilt）制作规则（Part 2, PDF pp. 411–412）**：摘录官方网站的拼布制作规范，直观展示“用极少数紧扣使命、集成尺寸（严守 3×6 英尺）与耐用折叠的简单规则，放手让四万块面板由数千人自由创作”的典范。
- **结构应该有多严格？（How Restrictive Should a Structure Be?，Part 2, PDF p. 413）**：探讨从极松散（系统隐喻）到极严格（可插拔组件框架）的约束光谱，用制造工厂与银行投资组合两个案例说明“低层向高层通信而不破坏单向依赖”的事件机制，告诫不要沉迷于用重型框架强行规训实现。
- **朝向契合结构的重构（Refactoring Toward a Fitting Structure，Part 2, PDF pp. 414–415）**：回应“大尺度结构是不是瀑布式前期架构回潮”的质疑，提出控制持续重构成本的四条路径：极简主义（Minimalism）、沟通与自律（融入通用语言）、重塑结构反而催生柔韧设计（皮夹克越穿越柔软的类比）、以及持续精炼为重构减负（Distillation Lightens the Load）。

---

### 2. 核心观点、原则与原话要点（附页码）

#### Part 1（PDF pp. 383–410）

1. **模块化、限界上下文与精炼各自有其边界，无法替代全局结构** `[PDF pp. 384–385]`
   - 模块化只是把设计切块，但模块过多时依然充斥各自为政的风格；限界上下文防止模型腐化，但不直接呈现系统全貌；精炼聚焦核心域，却仍需解释支撑子域与核心域之间的关系。
   - 若缺乏全局原则，开发者无法跨模块迁移经验，沦为狭隘的模块专家，最终导致持续集成瓦解、限界上下文碎片化。
   - 原话：*"In a large system without any overarching principle that allows elements to be interpreted in terms of their role in patterns that span the whole design, developers cannot see the forest for the trees."*（缺乏跨越全局的统筹原则，开发者便会只见树木不见森林。）
2. **大尺度结构的本质是“语言与规则”，而非代码产物或 UML 图** `[PDF pp. 384–385]`
   - 硅谷团队的分层不是代码里的模块或语法设施，而是约束模块和对象边界与关系的上位规则集。多数大尺度结构无法、也无需用标准 UML 表示，它提供的是关于设计的更高层沟通语言。
   - 原则原话：*"Devise a pattern of rules or roles and relationships that will span the entire system and that allows some understanding of each part's place in the whole—even without detailed knowledge of the part's responsibility."*（设计一套贯穿全系统的规则或角色关系模式，使人无需深究某部分的细节职责，也能理解它在整体中的位置。）
3. **不合身的结构不如没有；小系统无需强上** `[PDF pp. 385, 387]`
   - 原话：*"Large-scale structure can save a project, but an ill-fitting structure can severely hinder development."*；*"Unlike the CONTEXT MAP, a large-scale structure is optional."*；*"Because an ill-fitting structure is worse than none, it is best not to shoot for comprehensiveness, but rather to find a minimal set that solves the problems that have emerged. Less is more."*（与上下文地图不同，大尺度结构是可选的；不合身的结构比没有还糟，切忌求全，以最小规则集解决已暴露的问题，少即是多。）
4. **演化秩序（EVOLVING ORDER）：反对“无政府自由发挥”与“前期冻结紧身衣”两个极端** `[PDF pp. 386–387]`
   - 前期架构冻结假设会剥夺应用开发者的决策权，甚至剥夺编程语言本身的表达力；若改架构成了“惨烈的英雄之战（heroic battle）”，开发者很快就会把应用做笨以凑合架构，或干脆阳奉阴违绕过架构。
   - 原话：*"Let this conceptual large-scale structure evolve with the application, possibly changing to a completely different type of structure along the way. Don't overconstrain the detailed design and model decisions that must be made with detailed knowledge."*（让概念层的大尺度结构随应用共同演化，甚至在中途切换成完全不同的结构类型；切勿过度约束依赖细节知识才能做出的详细设计决策。）
   - 例外治理原则：`[PDF p. 387]` 允许存在少量例外，但**必须明确标记**，使开发者能默认其余部分遵循结构；若例外越来越多，说明结构该修改或废弃。
   - 反例警示：`[PDF p. 387]` 按应用任务（application task）或用例（use case）拆解领域层的做法会削弱面向对象范式。
5. **系统隐喻（SYSTEM METAPHOR）的双刃剑与“朴素隐喻”之谬** `[PDF pp. 388–389]`
   - 隐喻帮助抽象设计具象化，可近似映射跨多个限界上下文；但所有隐喻皆不精确且自带包袱（*"all metaphors carry baggage"*），如防火墙隐喻造成拦截不够精细、且对内部/无线局域网威胁毫无防备 `[PDF p. 388, Footnote 1: Ward Cunningham 讲座启发]`。
   - 原则原话：*"continually reexamine the metaphor for overextension or inaptness, and be ready to drop it if it gets in the way."*（持续审视隐喻是否过度延伸或失当，一旦碍事立即弃用。）
   - 批判“Naive Metaphor”：`[PDF p. 389]` 经过多轮知识消化（knowledge crunching）并与可运行软件紧密结合的成熟领域模型绝非“朴素”；反倒是“薪资处理像流水线”才更朴素。原话：*"The term naive metaphor should be retired."* 在 XP 的 12 项实践中，**通用语言（UBIQUITOUS LANGUAGE）**足以承担系统隐喻的职责。
6. **职责分层（RESPONSIBILITY LAYERS）的本质与三大判准** `[PDF pp. 390–391, 398–401]`
   - 仅按模块依赖画出的临时分层（ad hoc layering, Figure 16.2）不能提供模型洞见；必须把**分层**（具体采用 Buschmann et al. 1996 p.45 的**松弛分层系统 RELAXED LAYERED SYSTEM**，允许上层访问任意下层而非仅紧邻下层）与**粗粒度职责驱动设计**结合。
   - 选层决策不是技术决策，而是业务建模决策（如 `Customer` 放哪层取决于企业是做一次性包裹还是长期大客户关系 `[PDF p. 393]`）。
   - 保持全局一致有时需要接受局部设计的适度妥协（如危险品路由中把策略收集移给 `Router` 而非 `Cargo` `[PDF p. 398]`）。
   - 好分层的三大特征 `[PDF p. 398]`：
     1. **讲故事（Storytelling）**：传达领域基本现实与业务优先级；
     2. **概念依赖（Conceptual dependency）**：上层概念以下层为背景才有意义，下层可独立存在；
     3. **概念轮廓（CONCEPTUAL CONTOURS）**：容纳不同变化速率与变化来源之间的剪切点（shearing points）。
   - 层数红线与规则引擎警告 `[PDF pp. 399–401]`：层数**超过四层或最多五层就会变得笨重**，大尺度结构本身必须被“狠狠精炼（*ferociously distilled*）”；若政策层（Policy）用规则引擎实现，务必严守与对象模型同一套领域模型，否则要么复杂度暴涨、要么对象被做笨。
7. **知识层（KNOWLEDGE LEVEL）不是“层”，而是领域内的定向反射，必须克制使用** `[PDF pp. 402, 405–408]`
   - 引用 Martin Fowler 定义：`[PDF p. 402]` *"[A KNOWLEDGE LEVEL is] a group of objects that describes how another group of objects should behave."*
   - 应对两难：静态死模型无法适应组织变化（逼迫用户挪用字段、破坏语义），完全无约束的通用模型又无法强制企业政策。
   - 与 POSA 反射（REFLECTION）对照 `[PDF p. 406, Footnote 2]`：Fowler 的 `Knowledge Level / Operations Level` 对应 POSA 的 `Meta Level / Base Level`；关键在于**知识层与运作层之间存在双向依赖**，因此绝非职责分层的一种，且可与其他大尺度结构正交共存 `[PDF pp. 405, 408]`。
   - 两个限定 `[PDF p. 406]`（注：此段在原文 p.406 排版重复出现两次）：① 聚焦业务应用领域，用**普通业务对象**构建，严禁用 Java/CORBA 等编程语言内置反射机制去实现；② **不追求完全通用**，像 SPECIFICATION 一样提供专门约束集合，更简洁且表达意图。
   - 严厉红旗警告 `[PDF pp. 406–407]`：*"Like all powerful ideas, REFLECTION and KNOWLEDGE LEVELS can be intoxicating. This pattern should be used sparingly."*（反射与知识层极易令人陶醉，必须慎用。）过度复杂的知识层会逼迫配置用户变成“元程序员（meta-level programmer）”，且并未消除数据迁移问题，对设计者前瞻所有未来用户配置的鲁棒性要求极高。
8. **可插拔组件框架（PLUGGABLE COMPONENT FRAMEWORK）的严苛门槛与冻结代价** `[PDF pp. 409–410]`
   - 本质：在共享内核（SHARED KERNEL）或发布语言（PUBLISHED LANGUAGE）之上提炼抽象核心（ABSTRACT CORE）作为中心枢纽，组件内部可隐藏各自独立的限界上下文。技术框架（如 CORBA）是次要的，单进程 Java 程序也能用此概念结构。
   - 致命缺点与禁令：无法在不破坏所有组件协议的前提下修改抽象核心，导致**核心域持续重构与深化洞见几乎停摆**（*"the process of continuous refinement of the CORE, refactoring toward deeper insight, is more or less frozen in its tracks"*）；因此**“绝不应该是项目的第一个大尺度结构，也不应该是第二个”**（*"should not be the first large-scale structure applied on a project, nor the second"*），通常须在同领域做完多个专用应用后才具备成熟度。

#### Part 2（PDF pp. 411–415）

9. **规则严格度的取舍：概念一致性高于框架规训** `[PDF p. 413]`
   - 更严格的结构（如统一跨层事件通信协议）能提升一致性，但可能牺牲灵活性、难以跨异构技术栈的限界上下文推行。
   - 警示原话：*"So you have to fight the temptation to build frameworks and regiment the implementation of the large-scale structure. The most important contribution of the large-scale structure is conceptual coherence, and giving insight into the domain. Each structural rule should make development easier."*（必须抵制构建重型框架去强行规训大尺度结构实现的诱惑；大尺度结构最大的价值在于概念连贯性与领域洞见，每一条结构规则都应让开发更轻松。）
10. **低层（运作层）必须无条件记录客观现实，通过事件而非反向依赖通知高层** `[PDF p. 413]`
    - 工厂地面总会出错（零件放错机器），运作层必须无条件接受事实（reflect the world as it is），绝不反向依赖策略层；通过状态变更事件让策略层监听并响应纠偏。
11. **大尺度结构易腐化，靠通用语言与团队自律而非功能测试维持** `[PDF p. 414]`
    - 大尺度结构通常不显式体现在代码中，功能测试也不依赖它，加之概念较抽象，若缺乏全员持续自律极易退化；普通零散讨论不够，必须将结构术语与关系融入**通用语言（UBIQUITOUS LANGUAGE）**并坚持不懈地使用。
12. **反复朝向更好结构重构，反而让设计像皮夹克一样愈发柔韧（Supple Design）** `[PDF pp. 414–415]`
    - 经验观察：已有大尺度结构（哪怕要换成另一种结构，如从隐喻换成分层，甚至经历过两轮结构演进）的系统，比毫无结构的系统**更容易改造**。
    - 皮夹克类比：`[PDF p. 415]` 新皮夹克僵硬不适，穿几天后手肘变软、肩膀舒展，数月后柔韧合身；模型经受多次良性重构后，主要变化轴线被识别并柔性化，稳定部分被简化，领域的深层概念轮廓自然浮现。
13. **精炼（Distillation）为大尺度重构减负，且精炼原则同样适用于结构本身** `[PDF p. 415]`
    - 把机制、通用子域从核心域剥离（例如让通用子域整体落入单一职责层或单一组件中），能大幅缩减结构演化时的改动面；大尺度结构本身也应从肤浅的初始划分不断精炼为锋利清晰的深层抽象。

---

### 3. 书里给的具体做法、步骤与案例

1. **案例 1：硅谷卫星通信系统模拟器（发现与协同演化职责分层）** `[PDF pp. 383–384]`
   - **背景**：模块拆得很细但数量庞大，团队靠口头沟通勉强维持却濒临理解极限；否决了“换分包、写总览文档、画新类图视图”等表面花招（gimmicks）。
   - **做法**：顺着团队口述的“系统故事”，定义底层（物理基础设施：节点间比特传输）、分组路由层（数据流导向）等概念层；随后开展**双向协同重构**——重新界定模块使之不跨层、拆分对象职责使其单一归属某一层，同时用动手重构的反馈反过来修正层的定义，直至层、模块、对象三者贴合。
2. **案例 2：国际货运航运系统的深度分层演进（含正反设计对比）** `[PDF pp. 392–398]`
   - **初始模型**：路由货物模型（Figure 16.3–16.4）。
   - **第 1 步（识别两层）**：发现“运输时刻表”可独立于货物讨论，而“追踪货物”离不开运输工具 → 拆出 **Operations（运作层：`Cargo`、`Route Specification`、`Itinerary`）** 与 **Capability（能力层：`Transit Leg`）**；基于“长期大客户复购”这一业务现实将 **`Customer`** 归入能力/潜能层；为了消除违背分层方向的双向关联，给 `Cargo REPOSITORY` 增加按 `Customer` 查询所有 `Cargo` 的方法（Figure 16.5–16.6）。
   - **第 2 步（演化出第三层与重构不协调属性）**：试验数周后发现 `Router` 服务不属于当前运作事实，而是辅助变更计划 → 增设 **Decision Support（决策支持层）**；此时立刻暴露出 `Transport Leg` 上的 `is preferred`（偏好自有/合作船只）属性错位——它属于决策策略而非运输能力 → 提炼为独立的 **`Route Bias Policy`**，使模型语义更纯正（Figure 16.7–16.8）。
   - **第 3 步（指导新需求：危险品 HazMat 路由正反对比）**：
     - *反例（破坏分层）*：`Cargo`（运作层）拥有 `Route Specification` 和 `HazMat` 编码，直接调用 `HazMat Route Policy Service`（决策支持层）——违背分层单向依赖（Figure 16.9–16.10）。
     - *正例（遵循分层）*：将收集策略的职责交给 `Router`（决策支持层），适当扩展 `Router` 接口传入策略所需对象（Figure 16.11–16.12）。作者坦承两方案各有优劣，但为了全局一致性甘愿做适度局部妥协。
   - **工具建议** `[PDF p. 395]`：若代码是最终设计文档，可辅以按层浏览或列出类的轻量报告工具。
3. **五类可参考的企业领域职责分层模板** `[PDF pp. 399–401]`
   - **Potential（潜能/能力层）**：“我们能做什么？”（固定资本、人力、供应商合同）。
   - **Operation（运作层）**：“我们正在做什么？”（现实活动与卖出内容，依赖 Potential）。
   - **Decision Support（决策支持层）**：“应采取什么行动或设定什么策略？”（分析与辅助/自动决策，常可独立为数据仓库限界上下文实现分阶段上线）。
   - **Policy（策略层）**：“规则与目标是什么？”（被动约束，通过方法参数或 STRATEGY 模式传入低层，或以共享同模型的规则引擎实现；工厂自动化示例见 Figure 16.13）。
   - **Commitment（承诺层）**：“我们向客户承诺了什么？”（金融/保险领域常合并 Potential 至 Operations 并突显 Commitment，兼具 Policy 的目标导向与 Operations 的动态演进特征；投行示例见 Figure 16.14）。
4. **案例 3：员工薪资与养老金系统（发现与提炼知识层，Part 1 & Part 2）** `[PDF pp. 402–408]`
   - **旧模型（过约束，Figure 16.15–16.16）**：把时薪/月薪与养老金计划写死绑定，无法满足“行政人员拿时薪但入固定收益养老金计划”的新政策。
   - **反例提案（欠约束，Figure 16.17–16.18）**：彻底去掉约束让每个员工任选养老金计划，被管理层否决（无法防止错配给保洁员或漏配个别行政人员）。
   - **第 1 次重构（显化 Type 对象，Figure 16.19–16.20）**：将隐含的“职位”提炼为 `Employee Type`，规定超级用户维护 `Employee Type`（政策），普通人事专员维护 `Employee` 并指向某 `Employee Type`。
   - **第 2 次重构（显化知识层触发深层洞见，Figure 16.21–16.23）**：通过观察“受限编辑权限”和“物—物类型”特征识别出隐含的知识层；画线分隔后立刻发现口头通用语言说的是“员工类型关联养老金计划和薪资制（payroll）”，但模型里根本没有 `Payroll` 对象（被混在 `Employee Type` 里）——于是抽离出独立的 `Payroll` 概念，令模型与语言严丝合缝。
5. **案例 4：SEMATECH CIM 半导体制造执行框架** `[PDF pp. 410–411]`
   - 针对晶圆批次（lots）流经数十家厂商、数百台设备的 MES 集成难题，产业联盟定义抽象核心接口（如 `Process Machine`，Figure 16.24）及宿主交互协议（Figure 16.25），底层依托 CORBA 处理持久化/事务/事件，实现跨厂商组件即插即用。
6. **案例 5：艾滋病纪念被（AIDS Memorial Quilt）极简协作规范** `[PDF pp. 411–412]`
   - 只规定三类关键约束：① 使命聚焦（每块仅纪念 1 人，写明姓名及可选生卒年/家乡）；② 严格集成尺寸（锁边成品**必须严格 3×6 英尺 / 90×180 厘米**，预留 2–3 英寸缝边，不会锁边可由组织代缝）；③ 耐用与折叠友好（必须缝制禁胶水、中厚无弹棉布、禁粘腻膨胀颜料、禁易撕裂织物的玻璃/亮片/过厚物件、照片避开中线折痕）。其余艺术表达完全交由参与者自由发挥。
7. **案例 6：制造工厂与银行资产配置的跨层事件通信** `[PDF p. 413]`
   - 工厂零件误入错误机台（运作层无条件记录事实）→ 发射状态变更事件 → 策略层监听违规事件并触发动作（转入返修或报废），或向更高层发事件。
   - 银行资产市值变动（运作层）→ 组合比例超出配置上限（策略层监听）→ 触发交易员告警调仓。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“演化秩序 + 极简主义”取代先期冻结的大蓝图**：仓库当前已有 35 卷 5.4 万行 `docs/统一底层设计/` 与 64 个 `server-plugin/rules/` 文件，但 `world/actions/core.json` 一度仅 2 个动作，这正是 Evans 警告的“前期大架构紧身衣”与“为尚不存在的需求过度设计”。应允许大尺度结构随白石镇+5 村首片竖切片的真实试玩逐步演化，先只保住最核心的 3–4 条概念分层/边界，把无用桩代码（如 `E-ACT-WRITER-NOT-READY`、0 生产调用孤岛导出）果断删掉。
  2. **职责分层的“单向依赖 + 运作层如实记录现实 + 变化速率剪切点”**：与《无限原野》“规则引擎是唯一真相”“行为先发生、后定效”高度契合。`server-plugin/kernel/`（L0 确定性原语，无领域语义）与 `world/`（世界设定表）作为底座，世界客观运行与守恒账本（`body/`、`economy/ledger.mjs`、`place/`、`time_env/`、`item/`）作为事实运作层，必须无条件记录已发生的世界状态，不能反向依赖上层决策（如 NPC 策略、AI 提议、法度干预 `polity/`）；上层行为后果（如违法、传闻、记忆连锁）通过因果来源事件向上触发，完全契合 PDF p. 413 的工厂/银行事件机制。
  3. **知识层思想与亮圳“不准硬编码”红线的深度对照**：`world/ontology/dimensions/*.json`、`world/actions/core.json`、`world/rules/` 搭配 `server-plugin/rules/load/registry.mjs`、`rx-compile.mjs` 与 `kernel/rx.mjs`，本质上就是在构建“知识层（数据表定义规则/品种/属性）+ 运作层（运行时世界状态与个体）”的双层结构，避免为燕麦粥、卖柴、盐各写特例分支。但同时必须吸取 Evans 对知识层的严厉警告：元规则不能过度隐晦复杂——`feat/s2-n1` 中因 60+ 种食饮缺 `material` 导致 754 人第 6 天全城渴死，正是知识层契约晦涩、缺少简洁显式约束的典型症状。
  4. **靠通用语言与重构自律，绝不靠重型框架和静态门禁强推结构**：Evans 明确指出功能测试管不住大尺度结构，也反对建造重型框架规训实现。对应《无限原野》正在推进的 `SLIM-1B` 治理瘦身：清理膨胀的 `tools/accept/` 后，**绝不新增任何新的架构扫描器或门禁层**，而是把极简清晰的分层与职责约定融入模块命名与简短 `CLAUDE.md` 词汇中。

- **可复用**
  1. **松弛分层（Relaxed Layered System）+ 显式例外标记**：梳理 `server-plugin/rules/` 下 17 个子目录（64 文件）的依赖关系时，直接采用松弛分层（上层可直接调用任意下层原语，不造多余中转浅模块），将 `kernel/` → 世界底座/守恒事实 → 行为结算（`act/`、`travel/`、`social/`）→ 调度与高层自治（`sim/sim-tiers.mjs`、`polity/`）理顺；对暂时存在的少量历史跨层调用只做显式注释标记，若例外过多则直接删改模块或修正边界。
  2. **“员工类型 vs 薪资单”隐含概念排查法**：在排查 `server-plugin/rules/` 与 `world/` 之间潜在硬编码或概念混杂时，按“谁改得频繁（运行时运作态）vs 谁按世界设定配置（知识态）”画一条线，能迅速暴露被揉在一起的隐含领域概念，同时确保修复落在规则层或原语层。
  3. **艾滋病纪念被式的极简集成契约**：`server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot`）与 `client/`、`tools/host/serve.mjs` 以及可选 LLM 理解/叙述层之间，只需守住极少数硬核集成尺寸（如确定性 `saveDigest`、结构化动作提案接口、钱物守恒不变量），把玩法内容扩展交给 `world/` 数据表自由生长。
  4. **精炼减负（Distillation Lightens the Load）**：把纯通用支撑设施（如 `place/grid-geom.mjs`、`gen/sample.mjs`、`kernel/det-math.mjs`、`kernel/save.mjs`）清晰归位到独立底层模块，避免核心玩法结算（`act/`、`body/`、`economy/`）迭代时牵连无关基础设施。

- **不适用/需警惕及理由**
  1. **严禁当前引入“可插拔组件框架（Pluggable Component Framework）”**：Evans 明确忠告它绝不能是第一或第二个结构，因为冻结 `ABSTRACT CORE` 会立刻冻死核心域的深化重构。《无限原野》连首片白石镇+5 村的完整游玩闭环都尚未定型，如果提前去造“通用玩法插件大框架”或为未来百万人口预留僵硬插件协议，会直接锁死迭代、制造更多 0 调用孤岛。
  2. **警惕知识层滑向过度元编程**：`kernel/rx.mjs` 表达式引擎与各类 `world/` JSON 维度表已具元层能力，切忌把本来该用清晰 JS 原语写明白的领域规则也全塞进 JSON 表达式里，否则无论是人类还是 AI 改世界数据都会变成高危“元编程”。**哪些玩法要素放进 `world/` 知识层数据表、哪些固化为规则引擎原语**，涉及自由度与维护成本权衡，关键边界需「产品拍板」。
  3. **切忌生搬硬套企业软件的 5 个标准职责层或硬造系统隐喻**：《无限原野》是修仙开放世界模拟，不是货运物流或投行系统，强套 `Commitment` / `Decision Support` 层或生造不贴切的比喻只会引入语义包袱；且当前游戏本体仅约 1.4 万行，大尺度结构是**可选的**，能靠清晰模块+竖切片讲明白的绝不强行拔高。
  4. **严守红线——绝不为大尺度结构新增门禁/检查器**：虽然 Evans 在 PDF p. 395 顺口提到“有按层浏览或报告类的工具会有帮助”，但在《无限原野》当前“只许删和修，不新增门禁或审查层”的硬纪律下，**严禁**借此在 `tools/accept/` 里新增分层依赖检测器或审查规则。

---

## Chapter Seventeen. Bringing the Strategy Together（将战略融为一体，PDF pp. 416–428）

### 1. 本章具体在讲什么

前两章（上下文映射、精炼）与第十六章（大尺度结构）分别介绍了战略设计的三大工具，本章回答的是**落地统筹问题**：三者如何协同配合？开工第一步该做什么？战略究竟该由谁来制定？如何避免大架构走向僵化与失败？全章脉络如下：

- **大尺度结构与限界上下文的结合（PDF pp. 417–420）**：阐述上下文、精炼、大尺度结构三者互补而非互相替代（Figure 17.1）。展示大尺度结构的两种作用尺度——局限在单个限界上下文内部以抬升单模型复杂度上限（Figure 17.2），或跨越多个限界上下文去组织整张上下文地图（Figure 17.3）；给出包容遗留系统的务实做法（承认其跨层事实，或通过 FACADE 按单层暴露服务，Figure 17.4），以及在全局地图与局部上下文同步套用同一套分层的案例（Figure 17.5），同时警告各上下文各立山头会侵蚀统一性。
- **大尺度结构与精炼的结合（PDF p. 421）**：说明大尺度结构能厘清核心域模块与通用子域之间的关系（Figure 17.6）；更进一步，当系统被切分为大量限界上下文时，**大尺度结构本身往往就承载着核心域最关键的业务洞见**。
- **评估先行（Assessment First，PDF p. 422）**：给出开展战略设计前的 6 项现状诊断问题，强调起点永远是不完美的（“你现在对项目的了解比未来任何时候都少”），先借初步答案找准最紧迫的行动点，再持续迭代更新上下文地图与领域愿景声明。
- **谁来制定战略？（Who Sets the Strategy?，PDF pp. 423–424）**：直接否定传统“高高在上的天降架构”，介绍两种实践有效的组织模式：① **从应用开发中涌现的结构**（XP 自律团队 + 贴身写码的非正式教练/协调者，或少数平等团队的非正式代表委员会）；② **以客户（应用团队）为中心的架构组**（组织图上虽像传统架构组，但日常行为完全不同——平等协作、共同探索模式、亲手弄脏双手写代码）。
- **战略设计决策的六大要义（Six Essentials for Strategic Design Decision Making，PDF pp. 425–427）**：提炼出决定战略成败的六条铁律——决策必须触达全员、决策过程必须吸收一线反馈、计划必须允许演化、架构组绝不能抽干所有顶尖人才、战略设计需要极简与谦卑、对象是专才而开发者应是通才。
- **同样适用于技术框架（The Same Goes for the Technical Frameworks，PDF p. 427）**：指出上述原则同样适用于技术基础设施/框架，并单独痛批一种必毁框架的傲慢心态——**“别写给傻瓜用的框架（Don't write frameworks for dummies）”**，给出区分“合理封装技术细节”与“居高临下防呆包办”的试金石。
- **警惕总体规划（Beware the Master Plan，PDF pp. 427–428）**：压轴大段摘引建筑师 Christopher Alexander 等人 1975 年经典著作《俄勒冈实验》（*The Oregon Experiment*, pp. 16–28），深刻剖析总体规划（Master Plan）为何必然制造死板的极权秩序、过时失效并疏离社区，主张以共享原则指导每一次**渐进生长（piecemeal growth）**，孕育真正适应现实的**有机秩序（organic order）**。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **战略设计三支柱（上下文、精炼、大尺度结构）互补共生，互不可替代** `[PDF pp. 417, 421]`
   - 大尺度结构既可内嵌于单一限界上下文（抬升单模型复杂度天花板），也可横跨整张上下文地图（界定多上下文的角色与关系）。
   - 在多限界上下文的大型项目中，单个核心域对象未必在全局有意义，此时**大尺度结构本身就是核心域的核心洞见之一** `[PDF p. 421]`。
2. **包容遗留系统而非因噎废食；慎防各上下文结构碎片化** `[PDF pp. 418–420]`
   - 遇到不服从分层的遗留系统，无需放弃分层，只需如实标注该遗留系统跨越了哪几个职责层（这本身就精炼刻画了其作用域）；若通过 FACADE 访问，尽量让 FACADE 暴露的每个服务落入单一职责层 `[PDF pp. 418–419]`。
   - 虽然每个限界上下文是独立命名空间，但若相邻上下文各自采用不同结构，会削弱大尺度结构作为全项目统一概念语言的价值 `[PDF p. 420]`。
3. **评估先行：承认初始认知最低，以诊断启动迭代** `[PDF p. 422]`
   - 原话：*"You know less about this project right now than you ever will in the future."*（你此刻对这个项目的了解，比未来任何时候都要少。）不要等待完美答案，先回答 6 个现实问题，识别最紧迫动作，随进展不断修订产物。
4. **摒弃“天降神谕（wisdom-from-on-high）”式前期架构，走向一线涌现或平等协作** `[PDF pp. 423–424]`
   - 无论叫什么头衔，主导战略的人必须亲近应用代码、动手做实验（*"getting their hands dirty"*），充当倾听者、仲裁者与沟通者，而非唯一的点子来源。
5. **战略设计决策六大要义（Six Essentials）** `[PDF pp. 425–427]`
   - **① 决策必须触达全员（Decisions must reach the entire team）** `[PDF p. 425]`：管理层授予的官方权威往往无效，象牙塔架构师因缺乏实战反馈而产出不切实际的方案，最终只会被开发者无视或绕过（*"ignored or bypassed"*）。看重开发者与战略的真实关系，胜过管理权威。
   - **② 决策过程必须吸收反馈（The decision process must absorb feedback）** `[PDF p. 425]`：最深的领域与项目理解只在应用开发团队手中；战略设计本身不写大量代码，因此必须建立紧密反馈环（如让架构组成员轮岗进应用开发组）。
   - **③ 计划必须允许演化（The plan must allow for evolution）** `[PDF pp. 425–426]`：预先定死太多决策会捆住本就艰难的应用开发团队；坚持 EVOLVING ORDER，在应对障碍与发现意外机会时生长出创新。
   - **④ 架构组绝不能抽干所有最聪明的人才（Architecture teams must not siphon off all the best and brightest）** `[PDF p. 426]`：把高手全抽进精英架构/基础设施组，只留最弱的设计师去写应用，是必败布局——哪怕架构绝妙，应用组也无力承接；同时架构组往往缺少技术稍弱但领域经验最丰富的老兵与领域专家。对策：每个应用组都须有强设计师，战略组须有领域知识，甚至让架构组保持**兼职（part-time）**。
   - **⑤ 战略设计要求极简与谦卑（Strategic design requires minimalism and humility）** `[PDF p. 426]`：脱离一线的架构师容易因热情高涨而“好点子套好点子”，造出适得其反的过度架构。
     - 警句原话：*"The truth is, almost everything gets in the way of something, so each element had better be worth it. Realizing that your best idea is likely to get in somebody's way takes humility."*（真相是，几乎每一样东西都会挡住别的东西的路，所以每个元素都必须值回票价。意识到你最得意的主意很可能正挡在别人的路上，这需要谦卑。）
   - **⑥ 对象是专才，开发者是通才（Objects are specialists; developers are generalists）** `[PDF pp. 426–427]`：软件里追求对象职责单一、低耦合，但绝不能把团队也切割得像对象一样井水不犯河水。
     - 原话：*"A good project has lots of people sticking their nose in other people's business. Developers play with frameworks. Architects write application code. Everyone talks to everyone. It is efficiently chaotic. Make the objects into specialists; let the developers be generalists."*（好项目里大家会互相插手彼此的事——开发者折腾框架，架构师写应用代码，人人互通，这是一种高效的混沌。）
     - 补充警示：`[PDF p. 427]` 区分“战略设计”与“应用设计”两种活动，不等于划分两类人；过度分工（懂设计的不懂业务、懂业务的不懂技术）会抽干 DDD 的生命力。
6. **技术框架亦同，严禁“写给傻瓜用的框架（Don't write frameworks for dummies）”** `[PDF p. 427]`
   - 假设应用开发者不够聪明、试图靠层层封装哄骗防呆，既低估了应用开发难度，又在开发者与工具之间竖起高墙，还会毒化团队关系（作者坦言曾在这种傲慢团队里每次沟通都替团队道歉，且从未成功改造过这样的团队）。
   - 判别试金石：`[PDF p. 427]` 问问框架设计者对使用者怀有怎样的期待——若对框架使用者抱有**高度尊重**，通常就在正轨上；若把对方当傻瓜，则必然走偏。
7. **警惕总体规划（Beware the Master Plan）：总体过细而细节不足，必然走向僵化与疏离** `[PDF pp. 427–428]`
   - 引自 Alexander et al. (1975)《俄勒冈实验》核心论点：
     - 总体规划制造的是**极权秩序（totalitarian order）**而非**有机秩序（organic order）**，无法适应社区自然且不可预测的变化，迅速过时被弃用；即便被遵守，也像“给儿童填色书填色（*filling in the colors in a child's coloring book*）”，最好也只能产出平庸（banal）的结果。
     - 经典悖论原话：*"Thus, as a source of organic order, a master plan is both too precise, and not precise enough. The totality is too precise: the details are not precise enough."*（作为有机秩序的源泉，总体规划既过于精确，又不够精确：在总体上过于精确，在细节上不够精确。）
     - 心理恶果：总体规划会**疏离成员**，因为所有重要决定早已被替他们做完了。出路是用一组共享原则指导每一次**渐进生长（piecemeal growth）**。

---

### 3. 书里给的具体做法、步骤与案例

1. **大尺度结构与上下文地图/遗留系统的四类组合画法** `[PDF pp. 417–420]`
   - 单上下文内分层（Figure 17.2）；
   - 跨多上下文施加统一分层（Figure 17.3）；
   - 标注遗留系统跨越多层（Figure 17.4），并用 FACADE 把遗留系统的对外服务逐一收敛到单一职责层内；
   - 全局上下文地图与内部上下文采用同一套分层，同时把老系统 `Shipping Coordination` 当作未分化整体如实呈现（Figure 17.5）；
   - 将核心域（粗体）与通用子域模块叠绘进职责分层图中（Figure 17.6），清晰看出核心与支撑的关系。
2. **战略设计启动前 6 步现状评估清单（Assessment First）** `[PDF p. 422]`
   1. 画出**上下文地图（CONTEXT MAP）**——能画一致，还是存在模糊地带？
   2. 审视项目的**语言使用**——是否存在通用语言？表达力够不够支持开发？
   3. 认清**什么最重要**——核心域明确了吗？有领域愿景声明（DOMAIN VISION STATEMENT）吗？能写出来吗？
   4. 检查**技术栈**——是在助力还是在阻碍模型驱动设计？
   5. 评估开发者**技术设计能力**是否达标？
   6. 评估开发者对**领域本身**是否了解、是否有兴趣？
3. **两种可行的战略推进组织实操** `[PDF pp. 423–425]`
   - **一线涌现 + 轻量代表机制**：小团队由亲手写码的教练/自然领袖把关一致性；多支平等且能力相当的紧密团队，由各团队代表组成非正式委员会讨论各自在应用中发现的结构提案，决定采纳、修改或搁置。
   - **客户导向架构组 + 轮岗反馈环**：书中给出了一个具体真实案例 `[PDF p. 425]`——作者共事过的一个技术架构组，**定期把架构组成员轮岗派驻到正在使用其框架的各个应用开发组中**，一方面把一线落地的真实痛点带回架构组，另一方面把框架微妙的使用心得直接传授给应用开发者。
4. **框架设计态度自检法** `[PDF p. 427]`
   - 检验某项封装是“解放繁琐的利器”还是“防呆牢笼”：直接询问设计者“你预期使用这个框架/组件的人是什么水平？”，看其是否高度尊重使用者。
5. **《俄勒冈实验》城市与校园建筑类比** `[PDF pp. 427–428]`
   - 对比剑桥大学历经数百年渐进形成的深层和谐秩序与俄勒冈大学试图靠一张静态总体规划图“把未来建筑插进预定槽位”的失败风险，提出以全员共享的演化原则指导每一次局部建设。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **《俄勒冈实验》对“总体规划（Master Plan）”的解剖，直接命中《无限原野》最大历史病根**：仓库里 35 卷 5.4 万行 `docs/统一底层设计/` 与 126 条 `docs/审查/现行有效裁定.json`，正是典型的“总体上过分精确、细节上不够精确”的 Master Plan——提前把九省 31 郡的宏大蓝图画满，结果真落到白石镇+5 村游玩细节时，`world/actions/core.json` 一度只剩 2 个动作，规则层堆出大量 0 调用孤岛与桩，测试反复因脱离现实被迫改旧断言甚至按 bug 误差反算假绿。转向以共享北极星（`docs/产品原则.md`）指导**竖切片渐进有机生长（piecemeal growth）**，完全对症。
  2. **战略决策六大要义精准照出多 AI 协作与研发治理的症结**：
     - *象牙塔规则必然被绕过*：过去主会话一刀切禁止碰代码、靠 6.2 万行 `tools/accept/` 静态门禁和繁文缛节管代码，结果静态门禁被靠搬进豁免文件绕过（如 `handles.mjs` 中文正则），近 200 笔提交中 67% 没碰游戏本体。主会话必须亲自读 diff、亲测真实游玩，而不是做文档转发器或远程裁判。
     - *不要把最强力量全抽去干架构/审卡/门禁*：对照多模型分工（Opus / Sonnet / DeepSeek / Haiku），核心玩法建模与关键引擎修改本身就是最需要高级设计力的地方，不能把强模型全耗在写设计卷和审卡上、却把复杂领域逻辑丢给弱上下文模型凑单测。
     - *极简与谦卑（“几乎每样东西都会挡住别的东西”）*：直接支撑当前正在跑的 `SLIM-1B` 瘦身行动——把互抄打架的规矩、冗余验收器、过时设计卷大胆删减，每一条留下的规则都必须证明自己让做游戏更轻松。
     - *对象是专才，开发者是通才*：警惕 AI 派卡流水线过度割裂（出题的不管玩、写码的只看局部卡、审卡的不跑游戏），要围绕端到端可玩切片建立全局闭环感知。
  3. **痛批“写给傻瓜用的框架（Don't write frameworks for dummies）”**：反思过去用上百条裁定、复杂派活卡头（`docs/派活卡头规矩.md`）与重型扫描门禁把写码者当成“不盯紧就会写错的填色工人”的治理惯性——这不仅挡住了高效修改游戏本体的路，还制造了大量对抗式绕过。应把 `server-plugin/kernel/` 保持为锋利、干净、少于 15 文件的确定性原语工具箱，用清晰契约与真实试玩反馈替代防呆围栏。

- **可复用**
  1. **6 项“评估先行（Assessment First）”开工体检表**：在启动下一条核心游玩竖切片前，主会话可直接用这一页纸 6 问快速盘点（不写任何新工具脚本）：
     - ① 上下文边界清晰吗（`kernel/`、`rules/`、`world/`、`index.mjs`、`client/`、可选 LLM 层的真实交互与腐化点在哪）？
     - ② 通用语言统一吗（`world/` 字段名、`rules/` 模块名、`client/labels.mjs` 与 `docs/产品原则.md` 概念有无打架）？
     - ③ 当下最紧迫的核心域闭环是什么（白石镇+5 村先跑通哪几条日常/修仙玩法）？
     - ④ 现有技术与验证链路是在助力还是拖累模型驱动开发（如云上全量 50–90 分钟反馈过慢，能否优先跑秒级本地 E2E 闭环）？
     - ⑤ 当前调用的模型能力与任务难度是否匹配？
     - ⑥ 任务上下文是否真正传达了世界规则与因果语义，而非只给零散接口签名？
  2. **用 FACADE 与如实标注包容遗留重模块（Figure 17.4 / PDF pp. 418–419）**：对于 `server-plugin/rules/` 中短期内不适合推倒重来的重型子系统（如 `gen/` 世界生成回写、`place/region-bake.mjs`），不必为了追求形式洁癖而停工大重写，只需在入口清晰界定其职责边界，确保对外接口整洁，待竖切片跑通后再逐步删修。
  3. **在分层视角下标注核心域与通用子域（Figure 17.6）**：明确区分《无限原野》的核心域（结构化动作推导与结算、钱物双分录守恒 `economy/ledger.mjs`、时间与世界自治演化 `sim/sim-tiers.mjs`、日常与修仙融合机制）与通用子域（`kernel/` 确定性数学/字节序列化、`place/grid-geom.mjs`、`tools/host/serve.mjs`），确保工程投入和精炼精力优先砸在核心域的可玩切片上。

- **不适用/需警惕及理由**
  1. **切勿引入书中的“客户导向架构组”或“跨团队代表委员会”**：本章设想的是多支人类开发团队的大型企业；《无限原野》是亮圳一人产品掌舵 + 多 AI 协作模式，任何新增“架构审查角色”“治理委员会”都会重演治理官僚化，直接违背亮圳「**只许删和修，不新增门禁或审查层**」的硬规矩。
  2. **警惕各模块/目录各自发明结构词汇（PDF p. 420 警告）**：AI 在多会话换班中本就极易丢上下文，如果 `world/`、`rules/`、`client/` 内部各用一套互不相通的分层命名，会成倍放大架构漂移。
  3. **涉及核心域取舍与迭代边界的判断必须交由「产品拍板」**：例如在“评估先行”第 3 步确定“首片白石镇+5 村到底先交付哪几条核心玩法闭环、哪些跨省/宏观治国模块先砍掉或彻底搁置”，属于产品节奏与体验优先级决策，不能由架构侧越俎代庖，须明确标示「产品拍板」。

---

## Conclusion（结语，PDF pp. 429–434）

### 1. 本章具体在讲什么

作为全书收官，结语篇幅精悍（仅 6 页）却含金量极高，分为两个部分：

- **后记（Epilogues，PDF pp. 430–433）**：Eric Evans 坦诚强调“软件成功与否的真正试金石，不是技术有多前沿，而是在真实生产使用中经年累月创造的价值”，并回访了全书穿插过的 **5 个真实项目多年后的结局**（成功、半成功、夭折、被彻底重构、以及绝地逆袭），既不粉饰 DDD 的局限，也用真实商业存亡证明深层模型与柔韧设计的复利价值；最后总结出识别任何真正践行 DDD 的团队的共同气质。
- **展望（Looking Forward，PDF p. 434）**：将复杂业务软件建模比作现代科学前沿的“复杂性科学（气象、生态、生物）”，呼吁顶级工程人才正视领域建模的智力挑战；对工具演进提出清醒判断——工具应放大优秀开发者的思考与表达能力，而试图把“思考本身”自动化的努力既天真又适得其反；以充满温度的愿景收尾：用今天已有的工具，我们就能造出既好用又好改、越长越宽广而非把人锁死的软件。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **软件价值的终极试金石是“长期真实使用”** `[PDF p. 430]`
   - 原话：*"it is a hollow experience if the software does not find productive use. In fact, the true test of success is how the software serves over a period of time."*（软件若未投入实际使用，再酷的探索也是空洞的；真正检验成功的是它在一段时期内的实际服务效果。）
2. **即便后期团队转向传统做法，前期精炼的深层模型仍能持续多年产出价值（“新栽橄榄林”）** `[PDF pp. 430–431]`
   - 在 DDD 尚未普及的现实世界里，许多项目只在一个短暂高产期里践行了 DDD，之后交由较常规的团队维护；只要保住了独立的领域层与对领域知识的尊重，依然能成为长盛不衰的摇钱树。
3. **好设计的成功标志绝不是“一成不变”，而是“透明可改、促成更深突破”** `[PDF p. 431]`
   - 面对接手团队为新需求把自己的设计改得面目全非，Evans 毫无执念，并给出全书最具洞见的评价之一：
   - 原话：*"The success of a design is not necessarily marked by its stasis. Take a system people depend on, make it opaque, and it will live forever as untouchable legacy. A deep model allows clear vision that can yield new insight, while a supple design facilitates ongoing change."*（好设计的成功未必体现在静止不变上。拿一个人们依赖的系统，把它搞得晦涩难懂，它就能作为碰不得的遗留古董永垂不朽。深层模型赋予人清晰视野以催生新洞见，而柔韧设计让持续演进成为可能。）
4. **“第三条路”：既非保守拼凑小工具，也非大爆炸僵化巨兽，而是深模型支撑的渐进生长** `[PDF p. 432]`
   - 针对航运项目困境引发的犬儒论调（“不如只做按最低公分母设计的简单小应用”），Evans 指出：*"There is a third way. Domain-driven design allows piecemeal growth of big systems with rich functionality, by building on a deep model and supple design."*（存在第三条路：DDD 依托深层模型与柔韧设计，让功能丰富的大型系统得以渐进生长。）
5. **警惕“太晚发布 + 性能补丁割裂模型”的致命闭环断裂** `[PDF p. 432]`
   - 模型驱动设计的自然环节之一是**让实现暴露的性能/工程问题反向推动模型修改**；若拖到太晚才发布内部可运行版本，团队会觉得“走得太远改不动基础模型”，转而直接魔改代码提速，从此实现与模型脱节，最终化石化为僵硬遗留系统。
6. **没有项目会用全书所有技巧，但真正的 DDD 项目有鲜明共同基因** `[PDF p. 433]`
   - 根本前提：把“理解目标领域并将之融入软件”放在首位。
   - 衍生特质：自觉锤炼项目语言；因不断学习而对领域模型质量永不轻易满足；**视持续精炼为机遇、视不合身的模型为风险**；认真对待设计技艺；跌倒碰壁后依然守住原则继续前行。
7. **复杂业务建模是与尖端技术同等、甚至堪比复杂性科学的智力前沿** `[PDF p. 434]`
   - 气象、生态与生物曾被视作“杂乱软科学”，如今“复杂性”已是科学前沿；把混乱复杂的业务领域驯服为清晰可理解的软件设计，对顶尖技术人才具有同等挑战性。
8. **外行或低技能人海战术造不出救命级复杂软件；警惕“自动化替代思考”的天真幻想** `[PDF p. 434]`
   - 原话 1：*"We are nowhere near the era of laypeople creating complex software that works. Armies of programmers with rudimentary skills can produce certain kinds of software, but not the kind that saves a company in its eleventh hour."*（靠外行或只会皮毛的程序员大军能产出某些软件，但绝造不出在最后关头拯救公司的复杂软件。）
   - 原话 2：*"creating good software is a learning and thinking activity. Modeling requires imagination and self-discipline. Tools that help us think or avoid distraction are good. Efforts to automate what must be the product of thought are naive and counterproductive."*（做好软件是一项学习与思考活动。建模需要想象力与自律。帮我们思考或消除干扰的工具是好工具；企图把本须由思考产出的东西自动化的努力，既天真又适得其反。）
9. **终极愿景：造出不把人锁死、随成长不断创造新机会的软件** `[PDF p. 434]`
   - 原话：*"software that is a pleasure to use and a pleasure to work on, software that doesn't box us in as it grows but creates new opportunities and continues to add value for its owners."*

---

### 3. 书里给的具体做法、步骤与案例

本节核心是 **5 个跨度长达数年的真实项目结局复盘** `[PDF pp. 430–433]`：

1. **案例 1：PCB 电路板设计软件（第 1 章案例）——产品大获成功却死于商业营销** `[PDF p. 430]`
   - **过程与结局**：Beta 用户反响极佳，但初创公司市场营销彻底失败并被关停。软件成了“孤儿软件”，如今仍有少数工程师珍藏当年 Beta 副本在用，直到某天集成环境发生致命变化才会彻底失效。
2. **案例 2：贷款金融软件（第 9 章案例）——核心模型延续十年成现金牛** `[PDF p. 430]`
   - **过程与结局**：实现模型突破后继续顺畅演进了 3 年，随后分拆为独立公司；原项目经理被排挤出局、部分核心开发者随之离职。新团队虽不那么彻底坚持面向对象建模，但保留了具备复杂行为的独立领域层且依然重视领域知识。分拆 7 年后仍在持续迭代新功能，成为行业领先产品与公司最大收入来源。
3. **案例 3：结对开发的抽象核心工具软件——精炼文档交接与 7 年后的“面目全非式进化”** `[PDF p. 431]`
   - **交接做法**：Evans 与另一位开发者结对打造了含抽象核心（ABSTRACT CORE）的柔韧设计，随后完全撤出。交接包里只附带了两样关键资产：**完备的测试套件（thorough test suite）+ 一份精炼文档（distillation document）**。
   - **演化结果**：一年后，新团队借精炼文档摸透了设计，通用语言成功“点燃”并延续演化；再过一年（注：本段小标题为 *Seven Years Later*，正文叙述为“another year later”，如实记录原文表述），新团队遇到旧模型难以优雅承接的新需求，凭借深厚领域积累迎来洞见井喷，把设计彻底改写得几乎认不出原样，做出了更贴合用户真实关切的更深模型。Evans 视之为设计的成功而非失败。
4. **案例 4：大型国际集装箱航运项目（全书航运案例原型）——抗拒迭代与闭环断裂的反面教训** `[PDF p. 432]`
   - **起点**：高层初期认同 DDD，非正式协作+客户导向架构组，形成了颇具深度的核心域模型与可用通用语言。
   - **失误链条**：① 企业文化强烈抗拒迭代开发，**太晚才推出首个可运行的内部版本**；② 晚暴露数据库性能问题，此时管理层和团队觉得“走得太远改不动底层模型”，于是直接在代码层打性能补丁，**弱化了代码与模型的联结，实现到建模的反馈环彻底断裂**；③ 首发还暴露基础设施扩展瓶颈吓坏管理层；④ 各团队设计能力悬殊，又缺乏**上下文地图**，部分团队交付了高表达力软件，另一些团队则把模型退化成了死板数据结构。
   - **结局**：缩减范围后取代了多个老系统，靠通用语言里的共享核心概念勉强粘合，如今虽已化石化为遗留系统，但仍 24 小时支撑全球业务。
5. **案例 5：Evant 库存管理软件——4 人精锐团队靠柔韧设计绝地求生** `[PDF pp. 432–433]`
   - **背景**：常被誉为 XP 标杆，但少有人提及它同样是极度彻底的 DDD 项目（不断精炼出更深模型与更柔韧设计）。2001 年互联网泡沫破裂后公司资金枯竭，研发几乎停滞，团队萎缩到只剩 **4 名开发者**。
   - **关键战役**：2002 年夏，全球前十零售巨头看中产品，但要求大幅扩容支撑超大规模库存规划——这是 Evant 最后的活路。凭借 4 位懂领域的精干开发者（其中 1 人精通扩展性）、极佳研发文化与**极度柔韧的代码库**，仅用一个夏天便攻克难关，支撑起**数十亿规划元素与数百并发用户**，一举签下巨头客户，随后被收购；其 DDD+XP 文化不仅得以存活，还反向影响了收购方的原有团队。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **国际航运项目反例（PDF p. 432）是《无限原野》前阶段问题的精准镜像与避坑指南**：
     - 航运项目因“抗拒迭代、太晚推出可运行内部版本”，问题晚爆发后不敢改模型只能打补丁。这与《无限原野》先写了 35 卷设计与 64 模块、却很晚才拿白石镇 754 人跑真实演化，结果一跑就暴露“10.5s/天”和“第 6 天全城渴死”如出一辙。
     - 启示：修复 `feat/s2-n1` 的性能瓶颈（接入 `sim-tiers.mjs` 分层模拟）与食饮 `material` 缺失时，**必须闭环回领域模型与数据契约本身去修**，绝不能打破坏模型一致性或违背亮圳红线的特例性能补丁；同时必须极早、极高频地跑通真实可玩版本。
  2. **Evant 4 人绝地翻盘（PDF pp. 432–433）验证“精简小核心 + 柔韧设计”胜过庞大官僚体系**：《无限原野》最终目标要从白石镇 754 人平滑扩展到九省 31 郡百万级人口，真正决定未来能不能扩上去的，不是 6.2 万行 `tools/accept/` 门禁或 35 卷先期文档，而是 `server-plugin/kernel/` + `server-plugin/rules/` 是否保持**柔韧可改（Supple Design）**、概念清澈、无冗余死代码。
  3. **“自动化不能替代思考”（PDF p. 434）直指工具链膨胀的根源**：过去企图用 `items.json` / `criteria.json` / `cases.json` / `detectors/*.mjs` 把游戏合理性、架构质量、甚至设计判断全部自动化静态检测，结果本体 1.4 万行却养了 6.2 万行治理工具、引发 17/35 次合并改旧测试与假绿。今后工具只服务于“消除干扰、加快真实反馈”（如秒级本地运行 `tests/e2e/vertical-slice-smoke.test.mjs` 与人工试玩），把思考权还给设计者与真实体验。
  4. **破除对旧设计的沉没成本执念（PDF p. 431）**：Evans 欣然接受旧设计在更深认知下被彻底改写——同样，《无限原野》35 卷先期设计或 64 个规则模块中，凡是在真实竖切片试玩中被证明碍事、过重、脱离实际的部分，大方删改不是否定过去，而是模型成熟进化的标志。

- **可复用**
  1. **“精炼交接包（Distillation Document + 可靠测试套件）”对抗多 AI 换班失忆（PDF p. 431）**：《无限原野》多会话换班频繁，新会话读不完 5.4 万行设计卷。可复用 Evans 的交接实践——**只删不增地精简现有文档**，把 `docs/产品原则.md` 与当前核心模型/不变量（钱物双分录守恒、确定性 `saveDigest`、动作提案→结算主循环）维护为极短可一眼通读的精炼说明，并搭配真正用真实游戏动作跑通的 E2E 试玩测试（取代按 bug 误差反算的脆弱旧单测），让每次换班都能把通用语言接上火种。
  2. **“第三条路”渐进生长节奏（PDF p. 432）**：既不妥协退化为固定脚本选项的传统文字 RPG（违背北极星第 1 条“世界上最自由的文字 RPG”），也不重走“一次铺完 35 卷全量系统再合龙”的瀑布老路，而是依托深层规则原语与柔韧内核，以“一个完整可玩竖切片 → 下一个真实扩展”的节奏长出全规模修仙世界。
  3. **模型—实现双向反馈纪律**：每次真实试玩或性能压测发现卡点（例如全城渴死、推进耗时过高），先查模型是否缺失关键概念或分层契约断裂，在规则层/原语层闭环修复，保持代码与世界模型始终一一对应。

- **不适用/需警惕及理由**
  1. **警惕借“不怕推翻旧设计”之名陷入无休止重构**：Evans 案例中的大重构发生在软件**已交付真实使用、支撑核心业务多年后**；《无限原野》当务之急是先跑通并交付第一批能让人真正玩起来的竖切片，未跑通闭环前切忌以“追求更完美抽象”为借口再次推倒重写内核。
  2. **PCB 软件反例（PDF p. 430）警示：再优雅的引擎没有真实玩家体验闭环也会沦为孤儿**：《无限原野》若只沉醉于确定性数学、双分录账本、世界生成烘焙的工程优雅，却迟迟没有“玩家上手就能自由探索、做事、收到鲜活世界反馈”的可玩体验，同样会失去意义。关于“首片白石镇+5 村玩起来够不够自由、够不够有趣、何时算过关”，必须以真实试玩为准并由「产品拍板」。
  3. **严禁因“期待更好的建模工具”（PDF p. 434）而回头自研治理/检查工具**：在当前阶段，必须铁腕守住亮圳「**只许删和修，不新增门禁或审查层**」红线——不新建工具、不加新门禁、不干预正在跑的 `SLIM-1B`，把全部注意力收拢到删减沉疴、修通游戏本体（`server-plugin/`、`world/`、`client/`）和真实游玩闭环上。

---

<!-- unit:u10 pages:435-446 -->

# 《Domain-Driven Design: Tackling Complexity in the Heart of Software》（Eric Evans, 2003）逐页精读笔记

**阅读单元**：u10 —— Appendix: The Use of Patterns in This Book + Glossary + References + Photo Credits（PDF pp. 435–446）  
**版本与版面说明**：本 PDF（Team LiB 电子版转换，共 446 页）在 PDF pp. 435–446 **未印出原纸质版页眉/页脚页码**，因此本笔记统一标注 `[PDF p.xxx]`，绝不臆测缺失的印刷页码；仅在 `Photo Credits`（PDF p. 446）中，原文明确引用了前文各章的原纸质书页码（如 Ch.3 p. 47、Conclusion pp. 500–501），予以如实保留。此外，本电子版在 `Photo Credits`（PDF p. 446）处结束，**不含纸质精装版末尾的 Index（索引）**。

本单元包含四个独立的书末组成部分，以下严格按节展开：
1. `Appendix: The Use of Patterns in This Book`（PDF pp. 435–437）
2. `Glossary`（术语表，PDF pp. 438–443）
3. `References`（参考文献，PDF pp. 444–445）
4. `Photo Credits`（图片版权说明，PDF p. 446）

---

## Appendix: The Use of Patterns in This Book（PDF pp. 435–437）

### 1. 本章具体在讲什么

本附录回答一个全书方法论层面的元问题：**为什么《领域驱动设计》要采用「模式语言（Pattern Language）」来组织和命名设计思想，以及本书中的模式是如何排布和裁剪的。**

全文按「生活反例 → 领域类比 → 学术源流 → 本书体例」四步递进展开：
- **第一段：标致汽车（Peugeot）的个人惨痛经历（PDF p. 435）**。Evans 用自己大学毕业后开的一辆八年车龄标致汽车说明：即便设计精良、开起来舒服，但只要它的术语、零件拆分和结构过于特立独行（idiosyncratic），一旦进入维护期，普通技师完全看不懂、不敢修，维护成本便会高到让人宁可把车捐掉，转而买一辆人人都会修的二手本田思域（Honda Civic）。
- **第二段：软件领域建模的「一切皆对象」困境与建筑「房间模式」类比（PDF pp. 435–436）**。指出领域开发缺乏标准设计元素，停留在「一切皆对象、引用或消息」就像建筑师只说「一切皆房间」一样，既无法约束设计空间，也无法经济地沟通；随后借用卧室、浴室、厨房三个房间模式，说明长期经验如何把基础设施、隐私与共享习惯沉淀为命名模式，帮人避免「把马桶装在冰箱旁边」之类的愚蠢错误。
- **第三段：从建筑模式语言到软件模式的主流化（PDF p. 436）**。交代 Christopher Alexander 等人（1977）提出「模式语言」的源头，以及 1990 年代以来软件界在详细设计、技术架构、面向对象设计与企业架构四个方向上的应用脉络，并客观承认软件领域尚不如建筑/汽车成熟，目前的目标是至少迈出「把螺栓和弹簧区分开来」的一步。
- **第四段：本书的模式排版约定与标准模板（PDF pp. 436–437）**。说明全书将模式名用小型大写字母（SMALL CAPS）标出，以促进其进入团队日常语言；给出本书模式的 10 段式参考模板，同时明确表示**可读性与清晰度优先于僵化格式**，并说明本书相较于 Alexander 原始格式所做的两处刻意裁剪（将过长的实现难题讨论和跨模式综合长案例移到模式正文之外）。

### 2. 核心观点、原则与原话要点（附页码）

1. **特立独行的设计在维护期极其昂贵，哪怕它和标准设计一样精良** `[PDF p.435]`  
   - 原话：*"Anyone can work on a Ford or a Honda; that's why those cars are more convenient and less expensive to own, even though they are equally mechanically complex."*（任何人都能修福特或本田；这就是它们更方便、拥有成本更低的原因，尽管它们在机械复杂度上同样不低。）  
   - 原话：*"I did love that car, but I will never own a quirky car again."*（我的确很爱那辆车，但我再也不会买一辆怪癖的车了。）  
   - 要点：可维护性不只取决于机械复杂度，更取决于功能拆分与术语是否符合行业通行共识。
2. **「一切皆对象」抽象过粗，不足以支撑领域建模的经济沟通** `[PDF p.435]`  
   - 原话：*"In the world of object-oriented design, everything is an object, a reference, or a message—which, of course, is a useful abstraction. But that does not sufficiently constrain the range of domain design choices and does not support an economical discussion of a domain model."*  
   - 要点：缺乏标准领域设计元素，导致每个领域模型都怪异难懂，且每个团队都在不断重复造轮子（*"reinvent the wheel (or the gear, or the windshield wiper)"*）。
3. **命名模式把长期沉淀的约束压缩成高密度沟通语言，并自动规避愚蠢组合** `[PDF pp.435–436]`  
   - 原话：*"When I say that I want a three-bedroom, two-bath house with an open-plan kitchen, I have packed a huge amount of information into a short sentence, and I've avoided a lot of silly mistakes—such as putting a toilet next to the refrigerator."*  
   - 要点：模式名不仅是词汇压缩，更是隐性约束（隐私、共享范围、基础设施复用、习俗）的打包载体。
4. **用已知模式解决常规问题，把创造力留给真正独特的核心需求** `[PDF p.436]`  
   - 原话：*"we build on patterns that have been found to work in the past, improvising within established themes. ... by basing standard elements on patterns, we avoid wasting our energy on problems with known solutions so that we can focus on our unusual needs. Also, building from conventional patterns helps us avoid a design so idiosyncratic that it is difficult to communicate."*  
   - 要点：模式不是扼杀创新，而是在既有主题内即兴发挥，省下精力攻克真正需要原创的问题。
5. **对软件领域成熟度的清醒认知：先学会区分「螺栓与弹簧」** `[PDF p.436]`  
   - 原话：*"Although software domain design is not as mature as other design fields—and in any case may be too diverse to accommodate patterns as specific as those used for car parts or rooms—there is nonetheless a need to move beyond 'Everything is an object' to at least the equivalent of distinguishing bolts from springs."*  
   - 要点：作者明确反对过度类比——软件领域的多样性决定了我们无法也不必像汽车零件或房屋房间那样把所有东西都定死，但必须先建立基本构件的类别区分。
6. **模式语言的根本目的：让建造者与使用者用共同语言造出好用且体验好的作品** `[PDF p.436]`  
   - 原话：*"The intent was that builders and users would communicate in this language, and they would be guided by the patterns to produce beautiful buildings that worked well and felt good to the people who used them."*  
   - 原话：*"The pattern names are meant to become terms in the language of the team, and I've used them that way in this book. When a pattern name appears in a discussion, it is FORMATTED IN SMALL CAPS to call it out."*
7. **实用主义原则：清晰度与可读性高于刻板模板** `[PDF pp.436–437]`  
   - 原话：*"There is some variation around this basic plan, as I have favored case-by-case clarity and readability over rigid structure."*  
   - 要点：即使在制定全书模式体例时，Evans 也拒绝教条主义，把冗长的实现讨论与组合长案例剥离到模式节之外，以保持核心模式论述紧凑（*"To keep the core pattern discussion tight, I have moved such long implementation discussions out, after the pattern."*）。
8. **文献年代细微差异注明** `[PDF p.436]`  
   - 正文引用 Martin Fowler 企业应用架构模式时写作 `Fowler 2002`，而在 `References`（PDF p. 444）中登记为 `Fowler, M. 2003. Patterns of Enterprise Application Architecture.`（原书自身的出版/版权年份写法差异，系该书 2002 年底面世、2003 年版权所致）。

### 3. 书里给的具体做法、步骤与案例

- **核心反面案例：标致（Peugeot）vs 福特/本田（Ford / Honda Civic）** `[PDF p.435]`  
  - 标致作为老牌车企走自己的独立演化路线，拥有独立机械术语和非标准的功能—零件划分。  
  - 一次漏油检修中，当地修车工检查底盘后只能含糊描述为：*"leaking from a little box about two-thirds of the way back that seems to have something to do with distributing braking power between front and rear"*（从车底往后约三分之二处一个小盒子里漏出来的，看起来跟分配前后制动力有关），随即拒绝维修并让 Evans 开去 50 英里外的专卖店。  
  - 最终一次昂贵故障成了最后一根稻草：Evans 把车捐给了当地慈善机构，用差不多等同于一次维修费的钱买了一辆破旧的本田思域。
- **核心类比案例：房屋房间模式（卧室 / 浴室 / 厨房）** `[PDF pp.435–436]`  
  - 反设问：为什么不把洗澡和睡觉放在同一个房间（看起来挺方便）？  
  - 力量拆解：  
    1. **浴室（Bathroom）**：共享人数往往多于卧室；需要最高级别的隐私（甚至要对同卧室的人保密）；有昂贵的专用给排水基础设施——浴缸和马桶之所以放在一起，是因为两者共享同一套水电排水设施且都需要隐私。  
    2. **厨房（Kitchen）**：同样有昂贵的专用基础设施（高压插座、水槽等），但与浴室相反，没有特殊隐私要求；出于造价，即使在大房子里通常也只有一个厨房，而这种单一性又顺带促进了家庭共同做饭与进餐的习俗。  
  - 沟通效果：一句「三室两卫带开放式厨房」即可准确传达大量架构约束。
- **模式语言发展谱系举例** `[PDF p.436]`  
  - 建筑源头：Christopher Alexander 等人（*Alexander et al. 1977*；Evans 幽默自嘲自己的「厨房」例子太粗浅，恐怕会让 Alexander 的读者皱眉）。  
  - 软件四分支：详细设计（Gamma et al. 1995）、技术架构（Buschmann et al. 1996）、基础面向对象设计技巧（Larman 1998）、企业架构（Fowler 2002 / 2003, Alur et al. 2001）。
- **本书模式书写模板（具体操作步骤与格式，PDF p. 437）**  
  1. **Pattern Name**（模式名，全书讨论中以 SMALL CAPS 标出）  
  2. **概念插图或隐喻文本**（`[Illustration of concept. Sometimes a visual metaphor or evocative text.]`）  
  3. **上下文（Context）**：简述本模式与其他模式的关系及概览（本书中大量上下文放在章前导言与叙述段落里，而不硬塞进模式块）  
  4. **问题讨论（Problem discussion）**  
  5. **问题摘要（Problem summary）**  
  6. **冲突力量的消解讨论（Discussion of the resolution of problem forces into a solution）**  
  7. **`Therefore:` + 方案摘要（Solution summary）**  
  8. **后果、实现考量与示例（Consequences. Implementation considerations. Examples.）**  
  9. **结果上下文（`Resulting context:`）**：简述本模式如何引出后续模式  
  10. **后置的独立实现难点讨论与跨模式长案例**（相较于 Alexander 原格式将实现讨论揉进问题消解段，本书为保持模式核心紧凑，将冗长的实现挑战和组合多个模式的长示例移到模式块之后单独展开）

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **警惕把《无限原野》做成「怪癖标致车」**：当前仓库拥有 35 卷 5.4 万行先期自创体系文档（`docs/统一底层设计/`）、64 个规则模块（`server-plugin/rules/`）及大量 0 生产调用孤岛与 `E-ACT-WRITER-NOT-READY` 桩。在多 AI（Opus/Sonnet/DeepSeek/Haiku）高频换班协作下，新会话接手代码时极易像那位面对标致车的路边修车工一样，面对一堆命名怪异、边界不清的内部模块不敢动或靠特判硬编码绕路。向通用、朴素、意图自明的原语划分收口，才能降低跨会话维护成本。
  - **按「基础设施与变更边界」划分模块，而非按「表面方便」乱拼**：类似「为什么浴室和卧室要分开、浴缸和马桶放一起」的分析，判断《无限原野》里两个逻辑该放 `server-plugin/kernel/`（L0 确定性基础原语）还是 `server-plugin/rules/`，或判断食饮消耗（`rules/body/`）与多层级模拟（`rules/sim/sim-tiers.mjs`）如何衔接，应当看它们是否共享同一套「管网」（事务边界、确定性重放、`saveDigest` 约束、时间步长），而不是各自起灶导致 60+ 食饮缺 `material`、754 人第 6 天渴死却无人察觉。
  - **清晰度优先于刻板模板**：Evans 写模式书都拒绝死守八股模板、把冗长实现和长案例剥离出去；这直接支持对现有 `docs/派活卡头规矩.md` 与 `docs/统一底层设计/` 做**删繁就简**，去掉互抄打架的官僚格式字段（严守「只许删和修，不新增门禁或审查层」）。
- **可复用**：
  - **「把精力留给独特需求」的分层策略**：把钱物守恒（`rules/economy/ledger.mjs`）、确定性数学与事务（`kernel/det-math.mjs`、`kernel/transaction.mjs`）这些已知通用问题稳定收口成朴素原语，不再反复折腾架构花活，把工程精力真正集中到《无限原野》最独特、别人没解决过的核心问题——自由文字 RPG 玩法闭环与 `world/actions/core.json` 的规则驱动扩展上。
  - **轻量「问题 → 冲突力量 → Therefore 方案 → 后果」说明法**：在修改已有设计或修补核心竖切片（而非新建文档目录）时，可直接用这一四段极简结构在现有文档中替代冗长说明，让换班 AI 一眼看懂设计动机与取舍。
- **不适用/需警惕及理由**：
  - **严禁把 DDD 模式名变成新的静态门禁或审查规则**：附录强调模式名是为了「省掉几页废话」的经济沟通，不是为了新增合规检查。本项目已有 6.2 万行治理/验收工具与 126 条现行裁定反噬 1.4 万行游戏本体的惨痛教训，绝不能借「统一模式语言」之名在 `tools/accept/` 或派活卡里增加任何新门禁/审查层（也不干预正在推进的 `SLIM-1B` 瘦身）。
  - **不适用机械套用传统 OO 模式目录**：Evans 本人已明确警告软件领域高度多元。本项目是「`world/` 数据表 + `server-plugin/rules/` 规则函数 + `kernel/` 轻量内核（≤15 文件）」的数据驱动架构，强行套用传统面向对象企业模式只会制造更多 0 调用的浅模块，违背「删减优先」与不准硬编码红线。

---

## Glossary（术语表，PDF pp. 438–443）

### 1. 本章具体在讲什么

本节是全书核心词汇的精炼术语表，作者在开头明确界定其范围：*"Here are brief definitions of **selected** terms, pattern names, and other concepts used in the book."*（并非穷尽式索引，而是精选的 **45 个**最基础、最常被误用的核心词条）。

从排版与语义结构上，这 45 个词条分为两层：
- **18 个全大写词条（ALL CAPS）**：代表本书模式语言中的核心命名模式（包括战术构建块、柔性设计关键模式、战略设计核心概念及 Ward Cunningham 传承的 `WHOLE VALUE`）。
- **27 个小写词条**：代表支撑 DDD 思维的基础软件工程与建模概念（如 `client`、`cohesion`、`command`、`function`、`immutable`、`invariant`、`side effect`、`stateless`、`unification`、`declarative design`、`deep model`、`supple design` 等）。

需要特别注意的是，诸如 `ANTICORRUPTION LAYER`、`OPEN HOST SERVICE`、`SPECIFICATION`、`SHARED KERNEL`、`CLOSURE OF OPERATIONS`、`EVOLVING ORDER` 等具体子模式并未收入这张精选表，说明 Evans 在术语表中优先固定的是「地基概念」与「最容易混淆的边界词」（例如明确区分 `stateless` 与 `SIDE-EFFECT-FREE FUNCTION`、区分 `domain expert` 与普通软件用户、界定 `invariant` 允许的瞬时例外窗口）。

### 2. 核心观点、原则与原话要点（附页码）

以下按原文顺序**完整逐条收录全部 45 个词条**（保留大小写区分、交叉引用、文献出处及原文印刷瑕疵注明）：

1. **`AGGREGATE`** `[PDF p.438]`  
   - 原文：A cluster of associated objects that are treated as a unit for the purpose of data changes. External references are restricted to one member of the AGGREGATE, designated as the root. A set of consistency rules applies within the AGGREGATE'S boundaries.  
   - 释义：一组关联对象的簇，在数据变更时被视为一个整体单元；外部引用被限制为只能指向其中一个被指定为「根（root）」的成员；一组一致性规则在聚合边界内生效。
2. **`analysis pattern`** `[PDF p.438]`  
   - 原文：A group of concepts that represents a common construction in business modeling. It may be relevant to only one domain or may span many domains (Fowler 1997, p. 8).  
   - 释义：代表业务建模中常见构造的一组概念，可能仅适用于单一领域，也可能横跨多个领域（引自 Fowler 1997, p. 8）。
3. **`ASSERTION`** `[PDF p.438]`  
   - 原文：A statement of the correct state of a program at some point, independent of how it does it. Typically, an ASSERTION specifies the result of an operation or an invariant of a design element.  
   - 释义：对程序在某一时刻正确状态的声明，且独立于「如何做到」的实现过程；通常用于规定某项操作的结果或某个设计元素的不变量。
4. **`BOUNDED CONTEXT`** `[PDF p.438]`  
   - 原文：The delimited applicability of a particular model. BOUNDING CONTEXTS gives team members a clear and shared understanding of what has to be consistent and what can develop independently.  
   - 释义：特定模型的限定适用范围。划定上下文界限能让团队成员形成清晰共识：哪些东西必须保持一致，哪些东西可以独立演化。
5. **`client`** `[PDF p.438]`  
   - 原文：A program element that is calling the element under design, using its capabilities.  
   - 释义：调用当前所设计元素、使用其能力的程序元素（注：在 DDD 中指「调用方代码」，不单指终端用户或前端）。
6. **`cohesion`** `[PDF p.438]`  
   - 原文：Logical agreement and dependence.  
   - 释义：逻辑上的一致性与相互依存性（极简而精准的内聚定义）。
7. **`command (a.k.a. modifier)`** `[PDF p.438]`  
   - 原文：An operation that effects some change to the system (for example, setting a variable). An operation that intentionally creates a side effect.  
   - 释义：对系统产生某种变更的操作（如设置变量），即**有意制造副作用**的操作。
8. **`CONCEPTUAL CONTOUR`** `[PDF p.439]`  
   - 原文：An underlying consistency of the domain itself, which, if reflected in a model, can help the design accommodate change more naturally.  
   - 释义：领域自身内在的一贯脉络/轮廓；若能在模型中体现出来，设计就能更自然地适应变化。
9. **`context`** `[PDF p.439]`  
   - 原文：The setting in which a word or statement appears that determines its meaning. See also `[BOUNDED CONTEXT]`.  
   - 释义：某个词语或陈述出现并由此决定其含义的语境（参见 `BOUNDED CONTEXT`）。
10. **`CONTEXT MAP`** `[PDF p.439]`  
    - 原文：A representation of the BOUNDED CONTEXTS involved in a project and the actual relationships between them and their models.  
    - 释义：对项目所涉及的各限界上下文，以及它们与其模型之间**真实关系**（注意 *actual relationships*）的呈现。
11. **`CORE DOMAIN`** `[PDF p.439]`  
    - 原文：The distinctive part of the model, central to the user's goals, that differentiates the application and makes it valuable.  
    - 释义：模型中最具特色、直指用户核心目标、使应用脱颖而出并创造价值的那一部分。
12. **`declarative design`** `[PDF p.439]`  
    - 原文：A form of programming in which a precise description of properties actually controls the software. An executable specification.  
    - 释义：一种由对性质的精确描述直接控制软件行为的编程方式，即「可执行的规格说明（executable specification）」。
13. **`deep model`** `[PDF p.439]`  
    - 原文：An incisive expression of the primary concerns of the domain experts and their most relevant knowledge. A deep model sloughs off superficial aspects of the domain and naive interpretations.  
    - 释义：对领域专家核心关切与最相关知识的犀利表达；深层模型会蜕去领域流于表面的表象与天真肤浅的解读。
14. **`design pattern`** `[PDF p.439]`  
    - 原文：A description of communicating objects and classes that are customized to solve a general design problem in a particular context. (Gamma et al. 1995, p. 3)  
    - 释义：对相互通信的对象和类的描述，经定制后用于解决特定上下文中的一般性设计问题（引自 Gamma et al. 1995, p. 3）。
15. **`distillation`** `[PDF p.439]`  
    - 原文：A process of separating the components of a mixture to extract the essence in a form that makes it more valuable and useful. In software design, the abstraction of key aspects in a model, or the partitioning of a larger system to bring the CORE DOMAIN to the fore.  
    - 释义：精炼/蒸馏：从混合物中分离组分、提取精华以提升价值和可用性的过程；在软件设计中指抽象模型关键面或切分大系统以凸显核心域。
16. **`domain`** `[PDF pp.439–440]`（词条头在 p.439 末行，释义在 p.440 首行）  
    - 原文：A sphere of knowledge, influence, or activity.  
    - 释义：一个知识、影响力或活动的范围。
17. **`domain expert`** `[PDF p.440]`  
    - 原文：A member of a software project whose field is the domain of the application, rather than software development. Not just any user of the software, the domain expert has deep knowledge of the subject.  
    - 释义：专长在于应用所属领域而非软件开发的项目成员；**并非随便哪个软件用户都是领域专家**，领域专家对该主题拥有深厚知识。
18. **`domain layer`** `[PDF p.440]`  
    - 原文：That portion of the design and implementation responsible for domain logic within a LAYERED ARCHITECTURE. The domain layer is where the software expression of the domain model lives.  
    - 释义：分层架构中负责领域逻辑的设计与实现部分，是领域模型在软件中表达的栖身之所。
19. **`ENTITY`** `[PDF p.440]`  
    - 原文：An object fundamentally defined not by its attributes, but by a thread of continuity and identity.  
    - 释义：从根本上不是由属性定义、而是由连续性线索与身份标识定义的对象。
20. **`FACTORY`** `[PDF p.440]`  
    - 原文：A mechanism for encapsulating complex creation logic and abstracting the type of a created object for the sake of a client.  
    - 释义：封装复杂创建逻辑、并为调用方抽象掉所创建对象具体类型的机制。
21. **`function`** `[PDF p.440]`  
    - 原文：An operation that computes and returns a result without observable side effects.  
    - 释义：计算并返回结果、且**不产生可观测副作用**的操作。
22. **`immutable`** `[PDF p.440]`  
    - 原文：The property of never changing observable state after creation.  
    - 释义：创建之后永不改变可观测状态的性质。
23. **`implicit concept`** `[PDF p.440]`  
    - 原文：A concept that is necessary to understand the meaning of a model or design but is never mentioned.  
    - 释义：理解某个模型或设计含义所必需、却从未被明说出来的隐含概念。
24. **`INTENTION-REVEALING INTERFACE`** `[PDF p.440]`  
    - 原文：A design in which the names of classes, methods, and other elements convey both the original developer's purpose in creating them and their value to a client developer.  
    - 释义：类、方法及其他元素的命名能够同时传达原开发者的创建目的以及它对调用方开发者的价值。
25. **`invariant`** `[PDF p.441]`  
    - 原文：An ASSERTION about some design element that must be true at all times, except during specifically transient situations such as the middle of the execution of a method, or the middle of an uncommitted database transaction.  
    - 释义：关于某设计元素在任何时候都必须为真的断言——但明确排除特定瞬态窗口（例如某方法执行中途、或未提交数据库事务的中途）。
26. **`iteration`** `[PDF p.441]`  
    - 原文：A process in which a program is repeatedly improved in small steps. Also, one of those steps.  
    - 释义：以小步反复改进程序的过程，也指其中的单步。
27. **`large-scale structure`** `[PDF p.441]`  
    - 原文：A set of high-level concepts, rules, or both that establishes a pattern of design for an entire system. A language that allows the system to be discussed and understood in broad strokes.  
    - 释义：为整个系统确立设计模式的一组高层概念和/或规则；一种让人得以从大轮廓上讨论和理解整套系统的语言。
28. **`LAYERED ARCHITECTURE`** `[PDF p.441]`  
    - 原文：A technique for separating the concerns of a software system, isolating a domain layer, among other things.  
    - 释义：分离软件系统关注点的技术，核心作用之一是隔离出领域层。
29. **`life cycle`** `[PDF p.441]`  
    - 原文：A sequence of states an object can take on between creation and deletion, typically with constraints to ensure integrity when changing from one state to another. May include migration of an ENTITY between systems and different BOUNDED CONTEXTS.  
    - 释义：对象从创建到删除之间可能经历的状态序列，通常伴随约束以保证状态跃迁的完整性；可能包含一个实体在多个系统及不同限界上下文之间的迁移。
30. **`model`** `[PDF p.441]`  
    - 原文：A system of abstractions that describes selected aspects of a domain and can be used to solve problems related to that domain.  
    - 释义：描述领域选定侧面、并可用于解决该领域相关问题的抽象系统。
31. **`MODEL-DRIVEN DESIGN`** `[PDF p.441]`  
    - 原文：A design in which some subset of software elements corresponds closely to elements of a model. Also, a process of codeveloping a model and an implementation that stay aligned with each other.  
    - 释义：让软件元素的某个子集与模型元素紧密对应的设计；同时也指让模型与实现协同演进、始终对齐的开发过程。
32. **`modeling paradigm`** `[PDF p.441]`  
    - 原文：A particular style of carving out concepts in a domain, combined with tools to create software analogs of those concepts (for example, object-oriented programming and logic programming).  
    - 释义：在领域中切分概念的特定风格，结合用于创建这些概念的软件对应物的工具（例如面向对象编程、逻辑编程）。
33. **`REPOSITORY`** `[PDF p.442]`  
    - 原文：A mechanism for encapsulating storage, retrieval, and search behavior which emulates a collection of objects.  
    - 释义：封装存储、检索与搜索行为、并模拟对象集合的机制。
34. **`responsibility`** `[PDF p.442]`  
    - 原文：An obligation to perform a task or know information (Wirfs-Brock et al. 2003, p. 3).  
    - 释义：执行某项任务或知晓某项信息的义务（引自 Wirfs-Brock et al. 2003, p. 3）。
35. **`SERVICE`** `[PDF p.442]`  
    - 原文：An operation offered as an interface that stands alone in the model, with no encapsulated state.  
    - 释义：在模型中作为独立接口提供的操作，自身不封装状态。
36. **`side effect`** `[PDF p.442]`  
    - 原文：Any observable change of state resulting from an operation, whether intentional or not, even a deliberate update.  
    - 释义：操作导致的任何可观测状态变化，**无论有意还是无意，即便是一次刻意执行的更新也算副作用**。
37. **`SIDE-EFFECT-FREE FUNCTION`** `[PDF p.442]`  
    - 原文：See `[function]`.  
    - 释义：参见 `function`。
38. **`STANDALONE CLASS`** `[PDF p.442]`  
    - 原文：A class that can be understood and tested without reference to any others, except system primitives and basic libraries.  
    - 释义：除了系统原语和基础库之外，无需参照其他任何类就能被理解和测试的类。
39. **`stateless`** `[PDF p.442]`  
    - 原文：The property of a design element that allows a client to use any of its operations without regard to the element's history. A stateless element may use information that is accessible globally and may even change that global information (that is, it may have side effects) but holds no private state that affects its behavior.  
    - 释义：允许调用方无需关心该设计元素的历史即可调用其任意操作的性质。**关键辨析**：无状态元素可以使用全局可访问信息，甚至可以修改全局信息（即可以有副作用），只是自身不持有影响行为的私有状态。
40. **`strategic design`** `[PDF p.442]`  
    - 原文：Modeling and design decisions that apply to large parts of the system. Such decisions affect the entire project and have to be decided at team level.  
    - 释义：适用于系统大范围部分的建模与设计决策，影响整个项目，必须在团队层面共同决定。
41. **`supple design`** `[PDF pp.442–443]`（跨页）  
    - 原文：A design that puts the power inherent in a deep model into the hands of a client developer to make clear, flexible expressions that give expected results robustly. Equally important, it leverages that same deep model to make the design itself easy for the implementer to mold and reshape to accommodate new insight.  
    - 释义：柔韧设计具有双重目标：① 把深层模型的内在威力交给调用方开发者，使其能写出清晰、灵活且稳健得出预期结果的表达；② 同等重要的是，借助同一深层模型让实现者易于塑形与重构设计，以吸收新的领域洞察。
42. **`UBIQUITOUS LANGUAGE`** `[PDF p.443]`  
    - 原文：A language structured around the domain model and used by all team members to connect all the activities of the team with the software.  
    - 释义：围绕领域模型构建、由全体团队成员使用、将团队一切活动与软件连接起来的通用语言。
43. **`unification`** `[PDF p.443]`  
    - 原文：The internal consistency of a model such that each term is unambiguous and no rules contradict. *(注：PDF 原文此处存在跨行断词连字符残留，印作 `unam-biguous`。)*  
    - 释义：模型的内部一致性，做到每个术语毫无歧义且没有任何规则相互矛盾。
44. **`VALUE OBJECT`** `[PDF p.443]`  
    - 原文：An object that describes some characteristic or attribute but carries no concept of identity.  
    - 释义：描述某种特征或属性、但不携带身份标识概念的对象。
45. **`WHOLE VALUE`** `[PDF p.443]`  
    - 原文：An object that models a single, complete concept.  
    - 释义：对单一、完整概念进行建模的对象。

### 3. 书里给的具体做法、步骤与案例

本节为术语定义汇编，不含独立工程案例，但其中嵌入了若干极具操作性的概念辨析与使用边界：
- **副作用与无状态的精确解耦** `[PDF pp.438, 440, 442]`：将操作清晰区分为 `command (modifier)`（刻意产生副作用的变更操作）、`function / SIDE-EFFECT-FREE FUNCTION`（无任何可观测副作用的纯计算）和 `stateless`（允许依赖甚至修改全局状态，但无影响行为的私有历史状态）。这三者的精确边界是构建可预测接口的操作抓手。
- **不变量的瞬时例外规则** `[PDF p.441]`：`invariant` 并非要求每条 CPU 指令之间都恒真，而是明文允许「方法执行中途」或「未提交数据库事务中途」的短暂违背，但在方法/事务边界必须恢复成立。
- **模型与实现协同演进（双向对齐）** `[PDF p.441]`：`MODEL-DRIVEN DESIGN` 不仅是静态映射（「软件元素的子集紧密对应模型元素」），更是一个动态过程（「协同开发彼此保持对齐的模型与实现」）。
- **跨边界生命周期** `[PDF p.441]`：`life cycle` 显式指出对象的生命周期不只在单一内存/数据库里，还可能包含一个 `ENTITY` 在不同系统与不同 `BOUNDED CONTEXT` 之间的迁移。
- **跨文献精确溯源** `[PDF pp.438, 439, 442]`：在术语表中直接给出三个核心外来定义的精准页码引用：`analysis pattern`（Fowler 1997, p. 8）、`design pattern`（Gamma et al. 1995, p. 3）、`responsibility`（Wirfs-Brock et al. 2003, p. 3）。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **严格区分 `function`（纯派生）与 `command`（事务内写状态）**：《无限原野》产品原则要求「派生优先」且「`saveDigest` 逐字节确定性重放」。将 `server-plugin/rules/` 中的计算类能力（如 `economy/price.mjs`、`economy/valuation.mjs`、行动可行性推导）严格守住 `SIDE-EFFECT-FREE FUNCTION` 边界，把所有状态改写收口为通过 `kernel/transaction.mjs` 执行的显式 `command`，能直接减少确定性漂移与测试副作用污染。
  - **把 `implicit concept` 显式化，修复模型 `unification` 断裂**：`feat/s2-n1` 中白石镇 754 人第 6 天全城渴死（60+ 种食饮缺少 `material` 且未接通 `sim/sim-tiers.mjs`），正是典型的 `implicit concept` 事故——规则隐含依赖「可补水物质属性」和「远近模拟层级衔接」，却未在 `world/ontology/dimensions/*.json` 与 `rules/body/` 中显式统一。排查此类隐含概念并落到统一数据表与规则原语，是消除孤岛与避免按物品硬编码特判的正道。
  - **`declarative design`（可执行规格）照出当前最大失衡**：Glossary 定义声明式设计是「精确性质描述直接控制软件的可执行规格」。本项目写了 5.4 万行不可执行的 `docs/统一底层设计/`，而真正可执行的 `world/actions/core.json` 一度只剩 2 个动作。后续应把规则表达从静态文档迁回可执行的 `world/` 数据与 `kernel/rx.mjs` 表达式。
  - **用 `BOUNDED CONTEXT` 与 `invariant` 界定强一致与近似模拟边界**：钱物双分录守恒（`rules/economy/ledger.mjs`）、归属权（`rules/social/holdings.mjs`）属于事务内强 `invariant`；而远场 NPC 粗模拟与近场精模拟（`rules/sim/sim-tiers.mjs`）的演化边界属于不同上下文/精度的协同问题（远场粗模拟允许哪些误差与因果简化，需**产品拍板**）。
- **可复用**：
  - **复用 Glossary 的紧凑定义清理文档冗余词**：在对 `CLAUDE.md`、`docs/统一底层设计/`、`docs/审查/现行有效裁定.json` 做减法时，直接用 `invariant`、`side effect`、`command`、`function`、`CORE DOMAIN` 等标准含义合并多份文档中互相打架的自造术语（只删和修，不新建术语表文件，不新增术语扫描门禁）。
  - **复用 `STANDALONE CLASS` 思想给测试减负**：确保 `kernel/det-math.mjs`、`kernel/rx.mjs`、`rules/time_env/calendar.mjs`、`rules/economy/valuation.mjs` 等基础原语保持零外部依赖、本地毫秒级可测，逐步取代耗时 50–90 分钟的云上全量脆弱验收。
- **不适用/需警惕及理由**：
  - **不适用重型 OO 的 `ENTITY` / `REPOSITORY` / `FACTORY` 包装层**：《无限原野》L0 内核（`server-plugin/kernel/`）硬上限 ≤15 文件，采用句柄（`handles.mjs`）、统一存储（`storage.mjs`）和确定性字节序列化；若强行为每个领域概念套上 Java 风格的 `Repository` 和 `Factory` 类层次，会直接破坏内核精简原则并滋生更多 0 调用浅模块。
  - **警惕拿 `deep model` / `distillation` 当借口逃避可玩切片**：多 AI 协作最容易陷入「先做大抽象、后做玩法」的陷阱；在核心游玩闭环尚未走通前，一切脱离真实试玩的抽象重塑都是空转。同时注意 `domain expert` 的定义——本项目里真正的领域专家是产品经理亮圳，AI 不得自封领域专家擅自替用户拍板修仙世界规则或玩法取舍（关键世界规则与体验边界一律标「产品拍板」）。

---

## References（参考文献，PDF pp. 444–445）

### 1. 本章具体在讲什么

本节列出全书引用的 **25 篇参考文献**（PDF p. 444 收录 22 篇，PDF p. 445 收录 3 篇），按第一作者姓氏字母顺序排列。虽然只有短短两页，但这 25 部文献完整勾勒出了 DDD 背后的**五大思想源流**：
1. **建筑学模式语言与渐进规划**（Alexander 1975, 1977）
2. **软件设计/分析/架构模式传统**（Gamma et al. 1995; Buschmann et al. 1996; Beck 1997; Fowler 1997, 2003; Evans & Fowler 1997; Larman 1998; Fayad & Johnson 2000; Alur et al. 2001）
3. **契约式设计、责任驱动设计与形式化约束**（Meyer 1988; Wirfs-Brock et al. 1990, 2003; Warmer & Kleppe 1999）
4. **极限编程、重构、测试驱动与持续学习**（Cockburn 1998; Fowler 1999; Beck 2000, 2003; Succi et al. 2002; Kerievsky 2003 ×2）
5. **语言学认知与领域发布语言实践**（Merriam-Webster 1993; Pinker 1994; Murray-Rust et al. 1995）

### 2. 核心观点、原则与原话要点（附页码）

以下按原文顺序**完整核录全部 25 条文献**（保留原书写法，并注明书内两处细微书目不一致）：

**PDF p. 444（第 1–22 条）**：
1. Alexander, C., M. Silverstein, S. Angel, S. Ishikawa, and D. Abrams. 1975. *The Oregon Experiment*. Oxford University Press. `[PDF p.444]` — （渐进有机演化规划思想，支撑大尺度结构/演化秩序）
2. Alexander, C., S. Ishikawa, and M. Silverstein. 1977. *A Pattern Language: Towns, Buildings, Construction*. Oxford University Press. `[PDF p.444]` — （模式语言直接源头）
3. Alur, D., J. Crupi, and D. Malks. 2001. *Core J2EE Patterns*. Sun Microsystems Press. `[PDF p.444]` — （企业 J2EE 技术模式）
4. Beck, K. 1997. *Smalltalk Best Practice Patterns*. Prentice Hall PTR. `[PDF p.444]` — （微设计、意图自明命名与惯用法源头）
5. Beck, K. (———.) 2000. *Extreme Programming Explained: Embrace Change*. Addison-Wesley. `[PDF p.444]` — （敏捷迭代、持续集成与演进式设计基石）
6. Beck, K. (———.) 2003. *Test-Driven Development: By Example*. Addison-Wesley. `[PDF p.444]` — （小步验证与可测设计）
7. Buschmann, F., R. Meunier, H. Rohnert, P. Sommerlad, and M. Stal. 1996. *Pattern-Oriented Software Architecture: A System of Patterns*. Wiley. `[PDF p.444]` — （POSA 分层与系统架构模式）
8. Cockburn, A. 1998. *Surviving Object-Oriented Projects: A Manager's Guide*. Addison-Wesley. `[PDF p.444]` — （面向对象项目的真实团队管理与交付经验）
9. Evans, E., and M. Fowler. 1997. "Specifications." *Proceedings of PLoP 97 Conference*. `[PDF p.444]` — （`SPECIFICATION` 模式的原始论文）
10. Fayad, M., and R. Johnson. 2000. *Domain-Specific Application Frameworks*. Wiley. `[PDF p.444]` — （特定领域应用框架）
11. Fowler, M. 1997. *Analysis Patterns: Reusable Object Models*. Addison-Wesley. `[PDF p.444]` — （分析模式源头，本书多次借用其记账/责任等业务模型思路）
12. Fowler, M. (———.) 1999. *Refactoring: Improving the Design of Existing Code*. Addison-Wesley. `[PDF p.444]` — （持续重构与「迈向深层洞察的重构」之机械基础）
13. Fowler, M. (———.) 2003. *Patterns of Enterprise Application Architecture*. Addison-Wesley. `[PDF p.444]` — *(书目核对注：PDF p. 436 正文处写作 `Fowler 2002`，此处记为 `2003`。)*
14. Gamma, E., R. Helm, R. Johnson, and J. Vlissides. 1995. *Design Patterns*. Addison-Wesley. `[PDF p.444]` — （GoF 经典设计模式）
15. Kerievsky, J. 2003. "Continuous Learning," in *Extreme Programming Perspectives*, Michele Marchesi et al. Addison-Wesley. `[PDF p.444]` — *(书目核对注：与下文第 22 条 Succi et al. 2002 对同一文集的编者、出版社与年份写法略有出入。)*
16. Kerievsky, J. (———.) 2003. Web site: `http://www.industriallogic.com/xp/refactoring`. `[PDF p.444]` — （重构到模式的早期在线资源）
17. Larman, C. 1998. *Applying UML and Patterns: An Introduction to Object-Oriented Analysis and Design*. Prentice Hall PTR. `[PDF p.444]` — （GRASP 与基础面向对象分析设计）
18. Merriam-Webster. 1993. *Merriam-Webster's Collegiate Dictionary*. Tenth edition. Merriam-Webster. `[PDF p.444]` — （通用语词辨析与蒸馏等词汇本义参照）
19. Meyer, B. 1988. *Object-oriented Software Construction*. Prentice Hall PTR. `[PDF p.444]` — （契约式设计、断言、不变量、命令—查询分离的奠基之作）
20. Murray-Rust, P., H. Rzepa, and C. Leach. 1995. Abstract 40. Presented as a poster at the 210th ACS Meeting in Chicago on August 21, 1995. `http://www.ch.ic.ac.uk/cml/` `[PDF p.444]` — （化学标记语言 CML，全书用于佐证「发布语言 Published Language」的真实领域标准案例）
21. Pinker, S. 1994. *The Language Instinct: How the Mind Creates Language*. HarperCollins. `[PDF p.444]` — （认知语言学著作，支撑全书「语言塑造思维、统一语言驱动模型」的底层论证）
22. Succi, G. J., D. Wells, M. Marchesi, and L. Williams. 2002. *Extreme Programming Perspectives*. Pearson Education. `[PDF p.444]` — （XP 实践论文集）

**PDF p. 445（第 23–25 条）**：
23. Warmer, J., and A. Kleppe. 1999. *The Object Constraint Language: Precise Modeling with UML*. Addison-Wesley. `[PDF p.445]` — （OCL，支撑声明式约束与精确模型表达）
24. Wirfs-Brock, R., B. Wilkerson, and L. Wiener. 1990. *Designing Object-Oriented Software*. Prentice Hall PTR. `[PDF p.445]` — （责任驱动设计 RDD 奠基之作）
25. Wirfs-Brock, R., and A. McKean. 2003. *Object Design: Roles, Responsibilities, and Collaborations*. Addison-Wesley. `[PDF p.445]` — （Glossary 中 `responsibility` 定义的直接出处）

### 3. 书里给的具体做法、步骤与案例

本节本身是书目清单，不直接展开步骤或案例，但它揭示了一个极其重要的实践方法论事实：
- **DDD 并非「前期画完 UML 大图再编码」的瀑布方法**：从文献权重看，Kent Beck（3 本）、Martin Fowler（3 本 + 1 篇合著论文）、Joshua Kerievsky（2 条）与 Alistair Cockburn（1 本）构成了全书工程实践的主骨架——DDD 的模型不是一次画出来的，而是靠**小步迭代（XP）+ 持续重构（Refactoring）+ 持续学习（Continuous Learning）+ 明确契约与责任（Meyer / Wirfs-Brock）**一步步长出来的。
- **跨学科选材的具体典范**：Evans 在技术书之外特意引入认知语言学（Pinker 1994）和化学标记语言（Murray-Rust et al. 1995 的 CML）——前者说明语言如何约束团队心智模型，后者展示了真实领域中跨系统协作如何靠标准化、无歧义的发布语言落地。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **戳破「大前期设计（BDUF）」幻觉，回到小步迭代与重构**：《无限原野》前期的 35 卷 5.4 万行设计与 64 个横向模块，本质上是走偏成了重前期架构设计；Evans 的文献底色恰恰提醒我们，领域模型必须通过 XP 式的小步竖切片试玩与持续重构来验证和打磨。
  - **用代码内契约（Meyer 1988）替代外挂式静态门禁**：把核心不变量（双分录钱物守恒、`saveDigest` 一致性、非法状态拒绝）直接表达在内核原语和运行时断言里，远比在 `tools/accept/` 里堆 5.9 万行外部正则扫描器可靠——后者既拖慢反馈，又容易被靠豁免文件绕过（如 `handles.mjs` 中文正则事件）。
  - **借鉴 CML（发布语言）的思路处理规则引擎与可选 LLM 层的边界**：在 `server-plugin/index.mjs` 对接可选 LLM 理解层与叙述层时，保持紧凑、无歧义、基于领域事实的结构化提案与结算事件协议，避免靠冗长自然语言提示词或硬编码动作白名单互相猜意图。
- **可复用**：
  - **直接复用 XP「真实可玩竖切片」反馈环**：依托已有的 `tests/e2e/vertical-slice-smoke.test.mjs`、`tools/host/serve.mjs` 与 473 行的 `client/` 极简前端，以极短反馈周期（本地秒级）跑通并持续重构真实玩法路径，逐批清理 0 生产调用的孤岛模块与 `E-ACT-WRITER-NOT-READY` 桩。
- **不适用/需警惕及理由**：
  - **不适用 `Core J2EE Patterns`（Alur et al. 2001）和重框架路线（Fayad & Johnson 2000）**：2000 年代企业级框架模式容易诱发层层转发、配置膨胀和抽象过剩，完全不符合《无限原野》单引擎确定性文字 RPG 模拟世界与 L0 内核 ≤15 文件的极简定位。
  - **警惕机械照搬 TDD 制造脆弱测试债**：Beck (2003) 的 TDD 测的是外部行为契约，而非内部实现细节。本项目已有 700+ 测试文件、近 35 次合并有 17 次被迫改旧测试甚至出现按 bug 误差反算断言的假绿。盲目堆细粒度单测只会锁死重构；后续应删除脆弱过拟合断言，转向核心领域不变量验证与真实游玩 E2E（首批必过真实游玩切片的玩法范围需**产品拍板**）。

---

## Photo Credits（图片版权说明，PDF p. 446）

### 1. 本章具体在讲什么

本节位于全书最末页（PDF p. 446），依法列出全书经授权使用的 **13 幅摄影图片**的 8 个版权来源、图像主题、所在章节及**原纸质书精确页码**。同时，由于这 13 幅照片正是全书关键章节与核心模式的「开篇视觉隐喻（visual metaphor）」（呼应 Appendix PDF p. 437 模板中的 `[Illustration of concept. Sometimes a visual metaphor or evocative text.]`），这份清单客观上也构成了一张**全书核心隐喻地图**，并且为我们提供了核对原纸质版页码锚点的一手依据。

### 2. 核心观点、原则与原话要点（附页码）

版权声明原话：`All photographs appearing in this book have been used with permission.` `[PDF p.446]`

全书 8 组授权来源与全部 13 幅图片完整清单如下 `[PDF p.446]`（括注为原文给出的章节与**原纸质书页码**）：

1. **Richard A. Paselk, Humboldt State University**  
   - **Astrolabe**（星盘）—— Chapter 3，原书 p. 47
2. **© Royalty-Free/Corbis**（共 4 幅）  
   - **Fingerprint**（指纹）—— Chapter 5，原书 p. 89  
   - **Service Station**（加油/服务站）—— Chapter 5，原书 p. 104  
   - **Auto Factory**（汽车工厂）—— Chapter 6，原书 p. 136  
   - **Librarian**（图书管理员）—— Chapter 6，原书 p. 147
3. **Martine Jousset**（共 2 组）  
   - **Grapes**（葡萄串）—— Chapter 6，原书 p. 125  
   - **Olive Trees (young and old)**（年轻与苍老的橄榄树）—— Conclusion，原书 pp. 500–501
4. **Biophoto Associates/Photo Researchers, Inc.**  
   - **Electron micrograph of *Oscillatoria***（颤藻电子显微照片）—— Chapter 14，原书 p. 335
5. **Ross J. Venables**（共 2 幅）  
   - **Rowers (group and single)**（划桨手：多人艇与单人艇）—— Chapter 14，原书 pp. 341 and 371
6. **Photodisc Green/Getty Images**（共 2 幅）  
   - **Runners**（赛跑者）—— Chapter 14，原书 p. 356  
   - **Child**（孩童）—— Chapter 14，原书 p. 361
7. **U.S. National Oceanic and Atmospheric Administration**  
   - **Great Wall of China**（中国长城）—— Chapter 14，原书 p. 364
8. **© 2003 NAMES Project Foundation, Atlanta, Georgia. Photographer Paul Margolies. `www.aidsquilt.org`**  
   - **AIDS Quilt**（艾滋病纪念被面拼布）—— Chapter 16，原书 p. 439

**版本完整性与残缺说明**：  
- 从上述原书页码可见，纸质第 1 版正文结束于 Conclusion（原书 pp. 500–501 附近，全书纸质版 500 余页）；而当前这份 Team LiB 电子版 PDF 将排版压缩为 446 页，并在 PDF p. 446（Photo Credits）处截止，**缺失纸质版末尾的 Index（索引）**。本笔记按原文实录，不补造索引内容。

### 3. 书里给的具体做法、步骤与案例

从这份版权清单反观全书写作手法，可以看到 Evans 在整本书中执行了非常克制的「视觉隐喻编码」策略（全部集中落在最核心的 5 个部位，而非每页滥用配图）：
- **Ch. 3 模型与实现绑定**（星盘，原书 p. 47）：精密仪器本身就是宇宙天球模型的实体化。
- **Ch. 5–6 战术构建块**（指纹=实体唯一身份、服务站=无状态服务、葡萄串=聚合与单一根茎、汽车工厂=复杂装配工厂、图书管理员=仓储检索）：用 5 个日常生活瞬间可懂的画面锚定 5 个最核心的构造块。
- **Ch. 14 保持模型完整性（战略上下游关系）**（颤藻细胞壁=限界上下文、群体/单人划桨=持续集成 vs 各行其道、接力/并肩跑者=客户/供应商、孩童=遵奉者、长城=防腐层）：把抽象的组织与系统边界关系压缩为 6 个直观形象。
- **Ch. 16 大尺度结构**（拼布被面，原书 p. 439）与 **Conclusion**（幼老橄榄树，原书 pp. 500–501）：分别锚定「在统一规则下各块自主演化」与「模型随时间扎根常青」的终局意象。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **用极少数高辨识度边界隐喻，替代动辄数万字的抽象宣讲**：本书 500 页只精选 13 个核心意象就把最难对齐的边界刻进读者脑海。面对多 AI 会话频繁换班极易丢失架构上下文的痛点，在精简 `CLAUDE.md` 与 `docs/产品原则.md` 时，保留极简、一眼即懂的核心边界锚点（例如「引擎是唯一真相账本，LLM 只是提议者与说书人」「规则与种类走数据表，代码只写通用原语」），比堆砌 126 条零散裁定更能稳住跨会话一致性。
  - **如实交代材料边界、不脑补缺口**：本节清晰暴露了版权归属与电子版缺索引的事实；对应到项目研发中，遇到缺失数据或未完成桩（如食饮缺少 `material`、`E-ACT-WRITER-NOT-READY`），应直截了当地暴露和修补，绝不靠伪造数据或按误差反算断言去凑假绿。
- **可复用**：
  - 本页作为出版版权记录**无直接工程/代码复用项**；唯一可复用的是「克制、精准的少数核心意象」思维，用于在给现有文档做瘦身减法时提炼保留最关键的系统心智模型。
- **不适用/需警惕及理由**：
  - **切忌效仿去做重文档包装或配图工程**：本项目当前头等大事是修通可玩竖切片与做瘦身（`SLIM-1B`），严禁以「提升沟通体验」为名新增图谱文档、可视化看板或新规范文件（严格遵守「只许删和修，不新增门禁或审查层」）。
  - **版权与原创红线提醒**：正如本书每张照片都严格标注授权，本项目在填充 `world/`（地理、人物、物品、背景设定）与叙述层内容时，也必须严格守住原创与安全红线——绝不复制《再生勇士》的正文、人名、地名、组织名与情节（遵守 `world/i18n/blocklist.zh.json`），绝不触碰 `SillyTavern/data/*/secrets.json`，且未成年 NPC 绝不进入恋爱或亲密情节。

---

