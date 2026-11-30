# 《Software Engineering at Google》（Google 软件工程）完整压缩要点

> **版本、笔记构成与文本交代**：Titus Winters、Tom Manshreck、Hyrum Wright 编著，O'Reilly Media 2020 年出版。原精读笔记依据 **O'Reilly 2020 官方免费在线完整 HTML 版**（`abseil.io/resources/swe-book/html/toc.html`，全书 28 篇：Foreword、Preface、Ch.1–25、Afterword；**无纸质/PDF 页码**，本文不编造任何页码）。笔记分 16 单元（`u00–u15`，共 4,476 行）：`u00–u13`（Foreword–Ch.21）由 Gemini 撰写，`u14–u15`（Ch.22–25 与 Afterword）由 DeepSeek 接力完成。纯文本提取未含图像像素（`Fig. 1-1/1-2`、xkcd、Ch.14/16–20/23 等插图仅留图题）；`pr01.html` 邮箱脱敏为 `[email protected]`；Ch.5 脚注 1–8 归于 `u06`；`u14–u15` 如实标注了原提取 txt 编号错位 1 号（如 `ch23.txt` 实为 `ch22.html`）及零星笔误（`ch09` 出现 `lessoned`、Ex 12-13/16 与 Ex 13-6/7/8/11/17/19 笔误、Ch.24 `Eric Reis`、Ch.25 `Graphana` 及未展开前文 `markers`）。

---

## 核心原则

### 一、第一性原理：时间、规模与权衡（Foreword, Preface, Ch.1, Afterword）
1. **软件工程 = 随时间积分的编程（Programming integrated over time）**：编程解决“当下写出能跑的代码”；软件工程是涵盖构思、引入、演化、维护至废弃的全生命周期策略、实践与工具，决定代码能否持续低成本响应必要变更（Ch.1）。Afterword 归纳为**可持续性（Sustainability）**：在预期寿命内随时能为系统“换零件”，并对社会负责（包容、公平、可及）。
2. **三项原则 × 三大支柱**：三原则是**时间与变更**、**规模与增长（人机投入须亚线性扩展）**、**权衡与成本（财务/资源/人力/交易/机会/社会六类成本）**；三大支柱是**文化 → 流程 → 工具**（Ch.1）。
3. **海勒姆定律（Hyrum's Law）**：API 用户足够多时，无论契约如何规定，系统的**所有可观测行为**（顺序、延迟、错误文本、边角副作用等）都会被依赖（Ch.1、14–16、21、25）。“聪明取巧（clever）”在编程是夸奖，在软件工程是指控。
4. **反“工具崇拜”与科学决策**：Foreword 明确反对脱离体量生搬 Google 工具链，决策前自问：开源能拿什么？自建什么？当前规模维护什么才划算？拒斥 `"because I said so"`，用数据、先例与论证达成共识并敢于认错掉头。警惕**杰文斯悖论**（分布式构建隐藏慢编译反纵容依赖膨胀）与**温水煮青蛙**式超线性劣化（Ch.1）。

