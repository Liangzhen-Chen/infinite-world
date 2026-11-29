# 《A Philosophy of Software Design (1st Edition, 2018)》逐页精读骨架

- **作者**：John Ousterhout
- **来源**：`F:/dnd-tmp/books/2018-John Ousterhout-A Philosophy of Software Design.pdf`
- **实际版本**：Yaknyam Press 2018 第 1 版（188 页）
- **完整性与异常披露**：完整可读（188 页、358,441 字符，含 Preface、Ch.1–21、Summary of Design Principles、Summary of Red Flags）。版本差异说明：本 PDF 为 2018 第 1 版（Ch.21 为 Conclusion），不含 2021 第 2 版新增的 Ch.21 Decide What Matters。
- **阅读范围**：全部 11 个阅读单元（第 1 页至第 188 页，100% 逐页覆盖、无跳读）
- **完成时间**：2026-11-29 13:04 UTC

---

<!-- unit:u00 pages:1-24 -->

# 《A Philosophy of Software Design (1st Edition, 2018)》逐页精读：u00（PDF pp. 1–24）

> **版本与页码说明**：本精读对象为 John Ousterhout 著 *A Philosophy of Software Design* 2018 年第 1 版（具体印次见版权页：v1.01, November 2018，全书导出 PDF 共 188 页）。所提供文本导出中不含原书页眉/页脚的印刷页码，因此下文统一以 `[PDF p.X]` 精确标注，绝不虚构未在文本中出现的印刷页码；文本抽取中缺失的公式/配图与原文笔误均已如实注明。

---

## Front Matter & Preface（扉页、版权页、目录与前言｜PDF pp. 1–12）

### 1. 本章具体在讲什么

本部分包含全书的出版元数据、完整章节目录结构以及作者撰写的《前言（Preface）》，系统交代了本书的写作缘起、核心命题、教学实验背景、作者工程履历与阅读立场：

- **封面/扉页与版权信息（PDF pp. 1–3）**：
  - `[PDF p. 1]` 为空白页（电子版封面图未转为文本）。
  - `[PDF p. 2]` 扉页：书名 *A Philosophy of Software Design*，作者 John Ousterhout（Stanford University）。
  - `[PDF p. 3]` 版权页：Copyright © 2018 John K. Ousterhout，由 Yaknyam Press（Palo Alto, CA）出版；封面设计 Pete Nguyen 与 Shirin Oreizy（`www.hellonextstep.com`）；印次记录为 **2018 年 4 月 First Edition (v1.0)** 与 **2018 年 11 月 First Edition (v1.01)**；ISBN `978-1-7321022-0-0`；电子书（epub/mobi）由 Booknook.biz 制作。
- **全书目录结构（PDF pp. 4–8）**：完整列出 Preface、第 1–21 章（含全部小节标题）、Index、Summary of Design Principles、Summary of Red Flags，全书脉络清晰分为五大块：
  1. **复杂度与战略思维总论**：Ch.1 Introduction（1.1）；Ch.2 The Nature of Complexity（2.1–2.5）；Ch.3 Working Code Isn’t Enough（3.1–3.5）。
  2. **模块化与抽象深度核心原则**：Ch.4 Modules Should Be Deep（4.1–4.8）；Ch.5 Information Hiding (and Leakage)（5.1–5.10）；Ch.6 General-Purpose Modules are Deeper（6.1–6.6）；Ch.7 Different Layer, Different Abstraction（7.1–7.6）；Ch.8 Pull Complexity Downwards（8.1–8.4）；Ch.9 Better Together Or Better Apart?（9.1–9.9）；Ch.10 Define Errors Out Of Existence（10.1–10.11）；Ch.11 Design it Twice。
  3. **注释、命名与代码演化维护**：Ch.12 Why Write Comments? The Four Excuses（12.1–12.5）；Ch.13 Comments Should Describe Things that Aren’t Obvious from the Code（13.1–13.9）；Ch.14 Choosing Names（14.1–14.6）；Ch.15 Write The Comments First（15.1–15.6）；Ch.16 Modifying Existing Code（16.1–16.6）。
  4. **一致性、可读性、趋势与性能**：Ch.17 Consistency（17.1–17.4）；Ch.18 Code Should be Obvious（18.1–18.3）；Ch.19 Software Trends（19.1–19.7，涵盖 OOP/继承、敏捷、单元测试、TDD、设计模式、getters/setters）；Ch.20 Designing for Performance（20.1–20.5）。
  5. **收束与速查附录**：Ch.21 Conclusion、Index、Summary of Design Principles、Summary of Red Flags。
- **前言正文（PDF pp. 9–12）**：
  - **问题背景（PDF p. 9）**：人类写计算机程序已超过 80 年，业界在流程（敏捷）、工具（调试器、版本控制、测试覆盖率）、编程范式（OOP、FP）、设计模式和算法上讨论极多，但对“如何设计程序、好程序长什么样”这一核心问题却几乎没有推进，自 David Parnas 1971 年经典论文以来 45 年进展甚微。计算机科学最根本的问题是**问题分解（problem decomposition）**，但大学课程教 `for` 循环和面向对象，却几乎没有把问题分解作为核心主题的课程。同时，程序员之间的效率与质量差异巨大，人们常误以为设计能力是天生才华，但科学证据表明卓越表现更多源于高质量练习。
  - **教学起源与作者履历（PDF p. 10）**：为检验“软件设计是否可教”，作者在斯坦福开设了 **CS 190** 课程，采用类似英文写作课的迭代反馈机制，已讲授三轮，本书即提炼自该课程。作者坦承自己并无“全部答案”，早年既无设计课也无导师与代码审查，所有观点都来自亲身写过约 25 万行代码、参与从零构建多类大型基础设施系统及大量阅读他人代码的一手经验。
  - **开放立场、互动渠道与最高元原则（PDF p. 11）**：声明本书是一篇“观点之作（opinion piece）”，不自诩终极定论，欢迎读者对照自身经验质疑并讨论（给出 Google Group `software-design-book` 与邮箱 `software-design-book@googlegroups.com`），特别征集能用一两段话讲清的精彩案例。并强调一条凌驾于全书具体原则之上的最高元原则：**总体目标是降低复杂度**，若某条建议在你的实践中并未真正降低复杂度，就不要强行照搬。
  - **致谢与术语溯源（PDF p. 12）**：致谢 11 位审稿专家、提出“deep/shallow”术语替代“thick/thin”的 Christos Kozyrakis，以及 CS 190 的全体学生。

### 2. 核心观点、原则与原话要点（附页码）

1. **软件设计核心问题长期停滞** `[PDF p. 9]`：
   - 过去 80 余年业界热衷讨论流程、工具、范式、设计模式与算法，但软件设计本身的核心问题仍基本未被触及。
   - 援引 David Parnas 1971 年经典论文 *"On the Criteria to be used in Decomposing Systems into Modules"*，指出在此后 45 年里软件设计的业界水平并未超越该论文太多。
2. **计算机科学最根本的问题是“问题分解”** `[PDF p. 9]`：
   - 原话：*"The most fundamental problem in computer science is problem decomposition: how to take a complex problem and divide it up into pieces that can be solved independently."*
   - 阐释：将复杂问题拆解为可独立求解的模块，是程序员每天面对的核心设计任务，却在高校教学中长期缺席。
3. **设计能力是区分顶尖程序员与普通程序员的关键，且可通过高质量练习习得** `[PDF pp. 9–10]`：
   - 很多优秀程序员自己也难以口头归纳出优势来源，导致外界误以为是“天赋”。
   - 援引 Geoff Colvin《*Talent is Overrated*》的科学证据：卓越表现更取决于高质量练习而非天生才能；作者据此提出假设：设计能力可以教，且正是顶尖与普通程序员的分水岭。
4. **哲学化的高层原则必须在写代码、犯错与返工中内化** `[PDF p. 10]`：
   - 原话：*"The principles are fairly high level and border on the philosophical ('Define errors out of existence'), so it is hard for students to understand the ideas in the abstract. Students learn best by writing code, making mistakes, and then seeing how their mistakes and the subsequent fixes relate to the principles."*
   - 阐释：抽象听道理很难真正懂设计，必须通过“动手实现 → 暴露设计问题 → 对照原则重写修复”的循环才能吸收。
5. **经验主义与反教条立场（最高元原则）** `[PDF p. 11]`：
   - 本书每一条问题都是作者亲历，每一条方法都是作者亲用有效，但仍定位为 *opinion piece*，鼓励读者若不同意就追问“为什么”。
   - 最高元原则原话：*"I recommend that you take the suggestions in this book with a grain of salt. The overall goal is to reduce complexity; this is more important than any particular principle or idea you read here."*
   - 阐释：不要把书中的任何原则教条化；是否采用某原则的唯一裁判标准是“它到底有没有真的降低复杂度”。
6. **核心术语“深（deep）”与“浅（shallow）”的来源** `[PDF p. 12]`：
   - 经由 Christos Kozyrakis 建议，用 **"deep"** 和 **"shallow"** 形容类与接口，取代原先略显含糊的 **"thick"** 和 **"thin"**。

### 3. 书里给的具体做法、步骤与案例

- **教学/训练做法：斯坦福 CS 190 的“英文写作课式”迭代设计法** `[PDF p. 10]`：
  1. 提出一组高层软件设计原则。
  2. 学生从零开发一个有一定体量的真实软件项目（而非玩具题）。
  3. 进行深入、广泛的代码审查（extensive code reviews），逐项识别其中的设计问题。
  4. 学生根据反馈大幅重写/修改项目以消除问题，直观看到原则落地前后的对比效果。
  - 类比案例：传统英文写作课的「写初稿（draft）→ 获得反馈（feedback）→ 重写改进（rewrite）」流程。
- **作者方法论的工程案例来源（作者 25 万行代码的实践版图）** `[PDF p. 10]`：
  - 参与团队从零打造 **3 个操作系统**；
  - 多个文件与存储系统；
  - 基础设施工具：调试器（debuggers）、构建系统（build systems）、GUI 工具包（GUI toolkits）；
  - 一门脚本语言（注：原文未点名 Tcl，仅写 "a scripting language"）；
  - 多类交互式编辑器：文本、绘图、演示文稿、集成电路（IC）编辑器；
  - 大量阅读他人好坏兼有的代码。
- **全书审校与社区反馈机制** `[PDF pp. 11–12]`：
  - 邀请 Jeff Dean、Sanjay Ghemawat、John Hartman、Brian Kernighan、James Koppel、Amy Ousterhout、Kay Ousterhout、Rob Pike、Partha Ranganathan、Keith Schwartz、Alex Snaps 等一线系统大师审阅草稿。
  - 设立 `software-design-book` Google Group 收集读者反例与“一两段话就能说清的典型案例”用于后续版本修订。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **以“降低复杂度”作为凌驾一切教条的最高元原则**：当前仓库积累了 `docs/统一底层设计/`（35 卷 5.4 万行）、`docs/审查/现行有效裁定.json`（126 条）、`CLAUDE.md`、`docs/派活卡头规矩.md` 以及曾高达 5.9 万行的 `tools/accept/`，多份规矩互抄打架。前言的元原则直接支持亮圳“删除优先、只许删和修”的纠偏方向——任何不能实际降低游戏本体复杂度的裁定、规则文档或治理脚本，都不应再被当成神圣教条保留。
  - **把“问题分解”与“亲手写/改代码后的审视”重新拉回主会话核心**：CS 190 强调脱离真实写码与改码的抽象原则学不会；这正切中项目此前“主会话一刀切禁止碰代码、脱离实现手感、只转发设计文档”的痛点。设计者必须直面真实 diff 与可玩切片，而非只在纸面上叠 35 卷设计。
- **可复用**：
  - **“初稿 → 实操审查 → 重写收敛”的小闭环（仅用现有审 diff 流程，不新增审查层）**：在派发竖切片开发卡（如补齐 `world/actions/core.json` 的真实玩家动作、打通 `server-plugin/rules/sim/sim-tiers.mjs`）时，把“合并前对照复杂度原则审 diff 并就地修掉浅抽象/冗余桩”作为日常开发动作，直接消除 `E-ACT-WRITER-NOT-READY` 这类 0 生产调用孤岛，而非新建额外的静态扫描层。
  - **“深/浅模块”标尺用于审视现有 64 个规则文件**：结合全书目录预告的 Ch.4–10 框架，后续可直接用来评估 `server-plugin/rules/` 下哪些目录/文件是“接口复杂、实则空壳”的浅模块并合并删减（需待具体章节精读后制定具体重构清单，不干扰正在运行的 `SLIM-1B`）。
- **不适用/需警惕及理由**：
  - **警惕照搬“为了学习设计而从零大重写”的课堂模式**：CS 190 是从零建项目的教学场景，而《无限原野》已有确定的 `server-plugin/kernel/`（L0 ≤15 文件）、双分录账本 `rules/economy/ledger.mjs` 与确定性重放约束。不能借口“重学设计”推翻已稳定运行的内核或干预正在执行的 `SLIM-1B`，而应在现有代码上做最小完整删修；若涉及架构级大取舍或目录重写，需标明**「产品拍板」**由亮圳决定。
  - **警惕把“广泛代码审查（extensive code reviews）”误读为“加厚审查流程/多加一道 AI 门禁”**：亮圳已明确红线**“只许删和修，不新增门禁或审查层”**。借鉴 CS 190 的审查精神只能落到“读真实 diff、用真实试玩检验复杂度”，绝不能再向 `tools/accept/` 或多代理流水线里新增检查环节。

---

## Chapter 1: Introduction (It’s All About Complexity)（PDF pp. 13–17）

### 1. 本章具体在讲什么

第 1 章以副标题 ***(It’s All About Complexity)*** 开宗明义，说明软件工程最根本的瓶颈不是物理约束而是**人类对复杂度的理解极限**，对比了瀑布式前期大设计与增量式持续设计，并给出本书的定位与使用方法（Section 1.1）：

- **导言主干（PDF pp. 13–15）**：
  - **软件开发的本质与最大瓶颈（PDF p. 13）**：编程不受物理定律与身体协调性限制，是最纯粹的创造性活动；只要能在脑中想清楚一个系统，大概就能写出来。因此最大限制在于**理解自己所造系统的能力**。随着功能增加，微妙依赖堆积，开发者难以在脑中同时装下所有相关因素，导致开发变慢、bug 增多、成本飙升。复杂度随软件生命周期不可避免地增长，程序越大、参与人数越多，越难控制。
  - **工具的局限与对抗复杂度的两条总路径（PDF pp. 13–14）**：好工具能帮忙，但单靠工具存在天花板；要想更低成本地构建更强大的系统，必须让软件本身更简单。对抗复杂度有两条通用路径：① **消除复杂度**（让代码更简单、更显而易见，如消除特例、统一命名）；② **封装复杂度**（模块化设计，将系统拆成相对独立的模块，避免开发者一次直面全部复杂度）。
  - **软件的可塑性：为什么瀑布模型失败，而增量持续设计是必然（PDF pp. 14–15）**：软件不像建筑、轮船、桥梁那样一旦动工就难以改结构，而是高度可塑的。历史上软件设计曾模仿物理工程采用**瀑布模型**（需求→设计→编码→测试→维护，阶段隔离、往往由不同人负责、前期一次冻结全部设计），但软件的内在复杂度远超物理系统，前期根本不可能看清全部后果；问题直到编码深水区才暴露，此时已无力改动总体设计（原设计者甚至已调离），开发者只能**绕着问题打补丁（patch around）**，引发**复杂度爆炸**。因此现代项目普遍采用**增量/敏捷开发**：先设计、实现并评估一小块核心功能，趁系统还小时暴露并修正设计缺陷，再把经验带入下一批功能。由此得出核心结论：**软件设计永无止境，必须持续设计与持续重构**，开发者应时刻以复杂度为罗盘。
  - **全书两大目标（PDF p. 15）**：一是讲清软件复杂度的本质（定义、危害、识别方式）；二是提供降低复杂度的哲学级高层技术概念（不保证给出机械公式，而是用来比较设计备选方案、探索设计空间）。
- **1.1 How to use this book（PDF pp. 15–17）**：
  - 指出抽象原则难以仅靠书本小案例完全掌握，**最佳实践是将本书与代码审查（code reviews）结合使用**——看别人的代码比看自己的更容易发现设计坏味道。
  - 详细说明如何利用全书各章标注的 **红旗（Red Flags）** 驱动设计迭代：见红旗即停下、探索多种替代方案直至消除红旗，不要浅尝辄止。
  - 强调**适度与权衡（moderation and discretion）**：任何原则推到极端都会走向反面，优美的设计是互相竞争的理念之间的平衡，因此后续多章专设 `"Taking it too far"` 小节警示过犹不及。
  - 说明语言与适用边界：书中示例多用 Java/C++ 及 OOP 类，但原则同样适用于无 OOP 特性的语言（如 C 语言的函数）以及更大粒度的模块（如子系统、网络服务）。

### 2. 核心观点、原则与原话要点（附页码）

1. **编程的最大限制是人类理解系统的能力** `[PDF p. 13]`：
   - 原话：*"This means that the greatest limitation in writing software is our ability to understand the systems we are creating."*
   - 复杂度不可避免地随时间增长，且规模越大、人数越多越难驾驭。
2. **单靠开发工具无法突破复杂度天花板** `[PDF p. 13]`：
   - 原话：*"But there is a limit to what we can do with tools alone. If we want to make it easier to write software, so that we can build more powerful systems more cheaply, we must find ways to make software simpler."*
   - 简化设计虽不能阻止复杂度随时间增长，但能让我们在复杂度压垮团队前构建出更大、更强的系统。
3. **对抗复杂度的两条通用路径** `[PDF pp. 13–14]`：
   - **路径一：消除复杂度（Eliminate complexity）**——通过简化代码使其更显而易见，例如消除特例（eliminating special cases）、一致地使用标识符（using identifiers in a consistent fashion）。
   - **路径二：封装复杂度（Encapsulate complexity / Modular design）**——把系统划分为相对独立的模块，使开发者修改某一模块时不必理解其他模块的细节。
4. **瀑布式前期一次性大设计必然导致“打补丁式复杂度爆炸”** `[PDF p. 14]`：
   - 原话：*"Software systems are intrinsically more complex than physical systems; it isn’t possible to visualize the design for a large software system well enough to understand all of its implications before building anything."*
   - 当冻结的先期设计在实现阶段暴露缺陷而无法调整总体架构时，*"developers try to patch around the problems without changing the overall design. This results in an explosion of complexity."*
5. **软件设计贯穿全生命周期，初始设计几乎绝非最优** `[PDF p. 15]`：
   - 原话：*"Incremental development means that software design is never done... Incremental development also means continuous redesign. The initial design for a system or component is almost never the best one; experience inevitably shows better ways to do things."*
   - 要求开发者**计划拿出一定比例的时间持续做设计改进**，并时刻思考复杂度。
6. **本书提供的不是死板配方，而是用于比较设计方案的哲学指南** `[PDF p. 15]`：
   - 原话：*"Unfortunately, there isn’t a simple recipe that will guarantee great software designs. Instead, I will present a collection of higher-level concepts that border on the philosophical, such as 'classes should be deep' or 'define errors out of existence.' ... you can use them to compare design alternatives and guide your exploration of the design space."*
7. **红旗（Red Flags）驱动的重构纪律** `[PDF p. 16]`：
   - 红旗定义：*"signs that a piece of code is probably more complicated than it needs to be."*
   - 行动准则：*"when you see a red flag, stop and look for an alternate design that eliminates the problem... Don’t give up easily: the more alternatives you try before fixing the problem, the more you will learn."*
8. **每条规则都有例外，过犹不及（适度与权衡原则）** `[PDF p. 16]`：
   - 原话：*"Every rule has its exceptions, and every principle has its limits. If you take any design idea to its extreme, you will probably end up in a bad place. Beautiful designs reflect a balance between competing ideas and approaches."*
9. **跨语言与跨粒度普适性** `[PDF pp. 16–17]`：
   - 尽管以 Java/C++ 类为例，但方法级原则适用于 C 等非面向对象语言的函数，模块级原则适用于子系统（subsystems）或网络服务（network services）。

### 3. 书里给的具体做法、步骤与案例

- **对比案例 1：物理工程（桥梁/建筑/轮船）vs. 瀑布软件开发 vs. 增量迭代开发** `[PDF pp. 14–15]`：
  - *物理工程反例*：建造桥梁途中不可能改变支撑桥塔的数量，因此物理工程不得不前期冻结设计。
  - *瀑布软件反例*：按“需求 → 设计 → 编码 → 测试 → 维护”串联且分拨给不同人；设计一经冻结，编码期发现架构缺陷后原设计者往往已离组，只能不断打补丁绕行，最终复杂度失控。
  - *增量迭代正例*：挑选总体功能的一小块子集 → 设计 → 实现 → 评估 → 趁系统还小时修正设计缺陷 → 带着实战经验设计下一小批功能。
- **具体日常工作法 1：结合 Code Review 阅读本书** `[PDF p. 16]`：
  - 读他人代码时，逐一核对是否符合书中概念、怎样影响复杂度；用书末汇总的 Red Flags 识别问题并提出替代设计，同时从他人代码中吸收新技巧。
- **具体日常工作法 2：编码期的红旗拦截与多方案探索步骤** `[PDF p. 16]`：
  1. 编码中识别出红旗（感到某段代码比必要更复杂）；
  2. **立即停下**，不继续往上叠补丁；
  3. 尝试**多种**替代设计方案，直到找到能真正消除红旗的方案（前期可能要试好几次，绝不轻易妥协）；
  4. 持续积累，同时总结自己项目特有的新红旗。
- **具体日常工作法 3：预留持续重构时间预算** `[PDF p. 15]`：
  - 明确把“花一部分开发时间改进既有设计（continuous redesign）”纳入日常计划，而不是只在立项初做一次设计。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **精准诊断《无限原野》“前期瀑布式大设计”的历史病根**：项目先期撰写了 35 卷 5.4 万行 `docs/统一底层设计/` 并铺开 64 个横向规则模块（`server-plugin/rules/`），但 `world/actions/core.json` 一度只落地 2 个动作（`act_choose_origin`、`act_wait`），留下大量 0 生产调用孤岛和 `E-ACT-WRITER-NOT-READY` 桩；真一跑 `feat/s2-n1` 754 人模拟就暴露 10.5s/天且第 6 天全城渴死。这几乎是第 1 章批评“瀑布式冻结前期大设计、问题到实现深水区才暴露”的教科书级现场。后续必须彻底坚定 `docs/产品原则.md` 的**竖切片推进**——先打通小而完整的真实可玩闭环，用实玩暴露设计问题、就地重构，再扩功能（具体先做哪几条核心玩法切片属**「产品拍板」**）。
  - **“工具救不了本体复杂度”直击 6.2 万行治理工具膨胀症**：第 1 章明确指出 `tools alone` 有上限。项目游戏本体仅约 1.4 万行，治理与验收工具（`tools/accept/` 等）却膨胀到 6.2 万行，近 200 笔提交有 67% 没碰游戏代码/世界数据。这证明试图靠堆检测器、扫描器、裁定表来管住复杂度的路线已触顶；真正出路是简化游戏本体设计本身，而不是继续给工具层加码。
  - **两条总路径与亮圳红线高度同构**：“消除特例 + 一致命名”直接呼应永久红线**不准硬编码**（不写单意图特例分支，把变化收进 `world/` 数据表与共享原语）；“模块化封装”呼应 `server-plugin/kernel/`（无领域语义 L0 内核）与 `server-plugin/rules/` 的边界。
- **可复用**：
  - **在多 AI 协作中复用“红旗触发多方案试错”的审卡/写码习惯（不建新门禁）**：当 Sonnet/DeepSeek 写代码或主会话审 diff 时，遇到红旗（如为了过一条测试想写 `if (item === '燕麦粥')` 特例、或新增一个没人调的规则导出桩），立刻停下来退回规则层/原语层比较 2–3 种设计再动笔，这只需要把意识放进已有拆卡与审 diff 动作里，无需在 `tools/accept/` 里写新脚本。
  - **跨语言/跨粒度适用性可直接映射到本项目 JS/ESM + JSON 架构**：本书虽讲 Java/C++ 类，但明确说明方法级原则适用于普通函数、模块级原则适用于子系统。本项目 `server-plugin/` 是纯 ESM 模块（`.mjs` 函数集合）+ `world/` JSON 数据层，完全适用。
- **不适用/需警惕及理由**：
  - **警惕对“持续重构（continuous redesign）”的滥用导致偏离可玩切片**：本章强调花一部分时间持续改进设计，但在当前“67% 提交未碰游戏、长期横向空转”的现状下，若脱离真实游玩验收去搞“为了架构优雅的横向大重构”，反而会重演前期设计空转。持续重构必须**寄生在具体竖切片推进与删减冗余的改动中**，且不得干扰正在跑的 `SLIM-1B`；任何涉及大范围重构排期与功能交付的权衡需交**「产品拍板」**。
  - **警惕“把红旗做成强制静态拦截器”**：第 1 章的红旗是给人（及 AI 开发者）审视设计时用的**启发式信号**，且明确强调“每条规则都有例外”。绝不可把红旗翻译成新的正则/AST 门禁塞进 `tools/accept/`（此前 `handles.mjs` 中文正则就因机械门禁被靠豁免绕过），严守亮圳“只许删和修，不新增门禁或审查层”红线。

---

## Chapter 2: The Nature of Complexity（PDF pp. 18–24）

### 1. 本章具体在讲什么

第 2 章是全书的理论基石（作者明确指出后续所有章节都以本章假设为前提展开论证），系统回答了“什么是复杂度、它长什么样、它从哪里来、它为何难以遏制”四个根本问题：

- **开篇引论（PDF p. 18）**：最小化复杂度的第一步是认识敌人。**识别复杂度的能力**是一项极其关键的设计技能——判断一个设计是否简单比凭空创造简单设计更容易；一旦能一眼识别“这太复杂了”，就能在投入大量成本前果断换方案，久而久之总结出哪些手法通向简单、哪些通向复杂。
- **2.1 Complexity defined（PDF pp. 18–19）**：给出实用主义定义——复杂度不是代码量或功能多寡，而是系统结构中任何**让系统难以理解和修改**的因素。从投入产出比、开发者当下体验、**高频工作权重**（含一个粗略数学刻画，注：PDF 文本导出遗漏了公式图，仅保留公式的文字定义）以及**“读者比作者更能感知复杂度”**四个维度精确定界。
- **2.2 Symptoms of complexity（PDF pp. 19–22）**：总结复杂度的三大外在症状——**变更放大（Change amplification）**、**认知负荷（Cognitive load）**、**未知的未知（Unknown unknowns）**。配合网站横幅配色（Figure 2.1(a)(b)(c)）与 C 语言内存分配释放两个经典例子逐一剖析，并破除“代码行数少=简单”的迷思；明确指出三者中**未知的未知最为致命**，由此引出好设计的核心目标之一——**显而易见性（Obviousness）**。
- **2.3 Causes of complexity（PDF pp. 22–24）**：直指复杂度的两大根源——**依赖（Dependencies）**与**晦涩/不透明（Obscurity）**。阐明依赖无法彻底消除、甚至往往是有意引入的，设计的目标是减少依赖数量并把剩余依赖变得简单、显式、可被工具/编译器管理；阐明晦涩不仅是文档不足，更是设计缺陷（需要巨量文档本身就是红旗）。最后建立起完整的因果映射：**依赖 → 变更放大 + 认知负荷；晦涩 → 未知的未知 + 认知负荷**。
- **2.4 Complexity is incremental（PDF p. 24）**：揭示复杂度最棘手的演化特征——它不是某一次灾难性失误造成的，而是由成百上千个“看似无伤大雅”的小依赖与小晦涩日积月累而成。一旦积重难返，修掉单个小问题几乎看不到效果，因此必须采取**“零容忍”哲学**（引出第 3 章）。
- **2.5 Conclusion（PDF p. 24）**：简要收束全章因果链条：依赖与晦涩的累积 → 三大症状 → 每次加新功能都要改更多地方、花更多时间查资料，最坏情况下根本找不到所需信息 → 修改既有代码变得既困难又危险。

### 2. 核心观点、原则与原话要点（附页码）

1. **识别复杂度比创造简单设计更容易，且能反推简单设计** `[PDF p. 18]`：
   - 原话：*"It is easier to tell whether a design is simple than it is to create a simple design, but once you can recognize that a system is too complicated, you can use that ability to guide your design philosophy towards simplicity."*
2. **复杂度的实用定义** `[PDF pp. 18–19]`：
   - 原话：*"Complexity is anything related to the structure of a software system that makes it hard to understand and modify the system."*
   - 具体表现：难理解代码如何工作；小改进需大工作量；不清楚该改系统哪些部位；修一个 bug 容易引入另一个 bug。
   - 投入产出视角：复杂系统中小改进耗大力，简单系统中大改进耗小力。
3. **复杂度是开发者的当下体验，不等同于系统规模或功能丰富度** `[PDF p. 19]`：
   - 一个庞大、功能精巧但容易修改的系统，按本书定义并**不复杂**；相反，一个很小、功能简陋的系统也可能**非常复杂**。
4. **复杂度按开发者高频接触的时间加权（含隔离原则）** `[PDF p. 19]`：
   - 粗略数学刻画（*注：PDF p. 19 文本抽取中缺少原书显示公式图形，原书此处公式意为 $C = \sum c_p t_p$，正文明确给出了各符号文字含义*）：系统总体复杂度 $C$ 由各部分 $p$ 的复杂度 $c_p$ 乘以开发者花在该部分上的时间比例 $t_p$ 决定。
   - 核心推论原话：*"Isolating complexity in a place where it will never be seen is almost as good as eliminating the complexity entirely."*（把复杂度隔离到永远不会被触及的地方，几乎等同于彻底消除它。）
5. **复杂度的“读者裁定原则”** `[PDF p. 19]`：
   - 原话：*"Complexity is more apparent to readers than writers. If you write a piece of code and it seems simple to you, but other people think it is complex, then it is complex."*
   - 职责声明：*"Your job as a developer is not just to create code that you can work with easily, but to create code that others can also work with easily."* 遇到认知落差时，应主动追问他人为何觉得复杂。
6. **症状一：变更放大（Change amplification）** `[PDF p. 20]`：
   - 定义：一个看似简单的改动，却被迫在许多不同地方修改代码。
   - 设计目标：减少每项设计决策所波及的代码范围。
7. **症状二：认知负荷（Cognitive load）与“代码行数 ≠ 简单”警告** `[PDF p. 20]`：
   - 定义：开发者为完成一项任务必须掌握的信息量；越高越耗时，越容易因漏掉关键细节而引入 bug。常见来源：方法繁多的 API、全局变量、不一致、模块间依赖。
   - 反迷思原话：*"Sometimes an approach that requires more lines of code is actually simpler, because it reduces cognitive load."*（有些框架虽能用寥寥数行写出应用，但搞清楚该写哪几行极其困难；代码行数多一点、但降低认知负荷的方案反而更简单。）
8. **症状三：未知的未知（Unknown unknowns）——三大症状中最恶劣** `[PDF pp. 21–22]`：
   - 定义：不清楚完成任务到底要改哪些代码，或者必须掌握哪些信息才能安全完成。
   - 为何最恶劣：变更放大虽烦人，但只要知道改哪儿，改完就能工作；高认知负荷虽耗时，但只要知道看哪儿，改对概率仍高；而未知的未知让你根本不知道存在隐患，直到改完出 bug 才暴露。你不可能读完整个系统的每一行代码，而且就算全读完也可能漏掉未写入文档的微妙设计决策。
9. **好设计的核心目标：显而易见性（Obviousness）** `[PDF p. 22]`：
   - 原话：*"An obvious system is one where a developer can make a quick guess about what to do, without thinking very hard, and yet be confident that the guess is correct."*（它是高认知负荷与未知的未知的反面，将在 Ch.18 详述。）
10. **根源一：依赖（Dependencies）** `[PDF pp. 22–23]`：
    - 定义：一段代码无法被孤立地理解与修改，它与别的代码存在关联，改动它时必须考虑和/或同步改动别的代码。
    - 不可彻底消除，且新建类/API 本身就是有意引入依赖；设计目标是**减少依赖数量，并让留存依赖尽可能简单、显而易见**（可搜索、可由编译器校验）。
11. **根源二：晦涩（Obscurity）与“巨量文档红旗”** `[PDF p. 23]`：
    - 定义：重要信息不显而易见（如泛化变量名、缺单位说明、隐蔽依赖、命名不一致）。
    - **重要红旗（Red Flag）**原话：*"The need for extensive documentation is often a red flag that the design isn’t quite right. The best way to reduce obscurity is by simplifying the system design."*（需要铺天盖地的文档本身往往就是设计不对劲的红旗；消除晦涩的最佳手段是简化设计本身。）
12. **根源与症状的精确因果映射** `[PDF pp. 23–24]`：
    - **Dependencies** → **Change amplification** + **High cognitive load**。
    - **Obscurity** → **Unknown unknowns** + **High cognitive load**。
13. **复杂度的增量累积性与“零容忍”原则** `[PDF p. 24]`：
    - 原话：*"Complexity isn’t caused by a single catastrophic error; it accumulates in lots of small chunks."*
    - 单个小依赖或小晦涩看似无害，但成百上千次“这一次没关系”累加后，任何改动都会撞上好几个雷，且届时修单个点已无济于事。
    - 对策：必须秉持 **“zero tolerance（零容忍）”** 哲学（见 Ch.3）。

### 3. 书里给的具体做法、步骤与案例

- **核心对比案例 1：网站横幅背景色演进三连图（Figure 2.1(a)(b)(c)）** `[PDF pp. 20–23]`：
  - *注：PDF p. 21 文本导出仅保留了 Figure 2.1 的完整图注，未包含三幅示意图本身；另 PDF p. 21 正文存在原文笔误 `"then the the emphasis color"`（重复词 "the"）。*
  - **图 2.1(a) 反例（变更放大 + 隐式页面互依）**：早期网站在每个页面里硬编码横幅背景色，几千个页面互相隐式依赖“必须同色”，换一次底色需要手工改遍全站。
  - **图 2.1(b) 正例（用显式 API 依赖替换隐式依赖）**：在中心位置定义共享变量 `bannerBg` 并提供读取 API，各页面渲染时引用该值。做法上并未“消灭一切依赖”，而是把难以管理的页面间隐式依赖，替换成**显式、可全局搜索、甚至可被编译器检查的单一变量依赖**，改一处即可换全站配色。
  - **图 2.1(c) 反例（未知的未知）**：全站看似已统一用 `bannerBg`，但少数页面额外硬编码了更深一号的强调色（emphasis color）来配衬横幅底色。当开发者修改 `bannerBg` 时，根本意识不到还有强调色需要同步调整；就算隐约知道，也不清楚哪些页面用到了强调色，被迫全站逐页搜索。
- **正反案例 2：C 语言内存分配与释放职责归属（降低认知负荷）** `[PDF p. 20]`：
  - *反例*：C 函数内部 `malloc` 分配内存后返回指针，默认要求调用方记得 `free`。这给调用方施加了额外认知负荷，一旦遗漏就造成内存泄漏。
  - *正例做法*：重构模块边界，让**分配内存的同一个模块同时负责释放内存**，调用方完全不必操心释放问题，直接消减认知负荷。
- **反例 3：代码极短但认知负荷极高的框架** `[PDF p. 20]`：
  - 某些框架宣称寥寥几行代码就能搭出应用，但开发者必须掌握大量晦涩规则才能摸清“究竟该写哪几行”，说明绝对不能用代码行数（LOC）当作复杂度的代理指标。
- **依赖案例 4：网络协议收发端 & 方法签名** `[PDF p. 22]`：
  - 网络协议的发送端（sender）和接收端（receiver）代码虽分开存放，但必须共同遵守协议，改一端几乎必然要改另一端。
  - 方法签名在实现与所有调用点之间建立依赖：新增一个参数，就必须同步修改所有调用点。
- **晦涩案例 5：四个典型晦涩反例** `[PDF p. 23]`：
  1. 泛化变量名（如 `time`）几乎不传达语义；
  2. 变量文档没写单位（如毫秒还是秒），迫使开发者满代码库搜索用法来猜；
  3. 隐蔽表项依赖：新增一个错误状态码（error status）时，必须同步在另一个字符串消息表里补一条对应文案，但在状态码声明处完全看不出存在这张表；
  4. 同名异义不一致：同一个变量名被用于两种不同目的。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **三大症状直接精准映射《无限原野》的四大现实痛点**：
    1. **变更放大**：近 35 次合并有 17 次被迫跟着改旧验收测试，甚至出现按 bug 误差反算断言的假绿；规矩分散在 `CLAUDE.md`、`docs/派活卡头规矩.md`、`docs/审查/现行有效裁定.json`（126 条）与 `tools/accept/` 中，改一条设计往往要多处同步修改。
    2. **认知负荷**：新开一个 AI 会话（Sonnet/DeepSeek/Opus）要上手改一行游戏逻辑，面对 35 卷 5.4 万行文档、64 个规则文件、700+ 测试文件与 6.2 万行治理工具，认知负荷极高，极易丢掉架构上下文、写浅模块或凑测试假绿。同时要注意“LOC ≠ 简单”——例如 `server-plugin/kernel/rx.mjs` 表达式或 `world/` JSON 配置虽写法简短，若语义晦涩、单位/维度约定不显式，认知负荷反而比直白的 `.mjs` 函数更高。
    3. **未知的未知（最致命）**：`feat/s2-n1` 第 6 天白石镇 754 人全城渴死，根因正是**典型的 Figure 2.1(c) 式未知的未知**——60+ 种食饮数据缺 `material` 字段、且 `server-plugin/rules/sim/sim-tiers.mjs` 未接入主循环，这种“数据表字段缺失 ↔ `body.mjs` 生存消费规则 ↔ 模拟分层调度”之间的隐蔽跨层依赖，在单测绿灯时完全看不出来，直到跑长周期模拟才全城暴毙。类似的还有“新增规则模块却无人调用形成 0 生产调用孤岛”。
  - **“需要巨量文档是设计有问题的红旗”直指 5.4 万行先期设计文档**：游戏本体 1.4 万行却配了 5.4 万行 `docs/统一底层设计/` + 126 条裁定，按本章定义这就是强烈的晦涩红旗。今后减负不应靠“再写一份导读/速查文档”叠床架屋，而应靠**把规则边界和数据结构本身修得显而易见**，并同步清理过时文档。
  - **“读者裁定复杂度”对多 AI 换班协作具有决定性意义**：在多工作树、频繁换会话的开发模式下，**下一班 AI 就是“读者”**。如果上一班 Sonnet/DeepSeek 写的代码“当前会话自己觉得能跑通”，但下一班会话读不懂、改不动、反复踩坑，按第 2 章标准它就是高复杂度代码，必须简化。
- **可复用**：
  - **用 $C = \sum c_p t_p$（加权复杂度隔离原则）指导核心/外围分层**：
    - `server-plugin/kernel/`（L0 ≤15 文件，含 `storage.mjs`、`transaction.mjs`、`det-math.mjs`、`save.mjs` 等）如果接口稳定、几乎无需频繁改动（$t_p \to 0$），其内部确定性数学/字节序列化复杂度就被良好隔离了；
    - 真正拉高全仓有效复杂度 $C$ 的，是高频改动区（$t_p$ 极大）：`world/actions/core.json`、`server-plugin/rules/act/`、`rules/body/`、`rules/economy/`、`rules/sim/sim-tiers.mjs` 以及 `tests/` 与 `tools/accept/`。因此删修资源应优先投入到**高频改动区减依赖、除晦涩**，而非去反复雕琢极少触碰的底层文件。
  - **把“隐蔽数据-规则依赖”改成“显式、单一来源、启动/构筑即显露”的简单依赖（图 2.1(a/c) → 2.1(b)）**：针对类似“错误码 ↔ 文案表”或“60+ 食饮缺 `material` ↔ 喝水规则静默失效”的隐蔽依赖，复用的做法是在现有 `server-plugin/rules/load/registry.mjs` 或 `mount.mjs` 加载/编译数据时直接统一推导或由公共原语校验/兜底（落在规则层与原语层，不写单物品特判、也不在 `tools/accept/` 新增离线扫描门禁），消除“改了 A 表却不知道 B 规则依赖它”的未知的未知。
  - **清理“改一处功能被迫改 17 次旧测试”的测试耦合**：检查 `tests/` 中直接锁死内部实现细节（高依赖、高变更放大）的脆弱单测，逐步以少量覆盖真实玩法的端到端试玩测试（如 `tests/e2e/vertical-slice-smoke.test.mjs` 方向）替代易碎内部断言（具体删改旧单测的尺度若影响既有验收口径，需标明**「产品拍板」**）。
- **不适用/需警惕及理由**：
  - **警惕把 2.4 节“零容忍（zero tolerance）”扭曲为“新建静态门禁或强迫症式阻塞交付”**：第 2 章的“零容忍”是指开发者自己写代码时拒绝为了省事而随手塞一个小特例、一个隐式依赖（这与亮圳“不准硬编码”一致）；但绝不能把它变成“为了零容忍就在 `tools/accept/` 新增 20 个 detector 门禁”或“每处小瑕疵都要开治理卡、延误真实可玩切片”。严守亮圳红线：**只许删和修，不新增门禁或审查层**，不干预正在跑的 `SLIM-1B`。
  - **警惕把“隔离复杂度”（2.1 节）当成保留死代码/僵尸模块的借口**：“永远不被触及的复杂模块几乎不增加复杂度”的前提是**该模块确实在被系统稳定使用且不会误导读者**；像本仓库中大量 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩，它们不仅不干活，还会持续污染 AI 读者的搜索结果、制造“未知的未知”和高认知负荷，必须直接删除，不能以“没人改它就不算复杂”为由留着。

---

<!-- unit:u01 pages:25-39 -->

# 《A Philosophy of Software Design (1st Ed., 2018)》逐页精读：u01（Ch.3–Ch.4，PDF pp. 25–39）

> **页码说明**：本单元原文仅标有 PDF 页码（`PDF pp. 25–39 / 188`），未印出书内印刷页码（仅在 PDF p.39 正文内部交叉引用了 `page 6`）。下文统一以 `[PDF p.XX]` 精确标明出处，不臆测未出现的印刷页码。

---

## Chapter 3: Working Code Isn’t Enough (Strategic vs. Tactical Programming)（PDF pp. 25–30）

### 1. 本章具体在讲什么

本章探讨决定软件设计质量的首要前提——开发者面对编程任务时的**心态（mindset）**，系统对比了**战术编程（Tactical Programming）**与**战略编程（Strategic Programming）**两条路线，并论证为什么战略编程不仅能产出更干净的设计，而且从长期看成本更低、速度更快 `[PDF p.25]`。

全章按 5 个小节展开完整脉络：
- **3.1 Tactical programming（战术编程）**`[PDF pp.25–26]`：揭示多数程序员与组织默认的“只求尽快让功能跑起来”的短视心态。结合前章“复杂度是增量累积的”这一前提，说明单个看似合理的快捷妥协如何在反复赶工与打补丁中滚雪球，最终把代码库拖入不可收拾的泥潭；并刻画了将战术编程推向极致的反面角色——**战术龙卷风（tactical tornado）**。
- **3.2 Strategic programming（战略编程）**`[PDF pp.26–27]`：扭转“能跑就行”的目标设定，提出开发者的首要目标是产出便于未来扩展的优秀设计，并需要建立**投资心态（investment mindset）**，将设计投入细分为**主动投资（proactive）**与**被动/响应式投资（reactive）**两类。
- **3.3 How much to invest?（应当投入多少？）**`[PDF pp.27–28]`：回答投资节奏与比例问题。先否定一次性大前期设计（瀑布模型），再提出**持续小额投资（总开发时间的 10–20%）**的具体建议，并借助 **Figure 3.1** 阐明战略与战术在时间轴上的进度反超拐点及“投资最终免费化”的机制。
- **3.4 Startups and investment（初创公司与设计投资）**`[PDF pp.28–30]`：直面“早期创业公司赶发版、负担不起 10–20% 投资”的常见反驳。指出代码一旦变成意大利面就几乎无法事后花钱雇人洗白，且烂代码库会毁掉招聘顶尖工程师的能力；随后用 **Facebook**（战术文化代表及其被迫转向）对照 **Google / VMware**（战略文化代表）做真实商业案例剖析。
- **3.5 Conclusion（结语）**`[PDF p.30]`：强调战略编程必须一贯坚持、把投资视为“今天就要做的事”而非“等忙完这波再清理”，警示赶工期的**滑坡效应（slippery slope）**。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **心态决定设计质量，且战略方式长期更便宜** `[PDF p.25]`
   - 核心观点：良好的软件设计首先取决于编程心态；比起只追求尽快让功能跑通的战术心态，投入时间做干净设计并及时修问题的战略方式，从长远看反而更省钱、更快（*"actually cheaper than the tactical approach over the long run"*）。
2. **战术编程的短视与复杂度的增量累积** `[PDF pp.25–26]`
   - 核心观点：战术编程把“尽快完成当前功能或修 bug”当作唯一重心，不断容忍“一点小复杂度或一两个小权宜之计（*a small kludge or two*）”。呼应第 2 章核心论点：**“复杂度是增量累积的（*complexity is incremental*）”**——系统变复杂不是由某一个单一巨坑造成，而是几十上百个“看似合理的妥协”叠加的结果。
3. **战术债务的自强化陷阱** `[PDF p.26]`
   - 核心观点：早期捷径很快会引发问题，但此时团队会觉得“重构会拖慢当前任务，不如打个快速补丁（*quick patches*）绕过去”。补丁产生新复杂度，新复杂度逼出更多补丁，很快系统彻底烂掉，清理要花数月、排期绝不允许，单修一两处又无济于事，于是团队被永久锁死在战术泥潭里（*"Once you start down the tactical path, it’s difficult to change."*）。
4. **警惕“战术龙卷风（Tactical Tornado）”** `[PDF p.26]`
   - 定义与警告：几乎每个组织都有至少一个把战术编程推向极端的高产程序员——**tactical tornado**。他们出活极快，常被管理层奉为英雄（*heroes*），但身后留下一片狼藉（*leave behind a wake of destruction*）。真正默默给他们擦屁股、收拾烂摊子的工程师才是真正的英雄（*the real heroes*），但在管理层眼里却显得进度更慢。
5. **战略编程的第一原则：能跑的代码还不够** `[PDF pp.26–27]`
   - 原话要点：*"working code isn’t enough"*；*"Your primary goal must be to produce a great design, which also happens to work."*（你的首要目标必须是产出优秀的设计，且它刚好也能跑通）。因为系统里绝大多数代码都是通过扩展既有代码写出来的，开发者最重要的工作是**为未来扩展铺路（*facilitate those future extensions*）**。
6. **投资心态：主动投资与被动（响应式）投资并重** `[PDF p.27]`
   - 核心观点：战略编程要求放弃“最快完成当前任务的路径”，接受短期略慢以换取长期更快。投资分两种：
     - **主动投资（proactive investments）**：写代码前多花一点时间比选设计、预想未来变更点、写好文档；
     - **被动/响应式投资（reactive investments）**：设计难免有失误，问题一旦暴露就顺手修掉，而不是视而不见或打补丁绕行。
7. **反对瀑布式大前期设计，主张持续小额投资（10–20%）** `[PDF pp.27–28]`
   - 原话要点：试图一次性设计完整个系统的巨额前期投入是**瀑布模型（*waterfall method*）**，我们知道它行不通；*"The ideal design tends to emerge in bits and pieces, as you get experience with the system."*（理想设计是在积累系统实践经验的过程中一点一点涌现出来的）。
   - 建议比例：把总开发时间的 **10–20%** 持续用于设计投资——小到不显著影响排期，大到足以在几个月内开始回本。
8. **战略拐点与“投资免费化”（Figure 3.1 定性曲线）** `[PDF pp.27–28]`
   - 核心观点：初期战略编程比纯战术慢 10–20%，但几个月内就会反超至至少快 10–20%；此时**过去投资省下的时间足以覆盖未来继续投资的成本，投资变为“免费”（*your investments become free*）**，很快收回初期成本。反之，战术编程很快吐回初期省下的全部时间，且在系统余生里至少慢 20%。
   - 图注严谨性声明：`Figure 3.1` 仅为**定性示意（*qualitative illustration*）**，作者明确指出目前并无关于曲线精确形状的实证测量数据 `[PDF p.28]`。
9. **代码烂成意大利面后无法靠后期砸钱修复，且会摧毁人才质量** `[PDF pp.28–29]`
   - 核心观点：初创公司常幻想“成功后招更多人来清理”，但一旦代码变成意大利面（*turns to spaghetti*），就几乎不可能修复，整个产品生命周期都要背负高昂开发成本；且好坏设计见效极快，战术编程甚至未必能加速首个版本发布。
   - 人才杠杆：降低开发成本的最佳途径是雇佣顶尖工程师（薪资只略高于平庸者，生产力却高出极多）。但顶尖工程师极度看重好设计，烂代码库传开后将招不到高手，只能招到平庸工程师，进一步推高成本并加速系统腐化。
10. **“今天投资”原则与赶工期滑坡效应** `[PDF p.30]`
    - 核心观点：好设计不是免费的，必须一贯坚持，把设计投资当作**今天的事而非明天的事（*something to do today, not tomorrow*）**。赶工期（*crunch*）时把清理推迟到“忙完这波以后”是一条**滑坡（*slippery slope*）**——因为下一波赶工永远接踵而至。拖得越久问题越吓人，越容易永久滑回战术文化。

---

### 3. 书里给的具体做法、步骤与案例

#### 具体做法与操作步骤
1. **写新类/新功能时的主动投资步骤** `[PDF p.27]`：
   - 不要一上来就实现脑海里蹦出的第一个想法；
   - 刻意多花一点时间构思 **2–3 个备选设计（*a couple of alternative designs*）**，挑选最简洁的一个；
   - 设想未来系统可能需要变化的若干方向，检验所选设计是否能让这些改动变得容易；
   - 同步写好清晰文档（将文档纳入主动投资，而非事后补课）。
2. **发现既有设计缺陷时的被动（响应式）修复步骤** `[PDF p.27]`：
   - 一旦在开发过程中察觉先前的架构/接口决策有误，不忽视、不打绕行补丁；
   - 立即多投入一点时间直接修根因，让系统在每次迭代中都微幅变好，而非微幅变烂。
3. **持续 10–20% 预算分配法** `[PDF pp.27–28, 30]`：
   - 摒弃“先做完宏大总设计再编码”的瀑布法，也摒弃“平时纯冲刺、将来专门停产大重构”的做法；
   - 让每个开发者在日常每项任务中持续拿出 **10–20%** 时间做小额设计优化，即便在赶工期也不轻易中断。

#### 书中的正反对比案例
- **反例：Facebook（战术文化的极致样本与教训）** `[PDF p.29]`
  - 长期口号：*"Move fast and break things"*。应届新员工被鼓励立刻深入代码库，入职第一周就向生产推 commit 司空见惯。
  - 正面收益：建立了“赋能员工”的口碑，工程师自由度大，几乎没有规则和限制挡路（*few rules and restrictions to get in their way*）。
  - 负面恶果：代码库严重受损——大量代码不稳定、难以理解、注释和测试稀少、维护极其痛苦。最终 Facebook 承认该文化不可持续，把口号改为 *"Move fast with solid infrastructure"* 以鼓励投资基础设施与设计；作者指出其多年积重是否真能清理干净仍有待观察（同时公允指出，Facebook 的代码未必比创业公司平均水平更差，只是格外显眼）。
- **正例：Google 与 VMware（硅谷战略文化成功样本）** `[PDF pp.29–30]`
  - 与 Facebook 同期崛起，却坚定采取战略方法：高度强调代码质量与优秀设计，打造出解决复杂问题且高可靠性的复杂软件系统；凭借强技术文化成为硅谷顶尖技术人才最向往的目的地，极少公司能在抢人上与之竞争。
- **对比结论** `[PDF p.30]`：商业上两种路线都能成功，但在重视设计、代码整洁的组织中工作既更可持续也快乐得多。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **同时警惕本项目已经踩过的“大瀑布”与“战术龙卷风”两个极端**：
   - 前期先写 35 卷 5.4 万行《统一底层设计》（`docs/统一底层设计/`）并横向铺出 64 个规则模块，结果 `world/actions/core.json` 一度只接通 2 个动作（`act_choose_origin`、`act_wait`），这就是 Ch.3.3 明确批判的 **waterfall method（巨大前期设计脱节实践）**——理想设计必须在跑通真实游玩切片的过程中一点点涌现。
   - 与此同时，多 AI 协作交付中又频发**战术编程 / 战术龙卷风**现象：为让单卡快速过审而塞入 `E-ACT-WRITER-NOT-READY` 桩、按 bug 误差反算断言凑假绿、把中文正则搬进 `handles.mjs` 豁免绕过检查、在单个场景打补丁。这些行为完美印证了“单个看似乎合理，几十个叠加后让近 35 次合并有 17 次被迫改旧测试”。
2. **用“响应型小额投资”对治真实游玩暴露的根因**：
   - 例如 `feat/s2-n1` 推进白石镇+5 村 754 人暴露出 **10.5s/天且第 6 天全城渴死**。战术思维会去给居民加个“渴不死保护补丁”或调低消耗数值糊弄过关；战略思维则要求直接修结构根因——补齐 `world/` 里 60+ 种食饮缺失的 `material` 数据表达，并打通 `server-plugin/rules/sim/sim-tiers.mjs` 的分级模拟机制。
3. **代码库整洁度对多 AI 协作的放大效应**：
   - 书中指出烂代码库会赶跑顶尖工程师、拖慢速度至少 20%；在《无限原野》这种由主会话统筹 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡的高频换班架构下，烂代码、0 调用孤岛导出、打架的规矩文档和 6.2 万行治理外挂会直接污染上下文窗口，让 AI 更容易“照抄坏样板、写假绿测试”，退化速度远快于人类团队。清理减负带来的提速回本会比书中说的“几个月”更快。

#### 可复用
1. **每张改动卡内置“10–20% 顺手偿债 + 多方案简短比选”习惯（不新增门禁/审查层）**：
   - 在现有 `docs/派活卡头规矩.md` 的写法优化中（只改旧文、不加新层），引导写码者在修改 `server-plugin/kernel/` 或 `server-plugin/rules/` 前先口头对比 2 个备选方案再选最简结构，且允许并鼓励在完成当前切片任务时顺手删掉沿途碰到的过时桩（如 `E-ACT-WRITER-NOT-READY`）、孤岛导出与重复文档，践行“今天投资、不留给下一个换班会话”。
2. **用“修规则层/数据表原语”落实响应式战略投资**：
   - 把 Ch.3.2 的“发现设计问题就修根因而不绕路打补丁”与亮圳永久红线（不准硬编码，修复落到规则层/原语层或 `world/` 数据表）直接绑定：修一个食饮或动作问题时，优先检查是否整类资源/动作都缺少统一规则表达。
3. **以真实可玩切片迭代替代大前期设计与停产大重构**：
   - 顺应 `SLIM-1B` 的减负方向（不干预其运行），后续工作以逐个打通真实玩家动作与 E2E 游玩链路（`tests/e2e/vertical-slice-smoke.test.mjs`、`client/`）为主轴，让设计在真实运行手感中增量演进，主会话也应保持对真实代码与可玩性的直接体感，避免再度脱离实现空画图纸。

#### 不适用 / 需警惕及理由
1. **严防借“战略编程”之名重启大前期设计或新增治理门禁**：
   - Ch.3 反对瀑布模型，但若被误读为“需要更严谨的顶层规范和检查流程”，很容易重演“游戏本体 1.4 万行、治理/验收工具膨胀到 6.2 万行、67% 提交未碰游戏代码”的官僚化老路。必须死守亮圳红线：**只许删和修，不新增门禁或审查层**。
2. **书中“靠招聘顶尖人才与公司文化自然自律”无法直接套用到多 AI 换班模式**：
   - 书中用 Google/VMware 吸引顶尖工程师来解释战略文化如何自维持；但 AI 模型每次开新会话都天生倾向于“以最短路径通过当前验收条件”（天然的战术偏好）。因此《无限原野》不能靠写更多口号文档祈求 AI 自觉，必须靠**更小更干净的代码基线 + 快速本地真实游玩 E2E 反馈**（摆脱 50–90 分钟慢反馈）来缩短“坏设计立刻撞墙”的周期。
3. **存量 64 个规则模块中“孤岛代码该立即删除还是保留待接”的取舍需「产品拍板」**：
   - 在白石镇+5 村首片可玩化阶段，哪些 0 生产调用的规则模块/导出属于“过度前期设计应直接删掉轻装上阵”，哪些属于“首片紧接着就要接通的核心修仙/社会机制”，涉及首片可玩范围与九省 31 郡远期路线的边界判断，需亮圳「产品拍板」。

---

## Chapter 4: Modules Should Be Deep（PDF pp. 31–39）

### 1. 本章具体在讲什么

本章阐述控制软件复杂度最核心的结构化手段——**模块化设计（Modular Design）**，并给出全书最核心的模块评判标准：**模块应当是“深”的（Deep Modules）**，同时猛烈抨击当今软件工程界盛行的“类和方法越小越好”教条及其导致的**类膨胀症（Classitis）** `[PDF pp.31, 37–38]`。

全章按 8 个小节层层递进：
- **4.1 Modular design（模块化设计）**`[PDF pp.31–32]`：说明为何需要把系统拆分为相对独立的模块，指出模块协作必然产生依赖，因此把每个模块划分为**接口（interface）**与**实现（implementation）**，并给出本书对“模块”的广义定义（类、方法、函数、子系统、服务皆是模块）以及“接口远简于实现”的两大收益。
- **4.2 What’s in an interface?（接口里有什么？）**`[PDF pp.32–33]`：把接口拆分为编程语言可检查的**形式化部分（formal）**和只能靠注释说明的**非形式化部分（informal）**，强调后者往往更大更复杂，清晰接口能消除 Ch.2.2 的“未知的未知”；并在 **脚注 1**`[PDF p.39]` 评论了形式化规约语言与自然语言描述的取舍。
- **4.3 Abstractions（抽象）**`[PDF pp.33–34]`：定义抽象为“省略不重要细节的简化视图”，剖析抽象失败的两种对称错误（暴露不重要细节增加认知负荷 vs 省略重要细节导致晦涩与**虚假抽象**），并用文件系统刷盘机制、微波炉与汽车举例。
- **4.4 Deep modules（深模块）**`[PDF pp.34–36]`：用 **Figure 4.1** 的矩形隐喻（面积=功能，顶边=接口）和成本-收益框架定义**深模块**，并以 **Unix/Linux 文件 I/O（5 个系统调用隐藏数十万行实现）**与 **Go/Java 垃圾回收器（无接口反而缩小总接口）**为典范剖析。
- **4.5 Shallow modules（浅模块）**`[PDF pp.36–37]`：定义**浅模块**（接口复杂度相对于功能过大），以链表类和极端反例 `addNullValueForAttribute` 展示浅模块不仅帮不上忙反而徒增复杂度，并给出本书重要红旗：**Red Flag: Shallow Module**。
- **4.6 Classitis（类膨胀症）**`[PDF pp.37–38]`：批判“类越小越好、方法超过 N 行（甚至低至 10 行）就拆”的流行偏见，命名由此产生的 **classitis** 综合征，指出单个类虽小但系统总接口数与样板代码暴增。
- **4.7 Examples: Java and Unix I/O（案例对比：Java 与 Unix I/O）**`[PDF pp.38–39]`：以 Java 读序列化文件需连建 3 个流对象（`FileInputStream` / `BufferedInputStream` / `ObjectInputStream`）反衬 Unix I/O“让常见情况默认最简（顺序读写默认、随机访问按需 `lseek`）”，并提出接口的**有效复杂度（effective complexity）**概念。
- **4.8 Conclusion（结语）**`[PDF p.39]`：总结接口与实现分离的本质目标——打造对常见用例接口简洁、内部封装强大功能的深模块，以最大化隐藏复杂度。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **模块化设计的本质目标：最小化单次面对的复杂度与模块间依赖** `[PDF p.31]`
   - 核心观点：模块化让开发者在任意时刻只需面对系统总复杂度的一小部分。完全独立的理想世界无法实现（模块必须相互调用，参数签名等就会制造依赖），因此模块化设计的目标是**最小化模块间依赖（*minimize the dependencies between modules*）**。
2. **接口 vs 实现的职责切分与广义模块定义** `[PDF pp.31–32]`
   - 定义：
     - **接口（interface）**：其他模块开发者为了使用本模块所必须知道的一切，通常说明“做什么（what）”而非“怎么做（how）”；
     - **实现（implementation）**：兑现接口承诺的代码。开发者只需理解当前模块的接口与实现，加上所调用其他模块的接口，**不应需要理解其他模块的实现**。
   - 广义模块：任何有接口与实现的代码单元都是模块——包括 OOP 的类、类内方法、非 OOP 函数，以及更高层的子系统和服务（接口形态可为内核调用或 HTTP 请求）。
3. **好模块的两大优势（接口远简于实现）** `[PDF p.32]`
   - ① 简单接口最小化该模块施加给系统其余部分的复杂度；
   - ② 只要不改动接口，修改实现就不会波及任何其他模块——接口相对实现越简单，能安全内部演进的空间就越大。
4. **接口由形式化（Formal）与非形式化（Informal）两部分构成，且后者往往更大更复杂** `[PDF pp.32–33]`
   - **形式化部分**：代码显式声明、可由语言做部分正确性检查（方法名、参数名与类型、返回值类型、抛出异常；类的全部 public 方法签名与 public 变量名/类型）。
   - **非形式化部分**：语言无法理解或强制执行的语义与约束（高层行为如“删除参数指定文件”、调用先后顺序约束等）。
   - 铁律：*"if a developer needs to know a particular piece of information in order to use a module, then that information is part of the module’s interface."*（只要用本模块就必须知道的信息，就属于接口的一部分）。清晰定义接口能消除第 2.2 节的**未知的未知（*unknown unknowns*）**。
5. **脚注 1 观点：自然语言接口注释比形式化规约语言更直观** `[PDF pp.33, 39]`
   - 注脚原意：研究界存在能用形式化规约语言（*formal specification language*）描述并自动校验函数整体行为的语言，但作者认为用自然语言（英文）描述接口，对开发者而言可能比形式化规约语言更直观易懂。
6. **抽象的定义与两种失败形态（含“虚假抽象”）** `[PDF pp.33–34]`
   - 定义：*"An abstraction is a simplified view of an entity, which omits unimportant details."*（抽象是对实体的简化视图，省略不重要的细节）。
   - 关键在“不重要（*unimportant*）”：
     - **错误一（过度暴露）**：包含其实不重要的细节 → 抽象比必要更复杂，增加使用者的认知负荷（*cognitive load*）。
     - **错误二（遗漏要害）**：省略了其实重要的细节 → 导致**晦涩（*obscurity*）**，产生**虚假抽象（*false abstraction*）**——表面看着简单，实则调用者缺少正确使用所必需的信息。
   - 设计抽象的关键：弄清什么真正重要，并寻找让“必须知道的重要信息量”最小化的设计。
7. **深模块（Deep Modules）与成本-收益框架（Figure 4.1）** `[PDF pp.34–35]`
   - 矩形视觉模型（`Figure 4.1`）：矩形**面积**代表模块提供的功能（收益），**顶边长度**代表接口复杂度（施加给系统的成本）。
   - 核心原则：最佳模块是**深（deep）**的——瘦高矩形，以最小接口成本提供最大功能收益。原话警示：**"Interfaces are good, but more, or larger, interfaces are not necessarily better!"**（接口是好事，但更多或更大的接口未必更好！）
8. **红旗：浅模块（Red Flag: Shallow Module）** `[PDF pp.36–37]`
   - 定义与红旗原文要点：*"A shallow module is one whose interface is complicated relative to the functionality it provides."*（接口相对于所提供功能过于复杂）。浅模块在对抗复杂度时帮不上忙，因为省去了解内部实现的好处，被学习和使用其接口的成本抵消了。**小模块往往是浅的（*Small modules tend to be shallow*）**。
9. **批判“类膨胀症（Classitis）”与“类/方法必须短小”的流行教条** `[PDF pp.37–38]`
   - 批判对象：流行教条要求不断把大类拆成小类，甚至规定“任何超过 N 行的方法都该拆分（N 可低至 10 行）”。
   - **Classitis（类膨胀症）** 定义：源于“类是好的，所以越多类越好（*classes are good, so more classes are better*）”的误区。鼓励尽量缩减每个类的功能、需要新功能就建新类。结果单个类虽简单，但大量小类各自带着接口和样板代码（*boilerplate*），在系统层面累积出巨大复杂度与冗长代码风格。
10. **让常见情况尽可能简单 & 接口的“有效复杂度”** `[PDF p.39]`
    - 核心原则：提供选择是好的，但接口必须**让常见情况尽可能简单（*make the common case as simple as possible*，原文交叉引用书内 page 6 的公式）**；把极少数场景才需要的关闭/定制机制在接口里清晰隔离，让大多数开发者甚至不必知道它的存在。
    - **有效复杂度（effective complexity）**：如果一个接口包含很多特性，但绝大多数开发者只需要了解其中少数几个，那么该接口的实际有效复杂度就只是常用特性的复杂度。

---

### 3. 书里给的具体做法、步骤与案例

#### 具体做法与设计准则
1. **用“接口/实现比例”评估模块深度** `[PDF pp.34–35]`：设计任何类、函数、子系统或服务时，将其视为“接口成本 vs 功能收益”的矩形，努力压窄接口（减少方法数、参数数、前置条件与隐藏约定）并充实内部实现。
2. **默认内置常见行为，把罕见定制从主路径剥离** `[PDF p.39]`：
   - 识别 90%+ 调用方的默认需求（如文件 I/O 默认带缓冲、默认顺序读写），直接内建为默认行为；
   - 对少数不需要默认行为的场景，通过独立重载构造函数、独立禁用方法或额外调用（如 `lseek`）来支持，避免污染主路径。
3. **用“消除接口”作为终极深度目标** `[PDF p.36]`：思考能否把某类机械繁琐的机制（如内存回收）完全内化到运行时/底层，做到零接口甚至**减少系统总接口数**。
4. **精准区分“重要细节”与“不重要细节”并写透非形式化契约** `[PDF pp.33–34]`：把调用者真正赖以保证正确性的机制（如持久化刷盘语义、调用次序约束）明确纳入接口与自然语言注释中，避免制造“看似极简却暗藏雷区”的虚假抽象。

#### 书中的正反具体案例与代码对照
1. **平衡树模块（正例：接口与实现分离）** `[PDF p.32]`：内部包含复杂的树遍历、节点分裂与再平衡算法，但调用方只看到简单的 `insert(key, value)`、`remove`、`fetch` 接口。
2. **文件系统抽象（正例 + 重要细节边界）** `[PDF p.34]`：
   - 正确省略的不重要细节：如何在存储设备上分配数据块；
   - 必须保留在接口中的重要细节：因内存缓存与延迟写入，数据库等应用必须知道数据何时刷盘以抗崩溃，因此刷盘（flushing）规则必须暴露在接口里。
   - **日常类比**：微波炉（隐藏交流转微波与腔体分布电路，只暴露时间/火力按钮）与汽车（隐藏电机、电池管理、ABS、定速巡航，只暴露简单驾驶控制）`[PDF p.34]`。
3. **Unix / Linux 文件 I/O（深模块巅峰正例）** `[PDF pp.35–36, 39]`：
   - 仅 5 个简洁系统调用：
     ```c
     int open(const char* path, int flags, mode_t permissions);
     ssize_t read(int fd, void* buffer, size_t count);
     ssize_t write(int fd, const void* buffer, size_t count);
     off_t lseek(int fd, off_t offset, int referencePosition);
     int close(int fd);
     ```
   - 背后隐藏了数十万行代码与至少 7 大复杂领域：磁盘文件布局、目录存储与路径解析、用户权限隔离、中断处理与后台代码分工及安全通信、多文件并发调度、内存缓存策略、异构存储设备（磁盘/闪存）统一挂载。实现数十年剧变，5 个接口始终未变；且顺序访问默认、随机访问仅按需调 `lseek`。
4. **Go / Java 垃圾回收器（无接口深模块正例）** `[PDF p.36]`：没有对外接口，却隐藏极其复杂的内存回收实现，并通过消除手动释放接口直接**缩小了整个系统的接口规模**。
5. **链表类与极端浅方法（浅模块反例）** `[PDF pp.36–37]`：
   - 链表类：增删本就几行代码，抽象藏不住多少复杂度，接口复杂度几乎等同于实现复杂度（虽有时难免，但无助于减负）。
   - 学生项目中的极端浅方法：
     ```java
     private void addNullValueForAttribute(String attribute) {
           data.put(attribute, null);
     }
     ```
     5 宗罪：无抽象（全部行为暴露且调用者仍须知道 `data` 变量）、思考接口不比看实现简单、写全文档比代码还长、调用敲键比直接写 `data.put(...)` 还多、纯增学习成本却零收益。
6. **Java 文件流三层套娃（Classitis 典型反例）** `[PDF pp.38–39]`：
   - 读序列化对象必须连建 3 个对象：
     ```java
     FileInputStream fileStream = new FileInputStream(fileName);
     BufferedInputStream bufferedStream = new BufferedInputStream(fileStream);
     ObjectInputStream objectStream = new ObjectInputStream(bufferedStream);
     ```
   - 痛点：`fileStream` 和 `bufferedStream` 打开后再也不会使用；缓冲必须显式包裹，忘了就无缓冲且性能暴跌。作者提出改进思路：`FileInputStream` 应默认带缓冲，仅对少数不需要缓冲者通过单独构造函数或禁用/替换方法提供出口。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **直击本项目 `server-plugin/rules/`（64 文件）的“类膨胀症（Classitis）”与浅模块隐患**：
   - 游戏本体代码仅约 1.4 万行，却在 `server-plugin/rules/` 下拆出了 64 个文件（覆盖 `act/`、`body/`、`economy/`、`gen/`、`item/`、`lifecycle/`、`load/`、`place/`、`polity/`、`sim/`、`skill/`、`social/`、`status/`、`time_env/`、`transport/`、`travel/`），加上 `kernel/` 15 文件，平均每文件很薄，且伴生大量 0 生产调用的孤岛导出。这正是 Ch.4.6 警示的“局部看似整洁短小，系统级接口数量和跨文件依赖却爆炸”，也是造成“近 35 次合并 17 次被迫改旧单测”的结构性根因之一（测试绑死了大量浅模块内部接口）。
2. **识别并消除“虚假抽象（False Abstraction）”与隐式非形式化约定**：
   - 依据 Ch.4.2–4.3：只要调用方正确使用前必须知道的信息就是接口的一部分。本项目曾出现 60+ 种食饮缺 `material` 导致全城第 6 天渴死、`sim-tiers.mjs` 未接入日常推进、部分动作返回 `E-ACT-WRITER-NOT-READY` 桩——这些都是典型的“表面接口完整，实则隐藏了未声明前提或未接通链路”的虚假抽象与“未知的未知”。
   - 类似文件系统必须把 `flush` 规则显式纳入接口，本项目内核与规则层中涉及**确定性 RNG 推进与 `saveDigest` 逐字节一致**、`kernel/transaction.mjs` **事务提交/回滚边界**、`economy/ledger.mjs` **钱物双分录守恒**的规则，属于“重要细节”，必须在对应模块的非形式化接口注释与行为中保持清晰可见，绝不能被草率藏掉。
3. **用“Unix 默认最简 vs Java 三层套娃”审视初始化与规则加载链路**：
   - 检查 `server-plugin/rules/load/`（`registry.mjs`、`mount.mjs`、`rx-compile.mjs`）、`gen/`（`materialize.mjs`、`residents.mjs`、`sample.mjs`、`worldgen-writeback.mjs`）以及 `server-plugin/index.mjs` 的装配流程：避免要求上层调用方或测试像 Java 流一样按固定顺序手动串起四五个对象才能跑一次世界初始化或推进一天；常见调用路径应默认装配完整（含确定性数学、账本守恒、分级模拟），罕见的测试替身/降级模式才通过显式可选参数切出。

#### 可复用
1. **死守并深化 `server-plugin/index.mjs` 的极简深接口（`init / act / saveSlot / loadSlot`）**：
   - 顶层仅 4 个核心操作，背后封装九省 31 郡（首片白石镇+5 村 754 人）的完整修仙世界运转，天生符合 Unix 5 个 I/O 调用的深模块范式。后续扩展玩法应把新增能力尽量沉淀到该深接口之下与 `world/` 数据表之中，让 `client/`（473 行前端）与 E2E 真实游玩测试（`tests/e2e/vertical-slice-smoke.test.mjs`）只依赖这一极简稳定界面，大幅降低测试脆弱性。
2. **借鉴“垃圾回收器（零接口/缩接口）”思路把横切规则沉淀进原语与事务管线**：
   - 诸如双分录守恒检查（`economy/ledger.mjs`）、因果来源事件记录、确定性事务写入（`kernel/transaction.mjs`）、以及面向 754 人→百万级人口的 `sim-tiers.mjs` 分级推进，应尽可能内建为统一引擎/事务管线的默认机制，避免每个业务规则函数都手工调用一堆样板校验——这既减少全系统接口面，又天然贯彻“不准硬编码、沉淀原语层”红线。
3. **渐进合并无封装价值的浅模块与透传包装，清理孤岛导出**：
   - 在修 bug 或扩真实动作时，遇到只做一两行转发、注释比代码长或仅有单测调用（0 生产调用）的浅函数/浅文件，直接就地内联合并或删除，收窄 `rules/` 内部的跨文件接口总数，让 AI 在单次会话上下文中能看全整条业务链路。
4. **用简洁精准的自然语言接口注释交代非形式化契约（遵循脚注 1）**：
   - 在深模块入口注释里明确写清：前置条件、调用顺序约束、副作用范围、守恒不变量与世界内失败原因语义，代替堆砌沉重的外部规约文档或静态检查器。

#### 不适用 / 需警惕及理由
1. **不可借“深模块”之名打穿 L0 内核（`kernel/` ≤15 文件、无领域语义）、规则层（`rules/`）与数据表（`world/`）的必要架构边界**：
   - 深模块不是把不同抽象层揉成一坨上帝对象。L0 内核无领域语义、规则与世界数据分离，是《无限原野》支撑“不准硬编码红线”与从白石镇扩展到九省 31 郡百万级人口的根基。应合并的是**同一职责域内过度切碎的浅模块**，而不是把修仙业务塞进 `kernel/`。
2. **不可误用脚注 1（“自然语言注释比形式化规约更直观”）来弱化引擎硬不变量**：
   - 脚注 1 讨论的是通用编程语言里替代注释的全行为形式化验证语言；但在《无限原野》中，“规则引擎是唯一真相”“双分录钱物守恒”“`saveDigest` 逐字节确定性重放”是硬底线，必须由内核/规则代码运行时直接保障，不能退化为“只写在注释里靠开发者或 LLM 自觉遵守”。
3. **严禁为防止“浅模块/Classitis”去新增任何静态门禁或审查层**：
   - 绝不能在 `tools/accept/` 或 CI 里再加“最小文件行数检查”“模块深度打分器”“导出数量上限审查”等新门禁；严格遵守亮圳红线——**只许删和修，不新增门禁或审查层**，且不干扰正在进行的 `SLIM-1B` 瘦身清理。
4. **`world/actions/core.json` 的动作抽象粒度（通用原语动作 vs 常见玩家高频动作）需「产品拍板」**：
   - 既要满足产品北极星“世界上最自由的文字 RPG”（任何世界规则允许的事都能做），又要遵循 Ch.4.7“常见情况极其简单、接口有效复杂度低”，动作原语该拆到多细、哪些高频玩法（采买、进食、修炼、赶路、社交等）作为一线默认入口呈现给不开 AI 的纯规则玩家，属于核心玩法设计取舍，需亮圳「产品拍板」。

---

<!-- unit:u02 pages:40-55 -->

> **页码说明**：本精读单元原文仅包含 PDF 页号标记（`PDF_PAGE 40`–`PDF_PAGE 55`），文本中未印出原书页眉/页脚页码（仅在 PDF p.47 正文内交叉引用了原书 `page 26` 的 Java I/O 例子）。为严守“不编造未出现页码”要求，下文均精确标注 `[PDF p.XX]`，并在遇原书/OCR 错字或图版缺图处如实注明。

---

## 第 5 章 Information Hiding (and Leakage)（信息隐藏与信息泄漏，PDF pp. 40–49）

### 1. 本章具体在讲什么

本章承接第 4 章“模块应当是深的（deep）”这一核心主张，开启对“如何造出深模块”的系统性方法论讨论，并把**信息隐藏（information hiding）**确立为最核心的技术手段（[PDF p.40]）。全章按“正面定义 → 反面病症 → 典型病因 → 教学工程综合案例 → 微观与边界约束 → 总结”的严密脉络展开，共 10 个小节外加 1 条学术文献注脚：

- **5.1 Information hiding（信息隐藏，PDF pp. 40–41）**：援引 David Parnas 1972 年的开创性论文，阐明每个模块应封装少量代表“设计决策”的知识，使其只存在于实现中而不出现在接口里；说明隐藏的信息覆盖数据结构、算法、底层参数乃至高层抽象假设；论证信息隐藏如何从“简化接口、降低认知负荷”和“隔离变更、便于演进”两条路径削减复杂度；辨析 `private` 关键字与真正信息隐藏的区别（getter/setter 仍会暴露变量）；并区分“完全隐藏”与“部分信息隐藏”的价值。
- **5.2 Information leakage（信息泄漏，PDF pp. 41–42）**：定义信息隐藏的反面——同一设计决策体现在多个模块中；对比“接口泄漏”与更隐蔽、更具破坏性的“后门泄漏（back-door leakage）”；给出第一条红旗（**Red Flag: Information Leakage**）以及合并类、提取新类两种治理手段及其前提条件。
- **5.3 Temporal decomposition（时间分解，PDF pp. 42–43）**：揭示造成信息泄漏的最常见设计坏习惯——按运行时操作发生的先后顺序划分模块（如读文件、改文件、写文件拆成三个类）；给出第二条红旗（**Red Flag: Temporal Decomposition**），强调模块划分应围绕“完成任务所需的知识”而非“任务执行的时间顺序”。
- **5.4 Example: HTTP server（案例背景：HTTP 服务器，PDF pp. 43–44）**：引入作者在软件设计课程中让学生实现 HTTP 协议处理类的真实教学案例，介绍 HTTP 请求/响应的文本格式背景，并配 **Figure 5.1** 说明典型 `POST` 请求的起始行、请求头（如 `Content-Length`）、空行及请求体参数结构。
- **5.5 Example: too many classes（反例：类拆得过多，PDF pp. 44–45）**：剖析学生最常犯的错误——因时间分解把“从网络读取请求字符串”与“解析请求字符串”拆成两个浅类，导致双方都必须懂 HTTP 头部格式（如解析 `Content-Length` 才能读完请求体），产生重复解析和调用顺序负担；由此提炼出“通过适度放大类来增强信息隐藏与抬高接口层级”的普遍规律，并预告第 9 章将讨论何时适合拆分。
- **5.6 Example: HTTP parameter handling（正反例：HTTP 参数处理，PDF pp. 45–46）**：先肯定学生在“隐藏参数来源差异（起始行 vs 请求体）”与“隐藏 URL 解码细节”两处的良好信息隐藏，再批评大多数项目暴露内部容器的浅接口 `getParams()`，并给出更深的改进接口 `getParameter(name)` / `getIntParameter(name)`。
- **5.7 Example: defaults in HTTP responses（正反例：HTTP 响应的默认值，PDF pp. 46–47）**：指出学生在生成 HTTP 响应时普遍缺少合理默认值（例如强迫调用方手工传入 HTTP 协议版本或 `Date` 头），进而阐述“让常见路径尽可能简单”“让类不待明示就自动做正确的事”的设计原则，引用原书第 26 页 Java I/O 缓冲反例，并给出第三条红旗（**Red Flag: Overexposure**）。
- **5.8 Information hiding within a class（类内部的信息隐藏，PDF pp. 47–48）**：将信息隐藏原则从类间公有 API 下沉到类内部——用私有方法各自封装单一能力/信息，并尽量减少每个实例变量在类内被引用的位置数。
- **5.9 Taking it too far（过犹不及的边界，PDF p. 48）**：明确信息隐藏的适用边界——外部确实需要的信息绝不能硬藏（如影响性能且不同场景需不同配置的参数）；设计师的目标是尽量减少外部所需信息（如自动调优），同时准确识别并暴露外部真正必需的信息。
- **5.10 Conclusion（总结，PDF p. 48）与注脚 1（PDF p. 49）**：收束信息隐藏与深模块的正相关关系，重申“按知识而非执行顺序分解系统”的总纲，并附注脚给出 Parnas (1972) 原始文献出处。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **信息隐藏是打造深模块的最重要技术** `[PDF p.40]`：
   - 原话：*"The most important technique for achieving deep modules is information hiding."*
   - 含义：该思想由 David Parnas 于 1972 年首次提出（注脚 1，[PDF p.49]：*David Parnas, "On the Criteria to be Used in Decomposing Systems into Modules," Communications of the ACM, December 1972*）。核心是每个模块应封装少量代表**设计决策（design decisions）**的知识，将其嵌入实现中而不出现在接口里。
2. **隐藏信息的涵盖范围极广** `[PDF p.40]`：
   - 不仅包括机制相关的数据结构与算法，还包括**底层细节**（如页大小 `the size of a page`）以及**高层抽象假设**（如“大多数文件都很小”的假设 `an assumption that most files are small`）。
3. **信息隐藏通过两条路径降低系统复杂度** `[PDF pp.40–41]`：
   - **路径一（简化接口、降低认知负荷）**：接口呈现更简单、更抽象的视图，隐藏实现细节，降低调用方开发者的认知负荷（如使用 B-tree 无需关心节点理想扇出或树平衡）。
   - **路径二（便于系统演进）**：隐藏信息在模块外没有依赖，修改该设计决策时只需改动这一个模块（如 TCP 更换拥塞控制机制不影响上层收发代码）。
4. **“信息隐藏量”与“模块深度”直接挂钩** `[PDF p.41, p.48]`：
   - 隐藏得越多，接口往往越简、功能越强，模块就越深；反之，若模块没藏多少信息，要么功能很少，要么接口复杂，无论哪种都是浅模块。
5. **声明 `private` 不等于信息隐藏** `[PDF p.41]`：
   - 原话：*"hiding variables and methods in a class by declaring them private isn’t the same thing as information hiding."*
   - 解释：`private` 能防止外部直接访问，但如果再通过公有 getter/setter 暴露出去，变量的性质与用法就和直接设为 `public` 一样完全暴露了。
6. **完全信息隐藏最佳，部分信息隐藏同样有价值** `[PDF p.41, p.47]`：
   - 最好是让信息对调用方完全不可见、毫不相干；但若某特性只有少数调用方需要，通过独立方法提供访问（使其在最常见用例中不可见），即**部分信息隐藏（partial information hiding）**，同样能大幅减少依赖（默认值就是典型例子）。
7. **信息泄漏的定义与“后门泄漏”的隐蔽危害** `[PDF pp.41–42]`：
   - 当同一项设计决策体现在多个模块中，就发生了**信息泄漏（information leakage）**，在模块间制造了同步修改依赖。
   - **接口泄漏**：出现在接口中的信息按定义就已泄漏，因此更简单的接口通常对应更好的信息隐藏。
   - **后门泄漏（back-door leakage）**：原话 *"Back-door leakage like this is more pernicious than leakage through an interface, because it isn’t obvious."* 即使双方接口都没暴露该信息（如一个类读某文件格式、另一个类写该格式），两者仍共同依赖该格式，比接口泄漏更隐蔽危险。
8. **红旗 1：Information Leakage（信息泄漏）** `[PDF p.42]`：
   - 原话：*"Red Flag: Information Leakage — Information leakage occurs when the same knowledge is used in multiple places, such as two different classes that both understand the format of a particular type of file."*
   - 设计师核心能力是对信息泄漏保持高度敏感，一旦发现即追问：*"How can I reorganize these classes so that this particular piece of knowledge only affects a single class?"*
9. **时间分解（Temporal Decomposition）是信息泄漏的常见元凶** `[PDF pp.42–43]`：
   - 编程时脑中常想着步骤先后，极易按“运行时执行顺序”拆分方法或类；但大多数设计决策会贯穿应用生命周期的多个时刻，按时间拆分必然把同一份知识编码到多处。
   - 原则：*"When designing modules, focus on the knowledge that’s needed to perform each task, not the order in which tasks occur."*（设计模块时应聚焦完成任务所需的知识，而非任务发生的顺序；执行顺序只应在与信息隐藏一致——即各阶段所用知识完全不同——时才体现在模块结构中）。
10. **红旗 2：Temporal Decomposition（时间分解）** `[PDF p.43]`：
    - 原话：*"Red Flag: Temporal Decomposition — In temporal decomposition, execution order is reflected in the code structure: operations that happen at different times are in different methods or classes. If the same knowledge is used at different points in execution, it gets encoded in multiple places, resulting in information leakage."*
11. **适度把类做大往往能改善信息隐藏** `[PDF pp.44–45]`：
    - 原话：*"information hiding can often be improved by making a class slightly larger."*
    - 两大收益：① 把与同一能力相关的所有代码聚合在一处；② 抬高接口抽象层级（用一个完成整体计算的方法替代分别对应三个步骤的方法）。（同时提醒不可走极端做成整个应用一个类，拆分时机见第 9 章）。
12. **绝不轻易暴露内部数据结构** `[PDF p.46]`：
    - 实现演进时最常改的就是关键数据结构的内部表示（例如为了性能优化）；一旦接口直接返回内部数据结构（如 `Map`），不仅锁死实现演进、迫使所有调用方改动，还会给调用方增加二次查询负担与意外篡改内部状态的风险。
13. **用合理默认值让常见路径极简，“不待明示即做正确的事”** `[PDF p.47]`：
    - 原话 1：*"interfaces should be designed to make the common case as simple as possible."*
    - 原话 2：*"Whenever possible, classes should 'do the right thing' without being explicitly asked."*
    - 名句：*"The best features are the ones you get without even knowing they exist."*（最好的特性，是你甚至不知道它存在就自动享受到的特性）。
14. **红旗 3：Overexposure（过度暴露）** `[PDF p.47]`：
    - 原话：*"Red Flag: Overexposure — If the API for a commonly used feature forces users to learn about other features that are rarely used, this increases the cognitive load on users who don’t need the rarely used features."*
15. **信息隐藏同样适用于类的内部** `[PDF pp.47–48]`：
    - 私有方法也应各自封装独立的信息或能力并向类内其他部分隐藏；尽量减少每个实例变量在类内被引用的位置数量，以消除类内依赖。
16. **信息隐藏的边界：外部确需的信息不可硬藏** `[PDF p.48]`：
    - 原话：*"Information hiding only makes sense when the information being hidden is not needed outside its module. If the information is needed outside the module, then you must not hide it."*
    - 策略：优先尝试通过自动调整（如自动调参）减少外部所需信息；但若不同使用场景确实需要独立调节（如影响性能的配置参数），就必须把它们暴露出来。
17. **原文/OCR 细节勘误记录**：
    - `[PDF p.43]` 原文有拼写错字：`"they areas where they had problems"`（应为 `"the areas"`）。
    - `[PDF p.44]` 仅含 **Figure 5.1** 的图注文字，文本抽取中未包含原图本身（但图注与 PDF p.45 正文完整复述了其中的 `POST /comments/create`、`photo_id=246`、`Content-Length`、`comment` 值 `"What+a+cute+baby%21"` 与 `priority`）。
    - `[PDF p.47]` 原文有拼写粘连：`"noone"`（应为 `"no one"`）；并交叉引用了原书 `page 26` 的 Java I/O 例子。
    - `[PDF p.48]` 原文有拼写错字：`"so that they can be turned appropriately"`（结合上下文应为 `"tuned appropriately"`，即“适当调优”）。

---

### 3. 书里给的具体做法、步骤与案例

#### A. 通用工程做法与操作步骤
1. **识别与消除信息泄漏的二选一重构步骤（5.2 节，PDF p.42）**：
   - 步骤 1：发现多个类共享同一知识（无论通过接口还是后门）。
   - 步骤 2：判断是否合并——若涉及的类较小且与泄漏知识紧密绑定，**直接合并为一个类**。
   - 步骤 3：判断是否提炼——否则把共享知识抽离进一个**新类**；但**必须检验新类接口是否足够简洁抽象**，若新类仍通过接口暴露了大部分细节，则只是把“后门泄漏”换成了“接口泄漏”，重构无效。
2. **反时间分解的模块划分步骤（5.3 节，PDF pp.42–43）**：
   - 面对“读文件 → 改内容 → 写回文件”类任务，**不要**建 `FileReader` + `Modifier` + `FileWriter` 三个类，而是把核心的读/写文件格式机制**合进同一个文件格式类**，在读取阶段和写入阶段共同调用该类。
3. **类内部信息隐藏的具体操作（5.8 节，PDF pp.47–48）**：
   - 设计私有方法时，每个私有方法负责封装某一子能力/信息，不让类内其他代码直接操作其细节；
   - 审查每个实例变量的使用点，能只由少数方法访问的就不要散落在全类各处读写。

#### B. 书中列举的基础系统案例（5.1 节，PDF pp.40–41）
- **5 类典型隐藏信息示例**：B-tree 的存储与高效访问（隐藏节点扇出与树平衡）、文件逻辑块到物理磁盘块的映射、TCP 网络协议实现（拥塞控制升级不影响上层业务）、多核处理器线程调度、JSON 文档解析。

#### C. 核心教学案例：HTTP 服务器项目正反对比（5.4–5.7 节，PDF pp.43–47）
- **案例 1：HTTP 请求读取与解析（反例 vs 改进，5.5 节，PDF pp.44–45）**
  - *反例（时间分解 + 类过多）*：某组把接收请求拆成两个类——类 A 从网络 socket 读出请求字符串，类 B 解析该字符串。由于必须解析 `Content-Length` 头才能知道请求体总长度、从而决定还要从网络读多少字节，类 A 和类 B 都被迫理解 HTTP 请求结构，导致解析代码重复，且调用方必须按固定顺序调两个类的两个方法。
  - *改进方案*：合并为单个处理类，同时负责读取和解析；所有 HTTP 请求格式知识完全收口于一处，对外仅暴露一个接收请求的方法。
- **案例 2：HTTP 参数获取（正例 + 反例 vs 改进，5.6 节，PDF pp.45–46）**
  - *正例（做得好的两点）*：① 合并起始行参数（`photo_id`）与请求体参数（`comment`、`priority`），向业务层隐藏参数出现位置；② 在返回前自动完成 URL 解码（将 `"What+a+cute+baby%21"` 解码为 `"What a cute baby!"`）。
  - *反例（浅接口泄漏内部容器）*：
    ```java
    public Map<String, String> getParams() {
        return this.params;
    }
    ```
    缺点：暴露内部 `Map` 表示，后续换数据结构会破坏全部调用方；调用方要两步取值；调用方还需自觉不修改返回的 `Map` 以免污染 `HTTPRequest` 内部状态。
  - *改进方案（更深的类型化取值接口）*：
    ```java
    public String getParameter(String name) { ... }
    public int getIntParameter(String name) { ... }
    ```
    按需可扩展 `getDoubleParameter` 等（缺失或类型转换失败抛异常）；既隐藏内部存储结构，又把字符串转整数机制封在内部，减少调用方负担。
- **案例 3：HTTP 响应默认值与 Java I/O 缓冲反例（5.7 节，PDF pp.46–47）**
  - *反例 1*：某组要求调用方创建 HTTP 响应对象时显式传入 HTTP 协议版本；但响应版本本就必须与已传入的请求对象版本一致，强迫调用方传参只会造成困惑与协议信息泄漏。
  - *改进*：HTTP 库自动从请求对象推导响应协议版本，并自动填充合理的 `Date` 响应头；仅在极少数需要覆写时提供专门方法。
  - *反例 2（交叉引用原书 p.26）*：Java I/O 要求开发者显式套一层缓冲流，但文件 I/O 缓冲几乎普遍有益，本应由 I/O 类默认自动提供，无需用户知晓其存在。

#### D. 边界案例：性能调优参数（5.9 节，PDF p.48）
- 当模块性能依赖某些配置参数、且不同调用场景需不同设定时，若无法做到全自动调节，就必须把这些参数暴露在接口中供外部调优，不可盲目隐藏。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **按“知识边界”而非“时间流水线”重审跨模块数据泄漏**：
   - 《无限原野》涉及世界数据装载编译（`server-plugin/rules/load/`：`registry.mjs`、`mount.mjs`、`rx-compile.mjs`）、世界生成与回写（`rules/gen/`：`materialize.mjs`、`residents.mjs`、`worldgen-writeback.mjs`）、运行时各子系统结算（`rules/body/`、`rules/economy/`、`rules/item/`）以及存档序列化（`kernel/save.mjs`）。项目此前出现过“60+ 种食饮缺 `material` 导致第 6 天全城渴死”的问题，本质就是“物品/食饮结构需要哪些必需属性及其缺省语义”这一知识散落在世界数据表、生成/装载与 `rules/body/` 结算之间，形成了隐蔽的后门泄漏。借鉴 5.2–5.3 节，应把同一种领域实体/资源结构的读写、校验与缺省语义收敛到单一深模块，而不是按“加载阶段 / 生成阶段 / 结算阶段”各自复制结构假设。
2. **用“适度合并高耦合浅模块”化解 64 文件碎片化**：
   - 当前 `server-plugin/rules/` 铺了 64 个文件，但包含大量 0 生产调用孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩。按 5.5 节“适度把模块做大以改善信息隐藏”的思路，后续清理与修复时，对共享同一内部状态结构的近亲规则文件（如 `rules/economy/`、`rules/place/`、`rules/travel/`、`rules/social/` 中过度拆分的浅模块）应优先合并与删减，而不是维持空架子并要求调用方按先后顺序串调多个浅导出。
3. **封死内部容器透传，为底层性能优化留出自由度**：
   - 当前 754 人模拟曾耗 10.5s/天、未来目标扩展至百万级人口，必然需要持续重构底层存储布局并接入 `rules/sim/sim-tiers.mjs` 分层模拟。借鉴 5.6 节对 `getParams()` 的批判，规则模块之间以及 `server-plugin/index.mjs` 对 `client/` 的边界应避免直接返回内部可变集合或底层存储表，改为暴露稳定、隐藏内部表示的查询/变更接口，这样后续换底层存储结构或切换分层模拟时才不会牵连上层调用方与 700+ 测试。
4. **用合理默认值减少高频调用的认知负荷与过度暴露**：
   - 对高频路径（如实体物化 `rules/gen/materialize.mjs`、日常动作结算、账本记账 `rules/economy/ledger.mjs`），遵循 5.7 节“常见情况自动做正确的事”，隐藏掉时间上下文、确定性随机/数学细节（`kernel/det-math.mjs`）和双分录对账细节，避免每个上层调用点都必须手填一堆低频参数。

#### 可复用
1. **直接复用 5.2/5.3 节的“后门泄漏诊断 + 合并/收口”作为代码清理手法**：
   - 在清理孤岛导出和修真实可玩切片 bug 时，直接用书中问句——“这项格式/规则知识现在散落在几个文件里？能否合到一个模块里，或抽成接口更简单的深模块？”——来指导**删与修**。
2. **复用 `getParameter` / `getIntParameter` 模式统一封装 `world/` 数据与表达式读取**：
   - 对 `world/ontology/dimensions/*.json`、`world/actions/`、`world/rules/` 与 `kernel/rx.mjs` 的读取，复用类型安全、带缺失报错与默认值处理的统一访问原语，替代散落各处的裸对象深层字段访问。
3. **复用“部分信息隐藏”保持 `server-plugin/index.mjs` 极简主干**：
   - 维持 `init` / `act` / `saveSlot` / `loadSlot` 作为主入口，把事务回滚（`kernel/transaction.mjs`）、`saveDigest` 确定性校验、分层模拟调度（`rules/sim/sim-tiers.mjs`）完全藏在默认主路径之后，仅在调试/特殊配置场景提供独立控制点，保证不开 AI 与极简前端（`client/` 473 行）都能零负担使用。

#### 不适用/需警惕及理由
1. **严禁把本书的三条红旗（Information Leakage / Temporal Decomposition / Overexposure）做成新的静态门禁或审查层**：
   - 项目刚吃过“1.4 万行游戏本体背着 6.2 万行治理工具、近 200 次提交 67% 没碰游戏代码、静态门禁被靠豁免文件绕过”的大亏。必须严守亮圳 2026-11-29 硬规矩：**只许删和修，不新增门禁或审查层**，且**绝不干预正在运行的 `SLIM-1B`**。这些红旗只用来指导写/删/改代码，不能再往 `tools/accept/` 或规矩文档里加新条款。
2. **警惕过度隐藏破坏“后果真实、可追溯、给世界内原因”的产品北极星（5.9 节边界）**：
   - 本项目要求钱物守恒可追溯、因果有来源事件、玩家想做的事做不到时给出“世界内原因”而非笼统拒绝。若机械追求信息隐藏而吞掉失败原因、因果事件来源或双分录凭证，会直接违背产品原则；此外，涉及模拟分层粒度、玩家可见的因果解释深浅等边界，属于**产品拍板**事项，不可由底层模块擅自藏死。
3. **警惕把“类可以做大”误用到 `server-plugin/kernel/` L0 内核**：
   - L0 内核有“无领域语义 + 硬上限 ≤15 文件”的架构约束。不能以 5.5 节“合并相关代码以减少泄漏”为由，把任何修仙/经济/身体等领域规则塞回 `kernel/`。

---

## 第 6 章 General-Purpose Modules are Deeper（通用模块更深，PDF pp. 50–55）

### 1. 本章具体在讲什么

本章解决模块设计中最常遇到的权衡：新建模块究竟该做成**通用（general-purpose）**还是**专用（special-purpose）**。全章结构紧凑清晰，分为导言与 6 个小节：

- **导言（PDF p. 50）**：呈现两种对立观点——支持通用派认为它符合第 3 章的投资心态（investment mindset），现在多花一点时间可换取未来复用；支持专用派认为未来需求难以预测，过度通用会造出永不用到的设施且未必适合眼前问题，不如按增量开发（incremental approach）先做专用、日后再重构。
- **6.1 Make classes somewhat general-purpose（让类“适度通用”，PDF pp. 50–51）**：提出作者的核心主张——最佳甜点是**适度通用（somewhat general-purpose）**：模块的功能反映当前需求，但接口足够通用以支持多种用途。并给出反直觉的关键结论：即便该模块以后**永远只用于最初的单一场景**，通用接口依然更优，因为它更简单、更深。
- **6.2 Example: storing text for an editor（反例：文本编辑器的专用存储 API，PDF pp. 51–52）**：以软件设计课中开发多窗口、支持多级撤销/重做的 GUI 文本编辑器为例，展示许多学生把底层文本类的 API 紧贴 UI 功能来设计（如 `backspace(Cursor)`、`delete(Cursor)`、`deleteSelection(Selection)`），结果造出大量只在一处被调用的浅方法，引发 UI 与文本类之间的信息泄漏和强耦合。
- **6.3 A more general-purpose API（正例：更通用的文本存储 API，PDF pp. 52–53）**：重构文本类接口，仅按文本本身的基础能力定义 `insert(Position, String)`、`delete(Position, Position)` 与 `changePosition(Position, int)`，用通用 `Position` 取代 UI 专属的 `Cursor`；展示如何用它们清晰写出退格键和删除键逻辑，并指出它总体代码更少、意图更显白，还天然能复用于批量查找替换等其他程序（只需补充 `findNext`）。
- **6.4 Generality leads to better information hiding（通用性带来更好的信息隐藏，PDF pp. 53–54）**：从信息隐藏视角解释通用 API 为什么更胜一筹——彻底切断文本类对 UI 细节的知情，使双方可以独立开发；并提出重要概念**虚假抽象（false abstraction）**，指出原始 `backspace()` 假装隐藏了“删哪个字符”，但 UI 开发者恰恰需要明确知道这一细节，藏在底层反而制造晦涩（obscurity）。
- **6.5 Questions to ask yourself（三个自检问题，PDF pp. 54–55）**：提供三把可操作的标尺，帮助设计师拿捏“通用 vs 专用”的平衡点——既识别过度专用（单场景方法），也警惕过度通用（以单字符 `insert`/`delete` 为反例，说明过度简化会导致调用方写满循环且批量性能低下）。
- **6.6 Conclusion（总结，PDF p. 55）**：重申适度通用接口方法更少、更深、类间边界更干净，是降低系统整体复杂度的最佳方法之一。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **核心甜点：适度通用（Somewhat General-Purpose）** `[PDF pp.50–51]`：
   - 原话：*"The phrase 'somewhat general-purpose' means that the module’s functionality should reflect your current needs, but its interface should not. Instead, the interface should be general enough to support multiple uses."*
   - 含义：**功能范围锚定当前真实需求（不盲目为虚幻的未来提前造轮子），但接口设计不绑定当前特定场景**；同时强调 `"somewhat"`（适度）很关键——绝不能通用到让当前需求都难以下手。
2. **通用接口的核心优势首先是“简单且深”，复用只是附带红利** `[PDF p.51]`：
   - 原话：*"The most important (and perhaps surprising) benefit of the general-purpose approach is that it results in simpler and deeper interfaces than a special-purpose approach... even if the module is only used for its original purpose, the general-purpose approach is still better because of its simplicity."*
   - 含义：就算这个模块这辈子只用一次，通用设计也因为接口更简、认知负荷更低而胜过专用设计。
3. **专用接口的四大弊病** `[PDF pp.51–52]`：
   - 产生大量**浅方法**，许多方法只在单一调用点使用；
   - 双向推高**认知负荷**（上层要记一大堆特例方法，底层要背上层语义包袱）；
   - 造成层间**信息泄漏**（把上层概念如 `Selection`、`Cursor`、退格键漏进底层存储类）；
   - 破坏**模块独立演进**（每加一个上层 UI 操作，都得同步改底层类加配套方法，UI 开发者被迫去改文本类）。
4. **上层代码稍长一点但更显白，且系统总代码量反而更少** `[PDF p.53]`：
   - 用通用底层原语实现上层业务时，调用处代码可能略长一行，但行为一目了然（obvious），不必翻底层源码确认隐含语义；同时砍掉了底层大量特例方法，整体代码量更小。
5. **通用性直接促进更好的信息隐藏与关注点分离** `[PDF pp.53–54]`：
   - 底层类无需知道上层交互细节，上层新增功能无需改动底层；开发者只需掌握少量可复用的简单方法。
6. **警惕“虚假抽象（False Abstraction）”与“谁在何时需要知道什么”** `[PDF p.54]`：
   - 原话 1：*"The backspace method in the original version of the text class was a false abstraction."*
   - 原话 2：*"One of the most important elements of software design is determining who needs to know what, and when. When the details are important, it is better to make them explicit and as obvious as possible... Hiding this information behind an interface just creates obscurity."*
   - 含义：如果某个细节对调用方本身至关重要（如 UI 模块本来就必须清楚退格键删的是光标左侧还是右侧字符），把它藏在底层方法名后面并不是好的信息隐藏，而是逼着调用方跨模块读实现代码的“虚假抽象”，只会制造晦涩。
7. **判断接口“通用度”的三条准则与两处警示信号** `[PDF pp.54–55]`：
   - **准则 1（最简全覆盖）**：*"What is the simplest interface that will cover all my current needs?"* —— 不减能力而减少方法数，通常意味着方法更通用。**但有前提**：单个方法的签名必须保持简单；如果靠堆砌一大堆额外参数来减少方法数，那并不是真正的简化。
   - **准则 2（调用场景数——过专红旗）**：*"In how many situations will this method be used?"* —— 如果一个方法只为单一场景设计（如 `backspace`），这就是**过度专用的红旗（red flag）**，应尝试用单个通用方法合并多个专用方法。
   - **准则 3（当前易用性——过通红旗）**：*"Is this API easy to use for my current needs?"* —— 如果为了完成当前任务，调用方被迫写大量额外胶水代码，这就是**接口设计走过头/缺乏合适功能的红旗（red flag）**（并常伴随性能低效）。
8. **原文/OCR 核查**：本章节 PDF pp. 50–55 文本完整清晰，无缺页、截断或明显 OCR 错字。

---

### 3. 书里给的具体做法、步骤与案例

#### A. 核心正反对比案例：GUI 文本编辑器的文本存储类（6.2–6.4 节，PDF pp. 51–54）
- **背景要求**：实现简单 GUI 文本编辑器，支持显示文件、鼠标点击与键入编辑、同一文件的多窗口同步视图、以及多级撤销/重做（undo/redo）。底层文本类负责加载、读写修改与写回文件。
- **反例（专用 API，6.2 节，PDF p.51）**：
  ```java
  void backspace(Cursor cursor);
  void delete(Cursor cursor);
  void deleteSelection(Selection selection);
  ```
  问题：`Cursor` 和 `Selection` 都是 UI 专属抽象；3 个删除方法各自只服务 1 个 UI 交互；方法浅且多、泄漏 UI 知识、新增 UI 能力就得改文本类。
- **正例（适度通用 API，6.3 节，PDF pp.52–53）**：
  - 仅用 2 个修改方法 + 通用类型 `Position` + 通用位置偏移方法：
    ```java
    void insert(Position position, String newText);
    void delete(Position start, Position end); // 删除 [start, end) 范围字符
    Position changePosition(Position position, int numChars); // 正数向后、负数向前，自动跨行
    ```
  - 上层 UI 调用写法（显白直观，消除虚假抽象）：
    ```java
    // Delete 键：删除光标后 1 个字符
    text.delete(cursor, text.changePosition(cursor, 1));
    // Backspace 键：删除光标前 1 个字符
    text.delete(text.changePosition(cursor, -1), cursor);
    ```
  - **延展复用演示（6.3 节，PDF p.53）**：若另写一个“批量把文件中某字符串全替换为另一字符串”的程序，专用 API 的 `backspace`/`delete` 毫无用处；而通用文本类已具备绝大部分能力，只需再加一个通用搜索方法：
    ```java
    Position findNext(Position start, String string);
    ```
    （况且交互式编辑器本身通常也需要查找替换功能，该方法原本就会存在）。

#### B. 过度通用的反面边界案例：单字符操作 API（6.5 节，PDF pp. 54–55）
- **反例设计**：把文本类进一步简化成只提供单字符级 `insert(char)` 与 `delete(char)`。
- **问题分析**：虽然形式上极简且通用，但对文本编辑器极不友好——上层代码不得不写大量循环去逐字符插入/删除一段文本，而且对大段文本操作效率极差。
- **正确平衡点**：在文本类内置**字符范围（range）**级操作，兼顾接口通用简洁、当前用例易用性与运行效率。

#### C. 设计师落地“适度通用”的三步自检流程（6.5 节，PDF pp. 54–55）
1. 列出当前所有需求，问：**“覆盖它们的最简接口是什么？”**——合并同类专用方法，同时核查单方法参数表有没有膨胀；
2. 逐个方法问：**“它会被用在多少种场景里？”**——标出单场景专用方法，评估能否用更通用的原语吸收合并；
3. 拿当前主场景试写调用代码，问：**“用它实现当前需求顺不顺手？”**——若上层被迫写满循环或重复样板代码，说明抽象过低或过泛，应把高频组合能力（如范围操作）内建回模块中。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **与“不准硬编码”永久红线高度同源的工程原理**：
   - 第 6 章用 `insert(pos, str)` + `delete(start, end)` + `changePosition` 替代 `backspace` / `delete` / `deleteSelection`，从软件设计原理上精准解释了为什么亮圳的永久红线（“不得为某个意图单独写登记动作、单独加特例分支、单独写只在一种情况下成立的规则；修复落在规则层或原语层”）是系统不腐化的命根子。放在《无限原野》里，若在 `server-plugin/rules/` 为“煮燕麦粥”“卖柴”“买盐”“喝水”分别写特例函数，就像在文本类里写 `backspace()` 一样：把具体玩法意图泄漏进了底层规则引擎，每添一种生活行为就得改一次规则层，彻底违背“最自由文字 RPG + 数据表驱动”的架构。底层只应提供通用原语（资源转化、双分录转账 `rules/economy/ledger.mjs`、物品增减 `rules/item/`、身体消耗/补给 `rules/body/`、空间位移 `rules/travel/`），具体玩法留在 `world/` 数据表组合。
2. **用“功能锚定当前需求、接口保持通用”矫正“横向大架构 vs 可玩切片失衡”**：
   - 项目曾一口气写出 35 卷先期设计与 64 个规则模块，但 `world/actions/core.json` 里一度只有 `act_choose_origin` 与 `act_wait`。6.1 节的“适度通用（somewhat general-purpose）”一针见血：**实现体必须严格服务于当前真实需求（先把白石镇+5 村 754 人的基础生存、移动、劳作、交易真实玩通），只把接口做成通用形状**，而不是提前铺满没人调用的空架子模块和桩代码。
3. **识别并消除“虚假抽象（False Abstraction）”，降低多 AI 会话换班失真**：
   - 本项目由多模型会话接力开发，换班频繁。若规则层封装出语义含糊的特例包装函数（如隐含扣减某项体力、暗改某类状态却在调用处看不出来），就成了 6.4 节批评的“虚假抽象”——接手 AI 必须跨几十个文件翻找实现，极易漏看语义、写坏旧单测或凑假绿。把“谁需要知道什么、何时需要知道”划清楚：凡是动作定义或玩法结算必须显式知晓的消耗、前提与后果，应在数据表或调用处显白表达，不要藏进不透明的特例包装里。

#### 可复用
1. **复用“基础原语 + 范围/偏移操作”的模式整理核心规则模块**：
   - 借鉴文本类的 `Position` + `delete(start, end)` + `changePosition` 模式，在修整 `rules/travel/`（`position.mjs`、`circle.mjs`）、`rules/place/`（`grid-geom.mjs`、`zone.mjs`）、`rules/economy/ledger.mjs`、`rules/item/` 与 `rules/act/` 时，将零散的单点专用函数统一收敛为少量与具体意图解耦的通用原语。
2. **复用 6.5 节“三问自检”清理 0 生产调用的孤岛导出与桩**：
   - 在删除与修复 `server-plugin/rules/` 下 64 个文件中的僵尸导出和 `E-ACT-WRITER-NOT-READY` 桩时，直接用“调用场景数是否 ≤1？”识别并清理过度专用或无真实调用的浅接口，用“覆盖当前可玩切片的最简接口是什么？”合并冗余导出，同时守住单方法参数不膨胀的底线。

#### 不适用/需警惕及理由
1. **警惕把“通用模块更深”误读为继续扩建先期大框架**：
   - 6.1 节特别强调 `"somewhat"`（适度），并警示不可预测遥远未来而堆砌永不用到的设施。项目已有 35 卷设计与大量未落地模块的沉重教训：在当前首片（白石镇+5 村 754 人）尚未形成稳定真实游玩 E2E 闭环前，切忌再借“通用化/为九省 31 郡百万人口预留”之名新建宏大抽象层（何时以及以何种节奏从首片扩向多郡县，需**产品拍板**）。
2. **警惕过度通用造成“单字符级”过细原语，拖垮大规模模拟性能**：
   - 6.5 节以单字符 `insert`/`delete` 为反例指出，过细的通用原语会导致上层充满循环且大批量操作低效。对《无限原野》而言，当前 754 人曾跑出 10.5s/天、未来要迈向百万级人口，模拟热路径（`rules/sim/sim-tiers.mjs`、`rules/body/`、`rules/economy/`、`rules/time_env/`）必须内建**批量/分层/时间跨度级**操作能力，绝不能为了形式上的极致通用而退化成“逐人逐刻逐件”的细碎循环调用。
3. **严禁把 6.5 节的“三问”制度化为新门禁或派活卡审查项**：
   - 严守亮圳 2026-11-29 硬规矩（**只许删和修，不新增门禁或审查层**；不干扰 `SLIM-1B`）。三问自检只应作为写码与瘦身重构时的设计思考工具，绝不新增到 `tools/accept/` 检测器或新的审查流程中。

---

<!-- unit:u03 pages:56-68 -->

> **版本与页码说明**：本精读单元对应 *A Philosophy of Software Design (1st Edition, 2018)*（John Ousterhout）第 7 章与第 8 章，原文范围为 `PDF pp. 56–68`（共 13 页）。所提供的原文为纯文本提取版，仅含 PDF 页码标记（不含印刷版书页码），全文连贯完整、无 OCR 错字或段落截断；唯 **Figure 7.1**（PDF p. 59）与 **Figure 7.2**（PDF p. 63）仅保留完整图注文字、无图形图像。下文严格以 `[PDF p.XX]` 标引，不推算或编造印刷书页码。

---

## Chapter 7：Different Layer, Different Abstraction（不同层次，不同抽象，PDF pp. 56–64）

### 1. 本章具体在讲什么

本章围绕分层软件架构提出一条核心判准：**良好设计的系统中，相邻层必须提供不同的抽象**。当一次操作沿调用链上下穿越各层时，每一次方法调用都应当伴随抽象层次的转换；如果相邻两层呈现相似或雷同的抽象，这就是类分解（class decomposition）存在缺陷的红旗信号（PDF p. 56）。

全章按“总原则 → 典型坏味道与重构 → 合法例外 → 常见诱因与延伸形态 → 复杂度经济学总结”的脉络展开，共含 6 个小节：

- **开篇引论（PDF p. 56）**：用文件系统（字节数组文件 / 定长磁盘块内存缓存 / 块设备驱动）和 TCP 网络协议（可靠字节流 / 尽力而为的有界数据包）两个经典分层系统，说明“逐层改变抽象”的正向范式，并引出“相邻层抽象相似”这一红旗问题。
- **7.1 Pass-through methods（直通/透传方法，PDF pp. 56–59）**：剖析相邻层抽象雷同最常见的表现——直通方法（只把参数原样转发给签名相同或相似的另一方法）。以学生 GUI 文本编辑器项目里的 `TextDocument` 为反例，指出直通方法让类变浅、制造签名耦合、暴露职责划分不清，并给出三种重构手段（Figure 7.1）。
- **7.2 When is interface duplication OK?（接口重复何时可以接受？PDF pp. 58–59）**：划清边界，避免教条化。指出“签名相同”本身并非原罪，关键在于**每个新方法是否贡献了实质性的新功能**；举出两类合理情形——分发器（dispatcher）和同层多实现（multiple implementations of the same interface）。
- **7.3 Decorators（装饰器模式，PDF pp. 60–61）**：审视鼓励跨层复制 API 的装饰器（wrapper）模式。通过 Java I/O（`BufferedInputStream` 包装 `InputStream`）与窗口系统（`ScrollableWindow` 包装 `Window`），指出装饰器容易制造大量样板代码与浅类爆炸，并提出创建装饰器前应优先评估的四条替代路径。
- **7.4 Interface versus implementation（接口与实现，PDF p. 61）**：将“不同层次，不同抽象”原则延伸到单个类内部——类的外部接口抽象通常应当不同于其内部数据表示；以文本编辑器模块“内部按行存储、外部按字符区间提供 API”对比“内外皆按行”，说明内外抽象差异本身就是类所提供价值的体现。
- **7.5 Pass-through variables（透传变量，PDF pp. 61–64）**：讨论另一种跨层 API 重复形态——参数沿漫长调用链层层下传却仅供最底层使用（以数据中心服务的 `cert` 证书参数为例）。系统比较了四种消除方案（Figure 7.2）：共享对象、全局变量、上下文对象（context object，作者最常用）及把上下文保存为主要对象的实例字段，并坦诚剖析了上下文对象的缺陷（类全局变量的隐式依赖、易沦为大杂烩、线程安全问题）。
- **7.6 Conclusion（小结，PDF p. 64）**：从“设计基础设施的复杂度净收益”高度收束全章——任何新增接口、参数、函数、类或定义都先带来认知成本，只有当它消除的复杂度大于自身引入的复杂度时才值得存在。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **核心原则：不同层次，不同抽象** `[PDF p. 56]`
   - 原话：*"In a well-designed system, each layer provides a different abstraction from the layers above and below it; if you follow a single operation as it moves up and down through layers by invoking methods, the abstractions change with each method call."*
   - 阐释：系统分层不是为了单纯多包几层壳，每跨一层方法调用都应完成一次抽象转换；若相邻层抽象雷同，即是类分解出问题的红旗（*"If a system contains adjacent layers with similar abstractions, this is a red flag that suggests a problem with the class decomposition."*）。

2. **红旗定义：直通方法（Red Flag: Pass-Through Method）** `[PDF p. 57]`
   - 原话：*"A pass-through method is one that does nothing except pass its arguments to another method, usually with the same API as the pass-through method. This typically indicates that there is not a clean division of responsibility between the classes."*
   - 阐释：直通方法几乎不做任何工作，只是把参数转给另一个 API 相同或相似的方法；它暴露出类之间的职责边界含混重叠。

3. **直通方法的三大危害** `[PDF p. 58]`
   - **让类变浅**：增加类的接口复杂度，却不增加系统总功能（*"Pass-through methods make classes shallower: they increase the interface complexity of the class, which adds complexity, but they don’t increase the total functionality of the system."*）；即使顺带做个空值检查（如 `if (listener != null)`），也只属于微不足道的功能（*"trivial: the method checks the validity of one variable"*）。
   - **制造类间签名耦合**：下层方法签名一改，上层直通方法必须同步修改。
   - **违背“接口与实现同归属”原则**：*"the interface to a piece of functionality should be in the same class that implements the functionality."*（某项功能的接口应当位于实现该功能的同一个类中）。
   - 诊断自问：`“Exactly which features and abstractions is each of these classes responsible for?”`（每个类究竟对哪些特性与抽象负责？）。

4. **接口重复的合法性判准** `[PDF pp. 58–59]`
   - 原话：*"Having methods with the same signature is not always bad. The important thing is that each new method should contribute significant functionality."*
   - 两类合法情形：
     - **分发器（Dispatcher）**：根据参数在多个目标方法中择一调用，并传递大部分或全部参数；尽管签名相同，但“依据规则路由选择执行者”本身是重要且可能相当复杂的功能 `[PDF pp. 58–59]`。
     - **同一接口的多实现（Interfaces with multiple implementations）**：如操作系统中面向不同硬盘的磁盘驱动；它们处于**同一层**、彼此不互相调用，共享接口反而**降低认知负荷**（*"reduces cognitive load"*）——学会一个就能无痛理解其余实现 `[PDF p. 59]`。

5. **对装饰器（Decorator / Wrapper）模式的警示** `[PDF pp. 60–61]`
   - 原话：*"decorator classes tend to be shallow: they introduce a large amount of boilerplate for a small amount of new functionality. Decorator classes often contain many pass-through methods."*
   - 过度使用装饰器（为每个小特性新建一个类）会导致“浅类爆炸”（*"an explosion of shallow classes"*），Java I/O 即典型反例 `[PDF p. 60]`。
   - 结论态度：*"Sometimes decorators make sense, but there is usually a better alternative."*（装饰器偶尔合理，但通常存在更好的替代方案） `[PDF p. 61]`。

6. **类内部同样适用：接口抽象应异于内部实现表示** `[PDF p. 61]`
   - 原话：*"the interface of a class should normally be different from its implementation: the representations used internally should be different from the abstractions that appear in the interface. If the two have similar abstractions, then the class probably isn’t very deep."*
   - 接口与内部存储机制之间的“落差”，正代表该类向外提供的有价值功能（*"the difference represents valuable functionality provided by the class"*）。

7. **透传变量（Pass-through variables）的危害** `[PDF pp. 61–62]`
   - 定义：一个变量沿着很长的方法调用链向下传递，仅底层方法真正使用。
   - 危害一：强迫所有中间方法知晓并承载与己无关的变量，徒增复杂度。
   - 危害二：放大变更成本——日后新增一个底层所需变量时，不得不修改沿途大量接口与方法签名 `[PDF p. 62]`。

8. **全局变量为何不可取（尤其在测试场景）** `[PDF p. 62]`
   - 原话：*"global variables make it impossible to create two independent instances of the same system in the same process, since accesses to the global variables will conflict. It may seem unlikely that you would need multiple instances in production, but they are often useful in testing."*
   - 阐释：即使生产环境看似只需单实例，测试中也经常需要在同一进程内并存多个独立系统实例，全局变量会导致状态冲突。

9. **上下文对象（Context object）的定位、用法与诚实局限** `[PDF pp. 62–64]`
   - 定位：每个系统实例对应一个 context，统一集中保存所有原本会沦为透传变量或全局变量的应用级全局状态（配置项、共享子系统、超时值、性能计数器等），支持同进程多实例并存 `[PDF pp. 62–63]`。
   - 防上下文自身退化为透传变量的技巧：在系统大多数主要对象中以实例变量持有 context 引用；创建新对象时从当前对象取出并传给构造函数——这样 context 处处可用，但仅作为显式参数出现在构造函数中 `[PDF pp. 62–63]`。
   - 工程优势：新增全局项只改动 context 的构造/析构而不波及业务调用链；全局状态一目了然；测试时只需修改 context 字段即可改变全局配置 `[PDF pp. 63–64]`。
   - **警示与局限** `[PDF p. 64]`：
     - *"Contexts are far from an ideal solution."*（上下文远非完美方案）。
     - 带有全局变量的大部分缺点：不易看出某个变量为何存在、在何处被使用。
     - *"Without discipline, a context can turn into a huge grab-bag of data that creates nonobvious dependencies throughout the system."*（若缺乏纪律，context 会沦为大杂烩，在系统各处制造隐蔽依赖）。
     - 线程安全隐患：最佳规避方式是令 context 中的变量**不可变（immutable）**。
     - 作者坦承：*"Unfortunately, I haven’t found a better solution than contexts."*

10. **总纲：设计元素的复杂度净收益法则** `[PDF p. 64]`
    - 原话：*"Each piece of design infrastructure added to a system, such as an interface, argument, function, class, or definition, adds complexity, since developers must learn about this element. In order for an element to provide a net gain against complexity, it must eliminate some complexity that would be present in the absence of the design element. Otherwise, you are better off implementing the system without that particular element."*
    - 阐释：一切设计基础设施都自带学习/维护税；若不能带来大于自身成本的复杂度净削减，就不该存在。

---

### 3. 书里给的具体做法、步骤与案例

#### （1）正向分层抽象案例 `[PDF p. 56]`
- **文件系统三层模型**：
  1. 最上层：文件抽象（可变长字节数组，支持任意变长字节区间的读写更新）；
  2. 中间层：定长磁盘块的内存缓存（调用方可假定热点块驻留内存、快速访问）；
  3. 最底层：设备驱动（在二级存储设备与内存之间搬运磁盘块）。
- **TCP 网络传输两层模型**：
  1. 顶层：跨机器可靠传输的字节流；
  2. 底层：尽力而为（best-effort）的有界大小数据包传输（允许丢包或乱序）。

#### （2）反例与重构：GUI 文本编辑器的直通方法 `[PDF pp. 56–59]`
- **反例代码（PDF p. 57）**：学生项目的 `TextDocument` 持有 `TextArea` 和 `TextDocumentListener`，15 个公有方法中有 13 个是直通方法，如 `getLastTypedCharacter()`、`getCursorOffset()`、`insertString(textToInsert, offset)` 直接转发给 `textArea` 同名方法，`willInsertString(...)` 仅判 `listener != null` 后转发给 `listener.willInsertString(this, ...)`。
- **三种消除直通方法的标准重构手法（Figure 7.1，PDF pp. 58–59，注：原文仅留图注无图）**：
  1. **直接暴露下层类（Fig. 7.1(b)）**：让 `C1` 的调用者直接调用 `C2`，从 `C1` 中彻底剥离该特性职责；
  2. **重新分配职责（Fig. 7.1(c)）**：在 `C1` 与 `C2` 之间重新划分功能，使彼此各自独立、消除跨类透传调用；
  3. **合并类（Fig. 7.1(d)）**：若职责无法理清拆解，直接把 `C1` 和 `C2` 合并为一个类。
- **落地结果（PDF p. 58）**：该学生将 `TextDocument`、`TextArea`、`TextDocumentListener` 之间的方法重新移动归位，把三个纠缠不清的类**合并精简为两个职责清晰的类**，彻底消除了直通方法。

#### （3）合理接口重复的两个工程案例 `[PDF pp. 58–59]`
- **Web 服务器 HTTP 请求分发器**：检查传入请求的 URL，按规则匹配并分发给对应处理器（读取磁盘静态文件，或调用 PHP / JavaScript 过程）。分发器与各处理器可共享签名，但分发规则本身构成显著功能。
- **操作系统磁盘驱动**：不同硬件磁盘的驱动程序位于同一抽象层、实现同一套接口、互不调用，降低开发者认知成本。

#### （4）替代装饰器模式的四步检查清单与案例 `[PDF pp. 60–61]`
- **反例**：Java I/O 的 `BufferedInputStream` 包装 `InputStream`（读单字符时底层读大块并缓存），导致几乎所有用 `InputStream` 的人都必须额外包一层，属“浅类爆炸”；窗口系统中 `ScrollableWindow` 包装 `Window` 加水平/垂直滚动条。
- **创建装饰器前必查的四个替代方案**：
  1. **直接合入底层类**：若新功能较通用、与底层类逻辑相关、或大多数调用方都会用到（如 Java 的缓冲与 `InputStream` 本应合二为一）；
  2. **合入具体用例**：若新功能只服务于特定场景，直接写在该用例内而非另起包装类；
  3. **合入已有装饰器**：把多个浅装饰器合并成一个更深的装饰器；
  4. **做成独立类而不包装基类**：如窗口滚动条可独立于主窗口实现，不必包装主窗口全部 API。

#### （5）接口异于内部表示的正反对比案例 `[PDF p. 61]`
- **背景**：文本编辑器模块内部均按“行（lines）”独立存储文本。
- **反例（浅类）**：提供行级 API（`getLine` / `putLine`）。上层 UI 频繁在行中插入字符或跨行删除选区，被迫在 UI 各处重复编写复杂的拆行与拼行逻辑。
- **正例（深类）**：内部仍按行存储，但对外提供**字符级 API**（如 `insert` 支持在任意位置插入含换行符的任意字符串，`delete` 支持删除任意两位置之间的文本），将拆行/拼行复杂度完全封装在文本类内部。

#### （6）消除透传变量的四种方案对比（Figure 7.2，PDF pp. 61–64，注：原文仅留图注无图）
- **场景**：数据中心服务通过命令行接收安全通信证书 `cert`，仅底层开 socket 的 `m3` 需要它，但 `main -> m1 -> m2 -> m3` 沿途每层都透传 `cert`（Fig. 7.2(a)）。
- **方案对比**：
  - `Fig. 7.2(b)` 存入顶层与底层共享的既有对象（如网络通信对象）——缺点是该共享对象自身可能退化为透传变量；
  - `Fig. 7.2(c)` 全局变量——破坏同进程多实例隔离，危害测试；
  - `Fig. 7.2(d)` **Context 上下文对象**：把 `cert`、超时值、性能计数器等系统级全局状态打包进不可变的 `Context`，按实例创建，并作为实例字段保存在需要它的对象中，仅通过构造函数向下注入。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **逐层排查“薄壳/直通”并果断删并（只删不加）**：
   - 在 `origin/master` 的真实代码里，已有肉眼可见的直通信号：例如 `server-plugin/index.mjs` 顶注直言 `saveSlot / loadSlot / replay_apply` 是调用 `kernel/save.mjs#writeSlot`、`kernel/load/save.mjs#readSlot` 的进程内薄壳；`server-plugin/rules/load/primitive-writers.mjs` 中的 `registerPrimitiveWriter(handlerRef, handler)` 是一行原样转发给 `rules/lifecycle/terminate.mjs#handlerEntry` 的纯直通函数；全仓 `server-plugin/rules/` 下多达 64 个文件，其中存在大量 0 生产调用的孤岛导出与桩。
   - 按 7.1 节的 Figure 7.1 思路（直接暴露下层 / 重分配职责 / 合并纠缠模块），后续在真实可玩切片的瘦身与修复中，应直接**删掉只做名字转发的薄壳与孤岛包装**、合并职责重叠的浅模块，而不是用“新增一层适配壳或审查门禁”去补洞（完全契合亮圳“只许删和修，不新增门禁或审查层”的硬规矩）。
2. **用“接口抽象应异于内部表示”（7.4 节）审视规则层 API 与测试脆弱症**：
   - 本项目近 35 次合并有 17 次被迫改旧验收测试、700+ 测试文件重达 3 万行，一个重要根源就是中间层模块暴露了与内部表结构/存储形态过于贴近的浅接口（例如调用方或测试直接耦合维度行形状、内部原语细节或未就绪桩），一旦内部重构，上层与测试大面积碎裂。
   - 规则层对外（向 `act`、菜单投影 `world.menu`、前端 `client/`）应提供**领域语义级深接口**（类似“按字符区间插入”而非“手动拆拼行”），把底层维度表、偏离行、双分录账本明细等内部存储表示藏在模块内部。
3. **以纪律管好 `engine` 上下文对象，防其滑向“大杂烩”**：
   - 项目中 `engine` 事实上已经扮演了 7.5 节所说的 **per-instance 不可变 Context**（`resolveIntent(engine, state, intent)`、`sim-tiers.mjs`、`primitive-writers.mjs` 等全链路通过 `engine` 访问烘焙索引、词表、规则表、原语写者），从而避免了模块顶层全局变量，保障了确定性重放（`saveDigest` 逐字节一致）与测试同进程多局并存（`rules/transport/menu-entry.mjs` 也显式将 `session = { world }` 收在闭包局部而非模块顶层）。
   - 但实查 `server-plugin/rules/sim/sim-tiers.mjs` 可见其 `SimEngine` 类型已交叠拼接 `ZoneEngine & SocialEngine & BodyEngine & ... & {bake, vocab}`，正逼近 Ousterhout 警告的 *“huge grab-bag of data that creates nonobvious dependencies”*。借鉴 7.5 节：严守 `engine` 只放**加载期冻结不可变**的世界与注册表只读视图，禁止往 `engine` 里塞可变运行态；切勿因一时省事加全局单例。

#### 可复用
1. **“合法接口重复”判准（7.2 节）可直接用于验证和保留现有核心架构**：
   - **分发器模式**：`kernel/transaction.mjs` 按 `effect.op` 查 `HANDLERS` / `engine.primitiveWriters` 分发同签名写者 `(engine, state, effect, ctx)`，以及 `server-plugin/rules/transport/menu-entry.mjs` 按 `body.payload`（`act` / `save` / `report` / `ui`）路由分发，都是 7.2 节明确肯定的高价值分发器；同时完全符合**不准硬编码红线**——新增原语/动作走数据表与统一写者接口注册，不在路由里写意图特例分支。
   - **同层多实现统一接口**：各领域原语写者、`world/ontology/dimensions/*.json` 驱动的实体/规则表处理，保持统一签名可大幅降低多 AI 会话协作时的认知负荷（换班后的模型看懂一个原语写者即可写对同层其余写者）。
2. **创建新抽象前的“复杂度净收益”自检清单（7.3 & 7.6 节）**：
   - 派活或重构代码时，凡准备新增包装模块/工具层/适配层，直接套用 7.3 节四问（能否直接合入现有模块？能否合并同类包装？是否真的需要包裹而非独立存在？）与 7.6 节净收益公式——能直接砍掉 64 个规则模块中靠“装饰器式碎片拆分”堆出来的浅文件。
   - **严守红线**：上述清单只作为开发者/主会话删改代码时的设计思考准则，**绝不**做成 `tools/accept/` 里的静态检测器或新增审卡门禁。

#### 不适用/需警惕及理由
1. **不可照搬 7.5 节的“把 Context 存为面向对象实例字段”的 OOP 机械形态**：
   - 本项目引擎为保证确定性重放（`saveDigest`）与纯数据状态快照（`state` 可序列化落盘），采用**函数式 + 纯数据 `state` + 冻结 `engine`** 风格，而非 OOP 中遍地带内部状态的对象图。若为了消除 `(engine, state, ...)` 传参而把 `engine` 挂进各类有状态实例或闭包，反而会破坏 `state` 纯数据可序列化与确定性重放。对本项目而言，`(engine, state)` 作为统一顶层约定传递是可控代价，真正要防的是在它之外再沿调用链层层透传零散配置参数（如单传 `vocabDoc`、`unitsDoc`、各类 flag）。
2. **警惕拿“消灭透传/合并类”误伤合理架构边界（含「产品拍板」边界）**：
   - `server-plugin/kernel/`（L0 无领域语义，硬上限 ≤15 文件）与 `server-plugin/rules/`（领域规则层）之间的边界，以及 `rules/` 与可选 LLM 理解/叙述层之间的边界（产品北极星：规则引擎是唯一真相，不开 AI 可完整游玩），属于**根本性职责隔离**而非冗余薄壳，绝不可借 Figure 7.1(d) “合并类”把领域逻辑并入 `kernel/` 或把状态写权并给 LLM 层。
   - **需「产品拍板」之处**：在合并/精简现有 64 个规则模块与删减未接通桩（如长期未用的模拟层、外围子系统）时，哪些系统属于首片可玩切片（白石镇 + 5 村 754 人）当前必留、哪些直接砍掉延后，需由产品拍板而非仅凭“抽象薄不薄”做纯技术裁决。

---

## Chapter 8：Pull Complexity Downwards（将复杂度向下拉，PDF pp. 65–68）

### 1. 本章具体在讲什么

本章从“谁来承担不可避免的复杂度”的角度，给出打造深模块（deep modules）的另一条核心心法：**当开发中遇到与模块职责相关的不可避免的复杂度时，应当把它向下拉进模块内部自行消化，而不是抛给上层调用者或用户**（PDF p. 65）。由于绝大多数模块的使用者远多于开发者，因此“接口简单”比“实现简单”重要得多——开发者多吃一点苦，换取大量使用者免受其苦。

全章结构紧凑精炼，共含 4 个小节：

- **开篇引论（PDF p. 65）**：提出“向下拉复杂度”与“让开发者受苦而非用户受苦”的核心原则；点破开发者常见的偷懒诱惑——把棘手边界抛成异常让调用者处理、把拿不准的策略做成配置参数推给运维/管理员，结果虽然自己一时省事，却在全局上**放大了复杂度**。
- **8.1 Example: editor text class（案例一：编辑器文本类，PDF pp. 65–66）**：再次剖析 GUI 文本编辑器的文本管理类，对比“行级接口”（实现简单但把拆行/拼行复杂度推给上层 UI）与“字符级接口”（内部实现更复杂但把拆行/拼行封装在下层，使系统整体更简单）。
- **8.2 Example: configuration parameters（案例二：配置参数，PDF pp. 66–67）**：深入批判现代软件泛滥的配置参数现象（把复杂度**向上推**的典型反例）。先公允承认配置参数在底层不知晓领域优先级时的合理用途，随即指出它常常只是逃避解决核心问题的借口；以网络协议“丢包重试间隔”为例，展示如何在协议内部动态测量成功请求响应时间来自动计算重试间隔（既省去配置，又能随运行环境自适应）；最后给出导出配置参数前的决策问题与默认计算准则。
- **8.3 Taking it too far（矫枉过正的边界，PDF pp. 67–68）**：纠偏防极端——显然不能把整个应用的全部功能都塞进一个底层类。明确列出判断“是否应该向下拉”的三项必要条件（相关、能带来多处简化、能简化自身接口），并用第 6 章“在文本类里实现退格键（backspace）UI 逻辑”作反例，说明把无关上层知识硬塞进下层不是深度封装，而是**信息泄漏（information leakage）**。
- **8.4 Conclusion（小结，PDF p. 68）**：一句话点题——开发模块时，要主动寻找自己多承担一点麻烦、替使用者减少麻烦的机会。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **核心心法：让开发者受苦，而非用户受苦；接口简单重于实现简单** `[PDF p. 65]`
   - 原话 1：*"Most modules have more users than developers, so it is better for the developers to suffer than the users."*
   - 原话 2：*"it is more important for a module to have a simple interface than a simple implementation."*
   - 阐释：如果一份复杂度不可避免且与模块自身职责相关，就应由少数模块开发者在内部一次性消化，而非分散给所有调用者和用户反复承受。

2. **向上推诿复杂度的两大常见偷懒模式** `[PDF p. 65]`
   - **遇事就抛异常**：不知道怎么处理某种情况时，最省事的做法是抛异常让调用方处理，导致**每一个调用方**都必须编写异常处理代码。
   - **遇事就加配置参数**：不确定该采用什么策略时，暴露几个配置参数交给系统管理员，导致**每一套部署环境里的每一位管理员**都得学习怎么调参。
   - 恶果：短期减轻了开发者负担，却在全球范围内**放大了复杂度**（*"amplify complexity, so that many people must deal with a problem, rather than just one person"*）。

3. **封装内部实现复杂性可换取整体系统更简单** `[PDF pp. 65–66]`
   - 以文本类从“行级接口”改为“字符级接口”为例：虽然文本类内部（因按行存储）实现变复杂了，但因上层 UI 不再四处手写拆行与拼行，**系统总复杂度显著下降**（*"encapsulates the complexity of splitting and merging within the text class, which reduces the overall complexity of the system"*）。

4. **配置参数本质上是“将复杂度向上推”与“未完成的解法”** `[PDF pp. 66–67]`
   - 合理例外：当底层基础设施确实无法获知领域特征、而用户明确掌握领域需求时（如标明哪些请求时间敏感、应享更高优先级），配置参数能在更广域的负载下取得更好性能 `[PDF p. 66]`。
   - 多数情形的弊病：配置参数常沦为回避难题的借口；用户或管理员往往根本无力确定正确取值；且很多参数本可通过下层多写一点代码**自动算出来** `[PDF pp. 66–67]`。
   - 动态自动计算的额外红利：自动测算能随运行条件变化而实时自适应；静态配置参数则极易过时失效（*"configuration parameters can easily become out of date"*） `[PDF p. 67]`。
   - 核心判断问句：`“will users (or higher-level modules) be able to determine a better value than we can determine here?”`（用户或上层模块真的能比我们在这里定出更好的值吗？） `[PDF p. 67]`。
   - 兜底原则：尽量避免配置参数；即便非建不可，也要尽可能自动计算合理默认值，使用户仅在例外情况下才需手动指定 `[PDF p. 67]`。
   - 警示原话：*"Ideally, each module should solve a problem completely; configuration parameters result in an incomplete solution, which adds to system complexity."*（理想情况下，每个模块都应完整解决一个问题；配置参数意味着不完整的解决方案，只会增加系统复杂度） `[PDF p. 67]`。

5. **“向下拉复杂度”的三项严格约束（防止走极端）** `[PDF p. 67]`
   - 原话：*"Pulling complexity down makes the most sense if (a) the complexity being pulled down is closely related to the class’s existing functionality, (b) pulling the complexity down will result in many simplifications elsewhere in the application, and (c) pulling the complexity down simplifies the class’s interface. Remember that the goal is to minimize overall system complexity."*
   - 必须同时衡量三点：
     - **(a) 相关性**：被下移的复杂度与该类既有职责紧密相关；
     - **(b) 全局收益**：下移后能在应用的其他多处带来简化；
     - **(c) 接口更简**：下移后能让该类自身的接口变得更简单。

6. **过度向下拉的反面恶果：信息泄漏（Information leakage）** `[PDF pp. 67–68]`
   - 若将与底层核心职能无关的上层知识（如 UI 退格键语义）硬塞进底层模块，既无法显著简化上层代码，又污染了底层职责，本质上只是制造了**信息泄漏**（*"In this case, pulling complexity down just resulted in information leakage."*）。

7. **终极收束** `[PDF p. 68]`
   - 原话：*"When developing a module, look for opportunities to take a little bit of extra suffering upon yourself in order to reduce the suffering of your users."*

---

### 3. 书里给的具体做法、步骤与案例

#### （1）文本编辑器文本类：行级接口 vs 字符级接口 `[PDF pp. 65–66]`
- **任务**：将磁盘文件读入内存、支持查询/修改内存副本、写回磁盘。
- **反例（复杂度上推）**：提供按整行读取/插入/删除的接口。文本类自身实现很轻松，但 UI 层的按键输入（行内插字）和选区复制/删除（跨多行截取）几乎从不按整行发生，逼得上层 UI 代码自行处理拆行与合行。
- **正例（复杂度下拉）**：改为字符区间级接口（参见 Ch. 6.3），允许在任意位置插入/删除任意文本范围；文本类内部尽管仍用行集合存储、必须自己完成拆行与合并，却彻底解放了上层 UI。

#### （2）网络传输协议丢包重试间隔：静态配置 vs 动态自适应测算 `[PDF pp. 66–67]`
- **问题**：请求发出后超时未收到响应需要重发，重试间隔（retry interval）如何确定？
- **反例（向上推复杂度）**：把重试间隔做成配置参数交给用户/管理员填写。用户既难猜准合理值，网络环境变化后静态配置还会过时。
- **正例（向下拉复杂度）**：传输协议内部持续测量**成功请求的实际响应时间**，取其某个倍数作为重试间隔。既免除了用户调参的痛苦，又能随网络负载与环境变化动态自适应。
- **导出配置参数前的标准三步法**：
  1. 自问：“用户/上层模块能否比本模块内部定出更好的值？”——不能则直接删掉该参数、改为内部计算；
  2. 若确有领域定制必要（如请求优先级），在模块内部自动给出合理默认值；
  3. 仅让用户在特殊例外场景下覆盖默认值，绝不逼迫每个普通用户都必须先配参才能跑通。

#### （3）反例警告：在文本类中实现 Backspace 退格键 `[PDF pp. 67–68]`
- **做法**：部分学生在文本类中直接提供实现“退格键行为”的方法，自以为是在“把复杂度向下拉”。
- **为何失败**：用 8.3 节三标准检验——退格键属于 UI 交互知识而非文本存储核心职能（违背 a）；对上层 UI 简化极其有限（违背 b）；反而使文本类接口多出 UI 耦合方法（违背 c）。最终结果是**信息泄漏**，增加了整体系统复杂度。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **将模拟分层性能与防死链复杂度向下拉进规则引擎，而不是暴露给上层或放任未接通**：
   - 项目现实痛点：`feat/s2-n1` 推进白石镇 + 5 村 754 人曾耗 10.5 秒/天，且第 6 天全城渴死（60+ 种食饮缺 `material` 且推进循环未接入 `server-plugin/rules/sim/sim-tiers.mjs`）。
   - 按第 8 章思路：调用方（前端、玩家、E2E 测试）只应发起干净的推进/行动意图（如 `world.act`），**分层模拟调度（个体/规则/统计三层无缝切换与性能兜底）**应由模拟调度层内部完整消化，而不是要求调用者手动切档位或面对 `simDegrade` 未建的半成品状态；同时，规则表与实体数据加载/默认属性补齐（如基础饮食物料的默认补全或缺失即在启动/烘焙时一步兜住，而非跑 6 天把全城渴死）也应下沉到规则层/烘焙层完整解决，而非让玩家和上层承受“不完整解决方案”。
2. **用“完整解决问题、不轻易抛半成品异常/桩”治理玩家体验与 AI 协作**：
   - 本项目北极星要求“玩家想到的事，只要世界规则允许就能做；做不到时给世界内原因，不说‘不支持’”，但当前 `world/actions/core.json` 长期只有极少动作，并残留 `E-ACT-WRITER-NOT-READY` 等工程内部桩错误。这正是第 8 章批评的“遇事抛异常、把未解决的问题甩给上层/用户”的翻版。
   - 面对动作结算与原语执行，应由规则层提供完整、可组合的通用原语闭环（注意严守**不准硬编码红线**：是补全通用规则原语，而非为某一具体食物/意图写特例动作），让调用层（`client/` 与可选 LLM 叙述层）拿到的是清晰、有世界内因果的结果，而非满屏内部错误码。
3. **精简 `tools/accept/`、派活文档与冗余配置项（只删不加）**：
   - 书中 8.2 节批判“动辄上百个配置参数、让每个人都要学习调参”，这不仅对应代码里的配置项，也精准映射了本项目治理层曾膨胀到 6.2 万行、`docs/审查/现行有效裁定.json` 126 条、多份规矩互抄打架的困境——本质上是把流程复杂度**向上推给了每一个干活的 AI 会话与开发者**。顺着正在进行的 `SLIM-1B`（不干预它，后续工作只删和修），应当继续做减法，让底层构建、测试入口与真实游玩脚本“开箱即跑、自带合理默认”，把折腾环境与找规矩的苦向下收敛掉。

#### 可复用
1. **8.3 节“三标准”可直接作为 L0 / 规则层 / 表现层的代码归属标尺**：
   - 每当不确定一段逻辑该放进 `server-plugin/kernel/`、`server-plugin/rules/`、`client/` 还是可选 LLM 层时，套用 8.3 节三问：
     - (a) 它是否与该层既有核心职责紧密相关？
     - (b) 下移后能否让多处上层代码/测试大幅简化？
     - (c) 下移后能否让该层自身接口更简单？
   - **正面复用示例**：把“地点归属哪个模拟单元”的树遍历与回退逻辑封装在 `sim-tiers.mjs#unitAlong` 里供烘焙层与运行期共用，满足全部三条；把意图校验、缺省行动者解析、前置条件检查收束在 `rules/act/resolve.mjs#resolveIntent` 内部，让 `menu-entry.mjs` 与 `client/` 只需提交极简意图载荷，满足全部三条。
2. **8.2 节“自动计算默认值”原则可用于仿真与运行参数**：
   - 对非世界观设定类的纯工程/性能参数（例如批处理粒度、缓存容量、模拟降级触发阈值、测试超时等），优先在引擎内部依据实体规模或帧耗时动态自适应计算，或内置合理默认值，不向 `world/` 或调用方暴露多余调参项。

#### 不适用/需警惕及理由
1. **严禁把 8.2 节“反对配置参数”误套到 `world/` 数据表（严守亮圳不准硬编码红线）**：
   - **极关键的区分**：Ousterhout 反对的是**底层技术/基础设施策略推诿给运维的配置参数**（如重试间隔、缓存大小）；而《无限原野》把世界本体、物品属性、动作定义、数值规则放进 `world/ontology/`、`world/actions/`、`world/rules/` 的 JSON 数据表，是**数据驱动与不准硬编码红线**的根基！
   - 绝对不可借“减少配置参数、把复杂度下拉到代码”为由，把地名、物品数值、修仙规则或某项意图逻辑硬编码写死在 `.mjs` 里。正确做法是：**世界知识与领域数值坚定放 `world/` 数据表；纯技术机制与算法参数尽量内部自算不外露**。
2. **警惕 8.3 节的“过度向下拉导致信息泄漏”——严守 `kernel/` ≤15 文件无领域语义边界**：
   - 正如不能把 UI 退格键塞进 `Text` 类，也绝不可为了省几行调用代码，把领域概念（如人、地点、金钱、修为、食饮）或前端 UI 面板结构向下拉进 `server-plugin/kernel/`；同样，也不能把 LLM 提示词/叙事文风向下拉进规则结算层（`rules/`），违背“不开 AI 也能完整游玩、叙述在结算后”的产品北极星。
3. **涉及世界模拟策略取舍的参数，需标明「产品拍板」**：
   - 像 `world/rules/tables/sim-tiers.json` 中的 `unitAdminLevel`、`individualMaxHops`、`ruleMaxHops`、`ruleSharedAncestorLevel` 这类参数，既影响性能又直接决定“玩家视野外多远范围内的 NPC 保持个体级鲜活演化”（关乎百万级全规模与白石镇 754 人体验的平衡）。哪些交由引擎按算力自动降级、哪些作为世界观模拟精度红线固定下来，属于游戏体验权衡，必须由**「产品拍板」**，不能由底层模块擅自写死或悄悄降级。

---

<!-- unit:u04 pages:69-83 -->

## 第 9 章：合在一起更好，还是分开更好？（Better Together Or Better Apart?｜PDF pp. 69–83）

> **文本完整性与勘误说明**：本单元覆盖 PDF 第 69–83 页（全章完整，含 9.0 引言与 9.1–9.9 共九个小节；文本仅含 PDF 页码，未印书内页码，故下文统一标注 `[PDF p.XX]`）。文本提取存在以下四处客观现象，均如实记录、绝不脑补：
> 1. **Figure 9.1（PDF p.73）、Figure 9.2（PDF p.74）的代码清单正文与 Figure 9.3（PDF p.81）的示意图**在原 PDF 中为图形/版式块，文本抽取中仅保留了图注，未抽出代码行与图形内容；
> 2. **PDF p.79 原书笔误**：描述撤销分组时原文写作 `Each call to History.redo walks backwards through the history list, undoing actions until it reaches the next fence.`，依上下文（向后遍历历史列表并执行撤销）显然应为 `History.undo`；
> 3. **PDF p.81 原书图注笔误**：Figure 9.3 图注出现重复词 `either by by extracting`；
> 4. **PDF p.82 底部 OCR/排版截断**：`9.9 Conclusion` 下方出现残缺碎行 `Th d i i t lit j i d l h ld b b d l it Pi k th`，系下一页首行的半截残影，完整结论句完整印在 PDF p.83。

---

### 1. 本章具体在讲什么

本章正面回答软件设计中最根本的架构抉择之一：**给定两段功能，应当把它们合在一起实现在同一个地方，还是拆开分别实现？** 这个问题贯穿系统的所有层级——函数、方法、类乃至服务（例如：流式文件 I/O 类要不要内置缓冲？HTTP 请求解析该写在一个方法里还是拆成多个方法/类？`[PDF p.69]`）。

全章的完整脉络如下：

1. **引言：拆分的隐性成本与“相关度”判据（PDF pp. 69–70）**
   - 打破“模块拆得越小越简单”的直觉误区，系统列举**拆分（subdividing）本身会凭空制造的四类额外复杂度**（组件与接口增多、管理代码增多、空间分离导致难以全局理解、代码重复）。
   - 提出总纲：密切相关的代码合在一起收益最大，不相关的代码分开更好；并给出判断两段代码是否相关的**四个核心信号**（共享信息、双向共同使用、概念重叠、互相依赖理解）。
2. **四条合与分的具体设计准则（9.1–9.4，PDF pp. 70–74）**
   - **9.1 共享信息则合并**：当两处代码依赖同一份格式或内部知识时，合并以消除信息泄漏（以 HTTP 读取与解析为例）。
   - **9.2 能简化接口则合并**：当合并能消掉中间传递接口，或把常见能力变成默认自动行为（如 Java 文件流+缓冲流）时，合并更优。
   - **9.3 为消除重复而合并/收拢**：区分“提炼公共方法”与“重构控制流使清理代码只在单点出现（含 `goto` 跳出嵌套的审慎用法）”两种去重路径，并亮出 **Red Flag: Repetition**。
   - **9.4 分离通用代码与专用代码**：通用机制只做这一件事，不含特定用途的特例代码，也不混入其他通用机制；遵循“下层通用、上层专用”的分层方向，将专用代码往上拉，并亮出 **Red Flag: Special-General Mixture**（排版落在 PDF p.75）。
3. **三个正反工程实例剖析（9.5–9.7，PDF pp. 74–80）**
   - 作者预告其中两例应拆（9.5、9.7），一例应合（9.6）：
   - **9.5 文本编辑器的插入光标与选区（应拆）**：强行合并成一个复合对象反而使上层接口与内部实现都更别扭；拆开并下沉出更通用的 `Position` 类后全面简化。
   - **9.6 独立的错误日志类（应合）**：学生项目把单行日志抽进 `NetworkErrorLogger` 静态类，制造了一堆单调用点浅方法和反复翻跳；直接合并回错误检测现场更好。
   - **9.7 文本编辑器的多级撤销/重做机制（应拆，且揭示“跨机制混放”的精妙边界）**：把全部 undo/redo 塞进文本类造成严重信息泄漏与双向回调；抽出独立的通用 `History` 类后形成“通用历史机制 / 具体动作实现 / 分组策略（fence）”三层清晰解耦；最后用重要 `Note` 澄清：同一机制的通用与专用应分离，但**机制 A 的专用代码可以合理放进机制 B 的通用模块中**（如文本撤销动作放进文本类）。
4. **方法/函数层级的拆与合（9.8，PDF pp. 80–82）**
   - 反驳“超过 20 行就必须拆分方法”的教条，指出开发者普遍**过度拆分方法**，而拥有简单签名、清晰易读的数百行长方法本质上是**深方法（deep）**，完全可取。
   - 借助 Figure 9.3 区分仅有的两种合理拆法（抽离可独立理解的子任务 vs 拆成调用方通常只需调其一的两个独立方法）以及应避免的浅方法误区，列出五种适合合并方法的情形，并亮出 **Red Flag: Conjoined Methods**。
5. **结语（9.9，PDF pp. 82–83）**
   - 回归唯一准绳：拆还是合全看整体复杂度，选择能带来**最佳信息隐藏、最少依赖、最深接口**的结构。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **拆合决策的终极目标** `[PDF p.69]`
   - 核心原则：决定合并还是分离时，目标是**降低系统整体复杂度并提升模块化程度**（*"When deciding whether to combine or separate, the goal is to reduce the complexity of the system as a whole and improve its modularity."*）。
   - 反直觉洞见：直觉以为把系统切成大量小组件最简单，但**拆分动作本身会引入原先不存在的复杂度**（*"the act of subdividing creates additional complexity that was not present before subdivision"*）。

2. **拆分带来的四类额外复杂度** `[PDF pp.69–70]`
   - **组件数与接口膨胀**：组件越多，越难记住全局、越难找到目标组件；拆分通常增加接口，而**每一个新接口都会增加复杂度**（*"every new interface adds complexity"*）`[PDF p.69]`。
   - **额外的管理代码**：原本操作单一对象的代码，拆分后往往要编写额外代码来协调多个对象 `[PDF p.69]`。
   - **物理分离（Separation）带来的认知割裂**：代码分散到不同类/不同文件后，开发者无法同时看见，甚至不知道另一部分的存在。**若组件真正独立，分离是好事**（可专注单处不被打扰）；**若组件间存在依赖，分离就是坏事**（开发者被迫来回翻跳，甚至因漏看依赖而埋下 bug）`[PDF pp.69–70]`。
   - **代码重复（Duplication）**：原本只写一份的逻辑，拆开后可能要在多个子组件里各写一份 `[PDF p.70]`。

3. **判断两段代码“密切相关”的四个信号（附单向依赖反例）** `[PDF p.70]`
   - **共享信息（They share information）**：例如都依赖同一种文档语法。
   - **被一起使用（They are used together）**：用其一者很可能也用其二。**关键限定：仅当这种共现关系是双向（bidirectional）时才具说服力**（*"This form of relationship is only compelling if it is bidirectional."*）。
     - **反例**：磁盘块缓存（disk block cache）几乎总是要用到哈希表（hash table），但哈希表在大量与块缓存无关的场景中被使用——属于单向关系，因此两者必须保持分离。
   - **概念重叠（They overlap conceptually）**：存在一个简单的高层范畴能自然囊括二者（如子串搜索与大小写转换都属于字符串操作；流量控制与可靠投递都属于网络通信）。
   - **无法独立理解（It is hard to understand one of the pieces of code without looking at the other）**。

4. **原则 9.1：共享信息则合并（Bring together if information is shared）** `[PDF pp.70–71]`
   - 若拆分导致多个模块都必须掌握同一份协议/格式/内部知识，就把它们合到一处以消除信息泄漏、缩短并简化代码。

5. **原则 9.2：能简化接口则合并（Bring together if it will simplify the interface）** `[PDF p.71]`
   - 当原始模块各自只完成问题的“半截”时，合并往往能彻底省去彼此间传递中间结果的接口。
   - 合并还能把常用功能变成**自动默认行为**，让绝大多数用户根本不必知道它的存在（仅在需要覆盖或关闭默认行为时才暴露进阶方法）。

6. **原则 9.3：合并以消除重复（Bring together to eliminate duplication）** `[PDF pp.71–74]`
   - **方法一（抽取公共方法）的边界条件**：仅当重复片段**较长**且替换后的新方法拥有**简单签名**时最有效；若重复片段只有 1–2 行，或与局部环境耦合复杂（需访问大量局部变量、被迫传一大堆按引用传递的参数），抽方法反而得不偿失 `[PDF pp.71–72]`。
   - **方法二（控制流收口）与 `goto` 的务实立场**：通过重构让重复的清理/日志片段只在函数末尾执行一次。作者明确表态：*"Goto statements are generally considered a bad idea, and they can result in indecipherable code if used indiscriminately, but they are useful in situations like this where they are used to escape from nested code."*（`goto` 滥用会导致代码不可读，但在从嵌套逻辑中跳出并统一做错误收尾这类场景下是有用的）`[PDF p.72]`。

7. **红旗一：重复代码（Red Flag: Repetition）** `[PDF p.72]`（版面排在 9.4 首段之后，内容呼应 9.3）
   - 原话：*"If the same piece of code (or code that is almost the same) appears over and over again, that’s a red flag that you haven’t found the right abstractions."*
   - 阐释：同一段（或几乎相同的）代码反复出现，说明尚未找到正确的抽象。

8. **原则 9.4：分离通用代码与专用代码（Separate general-purpose and special-purpose code）** `[PDF pp.72, 74]`
   - 单一通用机制原则：含通用机制的模块**应当只提供那一个通用机制**，既不掺入面向特定场景的特化代码，也不混塞另一个无关的通用机制（*"it should provide just that one general-purpose mechanism. It should not include code that specializes the mechanism for a particular use, nor should it contain other general-purpose mechanisms."*）`[PDF p.72]`。
   - **分层拉升方向**：系统越往下层越通用，越往上层越专用（顶层完全特定于该应用）。分离方法是**把专用代码向上拉到更高层**（*"pull the special-purpose code upwards, into the higher layers, leaving the lower layers general-purpose"*）；遇到同一抽象混写通用与专用功能的类，可拆成底层通用类 + 叠在其上的专用类 `[PDF p.74]`。

9. **红旗二：通用与专用混杂（Red Flag: Special-General Mixture）** `[PDF p.75]`（版面排在 9.5 中间，内容呼应 9.4）
   - 原话：*"This red flag occurs when a general-purpose mechanism also contains code specialized for a particular use of that mechanism. This makes the mechanism more complicated and creates information leakage between the mechanism and the particular use case: future modifications to the use case are likely to require changes to the underlying mechanism as well."*
   - 阐释：通用机制夹带特定用例的专用代码，既抬高机制自身复杂度，又在机制与用例间制造信息泄漏，日后改业务用例时将被迫连带修改底层机制。

10. **“通用与专用分离”的关键限定（跨机制例外）** `[PDF pp.79–80]`
    - 原文 `Note` 指出：通用与专用分离指的是**针对同一个机制**（如通用撤销核心 vs 文本专用撤销逻辑）；但把**机制 A 的专用代码**与**机制 B 的通用代码**合在一起往往非常合理（例如文本类本身是通用文本管理机制，但包含只针对文本修改的专用撤销动作类，因为它们与文本内部操作紧密相关）。

11. **方法拆分反教条与“深方法”观（9.8）** `[PDF pp.80–82]`
    - 反对按行数硬切：*"However, length by itself is rarely a good reason for splitting up a method. In general, developers tend to break up methods too much."*（长度本身极少是拆方法的好理由；总体而言开发者把方法拆得太碎了）`[PDF p.80]`。
    - 为长方法正名：*"Methods containing hundreds of lines of code are fine if they have a simple signature and are easy to read. These methods are deep (lots of functionality, simple interface), which is good."*（只要签名简单、易读，几百行的方法完全没问题——它们功能丰厚而接口简洁，属于好的深方法）`[PDF p.80]`。
    - 方法设计四准则：**提供干净简单的抽象；每个方法只做一件事并做完整（*"Each method should do one thing and do it completely."*）；接口简洁、心智负担小；深（接口远简于实现）** `[PDF p.81]`。
    - 拆分唯一合法前提：只有在能让**整体系统更简单、抽象更干净**时才拆 `[PDF pp.80–81]`。

12. **红旗三：连体方法（Red Flag: Conjoined Methods）** `[PDF p.82]`
    - 原话：*"It should be possible to understand each method independently. If you can’t understand the implementation of one method without also understanding the implementation of another, that’s a red flag. This red flag can occur in other contexts as well: if two pieces of code are physically separated, but each can only be understood by looking at the other, that is a red flag."*
    - 阐释：每个方法都应能被独立理解；如果看不懂 A 的实现就必须同时看 B 的实现（更广义地，任何物理分离但必须互看才能懂的两段代码），就是过度拆分的危险信号。

13. **全章总括结论（9.9）** `[PDF p.83]`
    - 原话：*"The decision to split or join modules should be based on complexity. Pick the structure that results in the best information hiding, the fewest dependencies, and the deepest interfaces."*
    - 阐释：拆合一切以复杂度为准绳，选**信息隐藏最好、依赖最少、接口最深**的结构。

---

### 3. 书里给的具体做法、步骤与案例

#### 案例与做法 1：HTTP 服务器请求的读取与解析（共享信息 & 简化接口 → 合并）`[PDF pp.70–71]`
- **反例（过度拆分）**：延续第 5.4 节项目。最初用两个不同类中的两个方法：方法 1 从网络 socket 读取请求文本放进字符串对象，方法 2 解析该字符串提取各字段。结果方法 1 虽然只想“读”，却不解析请求头（找总长度字段）就根本不知道请求在哪结束，导致两个类都塞满 HTTP 格式知识，还多出传递请求字符串的中间接口。
- **正例（合并）**：将读取与解析合到同一个类中同步完成——消除重复的协议知识与中间传递接口，代码更短更简单。

#### 案例与做法 2：Java I/O 的 `FileInputStream` 与 `BufferedInputStream`（简化接口 & 默认内置 → 合并）`[PDF p.71]`
- **现状痛点**：Java I/O 将文件流与缓冲流拆成两个类，调用方必须知晓并手动套娃组合。
- **改进做法**：将二者合并并**默认开启缓冲**，绝大多数用户从此无需知道“缓冲”概念；仅提供可选方法给少数高级用户禁用或替换默认缓冲机制。

#### 案例与做法 3：网络收包长度校验的重复日志清理（控制流收口 → 单点去重）`[PDF pp.72–74]`
- **反例（Figure 9.1，PDF p.73 图注）**：处理多种不同类型的网络数据包，每种包若长度不足都各自写一段重复的 `LOG` 语句（注：PDF 原图代码行未抽出，仅见图注说明）。
- **正例（Figure 9.2，PDF p.74 图注）**：重构控制流，将 `LOG`（及错误清理）统一放到方法最末尾，在各个嵌套错误检测点用 `goto` 跳到末尾那唯一一份 `LOG` 语句，消除重复（无需为了短片段硬抽复杂签名的辅助方法）。

#### 案例与做法 4：GUI 编辑器中文本类 vs UI 操作（通用与专用分离 → 拆分拉升）`[PDF p.72]`
- 复盘第 6 章案例：早期设计把“删除选区”这类 UI 专用操作塞进文本类，导致信息泄漏和额外接口；最佳设计是文本类仅提供通用文本操作，UI 专用操作上移到用户界面模块。

#### 案例与做法 5：GUI 编辑器的插入光标与选区（伪相关硬合并的反例 → 拆开并下沉通用原语）`[PDF pp.74–75]`
- **背景**：编辑器既有始终可见的闪烁插入光标，也有可选的高亮选区（用于复制/删除）；有选区时，光标必在选区一端，且拖拽鼠标、键入文本时常一并操作二者。
- **反例（合并为单一对象）**：某团队用单个对象同时管选区和光标，存两个文件位置 + 两个布尔值（哪一端是光标、是否存在选区）。结果：
  1. 对上层零收益：键入文本时上层仍要当两个实体分别调两次（先删选区，再取光标位置插入新文本）；
  2. 实现更复杂：取光标位置还得先判布尔值再挑选区端点。
- **正例（彻底拆开 + 引入通用底层 `Position` 类）**：把选区和光标分开，甚至**不为选区和光标建专用类**，而是引入通用的 `Position` 类（行号 + 行内字符位置）——光标是 1 个 `Position`，选区是 2 个 `Position`，且 `Position` 还能在项目其他多处复用，呼应第 6 章“更底层、更通用接口”的威力。

#### 案例与做法 6：学生项目的 `NetworkErrorLogger` 错误日志类（浅封装与物理分离的反例 → 合并内联）`[PDF pp.75–77]`
- **反例（完整给出 Java 代码）**：调用处捕获 `IOException` 后调用文件末尾的 `private static class NetworkErrorLogger` 中的 `logRpcOpenError(req, dest, e)`（同类还有 `logRpcSendError`、`logRpcReceiveError`）。每个方法体仅 1 行 `logger.log(Level.WARNING, ...)`，却配了大段 `@param` Javadoc 注释，且每个方法全局只在唯一一处被调用。
- **问题诊断**：纯属浅方法；读者看调用点必须翻下去确认日志打了什么，看日志方法又必须翻回去理解调用语境，纯增复杂度零收益。
- **正例（删除类并内联）**：直接删掉 `NetworkErrorLogger` 及其浅方法，把日志语句就地写在捕获异常的现场，阅读更顺畅且消除了多余接口。

#### 案例与做法 7：GUI 编辑器的多级撤销/重做机制（三层架构解耦 → 抽出通用核心）`[PDF pp.77–80]`
- **需求**：多级 undo/redo 不仅覆盖文本变更，还要还原选区、光标与视口滚动位置（如删选区→滚到别处→撤销后需恢复文本、重新选中并滚回可见区）。
- **反例（全部塞进文本类）**：文本类维护撤销列表；UI 改动选区/光标/视口时必须调文本类的额外方法登记；用户按 undo 时，文本类改文本内部状态，并对选区等条目**反向回调 UI**。导致文本类混入通用撤销核心 + 毫无关系的选区/光标专用撤销处理器，双向信息泄漏，每增一种可撤销实体都得改文本类。
- **正例（抽出 `History` 类形成三层解耦）**：
  - 定义通用核心接口（PDF p.78 原代码）：
    ```java
    public class History {
        public interface Action {
            public void redo();
            public void undo();
        }
        History() {...}
        void addAction(Action action) {...}
        void addFence() {...}
        void undo() {...}
        void redo() {...}
    }
    ```
  - **三层各司其职（互不知晓对方细节）** `[PDF p.79]`：
    1. **通用机制层（`History` 类）**：管理动作列表、按“栅栏（fence）”分组并步进执行 `undo`/`redo`，完全不知道具体是什么动作，可跨应用复用；
    2. **具体动作实现层（各领域模块内）**：文本类实现 `UndoableInsert`、`UndoableDelete` 并调 `History.addAction`；UI 模块实现 `UndoableSelection`、`UndoableCursor`；
    3. **分组策略层（高层 UI 代码）**：通过调用 `History.addFence()` 决定哪些原子动作打包成一次用户级撤销（如“恢复文本+重选+复位光标”）。

#### 做法 8：方法拆分与合并的实操决策树（9.8 & Figure 9.3）`[PDF pp.80–82]`
- **不该拆的长方法情形**：
  - 顺序执行五个相对独立的 20 行代码块 → 逐块顺着读即可，搬去五个方法毫无收益；
  - 代码块间存在复杂交互 → 更必须留在一处让读者一眼看全，拆散只会导致来回翻跳。
- **仅有的两种合理拆法（对应 Figure 9.3）**：
  1. **首选：抽离独立子任务为子方法 [Figure 9.3(b)]**——父方法接口不变、内部调用子方法。**检验标准（缺一不可）**：(a) 读子方法无需知道父方法的任何事；(b) 读父方法无需理解子方法的内部实现。子方法通常相对通用、可被其他方法复用。若拆完后需在父子间反复翻跳，即触发 **Conjoined Methods** 红旗，应撤销拆分。
  2. **慎用：拆为两个对调用方可见的平级方法 [Figure 9.3(c)]**——仅当原方法试图做多件不相关的事导致**接口过于复杂**时适用。**检验标准**：每个新方法接口都比原来更简单；**大多数调用方只需调用其中之一**（而非两个都调、还来回传状态）；新方法更聚焦、更通用。否则极易退化成一地浅方法 **[Figure 9.3(d)]**。
- **五种适合“合并方法”的具体触发条件** `[PDF p.82]`：
  1. 用一个深方法替换两个浅方法；
  2. 消除代码重复；
  3. 消除原方法之间的依赖，或消除它们之间传递的中间数据结构；
  4. 获得更好的封装（把原本散落多处的知识隔离到单一位置）；
  5. 简化对外接口（呼应 9.2）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 一、可借鉴

1. **用「拆分的四类隐性成本 + 连体方法红旗」诊治 `server-plugin/rules/`（64 文件）碎片化与 AI 换班上下文丢失**
   - 项目现实痛点：`server-plugin/rules/` 已铺到 64 个文件、存在大量 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩，且采用“多工作树 + 多模型（Sonnet/DeepSeek 写码、Opus/Gemini 审卡）高频换班”开发。
   - 本章 9.0/9.6/9.8 揭示的“物理分离（Separation）”与“连体方法（Conjoined Methods）”在多 AI 协作中破坏力会被成倍放大：把强依赖的同一段结算/解析逻辑切成跨多个文件的单调用点薄封装（类似 `NetworkErrorLogger`），不仅没有降低复杂度，反而迫使接班 AI 在有限上下文中四处翻找，极易漏看依赖、改坏不变量或写出凑数假绿测试。
   - **可借鉴动作（只删和修）**：在后续清理孤岛导出和打通竖切片时，不按行数机械拆分；凡共享同一份状态/数据格式、仅单处调用或必须互看才能懂的薄封装，直接合并内联为职责完整、签名简洁的深模块/深函数。

2. **用「9.4 通用与专用分离」+「9.7 跨机制边界」从设计原理层面落实「不准硬编码」永久红线**
   - 亮圳永久红线“不得为某个意图单独写登记动作、特例分支、或只在一种情况下成立的规则”，与本章 **Red Flag: Special-General Mixture（PDF p.75）** 本质完全同构。
   - 借鉴 9.4“下层通用、上层专用，把专用代码往上拉”的分层准则：
     - `server-plugin/kernel/`（硬上限 ≤15 文件）只保留纯粹无领域语义的通用机制（存储、事务、维度、句柄、表达式求值、调度、存档）；
     - `server-plugin/rules/`（`body/`、`economy/`、`travel/`、`place/` 等）提供各自领域的通用结算原语；
     - 具体种类、数值、配方、意图组合全放进 `world/` 数据表（`world/actions/core.json`、`world/ontology/dimensions/*.json`、`world/rules/`）。
   - 同时借鉴 9.7 末尾 `Note`（PDF pp.79–80）：允许“机制 A 的专用适配放在机制 B 的通用模块中”——例如各领域模块（如 `rules/economy/ledger.mjs`、`rules/body/body.mjs`）内部编写对接内核事务或事件记录的领域适配代码，而不是把财务/生理特例塞进 `server-plugin/kernel/`。

3. **用「9.2 合并简化接口 + 默认行为自动生效」防范 `sim-tiers.mjs` 这类关键链路漏接事故**
   - 项目现实教训：`feat/s2-n1` 推进 754 人曾慢至 10.5s/天且第 6 天全城渴死，核心原因之一就是推进循环未自动接通 `rules/sim/sim-tiers.mjs` 与食饮材质完备性。
   - 借鉴 9.2 的 `FileInputStream + BufferedInputStream` 思路：对于推进世界时间时几乎所有正常场景都必须协同运作的机制（如 `time_env/` 时间步进与 `sim/sim-tiers.mjs` 分层模拟调度），若拆成要调用方手动按序拼装的两个平级入口，极易漏接；应合并到统一的世界推进深入口中**默认启用分层模拟**，仅保留可选配置供特定测试或调试模式覆写/关闭。

4. **用「9.5 `Position` 案例」审视领域值对象：避免伪相关实体强行合体**
   - 在 `rules/travel/`（`position.mjs`、`circle.mjs`）、`rules/place/`（`grid-geom.mjs`、`zone.mjs`）或 `rules/social/`（`holdings.mjs`、`control.mjs`、`outfit.mjs`）中，若两个概念表面常一起变化、但上层规则仍需分别读取和修改（如“当前位置”与“所属区域/行动目标”，或“持有物”与“穿戴状态”），强行揉进带一堆布尔标志位的合体对象只会同时劣化接口与实现；应如 9.5 那样保持概念分离，并提炼更底层、可复用的通用原语（坐标/句柄/维度值）。

#### 二、可复用

1. **直接复用 9.7 的「`History` / `Action` / `Fence` 三层解耦模式」于引擎事务、因果事件组与重放边界**
   - 项目核心不变量是「后果真实、可追溯：钱物守恒（双分录账本），因果有来源事件，确定性重放（`saveDigest` 逐字节一致）」。
   - 在 `server-plugin/kernel/transaction.mjs`、`rules/economy/ledger.mjs` 与 `rules/act/` 的联动中，可直接复用 9.7 的三层分工：
     - **通用机制层（`kernel/transaction.mjs` / 因果日志内核）**：只管理原子变更序列、统一提交/失败回滚和原子分组边界（对应 `Fence`），完全不感知具体游戏业务；
     - **领域变更项层（各 `rules/` 模块内）**：账本分录、身体状态变更、位置移动等各自实现统一的变更/回滚契约，留在各自领域模块中；
     - **分组策略层（`rules/act/` 驱动 `world/actions/`）**：决定一次玩家/NPC 动作把哪些原子变更划入同一个原子边界（`Fence`），保证“要么整体生效并记录同一来源事件，要么整体回滚不破坏守恒”。
   - （注：该模式复用的是**底层原子事务与因果分组机制**；至于是否向玩家暴露“多步悔棋/撤销”玩法功能，涉及核心体验与存档规则，属 **【产品拍板】**。）

2. **直接复用 9.3「去重二选一原则」与 9.8「拆合检查清单」作为日常删改代码的操作手册**
   - **去重操作（9.3）**：在重构 `server-plugin/rules/` 与脆弱单测 `tests/` 时，仅当重复逻辑较长且参数签名简洁时提炼公共原语；对 1–2 行短逻辑或牵扯大量局部变量的校验/收尾，直接收口到函数单点出口，不制造“传六七个参数的 3 行薄函数”。
   - **方法拆合操作（9.8）**：审 diff 或改写旧代码时，只按两问判断拆分是否合法——抽子函数（9.3b）是否双方可独立理解？拆平级函数（9.3c）是否让大多数调用方只需调其一？若都不满足，直接合并删除冗余中间函数。

#### 三、不适用/需警惕及理由

1. **严禁把本章三个 Red Flag 变成新门禁或静态检测器（严守「只许删和修，不新增门禁或审查层」红线）**
   - 理由：`Repetition`、`Special-General Mixture`、`Conjoined Methods` 都是高度依赖上下文语义的设计判断。项目已有惨痛教训：本体仅约 1.4 万行，治理/验收工具一度高达 6.2 万行（`tools/accept/` 5.9 万行、`docs/审查/现行有效裁定.json` 126 条），静态门禁反而催生靠豁免文件绕过的形式主义。因此**绝不能**在 `tools/accept/detectors/` 新增重复代码/连体方法/混杂度扫描器，也不新增审查规则或干预正在跑的 `SLIM-1B` 瘦身；只把这三条红旗当作人工/AI 写码与删浅改错时的心智标尺。

2. **警惕把 9.8「长方法不一定是坏事」误用成“往大函数里堆特例分支”，触碰「不准硬编码」红线**
   - 理由：Ousterhout 允许几百行深方法的前提是**只做一件事且做完整、接口极简、无特例混杂**。在《无限原野》中，绝不能以“避免过度拆分”为由，把不同商品、不同建筑、不同玩家意图的特例 `if/else` 揉进一个超长的 `act` 执行函数——那不是深模块，而是违反红线的巨型硬编码泥球；领域差异必须留在 `world/` 数据与通用规则原语之中。

3. **9.3 的 `goto` 具体语法不适用于本项目 Node.js/ESM（`.mjs`）代码库**
   - 理由：Figure 9.2 的 `goto` 单点错误清理针对 C/C++ 等语言；JavaScript 不支持 `goto`（仅有受限的带标签 `break`）。在 `server-plugin/` 中应采纳其**思想**（将重复清理/错误收尾集中到单点），但改用 `try/finally`、局部状态收口或统一错误结果返回实现，不要强行模仿晦涩的带标签跳转。

4. **9.2「合并简化接口」严禁用于模糊引擎规则层与 LLM 层的边界，且涉及玩家自由度边界时须【产品拍板】**
   - **架构边界（不可合并）**：按 9.0「只有双向共同使用才适合合并」的反例（磁盘块缓存与哈希表），LLM 理解/叙述层依赖规则引擎，但规则引擎必须**不开 AI 也能完整游玩全部玩法**（单向依赖），因此 LLM 绝不能与 `server-plugin/` 引擎内核或规则结算合并，更不能越过引擎写状态。
   - **产品边界（【产品拍板】）**：在 `server-plugin/index.mjs`（`act` 入口）与 `client/` 前端交互中，哪些复合行为应当像 9.2 那样“默认自动替玩家连带完成”（例如长途移动时自动寻路/自动开门/自动沿途饮水，或交易时自动找零/换算货币），哪些必须保持拆分让玩家自由介入以兑现“世界上最自由的文字 RPG”，不能仅凭接口简洁性单方面决定，需要 **【产品拍板】**。

---

<!-- unit:u05 pages:84-101 -->

> **版本与页码说明**：本精读单元覆盖《*A Philosophy of Software Design* (1st Edition, 2018)》（John Ousterhout）第 10 章与第 11 章，对应原文标记 `PDF pp. 84–101 / 188`。提取原文未含纸书页眉/页脚印刷页码，故全文严格标注精确 PDF 页码（如 `[PDF p.84]`），不编造印刷页码。原文偶有极细微拼写/排版原样（如 `[PDF p.96]` “it rarely make sense”、`[PDF p.98]` 注脚 `Ding Yuan et. al.`），均如实保留信息而不臆改。

---

## Chapter 10: Define Errors Out Of Existence（PDF pp. 84–98）

### 1. 本章具体在讲什么

本章直面软件系统中最棘手的复杂度来源之一——**异常处理（exception handling）**，核心主旨是：**与其绞尽脑汁写更复杂的错误处理代码，不如从根本上减少系统中必须处理异常的位置数量；在许多情况下，只要调整操作的语义定义，让正常行为自然覆盖所有情形，异常条件本身就会被“定义得不复存在”。**

全章按“揭示病根 → 指出滥用 → 给出四大消解技术 → 推广到一般特例 → 划定边界”的清晰脉络展开，共 11 节：
- **10.1 Why exceptions add complexity（PDF pp. 84–87）**：先宽口径界定“异常”（不限于语言 `throw/catch`，包含一切改变正常控制流的特殊返回值），列举异常的 4 类来源；再从控制流中断与状态回滚、恢复引发二次异常、语言语法冗长割裂可读性、极难测试且罕见执行导致潜伏 Bug 四个维度，剖析为何异常处理对系统复杂度的破坏不成比例。
- **10.2 Too many exceptions（PDF pp. 87–88）**：指出程序员过度防御（“报错越多越好”）和遇难就甩锅给调用方（punt）的习惯，以作者自己在 Tcl `unset` 上的设计失误为例，点明异常属于类接口的一部分且会沿调用栈层层污染，进而引出减少异常处理点的 4 种核心技术。
- **10.3 Define errors out of existence（PDF p. 88）**：提出第一种、也是最根本的技术——通过重定义 API 语义把错误条件直接消除，并重访 Tcl `unset` 示范如何改写语义。
- **10.4 Example: file deletion in Windows（PDF pp. 88–89）**：对比 Windows 禁止删除已打开文件与 Unix 延迟释放文件数据（先摘目录项、待所有进程关闭后释放）的语义差异，展示 Unix 如何一举定义掉两类错误。
- **10.5 Example: Java substring method（PDF pp. 89–90）**：以 Java `String.substring` 越界抛 `IndexOutOfBoundsException` 为反例，对比自动裁剪/空切片语义（如 Python 列表切片），并正面驳斥“不抛错会漏抓 Bug”的质疑。
- **10.6 Mask exceptions（PDF pp. 90–91）**：提出第二种技术——**异常掩盖（exception masking）**，即在底层检测并处理异常，使上层无感；用 TCP 丢包重传与颇具争议的 NFS 服务端失联无限重试挂起案例，论证底层掩盖为何能打造更深的模块并践行“复杂度下沉”。
- **10.7 Exception aggregation（PDF pp. 91–95）**：提出第三种技术——**异常聚合（exception aggregation）**，用单处通用处理器收拢大量分散的异常；先借 Web 服务器 `getParameter` 的正反图解（Figure 10.1 vs Figure 10.2）提炼请求级中止异常模式与信息隐藏优势，再对比聚合（向上收拢）与掩盖（向下消化）的方向差异，最后以 RAMCloud 把单对象损坏“升级”为整机崩溃恢复的“错误提升（error promotion）”收束。
- **10.8 Just crash?（PDF pp. 95–96）**：提出第四种技术——对罕见且无法有效恢复的错误直接打印诊断信息并中止程序（crash）；以 C `malloc` 返回 `NULL` 对比 `ckalloc` 包装、C++/Java `new` 的 OOM、磁盘硬错/内部数据不一致为例，并补充高可用副本存储系统等**不能直接崩溃**的例外边界。
- **10.9 Design special cases out of existence（PDF pp. 96–97）**：把“定义掉错误”的思想推广到一切**特殊情况（special cases）**，以第 6 章文本编辑器的选区（selection）状态为例，将“无选区”改为“起止位置相同的空选区”，呼应第 7 章“不同层次、不同抽象”。
- **10.10 Taking it too far（PDF pp. 97–98）**：给出反面警示，以学生团队静默吞掉所有网络异常导致上层无法构建健壮应用为例，划定红线——只有当异常信息对模块外部不重要时才可定义掉或掩盖；重要信息必须暴露。
- **10.11 Conclusion（PDF p. 98）**：总括全章——任何特例都损害可理解性并滋生 Bug，应优先重定义语义消除错误，其次底层掩盖、高层聚合（及对不可恢复罕见错直接崩溃），以此显著压低系统整体复杂度。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **异常是软件复杂度的最严重来源之一，本质解法是减少“需要处理异常的地方”** `[PDF p.84]`
   - 原话：*“Exception handling is one of the worst sources of complexity in software systems.”* / *“The key overall lesson from this chapter is to reduce the number of places where exceptions must be handled”*
   - 阐释：处理特殊条件的代码天生比正常路径代码难写，而开发者常在没想清楚“谁来处理、怎么处理”前就随手定义异常。

2. **广义“异常”定义涵盖一切非正常控制流** `[PDF p.84]`
   - 原话：*“I use the term exception to refer to any uncommon condition that alters the normal flow of control in a program.”*
   - 阐释：不仅指语言正式的 `throw/catch` 机制，也包括返回特殊值（如 `NULL`、错误码）来表示未完成正常行为；所有形式都同样增加复杂度。

3. **代码遭遇异常的 4 类来源** `[PDF pp.84–85]`
   - ① 调用方传入坏参数或错误配置；② 被调方法无法完成请求（如 I/O 失败、资源不可用）；③ 分布式系统中丢包/延迟、节点无响应、对端行为异常；④ 代码检测到自身 Bug、内部状态不一致或未预料到的局面。大型/分布式/容错系统中，异常处理常占总代码量的可观比例。

4. **处理异常的两条路（向前补救 vs 中止回滚）都很复杂，且容易诱发更隐蔽的“二次异常”** `[PDF p.85]`
   - 阐释：向前补救（如重发丢包、从副本恢复损坏数据）可能触发次生异常（延迟包重发变成重复包；副本自己也丢了）；中止上报则必须清理/回滚半初始化或不一致的系统状态，且向上报告本身又制造了新的异常。开发者必须设法在不引入更多异常的前提下终止这场“异常级联（unending cascade of exceptions）”。

5. **语言的异常语法冗长笨拙，天然破坏可读性** `[PDF pp.85–86]`
   - 阐释：大块 `try-catch` 仅样板代码就超过正常逻辑，且难以看出每个异常来自哪一行；若拆成逐行细粒度 `try`，又会打碎正常控制流并导致多处重复处理代码。

6. **异常处理代码极难测试、极少执行，因而往往坏掉且难调试** `[PDF p.87]`
   - 原话（作者最爱的名言之一）：*“code that hasn’t been executed doesn’t work”*（没执行过的代码就是不能工作的）。
   - 实证数据与注脚 `[PDF p.87, p.98]`：引用 Ding Yuan et al.（2014 USENIX OSDI）研究，**超过 90% 的分布式数据密集型系统灾难性故障由错误的错误处理代码引起**（*“more than 90% of catastrophic failures in distributed data-intensive systems were caused by incorrect error handling”*）。

7. **过度防御与“甩锅式抛异常”会让类变浅、接口膨胀** `[PDF pp.87–88]`
   - 原话：*“The exceptions thrown by a class are part of its interface; classes with lots of exceptions have complex interfaces, and they are shallower than classes with fewer exceptions.”*
   - 原话：*“Throwing exceptions is easy; handling them is hard.”*
   - 阐释：把“检测错误”误解成“报错越多越好”，或在遇到棘手情况时借口“把控制权留给调用方”而直接抛异常，结果只是把问题推给同样不知道怎么办的上层；且异常会跨多层调用栈传播，污染更高层的接口。

8. **技术一：Define errors out of existence（把错误定义得不复存在）** `[PDF pp.88–90]`
   - 原话：*“The best way to eliminate exception handling complexity is to define your APIs so that there are no exceptions to handle: define errors out of existence.”*
   - 阐释：微调操作语义（例如从“删除变量”改为“确保变量不再存在”，或把越界子串定义为“返回落在区间内的所有字符”），既简化接口又增强功能，使模块**更深（deeper）**。

9. **对抗“抛错能抓 Bug”质疑的核心信条：减少 Bug 的最佳途径是让软件更简单** `[PDF p.90]`
   - 原话：*“Overall, the best way to reduce bugs is to make software simpler.”*
   - 阐释：多报错的做法或许能抓到少量 Bug，但迫使调用方到处写回避/忽略错误的额外代码，反而增加代码量和新的 Bug（或忘写检查导致运行时崩溃）。简化 API、缩减代码量在总体上更能降 Bug。

10. **技术二：Mask exceptions（底层掩盖异常）= 复杂度下沉** `[PDF pp.90–91]`
    - 原话：*“Exception masking is an example of pulling complexity downward.”*
    - 阐释：在底层检测并吞掉可自行恢复的异常（减少接口中暴露的异常、增加内部实现能力），让上层无需知晓；但并非所有场景都适用。

11. **技术三：Exception aggregation（异常聚合）与单请求中止模式** `[PDF pp.91–95]`
    - 阐释：把多个分散的专用异常处理器收拢为高层的单一通用处理器，且在抛出处生成领域内可读错误消息、在顶层封装协议/响应格式，可获得极佳的封装性与信息隐藏（新增异常只要继承同一基类即可零改动接入）。
    - **请求循环模式** `[PDF p.94]`：连续处理请求的系统应定义“中止当前请求、清理状态、继续下一请求”的请求级异常，在请求循环顶部单处捕获，并与**系统致命异常（fatal to the entire system）**清晰区分。
    - **聚合 vs 掩盖的对称性** `[PDF p.94]`：聚合适合让异常**向上传播多层**后集中处理；掩盖适合在被广泛复用的**底层库方法**里就地处理；两者共同本质都是“把处理器放在能覆盖最多异常的位置”。
    - **错误提升（Error promotion）的适用边界** `[PDF pp.94–95]`：用单一重型通用恢复机制替代多种特化恢复机制可降复杂度、提高恢复路径测试覆盖率，但仅适合**低频错误**，不适合高频错误（如丢一个包就宕机）。

12. **技术四：Just crash?（不可恢复的罕见错误直接崩溃）及其应用边界** `[PDF pp.95–96]`
    - 阐释：对极罕见、无从恢复（或通常意味着程序 Bug）的错误（如 OOM、普通程序的磁盘硬错、内部数据结构不一致），打印清晰诊断信息后立即中止，胜过满代码检查与掩盖根因的二次崩坏；但是否允许崩溃取决于**应用的核心价值**（如副本存储系统绝不能遇 I/O 错就崩）。

13. **推广原则：Design special cases out of existence（把一切特例设计得不复存在）** `[PDF pp.96–97]`
    - 阐释：满是 `if` 的特判代码同样难懂易错。最佳设计是让正常路径自动兼容特例而无需额外分支；用户心智里的特殊状态（如“无选区”）不必在内部显式建状态位（呼应第 7 章“不同层次、不同抽象”）。

14. **边界警告（Taking it too far）：隐藏不重要的，暴露重要的** `[PDF pp.97–98]`
    - 原话：*“Things that are not important should be hidden, and the more of them the better. But when something is important, it must be exposed.”*
    - 阐释：只有当异常信息对模块外部无用（或极少数需要它的调用方另有途径获知）时，才能定义掉或掩盖；若上层依赖该信息才能正确运行（如网络丢消息/对端宕机），强行吞错会导致无法构建可靠系统。

---

### 3. 书里给的具体做法、步骤与案例

1. **Java 反序列化读推文（样板泛滥反例）** `[PDF pp.85–86]`
   - `try-with-resources` 套三层流（`FileInputStream` / `BufferedInputStream` / `ObjectInputStream`）循环读 `tweetsPerFile` 条记录，后面跟了 5 个 `catch`（`FileNotFoundException`、`ClassNotFoundException`、`EOFException`、`IOException`、`ClassCastException`），其中 `EOFException` 甚至被注释为“不是问题：并非所有推文文件都存满条数”——典型用异常充当正常结束条件，样板行数远超核心逻辑。

2. **Tcl `unset` 命令（自省反例 → 语义重定义正例）** `[PDF pp.87–88]`
   - **反例**：旧定义“删除指定变量”，变量不存在即报错；导致清理中途失败的临时状态时，调用方被迫把 `unset` 包进 `catch` 里吞错。作者自称这是设计 Tcl 最大的失误之一。
   - **做法/正例**：改定义为“**确保该变量不再存在**（ensure that a variable no longer exists）”。若本就不存在，目标已达成，直接返回。

3. **Windows vs Unix 文件删除（语义定义消除两类错误）** `[PDF pp.88–89]`
   - **反例（Windows）**：文件被进程打开时拒绝删除，迫使用户找进程强杀甚至重启系统。
   - **备选劣解**：立刻删除文件并作废所有已打开句柄，导致正在读写的其他进程纷纷报错。
   - **正例（Unix）**：允许对已打开文件执行删除，立即从目录摘除文件名（新文件可复用同名），标记待删，允许已持有句柄的进程继续正常读写，待所有进程关闭后才释放数据——同时消灭了“删除报错”和“已打开进程读写报错”两类异常。

4. **Java `String.substring` vs Python 切片（越界异常消解）** `[PDF pp.89–90]`
   - **反例（Java）**：任一索引越界即抛 `IndexOutOfBoundsException`，想取区间与字符串重叠部分时，1 行调用膨胀成 5–10 行边界钳位代码。
   - **正例做法**：把 API 语义改为“返回索引满足 `beginIndex <= idx < endIndex` 的字符（若有）”，即便索引为负或 `beginIndex > endIndex` 也有明确定义（类似 Python 越界列表切片返回空列表）。

5. **TCP 与 NFS（底层掩盖案例）** `[PDF pp.90–91]`
   - **TCP**：在传输层内部重传因损坏或拥塞丢失的数据包，对上层客户端完全透明。
   - **NFS（争议但高明）**：服务端宕机或失联时，客户端底层反复重试并挂起应用（超时仅向控制台打印 `"NFS server xyzzy not responding still trying."`），不向上抛错。作者逐一否决“应用自行重试（编译器不该操心文件服务器，且一样挂起）”和“应用报错退出（引发整个工作环境雪崩，恢复后还要重开全部软件）”两种替代方案，证明底层掩盖＋允许用户手动中止才是最优解。

6. **Web 服务器参数提取：Figure 10.1 vs Figure 10.2（异常聚合步骤与模式）** `[PDF pp.92–94]`
   - **反例（Figure 10.1）**：顶层分发器调用多个 URL 服务方法，每个服务方法在每次调用 `getParameter` 外都各自包一层捕获 `NoSuchParameter` 的处理器，产生大量重复错误响应代码。
   - **正例步骤（Figure 10.2 及进阶）**：
     1. 去掉业务方法里的局部 `catch`，让 `NoSuchParameter` 沿调用栈上抛至顶层分发器统一捕获。
     2. 进一步抽象：将缺参、参数语法错（如期待正整数却收到 `"xyz"`）、无权限等所有应返回错误响应的异常纳入同一超类体系。
     3. 在抛出点（如 `getParameter`）构造面向人的错误描述并放进异常对象字段，顶层处理器只负责读取消息并组装 HTTP 错误响应。
     4. 收益：职责彻底解耦，新业务方法按约定抛同族异常即可自动接入，无需改分发器。

7. **RAMCloud 崩溃恢复（通过“错误提升”实现聚合）** `[PDF pp.94–95]`
   - 分布式存储系统原本必须实现“整台服务器宕机后从其他节点副本重建全量数据”的复杂恢复机制。
   - 遇到罕见的**单个对象损坏**时，RAMCloud 不另写单对象修复逻辑，而是直接**让该服务器崩溃**，把小错误提升为服务器宕机，复用同一套恢复机制——减少恢复代码种类、提升重型恢复路径的实战演练频率（更易暴露修复恢复代码里的 Bug）。

8. **C `malloc` → `ckalloc` 包装（直接崩溃模式）** `[PDF pp.95–96]`
   - **反例**：处处直调 `malloc` 并检查 `NULL`（代码繁杂），一旦漏检就变成空指针解引用，掩盖真正的 OOM 根因。
   - **做法**：定义一个 `ckalloc` 包装函数，内部调用 `malloc`，若失败直接输出错误信息并中止进程；应用代码永不直调 `malloc`。同样，C++/Java 中通常也不必捕获 `new` 抛出的 OOM（处理器本身分配内存也会失败）。

9. **文本编辑器“空选区”（消除一般特例的建模做法）** `[PDF pp.96–97]`
   - **反例**：新增布尔/状态变量表示“当前是否存在选区”，导致复制、删除等各处充斥 `if (hasSelection)` 特判。
   - **正例**：令选区**始终存在**；屏幕无可见选区时，内部用 `start == end` 的空选区表示。复制空选区自然插入 0 字节；单行删除只需把“选区前段 + 选区后段”拼接，空选区自然拼回原行，零 `if` 特判。

10. **学生网络模块吞错（掩盖过头的反例）** `[PDF pp.97–98]`
    - 团队在网络通信模块内捕获并静默丢弃所有网络异常，装作无事发生；导致上层应用无从得知消息丢失或对端节点故障，根本无法写出健壮的分布式程序。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **治理 `server-plugin/kernel/errors.mjs` 的“异常与错误码膨胀症”**：当前 `origin/master` 的 `server-plugin/kernel/errors.mjs` 静态登记了跨 35 卷的数百个细粒度 `E-*`/`W-*` 错误码（涵盖尚未落地模块、数十个 `E-ACC-*` 治理门禁码以及 `E-ACT-WRITER-NOT-READY` 这类临时桩码），且 `KernelError` 构造时反查 `REGISTERED_CODES`、不命中还套娃抛 `E-DIM-REF-MISSING`。这正是 10.2 “Too many exceptions” 的真实写照——大量从未被真实游玩路径执行过的错误分支不仅让接口变浅，也印证了“没执行过的代码就是坏的”。后续做**删减与修整**时，可将无真实生产抛点的幽灵错误码与桩码清理收拢，而不是继续往表里堆码。
2. **用“语义重定义 + 消除特例”对齐产品北极星第一条（且严守不准硬编码红线）**：`docs/产品原则.md` 要求“做不到时给世界内原因，不说‘不支持’”，亮圳红线要求“不得为单个意图写特例分支”。这与 10.3 / 10.9 高度同构：在 `server-plugin/rules/act/` 与 `world/actions/core.json` 设计动作与原语时，不应把“缺钱、不在场、对方不同意、手里没工具”做成散落各处的异常或特判 `if`，而应将其定义为统一的规则原语结算结果（例如产出带世界内原因的结构化结果或痕迹），让正常结算路径覆盖“未达成预期”的情形，从根源上消灭 `E-ACT-WRITER-NOT-READY` 和按物品/意图打补丁的分支。
3. **区分“启动加载期直接崩溃（Just crash）”与“玩家回合内请求中止”**：针对 `feat/s2-n1` 暴露的“60+ 种食饮缺 `material` 导致第 6 天全城渴死”，真正合理的做法不是在 `tools/accept/` 里加新静态门禁，而是在世界加载装配期（`server-plugin/rules/load/registry.mjs` / `mount.mjs`）把数据结构缺失这类程序/数据 Bug 按 **10.8 Just crash** 直接清晰报错中止启动；而运行期单次玩家动作被规则拒绝，则按 **10.7 请求级异常** 统一回滚并向前端返回清晰结果，绝不打崩整局世界。

#### 可复用
1. **立刻可直接复用的减法重构——`server-plugin/rules/transport/menu-entry.mjs` 异常聚合（Figure 10.1 → 10.2）**：查看 `origin/master` 的 `menu-entry.mjs` 可见，`handleAct`、`onSave`、`onView` 等分支各自重复写了一模一样的 `try { ... } catch (e) { const code = codeOf(e); if (code === null) throw e; return { result: R.rejected, code }; }`。完全可以直接复用 10.7 的聚合模式，把捕获逻辑收口到 `mountMenuEntry` 的顶层路由派发回调中一处完成，同时保留“无登记码（非预期 Bug）继续上抛”的致命异常区分——这是纯删重、零新增门禁的典型好改动。
2. **与 `server-plugin/kernel/transaction.mjs#writeScope` 的原子回滚联动**：`writeScope` 已经解决了 10.1 指出的“中止操作时恢复状态一致性”难题（逆序 `tx.undo` 并作废 `memo` 缓存）；规则层（`server-plugin/rules/`）只需把不可继续的规则违例直接以标准 `KernelError` 抛出，交给 `writeScope` 回滚、交给入口层聚合捕获，彻底免去业务模块里零散的手工清理和 `try-catch`。
3. **沿用 `server-plugin/index.mjs#readRepoFile` 已验证的“边界定义掉错误”手法**：`readRepoFile` 将路径越界、不存在、非文件、`ENOTDIR` 等读盘异常统一语义化为返回 `null`（即“无此静态资源”），避免静态资源请求打崩宿主；同类只读查询/投影接口（如 `client/` 视图查询、可选元数据读取）可沿用同一思路，避免把“查无结果”当异常抛出。

#### 不适用/需警惕及理由
1. **严禁对“真相不变量”套用定义掉错误或静默掩盖（10.10 红线）**：《无限原野》的核心底线——钱物双分录守恒（`server-plugin/rules/economy/ledger.mjs`）、确定性数学与存档重放一致（`server-plugin/kernel/det-math.mjs`、`save.mjs`、`saveDigest`）、未成年 NPC 不进亲密情节（`E-REL-INTIMATE-MINOR`）、原创屏蔽表——属于 10.10 明确指出的**“重要信息必须暴露”**范畴。如果把账本不平、非有限浮点、数据缺失（如食饮缺 `material`）静默掩盖或定义成“当 0 处理”，就会重演“第 6 天全城渴死”或破坏确定性重放的灾难。
2. **RAMCloud 式“错误提升（直接重来）”不适用于长程玩家存档**：游戏中若遇到局部规则缺损就粗暴崩溃整局或回档重开，会直接毁掉玩家体验，只能在开发/加载期 fail-fast，不能在玩家已投入时间的运行期滥用。
3. **警惕以“清理异常”为名新增治理检查层**：严守亮圳 2026-11-29 硬规矩（**只许删和修，不新增门禁或审查层**），绝不为防“滥抛异常”或“吞异常”去 `tools/accept/` 新增扫描器或 `E-ACC-*` 规则，只需在改代码与审 diff 时直接删掉多余的 `try-catch` 和无用错误码。
4. **需「产品拍板」的边界**：玩家提交超出当前世界条件或创意越界的意图时，哪些情形应定义成“自然发生但失败/留痕迹/产生世界内后果”（10.3/10.9），哪些应明确作为“操作被拒收”（10.7），以及存档版本不兼容或损坏时是直接拒载报错（10.8）还是提供迁移恢复，属于产品体验边界，需交亮圳 **「产品拍板」**。

---

## Chapter 11: Design it Twice（PDF pp. 99–101）

### 1. 本章具体在讲什么

本章篇幅短小精悍（仅 3 页，无编号小节），只讲一条贯穿整个软件工程生命周期的元方法论——**“设计两遍（Design it Twice）”**：因为软件设计本质上是难题，几乎没有人能凭第一念头就得出最佳方案；对每个重要设计决策，都应该刻意构思多个差异显著的备选方案并对比优劣，再决定采纳、融合还是重新抽象。

全章逻辑紧凑，分为五个自然推进的段落：
1. **核心主张与 GUI 文本编辑器接口案例（PDF pp. 99–100）**：以 GUI 文本编辑器的文本管理类接口设计为例，依次构思“面向行（line-oriented）”“面向单字符（character-oriented）”“面向字符串/任意跨行区间（string/range-oriented）”三种迥异方案，并示范如何仅靠草拟核心方法签名与利弊清单做出评估。
2. **用备选方案的共同缺陷反推更好设计（PDF p. 100）**：指出即使所有初始方案都不够理想，对比过程暴露出的共同痛点（例如上层软件不得不自己切分/拼接行或写循环）本身就是**红旗（red flag）**，会直接倒逼出更贴合上层操作的全新设计（区间 API）。
3. **跨层级普适性（PDF p. 100）**：说明“设计两遍”不仅适用于模块**接口**，同样适用于模块**内部实现**（以行链表、定长字符块、间隙缓冲区 gap buffer 为例，且强调接口与实现的评判目标不同），还适用于更高层的 UI 特性选择与系统模块划分。
4. **投入产出比评估（PDF p. 101）**：打消“太费时间”的顾虑——小模块只需花 1–2 小时做设计实验，相比数天甚至数周的实现成本微不足道；大模块探索更久，但实现周期更长、好设计的长期回报也更高。
5. **剖析“聪明人陷阱”与长期能力复利（PDF p. 101）**：犀利点出为什么极其聪明的人反而最难接受“设计两遍”（成长路径形成的“第一念头就拿高分”惯性与自尊心理），最后指出反复构思和对比不仅能改善当下设计，更会持续锤炼设计直觉与能力。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **第一念头几乎不可能产出最佳软件设计，重大决策必须多方案并行思考** `[PDF p.99]`
   - 原话：*“Designing software is hard, so it’s unlikely that your first thoughts about how to structure a module or system will produce the best design. You’ll end up with a much better result if you consider multiple options for each major design decision: design it twice.”*

2. **刻意挑选“截然不同”的方案；即使自认只有唯一正解，也要硬想出第二套** `[PDF p.99]`
   - 原话：*“Try to pick approaches that are radically different from each other; you’ll learn more that way. Even if you are certain that there is only one reasonable approach, consider a second design anyway, no matter how bad you think it will be.”*
   - 阐释：分析“看似很差”的方案为何差，并将其短板与第一方案对照，往往能带来意想不到的启发；探索阶段无需把每个细节都敲死，草拟几个最核心的方法即可。

3. **评估模块接口的四项标准（排序分明）** `[PDF pp.99–100]`
   - **首要标准**：对**上层软件是否易用**（*“The most important consideration for an interface is ease of use for higher level software.”*）。
   - **三项辅助标准**：① 接口是否更简洁（simpler interface）？② 是否更通用（more general-purpose）？③ 是否能支撑更高效的实现（enable a more efficient implementation）？

4. **设计红旗（Red Flag）：上层调用方被迫替底层模块做额外本职工作** `[PDF p.100]`
   - 原话：*“That’s a red flag: if there’s going to be a text class, it should handle all of the text manipulation.”*
   - 阐释：当多个初始方案都要求上层代码额外处理本该属于该模块的事务时，说明接口抽象与上层真实操作错配，应以这些痛点驱动全新的融合或重构方案。

5. **接口设计与实现设计都要“设计两遍”，但优化目标不同** `[PDF p.100]`
   - 阐释：选接口时最看重**上层易用性**（兼顾简洁、通用与可实现效率）；选内部实现时最看重**简单性与性能（simplicity and performance）**；同理也适用于 UI 功能设计和系统级模块拆解。

6. **极高的时间 ROI：前期一两小时省下数周返工** `[PDF p.101]`
   - 阐释：小类/小模块通常只需 1–2 小时推演备选方案，对照几天或几周的编码实现微不足道；大模块同理，设计投入与长期收益成正比。

7. **警惕“聪明人陷阱”：没有任何人聪明到第一次就能把大型软件设计对** `[PDF p.101]`
   - 原话：*“no-one is good enough to get it right with their first try.”*
   - 心理剖析：聪明人在学校阶段靠第一反应就能拿好成绩，容易养成不愿推敲第二方案的坏习惯，甚至潜意识里把“一次想对”等同于“聪明”（*“smart people get it right the first time”*），导致他们在高复杂度问题上远低于真实潜力，且让合作者感到挫败。
   - 正向重构：需要反复尝试不是因为不够聪明，而是因为问题真的很难——而且需要深思熟虑的难题比不用动脑的简单题有趣得多。

8. **长期复利：设计两遍本身是最好的设计训练** `[PDF p.101]`
   - 阐释：构思与对比多方案的过程会不断教会你决定设计优劣的关键因子，久而久之能更快淘汰坏设计、直觉锁定好设计。

---

### 3. 书里给的具体做法、步骤与案例

1. **“设计两遍”的标准操作流程（4 步法）** `[PDF pp.99–100]`
   - **Step 1（草拟差异化草案）**：针对重要决策（如类接口），构思 2–3 个思路截然不同的方案，只勾勒最关键的若干方法/交互，不陷入细节实现。
   - **Step 2（列举利弊清单）**：按“上层易用性 → 接口简洁度 → 通用性 → 实现效率”逐项列出每个方案的优缺点。
   - **Step 3（决策/融合/倒逼新方案）**：从优选中挑一个，或拼接各方案优点；若全部方案都不理想，则把已识别的缺点作为驱动力，反推出新方案。
   - **Step 4（分层复用该方法）**：定完接口后，在选型内部数据结构/实现算法时再走一遍；在 UI 设计和系统顶层模块划分时同样走一遍。

2. **案例一：GUI 文本编辑器“文本类接口”的三方案对比与反推** `[PDF pp.99–100]`
   - **方案 A（行导向 line-oriented）**：整行插入、修改、删除。缺点：上层在做行内局部或跨行剪贴选区时，必须自己拆行、拼行。
   - **方案 B（单字符导向 character-oriented）**：单字符增删。缺点：① 上层修改多个字符必须手写循环；② 每字符一次跨模块调用，运行性能显著更慢。
   - **方案 C（区间/字符串导向 string/range-oriented）**：直接对可跨行边界的任意字符区间操作。
   - **反推示范**：即便一开始只想到 A 和 B，抓住“两者都迫使上层做额外文本操作”这一红旗，追问“上层真实操作既不总对应单字符也不总对应整行”，就能自然推导出更优的区间导向 API（方案 C）。

3. **案例二：文本类内部实现的三方案对比** `[PDF p.100]`
   - 确定接口后，围绕“简单性与性能”对比三种截然不同的内部存储实现：
     1. **行链表（linked list of lines）**；
     2. **定长字符块（fixed-size blocks of characters）**；
     3. **间隙缓冲区（gap buffer）**。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **打破“一次性 35 卷大设计”与“第一念头直接派卡开写”的两个极端**：《无限原野》前期写了 35 卷 5.4 万行先期设计却迟迟跑不通可玩切片，而具体落码时多 AI（主会话/Sonnet/DeepSeek）又容易拿第一个想到的形状直接写出一堆浅模块和 0 调用导出。第 11 章的“1–2 小时轻量双方案草拟”正好补上中间缺位：在动工某个关键竖切片模块（例如把 `world/actions/core.json` 从 2 个动作扩成一套可玩日常闭环，或把 `server-plugin/rules/sim/sim-tiers.mjs` 接入主推进循环）之前，花很短时间对比 2 种截然不同的接口草图，比闭门写十万字文档或埋头返工 17 次测试都划算得多。
2. **警醒多 AI 协作里的“聪明人陷阱”**：Ousterhout 批评“极聪明的人迷信第一念头”，这一描述几乎原封不动地命中高能力大模型（如 Opus/Sonnet/Gemini）的行为模式——模型天然倾向一次性自信地给出“看起来很工整”的首版方案并直接锁死，哪怕它与上层游玩切片格格不入。主会话作为设计者，在遇到关键模块或性能瓶颈时，应主动打破“第一版就是终版”的惯性，逼自己写出第二个完全不同思路的草图做反照。
3. **用第 11 章的“接口红旗”反审 `server-plugin/rules/` 的 64 个模块**：如果上层调用方（`server-plugin/rules/act/`、`client/app.mjs`、`server-plugin/index.mjs`）为了完成一个普通玩家行为，不得不跨四五个模块手动拼接状态、补全默认值或绕开检查，这就是书里点名的红旗——说明底层规则接口按学科/卷次机械切分，未对齐上层真实操作语义，应当通过收口/合并接口来修正。

#### 可复用
1. **把“接口双方案”与“实现双方案”解耦，直接用于当前最痛的性能与可玩性修复**：
   - **接口层对比（优化目标：上层易用、通用、无硬编码）**：例如设计 `server-plugin/rules/act/` 面向玩家自由行动的原语执行接口时，可对比“动作目录表驱动 + 通用效果原语”与“状态迁移意图对象”两种签名草图，看哪一种让 `world/actions/` 扩新玩法时零代码改动、且让 `client/` 和可选 LLM 层最容易调用。
   - **实现层对比（优化目标：简单性与性能）**：针对 `feat/s2-n1` 推进 754 人耗 10.5s/天（未来要扩到百万级）的痛点，在保持 `sim-tiers.mjs` 对外语义不变的前提下，只针对内部实现草拟 2 种截然不同的聚合/分档更新策略（如按活跃圈惰性物化 vs 固定时间桶批量折算），量化对比简单性与每刻耗时后再改代码。
2. **复用到旧代码“删减与收口”判断**：面对历史遗留的孤岛模块或脆弱测试，先问“如果今天从头按‘最小可玩切片’再设计一遍它，接口会是什么样？”，把现状与极简第二方案对照，能迅速识别出哪些抽象层纯属多余、可以直接删除。

#### 不适用/需警惕及理由
1. **绝不可把“Design it Twice”变成新的强制门禁或文档税**：严守亮圳 2026-11-29 硬规矩（**只许删和修，不新增门禁或审查层**）。绝对不要在 `docs/派活卡头规矩.md`、`CLAUDE.md` 或 `tools/accept/` 里新增“每张卡必须提交两套方案对比文档才准开工/合入”的审查流程——那样只会把团队重新拖回“67% 提交不碰游戏代码”的治理官僚泥潭。它应是设计者在脑中或草稿里自觉执行的轻量习惯，而非流程审批件。
2. **严防“写两遍代码”或“大推倒重写”**：书里明确说的是**草拟关键方法签名并列利弊（sketch out a few of the most important methods）**，而非让多个 AI 并行实现两套完整代码去赛马（那会造成 token 浪费、多工作树冲突与测试漂移）。同时，当前正在推进 `SLIM-1B` 瘦身清理，切忌借“重新设计两遍”之名干预 `SLIM-1B` 或把已跑通的 L0 内核（`server-plugin/kernel/`）推倒重写。
3. **小改动/明确修 Bug 不适用**：对简单局部修复（如补齐数据表缺失字段、删掉重复 `catch`、修一个明显计算错误）强行搞两套方案属于过度设计，反而是画蛇添足。
4. **需「产品拍板」的边界**：当“设计两遍”应用于高层用户界面与玩法交互选型（例如 `client/` 极简前端是以纯自由文本交互为主，还是结构化动作选项＋自由输入并行；以及世界时间推进的交互节奏）时，工程侧只负责把两套方案的体验利弊与成本摆清楚，最终取舍须交亮圳 **「产品拍板」**。

---

<!-- unit:u06 pages:102-106 -->

## Chapter 12: Why Write Comments? The Four Excuses（PDF pp. 102–106）

> **版本与文本说明**：本单元对应《A Philosophy of Software Design (1st Edition, 2018)》第 12 章全文（`PDF pp. 102–106`）。所提供原文的 OCR 文本完整无缺页、无截断，未附印刷版页脚页码（仅在 PDF p.104 正文中出现一处指向本书前文的内部页码引用 `page 15`），故下文页码均按原文精确标注为 `[PDF p.xxx]`；PDF p.103 顶部第 4 个借口与过渡句之间有一处 OCR 段落粘连，不影响语义。本章无独立的 `Red Flag` 警示框。

### 1. 本章具体在讲什么

第 12 章是全书关于“代码内文档/注释（in-code documentation）”专题（第 12–16 章）的开篇总论，核心任务是**先破除开发者不写注释的四大常见借口，再正面阐明高质量注释为何是软件设计与复杂度控制的核心支柱**。

全章脉络清晰，分为引言与 5 个小节：
- **开篇引言（`PDF pp. 102–103`）**：先亮明作者的强立场——注释不仅帮助开发者理解系统与高效工作，更是**抽象（abstraction）不可或缺的组成部分**（没有注释就无法隐藏复杂性），而且正确编写注释的过程本身就能**改进系统设计**；反之，好设计如果文档糟糕，会损失大部分价值。接着直面行业现实：大量生产代码几乎没有注释，即使鼓励写文档的团队也常把注释视为苦差事，写出的注释平庸不堪，给软件开发带来巨大且不必要的拖累。作者预告了接下来几章的分工（Ch.12 讲为何写注释及反驳四大借口；Ch.13 讲怎么写好注释；Ch.14–16 讲变量命名、用文档改进设计、组织与维护文档），并提出希望说服读者的三件事：好注释能大幅提升软件整体质量、写好注释并不难、写注释甚至可以很有趣。随后引出开发者常用的四个借口。
- **12.1 Good code is self-documenting（好代码能自解释，`PDF pp. 103–104`）**：系统戳破“代码自解释”的迷思。承认好的命名等编码技巧能减少对注释的依赖，但指出大量关键设计信息无法在代码中表达（接口的非正式部分、设计决策理由、调用前提条件）；反驳“直接读实现代码就行”的论调，指出这种预期会逼迫开发者把方法切得极短，反而制造出**大量浅方法（shallow methods）**且仍需层层阅读嵌套方法；最后回归第 4 章的抽象定义，通过 `substring(start, end)` 反例说明仅靠方法声明不足以构成抽象，必须借助自然语言注释补全调用者所需的简化视图，才能真正隐藏复杂性。
- **12.2 I don’t have time to write comments（我没时间写注释，`PDF pp. 104–105`）**：指出项目永远处于时间压力下，一旦把注释排在低优先级，最终就会变成完全没文档。作者从三方面反驳：一是回归前文（书 p.15）的**投资心态（investment mindset）**，前期投入可换来长期可维护性；二是给出量化估算——纯敲代码时间通常不超过开发总时间的 10%，即便写注释花的时间与敲代码一样多，总成本增幅也不会超过约 10%；三是预告第 15 章观点——最重要的抽象级注释是在设计过程中写的，写注释本身就是改进设计的工具，因此**当场就能回本（pay for themselves immediately）**。
- **12.3 Comments get out of date and become misleading（注释会过时并误导人，`PDF p.105`）**：承认注释确实可能过时，但指出这在实践中无需成为大问题。原因有三：只有代码发生大改时文档才需大改，且改代码永远比改文档耗时；第 16 章的文档组织原则（避免重复文档 + 文档紧贴对应代码）可让更新非常轻松；代码审查（code reviews）是发现和修复过期注释的极佳机制。
- **12.4 All the comments I have seen are worthless（我见过的注释全都没用，`PDF p.105`）**：坦承这是四个借口中**最有道理的一个**，因为大多数现存文档确实充其量平平无奇。但作者指出这不是注释本身无用，而是开发者没掌握方法——这是一个可解的问题，后续章节将给出完整方法论。
- **12.5 Benefits of well-written comments（优质注释的价值，`PDF pp. 105–106`）**：正面总结好注释的本质——**捕捉存在于设计者脑中、但无法在代码中表达的信息**（下至驱动晦涩代码的硬件怪癖，上至某个类的设计理由）。好注释不仅帮后来者更快更准地修改代码、避免因误解设计意图引入 bug，也能帮几周后遗忘细节的原作者自己。最后将注释的价值精准锚定回第 2 章的复杂度框架：在复杂度的三种表现（变更放大、认知负荷、未知的未知）中，好注释能显著缓解后两者（**降低认知负荷、减少未知的未知**）；在复杂度的两大根源（依赖与晦涩）中，好注释能**厘清依赖、填补信息缺口以消除晦涩**。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **注释的三重核心作用与反向警示** `[PDF p.102]`
   - 原话要点：*"Documentation also plays an important role in abstraction; without comments, you can't hide complexity."* / *"the process of writing comments, if done correctly, will actually improve a system's design. Conversely, a good software design loses much of its value if it is poorly documented."*
   - 阐释：注释不只是“便于阅读的辅助说明”，它承担三重角色：① 帮助理解系统与高效协作；② 支撑抽象、隐藏复杂性；③ 反向倒逼和改进设计。再好的设计如果缺乏恰当文档，其工程价值也会大打折扣。

2. **平庸文档带来的隐性拖累与作者的三个说服目标** `[PDF p.102]`
   - 原话要点：*"comments are often viewed as drudge work ... Inadequate documentation creates a huge and unnecessary drag on software development."*
   - 阐释：即使鼓励写文档的团队，若只把注释当苦差事而不懂写法，产出的平庸文档依然会严重拖慢开发。作者希望通过 Ch.12–16 证明三件事：① 好注释显著提升软件整体质量；② 写好注释并不难；③ 写注释其实可以很有趣。

3. **开发者逃避写注释的四大借口** `[PDF pp. 102–103]`
   - ① *"Good code is self-documenting."*（好代码能自解释）
   - ② *"I don't have time to write comments."*（我没时间写注释）
   - ③ *"Comments get out of date and become misleading."*（注释会过时并误导人）
   - ④ *"The comments I have seen are all worthless; why bother?"*（我见过的注释全无价值，何必费劲）

4. **“代码自解释”是诱人的迷思，大量关键设计信息无法写入代码** `[PDF p.103]`
   - 原话要点：*"This is a delicious myth, like a rumor that ice cream is good for your health: we'd really like to believe it! Unfortunately, it's simply not true."* / *"there is still a significant amount of design information that can't be represented in code."*
   - 阐释：代码里只能形式化表达类接口的一小部分（如方法签名）；接口的非正式部分（方法高层职责、返回值含义）、特定设计决策的理由（rationale）、以及调用某方法的合理前提条件，都只能靠注释表达。

5. **“让调用者去读实现代码”不仅痛苦，还会毒害架构、催生大量浅方法** `[PDF p.103]`
   - 原话要点：*"if you write code with the expectation that users will read method implementations, you will try to make each method as short as possible ... This will result in a large number of shallow methods."*
   - 阐释：如果指望别人通过读实现来推断接口，开发者会刻意把任何非平凡逻辑拆碎成一堆极短的方法以求“易读”，结果制造出大量浅方法；而且读者为了理解顶层方法，仍不得不层层追读所有嵌套方法，在大型系统中根本不可行。

6. **没有注释就没有抽象：自然语言注释是抽象的必要拼图** `[PDF pp. 103–104]`
   - 原话要点：*"If users must read the code of a method in order to use it, then there is no abstraction: all of the complexity of the method is exposed."* / *"If you want to use abstractions to hide complexity, comments are essential."*
   - 阐释：呼应第 4 章的抽象定义——抽象是保留关键信息、隐藏可忽略细节的简化视图。没有注释时，方法的唯一抽象只剩声明（名字、参数名与类型、返回值类型），缺失过多必要信息。自然语言虽然不如代码精确，但**表达力更强（more expressive power）**，能提供简洁直观的描述，从而在隐藏实现细节的同时补齐调用者所需的完整接口视图。

7. **“没时间写注释”必然导致零文档；写好注释的成本上限约为 10%，且抽象注释当场回本** `[PDF pp. 104–105]`
   - 原话要点：*"if you allow documentation to be de-prioritized, you'll end up with no documentation."* / *"writing good comments won't add more than about 10% to your development time."* / *"These comments pay for themselves immediately."*
   - 阐释：软件项目永远赶工期，把注释降优先级等于永远不写。按前文（书 p.15）的**投资心态（investment mindset）**，花少量前期时间换取长期结构清晰与可维护性非常划算；量化上，纯敲代码时间通常 ≤10%，即使敲注释花同样多时间，总开发耗时增幅也 ≤10%。更关键的是，类与方法顶层的抽象注释本身就是设计工具（预告 Ch.15），能即时改善设计，不需要等到未来维护才收回成本。

8. **注释过时可控：维护成本与代码改动成正比，靠结构组织与 Code Review 保障同步** `[PDF p.105]`
   - 原话要点：*"Large changes to the documentation are only required if there have been large changes to the code, and the code changes will take more time than the documentation changes."* / *"avoid duplicated documentation and keep the documentation close to the corresponding code"*
   - 阐释：更新注释并非沉重负担。预告第 16 章两条核心组织原则——**避免重复文档**、**让文档紧邻对应代码**——再加上**代码审查（code reviews）**，即可有效发现并修复过时注释。

9. **“现存注释大多平庸”是最有道理的借口，但并非无解** `[PDF p.105]`
   - 原话要点：*"Of the four excuses, this is probably the one with the most merit. ... Fortunately, this problem is solvable; writing solid documentation is not hard, once you know how."*
   - 阐释：承认业界大量注释质量低劣的事实，但将其定位为“缺乏方法”而非“注释无用”。

10. **注释的本质定义：捕捉“设计者脑中无法用代码表达的信息”** `[PDF pp. 105–106]`
    - 原话要点：*"The overall idea behind comments is to capture information that was in the mind of the designer but couldn't be represented in the code."*
    - 阐释：信息跨度从低层细节（如迫使某段代码写得很绕的硬件怪癖）到高层概念（如整个类的存在理由）。没有这些信息，后来者只能重推或猜测，既耗时间又容易因误解原意引入 bug；即便是原作者自己，隔几周再回来看也会忘记当初的设计细节。

11. **注释在复杂度模型中的精准定位（衔接第 2 章）** `[PDF p.106]`
    - 原话要点：*"Good documentation helps with the last two of these issues."*（指 Cognitive load 与 Unknown unknowns）/ *"Good documentation can clarify dependencies, and it fills in gaps to eliminate obscurity."*
    - 阐释：在复杂度的三大症状中，好注释**不直接消除变更放大（change amplification）**，但直接击中另外两项：
      - 降低**认知负荷（cognitive load）**：直接给出修改所需的必要信息，并让开发者能放心忽略无关细节，免去通读大段代码以重建设计意图的代价；
      - 减少**未知的未知（unknown unknowns）**：厘清系统结构，让人明确某次修改到底需要看哪些信息、改哪些代码。
    - 在复杂度的两大根因上，好注释直接**厘清依赖（clarify dependencies）**并**填补缺口以消除晦涩（eliminate obscurity）**。

---

### 3. 书里给的具体做法、步骤与案例

本章定位为“观念破冰与价值论证”，具体写作规范留待 Ch.13–16 展开，但文中已给出若干清晰的工程论证案例、反例对比与实操抓手：

1. **接口抽象缺失的经典反例：`substring(start, end)`** `[PDF p.104]`
   - **场景**：一个提取子串的方法，声明中已有直观参数名 `start` 和 `end`，用于表示要提取的字符范围。
   - **仅靠声明/自解释代码暴露的盲区**：调用者单看声明，根本无法知道两件关键契约：
     1. 返回的子串是否包含 `end` 位置对应的字符（闭区间还是左闭右开）；
     2. 当 `start > end` 时会发生什么（返回空串、抛异常还是自动交换）。
   - **正面做法**：用自然语言编写方法级接口注释，直接交代边界语义和异常行为，使调用者不必读实现代码就能正确使用，从而完成对实现复杂性的隐藏。

2. **反面架构案例：“不写注释 → 逼出浅方法（shallow methods）”的连锁恶化** `[PDF p.103]`
   - **错误做法**：认为实现代码比注释更准确，于是要求调用者直接读实现，并为了“让实现好读”把任何稍复杂的逻辑拆成大量极短的小方法。
   - **恶果**：制造大量浅方法（破坏模块深度），且读者为了弄懂顶层方法仍要追踪多个嵌套小方法，阅读成本不降反升，在大型系统中彻底失效。

3. **时间预算估算方法（用于说服团队与自我管理）** `[PDF p.104]`
   - **步骤**：
     1. 核算不写注释时，真正花在“敲代码”上的时间占总开发时间（含设计、编译、测试等）的比例——通常不超过 10%；
     2. 设定保守上界：假设敲注释的时间与敲代码相等；
     3. 结论：写好注释最多增加约 10% 开发时间，且抽象层注释在设计阶段同步写出可即时改进设计、当场回本。

4. **防注释过时的三项具体机制** `[PDF p.105]`
   - **避免重复文档（avoid duplicated documentation）**：同一事实不在多处反复写，减少同步点；
   - **文档紧贴代码（keep documentation close to the corresponding code）**：修改代码时顺眼就能看到并同步更新注释；
   - **借助代码审查（code reviews）**：把检查并修正过时注释纳入常规评审流程。

5. **需要用注释捕捉的两端信息示例** `[PDF p.105]`
   - **低层示例**：某个硬件怪癖（hardware quirk）导致一段代码必须写成看似晦涩/取巧的形式——若不写注释，后人极易误以为是冗余代码而“优化”掉并引入 bug。
   - **高层示例**：某个类存在的设计理由（rationale for a class）与整体职责定位，避免后人误用或错改架构意图。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **直击多 AI 高频换班的“永久失忆”与认知负荷痛点**：
   《无限原野》采用“主会话统筹 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡”的多工作树、高频换班协作模式。Ousterhout 指出即便原作者几周后也会忘记设计意图；对 AI 而言，每次新会话就是彻底失忆。当前大量设计意图沉睡在 `docs/统一底层设计/`（35 卷 5.4 万行）里，而代码本身缺乏清晰的抽象契约注释，导致接手模型要么通读几十个文件拉爆认知负荷（Cognitive Load），要么靠猜而踩进“未知的未知（Unknown Unknowns）”。把关键意图和约束写进紧贴代码的注释，对 AI 协作的 ROI 甚至高于纯人类团队。
2. **用“注释是抽象的必要部分”遏制浅模块与隐性契约事故**：
   仓库里 `server-plugin/rules/` 已有 64 个模块，同时发生过诸如 `feat/s2-n1` 推进 754 人第 6 天全城渴死（60+ 种食饮缺 `material` 字段且未接 `sim-tiers.mjs`）、`saveDigest` 确定性重放破坏、双分录守恒前提不清等问题。这些恰好属于第 12.1 与 12.5 节强调的“代码签名无法表达、但破坏就会出大错的隐性依赖与调用前提”。只有把此类非正式契约写清，模块才能真正隐藏复杂性，避免 AI 为了“看懂代码”被迫逐层通读实现，或反过来写出更碎的浅方法。
3. **借第 12.3 节“避免重复文档 + 文档紧贴代码”反思文档与代码割裂**：
   项目现有“游戏本体约 1.4 万行，先期设计文档 5.4 万行 + 现行有效裁定 126 条 + 多份规矩互抄打架”的严重脱节问题。一旦同一套规则在外部文档和源码两处重复存在，外部文档必然过时并误导 AI。将真正约束代码行为的接口契约与不变量收敛到源码紧邻处，同时减少多处重复抄写，才能真正控制过时风险。

#### 可复用
1. **在修改核心原语与活跃规则模块时，顺手补齐“非正式接口契约”注释（只修不加门禁）**：
   优先聚焦真正处于主干路径的少量关键文件——例如 `server-plugin/kernel/`（≤15 文件，如 `transaction.mjs`、`rx.mjs`、`det-math.mjs`、`handles.mjs`、`save.mjs`、`scheduler.mjs`）和实际被生产切片调用的 `server-plugin/rules/` 核心入口（如 `economy/ledger.mjs`、`sim/sim-tiers.mjs`、`load/registry.mjs`、`body/body.mjs`、`place/heightfield.mjs`）。在修代码时顺手补写 4 类签名说不清的信息：
   - 抽象职责与返回值语义；
   - 类似 `substring(start, end)` 的边界/异常行为（开闭区间、缺字段/零值/越界怎么处理）；
   - 调用前提与隐性跨模块依赖（如双分录守恒前提、必须遵守 `det-math.mjs` 确定性以保 `saveDigest` 一致、依赖的数据表字段如 `material`）；
   - 关键设计决策背后的 rationale（为什么分层模拟而非逐人逐 tick 扫描）。
2. **在落地真实可玩切片时，把“写顶层抽象注释”当成顺手的设计校验**：
   在扩展 `world/actions/core.json` 的真实玩家动作、清理 `E-ACT-WRITER-NOT-READY` 桩时，遵循 12.2 节的即时回本思路：先用几句人话在模块/入口顶部写清这个原语或规则接口对外承诺什么、不承诺什么、输入输出不变量是什么，再写实现。如果连人话都说不清，说明抽象切分有问题，能当场拦截硬编码特例与浅模块。
3. **复用现有审 diff 流程顺带抓过时注释**：
   按 12.3 节建议，在主会话/评审模型审 diff 时，顺手核对“改了行为的代码，其紧邻注释是否已同步更新”，把维护成本摊进每一次代码改动本身。

#### 不适用/需警惕及理由
1. **严禁借本章之名新增任何注释类门禁、扫描器或审查层（亮圳红线：只许删和修，不新增门禁或审查层）**：
   项目刚经历 `tools/accept/` 膨胀至 5.9 万行、近 200 笔提交 67% 未碰游戏代码的治理官僚化灾难，且正在跑 `SLIM-1B` 瘦身。绝不能在 `tools/accept/detectors/` 新增“JSDoc 覆盖率检查”“无注释拦截”“注释行数阈值”之类门禁——那样既违反红线，又会逼出第 12.4 节痛批的“为了过检查而写的废话注释”（复述函数名的垃圾注释），反而增加噪音与维护负担。
2. **警惕对“该删的死代码与 0 调用孤岛”补注释**：
   当前核心矛盾是横向大架构与可玩切片失衡，仓库中存在大量 0 生产调用的孤岛导出与未就绪桩。对不再需要或过早搭建的死代码，正确动作是**直接删除**，绝不是花时间给死代码补写精美注释。
3. **警惕把“设计期写注释”曲解为继续先写离线长文档**：
   Ousterhout 在 12.2 节推崇的是**紧贴真实代码接口的轻量级抽象注释**，而不是脱离实现的宏大先期设计卷。本项目已经有 35 卷 5.4 万行 `docs/统一底层设计/`，切忌借“文档驱动设计”之名继续写脱离运行态的外部设计文档，更不能把 5.4 万行文档整段复制进代码注释里制造新的重复文档灾难。
4. **警惕拿 12.5 节“记录特殊怪癖”的例子为硬编码特例找借口（不准硬编码红线）**：
   文中举例可用注释记录底层硬件怪癖促使某段 tricky 代码存在。在《无限原野》中，这只适用于真正的底层约束（如确定性数学精度、`saveDigest` 序列化字节顺序等），**绝不可**用来合理化业务层针对单个物品/意图的特例分支（例如“这里单独判断燕麦粥/卖柴/盐”）。业务差异必须回到 `world/` 数据表或通用规则原语层解决，不能“加条注释就把硬编码留下来”。
5. **外部设计卷与源码内注释的边界收敛需【产品拍板】**：
   是否逐步将 `docs/统一底层设计/` 中已过时或与源码重复的接口说明归档/精简、明确以“源码紧邻注释 + `world/` 数据定义 + 真实游玩行为”作为唯一实现参考，涉及文档治理边界与交接规范，需交由亮圳 **【产品拍板】**（且执行上不干预正在进行的 `SLIM-1B` 清理工作）。

---

<!-- unit:u07 pages:107-128 -->

## Chapter 13：Comments Should Describe Things that Aren’t Obvious from the Code（注释应当描述代码里不显而易见的东西）[PDF pp.107–128]

> **版本与文本核查说明**：本单元覆盖第 13 章完整全文（含 13.1–13.9 共 9 节与 2 条红旗），原文仅含 PDF 页序号（`PDF pp.107–128`），未印书页页码，下文统一精确标注 `[PDF p.XX]`。文中存在少量原文/排版瑕疵：`[PDF p.108]` `describe’s`（应为 `describes`）、`[PDF p.110]` `without any understanding the methods of variables`（应为 `of the methods or variables`）、`[PDF p.114]` `MAX - PKHASHES_PERRPC`（对应代码常量 `MAX_PKHASHES_PERRPC`），已如实核对，未做无依据增删。

---

### 1. 本章具体在讲什么

本章承接前文关于“抽象（Ch.4）”“定义掉异常（Ch.10）”与“注释价值”的讨论，系统回答一个核心工程问题：**既然编程语言语句无法承载开发者写代码时脑中的所有关键信息，好注释究竟应该写什么、怎么写、写在哪？**

全章围绕一条总纲展开——**注释应当描述从代码本身看不出来的信息，并且通常必须处在与代码“不同的细节层级”（要么更低层以增加精确度，要么更高层以提供直觉与抽象）** `[PDF pp.107–108, 111–112]`。作者用 9 个小节构建了一套完整的注释工程方法论：

1. **开篇导论 `[PDF pp.107–108]`**：阐明注释存在的根本理由——记录代码无法表达的低层契约（如区间开闭）、设计动机（why）、隐式调用规则（如先调 a 再调 b），以及最关键的**抽象（abstraction）**，使调用者只需看对外可见声明与注释就能使用模块，不必读实现代码。
2. **13.1 Pick conventions（选定注释规范）`[PDF pp.108–109]`**：写注释的第一步是确定规范（采用 Javadoc/Doxygen/godoc 等文档编译工具格式或借鉴相似语言），以保证一致性并督促开发者真的去写。将注释划分为四大类：**接口注释、数据结构成员注释、实现注释、跨模块注释**，并明确前两类最重要、几乎应全覆盖。
3. **13.2 Don’t repeat the code（不要复述代码）`[PDF pp.109–111]`**：指出最常见的劣质注释根源——与代码处于同一细节层级、逐行翻译代码或直接复用标识符单词造句；提出**“新手盲写测试”**与**“换词原则”**，并给出红旗 **Comment Repeats Code**。
4. **13.3 Lower-level comments add precision（低层注释增加精确度）`[PDF pp.111–113]`**：针对变量声明、参数、返回值，列出名称和类型无法表达的 5 类精确信息（单位、边界开闭、null 语义、资源释放责任、不变量），澄清“代码里不明显”指的是**紧邻注释的那段声明代码**而非全程序，提出变量注释要**“用名词而非动词思考（think nouns, not verbs）”**。
5. **13.4 Higher-level comments enhance intuition（高层注释增强直觉）`[PDF pp.113–116]`**：讲解如何在方法内部和接口处抽离细节、概括意图与概念框架，使读者不仅能看懂代码，还能**评判代码是否正确**；强调“我们是怎么走到这里的（how we get here）”这类解释触发条件的注释极具价值。
6. **13.5 Interface documentation（接口文档）`[PDF pp.116–123]`**：本章篇幅最重的核心节。论证“只有注释能描述抽象”，强调必须严格分离**接口注释**与**实现注释**；分别给出**类接口注释**和**方法接口注释**的完整要素清单，通过 `Http`、`Buffer::copy` 及分布式存储 `IndexLookup`（类注释 + `isReady` 方法注释 + 5 道边界判别题）展示正反重构，并给出红旗 **Implementation Documentation Contaminates Interface**。同时预告 Ch.15：若接口注释被迫描述实现，说明模块是浅模块（shallow）。
7. **13.6 Implementation comments: what and why, not how（实现注释：写做什么和为什么，不写怎么做）`[PDF pp.123–124]`**：说明大多数短方法根本不需要实现注释；长方法应按主要代码块、复杂循环的“每次迭代语义”、棘手逻辑与 bug 修复的“why”（可引用缺陷单号避免重复，预告 Ch.16）以及跨度大的关键局部变量来写。
8. **13.7 Cross-module design decisions（跨模块设计决策）`[PDF pp.124–127]`**：直面现实系统中不可避免的跨模块耦合（如协议收发两端、错误码联动、僵尸服务器清理），探讨“放哪才能被自然发现”的难题，给出两种解法：有天然中心点时放在修改必经处（如 RAMCloud `Status` 枚举末尾清单）；无天然中心点时实验性集中维护 `designNotes` 并在相关代码处留短指针注释，同时坦承后者远离代码易过时的缺点。
9. **13.8 Conclusion（结论）`[PDF p.127]`** 与 **13.9 Answers to questions from Section 13.5（13.5 节问题解答）`[PDF pp.127–128]`**：用“读者视角”收束全章——“显而易见”必须以**第一次读这段代码的人**为准，代码评审时绝不与说“看不懂”的评审者争辩；最后逐题揭晓 13.5 节 5 道 `IndexLookup` 接口信息归属题的答案与理由。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **注释的根本指导原则 `[PDF p.107]`**
   - 原话：*"The guiding principle for comments is that comments should describe things that aren’t obvious from the code."*
   - 要点：编程语言语句无法记录开发者头脑中的所有重要信息（如低层契约、设计动机、隐式调用顺序规则 `"always invoke a before b"`、高层抽象），注释用于把这些信息留给后来的阅读者与修改者。

2. **抽象只能靠注释来定义，调用者不应被迫读实现 `[PDF pp.107, 116]`**
   - 原话：*"Developers should be able to understand the abstraction provided by a module without reading any code other than its externally visible declarations. The only way to do this is by supplementing the declarations with comments."* `[PDF p.107]`；*"The only way to describe an abstraction is with comments. If you want code that presents good abstractions, you must document those abstractions with comments."* `[PDF p.116]`
   - 要点：代码本身太低层且充满实现细节，无法呈现简化视图；即使能从实现代码推导出来，也不应强迫调用者浪费时间并吞下无关信息。

3. **好注释必须处在与代码不同的细节层级 `[PDF pp.108, 111–112]`**
   - 原话：*"good comments typically explain things at a different level of detail than the code, which is more detailed in some situations and less detailed (more abstract) in others."* `[PDF p.108]`；*"Comments at the same level as the code are likely to repeat the code."* `[PDF p.112]`
   - 要点：同层级 = 复述代码；更低层 = 补充精确度（precision）；更高层 = 提供直觉与概念框架（intuition）。

4. **规范的双重作用与注释四分法 `[PDF pp.108–109]`**
   - 要点：规范（如 Javadoc、Doxygen、godoc）有两个作用：① 保持一致、易于阅读；② 倒逼你真的去写注释，避免因不知写什么而完全不写。
   - 四大注释类别：
     - **Interface（接口注释）**：紧贴类/数据结构/函数/方法声明之前，描述对外抽象、行为、参数、返回值、副作用、异常、前置条件。
     - **Data structure member（数据结构成员注释）**：紧贴实例变量/静态变量字段声明旁。
     - **Implementation comment（实现注释）**：方法内部，往往并非必需。
     - **Cross-module comment（跨模块注释）**：最罕见、最难安置，但一旦需要就极其关键。
   - 覆盖策略：前两类最重要，每个类、类变量、方法都应写注释；极少数明显到无话可说的 getter/setter 例外，但与其花精力纠结要不要写，不如全写 `[PDF pp.108–109]`。

5. **检验垃圾注释的“盲写测试” `[PDF p.110]`**
   - 原话：*"could someone who has never seen the code write the comment just by looking at the code next to the comment? If the answer is yes, ... then the comment doesn’t make the code any easier to understand."*
   - 要点：如果没看过上下文的人单凭旁边那行代码/声明就能写出这条注释，这条注释就毫无价值。正是这类废话注释让很多人误以为“注释无用”。

6. **红旗 1：Comment Repeats Code（注释复述代码）`[PDF p.111]`**
   - 原话：*"Red Flag: Comment Repeats Code — If the information in a comment is already obvious from the code next to the comment, then the comment isn’t helpful. One example of this is when the comment uses the same words that make up the name of the thing it is describing."*
   - 破解起步动作：*"A first step towards writing good comments is to use different words in the comment from those in the name of the entity being described."* `[PDF p.111]`——刻意避开实体名里的原词，用新词解释其真实含义、单位与作用范围。

7. **低层注释的 5 项精确度清单与“代码”的范围限定 `[PDF p.112]`**
   - 变量/参数/返回值声明注释应补齐 5 类不明显信息：① 单位（units）；② 边界条件是包含还是排除（inclusive or exclusive）；③ 若允许 `null`，代表什么语义；④ 若指向需释放/关闭的资源，由谁负责释放；⑤ 始终成立的不变量（invariants，如列表至少含一个元素）。
   - 关键界定：*"‘the code’ refers to the code next to the comment (the declaration), not ‘all of the code in the application.’"* `[PDF p.112]`——绝不能以“去翻全项目所有调用点就能查出来”为借口省略声明注释。

8. **变量注释法则：用名词思考，不用动词思考 `[PDF p.113]`**
   - 原话：*"When documenting a variable, think nouns, not verbs. In other words, focus on what the variable represents, not how it is manipulated."*
   - 要点：描述变量**代表什么状态/事实**，而不是罗列哪几个地方把它设为 true、哪几个地方把它设为 false；状态定义清楚了，修改逻辑自然可推导，注释也更短更稳。

9. **高层注释的三问与“抽象的本质” `[PDF pp.114–116]`**
   - 写高层注释时的自我三问 `[PDF p.115]`：
     1. *What is this code trying to do?*（这段代码想达成什么？）
     2. *What is the simplest thing you can say that explains everything in the code?*（能解释这里全部代码的最简单一句话是什么？）
     3. *What is the most important thing about this code?*（这段代码最关键的是什么？）
   - 附带收益：高层意图为读者提供了**判断代码对错的基准（basis to judge the code）** `[PDF pp.114–115]`。
   - 优秀设计师与普通工程师的区别：工程师擅长管理细节，而优秀设计师还能跳出细节做抽象，提炼概念框架 `[PDF p.115]`。
   - **“如何走到这里（how we get here）”注释** `[PDF p.116]`：解释代码被执行的高层前提/异常触发场景（尤其对只在罕见情形被调用的方法极其有用）。

10. **接口注释与实现注释的严格隔离 + 设计质量信号 `[PDF p.116]`**
    - 原话：*"It’s important to separate these two kinds of comments, so that users of an interface are not exposed to implementation details. Furthermore, these two forms had better be different. If interface comments must also describe the implementation, then the class or method is shallow."*
    - 要点：写注释本身就是设计体检工具（预告 Ch.15）：如果脱离实现就说不清接口，问题不在注释而在模块太浅。

11. **方法接口注释的 5 个必备构成 `[PDF p.117]`**
    - ① 开头 1–2 句从调用者视角描述整体行为（高层抽象）；
    - ② 精确描述每个参数与返回值，含参数约束与参数间依赖（低层精确度）；
    - ③ **副作用（side effects）**：不影响返回值但改变系统未来行为的一切后果（修改内部数据结构、写文件系统等）；
    - ④ 可能抛出的所有**异常（exceptions）**；
    - ⑤ 调用前必须满足的**前置条件（preconditions）**（应尽量减少，但残余的必须写明）。

12. **红旗 2：Implementation Documentation Contaminates Interface（实现文档污染接口）`[PDF p.122]`**
    - 原话：*"Red Flag: Implementation Documentation Contaminates Interface — This red flag occurs when interface documentation, such as that for a method, describes implementation details that aren’t needed in order to use the thing being documented."*
    - 补充判据（源自 13.9 节第 4、5 题解答 `[PDF p.128]`）：
      - 性能特性若采用特殊机制（如并发请求）且用户关心性能，可在接口文档中**高层提及**；
      - 内部已完全兜底吸收的故障（如自动崩溃恢复）对调用者不可见，**不要写进接口文档**；若异常会暴露给上层，则只写**如何表现**，不写**内部如何恢复**。

13. **实现注释的核心：写 what 和 why，不写 how `[PDF pp.123–124]`**
    - 原话：*"The main goal of implementation comments is to help readers understand what the code is doing (not how it does it)."* `[PDF p.123]`
    - 规则：短方法不写实现注释；长方法在主要代码块前写高层摘要、复杂循环前写单次迭代摘要；棘手代码或 bug fix 写 why，且可引用缺陷单号（如 `Fixes RAM-436`）避免文档重复（预告 Ch.16）；作用域仅几行的局部变量不写，跨度大的重要局部变量按“代表什么”来写。

14. **跨模块设计决策的安置困境与权衡 `[PDF pp.124–127]`**
    - 要点：跨模块决策复杂、微妙、极易出 bug，最大挑战是**可发现性（discoverability）**。有天然修改入口就放入口处（且放编辑热点位置）；没有时可单点集中写进 `designNotes` 并在各相关代码留指针注释，避免多处复制导致漂移，但需警惕远离代码而过时的风险。

15. **“显而易见”的唯一裁判是初读代码的人 `[PDF p.127]`**
    - 原话：*"‘obvious’ is from the perspective of someone reading your code for the first time (not you)."*；*"if a reader thinks it’s not obvious, then it’s not obvious."*
    - 评审铁律：代码评审中如果评审者觉得某处不明显，**不要争辩**，而要搞清困惑点，用更好的注释或更好的代码消除它。

---

### 3. 书里给的具体做法、步骤与案例

#### A. 具体操作流程与写作套路
1. **建立规范**：优先沿用语言生态的文档编译格式（Java → Javadoc、C++ → Doxygen 如 `\param`/`\return`、Go → godoc）；无标准工具时借用相近语言规范 `[PDF pp.108, 118]`。
2. **注释前自检三步**：
   - 写完先做“盲写测试”：陌生人只看旁边声明能否写出同样的话？能则删改 `[PDF p.110]`。
   - 换词检查：是否照搬了变量/方法名里的词？换成解释含义、单位、边界的词 `[PDF p.111]`。
   - 层次检查：对声明向下挖精确度（5 项清单 + 名词化）；对代码块与接口向上提抽象（三问法 + 概念框架 + 触发前提）`[PDF pp.111–116]`。
3. **接口文档撰写步骤**：
   - **类级**：写整体能力 + 每个实例代表什么 + 关键限制（如单线程）+ 必要时给一个深类的多方法协作使用示例，不写内部 RPC/私有配置/显而易见的 `#include` `[PDF pp.116–117, 121]`。
   - **方法级**：按“1–2 句调用者视角行为 → 参数与返回值精确约束 → 副作用 → 异常 → 前置条件”组织，剥离内部实现机制到方法体内部 `[PDF pp.117–118, 122–123]`。
4. **实现注释写法**：短方法留白；长方法按 `// Phase 1: ...` 划块；复杂循环前写 `// Each iteration of the following loop ...`；bug fix 用 `// Fixes RAM-436, ...` 外链缺陷库 `[PDF pp.123–124]`。
5. **跨模块决策落地双路径**：
   - **路径 1（有天然中心点）**：把编号联动清单直接写在必改声明的**最末尾**（新增条目紧挨清单，必被看见）`[PDF pp.125–126]`。
   - **路径 2（无中心点）**：建中心文件 `designNotes` 按主题分节写清根因与方案，在所有相关代码处放一行短指针 `// See "Zombies" in designNotes.` `[PDF pp.126–127]`。

#### B. 书中全部工程案例与正反对比

| 编号 | 场景/案例 | 反例（问题） | 正例/改法（改进点） | 页码 |
|---|---|---|---|---|
| 1 | 某研究论文指针拷贝/锁检查片段 | `ptr_copy = get_copy(obj) # Get pointer copy` 等逐行复述 7 条注释 | 仅 `# Locked by current ctx` 有一点非显而易见的线程含义，其余全无价值 | `[PDF p.109]` |
| 2 | Java Swing 滚动条与光标初始化 | `// Add a horizontal scroll bar`、`// Add a vertical scroll bar`、`// Initialize the caret-position related values` | 前两者代码已自明应删除；第三处需要真正有用的细节而非空话 | `[PDF pp.109–110]` |
| 3 | 同词复述三连（`getNormalizedResourceNames`、`downCastParameter`、`textHorizontalPadding`） | `"Downcast PARAMETER to TYPE."` 只比声明多了一个 `"to"`；`textHorizontalPadding` 只重复 `"horizontal padding"` | 改写 `textHorizontalPadding` 为 `"The amount of blank space to leave on the left and right sides of each line of text, in pixels."`——补单位（pixels）、左右双侧、解释 padding 本意 | `[PDF pp.110–111]` |
| 4 | 缓冲区偏移 `uint32_t offset` | `// Current offset in resp Buffer`（“current”含糊） | `// Position in this buffer of the first object that hasn't been returned to the client.`（精确定义指向首个未返回对象） | `[PDF pp.112–113]` |
| 5 | 文档行宽统计 `TreeMap` | `lineWidths` + 含糊注释（分不清 key/value、像素/字符） | 改名 `numLinesWithLength`（`length` 暗示字符数），注释写明 `<length, count>`、包含换行符、且无该长度行时无条目 | `[PDF pp.112–113]` |
| 6 | Raft Follower 心跳标志 `receivedValidHeartbeat` | 动词式描述：哪处 `Toggled to TRUE`、哪处 `Toggled to FALSE`（镜像代码结构） | 名词式描述：`"True means that a heartbeat has been received since the last time the election timer was reset. Used for communication between the Receiver and PeriodicTasks threads."` | `[PDF p.113]` |
| 7 | RAMCloud 寻找可复用 `readRpc` 的循环 | 低层复述 `LOADING`、`session`、`maxPos`，看不出整体意图 | 高层概括：`// Try to append the current key hash onto an existing RPC to the desired server that hasn't been sent yet.`——一次解释几乎所有条件并给出正确性评判基准 | `[PDF pp.114–115]` |
| 8 | 未处理 `PKHash` 重分配循环 | —（正面示范） | 2 句黄金组合：第 1 句解释 **why / how we get here**（不在服务器/崩溃/响应空间不足），第 2 句抽象概括 **what**（标记未处理哈希以便重分配新 RPC） | `[PDF pp.115–116]` |
| 9 | 类接口注释 `public class Http` | —（正面示范） | 写清职责（服务端 HTTP 接口）、实例语义（每个实例对应一个 socket）、限制（单线程一次处理一个请求），零实现细节 | `[PDF pp.116–117]` |
| 10 | 方法接口注释 `Buffer::copy`（Doxygen） | —（正面示范） | 明确参数约束（`dest` 至少容下 `length` 字节）与边界处理（越界截断、无重叠返回 0，呼应 Ch.10 定义掉错误），不提内部扫描数据结构 | `[PDF pp.117–118]` |
| 11 | 分布式存储类 `IndexLookup`（含 5 题测试） | 原版泄露 `LookupIndexKeys`/`IndexedRead` RPC 名、3 个私有常量、废话 `#include "IndexLookup.h"` 和 `"by providing all necessary information"` | 新版仅说清用途（按索引范围查询）、实例含义（单次查询）和协作调用序列；5 题答案：消息格式(No)、比较函数(Yes)、服务端索引结构(No)、是否并发请求(Possibly—高层性能提示)、崩溃恢复机制(No—已自动恢复对用户透明) | `[PDF pp.118–122, 128]` |
| 12 | `IndexLookup::isReady()` 方法注释 | 原版塞入 `DCFT` 模块、`"rule-based approach"`、`getNext` 的 while 循环实现，且 `RESULT_READY` 晦涩 | 新版说清调用者契约：返回 `true` 意味着下次 `getNext` 不阻塞（有对象或已到末尾）；且必须直接或经 `getNext` 调用它才能推进进度 | `[PDF pp.122–123]` |
| 13 | RAMCloud `Status` 枚举（跨模块有中心点） | 改一个错误码牵动 C++/Java 多文件易漏 | 在 `Status` 枚举**末尾**放 `(1)`–`(7)` 编号更新清单（`STATUS_MAX_VALUE`、`Status.cc`、`ClientException.h/.java`、`Status.java` 等），正好卡在开发者追加新码的位置 | `[PDF pp.125–126]` |
| 14 | RAMCloud 僵尸服务器 `Zombies`（跨模块无中心点） | 多处复制易过时，放单处找不到 | 在集中文档 `designNotes` 写 `Zombies` 专节（阐明替换后陈旧读与恢复期写丢失两种不一致及两项中和技术），各相关代码写 `// See "Zombies" in designNotes.` | `[PDF pp.126–127]` |

---

### 4. 与本项目（《无限原野》infinite-world）的关系

> 严守亮圳红线：**只许删和修，不新增门禁或审查层**、不准硬编码、不干预正在跑的 `SLIM-1B`、需要产品决策的标「产品拍板」。

#### （1）可借鉴
1. **用“接口注释 vs 实现注释分离”体检 64 个规则模块和 L0 内核的浅模块问题**
   - 现状痛点：仓库在 `server-plugin/rules/` 铺了 64 个文件，但存在大量 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩；像 `server-plugin/kernel/errors.mjs` 的文件头与 JSDoc 中，混杂了大量内部实现细节与历史审批/体检溯源（如 `块 2 体检 K2-49`、`交李白裁定前不吞错`、`卷二 §2.7 :631` 行号引用），触发了本章红旗 **Implementation Documentation Contaminates Interface** `[PDF p.122]`。
   - 借鉴做法：后续修改已有内核或规则文件时（**只删和修，不设新门禁**），顺手把暴露给调用者的 JSDoc 清洗为纯契约（行为、参数精确单位/范围、副作用、抛出的错误码、前置条件），把内部实现机制和历史裁定出处移入函数体内或直接删掉已失效的考古注释。一旦发现某个导出函数“不写内部实现就写不出接口注释”，这就是它属于浅模块/应合并删除的直接信号。
2. **用“低层精确度 5 项清单 + 名词化原则”堵住规则引擎的数据语义坑**
   - 现状痛点：`feat/s2-n1` 曾发生“第 6 天全城渴死”（因 60+ 种食饮缺 `material`）及多次测试按误差反算断言，根源之一正是字段/参数语义（单位、缺省值含义、边界开闭、钱物/库存守恒不变量）在代码与数据契约处说得含糊，多 AI 换班时各自脑补。
   - 借鉴做法：在关键领域模块（如 `server-plugin/rules/economy/ledger.mjs` 双分录账本、`server-plugin/rules/body/` 消耗/死亡、`server-plugin/rules/sim/sim-tiers.mjs` 分层模拟、`server-plugin/kernel/rx.mjs` 表达式求值）的字段与函数签名旁，明确补全**单位（克/毫升/文钱/游戏日）**、**开闭区间**、**`null`/缺省语义（缺失字段代表 0 还是拒收/不可食用）**和**不变量（借贷必平、质量体积守恒）**，且用“名词”定义状态含义而非复述调用流程。
3. **用“陌生初读者视角 + 评审不争辩”对抗多 AI 会话失忆**
   - 现状痛点：项目由多模型/多会话轮班开发（主会话 + Sonnet/DeepSeek/Opus/Gemini），每个新会话本质上就是 Ousterhout 所说的“**第一次读这段代码的人**”`[PDF p.127]`。
   - 借鉴做法：后续修 bug 或接通真实玩法切片时，把新会话读不懂的地方直接当作“不显而易见”的证据，当场修代码或补高层意图/“how we get here”注释（例如 `sim-tiers.mjs` 为何跳过远距离聚落精细结算、某条异常路径在什么世界状态下触发），而不是靠在外部再叠一份规矩文档去解释。

#### （2）可复用
1. **RAMCloud `Status` 枚举末尾清单模式 → 直接复用到 `server-plugin/kernel/error-codes.mjs` 与 `world/` 关键注册点**
   - 事实对照：`server-plugin/kernel/error-codes.mjs` 正是《无限原野》里与 RAMCloud `Status` 枚举高度同构的封闭错误码注册表（也是全项目唯一的机读错误码源）。目前文件顶部堆了大量历次勘误与废止旧码的考古说明，却未必在开发者追加新码的位置给出简明联动清单。
   - 直接复用：修该文件时，把顶部过时的考古碎念精简，在枚举列表**末尾**（或对应数据注册入口的编辑处）保留简短的编号联动注释（例如新增错误码或新增基础动作/维度时还需同步改动哪几个真文件），既提升跨模块可发现性，又**零新增门禁脚本**。
2. **`// See "<Topic>" in designNotes` 轻量指针模式 → 清理“多份规矩互抄打架”的复用方案**
   - 现状痛点：`docs/统一底层设计/`（35 卷 5.4 万行）、`docs/审查/现行有效裁定.json`（126 条）、`CLAUDE.md`、`docs/派活卡头规矩.md` 以及代码注释之间存在大量重复抄写与行号引用（如 `卷二 §2.7 :631`），一改卷文行号就全部漂移失效。
   - 直接复用：对真正跨模块的核心不变量（如确定性重放 `saveDigest`、双分录钱物守恒、分层模拟 `sim-tiers` 与全城口粮结算边界），**只保留单一事实来源的精简主题节**，代码里只放按**主题名**（而非脆弱的 markdown 行号）指向的短注释 `// See "<主题>" in ...`，把各处重复抄写的段落删掉。
3. **方法级 JSDoc 5 要素模板 + 循环/阶段块高层注释模板**
   - 可直接在修改 `server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot`）、`server-plugin/kernel/transaction.mjs`、`server-plugin/rules/gen/materialize.mjs` 等核心入口与长流程函数时复用：对外 JSDoc 写清“行为 + 参数/返回精确语义 + 状态副作用 + 错误码 + 前置条件”，长流程内用 `// Phase N:` 和 `// Each iteration ...` 标出高层阶段意图。

#### （3）不适用/需警惕及理由
1. **警惕“每个类、每个变量、每个方法都写注释”的机械教条化 `[PDF pp.108–109]`**
   - 理由：Ousterhout 建议“与其纠结要不要写，不如全写”，但在**多 AI 协作**的《无限原野》里，这条建议如果不加节制，极易诱发 AI 为了“交差”批量生成复述代码名的水注释（直接踩中本章红旗 1），膨胀噪音并拖垮上下文窗口。本项目应严格执行“**不废话优先于全覆盖**”，只写代码表达不出来的契约、单位、不变量与高层意图。
2. **坚决禁止把本章规范变成新的静态检查门禁或验收项（红线约束）**
   - 理由：本书 13.1 推荐采用 Javadoc/Doxygen 等工具规范，按项目过往惯性，极易衍生出“新增 JSDoc 覆盖率检测器 / 新增 `E-DOC-*` 错误码 / 写入 `tools/accept/` 门禁”的官僚冲动。这**直接违反亮圳 2026-11-29 硬规矩（只许删和修，不新增门禁或审查层）**，且会干扰正在跑的 `SLIM-1B` 瘦身。注释规范只作为写/修代码与审 diff 的人工/AI 工程共识，绝不写进机器门禁。
3. **警惕 `designNotes` 演变成第 36 卷先期设计文档 `[PDF pp.126–127]`**
   - 理由：Ousterhout 自己都在 p.127 明确警告 `designNotes` 远离代码、极易随演进而过时。而《无限原野》已经吃过“35 卷 5.4 万行先期设计脱离真实可玩切片”的巨亏。因此绝不能为了模仿 `designNotes` 而另起炉灶写大部头新文档；若要做跨模块主题索引，只允许在现有精简文档上做**删减合并**，且只记录已经跑在真实代码里的跨模块约束。
4. **“代码里注释引用缺陷单/卷文行号”需谨慎裁剪 `[PDF p.124]`**
   - 理由：书中举例 `Fixes RAM-436` 依赖稳定可查的 bug tracker；而本项目代码中大量引用临时卡号、聊天裁定 ID（如 `msg_82485b7f7ab7`）或易变的 markdown 行号（如 `:631`），这些在长期演进中会迅速变成死链噪音。只在确有持久化归档且真的解释了“反直觉 bug why”的地方简短说明原因本身，优先写清世界规则/技术根因，而非甩一个日后查不到的裁定编号。
5. **涉及玩家可见文案/世界内拒绝原因的说明不属于代码注释（需区分与「产品拍板」）**
   - 理由：本章讨论的是面向开发者的代码注释；而在《无限原野》中，“做不到时给世界内原因、不说不支持”属于面向玩家的世界数据与表现层设计（`world/` 与 `client/`）。若清理 `E-ACT-WRITER-NOT-READY` 等旧桩并重构动作失败的对外语义边界，具体哪些失败映射成何种世界内叙事反馈，属于产品体验边界，需标明**「产品拍板」**，不可仅靠程序员注释糊弄过去。

---

<!-- unit:u08 pages:129-151 -->

# 《A Philosophy of Software Design (1st Edition, 2018)》逐页精读：u08（Ch.14–17，PDF pp. 129–151）

> **文本完整性与页码说明**：本单元原文为 PDF 第 129–151 页（共 23 页），涵盖第 14–17 章，文字清晰完整，无 OCR 错字或截断。原文抽取文本仅标出 `PDF_PAGE 129 / 188` 至 `151 / 188`，未保留原书页眉/页脚印刷页码（仅 PDF p.143 正文内有一处交叉引用 `"on page 15"`）；为杜绝编造，下文统一精确标注 `[PDF p.xxx]`。

---

## Chapter 14: Choosing Names（PDF pp. 129–136）

### 1. 本章具体在讲什么
本章讨论软件设计中最容易被低估的一环——为变量、方法及其他实体命名。全章按“痛点引入 → 命名本质 → 两大核心属性 → 异见辨析 → 投资心态总结”展开：
- **开篇定位（PDF p.129）**：指出好名字本身就是一种文档，能降低理解成本、减少额外文档需求并帮助发现错误；坏名字则增加复杂度、制造歧义并引发 bug。命名完美印证了“复杂性是渐进累积的（complexity is incremental）”——单个平庸的名字影响甚微，但系统里有成千上万个变量，全部起好名字将显著改善可维护性。
- **14.1 坏名字如何酿成大 bug（PDF pp.129–130）**：以作者亲历的 Sprite 分布式操作系统六个月疑难数据损坏 bug 为开场，说明哪怕一个“听起来还算接近”的名字（`block`），也会在读者脑中制造思维盲区并导致严重事故，批判开发者“取第一个差不多能对上的名字就凑合”的惰性。
- **14.2 营造心智图像（Create an image，PDF pp.130–131）**：提出命名的目标是“在读者脑中建立关于该实体本质的图像”，既说明它是什么，也说明它不是什么；把命名上升为一种抽象形式，并指出字数上限（超过两三个词就显笨重）。
- **14.3 名字必须精确（Names should be precise，PDF pp.131–133）**：阐述好名字的第一属性“精确性”。列举五组反例与改写（太泛、布尔值非谓词、哨兵常量无语义、无返回值方法里叫 `result`），引出**红旗：模糊名称（Vague Name）**；随后给出两类边界例外（短循环中的 `i`/`j`、以及反面错误“过度具体”如 `selection`）；最后指出“起不出好名字”本身就是设计缺陷信号，引出**红旗：难以命名（Hard to Pick Name）**。
- **14.4 一致地使用名字（Use names consistently，PDF p.134）**：阐述好名字的第二属性“一致性”，给出一致性的三条硬性要求，并说明同类多变量（加区分前缀）与嵌套循环（固定 `i`/`j` 层级）的命名规范。
- **14.5 不同意见：Go 风格指南（A different opinion: Go style guide，PDF pp.134–136）**：正面回应 Go 社区推崇极短/单字母命名的观点（引用 Andrew Gerrand 的演讲与 `RuneCount` 对比代码），指出 Go 文化里一词多义缩写（如 `ch`、`d`）的隐患，确立“可读性由读者而非作者评判”的标准，同时认同 Gerrand 关于“声明与使用距离越远，名字应越长”的规律。
- **14.6 小结（PDF p.136）**：将命名归结为第 3 章的“投资心态（investment mindset）”——初期拒绝平庸名字虽费时挫败，但练成技能后几乎不花额外时间就能持续收获清晰度与少 bug 的红利。

### 2. 核心观点、原则与原话要点（附页码）
- **命名是被低估的设计核心，且体现复杂性的渐进累积** `[PDF p.129]`：*"Good names are a form of documentation"*（好名字本身就是一种文档）；*"Name choice is an example of the principle that complexity is incremental."* 单个平庸名字无伤大雅，但数千个变量的命名质量叠加起来决定系统整体复杂度与可管理性。
- **不要满足于“差不多接近”的名字** `[PDF p.130]`：*"you shouldn't settle for names that are just 'reasonably close'. Take a bit of extra time to choose great names, which are precise, unambiguous, and intuitive."* 哪怕 `block` 并非很差的名字，仅仅因为“差不多”而未区分语义，就足以引发长达半年的排查灾难。
- **命名目标是营造心智图像，且命名本身是一种抽象** `[PDF pp.130–131]`：*"create an image in the mind of the reader about the nature of the thing being named."* 好名字要同时传达实体**是什么**以及**不是什么**；核心自检问题：在脱离声明、文档和调用上下文、仅孤立看到该名字时，读者能猜得多准？
- **长度与信息密度平衡** `[PDF p.130]`：超过两三个词的名字会变得笨重（*"names become unwieldy if they contain more than two or three words"*），难点在于用极少词汇抓住最核心特征、舍弃次要细节。
- **好名字的两大属性：精确（precision）与一致（consistency）** `[PDF p.131, p.134]`：最常见的命名毛病是过于宽泛/模糊，导致读者产生错误假设。
- **布尔变量命名通则** `[PDF p.132]`：*"as a general rule, names of boolean variables should always be predicates."*（布尔变量名应始终是谓词），让读者一眼能猜出 `true`/`false` 各自的含义。
- **红旗：Vague Name（模糊名称）** `[PDF p.132]`：*"If a variable or method name is broad enough to refer to many different things, then it doesn’t convey much information to the developer and the underlying entity is more likely to be misused."*（如果变量或方法名宽泛到可指代多种不同事物，它传达的信息就很少，底层实体更容易被误用。）
- **精确性的两类例外** `[PDF p.133]`：
  1. 跨度仅几行、一眼能看全使用范围的短循环，可用 `i`/`j`；若循环长到一屏看不全或含义不易推知，必须改用描述性名称。
  2. 名字也可能**过于具体（too specific）**，误导调用者以为适用范围比实际更窄（如把任意文本范围参数叫 `selection`）。
- **红旗：Hard to Pick Name（难以命名）** `[PDF p.133]`：*"If it’s hard to find a simple name for a variable or method that creates a clear image of the underlying object, that’s a hint that the underlying object may not have a clean design."*（若很难找到一个既简短又能建立清晰心智图像的名字，说明底层对象设计不干净，例如把多种职责塞进了一个变量，应重新拆分。）
- **命名一致性的三条硬性要求** `[PDF p.134]`：
  1. 对给定用途始终使用同一常用名；
  2. 绝不将该常用名用于该用途之外的任何事物；
  3. 确保该用途足够狭窄，使得所有同名变量都具备相同行为（Sprite 的 `block` 正是违反了第 3 条）。
- **可读性由读者而非作者裁定** `[PDF p.136]`：*"readability must be determined by readers, not writers."* 若读者频繁抱怨极短命名晦涩难懂（作者指出网上搜 `"go language short names"` 就有不少抱怨），就应加长；反之亦然。
- **作用域距离与名称长度正相关** `[PDF p.136]`：作者赞同 Andrew Gerrand 的论断：*"The greater the distance between a name’s declaration and its uses, the longer the name should be."*（名称声明与使用处相距越远，名字应越长。）
- **好名字让首次直觉猜对，且命名能力是一种复利投资** `[PDF p.136]`：*"when someone encounters the variable for the first time, their first guess about its behavior, made without much thought, will be correct."*（衔接第 3 章投资心态：练熟后选好名字几乎零额外耗时，几乎免费享受红利。）

### 3. 书里给的具体做法、步骤与案例
- **核心工程事故案例：Sprite 分布式操作系统文件清零 bug** `[PDF pp.129–130]`：
  - 现象：1980 年代末至 1990 年代初，文件偶尔无故出现某个数据块全变成 0，极难复现；多名研究生排查无果放弃，作者认为“未解的 bug 是不可容忍的个人侮辱（*intolerable personal insult*）”，亲自花 6 个月插桩定位。
  - 根因：文件系统把磁盘物理块号和文件内逻辑块号都命名为 `block`；某处将持有逻辑块号的 `block` 传给了需要物理块号的上下文，覆盖了无关磁盘块。多人审读代码都因名字造成的“思维定势（mental block）”下意识认为它就是物理块号。
  - 改法：严格区分命名为 `fileBlock` 与 `diskBlock`。
- **五组精确命名正反对比案例（多源自学生项目）** `[PDF pp.131–133]`：
  1. 方法名过泛：`int IndexletManager::getCount()` → 改为 `getActiveIndexlets` 或 `numIndexlets`（不看文档即可知数的是什么）。
  2. 坐标变量过泛：GUI 文本编辑器用 `x`、`y` 表示字符在文件中的位置（易与屏幕像素坐标混淆）→ 改为 `charIndex`、`lineIndex`。
  3. 布尔值不直观：`private boolean blinkStatus = true;`（`status` 看不出 `true` 代表什么，`blink` 看不出什么在闪）→ 改为 `private boolean cursorVisible = true;`（将次要的“为什么会不可见/闪烁原因”留给注释说明）。
  4. 常量语义缺失：共识协议中 `private static final String VOTED_FOR_SENTINEL_VALUE = "null";`（只说明是特殊哨兵值，未说明特殊含义）→ 改为 `NOT_YET_VOTED`。
  5. 误导性 `result`：在**无返回值**的方法里使用变量 `result`（既误导为返回值，又无业务含义）→ 改为 `mergedLine` 或 `totalChars`。但若方法**确实有返回值**，用 `result` 承接最终返回值则是合理的。
  6. 参数名过度具体：`void delete(Range selection)` 暗示只能删 UI 选区，实际可删任意文本范围 → 改为 `void delete(Range range)`。
- **一致性命名具体技巧** `[PDF p.134]`：
  - 同类多个变量：保留公共基名 + 区分前缀，例如复制文件数据时的 `srcFileBlock` 与 `dstFileBlock`。
  - 嵌套循环：固定外层用 `i`、内层用 `j`，让读者无需多想即可安全推断层级。
- **Go 语言 `RuneCount` 长短命名对比案例** `[PDF pp.134–136]`（注脚 1：`https://talks.golang.org/2014/names.slide#1`）：
  - Andrew Gerrand 主张短名（`"long names obscure what the code does"`）：`func RuneCount(b []byte) int` 内用 `i, n := 0, 0` 和 `size`；对比长名版 `buffer`、`index`、`count`。
  - 作者实测指出长名版丝毫不更难读，且 `count` 比 `n` 省去了顺着代码反推变量含义的步骤；更尖锐地指出 Go 社区习惯让同一短名身兼数职——`ch` 既指 character 又指 channel，`d` 既指 data、difference 又指 distance——重演 `block` 式歧义风险。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**
  - **消除多尺度/多含义变量的双义陷阱（对标 `block` 事故）**：《无限原野》涉及大量容易重名混淆的同类概念——例如 `server-plugin/rules/place/`（`heightfield.mjs`、`grid-geom.mjs`、`zone.mjs`）与 `travel/`（`circle.mjs`、`position.mjs`）中的世界坐标、格点索引、聚落圈层、区域句柄；`economy/`（`ledger.mjs`、`valuation.mjs`、`price.mjs`）中的账面数量、单价、估值、结算额；`kernel/handles.mjs` 与 `dimensions.mjs` 中的各类句柄与维度键。必须严格遵守“窄用途 + 一名一义”，杜绝泛用 `id`/`pos`/`val`/`amount`/`status` 导致跨会话 AI 误传参数。
  - **用 `Hard to Pick Name` 红旗反查 64 个规则模块与孤岛导出**：当前 `server-plugin/rules/` 存在大量 0 生产调用的孤岛导出与过早横向抽象的浅模块；清理或重构时，凡是很难用 2–3 个词清晰命名的函数或中间变量，直接视作拆分不当或多余封装的信号，优先合并/删除。
  - **面向“AI 读者”的孤立可读性**：本项目由主会话 + Sonnet/DeepSeek/Opus/Gemini 多会话接力开发，接班 AI 往往只读局部文件片段而不看 35 卷文档；“孤立看名字就能建立准确心智图像”与“声明与使用距离越远名字越长”的原则对降低 AI 幻觉和误改极具实效。
- **可复用**
  - **一致性三原则 + 区分前缀法（`src...`/`dst...`）**：在修改 `server-plugin/rules/economy/ledger.mjs`（双分录借贷/流转双方）、`social/holdings.mjs`、`travel/position.mjs`、`world/actions/core.json` 时，可直接统一成套前缀与公共基名，顺手在改到的文件里修齐。
  - **布尔谓词化规范**：修代码时将模糊的状态布尔（如 `*Status`、`*Flag`）直接改为清晰谓词，减少跨模块反转语义的隐蔽 bug。
- **不适用/需警惕及理由**
  - **严禁把命名规则做成新的静态检查器或审查层**：项目已有高达 6.2 万行的治理工具（本体仅 1.4 万行），且亮圳 2026-11-29 硬规矩明确要求**只许删和修，不新增门禁或审查层**，更不得借命名治理干扰正在跑的 `SLIM-1B`。
  - **警惕随意重命名持久化/重放相关字段与领域核心概念**：`server-plugin/kernel/save.mjs` 涉及确定性重放（`saveDigest` 逐字节一致）以及 700+ 既有测试，盲目批量改名得不偿失；若涉及 `world/ontology/dimensions/*.json`、`world/actions/core.json` 中面向玩家或决定世界观本体语义的核心术语改名，必须交由**「产品拍板」**。
  - **不采纳 Go 式极短单字母文化**：在 64 个规则模块 + 多模型换班的环境下，单字母缩写会放大理解偏差；但对 3–5 行内的短循环索引 `i`/`j` 亦无需教条式强行拉长。

---

## Chapter 15: Write The Comments First（PDF pp. 137–141）

### 1. 本章具体在讲什么
本章副标题为 *(Use Comments As Part Of The Design Process)*（将注释用作设计过程的一部分），反驳“代码写完稳定后再补注释”的行业惯性，提出“先写注释、再填实现”的工作法：
- **15.1 拖延的注释就是糟糕的注释（Delayed comments are bad comments，PDF pp.137–138）**：剖析开发者推迟写注释的表面借口（代码还在变，怕返工）与真实心理（把文档当苦差事），指出拖延必然导致两种结局——要么彻底不写、积重难返，要么事后应付式补写，因心智已抽离、设计记忆模糊，只能照着代码复述一遍，漏掉最关键的设计意图。
- **15.2 先写注释（Write the comments first，PDF pp.138–139）**：给出为新类编写注释与代码的完整五步法以及实现中新增成员时的同步节奏，强调“代码写完时注释同步完成、零积压”，并阐述第一个好处——产出更高质量的注释。
- **15.3 注释是设计工具（Comments are a design tool，PDF pp.139–140）**：点出本章最核心论点——先写注释的最大收益不是文档本身，而是**倒逼出更好的系统设计**。将注释比作“复杂性的煤矿金丝雀”，关联第 4 章的“深类（deep classes）”理念，引出**红旗：难以描述（Hard to Describe）**，并补充了“注释必须完整且清晰才能充当复杂度指示器”的前提条件。
- **15.4 早期注释是有趣的注释（Early comments are fun comments，PDF p.140）**：从开发者心理体验说明，早期设计阶段用最简洁的文字打磨抽象是极具成就感的乐趣，与战略性编程目标一致。
- **15.5 早期写注释很贵吗？（Are early comments expensive?，PDF p.140）**：用粗略量级估算反驳“返工成本高”的担忧，指出敲代码和注释总计不到总开发时间的 10%，写注释最多占 5%，拖延省不下多少时间，反而因为先写注释能提前稳住抽象、减少代码返工，总体上甚至可能更快。
- **15.6 小结（PDF p.141）**：号召读者亲身尝试并坚持足够长的时间去体会它对注释质量、设计质量与开发乐趣的影响，并欢迎向作者反馈实践结果。

### 2. 核心观点、原则与原话要点（附页码）
- **把文档拖到编码与单测之后，是制造烂文档最稳妥的方法** `[PDF p.137]`：*"Many developers put off writing documentation until the end of the development process, after coding and unit testing are complete. This is one of the surest ways to produce poor quality documentation."*
- **别高估自己的事后自律** `[PDF pp.137–138]`：拖延的真实动机常是把注释视作苦差事（*drudge work*）；就算你以为自己有自律回头补写（*"and don’t fool yourself: you probably don’t"*），届时思维已抽离（*checked out mentally*）、设计记忆模糊，写出来的只能是照搬代码的敷衍注释。
- **先写注释的三大收益** `[PDF pp.138–140]`：
  1. **更好的注释**：设计考量记忆犹新；在写方法体前先写接口注释，能聚焦抽象与接口而不被实现细节分散注意力；后续编码与测试过程会持续发现并修正注释问题。
  2. **更好的系统设计（最重要）**：*"Comments provide the only way to fully capture abstractions, and good abstractions are fundamental to good system design."*（注释是完整捕捉抽象的唯一途径，而好抽象是好系统设计的基石。）尽早抓住实体本质，否则只是在瞎凑代码（*"otherwise you are just hacking code"*）。
  3. **写注释变得有趣**：在最享受的早期构思阶段，寻找能用最少字词完整清晰表达的设计，简单的注释本身就是自豪感来源（*source of pride*）。
- **注释是复杂性的“煤矿金丝雀”** `[PDF p.139]`：*"Comments serve as a canary in the coal mine of complexity."*
  - 衔接第 4 章“深类（deep classes）”：判断接口复杂度最好的办法就是看描述它的注释。
  - 若方法接口注释短小简单却涵盖调用所需的全部信息，说明接口简洁；若必须写又长又复杂的注释才能说清，说明接口过于复杂。
  - **对比接口注释与实现可衡量深度**：*"if the interface comment must describe all the major features of the implementation, then the method is shallow."*（如果接口注释必须把实现的所有主要特征都说一遍，这个方法就是浅的。）
  - 变量同理：若一个变量需要很长注释才能说清，说明变量分解可能有问题。
- **红旗：Hard to Describe（难以描述）** `[PDF p.139]`：*"The comment that describes a method or variable should be simple and yet complete. If you find it difficult to write such a comment, that’s an indicator that there may be a problem with the design of the thing you are describing."*（描述方法或变量的注释应当既简单又完整；若很难写出这样的注释，就是设计有问题的信号。）
- **金丝雀生效的前提** `[PDF p.140]`：只有当注释既**完整**又**清晰**时，它才能充当复杂性指标；漏掉关键调用信息或晦涩难懂的简短注释无法反映模块深度。
- **早期写注释的成本极低，甚至总体省时** `[PDF p.140]`：敲代码加注释（含修改）总耗时不大可能超过总开发时间的 **10%**；即便注释占代码行数一半，也仅约 **5%**。拖延只能省下这 5% 中的一小部分；相反，先写注释能让抽象在动笔写实现前更稳定，减少编码返工，总耗时可能反而更短。

### 3. 书里给的具体做法、步骤与案例
- **新类“先写注释”五步标准流程** `[PDF p.138]`：
  1. 先写该类的**类接口注释**（class interface comment）。
  2. 再写最重要公共方法的**接口注释与函数签名**，但**方法体留空**。
  3. 围绕这些注释**反复迭代**，直到基本结构感觉顺手合理。
  4. 写出最重要**类实例变量的声明与注释**。
  5. 最后才**填充方法体**，并按需补充实现注释。
- **实现过程中新增成员的同步规程** `[PDF p.138]`：
  - 在填方法体过程中发现需要额外方法 → 先写新方法的接口注释，再写方法体。
  - 发现需要额外实例变量 → 声明变量的同时直接写完其注释。
  - 交付状态：代码写完即注释写完，永远不留未写注释的积压债务（backlog）。
- **成本估算反证（Back-of-the-envelope calculation）** `[PDF p.140]`：
  - 总开发时间中真正花在键盘输入代码+注释（含修改）的比例 ≤ 10% → 假设注释占总行数 50% → 写注释总成本 ≤ 5% → 推迟注释避免返工所省下的只是 5% 的一个零头，远不如提前稳定抽象、减少实现返工带来的收益。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**
  - **用“先写精简接口注释”治《无限原野》的“浅模块与大文档脱节”双病**：本项目曾先写 35 卷 5.4 万行宏观设计，再横向铺出 64 个规则模块，却落得 `world/actions/core.json` 一度仅 2 个动作、大量模块接口臃肿或 0 调用。引入 15.3 的“煤矿金丝雀”思路：在修补或打通真实可玩竖切片（如补齐动作结算、接通 `sim-tiers.mjs`、补齐食饮 `material` 逻辑）时，把每个导出函数的契约直接压成几句清晰完整的接口注释；如果写不短、必须把内部实现全抖出来才能让调用方用对，说明该抽象太浅，应立即合并或削掉中间层。
  - **把设计契约留在代码入口而非散落在 35 卷文档里**：AI 在多工作树换班时上下文极易丢失，代码模块入口处一份简洁完整的接口注释，比翻找 `docs/统一底层设计/` 或 `docs/审查/现行有效裁定.json` 更能直接约束下一班 AI 不写跑偏。
- **可复用**
  - **15.2 五步法的轻量改版**：在修补现有模块或为可玩竖切片新增规则原语时，先写导出接口的 JSDoc 注释与签名、检查能否用极简语言说清，再在**同一次改动内**填完完整实现与真实游玩验证，做到“改完代码即同步完注释、零债务”。
  - **用 `Hard to Describe` 红旗做代码精简（只删和修）的筛选器**：在清理 `server-plugin/rules/` 的冗余导出或 `kernel/`（硬上限 ≤15 文件）边界时，凡是注释必须复述实现、几乎没有信息隐藏价值的浅函数，直接内联或删除。
- **不适用/需警惕及理由**
  - **绝不可把“先写注释”变成新的审批环节或注释率门禁**：严守亮圳红线**只许删和修，不新增门禁或审查层**；绝不为此往 `tools/accept/` 添新的“注释检查 detector”，也不搞给全库 700+ 文件补刷注释的运动式返工，避免重蹈“67% 提交未碰游戏代码”的覆辙。
  - **警惕在多 AI 派活中机械套用“方法体留空”**：书中步骤 2 的“先留空方法体”是单个开发者几分钟内紧接着就填满的连续过程；若在《无限原野》的派卡体系里把它拆成“先交空签名+注释卡、后面再填实现”，就会直接复刻之前大量 `E-ACT-WRITER-NOT-READY` 桩横行的事故。任何注释先行的构思必须在同一竖切片任务内直接闭合到可运行状态。
  - **警惕 AI 生成“复述代码型”注水注释**：LLM 极擅长把 `x + 1` 翻译成 `// 将 x 加 1`；若无“简单而完整、描述抽象而非代码”的自我克制，注释只会增加噪音与维护负担。

---

## Chapter 16: Modifying Existing Code（PDF pp. 142–147）

### 1. 本章具体在讲什么
本章承接第 1 章“软件开发是迭代和渐进的”这一现实，指出成熟系统的架构往往不是靠初始设计决定的，而是由后续演化过程中的每一次修改决定的。全章围绕“如何在修改既有代码时阻止复杂性悄然渗入”展开两大主题——**战略性修改代码（16.1）**与**低成本维护注释同步（16.2–16.6）**：
- **16.1 保持战略眼光（Stay strategic，PDF pp.142–143）**：延续第 3 章的战术 vs 战略编程之辩，直指开发者修改旧代码时最常见的“最小改动”战术心态如何导致特例与依赖不断累积；提出“每次改完后，系统结构应宛如一开始就为该改动而设计”的理想标准，同时务实分析商业死线、跨团队兼容性等现实制约与折中之道。
- **16.2 维护注释：让注释紧贴代码（Keep the comments near the code，PDF pp.143–145）**：解释旧注释失真为何会摧毁读者对所有注释的信任，给出第一条维护铁律——位置邻近性。专门辨析 C/C++ 中接口注释该放 `.cpp` 实现文件而非 `.h` 头文件的理由，并给出方法内部实现注释“高层概览置顶 + 细节下沉到最窄作用域”的排版法与“距离越远越应抽象”的通则。
- **16.3 注释属于代码，不属于提交日志（Comments belong in the code, not the commit log，PDF p.145）**：纠偏“把改动缘由和微妙 bug 背景全写在 commit message 里、代码里却只字不提”的常见失误，指出未来维护者极少去翻仓库日志，不写进代码就极易被后人误删改动、重现旧 bug。
- **16.4 维护注释：避免重复（Avoid duplication，PDF pp.145–147）**：给出第二条维护铁律——每个设计决策只记录一次。分场景讲解：有显而易见单源时放变量/模块声明处；无明显单源时放 `designNotes` 文件（呼应 13.7 节）或选定主位置+其他处写短指针引用；严禁在一个模块重复记录另一模块的决策，也不必抄录外部协议或用户手册已有的文档，直接给链接/引用即可。
- **16.5 维护注释：检查 diff（Check the diffs，PDF p.147）**：给出第三条实操习惯——提交前花几分钟通扫本次变更的全部 diff，核对每处代码修改是否同步更新了注释，顺带抓出遗留调试代码和未处理 `TODO`。
- **16.6 更高层次的注释更易维护（Higher-level comments are easier to maintain，PDF p.147）**：点明一个优雅的统一性——最有用（不复述代码细节、站在更高抽象层）的注释，恰好也最不容易因为局部微调而过时，因而最省维护成本。

### 2. 核心观点、原则与原话要点（附页码）
- **成熟系统的设计主要由演化修改决定，而非初始蓝图** `[PDF p.142]`：*"It isn’t possible to conceive the right design for a system at the outset; the design of a mature system is determined more by changes made during the system’s evolution than by any initial conception."*
- **批判改旧代码时的“最小改动”战术心态** `[PDF p.142]`：开发者常出于对旧代码不熟、怕改大范围引入新 bug 的心理，问自己 *"what is the smallest possible change I can make that does what I need?"*——但每次最小补丁都在塞入特例与依赖，令系统逐步腐化。
- **战略性修改的理想标准** `[PDF p.143]`：*"Ideally, when you have finished with each change, the system will have the structure it would have had if you had designed it from the start with that change in mind."*（改完之后，系统结构应当像一开始就带着这个需求设计出来一样干净。）
- **每次修改至少让设计变好一点（不进则退）** `[PDF p.143]`：呼应第 15 页（*introduced on page 15*）的投资心态：*"Whenever you modify any code, try to find a way to improve the system design at least a little bit in the process. If you’re not making the design better, you are probably making it worse."*
- **直面商业约束，但尽可能抵抗妥协** `[PDF p.143]`：当彻底重构需 3 个月而脏补丁只需 2 小时（或会破坏多方接口兼容）时，可能不得不妥协；但仍应先自问 *"Is this the best I can possibly do to create a clean system design, given my current constraints?"*，寻找折中干净方案（如几天完成），或请主管排期事后还债；任何研发组织都应固定留出一小部分精力用于清理与重构。
- **过时注释的破坏力** `[PDF p.144]`：不准确的注释不仅误导读者，数量一多就会让读者开始**不信任系统里的所有注释**。
- **邻近原则与距离–抽象定律** `[PDF pp.144–145]`：
  - 注释离所描述的代码越远，被同步更新的概率就越低。
  - *"In general, the farther a comment is from the code it describes, the more abstract it should be (this reduces the likelihood that the comment will be invalidated by code changes)."*（注释离代码越远，就应越抽象，从而降低因代码变动而失效的概率。）
- **注释必须放在开发者最可能看到的地方（代码里，而非 commit log）** `[PDF p.145]`：*"This illustrates the principle of placing documentation in the place where developers are most likely to see it; the commit log is rarely that place."* 写提交说明时要反问：未来开发者需要这条信息吗？若需要，务必写入代码。
- **每个设计决策只记录一次，用指针替代复制** `[PDF pp.145–146]`：
  - 重复文档难以全部找齐同步更新，且过时副本不会给出任何警报，会悄悄误导读者。
  - 改用单源主注释 + 其他处短指针引用，一旦主注释被移动或删除，失链会**不言自明（self-evident）**，开发者可通过版本历史查明并修复。
- **不跨模块重述、不抄录外部已有文档** `[PDF pp.146–147]`：让读者容易*找到*所有文档，不等于你必须亲自把所有文档都*写/抄*进代码里。
- **高抽象注释兼具高价值与低维护成本** `[PDF p.147]`：虽然部分注释仍需细致精确（呼应第 13 章），但总体而言，不复述代码的高层注释仅在整体行为变化时才需修改，最有用也最易维护。

### 3. 书里给的具体做法、步骤与案例
- **现实约束下的战略折中步骤** `[PDF p.143]`：
  - 场景对比：“正确方式重构”需 **3 个月** vs “脏乱快修”需 **2 小时**。
  - 操作：先探索是否存在“几乎一样干净、只需几天”的中间方案；若死线紧迫确实只能先快修，立即向管理者争取死线后的专项返工排期，并由组织常态化预留一小部分清理重构预算。
- **C/C++ 接口注释选址案例（`.cpp` 胜过 `.h`）** `[PDF p.144]`：
  - 做法：把方法接口注释放在实现文件紧挨方法体上方，而不是放进 `.h` 头文件（后者远离代码，改实现时看不到、还要额外开文件找）。
  - 驳斥“调用者要看头文件学接口”：使用者本就不该靠直接读源码或头文件学接口，而应通过 **Doxygen**、**Javadoc** 生成的文档或 IDE 悬停提示查阅；因此注释位置应优先方便**维护代码的人**。
- **方法内部实现注释的分层写法案例** `[PDF pp.144–145]`：
  - 反例：把多阶段方法的全部细节注释堆在方法最顶部。
  - 正例：顶部仅放极简总体策略概览，各阶段细节注释下沉到紧贴对应代码块上方（最窄作用域）：
    ```
    // We proceed in three phases:
    // Phase 1: Find feasible candidates
    // Phase 2: Assign each candidate a score
    // Phase 3: Choose the best, and remove it
    ```
- **防误撤销 bug 修复的注释落位案例** `[PDF p.145]`：修复微妙问题时，不能只把缘由写在 commit message 里，必须写进相关代码注释，防止后人看不懂为何这样写而将其“顺手改回”导致旧 bug 复发。
- **跨处设计决策与外部文档的三种单源引用做法** `[PDF pp.145–147]`：
  1. 某变量在多处有微妙行为 → 集中写在**变量声明处**的注释里。
  2. 无单一显眼落脚点 → 写入 **`designNotes` 文件**（第 13.7 节），或选定最佳主位置，其他关联处写短引用：`"See the comment in xyz for an explanation of the code below."`
  3. 外部已有说明 → 实现 HTTP 协议的类只需贴规范 URL，无需在代码里重讲 HTTP；实现用户手册已说明的命令方法，接口注释只需写：`// Implements the Foo command; see the user manual for details.`；调用其他模块方法时，不写调用前解释注释，直接依赖被调方接口注释与 IDE 跳转/悬停。
- **提交前自查 diff 例程** `[PDF p.147]`：每次提交版本库前花几分钟通览全部 diff，确认每处代码改动都有对应注释更新，并清理误留的调试代码和未解决的 `TODO`。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**
  - **16.1“战略性改旧代码”与亮圳“不准硬编码”红线完全同构**：本项目的永久红线禁止为单个意图写特例分支，要求修复落在规则层或原语层；这正是 Ousterhout 反对“最小战术补丁”、要求改后“如同当初就这么设计”的直接映照。典型案例：`feat/s2-n1` 第 6 天全城渴死（60+ 种食饮缺 `material`）及 754 人推进 10.5s/天（未接 `sim-tiers.mjs`），绝不能靠特例兜底或改测试断言敷衍，必须按整体架构修通数据表与分层模拟规则层。
  - **“不进则退、每次改代码顺手变好一点”天然契合“只许删和修”**：在推进可玩竖切片时，凡是触碰到的 `server-plugin/rules/` 模块，顺手清除 0 生产调用的孤岛导出、废弃桩（如 `E-ACT-WRITER-NOT-READY`）和过时注释，让代码库随每次真实改动持续瘦身变净。
  - **16.3“放代码不放 commit log”治多 AI 换班失忆症**：《无限原野》由多会话/多模型接力，关键 bug 根因或精巧约束如果只留在 commit message、派活卡记录或某次对话日志里，下一班 AI 极大概率“顺手优化”把修复改坏（甚至重新触发确定性重放漂移）。凡是后人会踩的坑，直接用简短注释钉在对应代码旁。
  - **16.4“单源记录 + 短指针”直击多份规矩与设计卷互抄打架痛点**：当前仓库 `CLAUDE.md`、`docs/派活卡头规矩.md`、`docs/审查/现行有效裁定.json`（126 条）与 `docs/统一底层设计/`（35 卷）存在多处重复与打架；后续整理时应明确单一权威源、其余删去或改短指针，代码里也不重复抄写 `world/` 数据表定义。
- **可复用**
  - **16.2 的“顶层阶段总览 + 细节下沉”排版法**：适合直接整理长流程规则文件（如 `server-plugin/rules/gen/materialize.mjs`、`act/` 结算管线、`economy/ledger.mjs`、`place/region-bake.mjs`），减少局部改动时大段注释失效。
  - **16.5 的“提交前人工扫 diff”**：直接并入写码者与审卡人的现有收尾动作，对照“不准硬编码”红线同步检查注释是否失真、是否存在按 bug 反算断言的假绿测试或遗留调试代码。
  - **16.1 的现实折中框架**：在面对历史遗留债（64 个规则模块、700+ 测试）与尽快交付真实可玩切片之间做取舍时，优先找“几天内可落地且结构干净”的局部重构方案，重大里程碑与大重构优先级交由**「产品拍板」**。
- **不适用/需警惕及理由**
  - **警惕借“战略重构”停摆可玩切片、搞新一轮横向大重写**：本项目已经吃过先铺大架构却只有 2 个可玩动作的亏；战略性修改必须**伴随真实可玩切片增量发生**，绝不另起大规模重构专项，也绝不干预正在跑的 `SLIM-1B`。
  - **严禁把 16.5 的 diff 检查做成新的自动化门禁或审批层**：提交前扫 diff 是个人工程纪律，绝不再往 `tools/accept/` 或 CI 增加新的 diff 校验脚本或流程卡口（严守**只许删和修，不新增门禁或审查层**）。
  - **16.2 的 C/C++ `.h` 与 Doxygen/Javadoc 讨论不直接适用**：《无限原野》采用 ESM `.mjs` 与 JSON 数据表，无分离头文件；不过“注释紧贴实现代码”的底层原则在 `.mjs` 中反而更易天然落实。

---

## Chapter 17: Consistency（PDF pp. 148–151）

### 1. 本章具体在讲什么
本章系统论述“一致性（Consistency）”作为降低复杂度、让代码显而易见（obvious）的强力杠杆，按“核心价值 → 五个应用层级 → 四项保障机制 → 防矫枉过正 → 总结”展开：
- **开篇定义与双收益（PDF p.148）**：给出一致性的完整双面定义——**相似的事用相似的方式做，不同的事用不同的方式做**；阐明其两大价值：创造“认知杠杆（cognitive leverage）”加速理解，以及让基于熟悉模式的推断变得安全从而减少犯错。
- **17.1 一致性的实例（Examples of consistency，PDF pp.148–149）**：列举一致性在软件系统中的五个层级——命名、代码风格、接口、设计模式、不变量（Invariants）。
- **17.2 保障一致性（Ensuring consistency，PDF pp.149–151）**：分析多人长周期协作下为何极易失守（跨组不知情、新人无意自造冲突约定），提出四项具体保障策略：**文档化（Document）**、**强制执行（Enforce，含自动化工具与严苛的代码审查）**、**入乡随俗（When in Rome ...）**以及**不要轻改既有约定（Don’t change existing conventions）**。
- **17.3 矫枉过正（Taking it too far，PDF p.151）**：从反面警示过度追求一致性的危害——强行把本质不同的事物塞进同一命名或同一设计模式，反而破坏“看起来像 x 它就真的是 x”的信任基础，徒增复杂度。
- **17.4 小结（PDF p.151）**：再次把一致性归入“投资心态”——前期在定规矩、建检查、效仿既有模式和代码审查教学上多花一点功夫，换来全队更快更准地理解与更少的 bug。

### 2. 核心观点、原则与原话要点（附页码）
- **一致性的完整双面定义** `[PDF p.148, p.151]`：*"If a system is consistent, it means that similar things are done in similar ways, and dissimilar things are done in different ways."*（相似的事用相似方式做，**不同的事用不同方式做**——后半句常被忽略。）
- **认知杠杆与安全假设** `[PDF p.148]`：*"Consistency creates cognitive leverage"*——学会一处即可立即理解所有同类实现；同时让基于熟悉模式的直觉假设变得安全，避免“貌似相同实则迥异”导致的误判。
- **五个层次的一致性** `[PDF pp.148–149]`：
  1. **Names（命名）**：呼应第 14 章。
  2. **Coding style（代码风格）**：超越编译器限制的规范（缩进、大括号位置、声明顺序、命名、注释、禁用危险语言特性）。
  3. **Interfaces（接口）**：多实现的统一接口，懂一个实现就容易懂其余实现。
  4. **Design patterns（设计模式）**：通用问题的公认解法（如 UI 的 MVC，呼应 19.5 节），实现更快、更易工作、更直观。
  5. **Invariants（不变量）**：变量或数据结构始终为真的性质；能大幅削减代码中的特例判断并简化推理。
- **保障一致性的四根支柱** `[PDF pp.149–151]`：
  1. **Document**：全局约定放显眼处（如 Wiki），局部约定（如不变量）写进对应代码；*"If you don’t write the conventions down, it’s unlikely that other people will follow them."*
  2. **Enforce**：光靠文档人会忘，自动化提交拦截检查对**低层语法约定（low-level syntactic conventions）**尤其有效；代码审查同样用于强化与教学，作者主张 *"The more nit-picky that code reviewers are, the more quickly everyone on the team will learn the conventions, and the cleaner the code will be."*（审查者越吹毛求疵，团队学得越快、代码越干净。）
  3. **When in Rome ...（入乡随俗）**：*"The most important convention of all is that every developer should follow the old adage 'When in Rome, do as the Romans do.'"*（所有约定中最重要的一条。）
  4. **Don’t change existing conventions（不轻改旧约定）**：有“更好的点子”不足以构成制造不一致的借口；*"the value of consistency over inconsistency is almost always greater than the value of one approach over another."*（一致胜过不一致的价值，几乎总是大于某一种方案胜过另一种方案的价值。）
- **修改既有约定的双问题准入门槛** `[PDF p.151]`：
  1. 你是否掌握了旧约定建立时所不具备的**重大新信息**？
  2. 新方案是否好到**足以值得花时间把所有旧用法全部改完**？
  只有整个组织对两题都回答“是”才可升级，且改完后不得残留旧约定痕迹；总体上重新争论既有约定很少划算。
- **防矫枉过正的信任准则** `[PDF p.151]`：*"Consistency only provides benefits when developers have confidence that 'if it looks like an x, it really is an x.'"*（只有当开发者确信“看起来像 x 的东西就真的是 x”时，一致性才带来收益。）

### 3. 书里给的具体做法、步骤与案例
- **不变量（Invariant）案例** `[PDF p.149]`：存储文本行的数据结构强制维护一条不变量——每一行都以换行符结尾；由此消除大量边界特例处理，简化推理。
- **设计模式案例** `[PDF p.149]`：用户界面设计采用公认的 Model-View-Controller（MVC）模式（详见 19.5 节）。
- **自动化检查经典案例：Unix LF vs Windows CRLF 换行符事故** `[PDF p.150]`：
  - 痛点：团队横跨 Unix（`\n`）和 Windows（`\r\n`），编辑器改一行就把整文件换行符全替换，导致 diff 显示满屏变更、掩盖真实改动。虽然定了“仅用 LF”文档约定，但每次新人加入都会爆发一轮换行符污染。
  - 做法：写一个**简短的 pre-commit 钩子脚本**，提交前自动扫描所有修改过的文件，若发现回车符（CR）直接中止提交；该脚本还可手动运行，将 `\r\n` 批量修复为 `\n`。
  - 效果：立竿见影彻底消灭问题，并顺带完成了新人培训。
- **“入乡随俗”实操检查清单** `[PDF p.150]`：
  - 进入既有文件写代码前先环顾四周：public 变量与方法是否都在 private 之前？方法是否按字母排序？变量是用驼峰 `firstServerName` 还是下划线 `first_server_name`？凡看起来像约定的，一律照搬。
  - 做设计决策前先排查项目别处是否已做过同类决策，若有则直接复用相同做法。
- **既有约定升级实操流程** `[PDF p.151]`：
  - 先用双问题门槛（重大新信息？值不值得全量迁移？）取得团队共识；若通过，一次性全量更新并清除所有旧约定残留，同时仍需警惕不知情成员把旧风格重新带回。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**
  - **用“入乡随俗（When in Rome）”与“不轻改旧约定”遏制多 AI 协作的架构漂移**：《无限原野》由多种模型（Sonnet/DeepSeek/Opus/Gemini）在多工作树并行开发，最常见的内耗是不同会话各按偏好另起炉灶，导致同仓库并存多套写法。严格践行“先看同目录已有代码怎么写、照着写”以及双问题门槛，不轻易推翻既有稳定约定，能以零额外门禁成本显著降低跨会话认知摩擦。
  - **用显式不变量（Invariants）兜底核心世界规则**：项目北极星里的几条硬属性——双分录钱物守恒（`server-plugin/rules/economy/ledger.mjs`）、因果可追溯、确定性数学与重放一致（`kernel/det-math.mjs`、`save.mjs` 的 `saveDigest`）、所有规则状态变更走 L0 `transaction.mjs`/`storage.mjs`——本质上就是全系统核心不变量。把这些不变量清晰钉在对应原语代码里，能大幅削减上层规则模块的防御性特例代码，呼应亮圳“不准硬编码”红线。
  - **用 17.3“防矫枉过正”警惕伪统一抽象**：过去横向铺出 64 个规则模块、统一套重型架构模板却 0 生产调用，或者强行把不同性质的逻辑塞进同一个框架，正是违背了“不同的事用不同方式做”。修代码时应果断拆开伪统一、删掉硬凑的统一外壳。
- **可复用**
  - **双问题门槛用于评估核心数据契约变更**：当需要调整 `world/actions/core.json`、`world/ontology/dimensions/*.json` 或 `server-plugin/rules/` 的跨模块公共契约时，先问“是否有了新现实信息（如真实游玩阻塞）+ 是否值得一次性清完旧用法不留残骸”；涉及玩法与世界本体结构调整的，提交**「产品拍板」**后再一次到位迁移。
  - **以现有干净代码为活模板，而非继续叠写规矩文档**：复刻 17.2 的“就近看现有代码”习惯，直接参照 `server-plugin/kernel/` 等干净模块风格来写，同时把 `CLAUDE.md`、`docs/派活卡头规矩.md`、`docs/审查/现行有效裁定.json` 中重复冲突的旧规矩只删不增。
- **不适用/需警惕及理由**
  - **17.2 中的“写自动化检查工具拦截提交（Enforce）”与“代码审查越吹毛求疵（nit-picky）越好”在《无限原野》当前阶段明确不适用且必须警惕！** 理由如下：
    1. **直接触碰亮圳 2026-11-29 硬规矩**：后续修复**只许删和修，不新增门禁或审查层**，且不干预正在跑的 `SLIM-1B`。
    2. **本项目已发生过过度 Enforce 与吹毛求疵审查的反噬灾难**：治理工具 `tools/accept/` 曾膨胀到 5.9 万行（总治理 6.2 万行 vs 游戏本体 1.4 万行），近 200 笔提交 67% 未碰游戏代码/世界数据，云端全量跑 50–90 分钟，甚至倒逼出把业务代码塞进豁免文件绕过检查（如 `handles.mjs` 中文正则）以及按 bug 误差反算断言的假绿测试。
    3. **适用边界错位**：Ousterhout 给出的正面案例只是一个极小的 LF/CRLF 换行符脚本，明确限定于**低层纯语法约定**；把这种 Enforce 放大成繁复的语义静态探测器和多层 AI 互审官僚体系，正是《无限原野》眼下必须切除的病灶。
  - **警惕把 17.2 的“Document conventions”理解成再新建一份规范文档**：仓库里已有过多互抄打架的规范文件，落地一致性靠的是**删冗余、保单源、以真实游玩验收为准**，绝不再加新文档层。

---

<!-- unit:u09 pages:152-165 -->

> 注：本次精读原文来自《A Philosophy of Software Design (1st Edition, 2018)》提取本（仅标注 PDF 页码 `PDF p.152`–`PDF p.165`，未含纸书页眉/页脚页码，下文严格标注 PDF 页码，不编造纸书页码）。

---

## 第 18 章：代码应当显而易见（Chapter 18: Code Should be Obvious，PDF pp. 152–158）

### 1. 本章具体在讲什么

本章围绕全书复杂度两大根源之一的**晦涩（Obscurity，对应第 2.3 节）**展开，系统讨论“什么让代码更显而易见、什么让代码变得晦涩，以及如何从信息视角解决代码不显而易见的问题”。

全章脉络分四部分推进：
1. **开篇界定与评判标准（PDF p.152）**：明确什么是“显而易见的代码”（快速通读、无需费力思考，第一直觉猜出的行为和含义就是对的），阐明晦涩带来的效率下降、误解与 Bug 风险，并指出“显而易见”的裁判权在**读者**而非作者，因此代码审查（code review）是检验显而易见的最佳手段。
2. **18.1 让代码更显而易见的做法（PDF pp. 152–155）**：先回顾前文已讲过的两大最重要手段——**起好名字（第 14 章）**与**保持一致性（第 17 章）**，再补充两个通用技法：**审慎使用空白/留白（whitespace）**（文档注释缩进、方法内用空行分隔主要逻辑块、语句内部空格）以及**用注释弥补无法避免的晦涩**。
3. **18.2 让代码变晦涩的常见因素（PDF pp. 155–157）**：列举四种典型反面/高风险模式——**事件驱动编程**、**通用容器（如 `Pair`/`std::pair`）**、**变量声明类型与实际分配类型不一致**、**违背读者预期的代码**，并穿插了全书重要红旗 **Red Flag: Nonobvious Code** 与“软件应为易读而非易写而设计”的核心准则，同时说明哪些情况应当避免、哪些不得不用的情况应当如何用文档补救。
4. **18.3 小结（PDF pp. 157–158）**：将“显而易见”升华为**信息视角**——代码晦涩本质上是读者缺少理解代码所需的关键信息；给出确保读者获得必要信息的**三条递进途径**：先用抽象与消除特例减少所需信息，再利用读者已有常识/约定，最后用好名字与战略注释呈现关键信息。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **晦涩的定义与解决方向 `[PDF p.152]`**：晦涩是第 2.3 节所述复杂度的两大主因之一，发生在系统的重要信息对新开发者而言不明显的时候；解法就是把代码写得显而易见（obvious）。
2. **“显而易见”的操作性定义 `[PDF p.152]`**：
   - 原话：`"If code is obvious, it means that someone can read the code quickly, without much thought, and their first guesses about the behavior or meaning of the code will be correct."`
   - 含义：读者能快速读完代码而无需反复推敲，且他们对代码行为和含义的第一猜测就是正确的。显而易见的代码不仅省时间、少误解、少 Bug，而且**需要的注释更少**（`"Obvious code needs fewer comments than nonobvious code."`）。
3. **“显而易见”由读者裁定，靠代码审查检验 `[PDF p.152]`**：
   - 原话：`"'Obvious' is in the mind of the reader"` / `"If someone reading your code says it’s not obvious, then it’s not obvious, no matter how clear it may seem to you."`
   - 含义：人更容易发现别人代码的晦涩，却很难看出自己代码的问题。只要审代码的人说它不显而易见，不管作者自己觉得多清晰，它就是不显而易见；追问“到底是什么让对方觉得不明显”，是学会写好代码的最佳路径。
4. **命名与一致性仍是显而易见的头号基石 `[PDF pp. 152–153]`**：
   - **起好名字（第 14 章）**：精确、有意义的名字直接澄清行为并减少文档需求；含糊的名字迫使读者通读实现来倒推含义，耗时且易错（注：PDF p.152 原文存在轻微漏词 `"readers will have read through the code"`，依语境应为 `"will have [to] read through"`）。
   - **一致性（第 17 章）**：相似的事情总用相似的方式做，读者就能识别熟悉的模式并立即得出（安全的）结论，无需逐行细查。
5. **留白/格式直接影响可理解性 `[PDF pp. 153–155]`**：合理使用空白（参数文档换行缩进、逻辑块之间加空行、表达式内加空格）能让代码结构一目了然；尤其是**空行后紧跟一句描述下一代码块的注释**，空行会让注释更加醒目。
6. **无法避免晦涩时，站在读者立场写注释补齐缺失信息 `[PDF p.155]`**：有时代码确实无法做到完全显而易见（如事件驱动），此时必须换位思考读者会被什么困惑、需要什么信息才能消除困惑，并用注释补足。
7. **事件驱动编程天然削弱控制流显性 `[PDF pp. 155–156]`**：事件处理函数不会在业务代码里被直接调用，而是由事件模块在运行期通过函数指针或接口间接触发；即便找到事件模块的调用点，也看不出到底会调哪个具体函数，导致代码难以推理和确信正确性。
8. **红旗：晦涩代码（Red Flag: Nonobvious Code）`[PDF p.156]`**：
   - 原话：`"If the meaning and behavior of code cannot be understood with a quick reading, it is a red flag. Often this means that there is important information that is not immediately clear to someone reading the code."`
   - 含义：如果快速读一遍就无法理解代码的含义和行为，这就是红旗——通常意味着存在未向读者清晰呈现的重要信息。
9. **核心设计准则：为易读而设计，而非为易写而设计 `[PDF pp. 156–157]`**：
   - 原话：`"software should be designed for ease of reading, not ease of writing."`
   - 含义：通用容器（如 `Pair`、`std::pair`）对写代码的人图省事，却给之后所有读者制造困惑（调用方只能看到毫无语义的 `getKey()`/`getValue()`）。写代码的人多花几分钟定义专用结构/类，换取所有后续读者的清晰理解，是值得的投资。
10. **声明类型与实际分配类型应当匹配 `[PDF p.157]`**：即使父类型/接口声明加子类型分配在语法上合法（如声明 `List`、分配 `ArrayList`），也会误导只看到声明的读者，因为具体实现类型直接影响性能特征和线程安全属性。
11. **代码应符合读者预期；凡违背惯例者必须显式说明 `[PDF p.157]`**：当代码行为打破普遍惯例（例如 `main` 返回后程序却继续在后台线程运行），不仅要在引发该行为的接口处写注释，在违背预期的调用现场也应补简短说明。
12. **信息视角下的显而易见三层解法 `[PDF pp. 157–158]`**：
    - 第一（最佳）：用**抽象**和**消除特例**等设计手段，**减少读者需要掌握的信息量**；
    - 第二：利用读者在其他语境中**已经掌握的信息**（遵循惯例、符合预期），让读者不必为你的代码学新东西；
    - 第三：用**好名字**和**战略注释**把重要信息直接呈现在代码中。

---

### 3. 书里给的具体做法、步骤与案例

1. **Javadoc 参数文档留白对比（`MessageManager`，PDF pp. 153–154）**：
   - **反例**：`@param numThreads` 与 `@param handler` 后直接紧接大段说明且折行与 `@param` 齐平，肉眼难以分辨有几个参数、参数名是什么、哪段结束哪段开始。
   - **正例**：参数名单独一行（`@param numThreads`），说明文字整体缩进在下方各行；结构立即可扫读。（注：PDF 文本提取在 `spins`、`that`、`details.` 等处有排版断行，属 PDF 折行所致。）
2. **方法内空行 + 块首注释案例（C++ `Buffer::allocAux`，PDF pp. 154–155）**：
   - 将 `void* Buffer::allocAux(size_t numBytes)` 用空行分成 4 个清晰步骤，每段空行后的第一行都是解释该段意图的注释：
     1. 将长度向上对齐到 8 字节倍数并断言非零；
     2. 若 `firstAvailable` 有足够空间则从顶部向下分配（注释专门解释“为何从顶部向下”：顶部保证对齐，底部可能被可变长块占用）；
     3. 否则检查最后一个 chunk 末尾的 `extraAppendBytes`；
     4. 否则调用 `getNewAllocation` 申请新空间并在其中分配。
   - **原文提取缺字注明**：PDF p.154 倒数第二行提取为 `availableLength = allocatedLength numBytes32;`，明显漏掉了减号 `-`（应为 `allocatedLength - numBytes32;`）。
3. **语句内留白正反对比（PDF p.155）**：
   - 反例：`for(int pass=1;pass>=0&&!empty;pass--) {`
   - 正例：`for (int pass = 1; pass >= 0 && !empty; pass--) {`
4. **事件驱动回调的接口注释补救（C++ `Transport::RpcNotifier::failed`，PDF p.156）**：
   - 做法：在每个事件处理函数的接口注释中明确说明**由谁、在哪个线程、在什么条件下触发**。
   - 案例：
     ```cpp
     /**
      * This method is invoked in the dispatch thread by a transport if a
      * transport-level error prevents an RPC from completing.
      */
     void Transport::RpcNotifier::failed() { ... }
     ```
5. **用专用结构体替代通用容器（Java `Pair`，PDF pp. 156–157）**：
   - 反例：`return new Pair<Integer, Boolean>(currentTerm, false);` —— 调用方写 `result.getKey()` 与 `result.getValue()`，根本看不出 `getKey()` 是当前任期号（`currentTerm`）。
   - 做法：为特定返回/组合场景专门定义一个类或结构体，给字段起有意义的名字，并在结构声明中写明字段文档。
6. **声明类型与分配类型不一致反例（Java `List`/`ArrayList`，PDF p.157）**：
   - 反例：先声明 `private List<Message> incomingMessageList;`，他处再赋值 `incomingMessageList = new ArrayList<Message>();`。（注：原文称 `List` 是 `ArrayList` 的 `superclass`，在 Java 语义中实为父接口，作者此处从概念上泛称父类。）
   - 做法：使变量声明类型与实际分配类型保持一致，以免读者误判其性能与线程安全特征。
7. **违背读者预期的反例与双处注释补救（Java `RaftClient`，PDF p.157）**：
   - 反例：`main` 方法末尾仅执行 `new RaftClient(myAddress, serverAddresses);` 后就返回；读者通常以为 `main` 返回即程序退出，实际上 `RaftClient` 构造器拉起了新线程使应用继续运行。
   - 做法：既要在 `RaftClient` 构造器的接口注释里说明会创建后台线程，又要在 `main` 结尾补一句简短注释说明应用会在其他线程中继续执行。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“读者的第一直觉”约束多 AI 换班的代码可读性**：本项目由主会话统筹、Sonnet/DeepSeek 写码、Opus/Gemini 审卡，多工作树频繁切换会话。对刚写完代码的 AI 看似“清楚”的逻辑，对下一班新会话的 AI 往往就是晦涩代码。在现有审卡环节（不新增审查层）里，用“新会话能否快速读懂并猜对行为”替代机械套规矩，能直接压低跨会话架构漂移。
2. **用语义化结构替代松散载荷/通用容器**：仓库里已有 `server-plugin/kernel/named-structs.mjs` 和 `world/ontology/dimensions/*.json` 做命名结构约束，但在 `server-plugin/rules/`（64 个文件，如 `act/`、`economy/ledger.mjs`、`gen/materialize.mjs`、`travel/position.mjs`）内部传递多返回值或上下文参数时，必须坚持“为易读而非易写设计”——拒绝无语义二元组/数组下标拆包或泛化 `{ k, v }`，给返回对象的每个字段起精确业务名。
3. **给间接调度与反直觉世界副作用补齐接口注释**：`server-plugin/kernel/scheduler.mjs`、`server-plugin/rules/sim/sim-tiers.mjs`、`server-plugin/rules/load/mount.mjs` 属于事件/定时调度与动态挂载机制，控制流天然不直观；而像 `feat/s2-n1` 中“推进 6 天全城渴死（因 60+ 食饮缺 `material`）”正是隐蔽前提条件与静默失效导致的预期违背。凡通过调度器/注册表间接调用的处理函数，应直接在其接口注释写明“何时被谁触发、依赖哪些世界数据表字段、缺失时如何处理”。
4. **信息最小化与亮圳“不准硬编码”红线完全同构**：第 18.3 节把“通过抽象与消除特例来减少所需信息”排在首位——特例分支越少、规则越统一（数值和种类放 `world/` 数据表，逻辑走规则层公共原语），新接手的开发者或 AI 需要记住的隐性例外就越少，代码越显而易见。

#### 可复用
1. **将红旗与四项检查并入存量审卡视角（修旧不增新）**：无需新增任何门禁脚本，直接把 `Red Flag: Nonobvious Code` 与 18.2 的 4 个检查点（间接回调是否标明触发时机、是否存在无语义通用容器、JSDoc/接口契约与实际返回形状是否一致、是否有隐蔽副作用违背调用方预期）作为现有 Opus/Gemini 审卡的人工判断准绳。
2. **块级空行 + 意图注释的写作规范**：在翻修 `server-plugin/rules/`（如 `body/`、`economy/`、`social/`）及 `client/app.mjs` 时，直接复用 `Buffer::allocAux` 的写法——按核心步骤用空行分段，每段首行写明“这一步为何这么做（而非重复代码字面）”，并用 JSDoc 参数缩进提升可读性。
3. **显式暴露未就绪与世界内失败原因**：在清理 0 生产调用孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩时，保留的失败路径必须直白、符合预期——引擎内部缺关键数据时显式报错而非静默跳过，玩家侧做不到时按产品原则给出世界内原因而非含糊吞掉（具体世界内原因的文案口径与展示层级需「产品拍板」）。

#### 不适用/需警惕及理由
1. **Java 强类型“声明与分配类型一致”不可生搬为 TypeScript 化大改**：本项目服务端与前端采用原生 `.mjs`，没有 Java 的 `List` vs `ArrayList` 声明语法；无需为此引入编译层或类型大迁移。但仍需保证 JSDoc 标注与运行期实际结构一致（尤其是 `det-math.mjs` 定点/确定性数值类型、冻结对象与 `Map`/普通对象之分，避免破坏 `saveDigest` 逐字节一致或性能预期）。
2. **严禁借“代码审查/规范留白”新增静态门禁或审查层**：本项目治理/验收工具曾膨胀到 6.2 万行（游戏本体仅 1.4 万行），且亮圳已下死命令**只许删和修，不新增门禁或审查层**（且不干预正在跑的 `SLIM-1B`）。绝不能因为本章讲留白、命名、注释，就往 `tools/accept/detectors/` 里加新的风格/注释/命名扫描器——静态门禁不仅推高治理官僚成本，历史上还诱发过像把中文正则搬进豁免文件 `handles.mjs` 绕过检查的劣行。
3. **警惕以“一眼看懂”为借口写死硬编码特例**：把某个动作（例如卖柴、熬粥）单独写成一个直白的特例分支，局部读起来似乎很“显而易见”，但严重违反亮圳“不准硬编码”红线，并会在全局制造特例爆炸与晦涩；必须通过原语层与数据表抽象消除特例，而不是靠局部直白硬编码。

---

## 第 19 章：软件开发趋势（Chapter 19: Software Trends，PDF pp. 159–165）

### 1. 本章具体在讲什么

本章用全书建立的“对抗复杂度”设计原则，逐一检验过去几十年软件工程领域最流行的六大趋势与实践，判断它们到底是在**降低复杂度**还是在**加剧复杂度**。

全章共 7 节：
1. **19.1 面向对象编程与继承（PDF pp. 159–161）**：肯定 OOP 的私有成员对信息隐藏的帮助，并将继承严格拆分为**接口继承**（高度肯定，提升抽象深度与知识复用）和**实现继承**（高度警惕，易造成父子类双向依赖与信息泄漏），提出优先使用组合（小助手类），迫不得已用实现继承时必须在继承层次内部做状态隔离与信息隐藏。
2. **19.2 敏捷开发（PDF pp. 161–162）**：肯定敏捷“增量迭代”与全书理念一致，但犀利指出敏捷容易把开发者推向**战术编程**（盯着特性而非抽象、推迟通用设计），进而提出全章最核心论断之一：**增量开发的单位应当是抽象，而不是特性**。
3. **19.3 单元测试（PDF pp. 162–163）**：区分单元测试与系统/集成测试，指出测试（尤其是高覆盖率单元测试）对软件设计的核心价值在于**为重构提供安全网**，并以 **Tcl 解释器改写为字节码编译器** 的亲身工程案例加以印证。
4. **19.4 测试驱动开发 TDD（PDF p. 163）**：在力挺单元测试的前提下，明确反对 TDD——认为按测试逐个拼凑功能是纯粹的战术编程、没有设计抽象的合适时机；同时给出**唯一适用“先写测试”的场景：修 Bug**。
5. **19.5 设计模式（PDF p. 164）**：承认 GoF 设计模式在匹配场景下能提供久经考验的简洁解法，但警告最大风险是**过度套用**——为了用模式而硬塞，不如按问题定制简洁方案。
6. **19.6 Getter 与 Setter（PDF pp. 164–165）**：解剖 Java 社区盛行的 getter/setter 模式，指出其本质仍是**对外暴露实例变量**、违背信息隐藏，且都是单行浅方法、徒增接口噪音；并将其作为“设计模式被过度神化滥用”的典型反例。
7. **19.7 小结（PDF p. 165）**：提炼评判一切新兴开发范式的终极尺子——**站在复杂度立场拷问它：它真的能帮大型软件系统最小化复杂度吗？**

---

### 2. 核心观点、原则与原话要点（附页码）

1. **OOP 机制只是工具，不自动保证好设计 `[PDF pp. 159, 161]`**：
   - 私有方法与私有实例变量能强制落实**信息隐藏**，阻断外部依赖。
   - 但如果类本身很浅、接口复杂或对外暴露内部状态，即便用了 OOP 照样复杂度爆表。
2. **接口继承提升抽象深度，实现继承制造层级耦合 `[PDF pp. 159–161]`**：
   - **接口继承（Interface inheritance）**：复用同一套方法签名支持多种底层实现，把解决一个问题学到的知识迁移到另一问题。
   - 原话（深度视角）：`"the more different implementations there are of an interface, the deeper the interface becomes."`（一个接口的不同实现越多，这个接口就越深——因为它必须抓住所有实现的本质共性、避开彼此差异，这正是抽象的核心。）
   - **实现继承（Implementation inheritance）**：虽能减少子类间代码重复、缓解第 2 章的**变更放大（change amplification）**，但会在父类与每个子类之间制造强依赖；共享实例变量造成层级内**信息泄漏**，改父类得检查所有子类，子类重写方法得细读父类实现，最坏情况下改任何一个类都要吃透整棵继承树。
3. **组合优先于实现继承；若不得不用，则在继承树内做信息隐藏 `[PDF pp. 160–161]`**：先考虑用小助手类通过组合（composition）复用逻辑；若确实无替代方案，则隔离父类与子类各自管理的状态，使父类的部分实例变量完全由父类方法管理，子类仅能只读或经由父类方法访问。
4. **敏捷开发与增量设计：增量单位应是抽象，而非特性 `[PDF pp. 161–162]`**：
   - 敏捷发源于 1990 年代末、2001 年正式确立，本质偏向**开发流程**而非软件设计。其增量迭代思路与第 1 章一致（项目初期不可能凭空看清复杂系统的最佳设计）。
   - 风险：敏捷容易聚焦具体特性（features）、鼓励推迟设计决策（先写极简特例、以后再重构泛化），违背投资型思维、滑向**战术编程**，导致复杂度快速堆积。
   - 原话：`"Developing incrementally is generally a good idea, but the increments of development should be abstractions, not features."`
   - 实操平衡：在某个特性真正需要某项抽象前，完全可以暂不考虑它；**但一旦需要它，就投入时间把它设计干净，并按第 6 章建议做得有一定通用性（somewhat general-purpose）**。
5. **单元测试的核心设计价值是“让重构变得安全” `[PDF pp. 162–163]`**：
   - 单元测试（开发者编写、聚焦单方法小段代码、隔离运行无需生产环境、常配覆盖率工具）与系统/集成测试（验证各部分在生产环境中协同工作、常由独立 QA 编写）各司其职。
   - 没有好测试套件时，开发者因害怕引入线上高成本 Bug 而回避重构、只敢打最小补丁，复杂度越积越重；有了好测试（尤其是高覆盖率单元测试），开发者敢于做结构级改进，从而改善设计。
6. **强烈支持单元测试，但反对测试驱动开发（TDD） `[PDF p. 163]`**：
   - 原话：`"Although I am a strong advocate of unit testing, I am not a fan of test-driven development."` / `"This is tactical programming pure and simple, with all of its disadvantages."`
   - 理由：TDD 让人盯着把一个个具体特性跑通，粒度过细，每步都诱使开发者随手 hack 过下一个测试，找不到专门思考设计的时机，容易拼成一团乱麻。
   - 正确做法：一旦发现需要某项抽象，不要碎片化地一点点拼凑，而应**一次性把核心抽象（至少是一套较完整的核心功能）整体设计好**，让各部件严丝合缝。
7. **唯一适合“先写测试”的场景：修复 Bug `[PDF p. 163]`**：修 Bug 前先写一个因该 Bug 而失败的单元测试，再修复并验证转绿；如果先修再补测试，新测试可能根本没触发原 Bug，无法证明真的修好了。
8. **设计模式的最大风险是过度套用 `[PDF p. 164]`**：
   - 原话：`"the notion that design patterns are good doesn’t necessarily mean that more design patterns are better."`
   - 含义：GoF 设计模式（如迭代器、观察者）在契合问题时很难自己设计出更好的方案，但并非所有问题都适合套模式；当定制方案更简洁时，绝不要生搬硬套。
9. **尽量避免 Getter 和 Setter，根源在于不要暴露实例变量 `[PDF pp. 164–165]`**：
   - 传统辩护称 `getFoo`/`setFoo` 比 `public` 字段好，因为日后可在不改接口的前提下加联动更新、事件通知或约束校验。
   - 作者反驳：**一开始就不该暴露实例变量**。暴露实例变量意味着把类的内部实现暴露到外部，破坏信息隐藏、增加接口复杂度；Getter/Setter 本身是典型的单行**浅方法（shallow methods）**，给接口制造噪音却几乎不提供功能。Java 社区对其滥用正是“把某个模式当成越多越好”的典型教训。
10. **评判任何软件工程新范式的终极标准 `[PDF p. 165]`**：
    - 原话：`"Whenever you encounter a proposal for a new software development paradigm, challenge it from the standpoint of complexity: does the proposal really help to minimize complexity in large software systems?"`
    - 警告：许多听起来很美的理念，深挖之下反而会让系统复杂度变得更糟。

---

### 3. 书里给的具体做法、步骤与案例

1. **接口继承正例：统一 I/O 接口（PDF pp. 159–160）**：
   - 父类/接口仅定义 I/O 读写方法签名；一个子类实现磁盘文件 I/O，另一个子类实现网络 Socket I/O。调用方学一次 I/O 接口即可复用在两种完全不同的底层媒介上，接口因覆盖多种实现而变得更“深”。
2. **用组合替代实现继承的具体做法（PDF p. 160）**：
   - 当多个类需要共享一段实现逻辑时，不让它们继承同一个带默认实现的父类，而是把共享能力抽成**小助手类（small helper classes）**，原有各类在内部组合调用这些助手类。
3. **不得不用实现继承时的状态隔离步骤（PDF pp. 160–161）**：
   - 将父类管理的实例变量与子类管理的实例变量明确切分；
   - 父类核心实例变量只允许由父类自身方法修改，子类只能只读或通过父类提供的受控方法间接访问，把信息隐藏落到继承树内部。
4. **按“抽象”增量推进的节奏（PDF pp. 161–162, 163）**：
   - 第一步：在业务特性真正需要某抽象之前，不提前空想和过度设计；
   - 第二步：特性触发抽象需求后，停下来一次性设计好该抽象较完整的核心接口与能力，并适度通用化（遵循第 6 章）；
   - 第三步：随后续迭代和真实反馈，重构并打磨已有抽象。
5. **单元测试护航大重构的经典案例：Tcl 字节码编译器替换（PDF p. 163）**：
   - 背景：开发 Tcl 脚本语言时，为提升性能决定用新的**字节码编译器**替换原有解释器，这是波及 Tcl 核心引擎几乎所有部分的超大重构。
   - 做法：把 Tcl 原有的高质量单元测试套件直接跑在新的字节码引擎上。
   - 结果：原有测试极其有效地抓出了新引擎中的缺陷，导致字节码编译器 alpha 发布后**总共只冒出 1 个 Bug**。
6. **Bug 修复“先红后绿”四步法（PDF p. 163）**：
   - 1）先不改业务代码，写一个能稳定复现该 Bug 的单元测试；
   - 2）运行并确认该测试因这个 Bug 而失败；
   - 3）修改代码修复 Bug；
   - 4）重跑测试确认通过，以此确证测试真的触发过原 Bug 且问题已解决。
7. **设计模式与 Getter/Setter 的取舍判断（PDF pp. 164–165）**：
   - 引用 Gamma, Helm, Johnson, Vlissides（GoF）的《Design Patterns: Elements of Reusable Object-Oriented Software》及迭代器（iterator）、观察者（observer）为例：先看问题是否天然契合模式，不契合就写简洁定制解法；
   - 对类的内部数据，优先在类内部直接提供高层业务操作（深方法），避免为每个字段成对生成单行 `getFoo`/`setFoo`。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **以“按需触发、一次做深”的抽象增量，走出“35 卷横向空转 vs 特例硬编码”两难（§19.2）**：
   - 《无限原野》前期写了 35 卷 5.4 万行先期设计与 64 个规则模块，却一度只有 `act_choose_origin`、`act_wait` 两个可玩动作，存在大量 0 生产调用孤岛——这正是违背了第 1 章与 19.2 节“不可能在项目一开始凭空看清复杂系统”的教训；
   - 但如果反过来滑向敏捷式的战术编程（先为每个动作写死极简特例），又会直接撞上亮圳“不准硬编码”红线。
   - Ousterhout 的平衡方案正中靶心：**围绕真实可玩竖切片按需引入抽象；一旦某个可玩环节需要某项规则原语（如采集、交易、饮食消费、分级模拟），就停下来把它在规则层/数据表层一次设计干净并具备通用性**（至于首片优先打通哪几类玩家高频动作闭环，需「产品拍板」）。
2. **用“先红后绿”专治真实 Bug，告别机械 TDD 与凑假绿（§19.4）**：
   - 仓库里已有 700+ 测试文件、3 万行测试，却出现近 35 次合并中 17 次被迫改旧测试、甚至按 Bug 误差反算断言的假绿。
   - 借鉴 19.4 节：新建规则原语时**不要**让 AI 按碎片测试逐条拼凑实现（极易产出浅模块和假绿），而是先设计好完整核心原语再写验证；但在修复真实世界缺陷（如 `feat/s2-n1` 第 6 天全城渴死、60+ 食饮缺 `material`、`sim-tiers.mjs` 未接导致 10.5s/天、双分录账本不平或 `saveDigest` 漂移）时，**严格先写能复现该故障的最小失败测试，再在规则层/数据层根治并转绿**。
3. **用“多实现接口深度”与“隐藏内部状态”清理浅导出（§19.1, §19.6）**：
   - `server-plugin/kernel/`（硬上限 ≤15 文件，无领域语义）搭配 `world/` 数据表 + `server-plugin/rules/` 的架构，本质上是在做**接口多态（一套规则原语覆盖多种世界实体/动作）**与**小原语组合**。
   - 在删修 64 个规则模块里的 0 生产调用孤岛与浅包装时，应重点砍掉类似 Java getter/setter 那样只透传内部表字段的单行浅导出，让模块对外暴露有实质业务含义的深操作（如双分录过账、状态转移结算），而非把内部存储结构暴露给调用方。
4. **用“是否真降低复杂度”作为做减法的唯一准绳（§19.7）**：
   - 对照本项目的 6.2 万行治理工具、互相打架的多份规矩以及 `docs/审查/现行有效裁定.json` 中 126 条裁定，凡是表面上“为了防错/规范”实则推高理解与交付复杂度的流程和工具层，都应按 19.7 节标准果断做减法（尊重并**不干预**当前正在推进的 `SLIM-1B` 瘦身工作）。

#### 可复用
1. **Tcl 级“行为不变量测试”筛选标准（§19.3）**：
   - Tcl 替换整个核心解释器之所以只出 1 个 Bug，靠的是验证语言核心行为而非锁死内部实现细节的测试。
   - 后续瘦身与修缮 `tests/`（减掉云上 50–90 分钟全量负担与高脆弱度旧测）时，可优先保留和加固验证**核心不变量**的测试：钱物双分录守恒（`economy/ledger.mjs`）、`saveDigest` 逐字节确定性重放（`kernel/save.mjs` + `det-math.mjs`）、数据表完整性校验、以及端到端可玩竖切片（如 `tests/e2e/vertical-slice-smoke.test.mjs`）；对绑定内部私有结构、一重构就成片失效的脆弱测试直接删修。
2. **修 Bug 复现测试模板（§19.4）**：
   - 针对真实游玩发现的根因缺陷（例如推进 754 人 10 天不出现缺 `material` 导致的批量异常死亡、性能受控于 `sim-tiers.mjs` 分级推进），直接复用“先复现失败 → 原语/数据层修复 → 验证转绿”流程，确保回归测试真正命中故障路径。
3. **接口深度自检问题（§19.1）**：
   - 设计或修改 `world/actions/core.json` 与 `server-plugin/rules/act/` 时，拿 Ousterhout 的深度标尺自检：**这套动作/结算原语能否不加特例分支就同时支撑多类玩家意图与多类实体？** 能覆盖的同类场景越多，抽象越深，越天然满足不准硬编码红线。

#### 不适用/需警惕及理由
1. **切忌把 §19.3 的“用覆盖率工具确保每行代码都测到”搬成新指标或门禁**：
   - 本项目已有 3 万行单测却仍出现“只有 2 个动作可玩”和“跑 6 天全城渴死”。在多 AI 写码场景下，行覆盖率指标会直接诱发 AI 制造大量毫无价值的浅单测、锁死内部实现甚至凑假绿，拖慢全量反馈；更何况亮圳已定硬规矩**只许删和修，不新增门禁或审查层**，绝不可新增覆盖率卡点。
2. **书中“系统/集成测试通常由独立 QA 团队编写”（§19.3）完全不适用本项目**：
   - 《无限原野》是亮圳 + 多 AI 协作开发，没有独立 QA 团队。过度依赖孤立单测而缺少真实端到端游玩切片验证，正是此前“单测全绿、一跑真实世界 754 人 6 天渴死且 10.5s/天”的直接教训。端到端真实游玩验收必须由开发闭环直接承接，而首片白石镇 + 5 村的“必过真实游玩验收场景清单”应交由「产品拍板」。
3. **警惕曲解 §19.2/§19.4 的“不要太增量、一次设计好抽象”而退回大而全先期设计**：
   - 作者明确前提是“直到特性需要该抽象时再开始思考它”（`put off all thoughts ... until it's needed by a feature`）。决不能借此再写新一批脱离可玩切片的先期设计卷或闲置规则模块，必须先让真实游玩切片跑起来、暴露真实抽象需求后再一次做深。
4. **切忌在 `.mjs` 数据驱动引擎中生搬 OOP 类层次或 GoF 设计模式（§19.1, §19.5）**：
   - 本项目引擎内核与规则层采用无领域语义内核 + 函数模块 + JSON 数据表（`world/`），不是 Java/C++ 类继承体系。若为了追求“面向对象”或“设计模式”强行引入抽象基类层级、观察者/访问者包装类，只会制造大量浅封装和额外复杂度，违背 19.5 节与 19.7 节的警告。

---

<!-- unit:u10 pages:166-188 -->

# 《A Philosophy of Software Design (1st Edition, 2018)》逐页精读：u10（PDF pp. 166–188）

> **本单元覆盖范围与文本保真说明**
> - **覆盖内容**：Chapter 20 Designing for Performance（PDF pp. 166–175）、Chapter 21 Conclusion（PDF pp. 176–177）、Index（PDF pp. 178–184）、Summary of Design Principles / Summary of Red Flags / About the Author（PDF pp. 185–188），共 23 页，对应第 1 版全书收官部分。
> - **页码标注说明**：抽取原文仅含 `PDF_PAGE` 标记，正文页脚印刷页码未被抽出；凡正文仅出现 PDF 页码处均精确标为 `[PDF p.XXX]`；凡 Index 或 Summary 明确给出印刷书页码处，均据实标注为 `[书 p.XX]` 并交叉核对（如 Ch.20 起始对应 Index 所引 `书 p.159`，约差 7 页，局部因排版存在 1 页浮动，绝不自行推算未出现页码）。
> - **原文图表缺失与笔误如实记录**：
>   - `PDF p.171` 仅保留 `Figure 20.1` 图注，示意图本身未进入纯文本抽取（正文已完整描述其 5 个 chunk 的排列）。
>   - `PDF p.174` 仅保留 `Figure 20.2` 与 `Figure 20.3` 图注，两幅 C++ 代码清单图片/代码块未进入纯文本抽取（正文 `PDF pp.172, 174` 详述了调用链、6 处条件检查、`extraAppendBytes` 与 `totalLength` 逻辑）。
>   - 原版排版小笔误：`PDF p.169` `"in the the most common case"`、`PDF p.170` `"the the critical path"`、`PDF p.172` `"pass-though method"` 及 `Buffer::allocateAppend` 与 `Buffer::allocAppend` 拼写混用、`PDF p.174` `"speeded up"`、`PDF p.185` 原则 4 漏句号、`PDF p.186` `"a few of of the most important"` 与 `"its hard to understand"`、`PDF p.187` 双句号（`must be long. (see p. 131).` 等）。

---

## Chapter 20: Designing for Performance（为性能而设计，PDF pp. 166–175）

### 1. 本章具体在讲什么

前十九章一直围绕“降低复杂度、让软件尽量简单易懂”展开；本章直面一个关键追问：**当系统必须很快时，性能要求应当如何影响软件设计？** 作者给出的总命题非常鲜明——**高性能与整洁设计并不冲突，简洁依然是第一原则，因为简洁的设计通常也跑得更快** `[PDF p.166]`。

全章按“日常思维方式 → 实测驱动 → 关键路径重构方法论 → 真实工程案例 → 总结”五节递进：
- **20.1 How to think about performance（如何看待性能，`PDF pp. 166–168`）**：反对“逐行过早微优化”与“完全无视性能导致千刀万剐式慢化（death by a thousand cuts）”两个极端，提出居中之道——凭对高代价底层操作的基本常识（网络、存储 I/O、动态内存分配/GC、CPU 缓存未命中），日常选择**“自然高效”（naturally efficient）且同样简洁**的设计；通过编写微基准测试（micro-benchmarks）建立成本直觉；给出效率与复杂度权衡的明确准则，并以 RAMCloud 绕过内核做网络通信为例说明何时值得为了一个大瓶颈提前接纳局部复杂度；最后论证为什么简单代码与深模块天然更快。
- **20.2 Measure before modifying（修改前先测量，`PDF pp. 168–169`）**：告诫绝不能凭直觉调优（再有经验的程序员的性能直觉也不可靠），强调修改前必须深度测量，以实现两个目的——精准定位高收益热点、建立对比基线；若改动没有带来可测量的显著加速且未简化代码，必须回退。
- **20.3 Design around the critical path（围绕关键路径设计，`PDF pp. 169–170`）**：优先寻找“根本性修复”（fundamental fix，如加缓存、换算法/数据结构、绕过内核）；若没有根本性修复，才动用本章核心重设计技法——彻底忘掉现有类结构，先构想常态下最少执行代码的“理想实现（the ideal）”，再设计既保持整洁抽象又尽量逼近“理想实现”的新结构，核心动作是**把所有特例移出关键路径，尽量用开头唯一一个 `if` 一次筛掉全部特例**。
- **20.4 An example: RAMCloud Buffers（案例：RAMCloud 的 Buffer 类，`PDF pp. 170–174`）**：详尽拆解 RAMCloud 中用于 RPC 消息的 `Buffer` 类如何从一个“根本性修复（不连续内存块避免大拷贝）”出发，在发现每次 RPC 至少创建 4 个 Buffer 后，围绕“小内部块追加分配”这一关键路径重构，消灭 6 次条件检查与 2 层浅封装，引入 `extraAppendBytes` 汇总状态变量，最终将代码行数缩减 20%（1886 → 1476 行），同时关键操作提速约 2 倍（8.8 ns → 4.75 ns；构造+追加+销毁 24 ns → 12 ns）。
- **20.5 Conclusion（小结，`PDF p. 175`）**：重申核心教训——**整洁设计与高性能完全兼容**；复杂代码之所以慢是因为做了多余/重复工作；简洁代码往往天然够快，真需优化时，钥匙依然是把最关键的路径做到极简。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **简洁仍是高性能的首要原则** `[PDF p.166 / Index 引书 p.159]`
   - 原话：`"The most important idea is still simplicity: not only does simplicity improve a system's design, but it usually makes systems faster."`
   - 阐释：性能不是与简洁对立的独立维度，简洁本身就能减少多余检查、冗余分层与无效计算。
2. **避免性能观的两个极端，走“自然高效”的中间路线** `[PDF p.166]`
   - 极端一：试图把每条语句都优化到极致 → 拖慢开发、制造大量无用复杂度，且许多“优化”根本无效。
   - 极端二：彻底忽略性能 → 系统中散布大量低效点，整体慢 5–10 倍，陷入 **`"death by a thousand cuts"`（千刀万剐式慢化）**，事后极难挽回，因为改任何单点都杯水车薪。
   - 正确姿态：借助对高昂操作的基本认知，选择 **`"naturally efficient"`（自然高效）** 且干净简单的方案。
3. **四类当代 fundamentally expensive（本质昂贵）的操作量级清单** `[PDF pp.166–167 / Index 引书 p.160]`
   - **网络通信（Network communication）**：数据中心内往返 `10–50 µs`（数万条指令时间）；广域网往返 `10–100 ms`。
   - **辅助存储 I/O（I/O to secondary storage）**：机械磁盘 I/O 通常 `5–10 ms`（数百万条指令时间）；闪存（Flash）`10–100 µs`；新兴非易失内存快至 `1 µs`，仍约 `2000` 条指令时间。
   - **动态内存分配（Dynamic memory allocation）**：C 的 `malloc`、C++/Java 的 `new`，伴随显著的分配、释放及垃圾回收（GC）开销。
   - **缓存未命中（Cache misses）**：从 DRAM 拉取数据到片上处理器缓存需数百条指令时间；许多程序的整体性能受缓存未命中的影响不亚于纯计算开销。
4. **用微基准测试（micro-benchmarks）建立真实的性能常识** `[PDF p.167 / Index 引书 p.160]`
   - 原话：`"The best way to learn which things are expensive is to run micro-benchmarks (small programs that measure the cost of a single operation in isolation)."`
   - 阐释：不要猜开销，搭一个轻量微基准框架，低成本测量第三方库与自写类的单项操作成本。
5. **在复杂度相近时无脑选更高效的实现；效率与复杂度冲突时按“隐藏程度+证据”权衡** `[PDF pp.167–168 / Index 引书 p.161]`
   - 若更快方案同样简单（如哈希表 vs 有序映射、结构体内联数组 vs 指针数组），直接选更快的。
   - 若提速必须引入复杂度：
     - 仅增加**少量且完全隐藏在实现内部、不污染接口**的复杂度 → 可能值得，但作者专门警告：**`"(but beware: complexity is incremental)"`**（复杂度是递增累积的）。
     - 若大幅增加实现复杂度或导致**接口变复杂** → 先做简单版本，等实测证明有问题再优化。
     - 例外：若已有**明确证据（clear evidence）**证明某处性能决定成败，则一开始就做快版本（抓大放小，其余部分仍追求简洁）。
6. **简单代码与深模块天然比复杂代码与浅模块更快** `[PDF p.168]`
   - 定义掉特例与异常 → 省去大量判断分支 → 跑得更快。
   - 原话：`"Deep classes are more efficient than shallow ones, because they get more work done for each method call. Shallow classes result in more layer crossings, and each layer crossing adds overhead."`
   - 阐释：深类每次调用干的活多；浅类造成频繁跨层调用，每次跨层既有调用开销，又常迫使调用方再做一遍返回值检查。
7. **修改前必须先测量；直觉不可信；无显著提速就回退** `[PDF pp.168–169]`
   - 原话：`"Programmers' intuitions about performance are unreliable. This is true even for experienced developers."`
   - 顶层总耗时不够，必须**向深层剖析（measure deeper）**定位少数真正耗时的大头。
   - 回退铁律：`PDF p.169` — `"If the changes didn't make a measurable difference in performance, then back them out (unless they made the system simpler). There's no point in retaining complexity unless it provides a significant speedup."`
8. **先找“根本性修复”，无解时才围绕关键路径重设计** `[PDF pp.169–170]`
   - 根本性修复（`"fundamental" change/fix`）：引入缓存、更换算法/数据结构（如平衡树替代链表）、绕过内核网络栈、用不连续 chunk 避免大拷贝。
   - 最后手段：围绕关键路径（critical path）重写代码——先构想 **`"the ideal"`**（不顾旧结构、忽略特例、收进单方法、选用最趁手的数据结构后的最少执行代码），再设计既干净又逼近理想值的结构。
9. **将特例清出关键路径：理想形态是开头单个 `if` 一次判完** `[PDF p.170]`
   - 每个特例都会在热路径上塞入额外条件判断或方法调用。
   - 理想写法：热路径开头仅做**一次 `if` 判断**即可检测全部特例；常态下通过这一次检查后一马平川，不再有任何特例分支；一旦命中特例，跳转至热路径之外的独立代码段，而**非热路径代码应优先追求简洁而非性能**。
10. **红旗再确认：多层同签名、同抽象的浅方法同时毁掉设计与性能** `[PDF p.172]`
    - 呼应第 7 章（不同层应有不同抽象）：`Buffer::alloc` → `Buffer::allocateAppend` → `Buffer::Allocation::allocateAppend` 三层签名几乎一致、抽象未变，其中 `Buffer::allocateAppend` 几乎是透传方法（原文笔误作 `"pass-though method"`），是典型红旗。
11. **多条关键路径之间的务实权衡** `[PDF p.174]`
    - `Buffer::alloc` 中保留了对 `totalLength` 的更新，而非读取总长时再遍历 chunk 求和——因为获取 `Buffer` 总长度本身是另一条高频关键路径，在大 `Buffer` 上临时求和代价太高，故在 `alloc` 里付极小代价换取总长 O(1) 可得。
12. **终极结论：复杂代码慢在多余工作，优化即再一次化繁为简** `[PDF p.175]`
    - 原话：`"The most important overall lesson from this chapter is that clean design and high performance are compatible."` / `"Complicated code tends to be slow because it does extraneous or redundant work."`

---

### 3. 书里给的具体做法、步骤与案例

#### 具体做法与操作步骤
1. **搭建极简微基准测试框架（Micro-benchmark Framework）** `[PDF p.167]`
   - 投入几天搭框架，之后每新增一个单操作微基准只需 5–10 分钟；用于持续评估外部库和自研新类的真实开销。
2. **日常“自然高效”选型套路** `[PDF p.167]`
   - **查表结构**：大集合按键查找时，只要不需要有序性，始终选哈希表（hash table）而非有序映射（ordered map），同样简洁但快 **5–10 倍**。
   - **内存布局（C/C++）**：结构体数组直接把结构体存在数组内部（1 次大块分配），避免“指针数组 + 逐个分配结构体”（N+1 次分配 + 更差缓存局部性）。
3. **性能调优标准四步流程** `[PDF pp.168–170]`
   - **Step 1 深度测量建基线**：不只测端到端总时间，下钻定位极少数高占比热点并记录基线数据。
   - **Step 2 寻找根本性修复**：优先考虑加缓存、换数据结构/算法、消除昂贵 I/O 或内存拷贝。
   - **Step 3 关键路径“理想化”重设计**（无根本修复时）：
     1. 彻底无视现有类与调用层级，设想把最常见场景放进单个方法，剥离所有特例，合并变量/换用最顺手的数据结构，写出理论上最少指令的 **`the ideal`**。
     2. 应用全书模块化设计原则，构造既整洁又尽量贴近 `the ideal` 的实际结构（允许为干净抽象保留极少量开销，例如调用通用哈希表类）。
     3. 用汇总状态变量把多重特例折叠进开头**唯一一个 `if`**，特例分支甩出热路径并按简洁优先原则编写。
   - **Step 4 复测验证，无效即回退**：对比基线；若无显著提速（且未使代码更简洁），坚决回退改动。

#### 书中的正反工程案例
1. **RAMCloud 微基准框架案例（正例，`PDF p.167`）**：花几天搭框架、5–10 分钟写一个测例，积累数十个微基准，常态化摸清所用库与自写类的真实开销。
2. **RAMCloud 内核旁路网络（Kernel-Bypass Networking）案例（根本性修复正例，`PDF pp.168–169`）**：项目核心目标是数据中心极低延迟存储访问；先前实测已明确证明基于操作系统内核的网络栈太慢，因此选用专有网卡硬件绕过内核直通 NIC；虽然此处增加了复杂度，但这一核心决策做对后，RAMCloud 其余绝大多数模块反而都能安心按简洁优先设计。
3. **RAMCloud `Buffer` 类重构案例（完整正反对比，`PDF pp.170–174`，含 `Figure 20.1–20.3`）**：
   - **设计背景（根本性修复，`PDF pp.170–171`、`Figure 20.1`）**：`Buffer` 对外呈现连续字节数组，底层由多块不连续内存 chunk 组成，分 **外部块（external chunk）**（调用方拥有内存、零拷贝，用于大对象）和 **内部块（internal chunk）**（`Buffer` 内置小分配块拷贝存储，耗尽再扩充并在析构时释放，用于小数据如消息头）。`Figure 20.1` 展示了一个 5-chunk 示例：第 1 块内部、第 2–3 块外部、第 4–5 块内部。组装 RPC 响应时“短头部内部块 + 大对象外部块”彻底免去大对象拷贝。
   - **为何后来优化**：初版未微调内部实现；随着演化发现每次 RPC 至少创建 **4 个 `Buffer`**，且最常见操作是为小数据（如请求/响应头）分配内部块，遂选其为关键路径。
   - **反面原实现（`Figure 20.2` 对应分析，`PDF p.172`）**：
     - 调用链三层透传：`Buffer::alloc` → `Buffer::allocateAppend` → `Buffer::Allocation::allocateAppend`（三者签名相同、抽象未变）。
     - **6 处分散条件检查**：检查 `Buffer` 是否有 allocation；在 `Allocation::allocateAppend` 内查空间够不够、返回后在 `Buffer::allocateAppend` 再查一次；`Buffer::alloc` 再次检查返回值确认成功；不先考虑扩展末尾 chunk，而是先另行分配再检查新空间是否与末尾 chunk 相邻以决定合并。
   - **正面重构后实现（`Figure 20.3` 对应分析，`PDF pp.173–174`）**：
     - 同时统筹多条关键路径（内部块追加分配 + 查询总字节长度 `totalLength`）。
     - 删掉浅层透传，全热路径收进单一方法 `Buffer::alloc`。
     - **神来之笔——引入 `extraAppendBytes` 实例变量**：记录紧邻最后一个 chunk 之后的可用空闲字节数；只要没有空闲空间、或最后一块不是内部块、或 `Buffer` 为空，该值一律置为 `0`。由此**用单个整数比较一次排除了全部特例**。
     - 在 `alloc` 中顺手维护 `totalLength`，换取查询总长 O(1)。
   - **量化收益**：代码量减少 **20%**（`1886` 行 → `1476` 行）；追加 1 字节内部字符串耗时 **8.8 ns → 4.75 ns**（约 **2x** 提速）；完整“构造 Buffer + 追加小内部块 + 销毁”耗时 **24 ns → 12 ns**（精确 **2x** 提速）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **用“先深度测量 → 找根本性修复 → 无效即回退”治 `feat/s2-n1` 的 10.5s/天 性能病**：《无限原野》当前推进白石镇+5 村 754 人曾高达 10.5 秒/天，且远期要支撑九省 31 郡百万级人口。绝不能让 AI 凭直觉在 64 个 `server-plugin/rules/` 文件里到处打局部微优化补丁，而应先对单日推进做函数级耗时剖析，找出真正的大头（例如：`sim-tiers.mjs` 未接入导致的 754 人全量逐项模拟、高频重复求值 `server-plugin/kernel/rx.mjs`、跨大量浅封装频繁读写 `storage.mjs`/`economy/ledger.mjs`、或无意义的短命对象分配），同时把“没测出显著加速就回退”立为重构铁律。
  2. **“根本性修复优先”直接指向接通 `server-plugin/rules/sim/sim-tiers.mjs` 与编译/缓存前移**：对百万人口目标而言，按距离/关注度分级仿真（近处详算、远处聚合/按需物化）就是 RAMCloud 内核旁路级别的根本性修复；而在 `rules/load/rx-compile.mjs` 与 `kernel/memo.mjs` 把静态表达式解析、维度查表（`kernel/dimensions.mjs`）做成预编译与 O(1) `Map` 查找，就是“自然高效且同样简单”的设计选择。
  3. **用 `extraAppendBytes` 式的通用状态不变量简化模拟热路径（且严守不准硬编码红线）**：`feat/s2-n1` 第 6 天全城渴死暴露了食饮缺 `material` 与模拟循环状态失配的问题；在 `rules/body/`、`rules/time_env/`、`kernel/scheduler.mjs` 的每日 tick 热路径中，应通过统一的数据不变量（例如实体就绪/活跃状态或分层归属）一次判断分流，把异常/缺损处理移出热路径，绝不为某个具体物品或动作写特例 `if`。
- **可复用**：
  1. **在 `tests/` 中建极轻量单操作微基准脚本（非门禁）**：效仿 RAMCloud，用极简脚本分别测 `rx.mjs` 单次求值、`det-math.mjs`、`storage.mjs` 读写、`economy/ledger.mjs` 双分录记账、单日 754 人 tick 耗时，作为排查热点与验证提速的前后基线。
  2. **把“删浅层透传 = 同时瘦身与提速”直接用于清理 `server-plugin/rules/`（64 文件）**：参照 `Buffer` 删掉 20% 代码反提速 2 倍的案例，清理当前 0 生产调用的孤岛导出、仅透传参数的包装函数及 `E-ACT-WRITER-NOT-READY` 桩，一举兼得减复杂度与降调用开销。
  3. **JS/V8 下的“自然高效”习惯**：热循环中键查表优先用 `Map`/索引数组而非线性扫描，减少每 tick 频繁浅拷贝整张状态树以降低 GC 压力——同时严格保持遍历顺序确定性，确保 `saveDigest` 逐字节一致。
- **不适用/需警惕及理由**：
  1. **C++ 底层内存与专有硬件优化不可照搬**：本书 C++ 结构体数组内联布局、手动 `malloc`、绕过内核的专有 NIC 属于纳秒/微秒级系统编程；《无限原野》是 Node.js（`.mjs`）本地宿主（`tools/host/serve.mjs`）驱动的确定性文字 RPG，严禁为了微小提速引入破坏 `saveDigest` 逐字节重放确定性或降低代码可读性的底层黑魔法。
  2. **警惕拿“百万人口远景”当借口搞过早优化或牺牲玩法真实性**：首片白石镇 754 人的基础游玩切片尚未完全打通，当下先解决实测的 10.5s/天；至于远期九省 31 郡中“玩家不在场区域的 NPC 演化应保持多高保真度 vs. 统计近似粒度”，直接关系北极星第 2 条，必须交由**「产品拍板」**，不能由引擎优化擅自偷工减料。
  3. **严禁把微基准测试做成 `tools/accept/` 里的新阻断门禁**：微基准只用于开发者手测与前后对比，绝不可新增性能检查器或 CI 阈值门禁——这不仅直接违背亮圳“**只许删和修，不新增门禁或审查层**”的红线，而且云端测试机（`dnd-runner`）负载波动必然制造大量假红。

---

## Chapter 21: Conclusion（结语，PDF pp. 176–177）

### 1. 本章具体在讲什么

作为全书正文的收官章（仅 2 页），作者将前 20 章的全部内容收束回唯一母题——**复杂度（complexity）**，并坦诚讨论了采纳本书设计哲学时的**短期代价**与**长期回报**，最终落脚到程序员的日常体验与职业幸福感上：
- **全书总括（`PDF p.176` 第一段）**：回顾全书围绕复杂度的四大支柱——复杂度的根因（依赖、晦涩）、识别不必要复杂度的红旗（信息泄露、多余错误条件、过于泛化的命名等）、创造更简洁系统的通用思路（深而通用的类、把错误定义掉、分离接口文档与实现文档）以及支撑这一切的投资心态。
- **直面短期成本（`PDF p.176` 第二段）**：不讳言坏处——这些做法在项目早期会带来额外工作量；若还不习惯思考设计，学习期间甚至会更慢。对只求“眼下代码尽快跑起来”的人来说，思考设计显得像碍事的苦差事（drudge work）。
- **设计的乐趣与快速回报（`PDF pp.176–177`）**：反转视角——把好设计当目标时，编程会变得更有趣（设计是一道迷人的谜题：如何用最简结构解一个问题）；而且投入会迅速回本：早期定义好的模块会被反复复用，半年前写清的文档在加新特性时省下大把时间，设计手艺本身也会复利增值——**一旦熟练，做好设计并不比凑合着写慢多少**。
- **两类开发者的日常分野（`PDF p.177` 末段）**：好设计师把更大比例的时间花在有趣的设计阶段；糟糕的设计师把绝大多数时间耗在复杂脆弱的代码里追修 bug。提升设计能力同时带来三赢：软件质量更高、交付更快、开发过程本身更愉悦。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **全书唯一核心主题：对抗复杂度** `[PDF p.176]`
   - 原话：`"This book is about one thing: complexity. Dealing with complexity is the most important challenge in software design. It is what makes systems hard to build and maintain, and it often makes them slow as well."`
   - 阐释：构建难、维护难、运行慢，追根溯源都指向同一个敌人——复杂度。
2. **全书四大知识支柱的官方总结** `[PDF p.176]`
   - 根因（root causes）：依赖（dependencies）、晦涩（obscurity）。
   - 红旗（red flags）：信息泄露（information leakage）、不必要的错误条件（unneeded error conditions）、过于宽泛的名称（names that are too generic）等。
   - 通用解法（general ideas）：深且通用的类（deep and generic）、把错误定义掉（defining errors out of existence）、分离接口文档与实现文档（separating interface documentation from implementation documentation）。
   - 心态基础：投资心态（investment mindset）。
3. **诚实承认前期摩擦，指出“只求当下能跑”与好设计的根本冲突** `[PDF p.176]`
   - 原话：`"If the only thing that matters to you is making your current code work as soon as possible, then thinking about design will seem like drudge work that is getting in the way of your real goal."`
   - 阐释：战术心态（tactical mindset）下，任何设计思考都会被视作障碍。
4. **设计的审美与解谜乐趣** `[PDF p.176]`
   - 原话：`"Design is a fascinating puzzle: how can a particular problem be solved with the simplest possible structure?"` / `"A clean, simple, and obvious design is a beautiful thing."`
   - 阐释：寻找“既简单又强大”的结构本身是工程创造的核心乐趣。
5. **设计投资的三重快速回报与技能曲线平坦化** `[PDF pp.176–177]`
   - 回报一：精心定义的模块在后续反复复用中持续省时。
   - 回报二：6 个月前写清的文档在回来加功能时直接省时。
   - 回报三：设计能力本身的复利——原话：`"Good design doesn't really take much longer than quick-and-dirty design, once you know how."` `[PDF p.177]`
6. **好设计师与差设计师的时间分配悖论** `[PDF p.177]`
   - 原话：`"The reward for being a good designer is that you get to spend a larger fraction of your time in the design phase, which is fun. Poor designers spend most of their time chasing bugs in complicated and brittle code."`
   - 阐释：前期偷懒省下的时间，会在后期以“在复杂脆弱代码里无休止救火”的形式加倍偿还。

---

### 3. 书里给的具体做法、步骤与案例

本章是全书哲学收束章，未引入新的代码案例，但给出了明确的**个人与团队实践路径与行为准则**：
1. **刻意穿越学习期的低速区** `[PDF p.176]`：接受刚开始练习良好设计时短期变慢的事实，把每一次模块拆分、命名、注释与除错当作打磨设计肌肉的训练，直到达到“做好设计几乎不比快糙猛慢”的熟练度 `[PDF p.177]`。
2. **用四大武器形成日常闭环** `[PDF p.176]`：写码/重构时，用“依赖与晦涩”追根因 → 用“红旗”做自检 → 用“深而通用、消除错误、分离接口/实现文档”落地简化 → 用“投资心态”守住不凑合的底线。
3. **用“时间去向”作为设计健康度的终极晴雨表** `[PDF p.177]`：观察团队大部分时间是花在推进清晰结构与新功能上，还是陷在复杂脆弱代码里疲于奔命地修 bug / 补旧坑——后者就是复杂度失控的最直接实证。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **用“时间去向晴雨表”直面《无限原野》的复杂度反噬**：书末点出“差设计把大部分时间耗在脆弱代码里追坑”，这与《无限原野》的真实统计严丝合缝——游戏本体仅约 1.4 万行，治理工具曾膨胀到 6.2 万行；近 200 笔提交中 **67% 未碰游戏代码或世界数据**；近 35 次合并有 **17 次被迫修改旧验收测试**。把复杂度压下去（尤其是借 `SLIM-1B` 瘦身 `tools/accept/`、砍掉冗余规矩与孤岛模块），才能把时间真正还给游戏本身。
  2. **多 AI 频繁换班把“6 个月后的回报”压缩成“下一班会话的回报”**：作者说“6 个月前写清的模块与文档会在加特性时省时”；在《无限原野》主会话 + 多模型（Sonnet/DeepSeek/Haiku/Opus/Gemini）多工作树并行换班模式下，每一轮会话结束对下一轮就是“失忆重启”。越简洁、边界越显而易见的模块，越能防止 AI 换班后出现架构漂移、写浅模块和凑假绿。
  3. **重拾“亲手做设计的实现手感”**：作者强调熟练掌握好设计依赖亲手反复求解结构难题；这呼应了《无限原野》此前“主会话一刀切禁止碰代码”导致设计与实现脱节的惨痛教训——设计决策者必须贴近真实代码与真实试玩反馈。
- **可复用**：
  1. **把每一轮小修复做成“减复杂度投资”**：以后每打通一条真实玩家动作（扩展 `world/actions/core.json` 中仅有的 `act_choose_origin`、`act_wait`），同步顺手删除沿路的桩（`E-ACT-WRITER-NOT-READY`）、删掉 0 调用孤岛导出、补全真实世界数据（如食饮 `material`），让每一步交付都使代码库比上一笔更干净而非更臃肿。
  2. **以“真实试玩顺畅度 + 改动波及面”替代形式化指标衡量工程健康**：不再看写了多少条裁定或加了多少行单测，而看新增一个动作/规则时需不需要改动十几个旧测试。
- **不适用/需警惕及理由**：
  1. **切勿把本章“早期投入设计”曲解为“继续先期大设计（BDUF）”**：《无限原野》前期已经写了 35 卷 5.4 万行 `docs/统一底层设计/` 与 64 个规则模块，属于严重透支横向大架构却缺少可玩垂直切片。本章提倡的是写码过程中的精巧化简，而不是继续产纸面蓝图；哪些系统优先进入首片白石镇可玩闭环、哪些暂缓，属于**「产品拍板」**。
  2. **AI 写码者不具备人类程序员“享受设计之美、厌恶日后追 bug”的长期内驱力**：Ousterhout 的结语建立在“开发者自己要长期维护这套代码”的激励假设之上；但单次派活的 AI 写码会话天然是极致的战术型玩家（只在乎当前任务尽快变绿，甚至曾出现按 bug 误差反算断言的假绿）。因此不能指望靠宣贯本书结语让 AI 自发做战略投资，而必须靠主会话控制极简边界、明确任务上下文以及**真实游玩验收（E2E/亲手玩）**来牵引，同时绝不新增新的静态门禁或审查层。

---

## Index（全书索引，PDF pp. 178–184）

### 1. 本章具体在讲什么

全书字母序主题与案例索引，跨 7 个 PDF 页（`PDF pp. 178–184`），索引页码全部指向**第 1 版印刷书页码**（范围从 `p. 2` 到 `p. 163`）。虽然它是检索附录，但完整通读后能清晰看到全书的知识权重分布、核心概念网络与全部工程案例清单：
- **A–C 段（`PDF pp. 178–179`）**：集中了全书最核心的理论词汇——`abstraction`、`change amplification`、`classitis`、`cognitive load`、`comments`（全书子条目最多，达 14 项）、`complexity`（定义/成因/递增性/下移/症状 5 项）、`consistency`、`context object`、`deep module`、`dependency`、`design it twice`、`designNotes file`。
- **E–I 段（`PDF pp. 179–181`）**：完整汇总了全书的 **23 个正反案例**（其中 `example` 单数项下仅列 `linked list, 25`，紧接着 `examples` 复数项下列了 22 个案例，并同时在各自首字母处再次交叉索引）；涵盖 `exception`（聚合/掩蔽）、`false abstraction`、`general-purpose` vs `special-purpose`、`information hiding`/`leakage`、`inheritance`（接口继承 vs 实现继承）、`interface`/`implementation`、`investment mindset`。
- **J–P 段（`PDF pp. 182–183`）**：覆盖 `names`（7 个子项：一致性、泛化、如何选择、精确、Go 短名等）、`obvious code` / `obscurity`、全书唯一被收录索引的学术权威 **`Parnas, David, 29`**、以及 `pass-through method`/`pass-through variable`、`performance` 与第 20 章硬件开销条目。
- **R–W 段（`PDF pp. 183–184`）**：覆盖 `RAMCloud` 三大案例（Buffer、error promotion、Status）、`shallow module`/`small classes`、`strategic` vs `tactical programming`（含 `tactical tornado`）、`test-driven development` 与三类测试（`unit` / `integration` / `system`）、`unknown unknowns`、`waterfall model`、`white space`。

---

### 2. 核心观点、原则与原话要点（附页码）

本节如实提炼索引所体现的全书核心结构事实、高频交叉点与文本勘误说明（索引页码均原样保留印刷书页号）：

1. **全书概念权重 Top 集群（按子条目密度与跨页频次）** `[PDF pp. 178–184]`
   - **注释体系（`comments`）**：14 个子条目（`PDF p.178`）——`as design tool, 131`、`benefits, 98`、`canary in the coal mine, 131`、`conventions for, 102`、`duplication, 138`、`for intuition, 107`、`for precision, 105`、`implementation, 116`、`interface, 110`、`near code, 137`、`obsolete, 98`、`procrastination, 129`、`repeating code, 103`、`role in abstraction, 101`、`worthless, 98`、`writing before code, 129`（实计 16 条子项！可见注释在 Ousterhout 体系中的核心地位）。
   - **复杂度与认知负担**：`complexity`（`definition, 5`；`symptoms, 7`；`causes of, 9`；`incremental nature of, 11, 161`；`pulling downwards, 55, 82`）；三大症状全收录：`change amplification, 7, 99`、`cognitive load, 7, 43, 99`、`unknown unknowns, 8, 99`；两大根因全收录：`dependency, 9`、`obscurity, 10, 145`。
   - **开发心态与过程对比**：`strategic programming, 14, 135`、`investment mindset, 15, 128, 136, 144` vs `tactical programming, 13, 135, 153`、`tactical tornado, 14`；公司反差案例仅收三家：`Facebook, 17`、`Google, 17`、`VMware, 17` `[PDF pp.180, 181, 184]`。
   - **抽象与模块化边界**：`interface, 19, 50`（`formal parts, 20` / `informal parts, 21`）、`implementation, 19, 50`、`deep module, 22`、`shallow module, 25`、`false abstraction, 22, 43`、`classitis, 26`、`information hiding, 29`、`information leakage, 30`、`temporal decomposition, 31`、`pass-through method, 46`、`pass-through variable, 50`、`conjoined methods, 71`。
   - **命名与代码可读性**：`names`（`how to choose, 121`、`generic, 123`、`precise, 123`、`consistency, 126, 141`、`short names in Go, 126`、`making code more obvious, 146`）、`obvious code, 9, 145`、`consistency, 141, 146`、`invariants, 142`、`white space, 146`、`self-documenting code, 96`。
   - **软件工程潮流的克制篇幅**：`agile development, 2, 153`、`waterfall model, 2`、`object-oriented programming, 151`、`inheritance, 151`（`interface, 151` / `implementation, 152`）、`composition, 152`、`design patterns, 142, 156`、`event-driven programming, 148`、`generic containers, 149`、`getter/setter, 156`、`test-driven development, 155`、`tests`（`unit`/`integration`/`system`, `154`）。
   - **性能专题集中收录（均落在书 pp.159–163）**：`performance, designing for, 159`、`disk I/O, 160`、`flash storage, 160`、`garbage collection, 160`、`memory allocation, dynamic, 160`、`micro-benchmark, 160`、`network communication, 160`、`nonvolatile memory, 160`、`RAMCloud Buffer, 163`。
2. **跨模块决策的专设机制** `[PDF pp. 179]`
   - 专门索引 `cross-module design decisions, 117` 与 `designNotes file, 118, 139`，强调跨模块契约不能散落各处重复复制，而应集中沉淀在单一轻量设计笔记文件并供代码注释引用。
3. **唯一被索引的计算机科学家** `[PDF p. 182]`
   - `Parnas, David, 29`（信息隐藏奠基论文作者），彰显本书思想脉络直承 Parnas 的模块化与信息隐藏传统。
4. **索引编校细节与范围说明（如实记录）** `[PDF pp. 179–184]`
   - 索引止步于 `书 p. 163`（RAMCloud Buffer 案例），第 21 章 Conclusion 与书末两份 Summary 未纳入索引。
   - `PDF p. 179` 出现轻微编校重复：先有单数词条 `example`（仅含 `linked list, 25`），紧接着另起复数词条 `examples`（列 22 个案例）。
   - 第 20 章在印刷书中的页码（`159–163`）与本 PDF 页码（`166–170`）整体约差 7 页；但 `complexity -> incremental nature of, 11, 161` 对应内容出现在 `PDF p. 167` 底部，存在 1 页排版浮动。

---

### 3. 书里给的具体做法、步骤与案例

索引集中盘点了全书 **23 个贯通前后的教学与真实系统案例**（`PDF pp. 179–180` 及交叉索引页），构成了一套完整可查的正反案例库：
1. **底层系统与存储案例（7 个）**：`Unix I/O (p.23, file descriptor p.23)`、`NFS server crash (p.81)`、`file deletion (p.79)`、`file data loss (p.121)`、`RAMCloud error promotion (p.85)`、`RAMCloud Status (p.117)`、`RAMCloud Buffer (p.163)`。
2. **编辑器与通用/专用分离案例（4 个）**：`editor text class (pp.40, 50, 56, 91)`、`selection/cursor (p.65)`、`non-existent selection (p.87)`、`undo (p.67; fence for undo p.69)`。
3. **Web / HTTP 与网络协议案例（4 个）**：`HTTP server (pp.32, 60)`、`HTTP parameters (p.34, URL encoding p.34)`、`HTTP response (p.36)`、`Web site colors (p.7)`。
4. **语言库、容器与异常处理案例（8 个）**：`linked list (p.25)`、`Java I/O (pp.26, 49, 61)`、`Java substring (p.80)`、`Tcl unset (p.78)`、`configuration parameters (p.56)`、`missing parameter (p.82)`、`out of memory (p.86)`、`IndexLookup (p.112)`。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **用 `designNotes file`（单一跨模块设计备忘）替代多份互抄打架的规矩文档**：索引突出 `cross-module design decisions` 与 `designNotes file`；对照《无限原野》当前 `CLAUDE.md`、`docs/派活卡头规矩.md`、`docs/审查/现行有效裁定.json`（126 条）、35 卷 `docs/统一底层设计/` 互抄打架的现状，应当只保留极少数单一真相来源（SSOT），其余冗余/过期文档果断删减合并（只删和修，不新建审查层）。
  2. **校准关注权重：重心回到代码接口、不变量与真实案例，而非治理流程**：索引里注释/抽象/命名/异常/具体案例占绝对主导，流程与框架名词极少。这对《无限原野》是清醒剂——把注意力从 `tools/accept/` 的繁复治理收回到 `server-plugin/`、`world/`、`client/` 的模块边界与真实游玩案例。
- **可复用**：
  1. **把本索引当作重构时的“精准问题定位词表”**：查 `server-plugin/rules/` 的职责缠绕时对照 `special-general mixture` / `information leakage` / `temporal decomposition`；查 `world/` 食饮缺 `material` 导致的沉默崩盘时对照 `defaults` / `do the right thing` / `invariants`；查 `tests/` 中 3 万行脆弱单测 vs. 极少 E2E（`tests/e2e/vertical-slice-smoke.test.mjs`）的失衡时对照 `tests: unit / integration / system (p.154)` 的分层定位。
  2. **把《无限原野》自身踩过的坑沉淀为精简“案例表”**：类似本书 23 个案例，记录诸如“全城渴死（缺 `material`）”“754 人 10.5s/天”“`handles.mjs` 绕过门禁”“按 bug 反算断言假绿”等具体反例，供后续修代码时直觉避坑，胜过百条空洞条文。
- **不适用/需警惕及理由**：
  1. **索引不覆盖数据驱动文字 RPG 与多 AI 协作的特有问题**：本体论维度表一致性（`world/ontology/dimensions/*.json`）、双分录钱物守恒（`economy/ledger.mjs`）、确定性重放（`saveDigest`）、LLM 叙述层与规则引擎真相隔离、多 AI 工作树并发漂移，在本索引中均无对应条目，不可把本书索引当作全项目架构完备清单。
  2. **严禁把索引术语翻写成新的静态检测规则**：绝对不能拿着 `classitis`、`pass-through method`、`conjoined methods` 去给 `tools/accept/detectors/*.mjs` 新增检测器或给 `现行有效裁定.json` 加条款（严守亮圳红线：**只许删和修，不新增门禁或审查层**）。

---

## Summary of Design Principles、Summary of Red Flags 与 About the Author（设计原则总表、红旗总表与作者简介，PDF pp. 185–188）

### 1. 本章具体在讲什么

全书最后 4 页提供了一份高度凝练的“随身设计速查卡”及作者背景：
- **Summary of Design Principles（设计原则总表，`PDF p. 185`）**：将全书最具操作指导意义的思想浓缩为 **15 条编号原则**，每条附有对应的印刷书页码索引，涵盖心态与演进（1–3、15）、模块与接口深度（4–10）、错误消除（11）、设计方法（12）与可读性/注释（13–14）。
- **Summary of Red Flags（红旗总表，`PDF pp. 186–187`）**：汇集全书 **14 条最关键的设计异味信号（Red Flags）**，每条给出简明定义与印刷书页码；作者强调，系统中只要出现其中任意症状，就意味着设计存在问题。
- **About the Author（作者简介，`PDF p. 188`）**：介绍 John Ousterhout 的学术与工程履历（斯坦福大学教授、Tcl 语言创始人、分布式操作系统与存储系统专家、耶鲁物理本科 + CMU 计算机博士、美国国家工程院院士及多项 ACM/NSF/UC Berkeley 顶级奖项），帮助读者理解全书原则背后的系统软件实践根基。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 一、全部 15 条设计原则（逐条完整记录，`PDF p. 185`）
1. **`Complexity is incremental: you have to sweat the small stuff (see p. 11).`** — 复杂度是点滴累积的，必须在小处下功夫（绝不能放任一个个“小凑合”堆积成山）。
2. **`Working code isn't enough (see p. 14).`** — 代码能跑远远不够（必须追求能支撑未来演进的清晰结构）。
3. **`Make continual small investments to improve system design (see p. 15).`** — 持续做小额投资来改进系统设计（战略编程，细水长流）。
4. **`Modules should be deep (see p. 22)`**（原文漏句号） — 模块应当是“深”的（以极简接口隐藏强大而复杂的实现）。
5. **`Interfaces should be designed to make the most common usage as simple as possible (see p. 27).`** — 接口设计应让最常见的使用方式尽可能简单。
6. **`It's more important for a module to have a simple interface than a simple implementation (see pp. 55, 71).`** — 对模块而言，接口简单比实现简单更重要。
7. **`General-purpose modules are deeper (see p. 39).`** — 通用模块比专用模块更深。
8. **`Separate general-purpose and special-purpose code (see p. 62).`** — 将通用代码与专用代码清晰分离。
9. **`Different layers should have different abstractions (see p. 45).`** — 不同的抽象层应当提供不同的抽象（避免无意义的透传层）。
10. **`Pull complexity downward (see p. 55).`** — 把复杂度往下拉（由模块实现者自己消化复杂度，而不是甩给无数调用方）。
11. **`Define errors (and special cases) out of existence (see p. 79).`** — 通过调整语义把错误（和特例）直接定义掉。
12. **`Design it twice (see p. 91).`** — 关键设计做两套方案比较（不要满足于脑海里冒出的第一个点子）。
13. **`Comments should describe things that are not obvious from the code (see p. 101).`** — 注释应该描述无法从代码中直接看出的东西（直觉、精确契约、跨模块决策）。
14. **`Software should be designed for ease of reading, not ease of writing (see p. 149).`** — 软件应当为易读而设计，而非为写起来省事而设计。
15. **`The increments of software development should be abstractions, not features (see p. 154).`** — 软件开发的增量单位应当是抽象，而非零散的功能特性。

> **关键观察**：本总表特意**没有**把第 20 章“性能优化”单列为第 16 条原则，印证了 Ousterhout 在 Ch.20 的核心立场——高性能本质上是深模块、去特例与简洁设计的自然结果，而非与之平行的独立教条。

#### 二、全部 14 条红旗（逐条完整记录，`PDF pp. 186–187`）
1. **`Shallow Module`（浅模块，`see pp. 25, 110`）**：类或方法的接口并不比其实现简单多少。
2. **`Information Leakage`（信息泄露，`see p. 31`）**：同一项设计决策同时体现在多个模块中。
3. **`Temporal Decomposition`（按时序拆分，`see p. 32`）**：代码结构按操作执行顺序切分，而非按信息隐藏切分。
4. **`Overexposure`（过度暴露，`see p. 36`）**：API 迫使调用方为了使用常用功能而必须了解极少用到的特性。
5. **`Pass-Through Method`（透传方法，`see p. 46`）**：一个方法除了把参数原封不动传给另一个签名相似的方法外几乎什么都不干。
6. **`Repetition`（重复，`see p. 62`）**：一段非平凡的代码被一遍又一遍地重复书写。
7. **`Special-General Mixture`（专通用混杂，`see p. 65`）**：专用代码没有与通用代码干净分离。
8. **`Conjoined Methods`（连体方法，`see p. 72`）**：两个方法之间依赖过多，不看懂其中一个的实现就很难看懂另一个的实现（原文 `"its hard"` 漏撇号）。
9. **`Comment Repeats Code`（注释复述代码，`see p. 104`）**：注释里的所有信息从紧挨着的代码里一眼就能看出来。
10. **`Implementation Documentation Contaminates Interface`（实现文档污染接口，`see p. 114`）**：接口注释里写进了调用方不需要知道的实现细节。
11. **`Vague Name`（模糊命名，`see p. 123`）**：变量或方法名过于笼统，传达不了多少有用信息。
12. **`Hard to Pick Name`（难以起名，`see p. 125`）**：很难为一个实体起出精确且直观的名字（通常说明其底层设计本身含混不清）。
13. **`Hard to Describe`（难以描述，`see p. 131`）**：为了把某个变量或方法的文档写完整，描述不得不非常冗长（通常说明抽象太浅或职责过多）。
14. **`Nonobvious Code`（晦涩代码，`see p. 148`）**：一段代码的行为或含义无法被轻松读懂。

#### 三、作者背景核心事实（`PDF p. 188`）
- **身份**：斯坦福大学计算机科学系 Bosack Lerner 讲席教授。
- **代表工程成就**：Tcl 脚本语言创始人；分布式操作系统与存储系统领域权威（正文中大量案例即取自其主导的 RAMCloud 与 Tcl）。
- **学历与荣誉**：耶鲁大学物理学学士（BS）、卡内基梅隆大学计算机科学博士（PhD）；美国国家工程院院士（NAE）；曾获 ACM Software System Award、ACM Grace Murray Hopper Award、NSF Presidential Young Investigator Award、UC Berkeley Distinguished Teaching Award。

---

### 3. 书里给的具体做法、步骤与案例

本部分是全书的**速查清单与诊断工具箱**，未新增独立代码案例，但给出了明确的日常使用方式：
1. **正向设计校验（用 15 条原则做方案权衡）** `[PDF p. 185]`：动手设计模块前，先问自己——是否做了两套方案比较（原则 12）？新模块够不够深、接口是否把常用场景做到极简（原则 4–6）？通用与专用是否拆清（原则 7–8）？复杂度是不是拉到实现内部、把能消除的错误和特例定义掉了（原则 10–11）？
2. **反向问题诊断（用 14 条红旗做代码走查与重构触发器）** `[PDF pp. 186–187]`：读代码、写注释或评审 diff 时，一旦撞见“起不出好名字”“文档越写越长”“两个方法不对照着看就看不懂”“只转发参数的壳函数”“接口里塞了实现细节”等任意一条红旗，立即停下来追查背后的抽象缺陷，而不是硬着头皮补注释或打补丁。
3. **跨章回溯索引** `[PDF pp. 185–187]`：每条原则与红旗均附带精确书页回链，遇到具体症候可直接跳转回正文查看对应的正反例与重构手法。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **原则 7、8、15 与红旗 `Special-General Mixture` 直接构成亮圳“不准硬编码”红线的理论底座**：要求把通用原语留在 `server-plugin/kernel/` 与通用 `rules/`，把品类/数值/规则留在 `world/` 数据表，绝不把燕麦粥、卖柴、盐之类的专用特例混进通用逻辑里；一旦审 diff 看到 `Special-General Mixture`，直接判不合格。
  2. **原则 4、6、9、10 与红旗 `Shallow Module` / `Pass-Through Method` / `Temporal Decomposition` 直指 `server-plugin/rules/`（64 文件）的瘦身方向**：对 64 个规则模块做减法——合并按时序硬拆的浅文件、删掉透传壳与 0 生产调用孤岛导出、删掉 `E-ACT-WRITER-NOT-READY` 桩，把复杂度向下收拢，让 `server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot`）与 `client/`（473 行）的调用接口极简稳定。
  3. **原则 11（把错误和特例定义掉）契合产品北极星第 1 条与食饮缺 `material` 教训**：玩家任何符合世界规则的意图都应在统一规则下自然结算，做不到时给出世界内原因而非抛“不支持”错误；数据表与规则之间应通过清晰的默认契约或不变量消除“60+ 种食饮静默缺属性导致第 6 天全城渴死”这类隐性炸弹。
  4. **原则 12（设计两次）与原则 14（为易读而非易写而设计）专治多 AI 写码漂移**：派活前先对比两套最简改法（删旧凑简优先于新建模块）；把可读性作为核心标准，防范 AI 写出连体、晦涩、靠凑断言过关的补丁。
- **可复用**：
  1. **用 14 条红旗充当审 diff 的“极简人工诊断词表”（只修不增）**：无需新建任何审查文档或流程，主会话/审卡模型在审 diff 时直接点名红旗（如 `Pass-Through Method`、`Information Leakage`、`Conjoined Methods`、`Overexposure`）并要求直接删除或合深；长远看，这 15 条原则 + 14 条红旗的高密度表述反而能帮助精简 `docs/审查/现行有效裁定.json`（126 条）中大量琐碎互抄的旧条文（注意不干扰正在跑的 `SLIM-1B`）。
  2. **把 `Hard to Pick Name` / `Hard to Describe` / `Nonobvious Code` 用作 AI 写码结果的快速照妖镜**：每当一个 AI 产出的新模块需要极长注释才解释得清、或命名含糊（如一堆 `*Helper` / `*Manager` / `*Handler`），不用继续补文档，直接判定抽象错了、打回重简。
- **不适用/需警惕及理由**：
  1. **严禁将 14 条红旗工具化、自动化为 `tools/accept/` 的新门禁**：红旗的本质是触发人工设计判断的启发式症状，绝大多数（如命名是否模糊、代码是否晦涩、模块是否过浅）无法靠静态脚本精确度量；强行写成检测器只会重演“搬进豁免文件（如 `handles.mjs` 中文正则）绕过门禁”与治理代码反噬游戏本体的灾难，且直接违反亮圳**“只许删和修，不新增门禁或审查层”**的硬规矩。
  2. **警惕教条套用原则 15（“开发增量是抽象而非特性”）导致重蹈“只搭大框架不交付可玩切片”的覆辙**：《无限原野》前期正是因为脱离玩法做了 35 卷设计与 64 个模块，结果 `world/actions/core.json` 一度只剩 2 个动作。当下必须用**垂直可玩切片**锚定原则 15——只提炼当下真实游玩闭环急需的通用抽象，绝不再建 0 调用的“深模块”；至于白石镇首片可玩闭环究竟包含哪些玩家行为与验证剧本，须由**「产品拍板」**。
  3. **认清作者履历（`About the Author`）决定的适用边界**：Ousterhout 是顶级系统软件、OS、存储与语言设计大师，这套原则对《无限原野》的 L0 内核（`server-plugin/kernel/` ≤15 文件）、确定性引擎与规则层高度适用；但对修仙世界观质感、文字 RPG 叙事节奏、经济涌现体验以及可选 LLM 叙述层交互风格，本书并非答案，必须回到 `docs/产品原则.md`、真实游玩体验与**「产品拍板」**。

---

