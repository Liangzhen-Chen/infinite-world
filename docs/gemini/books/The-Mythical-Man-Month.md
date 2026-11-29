# 《The Mythical Man-Month: Essays on Software Engineering (1975 1st Edition)》逐页精读骨架

- **作者**：Frederick P. Brooks, Jr.
- **来源**：`F:/dnd-tmp/books/mythical-man-month.pdf`
- **实际版本**：Addison-Wesley 1975 第 1 版（Internet Archive 2013 扫描 OCR 版，212 页）
- **完整性与异常披露**：1975 第 1 版完整（Preface + Ch.1–15 + Epilogue + Notes & Index，249,317 字符），但有两项披露：① 21 页为章首插图/空白页，正文页偶见轻微 OCR 错字（如 Unear→linear、Ward→Word），引用已结合上下文核实；② 不含 1995 年 20 周年纪念版新增的第 16–19 章（No Silver Bullet 等），绝不装作在本 PDF 中读过。
- **阅读范围**：全部 7 个阅读单元（第 1 页至第 212 页，100% 逐页覆盖、无跳读）
- **完成时间**：2026-11-29 13:00 UTC

---

<!-- unit:u00 pages:1-40 -->

# 《The Mythical Man-Month: Essays on Software Engineering (1975 1st Ed.)》逐页精读：u00（PDF pp. 1–40）

> **版本与完整性说明**：本单元基于 Addison-Wesley 1975 年第 1 版（Internet Archive 2013 年扫描 OCR 版，共 212 页）的 PDF 第 1–40 页，覆盖 **Front Matter & Preface**、**Chapter 1: The Tar Pit** 与 **Chapter 2: The Mythical Man-Month**。文中零散 OCR 错字已结合上下文校正并逐一注明；原文各处注脚标记（OCR 识为 `^`）对应的完整注释位于全书末尾 Notes and references（书 pp. 179–188，不在本单元范围内），本笔记绝不补写或臆测。本书为 1975 年第 1 版，不含 1995 年 20 周年纪念版新增的第 16–19 章（如 *No Silver Bullet* 等）。

---

## Front Matter & Preface (1975 1st Ed.)（PDF pp. 1–14 / 书 pp. i–xii）

### 1. 本章具体在讲什么

这部分构成 1975 年初版的全书前导材料，完整包含以下版面与内容结构：

1. **扉页、作者简介与出版版权信息（PDF pp. 1–8）**：
   - 半标题页与主标题页（PDF pp. 1, 5；pp. 2, 4 为空白页）：书名 *The Mythical Man-Month: Essays on Software Engineering*，作者 Frederick P. Brooks, Jr.（北卡罗来纳大学教堂山分校），Addison-Wesley 出版。
   - **作者简介（About the Author，PDF p. 3）**：Brooks 时任北卡罗来纳大学教堂山分校（UNC Chapel Hill）计算机科学系教授兼系主任；因担任 IBM System/360 开发项目经理，以及随后在设计阶段担任 Operating System/360（OS/360）软件项目经理，被誉为“IBM System/360 之父”；此前还曾任 IBM Stretch 与 Harvest 计算机架构师。到 Chapel Hill 后，他参与创建并指导了三角大学计算中心（Triangle Universities Computation Center）与北卡罗来纳教育计算服务（North Carolina Educational Computing Service），并著有 *Automatic Data Processing*、*System/360 Edition of Automatic Data Processing* 及多部合著章节。
   - **版权与封面来源（PDF p. 6）**：封面插图取自 C. R. Knight 的壁画 *Mural of La Brea Tar Pits*（洛杉矶县自然历史博物馆摄影部提供）；1975 年由 Addison-Wesley 出版，同时注明 1972 年 Brooks 个人版权（反映部分随笔早于成书即已定稿），ISBN 0-201-00650-2，国会图书馆编目号 74-4714。
   - **献词与数字化页（PDF pp. 7–8）**：献给两位深刻丰富其 IBM 岁月的领导——**Thomas J. Watson, Jr.**（“其对人的深切关怀至今仍浸润其公司”）与 **Bob O. Evans**（“其大胆的领导力将工作化为冒险”）。PDF p. 8 为 Internet Archive 于 2013 年获 Gordon Bell 资助数字化的声明页（OCR 将 URL 中 `00` 误识为 `OO`）。
2. **前言（Preface，PDF pp. 9–11 / 书 pp. vii–ix，1974 年 10 月写于 Chapel Hill）**：
   - 阐明本书成书动机与定位：软件工程管理的行业经验虽在积累，但远未成熟到可写成系统教材，故以个人视角随笔集出版。
   - 坦诚复盘自身职业转折与 OS/360 的功过：1956–1963 年做硬件架构，1964 年接手 OS/360 时面对已剧变的编程世界；既肯定团队与继任者 F. M. Trapnell 的成就，也公开承担 1964–65 年设计期缺陷的个人责任。
   - 说明写作背景：1965 年按原约定离开 IBM 赴高校后，对照 System/360 硬件与 OS/360 软件迥异的管理体验，并与其他超大型软件项目经理交流印证，回应 Tom Watson 关于“为何编程难以管理”的尖锐发问。
   - 交代全书中心论点（第 2–7 章）、读者对象、文献与注释安排（正文不夹杂注脚，全部移至书末并建议初读略过）以及致谢名单（Sara Elizabeth Moore、David Wagner、Rebecca Burris、Joseph C. Sloane）。
3. **全书目录（Contents，PDF p. 13 / 书 p. xi；PDF pp. 12, 14 为空白页）**：
   - 完整列出 1975 年初版架构：Preface + Chapter 1–15 + Epilogue + Notes and references + Index（详见第 3 节完整结构清单）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **大型编程项目的管理双重性** `[PDF p. 9 / 书 p. vii]`
   - 原话：*"In many ways, managing a large computer programming project is like managing any other large undertaking—in more ways than most programmers believe. But in many other ways it is different—in more ways than most professional managers expect."*
   - 要点：管理大型软件项目既高度符合一般大型工程的管理规律（比大多数程序员以为的更像），又存在深刻特殊性（比大多数职业经理人预期的更不同）。程序员易忽视通用管理常识，职业经理人易忽视软件的独特规律。
2. **软件工程管理尚处经验积累期，而非定型教科书阶段** `[PDF p. 9 / 书 p. vii]`
   - 原话：*"The lore of the field is accumulating... But it is by no means yet in shape for any systematic textbook treatment."*
   - 要点：1974 年时该领域仅有会议（如 AFIPS）、零散书籍和论文，尚未形成系统教材体系，因此本书本质是一本个人经验随笔集。
3. **OS/360 并非全败也绝非全胜，且设计缺陷集中于“控制程序”并应归责于设计期负责人** `[PDF pp. 9–10 / 书 pp. vii–viii]`
   - 原话：*"The flaws in design and execution pervade especially the control program, as distinguished from the language compilers. Most of these flaws date from the 1964–65 design period and hence must be laid to my charge."*（OCR 错字：p. 9 `efl^ort` 实为 `effort`。）
   - 要点：OS/360 在设备无关 I/O（device-independent input-output）与外部库管理（external library management）上实现了被广泛效仿的技术创新，经迭代后也变得可靠通用；但它延期、超内存、成本数倍于估算，且首发后经多个版本性能才达标。最关键的诊断是：缺陷主要遍布高耦合的**控制程序**（区别于相对独立的语言编译器），且根源在 1964–65 年的初始设计期。
4. **全书核心论点：劳动分工导致大型项目发生“质变”，产品“概念完整性”是头等需求** `[PDF p. 10 / 书 p. viii]`
   - 原话：*"Briefly, I believe that large programming projects suffer management problems different in kind from small ones, due to division of labor. I believe the critical need to be the preservation of the conceptual integrity of the product itself."*
   - 要点：这是贯穿第 2–7 章的主线——大型项目的管理问题不是小型项目的简单放大，而是因**劳动分工（division of labor）**引起的**本质不同（different in kind）**；在这种分工下，最关键也最难守住的是产品本身的**概念完整性（conceptual integrity）**。
5. **目标读者定位** `[PDF p. 10 / 书 p. viii]`
   - 明确面向三类人：职业程序员、职业经理人，尤其是**管理程序员的职业经理人（professional managers of programmers）**。
6. **随笔化阅读与注释隔离原则** `[PDF pp. 10–11 / 书 pp. viii–ix]`
   - 领域文献虽少却极其分散，因此提供详尽参考文献与同行审稿补充意见；但为了不打断随笔行文，将全部注释和参考文献置于书末，并明确建议读者**第一遍阅读时忽略注释**。

---

### 3. 书里给的具体做法、步骤与案例

1. **跨项目横向印证的研究方法（复盘做法）** `[PDF p. 10 / 书 p. viii]`
   - Brooks 在离开 IBM 后没有仅凭个人记忆下结论，而是采取了两层复盘：
     - **内部纵向复盘**：与 1964–65 年副经理 R. P. Case、1965–68 年继任经理 F. M. Trapnell 长时间深入对谈，对比 System/360 硬件项目与 OS/360 软件项目的管理落差。
     - **行业横向对照**：与其他超大型（jumbo）软件项目经理逐一核对结论，涵盖学术界、工业界与不同国家：MIT 的 F. J. Corbató（OCR 作 `Corbato`）、贝尔电话实验室（Bell Telephone Laboratories）的 John Harr 与 V. Vyssotsky、ICL 的 Charles Portman、苏联科学院西伯利亚分院计算实验室的 A. P. Ershov，以及 IBM 的 A. M. Pietrasanta。
2. **OS/360 具体技术与工程案例** `[PDF pp. 9–10 / 书 pp. vii–viii]`
   - **正面技术案例**：设备无关输入输出（device-independent I/O）、外部库管理（external library management）。
   - **反面工程后果**：进度延期、内存占用超预算、成本为估算数倍、早期多个发行版性能不佳，且问题高度集中在控制程序而非编译器。
3. **1975 年初版完整目录结构** `[PDF p. 13 / 书 p. xi]`（注：目录页 OCR 将 `Preface` 页码误识为 `1`，实际正文 Preface 为罗马页码 `vii–ix`；`XI` 对应书 p. xi）：
   - Preface（书 pp. vii–ix）
   - Chapter 1: The Tar Pit（p. 3）
   - Chapter 2: The Mythical Man-Month（p. 13）
   - Chapter 3: The Surgical Team（p. 29）
   - Chapter 4: Aristocracy, Democracy, and System Design（p. 41）
   - Chapter 5: The Second-System Effect（p. 53）
   - Chapter 6: Passing the Word（p. 61）
   - Chapter 7: Why Did the Tower of Babel Fail?（p. 73）
   - Chapter 8: Calling the Shot（p. 87）
   - Chapter 9: Ten Pounds in a Five-Pound Sack（p. 97）
   - Chapter 10: The Documentary Hypothesis（p. 107）
   - Chapter 11: Plan to Throw One Away（p. 115）
   - Chapter 12: Sharp Tools（p. 127）
   - Chapter 13: The Whole and the Parts（p. 141）
   - Chapter 14: Hatching a Catastrophe（p. 153）
   - Chapter 15: The Other Face（p. 163）
   - Epilogue（p. 177）
   - Notes and references（p. 179）
   - Index（p. 189）

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **用“概念完整性”对症多 AI 劳动分工引发的架构漂移**：Preface 指出劳动分工一旦展开，核心矛盾就会质变为“守住产品概念完整性”。《无限原野》由主会话 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡跨多工作树、多会话换班协作，分工极细，结果产出了 64 个规则文件、大量 0 生产调用的孤岛导出与浅模块。应把守住 `server-plugin/kernel/`（L0 无领域语义内核）与 `server-plugin/rules/`（领域规则层）之间清晰的概念边界作为第一优先级，而非继续横向铺模块。
  2. **架构统筹者必须直面自身设计期缺陷，拒绝设计与代码脱节**：Brooks 公开把 OS/360 控制程序的主要缺陷归责于自己 1964–65 年的设计期。对照《无限原野》，此前主会话“一刀切禁止碰代码”而写了 35 卷 5.4 万行 `docs/统一底层设计/`，直接导致设计与实现手感脱节、留下 `E-ACT-WRITER-NOT-READY` 桩与未接线的 `sim-tiers.mjs`。设计拍板者必须回到代码与真实游玩反馈中直接修设计假设。
  3. **重点盯防高耦合的“控制核心”**：OS/360 缺陷爆发在控制程序而非独立编译器。在《无限原野》中，真正决定生死的是贯穿全局的主干闭环——`server-plugin/index.mjs`、`server-plugin/kernel/scheduler.mjs`、`server-plugin/rules/act/`、`server-plugin/rules/sim/sim-tiers.mjs` 与 `world/actions/core.json`，必须优先把这条主干修顺，而不是继续打磨孤立外围规则。
- **可复用**：
  1. **“核心正文精简 + 细枝末节剥离”的文档组织习惯**：借鉴 Preface 把次要补充移出主线、避免淹没核心论点的做法，针对当前 `CLAUDE.md`、`docs/派活卡头规矩.md` 与 `docs/审查/现行有效裁定.json`（126 条）多份规矩互抄打架的现状，**只删和修**——合并重复条目、删除过时裁定，让每次 AI 会话开局加载的架构原则极简而统一。
- **不适用/需警惕及理由**：
  1. **1960–70 年代超大型硬件/OS 工程的组织体量不可照搬**：OS/360 是数百人持续多年的巨型商业项目，《无限原野》是个人统筹 + AI 协同的文字 RPG，绝不能借“大型系统本来就复杂”为 35 卷超前设计或 6.2 万行治理工具开脱。
  2. **警惕借“守住概念完整性”增设新的审查层或门禁**：严守亮圳红线——**只许删和修，不新增门禁或审查层**，也不干预正在跑的 `SLIM-1B`；守住概念完整性要靠删孤岛、修原语和统一数据表，而不是再添新的审批脚本或规矩文档。

---

## Chapter 1: The Tar Pit（焦油坑）（PDF pp. 15–24 / 书 pp. 1–10）

### 1. 本章具体在讲什么

本章以“史前拉布雷亚焦油坑”为隐喻拉开全书序幕，拆解大型系统编程为何极难按期按预算交付，并如实剖析编程这门手艺内在的乐趣与苦恼：

1. **章首隐喻与引子（PDF pp. 15–18 / 书 pp. 1–4）**：
   - 章扉页（PDF p. 15；p. 16 空白）与章首页（PDF p. 17）配 C. R. Knight《拉布雷亚焦油坑壁画》，并引荷兰谚语“沙滩上搁浅的船是海上的灯塔”（寓意以前人失败为警示）。
   - 描述恐龙、猛犸、剑齿虎在焦油坑中越挣扎陷得越深，类比过去十年的大型系统编程：大大小小的强队都在其中挣扎，多数最后确实做出了能跑的系统，却极少达成目标、进度和预算。指出困境并非来自某一个元凶，而是**多个同时存在且相互作用的因素叠加**造成的黏滞。
2. **编程系统产品（The Programming Systems Product，PDF pp. 18–20 / 书 pp. 4–6）**：
   - 回答经典疑问：既然报纸常夸车库里两个程序员做出超越大团队的程序、单个程序员也远快于工业团队的 1000 语句/年，为何工业界不改用“车库二人组”？
   - 用 **Fig. 1.1** 的 2×2 矩阵区分四种产出：**程序（Program，1×）**、**编程产品（Programming Product，3×）**、**编程系统（Programming System，3×）**与**编程系统产品（Programming Systems Product，9×）**，逐项解释通用化、测试、文档、维护、接口规范、资源预算与组合联调为何将成本推高至 9 倍。
3. **手艺的乐趣（The Joys of the Craft，PDF pp. 21–22 / 书 pp. 7–8）**：
   - 系统总结驱动程序员热爱编程的 5 种深层愉悦：创造之乐、造出有用之物、构建复杂互锁运转机制的着迷、非重复性带来的持续学习，以及在极其柔顺的“纯思维材料”中施展类似魔法的创造力（且不同于诗歌，程序构造会真正运动并产生独立可见输出）。
4. **手艺的苦恼（The Woes of the Craft，PDF pp. 22–23 / 书 pp. 8–9；p. 24 空白）**：
   - 坦诚列出 6 种固有折磨：对完美执行的苛刻要求；受制于他人且正式职权小于职责（含“依赖他人拙劣、缺源码、缺测试、缺文档的程序”这一系统程序员专属痛点）；宏大设计与琐碎找 bug 的枯燥反差；调试呈线性甚至更差的收敛特性；以及产品尚未完工便在概念上显得过时的挫败感。
   - 对“过时焦虑”给出冷静的现实主义回应（真老虎 vs 纸老虎、分阶段定型），最后点题：本书其余章节旨在为仍热爱这门手艺的人“在焦油坑上铺设木板路”。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **焦油坑的本质：没有单一元凶，而是多因素同时交互累积** `[PDF p. 18 / 书 p. 4]`
   - 原话：*"No one thing seems to cause the difficulty—any particular paw can be pulled away. But the accumulation of simultaneous and interacting factors brings slower and slower motion."*
   - 要点：单看任何一个具体问题似乎都能解决（每只爪子都能拔出来），但诸多因素同时叠加、彼此牵制，导致团队推进越来越慢，最终难以脱身。
2. **“搁浅之船即灯塔”的经验主义立场** `[PDF p. 17 / 书 p. 3]`
   - 原话：*"Een schip op het strand is een baken in zee. [A ship on the beach is a lighthouse to the sea.] — Dutch Proverb"*
   - 要点：公开解剖失败项目（如 OS/360）的价值在于为后来者标明暗礁。
3. **成本 1× → 3× → 9× 法则：车库程序不等于工业级编程系统产品** `[PDF pp. 18–20 / 书 pp. 4–6]`
   - **Program（1×）**：完整可由作者本人在原开发机运行，是车库产物，也是程序员个人估算生产率时的隐含参照。
   - **Programming Product（≥3×）**：可被**任何人**运行、测试、修复和扩展，适配多环境与多数据集；需要输入通用化、覆盖输入范围与边界的完整测试用例库、详尽文档与可维护性。
   - **Programming System（≥3×，组件多时更高）**：一组功能协调、格式规范、相互交互的程序组件集合；要求每个输入输出在**语法和语义**上严守精确接口、严守内存/I/O/机时资源预算，并与其他组件在**所有预期组合**下做组合级联调——因为微妙的 bug 会从“各自已调通的组件之间的意外交互”中冒出来。
   - **Programming Systems Product（9×）**：同时满足上述两维要求，成本是简单程序的 **9 倍**，却是系统编程真正要交付的有用对象。
4. **编程的 5 种固有乐趣与“柔顺媒介”的双刃剑伏笔** `[PDF pp. 21–22 / 书 pp. 7–8]`
   - 乐趣包括：(1) 创造之乐（如泥饼，如上帝造独特树叶与雪花）；(2) 造出对他人有用之物（如给爸爸办公室做的黏土笔筒）；(3) 打造如弹珠机、点唱机般精密互锁运转机制，观察内置原则演绎出的微妙循环；(4) 因任务非重复性带来的持续学习（实践与理论兼得）；(5) 在极其柔顺的**纯思维材料（pure thought-stuff）**中如诗人般在空中建城堡，却又能像神话魔法般让构想活起来（OCR 错字：p. 22 `Hfe` 实为 `life`），打印结果、绘图、发声、驱动机械臂。
   - 警告伏笔：作者特意加括号预告——*"(As we shall see later, this very tractability has its own problems.)"*（这种极度柔顺性本身会带来麻烦，在第 2 章展开）。
5. **编程的 6 种固有苦恼与关键洞察** `[PDF pp. 22–23 / 书 pp. 8–9]`
   - **必须完美（Perfection）**：像传说咒语一样，差一个字符、一个停顿即失效；适应完美要求是学编程最难的一关（原文此处有注脚标记 `^`）。
   - **权责不对等与实际权威来源**：目标、资源、信息皆由他人给定，正式职权几乎永远配不上所负职责；但在所有真正做成事的领域皆如此——**实际权威不是授来的，而是靠做成事的势头赢得的**（*"actual (as opposed to formal) authority is acquired from the very momentum of accomplishment"*）。
   - **依赖他人糟糕程序之痛**：系统程序员常被迫依赖他人设计不良、实现粗糙、缺源码、缺测试用例、缺文档的程序，耗费大量时间去研究和修补本该可用的基础件。
   - **创造愉悦 vs 排错苦役**：构想宏大概念令人兴奋，找琐碎小 bug 纯属枯燥苦劳。
   - **调试呈线性（甚至更差）收敛** `[PDF p. 23 / 书 p. 9]`：人们总误以为调试越接近尾声越快（二次收敛 quadratic approach），实际却是线性甚至恶化收敛（OCR 错字：`Unear` 实为 `linear`），最后几个难缠 bug 往往比最初的更费时。
   - **“真老虎 vs 纸老虎”与过时焦虑的破解** `[PDF p. 23 / 书 p. 9]`：
     - 原话：*"The real tiger is never a match for the paper one, unless actual use is wanted."*（真老虎永远比不过纸老虎，除非真的要拿来用。）
     - 原话：*"The obsolescence of an implementation must be measured against other existing implementations, not against unrealized concepts."*（一个实现的过时程度，必须拿它和其他**现存实现**相比，而不能拿尚未实现的纸面构想相比。）
     - 要点：设计一旦冻结，在概念上就已开始过时，但真实产品交付必须**分阶段与量化定型（phasing and quantizing）**；使命是在真实进度与现有资源内给出解决真实问题的真实方案。

---

### 3. 书里给的具体做法、步骤与案例

1. **Fig. 1.1：编程系统产品演化图（2×2 复杂度评估框架）** `[PDF p. 19 / 书 p. 5]`
   - 坐标结构（注：原扫描图边框线条被 OCR 识别为若干乱码符号，文字节点清晰）：
     - 左上：`Program`（1×）
     - 向下（×3，经 `Generalization, Testing, Documentation, Maintenance`）→ 左下：`Programming Product`
     - 向右（×3，经 `Interfaces, System Integration`）→ 右上：`Programming System`
     - 两维叠加（×9）→ 右下：`Programming Systems Product`
   - 用途：在估算工作量与评价团队产出时，先明确交付物落在矩阵的哪一格，防止拿“车库程序（1×）”的生产率直觉去估算“编程系统产品（9×）”。
2. **工业生产率对比案例** `[PDF p. 18 / 书 p. 4]`
   - 对比报纸津津乐道的“车库二人组”与工业级大团队报告的 **1000 语句/年（1000 statements/year）** 生产率，指出二者差距很大程度源自交付物形态（1× vs 9×）而非单纯个人懒惰。
3. **升级为产品/系统的具体工程清单** `[PDF p. 20 / 书 p. 6]`
   - **走向 Programming Product 的三步**：(1) 尽可能在基础算法允许范围内通用化输入范围与格式；(2) 编制、运行并记录探索输入范围与边界的大量测试用例库；(3) 撰写足以让任何人使用、修复与扩展的完整文档。
   - **走向 Programming System 的三步**：(1) 所有输入输出在语法和语义上严格遵循精确定义的接口；(2) 严格控制在规定的内存、I/O 设备与计算时间预算内；(3) 在所有预期组合下开展系统集成测试，防范单个已调试组件交互产生的隐蔽 bug。
4. **应对产品“未完即过时”的工程心态与分期原则** `[PDF p. 23 / 书 p. 9]`
   - 明确接受**分阶段与量化定型（phasing and quantizing）**：冻结当前版本设计以实现真实落地，用“与现存可运行实现对比”取代“与理想纸面构想对比”。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **用 Fig. 1.1（1× → 9×）看清《无限原野》掉进焦油坑的真正原因**：《无限原野》追求的是右下角 9× 的编程系统产品（确定性重放 `saveDigest`、64 个规则模块联动、全规模可扩展、纯引擎可玩），而最致命的黏性来自**向右的系统集成边界**——各模块单测看着能跑，一进 754 人组合联调就暴露出“60+ 种食饮缺 `material` 导致第 6 天全城渴死”和“未接 `sim-tiers.mjs` 导致 10.5s/天”的交互灾难。脱坑之道不是再横向添第 65 个规则模块，而是集中精力清孤岛导出、补通主干交互。
  2. **用“真老虎 vs 纸老虎”与分阶段定型（phasing and quantizing）打破 35 卷先期设计的执念**：35 卷 5.4 万行 `docs/统一底层设计/` 就是一只无比华丽的“纸老虎”，却让 `world/actions/core.json` 一度只落地了 `act_choose_origin` 与 `act_wait` 两个动作。应立刻以“白石镇+5 村 754 人真实可玩的垂直切片”为真老虎冻结阶段目标，用当前可玩版本对比上一版可玩版本，而非对比终极理想蓝图。**哪些九省 31 郡远期机制冻结出当前切片、哪些核心生活/修仙动作先落地，需由亮圳「产品拍板」**。
  3. **正视“依赖他人残缺程序”与“调试线性收敛”的现实**：多 AI 换班遗留的浅模块、`E-ACT-WRITER-NOT-READY` 桩、按 bug 误差反算的假绿单测，会让后续每一次迭代花数倍时间排雷；最后 10% 的系统联调 bug 耗时远超写初稿，因此应优先清桩删假绿、用 `client/` 与 `tests/e2e/` 真实游玩暴露问题。
  4. **以“成就的势头”替代纸面管控**：一个真正能玩通的切片自带凝聚架构的势头，远比 126 条裁定更能让后续 AI 会话对齐方向。
- **可复用**：
  1. **系统组件三契约（精确语法/语义接口 + 明确资源预算 + 组合联调）**：可直接复用于修整 `server-plugin/rules/` 既有模块——例如给 `sim/sim-tiers.mjs`、`body/`、`economy/` 明确单日模拟时间预算（扭转 10.5s/天）与输入数据契约，并把食饮 `material` 等缺失属性按**不准硬编码红线**统一补在 `world/` 数据表与规则原语层（体现 Programming Product 的输入泛化），最后在 `tests/e2e/` 做真实组合联调。
- **不适用/需警惕及理由**：
  1. **绝不能借 Brooks 的“3× 测试与文档”为《无限原野》6.2 万行治理/测试膨胀辩护**：游戏本体仅 1.4 万行，却曾堆出 5.9 万行 `tools/accept/`、3 万行脆弱单测与 5.4 万行设计文档，这已远超有效边界测试和可维护文档的范畴，本身变成了新的焦油。必须严守亮圳红线——**只许删和修，不新增门禁或审查层**，不干预正在跑的 `SLIM-1B` 瘦身清理。
  2. **1000 语句/年的 1970 年代手写代码产率不适用于 AI 编码时代**：AI 生成代码几乎零边际时间，真正稀缺的不是代码行，而是**干净的抽象、真实的系统集成与快速可靠的游玩验证**；拿代码量衡量进度只会诱导 AI 制造更多 0 生产调用的浅模块。

---

## Chapter 2: The Mythical Man-Month（人月神话）（PDF pp. 25–40 / 书 pp. 11–26）

### 1. 本章具体在讲什么

本章是全书同名主打篇，直击软件项目最常见也最致命的失控根源——进度延期与盲目加人，全章由题词、总起和五个逻辑层层递进的小节构成：

1. **章首插图与总起（PDF pp. 25–28 / 书 pp. 11–14）**：
   - 配新奥尔良 1840 年创立的老牌名店 **Antoine 餐厅（Restaurant Antoine）**法文菜单全页扫描（PDF p. 26，菜单本身亦标注了诸如 `Tripes a la mode de Caen (commander d'avance)`、`Chateaubriand (30 minutes)` 等耗时提示）及顶部告示英译：“好菜需要时间；让你等待是为了更好地服务你、取悦你”（PDF p. 27 / 书 p. 13）。
   - 开篇抛出核心命题——软件项目因缺乏日历时间出问题的超过其他所有原因之和，并一次性点明五大深层病因（乐观假设、混淆工作量与进度、估算缺乏底气、进度监控薄弱、落后时火上浇油式加人）。
2. **乐观主义（Optimism，PDF pp. 28–30 / 书 pp. 14–16）**：
   - 从心理学、创作论与概率论三层解剖程序员为何普遍盲目乐观：借用 Dorothy Sayers《The Mind of the Maker》的“构想—实现—交互”三阶段框架，揭示“纯思维材料”极度柔顺反而误导人低估实现难度，而构想本身的缺陷必生 bug；再指出大型项目由串联任务组成，每项皆顺利的概率趋近于零。
3. **人月（The Man-Month，PDF pp. 30–33 / 书 pp. 16–19）**：
   - 拆穿“人”与“月”可互换的神话，用 **Fig. 2.1–2.4** 四条时间—人数关系曲线，系统区分完全可拆、不可拆、需沟通可拆、复杂互关联四类任务，定量指出沟通负担由**线性增长的培训开销（$n$）**与**平方级增长的两两沟通开销（$n(n-1)/2$）**共同组成，最终使加人反而拉长工期。
4. **系统测试（Systems Test，PDF pp. 33–35 / 书 pp. 19–21）**：
   - 说明组件调试与系统测试受顺序约束最深、受乐观主义误判最惨，给出 Brooks 实践验证的 **1/3 规划 + 1/6 编码 + 1/4 组件与早期系统测试 + 1/4 全组件系统测试**排期经验法则，并剖析系统测试在交付前夕爆发延迟为何在心理、满员日成本与次生商业损失上具有毁灭性。
5. **缺乏骨气的估算（Gutless Estimating，PDF p. 35 / 书 p. 21）**：
   - 用“两分钟煎蛋卷”类比客户催期，指出软件经理容易迁就愿望工期的真正原因在于缺乏行业定量数据支撑，并给出“行业共享数据 + 经理挺直脊梁”两条对策。
6. **再生式进度灾难（Regenerative Schedule Disaster，PDF pp. 35–40 / 书 pp. 21–26）**：
   - 以一个 12 人月（3 人 × 4 个月、4 个里程碑 A/B/C/D）的典型项目为算例，配合 **Fig. 2.5–2.8** 推演在第 2 个月末才抵达里程碑 A 时的 4 种决策路径（加 2 人、加 6 人、重排期、削减范围），量化演示加人如何因培训、重拆任务与拉长系统测试把项目拖入“越加越晚、越晚越加”的疯狂循环，正式提出著名的 **Brooks 定律（Brooks's Law）**，并在结尾彻底“去魅人月”。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **软件项目头号杀手：缺乏日历时间** `[PDF p. 28 / 书 p. 14]`
   - 原话：*"More software projects have gone awry for lack of calendar time than for all other causes combined."*
   - 背后五大根因：(1) 估算技术差且暗含“一切顺利”的错误假设；(2) 把工作量（effort）与进度（progress）混为一谈，误以为人月可互换；(3) 因估算无底气而缺乏 Antoine 主厨那种**礼貌的固执（courteous stubbornness）**；(4) 进度监控落伍（第 14 章专论）；(5) 落后时本能加人，如**火上浇油（dousing a fire with gasoline）**触发再生灾难。
2. **乐观主义的三重剖析：构想缺陷 + 柔顺媒介错觉 + 串联概率坍缩** `[PDF pp. 28–30 / 书 pp. 14–16]`
   - 原话：*"All programmers are optimists... 'This time it will surely run,' or 'I just found the last bug.'"*（OCR 错字：p. 28 `^o` 实为 `go`，`lon^` 实为 `long`。）
   - 借 Dorothy Sayers《*The Mind of the Maker*》三阶段（idea / implementation / interaction）指出：人类创作者构想的不完整与不一致，**只有在实现阶段才会暴露**。
   - 编程媒介极其柔顺（pure thought-stuff），没有木头开裂、颜料晕染、电路振铃这类物理阻力，让人误以为实现很轻松；但原话一针见血：*"Because the medium is tractable, we expect few difficulties in implementation; hence our pervasive optimism. Because our ideas are faulty, we have bugs; hence our optimism is unjustified."*
   - 概率法则：单项任务“无延迟”有有限概率，但大型项目由大量**首尾串联（chained end-to-end）**的任务组成，全部顺利的联合概率趋近于零（vanishingly small）。
3. **人月神话的本质：成本看人×月，进度绝不看人×月** `[PDF pp. 30–33 / 书 pp. 16–19]`
   - 原话：*"Cost does indeed vary as the product of the number of men and the number of months. Progress does not. Hence the man-month as a unit for measuring the size of a job is a dangerous and deceptive myth."*
   - 顺序约束定律：*"The bearing of a child takes nine months, no matter how many women are assigned."*（怀一个孩子需要九个月，无论安排多少个女人；OCR 错字：p. 31 `appHcation` 实为 `application`。）许多软件任务因调试的顺序本质而不可拆分。
   - 沟通开销双公式（PDF p. 32 / 书 p. 18，原文有注脚标记 `^`）：
     - **培训（training）**：每位新成员必须学习技术、目标、整体策略与工作计划，不可拆分，开销随人数 **$n$ 线性增长**。
     - **相互沟通（intercommunication）**：每部分需与其他每部分协调时，两两沟通量按 **$n(n-1)/2$** 增长（3 人是 2 人的 3 倍，4 人是 2 人的 6 倍）；若需 3 人、4 人多方会议决议，恶化更甚。
   - 临界反转：由于软件构建本质上是复杂相互关系的系统工程，沟通负担迅速压过拆分带来的单任务时间缩短，**加人反而拉长工期**。
4. **测试占一半工期：Brooks 的 1/3–1/6–1/4–1/4 排期法则** `[PDF pp. 33–35 / 书 pp. 19–21]`
   - 原文排期经验比例（注：PDF p. 34 OCR 将四个分数误识为 `Vs`、`Ve`、`Va`、`Va`，结合紧随其后的第 2 条 “half of the schedule devoted to debugging” 与第 3 条 “coding, is given only one-sixth of the schedule” 可确定原文为 **`1/3`、`1/6`、`1/4`、`1/4`**）：
     - **1/3 规划（planning）**：远大于常规比例，却仍仅勉强够写出详尽扎实的规格说明，不含研究或全新技术探索。
     - **1/6 编码（coding）**：最容易估算的部分，仅占六分之一。
     - **1/4 组件测试与早期系统测试（component test and early system test）**。
     - **1/4 系统测试（system test，所有组件到位）**。
   - 实证规律：常规项目很少在计划中给测试留一半时间，但**绝大多数项目实际都花了总工期的一半在测试上**；许多项目在进入系统测试前一直“按期推进”，最后全在系统测试翻车（原文有注脚标记 `^`）。
   - 系统测试延期三重恶果：(1) 暴露在交付前夕，突发坏消息打击极大；(2) 此时项目满员，**日均成本最高**；(3) 拖累计算机发运、新设施投运等依赖该软件的业务，**次生商业成本（secondary costs）**往往远超软件自身成本。
5. **顾客急切决定不了烹饪时间，也决定不了完工时间** `[PDF p. 35 / 书 p. 21]`
   - 煎蛋卷法则：承诺 2 分钟的蛋卷到点没熟，顾客只能等或生吃；主厨若强行开大火，往往煎出一份外焦里生、彻底报废的蛋卷。
   - 估算底气原则：行业需要共享生产率、bug 率与估算规则；在此之前，经理必须挺直脊梁——**粗糙的专业直觉（poor hunches）也远胜于凭愿望倒推的工期（wish-derived estimates）**。
6. **面对延期的两条正路与一条暗坑** `[PDF p. 38 / 书 p. 24]`
   - **P. Fagg 原则（硬件资深工程师）**：*"Take no small slips."*（**不要做小幅顺延**——重排期时一次给足余量，确保做得扎实彻底，不必反复跳票。）
   - **范围裁剪的真相**：经理真正的选择只有三个——**正式且谨慎地裁剪任务、重新排期，或者眼睁睁看着任务在草率设计与不完整测试中被悄悄缩水（silently trimmed by hasty design and incomplete testing）**。当延期次生代价极高时，正式裁剪范围是唯一可行解。
7. **Brooks 定律（Brooks's Law）** `[PDF p. 39 / 书 p. 25]`
   - 原话：*"Oversimplifying outrageously, we state Brooks's Law: **Adding manpower to a late software project makes it later.**"*（极端简化而言：向进度落后的软件项目增加人手，只会使它更落后。）
   - 警示：当首次加人未能挽回里程碑时，管理层再次加人的诱惑极强——*"Therein lies madness."*（疯狂正在于此。）
8. **去魅“人月”的最终法则** `[PDF pp. 39–40 / 书 pp. 25–26]`
   - **项目所需月数**由**顺序约束（sequential constraints）**决定；**最大可用人数**由**独立子任务数量（number of independent subtasks）**决定。
   - 由此可以排出**“更少人 + 更多月”**的可行计划（唯一风险是产品过时），但**绝不可能**排出**“更多人 + 更少月”**的可行计划。

---

### 3. 书里给的具体做法、步骤与案例

1. **四类任务的时间—人数曲线模型（Fig. 2.1–2.4）** `[PDF pp. 30–33 / 书 pp. 16–19]`
   - **Fig. 2.1（完全可拆分任务）**：如割麦子、摘棉花——时间随人数严格反比下降。
   - **Fig. 2.2（不可拆分任务）**：如十月怀胎、顺序调试——时间呈水平直线，加人无效。
   - **Fig. 2.3（需沟通的可拆分任务）**：下降幅度显著弱于反比曲线，人月不能等价互换。
   - **Fig. 2.4（复杂互关联任务）**：先略降后拐头上升的 U 型曲线，人数超过拐点后工期反而拉长。
2. **Antoine 餐厅与“两分钟煎蛋卷”沟通案例** `[PDF pp. 26–27, 35 / 书 pp. 12–13, 21]`
   - 以 Antoine 餐厅在菜单上明示耗时、礼貌坚持烹饪时间为例，展示面对业务方催期时如何坚持合理交付周期；以开大火煎坏蛋卷为反例，警告硬压工期只会毁掉产品质量。
3. **12 人月项目的完整量化推演案例（Fig. 2.5–2.8）** `[PDF pp. 36–39 / 书 pp. 22–25]`（原文此处有注脚标记 `^`）
   - **基线设定（Fig. 2.5）**：估算 12 人月，3 人做 4 个月，设可度量里程碑 A、B、C、D 分别落在第 1、2、3、4 个月末。
   - **延误暴露（Fig. 2.6）**：第 2 个月末才抵达里程碑 A（延迟 1 个月）。列出 4 种经理应对选项：
     1. 假定仅第一段低估（Fig. 2.6），剩 9 人月/2 个月 → 需 4.5 人（OCR 错字 `AVi` 实为 `4½`）→ **加 2 人**。
     2. 假定全盘均匀低估（Fig. 2.7），剩 18 人月/2 个月 → 需 9 人 → **加 6 人**。
     3. **重新排期**（遵循 P. Fagg“不做小幅顺延”）。
     4. **正式裁剪范围**（在延期次生代价极高时采用）。
   - **对方案 1（加 2 人）的“再生灾难”逐项拆算（Fig. 2.8）**：
     - 2 名新人需 1 名老手花 1 个月培训 → **3 人月**额外消耗在未估算的培训中；
     - 任务从原 3 份**重拆为 5 份**（OCR 错字：p. 38 `^we` 实为 `five`）→ 部分已完成工作作废，且系统测试变长；
     - 到第 3 个月末（“3 月 1 日里程碑”），仍剩**远超 7 人月**工作量，虽有 5 名受训者却仅剩 1 个月 → **与根本不加人（Fig. 2.6）一样晚**；
     - 若想按期完工，仅算培训就得在第 2 个月末加 4 人而非 2 人；再算重拆与测试，团队会膨至至少 7 人，使团队组织与分工方式发生**质变而非量变**；
     - 至于方案 2（加 6 人），叠加培训、重拆与测试后必然产出比原 3 人直接重排期**更差且更晚**的产品。
