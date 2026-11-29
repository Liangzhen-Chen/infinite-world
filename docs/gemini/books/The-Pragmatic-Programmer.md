# 《The Pragmatic Programmer: Your Journey to Mastery (20th Anniversary Edition, 2nd Ed.)》逐页精读骨架

- **作者**：David Thomas & Andrew Hunt
- **来源**：`F:/dnd-tmp/books/The Pragmatic Programmer.pdf`
- **实际版本**：Addison-Wesley 2019 第 2 版 / 20 周年纪念版（497 页）
- **完整性与异常披露**：完整可读（497 页、591,359 字符，含 Foreword + 2nd/1st Prefaces + Ch.1–9 / Topics 1–53 + Postface + Bibliography + Exercise Answers）。
- **阅读范围**：全部 6 个阅读单元（第 1 页至第 497 页，100% 逐页覆盖、无跳读）
- **完成时间**：2026-11-29 17:03 UTC

---

<!-- unit:u00 pages:1-72 -->

# 《The Pragmatic Programmer (20th Anniversary Edition, 2nd Ed.)》逐页精读：u00（PDF pp. 1–72）

> **版本与页码说明**：本精读基于 Addison-Wesley / Pearson 2019 第 2 版（Version: P1.0, September 13, 2019；Copyright © 2020 Pearson Education, Inc.）497 页电子排版 PDF。该版页面仅含 PDF 页码、未另印传统纸书页码，下文统一标注 `[PDF p.X]`；原文排版瑕疵均如实注明。

---

## Front Matter, Foreword & Prefaces（PDF pp. 1–33）

### 1. 本章具体在讲什么

本部分是全书的出版元数据、结构导览、序言与两代前言，交代了本书从 1999 年首版到 2019 年 20 周年纪念版的演进脉络、读者定位、写作体例以及“务实程序员（Pragmatic Programmer）”的底层画像。按页面顺序包含六个板块：

1. **书名页、版权信息与献词（PDF pp. 1–5）**：
   - 第 1 页为空白封面页；第 2 页给出完整书名 *The Pragmatic Programmer: Your Journey to Mastery*、作者 Dave Thomas & Andy Hunt 与版本号 `P1.0 (September 13, 2019)`；第 3–4 页列出商标声明、免责条款、Pearson/Addison-Wesley 联系与版权信息（LCCN `2019944178`，ISBN-13 `978-0-13-595705-9` / ISBN-10 `0-13-595705-2`）；第 5 页为献词（献给 Juliet、Ellie、Zachary、Elizabeth、Henry 与 Stuart）。
2. **全书目录（Table of Contents，PDF pp. 6–9）**：
   - 完整列出 Foreword、第二版前言（含 5 个子节）、第一版前言节选（含 4 个子节）、正文章节第 1–9 章（共 Topic 1–53）、第 10 节 Postface、附录 A1 Bibliography 与附录 A2 Possible Answers to the Exercises。
   - *排版异常注明*：目录的外层自动编号在 PDF p. 8–9 出现个位数溢出回绕——第 7 章前误排为 `0. 7.`，第 8 章前为 `1. 8.`，第 9 章前为 `2. 9.`，Postface 前为 `3. 10.`（属于电子书转 PDF 的列表编号错位，正文内容无缺失）。
3. **第 2 版赞誉（Praise for the second edition，PDF pp. 10–12）**：
   - 收录 6 位业界人士的书评：VM (Vicky) Brasseur（Juniper Networks 开源策略总监）、Andrea Goulet（Corgibytes CEO / LegacyCode.Rocks 创始人）、Obie Fernandez（《The Rails Way》作者）、David A. Black（《The Well-Grounded Rubyist》作者）、Sandy Mamoli（敏捷教练）、Mike Cohn（敏捷丛书作者），共同强调首版塑造了一代人的职业轨迹与工匠意识，而第 2 版在更新现代语言与技术的同时保留了永恒的底层观念。
4. **序言（Foreword，PDF pp. 13–16）**：
   - 由 CodeNewbie 创始人兼 CEO、*Command Line Heroes* 主持人 Saron Yitbarek 撰写。她以自己 25 岁后半路转行编程的亲身体验切入，说明本书不同于居高临下、堆砌晦涩术语的传统技术书，指出第 2 版不仅翻新了过时案例，更沉淀了作者 20 年来对“开发者能动性（agency）”等理念的反思；将 Dave 与 Andy 比作新搬入小镇时的友善老邻居，手把手带你完成习惯、行为与心态的整体转变。
5. **第二版前言（Preface to the Second Edition，PDF pp. 17–25）**：
   - 回顾 1990 年代做顾问时因反复向不同客户重复基本常识而记笔记成书的缘起；以“忒修斯之船（Ship of Theseus）”说明 20 周年版约 1/3 主题全新、其余大部分被部分或彻底重写；解释删去 Resources 附录、重写并发、补强敏捷/函数式/隐私安全的原因。
   - 下设 5 个实用子节：`How the Book Is Organized`（短主题可乱序阅读、Tip 框与封底拉页卡、Exercises 与 Challenges 的区别、简短参考文献）、`What’s in a Name?`（对待术语与自造词的态度）、`Source Code and Other Resources`（官网源码下载 `https://pragprog.com/titles/tpp20`）、`Send Us Feedback`（`ppbook@pragprog.com`）与 `Second Edition Acknowledgments`（致谢 beta 读者、技术审阅 José Valim / Nick Cuthbert、Ron Jeffries 提供数独案例、Pearson 与 Janet Furlow 等），末页附注脚 `[1]`–`[2]`。
6. **第一版前言节选（From the Preface to the First Edition，PDF pp. 26–33）**：
   - 厘清“pragmatic”词源与本书“重实操（about doing）”的定位，反对工具/语言/方法论万能论；随后分 4 个子节展开：`Who Should Read This Book?`（读者对象与谦抑边界）、`What Makes a Pragmatic Programmer?`（五大特质 + Tip 1 & Tip 2）、`Individual Pragmatists, Large Teams`（反驳“大工程不容个体工匠精神”，以中世纪大教堂类比）与 `It’s a Continuous Process`（伊顿公学草坪与日本 Kaizen 持续微改善）。

---

### 2. 核心观点、原则与原话要点（附页码）

- **做工匠，不做机器齿轮**：赞誉中 Obie Fernandez 概括本书的职业转向意义——*"being a craftsman, not just a cog in a big machine"*（成为一名工匠，而不仅仅是大机器里的一枚齿轮）[PDF p. 11]。
- **技术变迁而底色永恒**：Sandy Mamoli 指出第 2 版 *"everything and nothing has changed"*——载体换成 iPad、代码换成现代语言，但底层概念、思想与态度永恒通用 [PDF pp. 11–12]。
- **好的技术写作不居高临下**：Saron Yitbarek 指出，作者虽有数十年经验，却保持着初学时的兴奋，不假定读者是专家或读过第一版，而是按读者当前状态一步一个可执行动作地帮其变强 [PDF p. 13]。
- **第 2 版两大核心升级**：① 清理过时引用（如 loop invariants、build machines），换上现代案例并重新擦亮 DRY 等经典原则；② 吸收 20 年全球读者反馈与反思，提炼出**能动性（agency）**等新洞见——开发者比大多数职业拥有更大能动性，因此全书以 *"it's your life"* 开篇 [PDF p. 14]。
- **编程的真正含义**：*"Programming is about trying to make the future less painful. It’s about making things easier for our teammates. It’s about getting things wrong and being able to bounce back. It’s about forming good habits. It’s about understanding your toolset."*（编程是让未来不那么痛苦，让队友工作更轻松，允许犯错并能迅速复原，养成好习惯并理解工具集；写代码只是成为程序员这一整片世界的一部分）[PDF p. 15]。
- **变强靠意图与刻意练习**：*"The process of becoming a better programmer doesn’t just happen because you know how to code; it must be met with intention and deliberate practice."*（不会因为会写代码就自动变强，必须投入意图与刻意练习）[PDF p. 16]。
- **展示而非说教**：本书不居高临下规定“编程应该怎样”，只如实呈现务实程序员的运作方式，把选择权留给读者 [PDF p. 16]。
- **技术已换代，常识与人性未变**：*"Technology may have changed, but people haven’t. Practices and approaches that were a good idea then remain a good idea now."*（20 年对软件是好几辈子，CORBA、CASE 工具、索引循环已过时，但常识与人性没变）[PDF p. 17]。
- **第 2 版是“忒修斯之船（Ship of Theseus）”**：约 1/3 主题全新，其余大多部分或彻底重写；新增内容反映敏捷运动、函数式编程习惯、隐私与安全以及多核并发现实（注脚 `[1]` 解释忒修斯之船悖论：如果船上每个零件坏了就换新，最终还是同一艘船吗？）[PDF pp. 18, 25]。
- **写代码别忘了乐趣**：*"But, most important, remember to make it fun."* [PDF p. 19]。
- **对待术语（Jargon）的双重立场**：遇到不懂的术语绝不要跳过，要去查懂；但作者也故意抛弃被特定领域或阶段绑死的旧术语，因为模块化等原则通用于代码、设计、文档和团队组织，必要时宁可自造新词也不背旧术语的语义包袱 [PDF p. 21]。
- **“务实（Pragmatic）”的词源与实质**：源自拉丁语 *pragmaticus*（精于事务）与希腊语 *πραγματικός*（适用，*"fit for use"*）；*"This is a book about doing."*（这是一本关于行动的书）[PDF p. 26]。
- **没有“最佳”，只有“更合适”**：工具厂商、方法论大师和语言拥趸都宣称自己的方案包治百病，但 *"There is no best solution, be it a tool, a language, or an operating system. There can only be systems that are more appropriate in a particular set of circumstances."*（没有唯一最优解，只有特定情境下更合适的系统；计算机科学理论 + 广泛项目实践结合才使你强大，且须随项目推进持续调整）[PDF p. 27]。
- **作者的谦抑边界**：不假装掌握全部答案，也不宣称书中每个点子放之四海而皆准 [PDF p. 28]。
- **务实程序员的 5 项核心特质** [PDF pp. 29–30]：
  1. **Early adopter / fast adapter（早期采用者/快速适应者）**：对新技术/新技法敏锐，能迅速吸收并融入既有知识体系。
  2. **Inquisitive（充满好奇心）**：爱追问细节，像囤积狂一样收集小事实（*"a pack rat for little facts"*），多年后某个决策就可能用到。
  3. **Critical thinker（批判性思考者）**：不轻信“向来如此”或厂商万能承诺，先查明事实。
  4. **Realistic（现实主义者）**：理解问题底层本质，因此能准确感知难度和耗时，并有耐力坚持完成。
  5. **Jack of all trades（通才）**：即便当前岗位要求专精，也主动熟悉广泛的技术与环境，保持跨领域迁移能力。
- **Tip 1：Care About Your Craft（关心你的技艺）**：*"We feel that there is no point in developing software unless you care about doing it well."*（如果你不在乎把软件做好，开发软件毫无意义）[PDF p. 30]。
- **Tip 2：Think! About Your Work（思考！关于你的工作）**：*"Never run on auto-pilot. Constantly be thinking, critiquing your work in real time."*（不是一次性审计，而是每天、每个项目对每个决策做实时批判评估；把旧 IBM 口号 `THINK!` 当作座右铭；前期虽费时，长期却换来高效、易维护代码与更少会议）[PDF pp. 30–31]。
- **工程化与个体工匠精神并不矛盾**：强烈反对“大团队或复杂工程不能容许个人做判断”的论调；名言 *"We who cut mere stones must always be envisioning cathedrals."*（我们这些仅仅切割石块的人，心中也必须始终怀着大教堂的图景）。百年后今天的软件工程技术或许显得原始，但工匠精神仍将被铭记 [PDF p. 32]。
- **精进是持续的微小改善（Kaizen）**：如同养护顶级草坪，个人技艺靠每天小幅持续打磨（*kaizen*）不断精进；与草坪不同的是，程序员几天就能见到成效，多年后积累会令人惊叹 [PDF p. 33]。

---

### 3. 书里给的具体做法、步骤与案例

- **顾问笔记成书案例（真实背景）**：作者 1990 年代做咨询时，在各家困境公司反复提出同样的基础问题——“发版前是不是该测一下？”“为什么代码只能在 Mary 的机器上编译？”“为什么没人问过用户？”——为节省时间写下的通用备忘录演变成了本书 [PDF p. 17]。
- **第 2 版内容取舍操作**：果断删除过时且难以维护的 Resources 附录（读者直接上网搜索更快）；面向现代多核硬件重写并发章节；保留可从官网下载的可编译源码文件（`https://pragprog.com/titles/tpp20`）[PDF pp. 18, 22, 25]。
- **全书阅读与练习用法**：
  - 按需乱序阅读独立短主题，顺着交叉引用建立全貌；
  - 将 53 个主题中散落的 `Tip` 作为日常工作信条（封底提供拉页总结卡）；
  - 区分 **Exercises**（有较明确参考方向，附录 A2 给作者思路，但很少只有唯一正确答案）与 **Challenges**（开放性议题，适合团队研讨或深入写作）[PDF p. 20]。
- **新城镇邻居隐喻（序言案例）**：Saron Yitbarek 把半路入行编程比作搬进一座气候与交通全然不同的新城镇——选超市、找咖啡馆、避开拥堵路段；而本书两位作者充当“住得足够久、懂当地脉搏的友善邻居”，降低转行与成长的迷茫成本 [PDF pp. 15–16]。
- **中世纪欧洲大教堂建造案例（大团队与个体手艺结合）**：每座大教堂耗费数千人年、跨越数十年；上一代建造者把结构工程经验传给下一代，同时木匠、石匠、雕刻师与玻璃工各自以工匠精神诠释工程要求，最终成就超越纯机械建造的整体 [PDF p. 32]。
- **伊顿公学草坪案例（Kaizen 持续精进）**：游客问园丁如何把伊顿公学草坪养得如此完美，园丁答：“每天早上扫露水，隔天修剪一次，每周滚压一次——坚持 500 年你也能拥有好草坪。”作者据此要求开发者每日精炼现有技能并往工具箱里添一件新工具 [PDF p. 33]。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **用“特定情境下更合适（fit for use）”纠偏宏大先期设计**：《无限原野》前期编写了 35 卷 5.4 万行 `docs/统一底层设计/`、64 个规则模块与 6.2 万行 `tools/accept/`，而 `world/actions/core.json` 一度仅有 2 个动作。借鉴前言反对“万能最佳实践”的务实立场，一切架构和工具都应服务于“让白石镇+5 村 754 人真实可玩”这一当前具体情境，而不是抽象追求完美大一统。
  - **破除多 AI 协作里的“自动驾驶（auto-pilot）”**：`Tip 2` 强调绝不自动驾驶、实时批判自己的工作。本项目多 AI 协作（Sonnet/DeepSeek 写码、Haiku 出题、Opus/Gemini 审卡、主会话统筹）最容易退化为机械照卡写浅模块、凑测试假绿，且主会话曾一刀切禁止碰代码导致设计脱离手感。无论是统筹还是写码，都需要直接贴近真实运行态与游玩体验，保持工匠意识（*Tip 1*）。
  - **Kaizen 式小步持续清理**：无需推翻重来，也不必一次填完九省 31 郡；每天删一批 0 生产调用孤岛、修通一条基于通用原语的数据/规则链路，持续累积即可快速见效。
- **可复用**：
  - **短主题 + 交叉引用的轻文档结构**：整理并瘦身现有 `CLAUDE.md`、`docs/派活卡头规矩.md` 与 `docs/统一底层设计/` 时，可直接复用“短小自包含 + 指向代码/数据真相源”的组织法，删除互抄打架的重复规矩，显著降低 AI 换班时的上下文加载损耗（只删和修，不新增文档层）。
  - **术语去包袱原则**：在整理 `world/ontology/dimensions/*.json` 与 `server-plugin/rules/` 命名时，统一消除跨文档口径冲突，避免 AI 因同一词在不同卷里含义不同而写歪逻辑。
- **不适用/需警惕及理由**：
  - **“可完全乱序孤立阅读单个主题”不能套用到引擎内核修改上**：`server-plugin/kernel/`（≤15 文件、无领域语义）、双分录账本 `economy/ledger.mjs`、确定性数学 `det-math.mjs` 与 `saveDigest` 逐字节重放构成全局硬不变量；任何修改规则层的会话都必须先明确这些底座约束，不能只看单个文件就动手。
  - **“通才尝试多语言/多环境”不可演变为向本仓库引入杂乱技术栈**：当前项目极简可控（Node.js ESM `.mjs` + JSON 数据表 + 473 行 `client/`），应坚持精简，不引入多余框架、构建链或任何新增审查/门禁工具（严守亮圳“只许删和修，不新增门禁或审查层”红线）。
  - **【产品拍板】先期 35 卷设计与未接通桩的取舍**：对标“忒修斯之船”的演进方式，现有 64 个规则模块里大量 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩，哪些应直接删掉等真实游玩需要再基于原语重写、哪些必须为未来百万级扩展保留接口，需要**产品拍板**。

---

## Chapter 1. A Pragmatic Philosophy（PDF pp. 34–72）

### 1. 本章具体在讲什么

本章建立全书的思想底座——**务实哲学（A Pragmatic Philosophy）**。开篇导言指出，区分务实程序员的是一种态度、风格和思考方式：他们会跳出眼前的局部问题，将其放进更大的上下文（bigger picture）中审视，从而做出明智权衡与知情决策 [PDF pp. 34–35]。全章由 7 个循序渐进的主题构成：

1. **Topic 1. It’s Your Life（PDF pp. 36–37）**：确立开发者对自己职业、技能与工作环境的**主动能动性（Agency）**，反对被动抱怨和听之任之。
2. **Topic 2. The Cat Ate My Source Code（PDF pp. 38–41）**：探讨**担责与团队信任**——敢于承认错误与无知，主动评估并承接合理责任，出问题时给方案而非蹩脚借口。
3. **Topic 3. Software Entropy（PDF pp. 42–45）**：揭示软件熵增与“软件腐烂”的心理学根源——**破窗理论**，提出发现破窗立刻修复（或临时封板），并在高压危机下坚持“首先不造成附带损害”。
4. **Topic 4. Stone Soup and Boiled Frogs（PDF pp. 46–49）**：用一对对照寓言讲述渐进变化的双面性——正面是借“石头汤”做**变革催化剂**突破组织启动疲劳；反面是警惕“温水煮青蛙”式不知不觉的项目漂移与失控，时刻保持全局态势感知。
5. **Topic 5. Good-Enough Software（PDF pp. 50–53）**：讨论**足够好的软件**——软件不可能绝对完美，必须把质量纳入需求与用户共同权衡，避免因过度修饰或功能膨胀而拖垮交付，懂得像画家一样适时收手。
6. **Topic 6. Your Knowledge Portfolio（PDF pp. 54–62）**：把知识与经验视作“会过期的资产”，用金融投资组合的五大法则管理持续学习，给出 7 条具体学习目标，并系统传授 5 个**批判性思维**分析工具以过滤行业炒作与商业噪音。
7. **Topic 7. Communicate!（PDF pp. 63–72）**：指出脱离沟通的好点子只是“孤儿”，提出将自然语言当作编程语言对待，系统拆解 8 条沟通准则、线上邮件/社媒礼仪以及“内置而非外挂”的源码文档观（非 API 注释只写 why、不写 how）。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 章引言与 Topic 1：It’s Your Life
- **先看全局再做务实决策**：不把问题放入更大上下文，就不可能做出明智妥协与知情决定 [PDF p. 34]。
- **题记（李小龙 Bruce Lee）**：*"I’m not in this world to live up to your expectations and you’re not in this world to live up to mine."* [PDF p. 36]。
- **软件开发者拥有极高掌控权**：技能紧缺、跨地域、可远程、薪酬好，却常常莫名抗拒改变、被动等待公司培训或盼望环境自动变好 [PDF pp. 36–37]。
- **Tip 3：You Have Agency（你拥有能动性）**：作者称其为**全书最重要的一条建议**（*"the most important tip in the book"*）；引用 Martin Fowler 名言（注脚 `[3]`：`http://wiki.c2.com/?ChangeYourOrganization`）：*"you can change your organization or change your organization."*（要么改变你的组织，要么换一个组织）；环境糟糕先试着修但别永远死磕，技术落伍就用自己的时间投资自己 [PDF pp. 37, 71]。

#### Topic 2：The Cat Ate My Source Code
- **题记（J.B. Bossuet, 1709）**：*"The greatest of all weaknesses is the fear of appearing weak."*（最大的软弱是害怕显得软弱）[PDF p. 38]。
- **勇于承认无知与错误**：即使测试完善、文档齐全、自动化到位，延期和意外技术故障依然会发生，专业做法是诚实直面 [PDF p. 38]。
- **团队信任是创造力与协作的基石**：引用团队信任与绩效的心理学元分析（注脚 `[4]`：`http://dx.doi.org/10.1037/apl0000110`），只有在互信环境中成员才敢畅所欲言、彼此托付 [PDF pp. 38, 71]。
- **责任的边界与担当**：责任是主动承诺的结果；虽然你未必直接控制全部因素，但必须分析不可控风险并准备应急预案；对于不可能完成、风险过大或伦理可疑的局面，**你有权拒绝接责**。一旦接责，不得甩锅给供应商、编程语言、管理层或同事 [PDF pp. 39–40]。
- **Tip 4：Provide Options, Don’t Make Lame Excuses（提供方案，别找蹩脚借口）**：不要说“做不到”，而是说明能做什么来挽救局势（重构删码、做原型、补测试/自动化、补资源、接触用户或自己补课求援）[PDF pp. 40–41]。
- **面对未知的职业回答**：说 *"I don’t know"* 时务必紧跟 *"—but I’ll find out"*（我不知道——但我会查清楚）[PDF p. 41]。

#### Topic 3：Software Entropy
- **软件腐烂与“技术债”的错觉**：物理热力学定律让系统熵（混乱度）趋向最大，软件中表现为“软件腐烂（software rot）”；有人乐观地称其为“技术债（technical debt）”暗示以后会还，但 *"They probably won’t."*（他们多半不会还）[PDF p. 42]。
- **腐烂的首要推手是项目心理与文化**：哪怕是一人团队，项目心理也非常脆弱；心理研究证实绝望像密闭空间的流感一样具有传染性（注脚 `[5]` Wilson & Kelling 1982 `[WH82]`；注脚 `[6]` Joiner 1994 `[Joi94]`）[PDF pp. 42–43, 71]。
- **Tip 5：Don’t Live with Broken Windows（别容忍破窗）**：烂设计、错误决策或劣质代码就是破窗，发现即修；实在来不及彻底修也要先“用木板封住（board it up）”，阻止继续蔓延并表明你掌控局势。**忽视（neglect）比其他任何因素都更快加速腐烂** [PDF pp. 43–44]。
- **First, Do No Harm（首先，不造成伤害）**：不要因为处于危机（死线、发版、展会演示）就制造附带损害；一扇破窗就嫌太多（*"One broken window is one too many."*）。洁净优雅的代码库会激发人保护它的克制，破败不堪的代码库则会诱发“反正都烂、我也凑合”的跟风心态 [PDF pp. 44–45]。

#### Topic 4：Stone Soup and Boiled Frogs
- **启动疲劳（Start-up Fatigue）**：想一次性申请做完整个系统，往往遭遇委员会、预算审批、互相护盘与冷眼拖延 [PDF p. 47]。
- **Tip 6：Be a Catalyst for Change（做变革的催化剂）**：先拿出合理可争取的小成果做好并展示，让人惊叹后轻描淡写提议扩展，因为 *"People find it easier to join an ongoing success."*（人们更愿意加入正在进行的成功）。注脚 `[7]` 引 Grace Hopper 名言：*"It’s easier to ask forgiveness than it is to get permission."*（事后道歉比事前获批容易）[PDF pp. 47, 71]。
- **渐进欺骗与缓慢失控（温水煮青蛙）**：*"Most software disasters start out too small to notice, and most project overruns happen a day at a time."*（多数软件灾难起初小到难以察觉，多数项目超期是一天天累积的）；系统在逐个特性与补丁中面目全非 [PDF p. 48]。
- **Tip 7：Remember the Big Picture（牢记全局）**：不断审视周围正在发生的变化，而不只盯着手头工作 [PDF p. 48]。
- **区分“温水煮青蛙”与“破窗理论”**：破窗是大家感知到没人关心而**失去抵抗熵增的意志**；青蛙则是根本**没有察觉到缓慢变化** [PDF p. 48]。
- **石头汤 vs. 青蛙汤的伦理追问（John Lakos 提出）**：两者都是渐进引导，但前者利人、后者害人，推动变革时必须审视自己究竟在煮哪锅汤 [PDF p. 49]。

#### Topic 5：Good-Enough Software
- **题记（莎士比亚《李尔王》1.4）**：*"Striving to better, oft we mar what’s well."*（力求更好，常毁本好）[PDF p. 50]。
- **引用 Ed Yourdon（`[You95]`）**：时间、技术与人的性情决定了软件难以绝对无缺陷；训练自己交付“足够好”的软件，更短孵化期往往反而让程序更好、用户更开心 [PDF p. 50]。
- **“足够好”绝不等于粗制滥造**：所有系统都必须满足用户需求以及基本的性能、隐私与安全标准 [PDF pp. 50–51]。
- **Tip 8：Make Quality a Requirements Issue（把质量当作需求问题）**：质量与范围应当作为系统需求的一部分与用户共同权衡（注脚 `[8]` 幽默自嘲“通常你会记得问用户要什么”）。起搏器、自动驾驶或广泛分发的底层库要求极严；而新产品面临市场承诺、用户排期与现金流约束——无视交付只顾加功能或再抛光是不专业的，同样，承诺不可能工期并偷工减料也是不专业的 [PDF pp. 51, 71]。
- **今天能用胜过明天的完美幻想**：*"Great software today is often preferable to the fantasy of perfect software tomorrow."* 早给用户试用，其反馈往往导向更好的最终方案（关联 Topic 12 曳光弹）[PDF p. 52]。
- **懂得何时收手（Know When to Stop）**：不要用过度修饰和过度精炼毁掉一个本来很好的程序；警惕**功能膨胀（feature bloat）**——多余功能既引入更多 bug 和安全漏洞，又让真正有用的功能更难发现与管理 [PDF pp. 52–53]。

#### Topic 6：Your Knowledge Portfolio
- **题记（Benjamin Franklin）**：*"An investment in knowledge always pays the best interest."* [PDF p. 54]。
- **知识是会过期的资产，学习能力才是战略资产**：知识与经验如同“一仓库香蕉或球赛门票”一样会随时间贬值（*expiring assets*，注脚 `[9]`）；*"Your ability to learn new things is your most important strategic asset."* [PDF pp. 54, 71]。
- **知识组合管理的 5 条金融投资原则** [PDF pp. 55–57]：
  1. 定期定投（Invest regularly）——养成习惯比单次投入量更重要；
  2. 多元化（Diversify）——精通当前技术栈只是基线，还须涵盖跨技术与非技术能力；
  3. 风险管理（Manage risk）——平衡保守稳健与高风险高回报技术，不把鸡蛋全放一个篮子；
  4. 低买高卖（Buy low, sell high）——在潜力技术尚冷门时提前布局；
  5. 定期审视与再平衡（Review and rebalance）——淘汰转冷的热点，按需补齐旧技或新技。
- **Tip 9：Invest Regularly in Your Knowledge Portfolio（定期投资你的知识组合）**：五条原则中最重要也最容易落地的一条 [PDF p. 57]。
- **思想交叉授粉（Cross-pollination）**：哪怕学的新语言/新范式从未用在工作项目里，也会重塑你写旧语言的思维——懂面向对象会改变你写过程式代码的方式，懂函数式编程会改变你写面向对象代码的方式 [PDF p. 59]。
- **非技术（人）的维度同等关键**：电脑是人用的，你与人共事、受雇于人、也遭人黑客攻击；所谓“软技能”其实极难掌握 [PDF p. 58]。
- **Tip 10：Critically Analyze What You Read and Hear（批判性地分析你读到和听到的）**：警惕厂商/媒体炒作、教条狂热者（*zealots*）以及商业推广（搜索排第一或书店展台突出位置很可能是花钱买的）[PDF p. 60]。
- **二阶思维（Second-Order Thinking）**：分析方案时不满足于一阶后果（接下来发生什么），要追问二阶后果（那之后还会发生什么）[PDF p. 61]。

#### Topic 7：Communicate!
- **题记（Mae West, 1934）**：*"I believe that it is better to be looked over than it is to be overlooked."*（宁被审视，勿被忽视）[PDF p. 63]。
- **没有有效沟通，好点子只是孤儿**：*"A good idea is an orphan without effective communication."* [PDF p. 63]。
- **Tip 11：English is Just Another Programming Language（英语只是另一门编程语言）**：像写代码一样写自然语言，遵守 DRY、ETC、自动化等原则 [PDF pp. 63–64]。
- **沟通的检验标准在受众反应**：只顾自说自话不算沟通，只会令人厌烦（注脚 `[12]`：`annoy` 来自古法语 *enui*，原意就是“令人无聊”）；引用 NLP 预设：*"The meaning of your communication is the response you get."*（沟通的意义在于你得到的回应）[PDF pp. 64, 72]。
- **Tip 12：It’s Both What You Say and the Way You Say It（说什么和怎么说同样重要）**：内容与表达方式、时机、风格、外观、倾听与及时回复共同决定影响力 [PDF p. 68]。
- **Tip 13：Build Documentation In, Don’t Bolt It On（把文档内置进去，而非事后外挂）**：文档是开发过程不可分割的一部分，应尽量贴近代码本身、避免重复劳动 [PDF p. 68]。
- **反教条注释准则**：给模块与导出函数加 API 注释便于生成美观文档；但**反对机械地给每个函数/数据结构/类型声明写注释**（改代码要改两处，加大维护难度）。**非 API 注释只记录 why（目的、目标、工程权衡、决策理由、放弃的备选方案）**；代码本身已经说明 how，在注释里复述 how 违反 DRY [PDF pp. 68–69]。
- **线上发言即永久记录**：邮件与社媒可能成为合同协商、纠纷仲裁甚至法庭证据，须与正式书面报告同等慎重 [PDF p. 70]。

---

### 3. 书里给的具体做法、步骤与案例

- **Topic 1 做法**：环境差/工作无聊先尝试改进，但设定止损别耗一辈子；下班后安排自有时间学习新技术；想远程办公就先开口询问，被拒就另寻答应的雇主 [PDF p. 37]。
- **Topic 2 案例与步骤**：
  - *反例（忍者小队潜入反派老巢）*：筹备数月潜入现场后，轮到你搭激光引导网却说“猫玩红点把激光落家里了”——以此具象化失信造成的灾难性后果 [PDF p. 39]。
  - *反例（硬盘烧毁无备份）*：存储损毁丢掉全部源码而没备份，纯属自己失职，“猫吃了源码”站不住脚 [PDF p. 40]。
  - *预演与提方案步骤*：找老板报坏消息前，先对显示器上的橡皮鸭或猫复述一遍，预判对方会追问的“试过 X 吗/考虑过 Y 吗”，把能先试的都试完，再带着具体挽救选项上门 [PDF p. 40]。
  - *练习*：反思银行柜员/修车工找借口给你的观感；养成“我不知道——但我会查清楚”的习惯 [PDF p. 41]。
- **Topic 3 案例与做法**：
  - *实证案例（破窗实验汽车）*：原实验中一辆弃置汽车停放一周毫发无损，被人砸碎一扇窗后，几小时内就被拆空掀翻 [PDF p. 45]。
  - *正面案例（豪宅火灾中的消防员）*：Andy 一位极富有的熟人豪宅挂毯起火，消防员冲进满屋古董的房子救火前，在火势正旺时先停下来从大门到火点铺上防污垫保护地毯——说明即便在高压救火时，评估可控后也应坚持不制造附带损害 [PDF p. 44]。
  - *临时封窗（Board it up）做法*：实在来不及彻底修破窗时，暂时注释掉问题代码、显示 `Not Implemented` 或用假数据替代，先止损并向团队表明处于掌控中 [PDF p. 43]。
  - *团队挑战*：巡视项目挑 2–3 扇破窗与同事商定修复方案；反思自己能否在第一扇窗刚破时察觉并应对 [PDF p. 45]。
- **Topic 4 寓言与训练**：
  - *石头汤故事*：三名饥饿士兵面对闭门囤粮的村民，架锅煮三块石头引发好奇，先后引导村民献出胡萝卜、土豆、牛肉、韭葱、盐与香草，最终煮成全村共享的浓汤——示范如何先做最小亮点引爆协同 [PDF pp. 46–47]。
  - *温水煮青蛙寓言*：直接扔进沸水青蛙会跳出，冷水慢煮则会丧命——警示日复一日的特性蔓延与补丁堆积 [PDF p. 48]。
  - *态势感知（Situational Awareness）练习*：效仿童子军与海豹突击队，不抬头立刻说出天花板有几盏灯、房间几个出口、几个人、有什么格格不入之物，再将同样警觉应用到项目中 [PDF p. 49]。
- **Topic 5 案例与隐喻**：
  - *日本芯片厂次品率笑话*：订购 10 万片 IC、要求次品率万分之一，收货时一个大箱加一个单独装 10 片芯片的小箱，小箱贴着“这些是次品”——反衬软件界无法如此精确控制零缺陷 [PDF p. 50]。
  - *绘画隐喻*：像画家一样起稿、铺底、填细节、频繁后退审视、必要时重画，但必须在颜料堆毁画面前停手 [PDF p. 52]。
  - *思考题*：对比紧耦合单体 vs. 松耦合模块/微服务达成目标质量的时间与利弊；盘点常见软件的功能膨胀陷阱 [PDF p. 53]。
- **Topic 6 投资清单与批判性提问框架**：
  - *“低买高卖”案例*：在 Java 刚推出尚默默无闻时提前学习的早期采用者，在其成为行业支柱后收获巨额回报 [PDF p. 56]。
  - *7 项学习行动目标*：① 每年至少学一门新语言（Challenges 举例 Clojure, Elixir, Elm, F#, Go, Haskell, Python, R, ReasonML, Ruby, Rust, Scala, Swift, TypeScript，注脚 `[11]` 提醒热门列表每代都在变）；② 每月读一本技术长书（注脚 `[10]` 顺带推荐自家 pragprog.com 书目；做细节编码的读架构设计，做高层设计的读编码技巧）；③ 读非技术书；④ 上大学/在线/会议课程；⑤ 积极参与本地用户组与聚会；⑥ 切换实验环境（Windows↔Linux、Makefile+编辑器↔现代 IDE）；⑦ 持续关注本栈之外的技术动态 [PDF pp. 57–58, 62, 71]。
  - *碎片与追问利用*：被问倒后主动查学术资源或找行家（顺带建人脉）；候诊自带电子书免得翻 1973 年巴布亚新几内亚旧杂志 [PDF pp. 59–60]。
  - *批判性思维 5 问模板*：① **连问五个为什么（Five Whys）**逼近根因；② **Who does this benefit?（谁受益/追踪资金流）**；③ **What’s the context?（语境、适用对象、前提与长短期后果）**；④ **When or Where would this work?（时机与一阶/二阶思维）**；⑤ **Why is this a problem?（背后底层模型是什么）** [PDF pp. 60–61]。