### 二、团队文化、公平、领导力与生产力度量（Ch.2–7）
1. **破除“天才神话”与 HRT 文化（Ch.2）**：工程是团队事业，代码藏匿源于不安全感，但闭门造车导致错得太晚、偏离需求且 **Bus Factor** 极低。以**谦逊、尊重、信任（HRT）**践行“你不是你的代码”；区分合理试错与一错再错；**无指责 Postmortem** 只修系统不甩锅，且**严禁借事故叠加官僚检查**。
2. **心理安全感、知识共享与公平设计（Ch.3–4）**：**心理安全感**是高效团队第一基石。规模化六病灶：缺安全感、信息孤岛（重复造轮与做法漂移）、单点瓶颈（“我来做更快”）、两极分化、Parroting（盲从）、Haunted Graveyards（不敢碰的古董代码）。遵循 **Chesterton's Fence（先懂其为何存在再改）**；“搜不到的文档等于不存在”；零容忍 *brilliant jerk*；**Readability 是导师而非官僚卡点，短寿命实验代码（`experimental/`）明确豁免**（Ch.3）。Ch.4 强调**偏见是默认状态**，反对“先做主流、边缘留后”，倡导优先服务最难覆盖的边缘群体（*Build with everyone*）；警惕基于偏见的代理指标往往同时给出科学无效结论。
3. **仆人式领导与“Three Always”（Ch.5–6）**：防**“数苹果 vs 种香蕉”**错觉（IC 转管理误以为只有亲自敲代码/加规则才算产出）。*传统经理管“怎么做”，伟大经理定“做什么”并信任团队*；既授权又亲做脏活、放行可逆决策、因人施策（*People Are Like Plants*）、以自主权+精通+意义感驱动，拒绝虚伪“赞美三明治”（Ch.5）。规模化领导遵循 **Three Always**（Ch.6）：① **Always Be Deciding**（看穿质量/延迟/容量等权衡，以长期指标+拆分“治标/治本组”破解“公地集体中毒”）；② **Always Be Leaving**（以“断联休假≥1周”反单点，95% 倾听+5% 标 X 宏管理，**拥有问题而非拥有方案**）；③ **Always Be Scaling**（成功压缩期削半旧摊子人力、拒做组织 `finally` 兜底块、用 **Marie Kondo 20/60/20** 死保关键 20% 丢弃 80% 杂事）。
4. **工程度量红线（Ch.7）**：沟通 $O(n^2)$ 扩张，度量须算 ROI。先过**分诊四问**（尤其“负向结果时如何行动”）；遵循 **GSM（Goals→Signals→Metrics）** 与 **QUANTS 五维权衡（Quality / Attention / Intellectual complexity / Tempo / Satisfaction）** 防片面极值优化。定量与定性冲突时通常定量漏了真信号（Footnote 5）；**绝不能把工程指标用于个人绩效考核**（必致博弈刷分）。

### 三、规范、评审、文档、测试全光谱与弃用（Ch.8–15）
1. **风格、评审与文档（Ch.8–10）**：
   - **Rules vs Guidance（Ch.8）**：每条规则都消耗人类记忆（*Pull Their Weight*），服务于局部推理与读代码优先；20 亿行库**不可能 100% 一致**（`file>team>project>repo`）。普遍绕过规则与执行繁琐是**规则腐化信号**；**禁以技术手段解决社会问题**（反例：按行数硬卡 CL）。格式与简单错误全交零配置自动化工具。
   - **Code Review（Ch.9）**：**代码是负债不是资产**。CR 赢在**可理解性与长期看护**；接受“净改进/足够好”而非完美，坚持“读者永远是对的”；多为单人 `<200 LOC`；**删除往往是最好的修改**；Bug 修复严格聚焦以便回滚，LSC 不借机扩范围。
   - **Documentation（Ch.10）**：文档适用代码同款纪律（VCS/OWNERS/随改同审/过期提醒）。开放 Wiki（GooWiki）因多版冲突、90% 陈旧、读者不能修而惨败，转向源码同库的 **`g3doc`**。每份文档**单一目的**，严格分离 Customer 与 Provider；Landing Page 只做分流；下线死文档胜于静默腐烂。
2. **测试体系与替身哲学（Ch.11–14）**：
   - **Size × Scope 正交（Ch.11）**：Size（Small 单进程禁 IO/sleep；Medium 本机；Large 跨机）× Scope（**80/15/5 金字塔**），避开 **冰淇淋甜筒** 与 **沙漏** 反模式。1% 抖动足以摧毁信任；用轮询+超时替 `sleep()`；贯彻 **碧昂丝法则**；警惕覆盖率沦为 Goodhart 博弈。
   - **不变的单元测试（Ch.12）**：通过公共 API 测行为（状态而非交互）；**纯重构、加新特性、修旧 Bug 绝不该打破既有单测**；测试内零逻辑；**DAMP > DRY**（胜过隐藏逻辑的上帝函数 `validate()`）。
   - **古典派回归（Ch.13）**：**真实实现 > 契约测试过的 Fake > Stub/Mock**；`@DoNotMock` 防契约失真；需脑内单步跟踪被测代码才能配 stub 是红旗，交互断言易成脆弱的 **变更检测器（change-detector tests）**。
   - **大型测试（Ch.14）**：核心价值是**保真度（Fidelity）**——填补单测五大盲区（不忠实替身、**头号宕机源配置错误**、高并发、Hyrum's Law/非预期行为、真空效应涌现缺陷），打破自测 **Working as implemented（而非 intended）** 盲点。坚持**尽可能小的测试**、沿 UI/三方边界切分 SUT，并记住 *"Engineers don't wait for slow tests"*。