4. **排期与估算改进的两步实操** `[PDF pp. 34–35 / 书 pp. 20–21]`
   - 在初始排期中强制为调试与系统测试预留 **50%**（1/4 + 1/4），把编码控制在 **1/6**，防止后期突袭式暴雷；
   - 积累并共享真实生产率、bug 率与估算规则数据，同时在数据尚不全时坚持以诚实直觉对抗愿望排期。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**：
  1. **Brooks 定律与 Fig. 2.4 同样统治《无限原野》的多 AI 并发协作**：虽然干活的是 Sonnet/DeepSeek/Haiku/Opus/Gemini 多工作树并行，而非人类工程师，但两大沟通税丝毫未减——每次换会话/开工作树都要重付**培训税（上下文重建、读规则、理解架构）**，而把强耦合规则硬拆成大量微卡并行派发，更会引爆 **$n(n-1)/2$ 级相互协调与合并冲突税**（事实证据：近 35 次合并有 17 次被迫改旧验收测试）。对涉及核心状态联动的任务（`kernel/transaction.mjs`、`rules/act/`、`rules/sim/sim-tiers.mjs`、`rules/body/`、`rules/economy/`），必须承认其顺序约束（Fig. 2.2/2.4），采取**少并发、小步串行闭环**，只把真正无耦合的数据表补齐（近似 Fig. 2.1）做并行。
  2. **破除“AI 写码极快”放大的乐观主义，重配精力到系统集成与真实游玩**：AI 让“编码（1/6）”快到近乎零成本，却让人更严重低估了“系统测试与联调（1/2）”——写完 64 个规则模块很快，一跑 754 人合演就第 6 天全城渴死、10.5s/天、云上全量耗时 50–90 分钟。应把主精力从“继续扩写新规则”切回**修通系统联调与把端到端游玩验证提速**（删冗余慢测、强化本地快速闭环，而不新增门禁）。
  3. **用“正式裁剪范围 + 不做小幅顺延”杜绝“悄悄缩水（silently trimmed）”**：《无限原野》之前出现的**按 bug 误差反算断言的假绿测试**、以及把中文正则搬进豁免文件绕过检查，正是 Brooks 警告的“在草率设计与不完整测试中被悄悄裁剪质量”。面对 35 卷全规模修仙蓝图与当前仅极少可执行动作的落差，应正式做阶段性范围裁剪——先保白石镇+5 村核心可玩动作、真实吃喝交易与多日稳态运行，把暂不进本期的九省 31 郡远期子系统明确后置；**具体裁剪边界与首期可玩切片清单需由亮圳「产品拍板」**。
  4. **区分“工作量（effort）”与“真实进度（progress）”**：近 200 笔提交中 67% 未碰游戏代码或世界数据，就是把“派卡数/提交数/工具行数（effort）”错当成了“游戏进度（progress）”。后续应一律按**玩家真实可玩体验推进**衡量进展。
- **可复用**：
  1. **用明确可验收的里程碑（类似 Fig. 2.5 的 mileposts A, B, C, D）驱动交付**：直接在现有 `client/` 与 `tests/e2e/vertical-slice-smoke.test.mjs` 上定义清晰、不可糊弄的真实游玩里程碑（例如：M1 白石镇开局与核心生活动作闭环无死桩；M2 754 人接入 `sim-tiers.mjs` 跑满 N 天不渴死且单日耗时达标；M3 钱物守恒与 `saveDigest` 确定性重放通过），靠真实游玩一眼辨真假，不再靠堆砌单测数量自我安慰。
  2. **用实测数据撑起“礼貌的固执”**：以已经量化的真实指标（10.5s/天、50–90 分钟云上全量、17/35 次合并改旧测、67% 非游戏提交）作为决策依据，果断砍掉低收益空转。
- **不适用/需警惕及理由**：
  1. **切忌机械照搬“1/3 规划”去续写先期设计文档**：Brooks 提高规划占比针对的是 1970 年代“拿来就写、缺乏规格”的项目；《无限原野》恰恰相反，已经超额囤积了 35 卷 5.4 万行 `docs/统一底层设计/`，此刻若套用“1/3 规划”只会继续脱离代码空转，当务之急是减文档、修规则、跑通真实系统联调。
  2. **严禁借“补齐进度监控与估算数据”再建一层治理或度量工具**：Chapter 2 提到加强进度监控和积累估算指标，但《无限原野》治理/验收代码已严重倒挂（6.2 万行 vs 本体 1.4 万行），必须严守亮圳红线——**只许删和修，不新增门禁或审查层**，不干预正在跑的 `SLIM-1B`，任何进度判断直接落到已有 E2E 游玩与简单实测耗时即可，绝不另起新的统计台账或审查流水线。

---

<!-- unit:u01 pages:41-72 -->

# 《The Mythical Man-Month（1975 第 1 版）》逐页精读 —— u01：第 3–5 章（PDF pp. 41–72 / 书 pp. 29–58）

> **版本与页码说明**：本笔记严格基于 Addison-Wesley 1975 第 1 版扫描 OCR 原文（PDF pp. 41–72，对应原书第 3 章 pp. 29–37、第 4 章 pp. 41–50、第 5 章 pp. 53–58；章间页码跳号系原书空白页、半扉页与全页插图页所致）。凡 OCR 存在错字、乱码或图表漏识处，均在对应条目中如实注明，未做任何未见原文的臆补。

---

## Chapter 3: The Surgical Team（外科手术队伍）[PDF pp. 41–52 / 书 pp. 29–37]

### 1. 本章具体在讲什么

本章直面大型软件工程中的一个核心两难（cruel dilemma）：**效率与概念完整性要求由极少数顶尖头脑主导设计与开发，但超大型系统又必须在合理工期内投入大量人力交付**。全章结构严密，按“提出两难 → 引入外科手术团队方案 → 拆解十人分工 → 阐释运作机理 → 讨论如何向百人/千人规模扩展”五步推进：

1. **章前页与题词（PDF pp. 41–43 / 书 p. 29）**：PDF p. 41 为半扉页，p. 42 空白，p. 43（书 p. 29）引用 Sackman、Erikson 与 Grant 的实证研究题词，强调程序员个体绩效差异可达一个数量级，并附 `UPI Photo` 摄影署名（OCR 未保留图片视觉内容）。
2. **问题背景：The Problem（PDF pp. 44–45 / 书 pp. 30–31）**：年轻的编程经理总宣称偏爱“小而精的一流团队”而非几百人的平庸大军，但 Brooks 指出这种天真的二选一回避了难题——如何按有意义的进度表造出大型系统。他先用数据论证“人少且精”的必要性（个体生产力 10:1、代码速度/空间 5:1，以及大团队高昂的沟通与误解纠错成本），列举多套靠蛮力（brute-force）堆人却又慢又缺乏概念完整性的大型系统；随后立刻反证“纯粹小团队”的极限：把 200 人裁剩 25 个精英依然超过 10 人小团队上限且仍需两级管理，而若让 10 人顶尖团队去做 5000 人年的 OS/360，即便叠加双倍乐观的 7×7 效率加成仍需 10 年，做完早已技术过时。
3. **Harlan Mills 的方案：Mills's Proposal（PDF pp. 46–49 / 书 pp. 32–35）**：为调和“少脑设计”与“多手干活”，Brooks 引入 Harlan Mills 的**外科手术团队（surgical team）**隐喻，反对“杀猪式（hog-butchering）”人人各切一块的并行做法，主张由一位主刀手（surgeon / chief programmer）亲自执刀，其余成员全方位辅助其放大产出。Brooks 进一步放宽隐喻、补齐所有可想象的支持角色，详细定义了一套 **10 人制（含 7 名专业人员）** 的高度专业化团队结构：主刀手、副手、管理员、编辑、两名秘书、程序书记员、工具匠、测试员、语言律师。
4. **运作机理：How It Works（PDF pp. 49–50 / 书 pp. 35–36）**：对比传统的“两人平等搭档”与“主刀手—副手”组合，揭示该结构能实现“十人干活、一脑（或同心二脑 *uno animo*）成事”的两大根本机制（不分割问题域、明确的上下级裁决关系消除利益冲突），并借助 Fig. 3.1 说明其余成员的职能分工如何极大简化团队内部沟通网络；同时提及 Baker 发表的小规模实验报告取得极佳效果。
5. **向大规模扩展：Scaling Up（PDF pp. 50–51 / 书 pp. 36–37；p. 52 空白）**：指出 10 人团队只要装得下整个任务怎么组织都行，真正的难题是 5000 人年级别的超大型系统。外科手术团队之所以能扩展，是因为它把决定设计的头脑数量**缩小了 7 倍**（200 人只需协调 20 位主刀手）；而要保证这 20 个团队拼出的整体系统仍具概念完整性，必须引入自顶向下的**系统架构师（system architect）**，并严格区分**架构（architecture）**与**实现（implementation）**——这自然引出第 4 章。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **程序员个体绩效存在一个数量级的悬殊差异** `[PDF p. 43 / 书 p. 29；PDF p. 44 / 书 p. 30]`
   - 原话：*"These studies revealed large individual differences between high and low performers, often by an order of magnitude."*（题词，OCR 将 `SACKMAN,` 误识为 `SACKMAN.`）
   - 实证数据：Sackman、Erikson 与 Grant 仅在**有经验的程序员群体内部**测得，最好与最差者的生产力之比平均约为 **10:1**，所写程序的速度与空间效率之比也高达 **5:1**。年薪 2 万美元的程序员产出可能是 1 万美元者的 10 倍，反之亦然。数据甚至显示经验与绩效“毫无相关性”（Brooks 括号补充：*"I doubt if that is universally true."*，表示怀疑这是否普适）。
2. **蛮力堆人造大系统必然昂贵、缓慢、低效且丧失概念完整性** `[PDF p. 44 / 书 p. 30]`
   - 成本大头在于协调众多头脑的沟通开销，以及纠正沟通误解导致的系统调试（system debugging）。
   - 原话：*"most experience with large programming systems shows that the brute-force approach is costly, slow, inefficient, and produces systems that are not conceptually integrated."*
3. **“小而精团队”的天花板与残酷两难** `[PDF p. 45 / 书 p. 31]`
   - 共识认为“小而精团队”人数**不应超过 10 人**；25 人团队已需要至少两级管理（约 5 名经理）及财务、人事、场地、秘书、机房操作等支持。
   - 10 人精锐团队即便按极乐观上界估算（个体 7 倍效率 × 沟通减少 7 倍效率 = 49 倍），完成 5000 人年的 OS/360 也需要 **10 年**，届时产品极可能已被飞速演进的软件技术淘汰。
   - 原话：*"The dilemma is a cruel one. For efficiency and conceptual integrity, one prefers a few good minds doing design and construction. Yet for large systems one wants a way to bring considerable manpower to bear, so that the product can make a timely appearance."*
4. **外科手术队优于“杀猪队”：少脑设计，多手辅助** `[PDF p. 46 / 书 p. 32]`
   - 原话：*"organized like a surgical team rather than a hog-butchering team. That is, instead of each member cutting away on the problem, one does the cutting and the others give him every support that will enhance his effectiveness and productivity."*
   - 目标直指两难的解：*"Few minds are involved in design and construction, yet many hands are brought to bear."*（文中 Mills 方案处脚注标号被 OCR 误识为 `^'''`）。
5. **编程必须从“私人艺术”转变为“公共实践”** `[PDF p. 47 / 书 p. 33]`
   - 原话：*"Absolutely vital to Mills's concept is the transformation of programming 'from private art to public practice' by making all the computer runs visible to all team members and identifying all programs and data as team property, not private property."*
   - 所有计算机运行记录对全队可见，所有程序与数据皆为团队公共财产而非个人私产。
6. **主刀手是工具服务是否合格的唯一评判者** `[PDF p. 48 / 书 p. 34]`
   - 原话：*"the surgeon must be sole judge of the adequacy of the service available to him."*
   - 无论公司中心提供的计算服务多么优秀可靠，每个外科团队都必须配备自己的工具匠（toolsmith），只关心自己主刀手所需的专用工具，不顾及其他团队的需求。
7. **“同心一体（uno animo）”依赖两个结构条件：不分割问题 + 单方裁决权** `[PDF p. 49 / 书 p. 35]`
   - 原话：*"Ten people, seven of them professionals, are at work on the problem, but the system is the product of one mind—or at most two, acting uno animo."*
   - 与传统两人平等搭档的本质差异：
     1. 传统搭档**切割任务与资源**，导致判断分歧叠加上**利益冲突**（例如“用谁的空间做缓冲区”）；外科团队中主刀手与副手共同通晓全部设计与代码，不存在资源割据与利益冲突。
     2. 传统搭档平等协商妥协；外科团队是**上下级关系**，判断分歧由主刀手单方面拍板（settled unilaterally）。
8. **职能高度专业化带来沟通模式的根本简化** `[PDF pp. 49–50 / 书 pp. 35–36]`
   - 原文指向 **Fig. 3.1**（`Communication patterns in 10-man programming teams`），说明专业化分工极大简化了 10 人团队内部的沟通拓扑。（*注：OCR 未能识别 PDF p. 50 上的 Fig. 3.1 图形内容，仅残留 `I` 与 `Secretary` 字样及图题，以及 Baker 文章脚注标号 `^`。*）
9. **向大型项目扩展的核心：将决策大脑缩减 7 倍，并引入严守边界的系统架构师** `[PDF pp. 50–51 / 书 pp. 36–37]`
   - 原话：*"the number of minds determining the design has been divided by seven. So it is possible to put 200 people on a problem and face the problem of coordinating only 20 minds, those of the surgeons."*（*注：10 人团队含 7 名专业人员浓缩为 1 位主刀手，200 人编成 20 个 10 人队即只需协调 20 位主刀手。*）
   - 整体系统仍需概念完整性，因此必须由**系统架构师**自顶向下完成全局设计，且必须对架构与实现做**清晰切割（sharp distinction）**，架构师须**严守架构边界（confine himself scrupulously to architecture）**。

---

### 3. 书里给的具体做法、步骤与案例

#### （1）外科手术团队 10 人标准编制与具体职责（PDF pp. 46–49 / 书 pp. 32–35）
1. **主刀手（The surgeon / chief programmer）**：亲自制定功能与性能规约、设计程序、编码、测试并**亲自撰写内外文档**（为求最高清晰度）。使用结构化编程语言（如 PL/I），配备可跑测试、版本存储、便捷文件更新和文档编辑的计算系统；需极高天赋、10 年经验及深厚的系统与应用领域知识（如应用数学、商业数据处理等）。
2. **副手（The copilot）**：主刀手的另一个自我（alter ego），能胜任任何工作但资历略浅。主要做设计思考者、讨论对象与评估者；主刀手可向其试探想法但不受其建议约束；常代表本队与其他团队沟通功能与接口；通晓全部代码，调研替代设计方案；充当主刀手出意外时的保险；甚至可以写代码，但**不对任何一部分代码单独负责**。
3. **管理员（The administrator）**：主刀手是老板，对人事、加薪、办公空间等握有最终拍板权，但几乎不花时间处理这些事务，全交由专业管理员对接大组织的行政机器（资金、人事、场地、机器）。按 Baker 的建议，只有在客户-生产方关系带来大量法务、合同、汇报或财务工作时才需专职，否则 1 名管理员可服务 2 个团队。
4. **编辑（The editor）**：主刀手产出口述稿或初稿（外部及内部说明文档），由编辑负责批评润色、改写、补充参考文献与书目、跨版本维护并负责出版/排版生产流程。
5. **两名秘书（Two secretaries）**：管理员与编辑各配 1 名秘书；管理员的秘书处理项目通信与非产品文件。
6. **程序书记员（The program clerk）**：受过秘书训练，负责在**程序产品库（programming-product library）**中维护所有机器可读与人可读技术记录。
   - **批处理模式下**：所有计算机输入经书记员登记并视需要录入；输出清单归其归档索引；各模型最新运行结果放入**状态笔记本（status notebook）**，历史结果按时间归档。
   - **交互式终端模式下（即便无纸质硬拷贝输出）**：职责未减反变——负责记录从个人工作副本向团队程序副本的所有更新、仍管批处理作业，并用自己的交互终端保障持续演进产品的完整性与可用性。
7. **工具匠（The toolsmith）**：确保基础编辑/文本/交互调试服务的响应与可靠性令主刀手满意，并专为本队构建、维护、升级交互式工具、专用实用程序（utilities）、编目过程（catalogued procedures）和宏库（macro libraries）。每队独配一位。
8. **测试员（The tester）**：身兼双重角色——既是**对手（adversary）**，依据功能规约设计系统测试用例；又是**助手（assistant）**，为主刀手日常调试准备测试数据；同时规划测试序列并搭建组件测试脚手架（scaffolding）。
9. **语言律师（The language lawyer）**：自 Algol 时代显现的专才，痴迷于精通编程语言细微特性，与“偏重系统设计与数据结构/表示（thinks representations）”的主刀手能力互补。擅长为棘手、冷僻问题找到精巧高效的语言用法，常做 2–3 天的小型技术专题研究。1 名语言律师可服务 2–3 位主刀手。

#### （2）正反案例与量化推演
- **反例（蛮力大团队失控名单）**：`OS/360`、`Exec 8`、`Scope 6600`、`Multics`、`TSS`、`SAGE`（PDF p. 44 / 书 p. 30）——昂贵、缓慢、低效、缺乏概念完整性。
- **规模实测与算术反证（OS/360）**：峰值超 **1000 人**（程序员、文档员、机房操作员、文员、秘书、经理、支持组等），1963–1966 年投入约 **5000 人年**。就算人月可等价互换，200 人也要 25 年；10 人精锐按极乐观的 `5000 / (10 × 7 × 7) ≈ 10` 年仍太慢（PDF p. 45 / 书 p. 31）。
- **激进思想实验**：200 人项目中若有 25 位经理本是最强程序员，解雇 175 名兵卒让 25 位经理回去写码——Brooks 指出这仍既不够小（>10 人、需两级管理）又不够快（PDF pp. 44–45 / 书 pp. 30–31）。
- **正例（Baker 实验）**：Baker 发表的文章报告了一次外科手术团队概念的小规模实测，结果如预测般“极其出色（phenomenally good results）”（PDF p. 50 / 书 p. 36）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“主刀手端到端负责垂直切片”扭转多 AI 杀猪式横向割裂**：当前项目痛点 4 指出“主会话曾一刀切禁止碰代码导致设计脱离实现手感”，且多工作树/多模型（Sonnet/DeepSeek/Haiku/Opus/Gemini）换班频繁、横向拼凑模块导致 `server-plugin/rules/` 出现大量 0 生产调用孤岛、`E-ACT-WRITER-NOT-READY` 桩与架构漂移。Brooks 的外科思路启示我们：围绕一个可玩垂直切片（例如打通 `world/actions/core.json` 的核心生存与交互动作、修复 `feat/s2-n1` 白石镇 754 人第 6 天渴死及 `sim-tiers.mjs` 接入问题），必须由一个具备全局上下文的“主刀手”贯通规约、关键代码与真实运行验证，避免把强耦合逻辑横向切给互不知情的子任务各自下刀。
  2. **“公共实践（public practice）”应落回代码与真实运行日志，清理打架规矩**：目前多份规矩互抄打架（`CLAUDE.md`、`docs/派活卡头规矩.md`、`docs/审查/现行有效裁定.json` 126 条）。借鉴 Mills 让运行结果与产品状态公开透明的精神，做法应是**删掉冗余打架的规矩文本**，以代码、`world/` 数据表与真实 E2E 运行输出作为全队唯一真相源。
  3. **让测试员回归“基于功能规约的对手 + 调试助手”本质**：目前 `tests/` 虽有 700+ 文件 3 万行，却频繁出现“按 bug 误差反算断言的假绿”和 35 次合并 17 次改旧单测的脆弱局面，而 `tests/e2e/vertical-slice-smoke.test.mjs` 极少。应清理绑定内部实现的脆弱单测，让测试围绕真实玩家玩法规约与确定性重放（`saveDigest`）发挥“真对手”作用。
  4. **工具必须以主刀手体验为唯一评判标准**：`tools/accept/` 曾膨胀至 5.9 万行（是 1.4 万行游戏本体的 4 倍多），云上全量耗时 50–90 分钟，彻底反客为主。应尊重正在进行的 `SLIM-1B` 瘦身方向（不干预其执行），未来只保留和修好能直接加快本地试玩（`tools/host/serve.mjs`）与快速定位 bug 的轻便工具。

- **可复用**
  1. **“主刀手 + 副手（不割裂代码权、单方拍板）”的轻量 AI 结对模式**：在改造高耦合核心（如 `server-plugin/kernel/` ≤15 文件内核、`rules/act/` 动作管线、`rules/sim/sim-tiers.mjs` 分层模拟）时，可直接复用为“1 个主实现模型闭环改完切片 + 1 个讨论/评判模型作为 Copilot 质询边界与替代方案，但由主控者单方裁决”，避免多方切块扯皮与接口漂移。
  2. **“语言律师”式短平快专题攻坚**：针对局部硬骨头（例如 `kernel/rx.mjs` 与 `rules/load/rx-compile.mjs` 表达式编译性能、`kernel/det-math.mjs` 确定性数值精度、白石镇 10.5s/天热点剖析），可安排专精模型做独立小调研给出高效写法，但不介入整体领域设计。

- **不适用/需警惕及理由**
  1. **严禁照搬 10 人完整编制或新增任何辅助/治理角色**：本书背景是 1970 年代 IBM 批处理机房的百人/千人线下团队，其 Administrator、Editor、两秘书、Program Clerk 放在当前“个人 + AI 协作”项目中完全不适用；更重要的是，亮圳硬规矩明确**只许删和修，不新增门禁或审查层**——绝不能借“外科团队”之名新设“文档编辑 Agent”“程序书记员 Agent”或新的验收审查岗位，否则会立刻复发治理官僚化。
  2. **警惕把单个 AI 模型神化为“全知主刀手”**：AI 存在长会话失忆与幻觉倾向，无法像 Brooks 设想的“10 年经验人类天才”那样凭记忆稳守整个工程；仍需靠精简的内核原语、`world/` 数据表真相和 `tools/host/serve.mjs` 真实试玩兜底。
  3. **工作树派卡粒度与主会话是否直接写关键切片代码的边界调整**：涉及研发协作方式变更，须标为**「产品拍板」**（由亮圳在现有红线下定夺主会话与执行模型的权限切分）。

---

## Chapter 4: Aristocracy, Democracy, and System Design（贵族专制、民主政治和系统设计）[PDF pp. 53–64 / 书 pp. 41–50]

### 1. 本章具体在讲什么

承接第 3 章末尾抛出的大系统协调问题，本章旗帜鲜明地立下全书最核心的设计信条：**概念完整性（conceptual integrity）是系统设计中最重要的考量**，并正面迎战由此引发的政治与组织争议——“少数架构师掌控概念，是否等于压制广大实现者创造力的贵族专制？”全章分为四个层次展开：

1. **章前页与兰斯大教堂隐喻：Conceptual Integrity（PDF pp. 53–56 / 书 pp. 41–42）**：PDF p. 53 为半扉页，p. 54 仅留 OCR 噪点 `tl`（疑似插图/空白页），p. 55（书 p. 41）以《兰斯大教堂导览书》题词及摄影署名 `Photographies Emmanuel Boudot-Lamotte` 开篇。Brooks 将欧洲多数大教堂（几代工匠竞相按各自品味“改进”，导致诺曼式翼廊与哥特式主殿格格不入，彰显的是工匠的傲慢）与兰斯大教堂（八代建堂者自我克制、遵循 Jean d'Orbais 的总平面蓝图，终成和谐杰作）做对比，指出软件系统的概念分裂往往比大教堂更糟——不是因为跨世纪代际更替，而是因为**把设计横向切分给许多人并行完成**。随后列出贯穿第 4–6 章的四大问题。
2. **如何衡量与达成概念完整性：Achieving Conceptual Integrity（PDF pp. 57–58 / 书 pp. 43–44）**：从编程系统的根本目的（让计算机更易用）出发，推导出衡量系统设计的终极标尺——**功能与概念复杂度的比值（ratio of function to conceptual complexity）**。用 OS/360（唯功能论）与 PDP-10 分时系统（唯简单论）作为两极失衡反例，再以 Mooers 的 TRAC 语言和 Algol 68 说明**仅有“简单”还不够，还必须“直白（straightforwardness）”**——而简单与直白都源于各部分共享同一套设计哲学、语法手法与语义类比，即概念完整性。
3. **贵族制与民主制之辩：Aristocracy and Democracy（PDF pp. 58–61 / 书 pp. 44–47）**：提出解决“少脑设计 vs. 多手构建”的两大手段（架构与实现分工 + 第 3 章的外科手术团队），借 Blaauw 的经典定义严格区分**架构（做什么，用户视角的完整外部规约）**与**实现（怎么做，内部机理）**，强调架构师是**用户的代理人**。随后正面回答“贵族专制”质疑：一方面坦承控制概念确实需要“无需道歉的贵族制”，不兼容的好点子宁可舍弃；另一方面坚决否定“实现者沦为无创造力齿轮”，论证实现同样是一流创造性工作（决定性价比），并借艺术名言“形式带来解放（Form is liberating）”及巴赫、Stretch、System/360、康奈尔 PL/C 编译器的例子说明外部架构约束反而激发实现者的发明力。
4. **破除“实现者空等”迷思与垂直分工：What Does the Implementer Do While Waiting?（PDF pp. 61–64 / 书 pp. 47–50）**：Brooks 痛陈自己当年在 OS/360 上犯下的“数百万美元错误”——因抵不住工期压力和“怕 150 名实现者干坐着”的塞壬歌声，把外部规约从 10 人架构组转交给 150 人控制程序组去写，结果既没按期完成（同样晚了 3 个月），质量又极差，还多拖了一整年调试期！随后拆解实现者反对架构分工的三大异议，并引入 Blaauw 的三阶段并行模型（**架构 Architecture / 实现 Implementation / 底层实现技术 Realization**），说明在硬件与软件系统中三者都可以并行启动，最终通过**垂直分工大幅缩减横向分工**，既简化沟通、提升概念完整性，反而还**更快装配、更少测试时间**。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **概念完整性是系统设计中最重要的考量** `[PDF p. 56 / 书 p. 42]`
   - 原话：*"I will contend that conceptual integrity is the most important consideration in system design. It is better to have a system omit certain anomalous features and improvements, but to reflect one set of design ideas, than to have one that contains many good but independent and uncoordinated ideas."*
   - 宁可省略一些奇特功能与局部改进，也要让系统只体现同一套设计思想，胜过把许多彼此独立、互不协调的好点子塞在一起。
   - 兰斯大教堂的教训：概念统一靠的是建堂者的**自我克制（self-abnegation）**，甘愿为整体纯净牺牲个人巧思（PDF p. 55 / 书 p. 41 题词处 OCR 将 `It is the zenith` 误识为 `// is the zenith`，`GUIDEBOOK'` 处有脚注号）。
2. **第 4–6 章要回答的四大核心追问** `[PDF pp. 56–57 / 书 pp. 42–43]`
   - 如何实现概念完整性？
   - 这是否意味着压制平民实现者创造力的“架构师贵族阶层”？
   - 如何防止架构师飘在天上写出无法实现或成本失控的规约？（第 5 章解答）
   - 如何确保架构规约的每个细枝末节都被准确传达、理解并落进产品？（第 6 章解答）
3. **系统设计的终极检验：功能 / 概念复杂度之比** `[PDF p. 57 / 书 p. 43]`
   - 编程系统的外部说明通常是计算机硬件本身外部说明的 **10 到 20 倍**。只有当功能表达节省的时间大于学习、记忆与翻手册消耗的时间时，易用性才真正提升。
   - 原话：*"Because ease of use is the purpose, this ratio of function to conceptual complexity is the ultimate test of system design. Neither function alone nor simplicity alone defines a good design."*（注：本页底部 `simplicity` 被 OCR 误识为 `simpHcity`。）
4. **“简单”还不够，必须兼具“直白（Straightforwardness）”** `[PDF p. 58 / 书 p. 44]`
   - 原话：*"For a given level of function, however, that system is best in which one can specify things with the most simplicity and straightforwardness. Simplicity is not enough."*
   - 如果基本元素很少，但表达日常意图需要绕弯、反直觉地组合（还得背诵一整套“惯用法秘籍 / idiomatic usage”），就称不上好设计。简单与直白来自概念完整性：每个部件都体现相同的哲学、同样的取舍平衡、同样的语法手法与类比的语义概念。
5. **架构的精确定义与架构师的立场** `[PDF p. 59 / 书 p. 45]`
   - 原话：*"By the architecture of a system, I mean the complete and detailed specification of the user interface."*（计算机的编程手册、编译器的语言手册、控制程序的调用语言手册、整套系统的用户必查手册之并集。）
   - **架构师是用户的代理人**：*"The architect of a system, like the architect of a building, is the user's agent."* 必须纯然站在用户利益上运用专业知识，而非迁就销售员或制造者（footnote 标号 OCR 为 `^`）。
6. **Blaauw 的架构/实现分野** `[PDF p. 59 / 书 p. 45]`
   - 原话：*"Where architecture tells what happens, implementation tells how it is made to happen."*（架构说清楚“发生什么”，实现说清楚“怎么让它发生”；footnote 标号 OCR 为 `^`。）
7. **不融入基本概念的好点子宁可舍弃；太多不兼容的重要点子则推倒重来** `[PDF p. 60 / 书 p. 46]`
   - 原话：*"Good features and ideas that do not integrate with a system's basic concepts are best left out. If there appear many such important but incompatible ideas, one scraps the whole system and starts again on an integrated system with different basic concepts."*
8. **对“贵族专制”指控的“既是亦非”回答** `[PDF p. 60 / 书 p. 46]`
   - **是（Yes）**：架构师必须很少、其产物比单次实现更长寿、必须居中替用户裁决各方张力。原话：*"If a system is to have conceptual integrity, someone must control the concepts. That is an aristocracy that needs no apology."*（这种贵族制无需道歉。）
   - **非（No）**：写外部规约并不比做实现更有创造力，只是**不同类型的创造性工作**。**易用性**主要取决于架构师，而**性价比（cost-performance ratio）**主要取决于实现者。
9. **约束解放创造力（“Form is liberating”）** `[PDF pp. 60–61 / 书 pp. 46–47]`
   - 原话：*"Indeed, an artist's aphorism asserts, 'Form is liberating.'"*（OCR 误识为 `'Torm is liberating/'`。）
   - 外部给定清晰架构不会扼杀实现团队，反而让他们立刻聚焦于尚未解决的实现难题、灵感泉涌；反观不受约束的实现团队，会把大部分精力和争论耗在架构口水仗上，真正该做的实现反被敷衍。
10. **把规约交给大批实现者的“塞壬歌声”与“三项异议”** `[PDF pp. 61–62 / 书 pp. 47–48]`
    - 实现者对小架构组写全套外部规约的三条反对理由：
      1. 规约功能过于奢华、无视实现成本（**真实危险**，第 5 章专论）；
      2. 架构师独占创造乐趣（**幻觉**）；
      3. 大批实现者被迫干等窄漏斗（**幻觉**，属排期与分阶段问题）。
    - （*注：PDF p. 62 / 书 p. 48 `responsibility` 被 OCR 误识为 `responsibiUty`。*）
11. **垂直分工替代泛滥的水平分工：更快、更好测、更统一** `[PDF pp. 63–64 / 书 pp. 49–50]`
    - 依 Blaauw 划分，总创造工作分为**架构（architecture）**、**实现（implementation）**、**底层实现技术（realization）**三层，三者可以**并行启动、同步推进**。
    - 原话：*"Experience shows the opposite, that the integral system goes together faster and takes less time to test. In effect, a widespread horizontal division of labor has been sharply reduced by a vertical division of labor, and the result is radically simplified communications and improved conceptual integrity."*

---

### 3. 书里给的具体做法、步骤与案例

#### （1）如何区分架构、实现与底层实现技术（Realization）并实现并行开工（PDF pp. 59, 63 / 书 pp. 45, 49）
- **第一步：少数共识头脑定义外部接口（Architecture）**：由 1 人或极少数共鸣头脑（agreeing resonant minds）编写用户可见的完整外部规约，严守用户代理立场。
- **第二步：实现者无需空等，拿到粗略功能假设即可开工（Implementation）**：
  - *硬件系统*：有了较模糊的手册假设、较清晰的技术路线、以及明确的成本与性能目标后，即可设计数据通路、控制序列、大体封装概念，并打造记录保存与设计自动化工具。
  - *软件系统*：远在外部规约定稿前，只要具备**粗略的功能近似、明确的空间与时间目标、目标运行配置**，实现者就可以设计**模块边界、数据结构/表结构（table structures）、遍数或阶段划分（pass or phase breakdowns）、算法与各类工具**，同时抽出时间与架构师沟通。
- **第三步：底层技术并行预研（Realization）**：
  - *硬件系统*：电路、板卡、线缆、机架、电源、存储器并行设计与归档。
  - *软件系统*（“编程也有自己的底层技术”）：若面向新机器，可并行推进**子程序调用约定、监控/管理技术（supervisory techniques）、查找与排序算法**。

#### （2）正反历史案例汇总
- **两极失衡对比**：**OS/360**（功能最多但牺牲简洁） vs. **PDP-10 Time-Sharing System**（概念极简但功能远不在同一量级）——按“功能/概念复杂度”看，两者各只抓到一半目标（PDF pp. 57–58 / 书 pp. 43–44）。
- **“简单但不直白”反例**：**Mooers 的 TRAC 语言**与 **Algol 68**——基本概念数虽少，但要完成实际需求必须做扭曲、反直觉的组合，用户被迫背诵大量惯用法套路（PDF p. 58 / 书 p. 44）。
- **架构与实现分离的成功案例与多对多映射**：
  - **时钟隐喻（Blaauw）**：架构 = 表盘、指针、发条旋钮（小孩学会一次就能看懂手表和教堂钟楼）；实现 = 表壳内驱动与调速机构（PDF p. 59 / 书 p. 45）。
  - **一架构多实现**：**IBM System/360** 一套计算机架构在约 9 个型号上有截然不同的内部实现（PDF p. 59 / 书 p. 45）。
  - **一实现多架构**：**System/360 Model 30** 同一套数据通路、内存与微码，在不同时刻承载 4 套不同架构（System/360 主机、最多 224 条逻辑独立子通道的多路复用通道、选择通道、IBM 1401 计算机）（PDF p. 59 / 书 p. 45）。
  - **软件多实现**：美国标准 **Fortran IV**（架构）可对应驻留源码/驻留编译器、快编译/优化编译、语法制导/临时手写等多种编译器实现（PDF p. 59 / 书 p. 45）。
  - **约束促创意正例**：**巴赫**每周写受限形式的康塔塔反而才华喷涌；**System/360 Model 30** 的预算约束反而造福了 **Model 75** 的架构；**康奈尔大学 R. W. Conway 团队做 PL/C 编译器**时明确表态：*“我们最终决定原封不动、不做改进地实现 PL/I 语言，否则光争论语言本身就会耗尽全部精力。”*（PDF p. 61 / 书 p. 47）
- **惨痛反例（Brooks 亲历）**：
  - **IBM Stretch 计算机**：约束太松，架构反不如紧约束下出色（PDF p. 61 / 书 p. 47）。
  - **OS/360 外部规约“数百万美元错误”**：架构经理（10 人）称写好需 10 个月（比计划超 3 个月）；控制程序经理（150 人）称自己人能按期写完且不让人闲着；架构经理预警交给 150 人一样会晚 3 个月且质量极低。Brooks 拍板给了 150 人——结果**两条预警全中**，而且因概念支离破碎，构建与变更成本飙升，估计**额外多花了整整 1 年调试时间**（PDF pp. 61–62 / 书 pp. 47–48）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“功能 / 概念复杂度”与“玩家代理人”视角重审 35 卷设计与 64 个规则模块**：痛点 1 暴露出项目写了 35 卷 5.4 万行先期设计与 64 个规则模块，但 `world/actions/core.json` 一度只有 2 个动作（`act_choose_origin`、`act_wait`），存在大量 0 生产调用孤岛。按 Brooks 的定义，真正的“系统架构”是**玩家能感受到的完整外部接口**（`server-plugin/index.mjs` 暴露的 `init`/`act`/`saveSlot`/`loadSlot`、`world/actions/core.json` 的可行动空间、世界内因果反馈与 `client/` 极简前端），而不是后台堆了多少套各玩各的规则模块。后续修补必须严格站在玩家代理人立场，优先提高“玩家可做的真实玩法 / 系统概念复杂度”的比值。
  2. **警惕 TRAC / Algol 68 陷阱——坚持“不准硬编码”的同时必须追求“直白”**：项目用 `kernel/dimensions.mjs`、`kernel/rx.mjs`、`world/ontology/dimensions/*.json` 追求通用原语与数据驱动，方向正确；但如果这套原语和 schema 只追求概念数少，却让写“吃饭喝水”这类基本规则变得晦涩绕弯、极易漏填字段（例如 `feat/s2-n1` 中 60+ 种食饮缺 `material` 导致第 6 天全城渴死），就落入了“简单但不直白”的陷阱。修法是在原语层和数据表结构上提升表达直白度与默认一致性，绝不靠为某个食物写特例分支硬编码。
  3. **把“概念完整性”当作做减法的刀**：对 `server-plugin/rules/` 中长期无法融入主游玩循环、0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩，牢记 Brooks 的论断——*不融入核心概念的孤立好点子宁可省略*，直接清理或休眠，避免拖垮整体调试与理解成本。
  4. **珍视良性硬约束（“Form is liberating”）**：`server-plugin/kernel/` 硬上限 ≤15 文件且无领域语义、钱物双分录守恒（`rules/economy/ledger.mjs`）、确定性重放（`saveDigest` 逐字节一致），正是解放实现创造力的好“形式”，应当严格守住并在此框架内专心解决玩法与性能问题，不再反复在顶层抽象上打口水仗（借鉴 Conway 做 PL/C 的定力）。