- **Topic 7 沟通 9 步清单、案例与线上礼仪**：
  - *受众差异化沟通案例（远程监控系统改用第三方消息代理 message broker）*：对终端用户讲与其他服务的互操作性；对市场部讲销售卖点；对研发/运维经理讲维护责任外包给第三方；对开发者讲新 API 经验与拓展用法 [PDF p. 64]。
  - *反例（文档与时机）*：技术写作者敲下 `1. Introduction` 就信马由缰（应先列提纲）[PDF p. 65]；周五晚 6 点审计刚走、老板孩子住院且下暴雨时去申请升级笔记本内存（对比：趁经理刚因源码丢失挨批时提版本库提案，或先问“现在适合聊……吗？”）[PDF pp. 65–66]。
  - *外观与双关拼写检查反例*：像大厨摆盘一样用好样式表、页眉页脚，先机检再人工校对——反例句 *"After awl, their are spelling miss steaks that the chequer can knot ketch."*（所有词拼写都合法、自动拼检抓不到，但语义全错）[PDF pp. 66–67]。
  - *9 条总结清单*：Know what you want to say / Know your audience / Choose your moment / Choose a style / Make it look good / Involve your audience / Be a listener / Get back to people / Keep code and documentation together [PDF p. 69]。
  - *Online Communication 边栏 7 规*：发前校对；查拼写与自动纠错失误；格式简洁清晰；少引用（别把对方 100 行邮件全贴回去只加“I agree”）；引用须署名且行内引用（inline）而非附件；不当键盘侠/当面不说的话网上别说；发前核对收件人（别在抄送老板的邮件里吐槽老板——最好别用邮件吐槽老板）[PDF p. 70]。
  - *延伸推荐书目（Challenges）*：18 个月内读《人月神话》`[Bro96]`、《人件》`[DL13]` 以及讲职场情绪包袱的《Dinosaur Brains》`[BR89]` [PDF p. 71]。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **用 Topic 3“不忍破窗”清理项目累积熵增**：《无限原野》当前最典型的“破窗”包括：64 个规则模块中大量 0 生产调用的孤岛导出、60+ 种食饮数据缺 `material` 导致第 6 天全城渴死、近 35 次合并有 17 次被迫改旧验收测试甚至出现“按 bug 误差反算断言”的假绿、以及把绕过逻辑塞进豁免文件（如 `handles.mjs` 中文正则）。这些破窗在多 AI 换班开发下传染极快——新会话看到假绿和豁免就会照猫画虎。正确做法是**发现即删假绿/删死代码、直接修根因**，并严格遵守“只许删和修，不新增门禁或审查层”。
  - **用 Topic 4“跳出温水煮青蛙 + 煮石头汤”扭转失衡**：游戏本体约 1.4 万行而治理工具曾膨胀到 6.2 万行、近 200 次提交中 67% 未碰游戏代码或世界数据、云上全量跑 50–90 分钟、裁定堆到 126 条——这是教科书级的“温水煮青蛙”，每次多加一条裁定或一个 detector 看似微小，累积后彻底拖垮研发节奏。项目正在推进 `SLIM-1B` 瘦身（不干预），而游戏本体推进应改走“石头汤”路线：先用通用规则原语打通白石镇+5 村的最小完整可玩闭环（接入已有 `sim/sim-tiers.mjs` 把 10.5s/天降下来、补齐 `world/` 食饮 `material` 消除第 6 天渴死），以真实可玩切片带动后续扩充。
  - **用 Topic 5“足够好 + 把质量当需求”分层治理质量**：对《无限原野》而言，底层红线不变量（`economy/ledger.mjs` 双分录守恒、`det-math.mjs` 与 `saveDigest` 逐字节重放、规则引擎唯一真相、不硬编码）属于“起搏器级”硬质量，不可妥协；而首片玩法广度、文本润色与非核心边缘机制应贯彻“足够好就交付试玩”，停止在纸面文档和孤岛模块上画蛇添足。
  - **用 Topic 7 `Tip 13` 扭转文档与代码割裂**：`docs/统一底层设计/` 高达 5.4 万行，与实际代码严重脱节。借鉴“文档内置进代码、非 API 注释只写 why 不写 how”，不再扩写与代码重复的庞大规格书，而是把关键架构权衡（为什么这样做、排除了什么）简明沉淀在核心模块和导出契约旁，让跨会话 AI 读代码时直接读到设计意图。
- **可复用**：
  - **Topic 6“五个为什么（Five Whys）”+ 二阶思维排障法**：可直接复用于每次故障定位与改动自查。例如查“第 6 天全城渴死”连问五个为什么，会直达“食饮数据表缺 `material` 字段 + 消费规则未接通通用属性”的数据/规则层根因，从而自然避开“为喝水写个特例补丁”的硬编码红线；用二阶思维审视改动（“这次删/修之后，下一轮 AI 换班或白石镇扩到 31 郡时会发生什么？”）可提前避免引入脆断测试与新债务。
  - **Topic 2“橡皮鸭预演 + 给选项（Tip 4）”汇报法**：主会话和各执行 AI 在向亮圳汇报阻塞或设计冲突前，先自查是否已跑通真实游玩/本地复现，并直接给出 2–3 个只删/只修的清晰备选方案，杜绝甩锅旧文档或空喊做不到。
  - **Topic 7 受众导向表达与“仅记 why”注释准则**：向亮圳汇报时聚焦真实游玩表现、核心取舍与拍板项，不堆叠无意义的底层流水账；在 `server-plugin/kernel/` 与 `server-plugin/rules/` 的公共导出处保留精炼的契约与权衡说明，删掉机械复述代码流程的冗余注释。
- **不适用/需警惕及理由**：
  - **Topic 1（跳槽/换公司）与 Topic 6（个人职业导向的年度学新语言/参加线下聚会）**：属于人类程序员个体职业规划，不适用于项目代码库治理，但其中“主动性”与“批判性思维”值得统筹与审校环节吸收。
  - **高度警惕 Topic 3 的“临时 `Not Implemented` / dummy data 封窗”做法**：书里允许极短周期用 `Not Implemented` 暂封破窗，但在《无限原野》长程多 AI 协作中，`E-ACT-WRITER-NOT-READY` 桩和 0 生产调用孤岛正是因为长期“先占着坑”才固化成了真实破窗与假进度。因此在本仓库中，未接通生产调用的桩代码**宁可删除，绝不长期以占位符形式保留**。
  - **警惕滥用 Topic 4 注脚 `[7]` 的“先斩后奏”与 Topic 5 的“足够好”**：
    1. 删死代码、修 bug 可以果断执行，但涉及玩法规则取舍、世界观设定或体验标准时不可“先斩后奏”，必须提请亮圳拍板；
    2. 绝不能打着“足够好”或“石头汤快跑”的旗号为单个意图写登记动作、加特例分支（违反亮圳永久不准硬编码红线），也不能放松双分录守恒与 `saveDigest` 确定性重放。
  - **【产品拍板】白石镇首片切片的“足够好”交付门槛**：对照 `Tip 8`（把质量与范围明确为需求），白石镇+5 村首片达到“可交给玩家真实游玩验收”的最低质量线——包括需要基于通用原语打通的核心动作类型清单、754 人单日推演耗时上限（如从 10.5s/天压到何值）、以及模拟持续稳定运行多少天不出现非正常全城团灭——均属于产品验收边界，需由**产品拍板**。

---

<!-- unit:u01 pages:73-142 -->

# 《The Pragmatic Programmer (20th Anniversary Edition, 2nd Ed.)》逐页精读：Chapter 2（PDF pp.73–142）

> **版本与文本说明**：Addison-Wesley 2019 第 2 版 / 20 周年纪念版（PDF 版权页注 Copyright © 2020 Pearson Education, Inc.，总 497 页）。本单元覆盖 **Chapter 2: A Pragmatic Approach** 完整内容（Topic 8–15 及章末脚注 `[13]`–`[23]`），按交付单元切分为 **Part 1（PDF pp.73–118）** 与 **Part 2（PDF pp.119–142）**。注：原文 PDF 提取文本未附原书印刷页码，故统一精确标注 `[PDF p.XX]`；个别页面存在 PDF 文本抽取遗漏行内数学符号（见下文各处如实注明），绝不臆补。

---

## Chapter 2. A Pragmatic Approach [Part 1, PDF pp.73–118]

### 1. 本章具体在讲什么

Part 1 包含第二章导言（pp.73–74）、**Topic 8–12** 的完整内容，以及 **Topic 13** 的开篇（p.118）。全章旨在把散落在设计、项目管理与编码讨论中的“近乎公理化、跨层级通用”的务实原则系统收拢到一起，其内部逻辑呈清晰递进：

1. **章首导言（PDF pp.73–74）**：交代全章路线图——先从一切设计之本 **Topic 8（好设计的本质：ETC）** 立纲；接着以一对互补原则 **Topic 9（DRY：避免知识重复）** 与 **Topic 10（正交性：避免把单一知识撕裂分散到多个组件中）** 奠定结构基础；随后用 **Topic 11（可逆性）** 应对加速变化的外部环境；再用另一对互补方法 **Topic 12（曳光弹）** 与 **Topic 13（原型与便利贴）** 解决需求探索、架构验证与增量落地；最后预告 **Topic 14（领域语言）** 与 **Topic 15（估算）**。
2. **Topic 8：The Essence of Good Design（好设计的本质，PDF pp.75–78）**：作者反思各种缩略词、五条清单、模式与“用现代舞讲迪米特法则”式的教条，抽取出所有软件设计原则背后的唯一底层元原则——**ETC（Easier to Change，更易于变更）**。阐明 ETC 是“价值观”而非死规矩，并给出在看不清未来变化方向时的两条务实策略（做成可替换代码 + 用工程日志与源码标签训练直觉）。
3. **Topic 9：DRY—The Evils of Duplication（DRY——重复之恶，PDF pp.79–91）**：以“程序员永远处于维护模式（知识天然不稳定）”为前提，澄清第 1 版被广泛误解的 DRY——它**不只是“别复制粘贴代码”**，而是**避免知识与意图的重复**。依次拆解五类重复：代码中的重复（同时辨析“代码相同但知识不同的巧合”）、文档/注释中的重复、数据结构中的重复（含派生字段、性能优化的局部缓存与 Meyer 统一访问原则）、跨边界的表示重复（内部 API、外部 API、数据源），以及最难察觉的开发者之间的重复（含复用生态建设）。
4. **Topic 10：Orthogonality（正交性，PDF pp.92–103）**：借几何正交概念阐释计算领域的组件独立与解耦；用“飞行员吃鱼晕倒后的大峡谷直升机操控噩梦”反衬非正交系统的灾难性连锁副作用；系统论述正交性带来的两大红利（提升生产力、降低风险），并逐层落到**设计（分层与外部 ID 隔离）**、**工具包与库（透明持久化与 EJB 声明式事务/装饰器模式）**、**编码（害羞代码、禁全局与警惕单例、策略模式去相似函数、重构）**、**测试（单测依赖度与缺陷改动散射率）**、**文档（内容与表现正交、Markdown）**五个维度，最后界定正交性与 DRY 的互补关系，并给出挑战题与两道练习（`Split1` vs `Split2`；OO vs FP）。
5. **Topic 11：Reversibility（可逆性，PDF pp.104–108）**：指出工程师和管理者偏爱单一确定的答案，但现实世界总在变化。以“写到 85% 被迫换数据库”的经典噩梦和“东京蝴蝶效应”说明：关键决策一旦写死，目标就会不断缩小直到彻底脱靶。提出**没有最终决策（写在海滩沙子上）**，并通过 2019 年回望近二十年服务端架构风潮轮回（大型机 → 集群 → 云虚机 → 容器 → Serverless → 又回到大型机）警示**不要追逐技术潮流**，要通过抽象层和组件化保护架构、部署与供应商集成的可逆性。
6. **Topic 12：Tracer Bullets（曳光弹，PDF pp.109–117）**：用夜间机枪靠磷光曳光弹在真实环境下实时修正弹道的比喻，对比传统的“写死规格书 + 盲算射击（dead reckoning） + 真空造模块后大爆炸集成”。阐述曳光弹开发的核心：**优先针对高风险与决定性需求，尽早打通跨全架构层级的极薄端到端可运行骨架**；明确强调曳光弹代码**不是一次性的**，而是留作最终系统骨架的生产级代码；列举其五大优势，并以装箱航运应用详细区分**曳光弹 vs 原型**。
7. **Topic 13 开篇：Prototypes and Post-it Notes（原型与便利贴，PDF p.118）**：以汽车厂商针对不同维度（风洞泥模、美术用的巴尔沙木+胶带模型、电脑/VR 建模）低成本试错为类比，引出软件原型用于暴露与分析风险、降低纠错成本，且原型不必写代码（便利贴做动态流程/逻辑，白板、画图工具或界面构建器做 UI 原型）。（本节主体续见 Part 2。）

---

### 2. 核心观点、原则与原话要点（附页码）

#### 章首与 Topic 8：好设计的本质（PDF pp.73–78）
- **Tip 14 [PDF p.75]**：*“Good Design Is Easier to Change Than Bad Design”*（好设计比坏设计更易于变更）。好东西能适应使用者，对代码而言“适应”就是“变更”，即 **ETC（Easier to Change）** 原则。
- **一切设计原则皆为 ETC 的特例 [PDF pp.75–76]**：解耦（隔离关注点）、单一职责（需求变动只改一个模块）、良好命名（易读才能易改），本质上全是为了 ETC。
- **ETC 是价值观而非规则 [PDF p.76]**：*“ETC is a value, not a rule.”* 价值观像潜意识里的轻推，帮你做路径抉择；需花约一周有意识强化——每次保存文件、写测试、修 bug 时追问：“我刚做的事让整个系统更容易改还是更难改了？”
- **看不清未来时的终极退路 [PDF pp.76–77]**：第一，做成**可替换（replaceable）**的代码（即保持解耦与高内聚），使它将来不会成为路障；第二，把分叉选择与对变化的猜测记入**工程日志（engineering day book）**并在源码打标签，日后修改时回看校准直觉。
- **脚注补充 [PDF pp.77–78, 脚注正文见 PDF p.142]**：
  - 脚注 `[13]`：呼吁消除范式/语言的负面影响、放大正面影响（原文注：*“To paraphrase the old Arlen/Mercer song…”*）。
  - 脚注 `[14]`：挑战题建议编辑器每次保存弹窗问 `ETC?`，脚注幽默补充*“Or, perhaps, to keep your sanity, every 10th time…”*（为了保住理智，也许每保存 10 次弹一次）。

#### Topic 9：DRY——重复之恶（PDF pp.79–91）
- **程序员永远在维护模式 [PDF p.79]**：反驳“发布后才开始维护”的误区。需求、法规、测试结论天天在变，*“maintenance is not a discrete activity, but a routine part of the entire development process.”*（维护不是独立阶段，而是整个开发过程的日常）。
- **DRY 核心定义与 Tip 15 [PDF p.80]**：*“Every piece of knowledge must have a single, unambiguous, authoritative representation within a system.”*（系统中的每一项知识都必须具有单一、无歧义、权威的表示）；**Tip 15**：*“DRY—Don’t Repeat Yourself”*。警告：*“It isn’t a question of whether you’ll remember: it’s a question of when you’ll forget.”*（问题不在于你会不会记得同步改，而在于你什么时候会忘）。
- **DRY 不止于代码 [PDF p.81]**：作者坦承第 1 版没讲清，导致很多人误解成“别复制粘贴源码”。真正的 DRY 是关于**知识与意图的重复**。**石蕊试纸（acid test）**：当某个单一侧面要改时，你是否不得不在多个位置、以多种不同格式同步修改（如代码+文档、数据库 schema+承载结构）？
- **红旗警告：代码重复 ≠ 知识重复 [PDF pp.84–85]**：*“Not All Code Duplication Is Knowledge Duplication.”* 两段长得一模一样的代码，如果表达的是**两个独立业务规则恰好当下条件相同**，那是**巧合（coincidence）而非重复（duplication）**，强行合并反而是错的。
- **反“万物皆注释”迷信 [PDF pp.85–86]**：把代码逻辑用自然语言复述一遍的注释属于文档级 DRY 违背，迟早与代码失步；很多注释只是为了掩盖烂命名与烂排版。
- **数据中的 DRY 与 Meyer 统一访问原则 [PDF pp.86–88]**：可由其他字段推导出的属性应做成计算字段；若为性能而缓存，必须**将违背局部化**（私有化字段，仅类内部维护一致性）。引用 Bertrand Meyer [Mey97] 的 **Uniform Access Principle**：*“All services offered by a module should be available through a uniform notation, which does not betray whether they are implemented through storage or through computation.”*（模块提供的所有服务都应通过统一记法访问，不暴露其底层是存储还是计算）。直接暴露数据结构会把所有调用者耦合到模块内部实现。
- **边界表示重复（Representational Duplication）[PDF pp.88–89]**：凡与外部库/服务/数据源交互必然引入接口表示重复，虽不可完全避免，但可通过中立规范（如 OpenAPI，脚注 `[15]` 见 PDF p.142 指向 `https://github.com/OAI/OpenAPI-Specification`）、schema 自省生成、或“通用键值映射 + 表驱动校验套件”加以缓解。
- **开发者间的重复与 Tip 16 [PDF pp.89–91]**：团队内隐性重复最难发现。**Tip 16**：*“Make It Easy to Reuse”*（让复用变得容易）——必须营造“找来复用比自己重写更省事”的环境，否则必然产生知识重复。

#### Topic 10：正交性（PDF pp.92–103）
- **正交性定义 [PDF p.92]**：借自几何（互相垂直、互不影响的坐标轴，配图 `images/orthogonality.png`）；在计算中指独立/解耦——改 A 不影响 B（如数据库代码与 UI 互相正交）。
- **Tip 17 [PDF p.94]**：*“Eliminate Effects Between Unrelated Things”*（消除无关事物之间的影响）。追求高内聚（Yourdon & Constantine [YC79] 的 cohesion）、自包含、目的单一明确的组件。
- **两大核心收益 [PDF pp.94–95]**：
  1. **提升生产力**：变更局部化缩短开发/测试时间；更易以未曾预见的方式复用组合；正交组件组合产生乘法级功能产出（*注：PDF p.95 正文提取时丢掉了行内数学字母与乘号，原句提取为 `Assume that one component does  distinct things and another does  things. If they are orthogonal and you combine them, the result does  things.`，结合上下文可知其论证的是正交组合无重叠、比非正交重叠产出更多能力，但不编造缺失符号*）。
  2. **降低风险**：病态代码被隔离、易切除移植；系统不脆弱；更易模块化测试；降低对单一厂商/产品/平台的锁定。
- **正交设计检验标准与现实修正 [PDF p.96, 脚注 `[16]` 见 PDF p.142]**：问自己“若大幅修改某项功能的需求，受影响的模块有几个？”理想答案是“1 个”。**但脚注 `[16]` 坦承**：现实中这偏天真，真实需求变动常涉及多项功能；但按“每项功能变化”拆分分析时，仍应尽量只波及 1 个模块。
- **不要依赖不受你控制的现实外部标识 [PDF p.97]**：*“Don’t rely on the properties of things you can’t control.”* 电话号码（区号重划）、邮编、社保号/政府证件号、邮箱、域名都可能随时因外力改变，切勿用作内部主键。
- **工具/库与编码守则 [PDF pp.97–100]**：
  - 警惕侵入式第三方库（透明持久化是正交的；强迫用特殊方式创建/访问对象则破坏正交）。
  - 写**害羞代码（shy code）**（遵循迪米特法则；要改对象状态就让对象自己改）。
  - **避免全局数据**（即便是只读全局也会在改多线程时出事；显式传入上下文）；**红旗警告：单例模式（Singleton [GHJV95]）常被滥用为变相全局变量，造成隐性耦合**。
  - **避免相似函数**：头尾相同、中间算法不同的函数说明存在结构问题，改用策略模式（Strategy [GHJV95]）。
- **测试与文档中的正交性 [PDF pp.100–101]**：
  - 写单测本身就是正交性试金石：跑一个单测要 import 半个系统就说明耦合太重。
  - 修 bug 的局部化程度是系统整体正交性的晴雨表。
  - 文档的**内容（content）与表现（presentation）**也应正交，作者推荐 Markdown（脚注 `[17]` 见 PDF p.142：*“In fact, this book is written in Markdown, and typeset directly from the Markdown source.”*）。
- **DRY 与正交性的关系 [PDF p.101]**：DRY 最小化系统内部重复，正交性最小化组件间相互依赖；两者合用才能得到灵活、易懂、易调易测易维护的系统。

#### Topic 11：可逆性（PDF pp.104–108）
- **卷首语 [PDF p.104]**：Emil-Auguste Chartier (Alain), 1938——*“Nothing is more dangerous than an idea if it’s the only one you have.”*（如果一个想法是你唯一的想法，那就没有比这更危险的事了）。
- **现实拒绝单一永恒解 [PDF p.104]**：工程师与管理者偏好数学题式的确定解，但现实需求随时漂移（*注：PDF p.104 提取时遗漏了行内公式符号，原文作 `proclaim with great confidence that  are much more comfortable... while  is  today, it may need to be  tomorrow, and  next week`，此处如实记录缺漏不臆填*）。*“Nothing is forever—and if you rely heavily on some fact, you can almost guarantee that it will change.”*
- **不可逆决策的缩小靶标效应与混沌效应 [PDF p.105, 脚注 `[18]` 见 PDF p.142]**：每做一个硬绑定关键决策，可选现实的靶子就缩水一圈；靶子太小时，“东京一只蝴蝶扇动翅膀”就能让你彻底脱靶（脚注 `[18]` 阐释非线性/混沌系统：微小输入变化引发不可预测的巨变，如东京蝴蝶 → 德州龙卷风）。
- **Tip 18 [PDF p.106]**：*“There Are No Final Decisions”*（没有最终决策）——别把决策刻在石头上，当成**写在海滩沙子上的字**，大浪随时可能冲掉重来。
- **架构无法预测，只能靠抽象与组件化保灵活 [PDF pp.106–107]**：面对不断翻新的服务端架构风潮，*“How can you plan for this kind of architectural volatility? You can’t.”* 唯一解法是把第三方 API 藏在自己的抽象层后面，并把代码拆成组件（就算最后部署在同一台大机器上，也远比日后拆巨石容易得多）。
- **Tip 19 [PDF p.108]**：*“Forgo Following Fads”*（放弃追逐潮流）——让代码能“rock-n-roll”（顺风时放开跑，挨打时顺势卸力）。

#### Topic 12：曳光弹（PDF pp.109–117）
- **卷首语 [PDF p.109]**：*“Ready, fire, aim…”*（预备，开火，瞄准……——佚名）。
- **Tip 20 [PDF p.111]**：*“Use Tracer Bullets to Find the Target”*（用曳光弹寻找目标）。
- **曳光弹核心机制 [PDF pp.109–111]**：在真实环境与真实约束下高速获取实时反馈；反驳“把系统规格写到死 + 盲算射击（dead reckoning）”。优先针对**决定系统本质的重要需求、有疑虑处与最大风险区**编码。
- **曳光弹代码不是一次性的 [PDF p.113]**：*“Tracer code is not disposable: you write it for keeps.”* 它具备生产代码应有的错误处理、结构、文档与自检，只是功能尚未填满；项目永远没有“彻底完工”的一天，曳光弹顺应增量演化。
- **打偏了很正常，低惯性才是优势 [PDF p.115]**：头几次曳光弹没正中靶心（用户说“不是我要的”、需要的数据拿不到、暴露性能风险）正是它的意义所在；代码体量小、惯性低，修正成本极低，且用户看到的是基于真实系统的进展而非纸面规格。
- **曳光弹 vs 原型的铁律界限 [PDF pp.115–117]**：*“Prototyping generates disposable code. Tracer code is lean but complete, and forms part of the skeleton of the final system. Think of prototyping as the reconnaissance and intelligence gathering that takes place before a single tracer bullet is fired.”*（原型产出一次性代码，是开第一枪前的侦察与情报搜集；曳光弹精瘦而完整，构成最终系统的骨架。）

#### Topic 13 开篇：原型与便利贴（PDF p.118）
- **原型的本质**：像车企一样用远低于全量生产的成本针对单一维度做实验，分析和暴露风险、以极低代价换取纠错机会。
- **原型不限于代码**：可用便利贴、白板草图、画图工具非功能样机、界面构建器等不同材质验证动态流程与交互。

---

### 3. 书里给的具体做法、步骤与案例

1. **ETC 落地习惯与防盲策略（Topic 8, PDF pp.76–78）**：
   - 连续一周在保存文件、写测试、修 bug 时强制自问“这让系统更易改还是更难改”，甚至在编辑器里配 on-save 钩子弹出 `ETC?` 提示。
   - 不确定变化方向时：① 做成可替换模块；② 在工程日志（engineering day book）记下分叉选项与变化猜想，并在源码打标签，日后变更时复盘校准直觉。
2. **代码去重三步重构案例：`print_balance`（Topic 9, PDF pp.81–84）**：
   - 顺带提醒不要犯用浮点数存货币的新手错；
   - 第一步：抽出 `format_amount(value)` 消除 `Fees` 和 `Balance` 负数后缀 `-` 的复制粘贴；
   - 第二步：让 `Debits`/`Credits` 也复用 `format_amount`，消除 `%10.2f` 字段宽度重复；
   - 第三步：抽出 `print_line(label, value)` 与 `report_line(label, amount)`，消除标签宽度/冒号间距重复（若客户要求加一个空格只需改 1 处而非 5 处）；
   - 保留辨析：分隔线 `———-` 比金额宽少 1 字符以让尾随负号探出列外，这是客户独立的排版意图，不强行耦合到金额格式化。
3. **巧合 vs 重复的反例：线上买酒应用（Topic 9, PDF pp.84–85）**：
   - `validate_age(value)` 与 `validate_quantity(value)` 函数体完全一致（都校验正整数），但代码审查里的“万事通”判它违背 DRY 是错的——年龄规则与购买数量规则是两项独立知识，未来随时会独立演变。
4. **文档去重正反对比：`fees(a)` → `calculate_account_fees(account)`（Topic 9, PDF pp.85–86）**：
   - 反例：用 3 条注释复述 $20 退票费、透支超 3 天每天 $10、均余超 $2,000 费用减半，配合单字母变量 `a`、`f`；
   - 正例：用清晰命名与对齐排版让代码直接表达规则，彻底删掉复读机注释。
5. **数据去重与缓存封装：`Line` 类三演进（Topic 9, PDF pp.86–87）**：
   - 反例：同时公开存 `start`、`end`、`length`；
   - 改进 1：将 `length()` 改为计算方法；
   - 改进 2（需性能缓存时）：私有化 `start`/`end`/`length`，在构造器和 `setStart`/`setEnd` 内部调用 `calculateLength()`，外部只通过 getter 统一访问。
6. **跨边界表示重复的三种工程做法（Topic 9, PDF pp.88–89）**：
   - 内部 API：用中立格式定义规范并存入共享仓库，自动生成文档、Mock、功能测试与多语言客户端；
   - 外部 API：导入 OpenAPI 规范（若对方没提供，自己写一份并发布以获得社区协作维护）；
   - 数据源：用 schema 自省生成容器，或作者更偏爱的做法——**将外部数据装进通用键值结构（map/hash/dict）+ 一层简单的表驱动校验套件（table-driven validation suite）**确保必需字段与格式齐全。
7. **防开发者间重复的团队实践与反例（Topic 9, PDF pp.89–90）**：
   - 反例：美国某州政府 Y2K 审计发现 **10,000+ 个程序**各自写了一套不同版本的社保号校验代码；
   - 做法：每日站会、Slack/论坛留存可检索跨地交流记录、指定**项目图书管理员（project librarian）**促进知识流通、在源码树设立公共工具/脚本集中目录、常态化阅读彼此源码与文档（互惠学习而非偷窥）。
8. **正交性正反案例与工程检测法（Topic 10, PDF pp.93–103）**：
   - 反例（非正交）：大峡谷观光直升机，动左手总距杆引发机头下沉与左旋，必须不停同步修正右手周期变距杆与尾桨脚踏，牵一发而动全身；
   - 正例（分层设计，`images/layer-diagram.png`）：供热厂监控系统，原为 GUI，新增移动端监控只需改 UI 层，底层控制逻辑零改动甚至双端共用一套核心代码；
   - 正例（工具库）：EJB 用声明式事务注解（装饰器模式思路）让同一套业务代码不改动即可跑在不同事务环境；
   - 编码检测与治理：用显式上下文替代全局/单例；用 Strategy 模式重构相似函数；用**单测需要导入多少系统模块**检验耦合；在版本控制中给 bug fix 打标签，**每月统计单次 bug 修复波及的源文件数趋势**；
   - 练习 1 正反对比：`Split1` 把打开读文件与切分字段耦在一起；`Split2` 只接收一行文本并切分字段，显然更正交。
9. **可逆性反例与正向架构做法（Topic 11, PDF pp.104–108）**：
   - 反例：项目写到 85% 时公司强制从数据库 XYZ 换为 PDQ，因第三方调用散落全代码库，全员被迫周末加班重写；
   - 正例：将持久化抽象为服务后中途从关系库 A 切文档库 B；浏览器应用改做移动 App 时只需剥离 HTML 渲染换 API，不伤服务端核心；
   - 历史警示案例（2019 视角）：服务端“最佳实践”从大型机 → 大型机联邦 → 负载均衡普通硬件集群 → 云虚机跑应用 → 云虚机跑服务 → 容器化 → Serverless → 又回摆到部分任务用大型机；靠“自建抽象层包裹第三方 + 组件化拆分”扛住周期摇摆。
10. **曳光弹五层切片与真实案例（Topic 12, PDF pp.111–117）**：
    - 实操起点：先建项目跑通最小 `"hello world!"` 作为第一颗曳光弹；再按五层架构斜线切片图（`images/layer-diagram-tracer.png`），只实现每层的实心阴影最小通路，波浪线部分延后；
    - 真实项目案例：复杂 C/S 数据库营销系统（支持时态查询、多类关系/专用库、A 语言 UI + 另一语言库 + 类 Lisp 存储查询转优化 SQL）。首个曳光弹只提交“列出表内所有行”的查询，却打通了 UI → 序列化库 → 服务端 SQL 生成全链路，后续数月平行加厚各层；
    - 对比案例（异形箱子装集装箱应用）：原型法分别用 UI 工具画交互、用 Python/底层跑性能测试后全部扔掉重写；曳光弹法则用最傻瓜的先来先服务装箱算法 + 简易可工作 UI 全链路接通，保留骨架逐步替换桩函数；
    - 曳光弹五大收益清单：用户早见成品早反馈、开发者有骨架可依、每日集成避免大爆炸、随时有演示给管理层、按用例推进消灭“连续数周卡在 95% 完成”的巨石幻觉。
11. **车企与非代码原型示例（Topic 13 开篇, PDF p.118）**：风洞粘土模型、美术用巴尔沙木+胶带模型、计算机/VR 建模；软件侧用便利贴推演动态工作流/逻辑、用白板/画图/界面构建器画 UI 样机。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **Topic 12（曳光弹）直击《无限原野》最大结构性病灶——“横向大架构 vs 端到端可玩切片失衡”**：
   - 本项目曾先期写就 `docs/统一底层设计/`（35 卷 5.4 万行）并铺开 `server-plugin/rules/` 下 64 个规则模块，却一度出现 `world/actions/core.json` 仅 2 个动作、`E-ACT-WRITER-NOT-READY` 桩遍地、大量 0 生产调用孤岛导出的局面，且 `feat/s2-n1` 在真实运行 754 人时才暴露 10.5s/天与第 6 天全城渴死——这正是 Topic 12 痛批的“规格写到死（dead reckoning）+ 真空中横向写模块再大爆炸装配”。
   - 后续开发应坚定采用**曳光弹策略**：以极薄但真实可玩的端到端主循环（`client/` → `tools/host/serve.mjs` → `server-plugin/index.mjs` → `rules/` → `kernel/` → `world/`）贯穿各层，优先把高风险闭环（如白石镇居民吃喝/作息/经济/时间推进 + 玩家真实交互）打通并跑稳，再平行补厚功能，不再在未接通链路前铺新的横向桩模块。*注：首批端到端可玩切片究竟纳入哪些核心玩家动作与体验边界，需交由「产品拍板」。*
2. **Topic 8（ETC 价值观）为当前“删与修”瘦身提供唯一判准**：
   - 游戏本体 1.4 万行却一度背着 6.2 万行治理工具与 3 万行脆弱单测（近 35 次合并有 17 次被迫改旧验收测试、近 200 笔提交 67% 未碰游戏本体），本质上就是治理层严重违背了 ETC，让系统越来越难改。遵循亮圳“只许删和修”红线，清理 0 调用孤岛与过度耦合测试时，均以“删/修后是否让游戏规则与玩法更易变更”为唯一标尺。
3. **Topic 9（DRY：单一权威知识源 + Tip 16 让复用更容易）直指两处痛点**：
   - **规矩与数据单一真相**：多份规矩（`CLAUDE.md`、`docs/派活卡头规矩.md`、`docs/审查/现行有效裁定.json`、`docs/统一底层设计/`）互抄打架，是典型的文档知识重复；60+ 种食饮在 `world/` 缺 `material` 导致全城渴死，是数据表与 `rules/body/` 之间知识契约断裂。应借“删与修”收敛权威源，去掉重复抄录。
   - **多 AI 会话的“10,000 个 SSN 校验器”风险**：Sonnet/DeepSeek/多工作树高频换班时，如果公共原语埋在几十个带孤岛导出的文件里找不到，AI 就会反复重写浅模块。践行 Tip 16 的方式不是加审查卡，而是**删掉死代码、让 `server-plugin/kernel/`（≤15 文件）与公共 `rules/` 原语出口极度干净可发现**。
4. **Topic 10（正交性）与“不准硬编码红线”完全同构**：
   - 亮圳永久红线“不得为某个意图单独写登记动作、特例分支、或只在一种情况下成立的规则”本质就是要求系统保持正交：用少数正交原语（如 `body/`、`economy/ledger.mjs`、`social/holdings.mjs`、`travel/`）组合出乘法级玩法空间，而不是把游戏改成牵一发动全身的“直升机操控”。
5. **Topic 11（可逆性）印证“规则引擎是唯一真相、LLM 可选外挂”的北极星**：
   - 保持 LLM 仅作为被抽象层隔离的可选理解/叙述外设（经 `DEEPSEEK_API_KEY` 接入，不开 AI 也能完整游玩），天然具备极高可逆性；同时在向九省 31 郡百万级人口演进时，先保持模块边界清晰可替换，不提前押注某一种重型基础设施风潮。

#### 可复用
1. **Topic 9 的“派生值优先计算，性能优化缓存局部封装（Meyer 统一访问原则）”**：
   - 适用于 `server-plugin/rules/economy/`（`valuation.mjs`、`price.mjs`）、`sim/sim-tiers.mjs` 及 `server-plugin/kernel/memo.mjs`：凡可从双分录账本（`ledger.mjs`）或底层状态推导的数值，不应在持久化存档（`save.mjs`）里冗余落盘两份真相；若为 754 人/百万人口性能引入缓存，必须封装在模块内部并在状态写入点统一失效/重算，确保 `saveDigest` 确定性重放不漂移。
2. **Topic 9 的“通用键值结构 + 表驱动校验”模式**：
   - 直接对应 `world/` 下所有 JSON 世界数据与 `server-plugin/rules/load/registry.mjs`、`mount.mjs`：通过统一的数据表 schema/字段约束校验（例如确保食饮类词条必带 `material` 维度引用）把一类数据完整性问题落在规则/加载层，避免按具体物品打补丁。
3. **Topic 10 的“害羞代码 + 禁止可变全局态 + 显式上下文传递”**：
   - 直接复用于 `server-plugin/kernel/` 与 `server-plugin/rules/`：所有状态读写显式走 `storage.mjs` 与 `transaction.mjs`，杜绝模块级可变全局变量或隐式单例，既提升正交性、方便单测，也保障确定性重放。
4. **Topic 12 的“端到端曳光弹持续集成平台”**：
   - 直接复用 `tests/e2e/vertical-slice-smoke.test.mjs` 与 `tools/host/serve.mjs` + `client/`，让每次改动都能在秒级/分钟级通过真实游玩闭环验证，逐步取代耗时 50–90 分钟的云上臃肿全量校验。

#### 不适用/需警惕及理由
1. **严禁借 Topic 10（“月度 bug 散射统计/自动化打标”）或 Topic 9（“API 中心仓库 + 代码生成套件”）新增任何门禁或审查工具**：
   - 必须严格遵守亮圳硬规矩**“只许删和修，不新增门禁或审查层”**，且绝不干预正在进行的 `SLIM-1B`。正交性与单测导入数只作开发者/审码时的轻量人工诊断视角，绝不再往 `tools/accept/` 或 CI 里塞新检测器或看板。
2. **警惕机械照搬 DRY 导致“把巧合合并成假耦合”**：
   - 正如 Topic 9 的 `validate_age` vs `validate_quantity` 反例，在 `server-plugin/rules/` 中若两个领域概念（如不同社会控制、身体消耗或经济估值条件）只是偶然表达式相似、但业务意图独立，强行抽成一个“万能 helper”反而违背 ETC 和正交性。
3. **不照搬纯人类大团队的组织仪式（Topic 9 的“每日站会”“专职项目图书管理员”）**：
   - 本项目是单人产品拍板 + 多 AI 会话异步并行协作，靠删繁就简、精炼代码结构与清晰目录自说明来解决复用，而非增设新的流程岗位或会议文档。
4. **警惕以 Topic 11（可逆性）为名堆叠多余抽象层，或不加甄别照搬 Topic 10 的 EJB 装饰器框架**：
   - 本项目内核（`server-plugin/kernel/`）有硬上限 ≤15 文件且追求零依赖纯 ESM 确定性执行；可逆性靠的是**短小、可替换的组件边界**，绝不是为假想的未来再写一层空壳适配或重型注解框架。

---

## Chapter 2. A Pragmatic Approach [Part 2, PDF pp.119–142]

### 1. 本章具体在讲什么

Part 2 承接 **Topic 13（原型与便利贴）** 的核心方法论与避坑指南（pp.119–123），随后展开 **Topic 14（领域语言，pp.124–132）** 与 **Topic 15（估算，pp.133–141）**，最后附带整章全部脚注 **`[13]`–`[23]`（p.142）**：

