# 《The Design of Design: Essays from a Computer Scientist》逐页精读骨架

- **作者**：Frederick P. Brooks, Jr.
- **来源**：`F:/dnd-tmp/books/the design of design.pdf`
- **实际版本**：Addison-Wesley 2010（ISBN 0-321-70204-2）Rakuten Kobo 试读样章
- **完整性与异常披露**：【残缺如实披露 + 合法官方样章补读】全书原版 421+ 页、6 篇 28 章。本地 PDF 仅为 45 页 Rakuten Kobo 试读样章（目录、序言、Ch.1–2 全、Ch.3 前 8 页至书 p.28 截断）；另从出版商 InformIT 官方页面合法获取免费样章 PDF（0201362988_sample.pdf）补读了完整第 6 章 Collaboration in Design（书 pp. 63–86）。第 3 章后半、第 4–5 章及第 7–28 章（含著名的第 19 章 Great Designers）全部缺失，本笔记严格只记录实际读到的合法正文与样章，绝不装作读过缺失章节。
- **阅读范围**：全部 3 个阅读单元（第 1 页至第 86 页，100% 逐页覆盖、无跳读）
- **完成时间**：2026-11-29 13:03 UTC

---

<!-- unit:u00 pages:1-36 -->

# 《The Design of Design: Essays from a Computer Scientist》精读笔记（u00：Front Matter / Preface / Ch. 1 / Ch. 2）

> **版本与残缺声明**：本书作者为 Frederick P. Brooks, Jr.，Addison-Wesley / Pearson Education 2010 年 3 月首印（ISBN-13: 978-0-201-36298-5）。当前文本为 **Rakuten Kobo 45 页试读样章，严重残缺**：仅包含完整目录、序言（Preface）、第 1 章全、第 2 章全，以及第 3 章前 8 页（至书 p.28 中途截断）；**第 3 章后半至第 28 章、致谢表、参考文献及索引全部缺失**。本单元 `u00` 仅覆盖 **PDF pp. 1–36**（书 pp. i–xvi 及书 pp. 1–19），对全书目录中未提供正文的第 3–28 章仅如实记录标题与页码，绝不臆测其正文内容。

---

## Front Matter、全书完整目录与序言（Preface）（PDF pp. 1–19 / 书 pp. i–xvi，含 Part I 扉页）

### 1. 本章具体在讲什么

本部分涵盖书前信息（作者简介、扉页、版权页、献词）、全书 6 篇 28 章完整目录（Contents）、作者序言（Preface，含 10 条章末注脚）以及第一篇《Models of Designing》的篇扉页，整体脉络如下：

1. **书前基础信息与封底意象 [PDF pp. 1–7]**：
   - 作者简介 [PDF p. 2] 交代了 Brooks 的履历：UNC-Chapel Hill 计算机科学 Kenan 讲席教授、“IBM System/360 之父”（先后任 System/360 开发项目经理及 OS/360 设计阶段软件项目经理，1985 年与 Bob Evans、Erich Bloch 共获美国国家技术奖章），早期担任 IBM Stretch 与 Harvest 架构师，1964–1984 年创立并主持 UNC 计算机系，曾任美国国家科学委员会（NSB）与国防科学委员会（DSB）委员，研究方向为计算机体系结构、交互式图形学与虚拟环境。
   - 版权页 [PDF p. 5] 注明本书受美国国家科学基金会（NSF Grant No. 0608665）支持，封面采用 John Constable 所绘索尔兹伯里大教堂（Salisbury Cathedral，由 Elias de Dereham 与 Nicholas of Ely 设计）画作——这一封面意象在序言注脚 1 中直接呼应全书核心母题“概念完整性”。献词 [PDF p. 6] 献给所有共享其设计冒险的家人、同事、朋友和建筑施工专业人士。
2. **全书完整目录骨架 [PDF pp. 8–9 / 书 pp. vii–viii]**（仅记录目录结构，以下第 3 章后半至第 28 章在样章中均缺失）：
   - **Preface**（书 p. ix）
   - **Part I: Models of Designing**（书 p. 1）：Ch. 1 The Design Question (3)；Ch. 2 How Engineers Think of Design—The Rational Model (13)；Ch. 3 What's Wrong with This Model? (21)；Ch. 4 Requirements, Sin, and Contracts (39)；Ch. 5 What Are Better Design Process Models? (51)。
   - **Part II: Collaboration and Telecollaboration**（书 p. 61）：Ch. 6 Collaboration in Design (63)；Ch. 7 Telecollaboration (89)。
   - **Part III: Design Perspectives**（书 p. 103）：Ch. 8 Rationalism versus Empiricism in Design (105)；Ch. 9 User Models—Better Wrong than Vague (113)；Ch. 10 Inches, Ounces, Bits, Dollars—The Budgeted Resource (119)；Ch. 11 Constraints Are Friends (127)；Ch. 12 Esthetics and Style in Technical Design (139)；Ch. 13 Exemplars in Design (153)；Ch. 14 How Expert Designers Go Wrong (167)；Ch. 15 The Divorce of Design (175)；Ch. 16 Representing Designs' Trajectories and Rationales (185)。
   - **Part IV: A Computer Scientist's Dream System for Designing Houses**（书 p. 201）：Ch. 17 Mind to Machine (203)；Ch. 18 Machine to Mind (219)。
   - **Part V: Great Designers**（书 p. 229）：Ch. 19 Great Designs Come from Great Designers (231)；Ch. 20 Where Do Great Designers Come From? (243)。
   - **Part VI: Trips through Design Spaces: Case Studies**（书 p. 257）：Ch. 21 Beach House "View/360" (259)；Ch. 22 House Wing Addition (279)；Ch. 23 Kitchen Remodeling (297)；Ch. 24 System/360 Architecture (313)；Ch. 25 IBM Operating System/360 (331)；Ch. 26 Book Design of *Computer Architecture: Concepts and Evolution* (347)；Ch. 27 A Joint Computer Center Organization: Triangle Universities Computation Center (355)；Ch. 28 Recommended Reading (367)。
   - 书末附 Acknowledgments (371)、Bibliography (375)、People Index (393)、Subject Index (401) 及 Credits and permissions (421)。
3. **序言（Preface）[PDF pp. 10–16 / 书 pp. ix–xv]** 分四小节展开：
   - **Who Should Read This Book? [PDF pp. 10–11 / 书 pp. ix–x]**：在《人月神话》35 年后拓宽视野，面向三类读者——各领域设计师（重点偏向软硬件设计师）、设计项目经理、设计研究者。
   - **Why Another Book on Design? [PDF pp. 11–12 / 书 pp. x–xi]**：从“造物之乐”切入，指出设计界最佳实践与平庸实践鸿沟巨大、返工占比极高，回顾系统化设计与 AI 替代设计的历史野心，并给出再写一本设计书的两大理由：二战后设计过程发生剧变却少被整体讨论；教学层面仍充满未解之谜。
   - **What Kind of Book? [PDF pp. 12–14 / 书 pp. xi–xiii]**：阐明本书定位——从建筑与机械等古老设计传统中汲取经验反哺计算机/软件设计；明确拒斥“设计科学”的幻象，写成带有鲜明个人立场的随笔集，并以房屋功能设计等案例作为全书共同参照系。
   - **Acknowledgments & Endnotes [PDF pp. 14–16 / 书 pp. xiii–xv]**：交代书名渊源（Gordon Glegg）、成书推动者（Ivan Sutherland 等）、NSF 资助、家人协力，同时借哈佛工学院院长 John H. Van Vleck 的历史故事警示“工程教育过度偏向应用科学、排挤设计教学”的钟摆失衡。
4. **Part I 扉页与空白页 [PDF pp. 17–19]**：PDF p. 17 为书 p. xvi 空白页；PDF p. 18 为 Part I 扉页“I Models of Designing”（对应目录书 p. 1）；PDF p. 19 为书 p. 2 空白页。

### 2. 核心观点、原则与原话要点（附页码）

1. **工程师的设计视角**：聚焦于实用性（utility）与有效性（effectiveness），但同时也看重效率（efficiency）与优雅（elegance）[PDF p. 10 / 书 p. ix]。
2. **封面索尔兹伯里大教堂的隐喻**：引用 Smethurst [1967] 指出，索尔兹伯里大教堂是除圣保罗大教堂外，英格兰唯一一座整个内部结构按“一人（或一个二人团队）的设计”不间断建成的教堂 [PDF p. 15 / 书 p. xiv，Endnote 1]——奠定全书对概念完整性的推崇。
3. **直觉与系统化缺一不可**：*"Systematic design excluding intuition yields pedestrian follow-ons and knock-offs; intuitive design without system yields flawed fancies."*（排斥直觉的系统化设计只会产出平庸的跟风和仿品；脱离系统的直觉设计只会产出漏洞百出的空想。）设计师的核心难题在于如何将两者熔铸一体 [PDF p. 10 / 书 p. ix]。
4. **项目经理必须“设计自己的设计流程”**：为避免灾难，设计项目经理必须将理论与一线实战经验结合来设计本项目的流程，既不能照搬过度简化的学术模型，也不能无视理论与他人经验而临时胡凑（jury-rigging）[PDF pp. 10–11 / 书 pp. ix–x]。
5. **警惕设计研究的窄化与“伪科学化”**：设计过程研究虽趋成熟，但论文题目越来越窄，大问题无人问津；对“严谨性”和“设计科学（a science of design）”的执念抑制了非社会科学范式的宏观反思 [PDF p. 11 / 书 p. x]。
6. **返工成本警报**：各设计领域在最佳实践、平均实践与半吊子实践之间存在巨大鸿沟；*"Much of design cost, often as much as a third, is rework, the correction of mistakes."*（设计成本的很大一部分——往往高达三分之一——是返工与纠错。）平庸设计浪费资源、破坏环境并削弱竞争力 [PDF p. 11 / 书 p. x]。
7. **造物是人类之乐（Subcreation）**：援引托尔金《On Fairy Stories》与《诗篇》50:10,12，指出“次创造（subcreation）”是人类纯粹的喜悦，设计本身就是快乐的 [PDF p. 11 / 书 p. x；PDF p. 15 / 书 p. xiv，Endnotes 2–3]。
8. **对 AI 替代原创设计的怀疑**：计算机与 AI 极大刺激了设计过程研究，人们曾寄望 AI 不仅接管常规设计的繁重杂务，还能产出超越人类视野的杰出设计（以 Herbert Simon《人工科学》为代表）；但 Brooks 明确判断这种希望 *"long delayed in realization and I think impossible"*（迟迟未能实现，且我认为不可能实现）[PDF pp. 11–12 / 书 pp. x–xi；PDF p. 16 / 书 p. xv，Endnote 5]。
9. **二战后设计过程的五大剧变**（却鲜被整体讨论）[PDF p. 12 / 书 p. xi]：
   - 复杂造物日益以**团队设计**为常态；
   - 团队经常**地理分散**；
   - **设计师与“使用”和“实现”日益割裂**（*"Designers are increasingly divorced from both use and implementation—typically they no longer can build with their own hands the things they design."*）；
   - 各类设计从图纸转向**计算机模型**；
   - **形式化设计流程**越来越多地被教授，并被雇主强制推行。
10. **设计过程研究的四阶段演进（Nigel Cross [1983]）**：1. 规定理想设计流程（Prescription）；2. 描述设计问题的内在属性（Description）；3. 观察设计活动的真实面貌（Observation）；4. 反思设计的基本概念（Reflection）[PDF p. 12 / 书 p. xi；PDF p. 16 / 书 p. xv，Endnote 6]。
11. **跨媒介存在不变的底层设计过程**：Brooks 横跨 60 年在五种媒介（计算机体系结构、软件、住宅、书籍、组织）中既做过主设计师也做过团队协作者，惊叹于心智活动、人际互动、迭代、约束和劳作在五者间的高度相似性，认为存在“底层不变量（underlying invariant process）”[PDF pp. 12–13 / 书 pp. xi–xii]。
12. **明确拒斥“设计科学”**：*"I believe 'a science of design' to be an impossible and indeed misleading goal."*（我认为“设计科学”是不可能、甚至具有误导性的目标。）这赋予他基于直觉与经验撰写个人随笔的“解放性怀疑（liberating skepticism）”。在 Endnote 9 中，面对 Victor Margolin 批评设计话语过于依赖个人叙事而缺乏共享知识体系，Brooks 坦然“认罪（Guilty as charged）”[PDF p. 13 / 书 p. xii；PDF p. 16 / 书 p. xv，Endnote 9]。
13. **大胆赌注决定设计质量的大头**：*"the boldest design decisions, whoever made them, have accounted for a high fraction of the goodness of the outcome. These bold decisions were made due sometimes to vision, sometimes to desperation. They were always gambles, requiring extra investment in hopes of getting a much better result."*（无论出自谁手，最大胆的设计决策往往贡献了最终成果很大比例的优良度；这些决策有时源于远见，有时源于绝境，但本质上都是赌博，需要额外投入以换取好得多的结果。）[PDF pp. 13–14 / 书 pp. xii–xiii]。
14. **工程教育钟摆失衡警示**：哈佛工学院院长 John H. Van Vleck（诺贝尔物理学奖得主）强力推动美国工程教育从“设计”转向“应用科学”，结果 *"The pendulum swung too far; reaction set in; and the teaching of design has been contentious ever since."*（钟摆摆得太远引发反噬，设计教学从此争议不断）[PDF p. 15 / 书 p. xiv]。
15. **文本/拼写忠实记录**：PDF p. 15 / 书 p. xiv Endnote 4 中德文书名印作 `Konstructionslehre`（现代德语标准拼写为 *Konstruktionslehre*，书中原文如此）。

### 3. 书里给的具体做法、步骤与案例