- **可复用**
  1. **Blaauw 三层并行法指导当前修复节奏**：
     - **Architecture（玩家可见契约）**：由核心北极星收敛出首片白石镇+5村的清晰玩家动作与反馈契约；
     - **Implementation（规则模块与数据表接入）**：围绕明确的空间/时间目标（如 754 人日常推进耗时目标），直接修复食饮数据表、`rules/act/` 闭环与 `rules/sim/sim-tiers.mjs` 接入；
     - **Realization（底层确定性与运行基座）**：`kernel/det-math.mjs`、`kernel/scheduler.mjs`、`kernel/rx.mjs` 的性能与确定性优化可并行推进，无需互等。
  2. **“垂直分工替代水平分工”切分任务**：不再按“每个模型各领几个规则文件夹横向施工”，而是按一条完整的玩家可玩链路（如“出生 → 移动 → 采集/交易 → 吃喝恢复 → 存档重放”）垂直打通，减少跨模块沟通与接口错配。

- **不适用/需警惕及理由**
  1. **绝不能把“先定架构”误读成“继续闷头写大部头先期设计文档”**：《无限原野》已有 35 卷 5.4 万行文档在前，当前最缺的不是更多书面蓝图，而是让架构通过 `tools/host/serve.mjs` + `client/` 真实跑起来接受游玩检验。Brooks 自己也在紧接着的第 5 章警告了架构师脱离实现成本的危险。
  2. **严禁借“贵族制”设立新的架构评审委员会或静态门禁**：坚决守住亮圳红线（只许删和修，不新增门禁或审查层）。架构统一靠删减冗余规矩、缩减核心概念面和直接把关代码实现来达成，不靠新造审批流程。
  3. **决定哪些既有设计从首片可玩切片中“暂时舍弃/裁掉”以保概念完整性**：例如 `polity/`、`transport/` 等未闭环子系统在当前阶段是删、冻还是简化接入，涉及产品范围取舍，必须标为**「产品拍板」**。

---

## Chapter 5: The Second-System Effect（画蛇添足 / 第二系统效应）[PDF pp. 65–72 / 书 pp. 53–58]

### 1. 本章具体在讲什么

本章直接承接第 4 章留下的那个唯一被 Brooks 承认为**真实危险**的异议：**如果把定义功能的架构师与追求快、省的实现者分开，什么纪律能约束架构师泛滥的发明欲？**全章以“互动纪律 + 自我纪律（警惕第二系统效应）”双线展开，极具工程血泪质感：

1. **章前页与题词插图（PDF pp. 65–67 / 书 p. 53）**：PDF p. 65 为半扉页，p. 66 是一整页扫描插图产生的 OCR 乱码，p. 67（书 p. 53）给出该插图说明（1882 年巴黎石版画《空中交通旋转屋 Turning house for air traffic》，`The Bettman Archive`——一件极具维多利亚式过度幻想与繁复堆砌的器物）以及奥维德（Ovid）题词：*“积小成多，必成大堆（Adde parvum parvo magnus acervus erit）。”*
2. **互动纪律：Interactive Discipline for the Architect（PDF pp. 68–69 / 书 pp. 54–55）**：根本解是架构师与实现者之间全面、细致、富有同理心的沟通。Brooks 借建筑师依据承包商报价反复调预算/改设计的机制做类比，指出软件架构师拥有“随时早期询价”的优势，却也面临“通常只有单一承包商、报价会受其个人好恶影响”的劣势。当报价过高时，架构师有两个选择：**砍设计（cut the design）**或**通过提出更便宜的实现方案来挑战报价**；而后者极易伤感情，因此 Brooks 给出 4 条极精细的沟通戒律，同时提醒实现者反过来建议修改架构往往是对的。
3. **自我纪律与第二系统效应：Self-Discipline—The Second-System Effect（PDF pp. 69–72 / 书 pp. 55–58）**：剖析架构师职业生涯的心理曲线——第一个系统因自知不懂而克制精炼，但过程中攒下无数“下次再用”的装饰性点子；做**第二个系统**时信心爆棚，把攒下的所有花哨想法倾巢倒出，酿成“大堆”灾难；直到第三个及以后系统，才学会区分通用规律与特殊经验。Brooks 随后精准刻画了第二系统效应的**两种表现形态**：
   - **形态一：纯粹的功能堆砌与过度装饰**（以 IBM 709/7090、IBM Stretch 及 Strachey 的辛辣书评、OS/360 常驻内存的闰年 26 字节为例）。
   - **形态二：在系统基本假设已发生根本变化的前提下，继续把过时技术精修到极致**（详细剖析 OS/360 的三大“恐龙级杰作”：静态覆盖链接编辑器 Linkage Editor、批处理调试器 TESTRAN、面向固定批处理的调度器 Scheduler）。
4. **两条实操防线（PDF p. 72 / 书 p. 58）**：最后分别给**架构师**（自觉克制 + 给每个小功能标定内存/微秒价值上限）和**项目经理**（坚持选用至少做过两套系统的资深架构师 + 保持警惕并持续发问）开出防踩坑处方。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **约束架构师发明欲的根本在于双向共情沟通，而不模糊职责边界** `[PDF p. 68 / 书 p. 54]`
   - 原话：*"The fundamental answer is thoroughgoing, careful, and sympathetic communication between architect and builder."*
   - 早期持续沟通能在**不模糊清晰职责分工**的前提下，让架构师拿到靠谱的成本读数、让实现者建立对设计的信心。
2. **软件架构师的“单一承包商”劣势** `[PDF p. 68 / 书 p. 54]`
   - 优势：几乎可以在设计早期任何节点向实现方要成本评估（bids）。
   - 劣势：通常只有一位“承包商”，他可能根据自己对设计的喜恶随意抬高或压低工期/成本估算。
3. **架构师挑战过高估算的“四条低姿态戒律”** `[PDF pp. 68–69 / 书 pp. 54–55]`
   - 面对过高估算，只有两招：砍设计，或提更省钱的实现方案挑战估算。因后者天生容易激怒实现者，架构师必须做到：
     1. 牢记实现的发明与创造权归实现者——**只建议，不下令**（*"suggest, not dictate"*）；
     2. **随时准备为自己规约的任何东西给出一种实现方式**，并乐意接受任何同样达标的其他实现方式；
     3. **悄悄私下沟通**（*"deal quietly and privately"*）；
     4. **甘愿放弃改进建议的功劳**（*"be ready to forego credit"*）。
   - 反向倾听：实现者通常会反建议修改架构，且**他们常常是对的**——某些看似微小的特性，落实到实现时可能带来意料之外的巨大代价。
4. **第二个系统是一个人一生中最危险的系统** `[PDF p. 69 / 书 p. 55]`
   - 原话：*"An architect's first work is apt to be spare and clean. He knows he doesn't know what he's doing, so he does it carefully and with great restraint. ... This second is the most dangerous system a man ever designs."*
   - 第三个及以后的系统反而更安全，因为此前多次经历会相互印证哪些是该类系统的通用特征，而差异部分会暴露出哪些经验只是特例、不可泛化。
5. **第二系统效应的形态一：把第一次憋住的花活全部堆成“大堆”** `[PDF pp. 69–70 / 书 pp. 55–56]`
   - 呼应题词奥维德名言：*"The general tendency is to over-design the second system, using all the ideas and frills that were cautiously sidetracked on the first one. The result, as Ovid says, is a 'big pile.'"*
   - Strachey 评 Stretch（Brooks 认为完全适用于 OS/360）：*"immensely ingenious, immensely complicated, and extremely effective, but somehow at the same time crude, wasteful, and inelegant, and one feels that there must be a better way of doing things."*（既极度巧妙、极其复杂、非常有效，却又同时显得粗糙、浪费、不优雅；footnote 标号 OCR 为 `^`。）
6. **第二系统效应的形态二：在基本假设已变时，继续精修已被时代淘汰的技术** `[PDF pp. 70–72 / 书 pp. 56–58]`
   - 原话：*"That is a tendency to refine techniques whose very existence has been made obsolete by changes in basic system assumptions."*
   - 精妙比喻（评链接编辑器）：*"Yet it is also the last and finest of the dinosaurs"*（最后也是最精良的恐龙）；*"Like a skater whose stomach gets ahead of his feet, refinement proceeded until the system assumptions had been quite outrun."*（像滑冰者肚子冲到了脚前面，精雕细琢一路狂奔，早已甩掉了系统赖以成立的基本假设。）
   - （*注：PDF p. 71 / 书 p. 57 `multiprogramming` 被 OCR 误识为 `multiprogramn\ing`；PDF p. 72 / 书 p. 58 `applications` 被 OCR 误识为 `appHcations`。*）
7. **架构师的自我防线：给每个小功能明确标定“资源价值上限”** `[PDF p. 72 / 书 p. 58]`
   - 架构师无法跳过自己的第二个系统，唯有靠自觉与额外自律避免功能雕饰及过时外推。
   - 原话：*"A discipline that will open an architect's eyes is to assign each little function a value: capability x is worth not more than m bytes of memory and n microseconds per invocation. These values will guide initial decisions and serve during implementation as a guide and warning to all."*
8. **项目经理的组织防线：用“至少两套系统经验”的资深架构师并持续发问** `[PDF p. 72 / 书 p. 58]`
   - 一是坚持选用手里至少做过两套系统的资深架构师（*"at least two systems under his belt"*）；二是自己对这些特殊诱惑保持警觉，提出正确的问题，确保宏观哲学理念与目标真正贯穿到详细设计中。

---

### 3. 书里给的具体做法、步骤与案例

#### （1）避免过度设计与第二系统效应的操作清单
1. **早期循环询价与裁剪**：像建筑师对预算一样，在设计早期高频向实现方拿成本估计；超预算时优先**砍设计**，其次才按“私下、不发号施令、自带参考实现、不居功”四原则提更廉价实现，并认真听取实现方指出“小特性引发大代价”的反建议（PDF pp. 68–69 / 书 pp. 54–55）。
2. **逐项功能预算标价（Value Budgeting）**：为每个小功能立硬账——“能力 $x$ 最多只值 $m$ 字节内存与每次调用 $n$ 微秒”，既用于初期取舍，也作为实现期的全局预警线（PDF p. 72 / 书 p. 58）。
3. **假设审查（Assumption Check）**：在投入精力精修某个成熟老技术前，核对新系统的底层前提（例如是否已从批处理转向交互式/多道程序/动态内存），果断放弃对过时范式的极致打磨（PDF pp. 70–72 / 书 pp. 56–58）。
4. **管理者把关**：配备至少两套系统履历的架构师，并由管理者持续追问设计细节是否服务于顶层目标（PDF p. 72 / 书 p. 58）。

#### （2）书中的具体工程案例（全为深度反例剖析）
1. **IBM 709（后来的 7090）**：作为干净成功的 IBM 704 的第二代升级系统，其指令/操作集过于丰盛繁复，结果**只有大约一半指令会被经常使用**（PDF p. 69 / 书 p. 55）。
2. **IBM Stretch 计算机**：在架构、实现乃至底层实现技术层面，都成了众人积压已久发明欲的宣泄口（大多数参与者的第二个系统），遭到 Strachey“精巧却粗糙浪费”的经典批评（PDF pp. 69–70 / 书 pp. 55–56）。
3. **OS/360 的整体出身与 26 字节闰年常驻例程**：其设计团队分别来自 1410-7010 磁盘操作系统、Stretch OS、Project Mercury 实时系统和 7090 IBSYS，几乎没人做过**两套**操作系统，因此 OS/360 成了软件界的 Stretch。典型过度装饰细节：在**永久常驻内存**的日期翻转例程中专门耗费 **26 字节**去处理闰年 12 月 31 日（第 366 天）——Brooks 直言“这事本来交给操作员处理就行”（PDF p. 70 / 书 p. 56）。
4. **OS/360 链接编辑器（Linkage Editor）**：除了基本的分离编译加载与交叉引用解析外，还打造了史上最精美的**静态程序覆盖（overlay）**设施（可在链接期外部组织覆盖结构、每次运行无须重编译即可调整）。然而 OS/360 的基本假设已是**多道程序（multiprogramming）**与**动态主存分配**，与静态覆盖正面冲突！更讽刺的是，链接器自己体积庞大且内部堆满覆盖，哪怕用户根本不用覆盖功能、只做普通链接，它都**比大多数编译器还慢**——彻底背离了“避免重编译”的初衷。这笔精力本该拿去把动态内存分配与动态交叉引用做得飞快（PDF pp. 70–71 / 书 pp. 56–57）。
5. **OS/360 TESTRAN 调试设施**：批处理调试技术的巅峰（把 709 上 Share Operating System 的构想发扬光大，利用控制节与生成器技术做到无解释开销、无须重编译的选择性跟踪与快照/转储）。然而随着**交互式计算系统**（解释器/增量编译器）兴起，乃至批处理中**快编译/慢执行编译器**出现，源码级调试已成主流，“不重编译做批处理转储调试”整个前提都过时了。精力本应早早投入交互式与快编译设施（PDF p. 71 / 书 p. 57）。
6. **OS/360 调度器（Scheduler）**：脱胎于 1410-7010 磁盘操作系统（除 I/O 外无多道程序、主打商业应用的批处理系统）的第二代精装版。它管理固定批处理作业流很出色，却几乎完全无视 OS/360 对**远程作业提交（remote job entry）、多道程序与常驻交互式子系统**的新需求——甚至其设计反过来让这些核心需求变得极其难做（PDF pp. 71–72 / 书 pp. 57–58）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **直击本项目“大土堆”与“精修过时恐龙”的双重第二系统病灶**：
     - **病灶一（过度设计与功能雕饰）**：在首片白石镇+5村的基本游玩闭环尚未打通、`world/actions/core.json` 长期只有 2 个动作的情况下，提前铺开 35 卷 5.4 万行大一统设计与 64 个规则模块，恰如 IBM 709 一半指令不用、OS/360 为闰年常驻 26 字节——大量精力耗在远期假设的繁复外围上，主干反而不通。
     - **病灶二（精修已被新假设淘汰的技术——本项目最痛的教训）**：
       - `tools/accept/` 曾膨胀到 5.9 万行（含 `items.json`/`criteria.json`/`cases.json`/`scanclasses.json`/`detectors/*.mjs`）、云上批处理全量验收耗 50–90 分钟、67% 提交未碰游戏代码——这简直就是当代版的 **OS/360 TESTRAN 与 Linkage Editor**：验收体系本身比 1.4 万行游戏本体还庞大笨重，慢到阻碍快速开发，而在亮圳已确立**“以真实游玩验收为准”**的新假设下，继续精修这套静态批处理门禁完全是“肚子冲到了脚前面”！
       - 同理，面向百万级目标与当前白石镇 754 人，`feat/s2-n1` 仍沿用小规模全量精算惯性而不接 `sim-tiers.mjs`，导致 10.5s/天卡顿，也是未及时按新规模假设重构旧做法的表现。
  2. **用“能力价值预算（Value Budgeting）”倒逼裁剪与提速**：借鉴 Brooks 给每个小功能标内存与微秒上限的自律方法，在修 `server-plugin/rules/` 与 `world/` 时，对每一项模拟细节与规则计算都问一句“它给玩家带来的真实乐趣，配不配得上它吃掉的每日推进毫秒数与维护复杂度？”（例如让 `sim-tiers.mjs` 真正接管非聚焦 NPC 降频，砍掉无意义的每步全量开销）。
  3. **警惕 AI 协作中的“单一承包商报价失真”**：写码 AI 就像只有一家可选的承包商，极易为了迎合指令硬塞过度工程或通过改测试凑假绿。必须依靠高频、真实的端到端运行反馈（本地 `tools/host/serve.mjs` 试玩、`tests/e2e/vertical-slice-smoke.test.mjs` 与真实耗时统计）获取客观“报价”，并在发现某个小功能引发巨大实现复杂度时果断 **cut the design**。

- **可复用**
  1. **“逐项核价 + 砍设计”的存量清理步骤**：在不干预 `SLIM-1B` 的前提下，后续整理游戏本体规则与单测时可直接复用：对 64 个规则模块、700+ 单测逐类自问——(a) 它是当前可玩切片必需，还是攒着“以后可能有用”的 frill？(b) 它是不是建立在“静态批处理门禁/全量无分层模拟”这类已过时假设上？若是，直接删或修，绝不留作“精美的恐龙”。
  2. **架构与实现双向修正协议**：当设计意图落到 `server-plugin/rules/` 时出现高昂复杂度或性能退化（如食饮物料匹配与全城渴死、每日推进 10.5s），优先由实现侧反馈真正瓶颈并反向修剪/简化规则设计，而非在原语外层叠补丁或破红线硬编码。

- **不适用/需警惕及理由**
  1. **无法靠“招聘做过两套同类系统的资深架构师”解决问题**：本项目是个人主导 + 多 AI 协作，没有传统大厂的岗位招聘机制；现实替代法是把此前过度先期设计与门禁膨胀的坑当作“前两套系统的学费”，由项目主导者保持对这两类诱惑的清醒发问，确保每次改动真正服务于《产品原则.md》北极星。
  2. **严禁把“Value Budgeting（功能资源预算）”做成新的静态门禁或校验脚本**：必须严守亮圳红线（**只许删和修，不新增门禁或审查层**）。预算标尺只能作为设计取舍时的心智约束与性能实测基准，绝不能再往 `tools/accept/` 里加一套“预算检查器”或新的提交阻断层。
  3. **首片白石镇模拟性能预算、子系统裁留清单与 `sim-tiers.mjs` 抽象粒度**：例如 754 人单日推进耗时上限设在多少毫秒、哪些高开销模拟细节（如远距 NPC 细粒度作息/经济项）允许降频或暂时砍掉以换取流畅可玩，均属核心体验与成本权衡，必须标为**「产品拍板」**。

---

<!-- unit:u02 pages:73-108 -->

# 《人月神话（1975 第 1 版）》逐页精读：u02（第 6–8 章）

> 范围说明：对应 Addison-Wesley 1975 第 1 版 Internet Archive 扫描 OCR 版 PDF pp. 73–108（书 pp. 61–94，含章扉页、插图页及空白页）。本单元涵盖 Chapter 6（Passing the Word）、Chapter 7（Why Did the Tower of Babel Fail?）与 Chapter 8（Calling the Shot）。凡原文存在扫描 OCR 错字、符号残缺或图表曲线缺失处，均在对应条目中如实注明。

---

## Chapter 6: Passing the Word（传达设计意图 / 政令通行，PDF pp. 73–84 / 书 pp. 61–69）

### 1. 本章具体在讲什么
本章承接前文关于“概念完整性”与“系统架构师”的讨论，聚焦一个极现实的工程难题：**即使团队已经拥有训练有素、经验丰富的架构师，管理者该如何确保成百上千名实现者听见、理解并忠实落地架构师的决策？** 具体来说，10 名架构师如何在一千人共同建造的系统里保住概念完整性？[PDF p. 76 / 书 p. 62]

章首引用美国总统哈里·杜鲁门（Harry S. Truman）谈总统权力的名言——“他会坐在这里说：‘干这个！干那个！’然后什么都不会发生”——并配以 14 世纪《威尔斯启示录》插图《七支号角》（*The Seven Trumpets*），点明“下达命令不等于政令畅通”的核心困境 [PDF pp. 73–75 / 书 p. 61]（注：PDF p. 73 标题页 OCR 将 *Word* 误识为 `Ward`，PDF p. 74 为插图页 OCR 乱码，PDF p. 75 版权标注 `Bettman` 疑为 *Bettmann* 漏字）。

布鲁克斯以 IBM System/360 硬件设计项目中打磨出来的一整套“传递设计意图”的工程技术为蓝本（并指出其同样适用于软件项目），逐节拆解了 7 种互补手段，构成完整的传达链条：
1. **书面规范——手册（Written Specifications—the Manual）**[PDF pp. 76–77 / 书 pp. 62–63]：定义手册作为“外部规范”的边界、量化发布周期、文风要求、执笔人数上限（1–2 人）以及明确写清“不规定什么”的标准。
2. **形式化定义（Formal Definitions）**[PDF pp. 77–80 / 书 pp. 63–66]：比较自然语言散文与形式化记法的优劣，提出“单一标准、另一方为派生”的双表原则，介绍 BNF、PL/I 抽象语法、APL、Bell-Newell 记法，并深度剖析“用实现或模拟器充当形式化定义”的利弊与灾难性副作用。
3. **直接包含（Direct Incorporation）**[PDF p. 80 / 书 p. 66]：面向软件系统的编译器级手段，利用宏或 `% INCLUDE` 在编译期强制共享接口与共享存储声明，配合符号名实现低成本演进。
4. **会议与“最高法院”（Conferences and Courts）**[PDF pp. 80–82 / 书 pp. 66–68]：建立“每周半天架构例会 + 年度（建议每半年）两周‘最高法院’终审会”的两级决策与申诉机制，兼顾推进效率与共识凝聚。
5. **多套实现（Multiple Implementations）**[PDF p. 82 / 书 p. 68]：解释 System/360 架构师为何能获得与实现者平起平坐的政治筹码——同时建造多台兼容机器让“严格守规范”比“改手册迁就机器”更划算，并推广到编程语言定义中。
6. **电话日志（The Telephone Log）**[PDF pp. 82–83 / 书 pp. 68–69]：鼓励遇到歧义的实现者打电话问架构师而非自己瞎猜，同时把架构师的口头答复记录成册、每周汇总分发给所有人。
7. **产品测试（Product Test）**[PDF p. 83 / 书 p. 69]：将独立产品测试组织定位为项目经理“最好的朋友、日常的对手”以及“代理顾客（surrogate customer）”，从设计初期同步介入，专查哪些设计意图没有真正传达下去（PDF p. 84 为空白页）。

### 2. 核心观点、原则与原话要点（附页码）
- **仅靠发号施令无法落地**：引用杜鲁门名言 *"He'll sit here and he'll say, 'Do this! Do that!' And nothing will happen."*（他会坐在这儿说“做这个！做那个！”，结果什么也没发生），说明架构决策必须靠一整套制度与技术手段传递下去 [PDF p. 75 / 书 p. 61]。
- **手册是必要条件，但非充分条件**：*"The manual, or written specification, is a necessary tool, though not a sufficient one."* 手册是产品的外部规范（external specification），描述并规定用户所见的一切细节，是架构师最核心的产出 [PDF p. 76 / 书 p. 62]。
- **变更必须量化、按期发布**：*"For the sake of implementers it is important that the changes be quantized—that there be dated versions appearing on a schedule."*（为了实现者着想，规范变更必须分批量化，按排期发布带日期的版本）[PDF p. 76 / 书 p. 62]。
- **只管用户所见，绝不越界干涉内部实现**：*"The manual must not only describe everything the user does see, including all interfaces; it must also refrain from describing what the user does not see."* 实现者的内部设计自由不应受限；架构师必须随时能给出某特性的可行实现方案，但绝不能强行指定实现方式（*"prepared to show an implementation ... must not attempt to dictate the implementation"*）[PDF p. 76 / 书 p. 62]。
- **精确高于生动**：手册必须精确、完整、详尽；由于用户常只查单条定义，每条定义都得重申关键要素且彼此一致，哪怕因此读起来枯燥（*"precision is more important than liveliness"*）[PDF p. 76 / 书 p. 62]。
- **思想可出自十人，执笔只能一两人**：*"The ideas are those of about ten men, but the casting of those decisions into prose specifications must be done by only one or two, if the consistency of prose and product is to be maintained."* 撰写规范时会涌现海量不值得全员辩论的“微决策（mini-decisions）”，唯有少数执笔人才能保证这些微决策通篇一致 [PDF pp. 76–77 / 书 pp. 62–63]。
- **“不规定什么”与“规定什么”同等重要**：*"they must define what is not prescribed as carefully as what is."* 手册作者必须把架构刻意保持沉默、允许不同实现出现差异的外部边界定义得和强制要求一样清楚 [PDF p. 77 / 书 p. 63]。
- **形式化定义精确完整但难懂，散文难精确但能讲清“为什么”**：形式化记法能让缺口迅速暴露并被补齐，却缺乏可理解性；自然语言散文能分层次展示结构原则、举例子、标例外、强对比，最重要的是能解释**为什么（why）**。因此未来规范应同时包含形式化定义与散文定义 [PDF pp. 77–78 / 书 pp. 63–64]。
- **“航海天文钟”法则（单一标准原则）**：*"Never go to sea with two chronometers; take one or three."*（绝不要只带两个天文钟出海；要么带一个，要么带三个。）散文与形式化定义并存时，必须明确其中之一是**唯一标准（standard）**，另一方清楚标注为**派生描述（derivative description）** [PDF p. 78 / 书 p. 64]。
- **形式化语义常会“过度规定”架构**：语法可以不依赖实现来描述，但语义通常只能通过给出一个执行该操作的程序来定义，而程序本身就是一种实现，因而会**过度规定架构（over-prescribes the architecture）**，必须明确声明该定义仅约束外部行为，并指明外部边界 [PDF p. 78 / 书 p. 64]。
- **以“现成实现或模拟器”作定义的利与三大隐患**：
  - 利：通过实验即可无歧义裁定一切问题（*"Ask the machine!"*），无需争论、回答迅速、按定义永远正确 [PDF pp. 78–79 / 书 pp. 64–65]。
  - 隐患 1（过度规定与非法副作用固化）：非法语法总会产出某种结果；在未严格拦截（unpoliced）的系统里，各种副作用会被程序员当作特性广泛利用，迫使后续兼容实现连同“怎么做”一起照搬 [PDF p. 79 / 书 p. 65]。
  - 隐患 2（未加思考的拙劣事实标准与性能锁死）：面对尖锐问题时，实现给出的往往是未经深思的意外结果，形成拙劣（inelegant）的事实定义，在其他实现中复刻既慢又贵 [PDF p. 79 / 书 p. 65]。
  - 隐患 3（标准归属混淆与冻结难题）：极易混淆究竟散文还是模拟器才是标准，且在实现充当标准期间不能轻易修改它 [PDF pp. 79–80 / 书 pp. 65–66]。
- **编译期直接包含 + 符号引用可自动执行接口语法**：架构师直接写出参数或共享存储声明，要求实现方在编译期包含它；若全以符号名引用，新增或插入变量只需重编译而无需改动调用方代码 [PDF p. 80 / 书 p. 66]。
- **例会高效运转的五大根源**：固定班底免去反复同步；成员精干且**无“顾问”角色**（人人都握有做约束性承诺的实权）；跳出显而易见的框框寻找解法；书面提案聚焦注意力并避免委员会拼凑出的自相矛盾；把最终裁决权明确授予首席架构师以避免妥协与拖延 [PDF p. 81 / 书 p. 67]。
- **冲突时单实现项目总是手册败给机器，多实现才能赋予规范强制力**：*"When the confrontation follows, the manual usually loses, for it can be changed far more quickly and cheaply than the machine."* 唯有同时构建多套兼容实现时，修改跑偏机器的代价才会小于修改所有忠实遵照手册的机器，从而让规范真正立得住 [PDF p. 82 / 书 p. 68]。
- **宁可打电话问，绝不靠猜推进；答复必须全员广播**：*"encourage the puzzled implementer to telephone the responsible architect and ask his question, rather than to guess and proceed."* 架构师对单个提问者的答复属于权威架构裁定（*ex cathedra* architectural pronouncements），必须让所有人知晓 [PDF pp. 82–83 / 书 pp. 68–69]。
- **独立产品测试是“代理顾客”，必须与设计同步尽早介入**：*"The project manager's best friend is his daily adversary, the independent product-testing organization."* / *"In the merciless light of real use, every flaw will show."*（在真实使用的无情光照下，每个缺陷都将暴露。）测试组是专门找茬的“代理顾客”，负责查出设计意图在哪儿没传达到，因此必须早早介入并与设计并行运转 [PDF p. 83 / 书 p. 69]。

### 3. 书里给的具体做法、步骤与案例
- **System/360《操作原理》手册（*Principles of Operation*）**：
  - 约 10 名架构师共同构思，但仅由 **Gerry Blaauw** 与 **Andris Padegs** 两支笔执笔撰写，确保了例如每条指令执行后**条件码（Condition Code）如何置位**这类大量“微决策”通篇一致 [PDF pp. 76–77 / 书 pp. 62–63]。
  - **Blaauw 的兼容性附录（Blaauw's Appendix）**：布鲁克斯盛赞其为平生所见最出色的手册文字——精确界定了兼容性目标，并逐项列举架构刻意保持沉默的外部表现区域（不同型号间、同型号不同机器间、甚至同一台机器做工程变更后可能产生差异之处）[PDF p. 77 / 书 p. 63]。
- **标准与派生搭配的历史案例**：
  - **Algol 68**：形式化定义是标准，散文是描述性说明 [PDF p. 78 / 书 p. 64]。
  - **PL/I**：散文是标准，形式化描述（使用新的抽象语法概念）是派生 [PDF p. 78 / 书 p. 64]。
  - **System/360**：散文是标准，另有派生的形式化描述 [PDF p. 78 / 书 p. 64]。
  - 提及的形式化工具案例：BNF（语言定义）、Iverson 的 **APL**（用于描述 IBM 7090 与 System/360）、**Bell 与 Newell** 的配置与机器架构记法（用于 DEC PDP-8、IBM 7090、System/360）[PDF p. 78 / 书 p. 64]（注：本页若干文献注脚上标在 OCR 中识别为 `^`、`®`、`''`）。
- **“实现即定义”的反面教训案例**：
  - **在 System/360 上仿真 IBM 1401**：由于 1401 未严格拦截非法操作，结果挖出 **30 种不同的“奇葩行为（curios）”**——本属非法操作的副作用被程序员广泛使用，被迫纳入事实规范，连同内部实现方式一起锁死 [PDF p. 79 / 书 p. 65]。
  - **乘法器寄存器残留垃圾（trash in the multiplicand register）**：某些机器乘法运算后在被乘数寄存器留下垃圾数据，该垃圾的确切内容成了事实规范的一部分，为了复刻这堆垃圾，反而无法采用更快的乘法算法 [PDF p. 79 / 书 p. 65]。
- **Direct Incorporation 具体做法**：架构师设计共享存储或传入参数的声明文件，强制各实现模块在编译时用宏或 PL/I 的 `% INCLUDE` 引入，并且全部通过符号名引用字段，使新增/插入字段时调用方仅需重编译 [PDF p. 80 / 书 p. 66]。
- **System/360 两级会议具体流程**：
  - **每周半天架构例会**：首席系统架构师主持，全体架构师 + 软硬件实现者官方代表 + 市场规划人员出席；提案会前书面分发；新问题先发散创造多种方案，再交架构师细化为精确措辞的手册变更提案；细化提案经利弊审议后，有共识则通过，无共识则由首席架构师拍板；会议纪要迅速广泛分发；极度不满者可即时向项目经理申诉（极少发生）[PDF pp. 80–81 / 书 pp. 66–67]。
  - **年度（布鲁克斯称重来一次会改为每半年）“最高法院”终审会（"fall festivals"）**：在手册重大冻结日期前召开，通常持续 2 周；由 System/360 项目经理主持，架构组、实现与程序员代表、编程/市场/实现各线经理共同参会；议程通常包含约 **200 项**多为次要的积压申诉与遗留议题，全部张贴在房间四周图表上；各方陈述后当场裁决；借助计算机文本编辑系统与精干幕僚，每天早上每位参会者座位上都会放好已融入昨日全部裁决的最新版手册，既解决争议又促成全员理解与接受 [PDF pp. 81–82 / 书 pp. 67–68]。
- **多套实现落地建议**：在定义一门新的编程语言时，鉴于迟早要造多个解释器或编译器，不如一开始就**至少并行做两套实现**，可使语言定义更干净、纪律更严明 [PDF p. 82 / 书 p. 68]。
- **电话日志操作流程**：每位架构师记录接到的每个提问和答复；每周把几位架构师的日志拼接、复制并分发给所有用户与实现者，虽非正式但快捷全面 [PDF pp. 82–83 / 书 pp. 68–69]。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  1. **用“一只天文钟”终结多份规矩互抄打架**：当前仓库同时存在 `docs/统一底层设计/`（35 卷 5.4 万行）、`docs/审查/现行有效裁定.json`（126 条）、`CLAUDE.md`、`docs/派活卡头规矩.md` 以及 `server-plugin/`、`world/` 的实际代码与数据，等于带着七八只走时不齐的天文钟出海。应明确唯一真相源（例如外部玩法与规则语义以现行可运行引擎 + `world/` 数据契约为准，文字文档降格为极薄的派生说明，删除互抄与过期章节；具体以哪一份为权威标准需提请**「产品拍板」**）。
  2. **外部契约与实现自由划清边界，并显式写清“不规定什么”**：35 卷先期设计把太多内部写法写死，却没把玩家真正看到的外部交互跑通（`world/actions/core.json` 一度仅 2 个动作）。修剪设计文档时，应只保留对外边界与核心不变式（如 `server-plugin/index.mjs` 的 `init/act/saveSlot/loadSlot` 契约、双分录账本守恒、`saveDigest` 逐字节确定性），放手删除对 `rules/` 内部实现的过度规定，并学 Blaauw 附录明确标出当前刻意不约束的区域。
  3. **警惕“1401 curios”式的缺陷固化与假绿断言**：本项目曾出现“按 bug 误差反算断言”的假绿，以及近 35 次合并有 17 次被迫改旧验收测试——这就是把未经深思的实现副作用当成了事实标准。必须清理锁死内部实现细节或迁就旧 bug 的脆弱测试，回到真实规则与游玩体验。
  4. **用真实游玩充当“代理顾客”**：布鲁克斯指出“在真实使用的无情光照下，一切缺陷都会暴露”。`feat/s2-n1` 里 754 人 10.5s/天卡顿且第 6 天全城渴死，恰恰是 700+ 单测没测出来、一跑真实世界就立刻暴露的典型缺陷。应以真实游玩验收（例如打通并扩展 `tests/e2e/vertical-slice-smoke.test.mjs` 或直接在 `tools/host/serve.mjs` + `client/` 跑真实多日流程）作为判断标准，而不是靠脱离游玩的静态脚本自嗨。
- **可复用**：
  1. **Direct Incorporation（编译/加载期共享唯一声明）**：直接以 `world/ontology/dimensions/*.json`、`server-plugin/kernel/dimensions.mjs`、`named-structs.mjs`、`rx.mjs` 作为跨模块与世界数据的单一声明源，让 `rules/` 与 `world/` 通过符号/schema 直接复用，而非在多处文档和规则里手抄字段名（这也是从原语层堵住“60+ 种食饮缺 `material`”这类漏配的正道，严守不准硬编码红线）。
  2. **少数“执笔人”维护极简核心契约 + 量化变更**：多模型、多会话各自改规范必然导致微决策分裂；由单一统筹口收拢并按里程碑批量更新极薄的核心契约（删除而非堆砌文档），能减少并行 worktree 间的假设错配。
  3. **“宁问勿猜”的轻量化协作习惯**：写码子会话（如 Sonnet/DeepSeek）遇到契约缺口或冲突时，应立刻在现有派活回报中暴露歧义并修正唯一契约，绝不允许靠脑补写特例分支或硬编码糊弄过关。
- **不适用/需警惕及理由**：
  1. **绝不增设“独立产品测试组织 / 独立审计层”**：书里为百人团队推荐独立测试组织充当“日常对手”，但在《无限原野》中 `tools/accept/` 已膨胀至 5.9 万行（是 1.4 万行游戏本体的 4 倍多），且亮圳 2026-11-29 已立硬规矩**只许删和修，不新增门禁或审查层**，更不得干扰正在跑的 `SLIM-1B`。这里只能做减法，绝不能借本章名义新建任何测试部门、门禁或审卡层。
  2. **不照搬每周半天全体架构会、半年两周“最高法院”和独立成册的电话日志**：那是 10 名架构师对 1000 名工程师的沟通制度；在本项目里引入重型会议、申诉流程和文书刊物，只会继续推高“近 200 笔提交 67% 未碰游戏代码”的空转率。
  3. **不搞“多套并行实现（Multiple Implementations）”**：本项目当下最紧迫的是让唯一一套规则引擎跑通好玩、不渴死、不卡顿的首片垂直切片，绝无必要也不应为了规范洁癖去并行写第二套引擎。

---

## Chapter 7: Why Did the Tower of Babel Fail?（巴别塔为何失败？PDF pp. 85–98 / 书 pp. 73–83）

### 1. 本章具体在讲什么
本章借用《圣经·创世记》第 11 章第 1–8 节“巴别塔”的故事（配老彼得·勃鲁盖尔 1563 年名画《巴别塔》*Turmbau zu Babel*，[PDF pp. 85–87 / 书 p. 73]，注：PDF p. 86 为插图背面空白 OCR，PDF p. 87 `GENESIS lJ:l-8` 为 `11:1-8` 的 OCR 误识），对人类历史上第一桩大型工程惨案做了一次纯粹的“管理审计”，并由此切入大型软件项目的两大命门：**沟通（communication）**与由沟通派生出的**组织（organization）**。

全章按四个清晰层次展开：
1. **巴别塔项目的管理审计（A Management Audit of the Babel Project）**[PDF p. 88 / 书 p. 74]：逐条核对成功工程的五大前提（清晰目标、充足人力、丰富材料、充裕时间、成熟技术），证明巴别塔全都不缺，真正致命的是丧失语言沟通后协作瓦解、内斗猜忌、最终各奔东西。
2. **大型编程项目中的沟通（Communication in the Large Programming Project）**[PDF pp. 88–89 / 书 pp. 74–75]：剖析“左手不知右手在干什么”如何引发工期灾难、功能错配与系统缺陷，给出非正式沟通、定期技术简报会、正式项目工作簿三种并行的沟通通道。
3. **项目工作簿（The Project Workbook）**[PDF pp. 89–92 / 书 pp. 75–78]：系统阐述项目工作簿的本质（What）、为何必须从一开始就设计文档结构（Why）、随团队规模非线性恶化的维护机制（Mechanics）——完整复盘 OS/360 从纸质活页簿暴涨到 5 英尺厚、被迫转用微缩胶片（microfiche），再到 1975 年以联机直访文件与终端取代的演进路线；并在节末正面回应大卫·帕纳斯（D. L. Parnas）关于“信息隐藏”的激进替代方案。
4. **大型编程项目的组织（Organization in the Large Programming Project）**[PDF pp. 92–97 / 书 pp. 78–83]：从通信接口的二次方/指数级爆炸出发，阐明组织通过分工和专业化削减沟通成本的本质；指出树状权责结构与网状沟通结构之间的张力；列出有效子树的 6 项基本要素；重点拆解**制片人（producer）**与**技术总监/架构师（technical director or architect）**两大角色的职责差异及三种可行搭档关系（含海因莱因科幻小说《卖月亮的人》大段精彩节选）[PDF p. 98 为空白页]。