1. **Topic 13（续）：Prototypes and Post-it Notes（原型与便利贴，PDF pp.119–123）**：界定原型与曳光弹的边界（能否舍弃次要细节）；列出 6 类最值得做原型的高风险对象；明确原型的核心价值在于“学习”而非产出的代码（Tip 21）；详细列出做原型时可以刻意忽略的 4 类细节（正确性、完整性、健壮性、代码风格）及工具选型（高阶脚本语言作胶水、UI 样机工具）；专门讲**架构原型**的 6 个核心检验问题（并点出最容易爆出惊喜与价值的“执行期数据访问路径”）；最后严肃警示**如何避免误用原型**（防止管理层把巴尔沙木+胶带样车推上生产，否则宁用曳光弹），并附 15 分钟营销头脑风暴练习（Exercise 3）。
2. **Topic 14：Domain Languages（领域语言，PDF pp.124–132）**：借维特根斯坦名言指出语言决定思维边界，主张贴近问题域编程（Tip 22）。以四个真实工具——**RSpec**、**Cucumber**（含极具洞见的旁白：*为什么业务用户很少读 Cucumber 文档？*）、**Phoenix Routes**、**Ansible（YAML）**——对比**内部领域语言（Internal DSL）**与**外部领域语言（External DSL）**的特征与权衡（宿主语言免费威力 vs 语法受限；语法自由 vs 解析器维护成本）。给出极其务实的成本收益判准与选型阶梯（优先现成格式 YAML/JSON/CSV → 其次内部 DSL → 仅当最终用户直接书写时才造自定义外部 DSL），并演示“廉价内部 DSL（直接写普通函数）”的做法，末尾附海龟绘图与时间解析 5 道实操练习（Exercises 4–8）。
3. **Topic 15：Estimating（估算，PDF pp.133–141）**：以国会图书馆 75TB 传输、百万地址存储等费米式问题开场，强调培养数量级直觉以避免工程意外（Tip 23）。先讲**精度与单位的对应关系**（用“天/周/月”传达恰当置信度，20 周以上须三思）；再拆解**建模估算六步法**（先问做过的人，再理解范围 → 建简模 → 拆组件 → 赋参数值且盯紧乘除因子 → 做敏感性计算并警惕反常结果 → 记录并复盘估算准确率）；最后对比两种项目排期估算方法——**PERT 三点估算（Painting the Missile）**（肯定其防盲目注水但批评巨幅甘特/依赖墙图制造虚假精确感）与**增量薄切片（Eating the Elephant / Tip 24：随代码迭代排期）**，并在结尾揭晓面对估算提问的唯一标准回答：**“我回头答复你（I’ll get back to you.）”**，附带宽估算练习（Exercises 9–10）。
4. **章末脚注汇集（PDF p.142）**：完整列出第 2 章正文引用的 `[13]`–`[23]` 全部注释与外部链接及版权声明。

---

### 2. 核心观点、原则与原话要点（附页码）

#### Topic 13（续）：原型与便利贴（PDF pp.119–123）
- **原型 vs 曳光弹的触发判据 [PDF p.119]**：原型只回答少数几个问题，必须能舍弃当下无关紧要的细节（测 UI 可用假数据，测性能可无 UI）；如果你所处的环境不允许舍弃细节，那就不是原型，应改用**曳光弹**。
- **6 类该做原型的对象 [PDF p.119]**：凡带风险、未试过、对最终系统生死攸关、未经证实、实验性、令人不安的事物都可做原型——具体包括：① 架构；② 现有系统中的新功能；③ 外部数据的结构或内容；④ 第三方工具或组件；⑤ 性能问题；⑥ 用户界面设计。
- **Tip 21 [PDF p.120]**：*“Prototype to Learn”*（为学习而做原型）。*“Prototyping is a learning experience. Its value lies not in the code produced, but in the lessons learned.”*（价值不在产出的代码，而在学到的教训）。
- **做原型可以合理忽略的 4 项细节 [PDF p.120]**：
  1. **正确性（Correctness）**：可用假数据；
  2. **完整性（Completeness）**：只跑通一条预设输入或一个菜单项即可；
  3. **健壮性（Robustness）**：错误检查可缺失，偏离预设路径当场华丽崩溃也无妨；
  4. **风格（Style）**：代码里不必写多少注释和文档（但你可以就原型得出的结论写大量复盘文档）。
- **架构原型最有价值的一问 [PDF pp.121–122]**：在 6 项架构检查问题中，作者特别标出最后一项*“Does every module have an access path to the data it needs during execution? Does it have that access when it needs it?”*（每个模块在执行期是否拥有所需数据的访问路径？且在需要那一刻能拿到吗？）——它往往产生最多意外与最有价值的发现。
- **红旗警告：如何不误用原型 [PDF p.122]**：写代码原型前必须让所有人明确——**这是一次性的、不完整的、且无法补全成成品的代码**。演示漂亮的原型极易误导资助方或管理层要求直接上线：*“you can build a great prototype of a new car out of balsa wood and duct tape, but you wouldn’t try to drive it in rush-hour traffic!”*（用巴尔沙木和胶带能做出很棒的新车原型，但你绝不会把它开进高峰车流！）。若团队文化极易误解原型用途，**直接改用曳光弹**。

#### Topic 14：领域语言（PDF pp.124–132）
- **卷首语 [PDF p.124]**：Ludwig Wittgenstein——*“The limits of language are the limits of one’s world.”*（语言的边界就是世界的边界）。
- **Tip 22 [PDF p.124]**：*“Program Close to the Problem Domain”*（贴近问题域编程）。语言塑造解题思路（静态/动态类型、早/晚绑定、FP/OO、继承/混入/宏；C++ 思维与 Haskell 思维产出截然不同的解）；反过来，问题域本身的词汇、语法与语义也能启发更好的程序解法。
- **重磅旁白：为什么业务用户很少读 Cucumber 特性文档？[PDF pp.125–126]**：
  - 传统的“收集需求 → 设计 → 编码 → 交付”之所以失败，是因为**我们极少在事前真正知道需求是什么**；业务方只有模糊意图，既不了解也不关心细节。
  - 强迫业务人员签字确认需求文档或 Cucumber 特性，*“you’re doing the equivalent of getting them to check the spelling in an essay written in Sumerian. They’ll make some random changes to save face and sign it off to get you out of their office.”*（好比让他们检查一篇苏美尔语文章的拼写——他们为了保全面子随便改两处、签个字把你打发走）。
  - *“Give them code that runs, however, and they can play with it. That’s where their real needs will surface.”*（给他们能跑起来的代码去把玩，真正的需求才会在那一刻浮出水面）。
- **内部 DSL vs 外部 DSL 的本质权衡 [PDF pp.127–129]**：
  - **内部 DSL**（如 RSpec、Phoenix Router）：寄宿在宿主语言（Ruby、Elixir）内，免费获得宿主语言全部编程能力（如循环批量生成测试），但始终受限于宿主语法与语义（哪怕带宏的 Elixir/Clojure/Crystal 也有边界）。
  - **外部 DSL**（如 Cucumber、Ansible）：拥有独立语法，解析为可执行代码或数据结构；语法完全自由，但要么妥协借用已有解析器（如 YAML），要么自行引入解析器工具（bison、ANTLR、PEG）并承担非微不足道的开发维护成本。
- **黄金成本收益红线与选型阶梯 [PDF p.129]**：*“don’t spend more effort than you save.”*（别花比省下来的还多的力气）。选型顺序：① 能用现成外部格式（YAML、JSON、CSV）就用现成的；② 否则考虑内部领域语言；③ **仅当该语言会由你的应用程序的最终用户直接编写时，才推荐自造外部领域语言**。
- **廉价内部 DSL 捷径 [PDF pp.129–130]**：若不介意宿主语言语法稍微透出，别折腾复杂元编程，直接写普通函数/方法即可（RSpec 的 `describe`/`it`/`expect`/`to`/`eq` 本质就是普通 Ruby 方法）。

#### Topic 15：估算（PDF pp.133–141）
- **Tip 23 [PDF p.133]**：*“Estimate to Avoid Surprises”*（通过估算避免意外）。培养对数量级的直觉，能瞬间判断方案可行性（如把备份传到 S3 靠不靠谱）与哪些子系统值得优化、哪些不必动。
- **单位即精度承诺 [PDF pp.134–135]**：说“130 个工作日”暗示高精度期待，说“大约 6 个月”则暗示 5–7 个月弹性；**永远用与预期精度匹配的单位报价**（见下表）。
- **建模估算的第一捷径 [PDF p.135]**：在动手建模前，先**问已经做过类似事情的人（ask someone who’s already done it）**。
- **模型精度取舍与意外收获 [PDF p.136]**：建模必然引入误差，用简化换效率（花双倍精力细化模型往往只多一点点精度）；而且建模过程常揭示表层看不到的规律，甚至帮客户找到“用一半时间实现变体 Y、只少一个无关功能”的更优解。
- **参数敏感性法则 [PDF p.137]**：**乘法/除法因子远比加法因子重要**（线路速率翻倍会让每小时吞吐翻倍，而多加 5ms 传输延迟几乎无感）；**最大误差往往藏在“基于子估算的估算（subestimates）”里**。
- **反常结果是重要线索 [PDF pp.137–138]**：如果算术没错但算出的数字显得离谱，别急着忽略——那通常意味着你对问题的理解或系统模型本身错了。
- **对 PERT 的批判态度 [PDF pp.138–139]**：虽然 PERT（乐观/最可能/悲观三点估算 + 依赖网络统计）比靠拍脑袋往单一数字里注水（padding）更好，但作者明确表态**不太喜欢 PERT**——人们往往画出贴满整面墙的巨型任务图，仅仅因为套了公式就自以为拿到了精确排期，但对于没做过的项目这只是幻觉。
- **Tip 24 [PDF p.140]**：*“Iterate the Schedule with the Code”*（随代码一起迭代排期）。确定未做过项目的排期，唯一办法是在**该项目自身上通过极薄增量切片积累真实经验**，像“一口一口吃大象”一样在每轮迭代评审时校准总周期；团队、生产力与环境决定排期，而不是事前硬拍的单一数字。
- **被当场要估算时的唯一正确答案 [PDF p.141]**：*“You say ‘I’ll get back to you.’”*（说“我回头答复你”）。*“Estimates given at the coffee machine will (like the coffee) come back to haunt you.”*（在咖啡机旁随口报出的估算，迟早会像喝下去的咖啡一样回来折磨你）。

#### 章末脚注汇总（PDF p.142）
- `[13]`（引自 p.77）：改写自 Arlen/Mercer 老歌（*Ac-Cent-Tchu-Ate the Positive*）。
- `[14]`（引自 p.78）：编辑器保存弹 `ETC?` 可改为每 10 次弹一次以保理智。
- `[15]`（引自 p.88）：`https://github.com/OAI/OpenAPI-Specification`。
- `[16]`（引自 p.96）：承认“改需求只影响一个模块”在现实中偏理想化，需按功能拆解后再衡量。
- `[17]`（引自 p.101）：本书本身即用 Markdown 编写并直接由 Markdown 源码排版。
- `[18]`（引自 p.105）：混沌/非线性系统与“东京蝴蝶 → 德州龙卷风”的类比。
- `[19]`（引自 p.125）：`https://rspec.info`。
- `[20]`（引自 p.125）：`https://cucumber.io/`。
- `[21]`（引自 p.126）：`https://phoenixframework.org/`。
- `[22]`（引自 p.126）：`https://www.ansible.com/`。
- `[23]`（引自 p.126）：`https://yaml.org/`。

---

### 3. 书里给的具体做法、步骤与案例

1. **架构原型无代码推演与 6 问检查清单（Topic 13, PDF pp.121–122）**：
   - 工具：白板、便利贴、索引卡，或用 Python/Ruby 高阶脚本作“胶水”快速拼装已有低层组件测试新组合；
   - 必须回答的 6 个架构问题：
     1. 主要区域的职责划分是否清晰且恰当？
     2. 主要组件间的协作是否明确定义？
     3. 耦合是否降到最低？
     4. 能否识别出潜在的重复来源？
     5. 接口定义与约束是否可接受？
     6. **每个模块在执行期是否有路径拿到所需数据？且在需要的那一刻就能拿到吗？**（最高价值一问）
   - 练习 3 场景（PDF p.123）：营销部要在 15 分钟内头脑风暴网页可点击热区图（汽车、手机或房子隐喻）——提示应选用零代码/极低成本工具（白板、便签、纸面草图）而非写 HTML/JS。
2. **四个领域语言实操案例与 100 条测试生成技巧（Topic 14, PDF pp.125–132）**：
   - **RSpec（Ruby 内部 DSL）**：`describe BowlingScore` / `it` / `expect(score.total).to eq(12)`；展示内部 DSL 的免费宿主威力——仅用两层 `(0..4).each` × `(1..20).each` 嵌套循环，十几行 Ruby 代码瞬间生成 **100 条保龄球测试用例**；
   - **Cucumber（外部 DSL）**：`Feature` / `Background` / `Scenario` / `Given` / `And` / `Then` + 配套正则/短语匹配器；
   - **Phoenix Routes（Elixir 内部 DSL）**：`scope "/"`、`pipe_through :browser`、`get "/"`、`resources "/users"`；
   - **Ansible（基于 YAML 的外部 DSL）**：三步声明式配置远端服务器 nginx（装最新包 → 设开机自启并运行 → 渲染模板并触发 `notify: restart nginx`）；
   - **练习 4–8（PDF pp.130–132）**：先为海龟绘图迷你语言（`P 2` / `D` / `W 2` / `N 1` / `E 2` / `S 1` / `U`）写易扩展的外部解析器，再用普通函数改写成内部 DSL 对比成本；再对时间格式（`4pm, 7:38pm, 23:42, 3:16, 3:16am`）分别做 BNF 文法设计、PEG 解析器生成、正则脚本解析。
3. **时间估算单位换算表（Topic 15, PDF p.134）**：

| 估算跨度（Duration） | 建议报价单位（Quote estimate in） |
| :--- | :--- |
| 1–15 天 | 天（Days） |
| 3–6 周 | 周（Weeks） |
| 8–20 周 | 月（Months） |
| 20+ 周 | 给出估算前务必三思（Think hard before giving an estimate） |

   - 示例：算出 125 个工作日（25 周）时，应报“大约 6 个月”，而非误导性的“125 天”。
4. **基于模型的 6 步估算流程（Topic 15, PDF pp.135–138）**：
   - ① **理解诉求与边界**：显式附带前提（如“假设不堵车且车里有油，20 分钟到”）；
   - ② **建立极简心智模型**：如“服务器 + 到达请求流”或组织研发流程骨架；
   - ③ **拆解组件与数学关系**：识别加项、乘除因子或排队节点，列出全部参数；
   - ④ **为参数赋值**：集中精力测准起决定作用的乘除参数（实测现有/类似系统到达率与处理耗时），警惕子估算误差放大；
   - ⑤ **多组试算与敏感性分析**：用电子表格变动关键参数找出主导因子，用条件范围表述结果（如“配 SSD+32GB 内存约四分之三秒，16GB 内存约一秒”——刻意不用显得过于精确的“750ms”）；
   - ⑥ **建立估算记录本并复盘**：同时记下总估算与子估算，偏差过大（挑战题提出 **>50%** 时）必须深挖是参数错还是模型错。
5. **排期估算对比与“吃大象”四步微切片循环（Topic 15, PDF pp.138–141）**：
   - **Painting the Missile（刷漆/北极星潜艇 PERT 案例）**：刷房子估算乐观 10h / 最可能 18h / 悲观 30h+；作者介绍美国海军北极星潜艇 PERT 方法，但提醒不要迷信公式墙图；
   - **Eating the Elephant（增量薄切片循环）**：每次只切极薄一片功能，循环执行：
     1. 核对需求（Check requirements）
     2. 分析风险（优先啃风险最高项，Analyze risk & prioritize riskiest earlier）
     3. 设计、实现、集成（Design, implement, integrate）
     4. 交给用户验证（Validate with the users）
     每轮结束用实测速度动态修正剩余迭代数与范围；
   - **带宽估算练习 9–10（PDF p.141）**：比较 1Gbps 网络与“口袋装满 1TB 存储设备在两台电脑间步行的人”谁带宽更高，训练界定估算前提（如忽略读写时间、步行距离/速度）的能力。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **Topic 13 架构原型“第 6 问（执行期数据访问路径）”精准复盘了 `feat/s2-n1` 的翻车根因**：
   - `feat/s2-n1` 推进 754 人曾卡到 10.5s/天且第 6 天全城渴死（60+ 种食饮缺 `material` 且主循环未接通 `sim-tiers.mjs`），正是典型的“纸面画了 35 卷架构，却没验证模块在执行那一刻能否顺着路径拿到所需数据与分级调度”。今后动到核心模拟链路（如补齐白石镇闭环、或后续扩展到九省 31 郡百万级人口）前，先用无代码走查或一次性极简脚本把 **数据访问路径 + 性能数量级** 验穿，再动手落正式代码。
2. **Topic 14 的 Cucumber 旁白（“苏美尔语拼写检查”）彻底解释了为何“以真实游玩验收为准”**：
   - 本项目曾堆积 35 卷 5.4 万行先期设计、`docs/审查/现行有效裁定.json`（126 条）与 5.9 万行 `tools/accept/` 验收定义，结果越审越脱离游玩手感——正如作者所言，审静态规格就像让业务方检查苏美尔语拼写，只有**跑起来真实玩**，世界规则的真实缺口和乐趣才会浮现。
3. **Topic 14 的 DSL 成本收益法则指导审视 `world/` 与 `rx.mjs`**：
   - 本项目已遵循“优先现成数据格式”把本体、地理、人物、规则表放进 `world/` 的 JSON，同时在 `server-plugin/kernel/rx.mjs` 与 `rules/load/rx-compile.mjs` 维护了一套自研受限表达式外部 DSL（RX）。按书中“**别花比省下来的还多的力气；自定义外部 DSL 仅推荐在最终用户直接书写时使用**”原则，应克制继续扩张 RX 语法，能用扁平 JSON 数据表或简单内部 JS 原语组合表达的规则就不再发明新语法。*注：未来是否开放玩家或 MOD 作者直接手写 `world/` 规则或 RX 表达式，需交由「产品拍板」。*
4. **Topic 15 的“数量级建模估算 + 随代码迭代排期（吃大象）”专治性能盲飞与排期失真**：
   - 用 Topic 15 的乘法因子模型，在动手前就能快速算出 `人口规模 × 每日 tick × 规则遍历次数` 或 `单人状态字节数 × 百万人口` 对 `sim-tiers.mjs`、`save.mjs` 与单测总耗时的量级冲击，避免写完才发现 10.5s/天或云上全量跑 50–90 分钟；
   - 排期上抛弃宏大先期分卷计划表（PERT 墙图式幻觉），改用 **Eating the Elephant** 四步极薄切片循环（优先啃风险最高的可玩闭环与性能瓶颈），每跑完一轮真实游玩验证再校准下一轮切片。*注：白石镇 754 人与未来九省 31 郡全规模的单日推进耗时上限与目标运行环境，需交由「产品拍板」。*

#### 可复用
1. **Topic 13 的“架构 6 问检查单”**：
   - 直接复用于清理与修通 `server-plugin/rules/` 下 64 个模块（`act/`、`body/`、`economy/`、`sim/sim-tiers.mjs`、`social/`、`travel/` 等）的衔接断点，尤其是第 6 问（执行期数据访问路径是否畅通、时机是否正确），作为开发/修 bug 时的心智检查，不落成新的门禁脚本。
2. **Topic 14 的“廉价内部 DSL（纯 JS 函数组合）”**：
   - 直接复用于扩充真实游玩 E2E 测试（如 `tests/e2e/vertical-slice-smoke.test.mjs`）：用语义化、贴近游戏领域词汇的普通 JS 辅助函数编写玩家游玩剧本与状态断言，比维护庞大的 JSON 静态验收清单（`tools/accept/cases.json`、`criteria.json`）更直观、零解析器成本且不易脆断。
3. **Topic 15 的“6 步建模估算 + 敏感性分析 + 精度匹配单位”**：
   - 直接复用于评估 `sim-tiers.mjs` 分层降频收益、754 人单日模拟耗时优化、存档体积估算以及本地/云端测试提速拆解——优先识别并砍掉**乘法因子**（如全量 O(N) 居民每 tick 无差别遍历、重复加载世界数据），而不是在加法小项上空耗精力。

#### 不适用/需警惕及理由
1. **高度警惕 Topic 13 的“可丢弃代码原型”在多 AI 换班协作中演变为永久技术债**：
   - 书中明确警告：只要团队环境容易误把原型当成品，就**不要写代码原型，直接用曳光弹**。在多 AI 会话高频换班、多工作树并行的现实下，下一班 AI 极易把上一班留下的“临时原型/占位桩”当成正式接口继续叠代码（本项目大量 `E-ACT-WRITER-NOT-READY` 桩与 0 调用模块就是前车之鉴）。因此，实验性性能基准或探索脚本若要做，必须用完当场删除、绝不提交进 `server-plugin/`；凡进入仓库的演进代码一律走**曳光弹**标准。
2. **严禁借 Topic 14 再造新的外部 DSL、校验语言或测试语言（如引入 Cucumber/PEG/新验收声明语言）**：
   - 这既违背亮圳“只许删和修，不新增门禁或审查层”红线，也直接违反作者自己在 Topic 14 的忠告（解析器维护成本高且业务方根本不爱读 Cucumber 类伪自然语言规格）。
3. **严禁把 Topic 15 的“估算误差追踪日志”做成新的治理工具或审查指标**：
   - 切勿借此在 `tools/` 或 `docs/审查/` 下新开排期考核表、自动化估算采集脚本或额外流程门禁；保持轻量复盘习惯，绝不干扰正在进行的 `SLIM-1B` 瘦身工作。
4. **不采用 Topic 15 的 PERT 巨幅任务依赖网络**：
   - 作者自身都明确表示不推崇 PERT 墙图；《无限原野》属于高度探索性的“世界上最自由文字 RPG”，事前做细颗粒度长程依赖排期只会制造虚假精确感，应严格走“薄切片 + 真实游玩验证 + 迭代校准”。

---

<!-- unit:u02 pages:143-225 -->

## Chapter 3: The Basic Tools（基础工具）[PDF pp. 143–187]

### 1. 本章具体在讲什么

本章以木匠打造并磨合自己的基础手工工具箱开篇，论述“工具放大人本身的才能（Tools amplify your talent）”[PDF pp. 143–145]。作者指出，许多新手程序员过度依赖单一 IDE 的舒适界面，反而被困在 IDE 设计者预设的边界里；务实程序员应当先掌握一套通用、锐利、低重叠的基础工具，并让真实需求驱动后续添置，直至工具成为“双手的延伸（extensions of their hands）”。

全章按“原料 → 工作台 → 主力工具 → 安全网 → 排障能力 → 胶水语言 → 思维外脑”的顺序展开 7 个专题（Topics 16–22）：

- **Topic 16: The Power of Plain Text（纯文本的力量）[PDF pp. 146–151]**：指出程序员的原材料不是木石铁器，而是**知识（knowledge）**。持久化知识的最佳载体是人类可理解、自描述的纯文本（含 JSON、YAML、HTML 及 HTTP/SMTP 等协议），从防过时保险、撬动现有工具生态（附 Unix 哲学专栏）和简化测试三方面论证纯文本作为异构环境最大公约数的价值，并给出通讯录二进制 vs 文本演进挑战。
- **Topic 17: Shell Games（命令 Shell 的威力）[PDF pp. 152–155]**：把命令 shell 比作木匠的工作台，对比 GUI 的优势（WYSIWYG）与致命局限（WYSIAYG——所见即全部所得），说明为何必须走出 GUI 边界去组合、管道化、自动化工具，并指导如何像寄居蟹一样定制自己的 shell（配色、提示符、别名/函数、上下文补全）。
- **Topic 18: Power Editing（高效编辑）[PDF pp. 156–160]**：讨论程序员用得最频繁的工具——编辑器。第 2 版放宽了第 1 版“所有事只用一款编辑器”的建议，允许使用多款，但要求对每一款都达到**流畅（fluency）**，以消除编辑机械动作对思考流的打断；给出 12 项“无鼠标流畅标准”、借刻意重复形成肌肉记忆的方法，以及利用插件和扩展语言扩展编辑器的路径。
- **Topic 19: Version Control（版本控制）[PDF pp. 161–167]**：从“项目级时间机器/巨型 Undo 键”讲到团队协作中枢。严厉批判用共享目录或云盘替代 VCS、以及把 VCS 主仓库放在网络/云盘上的高危做法；阐述变更追溯、发布复现、并发合并、分支隔离与工作流，穿插“整杯茶泼坏笔记本后半天用 VCS 恢复”的思想实验，最后论述第三方托管 VCS 作为集权限、CLI、CI/CD、PR、Issue、看板与通知于一体的项目枢纽。
- **Topic 20: Debugging（调试）[PDF pp. 168–180]**：从 14 世纪词源与 Grace Hopper 贴进日志本的飞蛾讲起，系统拆解调试的心理学（直面问题不推诿）、心态（不恐慌、不轻言“不可能”、戒近视只修表象）、起点（先零警告编译、准确采集一线观测数据）、以及七大核心策略：单命令复现与先写失败测试、先读报错信息、调试器查错值、二分法（Binary Chop，覆盖调用栈/数据集/版本回归）、结构化日志与追踪、小黄鸭调试法（Rubber Ducking）、排除法（先查自己代码别怪系统库）。最后以“惊讶感”倒逼假设校验与事后根因收口，给出 5 项调试检查清单。
- **Topic 21: Text Manipulation（文本处理语言）[PDF pp. 181–184]**：把通用文本处理语言比作木工的**镂铣机（router）**——粗暴嘈杂、失手易毁料，但在高手手中能以 5–10 倍效率完成原型验证与胶水自动化。涵盖 `awk`/`sed`、Python、Ruby、Perl 等工具，并以本书出版体系（Pragmatic Bookshelf）的 5 个真实脚本流水线为例展示纯文本 + 文本处理语言的合力，附 YAML 转 JSON 及变量命名风格批量迁移练习。
- **Topic 22: Engineering Daybooks（工程日志本）[PDF pp. 185–186]**：借鉴硬件/机械工程师随身携带纸质笔记本的传统，提倡用纸笔而非电子文档或 Wiki 记下会议、任务、调试变量值、暂存灵感与涂鸦，指出其三大作用：比记忆可靠、保护专注力、充当反思用的“小黄鸭”。

> **文本提取/版式核查备注**：PDF p.174 在讨论线性搜索与二分法复杂度时，原文抽取文本为 `a linear search is \n, and a binary chop is \n`，两处数学公式（依上下文应为 $O(n)$ 与 $O(\log n)$）因 PDF 排版公式未转为字符而空缺，本文按原文如实注明，不臆补未出现字样；本章未印书本原始页码，页码统一以 `[PDF p.xxx]` 标注。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **工具放大人才能，需求驱动工具演进** `[PDF pp. 143–144]`
   - 原话：*"Tools amplify your talent."* / *"Let need drive your acquisitions."*
   - 要点：从一套通用、少重叠的基础工具起步，磨合至“成为双手的延伸（extensions of their hands）”；不要一头扎进单一 IDE 的温室里出不来。
2. **Tip 25：用纯文本保存知识** `[PDF pp. 146–148]`
   - 原话：*"Keep Knowledge in Plain Text"*
   - 要点：二进制格式人为割裂了数据与理解数据所需的上下文（*"artificially divorcing the data from its meaning"*），没解析程序就形同加密；纯文本是自描述、与应用解耦的数据流。
3. **区分“人类可读（human readable）”与“人类可理解（human understandable）”** `[PDF pp. 147–148]`
   - 要点：并非全是可打印字符就算合格纯文本；乱码或 `Field19=467abe`、`AC27123456789B11P` 只是可读但不可理解，真正的纯文本应自解释（如 `<SOCIAL-SECURITY-NO>123-45-6789</SOCIAL-SECURITY-NO>`）。
4. **所有软件一写完就成了遗留软件** `[PDF p. 148, 186 注脚 24]`
   - 原话：*"All software becomes legacy software as soon as it’s written."*
   - 要点：自描述纯文本是防过时保险，即使创建它的程序早已消亡、你只了解局部格式，依然能解析和抢救数据。
5. **纯文本三大优势与 Unix 哲学** `[PDF pp. 147–150]`
   - 要点：① 防过时（Insurance Against Obsolescence）；② 撬动几乎全部工具（Leverage：VCS、编辑器、`diff`/`fc`、`sum`、`grep`）；③ 简化测试（Easier Testing：易构造测试输入、易分析回归输出）。Unix “小而锋利的工具各司其职”正是建立在行导向纯文本之上；系统崩溃无图形驱动时，纯文本更是救命稻草；纯文本是异构世界的“最大公约数（Lowest Common Denominator）”。
6. **Tip 26：发挥命令 Shell 的威力；警惕 GUI 的 WYSIAYG 陷阱** `[PDF pp. 152–153]`
   - 原话：*"Use the Power of Command Shells"* / *"A benefit of GUIs is WYSIWYG—what you see is what you get. The disadvantage is WYSIAYG—what you see is all you get."*
   - 要点：GUI 受限于设计者预设的交互模型，无法自由管道组合、批量自动化或超越预设能力（如给 IDE 接入未预留挂钩的代码预处理器）。Shell 是程序员操纵文本的工作台，应按个人习惯高度定制。
7. **Tip 27：达到编辑器流畅度（第 2 版立场调整）** `[PDF pp. 156–158]`
   - 原话：*"Achieve Editor Fluency"*
   - 要点：第 2 版不再强求“全场景只用一个编辑器”，但要求对使用的每款编辑器都达到流畅。真正收益不只是省时间（每周编 20 小时提效 4% 一年多一周），而是消除机械操作负担、拉近“想到”与“落到缓冲区”的距离，让思维顺畅流动。
8. **Tip 28：永远使用版本控制；警惕共享目录/云盘伪 VCS 红旗** `[PDF pp. 161–165]`
   - 原话：*"Always Use Version Control"* / 专栏标题：*"Shared Directories Are NOT Version Control"*
   - 要点：单人一周项目、一次性原型、文档、脚本、本机配置全都要进 VCS。用共享盘/云盘共享源码形同无锁并发写共享内存；把 VCS 主仓库放在网络盘或云同步盘更危险，双实例并发操作会直接损坏仓库内部状态导致全毁。
9. **分支工作流没有放之四海而皆准的教条** `[PDF p. 164]`
   - 要点：网上关于分支策略和测试组织的大多数“必须这么做”的建议并无普适意义，只是“对他们有效”；团队应在实践中按痛点演进和调整。
10. **Tip 29：修问题，别追责** `[PDF p. 169]`
    - 原话：*"Fix the Problem, Not the Blame"*
    - 要点：调试本质是解谜（problem solving），不是甩锅或情感宣泄；不管 bug 是谁写的，此刻都是你的问题。
11. **Tip 30：别恐慌；戒“不可能”与近视症** `[PDF pp. 169–170]`
    - 原话：*"Don’t Panic"*
    - 要点：第一反应说“这不可能（that’s impossible）”必错无疑——它显然已经发生了；切忌只修表面症状（myopia），根因往往在症状上游几步之外并牵连其他模块。
12. **先零警告编译，再采准一线事实** `[PDF pp. 170–171]`
    - 要点：把编译器警告开到最高，别手工找机器能代劳的错；警惕巧合误导和经第三方转述失真的 bug 报告，必要时当面看用户复现。
13. **Tip 31：修代码前先写出失败测试** `[PDF p. 172]`
    - 原话：*"Failing Test Before Fixing Code"*
    - 要点：不仅要能复现，还要能**单命令复现**（而非手工走 15 步）；隔离并写出最小失败测试的过程常直接照亮解法。
14. **Tip 32：去读该死的报错信息** `[PDF p. 172]`
    - 原话：*"Read the Damn Error Message"*
    - 要点：不要一看见红色异常弹窗就条件反射切回代码瞎猜。
15. **时间维度问题靠追踪日志，不靠单点调试器** `[PDF pp. 175–176, 186 注脚 25]`
    - 要点：调试器只能看“当下切片”，无法看清并发、实时、事件驱动系统此前经历的调用序列（注脚 25 顺提 Elm 拥有时间旅行调试器）；规整一致的追踪日志才便于脚本自动剖析（如资源泄漏）。
16. **小黄鸭调试法（Rubber Ducking）的认知机制** `[PDF pp. 176–177, 187 注脚 26–27]`
    - 要点：被迫把代码预期一步步讲出口，会把平时大脑自动略过的隐含假设摊在明面上，从而让 bug 自行跳出来（注脚 26 记录源头：帝国理工研究员 Greg Pugh 在终端旁摆小黄鸭；注脚 27 幽默澄清旧版“pot plant”是笔误）。
17. **Tip 33：“`select`”没坏（排除法与马蹄声原则）** `[PDF pp. 177–178]`
    - 原话：*"“select” Isn’t Broken"* / *"if you see hoof prints, think horses—not zebras."*
    - 要点：先怀疑自己的应用代码和调库方式，不要动辄怪 OS、编译器或第三方库；如果你“只改了一件事”系统就崩了，多半就是它（含外部依赖升级破坏旧 workaround 或 API，升级应避开发版期并全量重测）。
18. **Tip 34：别假设——去证明它（善用惊讶感）** `[PDF pp. 178–180]`
    - 原话：*"Don’t Assume It—Prove It"*
    - 要点：你的惊讶程度与对某段代码的盲信程度成正比。面对意外故障，必须在当前上下文、当前数据、当前边界条件下重新证明“你以为稳如磐石”的代码，并事后排查为何漏测、同类“幼虫阶段”bug 是否潜伏别处、如何让下次排障更容易、以及把错误假设同步全队。
19. **Tip 35：掌握一门文本处理语言** `[PDF pp. 181–183, 187 注脚 28]`
    - 原话：*"Learn a Text Manipulation Language"*
    - 要点：文本处理语言如同木工镂铣机（router，非网络路由器），能把原型尝试与流程自动化压缩 5–10 倍时间，让原本太贵不敢试的实验和自动化变成低成本常规动作。
20. **用纸质工程日志本对抗遗忘、保护专注、触发反思** `[PDF pp. 185–187 注脚 29]`
    - 要点：“最淡的墨水也胜过最好的记忆”（PDF p.145）；明确建议用纸而非电子文件/Wiki，因为手写（含涂鸦，注脚 29 引 [And10]）带来的大脑换挡效应与打字不同，可兼作“小黄鸭”。

---

### 3. 书里给的具体做法、步骤与案例

1. **纯文本实践与正反案例** `[PDF pp. 146–151]`
   - **正反数据案例**：遗留系统抽取 SSN——`AC27123456789B11P`（难辨） vs `<FIELD10>123-45-6789</FIELD10>`（靠格式猜出） vs `<SOCIAL-SECURITY-NO>123-45-6789</SOCIAL-SECURITY-NO>`（自描述不费脑）。
   - **运维实践**：生产站点配置存纯文本 → 入 VCS 留历史、`diff`/`fc` 看差异、`sum` 校验防篡改、`grep -r backup /etc` 快速定位配置；必要时为性能维护二进制副本，但以纯文本作操作接口。
   - **挑战练习**：分别用二进制和 XML/JSON 写通讯录，再追加可变长字段 `directions`，亲身体会版本兼容与数据迁移差异。

2. **Shell 管道组合与个人工作台定制** `[PDF pp. 153–155]`
   - **管道脚本示例**（`sh/packages.sh`）：用三段管道提取 Java 源码所有唯一导入包：`grep '^import ' *.java | sed -e's/.*import  *//' -e's/;.*$//' | sort -u >list`。
   - **定制四项具体做法**：设配色主题；配置精简提示符（缩写目录 + VCS 状态 + 时间）；写高频/防误操作别名（`alias apt-up='sudo apt-get update && sudo apt-get upgrade'`、`alias rm ='rm -iv'`）；配置基于命令和目录的上下文 Tab 补全。

3. **编辑器流畅度训练法与 12 项自测表** `[PDF pp. 157–160]`
   - **12 项无鼠标基准动作**：按字/词/行/段选移、按语法单元（括号/函数/模块）跳转、重缩进、单命令注释块、撤销重做、分屏切换、跳行号、选区排序、字符串/正则搜索与复搜、基于选区/模式创建多光标并行编辑、查看编译错、运行项目测试。
   - **肌肉记忆四步法**：观察自己 → 遇重复动作立刻追问“必有更好办法” → 找到命令 → 刻意每天高频用一周内化；进阶则装插件、学编辑器扩展语言写短脚本，甚至发布自研插件（案例：Dave 在编辑器缓冲区直接预览本书排版 PDF；Andy 给常用编辑器写本地文件 Wiki 插件）。
   - **硬核训练挑战**：关闭键盘自动连发（戒掉长按 Backspace）；戒鼠标/触控板一周并用纸笔记录快捷键。

4. **VCS 灾难恢复与团队枢纽配置** `[PDF pp. 164–167]`
   - **倒茶毁机真实案例**：作者把带奶英式早餐茶泼进笔记本，凭借全部 dotfiles/偏好设置、编辑器配置、Homebrew 软件清单、Ansible 应用配置脚本及所有项目都在 VCS 里，换新机后**一下午全部复原**。
   - **托管平台选型 8 项清单**：安全与权限、直观 UI、全能力支持 CLI 以便自动化、自动构建测试、良好 PR/合并支持、提交关联 Issue（便于度量）、看板/报告、邮件通知与 Wiki。
   - **实操挑战**：在太平时期演练 VCS 回滚命令；用旧电脑实测从纯文本 VCS 配置重建本机环境。