3. **弃用与旧存量引力（Ch.15）**：追求最大化**单位代码交付的功能量**。计入双轨胶水、拖慢新系统演进与下线成本后，**原地演进（Evolve in situ）通常远比推倒替换便宜**。弃用受阻关键在于**旧用法存量会持续产生概念与技术引力（pull）吸引新代码效仿**；建议性弃用常退化为“希望不是策略”，强制迁移不能变成“无资金摊派”，须集中专职迁出力量并彻底关闭回流。

### 四、版控、搜索、构建、工具与依赖管理（Ch.16–21）
1. **单仓主干、One-Version 与依赖治理（Ch.16, 21）**：**技术占一半，策略占一半**。WIP 即隐式分支，用长寿命开发分支保稳定是南辕北辙（诱发“开发分支成瘾”），正途是**主干开发 + 运行时开关 + 快稳测试**。无论是 Monorepo 或 VMR，**One-Version Rule** 不可妥协：同仓禁未改名 Fork，跨边界传递**词汇类型**的冲突在任何语言都无解。**同等条件下，优先把问题留在“源码控制”，避开跨组织“依赖管理”**（Ch.21）。SemVer 是有损压缩，SAT 求解为 NP-complete，规模下同时“过度约束”与“过度承诺”；演进方向是 MVS 与基于下游 CI 实测的 **Live at Head**。对外导出 API 绝非免费（分叉税极重）。
2. **搜索、构建、Critique 与静态分析（Ch.17–20）**：
   - **Code Search（Ch.17）**：**How（找范例 ~33%）** 与 **What（读懂逻辑 ~25%）** 最高频；**<200ms** 维系心流；全历史索引让团队敢**直接彻底删掉废代码**；Code Search 良性倒逼浅结构与具名类型代码。
   - **产物型构建（Ch.18）**：**限制人类写任意构建脚本（how）的权力，改为声明式产物依赖（what）纯函数模型，反而大幅提高并发与增量可靠性**；坚持细粒度、最小可见性、严格传递依赖、外部依赖精确锁版本+哈希镜像（禁 `latest`）。
   - **Critique（Ch.19）与 Tricorder（Ch.20）**：成功靠**极简**与**二值化可操作性**；Critique 用 **Attention Set（轮到谁）** 与正向三元评分替代情绪打压。Tricorder 新检查须过四关（易懂、可修、**有效误报率 <10%**、高价值），**取消用户屏蔽设置**以免掩盖垃圾规则（真垃圾直接禁用），贯彻**编译器零警告政策**，把报错写清楚（Guava `%s` 例）。

### 五、规模化变更、CI/CD 与托管计算（Ch.22–25）
1. **LSC 大规模变更（Ch.22）**：仓库越大最大原子变更越小；集中化自动化推进 LSC 使**人力随库规模亚线性增长**；用 **Cattle vs Pets** 区分机械分片与精细手写提交，由 Global approver 批量审正常模式分片，不留“幽灵墓地”（唯一解法是补测试）。
2. **CI 是“左移告警”与密封测试（Ch.23）**：配置须随 RC 一并测；Titus Winters 指出**脆弱测试同构于脆弱阈值告警**（卡“任意不变量”），追求 100% 绿率不理性，**只有违反真实不变量才该失败**，善用回滚；Presubmit 须 **Hermetic（密封）**、快且可行动；*E2E 失败多半先反思测试*。
3. **持续交付（CD，Ch.24）**：**发布只是学习循环的起点**，未达用户验证的在制品是最大浪费；拒绝 YouTube 式慢发越攒越炸的螺旋，用模块化 + 主干 + **定期发车不破例的发布火车** + Flag 隔离 + **只发被使用的功能**，保护产品不被盲目加新活压垮。
4. **托管计算与配置入库（Ch.25）**：迈向统一计算池（Borg/容器/Serverless），区分 Batch（吞吐）与 Serving（延迟，留 slack 给批处理免费复用）；**进程与本地状态一律视作 Transient**，持久真相交外部副本存储；客户端分配 ID 保证**幂等**；**配置必须声明式提交仓库，严防退化的部落知识**；警惕容器与底层实现被 Hyrum 定律锁死及滥开特例导致 API 组合失控。