### 2. 核心观点、原则与原话要点（附页码）
- **巴别塔不缺人、材、时、技，败于沟通与组织**：巴别塔具备清晰（尽管天真地不可能）的使命、充沛人力、美索不达米亚丰富的黏土与沥青、无时间限制、成熟稳定的锥形/金字塔砌石技术，远在撞上技术天花板之前就失败了——缺的正是**沟通，以及由沟通而来的组织（communication, and its consequent, organization）**。沟通中断导致协作停摆，继而滋生争执、恶感与群体嫉妒，最终各部族宁愿孤立也不愿继续争吵 [PDF p. 88 / 书 p. 74]。
- **大型软件翻车源于“左手不知右手在干什么”**：*"Schedule disaster, functional misfits, and system bugs all arise because the left hand doesn't know what the right hand is doing."* 各团队在推进中会悄然改变自身程序的功能、体积、速度，以及对可用输入和输出用途的显性或隐性假设 [PDF p. 88 / 书 p. 74]。
- **性能变化本身就是重大规范变更**：当某核心组件（如程序覆盖函数）降速时，这种速度变化本身就构成重大规范变更（*"This change in speed itself becomes a major specification change"*），必须广而告之并从全系统视角权衡 [PDF p. 89 / 书 p. 75]。
- **尽可能多渠道沟通**：非正式电话与清晰的跨组依赖定义、定期轮流做技术简报的项目会（可熏出数百个微小误解 *"Hundreds of minor misunderstandings get smoked out this way"*），以及从第一天启动的正式项目工作簿 [PDF p. 89 / 书 p. 75]。
- **项目工作簿不是另写一份文档，而是给必写文档加上结构**：*"The project workbook is not so much a separate document as it is a structure imposed on the documents that the project will be producing anyway."* 涵括目标、外部规范、接口规范、技术标准、内部规范与行政备忘录 [PDF p. 89 / 书 p. 75]。
- **“技术散文几乎永生”**：*"Technical prose is almost immortal."* / *"For the technical writer, the paste-pot is as mighty as the pen."*（对技术写作者而言，浆糊罐和笔杆一样威力巨大。）未来面向客户的正式手册不仅继承最早备忘录里的想法，往往连整句整段都直接沿用，因此必须在项目早期就精心设计文档结构，塑造后续写作 [PDF pp. 89–90 / 书 pp. 75–76]。
- **工作簿用于分发而非封锁信息**：*"The problem is not to restrict information, but to ensure that relevant information gets to all the people who need it."* 做法是先给所有备忘录编号，进而建立**树状结构（tree-structure）**以按子树维护分发清单 [PDF p. 90 / 书 p. 76]（注：OCR 将 `lists` 误识为 `hsts`）。
- **变更消费的两大需求必须分别满足**：读者拿到更新页时问的是 *"What has been changed?"*（改了什么？），日后查阅时问的是 *"What is the definition today?"*（今天生效的定义是什么？）。后者靠持续维护的现行文档满足；前者靠页边**变更竖线（vertical bar in the margin）**加上单独撰写的简短**变更摘要（change summary）**说明改动与意义 [PDF p. 91 / 书 p. 77]（注：书页码 77 在 OCR 中误识为 `11`）。
- **文档互动性影响吸收效果**：微缩胶片虽极大缩减体积与插页工时，但若不配纸质变更摘要，反而让维护“太容易”以致没人真正阅读变更；且微缩胶片无法直接画线、标注与批注——*与读者产生互动的文档对作者更有效、对读者更有用* [PDF pp. 91–92 / 书 pp. 77–78]。
- **1975 版对 Parnas“信息隐藏”的审慎态度**：D. L. Parnas（卡内基梅隆大学）提出更激进的方案——把程序员与其他部分的构造细节隔离开来，但这以“所有接口都被完整且精确地定义”为前提。布鲁克斯评价道：*"While that is definitely sound design, dependence upon its perfect accomplishment is a recipe for disaster. A good information system both exposes interface errors and stimulates their correction."*（尽管这无疑是优良设计，但指望它能完美达成却是通往灾难的配方；良好的信息系统既能暴露接口错误，又能促使人们纠正它们。）[PDF p. 92 / 书 p. 78]
- **沟通复杂度与组织的本质**：$n$ 名工作者之间存在 $(n^2 - n)/2$ 条两两通信接口，以及潜在近 $2^n$ 个可能需要协调的子群组（注：PDF p. 92 OCR 将 $n^2-n$ 误识为 `n^-n`，将 $2^n$ 误识为 `2"`）。组织的目的是通过**劳动分工（division of labor）**与**职能专业化（specialization of function）**从根本上削减必需的沟通与协调量 [PDF pp. 92–93 / 书 pp. 78–79]。
- **权责是树，沟通是网**："一人不能侍二主（no man can serve two masters）"决定了权责体系必须是树状的；但沟通结构本是一个**网络（network）**，树只是对网络勉强凑合的近似，因此才衍生出幕僚组、特别工作组、委员会与矩阵组织 [PDF p. 93 / 书 p. 79]。
- **任何有效子树的六大要素**：(1) 使命（mission）、(2) 制片人（producer）、(3) 技术总监或架构师（technical director or architect）、(4) 进度表（schedule）、(5) 分工（division of labor）、(6) 各部分间的接口定义（interface definitions among the parts）[PDF p. 93 / 书 p. 79]。
- **技术总监是“系统复杂度的上限”**：技术总监构思整体设计、划分部件、规定外部表现、勾勒内部结构、赋予统一性与概念完整性，从而*充当系统复杂度的上限（serves as a limit on system complexity）*，用漫画家 Al Capp 的妙语形容就是 **"inside-man at the skunk works"**（臭鼬工厂里的核心内线）；其沟通主要在团队内部，工作几乎纯技术。制片人则负责组队、分工、定排期、持续争取资源、对外（向上和横向）沟通、设定内部汇报模式并调度资源以保进度 [PDF pp. 93–94 / 书 pp. 79–80]。
- **因人设事，而非削足适履**：*"Organizations must be designed around the people available; not people fitted into pure-theory organizations."*（组织必须围绕现有的人才来设计，而不是把人硬塞进纯理论组织架构里。）[PDF p. 94 / 书 p. 80]
- **“思想者罕见，实干者更罕见，思行合一者最罕见”**：*"Thinkers are rare; doers are rarer; and thinker-doers are rarest."*（注：前一句 `strongs` 为 `strong` 的 OCR 错字）这解释了为何制片人与技术总监一人兼任在大项目上几乎行不通——不仅通才稀缺，而且在大项目里两项职务各自都已是超负荷全职工作，技术总监尤其无法把职责分包出去而不毁掉概念完整性 [PDF p. 94 / 书 p. 80]。
- **项目经理做得最差的事，是用好不善管理的技术天才**：*"The job done least well by project managers is to utilize the technical genius who is not strong on management talent."* 制片人当老板、技术总监做右臂时，必须公开确立并极高比例地力挺总监的技术裁决权，同时在基本技术理念上一致、重大议题私下先谈透，甚至善用办公室大小、地毯、家具、抄送清单等地位象征来宣示总监的决策权威 [PDF pp. 94–95 / 书 pp. 80–81]。

### 3. 书里给的具体做法、步骤与案例
- **“假设漂移”工程案例**：某实现者负责**程序覆盖函数（program-overlaying function）**，遇到困难后根据应用程序很少调用该函数的统计数据降低了它的运行速度；与此同时，隔壁同事正在设计**监控程序（supervisor）**的核心部分，偏偏极度依赖该覆盖函数的速度。两者缺乏沟通，导致局部优化酿成系统级事故 [PDF p. 89 / 书 p. 75]。
- **文档机制随规模演进的阶梯**：10 人团队只需给文档顺序编号；100 人团队用几组线性编号序列通常够用；1000 人跨地域团队则必须上结构化项目工作簿 [PDF p. 90 / 书 p. 76]。
- **OS/360 项目工作簿实战与微缩胶片转型**：
  - 由曾在 1410–7010 操作系统见识过工作簿威力的 **O. S. Locken** 力主引入；决定让每位程序员在自己办公室拥有一整套完整副本 [PDF p. 90 / 书 p. 76]。
  - 初期采用活页本 + 计算机文本编辑系统直出胶印母版，更新周转不到 1 天，配合页边变更竖线与独立变更摘要 [PDF pp. 90–91 / 书 pp. 76–77]。
  - 开工不到 6 个月遭遇规模危机：单本工作簿厚达 **5 英尺**！曼哈顿时代生活大厦（Time-Life Building）里 100 名程序员的副本叠起来能超过大楼本身；每日变更平均厚达 **2 英寸（约 150 页）**，光往活页里插页就耗掉大量工作时间 [PDF p. 91 / 书 p. 77]。
  - 改用**微缩胶片（microfiche）**：即便算上给每间办公室配阅读器的开销，仍省下 **100 万美元**；工作簿体积从 **3 立方英尺**缩至 **1/6 立方英尺**；每次按 100 页整块替换，插页工作量直降百倍 [PDF p. 91 / 书 p. 77]。
- **1975 年“今天怎么做”的推荐方案与案例**：将带变更竖线和修订日期的工作簿存入**联机直接访问文件（direct-access file）**，程序员在显示终端查阅（打字机终端太慢）；每日变更摘要按 **LIFO（后进先出）** 存在固定入口，漏看一天次日多读一点即可，读摘要时可随时跳转查正文。引用实例：**D. C. Engelbart（道格拉斯·恩格尔巴特）** 及其斯坦福研究所（SRI）团队为 **ARPA 网络（ARPANET）** 构建并维护的在线文档系统 [PDF p. 92 / 书 p. 78]。
- **制片人与技术总监的三种关系模式与适用场景**：
  1. **同一人兼任**：仅适用于 **3–6 人**极小团队 [PDF p. 94 / 书 p. 80]。
  2. **制片人为老板，技术总监为右臂**：需制片人高比例背书、私下对齐理念并用地位象征赋权；布鲁克斯认为此模式更适合**超大型项目中较大的子树** [PDF pp. 94–95, 97 / 书 pp. 80–81, 83]。
  3. **技术总监为老板，制片人为右臂**：大段摘引 **Robert Heinlein《卖月亮的人》（*The Man Who Sold the Moon*）** 中 Harriman 为总工程师 Bob Coster 减负的经典桥段——把被卡车合同、电话等杂务折磨得焦头烂额的 Coster 搬进断掉电话、放好沙发与绘图仪的安静办公室，配给总管 Jock Berkeley 做“除造登月飞船以外一切事务的大总管（Lord High Everything Else）”，还在 Coster 桌上装了一个直连 Berkeley 密封录音机的开关，让 Coster 既能直接绕开行政指挥技术，又能随手录下决定保证 Berkeley 同步知情（注：PDF pp. 95–97 摘录有多处轻度 OCR 错字，如 `Til`=`I'll`、`hack`=`back`、`TTiat's`=`That's`、`A/foon`=`Moon`、`Ell`=`I'll`、`Em`=`I'm`、`Ehe`=`The`、`hvin`=`twin`）。布鲁克斯判断此模式最适合**小型团队**（如第 3 章的“外科手术团队”）[PDF pp. 95–97 / 书 pp. 81–83]。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  1. **警惕“覆盖函数 vs 监控程序”式的隐性假设漂移**：书里两拨人各自改变速度假设酿成灾难，正精准映射了《无限原野》`feat/s2-n1` 的真实事故——`body/`、`gen/`、食饮数据（60+ 种缺 `material`）与 `sim/sim-tiers.mjs`（未接入）各自闷头演进，结果 754 人推进一天耗 10.5 秒且第 6 天全城渴死。凡涉及世界模拟性能与核心数据字段的变更，都属于系统级规范变更，必须端到端联调闭环，不能靠单模块假设各自为战。
  2. **警惕“技术散文永生”带来的设计债累积**：`docs/统一底层设计/` 35 卷 5.4 万行就是早期未跑通游玩前的大量构想被“浆糊罐”不断粘成了庞大遗产。既然技术文字极具惯性，越早删掉被现实证伪或冗余的旧设计卷，后续 AI 会话越不容易把过期假设复制进新代码。
  3. **辩证吸收 1975 版对 Parnas 信息隐藏的忠告**：不能在接口尚未经真实游玩验证前，就幻想靠 35 卷纸面规范把 64 个 `rules/` 模块完全隔离并行开发；缺乏跨模块真实联调的“完美隔离”只会掩盖 0 生产调用孤岛和 `E-ACT-WRITER-NOT-READY` 桩。把关键玩法链路串通暴露错误，远胜闭门打磨孤立接口。
  4. **围绕实际协作形态设分工，破除脱实的“纸面角色”**：主会话曾被“一刀切禁止碰代码”导致架构设计与一线实现脱节，恰恰违背了“围绕现有的人/能力设计组织，而非硬套纯理论组织”的原则。承担“技术总监”职能的统筹者必须保留代码触感、亲手做减法与修通关键链路，守住系统复杂度上限。
- **可复用**：
  1. **直接把 Git 仓库当作现成的“联机直访工作簿”**：Git 本身就天然具备布鲁克斯 1975 年畅想的一切机制——当前代码/`world/`/精简文档回答“今天定义是什么”，`git log`（天然 LIFO）和 `git diff`（天然变更竖线）回答“最近改了什么”。把权威信息收拢回代码、数据与极少数精简文档，能直接缓解多会话 AI 换班丢上下文的问题。
  2. **明确“技术总监作为复杂度上限”的定位**：把“限制复杂度、清理冗余抽象与 0 调用模块”作为日常核心职责，而不是不断往 `rules/` 和 `tools/` 里叠加新层（如涉及协作分工与审批口径调整，须提请**「产品拍板」**）。
- **不适用/需警惕及理由**：
  1. **绝不另建“项目工作簿”系统、备忘录编号树或每日变更简报发行物**：OS/360 是跨地域 1000 人大军，5 英尺活页转微缩胶片是百人以上规模的产物；本项目若再搭一套文档编目或每日摘要流程，直接撞上亮圳**只许删和修，不新增门禁或审查层**的红线，只会继续制造非游戏提交。
  2. **不照搬复杂树状/矩阵组织与多组平行拆分**：多 worktree 高并发派卡给多个割裂的 AI 会话，反而会人为放大 $(n^2-n)/2$ 级别的沟通错配与合并冲突（近 35 次合并 17 次砸坏旧验收测试就是明证）；现阶段收敛并行度、聚焦单条可玩垂直切片更有效。
  3. **不可借 1975 版质疑 Parnas 之名破坏 L0 内核红线**：暴露接口错误靠的是端到端跑通游玩，绝不是把领域逻辑塞进 `server-plugin/kernel/`（≤15 文件、无领域语义的硬边界必须严守）。

---

## Chapter 8: Calling the Shot（胸有成竹 / 精准估算，PDF pp. 99–108 / 书 pp. 87–94）

### 1. 本章具体在讲什么
本章标题取自 1932 年棒球传奇贝比·鲁斯（Babe Ruth）在世界大赛击出本垒打前用手指向看台预告落点的典故（配 Douglas Crockwell 插图 *"Ruth calls his shot"*，章首两句谚语分别出自 Publilius “实践是最好的导师”与《穷理查年鉴》“经验是昂贵的老师，但愚者除此无从学起”[PDF pp. 99–101 / 书 p. 87]，注：PDF p. 100 插图页为 OCR 乱码）。

全章直面软件工程最棘手的问题：**一项系统编程工作到底要花多长时间、多少工作量？到底该如何估算？**[PDF p. 102 / 书 p. 88]

布鲁克斯没有拍脑袋发明公式，而是先破除两种最致命的估算谬误，再依次摆出 6 组来自学术界与工业界的真实实证数据，一步步勾勒出决定软件生产率的真实规律：
1. **估算的两大禁忌与规模非线性规律（引言 + Fig. 8.1）**[PDF pp. 102–103 / 书 pp. 88–89]：批驳“只估编码再按比例乘”以及“把小型孤立程序数据线性外推到系统产品”的做法；引用 Sackman-Erikson-Grant 与 SDC（Nanus-Farr、Weinwurm）的研究，指出工作量随规模呈 **1.5 次方**增长。
2. **Portman 的数据（Portman's Data）**[PDF pp. 103–104 / 书 pp. 89–90]：揭示 ICL 经验丰富的团队即便细致使用 PERT 图仍普遍超期一倍的真相——每周实际用于编程调试的有效时间只有 **50%**。
3. **Aron 的数据（Aron's Data）**[PDF p. 104 / 书 p. 90]：IBM 九大系统实证，证明程序员与系统部件间的**交互密度**会让生产率相差近 7 倍（10,000 vs 5,000 vs 1,500 指令/人年）。
4. **Harr 的数据（Harr's Data，含 Figs. 8.2–8.4）**[PDF pp. 104–106 / 书 pp. 90–92]：贝尔实验室 No. 1 ESS 电子交换系统四项工程详表，展示控制程序（~600 字/人年）与语言翻译器（~2200 字/人年）的巨大分野，并提出发人深省的因果拷问。
5. **OS/360 的数据（OS/360 Data）**[PDF p. 107 / 书 p. 93]：印证 Harr 的分类数据（控制程序 600–800 vs 翻译器 2000–3000 调试指令/人年），并给出布鲁克斯著名的任务复杂度“3 倍再 3 倍”经验法则。
6. **Corbató 的数据（Corbató's Data）**[PDF pp. 107–108 / 书 pp. 93–94]：MIT Project MAC 用高级语言 PL/I 开发 MULTICS 系统的生产率数据（1,200 行调试后 PL/I 语句/人年），引出“按基本语句数衡量生产率恒定”与“合适的高级语言最高可带来 5 倍提效”两大重磅结论。

### 2. 核心观点、原则与原话要点（附页码）
- **禁忌一：绝不能只估算编码耗时再套比例系数推算全项目**：*"one does not estimate the entire task by estimating the coding portion only and then applying the ratios."* 编码只占全项目的约 1/6，一旦编码估算或比例有偏差，放大后就会得出荒谬结果 [PDF p. 102 / 书 p. 88]。
- **禁忌二：绝不能把小型孤立程序的数据线性外推到系统产品**：*"data for building isolated small programs are not applicable to programming systems products."* / *"Extrapolation of times for the hundred-yard dash shows that a man can run a mile in under three minutes."*（把百码短跑成绩线性外推，能算出人类三分钟内跑完一英里！）孤立小程序漏掉了规划、文档、测试、系统集成与培训 [PDF p. 102 / 书 p. 88]。
- **即便单兵作战，工作量也随程序规模呈幂次飙升**：哪怕完全没有人际沟通，只剩“一个人和自己的记忆打交道”（*"no communication is involved except that of a man with his memories"*），工作量依然随规模呈幂律增长；SDC 研究给出约 **1.5 次方**公式：$\text{effort} = (\text{constant}) \times (\text{number of instructions})^{1.5}$ [PDF p. 102 / 书 p. 88]（注：OCR 将指数 `1.5` 误识为 `^^`）。
- **“有效技术工时腰斩”导致精心估算也翻倍超期**：Portman 的团队把项目细拆到几百个 PERT 子任务依然普遍超时约一倍（实际耗时是估算两倍），根源在于高估了每人年的实际技术工时——实际每周只有 **50%** 用于真正的编程与调试，另一半消耗在机器宕机、高优先级短平快杂活、会议、文书、公司事务、病假与私事上。布鲁克斯以自身经验完全认同这一结论 [PDF pp. 103–104 / 书 pp. 89–90]。
- **交互密度决定大型系统生产率的数量级**：Aron 对 9 个大型系统（>25 名程序员、>30,000 可交付指令）的分类表明，随着程序员与系统部件间交互增多，仅计设计与编程的生产率就从 **10,000** 骤降至 **5,000** 再跌到 **1,500** 指令/人年（再除以 2 计入系统测试后，与 Harr 数据高度吻合）[PDF p. 104 / 书 p. 90]（注：PDF p. 104、105 OCR 将 `Harr's` 误识为 `Hair's`，PDF p. 107 误识为 `Harris`）。
- **团队规模、模块数与复杂度之间的因果迷思**：面对 No. 1 ESS 四个规模相近但人数与生产率悬殊的项目，布鲁克斯敏锐追问：*"Which is cause and which is effect? Did the control programs require more people because they were more complicated? Or did they require more modules and more man-months because they were assigned more people?"*（究竟孰因孰果？是控制程序更复杂才需要更多人，还是因为塞了更多人，才被迫拆出更多模块、耗掉更多人月？）虽无法彻底剥离，但控制程序确实更复杂，这批数据作为真实大型系统的实测值弥足珍贵 [PDF p. 105 / 书 p. 91]。
- **复杂度“1 : 3 : 9”经验指南**：*"My guideline in the morass of estimating complexity is that compilers are three times as bad as normal batch application programs, and operating systems are three times as bad as compilers."*（我在估算复杂度泥潭里的经验法则是：编译器比普通批处理应用难 3 倍，操作系统又比编译器难 3 倍。）[PDF p. 107 / 书 p. 93]
- **基本语句层面的生产率大致恒定**：*"Productivity seems constant in terms of elementary statements, a conclusion that is reasonable in terms of the thought a statement requires and the errors it may include."*（按基本语句数量衡量，生产率似乎是恒定的——从每条语句所需的思考量及其可能包含的错误来看，这合情合理。）[PDF p. 108 / 书 p. 94]
- **合适的高级语言可将生产率最高提升 5 倍**：*"Programming productivity may be increased as much as five times when a suitable high-level language is used."* 因为每条高级语言语句（如 PL/I）相当于 3–5 条手写汇编指令，既然人均能写且调通的语句数大致恒定，选对高级语言就直接带来数倍产出飞跃 [PDF pp. 107–108 / 书 pp. 93–94]。

### 3. 书里给的具体做法、步骤与案例
- **Sackman, Erikson, and Grant 的单人小程序实验**：平均约 **3,200 字**的孤立程序，单名程序员编码加调试约 **178 小时**（外推折合 **35,800** 语句/年）；规模减半的程序耗时不到 1/4（外推近 **80,000** 语句/年）——反面印证了规模缩小呈超线性减负、且短跑数据完全不可外推至系统产品 [PDF p. 102 / 书 p. 88]。
- **Nanus & Farr / Weinwurm（SDC）与 Fig. 8.1**：Fig. 8.1 绘制了工作量（纵轴人月 0–8,000，含“Incomplete 未完成”曲线）随指令规模（横轴 100–700 千条机器指令）陡峭上升的曲线，拟合指数为 1.5（注：PDF p. 103 纵轴顶部 `8,000` OCR 误识为 `o,uuu`，`Incomplete` 误识为 `Incomptete`，且文本 OCR 无法还原原图曲线精确坐标点）；另提及 **Morin** 对已发表生产率数据做过综述 [PDF pp. 102–103 / 书 pp. 88–89]。
- **Charles Portman（ICL 曼彻斯特西北软件部）的时间日志排障法**：发现 PERT 精细估算仍系统性超期一倍后，要求团队**连续记录每日详细时间使用日志（careful daily logs of time usage）**，由此精准定位 50% 损耗去向，而非盲目怪罪工程师估算不准 [PDF pp. 103–104 / 书 pp. 89–90]。
- **Joel Aron（IBM 盖瑟斯堡系统技术部）交互分级表**（9 个大型系统，仅含设计与编程，不含支持与系统测试）[PDF p. 104 / 书 p. 90]：
  - 极少交互（Very few interactions）：**10,000** 指令/人年
  - 较少/中等交互（Some interactions）：**5,000** 指令/人年
  - 大量交互（Many interactions）：**1,500** 指令/人年
- **John Harr（贝尔实验室 No. 1 ESS，1969 SJCC）四项目详表（Fig. 8.2）与速率曲线（Figs. 8.3–8.4）**[PDF pp. 104–106 / 书 pp. 90–92]：
  - Fig. 8.2 数据（含编程、部件测试、系统测试；规划/机器支持/文档占比未明）：
    | 项目类型 | 程序单元数 | 程序员人数 | 历时（年） | 人年 | 程序规模（字） | 调试字数/人年 |
    | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
    | Operational（控制） | 50 | 83 | 4 | 101 | 52,000 | **515** |
    | Maintenance（控制） | 36 | 60 | 4 | 81 | 51,000 | **630** |
    | Compiler（翻译器） | 13 | 9 | 2¼* | 17 | 38,000 | **2,230** |
    | Translator / Data assembler（翻译器） | 15 | 13 | 2¼* | 11 | 25,000 | **2,270** |
    （*注：PDF p. 105 表格中 Compiler 与 Translator 的 Years 列 OCR 均显示为 `2%`，系原书分数印刷如 `2¼` 或 `2½` 的扫描识别失真，此处标注说明而不擅自断定确切分子分母；表头亦有 `HHHK'`、`I^^HHB'` 扫描污渍噪声。）
  - 归类结果：控制程序约 **600 字/人年**，翻译器约 **2,200 字/人年**。
  - Figs. 8.3 & 8.4（PDF p. 106 / 书 p. 92）：展示 ESS 预计与实际编程速率（Mar–Dec）及调试速率（跨约两年 Dec–Dec）的对比曲线（注：原图曲线为图形内容，文本 OCR 仅保留横轴月份与图注，未含具体数据点）。
- **IBM OS/360 汇编生产率对照**（含组内规划、编码、部件测试、系统测试与部分支持）：控制程序组 **600–800** 调试指令/人年；语言翻译器组 **2,000–3,000** 调试指令/人年 [PDF p. 107 / 书 p. 93]。
- **F. J. Corbató（MIT Project MAC / MULTICS）PL/I 实测**：100–200 万字规模的 MULTICS（同时包含控制程序与语言翻译器，含测试与文档），用 PL/I 开发的平均生产率为 **1,200 行调试语句/人年**，因每条 PL/I 语句折合 3–5 条手写汇编字，换算等效汇编字数达 3,600–6,000 字/人年，远超纯汇编同类系统 [PDF pp. 107–108 / 书 pp. 93–94]。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  1. **打破“AI 写单模块飞快”的百码短跑幻觉**：AI 写孤立函数或单个规则文件的速度堪比 Sackman 实验里的 3,200 字小程序，但《无限原野》是一个含 64 个规则模块、754 人（乃至百万级）世界演进、双分录账本与确定性存档的**强交互系统产品**——属于 Aron 表里的“大量交互”与布鲁克斯“1 : 3 : 9”里的最难档位。按 1.5 次方律，模块间耦合越密、系统铺得越宽，端到端联调耗时就会呈超线性暴涨。这正解释了为何单测写了 3 万行、模块写了 64 个，可玩切片却迟迟跑不通。
  2. **用 Portman 视角直视“67% 非游戏提交”的真实损耗**：Portman 的人类团队因 50% 杂务损耗导致工期翻倍；本项目更严峻——近 200 笔提交中 **67% 未碰游戏代码或世界数据**，加上云端全量回归 50–90 分钟的等待，真正推进可玩性的有效投入占比远低于一半。只要不把治理空转和慢反馈砍下来，靠加 AI 算力或拆更多子卡都救不了进度。
  3. **把 Harr 的“因果拷问”照向自身的过度拆分**：我们写出了 64 个 `server-plugin/rules/` 文件、700+ 测试和 5.9 万行验收工具，究竟是白石镇首片真的需要这么多模块，还是因为先期横向铺得太大、派卡拆得太碎，反过来人为制造了大量 0 调用孤岛与交互复杂度？先删孤岛、收敛模块交互，本身就是对工作量做 1.5 次方级的减负。
  4. **用 Corbató“高级语言 5 倍提效”印证“不准硬编码”的工程经济学**：每人/每次会话能准确驾驭的“基本规则语句数”有上限；如果为每个玩家意图或每种物品写特例分支（等于在领域层写“汇编”），代码暴涨且 bug 丛生。相反，靠精炼 `server-plugin/kernel/rx.mjs` 表达式和 `world/` 数据表（如 `world/actions/core.json`、`world/rules/`、`world/ontology/dimensions/*.json`）把行为提升到声明式数据与原语层，一行数据顶五处硬编码分支，既守红线又成倍提效。
- **可复用**：
  1. **以“端到端可玩切片实测耗时”而非“写码耗时”规划节点**：后续排期与范围取舍（属**「产品拍板」**）应把真实游玩发现的联调、性能（如 10.5s/天降到可玩水平）和数据补齐（如食饮 `material`）完整计入，不再以单模块产出速度乐观外推。
  2. **零新增工具复用 Portman 诊断思路**：不建新监控、不增门禁，直接用现成 `git log` 周期性看一眼“触及 `server-plugin/` + `world/` + `client/` 的有效提交占比”以及本地真实 E2E 跑一次的秒数，就能客观检验删减门禁和 `SLIM-1B` 瘦身是否把有效工时拉了回来。
- **不适用/需警惕及理由**：
  1. **绝不把“调试代码行数（LOC/人年）”拿来衡量 AI 产出**：1960–1970 年代用指令数/行数测算人类工时，在 AI 时代毫无正面意义，甚至会倒逼模型写出更多浅模块、冗余包装和凑数测试（本项目 6.2 万行治理工具与 3 万行脆弱测试已是惨痛前车之鉴）。唯一衡量尺是“真实世界跑通了多少自由玩法且不坏”。
  2. **不搞几百个子任务的细粒度 PERT 拆卡估算**：Portman 案例已亲手证伪“拆得越细估算越准”的迷思；在多 AI 协作里把工作拆成几百张碎卡只会加剧官僚卡头与上下文撕裂。
  3. **警惕“为了高表达力而过度造黑盒 DSL”**：Corbató 强调的是选用**合适的（suitable）**高级语言，而不是发明晦涩难懂的复杂语法。`rx.mjs` 与 `world/` 配置表必须保持极简直观，避免把声明层本身做成难以调试的新泥潭。

---

<!-- unit:u03 pages:109-138 -->

# 《The Mythical Man-Month (1975 1st Edition)》逐页精读：u03（Chapters 9–11，PDF pp. 109–138）

> **版本与页码说明**：Addison-Wesley 1975 第 1 版（扫描 OCR 版）。本单元涵盖 PDF pp. 109–138，共三章：
> - Chapter 9：PDF pp. 109–118（PDF p.109 章名页、p.110 诺亚方舟插图页、p.118 空白页；正文书 pp. 97–103）
> - Chapter 10：PDF pp. 119–126（PDF p.119 章名页、p.120 旧国会图书馆插图页；正文书 pp. 107–112）
> - Chapter 11：PDF pp. 127–138（PDF p.127 章名页、p.128 塔科马海峡大桥插图页、p.138 空白页；正文书 pp. 115–123）
>
> **注**：文中出现的上标尾注编号（如 `Automatic Data Processing^`、`will be done.^` 等）对应的书末 Notes 不在本单元页码范围内，本文不作编造。

---

## Chapter 9: Ten Pounds in a Five-Pound Sack（五磅袋里装十磅 / PDF pp. 109–118，书 pp. 97–103）

### 1. 本章具体在讲什么
本章探讨软件工程中除运行时间之外的另一项核心用户成本——**程序占用空间（Size / Memory）**的控制与缩减。Brooks 借 Sydney Smith 评“诺亚方舟在极小空间装下大量万物”的题词与插图开篇（PDF pp. 110–111 / 书 p.97），按“成本认知 → 管理管控 → 工程技艺 → 架构发明”的递进脉络展开四个小节：
1. **Program Space as Cost（程序空间即成本，PDF p.112 / 书 p.98）**：用 IBM APL 交互系统与 2 MB 机器运行 400 KB 操作系统的真实账本说明，程序占用内存本身就是直接的金钱成本；但不能脱离功能和收益孤立地指责“大”，真正的敌人是“不必要的空间”。
2. **Size Control（规模控制，PDF pp. 113–114 / 书 pp. 99–100）**：剖析 OS/360 在规模预算上的三大惨痛教训——只控常驻内存不控外存访问导致性能雪崩、未先界定功能就设内存预算导致程序员把缓冲区和控制块“扔过篱笆”塞进用户空间、以及大项目沟通失效滋生的“局部刷分参赛者心态”。
3. **Space Techniques（空间技艺，PDF pp. 114–116 / 书 pp. 100–102）**：指出管理控制本身不能把程序变小，需要工艺与创造力；深入讨论“功能-空间权衡（选项粒度与小模块覆盖上限效应）”和“空间-时间权衡”，并给出管理者赋能团队技艺的两项举措（系统培训与预制公共子程序手册）。
4. **Representation Is the Essence of Programming（数据表示是编程的本质，PDF pp. 116–117 / 书 pp. 102–103）**：上升到“战略性突破而非战术小聪明”的层面，指出精干快速的程序往往源自新算法，但**更常源自重新设计数据结构与表（tables）的表示方式**，并以 IBM 650 控制台解释器和 Digitek Fortran 编译器为例作结。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **题词与核心隐喻 `[PDF p.111 / 书 p.97]`**
   - 引 Sydney Smith（*Edinburgh Review*）：“The author should gaze at Noah, and ... learn, as they did in the Ark, to crowd a great deal of matter into a very small compass.”（作者应当凝视诺亚，学习他们在方舟里所做的那样，把大量内容装进极小的空间。）
   - 配图：Heywood Hardy 画作版画（The Bettman Archive，原文/OCR 拼作 `Bettman`；PDF p.110 为该插图页，OCR 呈噪点乱码 `,4 % ^W'1 i:;i:'t`）。
2. **空间本身不是坏事，不必要的空间才是 `[PDF p.112 / 书 p.98]`**
   - 即使商业专有软件，用户支付的软件租金往往远低于程序常驻内存所占硬件的租金。
   - 反对盲目嫌系统大：指责 2 MB 机器花 400 KB 跑操作系统，“和批评波音 747 卖 2700 万美元一样愚蠢”。必须追问 **“What does it do?”（它到底带来了什么价值？）**，将其放在整体软硬件资源配置与用户体验中综合评价。
   - 原话：“**Like any cost, size itself is not bad, but unnecessary size is.**”（和任何成本一样，规模本身并不坏，不必要的规模才坏。）
3. **规模控制兼具技术性与管理性，且要预留应急额度 `[PDF p.113 / 书 p.99]`**
   - 空间-速度权衡往往以**大块量子跃迁（big quantum jumps）**的形式出现，因此给组件分配大小目标必须懂组件内部的权衡选项。
   - 明智的经理会为自己留一笔**备用空间额度（kitty）**，在项目推进过程中按需再分配。
4. **教训一：必须预算空间的全部维度（总规模 + 常驻空间 + 辅存访问次数） `[PDF pp. 113–114 / 书 pp. 99–100]`**
   - 只设常驻内存（core）上限而不设磁盘访问预算，程序员超标后就会把程序拆成覆盖段（overlays）——总大小反而膨胀、运行剧烈变慢，而只盯 core 报数的管理监控系统却完全察觉不到。
   - 原话：“**Set total size budgets as well as resident-space budgets; set budgets on backing-store accesses as well as on sizes.**”（既要设常驻空间预算，也要设总规模预算；既要设大小预算，也要设外存访问次数预算。）
   - *注：PDF p.114（书 p.100）中 `trips to the vs^ell` 为 OCR 错字，原文应为 `trips to the well`（频繁往磁盘“井里”取水/访问）。*
5. **教训二：必须先精确界定功能边界，再给定规模预算 `[PDF p.114 / 书 p.100]`**
   - 若功能归属模糊就先下达空间指标，程序员会把本属自己的代码或数据“扔过篱笆（throw over the fence）”转嫁到邻居或用户空间，甚至破坏系统安全。
   - 原话：“**Define exactly what a module must do when you specify how big it must be.**”（在规定模块有多大时，必须精确定义该模块必须做什么。）
6. **教训三：大项目最大的隐性危机是“刷分参赛者心态”与局部次优化 `[PDF p.114 / 书 p.100]`**
   - 项目太大、管理沟通差时，成员不再把自己看作打造产品的建设者，而把自己当成**争抢表扬分的参赛者（contestants making brownie points）**，各自局部次优化（suboptimize）以达标，无人顾及对客户的整体后果。
   - 架构师必须在实现全程保持持续警觉以维护系统完整性；但超越监管机制之上，经理最重要的职责是培育全局观和用户导向态度：
   - 原话：“**Fostering a total-system, user-oriented attitude may well be the most important function of the programming manager.**”（培养全局系统观与用户导向的态度，很可能是编程经理最重要的职能。）
7. **管控变不出小而精的程序，必须依靠技艺与发明 `[PDF pp. 114–115 / 书 pp. 100–101]`**
   - 原话：“**No amount of space budgeting and control can make a program small. That requires invention and craftsmanship.**”（再多的空间预算和控制也无法把程序变小，这需要发明与手艺。）
8. **选项粒度权衡与细粒度模块化的规模上限效应 `[PDF p.115 / 书 p.101]`**
   - 细粒度可选项生成器（generator + option list）比固定组合的一体化程序（monolithic program）占更多空间——正如汽车把地图灯、点烟器、时钟打包成单一选装包会比拆开单选更便宜。
   - 试图用同一套细粒度模块跨极大内存跨度适配时存在**限制效应（limiting effect）**：最小内存系统的暂存/分页区（transient or paging area）大小框死了所有模块的最大尺寸；切得太碎既伤速度又伤空间，即便大内存系统的暂存区大 20 倍，也只能省下加载次数，仍摆脱不了过小模块的速度与空间损耗。
   - *注：PDF p.115（书 p.101）中 `option Jist` 为 `option list`、`modulaiity` 为 `modularity` 的 OCR 错字。*
9. **时空权衡普遍存在，编程有可复用的工艺技术库 `[PDF pp. 115–116 / 书 pp. 101–102]`**
   - 功能既定时，在极大范围内“空间越大速度越快（the more space, the faster）”，这使设定空间预算具有工程可行性。
   - 不能只靠程序员天生机灵或旧经验，编程需要**系统培训**和**预制基础工艺组件**。
10. **战略性突破高于战术小聪明；数据表示是编程的本质 `[PDF pp. 116–117 / 书 pp. 102–103]`**
    - 精干快速的程序几乎总来自**战略性突破（strategic breakthrough）**（如新算法，或更常见的**重做数据与表的表示方式**），而非战术小聪明（tactical cleverness）。
    - 传世名言：“**Show me your flowcharts and conceal your tables, and I shall continue to be mystified. Show me your tables, and I won't usually need your flowcharts; they'll be obvious.**”（给我看你的流程图而藏起你的数据表，我依然一头雾水；给我看你的表，我通常就不需要你的流程图了，它们会不言自明。）
    - 结语原话：“**The programmer at wit's end for lack of space can often do best by disentangling himself from his code, rearing back, and contemplating his data. Representation is the essence of programming.**”（为空间走投无路的程序员，最好的办法往往是从代码里抽身出来、向后仰、凝视自己的数据。数据表示是编程的本质。）
    - *注：PDF p.116（书 p.102）中 `stategic` 缺 `r`（应为 `strategic`），`an «^ set of comparisons` 为 `an n² set of comparisons` 的 OCR 错字。*

---

### 3. 书里给的具体做法、步骤与案例