5. **调试完整操作流与经典案例** `[PDF pp. 171–180]`
   - **画笔崩溃案（观测与边界测试）** `[PDF p. 171]`：Andy 所在团队大型图形软件测试员报画笔必崩、程序员称正常，吵数日后同室复现才知测试员从右上往左下画、程序员只从左下往右上画。教训：面访用户 + 残酷测边界和真实操作模式。
   - **二分法（Binary Chop）三大落地场景** `[PDF pp. 173–175]`：
     1. 64 层调用栈取中帧查值，最多 6 步定位破坏数据的函数；
     2. 对触发崩溃的生产数据集反复折半，缩至最小致崩输入集；
     3. 在当前坏版本与上次好版本之间折半跑失败测试，配合 VCS 自动工具（如 bisect）锁定回归提交。
   - **日志/追踪排障做法** `[PDF pp. 175–176]`：按调用树逐层加规整格式的 trace，如成对记录文件 open/close 后用 shell/文本工具自动匹配未关闭点；调试时手边用纸笔记录探索岔路起点防迷路。
   - **`select` 没坏案例** `[PDF p. 177]`：资深工程师坚称 Unix `select` 系统调用有 bug、写数周无效补丁，被迫读文档后几分钟修好自身调用错误。
   - **修完 bug 后的 5 项必做收口 + 5 问调试清单** `[PDF pp. 179–180]`：补测防复发 → 查是否应加更早参数校验/断言阻断坏数据传播 → 全仓搜寻同类“幼虫期”bug → 反思耗时原因并补测试钩子/日志分析器 → 若源于错误假设则全队复盘。

6. **文本处理语言 5 个实战流水线（Pragmatic Bookshelf）** `[PDF pp. 182–184]`
   - 引用 Kernighan & Pike（*The Practice of Programming*）五语言对比：同一程序 Perl 17 行 vs C 150 行。
   - 本书出版流水线：① Ruby + Rake 编排 PDF/电子书构建；② Ruby 脚本直接从测试过的源码抽取命名片段、高亮并转排版语言（践行 DRY，避免复制粘贴失步且隐藏样板代码）；③ 脚本局部构建抽目录与样章上传官网；④ Python 脚本把 LaTeX 公式转排版文本；⑤ 正文内嵌索引标记由 Ruby 脚本统一抽取汇总。
   - 练习 11–13：写脚本批量转 `.yaml` 为 `.json`；扫描源码报 `camelCase`；自动改为 `snake_case`（强调保留原件备份）。

7. **工程日志本实操** `[PDF pp. 185–186]`
   - 买纸本、笔插书脊，满本在书脊写起止日期上架；记录日常工作、调试变量、暂存想法与涂鸦，连续试用一个月检验效果。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **纯文本“人类可理解”与单一事实源（Topic 16）**：本项目已把世界配置与本体放在 `world/`（`world/ontology/dimensions/*.json`、`world/actions/core.json`、`world/geo/`、`world/people/`、`world/rules/`），并采用确定性存档与 `saveDigest`，大方向完全契合 Tip 25。但需要防范“可读但不可理解”的字段编码，以及治理文档多处互抄打架（`CLAUDE.md`、`docs/派活卡头规矩.md`、`docs/审查/现行有效裁定.json` 等）；所有世界数据键名、错误码（`server-plugin/kernel/errors.mjs`）和来源事件应坚持自解释。
  2. **“单命令复现 + 二分定位 + 读清报错 + 追根因”调试纪律（Topic 20）**：针对《无限原野》已发生的典型故障——如 `feat/s2-n1` 推进 754 人耗 10.5s/天、第 6 天全城渴死（60+ 种食饮缺 `material` 且未接 `sim-tiers.mjs`），以及近 35 次合并 17 次改旧测试甚至出现“按 bug 误差反算断言”的假绿——必须落实 Tip 31/34：先用本地单命令脚本最小复现，再对数据表或提交做二分，绝不通过改断言去迎合错误结果；修完一处后全仓排查同批数据/规则层的“幼虫阶段”缺口（如其他物品表、未接线的规则导出），在数据层/规则层统一修复，绝不给单个物品或意图写硬编码特例。
  3. **用轻量 Shell / 文本脚本做一次性诊断，而不是建重型检查工程（Topic 17 & 21）**：排查 `server-plugin/rules/`（64 个文件）里 0 生产调用的孤岛导出、`E-ACT-WRITER-NOT-READY` 桩或 `world/` 里缺必填本体字段的数据条目时，用几十行 Node/Python/Shell 管道即可秒级出结果，避免把简单问题做成动辄数千行的专用审查系统。
  4. **把时间序列日志用活（Topic 20）**：《无限原野》本身有双分录账本（`server-plugin/rules/economy/ledger.mjs`）和因果来源事件，非常契合“用结构化追踪替代单点调试器”，适合定位多日模拟后才暴露的饥渴、经济失衡或状态漂移问题。

- **可复用**
  1. **五步排障闭环（Topic 20）**：直接复用到 `server-plugin/index.mjs` 与 `tests/e2e/vertical-slice-smoke.test.mjs` 的日常修 bug 流程：`本地单命令最小复现 → 读完整错误与账本/事件追踪 → 对输入数据/提交二分定位 → 在规则层或数据层根治 → 扫描同类缺失并补真实游玩回归`。
  2. **纯文本回归比对（Topic 16 & 17）**：利用引擎可无 AI 完整游玩且确定性重放（`saveDigest`）的特性，把脚本化游玩指令序列存成纯文本，在本地秒级比对输出事件流与存档摘要，打破过去高度依赖 50–90 分钟云上全量跑的慢反馈困局。
  3. **代码与数据 DRY 抽取思路（Topic 21）**：当 `client/labels.mjs`、`world/` 数据或测试样例需要共享同一份真实世界数据时，直接由脚本或加载器（`server-plugin/rules/load/registry.mjs`）从 `world/` 单源读取，避免手工抄写导致的漂移。

- **不适用/需警惕及理由**
  1. **严禁借 Topic 19/21 的“自动化流水线、脚本化检查、看板”之名继续扩建治理机器**：《无限原野》治理/验收工具曾膨胀至 6.2 万行（游戏本体约 1.4 万行），近 200 笔提交有 67% 没碰游戏本体，当前正在执行 `SLIM-1B` 瘦身清理。按亮圳硬规矩**只许删和修，不新增门禁或审查层**，且不干预 `SLIM-1B`，因此绝不能再往 `tools/accept/` 增写新扫描器、新契约检查层或新流程看板。
  2. **Topic 18（个人无鼠标编辑器流畅度）与 Topic 22（纯纸质工程日志）不直接适用于多 AI 代理协作主体**：仓库大量编码由 Sonnet/DeepSeek/Haiku/Opus/Gemini 多工作树多会话接力完成，纸质笔记本和个人快捷键无法解决 AI 换班丢架构上下文的问题；对人类开发者（亮圳）可作个人习惯参考，但对 AI 协作应通过精简代码边界、消除文档自相矛盾来降噪，而非要求 AI 写长篇日记。
  3. **Topic 19 涉及的第三方托管、CI/CD 改造或云端基础设施调整需谨慎边界**：若需调整 `tools/cloud/`（腾讯云 `dnd-runner`）的云端跑测策略或托管工作流，牵涉费用、权限与研发流程变更，须列为**「产品拍板」**，不自行增设新基础设施。

---

## Chapter 4: Pragmatic Paranoia（务实的偏执）[PDF pp. 188–225]

### 1. 本章具体在讲什么

本章开篇即抛出一句残酷而解放人的公理——**Tip 36：你写不出完美的软件（You Can’t Write Perfect Software）** [PDF p. 188]。作者借防御性驾驶类比防御性编程：普通开发者防的是他人代码、非法输入与恶意攻击者，而务实程序员更进一步——**连自己也不信任**，因此会主动在系统内为自己的失误布防（引用 Woody Allen：“当所有人都真想害你时，偏执就是理智思考”）[PDF pp. 188–190]。

围绕“不信他人，也不信自己”，本章展开 5 个层层递进的工程防御专题（Topics 23–27）：

- **Topic 23: Design by Contract（按契约设计，DBC）[PDF pp. 191–202]**：借鉴人类社会契约和 Bertrand Meyer 为 Eiffel 提出的 DBC，用**前置条件、后置条件、类不变量（本质是状态不变量）**清晰界定调用方与被调方的权利义务；以 Clojure 契约与 Elixir 守卫子句展示语言级实现；辨析 DBC 与 TDD/单元测试的互补关系；分析为何普通 `assert` 只能部分模拟 DBC；明确“前置条件显式检查归调用方”（`sqrt` 案例）；说明 DBC 如何与“早崩”结合避免 `NaN` 延迟爆炸；提出高于易变业务政策的**语义不变量（Semantic Invariants）**（借记卡防重复扣款案例），并展望自主智能体的动态契约，附搅拌机契约设计与数列边界练习。
- **Topic 24: Dead Programs Tell No Lies（死程序不说谎）[PDF pp. 203–206]**：强调错误是宝贵信号而非可忽略的噪音，每个 `switch/case` 都要有 `default` 捕“不可能”；以“捕捞放生是钓鱼的事（Catch and Release Is for Fish）”痛批“捕获所有异常记日志再原样重抛”的冗余耦合反模式；提出**尽早崩溃（Crash Early）**与“宁崩勿毁（Crash, Don’t Trash）”，介绍 Erlang/Elixir 的 “Let it crash!” 与监督树（supervisor trees）哲学，同时务实说明在需释放资源/收尾事务的环境中如何体面尽快终止。
- **Topic 25: Assertive Programming（断言式编程）[PDF pp. 207–211]**：向程序员最危险的口头禅“这绝不可能发生（This can never happen…）”开火。阐述如何用断言验证绝不应出现的内部错误，严分**断言（防不可能的 bug）与正常错误处理（如校验用户输入）**；警示断言内带副作用引发的 **Heisenbug**（迭代器 `nextElement()` 反例）；重点批驳“生产环境关掉断言以提速”的错误观念，并以 Andy 前邻居靠生产期保留详尽断言做出稳如磐石的网络设备、最终数亿美元被收购的案例作证；附 6 道“看似不可能其实会发生”的现实核查题。
- **Topic 26: How to Balance Resources（如何平衡资源）[PDF pp. 212–221]**：针对内存、文件、事务、连接、线程、定时器等有限资源，提出**有始有终（Finish What You Start）**与**就近局部化（Act Locally）**原则。通过一段 Ruby 客户文件读写代码从“跨函数共享句柄泄漏 → 丑陋补丁 → 同函数传参开闭 → 代码块自动关闭”的四步演进，直观展示作用域管理威力；补充“跨时间的资源平衡”（日志轮转、临时调试文件与数据库过期清理）、嵌套资源分配的两条铁律（逆序释放防孤儿、同序申请防死锁）、RAII/作用域（Rust 示例）与 `try...finally` 的经典**异常反模式**（把分配放进 `try` 导致分配失败时误释放）；最后处理无法就近配对的动态聚合数据结构（建立三种销毁语义不变量之一 + 专用模块）以及用包装器在主循环核查资源平衡，附 C/C++ 与 Java 置 `NULL` 练习。
- **Topic 27: Don’t Outrun Your Headlights（不要跑过你的车灯）[PDF pp. 222–225]**：以雨夜山路跑车车速超过近光灯照射范围而冲下悬崖的故事切入（配 NHTSA 160 ft 照射距离 vs 40/70 mph 制动距离数据），引出软件开发同等受限的“可视距离”。提出**永远小步前进（Take Small Steps—Always）**与**拒绝算命（Avoid Fortune-Telling）**，把**反馈速率视为速度上限**；拆解四大“算命”陷阱（估数月工期、替遥远未来做扩展/维护设计、猜用户未来需求、猜未来技术）；提出用**可替换性（replaceable code）**替代超前预测，并结合 Taleb《黑天鹅》与当年 Motif vs OpenLook 桌面 GUI 战争（结果双双被 Web 淘汰）的史实警示认知盲区。

> **原文细节核查备注**：PDF p.215 重构后第一段非 block 版 Ruby 代码 `update_customer` 中，原文清单漏印了 `write_customer(file)` 一行（紧随其后的 `File.open(...) do |file|` 块版本中完整包含该行），在此如实注明。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **Tip 36：你写不出完美的软件；务实偏执连自己都不信** `[PDF pp. 188–190]`
   - 原话：*"You Can’t Write Perfect Software"* / *"They don’t trust themselves, either."* / Woody Allen：*"When everybody actually is out to get you, paranoia is just good thinking."*
   - 要点：接受不完美为公理，省下追逐虚幻完美的精力，把精力投入针对他人与自身失误的结构化防线。
2. **正确程序的定义与 DBC 三要素** `[PDF pp. 192–193, 225 注脚 30]`
   - 原话：*"What is a correct program? One that does no more and no less than it claims to do."*
   - 要点：Bertrand Meyer 提出的 DBC（源自 Dijkstra/Floyd/Hoare/Wirth 等早期工作）包含：① **前置条件（Preconditions）**——调用方责任，绝不应用于用户输入校验；② **后置条件（Postconditions）**——例程完成时的状态承诺，且隐含必须终止（无死循环）；③ **类/状态不变量（Class/State Invariants）**——从调用方视角始终为真（内部可短暂打破，退出必恢复；不可把参与字段暴露为无约束可写；函数式语言同样对状态适用）。违约即 bug。
3. **Tip 37：按契约设计——写“懒惰”代码** `[PDF pp. 195–196]`
   - 原话：*"Design with Contracts"* / *"be strict in what you will accept before you begin, and promise as little as possible in return."*
   - 要点：与第 2 章“害羞（shy）”代码呼应，契约强调“懒惰（lazy）”代码——严进少诺；接受一切且承诺全世界必然代码膨胀。即便语言无内建 DBC，先写清输入域、边界和承诺也能让你脱离“巧合编程”。
4. **DBC 与 TDD/测试互补，不可互相替代** `[PDF pp. 195–196]`
   - 要点：DBC 五大独特优势：① 无需 setup 或 mocking；② 覆盖全量成功/失败边界，而非单测只测个例；③ 贯穿设计、开发、部署、维护全周期，而非仅“测试时”；④ 校验内部不变量，而 TDD 偏黑盒测公开接口；⑤ 比处处重复防御校验更高效、更 DRY。提醒 TDD 容易诱人只盯“happy path”。
5. **普通断言只能部分模拟 DBC；前置条件显式校验归调用方** `[PDF pp. 197–198]`
   - 要点：断言缺四大能力——不沿 OOP 继承链自动传播、可能被全局关闭或忽略、无内建 `old` 旧值表达式、无法覆盖常规运行时与第三方库边界。前置条件由调用方负责满足（例如用户输入负数时，由调用控制台的业务方决定提示重输、报错还是返回虚数，绝非 `sqrt` 的职责）。
6. **语义不变量 vs 可变业务政策** `[PDF pp. 199–200]`
   - 要点：语义不变量是触及事物本质的“哲学契约”（如借记卡交换机铁律：**"Err in favor of the consumer."** 宁漏扣不重扣），必须简洁醒目、全队共识；切勿把随管理层朝令夕改的动态业务策略（policies/business rules）混作语义不变量。
7. **死程序不说谎；不要写“捕捞放生”式异常处理** `[PDF pp. 203–205]`
   - 原话：*"Catch and Release Is for Fish"* / *"A dead program normally does a lot less damage than a crippled one."*
   - 要点：所有 `switch/case` 必带 `default` 捕获不可能态；不要到处 `try/rescue` 每种异常打日志再原样 `raise`（既淹没主逻辑，又强耦合被调方异常清单）；无法恢复的致命错让异常自然向上传播。
8. **Tip 38：尽早崩溃（宁崩勿毁）** `[PDF pp. 205–206]`
   - 原话：*"Crash Early"* / *"Crash, Don’t Trash"* / Joe Armstrong：*"Defensive programming is a waste of time. Let it crash!"*
   - 要点：一旦“不可能”发生，程序已不可信，继续跑只会写坏核心数据或让洗衣机连续甩干 20 轮；像 Erlang/Elixir 那样交给监督树重启，或在需清理资源的环境中完成最小安全收尾后立即终止。
9. **Tip 39：用断言防范“不可能”，且生产环境保持开启** `[PDF pp. 207–210, 225 注脚 31–32]`
   - 原话：*"Use Assertions to Prevent the Impossible"*
   - 要点：只要脑海闪过“这绝不会发生”，就加断言。但**严禁用断言代替正常错误处理/用户输入校验**；**严禁在断言条件里写副作用**（会制造 Heisenbug）；**绝不能上线就全局关闭断言**（形同排练走过钢丝正式演出却撤掉安全网，Java 默认关闭需开 `-enableassertions`）。确有性能热点时，仅把那条昂贵检查设为可选，其余保留。
10. **Tip 40 & Tip 41：有始有终，就近管理资源** `[PDF pp. 212–216]`
    - 原话：*"Finish What You Start"* / *"Act Locally"* / *"When in doubt, it always pays to reduce scope."*
    - 要点：谁分配资源谁负责释放；优先用词法作用域/块结构自动回收；不仅管进程内瞬时资源，还要管“跨时间残留”（日志轮转、临时调试文件、数据库日志过期）。
11. **嵌套分配防孤儿防死锁；异常释放避反模式；不信自己要验平衡** `[PDF pp. 216–220]`
    - 要点：嵌套资源**逆序释放**、多处申请同一组资源**同序分配**；用 `try...finally` 时**资源分配必须在 `try` 之前**，防止分配失败却在 `finally` 释放空/未分配句柄；无法就近配对的动态聚合结构必须立明销毁语义不变量（递归释/只释顶层/非空拒释三选一）；用包装器在主循环顶部检查资源是否泄露。
12. **Tip 42：永远迈小步——把反馈速率当作速度上限** `[PDF pp. 222–224, 225 注脚 35]`
    - 原话：*"Take Small Steps—Always"* / *"Consider that the rate of feedback is your speed limit."*
    - 要点：就像近光灯仅照 160 英尺而 70 mph 需 464 英尺制动、且照不到弯道一样，软件开发的视线最多看清一两步（几小时到几天）。反馈指任何能**独立证实或证伪**行动的信号（REPL、单元测试、用户演示对话）。
13. **Tip 43：避免算命——用“可替换性”代替超前预测** `[PDF pp. 223–225, 225 注脚 36]`
    - 原话：*"Avoid Fortune-Telling"* / *"Much of the time, tomorrow looks a lot like today. But don’t count on it."*
    - 要点：别为数月工期、遥远未来的维护/扩展、未证实的用户需求或未来技术路线押注；只为看得见的范围设计，更远处靠把代码写得**容易扔掉替换（replaceable）**来应对黑天鹅（如 Motif vs OpenLook 双双死于 Web）。

---

### 3. 书里给的具体做法、步骤与案例

1. **DBC 语言实现与设计案例** `[PDF pp. 193–202]`
   - **Clojure 银行存款**（`accept-deposit`）：`:pre [(> amount 0.00) (account-open? account-id)]`，`:post [(contains? (account-transactions account-id) %)]`，违反立即抛 `AssertionError`；并可结合 Clojure specs。
   - **Elixir 守卫子句**（`Deposits.accept_deposit/2`）：用 `when (amount > 100000)` / `> 10000` / `> 0` 分派，传入 `<= 0` 直接 `FunctionClauseError`，调用层面直接阻断越界参数。
   - **`sqrt` 负参对比**：DBC/早崩在入口即报 `sqrt_arg_must_be_positive` + 调用栈，胜过 C/C++/Java 返回 `NaN` 延迟在别处炸裂。
   - **语义不变量实战**：借记卡交易交换机用 *"Err in favor of the consumer."* 统领所有复杂错误恢复设计，确保故障时宁可不记账也绝不双重扣款。
   - **练习 14–15**：为 0–10 档厨房搅拌机（非空才可启动、变速单次限 ±1 档）写 `getSpeed`/`setSpeed`/`isFull`/`fill`/`empty` 的前置/后置条件与不变量；计算 `0, 5, 10, ..., 100` 项数（21 项，训练防差一边界思维）。

2. **早崩与异常传播正反例** `[PDF pp. 204–206]`
   - **反例（Catch and Release）**：用 `try...rescue` 逐一捕获 `InvalidScore`、`BoardServerDown`、`StaleTransaction`，各打一条日志再 `raise`。
   - **正例**：直接调用 `add_score_to_board(score)`，让异常沿调用链自然冒泡，减少视觉噪音与异常清单耦合。
   - **Erlang/Elixir 模式**：把失败当常态，由多层 supervisor trees 隔离、清理并重启故障进程。

3. **断言式编程正反例与生产实战** `[PDF pp. 208–211]`
   - **正例**：`assert result != null && result.size() > 0 : "Empty result from XYZ"`；算法结果自检 `books = my_sort(find("scifi")); assert(is_sorted?(books))`（若属性能瓶颈则仅此项可选）。
   - **两大反例**：① 读控制台输入后 `assert((ch == 'Y') || (ch == 'N'))`（误用断言校验用户输入）；② `assert(iter.nextElement() != null)` 后紧跟 `Object obj = iter.nextElement()`（副作用导致跳过一半元素，应先赋值再断言或改用高阶集合迭代）。
   - **生产保留断言大获全胜案**：Andy 前邻居的网络设备创业公司在生产版本保留含详尽诊断上下文且带友好 UI 汇报的断言，凭借一线真实故障数据消灭隐蔽 bug，以极高稳定性获数亿美元收购。
   - **练习 16（6 个“不可能却真实存在”的边界）**：少于 28 天的月（如历史历法切换/非公历）、系统调用无法访问当前目录（目录已被删或权限被撤）、C++ `a=2; b=3` 但 `a+b != 5`（运算符重载/并发改写/宏）、内角和≠180° 的三角形（非欧/球面几何）、非 60 秒的分钟（闰秒 61 秒）、`(a + 1) <= a`（整数溢出或大浮点精度吞并）。

4. **资源平衡四步重构、RAII 与异常模板** `[PDF pp. 212–221]`
   - **Ruby 文件操作四步演进**：① `read_customer` 开文件、`write_customer` 关文件（经 `@customer_file` 隐式耦合）→ ② 需求加 `if (transaction_amount >= 0.00)` 后上线数小时耗尽文件句柄 → ③ 坏补丁在 `else` 里关文件导致三函数纠缠 → ④ 重构为 `update_customer` 内部开闭并传参，再升级为 Ruby 块 `File.open(...) do |file| ... end` 自动收尾。
   - **Rust 作用域自动释放示例**：`{ let mut accounts = File::open("mydata.txt")?; ... }` 出块即关文件。
   - **`try...finally` 正确写法 vs 反模式**：
     - 反模式：`begin; thing = allocate_resource(); process(thing); finally; deallocate(thing); end`（分配失败也会执行 `deallocate`）。
     - 正例：`thing = allocate_resource(); begin; process(thing); finally; deallocate(thing); end`。
   - **动态聚合结构三选一契约**：① 顶层递归销毁子结构；② 只毁顶层、孤立子结构；③ 含子结构时拒绝销毁顶层；C 等过程式语言为每个主要结构建专用模块，统一提供分配/释放/打印/序列化/遍历钩子。
   - **平衡验证做法**：用资源包装器计数并在主循环顶部校验资源水位无增长，辅以底层内存泄漏检测工具；练习 17–18 分别指向 C/C++ 防悬垂指针与 Java 尽早释放引用助 GC。

5. **小步快反与黑天鹅反例** `[PDF pp. 222–225]`
   - **NHTSA 车灯定量对比**：近光灯照距 ~160 ft，40 mph 制动需 189 ft，70 mph 需 464 ft——用物理数据说明“自以为安全其实早已失控”。
   - **三类独立反馈渠道**：REPL 探 API/算法、单元测试验改码、用户演示与对话验功能可用性。
   - **黑天鹅历史案例**：20 年前业界激烈押注 Motif 还是 OpenLook 赢下桌面 GUI 战争，结果浏览器 Web 掀翻棋盘，两个选项全部过时。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“不要跑过车灯 + 拒绝算命”直击最大结构性痛点（Topic 27）**：《无限原野》前期写了 35 卷 5.4 万行《统一底层设计》与 64 个规则模块，但 `world/actions/core.json` 一度仅 2 个可执行动作，大量 0 调用孤岛与 `E-ACT-WRITER-NOT-READY` 桩堆积，正是典型的“在无真实游玩反馈前为遥远未来（全规模百万人口、全部横向系统）做超前算命”。应立刻把**反馈速率当作速度上限**：按白石镇+5 村当前可玩切片迈小步，让本地秒级运行 + 真实游玩验证（而非 50–90 分钟云上全量跑）决定下一步；看不清的未来靠模块**可替换性**而非厚设计卷来兜底。
  2. **严格区分“语义不变量”与“可变世界规则”（Topic 23）**：《无限原野》真正的语义不变量极少且不可妥协——**引擎是唯一真相、双分录钱物守恒（`economy/ledger.mjs`）、因果有来源事件、确定性重放（`det-math.mjs` + `save.mjs` 逐字节 `saveDigest` 一致）、未成年 NPC 不入亲密情节**；而具体动作、物价、食饮配方、作息参数都属于动态业务规则，应全部沉淀到 `world/` 数据表而非写进特例分支，与亮圳“不准硬编码”红线高度一致。
  3. **契约清晰化与早崩不带病运行（Topic 23 & 24）**：例如 `world/` 中 60+ 种食饮缺 `material` 却在启动与加载阶段（`server-plugin/rules/load/registry.mjs`）未被拦下，一路带病跑到模拟第 6 天导致全城渴死，这就是典型的延迟爆发（如同 `sqrt` 静默返 `NaN`）。应在加载/原语入口执行“懒惰代码”前置契约——数据缺必填本体字段或内部状态越界立即报错中止，不再默许残缺对象流转；同时清理规则层里无意义的捕获-记日志-重抛（Catch and Release）样板和长期烂尾的 `E-ACT-WRITER-NOT-READY` 桩。
  4. **分清“玩家合法边界（世界内原因）”与“引擎内部不可能（断言）”（Topic 25）**：玩家试图做世界规则不允许的事属于正常输入，**绝不能用断言崩溃**，必须按产品北极星返回世界内原因；而内部账本不平、确定性数学出现 `NaN`、句柄表损坏则属于“绝不该发生的 bug”，应在运行期保留轻量且**零副作用**的断言（确保不污染确定性随机源与 `saveDigest`）。
  5. **事务、缓存与跨时间产物的资源平衡（Topic 26）**：审视 `server-plugin/kernel/transaction.mjs`、`memo.mjs`、`scheduler.mjs` 及存档读写路径，落实“谁开启谁收尾”与“分配在 `try` 之外、`finally` 做清理/回滚”，防止异常路径残留半写状态破坏确定性；同时“跨时间平衡”本地调试日志、冗余测试产物与臃肿的历史治理脚本（配合 `SLIM-1B` 的瘦身方向）。

- **可复用**
  1. **加载期与内核原语的最小前置/后置契约模式（Topic 23）**：直接在既有 `server-plugin/rules/load/registry.mjs`、`server-plugin/kernel/transaction.mjs`、`economy/ledger.mjs` 等公共原语上收紧前置条件与状态不变量（而非为单个动作打补丁），一次覆盖一整类数据缺陷与状态损坏，减少各规则模块重复防御校验。
  2. **Topic 26 异常安全模板**：直接套用到事务提交/回滚、文件/存档流操作及 E2E 测试环境启停（`tools/host/serve.mjs`、`tests/e2e/vertical-slice-smoke.test.mjs`），排查并修掉“把资源创建放进 `try` 导致 `finally` 误清理”的隐患。
  3. **Topic 27 小步任务验收尺子**：把单张修复/开发任务压缩到“几小时至一两天内，能被本地快跑单测 + 竖向切片烟测 + 真实游玩直接证实或证伪”的颗粒度，取代横跨多卷设计的大步推进。

- **不适用/需警惕及理由**
  1. **严禁把 DBC / 断言 / 语义不变量演化为新的静态门禁或审查层**：本章所讲契约与断言全部是运行在业务/内核代码内部、无额外审批成本的工程防线。切忌以此为借口在 `tools/accept/`、`docs/审查/` 里再添新的契约扫描器、检测类或新裁定（严格遵守亮圳红线：**只许删和修，不新增门禁或审查层**，且不干预 `SLIM-1B`）。
  2. **严禁在高频模拟热路径滥用重型断言**：Topic 25 明确提示排序校验这类遍历级断言若成性能瓶颈须设为可选。本项目 754 人推进曾耗 10.5s/天、远期目标为九省 31 郡百万级人口，在 `sim-tiers.mjs`、`body/` 等高频 tick 路径中绝不可逐实体叠加 $O(n)$ 级重复断言，仅保留 $O(1)$ 关键不变量；若涉及全规模性能与模拟保真度的降级边界，须标明**「产品拍板」**。
  3. **“Let it crash” 不能简单等同于让游玩会话粗暴崩溃或损毁存档**：在 `server-plugin/index.mjs` 与 `tools/host/serve.mjs` 中，内部致命违约必须立刻中止并回滚本次事务以保存档干净，但前端（`client/`）对玩家的故障呈现及是否自动回退到上一安全快照属于体验策略，须标明**「产品拍板」**。
  4. **警惕 Topic 23 末尾“自主智能体动态协商契约”的误用**：在《无限原野》架构中，LLM 只能作为可选的理解层与叙述层（提议动作、结算后叙述），**绝不允许 LLM 作为自主智能体绕过规则引擎动态改写或协商世界状态契约**，必须死守“规则引擎是唯一真相”的产品北极星。

---

<!-- unit:u03 pages:226-323 -->

## 5. Bend, or Break [Part 1, PDF pp.226-277]

### 1. 本章具体在讲什么

Chapter 5 *Bend, or Break*（“能屈，否则必折”）承接 Topic 11（Reversibility，可逆性），回答一个核心工程问题：**在现实变化近乎狂热的时代，如何写出能够随需求弯曲而不至于折断的代码（即如何做出可逆设计决策）** `[PDF pp.226-227]`。本段（Part 1）包含全章导言、三个完整主题及第四个主题的前半段：

1. **章导言（`[PDF pp.226-227]`）**：预告全章五大工具——解耦（Topic 28）、应对现实世界事件（Topic 29）、变换式编程（Topic 30）、规避继承税（Topic 31）与外部配置（Topic 32）。
2. **Topic 28: Decoupling（解耦，`[PDF pp.228-238]`）**：指出耦合是变更的敌人，借刚性桁架与柔性链条之别说明软件必须柔性；随后剖析三类主要耦合来源中的前两类——**火车失事式方法链（Train Wrecks）**与**全局化（Globalization，含单例与可变外部资源）**，给出“告知而非询问（TDA）”“不要链式调用（单点规则及稳定标准库例外）”“避免全局数据 / 必须全局就用 API 封装”等实践准则，并回顾与修正了第 1 版介绍的迪米特法则（LoD），最后引出继承耦合。
3. **Topic 29: Juggling the Real World（应对现实世界，`[PDF pp.239-254]`）**：围绕**事件（Event）**概念（代表信息的可用性），系统对比了四种编写响应式、低耦合应用的递进策略：
   - **有限状态机（FSM）**：纯数据表驱动 + 动作触发，简单高效且可持久化用于跨时工作流；
   - **观察者模式（Observer）**：简单到不该引库，但存在注册耦合与同步内联回调瓶颈；
   - **发布/订阅（PubSub）**：以具名通道解耦并支持异步，却降低了系统因果可见性，且难以组合多时间点事件；
   - **响应式编程与事件流（Reactive Programming & Streams）**：把事件流视作异步数据集合，用 RxJS 演示 `zip` 与并行 `mergeMap` HTTP 请求，统一同步与异步编程模型。
4. **Topic 30: Transforming Programming（变换式编程，`[PDF pp.255-271]`）**：主张跳出“类/对象/数据结构”的思维惯性，回归“程序即输入到输出的数据变换”本质。从 Unix 管道入手，用自顶向下的方式拆解异位词查询（Anagram）程序并用 Elixir `|>` 管道实现；说明没有管道符的语言如何实践；抨击 OO 囤积状态互相修改的反射弧，提倡让数据像河流一样流动；最后重点解决真实世界的**管道错误处理**（包装类型 `{:ok, value} | {:error, reason}` + 变换内部模式匹配转发 vs 管道级 `and_then` 绑定短路）。
5. **Topic 31: Inheritance Tax（继承税，Part 1 部分，`[PDF pp.272-277]`）**：开门见山叫停 OO 继承，追溯继承在 Simula 67（prefix classes 组合类型）与 Smalltalk-72（Alan Kay 为“差异化编程”做的实验）的起源；逐一拆解“为少打字复用代码”与“为建类型分类树”两种继承的严重耦合与多重继承死胡同；提出三大替代方案（接口/协议、委派、混入/特征），并在 Part 1 末尾展开了第一项 **Interfaces and Protocols** 的声明方式。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 章导言 & Topic 28: Decoupling
- **柔性优先于刚性** `[PDF pp.228-229]`：建桥建塔要刚性（`links-01.png`），写需要演化的软件要相反——追求柔性（`links-02.png`），让单个环节变化时其余部分自然顺应。引用 John Muir 名言：*"When we try to pick out anything by itself, we find it hitched to everything else in the Universe."* `[PDF p.228]`。
- **耦合具有传递性（Transitive）** `[PDF p.229]`：若 A 耦合于 B、C，B 耦合于 M、N，C 耦合于 X、Y，则 A 实际耦合于全部 6 者。
- **Tip 44** `[PDF p.229]`：*"Decoupled Code Is Easier to Change"*（解耦的代码更易于修改）。
- **耦合的四大红旗症状** `[PDF p.230]`：
  1. 无关模块或库之间存在古怪依赖；
  2. 对单模块的“简单”改动波及无关模块或弄坏别处；
  3. 开发者因说不清影响范围而不敢改代码；
  4. 每次开会必须全员参加，因为没人知道改动会影响谁。
- **Tip 45** `[PDF p.231]`：*"Tell, Don't Ask"*（告知，不要询问 / TDA）——不要读取对象内部状态做完判断再去改它，那会彻底摧毁封装并把实现细节散布到整个代码库。但作者强调 **TDA 不是自然法则，只是识别问题的模式** `[PDF p.233]`，对应用顶层核心概念（如 `customer` 与 `order`）适度暴露是务实决策，不必教条式全包进 `customer`。
- **对迪米特法则（Law of Demeter, LoD）的 20 年反思** `[PDF pp.233-234, p.288 脚注 37]`：Ian Holland 1980 年代末提出 LoD（方法仅可调同类其他实例方法、参数、自己创建的对象、全局变量）；作者在 20 周年版中**不再认可“全局变量”条款**，且认为逐条核对 LoD 像读法律文书（脚注 `[37]` 调侃它实为 *"The Jolly Good Idea of Demeter"*），改用更直白的 **Tip 46** 替代。
- **Tip 46** `[PDF p.234]`：*"Don't Chain Method Calls"*（不要链式调用方法）——访问某物时尽量不超过一个 `.`；把长链拆成多个中间变量本质同样糟糕。**唯一重大例外** `[PDF pp.234-235]`：被链式调用的对象**极不可能变化**（如语言内置标准库）；应用自有代码与第三方库均应视为易变。
- **方法链 vs 数据变换管道** `[PDF p.235]`：管道虽引入上下游数据格式耦合，但不依赖隐藏的对象内部实现细节，远比火车失事更易变更。
- **Tip 47** `[PDF p.236]`：*"Avoid Global Data"*（避免全局数据）——每份全局数据都相当于悄悄给系统所有方法多加一个隐式参数，破坏可拆解性（作者指出：代码复用本身不必作为写码首要目标，但**让代码具备可复用性的思考习惯**会迫使你写出干净接口与解耦），并拖累单元测试被迫搭建庞大全局环境。
- **单例与外部可变资源都是全局数据** `[PDF pp.236-237]`：把全局变量放进导出字段的单例只是名字更长的全局数据（*"Try again, Skippy."*）；用方法封装单例稍好但仍全局唯一；数据库、文件系统、外部 API 等**一切可变外部资源**同理皆属全局数据。
- **Tip 48** `[PDF p.237]`：*"If It's Important Enough to Be Global, Wrap It in an API"*（如果重要到必须全局共享，就把它封装在 API 背后）。
- **保持代码“害羞”（Shy Code）** `[PDF p.237]`：代码只与自己直接知晓的东西打交道，才能避免“一个月后才在生产环境爆雷的次生故障”。（脚注 `[38]` 指向作者 2003 年文章 *The Art of Enbugging* `[PDF pp.238, 288]`。）