---

## 具体做法

1. **文化、协作与度量落实（Ch.2–7）**：
   - **Blameless Postmortem 7 要素**、Google X 先用低成本原型证伪再立项；跨组 Noogler 导师、**`g3doc` 源码同库文档** + `go/` 短链 + YAQS 问答 + TotW（Ch.2–3）。
   - **公平三问**（预测力/去偏/跨组标准化）；`Track Happiness` 轮值表平摊脏活；**20/60/20** 按事件驱动与季度清理砍废；以 **Triage 四问 + GSM + QUANTS + 定性经验采样交叉验证**改良工具（Ch.4–7）。
2. **规范、评审、文档与测试矩阵（Ch.8–14）**：
   - **Style Arbiters（4 人共识）** + `clang-format`/`gofmt`/`buildifier`（6 周改 20 万份 `BUILD`）+ 先限后观察安全护栏（Ch.8）。
   - **Critique 评审**：自检 Diff → 原子发评 → LGTM/Owner/Readability → **Attention Set** → 一键采纳行内建议与 `Done`/`Ack` → 正向三态评分（Ch.9、19）。
   - **文档五分法**（Reference 禁废话模板、Design、Tutorials 只编用户步骤 7→4 步、Conceptual、Landing Page 纯导流）+ `go/fresh-source` 三月提醒（Ch.10）。
   - **Testing Grouplet**：Orientation + Test Certified/pH 1–5 + **TotT**；Given/When/Then 命名、Builder 构造、**Real > Contract-Tested Fake > Stub**、禁交互锁死（Ch.11–13）。
   - **大型测试“四阶段模型（SUT→Seed→Action→Verify）”与 10 类实践**：沿 UI/三方边界缩 SUT；**Chained Tests**；**Record/Replay**（post 录、pre 放）；性能**同机 A/B Diff** 与 **A-A 去噪**、Probers/Canary、DiRT/Catzilla；**轮询+超时替 `sleep`**、Dapper `request ID`、直给上下文与 Owner 注解（Ch.14）。
3. **演进、分支、搜索、构建与 CI/CD（Ch.15–25）**：
   - **弃用三件套**：Discovery（Code Search/Kythe/测试预言机/计划停机与改名内部符号探测）→ 集中迁移 → 新变更行提示（一键修）+ 只缩不增可见性白名单 + 增量里程碑（Ch.15、20）。
   - **主干与依赖**：未就绪特性藏于主干 Flag 后；三方库四步渐迁；防“Alice-Bob-Charlie”传递孤儿依赖；引入过**外部 8 问+内部 4 问**（Ch.16、21）。
   - **搜索与构建**：Sparse n-gram + 闪存 + 优先级分片 + 补充召回；Bazel `BUILD` + 1:1:1 + LXC 沙箱 + 哈希镜像 + **ObjFS/Forge**（Ch.17–18）。
   - **LSC 与 CI/CD**：>500 处改走自动化；类型别名/双写非原子迁移 + **TAP 列车**每 3 小时聚合+二分追凶。**Google Assistant** 迁密封测试提速 **14 倍**；**Takeout** 沙箱拦 95% 坏配置、报错直嵌日志链接减排障工时 **35%**、生产与 CI 并行对比、故障打标追踪 **MTTCU**；Search 准点列车与客户端动作 ID 幂等（Ch.22–25）。

---

## 反模式