1. **老学科反哺新学科的跨界迁移法**：计算机与软件架构历史短、反思浅，而建筑与机械设计有数百年至数千年理论沉淀；Brooks 有意识地以自己在年轻领域（软硬件）的专家身份与在古老领域（建筑/机械）的业余实践者身份做交叉对照，提炼通用设计公理 [PDF p. 13 / 书 p. xii]。
2. **用“住宅功能设计”作跨专业公共案例载体**：Brooks 亲自担任主建筑师，完成了三项住宅项目的功能设计（含详细平面图、照明、电气与给排水），并将它们与复杂软硬件设计对比。之所以偏爱住宅案例，是因为任何媒介的设计师都能切身理解 [PDF p. 13 / 书 p. xii]。
3. **主干与旁枝隔离的阅读组织法**：本书刻意不做教科书式的严密单线论证，而是写成独立随笔，并将注释与文献统一“隔离（sequestered）”到每章末尾，建议读者先忽略注脚通读正文，再回头按兴趣探索旁枝小径 [PDF p. 13 / 书 p. xii]。
4. **访谈真实设计师 + 个人六十年五媒介实践档案**：依托 NSF 资助访谈大量一线设计师，并在个人网站附录表格记录其跨五种媒介（计算机架构、软件、住宅、书籍、组织）及 1956 年哈佛博士论文（《自动数据处理系统的分析设计》）的实证底座 [PDF pp. 12, 14, 16 / 书 pp. xi, xiii, xv]。
5. **系统化设计先驱案例**：提及德国机械工程界自 1928 年起率先系统化设计流程，代表作为 Pahl & Beitz 七版《工程设计学》（*Konstructionslehre* / *Engineering Design*），并在 Endnote 4 中明确区分“设计过程研究”与“特定媒介的千年设计规范”[PDF pp. 11, 15 / 书 pp. x, xiv]。
6. **书名与成书传承案例**：书名借自剑桥机械设计师 Gordon Glegg [1969] 同名著作（1975 年共进午餐受其感染）；成书源自图形学大师 Ivan Sutherland 1997 年建议将一次演讲扩写成书，并在十余年后对书稿做了犀利批评 [PDF p. 14 / 书 p. xiii]。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **直击“设计师与使用、实现割裂”的头号痛点**：序言指出的“设计师不再能亲手建造自己设计的东西”精准命中本项目此前状态——主会话曾一刀切禁止碰代码，产出了 35 卷 5.4 万行 `docs/统一底层设计/`，而 `world/actions/core.json` 一度只落了 2 个动作、`server-plugin/rules/` 存在大量 0 生产调用孤岛。后续必须保持设计与真实可玩实现的紧耦合，以跑通游玩闭环来校对设计。
  2. **正视“高达 1/3 的设计返工”与治理膨胀的反效率**：本项目近 200 笔提交中 67% 未碰游戏本体/世界数据、近 35 次合并有 17 次被迫改旧验收测试，正是把“系统化”误当成堆叠 6.2 万行 `tools/accept/` 门禁与裁定文件的恶果。系统化应体现在紧凑的内核与规则原语上，而不是繁文缛节。
  3. **用“大胆赌注”打破横向空转**：Brooks 总结质量大头来自关键大胆决策。面对“64 个横向模块半吊子 + 首个可玩切片未闭环”的僵局，果断裁撤死桩（如 `E-ACT-WRITER-NOT-READY`）、集中兵力先让白石镇+5 村 754 人跑通真实生存与核心交互，这类方向级取舍需提请「产品拍板」。
  4. **对“AI 全自动包办原创设计”保持清醒**：当前多 AI 协作（主会话 + Sonnet/DeepSeek + Haiku + Opus/Gemini）在长程任务中极易丢上下文、写浅模块、凑假绿；核心概念把握与真实游玩体验验收不能指望 AI 自动流程替代。
- **可复用**：
  1. **“主干正文与旁枝注脚隔离”的信息瘦身法**：可直接用于清理和归并当前互相抄袭打架的 `CLAUDE.md`、`docs/派活卡头规矩.md` 与 `docs/审查/现行有效裁定.json`（只做删冗余与修矛盾，不新增规矩文档），把高频必读的核心北极星与低频历史背景彻底分离，减轻多 AI 会话上下文负担。
  2. **全书目录可作后续专题对照清单**：Part I/III/V 中“关键预算资源”“约束为友”“专家犯错”“设计与实现割裂”等命题，可作为后续复盘 `docs/统一底层设计/` 裁剪优先级时的心智对照（注：绝不据此新增审查层或流程门禁）。
- **不适用/需警惕及理由**：
  1. **样章严重残缺，禁止按目录脑补正文**：本文件仅到书 p. 28 截断，Ch. 4–28 全缺，绝不能把目录标题当成已验证论点引用。
  2. **作者个人随笔立场不可教条化**：Brooks 坦承自己走的是个人经验叙事路线而非普适科学，其 2009 年语境下对 AI 的悲观判断针对的是“全自动取代人类原创设计师”，不代表《无限原野》应放弃 AI 写码或 AI 可选叙述层——正确边界已在 `docs/产品原则.md` 中定死：规则引擎是唯一真相，LLM 仅作可选理解/叙述层，核心设计由人把控。
  3. **严防把“流程系统化”误用为加门禁**：严守亮圳 2026-11-29 硬规矩——**只许删和修，不新增门禁或审查层**，也不干预正在进行的 `SLIM-1B` 瘦身任务。

---

## Chapter 1: The Design Question（PDF pp. 20–28 / 书 pp. 3–11）

### 1. 本章具体在讲什么

本章奠定了全书的哲学与概念地基，围绕“什么是设计”“设计中什么才是真实存在的”“为什么跨媒介探讨设计过程有价值”五个递进小节展开：

1. **章首题词与核心问题（Is Bacon Right?）[PDF pp. 20–21 / 书 pp. 3–4]**：引用培根《学术的进展》与 Herbert Simon《人工科学》的题词，提出全书母题——不同设计媒介背后是否存在不变的过程属性？如果存在，历史更长的学科（如建筑）能否通过“元设计（meta-design / the design of design）”照亮新兴学科（如软硬件）？
2. **什么是设计（What Is Design?）[PDF pp. 21–22 / 书 pp. 4–5]**：从牛津英语词典（OED）对动词 *design* 的定义出发，引入英国作家 Dorothy Sayers 的“构想—实现—交互（Idea / Energy / Interaction）”三段模型，与 Brooks 自己在《没有银弹》中提出的“本质（essence）与偶性（accident）”框架对齐；借莫扎特信件说明概念可先于书写完成，但同时强调对绝大多数凡人而言，**构想的残缺与矛盾只有在实现中才会暴露**，并揭示三阶段的递归本质。
3. **什么才是真实的？设计概念（What's Real? The Design Concept）[PDF pp. 23–24 / 书 pp. 6–7]**：以柏拉图《理想国》“床与桌的理念”开篇，引出 Rachael Luck 在 2008 年 DTRS7 研讨会上从建筑会议录像中发现的隐形实体——**Design Concept（设计概念）**。随后用 IBM System/360（1961–1963）与 View/360 海滨屋作正面案例，并用 OS/360 缺乏统一设计概念作深刻反例。
4. **认识“设计概念”有何价值（What's the Value?）[PDF pp. 25–26 / 书 pp. 8–9]**：论证将不可见的 Design Concept 视作真实实体的两大价值——追求概念完整性（conceptual integrity）以及大幅提升团队沟通效率（举电影分镜 storyboard 为例）；并以 System/360 十进制数据类型之争为例，展示细化设计如何迫使团队暴露并统一彼此隐含的设计概念冲突。
5. **设计过程思想史与设计分类（Thinking about the Design Process & Kinds of Design）[PDF pp. 26–28 / 书 pp. 9–11]**：梳理从维特鲁威、达·芬奇、帕拉第奥到 1852 年德国机械工程、Christopher Alexander、Herbert Simon、Pahl & Beitz 及 Brooks 自身两本前作（《人月神话》与《计算机体系结构》）的脉络；最后划清本书边界——聚焦**工程系统设计**（区别于艺术/文学设计）中的**原创设计（original design）**（区别于常规设计 routine design 与适应性设计 adaptive design），章末附 9 条 Notes and References。

### 2. 核心观点、原则与原话要点（附页码）

1. **跨媒介迁移假设（培根—西蒙命题）**：不同艺术/工程门类的观察经验在同一头脑中汇合会催生新思想 [PDF p. 20 / 书 p. 3]；工程师与作曲家虽难聊彼此专业内容，但可以就“创造性设计过程”展开富有成效的对话 [PDF p. 20 / 书 p. 3]。某些媒介因自身特有难题而更早看清某些通用原则 [PDF p. 21 / 书 p. 4]。
2. **设计的三要素（OED）**：动词 *design* 的核心是 **plan（计划）、in the mind（心中构思）、later execution（供后续执行）**；作为名词的 *a design* 是一个先于且关联于目标造物、但又与之不同的独立造物 [PDF p. 21 / 书 p. 4]。
3. **创造过程的三分法（Dorothy Sayers《The Mind of the Maker》）**[PDF pp. 21–22 / 书 pp. 4–5；PDF p. 27 / 书 p. 10，Endnote 1]：
   - **Idea（构想）**：概念结构的形成（对应 Brooks《没有银弹》中的 **essence / essential**）；
   - **Energy / Implementation（实现）**：在真实媒介（纸墨、硅金属）中的落地（对应 **accident / incidental**，注：亚里士多德意义上的“偶性”并非贬低实现）；
   - **Interaction（交互）**：在真实使用中与用户互动，只有用户读书、用机器或跑程序，与造物者心智交互时，创造才真正完成。
4. **文本拼写忠实记录**：PDF p. 22 / 书 p. 5 第 4 行原文印作 `implemeted`（漏字母 `n`，应为 `implemented`）。
5. **实现是检验与打磨构想的必由之路**：尽管莫扎特 1780 年写信称 *"Everything has been composed, just not yet written down"*，证明构想在理论上可先于实现完成，但 *"For most human makers of things, the incompletenesses and inconsistencies of our ideas become clear only during implementation. Thus it is that writing, experimentation, 'working out,' are essential disciplines for the theoretician."*（对绝大多数人类造物者而言，构想中的残缺与自相矛盾只有在实现过程中才会暴露；因此书写、实验与推演落地，对理论家也是不可或缺的硬功夫。）[PDF p. 22 / 书 p. 5]。
6. **三阶段的递归性**：*"The phases of Idea, Implementation, and Interaction operate recursively. Implementation creates a space in which another cycle of design must be done."*（构想、实现与交互递归运转；一次实现为下一轮设计开辟了空间。）[PDF p. 22 / 书 p. 5]。
7. **设计概念（The Design Concept）是真实存在的隐形实体**：Rachael Luck [2008/2009] 在分析建筑师与客户会议录像时发现，双方常朝图纸虚指，谈论的却并非图纸本身或局部细节，而是一个共享的不可见实体——**Design Concept**，且所有关切都指向其**概念完整性（conceptual integrity）**[PDF p. 23 / 书 p. 6；PDF p. 27 / 书 p. 10，Endnotes 3–4]。
8. **Blaauw 三分法（Architecture / Implementation / Realization）**：Gerry Blaauw 将 Sayers 的“Energy”进一步细分为**逻辑实现（Implementation）**与**物理实现（Realization）**，使 System/360 得以在“架构（面向程序员的单一面孔）—实现—物理制造”三层间清晰隔离 [PDF p. 24 / 书 p. 7；PDF p. 28 / 书 p. 11，Endnote 5]。
9. **多实现并发保护架构纯洁性**：System/360 同步推进多档位机型实现，各机型工程经理的相互制衡，反向把公共架构推向通用与整洁，挡住了为单一机型省小钱而破坏架构的妥协 [PDF p. 24 / 书 p. 7]。
10. **“设计概念”的两大实战价值**：
    - 价值一：追求**概念完整性**——统一（unity）、经济（economy）、清晰（clarity），如维特鲁威所言不仅能用，更能令人愉悦（delight）[PDF p. 25 / 书 p. 8；PDF p. 28 / 书 p. 11，Endnote 8]；
    - 价值二：**直接对齐团队沟通**——概念统一只能靠大量对话达成，直接针对 Design Concept 对话，比困在衍生图纸或局部细节里高效得多 [PDF p. 25 / 书 p. 8]。
11. **细化会逼出隐含 Design Concept 的冲突**：*"Detailing will of course surface conflicting versions of the Concept and force resolution."*（细化必然会把团队成员头脑中彼此冲突的隐含概念版本逼到台面上，并迫使大家裁决统一。）[PDF p. 25 / 书 p. 8]。
12. **关于“设计本身”的思考很古老，关于“设计过程”的思考很年轻**：前者可溯至维特鲁威（卒于约公元前 15 年）、达·芬奇、帕拉第奥；后者仅始于 1852 年 Redtenbacher 受机械化刺激的思考，里程碑包括 Alexander (1962)、Simon (1969)、Pahl & Beitz (1977) 及 1979 年设计研究学会与《Design Studies》创刊 [PDF p. 26 / 书 p. 9；注：书 p. 9 再次印作 `Konstructionslehre`]。
13. **本书边界定位**：
    - **系统设计 vs. 艺术设计**：本书站在工程师立场（实用、有效、高效、优雅），区别于艺术家/作家（以愉悦与传递意义为主），而建筑师和工业设计师横跨两界 [PDF p. 27 / 书 p. 10]；
    - **常规设计 / 适应性设计 / 原创设计**：本书专注**原创设计（original design）**，而非参数化重复的常规设计（routine design，可编入工程手册并自动化）或基于既有造物改型的适应性设计（adaptive design）[PDF p. 27 / 书 p. 10]。

### 3. 书里给的具体做法、步骤与案例

1. **递归创作案例——莫扎特歌剧演出链路 [PDF p. 22 / 书 p. 5]**：莫扎特心中完成歌剧构想（Idea）→ 用笔墨写成总谱（Implementation）→ 指挥阅读总谱产生交互（Interaction）并形成诠释构想（新 Idea）→ 指挥乐团与歌唱家排演落地（新 Implementation）→ 最终与观众交互（新 Interaction）完成整条创造链。
2. **正面案例——IBM System/360 的“柏拉图式真身”[PDF p. 24 / 书 p. 7]**：1961–1963 年间，团队把 System/360 明确拆分为架构、多档位并发实现（Model 50/60/70/90）与物理制造。在架构团队眼中，真正的 System/360 是 Design Concept 本身，车间里用硅、铜、钢造出的各型机器反而是柏拉图洞穴里的“影子”；其最忠实的载体是面向程序员的机器语言手册《IBM System/360 Principles of Operation》。
3. **正面案例——View/360 海滨屋 [PDF p. 24 / 书 p. 7]**：在动工很久之前，其 Design Concept 就已清晰成型，并贯穿多版图纸与纸板模型始终保持不变（详案在缺失的第 21 章）。
4. **反面案例——IBM Operating System/360 的概念割裂 [PDF p. 24 / 书 p. 7]**：Brooks 坦承自己从未在 OS/360 上感受到一个统一的 Design Concept 实体；他反思原因之一很可能是 **OS/360 本质上是四个相对独立部分的拼合体**（监控程序 supervisor、调度器 scheduler、I/O 控制系统、以及一大堆编译器与工具包，详案在缺失的第 25 章）。
5. **沟通工具案例——电影分镜（Storyboards）[PDF p. 25 / 书 p. 8]**：电影制作人用分镜把团队讨论牢牢钉在“设计概念”层面，避免过早陷入拍摄与执行细节。
6. **冲突裁决案例——System/360 十进制数据类型之争 [PDF pp. 25–26 / 书 pp. 8–9]**：
   - *背景*：为承接数千家既有 IBM 十进制机器老用户，System/360 必须新增十进制数据类型。
   - *分叉*：架构中已有两类基础类型——32 位定点二进制补码整数与变长字符串，十进制类型仿照哪一个？
   - *本质暴露*：激烈争论揭示出架构师们心中隐含着两套冲突的 Design Concept——一派偏向早期科学计算机构想，一派偏向早期商用计算机构想，而 System/360 明确要同时服务两类应用。
   - *裁决原则*：最终决定仿照**变长字符串**模型，因为这是十进制算术最大目标用户群（IBM 1401 用户）最熟悉的范式；Brooks 多年后复盘仍坚持这一选择。