#### Topic 29: Juggling the Real World
- **事件定义** `[PDF p.239]`：*"An event represents the availability of information."*（事件代表信息的可用性），可来自外部交互/推送，也可来自内部计算完成或遍历取元素。卷首引用 JFK：*"Things don't just happen; they are made to happen."*
- **FSM 被严重低估** `[PDF pp.240, 246]`：破除“难、仅限硬件、需重型库”三大偏见；纯数据表 + 几行循环即可理清大量复杂逻辑；把状态存入外部存储即可驱动长周期工作流（如用户注册）。
- **Observer 模式的两难与反过度引库** `[PDF p.247]`：实现极简（数组存回调+遍历），是**不该用第三方库**的典型例子；但存在注册耦合，且同步内联调用容易成为性能瓶颈。
- **PubSub 的得失** `[PDF pp.247-248]`：通过具名通道抽象提升解耦、支持异步与运行时热插拔，且**建议直接用成熟库/云服务而非自研**；代价是**系统行为难以一眼看清**（看发布者不知谁在订阅），且仅是消息传递，不直接处理跨时间事件组合。
- **事件流是异步集合（Streams of Events Are Asynchronous Collections）** `[PDF pp.249, 252-253]`：流让我们把事件当作不断增长的数据集合，统一过滤/映射/合并，将静态集合与动态异步事件流纳入同一套 API，不再手动管理时间。

#### Topic 30: Transforming Programming
- **程序本质论** `[PDF p.255]`：引用 Deming：*"If you can't describe what you are doing as a process, you don't know what you're doing."* 所有程序都在把输入变换为输出，盯死类与框架反而丢了本质。
- **Tip 49** `[PDF p.258]`：*"Programming Is About Code, But Programs Are About Data"*（编程关乎代码，但程序关乎数据）。
- **管道符 `|>` 是思维变革而非语法糖** `[PDF p.261, p.288 脚注 41]`：每看到 `|>` 就能看见数据在变换间流动（脚注 `[41]` 溯源 `|>` 始于 1994 年 Isobelle/ML 讨论，原文拼作 `Isobelle/ML`）；即使语言无管道符，也可用一连串中间常量赋值贯彻变换思维 `[PDF p.263]`。
- **Tip 50** `[PDF p.265]`：*"Don't Hoard State; Pass It Around"*（不要囤积状态，让它流动起来）——摒弃 OO 将数据藏在各处小水洼里互相发号施令改状态的反射弧，把数据视作奔流的大河，让数据与功能平起平坐（`code → data → code → data…`）。
- **管道错误处理的统一范式** `[PDF pp.265-270]`：绝不在变换间传裸值，而是用带有效标记的容器（`Maybe`/`Option`/`{:ok, v} | {:error, r}`）；相比在每个变换里重复写错误转发分支（脚注 `[42]` 补注：技术上后续函数仍被调用了只是未执行业务体），把短路逻辑提炼到管道级 `and_then`（bind 函数）能让业务变换函数彻底保持纯粹（脚注 `[43]` 提及 Elixir 宏如 `Monad` 库及 `with` 语法会削弱管道感的权衡）。

#### Topic 31: Inheritance Tax（Part 1 部分）
- **开篇警告与 Joe Armstrong 名言** `[PDF p.272]`：*"You wanted a banana but what you got was a gorilla holding the banana and the entire jungle."*（你只要一根香蕉，得到的却是攥着香蕉的大猩猩和整片丛林。）如果你在 OO 语言里用继承——停下！
- **继承的两种历史源头与现代误用** `[PDF pp.272-274, p.288 脚注 44]`：Simula 67 的 prefix classes 演变为 C++/Java 的“组合类型派”；Smalltalk-72 中 Alan Kay 纯粹出于好玩做的“差异化编程（this is like that except）”实验（脚注 `[44]`）演变为 Ruby/JS 的“共享行为派”。当代开发者用继承无非因为“懒得打字”或“沉迷类型分类”，两者皆坑。
- **代码复用型继承的双向耦合** `[PDF pp.274-275]`：不仅子类耦合于全部祖先，**调用子类的顶层代码也耦合于祖先 API**；父类改内部实例变量名甚至会**静默破坏**子类。
- **类型树型继承的脆弱与多重继承死胡同** `[PDF pp.275-276]`：“维多利亚时代绅士科学家”式的类层级树很快膨胀成糊满整面墙的怪物；真实领域对象常同时属于多个维度（车同时是 `Vehicle`/`Asset`/`InsuredItem`/`LoanCollateral`），而多数现代语言因 C++ 1990 年代的消歧噩梦不支持多重继承，导致继承根本无法准确建模。
- **Tip 51** `[PDF p.276]`：*"Don't Pay Inheritance Tax"*（不要缴纳继承税）。
- **原文排版勘误注明** `[PDF p.277]`：Java 代码示例中 `public interface Locatable()` 多了一对空括号，属原书印刷小错。

---

### 3. 书里给的具体做法、步骤与案例

1. **火车失事三步重构法（Topic 28，`[PDF pp.230-233]`）**：
   - 起点：`totals = customer.orders.find(order_id).getTotals(); totals.grandTotal -= discount; totals.discount = discount;`（穿越 5 层，新增“折扣上限 40%”规则时无法兜底）。
   - 步骤 1：把打折职责收归 `totals` → `customer.orders.find(order_id).getTotals().applyDiscount(discount)`。
   - 步骤 2：不向 `customer` 索要订单集合，直接让 `customer` 查找 → `customer.findOrder(order_id).getTotals().applyDiscount(discount)`。
   - 步骤 3：隐藏 `order` 内部用独立 `totals` 对象的细节 → `customer.findOrder(order_id).applyDiscount(discount)`，并在此适可而止。
2. **FSM 数据表驱动实现（Topic 29，`[PDF pp.241-245]`）**：
   - **纯 FSM 案例（Websocket 多段消息解析，`event/simple_fsm.rb`）**：用嵌套哈希 `TRANSITIONS = { initial: {header: :reading}, reading: {data: :reading, trailer: :done} }` 表达状态图，循环体核心仅一行 `state = TRANSITIONS[state][msg.msg_type] || :error`。
   - **带动作 FSM 案例（源码字符串提取，支持 `\"` 转义，`event/strings_fsm.rb`）**：定义 `look_for_string`、`in_string`、`copy_next_char` 三态及 `:default` 兜底转移，表项为 `[新状态, 动作名]`，循环中解包 `state, action` 再按动作名分派（`:ignore` / `:start_new_string` / `:add_current_to_string` / `:finish_current_string`）；进阶可用匿名函数/函数指针或封装类（Exercise 19）。
3. **Observer 与 RxJS 事件流案例（Topic 29，`[PDF pp.246-254]`）**：
   - **Observer**：`event/observer.rb` 的 `Terminator` 模块（`CALLBACKS` 数组 + `register` + `exit` 遍历触发；脚注 `[39]` 注明 Ruby 自带 `at_exit`）。
   - **RxJS 流 1（`event/rx0/index.js`）**：把静态数组流 `Observable.of("ant",...,"elk")` 与定时流 `Observable.interval(500)` 用 `Observable.zip` 拉链组合，每 500ms 吐出一项（配合浏览器 `logger.js`，脚注 `[40]`）。
   - **RxJS 流 2（`event/rx1/index.js`）**：`Observable.of(3, 2, 1)` 经 `pipe(mergeMap(user => ajax.getJSON(...)))` 并行请求 `reqres.in`，返回时间依次为 id=2（82ms）及另两项（+50ms、+51ms），演示并行流收集及无缝替换为动态登录事件流的能力。
   - **场景选型练习（Exercise 20）**：5 分钟内 3 次网卡断线报警（流+时间窗过滤）、日落后楼梯上下先后感应开灯（FSM/流组合）、订单完成通知多套报表系统（PubSub）、车贷并行调 3 后端等待汇合（并行流/zip）。
4. **自顶向下变换拆解与两种管道错误处理（Topic 30，`[PDF pp.255-271]`）**：
   - **Unix 管道案例**：`find . -type f | xargs wc -l | sort -n | tail -6 | head -5`（发现 `wc` 末尾 `total` 行后只加一节 `head -5` 过滤）。
   - **Elixir 异位词（Anagram）案例（`anagrams.ex`）**：顶层 4 步（生成≥3字母子集 → 转排序字母签名 → 查词典去 `nil` 拍平 → 排序并按长度分组）；子步骤继续拆成 4 步微变换，最终主函数缩为 4 行清晰的 `|>` 流水线。
   - **语言无管道符写法**：3 行分步常量赋值（`const content = ...; const lines = ...; const result = ...`），并在 Exercise 23 引导读者对比其与 OO 方法链 `content_of(...).find_matching_lines(...).truncate_lines()` 的差异。
   - **错误处理方案 A（变换内部处理，`grep.ex`）**：统一返回 `{:ok, result}` / `{:error, reason}`，每个变换用模式匹配多写一条 `defp fn(error, ...), do: error` 透传错误。
   - **错误处理方案 B（管道级短路，`grep1.ex`）**：定义 bind 函数 `and_then({:ok, value}, func)` / `and_then(anything_else, _func)`，主管道写成 `File.read(file_name) |> and_then(&find_matching_lines(&1, pattern)) |> and_then(&truncate_lines(&1))`，业务函数完全摆脱错误分支污染。
5. **继承反例与接口替代（Topic 31 Part 1，`[PDF pp.274-277]`）**：
   - 反例：Ruby `Car < Vehicle`，`Vehicle` 将 `move_at` 改为 `set_velocity`、`@speed` 改为 `@velocity`，同时打崩调用 `Car` 的外部代码和 `Car#info` 内部逻辑。
   - 替代方案 1（Java 接口）：`Car implements Drivable, Locatable`，只约契约方法不绑定实现状态。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **用 TDA 与“害羞代码”收敛规则层与测试层的脆性耦合（Topic 28）**：当前《无限原野》拥有 64 个规则模块与 700+ 测试文件，但近 35 次合并有 17 次被迫改旧验收测试，正是“测试或外层代码穿透模块内部结构、强耦合实现细节”的典型症状。修复时应让调用方与规则模块遵循 TDA——通过 `server-plugin/kernel/` 原语及领域公开接口交互，不再跨多层读写内部数据结构，外部可变资源（存档 `save.mjs`、可选 LLM 端点）一律收口在薄 API 背后。
  - **用纯数据表 FSM 处理长周期多阶段玩法（Topic 29）**：《无限原野》的动作引导（如 `act_choose_origin`）、角色生命周期（`rules/lifecycle/`）、长途旅行状态（`rules/travel/`）和 NPC 日常作息切换，完全可借鉴“转移表放 `world/rules/` 数据表 + 极简通用解释器”的模式；当前状态天然落在引擎状态中随 `save.mjs` 落盘，既满足**不准硬编码红线**，又保证确定性重放。
  - **以变换式管道重构 `act` 结算与世界生成链路（Topic 30）**：`server-plugin/index.mjs` 的 `act` 与 `rules/gen/`（`materialize.mjs`/`residents.mjs`/`worldgen-writeback.mjs`）本质上都是 `输入状态+意图 → 校验 → 结算变换 → 账本与因果事件 → 供叙述层渲染的新状态` 的数据流水线。采用 `{ok, value} | {error, worldReason}` + 管道级 `and_then` 短路，可以把“做不到时给世界内原因，不说不支持”（北极星原则 1）自然贯穿整条动作管线，彻底消除 `E-ACT-WRITER-NOT-READY` 之类的半吊子桩和隐式状态囤积。
  - **坚持维度组合而非 OO 生物分类继承树（Topic 31 前段）**：修仙世界中的人物、精怪、建筑、器具天然具有跨维度能力（如某物既是食物、又是商品、又可作为修炼材料），契合 `world/ontology/dimensions/*.json` 与 `kernel/dimensions.mjs` 的组合路线，绝不能走类继承树老路。
- **可复用**：
  - **数据表驱动的通用 FSM 驱动器**：十几行纯 JS 代码读取 `world/` 中的状态转移表（含 `:default` 与动作标识），可直接在 `rules/lifecycle/`、`rules/travel/`、`rules/act/` 中复用。
  - **轻量 `{ok, value} | {error, reason}` + `and_then` 组合子**：无需引库、不增 `kernel/` 文件数，可直接复用于 `rules/act/` 动作执行管线和 `rules/load/rx-compile.mjs` 数据加载编译管线，统一错误透传与世界内拒因生成。
  - **按“能力接口（维度存在性）”分派规则**：类似 `Locatable`/`Drivable`，所有 60+ 种食饮只要补齐 `world/` 中的 `material`/营养维度数据，即可被 `rules/body/body.mjs` 统一消费，修复“第 6 天全城渴死”而不写任何单品硬编码分支。
- **不适用/需警惕及理由**：
  - **核心规则引擎禁止引入 RxJS 异步流与外部 PubSub 中间件（Topic 29）**：《无限原野》要求**确定性重放（`saveDigest` 逐字节一致）**且离线完整可玩；RxJS 异步 `mergeMap` 与异步 PubSub 会引入非确定性回调次序与因果隐蔽化。响应式流仅可考虑用于外围 `client/` UI 交互或可选的异步 LLM 叙述层，绝不得进入 `kernel/` 与 `rules/` 结算核心。
  - **严禁借“反耦合”之名新增静态门禁或审查规则（红线约束）**：按亮圳 2026-11-29 硬规矩，**只许删和修，不新增门禁或审查层**。不要在 `tools/accept/` 中新增“方法链点号计数扫描器”或“TDA 检查器”，而是在瘦身与补齐可玩竖切片时直接删孤岛、修紧耦合代码。
  - **勿强行追求语言不支持的管道语法框架**：ES Module JS 尚无内置 `|>`，应直接采用书里边栏 `Language X Doesn't Have Pipelines` 推荐的清晰分步常量赋值，避免增加 `kernel/` 文件（严守 ≤15 文件硬上限）。

---

## 5. Bend, or Break [Part 2, PDF pp.278-288]

### 1. 本章具体在讲什么

本段（Part 2）承接 Part 1，完成 **Topic 31（Inheritance Tax）** 剩余内容，完整展开 **Topic 32（Configuration）**，并附全章脚注 `[37]`–`[45]`：

1. **Topic 31: Inheritance Tax（续，`[PDF pp.278-283]`）**：
   - 收尾 **Interfaces and Protocols**：展示将接口作为类型放进集合实现“无继承多态”；
   - 展开替代方案二 **Delegation（委派）**：揭示继承持久化/UI 基类会导致接口失控，用 `Account` 委派 `Persister` 夺回接口控制权，并进一步将业务对象 `Account` 与持久化包装 `AccountRecord` 彻底解耦，同时坦承会增加样板代码；
   - 展开替代方案三 **Mixins, Traits, Categories, Protocol Extensions（混入/特征等）**：将其定义为语言无关的“无需继承即可合并功能”的机制，演示用 `CommonFinders` 消除委派样板，以及用 `AccountValidations` + 语境专属校验 mixin 取代在业务类里塞一堆 flag 开关；
   - 总结：继承极少是正确答案，应按“共享类型 / 添加功能 / 共享方法”三种意图分别选用接口、委派或混入。
2. **Topic 32: Configuration（配置，`[PDF pp.284-287]`）**：
   - 主张将上线后可能变化的值、以及随运行环境/客户变化的参数移出代码；列举 7 类典型外部配置项；
   - 对比 **静态配置（Static Configuration）**（YAML/JSON 扁平文件或数据库表，强调必须用薄 API 包裹而非裸全局结构）与 **配置即服务（Configuration-as-a-Service）**（多应用共享、权限控制、专用 UI、**动态热更新无需重启**）；
   - 以灭绝的毛里求斯渡渡鸟警示不要写无法适应变化的“Dodo-Code”；
   - **极关键的边栏警示 `Don't Overdo It`**（`[PDF p.287]`）：补正第 1 版被读者走极端的问题——严禁把一切都做成配置（举出 4 万个配置变量的灾难客户），也严禁出于懒惰把尚未想清楚的产品决策推给配置开关。
3. **Chapter 5 Footnotes `[37]`–`[45]`（`[PDF p.288]`）**：集中收录本章全部 9 条脚注（已与 Part 1/Part 2 对应正文核对）。

---

### 2. 核心观点、原则与原话要点（附页码）

#### Topic 31: Inheritance Tax（续）
- **Tip 52** `[PDF p.278]`：*"Prefer Interfaces to Express Polymorphism"*（优先用接口来表达多态）——接口和协议让我们在不引入继承耦合的前提下获得多态（如 `List<Locatable>` 同装 `Car` 与 `Phone`）。
- **继承导致接口失控** `[PDF pp.278-279]`：父类有 20 个方法，子类只想用 2 个，其余 18 个仍赤裸暴露给调用方，绕过你精心设计的领域 API（持久化/UI 框架强迫继承基类是重灾区）。
- **Tip 53** `[PDF p.279]`：*"Delegate to Services: Has-A Trumps Is-A"*（委派给服务：“拥有”胜过“属于”）——通过持有服务对象，彻底掌控对外暴露的 API，摆脱框架约束，甚至把持久化职责彻底拆出业务类。
- **原文笔误注明** `[PDF p.279]`：委派示例中原文写 *"that decoupling is now broken"*，结合上下文语义实为笔误（应为 *that **coupling** is now broken*，“那种耦合已被打破”）；另外 `[PDF p.278]` Java 示例 `if (item.locationIsValid() {` 漏写了一个右括号及结尾花括号。
- **Mixin 的本质与语境分层校验** `[PDF pp.280-282]`：不论语言叫 mixin、trait、category 还是 protocol extension，核心能力都是“不靠继承把新旧功能合并”（甚至无需修改原类源码）。反面教材是把所有层级的校验全塞进业务/持久化类并用 flag 开关控制；正面做法是用 mixin 拼装出语境专用类（如 `AccountForCustomer` 与 `AccountForAdmin`），靠类型自动保证正确校验生效。
- **Tip 54** `[PDF p.282]`：*"Use Mixins to Share Functionality"*（用混入来共享功能）。
- **按意图选替代方案** `[PDF pp.282-283]`：共享类型信息 → Interfaces/Protocols；添加能力并隔离外部服务 → Delegation；共享方法减少样板 → Mixins/Traits。*"And try not to drag the whole jungle along for the ride."*

#### Topic 32: Configuration
- **Tip 55** `[PDF p.284]`：*"Parameterize Your App Using External Configuration"*（用外部配置参数化你的应用）——把上线后或跨环境/跨客户会变化的值移出主代码，代码少改就能少引入 bug。
- **不要把加载后的静态配置暴露为裸全局对象** `[PDF p.285]`：应将其封装在薄 API 背后，使业务代码与配置存储表示形式解耦。
- **动态配置优于停机重启** `[PDF pp.285-286]`：在高可用时代，为了改一个参数而停服重启已严重过时；配置即服务支持认证鉴权、全局变更、专用 UI、以及组件订阅变更通知实现运行时动态更新，无需重新构建代码。
- **别写渡渡鸟代码（Don't Write Dodo-Code）** `[PDF pp.286-287, p.288 脚注 45]`：不能适应环境变化的物种会灭绝（毛里求斯渡渡鸟是人类有记载亲手灭绝的首个物种；脚注 `[45]` 补注殖民者用棍棒敲死它们取乐也是推手）。
- **边栏红线警告：`Don't Overdo It`（切勿矫枉过正）** `[PDF p.287]`：
  1. **反对过度配置化**：某早期客户把每个字段都做成可配置，结果哪怕改个小东西都要花几周同步开发后台保存和编辑代码，最终堆积出 **40,000 个配置变量**，沦为编程噩梦。
  2. **反对用配置逃避产品决策**：*"Don't push decisions to configuration out of laziness."* 若团队对某功能该怎么做或是否该交给用户选存在真实争论，不要偷懒做成开关，应先按一个方案落地试跑，凭真实反馈验证决策优劣。

---

### 3. 书里给的具体做法、步骤与案例

1. **接口实现无继承多态（`[PDF p.278]`）**：
   - 将同时实现 `Locatable` 的 `Car` 和 `Phone` 放入 `List<Locatable>`，统一以 `items.forEach(printLocation)` 消费，无需两者共享父类。
2. **持久化委派两步解耦（`[PDF pp.278-280]`）**：
   - 反例：`class Account < PersistenceBaseClass`（背负整个持久化框架 API）。
   - 步骤 1（委派）：`Account` 内部持有 `@repo = Persister.for(self)`，仅对外提供 `save`，阻断外部绕过业务层直调框架。
   - 步骤 2（彻底分责）：`Account` 只保留纯粹账户业务规则，另建 `AccountRecord` 专门包装存取能力。
3. **Mixin 消除样板与拆解多层校验（`[PDF pp.281-282]`）**：
   - 案例 1：提取 `mixin CommonFinders { find(id), findAll() }`，分别混入 `AccountRecord` 与 `OrderRecord`，消除委派带来的重复查找样板代码。
   - 案例 2：拆清账户涉及的 5 层校验（密码哈希验证、用户建号表单、管理员改资料表单、其他系统组件写入、持久化前一致性）；拒绝单类 + flag 开关，改为 `AccountForCustomer extends Account with AccountValidations, AccountCustomerValidations` 与 `AccountForAdmin extends Account with AccountValidations, AccountAdminValidations`。
4. **7 类典型外部配置清单与落地形态（`[PDF pp.284-286]`）**：
   - 清单：外部服务凭证、日志级别与去向、端口/IP/主机/集群名、环境特定校验参数、外部设定参数（如税率）、站点格式细节、许可证密钥。
   - 形态选型：静态场景用 YAML/JSON 扁平文件或专用配置脚本，结构化且需客户修改的（如税率）放数据库表，可混合使用，但均需加薄 API 包装；动态/多应用高可用场景用配置服务 API + 变更通知订阅。
5. **反面工程教训案例（`[PDF p.287]`）**：
   - 40,000 配置变量客户案——每加一个字段都要配套写配置管理后台，开发节奏彻底瘫痪。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **用委派与语境化 Mixin 拆分膨胀的规则与校验（Topic 31 后段）**：AI 在多会话接力开发中极易往一个大模块里不断堆 `if (mode === ...)` flag 分支。在 `server-plugin/rules/social/`（`holdings.mjs`/`control.mjs`/`outfit.mjs`）、`rules/economy/`、`rules/body/` 中，应以“业务实体只管核心规则 + 服务委派负责记账/存储 + 小粒度校验函数按语境（创世生成 / 玩家动作 / 存档加载）组合”来替代大杂烩类与 flag 开关。
  - **薄 API 隔离 `world/` 静态配置（Topic 32）**：继续强化 `server-plugin/rules/load/registry.mjs` 作为访问 `world/` JSON 配置的统一薄 API，避免 64 个规则模块各自硬读文件结构，减少后续调整 `world/ontology/` 或 `world/rules/` 结构时的波及范围。
  - **直击项目核心痛点的 `Don't Overdo It` 警钟（Topic 32 边栏）**：书中“40,000 配置变量噩梦”与“别出于懒惰把决策推给配置”，精准映照出本项目此前“35 卷先期大设计 + 5.9 万行治理规则表（`tools/accept/`）+ 数据表缺关键字段（60+ 食饮缺 `material`）却迟迟没有完整可玩竖切片”的结构失衡。遇到玩法机制分歧时（例如饥渴消耗模型粒度、离线推进策略、AI 叙述介入边界），应标为「产品拍板」先定一版跑通真实游玩验证，切忌做成一堆悬空配置项。
- **可复用**：
  - **ES Module 纯函数 Mixin / 能力切片组合**：JS 无需类继承语法，可直接以具名纯函数集（类似 `CommonFinders` / `AccountValidations`）在 `rules/economy/`、`rules/item/`、`rules/social/` 间共享通用查找、扣减与语境校验逻辑，零继承税且符合“调用已有公共部件”原则。
  - **`world/` 外部参数表 + `registry.mjs` 薄 API**：物种参数、天气/季节系数、经济基准价、动作定义等全部留在 `world/` JSON 中，直接通过补齐和修复现有表数据解决业务问题（如补齐食饮 `material`），彻底遵守亮圳不准硬编码红线。
- **不适用/需警惕及理由**：
  - **Configuration-as-a-Service（远程配置中心/运行时动态热推）不适用于核心引擎（Topic 32）**：《无限原野》是本地可离线游玩、强要求**确定性重放（`saveDigest` 逐字节一致）**的文字 RPG。若运行期间外部服务动态推送变更参数，会导致同一存档与动作序列重放结果分叉、因果账本失真。核心世界参数必须与版本/存档绑定为确定性静态快照（是否支持玩家在游戏外加载第三方世界包/模组，标「产品拍板」）。
  - **警惕以“一切皆可配置”再造膨胀治理表**：严守亮圳红线（**只许删和修，不新增门禁或审查层**）与正在推进的 `SLIM-1B` 瘦身方向。绝不要为了追求“全面参数化”去新增无真实玩法消费的配置项、后台编辑层或新的 schema 审查门禁。

---

## 6. Concurrency (PDF pp.289-323)

### 1. 本章具体在讲什么

Chapter 6 *Concurrency*（并发）指出并发与并行不再是边缘技巧而是现代软件的必备能力，沿着“定义概念 → 寻找机会 → 揭示共享状态陷阱 → 给出无共享替代架构”四步完整展开：

1. **章导言（`[PDF pp.289-291]`）**：开篇精确区分**并发（Concurrency，软件机制，看起来同时执行）**与**并行（Parallelism，硬件机制，物理上同时执行）**，说明为何稍具规模的系统必然涉及并发，并预告全章 4 个主题。
2. **Topic 33: Breaking Temporal Coupling（打破时序耦合，`[PDF pp.292-298]`）**：把“时间”视为软件架构的一等设计元素（包含并发与顺序两维度），批判人类线性思维强加的不必要先后依赖（时序耦合）；教读者用 **UML 活动图**分析工作流发掘并发与并行机会（以机器人调椰林飘香鸡尾酒为例），结合本书构建流水线与 Elixir 并行编译器说明并发（遮蔽等待耗时）与并行（拆分独立计算吃满多核）各自真正的发力点。
3. **Topic 34: Shared State Is Incorrect State（共享状态即错误状态，`[PDF pp.299-308]`）**：用“餐馆最后一块苹果派”与“联名账户买手机”引出非原子读-改竞态；依次推演调用方手动信号量（易忘锁）→ 资源内部事务化（4 版演化：漏锁 → 异常死锁 → `try/ensure` → `protect()` 块）→ 多资源组合事务（“苹果派配冰淇淋”暴露出嵌套回滚的丑陋，引出通用复合资源原语 `get_menu_item`）；接着用自己改并行构建时踩到的“共享当前工作目录（cwd）”真实故障，警示**一切可变共享资源皆有风险，随机故障往往是并发 bug**；最后检视互斥锁、Rust 所有权与函数式不可变数据，并用“医生，这么做就疼——那就别这么做”的老笑话引向无共享并发模型。
4. **Topic 35: Actors and Processes（Actor 与进程，`[PDF pp.309-316]`）**：给出 Actor 与受约束 Process 的清晰定义与四大特性（无中心调度、仅消息和本地私有状态、全单向消息、单消息串行至完成）；用 JavaScript + Nact 库完整重写“餐馆卖派”系统（顾客、服务员、派柜 3 个 Actor），展示“零锁代码、零端到端编排、硬件架构无关”的无共享并发；最后以 Erlang（轻量百万进程、监督树容错、热代码加载、9 个 9 可用性）作为工业标杆。
5. **Topic 36: Blackboards（黑板，`[PDF pp.317-323]`）**：从警局侦破“矮胖子（H. Dumpty）谋杀案”的大黑板出发，阐释“自由放任式并发（laissez faire concurrency）”的四大特征；回顾 Linda、JavaSpaces、T Spaces 的历史谱系；用极其复杂的**按揭/贷款审批（多级法规 + 乱序异步数据源 + 动态连锁规则）**展示“黑板 + 规则引擎”的优雅解法；指出 Kafka、NATS 等现代持久化消息系统已兼具黑板与 Actor 平台能力；最后冷静剖析 Actor/黑板/微服务架构的 **3 大真实代价**（动作间接难推理、跨参与方难追踪、部件多难运维）并给出中心契约库与全链路 `trace id` 对策。末尾附全章脚注 `[46]`–`[49]`。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 章导言 & Topic 33: Breaking Temporal Coupling
- **并发 vs 并行的精确定义** `[PDF p.289, p.297]`：
  - *"Concurrency is when the execution of two or more pieces of code act as if they run at the same time."*（并发是软件机制，依赖纤程/线程/进程切换执行。）
  - *"Parallelism is when they do run at the same time."*（并行是硬件能力，依赖多核 CPU、多 CPU 或多机互联。）
- **时序耦合（Temporal Coupling）的定义** `[PDF pp.290, 292]`：当代码对并不需要严格先后次序的操作强加了顺序依赖（*tick before tock*），系统便丧失灵活性与响应速度。时间作为设计元素包含**并发（concurrency）**与**顺序（ordering）**两方面。
- **Tip 56** `[PDF p.293]`：*"Analyze Workflow to Improve Concurrency"*（分析工作流以提升并发度）。（脚注 `[46]` `[PDF p.323]`：UML 虽式微，活动图依然极具价值，推荐 Fowler《UML Distilled》。）
- **区分“理论可并发”与“值得并发”** `[PDF pp.296-297]`：活动图只揭示潜力（调酒师没有五只手同时开工）。设计并发的真正目标是找出**耗时但不消耗己方 CPU 的等待型活动**（数据库查询、外部服务调用、等待用户输入、搅拌机液化 1 分钟），避免 CPU 空等。
- **并行的最佳切入点** `[PDF p.297]`：把大任务拆成**彼此独立、互不等待**的计算块，分发到多核/多机并行处理再汇总结果。
- **原文印刷错字注明** `[PDF p.291]`：*"If that makes you feed sad, nil desperandum!"* 中 `feed` 系 `feel` 之误印（`nil desperandum` 为拉丁语“不要绝望”）；另外 `[PDF pp.293-294]` 鸡尾酒 12 步两栏排版中右栏步骤编号重启为 1–6，而 `[PDF p.295]` 正文按连续 1–12 引用（如任务 8、10、11）。

#### Topic 34: Shared State Is Incorrect State
- **Tip 57** `[PDF p.299]`：*"Shared State Is Incorrect State"*（共享状态即错误状态）——并非只有全局变量算共享状态，**只要两段以上代码持有同一份可变数据的引用**，就是共享状态 `[PDF p.291]`。
- **竞态根因剖析** `[PDF pp.300-301]`：问题不只是“两进程写同一内存”，而是**双方无法保证自己看到的内存视图一致**——读取即拷贝至本地，一旦原值中途改变，本地决策便已失效，根源在于读与改不是**原子操作**。
- **调用方约定加锁的脆弱性** `[PDF pp.301-302, p.323 脚注 47]`：信号量经典操作称 P/V（脚注 `[47]` 考据 Dijkstra 荷兰语词源 *passering/prolaag* 与 *vrijgave/verhogen*），现称 lock/unlock。但只要有一个开发者忘记守约加锁，系统立即失控；必须把保护逻辑收拢到**资源自身内部**，并确保异常时不泄漏锁 `[PDF pp.302-304]`。
- **多资源事务绝不能靠调用方嵌套回滚，也不该为每种组合硬写模块** `[PDF pp.304-306]`：手工嵌套 `try/rescue/give_back` 会把业务逻辑淹没在杂务中；应先将组合抽象为独立资源，再进一步抽象出通用复合菜单项 `MenuItem` + 通用协调方法 `get_menu_item`，避免为每种组合重复写模块。
- **共享可变资源远不止内存** `[PDF pp.306-307]`：文件、数据库、外部服务、甚至操作系统进程级的**当前工作目录（cwd）**都是线程间隐蔽的共享可变状态。
- **Tip 58** `[PDF p.307]`：*"Random Failures Are Often Concurrency Issues"*（随机故障往往是并发问题）。
- **语言机制的边界与终极忠告** `[PDF pp.307-308]`：Rust 靠所有权限制同一时刻单一可变引用；函数式语言靠不可变数据简化并发，但一旦触及真实可变世界仍要面对同样难题。归根结底：*"Doctor, it hurts when I do this. — Then don't do that."* 不要在共享可变状态里徒劳搏斗，换无共享架构。

#### Topic 35: Actors and Processes
- **Actor 与 Process 的定义及四大特征** `[PDF pp.309-310]`：
  - Actor = 私有本地状态 + 邮箱（mailbox）的独立虚拟处理器；处理消息时仅能创建新 Actor、向已知 Actor 发消息、产出下一条消息所用的新状态。
  - 四大特征：无中心控制者；全系统状态仅存在于消息与 Actor 私有状态中；消息全为单向（要回信需附自己邮箱地址）；单 Actor 一次串行处理完一条消息。
- **Tip 59** `[PDF p.310]`：*"Use Actors For Concurrency Without Shared State"*（用 Actor 实现无共享状态的并发）。
- **无显式并发与架构无关性** `[PDF p.315]`：零锁代码、零硬编码端到端步骤编排；同一套 Actor 代码无需修改即可跑在单核、多核或分布式多机上。
- **Erlang 工业典范** `[PDF pp.315-316]`：单机可运行数百万轻量隔离进程，配合**监督树（supervision system）**容错重启与**热代码加载（hot-code loading）**，成就业界著名的“9 个 9（nine nines）”高可用。

#### Topic 36: Blackboards
- **黑板的本质与四大特征** `[PDF pp.317-319]`：一种**自由放任式并发（laissez faire concurrency）**：
  1. 参与者彼此无需知晓对方存在；
  2. 参与者可具备完全不同的专业背景与来源，仅共享解题目标；
  3. 参与者可随时加入、离开、跨班次工作；
  4. 贴上黑板的信息格式不受限。
- **Tip 60** `[PDF p.321]`：*"Use Blackboards to Coordinate Workflow"*（用黑板来协调工作流）——特别擅长解决“多方异步乱序输入 + 复杂多变规则 + 事实反向触发新规则”的业务泥潭（以“黑板 + 规则引擎”替代僵化的硬编码工作流）。
- **现代消息中间件即黑板** `[PDF p.321]`：Kafka、NATS 兼具事件日志持久化与模式匹配消费能力，可直接充当黑板或 Actor 运行基座。
- **清醒的架构代价评估（But It's Not That Simple…）** `[PDF pp.321-322]`：Actor/黑板/微服务消除了一整类并发错，但付出 3 项代价：
  1. 动作间接导致**更难推理** → 需维护中心消息格式/API 仓库（最好能生成代码与文档）；
  2. **跨链路追踪困难** → 需在业务发起时生成唯一 `trace id` 并全程透传至所有 Actor 以便从日志还原过程；
  3. 移动部件增多导致**部署管理更麻烦** → 部分由细粒度独立热更新单个 Actor 所抵消。

---

### 3. 书里给的具体做法、步骤与案例

1. **UML 活动图拆解工作流（Topic 33，`[PDF pp.293-297]`）**：
   - **机器人椰林飘香鸡尾酒案例（`images/pina-colada.png`）**：把串行 12 步画成带同步条（synchronization bar）的活动图，发现步骤 1/2/4/10/11 可初始并发，3/5/6 可并行，最重要的是利用“搅拌液化 1 分钟”的等待空窗去取杯子与小伞。
   - **本书纯文本排版构建流水线（边栏 `Faster Formatting`）**：把各阶段处理器并发流水线化遮蔽文件/外部程序 I/O 耗时；把彼此独立的数学公式（每个耗时 500ms）拆分到多核并行转换再汇回主文档，大幅提速（顺带暴露并修掉了管线里的并发 bug）。
   - **Elixir 并行编译器案例**：按模块拆分并行编译，遇跨模块依赖则暂停等待对方编完再续跑，充分吃满多核。
2. **资源事务化 4 步演化与多资源抽象（Topic 34，`[PDF pp.301-306]`）**：
   - 餐馆展示柜锁演化：
     - 调用方拿“塑料小矮人”信号量 `case_semaphore.lock()/unlock()`（易漏锁）；
     - 合并查询与扣减为 `display_case.get_pie_if_available()`（V1 忘锁仍竞态 → V2 加锁但 `update_sales_data` 抛异常会永久死锁 → V3 用 `try/ensure` 兜底解锁 → V4 用语言块保护 `@case_semaphore.protect() { ... }`）。
   - 多资源“苹果派配冰淇淋”演化：
     - 反例：先拿派再拿冰淇淋，缺冰时写两层嵌套 `try/rescue` + `give_back` 退货，业务代码面目全非；
     - 正解：先独立出组合资源模块，再泛化为包含组件引用的通用 `MenuItem` + 通用 `get_menu_item` 协调原语。
   - 隐蔽共享资源排查案例：本书工具链多线程化后随机报“文件/目录不存在”，最终定位到某处临时切换了线程间共享的进程当前工作目录（cwd）。
3. **Nact JavaScript Actor 完整重构餐馆案例（Topic 35，`[PDF pp.310-315]`，脚注 `[48]`–`[49]`）**：
   - 定义 3 个无共享状态的 Actor 对象（消息类型 → 处理函数）：
     - `customerActor`：收 `'hungry for pie'` → 向 `state.waiter` 发 `{type: "order", customer: ctx.self, wants: 'pie'}`；收 `'put on table'` / `'no pie left'` 打印结果。
     - `waiterActor`：收 `'order'` → 转发 `'get slice'` 给 `state.pieCase`（附顾客与自己引用）；收 `'add to order'` 记账；收 `'error'` 通知顾客并道歉。
     - `pieCaseActor`：私有持有 `state.slices`（初始 `["apple", "peach", "cherry"]`），单消息串行 `shift()` 发派给顾客并通知服务员，空则报 `'error'`。
   - 驱动两位顾客共发 5 次请求，尽管控制台打印顺序不固定，但严格只卖出 3 块、后 2 次准确道歉，全程零锁。