1. **治理与度量反模式**：脱离体量盲抄大厂流程或搞**无资金摊派**（Foreword、Ch.1、15、22）；事故后不改问题却叠官僚审批与防贼卡点（Ch.1–2、24）；用机械 CL 行数等技术手段解决社会问题（Ch.8）；“数苹果”把建规矩/开会当产出（Ch.5）；拿 LOC/个人指标/虚荣指标刷分博弈（Ch.7）；规矩过载逼出绕路豁免、或靠用户屏蔽掩盖高误报检查（Ch.8、20）；开放 Wiki 碎片化腐烂（Ch.10）。
2. **代码、测试与依赖反模式**：闭门写完才暴露、守着“幽灵墓地”不敢加测试（Ch.2–3、22）；陷入 **冰淇淋甜筒** 或 **沙漏** 测试形态（Ch.11、14）；交互 Mock 造出脆弱 **change-detector tests** 与藏错的 `validate()`（Ch.12–13）；写 `sleep()`、控制流或 **Working as implemented** 假绿测试（Ch.11–12、14）；为 100% 绿率卡死主干或盲目激活死代码（Ch.20、23）；跨边界 Fork、多版本词汇类型冲突、依赖 `latest`、长期双轨不愿下线（Ch.15–16、18、21）。
3. **分支、发布与运维反模式**：**开发分支成瘾**引发定期合并会议（Ch.16、24）；YouTube 式“越慢越怕越攒越炸”螺旋（Ch.24）；关键规则/配置停在团队脑子或口头部落知识而不进仓库（Ch.25）；把需持久化的状态当可随时销毁的“牛”（Ch.25）。

---

## 出处

- Titus Winters, Tom Manshreck, Hyrum Wright (Eds.), *Software Engineering at Google*, O'Reilly Media, 2020（**官方 HTML 在线版 `abseil.io/resources/swe-book/html/toc.html`，无印刷页码**）：
  - `foreword.html`（Camille Fournier）& `pr01.html`（Tom Manshreck）
  - **文化/领导/度量**：`ch01.html`（Titus Winters）、`ch02.html`（Brian Fitzpatrick）、`ch03.html`（Nina Chen, Mark Barolak）、`ch04.html`（Demma Rodriguez）、`ch05.html`（Brian Fitzpatrick）、`ch06.html`（Ben Collins-Sussman）、`ch07.html`（Ciera Jaspan）
  - **规范/评审/文档/测试/弃用**：`ch08.html`（Shaindel Schwartz）、`ch09.html`（Tom Manshreck, Caitlin Sadowski）、`ch10.html`（Tom Manshreck）、`ch11.html`（Adam Bender）、`ch12.html`（Erik Kuefler）、`ch13.html`（Andrew Trenk, Dillon Bly）、`ch14.html`（Joseph Graves）、`ch15.html`（Hyrum Wright）
  - **工具/版控/搜索/构建/静态分析/依赖**：`ch16.html`（Titus Winters）、`ch17.html`（Alexander Neubeck, Ben St. John）、`ch18.html`（Erik Kuefler）、`ch19.html`（Caitlin Sadowski, Ilham Kurnia, Ben Rohlfs）、`ch20.html`（Caitlin Sadowski）、`ch21.html`（Titus Winters）
  - **演进/CI/CD/计算/后记**：`ch22.html`（Hyrum Wright）、`ch23.html`（Rachel Tannenbaum，含 Titus Winters 插叙）、`ch24.html`（Radha Narayan et al.）、`ch25.html`（Onufry Wojtaszczyk）、`ch26.html` Afterword（Asim Husain）

---

## 与本项目可能相关的要点

> 紧密对照本项目（《无限原野》/ `dnd`，Node.js ESM + JSON 表驱动规则引擎，1.4 万行本体曾伴生 6.2 万行治理工具与 5.4 万行先期设计）的教训，严守亮圳红线：**不准硬编码、只许删和修且不新增门禁或审查层、不干预正在跑的 `SLIM-1B`**。