7. **常规设计 vs. 原创设计对比案例 [PDF p. 27 / 书 p. 10]**：跨度巨大的桥梁往往需要概念与技术突破（原创设计）；但公路上大量 50 英尺混凝土短桥的决策树、约束与目标早已被土木工程师写进手册，完全属于常规、可自动化设计；为既有成熟编程语言在新平台上做编译器亦同理。
8. **既有设计优良准则指引 [PDF p. 26 / 书 p. 9]**：指出《人月神话》第 4–6 章专论团队设计如何达成概念完整性，Blaauw & Brooks [1997]《Computer Architecture》第 1.4 节专论计算机架构优良标准。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **用 OS/360 反例诊断当前 64 个规则模块的割裂**：OS/360 因四块拼装而失去统一 Design Concept；《无限原野》当前 `server-plugin/rules/` 下堆了 64 个模块（`body/`、`economy/`、`place/`、`social/`、`sim/sim-tiers.mjs` 等），却在 `feat/s2-n1` 中出现推进 754 人未接 `sim-tiers.mjs` 耗 10.5s/天、60+ 种食饮缺 `material` 导致第 6 天全城渴死——根因正是各子系统围绕局部文档/单测各自开发，脱离了统一的“真实可玩修仙世界运转闭环”这一 Design Concept。
  2. **确认“构想漏洞只在实现与游玩中暴露”**：35 卷 5.4 万行先期设计看似严谨，却挡不住真跑起来时冒出 `E-ACT-WRITER-NOT-READY` 桩、食饮缺字段、性能雪崩。必须坚持把规则尽快接到 `server-plugin/index.mjs`（`init`/`act`）和 `client/` 跑真实游玩，用实现与交互反推并修正概念漏洞。
  3. **用 Blaauw 三分法护住“不准硬编码”红线**：System/360 通过多档位并发实现倒逼公共架构保持通用与整洁；《无限原野》中 `world/ontology/dimensions/*.json` 与 `server-plugin/kernel/`（L0 ≤15 文件）对应统一架构面，`server-plugin/rules/` 对应通用规则实现，不同具体玩法/动作（卖柴、煮粥、饮水等）只是数据表驱动的多实例。若允许为单一意图写特例分支，就等于破坏架构通用性——这从第一性原理印证了亮圳“不准硬编码、修复落到规则层或原语层”红线的必要性。
  4. **用 System/360 十进制之争处理多 AI 会话的隐含概念冲突**：当不同 AI 会话在实现细节上分歧（例如某机制该按“轻度文字选项”还是“物理/经济双分录全模拟”结算），背后其实是隐含 Design Concept 不一致；应以 `docs/产品原则.md` 与核心玩家体验为仲裁依据，涉及产品边界取舍的明确标「产品拍板」。
- **可复用**：
  1. **以 Sayers 的“Interaction（真实游玩交互）”作为迭代终点**：把 `tools/host/serve.mjs` + `client/` 真实可玩试玩以及 `tests/e2e/vertical-slice-smoke.test.mjs` 的端到端运行作为闭环验收准绳，取代只看 700+ 个脆弱单测或静态门禁就宣称完成的假闭环。
  2. **用“极简分镜式载体”承载跨会话 Design Concept**：与其让换班 AI 迷失在 5.4 万行设计与 126 条裁定中，不如持续删简冗余文档，让 `docs/产品原则.md` + 精炼的 L0 接口契约与 `world/` schema 成为极少、唯一且贴近代码的 Design Concept 载体（只删和修，不新造规范文件）。
  3. **明确区分数据表常规扩展与原语原创设计**：往 `world/` 增补普通物品、地名、人物属于常规数据扩展（靠已有规则原语直接覆盖）；而把 `body/`、`economy/`、`act/`、`sim-tiers.mjs` 贯通成“玩家不在场时世界仍低耗正确演化”的内核机制才是原创设计，研发与审视精力应全部向后者倾斜。
- **不适用/需警惕及理由**：
  1. **严防错读“《Principles of Operation》才是真身”而陷入文档崇拜**：System/360 需要一份绝对冻结的指令集白皮书以协调多支硬件队伍并行造兼容芯片；《无限原野》是探索性原创单引擎游戏，若把 `docs/统一底层设计/` 当柏拉图真身、把运行代码当次等影子，只会重演“35 卷文档写满、游戏只有 2 个动作”的失衡。本项目必须以运行中的引擎代码与真实游玩反馈为真相检验器。
  2. **传统面对面核心架构师对话模式不可直接照搬到多 AI 换班开发**：Brooks 所依赖的“少量资深架构师长年密集对话”在多模型多工作树协作下无法靠口头记忆维系，必须靠简洁无死代码的模块结构与数据表自洽来固化概念，而不是靠增设人类/AI 审查层（严守“只许删和修，不新增门禁或审查层”）。

---

## Chapter 2: How Engineers Think of Design—The Rational Model（PDF pp. 29–36 / 书 pp. 13–19）

### 1. 本章具体在讲什么

本章系统刻画了工程师头脑中（通常是隐含的）经典“理性设计模型（The Rational Model）”，先完整呈现其结构与思想源流，再客观肯定其合理价值，最后为第 3 章的全面批判铺垫：

1. **章首伪代码框图与题词 [PDF pp. 29–30 / 书 pp. 12–13]**：用一段循环+回溯伪代码概括理性设计模型（基于目标、次级期望、效用函数、约束/预算与决策树，不断搜索并回溯直到“足够好”或时间耗尽），并援引 Herbert Simon 名言——“设计理论即是在大型组合空间中搜索的一般理论”。
2. **理性模型的六大构件（The Model）[PDF pp. 31–33 / 书 pp. 14–16]**：以海滨屋设计（详见缺失的第 21 章）为贯穿例子，依次拆解 **Goal（主目标）**、**Desiderata（次级期望）**、**Utility Function（效用函数）**、**Constraints（约束）**、**Resource Allocations / Budgets / Crucial Budgets（资源分配与关键预算）**、以及 **Design Trees（设计决策树）**；配合 **Figure 2-1 闹钟设计树** 说明树状搜索，并区分理论上的“穷举全局最优”与现实中的“满意解（satisficing）+ 深度优先搜索（DFS）+ 回溯”。
3. **该模型的思想渊源（Whence Formulations of This Model?）[PDF pp. 33–34 / 书 pp. 16–17]**：追溯三条脉络——(1) 德国机械工程学派（Pahl & Beitz 七版教材，上溯达·芬奇手稿中的备选方案搜索）；(2) Herbert Simon 为推进 AI 自动设计而构建的搜索理论（并指出今天已认清原创设计属于“棘手问题 wicked problem”，最不适合 AI）；(3) 软件工程界 Winston Royce [1970] 的七步瀑布模型（揭露历史乌龙：Royce 本把它当批判用的“稻草人”，后人却拿来当教条，连年轻时的 Brooks 自己也犯过此错并公开忏悔）；以及 Blaauw & Brooks [1997] 用 83 棵互联子树构建处理器设计树、区分“属性分支”与“备选分支”的做法。
4. **该模型做对了什么（What's Right with This Model?）[PDF pp. 34–35 / 书 pp. 17–18]**：在进入第 3 章批判前，先公允总结理性模型相对于“直接开干写代码/盖房子”的九大优势，随即话锋一转指出即使在 Simon 最精致的版本里，该模型依然过于简化，引出下一章对其缺陷的解剖。章末附 8 条 Notes and References [PDF p. 35 / 书 p. 18]；PDF p. 36 为书 p. 19 空白页。

### 2. 核心观点、原则与原话要点（附页码）

1. **理性模型的形式化算法骨架 [PDF p. 29 / 书 p. 12 卷首插页]**：
   - 要素：`Goal`、`Desiderata`、`Utility function`、`Constraints, especially budget (perhaps not $ cost)`、`Design tree of decisions`。
   - 控制流：外层 `UNTIL ("good enough") or (time runs out)` 迭代多套方案以提升效用函数；内层 `UNTIL design is complete` 在可行域内持续做设计决策（`WHILE design remains feasible`），碰壁则沿决策树回溯（`Backtrack up design tree`）并探索未搜过的路径；最终取最优方案（`Take best design`）。
2. **主目标与次级期望（Goal & Desiderata）**：先立单一主目标，再围绕主目标列出一组次级期望 [PDF p. 31 / 书 p. 14]。
3. **效用函数的非线性与可加性直觉**：多数设计师潜意识里把不同期望项**线性相加**，但把**单个期望变量的效用视为渐近饱和的非线性曲线**（边际效用递减——例如增加窗户面积或电源插座数量，每多一单位带来的新增效用逐步衰减，但窗户总效用与插座总效用大体直接相加）[PDF p. 31 / 书 p. 14]。
4. **约束的两种形态与两类复杂度 [PDF p. 31 / 书 p. 14]**：
   - *硬约束（Binary）*：非黑即白（如房屋距地块边线退让 ≥ 10 英尺）；
   - *弹性约束（Elastic）*：逼近极限时惩罚陡增（如赶在暖季前完工的进度约束）；
   - *表象简单却暗藏恐怖复杂度*：退让线很简单，而 *"The house must satisfy all the building codes."*（必须满足全部建筑规范）一句话背后却 *"blithely conceal terrifying complexity"*（轻描淡写地藏着恐怖的复杂度）。
5. **关键预算往往不是金钱（Crucial Budgets）**：许多约束表现为固定资源在设计要素间的配额；总成本预算最常见，但**未必是最牵制设计师注意力的关键稀缺预算** [PDF pp. 31–32 / 书 pp. 14–15]：
   - 海滨屋平面设计：关键预算是**海景面宽的英尺数乃至英寸数**；
   - 计算机体系结构：关键预算是**控制寄存器或指令格式中的比特数**，或**总内存带宽的分配**；
   - 软件千年虫（Y2K）改造：关键预算是**进度表上的工作日天数**。
6. **满意解（Satisficing）而非穷举最优**：穷举所有路径找全局最优只在理论上干净；现实设计师通常采用 Simon 提出的 **satisfice**——搜索到“足够好”即止 [PDF p. 33 / 书 p. 16；PDF p. 35 / 书 p. 18，Endnote 2]。
7. **工程师偏深度优先（DFS），建筑师偏横向广度探索（BFS）**：工程师在节点处往往凭借直觉、经验、一致性与审美挑最看好的分支一探到底，遇死胡同再回溯；但 Endnote 3 援引 Akin [2008] 基于 DTRS7 实证协议指出，**建筑师倾向于在每一层级横向对比多个备选方案，而工程设计师倾向于基于初始方案做深度优先搜索** [PDF p. 33 / 书 p. 16；PDF p. 35 / 书 p. 18，Endnote 3]。
8. **原创设计是“棘手问题（Wicked Problem）”，最不适合 AI 自动化**：Simon 当年构建严格理性模型，很大程度上是因为把设计视作 AI 自动化目标（严格理性模型是自动化的前提）；但 Brooks 指出，今天我们已认清原创设计的“棘手问题”属性（Rittel & Webber [1973]）恰恰使其成为 *"one of the least promising candidates for AI"*（最没希望交给 AI 的领域之一）[PDF p. 33 / 书 p. 16；PDF p. 35 / 书 p. 18，Endnote 5]。
9. **Royce 瀑布模型的“稻草人”历史乌龙**：Winston Royce [1970] 为遏制大型软件“拿起来就写（just write it）”的惨败，提出了七步瀑布模型；**但 Royce 本意是把它当作要批判的“稻草人”，后面还给出了更复杂的改进模型**。世人却普遍照搬了他的稻草人——Brooks 坦承 *"I made that mistake myself in my younger days, and publicly repented of it later."*（我年轻时也犯过这个错，后来在《人月神话》1995 年版第 265 页公开忏悔过）[PDF pp. 33–34 / 书 pp. 16–17；PDF p. 35 / 书 p. 18，Endnotes 6–7]。
10. **Royce 原文关于有限迭代的逻辑**：七个步骤性质迥异，必须分别规划与配人；允许迭代，但主要限于紧邻的前后步骤，极少跨多步回溯，以形成“有效回退位，最大化保全早期可抢救工作”[PDF p. 34 / 书 p. 17]。
11. **设计树的两种分支类型（Attribute Branch vs. Alternative Branch）**：在 Blaauw & Brooks [1997] 的设计树记法中，空心根节点（open root）表示**属性分支（attribute branch）**——把对象细分为多个**都必须逐一指定**的设计属性；实心根节点（closed root）表示**备选分支（alternative branch）**——枚举**互斥选项，必须从中择一**[PDF pp. 32, 34 / 书 pp. 15, 17]。
12. **理性模型的九项正面价值**（优于“直接开写/开建”）[PDF pp. 34–35 / 书 pp. 17–18]：提供清晰的项目规划步骤；提供可明确定义进度的里程碑；指明项目组织与人员配置方式；为设计团队提供统一活动词汇；改善团队与经理、经理与干系人之间的沟通；易于教给新手并告知从何下手；早期显式陈述目标/期望/约束以防跑偏并凝聚团队共识；编码或正式出图前先通盘规划以减少浪费；把设计视为空间搜索能拓展设计师视野、跳出既往个人经验局限。
13. **承上启下结论**：*"But the Rational Model is much too simplistic, even in Simon's richly developed version. Hence we must examine its faults."*（但理性模型实在过于简单化，即便 Simon 丰富发展过的版本亦然；因此下一章必须剖析它的弊端。）[PDF p. 35 / 书 p. 18]。
14. **注脚补充（作者人称约定）**：Endnote 1 注明作者效仿 Simon [1981]，全书沿用传统泛指代词 *man / he / him / his* 涵盖男女两性 [PDF p. 35 / 书 p. 18]。

### 3. 书里给的具体做法、步骤与案例

1. **海滨屋理性建模演示 [PDF pp. 31–32 / 书 pp. 14–15]**：
   - 主目标：在临海地块建造能充分享受海风海浪的海滨屋；
   - 次级期望：抗飓风加固、可容纳至少 14 人就寝与同桌就餐、最大化绝美海景；
   - 效用函数：窗户面积、电源插座等单项按边际递减曲线计值，再线性求和；
   - 约束：侧边退让 ≥ 10 英尺（硬/简单）、赶在暖季前完工（弹性）、符合全部建筑规范（硬/暗藏恐怖复杂度）；
   - 关键预算：海景面宽的英尺/英寸数。
2. **闹钟设计树实例（Figure 2-1，源自 Blaauw & Brooks [1997] 图 1-12、1-14）[PDF pp. 32, 34 / 书 pp. 15, 17]**：
   - 根节点 `CLOCK` 向下展开 `VISIBILITY`（含 `PLAIN DIAL`、`LUMINOUS DIAL`、`ELECTRIC LIGHT`、`PHOSPHORESCENT LIGHT`）与 `ALARM` 等；
   - `ALARM` 采用空心根（**属性分支**），分解为必须全部确定的三项属性：`CONTROL`（`OFF` / `ONCE` / `DAILY` / `SLUMBER` / `STOP`）、`SETTING`（`SET`）与 `SOUND`；
   - `SOUND` 采用实心根（**备选分支**），枚举互斥发声方式 `BUZZER`、`CHIME`、`RADIO`，必须择一。