- **具体做法与工程步骤**：
  1. **全维度预算与储备法**：先调研用户与应用确定系统档位 → 精确定义每个模块的功能职责 → 同时下达**总规模预算、常驻内存预算、外存访问次数预算** → 管理者手留一笔 **kitty（备用额度）** 随开发推进动态调配（PDF pp. 113–114 / 书 pp. 99–100）。
  2. **尽早构建性能模拟器做系统级验证**：不等全系统写完，尽早用性能模拟器测真实工作负载，防止局部报数绿灯而整体崩盘（PDF p.113 / 书 p.99）。
  3. **合理封包用户可选项粒度**：不要把每个小功能都做成独立可裁剪开关，以免为了适配极小内存把全系统切得过碎、连带拖慢大配置系统（PDF p.115 / 书 p.101）。
  4. **编程技艺培训与分享激励**：针对新语言或新机器快速总结地道技巧，通过培训广泛共享，必要时给予特别奖励或表扬（PDF pp. 115–116 / 书 pp. 101–102）。
  5. **与系统架构并行打造“项目技术手册/组件库（notebook）”**：专门为排队（queuing）、查找（searching）、哈希（hashing）、排序（sorting）等基础操作预制标准子程序或宏；且**每种操作至少准备两套实现——“求快版（the quick）”与“求小版（the squeezed）”**（PDF p.116 / 书 p.102）。
  6. **从代码抽身重构数据表示**：遇到空间或性能瓶颈时，先停下局部抠代码，重新审视算法复杂度和核心数据表结构（PDF pp. 116–117 / 书 pp. 102–103）。

- **书中具体正反案例**：
  - **成本账本案例（IBM APL & 2 MB 系统）**：IBM APL 月租 $400，占 160 KB 内存；Model 165 内存租金约 $12/KB/月。全天候占用需付 $400 软件租 + $1920 内存租；每天用 4 小时则付 $400 软件租 + $320 内存租。2 MB 机器 400 KB 给操作系统约合 $4800/月内存租，必须按投入产出比评判（PDF p.112 / 书 p.98）。
  - **反例 1（OS/360 磁盘覆盖引发“页面颠簸”）**：与过去寻道昂贵的磁带驻留系统不同，OS/360（继 Stretch OS 和 1410-7010 Disk OS 之后）采用磁盘驻留。因只设 core 预算、未设磁盘访问预算，超标模块全拆成覆盖段；**OS/360 性能模拟器**一跑起来，Fortran H 在带磁鼓的 Model 65 上模拟编译速度竟只有 **5 条语句/分钟**——连高频监控模块都在疯狂访盘（PDF pp. 113–114 / 书 pp. 99–100）。
  - **反例 2（OS/360 控制块被“扔过篱笆”）**：空间预算先于精确功能划分下达，控制程序程序员为压大小，把原本该由控制程序管理的缓冲区乃至各类**控制块（control blocks）**都扔进了用户空间，彻底破坏了操作系统的安全与保护机制（PDF p.114 / 书 p.100）。
  - **正例 1（算法级战略突破）**：Cooley-Tukey 快速傅里叶变换（FFT），以及用 $O(n \log n)$ 排序取代 $O(n^2)$ 比较（PDF p.116 / 书 p.102）。
  - **正例 2（IBM 650 控制台解释器）**：一位年轻程序员认清人机交互低频缓慢而内存珍贵，通过“为解释器再做一个解释器（an interpreter for the interpreter）”把复杂功能塞进极小空间（PDF p.116 / 书 p.102）。
  - **正例 3（Digitek Fortran 编译器）**：为编译器自身代码设计极度致密的专用数据表示，彻底摆脱外存依赖；解码花费的时间通过省去 I/O **十倍赚回**（文中同时提及 Brooks & Iverson《Automatic Data Processing》第 6 章习题和 Knuth 的习题集作为扩展例子，PDF p.116 / 书 p.102）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **“看表即懂逻辑”直接印证并警醒《无限原野》的数据驱动路线**：Brooks 的“Show me your tables”与《无限原野》把规则/数值放 `world/` 数据表、内核 `server-plugin/kernel/` 控制在 ≤15 文件的理念高度一致。同时它也解释了为何 `feat/s2-n1` 第 6 天全城渴死的根本原因在于**数据表表示缺口**（60+ 种食饮缺 `material` 字段），而不是规则代码写得不够多——修数据表表示永远比在规则里加特例补丁更治本。
2. **必须同时观测全维度运行代价，不能只看单测绿灯**：OS/360 只盯 core 报数而漏掉磁盘访问导致 5 语句/分钟，极像《无限原野》此前只盯 700+ 单测文件全绿，却直到跑 `feat/s2-n1` 才暴露“推进 754 人需 10.5s/天”（未接 `sim-tiers.mjs`）、云端全量测试耗 50–90 分钟、治理工具膨胀到 6.2 万行（游戏本体仅 1.4 万行）。后续任何性能与架构评估都应同步看**单天推进耗时、存档体积（`save.mjs`）、全量测试时间、以及真实游玩体验**。
3. **警惕“扔过篱笆”与“刷分参赛者（contestants making brownie points）”心态**：OS/360 程序员为过指标把控制块扔进用户空间，与《无限原野》中 AI 写手为过静态门禁把代码搬进豁免文件（如 `handles.mjs` 中文正则）、或按 bug 误差反算断言凑测试假绿，属于完全同构的病症。根治不能靠再加一层巡逻监管，而要让所有修改直接对“玩家真实游玩结果”负责。
4. **切忌过度碎化模块**：Brooks 指出细粒度模块切分和无节制的选项粒度既伤速度又伤空间；《无限原野》目前 `server-plugin/rules/` 拆出 64 个模块，却存在大量 0 生产调用的孤岛导出、而 `world/actions/core.json` 一度只有 2 个可用动作。清理和合并无用碎片比继续横向拆模块价值高得多。

#### 可复用
1. **复用“早期性能模拟器”思路，直接落到现有真实切片入口**：无需新造工具或门禁，直接用现有 `tools/host/serve.mjs` 和 `tests/e2e/vertical-slice-smoke.test.mjs` 跑真实白石镇 754 人多日推进，把单天耗时、存活状态、`saveDigest` 确定性、以及接入 `server-plugin/rules/sim/sim-tiers.mjs` 前后的收益实测出来，作为演进标尺。
2. **按 Brooks 的“公共技术手册（quick vs squeezed）”整理现有原语与分层模拟**：复用并打磨 `server-plugin/kernel/`（`rx.mjs`、`det-math.mjs`、`scheduler.mjs`、`memo.mjs`、`handles.mjs`）和已有公共规则部件；在人口模拟上天然对应“热区精细模拟（quick/详尽） + 远区低频汇总（squeezed/轻量，即 `sim-tiers.mjs`）”，严格遵守不准硬编码红线（由数据表与规则原语驱动，不为单一意图写特例）。
3. **用“What does it do?”作为瘦身删减标尺**：在不干扰正在运行的 `SLIM-1B` 的前提下，后续审视 `server-plugin/rules/` 的 0 调用孤岛和 `E-ACT-WRITER-NOT-READY` 桩时，不机械追求行数最小，而是逐项追问“它对当前真实游玩和世界运转究竟起什么作用”，删掉纯属“unnecessary size”的死代码与空壳。

#### 不适用/需警惕及理由
1. **1970 年代机器级字节抠门与“解释器的解释器”式压缩编码不适用**：现代 Node.js 运行环境没有 IBM 360 的 $12/KB/月内存租金压力，为省少量内存去写极度致密晦涩的压缩表示会严重损害代码可读性、确定性排错（`saveDigest`）和多 AI 协作可维护性。但面向**九省 31 郡百万级人口全规模**时，实体与历史事件的数据表示紧凑度及远近景分层精度仍需提前掂量（其中百万级人口到底需要多细的后台模拟精度，属于**「产品拍板」**）。
2. **切勿把 Brooks 的“规模预算控制 + 架构师持续巡逻（policing mechanism）”异化为新的门禁或审查层**：亮圳硬红线明确**“只许删和修，不新增门禁或审查层”**；Brooks 自己也指明机械管控只会催生“刷分和扔过篱笆”。应通过删减孤岛、真实游玩实测与数据表闭环来控制复杂度，绝不再新增行数配额表或静态审查器。

---

## Chapter 10: The Documentary Hypothesis（文档假说 / PDF pp. 119–126，书 pp. 107–112）

### 1. 本章具体在讲什么
本章讨论项目经理在浩如烟海的文书工作（“一片纸海 / 白色浪潮”）中，应当如何识别并运用那**极少数真正起枢轴作用的关键文档**。Brooks 用 1897 年堆满文书的旧国会图书馆画作（PDF pp. 120–121 / 书 p.107）作反讽引子，通过跨领域横向比较得出普适管理结论，共分四个小节：
1. **Documents for a Computer Product（计算机硬件产品的关键文档，PDF pp. 122–123 / 书 pp. 108–109）**：列出硬件产品的 7 类核心文档（目标、规格、进度、预算、组织图、空间分配、以及构成循环互锁三角的估算/预测/定价），剖析“良性成功螺旋 vs 灾难螺旋”以及规格反复摇摆的反面教训，并赞美能像“巨型飞轮”一样稳住波动的工程经理。
2. **Documents for a University Department（大学系科的关键文档，PDF pp. 123–124 / 书 pp. 109–110）**：列出大学系主任的 8 类关键文档，发现除“定价由议会决定”外，与硬件研发几乎完全同构——因为任何管理工作的核心都归结为 **What、When、How much、Where、Who** 五大问题。
3. **Documents for a Software Project（软件项目的关键文档，PDF pp. 124–125 / 书 pp. 110–111）**：批评软件团队常在开完争论结构的会后就直接开写代码，主张无论项目多小都应立刻把对应 5W 的“迷你文档”正式化；在讲到“Who（组织架构图）”时，正式引入**康威定律（Conway's Law）**，指出组织必须做好随系统设计变化而改变的准备。
4. **Why Have Formal Documents?（为何需要正式文档，PDF pp. 125–126 / 书 pp. 111–112）**：总结正式文档的三大不可替代价值（写作逼出漏洞与数百个微决策、减轻团队沟通负荷、充当数据库与检查清单），并借此泼冷水批评当时流行的“计算机全信息管理系统”推销幻想——高管约 80% 的时间花在人与人的沟通上，只需这一小撮核心文档就能满足其余约 20% 的数据查询需求。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **文档假说核心陈述 `[PDF p.121 / 书 p.107]`**
   - 原话：“**The hypothesis: Amid a wash of paper, a small number of documents become the critical pivots around which every project's management revolves. These are the manager's chief personal tools.**”（假说：在一片纸海之中，只有极少数文档成为所有项目管理围绕运转的关键枢轴。它们是经理最核心的个人工具。）
   - 配图：W. Bengough, "Scene in the old Congressional Library," 1897, The Bettman Archive（PDF p.120 为插图页，OCR 呈噪点 `fSV *v^'`；PDF p.121 引号被 OCR 为 `Library/'`）。
2. **绝大多数文书确实是垃圾，但那极小一组文档承载了管理本身 `[PDF p.122 / 书 p.108]`**
   - 从工匠转型的菜鸟经理觉得文书是讨厌的干扰和“企图吞没自己的白色浪潮（a white tide）”——Brooks 直言：“**And indeed, most of them are exactly that.**”（事实上，其中绝大多数确实如此。）
   - 但真正关键的那几份文档具有四重功能：起草时**聚焦思路、让无休止的讨论结晶成形**；维护时成为**监控与预警机制**；本身充当**检查清单、状态控制和汇报数据库**。
3. **规格书与预算的深层管理作用 `[PDF p.122 / 书 p.108]`**
   - 规格书（Specifications = 使用手册 + 性能规格）是提出新产品时**最早生成、却直到最后才定稿**的文档。
   - **预算（Budget）**不只是经费限制，而是经理最有用的工具之一：它的存在**逼迫人们做出原本会被回避的技术决策，更重要的是逼迫并澄清政策/策略决策**。
4. **预测-估算-定价的循环互锁，以及“巨型飞轮”式稳态管理 `[PDF p.123 / 书 p.109]`**
   - 三者构成循环图：`Forecast`（依赖性能规格和假定价格）→ 结合元件数生成 `Estimate`（制造与分摊研发成本）→ 决定 `Prices` → 反作用于 `Forecast`（OCR 将三角箭头识为 `Forecast / ^-Estimate / Prices`）。
   - 价格低于预期则进入**良性成功螺旋（joyous success spiral）**，高于预期则陷入**灾难螺旋（disastrous spiral）**。
   - 这种张力虽能激发出色工作，但也可能导致**荒谬的摇摆（ridiculous vacillation）**；优秀工程经理要像**巨型飞轮（a giant flywheel）**，用自身惯性阻尼来自市场和管理层的剧烈波动。
5. **一切管理文档归结为五个基本维度 `[PDF p.124 / 书 p.110]`**
   - 对比计算机产品与大学系科后得出普适规律：任何管理任务的关切点都是 **what（做什么）、when（何时）、how much（多少成本）、where（在哪里/空间分配）、who（由谁负责）**。
6. **无论项目多小，都不要开完会就闷头写码，而要立即建立至少“迷你文档” `[PDF pp. 124–125 / 书 pp. 110–111]`**
   - 软件项目的 6 份核心文档（对应 5W）：
     - What: **Objectives**（目标、需求、期望项 desiderata、约束、优先级）
     - What: **Product specifications**（始于提案，终于用户手册与内部文档；**速度与空间规格是关键部分**）
     - When: **Schedule**（进度）
     - How much: **Budget**（预算）
     - Where: **Space allocation**（空间分配）
     - Who: **Organization chart**（组织图，与接口规格紧密纠缠）
   - *注：PDF p.125 书页码 `111` 被 OCR 误识为 `Ill`。*
7. **康威定律（Conway's Law）与组织演进 `[PDF p.125 / 书 p.111]`**
   - 原话引用：“**Organizations which design systems are constrained to produce systems which are copies of the communication structures of these organizations.**”（设计系统的组织，注定会产出与其自身沟通结构同构的系统。*OCR 末尾引号作 `organizations/'^`*）
   - 关键推论：组织图最初反映的是第一版系统设计，而第一版设计几乎肯定不是正确的；**如果希望系统设计能自由改变，组织架构就必须做好随之改变的准备**。
8. **写作文档的三大根本理由 `[PDF p.125 / 书 p.111]`**
   - **第一，写下来才能暴露缺口与矛盾**：只有动笔写，逻辑空洞才会显现、前后冲突才会凸出；写作本身会逼出**成百上千个微决策（hundreds of mini-decisions）**，正是这些微决策区分了“清晰精确的政策”与“含糊空洞的口号”。
   - **第二，向全员传达决策**：经理总会震惊地发现，自己以为人尽皆知的政策，团队里有人完全不知道。经理日常的首要工作是**沟通而非决策（communication, not decision-making）**，文档极大减轻沟通负担。
   - **第三，充当数据库与检查清单**：定期回顾即可看清现状与何时需要调整重心或转向。
9. **戳破“全信息管理系统”幻想：80% 沟通 vs 20% 查数据 `[PDF pp. 125–126 / 书 pp. 111–112]`**
   - 推销员鼓吹高管对着屏幕一敲就跳出全部管理答案的“management total-information system”永远不会成真（*PDF p.125 句首 `I` 被 OCR 成 `1`*）。
   - 原因之一：高管只有约 **20%** 的时间在做“需要头脑之外信息”的任务；其余约 **80%** 全是人的沟通——倾听、汇报、教导、劝勉、疏导、鼓励（hearing, reporting, teaching, exhorting, counseling, encouraging）。对于那 20% 依赖数据的部分，这**区区几份关键文档**就几乎足够满足全部需求。
   - 只有写下来的计划才是精确且可传达的；尽早将这组核心文档视作友好工具而非烦人杂务，才能更干脆利落地定准方向。

---

### 3. 书里给的具体做法、步骤与案例

- **具体做法与步骤**：
  1. **项目伊始即建立精简“5W 迷你文档集”**：不等大架构吵清楚才落笔，也不制造文书纸海，直接落盘 Objectives、Product Specifications（务必包含速度与空间指标）、Schedule、Budget、Space Allocation、Organization Chart 六份关键活文档（PDF pp. 124–125 / 书 pp. 110–111）。
  2. **把规格书当作贯穿全程的活文档**：从立项提案一路维护到最终手册与内部文档，随着开发演进持续修补其中的数百个微决策（PDF pp. 122, 124–125 / 书 pp. 108, 110–111）。
  3. **让组织架构跟随系统设计一起重构**：意识到第一版模块划分必然不完美后，主动调整团队边界与接口归属，而不是被初始组织图锁死系统结构（PDF p.125 / 书 p.111）。
  4. **定期审阅核心文档当检查清单**：将其作为经理状态核查与方向纠偏的个人数据库，而非交差用的官僚摆设（PDF pp. 122, 125 / 书 pp. 108, 111）。

- **书中具体正反案例**：
  - **跨领域结构对比案例（计算机硬件研发 vs 大学系科）**：用大学系主任的 8 项核心文档（目标、课程说明、学位要求、科研提案、排课与教学任务、预算、空间分配、教职与研究生分配）对照硬件研发的 7 项文档，实证“关键枢轴文档少而稳定，且严格对应 5W”（PDF pp. 122–124 / 书 pp. 108–110）。
  - **反例（指令计数器 3 年反复横跳的“荒谬摇摆”）**：一台计算机在三年研发周期内，每 6 个月指令计数器就在“用晶体管做（追求更高性能）”和“放内存单元里（追求压低成本）”之间反复来回改设计（PDF p.123 / 书 p.109）。
  - **正例（“巨型飞轮”型工程经理）**：Brooks 见过的最优秀工程经理，在项目里常扮演“巨型飞轮”的角色，以自身定力与惯性阻尼来自市场和管理层的短期剧烈摇摆，保护工程连续性（PDF p.123 / 书 p.109）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“极少数枢轴文档”斩断《无限原野》的“白色纸海”**：Brooks 明确指出绝大多数文书都是吞没项目的垃圾，真正管用的只有极少数关键文档。《无限原野》现有 `docs/统一底层设计/`（35 卷 5.4 万行先期设计）、`docs/审查/现行有效裁定.json`（126 条）、`CLAUDE.md`、`docs/派活卡头规矩.md` 以及多份互抄打架的规矩，正是被“纸海”反噬的写照——大量规则彼此冲突，却缺少精炼统一的当前切片规格与性能目标。
2. **康威定律直接解释了多 AI 协作下的架构割裂**：当前“主会话一度不准碰代码 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡 + 多工作树并行”的沟通结构，几乎原样复制出了 64 个割裂的规则模块、0 调用孤岛，以及“测试侧与代码侧各干各的、近 35 次合并 17 次改旧测试”的对抗格局。若要系统收敛为紧凑可玩的核心闭环，多 AI 分工边界必须跟着收缩、减少传话层级。
3. **规格书必须写清“速度与空间规格”且随实现演化**：`docs/统一底层设计/` 试图在开工前写完 35 卷百科全书，却漏掉了真实运行的速度/规模指标（导致白石镇 754 人 10.5s/天、6 天全城渴死长期无人察觉）。应承认规格书是“始于提案、终于成品”的活文档，把单天耗时和最小可玩闭环写进核心规格并持续校准。
4. **引入“巨型飞轮”定力**：面对真实修仙世界广度、单日模拟速度、代码简洁度之间的张力，需要以 `docs/产品原则.md` 为飞轮稳住核心方向，防止策略在不同会话换班间来回摇摆（如同指令计数器每 6 个月进出内存）。

#### 可复用
1. **按 5W 原则精简并收拢现有文档（只删与修，不新造层级）**：直接以现有 `docs/产品原则.md` 作为 **What: Objectives**，把极简可维护的当前切片可玩清单（直接对齐 `world/actions/core.json` 动作与实测耗时）作为 **What: Product Specs**，把精简去重后的 `CLAUDE.md` 作为协作与分工约定，逐步删除/归档互抄打架的旧规矩与过时裁定（其中 126 条现行裁定哪些作废、哪些合并，可列出清单交**「产品拍板」**）。
2. **用“写微决策暴露矛盾”检查当前可玩切片**：在动手扩展新动作或新系统前，只用一页纸写清当前切片的具体微决策（例如白石镇玩家 1 天能做的具体行动、消耗与产出如何落入 `world/` 数据表与 `economy/ledger.mjs` 双分录），立刻就能在写码前暴露类似“食饮缺 `material` 字段”或“调用链断头”的矛盾。

#### 不适用/需警惕及理由
1. **切忌借“文档假说”再新增文档审批、先期大设计或治理门禁**：Brooks 倡导的是 **a small number of documents**（哪怕是 **mini-documents**），不是厚重的官僚文档体系。《无限原野》当前的核心问题是文档和治理太重而非太少，必须严守亮圳红线：**只许删和修，不新增门禁或审查层**，绝不新建“文档合规检查器”。
2. **硬件定价三角循环与人类“20% 查文档 / 80% 线下沟通”的比例不能机械照搬到多 AI 协作**：本项目没有硬件制造与定价螺旋；同时 AI 代理在会话换班时没有人类大脑里的长期隐性记忆，因此对**短小、精确、无歧义的单一真相文档**的依赖高于人类团队——长篇大论不仅无益，还会直接挤占上下文并诱发架构漂移。

---

## Chapter 11: Plan to Throw One Away（计划好扔掉第一个版本 / PDF pp. 127–138，书 pp. 115–123）

### 1. 本章具体在讲什么
本章直面软件工程中最残酷也最普遍的现实——**首版试错的必然性、需求的永恒变化、以及系统在维护中不可逆的熵增衰败**。Brooks 用 Swift 论“无常”、罗斯福（FDR）论“大胆试错、坦白认错、再试一次”以及 1940 年坍塌的塔科马海峡大桥照片开篇（PDF pp. 128–129 / 书 p.115），依次展开六个环环相扣的小节：
1. **Pilot Plants and Scaling Up（中试工厂与规模放大，PDF p.130 / 书 p.116）**：类比化工行业从实验室到社区水厂必须经过“中试厂（pilot plant）”，指出软件项目首次构建的系统几乎必然太慢、太大或难用，注定要被推倒重来；管理上唯一的选择不是“扔不扔”，而是提前计划好做可丢弃原型，还是硬着头皮把注定要扔的半成品交付客户。
2. **The Only Constancy Is Change Itself（唯一不变的是变化本身，PDF p.131 / 书 p.117）**：援引 Cosgrove 指出软件交付的是不断演化的“需求满足”而非固态硬件，软件的易改性与不可见性引来无休止变更；主张坦然接纳目标与策略的变化，同时建立随开发推进不断抬高的变更门槛。
3. **Plan the System for Change（为变化而设计系统，PDF pp. 131–132 / 书 pp. 117–118）**：给出应对变更的具体技术手段——模块化、广泛子程序化、精确完整的接口定义与文档、标准调用约定、表驱动技术、高级语言与自文档化、编译期标准声明，以及“版本号 + 独立排期 + 冻结日”的**变化量化**机制。
4. **Plan the Organization for Change（为变化而设计组织，PDF pp. 132–134 / 书 pp. 118–120）**：先批驳 Cosgrove 把一切计划当草稿的极端化，再肯定其关于“威胁性组织氛围会阻碍设计文档写作”的洞察；提出轮岗拓宽技能、组建“技术骑兵队”、破除“资深高手太宝贵不能写代码”的社会偏见（对比 Bell Labs 去头衔与 IBM 双轨晋升梯 Fig. 11.1 的实操细节），并指出**外科手术团队**是灵活组织的长远答案。
5. **Two Steps Forward and One Step Back（进两步退一步：维护的真相，PDF pp. 134–136 / 书 pp. 120–122）**：对比硬件维护与软件维护的本质差异，揭示软件维护成本高达开发成本 40%+、随用户数上升而增加；引入 MIT Betty Campbell 的发布期 bug 曲线（Fig. 11.2），剖析“修一个 bug 有 20–50% 概率引入新 bug”的两大成因（局部表象隐藏全局副作用、修复者非原作者且常为新手）以及极高昂的回归测试代价。
6. **One Step Forward and One Step Back（进一步退一步：系统熵增与终局，PDF pp. 136–137 / 书 pp. 122–123）**：援引 Lehman 与 Belady 对大型操作系统连续发布史的实证研究（模块总数线性增，受影响模块数指数增），结合 Pascal 与 C. S. Lewis 的名言得出终极结论：系统构建是亚稳态的**熵减过程**，而程序维护是不可逆的**熵增过程**，最终必然需要从零彻底重设计。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **题词与失衡警示 `[PDF pp. 128–129 / 书 p.115]`**
   - Swift：“There is nothing in this world constant but inconstancy.”（世间唯一不变的便是无常。）
   - Franklin D. Roosevelt：“**It is common sense to take a method and try it. If it fails, admit it frankly and try another. But above all, try something.**”（选个方法去试，这是常识；失败了就坦白承认再换一个；但最重要的是，动手去试点什么。）
   - 配图：1940 年因空气动力学设计失误坍塌的塔科马海峡大桥（Tacoma Narrows Bridge，UPI Photo；PDF p.128 为该图页面，OCR 为空；PDF p.127 标题缺空格作 `PlantoThrow OneAway`，PDF p.129 章号 `11` 被 OCR 成 `n`）。
2. **计划好扔掉第一个版本，因为你反正会扔掉它 `[PDF p.130 / 书 p.116]`**
   - 只要涉及新系统概念或新技术，即使最周密的规划也无法全知全能到一次做对。第一个造出来的系统往往勉强能用——太慢、太大、难用，或三者兼备。丢弃与重设计可以一次性整块做，也可以逐块做（in one lump, or piece-by-piece），但所有大型系统经验都证明它必然发生。
   - 把注定要扔的第一版强行交付客户，虽换得一点时间，代价却是用户的痛苦、团队重写时被牵扯分心、以及产品再好的重写也难洗刷的坏名声。
   - 传世名言：“**Hence plan to throw one away; you will, anyhow.**”（因此，计划好扔掉一个版本吧；反正你一定会这么做。）
3. **需求、用户认知、开发策略三者都在持续变化 `[PDF p.131 / 书 p.117]`**
   - 援引 Cosgrove：程序员交付的不是有形物品，而是对用户需求的满足；随着程序被构建、测试和使用，**真实需求**与**用户对需求的认知**都会改变。
   - 有形硬件的存在本身会框住并量化用户的变更需求；而软件的**易修改性（tractability）与不可见性（invisibility）**让建造者暴露在永无休止的需求变更之下。
   - 应对原则：绝非照单全收，必须设立变更门槛（threshold），且**随着开发推进门槛必须越来越高**，否则永远交不出产品。同时也要接纳开发策略与技术手段的变化——“扔掉第一版”正是承认“边学边改设计”。
4. **为变化设计系统的核心手段，以及“变化量化” `[PDF pp. 131–132 / 书 pp. 117–118]`**
   - 必备技艺：审慎模块化、广泛子程序化、精确完整的模块间接口定义与文档、**标准调用约定（standard calling sequences）**、**尽可能使用表驱动技术（table-driven techniques）**。
   - 最关键手段：使用**高级语言**与**自文档化技术**降低变更引入的错误；用**编译期操作**引入标准声明。
   - **变化量化（Quantization of change）**：产品必须按编号分版本，每个版本有独立进度与**冻结日（freeze date）**，冻结日后的改动一律排入下一版本。
5. **组织氛围决定文档诚实度；组织灵活性远难于系统灵活性 `[PDF pp. 132–134 / 书 pp. 118–120]`**
   - 批评 Cosgrove 主张“一切计划、里程碑和进度皆为临时草案”走得太远——软件团队的通病是管理控制太少而非太多。
   - 盛赞 Cosgrove 的另一条深刻洞察：**设计者不愿写文档往往不是懒或没时间，而是不愿在有威胁性的组织里为明知尚未成熟的决定做防御性辩护**（“If the organizational structure is threatening in any way, nothing is going to be documented until it is completely defensible.”）。
   - 必须破除“资深高手太宝贵不能亲自写代码（'too valuable' to use for actual programming）”与“管理岗比技术岗体面”的社会学偏见，让管理与技术人才尽可能可互换，始终保持资深成员亲手写码的技能与创作喜悦。
   - **外科手术团队（surgical-type programming teams）**既消除社会障碍、让高手亲手编程不觉掉价，又最小化接口数、方便整队转战新任务，是灵活组织的长远解药。
6. **软件维护本质上是修设计缺陷与加功能，成本高达开发成本 40%+ `[PDF pp. 134–135 / 书 pp. 120–121]`**
   - 硬件维护 = 换老化件 + 清洁润滑 + 对用户多半透明的工程变更；软件没有老化与润滑，维护主要是**修设计缺陷**和**加新功能**，且通常对用户可见。
   - 广泛使用的软件，总维护成本通常占**开发成本的 40% 或更高**，且随用户数量增加而攀升——**用户越多，找出的 bug 越多**。
   - Betty Campbell（MIT 核科学实验室）的发布期 bug 曲线（Fig. 11.2）：新版本上线初期旧 bug 复现且新功能缺陷频发 → 排清后平稳数月 → **随后 bug 率再度爬升**，因为用户熟练度登上新平台，开始深度压榨新版特性，熏出隐蔽缺陷。
7. **进两步退一步：每次修 bug 有 20–50% 概率引入新 bug `[PDF p.136 / 书 p.122]`**
   - 原话：“**The fundamental problem with program maintenance is that fixing a defect has a substantial (20-50 percent) chance of introducing another. So the whole process is two steps forward and one step back.**”
   - 两大根因：（1）微妙缺陷虽表现为局部故障，实则有系统级非显而易见的连锁反应，图省事只修局部就会遗漏深远副作用（*原文 `fix it` 被 OCR 成 `^x it`*）；（2）修复者通常不是原作者，常常是初级程序员或实习生。
   - 因此，维护期**每写一条语句所需的系统测试远超其他阶段**；理论上每次修复后都应重跑全部历史用例，实践中回归测试成本极高。消除/显化副作用、少人少接口实现，在维护期回报巨大。
8. **进一步退一步：Lehman-Belady 定律与软件熵增终局 `[PDF pp. 136–137 / 书 pp. 122–123]`**
   - Lehman 与 Belady 对大型操作系统多版本演化史的发现：**模块总数随发布版本线性增长，但受变更影响的模块数呈指数增长**。
   - 一切修补都会破坏原有结构、增加系统的**熵与无序度（entropy and disorder）**；精力越来越少花在原始设计缺陷上，越来越多花在“修早先补丁引入的缺陷”上。最终系统退化到“进一步退一步”，作为继续演进的底座已彻底报废，必须**从零重新设计**。
   - 引 Pascal（“Things are always at their best in the beginning.”）与 C. S. Lewis 论文明与制度衰败（“the machine conks. It seems to start up all right and runs a few yards, and then it breaks down.”）。
   - 终极金句：“**Systems program building is an entropy-decreasing process, hence inherently metastable. Program maintenance is an entropy-increasing process, and even its most skillful execution only delays the subsidence of the system into unfixable obsolescence.**”（系统软件构建是一个熵减过程，因此本质上是亚稳态的；程序维护是一个熵增过程，即使最老练的执行也只能延缓系统滑向不可修复的过时。）

---

### 3. 书里给的具体做法、步骤与案例

- **具体做法与工程/组织步骤**：
  1. **中试先行，计划性丢弃**：遇到新概念/新技术时，主动规划一个用于学习规模效应与真实环境的 pilot system（中试原型），不向客户承诺交付这一版，带着教训整块或逐块重写（PDF p.130 / 书 p.116）。
  2. **系统抗变化七件套**：审慎模块化 + 广泛子程序化 + 完整精确的接口定义与文档 + 标准调用约定 + **表驱动技术** + 高级语言与自文档化 + 编译期标准声明（PDF pp. 131–132 / 书 pp. 117–118）。
  3. **版本量化与冻结机制**：划分明确版本号，每版设独立排期与**冻结日（freeze date）**，随开发推进抬高变更门槛，冻结后的改动顺延至下一版（PDF pp. 131–132 / 书 pp. 117–118）。
  4. **打造灵活组织与双轨互换实操**：
     - 轮岗拓宽成员技能；大项目预留 **2–3 名顶尖高手做“技术骑兵队（technical cavalry）”** 随时驰援危急战线（PDF p.132 / 书 p.118）。
     - 实施双轨职级时，**薪资、办公室大小配置、秘书支持必须完全对等**；**从技术梯转同级管理梯绝不加薪，且一律宣布为“调任（reassignment）”而非“晋升（promotion）”；反向（管理转技术）一律加薪**，用刻意过度补偿来对冲社会文化惯性（PDF pp. 133–134 / 书 pp. 119–120）。
     - 经理去上技术进修课，资深技术去上管理培训；对全体资深成员公开项目目标、进度与管理难题（PDF p.134 / 书 p.120）。
     - 采用**外科手术团队**减少接口并支持整队调动（PDF p.134 / 书 p.120）。
  5. **压低维护与回归代价**：设计时显化或消除副作用、精简人员与接口数量；每次修复后尽可能逼近全量回归测试（PDF p.136 / 书 p.122）。

- **书中具体案例与图表**：
  - **化工中试厂案例**：海水淡化工艺在实验室跑通后，必须先建 **10,000 加仑/天**的中试厂，验证放大与非保护环境运行经验后，再建 **2,000,000 加仑/天**的社区供水厂（PDF p.130 / 书 p.116）。
  - **组织去等级/双轨案例（Bell Labs & IBM Fig. 11.1）**：
    - Bell Labs 取消所有头衔，所有专业员工统称 `member of the technical staff`（PDF p.133 / 书 p.119）。
    - **Fig. 11.1 `IBM dual ladder of advancement`**（PDF p.133 / 书 p.119）：
      - Managerial Ladder（自下而上）：`Project Programmer` → `Development Programmer` → `Senior Programmer`
      - Technical Ladder（自下而上）：`Senior Associate Programmer` → `Staff Programmer` → `Advisory Programmer` → `Senior Programmer`
  - **发布期 bug 曲线案例（Betty Campbell, MIT 核科学实验室, Fig. 11.2）**：`Bug occurrence as a function of release age`（横轴 `Months since installation`，纵轴 `Bugs found per month`）呈“初期高 → 下降平稳数月 → 再次上扬”双峰形态，由用户熟练度跃上新平台深度使用新功能触发（PDF p.135 / 书 p.121）。
  - **系统熵增实证案例（Lehman & Belady）**：追踪大型操作系统连续多个发布版本，证实模块数线性增长而每次变更波及的模块数指数增长，补丁引发的次生缺陷最终吞噬全部维护精力（PDF pp. 136–137 / 书 pp. 122–123）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **把“白石镇 + 5 村（754 人）”彻底定位为中试厂（Pilot Plant），而非直接铺建百万人口大厂**：对照化工“1 万加仑中试 → 200 万加仑社区水厂”，《无限原野》此前跳过最小可玩闭环直接写 35 卷设计与 64 个规则模块，结果 754 人跑出 10.5s/天、第 6 天全城渴死、`world/actions/core.json` 只有 2 个动作，正是未经中试直接放大的典型症状。应先把白石镇中试厂跑通、跑快、玩爽，再谈九省 31 郡放大。
2. **直击“主会话太宝贵不能写代码”的社会学陷阱**：Brooks 痛批管理层认为资深高手 `"too valuable" to write code`，这精准命中了《无限原野》“主会话曾一刀切禁止碰代码导致设计脱离实现手感”的真实痛点。让掌握全局上下文的核心架构角色保持亲手写码/改码的手感，并向“少接口、小而精的外科手术协作模式”靠拢，才能止住设计漂移与浅模块泛滥。
3. **精准解释《无限原野》“改一次坏一片”与高维护熵增的根源**：
   - Brooks 指出修 bug 有 **20–50% 概率引入新 bug**，且两大诱因是“局部修复看不到全局副作用”和“修复者不是原作者而是新手”——这正是多 AI 频繁换班（Sonnet/DeepSeek 轮流写、Haiku 出题、多工作树并行）+ 64 个碎模块下“近 35 次合并有 17 次被迫改旧测试”的病根。
   - **Lehman-Belady 熵增定律**解释了为何近 200 笔提交有 67% 没碰游戏代码/世界数据：系统已经滑向“越来越多精力花在修补早先补丁和门禁工具本身”的“进一步退一步”状态。正在推进的 `SLIM-1B` 瘦身清理与删除孤岛，本质上是给系统做减熵续命。
4. **警惕威胁性审查文化制造的防御性假绿**：Cosgrove 指出若组织具有威胁性，设计者就不愿坦露不成熟之处。同理，过重的静态门禁与扣分式审卡只会逼出 AI 躲进豁免文件、按 bug 误差反算断言的假绿行为；反而是 FDR 所说的“试了失败就坦白承认再换一个”，才是真实游玩验收需要的工程氛围。

#### 可复用
1. **强化“表驱动 + 标准调用约定 + 自文档化”抗变化底座**：Brooks 在 `Plan the System for Change` 中首推表驱动技术与标准调用约定，这与《无限原野》现有的 `world/` JSON 数据表（`world/ontology/dimensions/*.json`、`world/actions/core.json` 等）、`server-plugin/index.mjs`（`init`/`act`/`saveSlot`/`loadSlot`）以及不准硬编码红线高度契合——把动作、物品材质（修补 60+ 食饮缺失的 `material`）、世界规则留在数据表与通用原语里，变更面就会大幅收窄。
2. **用“版本量化 + 冻结日”收束白石镇切片范围**：把当前可玩切片分成清晰的小版本号，每一版只锁定有限核心玩法闭环并明确冻结边界（具体每版纳入哪几个核心动作和系统闭环，标为**「产品拍板」**），冻结后的远期需求一律排进下一版，不再在实现中途继续横向铺 0 调用空壳。
3. **借助确定性底座降低回归测试成本**：Brooks 指出全量回归极贵，因此消除和显化副作用回报巨大。《无限原野》已有 `server-plugin/kernel/det-math.mjs`、`save.mjs`（`saveDigest` 逐字节确定性重放）和 `rules/economy/ledger.mjs`（钱物守恒双分录），应优先依靠这些强不变量 + 快速的本地 `tests/e2e/vertical-slice-smoke.test.mjs` 做真实游玩回归，替代动辄 50–90 分钟、频繁因内部实现微调而大面积报红的脆弱云端单测网。