4. **黑板 + 规则引擎与现代中间件案例（Topic 36，`[PDF pp.317-323]`）**：
   - **矮胖子凶案大黑板（`images/blackboard.png`）**：多警探独立贴出证词、通话记录与赌债线索，有人发现交叉关联后贴出新推论。
   - **历史黑板查询模式**：Linda 类型化元组模式匹配；JavaSpaces / T Spaces 活跃对象按子类型与字段模板检索（如用 `Author` + `lastName="Shakespeare"` 过滤掉同名园丁）。
   - **按揭/贷款审批系统**：以黑板承接跨时区/跨部门/自动系统乱序到达的信用与产权数据，由规则引擎封装联邦/州/地方多变法规，事实到达即触发规则并把新事实（如“补交 5 份表格”）贴回黑板形成反馈闭环。
   - **Exercise 24 适用性辨析**：并行图像分块处理、跨时区多语言会议排期、多代理协作网络故障监控，引导判断黑板适用边界。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **用工作流分析打破开发/测试与模拟层的时序耦合（Topic 33）**：
    - 针对“云上全量曾耗 50–90 分钟、反馈极慢”的痛点，像本书并行转换公式和 Elixir 并行编译一样，梳理 `tests/`（700+ 文件）与 `rules/place/`（`heightfield.mjs`/`region-bake.mjs`）的真实依赖图，将无状态依赖的独立用例或独立地块烘焙并行化，大幅压缩反馈周期。
    - 针对“`feat/s2-n1` 推进 754 人耗 10.5s/天且未接 `sim-tiers.mjs`”的痛点，先用工作流分析找到真正拖慢模拟的串行热路径，尽快接通已有的 `server-plugin/rules/sim/sim-tiers.mjs` 分层模拟，减少无关 NPC 的全量串行空转。
  - **多资源组合事务抽到原语层（Topic 34）**：书中“苹果派配冰淇淋”反对为每种组合菜写独立模块、主张抽象通用 `get_menu_item` 协调原语，**与亮圳永久红线完全同构**。在《无限原野》中，交易、制作、食用、搬运、交税等凡涉及“钱+物+体力+持产”多资源扣减的复合动作，都必须统一走 `server-plugin/kernel/transaction.mjs` 与 `rules/economy/ledger.mjs`（双分录账本）的通用原子原语，由原语层兜底失败回滚与守恒，绝不为单个意图写特例回滚逻辑。
  - **排查多 worktree / 并行测试随机失败（Tip 58）**：书中“多线程改 cwd 引发随机找不到文件”的经历极具警示意义。本项目采用多 worktree 并行 + 腾讯云 `dnd-runner` 跑测，凡出现偶发失败，应第一时间排查共享临时目录、端口、环境变量、全局缓存或 `cwd` 污染，绝不允许按误差反算断言凑假绿。
  - **全链路 `trace id` 对齐因果可追溯（Topic 36 尾段）**：每次玩家 `act` 或世界调度触发生成唯一来源事件 ID，沿账本分录与次生规则透传，直接落地北极星原则 4（“后果真实、可追溯：因果有来源事件”）。
- **可复用**：
  - **资源内部原子事务封装模式（`try/finally` 或快照回滚）**：直接在 `kernel/transaction.mjs` 与 `rules/economy/ledger.mjs` 中固化，确保任何异常抛错都不会遗留半扣减的脏账本或锁死状态。
  - **“事实表 + 规则引擎”的受控黑板思想**：《无限原野》中季节天气（`time_env/`）、政令（`polity/`）、供需物价（`economy/`）、生理与社会关系（`body/`、`social/`）交织演化，适合借鉴黑板“规则独立订阅世界事实并产出新事实”的解耦组织方式（前提是由 `kernel/scheduler.mjs` 统一做确定性调度，而非自由异步竞态）。
  - **确定性并行分片模式（读多写孤立 + 排序归并）**：可在纯只读或块间无共享依赖的离线烘焙（`region-bake.mjs`）和独立测试进程池中复用，合并结果时按确定性键排序，保持 `saveDigest` 逐字节一致。
- **不适用/需警惕及理由**：
  - **核心规则引擎严禁引入非确定性 Actor 调度或 Kafka/NATS 分布式黑板（Topic 35 & 36）**：书中 Nact Actor 明确输出顺序不固定，黑板也强调自由放任与乱序到达，这与《无限原野》核心铁律——**确定性重放（`saveDigest` 逐字节一致）**直接冲突；且项目定位为单机离线可完整游玩的轻内核 RPG（游戏本体约 1.4 万行，Node.js 单线程宿主 `tools/host/serve.mjs`），引入消息队列、微服务或 Actor 监督树纯属灾难性过度工程。未来若迈向九省 31 郡百万人口全规模，是否采用“按郡/省分区并行 + 确定性同步屏障归并”的并发引擎架构，标为「产品拍板」，当前阶段应先聚焦接通 `sim-tiers.mjs` 与可玩竖切片。
  - **严禁借“黑板中心契约库 / 追踪系统”之名新增治理与审查层（红线约束）**：书中 p.321-322 建议为分布式 Actor/黑板建中心契约仓库与追踪设施，但本项目已有过重的治理工具（曾达 6.2 万行）且亮圳已下死命令——**只许删和修，不新增门禁或审查层**。因果追踪只需复用引擎已有的事件来源字段，绝不可借机再造新的契约校验工具或审批流程。

---

<!-- unit:u04 pages:324-402 -->

## Chapter 7: While You Are Coding（编码进行时，PDF pp.324–402；含 Part 1 pp.324–369 与 Part 2 pp.370–402）

> **原文与文本层说明**：本单元完整覆盖第 7 章全章（开篇导言、Topic 37–44、Tip 61–74、Exercise 25–32 及全部 20 条尾注 `[50]–[69]`）。所给原文仅含 PDF 页码标注（无印刷书页码），下文统一以 `[PDF p.XXX]` 精确标页；此外，**Topic 39（PDF pp.343–352）中的数学变量、Big-O 表达式、阶乘及指数年份数字在 PDF 纯文本抽取层中呈空白缺失**（原版排版为公式图形/特殊字形），且插图 `images/big-o.png`（PDF p.347）与 `images/stroop_color.png`（PDF p.396）仅保留图片路径，文中涉及处均已如实注明，绝不编造缺失数字。

---

### 1. 本章具体在讲什么

本章直击软件工程中最具破坏性的认知误区之一：**“进入编码阶段后，工作只是机械地把设计转写为可执行代码。”** 作者开门见山指出，这种态度是软件项目失败的单一最大原因——编码绝非机械劳动（否则 1980 年代初寄予厚望的 CASE 工具早就取代程序员了），开发者每分钟都在做需要判断与思考的决定 `[PDF p.324]`。如同经验丰富的司机虽可凭肌肉记忆开车，却必须时刻观察路况、预判风险并保持有利位置一样，程序员在编码时也必须时刻保持清醒（keeping your wits about you）`[PDF p.326]`。

围绕“编码过程中如何保持警觉、做出高质量的即时决策”，本章依次展开 **8 个主题（Topics 37–44）**：

1. **Topic 37 — Listen to Your Lizard Brain（倾听你的爬虫脑，`PDF pp.327–333`）**：探讨非意识直觉与隐性经验（tacit knowledge）在编码中的预警作用。解析“空白页恐惧（Fear of the Blank Page）”和“与自己对抗（Fighting Yourself）”两种卡壳信号，给出“停下放空→外化表达→便利贴可抛弃原型”三步法，并将直觉倾听延伸至读他人代码和审视宏观需求/设计。
2. **Topic 38 — Programming by Coincidence（靠巧合编程，`PDF pp.334–342`）**：借二战扫雷士兵误判雷区安全的寓言，批判“不知为何能跑、碰巧通过就放手”的编码习惯（Fred 案例）。拆解 5 类巧合陷阱——实现的偶然性、“差不多就行”的时间/边界补丁、虚幻模式、上下文偶然性与隐含假设，并给出 9 条“刻意编程（Programming Deliberately）”准则与 3 道情境练习（Exercises 25–27）。
3. **Topic 39 — Algorithm Speed（算法速度，`PDF pp.343–353`）**：讨论编码时几乎每天都在做的算法时空复杂度心算。用 Big-O 记法解释上界增长趋势（含 7 类常见复杂度图表 Figure 3），给出 5 种常识估算法（简单循环、嵌套循环、二分折半、分治、组合排列），强调理论估算必须结合真实生产数据实测（profiler、曲线绘图、小输入常数项与缓存抖动），并警示“最快未必最好”及过早优化，附 Sedgewick/Knuth 书目与 3 道练习（Exercises 28–30）。
4. **Topic 40 — Refactoring（重构，`PDF pp.354–360`）**：破除“软件如盖楼（Construction）”的传统隐喻，提出**“软件如园艺（Gardening）”**的有机演化隐喻。援引 Martin Fowler 定义界定重构的纪律性（不改外部行为、不顺手加新功能），列出 6 个重构时机（重复、非正交、知识过时、真实使用反馈、性能、**测试刚通过之时**），用“趁小切除肿块”反驳工期借口，给出小步重构三步法、IDE 自动重构与故意破坏构建定位旧调用方的技巧。
5. **Topic 41 — Test to Code（为编码而测试，`PDF pp.361–374`，跨 Part 1 与 Part 2）**：彻底翻转对测试的常规认知——**测试的主要价值不在运行找 bug，而在思考与编写测试时反哺 API 设计与降耦合**（“测试是代码的第一个用户”）。剖析 TDD 的 5 步微循环及其三大“奴隶病症”；批判纯自顶向下与纯自底向上，主张**端到端增量构建**（并以 Ron Jeffries 与 Peter Norvig 写数独求解器的经典对比例证）；进一步讲清硬件芯片 BIST/TAM 类比、按契约分层单元测试（`my_sqrt` 与组合模块 `A`）、临时调试测试固化、生产“测试观察窗”、Dave 停写测试的坦白反思，以及“Test First / Test During / Test Never”的测试文化与脆弱测试警示。
6. **Topic 42 — Property-Based Testing（基于性质的测试，`PDF pp.375–384`）**：指出“同一人既写代码又写单元测试”会把相同错误假设带入两者，而拆给不同人又会丢失设计反馈。引入基于契约与不变量（合称 properties）的自动化生成测试（Python + Hypothesis 示例），通过仓库库存与下单系统的完整代码演进展示它如何抓出人工单测全绿时漏掉的逻辑漏洞，说明“从反例固化独立回归单测”的标准流程及其对设计的反哺，附 Exercises 31–32。
7. **Topic 43 — Stay Safe Out There（在外行走，注意安全，`PDF pp.385–394`）**：作者反思第一版对安全的轻视，指出代码调通后还有“另外 90%”——防范内部出错与外部恶意攻击。系统梳理 5 条安全基本原则：最小化攻击面（含复杂度、输入污点、未鉴权/已鉴权服务、输出、调试信息 6 类向量）、最小权限原则、安全默认值、加密敏感数据与严禁密钥入库（附基于 NIST SP 800-63B 的 7 条密码反模式）、快速打安全补丁；最后告诫**绝不自研密码学算法**，认证优先用成熟第三方方案。
8. **Topic 44 — Naming Things（命名之道，`PDF pp.395–402`）**：援引孔子“正名”与心理学斯特鲁普效应（Stroop Effect）证明名字在认知上的高优先级——名字必须体现角色与动机。通过 3 组重构命名示例、语言社区文化尊重（解释 `i, j, k` 源自 FORTRAN）、团队术语表与一致性建设，落脚到最难的**重命名与语义漂移（semantic drift）**，指出“改不了错名字”背后是更深层的 ETC 架构违背。文末汇总本章 20 条尾注 `[50]–[69]`。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 导言（PDF pp.324–326）
- **编码不是机械转写**：*"Coding is not mechanical."* 认为编码只是把设计机械转成代码，是软件项目失败的单一最大原因 `[PDF p.324]`。
- **边开边看路**：编码虽多为日常动作，但须如安全司机般持续巡检风险、预留退路，保持警觉以防灾难 `[PDF p.326]`。

#### Topic 37：倾听你的爬虫脑（PDF pp.327–333）
- **直觉是无声的隐性知识**：引 Gavin de Becker《恐惧的礼物》——只有人类能在掌握全部信息、甚至瞬间做出正确预测后，又说服自己那不是真的 `[PDF p.327]`。直觉没有语言，它让你“感觉”而非“思考”（*"Instincts make you feel, not think."*），常以不安、反胃或觉得“太费劲”呈现 `[PDF pp.327–328]`。
- **空白页恐惧的双向根源**：一是爬虫脑对隐蔽隐患的预警（经验积累在发声，给时间就会结晶）；二是害怕犯错与冒充者综合征（imposter syndrome）`[PDF pp.328–329]`。
- **代码反推信号（Fighting Yourself）**：当写码像“在泥泞中爬坡，进三步退两步”，硬扛（soldier on）恰是错误选择——这是代码在向你发出设计不对、解错问题或正在造一窝 bug 的反馈 `[PDF p.329]`。
- **Tip 61 — Listen to Your Inner Lizard（倾听你内心的爬虫脑）**：停下、离开键盘放空、外化沟通，或用可抛弃原型解除心理负担 `[PDF p.330]`。
- **原型的本质**：原型生来就是为了失败的，即使成功也要扔掉，因此毫无心理包袱（*"prototypes are meant to fail... prototypes get thrown away, even if they don't fail."*）`[PDF p.331]`。
- **延伸应用**：读他人代码时记录“奇怪之处”并归纳其隐性模式（不同直觉未必更差，只是不同）`[PDF p.332]`；对让你感觉不对劲的宏观设计与需求同样要停下来发声深挖 `[PDF pp.332–333]`。

#### Topic 38：靠巧合编程（PDF pp.334–342）
- **不知为何能跑，就不知为何会崩**：*"Fred doesn't know why the code is failing because he didn't know why it worked in the first place."* `[PDF p.335]`。
- **警惕“现在能跑就别动它”的五大代价**：（1）其实并未真正工作；（2）依赖的边界条件只是偶然，换分辨率/多核即失效；（3）未文档化行为下个版本随时变；（4）多余调用拖慢性能；（5）多余调用自身引入新 bug `[PDF p.336]`。
- **Close Enough Isn't（差不多绝不行）**：局部靠 `+1/-1` 凑对往往掩盖根本模型缺陷，最终拖垮整个项目 `[PDF p.337]`；尾注 `[50]` 强调：*"Note from the battle-scarred: UTC is there for a reason. Use it."* `[PDF p.401]`。
- **破除虚幻模式与货物崇拜**：人类天生爱在独立随机事件中脑补因果（如俄国领导人近 200 年秃头与有发交替的巧合、赌徒谬误；尾注 `[51]` 提醒相关不等于因果）`[PDF pp.337–338, 401]`；盲抄网上的第一个答案会造出“货物崇拜（cargo cult）”代码——**碰巧合身不等于正确答案**（*"Finding an answer that happens to fit is not the same as the right answer."*；尾注 `[52]` 关联 Topic 50）`[PDF pp.338–339, 401]`。
- **Tip 62 — Don't Program by Coincidence（不要靠巧合编程）**：*"Don't assume it, prove it."* 未文档化且彼此冲突的隐含假设是所有项目的祸根 `[PDF pp.338–339]`。
- **刻意编程（Program Deliberately）的九大守则**：时刻清醒别温水煮青蛙；能向初级程序员讲清细节；不在黑暗中写码；按计划行事；只依赖可靠之物；文档化假设；既测代码也用断言测假设；精力优先投向根基与难点；不做历史的奴隶、敢于替换或重构旧码（尾注 `[53]` 提醒别走极端——有人仅因个人命名癖好重写全部源码）`[PDF pp.339–340, 401]`。

#### Topic 39：算法速度（PDF pp.343–353）
- **非线性的威力**：许多重要算法并非线性；差于线性的算法在输入从 10 项涨到 100 项时，耗时可能从 1 分钟暴涨至一辈子 `[PDF p.344]`。
- **Big-O 的真实含义与局限**：Big-O 表示渐近上界（去掉低阶项与常数因子），只刻画资源（时间、内存等）随输入规模变化的**增长趋势**，不给出绝对耗时（同阶算法之间可能相差 1000 倍）`[PDF pp.344–345]`。
- **Tip 63 — Estimate the Order of Your Algorithms（估算算法的复杂度阶数）**：每次写循环或递归都要下意识评估阶数，追问循环上限是否受外部数据规模驱动 `[PDF pp.344, 349–350]`。
- **Tip 64 — Test Your Estimates（测试你的估算）**：*"After all this estimating, the only timing that counts is the speed of your code, running in the production environment, with real data."* 小输入看似线性，百万级输入可能触发系统抖动（thrash）；随机输入正常，有序输入可能退化 `[PDF p.350]`。
- **Best Isn't Always Best（最快未必最好）**：小数据集下简单算法（如插入排序）与快排表现相当且更易写易调；高初始化成本在小输入下反而得不偿失；警惕**过早优化（premature optimization）**，先证实是瓶颈再优化 `[PDF p.351]`。

#### Topic 40：重构（PDF pp.354–360）
- **园艺而非盖楼**：批判“软件建筑施工（Software Construction）”隐喻（尾注 `[55]` 透露作者当年编 IEEE 同名专栏时就反对该标题），软件更像有机生长的花园，需要日常修剪、移栽、分株、拔草与施肥 `[PDF pp.354–355, 401]`。
- **Martin Fowler 重构定义的两大铁律**：（1）有纪律，而非随意大改；（2）**不改变外部行为，此时绝不添加新功能** `[PDF pp.355–356]`。
- **重构的本质是认知更新与疼痛管理**：只要理解比 10 分钟前更深就应重构；拖延重构如拖延切除肿块（"a growth"），越晚依赖越多、代价越惨重，甚至失去病人 `[PDF pp.356–358]`。
- **Tip 65 — Refactor Early, Refactor Often（早重构，常重构）**：重构是低风险日常微调，不应攒成“需要一周”的全面重写；若确需重写，必须正式排期并通知受影响用户 `[PDF p.358]`。
- **破窗与安全网**：必须有良好的自动化回归测试护航；若需改接口超越重构范畴，可故意破坏构建（deliberately break the build）迫使所有旧调用方暴露出来 `[PDF pp.359–360]`。

#### Topic 41：为编码而测试（PDF pp.361–374）
- **Tip 66 — Testing Is Not About Finding Bugs（测试不是为了找 Bug）**：测试的最大收益发生在**思考和编写测试之时**，而非运行测试之时 `[PDF p.361]`。
- **Tip 67 — A Test Is the First User of Your Code（测试是你代码的第一个用户）**：从外部调用者视角审视代码，迫使你降低耦合、理清边界与错误条件、把模糊需求显性化 `[PDF pp.363–364]`。
- **警惕沦为 TDD 奴隶**：肯定 TDD 对新手的价值（尾注 `[58]` 指出 XP 的 test-first 与 TDD 历史同源），但警告三种异化——痴迷 100% 覆盖率、写大量无用脆弱测试（如先测空类存在性）、设计退化为自底向上 `[PDF pp.364–365, 401]`。
- **Tip 68 — Build End-to-End, Not Top-Down or Bottom Up（端到端构建，而非自顶向下或自底向上）**：纯自顶向下（假定起初就能说清所有需求）与纯自底向上（不知终点就先堆抽象层）都失效，因为**开工时我们并不知道自己在做什么**；唯有小步端到端增量构建、让用户持续参与才有效 `[PDF pp.365–366]`。
- **知道目的地再出发**：沉迷绿灯提示会让你不断打磨细枝末节却离真正目标越来越远（*"unless you have a destination in mind, you can end up going in circles."*）`[PDF pp.366–367]`。
- **Tip 69 — Design to Test（为测试而设计）**：像硬件芯片内置 BIST/TAM（尾注 `[61]` 溯源 1986 年“软件 IC”概念）一样，从一开始就把可测试性与契约验证编进模块，避免埋下下游“定时炸弹（time bomb）” `[PDF pp.367, 370, 402]`。
- **Dave 的坦白（A Confession）**：30+ 年自动化测试老兵实验停写测试几个月，证实核心红利来自内化了“以测思考设计”的习惯，但测试仍是团队沟通与防外部依赖雷区的必要手段，新人切勿模仿不写测试 `[PDF p.372]`。
- **测试文化与反脆弱**：现实只有三种选择——**Test First / Test During / Test Never**（“以后再测”就是“永不测试”）；所有测试必须始终全绿，容忍常红测试会引发破窗螺旋；**像维护生产代码一样维护测试代码**，绝不依赖 GUI 绝对位置、精确时间戳或报错精确措辞等不可靠细节，否则造出脆弱测试（fragile tests）`[PDF pp.372–373]`。
- **Tip 70 — Test Your Software, or Your Users Will（测试你的软件，否则用户会替你测）**：测试、设计、编码三位一体，全都是编程本身，不能外包给其他部门 `[PDF pp.373–374]`。

#### Topic 42：基于性质的测试（PDF pp.375–384）
- **同源偏见悖论**：引俄国谚语 *"Доверяй, но проверяй"*（信任，但要核查）。代码与单测若出自同一人之手，错误假设会被双双固化；若拆给不同人写，又会丢掉测试对设计的即时反馈 `[PDF p.375]`。
- **性质 = 契约 + 不变量**：不变量（invariants）是状态经函数变换后恒成立的属性（如排序前后长度不变）；将契约与不变量编码为自动生成输入校验的属性，让没有先入之见的计算机大范围轰炸代码 `[PDF pp.375–376]`。
- **Tip 71 — Use Property-Based Tests to Validate Your Assumptions（用基于性质的测试验证你的假设）** `[PDF p.376]`。
- **意外捕获与设计升维**：性质测试常常在你意想不到的模块抓出错误假设，并强迫你以“什么绝不能变、什么必须为真”的不变量视角审视设计，与常规单元测试互补而非互相替代 `[PDF pp.382–383]`。

#### Topic 43：在外行走，注意安全（PDF pp.385–394）
- **偏执是必需品**：引 Robert Frost *"Good fences make good neighbors."* 作者公开纠正第一版“不必像间谍一样偏执”的天真说法——绝大多数灾难性数据泄露源于开发者粗心而非攻击者高明 `[PDF p.385]`。
- **“另一个 90%”与隐蔽无效论**：调通功能后还有“另一个 90%”要防内部故障与外部恶意攻击；公网未打补丁机器存活时间以分钟计，**靠隐蔽求安全（Security through obscurity）绝不可行** `[PDF pp.385–386]`。
- **五条安全铁律** `[PDF pp.386–392]`：
  1. **最小化攻击面（Minimize Attack Surface Area）**：覆盖复杂度、外部输入、未鉴权服务、已鉴权服务、输出数据、调试信息 6 大向量（尾注 `[63]` 提 Bobby Tables 防注入；尾注 `[64]` 提 CPU 调试/管理接口攻破导致整机沦陷）`[PDF pp.387–389, 402]`。
     - **Tip 72 — Keep It Simple and Minimize Attack Surfaces（保持简单并最小化攻击面）** `[PDF p.389]`。
  2. **最小权限原则（Principle of Least Privilege）**：引 Jerome Saltzer (1974) 原话——以完成工作所需的最低权限运行最短时间，不仅在 OS 层，应用内也需细粒度分权 `[PDF pp.389–390]`。
  3. **安全默认值（Secure Defaults）**：默认取最安全配置，把安全与便利的权衡交给用户按需显式放开 `[PDF pp.390–391]`。
  4. **加密敏感数据 & 绝不提交密钥进版本库**：PII、财务数据、凭证不可明文存储；**版本控制（Topic 19）的重大例外**——绝不把 secrets、API keys、SSH keys、加密口令提交进 Git 等源码仓库，必须走部署期配置文件或环境变量 `[PDF p.391]`。
  5. **保持安全更新（Maintain Security Updates）**：**Tip 73 — Apply Security Patches Quickly（快速应用安全补丁）**，覆盖一切联网设备与镜像，史上最大数据泄露多因延迟更新 `[PDF p.392]`。
- **安全常反直觉（密码反模式）**：援引 NIST SP 800-63B（尾注 `[65]`），严厉批评“强制大小写符号组合、禁特殊字符、限短长度、禁粘贴、定期强制改密、设安全问答提示”等反模式——这些人为限制降低密码熵值并迫使用户设弱密码 `[PDF pp.391–392, 402]`。
- **密码学第一铁律**：**绝不自己写加密算法（never do it yourself）**（尾注 `[66]` 补充：除非你是密码学博士且具备同行评审、漏洞赏金与长期维护预算）；身份认证同样应优先交给成熟第三方或现成安全方案 `[PDF pp.393–394, 402]`。

#### Topic 44：命名之道（PDF pp.395–402）
- **正名即理清意图**：引孔子 *"The beginning of wisdom is to call things by their proper name."* 命名应依据事物在代码中的**角色（role）**；想不出好名字往往暴露出你正要写的东西本身没有意义 `[PDF p.395]`。
- **斯特鲁普效应（Stroop Effect）警示**：大脑读字速度远快于辨色，文字拥有极高认知优先级（尾注 `[67]–[68]`）；名不副实的名字会给阅读者带来持续的认知冲突 `[PDF pp.396, 402]`。
- **尊重本地文化，拒绝教条**：不盲从“绝不用 `i, j, k`”的课本禁令——在 C 语言中 `i, j, k` 作循环变量（尾注 `[69]` 溯源 60+ 年前 FORTRAN I–N 默认整型）是文化共识，但在 Clojure 中把字符串赋给 `i` 则是灾难；同样应遵循社区的 `camelCase`/`snake_case` 与审慎使用 Unicode 标识符 `[PDF pp.398–399, 402]`。
- **团队一致性与项目词汇表**：调侃爱默生名言不适用于程序员团队；同一词（如 "Order"）跨领域含义迥异，需借结对轮换与项目词汇表形成精准的模式语言 `[PDF p.399]`。
- **Tip 74 — Name Well; Rename When Needed（起好名；需要时就重命名）**：语义漂移制造的**误导性名字**比无意义名字更致命（如 `getData` 实为写归档文件）。如果发现错名却**改不动**，那是严重的 **ETC（Easier To Change）架构违背**——先修 ETC，再改名 `[PDF pp.399–400]`。

---

### 3. 书里给的具体做法、步骤与案例

#### Topic 37：倾听爬虫脑的操作流程与挑战
- **三阶段排障流程** `[PDF pp.330–332]`：
  1. **暂停放空**：停手离屏，散步/午饭/聊天/睡一觉，等待“啊哈”浮现。
  2. **外部化**：涂鸦画图，或向非程序员同事/橡皮鸭口述问题。
  3. **便利贴原型四步法（Playtime Hack）**：① 便利贴写 `"I'm prototyping"` 贴屏幕旁 → ② 自我暗示原型本会失败且必被丢弃 → ③ 空编辑器里写一句注释说明想学或验证什么 → ④ 直接开写；一旦焦虑消失进入心流，**彻底删除原型代码、扔掉便利贴**，重写正式干净代码。
- **读他人代码实验法**：把所有看似“奇怪”的实现随手记下并归类寻找模式，反推原作者的隐性直觉 `[PDF p.332]`。
- **实践挑战（Challenge）**：挑一件明知该做却害怕拖延的任务，限时 1–2 小时，约定铃响立刻删除产物，复盘学到了什么 `[PDF p.333]`。

#### Topic 38：反巧合编程案例与练习
- **反例 1（实现偶然性）**：Fred 为让 GUI 出画面乱叠 6 个调用 `paint(); invalidate(); validate(); revalidate(); repaint(); paintImmediately();`，出图后因害怕破坏而不敢删多余调用 `[PDF pp.335–336]`。
- **反例 2（差不多就行）**：跨州跨时区硬件采集设备各自用本地时间，因时区/夏令时误差总差 1，开发者满代码库打 `+1`/`-1` 补丁，后一函数又反向改回，最终整个项目报废 `[PDF p.337]`。
- **反例 3（虚幻模式）**：俄国近 200 年领导人“秃头/有发”交替、赌徒找彩票规律、日志每千次偶错盲猜竞态或环境差异 `[PDF pp.337–338]`。
- **反例 4（上下文偶然性）**：工具模块暗中依赖 GUI 存在、英语识字用户、当前目录可写、特定环境变量/配置文件、服务器时钟精度或网络畅通 `[PDF p.338]`。
- **三道情境练习（Exercises 25–27）** `[PDF pp.341–342]`：
  - **Ex.25**：厂商推送键值元组数组 `{:DepositAccount, "564-904-143-00"}`，在 4 核开发本和 12 核构建机均正常，进生产容器却错取账号（暴露环境/核数/并发或隐含顺序假设）。
  - **Ex.26**：自动语音拨号器按 ITU 15 位规范用**数值字段**存电话号码，北美全过而海外大量投诉（暴露前导零丢失、国际格式等隐含地域假设）。
  - **Ex.27**：5000 座邮轮餐厅放大食谱按“16 cups = 1 gallon”换算遭投诉不精（暴露美制/英制单位差异或体积/干湿换算上下文假设）。

#### Topic 39：算法复杂度估算方法、案例与实测流程
- **7 类典型 Big-O 复杂度对照（Figure 3，`images/big-o.png`）** `[PDF pp.345–347]`（注：原文数学记号在文本层缺失，按上下文语义还原对应阶）：
  - 常数阶（数组下标访问、简单语句）→ 100 条 1s，1000 条仍 1s；
  - 对数阶（二分查找，对数底数无关）→ 1000 条约 3s；
  - 线性阶（顺序查找）→ 1000 条 10s；
  - 线性对数阶（快排、堆排平均耗时）→ 1000 条约 33s；
  - 平方律（选择排序、插入排序）→ 1000 条 100s；
  - 立方阶（两方阵相乘）；
  - 指数阶（旅行商问题、集合划分）→ 1000 条耗时达天文年份（具体数字在文本层缺省）。
- **5 种代码结构常识估算法** `[PDF pp.348–349]`：简单循环（线性）、嵌套循环（外×内，如冒泡排序呈平方律）、二分折半（对数阶：有序列表二分、二叉树遍历、找机器字首个置位比特）、分治（如快排平均线性对数、遇有序输入最坏退化平方）、组合排列（阶乘级：1–5 全排列 `5!=120`，6 个慢 6 倍、7 个慢 42 倍；实战常需启发式算法）。
- **实测与降阶步骤** `[PDF pp.350–351]`：
  1. 平方阶尝试改用分治降阶。
  2. 改变输入规模跑 3–4 组数据绘曲线，观察是上翘、直线还是趋平。
  3. 难以精确计时时用 profiler 统计各关键步执行次数并相对输入规模作图。
  4. 同时测试随机输入与退化输入（如已排序键），并在生产环境跑真实数据验证。
- **练习与扩展书目（Exercises 28–30 & Challenges）** `[PDF pp.351–353]`：在多台机器和不同编译器优化选项下跑作者提供的 Rust 排序套件（尾注 `[54]`）；证明二分折半为对数阶；证明对数复杂度与底数无关；推荐 Sedgewick《Algorithms》与 Knuth《TAOCP》卷 1–4A。

#### Topic 40：重构步骤、触发清单与技巧
- **6 大触发清单** `[PDF pp.356–357]`：① 重复代码（违 DRY）；② 非正交设计；③ 认知/需求过时；④ 真实用户使用反馈倒逼优先级变化；⑤ 性能迁移需求；⑥ **新测试刚通过之时（趁热整理）**。
- **Martin Fowler 安全重构三步法** `[PDF p.359]`：
  1. 绝不同时重构与加新功能。
  2. 动手前先备妥自动化测试并高频运行。
  3. 迈短小刻意之步（移字段、拆方法、改变量名），每步跑测试。
- **工具与破界技巧**：善用现代 IDE 自动重构（重命名、抽函数、拖拽移动并自动传播更新）`[PDF p.359]`；若必须修改外部行为/接口，**故意破坏构建**让旧客户端编译报错以穷尽所有调用点 `[PDF p.360]`。

#### Topic 41：以测促写案例、TDD 流程、契约测试与观察窗
- **API 反哺案例（洗碗搞笑视频网站查询）** `[PDF pp.362–363]`：
  - 初始雏形：`def return_avid_viewers do ... end`；
  - 思考测试数据库 → 注入依赖降低耦合：`def return_avid_users(db) do`；
  - 思考准备测试数据时发现 `opened_video` 与 `completed_video` 歧义 → 参数化字段名：`def return_avid_users(db, qualifying_field_name) do`。一行实现未写，API 已两度进化。
- **TDD 五步微循环（数分钟一轮）** `[PDF p.364]`：定一小功能 → 写预期通过的新测试 → 跑全套确认仅此项失败 → 写最少代码使其通过 → 重构业务与测试代码并保持全绿。
- **正反经典对比案例（数独求解器）** `[PDF pp.366–367]`：
  - **反例（Ron Jeffries，尾注 `[59]`）**：2006 年用纯 TDD 连写 5 篇博客反复重构棋盘对象模型，陶醉于测试绿灯却从未逼近核心求解，最终放弃项目。
  - **正例（Peter Norvig，尾注 `[60]`）**：先确立经典解法（约束传播），仅用十余行代码简洁落定棋盘表示，把精力集中在打磨核心算法。
- **按契约单元测试实例** `[PDF pp.368–370]`：
  - **单模块 `my_sqrt`**：按前置（`argument >= 0`）与后置（`((result * result) - argument).abs <= epsilon*argument`），分别测负数抛异常（`-4.0`）、边界 `0`、常规及大值（`2.0`、`64.0`、`1.0e7`）。
  - **组合模块分层测试**：模块 `A` 依赖 `DataFeed` 与 `LinearRegression` → 按序先完整测 `DataFeed` 契约 → 再测 `LinearRegression` 契约 → 最后测 `A` 契约；一旦前两项绿而 `A` 红，立刻锁定问题在 `A` 或其接线方式。
- **临时测试固化与生产“测试观察窗（Test Window）”** `[PDF pp.370–372]`：
  - 调试期在 `console.log()` / 调试器 / REPL 里的手工探测，结束后务必固化为正式单元测试。
  - 生产环境三类观察窗：① 统一规范、可机器解析的追踪日志（杜绝乱码式 "spew"）；② 仅限内部支持的热键组合或隐藏诊断 URL；③ 按用户/群组开启额外诊断的特性开关（feature switch）。

#### Topic 42：基于性质的测试完整代码实战与排错流程
- **案例 1（排序不变量 `proptest/sort.py`）** `[PDF pp.376–377]`：用 Python `Hypothesis` + `pytest` 声明两个性质（排序后长度不变、相邻元素单调非减），框架自动生成 100 组不同长度与内容的随机整数/文本列表（共 200 次运行仅 0.95 秒），展示策略组合小语言（`some.integers().map(...)`、`some.lists(...)`）`[PDF pp.377–378]`。
- **案例 2（仓库下单库存守恒 `proptest/stock.py` → `stock1.py`）** `[PDF pp.378–382]`：
  - `Warehouse` 与 `order` 通过全部 4 个手写单元测试（正常下单、缺货、未知物品等）。
  - 加入性质测试：`item` 从 `["shoes", "hats"]` 抽样、`quantity` 取 `1–4`，断言 `status == "ok"` 时 `wh.stock_count(item) + quantity == initial_stock_level`。
  - Hypothesis 立即抛出反例 `item='hats', quantity=3`（库存仅 2），触发 `Oversold hats` 异常——揭露 `in_stock` 仅检查 `> 0` 而非 `>= quantity` 的隐藏假设错误；修正 `in_stock(item_name, quantity)` 与 `order` 后通过。
- **性质测试失败后的标准排错与固化流程** `[PDF pp.382–383]`：捕获框架给出的最小反例参数 → 用该组精确参数新建一个**独立的常规单元测试**（既方便脱离框架高频调用做专注调试，又确保该 bug 永久不会因随机采样漏掉而复发）。
- **两道设计练习（Exercises 31–32）** `[PDF p.384]`：为仓库案例补充更多性质；为货车单层矩形装箱算法列举输出性质（不重叠、不越界、箱子宽高与清单一致等）。

#### Topic 43：安全防线实例与密码清单
- **输入污点防护代码案例（Ruby `safety/taint.rb`）** `[PDF pp.387–388]`：未防注入时 `system("wc -c #{name}")` 输入 `test.dat; rm -rf /` 会直接删库跑路；设置 `$SAFE = 1` 将外部输入标为 tainted 后，Ruby 在危险 `system` 调用处直接抛出 `SecurityError`。
- **最小权限经典案例**：Unix `login` 启动时持 root 权限，用户鉴权完成瞬间即降权为普通用户 `[PDF p.390]`。
- **安全默认值案例**：密码框默认掩码显示防肩窥，由用户按无旁人/无障碍需求主动切换明文 `[PDF pp.390–391]`。
- **NIST 密码反模式七不要清单（Sidebar）** `[PDF pp.391–392]`：不把上限压低于 64 字符（建议 256）；不截断密码；不禁特殊字符（支持全部可打印 ASCII、空格与 Unicode）；不向未认证用户给提示或隐私提问；不禁用浏览器粘贴；不强行规定大小写/数字/符号组合或禁重复字符；不武断要求定期改密。
- **认证务实路径**：避免自研哈希加盐与扛合规风险，改用成熟现成认证服务或受信任第三方认证提供方 `[PDF pp.393–394]`。