3. **处理器体系结构的 83 棵互联子树 [PDF p. 34 / 书 p. 17]**：Blaauw & Brooks [1997] 在《Computer Architecture》中将整个处理器体系结构的设计选择严格按层次整理成一棵由 **83 棵互联子树**组成的巨型设计树，作为系统化探索设计空间的工具。
4. **跨领域“关键预算”识别对比案例 [PDF p. 32 / 书 p. 15]**：海滨屋看海景面宽英寸数、计算机架构看指令位宽与内存带宽、Y2K 软件抢修看剩余工作日，示范如何在动手前先揪出真正卡脖子的稀缺配额。
5. **软件工程七步瀑布法及其误用反例 [PDF pp. 33–34 / 书 pp. 16–17]**：Royce [1970] 提出七步线性分阶段开发以对抗“直接开写”，原意借它引出更灵活的迭代模型，却被包括年轻时 Brooks 在内的整个业界当成僵化标准执行（瀑布图详见第 3 章卷首插页）。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **立刻锁定《无限原野》真正的“关键预算（Crucial Budget）”**：本书强调金钱（或代码量）常非最核心稀缺资源。对本项目而言，当下真正卡死设计的关键预算有四项：(a) **世界单日推进耗时**（`feat/s2-n1` 推进 754 人曾耗 10.5s/天，而北极星指向九省 31 郡百万级人口，必须靠 `server-plugin/rules/sim/sim-tiers.mjs` 与轻量数据结构控住预算）；(b) **研发反馈周期**（云上全量曾 50–90 分钟，严重拖慢迭代）；(c) **多 AI 协作上下文预算**（5.4 万行设计与 6.2 万行治理工具严重挤占有效注意力）；(d) **L0 内核体积预算**（`server-plugin/kernel/` 硬上限 ≤15 文件）。所有改动应围绕压低这些关键预算展开。
  2. **警惕“一句话约束背后暗藏恐怖复杂度”**：如同“满足全部建筑规范”，本项目“双分录钱物守恒 + `saveDigest` 逐字节确定性重放 + 754 人真实生存演化”牵连 `economy/ledger.mjs`、`kernel/det-math.mjs`、`body/` 与 `world/` 全部实体数据（一旦 60+ 种食饮漏配 `material` 就在第 6 天引发全城渴死）。此类全局耦合约束不能只停留在纸面清单，必须在真实多日模拟切片中高频跑通暴露。
  3. **用“单项边际效用递减”指导研发重心转移**：第 65 个零生产调用的 `rules/` 模块、第 701 个脆弱单测或第 127 条裁定，其边际效用已趋零甚至为负；把投入转向补齐 `world/actions/core.json` 核心动作集与白石镇+5 村真实游玩闭环，边际收益最高。
  4. **直面项目踩过的 Royce“瀑布稻草人”坑**：前期先写完 35 卷统一底层设计、再横向铺开 64 个规则模块、迟迟不接真实游玩动作，正是 Brooks 公开忏悔过的“先纸面大规划再串行落地”陷阱，直接造成上游数据/性能缺陷到极晚期才爆雷、近 35 次合并有 17 次被迫反改旧验收测试。
- **可复用**：
  1. **用“属性分支 vs. 备选分支”清点规则与数据表模型**：在修理 `world/ontology/dimensions/*.json` 与 `server-plugin/rules/` 时，显式区分**属性分支**（例如任何食饮类实体必须齐全 `material` 等基础维度，从 schema/数据加载原语层统一保证，杜绝 60+ 种食饮批量漏配且不写任何特例硬编码）与**备选分支**（如离场 NPC 模拟在 `sim-tiers.mjs` 中采用何种降级近似策略，需结合性能指标并交「产品拍板」择一）。
  2. **“工程式 DFS 打通闭环 + 建筑师式有限横向比较”的混合搜索法**：面对当前横向铺太大却玩不起来的痛点，优先用 DFS 策略拉通白石镇+5 村“选出身 → 若干核心日常/经济/移动动作 → 推进多日全城不渴死且耗时达标 → 存档重放 `saveDigest` 一致”的满意解切片；仅在关键机制分叉口（如自由动作解析与规则原语映射边界）做 2–3 个轻量备选方案横向对比，由「产品拍板」定夺。
  3. **显式区分硬约束与弹性约束**：双分录守恒、确定性重放、L0 无领域语义、不准硬编码、未成年 NPC 红线属于不可妥协的**硬约束（Binary）**；而首批开放多少动作、远景人口模拟精度与耗时的折中则属于分阶段调优的**弹性约束（Elastic）**（节奏由「产品拍板」）。
- **不适用/需警惕及理由**：
  1. **理性模型绝不能当作本项目的主导开发模型**：Brooks 自己已在章末预告下一章将全面批判理性模型。《无限原野》定位“世界上最自由的文字 RPG”，属于典型的原创“棘手问题（wicked problem）”，玩家的自由意图、世界涌现事件与平衡手感无法在动手前靠完整效用函数和静态决策树穷举；试图事先把一切写进 35 卷设计文档与 `tools/accept/` 验收项里再机械执行，已被事实证伪。
  2. **警惕 Simon 式“理性化 = 自动化流水线”的误区**：既然原创设计是最不适合交给 AI 自动化穷举的领域，就切忌继续通过扩写 `tools/accept/` 的静态检测器、新增 AI 审卡规则或加码派活约束来追求“自动产出好游戏”——这直接触犯亮圳 **“只许删和修，不新增门禁或审查层”** 的红线，也会重演治理代码 4 倍于游戏本体的荒诞局面。
  3. **警惕 Royce “尽量保全早期产出”带来的沉没成本情结**：当早期遗留的 0 调用孤岛导出、`E-ACT-WRITER-NOT-READY` 桩、互相打架的规矩文件以及按 bug 误差反算的脆弱旧验收测试已经成为拖慢反馈与制造假绿的包袱时，绝不能为了“保全早期工作”而死守；应顺应（且不干预）正在跑的 `SLIM-1B` 瘦身方向，该删的死代码与坏测试果断清理。

---

<!-- unit:u01 pages:37-45 -->

## Chapter 3（残缺——Kobo 试读样章在书 p. 28 处截断）：What’s Wrong with This Model?（这个模型错在哪里？）〔PDF pp. 37–45 / 书 pp. 21–28〕

> **版本与残缺说明**：本单元取自 Addison-Wesley 2010 年 Rakuten Kobo 45 页试读样章的最后 9 页（PDF pp. 37–45）。正本第 3 章仅收录前 8 页（书 pp. 21–28）及章前跨页插图（PDF p. 37），正文在 **书 p. 28** 的 `Figure 3-1 Design up against constraints` 图注处骤然截断。以下内容全部缺失，本笔记绝不编造或补写：
> 1. `Figure 3-1` 的图画内容以及“在设计空间之外改变约束”案例的后续解法与第 3 章剩余小节（书 p. 29 起）；
> 2. 正文中标注的 4 条尾注（书 pp. 24–26 中的尾注 `1`、`2`、`3`、`4`）；
> 3. 正文中交叉引用的第 16 章（组合爆炸/树搜索困难）与第 22 章（Brooks 自家房屋改建与侧翼加建完整案例）；
> 4. 第 4 章至第 28 章全部正文。

---

### 1. 本章具体在讲什么

本章承接第 2 章对“理性设计模型（Rational Model）”的阐述，开篇用软件工程经典的**瀑布模型（Software’s Waterfall Model）**跨页插图与两则反思理性模型的题记（Gordon Glegg、Donald A. Schön）切入 `[PDF pp. 37–38 / 书 p. 21]`。Brooks 指出：尽管每个设计师理智上都知道理性模型只是“我们以为设计应当如何运作”的理想化图景，而非真实生活里的运作方式，但大多数工程师内心其实仍潜藏着这种天真理想（包括他自己也曾长期如此）`[PDF p. 39 / 书 p. 22]`。

因此，本章对理性模型展开系统性的现实批判，在样章所及的 8 页中，逐一拆解了理性模型最严重偏离现实的**六大缺陷**（第 6 项在子节中途被样章截断）：

1. **起步时并不真正知道目标（We Don’t Really Know the Goal When We Start）**`[PDF pp. 39–40 / 书 pp. 22–23]`：
   设计师面对的首要难题往往不是“怎么解”，而是“要设计什么”。通过自己学生时代在导弹公司做雷达图纸穿孔卡片数据库的亲身经历，Brooks 说明不仅设计过程是迭代的，**设计目标的设定本身也是迭代的**；快速原型（以及计算机模拟器、建筑虚拟漫游）是驱动目标收敛的核心工具。
2. **通常不知道设计树，而是在行进中发现它（We Usually Don’t Know the Design Tree—We Discover It as We Go）**`[PDF pp. 40–41 / 书 pp. 23–24]`：
   复杂系统的原创设计在目标、期望属性与效用函数、约束、可用制造技术四方面都带有新颖性，无法先验画出完整设计树。再加上重大项目动辄两年以上、设计师会被提拔离开设计岗（一生深度参与项目难达 100 个），且工程设计师不像科学家那样去探索不明显通往解的分支，因此设计树只能边决策边展开——每做一个决定，才看到它为下一步打开或关闭了哪些选项。
3. **节点实际上不是单项设计决策，而是试探性的完整设计（The Nodes Are Really Not Design Decisions, but Tentative Complete Designs）**`[PDF p. 41 / 书 p. 24]`：
   决策树本身也过度简化了搜索过程。树中既有互斥备选分支，也有并行属性分支，各分支间通过**排斥、亲和、权衡**彼此勾连；而且决策的先后顺序极其关键（引用 Parnas 经典论文）。这导致节点面对的是“多个试探性完整设计”之间的抉择，并引发类似国际象棋走法树的组合爆炸。
4. **优度函数无法增量评估（The Goodness Function Cannot Be Evaluated Incrementally）**`[PDF pp. 41–42 / 书 pp. 24–25]`：
   性能、成本等许多优度指标高度依赖后续细化，不走到所有叶子节点就无法精确评估，在实践中再度撞上组合爆炸。设计师只能靠**估算**一边下探一边剪枝，主要依赖两大直觉助手：**经验（直接与替代经验）**和**简易估算器（Simple Estimators）**；但同时必须警惕简易估算器因近似误差而误砍掉边际成本很低的可行方案。
5. **期望属性及其权重一直在变（The Desiderata and Their Weightings Keep Changing）**`[PDF pp. 43–44 / 书 pp. 26–27]`：
   引用 Donald Schön 的“情境回嘴（back-talk）”与“行动中反思（reflects-in-action）”理论指出：随着设计师反复权衡、客户逐渐看清使用图景、制造方反馈设计与制造的交互（以及制造技术本身演进），期望属性及其权重不断改写。此外，由于许多期望属性按价值/成本比加权，设计推进中往往会以极低边际成本意外获得高价值特性（serendipitous），一旦出现便成为后续修改必须力保的核心价值。
6. **约束一直在变（The Constraints Keep Changing）**`[PDF pp. 44–45 / 书 pp. 27–28]`：
   即使前述一切都固定已知，设计依然因约束变动而被迫迭代。约束既可能因外部环境变化（法规、规范、芯片停产）或设计与施工中的新发现（挖到岩石、散热瓶颈）而**收紧**，也可能偶然**消失/放宽**。但深陷设计中的设计师常常既察觉不到约束已经消失，也记不清当初哪些方案是被该约束封死的。Brooks 提出应在起步时与客户合写**设计任务书（Design Program）**显式列出目标、期望属性与约束（区别于具合同效力的正式需求说明书）。随后开启子小节 **Changing Constraints Outside the Design Space（在设计空间之外改变约束）**，讲述有时突破需要彻底跳出设计空间去移除约束本身——刚铺陈完自家音乐室侧翼加建与日照阴影退界约束的冲突及 `Figure 3-1` 图注，样章即在此截断。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 开篇插图与题记
- **瀑布模型作为批判靶子** `[PDF p. 37 / 书无页码，第 3 章开篇跨页插图；PDF p. 38 / 书 p. 21]`：
  - 跨页插图题为 `Software’s Waterfall Model`，注明改编自 Royce [1970] *"Managing the development of large software systems"* 与 Boehm [1988] *"A spiral model of software development and enhancement"*（IEEE 版权）。
  - 图中 7 个阶段框的原文文字为：`SYSTEM REQUIREMENTS`、`SOFTWARE REQUIREMENTS`、`SYSTEM DESIGN`、`PROGRAM DESIGN`、`CODING, UNIT TEST`、`INTEGRATION, SYSTEM TEST`、`OPERATIONS, MAINTENANCE`。（注：PDF 纯文本提取顺序将 `SOFTWARE REQUIREMENTS` 排在了末尾，按经典瀑布模型流向其应位于 `SYSTEM REQUIREMENTS` 与 `SYSTEM DESIGN` 之间。）
- **题记 1（发现问题本身就是问题）** `[PDF p. 38 / 书 p. 21]`：
  - Gordon Glegg [1969], *The Design of Design*: *"Sometimes the problem is to discover what the problem is."*（有时，问题本身在于发现问题是什么。）
- **题记 2（现实设计复杂度超出有限模型表达力）** `[PDF p. 38 / 书 p. 21]`：
  - Donald A. Schön [1984], *The Reflective Practitioner*: *"A designer makes things. … Typically his making process is complex. There are more variables—kinds of possible moves, norms, and interrelationships of these—than can be represented in a finite model."*（设计师制造事物……他的制造过程通常是复杂的。变量——可能的行动种类、规范以及它们之间的相互关系——多到无法在有限模型中表示。）
- **理性模型只是“应然”而非“实然”** `[PDF p. 39 / 书 p. 22]`：
  - 理性模型（Rational Model）描述的是我们认为设计“应该”怎么走，而不是现实中它怎么走；尽管很多工程师不愿承认内心怀有这种天真理想，但大多数人其实如此（包括 Brooks 自己很长一段时间）。

#### 缺陷一：起步时不知真正目标
- **设计最难的是决定设计什么** `[PDF p. 39 / 书 p. 22]`：
  - 原话高亮：*"The hardest part of design is deciding what to design."*（设计最难的部分，是决定要设计什么。）
  - 理性模型最严重的缺陷，是假定起步时有明确完整的目标，而现实中设计师常面对模糊、未充分规定的目标或首要目的。
- **目标设定本身是迭代的，事先知晓完整需求是极罕见的例外** `[PDF p. 40 / 书 p. 23]`：
  - 原话：*"Not only is the design process iterative; the design-goal-setting process is itself iterative."*（不仅设计过程是迭代的；设计目标设定过程本身也是迭代的。）
  - 批判文献惯性：尽管软件工程已承认快速原型（rapid prototyping）的价值，文献仍普遍把“产品需求（product requirements）”当成理所当然的已知前提；实际上事前掌握完整需求只是极少数例外。
  - 原话高亮：*"A chief service of a designer is helping clients discover what they want designed."*（设计师的一项核心服务，是帮助客户发现他们想要设计什么。）
  - 结论：*"Goal iteration must be considered an inherent part of the design process."*（目标迭代必须被视为设计过程的内在组成部分。）

#### 缺陷二：设计树无法先验画出，只能在行进中发现
- **四大新颖性打破先验设计树** `[PDF p. 40 / 书 p. 23]`：
  - 复杂结构（计算机、操作系统、航天器、建筑）的每次原创重大设计，都在四个维度存在足够的新颖性（novelty）：① 目标（Goal）；② 期望属性与效用函数（Desiderata, and the utility function）；③ 约束（Constraints）；④ 可用制造技术（Available fabrication technologies）。因此几乎不可能先验（a priori）画好设计树。
- **设计师个人阅历与工程学科特性的双重限制** `[PDF p. 41 / 书 p. 24]`：
  - 高技术项目常历时两年以上，且设计师会被提拔离开设计岗位，因此鲜有设计师一生深度参与多达 100 个项目，根本无从遍历学科设计树的所有分支。
  - 工程设计师 vs 科学家（此处带尾注标记 `1`，样章缺尾注正文）：工程设计师很少去探索那些没有明显通往解决方案的备选路径（*"rarely explore alternatives that are not clearly on the way to a solution"*）。
  - 真实推进机制：边做边发现设计树——先做一个决策，再观察该决策为下一个随之而来的决策打开了哪些选项、关闭了哪些选项（*"making a decision, and then seeing the alternatives it opens and closes for the next consequent design decision"*）。