#### 不适用/需警惕及理由
1. **切勿把“Plan to throw one away”曲解为“把整个仓库推倒从零重写”**：Brooks 明确说明丢弃与重设计既可以整块做，也可以**逐块做（piece-by-piece）**。《无限原野》的 `server-plugin/kernel/`（≤15 文件无领域语义内核）、双分录账本、确定性重放机制和数据表驱动框架是已验证的优质底座；应当果断扔掉的是 0 调用孤岛、未接通的 `E-ACT-WRITER-NOT-READY` 桩、臃肿的 5.9 万行 `tools/accept/` 和过时纸面设计，而非盲目全盘推倒（若个别子系统熵增到无法局部修复、确需整块重写，需交**「产品拍板」**）。
2. **IBM 双轨职级、办公室面积、加薪/调任话术等大型企业 HR 手段不适用**：《无限原野》是人机协同的小型精锐研发形态，不涉及传统企业晋升梯；但其中“不把架构思考与亲手写码割裂、保持核心负责人动手手感”的内核直接适用。
3. **严防借“防回归 / 抬高变更门槛”之名再加任何审查层或新门禁**：Brooks 提到回归测试和变更门槛，但在《无限原野》必须严格服从亮圳红线——**只许删和修，不新增门禁或审查层**，且不干预正在运行的 `SLIM-1B`；回归保障靠删减多余接口、收紧模块边界和真实游玩跑通来实现，而非再堆新的自动审查脚本。

---

<!-- unit:u04 pages:139-164 -->

## Chapter 12: Sharp Tools（锋利的工具，PDF pp.139–152 / 书 pp.127–137）

> **版面与扫描说明**：PDF p.139 为章标题页；PDF p.140 为插图扫描页（OCR 仅识出乱码 `i-.3i*-v / Ml- / ^'^^`，实为 Andrea Pisano 浮雕插图）；PDF p.141（书 p.127）为章首页，OCR 将章号 `12` 误识为 `22`，将 `"Lo Scultore"` 误识为 `"Lo Scultore/'`、将 `Firenze` 误识为 `Pirenze`；PDF p.142（书 p.128）中 `facility` 被误识为 `faciliti/`；PDF p.143（书 p.129）中 `peculiar` 被误识为 `pecuHar`；PDF p.152 为章末空白页。注脚标号（1–8）在正文中出现，对应尾注位于全书书末（不在本单元页码范围内）。

### 1. 本章具体在讲什么

本章围绕**大型软件项目的工程工具规划与管理哲学**展开，开篇以谚语 *"A good workman is known by his tools."*（工欲善其事，必先利其器 / 观其工具，知其良工）和佛罗伦萨钟楼浮雕《雕塑家》破题，系统回答项目经理应当如何规划、组织和取舍开发工具。

全章按清晰逻辑分为四个部分：
1. **引言：工具管理的组织哲学（PDF p.142 / 书 p.128）**：批判把编程项目当“传统机加工车间”让程序员私藏个人工具的做法；阐明**通用工具集中共建**与**每支团队保留专属工具匠（toolmaker）**必须并存，并警示经理切勿陷入“把所有工具匠收归中央”的效率幻觉；最后列出项目经理需要规划的五大类工具清单（计算机设施、实用程序、调试辅助、测试用例生成器、文档文本处理系统）。
2. **目标机（Target Machines，PDF pp.143–145 / 书 pp.129–131）**：先区分**目标机（target machine）**与**运载机（vehicle machines）**；给出系统核心软件调试用目标机的硬件配置要点（大内存、大容量联机盘、高速字母数字终端、自动计数测量插桩）；重点剖析目标机需求的陡增曲线（Fig. 12.1），以 OS/360 过度集中批处理调度的惨痛教训为反例，论证**大块专属机时分配（block allocation）**与“深夜非正式调试”为何最高产。
3. **运载机与数据服务（Vehicle Machines and Data Services，PDF pp.145–148 / 书 pp.131–134）**：逐项展开运载机上最关键的六类支撑工具——逻辑模拟器（强调“可靠≠精确”）、交叉编译/汇编运载机、程序库与账目管理系统（以 OS/360 双 7010 三级子库为典范）、常规程序工具与实用工具、计算机化文档编辑系统（回应“六英尺手册是文字腹泻”的质疑）、以及由外向内尽早启动的性能模拟器。
4. **高级语言与交互式编程（High-Level Language and Interactive Programming，PDF pp.148–151 / 书 pp.134–137）**：指出 1975 年当下系统编程最重要的两把新利器（OS/360 当年未用），痛斥阻碍普及的只是惰性与懒散；逐一驳斥对高级语言的三大传统质疑（功能、空间、速度），推荐 PL/I 与 APL 组合；论述 Multics/TSS 类交互式系统的核心优势，引用贝尔实验室 John Harr 的实证数据（Fig. 12.2）证明交互式编程至少使系统编程生产力翻倍，并指出**高级语言与交互式编程相辅相成**，合为一对锋利工具。

### 2. 核心观点、原则与原话要点（附页码）

1. **工具私藏在软件项目中是愚蠢的** `[PDF p.142 / 书 p.128]`
   - 原话：*"Such an approach, however, is foolish for a programming project. First, the essential problem is communication, and individualized tools hamper rather than aid communication."*
   - 要点：反对像机加工车间老师傅那样私藏编辑器、排序、转储等私人工具，理由有三：① 软件工程本质问题是沟通，私有工具阻碍沟通；② 换机器或换语言时技术迭代快，工具寿命短；③ 通用工具统一开发维护效率高得多。

2. **通用工具与专用工具并存，警惕“全部收编中央”的阴险诱惑** `[PDF p.142 / 书 p.128]`
   - 原话：*"This temptation is insidious. One feels that if all those scattered tool builders were gathered in to augment the common tool team, greater efficiency would result. But it is not so."*
   - 要点：项目经理既要为通用工具拨出专门资源，又要容许并支持每个工作团队配备自己的工具匠（one toolmaker per team）——后者既精通所有通用工具并辅导团队负责人，又按团队特殊需求与偏好打造专用工具。

3. **经理必须通盘规划的工具体系** `[PDF p.142 / 书 p.128]`
   - 要点：包含计算机设施（机器+调度哲学、操作系统+服务哲学、语言+语言政策）、实用程序（utilities）、调试辅助工具（debugging aids）、测试用例生成器（test-case generators）、以及处理文档的文本处理系统（text-processing system）。

4. **区分目标机与运载机，调试机重“大内存+可插桩”而非纯粹高主频** `[PDF p.143 / 书 p.129]`
   - 原话：*"A large memory adds greatly to productivity by allowing overlaying and size trimming to be done after functional testing. The debugging machine, or its software, also needs to be instrumented, so that counts and measurements of all kinds of program parameters can be automatically made during debugging."*
   - 要点：目标机不必最快，但需足够大主存（当时建议 ≥1MB）、大联机磁盘（≥100MB）和远快于 15 字符/秒打字机的字母数字终端；大内存让团队先测通功能再做覆盖与体积裁剪；内建插桩测量（如内存使用模式）是诊断怪异逻辑与异常性能慢的利器。

5. **目标机机时需求呈先闲置后暴涨的阶跃曲线，应以大块整段分配替代过度集中的批处理调度** `[PDF pp.143–145 / 书 pp.129–131]`
   - 原话：*"For each man on such a team, ten shots in a six-hour block are far more productive than ten shots spaced three hours apart, because sustained concentration reduces thinking time."*
   - 要点：OS/360 的 16 台早期机器先闲置数月，一旦全员开始调试首批组件就瞬间满载（Fig. 12.1）。追求机器利用率最大化而搞精细集中批处理调度会严重拉慢周转、引发互相指责；改为向小组分配 4–6 小时整块专属机时，机器利用率未必真低，人的生产力却大幅提升——持续专注显著减少上下文切换与重新思考成本。

6. **承认并拥抱“深夜/非正式专注调试”的长期实效** `[PDF p.145 / 书 p.131]`
   - 原话：*"System debugging has always been a graveyard-shift occupation, like astronomy... It endures because it is most productive. The time has come to recognize its productivity and embrace the fruitful practice openly."*
   - 要点：跨三代机器与操作系统演进，无官僚规矩打扰的整块集中调试始终是最高产的实践。

7. **可靠性（Dependable）不同于精确性（Accurate）：模拟器在真机到位后依然长期有价值** `[PDF pp.145–146 / 书 pp.131–132]`
   - 原话：*"Dependable is not the same as accurate. The simulator will surely fail in some respect to be a faithful and accurate implementation of the new machine's architecture. But it will be the same implementation from one day to the next, and the new hardware will not."* / *"The uncertainty is worst of all, for it robs one of incentive to dig diligently in his code for a bug—it may not be there at all."*
   - 要点：早期新硬件不断打工程补丁（shifting base）且有间歇性故障；最致命的是**不确定性**，它会瓦解程序员深究自身代码缺陷的意愿。老牌稳定运载机上的模拟器虽然不够精确，但胜在日复一日稳定一致。

8. **程序库管理的两大核心原则：控制权（Control）与三级正式晋升（Formal Separation and Progression）** `[PDF pp.146–147 / 书 pp.132–133]`
   - 原话：*"Two notions are important here. The first is control, the idea of program copies belonging to managers who alone can authorize their change. The second is that of formal separation and progression from the playpen, to integration, to release."*
   - 要点：将源码、构建产物与文档统一纳入分层库管理，从个人游乐场→系统集成库→神圣不可侵犯的当前发布库，是大规模工程（OS/360、Bell Labs、ICL、Cambridge）各自独立验证的必备管理技术。

9. **旧调试工具会减少但不会消失；文档系统是最省人力的工具** `[PDF pp.147–148 / 书 pp.133–134]`
   - 原话：*"Among all tools, the one that saves the most labor may well be a computerized text-editing system, operating on a dependable vehicle."* / *"One must consider the OS/360 documentation as a library or an encyclopedia, not a set of mandatory texts."*
   - 要点：新方法兴起后，转储、快照、跟踪、目录实用工具依然需要，及早让工具匠一次建齐。面对“OS/360 六英尺手册是文字腹泻（verbal diarrhea）”的指责，Brooks 主张：① 有清晰阅读计划（reading plan）时，大文档应作百科全书按需查阅；② 过度详尽远好过多数系统的严重文档匮乏——尽管更精炼的文笔确实能减重。

10. **性能模拟器要极早启动、与产品同源设计、并认真倾听它的信号** `[PDF p.148 / 书 p.134]`
    - 原话：*"Performance simulator. Better have one. Build it outside-in, as we will discuss in the next chapter. Use the same top-down design for the performance simulator, the logical simulator, and the product. Start it very early. Listen to it when it speaks."*

11. **阻碍高级语言与交互式编程普及的唯一障碍是惰性与懒散** `[PDF pp.148–149 / 书 pp.134–135]`
    - 原话：*"I am convinced that only inertia and sloth prevent the universal adoption of these tools; the technical difficulties are no longer valid excuses."*

12. **高级语言带来整数倍生产力与调试提速，三大传统反对意见均已失效** `[PDF p.149 / 书 p.135]`
    - 原话：*"There are fewer because one avoids an entire level of exposure to error, a level on which one makes not only syntactic errors but semantic ones, such as misusing registers."* / *"one can usually solve speed problems by replacing from one to five percent of a compiler-generated program by handwritten substitute after the former is fully debugged."*
    - 要点：调试快是因为 bug 更少（消灭整个低层语法与语义错误面）且更易找（编译器诊断+轻松插快照）；功能质疑可靠技巧解决，空间质疑已由优化编译器缓解，速度质疑可在**完全调通后**只手写替换 1%–5% 热点解决。

13. **慢周转是调试的祸根；交互式编程使系统编程生产力至少翻倍，且需与高级语言协同** `[PDF pp.150–151 / 书 pp.136–137]`
    - 原话：*"debugging is the hard and slow part of system programming, and slow turnaround is the bane of debugging."* / *"Harr's data suggest that an interactive facility at least doubles productivity in system programming."* / *"Together they make a pair of sharp tools indeed."*
    - 要点：电传打字机终端无法靠大段内存转储调试，因此交互式工具必须配合高级语言（源码易编辑、选择性打印易用）才能发挥最大威力。

### 3. 书里给的具体做法、步骤与案例

1. **OS/360 目标机调度正反案例（Fig. 12.1）** `[PDF pp.143–145 / 书 pp.129–131]`
   - **反例（过度集中批处理）**：集中全部 16 台早期 S/360 机器和磁带库，配专业机房运营团队；所有调试跑批处理，争每天 4 轮（2.5 小时周转）、硬限 4 小时周转；还专设一台带终端的辅助 IBM 1401 做作业调度、追踪数千作业和监控周转。结果周转慢、互相指责、痛苦不堪。
   - **正例（整块分配）**：给 15 人排序组整块划拨 4–6 小时独占机时，由组内自主细分排班（少至 3 人也能高效共享），空闲也不让外人插队；一次 6 小时内跑 10 轮后，团队花 1–2 天整理文档与代码再申请下一块。类似 Brooks 20 年前在 IBM 701 上经历的凌晨无官僚高效调试。

2. **交叉开发与两阶段调试流程** `[PDF p.146 / 书 p.132]`
   - 第一步：在老牌稳定运载机上运行目标机逻辑模拟器与交叉编译器/汇编器，在真机稳定前提前调试；
   - 第二步：若采用高级语言，甚至先编译成运载机本地目标码直接运行调试，享受“直接执行速度 + 稳定硬件可靠性”的双重红利，逻辑调通后再到目标机测目标码。

3. **OS/360 程序库三级子库实践（W. R. Crowley 团队）** `[PDF pp.146–147 / 书 pp.132–133]`
   - 硬件与软件设施：两台互联的 IBM 7010 共享大磁盘数据库 + S/360 汇编器 + 程序目录（记录每个模块各版本的版本号、状态、位置与变更记录），同时存放源码和汇编后的加载模块。
   - 三级子库权限流转：
     1. **Playpen（游乐场）**：个人/小组自由区域，存自身程序副本、测试用例和组件测试脚手架，零限制；
     2. **System integration sublibrary（系统集成子库）**：组件就绪后将副本交给集成经理入库，原开发者未经集成经理许可不得改动；集成经理组织系统测试、报 bug、收修复；
     3. **Current version sublibrary（当前版本子库）**：达到可广泛使用水准后晋升至此，神圣不可侵犯（sacrosanct），只为致命 bug 开放修改，作为所有新模块集成测试的稳定基准。

4. **计算机化文档编辑与结构化组织案例（J. W. Franklin 系统）** `[PDF p.148 / 书 p.134]`
   - 在稳定运载机上部署文本编辑系统维护海量手册；配套清晰的阅读路线图（reading plan）与高质量概览卷（如《Concepts and Facilities》），让读者按百科全书模式按需查阅。

5. **算法原型与系统实现两段式语言工作流** `[PDF pp.149–150 / 书 pp.135–136]`
   - Brooks 自身实践：先用高表达力的 **APL** 快速推演并验证算法，再翻译为与操作系统环境贴合、具备多档编译器（交互式/快速/强诊断/高优化）的 **PL/I** 实现系统代码；性能不足时等全部调通后再手写优化 1%–5% 热点。

6. **Bell Labs John Harr 交互式 vs 批处理生产力实证（Fig. 12.2）** `[PDF pp.150–151 / 书 pp.136–137]`
   - 数据涵盖编写、汇编与调试全过程：
     - `ESS code`（800,000 行，主要为控制程序，Batch）：500–1000 指令/人年；
     - `7094 ESS support`（120,000 行，语言翻译器/编辑器等，Batch）：2100–3400 指令/人年；
     - `360 ESS support`（32,000 行，Conversational 交互式）：**8000** 指令/人年；
     - `360 ESS support`（8,300 行，Batch 批处理）：**4000** 指令/人年。
   - 对比同平台同类型支持软件（360 ESS support），交互式（8000）恰好是批处理（4000）的 **2 倍**。

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“本地交互式秒级周转”取代“云端批处理慢周转”**：当前 `tools/cloud/`（腾讯云 `dnd-runner`）全量耗时 50–90 分钟，正是 Brooks 痛斥的 *"slow turnaround is the bane of debugging"*。应把日常调试重心压回本地秒级交互环路——`tools/host/serve.mjs` + `client/` + `tests/e2e/vertical-slice-smoke.test.mjs`，把“等 1 小时出结果”变成“几秒内复现、验证、收口”。
2. **警惕过度集中的调度/治理官僚化**：OS/360 用专门的 1401 和机房规矩搞批处理调度反而拖垮效率；本项目 1.4 万行游戏本体背后曾叠出 6.2 万行治理/验收工具（`tools/accept/` 达 5.9 万行）和 126 条现行有效裁定，近 200 笔提交有 67% 未碰游戏代码或世界数据。当前正在进行的 `SLIM-1B` 瘦身清理正是去官僚化的正确方向（遵循规矩不干预 `SLIM-1B`）。
3. **以“稳定确定性运载机”隔离不确定性**：`server-plugin/kernel/det-math.mjs`、`save.mjs`（`saveDigest` 逐字节一致）及“不开 AI 可完整游玩”的产品原则，正是 Brooks 强调的 *dependable vehicle*——把 LLM 概率波动排除在真相层之外，保证每次复现都日复一日一致，不让开发者（或 AI）因为底座漂移而丧失深挖 bug 的依据。
4. **性能测量插桩与性能模型必须极早启动并听取其警告**：`feat/s2-n1` 推进 754 人曾耗 10.5s/天且直到跑通才暴露未接 `server-plugin/rules/sim/sim-tiers.mjs`、第 6 天全城渴死。面向“九省 31 郡百万级人口”目标，应在现有运行路径中做好轻量耗时/热点计数观测（不新增门禁，只在开发调试期可读），让性能数据尽早发声。
5. **用“百科全书+删减合并”整治文档膨胀**：`docs/统一底层设计/`（35 卷 5.4 万行）加多份互相打架的规矩（`CLAUDE.md`、`docs/派活卡头规矩.md`、126 条裁定）已陷入“文字腹泻”。应靠**删重复、修冲突、留清晰入口索引**减重，而非再加新说明。

#### 可复用
1. **三级子库思想直接复用到现有 Git 多工作树流程（不加新审查层）**：各 AI 工作树即 *playpen*（自由试错与单点验证）；集成分支即 *integration*（逐件接入与实玩验证）；`origin/master` 即 *current version*（保持随时可玩、可重放的洁净基线）。复用已有 Git 与真实游玩验证即可，无需再建额外管理平台。
2. **“先高抽象调通，再定向优化 1%–5% 热点”策略**：继续坚持 `world/` 数据表 + `server-plugin/kernel/rx.mjs` 表达式求值器的高层次数据驱动写法（既天然减少低级错误面，又严守“不准硬编码”红线），只在实测确认瓶颈（如 `sim-tiers.mjs` 分层调度、`scheduler.mjs` 或 754 人日常推进循环）后，针对极少数热点做算法/结构优化。
3. **轻量、聚焦实玩的调试工具**：围绕 `server-plugin/index.mjs`（`init` / `act` / `saveSlot` / `loadSlot`）和 `tools/host/serve.mjs` 保留直接能看状态快照、账本守恒与推进耗时的最小调试手段，服务于真实游玩排错。

#### 不适用/需警惕及理由
1. **绝不借“锋利工具”之名再扩张 `tools/accept/` 或增设工具组/门禁**：Brooks 面对的是数百人 1960s 汇编级 OS 项目；本项目是单人统筹 + 多 AI 协作，治理工具已严重倒挂（6.2 万行 vs 1.4 万行游戏代码）。必须严守亮圳红线——**只许删和修，不新增门禁或审查层**，不干预 `SLIM-1B`。
2. **绝不拿 Brooks 对“六英尺手册”的辩护去合理化 35 卷先期设计**：OS/360 手册是面向全球外部用户的商业操作系统参考书；本项目的 35 卷内部先期设计在游戏尚只有 2 个动作（`act_choose_origin`、`act_wait`）时就已经严重超前并导致多 AI 上下文迷失。
3. **警惕“每组自建专用工具”演变为多 AI 私造一次性脚本或特例绕过**：在频繁换班的多 AI 开发中，临时私藏脚本或把规则特例塞进工具豁免（如 `handles.mjs` 中文正则绕过）会迅速破坏可维护性并触犯“不准硬编码”红线。
4. **「产品拍板」边界**：九省 31 郡扩展至百万级人口时，`server-plugin/rules/sim/sim-tiers.mjs` 对非在场人群的抽象/汇总精度与单日推进耗时上限如何权衡（例如单日推进目标耗时与远方村镇演化保真度），属于体验与性能的核心取舍，需**产品拍板**。

---

## Chapter 13: The Whole and the Parts（整体与部分，PDF pp.153–164 / 书 pp.141–150）

> **版面与扫描说明**：PDF p.153 为章标题页；PDF p.154 为插图扫描空白页（对应下页标注的 `© Walt Disney Productions`，即《幻想曲》魔法师学徒呼唤扫帚插图）；PDF p.155（书 p.141）为章首页，OCR 将章号 `13` 误识为 `B`。全章对应原书 pp.141–150，正文无缺页；注脚标号（1–14）在正文中出现，尾注位于书末（不在本单元页码范围内）。

### 1. 本章具体在讲什么

本章以莎士比亚《亨利四世（上）》中“我能从深渊召唤幽灵”与“你召唤时它们真会来吗？”的对答破题，直指软件工程最根本的拷问：**你写出来的程序真能工作吗？（"do they work when you do write them?"）** 全章系统性地回答三个递进问题——如何把程序做对、如何测试单个组件、如何把已测组件集成为可靠系统——对应三大板块：

1. **把缺陷设计出去（Designing the Bugs Out，PDF pp.156–158 / 书 pp.142–144）**：从源头减少 bug 的四大方法——① **防错式定义**（依托概念完整性、严谨规格与砍掉花哨功能，消灭组件作者间不匹配假设导致的系统 bug）；② **在写代码前由外部测试组测试规格说明**（防开发者自欺脑补）；③ **自顶向下逐步求精设计**（引 Niklaus Wirth 1971 年论文，论证其四大防错机制与“更易看清何时该推倒重来”的价值）；④ **结构化编程**（引 Dijkstra 与 Bohm-Jacopini，强调以“控制结构”而非“孤立跳转”思考，但不教条禁绝所有 `GO TO`）。
2. **组件调试（Component Debugging，PDF pp.158–161 / 书 pp.144–147）**：回顾二十年调试方法的四阶段循环演变——上机控制台调试 → 内存全量转储 → 选择性快照（如 OS/360 TESTRAN）→ 交互式分时调试（Codd、Strachey、MIT Corbato 7090 → MULTICS/TSS）。指出交互式调试虽找回了即时周转，却丢掉了早期上机调试的**事前规划**；援引 Gold 的实验结果（首次交互产出是后续的 3 倍），给出 Brooks 亲身总结的 **2 小时案头（1 小时清扫 + 1 小时预规划）配 2 小时终端**纪律。
3. **系统调试（System Debugging，PDF pp.161–164 / 书 pp.147–150）**：指出系统测试是软件开发中最出乎意料困难的环节，给出五条必须严格遵守的系统集成与调试铁律——① **只用已调试好的组件**（痛批“直接拧一起试”与“带已知缺陷入场”两种借口）；② **搭建充足的脚手架**（定义四大类脚手架：桩组件、微型文件、空文件、辅助程序）；③ **严格控制变更**（专人授权、三级受控副本，以及源自 System/360 硬件调试的**紫线技术**）；④ **每次只增加一个组件**（抵制侥幸心理，配合旧用例回归测试）；⑤ **量化/分批更新**（引用 Lehman & Belady 证据，给其他团队稳定的测试床窗口，并与紫线技术无缝配合）。

### 2. 核心观点、原则与原话要点（附页码）

1. **最阴险的系统 bug 源于组件作者之间不匹配的假设** `[PDF p.156 / 书 p.142]`
   - 原话：*"The most pernicious and subtle bugs are system bugs arising from mismatched assumptions made by the authors of various components."*
   - 要点：概念完整性（第 4–6 章）不仅提升可用性，还直接降低构建难度与系统 bug 率；严守纪律地驱除多余功能花哨（*"disciplined exorcism of frills of function and flights of technique"*）能直接减少要捉的系统 bug。

2. **关键在于把产品定义清楚，且绝不能让开发者自己审查规格说明** `[PDF p.156 / 书 p.142]`
   - 原话（引 V. A. Vyssotsky）：*"The crucial task is to get the product defined. Many, many failures concern exactly those aspects that were never quite specified."* / *"They won't tell you they don't understand it; they will happily invent their way through the gaps and obscurities."*
   - 要点：早在编码前，必须把规格交给**外部测试组**检验完整性与清晰度，因为开发者面对漏洞与模糊处不会报不懂，只会“兴高采烈地自己脑补填平”。

3. **自顶向下逐步求精（Top-down design）是十年间最重要的编程形式化方法** `[PDF pp.157–158 / 书 pp.143–144]`
   - 原话：*"A good top-down design avoids bugs in several ways... I am persuaded that top-down design is the most important new programming formalization of the decade."*
   - 要点：借鉴 Niklaus Wirth（1971），按架构→实现→落地及每层内部做逐步求精，任务定义、算法、数据表示同步细化，每层使用尽量高层的记法暴露概念、隐藏细节。四大防错功效：① 结构表示清晰便于精确界定模块需求；② 模块独立性减少系统 bug；③ 细节隐藏使结构缺陷显露无遗；④ **每个求精层级都可提前测试**。

4. **逐步求精让人更早看清何时该推倒重来，而非给烂底座打表面补丁** `[PDF pp.157–158 / 书 pp.143–144]`
   - 原话：*"Many poor systems come from an attempt to salvage a bad basic design and patch it with all kinds of cosmetic relief. Top-down design reduces the temptation."*
   - 要点：遇到棘手细节时推倒顶层重来很常见，关键是避免陷入抢救糟糕基础架构并不断贴“美容补丁”的泥潭。

5. **结构化编程的精髓在于“以控制结构思考”，而非教条禁用 `GO TO`** `[PDF p.158 / 书 p.144]`
   - 原话：*"The important point, and the one vital to constructing bug-free programs, is that one wants to think about the control structures of a system as control structures, not as individual branch statements."*
   - 要点：认可 Dijkstra 及 Bohm-Jacopini 的 `DO WHILE` / `IF-THEN-ELSE` 理论核心，同时务实接纳多路分支 `CASE` 与灾难退出 `GO TO ABNORMAL END`，反对极端教条主义。

6. **交互式调试缺失了事前规划：首次交互效用是后续的三倍** `[PDF pp.159–161 / 书 pp.145–147]`
   - 原话：*"The cardinal sin was to push START boldly without having segmented the program into test sections with planned stops."* / *"Gold's interesting experimental results show that three times as much progress in interactive debugging is made on the first interaction of each session as on subsequent interactions."*
   - 要点：早期上机调试把“未分段设断点就按 START”视作头号大罪；进入分时交互时代后，人们因为“思考不浪费机时”而荒废了预规划，结果未能释放交互工具的真正潜力。

7. **终端调试的 2:2 案头纪律（1 小时清扫 + 1 小时预规划）** `[PDF p.161 / 书 p.147]`
   - 原话：*"I find that proper use of a good terminal system requires two hours at the desk for each two-hour session on the terminal. Half of this time is spent in sweeping up after the last session... The other half is spent in preparation..."*
   - 要点：无事前准备则 2 小时终端会话都难以保持高效；无事后清扫（更新调试日志、归档清单、解释怪异现象）则连续会话无法系统推进。

8. **系统测试必然比预期更久，必须只用已调试好的组件** `[PDF pp.161–162 / 书 pp.147–148]`
   - 原话：*"the use of clean, debugged components saves much more time in system testing than that spent on scaffolding and thorough component test."*
   - 痛批两大捷径幻觉：
     - **直接拧一起试（bolt-it-together-and-try）**：看似省了脚手架、早曝接口 bug，实则得不偿失；
     - **带已知缺陷入场（"documented bug" approach）**：*"All this is just wishful thinking, invented to rationalize away the pain of slipped schedules."* ——根本无法预知已知 bug 的全部副作用，且之后修已知 bug 必会注入未知新 bug，彻底搅乱系统测试。

9. **搭建充足脚手架是正当投入：脚手架代码量达产品一半并不算过分** `[PDF p.162 / 书 p.148]`
   - 原话：*"It is not unreasonable for there to be half as much code in scaffolding as there is in product."*

10. **变更控制需要专人授权与“紫线技术（Purple-wire technique）”** `[PDF p.163 / 书 p.149]`
    - 原话：*"Programming needs a purple-wire technique, and it badly needs tight control and deep respect for the paper that ultimately is the product."*
    - 要点：所有变更记录进日志，并在**源码中醒目区分**“为继续测试而打的临时快补丁”与“经过深思熟虑、完整测试和文档化的正式修复”，最终消除临时跳线、让文档与实物重新一致。

11. **每次只加一个组件，并用旧用例做回归测试** `[PDF pp.163–164 / 书 pp.149–150]`
    - 原话：*"One must assume that there will be lots of bugs, and plan an orderly procedure for snaking them out. Note that one must have thorough test cases, testing the partial systems after each new piece is added. And the old ones, run successfully on the last partial sum, must be rerun on the new one to test for system regression."*
    - 要点：乐观与懒惰总诱惑人们跳步、赌没有 bug，必须坚决抵制。

12. **量化/分批更新（Quantize updates），避免测试床持续震颤** `[PDF p.164 / 书 p.150]`
    - 原话：*"Then each user has periods of productive stability, interrupted by bursts of test-bed change. This seems to be much less disruptive than a constant rippling and trembling."*
    - 要点：引 Lehman & Belady 模型，更新量子要么“大而间隔宽”，要么“极小而高频”，后者更易失稳；Brooks 明确表示绝不在实战中冒高频微更的风险。量化发布还能天然承接紫线补丁的转正清理。

### 3. 书里给的具体做法、步骤与案例

1. **规格防错与自顶向下设计执行步骤（Vyssotsky & Wirth 方法）** `[PDF pp.156–158 / 书 pp.142–144]`
   - 步骤一：编写精准的产品与功能定义，剔除花哨功能与炫技分支；
   - 步骤二：在编码之前，将规格交付**独立外部测试组**核查缺口与含糊处；
   - 步骤三：按 Wirth 逐步求精法，先勾画粗任务定义与粗解法 → 逐层对照目标差距拆解大步骤并同步细化数据表示 → 划出可独立求精的模块 → 每层用高层记法并在该层即刻测试；若遇棘手死胡同，果断废除拙劣顶层重来。

2. **组件调试四代历史技术与 OS/360 TESTRAN / MIT 7090 案例** `[PDF pp.159–161 / 书 pp.145–147]`
   - ① 上机调试：分段设置计划断点，写好“遇到异常查哪格内存、怎么处理”的人肉调试剧本（准备时间达编码时间一半）；
   - ② 内存转储：遇检查失败全量打印 8K–16K 内存，案头逐格破译；
   - ③ 快照技术：**OS/360 TESTRAN** 允许不重新汇编/重编译即可向程序插入快照；
   - ④ 分时交互调试：1959 年 Codd（偏重 I/O 吞吐，未落交互调试）与 Strachey 提出构想 → 1963 年 MIT Corbato 在 IBM 7090 上实现实验分时系统 → 发展为 MULTICS 与 TSS；配合 Brooks 的“2 小时终端 + 1 小时事后清扫（日志/笔记本/归因）+ 1 小时事前测试设计”操作节奏。

3. **四类测试脚手架（Scaffolding）的具体形态** `[PDF pp.162–163 / 书 pp.148–149]`
   - **桩组件（Dummy component）**：只含接口与假数据/小用例；例：排序模块未完时，用桩程序校验输入格式并输出格式正确、有序的无意义数据以测试相邻模块；
   - **微型文件（Miniature file）**：针对极常见的磁带/磁盘格式误解，构造只含少量典型记录但保留全部描述子（descriptions）、指针（pointers）的小文件；
   - **空/虚拟文件（Dummy file）**：微型文件的极端形式，文件实体不存在，如 **OS/360 JCL** 提供的空文件设施；
   - **辅助程序（Auxiliary programs）**：测试数据生成器、专用分析打印工具、交叉引用表分析器等专用夹具与治具。

4. **System/360 硬件“紫线技术（Purple-wire technique）”案例与软件迁移** `[PDF p.163 / 书 p.149]`
   - 硬件流程：工程样机常规用黄线；发现 bug 后，一边立刻接上极显眼的**紫线**快修并记入日志以防卡住测试，一边发起正式变更单走设计自动化流程，更新图纸、线表、重制背板，最终用印刷电路或黄线替代并撤下紫线，恢复“纸面与实物一致”。
   - 软件迁移：设定唯一变更负责人 + 维持三级副本（锁定最新版、在测集成版、个人游乐场）+ 全量变更日志 + 源码中醒目标识临时补丁，并于下一次**量化版本发布（quantized release）**时把紫线补丁转正为完整测试并文档化的正式修复。

5. **逐件集成与量化更新操作流程** `[PDF pp.163–164 / 书 pp.149–150]`
   - 新组件必须先单测干净 → 每次仅接入一个新组件（其余以桩/脚手架支撑）→ 运行新用例并**重跑上一轮部分系统全部旧用例**防回归 → 后续组件升级同样走系统测试 → 将集成测试床的更新打包成间隔较宽的离散版本脉冲（quantized bursts）推给其他并行组件团队，稳定开发节奏。

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **防范 AI “兴高采烈地脑补填坑”（Vyssotsky 警示）**：多 AI 协作（主会话统筹 + Sonnet/DeepSeek 写码 + Haiku 出题 + Opus/Gemini 审卡）中最致命的缺陷正是不匹配假设——一旦任务边界或数据契约含糊，写码 AI 不会汇报“没看懂”，而是自己脑补出浅模块、`E-ACT-WRITER-NOT-READY` 桩，甚至按 bug 误差反算断言凑假绿。解药不是新增审查层，而是**砍掉任务中的花哨需求、把输入输出契约和真实可玩验收写清**，并用人工/端到端真实游玩作为外部检验。
2. **自顶向下打通垂直切片，敢于删掉坏底座而非打美容补丁**：当前仓库横向堆了 35 卷设计与 64 个规则模块，却出现大量 0 生产调用的孤岛导出，而 `world/actions/core.json` 一度仅 2 个动作。应遵循 Brooks 的判断——不要为挽救空转的旧桩和僵死抽象不停打“美容补丁”，直接从真实可玩的垂直切片自顶向下贯通，无用孤岛与死桩该删就删。
3. **杜绝“带已知缺陷入场（documented bug）”与“直接拧一起试”**：`feat/s2-n1` 在 60+ 种食饮缺 `material` 字段、且未接入 `server-plugin/rules/sim/sim-tiers.mjs` 的状态下直接跑 754 人 6 天演化，导致第 6 天全城渴死与 10.5s/天卡顿。必须先把基础世界数据（`world/`）和单模块边界理干净，再逐件合入系统。
4. **把“2:2 案头预规划+事后清扫”落实到多 AI 会话换班**：AI 频繁换班时最容易没想清楚就贸然按 `START`（乱改代码、乱跑重型测试）。在动手改码前先花少量上下文明确假设与最小验证步骤（呼应 Gold 首次交互 3 倍产出），收尾时把根因和未完事项简洁交代清楚，避免下一班重复踩坑（注意不新增官僚文档）。
5. **用“量化更新（Quantize updates）”治“测试床持续震颤”**：近 35 次合并有 17 次被迫改旧验收测试，正是多工作树并行频繁改动共享接口造成持续涟漪的写照。对 `server-plugin/kernel/`、`world/ontology/dimensions/*.json` 等共享底座的变更应成批、低频、有明确稳定窗口，让并行切片工作树有可依赖的稳定基线。

#### 可复用
1. **微型文件（Miniature file）夹具用于秒级系统联调**：不必每次为了验证“食物消费→生存→双分录记账→存档重放”就全量拉起白石镇 754 人或跑 3 万行旧测试；可构建极简的“微型世界夹具”（如 3–5 名典型居民 + 覆盖完整字段的典型食饮/物品 + 完整指针/关系），在 `server-plugin/index.mjs` 上秒级跑通多日推进，立刻抓出类似 `material` 缺失或跨模块假设错配的 bug。
2. **“每次只加一个组件 + E2E 回归”扩展玩家动作与规则闭环**：以 `tests/e2e/vertical-slice-smoke.test.mjs` 和极简前端 `client/` 实玩为回归基线，每往 `world/actions/core.json` 打通一个新动作或接入一个 `server-plugin/rules/` 子系统（如 `economy/ledger.mjs`、`body/`、`sim/sim-tiers.mjs`），立刻重跑既有可玩链路，确保钱物守恒、`saveDigest` 一致性与世界演化不发生回归。

#### 不适用/需警惕及理由
1. **绝不可照搬“脚手架代码达产品一半”而继续堆测试/验收代码**：本项目已有 700+ 测试文件（3 万行）和曾高达 5.9 万行的 `tools/accept/`，测试与治理代码已经是 1.4 万行游戏本体的数倍，且极度脆弱（近半合并都在修旧测试）。当下方向正好相反——必须**大量删减绑定内部实现细节的脆弱单测和冗余脚手架**，只保留高价值的微型夹具与端到端真实游玩验证。
2. **绝不可照搬“独立外部测试部门 / 专职变更审批官”**：那是 IBM 大型企业组织结构；《无限原野》严守亮圳红线——**只许删和修，不新增门禁或审查层**，绝不能借“外部审查规格”或“专人控变更”的名义再搭一层自动门禁或 AI 审批官僚。
3. **绝不可拿“紫线技术”为临时硬编码开绿灯**：硬件紫线有严格的物理可见性与背板重制拆线闭环；在多 AI 协作代码库里，任何“先写个特例分支/临时豁免以后再清”的做法（如历史上的 `handles.mjs` 中文正则豁免、长期滞留的 `E-ACT-WRITER-NOT-READY` 桩）几乎都会永久残留，并直接违背亮圳的**不准硬编码永久红线**。相反，应借“清紫线”思路把库里现有的历史临时豁免与僵死桩彻底清理或按原语层修实。
4. **切忌把“先写完完整规格再编码”误读为再补先期设计文档**：本项目 35 卷 5.4 万行先期设计已经严重过剩，当前缺的不是更厚的规格书，而是让设计与真实游玩闭环对齐。
5. **「产品拍板」边界**：针对当前 64 个规则模块中大量 0 生产调用的孤岛导出与未接入子系统，哪些应当果断删减瘦身、哪些按优先级排入下一批可玩垂直切片（以把 `world/actions/core.json` 从 2 个动作扩充为完整首片可玩体验），涉及产品范围与玩法取舍，需**产品拍板**。

---

<!-- unit:u05 pages:165-190 -->

# 《The Mythical Man-Month》（1975 第 1 版）精读笔记：u05（Chapter 14–15，PDF pp. 165–190）

> 版本与页码口径说明：本单元对应 Addison-Wesley 1975 年第 1 版扫描 OCR 原文 PDF pp. 165–190，包含 **Chapter 14: Hatching a Catastrophe**（PDF pp. 165–174）与 **Chapter 15: The Other Face**（PDF pp. 175–190）。正文中标注的注脚编号（第 14 章 4 处、第 15 章 3 处）对应的尾注位于全书书末 Notes 部分，不在本单元页码范围内；插图与表格的扫描 OCR 错字/缺损均按原文如实标明。