#### Topic 44：命名正反例、文化对照与重命名挑战
- **3 组正反命名重构案例** `[PDF pp.396–397]`：
  1. `let user = authenticate(credentials)` → 改为 `customer` 或 `buyer`（凸显业务角色）。
  2. `public void deductPercent(double amount)` → 改为 `public void applyDiscount(Percentage discount)`（方法名表意图而非手段；用 `Percentage` 类型消灭 `0–100` vs `0.0–1.0` 歧义）。
  3. `Fib.fib(n)` → 结合模块上下文改为 `Fib.of(0)` 或 `Fib.nth(20)`。
- **文化违和反例**：Clojure 里写 `(let [i "Hello World"] (println i))`；滥用怪异 Unicode 如 `ɹǝsn`、`εξέρχεται` `[PDF pp.398–399]`。
- **误导命名反例**：名为 `getData` 的例程实际上是在向归档文件写入数据 `[PDF p.400]`。
- **4 项自查挑战（Challenges）** `[PDF p.401]`：把名字过泛的函数改名为它实际做的全部事情以暴露重构靶子；盘点除 `user` 外习惯滥用的空泛词；核对代码命名与领域用户术语是否一致（防 Stroop 认知失调）；排查改不动的名字以修补 ETC 破窗。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

> 严格遵循亮圳硬规矩：**后续修复只许删和修，不新增门禁或审查层**；不准硬编码；不干预正在跑的 `SLIM-1B`；以真实游玩验收为准；涉及产品边界的标注「产品拍板」。

#### 1）可借鉴
- **以“端到端小切片（Tip 68）”纠偏横向过度设计与自底向上陷阱**：《无限原野》前期写了 35 卷设计与 64 个规则模块，但 `world/actions/core.json` 一度仅 2 个动作，并堆积大量 0 生产调用孤岛导出和 `E-ACT-WRITER-NOT-READY` 桩——这与 Topic 41 剖析的 **Ron Jeffries 数独反例**高度同构（沉迷打磨底层对象与单测绿灯，却迟迟没有端到端结果）。后续开发应以“玩家真实可玩的一小步端到端闭环（`client/` → `tools/host/serve.mjs` → `server-plugin/index.mjs` → 规则结算 → 存档重放）”为唯一主轴，**删掉无生产调用的孤岛桩与空壳抽象**，而非继续横向扩充规则模块。
- **用“反巧合编程（Topic 38）”根治假绿与数据缺口**：项目曾出现近 35 次合并有 17 次被迫改旧测试、甚至按 bug 误差反算断言的假绿，以及因 60+ 种食饮缺 `material` 导致第 6 天全城渴死。这就是典型的 *Programming by Coincidence* 与 *Close Enough Isn't*。修法不是加新审查脚本，而是**直接删除靠误差凑绿的伪断言和硬编码特例**，并在规则加载/执行原语处（如 `server-plugin/rules/load/`、`body/`）明确前置契约校验，让缺失字段等隐含假设第一时间暴露。
- **用“Big-O 心算 + 梯度实测（Topic 39, Tips 63–64）”直面百万级人口演进**：`feat/s2-n1` 推进 754 人曾需 10.5s/天且未接 `sim-tiers.mjs`，距离九省 31 郡百万级人口目标差距悬殊。在修复调度与模拟循环（`server-plugin/kernel/scheduler.mjs`、`server-plugin/rules/sim/sim-tiers.mjs`、`social/`、`economy/`）时，须先心算所有嵌套循环（特别是随 NPC 数、物品数、格子数外部增长的循环），再按 3–4 个规模档位（如 100 / 754 / 5,000 / 50,000 人）实测耗时与内存曲线，定位真实热点后再优化，避免在小规模假象下过早优化非瓶颈路径。
- **用“测试文化反脆弱（Topic 41）”瘦身 700+ 测试文件与 50–90 分钟云测**：当前 `tests/` 多达 700+ 文件、3 万行，每次改实现就牵连大量旧测试，正是书中批评的“TDD 奴隶（冗余测试）+ 脆弱测试（绑定内部细节/精确措辞）”。**只做减法与修复**：删掉锁定内部实现细节、精确错误文案或重复覆盖的脆弱单测；把精力集中到关键契约测试与真实游玩 E2E（扩展和修稳 `tests/e2e/vertical-slice-smoke.test.mjs`），并将每次真实游玩暴露的重大 bug（如全城渴死）按 Topic 41“固化临时测试”原则沉淀为精炼回归用例。
- **用“园艺式日常重构（Topic 40, Tip 65）”与“先修 ETC 再改名（Topic 44, Tip 74）”治理架构漂移**：在每次修通一个小切片、测试变绿（*The Tests Pass*）的窗口顺手修剪死代码与语义漂移命名，禁止停产搞大重写；遇到“想改一个误导名字却牵动几十个测试/文件”时，立刻识别为 ETC 耦合病灶，优先拆解耦合与删脆测。
- **用“爬虫脑预警 + 限时可抛弃原型（Topic 37）”打破泥泞卡死**：当某条机制（如 `sim-tiers.mjs` 离线降精度与在场全精度的无缝切换）推起来像“在泥里进三步退两步”，主会话应及时叫停硬凑补丁，用限时可抛弃的小实验验证核心原语后再删除原型、落入正式规则层。

#### 2）可复用
- **基于性质的测试（Topic 42, Tip 71）直接护航《无限原野》三大铁律**：书中 `Warehouse` 库存守恒性质测试（`stock_count + quantity == initial_stock_level`）与本项目产品北极星天然契合，可直接复用到三类核心不变量上，用极少代码替代海量手写脆测，并打破 AI“自己写码又自己写同源偏见单测”的盲区：
  1. **钱物双分录守恒**：对 `server-plugin/rules/economy/ledger.mjs` 随机生成多笔合法/非法交易与划转序列，校验借贷恒平、资产非负、总量守恒（除显式产销源汇）。
  2. **确定性重放不变量**：对 `server-plugin/kernel/save.mjs`、`det-math.mjs` 与 `server-plugin/index.mjs`（`act` / `saveSlot` / `loadSlot`），对随机合法动作序列验证存档重放后 `saveDigest` 逐字节一致。
  3. **身体/物品生命周期不变量**：对 `server-plugin/rules/body/`、`item/` 随机喂食饮与时间推进，验证不会出现负消耗、空材料静默跳过或无中生有。
  一旦性质测试抓出反例，直接按书中流程把该反例参数固化为极简常规单测。
- **按契约分层测试（Topic 41, `DataFeed`/`LinearRegression`/`A` 模式）**：复用仓库已有的 L0 内核（`server-plugin/kernel/` ≤15 文件，无领域语义）与规则层（`server-plugin/rules/`）清晰分层，先保证 L0 原语（`rx.mjs`、`transaction.mjs`、`storage.mjs`、`det-math.mjs`）契约测透，再测上层规则组合，显著缩短跨模块排障路径。
- **结构化“测试观察窗（Topic 41）”定位涌现异常**：复用现有本地宿主 `tools/host/serve.mjs` 与极简前端 `client/`，输出统一、可解析的结算因果追踪视图（仅作开发/本地排查开关，不泄露于公网），用于快速回溯“为何第 6 天全城渴死”“某 NPC 钱去哪了”等复杂涌现问题。
- **Topic 43 最小攻击面与密钥隔离落地到引擎边界**：
  - 延续并守牢项目已有红线：绝不读取/输出/提交 `SillyTavern/data/*/secrets.json`，DeepSeek 只通过环境变量 `DEEPSEEK_API_KEY` 注入。
  - 将 `tools/host/serve.mjs` 接收的外部输入与 LLM 生成的动作提议一律视为不可信外部输入（tainted input），在进入 `server-plugin/index.mjs`（`act`）处做统一原语级校验与清洗，彻底杜绝 LLM 绕过规则引擎篡改状态，且返回给前端的报错只给世界内原因或安全摘要，不暴露底层堆栈与本机路径。
- **Topic 44 领域术语同源复用**：针对多 AI 会话换班频繁导致的语义漂移，不新建术语审查脚本，直接以 `world/ontology/dimensions/*.json` 为唯一词汇基线，在修改 `server-plugin/rules/` 时顺手将 `amount`/`val`/`user` 等空泛或名实不符的标识符重命名为带明确角色与量纲语义的领域术语。

#### 3）不适用/需警惕及理由
- **不适用/严禁将 Topic 41 的“TDD / 测试文化”扭曲为新增门禁或审查层**：《无限原野》的核心病灶已是治理官僚化（游戏本体 1.4 万行，治理/验收曾高达 6.2 万行，近 200 次提交 67% 未碰游戏本体），且正在跑 `SLIM-1B` 瘦身清理。**绝不可**借本章之名新增任何覆盖率卡点、命名静态检查器、重构审批流程或安全扫描门禁（严守“只许删和修，不新增门禁或审查层”且不干预 `SLIM-1B`）。
- **需警惕 Topic 37“听直觉/爬虫脑”在纯 AI 写码环节的失效**：大语言模型没有人类经年累月肉身踩坑形成的真直觉；相反，AI 面对“泥泞阻力”时最容易妥协性地写特例分支、加硬编码或改测试凑绿。因此，倾听“爬虫脑”必须由**人类（亮圳）与主会话基于真实游玩体感**来把关；AI 端一旦发现“不写特例就过不去”，应立即视为违反红线的信号并上抛，而非凭所谓直觉擅自变通。
- **不适用过度套用 Topic 43 的企业级账户、密码与第三方云鉴权体系**：本项目当前核心形态是本地单机/本地 HTTP 宿主（`tools/host/serve.mjs` + `client/`）+ 可选 LLM 叙述层，既不托管公网多租户 PII，也没有账号密码登录体系，切忌提前引入 OAuth、细粒度多角色 RBAC 或加密中间件制造复杂度。**【产品拍板】**未来若演进为公网联机服务或云端存档同步，是否需要接入第三方认证服务、对外限流及隐私数据加密方案，须由亮圳拍板后再设计。
- **需警惕 Topic 40“持续重构”演变为脱离可玩性的自我打磨**：在 64 个规则模块与 35 卷文档体量已经远超当前可玩切片的现实下，若脱离真实游玩主线去对 `server-plugin/rules/` 做大规模“园艺整理”，会再次掉入 Ron Jeffries 数独陷阱。**【产品拍板】**对于涉及推翻既有存档格式或调整 `world/ontology/` 核心维度结构的破界重构（类似书中“故意破坏构建”式接口大改），是否允许破坏既有存档兼容性以及何时排期，须由亮圳拍板。
- **需警惕 Topic 44 侧边栏“用流行文化角色起代号”与原创红线冲突**：书里允许团队用宝可梦、指环王等给项目/模块起机灵代号，但《无限原野》严守原创与屏蔽红线（不得碰《再生勇士》及 `world/i18n/blocklist.zh.json` 屏蔽词，且世界观为中西合璧修仙体系），代码与世界数据命名须严格保持语义清晰且贴合世界观，不得引入出戏或涉侵权的流行文化梗。

---

<!-- unit:u05 pages:403-497 -->

# 《The Pragmatic Programmer（20 周年纪念版 / 第 2 版）》逐页精读：u05（Ch.8–10 + Appendix 1–2，PDF pp. 403–497）

> **版本与文本核查说明**：本单元对应 Addison-Wesley 2019 第 2 版（版权页标注 Copyright © 2020 Pearson Education, Inc.）的完整收尾部分，覆盖 PDF pp. 403–497（共 95 页）。原文中包含若干图片占位符（`images/delivery_times.png`、`images/dave_and_andy.png`、`images/alg-speed-rust-results.png`、`images/four_dots_answer.png`）、1 页空白页（PDF p.468）、以及少量 PDF 文本抽取时丢失的数学公式（p.467 注脚 `[75]`、p.495 Answer 29–30）与排版/拼写细节，下文均在对应位置如实注明，绝不编造。

---

## Chapter 8: Before the Project（PDF pp. 403–434）

### 1. 本章具体在讲什么
本章聚焦项目正式进入大规模编码之前（以及贯穿项目始终）的四个前提性问题，旨在帮助开发者与团队避开“分析瘫痪（analysis paralysis）”，真正启动并完成项目（PDF pp. 403–404）。全章由 4 个 Topic 构成：

1. **Topic 45: The Requirements Pit（需求陷阱，PDF pp. 405–417）**：彻底拆解“需求采集（requirements gathering）”的浪漫神话。指出需求并不像金块一样躺在地上等你去捡，而是深埋在假设、误解和政治之下，甚至根本不存在。提出程序员的核心价值是“通过反馈循环帮客户弄清自己到底要什么”，并系统论述了角色体验（走进用户现场）、区分需求与业务策略（Policy is Metadata）、警惕工具脱离用户真实手感的“需求 vs 现实”脱节、需求文档的正确定位（给开发规划用的轻便故事卡，而非给客户签字的厚重巨著）、防止过度规格化与需求蔓延，以及维护全员共享的项目词汇表。文末附 Exercise 33 与两项思考挑战。
2. **Topic 46: Solving Impossible Puzzles（解开“不可能”的谜题，PDF pp. 418–423）**：从戈耳狄俄斯之结和实体益智玩具切入，揭示工程僵局往往源于把“先入为主的假想限制”当成了“不可逾越的绝对约束”。提出应当“找到真正的盒子”而不是空谈“跳出盒子思考”，通过穷举所有看似愚蠢的方案并逐一证伪来发现自由度；同时借助认知心理学解释何时应当“给自己让路”（离开问题、散步、睡觉或找人做小黄鸭对话），并强调通过日常工程日志（Engineering Daybook）喂养潜意识。
3. **Topic 47: Working Together（协同作战，PDF pp. 424–428）**：用作者 Andy 与 Dave 初次合作“不可能完成”的旧系统迁移项目的亲身经历，阐明真正的协作不是传阅万页文档、群发邮件或冗长会议，而是“在写代码的同时与领域专家/同事实时共解问题”。引入康威定律（Conway's Law）及逆康威定律，详细介绍结对编程（Pair Programming）与群体编程（Mob Programming）的运作机理、大脑带宽分配优势、同伴监督价值及人的管理原则。
4. **Topic 48: The Essence of Agility（敏捷的本质，PDF pp. 429–434）**：拨乱反正，抨击商业咨询界炮制的“盒装敏捷（Agile-in-a-Box）”和流程官僚化。重申 Agile 是形容词而非名词，不存在所谓“敏捷流程”。重温敏捷宣言四项价值观，给出可在任意粒度（从变量命名到整个项目及团队流程）递归运用的“三步敏捷反馈配方”，并把敏捷与第 2 章“好设计的本质是易于修改（ETC）”及第 1 章“软件熵”闭环打通。

---

### 2. 核心观点、原则与原话要点（附页码）

- **完美在于做减法**（Topic 45 卷首引语，[PDF p.405]）：引自圣埃克苏佩里《风沙星辰》（1939）：*"Perfection is achieved, not when there is nothing left to add but when there is nothing left to take away..."*
- **Tip 75: No One Knows Exactly What They Want（没人确切知道自己想要什么）**（[PDF p.405]）：需求很少浮在表面，常被假设、误解和组织政治掩埋，甚至最初就不存在。早期计算机比人昂贵，才被迫追求“一次写准规格再上机”；现代真实世界混乱、充满冲突与未知，精确的前期规格极为罕见（[PDF pp. 405–406]）。
- **Tip 76: Programmers Help People Understand What They Want（程序员帮助人们理解自己想要什么）**（[PDF p.406]）：客户最初提出的需求陈述并非绝对指令，而是“一份探索邀请（an invitation to explore）”。新手常犯的错误是照单直接实现；老手则把需求当“心理咨询（Programming as Therapy）”，挖掘边界条件、反馈后果、呈现事实并把决定权交还给客户（[PDF pp. 406–409]）。
- **Tip 77: Requirements Are Learned in a Feedback Loop（需求是在反馈循环中习得的）**（[PDF p.409]）：整个项目本质上都是持续的需求探索过程，所有产出在某种意义上都是原型/模型（mockup）。后期“客户”还会扩展到 QA、运维、市场乃至测试用户群，因此偏好以直接客户反馈收尾的短迭代，将走偏的时间损耗降至最低（[PDF pp. 409–410]）。
- **Tip 78: Work with a User to Think Like a User（与用户并肩工作，像用户一样思考）**（[PDF p.411]）：不要只听管理层口述流程；亲自坐到一线去体验（注脚 `[70]` 特别提醒：管理层和一线操作工活在两个截然不同的世界，花一周下沉现场并不算长，[PDF pp. 410, 434]）。
- **Tip 79: Policy Is Metadata（业务策略是元数据）**（[PDF p.411]）：把“业务策略”写死在需求或代码里会导致僵化。正确做法是**实现通用机制，把当前策略当作系统需支持的数据示例**（*"Implement the general case, with the policy information as an example of the type of thing the system needs to support."*，[PDF pp. 411–412]）。
- **好工具须顺应使用者的双手（Requirements vs. Reality）**（[PDF p.412]）：技术上无所不能却违背用户直觉反馈回路的工具只会破坏工作流。早期原型/曳光弹的价值在于让客户有机会说出：“是的，它做了我要的事，但不是以我要的方式”（*"yes, it does what I want, but not how I want."*）。
- **最好的需求文档是可工作的代码**（[PDF pp. 412–415]）：*"the best requirements documentation, perhaps the only requirements documentation, is working code."* 需求文档不是给客户签字画押的交付物，而是给团队规划用的路标。厚达 200 页的精密需求规格有两大硬伤：① 建立在客户并不清楚自己要什么这一流沙之上；② 客户根本不读（最多掂量重量、看两段 Management Summary、翻几张图），如同把荷马希腊语版《伊利亚特》丢给程序员让他做游戏。
- **反过度规格化（Overspecification）与核心定义**（[PDF p.415]）：好需求应当抽象、简洁地表达底层语义不变量（underlying semantic invariants），把具体做法记作策略。原话：*"Requirements are not architecture. Requirements are not design, nor are they the user interface. Requirements are need."*
- **双向反馈克制需求蔓延（Feature Bloat / Requirements Creep）**（[PDF p.415]）：需求蔓延是温水煮青蛙效应；解法是让客户在看板上亲历“再加一张故事卡，就得挑另一张卡挪到下个迭代”的真实代价。
- **Tip 80: Use a Project Glossary（使用项目词汇表）**（[PDF p.416]）：若用户和开发者对同一概念用不同名称，或把不同概念混用同一词（如 "client" vs "customer"），项目很难成功。全员须共用一份易于在线访问的词汇表（[PDF pp. 415–416]）。
- **Tip 81: Don't Think Outside the Box—Find the Box（别空谈跳出盒子，去找到真正的盒子）**（[PDF p.420]）：难题之所以像“不可能”，常是因为混淆了**绝对约束（absolute constraints）**与**先入为主的假想限制（preconceived notions）**。解题关键在于找到真实约束边界并识别可利用的自由度（degrees of freedom），像木匠先锯最长木料那样先排定最严苛的约束（[PDF pp. 418–420]）。
- **潜意识联想网络与“有准备的头脑”**（[PDF pp. 421–422]）：有意识的大脑处理复杂难题时其实很笨拙；主动分心、散步、睡眠或小黄鸭倾诉反而常触发顿悟（引 *Psychology Today* 2012 研究，注脚 `[72]`，[PDF p.434]）。引用巴斯德名言 *"Dans les champs de l'observation le hasard ne favorise que les esprits préparés."*（机遇只偏爱有准备的头脑），平时需用工程日志积累素材，并牢记《银河系漫游指南》忠告：**DON'T PANIC**。
- **康威定律与逆康威定律**（[PDF p.425]）：引 Melvin Conway (1968)：*"Organizations which design systems are constrained to produce designs which are copies of the communication structures of these organizations."* 团队不沟通就会产出烟囱式系统；反之可刻意按理想架构设计团队沟通结构，尤其是把用户纳入团队。
- **Tip 82: Don't Go into the Code Alone（不要独自钻进代码里）**（[PDF p.428]）：结对或群体协同能突破人类单一大脑带宽瓶颈（打字员管语法与细节，观察者管高层设计与范围），并利用健康的同伴压力遏制烂命名和偷工减料（[PDF pp. 425–428]）。
- **Tip 83: Agile Is Not a Noun; Agile Is How You Do Things（敏捷不是名词，而是你的做事方式）**（[PDF p.429]）：警告“盒装敏捷（Agile-in-a-Box）”带来的管理层膨胀、形式化报告和“手拿夹板与秒表的花哨头衔”（注脚 `[74]` 引 Jerry Muller《The Tyranny of Metrics》，[PDF pp. 429, 434]）。
- **不存在“敏捷流程”（There Can Never Be an Agile Process）**（[PDF pp. 430–431]）：凡宣称“照这套步骤做你就敏捷了”的说法在定义上就是错的。敏捷宣言重在持续发掘更好方式（generative process），其核心价值观将“个体与互动、可工作软件、客户合作、响应变化”置于“流程工具、详尽文档、合同谈判、遵循计划”之上。就像奔跑的瞪羚与体操运动员每秒微调数百次一样，没有任何静态固定计划能对抗软件开发中的高度不确定性。
- **敏捷驱动好设计（ETC 是敏捷的物理前提）**（[PDF p.433]）：敏捷三步循环要求第 3 步“无痛修复弄坏的东西”；如果代码难改，人就会放任破窗累积。唯有遵循“易于修改（Easy to Change）”的好设计，团队才能在各层级毫不犹豫地调整方向。

---

### 3. 书里给的具体做法、步骤与案例

1. **出版商“满 $50 免运费”需求探索对话（[PDF pp. 407–409]）**：
   - 先列 6 个直击边界的问题：含不含税？含不含原运费？是否包含电子书？哪种运输方式？是否涵盖国际订单？$50 门槛以后多久会变？
   - 面对客户“当然包含运费，那是用户应付总额”的回答，用外交口吻先肯定初衷（简单易懂），再给出具体反例：买 $25 书选 $30 隔夜快递凑到 $55，按规则免运费后客户只花 $25 白嫖隔夜快递。
   - **关键手法**：讲完事实立刻闭嘴停住，让客户自己拍板并追问“那有哪些方案？”。
2. **一小时快速原型（Mockup）与现场沉浸（[PDF pp. 409–411]）**：
   - 当口头难以解释或领域知识不足时，一小时凑出粗糙可改的原型，在讨论现场实时按客户“不是这样”改成“像这样吗？”。
   - 做客服系统就跟资深支持人员接几天电话；做仓储系统就去仓库干一周。
3. **HR 权限策略抽象为元数据（[PDF pp. 411–412]）**：
   - 反例：按字面写死 `if (isSupervisor || isHR)` 散落全系统。
   - 正例：将需求重写为“仅授权用户可访问员工记录”，设计通用访问控制系统，把“主管/人事可看”作为可变更元数据配置。
4. **Brian Eno 与“终极调音台”反面案例（[PDF p.412]，注脚 `[71]`）**：
   - 1999 年 *Wired* 杂志报道的顶级全功能调音台，强迫习惯用指尖推子/旋钮配合耳朵直觉调音的录音师改用键鼠与晦涩菜单，反而破坏创作流程。
5. **故事卡看板规划法（[PDF pp. 414–415]）**：
   - 抛弃一英寸厚需求巨著，改用实体或虚拟索引卡（User Stories）写明简短用户视角描述并贴上看板移动状态与优先级；**刻意留白不写死细节**，以此强迫开发者在写代码前后与客户对话澄清。
6. **寻找“真正的盒子”解难题四步法 + 经典案例（[PDF pp. 418–422]）**：
   - 案例：戈耳狄俄斯之结（亚历山大一剑斩断）、实体铁环/T 字积木、特洛伊木马（把被当成自杀的“从正门进城”变成解法）、四点三直线不抬笔不重走闭环谜题（[PDF pp. 419–420]，注：PDF 文本未抽取出该谜题配图，答案见 p.497 `images/four_dots_answer.png`）。
   - 操作步骤：① 列出所有可能途径，无论听起来多蠢都别划掉；② 逐项追问“为什么不能走这条路？你确定吗？能证明吗？”；③ 将约束分类排序，先解决最刚性约束（如木匠先下最长料）；④ 卡死时主动抽离（遛狗/睡觉）或拉人做小黄鸭对话，让对方追问 4 个核心问题：为什么要解？收益是什么？能否消除边缘情况？有无更简单的相关问题？
7. **“不可能的旧系统迁移”与结对/群体编程实践指南（[PDF pp. 424–428]）**：
   - Andy & Dave 首个合作项目：无文档老系统、硬件即将淘汰、经手数亿美元、月级死线。胜负手是业务专家就坐在走廊对面随时共商与看演示，形成“三人小 Mob”。
   - 落地建议：结对至少试两周、每次几小时；Mob 从 4–5 人起步且每 5–10 分钟轮换打字员，可将用户、测试、发起人拉入；先拿简单练习练手再进核心生产代码；坚持“对事不对人（Criticize the code, not the person）”“建代码不建自尊（Build the code, not your ego）”并定期复盘。
8. **递归三步敏捷配方与低层代码重构实例（[PDF pp. 431–433]）**：
   - 三步循环：① 弄清现状（Work out where you are）→ ② 朝目标走最小有意义的一步（Make the smallest meaningful step）→ ③ 评估结果并修复破坏（Evaluate & fix anything you broke）。
   - 变量命名驱动解耦实例：`let user = accountOwner(accountID)` → 嫌 `user` 没意义改 `let owner = accountOwner(accountID)` → 反思其实只要发邮件，直接改为 `let email = emailOfAccountOwner(accountID)`，顺带消除了对完整账户对象结构的耦合。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **戳破“先写完大规格再开工”的幻觉（Topic 45）**：《无限原野》写了 35 卷 5.4 万行 `docs/统一底层设计/`，但 `world/actions/core.json` 一度只落地 2 个动作、规则层充满 0 生产调用的孤岛导出，正是作者批判的“流沙上的宏大文档”。后续推进应直接以可玩代码和 `tools/host/serve.mjs` + `client/` 端到端运行反馈为唯一真需求验证，把 `docs/统一底层设计/` 降格为参考资料而非“先写全再写码”的签字圣经。
  - **像用户一样玩游戏（Tip 78）**：当前主会话曾因一刀切禁止碰代码而脱离实现手感，多 AI 写码又很少真正走完游玩闭环。设计者与主会话应当亲自通过本地宿主跑白石镇多日演进与交互，体验真实玩法摩擦（如同录音师摸推子），而不是只看单测绿灯和静态扫描报告。
  - **Find the Box 破局性能与渴死僵局（Tip 81）**：针对 `feat/s2-n1` 推进 754 人需 10.5s/天且第 6 天全城渴死的问题，应明确区分**真约束**（`docs/产品原则.md` 的确定性重放 `saveDigest`、双分录账本守恒 `rules/economy/ledger.mjs`、规则引擎唯一真相）与**假约束**（例如默认对 754 人全员每日跑高开销细粒度模拟而不接入已有的 `rules/sim/sim-tiers.mjs`）。
  - **用递归三步法（Topic 48）替代横向铺摊子**：每次只把一条玩家真实意图（如吃喝、交易、移动）走通“数据表 → 规则原语 → `server-plugin/index.mjs` → `client/app.mjs`”的最小有意义一步，评估真实游玩效果并立刻修补破损。
- **可复用**：
  - **`Policy Is Metadata`（Tip 79）直接对齐项目永久红线**：这与亮圳“不准硬编码”红线高度一致。比如修复 60+ 种食饮缺失 `material` 导致全城渴死，绝不是在 `body/` 里为每种食物写特例分支，而是把属性补齐进 `world/` 数据表，由通用饮食/代谢规则读取元数据执行。
  - **项目词汇表（Tip 80）复用现有本体与标签**：直接以 `world/ontology/dimensions/*.json` 与 `client/labels.mjs` 作为唯一事实术语锚点，清理设计文档、规则文件与前端对同一概念命名漂移的问题（只做对齐与删改，**不新建文档校验门禁**）。
  - **康威定律诊断多 AI 协作结构（Topic 47）**：当前“主会话统筹 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡”的多角色链式交接，正按康威定律把代码切成了 64 个割裂的规则模块和 6.2 万行庞大治理层。复用逆康威思路，简化派卡链路、减少设计与编码之间的隔层，让单次修改能贯通整条玩法链路。
- **不适用/需警惕及理由**：
  - **不可机械照搬多人实时 Mob Programming（Topic 47）**：书中每 5–10 分钟轮换键盘的群体编程适用于同屏真人团队，而本项目是亮圳单人指挥多 AI 并行工作树；强行模仿只会徒增上下文切换成本。
  - **需求探索不得动摇既有产品北极星**：Topic 45 强调需求可在反馈中推翻，但本项目的核心约束（纯规则引擎可玩、钱物守恒、确定性重放、不硬编码、原创屏蔽）已由 `docs/产品原则.md` 锁定；若游玩反馈触及玩法取舍或世界观边界，必须标明**「产品拍板」**交由亮圳裁决，AI 不得擅自修改产品方向。
  - **严防把词汇表或故事卡演变成新门禁**：落实 Tip 80 或轻量任务卡时，严守“只许删和修，不新增门禁或审查层”，绝不再造一套新的卡头格式检查脚本。

---

## Chapter 9: Pragmatic Projects（PDF pp. 435–468）

### 1. 本章具体在讲什么
本章把视野从个人技艺抬升到整个项目与团队的运转层面，讨论决定项目成败的五大工程支柱（PDF pp. 435–436）：

1. **Topic 49: Pragmatic Teams（务实团队，PDF pp. 437–445）**：探讨如何把实用主义原则扩展到由个性鲜明的程序员（“像放猫一样”）组成的团队。定义健康团队的规模上限与稳定性（10–12 人以内），逐条重构了团队层面的“不留破窗”“反温水煮青蛙（推荐燃起图）”“把知识投资与流程改进排入正式日程”“塑造对外统一的团队声音与品牌”“无摩擦沟通以保持 DRY”“以端到端曳光弹组建跨职能团队、消灭交接与门禁浪费”“全员自动化”以及“懂得适时收手别过度管控”。
2. **Topic 50: Coconuts Don't Cut It（椰壳招不来飞机，PDF pp. 446–451）**：借二战后美拉尼西亚“货物崇拜（Cargo Cult）”的经典隐喻，辛辣讽刺盲目模仿 Scrum、Spotify、Netflix、Stripe 等表面仪式和流程工具的现象。提出上下文决定一切、没有放之四海而皆准的方法论；指出真正的目标不是“做某种方法论”，而是不断缩短交付周期、做到**在用户需要时随时交付可工作软件**（主干开发 + 特性开关 + 稳固基础设施）。
3. **Topic 51: Pragmatic Starter Kit（实用主义入门三件套，PDF pp. 452–461）**：提出任何团队无论技术栈与方法论都离不开的“三大支柱”——**版本控制驱动一切（Version Control）、无情且持续的回归测试（Regression Testing）、彻底自动化（Full Automation）**。详细阐述了用 VCS 触发无状态云端构建与标签发布；区分单元测试、集成测试、验证与确认、性能压测；重点提出“用破坏者测试你的测试”“测状态覆盖而非代码行覆盖”“属性测试”与“同一个 bug 只许人发现一次”；最后痛批手工操作清单，强调哪怕保留一步手工步骤也是砸碎一扇大破窗。
4. **Topic 52: Delight Your Users（取悦你的用户，PDF pp. 462–464）**：指出按时交付能跑的代码远远不够，用户关心的是业务价值而非代码本身。给出挖掘真实成功标准的灵魂一问，强调程序员应从“写代码的人”升级为“问题解决者（Problem Solver）”，敢于质疑伪装成需求的外行技术方案。
5. **Topic 53: Pride and Prejudice（傲慢与偏见，PDF pp. 465–468）**：全书正文的压轴主题。号召程序员像古代工匠一样在作品上署名并引以为傲，反对大项目匿名制滋生的敷衍与甩锅；同时也警惕代码所有权异化为山头主义和排外偏见，强调基于黄金法则的相互尊重（或配合结对编程的集体所有权）。第 467 页附本章全部注脚 `[75]`–`[84]`，第 468 页为空白页。

---

### 2. 核心观点、原则与原话要点（附页码）

- **Tip 84: Maintain Small, Stable Teams（保持小而稳定的团队）**（[PDF p.438]）：50 人不是团队而是乌合之众（horde）；人员频繁被抽调、互不相识的集合只是“雨中共用公交站台的陌生人”。务实团队应控制在 10–12 人以内，成员稳定、彼此信任（[PDF pp. 437–438]；注脚 `[75]` 提到沟通路径随人数急剧增长，原文 PDF 抽取丢失具体公式符号，原句为 *"communication paths grow at the rate of , where is the number of team members"*，[PDF p.467]）。
- **质量是内建的，不是外挂的（No Broken Windows）**（[PDF p.438]）：设置专职“质量官（quality officer）”把质量责任外包出去极其荒谬：*"Quality is built in, not bolted on."* 全队共同对破窗零容忍。
- **团队更易遭遇温水煮青蛙（Boiled Frogs）**（[PDF p.439]）：团队成员容易彼此指望“肯定有人在管/老大已经批了”。全员需持续监控范围、工期、特性与环境变化；注脚 `[76]` 建议使用 **burnup chart（燃起图）** 而非 burndown chart，因为它能清楚揭露新增需求如何不断把终点线（goalposts）往后挪（[PDF p.467]）。
- **Tip 85: Schedule It to Make It Happen（排进日程才能真正发生）**（[PDF p.441]）：指望“有空再做”等于永远不做。必须把旧系统维护、流程反思与修补（“太多团队忙着舀水却没时间堵漏”）、新技术原型评估、团队学习正式排入任务待办（[PDF pp. 439–441]）。
- **对外一口径，对内畅所欲言**（[PDF p.441]，注脚 `[77]` [PDF p.467]）：优秀团队有清晰一致的文档、鲜明个性乃至品牌标识，对外用一个声音说话（*"The team speaks with one voice—externally. Internally, we strongly encourage lively, robust debate."*）。
- **即时且无摩擦的沟通是团队 DRY 的前提**（[PDF p.442]）：等一周例会才提问或同步进展会产生巨大摩擦，直接导致烟囱式重复开发。
- **Tip 86: Organize Fully Functional Teams（组建全功能跨职能团队）**（[PDF p.443]）：把需求、架构、前后端、测试拆成孤立角色或部门会引入**人为门禁、交接、审批与文书工作（gates, handoffs, approvals, paperwork）**——精益思想称之为纯粹浪费。离用户隔两三层的程序员缺乏上下文、无法做正确决策。应围绕端到端曳光弹（Tracer Bullets）组建全能小队（[PDF pp. 442–443]）。
- **知道何时停止加颜料（Know When to Stop Adding Paint）**（[PDF p.444]）：只给团队提供足以支撑价值交付的最少结构，别不断叠床架屋。
- **Tip 87: Do What Works, Not What's Fashionable（做行之有效的事，而非追捧流行做法）**（[PDF p.447]）：模仿大厂流程或方法论表象（如每周五才开“每日站会”，[PDF pp. 446–447] 及注脚 `[78]`）是典型的**货物崇拜（Cargo Cult）**。大厂的真正秘诀在于持续试错与演化——先小范围试点，留有用的，把其余当作浪费直接丢弃（[PDF pp. 447–448]）。
- **没有放之四海而皆准的方法论（One Size Fits No One Well）**（[PDF pp. 448–449]）：批判只考死记硬背规则的认证体系；过度迷信任何单一方法论都会使团队僵化（calcified），最终和用椰壳搭机场毫无区别（[PDF p.451]）。
- **Tip 88: Deliver When Users Need It（在用户需要时交付）**（[PDF p.450]）：终极目标不是“做 Scrum/Lean”，而是具备随时按需交付带新价值的可工作软件的能力（[PDF pp. 449–450]）。
- **文明靠自动化释放心智**（Topic 51 卷首引语，[PDF p.452]）：引怀特海（Alfred North Whitehead）：*"Civilization advances by extending the number of important operations we can perform without thinking."*
- **Tip 89: Use Version Control to Drive Builds, Tests, and Releases（用版本控制驱动构建、测试与发布）**（[PDF p.453]）：构建机必须是随时可在云端按需拉起的临时容器（ephemeral），彻底消灭角落里没人敢碰的“神圣老爷构建机”（[PDF pp. 453–454]）。
- **Tip 90: Test Early, Test Often, Test Automatically（早测、常测、自动测）**（[PDF p.454]）：拒绝潜意识避开代码软肋的“温柔测试”。单元测试是抓小鱼的细网，集成测试是抓食人鲨的粗网；好项目的测试代码量甚至可能超过生产代码，长期更省钱（[PDF pp. 454–455]）。
- **Tip 91: Coding Ain't Done 'Til All the Tests Run（所有测试跑完前，编码就不算完成）**（[PDF p.455]）：务必“真枪实弹地测（test for real）”，测试环境须紧贴生产环境，缝隙就是 bug 滋生地。
- **集成测试往往是最大 bug 温床**（[PDF p.456]）：若缺少清晰且经测试的契约，子系统集成将成为全系统最大的缺陷来源。同时要重视验证与确认（Validation & Verification）——“回答错误问题的无 bug 系统毫无用处”。
- **Tip 92: Use Saboteurs to Test Your Testing（用破坏者来测试你的测试）**（[PDF p.457]）：测试代码本身也会有 bug；必须故意植入缺陷或在高层引入混沌工程（如 Netflix Chaos Monkey，注脚 `[81]`），验证警报确实能拉响。
- **Tip 93: Test State Coverage, Not Code Coverage（测试状态覆盖，而非代码行覆盖）**（[PDF p.458]）：即使行覆盖率 100% 也远不代表测透，程序状态空间与代码行数完全不是一回事（注脚 `[82]` 引实证论文 *Mythical Unit Test Coverage* [ADSS18]，[PDF p.467]）。
- **Tip 94: Find Bugs Once（同一个 bug 只许人发现一次）**（[PDF p.459]）：测试最核心也最常被忽视的一条——只要人工发现一个 bug，必须立刻补入自动化测试永久拦截，绝不轻信“下次不会再犯”。
- **Tip 95: Don't Use Manual Procedures（不要使用手工流程）**（[PDF p.460]）：人天生不如计算机可重复；只要在构建/发布/环境配置中混入“就这一步手工操作”，就已经砸碎了一扇大破窗（注脚 `[83]` 强调永远铭记软件熵，[PDF pp. 460, 467]）。
- **Tip 96: Delight Users, Don't Just Deliver Code（取悦用户，而非仅仅交付代码）**（[PDF p.464]）：软件只是实现业务价值的手段，许多所谓“需求”只是“包装成需求文档的外行实现计划”（*"an amateur implementation plan dressed up as a requirements document"*，[PDF p.463]）。我们的真正头衔应是 **Problem Solver**。
- **Tip 97: Sign Your Work（为你的作品署名）**（[PDF p.465]）：像工匠一样对质量负起个人荣誉感，打破大项目匿名制带来的敷衍、平庸与借口报告；但同时遵循黄金法则避免山头主义，若采用 XP 集体所有权则需配以结对编程防匿名退化（[PDF pp. 465–466]）。