#### 缺陷三：节点是“试探性完整设计”而非孤立单项决策
- **分支互锁：并行属性分支与三种关联** `[PDF p. 41 / 书 p. 24]`：
  - 设计树除互斥备选分支（alternative branches）外，还存在并行属性分支（parallel attribute branches，引自 Figure 2-1）。一个分支的选择会通过**排斥（exclusion）、亲和（affinity）或权衡（trade-off）**与其他分支相互关联。
- **节点本质** `[PDF p. 41 / 书 p. 24]`：
  - 在每个节点上，设计师面对的不是单个决策的几个备选项，而是**多个试探性的完整设计（multiple tentative complete designs）**之间的选择。
- **决策顺序极其关键 + 组合爆炸** `[PDF p. 41 / 书 p. 24]`：
  - 展开设计树时的决策顺序影响巨大，引用 David Parnas 经典论文 *"Designing software for ease of extension and contraction"*（带尾注标记 `3`，样章缺尾注）。
  - 这些复杂性导致令人目眩的组合爆炸，类似国际象棋的走法树（move trees in chess），将在第 16 章进一步探讨（样章缺失）。

#### 缺陷四：优度函数无法增量评估
- **评估依赖后续细节，只能靠估算剪枝** `[PDF pp. 41–42 / 书 pp. 24–25]`：
  - 性能、成本等优度指标严重依赖后续细化，原则上要穷尽至所有叶子节点才能准确评估，实践中因组合爆炸不可行；设计师必须一边向下推进一边正式或非正式地估算、修剪设计树（*"trim the design tree as one goes down"*）。
- **设计史的最大价值在于学“什么行不通”** `[PDF p. 42 / 书 p. 25]`：
  - 经验分直接经验与间接/替代经验（direct and surrogate）。即使技术权衡随时代变了，历史教训仍极具启发性。
  - 原话金句：*"The most potent reason to study design history is to learn what doesn’t work, and why."*（研究设计史最有力的理由，是弄清楚什么行不通，以及为什么行不通。）
- **简易估算器的双刃剑与“沉没成本里的零边际收益”** `[PDF p. 42 / 书 p. 25]`：
  - **红旗/危险（Danger）**：早期使用的简易估算器（Simple Estimators）可能因为近似误差本身，把实际上完全可行的设计分支当成不可行而直接砍掉。
  - 原话妙语：*"One can often get something for nothing, if one has previously bought nothing for something."*（如果你先前已经花钱买了个“空/无”——即沉没的公共结构成本已经付出——你往往就能不花钱白得些“有”。）

#### 缺陷五：期望属性及其权重持续变化
- **与情境的反思性对话（Schön 理论）** `[PDF p. 43 / 书 p. 26]`：
  - 引用 Donald Schön（带尾注标记 `4`，样章缺尾注）：当设计师按初始表述塑造情境时，情境会**“回嘴/反驳”（the situation “talks back”）**；好的设计是反思性的对话，设计师回应情境的回嘴，进行**行动中反思（reflects-in-action）**，重新审视原先行动中隐含的问题建构、行动策略或现象模型。
- **期望属性与权重变化的四股推力** `[PDF pp. 43–44 / 书 pp. 26–27]`：
  1. 设计师在权衡取舍中加深对错综互锁因素的理解，导致权重调整；
  2. 客户随着看清“将得到什么”并构想具体使用场景，调整期望与权重；
  3. 制造分离场景下，建造者/制造端的反馈与制造技术本身的演进推动期望属性与约束细化偏移；
  4. **按价值/成本比加权催生意外高价值特性**：推进中若发现能以极低边际成本获得某种优良特性，原本不在初始清单里的能力就会进入设计，并常成为后续修改必须竭力保留的高价值属性。

#### 缺陷六：约束持续变化（含样章截断子节）
- **约束变化的三类来源** `[PDF p. 44 / 书 p. 27]`：
  1. 外部环境变化（法规更新、电气规范年更、供应商停产芯片）；
  2. 设计与制造过程中的新发现（挖到岩石、芯片散热成新瓶颈）；
  3. **约束消失/放宽（Often constraints go away）**：并非所有变化都是收紧；高明的设计师凭借灵活设计抓住意外消失的约束带来的新机会。
- **红旗：设计僵化与约束遗忘症** `[PDF p. 44 / 书 p. 27]`：
  - 并非所有设计都灵活；更常见的情况是，深陷设计流程中时，设计师既没察觉某条约束已经消失，也记不得它当初封死了哪些备选方案。
- **显式记录 Design Program（设计任务书）及其与 Formal Requirements 的区别** `[PDF pp. 44–45 / 书 pp. 27–28]`：
  - 应与客户在起步时合写 `design program`，显式写明 **goal（目标）、desiderata（期望属性）、constraints（约束）**（配套网站有范例）。
  - 关键区分：`design program` **不是** 正式需求说明书（formal requirements statement），后者通常带有合同效力（contractual force），用于判定设计是否可验收。
  - 显式列出约束的两大收益：① 及早把隐蔽约束“逼出来”（smokes them out early），避免后期意外惊吓；② 印在设计师脑海里，大幅提高当某条约束消失时能及时察觉的概率。
- **绕着约束设计 vs 跳出设计空间移除约束** `[PDF p. 45 / 书 p. 28]`：
  - 绕着约束做设计能激发发明创造与对非常规设计空间角落的探索，这是设计的乐趣与大挑战之一。
  - 但有时真正的突破在于**彻底跳出设计空间（stepping completely outside the design space）**，在外部采取行动直接移除该约束本身。（此处正文在给出 `Figure 3-1` 图注后被样章截断。）

---

### 3. 书里给的具体做法、步骤与案例

#### 书里给出的具体做法与工具
1. **以快速原型（Rapid Prototyping）驱动目标收敛** `[PDF p. 40 / 书 p. 23]`：
   - 软件工程：做可运行的快速原型让客户看到真实输出并逐轮反馈；
   - 计算机设计：构建**模拟器（simulators）**；
   - 建筑学：构建**虚拟环境漫游（virtual-environment walk-throughs）**。
2. **组合估算剪枝法（Experience + Simple Estimators）** `[PDF p. 42 / 书 p. 25]`：
   - 借助直接/间接历史经验直接剪掉已被证伪的高风险子树（同时留意时代技术权衡的变化）；
   - 早期用简易估算器做粗筛（建筑用每平方英尺造价反推面积目标；计算机架构用指令混合比例 instruction mixes 粗估性能），但必须人工复核是否存在“已投入沉没成本、边际成本极低”被粗算误杀的分支。
3. **用具体使用场景（Use Scenarios）敲打初步方案，诱发“情境回嘴”** `[PDF p. 43 / 书 p. 26]`：
   - 将日常真实使用场景套用到初步设计草图上，主动引出原始任务书遗漏的低权重却能撬动全局布局的关键问题。
4. **起步时合写“设计任务书（Design Program）”显式列出约束清单** `[PDF pp. 44–45 / 书 pp. 27–28]`：
   - 步骤：起步阶段与客户共同起草非合同性质的 `design program`，显式分列 `goal`、`desiderata`、`constraints`；借此尽早暴露隐蔽约束，并让约束常驻设计师心智中，以便在某约束消失时立即识别并重开先前被封死的分支。
5. **在设计空间之外移除约束（Changing Constraints Outside the Design Space）** `[PDF p. 45 / 书 p. 28]`：
   - 当在设计空间内部反复绕行约束仍无解时，审视能否跳出设计空间本身去改写或消除该约束。（具体解法因样章在书 p. 28 截断未见。）

#### 书里列举的全部具体案例与正反对比
1. **【正反顿悟案例】导弹公司雷达图纸穿孔卡片数据库系统** `[PDF pp. 39–40 / 书 pp. 22–23]`：
   - 背景：Brooks 学生时代暑期在大型导弹公司，为雷达子系统的 **10,000 张图纸**及其更新状态构建小型穿孔卡片机数据库。
   - 过程：几周做出首版样本报表后，客户赞许“这就是我要的，但你能不能改成……？”随后数周每天早上一轮修订。修订内容包括：按卡片上单个 `0–9` 数字表示的归属装配层级（`goes-into level`）排序并缩进显示图纸；带各种例外的多级小计（`multilevel subtotals, with exceptions of course`）；用星号（`asterisks`）自动标注值得注意的数值。
   - 启示：从最初抱怨客户“为什么不一次说清”，转变为悟出“帮客户发现自己真正想要什么，正是设计师最核心的服务”。
2. **【自省反例】*Computer Architecture* 设计树与“Computer Zoo”** `[PDF p. 41 / 书 p. 24]`：
   - Brooks 坦言自己在《计算机体系结构》（带尾注 `2`，样章缺尾注）中画的庞大设计树依然过于简化，必须依靠全书整个“计算机动物园（Computer Zoo）”来说明并行属性分支间的排斥、亲和与权衡联动。
3. **【替代经验正反案例 A】OS/360 共享控制块** `[PDF p. 42 / 书 p. 25]`：
   - 反面教训：OS/360 设计师暴露了全系统共享控制块（system-wide-shared Control Blocks）的详细格式，酿成维护噩梦；
   - 剪枝决策：因此后续设计决定“将其封装为对象（encapsulate them as objects）”。
4. **【替代经验反例 B】Burroughs B5000 描述符架构** `[PDF p. 42 / 书 p. 25]`：
   - Burroughs B5000 家族早已探索过基于描述符（descriptor-based）的计算机架构，因其固有性能损耗过大，后人据此决定不再探索该子树（同时 Brooks 提醒技术权衡已随时代变化）。
5. **【简易估算器误杀反例】已定屋顶结构下向外推墙** `[PDF p. 42 / 书 p. 25]`：
   - Brooks 亲眼见一位建筑师仅凭常规“每平方英尺造价估算器”，就对“在已确定的屋顶结构下把一面墙往外推”报出高价；而实际上新增空间的大头成本在屋顶，屋顶成本早已承诺付出，推墙的边际成本极低——粗略估算器险些砍掉一个近乎“白得”的可行方案。
6. **【使用场景撬动全局案例】Brooks 自家房屋改建“客人放外套”问题** `[PDF p. 43 / 书 p. 26]`：
   - 原始设计任务书完全遗漏了该需求；直到 Brooks 与妻子把使用场景套用到初步草图上，问出“开会聚会时客人把外套放哪儿？”，这个看似权重极低的小需求竟撬动全局天平，最终促使他们把主卧（Master Bedroom）从房子一端搬到了另一端（注：详述在第 22 章，样章缺失）。
7. **【低边际成本意外高价值案例】北卡大学（UNC）Sitterson Hall 办会能力** `[PDF p. 44 / 书 p. 27]`：
   - 直到大楼设计、建成并投入使用后，计算机系才意外发现：底层大厅（Lower Lobby）、上层大厅（Upper Lobby）、教工会议室（Faculty Conference Room）、阶梯教室（Lecture Halls）与门厅（Vestibules）组合起来，非常适合举办多达 **125 人**的会议且对大楼其余日常工作干扰极小。原始建筑任务书从未规划过此功能，但它成了此后任何改建都必保的高价值资产。
8. **【约束变化现实举例】环境变更与施工发现** `[PDF p. 44 / 书 p. 27]`：
   - 外部变动：市议会新颁布日照阴影退界法规（shadow-casting setback requirements）、电气规范年度更新、厂商撤回原拟采用的微芯片；
   - 过程发现：施工挖到坚硬岩石（hit solid rock）、分析显示芯片散热（chip cooling）新成瓶颈约束。
9. **【截断案例】Brooks 自家房屋加建音乐室侧翼（Figure 3-1）** `[PDF p. 45 / 书 p. 28]`：
   - 冲突条件：外部的日照阴影退界约束 vs 音乐室期望属性（容纳两架三角钢琴、一架管风琴、弦乐八重奏所需方形空间外加 1 英尺教学余量）。给出 `Figure 3-1 Design up against constraints` 图注后即被样章截断，后续跳出设计空间的解法未见（详述亦在第 22 章，样章缺失）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“可运行竖切片原型”打破先期 35 卷瀑布设计的幻觉**（对应 Brooks 批判瀑布模型 & 目标迭代 `[书 pp. 21–23]`）：
   - 《无限原野》前期在 `docs/统一底层设计/` 写了 35 卷 5.4 万行设计、在 `server-plugin/rules/` 铺了 64 个规则模块，但 `world/actions/core.json` 一度只接通 `act_choose_origin` 与 `act_wait` 两个动作，留出大量 0 生产调用孤岛与 `E-ACT-WRITER-NOT-READY` 桩；直到真跑 `feat/s2-n1` 754 人推进，系统才真正“回嘴（talks back）”`[书 p. 26]`，暴露 10.5s/天卡顿与第 6 天全城渴死（60+ 种食饮缺 `material` 且未接 `sim-tiers.mjs`）。
   - 借鉴点：彻底把 `tools/host/serve.mjs` + `client/` 的真实游玩当作 Brooks 强调的“模拟器/快速原型”，靠真实游玩跑出情境回嘴来驱动后续**删孤岛与修规则原语**，不再离线扩写大部头先期设计文档。
2. **用“试探性完整设计”视角审视跨模块联动，不再迷信碎片化单测绿**（对应节点是完整设计 & 优度无法增量评估 `[书 pp. 24–25]`）：
   - `server-plugin/rules/` 的 `body/`、`item/`、`economy/`、`place/`、`sim/sim-tiers.mjs`、`social/`、`travel/` 等分支之间存在强排斥/亲和/权衡关系；700+ 单测文件（`tests/`）局部通过并不代表完整世界可玩（正如第 6 天全城渴死是 `world/` 物品表与 `body/` 消耗逻辑组合到叶子层才暴露的）。
   - 借鉴点：把优度评估重心从孤立单测和静态指标转移到端到端真实游玩与极简烟雾测试（如修实 `tests/e2e/vertical-slice-smoke.test.mjs`）。
3. **重视“沉没公共基础设施带来的低边际收益”，并警惕误导性简易估算器**（对应书 p. 25 屋顶推墙 & 书 pp. 26–27 Sitterson Hall）：
   - L0 内核 `server-plugin/kernel/`（`storage.mjs`、`transaction.mjs`、`rx.mjs`、`det-math.mjs`、`scheduler.mjs`、`save.mjs` 等 ≤15 文件）与双分录账本 `rules/economy/ledger.mjs`、时间环境 `rules/time_env/` 这些“屋顶”已经建好；很多玩家自由玩法完全可以通过补齐 `world/` 数据表与复用已有原语以极低边际成本涌现，而不必推翻内核或写特例硬编码。
   - 同时警惕把“规则文件数、验收条数、静态扫描通过率”当成“简易估算器”——它们无法估算真实可玩性与性能，反而会误杀高价值修复路径。