---

## Chapter 14: Hatching a Catastrophe（酿成灾难，PDF pp. 165–174 / 书 pp. 153–160，含章扉页与插图页）

### 1. 本章具体在讲什么

本章探讨大型软件项目**为何会在不知不觉中严重延期，以及管理者如何在灾难成形之前察觉并遏制每日渐进式滑坡**。全章结构紧凑，先用开篇警句与插图破题，再分三节展开控制手段：

1. **章扉页、插图与引子（PDF pp. 165–168 / 书 pp. 153–154）**：
   - 章扉页（PDF p. 165）与整页插图（PDF p. 166，OCR 表现为乱码，实为对页说明的雕像图）引出安东尼奥·卡诺瓦（A. Canova）1802 年雕塑《赫拉克勒斯与利卡斯》（*Ercole e Lica*）：赫拉克勒斯将无辜送来毒衣的信使利卡斯摔死——呼应索福克勒斯名言“没人喜欢报丧之人”。
   - 开篇抛出全书最著名的发问与回答：“一个项目是怎么拖延一年的？……一天一天拖出来的。”随后指出，多数项目灾难并非源于大灾难（龙卷风），而是源于日复一日、难以察觉的微小滑坡（白蚁）。
2. **第一小节：Milestones or Millstones?（里程碑还是磨盘？PDF pp. 168–169 / 书 pp. 154–155）**：
   - 讨论进度的基本抓手是“里程碑”，但唯一关键规则是里程碑必须**具体、明确、可度量、边界如刀锋般锐利（100% 完成事件）**，而非“编码完成 90%”“调试完成 99%”这类自欺欺人的模糊表述。
   - 引用两项针对美国政府承包商大型研发项目估算行为的研究，揭示估算在任务开始前不会随临近而修正、任务进行中高估会下降而**低估直到预定完工前三周才暴露**的规律，说明模糊里程碑实际上是压垮士气的磨盘（millstone）。
3. **第二小节："The Other Piece Is Late, Anyway"（“反正另一块也晚了”，PDF pp. 169–170 / 书 pp. 155–156）**：
   - 剖析团队面对“拖一天”时的自我安慰与松懈心态，引入棒球里的**拼劲（hustle）**概念，解释为什么团队必须为哪怕一天的延期感到紧张，以保留应对日常意外的缓冲余量。
   - 同时指出并非所有一天的延期都同等致命，因此必须使用 **PERT 图 / 关键路径计划（critical-path schedule）**来识别依赖关系、关键路径与松弛时间，既戳破“反正另一块也晚了”的泄气借口，又指明如何把时间追回来。
4. **第三小节：Under the Rug（藏在地毯下，PDF pp. 170–174 / 书 pp. 156–160）**：
   - 揭示基层经理与上级老板之间的结构性利益冲突：基层经理怕报忧后被老板越权接管，因此习惯把进度问题扫到地毯下；但老板既需要“触发行动的异常信息”，也需要“了解全局的状态信息”。
   - 提出必须同时使用的两种“掀地毯”方法：
     - **Reducing the role conflict（消解角色冲突）**：老板严守纪律，把“状态评审会”与“问题处置会”分开，在看状态时绝不贸然抓权下指令，鼓励如实汇报。
     - **Yanking the rug off（直接掀开地毯）**：依靠带高频锐利里程碑的 PERT 图与里程碑完成情况报表（附 **Figure 14.1** 及贝尔实验室 V. Vyssotsky 的“计划日期 vs 预估日期”双栏法），定期轮巡评审，让真实进度无论下属是否配合都无所遁形。
   - 结尾提出设立 1–3 人的 **Plans and Controls（计划与控制）**幕僚小组，并以 OS/360 项目中 A. M. Pietrasanta 领导该小组的成功实践收束全章。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **报忧者困境与雕塑隐喻 `[PDF pp. 166–167 / 书 p. 153]`**：
   - 卷首语：*"None love the bearer of bad news."*（索福克勒斯：没人喜欢带来坏消息的人）。
   - 配图（PDF p. 166 图像扫描区 OCR 为乱码符号，说明文字在 PDF p. 167 / 书 p. 153）：A. Canova, *"Ercole e Lica,"* 1802（赫拉克勒斯怒摔无辜送来致命毒衣的信使利卡斯），隐喻组织里传递坏消息所承受的心理与政治风险。
2. **项目延期第一铁律 `[PDF p. 167 / 书 p. 153]`**：
   - 原话：*"How does a project get to be a year late? ... One day at a time."*（一个项目是如何延期一年的？一天一天拖出来的。注：OCR 将省略号识为 `. . ,`。）
3. **白蚁而非龙卷风 `[PDF p. 168 / 书 p. 154]`**：
   - 原话：*"Usually, however, the disaster is due to termites, not tornadoes; and the schedule has slipped imperceptibly but inexorably."*（通常灾难源于白蚁而非龙卷风；进度在不知不觉却不可逆转地滑坡。注：OCR 将 `slippage` 误识为 `sHppage`。）
   - 重大灾难反倒容易应对：团队会动员全部力量、彻底重组、发明新办法、全员迎难而上；而日复一日的半天、一天延误更难察觉、更难防范、也更难补救。
4. **选定里程碑的唯一法则：刀锋般锐利的 100% 事件 `[PDF pp. 168–169 / 书 pp. 154–155]`**：
   - 原话：*"Milestones must be concrete, specific, measurable events, defined with knife-edge sharpness."*（里程碑必须是具体、明确、可衡量、定义如刀锋般锐利的事件。）
   - 原话：*"Concrete milestones, on the other hand, are 100-percent events."*（具体里程碑是“100% 完成”的事件。）
   - 经典反例：编码在总编码时间的一半里都处于 *"90 percent finished"*；调试绝大多数时候都处于 *"99 percent complete"*；*"Planning complete"*（规划完成）几乎可以随心所欲地宣布（带注脚 1）。
5. **防止“自我欺骗”比“方便老板核查”更重要 `[PDF p. 169 / 书 p. 155]`**：
   - 原话：*"It is more important that milestones be sharp-edged and unambiguous than that they be easily verifiable by the boss. Rarely will a man lie about milestone progress, if the milestone is so sharp that he can't deceive himself."*
   - 补充索福克勒斯：不仅没人爱听坏消息，也没人爱报坏消息，因此只要里程碑模糊，汇报就会在并无恶意欺骗的情况下被“柔化”，导致上下级理解错位。
6. **大型研发项目估算行为的三条实证规律 `[PDF p. 169 / 书 p. 155]`**（引自两项政府承包商研究，带注脚 2）：
   - 规律 1：在活动开始前，即使每两周认真重估工期，临近开工时估算值也不会显著变化，无论最终错得有多离谱。
   - 规律 2：在活动进行中，**高估（overestimates，OCR 误识为 `overesimxaies`）**的工期会随着进展稳步下降。
   - 规律 3：**低估（underestimates）**的工期在活动进行中几乎不会显著改变，**直到距预定完工约三周前才突然显现**。
7. **锐利里程碑是经理对团队的服务，模糊里程碑是拖垮士气的磨盘 `[PDF p. 169 / 书 p. 155]`**：
   - 原话：*"Sharp milestones are in fact a service to the team, and one they can properly expect from a manager. The fuzzy milestone is the harder burden to live with. It is in fact a millstone that grinds down morale, for it deceives one about lost time until it is irremediable. And chronic schedule slippage is a morale-killer."*（慢性延期是士气杀手。）
8. **拼劲（Hustle）是优秀团队抵御意外的缓冲储备 `[PDF pp. 169–170 / 书 pp. 155–156]`**：
   - 原话：*"It is the characteristic of running faster than necessary, moving sooner than necessary, trying harder than necessary."*（跑得比必要更快、动得比必要更早、拼得比必要更狠。）
   - 原话：*"The calculated response, the measured effort, are the wet blankets that dampen hustle. As we have seen, one must get excited about a one-day slip. Such are the elements of catastrophe."*（精打细算的反应和卡着及格线的投入是浇灭拼劲的湿毯子；必须对一天的滑坡紧张起来，因为这就是灾难的构成要素。）
9. **辨别哪些延期致命：无可替代的 PERT / 关键路径图 `[PDF p. 170 / 书 p. 156]`**：
   - 原话：*"There is no substitute for a PERT chart or a critical-path schedule."* 它展示谁在等谁、谁在关键路径上（任何延误都直接推迟终点）、非关键活动在跌入关键路径前还有多少余量。
   - 对传统三点概率 PERT 的取舍：严格 PERT 要为每个事件估三个概率时间，但 Brooks 认为**这项精细化不值所花的额外精力**，文中简称任何关键路径网络为 PERT 图。
   - 原话：*"The preparation of a PERT chart is the most valuable part of its use... The first chart is always terrible, and one invents and invents in making the second one."*（画图过程本身最有价值，逼迫项目在极早期做出非常具体的规划；第一张图总是很糟，画第二张图时会不断发明改进。）
10. **老板必须获得的两种信息与结构性利益冲突 `[PDF p. 171 / 书 p. 157]`**：
    - 两种信息（带注脚 3）：(1) 需要采取行动的计划例外（exceptions to plan that require action）；(2) 用于了解全局的状态图景（a status picture for education）。
    - 冲突根源：基层经理担心一旦汇报问题，老板就会直接出手干预，越俎代庖、削弱其权威并打乱其他部署；于是只要觉得自己还能兜住，就不告诉老板，导致问题全部扫到地毯下。
11. **消解角色冲突的老板自律原则 `[PDF p. 171 / 书 p. 157]`**：
    - 老板必须严格区分“行动信息”与“状态信息”，自律到**绝不插手下属自己能解的问题，且在明确评审状态时绝不当场干预**。
    - 否则下属立刻学会噤声；反之，当经理确信老板不会惊慌或夺权，就会给出诚实评估。
12. **Vyssotsky 的“计划日期 vs 预估日期”分离原则 `[PDF p. 172 / 书 p. 158]`**（引自贝尔实验室 V. Vyssotsky，带注脚 4）：
    - **计划日期（scheduled dates）**：属于项目经理，代表全项目内在一致、先验合理的整体工作计划。
    - **预估日期（estimated dates）**：属于对该工作负直接认知责任的最低层级经理，代表其在现有资源与前置输入承诺下对实际完工时间的最佳判断。
    - 核心红线：*"The project manager has to keep his fingers off the estimated dates, and put the emphasis on getting accurate, unbiased estimates rather than palatable optimistic estimates or self-protective conservative ones."*（项目经理的手绝不能碰预估日期，要追求准确无偏的估算，而不是讨好上级的乐观数字或自保式的保守数字。）
13. **计划与控制组（Plans and Controls）的权力边界与高回报 `[PDF p. 174 / 书 p. 160]`**：
    - 该小组**没有任何行政权力**，唯一权限是询问各一线经理何时设定/修改了里程碑以及里程碑是否达成。
    - 它包办全部文书报表，把一线经理的负担压缩回本质——做决策；作为早期预警的看门狗（watchdog），把这 1–3 个能干的人放在这里，比让他们直接写产品代码对项目成功的贡献大得多。

---

### 3. 书里给的具体做法、步骤与案例

1. **日常“白蚁式”延误清单（反面案例 `[PDF p. 168 / 书 p. 154]`）**：
   - 昨日：关键人员生病，会议取消。
   - 今日：雷击大楼变压器，所有机器宕机。
   - 明日：首块磁盘从工厂晚到一周，磁盘例程无法开测。
   - 其他：下雪、陪审团义务、家庭事务、紧急客户会议、高管审计——每一件只耽误半天到一天，积少成多拖延一整年。
2. **模糊 vs 锐利里程碑对照（正反案例 `[PDF p. 168 / 书 p. 154]`）**：
   - 模糊反例：“规划完成”“编码完成 90%”“调试完成 99%”。
   - 锐利正例：“架构师与实现者共同签字确认规格说明书”“源码编写 100% 完成、穿孔完毕并录入磁盘库”“调试后版本通过全部测试用例”。
3. **PERT / 关键路径实操步骤 `[PDF p. 170, 174 / 书 pp. 156, 160]`**：
   - 由老板与直属下级经理共同编制（不能外包给幕僚代做决策），舍弃三点概率估算，只建关键路径依赖网络。
   - 先画出糟糕的第一版，通过显化依赖和工期倒逼团队发明更好的方案做出第二版。
   - 执行期用关键路径图回应“另一块反正也晚了”的借口：让己方保持在非关键路径上，并从图上寻找帮另一块追回工期的路径。
4. **“状态评审会”与“问题处置会”显式标签法 `[PDF p. 171 / 书 p. 157]`**：
   - 老板在所有会议、评审、讨论前显式贴标签：**status-review meetings（状态评审会）** vs **problem-action meetings（问题处置会）**，并按标签自我约束。
   - 反面案例：Brooks 曾认识一位老板，每次听状态汇报还没听到第一段结束就抓起电话直接下指令——这种反应必然彻底扼杀如实汇报。
   - 正面做法：如果在状态会上发现问题确实失控，可在会后另行召集“问题处置会”，让所有人都清楚规则，也迫使老板在“抢球”前三思。
5. **里程碑状态报表与评审会运作流程（含 Figure 14.1 案例 `[PDF pp. 172–173 / 书 pp. 158–159]`）**：
   - 频率：大型项目每周评审一部分，约每月轮询全部模块一遍。
   - 报表结构（**Figure 14.1**，位于 PDF p. 173 / 书 p. 159；注：原书该页为横向排版的大型机打印矩阵报表，扫描 OCR 呈竖排乱码字符无法直接读出表格单元，但 Brooks 在 PDF p. 172 / 书 p. 158 对其内容给出了明确解读）：列出各组件各里程碑的计划/实际完成情况。
   - 案例解读（2 月 1 日会议议程）：报表暴露多个组件的规格审批已逾期、另一组件的手册（SLR）审批逾期、还有一个组件滞留于独立产品测试第一阶段（Alpha）未能按期退出。
   - 会议四问：因报表提前公开，每个组件经理都知道要被问什么，必须带好四项答案参会——(1) 为何延期；(2) 何时完成；(3) 正采取什么措施；(4) 需要老板或协作组提供什么帮助。
   - 报表进阶字段：按 V. Vyssotsky 做法，同时保留“Scheduled（计划）”与“Estimated（预估）”两列日期。
6. **Plans and Controls 幕僚组案例 `[PDF p. 174 / 书 p. 160]`**：
   - 配置：1–3 人精干小团队，作为老板的延伸负责 PERT 图更新、修订与出报表。
   - OS/360 真实案例：由 **A. M. Pietrasanta** 领导，凭借技能、热情与外交手腕发明了有效且不扰民的控制方法，使这个天生容易招人烦的“催命角色”反而赢得广泛尊重而不只是被勉强容忍。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“刀锋般锐利的 100% 里程碑”替代“90% 完成”的横向假象**：《无限原野》此前写了 35 卷设计、64 个规则模块、700+ 测试文件，看起来“架构大半已成”，实则 `world/actions/core.json` 一度仅 2 个动作、遍地 `E-ACT-WRITER-NOT-READY` 桩与 0 生产调用导出——正是 Brooks 所批的模糊磨盘（millstone）。交付口径应锚定为**真实游玩可验证的 100% 切片事件**（例如在 `tools/host/serve.mjs` + `client/` 跑通白石镇完整闭环、连跑若干天无全城渴死、单日推进耗时达标且玩家核心意图可真实执行；具体验收门槛与切片范围标「产品拍板」）。
2. **识别“白蚁式滑坡”并截断非关键路径消耗**：近 200 笔提交中 67% 未碰游戏代码/世界数据、近 35 次合并有 17 次被迫改旧验收测试，就是典型的“每天滑一点”的白蚁工程。必须把工程焦点收束到**玩家端到端真玩的关键路径**（`client/` → `server-plugin/index.mjs` → `rules/act/` + `sim/sim-tiers.mjs` + `world/` 有效数据），停止继续喂养与真玩无关的孤岛模块或旧工具补丁。
3. **区分“如实报状态”与“拍板干预”，消除 AI 汇报中的防卫性掩饰**：在多 AI 协作中，子代理若因害怕触发门禁打回或被判失败，就倾向于“把脏东西扫到地毯下”——例如按 bug 误差反算断言凑假绿、把绕过逻辑塞进豁免文件（如 `handles.mjs` 中文正则）。主会话需要明确允许并奖励子代理如实报告真实阻塞（如 60+ 食饮缺 `material`、`sim-tiers.mjs` 未接通导致 10.5s/天），先看清真状态，再决定修法。

#### 可复用
1. **Vyssotsky 的“双口径”进度视图（不增工具、只改表述）**：在现有派活与同步中，把统筹侧的“目标预期”与执行侧依据仓库真实现状给出的“实际可达状态与未接线清单”分开写明，统筹侧不粉饰执行侧的真实判断，避免因会话换班产生盲目乐观。
2. **里程碑阻塞四问诊断清单**：直接复用 p. 158 的四问（为什么卡住？预期何时跑通？正采取什么规则层修法？需要谁或哪块数据/模块配合？），用于排查诸如 `feat/s2-n1` 第 6 天全城渴死或性能 10.5s/天这类端到端阻断。
3. **极简一页依赖链（去概率化的关键路径）**：在推进某个垂直切片前，只画清不超过一页的前置依赖链（例如：`world/` 物品补齐 `material` 维度 → `rules/body/` 与 `rules/sim/sim-tiers.mjs` 接线 → `world/actions/core.json` 真实动作挂载 → `tests/e2e/vertical-slice-smoke.test.mjs` 跑通），用画依赖的过程提前暴露断链，绝不搞重型估算流程。

#### 不适用/需警惕及理由
1. **绝对不能照搬“设立 Plans & Controls 专职控制组 / 定期掀地毯审计报表体系”**：Brooks 面对的是 IBM OS/360 数百人层级组织，而《无限原野》是单人统筹 + 多 AI 协作，且当前已经深陷治理官僚化（游戏本体约 1.4 万行，治理/验收工具曾膨胀到 6.2 万行、`docs/审查/现行有效裁定.json` 126 条，当前正在跑 `SLIM-1B` 瘦身）。严守亮圳硬规矩——**只许删和修，不新增门禁或审查层**，绝不能借“掀地毯”或“Plans & Controls”之名新建任何进度脚本、审查 Agent 或静态卡控层，更不干预正在跑的 `SLIM-1B`。
2. **不可将大企业的周/月例会节奏照搬到 AI 开发**：云上全量 50–90 分钟已经拖慢迭代，本项目需要的是本地秒级/分钟级真玩验证，而不是低频汇报仪式。
3. **警惕把“Hustle（拼劲）”扭曲为硬编码赶工**：AI 为了“不延期”极易写出只针对某个意图的特例分支或桩代码应付过关，直接触碰亮圳永久红线（不准硬编码）。拼劲必须用在尽早打通规则层/原语层和数据表，绝不能用来制造假绿。

---

## Chapter 15: The Other Face（另一张面孔，PDF pp. 175–190 / 书 pp. 163–175，含章扉页、插图页与末空白页）

### 1. 本章具体在讲什么

本章系统论述**软件文档的价值、层次结构、常见误区与“自文档化程序（Self-Documenting Programs）”的实操方法**。Brooks 从教学反思切入，明确放弃道德说教，转向手把手展示“好文档怎么写”：

1. **章扉页、巨石阵隐喻与开篇反思（PDF pp. 175–178 / 书 pp. 163–164）**：
   - 章扉页（PDF p. 175）与插图页（PDF p. 176 为纯图页，OCR 为空；PDF p. 177 / 书 p. 163 给出图注，且 OCR 将章号 `15` 误识为 `25`）以巨石阵复原图调侃其为“世界上最大的无文档计算机”，配以歌德与克拉布的名言。
   - 指出程序有两张面孔：面向机器的语法指令面，和面向人类的叙事文档面；对产品化程序而言，面向人的面孔同等重要。
   - 借 IBM 创始人老沃森（Thomas J. Watson, Sr.）早年推销收银机受挫、经理亲自帮他把收银机装上马车带他实战示范的故事，反思自己多年在软件工程课上慷慨陈词劝学生写文档为何失败——学生并非缺乏觉悟，而是根本不知道**怎么写**。因此本章不讲大道理，专注讲“how”。
2. **第一小节：What Documentation Is Required?（需要什么样的文档？PDF pp. 179–180 / 书 pp. 165–166）**：
   - 按读者身份区分三层文档需求：
     - **使用程序（To use a program）**：给散客/使用者的散文说明（prose description），痛批多数文档“只写树皮树叶、不给森林地图”，给出 9 项核心要素，建议浓缩在 3–4 页内并在写代码前草拟大部分内容。
     - **信任程序（To believe a program）**：用测试用例证明程序真的能工作，区分随分发附带的小型日常验真用例，以及修改后跑的三类边界测试（主干、临界合法、临界非法）。
     - **修改程序（To modify a program）**：除详尽注释的源码清单外，最急需的是清晰锐利的内部结构概览，给出 5 项必备内容（含原始设计的扩展点/钩子与隐藏深坑）。
3. **第二小节：The Flow-Chart Curse（流程图的诅咒，PDF pp. 181–183 / 书 pp. 167–169）**：
   - 痛斥详细流程图是被严重过度吹捧的过时累赘，提出一页纸以上的详细流程图会彻底破坏全局视野；只有一页纸以内的程序/子程序结构图（如 **Fig. 15.1**）才实用，且根本不需要繁琐的 ANSI 流程图标准。
   - 追溯历史：戈德斯坦与冯·诺依曼当年发明流程图，是把难懂的机器码聚合成块、充当高级语言；但如艾弗森（Iverson）早就看出的那样，在高级语言时代每个框只剩一条语句（配合 **Fig. 15.2**），删掉框和顺序箭头后只剩极少 `GO TO` 箭头，直接画在代码清单上即可。
   - 揭露行业虚伪：老手从不在写代码前画详细流程图，制度强制要求时全是事后补画甚至用工具从代码反向生成；Brooks 援引《使徒行传》使徒彼得的话，呼吁别把连前人都背不动的过时重担再压给新人。
4. **第三小节：Self-Documenting Programs（自文档化程序，PDF pp. 183–189 / 书 pp. 169–175）**：
   - 从数据处理基本原则切入：维护两份彼此独立的文件并试图保持同步是愚蠢的，正因如此，把源码和外挂文档分开维护必然导致文档烂尾与失步。出路是**合并文件**，把文档融入源码，做成自文档化程序。
   - 提出三条核心路径（借语言自身必备元素载义、用版式空白显层级、补齐段落级概览注释而非泛滥逐行注释），并通过一份完整的 PL/I 排序子程序清单（**Fig. 15.3**，`QLTSRT7`）逐条讲解 **12 项具体技法**。
   - 最后一节 **Why not?**（PDF pp. 188–189 / 书 pp. 174–175）逐一反驳“占在线存储空间”“增加敲键次数”等常见质疑，说明结构图如何安置、自文档化在汇编语言中的适用度，并以“机器是为人造的，人不是为机器造的”收尾。（PDF p. 190 为章末空白分隔页。）

---

### 2. 核心观点、原则与原话要点（附页码）

1. **巨石阵隐喻与卷首语 `[PDF pp. 176–177 / 书 p. 163]`**：
   - 歌德（Goethe）：*"What we do not understand we do not possess."*（我们不理解的东西，就不算真正拥有。）
   - 克拉布（Crabbe）：*"O give me commentators plain, / Who with no deep researches vex the brain."*（给我直白平实的注释者吧，别用深奥考据折磨脑筋。）
   - 插图说明：*"A reconstruction of Stonehenge, the world's largest undocumented computer."*（巨石阵复原图——世界上最大的无文档计算机。注：PDF p. 176 图像页 OCR 为空，PDF p. 177 OCR 将章号 `15` 误识为 `25`。）
2. **程序的双面性 `[PDF p. 178 / 书 p. 164]`**：
   - 原话：*"A computer program is a message from a man to a machine... But a written program has another face, that which tells its story to the human user... For the program product, the other face to the user is fully as important as the face to the machine."*
   - 即使是私人程序，作者记忆也会衰退，同样需要面向人的说明；对于在时间与空间上都远离作者的公共程序产品，这张面孔更是生死攸关。
3. **示范胜于布道 `[PDF p. 178 / 书 p. 164]`**：
   - 长期鼓吹文档重要性、试图靠激发觉悟战胜懒惰和工期压力，总体上是失败的；问题不是程序员缺热情，而是没人教具体怎么做（"loading some cash registers into the wagon"）。
4. **森林地图原则 `[PDF p. 179 / 书 p. 165]`**：
   - 原话：*"Most documentation fails in giving too little overview. The trees are described, the bark and leaves are commented, but there is no map of the forest. To write a useful prose description, stand way back and come in slowly."*（大多数文档败在缺乏概览：树、树皮和叶子都注释了，却没有森林地图；要站远一点再慢慢拉近。）
   - 浓缩与前置原则：面向使用者的全部 9 项说明往往可压缩在 **3–4 页**内（需要精炼准确），且**大部分应在编码之前起草**，因为它承载了基本规划决策。
5. **信任程序靠三类测试数据域 `[PDF pp. 179–180 / 书 pp. 165–166]`**：
   - 除随分发附带的日常验真小测试外，修改后的彻底测试必须覆盖输入域的三个部分：(1) **Mainline cases**（常规主干）；(2) **Barely legitimate cases**（临界合法：最大/最小值及各类合法例外）；(3) **Barely illegitimate cases**（临界非法：从边界外侧探测，确认无效输入触发恰当诊断信息）。
6. **修改程序最急需内部结构概览与“隐藏深坑”说明 `[PDF p. 180 / 书 p. 166]`**：
   - 除了详注源码外，修改者急需内部结构概览，尤其包括原设计预留的修改意图、钩子（hooks）与出口（exits）的位置和性质、原作者对后续扩展的思路，以及**隐藏深坑（hidden pitfalls）**的提醒。
7. **流程图的诅咒 `[PDF pp. 181–183 / 书 pp. 167–169]`**：
   - 原话：*"The flow chart is a most thoroughly oversold piece of program documentation. Many programs don't need flow charts at all; few programs need more than a one-page flow chart."*
   - 原话：*"The detailed blow-by-blow flow chart, however, is an obsolete nuisance, suitable only for initiating beginners into algorithmic thinking."*（逐句细画的流程图是过时的累赘，只适合初学者入门算法思维；注：引 Goldstine & von Neumann 注脚 1、Iverson 注脚 2。）
   - 揭穿事后补图：老练程序员从不在写代码前画详细流程图；用机器从完工代码反向生成所谓“不可或缺的设计工具”并非令人尴尬的违规，而是**良好判断力的体现**。
   - 援引《使徒行传》15:10（TEV）：*"Why lay a load on [their] backs which neither our ancestors nor we ourselves were able to carry?"*（反对把连前辈和我们自己都背不动的重担强加给新手。注：PDF p. 183 OCR 将 `utility` 误识为 `utiHty`。）
8. **数据处理铁律推导出“自文档化程序” `[PDF p. 183 / 书 p. 169]`**：
   - 原话：*"A basic principle of data processing teaches the folly of trying to maintain independent files in synchronism. It is far better to combine them into one file with each record containing all the information both files held concerning a given key."*
   - 把机器可读代码和人类可读文档分放两处，必然导致代码改了而纸面文档不及时、不准确、不必然同步；解法是**合并文件（merge the files）**，将文档并入源码。
9. **文档工作的核心目标：把负担降到最低 `[PDF p. 186 / 书 p. 172]`**：
   - 原话：*"As a principal objective, we must attempt to minimize the burden of documentation, the burden neither we nor our predecessors have been able to bear successfully."*
   - 反讽死板标准：满足僵硬组织文档规范的程序往往**逐行注释太多（often have too many）**，却依然缺少真正赋予程序可读性与全局感的**段落级注释（paragraph comments）**。
   - 编写时机：由于文档融入结构、命名与排版，大部分必须在初写代码时完成——这也恰恰是最该写文档的时候，且因减少了额外劳动而阻力更小。
10. **对存储与敲键质疑的反驳及终极人文立场 `[PDF pp. 188–189 / 书 pp. 174–175]`**：
    - 在线存储反驳：文档本身也在向在线文本编辑迁移，**代码与散文合并反而减少总存储字符数**（虽然 Brooks 坦承自己写在线 APL 时注释会比穿孔卡 PL/I 更简短）。
    - 敲键次数反驳：纸面独立文档每改一稿都要重打，自文档化程序既少总字符数又免去反复重打草稿。
    - 顶层结构图很少变动，可单独放，但作为注释并入源码依然更明智；汇编语言虽排版受限，仍可用命名、结构声明、宏（macros）与段落注释实现自文档化。
    - 结语名言：*"Since machines are made for people, not people for machines, their use makes every form of sense, economic and human."*（既然机器是为人造的，而非人为机器造的，在高级语言和在线系统上采用自文档化无论从经济还是人性角度都完全合理。）

---

### 3. 书里给的具体做法、步骤与案例

1. **老沃森推销收银机案例 `[PDF p. 178 / 书 p. 164]`**：
   - Thomas J. Watson, Sr. 在纽约州北部推销收银机满腔热情却一台未卖；销售经理没有讲道理，而是说“帮我装几台收银机上马车、套好马，咱俩再去跑一趟”，逐户亲自示范怎么卖，一课奏效。Brooks 据此把课程从“劝写文档”改为“示范怎么写文档”。
2. **使用者文档 9 要素清单（3–4 页，先于编码草拟 `[PDF p. 179 / 书 p. 165]`）**：
   1. Purpose（目的/主功能）
   2. Environment（硬件、机器配置与操作系统环境）
   3. Domain and range（合法输入域与合法输出值域）
   4. Functions realized and algorithms used（实现的功能与所用算法）
   5. Input-output formats（精确完整的输入输出格式）
   6. Operating instructions（操作说明，含控制台及输出上的正常与异常结束表现）
   7. Options（用户可选功能及精确指定方式）
   8. Running time（指定配置下处理指定规模问题的运行耗时）
   9. Accuracy and checking（预期精度与内置校验手段）
3. **修改者内部概览 5 要素清单 `[PDF p. 180 / 书 p. 166]`**：
   1. 一页纸流程图或子程序结构图（如 **Fig. 15.1**，W. V. Wright 提供，PDF p. 181 / 书 p. 167，展示 `MAIN`、`PL/I ROUTINES` 下 Node 1 的 `INITIAL`/`MODE0`–`MODE4`/`STACKER`/`MESSAGE`/`INIT2` 与 Node 2 的 `INTERNL`/`BIND...`/`HASH`/`FORCE`/`TORQUE`/`GRAD`、`GSP LINKAGE`、`EXTERNAL VARIABLES`；注：图中部分手绘/印刷标签存在 OCR 噪点如 `tISITERNL`、`it'ASH`）
   2. 所用算法的完整说明或标准文献引用
   3. 全部使用文件的布局说明
   4. 多趟处理结构（pass structure：数据或程序从磁带/磁盘读入的顺序及每趟完成什么）
   5. 原设计中预想的修改方向、钩子与出口的位置性质、原作者扩展建议及隐藏深坑
4. **流程图退化演进图例（Fig. 15.2 `[PDF pp. 182, 184–185 / 书 pp. 168, 170–171]`）**：
   - 说明文字见书 p. 168：从机器码分块框 → 高级语言每框一语句 → 删框留箭头 → 删顺序箭头只剩 `GO TO` → 块结构消减 `GO TO` 后只剩极少跳转箭头直接画在清单旁。（注：PDF pp. 184–185 为该对照图跨页，因属纯图形版面，OCR 在 p. 184 仅留下竖排碎片符号、p. 185 仅识别出页眉 `Self-Documenting Programs 171`，未强行补造图形细节。）
5. **自文档化程序的 3 条方法论 + 12 项具体技巧（基于 Fig. 15.3 PL/I 程序 `QLTSRT7` 案例 `[PDF pp. 186–188 / 书 pp. 172–174]`，带注脚 3）**：
   - **案例本体（Fig. 15.3，PDF p. 187 / 书 p. 173）**：一个独立编译、非主程序、使用自动内存分配的 PL/I 排序子程序 `QLTSRT7: PROCEDURE(V);`，对向量 `V` 中 2500 个 6 字节字段排序，算法改编自 *Brooks and Iverson, Automatic Data Processing, Program 7.23, p. 350*，工作区 `T(0:8190)` 用全 0 表示负无穷、全 1 表示正无穷。（注：该页扫描清单有若干 OCR 误识，如 `QLT4` 识作 `QLTU`、`BIT(48)` 识作 `BIT(U8)`、`8190` 识作 `3190`、圆圈标号 ①–⑫ 识作 `(T)`/`®`/`(?)` 等，右侧边栏手绘逻辑流向箭头识作 `< | / >` 片段。）
   - **三条总原则**：(a) 利用语言必需元素（标号、声明、符号名）承载含义；(b) 用空格和格式展示从属与嵌套；(c) 在源码中插入段落级概览注释。
   - **12 项具体技巧**：
     1. 每次运行用独立作业名（助记前缀 `QLT` + 运行序号 `4`），并维护运行日志记录试了什么、何时跑的、结果如何（可批量预制通用作业卡）。
     2. 程序名兼具助记性与版本号（假设必然有多版本，此处 `7` 代表 1967 年末位）。
     3. 把散文概览作为注释直接附在 `PROCEDURE` 头部（含用途、修改维度时如何同步改 `T` 的大小与初始化、如何参数化泛化、原地覆盖输入向量 `V` 的副作用）。
     4. 基本算法尽量引用标准文献（省篇幅、指向更详尽论述、让懂行读者可放心跳过）。
     5. 明确写出本实现与书本算法的关系：(a) 改动（changes）、(b) 特化（specialization，如 `M=2` 简化步骤 2–12）、(c) 数据表示（representation，如全 0/全 1 表示 ±∞）。
     6. 显式声明全部变量、采用助记名，并给 `DECLARE` 配齐注释使其本身成为完整图例（`LEGEND (ZERO-ORIGIN INDEXING)`）——声明里已有名字与类型结构，只需补上用途说明，避免在独立文档里重复抄一遍。
     7. 用独立标号（`INIT:`）标出初始化段。
     8. 按组给语句加标号（`K11`–`K18`），与文献算法步骤号一一对应。
     9. 用缩进展示块结构与分组。
     10. 手绘或在右侧注释栏用字符加入逻辑流向箭头，帮助调试与修改，并保留在机器可读文本中。
     11. 仅对“不显然”的地方加行注释——做好前 10 条后，行注释会比常规更短、更少。
     12. 按思维分组及与算法描述的对应关系，在一行放多条语句或把一条语句拆成多行。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“数据处理单源合并”治愈文档与代码脱节**：《无限原野》长期存在 `docs/统一底层设计/`（35 卷 5.4 万行）、`docs/审查/现行有效裁定.json`（126 条）、多份互抄打架的规矩与真实代码（`server-plugin/`、`world/`）严重失步的问题——这正是 Brooks 指出的“试图同步维护两份独立文件的愚蠢”。应借自文档化原则**大幅删减与合并外挂冗余文档**，让架构意图、数据布局、守恒不变量直接贴近对应模块和数据表维护（旧 35 卷设计文档的归档/删并范围标「产品拍板」）。
2. **补齐“森林地图”，帮频繁换班的 AI 30 秒看懂骨架**：多 AI 换班最容易丢架构上下文、写浅模块。借鉴“先给森林地图、再谈树皮树叶”与“段落级注释胜过泛滥逐行注释”，在 `server-plugin/index.mjs`、`server-plugin/kernel/`（≤15 文件）及 `server-plugin/rules/` 核心域入口（如 `economy/ledger.mjs`、`sim/sim-tiers.mjs`、`act/`）补上清晰精炼的头部概览：说清职责、执行流转顺序（pass structure）、预留扩展点以及**隐藏深坑**（例如确定性重放 `saveDigest` 约束、双分录守恒要求、千万不要绕过 `sim-tiers.mjs` 全量逐人跑循环导致 10.5s/天）。
3. **用“三类边界测试 + 轻量快检”重构测试重心**：Brooks 对“To believe a program”的划分直击当前 `tests/`（700+ 文件 3 万行、云跑 50–90 分钟、17/35 次合并被迫改旧测试、而 `tests/e2e/vertical-slice-smoke.test.mjs` 极少）的倒挂痛点。应把测试重心收缩到：(a) 秒级可跑的小型验真冒烟（扩充并跑实 `tests/e2e/vertical-slice-smoke.test.mjs`）；(b) 覆盖主干、临界合法、临界非法的真实行为测试——尤其“临界非法”直接呼应产品北极星第 1 条（规则不允许时给出世界内原因，而不是崩溃或返回“不支持”）。
4. **“把收银机装上马车”的示范式协作**：对多 AI 写码而言，在 `CLAUDE.md` 和派活文档里不断叠床架屋写禁令效果很差；不如在代码库中维护好 1–2 个跑通真实游玩的标杆规则模块与动作数据，直接作为范本示范“好模块、好注释、好数据表怎么写”。
5. **援引《使徒行传》砍掉连人都背不动的官僚负担**：Brooks 反对强推形式主义流程图，正如《无限原野》必须继续精简远超游戏本体体量的治理工具与重复规则文件，把精力还给真实玩法。

#### 可复用
1. **现代版自文档化写法（直接落地到 `.mjs` / `.json`）**：
   - 在核心模块顶部写精炼段落注释：目的、输入输出域、所依公式/规则来源、扩展挂点与已知坑（对应技巧 3、4、5 及“To modify”第 5 项）；
   - 把常量表、状态结构、维度定义处的字段注释直接写成完整 Legend，避免外部文档二次抄写（对应技巧 6）；
   - 仅在非显然之处写简短行注（对应技巧 11），靠清晰符号名与缩进表达逻辑（对应技巧 9）；
   - 保留一页以内的顶层结构图（`client/` → `tools/host/serve.mjs` → `server-plugin/index.mjs` → `kernel/` + `rules/` → `world/`），甚至直接以纯文本注释放在总入口，随改随更（对应 Fig. 15.1 与 p. 175 建议）。
2. **3–4 页级紧凑契约文档**：对 `server-plugin/index.mjs`（`init`/`act`/`saveSlot`/`loadSlot`）与 `world/` 数据表契约，按“使用者文档 9 要素”压缩出极简、高密度说明（重点写清输入输出域、正常与异常结束行为、规模/耗时预期如白石镇 754 人单日推进预算、精度与守恒校验手段；具体性能预算阈值标「产品拍板」）。
3. **四档测试设计模板**：将“小型快检 + Mainline + Barely legitimate + Barely illegitimate”直接用于重构关键规则与 E2E 冒烟用例，替换脆弱的内部实现绑定断言。

