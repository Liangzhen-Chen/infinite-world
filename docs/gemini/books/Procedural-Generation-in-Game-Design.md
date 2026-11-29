# 《Procedural Generation in Game Design》逐页精读骨架

- **作者**：Tanya X. Short & Tarn Adams (Editors)
- **来源**：`F:/dnd-tmp/books/379214601-Procedural-Generation-in-Game-Design-1.pdf`
- **实际版本**：CRC Press 2017 第 1 版（339 页）
- **完整性与异常披露**：完整可读（339 页、609,869 字符，含 Preface + Parts 1–4, Ch.1–27 + Index；23 页纯图/空白页为封面、篇页与插图）。
- **阅读范围**：全部 18 个阅读单元（第 1 页至第 339 页，100% 逐页覆盖、无跳读）
- **完成时间**：2026-11-29 16:54 UTC

---

<!-- unit:u00 pages:1-31 -->

# 《Procedural Generation in Game Design》逐页精读：u00（Front Matter & Preface / Chapter 1）

> **版本核对**：Tanya X. Short & Tarn Adams (Eds.), *Procedural Generation in Game Design*, CRC Press / Taylor & Francis Group, 2017 第 1 版（全书共 339 页；ISBN 978-1-4987-9919-5 平装 / 978-1-138-74331-1 精装；LCCN 2016054480）。本单元覆盖 **PDF pp. 1–31**（含空白页 PDF pp. 1、3、17、21，全书目录 pp. v–xv，Derek Yu 序言 pp. xvii–xviii，Section I 导言 p. 1，以及第 1 章 pp. 3–12）。
> **原文校对说明**：本单元文本清晰完整，无 OCR 截断；仅版权页图书馆编目（CIP）主题词中存在一处原书印刷拼写错字 `Compter games--Design.` `[PDF p.5]`。

---

## Front Matter、全书目录、Preface（Derek Yu）与 Section I 导言（PDF pp. 1–21 / 书 pp. v–xviii, 1）

### 1. 本章具体在讲什么

这一部分构成全书的出版信息、知识地图与总基调，按页序分为四块：

1. **扉页与版权编目页（PDF pp. 1–5）**：确立两位主编的身份——Tanya X. Short（独立工作室 Kitfox Games 联合创始人）与 Tarn Adams（《矮人要塞 / Dwarf Fortress》共同作者），由 CRC Press 于 2017 年出版，归类于计算机科学/游戏关卡设计（LCC `QA76.76.C672 S543 2017` / DDC `794.8/1536`）。
2. **全书目录（PDF pp. 6–16 / 书 pp. v–xv）**：完整列出全书 4 大部分、27 章加索引的架构：
   - **Section I: Procedural Generation（方法论与原则，Ch.1–5，书 pp. 1–55）**：覆盖何时/为何用 PCG（Darren Grey）、输出控制：无聊与混沌的平衡（Kenny Backus）、美学与氛围（Liam Welton，以 *Sunless Sea* 为例）、模块化设计（Jason Grinblat，模块/格式塔/共享底层机制/正交性/等价影响力/可记忆的不对称）、伦理 PCG（Dr. Michael Cook）。
   - **Section II: Procedural Content（内容生成实战，Ch.6–17，书 pp. 57–184）**：依次覆盖关卡设计三联章（Chris Chung 案例、Jim Shepard 手工融合与 *Dungeonmans* 伪代码、Evan Hahn 建筑与破坏的七步生成法）、循环生成与锁钥图（Dr. Joris Dormans，含 8 组锁钥属性与瓦片图）、世界生成与质性 PCG（Dr. Mark R. Johnson）、谜题生成与“玩家希望作为资源”（Danny Day，*Desktop Dungeons*）、程序化逻辑与“出老千式的舒服随机”（Ben Kane）、程序化 AI 与方言/对话系统（Dr. Mark R. Johnson）、敌人波次 4 种算法（Wyatt Cheng）、生成式美术（Loren Schmidt）、生成式艺术玩具（Kate Compton）、程序化音频与作曲（Bronson Zgeb，*Skipping Stones*）。
   - **Section III: Procedural Narrative（程序化叙事，Ch.18–21，书 pp. 187–228）**：故事文法与指标引导生成（Ben Kybartas）、涌现式叙事与故事体积（Jason Grinblat，*Fiasco* 案例）、诗歌生成（Harry Tuffs）、角色与人格设计（Emily Short，含对话分层、四条创作原则、四种高频策略与三大陷阱：过度泛化、过度写实、失控模拟）。
   - **Section IV: The Procedural Future（分析工具、算法与意义，Ch.22–27，书 pp. 231–312）**：理解生成结果与表达域可视化（Gillian Smith，直方图与距离聚类）、内容工具案例（Kepa Auwae）、自动化游戏调参五步法（Aaron Isaksen）、生成规则本身（Dr. Michael Cook）、核心算法与技术手册（Brian Bucklew，覆盖 PRNG/可复现序列/种子哈希/正态与加权分布、高度图、L-System 与马尔可夫链、随机游走/元胞自动机/沉降/王氏瓦片、BSP/Voronoi/Dijkstra 图/树映射）、以及游戏与质性 PCG 中的“意义”（Dr. Mark R. Johnson）。末尾附 Index（书 p. 313）。
3. **序言 Preface（PDF pp. 18–19 / 书 pp. xvii–xviii）**：由 *Spelunky* 作者 **Derek Yu** 撰写。他从“程序生成听起来冰冷无情”的刻板印象切入，反驳“手工内容一定更自然”的直觉，用自己的成长脉络（*Hack* → *Dwarf Fortress* → *Spelunky*）阐明“对玩家的一点冷漠反而是好事”“程序生成不等于没有人类手作，而是握画笔的手法更靠后”，最后指出 PCG 正在走出地牢生成，迈向图形、音乐与叙事的广阔荒野。
4. **Section I 导言（PDF p. 20 / 书 p. 1）**：编者用极冷静的辩证口吻为第一部分定调——先泼冷水（PCG 是利器，也是毁掉游戏设计的绝佳方式），再点明其不可抗拒的魅力（个人旅程与玩家共同经验的平衡），最后预告 Section I 将围绕时机、平衡、对象管理、坚守愿景与社区责任展开讨论。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **手工内容反而可能更“人工、虚假”** `[PDF p.18 / 书 p.xvii]`
   - 原话：*"hand-made content can feel far more artificial than what an algorithm can produce."*
   - 阐释：当设计师拥有绝对控制权时，极易过度设计（overdesign）、牵着玩家鼻子走，让玩家感觉“不像在冒险的英雄，而像在参加寻宝游戏的孩子”（*"less like a hero on an adventure and more like a child on a scavenger hunt"*）。
2. **“对玩家带有一点冷漠”反而是真实感与惊喜的来源** `[PDF p.18 / 书 p.xvii]`
   - 原话：*"a little bit of indifference toward the player can be a good thing. The real world, after all, doesn't care if there's anything of interest to us at our destination or even if we have a destination, and that makes it all the more exciting when something interesting does happen."*
   - 阐释：真实世界并不围绕主角的“目的地”刻意摆盘；正因为世界本身“不在乎玩家”，偶发的精彩才显得格外真实、令人兴奋。
3. **深度规则+程序世界足以压倒简陋画面，超越“漂亮但受限”的 3A** `[PDF p.18 / 书 p.xvii]`
   - 原话：*Hack* 的 ASCII 画面即便按 1982 年标准也十分简陋，但围绕随机地牢的聪明设计让它“深到够玩一辈子”（*"deep enough to last a lifetime"*）；2006 年的 *Dwarf Fortress* 仅比 *Hack* 多几步视觉表现，却以生成整个大陆和数百年角色历史打破了主流 3A“美丽但处处受限”（*"beautiful but restrictive"*）的失望。
4. **程序生成也服务于创作者自身：小改动引发连锁可能，让开发多年仍保持新鲜** `[PDF pp.18–19 / 书 pp.xvii–xviii]`
   - 原话：*"Making small changes behind the scenes could lead to a cascade of new possibilities, and the randomization that made roguelikes so replayable to players also kept the game fresh for me even after years of working on it."*
5. **程序生成≠无人手作，而是“间接控制”的艺术** `[PDF p.19 / 书 p.xviii]`
   - 原话：*"Using procedural generation doesn't mean that there's no human hand involved in the design, but only that the hand is less direct in its control. It's similar to how a painter might hold the paintbrush closer to the end of the handle to create looser, more painterly brush strokes."*
   - 阐释：写好一个能产出好玩关卡的算法需要大量人工打磨（handiwork），就像画家握在笔杆末端，以换取更松弛、更具绘画感的笔触。
6. **PCG 的双刃剑本质：同样是“毁掉游戏设计的绝佳途径”** `[PDF p.20 / 书 p.1]`
   - 原话：*"Procedural generation is a powerful tool and a great way to ruin your game design."*
   - 阐释：人类美术师/作家能够彼此配合、忠于整体愿景，避开平淡、凌乱、重复与荒诞；而程序内容难以控制，且**即便驯服了输出，最终付出的高昂代价也可能并不比手工脚本更好**（*"even when the output is tamed, it might add up to a costly result no better than a scripted one"*）。
7. **优秀 PCG 兼具“独一无二的个人旅程”与“可分享的共同经验”** `[PDF p.20 / 书 p.1]`
   - 原话：*"Players can have their own personal journey but still have enough common experience to share their tales with others, working together to define what any given procedural game is and what it can become."*
   - 阐释：既不是千篇一律，也不是彻底支离破碎到彼此无话可说；社区能够通过互相讲述各自遭遇，共同定义一款程序生成游戏是什么。

---

### 3. 书里给的具体做法、步骤与案例

本部分为序言与导言，未给出代码步骤，但给出了关键的设计谱系与全书路线图：

- **设计谱系案例（Derek Yu）**：
  1. ***Hack*（1982 年后早期 Roguelike，继 *Rogue* 之后）** `[PDF p.18 / 书 p.xvii]`：极简 ASCII 视觉 + 围绕随机地牢的系统深度，证明表现层简陋不阻碍极致耐玩。
  2. ***Dwarf Fortress*（Tarn & Zach Adams，2006 首发）** `[PDF p.18 / 书 p.xvii]`：模拟（simulation）与 Roguelike 的混合体，不止生成地牢，而是生成整片大陆以及跨越数个世纪的角色历史。
  3. ***Spelunky*（Derek Yu）** `[PDF pp.18–19 / 书 pp.xvii–xviii]`：将 Roguelike 的随机关卡生成跨界移植到横版平台跳跃游戏中，在多年迭代中发现“幕后微小改动→大量涌现组合”的杠杆效应，也切身体会到算法背后海量的人工雕琢。
- **全书结构映射（可供后续精读按图索骥）**：目录本身即一张完整的 PCG 工程分工图——先定策略与边界（Section I）→ 再做具体子系统（地图/世界/逻辑/AI/波次/视听，Section II）→ 再攻克最难的叙事与人物（Section III）→ 最后建立度量、自动化调参、基础算法库与哲学意义的闭环（Section IV）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  - **“对玩家的一点冷漠”与《无限原野》北极星高度同构**：Derek Yu 强调“真实世界不在乎玩家目的地有没有好东西，正因如此偶然发现才令人激动”，这直接印证了《无限原野》的核心主张（`docs/产品原则.md`：“人和精怪有自己的需要、作息、记忆与关系，玩家不在场时世界照样演化”）。在后续补齐 `world/actions/` 与事件调度时，切忌为了讨好玩家把世界写成“寻宝式牵手脚本”，而应让事件从 NPC 自身需求与规则（`server-plugin/rules/body/`、`economy/`、`social/`）自然涌现。
  - **用极简前端承载深度模拟的正当性**：*Hack* 与 *Dwarf Fortress* 的先例说明，当前 `client/` 仅有 473 行极简 Web 界面完全不是短板；真正卡住体验的是 `world/actions/core.json` 动作稀缺与 754 人模拟未闭环，而不是美术包装。
  - **提前按全书目录锁定高价值精读章节**：对《无限原野》最直接对口的是 **Ch.4（模块化与正交性，对口 64 个规则模块协同）**、**Ch.10（世界生成与质性 PCG，对口 `rules/gen/` 与 `rules/place/`）**、**Ch.13（AI 与对话）**、**Ch.19 & Ch.21（涌现叙事与角色人格，对口 NPC 记忆/关系及“过度写实/失控模拟”陷阱）**、**Ch.22 & Ch.24（表达域可视化与自动化调参，对口数值均衡和第 6 天全城渴死类模拟崩盘诊断）**、**Ch.26（算法工具箱，对口 `det-math.mjs`、`heightfield.mjs`、`sample.mjs`）**。

- **可复用**
  - **“握在笔杆末端”的设计分工心智**：《无限原野》坚持“规则引擎是唯一真相、LLM 只是可选理解/叙述层”，引擎写的是“画笔规则”（原语与数据表 `world/ontology/`、`world/rules/`），不是写死单一剧本；同时记住 Derek Yu 的提醒——写好间接控制规则本身需要实打实的试玩打磨，而不能脱离实际游玩只在纸上画 35 卷架构（`docs/统一底层设计/`）。
  - **“个人旅程 + 可分享共同经验”作为世界锚点标准**：九省 31 郡的地理骨架（`world/geo/`）与白石镇+5 村的共同设定提供玩家间可交流的“共同经验”，而个体演化、经济波动与随机际遇提供“个人旅程”。

- **不适用/需警惕及理由**
  - **警惕 Section I 导言的正面警告：“驯服输出后代价高昂，结果却不比手工脚本更好”**：项目目前已出现“64 个规则模块 + 35 卷设计 + 1.4 万行游戏本体 vs 曾高达 6.2 万行治理/验收工具”的严重失衡。在核心可玩循环（吃喝、劳作、交易、移动、社交等动作接入 `world/actions/core.json`）尚未跑通前，绝不可继续把精力花在更复杂的生成框架或新的验收/门禁层上（严守亮圳红线：**只许删和修，不新增门禁或审查层**）。
  - **「产品拍板」**：在“世界对玩家的冷漠度”上，需要亮圳明确白石镇开局（首片体验）是完全冷漠的纯粹沙盒，还是保留轻度世界内引导（如村中告示/亲友托付等不破坏真实感的自然钩子），以防玩家进入后因完全无锚点而流失。

---

## Chapter 1: When and Why to Use Procedural Generation（Darren Grey）（PDF pp. 22–31 / 书 pp. 3–12）

> 作者背景：Darren Grey，知名 Roguelike 播客 *Roguelike Radio* 主持/评论人。

### 1. 本章具体在讲什么

本章系统回答开发立项与迭代过程中最根本的三个问题——**何时介入 PCG（When）**、**何时不该用 PCG（When it's a bad idea）**、以及**为什么要使用 PCG（Why）**，全文按三大板块展开：

1. **规划何时使用 PCG（Planning When to Use Procedural Generation，PDF pp. 22–24 / 书 pp. 3–5）**：从项目排期与预算失控的风险出发，按 PCG 在设计中的耦合程度划分为四种集成模式——**整体核心型（Integral）**、**内容起草型（Drafting Content）**、**独立模式型（Modal）**、**局部切块型（Segmented）**，逐一分析各自的介入时机、代码精细度要求、生命周期维护成本与回退余地。
2. **何时 PCG 是个糟糕的主意（When PCG Is a Bad Idea，PDF pp. 24–27 / 书 pp. 5–8）**：给 PCG 贴上风险警示标签，逐条剖析六大反面场景与常见坑——**质量保证（QA）困难与过度约束/拼接块（quilted-content）的乏味**、**工期与预算受限（省时神话破灭）**、**高度作者导向体验（线性叙事与精确反应类平台游戏）**、**竞技多人平衡难题**、**资源不足退化为“单纯随机（Just Random）”**、以及**过度依赖 PCG 掩盖空心核心玩法（Overreliance on PCG）**。
3. **为何使用 PCG（Why Use Procedural Generation?，PDF pp. 27–31 / 书 pp. 8–12）**：将动机一分为二：
   - **功利/理性理由（Utilitarian，8 条）**：省时（含两种常见混合工作流与反证）、可扩展乘数效应、可重玩性、代码跨项目复用、严格强制执行规则、模拟现实、突破手工难以企及的尺度与细节、突破硬件/存储等技术限制。
   - **独特/感性理由（Unique，9 条）**：独一无二的个人体验、开辟全新玩法与交互模式、把生成规则本身变成玩家输入接口、连设计师都无法预测的惊喜、鲜活的反应式生命系统、非人的奇异创造力、映照与折射人性、无限带来的灵感震撼、以及最纯粹的“创造一个创造者”的乐趣。

---

### 2. 核心观点、原则与原话要点（附页码）

#### 一、四种 PCG 规划模式（When）

1. **整体核心型（Integral）必须“从摇篮到坟墓”严密开发** `[PDF pp.22–23 / 书 pp.3–4]`
   - 原话：*"Holistic use of procedural content needs tight development from cradle to grave."*
   - 要点：若游戏从构思起就全面依赖 PCG（无论是靠随机性支撑核心玩法，还是靠体量实现愿景），绝不可低估其耗时；任何项目方向变动都会波及整个代码库；算法必然需要反复起草与重写，其余游戏内容都围绕它生长；调试与微调会延续到**发售后**，且任何微小改动都会对玩家体验产生广泛连锁影响。
2. **内容起草型（Drafting Content）早开始、早锁定、工期可预测** `[PDF p.23 / 书 p.4]`
   - 要点：PCG 仅用于早期批量生成粗稿（如大片地形、数百道可解谜题），代码无需高度精雕细琢；一旦产出完成，生成器即被锁定（locked down），交由人类设计师（*"flesh-based designers"*）手工筛选与润色，排期远比整体核心型可控。
3. **独立模式型（Modal / "Infinity Mode"）低成本但易流于肤浅随机** `[PDF p.24 / 书 p.5]`
   - 要点：作为主线之外的独立模式（可后置、作 DLC 甚至交给 Mod 社区），因可沿用主游戏资产与清晰预期而成本较低，但也因此受限于既有框架，往往“更偏随机而非真正程序化”（*"more random than procedural"*），常见退化形态是仅仅刷几波随机敌人。
4. **局部切块型（Segmented）低风险、可安全回退** `[PDF p.24 / 书 p.5]`
   - 要点：把 PCG 隔离在单个独立功能里（程序化音乐、某个视觉特效、单个特殊房间），按该功能自身排期接入即可，无全局连锁风险；一旦受阻，有明确的兜底退路——直接回退为手工制作（*"as a contingency you can simply revert to hand-generated content instead"*）。

#### 二、六大警示：何时不该用 PCG（Bad Idea）

5. **PCG 风险警示总纲** `[PDF p.24 / 书 p.5]`
   - 原话：*"PCG comes with a warning label. It can be a black hole, a slippery slope, a project risk, and a dark abyss."*
6. **QA 困境、过度约束悖论与拼接块陷阱** `[PDF p.25 / 书 p.6]`
   - **0.1% 长尾缺陷无法靠人工穷举**：测试人员不可能跑完所有生成结果，0.1% 的致命 Bug 只会在面向广大玩家发售后暴露。
   - **大厂对失控的本能排斥**（原话故事）：开发者展示生成器瞬间产出 100 个关卡，老板却说：*"Just send those 100 levels to the QA team, but we're not having the generator live in the game."*（“把这 100 关交给 QA 就行，游戏上线别带活的生成器。”）
   - **约束与多样性的两难**：连通性测试、最低难度校验等自动化测试与约束虽能降风险（通常也是好设计），但过度约束会让关卡变得千篇一律（*"over-constrained, 'samey' levels"*），且开发成本大增。
   - **拼接块（Quilted-content PCG）的局限**：用预制块现场拼合（如 *Diablo*）容易过 QA，但变化度最低，玩家很快认出重复模块和套路，反复游玩后显得陈旧乏味。
   - **独立开发者的资源悖论**：独立开发者因无老板掣肘、声誉包袱轻而最敢实验 PCG，却恰恰最缺时间和资源去写完备约束与自动化测试脚本。
7. **“省时”往往是伪命题，工期紧时手工更可控** `[PDF pp.25–26 / 书 pp.6–7]`
   - 原话：*"PCG is often touted as a time-saver, but there is no guarantee this is the case."*；*"You might hope that making a level generator will take less time to make than hand-designing 10 levels, but you don't know that, and in the end, it might be that 10 levels is just fine for your game."*
   - 要点：尤其在缺乏现成代码的领域，写生成器的复杂度和后续联动调参成本常超出预期；预算和工期紧张时应三思并预留充足应急缓冲（contingency）。
8. **作者导向体验的边界：线性叙事与背板式精确操作** `[PDF p.26 / 书 p.7]`
   - 要点：线性剧情游戏往往会被不贴合意图的内容拖累；精确时机与落点、依赖失败重试背板及利用玩家心理的“坑人妙招（'gotcha' moments）”的游戏（如 *Super Meat Boy*）不适合 PCG。
   - **重要例外**：设计极其精良的程序化系统若能将玩家行动及其后果深度融入后续生成，反而能产生比传统线性游戏更强烈的“量身定做感”（*"far more effective feeling of an authored experience than a traditional linear game"*），但代价极高。
9. **竞技多人游戏对微小失衡零容忍** `[PDF p.26 / 书 p.7]`
   - 要点：RTS 地图的出生点、资源、威胁、地形稍有偏差就会导致胜率严重倾斜；强制对称地图可解平衡问题，但常牺牲美学或其他设计目标。
10. **没资源做精就会退化为“纯随机（Just Random）”** `[PDF p.27 / 书 p.8]`
    - 要点：平庸、雷同、乏味的纯随机不如不用（文中提前交叉引用 Ch.2）。
11. **红线警告：绝不能拿 PCG 当拐杖掩盖空洞的核心玩法** `[PDF p.27 / 书 p.8]`
    - 原话：*"Sheer variety, even well-designed variety, is not enough if you do not have the core mechanics and interactions to let the player have fun with what's on offer."*
    - 原话：*"Procedural content should not be relied on to make your game special, and you should never lose sight of core gameplay experience."*
    - 阐释：哪怕多样性本身设计得再好，如果缺乏让玩家与世界互动取乐的核心机制，游戏依然空心。

#### 三、为何使用 PCG：8 条功利理由 + 9 条独特理由（Why）

12. **功利理由（Utilitarian，PDF pp. 27–29 / 书 pp. 8–10）**：
    - **省时（Time-saving）**：适合大规模内容，但作者再次提醒 *"time-saving is sometimes a myth"*（平衡与调试可能比手工还耗时）。
    - **可扩展的杠杆效应（Expandable）**：模块化生成器让每一次新特性或手工润色都能乘数级作用于无数输出，而非只改一处。
    - **可重玩性（Replayability）**：手工无法覆盖成千上万局的变化体验。
    - **代码可复用（Reusable code）**：同一套生成器改参数或拆模块即可跨题材复用（沙漠→冰山、图像处理中间阶段复用、火焰蔓延模拟器→瘟疫传播器）。
    - **严格执行规则（Rules enforcement）**：无 Bug 的代码在执行连通性、难度平衡、谜题可解性乃至建筑规范/物理定律上，比人类设计师严谨得多。
    - **模拟现实（Modeling reality）**：模拟主义与基于元胞的算法能自然复现地形侵蚀、生命扩散与“现实世界的杂乱感”（*"messiness of reality"*）。
    - **超越手工的尺度与细节（Scales and detail hard to do by hand）**：星系、分形细节、无尽世界，是“有大野心的小团队”（*"small teams with big ambitions"*）的关键杠杆。
    - **突破技术限制（Overcome technical limitations）**：早期受限于存储介质；如今在极小代码量演示（demo challenges）以及穿戴设备、嵌入式硬件等新兴平台上仍有潜力。
13. **独特理由（Unique，PDF pp. 29–31 / 书 pp. 10–12）**：
    - **个体化体验（Individual experiences）**：给玩家一段此前无人见过、以后也不会再现的“无限切片（slices of infinity）”；响应式 PCG 更可因人定制，极易留下记忆点与谈资。
    - **催生新玩法与交互模式（New gameplay/interaction modes）**：生成规则本身就是玩法规则，高手甚至可以反过来“玩弄/博弈生成器”（*"game the generators"*）；活的程序效果持续抓住注意力。
    - **让玩家直接操控生成系统（Player input）**：玩家必须内化底层算法规律（如元胞自动机）来操控系统通关。
    - **连作者自己也无法预测（Unpredictable）**：对 QA 是惊吓，对创作者却是罕见的礼物——让设计师也能像普通玩家一样享受自己的作品。
    - **鲜活的演化系统（Living system）**：火、洪水、岩浆、天气、人口、文明、疾病、文化——特别是**基于邻域的决策机制（neighbor-based decision making）**能在大规模下涌现出逼近现实规律的复杂变化，而手工内容与之相比总是显得重复。
    - **非人的创造力（Inhuman creativity）**：计算机思维方式不同于人类“肉脑（meat-based brains）”，会推演出人类根本想不到的逻辑极端（从离奇关卡到爆笑/骇人的 3D 程序动画 Bug）。
    - **人性的映照与折射（Reflections and refractions of humanity）**：几乎所有 PCG 都建立在人类设计的基础组件之上，因而输出的是人类自身创造力的扭曲倒影与折射（如 Twitterbots、小说生成器，甚至根据玩家社交关系生成游戏）。
    - **无限的灵感（Inspiration of infinity）**：约束良好的生成器让人感到“驾驭无限”，无约束地形生成器则让人对无限产生敬畏。
    - **纯粹的乐趣（Fun）**：按下按钮、改个数字、看着活生生的玩具不断变幻——计算机里装着数百万颗骰子，*"What greater than to create a creator?"*（“还有什么比创造一个创造者更美妙的呢？”）。

---

### 3. 书里给的具体做法、步骤与案例

本章属战略决策章，未提供伪代码，但给出了明确的工作流拆分、选型决策框架与大量正反游戏案例：

1. **两种主流大世界混合制作流程** `[PDF p.27 / 书 p.8]`：
   - **流程 A（先生成后手工）**：程序化世界生成（procedural world gen）→ 人类设计师手工精修关键细节（典型如 *Skyrim*）。
   - **流程 B（先手工后生成）**：人类先手工搭建世界框架 → 用程序化工具批量填充细节变化（树木、草地、建筑等）。
2. **风险缓解具体做法（附副作用评估）** `[PDF pp.24–26 / 书 pp.5–7]`：
   - 局部隔离法（Segmented）+ 回退手工应急方案（contingency）。
   - 离线起草锁死法（Drafting Content）：生成器跑完即锁定，不再带入线上运行时，规避运行时长尾 QA 风险。
   - 自动化校验法：对关卡生成器加连通性测试（connectivity tests）、最低难度测试（minimum difficulty tests）与规则约束，但必须警惕过度约束导致“千篇一律”。
   - 预制块拼合（Quilted-content）：平衡 QA 通过率，但需接受中后期套路暴露的风险。
   - 竞技地图对称化：保证多人公平，但需权衡美学损失。
3. **书中列举的全部具体游戏与系统案例**：
   - ***Rogue* & *Spelunky*** `[PDF pp.22, 29 / 书 pp.3, 10]`：Integral 型核心玩法依赖随机内容；同时 *Spelunky* 高手玩家会反过来预测和利用生成器规律，把 PCG 本身变成可博弈的玩法元素。
   - ***Elite* / *Frontier: Elite II* / *Elite: Dangerous*** `[PDF pp.22, 29 / 书 pp.3, 10]`：Integral 型以体量实现愿景；*Frontier: Elite II* 仅用一张 720 KB 软盘（小于现代一张 3D 贴图）存下整片银河，是突破技术限制的经典；*Elite: Dangerous* 展现小团队借 PCG 触及手工无法企及的星系尺度。
   - ***No Man's Sky*** `[PDF pp.22, 27, 29 / 书 pp.3, 8, 10]`：正反双面案例——正面代表小团队借助 PCG 实现宏大尺度；**核心反例**则在于过度营销“Every Atom Procedural（万物皆程序化）”，被批评虽然宇宙庞大美丽但玩法肤浅，印证“过度依赖 PCG 无法弥补核心玩法的缺失”。
   - ***Skyrim*（上古卷轴 5）** `[PDF pp.23, 27 / 书 pp.4, 8]`：Drafting Content 典型——程序化生成大地图骨架后由人工精修。
   - ***Lufia II*（Ancient Cave 古代洞窟）& *Rust*（程序化地图）** `[PDF p.24 / 书 p.5]`：Modal 型（独立“无限模式”/附加模式）案例。
   - ***Diablo* 系列** `[PDF p.25 / 书 p.6]`：Quilted-content（预制块动态拼合）代表——易于通过 QA，但长期重复游玩后套路易被识破。
   - ***Super Meat Boy*** `[PDF p.26 / 书 p.7]`：不适合 PCG 的典型反例——依赖精确布置、反复失败背板及设计师预设的心理“gotcha”机关。
   - ***Dwarf Fortress*** `[PDF pp.28–29 / 书 pp.9–10]`：Modeling reality 的“无争议之王”（*"the undisputed king of this"*），把海量现实物理定律及其近似写进世界生成与模拟。
   - ***Conway's Game of Life*（康威生命游戏）** `[PDF p.29 / 书 p.10]`：活的程序化规则如何天然吸引人类注意力。
   - ***Mushroom-11*** `[PDF p.30 / 书 p.11]`：Player input 创新案例——玩家通过操控受元胞自动机规则驱动、不断再生的细胞群解谜，直接与生成规则互动。
   - **跨领域与文化案例**：建筑行业用规则生成自动校验建筑规范与物理定律 `[PDF p.28 / 书 p.9]`；YouTube 上爆火的 3D 程序动画 Bug 视频（非人创造力）`[PDF p.30 / 书 p.11]`；Twitterbots 与小说生成器（人性折射，以及“基于玩家推特账号与关注者生成游戏”的构想）`[PDF pp.30–31 / 书 pp.11–12]`；火焰模拟器改造成疾病传播器的模块复用案例 `[PDF p.28 / 书 p.9]`。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“四种模式”重新切分《无限原野》的世界生成策略，打破“全盘 Integral 导致工期失控”的僵局**：
     - 目前项目按全规模百万级人口设计了大量 Integral 级底层系统（`server-plugin/rules/gen/materialize.mjs`、`residents.mjs`、`place/heightfield.mjs`、`region-bake.mjs`），属于 Darren Grey 警告的高风险“从摇篮到坟墓”重耦合开发——每次改规则都波及全局，且 754 人模拟已出现 10.5s/天、第 6 天全城渴死等连锁崩盘。
     - 可借鉴 **Drafting Content（起草+锁定）** 与 **Integral（运行时演化）** 的边界切分：白石镇+5 村这片首片区域的地理与初始人口分布完全可以先跑通并稳定其确定性生成结果（依赖已有 `det-math.mjs` + `saveDigest`），把主要精力集中到**让运行时规则与核心交互好玩**；其余 30 郡不必在当前阶段做全量实时生成。
  2. **直击项目最大痛点——“Overreliance on PCG / 空心核心玩法”警钟**：
     - Darren Grey 用 *No Man's Sky* 敲响的警钟几乎精准对应《无限原野》现状：拥有 64 个规则模块、九省 31 郡宏图、754 名模拟居民，但 `world/actions/core.json` 一度只有 `act_choose_origin` 与 `act_wait` 两个动作，玩家根本没有核心互动机制去体验这个庞大的模拟世界。**再宏大的程序化世界，没有玩家可玩的核心动作循环，依然是空壳。**
  3. **“Expandable（模块化乘数）”与“Reusable code（跨机制复用）”正好印证亮圳“不准硬编码”红线**：
     - 书里强调：在模块化规则层加一个原语（例如补齐 60+ 种食饮在 `world/` 数据表中的 `material` 属性、把居民纳入 `server-plugin/rules/sim/sim-tiers.mjs` 分层模拟、像“火焰蔓延→瘟疫传播”一样复用公共原语），一次修复就能乘数级惠及所有地点与 NPC；反之，为某个特例写补丁则完全丧失了 PCG 的可扩展价值。
  4. **“Living system（基于邻域的局部演化）”与“Rules enforcement（确定性不变量）”**：
     - 账本双分录守恒（`rules/economy/ledger.mjs`）、确定性重放（`kernel/det-math.mjs`、`save.mjs`）、气候/季节/作息联动（`rules/time_env/`、`body/`、`social/`）正是 PCG 最擅长的“代码比人更严格地执行规则”与“活系统”优势所在；只要修好数据缺口（如食饮 `material`）和性能瓶颈（接入 `sim-tiers.mjs`），世界就能自然活起来。

- **可复用**
  1. **两种混合内容生产流直接复用于 `world/` 与 `rules/gen/`**：
     - 对应书里的流程 A/B：用 `rules/place/`（`heightfield.mjs`、`region-bake.mjs`）和 `rules/gen/`（`residents.mjs`、`materialize.mjs`）生成白石镇及周边大尺度地形、聚落与居民底稿，再通过 `world/geo/`、`world/people/`、`world/lore/` 的数据表承载人工雕琢的修仙世界特色与关键场所，既保住九省 31 郡的尺度野心，又避免退化为“Just Random（纯随机白板）”。
  2. **把“连通性/可存活基础校验”放在真实游玩端到端验证，而非堆砌新门禁**：
     - Ch.1 提到的连通性与基础可解性验证思想，在本项目中应**只通过精简的真实游玩 E2E 冒烟（如修好并扩展现有的 `tests/e2e/vertical-slice-smoke.test.mjs`，跑通若干天确认白石镇居民不集体渴死、玩家可执行核心动作、存档摘要确定性一致）来落地**；绝不因此去扩充 `tools/accept/` 的探测器或新立审查层（严守亮圳红线：**只许删和修，不新增门禁或审查层**，且不干扰正在进行的 `SLIM-1B` 瘦身）。
  3. **把“生成规则本身作为玩法（New gameplay / Player input）”纳入修仙机制构思**：
     - 类似 *Spelunky* 高手摸清世界规律、*Mushroom-11* 借底层规则操作世界，《无限原野》中季节、天气（`rules/time_env/`）、供需价格（`rules/economy/price.mjs`）、灵气/地势或 NPC 社交关系网（`rules/social/`）本身就是一套透明、一致的规则引擎；玩家摸清世界运转规律并加以利用（如囤粮渡荒、借人情办事、顺天时劳作/修行），就是比刷随机怪高级得多的核心玩法。

- **不适用/需警惕及理由**
  1. **不适用“把生成器下线、只交 100 份静态产物给 QA”的大厂保守做法**：
     - 书里提到的 AAA 老板把生成器锁死在离线阶段的做法，仅适用于一次性静态关卡或纯地形起草；《无限原野》的北极星是“玩家不在场时世界照样演化”的活世界，运行时规则模拟（`scheduler.mjs`、`sim-tiers.mjs`、`economy/`、`body/`）必须活着跑在引擎里，不能退化成静态脚本合集。
  2. **不适用“纯竞技多人平衡 / 对称地图”与“*Super Meat Boy* 式精确背板挑战”**：
     - 《无限原野》是单人高自由度文字 RPG，追求的是世界内因果真实与不对称的世态人情，不需要也不应该为了竞技公平把聚落资源、人物出身做成对称均值（那反而会跌入书里警告的 `over-constrained, 'samey'` 陷阱）。
  3. **极度警惕独立开发者 QA 悖论的“反向失控版”**：
     - 书里说独立团队通常没精力写自动化测试，但《无限原野》恰好踩中了**反方向的坑**：用多 AI 协作写出了 700+ 测试文件与曾高达 6.2 万行的 `tools/accept/` 验收治理官僚体系，反过来拖慢反馈到 50–90 分钟、引发按 Bug 误差反算断言的假绿，导致 67% 提交没碰游戏本体。正确做法不是照搬 Ch.1 去“加更多自动约束和门禁”，而是**删繁就简**——拆掉无用门禁、清理 0 生产调用的孤岛模块与 `E-ACT-WRITER-NOT-READY` 桩，把代码修到真能玩起来。
  4. **「产品拍板」**：
     - **首片区域（白石镇+5 村）定位**：究竟采用 **Drafting Content（生成一次+固化微调为所有玩家共享的经典开局世界）**，还是 **Integral（每次开新档按新种子重新生成地形与 754 名居民）**？两者对“玩家间可分享的共同经验”、调试成本与重玩性影响极大，需要亮圳拍板。
     - **核心玩法优先级**：在继续扩张九省 31 郡大规模生成之前，是否明确先冻结新郡生成与外围模块扩张，集中把白石镇内的最小可玩核心动作闭环（吃喝、劳作、交易、移动、社交等进入 `world/actions/core.json`）打磨到真正好玩，彻底避免 *No Man's Sky* 式“大而空”风险？需要亮圳拍板。

---

<!-- unit:u01 pages:32-47 -->

# 《Procedural Generation in Game Design》逐页精读：u01（Ch. 2–3，PDF pp. 32–47）

> **版本与页码核对**：CRC Press 2017 第 1 版完整版。本单元涵盖第 2 章（PDF pp. 32–41 / 书 pp. 13–21；PDF p. 41 对应书 p. 22，为章间偶数空白页）与第 3 章（PDF pp. 42–47 / 书 pp. 23–27；PDF p. 47 对应书 p. 28，为章间偶数空白页）。全文印刷清晰，无 OCR 错字或残缺截断。

---

## Chapter 2: Managing Output: Boredom versus Chaos（PDF pp. 32–41 / 书 pp. 13–21，p. 22 空白）

**作者**：Kenny Backus（Independent，独立开发者）

### 1. 本章具体在讲什么

本章围绕程序化生成最核心的输出治理难题——**如何在“无聊（Boredom）”与“混沌（Chaos）”之间取得平衡**——展开，整体脉络分为五个递进层次：

1. **核心矛盾与目标定义（PDF p. 32 / 书 p. 13）**：点出人类（模式识别机器）与生成器（模式制造机器）之间的天然对抗，提出生成器的真实目标并非“纯随机”，而是掩盖其机械本质，持续制造令玩家感到**“愉悦的惊喜（pleasant surprise）”**。
2. **新手最大陷阱与破局之道（PDF pp. 32–34 / 书 pp. 13–15）**：剖析开发者常把“程序化替代内容制作”误当成“替代内容设计”的误区，引出两步解法——先界定“不想要什么”并建立**约束（constraints）**，同时警惕**过度约束（overconstraint）**导致无聊；更根本的做法则是写生成器前先手工制作样本以摸清设计空间，并顺带讨论“生成器反推设计”的例外情形与**新奇度搜索（novelty search）**。
3. **案例 1：《Sky Rogue》的岛屿与敌人布局迭代（PDF pp. 34–37 / 书 pp. 15–17，含 Figure 2.1）**：以作者亲手开发的动作飞行模拟游戏为例，完整复盘如何在缺乏走廊/墙壁和局内拾取物的条件下，从朴素随机刷怪起步，一步步发现并引入最小间距、巡逻区、南北半区锚定、开局 10 秒免战、据点聚簇与负空间等约束，最终悟出“管理武器射程半径间距”才是关卡核心支柱。
4. **案例 2：中止的动作 RPG 近战武器生成器与组合生成的天花板（PDF pp. 36–38 / 书 pp. 17–19，含 Figure 2.2）**：展示类《无主之地（Borderlands）》的部件拼接 + 运行时色彩参数化修改如何将组合数从 125 放大到 91,125（并类比《Spelunky》对预制块的微调）；随即泼冷水指出组合生成的两大死穴——玩家看久后仍会拆穿预制件（且各部件视觉权重不等），以及在数值驱动的刷宝游戏里，**玩法同质化会直接毁掉视觉独特性**，进而迫使生成器必须量化强度、难度与价值。
5. **玩家视角总结与 7 条可复用破模式实战技巧（PDF pp. 38–40 / 书 pp. 19–21）**：收束到“以玩家眼光而非开发者视角审视输出”，给出 7 条具体可落地的打破机械模式、控制随机体验的实用技巧（去网格、随机旋转成簇、非正方瓦片、多层噪声相乘、角色外观随机、随机处境而非结果、警惕纯随机/做手脚的骰子）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **人机模式对抗律** `[PDF p. 32 / 书 p. 13]`
   - 原话：*"Humans are natural pattern-finding machines, and a procedural generation algorithm is often a pattern-creating machine."*
   - 要点：对抗人类模式匹配本能时，直接吐出纯随机输出并不可行——纯随机本身也会迅速固化成一种无趣的模式（*"oh, here's another thing that's completely and bizarrely random, lacking any interesting traits."*）。
2. **“掩盖生成器”与“愉悦的惊喜”目标** `[PDF p. 32 / 书 p. 13]`
   - 原话：*"What's usually the aim of any generator is to mask the fact that it's a generator... We want to be pleasantly surprised."*
   - 要点：好的输出应像人类作者偶发的创造火花，既解除模式识别防备又避开无聊与混沌的泥潭。但这很难稳定实现，因为“算不算惊喜”由玩家而非开发者裁决，必须深入理解游戏“实际如何运转”及生成内容在其中的生存方式。
3. **核心警告：程序化内容 ≠ 替代内容设计** `[PDF pp. 32–33 / 书 pp. 13–14]`
   - 原话：*"A common pitfall for beginners... is to think that procedural content, a replacement for content creation, is also a replacement for content design."*
   - 要点：新手易被“无限多变关卡/道具/敌人”的塞壬歌声（*"siren song"*）迷惑，在尚未搞清自己游戏究竟是什么、什么才让设计有吸引力之前就急着写生成器，误以为“朴素系统也能无限产出意外结果”就等于“无限产出高质量惊喜”。
4. **约束保证底线，但过度约束滋生无聊** `[PDF p. 33 / 书 p. 14]`
   - 原话：*"An excellent starting point for when you don't know what you want to create is to figure out what you don't want to create... boredom and chaos is more of a balancing act to be mediated than a conflict to be won."*
   - 要点：先用**约束（constraints）**提供“能造/不能造什么”的**保证（guarantees）**（如新手关禁刷终局 Boss、按生物群系约束敌人池）。但约束不是一劳永逸的解药：过度约束（overconstraint）若把敌人池压到只剩一种怪，无聊便随之而来；无聊与混沌只能持续调停，无法彻底“打赢”。
5. **“先手工探索，再写生成器”原则与准备光谱** `[PDF pp. 33–34 / 书 pp. 14–15]`
   - 原话：*"make what a human content designer would create, and then try to make your generator create similar content."*
   - 要点：写生成器前先手工做一批关卡/道具/敌人或组件，摸清最好与最糟的边界，之后才知道生成器产出是否合格。整体应靠近“有准备—无准备（prepared–unprepared）”光谱的“有准备”一端。
6. **系统驱动的例外与“逼入死角”警告** `[PDF p. 34 / 书 p. 15]`
   - 原话：*"investigate 'novelty search,' or algorithms that focus on creating things that haven't already been created in the absence of a specific objective... it often means you'll feel painted into a corner."*
   - 要点：若游戏极度系统驱动、预先设想内容反而限制系统，可尽早做生成器反推设计（并可研究“新奇度搜索”）；但风险在于容易把自己逼进死胡同，落入平庸设计后很难再靠调优产出惊喜。
7. **负空间催生正空间与兴趣点** `[PDF p. 36 / 书 p. 17]`
   - 原话：*"with negative space, the existence of positive space becomes that much more apparent, giving rise to actual 'points of interest' on the island."*
   - 要点：均匀铺满威胁会剥夺“喘息空间（breathing room）”；留出负空间并把目标聚簇成重防据点，反而能突出正空间、自然形成兴趣点与设计桥段（set piece）。
8. **并非所有组合维度生而平等** `[PDF p. 37 / 书 p. 18]`
   - 原话：*"Not all possibilities are created equal... your artist-in-a-box is revealed for the pattern assembler it is."*
   - 要点：组合生成看过几百个后仍会“穿帮”；且不同部件对辨识度贡献悬殊（如斧头里“斧刃”远比“斧柄”决定视觉身份），资源应优先倾注在高辨识度部件上。
9. **玩法同质化击穿视觉独特性 + 量化设计压力** `[PDF pp. 37–38 / 书 pp. 18–19]`
   - 要点：在数值驱动的硬核刷宝（*"crunchy, loot-driven"*）游戏里，若两件外观独一无二的武器在玩法上毫无差别，玩家仍会嫌弃丢弃。而一旦允许生成器组合多样玩法属性，生成器就必须能准确量化**强度（power）、难度（difficulty）、价值（value）**（例如“100 基础伤害”是否等于“50 火伤 + 50 冰伤”？“恐狼 + 死亡骑士同时上”比分别打难多少？），把手工时代靠试错调平的工作前置成可计算模型。
10. **玩家视角原则（千万件唯一物 ≠ 千万种体验）** `[PDF p. 38 / 书 p. 19]`
    - 原话：*"From the right perspective, a million unique items can seem like the same item repeated a million times... If the player stops guessing, if they feel like they can predict the output even if they essentially can't, you've lost the battle of human versus machine."*
    - 要点：技术上的唯一性毫无意义，关键是站在玩家视角找出“看起来重复的特征”。只要玩家自以为看穿了规律、不再猜测下一个会是什么，这场人机博弈你就输了。
11. **随机性铁律：随机处境，而非随机结果** `[PDF p. 36 / 书 p. 17; PDF p. 39 / 书 p. 20]`
    - 原话：*"Random circumstances, not random outcomes."*
    - 要点：玩家欢迎不可预测的初始环境、位置或装备（因为这能激发新策略、让玩家“觉得自己聪明”）；玩家厌恶无法影响的随机结果（无从干预的骰子检定失败，或糟糕到直接宣判胜负的开局起点/装备——属于“无选择”或“虚假选择 / false choice”）。
12. **警惕“纯随机”：体感概率 ≠ 数学概率** `[PDF pp. 39–40 / 书 pp. 20–21]`
    - 原话：*"There's not much connection between the statement 'this enemy should appear 20% of the time' and the enemy appearing at what actually feels like 20% of the time... Pure randomness always seems like a good idea when the dice are in your favor."*
    - 要点：玩家听到“10 次出 3 次”时会潜意识期待连黑 7 次后第 8 次必出；开发者必须把**“做手脚的骰子（loading the dice）”**纳入工具箱，以呼应玩家对多样性与公平性的心理预期。

---

### 3. 书里给的具体做法、步骤与案例

#### 案例 A：《Sky Rogue》岛屿生成器约束发现全流程（PDF pp. 34–37 / 书 pp. 15–17，图 2.1 *Image of Sky Rogue*）
- **背景与限制**：想做飞行模拟版“空中地牢（dungeon in the sky）”，但空中无墙无廊阻挡路径；为守住“模拟”而非“街机”调性，禁用空中拾取强化道具（道具配置移至岛间菜单）；地形本身除低空掩蔽外对玩法影响微弱，关卡设计被迫完全落在敌人与目标布局上。
- **五轮问题→约束迭代**：
  1. *朴素版*：刷一定数量地面目标、间隔一格刷地面防空、空中刷一定数量飞行敌人 → **问题**：随机扎堆导致武器射程半径重叠，敌人同时集火，难度失控。
  2. *引入最小间距约束*：强制敌人彼此保持最小距离 → **新问题**：空中敌机分散单挑无趣 → **改进**：改为生成空中**巡逻区（patrol zones）**，让敌机成编队盘旋至玩家进入侦测范围。
  3. *目标贴脸问题*：玩家偶发直接出生在任务目标面前，通关成本剧烈波动 → **解法**：强制任务目标仅在岛屿“北半部”生成，玩家固定在“南半部”边缘出生（顺带帮玩家在脑中建立岛屿空间拓扑锚点）。
  4. *后期敌机头顶刷新*：开局瞬间被围攻（违背“随机处境而非随机结果”）→ **双管齐下**：禁止敌机刷在玩家附近 + 任务前 10 秒敌人无视玩家。
  5. *后期全岛铺满无喘息空间*：均匀密集防空令人窒息 → **解法**：略微放大后期岛屿尺寸 + 将地面目标改为聚集成重兵把守的**据点（sites）**，通过负空间凸显正空间兴趣点。
- **反例反思**：作者坦言若早先手工做几关各难度原型，就能提前发现“武器射程半径间距”这一核心支柱，不必在生成器里反复试错。

#### 案例 B：中止动作 RPG 的近战武器生成器（PDF pp. 36–38 / 书 pp. 17–19，图 2.2 *Grid of swords*）与《Spelunky》对照
- **组合 + 参数化修改做法**：
  - 按武器大类/类型/品质（如长柄武器/斧/大师级）从受限部件池抽选。
  - 3 个部件（握柄 grip、护手 cross-guard、剑刃 blade）× 每类 5 个手工件 = **125 种**。
  - 按品质对每个部件在受限色盘着色（低品质暗沉、高品质鲜亮），3 品质 × 每品质 3 色 = 每部件 9 种色彩变体 → 总组合暴涨至 $5 \times 9 \times 5 \times 9 \times 5 \times 9 = 91{,}125$（远超新增第 4 类 5 个手工部件的 $5^4 = 625$）。
  - **数学评估法**：将生成空间总量与“玩家单次通关平均见到的武器数”对比，量化撞款概率。
- **同类成功案例《Spelunky》**：对预制手工关卡块做运行时少量瓦片微调（参数化方法），兼得人工设计的质量控制与极高多样性。
- **玩法属性生成流程建议**：先允许生成器大胆组合多样属性（火伤、冰伤、冰火双伤、甚至“对鸟类加成”等奇特词条）以惊喜开发者自己，再由生成器执行清洗与平衡计算。

#### 7 条可复用破模式实战清单（PDF pp. 38–40 / 书 pp. 19–21）
1. **打破隐形网格**：玩家无需感知底层网格时，对静态物体施加微小随机位移。
2. **环境件随机旋转与不规则成簇**：如仅 3 种岩石，通过随机旋转 + 不规则聚堆（对比等距同向摆放），令玩家几乎无法轻易识破复用。
3. **非正方形瓦片**：采用**人字形王氏瓦片（Herringbone Wang tiles）**等非标准形状（书附参考：`http://nothings.org/gamedev/herringbone/index.html`）。
4. **多层噪声相乘**：用 Perlin 等噪声建高度图时，把每像素乘以多层不同种子或不同算法的噪声（各自乘标量调强度），快速击碎可见周期图案。
5. **角色外观随机化**：借助道具、服饰、发型、调色板替换及微调体型比例，消除同屏成群“克隆人”感。
6. **落实“随机处境，非随机结果”**：让随机性作用在可催生策略变化的环境/起点/装备上，剔除无选择骰子或开局直接判死刑的极端初值。
7. **用区间节律替代独立百分比**：例如把“每关 33% 概率刷小 Boss”改写为“每 2、3 或 4 关必刷一次，其中第 3 关概率最高”。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“先手摸真实可玩样本，再调生成器”纠正横向大架构与可玩切片的严重失衡**：《无限原野》已铺开 35 卷设计与 64 个规则模块、直接生成白石镇+5 村 754 人（`server-plugin/rules/gen/residents.mjs`、`materialize.mjs`、`world/people/`），却一度出现 `world/actions/core.json` 仅 2 个动作且第 6 天全城渴死的状况——正中 Backus 警告的“还没摸透真实好玩循环就先造庞大生成器”。应先以真实可玩切片跑通日常生存、交易、交互的最小闭环，摸清哪些世界规则和初始条件真的决定体验，再反哺修改 `server-plugin/rules/gen/` 与 `world/` 数据。
  2. **把“约束”写回数据与规则本身，而非新增外挂门禁**：全城渴死（60+ 种食饮缺 `material`）说明生成与数据缺少最基本的“我们绝不想要什么（例如无水源/无有效食饮的开局聚落）”底线保障。修法是补齐 `world/` 数据表与修正 `server-plugin/rules/gen/`、`body/`、`economy/endow.mjs` 的供给与需求耦合规则，让生成结果在规则层自洽；绝不是再往 `tools/accept/` 堆新审查器。
  3. **以“随机处境，非随机结果”审视开局出身与事件判定**：玩家在 `act_choose_origin` 与初期世界生成时，应面对丰富且可应对的初始处境（家境、技艺、邻里、地理差异），而非开局无水可喝的“虚假选择”。**[产品拍板]**：不同出身与开局的最低生存托底线划在哪里、哪些随机事件允许直接触发而哪些需按间隔节律平滑分布，属于核心体验尺度，需产品拍板。
  4. **警惕文字 RPG 中的“视觉/文本伪多样性”与“玩法同质化”**：堆砌大量名字不同、描述略有差异的 NPC、物品或地点，如果在 `server-plugin/rules/body/`、`skill/`、`item/`、`economy/valuation.mjs` 中缺乏实质机制分化，玩家很快会感到“一百万件同质物”。应把精力集中在最具辨识度的“斧刃”维度（如核心生计角色、关键关系张力、真正影响选择的物品/功法属性）。

- **可复用**
  1. **多层噪声叠乘与聚簇/负空间布局**：直接复用于 `server-plugin/rules/place/heightfield.mjs`、`region-bake.mjs`、`grid-geom.mjs` 与 `zone.mjs`，基于现有确定性数学 `server-plugin/kernel/det-math.mjs` 叠乘多尺度噪声打散机械地形，并在九省 31 郡及白石镇+5 村布局中用山林、官道、荒野等“负空间”衬托镇集、村落与奇遇据点等“正空间兴趣点”。
  2. **少量手工底座 + 规则参数化组合**：在 `server-plugin/rules/gen/sample.mjs`、`residents.mjs` 与 `server-plugin/rules/social/outfit.mjs` 中，用精炼的职业/衣着/性格/家户原型数据表（`world/people/`）配合受限参数微调，并根据玩家单局常见样本量估算最小变体规模，避免盲目扩表。
  3. **区间节律（伪随机平滑）**：在 `server-plugin/rules/time_env/weather.mjs`（如旱涝、降水周期）与 `server-plugin/kernel/scheduler.mjs` 驱动的周期环境变化中，可把纯独立日概率改写为数据表配置的区间节律，防止极端连晴/连雨把真实生态模拟砸崩（且全由规则表参数驱动，无硬编码特例）。

- **不适用/需警惕及理由**
  1. **不适用“为刷宝/动作关卡服务的黑箱强度量化与街机豁免特例”**：《Sky Rogue》的“前 10 秒敌机无视玩家”和 ARPG 的“凭空刷词条装备再调平衡”均属街机/刷宝逻辑；《无限原野》的核心北极星是**双分录守恒（`economy/ledger.mjs`）与真实因果链**，价格、物产和 NPC 行动必须源于真实世界演化，绝不能为了制造“随机惊喜”凭空刷钱刷物或写破坏世界内因果的特例开关（亦违背亮圳“不准硬编码”红线）。
  2. **警惕照搬视觉向技巧而忽视文字媒介的暴露点**：书中旋转岩石、改贴图色盘、王氏瓦片主要针对图形游戏；《无限原野》前端极简（`client/` 仅 473 行）且 LLM 仅作可选叙述层，玩家识破模式的焦点在于社会关系、日程反应与事件结构的雷同，不应本末倒置去堆纯表层装饰词。
  3. **警惕误把“约束”理解成新增静态审查层**：严守亮圳红线——**只许删和修，不新增门禁或审查层**，不干扰 `SLIM-1B`，所有生成约束必须落实在 `server-plugin/rules/` 原语与 `world/` 数据表内，并以真实游玩结果验收。

---

## Chapter 3: Aesthetics in Procedural Generation（PDF pp. 42–47 / 书 pp. 23–27，p. 28 空白）

**作者**：Liam Welton（Failbetter Games）

### 1. 本章具体在讲什么

本章由《无光之海（Sunless Sea）》开发商 Failbetter Games 的作者撰写，核心探讨**如何在程序化生成中维持统一、连贯、不出戏的美学与氛围**。全章结构紧凑，包含导言与四个具名小节：

1. **导言：美学规则的本质与“引擎即队友”隐喻（PDF pp. 42–43 / 书 pp. 23–24）**：提出美学的一致性依赖一套传达主题、场所感与故事的“指南与规则”；无论单兵作战还是团队协作，制定规则都需考量成员的技能长短板并包容创作差异——进而引出全章最核心的视角：**把程序化生成引擎视为一名与人并肩工作的团队成员**，提前摸清它“严守硬规则但缺乏模糊审美判断”的特质，按长短板分工授权。
2. **Atmosphere in Sunless Sea（《无光之海》中的氛围，PDF p. 43 / 书 p. 24）**：交代项目目标——在《无光之海》里，氛围与探索和生存、危险同等重要；之所以引入程序化地图，是为了防止玩家背图后失去未知感与威胁感，但又绝不能让旅程变成毫无规律的武断随机，必须实现**从熟悉渐进到异质**的连贯过渡，严防“基调突兀割裂”把玩家踢出世界。
3. **Establishing the Rules（建立规则，PDF pp. 44–45 / 书 pp. 25–26，含 Figure 3.1）**：复盘网格瓦片生成体系的演进——从最初全员易懂的 **18×18 网格**起步，因遭遇相邻瓦片美学冲突而不断细分规则，反而把多样性杀死了；最终发现团队天然以 **3×3 块**构建场所感，毅然将地图降维重组为 **6×6（36 瓦片 = 12 固定 + 24 块分属 5 大区）**，并用**中性桥接区域**隔开冲突美学，同时配以统一的色彩、光照、音效与音乐规则及开阔水域留白。
4. **Blurring the Boundaries（模糊边界，PDF p. 45 / 书 p. 26）**：解决不同区域瓦片仍然相邻的接缝问题，提出三招过渡手法——基于玩家航行意图判定的渐变海色、结合意图与“刻意留白/无音乐”的动态配乐、以及允许跨瓦片边界渗漏的程序化天气。
5. **The Result（成果、败笔复盘与《Zubmariner》演进，PDF p. 46 / 书 p. 27）**：总结拼图式瓦片的成功与代价（须把底料资产本身做得高度和谐统一），坦诚复盘一个**后悔的决定**——给单个瓦片手工做多套随机变体反而耗时、易错、难调试，由此提炼出重要教训，并展示资料片《Zubmariner》如何改用纯程序化逻辑按可控密度填充整层水下世界。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **美学指南是安全即兴的护栏与团队共同语言** `[PDF pp. 42–43 / 书 pp. 23–24]`
   - 原话：*"The key to creating satisfying aesthetics is the creation of a collection of guides and rules that enable you to maintain a coherent look and feel across an entire project."*
   - 要点：指南构成传达主题、场所感（*sense of place*）与故事的语言；对单人开发者，它确保今天与昨天、未来的产出一致，划出可放心实验与即兴发挥的安全范围；对团队，它让所有人的独立产出汇成连贯整体，且好规则会考量成员技能特质并包容甚至拥抱创作差异。
2. **核心隐喻：程序化生成引擎是一位长短板分明的团队成员** `[PDF p. 43 / 书 p. 24]`
   - 原话：*"imagine your procedural generation engine as a member of your team... The procedural generation engine is a team member that can follow hard-and-fast rules to the letter, but can fall short when it comes to making judgments in less strictly defined areas."*
   - 要点：把引擎当队友看，它被赋予模拟创作自由的随机性，强项是**一丝不苟执行硬规则**，弱项是在**定义模糊的地带做审美判断**。必须在开工前识别其强弱项，在它力所不及处把控制权交还人类成员。
3. **连贯探索准则：新鲜但事后合情合理，严防基调割裂** `[PDF p. 43 / 书 p. 24]`
   - 原话：*"while every discovery should feel exciting and fresh, it should also feel natural to the player in hindsight... Our greatest fear... was that we would expose the players to tonally jarring contrasts that would throw them out of the world, rather than draw them deeper in."*
   - 要点：探索体验应引导玩家**从熟悉渐进过渡到异质（gradually passing from the familiar into the alien）**，每次新发现都应建立在探索邻近区域形成的预期之上，既保留未知威胁，又让玩家投入时间后能积累真正理解，避免因画风/基调跳脱而出戏。
4. **规则简明原则：全员能懂，而非仅策划与程序懂** `[PDF p. 44 / 书 p. 25]`
   - 原话：*"The advantage of this approach was that the rules for tile placement could be simple enough for everyone working on the project to understand, not just the designers and coders."*
   - 要点：生成规则越简洁直观，跨职能团队越容易对齐美学预期。
5. **反直觉教训：过度细分消灭多样性，粗粒度反而释放组合活力** `[PDF pp. 44–45 / 书 pp. 25–26]`
   - 原话：*"To avoid this, we began creating ever more specific subcategories, but this reduced the sense of variety and randomness we were achieving... Restricting tile type to only five regions, rather than subdividing them further by specific areas, also meant our procedural generation code had a greater likelihood of creating exciting combinations."*
   - 要点：为了消灭相邻违和而不断切细子类别是条死路；匹配真实场所感尺度（缩减网格、减少分类）反而能让放置规则更宽松、更有机会碰出精彩组合。
6. **冲突隔离原则：用中性过渡带隔开相斥美学** `[PDF pp. 44–45 / 书 pp. 25–26]`
   - 原话：*"to make sure that areas of the map that would conflict aesthetically could never be placed next to one another, we made sure there were neutral, bridging regions between them so that they would never adjoin."*
   - 要点：与其写极其繁琐的邻接黑名单，不如在结构上安排中性桥接区，从根上杜绝两种相斥基调直接接壤。
7. **留白/静默是强力氛围工具** `[PDF p. 45 / 书 p. 26]`
   - 原话：*"The absence of music is an effective way of building and maintaining atmosphere."*
   - 要点：无论地图上的大段开阔水域还是音频上的刻意无配乐，适度留白都能天然化解程序化拼接的生硬撞车。
8. **资产底料一致性降低拼接成本** `[PDF p. 46 / 书 p. 27]`
   - 原话：*"If you were to put each asset in a line, you would see evolution and subtle variation, but they would all be of a piece."*
   - 要点：当所有输入拼图的素材本身色盘克制和谐、对比度一致、形态尺寸大体统一时，任意排布都更容易浑然一体。
9. **红旗教训：接受生成局限，莫用手工变体打补丁** `[PDF p. 46 / 书 p. 27]`
   - 原话：*"This was time-consuming, prone to human error, and very difficult to debug, which taught us the valuable lesson that sometimes it is better to accept the limitations of your approach to procedural generation than to patch over them with manual solutions."*
   - 要点：试图靠人工给每个生成单元手搓多套变体来弥补程序化方案的不足，得不偿失；要扩大规模或增加变化，应回到程序化规则与参数化资产层解决。

---

### 3. 书里给的具体做法、步骤与案例

#### 案例 A：《无光之海（Sunless Sea）》地图生成架构演进（PDF pp. 44–46 / 书 pp. 25–27，图 3.1 *Before (18 × 18) and after (6 × 6)*）
1. **初版失败架构（18×18 网格）**：
   - 每格放一个具体内容（生物、岛屿、地貌等），靠规则约束每格北侧与东侧允许放置的瓦片类别。
   - 按风格与难度划分色彩分类（例如：北方蓝色瓦片 = 冰山与暴风雪；极东紫色瓦片 = 最诡谲异质的动植物）。
   - **问题**：相邻瓦片时常出现美学失调；不断增设精细子类别后，地图多样性与随机惊喜被锁死。
2. **重构后定型架构（6×6 网格，共 36 块瓦片）**：
   - **尺度对齐**：观察到团队本来就是按 **3×3 块**来构思一个有完整场所感的区域（几座岛 + 水域地貌 + 一两只海怪），遂将 18×18 合并降维为 6×6。
   - **固定锚点 + 粗分区自由排布**：36 块中 **12 块位置固定**，其余 **24 块归入仅 5 个大区**，每块可在所属大区内任意落位；同时在美学互斥区域之间插入**中性桥接区**，防止直接接壤。
   - **跨感官统一约束**：同步建立色彩、光照、音效与音乐的统一风格规则，借助开阔水域留白吸收拼接感，防止视听氛围打架。
3. **三项边界柔化实操技术（Blurring the Boundaries）**：
   - **玩家意图检测 + 缓变海色**：跨瓦片边界时先判断玩家是继续深入还是在边界反复折返（zigzagging），仅确认深入后才缓慢过渡船下海水色调。
   - **意图触发配乐 + 静默留白**：用同款意图判断决定何时起新曲，其余时间保持静默，避免跨区音轨硬切撞车（*shunting into one another*）。
   - **跨边界渗漏天气**：让天气生成器无视瓦片硬边界（例如毗邻北方冰雪区的非冰雪瓦片也有小概率飘雪），破除每个瓦片像“孤立小岩池（*isolated little rock pool*）”的人造感。
4. **反面教训（手工瓦片变体）**：
   - 团队曾给单个瓦片制作多套手工变体并在新开局随机分配，实践证明极其耗时、容易人为出错且极难调试，成为最懊悔的决定。

#### 案例 B：《无光之海》资料片《Zubmariner》的水下层生成（PDF p. 46 / 书 p. 27）
- **挑战**：玩家驾驶潜艇探索水下，等于再做一整层水下地图，手工摆放工作量不可承受。
- **做法**：不再打手工补丁，而是沿用海面瓦片已定好的区域规则，向程序化引擎让渡更大控制权——引擎从预定义、氛围契合的地形与装饰资产清单中自动选取，按**美术人员可调的密度参数**自动填充到地图空闲区域。前提是前期已把规则立稳、把素材库做得精良统一。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **把规则引擎、可选 LLM 与多 AI 协作者分别当作“长短板不同的队友”来定简洁边界**：《无限原野》规则引擎（`server-plugin/`）擅长严格守恒与确定性重放（`det-math.mjs`、`economy/ledger.mjs`、`save.mjs`），不擅长氛围审美；可选 LLM 与协作 AI 擅长文字表达，但若规则复杂冗长、文档互抄打架（35 卷设计与 126 条裁定），就会产生基调割裂与架构漂移。把核心世界基调与生成规则保持简洁到“人和 AI 一眼看懂”，远比堆厚规矩有效。
  2. **敢于从“过度细分”退回“粗粒度大类 + 固定锚点”**：Failbetter 从 18×18 砍回 6×6 反而盘活全局的经验，直击《无限原野》当前“64 个规则模块与过细前置设计拖累可玩性与性能（754 人 10.5s/天）”的痛点。在地理分区（`world/geo/`、`server-plugin/rules/place/zone.mjs`）、分层模拟（`server-plugin/rules/sim/sim-tiers.mjs`）及未来九省 31 郡扩展时，应优先做减法——归并冗余细分，用少量清晰大类 + 固定骨架锚点承载演化。**[产品拍板]**：九省 31 郡与当前“白石镇+5 村”中，哪些核心城镇/宗门/地貌需要作为固定锚点写定，哪些外围聚落与荒野允许程序化自由排布，需产品拍板。
  3. **用“中性过渡带 + 渐进演化”稳住“中西合璧修仙世界”的基调连贯**：世俗烟火（农耕、市集、户籍、官府）与修仙/精怪奇观若生硬贴脸极易出戏；应在 `world/geo/` 的区域梯度、生态与物产分布上设置过渡缓冲（如镇集→远村→荒山→灵脉秘境），让玩家从熟悉的市井日常自然走入奇异修仙世界，做到“每次奇遇都新鲜，事后回想却顺理成章”。
  4. **彻底认同“不靠手工变体糊墙”，与亮圳不准硬编码红线同频**：《无光之海》手工瓦片变体的惨痛教训（耗时、易错、难调试）正是对“单个物品/地点/意图逐个打补丁”的工程实证。无论是修补 60+ 种食饮缺失 `material` 还是扩展新村落与居民，都应走统一规则与一致数据表路线（`world/` + `server-plugin/rules/gen/`），严禁手工特例糊墙。

- **可复用**
  1. **“固定锚点 + 区域内可控密度填充”扩展模式**：参照《无光之海》36 格混合骨架与《Zubmariner》按密度参数自动填充空闲区的做法，在 `world/geo/`（`regions.json`、`settlements.json`、`biomes.json`）与 `server-plugin/rules/gen/materialize.mjs`、`place/region-bake.mjs` 中，可由少量手工锚点定死九州骨干与核心城邑，其余村落、地物、荒野点位与居民按数据表配置的区域规则与密度自动填充，支撑从 754 人平滑扩展至百万级人口而不陷入纯手工泥潭。
  2. **跨边界渗漏的气候与环境效应**：`server-plugin/rules/time_env/weather.mjs`、`season.mjs` 与 `world/geo/weather-cell.json` 可直接复用“天气无视区域硬边界低概率渗漏”机制（例如相邻寒区或灵雾区的气候向周边温和聚落扩散），消除 `zone.mjs` 分区像“孤立岩池”的生硬边界感。
  3. **渐进式过渡与留白克制**：玩家经由 `server-plugin/rules/travel/` 跨区行进时，前端（`client/`）与可选 LLM 叙述层可复用“确认深入再渐进切换环境基调”以及“留白胜于满屏轰炸”的思路——不必每一步都强行刷出浓烈氛围描写，只在关键地形/社会梯度变化处自然浮现。
  4. **统一规范的底层数据资产**：对 `world/` 下 `lore/`、`people/`、`geo/` 与屏蔽词表（`world/i18n/blocklist.zh.json`）保持一致的命名风格、尺度与字段完备性，使生成引擎拿到的每一条数据“排成一排都浑然一体”，从源头减少拼接违和。

- **不适用/需警惕及理由**
  1. **离散 6×6 海图拼图不直接适用于陆地连续大世界**：《无光之海》依靠大段空白海域遮盖拼图接缝，而《无限原野》是水系、山脉、官道、商路与政区连续咬合的陆地修仙世界（依赖 `heightfield.mjs`、`grid-geom.mjs`、`routes.json`、`polity/`、`transport/`）。可复用其“粗粒度分区 + 固定锚点 + 过渡带 + 边界渗漏”的设计原则，不可照搬离散方格硬拼。
  2. **视觉/配乐一体化工程并非当前阶段重点**：当前《无限原野》是以规则引擎为核心的文字 RPG（极简前端 473 行），头等痛点是补齐可玩动作、修通生存与经济闭环、降模拟耗时；切忌在本体尚未好玩前，借“美学统一”之名提前堆砌复杂视听、音乐切换或重前端系统。
  3. **严防借“建立美学规则”新造文档官僚或静态门禁**：本书强调的美学规则是轻量、共享、赋能创作的指南，而非层层加码的审批机器。必须严守亮圳硬规矩——**只许删和修，不新增门禁或审查层**，不干预 `SLIM-1B`，不另起新规矩文件或 `tools/accept/` 检测器，所有改进直接落在现有 `world/` 数据修正与 `server-plugin/rules/` 精简重构上。

---

<!-- unit:u02 pages:48-61 -->

## 第 4 章：为模块化而设计（Chapter 4: Designing for Modularity，PDF pp. 48–61 / 书 pp. 29–41）

- **作者**：Jason Grinblat（Freehold Games，代表作 *Sproggiwood*、*Caves of Qud*）
- **文本与版面核对说明**：本章正文覆盖 `[PDF p.48–60 / 书 p.29–41]`，`[PDF p.61]` 为章节结尾的空白分隔页（原文无文字）。全文文字完整无残缺；图 4.1–4.7 在纯文本提取中仅保留图注与图内文字标签（如 `[PDF p.60 / 书 p.41]` 图 4.7 中 `Staﬀ` 为常见连字排版 `ff` -> `Staff`），原图画面未随文本附带。

---

### 1. 本章具体在讲什么

本章围绕一个核心设计难题展开：**在程序化生成（PCG）游戏里，设计师直接操作的是“模块（modules）”和“装配机制（assembly mechanism）”，但玩家真正体验并在乎的却是涌现出来的整体成品——“完形（gestalts）”**。完形空间过于庞大，无法逐个手工打磨，因此设计师必须间接工作：打造能够组合成大量优质完形的模块，并设计恰当的装配机制。

全章按“概念建模 → 数学直觉 → 三大设计原则 → 逆向设计法 → 反身修正与边界警告”的清晰脉络分为 5 个小节：

1. **模块与完形（Modules and Gestalts，`[PDF p.48–49 / 书 p.29–30]`）**：
   给出模块、装配机制、完形、游玩空间（play）的精确定义，以经典 RPG 装备搭配为例说明模块化如何凭借“组合魔力（combinatorial magic）”放大设计产出，并界定本章聚焦的 PCG 模块化前提（装配含随机性、完形空间过大而无法手工穷举）。
2. **装配机制与完形空间（Assembly Mechanisms and Gestalt Spaces，`[PDF p.49–51 / 书 p.30–32]`）**：
   引入“完形空间（gestalt space）”与“无效区（null zone）”概念；用“从 5 种怪物里随机选 3 只填充地牢房间”的组合数学例子，直观展示参数略微增大如何引发完形数量爆炸（35 到 1.31 亿），并示范如何计算一对不良交互（火小鬼秒杀水元素）会把多大比例的完形空间推入无效区（5/35）。
3. **释放游玩空间（Enabling Play，`[PDF p.52–57 / 书 p.33–38]`）**：
   提出模块化设计的三大核心原则，并全部以 Freehold Games 2014 年发售的 Roguelike *Sproggiwood* 为主案例展开正反对照：
   - **机制作为共享基底（Mechanics as Shared Substrates）**：批驳紧耦合的 RPG 套装（set pieces），主张让模块通过核心机制间接交互。
   - **正交性（Orthogonality）**：模块之间尽量不重叠且共同张成玩法空间，防止模块间互相“伪造/替代（counterfeit）”；以 *Sproggiwood* 的 6 种史莱姆（jellies）做坦诚自剖。
   - **影响量级均衡（Equivalence of Impact）**：警惕“遮蔽型模块（overshadowing module）”把完形的战术维度压扁；强调完形平均影响值相近仍不够，离群值照样摧毁体验；以 *Sproggiwood* 的“超深度遭遇（out-of-depth encounters）”为例讨论频度控制与高风险高回报配对。
4. **描绘理想完形（Plotting Desirable Gestalts，`[PDF p.57–58 / 书 p.38–39]`）**：
   回答“怎样把玩法构想落地为模块与装配机制”的操作问题：跨规则频谱（从常见策略循环到罕见传奇故事）先构想若干典型“理想完形”，再向回插值推导出模块和装配规则。以 *Caves of Qud*（2015 Steam 抢先体验）的动物派系冲突系统为例，展示一个小巧的想象场景（狒狒首领因激进数学观点惹怒山羊人）如何催生出远超预期的外交与结盟涌现。
5. **注入令人难忘的不对称（Inserting Memorable Asymmetry，`[PDF p.59–60 / 书 p.40–41]`）**：
   对全章范式进行辩证收束：严格遵循前三条原则容易造出优雅、对称但“千篇一律、毫无生气”的系统。以 *Sproggiwood* 初版三系解耦武器（冰冻/火焰/吸血）被玩家吐槽“samey”为反例，展示 2015 年移动版如何故意破坏局部解耦、加入职业专属不对称武器（如农夫的抓钩草叉）换回主题共鸣，并点明终极准则——**原则服务于游戏愿景，必要时敢于打破原则**。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **模块化、模块与完形的定义 `[PDF p.48 / 书 p.29]`**
   - 原话：*“Modularity is the use of discrete units, called modules, to assemble larger structures, which we’ll call gestalts.”*
   - 要点：模块化是用离散单元（模块）装配出更大结构（完形）的方法。设计师做少量模块加一套装配机制，便能凭“组合魔力（combinatorial magic）”免费获得海量完形；而**真正重要的是完形**——玩家接触并关心的是动态谜题、地牢关卡、对话树等成品，而非孤立模块。

2. **“游玩空间（Play）”的定义 `[PDF p.48, 60 / 书 p.29, 41]`**
   - 原话（引自注脚 1 / 参考文献 1：Salen & Zimmerman 2004, *Rules of Play: Game Design Fundamentals*）：*“the free space of movement within a more rigid structure.”*（在更刚性的结构内部自由活动的空间）。
   - 要点：本章中“play”特指“系统规则所界定出的有趣可能性范围（the range of interesting possibilities prescribed by our system’s rules）”，模块化正是为系统赋予 play 的来源。

3. **PCG 模块化设计的两项限定前提与双重目标 `[PDF p.49 / 书 p.30]`**
   - 两项前提：(1) 装配机制包含一定程度的随机性（*includes some degree of randomness*）；(2) 完形空间大到不可能手工制作每一个完形（*too large to craft every possible gestalt by hand*）。
   - 双重目标：打磨能组装出理想完形的模块，并设计能把它们具现出来的装配机制。
   - 核心难点原话：*“The gestalts themselves are out of our direct reach, and that’s why it’s a challenging problem.”*（完形本身不在我们的直接触及范围内，这正是问题棘手的原因）。

4. **完形空间、理想度谱系与无效区（Null Zone）`[PDF p.49 / 书 p.30]`**
   - **完形空间（gestalt space）**：给定模块集合与装配机制所能组装出的全部可能完形的集合。设计目标可重述为：**产出足够大的完形空间，且其中高比例为理想完形**。
   - **无通用评估指标**：*“There’s no generic metric to assess gestalt desirability.”* 必须针对每个具体系统按美学与主题目标自行定义什么是“理想完形”。
   - **无效区（null zone）**：理想度呈连续谱系（一端是理想完形，另一端是不可用完形）；当某个完形越过某一不理想阈值时，就落入完形空间的 **null zone**。

5. **组合爆炸与排列/组合区分 `[PDF p.50–51 / 书 p.31–32]`**
   - 区分关心顺序的**排列（permutation）**与不关心顺序的**组合（combination）**；注脚 `*` 严谨指出允许重复选取时准确术语是“带重复排列 / 带重复组合（permutation/combination with repetition）”。
   - 注脚 `†` 给出带重复组合公式：从 $n$ 类模块中可重复选取 $r$ 个，不同完形数为 $\frac{(r + n - 1)!}{r!(n - 1)!}$。
   - 哪怕只有很少的模块，完形空间也会迅速膨胀；而改变装配机制（如顺序敏感、多集合抽取、按已选模块动态加权）虽会改变具体数字，但几乎总能产生庞大的完形空间。

6. **用数学语境评估模块负面交互的扩散 `[PDF p.51 / 书 p.32]`**
   - 两个模块之间的单点冲突不会只影响一个成品，而是会**沿着组合空间大面积扩散**，把一整块比例的完形打入无效区。
   - 面对污染无效区的冲突，设计师有三种明确选项：(1) 接受这个比例；(2) 在装配机制里加约束禁止二者共现；(3) 回头重做模块设计。掌握完形空间的数学上下文，能帮助做出更好的决策。

7. **原则一：机制作为共享基底（Mechanics as Shared Substrates）`[PDF p.52–54 / 书 p.33–35]`**
   - **红旗 / 反模式（紧耦合直接关系）**：RPG 套装（set pieces）把两件装备直接绑定才触发奖励，虽然换来 1 个理想完形，却阻止各自与其他装备产生有意义的组合，把大片完形空间送进无效区。作者直言：*“direct relationships like this one are detrimental to the goal of enabling play. Accordingly, I dislike the design of set pieces.”*
   - **正面原则（间接关系）**：用游戏自身机制的语言定义模块，让每项机制充当共享基底（substrate）。
   - **基底挑选标准**：*“The more central a mechanic is to our gameplay, the more play we can enable by designing modules in the language of that mechanic.”*（某项机制越贴近核心玩法，基于它设计模块所能释放的游玩空间就越大）。

8. **原则二：正交性（Orthogonality）与“互相伪造（Counterfeiting）”`[PDF p.54–55 / 书 p.35–36]`**
   - 定义：*“orthogonality refers to the partitioning of the design into modules that don’t overlap and whose gestalts span the space of gameplay prescribed by the mechanics.”*（将设计切分为互不重叠、且其完形能张成机制所规定玩法空间的模块）。
   - **互相伪造（counterfeit）警告**：若两个模块的大部分设计重叠，包含其中之一的完形就会在完形空间里复制彼此的位置，实质上缩减了真正不同的理想完形数量，并且**互相削弱主题辨识度、冲淡玩家共鸣**（*compromise each other’s thematic identity, muting the resonance each has with the player*）。
   - **现实务实态度**：完全正交极难达到——既因为主题设计难免有部分重叠，也因为完整刻画整个玩法空间本身很困难；应把正交性当作设计决策中的引导力量，而非教条。

9. **原则三：影响量级均衡（Equivalence of Impact）与“遮蔽型模块（Overshadowing Module）”`[PDF p.56–57 / 书 p.37–38]`**
   - **遮蔽型模块定义**：*“An overshadowing module is one whose impact is so powerful that it distorts the gestalts it gets assembled into.”*
   - **危害机制**：它会“压扁完形的维度（*flatten the dimensionality of gestalts*）”，迫使玩家把全部行动集中到应对它身上，让同场其他模块失去竞争力——如同地球引力把地表其他物体的引力衬得微不足道。
   - **关键统计警告（均值陷阱）**：不要求所有模块收敛到同一精确影响值，但大多数模块应落在相近影响区间内，且装配机制应避免频繁混搭影响量级悬殊的模块。原话：*“it’s not enough for the average impact values of our gestalts to be similar if the impact values of our modules are distributed unevenly. This is because an outlier module can render the gestalt undesirable even if the gestalt has a suitable average value.”*（即使完形的平均影响值合适，单个极端离群模块依然能毁掉整个完形）。

10. **方法论：描绘理想完形并逆向插值（Plotting Desirable Gestalts）`[PDF p.57–58 / 书 p.38–39]`**
    - 既然无法穷举整个完形空间，就应**跨规则频谱构想典型完形**——既包含玩家会兴奋讲给朋友听的“罕见事件交汇绝境逃生”，也包含精明玩家反复利用以获取小额收益的“高频常规策略”，再在它们之间**插值（interpolate）**，反推出所需的模块与装配机制。
    - 这种方法为愿景与系统参数架起桥梁，并常把设计推向意料之外的丰饶地带。

11. **终极警醒：防止过度系统化，注入有记忆点的不对称 `[PDF p.59–60 / 书 p.40–41]`**
    - 陷阱诊断：严格遵循共享基底、正交性与影响均衡会造出优雅、对称的系统，但*“games are more than elegant systems, and the beauty of the design shouldn’t be privileged over the experience of the player. If we lose our way in the weeds of systemization, we can end up with a system that loses touch with its thematic inspirations.”*（游戏不只是优雅的系统；不能把设计之美置于玩家体验之上，迷失在过度系统化的丛林里会与主题灵感脱节）。
    - 处方：留出适度违背模块化原则的**主题覆盖（thematic overrides）**与**适量不对称（asymmetry in the right doses）**，哪怕局部牺牲一部分潜在完形，也要换取令人兴奋、富有主题共鸣的体验。
    - 全章结语原话：*“Ultimately, your adherence to the principles of enabling play should be in service to your vision for your game. When the principles run afoul of that vision, don’t be afraid to subvert them.”*（对释放游玩空间原则的遵循，最终必须服务于你的游戏愿景；当原则与愿景冲突时，别怕打破它们）。

---

### 3. 书里给的具体做法、步骤与案例

#### A. 具体分析步骤与设计工作流
1. **步骤 1 — 显式映射三元组（模块 / 装配机制 / 完形）与理想度标准**：
   先指明系统中谁是模块、谁是装配机制、谁是完形，并结合美学与主题定义“理想完形”与“无效区阈值”（`[PDF p.48–50 / 书 p.29–31]`，图 4.1）。
2. **步骤 2 — 估算完形空间规模与负面交互的无效区占比**：
   用排列/组合公式（如带重复组合公式）算清空间量级，再枚举或计算某对冲突模块覆盖了多大比例的完形，据此在“容忍 / 装配约束 / 重做模块”三者中决策（`[PDF p.50–51 / 书 p.31–32]`）。
3. **步骤 3 — 选定核心玩法机制作为共享基底，用机制语言写模块**：
   避免模块间点对点直连（如套装绑定），把所有模块效果都翻译成对核心机制（如网格移动、速度、生命值等）的操作（`[PDF p.52–54 / 书 p.33–35]`）。
4. **步骤 4 — 用正交性与影响量级均衡迭代筛查模块库**：
   检查模块间是否互相伪造（功能高度重合），检查是否存在压扁完形维度的极端离群/遮蔽型模块；若刻意保留超深度元素，则靠控制出现频率或绑定高额奖励来平衡维度损失（`[PDF p.54–57 / 书 p.35–38]`）。
5. **步骤 5 — 从两端描绘理想完形（高频常见 + 罕见高光），逆向插值出模块与装配规则**：
   先写具体玩家故事/遭遇剧本，再抽象出最小的可组合核心机制（`[PDF p.57–58 / 书 p.38–39]`）。
6. **步骤 6 — 实测玩家反馈，定向注入主题不对称**：
   一旦发现对称系统让体验变得“千篇一律（samey）”，就在标准模块化池之外刻意叠加少量强主题、可耦合的不对称特例（`[PDF p.59–60 / 书 p.40–41]`）。

#### B. 书中的具体数学实例、图表与游戏正反案例

| 案例 / 图表 | 页码 | 核心内容与正反对比要点 |
| :--- | :--- | :--- |
| **RPG 装备系统（正例）** | `[PDF p.48–49 / 书 p.29–30]` | 护甲单件 = 模块，玩家按身体部位约束自主穿戴 = 装配机制，整套配装 = 完形。当装备多于可穿槽位时，模块化产生选择与 play。 |
| **地牢怪物填充数学模型（图 4.1 + 表 4.1）** | `[PDF p.50–51 / 书 p.31–32]` | 5 种怪可重复选 3 只：有序抽法 $5^3=125$，无序完形仅 35 种。表 4.1 展示组合爆炸：(5 怪选 3)=35，(10 怪选 3)=220，(25 怪选 3)=2,925，(25 怪选 5)=118,755，(25 怪选 10)=131,128,140。 |
| **火小鬼 vs. 水元素（负交互案例）** | `[PDF p.51 / 书 p.32]` | 二者同房则火小鬼瞬杀水元素。在 5 怪选 3 的 35 个完形里，含 $a,b$ 的组合有 `aab, abb, abc, abd, abe` 共 5 个（占 5/35 ≈ 14.3%）被直接打入 null zone。 |
| **RPG 套装 vs. 移速长枪+疾行靴（正反对比）** | `[PDF p.52 / 书 p.33]` | **反例**：两件套装互相绑定才给加成，锁死其他组合。**正例**：长枪按移动速度附加伤害 + 靴子提供 +20% 移速，通过“移动速度”共享基底间接协同，且都能与任何其他移速模块自由混搭。 |
| ***Sproggiwood* 网格移动战术房（图 4.2、图 4.3）** | `[PDF p.53–54 / 书 p.34–35]` | 核心机制为四方向回合制网格移动。图 4.3 中程序生成器组合了：(1) 7 回合内必须踩掉否则再刷怪的黑史莱姆水洼、(2) 定期吐舌拉近目标的青蛙、(3) 踩上即传送到地牢另一片睡莲的逃生睡莲；若玩家还有多格位移技能，则形成“冒险踩洼 / 借莲逃生 / 技能强踩”的多层战术博弈。 |
| ***Sproggiwood* 六种史莱姆正交性剖析（图 4.4）** | `[PDF p.54–55 / 书 p.35–36]` | **反例假设**：在“7 回合生 1 只”黑洼旁再造一个“9 回合生 2 只”紫洼，房间互相伪造。**实际 6 种**：黄（滑 1 格）、蓝（滑 1 格+毒伤）、红（死后 1 回合十字爆炸伤）、黑（滑+7 回合不踩重生）、紫（滑+闪电引爆其他紫洼）、冰（死后 1 回合十字爆炸冰冻）。作者自承并未 100% 正交（黄洼被其他洼完全包含，红与冰体验接近），但正交性指导了整体差异化。 |
| ***Sproggiwood* 超深度雪人遭遇（图 4.5）** | `[PDF p.56–57 / 书 p.37–38]` | 早期地牢刷出后期强怪（图 4.5 的雪人 Yeti）：玩家 1/4 血进房时，无论房内其他战术机关多精巧都只能立刻逃跑，维度被压扁。缓解法：(1) 调低远超深度遭遇概率，仅作调味；(2) 给强怪配对“超深度奖励”（如看守强力宝剑），用新的风险/回报维度弥补被压扁的战术维度。 |
| ***Caves of Qud* 动物派系与头领微历史（图 4.6）** | `[PDF p.57–58 / 书 p.38–39]` | 原状：同区动物只攻击玩家、彼此漠不关心。作者先描绘理想完形：“一群狒狒与一群山羊因荒诞理由开战——具名狒狒首领因激进数学观点惹怒山羊人（图 4.6）”。由此设计出：生成首领时附带 1–3 个随机派系的简短爱恨微历史，决定同区动物互动。结果意外涌现出古怪跨物种同盟，以及玩家靠与首领“分水（share water）”撬动关联派系声望的外交玩法。 |
| ***Sproggiwood* 武器过度系统化与农夫抓钩草叉修正（图 4.7）** | `[PDF p.59–60 / 书 p.40–41]` | **反例（2014 版）**：3 系高度正交武器（冰冻/火焰/吸血）完全解耦于 6 个玩家职业；虽然战士冰剑与法师冰杖打法不同，但图 4.7 的“刺骨霜铲 / 刺骨霜剑 / 刺骨霜杖”让玩家觉得装备千篇一律、缺乏生命力。**修正（2015 移动版）**：保留标准三系的同时，加入绑定职业的独特武器——如农夫的“抓钩草叉（grappling pitchfork）”，可射向墙壁把玩家滑行拉过去；虽放弃了跨职业组合空间，却换来极强的主题记忆点。 |

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 1. 可借鉴
- **用“描绘理想完形（Plotting Desirable Gestalts）”倒逼首片闭环，扭转“大架构空转”痛点**：
  《无限原野》曾先写出 35 卷设计文档（`docs/统一底层设计/`）和 64 个规则模块（`server-plugin/rules/`），但 `world/actions/core.json` 一度只跑通 2 个动作（`act_choose_origin`、`act_wait`），留下一批 0 生产调用孤岛和 `E-ACT-WRITER-NOT-READY` 桩。这正是沉迷于“孤立造模块”而脱离“玩家实际遭遇的完形”的典型症状。应直接借鉴 Grinblat 的逆向法：针对白石镇+5 村首片，先写出跨越“高频日常循环”（如劳作→换粮盐→炊事果腹→应对季候天气）到“罕见戏剧交汇”（如灾荒粮价暴涨+两村争水/债主逼债+玩家介入调停或投机）的若干具体可玩完形，按这些完形反推必须接通的 `world/actions/`、`server-plugin/rules/` 与 `world/` 数据，把对可玩完形无贡献的孤岛代码直接删修掉（严守“只许删和修”）。
- **用“无效区（Null Zone）”视角诊断系统级崩溃**：
  此前 `feat/s2-n1` 推进白石镇 754 人在第 6 天全城渴死（60+ 种食饮缺 `material` 且未接 `sim-tiers.mjs`），本质上是上游基底字段缺失把整片“日常生存”完形空间直接推入了无效区。排查类似故障时，不应在消费或结算处打特例兜底补丁，而应像火小鬼/水元素分析那样，定位是哪个模块设计或数据缺失在污染大面积完形，从基底和规则层一次性修复。
- **按“影响量级均衡（Equivalence of Impact）”防范修仙数值与极端机制“压扁”凡人世界**：
  中西合璧修仙世界横跨凡人营生与超凡修行，极易出现“遮蔽型模块”——例如过苛的口渴/寒暑死亡曲线、失衡的奇遇暴富、或直接投放进新手凡人镇的压倒性高阶敌对修士/妖兽。只要出现一个“地球引力级”离群模块，白石镇的农耕、市集、人情、作息、双分录经济就会瞬间失去意义（玩家和 NPC 只能逃跑或团灭）。调平衡时不能只盯均值（平均日消耗/平均收益），必须排查会压扁其他维度的极端离群项；若要在凡人区域保留少量“超深度遭遇”（如路过的高阶修士/异兽），其出现频度及是否配对非战交互或高回报维度属于 **「产品拍板」**。
- **用“正交性”给 `world/` 数据与规则瘦身，消灭互相伪造（Counterfeiting）**：
  扩充 `world/` 下的食饮、器物、配方、状态、职业时，应对照正交性原则：如果两个条目只是把数值微调 10%（类似“7 回合生 1 只 vs 9 回合生 2 只”的史莱姆），它们不仅在玩法上互相伪造、冲淡修仙乡土的风物辨识度，还会拖慢 `server-plugin/rules/` 与 `sim-tiers.mjs` 对 754 人乃至百万级人口的筛选和结算。直接合并、删减伪正交条目，正合“只许删和修”的方向。
- **警惕“过度系统化”的审美陷阱，为世界留出有记忆点的主题不对称**：
  本项目拥有极高度抽象统一的本体维度表（`world/ontology/dimensions/*.json`）与通用表达式引擎（`server-plugin/kernel/rx.mjs`），这在工程上非常优雅，但也面临 *Sproggiwood* 初版武器“冰铲/冰剑/冰杖换皮感”的同类风险——所有器物、丹药、功法、乡镇若只靠同一套通用公式换料生成，可能显得冰冷雷同。如何在保持规则统一的同时，于数据层为特色奇物、宗门秘法、地方风物保留有记忆点的局部不对称，需要结合真实游玩手感做 **「产品拍板」**。

#### 2. 可复用
- **“机制作为共享基底”与本项目底层架构及“不准硬编码红线”高度同构**：
  本章最可直接复用的核心模式就是“拒绝紧耦合直连，让模块只通过核心共享基底交互”，这与亮圳红线（不得为某个意图单独写登记动作、特例分支或单场景规则）完全一致。项目中以下共享基底可直接沿此原则深化，避免写出 RPG 套装式的点对点耦合代码：
  - **物质与器物能力基底**：`world/ontology/dimensions/material.json` 与 `item.json`（如 `material` 多材质占比派生 `density`、`sharpness`、`satietyTotal`、`saltPerKg`、`fuelEnergyMJ`、`pileFlammability`，以及 `abilities`/`modSlots`/`attachModifiers`/`substitutePool`）——一切食饮、工具、武器、燃料都应通过这些物理与能力基底与 `body/`、`work.mjs`、`item/` 交互，而非在代码里按物品 ID 写特例。
  - **钱物守恒与定价基底**：`server-plugin/rules/economy/`（`ledger.mjs`、`valuation.mjs`、`price.mjs`、`endow.mjs`）——贸易、借贷、劳役、救灾、税赋全部作用在同一套双分录守恒账本与估值基底上。
  - **时空、环境与生理基底**：`server-plugin/rules/time_env/`（`calendar.mjs`/`season.mjs`/`weather.mjs`）、`server-plugin/rules/body/`（`body.mjs`/`work.mjs`/`death.mjs`）、`server-plugin/rules/travel/`（`circle.mjs`/`position.mjs`）——各类动作和 NPC 日程都通过读写这些核心基底产生跨系统联动。
- **复用 *Caves of Qud* 的“头领/关键人物微历史 → 群体关系涌现”模式**：
  在 `server-plugin/rules/gen/residents.mjs`、`world/people/` 与 `server-plugin/rules/social/`（`holdings.mjs`/`control.mjs`）、`polity/` 之间，可直接复用该轻量装配模式：无需手写大量死板支线剧情，只需在确定性世界生成阶段给宗族族长、乡绅、商号东家、山匪头目或精怪首领挂上 1–3 条基于共享声望/恩怨基底的简短渊源记录，就能让白石镇+5 村的社群自然涌现结盟、抵制、集市摩擦与玩家可撬动的人情外交。
- **复用组合空间速算来校准世界生成与抽样池**：
  在调试 `server-plugin/rules/gen/sample.mjs`、`materialize.mjs` 与 `world/ontology/dimensions/_distributions.json` 时，可直接拿本章的组合计数法核算“候选模块数 × 抽取数”的空间大小及冲突组合占比，先算清无效区比例，再决定调整生成权重还是修订底层维度，避免凭感觉叠补丁。

#### 3. 不适用 / 需警惕及理由
- **不适用点 1：本章预设“装配机制必含随机性”，不可照搬进确定性规则结算核心**
  - **理由**：Grinblat 在 `[PDF p.49 / 书 p.30]` 将范围限定为带随机性的 PCG 装配。而《无限原野》的核心北极星之一是**确定性重放（`saveDigest` 逐字节一致）**与**因果可追溯的真实演化**；玩家和 NPC 的运行期行动组合本质上是规则约束下的意志选择与确定性结算。本项目只能在有种子控制的 `server-plugin/kernel/det-math.mjs` + `server-plugin/rules/gen/` 创世/抽样层使用确定性伪随机，绝不能在核心结算链路里引入不可追溯的随机装配。
- **不适用点 2：Roguelike 单房间短局范式无法直接覆盖百万级持久世界的宏观稳态与性能约束**
  - **理由**：*Sproggiwood* 的完形是一次性的小型网格地牢房间（打完即弃，无跨天守恒和人口规模压力）；而《无限原野》是白石镇 754 人起步、目标百万级人口九省 31 郡的持久模拟世界，且已暴露 10.5s/天的性能瓶颈。除局部完形好玩外，本项目还必须解决多日/多季资源守恒、生态/经济不崩盘以及 `server-plugin/rules/sim/sim-tiers.mjs` 的分层演化一致性——这些宏观模拟难题超出了本章“仅谈基础模块化范式、不涉具体应用特性”的讨论边界。
- **需高度警惕 1：切忌把“主题覆盖 / 不对称”误解为“写硬编码特例分支”**
  - **理由**：作者在 `[PDF p.59–60 / 书 p.40–41]` 示范给农夫职业硬绑一把专属“抓钩草叉”。如果直接照搬到《无限原野》，在 `server-plugin/rules/` 里写出 `if (action === '卖柴')` 或 `if (origin === '猎户' && item === '某专武')` 的专属代码分支，会**直接触犯亮圳永久红线（不准硬编码）**。正确做法是把“不对称”落在**原语层与数据层**：例如“钩索位移”本身是通用物理/动作原语，只是在 `world/` 数据里仅有极少特定器物配方携带该能力且受限于特定技艺/体魄/灵力门槛，从而在**不写单场景特例代码**的前提下实现独特记忆点。（此类独特器物/秘法的投放尺度需 **「产品拍板」**。）
- **需高度警惕 2：严禁把“正交性 / 影响均衡 / 无效区”变成新的静态门禁或治理审查层**
  - **理由**：项目刚饱受“1.4 万行本体配 6.2 万行 `tools/accept/` 治理工具、67% 提交未碰本体、静态门禁被豁免绕过”之苦，亮圳已明确定下硬规矩：**只许删和修，不新增门禁或审查层，以真实游玩验收为准**。况且作者自己也明确指出“不存在通用理想度指标，完全正交不可强求”（`[PDF p.49, 55 / 书 p.30, 36]`）。因此，本章所有原则都只能作为开发和真实游玩试跑时的人脑审视工具，用于直接删减冗余数据、修通规则基底，绝不可再往 `tools/accept/` 或派活卡里添一套“正交性/均衡度自动门禁”。

---

<!-- unit:u03 pages:62-81 -->

# 《Procedural Generation in Game Design》逐页精读：u03（第 5 章、Part II 导言、第 6 章，PDF p.62–81 / 书 p.43–62）

> **单元信息与文本完整性说明**：本单元覆盖 CRC Press 2017 第 1 版完整版 PDF p.62–81（对应原书 p.43–62），包含三部分：第 5 章 *Ethical Procedural Generation*（PDF p.62–73 / 书 p.43–54）、Part II 导言 *Procedural Content*（PDF p.74–75 / 书 p.55 及 p.56 空白页）与第 6 章 *Level Design I: Case Study*（PDF p.76–81 / 书 p.57–62）。全段原文完整清晰、无缺页或截断；仅 PDF p.67（书 p.48）存在一处轻微排版符号差异（`question—asking` 用长破折号连接），PDF p.75 为 Part II 导言后的常规空白双页背页（书 p.56 无印字）。

---

## 第 5 章：Ethical Procedural Generation（程序化生成的伦理）（PDF p.62–73 / 书 p.43–54）

作者：Dr. Michael Cook（独立研究者/开发者）

### 1. 本章具体在讲什么

本章脱离前几章偏技术与美学的讨论，专门探讨**制作和使用程序化生成器时所面临的伦理问题与社会责任**。作者指出，开发者常常光是为了让生成器“能跑起来、不出大错、不太无聊、速度够快”就已经筋疲力尽，看到电脑真的吐出地牢、诗歌或故事时的成就感，很容易让人忽略更深层的问题：**它在产出什么？为什么会产出这些？别人看到后会怎么想？**

全文由浅入深分为五个小节展开完整脉络：
1. **引言（PDF p.62–63 / 书 p.43–44）**：说明生成式软件日益普及、应用场景不断拓宽，开发者有必要思考其对人与社会的广泛影响。本章不强求所有读者认同全部观点，而是通过极端案例提出开放性问题：我们该让生成器做什么、该如何谈论它、以及该如何让它谈论这个世界。
2. **Talking in Code（用代码说话，PDF p.63–65 / 书 p.44–46）**：聚焦**生成器内部数据结构与规则暗含的无意识偏见**。以一个 RPG 墓地随机墓碑铭文生成器为例，展示开发者将姓名拆分为“男/女两张表”如何无意间把世界观锁死在单一异性恋规范中，进而引出“不要引入对游戏无意义的区分”这一经验法则。
3. **The Big Wide World（广阔的外部世界，PDF p.65–69 / 书 p.46–50）**：聚焦**接入外部知识库或实时互联网数据带来的伦理风险**。通过 *Spelunky*（不需要现实知识）引出需要现实知识的场景，先后剖析静态知识库 ConceptNet（案例 *Argument Champion*）和“Google 挤奶（Google milking）”实时联想查询（案例 *A Rogue Dream*）如何把网络上的歧视、谣言、仇恨言论原封不动当成事实塞进游戏；并讨论了“屏蔽词表（ban list）”的价值与局限，以及项目因无法净化而不得不忍痛放弃的真实教训。
4. **You Are What You Eat（吃什么就像什么，PDF p.69–70 / 书 p.50–51）**：作为上一节的补充，聚焦**向真实玩家/大众开放输入控制权的风险**。以微软 2016 年聊天机器人 Tay 上线数小时即被网友教坏关停为镜，对照游戏界两大趋势——模组数据表共享（如 *Stellaris*）与直播弹幕直接输入（如 Twitch）——阐明“受众只会责怪软件本身而不会怪教坏它的网友”，并给出“限制输入自由度”的缓解思路。
5. **Talking the Talk（怎么谈论它，PDF p.70–73 / 书 p.51–54）**：转向**开发者对外宣传与沟通程序化生成的诚实性问题**。剖析行业习以为常的夸大话术（如 *Diablo* 的“每次全新体验”、*Borderlands* 的“1750 万把枪”），区分“技术上不同（distinct）”与“真正独特（unique）”，推崇 *Spelunky* 诚实且贴合主题的表述，鼓励开发者直面生成器的真实乐趣（如稀缺感与惊喜感）。
6. **The Future（未来，PDF p.73 / 书 p.54）**：总结程序化生成仍是高度未探索的新兴领域，作为开拓者负有为后来者树立标杆与议题优先级的责任。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **生成器既是技术规则包，也是承载创作者审美与观念的“数字学徒”** `[PDF p.63 / 书 p.44]`
   - 原话：*"They're little digital apprentices that we train and then trust to finish bits of our artwork in the homes of the people who view them."*
   - 阐释：程序化生成器把技术规则、艺术品味乃至创作者潜意识里的社会观念压缩进规则包，在玩家终端不断展开重装。其中既包含有意识的决策（如调大地牢最大尺寸影响难度与时长），也包含无意识的习惯与失误。

2. **生成器的隐性错误极难察觉，且会被放大成千上万倍** `[PDF p.63, 64–65 / 书 p.44, 45–46]`
   - 原话：*"If there's something wrong in the system, it might be hard to tell without looking at thousands and thousands of examples."* / *"Procedural generators can be powerful tools—they can amplify our ideas thousands of times for every single person who plays our games. But it's important to know what it's amplifying..."*
   - 阐释：抽查十几个样例往往看起来完全正常（例如墓碑上的“Jack and Jane”），只有审视整个可能空间（包括永远不会出现的内容）才能发现系统正在默默广播的隐含信息。

3. **创作者必须清醒意识到自己在广播什么信息，而不是被数据结构牵着走** `[PDF p.64 / 书 p.45]`
   - 原话：*"What matters is whether you as a creator realize what message your generator is broadcasting, because that means that you're in charge and able to assess whether that message is something you're happy with sending out into the world."*
   - 阐释：重点不是一刀切规定某种叙事绝对不能存在（比如某个小镇只给异性恋夫妇立合葬墓本身也可以是有意为之的剧情设定），而是这必须出于创作者的**有意选择**而非代码/数据分类的副产品（同时作者明确表态：就姓名列表而言，仍强烈推荐单一列表方案 *"for what it's worth, we highly recommend the single namelist approach"*）。

4. **数据结构防偏见的经验法则：绝不引入对游戏没有意义的区分** `[PDF p.65 / 书 p.46]`
   - 原话：*"a good rule of thumb is to simply never introduce distinctions that don't mean anything in your game."*
   - 阐释：如果性别等变量不影响玩家操作或游戏机制，就没有理由在系统代码里定义它。引入的变量越多，计划之外的涌现后果就越多；不需要在代码里建模的东西，最安全的做法是直接绕开。

5. **不存在一劳永逸的防错铁律，只能靠持续批判性反思与随时修正** `[PDF p.65 / 书 p.46]`
   - 阐释：游戏是艺术与技术的复杂混合体，出现未预料的结果本就是制作游戏的乐趣之一。开发者无需为没提前想到而自责，但要始终审视产出、乐于把每次意外当作学习机会并准备修复。

6. **人类会对“显得聪明”的软件投射理解力，从而把它的失误视为恶意表态** `[PDF p.66 / 书 p.47]`
   - 原话：*"When we see a game making clever connections between computers and keyboards, or cats and milk, we often assume that the software understands the meaning of what it's doing, when in practice it likely does not. That means that when it does something wrong, we don't just see it as an accident—we treat it as if it was a genuine statement, and that the software knew what it was doing."*
   - 阐释：当外部知识库让软件做出看似聪明的联想时，玩家会抬高预期，以为软件真的“懂语义”；一旦它吐出冒犯性词句（如 ConceptNet 中关于“woman”的污辱性条目），玩家感受到的冒犯程度等同于开发者亲口说出这句话。

7. **屏蔽词表（Ban Lists）宁严勿松，因为它保护的是最坏情况下的单次体验** `[PDF p.66–67 / 书 p.47–48]`
   - 原话：*"it's better to accidentally filter out too much than to not filter out enough. One bad incident is generally all you need to ruin someone's day."*
   - 阐释：由于屏蔽词表作用于生成器的**输出端**，它可以兜住开发者根本无法预料到的随机拼接事故；但屏蔽词表并非万能，无法根治底层语义污染。

8. **外部世界的数据混杂事实与偏见，无法分辨时必须敢于承认点子不行并止损放弃** `[PDF p.68 / 书 p.49]`
   - 原话：*"It's difficult to throw away work, and it's hard to admit an idea is bad."*
   - 阐释：互联网搜索记录的不仅是人类观察到的事实，还充斥刻板印象、谣言、误解、仇恨言论与阴谋论。生成器无法分辨“猫吃草”与族群歧视之间的区别；当过滤、限搜、改用途均告失败时，放弃项目是负责任的决定。

9. **向公众开放输入会暴露人性最糟的一面，且舆论只会追责软件而非投喂者** `[PDF p.69–70 / 书 p.50–51]`
   - 原话：*"If our generator starts producing offensive or other kinds of bad content, people won't blame Twitch chat—they'll blame our generator."*
   - 阐释：玩家/用户看到软件复述恶俗或仇恨模式时，不会追问是谁教它的，只会盯住软件正在做什么。虽然不能因噎废食完全放弃人机共创实验，但必须通过限制输入通道来约束最坏后果。

10. **宣传伦理：不要依赖“懂行的人自然明白我们在说什么”，更不要混淆“互不相同（distinct）”与“真正独特（unique）”** `[PDF p.71–72 / 书 p.52–53]`
    - 原话：*"They are shaped differently but painted the same."* `[PDF p.71 / 书 p.52]` / *"they're distinct from one another, but not unique."* `[PDF p.72 / 书 p.53]` / *"Relying on people to 'know what we mean' when we talk about our work isn't a very good idea."* `[PDF p.72 / 书 p.53]`
    - 阐释：“无限玩法”“无限重玩性”“无尽变化”等行业委婉语，本质上常常只是计算机版的“洗牌重发”；把一把枪加 1 点伤害算作新枪凑出“1750 万把枪”，虽然不是严格意义上的撒谎，却把猜测“其中到底有多少真正有趣”的负担甩给了不熟悉程序化生成的新手玩家。

11. **与其吹嘘天文数字，不如诚实表达机制本身并善用“稀缺感与惊喜”** `[PDF p.72–73 / 书 p.53–54]`
    - 阐释：普通玩家一辈子可能只见到几千个生成物，宣称数百万把枪或数十亿关卡毫无实际意义。坦诚生成器确实会产出很多平庸之物（rubbish），反而可以顺势把游戏体验建立在“在平庸中偶遇珍稀好东西的惊喜”之上。

12. **开拓者的示范责任** `[PDF p.73 / 书 p.54]`
    - 阐释：今天程序化生成社区重视哪些伦理议题、选择解决哪些问题，会直接成为后来者的范式与标杆；即使眼下看似微不足道，长远看却决定整个领域的风气。

---

### 3. 书里给的具体做法、步骤与案例

1. **案例 1：RPG 幽灵墓地墓碑铭文生成器（结构性偏见正反对比）** `[PDF p.63–65 / 书 p.44–46]`
   - **做法**：单人模板 `"#NAME lies here, died #YEAR."` → 扩展合葬模板 `"#NAME and #NAME, reunited in love once again, #YEAR."`。
   - **反例做法**：按二元性别拆成两张名字表，合葬时各抽一个，结果永远只产出 `Jack and Jane`，永远不会出现 `Jack and John` 或 `Jane and Lucy`。
   - **推荐做法**：若性别不影响机制，直接采用**单一姓名总表**（single namelist），既省事又避免无意广播排他性的世界观。

2. **对照案例：*Spelunky*（无需外部现实知识的封闭系统 + 诚实宣传正例）** `[PDF p.65, 72 / 书 p.46, 53]`
   - **技术面**：关卡生成器完全不懂洞穴地质、印第安纳·琼斯或小狗藏身习性，只需要大量关卡块（level chunks）和拼接规则。
   - **沟通面**：切换关卡时只提示 **"the walls are shifting"**（墙壁正在移动），简短、贴合主题且诚实——传达了“布局重洗、与刚才不同”，不过度许诺“全新世界”。

3. **案例 2：*Argument Champion*（2012）与 ConceptNet（静态知识库的双面性）** `[PDF p.65–66 / 书 p.46–47]`
   - **做法**：用人工录入与自动抓取混合构建的语义关系库 ConceptNet（三元组如 `cats — has — whiskers`）驱动辩论话题跳转（`schools → computers → keyboards → pianos`）。
   - **轻微失误（多义词混淆）**：`keyboard` 从电脑键盘跳成音乐键盘；`janitor`（看门人）混成噪音摇滚乐队 `The Janitors`，尚属有趣。
   - **严重隐患**：查询 `woman` 会返回 `"women are sluts"` 这类严重冒犯性“事实”，暴露外部抓取语料缺乏伦理清洗的致命风险。

4. **具体做法：输出端屏蔽词表（Ban Lists）与经典案例** `[PDF p.66–67 / 书 p.47–48]`
   - **Darius Kazemi**（知名 Twitterbot 创作者）：维护偏保守的语言屏蔽词表，作用于生成器输出端，用于拦截不可预见的冒犯性词句。
   - ***Elite*（1984）**：原版星系命名器通过拼接短字母段造长词，开发者专门调整规则防止随机拼出粗俗词——输出端词表检查可为这类随机字符生成提供兜底。

5. **案例 3：*A Rogue Dream*（2013，7-Day Roguelike）与“Google 挤奶（Google Milking）”** `[PDF p.67–69 / 书 p.48–50]`
   - **配图**：Figure 5.1（PDF p.67 / 书 p.48）展示玩家在 *A Rogue Dream* 中扮演一只猫的游戏截图。
   - **操作步骤**（借用研究者 Tony Veale 提出的 Google milking 技术）：
     1. 玩家开局输入一个名词（如 `cat`）。
     2. 利用 Google 自动补全（反映最高频提问，而提问往往暗含提问者信以为真的前提，如 `"Why do doctors wear white coats?"` 暗含医生穿白大褂），构造特定查询模板：`"why do cats hate ..."` → `water`（生成敌人水滴）、`"why do cats eat ..."` → `grass`（生成拾取物），同理生成目标（纸箱）与技能名（`Scratch`、`Sleep`）。
   - **正面效果**：充满流行文化与日常梗（`ninja` 打海盗，`musician` 打萨克斯手 Kenny G，`nihilist` 的血包是漂浮的黑暗云团）。
   - **反面灾难**：输入 `priest` 产出技能 `"abuse child"`；输入 `man` 敌人变成 `women`；输入 `Muslim` 技能包含 `"kill"`。
   - **结局**：原本打算做成面向儿童的博物馆程序化生成科普展品，经过数周尝试过滤、提升理解力、限制搜索、改用途均无法根治，最终**彻底废弃**。

6. **案例 4：微软 Tay（2016）与游戏开放输入（*Stellaris* / Twitch）及缓解做法** `[PDF p.69–70 / 书 p.50–51]`
   - **反面案例**：微软 Twitterbot Tay 允许直接从对话网友处学习词句，几小时内沦为仇恨言论与胡言乱语复读机而被下线。
   - **游戏对比**：*Stellaris* 的内置 Mod 工具允许玩家编辑分享程序化生成数据表（风险较低，因玩家可自主选择安装与否）；Twitch 弹幕实时驱动游戏则面临更大规模、更难过滤的不可控输入。
   - **具体缓解做法（约束输入原语）**：
     - 文本类输入：不给完全自由字符串，改为**限定在几百个精选词的词表内**表达。
     - 美术类输入：不给完全自由绘制，改为**让用户拼接预设几何形状**。
     - 提醒：用户总会尝试绕过限制，但结构性约束能大幅降低风险与维护成本。

7. **案例 5 & 6：宣传话术反例（*Diablo* 与 *Borderlands*）** `[PDF p.71–72 / 书 p.52–53]`
   - ***Diablo***：初代设计文档第一页宣称随机地牢提供 *"a new gaming experience every time Diablo is played"*，但实际上玩法仍是点僵尸放技能、场景仍是同样的洞穴与村庄，只是外形重排。
   - ***Borderlands*（2009）**：营销主打“1750 万把枪”并载入吉尼斯世界纪录，但仅仅加 1 点伤害就计为一把新枪，缺乏实质差异。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“不引入对玩法无意义的区分”反向审视数据模型膨胀**：《无限原野》已有 `world/people/residents.json`（含 `sex`、`age`、`culture`、`traits`、`flags: { minor, romanceable }`、`socialProfile` 等）和 `world/ontology/dimensions/*.json`。随着后续从首片 754 人扩展到全规模程序化居民/户籍（`server-plugin/rules/gen/residents.mjs`、`world/people/households.json`），应逐项检视哪些字段真被规则引擎消费：不参与玩法机制的分类尽量不写进规则分支，既防止无意固化刻板分布（例如把同户/搭档结构硬锁成固定二元配对），又能直接给过度膨胀的 64 模块+35 卷架构减负。**（产品拍板：首片以外的程序化居民生成中，`sex` 等字段是否仅作纯表现标签、亲密/婚姻/同户关系是否采用统一池生成，需产品明确。）**
2. **警惕 LLM 叙述层引发的“智能投射与归责转移”**：《无限原野》的北极星是“规则引擎是唯一真相，LLM 只是可选理解层与叙述层”，且严守“未成年 NPC 不进入恋爱或亲密情节”（已在 `residents.json` 有 `flags.minor` / `romanceable` 标记）。Ch.5 揭示的心理机制说明：哪怕引擎状态完全合规，只要 DeepSeek 在叙述层夹带刻板印象、越界桥段或《再生勇士》相关词，玩家就会直接归责于《无限原野》本身。因此在 LLM 提示上下文中必须只投喂引擎已核准的结构化事实，避免把未经约束的开放文本回灌进长期记忆或 `worldgen-writeback.mjs`。
3. **诚实沟通机制价值，戒掉“天文数字/无限”的空洞叙事**：对照北极星中“世界上最自由的文字 RPG”“九省 31 郡百万级人口”，Ch.5 对 *Borderlands* “1750 万把枪只是 distinct 而非 unique”的批评极具警示意义。如果百万人口只是姓名和属性排列组合、实际交互与作息千篇一律，玩家体验会迅速坍塌；无论是游戏内文案（`client/labels.mjs`）还是对外介绍，都应像 *Spelunky* 那样把焦点放在真正可感知的演化与因果上。**（产品拍板：对外如何表述“全规模世界”与“自由度边界”，以及玩家做不到时世界内提示的语气规范，需产品拍板。）**

#### 可复用
1. **复用已有 `world/i18n/blocklist.zh.json` 作为生成输出端过滤表**：仓库已经现成存在 `world/i18n/blocklist.zh.json`（包含 `bcat_name`、`bcat_real_person` 等条目，用于屏蔽《再生勇士》原文/人名/地名/组织名及现实名人）。这与 Ch.5 推崇的 *Elite* / Darius Kazemi 输出端屏蔽表模式完全一致——直接在现有名字/实体生成管线（`server-plugin/rules/gen/residents.mjs`、`sample.mjs`）复用这张数据表做输出重采样即可，无需重写机制，也严格遵守数据驱动、不硬编码原则。
2. **复用“受控动作原语 + 有限词表”隔离自由文本输入**：Ch.5 针对 Tay 与直播输入的解药是“用受控词表/拼装原语替代完全自由输入”。《无限原野》天然具备这层结构：玩家的自由自然语言先经理解层映射到 `world/actions/core.json` 定义的有限通用动作原语及引擎合法句柄，绝不直接写入世界状态，天然防止输入污染并保障 `saveDigest` 确定性。

#### 不适用/需警惕及理由
1. **严禁借“伦理治理”之名新增静态门禁或审查层**：《无限原野》曾因 6.2 万行治理/验收工具反客为主（67% 提交未碰游戏本体）陷入泥潭，目前正推进 `SLIM-1B` 瘦身，且亮圳已明确红线**“只许删和修，不新增门禁或审查层”**。本章的伦理意识应转化为“删掉多余维度”和“在已有生成器里复用 `blocklist.zh.json`”，绝不可借机再造新的 `tools/accept/` 伦理扫描器或审批卡口。
2. **不适用在线抓取外部知识库/实时网络数据（ConceptNet / Google milking / 弹幕驱动）**：本项目要求“确定性重放（`saveDigest` 逐字节一致）”与“不开 AI 也能完整游玩全部玩法”，运行时接入任何外部活数据源都会彻底破坏确定性与离线可玩性，且会引入 *A Rogue Dream* 式的不可控污染。
3. **警惕机械照搬“宁可错杀”导致词表过度膨胀或代码硬编码**：中文古风/修仙词汇丰富，若盲目扩大屏蔽词表容易误杀正常称谓与地名；`world/i18n/blocklist.zh.json` 应保持克制且纯数据化，同时严防再次出现往 `server-plugin/kernel/handles.mjs` 等内核代码里塞中文特例正则硬编码的违规做法。

---

## Part II 导言：Procedural Content（程序化内容）（PDF p.74–75 / 书 p.55–56）

编者导言（Tanya X. Short & Tarn Adams）

### 1. 本章具体在讲什么

这是全书第二部分 **Part II: Procedural Content** 的开篇导言（印于 PDF p.74 / 书 p.55；PDF p.75 对应书 p.56，为空白隔页）。导言简短而提纲挈领地为后续各章铺路：说明设计师与艺术家的专业能力可以通过算法映射到截然不同的游戏内容领域——从生成山脉、笔触，到生成难度恰当的对手。由于从 *Rogue* 到 *Minecraft*，最著名的程序化游戏都是从**可探索的物理空间**入手，因此 Part II 先从程序化关卡设计讲起，随后再延展至音频、视觉与抽象内容，既展示具体实现方法，也探讨在程序化游戏中究竟什么才算一种“资产（asset）”。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **算法是设计师与艺术家专业技能的载体，跨领域通用** `[PDF p.74 / 书 p.55]`
   - 原话：*"The many domains of potential design expertise can be reflected in algorithms we use to build our games."*
   - 阐释：程序化生成并非纯程序员的数学把戏，山脉地形、绘画笔触、对手平衡等各领域的设计直觉都能编码进算法。

2. **以“可探索物理空间”作为程序化内容学习的起点，但内容不止于空间** `[PDF p.74 / 书 p.55]`
   - 原话：*"From Rogue to Minecraft, the most famous examples of 'procedural games' apply generation to their explorable physical spaces."*
   - 阐释：物理空间最直观、案例最成熟，所以先讲关卡设计，但后续覆盖音频、视觉与抽象内容（如经济、系统、角色关系等）。

3. **重新审视程序化语境下“资产（asset）”的定义，并倡导跨学科借鉴** `[PDF p.74 / 书 p.55]`
   - 原话：*"a breadth of philosophies of what can define an 'asset' in a procedurally generated game... the reader may find the best inspiration comes from cross-disciplinary study."*
   - 阐释：没有哪本百科全书能穷尽所有游戏内容，真正的灵感往往来自把一个领域（如空间布局）的生成哲学迁移到另一个领域（如抽象系统或叙事）。

---

### 3. 书里给的具体做法、步骤与案例

- **代表性参照案例**：提及 ***Rogue*** 与 ***Minecraft*** 作为物理空间程序化生成的经典标杆 `[PDF p.74 / 书 p.55]`。
- **结构安排（学习路径）**：先具体案例研究（Case Studies，如紧接的第 6 章），再抽象通用方法与思维模式（broader approaches and modes of thinking），横跨物理空间 → 音频 → 视觉 → 抽象内容 `[PDF p.74 / 书 p.55]`。
- *(注：PDF p.75 / 书 p.56 为出版空白页，无正文内容。)*

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **打破“资产 = 静态 JSON”的惯性思维**：在《无限原野》中，可玩性并不靠把 `world/` 填满几万行静态文本来堆砌；规则引擎本身（`server-plugin/rules/` 下的经济、日程、生态、社交与物化算法）就是生产动态内容的高杠杆“资产”。当前亟需的是把现有 64 个规则模块与真实玩家动作打通，而非继续横向扩写静态设定。
2. **跨学科借用空间生成的结构化思路去服务抽象模拟**：文字 RPG 的核心乐趣在抽象系统（物价、人际、作息、生存因果），阅读 Part II 后续物理/视觉章节时，应重点抽离其中的分层约束、参数分布与校验思想，迁移到 `economy/`、`social/`、`body/`、`gen/` 等抽象模拟层。

#### 可复用
1. **“先有可探索骨架，再叠多维模拟”的渐进管线**：本项目已有的 `server-plugin/rules/place/`（空间骨架与区格烘焙）→ `gen/`（居民与物品物化）→ `economy/` & `body/` & `social/`（活态运转内容）正好对应 Part II 的分层顺序，可直接沿既有架构补齐闭环，无需推倒重来。

#### 不适用/需警惕及理由
1. **警惕把“重度物理空间/几何视觉生成”误当成文字 RPG 的主战场**：*Rogue* 和 *Minecraft* 以可视化的物理空间探索为核心卖点，而《无限原野》是极简 473 行 Web 前端（`client/`）的文字 RPG。若过度投入 `heightfield.mjs`、`grid-geom.mjs` 等精细地理几何工程，却放任 `world/actions/core.json` 长期只有极少可玩动作、居民第 6 天全城渴死，就会继续加剧“横向大架构与可玩切片失衡”的核心痛点。

---

## 第 6 章：Level Design I: Case Study（关卡设计 I：案例研究）（PDF p.76–81 / 书 p.57–62）

作者：Chris Chung（独立开发者，*Catlateral Damage* 作者）

### 1. 本章具体在讲什么

本章是 Part II 的第一个具体案例研究，由独立开发者 Chris Chung 完整复盘休闲物理第一人称“捣蛋猫”游戏 ***Catlateral Damage*** 的程序化关卡生成系统。玩家扮演被关在屋里的家猫，在住宅、超市、博物馆、疯狂科学家实验室等室内场景中，用爪子把尽可能多的物理物件拍落到地上。游戏包含限时带主/次目标的 **Objective Mode（目标模式）**，以及可用数值种子（seed）重放同一关卡、无时限无目标的 **Litterbox Mode（猫砂盆模式）**。

作者坦诚自己最初打算全手工做关卡，几个月后发现作为单人开发者，程序化生成长期更省时间、布局组合远超手工上限、重玩性更高；尽管这是他第一次写程序化关卡系统且编程资历尚浅，但这套朴素、务实的方案取得了令人满意的成果。

全文按“概览 → 规则设计 → 具体实现 → 总结反思”四节展开：
1. **Overview（概览，PDF p.77 / 书 p.58）**：明确目标关卡的定位（带卡通化简化的现实室内单层空间）与“建筑 → 房间 → 家具 → 物理物件”四级心智模型，概括三步生成管线加一步目标派生。
2. **The Rules（规则设计，PDF p.78–79 / 书 p.59–60）**：围绕核心玩法（猫咪跳跃移动 + 拍落物件）逐层阐述设计约束——建筑层的主动裁剪、房间层的美学与合理性规则、家具层的玩法可达性规则、物理物件层的归属与朝向规则、以及目标层的必可达成规则。
3. **How It Works（工作原理，PDF p.79–80 / 书 p.60–61）**：拆解数据文件组织、**方形树图（Squarified Treemaps）**切分房间、家具资产的四组件结构、**矩形装箱（Rectangle Packing）**在家具表面摆件，以及基于实测耗时（1.4 秒/个）反推关卡目标与时限的算法。
4. **Conclusion（结论，PDF p.81 / 书 p.62）**：评估系统效果（兼顾规则生成与手工组合预制件的灵活性），剖析“玩家看不出是程序生成”的双刃剑效应，并坦承窄浴室卡位等遗留瑕疵与未实现功能。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **小团队/单人开发者转向程序化生成的务实动机：长期省工 + 组合多样性** `[PDF p.76 / 书 p.57]`
   - 阐释：不必等成为算法大师才用程序化生成；哪怕是一套基础系统，只要契合游戏核心循环，就能以较低成本大幅扩展重玩性。

2. **规则必须围绕核心玩法机制（Core Mechanics）设计，并尽早主动施加范围约束** `[PDF p.78 / 书 p.59]`
   - 原话：*"The rules of the procedural level generation system were designed around the core mechanics of the game... A couple of limitations were decided on early on: levels will only be interior spaces (buildings), and each one will be a single floor."*
   - 阐释：只做室内避免室外边界定义与物件密度难题；只做单层省去多层结构与楼梯生成的复杂度；只做功能房间（跳过玄关、走廊、壁橱）省去苛刻的小空间衔接约束。主动砍范围是系统落地的关键。

3. **分层各司其职：建筑/房间规则服务于“可信度与美学”，家具规则优先服务于“玩法与可达性”** `[PDF p.78–79 / 书 p.59–60]`
   - 原话：*"While the building and room rules exist mostly for aesthetic reasons, furniture rules exist primarily for gameplay reasons."*
   - 阐释：房间大小比例、私密房间单门/公共房间多门、房间专属家具表让玩家一眼认出房间用途（可信度）；家具不挡门、不挡其他家具、留足可见地面供物件掉落、且建模高度匹配猫咪跳跃高度，则直接保障游戏能玩、好玩。

4. **美术生产规范是程序化规则的延伸** `[PDF p.79 / 书 p.60]`
   - 阐释：光靠代码摆家具不够，制作 3D 家具模型时就必须遵守自定的高度规范（self-imposed guidelines），使家具天然构成可供猫咪逐级跳跃的平台（tiered heights）。

5. **目标与时限必须由“实际已生成的内容”事后派生，以保证 100% 可达成** `[PDF p.77, 79–80 / 书 p.58, 60–61]`
   - 原话：*"Once the level generation is complete, the level's objective and time limit is generated based on the makeup of physics objects that were placed."* `[PDF p.77 / 书 p.58]`
   - 阐释：不事先硬定目标，而是等物件全部摆好、盘点进字典后，按真实总数百分比确定主目标、次目标与奖励物件，杜绝“任务要拍 15 本蓝书但场上根本没刷够”的死局。

6. **好的规则系统应容许“手工组合内容”嵌入其中** `[PDF p.81 / 书 p.62]`
   - 阐释：纯随机散摆有时不如局部手工编排自然；把强关联物件打包成整体（如餐桌+椅子、一整排书）交由程序化规则放置，可兼得手工美感与程序化变化。

7. **“隐形程序化生成（玩家没发现是随机的）”是把双刃剑** `[PDF p.81 / 书 p.62]`
   - 原话：*"Feedback from players indicates that most people don't notice that the levels are procedurally generated. This could be both good and bad, because although the system creates levels that are good enough for the player to assume they are handmade, they may also assume there is a lack of content..."*
   - 阐释：正面说明质量高、够自然；负面是玩家可能误以为游戏只有 9 张固定地图（内容太少），而非 9 种可无限变化的程序化关卡类型。

8. **够用就好（Pragmatic Imperfection）：容忍极罕见的边角瑕疵，匹配游戏体量与基调** `[PDF p.81 / 书 p.62]`
   - 原话：*"The system also isn't perfect... Even so, this system works great for a silly and casual game like Catlateral Damage!"*
   - 阐释：即便偶发窄小浴室里洗衣机/烘干机/洗手池挡住马桶，或缺少常闭前门与多楼层，只要不破坏核心乐趣，对一款轻松搞笑的休闲游戏而言就是成功的工程取舍。

---

### 3. 书里给的具体做法、步骤与案例

以 ***Catlateral Damage*** 为完整单一工程案例，配套两张插图：**Figure 6.1**（PDF p.77 / 书 p.58，第一关标准卧室游戏实景截图）与 **Figure 6.2**（PDF p.80 / 书 p.61，关卡俯视平面图）。

1. **端到端生成流水线（5 步）** `[PDF p.77, 79–80 / 书 p.58, 60–61]`
   - **步骤 1（切分房间）**：读取关卡类型数据文件（规定总面积、包含的房间列表、墙/地/天花板贴图等），先生成 2D 平面图再建 3D 空间。使用 **方形树图算法（Squarified Treemaps）** 把大矩形切分为尽量接近正方形的小矩形房间，并按各房间预设面积权重分配大小（客厅/厨房/餐厅大，浴室小），再在相邻房间间开敞开门洞，满足门数限制（私密房间如卧室、浴室仅限 1 扇门；公共房间如客厅、厨房可开多扇门）。
   - **步骤 2（摆放家具）**：读取每个房间对应的数据文件（允许的家具列表、每种家具最大数量、选中概率、是否靠墙摆放、是否作为玩家出生点）。按规则把家具靠墙或置于室中，既不阻挡门洞与其他家具，又保留充足空白地板。
   - **步骤 3（表面摆件）**：读取家具表面对象上挂载的脚本（允许的物理物件列表、出现概率、旋转规则：固定与家具同向如电视背墙朝外，或随机旋转增加视觉变化），用 **矩形装箱算法（Rectangle Packing）** 把物理物件的矩形边界装入各表面矩形区域（如书架的每一层隔板）。
   - **步骤 4（盘点并派生目标与时限）**：遍历所有已放置的物理物件，汇总计入一个**字典（dictionary）**；按场上物件总数的固定百分比计算主目标、次目标（只从当前关卡**实际存在**的物件类型中抽取）与高分奖励物件。时限由实测经验公式计算：经玩家测试，平均推倒 **1 个物件需 1.4 秒**，因此主目标为 150 个物件时，时限 = `150 × 1.4 = 210 秒`（3 分 30 秒）。
   - **步骤 5（生成玩家与种子复现）**：将玩家放置在允许出生的房间中；玩家可保存本次关卡的唯一数值 **seed**，在 Litterbox Mode 中精确复现该关卡。

2. **数据与资产的四层结构设计** `[PDF p.79–80 / 书 p.60–61]`
   - **关卡数据文件（Level Data File）**：每类关卡一份（面积、房间清单、材质贴图等）。
   - **房间数据文件（Room Data File）**：每个房间一份（允许家具清单、单类上限、抽取概率、靠墙标志、出生点标志）。
   - **家具预制件四组件（Furniture Object）**：① 3D 模型（遵守跳跃可达高度规范）；② 物理碰撞体（physics colliders）；③ 不可见的矩形边界盒（invisible rectangular bounding box，用于防重叠、保持家具间距）；④ 多个矩形表面对象（rectangular surface area objects，标定可放小物件的台面/隔板）。
   - **手工组合变体**：支持将“餐桌+椅子”或“一排书”打包为整体预制件接入同一套放置规则 `[PDF p.81 / 书 p.62]`。

3. **作者提及的反例/遗留缺陷与折中** `[PDF p.78, 81 / 书 p.59, 62]`
   - **主动排除项**：室外空间、多层与楼梯、玄关/走廊/壁橱、常闭前门。
   - **已知边角 Bug**：在狭长的小浴室中，洗衣机、烘干机和洗手池偶尔会挡住马桶。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **围绕核心玩法主动做减法、画清阶段约束**：Chris Chung 果断砍掉室外、多层、楼梯、走廊等“看似真实却拖垮交付”的细节，换来单层核心循环的高质量闭环。这直指《无限原野》当前最大病灶——先期铺开 35 卷设计与 64 个规则模块，却导致 `world/actions/core.json` 一度只剩 2 个动作、出现大量 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩。后续推进必须坚持“按当前可玩切片删减/收敛需求，先让核心循环跑通再扩层”。**（产品拍板：文字 RPG 中建筑内部是否需要细分到房间/陈设层，还是长期维持在 `world/geo/building-classes.json` 的设施级 `fac_*` 抽象，需产品拍板。）**
2. **“先生成、再盘点、后派生”的闭环可行性保障**：*Catlateral Damage* 先摆完物件记入字典，再按实测速率与真实存量派生目标，彻底消灭不可能完成的关卡。对照《无限原野》在 `feat/s2-n1` 上曾发生的“754 人第 6 天全城渴死（因 60+ 种食饮缺 `material`）”，开局物资配给（`server-plugin/rules/economy/endow.mjs`、`gen/materialize.mjs`）、日常消耗（`body/body.mjs`）以及未来程序化生成的委托/事件目标，都不应拍脑袋硬填数字，而应基于**世界内已物化的真实库存、产出能力与实测消耗速率**来校准或动态派生，从源头杜绝死局。
3. **“分层数据表 + 组合预制包”混合生成范式**：从“关卡 → 房间 → 家具 → 物件”的四级数据表，以及“餐桌+椅子”整组放置的思路，可直接映射到《无限原野》从首片（白石镇+5 村）向九省 31 郡扩展的聚落生成：`聚落类型 → 设施类型（fac_school/fac_workshop/fac_office 等，见 world/geo/building-classes.json） → 户籍/岗位/起始库存包（类似 world/people/households.json）`。既保持纯数据驱动，又允许把强耦合的行业生态（如“铁匠铺+铁匠户+炉具与生铁库存”）作为数据组合包整体物化，避免随机散拼出荒诞搭配。
4. **注意“玩家感受不到程序化差异”的风险**：若未来程序化生成的其他郡县在玩家看来只是白石镇换了个地名，同样会触发 Ch.6 结尾指出的“内容单薄错觉”；需要让地理（`heightfield.mjs` / `weather.mjs`）、物产、价格（`price.mjs`）与居民关切（`currentConcern`）产生玩法上可感知的差异。

#### 可复用
1. **确定性 Seed 精确复现与沙盒排查模式**：*Catlateral Damage* 通过保存数值 seed 让玩家在无目标模式复玩同一关卡；《无限原野》已具备 `server-plugin/kernel/det-math.mjs` 与 `save.mjs` 的逐字节确定性重放（`saveDigest`），可直接复用这套内核机制做“同 seed 真实游玩复现与回归调试”，快速定位如“第 6 天渴死”类的长程演化问题，而无需再叠复杂的静态验收脚手架。
2. **以真实实测数据校准参数（而非反算假绿断言）**：Ch.6 通过实测玩家“1.4 秒/物件”定出合理时限；《无限原野》也应坚持以真实游玩和 `tests/e2e/vertical-slice-smoke.test.mjs` 的实测结果去修正 `world/` 里的消耗、产出、耗时与价格参数，彻底杜绝过去“近 35 次合并 17 次改旧测试、甚至按 bug 误差反算断言”的假绿做法。
3. **分层配置 + 通用采样/装配原语的分工**：把各层级允许清单、上限、概率与标志全部放在 `world/` JSON 中，由 `server-plugin/rules/gen/sample.mjs`、`materialize.mjs` 等通用原语统一执行，完全契合仓库现有分层架构。

#### 不适用/需警惕及理由
1. **不适用 2D/3D 室内几何布局算法（Squarified Treemaps、Rectangle Packing、边界盒碰撞与跳跃高度模型）**：《无限原野》是纯文字 RPG，空间层（`server-plugin/rules/place/zone.mjs`、`grid-geom.mjs`、`region-bake.mjs`）服务的是区域连通、行旅耗时（`travel/`）、天气与经济腹地，而非第一人称 3D 室内物理碰撞与台面摆件。切忌把这类图形/几何算法硬搬进文字 RPG 造成过度设计。
2. **严防误读原文“hard-coded data”而触碰不准硬编码红线**：PDF p.79（书 p.60）作者口语化地把外部关卡/房间数据文件称为 *"several pieces of hard-coded data"*，本质上是**静态编写的数据配置文件**，并非代码里的特例分支。在《无限原野》中必须严守亮圳永久红线：任何设施配置、物品归属、动作规则绝不允许在 `server-plugin/rules/` 中按具体地点名、建筑名或物品名写特例 `if` 分支，必须全部下沉到 `world/` 数据表并由通用规则层处理。
3. **不适用“单局一次性刷物计分”的街机目标模型**：*Catlateral Damage* 是几分钟一局的封闭关卡，物件只为单次推倒服务、局终即毁；《无限原野》是持续运转且严格遵守钱物守恒（双分录账本 `server-plugin/rules/economy/ledger.mjs`）与因果可追溯的持久世界，绝不能为了生成任务而凭空刷出无来源的物品或忽略经济守恒。

---

<!-- unit:u04 pages:82-101 -->

# 《Procedural Generation in Game Design》精读笔记（u04：Ch.7–Ch.8，PDF p.82–101 / 书 p.63–82）

> 单元范围：Chapter 7《Level Design II: Handcrafted Integration》（PDF p.82–91 / 书 p.63–71，其中 PDF p.91 为章末空白页）与 Chapter 8《Level Design III: Architecture and Destruction》（PDF p.92–101 / 书 p.73–82）。

---

## Chapter 7: Level Design II: Handcrafted Integration（PDF p.82–91 / 书 p.63–71）

作者：Jim Shepard（Independent）

### 1. 本章具体在讲什么

本章以作者独立开发的 Roguelike 游戏 *Dungeonmans* 为核心案例，系统讲解**如何把手工设计的空间模块融入程序化关卡生成**，既提升玩家体验的多样性与深度，又引导玩家以最能发挥核心战斗与移动系统长处的方式游玩和探索 `[PDF p.82 / 书 p.63]`。作者指出，借助这一技术，他在 *Dungeonmans* 中做出了墓地（graveyards）、沦陷城堡（fallen castles）、地穴（crypts）、友好城镇（friendly towns）、雄伟高塔（mighty towers）和经典地下城等风貌迥异的冒险区域 `[PDF p.82 / 书 p.63]`。

全章结构清晰，分为五个部分：
1. **Standard Dungeons（标准地下城，PDF p.82–85 / 书 p.63–66）**：介绍如何把不规则形状的手工 ASCII 房间模板与“从已有墙体向外生长”的经典增量算法结合，并在主循环之后通过补门、拓宽通道、增设暗门等后处理打磨战斗手感。
2. **Crypt Generation（地穴生成，PDF p.85–87 / 书 p.66–68）**：给出第二套截然不同的拼接范式——用固定 7×7、带四向（N/E/S/W）出口标签且包含雕像/宝箱等氛围元素的手工区块，通过出口匹配在网格上拼接出紧凑墓道与喘息大厅交替的地穴，并在整体规模不达标时整图重投。
3. **Best Practices（最佳实践，PDF p.87–88 / 书 p.68–69）**：总结开发 *Dungeonmans* 提炼出的三条实战准则——数据极简、数据精简且有明确目的、绝不自己手写关卡编辑器。
4. **Dungeonmans Dungeon Generation Pseudocode（标准地下城生成伪代码，PDF p.88–89 / 书 p.69–70）**：给出完整的标准地下城生成主循环、候选墙计算与防重叠试放伪代码。
5. **Dungeonmans Crypt Generation Pseudocode（地穴生成伪代码，PDF p.89–90 / 书 p.70–71）**：给出地穴加载期分表、出口匹配扩展、边界检查及失败清理重试的完整伪代码。
*(注：PDF p.91 为章末空白页，无正文与印刷页码，用于排版对齐。)*

---

### 2. 核心观点、原则与原话要点（附页码）

1. **手工内容与程序生成结合的双重价值** `[PDF p.82 / 书 p.63]`
   - 原话：*"Bolstering a procedurally generated play environment with handcrafted content can add variety and depth to your players' experience while at the same time guiding them to play and explore in a method that uses the best parts of your game system."*
   - 要点：手工块不只是“更好看”，更是用来**引导玩法**、放大游戏系统核心机制（如 *Dungeonmans* 里基于位置与位移的玩家技能及动态敌人行为）的杠杆。

2. **用矩形存储承载不规则形状（留白参与咬合）** `[PDF p.82, p.84–85 / 书 p.63, p.65–66]`
   - 原话：*"While the blocks of data are x × y bound rectangles, the actual room data may contain an irregular shape. This is important, as the process of placing and layering the rooms is much more interesting with nonrectangular shapes."* `[PDF p.82 / 书 p.63]`
   - 补充说明：*"Even though the data is stored in a rectangular format, building empty space into the data allows us to fit together rooms in a more interesting fashion."* `[PDF p.84–85 / 书 p.65–66]`
   - 要点：数据文件虽是矩形字符矩阵，但在矩阵中主动留出空白区，就能让第二个房间嵌进第一个房间周围的空隙，打破呆板的方块排布。

3. **高频复用区域的手工模板不应写死外墙与动态要素** `[PDF p.83 / 书 p.64]`
   - 要点：标准地下城作为玩家高频往返的“日常主菜（bread-and-butter adventure area）”，房间数据明确**不包含外墙**（由生成器统一补全），也**不包含敌人刷点与宝箱位置**——静态宝箱会让反复探索迅速变得陈腐单调（*"didn't want treasure locations to feel stale"*）。

4. **区分“未使用空间”与“空地板”** `[PDF p.83 / 书 p.64]`
   - 原话：*"define each tile as unused space. This is not the same as an empty floor tile; this is a block of undefined protodungeon, a blank slate ready for expansion."*
   - 要点：场地初始化为未定义的“原型地下城（protodungeon）”，这是墙体候选检测和无重叠扩展的前提。

5. **放不下就放弃，不要动态裁切手工房间** `[PDF p.84 / 书 p.65]`
   - 原话：*"It is possible to dynamically carve up rooms to fit, but there are two drawbacks. The first is that you naturally end up with more simple rectangular areas, and the second is that you lose whatever design value went into building the rooms in the first place."*
   - 警告/红旗：如果为了塞进空位而动态削切手工房间，一方面会退化成单调矩形，另一方面会直接毁掉手工设计该房间的战术意图。

6. **后处理润色解决纯树状拼接的玩法缺陷** `[PDF p.85 / 书 p.66]`
   - 要点：主拼接完成后要主动加工拓扑——
     - 在相邻但无门的两房间隔墙上开新门，制造**环形路线（circular routes）**，显著减少走回头路（*"reducing backtracking"*）；
     - 在长空墙的门旁追加第二、第三扇门形成宽口，**防止玩家轻易把敌人卡在窄口逐个击杀**（*"prevent easy funneling of enemies into narrow areas"*）；
     - 保留**暗门（Secret doors）**作为经典标配。

7. **标准地下城手工模板的本质是“好玩的战斗几何体”，且必须有足够数量** `[PDF p.85 / 书 p.66]`
   - 原话：*"The handcrafted rooms for standard dungeons exist to provide shapes that are fun places to fight in. A mixture of large areas and small, twisting paths and grand hallways, tight clusters of rooms and open arenas with cover. You will want to make lots of them, as the player will see them often, and you want your combinations to have great variety."*

8. **不同区域类型可按需放宽“不放固定元素”的约束，但必须服务于明确氛围与玩法协同** `[PDF p.85, p.87 / 书 p.66, p.68]`
   - 要点：地穴（Crypt）模板与标准地下城相反，特意写入了**宝箱位置与雕像（statues）**以烘托阴森墓穴感；部分 7×7 区块边缘留有多个松散开口，对齐后自然涌现更大房间、端头封口（endcaps）乃至开阔中庭（open atrium） `[PDF p.85 / 书 p.66]`。同时，地穴拓扑的压迫感还与**美术风格、走廊推进型尸潮敌人、大量冰系控场敌人**形成整体协同 `[PDF p.87 / 书 p.68]`。

9. **整体不达标就整张丢弃重试（拒绝采样）** `[PDF p.87, p.90 / 书 p.68, p.71]`
   - 要点：地穴生成结束（无可用开放出口）后做整体验收，若放置房间总数低于目标（`RoomCount < GoalCount`），直接清空重来（`Cleanup(); Return E_DungeonInvalidTryAgain;`）。

10. **最佳实践一：保持数据简单（Keep the data simple）** `[PDF p.87–88 / 书 p.68–69]`
    - 原话：*"Fast iteration was super important for these areas, as was the ability to create a multitude of them quickly. Simple text files managed in a simple text editor, loaded with a simple process... Use the simplest possible data format for your project."*
    - 要点：简单格式换来的是高速迭代与大批量产的能力。

11. **最佳实践二：保持数据精简且有目的性（Keep the data lean and purposeful）** `[PDF p.88 / 书 p.69]`
    - 原话：*"Don't feel obliged to fill out every detail of your handcrafted areas, especially if they are being used as randomized pieces of area generation. Rely on your procedural systems to populate them with creatures, treasures, and traps. Too many specifics in your encounters will allow players to recognize every threat in an area upon entry, which is probably not desirable. If you do place specifics, make sure you're doing it for the right reasons."*
    - 警告/红旗：手工块里写死过多细节，会导致玩家一进门就背板认出所有威胁，破坏程序化探索的新鲜感。

12. **最佳实践三：不要自己写编辑器（Don't write an editor）** `[PDF p.88 / 书 p.69]`
    - 原话：*"Stopping your development flow to build a new editor by hand is the surest way to get lost in the weeds. Text files are easy to manipulate, and you can do so in Notepad, which may be nature's perfect fruit. If your game requires more complexity, first double-check that it actually does, and if so, look into one of the many already existing tools for data manipulation that are quick, clean, and well tested. Don't pour time and energy into a complicated system that will cause more frustration than it is worth."*
    - 警告/红旗：中断游戏本体开发去自研工具/编辑器，是掉进泥潭的最快路径；哪怕确实需要更复杂工具，也先质疑需求真实性，再优先用现成成熟工具。

*(原文勘误记录：PDF p.86 / 书 p.67 Step 2 原文印作 `available exists in the south`，明显为 `exits` 拼写笔误；PDF p.89 伪代码处 `room` 因排版换行断作 `r` / `oom`。)*

---

### 3. 书里给的具体做法、步骤与案例

#### 做法 A：标准地下城（Standard Dungeons）生成流程与伪代码 `[PDF p.82–85, p.88–89 / 书 p.63–66, p.69–70]`
- **数据表示**：纯 ASCII 文本文件，字符 1:1 映射瓦片（Figure 7.1 `[PDF p.83 / 书 p.64]`）；不写外墙、不写怪物与宝箱。
- **初始化**：设定场地宽高，全图置为 `unused space`，放置一个起始房间（含上行楼梯，含墙与地板）。
- **迭代主循环**（`GoalCount = 20`，`NumberTries < 1000` 防止死循环）：
  1. **收集候选墙（`RecalculateCandidates`）**：找出所有同时满足①同轴有两个相邻墙瓦片、②至少一侧接触 `unused space` 的墙瓦片，放进随机抽取袋（*"jellybean bag"*） `[PDF p.83, p.89 / 书 p.64, p.70]`。
  2. **抽取与决策**：随机取一个候选点 `c`，决定放房间还是走廊；若放房间，从手工列表拷贝一个随机房间模板 `room`，按任意对齐方式贴着 `c` 试放（`TryPlaceRoomAdjacentToCandidateInOpenSpace`），检查是否与已有房间重叠 `[PDF p.83–84, p.89 / 书 p.64–65, p.70]`。
  3. **成功分支（Step 3a）**：放得下则在 `c` 处开一扇门，实际写入房间，`RoomCount++`，并依新形状重算候选点 `[PDF p.84, p.89 / 书 p.65, p.70]`。
  4. **失败分支（Step 3b）**：放不下则放弃（非 GC 语言注意手动释放临时对象），直接回到 Step 1 `[PDF p.84, p.89 / 书 p.65, p.70]`。
  5. **自动包墙（Step 4）**：把所有紧邻地板瓦片的 `unused space` 转换为墙（Figure 7.2 `[PDF p.84 / 书 p.65]` 展示了 Step 1–4 的完整演进）。
- **后处理润色**：补环形门防回头路 → 在长墙门旁扩宽为双/三门防卡位 → 加暗门、布陷阱与秘密 → 最后由程序系统填怪物与宝箱 `[PDF p.85, p.89 / 书 p.66, p.70]`。
- **成品效果**：Figure 7.3 `[PDF p.86 / 书 p.67]` 展示了 *Dungeonmans* 生成的标准地下城实机地图截图。

#### 做法 B：地穴（Crypt）固定块出口匹配生成流程与伪代码 `[PDF p.85–87, p.89–90 / 书 p.66–68, p.70–71]`
- **数据表示**：每个房间为固定 7×7 ASCII 块，标注 N/E/S/W 出口，额外包含雕像与宝箱点（Figure 7.4 `[PDF p.86 / 书 p.67]`）。部分边缘含多个松散开口，拼合可形成大房间、端头或中庭。
- **加载期预处理**：按 N、E、S、W 四个出口方向将房间分入 4 个列表（一个房间可同时存在于多个列表中） `[PDF p.85, p.89 / 书 p.66, p.70]`。
- **生成步骤**（`GoalCount = 40`，`NumberTries < 1000 && HasExits`）：
  1. **Step 1**：放置一个至少带两个出口的起始房间 `[PDF p.85, p.89 / 书 p.66, p.70]`。
  2. **Step 2**：从已放置房间中选一个还有未匹配出口的房间 `sourceRoom`（若无则 `HasExits = false` 退出循环）；记录其开放出口方向（如北），从相反方向（南）的房间列表抽一个匹配房间 `nextRoom` 并求坐标 `location` `[PDF p.86, p.90 / 书 p.67, p.71]`。
  3. **Step 3**：用 `CheckBounds(nextRoom)` 检查是否越界（及是否违反其他约束），通过则严丝合缝贴合放置，`RoomCount++`，更新开放出口列表并返回 Step 2 `[PDF p.86, p.90 / 书 p.67, p.71]`。
  4. **Step 4（整体校验与调味）**：无开放出口后检查 `RoomCount < GoalCount`，若房间太少则 `Cleanup()` 并返回 `E_DungeonInvalidTryAgain` 整图重投；合格后按需加料（`//Salt dungeon to taste`） `[PDF p.87, p.90 / 书 p.68, p.71]`。
- **成品效果**：Figures 7.5 和 7.6 `[PDF p.87–88 / 书 p.68–69]` 展示了 *Dungeonmans* 中集成地穴的完整生成地图与英雄在地穴战斗的实机截图。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **手工骨架与程序填充的边界（`Keep the data lean and purposeful`）**：
   - 《无限原野》正从首片“白石镇 + 5 村（含河湾村 `loc_hw` 19 栋手写建筑）”迈向九省 31 郡百万级人口。当前 `world/geo/start-buildings.json` 仍存在大量 `areaM2: null, storeys: null, wallThicknessM: null, rooms: null`，而 `world/geo/building-classes.json` 已手工逐行核对近 2000 行。
   - 借鉴 Shepard 的原则：手工数据只应记录有明确叙事或地标理由的骨架特征（如“青灯酒馆”“门槛刻历次水位”），绝不要企图把每栋屋里的每间房、每件家具、每个 NPC 站位全靠人工手填；应把常规房间、物资配置与居民落位交回 `server-plugin/rules/gen/materialize.mjs`、`residents.mjs` 和 `economy/endow.mjs` 等程序规则层统一推导，否则不仅生产力崩溃，还会让世界显得静态僵化。
2. **反自研工具链（`Don't write an editor`）直击治理膨胀痛点**：
   - 《无限原野》游戏本体约 1.4 万行，治理与验收工具（`tools/accept/` 等）却一度高达 6.2 万行，近 200 笔提交中 67% 未碰游戏代码或世界数据。Shepard “别停下游戏开发去造复杂编辑器、用最简单文本/现成工具快速迭代”的教训与当前 `SLIM-1B` 瘦身方向完全一致，也佐证了亮圳“**只许删和修，不新增门禁或审查层**”的必要性。
3. **拓扑后置润色（环路、多出口、暗道）提升文字探索体验**：
   - 在 `world/geo/routes.json`、`locations.json` 及 `server-plugin/rules/travel/` 所支撑的聚落/秘境路网生成中，加入“避免单链死胡同、补足环路减少回头路、为关键院落/城关留侧门或隐蔽通路”的后处理思路，能直接增强玩家在文字 RPG 里探索与行动的自由度（而非一条线走到黑）。

#### 可复用
1. **声明式轻量模板 + 加载期多维索引模式**：
   - 复用“加载期按接口方向/特征预分桶”的做法，在 `server-plugin/rules/load/registry.mjs` 加载 `world/geo/` 数据时，可按设施类型（`intendedType`）、建筑形制（`form`）或连接接口属性建索引，支撑 `server-plugin/rules/gen/` 的快速筛选与拼接，且完全数据驱动、不触碰硬编码红线。
2. **有界重试循环 + 整图失败重抛（确定性版本）**：
   - 伪代码中的 `NumberTries < MAX` 防死循环上限与生成后阈值检验（不达标则清理重投），可直接复用于 `server-plugin/rules/gen/` 的局部地点/秘境/院落拓扑生成，配合 `server-plugin/kernel/det-math.mjs` 保证确定性重放（`saveDigest` 逐字节一致），避免写一堆脆弱的局部强修特例。

#### 不适用 / 需警惕及理由
1. **2D 网格瓦片（ASCII Tile）不适合作为《无限原野》主空间模型**：
   - 《无限原野》是百万级人口规模的文字 RPG，现有地理底盘基于 `heightfield.mjs`、`grid-geom.mjs`、`region-bake.mjs`、`locations.json` 父子层级与路线图，并非 Roguelike 逐格战棋。照搬逐格瓦片拼接会与现有地理系统冲突。未来是否仅为“局部洞府/秘境/宅院内部”引入微格网探索，还是全程维持房间节点图，属于**「产品拍板」**。
2. **严禁效仿书中为不同区域各写一套特例生成器（遵守不准硬编码红线）**：
   - 书中为标准地下城和地穴分别写了独立算法函数。在《无限原野》中，绝对不能为“酒馆”“古墓”“矿洞”“武馆”各自写一套独立生成代码或特例分支，而应将“自由贴边扩展 vs. 固定接口匹配”“是否保环路”“最小规模阈值”抽成规则原语的参数配置放进 `world/`。
3. **警惕把运行时“整图校验重投”异化为新的静态审查门禁**：
   - 伪代码中的 `RoomCount < GoalCount` 只是生成器内部的轻量运行期断言；切忌借此在 `tools/accept/` 里新增地图/建筑质量扫描器或门禁层（严格遵守“**只许删和修，不新增门禁或审查层**”）。

---

## Chapter 8: Level Design III: Architecture and Destruction（PDF p.92–101 / 书 p.73–82）

作者：Evan Hahn（Snowed In Studios）

### 1. 本章具体在讲什么

本章以 2D 浮空岛柴油朋克动作建造方块 RPG *Windforge* 为案例，展示如何在**几乎一切皆可破坏、玩家可自由建造建筑与飞行飞艇的开放世界**里，用一套模块化的分治管线程序化生成可探索的建筑（神庙、地下城、矿井、废弃建筑及小镇） `[PDF p.92–93, p.101 / 书 p.73–74, p.82]`。

作者先交代了 *Windforge* 的世界构成：世界几乎全由方块组成，使几何体具备实体厚度（substance），破坏时能露出有意义的内部空间，且拆下来的方块本身就是建造与合成材料；整个世界按自顶向下顺序分为五层程序化生成（区域定义与地标 → 可游玩世界区域 → 建筑 → 物件 → 敌人刷新），本章聚焦第三层“建筑” `[PDF p.92–93 / 书 p.73–74]`。

随后全章围绕**七步建筑生成管线（Architecture Generation）**逐层拆解：
1. **Step 1: Calculate the Bounding Box（计算包围框，PDF p.94 / 书 p.75）**：选定依附的浮空岛并按建筑类型约束尺寸、宽高比与重叠度。
2. **Step 2: Split the Box into Regions（切分区域，PDF p.94–96 / 书 p.75–77）**：递归轴对齐二分（BSP），分析随机轴/短轴/长轴三种切分策略及加权混合+提前终止方案，并同步维护邻接信息。
3. **Step 3: Skim Perimeter Regions（削减外围区域，PDF p.95–97 / 书 p.76–78）**：通过三种不同的区域剔除策略打破矩形呆板感，分别产出嵌入式地下城、地上阶梯建筑和矿井/迷宫形态。
4. **Step 4: Place Connections（放置连接，PDF p.97–99 / 书 p.78–80）**：基于区域邻接图做可偏置的随机遍历，分配门/开口类型，既确保不破墙可达全部房间，又自动清理 Step 3 产生的孤立悬空区。
5. **Step 5: Assign Region Types（分配区域类型，PDF p.99 / 书 p.80）**：按重要性顺序将入口、枢纽、Boss 房、宝库、储藏室、陷阱房等角色分配到拓扑节点。
6. **Step 6: Make Adjustments（进行调整，PDF p.100 / 书 p.81）**：依据已分配的房间语义反向修正连接类型（如 Boss 房之间打通、陷阱房配活板门、宝库配宝库门）。
7. **Step 7: Generate the Regions（生成区域内容，PDF p.100–101 / 书 p.81–82）**：落地为真实墙体、门与内部装饰/平台/物件；通过把每个区域进一步递归细分为“子区域（subregions）”，一举解决背景对齐、排版规整与物件防重叠问题。

最后在 **Discussion（PDF p.101 / 书 p.82）** 中，作者从宏观设计视角反思了自由度如何决定生成器的投入优先级、同一管线如何通过替换局部步骤演化出多种地标，以及“大多数建筑按需即时生成 + 关键城镇先程序生成再人工精修”的务实生产策略。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **方块化赋予世界“实体厚度”，让破坏与建造统一** `[PDF p.92 / 书 p.73]`
   - 原话：*"The world is almost entirely composed of blocks. These give substance to the world geometry, so that meaningful interiors can be revealed to the player as it is destroyed. These blocks can also be used as materials by players to build and craft things."*
   - 要点：可破坏环境不能只是空壳贴图，内部要有真实结构与可回收材料。

2. **大规模可破坏开放世界必须借助程序化生成** `[PDF p.92 / 书 p.73]`
   - 原话：*"It wouldn't be practical to make a game like this without a [at] least some amount of procedural content creation to make the world. It would be too time-consuming and tedious to get someone to build a world of any notable size by hand."*
   - *(注：PDF p.92 / 书 p.73 原文印刷有轻微错漏 `without a least`，应为 `at least`。)*

3. **自顶向下的五层世界程序化生成栈** `[PDF p.92–93 / 书 p.73–74]`
   - 顺序：Area definition and landmark placement → Playable world areas → Architecture → Object placement → Enemy placement and spawning。高层先定地标与范围，低层再填架构、物件与生物。

4. **分治法驯服建筑复杂度（Divide and Conquer）** `[PDF p.93 / 书 p.74]`
   - 原话：*"We used a divide and conquer approach to generate our architecture. A complete building or dungeon will typically be complex as a whole, but fairly simple when decomposed into small individual sections."*
   - 要点：不仅整体建筑靠分治切成房间（Step 2），单个房间内部也再次用分治切成子区域（Step 7）来管理装饰、平台与物件。

5. **切分轴策略直接决定空间气质；混合策略 + 提前终止兼顾规律与变化** `[PDF p.95 / 书 p.76]`
   - 三种基础策略利弊：
     - *随机轴（random axis）*：多样性最高，但最不可预测，偶出劣质结果；
     - *总切短轴（shorter axis）*：产出细长区域，单用无聊，但混入组合可丰富形态；
     - *总切长轴（longer axis）*：产出大小相近、偏方形的区域。
   - 结论：采用加权随机混合 + 一定概率提前终止切分（产生比常规更大的房间），才能兼得可控性与丰富度。

6. **即便在全可破坏世界里，也要保证“无需破墙即可正常到达每一处”** `[PDF p.97 / 书 p.78]`
   - 原话：*"This graph provided a straightforward way to ensure that players would be able to visit every region we generated without needing to break through walls."*
   - 要点：玩家的破坏自由是额外手段，而不是用来替生成器兜底擦屁股的借口；常规可达性由区域连通图遍历严格保证，同时遍历顺手清理掉外围削减造成的孤立悬空区 `[PDF p.97–98 / 书 p.78–79]`。

7. **先建拓扑连通、再按重要性分配功能、最后按语义修正连接（关注点分离）** `[PDF p.97–100 / 书 p.78–81]`
   - 要点：Step 4 只管连通与主导行进轴向；Step 5 按重要性顺序赋予空间叙事/玩法角色（远端放 Boss 宝库、Boss 房挡在宝库前等）；Step 6 专门做跨节点语义对齐（让门的类型服从它所连接的房间类型），避免每一步逻辑缠在一起。

8. **用子区域划分（Subregions）在生成阶段天然杜绝物件重叠** `[PDF p.100–101 / 书 p.81–82]`
   - 原话：*"Finally, as long as the selected objects were small enough to fit the dimensions of a subregion, we were able to guarantee that our objects would not be overlapping each other."*
   - 要点：先划分不相交的子空间槽位再填装适尺寸物件，比“随机撒点再碰撞检测/回退”更规整，且天然保证背景装饰与前景平台/物件对齐。

9. **核心玩法自由度决定生成器的工程投入优先级** `[PDF p.101 / 书 p.82]`
   - 原话：*"Many aspects of the game design guided the development priority of these techniques... With this in mind, we put less emphasis on puzzle generation and platform placement than would likely be required in other games. Instead, our priority was to provide interesting places to explore with enough variety for a large open world."*
   - 要点：因为 *Windforge* 玩家自带破坏、建造、抓钩和飞艇，死磕精密平台跳跃和解谜生成投入产出比极低；生成器应当服务于游戏真正的核心乐趣。

10. **同一管线通过切换局部策略产出多种地标形态** `[PDF p.101 / 书 p.82]`
    - 原话：*"We were also able to generate a variety of structure types just by changing the approaches used for certain steps. For example, changing how regions were removed in Step 3 allowed us to generate results suitable for dungeons, mines, small towns, and more."*

11. **按需即时生成 + 关键地点“先程序生成再人工精修”的高性价比工作流** `[PDF p.101 / 书 p.82]`
    - 原话：*"Most of the architecture was generated on the fly each time a new area was visited. However, there were a few areas where it was more cost-effective to manually change the result. We did this with the major towns of the world and a few areas that required complicated quest-specific setup. These areas were created by using the usual generation techniques, and modifying them as needed."*
    - 要点：不必在“全手工”与“全自动”之间二选一；大世界常规建筑运行时按需生成，主城与复杂任务区先拿同一套生成器跑出毛坯再人工精修，成本最低且风格统一。

---

### 3. 书里给的具体做法、步骤与案例

本章以 *Windforge*（Figure 8.1 `[PDF p.93 / 书 p.74]`）的建筑生成器为唯一贯穿案例，完整给出了七步流水线的具体做法与配图演进：

1. **Step 1：计算包围框** `[PDF p.94 / 书 p.75]`
   - 选取一座目标浮空岛（重要地标优先选该区最大的岛）；
   - 按目标建筑类型设定的参数（尺寸范围、宽高比、相对位置与岛屿重叠率）生成随机包围框（Figure 8.2 `[PDF p.94 / 书 p.75]`）。
2. **Step 2：递归二分切分区域** `[PDF p.94–96 / 书 p.75–77]`
   - 递归执行轴对齐二分（Figure 8.3 展示深度 0/1/2 与最终切分结果 `[PDF p.95 / 书 p.76]`）；
   - 使用“加权随机选轴 + 提前终止概率”的混合方案，产出兼有大室与规整小室的多样切分（Figure 8.4 `[PDF p.96 / 书 p.77]`）；
   - 每次切分同步更新并保存区域间的共享边连接关系。
3. **Step 3：按建筑类型削减外围区域** `[PDF p.95–97 / 书 p.76–78]`
   - **地下城（嵌入岛内）**：沿包围框外围随机删除一定比例区域（Figure 8.5 `[PDF p.96 / 书 p.77]`）；
   - **地面建筑（building-like）**：从顶部逐层迭代移除区域，形成错落建筑轮廓（Figure 8.6 `[PDF p.96 / 书 p.77]`）；
   - **矿井/迷宫**：沿区域邻接图做“尽量避开已访问相邻区域”的遍历，再删去所有未访问区域（Figure 8.7 `[PDF p.97 / 书 p.78]`）。
4. **Step 4：建图、偏置遍历与清理孤岛** `[PDF p.97–99 / 书 p.78–80]`
   - 由 Step 2 维护的共享边构造节点-边图（Figure 8.8 空间叠加视图 `[PDF p.97 / 书 p.78]`；Figure 8.9 抽象拓扑图 `[PDF p.98 / 书 p.79]`），每条边附带其边界区域坐标用于后续开门；
   - 在图上执行可配置方向权重的随机遍历（例如调高水平边权重，引导玩家以横向探索为主，Figure 8.10 `[PDF p.98 / 书 p.79]`），在遍历到的边上随机赋予连接类型：`Regular door`、`Small opening`、`Empty connection`、`Trap door`、`Boss door`、`Treasure door`；
   - 删除所有未被遍历触及的孤立区域（自动修复 Step 3 产生的悬空碎块）。
5. **Step 5：按重要性顺序分配区域类型** `[PDF p.99 / 书 p.80]`
   - 区域类型包括：`Entrance room`、`Hub region`、`Boss room`、`Treasure room`、`Boss treasure room`、`Storage room`、`Trap region`（Figure 8.11 `[PDF p.99 / 书 p.80]`）。
   - 典型放置规则：
     - Boss 宝库 → 远离入口的末端叶节点（terminal region）；
     - Boss 房 → 紧邻 Boss 宝库，使玩家必须穿过 Boss 房才能拿宝藏；
     - 陷阱房 → 带天花板连接的末端区域；
     - 普通宝库与储藏室 → 其余末端区域。
6. **Step 6：遍历图进行连接语义微调** `[PDF p.100 / 书 p.81]`
   - 将相邻两个 Boss 房之间的连接改为 `Empty connection`（打通形成大空间）；
   - 将通往陷阱区的连接改为 `Trap door`；
   - 将通往宝库区的连接改为 `Treasure door`。
7. **Step 7：双层分治落地几何与物件** `[PDF p.100–101 / 书 p.81–82]`
   - 职责 1：按图与边边界生成区域间墙体及各类门/开口；
   - 职责 2：把每个区域进一步递归细分为多种**子区域（subregions）**（Figure 8.12 左右对比展示实机效果与子区域边框 `[PDF p.101 / 书 p.82]`）——有的子区域继续拆分，有的负责生成楼梯/背景花纹等自定义图案，并依子区域边界放置与之风格匹配的平台和物件，同时凭尺寸包含关系保证零重叠。
8. **混合部署实践（Discussion 案例）** `[PDF p.101 / 书 p.82]`
   - 常规探索区在玩家首次进入时实时生成；主城与复杂任务区先调用同一套程序生成器产出基础结构，再由设计师手动修改局部细节。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **以同一套可参数化管线替代“一类建筑一套代码”（高度契合不准硬编码红线）**：
   - *Windforge* 仅靠替换 Step 3 的削减方式与 Step 4 的轴向偏置，就用同一套 7 步原语生出了地下城、地面建筑、矿井与小镇。
   - 在《无限原野》中，`world/geo/building-classes.json` 和 `start-buildings.json` 涵盖 `fac_inn`、`fac_mill`、`fac_office`、`fac_workshop`、`fac_clinic`、`fac_school`、`fac_house` 等十余类设施以及 `bldform_river_house` 等形制。借鉴这一架构思路，建筑与聚落内部拓扑的差异应完全通过**数据驱动的规则原语参数**（放 `world/geo/` 与 `world/rules/`）来表达，绝不为某种建筑单独写特例生成逻辑。
2. **“常规区域按需生成 + 核心聚落先生成再手改覆写”的生产流**：
   - 《无限原野》既要打磨好“白石镇 + 5 村（含河湾村 19 栋起始建筑）”的首片可玩体验，又要能无缝扩展到九省 31 郡百万级人口。
   - 借鉴 Evan Hahn 的高性价比策略：先用通用规则把建筑的基本维度（面积、层数、房间角色、连通关系、设施容量）算出来，直接填补 `world/geo/start-buildings.json` 里清一色的 `null` 缺口；而河湾村/白石镇的特殊叙事细节（如青灯酒馆的历次水位刻痕、量廊武馆的公开教学前廊）仅作为一层极薄的手工覆写数据叠加在通用生成结果之上。具体哪些核心聚落/建筑保留手工覆写层、覆写到什么粒度，需**「产品拍板」**。
3. **用“文字 RPG 核心自由度”倒推生成优先级，反对盲目堆砌横向大系统**：
   - *Windforge* 因玩家自由破坏与飞艇特性，主动放弃重投入解谜与平台跳跃生成；《无限原野》作为“世界上最自由的文字 RPG”，当前最大痛点是 35 卷设计与 64 个规则模块先行、但可玩动作切片极少（`world/actions/core.json` 一度仅 2 个动作）。因此空间/建筑生成应把优先级放在**可交互房间角色、设施功能、产权/准入控制（`social/holdings.mjs`、`social/control.mjs`）和日常生产消费闭环**上，而非过度设计复杂几何细节。
4. **“常规路径可达性优先，破坏/非常规穿越作为规则改写”**：
   - 即使修仙世界允许玩家翻墙、破门、纵火毁屋或穿阵（由 `act/` 与规则引擎结算），世界与建筑生成阶段仍应先保证凡人按常规门廊与道路（`routes.json`）可达所有非封闭空间，把破坏与建造作为对同一张地点/组件图的动态修改。

#### 可复用
1. **Step 4–6 的“图连通 → 按重要性分配房间角色 → 按邻接语义修正门/权限”算法骨架**：
   - 这三步完全不依赖 2D 方块渲染，可直接复用到 `server-plugin/rules/place/region-bake.mjs`、`zone.mjs` 或 `gen/materialize.mjs` 的建筑/聚落内部图生成中：
     - **图连通与孤岛清理**：保证建筑内房间/院落节点无不可达孤岛；
     - **重要性优先分配角色**：如公堂→库房→牢房、酒馆前厅→灶房→客房、武馆公开教学前廊→内堂→兵器库，天然解决 `start-buildings.json` 缺 `rooms` 角色数据的通用生成；
     - **连接语义自动对齐**：公共前廊用开放通路、库房/私宅内室自动落锁或挂上 `social/control.mjs` 准入控制、秘室挂隐蔽发现条件。
2. **按需即时具现化（On-the-fly generation）对接仿真分级**：
   - 借鉴 *Windforge* 首次访问再展开的做法，在九省 31 郡全规模下，非玩家所在区域的建筑内部房间与次级物件不必在 `init` 时全部静态物化，而是依托 `server-plugin/rules/gen/materialize.mjs` + `sim/sim-tiers.mjs` + `kernel/det-math.mjs` 在玩家到达或关键事件发生时按确定性种子按需展开，既保持 `saveDigest` 逐字节一致，也有助于缓解当前推进 754 人耗 10.5s/天的性能瓶颈。
3. **Step 7“子区域容量切分防重叠”的抽象化复用**：
   - 文字 RPG 虽无像素碰撞，但有空间面积、工位、床位、仓容等守恒约束。将一栋建筑按功能子区划出容量配额，能干净保证工坊器械、库存货物与驻留人员不超载冲突，且易于接入 `economy/ledger.mjs` 守恒核算。

#### 不适用 / 需警惕及理由
1. **方块级（Block-by-block）体素结构与 2D 视觉背景/平台生成不适用**：
   - 《无限原野》是纯规则引擎驱动的文字 RPG，引入体素级砖石方块会彻底拖垮 `save.mjs` 存档体积、`saveDigest` 哈希与推演速度。如果未来支持“破坏建筑/拆墙/自建房舍”，应落在**建筑组件、房间节点与结构耐久度层级**（拆毁产生的木石材料经规则原语记入双分录账本 `economy/ledger.mjs`），而非方块体素；建筑破坏与自建的精细粒度（整栋 / 房间 / 墙门构件）属于**「产品拍板」**。
2. **警惕把 Step 5/Step 6 的语义规则硬编码进代码**：
   - 原文示例里把“Boss 房紧邻宝库”“宝库配宝库门”直接作为逻辑规则举例；在《无限原野》中严守**不准硬编码红线**，房间拓扑约束与通道属性规则必须写成声明式配置或 `rx.mjs` 表达式放在 `world/` 数据表中，严禁在规则 `.mjs` 里对单一设施或单一意图写特例分支。
3. **警惕借“建筑生成升级”再造 0 调用孤岛模块或新增审查门禁**：
   - 任何对 `place/` 或 `gen/` 的改造都必须直连真实游玩动作（如进入建筑、在工坊做工、在酒馆吃喝住宿、开锁/破门），优先删改旧桩（如 `E-ACT-WRITER-NOT-READY`），绝不另铺一套与可玩切片脱节的庞大建筑几何引擎，也绝不新增任何静态门禁或审查层。

---

<!-- unit:u05 pages:102-115 -->

## Chapter 9: Cyclic Generation（环路生成，PDF pp.102–115 / 书 pp.83–95）

**作者**：Dr. Joris Dormans（Ludomotion，《Unexplored》创作者）
**版本与页码注记**：本单元对应 PDF p.102–115（书页 p.83–95；其中 **PDF p.115 为章节间空白页**，无正文）。

---

### 1. 本章具体在讲什么

本章由独立游戏工作室 Ludomotion 的 Joris Dormans 撰写，系统阐述了他在实时 Roguelike 游戏《Unexplored》中研发并实践的**“环路生成（Cyclic Generation）”**方法，用于替代传统 Roguelike 普遍采用的“树状分支挖掘”地牢生成范式。全章按“问题提出 → 抽象建模 → 模式库 → 工程落地与锁钥属性分类 → 图转瓦片地图 → 泛化讨论”的清晰脉络展开，包含 6 个主体部分及 1 个核心专题栏（Aside）：

1. **引言：传统挖掘法的缺陷与《Unexplored》的约束（PDF p.102–103 / 书 p.83–84）**
   - 指出传统 Roguelike 最常用的“从起点向外挖掘（drilling out）”方法虽能保证连通性，但本质上产出的是**分支树（branching tree）**，导致大量死胡同与频繁的原路折返（backtracking）。
   - 对比《Brogue》的事后补救法（在树的不同分支房间之间随机加门），提出《Unexplored》的根本替代路线：**从生成之初就以“环路（cycles）”作为基本骨架**。
   - 交代《Unexplored》的玩法背景：虽沿袭“下潜地牢夺取延多护符（Amulet of Yendor）再逃出地面”的经典 Roguelike 目标，但采用类似俯视角《塞尔达传说（Zelda）》的**实时近战与锁钥解谜（lock-and-key puzzles）**玩法，因此要求关卡更紧凑、主题更聚焦（熔岩、水域、传送器等），并高度依赖锁钥结构与探索层次（以 Figure 9.1 的 12 步深渊关卡走查作直观引入）。
2. **Cycles（环路，PDF p.103 / 书 p.84）**
   - 追溯灵感来源：诞生于 2016 年 BIRS 计算游戏建模研讨会，并受建筑学、城市规划、超文本结构以及手工设计的桌面 RPG（TTRPG）地牢地图启发。
   - 定义环路的核心构造方法：**用两条路径（而非一条）连接起点与终点**，通过嵌套环路提供多解路径、高风险捷径或单向快速折返通道（Figure 9.2）。
3. **Using Graphs to Express Cycles（用图表达环路，PDF p.103–106 / 书 p.84–87）**
   - 指出直接在瓦片地图（tilemap）上操控环路极其困难，因此借鉴**模型驱动工程（Model-Driven Engineering, MDE）**思想，将生成过程拆分为多阶段，并在**不同阶段使用不同类型的模型**：前半段用**图（graph）**保留长距离结构关系，后半段再转换为瓦片地图。
   - 展示在图阶段保持节点泛型（延迟具体化）、以包含边（containment edge）表达房间内容物（Figure 9.3 及注脚），并用**变换图语法（transformational graph grammars）**按左右部编号匹配规则重写图结构（Figures 9.4–9.7）。
4. **Patterns（设计模式，PDF p.106–109 / 书 p.87–90）**
   - 说明图变换规则让生成器能够直接操纵可复用的关卡设计模式，并有意识地权衡每种模式的正面与负面体验。
   - 具体演示如何根据起点到终点的路径 `a` 与返回路径 `b` 的**绝对与相对长度**，挑选并组合 12 种典型环路/锁钥设计模式（Figure 9.8）。
5. **Implementation & Aside: Lock-and-Key Attributes（工程实现与锁钥属性专题，PDF p.108–112 / 书 p.89–93）**
   - 揭示工程落地的两大关键补强：第一，给图节点与边附加**可读写的属性（attributes）**（如房间主题 `shrine`/`armory`/`workshop`）；第二，面对《Unexplored》中玩家可能意外跳渊/传送、且必须**往返通关（下潜至第 20 层再原路返回地面）**的双向可解需求，若只做“门两边各放一个拉杆”会迅速枯燥。
   - 由此展开全章最具普适理论价值的 **Aside: Lock-and-Key Attributes（PDF p.110–112 / 书 p.91–93）**：将所有游戏机制（包括抗火药水过熔岩、魔法测绘卷轴找暗门、跳下高台、弓箭打远距开关等）抽象为广义“锁与钥匙”，从 **8 个正交维度**（条件/危险/不确定、永久/可逆/临时/塌陷、单向阀/非对称、安全/不安全、单一/多用途、特定/非特定、消耗/持久、固定位置）系统化标注锁钥的结构功能，兼顾机制多样性与防死锁。
6. **Tilemaps（图转瓦片地图，PDF p.112–114 / 书 p.93–95）**
   - 正视“抽象图映射到二维拓扑瓦片地图无标准通用解法”的工程难题，给出《Unexplored》的实用方案：**从一开始就把初始图排布在网格（grid）上**，将拓扑信息存入节点属性，在网格图上完成全部变换后，经由“低分辨率瓦片 → 高分辨率瓦片 → 房间扩建与装饰规则”的 5 步管线落地（Figure 9.9 a–e）。
7. **Discussion（讨论与泛化，PDF p.114 / 书 p.95）**
   - 补充说明单层生成之前还存在一份**全地牢顶层规划（plan for the dungeon）**；总结每层 **2–5 个环路**的体验甜点区；指出环路生成不绑定于图语法，也不限于地牢——它最初源自生成公园/冥想花园的构想，同样适用于**开放游戏空间与世界地图**（绕过森林、湖泊、沼泽、山脉等自然障碍画环路，配危险捷径与交汇地标）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **传统挖掘式地牢生成的结构性弊端** `[PDF p.102 / 书 p.83]`
   - 原话：*"The big disadvantage, however, is that the structure of the generated dungeon essentially is a branching tree: it will have many dead ends and force the player to track back frequently."*
   - 要点：从起点向外“挖掘（drilling out）”虽保证全图可达，但本质是分支树，必然产生大量死胡同与枯燥折返。
2. **“从头建环”优于“成树后补洞”** `[PDF p.102 / 书 p.83]`
   - 原话：*"This approach does not generate trees, but incorporates cycles from the get-go, allowing the generator to incorporate more sophisticated level design patterns."*
   - 要点：相比《Brogue》先生成树再在不同分支间随机加门（注脚引 Rock, Paper, Shotgun 对 Brian Walker 的采访），直接将环路作为原生骨架才能承载更精细的关卡设计模式。
3. **现实世界与优质手工关卡天然以环路为主** `[PDF p.103 / 书 p.84]`
   - 原话：*"In the real world, branching trees are rare. In most cities, buildings, and parks, you can go around in circles. Cycles are also very dominant in handcrafted levels."*
   - 要点：建筑、城市规划、公园与优秀 TTRPG 手绘地牢都充满环路；搜索经典桌游地牢图并提炼其中的环路，是收集程序化模式库的高效方法（注脚引 2016 年 BIRS 5 天研讨会 `16w5160`）。
4. **环路的基本构造与多面玩法价值** `[PDF p.103 / 书 p.84]`
   - 原话：*"In Unexplored, cycles are created by connecting a starting point and a goal by two paths instead of one."*
   - 要点：两条路径可承载不同挑战（如战斗 vs 陷阱）、提供短而险/隐蔽的捷径，或把其中一条做成单向快捷回程（如拿到钥匙后快速返回起点）。
5. **模型驱动工程（MDE）：多步骤 + 跨阶段异构模型** `[PDF p.103–105 / 书 p.84–86]`
   - 原话：*"the advantages of multiple steps get hugely enhanced by using different types of models during the process. Unexplored initially uses graphs to represent level structure, as graphs are much better to retain structural information over distances."*
   - 要点：复杂生成不仅要分步，且每一步的中间输出最好本身就是有意义的模型；更重要的是**在不同阶段切换最合适的模型类型**——图擅长保留长距离结构关系（如跨房间的锁钥对应、巡逻范围），瓦片地图则留到中后期处理空间细节。
6. **早期节点刻意保持泛型（延迟具体化）** `[PDF p.105 / 书 p.86]`
   - 原话：*"At this stage, all nodes in the graph are deliberately generic. The exact nature and properties of most obstacles, locks, keys, and rooms are defined during later stages."*
   - 要点：结构生成阶段只管拓扑与功能占位，把具体怪物、机关、主题装潢推迟到后续阶段实例化。
7. **包含关系本质上是特殊边** `[PDF p.105 / 书 p.86 注脚]`
   - 要点：图示中“节点嵌套在房间节点内”仅是视觉表达，工程实现上就是子节点通过一条**特殊包含边（special containment edge）**连接到父节点。
8. **模式自带双面效应，生成器必须主动权衡** `[PDF p.106, 108 / 书 p.87, 89]`
   - 原话：*"Each pattern has its own positive and negative effects... through transformational graph rules, the level generator is able to manipulate these patterns directly: it can make deliberate decisions about their use in order to maximize their positive effects and minimize their potential negative effects."*
   - 要点：例如秘密捷径既奖励细心探索者，也可能让玩家跳过精彩内容；图变换规则使生成器能显式控制何时、何地启用某模式以扬长避短。
9. **节点与边上的可读写属性是图语法工程化的关键补强** `[PDF p.108 / 书 p.89]`
   - 原话：*"The most important addition to the graph transformation rules are attributes attached to nodes and edges in the graph... The graph transformation rules in Unexplored can read and write to those attributes."*
   - 要点：仅靠纯拓扑图重写不够，必须让规则能读写节点/边属性，才能实现按房间主题触发专属规则、以及精确控制锁钥逻辑。
10. **将尽可能多的游戏机制转化为广义“锁与钥匙”** `[PDF p.110 / 书 p.91]`
    - 原话：*"One design objective of Unexplored is to use as many game mechanisms as possible as lock-and-key mechanisms."*
    - 要点：不要只做“普通钥匙+锁门”或“双侧拉杆”（很快变无聊）；抗火药水+熔岩、测绘卷轴+暗门、拉杆+炮塔房、弓箭+远程开关都可以按锁钥抽象。
11. **广义锁钥的 8 维结构属性法则（Aside 完整要点）** `[PDF p.110–112 / 书 p.91–93]`
    - **条件 / 危险 / 不确定（Conditional / Dangerous / Uncertain）**：锁不必是“没钥匙绝对过不去”的二元硬阻隔（条件锁）；**非条件锁**允许无钥匙硬闯，但要冒受伤风险（危险锁，如熔岩湖）或面临发现难度（不确定锁，如暗门），对应的钥匙作用是“降低风险或不确定性”。非条件锁天然支持双向通行，也更容易融合多样机制 `[PDF p.110–111 / 书 p.91–92]`。
    - **永久 / 可逆 / 临时 / 塌陷（Permanent / Reversible / Temporary / Collapsing）**：永久锁最安全；临时锁玩法更刺激但有沦为单向阀的风险；可逆锁易与特定钥匙类型冲突；塌陷锁只能单次通过 `[PDF p.111 / 书 p.92]`。
    - **单向阀 / 非对称（Valves / Asymmetrical）**：单向阀只允许单向通行（未必需要钥匙，如跳下高台）；非对称锁只能从一侧打开、打开后双向通行。两者是防止玩家提前闯入环路回程段的利器 `[PDF p.111 / 书 p.92]`。
    - **安全 / 不安全（Safe / Unsafe）红线原则**：*"In general, you want to make sure all conditional locks on the main path through the game are safe."* 危险/不确定锁在某种程度上天然安全；主路径上的所有条件锁**必须保证安全可解**；可选支路允许不安全条件锁，但若该锁同时是临时/塌陷/单向阀，则**必须确保返回路径是安全解锁（或无锁）的** `[PDF p.111 / 书 p.92]`。
    - **单一用途 / 多用途钥匙（Single Purpose / Multipurpose）**：单一用途钥匙枯燥且沦为背包死重；多用途钥匙（能开多把锁或兼作武器/工具，如《塞尔达》的弓箭）显著更优 `[PDF p.111–112 / 书 p.92–93]`。
    - **特定 / 非特定钥匙（Particular / Nonparticular）**：一对一特定钥匙较死板；非特定/通用钥匙（如《塞尔达》小钥匙）让条件锁显得更灵活，玩家遇到锁时可能身上正好已有钥匙 `[PDF p.112 / 书 p.93]`。
    - **消耗 / 持久钥匙（Consumed / Persistent）**：消耗型钥匙（用完即毁，如小钥匙、抗火药水）虽减轻僵硬感，但**安全性大幅下降**——尤其当它同时还是多用途钥匙、可能被玩家提前用在别处消耗掉时 `[PDF p.112 / 书 p.93]`。
    - **固定位置钥匙（Fixed in Place）**：如拉杆/开关，若只在一侧放置会使锁变非对称；若玩家只能到达一次则等效于不安全的消耗型钥匙。最佳实践：**提供清晰的门状态反馈，并让固定钥匙触发的锁永久开启而非可逆** `[PDF p.112 / 书 p.93]`。
12. **图转瓦片无标准答案：用“网格预排布图”消除映射难题** `[PDF p.113 / 书 p.94]`
    - 原话：*"Unfortunately, there is no standard solution to this problem. For Unexplored, we solved the issue by first creating a graph that is laid out as a grid and stored the topological information in the nodes' attributes."*
    - 要点：把初始图直接排在规则网格上再执行图变换，使抽象图与二维瓦片地图之间天然对齐，避免后期布局嵌入碰撞。
13. **环路数量的体验甜点区：2 到 5 个** `[PDF p.114 / 书 p.95]`
    - 原话：*"Two to five cycles give each level a distinct and recognizable shape and character... Adding more cycles just seems to clutter the level."*
    - 要点：每层 2–5 个环路即可赋予关卡鲜明辨识度、可控的导航挑战与海量组合变化；过多环路只会令关卡杂乱。
14. **方法无关性与向开放世界地图的泛化** `[PDF p.114 / 书 p.95]`
    - 原话：*"Cycles can be drawn around obstacles such as forests, lakes, swamps, and mountains, with dangerous shortcuts connecting two sides of the cycle and prominent sites on locations where two cycles intersect."*
    - 要点：环路思想不绑定于图语法，除环路外 T 型路口（T-joins）或平行对称分支也可能具备类似表达力；环路方法最初来自公园/冥想花园（避免走回头路）的研讨，可直接推广至开放游戏空间与世界大地图。

> **原文印刷/OCR 异常与残缺如实记录**：
> - `PDF p.104`（Figure 9.1 图注）：多处 `Te`（应为 `The`）、`Tis`（应为 `This`）、`patroling`（应为 `patrolling`）、`oﬀ` 连字。
> - `PDF p.105`（正文第 3 段）：`rules that loom for particular patterns`（应为 `look for`）；Figure 9.2 图注：`Te create treelike levels, often which only one solution.`（应为 `They` / `with`）。
> - `PDF p.106`（Figure 9.3 图中文字）：节点标注识别为 `Obx`（多为 Obstacle 缩写）与 `Bores`（疑为原图字体 OCR 误识，如 `Bonus`/`Boxes`，未擅自改写）。
> - `PDF p.113`（Figure 9.9 图中文字）：局部边缘 OCR 截断为 `Roo`（Room）、`nem`（Enemy）、`Cav`（Cave）。
> - `PDF p.115`：全页空白（章节间分隔空白页）。

---

### 3. 书里给的具体做法、步骤与案例

#### A. 多阶段生成流水线（MDE 实战流程）
1. **第 0 步：全地牢顶层规划** `[PDF p.114 / 书 p.95]`
   - 在生成任何单层地牢之前，先生成整体规划，确定每一层使用哪些主题（熔岩/水域/传送器等）、怪物组合、锁与钥匙类型。
2. **第 1 步：构建网格化初始图并写入拓扑属性** `[PDF p.113 / 书 p.94, Fig 9.9(a)]`
   - 先创建一个按二维网格排列的节点连通图，在节点属性中保存其网格拓扑位置。
3. **第 2 步：以“起点 + 终点 + 双路径 `a`/`b`”初始化并应用变换图语法** `[PDF p.106–109 / 书 p.87–90, Figs 9.4–9.8]`
   - 规则由左部（LHS，待匹配模式）与右部（RHS，替换后模式）构成，节点编号用于对应保留关系：
     - **建环规则（Fig 9.4）**：将 `0: start → 1: goal` 替换为经节点 `2` 与节点 `3` 的双路径环。
     - **加锁钥规则（Fig 9.5）**：在通向 `goal` 处插入 `lock`，在环路另一分支挂接 `key` 并连接 `Unlocks` 边。
     - **扩环规则（Fig 9.6）**：使用通配符 `0: * → 1` 在任意边中插入新节点 `2`，拉伸路径长度。
     - **示例产出（Fig 9.7）**：上述极少规则即可生成嵌套环路 + 锁钥的抽象关卡图。
   - **图中的 4 种语义边（Fig 9.3）**：`Open connection`（开放通道）、`Door`（门）、`Window`（窗/视线通透但不可通行，用于提前预示目标或钥匙）、`Unlocks`（解锁关系边）；另有隐藏实现上的 `containment edge`（包含边）表达房间内的障碍/钥匙/锁。
   - **属性读写驱动特化**：按节点属性（如 `shrine`、`armory`、`workshop`）触发特定主题规则；按锁钥 8 维结构属性校验主路安全性与双向可解性。
4. **第 3 步：从抽象图到瓦片地图的三级细化** `[PDF p.113–114 / 书 p.94–95, Fig 9.9(b–e)]`
   - `Fig 9.9(b) Dungeon structure`：在网格图上标定 Start、Goal、Key、Room/Cave、Enemy、Trigger。
   - `Fig 9.9(c) Low-resolution tilemap`：网格节点与边直接一对一映射为低分辨率瓦片。
   - `Fig 9.9(d) High-resolution tilemap`：提高瓦片分辨率以容纳空间细节。
   - `Fig 9.9(e) Populated dungeon`：使用类似图变换的**瓦片变换规则**扩建房间、落地由图指定的机关与功能特征，并完成地牢装潢。

#### B. 完整关卡设计模式目录（Figure 9.8，PDF p.109 / 书 p.90）
按路径 `a`（Start → Goal）与 `b`（Goal → Start）的长度组合及变体，书中一共给出 **12 个具名模式**：
1. **Two alternative paths（两条替代路径，Long `a`, Long `b`）**：两条长路径分别偏向不同挑战（如一条多 `Monsters`、一条多 `Traps`）。
2. **Hidden shortcut（隐藏捷径，Long `a`, Short `b`）**：短路径 `b` 藏在秘密门（`Secret / S`）后，奖励探索。
3. **Lock and key cycle（锁钥环路，Short `a`, Long `b`）**：`Goal` 紧邻 `Start` 但有 `Lock`；玩家沿长路 `b` 拿到 `Key` 后，恰好在临近主路处抄近路返回开锁（配合 `Valve` 阻止玩家一进门就直接逆行进 `b`，同时可借助视线提前看到 `b` 与钥匙 `[PDF p.108 / 书 p.89]`）。
4. **Patrolled cycle（巡逻环路，Short `a`, Short `b`）**：巡逻怪物（`Patrolling monster`）沿短环路巡逻，玩家可借双路径周旋绕行。
5. **Double key cycle（双钥匙环路）**：两把锁（`Lock a`/`Lock b`）与两把钥匙（`Key a`/`Key b`）交错配合 `Valve`，形成双层环路推进。
6. **Key behind valve（阀门后藏钥匙）**：必须先越过单向 `Valve` 深入拿 `Key`，再绕环返回开 `Lock`。
7. **Dramatic cycle（戏剧性环路）**：入口附近即可通过视线（`Visible`）望见目标或关键区域，但必须绕大环路抵达，营造期待感。
8. **Dangerous route（危险路线）**：一条直捷但 `Many monsters!`，另一条相对缓和（`Some monsters`）。
9. **Unknown return path（未知回程）**：经过塌陷桥（`Collapsing bridge` + `Valve`）后退路断绝，迫使从未知路径寻路返回。
10. **Lure and setback（诱饵与挫折）**：以可见奖励（`Visible reward!`）引诱玩家跨过塌陷桥/单向阀，遭遇未知危险（`Danger?`）后受挫绕行。
11. **Simple lock and key（简单锁钥）**：基础锁钥结构，可选配视线提示（`Visible?`）。
12. **Gambit（险招/博弈）**：明确可见的奖励（`Visible!` `Reward`）伴随风险（`Danger?`），由玩家决定是否冒险博弈。

#### C. 书中具体游戏与工程案例（含正反对比）
- **案例 1：《Unexplored》深渊关卡 12 步走查（Figure 9.1，PDF p.103–104 / 书 p.84–85）**：
  - 组合“大锁钥环路 + 中央大深渊 + 嵌入式 Gambit 模式”：(1) 中央深渊平台入场 → (2) 北门上闩，只能向南 → (3) 隔着熔岩远远望见 6 号平台（视线预示）→ (4) 选择继续主路或探查 6 号平台 → (5) 过桥即塌（塌陷桥/单向阀）→ (6) 被困平台迎战巨鼠，宝箱内得**传送卷轴**脱身（嵌入式 Gambit）→ (7) 另一扇上闩门 → (8) 窄道遇巡逻狗头人矛兵 → (9) 沉睡地精矛兵可潜行绕过，但需避开警报机关 → (10) 类似区域，机关会惊醒地精弓手 → (11) 巨蚁守卫两根拉杆，分别开启 2 号与 7 号门 → (12) 回到平台下楼梯进下一层。
- **案例 2：《Brogue》 vs 《Unexplored》（对比，PDF p.102 / 书 p.83）**：
  - 《Brogue》先生成分支树再在分支间随机加门以减少折返；《Unexplored》原生按环路生成，从而能精确布局锁钥、单向阀与视线预示。
- **案例 3：双向可解难题的正反对比（PDF p.108, 110–111 / 书 p.89, 91–92）**：
  - **反例（朴素做法）**：把所有锁门改成双侧各放一个拉杆 → 虽双向可解，但机制单一、极快枯燥。
  - **难题例（临时消耗型钥匙）**：用抗火药水当钥匙过熔岩，玩家喝药时机不可控，且拿完护符返回地面时药效早已消失，易导致返程死锁。
  - **正解**：用结构属性区分条件锁与非条件锁（如拉杆控制炮塔房，没拉杆也能冒险冲过 → 自动双向可解），并严控主路只用安全锁。
- **案例 4：《塞尔达传说（Zelda）》钥匙类型对照（PDF p.111–112 / 书 p.92–93）**：
  - **弓箭（Bow）**：既当武器又能远距击打开关，是**多用途、持久型钥匙**的典范。
  - **小钥匙（Small keys）**：**单一用途、非特定、消耗型钥匙**的典范，能降低死板感但须谨慎控制安全性。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 一、可借鉴（设计观念与系统架构层）
1. **以“环路 + 危险捷径 + 交汇地标”重塑开放世界路网，摆脱死胡同辐射树**
   - 现状对照：检视仓库现有 `world/geo/routes.json`，河湾村（`loc_hw`）周边地点（`bld_hw_mill`、`bld_hw_forge`、`loc_hw_northwood`、`loc_hw_dock`、`loc_hw_fields` 等）呈典型的星形/树状辐射结构，玩家外出探索往往只能原路折返；而全图地理骨架 `world/geo/geo-model.json` 已经画出了大河、炉水、中河、林溪、镜沼、灰盐池、北岭等大型天然障碍。
   - 借鉴方式：直接借鉴书 p.95 对开放世界地图的建议——围绕山脉、大河、沼泽、森林组织区域级**环路**，在环路两侧之间设置**危险或季节性捷径**（高 `risk`、需 `boat` 或冬季结冰可通行），并在多条环路交汇处布局重要聚落/渡口/碑亭（如 `loc_yandu`、`loc_site_w5_boundary_pavilion`）。
   - **「产品拍板」**：首片试玩区（白石镇 + 5 村）及后续扩郡时，是否将“每片聚落外围保持 2–5 条可循环路径 + 1–2 条有代价的捷径”定为地理数据修订原则，以及是否要求手写 `routes.json` 补全村落间环路，需亮圳拍板。
2. **用“广义锁钥属性”替代特例硬编码，严守亮圳红线**
   - 书 p.91–93 最大的启发不是怎么画地牢，而是**把一切环境阻隔与通行手段抽象成统一的属性原语**（条件 vs 危险 vs 不确定；永久 vs 临时 vs 单向；消耗 vs 持久），而不是为“渡船过河”“路引过城门”“抗瘴药过沼泽”“冬雪封山”分别写死一套专属判断分支。
   - 这与亮圳“不准为某个意图或某一种情况单独写特例分支”的红线高度一致：在《无限原野》里，通行阻隔应全部落到 `world/geo/routes.json` 的通用边属性与规则层统一求值（`server-plugin/kernel/rx.mjs`、`server-plugin/rules/travel/`、`world/rules/`）上，让季节、交通工具、过路费、体能/抗性、向导/情报自然充当“广义钥匙”。
3. **坚持“2–5 个核心环路即足够丰富”的克制哲学，服务当前可玩切片优先**
   - 书 p.95 提醒“过多环路只会杂乱，少量清晰模式组合即可带来高重玩性”。对照《无限原野》当前最大痛点（35 卷设计、64 个规则模块与极薄的可玩动作切片失衡），探索与地理层切忌先建宏大复杂的通用地形文法引擎；先在河湾村—白石镇片区把 2–3 条有明显权衡张力的路径（安全官道 vs 高风险林道 vs 渡口水路）与真实旅行/体能/补给动作打通，即可立刻产生有意义的探索抉择。
4. **关注“往返可达”与持续演化世界的防卡死设计**
   - 与《Unexplored》下潜后必须原路爬出类似，《无限原野》的玩家与 754 名（及未来百万级）NPC 都需要在持续流逝的四季里反复往返。书 p.91–93 对“临时锁（如 `closedSeasons` 季节封路）+ 消耗型钥匙（如渡资/消耗品）+ 单向阀”极易制造死锁的警示非常现实：主干生计/补给路网应保证存在安全或非条件通行方案，避免像此前缺食饮配置引发第 6 天全城渴死一样，因为季节封路或单向边把 NPC 困死在野外。

#### 二、可复用（可直接落到现有数据与代码模块的机制）
1. **复用并轻度整理 `world/geo/routes.json` 的统一边属性模型**
   - 现有 `routes.json` 已经具备 `modes`（交通方式，对应非特定多用途钥匙）、`closedSeasons`（季节性临时锁）、`toll`（消耗型经济锁）、`risk`（非条件危险锁），与本章 Aside 高度同构。
   - 后续若需扩展，可直接以通用属性（而非特例代码）吸收书中的两项低成本原语：
     - **非对称/单向边属性**（表达顺逆流差异、悬崖落差、城门宵禁只出不进等真实物理/社会规则）；
     - **不确定锁属性**（迷路/隐蔽路径的概率，由角色感知、地图或本地向导降低不确定性，直接对接现有 `skill/`、`travel/`、`rx.mjs`）。
2. **复用 `Window`（可见不可达）语义边增强文字 RPG 的探索张力**
   - 书 Fig 9.3 的 `Window` 边与 Fig 9.8 的 `Dramatic cycle` 无需 2D 画面即可在极简文字前端（`client/`）发挥巨大作用：在地点连接数据中区分“可直达”与“可远望/可听闻”，让玩家站在河湾渡口或山道时先望见对岸灯火、残碑或妖气，激发沿环路绕行探查的动机。
3. **复用“网格预排布图（Grid-laid Graph）”思路对接未来局部生成**
   - 本项目已有 `server-plugin/rules/place/grid-geom.mjs`、`region-bake.mjs`、`zone.mjs` 与 `server-plugin/rules/gen/materialize.mjs`。若未来需要对尚未手写的远郡村镇、秘境、山寨进行程序化微地形/节点布局，可直接复用“在粗网格上建结构图 → 再做节点属性实例化”的思路，避免无坐标抽象图回填地理坐标（`geo-model.json` 坐标系）时反复出现类似 `geo-model.json` `reparent` 字段里的越界归属修补问题。

#### 三、不适用 / 需警惕及理由
1. **不适用将《Unexplored》整套“实时地牢图语法引擎”搬入本项目核心**
   - **理由**：《Unexplored》是单局 20 层封闭地牢、核心循环为“解机关—打怪—拿护符撤离”的实时动作 Roguelike；而《无限原野》是持续演化的修仙生活模拟开放世界文字 RPG，核心驱动力是人物需要、作息、双分录经济与人际因果。把开放世界或村镇做成充斥拉杆、暗门、塌陷桥的“塞尔达解谜地牢”，会严重违背世界真实感与产品北极星。
2. **警惕借“MDE 多阶段图变换器”之名制造新一轮横向过度架构与孤岛代码**
   - **理由**：项目刚暴露出“64 个规则模块 + 35 卷先期设计，却只有极少可玩动作、存在大量 0 生产调用孤岛”的结构性痛点，且正在执行 `SLIM-1B` 瘦身。此时绝不适合新造一套复杂的通用图语法解析器或 LHS→RHS 重写框架；现有 `world/geo/routes.json` + 规则层求值已足够承接当前垂直切片，**只修现有路网与旅行/探索规则，不另起大型生成子系统**。
3. **严禁把书中的“锁钥安全性/死锁约束”做成新的静态门禁或审查层（严守亮圳 2026-11-29 红线）**
   - **理由**：亮圳已明确规定后续修复**只许删和修，不新增门禁或审查层**，以真实游玩验收为准。项目治理代码曾膨胀至 6.2 万行远超游戏本体（1.4 万行）。绝不可把本章的“主路安全锁”“2–5 个环路”写进 `tools/accept/` 作为新的静态扫描器或硬性门禁；确保路网连通、不卡死应靠直接修好 `routes.json` 数据与跑通真实游玩/E2E 流程。
4. **不适用书中“图 → 高分辨率 2D 瓦片地图装饰管线”（PDF p.112–114 / 书 p.93–95）**
   - **理由**：《无限原野》当前是极简文字 Web 前端（`client/` 473 行）+ 语义地点/区域模型，并没有 2D 像素瓦片碰撞与墙体视觉装潢需求。强行在底层维护高分辨率瓦片级房间墙体装饰只会徒增算力与状态负担（回忆 754 人曾耗 10.5s/天的性能教训）；未来是否引入格子化战术秘境，须由亮圳「产品拍板」后再评估。
5. **警惕在长周期模拟世界里滥用“塌陷桥/一次性强制单向阀”（如 `Unknown return path`、`Lure and setback`）**
   - **理由**：单局重开的 Roguelike 允许“踏过即塌”的游戏化陷阱，但在《无限原野》的持久化世界里，缺乏物理/社会因果的一次性断路既显得刻意，也容易破坏 NPC 的日常通勤、商队流通与补给链。任何单向性或临时阻断都必须来自世界内真实规则（季节封冻、洪水、关税/宵禁、险峻单向地势），并保持确定性重放与世界内可解释原因。

---

<!-- unit:u06 pages:116-125 -->

## Chapter 10: Worlds（PDF pp. 116–125 / 书 pp. 97–106）

> **作者**：Dr. Mark R. Johnson（Independent，《Ultima Ratio Regum》作者）  
> **文本完整性说明**：本单元共 10 页（PDF pp. 116–125，对应原书 pp. 97–106），正文完整无删节、无明显 OCR 错字；唯一非纯文本元素为 `[PDF p.123 / 书 p.104]` 的插图 `FIGURE 10.1 Generated religious object.`，纯文本抓取中仅保留图注文字，未包含原图画面。

---

### 1. 本章具体在讲什么

本章站在游戏设计的宏观视角，系统梳理了**程序化世界生成（procedural world generation）**的过去、现在与未来，并重点推介作者自身提出的**"定性程序化生成"（qualitative procedural generation）**方向。全文由引言与三大主体小节构成，脉络清晰：

1. **引言：程序化世界的魅力、建模路径与尺度光谱（`[PDF pp.116–117 / 书 pp.97–98]`）**
   - 指出人类对地球标准地图习以为常，因此生成全新行星地形并通过虚拟探索逐步揭开未知地貌、气候与动植物，会带来历久弥新的兴奋感。
   - 区分了世界生成在宏观/微观建模上的两条基础路径：**自顶向下（top-down）**填充 vs **自然过程驱动的涌现（natural phenomena emergence）**。
   - 勾勒了"世界"的尺度光谱：向上可扩展至太阳系、星系乃至尚未有人尝试的"连自然法则都每局算法生成"的宇宙；向下可拆解为独立运转的组件——国家、局部地形、城市、城镇、堡垒、街区、单体建筑及楼层（甚至 *Halo*、*Dark Souls* 式巨构建筑）。本章聚焦这一光谱中更宏大的一端，预告随后依次讨论历史与分类、设计理据、以及定性程序化生成。

2. **小节一：`BRIEF HISTORY OF WORLD GENERATION`（世界生成简史与两大范式模型，`[PDF pp.117–120 / 书 pp.98–101]`）**
   - 先指出"世界"一词边界模糊（难与"极大生成空间"严格划线），随后按时间线回顾从 1980 年代至 2016 年的代表作，并专门点出"超世界（星系/星图）"生成器如何引发空间拓扑从**方格/六边形网格**向**节点网络（node-based networks）**的转变。
   - 在此基础上提炼出贯穿全章的核心二分框架：
     - **作为空间的世界（world as a space for the player to act upon）**：偏向空白画布与沙盒，供玩家探索和施加创造力（代表：*Civilization*、*Minecraft*）。
     - **作为系统的世界（world as a system for the player to act within）**：偏向已然运转的复杂互锁机制网络，玩家嵌身其中介入、实验并触发连锁涌现（代表：*Dwarf Fortress*、*Ultima Ratio Regum* 等）。

3. **小节二：`WHY MAKE WORLDS?`（为何要程序化生成世界而非手工制作，`[PDF pp.120–122 / 书 pp.101–103]`）**
   - 从玩家体验出发，归纳出程序化世界相对手工大世界的**三大不可替代理据**：
     - **探索作为持续有效的核心机制（`Exploration`）**：手工世界只在首通有真正探索感，程序化世界让每局探索都保鲜。
     - **远超手工极限的规模与复杂度（`Expansive or Complex Worlds`）**：承认程序化内容并非处处像手工般精致有趣，但在纯粹空间体量与系统规模上无人能敌，满足玩家体验接近真实世界广度的心态。
     - **强制玩法变化（`Gameplay Variation`）**：用差异化的世界可供性（affordances）打破单图"最优解套路"，把玩家温和推向游戏可能性空间的全貌。

4. **小节三：`QUALITATIVE PROCEDURAL GENERATION`（定性程序化生成——以《Ultima Ratio Regum》为案例，`[PDF pp.122–125 / 书 pp.103–106]`）**
   - 承接"系统型世界"脉络，批评现有游戏大多把文化与社会关系做成机械化、数值化的高层抽象，忽略了人类日常生活中最亲密频繁的社会规范、信仰、美学与微观行为。
   - 阐述单人角色步行尺度下的 **"展示而非告知"（show, don't tell）** 方法，强调不同生成系统之间**交叉互锁（intersection）**如何赋予世界深度与意义。
   - 最后正面回答"定性程序化生成究竟有何价值"：一是彻底打破程序化世界普遍的同质化（换皮旗帜+同质 NPC），二是将其直接转化为全新的核心玩法（文化知识技能、身份伪装/谍报、基于调查而非直白说明的旅行与对话决策）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **未知世界的探索兴奋感永不消退** `[PDF p.116 / 书 p.97]`
   - 因为人们太熟悉现实世界的地球地图，创造全新行星地形并通过航行与探索逐步揭晓它，会带来无论玩过多少次都不会完全消逝的兴奋感（`"brings with it a moment of excitement that is never quite lost"`）。

2. **世界生成需兼顾宏微观尺度，对应两条生成路径** `[PDF p.116 / 书 p.97]`
   - 依据游戏目标模拟粒度（`intended simulation granularity`），宏观与微观元素均需建模：要么**自顶向下**先构大陆与山脉再填补中间地貌（`top-down approach`），要么**模拟自然过程**（降雨、板块构造、天气模式）让世界从中涌现（`allows a world to emerge from these processes`）。

3. **作者抛出的终极挑战：生成自然法则各异的宇宙** `[PDF p.116 / 书 p.97]`
   - 截至写作时，作者尚未见过任何游戏尝试生成完整"宇宙"——每局由算法决定不同的自然法则（`algorithmically determined natural laws`），并逐级向下渗透决定星系、恒星与行星能否以及如何诞生。

4. **世界生成可按需拆分为独立空间组件** `[PDF p.117 / 书 p.98]`
   - 不需要整颗行星、星系或膜（`branes`）的游戏，可以把世界生成拆成能独立运转的局部组件：国家、次世界区域地形、城市、城镇、堡垒、街区、建筑与楼层；除非像 *Halo* 或 *Dark Souls* 式的巨构建筑（`towering megastructure`），小尺度组件虽不算严格意义的"造世界"，但本质同属为玩家创造独特体验空间。

5. **空间表征不限于地理网格：超世界尺度催生节点网络拓扑** `[PDF p.118 / 书 p.99]`
   - 太空本质是"无关紧要的虚空中的零星兴趣点"（`fleeting points of interest—stars, planets, etc.—in a void of irrelevant nothingness`），因此太空星系生成游戏普遍抛弃传统方格或六边形网格（`square or hexagonal grids`），转向**节点网络（`node-based networks`）**。程序化世界因此不受限于传统全球地理形态。

6. **核心二分法：作为"空间"的世界 vs 作为"系统"的世界** `[PDF pp.118–120 / 书 pp.99–101]`
   - **空间模型（`space for the player to act upon`）**：开局近乎空白画布，秉持沙盒观念（`"sandbox" conception`），把大量建构留给玩家，只追求提供有趣的可探索/可改造空间。
   - **系统模型（`system for the player to act within`）**：世界被视为**已经存在、玩家嵌进去的复杂互锁网络**（`something already present into which the player slots`），重点不在地形而在跨越宏观（地缘政治、经济）到微观（个体、对话、动植物追踪采集）的互锁机制；大多为非物理元素（因为地形、生物圈与板块演化远慢于社会政治生活），偶含短期物理过程。
   - **系统世界的玩家体验核心**：邀请玩家主动介入、试探调节与利用系统，并观察**跨系统连锁涌现**——`"whereby the player alters one system and sees a knock-on effect in another"` `[PDF p.120 / 书 p.101]`。
   - **架构铁律**：这两种理据产出截然不同的世界，需要截然不同的程序化生成方式，导向截然不同的游戏设计目标（`produce very different worlds, require very different forms of procedural generation, and result in games with very different design objectives`）`[PDF p.120 / 书 p.101]`。

7. **理由一：唯有程序化世界能让"探索"在每局都作为真正机制存在** `[PDF pp.120–121 / 书 pp.101–102]`
   - 非程序化游戏的探索机制只在**首次通关**时完整存在（即便 *Souls* 系列靠高难度推进与叙事晦涩加以缓解，也只是缓兵之计）；程序化世界让每局开局世界未知，直到玩家亲身踏足，探索才成为持久可复玩的核心机制。

8. **理由二：体量与复杂度远超手工极限，但存在"趣味密度"的诚实权衡** `[PDF p.121 / 书 p.102]`
   - 手工大作（*Elder Scrolls*、*Mass Effect*）的可交互面积与程序化世界相比微乎其微。
   - **关键警示/现实权衡**：并非程序化世界里生成的一切都具备手工元素的玩法趣味或价值——`"generating elements with meaning and interest is a challenge in its own right"`。程序化世界吸引的是特定心态的玩家：接受可能永远看不完所有内容、接受部分区域因算法随机且无设计师逐一监督而较平淡，却渴望最接近真实世界体量与复杂度的体验。

9. **理由三：程序化世界能"强制"玩法变化，防止游戏坍缩为单一最优套路** `[PDF p.122 / 书 p.103]`
   - 固定单图游戏很容易被玩家迅速摸出最强策略，并无视一切不服务于该套路的设计；高多样性的程序化世界每局改变环境可供性（`providing different affordances`），能温和地把玩家推离舒适区，去探索游戏**可能性空间的全貌**（`"explore the full scope of a game's possibility space"`）。

10. **定性程序化生成（Qualitative Procedural Generation）的定义与宗旨** `[PDF pp.117, 122–123 / 书 pp.98, 103–104]`
    - 转向人类在现实中比自然地貌更频繁、更亲密经历的层面：社会、文化、政治、宗教、制度、社会规范、美学，以及显性互动（对话、文化交汇）与微观互动（空间中的行走方式、自我呈现）。
    - **反机械化原则**：摆脱`"mechanistic" models of culture`（把文化外交压缩成数值），通过在民众言行、共享美学与信仰实践的具身化（`embodiment of practices and beliefs`）中呈现文化，赋予程序化世界常缺失的深度、可信度与**意义（`meaning`）**。

11. **尺度前提与 "Show, Don't Tell"（展示而非告知）原则** `[PDF pp.123–124 / 书 pp.104–105]`
    - 不再只给外交数值或一段文字说明，而是让玩家步行穿行于不同势力之间，直接目睹器物渗透、语言交流、边境巡逻力度与民众言谈（`a classic "show, don't tell" approach`）。
    - **明确的尺度边界**：这种手法只在特定尺度可行——宏观世界策略游戏不可能逐城描绘（会偏离核心关注点），但当玩家操控**单个角色步行穿行生成世界**时，就可以用沿途一切所见所闻来承载社会文化系统。

12. **系统交汇原则（Intersection）与复杂度不降反升** `[PDF p.124 / 书 p.105]`
    - 定性生成的关键在于**所有已生成元素之间的交叉影响**（`"Key to this system is the intersection between all the different elements the game generates"`）。
    - 系统不必全是定量的（贸易、战斗、抽象文化值）；定性系统同样承载深度复杂度，而复杂度本身就是程序化游戏的核心卖点（*Dwarf Fortress* 与 *Aurora 4X* 的成功即为明证）。

13. **批判行业同质化痛点（红旗）** `[PDF p.125 / 书 p.106]`
    - 绝大多数程序化世界无论多庞大，都深受严重同质化困扰：海量 AI 角色说着同一种语言、盖着相似的建筑、除了挥舞的旗帜和生成的历史文本外几乎毫无区别（`"beset by remarkably large numbers of AI actors speaking the same language, building similar buildings, or having few differences beyond the flags they wave and the procedural histories they share"`）。

14. **文化系统不是装饰，而是直接产出新玩法的机制** `[PDF p.125 / 书 p.106]`
    - 复杂文化系统让玩家能够"不靠走路"探索世界，把**"文化知识"（`cultural knowledge`）**塑造成通关/成功的关键技能，并且这些知识是**靠调查与学习习得，而非直白文本灌输**（`acquired through investigation and learning, not through direct exposition`）。

---

### 3. 书里给的具体做法、步骤与案例

> **注**：本章属于理念框架、历史谱系与设计案例综述，不含具体算法伪代码或底层数据结构实现，重点给出了**分类模型、跨系统设计联动模式与大量正反游戏实例**。

#### A. 世界生成简史与空间形态案例谱系
| 作品（年份） | 书中定位与具体机制要点 | 页码 |
|---|---|---|
| *Akalabeth* (1980) | 极早期案例，由玩家输入种子数（seed numbers）生成世界 | `[PDF p.118 / 书 p.99]` |
| *River Raid* (1982) | 无尽卷轴程序化地形；可视为逐步显现但永无法看全的生成世界 | `[PDF p.118 / 书 p.99]` |
| *Elite* (1984) | 原计划生成数万亿星系，成品保留一小部分；系列包含数千行星与派系 | `[PDF pp.118–119 / 书 pp.99–100]` |
| *Civilization* (1991) | 按陆地面积、温度、气候、年代变量生成类地世界，首个主流无尽行星探索大作；作为"空间"模型代表，开局仅 1 个开拓者、大片未探空地（偶放自然奇观 Natural Wonders），大地图少文明时打到现代仍有未触及区域；也被用于说明海洋世界逼迫玩家建海军（Gameplay Variation）和抽象数值外交（反面对比） | `[PDF pp.118–119, 122, 124 / 书 pp.99–100, 103, 105]` |
| *Alpha Centauri* (1999) | 遥远外星行星程序化世界代表 | `[PDF pp.116, 118 / 书 pp.97, 99]` |
| *Dwarf Fortress* (2006) | 精细高魔奇幻世界；作为"系统"模型代表（城镇、村庄、族群、持续书写中的神话）；也被用来例证资源短缺逼迫玩家另寻出路（Gameplay Variation）与复杂度即卖点 | `[PDF pp.118–119, 121–122, 124 / 书 pp.99–100, 102–103, 105]` |
| *Minecraft* (2009) | 广袤方块地形；作为"空间"沙盒代表（新版虽偶有既有建筑，但本质供玩家建造实用/艺术结构，极端情况甚至可用全空白地图游玩）；也用于说明以探索发现奇观与资源为核心 | `[PDF pp.118–121 / 书 pp.99–102]` |
| *Cataclysm: Dark Days Ahead* (2013) | 后启示录废土生成世界代表 | `[PDF p.118 / 书 p.99]` |
| *No Man's Sky* (2016) | 不可计数的行星与星系；例证绝无可能手工制作数百万世界 | `[PDF pp.118, 121 / 书 pp.99, 102]` |
| *Faster Than Light* / *Stellaris* / *Aurora 4X* | 抛弃方格/六边形网格、改用**节点网络（node-based networks）**表征星系航行空间；*Aurora 4X* 同时作为"复杂度受玩家欢迎"的佐证 | `[PDF pp.118, 124 / 书 pp.99, 105]` |
| *UnReal World* | "系统"模型代表：铁器时代荒野 + 细致天气、植物与动物模拟 | `[PDF p.119 / 书 p.100]` |
| *Europa Universalis* / *Crusader Kings* | "系统"模型代表：相互倾轧的中世纪派系网络 | `[PDF p.119 / 书 p.100]` |
| *Proteus* | "纯探索"游戏代表：为探索本身发现有趣地点与多样区域 | `[PDF p.120 / 书 p.101]` |
| *Halo* / *Dark Souls* / *Souls* 系列 | 前两者作为巨构建筑（megastructure）特例；*Souls* 系列作为非程序化游戏试图用高难度与叙事晦涩延长首通探索感的对照案例 | `[PDF pp.117, 120 / 书 pp.98, 101]` |
| *Elder Scrolls* / *Mass Effect* 系列 | 最大规模手工世界的对照案例：可探索交互空间仍远小于程序化世界 | `[PDF p.121 / 书 p.102]` |

#### B. 定性程序化生成的具体做法与操作模式（*Ultima Ratio Regum* 案例）
1. **底层前提保留**：依然先生成地形与环境作为地理底图，再在其上叠加社会、文化、政治、宗教、制度、规范与美学层 `[PDF p.123 / 书 p.104]`（图示实例：`FIGURE 10.1 Generated religious object.`）。
2. **用空间穿行的具象线索替代数值外交（Show, Don't Tell 具体做法）** `[PDF p.124 / 书 p.105]`：
   - 让单人角色步行跨越两国城市之间，通过 4 类可观察现象呈现两国关系：
     1. 一种文化的器物（artifacts）渗透到另一文化的程度；
     2. 语言与文化交流的频度；
     3. 边境巡逻的严密程度；
     4. 两地居民谈论彼此时的口吻与内容。
3. **五条具体的跨元素交汇（Intersection）生成规则示范** `[PDF p.124 / 书 p.105]`：
   - 宗教对来世（afterlife）的信仰 → 影响书籍封面的用色；
   - 某强势家族（powerful house） → 影响该国制造的全部武器与盔甲设计；
   - 地区动植物（flora and fauna） → 影响显赫家族纹章（sigils）图案；
   - 古老却未被遗忘的战争（past war） → 影响某国人对来自昔日宿敌国度之玩家的态度反应；
   - 城市地理位置（如临海或靠山） → 影响当地孕育出的宗教信仰形态。
4. **将文化系统转化为五类具体玩法机制** `[PDF p.125 / 书 p.106]`：
   - **非步行式探索**：通过发掘和理解游戏内文化来探索世界；
   - **文化知识作为核心能力**：玩家积累"文化知识"以取得成功；
   - **伪装与谍报玩法（covert / espionage）**：尝试假冒自己的文化或宗教出身；
   - **知情旅行规划**：基于对同盟国与宿敌国的认知判断安全/高效行程；
   - **调查驱动的对话抉择**：基于通过观察调查（而非直白 UI 提示）摸清的族群性情，决定不同对话中应选的选项。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 一、可借鉴
1. **坚定锚定"系统型世界（System World）"定位，避免把精力误投到"空白地形沙盒"**：
   - 《无限原野》的北极星是"人/精怪各有需要、作息、记忆与关系，玩家不在场时世界照样演化"，属于典型的**玩家嵌进去的既成系统世界**（与 *Dwarf Fortress* / *Ultima Ratio Regum* 同源），而非 *Minecraft* 式空白画布。
   - 因此 `server-plugin/rules/place/`（`heightfield.mjs`、`region-bake.mjs`、`grid-geom.mjs`、`zone.mjs`）只需要作为可靠的地理底图服务于移动、资源分布与区域归属，**不必追求精细自然地质演进**；核心投入必须集中于让 `body/`、`economy/`、`social/`、`polity/`、`travel/` 的跨系统连锁反应在白石镇+5 村真正跑通。
2. **用"跨维度元素交汇（Intersection）"体现中西合璧修仙世界的地域与族群差异，天然契合不准硬编码红线**：
   - 作者提出的"地理→信仰、动植物→纹章、强族→器物、旧怨→态度"交叉派生思路，与《无限原野》的本体维度驱动（`world/ontology/dimensions/*.json` + `server-plugin/kernel/rx.mjs` 表达式求值）高度同构。
   - 在规则层与数据表层把地域特产、宗族势力（`polity/`、`social/holdings.mjs`）、服饰形制（`social/outfit.mjs`）、修仙风俗与人际态度通过统一属性关联，可以避免九省 31 郡（乃至白石镇与周边 5 村）沦为书中痛批的"仅换名字与旗帜的同质 NPC"，同时**严守不准为单个村/单个意图写特例硬编码的红线**。
3. **单人文字 RPG 尺度的 "Show, Don't Tell"（用客观状态而非数值面板传达社会关系）**：
   - 《无限原野》正是作者强调的"单角色步行穿行世界"的理想尺度。势力摩擦、地方丰歉、宗门影响不必只靠 `client/` 打印冰冷好感度数字，而可以通过已有系统的真实后果自然显现：村口/区域管制（`social/control.mjs`）、市集货物结构与价差（`economy/price.mjs`、`economy/valuation.mjs`）、NPC 服饰与交易反应——在引擎完成确定性结算后，再由可选 LLM 叙述层只读转述，且不开 AI 也能从结构化状态完整读出。
4. **将"地方/文化知识"升级为可选原语玩法方向**（**「产品拍板」**）：
   - 书中将文化认知转化为旅行判断、对话抉择、乃至伪装出身（可与现有 `act_choose_origin` 出身选择产生长线联动）的玩法颇具想象力，非常契合"世界上最自由的文字 RPG"。但是否把"出身伪装/文化谍报/风俗禁忌"纳入近期切片范围，还是优先死磕白石镇吃喝劳作交易修行的基础可玩循环，需要**「产品拍板」**。
5. **处理"固定九省 31 郡设定"与"程序化重复探索/玩法变化"之间的产品定位**（**「产品拍板」**）：
   - 书中指出固定地图会削弱二周目探索与玩法变化；《无限原野》既有固定的九省 31 郡与白石镇+5 村宏观设定，又有 `server-plugin/rules/gen/` 的程序化生成能力。未来是坚持"固定地理框架 + 每局程序化变动人物关系/物产丰缺/世道局势"，还是提供完全随机世界种子，以及是否允许资源极端短缺逼迫玩家改换生存策略，属于核心体验选择，需**「产品拍板」**。

#### 二、可复用
1. **"节点网络（Node-Based Network）+ 局部细化空间"的分层空间模式（`[PDF pp.117–118 / 书 pp.98–99]`）**：
   - 书中指出超大规模世界不必全盘铺满精细网格，可以按尺度拆分为宏观节点网络与局部独立组件。
   - **具体落点**：直接对症解决《无限原野》"白石镇 754 人推进已耗 10.5s/天、远期目标百万级人口"的伸缩死结——宏观九省 31 郡采用 `travel/`（`circle.mjs`/`position.mjs`）节点路径抽象，仅在玩家近域按需通过 `gen/materialize.mjs` 物化具体居民/建筑并接入**已存在但未接通的** `sim/sim-tiers.mjs` 分层降频模拟（**只修和接通现有模块，不新造架构层**）。
2. **"自顶向下宏观锚定 + 微观系统涌现"的双层职责切分（`[PDF p.116 / 书 p.97]`）**：
   - **具体落点**：用于理顺并瘦身 `place/region-bake.mjs`、`gen/residents.mjs`、`gen/sample.mjs`、`gen/worldgen-writeback.mjs` 与日常结算模块的边界——地貌、初始资源、人口基线自顶向下由 `world/` 数据表与确定性数学（`kernel/det-math.mjs`）一次烘焙，保证 `saveDigest` 逐字节一致；日常物价波动、供需缺口、人际关系与迁徙由 `economy/`、`body/`、`social/` 涌现运转。同时在烘焙/装配入口修好基础数据完整度（如解决 60+ 种食饮缺 `material` 导致第 6 天全城渴死的底层断链），而不是在运行时给"喝水"打特例补丁。
3. **以"跨系统连锁效应（Knock-on Effect）"设计精简 E2E 真实游玩验收（`[PDF p.120 / 书 p.101]`）**：
   - 书里用"玩家改动一个系统、在另一系统看到连锁反应"来定义系统型世界的成立。
   - **具体落点**：用于改造扩充目前极薄的 `tests/e2e/vertical-slice-smoke.test.mjs`，替代掉 `tests/` 里大量脆弱易碎、甚至按 bug 误差反算断言的孤立旧单测——以真实可玩动作链（从选出身出发，在白石镇进行基础动作、观察账本守恒、物价/体力/补给联动、连续演化多天无全城渴死且 `saveDigest` 确定性一致）直接验证闭环（贯彻**只删和修、不新增门禁工具**）。

#### 三、不适用/需警惕及理由
1. **警惕被"定性程序化生成"诱发新一轮横向大设计膨胀（最高风险）**：
   - **理由**：本章高度偏哲学与愿景，*Ultima Ratio Regum* 是作者个人耗时多年的极客实验项目，文中**完全没有给出工程成本、数据表规模上限或性能预算**。而《无限原野》最痛的现实病根恰恰是"写了 35 卷 5.4 万行设计与 64 个规则模块，却一度只有 `act_choose_origin` 与 `act_wait` 2 个动作、满地 0 调用孤岛与 `E-ACT-WRITER-NOT-READY` 桩"。绝不能借本章之名再新增宗教生成、纹章生成、书封配色、语言生成等新模块或新设计卷；当前一切工作必须聚焦**删孤岛、修断链、补齐 `world/actions/core.json` 可玩动作并打通 `sim-tiers.mjs`**。
2. **警惕"纯开局静态生成（Worldgen）"思维，忽略持续动态模拟与严格守恒需求**：
   - **理由**：本章几乎全部篇幅都在讲"开局把世界生出来"，没有讨论生成之后百万级个体如何持续运转、资源如何双分录守恒（`economy/ledger.mjs`）、长程模拟如何不崩溃不渴死、以及存档如何确定性逐字节重放（`kernel/save.mjs`）。对《无限原野》而言，"生出一个大世界"远远不够，**"跑十天不饿死渴死且不卡顿"**才是第一生死线。
3. **警惕视觉游戏（ASCII/图形）经验直接搬进极简文字 RPG 造成文本过载**：
   - **理由**：*Ultima Ratio Regum* 能靠像素/ASCII 图形（如 `FIGURE 10.1` 的宗教器物）让玩家一眼扫过建筑、服饰、书封的细微审美差异；而《无限原野》是极简 Web 文字前端（`client/` 仅 473 行），如果强行把大量程序化生成的琐碎审美标签、陌生自造宗教词汇倾泻成文字段落，只会迅速压垮玩家阅读负荷。文字表达必须克制、只呈现对当前行动决策有意义的差异，且任何词库生成都不得触碰 `world/i18n/blocklist.zh.json` 原创屏蔽红线。
4. **警惕 AI 协作落地文化细节时踩"硬编码红线"、越权写状态或催生新审查门禁**：
   - **理由**：书中举例的"某旧怨影响对话、某强族影响武器设计"在多 AI 轮班写码时，极易被写成针对某个特定村庄/任务的 `if/else` 特例分支（直接违反亮圳永久红线），或者被偷懒丢给 LLM 在叙述时现场编造（违反"规则引擎是唯一真相、LLM 不可写状态、不开 AI 也能完整游玩"的北极星），更不可为此在 `tools/accept/` 里新增"文化一致性检测器"或"定性覆盖率门禁"（严守**只许删和修，不新增门禁或审查层**）。

---

<!-- unit:u07 pages:126-137 -->

## 第 11 章：Puzzles（谜题）[PDF pp. 126–137 / 书 pp. 107–117]

> **作者**：Danny Day（QCF Design）  
> **版本与页码核对**：CRC Press 2017 第 1 版，正文覆盖 `PDF pp. 126–136 / 书 pp. 107–117`；`PDF p. 137` 为章节结束后的纯空白排版页（无文字及书页码）。此外，`PDF p. 131 / 书 p. 112` 原文存在一处拼写误差（`"if you attack then first"`，其中 `then` 实为 `them`），其余全文完整清晰无截断。

---

### 1. 本章具体在讲什么

本章以 2011 年 IGF 卓越设计奖得主、单屏益智肉鸽游戏 *Desktop Dungeons*（《桌面地下城》）的真实研发与两次公开迭代史为主线，系统探讨**如何在游戏设计中程序化生成“谜题”**，并重点解剖当游戏同时具有“隐藏信息”“不可逆决策”“深资源经济”与“永久死亡”特征时，传统谜题生成与可解性证明全部失效后，团队如何通过**基于真实游玩反馈的启发式叠加**来“生成玩家的希望”。

全文按“理论框架 → 通用生成方法 → 深度项目剖析 → 结语原则”分为五个部分：

1. **开篇引子（`PDF p. 126 / 书 p. 107`）**：介绍 *Desktop Dungeons* 的基本循环（操控一次性冒险者进入随机生成的单屏地牢，打小怪升级、击败 Boss、逃脱并典当 Boss 头颅以支撑靠珍奇标本剥制推动经济的王国）以及 2011 获奖、2013 发售、2015 大更的背景，引出“程序化谜题生成”这一独特命题。
2. **Procedurally Generating Puzzles（程序化生成谜题，`PDF pp. 126–128 / 书 pp. 107–109`）**：
   - 先界定谜题的形式化前提（确定的起始状态、目标状态、原子动作、内部全知但可对玩家隐藏部分状态）。
   - 提出 **Puzzle-Spaces（谜题空间）** 的四象限分类（Large/Small、Shallow/Deep），划清人类设计师与程序化算法各自擅长的边界。
   - 明确 **Desired Outputs（期望输出）** 的三大核心要求：**可解性（Solvability）**、**连续性（Continuity）**、以及非硬性但极有用的**确定性（Determinism）**。
3. **Puzzle Generation Approaches（谜题生成方法，`PDF pp. 128–130 / 书 pp. 109–111`）**：梳理四大通用路径及其适用空间与局限：
   - **Random Start State（随机起始状态）**（以 *Minesweeper* 为例，并指出其作为设计师灵感源的价值）；
   - **Backward from Goal State（从目标状态反向生成）**（以数学/找词谜题为例，要求动作双向可逆且只产单路径解）；
   - **Heuristics（启发式规则）**（以 *Minesweeper* 消不连续和 *Sudoku* 后置难度评估为例，说明淘汰状态与启发式如何提质提速）；
   - **Extra Bonus: Permutations（置换/转置）**（基于已有合法谜题扩充池子，但不能无中生有且需防样本太小导致套路化）。
4. **Desktop Dungeons, the Puzzle Roguelike & Player Hope as a Resource（《桌面地下城》深度案例与“作为资源的玩家希望”，`PDF pp. 131–136 / 书 pp. 112–117`）**：
   - 先剖析本作的两面性：为何“更像谜题”（20×20 单屏、静止敌人、高度确定性与 100% 伤害预测、将战争迷雾/未探索格转化为回血回蓝资源），又为何“更像肉鸽”（永久死亡、紧贴绝望线的 10 分钟高压体验、万物互换且伴随多重副作用的直觉型资源经济模拟）。
   - 接着提出本章最核心的洞察——**玩家希望是一种资源**：玩家极易误判早期局势，若游戏真的存在“开局即无解”的地牢，就会给玩家的挫败感提供“游戏不公平”的口实，彻底摧毁来之不易的乐观心流。
   - 随后详细拆解为何常规可解性保证手段（靠规则自动保证、目标反向生成、编写求解器 AI 验证）在本作中全部行不通；回顾 48 小时原型的粗暴生成流程与“高阶怪堵门”死局；进而完整展示团队在一年周更 Beta 中如何逐层叠加三套启发式（高阶怪最小距离 → 发现胜率反降 → 低阶怪主动卡位聚集 → 低阶实用符文反向靠拢起点）及元游戏“战前准备”，并用无启发式对照组 *Doubledoom* 与 500 期全通的每日挑战数据验证其成效。
5. **Conclusion（结语，`PDF p. 136 / 书 p. 117`）**：浓缩为“先理清谜题空间、从朴素方案起步、借烂谜题理解空间、优先做宽覆盖+裁剪而非窄算法硬凑多样性”四条行动纲领。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **谜题的状态机假设与内外信息差** `[PDF p. 126 / 书 p. 107]`
   - 谜题具备确定的起始状态与终点/目标状态，玩家通过原子动作（atomic actions）推进状态转移。
   - 关键区分：游戏可以对玩家隐藏或部分展示状态，但系统内部必须完全掌握全局状态（`"the assumption is that the entire state is known internally"`）。

2. **谜题空间（Puzzle-Space）的四维定义** `[PDF p. 127 / 书 p. 108]`
   - 谜题空间是由一套玩法规则可能涌现出的所有谜题构成的抽象集合，按两个轴线划分：
     - **Large（大） vs. Small（小）**：不同起始状态与目标状态的数量多还是少；
     - **Shallow（浅） vs. Deep（深）**：单个起始状态是否只对应唯一目标状态（浅），还是单个起始状态存在多个可行目标状态，或反之亦然（深）。

3. **算法与人类设计师的天然边界（警惕误用 PCG）** `[PDF p. 127 / 书 p. 108]`
   - 算法擅长在**大型且相对均匀（large and reasonably uniform）**的谜题空间中产出“同一主题的变体”（`"variations on a theme"`）。
   - **红旗警告**：人类擅长处于谜题空间光谱**两端极端**的作品——靠新奇反转、设定或表现力取胜的**一次性谜题（one-shot puzzles）**必须有人类介入，是程序化生成的糟糕目标；而在极庞大或极深的空间里，纯算法生成只会产出**无聊且雷同**的谜题，往往需要人类从中精挑细选（cherry-pick）具备幽默感或新奇价值的目标状态。

4. **生成器的核心工作是“修剪与分区采样”** `[PDF p. 127 / 书 p. 108]`
   - 程序化谜题生成器的主要职责，往往是把过大的谜题空间**修剪（trimming down）**为沿易于随机化的轴线彼此区分的子集；完整游戏通常需要多种谜题类型，要么配置多个覆盖不同区域的生成器，要么用参数在空间中移动采样点。

5. **第一生成铁律：可解性（Solvability）即尊重玩家时间** `[PDF p. 127 / 书 p. 108]`
   - `"Without a goal, you're not generating puzzles and you're certainly not respecting the player's time."`（没有可达目标，你根本不是在生成谜题，也绝没有尊重玩家的时间。）生成器至少必须保证存在一条通往目标的路径。

6. **第二生成铁律：连续性（Continuity）而非仅“技术上有解”** `[PDF p. 128 / 书 p. 109]`
   - 连续性指玩家能沿着游戏规则、通过原子动作一步步推向目标，而非被迫靠无逻辑脑洞或纯猜测跳过断层。
   - **重要澄清**：连续性与“深谜题空间（多解）”并不矛盾——在单路径迷宫中随机拆几堵墙制造多条通路依然是连续的；但若拆掉大片相邻路径与墙壁使穿越规则失效，就会沦为不连续。相反，在以演绎推理为核心的数独中，出现多解反而构成不连续，因为玩家在某个节点必须任意猜测而无法推理。

7. **确定性（Determinism）是高价值工程杠杆** `[PDF p. 128 / 书 p. 109]`
   - 虽非生成可行谜题的硬性前提，但确定性生成器能大幅加速调试（speed debugging）、允许玩家重玩同一局，更是共享“每日谜题”（shared "daily" puzzles）的基石（并指向第 12 章详述）。

8. **四大生成范式的前提与盲区** `[PDF pp. 128–130 / 书 pp. 109–111]`
   - **随机起始状态**：适合以“渐进揭示信息”为主、较深且只有 1–2 个分化轴的空间；前提是规则本身自动保障可解与连续；即使生成出不可玩的状态，也能作为设计师的“意外灵感库”（`"serendipitous new arrangements"`）供手工打磨。
   - **从目标反向生成**：天然保可解与连续，但**只能生成单路径解**；要求动作**双向可逆**（常规游玩不可引入新信息），且需记录历史状态防环路或捷径；只适合**浅空间 + 高信息透明度**的游戏。
   - **启发式规则**：比纯数学求解更快产出更丰富有趣的谜题，常以“淘汰状态（disqualification states）”或“后置筛选+分档缓冲”实现。
   - **置换（Permutations）**：无法从零造题，且必须建立在足够大的合法题库样本之上，否则玩家一眼看穿规律后会觉得套路化（formulaic）。

9. **把枯燥机制反转为稀缺资源，并让计算结果“直觉化”** `[PDF p. 131 / 书 p. 112]`
   - *Desktop Dungeons* 颠覆传统肉鸽枯燥的自动探索，把“未探索的战争迷雾（黑格）”做成核心回复资源，使“何时、何地、如何探索”每一步皆成决策。
   - 当精细数学造成玩家负担时，不一定要阉割底层规则，而是持续改造 UI，让计算出的精确事实变得**直觉可把握**（`"make calculated truths instinctively graspable"`）。

10. **“紧贴绝望线”与直觉型资源经济** `[PDF pp. 131–132 / 书 pp. 112–113]`
    - 永久死亡虽常与纯谜题相悖，却赋予肉鸽无与伦比的紧张感与叙事张力；设计上要死死贴着绝望线走（`"riding that desperation line really hard"`），让玩家整局觉得要输，直到突然绝境翻盘。
    - 当一切货币（HP、MP、经验、黑格、金币、道具、神祇、虔诚度、转化点、背包格）彼此互换且动作带有多重副作用时，玩家必须在直觉层面感受经济系统，而非纯靠死算。

11. **玩家希望是核心资源；极少数真无解局会毁掉全部公平感** `[PDF pp. 132–134 / 书 pp. 113–115]`
    - 玩家在早期几乎总是**错误诊断**自己的败局（`"players are generally completely wrong when they diagnose an early defeat"`），因为他们尚未发掘出资源经济的隐藏效率；但只要系统真的有可能产出无解局，玩家就会把自己面对高难可解局的挫败合理化为“游戏不公平”。
    - **经典设计铁律**：`"When a player dies in a run, they need to feel that they could have done better, not that their attempt was pointless from the start."`（当玩家在一局中死去时，他们必须觉得自己本可以做得更好，而不是觉得这次尝试从一开始就毫无意义。）

12. **统计式启发式胜过昂贵且定义不清的求解器 AI** `[PDF pp. 133, 135–136 / 书 pp. 114, 116–117]`
    - 在隐藏信息多、动作分支爆炸的深空间里，强写一个会玩游戏的 Solver AI 来逐局验证可解性既超出预算与工期，也难以界定“多少条真正不同的解才算够好”。
    - 实务上不一定要数学 100% 证明无解概率为零；通过贴合资源经济的启发式把坏局压到统计可忽略水平，再以对照组与真实玩家通关数据检验，即可成功重建玩家信心。

13. **两大终极实践法则（结语金句）** `[PDF p. 136 / 书 p. 117]`
    - **从朴素方案起步，向坏谜题学习**：`"It's usually best to start with a naïve approach: learning what makes a bad puzzle is just as important as producing good ones while you're starting to explore a new puzzle-space."`（先用朴素方法起步，弄清什么造就烂谜题与造出好谜题同样重要，理解需求与玩家局限后再逐层叠加启发式。）
    - **宽覆盖 + 裁剪 > 窄算法强造变化**：`"A system that covers more of your puzzle-space is always preferable to one that is incredibly specific: it's easier to prune out undesirable puzzles than it is to coax an overly specific algorithm to produce variety."`（覆盖更大谜题空间的通用系统永远优于极度特化的算法：裁掉坏结果比逼一个过窄的算法产出多样性容易得多。）

---

### 3. 书里给的具体做法、步骤与案例

#### （一）通用谜题生成方法与经典游戏案例

| 方法 | 具体操作步骤/机制 | 正面/经典案例 | 反例或局限 |
|---|---|---|---|
| **随机起始状态** `[pp. 128–129 / 书 109–110]` | 直接按规则随机排布已知元素，依赖规则本身保证后续可解与连续；也可故意不管可玩性，专门输出给设计师挑灵感。 | **扫雷（*Minesweeper*）**：随机布雷即可开玩，第一步后大多连续。 | 扫雷开局未翻格、以及被地雷完全包围的非雷“封闭口袋（pockets）”处会陷入必猜（不连续）。 |
| **从目标反向生成** `[p. 129 / 书 110]` | 1. 生成合法目标状态；2. 随机反复撤销双向可逆的原子动作至目标复杂度；3. 记录路径历史状态，发现重复状态（环路/捷径）立即回避或回滚。 | **数学谜题、找词谜题（Word search）**：先安放目标单词，再用随机字母填满海洋。 | 只能产出单路径解；不能用于动作引入新信息或信息不透明的深空间游戏（在 *Desktop Dungeons* 中验证失败）。 |
| **启发式规则（含淘汰与后置评分）** `[pp. 129–130 / 书 110–111]` | 将领域经验写成淘汰状态（触发即重做某步或重来）或后置难度评估器。 | **扫雷防必猜三法**：① 记录玩家首点习惯并保证随后 X 局该处无雷；② 提示必安全首步或开局自动代点揭示信息最少的一格；③ 检测到不连续踩雷时动态移雷到不违背已揭示信息的格。<br>**数独（*Sudoku*）**：用求解器按解题技巧权重做后置难度评级，达标才输出，未中目标难度的旧题存入对应难度缓冲区（buffers）避免浪费。 | 纯数学生成太慢或太枯燥；不设缓冲直接丢弃会造成重复计算浪费。 |
| **置换（Permutations）** `[p. 130 / 书 111]` | 在保持可解性与连续性的前提下，对已有合法起始状态中的元素进行转置/互换。 | 对现成有效谜题做对称、符号或行列等价变换以扩充题池。 | 不能从零生成；母本样本量过小时玩家会看穿规律觉得公式化。 |
| **不连续反例** `[p. 128 / 书 109]` | — | — | ***Gabriel Knight* 猫毛假胡子谜题**（违背常识逻辑的无厘头跳步）；**多解数独**（推理链断裂被迫盲猜）；**拆墙过多的迷宫**（穿越动作失去意义）。 |

#### （二）*Desktop Dungeons* 地牢生成的完整演进步骤（实战案例）

1. **阶段 0：48 小时原型“最脏最快”基线流水线** `[PDF pp. 133–134 / 书 pp. 114–115]`
   - 步骤 1：不断清除成条墙壁，直到形成足够面积的连通可行走空间（walkable contiguous space）；
   - 步骤 2：在地图上随机放置怪物（单张 20×20 地牢最多 40 只，含 Boss）；
   - 步骤 3：在剩余空位放置拾取物（pickups）与可交互物件；
   - 步骤 4：放置玩家起点，并清空起点周围 3×3 范围的墙；开局。
   - **暴露出的致命问题**：虽然大多数时候意外地好玩，但确实会出现高级怪堵死出生通道的绝境——从资源经济看，即“获取经验所需的血/蓝代价超过低级玩家承受上限”。

2. **阶段 1：排除三条行不通的传统路线** `[PDF p. 133 / 书 p. 114]`
   - 不能靠规则保可解（战争迷雾隐藏信息 + 不可逆选择）；
   - 不能反向生成（动作空间过大，单路径解玩家几乎不可能推出来）；
   - 不做求解器 AI 校验（难以定义“多路径多样性达标线”，且开发成本与工期扛不住）。

3. **阶段 2：在一年周更 Beta 中逐层叠加三套轻量启发式 + 元游戏兜底** `[PDF pp. 134–135 / 书 pp. 115–116]`
   - **启发式 1（高等级怪最小出生距离）**：若高等级怪刷得离玩家起点过近，则不断重掷坐标直到超过最小距离阈值。刻意**不设最大距离**（低级怪仍可刷远处），以保留玩家自由支配探索资源的空间；起点周围因此略微变空，反而让拾取物更易触及，团队刻意保留了这一有益副作用。
   - **反直觉的真实数据教训**：加上启发式 1 后，卡死问题减轻，但 **Beta 玩家胜率反而下降了**！排查发现：起点附近怪太少，玩家直接绕过低级怪满地图找拾取物，白白耗光了本应用于战后回血回蓝的黑格探索资源。
   - **启发式 2（低级怪主动卡位聚集）**：针对上述数据反转，让低级怪在随机刷新点附近搜寻能够阻挡通道的邻近格（clustering mechanic），甚至多只怪物“协同封锁（cooperatively block）”较宽通路。结果既保留了原版“必须先打一两场小仗才能出路”的节奏（引导玩家学会用探索回血），又把堵门者从 5 级以上怪降成了 1–2 级怪。
   - **启发式 3（低级实用法术符文反向近距偏置）**：让低等级即可发挥小而实用价值的特定符文（glyphs）采取与高等级怪相反的距离策略——偏向刷在起点附近，赋予低级玩家法力消耗渠道和额外破局手段。
   - **地形多样性 + 元游戏补充**：增加多种地形生成方法丰富宏观格局，并在正式版加入允许玩家付费带道具进图的“战前准备（preparations）”系统，提高资源效率并附带化解封堵的弹性。

4. **阶段 3：无需 Solver 的双重实证验证** `[PDF pp. 135–136 / 书 pp. 116–117]`
   - **自然对照组（*Doubledoom*）**：游戏专门保留了一个禁用所有怪物定位启发式的致敬关卡 *Doubledoom*，并明确警告可能无解。上线后所有关于“不公平开局”的论坛投诉，老玩家一问“你打的是不是 Doubledoom”，答案迄今 100% 是“是”。
   - **大规模共享种子采样**：每日地牢挑战上线后的 **500 期种子图**，每一期都至少有 **32 名玩家通关**，哪怕最变态的图也未出现真正无解局，正式版评测彻底消除了 Alpha 时代频现的“不公平地牢”差评。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### （一）可借鉴
1. **“从朴素方案起步 + 高频真实游玩迭代 + 按数据逐层叠启发式”的研发节奏**
   - 《无限原野》当前最尖锐的矛盾是“35 卷先期设计、64 个规则模块”与“一度只有 2 个可执行动作、754 人跑第 6 天全城渴死”之间的严重失衡。Danny Day 强调先用最简原型跑通真实游玩，在“弄清什么造就烂局”之后才逐层加启发式——连经验老道的团队加完第一条合理启发式（高阶怪离远点）都能把玩家胜率搞降，说明靠纸面推演设计复杂系统必然失真。我们应把重心放在先跑通白石镇+5村的真实游玩闭环（扩充 `world/actions/core.json` 的真实通用动作、打通 `sim-tiers.mjs` 与饮食资源链），再根据实玩暴露的死局修规则，而非继续先期画大饼。
2. **“玩家希望作为资源”与开局/世界生存可解性（防“系统堵死”）**
   - `feat/s2-n1` 第 6 天全城 754 人渴死（因 60+ 种食饮缺 `material`），在体验上与 *Desktop Dungeons* 的“开局 5 级怪堵门”完全同构：都是资源经济链条断裂导致的**无解起始状态**。哪怕世界里 95% 的区域正常运转，只要出现少数因数据缺失或出生分布畸形导致的“必死局”，玩家就会丧失对“规则公平、努力有解”的信任。应把“出生片区/聚落基础生存资源（水、食、低门槛谋生渠道）的可达性”视为世界生成层面的底线体验。
3. **“把计算真相直觉化”与动作后果可预期性（连续性）**
   - 本书提醒：规则底层可以高度确定且精细，但若呈现层让玩家被迫盲猜（不连续），或数学负担过重，就会破坏体验。对应到 `client/`（`app.mjs`、`labels.mjs`、`layout.json`）及未来的可选 LLM 叙述层：在保持“规则引擎是唯一真相”前提下，需要让玩家在行动前能通过清晰的世界内线索/状态反馈把握风险与资源交换代价（避免《狩魔猎人》式无厘头跳跃或全黑盲猜）。
   - **【产品拍板】**：《无限原野》作为高自由度修仙文字 RPG，对行动后果/消耗/风险的展示应有多透明？是偏向 *Desktop Dungeons* 式的精确数值预告，还是只给世界内定性直觉提示（如“体力将尽”“此地灵气狂暴”）？需要产品拍板。
4. **“宽覆盖 + 裁剪”原则高度契合亮圳“不准硬编码”红线**
   - 作者结语“覆盖更广空间的通用系统 + 规则层裁剪，永远优于高度特化的算法”，本质上和本项目“禁止为单个意图/单一情境写特例分支，修复必须落在规则层、原语层或数据表”一脉相承。未来生成白石镇及九省 31 郡的聚落、事件、奇遇时，应依赖 `server-plugin/rules/gen/`（`sample.mjs`、`residents.mjs`、`materialize.mjs`）和 `place/region-bake.mjs` 的通用分布约束与 `world/` 数据表，而非针对单个村庄或单个任务写死脚本。

#### （二）可复用
1. **基于通用属性/距离偏置的轻量世界生成启发式（落在规则层与数据表）**
   - *Desktop Dungeons* 的“按等级/功能属性对空间分布施加距离或聚集偏置”可以直接抽象为通用原语，用于 `server-plugin/rules/gen/`（`residents.mjs`、`materialize.mjs`、`sample.mjs`）和 `server-plugin/rules/place/`（`region-bake.mjs`、`zone.mjs`）的世界装配阶段：
     - 例如通过 `world/geo/` 与 `world/people/` 的通用供需/阶层/危险度参数，约束聚落周边的水源、基础口粮、低门槛生计与高危妖兽/险地的空间分布梯度，既不硬编码“某村必刷某井”，又能自然防止新手出生点被高危实体堵死或陷入全镇渴死的资源断层。
2. **“确定性种子 + 实玩抽样”复用现有内核能力**
   - 本书强调确定性生成器在调试复现与共享同局体验上的巨大价值。本项目 `server-plugin/kernel/det-math.mjs` 与 `save.mjs`（`saveDigest` 逐字节一致）已经具备确定性底座，完全可以直接复用：
     - 用少量固定种子的 E2E 真实推演（类似 `tests/e2e/vertical-slice-smoke.test.mjs`，跑通白石镇 N 天存活、基础温饱与核心动作循环）替代脆弱的微观单测断言，既复现问题极快，又符合“以真实游玩验收为准”。
     - **【产品拍板】**：未来是否开放“共享世界种子”（类似每日挑战/同种子开局）或允许玩家基于同种子回档重试？需要产品拍板。
3. **“反向生成 / 置换 / 随机灵感”在后续轻量玩法子系统中的按需选用**
   - 若未来在 `world/rules/` 中扩展阵法、机关、丹方推演、遗迹探索等局部子系统，可直接按本章四象限选型：浅空间透明规则（如简单阵法/机关）可用“从目标反向生成”；信息渐进揭示类（如勘探/寻宝/查案线索分布）可用“随机起始状态 + 通用启发式”；大世界奇遇种子则可用随机起始状态给创作者提供数据表灵感。
   - **【产品拍板】**：若世界内存在高危秘境或极端天灾事件，是否允许像 *Doubledoom* 那样明确存在“可能无解、需提前预警”的绝境，还是全盘要求通过启发式保障凡人/低阶修士亦有逃生或破局余地？需要产品拍板。

#### （三）不适用/需警惕及理由
1. **警惕借“保证可解性”之名新建静态求解器、校验层或重型门禁（严守 2026-11-29 红线）**
   - 本章虽讨论了 Sudoku 求解器与“淘汰重掷状态”，但连 *Desktop Dungeons* 这种仅 20×20 单屏的纯益智肉鸽都明确放弃了编写 Solver AI 去证明可解性——因为成本过高、多解标准难以定义。
   - 对《无限原野》这种九省 31 郡、百万人口级、多主体开放式模拟文字 RPG 而言，去写“全图可解性静态审查器”或新增门禁（`tools/accept/` 曾膨胀至 5.9 万行且正在 `SLIM-1B` 瘦身清理中）更是绝对灾难，且直接违反亮圳**“只许删和修，不新增门禁或审查层”**的硬规矩。正确的做法是直接修补底层缺失的数据（如补齐食饮 `material`）与规则层的通用生成分布，用真实游玩与少量确定性 E2E 跑通来检验，绝不新搭审查官僚层。
2. **“单一目标状态 / 浅空间反向生成”不适用于《无限原野》主世界**
   - 《无限原野》是“世界上最自由的文字 RPG”，没有预设的唯一“通关 Boss 头颅”作为终局目标，属于极深、极宽、开放式的世界模拟（更接近沙盒生态而非封闭单局谜题）。强套“固定起点→固定终点→反向撤回原子动作”的纯谜题范式，会扼杀玩家自由度与涌现叙事，甚至倒退回传统固定剧本 RPG。
3. **警惕“为了防不连续而暗中篡改世界真相”（如扫雷动态移雷）**
   - 本章提到扫雷有一种启发式是在玩家陷入必猜踩雷时“暗中把雷移到别处”。这一做法在《无限原野》中**严格不可用**：本作北极星要求“规则引擎是唯一真相、钱物守恒（`economy/ledger.mjs` 双分录账本）、因果有来源事件、确定性重放”。事后暗改已生成的世界状态来哄玩家，会直接破坏账本守恒、因果追溯与确定性重放；一切体验修正必须发生在**事前生成分布与规则设计**上，而非事中作弊改态。
4. **警惕把“紧贴绝望线的 10 分钟肉鸽高压”盲目照搬到长线修仙模拟**
   - *Desktop Dungeons* 靠永久死亡和 10 分钟短局的高压绝望感制造爽点；但《无限原野》是持续演化的长线修仙生活与冒险世界，NPC 有日常作息与关系网络。若让玩家与普通居民天天“走刀锋、一步错全城死”，就会变成让人精疲力竭的生存酷刑而非自由修仙世界。高压资源博弈只宜作为局部险地/渡劫/秘境的可选节奏，不应成为全世界的默认常态。

---

<!-- unit:u08 pages:138-151 -->

## Chapter 12: Procedural Logic（PDF pp. 138–151 / 书 pp. 119–132）

> **作者**：Ben Kane（Independent）  
> **核心案例**：《Keep Talking and Nobody Explodes》（简称 KTaNE）

---

### 1. 本章具体在讲什么

本章是一篇围绕合作拆弹游戏《Keep Talking and Nobody Explodes》展开的深度工程与设计案例研究，核心探讨了一个非常规但极具启发性的问题：**除了地形、模型和每局随机状态之外，“游戏规则逻辑本身”也可以通过程序化生成来构造**，借此在模糊代码与数据边界的同时，严格保证游戏执行逻辑与外部静态文档的绝对同步。

全章按“游戏背景与设计北极星 → 常规 PCG 用法 → 非常规的程序化逻辑及其动机 → 从简到繁的规则生成方法 → 基于试玩迭代的生成器优化 → 规则列表的收束机制 → 总结”的脉络展开，具体各节内容如下：

1. **引言与 Background（PDF pp. 138–139 / 书 pp. 119–120）**：先界定本章定位——并非要读者照搬方案，而是展示**设计目标如何塑造程序化生成方案**。随后介绍 KTaNE 的非对称玩法：只有拆弹手（Defuser）在玩电子游戏并看到随机生成的炸弹（电线、按钮、符号、指示灯、标签、序列号等），而掌握解法的专家（Experts）只能查阅一份与游戏完全离线、可打印的静态手册（`www.bombmanual.com`）。游戏乐趣全部落在玩家之间的口头沟通上，因此全章确立了唯一的评价标尺：**促进有趣的沟通（fostering interesting communication）**，让玩家需要对话、嘴瓢、困惑并犯错。
2. **Usual Approach to Procedural Generation（PDF pp. 139–140 / 书 pp. 120–121）**：先交代玩家明显能感知的两层传统 PCG——（1）单局炸弹与各谜题的状态随机化（电线数、颜色、符号、灯、电池等），保证重玩性；（2）更高层的“任务（missions）”生成，在 14 种难度与耗时各异的谜题中用人工限定的子集与参数范围组合炸弹，既保持方差又维持可控难度曲线。
3. **A Different Application: Procedural Logic（PDF pp. 140–141 / 书 pp. 121–122）**：引出玩家看不见的深层 PCG——**游戏规则本身的程序化生成**。解释了表面矛盾：既然手册是静态印刷品、游戏发布时必须用**固定随机种子（fixed random seed）**锁定规则，为何还要程序化生成？答案有二：一是**面向未来**（防止核心玩家背板，日后可换种子发布新手册变体并兼容旧版）；二是**最主要的工程动机——确保手册与游戏代码绝对同步**。团队用数据驱动方式生成一份单一规则数据，同时喂给游戏运行引擎与手册排版模板（Figure 12.1）。
4. **How the Rule Logic Is Generated（PDF pp. 141–145 / 书 pp. 122–126）**：按复杂度递增，拆解了三类谜题的规则生成方式：
   - **Trivial Case（摩尔斯电码）**：单词表到频率的简单随机映射（Figure 12.2），并反思为何不该过度设计。
   - **Countable Problems（复杂线路）**：状态数可穷举（4 个布尔属性、$2^4 = 16$ 态的四集合韦恩图，Figure 12.3），但通过引入依赖炸弹额外信息的条件解法池并加权抽取，来增加沟通深度。
   - **Not So Trivial: Procedural Logic（电线谜题）**：3–6 根电线×5 种颜色产生数万种状态，无法穷举查表，遂转向类自然语言的规则列表（Figure 12.4）。详细解剖了规则（Rule）的二元组成（Figure 12.5）：是非题谓词 **Query**（Figure 12.6，含参数化文本模板与游戏求值函数）+ 可执行动作 **Solution**（Figure 12.7，含动作文本与执行函数）。
5. **Improving the Process（PDF pp. 146–148 / 书 pp. 127–129）**：展示如何基于真实试玩倾听玩家沟通，迭代出“更好”的规则：
   - **Better Queries**：引入复合查询（Compound Queries）并与简单查询混搭，避免玩家一路答“否”；引入查询上下文标签（Query Contexts），区分炸弹级与谜题模块级查询，防止多谜题退化为单一全局问答。
   - **Better Solutions**：在不破坏“动作唯一明确”的前提下，为解法引入轻量条件逻辑（如“剪最后一根红线”），并利用 Query 为真所蕴含的前提事实来动态扩充合法的 Solution 候选池。
6. **Rigging the Deck: Random That Feels Good（PDF pp. 148–150 / 书 pp. 129–131）**：讨论“纯随机往往手感不好”，给出三项实战工程对策：
   - **加权抽取与动态降权**：选中某 Query 后调低其（及同类组）权重而不彻底移除，既提升多样性又故意保留罕见例外以打破玩家惯性；必要时也可正向加权强化特定挑战（如记忆谜题多引用早期阶段）。
   - **Dealing with Degenerates（处理退化案例）**：以词表首项即命中为例，说明强行在生成算法中消灭退化会被玩家识破套路，反而不如在整体谜题设计层面用多张表来消化。
   - **Avoiding the Impossible（规避矛盾规则）**：对比“生成后穷举验证（状态达数十亿，不可行）”与“构造期按维度互斥剔除候选池”，坦然接受保守剪枝牺牲少量合法组合，转而用新增查询类型来换取多样性。
7. **Putting It All Together（PDF p. 150 / 书 p. 131）**：收束整张规则列表的结构保障——**明确的优先级顺序**（多条满足时仅第一条生效）+ **末尾无条件 `otherwise` 兜底规则**（保证覆盖全空间且防止规则表膨胀）+ **按特异度（Query 数量）从高到低排序**（制造查询梯度，避免频频直接掉入兜底）。
8. **Conclusion（PDF p. 151 / 书 p. 132）**：重申即使多样性不向终端玩家暴露，PCG 仍是极佳的开发期内容生产工具；核心结论是所有 PCG 复杂度必须服务于游戏设计目标，警惕过度工程，“做程序化生成很有趣，但把游戏发出去更有趣”。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **游戏逻辑本身也可作为数据来程序化生成，借此模糊代码与数据的边界** `[PDF p.138 / 书 p.119]`  
   - 原话：`"The content we generate is not the models or the environment or even the game state (though we do that too!), but rather the game logic itself. Throughout development, we relied on the generation of data to rigorously enforce the rules of the game while blurring the line between code and data."`  
   - 阐释：PCG 的对象只受限于团队对数据的建模能力（参见结论 `[PDF p.151 / 书 p.132]` `"The content you create is limited only by your ability to model the data"`），逻辑规则同样可以被数据化并程序化产出。

2. **不要照搬案例，要从自身设计目标出发塑造 PCG 方案** `[PDF p.138 / 书 p.119]`  
   - 原话：`"It's unlikely that this will be an appropriate solution for your game, because your game will inherently be facing different design problems. Instead, read about how our design goals were used to shape our application of procedural generation and consider how your own goals should influence your approach."`  
   - 阐释：方法本身没有绝对优劣，决定采用何种生成策略的永远是具体游戏的设计问题与目标。

3. **确立单一核心评价标尺，一切设计决策向其看齐** `[PDF p.139 / 书 p.120]`  
   - 原话：`"The communication is where the fun lives, and all of our design decisions are made in favor of fostering interesting communication. Players should be placed into situations where they need to talk with each other, trip on their words, get confused, and make mistakes. We use this singular focus to evaluate design throughout the rest of this chapter."`  
   - 阐释：对 KTaNE 而言，连“困惑、嘴瓢、犯错”都被明确归为正向体验；有了清晰的单一聚焦，后续才能够判断哪项算法复杂度值得加、哪项应该果断放弃。

4. **纯随机组合无法保证难度曲线，需用人工参数化子集（missions）框定方差** `[PDF pp.139–140 / 书 pp.120–121]`  
   - 阐释：14 种谜题的耗时与难度差异很大；若完全随机组合，难度会剧烈震荡且玩家可能永远遇不到精妙组合（如长时记忆题叠加即时注意力题）。通过人工框定子集与宽泛参数，兼得重玩方差与可控难度曲线。

5. **开发期用 PCG 生成内容、发布时用固定随机种子锁定，是一种正当且高效的用法** `[PDF pp.140, 151 / 书 pp.121, 132]`  
   - 原话：`"To make this work, the game shipped with a fixed random seed. That is, the game procedurally generates its rules, but always does so in the same way..."` `[PDF p.140 / 书 p.121]`；`"Procedural generation can be a valuable tool during development for content creation, even if that variety isn't exposed to the end user."` `[PDF p.151 / 书 p.132]`  
   - 阐释：PCG 不必非要在运行时给玩家呈现无限变化；开发期辅助产出 + 固定种子锁定，既满足静态手册同步的硬约束，又为日后刷新规则、推出手册变体（future-proofing）留好后路。

6. **单一数据源（Data-Driven Single Source of Truth）是杜绝“规则文档与代码逻辑漂移”的根本手段** `[PDF p.141 / 书 p.122]`  
   - 原话：`"We discovered early on that creating a manual, well, manually is an extremely error-prone process, and the results are difficult to verify."` / `"The key here is that both the manual and the game would be working from the same data, and thus we could have some assurances that the two would be in sync"`  
   - 阐释：在频繁迭代与频繁对外试玩期间，手工维护规则说明与代码两套东西极易出错且难以核对；把规则存为同一份数据，由模板渲染手册、由引擎直接执行，从结构上消除不同步。

7. **警惕过度设计（Overdesign）：够用即止，不要为纸面复杂度买单** `[PDF p.142 / 书 p.123]`  
   - 原话：`"It's worth noting that we could have overdesigned the solution here and tried to take into account how similar the Morse code representations of words would be in order to cause more difficulty. In practice, we found that players had ample difficulty communicating already, and our design goals would not be better served by increasing complexity."`  
   - 阐释：必须拿真实玩家的表现校准算法；如果玩家在简单规则下已达到目标体验，继续堆砌精巧算法只会徒增维护负担。

8. **静态印刷的规则文本，可以通过引用动态世界/对象属性产生动态玩家行为** `[PDF pp.142–143 / 书 pp.123–124]`  
   - 原话：`"Despite being a fixed instruction (i.e., something that can be printed in a manual), it will result in dynamic player behavior based on the particular properties of the randomly generated bomb."`  
   - 阐释：即使规则本身是静态固定的（如韦恩图里的条件解法“若电池超过两个则剪”），只要指令把行动条件锚定到随机局内状态，就能激发丰富的动态交互。
   - *文本勘误注明*：原文 `[PDF p.142 / 书 p.123]` 文本层中 `"set-set Venn diagram"` 为印刷/OCR 重复字（上下文紧接着写明 `four-set Venn diagram`）；同页 `24 = 16` 为 PDF 文本提取丢掉上标所致，原文数学含义为 $2^4 = 16$。

9. **规则即“逻辑谓词（Query）+ 可执行动作（Solution）”，且二者必须各自同时封装“人类可读文本”与“机器执行逻辑”** `[PDF pp.144–145 / 书 pp.125–126]`  
   - 原话：`"We call each of these statements a rule. It's a logical predicate (a query of the puzzle's properties) paired with an actionable solution."` `[PDF p.144 / 书 p.125]`  
   - 阐释：当状态空间膨胀到数万级而不可穷举时，用“参数化谓词 + 动作”的可组合规则替代穷举查找表，每条规则只覆盖一小块状态空间，多条合起来覆盖全空间。

10. **追求“有趣的沟通”而非单纯“更多的沟通”，简单查询与复合查询必须混搭** `[PDF p.146 / 书 p.127]`  
    - 原话：`"Our goal is to have interesting communication and not just more communication, so the rule generation follows accordingly."`  
    - 阐释：复合查询覆盖面小、命中率低；若全是复合查询，玩家反复回答“否”会枯燥乏味。必须控制复杂度梯度与命中节奏。

11. **防止多子系统退化为同一个全局查询，但要清醒权衡生成器新增元数据的维护成本** `[PDF pp.146–147 / 书 pp.127–128]`  
    - 原话：`"Like many improvements, this is not without cost. A more complex rules generator takes longer to implement and maintain, so any such addition should be weighed carefully."` `[PDF p.147 / 书 p.128]`  
    - 阐释：为区分全局（bomb specific）与局部（puzzle specific）查询而引入元数据标签会抬高实现与维护成本，每项改进都必须过成本收益关。

12. **只要结果无歧义地对应唯一动作，就可以在解法中引入轻量逻辑，并由谓词蕴含信息保障其合法性** `[PDF pp.147–148 / 书 pp.128–129]`  
    - 原话：`"As long as a solution unequivocally corresponds to one and only one action, it will work within our rule framework."` `[PDF p.147 / 书 p.128]`  
    - 阐释：当 Query 为真能逻辑蕴含某些前提事实（如“红线 > 2 根”蕴含“必有红线”），就能安全解锁与之呼应的动态解法（“剪最后一根红线”），既增加变化度又增强规则内聚感（more cohesive）。

13. **“纯随机”往往体验不好；通过动态加权调节分布，且刻意保留罕见例外比彻底禁止重复更有戏剧性** `[PDF p.148 / 书 p.129]`  
    - 原话：`"We realized that truly random rules were undesirable. Instead, we found we got better results by weighting our selections."` / `"We could opt to simply remove the option from the pool altogether and prevent any sort of repetition, but we found that having rare exceptions was actually beneficial."`  
    - 阐释：降权避免单调重复，同时保留极小概率的例外，防止玩家过度安逸或摸透死规则；正向加权同理，鼓励理想挑战但不写死。

14. **更复杂的程序化生成不是一切问题的解药，有时甚至会背离设计目标** `[PDF pp.148–149 / 书 pp.129–130]`  
    - 原话：`"Procedural generation alone won't be enough to solve this design problem."` / `"If we were to try to 'fix' this problem with a more involved procedural generation algorithm, we would actually be working against our own design goals. It's important to keep in mind that more sophisticated procedural generation is not the solution to every problem."`  
    - 阐释：强行在生成器里屏蔽“词表第一位即命中”的退化情况，反而会教会玩家直接跳过前半表；把它留给外层关卡/多表设计去消化，偶尔的秒解反而能赋予玩家掌控感（mastery）。

15. **面对组合爆炸，不要迷信“生成后穷举验证”，优先采用构造期简单粗暴的互斥剔除，并用内容多样性弥补保守剪枝** `[PDF pp.149–150 / 书 pp.130–131]`  
    - 原话：`"Bombs, and their puzzles, have randomly generated states with billions of possible combinations, so exhaustive testing is intractable."` `[PDF p.149 / 书 p.130]`；`"We could devise yet more sophisticated generation algorithms to prune invalid combinations more closely, but first consider if the results are worth the investment and complexity. In our case, the design goals of our game could be met with greater query diversity rather than trying to ensure that every last valid combination could be included."` `[PDF p.150 / 书 p.131]`  
    - 阐释：直接整类移除冲突查询虽然会误杀少数合法组合（如“多于 1 根蓝线且少于 5 根蓝线”），但远比写形式化求解器省心；与其榨干每个合法组合，不如多写几种新查询。

16. **“优先级有序 + 特异度降序 + 无条件兜底（otherwise）”三件套，既保证唯一解又不让规则表膨胀** `[PDF p.150 / 书 p.131]`  
    - 阐释：明确第一条命中生效、末尾配无条件兜底、按 Query 数量从多到少排列，不仅严格保证全状态空间有且仅有一解，还能形成良好的检查梯度；且适度触发的兜底会让玩家形成惯性，反衬出罕见规则的惊险感。

17. **全章压轴警句：程序化生成必须服务于设计目标与发货** `[PDF p.151 / 书 p.132]`  
    - 原话：`"Procedural generation is fun, but shipping a game is more fun. Always keep sight of your design goals and ensure that your procedural generation is in service of those goals."`

---

### 3. 书里给的具体做法、步骤与案例

#### A. 总体数据流与同步架构（Figure 12.1，`[PDF pp.140–141 / 书 pp.121–122]`）
- **流程**：`Create rule logic using procedural generation`（使用固定随机种子生成）→ `Data`（单一规则数据）→ 分叉至两处消费端：
  1. `Executed by the game`（游戏引擎直接加载执行判定）；
  2. `Used by templates to generate the manual`（模板引擎将同一份数据渲染为静态可打印手册）。
- **工程效果**：在开发期频繁迭代、持续携游戏参加展会试玩时，改完生成器重跑即可同时更新游戏与手册，无需手工校对。

#### B. 按状态空间规模分级的三套生成做法与具体案例

1. **简单映射型（Trivial Case）—— 摩尔斯电码谜题（Morse Code，`[PDF pp.141–142 / 书 pp.122–123]`）**
   - **玩法**：Defuser 报闪烁灯光点划，Experts 用真实摩尔斯码译出单词，查表得出频率报回。
   - **做法**：人工编写 4–5 字母候选单词表 → 随机把每个单词绑定到一个频率（Figure 12.2 示例：`Shell -> 3.522 MHz`、`Halls -> 3.515 MHz`、`Slick -> 3.505 MHz`）。
   - **刻意不做（反例）**：没有去计算各单词摩尔斯码的相似度来人为增加混淆度，因为实战沟通难度已足够。

2. **有限可枚举型（Countable Problems）—— 复杂线路谜题（Complicated Wires，`[PDF pp.142–143 / 书 pp.123–124]`）**
   - **玩法**：由 4 个布尔属性构成四集合韦恩图（Figure 12.3：`Wire has red coloring`、`Wire has blue coloring`、`Has ★ symbol`、`LED is on`），共 $2^4 = 16$ 种状态，每格标一个字母对应一条指令。
   - **做法**：
     1. 不止提供“剪（C）/ 不剪（D）”两项简单动作，而是构建混合解法池，纳入需要查炸弹全局属性的条件动作（Figure 12.3 图例：`S` = 序列号末位为偶数则剪；`P` = 炸弹有并口则剪；`B` = 炸弹有 2 个及以上电池则剪）。
     2. 给 16 个状态逐一抽选解法时，对解法池做**加权选取**：压低重复概率、提高复杂条件解法的出现倾向。

3. **组合爆炸型（Procedural Logic）—— 电线谜题（Wires，`[PDF pp.143–145, 150 / 书 pp.124–126, 131]`）**
   - **背景**：3–6 根电线×5 种颜色，状态数达数万种，不能穷举查表。
   - **数据结构设计**：
     - **Query 结构（Figure 12.6）**：
       - `Text used in manual`: `"there (is|are) more than (batteryCount) (battery|batteries) on the bomb"`（含单复数与参数占位符）；
       - `Function used in game`: `MoreThanXBatteries`；
       - `Arguments`: `batteryCount`（在预设数值范围内取值，如 1、2、5，一个模板即可派生多条查询）。
     - **Solution 结构（Figure 12.7）**：
       - `Text used in manual`: `"cut the third wire"`；
       - `Function used in game`: `CutWire3`（按谜题类型分别维护专属解法池）。
     - **Rule 拼装（Figure 12.5）**：`[Query 1] AND [Query 2] -> [Solution]`，例如 `"If there is more than one red wire and the serial number is odd, cut the last red wire"`。
   - **生成手册样例（Figure 12.4）**：
     - 若多于 1 根红线且序列号末位为奇数 → 剪最后一根红线；
     - 否则，若最后一根线为黄色且无红线 → 剪第一根线；
     - 否则，若恰有 1 根蓝线 → 剪第一根线；
     - 否则，若多于 1 根黄线 → 剪最后一根线；
     - 否则 → 剪第二根线。

#### C. 五项实战打磨步骤与正反对比案例（`[PDF pp.146–150 / 书 pp.127–131]`）

1. **复合查询与简单查询混搭（`[PDF p.146 / 书 p.127]`）**：允许单条规则组合多个 Query（如 `"If there are more than two red wires and the bomb has a parallel port …"`），但与单 Query 规则混合分布，防止玩家在测试中连续答“否”而烦躁。
2. **查询作用域标签过滤（`[PDF pp.146–147 / 书 pp.127–128]`）**：给每个 Query 标注 `"puzzle specific"` 或 `"bomb specific"`；生成器强制约束——每条规则**至少包含一个 `puzzle specific` 查询**，绝不生成纯 `bomb specific` 规则，防止炸弹上多个谜题退化成查一次电池/序列号就全解。
3. **基于谓词蕴含的条件解法解锁（`[PDF pp.147–148 / 书 pp.128–129]`）**：6 根线若只用绝对序号只有 6 种动作；团队在 Solution 里允许轻量逻辑（如 `"cut the last red wire"`），并由 Query 向上游生成器上报“该 Query 为真时可保证的事实”（如 `more than two red wires` ⇒ 必有红线），生成器据此动态扩充该规则的可选 Solution 池，避免出现“叫玩家剪不存在的红线”。
4. **动态权重调节（`[PDF p.148 / 书 p.129]`）**：
   - *负向衰减*：某 Query（或同组相关 Query）被抽中后，降低其后续权重（但不直接删除），既去重又保留小概率“打脸例外”。
   - *正向倾斜*：在记忆类谜题（记住前几阶段输入）中，调高后期阶段引用最早阶段动作的权重，同样不强制写死。
5. **退化案例与矛盾规则的务实处理（正反对比，`[PDF pp.148–150 / 书 pp.129–131]`）**：
   - **退化词表查找**：*反面做法*——修改生成算法强制目标词只能出现在词表中后段（玩家会识破并跳过前半段）；*正面做法*——不在生成器里动刀，靠谜题本身包含多张词表来摊薄个别退化表，顺便给玩家提供精通感。
   - **逻辑矛盾规则**（反例：`"If there is more than one blue wire and there are no blue wires, cut the blue wire."`）：*反面做法*——生成后跑验证器重试（数十亿状态不可穷举，且难以形式化界定合法性）；*正面做法*——构造期按维度互斥剔除，一旦选了任何“蓝线”相关 Query，立刻把全部“蓝线”Query 移出当前规则候选池；虽会顺带错杀 `"more than one blue wire and less than five blue wires"` 这类合法组合，但通过增加其他类型的 Query 更划算地满足了多样性。
6. **规则列表最终排序与收尾（`[PDF p.150 / 书 p.131]`）**：
   - 全部规则按**特异度（Query 数量）从高到低**排序；
   - 定义严格优先级：自上而下匹配，**仅第一条满足的规则生效**；
   - 列表末尾固定追加一条无条件的 **`otherwise` 兜底规则**。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴

1. **“单一数据同时驱动引擎执行与玩家可见文本”的防漂移思想（直击文档/代码/前端三层割裂痛点）**
   - 《无限原野》目前有 35 卷 5.4 万行 `docs/统一底层设计/`、64 个 `server-plugin/rules/` 模块、`world/` 数据表与 `client/` 前端，且产品北极星第一条明确要求“做不到时给世界内原因，不说‘不支持’”。在多 AI 会话轮班协作下，如果“规则判定代码”与“给玩家的理由文案/说明文档”分开手写维护，必然和 KTaNE 早期手工写手册一样快速失步。
   - 借鉴 Figure 12.1 的思路：**不要新增任何文档-代码一致性扫描门禁**（严守亮圳红线：**只许删和修，不新增门禁或审查层**），而是通过**删掉冗余复写**、让引擎判定条件与失败原因渲染直接共用 `world/` 下的同一份规则数据，从根源消除漂移。
2. **“设计目标优先于 PCG 炫技”与“先跑通可玩切片，再由真实试玩驱动迭代”（直击横向大架构与可玩切片失衡痛点）**
   - Ben Kane 在摩尔斯电码、退化词表、矛盾剪枝三处反复踩刹车，强调 `"Procedural generation is fun, but shipping a game is more fun"`，并且每一项生成器优化（复合查询、作用域标签、动态降权）都是在**真实试玩观察到具体问题后**才加上去的。
   - 对比《无限原野》现状：先期铺了 35 卷设计与 64 个规则模块，但 `world/actions/core.json` 一度只有 2 个动作、存在大量 0 生产调用孤岛与 `E-ACT-WRITER-NOT-READY` 桩，且白石镇 754 人第 6 天全城渴死。应当立刻把评价标尺收拢到**真实游玩验收**（通过 `tools/host/serve.mjs` + `client/` 走通多天真实游玩闭环），只修阻断真实游玩的真问题，砍掉无人调用的先期过度设计。
3. **“构造期保证数据对齐”优于“事后堆砌验证器/门禁”（直击治理官僚化痛点）**
   - 书里明确论证：面对海量状态组合，事后写验证器既慢又难维护，不如在构造/数据定义阶段用简单明确的规则把坏组合直接排除。
   - 对应本项目：`feat/s2-n1` 第 6 天全城渴死源于 60+ 种食饮数据缺 `material` 且未接 `sim-tiers.mjs`；这应当直接通过**补齐 `world/` 数据表与修通 `server-plugin/rules/gen/`、`body/`、`sim/sim-tiers.mjs` 的生产调用链**解决，绝不该在 `tools/accept/` 里再加新探测器或静态门禁（且严守不干预正在跑的 `SLIM-1B`）。
4. **开发期程序化生成 + 固定种子锁定，兼顾确定性重放与未来世界变体**
   - 《无限原野》要求确定性重放（`saveDigest` 逐字节一致），依赖 `server-plugin/kernel/det-math.mjs` 与 `server-plugin/rules/gen/`（`materialize.mjs`、`residents.mjs`、`worldgen-writeback.mjs`）生成白石镇+5 村 754 人乃至未来九省 31 郡。KTaNE“固定种子锁定当前发行版、保留换种子扩展未来变体”的思路非常贴合本项目首片世界开发与长期扩展的平衡（关于正式游玩是否提供默认固定种子世界或允许玩家自选种子，需交由 **「产品拍板」**）。

#### 可复用

1. **“参数化谓词 + 展示模板 + 引擎求值”同源模式 → 落到 `server-plugin/kernel/rx.mjs` 与 `world/` 规则/动作表**
   - 仓库现有的 `server-plugin/kernel/rx.mjs` 已实现纯函数受限表达式求值器（数据档，支持算术、比较、`and/or/not`、`member/has`、`agg` 等原语），且 `server-plugin/rules/load/rx-compile.mjs` 负责加载期编译。
   - 可直接复用 Figure 12.6 的结构：在 `world/actions/core.json` 与 `world/rules/` 的动作/规则前提条件中统一使用 `rx.mjs` 表达式，并把对应的“世界内原因”模板键挂在同一条数据项上（经 `client/labels.mjs` 或世界数据表参数插值渲染）。当某个动作前提求值为假时，引擎原语层自动把未满足的谓词及参数翻译为世界内原因——**一套原语覆盖全部动作与意图**，不写任何针对单一意图的特例分支，严格遵守不准硬编码红线。
2. **“优先级有序 + 特异度降序 + 无条件 `otherwise` 兜底”的确定性决策表 → 落到 `world/rules/` 与 `body/work.mjs` / `sim/sim-tiers.mjs` / `economy/valuation.mjs`**
   - 凡是 NPC 日常行为选择、分层模拟降级策略（`sim-tiers.mjs`）、物品估值/定价分档（`valuation.mjs`、`price.mjs`）等“多条件分流且必须保证永远产出唯一确定结果”的规则层逻辑，均可直接复用本章第 150 页的规则列表模式：规则放 `world/rules/` 数据表，按条件特异度从高到低排列，命中第一条即止，末尾固定无条件兜底条。这既天然满足确定性重放（`saveDigest` 一致），又能靠增改数据表而非堆叠 `if/else` 硬编码来扩展规则。
3. **“动态降权抽样 + 作用域区分” → 落到 `server-plugin/rules/gen/sample.mjs` 与 `residents.mjs`**
   - 可直接在已有的公共采样模块 `server-plugin/rules/gen/sample.mjs` 上修补支持确定性的“选中后同类降权（不彻底剔除）”，用于 NPC 特质、身世、际遇、聚落细节的生成，避免 754 人千篇一律又不致完全消灭自然偶发的重复感。
   - 同时可复用“作用域分层（类似 `bomb specific` vs `puzzle specific`）”的思想：区分“郡/镇宏观环境条件（如 `time_env/weather.mjs`、`season.mjs`、聚落状态）”与“个体局部条件（`body/`、`social/holdings.mjs`）”，防止大量 NPC 的生成或日常行为全部退化为对同一条宏观环境条件的机械响应。
4. **“前置谓词蕴含 → 动态解锁对应可行动作/选项” → 落到 `server-plugin/rules/act/` 与 `gen/` 公共层**
   - 复用 Figure 12.5 与 Better Solutions 的谓词关联机制：由统一规则引擎根据实体当前已满足的数据属性（持物标签、位置区域 `place/zone.mjs`、技能 `skill/`、关系 `social/`）自动推导可执行动作与参数对象，而不是按单个物品或意图单独登记动作。

#### 不适用/需警惕及理由

1. **警惕直接照搬 Figure 12.6 / 12.7 的“具体动作绑定专属函数名”模式（直接触犯不准硬编码红线）**
   - KTaNE 只有 14 种封闭谜题，作者为每个具体动作写 `CutWire3`、`MoreThanXBatteries` 这样的具名函数问题不大；但《无限原野》是开放世界模拟 RPG，若照搬成“每个具体意图/物品配一个专属函数或登记动作（如吃燕麦粥、卖柴各写一个函数）”，会直接违反亮圳永久红线。本项目在复用“数据+函数”同源模式时，代码侧必须是**通用规则原语/算子**（如 `rx.mjs`、`economy/ledger.mjs` 统一分录原语、`body/` 通用消耗原语），绝不可为特例写独立函数。
2. **不适用将开放世界模拟整体简化为 KTaNE 式的“静态无状态问答规则表”**
   - KTaNE 的规则逻辑面向的是单局几分钟的离散静态谜题，没有跨天状态守恒、双分录账本（`economy/ledger.mjs`）、地理空间移动（`travel/position.mjs`、`place/heightfield.mjs`）和百万级人口持续演化。《无限原野》的底层真相必须依然由状态守恒的规则引擎驱动，优先级规则表只适合做其中的**决策分流/参数查表子模块**，不能取代核心状态转移模拟。
3. **不适用把“程序化随机生成世界底层法则”当作本项目玩法（涉及玩法边界，需「产品拍板」）**
   - KTaNE 生成“规则本身”是为了防止拆弹手册被背板；而《无限原野》北极星是“真实运转、因果可追溯的中西合璧修仙世界”，基础物理/生存/经济法则必须稳定、合乎直觉。绝对不能把基础世界规则随机化；至于未来是否要在局部高阶玩法（如秘境禁制、阵法破解、上古残卷功法变体）里借鉴“程序化逻辑谜题”，属于玩法方向决策，必须留给 **「产品拍板」**，开发不可擅自加戏。
4. **不适用把 KTaNE“刻意制造误解、困惑与踩坑爆炸”的体验标尺套用到本项目的交互反馈**
   - KTaNE 欢迎玩家自满后踩坑、欢迎规则带来口头混淆；但《无限原野》追求极高自由度与透明因果（“做不到时给世界内原因”），基础交互与生存机制若隐晦或靠“罕见例外坑死玩家”只会破坏可玩性（例如 60+ 种食饮缺 `material` 导致的渴死是真实数据缺陷，绝不是“有趣的退化/意外”）。哪些叙事/奇遇/修仙险境允许信息迷雾与意外反杀，同样需 **「产品拍板」**。
5. **警惕借“规则同步/防无效组合”之名新增静态门禁或审查工具（严守只许删和修红线）**
   - 本章虽强调同步与防矛盾规则，但也一再警示不要在生成器与验证器上过度工程。鉴于《无限原野》此前治理/验收工具膨胀至 6.2 万行、67% 提交未碰游戏本体的沉重教训，绝不可因读到本章就去 `tools/accept/` 新增规则一致性检查器、互斥扫描器或新的验收门禁；一切同步与防错必须落在**删减重复定义 + 修复 `world/` 与 `server-plugin/` 自身代码**上，并靠真实游玩与精简 E2E 验证。

---

<!-- unit:u09 pages:152-171 -->

# 《Procedural Generation in Game Design》逐页精读：u09（第 13–14 章）

> 阅读范围：PDF pp. 152–171（原书 pp. 133–152；其中 PDF p. 161 为第 13 章末尾与第 14 章开篇之间的空白偶数页）。

---

## 第 13 章：人工智能（Chapter 13: Artificial Intelligence）
- 作者：Dr. Mark R. Johnson（Independent / 独立开发者，*Ultima Ratio Regum* 作者）
- 页码范围：`[PDF pp. 152–161 / 书 pp. 133–141]`（PDF p. 161 为空白页）

### 1. 本章具体在讲什么
本章探讨程序化生成（PCG）游戏中的人工智能设计，核心问题在于：**当空间、实体布局与玩法组合都由算法生成，甚至超出设计师事先想象的“可能性空间”时，AI 该如何表现得合理、有趣且可信**。

全章按以下脉络逐层展开：
1. **开篇界定（`[PDF p. 152 / 书 p. 133]`）**：先说明并非所有 PCG 游戏都需要 AI（如纯探索类游戏 *Proteus*、*In Ruins*），随即指出强 PCG 游戏的 AI 与手工关卡 AI 的本质差异——前者必须面对完全未知、连设计师都未必预料到的地形与元素组合。
2. **不可预测性与 AI（Unpredictability and Artificial Intelligence，`[PDF pp. 153–154 / 书 pp. 134–135]`）**：从玩家体验与设计师意图切入，分析 AI 引入隐藏随机数（RNG）的三大理由（挑战性、抗利用、平衡性），辨析“博弈论最优 AI”与“好玩 AI”的鸿沟，并揭示玩家会对极简 AI 投射“伪意图与主体性”的心理错觉。
3. **移动与战斗（Movement and Combat，`[PDF pp. 154–156 / 书 pp. 135–137]`）**：讨论绝大多数游戏 AI 的两大支柱在 PCG 下的架构挑战——不能针对固定区域或预设战局写死逻辑，而必须识别场景元素、按生物能力/限制做通用决策，且必须覆盖极端罕见的生成拓扑（如百万分之一的建筑围合），最终归结为“PCG 与 AI 的集成度”。
4. **环境行为（Ambient Behavior，`[PDF p. 156 / 书 p. 137]`）**：讨论玩家不在附近或未交互时 AI 仍自主过日子的设计（以 *Cogmind* 为代表），说明如何在刚生成的地图上自动识别兴趣点并动态构建时空日程，制造“手工精雕细琢般鲜活”的视觉错觉。
5. **涌现现象（Emergent Phenomena，`[PDF pp. 156–157 / 书 pp. 137–138]`）**：以 *NetHack* 为例，展示多个简单系统与怪物 AI 交互如何产生连设计师都未曾刻意安排的复杂高阶玩法。
6. **对话系统（Conversations，`[PDF pp. 157–160 / 书 pp. 138–141]`）**：本章篇幅最重、最具前瞻性的部分，以作者自己的作品 *Ultima Ratio Regum*（URR）为蓝本，将程序化对话拆为“方言与话语生成（Dialects）”和“动态话题与问答系统（Conversation System）”两部分，展示 PCG 与 AI 深度融合的新方向。
7. **结语（Conclusion，`[PDF p. 160 / 书 p. 141]`）**：将全章收束为一个设计范式转换——重点不在堆砌 AI 动词数量，而在扩大 AI 能识别与响应的输入组合，以及从“世界想要表达的价值观”出发塑造角色的策略、言语与欲望。

---

### 2. 核心观点、原则与原话要点（附页码）
1. **并非所有 PCG 游戏都需要 AI，但一旦引入，AI 就必须面对设计师自身都未曾预见的可能性空间** `[PDF p. 152 / 书 p. 133]`：
   - 原文要点：*"AI might be forced to navigate entirely unknown and unforeseen terrain, deal with orientations of gameplay elements that were potentially not even understood by a game's designers as being within that game's possibility space..."*
   - 阐释：手工游戏的不可预测性主要来自玩家操作；强 PCG 游戏的不可预测性则首先来自算法生成的空间、实体配置和极端组合。
2. **AI 引入隐藏随机性（不可预测性）的三大理由** `[PDF p. 153 / 书 p. 134]`：
   - **挑战性（Challenge）**：迫使玩家快速反应、提升重玩价值、让互不相干的元素碰撞出涌现现象，比纯确定性 AI 拓展更大的玩法空间。
   - **抗利用（Exploit resistant）**：行为过于可预测的 AI 极易被玩家反过来操控以破坏设计意图（如必躲手雷的 AI 会被用手雷“逼位”，必追玩家的 AI 会被引入陷阱）。
   - **平衡性（Balance）**：做一个在数学和博弈论上很强、甚至最优的 AI 远比做一个“玩家真正想与之对战的有趣 AI”简单得多。
3. **“为好玩而设计”远难于“为挑战/最优而设计”** `[PDF pp. 153–154 / 书 pp. 134–135]`：
   - 原文要点：*"A 'fun' opponent includes elements of game design, psychology, sociology, and even interface design, whereas the former is concerned only with computer science and game theory."*
   - 原则：真正契合玩家当前局势与心理状态的系统（如 *Left 4 Dead* 的 AI Director）非常罕见且难写；现实中常用替代策略是**对强 AI 做适度弱化/随机抽选强弱动作**，避免其每回合都打最优解（最优解不仅太难，反而更可预测、更无聊）。
4. **玩家会对简单 AI 产生“伪意图与主体性”错觉（记忆选择偏差）** `[PDF p. 154 / 书 p. 135]`：
   - 原文要点：*"Players can also assign spurious intention and agency to simple and semiunpredictable AI patterns."*
   - 阐释：早期 roguelike 怪物只做“随机游荡→看见玩家就走最短路径追击”，但玩家在满血安全时撞见怪物毫无印象，而在残血刚打完恶战时拐角冒出两只怪就会铭记很久，潜意识里将其归功于“狡猾的 AI 算计”。
5. **通用化、能力参数化的寻路与战斗架构原则** `[PDF p. 155 / 书 p. 136]`：
   - 地形排列组合可达数百万种，不可能针对特定区域或特定生物写死导航代码；所有生物都应接入同一套可修改的通用导航体系，仅通过生物自身的**能力与限制（affordances and restrictions）**（如能否过水、能否踩岩浆）来参数化行为。
   - 战斗同理：不能为预设战局写脚本，而要让 AI 在毫无先验知识的情况下评估武器、射程、撤退、包抄、呼援等战术。
6. **必须兜底“百万分之一”的 PCG 极端拓扑，核心在 PCG 与 AI 的集成度** `[PDF pp. 155–156 / 书 pp. 136–137]`：
   - 警示：即使“城市里出现一圈建筑围合的封闭空间”只有百万分之一概率，只要 AI 出生在里面却不知道“穿屋而过”，PCG 就会彻底破坏 AI 的预期表现。
   - **集成度红旗**：PCG–AI 集成度低时，异常生成会让 AI **卡死（freezing）、退化为愚蠢默认项、或做出怪诞选择**；集成度高时，程序放置的 AI 在程序空间里的表现可媲美手工游戏。
7. **环境行为是制造“刚生成却仿佛早已有人生活”的视觉魔术** `[PDF p. 156 / 书 p. 137]`：
   - 让 AI 在玩家未介入时照常过日子，要求系统在关卡生成瞬间为每个角色识别兴趣点（POI）并生成独一无二的时空日程，以此复现手工游戏精心编排日程才能达到的鲜活感。
8. **涌现现象往往源自设计师未曾预期的跨系统 AI 交互** `[PDF pp. 156–157 / 书 pp. 137–138]`：
   - 多个简单规则叠加会产生“坏道具反向变成好战术”之类的意外深度，即便玩家不了解这些机制也能通关，它们仍是 PCG AI 最迷人的魅力所在。
9. **文化差异化言语是传统与 PCG 游戏普遍忽视的蓝海** `[PDF pp. 158–159 / 书 pp. 139–140]`：
   - 批评反例：多数游戏里不同文化背景的角色要么靠纯手写区分，要么说着完全一致的套话（如 *The Elder Scrolls* 的“rumor”传闻选项是文化无关话语的典型反例）。
   - 行业稀缺正面案例：手工游戏中仅 *Mass Effect* 等极少数作品做了明显的出身语体差异；PCG 领域则仅有 *Dwarf Fortress* 和作者的 *Ultima Ratio Regum* 较为突出。
10. **程序化对话系统必须能对任意生成物做出“永不冷场”的程序化回应** `[PDF pp. 159–160 / 书 pp. 140–141]`：
    - 话题列表随玩家对生成世界的探索动态扩张，且 AI 必须能对**任何**程序化提问构造得体回复——哪怕只是表达“没听说过这幅画 / 不关心千里之外一千年前的历史”。
11. **终极原则：少问“AI 要多少个动词”，多问“AI 能响应哪些输入组合，以及从世界价值观出发塑造行为”** `[PDF p. 160 / 书 p. 141]`：
    - 原文要点：*"The question is often not how many verbs the AI needs, but rather what types and combinations of input it can react to, and what elements of its reaction can be generated and will yield interesting outcomes."*
    - 原文要点：*"PCG developers must consider the values they want their world to express, and move from this into developing their characters' strategies, speech, and desires."*
12. **原文勘误/排版记录（如实注明）**：
    - `[PDF p. 158 / 书 p. 139]` 在列举 URR 方言组成要素时，原文依次写了 *First*、*Second*、*The third element*，紧接着下一段直接跳到 **"The fifth and final element"**（缺失“fourth”要素，属原书 2017 版印刷/编辑遗漏，非漏读）。
    - `[PDF p. 158 / 书 p. 139]` 含插图题注 `FIGURE 13.1 Conversation in URR.`，纯文本抽取版未含图像像素，仅见图题。
    - `[PDF p. 161]` 为整页空白页（用于让第 14 章起于奇数右页 p. 143）。

---

### 3. 书里给的具体做法、步骤与案例
1. **利用“强弱技能池随机抽选”替代博弈最优 AI** `[PDF p. 154 / 书 p. 135]`：
   - **案例：*Dungeon Crawl Stone Soup*（DCSS）**：给 Boss 和高阶敌人配置一组混有强法术和弱法术的法术表，部分版本每回合随机挑选施放。既保留致命威胁与不可预测性，又避免每回合连发最强招导致的无趣与过难。
   - **对照案例：*Left 4 Dead*（AI Director）**：尝试实时权衡玩家状态与心理紧张度来动态调节挑战（实现门槛极高，业界罕见）。
   - **反例：早期动作/潜行游戏可预测 AI** `[PDF p. 153 / 书 p. 134]`：总是躲手雷的 AI 被玩家拿手雷驱赶走位；总是追玩家的 AI 被引诱踩陷阱。
2. **基于“生物能力/限制”的通用地形导航与极端拓扑处理** `[PDF p. 155 / 书 p. 136]`：
   - 做法：预判所有移动**类别**（宽窄巷道、避让行人、桥梁河流、交通、冰/水/岩浆/临时危险/海洋/山脉/沙漠/异星地形），建立一套适用于**所有**生物的通用寻路框架，只为每个物种配置通行能力与限制表；对“被建筑完全围合”的极端情况，AI 需具备“进屋→从另一侧出门绕出围合”的拓扑解困能力。
3. **生成期 POI 识别 + 个体时空日程构建（Ambient Behavior）** `[PDF p. 156 / 书 p. 137]`：
   - **案例：*Cogmind***：大量机器“物种”平时无视玩家、各忙各的，仅在被攻击或打断例程时响应玩家。
   - **实现步骤**：每次关卡生成时，系统自动扫描地图，为每个 AI 实体识别与其角色相关的兴趣点（Points of Interest），并据此现场生成一套独一无二的空间+时间日程（spatial and temporal schedule）。
4. **多系统耦合制造涌现玩法（Emergent Phenomena）** `[PDF pp. 156–157 / 书 pp. 137–138]`：
   - **案例：*NetHack***：正常“灭绝卷轴（scroll of genocide）”会消灭一整个怪物物种；被诅咒版本则反过来在玩家周围刷出一圈该物种。玩家故意对“护士（nurse）”读诅咒灭绝卷轴，因为护士的“攻击”机制实际是给玩家回血甚至提升最大生命值，于是“诅咒负面效果 + 怪物攻击 AI”涌现出极佳的正面增益策略。
5. **程序化方言与动态话题对话架构（*Ultima Ratio Regum*，URR）** `[PDF pp. 157–160 / 书 pp. 138–141]`：
   - **世界生成规模**：每局生成约 40 个文化（大型封建国家、小型部落、游牧部族及计划中的独立城邦），各拥独特方言。
   - **层面 A——句子与方言生成**（由方言 + 说话人具体观点 + 当前情绪共同组装）：
     1. *音系与造词（First）*：为每种文化选定一组辅音、元音与音节，拼造地名/人名（如 *Xonatov, Vonnerto, Toravert* 与 *Kaeltram, Malatrakel, Altrakem* 两套风格鲜明、可被玩家肉眼辨识归属的词群）。
     2. *文化引用（Second）*：抽取该文化共享的周边地貌、主导宗教、近代史、政治意识形态、外交关系、艺术审美，编入该文化所有说话人的日常话语，强化“文化内一致、文化间差异”（与 *Elder Scrolls* 千篇一律的 rumor 形成反差）。
     3. *礼仪与情绪套语（Third）*：生成文化专属的问候语、辱骂、告别语和威胁语。
     4. *（原文跳过 Fourth）*
     5. *句式复杂度（Fifth and final）*：控制话多话少——寡言者寥寥数语自我介绍，话痨者在自我介绍里顺带罗列本国丰功伟绩，从而给玩家提供迥异的信息密度。
   - **层面 B——动态对话系统**：
     - 预设数十类大主题（艺术品、历史、意识形态、宗教、修道院、旅行、动物、书籍等）。
     - 玩家每在生成世界里发现新事物（如某诗歌流派、80 年前的血战、掌握通关线索的隐士），对应主题下的可提问列表就动态新增选项，且**任意 NPC**都可被问及。
     - 任何 PCG 提问都能得到 PCG 构造的回应，包括对超出自身见闻之事表达不知情或没兴趣。
   - **其他参考案例**：*Proteus*、*In Ruins*（无 AI 纯 PCG 探索）；*Mass Effect*（手工游戏中的文化出身差异化对白）；*Dwarf Fortress*（另一大将 PCG 深度融入 AI 言语的标杆）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **以“通用输入响应面 + 实体能力表”替代特例硬编码，直接呼应亮圳红线**：
   - Johnson 的结语——“重点不是堆砌 AI 动词数量，而是让 AI 基于能力/限制对各类环境输入做出通用反应”——完美契合《无限原野》不准为单个意图/物种写特例分支的红线。在 `server-plugin/rules/travel/`（`circle.mjs`、`position.mjs`）、`server-plugin/rules/place/`（`grid-geom.mjs`、`zone.mjs`）以及 `world/rules/tables/terrain-modifiers.json`、`world/ontology/dimensions/species.json` 中，人与精怪的移动、避险、寻路都应统一由“物种通行能力/禁忌 × 地形属性”在原语层求值，而非给特定怪物或特定村庄写死脚本。
2. **用“生成期 POI 绑定 + 日程原语”结合 `sim-tiers.mjs` 解决 754 人既要活又要快的痛点**：
   - `feat/s2-n1` 曾暴露出 754 人全量推进耗 10.5s/天、且第 6 天因 60+ 种食饮缺 `material` 与未接 `sim-tiers.mjs` 导致全城渴死。借鉴 *Cogmind* 的环境行为思路：在据点物化时把居民与住所、水源、田地、工坊、集市等设施（`facility_type.json`）自动绑定为 POI，近场按基础生存/作息原语运转，远场交由 `server-plugin/rules/sim/sim-tiers.mjs`（配 `world/rules/tables/sim-tiers.json`）分层降采样，既让世界真活起来，又避免无意义的细粒度全量空转。
3. **先打通基础规则闭环以激发涌现，而非先铺庞大空转的 AI 心智框架**：
   - 早期 roguelike 极简逻辑就能让玩家感受到强烈“主体性”，*NetHack* 的深度来自基础规则的交叉交互。面对《无限原野》“35 卷设计与 64 个规则模块庞大，但 `world/actions/core.json` 一度只有 2 个动作”的失衡，当前最该优先修通 `body/`（吃喝/工作/死亡）、`economy/`（账本/定价/交易）、`social/`（领地/关系）之间的真实交互闭环，让饥荒、囤积、派系恩怨自然涌现，比继续编写无人调用的复杂 AI 抽象层重要得多。
4. **用 URR 思路支撑“不开 AI 也能完整游玩”的文化差异化对话底座**：
   - 仓库已有 `world/lore/cultures.json`、`rumors.json`、`history.json`、`factions.json`、`faith.json` 等世界数据。借鉴 URR 把对话拆成“文化引用 + 语气礼仪 + 详略复杂度 + 随玩家见闻增长的话题索引 + 兜底不知情回复”，可在纯规则引擎下跑出有地域/宗门/性格辨识度的 NPC 问询；开启 LLM 时只让其做结算后的文笔润色，不越权写状态。

#### 可复用
1. **物种通行能力/限制（Affordances & Restrictions）参数化模式**：可直接复用到 `world/ontology/dimensions/species.json` 与 `world/rules/tables/terrain-modifiers.json`，让人类、水精、飞禽、妖兽共用同一套移动/阻挡/遇险求值原语。
2. **生成期 POI 索引与基础作息表绑定流程**：可复用进 `server-plugin/rules/gen/residents.mjs`、`materialize.mjs` 与 `world/geo/settlements.json`、`world/geo/start-buildings.json`、`world/rules/tables/life.json`，确保每个生成的居民都有可达的取水点、居所与谋生去处，直接根治“生成即脱节导致全城渴死”类数据/规则断链。
3. **动态发现话题表 + 文化标签模板 + 兜底回应接口**：可复用为无 LLM 模式下的规则层对话/打听动作，直接挂接 `world/lore/` 数据与玩家已解锁见闻记录，全部选词走 `server-plugin/kernel/det-math.mjs` 确定性随机流，确保 `saveDigest` 逐字节一致。
4. **DCSS 式受控强弱招式权重池**：未来实装修仙斗法/精怪遭遇时，可直接复用该模式（通过数据表定义招式池权重 + `det-math.mjs` 抽样），防止高阶敌人每回合复读最优杀招导致体验僵化。

#### 不适用/需警惕及理由
1. **隐藏 RNG 不能破坏确定性重放红线**：Johnson 强调隐藏随机性，但《无限原野》要求 `saveDigest` 逐字节一致，任何 AI 决策随机性都必须严格走 `server-plugin/kernel/det-math.mjs` 与 `world/rules/tables/seed-keys.json` 管理的确定性种子流，禁止引入非确定性随机或让 LLM 自由发挥直接改写游戏状态。
2. **URR 式音节拼字造词不适用于中文修仙语境**：随机拼接辅音/元音造出 *Xonatov* 式姓名会严重破坏中西合璧修仙氛围，且所有生成文本必须避开 `world/i18n/blocklist.zh.json` 屏蔽词表。中文语体差异应体现在称谓、雅俗、宗门/地域典故与话语详略上（具体九省 31 郡的方言/语体分层粒度属于**「产品拍板」**事项）。
3. **警惕 *Left 4 Dead* 式“心理状态拟合 AI 导演”侵蚀“世界真实运转”北极星**：为了迎合玩家情绪而暗箱放水或篡改后果，会与“规则引擎是唯一真相、后果真实可追溯”产生冲突；是否以及在何种场景允许软性难度调节，须由**「产品拍板」**定夺。
4. **严禁把“防百万分之一地形围合”异化为新的静态门禁**：应对极端 PCG 地形导致 AI 卡死，应通过修好寻路原语与增加真实游玩 E2E 探针解决，**绝不**在 `tools/accept/` 里新增“扫描 AI 覆盖率”的新检测器或审查规则（严守亮圳“只许删和修，不新增门禁或审查层”的硬规矩，且不干扰正在跑的 `SLIM-1B`）。

---

## 第 14 章：程序化敌方波次（Chapter 14: Procedural Enemy Waves）
- 作者：Wyatt Cheng（Blizzard Entertainment / 暴雪娱乐）
- 页码范围：`[PDF pp. 162–171 / 书 pp. 143–152]`

### 1. 本章具体在讲什么
本章从商业 PvE 游戏实战出发，系统拆解**程序化敌方波次（Procedural Enemy Waves）与增援（adds）生成的四种基础算法模式**。作者以暴雪三款代表作（*StarCraft II*、*World of Warcraft*、*Diablo III*）开篇点题，指出波次机制既可用于单独的触发事件或 Boss 战增援，也可构成整张关卡的核心玩法。

随后全章采用统一结构（**概念定义 → 完整伪代码 → 设计评析与陷阱警告 → 关键特征清单**）逐一剖析 4 种方法：
1. **方法 1：按计时器刷怪（Spawn by Timer，`[PDF pp. 163–165 / 书 pp. 144–146]`）**——完全按流逝时间刷波，分析其对玩家强度的敏感性、滚雪球坍塌风险以及“提前清场后等不等”的二选一难题。
2. **方法 2：清空后刷下一波（Spawn on Completion，`[PDF pp. 165–167 / 书 pp. 146–148]`）**——上一波死绝再刷下一波，分析其波次独立性、多维能力考校优势、张弛节奏以及“故意留一只怪拖时间回血刷 CD”的漏洞与混合修法。
3. **方法 3：持续递增总量（Continuously Escalating Total，`[PDF pp. 167–169 / 书 pp. 148–150]`）**——随时间不断抬高在场怪物下限并即时补刷，分析其“成长标尺”价值、精神疲劳警告，以及“结束条件选择（限时 / 杀满 X 只 / 撑多久）”如何反向决定强者耗时。
4. **方法 4：按生命值进度刷波（Hitpoint Progression，`[PDF pp. 169–170 / 书 pp. 150–151]`）**——当上一波总血量被打掉指定比例即刷下一波，展示自适应最强的持续激战模型，并指出其“不适合考校玩家实力”的反面代价。
5. **结语（Conclusion，`[PDF p. 171 / 书 p. 152]`）**：强调“哪怕只改程序算法里极小的一个环节，都会产生截然不同的玩家体验”，应根据强度、挑战、节奏、防漏洞与平衡需求灵活挑选或组合算法。

---

### 2. 核心观点、原则与原话要点（附页码）
1. **波次算法没有绝对优劣，选型完全取决于设计目标（考校实力 vs. 提供普适戏剧体验）** `[PDF pp. 164, 170–171 / 书 pp. 145, 151–152]`：
   - 若目标是检验玩家是否掌握机制或达到某操作/数值门槛，应选**按计时器（Method 1）**或**清空刷波（Method 2）**。
   - 若玩家实力因装备、等级、操作差异巨大，且目标是让最广泛受众都获得酷炫流畅的戏剧体验，则应选**持续递增总量（Method 3）**或**血量进度（Method 4）**。
2. **按计时器刷怪（Method 1）极易引发“滚雪球效应（Snowball Effect）”** `[PDF p. 164 / 书 p. 145]`：
   - 只要玩家比设计师预期弱哪怕 20%，每波多花几秒没清完，残留敌人就会与下一波叠加，导致越打越慢、越积越多，最终彻底崩盘。
   - 原则：玩家实力相对恒定（如 RTS 单关开局）时，滚雪球可作为合理惩罚；玩家成长差异极大（如装备驱动 RPG）时，该效应往往不合时宜。
3. **提前清场后的节奏两难（Method 1 延伸）** `[PDF pp. 164–165 / 书 pp. 145–146]`：
   - 等计时器走完再刷：实现简单、奖励高手喘息时间，但可能破坏节奏或让高手无聊发呆。
   - 提前清完立即刷下一波（与 Method 2 混合）：保持紧凑，但必须警惕玩家是否会反过来**故意拖慢击杀**以赚取回血、回蓝或技能冷却。
4. **清空刷波（Method 2）能隔离波次难度，天然适合“多维能力测试”与“张弛交替”** `[PDF pp. 166–167 / 书 pp. 147–148]`：
   - 某波打得吃力不会直接雪崩拖垮下一波；且每一波都能独立测试玩家不同维度的能力。
   - 玩家能直观感知“一波一波来”，形成清晰的**紧张与释放交替（alternating periods of tension and release）**。
5. **警惕“拖最后一只怪（Dragging it out）”漏洞** `[PDF p. 166 / 书 p. 147]`：
   - Method 2 的典型反作用：玩家故意不杀最后一只怪，用来回血、回资源、等大招 CD。
   - 对策：与 Method 1 组合（清空或超时任意满足即刷下一波），虽会重新引入部分滚雪球风险，但在实战中常能成功兼顾。
6. **持续递增总量（Method 3）把“二元成败检验”转化为“连续成长标尺”，但切忌久战致疲** `[PDF pp. 168–169 / 书 pp. 149–150]`：
   - 玩家永远不会“打光所有怪”，而是通过“前期撑 30 秒 → 后期撑 2 分钟”或“1 分钟内击杀数”获得具象的成长刻度。
   - 红旗警示：不断升高的强度直到被淹没虽然刺激，但**过度依赖或拉长时长会让玩家精神疲惫（mentally exhausting）**。
7. **结束条件与玩家变强后的单局时长存在三种截然不同的函数关系** `[PDF pp. 168–169 / 书 pp. 149–150]`：
   - **限时制（Timed）**：玩家越强，时长**不变**（不能更快打完）。
   - **击杀总数制（Kill X enemies）**：玩家越强，时长**越短**。
   - **极限生存制（How far can you get）**：玩家装备/技术越好，打完一局反而**越长**。
8. **血量进度刷波（Method 4）自适应最强，但代价是丧失“实力测验”功能** `[PDF p. 170 / 书 p. 151]`：
   - 原文要点：*"If the player is doing well, enemies spawn faster; if the player isn't doing well, enemies spawn slower... By the same token, Hitpoint Progression is a bad spawn technique to use when you wish to test player performance."*
9. **核心结语：算法微小改动决定玩家体验的巨大分化** `[PDF p. 171 / 书 p. 152]`：
   - 原文要点：*"Changing even what seems like the smallest element of your procedural algorithm can result in highly varied player experiences."*
10. **原书伪代码瑕疵/细节核验（如实注明）**：
    - `[PDF p. 167 / 书 p. 148]` Method 3 伪代码中存在明显印刷/手误：循环条件写成了 `If (wave.time > GetCurrentGameTime())`（按升序 `{15, 30, 45, 60}` 遍历会导致 `t=0` 时直接覆写为最后的 `20`，而 `t>60` 时全不命中；逻辑本意应为 `wave.time <= GetCurrentGameTime()`），同时声明的 `Global currentWave = 0;` 在函数体内未使用，`minEnemyCount` 也未初始化。
    - `[PDF pp. 163, 165, 170 / 书 pp. 144, 146, 151]` Method 1/2/4 的教学伪代码省略了数组越界检查；Method 4 在首波未刷出前 `MaxHealth` 为 0 存在除零边界（作者为突出核心逻辑做了简化）。

---

### 3. 书里给的具体做法、步骤与案例
全章的四种方法均采用**“声明式波次配置表 `Waves` + 每帧（如 1/60 秒）运行的 `UpdateTick()` 轮询”**模式：

| 方法 | 核心数据结构 | 触发逻辑（`UpdateTick` 核心） | 典型游戏案例与场景 | 主要优点 | 主要风险/短板 |
| --- | --- | --- | --- | --- | --- |
| **1. Spawn by Timer** `[PDF pp. 163–165 / 书 pp. 144–146]` | `{time, spawndata}` 列表（如 15/30/45/60s） | `Waves[currentWave].time < GetCurrentGameTime()` 时刷下一波并自增索引 | ***StarCraft II: Wings of Liberty*** 关卡 *Mar Sara 3: Zero Hour*（20 分钟死守型 holdout 任务）；***WoW*** 纳克萨玛斯 Boss **Gluth** 每 10 秒刷僵尸 `[PDF p. 162 / 书 p. 143]` | 节奏精准可控；适合检验固定强度下的机制/策略掌握度 | 对玩家强弱极度敏感；**滚雪球崩盘**（如 5 怪/波、15s 间隔，弱 20% 耗时 18–19s → 第 2 波剩 1 怪 → 第 3 波剩 3 怪）；高手提前清场易冷场 |
| **2. Spawn on Completion** `[PDF pp. 165–167 / 书 pp. 146–148]` | `{spawndata}` 列表 | `NoEnemiesAreAlive()` 为真时刷下一波 | ***WoW*** 团本 ***The Battle for Mount Hyjal***（反复 10 波小怪接 Boss）；虚构太空船案例（3 波分别考导弹、激光、护盾三个能力维度） | 波次难度隔离不滚雪球；具一定适应性但保底要求仍在；**张弛节奏分明**；适合多维测试 | 玩家**故意留最后一只怪拖时间**回血/回资源/等 CD（可用 Timer+Completion 混合部分缓解） |
| **3. Continuously Escalating Total** `[PDF pp. 167–169 / 书 pp. 148–150]` | `{time, minimumEnemyCount}` 阶梯表（如 15s→5、30s→10、45s→15、60s→20） | 随时间更新 `minEnemyCount`，`While (NumberOfEnemiesAlive() < minEnemyCount) SpawnAnEnemy()` | ***Diablo III*** **Cursed Chests（诅咒宝箱）**：固定 1 分钟，杀得越快刷得越快，击杀 ≥100 只给额外奖励 `[PDF pp. 162, 168 / 书 pp. 143, 149]` | 高低端玩家皆有趣；连续成长刻度（如 30s → 2min）替代非黑即白成败；富戏剧弧线 | 必须另设结束条件（限时/击杀数/极限生存），且不同结束条件深刻影响单局时长；**长时间游玩极易精神疲劳** |
| **4. Hitpoint Progression** `[PDF pp. 169–170 / 书 pp. 150–151]` | `{percent, spawndata}` 列表（如 `1.00, 0.60, 0.30, 0.50`——阈值可按波次独立设定） | 计算当前波次 `CurrentHealth / MaxHealth`，小于 `Waves[currentWave].percent` 时立刻刷下一波 | 泛用高差异度 RPG 戏剧化遭遇战（支持专题波次与多维压力，同时战斗不中断） | 四法中**自适应最强**；战斗连续不断档；低战力玩家不易被淹没 | **不适合衡量或考验玩家实力/技巧** |

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **声明式阶段触发原语替代“一事件一硬编码脚本”**：
   - 本章展示仅靠更换触发条件（时间 / 清场 / 在场下限 / 损耗比例）就能构造截然不同的节奏体验。未来《无限原野》若要表现**持续演化的危机或阶段事件**（如兽潮逼近白石镇、山匪多梯队袭扰、宗门试炼、天劫阶段、瘟疫/灾荒蔓延），应把触发条件抽象为规则层的通用阶段推进原语（配合 `world/rules/tables/` 数据表），严守亮圳“不准为单个意图/事件写特例分支”的红线。
2. **明确区分“世界客观硬时限”与“玩家体验节奏”**：
   - Method 1（按计时器）的冷酷与滚雪球特性，天然契合修仙世界“天时不等人、外敌按行程抵达、灾变不因你没准备好就暂停”的客观真实感；Method 2（清空推进）则适合封闭试炼、擂台或宗门考核这类强调“张弛交替与多维考察（炼体/法术/丹阵）”的玩法。
3. **提早防范“滚雪球坍塌”与“拖怪刷恢复”两类经典失衡**：
   - `feat/s2-n1` 第 6 天白石镇全城渴死，本质上就是定时消耗（Method 1 式时间推进）遇到缺口无人补齐后的生态滚雪球崩盘；而在回合/时间制文字 RPG 的未来战斗中，“留一个弱敌反复打坐回复”也与 Method 2 的拖怪漏洞完全同源，提前在规则层考虑时间推进代价或混合触发条件能少走弯路。
4. **审慎选择多阶段事件的结束条件与单局疲劳度**：
   - 文字 RPG 阅读与决策成本高于动作刷怪，Method 3 警告的“持续高压导致疲劳”与“玩家变强后极限模式反而打得更久”在文字界面会被进一步放大，设计任何多轮遭遇/守城事件都应短小精悍、信息密度高。

#### 可复用
1. **“配置表 + 统一调度条件求值”架构模式**：
   - 书中的 `Waves` 声明式数组可直接转译为《无限原野》的 `world/rules/tables/` 阶段表，并复用 `server-plugin/kernel/scheduler.mjs`（按 `origin/master` 基线）与 `server-plugin/kernel/rx.mjs`（表达式求值器）来统一判定推进条件（到达指定历法时间、目标实体群清空/溃散、活跃威胁数低于下限、或守军/敌军伤亡率跨过阈值），无需新增额外规则模块。
2. **Timer + Completion 混合触发原语**：
   - 可直接复用于多阶段危机或试炼事件（例如“提前化解本阶段则立刻转入下一阶段，超时未化解则后续援军/灾情如期压上”），同时解决冷场与拖延漏洞。
3. **“按伤亡比例触发增援”的因果化改写（借鉴 Method 4 的数学形式）**：
   - 将 `CurrentHealth / MaxHealth < threshold` 改写为**符合世界内因果的实体决策原语**（如敌方哨队死伤过半便鸣镝/放信号向真实存在的邻近据点求援），既复用该数值触发器，又保持因果可追溯。

#### 不适用/需警惕及理由
1. **“凭空无限刷怪（Spawn）”直接违背世界守恒与因果真实北极星**：
   - *Diablo III* 诅咒宝箱一分钟刷上百只怪，前提是副本敌人可凭空生成、战利品不计宏观守恒。但《无限原野》有严格的钱物守恒（`server-plugin/rules/economy/ledger.mjs` 双分录账本）、人口上限（首片白石镇+5 村仅 754 人）和事件因果追溯。如果直接照搬凭空刷波，会导致人口失真、战利品通胀击穿经济系统。所有“波次/增援”都必须从真实存在的区域、巢穴、派系或迁徙流中调度出实体；若未来希望在特定“秘境/幻阵”中允许无实体消耗的纯虚构刷波且隔离掉落，需**「产品拍板」**明确世界规则边界。
2. **纯难度橡皮筋式的 Hitpoint Progression 与硬核真实世界观存在张力**：
   - 为了“照顾弱玩家”而故意放慢增援、为了“压迫强玩家”而凭空加速刷敌，本质上是“世界围着玩家强弱动态演戏”，与《无限原野》“玩家不在场时世界照样运转、打不过就该跑/智取/求助”的自由沙盒定位相悖。除前述“敌方按实际伤亡率呼援”这类世界内因果行为外，不宜把 Method 4 当作全局隐形难度调节器；是否引入弹性导演机制属于**「产品拍板」**。
3. **60Hz 实时 `UpdateTick()` 轮询模型完全不适用**：
   - 本章伪代码面向实时动作/RTS 游戏每帧轮询，而《无限原野》是离散时间推进的文字 RPG，且正面临 754 人模拟耗时过高的性能压力。绝不能按高频 tick 轮询所有区域事件，必须走事件驱动 + 离散时间点调度（`scheduler.mjs` + `sim-tiers.mjs`）。
4. **切忌脱离当前可玩切片提前大建波次战斗系统或新增门禁**：
   - 当前首要矛盾是“横向 64 个规则模块与核心可玩切片严重失衡”及“治理工具过度膨胀”。在基础生存、探索、交易、社交与最小战斗闭环跑通并经真实游玩验收前，不应急于扩展复杂波次玩法，更不得在 `tools/accept/` 下为此新增任何验收门禁或静态检测器（严格遵守亮圳“只许删和修，不新增门禁或审查层”要求，不干扰 `SLIM-1B` 清理进程）。

---

<!-- unit:u10 pages:172-193 -->

# 阅读单元 u10 逐页精读报告（PDF pp. 172–193）

> 说明：本单元包含第 15 章《Generative Artwork》（PDF pp. 172–179，书 pp. 153–159，其中 PDF p. 179 为章节间空白页）与第 16 章《Generative Art Toys》（PDF pp. 180–193，书 pp. 161–173，其中 PDF p. 193 为章节间空白页）。

---

## Chapter 15: Generative Artwork（生成式艺术作品）— Loren Schmidt（PDF pp. 172–179 / 书 pp. 153–159）

### 1. 本章具体在讲什么
本章由独立创作者 Loren Schmidt 撰写，并附带独立开发者 Mark Mayers 撰写的《Desolus》专题案例研究（Procedural Art Case Study）。全章不兜售具体的图形学工具，而是聚焦于**生成式视觉艺术中“人的维度”（the human side）**——探讨算法艺术为何动人、如何跳出“唯拟真度/炫技论”，以及如何让程序生成的作品摆脱机械噪声、呈现出创作者的意图与美感。

全章脉络共分四部分：
1. **引言与价值正名（PDF pp. 172–173 / 书 pp. 153–154）**：以 1950 年代 Desmond Paul Henry 改造二战模拟轰炸制导计算机作画的历史切入，批判当下游戏与数字艺术界对“高保真度（fidelity）与技术炫耀（technical showiness）”的执念，阐明本章旨在提供通用于任何生成式作品（含游戏）的通用思维方式与技法。
2. **Techniques（核心技法，PDF pp. 173–175 / 书 pp. 154–156）**：从五个维度给出实操思维框架——**范围不等于质量（Scope is not quality）**、**以过程为思维单位（Thinking in terms of processes）**、**对称与结构（Symmetry and structure）**、**记号制作（Mark making）**、**后处理（Postprocessing）**，并配以 Fig. 15.1–15.4（生成的印记/符文、花朵、三角形、楼梯）。
3. **Perception of Intent（意图的感知，PDF pp. 175–177 / 书 pp. 156–158）**：深入分析人类作为热衷“模式探测与意图追寻”的观察者如何看待生成物；以“往城镇填充建筑”为例，揭示单纯靠文法**线性扩充素材库仍是随机噪声**的局限，提出**中层复合体（multibuilding complexes）**与**高层抽象规划（abstract plan）**两级跃迁以赋予生成系统“自我意识”与意图感。
4. **Procedural Art Case Study: *Desolus*（Mark Mayers 专栏，PDF pp. 177–178 / 书 pp. 158–159）**：一位计算机背景、无传统美术训练的独立开发者，如何结合手工粗胚与侵蚀模拟、SpeedTree、GPU 粒子系统、引力透镜与天空着色器、分形与递归程序化网格，在完全没有骨骼绑定角色与传统动画的情况下，用简单算法法则构建出超现实解谜游戏《Desolus》的完整世界（配图 Fig. 15.5）。
5. **空白页说明（PDF p. 179）**：原书章节分隔空白页，无正文内容。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **简单机械/算法亦能产生极具人性温度的顶级艺术** `[PDF p.172 / 书 p.153]`
   - Desmond Paul Henry 改造二战轰炸制导模拟机所绘线条富有生命力与有机感（"energetic, organic lines: there is a slight flutter to the weight, the edges undulate gently like bone ridges or rippling skin"），算法表层并不比单摆绘图机复杂，却以轻盈优雅打动人心。
2. **反“唯技术炫耀/高保真度论”三原则** `[PDF p.172 / 书 p.153]`
   - 当代数字与游戏艺术沉迷于 "fixation on fidelity and technical showiness"，常把视觉保真度误当艺术价值标尺。作者提出三点驳斥：
     1. 所谓“技术卓越（technical excellence）”高度依赖资金、时间、教育等资源；
     2. 文化上片面强调这类标准，会不必要地打击缺乏资源的创作者；
     3. 这根本不是评价艺术的有趣或有效指标（"This is not an interesting or useful metric for evaluating art."）。
   - 核心鼓励："Your art is valuable and valid no matter where you are coming from."（无论你出身何处、拥有何种资源，你的艺术都有效且有价值）`[PDF p.173 / 书 p.154]`。
3. **范围（Scope）不是质量（Quality），二者是独立的坐标轴** `[PDF p.173 / 书 p.154]`
   - 原话："Scope is not quality; it is a separate axis."
   - 警告：在项目收尾微调阶段，创作者极易通过不断堆新特性来试图“改进”作品（如给树加微小动态花朵、给天空加热浪扭曲和大气散射），这只是增加炫目度与范围，并未提升质量。
   - 自检五问：作品现在的感觉与你想要的感觉有何差异？比例是否得当？能否调参调得更好？全作最弱的环节是什么？**能否通过删掉某些东西来改进它（"Could it be improved by removing anything?"）？**
4. **评价算法的隐藏高阶指标：情感相关性（Emotional Relevance）** `[PDF p.173 / 书 p.154]`
   - 原话："We are usually taught to evaluate algorithms in terms of whether they work. But I'd argue that there is another more important metric here that largely goes neglected. Are your algorithms emotionally relevant to your project?"
   - 代码是丰富的表达性语言，同一过程有多种写法，开发者的个体决策本身就是表达管道（"expressive conduit"）。若算法呈现的感觉与预期存在微妙的不协调或疏离感（"dissonance or distance"），说明工具与目标失谐，必须调整算法或调整目标使二者契合。
5. **对称与迭代结构天然直击人类感知** `[PDF p.173 / 书 p.154]`
   - 人类对对称有强烈天性反应，并会自动启动模式识别；少量简单形状施加对称与迭代就能迅速产生抓人的视觉效果。
6. **反思“记号制作（Mark making）”与工具的审美指纹** `[PDF pp.173, 175 / 书 pp.154, 156]`
   - “做记号”不只指画像素、光栅化矢量或绘制 3D 多边形，**也包括把字母拼进字符串（"This might mean adding letters to a string."）**。
   - 特定工具会留下极易辨认的“审美指纹”（"a very distinct fingerprint"，如 2016 年时的 JavaScript 或 Unity 视觉作品一眼可辨）。若不想受制于工具的默认腔调，可非常规地滥用/巧用内置函数，或自写底层绘制例程（虽计算/技术成本更高，但能打开全新的表达空间）。
7. **突破惯性后处理，打破“创作”与“后处理”的刚性边界** `[PDF p.175 / 书 p.156]`
   - 传统实时 3D 后处理局限于暗角（vignettes）、运动模糊、校色、屏幕空间环境光遮蔽（SSAO）等老套路；其实内置工具仍有未开发的广度，自写后处理更是海阔天空。
   - 原话要点："there need not be a rigid boundary between creation and post effects. There is a lot of interesting potential for feedback between the two."（创作与后处理之间不必划死硬边界，二者间的双向反馈潜力巨大）。
8. **人类天生追寻创作者意图（Perception of Intent），透明与克制各有其用** `[PDF pp.175–176 / 书 pp.156–157]`
   - 观者面对人工造物会本能发问：谁做的？过程怎样？创作者当时什么感受？有时创作者会刻意追求晶莹优雅的算法并暴露其运作边界（transparency is desirable）；而在另一些需要丰富变化与意图感的场景中，则必须对抗算法显露机械重复的倾向。
9. **线性扩充素材库无法解决结构性盲区，结果仍是噪声** `[PDF p.176 / 书 p.157]`
   - 原话："If the volume of the solid is insufficient, one can linearly increase one of its dimensions... But this is a linear increase, and does nothing to address structural blindnesses or faults of pattern. When looking at the town, we see only randomly placed diverse buildings. It's still noise."
   - 这是文法与程序生成中最常见的陷阱：只往池子里塞更多种类的单栋建筑，本质是线性增广，无法消除布局盲区与模式缺陷。
10. **以“自我意识（Self-awareness）”和高层抽象规划取代线性堆料** `[PDF pp.176–177 / 书 pp.157–158]`
    - 第一步跃迁：引入能生成**多建筑复合体（multibuilding complexes）**的算法，让围合院落、公园与局部格局涌现；
    - 第二步跃迁：先生成**高层抽象规划（abstract plan）**，定义不同街区的情感基调与形成动因，再让中层复合体与底层单体建筑算法在**感知该规划（with awareness of the plan）**的前提下运行，从而同时获得多样性与意图感。
11. **自然法则与艺术家的审美转译（Mark Mayers 案例结语）** `[PDF p.178 / 书 p.159]`
    - 复杂世界可由简单算法法则组合而成，模仿自然界受普适科学规律支配的运作方式；但最终"it is the artist who interprets what he or she finds most beautiful about these universal laws."（是由艺术家来诠释并提炼这些普适法则中最美的那一部分）。

---

### 3. 书里给的具体做法、步骤与案例

1. **历史原型案例：Desmond Paul Henry 的模拟计算机绘图机** `[PDF p.172 / 书 p.153]`
   - 做法：在军需剩余物资店购入二战模拟轰炸制导计算机，改装其机械运动输出端，将弹道瞄准计算转化为笔尖绘图运动，形成带轻微抖动笔重、骨骼脊线/波纹皮肤般有机质感的艺术线条。
2. **克制范围、提升质量的工作法（配图 Fig. 15.1–15.3）** `[PDF pp.173–175 / 书 pp.154–156]`
   - **反面对比**：收尾时不断给树加微动画小花、给天空加热浪和大气散射（堆范围而非提质量）。
   - **正面步骤**：停手退步 → 审视实际感受与目标感受的落差 → 核查比例与调参空间 → 定位最弱环 → 尝试做减法删除多余元素。
   - **对称/结构与记号案例**：Fig. 15.1（Generated sigils，生成印记）、Fig. 15.2（Generated flowers，少量形状叠对称生成的花卉）、Fig. 15.3（Generated triangle，记号制作示例）。
3. **非常规后处理技巧：魔改误差扩散抖动核（配图 Fig. 15.4）** `[PDF pp.175–176 / 书 pp.156–157]`
   - 具体做法：修改 **Atkinson** 或 **Floyd–Steinberg** 扩散/图案抖动算法（diffusion and pattern-dithering algorithms），向其喂入非常规的扩散核（unconventional diffusion kernels），生成独特纹理风格（如 Fig. 15.4 的 Generated staircase）。
4. **城镇程序生成的三阶段演进对照（核心工程案例）** `[PDF pp.176–177 / 书 pp.157–158]`
   - **反例（Level 0：线性扩充）**：文法往城镇随机摆建筑；嫌重复就不断增加建筑资产种类 → 结果仍是随机乱放的多样建筑（纯噪声，缺乏意图）。
   - **改进（Level 1：中层复合体）**：编写生成多建筑复合体（multibuilding complexes）的算法 → 画面开始浮现围合庭院（walled courtyards）、公园（parks）与局部规律。
   - **完整做法（Level 2：自顶向下的意图感知规划）**：
     1. 先生成抽象城镇规划（各区域氛围、街区形成动因、建筑分布逻辑）；
     2. 中层复合体算法与底层建筑算法读取该规划；
     3. 产出具备空间逻辑的结果：工厂建筑群沿水岸分布（factory complexes along the water）、农业中心远离镇中心（agriculture centers away from the town's center）、集市位于各街区中心（markets at neighborhood centers）。
5. **独立游戏实战案例：Mark Mayers 的《Desolus》（配图 Fig. 15.5）** `[PDF pp.177–178 / 书 pp.158–159]`
   - **项目约束**：单人开发、计算机科学背景、无传统美术训练，制作超现实解谜游戏（探索梦幻地貌、用太阳能驱动神秘科技）。
   - **手工 + 算法混合管线**：
     - 地形：先手工粗建地形轮廓，再用**侵蚀模拟（erosion simulation）**细化肌理；
     - 植被：手工定义一个树种原型，再借助 **SpeedTree** 操控生成参数，按需长出各异的树木。
   - **规避高成本管线的替代策略**：全作**零骨骼绑定角色、零传统动画模型（no rigged characters or animated models）**，转而用精细的 **GPU 粒子系统 + 着色器（shaders）** 抽象传达核心玩法，把精力集中在世界设计上：
     - 核心解谜机关“黑洞”：引力透镜着色器（gravitational lens shader）+ GPU 粒子系统，通过调节颜色、物理力、发射率与着色器参数适配不同关卡；
     - 动态天空系统：着色器控制色彩与大气属性，奠定场景情绪基调；
     - 非有机几何体：分形与程序化网格，例如每张场景都出现的黑色方尖碑（black obelisks）仅通过**按特定模式递归克隆一个简单立方体**生成。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **“范围不是质量，做减法有时比加特性更有效”直接对症当前横向膨胀痛点**：
   - 《无限原野》已堆积 35 卷设计（`docs/统一底层设计/`）与 64 个规则模块（`server-plugin/rules/`），但 `world/actions/core.json` 一度仅 2 个动作、`feat/s2-n1` 推进 754 人需 10.5s/天且第 6 天全城渴死。Schmidt 的收尾五问（尤其是“最弱的环节是什么？删掉什么能变好？”）与亮圳“只许删和修，不新增门禁或审查层”及 `SLIM-1B` 瘦身清理完全同频：当前最该做的不是再加新机制、新规则文件或新验收检测器，而是先把白石镇+5 村首片的“生存—交易—行动—反馈”主干调通、删掉 0 生产调用的孤岛导出与 `E-ACT-WRITER-NOT-READY` 桩。
2. **“线性堆料仍是噪声”精准点破数据表堆砌陷阱**：
   - 往 `world/` 下单纯线性增加 60+ 种食饮或更多 NPC/建筑条目，不仅无法提升修仙世界的真实感，反而暴露了结构性盲区（例如 60+ 种食饮缺 `material` 字段导致全城渴死）。世界真实感来自数据实体之间的**结构关系与规划意图**，而非清单长度。
3. **“把字母拼成字符串也是一种记号制作（Mark making）”与规避平庸工具指纹**：
   - 极简 Web 前端 `client/`（`app.mjs`/`labels.mjs`/`style.css`）与可选 LLM 叙述层，既要避免输出像“枯燥的引擎调试日志”，也要避免落入“千篇一律的 AI 套话网文指纹”。无需堆砌花哨视觉特效，单靠清晰的因果信息层次、留白排版、贴合中西合璧修仙世界的克制行文与规则驱动的细节呼应，就能建立独特质感。
4. **单人/小团队“以简驭繁”的《Desolus》心态**：
   - 如同 Mark Mayers 放弃昂贵的骨骼动画而用粒子与递归法则撑起世界，《无限原野》也不应为每类修仙奇遇或市井琐事手写穷举脚本，而应依托 L0 内核原语（`kernel/rx.mjs`、`det-math.mjs`）和少数高复用领域原语（双分录账本 `economy/ledger.mjs`、时间/气象 `time_env/`、身体代谢 `body/`、社交持有 `social/holdings.mjs`）自然组合出高自由度体验。

#### 可复用
1. **城镇“三层意图感知”生成架构（宏观规划 → 中层复合体 → 底层实例化）**：
   - 可直接复用于 `server-plugin/rules/place/`（`region-bake.mjs`、`zone.mjs`、`heightfield.mjs`、`grid-geom.mjs`）与 `server-plugin/rules/gen/`（`materialize.mjs`、`residents.mjs`、`sample.mjs`）：
     - **宏观规划层**：先依据地形/水系/道路生成郡县与村镇的功能区划动机（临水作坊/码头、外围农田、村镇中心集市、宗祠/官署等）；
     - **中层复合体层**：按区划生成成组的“院落—家户—田产—作坊—商铺”复合结构（打通 `social/holdings.mjs` 与 `economy/endow.mjs`），确保供给链与生计闭环天生自洽；
     - **底层实例层**：在读取上层规划与复合体上下文的基础上生成具体建筑、居民作息与物品库存。全程由 `world/` 数据表与通用规则原语驱动，绝不为某一个村或某一种店写特例。
2. **“手工定基调原型 + 确定性算法细化”的九省 31 郡扩展工作流**：
   - 复用《Desolus》“手工粗建地形 + 侵蚀细化 / 手工定义树种 + SpeedTree 参数化衍生”的模式：在 `world/geo/`、`world/people/`、`world/lore/` 中手工锚定关键州郡风貌、核心原型与约束参数，再交由 `place/heightfield.mjs`、`region-bake.mjs`、`gen/sample.mjs` 配合 `kernel/det-math.mjs` 确定性批量衍生百万级人口与村落（并衔接 `sim/sim-tiers.mjs` 分层模拟）。
3. **规则结算（创作）与叙述/渲染（后处理）的清晰分层**：
   - 将引擎确定性结算产出（事件流与账本变动）视为“本体”，将 `client/` 展示格式化与可选 LLM 叙述视为“后处理”，用极少核心事件结构投射出富有氛围的文字体验。

#### 不适用 / 需警惕及理由
1. **图形渲染细节（像素绘制、GPU 粒子、着色器、Atkinson/Floyd–Steinberg 抖动核、SpeedTree）不直接适用**：
   - 《无限原野》的核心是确定性文字 RPG 规则引擎，前端定位极简（`client/` 仅 473 行），切忌被本章视觉美术案例带偏去投入重图形管线。
2. **“创作与后处理之间无需刚性边界、可双向反馈”在状态写入层严禁照搬**：
   - 本章面向纯视觉艺术，允许生成与后处理互馈；但《无限原野》铁律是**规则引擎是唯一真相**（`docs/产品原则.md`），LLM 叙述层与前端展示层（后处理）**绝对不能反向改写引擎状态**，否则破坏钱物守恒与 `saveDigest` 逐字节确定性重放。反馈只能停留在纯表现层内部（如前端视图布局或叙述修辞上下文）。
3. **警惕以“追求意图感”为借口触碰硬编码与新增门禁红线**：
   - 绝不能为了“让白石镇显得有规划意图”而给特定地点/特定物品写死特例分支（违反亮圳永久红线）；也绝不能为了“自动检查聚落有没有噪声”而在 `tools/accept/` 下新增静态门禁或审查脚本（违反“只许删和修，不新增门禁或审查层”）。意图感必须落入通用的区域/复合体生成原语，靠真实游玩试跑验收。
4. **需「产品拍板」的边界问题**：
   - 在不开 AI 的纯引擎游玩模式下，文字呈现的“记号指纹”应定位为极简账簿/古籍体、还是配合轻量 ASCII/结构化地图面板的交互体，以及九省 31 郡中手工定稿地标与纯程序生成区域的投入比例，需**「产品拍板」**。

---

## Chapter 16: Generative Art Toys（生成式美术玩具）— Kate Compton（PDF pp. 180–193 / 书 pp. 161–173）

### 1. 本章具体在讲什么
本章由知名生成艺术研究者与《Spore》前开发者 Kate Compton 撰写，并包含 Isaac Karth 撰写的《Kasparov's Centaur（卡斯帕罗夫的半人马）》专题短栏。全章系统阐述了**生成式美术玩具（generative art toys / casual creators）**的设计哲学、人机关系模型与工程构建方法。

全章结构共分七部分：
1. **引言（PDF p. 180 / 书 p. 161）**：从陶轮、万花尺（Spirographs）、填词游戏（Mad Libs）、旋转画、大理石纹染纸、扎染等实体美术玩具切入，说明它们如何靠简单选择产生惊艳涌现结果，而数字系统更打破了物理现实边界。
2. **Building Art Toys, for Experts and Novices（面向专家与新手的美术玩具，PDF pp. 180–182 / 书 pp. 161–163）**：解释为何在游戏 PCG 书中专章讲美术玩具——它们复用完全相同的生成算法，但卸下了玩法约束，既可作为新算法的自由试验场，也能将平时退居幕后的**生成器本身推向舞台中央**（配图 Fig. 16.1）。
3. **Experience of Art Toys（美术玩具的体验，PDF pp. 182–183 / 书 pp. 163–164）**：界定美术玩具特有的愉悦感，提出生成器相对用户的三种独立性模式（**工具 / 协作者 / 独立艺术家**，外加彻底放弃控制的混沌冲浪模式），以及让用户感到“归属感”和引发自发分享的**《我的世界》效应（Minecraft effect）**。
4. **Trading Control for Power（以控制权换取力量，PDF pp. 183–185 / 书 pp. 164–166）**：全章核心理论——对比专业艺术工具（Photoshop、Maya、1963 年 Sketchpad）与面向自足性创作活动（autotelic activity）的美术玩具（Spore、Instagram、万花尺、陶轮），剖析如何通过**裁剪可能性空间**过滤掉“丑陋涂鸦”、让普通人稳定获得超能力。中间穿插 Isaac Karth 的专栏 **Kasparov's Centaur**（从摄影催生印象派、卡斯帕罗夫“人机半人马国际象棋”到神经风格迁移与 Strangethink 的《Joy Exhibition》）。
5. **Design and Construction of Art Toys（美术玩具的设计与构建，PDF pp. 185–191 / 书 pp. 166–172）**：提出模块化的 **“3+1 乐高积木”设计模式（输入 Inputs → 数据与变换 Data and Transformations → 渲染 Rendering + 可选的社交/分享机制）** 及配套可打印设计卡牌（Fig. 16.2）；逐一深入讲解**输入管线宽度与连续反馈**、**手势追踪的四种高保真数据建模法（点与旋转 / 连通性与网格 / 姿态曲线 / 力与加速度，配图 Fig. 16.3）**、**画布与记号本体**、**累加式（Additive）与参数化（Parametric）渲染及其折中**、**“DNA 字符串”间接参数化渲染**、**时间参数与物理模拟驱动**。
6. **Outside the Generator: Judgment, Sharing, and Curation（生成器之外：评判、分享与策展，PDF pp. 191–192 / 书 pp. 172–173）**：探讨外围循环——不同媒介的**评判延迟（judgment latency）**、恶搞自动评判的玩法、以及纯策展驱动的群体社区（*Picbreeder*）。
7. **Conclusions: Creativity for Anyone（结语：人人的创造力，PDF p. 192 / 书 p. 173）**：总结覆盖不同审美光谱的美术玩具生态。
8. **空白页与文本勘误说明（PDF pp. 192–193）**：PDF p. 192 / 书 p. 173 原文存在两处轻微印刷/OCR 瑕疵——`online tool to browser neural network–generated images`（`browser` 应为动词 `browse`）与 `Picbreede r`（OCR 断字空格）；PDF p. 193 为章节末尾空白页。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **万物皆可作“程序化画笔”** `[PDF pp.180–181 / 书 pp.161–162]`
   - 美术玩具与游戏 PCG 共用底层算法，但没有玩法限制（"don't have the same gameplay-based restrictions"），适合自由探索与跨界复用算法。
   - 原话："I can't think of a single algorithm that couldn't be turned to making art, so keep your eyes open for new potential procedural paintbrushes."（我想不出有任何算法不能拿来创作艺术，要随时留心潜在的程序化画笔）。
2. **让生成器从幕后配角变成舞台主角** `[PDF pp.181–182 / 书 pp.162–163]`
   - 在传统游戏中玩法是主角、PCG 是隐形或背景配角（AI 移动、天空贴图、树木）；在美术玩具里，用户直接控制、反馈、探索与策展生成器，**生成器本身成为秀场中心**（"now it's the star of the show and the center of attention"）。
3. **平衡准则：比铅笔聪明，但让用户觉得自己在掌舵** `[PDF p.182 / 书 p.163]`
   - 原话："The tool needs to be smarter than a pencil, but also let the user feel like they're in charge."
4. **用户与生成器的三种核心关系模式（加一种混沌模式）** `[PDF p.182 / 书 p.163]`
   - **工具（Tool）**：放大或约束用户输入，使产出比用户自身技艺和投入更庞大、复杂、精良；
   - **协作者（Collaborator）**：提供灵感、建议新方向和修改，激励缺乏思路的用户；
   - **独立艺术家（Artist itself）**：生成器自主产出内容，用户通过引导方向探索可能性空间，并收集、策展、分享自己钟意的子集；
   - **混沌冲浪（Chaotic surfing）**：干脆放弃理解控制机制，享受在生成浪潮上失控冲浪的乐趣（如《Become a Great Artist in Just 10 Seconds》）。
   - 无论哪种模式，核心体验必须满足两点：**快速且愉悦地探索丰富多变的可能性空间**，以及**用户对产出物的个人归属感（ownership）**（无论源于被放大的创作技艺，还是源于甄选的好品味）。
5. **“工具隐身”与《我的世界》效应（Minecraft effect）** `[PDF p.183 / 书 p.164]`
   - 原话："Saying 'I'm really good at this' is a much more powerful feeling than 'this generator is good at this.'"（让用户感叹“我真擅长这个”，远比“这个生成器真厉害”更有感染力）。
   - 优秀工具会让用户忘掉工具的存在；当用户在社交媒体炫耀自己的创作力时，会共生式地推广产品——作者称之为 **Minecraft effect**。
6. **核心设计律：以控制权换取力量（Trading Control for Power）** `[PDF pp.183–184 / 书 pp.164–165]`
   - 区分 **art tools（专业工具）** 与 **art toys（美术玩具）**：专业工具（Sketchpad、Photoshop、Maya）假设用户胸有成竹、需完成特定外部目标，故必须高度灵活复杂、交出全部控制权；而大众创作多属**自足性活动（autotelic activity）**——即以活动本身为目的、其心理与健康益处不取决于技艺高低而取决于投入感。
   - 自足性用户乐于让渡控制权给生成器，以换取“超能力”（"autotelic users are willing to cede control to a generator, as long as it gives them more power"）。
   - **可能性空间剪枝原理**：一支自由画笔的空间极大，虽包含伦勃朗名画，但绝大多数区域是丑陋混乱的涂鸦，新手几乎必然落入涂鸦区；万花尺将自由度锁为离散选择 + 单维往复，空间虽小但**处处皆精彩（universally interesting stuff）**；陶轮自动化旋转这一维度，将 3D 捏塑降维成“内外 + 上下”2D 操控，更快更稳地通向满意作品。
7. **卡斯帕罗夫的半人马法则（Isaac Karth 专栏）** `[PDF pp.184–185 / 书 pp.165–166]`
   - 1998 年卡斯帕罗夫在对阵托帕洛夫的“高级国际象棋（advanced chess）”中开创**半人马棋艺（centaur chess / cyborg play）**：人机协同强于单独人类也强于单独机器，双方互补短板——机械重复工作交给机器自动化，解放人类专注表达与决策（"The human is still playing the game, but the rote work has been automated, freeing the player to express themselves."）。
   - 新媒介往往反向重塑旧艺术（如摄影促成印象派拥抱主观笔触，而印象派的松散笔触又恰好在当代神经风格迁移中更容易产出连贯结果）。
8. **警惕“姿势识别”丢弃 99.99% 用户输入：高自由度必须配连续反馈** `[PDF pp.185–186 / 书 pp.166–167]`
   - 评估输入要看**数据管线“宽度”（width）**：键盘是稀疏二值事件；鼠标是连续 2D 流；Leap Motion 单帧含 50–100 个数据点（手腕 3D + 每指关节约 1.5 自由度）。
   - 严厉批评：许多体感应用执着于识别离散“姿势（pose）”，把宽阔连续流硬压成类似键盘的离散二值事件，相当于**开局就丢掉了 99.99% 的用户输入**（"they've discarded 99.99% of the user's input before they start"），必然导致糟糕的交互反馈。高自由度输入必须提供时间与空间上**连续的实时反馈**。
9. **累加式（Additive）vs. 参数化（Parametric）渲染的数学本质与交互差异** `[PDF pp.189–190 / 书 pp.170–171]`
   - **累加式**：`final buffer = f_e(f_d(f_c(f_b(f_a(buffer)))))`（依赖先前画布状态不断叠加演化，不丢弃旧态，无法直接回改早期单笔，只能撤销回退）。
   - **参数化**：`final buffer = f(a, b, c, d, e..., initial buffer)`（无画布记忆，每次从参数全量重算，支持事后修改任意历史参数/笔触并动态重渲染）。
   - 二者边界灵活：在缓冲区引擎中可每帧清屏实现参数化、不清屏实现低成本残影累加、或每帧叠半透明遮罩实现渐隐轨迹。
10. **“DNA 字符串”与可热插拔的 Input–Model–Rendering 管线** `[PDF pp.190–191 / 书 pp.171–172]`
    - 用一组连续浮点数（如 30 维数组）作为“DNA”映射生成规则，使产物空间既多样又**连续（continuous）**——一旦连续，就可无缝接入演化筛选、时间插值（`lerp`）、音频分析或体感控制器。
    - 架构威力：搭好 `input–model–rendering` 解耦框架后，只需替换任意输入端或渲染端，就能诞生全新的趣味玩具。
11. **评判延迟（Judgment Latency）决定外围设计难度** `[PDF pp.191–192 / 书 pp.172–173]`
    - 视觉造物（如《孢子》生物编辑器）可**瞬间评判**好坏；而**音乐、故事、游戏**等作品的评判步骤需要几秒、几分钟乃至数小时（"for artifacts like music, stories, or games, this 'judgment' step can be several seconds to minutes to hours long!"）。
    - 即使完全不给创作控制权、只给策展点击权（如 *Picbreeder*），用户在广阔空间中发掘奇珍并分享时依然能获得强烈自豪感。

---

### 3. 书里给的具体做法、步骤与案例

1. **算法跨界复用清单** `[PDF p.181 / 书 p.162]`
   - 《Spore》行星生成的粒子技术 → 活过来的交互绘图工具；
   - L-系统（Lindenmayer systems，常用于游戏背景树木）+ 演化算法 → 迭代培育超现实花朵的应用（Fig. 16.1）；
   - 上下文无关文法（CFG，用于地牢关卡与马里奥平台）→ 音乐与诗歌生成；
   - 群体算法（Flocking，用于 NPC 战斗走位）→ 舞蹈编排生成器；
   - 延伸阅读：作者博文《So You Want to Build a Generator》。
2. **“3+1 模块化乐高积木”设计与可打印卡牌法（配图 Fig. 16.2）** `[PDF pp.185–186 / 书 pp.166–167]`
   - 四个积木槽位：**Inputs（输入）+ Transformations（变换）+ Rendering（渲染）+ 可选 Social/Sharing（社交分享）**。
   - 配套工具：作者制作了可打印实体设计卡（脚注 `*`：`http://www.galaxykate.com/arttoys/arttoy-cards.pdf`）。Fig. 16.2 展示的卡牌类别及实例包括：
     - `input`：`global wind speed`（全球风速）、`face tracking`（面部追踪）、`kinect`；
     - `inputModifier`：`interactors and viewers aren't the same species`（交互者与观看者不同物种）、`embedded in a tree`（嵌入树中）；
     - `transformation`：`point distribution`（点分布）、`Stipplegen`、`simulate braitenberg vehicles`（模拟布莱滕贝格车）；
     - `output` / `outputModifier`：`on a dress at a fashion show`、`projection on very small screen`、`LED brightness`、`projection on/in living being`、`drawings on persistent surface`。
3. **高维输入保留与四种抽象变换实战（以 Leap Motion 手部追踪为例，配图 Fig. 16.3）** `[PDF pp.186–188 / 书 pp.167–169]`
   - **正反案例对照**：
     - 正例：Chris Milk 的三联投影装置 *The Treachery of Sanctuary*（影子作输入，抬臂则指影延展成羽翼、曲指则羽毛同步开合，时空连续反馈让孩童也能秒懂）；
     - 反例：只做离散姿势识别的体感应用（丢弃 99.99% 连续数据）。
   - **同一份手部原始数据的 4 种无损建模变换**：
     1. **点与旋转（Points and Rotations）**：追踪各关节 3D 坐标（相对假想画布平面的穿越事件）与骨骼指向 3D 向量，沿骨骼向外延展几何体；
     2. **连通性与网格（Connectivity and Meshes）**：构建指骨边图、指尖临近动态连边，双手同现时生成 Voronoi 连通图（“程序化翻花绳”）；
     3. **姿态曲线（Gestural Curves）**：记录关节在空间移动的不可见动画曲线，用不同笔刷换肤或作为后续动作路径（Google *Tilt Brush*）；
     4. **力与加速度（Forces and Acceleration）**：从位移推算 3D 速度、加速度与隐含力，再对照放松手势计算手指弯曲/伸展的应力；既可直接绘成向量箭头/叠加轨迹成画（Fig. 16.3 左为实时向量、右为累加运动轨迹），也可作用于手中粒子、模拟智能体或像素颜色缓冲区。
4. **渲染本体与架构对照（引用 Alvy Ray Smith《Varieties of Digital Painting》）** `[PDF pp.188–191 / 书 pp.169–172]`
   - **核心概念**：Canvas（像素/复合缓冲区或矢量/3D 场景图）与 Mark（半永久元素/操作，可读取画布如模糊刷、漫水填充，且数字记号可变形、流动、删除）。
   - **软件对比 1（2D）**：MS Paint（持久化像素缓冲，只覆写不销毁） vs. Adobe Illustrator（无持久缓冲，场景图变动时重绘到临时缓冲）。
   - **软件对比 2（VR 同一输入的不同底层）**：Oculus *Medium*（**累加式** 3D 体素缓冲，无法回头改早期笔触，只能撤销） vs. Google *Tilt Brush*（**参数化**矢量场景图，可随时改旧笔触，并渲染为动态曲线、粒子特效或纹样丝带）。
   - **半透明折中技巧**：Processing / HTML Canvas 不清屏实现残影（如 Windows 纸牌胜利动画、微软 3D 管道屏保），或每帧盖一层半透明矩形实现柔和渐隐拖尾。
5. **高级/间接参数化与模拟驱动案例** `[PDF pp.190–191 / 书 pp.171–172]`
   - **作者的 30 维浮点数花卉原型**：30 个浮点数数组（“DNA 字符串”）→ L-系统规则 → 分别对接用户点击演化、时间 `lerp` 缓动、音频分析仪（随音乐变形）和 Leap Motion（随手势变花）。
   - **时间作参数**：艺术游戏 *Panoramical* 用 9 个 2D 滑块提供 18 个参数，加上时间作为第 19 个参数，每个关卡用不同连续参数函数将其同时映射为音乐与动态 3D 几何景观。
   - **模拟与力场驱动**：点集/图转 Voronoi 图或 Delaunay 三角剖分生成 3D 网格或智能体寻路网；经典装置 *Text Rain*（Camille Utterback & Romy Achituv, 1999）让天降文字被观者影子阻挡、滑落或积聚，同理还可施加风场、引力井、水流。
6. **生成器之外的评判与策展案例** `[PDF pp.191–192 / 书 pp.172–173]`
   - *Spore Creature Creator*：视觉即时评判、高亲和力（对比专业软件 Maya）；
   - *Become a Great Artist in Just 10 Seconds*（Michael Brough & Andi McClure）：要求用户临摹静物/风景并给出自动评分，但只允许按键触发荒诞故障艺术滤镜，戏谑艺术学院与自动化评判；
   - *Picbreeder*：纯策展模式，用户只靠点击喜欢的神经网络生成图来“杂交”后代，依然乐于在可能性空间里淘宝并分享；
   - *Joy Exhibition*（Strangethink，Isaac Karth 专栏）：VR 画廊里唯一工具是数十亿把规则各异的程序化喷枪，体现“半人马艺术”。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **“以控制权换取力量”破解极高自由度文字 RPG 的新手空白页瘫痪**：
   - 《无限原野》追求“世界上最自由的文字 RPG”，但完全开放的空白命令框就像一根白纸上的自由画笔——高手能画出奇招，新手极易迷失在“我此刻能做什么、会触发什么后果”的茫然里。借鉴“陶轮/协作者”思路，在不阉割底层自由度的前提下，前端（`client/`）可根据玩家当前所在地、持有物、时间与人际关系，**由引擎通用规则动态派生出上下文建议行动**（注意：纯粹由规则与数据表推导，绝不写死剧情选项），既给新手“握住陶轮”的上手力量，又保留完全自由的输入通道。
2. **“卡斯帕罗夫的半人马”精准锚定 玩家 × LLM × 规则引擎 的三角分工**：
   - 正如半人马棋艺把机械繁琐的算路交给机器、把意图与审美还给人类，《无限原野》让规则引擎承担枯燥但必须零差错的双分录守恒（`economy/ledger.mjs`）、作息代谢（`body/`）、时间气象（`time_env/`）与因果记录；玩家专注自由抉择与奇思妙想；可选 LLM 仅做自然语言翻译与结算后叙述，绝不越权改状态。
3. **拒绝“丢弃 99.99% 输入”：提升动作原语表现力与世界内连续因果反馈**：
   - 《无限原野》此前 `world/actions/core.json` 一度仅 2 个动作，且存在 `E-ACT-WRITER-NOT-READY` 桩——若把玩家千变万化的意图强行压缩进寥寥几个硬邦邦的离散入口，或失败时只吐生硬报错，就犯了 Compton 批评的“离散姿势识别丢弃输入”之病。动作层（`rules/act/`）应以参数化的通用动作原语承载多样意图，并在条件不满足时返回**具体、细粒度、贴合世界观的因果反馈**（缺何材料、哪项体能/技能/关系受阻），让玩家像玩 *The Treachery of Sanctuary* 一样通过即时因果反馈自然学会世界规律。
4. **“评判延迟（Judgment Latency）”解释为何单测假绿频发，并指向快速试玩切片**：
   - Compton 指出“故事与游戏的评判需要几分钟甚至几小时”。《无限原野》此前依赖 700+ 单测与 50–90 分钟云上全量验收，结果 35 次合并有 17 次被迫改旧测试甚至按 bug 误差反算断言，且真跑 `feat/s2-n1` 第 6 天全城渴死——本质就是用微观断言替代了对长程涌现系统的整体评判。必须大幅缩短“修改规则 → 真实游玩/快速多日演化观测”的评判延迟（把 754 人 10.5s/天打下来，尽快让垂直切片可直接上手试玩）。
5. **“工具隐身与 Minecraft 效应”校准产品体验重心**：
   - 玩家在《无限原野》中炫耀的应该是“我靠低买高卖/拜师学艺在白石镇活成了传奇”，而不是“这套双分录架构真复杂”。复杂的底层规则（L0 内核与 64 个规则模块）应当隐身在顺畅、真实、令人有归属感的角色经历之后。

#### 可复用
1. **“累加式（Additive）vs. 参数化（Parametric）”的状态与派生分层模式**：
   - 可直接用于理清《无限原野》的状态持久化与性能瓶颈（支撑从 754 人 10.5s/天扩展到全规模百万级人口）：
     - **累加式（持久化演进）**：双分录账本（`economy/ledger.mjs`）、不可篡改的因果事件源、人物记忆/关系变迁、存档快照（`kernel/save.mjs`），确保因果可追溯与 `saveDigest` 逐字节确定性重放；
     - **参数化（无状态按需重算）**：地形高度场（`place/heightfield.mjs`）、季节/历法/天气基线（`time_env/calendar.mjs`、`season.mjs`、`weather.mjs`）、派生属性公式（`kernel/rx.mjs`）以及远方非活跃区域的粗粒度时间推进（`sim/sim-tiers.mjs`）。把能参数化的全部改为由确定性种子 + 时间参数按需计算，避免对百万人口逐帧累加写入。
2. **“Input → Data/Transformations → Rendering（+ Sharing）”的解耦管线**：
   - 天然对应《无限原野》的 `client/`（与可选 LLM 理解层）→ `server-plugin/index.mjs`（`init`/`act`/`saveSlot`/`loadSlot` 及规则引擎）→ `client/` 视图渲染（与可选 LLM 叙述层）。保持这三段严格解耦，既能保证“不开 AI 完整游玩全部玩法”，也能让不同前端表现或外部交互端像乐高一样热插拔，而不触动核心规则层。
3. **“连续/结构化维度向量（DNA 字符串）”驱动实体生成**：
   - 复用 Compton 用 30 维浮点 DNA 映射 L-系统的思路，把 `world/ontology/dimensions/*.json` 中的通用维度作为人、精怪（`body/species.mjs`）、物产、地貌的统一参数空间，经由 `gen/sample.mjs`、`gen/materialize.mjs` 与通用规则映射出生理需求、作息与经济行为，从根本上杜绝为每类新物种/新商品写死特例代码。

#### 不适用 / 需警惕及理由
1. **“美术玩具无玩法约束、可放纵狂野失控”不适用于核心规则层**：
   - Compton 明确将 art toys 的自由建立在“没有玩法与游戏平衡约束”之上；而《无限原野》以**钱物守恒、因果真实、生态自洽**为立身之本，不能容忍失控的“故障艺术式”随机（如经济通胀崩盘、莫名缺料导致全城渴死）。生成的惊喜必须发生在严密守恒法则的涌现之内。
2. **“纯策展无操控模式（*Picbreeder*）”不适用于 RPG 核心循环**：
   - 文字 RPG 的核心乐趣是角色扮演与带真实代价的行动抉择，玩家不是站在世界外点选“喜欢/下一批”的策展人；该模式最多只在开局生成世界种子或挑出身的边缘环节有极有限参考价值。
3. **VR/Kinect/Leap Motion 物理传感变换与像素画布渲染技术不适用**：
   - 本项目为文字 RPG + 极简 Web 端，无需引入任何高维体感或图形画布渲染机制。
4. **严防借“美术玩具/降低门槛”之名违反红线**：
   - 不得把“用约束换力量”做成面向特定剧情/特定物品的硬编码快捷按钮或特例动作分支（触犯亮圳永久红线）；
   - 不得借“缩短评判延迟”为名在 `tools/` 下另起炉灶搭建新的重型自动化审查框架或门禁层（违反“只许删和修，不新增门禁或审查层”）。缩短反馈环路应靠优化引擎性能（如接入 `sim-tiers.mjs`、修补缺失的 `material` 数据）、补齐真实可玩动作与轻量端到端试玩，而非造新治理机器。
5. **需「产品拍板」的边界问题**：
   - 前端交互默认形态如何在“纯自由输入（高控制、高门槛）”与“引擎动态推导的上下文推荐动作列表（让渡部分输入形态以换取上手流畅度）”之间配比，需**「产品拍板」**；
   - 是否在主游戏之外提供面向玩家社区的轻量分享物（如确定性世界种子分享、角色生平编年史/因果账本导出，借力 Minecraft effect），属于产品外围范围取舍，需**「产品拍板」**。

---

<!-- unit:u11 pages:194-205 -->

# u11 逐页精读：Chapter 17 Audio and Composition & Part III Procedural Narrative（PDF pp. 194–205 / 书 pp. 175–186）

> **阅读范围与页面完整性说明**：本单元覆盖 CRC Press 2017 第 1 版完整版 PDF 第 194–205 页，包含两大部分正文及两页印刷留白：
> 1. **Chapter 17: Audio and Composition**（Bronson Zgeb, KO_OP Mode）：`PDF p.194–202 / 书 p.175–183`（全文完整，无 OCR 错字或截断）。
> 2. **空白页**：`PDF p.203 / 书 p.184`（第 17 章章末偶数空白页，无内容）。
> 3. **Part III: Procedural Narrative（第三部分导言页）**：`PDF p.204 / 书 p.185`（正文完整）。
> 4. **空白页**：`PDF p.205 / 书 p.186`（第三部分扉页背面空白页，无内容）。

---

## Chapter 17: Audio and Composition（PDF p.194–202 / 书 p.175–183）

> 作者：Bronson Zgeb（KO_OP Mode）

### 1. 本章具体在讲什么

本章以作者所在工作室 KO_OP Mode 开发的体验型游戏《Skipping Stones》（玩家在海滩捡石子向水面打水漂，通过石子弹跳实时生成音乐）为贯通全章的工程案例，系统拆解了一套轻量、可落地的程序化音频与作曲系统的完整构建过程。全章按程序化音频的两大核心组件——**发声（producing sound）**与**作曲（composing）**——清晰划分为两大主体与结语：

1. **《Skipping Stones》中的程序化音频 / 发声层（`PROCEDURAL AUDIO IN SKIPPING STONES`，PDF p.194–196 / 书 p.175–177）**：
   - **采样（Sampling）**：对比"基于采样的合成"与"引擎内全合成"两种路线，阐明为何选择前者（省 CPU、易实现、可复用现成乐器与音效库），并引入采样器（sampler）靠变速调制音高的基础机制。
   - **音高（Pitch）**：简明科普西方 12 音与 11 个可闻八度、音符的物理频率本质（A4 = 440 Hz），点明相邻音符频率比恒定这一关键数学性质，说明用少量采样即可模拟宽音域乐器，以及过度变速拉伸导致的音色劣化边界。
   - **实现（Implementation）**：给出 Unity 中的落地方法——统一载入 C 音采样（通常 C3），按固定比值累乘建立浮点 pitch 查找表，并附上 1–6 八度 12 音频率对照表（Table 17.1）。
2. **《Skipping Stones》中的程序化作曲 / 作曲层（`PROCEDURAL COMPOSITION IN SKIPPING STONES`，PDF p.196–202 / 书 p.177–183）**：
   - 总体方法论是将乐理原则编成软件，再借助随机规则或统计模型模仿真实作曲家风格。
   - **节拍（Beat）**：解决物理弹跳时间不可控导致"像猫在钢琴上走"的问题——构建内部节拍器将弹跳事件量化到拍点（及半拍/四分/八分/十六分拍细分），展示 Unity `InvokeRepeating` 代码与复音音频源池调度，警示协程 `WaitForSeconds()` 漂移问题，并补充包络（envelope）控音长的扩展方式。
   - **音阶与音程步长（Scale & Steps）**：解释乐理并非绝对科学而是引导"好听"的经验法则；介绍音阶、主音/根音、全音与半音步长，给出大调、小调、五声大调的步长数组；剖析如何避免"像练钢琴"的顺序遍历与毫无张力的纯随机乱跳，提出带"动量（momentum）"的类状态机旋律遍历，并以五声大调对比大小调阐释"张力与释放（tension and release）"。
   - **和弦（Chords）**：提供在音阶内"隔一取一"（1-3-5、2-4-6、3-5-7）的快速和弦构造法，说明音程差异如何决定大/小三和弦的情绪色彩，以及通过转位（first/second inversions）丰富声部排列（voicings）。
   - **动机与重复（Motif and Repetition）**：针对玩家打水漂节奏断续、无法套用传统连续乐曲"小节（bar）"的特点，创造性地以"每次掷石 = 1 小节、每 4 掷 = 1 乐段"建立动机重复与变奏结构，配合沉水终止音构建张力与收束，再用随机快速琶音、和弦替换做即兴华彩；最后揭晓双石同时投掷机制下的**主奏乐器**与**伴奏乐器**分工。
3. **结语（`CONCLUSION`，PDF p.202 / 书 p.183）**：
   - 总结每次给引擎增加少量乐理规则都能显著拉升听感；推荐两本重实操的乐理书；点明程序化音频的终极要义在于**人类创作者（设计好乐器采样）与算法作曲引擎的协同平衡**。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **程序化音频的二分架构** `[PDF p.194 / 书 p.175]`：
   - 原话：*"There are two major components to a procedural audio system ...: producing sound and composing."*
   - 要点：先把"怎么发声（音色/采样器）"与"怎么组织声音（作曲引擎）"拆清，再分步实现。
2. **优先采样合成而非全程序合成的务实工程权衡** `[PDF p.194 / 书 p.175]`：
   - 原话：*"synthesizing complex audio can put a big strain on your CPU. A sample-based approach gives you all the power of your existing instruments, synthesizers, and sound effects (SFX) libraries, and is simpler to understand and implement."*
   - 要点：引擎内全合成门槛高、CPU 消耗大；采样合成只需最基础的变速变调能力即可起步，并直接继承现有高质量乐器与音效资产。
3. **音名只是标签，真正关键的是恒定的相邻频率比** `[PDF p.195 / 书 p.176]`：
   - 原话：*"The names of the notes are just names, nothing more."* / *"the ratio between a note and its neighbors is always the same ... From any note, you can multiply its pitch by the same known value and land squarely on a neighboring note. This is the key to sample-based synthesis."*
   - 要点：西方 12 音在约 11 个八度循环（超出即人耳不可闻）；音符本质是振动频率（如 A4 = 440 Hz）。跨半音倍率恒定，是用单采样映射全音阶的数学基础。
4. **单采样变速拉伸存在音质硬边界** `[PDF p.195 / 书 p.176]`：
   - 原话：*"there's only so far you can stretch a given sample before it sounds terrible ... you don't expect to go beyond a couple octaves up and down."*
   - 要点：变速拉伸超出上下约一两个八度后音质会严重失真；需要宽音域时应采用"多采样分段覆盖"（如每隔一个八度放一个基准采样）。
5. **统一基准音高可简化多乐器同步** `[PDF p.196 / 书 p.177]`：
   - 原话：*"since all my instruments are loaded with a sample in C, I know that the same pitch across all my instruments will produce the same note."*
   - 要点：所有乐器都统一加载 C 音采样（通常 C3），同一张 pitch 查找表即可跨所有乐器保证音高对齐。
6. **物理事件直接发声会导致听感失控，必须用节拍器做量化对齐** `[PDF p.197 / 书 p.178]`：
   - 原话：*"Our bounces were physically driven ... As a result, the music sounded more like a cat walking across a piano than actual music."*
   - 要点：玩法物理事件的发生时刻与音乐节拍天然脱节，必须引入内部节拍器作为中介缓冲队列，将异步输入量化到合法拍点或细分拍点。
7. **红旗警告：切勿用多线程或 `WaitForSeconds()` 协程维持音乐节拍** `[PDF p.197 / 书 p.178]`：
   - 原话：*"You may be tempted to try using multithreading (or in the Unity engine, using 'Coroutines'), returning a call to WaitForSeconds(), but in practice, this is prone to drifting off beat over time."*
   - 要点：协程等待或朴素多线程调度会随时间累积误差导致走拍（drift），应使用更稳定的周期调度（如 Unity 的 `InvokeRepeating`）。
8. **乐理不是死科学，而是通往"好听"的经验指导原则** `[PDF p.198 / 书 p.179]`：
   - 原话：*"the 'rules' of music theory were developed over centuries of observation and experimentation, which is to say that it is not a science. Music theory should be thought of more as guiding principles to lead you toward something that's generally accepted as 'sounding good.'"*
   - 要点：程序化设计无需照搬整套学院乐理，抓住"约束合法选项、引导情绪"的最小集合即可让计算机发挥作用。
9. **音阶的核心作用是划定允许区与禁区，并塑造情绪基调** `[PDF p.198–199 / 书 p.179–180]`：
   - 原话：*"The purpose of a scale is to provide structure by telling you which notes you're 'allowed' to use, that is, out of the 12 notes in Western music, which ones are OK and which are off-limits."*
   - 要点：大调偏明快、小调偏忧郁；根音不宜频繁变动（"unless you know what you're doing"），《Skipping Stones》仅在开局定根音并随昼夜时段切换。
10. **旋律生成须避开两个极端：机械顺序遍历与纯随机乱跳** `[PDF p.199 / 书 p.180]`：
    - 原话：*"Just traveling up or down the scale in order isn't very interesting, as it sounds more like somebody practicing piano than playing a piece."* / *"it's not necessarily a good idea to jump around the scale entirely randomly."*
    - 要点：前者像机械练琴，后者破坏音级之间的张力与解决逻辑；应用带方向动量（momentum）的受限状态机在局部步长内游走。
11. **"永远不会难听"的代价是失去张力与释放** `[PDF p.200 / 书 p.181]`：
    - 原话：*"The pentatonic major scale is just the major scale, but with the fourth and seventh notes removed. As a result, any sequence of notes sounds good, but it's impossible to build a sense of tension and release."*
    - 要点：五声大调去掉了张力最强的第 4、第 7 音，虽怎么排都和谐，却也丧失了紧张—释放的戏剧推进感；在大小调中可显式制定规则（如 4/7 音之后倾向回到根音）来营造起承转合。
12. **结构感来自"动机 + 重复"，生命力来自适度打破可预测性** `[PDF p.200–201 / 书 p.181–182]`：
    - 原话：*"the idea of motif and repetition gives procedural composition structure, but after some time it can start to sound predictable and dull. For variety, I added in little flourishes here and there to give the music a more improvisational feel."*
    - 要点：纯随机没有结构，纯重复会陷入单调乏味；必须先用乐段与动机建立预期，再用琶音、偶发和弦等即兴装饰音打破呆板。
13. **主次声部分工原则：核心承载结构，陪衬放松规则** `[PDF p.201–202 / 书 p.182–183]`：
    - 原话：*"The accompanying instrument didn't have as many rules associated with it as the primary instrument. Because of its generally softer and dreamier quality, nearly anything it played sounded good, as long as it supported the primary instrument."*
    - 要点：并非每个层级都需要同样严密的规则；只要伴奏与主奏保持同调且音色柔和，就能放宽规则交由 RNG 自由探索，既省复杂度又添层次。
14. **最终原则：人工创作与算法生成必须协作平衡** `[PDF p.202 / 书 p.183]`：
    - 原话：*"It's important to understand that the beauty and expressiveness in the Skipping Stones audio engine didn't come from just the procedural composer, but also the instruments designed by our human composer to work within the engine. As in other aspects of procedural game design, we must find a balance between authored and algorithmic elements, and the two must collaborate in order to achieve the best results."*
    - 要点：算法不能脱离优质人工基础资产独舞，而应与人类创作者为引擎量身打造的部件彼此成就；同时作者指出在有限预算与工期内做到"刚好补齐缺口"即可结项（"while working within our time and budget" / "we had to end the project"）。

---

### 3. 书里给的具体做法、步骤与案例

#### （1）采样器与音高查找表实现（PDF p.195–196 / 书 p.176–177）
- **基准录制**：为每件乐器准备单音 C 采样（通常 C3）；如需超出 ±1–2 八度，则每隔一个八度多备一份采样。
- **音高倍率表计算**：在 Unity 中将 `AudioSource.pitch` 设为浮点倍率（`1` = 原速原音，`0.5` = 降八度，`2` = 升八度）。计算相邻半音频率比（约为 $2^{1/12} \approx 1.059463$）并累乘建表：
  - C → `1`
  - C# → `1.059463`
  - D → `1.122462`（以此类推至所需音域）
- **原文图表数据（Table 17.1: Pitch Values by Note and Octave，PDF p.196 / 书 p.177）**：列出 1–6 八度 12 个音的精确频率值（单位 Hz；注：原表标题写作 "Pitch Values" 且按 A 到 G#/A♭ 排序，实际数值为十二平均律频率）：
  - A：`55.00, 110.00, 220.00, 440.00, 880.00, 1760.00`
  - A#/B♭：`58.27, 116.54, 233.08, 466.16, 932.33, 1864.66`
  - B：`61.74, 123.47, 246.94, 493.88, 987.77, 1975.53`
  - C：`65.41, 130.81, 261.63, 523.25, 1046.50, 2093.00`
  - C#/D♭：`69.30, 138.59, 277.18, 554.37, 1108.73, 2217.46`
  - D：`73.42, 146.83, 293.66, 587.33, 1174.66, 2349.32`
  - D#/E♭：`77.78, 155.56, 311.13, 622.25, 1244.51, 2489.02`
  - E：`82.41, 164.81, 329.63, 659.26, 1318.51, 2637.02`
  - F：`87.31, 174.61, 349.23, 698.46, 1396.91, 2793.83`
  - F#/G♭：`92.50, 185.00, 369.99, 739.99, 1479.98, 2959.96`
  - G：`98.00, 196.00, 392.00, 783.99, 1567.99, 3135.96`
  - G#/A♭：`103.83, 207.65, 415.30, 830.61, 1661.22, 3322.44`

#### （2）节拍器、复音池与包络（PDF p.197–198 / 书 p.178–179）
- **事件量化流**：`石子触水物理事件 → 提交给内部节拍器队列 → 节拍器下一拍/细分拍触发 ProcessAudioSources → 从受限音频源池取下一个空闲 AudioSource → 写入音量/音高/滤波器参数并播放`。
- **细分拍技巧**：每需要多细一层节拍（半拍、四分拍、八分拍、十六分拍）就把 BPM 翻倍（例：180 BPM 每 tick 视作半拍即等同 90 BPM 的半拍网格）。
- **Unity 核心调度代码**：
  ```csharp
  InvokeRepeating("ProcessAudioSources", (60/bpm), (60/bpm));
  ```
  - **正反对比**：用 `InvokeRepeating` 保持节拍稳定；反例是用多线程或 Unity 协程 `WaitForSeconds()`，长时间运行后会明显漂移脱拍。
- **程序化音长控制（包络 Envelope）**：《Skipping Stones》大多直接沿用采样原始长度，但若需程序化控制全音符/二分音符/四分音符，可在经过指定拍数后动态衰减该 AudioSource 音量，衰减至 0 时关闭。

#### （3）音阶数据表与带阻尼动量的旋律遍历（PDF p.198–200 / 书 p.179–181）
- **步长数组编码**：
  ```csharp
  int[] Major = {2, 2, 1, 2, 2, 2, 1};
  int[] Minor = {2, 1, 2, 2, 1, 2, 2};
  int[] PentatonicMajor = {2, 2, 3, 2, 3};
  ```
- **开局生成可用音符表**：游戏启动或昼夜时段切换时选定根音（如示例 E 大调：`E F# G# A B C# D# E`），将音阶步长数组与音高查找表交叉索引，产出当前合法音符数组。
- **旋律遍历状态机**：从根音出发，每次上下移动不超过几级音阶步长，且带**动量（momentum）**（上行中倾向继续上行一段再折返下行，反之亦然）；正反对比为：① 顺序爬音阶（像练钢琴）② 纯随机乱跳（破坏张力逻辑）。
- **张力解决规则示例**：在大调音阶中弹奏第 4 音或第 7 音后，优先接回根音以释放张力。

#### （4）和弦构造与声部转位（PDF p.200 / 书 p.181）
- **三度叠置构造**：任选音阶中一音作和弦根音，在音阶内往上隔一音取第 3 音、再隔一音取第 5 音（1-3-5、2-4-6、3-5-7 等）。在大调中，1-3-5 得大三和弦（振奋），2-4-6 得小三和弦（忧郁）。
- **转位（Inversions）**：以 C 大三和弦原位 `C3-E3-G3` 为例，重排为 `E2-G2-C3`（第一转位）或 `G2-C3-E3`（第二转位），在音名集合不变的前提下获得微妙色彩变化。

#### （5）面向交互游戏的四掷乐段、动机与双石声部案例（PDF p.200–202 / 书 p.181–183）
- **非连续演奏的乐段映射**：1 次掷石 = 1 小节（bar），4 次掷石 = 1 乐段（section）：
  1. **第 1 掷**：生成并记录音序作为本乐段**动机（motif）**；沉水时弹第 2、5 或 7 音（留悬念）。
  2. **第 2 掷**：生成新音序并在其中随机穿插第 1 掷动机的音符；沉水弹 2/5/7 音。
  3. **第 3 掷**：完全抛弃动机，生成全新对比音序；沉水弹 2/5/7 音。
  4. **第 4 掷**：重复动机，但把部分单音升级为以该音为根音的和弦；沉水落在**根音**，释放全段张力完成收束。
- **即兴华彩（Flourishes）**：常在某掷第一次弹跳时随机插入快速**琶音（arpeggio）**与慢节奏形成反差，并在局部以和弦替代单音。
- **双石并发与主/伴奏分工**：玩家可同时抛出两颗石子，待其中一颗沉水后再掷。按昼夜时段各配一套乐器：
  - **第 1 石 → 主奏乐器**（钢琴或有力度的合成器 lead）：严格执行上述 4 掷动机/张力结构。
  - **第 2 石 → 伴奏乐器**（大混响、慢释放的梦幻音色）：与主奏同调，偶尔模糊提及动机或弹短琶音，其余交给 RNG 自由游走。
- **延伸实践书单**（PDF p.202 / 书 p.183）：David Reed《*Improvise for Real*》（需配合乐器实操）、Dennis DeSantis《*Making Music*》（面向具体创作问题的解法集）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **「少量优质基础原语 + 数据表查表调制」的反硬编码架构思路**：
   - 本章不靠写死每首曲子或重型合成器，而是用 `C3 采样 + 半音比表 + 音阶步长数组` 生成丰富组合。这与《无限原野》**不准硬编码红线**和 `world/ontology/dimensions/*.json`、`world/rules/` 的数据驱动设计完全一致——复杂表现应来自数据表与通用规则层（`server-plugin/rules/`）的组合，而非针对个别情境写死特例分支。
2. **异步交互量化到统一离散时钟 + 资源池限流（对应当前 754 人模拟性能痛点）**：
   - 作者用内部节拍器把不可控的物理弹跳收束进离散 tick 队列 `ProcessAudioSources` 并受限于音频源池，且明确反对易漂移的 `WaitForSeconds()`。对照《无限原野》当前 `feat/s2-n1` 推进 754 人曾耗 10.5s/天、未接通 `sim-tiers.mjs` 的痛点，在 `server-plugin/kernel/scheduler.mjs` 与 `server-plugin/rules/sim/sim-tiers.mjs` 联动修复中，可以借鉴"离散时间步进 + 分层队列批处理 + 固定资源预算"的思路，同时守死 `server-plugin/kernel/det-math.mjs` 与 `saveDigest` 逐字节一致的确定性底线。
3. **「五声音阶虽不出错但无张力」对世界演化可玩性的镜鉴**：
   - 一个没有任何稀缺、冲突与起伏的系统（比如全员只待机或一切按理想均值平稳运行），就像五声大调一样不会"报错"却毫无戏剧张力；反过来，《无限原野》目前 754 人第 6 天全城渴死（60+ 种食饮缺 `material`）则是缺乏"释放/解决"出口的失控。真正耐玩的规则引擎，需要让 `body/`（饥渴消耗）、`economy/`（`price.mjs`/`ledger.mjs` 供需与双分录）、`rules/act/`（玩家与 NPC 劳动/交易）形成"短缺产生张力 → 行动/市场调节释放张力"的闭环。
4. **「先做出够用的可玩切片，人工资产与算法协作，到点结项」的克制工程观**：
   - 作者反复强调在工期和预算内补齐最缺的那一环（"just the tip of the iceberg ... enough to fill what was missing, while working within our time and budget"），绝不先造大而全的音乐理论全集。这直击《无限原野》"35 卷 5.4 万行设计 + 64 个规则模块，却一度只有 2 个动作可用"的横向膨胀病根——优先修通当前白石镇+5 村的可玩闭环，而非继续横铺新框架。

#### 可复用
1. **带方向动量的受限状态机（State Machine with Momentum）算法模式**：
   - 无需涉及音频，该算法可直接以通用规则原语形式复用于 `server-plugin/rules/time_env/weather.mjs`（如气温、云量、风力、降水趋势在合法区间内带惯性缓变，既不像纯随机那样剧烈闪烁，也不像固定周期表那样机械）以及 `server-plugin/rules/gen/` 下的连续属性微调，且只需基于 `det-math.mjs` 的确定性随机数即可完全重放。
2. **未来若做客户端氛围音时的纯前端轻量方案（需「产品拍板」）**：
   - 若后续产品决定给 `client/`（当前仅 473 行极简 Web 前端）增加极轻量的修仙氛围配乐，本章的 Web Audio API 等价物可直接复用：用少量乐器单音采样 + 调式步长 JSON 配置表，只读监听 `server-plugin/rules/time_env/calendar.mjs`（时辰）、`season.mjs`（季节）、`weather.mjs`（天气）与 `place/zone.mjs`（场景区域）切换主/伴奏音色与调式；该模块必须严格留在 `client/` 作为纯表现层，绝不向 `server-plugin/` 回写任何状态。

#### 不适用/需警惕及理由
1. **切忌在核心文字 RPG 切片未打通前引入音频引擎（需「产品拍板」）**：
   - 《无限原野》当前最紧迫的问题是让 `world/actions/core.json` 长出真正可玩的通用动作、补齐食饮 `material` 解决第 6 天全城渴死、把 0 调用的孤岛规则模块接通或删减。在 473 行的极简 Web 前端上提前做程序化音乐只会制造新的横向膨胀；是否以及何时增加音频表现层，必须留待可玩切片稳定后由「产品拍板」。
2. **Unity `InvokeRepeating` 与实时 wall-clock 定时器不适用于规则引擎内核**：
   - 《无限原野》要求确定性重放（`saveDigest` 逐字节一致），`server-plugin/kernel/scheduler.mjs` 只能由逻辑时间步（逻辑 tick）驱动，绝不能引入真实时间定时器或客户端异步回调参与任何游戏状态结算。
3. **严防把本章的风格特例（如"每 4 掷、第 1 跳琶音"）当成硬编码范式照搬**：
   - 小体量实验游戏可以把具体规则写死在脚本里，但在《无限原野》中违反亮圳永久红线（不准为单一情境写特例分支）；任何状态切换、氛围/节律映射都必须落到数据表或通用原语层。
4. **西方大小调三和弦体系不宜直接生搬到中西合璧修仙世界**：
   - 东方修仙意境往往依赖五声/七声民族调式、散板留白与器乐韵味，而非强节拍网格与西方大小三和弦功能进行；若未来真落地配乐，需重新设计契合题材的调式与留白数据表。
5. **不因借鉴本章任何思想而新增门禁或静态扫描规则**：
   - 严格遵守亮圳 2026-11-29 硬规矩（只许删和修，不新增门禁或审查层，不干预正在跑的 `SLIM-1B`）。

---

## Part III: Procedural Narrative（导言页，PDF p.204 / 书 p.185）

> 注：本部分仅含第三部分导言 1 页（PDF p.204 / 书 p.185），其前后 PDF p.203（书 p.184）与 PDF p.205（书 p.186）均为印刷空白页。

### 1. 本章具体在讲什么

这是全书第三部分《程序化叙事（Procedural Narrative）》的总领导言页（全页共两段），起到承上启下、定调立界的作用：
- **第一段（范围与历史图景）**：指出设计师通常最先想到用程序化方法生成关卡、美术或音频资产，但玩家体验到的**故事本身**同样可以程序化生成。回顾 30 多年来互动小说（interactive fiction）与 Roguelike 游戏用极简组件构建叙事的传统，并列举程序化叙事的几大维度：监测游玩过程以调控节奏与张力的 **AI 导演（AI directors）**、可生成的阅读文本与听觉台词、性格与历史同世界设定相互咬合的 NPC——"作家工具箱里的一切都可为我们所用"。
- **第二段（风险警示、工程策略与终极愿景）**：立刻泼下清醒冷水——叙事生成比书中其他任何技术都更需谨慎，极易质量远逊人类作家且跨学科榨干团队资源。因此提出两条核心工程护栏（严控项目范围、将脚本化与生成式元素良性混合），最后描绘终极目标：通过对游戏系统间交互的深刻理解，催生令玩家惊喜的新颖局势，让玩家在生成式世界中担任**共同创作者（joint creative role）**。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **故事本身也是可生成的对象，且极简组件即可起步** `[PDF p.204 / 书 p.185]`：
   - 原话：*"even the story experienced by the player can itself be generated using similar methods. For more than 30 years, interactive fiction and roguelike games have relied on a variety of techniques to build narratives, sometimes using nothing but the most elementary components."*
   - 要点：程序化叙事不必一上来就追求庞大繁复的生成系统，30 年的互动小说与 Roguelike 历史证明，最基础的组件组合就能撑起动人叙事。
2. **NPC 的性格与历史应与世界设定的其他要素相互咬合** `[PDF p.204 / 书 p.185]`：
   - 原话：*"Nonplayer characters can be created with personalities and histories that interlock with the other elements of the setting."*
   - 要点：NPC 不是孤立的标签卡片，其性格、履历必须与地理、势力、经济、关系等世界设定形成结构性耦合。
3. **高危警示：叙事生成极易沦为"低质高耗"的跨学科黑洞** `[PDF p.204 / 书 p.185]`：
   - 原话：*"Perhaps even more so than other methods in this book, techniques of narrative generation must be applied with care, because the results can easily fall well short of what can be produced by a human author, while draining a team's resources across disciplines."*
   - 要点：相比地形、音效或道具生成，叙事生成对质量下限极其敏感；一旦失控，既远不如人工写作，又会同时吞噬策划、程序、文本、测试多方资源。
4. **两条工程底线：严控范围 + 脚本与生成良性混合** `[PDF p.204 / 书 p.185]`：
   - 原话：*"Be cautious with the scope of your project, and remember that scripted and generated elements can be favorably mixed."*
   - 要点：切忌盲目摊大饼，也不必执着于"100% 纯生成"；将人工编排锚点与程序化生成结合往往效果最佳。
5. **涌现故事的根源在于理解系统交互，终极形态是玩家共创** `[PDF p.204 / 书 p.185]`：
   - 原话：*"If you choose your goals well and understand the interactions of your game's systems, you can create entirely novel situations that will surprise and delight players ... We can dream of a generated world in which the player has a joint creative role, taking an active part in writing the story that is being woven before them."*
   - 要点：真正打动人的程序化故事，不是靠文本模板堆砌出来的，而是由清晰的规则目标与多系统交互自然涌现出新局势，并把玩家纳入故事的共同编织者。

---

### 3. 书里给的具体做法、步骤与案例

本页为 Part III 总导言，尚未展开单章代码或分步教程，但明确勾勒了后续章节（第 18 章起）涵盖的四类典型实践路径与历史流派案例：
1. **互动小说与 Roguelike 极简组件路线**：依托 30 余年积累，仅靠极基础的规则/状态组件组合即可构建可体验的叙事流。
2. **AI 导演（AI directors）动态调频**：实时检测玩家当前游玩过程的特征（如压力、进度、遭遇），动态调节节奏（pacing）与张力（tension）。
3. **文本与台词生成**：直接生成玩家读到的文字与听到的语音/对白内容。
4. **互锁式 NPC 生成**：生成性格与过往历史，并使之与世界设定的其他要素（地点、派系、物件、历史事件）彼此咬合。
5. **混合编排策略（正反思路对比）**：正面做法是限定清晰范围、把人工脚本与算法生成混合使用、吃透系统间交互；反面教训是失控扩张范围、盲目追求全自动叙事生成，结果产出远逊人类作家且拖垮跨学科团队。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **对《无限原野》当前"范围失控 + 跨学科耗干"痛点的精准诊断**：
   - 导言警告"叙事生成最容易跨学科耗尽资源（draining a team's resources across disciplines）"并叮嘱"Be cautious with the scope of your project"。反观《无限原野》：`docs/统一底层设计/` 写了 35 卷 5.4 万行，`tools/accept/` 曾涨至 5.9 万行，近 200 笔提交有 67% 未碰游戏本体代码或世界数据，而 `world/actions/core.json` 一度只有 `act_choose_origin` 与 `act_wait` 两个动作。必须回归导言第一段提到的 Roguelike 传统——**先用最基础的组件（elementary components）把白石镇+5 村 754 人的真实可玩切片跑活**，再谈全规模叙事复杂度。
2. **「规则系统交互涌现新局势 + 玩家共创」与产品北极星完全共振**：
   - 《无限原野》北极星定位为"世界上最自由的文字 RPG"，且"规则引擎是唯一真相，LLM 只是可选的理解层与叙述层"。这正是导言所倡导的最高境界：故事不是由写死的分支剧情或幻觉式 LLM 强行编造，而是由 `server-plugin/rules/` 中身体生死（`body/`）、双分录经济（`economy/ledger.mjs`）、社会持产（`social/holdings.mjs`）、气候节令（`time_env/`）等系统真实交互涌现局势，玩家每一步行动都直接参与改写眼前正在发生的世界史（joint creative role）。
3. **「人工设定与算法生成良性混合」指导 `world/` 与 `rules/gen/` 的分工**：
   - 无需追求连世界观、风物都由算法凭空捏造；`world/geo/`、`world/lore/`、`world/people/`、`world/rules/` 中精心设计的中西合璧修仙世界基底是"人工锚点"，`server-plugin/rules/gen/`（`materialize.mjs`/`residents.mjs`/`worldgen-writeback.mjs`）和日常模拟演化则是"程序化扩展"，二者结合既保风味又保自由度。

#### 可复用
1. **「NPC 性格与历史和世界设定互锁（interlock）」作为当前修断链的验收准绳**：
   - 在修复现有 64 个规则模块间的断链与 0 调用孤岛时，可直接以此标准检查：不要继续孤立地往 `server-plugin/rules/` 塞新文件，而是把已有 `gen/residents.mjs`、`body/work.mjs`、`social/holdings.mjs`、`economy/endow.mjs` 与 `world/` 里的食饮 `material` 真正咬合起来——让居民的出身、技能、产粮/购水、持产与生计彼此闭环，彻底解决第 6 天全城渴死问题，并让玩家的行动能真实触动这条互锁链条。

#### 不适用/需警惕及理由
1. **警惕直接照搬"AI 导演（AI director）"越权改写世界状态（需「产品拍板」）**：
   - 导言提及通过 AI 导演监测玩家体验并主动干预节奏与张力。这与《无限原野》**产品北极星第 3、4 条（规则引擎是唯一真相、不开 AI 也能完整游玩、钱物守恒双分录、因果可追溯）**存在根本张力。如果引入一个"为制造戏剧冲突而暗中刷事件、改价格、强行死人"的 AI 导演，会直接破坏世界真实性与账本守恒。即便未来需要改善信息呈现节奏，也只能做成**只读的镜头/筛选器**（从引擎已结算的真实事件中挑选值得呈现给玩家的传闻或日志），严禁越过引擎写状态；是否需要此类只读叙事聚焦层，须由「产品拍板」。
2. **绝不可为了防范"叙事低质"而新增静态检查器或门禁脚本**：
   - 面对导言警示的叙事质量风险，在《无限原野》中极易惯性滑向"再给 `tools/accept/` 加一批叙事/文风扫描规则"。这直接触犯亮圳 2026-11-29 硬规矩（**只许删和修，不新增门禁或审查层**，不干预正在跑的 `SLIM-1B` 瘦身清理）。判断系统交互与叙事是否真的有趣，唯一标准应是**真实游玩验收**（通过 `tools/host/serve.mjs` + `client/` 实际游玩，辅以精简的真实玩法 E2E 如 `tests/e2e/vertical-slice-smoke.test.mjs`），而非继续给治理层添砖加瓦。
3. **严防把"脚本与生成混合"误解为"给特定剧情/意图写硬编码特例分支"**：
   - 导言倡导的混合是指"人工撰写的世界数据/事件模板/设定锚点（位于 `world/` 数据层）与通用规则引擎协作"，绝不等于在 `server-plugin/rules/` 代码中针对某件特定物品、某条特定剧情或某个玩家意图写死特例分支（严守亮圳不准硬编码红线）。

---

<!-- unit:u12 pages:206-227 -->

# 《Procedural Generation in Game Design》逐页精读：u12（Ch.18–19，PDF pp. 206–227）

> **版本与页码说明**：CRC Press 2017 第 1 版完整版。本单元涵盖 **Chapter 18（PDF pp. 206–217 / 书 pp. 187–197，PDF p. 217 为章间空白页）** 与 **Chapter 19（PDF pp. 218–227 / 书 pp. 199–207，PDF p. 227 为章间空白页）**。原文整体完整清晰，仅存在两处细微排印与图文说明项：Ch.18 原文在 `[PDF p. 213 / 书 p. 194]` 两处将 `SRRs` 误印为 `SSRs`；Ch.19 `[PDF p. 219 / 书 p. 200]` 的 Figure 19.1 在纯文本抽取中仅保留图注，不含游戏内原图画面文字。

---

## Chapter 18: Story and Plot Generation（故事与情节生成）
**作者**：Ben Kybartas（Independent）｜**页码范围**：`[PDF pp. 206–217 / 书 pp. 187–197]`（`PDF p. 217` 为空白页）

### 1. 本章具体在讲什么

本章聚焦于电子游戏中**连续发生的、类似 RPG 支线任务或电视剧单集式的故事/情节生成（sequential stories that occur successively within a game world）**，并给出了一套将**社交网络图（游戏世界模型）**与**图重写文法（故事模型）**耦合在一起的完整设计方法。

全章按递进结构展开为 8 个部分：
1. **引言（无小标题，`[PDF pp. 206–207 / 书 pp. 187–188]`）**：指出游戏叙事形态极其多元（旁白、环境叙事、过场、对话、任务、机制内嵌、维基、AI、模拟涌现等），因此任何程序化故事生成都必须先明确两个前提假设——“故事对本游戏意味着什么”以及“如何表示故事”。作者对比了两种典型路径：一类以情绪与戏剧张力建模（*Façade*、*Left 4 Dead*），另一类以复杂世界构建与模拟涌现因果链（*Dwarf Fortress*、*Crusader Kings 2*）。本章选择第三条聚焦路径：用角色属性和人际关系驱动自定义故事文法，生成连续故事，并让故事反过来改变世界中的角色与关系。
2. **Grammars and Story Grammars（文法与故事文法，`[PDF pp. 207–209 / 书 pp. 188–190]`）**：从最基础的字符重写文法（`A/B/C` 符号与重写规则）讲起，说明终止性与无限递归的差别；继而将符号替换为故事事件/结构，提及早期寻找“万能故事文法”的企图及普罗普（Vladimir Propp）童话形态学的实际应用，并用 RPG 支线任务演示了两层（抽象结构→具体行动）故事文法；最后点破**独立故事文法的致命短板**——脱离游戏世界、无法把角色冲突真正纳入叙事，从而引出“同时操作故事文法与社交游戏世界”的双重图文法方案。
3. **Game World（游戏世界模型，`[PDF pp. 209–211 / 书 pp. 190–192]`）**：基于“故事源自角色关系尤其是角色冲突”的核心假设，把游戏世界显式建模为**有向社交网络图**（角色=带唯一 ID 与统一键集属性的节点；关系=带键值对的单向边），强调游戏世界必须是**动态变化的**，并建立贯穿全章的西部片四人示例（`PLAYER`、`Ennio`、`Miller`、`Clint`，Figure 18.1）。
4. **Story Model（故事模型，`[PDF pp. 210–211 / 书 pp. 191–192]`）**：放弃传统故事文法的线性字符串模型，改用互动小说/超文本常见的**有向图模型**（节点=离散故事片段，边=玩家可选分支；玩家实际体验的故事=从起始节点到终结节点的路径），使系统正式成为**图文法（graph grammar）**。
5. **Rule Design（规则设计，`[PDF pp. 211–213 / 书 pp. 192–194]`）**：把规则分为两类——生成故事骨架的**初始重写规则（IRRs）**与扩展/复杂化骨架的**次级重写规则（SRRs）**；给出西部片“欠债打牌还钱”的 IRR 示例（Figure 18.2），并从算法复杂度（大图任意模式匹配是 NP-hard）与匹配概率两方面论证为何 IRR 的世界模式必须尽量简单。
6. **Secondary Rewrite Rules（次级重写规则，`[PDF pp. 213–214 / 书 pp. 194–195]`）**：展示如何通过同时匹配“故事事件模式 + 游戏世界关系模式”的 SRR，把简单骨架逐步扩展成“合谋出老千→识破→持枪对峙→决斗或投降”的复杂分支故事（Figure 18.3），强调 SRR 的跨故事复用价值、数量应多于 IRR，以及必须设置重写次数上限以防无限循环。
7. **Game World Simulation（游戏世界模拟，`[PDF pp. 214–215 / 书 pp. 195–196]`）**：为让故事真正反作用于动态世界，在故事事件上引入**前置条件（preconditions）**与**后置条件（postconditions）**，例如赌局输赢分叉与出千后信任度下降，并提出在生成后做一轮前置/后置条件一致性校验的工程做法。
8. **Metric-Guided Generation & Conclusions（指标引导生成与结语，`[PDF pp. 215–216 / 书 pp. 196–197]`）**：把随机选择合法 SRR 升级为按叙事指标加权优先选择（如增加玩家分支、提高枪战频率、避免角色全员互杀，尤其是**优先选择由玩家在先前故事中留下的后置状态所触发的规则**以建立跨故事因果感）；结语呼吁创作者把重心从“写死固定剧情/靠音频日志和日记讲故事”转向“设计引导玩家生成故事的结构与规则”。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **生成故事前必须先定义“故事是什么”与“如何表示”** `[PDF p. 206 / 书 p. 187]`：
   - 原话：*"Any approach to procedural story generation will need to make assumptions about both what a story actually means to the game and how it will be represented."*
   - 阐释：不同表示决定不同生成机制——*Façade* 与 *Left 4 Dead* 用情绪/戏剧张力曲线表示故事，而 *Dwarf Fortress* 与 *Crusader Kings 2* 用世界模拟与因果事件序列表示故事 `[PDF pp. 206–207 / 书 pp. 187–188]`。
2. **故事文法的优劣权衡** `[PDF p. 207 / 书 p. 188]`：
   - 优点：相对容易编写、理解与实现（*"relatively simple to author, understand, and implement"*）；视觉上直观 `[PDF p. 209 / 书 p. 190]`。
   - 缺点：生成结果往往高度结构化，最坏情况下会让玩家感到重复（*"tend to be highly structured and, at worst, could be perceived as repetitive"*）。
3. **不存在“万能故事文法”，文法只适合结构化叙事类型** `[PDF p. 208 / 书 p. 189]`：
   - 原话：*"Such a magical (likely fictional) grammar has yet to be found; however, grammars have still found use for modeling structured types of stories, such as children's fairy tales (see Vladimir Propp's 'Morphology of the Folktale' for such an example)."*
   - 阐释：不要妄想用单一文法概括人类所有故事，而应将其用于 RPG 支线、童话等本身具备稳定结构的题材。
4. **重写规则的终止性与无限展开风险** `[PDF p. 208 / 书 p. 189]` & `[PDF p. 214 / 书 p. 195]`：
   - 当规则集合存在回路（如加入 `C → A`）时，文法会无限展开；因此在工程上即使设计者十分谨慎，也**必须给规则应用次数设上限**（*"even if the designer is very cautious, it is still good practice to cap the generation process after a certain number of rule applications"*）。
5. **纯自洽故事文法的根本缺陷：与游戏世界脱节** `[PDF p. 209 / 书 p. 190]`：
   - 原话：*"by keeping the grammar entirely dependent on itself, we avoid any meaningful connection with the game world... without tying the grammar more directly to the characters of the world, we can't hope to have stories that meaningfully involve the game world in the generated story."*
   - 原则：每条规则必须同时包含**社交模式（social pattern）**与**故事模式（story pattern）**，并同时改变故事与社交世界。
6. **核心叙事假设：好故事只能从有趣的角色与关系冲突中生长出来** `[PDF pp. 209–210 / 书 pp. 190–191]`：
   - 原话：*"interesting stories can only meaningfully occur as the result of an interesting set of characters and relations."*
   - 阐释：故事的核心是逐个解决角色间的冲突（通常由一个主冲突驱动全局），因此必须先显式建模角色及其关系。
7. **人际关系必须建模为单向（非对称）边，且世界必须动态演化** `[PDF p. 210 / 书 p. 191]`：
   - 单向边理由：A 对 B 的信任/好感未必等于 B 对 A 的态度。
   - 动态世界理由：缺乏动态变化正是玩家对许多分支选择类或重剧情游戏的主要抱怨（*"It is also a lack of dynamism that many players note (and lament) in a lot of branching choice-based narratives or story-rich video games."*）。
8. **“每一步都是完整故事”的渐进式生成原则** `[PDF p. 211 / 书 p. 192]`：
   - 原话：*"we always ensure that at every step of the generation we have a complete story; that is, even if we only apply one rule, we still have a story."*
   - 阐释：先用 1 条 IRR 得到完整但简短的故事骨架，再用若干条 SRR 逐步复杂化，保证随时可停、绝无半成品。
9. **IRR 世界模式必须尽量简单（通常仅限 2 个角色）的两大铁律** `[PDF pp. 212–213 / 书 pp. 193–194]`：
   - 性能铁律：在大图中搜索任意复杂子图模式是 **NP-hard** 问题且实现困难，而二元角色搜索既简单又快。
   - 概率铁律：涉及过多角色与条件的复杂模式在动态世界中出现的概率极低，容易触发失败。
   - *(文本勘误注：`[PDF p. 213 / 书 p. 194]` 段尾及次节开头两处将 `SRRs` 误印为 `SSRs`，按上下文定义实为 Secondary Rewrite Rules，即 `SRRs`。)*
10. **SRR 数量应始终多于 IRR，且高度可跨故事复用** `[PDF pp. 213–214 / 书 pp. 194–195]`：
    - 原话：*"Ideally, there should always be more SRRs than IRRs, with many different possibilities for all potential story events."*
    - 阐释：IRR 负责拉起通用骨架，SRR 负责把同一类通用事件（如“打牌”“抓到违法行为”）在不同故事里演化出千变万化的变体。
11. **前后置条件引入与生成后校验原则** `[PDF pp. 214–215 / 书 pp. 195–196]`：
    - 为事件补充前置条件（preconditions）与后置条件（postconditions）才能让故事真实改变世界；但也增加设计复杂度，因此**应在故事生成后跑一轮校验，确认考虑前序事件后置条件后，每个事件的前置条件均被满足**。
12. **指标引导生成（Metric-Guided Generation）与防“全员互杀”警告** `[PDF pp. 215–216 / 书 pp. 196–197]`：
    - 既然已算出全部合法 SRR，就不必盲目随机抽取，而应按设计目标打分择优（更多分支、更多枪战、延长角色存活等）。
    - 警告原话：*"It is morbidly easy to end in Shakespeare-like scenarios where all characters have murdered each other."*（不加节制时，极其容易演变成莎士比亚悲剧式的全员互相谋杀。）
13. **跨故事因果优先原则：让玩家的既往后果驱动下一段故事** `[PDF pp. 215–216 / 书 pp. 196–197]`：
    - 追踪玩家亲历/影响过的故事所产生的后置条件，优先触发“因其变化而被满足”的新规则——即使故事类型相似，其语境也始终随玩家行动动态变化，让玩家真切感到互动有效（*"helps the player to feel that their interactions are valid"*）。
14. **作者角色转型：从讲固定故事转向设计造故事的规则** `[PDF p. 216 / 书 p. 197]`：
    - 原话：*"designing stories becomes an exploration into how stories may be formed, opening that up to the player, as opposed to simply telling them a good story through audio logs and journals."*

---

### 3. 书里给的具体做法、步骤与案例

#### A. 基础字符串文法与分层支线任务文法示例 `[PDF pp. 207–209 / 书 pp. 188–190]`
- **极简字符文法**：符号 `A, B, C`，规则 `1. A→C`、`2. A→B`、`3. B→CC`（必终止，从 `A` 可得 `C / B / CC`）；若加入 `4. C→A`，则 `CC` 可无限展开为 `AC / CA / AA / AB / ACC / ACA ...`。
- **两层 RPG 支线任务文法**：
  - 第一层（抽象结构）：符号 `[Journey]`、`[Encounter]`、`[Discovery]`；规则：`[Journey]→[Journey][Encounter]`、`[Encounter]→[Encounter][Encounter]`、`[Encounter]→[Discovery][Journey]`。可产出 `[Journey][Encounter][Discovery][Journey][Encounter]` 等骨架。
  - 第二层（具体事件）：`[Journey]→[Go to town] | [Go to the forest]`、`[Encounter]→[Fight a goblin] | [Fight a dragon]`、`[Discovery]→[Find gold] | [Find weapon]`。展开得 `[Go to town][Fight a goblin][Find gold][Go to the forest][Fight a dragon]`。还可以继续叠第三层细化具体巨龙/武器种类。

#### B. 社交游戏世界 + 有向图故事模型（西部片完整案例） `[PDF pp. 210–216 / 书 pp. 191–197]`
1. **建立社交网络图（Figure 18.1，`[PDF p. 211 / 书 p. 192]`）**：
   - 每个角色含唯一 ID 与 4 个统一键属性（`Name`、`Bullets`、`Money`、`Gambling skills`）：
     - `000` **PLAYER**：Bullets 6，Money 10，Gambling skills 3
     - `001` **Ennio**：Bullets 0，Money 50，Gambling skills 1
     - `002` **Miller**：Bullets 2，Money 15，Gambling skills 2
     - `003` **Clint**：Bullets 2，Money 1，Gambling skills 5
   - 有向关系边含 3 个键（`Owes`、`Trust`、`Affection`），图中示例展示：
     - `Clint (003) → Ennio (001)`：Owes 10，Trust 2，Affection 0
     - `Miller (002) → Clint (003)`：Owes 3，Trust 5，Affection 2
     - `Miller (002) → PLAYER (000)`：Owes 0，Trust 3，Affection 5
2. **用有向图表示故事，并区分起止节点**：
   - 节点 = 离散故事事件；有向边 = 玩家可选分支；虚线圆 = 故事起点，实线圆 = 故事终点（Figure 18.2）。
3. **步骤 1：匹配并应用 1 条 IRR 生成骨架（Figure 18.2，`[PDF p. 212 / 书 p. 193]`）**：
   - **世界模式（LHS）**：角色 `X`（`Money < 5`）对角色 `Y` 满足 `Owes > 5`。
   - **故事结果（RHS）**：`(起点) X challenges PLAYER to poker` → `(终点) X takes winnings to Y`。
   - **示例匹配**：`Clint`（Money=1）欠 `Ennio` 10 元，自动绑定 `X=Clint, Y=Ennio`。
4. **步骤 2：循环查找合法 SRR 并重写扩展（Figure 18.3，`[PDF pp. 213–214 / 书 pp. 194–195]`）**：
   - **出老千 SRR**：世界模式为 `Y` 对 `X` 满足 `Trust > 2`，故事模式为 `X playing poker with B`；重写为 `X cheats at poker with Y` → `X wins all money from B`。
   - **示例匹配**：`Miller` 对 `Clint` 的 Trust 为 5，故 `Miller` 帮 `Clint` 在牌局中作弊赢光玩家钱，再由 `Clint` 拿去还 `Ennio`。
   - **连锁可复用 SRR**：
     - 识破作弊（两条独立 SRR，适用于任何作弊赌局）：(a) 若 `Y` 对玩家 `Affection` 足够高（如 Miller 对 PLAYER 的 Affection=5），则暗中泄密；(b) 若玩家自身 `Gambling skills` 足够高，则自行看穿。
     - 持枪对峙 SRR：玩家抓到有人违法且子弹数足够 → 可持枪质问 → 根据对方子弹数分叉为“决斗”或“投降”。
   - **跨故事复用**：同一批“抓违法→持枪对峙→决斗/投降”SRR 不仅用于赌局，也可无缝复用于“沙漠劫掠马车”或“神枪手比赛作弊”。
   - **执行控制**：每轮找出所有合法 SRR → 随机选（或按指标优先选）1 条应用 → 重复固定次数后停止（防无限循环）。
5. **步骤 3：加装前后置条件与一致性校验 `[PDF pp. 214–215 / 书 pp. 195–196]`**：
   - 例如只有当 `X` 在扑克小游戏中确实赢了钱，才触发 `X takes winnings to Y`；否则分支进入 `X leaves defeated`。出老千事件执行后降低受害者对作弊者的 `Trust`。
   - 生成完成后遍历整张故事图，结合沿途事件后置条件，断言所有后续事件的前置条件均成立。
6. **步骤 4：指标引导择优与跨故事因果衔接 `[PDF pp. 215–216 / 书 pp. 196–197]`**：
   - 在全部合法 SRR 中按偏好加权：偏好玩家选择→优先增分支的规则；偏好枪战→优先含枪战的规则；保活角色→避开致死规则。
   - 记录先前故事中由玩家导致的后置状态变更（例如玩家上次决斗打光了所有子弹），下一轮优先选择依赖该变更的规则（例如玩家遭遇劫道且无弹可防），把前后两段独立故事焊成强因果链。

#### C. 正反对比案例
- **对比范式**：情绪/张力导演派（*Façade*、*Left 4 Dead*）vs. 世界模拟涌现派（*Dwarf Fortress*、*Crusader Kings 2*）vs. 本章社交图+故事图耦合文法派 `[PDF pp. 206–207 / 书 pp. 187–188]`。
- **反例警示**：纯自我循环的独立故事文法（脱离世界角色）`[PDF p. 209 / 书 p. 190]`；多角色复杂 IRR 模式（NP-hard 且难以匹配）`[PDF pp. 212–213 / 书 pp. 193–194]`；无上限连续应用 SRR（无限循环崩溃）`[PDF p. 214 / 书 p. 195]`；不对致死规则控权（演变成全员互杀的莎士比亚惨剧）`[PDF p. 215 / 书 p. 196]`。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **“简单二元关系触发 + 高度可复用通用扩展规则（SRRs > IRRs）”直接契合不准硬编码红线**：Kybartas 指出不能为单个故事写特例，而应让通用规则（如作弊、对峙、追债）跨赌局/劫道/比武复用，且入口只查 2 角色关系以避免 NP-hard 性能崩溃。对《无限原野》而言，与其在 `world/actions/` 里为具体桥段硬编码单一动作，不如先打通少量通用的世界互动原语（交易、借贷、冲突、质询、移动等），让规则层自然组合出多情境演变，同时保住白石镇 754 人乃至未来百万级人口的性能底线。
2. **用“前后置条件 + 玩家因果优先权重”在无 AI 模式下制造强因果体验**：《无限原野》坚持“规则引擎是唯一真相、因果有来源事件、不开 AI 也能完整游玩”。借鉴 Kybartas 的“追踪玩家引发的后置变化，优先浮现受其影响的新遭遇”，可以在日程/事件调度（`server-plugin/kernel/scheduler.mjs`、`server-plugin/rules/sim/sim-tiers.mjs`）中让与玩家欠债、结仇、交易或救济过的 NPC 优先进入玩家视野，极大增强“我的行为真的改变了世界”的体感。
3. **“每步都是完整可玩态”的迭代思路**：本章强调哪怕只跑 1 条 IRR 也是完整故事，再靠 SRR 渐进叠厚。对照《无限原野》当前“35 卷设计、64 个规则模块，但 `world/actions/core.json` 曾只有 2 个动作”的横向失衡，更应先立起一个闭环可玩的最简切片，再逐层叠加规则深度，而非先把所有模块铺满却处处是 `E-ACT-WRITER-NOT-READY` 桩。

#### 可复用
1. **有向非对称关系边数据结构**：若在 `server-plugin/rules/social/`（与已有 `holdings.mjs`、`control.mjs`、`outfit.mjs` 并列或整合）及 `world/ontology/dimensions/` 中完善 NPC 关系模型，可直接复用“单向键值对边（A→B 独立于 B→A）+ 统一属性键 schema”，并严格限制运行时查询为局部邻居/二元关系查询，避免全图多节点子图匹配。
2. **数据驱动的条件匹配与确定性加权采样**：若未来在 `world/rules/` 中以纯数据表表达“世界前置条件 → 候选互动/遭遇 → 世界后置写回”，可直接复用 `server-plugin/kernel/rx.mjs` 做条件表达式求值、用 `server-plugin/kernel/det-math.mjs` 做确定性指标加权采样（保证 `saveDigest` 逐字节一致），并用 `server-plugin/kernel/transaction.mjs` 保证原子提交。
3. **生成/模拟内的前置条件自检与步数上限**：在任何可能链式触发的规则调度（如日程连锁、事件传播）中，直接采用“硬步数上限（cap）+ 执行前校验前置条件”，防止死循环或非法状态落盘。

#### 不适用/需警惕及理由
1. **不宜把《无限原野》做成“离散任务/单集剧情图生成器”**：本章面向的是类似 RPG 支线任务或电视剧分集的预生成分支图；而《无限原野》的北极星是开放自由演化沙盒，玩家可随时在任意时刻采取规则允许的任何行动，不存在预设好的起止剧情节点图。强行引入一套“剧情图生成器”，极易与 `server-plugin/rules/act/` 形成两套平行真相，制造新的 0 调用孤岛模块。**是否需要显式的“动态委托/事件骨架生成层”，还是纯由居民需求与模拟驱动，需「产品拍板」**。
2. **绝不可绕过双分录账本与身体/物品规则直接改属性**：文中示例直接写 `X wins all money from B` 或修改子弹数；在《无限原野》中，任何钱物转移与状态变更都必须经由 `server-plugin/rules/economy/ledger.mjs`（钱物守恒）、`body/` 与 `item/` 原语，绝不能在事件后置条件里直接硬写数值覆盖。
3. **警惕性能叠加与“全员互杀/全城渴死”式规则失控，且严禁新增门禁**：本项目 754 人推进一天曾耗 10.5s 且出现第 6 天全城渴死（60+ 种食饮缺 `material` 且未接 `sim-tiers.mjs`）。Kybartas 提醒不加约束极易演变成全员互杀；但修复这类问题必须落在修数据表、修核心规则平衡与接通 `sim-tiers.mjs`，并用真实游玩长程跑测验证——**严格遵守“只许删和修，不新增门禁或审查层”红线，绝不为此去写新的静态故事合规扫描器或门禁规则**。

---

## Chapter 19: Emergent Narratives and Story Volumes（涌现叙事与故事体量）
**作者**：Jason Grinblat（Freehold Games，《Caves of Qud》联合主创）｜**页码范围**：`[PDF pp. 218–227 / 书 pp. 199–207]`（`PDF p. 227` 为空白页）

### 1. 本章具体在讲什么

本章由 *Caves of Qud* 开发者 Jason Grinblat 撰写，回答了一个程序化叙事设计中最核心的质疑：**既然涌现叙事不受剧本控制，设计师是否就彻底失去了“作者声音（authorial voice）”与主题表达权？** 作者给出的答案是否定的，并系统阐述了**“故事体量（Story Volume）”**的设计方法论。

全章共分 5 个小节：
1. **Motivation（动机，`[PDF pp. 218–220 / 书 pp. 199–201]`）**：以 2015 年 4 月主播组合 *Stream Friends* 直播游玩 *Caves of Qud* 的一段传奇真实经历开篇——三名主播在第一个地牢 Red Rock 遭遇了程序生成的具名鬣狗首领 **Ugo（“calloused tot-eater”）**，从它的派系关系描述中脑补出软体动物与羚羊的水资源世仇，最终在绝境中悲壮地把珍贵的淡水（游戏中的货币）倒在自己头上以免落入 Ugo 之手，随后冲锋阵亡。作者借此剖析涌现叙事的两大独特力量——**私人可分享性（personal & shareable）**与**无剧本真实感（authentic）**，并引入 Ian Bogost 的**程序修辞（procedural rhetoric）**概念。
2. **The Voice in the Machine（机器中的作者声音，`[PDF pp. 220–222 / 书 pp. 201–203]`）**：回应“涌现叙事丧失主题、基调与作者声音”的担忧，提出程序化设计师不是写单条**故事线（storyline）**，而是通过**生成系统规则 + 手工精雕的原子素材（handcrafted atoms）**共同框定一个**故事体量（story volume）**——即围绕同一组主题与氛围的一族相邻涌现故事（Figure 19.2）。除 *Caves of Qud*（形态学与资源稀缺主题）外，还以 *Darkest Dungeon*（2016）的创伤与折磨机制为例，说明系统如何将所有玩家故事约束在“绝望与克服创伤”的体量内。
3. **Fiasco: A Case Study（《Fiasco》案例剖析，`[PDF pp. 222–224 / 书 pp. 203–205]`）**：深度拆解无主持人协作桌游 *Fiasco*（2009）如何用纯纸笔程序化系统精准复刻科恩兄弟（Coen brothers）“笨贼搞砸计划（caper-gone-wrong）”电影类型的故事体量。作者从两方面解剖其设计：一是**嵌入规则的强制约束**（骰池选表、强制相邻关系与欲求、中盘不可避免的意外转折 The Tilt）；二是**充满张力的手工原子表**（完整列举 *Tales from Suburbia* 剧本的 Work 与 Crime 关系表）。
4. **Unpacking Your Themes（拆解你的主题，`[PDF pp. 224–226 / 书 pp. 205–207]`）**：给出从创作者直觉通往故事体量系统的实操路径——先检视让你兴奋的直觉点子，剥离出其内核并上升为更宽广的主题，再推演同主题的不同面向并参数化为系统。作者以自身受 1978 年桌游 *Gamma World* 启发、逐步设计 *Caves of Qud* 的历程为例，展示了如何把“有原则的软体动物”拆解为“**拟人化→去拟人化**的形态学关系”，以及如何把“淡水当货币”从肉鸽口渴机制拆解为“资源依赖催生的社会动态”。
5. **Grist for the Narrative Mill（叙事磨坊的原料，`[PDF p. 226 / 书 p. 207]`）**：在系统之外，强调**微小内容细节**（人名、地名、物品描述、关卡布局、音效）对激活玩家叙事化的关键作用。以 Ugo 的名字和称号“calloused tot-eater”为例，指出名字在机制上看似冗余，但在叙事上把一个怪物锚定为了“人物（character）”，与它的派系关系叠加后，让 Ugo 远远超越了地牢里一个普通怪物。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **设计师不直接“讲”涌现故事，而是用系统搭舞台** `[PDF p. 220 / 书 p. 201]`：
   - 原话：*"We didn't tell these stories, but we set the stage for them with procedural systems."*
   - 阐释：*Caves of Qud* 团队从未写过 Ugo，也没写过软体动物与羚羊争水或绝境倒水的桥段，但程序化系统为这些故事提供了发生条件。
2. **涌现叙事的两大不可替代优势：私人可分享性与真实感** `[PDF p. 220 / 书 p. 201]`：
   - **私人与可分享（Personal & Shareable）**：正因为触发条件转瞬即逝、无人会复刻完全相同的体验，涌现故事反而最值得向他人分享（如 *Dwarf Fortress* 仅凭极简叙事框架就催生无数传颂故事）。
   - **真实感（Authentic）**：源于**系统的碰撞**而非作者脚本（*"resulting from the collision of systems rather than the script of an author"*），因而更接近现实生活、亲友逸闻与史书。
3. **程序修辞（Procedural Rhetoric）：涌现故事是系统论点的显现** `[PDF p. 220 / 书 p. 201]`：
   - 引用 Ian Bogost《*Persuasive Games: The Expressive Power of Videogames*》（MIT Press, p. ix）注脚原话：*"the art of persuasion through rule-based representations and interactions rather than the spoken word, writing, images, or moving pictures."*
   - 阐释：规则本身在提出关于世界如何运转的论点；涌现故事的力量正来自无脚本（scriptlessness）所赋予的说服力与真实性。
4. **作者声音的两种注入渠道：系统规则 + 手工原子** `[PDF p. 221 / 书 p. 202]`：
   - 原话：*"In procedural design, it's possible to insert elements like themes and mood into both the rules of generative systems and the handcrafted atoms that get procedurally combined."*
   - 阐释：不必二选一——规则规定什么碰撞会发生，手工原子（词条、关系、名称、物品）规定碰撞的质地与情绪。
5. **核心范式转换：从“故事线（Storyline）”到“故事体量（Story Volume）”** `[PDF pp. 221–222 / 书 pp. 202–203]`：
   - 出处注脚：Project Horseshoe Group Report, *"Generative Systems, Meaningful Cores"*, *"Story Volumes Rather than Storylines"* 节。
   - 原话：*"Whereas the author crafts a storyline that traverses narrative space, the procedural designer crafts a story volume that contains numerous adjacent stories exploring similar themes or invoking a similar mood. It's important to note that a story volume doesn't enclose an arbitrary lump of narrative space. Instead, it encloses a family of emergent stories, all of which are begotten by a set of carefully curated system parameters."*
   - 阐释：故事体量不是漫无边际的随机混沌，而是由**精心策展的系统参数**所围出的、主题与氛围高度凝聚的一族可能故事（Figure 19.2）。即便是胜利结局，也在该体量之内（如 *Darkest Dungeon* 的胜利建立在“克服创伤”而非“免于创伤”之上，`[PDF pp. 221–222 / 书 pp. 202–203]`）。
6. **约束即表达：规则强制制造冲突，原子表必须自带张力** `[PDF pp. 223–224 / 书 pp. 204–205]`：
   - 以 *Fiasco* 为证：不收入所有可能的人际关系，只精选自带火药味的关系条目，并用规则迫使玩家处于互相冲突的欲求与不可回避的中盘转折（The Tilt）之中。*Fiasco* 封底原话（注脚）：*"a game of powerful ambition and poor impulse control."*
7. **主题拆解原则：先审视直觉内核，再泛化为主题，最后参数化为系统** `[PDF pp. 224–225 / 书 pp. 205–206]`：
   - 很多创作者起初只有具象直觉（如“一只固执且有原则的软体动物”），必须经由批判性追问剥出真正打动人的内核（kernel），才能扩展出成体系的机制而非零散彩蛋。
8. **异质生物设计的“拟人化→去拟人化”方法** `[PDF p. 225 / 书 p. 206]`：
   - 原话：*"I go through a process of anthropomorphizing the mollusk, and then deanthropomorphizing it. All the while I'm implicitly examining how my own morphology informs my interactions."*
   - 阐释：先以人类视角设想互动，再结合该物种的生理形态差异做偏折推演，从而自然参数化异物种的社交行为。
9. **“叙事磨坊的原料（Grist for the Narrative Mill）”：机制冗余的细节往往是叙事必需品** `[PDF p. 226 / 书 p. 207]`：
   - 原话：*"For the purpose of communicating his mechanical distinctiveness, his name is superfluous. But a name is thematically resonant... Emergent narratives emerge more discernibly when their subjects are positioned as components of a narrative. Stories need characters, and Ugo's name positions him as a character."*
   - 阐释：名字、称号、外貌、地名、音效看似不影响数值计算，却把系统实体定位为“故事角色”，成为玩家主动把零散事件编织成故事的跳板，使敌人不再只是“地牢里的一个怪物”（*"more than a monster in a dungeon"*）。

---

### 3. 书里给的具体做法、步骤与案例

#### A. *Caves of Qud* “Ugo 之战”完整涌现链 `[PDF pp. 218–220, 226 / 书 pp. 199–201, 207]`
- **背景与来源**：2015 年 4 月 *Stream Friends*（Nick Scratch、Austin Walker、Cameron Kunzelman）合作直播（注脚附 YouTube 链接 `https://www.youtube.com/watch?v=4ewMeqsjtTI`）。
- **系统碰撞要素**：
  1. 具名派系首领生成 + 专属美术 + 名字 `Ugo` + 称号 `calloused tot-eater`（冷酷的吞婴者）`[Figure 19.1, PDF p. 219 / 书 p. 200；注：原文纯文本仅含图注，无游戏画面文字]`。
  2. 程序生成的跨派系好恶及**原因短语**：受鬣狗人（snapjaws）爱戴；因“质疑其信仰（*casting doubt on their beliefs*）”遭软体动物（mollusks）憎恨；因“与它们分享淡水（*sharing freshwater with them*）”受羚羊（antelopes）敬仰。
  3. 核心稀缺经济规则：**淡水既是生存饮水，也是游戏通用货币**。
  4. 玩家派系声望面板：主播查看后发现自己与羚羊声望极差，立刻自行补全逻辑——难怪与羚羊交好的 Ugo 追杀自己。
  5. 高自由度物品交互（把水壶里的水倒在自己头上）：陷入前后夹击绝境时，主播先喝一口水，随后当众把珍贵淡水倒光在自己头顶，绝不让 Ugo 拿去送给羚羊，悲壮战死。

#### B. *Darkest Dungeon*（2016）的系统约束案例 `[PDF pp. 221–222 / 书 pp. 202–203]`
- 冒险小队成员程序生成、在腐朽林地（Weald）的成败未定，但“创伤事件累积折磨（afflictions）”的核心机制把全部可能故事都锁在“地牢探险心理创伤与绝望氛围”的故事体量内。

#### C. *Fiasco*（2009）桌游程序化故事体量四步流程与原子表 `[PDF pp. 222–224 / 书 pp. 203–205]`
- **理论定位**：引用媒体研究者 Felan Parker 论文注脚（*"The Set-Up, the Tilt and the Aftermath: Role-Playing the Caper-Gone-Wrong Film in Fiasco"*），模拟科恩兄弟式的“笨贼搞砸计划”子类型（愚蠢、野心过度、凡人误入无法理解的社会系统并付出惨痛代价）。
- **四步程序化流程**（适用于西部酒馆、沉睡郊区、南极科考站等不同设定）：
  1. **Setup（开局建网）**：投掷六面骰池，玩家轮流消耗骰子按点数索引查表选取地点、关系、欲求；规则强制每个玩家必须拥有一个**欲求（need）**以及与**相邻玩家的关系（relationship）**——骰子限制逼迫玩家选出互相冲突的欲求与一触即发的关系。
  2. **前半场扮演**：围绕开局要素即兴演戏。
  3. **The Tilt（中盘倾覆）**：半程重掷骰子查表引入不可回避的意外转折（通常直接与角色目标作对，玩家只能硬着头皮应对后果）。
  4. **后半场与尾声（Epilogue）**：在 Tilt 冲击下走向不可避免的悲剧收束。
- **手工原子表示例（*Tales from Suburbia* 的 Work 与 Crime 关系表，`[PDF p. 224 / 书 p. 205]`）**：
  - **Work（职场）**：1. 衰落行业里的商业对手；2. 服务人员与客户（餐厅/银行/保洁）；3. 职场主管与下属；4. 技工与房主（草坪/管道/暖通）；5. 推销员与房主（外墙/车道翻新）；6. 专业人士与客户（牧师/医生/律师/银行家）。
  - **Crime（犯罪）**：1. 制毒者与毒贩；2. 赌徒与庄家；3. 盗贼（扒手/入室贼/偷车贼）；4. 小混混/破坏分子；5. 挪用公款者与公司会计；6. 黑帮人物与仰慕想入伙者。
  - **引爆示例**：把 Tilt 词条“某人突然良心发现（*someone develops a conscience*）”丢进“挪用公款者与公司会计”的关系中，火药桶即刻引爆。

#### D. “拆解主题 → 参数化系统”四步实操法（*Caves of Qud* 开发复盘）`[PDF pp. 224–226 / 书 pp. 205–207]`
1. **收集直觉灵感**：源自青少年时期游玩 *Gamma World*（TSR, 1978）的荒诞体验（瞬移乌龟、灵能鹈鹕、寄生真菌），先做成直观机制（带甲壳、翅膀、心灵感应的变异角色创建系统）。
2. **批判性追问内核**：追问“为什么软体动物因信仰受质疑而发怒会这么有趣？”→ 提炼出内核：**人类与自身生理形态的关系（relationship with our morphology）**；追问“淡水当货币”的推演→ 发现肉鸽是极少数准确模拟人类对水绝对依赖的游戏→ 提炼出内核：**资源极端稀缺催生的社会结构与人际动态**。
3. **跨实体泛化与参数化**：通过“拟人化→去拟人化”把形态学差异推广到其他物种并参数化社交反馈；把水资源依赖接入派系关系原因库（如“分享淡水”成为最高友谊象征）。
4. **补充叙事磨坊原料**：为关键 NPC 赋予文化感姓名（Ugo）、情绪化称号（calloused tot-eater）、可读的派系渊源短句，再配合地点名、物品描述、关卡布局与音效，把系统状态翻译成玩家立即可叙事化的“人物与戏剧”。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **“故事体量（Story Volume）”是《无限原野》实现“不开 AI 也能完整好玩”的核心抓手**：Grinblat 证明，高自由度世界不需要剧本，也不需要靠长篇文案堆砌，只要**系统规则参数 + 手工原子数据**共同围出清晰的故事体量，系统碰撞本身就会不断产出私人且真实的涌现故事。这与《无限原野》“规则引擎是唯一真相、LLM 仅作可选叙述层”的架构完全吻合。
2. **用“拆解主题（Unpacking Your Themes）”倒逼 35 卷设计与 64 个规则模块做减法与聚焦**：当前项目痛点之一是横向大架构铺得极宽，却迟迟没有抓人的核心可玩体验。参考 *Caves of Qud* 只抓“形态学 + 淡水稀缺”两个内核就撑起整个世界张力，*Fiasco* 只保留自带火药味的关系项——《无限原野》急需先明确**最核心的 2–3 个中西合璧修仙世界故事体量主题**（例如：凡人温饱/赋税与修仙资源稀缺的生存张力？人族与精怪异质形态的共存与猜忌？宗族/门派人情债与道途野心的撕裂？），据此优先打通关联的 `world/actions/` 与规则碰撞面，删减无关的孤岛模块。**核心故事体量主题的取舍属重大产品方向，需「产品拍板」**。
3. **“叙事磨坊的原料（Grist）”可极低成本激活极简前端 `client/`（473 行）**：Ugo 的名字、称号与 2 条带原因的派系关系，在引擎计算上零侵入，却瞬间把数据对象变成了鲜活人物。白石镇+5村已有 754 名居民（`world/people/`）、经济账本（`economy/ledger.mjs`）、持有/控制/衣着（`social/holdings.mjs`、`social/control.mjs`、`social/outfit.mjs`）和因果来源事件——只要在极简 Web 前端（`client/labels.mjs` / `app.mjs`）做好“检视人物/地点”信息展示，把引擎里**已有的**姓名、身份/外号、衣着现状、2–3 条带原因的关系与近期因果变化直接亮出来，就能在无 AI 情况下立刻给玩家提供丰富的叙事跳板；开启 AI 时，这些精准的引擎事实也正好充当 LLM 叙述层的“原料”，避免胡编乱造。
4. **用世界自身的动态扰动扮演自然“The Tilt”**：不必写剧本，直接让已有的 `time_env/`（换季、灾年天气）、`economy/price.mjs`（粮价/灵材波动）、`polity/`（征税/动荡）去撞击白石镇 754 人的生计与关系网络，即可自然形成打破平衡的转折点。

#### 可复用
1. **“带张力的手工原子表”数据组织法**：在 `world/people/`、`world/lore/`、`world/ontology/dimensions/` 中编写居民职业、人际纽带、外号与历史渊源词条时，复用 *Fiasco* 的策展思路——不按百科全书均匀罗列平淡关系，而是优先配置自带利益、资源或观念张力的关系原语与起因模板（全部放数据表，严守不准硬编码红线，同时继续遵守 `world/i18n/blocklist.zh.json` 原创屏蔽表及未成年 NPC 不进入恋爱/亲密情节的红线）。
2. **“拟人化 → 去拟人化”精怪设计流程**：《无限原野》明确设定“人和精怪有自己的需要、作息、记忆与关系”。可直接复用 Grinblat 设计软体动物的方法论，在 `world/ontology/dimensions/` 与 `server-plugin/rules/body/species.mjs` 中，从不同精怪的生理形态、食性、栖息与修行依赖出发，推演出差异化的需要、忌讳与社交关系原因，让精怪成为真正异质的“人物”，而不是贴皮人类。
3. **“检视面板 = 身份 + 称号 + 带原因关系”的信息展示模板**：在 `client/` 的极简 UI 中直接复用 Figure 19.1 的结构（不新增复杂前端工程，不越权写状态），把引擎只读快照里的关键叙事原料以紧凑文本呈现，让白石镇的任意村民都“不止是列表里的一行 NPC”。

#### 不适用/需警惕及理由
1. **不能照搬 *Fiasco* 的“短局强制悲剧/必然失控”收束**：*Fiasco* 是为单次短桌游设计的悲剧机器，而《无限原野》是长周期高自由度开放世界 RPG，玩家理应既能安居乐业、稳步修仙，也可能卷入风波或遭遇灾祸；不能把世界参数调成所有道路必通悲剧（世界整体生存压力与基调偏冷酷还是偏烟火日常，需**「产品拍板」**）。
2. **警惕用 LLM 文本脑补掩盖“系统没撞起来”的空心状态**：Grinblat 借 Bogost 强调，涌现叙事的真实感来自**真实规则碰撞**而非写好的话术。当前《无限原野》的根病在于 `world/actions/core.json` 动作稀少、大量规则导出 0 生产调用、食饮缺 `material` 导致第 6 天全城渴死——如果不在规则层和世界数据层把真实的衣食住行、交易与社交碰撞修通，而指望靠 LLM 叙述“演”出故事感，会彻底违背“规则引擎是唯一真相、无 AI 可完整游玩”的产品北极星。
3. **严禁借“守护故事体量/主题一致性”之名新增审查门禁或导演层**：Grinblat 的做法是通过精简、精准的规则参数与内容原子自然框出故事体量，而非外挂一层“主题合规检测器”或“叙事审批门禁”。对照《无限原野》曾高达 6.2 万行的治理工具膨胀教训与亮圳红线（**只许删和修，不新增门禁或审查层**），绝不可新增任何“故事体量检测器”或静态扫描规则，而应直接修世界数据、删孤岛代码、补核心动作，并像 *Stream Friends* 那样以**真实游玩验收**检验白石镇是否真的能长出让人想分享的故事。

---

<!-- unit:u13 pages:228-249 -->

# 《Procedural Generation in Game Design》逐页精读 — u13

- **阅读范围**：第 20 章 *Poetry Generation*、第 21 章 *Characters and Personalities*，以及第四部分卷首导言 *IV: The Procedural Future*
- **页码对照**：PDF pp. 228–249 / 书 pp. 209–230（其中 PDF p. 247 / 书 p. 228、PDF p. 249 / 书 p. 230 为空白页，全段原文完整无残缺）

---

## Chapter 20: Poetry Generation（诗歌生成，Harry Tuffs）[PDF pp. 228–233 / 书 pp. 209–214]

### 1. 本章具体在讲什么

本章由独立开发者 Harry Tuffs 撰写，结合其文字 RPG《A House of Many Doors》的真实开发经历，系统拆解了**程序化诗歌生成**为何天然困难、如何用领域知识（而非纯计算机视角）搭出一套可玩的诗歌生成系统，以及如何处理生成质量与玩家能动性之间的关系。

全章按以下脉络展开：
1. **以三首真实生成的“烂诗”开篇，直面“词汇恐怖谷”问题**（PDF pp. 228–230 / 书 pp. 209–211）：展示游戏内生成的三段四行诗摘录，坦承它们“都不太好”，并解释原因——人类对语言极度熟悉（“熟悉度滋生难度”），导致程序生成文本面临类似恐怖谷的“词汇恐怖谷（uncanny lexis）”。接着将自己的规则生成诗与 Google 复杂神经网络写的诗作对比，指出神经网络虽在“迈向真正 AI”上令人惊叹，但单论“诗歌质量”反而不如自己带格律意识的规则系统。
2. **领域知识决定系统抓手**（PDF p. 230 / 书 p. 211）：作者并非计算机科班，而是英国文学毕业生，因此一开始就按“诗歌问题”而非“计算机问题”来建词库——在押韵、词性、词义之外优先标出**音节数**，从而迅速获得近似格律与节奏感。
3. **“意外逼出来”的倒置生成管线**（PDF pp. 230–231 / 书 pp. 211–212）：坦白自己最初根本没打算生成诗正文（只生成诗名当作消耗回忆升级的包装），是在 Kickstarter 众筹前随口提了一句“玩家能写程序生成诗”引爆关注才硬着头皮补做的。这个阴差阳错反而催生了核心架构：**先定体裁，再拼标题，最后全篇只依据这两项逆向生成正文**，并通过四级概率词池与带语法权重的行模板维持主题连贯又带点意外感。
4. **把缰绳交给玩家，让生成变成“实验”而非一次性魔术**（PDF pp. 231–232 / 书 pp. 212–213）：强调不要让玩家只按一个“生成诗歌”按钮，而要通过世界内合理的资源获取与体裁选择让玩家参与塑形；并推及世界生成器（如《Dwarf Fortress》选魔法体系、用滑块调降雨看沙漠形成），说明暴露参数能直观展现系统深度。
5. **两个遗憾与终极心态：“拥抱有趣地坏”**（PDF pp. 232–233 / 书 pp. 213–214）：遗憾没给玩家更多主题选择、也没时间按音步与轻重音做莎士比亚式五步抑扬格；但最终清醒地指出，计算机生成的诗终归会显得生硬，关键在于确保坏结果是**“有趣地坏（funny-bad）”而非“令人抓狂地坏（frustrating-bad）”**。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **词汇恐怖谷与“熟悉度滋生难度”** `[PDF p. 229 / 书 p. 210]`
   - 原话：*“It’s an effect of uncanny lexis, similar to the uncanny valley… Familiarity breeds difficulty.”*
   - 要点：生成岩石、树木、大陆时，只要不是歪得太离谱玩家就不会察觉瑕疵；但人类大脑是极其精密的语言工具，“语言”几乎等同于“思想”（*“‘language’ is basically a synonym of ‘thought’”*），因此程序生成文本的粗糙会瞬间暴露。
2. **领域知识优于纯技术视角，短期突击调研也管用** `[PDF p. 230 / 书 p. 211]`
   - 原话：*“Real-world knowledge of what you’re trying to generate can be helpful at worst. At best, it can cause you to totally reevaluate your approach. If you don’t have three years of college study on hand, a week or two of intense research will probably do the trick.”*
   - 要点：把诗歌生成当成“诗歌问题”而非“计算机问题”，才想到按**音节数**组织词库以建立**节奏/抑扬顿挫（cadence）**与近似**格律（meter）**；哪怕无法做到逐词标注轻重音，光计音节就立刻拉开了质变，使其诗感甚至胜过当时 Google 的神经网络样本。
3. **逆向锚定法：先体裁、再标题、最后正文** `[PDF p. 231 / 书 p. 212]`
   - 原话：*“it selects a genre first, titles second, and then everything else after, based only on these first two. This is the opposite of how real poems are written.”*
   - 要点：虽然与现实诗人写作顺序相反，但先锁定体裁与标题关键词，再围绕它们展开选词与句式，能极高效地保证生成结果拥有统一的主题锚点。
4. **连贯性与微小随机偏差并存** `[PDF p. 231 / 书 p. 212]`
   - 原话：*“This has the effect of creating a (mostly) coherent subject matter and theme that runs throughout the poem, but which isn’t totally rigid.”* / *“sometimes it’s fun to throw a spanner into all my hard work.”*
   - 要点：无论是选词阶段还是选行模板阶段，都在分层相关性权重之外保留极小概率的“完全随机偏差（totally random deviation）”，防止主题过于死板，并制造意料之外的趣味。
5. **把控制权（缰绳）交给玩家，把“一次性戏法”变成“可玩实验”** `[PDF p. 232 / 书 p. 213]`
   - 原话：*“Rather than a novelty act—a ‘look what the computer can pull out of its hat’ one-time trick that gets dull quickly—the process of procedural generation becomes an experiment.”*
   - 原话：*“I encourage other proc gen pioneers to hand over the reins to their players as much as possible. By allowing your players to experiment like this, you’re not just ensuring they have fun—you’re exposing the complexities of the system in an intuitive way that would never be apparent otherwise.”*
   - 要点：被动点击“生成”按钮很快会腻；赋予玩家世界内合理的投入成本与参数选择权（选诗体、调降雨分布滑块观察沙漠生成等），既增强参与感，也让隐藏在后台的模拟深度变得肉眼可见。
6. **商业开发的工期取舍与格律上限** `[PDF p. 232 / 书 p. 213]`
   - 原话：*“almost anything in iambic pentameter sounds nice and literary.”*
   - 要点：若有更多时间，可按音步（metric feet）和轻重音分类以严格输出五步抑扬格（iambic pentameter），任何内容套上它都会听起来颇具文学味；但在商业工期限制下只能做“音节数近似”。（注：原文此处有一处微小语法印刷瑕疵 `helped created poems`，不影响语义。）
7. **终极原则：拥抱“有趣地坏”，拒绝“烦人地坏”** `[PDF pp. 232–233 / 书 pp. 213–214]`
   - 原话：*“embrace badness, as long as it’s funny or interesting or both.”* / *“If you can make sure those are funny–bad, rather than frustrating–bad, you’ve already won.”*
   - 要点：作者认为当时（2017 年语境）一切计算机生成的诗终归都会有些生硬怪异（还调侃“等这条规律失效时，我们大概都已被机器人霸主奴役了”）；与其幻想消灭所有失误，不如确保偶发的怪诞产出能让人发笑或觉得有意思，而不是破坏体验。

---

### 3. 书里给的具体做法、步骤与案例

1. **游戏内呈现包装：用“大作摘录”制造体量错觉** `[PDF pp. 228–229 / 书 pp. 209–210]`
   - 在《A House of Many Doors》中，每首诗都以**四行摘录（four-line extract）**形式呈现，同时附上宏大的虚构篇幅元数据，实际给出 3 个完整案例：
     - **《Tales of the Lunatic Horn of Pride》**：戏剧诗（Dramatic verse），88 行 22 节，摘录围绕“号角/虚荣”展开（含押韵 `distil / still`、`mystique / technique`）。
     - **《Hunting with the Magnificent Horse》**：英雄史诗（Heroic epic），642 行 107 节，摘录围绕“马/狩猎”展开（将 `horse` 扩展出 `stallion`、`pony`）。
     - **《The Dancing of the Politician》**：讽刺诗（Satire），56 行 2 节，摘录辛辣讽刺政客（含模板句 `With monkeys as cheap as your bloody light`）。
2. **反例对比：Google 神经网络诗歌样本** `[PDF pp. 229–230 / 书 pp. 210–211]`
   - 原文引用了一段 13 行 Google 神经网络生成的诗（以 `i don't like it, he said.` 开头，反复出现 `thirty years ago / six years ago / two years ago` 与 `it's all right here` 的循环）。作者肯定其“能自我学习语法、迈向真正 AI”的技术含金量，但将其作为反例指出：缺少诗学形式约束时，纯学习结果的诗歌可读性与诗意反而不如精心设计的规则模板。
3. **《A House of Many Doors》诗歌生成完整五步管线** `[PDF pp. 230–232 / 书 pp. 211–213]`
   - **数据结构基础**：维护近 **10,000 词**的词库，每个词标注：**同义词关系、关联词关系、押韵归类、词性（lexical category）、词义、音节数、体裁权重**（作者称组合数多于宇宙原子数）。
   - **Step 1：世界内资源消耗决定体裁（Genre）**：玩家在探险中收集记忆/经历资源（如 *A Moment of Melancholy*、*Horrifying Ordeal*、*Droll Recollection*、*Breathtaking Spectacles*），自主决定将其消耗在何种诗体上（史诗、哀歌、讽刺诗、浪漫诗、梦境诗等）。例如消耗 *Breathtaking Spectacles* → 锁定体裁为**英雄史诗（heroic epic）**。
   - **Step 2：Mad Libs 式拼装标题（Title）**：按体裁从词库抽取契合词汇（如史诗抽取宏大形容词 `magnificent` + 尚武名词 `horse`），组合成标题《Hunting with the Magnificent Horse》。
   - **Step 3：四级概率词池选词（名词/动词/形容词）**：
     1. **高概率**：标题关键词的**同义词**（如 `hunting`、`horse` → `stallion`、`pony`）；
     2. **略低概率**：标题词的**松散联想词**（非严格同义词，如与 `horse` 相关的 `lance`）；
     3. **一定概率**：与标题无关但**契合该体裁的词**（如英雄史诗中的 `sword`、`hero`）；
     4. **极小概率**：**完全随机偏差词**（增加意外趣味）。
     - 同时，所有候选词按**音节数**筛选以贴合节奏，行尾词额外按**押韵**约束筛选。
   - **Step 4：带上下文权重的行模板填充（Line Templates）**：
     - 诗句骨架是填空模板，例如 *The Dancing of the Politician* 中的 `"With monkeys as cheap as your bloody light"` 来自骨架 `"With _____ as _____ as your _____ _____."`。
     - 模板的选择受**体裁权重**以及**前几行的语法结构（grammatical construction of the preceding lines）**共同加权，同样保留极小概率的完全随机跳脱。
   - **Step 5：扩展案例（玩家掌控感对比）**：
     - 正例：世界生成器让玩家调节世界尺寸、人口结构、大陆布局，或如《Dwarf Fortress》选择魔法体系，或提供**降雨分布滑块**让玩家亲眼看到沙漠随参数形成；
     - 反例：只给一个“Generate poem / Generate world”按钮的黑盒一次性把戏，以及作者遗憾未能在《A House of Many Doors》中开放的“让玩家自选写政客等具体题材”。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用领域文体结构驱动数据表，而非硬编码特例文本**：《无限原野》北极星要求“不开 AI 也能完整游玩全部玩法”且“不准硬编码”。未来在无 LLM 模式下生成传闻变体、江湖歌谣、碑文题咏、功法/丹药/秘境短评时，应借鉴 Tuffs“先懂领域规律再建词表属性”的思路，提炼中西合璧修仙民俗的通用维度（体裁、语义标签、地域/派系权重、字数/对仗结构），落入 `world/` 数据表，由通用渲染原语驱动，绝不针对单一地点或单一物品写死文案分支。
  2. **“暴露参数、交出缰绳”以破解“底层很厚但玩家无感”的痛点**：项目已有 35 卷设计与 `place/heightfield.mjs`、`time_env/weather.mjs`、`economy/price.mjs`、`gen/residents.mjs` 等大量规则模块，但玩家在极简前端（`client/`）几乎看不到这些模拟深度。借鉴“降雨滑块让玩家看见沙漠形成”的思路，可在开局世界参数或世界内行动（如向行商打听、观天象、查账册、题诗留记）中直观暴露底层因果，让模拟深度变成玩家可实验的乐趣。（是否提供开局世界参数滑块或文墨创作玩法，标**「产品拍板」**。）
  3. **四级语义扩散 + 微小随机的通用词池思路**：结合 `server-plugin/kernel/det-math.mjs` 的确定性抽样，可在不破坏 `saveDigest` 逐字节重放的前提下，让同一类世界事件/传闻/物件描述既紧扣主题又不显千篇一律。
  4. **直面离线文本的“词汇恐怖谷”，守住“不烦人”的底线**：在纯规则引擎（无 LLM）模式下，不必强求程序写出长篇华美散文；短小、准确、带轻微民俗趣味或幽默感的“摘录式”输出远比冗长生硬的伪文学段落更耐看（避免 frustrating-bad）。

- **可复用**
  1. **“元数据 + 短摘录”的体量包装模式**：《A House of Many Doors》用“642 行 107 节 + 4 行摘录”低成本建立厚重感；《无限原野》的 `world/lore/history.json`、`world/lore/eras.json`、地方志、宗门典籍、市井歌谣可直接复用这一数据结构（篇名/体裁/出处元数据 + 短摘录），避免数据表过度膨胀。
  2. **数据驱动的模板槽位 + 多维度词库映射**：可直接挂接现有的 `world/ontology/dimensions/*.json` 与 `client/labels.mjs` 思路，所有词项、标签与权重放在 `world/` JSON 中，由规则/展示原语通用读取，严格遵守“数值与种类放数据表、不新增特例代码”。

- **不适用/需警惕及理由**
  1. **切忌为纯规则文采投入数月造万词词库或英文音律引擎**：本章是针对以“写诗”为核心卖点的独立游戏，且基于英文音节/五步抑扬格；《无限原野》是中文语境下的修仙开放世界 RPG，且有可选 LLM 叙述层（2017 年“神经网络写诗极差”的时代背景已经彻底改变）。当前项目核心痛点是 `world/actions/core.json` 动作少、白石镇 754 人可玩切片未彻底打通，若在纯规则诗词格律上大搞工程，属于严重偏离主线的范围蔓延。（若未来将诗词/题壁/传谣创作列为正式玩法，须**「产品拍板」**。）
  2. **警惕“完全随机偏差”污染世界真相**：Tuffs 的诗允许塞进毫无关联的随机词来搞笑，因为诗本身不回写世界状态；但在《无限原野》中，“规则引擎是唯一真相、因果可追溯”，任何程序生成文本（尤其是 `world/lore/rumors.json` 这类涉及情报与传闻的系统）绝不能靠纯随机捏造违背规则引擎状态的假事实，必须锚定到真实的 `evidence`/`fact` 或显式标注 `truth`/`distortion`（且绝不为此新加外围文本审查门禁，只靠数据结构锚定真相）。

---

## Chapter 21: Characters and Personalities（角色与性格，Emily Short）[PDF pp. 234–247 / 书 pp. 215–228]

> 注：本章正文为 PDF pp. 234–246 / 书 pp. 215–227；PDF p. 247 / 书 p. 228 为章节末尾空白页。

### 1. 本章具体在讲什么

本章由互动叙事大师 Emily Short 撰写，基于她亲手参与开发的四款代表作（《When in Rome 2》《Versu》《Blood & Laurels》《The Mary Jane of Tomorrow》），全面剖析了程序化角色与性格系统的设计方法、分层技巧与实战陷阱。

全章结构极其清晰，分为六大板块：
1. **引言（Introduction）**（PDF pp. 234–235 / 书 pp. 215–216）：界定“程序化角色与性格”的三种截然不同含义——**描述（Description）**、**实现/演绎（Realization）**与**创造/组装（Creation）**，并明确本章聚焦后两者（因为纯描述通常用上下文无关文法 CFG 即可完成）。
2. **案例来源说明（Source Material）**（PDF pp. 235–236 / 书 pp. 216–217）：交代四部核心案例的机制定位，包括随机生态外星人推理（《When in Rome 2》）、基于独立欲望与社会情境的代理平台（《Versu》）、预写分支嵌沙盒场景的古罗马阴谋剧（《Blood & Laurels》）以及可自由拼装性格的机器人调教游戏（《The Mary Jane of Tomorrow》）。
3. **实现/演绎（Realization）**（PDF pp. 236–239 / 书 pp. 217–220）：围绕“**决定说什么/做什么，以及怎么说/怎么做**”展开，细分三个层面：
   - **对话选择（Selecting Dialogue）**：用话题标签驱动跨背景 NPC 衔接对话，借并置激发玩家自行脑补潜台词；
   - **对话特征分层与后处理滤镜（Layering Dialogue Features）**：文法展开、高体量项目下的 5 类实用可替换 Token、以及醉酒/紧张等后处理文本变换（含伦理与脏话风险提醒）；
   - **角色与世界互动（Character and World Interaction）**：把场景物件建成带“表达性挂钩（expressive hooks）”的舞台道具，让 NPC 与玩家共享可改动、可破坏的环境。
4. **创造/组装（Creation）**（PDF pp. 239–242 / 书 pp. 220–223）：把动态角色特质设计直接上升为**玩法设计（game design）**，提出可组合特质必须满足的四大原则：**正交性（Orthogonal）**、**机制意义（Mechanically Significant）**、**易于传达（Easy to Communicate）**、**组合产生意义（Meaningful in Combination）**，并逐一配以正反案例。
5. **高频复用策略（Recurring Strategies）**（PDF pp. 242–244 / 书 pp. 223–225）：总结四招最能拉升角色活人感的实战技法——**多层模拟/玩法输出交织（延迟生效）**、**每次互动都叠加角色潜台词（三层叠加）**、**并置事件与阐释让玩家脑补动机**、以及**因果回溯（Callbacks：记数值同时记原因句）**。
6. **常见陷阱（Pitfalls）**（PDF pp. 244–246 / 书 pp. 225–227）：坦诚复盘 Versu 团队踩过的三大深坑——**过度泛化（Overgeneralization）**、**过度拟真（Overrealism）**与**未加约束的模拟（Untamed Simulation）**，并指明沙盒游戏与叙事游戏在模拟边界上的本质差异。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **程序化角色的三分法：描述、实现、创造** `[PDF pp. 234–235 / 书 pp. 215–216]`
   - **Description（描述）**：程序生成背景简介/肖像文案，不重点追求交互意义；在文本游戏中需求量最大，通常用 CFG + 特质词库即可完成。
   - **Realization（实现/演绎）**：角色核心特质由作者或玩家预先选定，程序根据玩家行为、NPC 互动和世界事件，动态演绎出超越纯手写上限的对话与动作。
   - **Creation（创造/组装）**：程序将性格、外貌、立场/忠诚度等要素拼装成**既具叙事意义又具机制效用（both fictively meaningful and functional within the game world）**的常换常新角色池，容易进一步涌现为故事生成（如《The Sims》同屋冲突性格）。
2. **演绎的核心公式：决定“内容”与“方式”** `[PDF p. 236 / 书 p. 217]`
   - 原话：*“For most of my projects, procedural realization has meant choosing what to say, and then how to say it.”*（非言语/非社交角色则对应 *“choosing what to do and how to do it”*。）
   - 注脚补充 `[PDF p. 236 / 书 p. 217 脚注]`：对话建模本身内容极广，作者指引读者参阅其博客 `emshort.wordpress.com` 的 `conversation modeling` 分类。
3. **话题结构制造跨题材通用性，并置催生“超出编码”的潜台词** `[PDF p. 237 / 书 p. 218]`
   - 原话：*“This topic structure provided a useful generality that let components from different genres interact.”* / *“Players who encountered this transition read more into it than was actually there… because the stories were written to be specific to the characters’ experiences and offer some subtextual depth, they seemed to mean more when juxtaposed.”*
   - 要点：只要单段台词写得贴合角色个人经历、自带潜台词，仅靠通用话题标签把它们拼接在一起，玩家就会自动脑补出强烈的戏剧暗讽或对应关系。
4. **全量文法展开难以扩展，大体量项目应只抽离高价值 Token 与后置滤镜** `[PDF pp. 238–239 / 书 pp. 219–220]`
   - 原话：*“Handling all in-game dialogue this way could become overwhelming fast in a large project”*
   - 伦理警告 `[PDF p. 239 / 书 p. 220]`：*“as always, it’s a good idea to be ethical about the construction of output: if you’re altering words before they’re printed, check to make sure that the generated text is not more offensive than is otherwise appropriate for your work.”*（针对文本后处理意外拼出脏话的教训。）
   - 注脚补充 `[PDF p. 238 / 书 p. 219 脚注]`：提及加州大学圣克鲁兹分校的 **SpyFeet** 项目（`https://games.soe.ucsc.edu/project/spyfeet`），深入研究了语音/文本滤镜与人格特质研究的关联。
5. **用“表达性挂钩”把环境变成可共享的表演舞台** `[PDF p. 239 / 书 p. 220]`
   - 原话：*“Versu treated its world model more like a stage than like a fully detailed simulation. The objects in a room were interesting more for their expressive capacity than for any functional purpose—which meant that we often defined objects with expressive hooks.”*
   - 要点：当 NPC 操作的道具同时也是玩家能移动、改造、毁坏的物件时，能强力打破“一切都是死脚本”的错觉。
6. **设计特质词表就是设计玩法系统，必须满足四条准则** `[PDF pp. 239–242 / 书 pp. 220–223]`
   - 原话：*“designing our vocabulary of character traits becomes a subset of game design”*
   - **准则一：正交性（Orthogonal）** `[PDF p. 240 / 书 p. 221]`：与其靠后置剔除/重掷来修补冲突特质，不如一开始就把特质轴重构为真正正交的维度，让每个象限组合都合理且有趣，最大化表达力。
   - **准则二：机制意义（Mechanically Significant）** `[PDF pp. 240–241 / 书 pp. 221–222]`：玩家在同一套规则下反复游玩越久，没有机制支撑的纯叙事外壳就会越快被剥离透明（*“the more the fictional layer abstracts away unless it is supported by mechanical content as well”*）。（注：PDF p. 241 / 书 p. 222 原文 `felt like what they were a fictional decoration` 漏了一个破折号，语义为“感觉就如其本质一样只是叙事装饰”。）
   - **准则三：易于传达（Easy to Communicate）** `[PDF p. 241 / 书 p. 222]`：特质太复杂、或缺乏触发与对照场景，玩家根本读不出来。
   - **准则四：组合产生意义（Meaningful in Combination）** `[PDF pp. 241–242 / 书 pp. 222–223]`：无关属性相乘（3×3=9）在玩家体感上只是相加（3+3=6），很快就会觉得“看透系统了（exhausted the system）”；必须通过**机制联动**或**符号共振（resonate with one another as symbols）**让组合长出单个元素没有的新含义。
7. **延迟交织胜过瞬间结算** `[PDF p. 242 / 书 p. 223]`
   - 要点：跨层模拟事件（如下毒）缓慢生效、与当前场景的对话戏剧交织在一起，才能涌现搞笑、黑暗或悲伤的多元张力；瞬间切入结果反而索然无味。
8. **用三层叠加消灭“直白无潜台词（on the nose）”的对话** `[PDF pp. 242–243 / 书 pp. 223–224]`
   - 原话：*“Dialogue without this characteristic is called ‘on the nose’: it’s boring, predictable, and impersonal. In a procedural context, we can layer different aspects of the story in order to get that feeling of subtext.”*
   - 要点：把短期玩法语境（话题+当前关系情绪）与长期角色特质叠加进同一句互动中。
9. **善用玩家的“脑补桥梁”：并置具体事件与宽泛阐释** `[PDF pp. 243–244 / 书 pp. 224–225]`
   - 原话：*“Players fill in gaps in the narrative with their own explanations of character motive. This is a tremendously useful opportunity for a designer.”*
   - 要点：动作/神态提供解释台词的语境，具体意象配泛化格言能诱发玩家自行建构作者从未预想过的深意。
10. **因果回溯制造“可感知的后果”** `[PDF p. 244 / 书 p. 225]`
    - 原话：*“Callbacks create perceivable consequence: the player can see how earlier events have affected the current state of the system.”*
    - 要点：不要只改一个隐藏好感数值，要连同“为何改变”的描述字符串一起记下来，供日后对话复用。
11. **三大陷阱警告** `[PDF pp. 244–246 / 书 pp. 225–227]`
    - **陷阱一：过度泛化（Overgeneralization）** `[PDF pp. 244–245 / 书 pp. 225–226]`：角色行为与社交反应模型高度绑定题材与篇幅节奏，甚至不能靠简单乘一个缩放系数跨题材迁移（*“Multiplying NPC reaction numbers by a scaling factor did not always resolve this problem”*）。
    - **陷阱二：过度拟真（Overrealism）** `[PDF pp. 245–246 / 书 pp. 226–227]`：现实社交语用学规则往往违背玩家在游戏中的“能动性与中心感”预期；人为加入偏向玩家的交互权重后，测试者反而评价其**“真实得多（much more realistic）”**！
    - **陷阱三：未加约束的模拟（Untamed Simulation）** `[PDF p. 246 / 书 pp. 227]`：纯沙盒/Roguelike（如《Dwarf Fortress》《Sims 3》）没有预设剧情可被毁掉，极端涌现理所当然；但在带叙事预期的游戏里，必须约束模拟不超出叙事框架所能承受的边界。

---

### 3. 书里给的具体做法、步骤与案例

1. **《When in Rome 2》：特质驱动“做什么 + 怎么做”** `[PDF pp. 235–236 / 书 pp. 216–217]`
   - 开局随机抽取外星生物类型，不同特质绑定不同行为规则，玩家靠观察其与环境的互动来推理其属性并制服它。
   - 具体例子：来自低重力星球的食肉外星人会“决定偷吃一根萨拉米香肠（what to do）”，但因力量低下而“费劲啃不动（how to do it）”。
2. **Versu 未发布纸牌局 Demo：跨题材话题标签衔接** `[PDF p. 237 / 书 p. 218]`
   - 让任意 Versu 角色同桌打牌闲聊：现代兄弟会男生 Patrick 聊起自己无数次约会；19 世纪初的海军上将紧接着讲起太平洋航行期间船上性病横行的故事。
   - 实现方式：两条独白都被打上 `sexual behavior` 话题标签，社交可供性（social affordance）自动允许二者衔接，尽管作者从未安排两人认识。玩家却自动脑补上将在暗讽 Patrick 放荡。
3. **《The Mary Jane of Tomorrow》：双层文法展开 + 并置造诗** `[PDF pp. 237–238, 243–244 / 书 pp. 218–219, 224–225]`
   - **文法展开**：请求回应模板为 `[gesture] [consent]`，其中 `[consent]` 再拆成 `[consent phrase] [final punctuation]`，按情绪与措辞风格查表展开：
     - 调情 + 热情 + 仿中世纪措辞：`The robot crosses her legs. “If thou wishest it, yea!”`（翘腿来自调情，措辞来自中世纪，`!` 来自热情）；
     - 无聊 + 仿中世纪措辞：`The robot shrugs. “Verily.”`（耸肩与句号来自无聊）。
   - **大规模项目的 5 类可展开 Token 清单** `[PDF p. 238 / 书 p. 219]`：① 伴随动作/语气提示（Gestures or tone-of-voice indicators）；② 嵌入式社交起手式（问候、道别、夸奖、辱骂）；③ 感叹词（Exclamations）；④ 随关系动态替换的称呼（`"Eunice"` / `"Dr. Yeung"` / `"Mom"` / `"that genius"`）；⑤ 犹豫与委婉框架（`"I think…"` / `"I hate to contradict you, but…"`）。
   - **表情反差造潜台词**：`The robot sighs. “I’d love to,” she says.`（读出讽刺/无奈）对比 `The robot grins. “I’d love to,” she says.`（读出真诚）。
   - **具体意象 + 泛化谚语造诗**：机器人生成 `Peasants at the joust / every jaw agape: / defeat is ready to spring.`（前两行取自中世纪意象库，末行随机取自谚语/泛化处境库），激发玩家自行联想比武惨败或选手命悬一线。
4. **Versu 文本后处理滤镜与伦理反例** `[PDF pp. 238–239 / 书 pp. 219–220]`
   - 做法：对生成后的文本施加“醉酒滤镜”（把 `s-` 替换为 `sh-` 等），极其简单却深受玩家喜爱；同理可用结巴、重复词、断句、自我打断表现紧张、困惑、撒谎或痛苦。
   - 反例教训：醉酒滤镜把单词 `sit` 替换成了脏话（`shit`），提醒开发者做字符串变换时务必检查是否意外产出不合宜的冒犯词。
5. **Versu 场景物件“表达性挂钩（Expressive Hooks）”案例** `[PDF p. 239 / 书 p. 220]`
   - 花瓶的主要用途是在发怒时被摔碎；壁炉提供“凝视火焰沉思”“烧毁危险信件”“用拨火棍狠捅炭火”等交互钩子；宴会食物可用于进食、挑剔批评或在极端情况下砸向同桌宾客。
6. **特质设计的四组正反案例** `[PDF pp. 240–242 / 书 pp. 221–223]`
   - **正交重构正反例**：
     - 反例：`flirtatious–standoffish（爱调情-冷淡）` × `outgoing–shy（外向-害羞）` 会撞出难以自圆其说的“既害羞又爱调情”，硬加剔除/重掷规则费力不讨好；
     - 正例：改轴为 `romantic–aromantic（向往恋爱-无恋爱兴趣）` × `outgoing–shy`，四象限全员立体——向往+外向（爱调情）、向往+害羞（犹豫的白日梦者）、无爱+外向（广交好友但绝不恋爱）、无爱+害羞（疏离独行侠）。（对照示例：身高 × 力量天然正交。）
   - **机制意义正反例（Mr. Brown）**：Versu 简·奥斯汀风格故事里以拜伦为原型的暴躁诗人 Mr. Brown。最初只给他写了专属华丽台词，重复几轮就显得流于表面；后来改成**机制函数——偏好升级局势（prefer to escalate situations）**：被骂就暴怒拉满、被撩就双倍热烈回撩、被拒就怨怼生闷气，人物立刻立住了。
   - **易于传达反例**：某角色设定为“习惯性对高阶层男性态度恶劣”，但所在故事里的男性几乎全是有钱人，缺乏对低阶层男性的对照样本，导致玩家只觉得他“对谁都臭脸”。
   - **组合意义反例**：3 种情绪风格（好斗、友善、被动）× 3 种发色（金、棕、黑）虽有 9 种组合，但因发色与性格毫不相干，玩家感觉只有 3+3=6 种变化，很快觉得内容枯竭。
7. **《Blood & Laurels》多层交织下毒机制与场景约束** `[PDF pp. 236, 242, 246 / 书 pp. 217, 223, 227]`
   - **结构模式**：外层为预写分支剧情，每个场景内嵌高自由度程序交互（打听、调情、打架、背叛、下毒）——*“a sandbox embedded in a preauthored structure”*。
   - **延迟下毒流程**：玩家取得毒药并在任意宴会场景对任意 NPC 下毒 → 初期毫无异样继续聊天 → 随后呛咳窒息 → 对话被戏剧性死亡与仆人骚动硬生生打断，与现场正在发生的其他剧情自然交织。
   - **三层对话组装蓝图** `[PDF p. 243 / 书 p. 224]`：① 内容层取自当前唯一的一次性剧情节拍；② 情绪层取自游玩积累的人物关系；③ 文本/语音/画面渲染层取自角色长期特质与习性。
   - **前事呼应（Callbacks）实现** `[PDF p. 244 / 书 p. 225]`：人物态度数值变动时同步存储原因文本，例如 Fred 诋毁 Miss Bates 时拼出：`Fred: Miss Bates is a fool. She would not stop talking about turtles at supper.`
8. **Versu 三大翻车现场与修复方案** `[PDF pp. 244–246 / 书 pp. 225–227]`
   - **过度泛化**：摄政时代悬疑/鬼故事（约 1 小时多场景，靠含蓄社交试探与确认意图推进）vs 现代职场闹剧（约 30 分钟，要求过度解读冒犯并立刻互砸派），发现不仅台词库不同，连社交影响逻辑都无法靠乘系数复用。
   - **过度拟真**：按真实会话语用学（优先回应关系最亲近的人），导致玩家作为陌生人进屋时，两位老友礼貌寒暄一句就继续自顾自聊天；加入偏向玩家的权重因子后，玩家满意度与“真实感”双双飙升。
   - **未加约束的模拟**：未发布的职场喜剧广告策略会上，一路调情的两名 NPC 当着全体同事的面在会议中途直接发生性关系。原因既有缺少“公开场合/职场亲密行为属严重违规”的社会规则，也源于模拟突破了叙事边界。最终在《Blood & Laurels》中采用**逐场景约束（scene-by-scene constraints）**，明定每场戏允许谁死亡、离场或发生亲密行为（同时说明《Dwarf Fortress》全员团灭与《Sims 3》无门浴室饿死在纯沙盒中则无需如此限制）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“Description / Realization / Creation”三分法对接 `sim-tiers.mjs` 分层模拟**：项目目标从白石镇+5 村 754 人扩展到九省 31 郡百万级人口，此前 `feat/s2-n1` 未接 `server-plugin/rules/sim/sim-tiers.mjs` 导致 754 人推进需 10.5s/天。可按模拟层级匹配角色深度：远景/背景人口仅保留轻量化 **Description**（静态/汇总档案），活跃聚落人口用正交维度 **Creation**（驱动经济/生计/作息），仅在玩家同场或高权重事件中触发细粒度 **Realization**，兼顾百万规模性能与贴身活人感。
  2. **把 `world/people/baseline.json` 里的特质升级为“正交 + 机制驱动”的规则原语**：目前如林穗（`npc_hw_linsui`）的性格主要以 `"traits": ["务实"]` 和大段自由文本 `notes` 存在；若只停留在文案层面，反复游玩后就会像 Mr. Brown 最初的华丽台词一样沦为装饰。应借鉴本章四准则，在 `world/ontology/dimensions/*.json` 中定义正交性格/处世维度，并将其映射为通用决策参数（如冲突倾向升级/缓和、借宿/赊账 `creditPolicy` 门槛、分享情报/传闻意愿、紧急时互助/避险权重），让所有 NPC 走同一套规则原语，严格贯彻“不准硬编码特例”。
  3. **落实“因果回溯（Callbacks）”到关系原语，打通北极星的因果可追溯性**：目前 `baseline.json` 中 `trust`、`affection` 仅为裸数值。借鉴 Versu 的 Callback 机制，在规则层变更 NPC 关系时同步记录**来源事件引用与原因参数**（复用 `server-plugin/kernel/handles.mjs` 与事件链），当 NPC 拒绝借厨房、拒绝赊账或主动相助时，无论离线模式还是 LLM 叙述层都能直接点出具体前事（例如“上次按时付清了房钱”或“半夜擅闯过院子”），让“世界内原因”真正有血有肉。
  4. **三层叠加（当前事件 + 关系情绪 + 长期性格）指导结构化输出包**：在纯引擎离线模式下，用轻量 Token 替换（动态称谓——直接盘活 `baseline.json` 里已有的 `aliases`，如按关系切换“林老板/林穗姐/青灯的老板”、简短神态/动作、委婉或强硬的句式框）就能产生潜台词感；开启 LLM 时，把这三层结构化真相直接喂给叙述层，防止 LLM 写出脱离世界状态或“on the nose”的呆板对白。
  5. **渐进式状态与物件表达挂钩**：将 `server-plugin/rules/status/` 与 `body/` 中的饥渴、中毒、疲惫、受伤做成多阶段渐进效果，与 NPC 日常作息（`schedule`）交织演绎，避免“第 6 天全城瞬间渴死”式的粗暴跳变；建筑与物件通过数据表赋予通用互动 Affordance，让 NPC 与玩家共享可操作的场景物件。
  6. **警惕“过度拟真”对玩家交互中心感的伤害（需「产品拍板」）**：《无限原野》强调“世界真实运转、不围着玩家转”，但 Versu 的实测教训表明，完全按现实社交亲疏来写，陌生玩家进酒馆可能会被熟人 NPC 全程冷落并觉得“不够真实”。玩家主动搭话/入场时，规则层是否给玩家适度的社交响应加权（以及在什么条件下坚持冷遇），属于核心体验取舍，标**「产品拍板」**。

- **可复用**
  1. **话题标签驱动的通用对话/传闻串联**：可直接复用于 `world/lore/rumors.json`（已有 `claim`、`truth`、`evidence`、`stance`、`distortion` 字段）与聚落日常闲聊，让不同职业、文化、派系的 NPC 按共同话题标签与自身立场衔接对话，无需为每对 NPC 手写组合脚本。
  2. **关系变动附带原因记录（Callback Record）的数据模式**：可复用项目现有确定性账本/因果事件溯源结构，把“好感/信任变更”当成可追溯的通用事件条目，同时服务于规则判定与离线/LLM 叙述。
  3. **基于身体/情绪状态的轻量表达修饰表 + 现有屏蔽表**：可在不新增外围审查门禁的前提下，利用 `world/` 数据表定义中文语境的状态表达修饰（如醉酒/虚弱/紧张的停顿、重复、叹息），若涉及词素拼接则直接复用已有的 `world/i18n/blocklist.zh.json` 规避屏蔽词，严格遵守“只修现有数据与规则，不增门禁”。

- **不适用/需警惕及理由**
  1. **不适用《Blood & Laurels》的“逐场景脚本约束（Scene-by-scene constraints）”**：该做法建立在“外层有预写分支剧本”的前提之上；而《无限原野》是纯开放沙盒，不存在预写剧本场景，且按场景特例禁止特定角色死亡/离场/亲密会直接违反亮圳“不准硬编码特例分支”红线。应对“未加约束的模拟”（包括公共礼法冲突与**未成年 NPC 不进入恋爱或亲密情节**的永久安全红线），必须通过**世界内通用规则原语与实体数据属性**落地——例如 `world/people/baseline.json` 中已有的 `flags.minor` / `flags.romanceable` 硬约束、`world/lore/family-law.json` 与 `server-plugin/rules/social/` 的礼法/场所/声誉规则——绝不通过逐场景特例脚本，也绝不因此新增一套外围审查门禁层。
  2. **警惕 Versu 式“过度泛化”，戒除先造万能社交大框架的冲动**：Versu 试图一套社交引擎通吃两种题材结果水土不服；《无限原野》前期已有“先写 35 卷宏大底层与 64 个规则模块、却长期只有 2 个可执行动作”的深刻教训。当前绝不应先去抽象一套“跨题材万能对话/性格演绎平台”，而应围绕白石镇+5 村当前垂直切片最核心的日常动作（交易、借宿、打听、赊账、传闻、劳作/求生）先把几条最关键的正交性格轴与因果回溯跑通、玩爽。
  3. **不适用全量微观文法展开对话**：Emily Short 明确指出《The Mary Jane of Tomorrow》那种逐词逐标点文法展开在大体量项目里会迅速失控；《无限原野》本就在通过 `SLIM-1B` 给臃肿的治理与外围代码瘦身，离线叙述只需抓牢少量高杠杆的结构化槽位（称谓、关系态度、因果前事），绝不把工程精力耗在维护庞大对话文法树上。

---

## Part IV 卷首导言：IV: The Procedural Future（程序化的未来）[PDF pp. 248–249 / 书 pp. 229–230]

> 注：PDF p. 248 / 书 p. 229 为全书第四部分（Part IV）的卷首总导言（编者未单独署名）；PDF p. 249 / 书 p. 230 为空白页。

### 1. 本章具体在讲什么

本页是全书最后一部分 **Part IV: The Procedural Future** 的开篇定调短文，共三段：
1. **领域现状与未决争议**：指出尽管游戏与软件做程序化互动体验已有数十年，但在成书之际（2017 年），该领域潜力仍处于婴儿期；关卡生成与聊天机器人虽已常见，但设计师仍在争论“真正令人满意的故事能否被程序生成”以及“玩家一旦察觉内容出自机器，其体验价值是否会改变”。
2. **领域天生抗拒一刀切，引出第四部分主题**：总结全书前几部分的感受——即便局限在游戏设计内部，程序生成也是极度多元的领域，仿佛天生抗拒泛化规律；并预告第四部分将融合**科学家**与**艺术家**双重视角，探讨**如何谈论生成器、测试生成器、分类与量化生成器的属性、挑选特定算法，乃至生成游戏本身与“生成器的生成器”**。
3. **面向范式转移的工具箱定位**：承认难以预测下一个引爆主流讨论的颠覆者是什么，但强调第四部分提供的分析与度量工具，必将是实现下一轮范式跃迁不可或缺的基石。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **程序生成潜力仍处早期，叙事生成与“机器署名效应”仍是核心争议** `[PDF p. 248 / 书 p. 229]`
   - 原话：*“Designers debate whether satisfying stories can be truly generated, or whether a player’s perception of content as machine authored changes its value.”*
   - 要点：玩家对“机器生成”的心理预期本身就会影响内容价值判断，而高质量程序叙事至今是高难度前沿命题。
2. **程序生成天生抗拒过度泛化** `[PDF p. 248 / 书 p. 229]`
   - 原话：*“procedural generation is a diverse field even within the confines of game design, as if it resists generalities by nature.”*
   - 要点：呼应第 21 章的“过度泛化陷阱”——没有放之四海而皆准的万能生成公式，必须结合具体题材与问题选用合适工具。
3. **走向成熟的关键在于“可讨论、可测试、可量化”的方法论工具** `[PDF p. 248 / 书 p. 229]`
   - 原话：*“How we talk about generators, test them, categorize and quantify their properties, select specific algorithms, or even generate games and generators themselves is all touched on here.”*
   - 要点：无论是科学家还是艺术家视角，生成器不能只靠拍脑袋调参，需要清晰的词汇体系、测试手段与量化特征评估。

---

### 3. 书里给的具体做法、步骤与案例

本页为卷首导言，未展开具体代码或算法步骤，而是给出第四部分（Ch. 22 起）的方法论路线图，列明五类将要展开的实践方向：
1. 建立描述与讨论生成器的共同语言（How we talk about generators）；
2. 测试生成器输出空间的方法（Test them）；
3. 对生成器属性进行分类与量化评估（Categorize and quantify their properties）；
4. 面向具体问题挑选特定算法（Select specific algorithms）；
5. 元生成探索：程序化生成完整游戏，甚至生成生成器本身（Generate games and generators themselves）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

- **可借鉴**
  1. **用“生成器分布测试”思路替代脆弱的逐行死断言**：项目当前痛点之一是 700+ 测试文件中存在大量脆弱单测与旧验收测试（近 35 次合并有 17 次被迫改旧验收测试，甚至出现按 bug 误差反算断言的假绿）。第四部分预告的“如何测试和量化生成器属性”（如统计白石镇 754 人多日运行后的存活率、饮水/口粮覆盖率、经济守恒与物价分布）正适合用于替代脆弱的微观硬编码断言，直接盯住真实游玩结果与宏观健康指标。
  2. **正视“机器署名效应”，靠规则因果保真赢得玩家信任**：当玩家知道文字出自程序或 LLM 时，一旦发现前后矛盾或假大空，信任会立刻崩塌；《无限原野》坚持“规则引擎唯一真相 + 钱物守恒 + 因果可追溯”，恰恰是抵消“机器生成廉价感”的最硬护城河。

- **可复用**
  1. **将生成器评估聚焦在已有的真实仿真验证与 E2E 游玩切片上**：在现有 `tests/e2e/vertical-slice-smoke.test.mjs` 与引擎确定性重放（`saveDigest`）的基础上，用轻量化多日仿真抽样直接观测 `server-plugin/rules/gen/`（人口/聚落生成）与经济/生存循环的真实表现，作为后续精读 Ch. 22–27 时的直接落脚点。

- **不适用/需警惕及理由**
  1. **绝不可借“测试与量化生成器”之名新造官僚门禁或审查层**：严守亮圳 2026-11-29 硬规矩——**只许删和修，不新增门禁或审查层**。项目 `tools/accept/` 曾膨胀到 5.9 万行（远超 1.4 万行游戏本体）且正在执行 `SLIM-1B` 瘦身，因此借鉴第四部分的生成器评估工具时，只能用来**替换/精简**低价值脆弱测试、辅助开发者看清真实游玩问题，绝不可搭成新的静态门禁或审批流程。
  2. **不适用“生成游戏本身/元生成器”等学术前沿方向**：《无限原野》当前最紧迫的任务是把白石镇+5 村的可玩垂直切片做扎实、跑流畅，绝不需要追逐“生成器的生成器”这类过度抽象的元架构研究。

---

<!-- unit:u14 pages:250-269 -->

# 《Procedural Generation in Game Design》逐页精读 —— u14（Ch.22–23，PDF pp. 250–269 / 书 pp. 231–250）

> **版本核验**：CRC Press 2017 第 1 版完整版。本单元涵盖第 22 章（Gillian Smith，PDF pp. 250–263 / 书 pp. 231–244）与第 23 章（Kepa Auwae，PDF pp. 264–269 / 书 pp. 245–250），全文完整可读；仅第 22 章 PDF p.255–256 两处数学公式在 PDF 文本提取中排版散裂（正文文字已给出完整公式含义，下文已如实注明），其余文字与图注均无缺页。

---

## 第 22 章：理解生成物（Chapter 22: Understanding the Generated）

- **作者**：Gillian Smith（Independent）
- **页码范围**：PDF pp. 250–263 / 书 pp. 231–244

### 1. 本章具体在讲什么

本章针对程序化内容生成（PCG）中最容易被忽视的环节——**如何在整体层面评估与理解一个生成器**——给出了一套可自动化运行的“表现力范围分析（Expressive Range Analysis）”方法论。全章以作者团队开发的类马里奥 2D 平台跳跃关卡生成器 **Launchpad** 为贯穿案例，按如下六段脉络展开：

1. **引言：从“看单个产出”转向“质检整个潜在内容空间”**（PDF p.250 / 书 p.231）：指出开发者很容易只靠反复按“生成”按钮、肉眼抽查几个样例来判断生成器成败；但只要生成器不是为了只产出唯一成品，开发者真正造出来的就是一整片潜在内容空间，必须对“系统可能吐出的每一件内容”做整体质量评估，识别肉眼看不出的偏向。
2. **表现力范围与生成空间（Expressive Range and Generative Spaces）**（PDF p.251 / 书 p.232）：将生成器比喻为特定领域的“迷你设计师（minidesigners）”，正式区分“生成空间（单个固定代码+参数实例的产出集合）”与“表现力范围（多个生成空间的集合）”，并提出肉眼抽查无法回答的核心问题：产出到底有多不同？是否存在偏置？看到的几个样例是代表全局还是碰巧落在角落？
3. **生成物的质量与指标形式化（Qualities of the Generated）**（PDF pp.252–257 / 书 pp.233–238）：
   - **四类质量分类（Types of Qualities）**：拓扑性（Topological）、体验性（Experiential）、美学性（Aesthetic）、语义性（Semantic）。
   - **样例与形式化（Formalizing Qualities into Metrics）**：以 Launchpad 的**线性度（Linearity）**与**宽容度（Leniency）**为例，演示如何把模糊的设计直觉翻译成可快速计算的 `[0, 1]` 数值指标，同时坦承指标必然有信息损失。
   - **指标 vs. 需求（Metrics versus Requirements）**：辨析生成-测试（generate-and-test）或优化式生成器里预先编码的约束条件，与事后用于洞察涌现特性的分析指标之间的差异。
4. **生成器的质量（Qualities of the Generator）**（PDF pp.257–258 / 书 pp.238–239）：将每个生成物映射到由 $n$ 个指标张成的 $n$ 维生成空间，提出评估生成器本身的四个维度：**多样性（Variety）**、**无意偏见（Unintentional bias）**、**响应性（Responsiveness）**、**内容家族（Content families）**。
5. **可视化表现力范围（Visualizing Expressive Range）**（PDF pp.258–262 / 书 pp.239–243）：介绍两种核心可视化手段——**热力直方图（Histograms）**（及多指标替代方案箱线图 box-and-whiskers）与**基于距离的聚类（Distance-Based Clustering）**——并展示如何靠并排对比多组参数热力图，抓出肉眼玩几千关才能发觉的频率偏置。
6. **结论与参考文献（Conclusion & References）**（PDF pp.262–263 / 书 pp.243–244）：权衡开发/维护开销与双重收益（设计师看清玩家能看到和**看不到**什么；开发者把生成空间突变当作 Bug 追踪器），并列出 3 篇核心文献（Smith et al. 2011 Launchpad；Canossa & Smith 2015 关卡指标；Horn et al. 2014 Mario AI 对比评估）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **生成系统的质检对象不是单件成品，而是整片潜在内容空间** `[PDF p.250 / 书 p.231]`
   - 原话：*"As makers of generative systems, we are making entire spaces of potential content that a player or viewer or other designer may need to interact with. Instead of needing to do quality assurance on handcrafted content, we need to do it for every potential piece of content that could come out of the software we create."*
   - 要点：肉眼按“生成”键抽查（eyeballing）只看到冰山一角，无法判断系统整体产出倾向、质量下限和隐性偏置。

2. **生成器是自带风格与怪癖的“迷你设计师”，对数据与算法高度敏感** `[PDF p.251 / 书 p.232]`
   - 原话：*"Generators are like little minidesigners who operate in a very specific domain. They have their own style and quirks and strengths and weaknesses. A generator's style is highly sensitive to the data and algorithms we employ in their creation."*
   - 要点：理解生成器“风格”及其随玩家/设计师输入的变化，是生成器设计的核心环节。

3. **严格区分“生成空间（Generative Space）”与“表现力范围（Expressive Range）”** `[PDF p.251 / 书 p.232]`
   - 定义：固定一套参数与固定代码库的单次实例化所对应的潜在内容集合叫**生成空间**；改一个输入参数或一行代码，就创造出一个新的生成空间。整个系统所有潜在生成空间的集合构成**表现力范围**。
   - 警告：哪怕系统能产出成千上百万个“唯一（unique）”内容，也不等于它们彼此差异显著或分布均匀；小样本人工抽查答不了这些问题，全量人工查看则成本过高（prohibitively expensive）。

4. **生成物质量的四大维度（无放之四海而皆准的单一指标集，但有四类通用切角）** `[PDF p.252 / 书 p.233]`
   - 改编自 Canossa & Smith (2015)（Ref. 2）：
     - **拓扑性（Topological）**：剥离美术皮囊后的底层结构（关卡的环路、分支；故事的长度、叙事弧形状）。
     - **体验性（Experiential）**：玩家如何交互与体验（移动节奏感、难度估计、解谜题的合理答案数量、期望玩家采用的策略及其表征）。
     - **美学性（Aesthetic）**：视听艺术品质（色板、冷暖色比例、对比度与视觉显著性 salience）。
     - **语义性（Semantic）**：超越纯玩法的现实世界语义（例如角色捏人器从服装库生成造型时，有多少看起来偏男性化或女性化）。

5. **指标形式化的实用主义原则：不必追求“好玩/美/难度”的完美数学定义，但要计算高效且清醒认知其盲区** `[PDF p.254 / 书 p.235]`
   - 原话：*"In any formalization of some aesthetic quality into a numerical score, there will be some aspect of that quality that is not fully captured—and that's okay! Our goal here isn't to come up with the perfect mathematical definition of fun or beauty or difficulty. Instead, we want to come up with some formal expression that gives us insight into a very specific quality we care about."*
   - 操作要求：指标通常定义在或归一化到 `[0, 1]` 区间以便横向比较；且**必须计算高效**，因为每次评估生成空间都要在海量样本上批量执行。解读结果时必须牢记数学公式与模糊直觉之间的信息落差。

6. **分析指标（Metrics）≠ 生成器内置需求（Requirements）** `[PDF pp.256–257 / 书 pp.237–238]`
   - 原话：*"understanding the emergent qualities of what is created involves examining features that aren't necessarily already encoded in the generator."*
   - 要点：如果生成器本身用生成-测试或优化算法，固然可以统计“命中预设约束的频率”；但真正理解**涌现品质**，要看那些**没有被直接写进生成器约束里**的特征。只有当你后来确认希望所有产出都满足某个指标区间时，才考虑把该指标移入适应度函数（fitness function）。

7. **评估生成器本身的四大维度** `[PDF pp.257–258 / 书 pp.238–239]`
   - **多样性（Variety）**：不是笼统说“高/低”，而是**刻画（characterize）**在哪些维度上覆盖广、在哪些维度上贫乏（例如色板多样性高，但风险回报比多样性低）。
   - **无意偏见（Unintentional bias）**：分布是否均匀一致，是否存在某些区域产出极密、某些区域近乎为零（如生成角色穿女性化服饰的概率）；偏见未必一定有害，但上线前必须知情。
   - **响应性（Responsiveness）**：单参数或数据源改动后，生成空间如何发生不可预见的涌现偏移。
   - **内容家族（Content families）**：无论是有意雕琢还是算法副产品，生成器总会聚出若干彼此相似、与其他类别相距甚远的风格簇。

8. **可视化取舍与“频率偏置”盲区警告** `[PDF pp.258–261 / 书 pp.239–242]`
   - 2D 热力直方图直观展示密度分布与盲区，但一次只能切 2D 剖面；需要同时看很多指标时，可用**箱线图（box-and-whiskers diagram）**（Ref. 3）换取均值、中位数、标准差概览及版本间快速对比，代价是丢失空间具体形状 `[PDF pp.258–259 / 书 pp.239–240]`。
   - 频率偏置警示：当不同参数覆盖的**总范围大致相同**、但**落点频率悬殊**时，手工按“生成”玩几关完全察觉不到差异，往往要手玩并记录几千关才能隐约感到不对，唯有多组热力图并排对比才能一眼揪出 `[PDF pp.260–261 / 书 pp.241–242]`。

9. **距离聚类的泛用准则** `[PDF p.262 / 书 p.243]`
   - 原话：*"Any function that can compare two pieces of generated content and return a number that is small if they are similar and large if they are dissimilar will do!"*
   - 要点：高维空间可做聚类，前期实现成本更高，但能追踪内容家族随开发演进的规模与性质变化。

10. **投入产出与双重角色价值** `[PDF p.262 / 书 p.243]`
    - 坦承构建和维护指标与可视化属于额外研发开销（additional development overhead），但同时赋能两类人：**设计师**看清玩家会看到什么、**绝不会看到**什么；**开发者**把生成空间的剧烈跳变当作 **Bug 追踪手段**，理解微小改动引发的涌现连锁反应。

> **原文勘误与文本提取说明**：
> - `PDF p.253 / 书 p.234` 描述图 22.1 三张关卡时原文写 *"The first two levels in Figure 22.1 have high linearity, as they follow a straight line; the second has medium linearity."* ——原书此处存在轻微笔误（前半句说前两关高线性，后半句又说第二关中等线性，应为指代顺序微误），精读按原书忠实记录。
> - `PDF p.255 / 书 p.236` 与 `PDF p.256 / 书 p.237` 的两处数学公式在 PDF 文本层出现符号散裂（`linearity = − = ∑p n exp y y n 1` 与 `leniency leniency = ( ) = ∑e n e n 1`），据紧邻英文正文完整还原为下文公式。

---

### 3. 书里给的具体做法、步骤与案例

#### 完整操作步骤（四步闭环）
1. **挑出关注的质量维度**：结合领域，从拓扑、体验、美学、语义四类中选出想观察的涌现特征（不限于生成器已有约束）。
2. **形式化为轻量数值指标**：为每个质量设计计算快的评分算法，并定义在或归一化到 `[0, 1]` 区间；记录公式忽略了哪些因素（caveats）。
3. **批量采样生成并打分**：固定一套代码与参数，批量生成海量样本（案例中为 **10,000 关**），计算每个样本的各项指标，必要时按全样本最小/最大值归一化到 `[0, 1]`。
4. **可视化与横向对比**：
   - 2D 指标切片 → 绘**密度热力直方图**，跨多组参数配置（small multiples）或跨代码版本并排对比；
   - 多指标概览 → 绘**箱线图**；
   - 高维结构家族 → 定义样本间距离函数（如编辑距离或指标欧氏距离），做**聚类视图 + 簇内样例浏览器**。

#### 贯穿案例：Launchpad 2D 平台关卡生成器
- **系统设定** `[PDF p.251, 256–257 / 书 p.232, 237–238]`：支持静态平台、移动平台、深渊缺口（gaps）、弹簧（springs）、平台巡逻敌人、砸地机关（stompers）。内部用**生成-测试**满足设计师指定的**操作节奏（rhythm）**参数（长度 length、类型 type、密度 density，对应玩家手柄按键的快/慢、规整/不规整节拍）。
- **两个形式化指标示例** `[PDF pp.252–256 / 书 pp.233–237]`（另提及备选指标：**密度 Density**［美学］、**风险回报比 Risk–reward ratio**［体验］）：
  1. **线性度（Linearity，拓扑性）**：取每个平台中点做线性回归得最佳拟合直线，计算每个平台实际高度 $y$ 与拟合期望高度 $y_{\text{exp}}$ 绝对差均值：
     $$\text{linearity} = \frac{\sum_{p=1}^{n} |y - y_{\text{exp}}|}{n}$$
     再跨所有生成关卡做 min-max 缩放到 `[0, 1]`（值越大离直线越远）。**明确盲区**：只反映贴合直线的程度，不区分平地、上坡还是下坡（如需区分，另建回归斜率指标）。
  2. **宽容度（Leniency，体验性）**：基于设计直觉为 7 类障碍赋分（死亡风险越低分越高）：

     | 宽容度分值 | 关卡元素（Launchpad 7 类主要障碍） | 设计直觉依据 |
     | :---: | :--- | :--- |
     | `0.0` | 缺口（Gaps）、敌人（enemies）、高空坠落（long falls） | 失败即死，实测最难交互 |
     | `0.25` | 弹簧（Springs）、砸地机关（stompers） | 风险较高但次于即死障碍 |
     | `0.75` | 移动平台（Moving platforms） | 较宽容 |
     | `1.0` | 无缺口平台跳跃（Jumps without a gap） | 即使操作难也绝不致死 |

     全关取均值：
     $$\text{leniency} = \frac{\sum_{e=1}^{n} \text{leniency}(e)}{n}$$
     **明确盲区**：未考虑障碍的先后顺序与密集连发（例如连续 3 次跳深渊比分散的 3 次更致命）。

- **可视化实测发现（图 22.1–22.4）**：
  - **图 22.1** `[PDF p.253 / 书 p.234]`：三张拉远全览的 Launchpad 关卡，直观看高/中线性度与高/低宽容度差异。
  - **图 22.2** `[PDF p.259 / 书 p.240]`：单一参数配置 `5 regular medium`（5 秒中等密度节奏段+休息平台，规整节拍）下 10,000 关的 2D 热力图。暴露明显双峰偏置：集中产出“高非线性+中宽容度”和“高线性+中宽容度”两类关卡；宽容度集中在 `0.2–0.6`，**永远不会产出极高宽容度关卡**。
  - **图 22.3** `[PDF pp.260–261 / 书 pp.241–242]`：所有节奏参数组合的热力图矩阵。并排对比揭露隐性偏置：**规整节奏（regular rhythms）把系统强烈推向高线性关卡；而短摇摆节拍（short swing-beat rhythms）突然释放出宽容度上更大的多样性**。
  - **图 22.4** `[PDF pp.261–262 / 书 pp.242–243]`：聚类分析工具截图。左上方彩色矩形面积正比于簇内关卡数量、颜色表征相似度，选中某一矩形后下方滚动展示簇内具体关卡（图中选中簇是一族“向上倾斜且含大量砸地机关”的关卡）。距离计算既可用关卡段之间的**编辑距离（edit distance）**（将 A 变成 B 所需编辑步数），也可用生成空间里的**欧氏距离（Euclidean distance）**。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用批量分布体检打破“抽查一两个样本”的盲区**：《无限原野》现有 `server-plugin/rules/gen/`（`residents.mjs`、`sample.mjs`、`materialize.mjs`、`worldgen-writeback.mjs`）与 `server-plugin/rules/place/`（`heightfield.mjs`、`region-bake.mjs`），当前首片区 754 人、未来目标是九省 31 郡百万人口。只盯 `loc_hw`（河湾村）或 `npc_hw_linsui`（林穗）几个手写样例，完全看不出全图群体性失衡——此前 `feat/s2-n1` 第 6 天全城渴死（60+ 种食饮缺 `material`）正是典型的“局部能跑、整体分布崩坏”。
2. **区分“硬规则校验”与“涌现体验指标”**：引擎已有双分录守恒（`economy/ledger.mjs`）、确定性重放（`saveDigest`）和区格冲突拒收（`E-GRID-SEED-SAME-CELL`）等内置约束，但这不等于世界运转健康。需要观测的是**未写进约束的涌现结果**：多日推进下不同聚落饥渴率/存活率、物价是否发散、人口职业与财富分布是否塌缩成单一形态。
3. **坚持“不完美但算得快”的轻量诊断思维**：Smith 明确反对追求完美数学定义。项目曾因 35 卷先期设计过度求全、推进 754 人耗 10.5s/天、云全量跑 50–90 分钟而丧失迭代手感；分析指标只要能秒级暴露分布异常（如改完 `rules/body/`、`rules/economy/`、`world/rules/` 后的“响应性”跳变），就是高性价比的 Bug 雷达。

#### 可复用
1. **直接复用四类质量框架做按需运行的离线“世界体检”视角**：
   - **拓扑性**：检查 `world/geo/locations.json`、`routes.json` 与 `region-bake.mjs` 产出的聚落连通度、孤岛点、跨点移动耗时分布；
   - **体验性**：在接入真实可玩动作与 `sim-tiers.mjs` 后，统计多日模拟中玩家与 NPC 的存活率、饥渴/贫困告警比例、各类动作可触发频次（而非只测 `act_choose_origin`/`act_wait`）；
   - **美学/叙事密度**：统计单日可观测世界事件密度（避免全是死寂白板日或刷屏灾难日）；
   - **语义性**：检查 `residents.mjs` / `sample.mjs` 产出人口的年龄、职业、经济分层分布，以及未成年标签（`flags.minor` / `romanceable`）与屏蔽词表（`world/i18n/blocklist.zh.json`）在生成空间的实际落点。
2. **复用箱线图/终端分箱直方图 + 确定性种子对比**：无需做复杂图形界面，直接利用 `kernel/det-math.mjs` 确定性随机，对多个种子或改参数前后的世界切片输出分位数/分箱统计（类似图 22.3 的多组参数并排对照），直观观察 `weather.mjs`、`price.mjs`、`body.mjs` 调参的响应性。

#### 不适用/需警惕及理由
1. **严禁把 Expressive Range 指标做成新的 `tools/accept/` 强制门禁或 CI 审查层**（严守亮圳 2026-11-29 红线：**只许删和修，不新增门禁或审查层**，且不干预正在跑的 `SLIM-1B`）：本项目曾因 6.2 万行治理/验收工具反噬 1.4 万行游戏本体、67% 提交未碰游戏代码而陷入官僚泥潭。任何分布观测只能是**开发者/设计师按需运行的轻量自查脚本或修 Bug 时的临时诊断**，绝不可硬化成新的拦截门槛、扫描类或豁免名单。
2. **不能机械照搬“动辄生成 10,000 次全量样本”**：Launchpad 生成一个 2D 关卡只需毫秒，而《无限原野》完整 754 人推进一天曾耗 10.5s。在未修好 `sim-tiers.mjs` 与计算热点前强跑海量全量模拟只会复刻 50–90 分钟慢反馈灾难；应优先修通性能并用小样本多切片/局部规则采样替代。
3. **警惕把分布均匀当目标、或拿统计指标替代真实游玩验收（须「产品拍板」）**：Smith 提醒偏置未必有害——在修仙世界里，边陲小村本就物资匮乏、高阶修士本就稀少、灾年本就会出现价格飙升。哪些分布偏向属于“预期世界风味”，哪些算“数值崩坏 Bug”，需要**产品拍板**；且绝不能重演近 35 次合并中 17 次改旧测试、甚至按 Bug 误差反算断言的假绿，最终仍以真实游玩验收为准。

---

## 第 23 章：内容工具案例研究（Chapter 23: Content Tools Case Study）

- **作者**：Kepa Auwae（Rocketcat Games）
- **页码范围**：PDF pp. 264–269 / 书 pp. 245–250

### 1. 本章具体在讲什么

本章是一篇高度务实的工程工具复盘：Rocketcat Games 如何在制作 ***Wayward Souls***（及其后续新作）时，打造一套**既能把手工设计的精彩瞬间嵌入程序化关卡、又能让手工房间本身受生成器影响而不显重复**的内容生产管线。全章分四段展开：

1. **问题背景与五大工具目标**（PDF pp.264–266 / 书 pp.245–247）：受 *Dungeon Crawl: Stone Soup* 与 *Spelunky* 启发，总结手工模块化房间编辑器的 5 项设计目标（易可视化、条件嵌套元素、加减法塑形几何、易扩展触发脚本、新人低学习成本）；同时交代了从 *Wayward Souls*（手工模块化房间 + 极短程序化走廊）演进到新作（纯代码生成开阔空间 + 镶嵌大量多变手工模块，“两全其美”）的架构升级，以及**放弃自研 Web 瓦片编辑器、改用 Photoshop/GIMP + 解析器**的真实踩坑教训。
2. **系统总览（System Overview）**（PDF pp.266–267 / 书 pp.247–248）：完整说明数据流——像素代表瓦片、颜色通过独立调色板映射瓦片类型；多层 PSD 文件经 Web 解析器转为瓦片数据存入服务器 **SQLite** 数据库，所有开发者与测试员的测试包**立即可用**；并详列“**图层名即脚本（layer name scripting）**”支持的 5 种可叠加控制语义。
3. **单房间四步生成实例（Example Room）**（PDF pp.267–269 / 书 pp.248–250）：配图 23.3–23.7，完整演示同一个简单方形基础房间，如何依次叠加（1）基础几何层、（2）东侧接入走廊时才生效的入口与墙体凹槽改造层、（3a/3b）互斥单选随机元素组（大柱子 vs. 另一套装饰与西侧备用门）、（4）按楼层区域参数填充的怪物 AI 层，最终让同一模板在同一层复用多次也各不相同，并给出“用已用栈（stack）防重复”的扩展技巧。
4. **泛化收尾**（PDF p.269 / 书 pp.250）：指出这套“通用工具分层编辑 + 条件叠层”范式不局限于地牢房间，凡是游戏支持的细节、兴趣点（POI）与戏份段落（set pieces）都能装进去，大幅降低团队协作门槛并抬升整体品质。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **手工元素与程序化生成的双赢难题：既要打破重复感，又要防止手工块自身变成重复模板** `[PDF p.264 / 书 p.245]`
   - 原话：*"handcrafted elements can create memorable moments in procedural levels and break player-perceived patterns. But how do you support the creation of those moments, so that they are influenced nicely by the generator, and prevent them from becoming repetitive themselves?"*
   - 要点：如果手工房间一成不变，玩家见两次就会识破；必须让手工模块内部同样受程序化条件与概率驱动。

2. **内容工具的五大工程目标（以团队协作与低门槛为核心）** `[PDF pp.264–265 / 书 pp.245–246]`
   - **易可视化（Easy visualization）**：策划先搭好利于战斗/探索的白盒房间，美术直接打开同一个文件做视觉精修；远胜在纯文本里手敲 ASCII 瓦片。
   - **条件元素与嵌套概率（Conditional elements / Nested random chances）**：一个改动依赖另一改动是否发生（如先概率放柱子，再基于柱子概率放周围装饰与正面火把），靠嵌套概率组合出庞大变体空间。
   - **加减法同时塑形几何（Shaping room geometry by both addition and subtraction）**：不仅往里加东西，也按条件或概率开新门、打通走廊、挖掉墙块，使同一房间一局见多次也面貌迥异。
   - **易于扩展脚本（Easy further scripting）**：支持对话触发器、过线关门/开门、伏击遭遇、过场等事件。
   - **新人极低学习门槛（Easy to learn for new people）**：新策划不必花大把时间啃复杂文本格式才能做模块化内容。

3. **“两全其美（Best of both worlds）”的混合关卡形态** `[PDF p.265 / 书 p.246]`
   - 原话：*"This approach is the best of both worlds. You get freeform generated spaces to explore and maneuver in, punctuated by a large amount of varied handcrafted modular geometry."*
   - 演进对比：*Wayward Souls* 以手工房间为主、程序化部分只是短走廊；新作反过来把模块化房间嵌入更纯粹的代码生成自由空间中。

4. **反例教训：定制编辑器扛不住复杂度时，果断借用成熟通用工具** `[PDF p.266 / 书 p.247]`
   - 原话：*"In our previous games, we used a web-based tile level editor, but over time, we found it was too cumbersome for more complex cases. We had way too many things in Wayward Souls. Tile types, decorations, monsters, and other entities would be too much to track. The main tool we ended up using was Photoshop/GIMP."*
   - 要点：不要为了面子死磕自研重型编辑器；借助成熟软件（Photoshop/GIMP）自带的图层开关、画笔与可视化能力，自己只写轻量解析器。

5. **极短验证闭环：解析入库后测试包立即可玩** `[PDF p.266 / 书 p.247]`
   - 原话：*"This would then be assessable in the test build of the game, instantly, for all developers and testers."*
   - 要点：PSD → Web 解析器 → 服务器 SQLite → 所有研发与测试的测试包实时拉取生效，极大压缩创作与试玩之间的摩擦。

6. **“图层名即脚本”的声明式组合设计（且多种指令可在同一图层叠加兼容）** `[PDF pp.266–267 / 书 pp.247–248]`
   - 关键机制：把原本需要写代码或写复杂配置的条件逻辑，直接编码在图层名称里，且同一图层可同时叠加多种规则（如实体类型 + 概率 + 分组 + 依赖关系）。

7. **用“已用条件层栈”进一步消除单局重复** `[PDF p.269 / 书 p.250]`
   - 原话：*"If you really wanted to avoid duplicates, you could also track which by chance conditional layers get used, and put them on a stack that isn't used twice."*
   - 要点：当同一模板在一层被插入多次时，记录已抽中的条件变体层不再复用，就能低成本保证不撞脸。

---

### 3. 书里给的具体做法、步骤与案例

#### 工具链与数据管线架构（System Overview）
- **编码映射** `[PDF p.266 / 书 p.247]`：
  - 图像中 **1 像素 = 1 瓦片**；
  - 像素颜色 = 瓦片种类，由独立的**调色板文件（palette file）**维护颜色到具体瓦片类型的映射。
- **处理管线（图 23.2：待处理的分层 PSD 文件）** `[PDF p.266 / 书 p.247]`：
  - 设计师/美术在 Photoshop/GIMP 中编辑分层 `.psd` 文件（可随时显隐图层预览不同组合） → 上传至 **Web 解析器（web-based parser）** → 全部图层转换为瓦片数据存入服务器 **SQLite 数据库** → 全体开发与测试人员在测试版中**即时生效**。
- **图层名脚本支持的 5 种核心原语** `[PDF pp.266–267 / 书 pp.247–248]`（可在同一图层组合使用）：
  1. **实体标记**：把该层像素解释为实体而非地形瓦片（指定怪物、可破坏家具、火把、门、大型美术物件等）。
  2. **生成概率**：设定该图层生效的百分比概率。
  3. **互斥单选组（Pick-from-one group）**：多个图层共享同一组名时，游戏从中只挑一个（如 3 选 1）；设置不同组名则每组各自独立挑一个。
  4. **父子依赖关联（Layer association）**：图层 B 关联图层 A，只有当 A 生成时 B 才有机会生成（例如：墙体本身 50% 概率生成，墙上的火把依赖该墙且再有 50% 概率生成）。
  5. **不可见触发器（Invisible triggers）**：该层绘制的像素成为玩家踩踏触发的隐形区域，并调用图层名指定的脚本函数（例如越过警戒线 → 关闭房间所有门 → 分波刷怪 → 清完后开门）。

#### 具体案例演练：一个模块化房间的四步组装（图 23.3–23.7）
1. **第 1 步：基础几何（Geometry，图 23.3）** `[PDF p.267 / 书 p.248]`
   - 极简大方形底图，后续一切触发的图层都覆盖画在它之上。
   - 中央两个浅色像素 = 可用道具候选生成点；四角 = 大型可破坏装饰候选点；较暗像素 = 可踩踏且战斗中可打碎的地面物件候选点。
2. **第 2 步：拓扑条件入口层（Entry，图 23.4）** `[PDF pp.267–268 / 书 pp.248–249]`
   - 设定为**仅当东侧有走廊接入房间时才生效**。
   - 不仅在东侧开门，还同步添加装饰生成点，并将一部分墙向外扩、另一部分墙向内缩，在右上角塑出一个浅壁龛（典型**加法+减法几何塑形**）。
3. **第 3a 步：随机元素变体 A（Random elements，图 23.5）** `[PDF p.268 / 书 p.249]`
   - 从 3 个候选的互斥单选组（pick-from-one group）中抽中“柱子组”，进而在房内生成 3 根大柱子。
4. **第 3b 步：随机元素变体 B（Random elements，图 23.6，图注排在 PDF p.269 / 书 p.250）** `[PDF pp.268–269 / 书 pp.249–250]`
   - 同一个基础房间抽中另一互斥组：不放柱子，改为随机挑选新的装饰组合，并在西墙偏上位置新增一个可选门洞生成点。
5. **第 4 步：AI/怪物填充（Artificial intelligence，图 23.7）** `[PDF p.269 / 书 p.250]`
   - 最后由游戏依据当前地牢区域与楼层参数投放怪物。图 23.7 左右对比展示同一个基础房间在两组不同条件组合下呈现的截然不同的实战格局。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“程序化基底 + 条件叠层的手工原型”破解全手写数据爆炸**：《无限原野》当前已显现严重的手写膨胀——仅首片区域 `world/people/baseline.json` 就达 15.5 万行、`world/geo/building-classes.json` 近 2000 行，`world/geo/start-buildings.json` 里河湾村 19 栋手写建筑连面积、层数、墙厚、房间角色都因“设定未给”全留 `null` 等人工逐栋补全。未来扩展到九省 31 郡百万人口时，纯手写绝无可能，纯随机又会失去修仙烟火气。借鉴 Rocketcat 的“两全其美”：手工只精雕**可复用的原型模块**（建筑形制 `bldform_*`、设施类型 `fac_*`、聚落功能组合、人物/偶遇原型），再用条件叠层与嵌套概率嫁接到程序化地理/人口基底（`heightfield.mjs`、`region-bake.mjs`、`rules/gen/materialize.mjs`）上，既省海量人工又防千村一面。
2. **拒绝过早造重型定制编辑器，死守“通用格式 + 秒级进游试玩”闭环**：Rocketcat 砍掉自研 Web 关卡编辑器、退回成熟软件 + 轻量解析器 + SQLite 测试包即时可读的教训，直接呼应《无限原野》“工具/治理曾膨胀到 6.2 万行却跑不动完整游玩闭环”的痛点。项目不需要新造重型可视化世界编辑器，只需修顺现有 `world/` JSON 数据表 → `server-plugin/rules/load/` 挂载 → `tools/host/serve.mjs` 本地宿主的加载链路，让改完世界数据后在 473 行极简 `client/` 里**秒级进游验证**。
3. **“加法+减法塑形”与“已用变体栈”直接适用于文字 RPG 的地点/聚落防重复**：相邻五个村子如果共享同一套农村建筑原型（如 `bldform_river_house`），只要根据地形与周边条件做增减（临河叠出渡口/水位刻痕、靠山叠出采药架、无水路则减掉码头），并对同郡内已抽中的特色变体用栈去重，就能以极小数据表撑出高度真实的九省风貌。

#### 可复用
1. **五种组合原语可直接数据化沉淀进 `world/` 模板表（严格遵守“不准硬编码”红线）**：
   - **基础原型层**：建筑形制/设施基础属性（如默认面积区间、层数、房间角色，补齐 `start-buildings.json` 与 `building-classes.json` 中靠逐栋硬填补不完的结构缺口）；
   - **概率叠层（`chance`）**：由 `kernel/det-math.mjs` 确定性求值，保证 `saveDigest` 逐字节重放一致；
   - **互斥单选组（`pickOneGroup`）**：如某类村落在“旧磨坊/染坊/苇席作坊”特色设施组中择一，或在酒馆风味层中择一；
   - **条件/依赖叠层（`when` / `requires`）**：直接复用现有内核表达式求值器 `server-plugin/kernel/rx.mjs`（例如“东侧连水路”或“父层已生成酒馆”才叠加特定设施与物件），**零新增引擎特例代码**；
   - **已用变体去重表**：在区域烘焙或实体化（`rules/gen/materialize.mjs`、`place/region-bake.mjs`）时记录同父区域已抽用的模板变体，防相邻地点撞车。

#### 不适用/需警惕及理由
1. **像素/PSD 图像驱动不适用于《无限原野》的文字模拟底座**：*Wayward Souls* 是 2D 动作地牢，核心是瓦片碰撞与战斗走位，像素色板天然高效；《无限原野》核心是公里级地理区格、双分录经济、人际关系与日程动作，强行引入图片/PSD 管线反而制造无谓转换成本。应只取其**“条件叠层组合 + 成熟通用工具 + 秒级进游”**的架构精髓，坚持以结构化数据表为单一真源。
2. **警惕“图层名里挂载任意脚本函数”破坏“规则引擎是唯一真相”与“不准硬编码”红线**：Auwae 案例允许隐形触发层直接指定自定义脚本函数（如踩线锁门刷波次怪）。在《无限原野》中，绝不能允许某个建筑或地点的数据模板去挂专属硬编码动作或特例分支（例如为青灯酒馆单独写一套触发代码）；所有地点交互与后果都必须经由通用原语（`rules/act/`、`rules/economy/`、`rx.mjs`）统一结算。
3. **手工锚点与程序化叠层的边界须「产品拍板」**：首片试玩区（河湾村 `loc_hw` 与白石镇 5 村）里，哪些核心人物/地标必须 100% 固定手写以保住开局辨识度，哪些属性（如 `start-buildings.json` 目前大量为 `null` 的面积/层数/墙厚/房间配置）允许改用原型+条件叠层自动补全，以及其余 30 郡的手工/程序化配比，属于世界观与制作口径抉择，需由**产品拍板**。
4. **绝不借“内容工具”之名再建一套独立审查/转换门禁层**：严守亮圳 2026-11-29 硬规矩（只许删和修，不新增门禁或审查层），任何模板组合能力都只应修进/复用现有的 `rules/load/`、`rules/gen/` 与 `world/` 数据流，不另起新工具链与新卡点。

---

<!-- unit:u15 pages:270-289 -->

## 第 24 章：Automated Game Tuning（自动化游戏调参）
> **作者**：Aaron Isaksen（NYU Game Innovation Lab）  
> **页码范围**：`[PDF p.270–283 / 书 p.251–264]`

### 1. 本章具体在讲什么
本章介绍了一套面向普通游戏程序员与设计师、**不需要高深计算机学位或复杂数学背景**的“自动化游戏调参（Automated Game Tuning）”与游戏空间探索方法。作者以自己作为游戏设计师时手工调参极度耗时的痛点切入，提出用**模拟人类误差的非学习型 AI**反复运行无头（headless）游戏仿真，通过统计最终得分直方图与生存分析来量化不同参数组合（即“游戏变体 / game variants”）的难度，从而辅助设计师定位目标难度、识别参数间耦合关系，甚至通过计算创造力发现意想不到的新玩法变体。

全章结构清晰，按实际工作流分为引言、五步实施流程、结论与致谢：
- **引言 `[PDF p.270–272 / 书 p.251–253]`**：界定“游戏变体”概念，剖析手工调参的三大困境（多参数组合爆炸、设计师与测试员熟练后丧失新手视角的“专家盲区”、难以跳出局部最优尝试大跨度创意），给出整体探索闭环（Figure 24.1）并预告研究论文地址（`game.engineering.nyu.edu/exploring-game-space`）。
- **Step 1: Set Parameters（设定可调参数）`[PDF p.272–273 / 书 p.253–254]`**：选定规则简洁、商业成功且参数数量适中的 *Flappy Bird* 作为案例，列出全部可调物理与关卡参数（Figure 24.2），说明静态参数游戏与动态增速游戏（如 *Canabalt*）的适用性。
- **Step 2: Generate the Game Level（生成关卡）`[PDF p.274 / 书 p.255]`**：展示不同参数集生成的关卡差异（Figure 24.3），强调**每次 AI 仿真都必须重新随机生成关卡**，以消除单一随机布局带来的数据伪影。
- **Step 3: Simulate the Game（仿真游玩）`[PDF p.274–277 / 书 p.255–258]`**：阐述“玩家建模（player modeling）”核心方法——先写一个简单快速的完美操作 AI，再通过人类运动误差模型（时间精度正态分布 + 每秒操作次数上限）刻意“降级”它以模拟新手到高手；强调**仿真 AI 绝对不能学习**，并设置目标分数上限（如 20 分）防止简单变体无限运行；无头仿真下 10,000 局仅需约 1 秒。
- **Step 4: Analyze the Data（分析数据）`[PDF p.277–279 / 书 p.258–260]`**：介绍用最终得分直方图（含分箱 bin 技巧）对比变体难易（Figure 24.6），说明论文使用生存分析（survival analysis）、工程实践中可直接用中位数或均值替代，并将游戏变体划分为**不可能游戏、可玩游戏、琐碎游戏**三类。
- **Step 5: Visualize the Data and Make Adjustments（可视化数据并调优）`[PDF p.280–282 / 书 p.261–263]`**：演示单参数灵敏度曲线（Figure 24.7）、双参数耦合点图（Figure 24.8）、基于优化器的目标难度搜索（Figure 24.9）以及探索性计算创造力（发现“Frisbee Bird”变体，Figure 24.10）。
- **Conclusion & Acknowledgments `[PDF p.282–283 / 书 p.263–264]`**：重申该工具可用 Excel 或简单 Python 分析、旨在**增强而非替代真人测试**，指出 AI 无法保证与人类对难度的感受完全一致，最后致谢合作者及 *Flappy Bird* 作者 Dong Nguyen。

---

### 2. 核心观点、原则与原话要点（附页码）
1. **手感往往来自调参而非精确物理 `[PDF p.270 / 书 p.251]`**  
   - 原话：*"getting Mario’s jump to feel right is more about adjusting parameters than coding accurate physics."*  
   - 要点：每一组独特的参数组合都定义一个新的“游戏变体（game variant）”，直接决定了游戏内什么可能发生、手感如何、好玩与否以及难度高低。
2. **工具必须面向普通游戏程序员，低数学门槛 `[PDF p.270, 282 / 书 p.251, 263]`**  
   - 要点：不需要高阶 CS 学位、复杂统计库或深厚数学功底，只要是合格的游戏程序员就能实现，数据分析用 Excel 或简单 Python 即可完成。
3. **参数空间组合爆炸，手工盲调无法穷举 `[PDF p.271 / 书 p.252]`**  
   - 要点：当游戏有成百上千个独立旋钮可同时调节时，传统“估测玩家水平→调参→试玩→访谈/观察/埋点→改参”的循环极度耗时，且设计师很难知道该拧哪个旋钮。
4. **专家盲区（熟练度漂移）原则 `[PDF p.271 / 书 p.252]`**  
   - 原话：*"when a designer and playtesters become experts at the game, they can lose perspective on how it is experienced by new players."*  
   - 要点：设计师与测试者反复游玩后会越玩越强，不知不觉把游戏调成只适合老手的难度，导致对新手过难或晦涩；因此系统必须具备**可调节的水平参数**，同时覆盖低水平与高水平玩家。
5. **算法不怕暂时失败，能跳出局部设计陷阱 `[PDF p.271 / 书 p.252]`**  
   - 原话：*"Algorithms, on the other hand, don’t get frustrated with temporarily bad results and are willing to keep searching until they find something else worth investigating."*  
   - 要点：长期深耕某款游戏的设计师往往不敢动参数（因为小改经常把游戏改坏，需要同时大改多个参数才能落入新的可行区）；算法不受挫败感影响，能跨过“坏区”找到意想不到的好变体。
6. **核心诀窍：做“会像人一样犯错的简单 AI”，而不是“完美冠军 AI” `[PDF p.271, 274–275 / 书 p.252, 255–256]`**  
   - 原话：*"The trick here is to use an AI that doesn’t try to play the game perfectly, but that makes the kinds of errors that humans make."* / *"we ultimately care about how humans perform, not the AIs."*  
   - 要点：不要一提游戏 AI 就想着做无敌玩家；从简单 AI 起步，仅在必要时加复杂度。只要能正确预测新手、中级、高级人类玩家的相对难度感知即达标。
7. **无需猜测拧哪个旋钮，用快速试错测因果 `[PDF p.272 / 书 p.253]`**  
   - 要点：不必凭直觉猜“改哪个参数会变难/变易”，直接让计算机尝试不同设定并高速反馈变化效果。
8. **每次仿真必须生成新随机关卡，防止布局伪影 `[PDF p.274 / 书 p.255]`**  
   - 要点：即使参数不变，也绝不能在同一个随机关卡布局上反复跑仿真——例如某段随机生成的管道高度恰好齐平会人为拉低该段难度；每次重新生成才能把随机布局噪声平均掉。
9. **基础完美 AI 的合格标准 `[PDF p.275 / 书 p.256]`**  
   - 要点：无论采用自写简单规则、A* 还是蒙特卡洛树搜索（MCTS），降级前的“理想 AI”都应在可解关卡上表现极佳，**主要只在真正无解的关卡（如管道缝隙小于鸟体）上失败**。
10. **人类动作技能误差的两大主因与速度-精度权衡（含脚注说明）`[PDF p.275–276 / 书 p.256–257]`**  
    - 要点：动作游戏难度主要由**时间精度（precision）**和**每秒操作次数上限（actions per second）**决定；两者参数可通过一次人类用户实验测出并在不同游戏间复用。文中提及**速度-精度权衡（speed–accuracy trade-off）**（反应时间越短越不准）与**疲劳（fatigue）**，但在简化模型中均先忽略以保持实用性。  
    - **脚注要点 `[PDF p.275 / 书 p.256, footnote *]`**：作者实际也对“突发事件反应时间（reaction time to an unexpected event）”建过模，但发现影响不大，故本章略去，详情见论文。
11. **红线原则：仿真 AI 绝对不能学习或进步 `[PDF p.276–277 / 书 p.257–258]`**  
    - 原话：*"it’s important that the AIs we are using here don’t learn or improve. If you make a change and the scores increase, you just made the game easier for the AIs."*  
    - 要点：真人测试员玩完变体 A 再玩变体 B 时成绩变好，你分不清是变体 B 更简单还是测试员练熟了；不学习的 AI 是一把**稳定可复用的标尺**。
12. **必须设置截断目标分数以防无限仿真 `[PDF p.277 / 书 p.258]`**  
    - 要点：像 *Flappy Bird* 理论上无尽，真人会疲劳分心而终结，但 AI 在极简变体里会永不坠机；设定上限分（如 20 分）及时中止既防卡死又能暴露“琐碎游戏”的尖峰。
13. **游戏变体三分法：不可能 / 可玩 / 琐碎 `[PDF p.279 / 书 p.260]`**  
    - **不可能游戏（Impossible games）**：无论水平多高都玩不成（均值极低、无高分）；必须先用“零误差完美玩家”筛选剔除。  
    - **可玩游戏（Playable games）**：部分玩家能成功但难以满分，直方图展现各分数段概率，均值/中位数越高越简单。  
    - **琐碎游戏（Trivial games）**：只要正常操作几乎人人都能打到截断上限，直方图在目标上限分处出现明显**尖峰（spike）**，提示游戏可能过于简单。
14. **最终定位警告：增强而非替代真人测试 `[PDF p.282–283 / 书 p.263–264]`**  
    - 原话：*"The ultimate goal here is not to replace human testers, but to enhance your game testing with AIs that can reliably play at different skill levels."* / *"there is no guarantee that AIs will agree with humans about how difficult the game is."*  
    - 要点：AI 找不出人类玩家能发现的同类问题，也无法保证与人类主观难度完全一致；它的核心价值是快速提供“改参后变难了还是变易了”的方向信号，大幅提速开发迭代。
15. **版面/OCR 说明 `[PDF p.282 / 书 p.263]`**：Figure 24.9 图注原文中 `´ indicates impossible games` 的 `´` 系印刷/OCR 识别符号偏差，对应图中的叉号（`×`）。

---

### 3. 书里给的具体做法、步骤与案例
1. **整体自动化调参闭环（Figure 24.1）`[PDF p.272 / 书 p.253]`**  
   `选定参数组合` → `生成关卡` → `AI 仿真游玩` → `记录得分到直方图`（循环重复 $N$ 次）→ `分析得分分布（生存分析/中位数）` → `输出难度值（如 d=.372 "medium"）` → 导向三种应用之一：**搜索独特变体** / **采样可视化** / **优化至指定目标难度** → `探索新参数组合`（按需循环）。
2. **案例：*Flappy Bird* 的完整参数化（Step 1, Figure 24.2）`[PDF p.272–273 / 书 p.253–254]`**  
   列出全部 9 组（10 个符号）可调参数，在合理区间内变动即可生成同规则下的全部变体：  
   - `ps`：管道水平间距（pipe separation）  
   - `pw`：管道宽度（pipe width）  
   - `bw`, `bh`：鸟的宽与高（bird size）  
   - `pg`：管道上下缝隙（pipe gap）  
   - `lr`：相邻管道缝隙高度变化范围（pipe gap location range；值越大上下折返距离越长、越难）  
   - `j`：振翅跳跃初速度（jump velocity）  
   - `H`：世界高度（world height）  
   - `v`：鸟的水平飞行速度（bird velocity）  
   - `g`：重力（gravity）  
   - *扩展案例*：同一套方法也已应用于随进程加速的跑酷游戏 **Canabalt** `[PDF p.273 / 书 p.254]`。
3. **人类误差建模与快速前瞻仿真代码实现（Step 3, Figures 24.4–24.5）`[PDF p.274–277 / 书 p.255–258]`**  
   - **理想 AI 逻辑**：盯着下一个管道，在下管道顶端略上方设定目标高度线（Figure 24.3 中的水平线），鸟一跌破该线立即振翅。  
   - **前瞻预测实现**：每一帧在后台以**无图形渲染副本（headless copy）**极速空跑游戏循环，算出多少 tick 后鸟会跌破理想高度线得到理想振翅时刻 $t$（耗时 `< 1 ms`）。  
   - **注入时间精度误差**：向 $t$ 叠加高斯/正态分布随机数（如示例用 ~30 ms 标准差，用户实验实测范围 $\sigma_p = 35.9\text{ ms}$ 至 $61.1\text{ ms}$；调宽钟形曲线即降低 AI 水平）。特别提醒 Unity、C#、JavaScript 无内置高斯随机数函数，需引入外部库或自写实现。跳早（$t-\epsilon$）撞上管、跳晚（$t+\epsilon$）撞下管（Figure 24.5）。  
   - **注入操作频率上限**：用户实验测得人类平均点击上限为 **7.7 次/秒（约每 130 ms 一次）**；若距上次振翅不足 130 ms，强制把 $t$ 推迟到至少 130 ms 后。  
   - **性能与样本量**：目标截断分设为 **20 分**；每组参数跑 **10,000 次**无头仿真，在 *Flappy Bird* 上仅耗约 **1 秒**。对于更重型的游戏，可通过**关闭图形渲染**和**调低目标截断分**来提速。
4. **得分直方图与统计判读（Step 4, Figure 24.6）`[PDF p.277–279 / 书 p.258–260]`**  
   - 将所有局最终得分存入数组，计数（分数范围大时先分箱 **bins**，例如 0–50 归入一箱）并除以总局数得到概率直方图。  
   - 四种典型图形判读（Figure 24.6）：  
     - `(a)` 开局即难：0 分概率最高（~0.5），随分数单调陡降；  
     - `(b)` 灰线比黑线更易：低分概率下降、高分概率上升；  
     - `(c)` 先易后难：呈拱形（低分概率低、中等分概率高、高分概率低）；  
     - `(d)` 灰线比黑线更难：低分概率整体抬升。  
   - 论文使用**生存分析（survival analysis）**刻画玩家持续推进时的存活率衰减；实际工程可直接取直方图的**中位数（median）或均值（mean）**。并用“完美零误差 AI 能否高频到达目标分”前置剔除不可能游戏。
5. **多维可视化与涌现变体发现（Step 5, Figures 24.7–24.10）`[PDF p.280–282 / 书 p.261–263]`**  
   - **单参数灵敏度折线图（Figure 24.7）**：固定其余参数为原版值，仅变动 `pipe gap`（20–30），按不同精度标准差绘制多条难度曲线——缝隙越宽全员越易，精度越差（线色越浅）同一配置越难。  
   - **双参数耦合点图（Figure 24.8）**：同时绘制 `j`（跳跃初速度）与 `g`（重力），圆点大小与饱和度代表难度。清晰显示出左上“撞天花板不可能区”、右下“撞地板不可能区”，以及中间斜向“**可玩走廊**”（含原版 *Flappy Bird*）——沿走廊向右上同时增大 `j` 与 `g`，上下运动越快、所需反应越快、难度从 Easier → Medium → Harder 递增。  
   - **优化器定向搜索与探索性计算创造力（Figures 24.9–24.10）**：  
     - Figure 24.9：散点图搜索逼近指定目标难度的参数组合（标注不可玩叉点与接近度）。  
     - **意外发现案例——“Frisbee Bird（飞盘鸟）”（Figure 24.10）**：允许优化器同时放开全部参数并搜寻“尽可能不同于已知版本且人类可玩”的变体，系统自动生成了一个**宽而扁的鸟，水平速度极快但垂直速度很慢，需要短促连点后长距离滑翔漂浮**的变体——完全沿用原版规则与机制，却诞生了截然不同的手感与玩法体验。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“无头高速模拟 + 生存分布直方图”替代盲调与静态门禁，直击真实系统断层**：  
   《无限原野》曾出现 `feat/s2-n1` 推进 754 人耗 10.5s/天且第 6 天全城渴死（60+ 种食饮缺 `material` 且未接 `sim-tiers.mjs`）的严重系统 bug。借鉴本章思路，利用项目规则引擎与前端 `client/` 完全解耦的优势（`server-plugin/index.mjs` 直接可无头调用），做多天无头仿真，统计 754 人的存活天数、余钱、饥渴度直方图，一眼就能看清世界是否落入“不可能开局（全城暴毙）”或“琐碎开局（全员无感躺赢）”。
2. **区分“完美/理性代理”与“普通/易犯错代理”，且仿真代理保持不学习**：  
   排查白石镇开局数值（`server-plugin/rules/body/body.mjs` 代谢、`rules/economy/endow.mjs` 初始禀赋、`rules/economy/price.mjs` 物价）时，先跑“理性生存代理”验证世界是否在规则与数据上**可解**（若理性代理也渴死，直接暴露数据/规则缺口而非单纯偏难），再跑“有限信息/新手代理”看普通玩家体验；且代理不学习，配合 `kernel/det-math.mjs` 确定性引擎，能稳定比较两次改参是变难还是变易。
3. **关注成对耦合参数的“可存活走廊”而非孤立拧单个旋钮**：  
   修仙民生世界里，`body/body.mjs` 每日饮水热量消耗与 `economy/endow.mjs`、`economy/valuation.mjs` 日薪/粮价、以及 `sim/sim-tiers.mjs` 分层步长强耦合。借鉴 Figure 24.8 的耦合走廊思维，调数时应联立看“消耗速率 vs 供给/收入速率”的平衡带，防止修活了饥渴却引爆通胀或破产。

#### 可复用
1. **多随机种子去伪影（Step 2）直接复用到 `server-plugin/rules/gen/` 验证**：  
   调优白石镇+5 村（`rules/gen/materialize.mjs`、`residents.mjs`、`sample.mjs`）或未来全规模九省 31 郡参数时，绝不盯单一种子过拟合断言（避免重蹈“近 35 次合并 17 次改旧测、按 bug 误差反算断言假绿”的覆辙），而是跑多组确定性种子观察中位数与最坏分位。
2. **“无头仿真 + 固定天数截断 + 直方图/中位数统计”轻量脚手架**：  
   不引入重型统计/ML 依赖，直接复用在现有的 `tests/e2e/vertical-slice-smoke.test.mjs` 修复或开发者本地调参脚本中：跑满例如 30 游戏天（截断上限），输出 754 人存活率、食物/水消耗、双分录账本（`rules/economy/ledger.mjs`）守恒状态，快速定位性能瓶颈（如 10.5s/天）与生态崩塌点。

#### 不适用/需警惕及理由
1. **动作游戏的人类微操误差模型（$\sigma_p = 35.9\text{–}61.1\text{ ms}$、7.7 次/秒上限）完全不适用**：  
   《无限原野》是文字 RPG / 模拟修仙世界，不存在毫秒级按键微操；玩家的“不完美”体现在信息不完整、对修仙/经济规律的误判、短期贪婪与长期规划失衡上，不能照搬物理延迟的高斯噪声模型。
2. **高维优化器盲搜“Frisbee Bird 式怪胎变体”不适用于本项目**：  
   首先，当前 754 人推进速度尚待接通 `sim-tiers.mjs` 优化，跑不起上万次全参数搜索；其次，本项目的九省 31 郡参数具有严格的世界观与常识约束（季节气候 `time_env/`、人体代谢 `body/`、粮价米斗 `economy/`），不能让优化器为了凑难度值把参数拧成违背生活常识的畸形数值。
3. **严守亮圳红线（2026-11-29）：绝不新增门禁或审查层，且 AI 不能替代真人试玩**：  
   本章结论已明确警告 AI 无法替代人类测试员。结合项目“治理/验收工具曾高达 6.2 万行反噬 1.4 万行游戏本体”的教训及**只许删和修，不新增门禁或审查层**硬规矩，**严禁**将自动化调参或生存直方图做成新的 `tools/accept/` 强制门禁或新检测器（也不干预正在跑的 `SLIM-1B`）；它只能用于**修现有 E2E 冒烟或开发者主动调参**，最终可玩性必须以真实游玩验收为准。
4. **【产品拍板】目标生存难度与开局容错边界**：  
   自动化仿真只能告诉你改完参数后“变难了”还是“变易了”，无法决定《无限原野》不同出身（流民/农家/散修等）究竟应追求偏硬核求生还是偏宽松自由沙盒，也无法决定是否提供难度档位——这需要亮圳「产品拍板」。

---

## 第 25 章：Generating Rules（生成规则）
> **作者**：Dr. Michael Cook（Independent）  
> **页码范围**：`[PDF p.284–289 / 书 p.265–269]`（注：`[PDF p.289]` 为无正文与无印刷页码的空白页）

### 1. 本章具体在讲什么
本章探讨程序化内容生成（PCG）中最罕见、最前沿也最具挑战性的领域——**生成游戏规则本身（Generating Rules）**。作者指出，相比常见的地牢生成和少见的剧情生成，规则生成之所以极少出现，是因为规则过于基础、难以模板化表达且极难测试。随后，作者给出了一套极简可上手的三步实验配方：先从参数组合起步，再把规则拆解为可拼接的微型语言构件（对象 + 效果），进而用**领域知识约束（规则语言设计 + 静态启发式）**和**极简随机代理试玩（Random Agent）**筛除坏规则，最后鼓励开发者在这片尚无定式的空白领域大胆试验。

全章结构分为四部分：
- **引言 `[PDF p.284–285 / 书 p.265–266]`**：按常见程度排列 PCG 门类（地牢 → 剧情 → 规则），通过 *Sokoban* 与儿童捉迷藏（hide-and-go-seek）对比规则在游戏中的两种截然不同的定位，并深入剖析规则生成罕见的三大原因（动摇设计愿景、难以表示、难以测试）。
- **Mix and Match（混搭拼接）`[PDF p.285–286 / 书 p.266–267]`**：给出由浅入深的规则构造路线——从打包现有平衡参数做变体（以三消 *match-3* 为例），进阶到免写代码的微型规则语言（以“碰撞规则”为例），重点提出**对象命名去角色化（中性命名）**、**扩展双向效果与更多触发事件**、以及**纳入“看似无用”的对象（地板、背景、UI）以防输出过于可预测**。
- **Game Design 101（游戏设计基础入系统）`[PDF p.286–288 / 书 p.267–269]`**：指出纯随机拼规则大多难玩甚至不可玩，展示如何分三层把人类设计知识注入系统：（1）通过规则语言的边界隐式约束；（2）编写静态启发式法则（heuristics）；（3）动态自动试玩——对比前沿高门槛的通用游戏博弈（GGP）与最务实的**“最笨随机代理（random agent）”**方案，展示如何用 10 次随机试玩数据写出行为级启发式。
- **Throwing Out the Rulebook（抛开陈规）`[PDF p.288 / 书 p.269]`**：总结本章“构件 + 过滤启发式 + 随机试玩代理”的基础配方，指出从发明新国际象棋变体到全自动游戏设计师都仍处于早期探索阶段，激励读者动手尝试前人未试过的新点子。（`[PDF p.289]` 为空白页。）

---

### 2. 核心观点、原则与原话要点（附页码）
1. **规则在游戏中的两种截然不同定位 `[PDF p.284 / 书 p.265]`**  
   - **完全定义型**：如推箱子（*Sokoban*）——只能推不能拉、全推上目标点即胜，改规则就彻底改变了游戏形式。  
   - **启发/自由表达空间型**：如儿童捉迷藏（*hide-and-go-seek*）——规则只是创意游玩的起手式，玩家会根据场景、参与者和意图随时自行微调。
2. **规则生成极其罕见的三大根本原因 `[PDF p.284–285 / 书 p.265–266]`**  
   - **过于基础**：设计师对游戏愿景通常很明确，大改规则可能彻底毁掉原定愿景。  
   - **极难表示（representation）**：规则不像地牢或任务能塞进整齐模板，往往是“为表达特定创意而写的一次性独特可执行代码（*unique bits of executable code that we wrote once to express a certain idea*）”。  
   - **极难测试（testing）**：地牢有死胡同或略无聊不算末日，尚可修补；但**规则集坏了会让整个游戏完全不可玩**，连人类设计师自己都很难一眼看出规则坏了。
3. **循序渐进的起点：先参数列表，再微型规则语言 `[PDF p.285 / 书 p.266]`**  
   - 要点：很多不同游戏（如大量 *match-3* 变体）本质只差几个参数微调。把已有平衡参数打包成列表即可生成微调变体；再往深一步则是设计无需写代码的简单规则语言。
4. **核心建模原则：对象列表必须中性命名，解耦“实体”与“玩法角色” `[PDF p.285–286 / 书 p.266–267]`**  
   - 原话：*"The list of game objects won’t have things like 'enemy' or 'health' in it, though. Instead, it should be more general descriptions like 'turtle' or 'mushroom,' because we won’t know what’s an enemy or what heals the player until after the rules have been fixed!"*  
   - 要点：在规则确定之前，你不知道谁是敌人、谁能回血；先用“乌龟/蘑菇”这类中性的物理/外观描述建模，再让规则赋予其玩法意义。
5. **反可预测原则：把“看似无用/无聊的东西”也放进规则对象池 `[PDF p.286 / 书 p.267]`**  
   - 原话：*"If you only put predictable things into a system like this, you’re likely to only get predictable things out the other end."*  
   - 要点：别只把显而易见的游戏实体放进碰撞表，把**地板、背景物件甚至用户界面（UI）**都加进去，才能产生真正出人意料的规则涌现。
6. **设计规则语言本身就是在编码游戏设计知识 `[PDF p.286–287 / 书 p.267–268]`**  
   - 要点：你挑出哪些对象和哪些效果纳入语言，本身就隐含了设计师的判断——例如你不会允许它乱改音乐音量、屏幕分辨率、直接改内存或删除玩家电脑文件。
7. **极简静态启发式威力巨大，但静态读规则无法替代试玩 `[PDF p.287 / 书 p.268]`**  
   - 原话：*"Even a basic one like 'Can the player do anything?' can cut out a huge percentage of bad ruleset designs."* / *"you can’t tell what a game will be like just by looking at all the rules written down—that’s why people playtest their games"*  
   - 要点：像“玩家能不能做任何事？”或三消类“至少有一条消块规则”这类普适经验法则（heuristics）能砍掉大片废规则，但单看静态规则文本永远无法真正知道游戏玩起来怎么样。
8. **务实替代方案：用“最笨的随机代理”代替高难度的通用游戏博弈（GGP）`[PDF p.287–288 / 书 p.268–269]`**  
   - 原话：*"Instead of using the cleverest AI possible to play our games and test them, what we can do instead is use the stupidest approach possible, and get our games played entirely randomly by a system that has no idea what it’s doing."*  
   - 要点：研究界正重金投入通用游戏博弈（General Game Playing, GGP），让 AI 快速学懂陌生规则，但独立开发者不必自研前沿 AI；**随机代理代表了玩法的“最坏情况基线（worst-case scenario）”**，哪怕傻到毫无策略，只要跑 10 局采数据，就比光盯着静态规则强出一大截。
9. **领域尚无定式，鼓励动手探索 `[PDF p.285, 288 / 书 p.266, 269]`**  
   - 要点：规则生成仍是广阔的未开垦地带，没有公认的最佳实践，全新的游戏乃至全新游戏类型正等待被发现。
10. **空白页说明 `[PDF p.289]`**：本页为空白页，无正文内容与印刷页码。

---

### 3. 书里给的具体做法、步骤与案例
1. **做法一：参数打包变体（最简起步）`[PDF p.285 / 书 p.266]`**  
   - 将游戏中原本用于平衡的各类参数（玩家移动方式、过关所需工作量、难度系数等）收拢进同一张参数列表，为列表生成新值即可得到微调后的新变体（类比市面上各式微调的 *match-3* 游戏）。
2. **做法二：构建“对象 + 效果”微型碰撞规则语言 `[PDF p.285–286 / 书 p.266–267]`**  
   - **准备两张表**：  
     - 中性对象表（如 `turtle`、`mushroom`，进而扩展到 `floor`、`background objects`、`user interface`）；  
     - 通用效果表（将既有代码中的常规事件拆成独立原语：如 `gain score`、`player dies`、`get power-up`）。  
   - **生成与翻译**：生成器随机挑 `2 个对象类型 + 1 个效果` 组成一条碰撞规则；游戏代码侧通过分发逻辑检查每个构件并将其路由到预写好的底层效果代码。  
   - **三类扩展维度**：  
     1. **双效果碰撞**：从 1 个效果扩成 2 个效果，分别作用于碰撞双方——例如实现 *PAC-MAN* 幽灵那样“一方杀死另一方而自身存活”，或效果只作用于单方；  
     2. **更多事件触发器**：除碰撞外，增加“物体离开屏幕时”、“按下键盘按键时”等规则类型；  
     3. **非常规对象入池**：把地板、背景、UI 放进对象池激发非预期玩法。
3. **做法三：静态启发式过滤（Static Heuristics）`[PDF p.287 / 书 p.268]`**  
   - 案例 1（*Candy Crush* 类消除游戏）：硬性规定规则集中**至少存在一条销毁方块（destroys blocks）的规则**，否则立即废弃重生成。  
   - 案例 2（通用底线）：检查“**玩家到底能不能执行任何有效操作（Can the player do anything?）**”，直接过滤掉大量无交互死规则。
4. **做法四：10 局随机代理试玩 + 行为启发式诊断 `[PDF p.287–288 / 书 p.268–269]`**  
   - 让一个完全随机操作的代理在生成的规则集上连跑 **10 次**，全程记录关键指标：是否通关、何时得分、碰到了哪些物体、是否死亡及耗时。  
   - **正反诊断案例（类 *PAC-MAN* 游戏）**：如果 10 个毫无章法的随机代理**全部一次没死**，或者**全部在 3 秒内通关**，即可判定规则集存在明显问题，进而基于这些试玩采样编写更精准的行为级启发式过滤坏规则。
5. **全章极简基础配方总结 `[PDF p.288 / 书 p.269]`**  
   `可拼接规则构件（building blocks）` + `过滤坏点子的经验启发式（guidelines/heuristics）` + `随机代理自动试玩（random player）`；并顺带提及前人已有从“发明新国际象棋玩法”到“全自动游戏设计师”的各类实验。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用“中性本体对象 + 通用效果原语”的数据化规则表，直击亮圳“不准硬编码”红线**：  
   Cook 指出规则难以扩展的根源是写死的一次性代码，解法是拆成中性对象 + 通用原语并在引擎层统一分发。这与《无限原野》的 `world/ontology/dimensions/*.json`、`world/actions/core.json`、`world/rules/` 以及 `server-plugin/kernel/rx.mjs` + `server-plugin/rules/load/rx-compile.mjs` 架构理念高度吻合：  
   - 不要给物品贴死单一玩法角色标签（如写死“某物只能吃/只能卖”），而应靠维度数据（`material`、营养、可燃性、价值等）让通用规则自然推导它能吃、能卖、能烧——白石镇曾因 60+ 种食饮缺 `material` 导致全城渴死，正是中性数据维度未补齐的直接后果。  
   - 解决 `world/actions/core.json` 一度只有 2 个动作、大量 `E-ACT-WRITER-NOT-READY` 桩的问题，必须落到补通通用原语写入器，让各类世界动作在数据层拼装，而非按单一意图写特例分支。
2. **“把地板/背景/看似无用的对象也纳入规则交互”契合“世界上最自由的文字 RPG”北极星**：  
   只要地形地貌（`rules/place/`）、节气天气（`rules/time_env/`）、土地房产控制（`rules/social/holdings.mjs`、`control.mjs`）和装束物品（`rules/social/outfit.mjs`、`rules/item/`）都能作为统一原语的交互对象，玩家想到的合理举动就能在世界规则内自然成立或给出世界内原因，而不必为每个脑洞单独写特例。
3. **用“最笨的随机合法动作代理（10 局）”做低成本真实游玩冒烟探测**：  
   无需等 LLM 或复杂规划 AI，把一个纯随机挑选合法 `act` 的代理跑上 10 局，直接检验本章提出的两个致命基线问题：（1）`Can the player do anything?`（当前 `world/actions/core.json` 到底能不能走出真实可玩循环）；（2）是不是几步就撞 `E-ACT-WRITER-NOT-READY`、账本失衡或瞬间全城暴毙。

#### 可复用
1. **直接复用现有“数据表 + `rx.mjs` 求值 + 原语分发”链路（只修不造新层）**：  
   不必新建另一套 DSL；重点是把现有 `server-plugin/rules/act/` 中的未就绪写入桩修通、清理 0 生产调用孤岛，并借鉴本章“碰撞/交互可带双效果（施动者与受动者各自生效）”的思路，确保交易、劳作、移交、斗法等主客体双向后果统一经 `kernel/transaction.mjs` 与 `rules/economy/ledger.mjs` 双分录原子落账，保证守恒与因果可追溯。
2. **将“10 局随机合法动作代理”并入现有 `tests/e2e/vertical-slice-smoke.test.mjs` 的修订中**：  
   在不新增任何新门禁/新检测器目录的前提下，直接利用确定性种子（`det-math.mjs`）在现有垂直切片 E2E 中运行随机合法动作流，同时校验 `saveDigest` 确定性重放与无异常崩溃，用极小代码量提供比数万行静态扫描真实得多的反馈。

#### 不适用/需警惕及理由
1. **在游玩中“随机生成/改写核心世界规则”完全不适用**：  
   《无限原野》的核心北极星是**真实运转、后果可追溯、确定性重放的修仙民生世界**。物理、生理、经济双分录与修仙底律必须稳定一致，玩家才能形成可预期的世界认知；随机拼凑并改写核心世界法则只会破坏世界真实性与可玩性。
2. **严防借“静态规则启发式检查”复辟 `tools/accept/` 门禁官僚化**：  
   本章用静态启发式是因为规则是**机器随机拼的**，废品率极高；而《无限原野》的规则是按设计写入 `world/` 数据表的。必须严守亮圳 2026-11-29 硬规矩（**只许删和修，不新增门禁或审查层**，不干预 `SLIM-1B`），**绝不可**借口“给规则加启发式校验”再去往 `tools/accept/detectors/` 新增静态审查规则。
3. **警惕过度抽象的“万能规则语言”引发新一轮架构漂移**：  
   项目已有“35 卷设计、64 个规则模块却只接通 2 个动作”的前车之鉴。坚持“原语层修复、不硬编码”，但**不要**把这曲解成去发明一套大而全的新元规则语言；一切重构以尽快打通白石镇真实可玩切片为准。
4. **【产品拍板】高阶修仙奇遇/秘境是否引入“局部规则组合变体”**：  
   未来若在修仙秘境、阵法禁制等局部场景中希望让规则构件发生受控组合变化（例如局部禁灵、重力异变、以物易寿等“局部变体”），究竟全部手工录入数据表，还是允许程序化组合预设规则构件，属于中长期玩法边界，需由亮圳「产品拍板」（当前阶段不应提前投入开发）。

---

<!-- unit:u16 pages:290-319 -->

## 第 26 章：Algorithms and Approaches（算法与方法）〔PDF pp.290–319 / 书 pp.271–299；作者：Brian Bucklew，Freehold Games〕

> 说明：PDF p.319 为本章结束后的空白页（无正文、无书页码）。本章配有图 Figure 26.1–26.21，文中含少量原书排版/代码勘误，均已在对应条目中如实标注。

---

### 1. 本章具体在讲什么

本章作者 Brian Bucklew（独立工作室 Freehold Games 成员，《Caves of Qud》开发者之一）把整章定位为**过程生成荒野中的“新手徒步地图”**（first-time hiker's map）——不追求穷尽学术细节，而是提供两样实用工具：第一，让读者无需繁复准备就能立即上手的基础起点；第二，建立一套业内人尽皆知的“地标术语表”。作者同时提醒，这就像国家公园导览手册，只标出最常走的大路；真正有回报的探险，最终在走出步道、钻进荆棘丛之后 `[PDF p.290 / 书 p.271]`。

全章按“从基础随机源 → 2D 连续场 → 一维序列 → 空间填充 → 空间划分 → 组合串联”的清晰工程阶梯，分为 **6 大板块、16 个小节**：

1. **随机数（RANDOM NUMBERS）** `[PDF pp.290–298 / 书 pp.271–279]`
   - **伪随机数生成器（PRNG）**：解释“伪”的含义（从初始种子出发经确定性数学运算递增演进）、同种子同序列的可重复性。
   - **利用可重复序列（Making Use of Repeatable Series）**：阐述三大工程用途——跨机器共享世界与每日/每周挑战、降低联机网络带宽、避免把庞大/无限世界全量存盘（按需重新生成）。
   - **种子与哈希（Seeds and Hashing）**：如何用哈希函数把易记字符串、日期或层级坐标路径压缩为 32 位整型种子，以及加密哈希与高速非加密哈希的取舍。
   - **掷骰子（Rolling Dice）**：`1d6`/`3d6`/`d100` 记法、将 PRNG 映射到闭区间整数与浮点数的写法、单骰均匀分布与多骰钟形分布的差异。
   - **正态分布（Normal Distributions）**：一维/二维/三维高斯分布（Figure 26.1–26.2）、均值与标准差（68.27% / 99.73% 区间）、基础实现公式及 Ziggurat 提速思路。
   - **加权分布（Weighted Distributions）**：用“袋中摸球”比喻解释权重表，并区分“放回抽样”与“不放回抽样（抽完扣权重）”。
2. **高度图（HEIGHTMAPS）** `[PDF pp.298–302 / 书 pp.279–283]`
   - 定义高度图为相邻单元平滑变化的二维网格（Figure 26.3），依次介绍三种主流构造法：
   - **盒式线性滤波器（Box Linear Filters / Box Blur）**：先布峰值种子，再用邻居加权平均多轮扩散平滑。
   - **中点位移法（Midpoint Displacement / Square-Diamond）**：由四角递归生成中心与边中点并指数衰减随机扰动。
   - **Perlin 与 Simplex 噪声（Perlin and Simplex Noise）**：单层“鸡蛋托泡沫垫”特性（Figure 26.4）、多频率/多振幅叠加（八度分层）造山脉与微地形，以及 Simplex 相比 Perlin 的优势、专利限制与 OpenSimplex 开源替代。
3. **序列生成（SEQUENCE GENERATION）** `[PDF pp.302–305 / 书 pp.283–286]`
   - **林氏系统（Lindenmayer Systems / L-Systems）**：字符串重写规则反复迭代产生分形序列，再映射为绘图/生成指令（Figure 26.5）。
   - **马尔可夫链（Markov Chains）**：带概率权重的有向图转移（Figure 26.6），从已有样本统计转移频率反建图（Figure 26.7），以及 1 阶与高阶（如 2 阶）链的概念。
4. **空间填充（FILLING SPACE）** `[PDF pp.305–311 / 书 pp.286–292]`
   - **随机游走（Random Walks）**：1D（Figure 26.8）与 2D（Figure 26.9–26.10）游走、带约束过滤的多次试错法、用于迷宫生成的擦环随机游走（Wilson 算法）。
   - **元胞自动机（Cellular Automata）**：离散网格上的邻域同步状态转移；以康威生命游戏与 2D 洞窟生成（《Caves of Qud》实战，Figure 26.11）为例。
   - **沉降/物理推挤排布（Settling）**：给重叠形状挂简单刚体碰撞体，用物理模拟互相推开直到互不重叠。
   - **王氏砖（Wang Tiles）**：按边色匹配拼接地砖，重点介绍不会产生周期重复图案的**非周期王氏砖**（最少可至 11 块，Figure 26.12–26.13）。
5. **空间划分（PARTITIONING SPACE）** `[PDF pp.312–317 / 书 pp.293–298]`
   - **二叉空间划分（Binary Space Partition, BSP）**：递归切分矩形并在分割墙开门，归纳保证全图连通（《Caves of Qud》遗迹生成，Figure 26.14–26.18）。
   - **沃罗诺伊图（Voronoi Diagrams）**：在连续平面上按距最近种子点划分区域（Figure 26.19），支持不同距离度量及带障碍物变体。
   - **迪杰斯特拉图（Dijkstra Maps）**：离散图上的多源广度优先距离场与分区（《Caves of Qud》洞窟均匀布点案例，Figure 26.20）。
   - **树状图映射（Tree Mapping / Treemaps）**：按目标面积列表将矩形切分为面积成比例的子矩形（Figure 26.21），权衡长宽比与变更稳定性。
6. **融会贯通（PUTTING IT ALL TOGETHER）** `[PDF pp.317–318 / 书 pp.298–299]`
   - 用一个端到端案例——**“生成一座可爱的迷你星系”**——把 3D 正态分布、位置哈希种子、权重表、鼠标悬停实时马尔可夫星名、逐级缩放（星系→行星→Perlin 地形→L-System 城市→BSP 建筑房间→权重表房内物品→马尔可夫便签文字）串成完整的**层次化按需生成管线**。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **基础地图与自我探索的关系** `[PDF p.290 / 书 p.271]`
   - 原话：*"serve as your first-time hiker's map of the most well-worn and pedestrian trails in the vast (and mostly unmapped) wilds of procedural generation"* / *"once you gain confidence and skill, the most rewarding adventure is found among the brambles."*
   - 要点：经典算法只是入门路标和业内共同语言，真正出彩的过程生成作品往往诞生于掌握基础后跳出套路的组合与改造。

2. **伪随机数的确定性本质与顺序敏感性** `[PDF pp.290–292 / 书 pp.271–273]`
   - 原则：PRNG 并非真随机，从同一初始种子出发必然产出完全一致的数列；不同机器仅凭单个种子即可复现整座世界，**前提是所有随机决策按完全相同的顺序执行**（*"as long as those choices are made in the same order"*）`[PDF p.291 / 书 p.272]`。
   - 三大衍生价值：独立玩家共享世界/每日挑战；联机游戏只传极小种子节省带宽；大/无限世界不必全量写盘，重访时凭种子重新生成（如初代 *Elite*）`[PDF pp.291–292 / 书 pp.272–273]`。

3. **种子设计原则：人类可读输入 + 哈希截断 + 游戏优先选快哈希** `[PDF pp.292–293 / 书 pp.273–274]`
   - 原则：非复现场景可用当前时间戳作默认种子；需复现或分享时，不应让玩家记原始 32 位整数（如 `1235100523`），而应接受易记短语（如 `"a magic monkey"`），再用哈希函数映射为 32 位整数 `[PDF p.292 / 书 p.273]`。
   - 数学性质：好哈希对同一输入恒定返回同值，对相近输入（`"watermelon"` vs `"watermelon2"`）输出统计无关，32 位碰撞概率低至 $1/2^{32}$ `[PDF p.292 / 书 p.273]`；且**从统计随机的哈希输出中截取任意子比特段（如 128 位取前 32 位）依然统计随机** `[PDF p.293 / 书 p.274]`。
   - 工程选型：游戏通常不需要 SHA 家族那种密码学强度，优先选用 MD5、xxHash 等高速哈希（原文同时提及 `Murmer`，注：实际常用拼写为 MurmurHash / Murmur）`[PDF p.293 / 书 p.274]`。
   - 复合键局部种子原则：把世界种子与局部路径拼串再哈希（如 `"Worldseed51234 Galaxy 5 Solar System 118"`），即可在不存盘的前提下稳定复现任意局部子世界 `[PDF p.293 / 书 p.274]`。

4. **分布形态决定体验质感：均匀 vs 钟形（正态） vs 加权** `[PDF pp.293–298 / 书 pp.274–279]`
   - 单颗骰子给均匀概率；多颗同面骰相加逼近钟形（正态）曲线，骰子越多越接近正态分布 `[PDF pp.294–295 / 书 pp.275–276]`。
   - 正态分布由均值（峰顶）和标准差（宽度）定义：约 **68.27%** 落在 $\pm 1\sigma$ 内，约 **99.73%** 落在 $\pm 3\sigma$ 内；适用于模拟自然界“中值常见、极端罕见”的变异（1D 属性、2D 植物簇/弹着点、3D 球状星团）`[PDF pp.295–296 / 书 pp.276–277]`。性能敏感时可用 **Ziggurat 算法**替代基础三角对数公式 `[PDF p.296 / 书 p.277]`。
   - 加权分布如“袋中摸球”，支持**放回**（常规权重表）与**不放回**（抽后减权重，防重复抽取）两种模式 `[PDF pp.296–298 / 书 pp.277–279]`。

5. **高度图核心：平滑连续性 + 多尺度叠加 + 开源规避专利** `[PDF pp.298–302 / 书 pp.279–283]`
   - 盒式滤波胜在**可控放置峰值**（先手工或规则放高值点，再迭代模糊扩散，并用权重核控制山丘形状）`[PDF pp.298–299 / 书 pp.279–280]`。
   - 中点位移法逐层递归时，每轮施加的随机扰动幅度需**指数级衰减** `[PDF pp.299–300 / 书 pp.280–281]`。
   - 单层 Perlin/Simplex 噪声像“鸡蛋托泡沫垫”（*"egg crate foam pad"*），过于均匀；真实地形必须**多层叠加**：首层高振幅低频定宏观山谷骨架，后续逐层高频低幅在不破坏大骨架的前提下叠细节（路坑、蚁丘）`[PDF pp.300–301 / 书 pp.281–282]`。
   - Simplex 比 Perlin 更快且视觉各向同性（Perlin 有方向性伪影），但因 **U.S. Patent 6,867,776** 限制普及；2014 年推出的 **OpenSimplex** 无专利负担且具备相似优点 `[PDF pp.301–302 / 书 pp.282–283]`（注：此为 2017 年成书时点信息，该美国专利后续已于 2022 年 1 月到期）。

6. **序列生成的两种范式：分形重写（L-System）与局部统计转移（Markov）** `[PDF pp.302–305 / 书 pp.283–286]`
   - L-System 通过确定性字符串并行替换生成自相似分形序列，符号本身与语义解耦，可自由映射为绘图/道路/水系指令 `[PDF pp.302–303 / 书 pp.283–284]`。
   - 马尔可夫链用带权有向图驱动序列演进，直到满足终止条件（长度或终结节点）；既可手工配权，也可从已有语料/序列直接统计转移概率构建同分布生成器；**阶数（order）**决定每个节点包含多少连续元素（1 阶看单元素，2 阶看元素对）`[PDF pp.303–305 / 书 pp.284–286]`。

7. **空间填充的四条路径：试错游走、局部演化、物理分离、约束拼砖** `[PDF pp.305–311 / 书 pp.286–292]`
   - 随机游走配合**“多次生成 + 丢弃不合格路径”**（如河流不准爬坡、不准穿沙漠）是非常常见的实用范式 `[PDF p.306 / 书 p.287]`。
   - 元胞自动机强调**离散格网 + 邻域局部规则 + 同步步进更新**，简单规则反复迭代即可把纯随机噪声收敛成自然洞窟结构 `[PDF pp.307–308 / 书 pp.288–289]`。
   - 沉降法（Settling）把“形态各异块体的无重叠紧密排布”难题外包给简单刚体物理引擎 `[PDF p.310 / 书 p.291]`。
   - 王氏砖通过边色编码拓扑连接关系（如门/走廊），而**非周期王氏砖**（最小可至 11 块）能在全手工绘制素材的前提下铺满平面且**永不出现重复周期图案** `[PDF pp.310–311 / 书 pp.291–292]`。

8. **空间划分的核心权衡：构造期连通性、连续 vs 离散图、长宽比 vs 稳定性** `[PDF pp.312–317 / 书 pp.293–298]`
   - **BSP 构造期连通性保证**：每次把区域一分为二时沿切分墙放一扇门，递归切分归纳保证**所有房间必然两两可达** `[PDF pp.312, 314 / 书 pp.293, 295]`；放门时通常避开会形成 T 字或十字交叉墙的位置 `[PDF p.313 / 书 p.294, Figure 26.16]`。
   - **Voronoi vs Dijkstra Maps**：前者划分**连续平面**（适合无障碍大洲，也有障碍变体）；后者运行在**离散图**（四/八邻域网格或任意图）上，天然感知墙体与通路障碍，既能做地形分析/寻路，又能把不规则空间切成面积相近的片区以实现**均匀内容投放** `[PDF pp.314–316 / 书 pp.295–297]`。
   - **Tree Mapping 权衡**：不同树图切分算法在“子矩形长宽比美观一致”与“输入数值列表变动时布局稳定不剧烈跳变”之间做权衡 `[PDF p.316 / 书 p.297]`。

9. **终极原则：懒生成（只生成当下可见层）+ 层级种子派生 + 多原语组合** `[PDF pp.317–318 / 书 pp.298–299]`
   - 原则：不需要一开始就把所有星体细节全部算出来，只要每颗星有确定种子，最初仅生成渲染所需的最小信息（大小、颜色），鼠标悬停、点击、缩放进入恒星系、降落行星时再逐层按种子与不同算法原语按需展开 `[PDF pp.317–318 / 书 pp.298–299]`。
   - 结语原话：*"Procedural generation opens endless doors in endless hallways to endless untracked worlds. Happy hiking!"* `[PDF p.318 / 书 p.299]`。

> **原书排版/代码勘误如实记录（避免误读或照抄）**：
> 1. `[PDF p.293 / 书 p.274]`：`Murmer` 为原书拼写（通用名为 MurmurHash / Murmur）。
> 2. `[PDF p.294 / 书 p.275]`：`RangeInclusive(max,min)` 与 `FloatingPointRange(max,min)` 参数顺序写为 `(max,min)`（且后者大写 `Return`），取模法在工程上存在轻微模偏差。
> 3. `[PDF p.297 / 书 p.278]`：`WeightedResult(mean,std)` 与 `WeightedResultRemovePickedItem(mean,std)` 的参数列表误抄了上一节 `GaussianRandomNumber(mean,std)` 的签名；且后者只写了 `currentItem.Weight--`，漏了同步递减 `sumOfAllWeights`（否则后续抽样可能落空）。
> 4. `[PDF p.304 / 书 p.285]`：从 `ABCAABACBACDB` 统计 `C` 的后继时，正文误印为 `(A, B, and C 33.3%)`，而实际数据及 `[PDF p.305 / 书 p.286]` Figure 26.7 均为 `A, B, and D` 各 `33.3%`。
> 5. `[PDF p.306 / 书 p.287]`：Wilson 擦环随机游走的文字描述将“擦除环路”简化成了“自交即整条游走抛弃重来”，且第二轮起点写为“从已有游走上选一点出发走到已有游走上”（标准 Wilson 算法是从未访问格点出发走到已有树上）。
> 6. `[PDF p.308 / 书 p.289]`：康威生命游戏正文误称“四正交方向邻居”（four cardinal direction neighbors），且规则表第 3 行误印为 `Live + 3 or 4 alive neighbors → Dead`（与第 2 行 `2 or 3 → Alive` 冲突；标准规则为 8 邻域且 ≥4 个活邻居才死亡）。

---

### 3. 书里给的具体做法、步骤与案例

#### A. 随机数与分布原语
1. **PRNG 种子复现示例** `[PDF pp.291–292 / 书 pp.272–273]`
   - 数值演示：种子 `5` 恒产 `3, 23, 195, 1`；种子 `6` 产 `55,129, 4, 51, 0`。
   - 游戏案例：**《Caves of Qud》**及其他 Roguelike 用单一共享种子实现每日/每周挑战；初代 **《Elite》** 在极度受限内存下凭伪随机种子在重访时完整重建庞大可探索宇宙（附参考链接 `http://www.filfre.net/2013/12/elite/`）。
2. **哈希种子三大做法** `[PDF p.293 / 书 p.274]`
   - 玩家输入 `"watermelons"` → MD5 → 截 32 位整型作世界生成种子。
   - 当日日期 `"June 7, 2016"` → MD5 → 32 位整型作全体玩家一致的每日挑战种子。
   - 组合路径 `"Worldseed51234 Galaxy 5 Solar System 118"` → xxHash → 32 位整型，实现恒星系免存盘重访复现。
3. **区间映射与骰子池** `[PDF pp.293–294 / 书 pp.274–275]`
   - 整数闭区间：`((rng.next() % (max - min + 1)) + min)`；浮点区间：`((rng.next() / MAX_INTEGER) * (max - min)) + min`。
   - 案例：`d100` 作百分比成功判定（`<= chance`）；多骰组合（如 `3d6`）调武器伤害分布曲线。
4. **高斯分布（Box-Muller 变换）** `[PDF pp.295–296 / 书 pp.276–277]`
   - 步骤：取两个 `[0,1]` 均匀浮点 `A`、`B` → `C = SquareRoot(-2 * Log(A)) * Sin(2 * PI * B)` → 返回 `mean + std * C`。
   - 案例：围绕季节均温生成每日气温；以晚 10 点为中值、大标准差生成 NPC 就寝习惯（自然涌现早起鸟与夜猫子）；生成行星尺寸；2D 植物簇/靶面弹着点（Figure 26.1）；3D 球状星团（Figure 26.2）。
5. **加权抽样（放回与不放回）** `[PDF pp.296–298 / 书 pp.277–279]`
   - 步骤：`Roll = RangeInclusive(1, sumOfAllWeights)`，遍历条目累加 `WeightAccumulator`，首次 `>= Roll` 即命中返回；不放回变体在命中后令 `currentItem.Weight--`（实际实现需同步更新 `sumOfAllWeights`）。
   - 案例：按权重抽取手工制作的随机遭遇模板（杂兵高权、强力首领+随从低权）；随机武器材质（铁高权、钻石低权）；**商人进货**从大商品池中**不放回抽样**直到填满货架。

#### B. 高度图生成
1. **盒式线性滤波（Box Blur）** `[PDF pp.298–299 / 书 pp.279–280]`
   - 步骤：在目标山峰位置放高初值簇 → 多轮用邻居加权均值刷新每格。
   - 给出 3×3 “丘陵形”权重核：`[1,3,1 / 3,5,3 / 1,3,1]`。
2. **方菱形中点位移（Square-Diamond Midpoint Displacement）** `[PDF pp.299–300 / 书 pp.280–281]`
   - 步骤与 3×3 数值演练：四角随机赋值 `2, 8, 10, 5` → 中心 `M` 取四角均值加减小随机量得 `9` → 四边中点 `E` 取相邻两角加中心均值加减小随机量得 `8, 5, 6, 4` → 划分为 4 个子正方形递归执行，每轮扰动幅度指数衰减。
3. **多层 Perlin / Simplex / OpenSimplex 噪声** `[PDF pp.300–302 / 书 pp.281–283]`
   - 单层噪声呈均匀波峰波谷（Figure 26.4）；工程上叠加多层（先高幅低频定山脉山谷，再逐层高频低幅叠路坑、蚁丘等细节，见 Figure 26.3）。

#### C. 序列生成
1. **L-System 分形字符串重写** `[PDF pp.302–303 / 书 pp.283–284]`
   - 示例：初始 `A`，规则 `A→AB`、`B→A`，迭代输出 `A → AB → ABA → ABAAB → ABAABABA → ABAABABAABAAB`。
   - 解释为海龟绘图：`A = 前进 1 步`，`B = 右转 45°`（Figure 26.5 杂草图）。
   - 案例：城市道路分叉与建筑排布序列；河流水系上游支流；以贸易枢纽为中心的放射状路网与卫星村落。
2. **马尔可夫链构造与采样** `[PDF pp.303–305 / 书 pp.284–286]`
   - 手工构建案例：7 天天气生成（`Rainy`/`Sunny` 二节点，各 25% 转向/保持雨、75% 转向/保持晴，Figure 26.6）。
   - 语料学习步骤：对 `ABCAABACBACDB` 统计后继频次（`A→A20%/B40%/C40%`、`B→C25%/A75%`、`C→A/B/D各33.3%`、`D→B100%`）建 1 阶有向图（Figure 26.7）；说明 2 阶链以 `AB/BC/CA` 字母对为节点。
   - 案例：按音符模式作曲；模拟矮人反复无常的情绪波动；生成随机食谱。

#### D. 空间填充
1. **随机游走（1D / 2D / 过滤 / Wilson 迷宫）** `[PDF pp.305–307 / 书 pp.286–288]`
   - 1D：每步右移一格并随机上/下 1 格 → 平台跳跃游戏的山丘与山谷（Figure 26.8）。
   - 2D + 条件过滤：四方向漫步（Figure 26.9–26.10），重复尝试并丢弃违背约束的路径（如河流爬坡或穿沙漠）。
   - 擦环随机游走（Wilson 算法）：起终点间走不自交游走，随后不断新增游走连入已有路径直到填满迷宫网格。
   - 案例：连接山脉与水域的河系；连接兴趣点的路网；洞窟系统；连接独立生成房间的门廊；下水道布局。
2. **元胞自动机（Cellular Automata）** `[PDF pp.307–310 / 书 pp.288–291]`
   - 2D 洞窟规则：`空地 + 6–8 墙邻 → 墙`；`墙 + 0–4 墙邻 → 空地`。
   - **《Caves of Qud》实战步骤**（Figure 26.11）：先铺 2 格宽边界墙 → 内部每格按 55% 概率初始化为墙 → 执行 2 轮洞窟规则，即得自然洞室。
   - 其他案例：植物与森林蔓延生长；火势蔓延；动物种群迁徙与繁衍。
3. **物理沉降排布（Settling）** `[PDF p.310 / 书 p.291]`
   - 案例：生成一堆大小随机的地牢房间并配以比内部更大的物理碰撞盒，推挤沉降后再连走廊；随机形状沉降成洞窟；直管与弯头沉降成下水道。
4. **王氏砖（Wang Tiles）** `[PDF pp.310–311 / 书 pp.291–292]`
   - 边色编码接口类型（蓝边=门、绿边=走廊）；展示 13 块非周期王氏砖集（Figure 26.12）及其 3×3 拼接效果（Figure 26.13），引用 11 块最小非周期集论文 `http://arxiv.org/abs/1506.06492`。
   - 案例：2D 平台游戏大世界手绘砖块拼接；房间内部细节砖填充；大森林中无重复感的植被种类与树密度变化。

#### E. 空间划分
1. **二叉空间划分（BSP）** `[PDF pp.312–314 / 书 pp.293–295]`
   - **《Caves of Qud》遗迹生成四步法**（Figure 26.14–26.18）：建建筑外轮廓 → 选随机行/列筑墙一分为二 → 在分割墙随机开门（避开形成 T/X 交叉处）→ 递归切分至目标轮数或平均面积（3 轮得 8 间连通房）。
   - 另一案例：传统 *Rogue* 风格房间布局——在每个 BSP 分区内嵌更小矩形房，再按门位拉走廊相连。
2. **沃罗诺伊图（Voronoi Diagrams）** `[PDF pp.314–315 / 书 pp.295–296]`
   - 案例：由乡村农舍点位生成农田归属范围；由龙巢位置划分巨龙领地控制区；由大型地下城位置划分遭遇难度梯度区（Figure 26.19）。
3. **迪杰斯特拉图（Dijkstra Maps）** `[PDF pp.315–316 / 书 pp.296–297]`
   - **《Caves of Qud》洞窟均匀布点实战**（Figure 26.20）：在洞窟图上不断随机投种子并用 BFS 计算每格的最近种子与距离，直到最大分区缩至目标面积（图中为 20 种子）→ 每个分区投放相近数量的物件，从而在不规则洞窟里实现与开阔度无关的均匀分布。
   - 其他案例：寻找离洞口最远格点放宝藏/Boss；在非均匀空间均匀布遭遇；分析空间以安放方形建筑或帐篷；围绕都城在离散地图上填充国家疆域。
4. **树状图映射（Tree Mapping）** `[PDF pp.316–317 / 书 pp.297–298]`
   - 案例：按已知建筑与街区面积生成城市街网；按已知房间面积表切分横版侧视建筑的内部房间（Figure 26.21）。

#### F. 综合端到端案例：迷你星系分级生成管线 `[PDF pp.317–318 / 书 pp.298–299]`
- **第 1 层（星团总览）**：3D 正态分布生成数千至数百万颗恒星坐标；每星赋种子（随机或位置哈希）；用**恒星类型权重表**（超巨星 1a 权 1、超巨星 1b 权 1、亮巨星权 2、巨星权 5、主序星权 20、白矮星权 2，附温度 K 与尺寸）仅算渲染所需的尺寸与颜色。
- **第 2 层（悬停/点击实时生成）**：用 `starseed + hash("starname")` 作种子，跑音节**马尔可夫链**实时生成星名。
- **第 3 层（缩放至恒星系）**：用权重表定伴星数、内岩行星数、外气态行星数；每颗行星以 `hash("Algotauri 4")` 定种子，仅生成宏观外观。
- **第 4 层（缩放至行星表面→室内→纸条）**：**Perlin 多层噪声**生地形 → **L-System** 生生物城市布局 → **BSP** 生单栋建筑房间 → **权重表**生房内物品 → **马尔可夫链**生书桌便签上的文字。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **“层次化复合键哈希 + 按需懒生成（Lazy Materialization）”应对九省 31 郡百万级规模与当前性能痛点**
   - 《无限原野》当前白石镇 + 5 村 754 人未接 `server-plugin/rules/sim/sim-tiers.mjs` 时推演 1 天就耗 10.5s，若未来铺开九省 31 郡百万人口，全量预先实体化并逐人存盘必然崩盘。
   - 本章“Seeds and Hashing” + “Putting It All Together”给出的解非常契合我们的底层约束：用确定性复合键（如 `worldSeed + province + county + village + entityIndex`）派生层级子种子，结合 `server-plugin/rules/gen/materialize.mjs` 与 `sim-tiers.mjs`，玩家未触达的郡县只维持轻量宏观状态，真正进入或交互时再按种子确定性展开居民、屋舍、货架与文本；存档只持久化**发生过真实因果变动/账本交互的增量**，既保 `saveDigest` 逐字节一致，又把算力与存储集中在活跃切片。
   - **「产品拍板」**：玩家从未踏足过的远方郡县，是采用“完全按需懒生成 + 粗粒度宏观统计演进”，还是允许后台按低频粗层级同步推演重大历史事件（如灾荒、战乱）再向下传递？这直接决定 `sim-tiers.mjs` 的分层边界与算力预算。

2. **用“少量正交原语 + 数据表组合”替代特例硬编码（严守亮圳红线）**
   - 本章结尾仅用 6 种通用原语就把星团一路展开到书桌便签，完全印证了亮圳“修复必须落在规则层或原语层，不得为某个意图单独写登记动作或特例分支”的红线。
   - 对照本仓，应坚持让 `server-plugin/rules/gen/sample.mjs`、`place/heightfield.mjs`、`place/zone.mjs`、`time_env/weather.mjs` 保持为领域无关/数据驱动的通用原语，而把所有权重、转移矩阵、地貌参数放在 `world/` JSON 数据表中，而不是为白石镇某铺子、某村子写死生成逻辑。

3. **构造期保证正确性（BSP 连通性 / Dijkstra 离散空间分析），而非事后叠审查门禁**
   - 本章 BSP “每次切分即沿墙开门”在构造期天然保证房间全连通；Dijkstra Maps 在离散图上用多源 BFS 自动适配非均匀地形实现均匀布点与领地划分。
   - 这契合亮圳 **2026-11-29 硬规矩“只许删和修，不新增门禁或审查层”**：未来若在 `server-plugin/rules/place/zone.mjs` / `grid-geom.mjs` 或 `polity/`、`social/control.mjs` 中生成聚落院落、秘境房间或官府/宗门/精怪管辖区，应优先选构造期即满足拓扑约束的算法原语，而不是先随便生成再往 `tools/accept/` 里加新的静态校验器。

#### 可复用
1. **加权分布（放回 & 不放回抽样）→ `server-plugin/rules/gen/sample.mjs` + `world/` 权重表**
   - 放回抽样可直接用于随机奇遇模板、采集产出、材质品质分布；**不放回抽样**（修正原书漏减 `sumOfAllWeights` 的 bug 后）可直接用于商铺进货单、居民特质组合抽取，避免重复刷出同一孤品（落账仍须走 `server-plugin/rules/economy/ledger.mjs` 双分录守恒）。
2. **1 阶（或低阶）马尔可夫链 → `server-plugin/rules/time_env/weather.mjs` 与无 AI 模式文本生成**
   - 季节性天气转换矩阵直接放 `world/rules/`，由 `weather.mjs` 按 1 阶马尔可夫链推进，既轻量又比纯独立随机更有连贯性（连续阴雨、久晴转旱等自然节律）。
   - 在“不开 AI 也能完整游玩”的北极星约束下，低阶马尔可夫链（配合 `world/i18n/blocklist.zh.json` 屏蔽词过滤）也可作为地名、人名、市井传闻/便签的轻量确定性生成备选原语。
3. **正态分布思想 → `server-plugin/rules/gen/residents.mjs` 与 `time_env/weather.mjs`**
   - 居民作息偏好（早起务农 vs 守夜打更）、个体寿数/体格微差、日气温相对季节均温的偏离，均适合钟形分布；但**实现必须复用 `server-plugin/kernel/det-math.mjs`**（基于 `fixedLn`、`fixedSqrtInt`、`sin` 或多骰/整数逆 CDF 查表），不可直接使用浮点 `Math`。
4. **多层噪声（Perlin/OpenSimplex 思路）与盒式模糊 → `server-plugin/rules/place/heightfield.mjs`、`region-bake.mjs`**
   - 多频率叠加生成宏观山脉与微观坡度，配合盒式线性滤波在白石镇及五村既定地标周围做可控平滑，适合作为世界烘焙（`bake/`、`place/region-bake.mjs`）的确定性底层原语。
5. **带约束过滤的 2D 随机游走 → `server-plugin/rules/place/region-bake.mjs`**
   - 在烘焙水系（不爬坡、汇入低谷）与村际乡道（避陡坡水域）时，带简单地理约束的随机游走或 Dijkstra 寻路比手工摆格更通用。

#### 不适用/需警惕及理由
1. **绝不可照搬书中的浮点伪代码与时间戳种子——会直接击穿 `saveDigest` 逐字节确定性**
   - 本章的 `FloatingPointRange`、`GaussianRandomNumber` 依赖浮点除法、`Log`、`Sin`、`SquareRoot`，且 `RangeInclusive` 存在取模偏差；不同 JS 引擎/硬件上的浮点运算尾数差异会导致确定性重放失效。
   - **修法**：一切随机抽样、连续分布与噪声运算必须全整数/BigInt 定点化，严格复用 `server-plugin/kernel/det-math.mjs` 已有查表与定点算术原语；**严禁**任何默认时间戳种子，一切子流必须从世界种子 + 确定性上下文键哈希派生。
2. **纯视觉/物理导向算法不适用于当前文字 RPG 核心切片，切忌“照目录造轮子”**
   - **Settling（2D 刚体碰撞推挤）**、**Wang Tiles（手绘像素砖块拼接）**、**1D 随机游走做平台跳跃关卡**、**Treemaps 侧视切房**主要服务于图形化动作/地牢游戏。
   - 《无限原野》是纯文本驱动 RPG（`client/` 极简前端仅 473 行），当前最大痛点恰恰是**横向铺了 64 个规则模块、存在大量 0 生产调用的孤岛导出，而 `world/actions/core.json` 可玩动作极薄、60+ 食饮缺 `material` 导致第 6 天全城渴死**。此时最忌讳照着第 26 章目录去新建 L-System / Wang Tile / Treemap / 刚体物理模块；应坚持**只修与删、围绕白石镇 + 5 村真实可玩切片打通闭环**。
   - **「产品拍板」**：未来前端是否需要可视化 2D 村镇/建筑平面图（届时 BSP/Treemap/Wang Tile 才有视觉展示价值），还是坚持纯文字 + 拓扑节点描述为主？
3. **警惕“纯种子无状态重新生成（*Elite* 模式）”与《无限原野》“持久因果与钱物守恒”的根本冲突**
   - 本章强调大世界可不存盘、重访时靠种子重新生成——这**仅适用于静态骨架**（地形高度、未改造建筑结构、未互动路人的初态参数）。
   - 在《无限原野》里，钱物受 `economy/ledger.mjs` 双分录守恒约束，NPC 有记忆、死亡、持股与社会关系，玩家走后世界仍在演化；一旦某个聚落或实体进入因果交互，就不能靠“离场销毁、重访重摇”来省内存，必须采用“确定性初始骨架 + 持久化事件/状态增量”双层模型。
4. **警惕多 AI 协作直接抄录原书有瑕伪代码引入隐蔽 bug**
   - 原书本节存在至少 4 处实质印刷/算法瑕疵（`WeightedResultRemovePickedItem` 漏减 `sumOfAllWeights`、Conway 规则表把 8 邻域误印为 4 邻域且第 3 行条件冲突、Wilson 擦环游走描述简化失真、Markov `C` 节点后继正文误印）。在多 AI 分卡开发模式下，若不加核验照搬书里伪代码，极易埋下越界、死循环或假绿单测。
5. **切勿借本章“算法检验”名义新增任何治理/审查门禁**
   - 针对空间连通性、分布统计形态、数据表完整性（如食饮 `material` 缺失），应通过修补数据表本身、修补规则原语和跑真实游玩 E2E（如 `tests/e2e/vertical-slice-smoke.test.mjs` 延长天数实跑）来验证，**不得**再往 `tools/accept/` 添新检测器或审查规则，且不干扰正在进行的 `SLIM-1B` 瘦身清理。

---

<!-- unit:u17 pages:320-339 -->

# 《Procedural Generation in Game Design》精读笔记 —— u17：第 27 章《意义》与全书索引（PDF pp. 320–339 / 书 pp. 301–320）

> 版本核验：CRC Press 2017 第 1 版完整版。本单元为全书收尾单元，包含第 27 章 **Meaning**（PDF pp. 320–330 / 书 pp. 301–311）、章节与索引之间的空白分隔页（PDF p. 331 / 书未印页码的 p. 312），以及全书 **Index**（PDF pp. 332–339 / 书 pp. 313–320）。全文无缺页，个别原书排版/拼写错漏均已在对应条目中如实注明。

---

## 第 27 章：意义（Chapter 27: Meaning，PDF pp. 320–331 / 书 pp. 301–311）

作者：Dr. Mark R. Johnson（独立研究者/开发者，*Ultima Ratio Regum* 作者）

### 1. 本章具体在讲什么

本章回答程序化生成（PCG）领域一个最容易被忽视、也最具挑战性的终极追问：**随机性与程序化生成能否承载真正的“意义（Meaning）”，甚至达到《魂》系列（*Souls*）那样“每个元素的性质与位置都富含叙事分量”的手工水准？**（`[PDF p.320 / 书 p.301]`）

作者指出，尽管 Roguelike 等程序化游戏传统上以机制与玩法见长，但越来越多现代游戏走向复杂叙事与精细世界观，PCG 设计师完全没有理由在这一维度落后——程序化生成完全可以在不同尺度、不同设计师投入程度下产出意义（`[PDF p.320 / 书 p.301]`）。全章围绕五大部分层层展开：

1. **游戏中的意义（Meaning in Games，`[PDF pp.321–323 / 书 pp.302–304]`）**：给出“意义”的最高抽象定义——**在原本分散的元素之间建立联系**；区分“真正有意义的元素”与“可互换的背景布景”；分析“世界观文本（lore）”在多款程序化游戏中的三种作用模式，提出设计师与玩家之间关于探索意义的隐性“契约（deal）”，并援引 Erik Champion 对《上古卷轴》系列的批评，揭示 lore 过多反而暴露交互空间贫瘠的悖论，从而引出“气密平衡（hermetically sealed）”原则。
2. **游戏中的无意义（Meaninglessness in Games，`[PDF pp.323–325 / 书 pp.304–306]`）**：聚焦 PCG 中两种最常见的无意义现象——**多余/无用物品（the unnecessary item）**与**大面积平淡地图（the mostly uninteresting map）**；指出无意义并非物品固有属性，而是从**语境（context）中涌现**的；提出原创核心概念**“兴趣粒度（granularity of interest）”**，并以《无人深空》（*No Man's Sky*）为例说明低兴趣粒度并非必然劣质，只要将其转化为反衬有意义内容的留白对比，就能变害为利。
3. **设计师意义与玩家意义（Designer and Player Meaning，`[PDF pp.325–327 / 书 pp.306–308]`）**：拆解玩家体验意义的两种来源——**设计师预先置入并被玩家识别**，以及**玩家主动赋予（无论“正确”还是牵强附会）**。梳理“先放固定骨架再绕其生成”“程序地图中嵌入可选手工 Vault”两种设计师手法，以及“AI 拟人化错觉”“绝境翻盘物品”“YASD/YAVP 战报写作”“额外符文/自限挑战（conducts）”等玩家赋意机制，指出它们共同构成随机世界里的“意义锚点（anchors）”。
4. **定性程序化生成中的意义（Meaning in Qualitative Procedural Generation，`[PDF pp.327–330 / 书 pp.308–311]`）**：以作者自己的代表作 ***Ultima Ratio Regum*（URR）** 做深度案例复盘与批判反思，提出核心机制**“意义链（chains of meaning）”**——让动植物、世俗文化几何美学、宗教配色与阴谋线索环环相扣、绝不孤立存在；坚持“展示而非告知（show, don't tell）”，并将“发现意义”本身做成核心玩法；进而将其与传统 Roguelike 玩家“查剧透/看维基（playing with spoilers）”的现象对比，区分“跨周目不变知识（*NetHack* 式）”与“单周目生成知识 + 跨周目元知识（URR 式）”，说明后者如何让剧透失效。
5. **结语（Conclusion，`[PDF p.330 / 书 p.311]`）**：总结随机与意义并不对立——静态锚点提供“不变意义（unchanging meaning）”，深度互联的 PCG 系统提供每局唯一的“可变意义（changing meaning）”，由此可催生可无限重玩的探索、解谜与推理新玩法。
6. **空白页说明（`[PDF p.331 / 书未印页码]`）**：PDF 第 331 页为空白页，用于分隔正文结束（书 p.311）与全书索引起始（书 p.313）。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **意义的本质是“建立连接”，而非“堆积背景”**`[PDF p.321 / 书 p.302]`
   - 原话：`"Meaning is fundamentally created through the connection of otherwise disparate elements."`（意义本质上是通过将原本毫不相干的元素彼此连接而创造出来的。）
   - 判别标准：如果某个元素被换成同类元素（比如把电影里闪过的货车商标换成另一个商标）而作品的核心信息毫无变化，那它就只是**背景/布景（background or scene setting）**——背景虽有必要，但并不产出真正的意义。只有当它与玩家先前或后续遇到的其他元素形成呼应（重复台词、前文见过的标志、可类比的敌人造型）时，才产生意义。

2. **Lore 的双重作用：既讲故事，也重塑玩家对机制元素的认知**`[PDF pp.321–322 / 书 pp.302–303]`
   - 在程序化游戏中，lore 常是独立于通关机制之外的可选文本，但它能让原本孤立的机制部件（某件道具、某个怪物）在认识论上转型为一个更大整体的组成部分（`"in their transition from an isolated gameplay element to a component of a greater whole"`）。

3. **探索意义的“玩家契约”与“伪深奥红旗”**`[PDF p.322 / 书 p.303]`
   - 原话：`"Investigation of such lore is contingent upon a kind of 'deal' made with the player—players must be persuaded that there is sufficient meaning there to actually merit their time."`（玩家是否愿意探究 lore，取决于与玩家达成的一种“契约”——必须让玩家相信这里面确实有足够真实的意义值得投入时间。）
   - **警告/红旗**：若游戏只用算法拼凑类似《魂》系列的晦涩描述与暗语，背后却没有真实系统或隐藏叙事将其串联，玩家一旦发现“标榜意义的能指其实毫无意义（`"the signifiers of supposed meaning are actually meaningless"`）”，就会彻底丧失探究兴趣。

4. **《上古卷轴》悖论与“气密平衡（Hermetically Sealed）”原则**`[PDF pp.322–323 / 书 pp.303–304]`
   - 援引 Erik Champion（*Critical Gaming: Interactive History and Virtual Heritage*）：游戏书籍中描绘的世界“近乎无限丰富（almost infinitely richer）”，导致大量书里写到的事件玩家根本无法体验，反衬得重复的核心玩法格外寒酸（`"feel surprisingly paltry"`），暴露游戏世界的人造感与交互可能空间的狭小，**lore 反而瓦解了它试图营造的意义**。
   - 原则原话：`"Meaning is therefore about striking a balance between bringing together all the elements within a particular fictional world to come to resemble more than the sum of their parts and avoiding bringing to the player’s attention what isn’t there—a meaningful game world must be somehow hermetically sealed, giving out just the right amount of information."`（因此，意义关乎一种平衡：既把虚构世界的诸元素编织成“大于部分之和”的整体，又避免把玩家的注意力引向“世界里其实并不存在的东西”——一个有意义的游戏世界必须在某种程度上是“气密闭合”的，只放出恰到好处的信息量。）

5. **“无意义”不是物品固有属性，而是语境涌现属性**`[PDF pp.323–324 / 书 pp.304–305]`
   - 原话：`"This meaninglessness is not inherent to the item, but rather an emergent property from the elements of the context in which it was acquired"`（无意义并非物品与生俱来的属性，而是从获取它的语境元素中涌现出来的性质。）
   - 在线性强度差明确、缺乏情境权衡的游戏中，拥有更强武器 B 之后再捡到武器 A，A 的获取瞬间与物品本身就变得毫无机制意义；哪怕把掉落概率向角色短板/优势倾斜（"tilt"），随机生成中仍不可避免出现当下无意义的产出。

6. **原创概念：“兴趣粒度（Granularity of Interest）”与节奏波浪**`[PDF pp.324–325 / 书 pp.305–306]`
   - 定义：游戏中实际令玩家感到有趣、相关且有意义的内容占比（`"the volume of experienced or present content that is actually intriguing, relevant, and meaningful to a player"`）。
   - **高兴趣粒度**：兴趣点（POI）紧密排布 -> 持续维持高投入度。
   - **低兴趣粒度**：大面积空间主要用来隔开 POI -> 玩法呈**正弦波（sinusoidal wave）**在“休整片刻”与“兴味时刻”之间起伏，而先前的平淡休整反而会让随后的兴味时刻显得更强烈。
   - 转化原则：无意义在 PCG 中难以根除，但可借力打力——把它组织成**反衬有意义元素的背景对比（contrast）**，而非沦为彻底无足轻重的噪声。

7. **意义生成的双向错位：设计师有意玩家可能漏看，设计师无意玩家也能脑补**`[PDF pp.320, 325–327 / 书 pp.301, 306–308]`
   - 玩家既会对毫无设计意图的元素赋予意义（无论推断“正确”还是牵强附会），也会轻易错过设计师特意埋设的深层含义。
   - 多种设计师锚点与玩家自发赋意共同构成随机世界的**“锚点（anchors）”**，有力驳斥了“随机必然缺乏深层重要性”的刻板印象。

8. **“意义链（Chains of Meaning）”设计铁律**`[PDF p.327 / 书 p.308]`
   - 原话：`"Nothing (or at least, very little) is intended to appear in the world that is only related to itself, or only related to one other element."`（世界中几乎不应有任何元素只与自身相关，或仅仅只与另一个元素相关。）
   - 任何生成物（动植物、纹章、几何样式、颜色、书籍）都必须被多个其他系统交叉引用、互相塑造。

9. **“展示而非告知（Show, don't tell）”与发现意义作为核心玩法**`[PDF pp.328–329 / 书 pp.309–310]`
   - 原话：`"The point of these systems is to show the player the meaning in the generated world, instead of telling them about it."`（这些系统的要点在于向玩家展示生成世界中的意义，而不是直接告诉他们。）
   - 游戏从不在玩家查看盾牌纹章时直接弹出提示“这是 B 家族的徽章”；世界只负责在“万物皆有关联”的前提下如实呈现，把辨认、联结与外推的工作留给玩家。
   - 同时强调：若互联系统仅作背景装饰，其意义依然有限；唯有让玩家借助意义链去追踪目标、解决问题，发现意义才真正成为核心玩法机制。

10. **两类知识与“反剧透（Spoiler-proof）”机制**`[PDF pp.329–330 / 书 pp.310–311]`
    - 永久死亡（permadeath）驱动玩家逃避“吃大亏再学会（learning the hard way）”，转向开着维基查剧透，从而偏离设计师原本设想的渐进式发现元游戏。
    - **两类知识对比**：
      - ***NetHack* 式知识**：适用于**每一局**（美杜莎永远见光石化）-> 一查维基即被彻底剧透。
      - ***URR* 式知识**：具体事实仅适用于**当前单局**，能带入下一局的只有“**如何获取知识的元知识（meta-knowledge of how knowledge in URR is acquired）**”-> 维基与攻略几乎失效，即使在剧透盛行的互联网时代也保住了“发现意义”的核心玩法。

11. **全章总原则：走出“无关联撒点”的旧心智模型**`[PDF p.330 / 书 p.311]`
    - 静态标记负责“不变意义（unchanging meaning）”，深度互联、绝不孤立运作的 PCG 系统负责每局唯一的“可变意义（changing meaning）”。设计师需要超越“把可供性（affordances）随手撒进随机空间、不管彼此联系”的旧思路。

> **原书排版/OCR 瑕疵如实记录**：
> - `[PDF p.321 / 书 p.302]`：`case study¸` 处逗号印成了软音符 `¸`。
> - `[PDF p.325 / 书 p.306]`：`the more worlds are bland and ordinarily` 存在词性误植（应为形容词 `ordinary`）。
> - `[PDF p.325 / 书 p.306]`：`Tales of May’Ejal` 拼写有误（前文 `[PDF p.321 / 书 p.302]` 及索引均拼作 `Tales of Maj’Eyal`）。

---

### 3. 书里给的具体做法、步骤与案例

#### A. 程序化 Lore 的三种典型组织模式（正反对比案例）
- **拼图演化式（*Tales of Maj’Eyal*，`[PDF p.321 / 书 p.302]`）**：把零散 lore 分布各处，逐步汇集成庞大故事资料；随着信息累积，故事原貌甚至会发生反转变形。
- **神话映射提示机制式（*Dungeon Crawl Stone Soup*，`[PDF p.321 / 书 p.302]`）**：借用古希腊、埃及、犹太、印度等古典神话定位怪物，既丰富背景，又借文化原型暗中提示怪物的行为特征。
- **跨周目碎片重构主题式（*The Binding of Isaac*，`[PDF pp.321–322 / 书 pp.302–303]`）**：在多周目中逐步投放令人费解的故事碎片，让表面上只是猎奇/肉体恐怖的怪物与道具，逐步被重塑为关于宗教、儿童虐待、亲子关系与幻想世界的深层叙事。
- **反面案例 1（假想“伪《魂》式暗语生成器”，`[PDF p.322 / 书 p.303]`）**：无底层逻辑支撑、纯靠算法挑选晦涩词句制造神秘感 -> 违背“玩家契约”，彻底失去意义。
- **反面案例 2（*Elder Scrolls* 系列，`[PDF pp.322–323 / 书 pp.303–304]`）**：书籍描绘的历史事件远超游戏可交互范围，阅读越多越反衬核心玩法单调，破坏沉浸与世界闭合感。

#### B. 处理“无意义内容”的具体策略与案例
- **线性装备膨胀反例（*Angband* 系 Roguelike，`[PDF pp.323–324 / 书 pp.304–305]`）**：后期掉落海量的低效装备，玩家不得不主动忽略或批量屏蔽才能做决策。部分游戏尝试用“倾向角色优劣势的掉落倾斜（tilt）”提高相关性，但只能缓解而不能根除。
- **大地图留白补偿与对比化运作**：
  - 环境填充法（*URR* 等，`[PDF p.324 / 书 p.305]`）：加入天气、植物、动物、随机事件等环境元素，缓解大面积过渡地形的乏味。
  - 低兴趣粒度反衬法（*No Man’s Sky*，`[PDF pp.324–325 / 书 pp.305–306]`）：坦然接受大量星球和区域平淡无奇，把“平淡的多数”转化为“独特星球的反衬”，借此催生玩家探索、发现并向他人分享奇特星球的涌现社区行为。

#### C. 设计师置入意义 vs. 玩家赋予意义的具体技法与案例
1. **高优先级固定骨架 + 周边程序化绕行生成**`[PDF p.325 / 书 p.306]`
   - **做法步骤**：维护固定内容数据库 -> 生成时**最先/最高优先级**放置关键角色、Boss 或秘密流程节点 -> 约束其余所有程序化生成器“绕着这些固定点工作”，确保必刷、必可达、必可触发，绝不因随机化缺席。
   - **案例**：*Ancient Domains of Mystery*（ADOM）、*Tales of Maj’Eyal* 的固定人物与 Boss；*Spelunky* 通往最终 Boss 的长秘密链（组合特定道具、定位特定区域、在特定地点死亡等，每局必须稳定成立）。
2. **可选手工片段（Vaults）叠加在程序区域之上**`[PDF p.326 / 书 p.307]`
   - **做法**：制作非必需、随机出现（并非每局都有）的手工小片段（对应第 7 章技法），用于传递主题氛围或背景微叙事，而不是强制推进主线。
   - **案例**：*Dungeon Crawl Stone Soup* 的 **Vaults**——既有特殊战斗挑战，也有叙事微场景（如布满祭品残骸的嗜血神殿、悲喜交加的“死去的面包师（deceased bakers）”传说房间）。
3. **激发玩家自主赋意与社区叙事**`[PDF pp.326–327 / 书 pp.307–308]`
   - **AI 意图错觉**（回扣第 13 章）：玩家容易把简单 Roguelike AI 的行为解读得远比实际聪明。
   - **戏剧性随机转折与战报文化**：弱势倒霉局里突然捡到神装改变战局 -> 玩家在论坛撰写 **“Yet Another Stupid Death”（YASD）** 与 **“Yet Another Victory Post”（YAVP）** 手写战报，将纯随机节点编织成个人史诗。
   - **高风险高荣誉机制与自限挑战**：*DCSS* 通关只需 3 枚符文但共设 15 枚（拿得越多越具声望）；*NetHack* 内置 **conducts**（如素食主义禁食肉类），赋予单局决策与胜利更高权重与区分度。

#### D. *Ultima Ratio Regum*（URR）的“意义链”系统落地架构（核心案例）
作者完整拆解了 URR 实现“可变程序化意义”的四个工程与设计环节（`[PDF pp.327–330 / 书 pp.308–311]`）：
1. **相互制约的区域生态生成与空间扩散**：
   - 建立庞大的动植物特征选项库，内部配置**互相启用/禁用（enable and disable）**的规则；
   - 按星球各区域生成本地独特动植物，并模拟其地理传播（spread），再按抽象特征程序化生成图像与名称；
   - 效果：在常规地形（温带、沙漠、苔原）之外提供强区域辨识度，帮助玩家定位方位。
2. **跨系统引用编织“意义链”**：
   - 生态元素不孤立存在：书籍封面描绘本地动物、本地医者谈论本地草药的疗伤效用、异乡旅客提及故乡的国兽/国花。
3. **世俗文化与宗教的共享视觉美学系统**：
   - **世俗文化**绑定特定**几何形态**（方形、八角形、圆形等），统一复现于椅子、店招、城市布局、华丽地砖；
   - **宗教**绑定特定**配色方案**，统一复现于法衣、祭坛、祈祷毯、圣典；两者之间还允许存在一定程度的视觉与习俗渗透（bleeding）。
   - 交互呈现严格坚持 **Show, don't tell**（绝不弹出说明书式标签告诉玩家徽章归属）。
4. **以“全球阴谋追踪”把意义链转化为核心解谜玩法**：
   - 线索散布于画作角落、某本小说的一行字、雇佣兵房间的箱子、古老宗教建筑的彩窗或诗句中；
   - 某本含线索的小说并非孤立物品，而会被哲学家引用、影响近期战争舆论、在异国以译本出售、或以某地特产动物命名；
   - 玩家综合这些多源线索逐步缩小范围、定位该书副本并获取线索——全靠**设计师建链 + 玩家识链推理**双向闭环，且每局知识全新，彻底免疫维基剧透（对照 *NetHack* 美杜莎石化与 *DCSS* 放逐深渊导致的维基依赖）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **以“气密平衡”根治“35 卷文档 vs. 2 个动作”的《上古卷轴》悖论**：本书对《上古卷轴》书籍过剩反衬玩法苍白的批评，精准命中《无限原野》当前“35 卷 5.4 万行 `docs/统一底层设计/` + 64 个规则模块，但 `world/actions/core.json` 长期极度单薄”的痛点。`world/lore/` 的投放必须与真实可交互的规则/动作保持同步增长，绝不在玩家只能“选出身、等待”时先灌入大量不可交互的宏大设定文本。
2. **用“意义链”打通白石镇+5 村的孤立系统**：URR“几乎没有元素只与自身相关”的思路，非常契合《无限原野》“真实运转的中西合璧修仙世界”北极星。地理地貌（`world/geo/`、`server-plugin/rules/place/`）、物种与物产（`body/species.mjs`、`item/`）、服饰风俗（`social/outfit.mjs`）、市场价格与账本（`economy/price.mjs`、`ledger.mjs`）、居民职业与作息（`body/work.mjs`、`gen/residents.mjs`）不应各自生成一堆无关联标签，而应通过共享维度与真实流转形成跨系统呼应（如某地特产药材/矿石同时决定当地行当、物价、穿戴与见闻）。
3. **用“兴趣粒度”管理从 754 人到九省 31 郡百万级尺度的节奏**：不必强求每一天、每一处村野都塞满强戏剧事件；需借 `time_env/`（历法、节气、天气）与 `sim/sim-tiers.mjs` 的分层仿真营造真实日常留白，让波折与机缘在日常底色上自然凸显。至于日常平淡期与高强度奇遇期的比例节奏，属于核心体验定位，需**「产品拍板」**。
4. **以真实引擎状态落实“Show, don't tell”与“玩家契约”**：北极星规定“规则引擎是唯一真相，LLM 仅在结算后叙述”。引擎已有的双分录账本（`economy/ledger.mjs`）、归属与控制权（`social/holdings.mjs`、`control.mjs`）及因果来源事件，本身就是真材实料的联系；前端 `client/` 或可选 LLM 叙述层应如实传达可观测线索，让玩家通过探听、交易、观察推理出世界真相，守住玩家对“世界真在运转”的信任契约。

#### 可复用
1. **“选项互相启用/禁用”的纯数据约束表达**：URR 用数据表规则控制区域生态相容与互斥，完全可以直接复用《无限原野》现有的 `world/ontology/dimensions/*.json`、`server-plugin/kernel/dimensions.mjs` 与表达式引擎 `server-plugin/kernel/rx.mjs`（`rules/load/rx-compile.mjs`）以及 `rules/gen/sample.mjs` 来定义地域、气候、物种、物产、服饰的相容约束——纯数据驱动，不写硬编码分支，也不新增任何内核文件（守住 `kernel/` ≤15 文件上限）。
2. **“先放固定骨架，再绕其生成”的烘焙与落盘管线**：书中 *Spelunky* / ADOM 的“高优先级固定内容 + 程序生成绕行”模式，可直接复用于 `server-plugin/rules/place/region-bake.mjs`、`rules/gen/materialize.mjs` 与 `rules/gen/worldgen-writeback.mjs`：先落定 `world/geo/` 与 `world/people/` 定义的白石镇+5 村地理骨架与关键定锚点，再围绕其生成居民人口、资产禀赋（`economy/endow.mjs`）与社会关系，保证基本生存与交互闭环不断链。
3. **用现有因果事件与确定性重放支撑“单周目鲜活真相”**：引擎已有确定性数学（`kernel/det-math.mjs`）、`saveDigest` 重放与账本因果来源，无需另造“阴谋生成器”；只要把已有规则层产生的真实变化（如市集缺货、某户破产、商路受阻、人物迁徙）接通到玩家可查询的观察/对话动作里，就天然具备 URR 式的“每局不同、查攻略无用”的可发现意义。
4. **用上下文效用规则消除“无意义噪音物品”并先修断链数据**：对应书中《Angband》无用战利品问题，可复用 `economy/valuation.mjs` 与 `client/labels.mjs`、`client/app.mjs` 按当前情境效用呈现关键信息；同时最紧迫的落地点是先修补 60+ 种食饮缺 `material` 导致第 6 天全城渴死的数据缺陷，让基础生存物品先恢复最起码的机制意义。

#### 不适用/需警惕及理由
1. **警惕把开放修仙 RPG 窄化成 URR 式“单一阴谋解谜游戏”**：URR 的整套意义链服务于“破获全球阴谋”这一明确解谜终局；《无限原野》的北极星是“世界上最自由的文字 RPG”，玩家可以选择经商、种田、修仙、游历或社交。是否引入跨区域主线谜团或调查玩法，必须由**「产品拍板」**，工程侧不得擅自定调。
2. **严防 LLM 脱离引擎状态编造“伪《魂》式谜语”**：本章明确警告“无底层系统支撑的神秘能指”会瞬间摧毁玩家契约。若在可选 LLM 叙述层放任模型自由编造未在 `server-plugin/` 状态和账本里登记的隐秘典故或 NPC 线索，玩家一旦顺藤摸瓜发现“查无此事”，不仅违背北极星第 3 条（引擎唯一真相），更会彻底破坏信任感。
3. **严守红线：绝不以“构建意义链”为名新建门禁、审查层或横向庞大子系统**：URR 耗费作者多年独立构建庞杂美学/纹章库；《无限原野》当下正承受治理与横向设计过度膨胀之痛（游戏 1.4 万行 vs. 工具曾达 6.2 万行，`SLIM-1B` 正在瘦身）。必须严守亮圳红线——**只许删和修，不新增门禁或审查层**，绝不允许借本章名义再写一个“意义链校验器”或新开一套 `rules/meaning/` 孤岛模块，而应优先删桩、修通白石镇可玩闭环，用真实游玩验收。
4. **严防借“手工 Vault / 固定秘密链”之名写死特例代码**：书中 DCSS 的“死去的面包师” Vault 或 *Spelunky* 固定秘密链，若被 AI 直接写成 `server-plugin/rules/` 里的特例 `if` 分支或专属登记动作，将直接违反**亮圳永久红线（不准硬编码）**。未来若确需手工奇遇或固定地标模板，也只能以纯数据放入 `world/` 并经由通用规则原语驱动。
5. **不直接照搬硬核 Roguelike 的永久死亡与盲探惩罚**：书中讨论剧透问题的前提是 *NetHack*/*DCSS* 的永久死亡机制；《无限原野》当前已具备 `saveSlot`/`loadSlot`，是否提供铁人模式或限制信息透明度属于核心体验设计，须**「产品拍板」**。

---

## 索引（Index，PDF pp. 332–339 / 书 pp. 313–320）

### 1. 本章具体在讲什么

全书索引共 8 页（`[PDF pp.332–339 / 书 pp.313–320]`），按英文字母 **A–Z** 排列，收录了全书 4 大部分、27 章中的核心算法、设计术语、工具方法、学者/作者人名与经典游戏案例。从结构上看，它既是全书概念的字母检索表，也清晰折射出编者（Tanya X. Short & Tarn Adams）对“游戏程序化生成”知识版图的完整组织方式：

- **A–C（`[PDF pp.332–334 / 书 pp.313–315]`）**：涵盖 `Algorithms, and approaches`（全书核心算法总目录 271–299）、`Artificial intelligence (AI)`（133–141）、`Art toys`（161–173）、`Automated game tuning`（251–264）、`Characters, and personalities`（215–227）等五大主题词簇，以及 *Caves of Qud*、*Crypt generation*、*Continuously Escalating Total* 等专题条目。
- **D–L（`[PDF pp.334–336 / 书 pp.315–317]`）**：聚焦经典游戏案例（*Desktop Dungeons*、*Dungeon Crawl Stone Soup*、*Dwarf Fortress*、*Keep Talking and Nobody Explodes*、*Launchpad*）以及叙事与关卡结构核心词簇：`Emergent narratives, and story volumes`（199–207）、`Generative artwork`（153–159）、`Gestalts`（29–32, 38–39）、`Heightmaps`（279–283）、`Level design`（57–82，含 *Catlateral Damage*、*Dungeonmans*、*Windforge* 三案例）、`Level generation`（83–95，含循环、锁钥属性全分类、图变换与瓦片地图）。
- **M–R（`[PDF pp.336–338 / 书 pp.317–319]`）**：集中收录 `Meaning`（301–311）、`Modular design`（29–41）、`Procedural audio` / `Procedural composition`（*Skipping Stones*，175–183）、`Procedural enemy waves`（143–152）、`Procedural generation (PCG)` 总条目（3–54 规划/风险/用途/输出管理/美学/伦理，及 135–141）、`Procedural generators`（231–250 表达空间/指标/可视化/内容工具）、`Procedural logic`（119–132）、`Procedural worlds`（97–106）、`Puzzle`（107–117）、`Qualitative procedural generation`（103–106, 308–311）、`Random numbers`（271–279）、`Rules generation`（265–269）。
- **S–Z（`[PDF pp.338–339 / 书 pp.319–320]`）**：包含 `Sequence generation`（L-systems / Markov chains，283–286）、`Space filling`（286–292）、`Space partition`（293–298）、四类波次算法条目、`Story, and plot generation`（187–207，含文法、IRRs/SRRs、指标引导生成），以及 *Ultima Ratio Regum (URR)*、*Unexplored*、*Versu*、*Wayward Souls*、*Windforge*、*xxHash*、*Zelda*、*Zubmariner* 等条目，止于书 p.320。

---

### 2. 核心观点、原则与原话要点（附页码）

索引本身不包含新论述，但逐页核对索引条目分布与交叉引用，能提炼出以下关于全书知识结构与编校质量的客观事实：

1. **全书篇幅与术语权重最高的六大支柱主题**：
   - **底层算法工具箱**（`Algorithms, and approaches, 271–299`，`[PDF p.332 / 书 p.313]`）：随机数/种子/哈希/分布、高度图与噪声、序列生成（L-system/马尔可夫链）、空间填充（随机游走/元胞自动机/沉降/王氏瓦片）、空间划分（BSP/Voronoi/Dijkstra 图/树映射）。
   - **PCG 战略规划、美学、模块化与伦理**（`Procedural generation (PCG), 3–27, 43–54` 与 `Modular design, 29–41`，`[PDF pp.336–337 / 书 pp.317–318]`）。
   - **关卡、锁钥拓扑与世界/谜题生成**（`Level design, 57–82`、`Level generation, 83–95`、`Procedural worlds, 97–106`、`Puzzle, 107–117`、`Procedural logic, 119–132`，`[PDF pp.335, 337 / 书 pp.316, 318]`）。
   - **叙事、涌现故事、诗歌与角色人格**（`Story, and plot generation, 187–207`、`Poetry generation, 209–214`、`Characters, and personalities, 215–227`，`[PDF pp.333, 336, 339 / 书 pp.314, 317, 320]`）。
   - **生成空间度量、内容工具与自动调参**（`Procedural generators, 231–250`、`Automated game tuning, 251–264`、`Rules generation, 265–269`，`[PDF pp.332, 337–338 / 书 pp.313, 318–319]`）。
   - **定性世界与意义生成**（`Qualitative procedural generation, 103–106, 308–311` 与 `Meaning, 301–311`，`[PDF pp.336, 338 / 书 pp.317, 319]`）。

2. **全书反复被多章共同援引的核心标杆游戏（跨章高频条目）**：
   - *Caves of Qud*（`38–39, 199, 200, 201, 202, 206, 289, 293, 296`，`[PDF p.333 / 书 p.314]`）：横跨模块化设计、涌现叙事、元胞自动机/BSP/Dijkstra 算法。
   - *Dwarf Fortress*（`9–10, 99, 103, 187, 188, 201, 213, 227`，`[PDF p.334 / 书 p.315]`）：横跨实用主义 PCG、世界史生成、故事文法、涌现叙事、诗歌生成与“失控仿真（untamed simulation）”警示。
   - *Ultima Ratio Regum (URR)*（`103, 138, 140, 141, 302, 308–311`，`[PDF p.339 / 书 p.320]`）：贯穿定性世界生成、AI 对话与方言、意义链设计。
   - *Dungeon Crawl Stone Soup*（`135, 245, 302, 307, 311`，`[PDF p.334 / 书 p.315]`）与 *NetHack*（`137–138, 308, 310, 311`，`[PDF p.336 / 书 p.317]`）：贯穿 AI、内容工具/Vault 与意义/剧透讨论。
   - *Versu*（`216, 217–218, 220, 222, 225, 226, 227`，`[PDF p.339 / 书 p.320]`）：角色人格与对话系统的核心参照。
   - *Spelunky*（`10, 18, 46, 53, 245`，`[PDF p.338 / 书 p.319]`）与 *No Man's Sky*（`8, 102, 305`，`[PDF p.336 / 书 p.317]`）。

3. **如实记录索引中的原书排印错漏与漏收项**：
   - **页码印错**：`[PDF p.339 / 书 p.320]` 在 `Story, and plot generation` 下印作 `"metric-guided generation, 196–1997"`（明显多打了一个 `9`，应为 `196–197`）。
   - **缺失页码**：`[PDF p.336 / 书 p.317]` 条目 `"Player vs. environment (PvE) games"` 后方完全漏印页码。
   - **拼写误植**：`[PDF p.336 / 书 p.317]` 哈希算法印作 `"Murmer, 274"`（规范拼写应为 `Murmur` / MurmurHash）。
   - **第 27 章索引漏收**：对照本章原文（书 pp.301–311），正文重点提出或讨论的 `granularity of interest`（书 p.305）、`chains of meaning`（书 p.308）、`spoilers`（书 pp.302, 310–311）、`conducts`（书 p.308）、`vaults`（书 p.307）、*Ancient Domains of Mystery*（书 p.306）均未被索引单独收录；*Spelunky*（索引漏收书 p.306）和 *Souls*（索引仅收书 p.303，漏收 p.301）亦不完整。

---

### 3. 书里给的具体做法、步骤与案例

作为全书的反向索引工具，这部分最实用的用法是将其整理为一份**按工程/设计问题反查的书页路由表**，便于后续遇到具体卡点时直达对应页码（页码均为原书页码）：

| 遇到的问题 / 工程主题 | 索引主词条与关键子项 | 直达书页范围 | 核心代表案例 |
| :--- | :--- | :--- | :--- |
| **确定性随机与可重放生成** | `Random numbers`: pseudo generators, repeatable series, seeds and hashing (`MD5`/`SHA`/`xxHash`/`Murmer`), rolling dice, normal/weighted distributions | pp. 271–279 | *Elite* (p. 273) |
| **地形高度图与空间划分/填充** | `Heightmaps` (box linear, midpoint displacement, Perlin/simplex); `Space filling` (random walks, cellular automata, settling, Wang tiles); `Space partition` (BSP, Voronoi, Dijkstra maps, tree mapping) | pp. 279–283, 286–298 | *Caves of Qud*, *Game of Life* |
| **模块化组合与避免同质化** | `Modular design`: gestalts, gestalt spaces, mechanics as shared substrates, orthogonality, equivalence of impact, overshadowing module, memorable asymmetry | pp. 29–41 | *Sproggiwood*, *Caves of Qud* |
| **手工内容与程序化融合** | `Level design` (handcrafted integration, architecture generation); `Level generation` (cycles, lock-and-key attributes, graph transformation, tilemaps) | pp. 57–95 | *Catlateral Damage*, *Dungeonmans*, *Windforge*, *Unexplored*, *Zelda* |
| **世界生成与定性深度** | `Procedural worlds` (history, exploration/variation, qualitative generation); `Meaning` | pp. 97–106, 301–311 | *Dwarf Fortress*, *Civilization*, *Minecraft*, *No Man's Sky*, *URR* |
| **逻辑谜题与规则合法性校验** | `Puzzle` (backward from goal, guaranteeing solvability, generating hope); `Procedural logic` (queries, dealing with degenerates, rule validation) | pp. 107–132 | *Desktop Dungeons*, *Keep Talking and Nobody Explodes* |
| **NPC 行为、方言与人格陷阱** | `Artificial intelligence` (ambient behavior, conversations, dialects, emergent phenomena); `Characters, and personalities` (orthogonal, mechanically significant; pitfalls: overgeneralization / overrealism / untamed simulation) | pp. 133–141, 215–227 | *URR*, *Cogmind*, *NetHack*, *Versu*, *Blood & Laurels*, *Dwarf Fortress* |
| **情节文法与涌现叙事** | `Story, and plot generation` (grammars, directed graph, IRRs/SRRs, simulation, metric-guided); `Emergent narratives, and story volumes` | pp. 187–207 | *Crusader Kings 2*, *Caves of Qud*, *Fiasco*, *Darkest Dungeon* |
| **生成空间度量与自动调参** | `Procedural generators` (expressive range, metrics vs. requirements, histograms, distance-based clustering); `Automated game tuning` (simulating, analyzing, visualizing) | pp. 231–264 | *Launchpad*, *Wayward Souls*, *Flappy Bird* |
| **内容安全与生成伦理** | `Ethical` PCG: ban lists, ConceptNet, Google milking | pp. 43–54 | *Argument Champion*, *Tay*, *A Rogue Dream*, *Stellaris* |

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **将索引当作“按痛点精准反查图谱”，而非扩张需求的清单**：全书 27 章横跨从音频、艺术玩具到叙事、算法的广阔领域。结合《无限原野》当前“修通可玩切片”的阶段目标，最值得按索引重点回查的四条高相关链路是：① `Characters, and personalities` 中的三大陷阱（`overgeneralization` 过度泛化、`overrealism` 过度拟真、`untamed simulation` 失控仿真，pp. 225–227）——直指 754 人仿真“第 6 天全城渴死”与 NPC 辨识度不足的现实问题；② `Modular design`（正交性、影响等价、避免掩盖模块，pp. 29–41）；③ `Automated game tuning`（仿真跑局数据分析与可视化调参，pp. 251–264）；④ `Meaning` & `Qualitative procedural generation`（pp. 103–106, 301–311）。
2. **以 *Dwarf Fortress* 的跨章双面教训为鉴**：索引清晰显示 *Dwarf Fortress* 既作为实用主义世界生成与涌现叙事的典范出现（pp. 9–10, 99, 103, 201），也作为 `untamed simulation` 失控仿真的警示出现（p. 227）。《无限原野》在推进百万级人口与复杂规则时，同样需要在“仿真真实性”和“玩家可理解、可游玩体验”之间保持克制与收敛。

#### 可复用
1. **底层确定性原语一一对齐现有仓库模块**：索引中 `Algorithms, and approaches`（pp. 271–299）收录的可重复随机序列/种子哈希、高度图/噪声、空间划分等成熟原语，与《无限原野》已有模块直接对应——`server-plugin/kernel/det-math.mjs`、`save.mjs`（确定性重放 `saveDigest`）、`server-plugin/rules/place/heightfield.mjs` / `grid-geom.mjs` / `region-bake.mjs`。后续修补地形、采样（`rules/gen/sample.mjs`）或寻路/区域连接时，可直接按索引回查对应算法页码，在现有规则/原语层原地修整，无需另起炉灶。
2. **内容安全屏蔽表与现有 `blocklist` 直接呼应**：索引 `Ban lists`（pp. 47–48）对应本项目已落地的 `world/i18n/blocklist.zh.json`（原创与屏蔽词防线），保持纯数据表维护即可，无需新增复杂代码逻辑。
3. **用“轻量化自动仿真诊断”替代重型静态门禁**：索引中 `Automated game tuning`（simulating game / analyzing data，pp. 255–263）与 `Expressive range`（pp. 232–243）的思路，非常适合配合《无限原野》现有的 `tests/e2e/vertical-slice-smoke.test.mjs` 做短周期跑局观测（例如直接跑通白石镇 7 天/30 天确定性仿真，观测存活率、供需、物价与耗时），比写数万行脆弱静态检查更能暴露真问题（如缺 `material` 导致的渴死、未接 `sim-tiers.mjs` 导致的 10.5s/天卡顿）。

#### 不适用/需警惕及理由
1. **大量视听/动作/实时图形主题不适用于本项目**：索引中占比不小的 `Art toys`（161–173）、`Generative artwork`（153–159）、`Procedural audio` / `Procedural composition`（175–183）、`Procedural enemy waves`（143–152）、`Tilemaps`、`GPU`、`Tilt Brush` 等章节，与《无限原野》“规则引擎为核心、473 行极简 Web 前端 `client/` 的文字修仙 RPG”定位无关，不应分散精力或盲目引入。
2. **部分高概念方向须经「产品拍板」，工程层不得擅自扩展**：例如索引中的 `Procedural logic`（随机逻辑谜题生成，pp. 119–132）、`Poetry generation`（自动作诗，pp. 209–214）、`Rules generation`（动态生成游戏规则，pp. 265–269）虽颇具修仙风味想象空间，但目前并非白石镇首片可玩闭环所需；是否纳入中长期规划须**「产品拍板」**。
3. **警惕“看索引补齐全家桶”诱发新一轮架构膨胀与门禁复辟**：《无限原野》前期的核心教训之一就是“对照理论一口气铺开 35 卷设计与 64 个规则模块、同时叠出 6.2 万行治理验收工具”。阅读完本书全部 27 章与索引后，最需警惕的正是把全书目录当成“待办清单”继续加模块或加 `tools/accept/` 验收门禁。必须坚决遵守亮圳红线：**只许删和修，不新增门禁或审查层**、**不准硬编码**、以真实游玩验收为准——先让白石镇+5 村 754 人在玩家手里真正活起来、好玩起来。

---