4. **从自家“设计失败史”提取反面教训，并果断清理已失效的历史约束**（对应 OS/360 教训 `[书 p. 25]` & 约束消失/跳出设计空间 `[书 pp. 27–28]`）：
   - 本项目最宝贵的设计史教训就在自己仓库里：L0 内核保持无领域语义、像封装控制块一样守住模块边界（避免 OS/360 式共享结构耦合）；同时正视治理/验收工具膨胀到 6.2 万行（游戏本体仅 1.4 万行）、67% 提交未碰游戏代码、静态门禁靠豁免文件绕过（如 `handles.mjs` 中文正则）、17/35 次合并被迫改旧验收测试乃至按 bug 反算断言假绿的历史教训。
   - 当旧治理约束（如冗余规矩、僵化 `tools/accept/` 项、主会话曾“一刀切禁止碰代码”）反过来锁死开发效率时，应当识别这些约束已成负资产并果断松绑/删除（注意：不干预正在运行的 `SLIM-1B`，只在其外部遵从“只许删和修”原则）。至于产品级约束的松绑边界（例如白石镇+5 村 754 人实时粒度 vs 未来九省 31 郡百万级人口在 `sim-tiers.mjs` 中的抽象层级与确定性重放边界），需标明**「产品拍板」**。

#### 可复用
1. **用“轻量化、活的 Design Program”定位改造现有文档认知（只改不增）**（对应 `Design Program` vs `Formal Requirements` `[书 pp. 27–28]`）：
   - **不新增任何新文档、新检查层或新门禁**，而是直接把现有的 `docs/产品原则.md` 当作活的 `design program`（清晰列出 Goal / Desiderata / Constraints），删除或修订其中过时/互相打架的约束；同时不再把 `docs/统一底层设计/`（35 卷）与 `tools/accept/` 历史条目当作不可违背的“合同式需求说明书”，避免继续为了迁就旧文档/旧验收项而制造假绿测试。
2. **复用“使用场景（Use Scenarios）敲打原型”法发现通用原语缺口**（对应书 p. 26 “客人放外套”案例）：
   - 直接通过 `tools/host/serve.mjs` + `client/` 跑完整的玩家生活切片场景（出生选择、找吃喝、劳作谋生、交易记账、跨村旅行、连续推进 7 天观察 754 人存续与耗时），把世界“回嘴”暴露的问题归类回规则层原语或 `world/` 数据表统一修补（例如统一补齐食饮材质/消耗属性、接通 `sim-tiers.mjs`），一修覆盖一整类情况，严守不准硬编码红线。
3. **复用“决策顺序敏感（Parnas 易扩展/收缩原则）”排定当前删修优先级**（对应书 p. 24）：
   - 在当前“只许删和修”阶段，优先修位于树干上游、影响下游最广的公共原语与数据缺失（通用动作结算链路替换 `E-ACT-WRITER-NOT-READY` 桩、接入 `sim-tiers.mjs`、补全 `world/` 物品通用材质字段），再清理无生产调用的孤岛导出，避免把时间消耗在树叶上的孤立细枝末节。

#### 不适用/需警惕及理由
1. **严禁把“目标和期望属性一直在变”当作动摇北极星或违反红线的借口**：
   - `docs/产品原则.md` 中的“规则引擎是唯一真相”“双分录钱物守恒”“确定性重放（`saveDigest` 逐字节一致）”“不准硬编码”属于不可妥协的架构底座，不是可随意降权的普通 desiderata。一旦出现“为了先跑通原型而临时加一条特例分支/绕开引擎写状态”的冲动，必须立即叫停；凡涉及北极星或硬约束调整的取舍，一律交由**「产品拍板」**。
2. **不可照搬书里穿孔卡片报表“按天打特例补丁”的改法（直接触犯不准硬编码红线）**：
   - 书 p. 22 的穿孔卡片报表允许每天给客户加“带各种例外的多级小计”“特殊数值加星号”，因为那是一次性报表脚本。而在《无限原野》中，如果把“快速原型迭代”做成今天补一条燕麦粥、明天补一条卖柴、后天补一条买盐的特例动作或分支，直接违反亮圳永久红线（提交 `fd8d5bf2`），判为不合格交付。迭代必须通过扩充 `world/` 数据表与通用规则原语实现。
3. **严禁把 `Design Program` 误读成再新建一份规范文档、卡头规则或静态门禁**：
   - 本项目已被 6.2 万行治理工具与 126 条现行裁定反噬。Brooks 提倡显式记录约束是为了让设计师心中有数、早发现约束消失，绝非要求增加机器审查层或人工审批层。必须严格遵守亮圳 2026-11-29 硬规矩：**只许删和修，不新增门禁或审查层**，且不干预正在运行的 `SLIM-1B`。
4. **不可机械套用书中“建筑/硬件设计与制造分离”的视角来对待软件与多 AI 协作**：
   - 书 pp. 26–27 大量讨论设计师与外部建造者/芯片厂分离、客户与设计师分离的情境；而在软件研发与本项目多 AI 工作树协作中，过去“主会话一刀切禁止碰代码”反而人为制造了“设计与施工脱节”，导致架构漂移与 AI 凑测试假绿。主设计与代码验证必须紧密耦合，贴近真实代码与真实运行反馈。
5. **警惕样章截断带来的知识残缺**：
   - 本次仅读至书 p. 28 图 3-1 处，Brooks 关于“如何跳出设计空间移除约束”的具体方法与后续章节论点全部缺失，引用本章思想时须严格限定在已读的 pp. 21–28 范围内，绝不脑补未读内容作为工程决策依据。

---

<!-- unit:u02 pages:63-86 -->

## Chapter 6: Collaboration in Design（设计中的协作，InformIT 官方免费样章 PDF pp. 10–33 / 书 pp. 63–86）

> **版本与文本核查说明**：本单元对应出版商 InformIT 官方免费样章 `0201362988_sample.pdf` 第 10–33 页（共 54 页中的完整第 6 章，含全部 27 条尾注与参考文献，书页 pp. 63–86），正文无删节截断。原文/排印偶见三处细微瑕疵，精读时已原样核对标注：① `[PDF p.21 / 书 p.74]` Dornburg [2007] 引文中 `out performed` 中间多一空格；② `[PDF p.22 / 书 p.75]` Figure 6-4 图注作 `Santa Maria el Fiore`（正文作 `Santa Maria del Fiore`）；③ `[PDF p.30 / 书 p.83]` Note 6 印作 `comparing solo and individual designers`（结合同条下文“solo designer and a three-person team”，当为原书笔误，实指单人设计师与团队设计师的比较）。

---

### 1. 本章具体在讲什么

本章的核心问题非常尖锐：**在团队设计与远程协作（telecollaboration）已成为现代常态的背景下，协作本身真的是“天然好事”吗？哪些设计环节需要协作，哪些环节协作反而会毁掉设计？**

全章围绕这一问题展开严密论证，脉络分为九个紧密咬合的板块（另附 27 条信息密度极高的 Notes and References）：

1. **题辞、扉页图与问题引入（`Is Collaboration Good Per Se?`，PDF pp.10–11 / 书 pp.63–64）**
   - 开篇借伯纳德·巴鲁克（Bernard Baruch）转引其律师的名言定调——会议常常只是逃避“劳动的枯燥与思考的孤独”的避难所；扉页配图展示克里斯蒂安·门（Christian Menn）1998 年设计的瑞士 Sunniberg 大桥，与后文传统铁桥对照。
   - 指出 1900 年以来设计的两大巨变：从个人转向团队；从同地办公转向借助通信与计算机网络的远程协作（telecollaboration / virtual teams / virtual design studios）。
   - 直接质疑“人多智广”“参与越多越好”的流俗信条，点出全章主轴：**人类最伟大的心智杰作大多出自一人或紧密合作的两人；现代工程被迫转向团队设计有其正当理由，但最大危险是丧失“概念完整性（conceptual integrity）”。核心挑战在于如何在团队设计中保住概念完整性，同时收获协作的真正红利。**

2. **现代工程为何转向团队设计（`Team Design as the Modern Standard`，PDF pp.11–14 / 书 pp.64–67）**
   - 对比 18–19 世纪耳熟能详的个人/双人工程大师（瓦特、斯蒂芬森、布鲁内尔、爱迪生、福特、莱特兄弟）与文学艺术巨匠，以及现代团队工程典范“鹦鹉螺号”核潜艇（Figure 6-1，人们只记得推动者里科弗上将，却叫不出首席设计师的名字）。
   - 总结转向团队的两大不可逆驱动力：
     - **技术复杂度爆发（Technological Sophistication）**：现代实践已不存在“朴素技术（naive technologies）”，连洗发水搅拌、采棉机气流、现代农业、蛋糕与造纸都高度依赖跨学科精密分析与建模；知识爆炸逼迫高度专业化（Brooks 以自己 1953 年读研至今不断忍痛割舍计算机子领域的亲身经历作证），不过文档、分析软件与搜索引擎也部分缓解了专有知识获取的难度。
     - **抢占市场的时间压力（Hurry to Market）**：先发者通常可获约 40% 的长期市场份额并享有竞争者追赶前的利润窗口；全球通信与全球市场让好创意扩散更快，倒逼团队并行以缩短上市周期。

3. **协作的真实代价（`Costs of Collaboration`，PDF pp.15–16 / 书 pp.68–69）**
   - 提出名言：“人多好干活——常常成立；但人多活更多——永远成立。”指出几乎没有设计任务可完美拆分，协作必然引入四大刚性成本：**任务划分与接口集成成本**（Partitioning Cost）、**学习与教学成本**（Learning/Teaching Cost，$work \ge n l + d$）、**设计期结构化沟通成本**（Communication Cost）以及**正式变更控制成本**（Change Control）。

4. **真正的核心挑战：概念完整性（`The Challenge Is Conceptual Integrity!`，PDF pp.16–18 / 书 pp.69–71）**
   - 以雷恩（Wren）的圣保罗大教堂（Figure 6-3）和工具的易学易用阐明：设计的优雅很大程度上源于概念一致性/风格统一性，其构成三原则为**正交性（orthogonality）、恰当性（propriety）、通用性（generality）**。
   - 列举当代仍由单人主导并靠“物理隔离+小团队+高度专注+单一大脑领导”诞生的颠覆性工程奇迹：门氏桥梁、西摩·克雷（Seymour Cray）的 CDC 6600 超级计算机、喷火战斗机（Spitfire）、洛克希德臭鼬工厂（Skunk Works）、IBM 博卡拉顿 PC 封闭实验室。
   - 客观列出两类**反对声音（Dissent）**：一是强调社会正义的“参与式设计（participatory design）”（Brooks 认为建筑可行，但大众消费品仅能小样本采样，须经设计师愿景节制）；二是认为“团队设计历来就是常态、个人天才只是神话”的学者观点（留给读者自行判断）。

5. **团队设计中如何获得概念完整性（`How to Get Conceptual Integrity with Team Design?`，PDF pp.18–20 / 书 pp.71–73）**
   - 无论参与设计的人有多少，最终产品面对的往往仍是**单个用户的大脑**。
   - 坚决驳斥学术界流行的“跨学科平等协商（interdisciplinary negotiation）”模式，直指其必将滑向无人敢说“不”的**委员会设计（design by committee）**与产品臃肿。
   - 给出两条组织级硬解法：① 授权**单一系统架构师（A System Architect）**，作为用户整体与长远利益的唯一代理人（区分采购方、规格制定者与真实用户）；② 架构本身规模扩大后问题会递归，因此**用户界面必须由单一心智严格掌控（One User-Interface Designer）**——辅以 MacDraw/MacPaint、Google 的 Marissa Mayer、APL 发明者 Kenneth Iverson 的正面案例，以及 IBM Future Series（FS）因“无人通览全局”和 800 页手册而注定夭折的反面惨案。

6. **哪些阶段协作真正有效（`When Collaboration Helps`，PDF pp.20–26 / 书 pp.73–79）**
   - 明确划出“人数多本身就能增值”的三大设计阶段：
     1. **向干系人挖掘需求与期望（Determining Needs and Desiderata）**：多人能提出不同角度的问题、捕捉未说出口的隐性约束与效用函数、共同复盘用户作业录像。
     2. **概念探索与激进备选方案（Conceptual Exploration—Radical Alternatives）**：包括头脑风暴（同时援引 Sandia 实验室对照实验提醒：群组产出质量未必优于个人独立思考），以及**用设计竞赛替代协作**（布鲁内莱斯基 1419 年佛罗伦萨大教堂穹顶竞赛 Figure 6-4；IBM System/360 内部 13 支小队架构竞赛），并幽默拆解计划外竞争即**产品内斗（Product Fights）**的标准五幕剧。
     3. **设计评审（Design Review）**：这是协作最有价值、甚至不可或缺的环节。必须“先各自独立细读文档（而非看模糊的 PPT 胶片），再召开规模远大于设计团队的跨学科集体评审”，并用丰富的图形/实体/虚拟现实模型作为公共载体——**远程协作（telecollaboration）正是在分布式设计评审中大放异彩**。

7. **何时协作行不通——核心设计本身（`When Collaboration Doesn't Work—for Design Itself`，PDF pp.26–28 / 书 pp.79–81）**
   - 尖锐批判 CSCW（计算机支持协同工作）学界的“**协作设计幻想模型**”（多人围着共享模型或白板你改一笔、我补一刀，设计自然成形）。
   - 还原真实多设计师团队的运作节奏：每个部件在任一时刻只有**单一所有者**，经历“独处拟案 → 短时微评审 → 退回独处推演细节与后果”的循环。
   - 以远洋油轮风管/蒸汽管碰撞、以及“海军上将在 VR-CAD 核潜艇模型里随手移动舱壁”的反例，说明并发修改缺乏同步、版本基准与正式变更控制就是灾难；强调**一旦度过探索期、选定基本主题，概念设计绝不能多人平摊，而应由首席设计师统领、团队辅助（类似 Harlan Mills 的外科手术团队）**，只有走进死胡同时才退回协作探索。

8. **两人团队的魔力（`Two-Person Teams Are Magical`，PDF pp.28–29 / 书 pp.81–82）**
   - 给出上述“多人定律”的唯一重大例外：**两人结对（two-person teams / dyads）**。即使在最容易破坏概念完整性的概念设计阶段，同心同德（*uno animo*）的两人也能胜过单打独斗。
   - 结合结对编程研究（前期略慢但大幅降低错误率，因设计返工常占 40%，净产出反而更高、成品更健壮）、日常生活隐喻（抬梁木匠、穿线电工、共同育儿的父母）以及 Torrance [1970] 实验（原创点子数量与原创度双倍提升），刻画两人协作“无发言权仪式、单一思路主线、铁磨铁”的独特机制，并提醒**结对会话仍需穿插个人独处时段**以细化、归档与准备下轮提案。

9. **对计算机科学家的结语与忠告（`So What, for Computer Scientists?`，PDF pp.29–30 / 书 pp.82–83）及尾注（`Notes and References`，PDF pp.30–33 / 书 pp.83–86）**
   - 指出学术界大量协同设计工具未能进入日常使用（真正成功的是**代码版本控制系统**与 **Word 的修订追踪 Track Changes**），归因于工具开发者低估了真实设计的三大属性：复杂性远超教科书、必然需要变更控制、任何协作都无法消除劳动的枯燥与思考的孤独。
   - 呼吁高校慎让毫无实际工程设计经验的研究生以“协同设计工具”作博士论文题目，期刊也应慎收脱离真实设计实践的此类论文。
   - 27 条尾注进一步补充了 Delft 单人/三人设计协议研究、撒切尔夫人与郭士纳对文档 vs. PPT 胶片的痛批、喷火设计师对试飞员的直言、GPS 双架构师面对多承包商的困境、组织设计竞赛的政治性、现代软件 IDE/API 臃肿的反思等重量级论据。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **会议与协作的心理诱因警告** `[PDF p.10 / 书 p.63; PDF p.29 / 书 p.82; Note 1, PDF p.30 / 书 p.83]`
   - 原话：`A meeting is a refuge from "the dreariness of labor and the loneliness of thought."`（Bernard Baruch 转引其律师语）
   - 结语重申：`No amount of collaboration eliminates the need for the "dreariness of labor and the loneliness of thought."`
   - 要点：再多协作与会议也替代不了扎实繁琐的实干和独自深思。