1. **治理倒挂、文档分裂与“旧存量引力”的直接解药（Ch.1、3、6、8、10、15–16、20、22、25）**：
   - 本项目 67% 提交未碰游戏代码、35 卷设计与 126 条裁定互抄打架、`handles.mjs` 式绕行豁免，精准对应书中的 **杰文斯悖论 + 数苹果错觉 + GooWiki 碎裂 + 规则腐化与高误报**。
   - **修法**：按 **20/60/20** 与 Ch.15/17 **依托 Git 历史直接彻底删除** 清理 `server-plugin/rules/` 中真正的 0 调用死导出、`E-ACT-WRITER-NOT-READY` 桩与冲突旧文档，消除误导后续 AI 的“存量引力”；等 `SLIM-1B` 落定后按 Tricorder 四标准淘汰高误报检查；**绝不加任何新门禁、扫描器或审查层**；靠点亮少数入口（`server-plugin/index.mjs`、`kernel/`、`world/` schema、`tests/e2e/vertical-slice-smoke.test.mjs`）的 **well-lit path** 指导新 AI（Ch.17 `How` 找范例 + Afterword）。
2. **用天然确定性底座重塑测试信任，终结假绿与碎测试（Ch.11–14、18、22–23）**：
   - 700+ 测试放过 `feat/s2-n1`“60+ 食饮缺 `material` 第 6 天全城渴死”与“754 人 10.5s/天未接 `sim-tiers.mjs`”，近 35 次合并 17 次改旧测试——正命中 Ch.12–14 **变化检测器 Mock + 配置集成盲区 + 按实现写单测（Working as implemented）+ 任意不变量告警**。
   - **修法**：利用引擎天生 **单进程、完全密封（Hermetic）、确定性重放（`det-math.mjs` + `saveDigest`）** 优势，删掉不检真实不变量（钱物守恒、需求满足、时间推进、`saveDigest` 一致）的脆性 Mock 断言，专注**古典派真实内存+真实 `world/` 数据（白石镇+5 村 754 人）**测试；沿 **`init`/`act`/`saveSlot`/`loadSlot` 公开 API** 与 **可选 LLM 边界**切缝，绝不让 LLM 进自动化验收路径；修实 `tests/e2e/vertical-slice-smoke.test.mjs`（四阶段大型测试 + 配置加载烟雾）并以 **同机 A/B Diff** 校验接通 `sim-tiers.mjs` 或规则重构，报错直吐“第几天/村/人/字段/期望vs实际”（Takeout 做法）。
3. **原地修通、薄依赖与对 AI 协作的结构性改造（Ch.2、5、9、15–16、19、21、24–25）**：
   - 坚持单主干短步合入与原地演进；**绝不误删 `sim-tiers.mjs` 这类重要未接通骨骼**，而是接入主循环；修缺陷直接改 `rules/` 公共原语（如动作入口用客户端 ID 做**幂等去重**）与 `world/` 配置表，严禁单点硬编码；守住 3 个运行时依赖（可顺手将 `opencc-js: ^1.4.2` 改为精确版本），严格区分“牛（可再生缓存/叙述/基线）”与“宠物（持久记忆/关系/账本）”。
   - **对人类 vs 对 AI 的关键差异**：无记忆、无自尊心的多 AI 会话不需要 Critique 式情感缓冲与赞美三明治，反而最怕长上下文稀释与模糊否决；应用 **Attention Set 清晰单轮责任人 + 二值阻断判定（红线/真实试玩）+ 最小精确契约** 替代复杂人工审查流。
4. **明确不适用清单与需「产品拍板」边界**：
   - **不适用**：Bazel/Rosie/TAP/Tricorder/Code Search/K8s/Borg/Serverless/微服务拆分/OWNERS 审批/Record-Replay/自动回滚/新静态门禁（体量不符且违背 L0 ≤15 文件与“只许删修不加门禁”）。
   - **需「产品拍板」**：① 活跃期是否明确**暂不兼容 `saveSlot` 跨版本旧存档**；② **`SillyTavern` 宿主 vs 独立 Web `client/`** 战略定位；③ 754 人多日推演“饥渴/经济/自然死亡可接受区间”与首片核心玩法清单；④ 64 模块/35 卷/126 裁定留砍范围与开关边界；⑤ 远期百万人口烘焙上云及 tick 延后节拍/无障碍可读性尺度。