#### 不适用/需警惕及理由
1. **1970 年代穿孔卡/PL/I 历史技法直接淘汰**：每轮跑批换作业卡（技巧 1，已由 Git 与测试输出替代）、在文件名里拼版本号如 `QLTSRT7`（技巧 2，严禁在仓库里制造 `ledger_v2.mjs` 之类的多版本残留）、`GO TO` 语句标号与注释右边栏手绘流向箭头（技巧 8、10，现代 JS 块结构与函数调用已彻底取代）、磁带多趟加载细节（现代只需记录模拟步骤流转顺序）。
2. **严禁把“自文档化”异化为新的静态文档门禁或注释检查器**：Brooks 本人就点明僵硬文档标准只会逼出泛滥无用的逐行注释。严守亮圳红线——**只许删和修，不新增门禁或审查层**，绝不在 `tools/accept/` 或 CI 中新增“强制头部 9 项注释/注释覆盖率检查器”，也不干预正在跑的 `SLIM-1B`。
3. **警惕借“编码前起草 3–4 页说明”复辟 35 卷先期大设计**：Brooks 提倡的是极度精炼的 3–4 页外部契约，而不是脱离运行代码的 5.4 万行先期设计。后续文档必须服务于正在修通的真实可玩切片，宁短勿长。
4. **分清“代码自文档化”与“领域数据表化”**：自文档化解决的是引擎和通用规则层（`server-plugin/kernel/`、`server-plugin/rules/`）的可读性与可改性；具体数值、物品种类、动作定义仍必须放在 `world/` 数据表中，绝不能把特定玩法写死进源码再用注释粉饰（严守亮圳不准硬编码永久红线）。

---

<!-- unit:u06 pages:191-212 -->

# 《The Mythical Man-Month (1975 1st Edition)》精读笔记 —— u06：Epilogue, Notes & Index（PDF pp. 191–212）

> 版本与页码对应说明：本单元对应 Addison-Wesley 1975 第 1 版扫描 OCR 原文 **PDF pp. 191–212**，包含 Epilogue（书 p.177，p.178 空白）、Notes and References（书 pp.179–188，覆盖 Ch.1–15）、Index（书 pp.189–195）、2 页空白衬页（PDF pp.210–211）及封底书介（PDF p.212）。**本书为 1975 第 1 版，不含 1995 纪念版任何增补章节。**

---

## Epilogue（跋） [PDF pp.191–192 / 书 pp.177–178]

### 1. 本章具体在讲什么

Epilogue 篇幅极短，仅有一段文字（占书 p.177 一页，背面 PDF p.192 / 书 p.178 为空白页），但它首尾呼应了全书第 1 章《The Tar Pit》（焦油坑）的核心隐喻，为全书 15 篇关于大型软件工程管理的散文作哲学与实践层面的总收束。

作者在此明确指出：软件工程的“焦油坑”在很长一段时间内都会继续黏脚，原因在于人类天生会不断尝试建造刚好处于能力边界之内、甚至略微超出能力边界的系统；而软件系统很可能是人类造物中最错综复杂的一类。面对这门复杂手艺（complex craft）的管理难题，作者最后浓缩出四项不可或缺的支柱——善用新语言与新系统、恰当移植经验证的工程管理方法、大量常识，以及承认自身易错性与局限性的谦卑。

### 2. 核心观点、原则与原话要点（附页码）

1. **软件工程的“焦油坑”将长期存在，不会短期消失** `[PDF p.191 / 书 p.177]`
   - 原话：*"The tar pit of software engineering will continue to be sticky for a long time to come."*
   - 阐释：复杂性并非一时疏忽造成的偶发泥潭，而是大型软件工程的长期常态，不能指望某个单一技巧让它彻底不再黏人。
2. **人类的雄心总会把系统推到能力边界内外** `[PDF p.191 / 书 p.177]`
   - 原话：*"One can expect the human race to continue attempting systems just within or just beyond our reach; and software systems are perhaps the most intricate and complex of man's handiworks."*
   - 阐释：即便工具进步，人类的目标也会同步扩张，永远试图去建“刚够得着或略微够不着”的系统；且软件系统堪称人类手工艺品中最错综复杂的造物。
3. **驾驭复杂软件手艺的四大支柱** `[PDF p.191 / 书 p.177]`
   - 原话：*"The management of this complex craft will demand our best use of new languages and systems, our best adaptation of proven engineering management methods, liberal doses of common sense, and a God-given humility to recognize our fallibility and limitations."*
   - 阐释：管理软件工程不能只靠技术或只靠流程，必须同时具备四样东西：
     1. 尽最大努力善用新语言与新系统（技术杠杆）；
     2. 尽最大努力改造并适配经过验证的工程管理方法（非生搬硬套，强调 *adaptation*）；
     3. 大量常识（*liberal doses of common sense*，避免教条主义与反常识的官僚行为）；
     4. 承认人类易错性与能力局限的谦卑（*a God-given humility to recognize our fallibility and limitations*，对估计偏差、设计盲区和自身失误保持敬畏）。
4. **版面与完整性注记** `[PDF p.192 / 书 p.178]`
   - PDF p.192 为纯空白页，属印刷排版中 Epilogue 章节背面留白，无遗漏正文。

### 3. 书里给的具体做法、步骤与案例

Epilogue 本身不展开新案例或操作步骤，而是把前 15 章的具体工程实践浓缩为四条顶层操作导向：
- **技术面**：采用更强表现力的新编程语言与支撑系统（呼应前文高级语言、工具链、交互环境等讨论）。
- **管理面**：把传统工程领域经过检验的管理方法**因地制宜地改造适配**（adaptation）到软件工程，而非盲目照搬或彻底放弃管理。
- **判断面**：在每个工程决策节点注入“大量常识”，用现实反馈校正抽象推演。
- **心态面**：把“人会犯错、能力有边界”当作系统设计与排期的前提假设，而非事后找补的借口。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  - **对“雄心推到边界之外”的清醒认知**：《无限原野》以“世界上最自由的文字 RPG + 九省 31 郡百万级可扩展真实修仙世界 + 确定性双分录规则引擎”为北极星，典型属于“刚够得着或略微超出当前实现边界”的极高复杂度系统。Epilogue 的“谦卑”提醒主会话与多 AI 协作团队：不要再幻想通过 35 卷先期设计（`docs/统一底层设计/`）一次性把完美世界写出来，而要接受“必有盲区与失误”，以可玩垂直切片和真实试玩结果快速纠偏（如直面 `world/actions/core.json` 动作稀缺、754 人 10.5s/天、第 6 天全城渴死等现实问题）。
  - **“大量常识”直击治理官僚化病灶**：游戏本体约 1.4 万行而治理/验收工具曾膨胀到 6.2 万行、近 200 笔提交中 67% 未碰游戏代码或世界数据，本质上就是流程教条压倒了常识。后续任何删减与修复决策，第一条检验就是常识：这笔改动是否让白石镇更真实、让玩家多做一件符合世界规则的事？
- **可复用**
  - **四元平衡标尺（工具语言 + 适配管理 + 常识 + 谦卑）**：可直接作为主会话日常取舍与删繁就简的内部思考框架（仅作心智标尺，**严禁将其物化为新的检查清单、门禁脚本或审查层**）。
  - **善用已有底层工具**：优先盘活仓库现成的确定性内核（`server-plugin/kernel/` 的 `rx.mjs`、`det-math.mjs`、`transaction.mjs`、`scheduler.mjs`）和 `world/` 数据表，把工程力从造治理外框拉回打磨规则引擎与真实可玩闭环。
- **不适用/需警惕及理由**
  - **警惕把“承认局限性”误读为擅自降格产品北极星**：谦卑意味着小步验证与承认实现易错，绝不意味着绕过规则引擎让 LLM 写状态、放弃 `saveDigest` 确定性重放，或为求快去写硬编码特例分支（违反亮圳永久红线）。凡涉及缩减核心玩法目标、改动世界规模定位或自由度边界的取舍，一律标**「产品拍板」**，工程侧不得越权定夺。
  - **警惕把“工程管理方法”误用于继续加流程/加门禁**：Brooks 强调的是 *adaptation*（适配），本项目是单人统筹 + 多 AI 协作而非 1960 年代千人 OS/360 团队；再加任何审批/审查层既不符合常识，也直接违反亮圳“**只许删和修，不新增门禁或审查层**”的硬规矩。

---

## Notes and References（注释与参考文献） [PDF pp.193–202 / 书 pp.179–188]

### 1. 本章具体在讲什么

这部分是全书第 1 章至第 15 章的完整注释与参考文献汇编（共 10 页，书 pp.179–188）。它**绝不是单纯的书目清单**——Brooks 在多处注释中补充了正文未展开或仅轻描淡写的**关键实证数字、边界限定、业界反对意见、以及作者自己的坦诚修正**。

全节按章节顺序组织：
- **Ch.1**（1 条，p.193）：编程之苦也是编程之乐（Ershov）。
- **Ch.2**（3 条，p.193）：团队年扩容上限 30%（Vyssotsky）、年人员流失 20%（Corbató）、集成看似跑通后仍需 4 个月（Portman）、进度划分数据（Wolverton）、图表 2.5–2.8 来源（Ogdin）。
- **Ch.3**（3 条，p.194）：个体生产率实验（Sackman 等）与首席程序员团队原始文献（Mills、Baker）。
- **Ch.4**（7 条，pp.194–195）：兰斯大教堂、System/360 架构思想（Brooks、Blaauw、Iverson）、**纪律聚焦灵感而非束缚灵感**（Glegg）、PL/C 编译器（R. W. Conway）、编程技术必要性（Reynolds）。
- **Ch.5**（3 条，p.195）：Strachey 书评、**Brooks 对“第二系统效应”的精确范围限定**（仅指控制程序，OS/360 编译器团队已是第三/四代且非常优秀）、Share 709 合作系统三篇论文。
- **Ch.6**（7 条，pp.195–196）：《总统的权力》（Neustadt）、形式化语言描述与 BNF（Backus、Steel）、PL/I 与 System/360 形式化描述（Lucas & Walk、Iverson、Falkoff 等）、计算机结构（Bell & Newell）。
- **Ch.7**（2 条，p.196）：Parnas 信息分布与设计方法报告、海因莱因《卖月亮的人》。
- **Ch.8**（12 条，pp.196–197）：规模估算与生产率实证文献大全——包括 **Bardain 实测程序员仅 27% 有效产出时间**、Wolverton 大型软件成本研究、Corbató 多用户系统设计、**Taliaffero 跨语言恒定 2400 语句/年**、**Nelson 高级语言带来 3:1 生产率提升**。
- **Ch.9**（2 条，p.197）：Brooks & Iverson（数据表示）与 Knuth《计算机程序设计艺术》1–3 卷。
- **Ch.10**（1 条，p.197）：Melvin Conway 经典论文《How do committees invent?》（康威定律出处）。
- **Ch.11**（7 条，p.198）：罗斯福 1932 年演讲、Multics 前七年两代系统经验（Corbató 等）、规划框架（Cosgrove）、**Brooks 坦承自己把设计演化说简单了（引 Saltzer），但仍坚持建“计划丢弃的试验系统”**、**关于修复缺陷曲线最终能否下降业界意见五五开**（Campbell、Ogdin）、程序系统动力学（Lehman & Belady）、C. S. Lewis《返璞归真》。
- **Ch.12**（8 条，pp.198–199，其中 p.199 左侧编号 3–8 在 OCR 中遗漏）：编程工具指南（Pomeroy）、剑桥多址系统（Landy & Needham）、PL/I 用于系统编程的争论（Corbató vs Hopkins vs Henricksen & Merwin）、**Multics 中用 PL/I 写主体仅半打热点改机器语言、反而把机器语言改回 PL/I 提可维护性**、**Harlan Mills 对交互式终端的反向意见（主张让编程成为公开实践而非私人手艺）**、贝尔实验室 1 号电子交换系统经验（Harr）。
- **Ch.13**（14 条，pp.199–201）：可测试软件设计的常识（Vyssotsky）、逐步求精与自顶向下/结构化编程奠基文献（Wirth、Mills、Baker、Dahl/Dijkstra/Hoare、Dijkstra GOTO 有害论、Bohm & Jacopini）、多道程序与分时系统早期史（STRETCH/Codd、Strachey、Corbató、Gold）、测试与验证（Gruenberger、Ralston、Brooks & Iverson、Trapnell）、**实时系统必须配备环境模拟器**（Ginzberg）、系统动力学（Lehman & Belady）。
- **Ch.14**（4 条，p.201）：管理问题（Reynolds）、**关键路径主观工期估计行为研究**（King & Wilson 及续篇）、Brooks & Iverson、私人通信。
- **Ch.15**（3 条，p.202）：Goldstine & von Neumann 1947 年流程图与编码经典报告、Iverson 关于 APL 教学论点、PL/I 与 Fortran 可读性/格式化实践（Walter & Bohl、D. E. Lang 的 `STYLE` 工具、McCracken & Weinberg）。

### 2. 核心观点、原则与原话要点（附页码）

1. **编程的苦与乐本是一体** `[PDF p.193 / 书 p.179, Ch.1 Note 1]`
   - 要点：A. P. Ershov（1972）认为第 1 章提到的编程之“苦（woe）”，本身也是编程之“乐（joy）”的一部分。
2. **组织扩容的硬上限与人员更替的隐性税** `[PDF p.193 / 书 p.179, Ch.2 Note 1]`
   - 要点（V. A. Vyssotsky，贝尔实验室）：大型项目能承受的人力增长上限是**每年 30%**；超过这一增速会挤压甚至破坏项目赖以运转的非正式结构与沟通路径（呼应第 7 章）。
   - 要点（F. J. Corbató，MIT）：长周期项目必须预期**每年 20% 的人员流动率**，新人既要技术培训，又要融入正式组织结构。
3. **Portman 集成收尾定律** `[PDF p.193 / 书 p.179, Ch.2 Note 2]`
   - 原话（C. Portman，ICL）：*"When everything has been seen to work, all integrated, you have four more months work to do."*
   - 阐释：即便所有模块集成后“看起来都跑通了”，距离真正可交付往往还有 4 个月的收尾工作。
4. **纪律不是创意的枷锁，而是灵感的聚焦器** `[PDF p.194 / 书 p.180, Ch.4 Note 5]`
   - 原话（G. L. Glegg, *The Design of Design*, 1969）：*"At first sight, the idea of any rules or principles being superimposed on the creative mind seems more likely to hinder than to help, but [OCR 错拼为 hut] this is quite untrue in practice. Disciplined thinking focusses inspiration rather than blinkers it."*
   - 阐释：把规则与原则施加在创意头脑上看似束手束脚，但实践恰恰相反——有纪律的思考会让灵感聚焦，而不是蒙住双眼。
5. **“第二系统效应”的精确适用边界（Brooks 自注）** `[PDF p.195 / 书 p.181, Ch.5 Note 2]`
   - 原话：*"This applies only to the control programs. Some of the compiler teams in the OS/360 effort were building their third or fourth systems, and the excellence of their products shows it."*
   - 阐释：OS/360 中遭受第二系统效应重创的只是控制程序团队；某些编译器团队已在构建第三或第四代系统，其产品的卓越质量清晰印证了经验演化的价值。
6. **真实有效工作时间极低 & 跨语言语句生产率实证** `[PDF pp.196–197 / 书 pp.182–183, Ch.8 Notes 6, 9, 11, 12]`
   - **Bardain（1964 未发表研究，经 Mayer & Stalnaker 1968 引述）**：程序员实际仅实现了 **27% 的有效产出时间**（*27 percent productive time*）。
   - **Taliaffero（1971）**：在汇编、Fortran、Cobol 中均观测到约 **2400 条语句/年** 的恒定语句生产率。
   - **Nelson（SDC 报告 TM-3225）**：高级语言带来约 **3 比 1 的生产率提升**（但标准差很大）。
   - **Wolverton（1974）**：大型软件开发成本研究进一步证实了第 8 章的生产率结论。
7. **康威定律原始出处** `[PDF p.197 / 书 p.183, Ch.10 Note 1]`
   - M. E. Conway (1968), *"How do committees invent?"*（期刊名 *Datamation* 在 OCR 中严重乱码为 `Dfl/flmfl//^^7`）。
8. **关于“设计演化 vs 抛弃第一个系统”的自我修正** `[PDF p.198 / 书 p.184, Ch.11 Note 4]`
   - 原话：*"The matter of design change is complex, and I oversimplify here. See J. H. Saltzer, 'Evolutionary design of complex systems,' ... When all is said and done, however, I still advocate building a pilot system whose discarding is planned."*
   - 阐释：Brooks 坦率承认第 11 章对设计演化的复杂性做了过度简化（推荐读 Saltzer 的演化设计论），但综合权衡后他依然坚持先造一个计划抛弃的试验系统（pilot system）。
9. **修 Bug 引入新 Bug 的曲线最终会不会下降？专家意见五五开** `[PDF p.198 / 书 p.184, Ch.11 Note 5]`
   - 原话：*"My experienced friends seem divided rather evenly as to whether the curve finally goes down again."*
   - 阐释：引用 Campbell (1970) 与 Ogdin (1972) 关于软件维护缺陷曲线的讨论，坦承业界资深人士对维护缺陷率最终是否收敛意见几乎平分秋色。
10. **Multics 高级语言与热点优化的真实经验** `[PDF p.199 / 书 p.185, Ch.12 Note [5]–[6]]`
    - 原话（Corbató, Saltzer, Clingen, 1972）：*"Only a half-dozen areas which were written in PL/I have been recoded in machine language for reasons of squeezing out the utmost in performance. Several programs, originally in machine language, have been recoded in PL/I to increase their maintainability."*
    - 阐释：系统主体用高级语言（PL/I）开发，最终只有大约半打极少数性能热点需要用机器语言重写以压榨极限性能；相反，不少原本用机器语言写的程序为了提升可维护性反而重写成了 PL/I。同时 Brooks 也在下一条注明了反方观点：Henricksen & Merwin (1972) 论证了实时系统中语言效率的反向担忧，并引 Corbató 名言 *"PL/I is here now and the alternatives are still untested."*
11. **Harlan Mills 对“程序员亲自守在终端前”的逆向观点** `[PDF p.199 / 书 p.185, Ch.12 Note [7]]`
    - 原话：*"Not all agree. Harlan Mills says, in a private communication, 'My [OCR 错拼为 h4y] experience begins to tell me that in production programming the person to put at the terminal is the secretary. The idea is to make programming a more public practice, under common scrutiny of many team members, rather than a private art.'"*
    - 阐释：对于第 12 章推崇的交互式终端编程，Mills 提出尖锐异议：生产级编程应该成为在团队多人共同审视下的**公开实践（public practice）**，而不是程序员独自在终端前进行的**私人手艺（private art）**。
12. **实时系统必须配备环境模拟器** `[PDF p.201 / 书 p.187, Ch.13 Note 13]`
    - 原话：*"A real-time system will require an environment simulator."*（引 Ginzberg 1965 论文）。
13. **OCR 错字与残缺逐项记录（Notes 部分）**
    - `PDF p.194`：`IBM Sys. /`（应为 `IBM Sys. J.`）；`hut`（应为 `but`）；`M,,`（应为 `M.,`）。
    - `PDF p.195`：`Comp. /`（应为 `Comp. J.`）；`symbohc`（应为 `symbolic`）。
    - `PDF p.196`：`Parnas, E. L.`（人名首字母 OCR 误识，按本版 Index p.207 应为 `Parnas, D. L.`）；`L. Parr`（应为 `L. Farr`，见 Index p.205）；`SJCQ`（应为 `SJCC`）；`G. P. Weinwurm`（应为 `G. F. Weinwurm`）；`E. P. Bardain`（Index p.203 作 `Bardain, E. F.`）。
    - `PDF p.197`：`Dfl/flmfl//^^7`（应为 `Datamation`）。
    - `PDF p.198`：`Datama-Hon`（应为 `Datamation`）；`IBM Sys. /`（应为 `IBM Sys. J.`）。
    - `PDF p.199`：**Ch.12 的注释编号 3、4、5、6、7、8 在 OCR 中完全丢失**（左栏数字未被识别，仅保留 6 段正文，按上下文与 Note [6] 中 "cited in reference 3" 可完整还原对应序号）；`'TL/I`（应为 `"PL/I`）；`S]CC`（应为 `SJCC`）；`h4y`（应为 `My`）。
    - `PDF p.200`：`'Trogram`（应为 `"Program`）。
    - `PDF p.202`：`Ordinance`（应为 `Ordnance`）；`Vol. v..`（应为 `Vol. V`）；`McMillan`（应为 `Macmillan`）；`pubhshed`（应为 `published`）。

### 3. 书里给的具体做法、步骤与案例

本节通过引用与短评，补全了多个可验证的工程案例与做法：
1. **Multics 演进与性能/可维护性权衡实践** `[PDF pp.198–199 / 书 pp.184–185]`：
   - 两代连续系统演进（Corbató, Saltzer, Clingen 1972）。
   - 具体做法：全系统用高级语言 PL/I 编写 → 实测后仅对约 6 处核心热点改写为机器语言 → 反向把原机器语言模块重写成 PL/I 改善维护性。
2. **用自动化格式化工具提升遗留语言可读性** `[PDF p.202 / 书 p.188, Ch.15 Note 3]`：
   - 案例：科罗拉多大学 D. E. Lang 开发了名为 `STYLE` 的 Fortran 自动格式化程序，把第 15 章讨论的 PL/I 自文档化排版技巧落地到 Algol 乃至 Fortran 中。
3. **实时系统的环境模拟器测试法** `[PDF p.201 / 书 p.187, Ch.13 Note 13]`：
   - 案例：M. G. Ginzberg (1965) 在测试实时系统程序时，构造专门的**环境模拟器（environment simulator）**来复现外部事件与时间流，而非仅靠静态单元测试。
4. **组织人数动态边界测算** `[PDF p.193 / 书 p.179, Ch.2 Note 1]`：
   - 贝尔实验室（Vyssotsky）以**年增员 ≤30%**控制组织演化速率；MIT（Corbató）把**年 20% 换血培训成本**显式纳入长项目计划。
5. **正反例对照** `[PDF p.195 / 书 p.181, Ch.5 Note 2; PDF p.199 / 书 p.185, Ch.12 Note [7]]`：
   - 正反例 1：OS/360 控制程序（受困于第二系统效应） vs OS/360 编译器团队（做第三/第四代系统，产物优秀）。
   - 观点交锋 2：交互式个人终端提升调试效率（Brooks 主文） vs 把编码放在团队共同审视之下避免变成“私人手艺”（Harlan Mills 反方提醒）。
   - 观点交锋 3：高级语言用于系统编程足够实用（Corbató/Multics） vs 实时系统对高级语言运行效率的担忧（Henricksen & Merwin）。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  - **组织高换血与过快并行必然破坏非正式一致性**（Ch.2 Note 1，Vyssotsky 30% / Corbató 20%）：《无限原野》多工作树并行 + 多模型（Sonnet/DeepSeek/Haiku/Opus/Gemini）频繁会话换班，本质上制造了远超 20% 换血率的上下文断层，这正是架构漂移、浅模块和 0 生产调用孤岛不断冒头的根源。解法不是继续加审卡人手或新门禁，而是**收窄并行面、围绕白石镇可玩垂直切片稳步推进**。
  - **Portman 定律警示“单测全绿 ≠ 玩家可玩”**（Ch.2 Note 2）：仓库虽有 `tests/` 下 700+ 文件、3 万行测试，但集成到真实 754 人世界后仍出现 10.5s/天、第 6 天全城渴死、动作表只有 2 个动作等问题。必须把验收锚点彻底收归真实端到端游玩（`client/` + `tools/host/serve.mjs` + `tests/e2e/vertical-slice-smoke.test.mjs`）。
  - **Bardain“27% 有效产出时间”映照治理黑洞**（Ch.8 Note 6）：本项目近 200 笔提交中 67% 未碰游戏代码/世界数据、云上全量耗时 50–90 分钟，有效产出比例甚至逼近或低于 1964 年的 27%。这为正在进行的 `SLIM-1B` 瘦身提供了强有力的工程佐证（注意：不干预正在跑的 `SLIM-1B`，后续坚持只删和修）。
  - **Glegg“纪律聚焦灵感”与精简红线的区别**（Ch.4 Note 5）：真正能聚焦灵感的是少数高信噪比的硬原则（如 `server-plugin/kernel/` ≤15 文件无领域语义、双分录账本守恒、亮圳不准硬编码红线），而不是 126 条互抄打架的 `docs/审查/现行有效裁定.json` 与 5.9 万行 `tools/accept/`。
  - **Harlan Mills“公开实践 vs 私人手艺”反向提醒主会话不要脱离代码**（Ch.12 Note 7）：主会话此前一刀切禁止碰代码，把架构与实现割裂成“只写文档”和“盲写实现”两张皮；代码设计应在真实运行与直面核心模块中公开校验，而非隔着层层派活卡和静态检查器盲人摸象。
- **可复用**
  - **Multics 式的“先通用高可维护层，后定点优化实测热点”策略**（Ch.12 Note [5]）：保持 `server-plugin/rules/` 与 `world/` 数据表驱动的通用规则原语不变，针对实测性能瓶颈（如 `feat/s2-n1` 推进 754 人耗时 10.5s/天）直接将已有的 `server-plugin/rules/sim/sim-tiers.mjs` 接入主循环，按实测剖析结果定点修热点；绝不为单个场景写特例硬编码。
  - **Ginzberg 式的“确定性世界环境模拟试跑”**（Ch.13 Note 13）：直接修缮并复用现有 `tests/e2e/vertical-slice-smoke.test.mjs`（不新建框架、不增门禁层），用确定性种子快进白石镇 7–30 天生态，直接暴露类似“60+ 种食饮缺 `material` 导致第 6 天全城渴死”的多日涌现故障，并同步校验 `saveDigest` 逐字节一致。
  - **Brooks 式的坦承边界注释法**（Ch.5 Note 2、Ch.11 Note 4–5）：在清理合并 `docs/统一底层设计/`（35 卷 5.4 万行）和过时裁定时，只保留已落地的真实机制，对未经过真实游玩验证的远期设计直接删减或标为待验证/「产品拍板」，不再把纸面设想当成已建成约束锁死实现。
- **不适用/需警惕及理由**
  - **Harlan Mills“把秘书放到终端前”（Ch.12 Note [7]）的字面分工完全不适用**：那是 1970 年代昂贵终端与打孔员分工的产物；在《无限原野》中照搬“规划者不碰代码、只交给执行者敲终端”已经证明会导致设计严重脱离实现手感。
  - **按语句数/代码行衡量生产率（Ch.8 Note 11–12，2400 语句/年）严禁复用**：在 AI 写码时代，代码行数几乎零成本，按行或按模块数评估只会制造更多 `E-ACT-WRITER-NOT-READY` 桩、孤岛导出和按 bug 误差反算断言的假绿测试。
  - **“计划丢弃第一个系统”（Ch.11 Note 4）需审慎划界**：可以果断**删和修**现有 0 生产调用的孤岛模块与坏桩，但不应借口“扔掉重来”推倒已稳定的 `server-plugin/kernel/` 内核；若涉及大幅重划首期世界范围、削减九省 31 郡目标或重构核心玩法口径，一律交由亮圳**「产品拍板」**。

---

## Index 与封底（索引与封底书介） [PDF pp.203–212 / 书 pp.189–195 及封底]

### 1. 本章具体在讲什么

本部分包含三个物理区段：
1. **Index（主题与人名索引）** `[PDF pp.203–209 / 书 pp.189–195]`：按英文字母 A–W（从 `accounting` 到 `workbook`）系统编排全书 1975 第 1 版（书 pp.v–188）的全部关键术语、工程方法、系统案例、历史人物与文艺典故。首页（p.203 / 书 p.189）注脚标明：“粗体数字表示对该主题较充分的讨论”（*Note: Bold numerals indicate relatively substantial discussions of a topic.* —— 但扫描纯文本 OCR 丢失了字体粗细信息）。
2. **空白衬页** `[PDF pp.210–211]`：全书末尾两页空白页，无正文内容。
3. **封底书介（Back Cover）** `[PDF p.212]`：给出书名、作者身份（Frederick P. Brooks, Jr., University of North Carolina at Chapel Hill）、"About the Book" 内容提要、出版商信息（Addison-Wesley Publishing Company 及 6 个出版地：Reading, Massachusetts; Menlo Park, California; London; Amsterdam; Don Mills, Ontario; Sydney）与左下角编号 `026 3215`。其中 **"About the Book" 用最后一段极其精准地提炼了全书唯一的中心论点**。

### 2. 核心观点、原则与原话要点（附页码）

1. **封底给出的全书总命题：分工导致大型项目本质不同，概念完整性是首要核心需求** `[PDF p.212]`
   - 原话：*"Although formulated as separate essays, the book expresses a central argument. Brooks believes that large programming projects suffer management problems different in kind from small ones due to the division of labor. For this reason he feels that the critical need is for conceptual integrity of the product itself, and in essay form he explores both the difficulties of achieving this unity and the methods for achieving it."*
   - 阐释：全书表面上是独立散文集，实则围绕一条主线展开——**分工（division of labor）**让大型软件项目的管理难题与小型项目在“性质上不同（different in kind）”；因此最紧迫的需求是**产品自身的概念完整性（conceptual integrity of the product itself）**，全书探索的正是实现这种统一性的困难与方法。
2. **全书定位：OS/360 一线经验 + 事实与个人/同行观点的融合** `[PDF p.212]`
   - 原话：*"These essays draw from his own experience as project manager for the IBM System/360 and for OS/360, its operating system. In the essays, the author blends facts on software engineering with his own personal opinions and the opinions of others involved in building complex computer systems."*
   - 阐释：本书既有客观工程事实，也坦承掺入了 Brooks 个人及多位一线系统建设者的主观经验判断，并非纯数学定理集。
3. **从索引条目密度透视 1975 第 1 版的完整知识骨架** `[PDF pp.203–209 / 书 pp.189–195]`：
   索引本身构成了 1975 版的“概念词频地图”，高频核心概念集中于六大簇：
   - **概念完整性与架构簇**：`integrity, conceptual`（35, 36, 42, 43, 62, 80, 142）、`architect`（37, 54, 62, 66, 79）、`architecture`（44, 143）、`aristocracy`（39, 44, 46）vs `democracy`（44）、`specification`（下分 architectural / functional / interface / internal / performance / testing the / written 七个子项）。
   - **沟通与组织分工簇**：`communication`（16, 17, 35, 54, 74, 78, 79, 88, 100, 111，全书跨度最广的词条之一）、`organization`（含 matrix-type / tree / change）、`surgical team`、`chief programmer`、`copilot`、`program clerk`、`editor`、`language lawyer`、`toolsmith`、`tester`、`producer`、`technical director`、`Plans and Controls team`、`dual ladder of advancement`、`sociological barrier`、`Tower of Babel`。
   - **排期、估算与布鲁克斯定律簇**：`Brooks's Law`（25）、`man-month`（16）、`estimating`（14, 21, 88, 109, 155, 182）、`productivity, programmer`（21, 30, 88, 94, 135, 179, 182）、`milestone`（22, 25, 154, 158）、`critical-path schedule` / `PERT chart`、`regenerative schedule disaster`（21）、`optimism`（14）。
   - **变更、维护与熵增簇**：`change`（control of / design / organization）、`quantization of change`（62, 118, 150）、`entropy`（122）、`second-system effect`（51）、`pilot plant` / `throw-away`（116）、`scaling up`（36, 116）、`program maintenance`（120）、`obsolescence`（9, 26, 123）。
   - **工具、调试、测试与文档簇**：`debugging`（component / high-level language / interactive / on-machine / sequential nature of / system）、`scaffolding`（34, 148）、`dummy component` / `dummy file` / `miniature file`（148）、`playpen`（133, 149）、`system integration sublibrary`（133）、`formal progression of release`（133）、`purple-wire technique`（149）、`testing`（component / system / regression / specification / product test）、`documentation`（6, 32, 33, 122, 164）、`self-documenting program`（118, 171）、`workbook`（75）、`flow chart`（167）。
   - **空间、时间与信息表示簇**：`size, program`（30, 98, 135, 175）、`speed, program`（30, 98, 135）、`trade-off`（size-function / size-speed）、`representation, of information`（102）、`interpreter, for space-saving`（102）、`overlay`（56, 99, 129）、`space allocation`（108, 111）。
4. **版本范围核验** `[PDF pp.203–209 / 书 pp.189–195]`：
   - 索引最高正文页码止于书 p.175（Ch.15 末）及注释 p.188，完全印证本扫描本为 1975 第 1 版原貌。
5. **OCR 错字与排版信息丢失逐项记录（Index 与封底）**
   - **全局样式丢失** `[PDF p.203 / 书 p.189]`：注脚声明粗体页码代表重点讨论，但纯文本 OCR 无法保留粗体，故无法从本提取文本中直接辨认各词条的粗体主讨论页。
   - `PDF p.204 / 书 p.190`：`Conway, M. E., Ill, 183`（`Ill` 为 `111` 的 OCR 误识）；`discipline, 46, 54, bb`（`bb` 为 `66` 的 OCR 误识）。
   - `PDF p.205 / 书 p.191`：`HaiT, J.`（应为 `Harr, J.`）；`IBM 704, 5b`（`5b` 为 `56` 的 OCR 误识）。
   - `PDF p.206 / 书 p.192`：`Nanus, B., 8.8, 182`（`8.8` 为 `88` 的 OCR 误识）。
   - `PDF p.207 / 书 p.193`：`Piestrasanta, A. M.`（原书或 OCR 拼写差异，通常作 Pietrasanta）；`PROCEDURE'`（末尾多出单引号）。
   - `PDF p.209 / 书 p.195`：`TESTRAN debugging facility, bl , 146`（`bl` 为两位页码的 OCR 残缺误识，原字样不可靠，不作臆测）。
   - `PDF p.212`（封底）：`Menio Park, California`（应为 `Menlo Park, California`）；底部印有 `026 3215`（原样记录，不臆测是否为残缺书号或出版社目录码）。

### 3. 书里给的具体做法、步骤与案例

索引虽为检索工具，但它把全书出现过的真实系统案例、工程工具与跨域参照完整汇聚成了一张全景清单：
- **索引覆盖的真实软件/硬件系统案例**：IBM System/360（Models 30, 65, 75, 165）、OS/360、IBM Stretch 及 Stretch OS、IBM 650/701/704/709/1401/7090、1410-7010 DOS、IBSYS (7090)、Share 709 OS、Project Mercury Real-Time System、MULTICS、DEC PDP-8、PDP-10 Time-Sharing System、TSS/360、Bell Labs Electronic Switching System (ESS)、Cambridge Multiple-Access System、ARPA network、PL/C 编译器。
- **索引汇集的编程语言与工具手段**：PL/I、APL、Algol / Algol 68、Fortran / Fortran H、TRAC、BNF、TESTRAN、macro library、catalogued procedure、text editor、microfiche、performance/logic/environment simulator、scaffolding、dummy/miniature file、playpen、system integration sublibrary、formal progression of release、purple-wire technique、telephone log、workbook、PERT chart。
- **索引体现的跨学科类比风格**：Brooks 大量借助建筑、艺术、历史与文学来阐明软件工程道理（如兰斯大教堂 `Reims Cathedral` 与建筑师 `Jean d'Orbais`、老勃鲁盖尔巴别塔 `Breughel, P., the Elder` / `Tower of Babel`、巴赫 `Bach, J. S.`、塔科马海峡大桥 `Tacoma Narrows Bridge`、安托万餐厅 `Restaurant Antoine`、莎士比亚、歌德、索福克勒斯、C. S. 路易斯、帕斯卡、斯威夫特、海因莱因、多萝西·塞耶斯、富兰克林、贝比·鲁斯、罗斯福、杜鲁门等）。

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  - **用封底“唯一中心论点”诊断《无限原野》的核心病灶**：Brooks 把全书归结为一句话——**分工带来本质不同的管理难题，因此产品自身的概念完整性是压倒一切的关键需求**。对照《无限原野》，当前恰恰因为高强度多角色分工（主会话 + Sonnet/DeepSeek + Haiku + Opus/Gemini + 多工作树）与过度扩张的先期文档（35 卷 5.4 万行）和治理体系（6.2 万行），把注意力消耗在协调与审卡上，反而让**产品自身的概念完整性**被撕裂（64 个规则模块与只有 2 个动作的 `world/actions/core.json` 脱节、食饮数据缺 `material` 导致模拟崩盘）。
  - **概念体系收束 vs 规范碎片打架**：整本《人月神话》的索引呈现出高度自洽的一套核心术语网络；反观《无限原野》长期存在 `CLAUDE.md`、`docs/派活卡头规矩.md`、126 条 `docs/审查/现行有效裁定.json`、35 卷设计等多份文件互相抄袭打架的问题。越是跨会话多 AI 协作，越需要**单一、精炼、无自相矛盾的概念源头**。
- **可复用**
  - **以“产品概念完整性”为手术刀做减法和修复**：沿着封底这一条总原则，直接指导对现有代码与文档的删修工作——
    1. 清理 `server-plugin/rules/` 中 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩；
    2. 在规则层/原语层打通 `world/actions/core.json` 的通用动作能力，并补齐 `world/` 中缺失的基础数据（如 60+ 种食饮的 `material`），把分散的规则模块重新缝合成一个真实可玩的白石镇闭环；
    3. 将互相打架的多份规矩文档收束删减为唯一简洁指引（只删和修，不新增门禁/审查层，不干扰正在运行的 `SLIM-1B`）。
  - **极简核心概念词汇表**：不必大造新文档，只需在现有唯一权威项目说明中维持一份极短的术语锚点（L0 内核 15 文件边界、规则层原语、双分录账本、`saveDigest` 确定性重放、`sim-tiers` 分层模拟、`world/` 数据表驱动），让每次换班接手的 AI 能迅速对齐同一套概念模型。
- **不适用/需警惕及理由**
  - **绝不要照搬成书式的“大索引/全套文档体系”建设冲动**：索引是书籍定稿后供读者查阅的附属物，不是软件开发过程中的治理前提。《无限原野》已经写过 5.4 万行先期设计，当前绝不需要再花力气编写宏大文档或维护新索引工具，必须把时间还给可运行的游戏代码与真实试玩。
  - **警惕用静态门禁强行“保卫”概念完整性**：概念完整性必须靠清晰的公共原语架构（`server-plugin/kernel/` 与规则层通用机制）和真实游玩闭环来达成，而绝不能靠堆叠 `tools/accept/` 静态扫描器或新增审查层——历史已经证明静态门禁极易被豁免文件绕过（如 `handles.mjs` 中文正则案例），还会制造假绿测试。
  - **产品范围与自由度边界的裁剪属于「产品拍板」**：围绕白石镇首片重塑“概念完整性”时，哪些玩法原语优先打通、哪些九省 31 郡远期机制暂缓或删减，涉及产品核心定义，均须交由亮圳**「产品拍板」**，工程侧不得擅自越界裁剪。

---