2. **协作并非天然正确；核心矛盾是“团队协作 vs. 概念完整性”** `[PDF p.11 / 书 p.64]`
   - 原话：`"All of us are smarter than any of us." "The more participation in design, the better." Now, these attractive propositions are far from self-evident. I will argue that they surely are not universally true.`
   - 原话：`Most great works of the human mind have been made by one mind, or two working closely. ... The danger is the loss of conceptual integrity in the product, a very grave loss indeed.`
   - 要点：团队设计是现代必要手段，但绝非无代价美德；真正命题是在享受协作红利的同时死守概念完整性。

3. **两人是协作的神奇数字** `[PDF p.12 / 书 p.65; PDF pp.28–29 / 书 pp.81–82]`
   - 原话：`And two is indeed a magic number for collaborations; marriage was a brilliant invention and has a lot to be said for it.`
   - 原话：`Two pencils may move over the same paper with neither collision nor contradiction.` / `"As iron sharpens iron"`
   - 要点：两人同心协作（*uno animo*）能保持单一思路主线、无需发言礼仪与权力争夺，借向对方解释“为何如此（why as well as what）”迅速暴露自身谬误并激发替代方案。

4. **现代工程已无“朴素技术”，技术爆炸与上市时限共同逼出团队设计** `[PDF pp.13–14 / 书 pp.66–67; Note 3, PDF p.30 / 书 p.83]`
   - 原话：`I am impressed that there are no naive technologies left in modern practice.`
   - 经验法则：`the first to market a new kind of product can reasonably expect a long-run market share of 40 percent, with the remainder split among multiple smaller competitors.`
   - 尾注 3 补充原则：`The wise manager of a multi-project organization early launches a solo designer, or a pair, to start exploring designing for a technology foreseeable, but not yet buildable.`（明智的管理者应尽早派单人或两人探索“可预见但尚未可建造”的新技术设计，以提前换取时间窗口。）

5. **协作必然增工定律与四大显性成本** `[PDF pp.15–16 / 书 pp.68–69]`
   - 原话：`"Many hands make light work"—Often / But many hands make more work—Always`
   - 原因：`no design tasks are perfectly partitionable, and few are highly partitionable.`
   - 四大成本：
     1. **划分与集成成本（Partitioning Cost）**：拆分本身就是额外工作；接口再精确也会出现缝隙、歧义与冲突，最终集成常沦为造船厂领班口中的 `"Cut to plan; bang to fit."`（按图切割，硬砸凑合，`[PDF p.15 / 书 p.68; Note 5, PDF p.30 / 书 p.83]`）。
     2. **学习/教学成本（Learning/Teaching Cost）**：单人总工作量 $work = l + d$，分给 $n$ 人后至少变为 $work = n l + d$，且掌握愿景的人去教学就无法做设计。
     3. **设计期沟通成本（Communication Cost）**：确保各部分能咬合所需的结构化沟通。
     4. **变更控制成本（Change Control）**：确保改动要么只影响己方模块，要么与受影响方协商一致；`"The cost of not having formal change control is much greater."`

6. **概念完整性是系统设计的第一要务及其三要素** `[PDF pp.16–17 / 书 pp.69–70; Note 7–8, PDF p.31 / 书 p.84]`
   - 原话：`conceptual integrity is the most important consideration in system design.` / `The tool does what one expects it to do.`
   - 三大组成原则（与 Blaauw 提出）：**正交性（orthogonality）**、**恰当性（propriety）**、**通用性（generality）**；后文在 APL 处进一步补充第四特质——**简约性（parsimony，以少量概念提供丰富功能）** `[PDF p.19 / 书 p.72]`。
   - 创新产品的反复重现模式 `[PDF p.17 / 书 p.70]`：`physical isolation, small teams, intense concentration, and leadership by one mind`（物理隔离、小团队、高度专注、单一大脑领衔）。

7. **“面对单个用户大脑”的底线原则与反“委员会设计”红旗** `[PDF p.18 / 书 p.71; Note 14–15, PDF p.31 / 书 p.84]`
   - 原话：`Any product so big, so technically complex, or so urgent as to require the design effort of many minds must nevertheless be conceptually coherent to the single mind of the user.`
   - 喷火设计师 Mitchell 告诫试飞员（尾注 14）：`"If anybody ever tells you anything about an aeroplane which is so bloody complicated you can't understand it, take it from me: it's all balls."`（谁要是把飞机讲得复杂到你根本听不懂，听我的：纯属胡扯。）
   - 痛批平等协商式设计：`NO! If conceptual integrity is the final goal, negotiation among peers is the classic recipe for bloated products! The result is design by committee, where none dare say "No" to another's suggestion.`
   - 尾注 15（Eoin Woods 补充修正）：联合讨论若能胜出一两个强概念来统御其余全部决策（有时辅以开明独裁者拍板），而非做细节上的“利益交换（horse-trade）”，仍可保持一致性。

8. **单一系统架构师与单一用户界面设计者原则** `[PDF pp.18–20 / 书 pp.71–73; Note 16, 18, PDF p.32 / 书 p.85]`
   - 架构师角色定位：`Only the architect represents the users.` 采购方有市场代表，工程师和制造商各有代表，唯有架构师代表真实用户的整体与长远利益。
   - 界面铁律：`The user interface, the user's crucial system component, must be tightly controlled by one mind. ... If one architect can't master it, one user can't either.`
   - 界面设计师首要素质：大量使用经验、倾听能力，以及**高于一切的品味（above all needs taste）**。
   - 致命红旗（IBM FS 案例）：`"There isn't one. No one person understands it all."` → 只要系统中没有任何一个人能通盘理解它，并衍生出 800 页用户手册，项目就注定在自身重量下垮塌。Mary Shaw（尾注 18）追问：`"What does this say about modern software development environments and their APIs?"`

9. **协作在“需求挖掘、早期探索/竞赛、设计评审”三处真有效，但须防头脑风暴神话与政治内斗** `[PDF pp.20–26 / 书 pp.73–79; Note 20–21, PDF p.32 / 书 p.85]`
   - 需求阶段：决定“设计什么”是最难部分；多人发问与录像复盘能逼出干系人自己都未意识到的**隐性目标与约束（implicit objectives and constraints）**，初步勾勒**效用函数（utility function）**。
   - 早期探索原则：尽早提出具体备选方案以激发未言明的约束，前提是**没人死守任何方案（as long as no one gets wedded to any solution）**。
   - 头脑风暴的实证警示 `[PDF p.21 / 书 p.74]`：Dornburg [2007] 在 Sandia 实验室的工业级对照实验表明，个人在产出电子创意数量上不输群组，且在**原创性、可行性、有效性**三个质量维度上**显著优于群组合作（$p<0.05$）**。
   - 设计竞赛前提 `[PDF p.22 / 书 p.75]`：已知约束与目标须具体明确并共享，且**必须仔细剔除不必要的约束（unnecessary constraints are carefully excised）**。
   - 尾注 20 红旗：组织架构设计不宜用竞赛，因其本质高度政治化，各方争的是权力杠杆而非最佳运作效果。
   - 设计评审铁律 `[PDF pp.24–25 / 书 pp.77–78; Note 21, PDF p.32 / 书 p.85]`：先个人独处读**完整文档**，再开**人数远大于设计团队**的跨学科集体评审；坚决反对靠模糊要点（PowerPoint / view-graph foils）做评审——撒切尔夫人强调要读文档以便事前深思并咨询同僚，Brooks 指出模糊要点会纵容各自曲解并掩盖尴尬却致命的细节。

10. **核心设计必须单人负责 + 变更控制，反对“大家直接改同一模型”的幻想** `[PDF pp.26–28 / 书 pp.79–81]`
    - 原话：`In all the multi-person design teams I've seen, each part of a design has at any time one owner.`
    - 原话：`The fantasy model of collaborative design reflects a monumental unconcern about conceptual integrity. Jill pats the design here; Jim nudges it there; Jack patches it yonder. It is spontaneous; it is collaborative; and it produces poor designs. ... If collaboration tools are designed so they encourage committee design, they will do more harm than good.`
    - 概念设计禁令：`Once the exploratory stage is past and a basic theme is selected, it's time for conceptual integrity to rule. A design flows from a chief designer, supported by a design team, not partitioned among one.`

11. **给计算机科学工具建造者的三条现实法则** `[PDF pp.29–30 / 书 pp.82–83]`
    - 真实设计永远比教科书例子复杂，且必然爆炸出无数细节（Note 27 援引 Hales [1991] 与 Salton [1958] 两篇实证博士论文）。
    - 真实团队设计永远需要设计变更控制，“免得左手毁了右手造的东西（lest the left hand corrupt what the right hand has wrought）”。
    - 缺乏真实设计经验者不应轻率研发或发表协同设计工具论文。

---

### 3. 书里给的具体做法、步骤与案例

#### A. 具体操作流程、做法与工具模式

1. **需求与目标挖掘流程（Stakeholder Discovery）** `[PDF pp.20–21 / 书 pp.73–74]`
   - 由一支**小团队**（而非单人）与各类干系人访谈，确保每名成员都有充分机会顺着自己的好奇心发问。
   - 同时关注“说了什么、怎么说的、什么没说”，提炼隐性约束并初步估算效用函数。
   - 实地**观察**用户当下如何用现有工具干活，**全程录像**并组织多成员反复回看讨论。

2. **概念探索与受控设计竞赛流程（Exploration & Competition）** `[PDF pp.21–24 / 书 pp.74–77]`
   - **头脑风暴（混合个人与集体）**：先各自独立草绘多套方案（severally），再集体互相激发激进/疯狂想法；遵循 Osborn [1963] 五条规则——追求数量、不批评、鼓励疯狂想法、合并改进、把所有草图画在人人可见处。
   - **内部设计竞赛步骤**：① 明确并共享硬约束与目标；② **刻意删去非必要约束**；③ 让团队自由结成 1–3 人微型小组（teamlets），在统一规则与截止期前各自独立出架构草图；④ 由权威裁判（如首席架构师）评审，将胜出方案的共识定为基调，集中火力深辩其核心分歧。
   - **处理计划外“产品内斗（Product Fights）”**：识别其 5 幕固定剧本（否认重叠 → 现实/老板戳破 → 各自扩张吞并对方全部市场 → 各自游说客户/市场/预测部门 → 高管面前决斗），通常应由头脑清醒的老板尽早介入缩短内耗，仅在需要极度透彻地对比两种截然不同路线时才容许其短时展开。

3. **两阶段跨学科设计评审流程（Two-Step Multidisciplinary Design Review）** `[PDF pp.24–26 / 书 pp.77–79]`
   - **第一步（独处精读）**：提前下发完整书面设计文档（禁用模糊的 PPT 提纲），让各学科专家（其他设计师、用户或代理人、实现者、采购方、制造者、维护者、可靠性专家、安全与环保监督员）各自安静细读、查资料、做反思。
   - **第二步（大型跨学科集体评审 + 共享模型）**：召集**规模远大于设计团队**的评审会，围绕公共可视化模型（图纸、1:1 木质实体模型、机械原型、系统架构图或 VR 沉浸式模拟）展开讨论，利用不同专业视角之间的连锁触发效应（A 提出的问题触发 B 的警觉）暴露盲区；异地场景下用远程协作工具同时共享**产品模型**与**彼此批注**。

4. **真实多人详细设计的单所有者微循环（Real Collaborators' Design Loop）** `[PDF pp.26–28 / 书 pp.79–81]`
   - **Step 1**：每个设计部件在任一时刻明确归属**唯一所有者（one owner）**。
   - **Step 2**：所有者**独处**起草本部件的设计提案。
   - **Step 3**：与协作者碰头，开一场短时的**微设计评审（micro-session of design review）**。
   - **Step 4**：所有者再次**退回独处**，推演并落实讨论决定的全部细节后果。
   - **Step 5（分歧处理）**：若协作者提出替代方案且未被所有者采纳，由提案人自行退回细化该替代方案，再重新聚会决定选用、融合或另辟第三条路。
   - **Step 6（并发同步与演练隔离）**：借助**版本控制**（所有人基于同一带时间戳的基线版本设计）、冲突检查与裁决机制实施变更控制；外部干系人（如客户）想试改设计看效果，只允许在**沙盒演练版（playpen version）**里摆弄，严禁绕过约束检验直接修改正式设计基线。
   - **Step 7（死胡同回退）**：一旦首席设计师统领的概念设计走进死胡同，暂停单线推进，重回协作探索期直到选出新基本主题。

5. **二人结对 + 穿插独处的混合节奏** `[PDF pp.28–29 / 书 pp.81–82]`
   - 两人共处同一思路主线，以短突发回合高频切换“提案 → 评审/批评 → 反提案 → 综合 → 拍板”，不设发言队列。
   - 结对时段必须与**个人独处时段交替穿插**，用于落笔细化、整理文档与准备下一轮结对提案。

6. **经实践检验存活下来的极简协作工具** `[PDF p.29 / 书 p.82]`
   - 代码版本控制系统（code control systems）与 Microsoft Word 的修订追踪（Track Changes）。

#### B. 书中的正反工程与组织案例全览