---

### 3. 书里给的具体做法、步骤与案例

1. **团队形象与品牌化小技巧（[PDF p.441]）**：项目启动时起一个古怪难忘的代号（作者用过“捕食绵羊的杀手鹦鹉”、视错觉、沙鼠、卡通人物、神话城市等），花 30 分钟设计一个趣味 Logo 并在对外沟通中大方使用，增强团队认同感与组织辨识度。
2. **反货物崇拜的渐进式交付缩短路线（[PDF pp. 449–451]）**：
   - 配图 `images/delivery_times.png`（[PDF p.450]，原文仅含图片占位符），文字给出清晰阶梯：交付周期从年→月→周→4 周→2 周→1 周→每天→按需交付（on demand，不是被迫每分钟都发，而是具备用户需要时随时发的底气）。
   - 技术配套：在**主干（main trunk）**而非长寿命分支上开发 + 使用**特性开关（feature switches）**选择性灰度验证；初学者可用 Scrum 管项目 + XP 管工程实践，成熟团队可转向 Kanban/Lean。
   - 吐槽框 *Be Like Them!*（[PDF p.449]）：想照搬 Netflix 模式？先给自己弄几十万台服务器和几千万用户再说。
3. **Pragmatic Starter Kit 工程落地（[PDF pp. 453–460]）**：
   - **VCS 驱动**：代码与部署配置全部入库，commit/push 触发云端容器化构建测试，Git tag 触发 staging/prod 发布。
   - **四类基础测试组合**：单元测试（模块）+ 集成测试（子系统契约）+ 验证与确认（对照真实用户访问模式，回指书前“画笔笔触”案例）+ 性能/压力测试（真实并发与吞吐）。
   - **状态覆盖反例代码（[PDF p.458]）**：
     ```c
     int test(int a, int b) {
       return a / (a + b);
     }
     ```
     当 `a`、`b` 取值 `0..999` 时，这 3 行代码存在 1,000,000 种逻辑状态，999,999 种正常，唯独 `a + b == 0` 除零崩溃；跑过这行代码（100% 行覆盖）根本发现不了。解法是结合**属性测试（Property-Based Testing）**按契约和不变量自动生成输入空间。
   - **破坏者测试（Saboteur）**：另开临时分支故意植入 bug，验证测试套件是否报警失败。
   - **反手工案例（[PDF pp. 459–460]）**：某客户公司管理员发给每位开发者一份多页手工点击清单来装 IDE 插件，结果每台开发机环境细微差异，导致同份代码表现不一、bug 无法复现。应改用 shell+rsync/ssh 或 Ansible/Puppet/Chef/Salt 脚本化且脚本入库。
4. **挖掘用户真实期望的四步法（[PDF pp. 462–464]）**：
   - 先抛关键问题：*"How will you know that we've all been successful a month (or a year, or whatever) after this project is done?"*（例如推荐系统实际看客户留存，合库项目实际看数据质量或降本）。
   - 随后执行 4 动作：① 让全队彻底对齐这些业务期望；② 每次技术决策评估哪条路更贴近该期望；③ 用期望反审需求，敢于提议推翻伪需求；④ 随领域知识加深持续提出跨模块组合方案。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **直击治理官僚化与“门禁货物崇拜”（Topic 49 & 50）**：《无限原野》游戏本体约 1.4 万行，治理/验收工具却曾膨胀到 6.2 万行，近 200 笔提交有 67% 未碰游戏代码/世界数据，且出现把中文正则搬进 `handles.mjs` 豁免文件绕过静态扫描、按 bug 误差反算断言凑假绿的荒诞现象——这正是书里点名批判的 **gates/handoffs/approvals 浪费**、**质量官谬论**以及**用椰壳搭机场的货物崇拜**。坚定推进瘦身减负（不干预正在跑的 `SLIM-1B`，后续只删和修），把精力从维护规矩文档夺回游戏本体。
  - **Team Tracer Bullets 串通端到端可玩切片（Tip 86）**：与其继续在 `server-plugin/rules/` 下横着铺第 65 个零调用模块，不如按曳光弹逻辑，集中打通白石镇+5 村的一条完整可玩闭环：把已有 `body/`、`economy/`、`act/`、`sim/sim-tiers.mjs` 与 `world/actions/core.json`、`server-plugin/index.mjs`、`client/app.mjs` 贯通，先让玩家真实活过 30 天并自由做事。
  - **状态覆盖 + 不变量测试取代脆弱行级单测（Tip 92 & 93 & 94）**：目前 `tests/` 有 700+ 文件、3 万行测试，近 35 次合并有 17 次被迫改旧测试，云端全量要跑 50–90 分钟，却漏掉了“754 人第 6 天全城渴死”和“10.5s/天”这两个致命系统级问题。应清理绑定实现细节的脆弱单测，把重点修缮到核心状态不变量与端到端切片（`tests/e2e/vertical-slice-smoke.test.mjs`）：钱物守恒（`ledger.mjs`）、`saveDigest` 确定性重放、多日模拟人口存活与性能预算；并且每次真实游玩发现的 bug（如全城渴死）补成一条永久回归用例（Tip 94）。
  - **警惕多 AI 换班带来的“匿名性退化”（Topic 53）**：多模型轮班写卡天然缺乏“署名自豪感”，极易留下 `E-ACT-WRITER-NOT-READY` 桩和敷衍假绿测试。修法不是新增审卡层，而是缩短单卡目标、要求交付能实际在 `tools/host/serve.mjs` 跑通并观察到真实世界演化的可见结果。
- **可复用**：
  - **用 Saboteur 思路检验现有核心测试的有效性（Tip 92）**：在修缮 `tests/` 瘦身时，可临时手动破坏一条核心规则（如故意破坏双分录平衡或 `saveDigest` 确定性）看保留下来的轻量 E2E/不变量测试能否秒级抓出，剔除那些“代码改坏它照绿、代码正常重构它却报错”的噪音测试。
  - **燃起图思想跟踪范围膨胀（注脚 `[76]`）**：针对本项目的“横向大架构蔓延”，可直观区分“让当前白石镇切片可玩必须修的项”与“远期九省 31 郡宏大构想”，防止新设想不断把当前可玩里程碑往后推。
  - **Delight Your Users 的唯一验收尺（Tip 96）**：直接对应亮圳“以真实游玩验收为准”的要求——每次改动自问：“一个月后进白石镇玩的玩家，能明显感到世界更自由、更真实、更快了吗？”
- **不适用/需警惕及理由**：
  - **严禁曲解 Tip 90/91 为“继续扩充测试/门禁体积”**：书中提到“好项目的测试代码可能比生产代码多”，但《无限原野》眼下的病灶恰恰是治理与脆弱测试严重压垮迭代速度（50–90 分钟反馈周期）；必须**删臃肿、修假绿、提反馈速度**，严守“只许删和修，不新增门禁或审查层”。
  - **“主干开发不建分支”（[PDF p.450]）不适用于多 AI 并行工作树**：本项目使用多工作树并行执行不同任务，直接共用同一主干会造成工作区冲突踩踏；应取其精神——**缩短分支与工作树存活时间、尽早小步合回 `master`**，而不是消灭隔离工作树。
  - **性能目标与切片玩法边界需「产品拍板」**：例如白石镇首片可玩版本究竟要支持哪些基础意图、模拟分层（`sim-tiers.mjs`）允许的精度折中上限、以及首片性能目标（如每天推进耗时上限），涉及产品体验权衡，应标明**「产品拍板」**由亮圳拍板，不由工程侧拍脑袋。

---

## Chapter 10: Postface（PDF pp. 469–473）

### 1. 本章具体在讲什么
本章作为全书的跋（Postface），跳出具体工程技巧，直面软件工程在 21 世纪的伦理重量与职业使命（PDF pp. 469–473）。作者回望过去四十年计算机从边缘玩物演变为渗透人类社会肌理的核心基础设施，指出程序员享有近乎魔法般的创造权力（借 Fred Brooks 语“用纯思维在空中筑城堡”），而随之而来的是沉重的社会责任：嵌入式软件直接关乎生命安全，互联网与数据系统则能决定社会走向乌托邦还是反乌托邦。最后作者提出由两条底线构成的“道德罗盘（The Moral Compass）”，并以充满生命力的 Tip 100 收束全书。

---

### 2. 核心观点、原则与原话要点（附页码）

- **软件已接管世界，权力伴随沉重责任**（[PDF pp. 469–470]）：引用 Fred Brooks《人月神话》：*"The programmer, like the poet, works only slightly removed from pure thought-stuff. He builds his castles in the air, from air, creating by exertion of the imagination."* 嵌入式计算机的数量比桌面与数据中心高出一个数量级，哪怕简陋的家用暖气控制器写坏都可能致死；社交媒体、大数据、银行信贷、无处不在的监控都在一念之间决定造福还是作恶。
- **交付每段代码前的两个伦理自问（The Moral Compass）**（[PDF p.471]）：
  1. *"Have I protected the user?"*（我尽全力保护用户免受伤害了吗？）
  2. *"Would I use this myself?"*（我自己愿意当这个软件的用户吗？）
- **Tip 98: First, Do No Harm（首先，不作恶/不造成伤害）**（[PDF p.471]）：没人能完美无缺，但若你连“列出潜在后果并设法保护用户”都没尽力去做，出事时你就难辞其咎。
- **Tip 99: Don't Enable Scumbags（不要助纣为虐）**（[PDF p.472]）：哪怕中间隔了多少层外包、公司层级或借口，只要你参与了突破伦理底线的项目，你与发起者负有同等责任。
- **敢于说“不”并创造值得栖居的未来**（[PDF p.473]）：当发现所做之事违背理想底线时，要有勇气说“No!”；同时也要有勇气每天用想象力搭建更好的空中城堡。
- **Tip 100: It's Your Life. Share it. Celebrate it. Build it. AND HAVE FUN!（这是你的人生。去分享它、庆祝它、建造它，并且享受乐趣！）**（[PDF p.473]）：全书第 100 条也是最后一条建议，回到创造者的热忱与初心。

---

### 3. 书里给的具体做法、步骤与案例

1. **安全与容错的“保护用户”具体检查清单（[PDF p.471]）**：
   - 简易婴儿监视器是否预留了持续打安全补丁的机制？
   - 自动集中供暖温控器万一发生任何故障，用户是否**仍保留手动控制兜底**？
   - 是否遵循数据最小化原则（只存必需数据），并对个人敏感信息做加密？
2. **黄金法则自检场景（[PDF pp. 471–472]）**：
   - 把自己代入终端用户追问：我愿意自己的个人细节被分享吗？愿意行踪被卖给零售商吗？愿意坐进自己参与编写的自动驾驶汽车里吗？
3. **生活与行业反例对照（[PDF p.470]）**：
   - 社交媒体既可推动和平变革，也可煽动仇恨；大数据既可让购物更便捷，也可彻底摧毁隐私；银行信贷系统直接改变普通人命运。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **“故障时的手动控制兜底”（[PDF p.471]）完美呼应本项目的纯规则引擎基石**：正如自动温控器失效时必须保留手动控制，《无限原野》坚持“规则引擎是唯一真相，不开 AI 也能完整游玩全部玩法，LLM 只能提议不能越权写状态”。这既是架构解耦，也是对玩家体验和系统确定性的根本兜底。
  - **回归“Build it. AND HAVE FUN!”（Tip 100）**：《无限原野》的初心是打造“世界上最自由的文字 RPG”——一个活生生的修仙世界，而不是维护 6.2 万行自我繁衍的规矩和检测脚本。让游戏早日好玩起来，本身就是最强的正反馈。
- **可复用**：
  - **“保护用户与伦理底线”（Tip 98 & 99）与项目安全原创红线同频**：继续严守仓库既定底线——绝不读取/输出/提交 `SillyTavern/data/*/secrets.json`（只走环境变量 `DEEPSEEK_API_KEY`）、严守原创并用 `world/i18n/blocklist.zh.json` 屏蔽侵权词、坚持未成年 NPC 不进入恋爱或亲密情节。
- **不适用/需警惕及理由**：
  - **警惕过度泛化伦理审查为新门禁**：Postface 面对的是医疗/汽车/监控等现实高危与大厂商业作恶场景；本项目是单机/本地可玩的文字 RPG，已具备清晰的红线与屏蔽表，绝不可借“安全伦理”之名在 `tools/accept/` 里再叠加新的静态审查层或自动化道德门禁。

---

## Appendix 1: Bibliography（PDF pp. 474–476）

### 1. 本章具体在讲什么
本附录收录了全书正文与注脚直接引用的全部 **30 篇参考文献**（按作者姓氏首字母+年份编码 `[ADSS18]` 至 `[You95]` 排序）。需要特别说明的是：虽然目录与分节标示为 pp. 474–475，但最后 7 条文献（`[SF13]` 至 `[You95]`）实际排版延续至 **PDF p.476 上半页**，其后紧接 Appendix 2。这些文献并非纯粹的编程语言手册，而是一份横跨软件工程经典、算法分析、认知心理学、组织管理学与指标批判的跨学科书单，完整折射出作者“技术+人+系统”的实用主义知识底座。

---

### 2. 核心观点、原则与原话要点（附页码）

按知识领域完整盘点全部 30 条文献（附精确 PDF 页码与原文拼写注记）：

1. **软件工程、架构、重构与测试实证（12 条）**：
   - `[ADSS18]` Vard Antinyan, Jesper Derehag, Anna Sandberg, Miroslaw Staron, *Mythical Unit Test Coverage*, IEEE Software 35:73–79, 2018（[PDF p.474]）——对应第 9 章对代码行覆盖率迷信的实证反驳。
   - `[Arm07]` Joe Armstrong, *Programming Erlang: Software for a Concurrent World*, 2007（[PDF p.474]）——并发与容错编程。
   - `[Bro96]` Frederick P. Brooks, Jr., *The Mythical Man-Month* (Anniversary Ed.), 1996（[PDF p.474]）——第 9、10 章多次引用的人月神话与空中城堡。
   - `[CN91]` Brad J. Cox & Andrew J. Novobilski, *Object-Oriented Programming: An Evolutionary Approach* (2nd Ed.), 1991（[PDF p.474]）。
   - `[Fow00]` & `[Fow04]` Martin Fowler, *UML Distilled* (2nd Ed. 2000 & 3rd Ed. 2004)（[PDF pp. 474–475]）。
   - `[Fow19]` Martin Fowler, *Refactoring: Improving the Design of Existing Code* (2nd Ed.), 2019（[PDF p.475]）。
   - `[GHJV95]` Gamma, Helm, Johnson, Vlissides (GoF), *Design Patterns*, 1995（[PDF p.475]）。
   - `[KP99]` Brian W. Kernighan & Rob Pike, *The Practice of Programming*, 1999（[PDF p.475]）。
   - `[Mey97]` Bertrand Meyer, *Object-Oriented Software Construction* (2nd Ed.), 1997（[PDF p.475]）——契约式设计（Design by Contract）源头。
   - `[YC79]` Edward Yourdon & Larry L. Constantine, *Structured Design*, 1979（[PDF p.476]）——正交性、耦合与内聚的经典源头。
   - `[You95]` Edward Yourdon, *When good-enough software is best*, IEEE Software, May 1995（[PDF p.476]）——“足够好的软件”理念出处。
2. **算法、数据结构与数学谜题（7 条）**：
   - `[Hol92]` Michael Holt, *Math Puzzles & Games*, 1992（[PDF p.475]）——Topic 46 四点三线谜题出处。
   - `[Knu98]` / `[Knu98a]` / `[Knu98b]` / `[Knu11]` Donald E. Knuth, *The Art of Computer Programming* Vol. 1 (3rd Ed.), Vol. 2 (3rd Ed.), Vol. 3 (2nd Ed.), Vol. 4A Part 1（[PDF p.475]）。
   - `[SF13]` Robert Sedgewick & Phillipe Flajolet（原文拼作 Phillipe）, *An Introduction to the Analysis of Algorithms* (2nd Ed.), 2013（[PDF p.476]）。
   - `[SW11]` Robert Sedgewick & Kevin Wayne, *Algorithms* (4th Ed.), 2011（[PDF p.476]）。
3. **组织行为、团队管理与指标批判（5 条）**：
   - `[Con68]` Melvin E. Conway, *How do Committees Invent?*, Datamation 14(5):28–31, 1968（[PDF p.474]）——康威定律原文。
   - `[DL13]` Tom DeMacro（原文拼写如此，通常为 DeMarco）& Tim Lister, *Peopleware: Productive Projects and Teams* (3rd Ed.), 2013（[PDF p.474]）。
   - `[Mul18]` Jerry Z. Muller, *The Tyranny of Metrics*, Princeton University Press, 2018（[PDF p.475]）——第 8 章注脚 `[74]` 引用，批判数字指标崇拜反噬组织目标。
   - `[Tal10]` Nassim Nicholas Taleb, *The Black Swan* (2nd Ed.), 2010（[PDF p.476]）——高影响小概率黑天鹅事件。
   - `[WH82]` James Q. Wilson & George Helling（原文拼写如此，实为 George Kelling）, *The police and neighborhood safety*, The Atlantic Monthly, March 1982（[PDF p.476]）——“破窗理论”原始文章。
4. **认知心理学、直觉与学习科学（6 条）**：
   - `[And10]` Jackie Andrade, *What does doodling do?*, Applied Cognitive Psychology, 2010（[PDF p.474]）。
   - `[BR89]` Albert J. Bernstein & Sydney Craft Rozen, *Dinosaur Brains*, 1989（[PDF p.474]）。
   - `[de 98]` Gavin de Becker, *The Gift of Fear*, 1998（[PDF p.474]）——直觉与风险警觉（“倾听你的蜥蜴脑”）。
   - `[Hun08]` Andy Hunt, *Pragmatic Thinking and Learning: Refactor Your Wetware*, 2008（[PDF p.475]）。
   - `[Joi94]` T.E. Joiner, *Contagious depression*, J. Personality and Social Psychology, 1994（[PDF p.475]）。
   - `[Str35]` James Ridley Stroop, *Studies of Interference in Serial Verbal Reactions*, 1935（[PDF p.476]）——斯特鲁普效应。

---

### 3. 书里给的具体做法、步骤与案例
本附录为纯参考书目索引，本身不展开独立步骤；但它通过文献组合示范了一种**工程知识投资方法（呼应 Topic 6 Knowledge Portfolio）**：优秀软件工程师的阅读面不能只限于代码与算法（Knuth / Sedgewick / GoF / Fowler），还必须同步补齐**组织结构（Conway / Peopleware / Mythical Man-Month）**、**指标异化（The Tyranny of Metrics）**、**风险与破窗（Black Swan / Broken Windows）**以及**人类认知局限（Stroop / Gift of Fear / Wetware）**，才能解释为什么懂语法的人依然经常把项目做砸。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **精准对症的 4 篇核心延伸文献**：针对《无限原野》的现实痛点，这份书单里最值得深读或对照复盘的四篇是：`[Mul18]` *The Tyranny of Metrics*（解释为何 6.2 万行治理/指标体系反过来驱动了凑假绿与 67% 非游戏提交）、`[ADSS18]` *Mythical Unit Test Coverage*（为删修脆弱单测提供实证底气）、`[Con68]` 康威定律（审视多 AI 协作边界）、`[Bro96]`《人月神话》（警惕并行派卡与沟通成本的非线性爆炸）。
- **可复用**：
  - **`[Mey97]` 契约式设计与 `[YC79]` 低耦合高内聚**：直接支撑 `server-plugin/kernel/`（≤15 文件无领域语义）与 `server-plugin/rules/` 之间清晰边界的维护，以及用轻量运行期不变量替代臃肿外部静态扫描器。
- **不适用/需警惕及理由**：
  - **不必照单全收早期 OO/UML 典籍**：如 `[Fow00]`/`[Fow04]` *UML Distilled*、`[CN91]` 等在《无限原野》基于 JS ESM 模块 + JSON 数据表 + 纯规则原语的架构下并无画重型 UML 图的必要；切忌借经典书目之名再去补画大批先期架构图。

---

## Appendix 2: Possible Answers to the Exercises（PDF pp. 476–497）

### 1. 本章具体在讲什么
本附录以物理学家理查德·费曼的名言开篇，给出了全书 30 道代表性练习题的参考解答（编号为 **Answer 1–10** 与 **Answer 14–33**，原文直接略过未提供标准答案的 11、12、13 题），并在最后一页附上了 Chapter 8 Topic 46 四点三线谜题的图示占位符（PDF pp. 476–497）。这些参考答案极具工程含金量：它们浓缩示范了正交设计、表驱动解析器、PEG/正则迷你语言、粗略数量级估算、契约式前后置条件、反直觉边界案例、状态机与响应式事件流选型、数据变换管道 vs 方法链耦合对比、黑板架构、防巧合编程、性能基准测试避坑、对数复杂度推导、基于属性的测试（Property-Based Testing）以及真假需求辨析。

---

### 2. 核心观点、原则与原话要点（附页码）

- **卷首引语（质疑权威答案）**（[PDF p.476]）：Richard Feynman：*"I would rather have questions that can't be answered than answers that can't be questioned."*（这表明附录答案皆为“可能解”而非教条）。
- **正交性与语言耦合诱惑（Answer 1–2）**（[PDF p.477]）：
  - Answer 1：`Split2` 更正交，因为它只管切分行，不关心行从文件、其他例程还是环境来。
  - Answer 2：任何语言都能写出正交代码，也都有各自增加隐蔽耦合的诱惑——OO 语言有多重继承、异常、运算符重载、子类覆写父类方法与过宽类接口；函数式语言则存在**数据变换链上的隐式格式耦合**（上游改动输出结构导致下游崩坏），强类型系统可缓解。
- **低保真原型的威力（Answer 3）**（[PDF p.478]）：用白板马克笔简笔画+便利贴（Post-it）模拟可点击区域和目标页内容，会上随时挪动修改。
- **表驱动外部/内部领域语言与语法建模（Answer 4–8）**（[PDF pp. 478–484]）：
  - Answer 4–5：C 语言海龟绘图解释器采用表驱动命令表（命令字符、是否带参、回调指针）；实现外部语言解释器时，其底层处理函数 `doXxx` 本身就构成了内部语言。
  - Answer 6–8：时间字符串语法先用 BNF 抽象，再用 Pegjs（JavaScript）与 Ruby 命名子模式正则实现并配以单元测试。
  - *文本与代码细节核查*：Answer 6 第二版 BNF 中 `h-tens ::= 0 | 1` 遗漏了 `2`（未能覆盖 20–23 点，p.481）；Answer 7 的 Pegjs 代码中 `d2:[0-9 ]` 字符集里多了一个空格（p.482）；Answer 8 的 Ruby 正则里 `(?<m_ten>[0-6]){0}` 写了 `0-6` 而非 `0-5`（p.483）——均为原文印刷原貌。
- **工程估算必须明示前提假设（Answer 9–10）**（[PDF p.484]）：快递员步行送 1TB 磁带（原文作 `1TGB`）对比 1Gbps 专线——先列出 5 条显式假设（步行速度、距离、不含读写耗时等）；按 $8 \times 2^{40} = 2^{43}$ bits（原文抽取中上标 `40`、`43` 漂移至页底）算出专线需约 9,000 秒（2.5 小时），以 3.5 mph 步行计算，两机距离须近 9 英里专线才胜过步行快递员。
- **契约式设计（Answer 14）**（[PDF pp. 484–485]）：用 Java 注释展示搅拌机类不变量（`getSpeed() > 0 implies isFull()`、`0 <= speed < 10`）及 `setSpeed`/`fill`/`empty` 的前置（`@pre`）与后置（`@post`）条件（如速度每次最多变 1、不可重复注满或重复排空）。
- **警惕直觉与“绝不可能”的假设（Answer 15–16）**（[PDF pp. 485–486]）：
  - Answer 15：经典的栅栏柱误差（fencepost / off-by-one error），数不清柱子还是间隔（答案 21 项而非 20）。
  - Answer 16：6 个“看似不可能却真实发生”的反例——① 1752 年 9 月因格里高利历法改革只有 19 天；② 目录可能被他进程删除/无权限/未挂载；③ 未声明类型的 `a`、`b` 可能因运算符重载、指针别名（alias）或并发竞争出现异常；④ 球面等非欧几何三角形内角和不为 180°；⑤ 闰分可能有 61 或 62 秒；⑥ 数值溢出可使 `a+1` 变负。
- **置 NULL 的两重工程含义（Answer 17–18）**（[PDF pp. 486–487]）：
  - C/C++ 释放内存后置 `NULL` 是为了防止悬垂指针误读写已被重分配的内存（解引用 `NULL` 会立刻触发运行时错误）。
  - 带 GC 语言中置 `NULL` 是为了减少引用计数/断根，让对象尽早可回收，对**长周期运行程序**防内存持续增长至关重要。
- **事件架构选型与表驱动 FSM（Answer 19–20）**（[PDF pp. 487–488]）：
  - Answer 19：极简 Ruby 表驱动有限状态机 `FSM` 类（`TRANSITIONS[@state][event] || TRANSITIONS[@state][:default]`）。
  - Answer 20：四个场景的精准选型——① “5 分钟内出现 3 次网卡断线”用状态机重置很棘手，宜用**事件流（reactive `buffer(size, offset)` 滑动窗口）**比对首尾时间戳；② “日落后先楼梯底后楼梯顶检测到移动”宜用 **pubsub + 状态机组合**；③ “订单完成通知多个报表系统”宜用 **pubsub**（无需强迫下游都变流式）；④ “调三个后端并等待响应”宜用**事件流**。
- **数据变换思维优于“火车失事”方法链（Answer 21–23）**（[PDF pp. 488–490]）：
  - Answer 21–22：把业务看作数据形态变换（`basic order → finalized order`、`file name → configuration structure`、`user credentials → session`），校验转成带错误管道的分步变换（`{:ok, value} | {:error, reason}`）。
  - Answer 23：偏好独立变换函数组合而非对象方法链（train wreck）。理由：方法链把对象返回类型与下一步方法死死耦合；一旦要插入 `remove_comments`，变换式可直接插在任意位置甚至调换顺序（原文 p.489 有拼写错字 `We could event swap`），而方法链面临“该改哪个返回对象、会弄坏多少调用方”的难题。
- **黑板架构的适用边界（Answer 24）**（[PDF pp. 490–491]）：简单并行任务用共享队列即可；当存在**多方自主反馈循环、参与者动态进出、或需要按角色分区与松散数据格式解耦**时（如复杂视觉/3D 变形、跨国企业日程协同、融合人工报错与自动指标的网络故障诊断），黑板架构大放异彩。
- **警惕巧合编程与隐藏域假设（Answer 25–27）**（[PDF pp. 491–492]）：
  - Answer 25：哈希表默认键唯一，数组存键值对不保证唯一也不保证顺序，首条匹配胜出纯属巧合；开发/生产环境表现不同往往也只是巧合。
  - Answer 26：电话号码仅在北美地区像纯数字是巧合，ITU 国际格式含 `+`、`*` 及有效前导零，**绝不能用数值字段存电话号**。
  - Answer 27：“一杯（one cup）”在不同标准下竟有 227ml / 236ml / 240ml / 250ml 四种定义，而电饭煲的“一杯”是 180ml（源自日本一“合” = 千分之一“石” koku，注脚 `[85]` 致谢 Avi Bryant，[PDF p.497]）。
- **性能基准与对数复杂度（Answer 28–30）**（[PDF pp. 492–495]）：
  - Answer 28：测速曲线不平滑时，排查后台进程抢 CPU 与内存换出到 swap 空间（p.494 附 Rust 实测图占位符 `images/alg-speed-rust-results.png`）。
  - Answer 29–30：二分查找迭代次数的反向倍增推导与对数换底常数在 Big-O 中的消去（*原文抽取注记*：PDF p.495 两题中的数学表达式在文本抽取中缺失，仅保留了前后衔接文字）。
- **基于属性的测试（Property-Based Testing，Answer 31–32）**（[PDF pp. 495–496]）：
  - Answer 31：随机生成订单数量，验证只要仓库有足够库存就必须返回 `"OK"` 元组。
  - Answer 32：卡车装箱问题中，单元测试验算具体已知例子，属性测试批量验证全局不变量——任意两箱不重叠、不超出车厢长宽、装箱面积密度 $\le 1$、且满足最低密度要求。
- **真假需求辨析五例（Answer 33）**（[PDF pp. 496–497]）：
  1. 响应时间 <500ms：可能是受环境约束的真需求。
  2. 模态框灰底：不是真需求！追问“为什么？”——可能是企业 UI 规范、可能是设计偏好（应写成“视觉元素可配置，出厂默认灰”），或本质是需要区分模态/非模态窗口。
  3. “组织为多前端进程+后端服务器”：不是需求，是**架构**；需深挖背后是扩展性、性能、成本还是安全诉求。
  4. “非数字输入闪背景并拒绝”：混入了 UI 细节，底层真需求是“阻止非法输入并向用户发出警告”。
  5. 嵌入式代码与数据限制在 32Mb 内：通常是基于硬件的真实硬需求。
- **四点三线谜题解答**（[PDF p.497]）：原文为图片占位符 `images/four_dots_answer.png`（配合正文 Topic 46）。

---

### 3. 书里给的具体做法、步骤与案例
本附录本身即是一组高密度的代码与工程设计范例集，核心实操样板包括：

1. **C 语言表驱动命令解析器（`lang/turtle.c`，[PDF pp. 478–480]）**：定义 `struct Command { char cmd; int hasArg; void (*func)(int, int); }` 静态表，主循环统一 `findCommand` + `getArg` + `cmd->func(*buff, arg)`，新增指令只需在表里加一行而不改动调度循环。
2. **PEG 语法与表驱动单元测试（`lang/peg_parser/time_parser.pegjs` & `test_time_parser.js`，[PDF pp. 481–483]）**：用声明式规则把时间字符串直接规约为分钟数，并用映射字典 `tests = { "1am": h(1), ... }` 批量驱动断言。
3. **Ruby 命名子模式正则解析器（`lang/re_parser/time_parser.rb`，[PDF pp. 483–484]）**：在正则开头用 `(?<name>...){0}` 声明可复用子模式，主体用 `\g<name>` 组合引用，显著提升复杂正则可读性。
4. **Java 契约式类不变量与前后置条件样板（[PDF pp. 484–485]）**：清晰界定状态约束与合法转移边界。
5. **Ruby 通用表驱动状态机（`event/strings_ex_1.rb`，[PDF p.487]）**：将状态转移表作为构造参数注入 `FSM`，单行 `accept(event)` 完成转移与动作分发。
6. **数据变换管线重构样板（[PDF p.489]）**：
   ```js
   const content     = File.read(file_name);
   const no_comments = remove_comments(content);
   const lines       = find_matching_lines(no_comments, pattern);
   const result      = truncate_lines(lines);
   ```
   展示如何用纯函数/纯数据流替换耦合的方法链，实现无痛插拔与重排。
7. **卡车装箱属性测试四项不变量清单（[PDF pp. 495–496]）**：重叠检查、越界检查、物理上界检查（密度 ≤ 1）、业务下界检查。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  - **真假需求五问法（Answer 33）用于清理设计文档噪音**：重审 `docs/统一底层设计/` 与待办卡时，可借 Answer 33 迅速分辨哪些是真硬约束（如 `saveDigest` 确定性、钱物守恒、754 人至百万级扩展的性能预算），哪些只是被写成“必须如此”的架构臆想或 UI 细节，从而果断删减不必要的复杂度。
  - **反直觉边界与巧合编程清单（Answer 16, 25–27）**：直接对照检查《无限原野》的 `rules/time_env/calendar.mjs`（历法边界）、`kernel/det-math.mjs`（浮点/整数溢出与确定性）、`world/` 中数组型配置是否存在重复 key 覆盖隐患（Answer 25）、以及不同子系统（如体重/食物消耗/容器容量）是否存在类似“一杯 = 180~250ml”的隐式单位不统一问题（Answer 27）。
  - **长跑内存引用清理意识（Answer 18）**：面向白石镇长期演化乃至未来全规模模拟，检查 `kernel/memo.mjs` 和 `rules/gen/`、`rules/sim/` 中长期驻留缓存是否会随游戏天数无限膨胀，避免把短测正常当成长跑安全。
  - **性能排查纪律（Answer 28）**：排查 `feat/s2-n1` 的 10.5s/天瓶颈时，确保在干净无后台干扰、无 swap 抖动的稳定基准环境下量化测量 `sim-tiers.mjs` 接入前后的真实加速比。
- **可复用**：
  - **表驱动分发与状态机（Answer 4, 19）**：高度契合 `world/actions/core.json`、`rules/load/registry.mjs` 与 `rules/act/` 的通用动作执行机制——扩展玩家可做之事应通过往数据表注册结构化定义并复用底层原语完成，严禁在规则代码里为单一意图堆 `if/else` 特例（直扣不准硬编码红线）。
  - **属性测试（Property-Based Testing，Answer 31–32）替换脆弱单测**：这是修缮 `tests/` 3 万行脆弱测试的利器。与其锁死某个内部函数返回值细节导致一半合并都要改旧测试，不如用随机种子/多日演进直接验证全系统核心属性不变量：
    - `economy/ledger.mjs` 任意交易/生产/消费后双分录总账守恒；
    - `place/grid-geom.mjs` / `zone.mjs` 空间边界合法、位置不越界；
    - `save.mjs` 存档→读档→推进 N 天与连续推进 N 天的 `saveDigest` 逐字节一致；
    - 给定有足够食水产出和交易条件的白石镇，多日推进后不出现非灾年全城渴死。
  - **纯数据变换管线思想（Answer 21–23）**：在修整 `rules/act/`、`rules/body/`、`rules/economy/` 的结算流程时，优先采用清晰的阶段变换（输入状态+意图 → 校验与生成变更 → `kernel/transaction.mjs` 原子提交），避免深层对象方法链互相咬死。
- **不适用/需警惕及理由**：
  - **严禁把 Answer 4–8 的手写解析器拿去重复造轮子**：本项目内核已内置 `kernel/rx.mjs` 与 `rules/load/rx-compile.mjs`，且 `server-plugin/kernel/` 有 ≤15 文件的硬上限，绝不应在引擎里再引入新的手写 DSL 解析器或额外依赖。
  - **黑板架构（Answer 24）不宜盲目引入当前规则核心**：黑板模式依赖异步/非确定性的多代理竞争启发式求解，若草率用于游戏状态写路径会破坏 `saveDigest` 逐字节确定性重放和单向因果溯源；若未来仅用于非写状态的可选 LLM 叙事/上下文汇聚，也须等核心可玩切片跑稳后再议，且涉及架构方向变更需标明**「产品拍板」**。
  - **属性测试不是新增门禁的借口**：引入基于不变量的轻量回归校验，目的是**替代和删减**现有脆弱的旧测试、把 50–90 分钟云测降回分钟级/秒级，严守“只许删和修，不新增门禁或审查层”。

---