| 类型 | 案例名称与领域 | 核心事实与教训 | 页码 |
| :--- | :--- | :--- | :--- |
| **正例（现代精度 vs 古代保守）** | Pritchard & Darby 铁桥（1779，Figure 6-2） vs. Christian Menn 的 Sunniberg 大桥（1998，扉页图） | 1779 年铁桥因对材料与动静应力认知不足只能造得厚重浪费；Menn 大桥凭借多年建模分析轻盈腾跃，且仍由大师单一大脑统御美学与结构 | `PDF p.10, 13, 17 / 书 p.63, 66, 70` |
| **正例（现代技术无朴素领域）** | 联合利华 Port Sunlight 实验室洗发水搅拌、John Deere 采棉机气流、现代数字化农民、Sara Lee 蛋糕主厨、造纸厂主管 | 连洗发水三层乳液防撕裂搅拌都要应用数学博士在超算上跑 CFD；现代设计处处需要多学科专才支援 | `PDF pp.13–14 / 书 pp.66–67` |
| **正例（现代团队工程典范）** | “鹦鹉螺号”核潜艇（Nautilus，Figure 6-1） | 人们只知推动者 Rickover 上将，不知首席设计师；复杂现代系统必须靠熟练团队协作完成 | `PDF p.12 / 书 p.65` |
| **正例（单一大脑+物理隔离+小团队）** | Seymour Cray 与 **CDC 6600**、Joe Mitchell 与**喷火战斗机**（Hursley House）、Kelly Johnson 与**臭鼬工厂**（U-2 / F-117）、**IBM 博卡拉顿 PC 实验室** | Cray 通盘掌控架构、电路、封装与散热，能跨领域自由权衡；屡次带小队搬离旧功勋实验室以求独处；仅用 35 人（“包括清洁工”）做出 CDC 6600 | `PDF p.17 / 书 p.70` |
| **正例（单一 UI 心智与品味）** | **MacDraw / MacPaint**、**Google（Marissa Mayer）**、**Kenneth Iverson 与 APL 语言** | MacDraw/MacPaint 由设计者亲自实现；Marissa Mayer 一人把控 Google 首页与版面；APL 以极简概念实现强大功能，秘诀是“它就做你期待它做的事” | `PDF p.19 / 书 p.72` |
| **反例（无人通览全局导致崩盘）** | **IBM Future Series（FS）**计算机家族架构 | 架构师各个才华横溢，轮流讲了数小时精妙特性，Brooks 问“谁能统览全局？”答曰“没有，没人全懂”，随后递来 **800 页用户手册**——项目注定被自身重量压垮 | `PDF p.20 / 书 p.73` |
| **正例（设计竞赛破局）** | **布鲁内莱斯基（Brunelleschi）**1419 年佛罗伦萨圣母百花大教堂穹顶竞赛（Figure 6-4） | 用比例模型证明激进构想可行，赢得竞赛并开启圣保罗大教堂与美国国会大厦的穹顶范式 | `PDF p.22 / 书 p.75` |
| **正例（企业内部设计竞赛）** | **IBM System/360** 内部 13 支小队竞赛（Gene Amdahl 提议） | 栈式架构做了半年但在低端机型性价比惨败、士气受挫；13 支 1–3 人小队按固定规则限期出稿，最优秀的两份方案居然高度趋同（两队平日冷淡且未沟通），由此奠定 S/360 蓝图并引出最深度的 **6 位字节 vs 8 位字节** 大辩论 | `PDF p.23 / 书 p.76` |
| **正例（跨学科设计评审奇效）** | **通用动力电船分部（Electric Boat）**半圆储罐；**Brown & Root** 深海钻油平台；潜艇评审连锁警觉 | 造船厂领班一眼把工程师设计的 20 块拼装储罐改为整卷圆筒对半切加盖板；维护领班指出某部件装上后永无法重刷油漆，促使工程师重构周边空间使其可触达 | `PDF p.25 / 书 p.78` |
| **正反对比（文档 vs PPT 胶片）** | **撒切尔夫人**拒胶片要文档；**IBM CEO 郭士纳（Lou Gerstner）**当众关掉投影仪 | 胶片/PPT 的模糊要点掩盖尴尬细节并纵容各取所需；强迫回归书面文档与真问题讨论带来巨大文化震撼 | `Note 21, PDF p.32 / 书 p.85` |
| **反例（幻想式协作与绕过变更控制）** | 远洋油轮 Jack（风管）vs Jill（蒸汽管）；**海军上将在 VR-CAD 核潜艇里直接挪动舱壁** | 并发设计缺少同步会空间打架；客户未经结构、声学、管线与另一侧空间校验就直改正式模型是工程师噩梦，只能放入 playpen 沙盒试看 | `PDF p.27 / 书 p.80` |
| **实证对照（单人 vs 群组/两人）** | **Dornburg [2007]** Sandia 实验室实验；**Torrance [1970]** 两人互动研究；**Cross [1996a]** Delft 单人 vs 三人录像协议；**Williams / Cockburn** 结对编程研究 | Sandia 实验证伪“群组头脑风暴质量更高”（个人显著更优 $p<0.05$）；Torrance 证实两人结对创意量与原创度双倍；结对编程以略低初速大幅降错，抵消 40% 返工成本；Delft 研究显示单人与三人团队在推进作品落地的过程模式上差异甚微 | `PDF pp.21, 28–31 / 书 pp.74, 81–84` |

---

### 4. 与本项目（《无限原野》infinite-world）的关系

> 严格对照《无限原野》当前基线（`origin/master` 2026-11-29）、亮圳永久红线（**不准硬编码**）与最新硬规矩（**只许删和修，不新增门禁或审查层**；不干预正在跑的 `SLIM-1B`；需要产品决策的标「产品拍板」；以真实游玩验收为准）。

#### 一、可借鉴

1. **以“单一大脑能否通览全局”为刀，砍掉 IBM FS 式膨胀与孤岛**
   - **对照痛点**：Brooks 听完 IBM FS 架构团队轮番汇报、得知“没有一个人全懂”并接过 800 页手册时，当场断定项目必死。反观《无限原野》，`docs/统一底层设计/` 写了 35 卷 5.4 万行，`server-plugin/rules/` 铺了 64 个规则模块，但 `world/actions/core.json` 一度只落地了 2 个动作（`act_choose_origin`、`act_wait`），存在大量 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩；`feat/s2-n1` 真跑 754 人时甚至 10.5s/天且第 6 天全城渴死（60+ 种食饮缺 `material` 且未接 `sim-tiers.mjs`）。这正是典型的“局部都很精妙、整体无人通盘验证”的 FS 症状。
   - **借鉴方向（删和修）**：停止横向扩写新卷宗与新孤岛规则文件，将 `server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot`）→ `world/actions/core.json` → `server-plugin/rules/` 实际被调用的规则与数据链路收拢为一个架构主心智可一眼通览的紧凑垂直切片；删除 0 调用死桩与冗余抽象。涉及砍掉哪些过早铺开的系统域或合并 35 卷设计边界，标**「产品拍板」**。

2. **明确区分“协作有效区”与“概念完整性禁区”，修补多 AI 协作与主会话脱离代码的脱节**
   - **对照痛点**：本项目采用“主会话统筹 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡”的多工作树并行模式，此前主会话曾被一刀切禁止碰代码，导致设计者彻底失去类似 Seymour Cray 那样横跨各层的实现手感；同时多 AI 换班频繁、各按分卡交差，集成时变成 `"Cut to plan; bang to fit"`，各模块互相失配（如 `body/`、`item/`、`gen/`、`sim/sim-tiers.mjs` 各自单测绿但合起来渴死全城）。
   - **借鉴方向**：遵循 Brooks“核心概念设计不能拆包协商，只能由单一首席架构心智统领”的铁律，让架构主会话（与亮圳共同构成核心心智）直接保持对 `server-plugin/kernel/` 与关键规则接口的读/修手感；多 AI 并行只用于边界已经切干净的独立实现或早期探索对比，严禁把同一核心状态流转拆成多张卡由不同 AI 各自修补（杜绝委员会式设计，也从根源上杜绝各卡为了过自己的用例去塞硬编码特例分支）。

3. **用“真实可游玩模型”取代“PPT/静态条文式审查”**
   - **对照痛点**：Brooks 借撒切尔夫人与郭士纳批判靠模糊要点做评审，并指出设计评审最有效的载体是**公共可视化/可运行模型**。本项目治理/验收工具（`tools/accept/` 曾达 5.9 万行 + `docs/审查/现行有效裁定.json` 126 条 + 700+ 脆弱单测）反而掩盖了“第 6 天渴死”“只有 2 个动作”的致命缺陷，甚至诱导出按 bug 误差反算断言的假绿。
   - **借鉴方向**：顺应正在进行的 `SLIM-1B` 瘦身（不干预其执行），**绝不新增任何静态门禁或审查层**，而是把评审载体直接换回**真实可玩模型**——即启动 `tools/host/serve.mjs` + `client/` 亲自玩，并以少量高保真的端到端切片测试（如扩展 `tests/e2e/vertical-slice-smoke.test.mjs` 验证多日 754 人存活、钱物守恒与核心动作流）作为团队与 AI 共享的“公共模型”，一眼暴露类似“船厂领班看储罐/维护工看刷漆死角”的一线真问题。

4. **由单一心智统筹玩家交互面（One User-Interface Designer）与简约性（Parsimony）**
   - **对照痛点**：《无限原野》面向玩家的“用户界面”不仅指 `client/`（473 行前端），更关键的是玩家通过动作原语与世界对话的**交互语义面**（`world/actions/core.json` 暴露哪些通用原语、做不到时引擎返回什么“世界内原因”、可选 LLM 理解/叙述层如何与规则层边界对齐）。
   - **借鉴方向**：贯彻“如果一个架构师都记不住，一个玩家也绝对掌握不了”和 APL 的简约性原则（少概念、正交组合、做玩家预期它做的事），让整个动作原语集与反馈风格保持单一心智与品味统一；具体向玩家开放哪些首期交互原语与反馈粒度，标**「产品拍板」**。

#### 二、可复用

1. **“单所有者独处拟案 → 微评审 → 独处沉淀后果”的模块修改闭环** `[PDF p.26 / 书 p.79]`
   - 可直接复用到当前改码流程：同一轮迭代中，同一个规则子域（如 `server-plugin/rules/economy/`、`rules/body/`、`rules/sim/sim-tiers.mjs` 或 `world/actions/core.json`）只指定单一执行者负责端到端修通（含数据表、规则原语与实跑验证），不让多张并行卡同时去改同一张数据表或同一套状态机；改完后直接用 git diff + `client/` 真玩结果做短平快微评审，发现不妥由所有者独处收口，彻底替代多卡交叉补丁。

2. **“亮圳 + 主会话”的黄金二人结对（Dyadic Design）+ 穿插独处细化** `[PDF pp.28–29 / 书 pp.81–82]`
   - 本项目近 35 次合并有 17 次被迫改旧测试（返工率接近 50%，甚至高于 Brooks 提到的 40% 行业常态）。可复用书中的**二人结对模式**：在关键玩法/架构决策阶段，由亮圳（真实游玩直觉与产品北极星）与主会话（代码现状与规则引擎全貌）以短回合高频“铁磨铁”共创单一主线方案，快速暴露逻辑盲点；一旦拍板，立刻转入独处细化编码与端到端实跑，大幅压低返工率。

3. **“沙盒演练版（Playpen）”与正式真相基线分离** `[PDF p.27 / 书 p.80]`
   - 书里海军上将挪舱壁只能先在 playpen 试看、不得绕过物理约束直接改核潜艇基线，这与《无限原野》“规则引擎是唯一真相、LLM 只能提议不能越过引擎写状态”的产品北极星完全同构。可直接复用这一边界：
     - 运行时：LLM 叙述/理解层天然是 playpen 提议器，任何状态变动必须走 `server-plugin/kernel/transaction.mjs`、规则层校验与双分录守恒（`rules/economy/ledger.mjs`），确保不开 AI 也能完整游玩且 `saveDigest` 逐字节一致。
     - 开发期：针对高风险改动（如把 `sim-tiers.mjs` 接入 754 人日常推进解决 10.5s/天卡顿，或补齐 60+ 种食饮的 `material` 维度数据），先在独立小切片里真跑多天验证副作用，再合入 `master`。

4. **面向硬骨头问题的小规模“受控方案竞赛（Mini Design Competition）”** `[PDF pp.22–23 / 书 pp.75–76]`
   - 面对卡壳已久的架构取舍（例如：如何用最少通用规则原语支撑“世界上最自由的文字 RPG”且绝对不触发硬编码红线；或者百万级人口下 `sim-tiers.mjs` 的多级仿真抽象），可复用 S/360 内部竞赛法：先写清硬约束并**刻意删去非必要历史约束**，在极短时间内产出 2–3 个轻量级可运行方案对比（各自几百行原型而非大部头文档），由架构决策者选优融合；涉及玩法体验取舍处标**「产品拍板」**。

5. **只保留“版本控制 + Diff + 真跑验证”的最朴素协作基建** `[PDF p.29 / 书 p.82]`
   - 书指出花哨的协同工具几乎全军覆没，真正管用的是代码版本控制与修订追踪。本项目应配合 `SLIM-1B` 继续**删减**冗余的自定义治理脚本与互抄打架的规矩文档（`tools/accept/`、重复派活文档等），回归 git worktree + 清晰 diff + 确定性重放（`saveDigest`）+ 真实游玩这一极简底座。

#### 三、不适用 / 需警惕及理由

1. **严禁把书中的“Formal Change Control（正式变更控制）”曲解为给本项目加新门禁或审查层**
   - **理由**：Brooks 写的是造核潜艇、远洋油轮、大型机这类百人级物理硬件工程（一旦装船不可逆）。《无限原野》过去已经深受治理官僚化之苦（游戏本体约 1.4 万行，治理工具高达 6.2 万行，近 200 笔提交 67% 没碰游戏代码/世界数据，静态检测还曾被靠搬进豁免文件如 `handles.mjs` 中文正则绕过）。在本项目继续加静态门禁、审批卡点或新裁定，不仅解决不了架构漂移，还**直接违反亮圳“只许删和修，不新增门禁或审查层”的硬规矩**。本项目的变更控制应依赖引擎内置不变量（`transaction.mjs` 事务原子性、双分录守恒、`saveDigest` 确定性重放）与代码模块化本身，而非外部审查官僚。

2. **警惕把“评审团应远大于设计团队（Review team much larger than design team）”套成多 AI 叠审**
   - **理由**：书中的大型跨学科评审之所以有效，是因为造船厂领班、油漆维护工、声学专家各自握有设计者不具备的**一线物理世界经验**。而在《无限原野》里，把一张卡依次送给 Haiku、Sonnet、Opus、Gemini 多模型轮审，本质仍是同一类语言模型在纸面上互相兜圈，既不掌握真实玩家的体感，又把反馈拖慢到 50–90 分钟。对本项目真正有效的“外部视角”，是**人亲自打开 `client/` 玩起来**（未来是否邀请少量外部真实玩家试玩，标**「产品拍板」**），绝不是扩编 AI 评审团。

3. **警惕以“抢占市场（Hurry to Market）”心态搞多工作树大兵团并行**
   - **理由**：Brooks 虽然指出商业抢先上市迫使企业用大团队并行，但紧接着用 $work \ge n l + d$ 公式说明了并行人数 $n$ 飙升带来的巨额学习/教学与协调税。在多 AI 开发模式下，每新开一个并行工作树/新会话，AI 都要重头加载上下文，极易遗忘全局约定、写出浅模块或凑单测假绿。在核心可玩垂直切片尚未打穿、世界规则尚在磨合的阶段，大面积并行铺卡只会放大 $n \cdot l$ 损耗，更适合遵循尾注 3 的策略——保持极小核心把关键主干跑通、玩爽。

4. **警惕把 Seymour Cray 式“物理隔离闭门研发”误用成“脱离真实游玩的纸面闭门设计”**
   - **理由**：Cray 和臭鼬工厂隔离的是**公司政治与无关会议干扰**，他们自己时刻贴近硬件实物、电路和试飞员。而《无限原野》前期在 `docs/统一底层设计/` 里关起门来写 35 卷设计文档、写 64 个模块却长期不跑通完整游玩闭环，隔离的恰恰是“真实游玩现实”。我们要隔离的是无意义的治理噪音，而对 `tools/host/serve.mjs` + `client/` 的真实游玩反馈则必须零距离、高频直连。

5. **警惕对“参与式设计（Participatory Design）”走两个极端**
   - **理由**：Brooks 指出大众产品的用户采样天然有限，用户声音必须经由设计师愿景过滤。对《无限原野》而言，既不能无视真实游玩中暴露的卡顿、渴死、无事可做等硬伤，也不能因为零散玩家想法就为某个具体意图单独加特例动作或硬编码分支（直接撞上不准硬编码红线）；玩家自由度到底通过哪些通用规则原语承接、修仙世界硬规则边界划在哪里，属于核心产品愿景，必须**「产品拍板」**而非靠多方妥协拼盘。

---

