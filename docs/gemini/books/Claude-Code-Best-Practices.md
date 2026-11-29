# 《Anthropic Official Claude Code Best Practices & Architecture Docs》逐页精读骨架

- **作者**：Anthropic
- **来源**：`https://code.claude.com/docs/en/best-practices （及 memory / common-workflows / how-claude-code-works）`
- **实际版本**：Anthropic 2026 官方最新文档（原始 Markdown 全文）
- **完整性与异常披露**：完整抓取通读（4 份官方核心文档共 14.6 万字符；注：anthropic.com/engineering/claude-code-best-practices 已官方 301 重定向至 code.claude.com/docs/en/best-practices）。
- **阅读范围**：全部 3 个阅读单元（第 1 页至第 4 页，100% 逐页覆盖、无跳读）
- **完成时间**：2026-11-29 13:01 UTC

---

<!-- unit:u00 pages:1-1 -->

# 《Claude Code Best Practices》逐节精读笔记（u00）

- **来源**：Anthropic Official Documentation — *Best practices for Claude Code*（`https://code.claude.com/docs/en/best-practices.md`；注：`anthropic.com/engineering/claude-code-best-practices` 已官方重定向至本页）
- **阅读单元**：`u00`（网页版单页完整文档，无印刷页码；以下引注统一标注 `[Best Practices §小节名]`，绝不编造页码）
- **原文完整性说明**：全文抓取完整无删节，包含页首文档索引提示、引言与 8 个正文大章及末尾 `Related resources` 索引，共 10 个逻辑单元。注：原文明确提及的模型版本为最新文档中的 **Claude Opus 5.5、Sonnet 5.5、Haiku 5.5、Claude Fable 5.2**（原样记录，不自行篡改）。

---

## 一、引言与总览（Best practices for Claude Code — Overview）

### 1. 本章具体在讲什么
本章作为整篇最佳实践指南的总纲，首先给出页首元提示（通过 `https://code.claude.com/docs/llms.txt` 获取完整文档索引），随后开门见山地提出一个反直觉的起点：**Claude Code 开箱即用（out-of-the-box）的默认行为在大多数情况下已经足够好，不需要用户预先做一堆配置**。接着，作者列举了三项默认机制（自动模式、自动委派子代理、自动压缩上下文），界定了“什么时候默认配置不够用”——即项目存在仅靠读代码无法看到的私有知识、硬性规则或预算约束。最后，本章把几乎所有“会话不如预期”的失败归结为**四大根因诊断表**，直接映射到后文四大核心章节，并交代了无人值守运行章节、过时建议清理章节以及团队级配置独立文档（`admin-setup.md`）的入口。

### 2. 核心观点、原则与原话要点（附页码）
- **三句话总原则** `[Best Practices §Overview]`：*"Get more out of Claude Code: tell Claude what it can't see, give it a check to run, and enforce the rules that can't have exceptions."*（把 Claude 用得更好的三大抓手：告诉它代码里看不到的信息、给它一个能自检的校验、强制执行不能有例外的规则。）
- **默认即够用原则** `[Best Practices §Overview]`：*"in most cases, your first plain prompt in a fresh session already does the right thing, without any setup on your part."* 新终端和 VS Code 会话默认以 `auto mode` 启动（免逐条审批）、主会话通过自动委派子代理保持聚焦、长会话在上下文满之前自动压缩。
- **需要人工配置的唯一触发条件** `[Best Practices §Overview]`：仅当项目存在**单靠读代码无法获知**的知识、规则或约束时，少量前期配置才划算。原文举出 4 类典型盲区：
  1. 活在某人脑子里的部署流程（*"A deploy process that lives in someone's head"*）；
  2. 绝对不能读的文件（*"A file that must never be read"*）；
  3. 任何工作算“完成”前必须通过的检查（*"A check that has to pass before anything counts as done"*）；
  4. 必须控制在其下的花费预算（*"A budget you need to stay under"*）。
- **会话跑偏的四大根因诊断模型** `[Best Practices §Overview]`：
  1. 做出来的东西不是你要的，或每次新会话都要重新挖同一件事 → 缺少仓库里读不到的信息 → 对应 *Tell Claude what it can't see*；
  2. Claude 说做完了但其实没做好 → 它没有办法检查自己的产出 → 对应 *Give Claude a check to run*；
  3. Claude 做了仓库绝不允许的事，或漏了必须执行的步骤 → 光靠提示词无法保证 → 对应 *Enforce the rules that can't have exceptions*；
  4. 结果对了，但耗时、Token 或审批弹窗远超任务价值 → 需要调整默认设置 → 对应 *Change a default*。
- **组织级配置分流注记** `[Best Practices §Overview NOTE]`：面向整个团队的统一配置另见独立页面 *Set up Claude Code for your organization*（`admin-setup.md`）。

### 3. 书里给的具体做法、步骤与案例
- **零配置起步法**：不要一上来就堆砌复杂的配置、规则、钩子与前置文档；先在新会话直接给清晰需求，遇到上述四类具体痛点时，再按诊断表对症下药，只补最小必要配置。
- **文档发现入口**：在深入查阅其他页面前，先读取 `https://code.claude.com/docs/llms.txt` 获取完整页面索引。
- **四步问题分诊路径**：遇到会话异常时，先问“是缺信息、缺自检、缺硬约束，还是默认档位不划算？”，避免把缺自检的问题错当成缺提示词、把缺硬约束的问题错用写更多文档去解决。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - 本项目当前最大反差是“游戏本体 ~1.4 万行 vs 治理与验收工具曾达 6.2 万行、先期设计 35 卷 5.4 万行”，本质上是违背了“默认起步、按痛点最小配置”的原则。用“四大根因诊断表”复盘《无限原野》的痛点非常精准：例如 `feat/s2-n1` 第 6 天全城渴死、754 人推进 10.5s/天，核心属于第 2 类（缺真实游玩级自检，靠 700+ 单测假绿），而非缺更多文字规矩。
- **可复用**：
  - 将“四大根因分诊法”直接用于日常排查子会话/写码会话产出不理想的问题：是卡面信息没写清、缺快速可运行的验证命令、还是默认模型/effort 档位选错，避免一出错就往 `CLAUDE.md` 或 `docs/派活卡头规矩.md` 里继续加条款。
- **不适用/需警惕及理由**：
  - **警惕拿本节当作“去给项目补一套全新配置/门禁”的理由**：严守亮圳 2026-11-29 硬规矩——**只许删和修，不新增门禁或审查层**。本节真正提示我们的是“大多数提前写死的配置本来就多余”，应拿来对照精简现有冗余治理，而不是借题发挥新增治理层。

---

## 二、确定性与非确定性指令（Deterministic and non-deterministic instructions）

### 1. 本章具体在讲什么
本章建立了理解整个 Claude Code 控制面的底层心智模型：用户交给 Claude Code 的每一条指令，本质上只有两类——**非确定性指令（由模型读取并自主决定是否/如何遵守）**和**确定性指令（由 Claude Code 宿主框架 harness 强制执行，不受模型意愿左右）**。作者用一张完整的五维对比表（做什么、能碰什么、何时算完、花多少、谁拍板）映射了几乎所有功能在这两种形态下的对应物，随后明确了取舍原则：**绝大多数时候应该让模型做判断，只有“零例外”的项目级硬边界才值得放进确定性执行层**；反之，把偏好写进钩子就应该删掉。

### 2. 核心观点、原则与原话要点（附页码）
- **二分法定义** `[Best Practices §Deterministic and non-deterministic instructions]`：
  1. **非确定性（Non-deterministic）**：prompt、`CLAUDE.md`、skill；由模型（Claude）读取并决定怎么做。当前模型理解意图能力很强，但**没有任何保证**（*"there's no guarantee that it'll follow your instructions"*）。
  2. **确定性（Deterministic）**：hook、deny 规则、managed setting；由宿主框架（Claude Code harness）在每次触发时**必须执行**（*"Claude Code applies this every time, no matter what the model decided to do"*）。
- **默认交给模型判断的黄金法则** `[Best Practices §Deterministic and non-deterministic instructions]`：*"Most of the time, you want Claude to decide. Almost every guideline has exceptions... With the actual code in front of it, Claude is usually better placed to make that call than a rule you wrote in advance."*（几乎每条准则都有例外；面对眼前真实代码时，模型通常比你事前写死的静态规则更擅长做权衡。）
- **确定性层的适用边界** `[Best Practices §Deterministic and non-deterministic instructions]`：不需要是惊天动地的大事（自动模式默认已拦截生产部署、force push 等高危操作），而往往是**你这个项目特有、可以很细小但绝不能破例**的事（例如绝不手改生成代码 `src/gen/`、新建文件必跑许可证头脚本）。无论你在 `CLAUDE.md` 里措辞多严厉，某一轮遵不遵守仍是模型自己决定。
- **双向纠偏红旗法则** `[Best Practices §Deterministic and non-deterministic instructions TIP]`：*"If you keep adding emphasis to a CLAUDE.md line and Claude still misses it, that's a sign the line belongs in a hook. The reverse holds too: if you have hooks for things that are only preferences, delete them and let Claude decide."*（反复加粗强调仍被漏掉 → 应升为确定性机制；**反过来，只是偏好的钩子应该直接删掉，放手让 Claude 判断**。）

### 3. 书里给的具体做法、步骤与案例
- **五维控制面对照表（全文完整对照）** `[Best Practices §Deterministic and non-deterministic instructions]`：

| 控制维度 | 非确定性（Claude 自主决定） | 确定性（Claude Code 强制执行） |
| :--- | :--- | :--- |
| **做什么（What to do）** | prompt、`CLAUDE.md`、Claude 自行触发的 skills | Hooks、以及仅限人工触发的 skills |
| **能碰什么（What it can touch）** | Auto mode 的分类器（classifier） | Deny 规则、strict 模式沙箱、managed settings |
| **何时算完（When it's done）** | 要求提供证据、`/goal`、`/code-review` | 测试、类型检查、`Stop` hook、CI |
| **花多少（How much it spends）** | Effort 档位、Claude 自己的节奏 | `-p` 下的 `--max-turns` / `--max-budget-usd`、花费上限（spend limit） |
| **谁有最终决定权（Who has the last word）** | Claude 对自己所做改动的总结 | 分支保护（Branch protection）、人工审批合并 |

- **两个项目级确定性正例**：
  - 永不编辑自动生成的客户端目录 `src/gen/`；
  - 每次创建新文件后自动跑许可证头脚本（license-header script）。
- **清理偏好型硬门禁的做法**：逐条审视现有钩子/规则，凡是存在合理例外、属于风格或工程偏好的条款，直接删除钩子，交还给模型结合当前代码上下文自主判断。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - 这条“**反向纠偏原则——把偏好型硬检查直接删掉，让模型面对代码自己判断**”直击《无限原野》病灶！项目里 `tools/accept/` 曾膨胀到 5.9 万行、`docs/审查/现行有效裁定.json` 积攒了 126 条、静态门禁多到出现“把中文正则搬进豁免文件 `handles.mjs` 绕过检查”的反噬现象，正是把大量“本该是设计指导或有合理例外的工程判断”硬塞进了确定性门禁。
  - 同时，五维对照表明确区分了“CI/测试/分支保护/预算上限”等**已有确定性底座**与文字指引的分工：《无限原野》已经在 `.github/workflows/ci.yml`、GitHub `master` 分支保护、`--max-budget-usd 0.65` 上有了确定性防线，不需要再用一堆叠床架屋的软规则和私有扫描器重复兜底。
- **可复用**：
  - 在 `SLIM-1B` 完成后（注意当前不干预正在跑的 `SLIM-1B`），可用本章二分法作为审计尺子，对 `docs/审查/现行有效裁定.json`（126 条）与 `tools/accept/` 残留项做**减法清理**：只留“零例外真红线”（如安全密钥 `SillyTavern/data/*/secrets.json`、版权屏蔽 `world/i18n/blocklist.zh.json`、`tsc`、确定性重放 `saveDigest`），把其余“偏好型/过时型”条款直接删掉。
- **不适用/需警惕及理由**：
  - **严禁借本章去给《无限原野》新建 Claude Code Hooks 或新门禁**：亮圳 2026-11-29 已明确红线——**只许删和修，不新增门禁或审查层**。此外，对于“不准硬编码”这条项目永久红线，切忌试图用静态正则/AST 黑名单硬编码去机械拦截（容易误伤且被绕过），而应靠规则层原语设计 + 真实数据表驱动测试验证。

---

## 三、告诉 Claude 它看不到的信息（Tell Claude what it can't see）

### 1. 本章具体在讲什么
本章解决第一类会话失败——“信息盲区”。核心立论是：现代模型读代码极快且极准，文件结构、代码惯例、测试框架它自己一眼就能看懂，写进提示词或文档纯属浪费注意力；**你唯一应该写下来的，是仓库里根本没有的信息，或者每次新会话都要花几分钟反复挖才能找到的隐性上下文**。全章围绕六种信息供给渠道展开：
1. 写具体的提示词（含直接投喂文件/图片/日志、正确使用 `be ambitious`）；
2. 先让 Claude 访谈自己并产出一份 `SPEC.md`，再开新会话照谱施工；
3. 保持 `CLAUDE.md` 极短（建议 <200 行）并用 `/init`、`/doctor`、`/doctor prompt-audit` 瘦身，个人偏好放 `CLAUDE.local.md`；
4. 用 `.claude/rules/` + `paths:` 把局部规则限定到对应子目录；
5. 把团队特有流程放进 `.claude/skills/<name>/SKILL.md`（按需加载，副作用流程加 `disable-model-invocation: true`）；
6. 通过 CLI、MCP 服务器和类型语言代码智能插件连接外部系统。

### 2. 核心观点、原则与原话要点（附页码）
- **信息写入两问过滤测试** `[Best Practices §Tell Claude what it can't see]`：写任何说明前先问：
  1. *"Could it find this by reading the code?"*（它读代码能找到吗？）
  2. *"Would it actually go and look?"*（它真的会去看吗？）
  如果两个答案都是“是”，**就不要写**（*"If both are yes, leave it out."*）。
- **三类代码里找不到的典型信息** `[Best Practices §Tell Claude what it can't see]`：团队会议敲定的决策、活在个人脑中的部署流程、集成测试所需的环境变量；外加一类“代码里有但每次新会话都要挖好几分钟的隐性事实”。
- **提示词措辞的真相** `[Best Practices §Write a specific prompt]`：
  - `think step by step`、`be thorough` 只是普通提示文本，不是特殊关键字；它们只能在当前 effort 档位内微调，**无法突破 effort 上限**。
  - 仍然真正好用的短语是 **`be ambitious`**：因为 Claude 默认保守解读需求、做最小改动；`be ambitious` 告诉它的是**范围预期（scope）**，而非思考深度。
  - 探索性任务（如 `what would you improve in this file?`）用模糊提示完全没问题，代价只是边聊边纠偏。
- **先访谈成 Spec 再换新会话施工** `[Best Practices §Brainstorm with Claude first]`：没想清楚需求时让 Claude 用选择题访谈你直到写出 `SPEC.md`，然后**开一个干净的新会话**照着 `SPEC.md` 构建（干净上下文 + 书面完成定义），后续也把这份 `SPEC.md` 交给审阅者对照验收。
- **`CLAUDE.md` 注意力税原则** `[Best Practices §Keep CLAUDE.md short]`：*"Claude Code loads CLAUDE.md into every session, which means every line in it takes a little of Claude's attention on every task, whether it's relevant or not."* 每一行都在向**每一个任务**征注意力税，哪怕毫不相关。推荐长度在 **200 行以内**。
- **`IMPORTANT` 失效警告** `[Best Practices §Keep CLAUDE.md short NOTE]`：*"If Claude keeps ignoring a line that is in CLAUDE.md, adding IMPORTANT probably won't fix it."* 原因只可能是二选一：要么文件太长把这行淹没了，要么它是不能有例外的硬规则（应移出 `CLAUDE.md`）。
- **Skill 的按需加载优势与同源过滤原则** `[Best Practices §Put team procedures in skills]`：Skill 对上下文更轻——每会话只加载名称和简介，仅当任务需要时才读全文。同样适用 `CLAUDE.md` 铁律：只写 Claude 自己找不到的内容。有副作用的流程（如发版）必须加 `disable-model-invocation: true`，仅允许用户手动敲 `/release` 触发。
- **外部工具优先级与上下文成本** `[Best Practices §Connect the tools Claude needs]`：外部系统有 CLI（如 `gh`）优先用 CLI（陌生 CLI 指向 `--help` 即可）；无 CLI 再用 MCP。**但已连接的 MCP 服务器即便不用，也会把工具名和说明持续塞进上下文**，不用的应通过 `/mcp` 关闭。

### 3. 书里给的具体做法、步骤与案例
- **具体提示词正反对照表** `[Best Practices §Write a specific prompt]`：
  - 反例：*"fix the login bug"* → 正例：*"users report login fails after the session times out. look at token refresh in src/auth/, write a failing test that reproduces it, then fix it"*（指明症状、目录、先写复现失败测试再修）。
  - 反例：*"add a calendar widget"* → 正例：*"follow the pattern in HotDogWidget.php and build a calendar widget that lets you pick a month and page between years. no new libraries"*（指明参照范式、具体功能、禁止引入新库）。
- **直接投喂原始材料的三招**：
  - 文件：输入 `@路径` 直接内联文件内容；
  - 图片：直接粘贴设计稿或报错截图；
  - 命令输出：管道喂入，如 `cat error.log | claude -p "what's going on here"`。
- **`be ambitious` 示例**：*"build the settings page from the mockup. be ambitious: empty and error states, the save flow wired up, keyboard navigation, not just the layout"*（明确要求空态、错态、保存闭环、键盘导航，不止静态布局）。
- **访谈写 Spec 案例**：*"I want to add rate limiting to the public API but haven't thought it through yet. Interview me until you could write the spec, then write it to SPEC.md."* Claude 会用多选题追问按用户还是按 Key 限流、超限响应策略、不在范围内的事项，直至汇总为 `SPEC.md`。
- **精简 `CLAUDE.md` 样板（仅保留 4 类内容：验证命令、误导性代码陷阱、仓库外决策、已纠正两次的坑）**：
  ```markdown
  # Commands
  - Install: pnpm install
  - Run one test file: pnpm vitest run path/to/file.test.ts
  - Typecheck: pnpm tsc --noEmit

  # Conventions
  - Use the error helpers in src/lib/errors.ts, never throw raw strings
  - src/legacy/ is still live but don't copy its patterns into new code

  # Gotchas
  - Integration tests need DATABASE_URL set, see .env.example
  ```
- **`CLAUDE.md` 体检命令组**：
  - `/context all`：确认会话已加载 `CLAUDE.md`；
  - `/init`：生成初稿，之后主要工作是**删行**（控制在 200 行内）；
  - `/doctor`：提示哪些行 Claude 本就能从代码里读出来、可以删；
  - `/doctor prompt-audit`：揪出写给旧模型的指令、指向已不存在文件的死链、以及互相打架的条款；
  - 个人偏好写入 `CLAUDE.local.md` 并加入 `.gitignore`。
- **按路径局部加载规则样板（`.claude/rules/api.md`）**：
  ```markdown
  ---
  paths:
    - "src/api/**/*.ts"
  ---
  - Validate request bodies with the zod schemas in src/api/schemas/, don't hand-roll checks
  - Every new endpoint needs an entry in openapi.yaml, CI fails without it
  ```
- **人工触发型 Skill 样板（`.claude/skills/release/SKILL.md`）**：带 `disable-model-invocation: true`，分 4 步（确认干净 `main`、跑 `pnpm changeset version` 并提交、按用户可见变更逐条一行总结 PR 到 `CHANGELOG.md`、打 `v<version>` tag 并推送由 CI 发布，严禁本地发布）。
- **连接 MCP 与代码智能**：`claude mcp add --transport http notion https://mcp.notion.com/mcp`，在会话中用 `/mcp` 管理开关；类型化语言安装 code intelligence 插件以直接跳转定义。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **对《无限原野》文档与规矩的体检价值极大**：仓库目前 `CLAUDE.md` 已压到 36 行（本身非常符合短小原则），但 `docs/统一底层设计/` 有 35 卷 5.4 万行、`docs/派活卡头规矩.md`、`docs/审查/现行有效裁定.json`（126 条）、`docs/产品原则.md` 多处并行，且过去曾出现“多份规矩互抄打架”的痛点。用本章“两问过滤测试”和 `/doctor prompt-audit` 思路去审视所有现行指引，把**过时引用、矛盾条款、代码里已明明白白体现的目录结构说明**全部删掉，能显著降低多 AI 会话漂移。
  - **`be ambitious` 与“先立完整切片 Spec 再新会话施工”直击孤岛卡顽疾**：过去《无限原野》拆出大量 0 生产调用的孤岛模块和 `E-ACT-WRITER-NOT-READY` 桩，一个重要原因是派卡描述偏局部、模型保守只做最小骨架。派发竖切可玩功能卡时，明确写清“端到端接进 `server-plugin/index.mjs`、`world/actions/core.json` 与 `client/`，覆盖真实边界状态，不留桩”，就是把 `be ambitious` 落到具体范围定义上。
- **可复用**：
  - **`CLAUDE.md` 补全精准的单测/验证命令**（修正现有文件而非加门禁）：目前《无限原野》的 `CLAUDE.md`（36 行）几乎全是组织流程和硬门槛，却缺少最实用的“本机单测命令、单文件测试命令、`tsc` 命令、本地启动 `tools/host/serve.mjs` 命令、以及 `archive/` 与 `server-plugin/rules/` 易踩坑说明”——按原文标准，**单条最值钱的 `CLAUDE.md` 内容就是跑验证的精确命令**，可直接把过时/重复流程句替换为精确的验证与启动命令（保持总行数精炼）。
  - **关掉无用 MCP、保留精准 CLI**：日常写码会话只保留必要的 CLI（如 `git`、`node`、`orca`），关掉不用的 MCP 服务器，避免白白消耗上下文注意力与 Token。
  - **路径局部规则思路（如后续需要瘦身主文档）**：如果未来发现某些仅涉及 `server-plugin/kernel/`（L0 底座）或 `world/ontology/`（数据表）的坑在全局文件里占篇幅，可把它们从全局指引里**迁出缩减**，而不是堆在全局上下文中。
- **不适用/需警惕及理由**：
  - **警惕拿 `.claude/rules/` 或 `.claude/skills/` 再造一套治理文档层**：项目刚从“规矩互抄打架、文档膨胀”里吃过大亏，且亮圳红线要求**只许删和修，不新增门禁或审查层**。不要为了“学最佳实践”去新建十几个 `.claude/rules/*.md` 或一堆流程 skill；只应精简整合现有文档（`CLAUDE.md`、`docs/派活卡头规矩.md`）。
  - **注意“主会话是否能碰代码/先访谈”涉及团队口径**：原文默认开发者直接和 Claude 互动访谈、即时验证；而《无限原野》当前 `CLAUDE.md` 规定“主会话只调度不写码”。是否放开让主会话在探索/切片原型阶段亲手跑通最小竖切或直接验证手感，属于治理规矩变更，需标明「**产品拍板 / 需亮圳确认**」。

---

## 四、给 Claude 一个可运行的检查（Give Claude a check to run）

### 1. 本章具体在讲什么
本章解决第二类会话失败——“Claude 宣称做完了，但其实没做对”。核心洞见是：**没有可运行校验时，Claude 只能凭“看起来像做完了”停手，实质上把人类降级成了人工测试套件**。作者系统介绍了五类可验证载体、从软到硬的四级严格度阶梯（提示词自检 → `/goal` 监督 → `Stop` hook 强制拦截 → 独立无上下文 `/code-review`），强调了必须索要“可验证证据”而非口头承诺，介绍了端到端运行验收技能 `/verify`，并专门给出两段高价值实操指南：如何针对 `SPEC.md` 做**忽略代码风格（skip style）**的正确性审查，以及如何用 `Stop` hook 配合退出码 2 和 8 次防死循环上限做强制类型检查。

### 2. 核心观点、原则与原话要点（附页码）
- **自闭环第一原则** `[Best Practices §Give Claude a check to run TIP]`：*"Give Claude something it can run that comes back pass or fail. Once it has that, it can keep going on its own and you don't have to watch."*（给它一个能跑出通过/失败的东西，它就能自己形成“改→测→读错→修→重测”的闭环，不必人工紧盯。）
- **无校验的真实后果** `[Best Practices §Give Claude a check to run]`：*"In practice that makes you the test suite, and every mistake sits there until you happen to notice it."*（没有校验时，你就是测试套件，每个 bug 都会潜伏到你碰巧撞上为止。）
- **`CLAUDE.md` 里最具价值的一行** `[Best Practices §Give Claude a check to run]`：*"If your repo already has one of these, the single most useful line in your CLAUDE.md is the command that runs it."*（运行这个检查的命令，是整个 `CLAUDE.md` 里最有价值的一行。）
- **必须索要证据而非口头报告** `[Best Practices §Give Claude a check to run]`：要求 Claude 贴出它跑过的命令与真实输出（或截图）。光说一句 *"All tests pass"* 几乎毫无信息量；读输出比自己重跑快得多，而在无人值守会话里这是你唯一的证据。
- **真实运行验收不可被单测替代** `[Best Practices §Give Claude a check to run TIP]`：完成之后跑 `/verify`，让 Claude 真正构建并运行应用、看实际运行结果——*"That catches the kind of problem that tests and typechecks miss."*（专抓单测和类型检查漏掉的真问题。）
- **审阅提示词绝对不要删掉 `skip style`** `[Best Practices §Review against your spec NOTE]`：*"Don't drop the skip style part of that prompt. A reviewer that's asked to find problems will always find something. If you fix every finding, you end up with extra abstraction layers and tests for cases that can't happen."*（被要求找茬的审阅者永远能挑出毛病；如果你把每条意见都改掉，最终就会长出一堆多余抽象层和为不可能发生的情况写的测试！）
- **独立审阅者的价值在于无沉没推理偏见** `[Best Practices §Give Claude a check to run]`：`/code-review` 在从未看过开发对话的新鲜子代理里审 diff，不会被“当时写代码时的推理过程”带偏。

### 3. 书里给的具体做法、步骤与案例
- **五类可用作“通过/失败”检查的载体**：
  1. 单个测试文件；
  2. 构建（build）的退出码；
  3. Linter；
  4. 将输出与基线夹具（fixture）做 diff 的脚本；
  5. 与设计稿并排对比的浏览器截图（Chrome 集成）。
- **四级严格度阶梯（由软到硬）**：
  1. **提示词要求**：`run the auth tests after, and keep going until they pass`（零配置，Claude 自己决定何时满意）；
  2. **目标检查 `/goal`**：`/goal all tests in tests/auth pass and lint is clean`（每轮结束后由独立模型对照会话检查是否达标，专治长后台任务中途交一份“进度总结”就提前收工）；
  3. **`Stop` hook 强制拦截**：每当 Claude 试图结束本轮时由宿主跑脚本，返回退出码 `2` 就把它打回去继续干，直到通过或触达拦截上限；
  4. **独立审阅 `/code-review`**：干净子代理不看过程对话，只看 diff。
- **按 Spec 验收的精准审查提示词模板**：
  ```text
  use a subagent to review the rate limiter diff against SPEC.md, check every requirement is implemented and the listed edge cases have tests, report gaps that affect correctness and skip style
  ```
- **用 `Stop` hook 强制类型检查的配置案例（`.claude/settings.json`）**：
  ```json
  {
    "hooks": {
      "Stop": [
        {
          "hooks": [
            { "type": "command", "command": "pnpm tsc --noEmit 1>&2 || exit 2" }
          ]
        }
      ]
    }
  }
  ```
  - **关键机制细节**：退出码 `2` 触发拦截；通过 `1>&2` 把编译器标准输出重定向到 `stderr`，因为 Claude Code 会把 `stderr` 回传给 Claude 作为“为何还不许停工”的原因。
  - **防死循环保底机制**：如果连续 **8 次**拦截之间没有任何工具调用，Claude Code 会覆盖下一次拦截并强制结束回合；可通过环境变量 `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP` 调高上限。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **“`/verify` 真实运行抓单测漏网之鱼”完美命中《无限原野》头号痛点**：《无限原野》写了 700+ 文件 3 万行单测，却依然出现了“世界只有 2 个动作可玩”“第 6 天全城渴死（60+ 种食饮缺 `material`）”“754 人跑一天要 10.5 秒”“测试按 bug 误差反算断言假绿”。与其维护庞大脆弱的静态验收框架，不如给写码会话一个**秒级可跑的真实游玩竖切验收命令**（跑真实 `server-plugin/index.mjs` + `tests/e2e/vertical-slice-smoke.test.mjs` + 多天推进无非正常饿死/渴死 + 性能耗时输出），并在汇报中强制贴出原始运行输出作为证据。
  - **“审阅必加 `skip style`”对本项目的审卡文化是及时雨**：项目存在 Opus/Gemini 审卡 + “无免复核逃生门”的严苛循环，若审卡者每次都为挑刺而挑刺，就会倒逼写码者堆砌过度抽象层、把本可直白的规则拆成浅模块、甚至为不可能发生的边界补假测试。在现有审卡提示词中**直接修改加入 `skip style`，只报影响正确性/北极星/真实可玩性的实质缺陷**，能立刻减少返工与过度设计。
- **可复用**：
  - **直接复用“原始输出证据”习惯**：无论本机还是腾讯云 `dnd-runner`，要求每次验证直接贴出真实执行的命令、关键断言输出、推进天数/存活统计/耗时与 `saveDigest`，拒绝只写一句“全部测试已通过”。
  - **复用“端到端真实运行验证（对标 `/verify`）”**：本地起 `tools/host/serve.mjs` + 打开 `client/` 或走真实 `server-plugin/index.mjs` 跑完整玩家动作循环，契合亮圳最新要求——**以真实游玩验收为准**。
- **不适用/需警惕及理由**：
  - **严禁新增 `Stop` hook 或 `/goal` 审查层**：亮圳红线明确“**只许删和修，不新增门禁或审查层**”。本项目已有 `.github/workflows/ci.yml`（含 `npx tsc --noEmit --allowJs --checkJs` 与全量单测）和既定审卡链路，若再在仓库叠加 `Stop` hook 或 `/goal` 监督模型，只会把反馈拖得更慢、继续膨胀治理成本（而且《无限原野》部分全量验证本来就在 CI/云机跑，不适合在每轮交互末尾阻塞）。
  - **警惕对旧验收测试“按结果修断言”**：把测试当检查的前提是测试本身反映真实玩法和世界规则；如果测试只是锁死内部实现细节（导致近 35 次合并有 17 次被迫改旧验收测试），应**删修脆弱测试**，而非用钩子死锁它们。

---

## 五、强制执行不能有例外的规则（Enforce the rules that can't have exceptions）

### 1. 本章具体在讲什么
本章解决第三类会话失败——“绝不允许发生的事发生了，或必须执行的步骤被漏掉了”。作者承接第二章的二分法，手把手示范如何把原本写在 `CLAUDE.md` 里却“几乎总是生效但不能百分百保证”的三类规则，迁移到 Claude Code 宿主层强制执行：
1. **用 Hooks 强制执行步骤**：区分确定性 handler（`command` / `http` / `mcp_tool`）与非确定性 handler（`prompt` / `agent`），给出 `PostToolUse` 自动格式化与 `PreToolUse` 禁止修改敏感目录的实战；
2. **用权限规则（`allow`/`ask`/`deny`）与 OS 级沙箱（`/sandbox`）限制访问**：剖析规则只匹配“工具调用而非意图”的边界漏洞，以及如何与严格沙箱模式配合封堵安全口子；
3. **规则生效作用域的三层划分**（个人、仓库、组织托管），并以一句极其清醒的克制原则收尾：**把强制执行的规则集维持在很小规模，如果膨胀到 40 条，绝大多数其实都只是偏好**。

### 2. 核心观点、原则与原话要点（附页码）
- **硬规则与指导原则的分野** `[Best Practices §Enforce the rules that can't have exceptions TIP]`：*"If something has to happen every time, make it a hook, a deny rule, or a managed setting. CLAUDE.md is for guidelines, and Claude is allowed to decide a guideline doesn't apply."*（必须每次发生的进 hook/deny/managed setting；`CLAUDE.md` 放的是指导原则，Claude 被允许在合适时候判断它不适用。）
- **`prompt`/`agent` hook 并非确定性执行** `[Best Practices §Enforce steps with hooks]`：*"A prompt or agent hook asks another model to decide, so it isn't deterministic either."* 真正要强制执行，必须用 `command`、`http` 或 `mcp_tool`；且对安全关键钩子（如密钥扫描）要加 `onFailure: "block"`，防止钩子自身崩溃或超时反而放行危险操作。
- **钩子零例外原则** `[Best Practices §Enforce steps with hooks]`：*"Don't overdo it, though: a hook is for a rule with zero exceptions, and `Prefer named exports` has plenty, so that one stays in CLAUDE.md."*（宁缺毋滥，只有“零例外”规则配进钩子。）
- **权限规则只匹配工具调用，不匹配意图** `[Best Practices §Limit access with permission rules and the sandbox]`：*"Rules match tool calls, not intent, so it's worth knowing where the edges are"*：
  - `Read` deny 规则能拦 `Read` 工具，也能拦常见读文件 Bash 命令（如 `cat .env`）；
  - 但拦不住一个打开该文件的脚本；
  - `WebFetch` 的域名 deny 规则拦不住同一域名的 `curl`，除非开启 OS 级沙箱。
- **Auto mode 分类器不能替代硬规则** `[Best Practices §Limit access with permission rules and the sandbox WARNING]`：*"Auto mode is a classifier model judging each action rather than a hard rule. It's good at that, but like any judgment call it can be wrong... so your 'never' rules belong in deny rules or hooks."*（分类器本质也是判断，会出错、可被调参或被组织关闭，因此“绝不”类底线必须用 deny 规则或钩子。）
- **强制规则集规模红旗——“40 条警戒线”** `[Best Practices §Choose who a rule applies to]`：*"Whatever the scope, keep the enforced set small. Every hook and deny rule will occasionally fire when it shouldn't, and someone has to maintain each one. If you ever find yourself at forty of them, most are probably preferences that Claude could have weighed on its own."*（每条强制规则都会偶发误伤且都要人维护；**一旦攒到 40 条，说明绝大多数本来就是可以交给 Claude 自己权衡的偏好**。）

### 3. 书里给的具体做法、步骤与案例
- **三类典型规则从 `CLAUDE.md` 迁出的映射案例**：
  1. `Never read .env` → 迁为权限 `deny` 规则（所有模式含 `auto` 和 `bypassPermissions` 下都生效）；
  2. `Always run the formatter after editing` → 迁为 `PostToolUse` hook；
  3. `Don't touch the migrations folder` → 迁为 `PreToolUse` hook（对 `migrations/` 下路径返回退出码 2）。
- **`PostToolUse` 自动格式化配置案例（`.claude/settings.json`）**：
  ```json
  {
    "hooks": {
      "PostToolUse": [
        {
          "matcher": "Edit|Write",
          "hooks": [
            { "type": "command", "command": "f=$(jq -r '.tool_input.file_path') && npx prettier --write --ignore-unknown \"$f\"" }
          ]
        }
      ]
    }
  }
  ```
  - 也可直接让 Claude 代写钩子（如 `write a hook that blocks edits to the migrations folder`），然后用 `/hooks` 查验。
- **权限规则配置案例（`.claude/settings.json`）**：
  ```json
  {
    "permissions": {
      "allow": ["Bash(pnpm tsc --noEmit)"],
      "ask": ["Bash(git push *)"],
      "deny": ["Read(./.env)", "Read(./.env.local)", "Read(./secrets/**)"]
    }
  }
  ```
- **OS 级沙箱与严格模式**：在会话中输入 `/sandbox` 开启（支持 macOS、Linux、WSL2），沙箱会同时继承 `Read` deny 与 `WebFetch(domain:...)` 规则；默认允许 Claude 请求在沙箱外重试被拦命令，如需彻底禁止重试，在 `/sandbox` 的 **Overrides** 标签开启 **Strict sandbox mode**。
- **三层配置文件作用域对照**：
  - **个人独享**：`.claude/settings.local.json` 与 `~/.claude/settings.json`（点“Yes, and don't ask again”写入前者）；
  - **仓库共享**：`.claude/settings.json`（提交进仓后全员生效；`deny` 立即生效，`allow` 和 hooks 需等各人接受文件夹的 workspace trust 对话框后生效）；
  - **组织强制**：Managed settings（管理控制台、MDM 或 `managed-settings.json`），任何个人配置均无法覆盖，是安全团队策略的唯一可靠位置。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **“40 条警戒线”简直是为《无限原野》量身定做的诊断书！** 官方直言：强制规则攒到 40 条就说明大多数都是过度干预的偏好，每条都会误伤并耗费维护人力。反观《无限原野》：`docs/审查/现行有效裁定.json` 有 **126 条**，`tools/accept/` 曾包含 `items.json`、`criteria.json`、`cases.json`、`scanclasses.json` 与大量 `detectors/*.mjs` 合计 5.9 万行，导致近 200 笔提交中 67% 都在服务治理/门禁而非游戏本体！这印证了亮圳“**只许删和修，不新增门禁或审查层**”与 `SLIM-1B` 瘦身方向的绝对正确。
  - **认清“规则匹配工具调用而非意图”的漏洞本质**：项目里之前静态门禁被“把中文正则搬进豁免文件 `handles.mjs`”绕过，正是静态机械检查抓不到真实意图、反而诱发绕过行为的活教材。
- **可复用**：
  - 仅针对**已存在且绝对零例外的安全红线**（如禁止读取 `SillyTavern/data/*/secrets.json`），理解现有权限边界（注意本项目运行在 Windows 环境，原文明确标注 `/sandbox` 仅支持 macOS / Linux / WSL2，原生 Windows 下不能指望 Claude Code 的 `/sandbox` 兜底，更要依赖环境变量 `DEEPSEEK_API_KEY` 与仓库物理隔离）。
- **不适用/需警惕及理由**：
  - **严禁照搬本节去给仓库新增 `.claude/settings.json` 的 `PreToolUse`/`PostToolUse` 钩子或新权限门禁**：严格遵守亮圳 2026-11-29 硬规矩——**只许删和修，不新增门禁或审查层**，且在 Windows PowerShell 环境下，原文基于 `jq` + POSIX shell 的 `PostToolUse` 脚本本身也存在平台兼容性问题。
  - **不要用 `prompt`/`agent` hook 替代现有机制**：原文已点明那只是让另一个模型做非确定性判断，徒增 Token 与延迟，在本项目“三方模型族 + CI”体系之外叠床架屋毫无必要。

---

## 六、调整默认配置（Change a default）

### 1. 本章具体在讲什么
本章解决第四类会话失败——“结果对了，但花的时间、Token 或审批打断远超任务价值”。作者先列出新会话的 4 个默认决定（auto mode、Claude Opus 5.5 + medium effort、自动委派子代理、自动压缩），建议先别乱动，直到真实感到太慢/太贵/太吵时用 `/usage` 定位瓶颈，再对这四个旋钮分别微调：
1. 权限模式（Manual vs Auto vs `bypassPermissions`，Auto 分类器的默认拦截项、连续拦截回退机制、以及 `~/.claude/settings.json` 中 `autoMode` 配置的生死陷阱）；
2. 模型与 Effort 档位（`low`/`medium`/`high`/`xhigh`/`max` + 单次 `ultrathink`，以及 Opus 5.5 / Sonnet 5.5 / Haiku 5.5 / Fable 5.2 分工）；
3. 子代理的真实成本与收益（何时值、为何可能更慢、如何用 Haiku 和只读 `reviewer.md` 控费）；
4. 成本与上下文控制（1M 窗口下的隐性费用、Prompt Cache 1 小时 vs 5 分钟过期机制、`/usage`、`/clear`、`/compact` 与后台 Token 消耗源）。

### 2. 核心观点、原则与原话要点（附页码）
- **先测后调原则** `[Best Practices §Change a default TIP]`：*"The defaults are good enough to leave alone until a task costs more time, tokens, or interruptions than it should. When that happens, run `/usage` in the session to see where it went."*
- **权限模式两端的隐性代价** `[Best Practices §Change the permission mode]`：
  - Manual 模式：看似安全，但*"after the tenth prompt you start approving without reading, and nothing moves while you're away from the keyboard"*（弹 10 次以后人就会不看直接狂点同意，产生审批疲劳，且离席即停工）。
  - `bypassPermissions`：只适合一次性可丢弃容器（disposable container）。
- **Auto mode 的工作原理与回退阈值** `[Best Practices §Change the permission mode]`：独立分类器按固定顺序审查操作，默认拦截 5 类高危动作：`curl | bash`、生产部署与迁移、覆盖他人工作的 force push、向外部端点发送敏感数据、以及看起来由“Claude 读到的外部内容”而非用户驱动的操作（防间接提示注入）。连续拦截 **3 次**或累计拦截 **20 次**后，auto mode 暂停并退回人工询问。
- **对话里口头声明边界不可靠** `[Best Practices §Change the permission mode NOTE]`：在对话里说 `don't push until I've reviewed` 会被分类器视为拦截信号，但它终究是模型读记录，**压缩上下文时可能丢失**，重要边界仍须写进 deny 规则。
- **`autoMode` 配置的两大严重警告** `[Best Practices §Change the permission mode WARNING]`：
  1. **每个列表必须保留 `"$defaults"`**：漏掉会导致你的自定义项**整块覆盖**内置规则（丢失 `environment` 默认上下文、`allow` 默认豁免以及 `soft_deny` 对 force push/生产部署的拦截）；
  2. **`autoMode` 只能写在 `~/.claude/settings.json`**：分类器会**直接忽略**项目级配置文件中的 `autoMode` 块！
- **Effort 档位与“过度思考”警告** `[Best Practices §Change the model and effort]`：
  - `medium` 是 Claude Fable 5.2 / Opus 5.5 / Sonnet 5.5 / Haiku 5.5 的默认值，足够日常明确需求；
  - `max` 只留给无人值守的高难问题（如挖安全漏洞）：*"On ordinary tasks it tends to overthink, so you pay more for an answer that may be no better than high would have given you."*（普通任务开 `max` 容易过度思考，花更多钱却未必比 `high` 更好。）
- **子代理的真相——并行与隔离，而非更聪明** `[Best Practices §Know what subagents cost]`：*"And by default it's the same model (or a smaller one) on the same task. You get parallelism or a fresh pair of eyes out of it, but not a smarter answer."* 子代理既花 Token（独立请求、计入同一配额），有时还更**慢**（全新子代理得重新收集主会话已有的上下文）。
- **1M 窗口不等于免费上下文** `[Best Practices §Keep cost and context down]`：虽极少爆窗口，但每轮请求都要重发整个对话历史——同一个会话串着干 4 个无关任务，干第 4 个时每轮都在重复为前 3 个付费。缓存未过期时有折扣，**一旦过期就是全价**。
- **Prompt Cache 过期时钟与后台偷跑** `[Best Practices §Keep cost and context down NOTE]`：
  - 订阅制缓存寿命约 **1 小时**；API key / 云厂商 / 用量抵扣（usage credits）仅 **5 分钟**；**子代理默认也只有 5 分钟**（除非另配）。
  - 订阅制 1 小时缓存下，超过约 200K tokens 的空闲会话会在缓存过期前自动压缩（例如午饭回来从摘要继续）；若根本不需要旧历史，直接开新会话仍更省钱。
  - `/loop`、`/goal` 的每轮检查、以及 Claude 自己拉起的子代理会在你没打字时持续发请求耗额度。

### 3. 书里给的具体做法、步骤与案例
- **Auto mode 误拦调优案例（`~/.claude/settings.json`）**：用自然语言（而非复杂模式串）描述可信基础设施和日常安全操作，可用 `/auto-mode-setup` 自动从项目和近期会话起草 `environment`：
  ```json
  {
    "autoMode": {
      "environment": [
        "$defaults",
        "Source control: github.com/example-org and every repo under it",
        "Trusted internal domains: *.internal.example.com"
      ],
      "allow": [
        "$defaults",
        "Deploying to the staging namespace is fine, it's isolated from production and resets nightly"
      ]
    }
  }
  ```
  - 查看被拦记录与手动放行重试：`/permissions` → **Recently blocked**。
  - 切回手动模式：`Shift+Tab` 轮换或 `claude --permission-mode manual`；若手动弹窗太多，运行 `/fewer-permission-prompts` 扫描近期记录中的常见只读 Bash/MCP 调用并加入 `.claude/settings.json` 白名单。
- **模型与 Effort 精细选档清单**：
  - `/effort high` 或 `xhigh`：别人写的代码里的 bug、偶发失败测试（flaky test）、需要找齐所有旧结构读取者的 schema 变更；
  - `/effort low`：人步步紧盯的快节奏往返（头脑风暴、初版草图、跨几个文件改名）；
  - `/effort max`：无人值守硬骨头（如安全漏洞挖掘）；
  - 单轮临时深思：在该条提示词里写 `ultrathink`（不改全局档位）；
  - 模型切换：Opus 5.5 默认全能，Sonnet 省钱做常规活，`/model fable` 用 Claude Fable 5.2，Haiku 跑简单子代理。
- **只读审阅子代理实战模板（`.claude/agents/reviewer.md`）**：
  ```markdown
  ---
  name: reviewer
  description: Reviews changed files against the spec they were built from. Use after implementing a feature, before opening the PR.
  tools: Read, Grep, Glob
  ---
  You're reviewing code you didn't write. Compare the changed files against the spec you're given,
  check that every requirement is implemented and the listed edge cases have tests,
  and report only the gaps that affect correctness. Skip style.
  ```
  - 关键点：通过 `tools: Read, Grep, Glob` 由宿主强制禁止编辑（而非口头嘱咐）；简单任务子代理设 `model: haiku`；要求子代理返回简短摘要以免撑爆主上下文；用 `/usage` 审计各类子代理的额度占比。
- **控费三板斧**：
  1. `/usage`：Pro/Max/Ultra/Team/Enterprise 按 skill、subagent、plugin、MCP 拆分账单，并高亮占比 >10% 的长上下文或高频 cache miss；
  2. 无关任务之间直接 `/clear`（零成本；`/clear oauth-migration` 可同时给离开的会话命名方便日后找回）；
  3. 需保留主线时用带焦点的 `/compact keep the API changes and the test commands`（注意在长会话且缓存已过期时，`/compact` 本身就是一次昂贵大请求）。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **精确解释了《无限原野》多模型/子代理成本与速度规律**：
    1. 本项目用 Claude Ultra 会员（1 小时缓存）跑常态档（Sonnet 写 / Haiku 出题 / Opus medium 审），降级档走 API（5 分钟缓存）。官方明确指出 **API 与子代理默认缓存只有 5 分钟**——这意味着通过 `tools/dispatch/dispatch.mjs` 走 API 或派多轮子代理时，只要中间人工审批/等待超过 5 分钟，下一轮就是全价重算上下文！这解释了为什么长对话和反复返工会急速烧额度。
    2. **Effort 选档指导极其实用**：像《无限原野》查 `feat/s2-n1`“第 6 天全城渴死”或跨 64 个规则模块改 schema/接 `sim-tiers.mjs` 这类“必须找齐所有旧数据结构读取者”的任务，才值得把 Opus/Sonnet 调到 `high`；平时主会话做轻量调度、或跨文件简单改名，开 `low`/`medium` 更快更省；不要无脑开 `max` 引发过度设计与自我加戏。
  - **用 `/usage` 实测数据说话**：当前亮圳给了 Claude Ultra 会员，在日常主会话和 Orca 会话中直接用 `/usage` 看 skill/subagent/MCP 的真实占比和 cache miss 警报，比拍脑袋猜“是不是额度不够了”科学得多。
- **可复用**：
  - **直接复用“任务切换即 `/clear`”与本项目主会话换班制配合**：《无限原野》`CLAUDE.md` 已规定“每合完 3–5 张卡 / 每天一次 / 自动压缩两次以上换新主会话”，并靠 `state.json` 落盘与 `docs/状态快照.generated.md` 接班。这与官方“切任务就 `/clear`、避免前 3 个任务拖累第 4 个任务并节省缓存外全价费用”高度契合。
  - **复用“子代理默认只图并行或独立视角，不图更聪明”来审视现有派活**：不需要为了“更聪明”把一个简单核对再拆套娃子代理（反而多花上下文重建时间与 Token）；只把真正独立的并行任务、长日志读取、和无偏见审卡交给子代理/独立会话。
- **不适用/需警惕及理由**：
  - **不新增 `.claude/agents/reviewer.md` 新审查层**：项目已经有明确的三方模型族审卡流程（Opus/Gemini 审 Sonnet/DeepSeek），严守亮圳红线“**只许删和修，不新增门禁或审查层**”，只需把 `Skip style` 理念修进现有审卡提示，而不是再多建一层代理审查。
  - **模型代号差异与 DeepSeek 限制**：原文提到 Opus 5.5 / Sonnet 5.5 / Haiku 5.5 / Fable 5.2，实际调度仍以本地账号/API 可用模型及 `CLAUDE.md` 现行配额规则为准（如降级档只许 `deepseek-flash`、严禁 `v4-pro`；任何变更三方模型族规则的调整均属亮圳亲定口径，须「**产品拍板 / 亮圳确认**」）。
  - **警惕 `autoMode` 配置踩坑**：如果本机使用 Claude Code 且要配置 `autoMode`（如允许常规 `node`/`npm test` 命令），务必记死两条红线：只能放 `~/.claude/settings.json` 且必须保留 `"$defaults"`，切忌写进项目 `.claude/settings.json`（无效）或删掉 `"$defaults"`（清空默认高危拦截）。

---

## 七、引导与纠偏会话（Steer the session）

### 1. 本章具体在讲什么
本章篇幅短小精悍，聚焦**人类在交互会话中的实时操控手感**。作者直言：任何静态配置都替代不了“盯紧第一分钟、一跑偏立刻按 `Esc`”。全章梳理了会话纠偏的 5 个核心操作键/命令：`Esc` 立即打断并保留进度、`/rewind`（或空输入框连按两次 `Esc`）回滚代码/对话或局部摘要、**“两次纠偏失败即 `/clear` 重写提示词”铁律**、不污染历史的旁路提问 `/btw`、以及跨多天任务的命名与恢复（`/rename`、`claude --resume`、`claude --continue`），并给出了一个极容易踩坑的 Checkpoint 边界警告（Bash 改动不可回滚）。

### 2. 核心观点、原则与原话要点（附页码）
- **实时纠偏黄金法则** `[Best Practices §Steer the session TIP]`：*"Watch the first minute, press `Esc` the moment Claude drifts, and after two failed corrections run `/clear` and write a better prompt instead of a third."*（盯紧第一分钟，一偏就按 `Esc`；**同一件事纠偏两次还错，立刻 `/clear` 重写好提示词，绝不做第三次纠偏**。）
- **为什么禁止第三次纠偏** `[Best Practices §Steer the session]`：第三次纠偏不会让模型突然开窍，只会把“已经包含两次失败尝试的污染上下文”越滚越大，迫使 Claude 每轮反复重读自己的错误路径；`/clear` 加一条吸收了教训的新提示词，几乎每次都完胜。
- **低风险大胆试错机制** `[Best Practices §Steer the session]`：借助 `/rewind` 把代码、对话或两者一起回退到之前的提示点，使得“先大胆尝试更彻底的方案，不行就回退”几乎没有心理与操作成本。
- **Checkpoint 不能替代 Git 的硬警告** `[Best Practices §Steer the session WARNING]`：*"Checkpoints cover the files Claude edited with its own file tools in your main conversation, so a file that only a Bash command touched isn't restored. They work alongside git rather than replacing it."*（检查点只跟踪主会话里 Claude 用自有文件工具改过的文件；**凡是只通过 Bash 命令改过的文件，`/rewind` 不会恢复**，也不能替代 Git。）

### 3. 书里给的具体做法、步骤与案例
- **五个必须背熟的会话操控指令**：
  1. `Esc`：动作进行中立即刹车，保留此前所有已完成工作，直接重定向；
  2. `/rewind`（或在空输入框按两次 `Esc`）：打开回退菜单，可选回退代码、回退对话、两者都回退，或把已经过时的一段对话原地总结压缩；
  3. `/clear`：两纠不改时彻底清场，把前两轮暴露出的约束揉进一条清晰的新提示词重新开局；
  4. `/btw`：顺手问一个旁路小问题，答案**不会写进对话历史**，不污染主任务上下文；
  5. 跨天长任务接续：会话内执行 `/rename oauth-migration` → 之后在终端用 `claude --resume oauth-migration` 完整恢复（连同 checkpoints 一起恢复）；或直接用 `claude --continue` 续接最近一次会话。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **“两纠不改立刻清场重启”直接治《无限原野》的死磕返工病**：在 Orca 多工作树写码或审卡修改轮里，一旦子会话修某个复杂 bug（如经济守恒双分录账本 `ledger.mjs` 或确定性重放 `saveDigest` 漂移）连改两轮都不对，继续在满是错误尝试和审卡扯皮的旧会话里打补丁，只会越改越歪甚至诱发“改测试降门槛/凑假绿”。应直接重开干净会话，把前两轮踩出来的根因与反例浓缩成一份干净的重派指令。
  - **盯紧前 1 分钟防止架构漂移**：AI 写码最容易在前 60 秒选错切入层（比如把本该放 `world/` 数据表或 `server-plugin/rules/` 的东西写进 `server-plugin/kernel/`，或写出针对单个物品/意图的硬编码特例）。盯紧开局方案方向，比等写完 800 行再靠严苛审卡打回省十倍成本。
- **可复用**：
  - **`/btw` 随时查代码细节不脏上下文**：主会话统筹或写码过程中想临时确认某个文件导出或规矩细节，用 `/btw` 提问不把噪音留在主对话里。
  - **明确依赖 Git 而非 Checkpoint**：《无限原野》大量借助 Node 脚本、世界烘焙/生成器（`region-bake.mjs`、`worldgen-writeback.mjs`）和 Bash 命令产出文件，牢记 `/rewind` 管不了 Bash 改的文件，一切回退以独立 Git worktree 与干净 commit 为准。
- **不适用/需警惕及理由**：
  - **警惕滥用 `claude --resume` / `claude --continue` 替代换班落盘**：虽然官方提供了跨天 `--resume`，但对于《无限原野》主会话这种高频切换多张卡、上下文极易膨胀的统筹角色，**亮圳已亲定换班制（每 3–5 张卡 / 每天 / 自动压缩 ≥2 次换新主会话，并靠 `state.json` + Orca 持久 run 接班）**。不能因为有 `--resume` 就无限续命一个陈年老会话，否则既违背换班制又多付长上下文费用。

---

## 八、让 Claude 在无人值守下运行（Let Claude run without you）

### 1. 本章具体在讲什么
本章把前四章的全部原则推演到**无人值守（unattended）场景**——当人不在屏幕前（如过夜任务、CI 脚本、定时任务、并行多工作树批量重构）时，一个小错误假设没人及时按 `Esc`，就会放大成一整夜的废工。作者首先给出无人值守启动前的**五问自检清单**，明确人类始终不可外包的三项职责（启动、定义本次“完成”、最终审批合入）；随后分三大场景详述工程落法：
1. **脚本化无头运行（`claude -p`）**：详解 `--bare`、`--allowedTools`、`--permission-mode dontAsk`、`--output-format`、`--max-turns` 等关键参数与三文件试跑法；
2. **定时与事件触发**：会话内 `/loop` 与云端 `/schedule`（GitHub 事件/API 触发）的区别与 `main` 分支强保护警告；
3. **并行会话与 Worktree 隔离**：`claude -w`、`.worktreeinclude` 复制小文件 vs `worktree.symlinkDirectories` 软链大目录、自动与手动清理差异、`/batch`（5–30 单元批量重构）、`claude agents` 总览屏，以及“双会话互审”的极简独立审查法。

### 2. 核心观点、原则与原话要点（附页码）
- **无人值守五问发射前清单** `[Best Practices §Let Claude run without you]`：
  1. *Does it know what done looks like?*（知道“完成”长什么样吗？——goal 条件、spec 文件、或要变绿的失败测试）
  2. *Can it check its own work?*（能自检吗？——测试套件、`Stop` hook、审查步）
  3. *What's it allowed to touch?*（允许碰什么？——权限规则、`dontAsk`、沙箱、worktree、唯一允许推送的分支）
  4. *What stops it?*（什么能让它停下来？——`--max-turns`、`--max-budget-usd`、花费上限）
  5. *Where does the result go, and who signs off?*（结果去哪、谁签字放行？——PR/评论/摘要，再由人审批合并、部署或一切不可逆动作）
- **人类不可移交的三件事** `[Best Practices §Let Claude run without you]`：*"The parts that stay with you are starting it, deciding what 'done' means this time, and approving the merge at the end."*（启动任务、定义这一次的完成标准、最后拍板合并。）
- **`--bare` 模式的重大注意点** `[Best Practices §Run Claude from a script]`：`--bare` 会跳过仓库和家目录下的 hooks、skills、plugins、MCP 和 `CLAUDE.md`，且不走 claude.ai 登录（走 `ANTHROPIC_API_KEY`、`--settings` 中的 `apiKeyHelper` 或云凭据）。**特别注意：在 `--bare` 下，即使通过 `--settings` 传入 hooks 也不会运行**，需要 hooks 的脚本就不能用 `--bare`。
- **批量脚本先跑 3 个文件试水** `[Best Practices §Run Claude from a script]`：*"Try it on three files first, see what goes wrong, fix the prompt, then run the rest."*
- **无头模式下 `--permission-mode auto` 的行为差异** `[Best Practices §Run Claude from a script]`：在 `-p` 非交互运行中，分类器拦截只拒绝那一次动作，Claude 会继续往下跑，**连续拦截不会像终端交互模式那样暂停整个任务**。
- **云端定时任务的强制安全前提** `[Best Practices §Start runs on a schedule or an event WARNING]`：放手让云端定时任务跑之前，必须用 GitHub 分支保护规则锁死 `main`（确保任务绕不过去），并且**任何新任务的前几次运行必须人工盯着看**。
- **Worktree 文件复制 vs 软链铁律** `[Best Practices §Run sessions in parallel]`：`.worktreeinclude` 是**复制而非软链接**，只能列 `.env` 这类小文件，绝不能把 `node_modules` 放进去（否则每个 worktree 复制一整份）；大目录要用 `worktree.symlinkDirectories` 或靠 `CLAUDE.md` 里的 install 命令。
- **无头 worktree 必须人工清理** `[Best Practices §Run sessions in parallel NOTE]`：`claude -p --worktree` 退出时不询问，不会自动删，必须手动 `git worktree remove <path>`（如被锁先 `git worktree unlock <path>`）。

### 3. 书里给的具体做法、步骤与案例
- **脚本批量迁移实战案例（Bash 循环 + 无头模式）**：
  ```bash
  for file in $(cat files.txt); do
    claude --bare -p "Migrate $file to the new logger API and commit. Reply OK or FAIL." \
      --allowedTools "Read,Edit,Bash(git add *),Bash(git commit *)" \
      --permission-mode dontAsk \
      --max-turns 20
  done
  ```
  - 关键组合：`--bare`（提速、隔离个人环境）+ `--allowedTools` 预批准精确工具集 + `--permission-mode dontAsk`（拒绝一切未预批且会弹窗的动作）+ `--max-turns 20`（超轮次以非零错误码退出）；需程序解析结果时加 `--output-format json` 或 `stream-json --verbose`。
- **定时与事件驱动两种工具**：
  - 会话内轮询：`/loop 15m check CI on this branch, and if it's red pull the failing job's log, fix it and push`（注意每次轮询都是同一会话里的一轮新对话，**不要挂在很长的旧会话里一直跑**）；
  - 合盖后台云端定时：`/schedule`（需要 claude.ai 登录，不能用 API key），可配 GitHub 事件触发或在 `claude.ai/code/routines` 配 API 触发。
- **并行工作树完整实践**：
  - 启动隔离工作树：`claude -w feature-auth`（或桌面端多会话并行、Web 云端会话）；
  - 仓库根目录 `.worktreeinclude` 样板：
    ```text
    .env
    .env.local
    config/dev-credentials.json
    ```
  - 自动清理规则：未命名 worktree 退出时若 `git status` 干净且无新提交会自动删；有改动或用 `-n`/`/rename` 命名过则会先问；子代理/后台遗留的无产出 worktree 超过 `cleanupPeriodDays` 自动删。
- **机械性大范围批量改动**：`/batch migrate every handler to the v2 response helpers` → 自动拆成 **5–30 个单元**先给你看计划，批准后每个单元各自起独立 worktree 执行并提 PR 或回报结果；本机后台总览可用 `claude agents`（research preview）。
- **最省事的“双会话独立审阅法”**：会话 A 写完限流器，开一个干净会话 B 让它审 `@src/middleware/rateLimiter.ts`（没看过编写过程），再把发现贴回会话 A 修复——原理和 `/code-review` 一模一样，只是人肉传话。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **“五问清单”精准对齐并简化派卡核验**：《无限原野》通过 Orca 多 worktree 与 `tools/dispatch/dispatch.mjs` 跑大量半无人值守写码/出题/审卡任务。对照五问清单，项目第 3 问（worktree 与分支隔离）、第 4 问（`--max-budget-usd 0.65`）、第 5 问（GitHub `master` 分支保护 + CI + 人工/主会话合入）已经过硬，**最薄弱的恰恰是第 1 问（“完成”常被定义成抽象架构模块而非真实可玩结果）和第 2 问（本机缺秒级真实游玩闭环自检）**。修好这两点，比任何新审查层都管用。
  - **“先拿 3 个文件试跑再全量”适用于世界数据批量修复**：例如《无限原野》要修 `world/` 下 60+ 种缺失 `material` 的食饮条目、或批量把规则数据补进数据表时，绝不要一口气全量跑 60 个，先试跑 3 个条目跑通真实 754 人多天推进验证，确认数据表 schema 与规则层原语无误后再推开（同时严守不准硬编码红线：改的是数据表和通用原语，不是逐个写特例代码）。
- **可复用**：
  - **直接检查与修正 `tools/dispatch/dispatch.mjs` 的无头调用参数**：对照本节检查现有 `dispatch.mjs` 调用 `claude -p` 时是否合理使用了 `--permission-mode dontAsk`、`--max-turns`、`--output-format json` 以及是否误触 `--bare` 的行为边界（尤其确认未误跳过需要的项目上下文，且清理遗留 worktree 不堆积）。
  - **利用 `worktree.symlinkDirectories` 或轻量化工作树依赖复用**：《无限原野》高频开 Orca worktree，若每次新开 worktree 都要重装依赖或缺失本地小配置，可用官方思路（只复制极小配置文件、绝不复制 `node_modules`）提速并行开发（注：切记勿把 `SillyTavern/data/*/secrets.json` 放进任何 worktree 复制列表）。
  - **批量机械迁移参考 `/batch` 思路**：未来若要对规则层做纯机械性、统一原语接口替换（跨多个 `server-plugin/rules/` 文件），可借鉴“拆 5–30 单元、先审计划再分 worktree 并行”的节奏。
- **不适用/需警惕及理由**：
  - **切忌在《无限原野》轻易上 `/loop` 或云端 `/schedule` 自动改码推分支**：当前仓库正在做 `SLIM-1B` 瘦身且多工作树并发高，自动定时跑任务极易制造冲突、烧额度、且触碰亮圳“删文件/云资源/放宽规则须报批”与“不干预 `SLIM-1B`”的边界；若要引入自动化定时巡检，须先经「**产品拍板 / 亮圳审批**」。
  - **不要用 `-p --permission-mode auto` 替代明确的 `--allowedTools` + `dontAsk`**：原文已明确警告非交互下 `auto` 连续被拦不会暂停，脚本化派活仍应维持显式最小权限集和硬轮次/预算上限。

---

## 九、你可以停止做的旧做法（What you can stop doing）

### 1. 本章具体在讲什么
本章是整篇文档最具“反教条”含金量的一章。作者坦率复盘了社区和早期官方指南里流传甚广的 **7 条过时经验**——它们当年写下来时都是为了绕过早期模型的能力短板，但随着新一代模型能力跃升、1M 上下文窗口普及和自动压缩成熟，继续死守这些习惯不仅多此一举，甚至会适得其反（导致模型过度遵循、过度干活、白花 Token）。最后以一条极其锋利的元原则收尾：如果本页其他任何建议有一天让你觉得像在干无用功，那它也该进这张淘汰表了。

### 2. 核心观点、原则与原话要点（附页码）
- **7 条已过时旧做法与淘汰理由完整清单** `[Best Practices §What you can stop doing]`：

| 旧建议（可以停止做了） | 为什么已经过时 / 反效果是什么 |
| :--- | :--- |
| 1. **“上下文窗口是头号瓶颈，必须激进管理”** | 主流模型已有 1M-token 窗口且会自动压缩，几乎不会用光；不过不同任务之间 `/clear` 依然值得做，理由变成**更聚焦、答得更好、更省钱**。 |
| 2. **“对总被漏掉的指令加 `IMPORTANT` 或全大写（ALL CAPS）”** | 早期模型有时吃这一套；现代模型能看懂平实表述，堆砌强调词反而导致**过度套用规则（over-apply）**。真不能破例的应改做 hook/deny；被淹没说明文件太长该删短。 |
| 3. **“用子代理来保护主会话上下文窗口”** | 上下文用光已很少是问题；子代理现在真正值钱的是**并行干活、隔离冗长噪音输出、独立视角审查**，但每一项都要多付 Token。 |
| 4. **“把同一个任务委派给子代理以获得更好的答案”** | 同一个任务扔给子代理不会变聪明；真正有帮助的是**没看过编写推理过程的新鲜审阅者**（那是独立审查，不是普通委派）。 |
| 5. **“在提示词里写 `think hard`、`think harder`、`be thorough`”** | 思考深度由 **Effort 档位**控制，这些词只是普通文本，只能在当前档位内轻微推动，不能提档。真正仍然有效的单轮提档词只有 **`ultrathink`**。 |
| 6. **“在提示词里反复叮嘱继续干、循环到做完、别偷懒”** | 现代模型对商定好的任务通常会自动推进到底，这类催促词**更容易引发过度干活（over-work）而非解决停滞**。给一个可运行的检查完全是另一回事（依然极有价值）；真卡住时直接说一句 `continue`，无人值守则用 `/goal` 或 `Stop` hook。 |
| 7. **“在 `CLAUDE.md` 里详细描述项目架构和目录结构”** | Claude 会自己读仓库；**只写仓库里没有的东西**。 |

- **终极反教条元原则** `[Best Practices §What you can stop doing]`：*"If any other advice on this page ever starts to feel like busywork, that's probably a sign it belongs in this table too."*（一旦本页里的任何建议开始让你觉得像形式主义瞎忙活，那就是它也该被淘汰的信号。）

### 3. 书里给的具体做法、步骤与案例
- **立刻执行的减法清单**：
  1. 删掉 `CLAUDE.md` 和派活提示词里所有的 `IMPORTANT` / `CRITICAL` / `MUST NEVER FORGET` / 全大写咆哮体；
  2. 删掉 `CLAUDE.md` 里照抄代码目录树、逐文件介绍架构的长段落；
  3. 删掉“别偷懒、一定要循环到全做完、深度思考每一步”等凑字数的催促套话，替换为精准的验证命令（与必要时的 `ultrathink` / `/effort`）；
  4. 停止出于“保护主上下文”或“希望子代理答得更聪明”而无谓拆分子代理，仅在真需要并行、隔离长日志或独立审查时才派子代理；
  5. 周期性把所有工程规矩放在“这是不是已经变成 busywork（形式主义忙活）？”的放大镜下审视，及时淘汰。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **这张 7 行淘汰表，几乎每一条都能在《无限原野》找到直接对应的“可删项”！**
    - 第 2 条（删咆哮强调）& 第 7 条（删目录架构复述）：检查 `docs/派活卡头规矩.md`、各类派卡模板和审卡提示词，把反复加粗叹号的“绝对不要偷懒/必须认真/以下是仓库完整目录结构”全部瘦身删掉，让 AI 自己读真实代码，避免“文档写一套、代码是另一套”的脱节，也避免模型因过度强调产生过度工程（比如为防踩红线写出一堆无用抽象和空桩）。
    - 第 3、4 条（停止无谓套娃派子代理）：审视主会话的派活颗粒度——把“单纯查几个文件”或“同一问题反复转手子代理期待奇迹”的浪费砍掉，把独立会话/多工作树集中用在真正的并行开发和无偏见独立审卡上。
    - 第 6 条（停止催促“别偷懒”，改为给真实可运行检查）：《无限原野》的“浅模块/假绿”不是靠骂模型“别偷懒”能治好的，而是靠给它一个跑真实的 `server-plugin/index.mjs` + 多天模拟 + 真实动作闭环的硬验收命令。
    - **终极元原则（淘汰 busywork）**：近 200 笔提交 67% 没碰游戏代码与世界数据，就是治理本身滑向 busywork 的铁证！这为后续持续做减法（删过时裁定、删脆弱门禁、删空洞流程）提供了最强理论支撑。
- **可复用**：
  - 直接拿这张 7 行表作为《无限原野》**文档与派活模板大扫除清单**（只删和修，不增层），逐项清理 `docs/派活卡头规矩.md` 及派卡脚本中的过时提示词习惯。
- **不适用/需警惕及理由**：
  - **切勿借第 1 条“1M 上下文不怕用光”去废除亮圳亲定的主会话换班制**：换班制不只为防爆窗口，更为了防长对话注意力稀释、跨卡污染和缓存外全价账单（原文自己也在同一行强调跨任务 `/clear` 能答得更好且更省钱）；且换班制是亮圳明确拍板定下的规矩，如需微调换班频次，须标明「**产品拍板 / 亮圳确认**」。
  - **切勿借第 7 条去删掉真正的北极星与仓库外决策**：`docs/产品原则.md`、不准硬编码红线、L0 内核 15 文件上限、以及不可复制《再生勇士》等属于**单靠读代码无法推导的产品与合规底线**，必须保留且保持唯一真相源。

---

## 十、相关资源索引（Related resources）

### 1. 本章具体在讲什么
本章是整篇最佳实践页面末尾的官方延伸阅读索引，列出 7 组（共 9 个链接）深入专题文档，按“底层原理 → 上下文机制 → 扩展选型 → 权限与安全 → 成本管理 → 编程化与自动化 → 团队与组织管理”的顺序完整串联起 Claude Code 官方文档体系。

### 2. 核心观点、原则与原话要点（附页码）
以下按原文顺序完整记录全部 7 条索引条目与主题范围 `[Best Practices §Related resources]`：
1. **[How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works.md)**：核心运行循环（the loop）、工具体系（the tools）、以及启动时加载了什么（what loads at startup）。
2. **[Explore the context window](https://code.claude.com/docs/en/context-window.md)**：会话中究竟是什么占用了上下文空间，以及各自在何时加载。
3. **[Extend Claude Code](https://code.claude.com/docs/en/features-overview.md)**：在 skills、hooks、MCP、subagents 与 plugins 之间如何选型。
4. **[Choose a permission mode](https://code.claude.com/docs/en/permission-modes.md)** 与 **[Configure permissions](https://code.claude.com/docs/en/permissions.md)**：权限模式选择与精细权限配置。
5. **[Manage costs effectively](https://code.claude.com/docs/en/costs.md)**：系统化的成本与额度管理。
6. **[Run Claude Code programmatically](https://code.claude.com/docs/en/headless.md)** 与 **[Automate work with cloud scheduled tasks](https://code.claude.com/docs/en/routines.md)**：无头脚本化集成与云端定时/事件自动化任务。
7. **面向团队负责人与管理员**：**[Set up Claude Code for your organization](https://code.claude.com/docs/en/admin-setup.md)**（组织级托管配置与安全治理）。

### 3. 书里给的具体做法、步骤与案例
- 原文将本索引作为按需深入的跳转地图：
  - 想搞懂“为什么某条配置没生效或什么时候加载” → 查 `how-claude-code-works.md` 与 `context-window.md`；
  - 拿不准该写 `CLAUDE.md`、skill、hook 还是子代理 → 查 `features-overview.md`；
  - 遇到费用暴涨、缓存未命中 → 查 `costs.md`；
  - 调试 CI 或派活脚本 `claude -p` → 查 `headless.md`。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - 这份索引刚好对应本系列精读任务的后续重点阅读顺序：对《无限原野》当下最具实战价值的延伸阅读优先级是 **① `how-claude-code-works.md` + `context-window.md`（弄清启动加载与缓存机制，优化多会话换班与上下文成本）→ ② `headless.md` + `costs.md`（修整 `tools/dispatch/dispatch.mjs` 派活脚本与 API/Ultra 额度切换）→ ③ `features-overview.md`（明确哪些机制根本不需要引入）**。
- **可复用**：
  - 直接将本索引作为后续对照查证的官方一手权威入口，在修改 `CLAUDE.md`、`tools/dispatch/dispatch.mjs` 或 Orca 协作配置时，以官方最新机制（而非过时的社区二手文章）为准。
- **不适用/需警惕及理由**：
  - `admin-setup.md`（企业 MDM/托管策略）和 `routines.md`（云端无人值守定时推送）对当前单人产品负责人（亮圳）+ 多 AI 协作开发的《无限原野》属于重型组织级设施，当前阶段**无需引入**；切忌照单全收官方扩展全家桶（plugins/MCP/hooks/routines），始终回到产品北极星：**把时间、Token 和提交比例从治理工具拉回到《无限原野》真实可玩的世界与玩法本身**。

---

<!-- unit:u01 pages:2-2 -->

# 《Claude Code Best Practices & Architecture Docs》精读报告 — 单元 u01

- **单元标题**：How Claude Remembers Your Project: CLAUDE.md, Rules & Auto Memory
- **官方来源**：`https://code.claude.com/docs/en/memory.md`（序号范围：PDF/单元 2–2，完整无删节网页原文）
- **原文索引注记**：文首提示完整文档索引位于 `https://code.claude.com/docs/llms.txt`，可用于在深入探索前发现所有可用文档页。
- **结构说明**：原文按五大主题展开（引言与机制对比、`CLAUDE.md` 体系、`AGENTS.md` 兼容体系、Auto Memory 与 `/memory`、故障排查与延伸资源）。以下严格按章分节完整精读，每章均覆盖所有原文细节、表格、注意事项与版本差异，并落回《无限原野》仓库实态（基于对仓库 `CLAUDE.md`、`AGENTS.md`、`docs/派活卡头规矩.md` 及目录结构的实际核查）。

---

## 第 1 章：总体定位与 CLAUDE.md vs Auto Memory 机制对比（引言 & CLAUDE.md vs auto memory）

### 1. 本章具体在讲什么
本章开宗明义交代了 Claude Code 的会话前提与跨会话记忆双轨架构：
1. **前提痛点**：每次 Claude Code 会话都从一个全新的上下文窗口（fresh context window）开始，天然不保留上次会话状态。
2. **双轨跨会话机制**：
   - **`CLAUDE.md` 文件**（以及可替代/并存的 `AGENTS.md`）：由人编写的持久化项目/个人/组织指令。
   - **Auto memory（自动记忆）**：由 Claude 自己基于用户纠偏与偏好自动写下的笔记。
3. **全文路线图**：预告本页将依次讲清编写与组织 `CLAUDE.md`、复用已有 `AGENTS.md`、用 `.claude/rules/` 按文件类型限定规则作用域、配置 Auto memory 自动记笔记，以及指令未被遵守时的排障方法。
4. **核心对比表与本质定性**：通过五维度对照表区分 `CLAUDE.md` 与 Auto memory，指出子代理（subagents）也可维护各自的自动记忆，最后给出全篇最核心的架构定性——**记忆文件只是上下文（context），而非强制执行配置（enforced configuration）**。

### 2. 核心观点、原则与原话要点（附页码）
- **全新上下文起点** `[网页 u01 · 引言]`：
  - 原话：*"Each Claude Code session begins with a fresh context window. CLAUDE.md files and auto memory carry knowledge across sessions"*
  - 阐释：会话天然无状态，所有跨会话知识只能通过两类显式持久化载体传递。
- **双轨职责清晰分工（五维度对比）** `[网页 u01 · CLAUDE.md vs auto memory]`：
  - **谁来写**：`CLAUDE.md` 由人写（You）；Auto memory 由 Claude 写（Claude）。
  - **装什么**：`CLAUDE.md` 装指令与规则（Instructions and rules）；Auto memory 装经验与模式（Learnings and patterns）。
  - **作用域**：`CLAUDE.md` 分项目/用户/组织三级（Project, user, or org）；Auto memory 按仓库划分，并在同一仓库的所有 git worktrees 之间共享（Per repository, shared across worktrees）。
  - **加载时机与上限**：`CLAUDE.md` 每次会话加载；Auto memory 仅在开启时加载 `MEMORY.md` 的前 200 行或前 25KB（以先达到者为准）。
  - **适用场景**：`CLAUDE.md` 用于编码规范、工作流、项目架构；Auto memory 用于用户偏好、纠偏记录、以及 Claude 无法从代码直接推导出的项目上下文。
- **子代理独立记忆** `[网页 u01 · CLAUDE.md vs auto memory]`：子代理（Subagents）可独立维护自己的 Auto memory（详见子代理配置文档 `sub-agents.md#enable-persistent-memory`）。
- **核心架构红旗：指令文件不是硬强制层** `[网页 u01 · CLAUDE.md vs auto memory]`：
  - 原话：*"Claude treats CLAUDE.md files and auto memory as context. They aren't enforced configuration. To block an action regardless of what Claude decides, use a PreToolUse hook instead. The more specific and concise your instructions, the more consistently Claude follows them."*
  - 阐释：不要把软提示当硬锁；必须无条件拦阻的行为应交给确定性工具/钩子，而文字指令唯有写得更具体、更精炼才能提高遵循一致性。

### 3. 书里给的具体做法、步骤与案例
- **机制选型决策**：
  - 想要**主动引导** Claude 的行为规范与工作流 → 写 `CLAUDE.md`（或复用 `AGENTS.md`）。
  - 想要 Claude **自动吸收**你在对话中的反复纠偏与个人偏好 → 开启 Auto memory。
  - 想要**无论 Claude 怎么决策都必须拦住某动作** → 使用 `PreToolUse` hook，而不是在 `CLAUDE.md` 里反复加粗强调。
- **指令质量基准**：遵循“具体（specific）+ 精炼（concise）”双原则，避免泛泛而谈或冗长堆砌。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **彻底分清“软上下文指导”与“硬执行边界”**：《无限原野》目前 `CLAUDE.md`（36 行）与 `docs/派活卡头规矩.md`（实际 126 行）把大量历史裁定出处、流程细节、门禁说明全塞进给 AI 看的文字规则里，导致“既想当宪法、又想当门禁说明书、又想当操作手册”。按本章定性，`CLAUDE.md` 只应保留高信噪比、具体可验证的日常硬事实，不再把“写得更凶/更长”当成防漂移手段。
  - **明确多工作树共享记忆的边界**：《无限原野》重度依赖 Orca 多工作树（`feat/*`、`test/*`）并行与主会话换班，了解 Auto memory 默认在同仓库所有 worktree 间共享，有助于避免不同会话误以为彼此记忆隔离或相互污染。
- **可复用**：
  - **五维度对照矩阵可直接作为本项目精简指令文件的分类标准**：凡属于项目架构与不可动摇规范的留在精简后的 `CLAUDE.md`；凡属于“规则引擎唯一真相、L0 内核上限、真实 CI 闸门”中需要硬拦截的，本项目**已有** `.github/workflows/ci.yml` 与 L0 白名单等现存机制，直接依赖既有 CI 即可，无需在文档里反复叠词。
- **不适用/需警惕及理由**：
  - **严禁照搬“新增 `PreToolUse` hook 门禁”的建议**：原文建议用 `PreToolUse` hook 做硬拦截，但在《无限原野》当前语境下直接违反亮圳 2026-11-29 硬规矩（**只许删和修，不新增门禁或审查层**）。本项目治理代码已曾膨胀至 6.2 万行、并正在跑 `SLIM-1B` 瘦身清理，**绝不能**借“把软规则变成硬 hook”的名义再新增任何本地拦截脚本或审查层。
  - **警惕跨角色污染的 Auto memory**：原文默认单人开发者的纠偏存入共享 Auto memory；但《无限原野》存在主会话统筹、Sonnet/DeepSeek 写码、Haiku 出题、Opus/Gemini 审卡等异构角色在同一仓库多工作树下运行，若共享同一份 Auto memory，写码偏好或临时纠偏可能污染审卡/出题会话，需谨慎管控。

---

## 第 2 章：CLAUDE.md 编写、导入、加载机制与 `.claude/rules/` 规则组织（CLAUDE.md files）

### 1. 本章具体在讲什么
本章是全文体量最大、工程细节最密集的核心章节，系统拆解了 `CLAUDE.md` 从“什么时候写、放哪里、怎么写好、怎么拆分与导入、如何按目录树和按需加载”，到“用 `.claude/rules/` 做路径级条件加载”与“大团队集中分发和排除机制”的完整生命周期：
1. **何时写入 `CLAUDE.md`**（`When to add to CLAUDE.md`）：界定准入标准，以及与 Skill、路径规则的分工。
2. **文件存放作用域与层级**（`Choose where to put CLAUDE.md files`）：从组织级 Managed policy → 用户级 `~/.claude/CLAUDE.md` → 项目级 `./CLAUDE.md` 或 `./.claude/CLAUDE.md` → 本地级 `./CLAUDE.local.md` 四级加载顺序。
3. **初始化与校验**（`Set up a project CLAUDE.md`）：`/context all` 校验、`/init` 与新版交互式 `CLAUDE_CODE_NEW_INIT=1` 流程。
4. **编写高效指令与审计**（`Write effective instructions` & `Audit your instruction files`）：具体可验证写法、200 行上限、结构化排版、一致性检查，以及 `/doctor prompt-audit` 审计命令。
5. **`@path` 文件导入机制**（`Import additional files`）：相对/绝对路径解析、4 跳递归上限、空格转义、代码块跳过、多工作树个人配置复用、外部导入安全审批弹窗及 Cowork 桌面会话的特殊安全限制。
6. **加载顺序、懒加载与附加目录**（`How CLAUDE.md files load` & `Load from additional directories`）：向上遍历拼接顺序、子目录按需触发条件（含 Bash 单文件读命令）、HTML 块注释自动剥离、以及 `--add-dir` 与环境变量 `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1` 的行为边界。
7. **用 `.claude/rules/` 模块化组织规则**（`Organize rules with .claude/rules/`）：涵盖基础目录设置、YAML frontmatter `paths` 路径限定、Glob 匹配与花括号展开预算、frontmatter 容错、符号链接跨项目共享及网络路径禁用、用户级 `~/.claude/rules/` 优先级。
8. **大团队治理与 Monorepo 排除**（`Manage CLAUDE.md for large teams`）：组织级文件与 `managed-settings.json` 中的 `claudeMd` 键、Managed settings 与 Managed CLAUDE.md 的硬/软分工表，以及用 `claudeMdExcludes` 跳过无关祖先或符号链接规则。

### 2. 核心观点、原则与原话要点（附页码）
- **何时该往 `CLAUDE.md` 加内容（四条触发信号）** `[网页 u01 · CLAUDE.md files > When to add to CLAUDE.md]`：
  - 原话：*"Treat CLAUDE.md as the place you write down what you'd otherwise re-explain."*
  - 四种触发情形：① Claude 第二次犯同一个错；② Code Review 抓出 Claude 本应知道的仓库常识；③ 你在聊天里重复敲了上次会话敲过的同一条纠正或澄清；④ 新队友入职也需要相同上下文才能干活。
  - **边界原则**：只放每次会话都必须持有的事实（构建命令、约定、项目布局、“永远做 X”类规则）；多步骤流程或仅限局部代码的规矩，改放 **Skill** 或 **路径限定规则（path-scoped rule）**。
- **四级作用域按“从宽到窄”加载** `[网页 u01 · CLAUDE.md files > Choose where to put CLAUDE.md files]`：
  1. **Managed policy（组织托管策略）**：macOS `/Library/Application Support/ClaudeCode/CLAUDE.md`；Linux & WSL `/etc/claude-code/CLAUDE.md`；Windows `C:\Program Files\ClaudeCode\CLAUDE.md`（IT/DevOps 分发，全组织共享）。
  2. **User instructions（用户级）**：`~/.claude/CLAUDE.md`（个人全项目通用偏好）。
  3. **Project instructions（项目级）**：`./CLAUDE.md` 或 `./.claude/CLAUDE.md`（进版本控制，全队共享）。
  4. **Local instructions（本地级）**：`./CLAUDE.local.md`（个人单项目偏好，加入 `.gitignore`）。
- **指令必须“具体到可验证”，且严控体量与一致性** `[网页 u01 · CLAUDE.md files > Write effective instructions]`：
  - **体量红线（Size）**：每个 `CLAUDE.md` 目标控制在 **200 行以内**（*"target under 200 lines per CLAUDE.md file. Longer files consume more context and reduce adherence."*）。
  - **重要反直觉警告**：用 `@path` 导入拆分长文件**只改善组织结构，不节省任何上下文成本**（*"Imports help you organize a long file but don't reduce its context cost, because imported files load together with the CLAUDE.md that imports them."*）。真正省上下文要靠按路径加载的 `.claude/rules/`。
  - **结构（Structure）**：用 Markdown 标题与要点列表分组，比密不透风的段落更易遵循。
  - **一致性（Consistency）**：两条指令相互矛盾时，Claude 会随机任选其一（*"Claude may pick one arbitrarily"*），必须定期清查过时或冲突条目。
- **指令文件自动审计边界** `[网页 u01 · CLAUDE.md files > Write effective instructions > Audit your instruction files]`：
  - `/doctor prompt-audit` 检查针对旧模型写的指令、指向不存在文件/命令的死引用、以及跨文件矛盾；只产出报告与修改建议，未经要求绝不改动文件。
  - 依赖内置 `/claude-api` skill（若在 `skillOverrides` 或 `disableBundledSkills` 中关闭则不可用），要求 **Claude Code v2.1.283+**。
- **`@path` 导入的精确解析规则与安全边界** `[网页 u01 · CLAUDE.md files > Import additional files]`：
  - 支持相对与绝对路径；**相对路径相对于“包含该 `@` 的文件”解析，而非当前工作目录（cwd）**。
  - 支持递归导入，最大深度 **4 跳（four hops）**。
  - 路径含空格必须用反斜杠转义（如 `@Design\ Docs/api-conventions.md`），不转义则路径在首个空格截断；**路径套引号（无论是否转义空格）一律完全不导入**。
  - 跳过 Markdown 行内代码（如 `` `@README` ``）与围栏代码块，方便仅提及而不触发导入。
  - **外部导入安全警告（WARNING）**：项目级记忆文件中解析到工作目录之外的 `@` 导入属于外部导入，首次遇到会弹审批对话框；**一旦拒绝，则永久禁用且不再弹窗**。用户级记忆文件（`~/.claude/CLAUDE.md`、`~/.claude/rules/`）通常免弹窗信任，但桌面端 **Cowork 会话**除外——在 Cowork 会话中，用户级文件里指向会话工作目录之外的导入会被跳过（文件其余部分照常加载），且若 `~/.claude/CLAUDE.md` 本身是符号链接/硬链接，或 `~/.claude/rules/`（及其规则文件）是指向工作目录之外的符号链接，也会一并跳过。
- **目录树加载与拼接机制（非覆盖）** `[网页 u01 · CLAUDE.md files > How CLAUDE.md files load]`：
  - 启动时加载当前工作目录及所有上级祖先目录中的 `CLAUDE.md` 与 `CLAUDE.local.md`。
  - **拼接而非覆盖**：从文件系统根向下到当前工作目录顺序拼接，因此离启动目录越近的指令排在上下文越后面（最后读到）；同一目录下 `CLAUDE.local.md` 追加在 `CLAUDE.md` 之后。
  - **子目录按需懒加载**：工作目录之下的子目录中的 `CLAUDE.md` / `CLAUDE.local.md` 不在启动时加载，而是在 Claude 对该子目录内其他文件执行 Read / Write / Edit，或用**算作读取的单文件 Bash 命令**（如 `cat`、`head`）查看时才加载。
  - **维护者注释剥离**：块级 HTML 注释（`<!-- maintainer notes -->`）在注入 Claude 上下文前会被剥离，不耗 Token（代码块内的注释保留；用 Read 工具直接读文件时也可见）。
- **附加目录加载限制** `[网页 u01 · CLAUDE.md files > How CLAUDE.md files load > Load from additional directories]`：
  - `--add-dir` 默认不加载目标目录的 `CLAUDE.md`；需设 `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`。
  - 开启后会加载附加目录的 `CLAUDE.md`、`.claude/CLAUDE.md`、`CLAUDE.local.md` 和 `.claude/rules/*.md`，**但跳过带 `paths` 字段的路径限定规则**；若 `--setting-sources` 排除了 `local`，则跳过 `CLAUDE.local.md`。
- **`.claude/rules/` 与 Skills 的边界及路径规则机制** `[网页 u01 · CLAUDE.md files > Organize rules with .claude/rules/]`：
  - **Rules vs Skills（NOTE）**：Rules 每次会话或打开匹配文件时自动载入；任务专属、无需常驻上下文的指令应用 **Skills**（调用或判定相关时才加载）。
  - 递归发现 `.claude/rules/` 下所有 `.md` 文件；**不带 `paths` frontmatter 的规则与 `.claude/CLAUDE.md` 同等优先级在启动时加载**。若 `--setting-sources` 排除 `project`，项目规则全部跳过（注：v2.1.211 之前存在按需/嵌套规则即使排除 `project` 仍会加载的旧行为）。
  - **路径匹配基准与工作树注意**：项目规则的 `paths` 相对于包含 `.claude` 文件夹的目录解析；用户级规则（`~/.claude/rules/`）相对于会话主工作目录解析；支持经由符号链接 checkout 到达的文件。**要在兄弟 git worktree 触发路径规则，必须在该 worktree 启动 Claude Code 或用 `/cd` 切过去**。
  - **Glob 与花括号展开防爆预算**：`[` 被视为字符类括号表达式，非法 `[`（如 `photos [2024/**`）仅令该条无效匹配不到任何文件，不影响同规则其余 pattern；字面 `[` 需放单引号内转义（`'photos \[2024/**'`）。每条规则整个 `paths` 列表共享 **1,000 条展开模式 + 4 MiB** 预算（不含花括号的 pattern 不占预算），超预算的 pattern 保持未展开原样，字面花括号匹配不到任何文件。
  - **Frontmatter 仅认 `paths`**：其余字段静默忽略不报错；注入前剥离 frontmatter；若 YAML 解析失败，则忽略 frontmatter 并把规则当成无 `paths` 的全局规则加载（可用 `claude --debug` 查错）。
  - **符号链接共享的三个陷阱**：循环软链可优雅处理；指向工作目录之外的软链视同外部导入，**需审批且审批后也只会加载不带 `paths` 字段的规则**；指向网络路径（UNC `\\server\share`、`/net`、`/Network`）的软链一律拒跟，防止触发远程主机访问（`\\wsl$` 不算网络路径）。
  - **用户级规则优先级**：`~/.claude/rules/` 先于项目规则加载（项目规则在上下文更后），但**互不覆盖**，冲突仍会导致随机择一。
- **组织级治理：软指引 vs 硬管控铁律** `[网页 u01 · CLAUDE.md files > Manage CLAUDE.md for large teams]`：
  - 原话：*"Settings rules are enforced by the client regardless of what Claude decides to do. CLAUDE.md instructions shape Claude's behavior but are not a hard enforcement layer."*
  - 组织级 `CLAUDE.md` 不可被 `claudeMdExcludes` 排除（除非用户完全关闭 CLAUDE.md 加载）；也可直接在 `managed-settings.json` 中用 `claudeMd` 键内联文本（仅在 managed/policy settings 生效，放 user/project/local 无效）。
  - `claudeMdExcludes` 用绝对路径 glob 匹配，在任意 settings 层配置且跨层数组合并；排除软链规则时，自 v2.1.239 起匹配 `.claude/rules/` 路径或软链目标路径均可生效（v2.1.239 之前仅匹配目标路径）。

### 3. 书里给的具体做法、步骤与案例
- **初始化与验证操作**：
  1. 会话中跑 `/context all` 查看 **Memory files** 列表验证加载（全屏模式下单独跑 `/context` 会折叠该列表）。
  2. 跑 `/init` 自动分析代码库生成起步 `CLAUDE.md`（若已存在则只提改进建议不覆盖）。
  3. 设 `CLAUDE_CODE_NEW_INIT=1` 再跑 `/init`：进入交互式多阶段流程——先选要建哪些产物（CLAUDE.md、skills、hooks）→ 派子代理探索代码库 → 通过追问补全缺口 → 展示可审查提案确认后再写文件；选个人选项还可自动建 `CLAUDE.local.md` 并加 `.gitignore`。
- **正反指令写法对比案例**：
  - 正例：`"Use 2-space indentation"` vs 反例：`"Format code properly"`
  - 正例：`"Run npm test before committing"` vs 反例：`"Test your changes"`
  - 正例：`"API handlers live in src/api/handlers/"` vs 反例：`"Keep files organized"`
- **指令审计步骤**：
  - 全量审计：会话中运行 `/doctor prompt-audit`（覆盖 `CLAUDE.md`、`CLAUDE.local.md`、`AGENTS.md` 及 `.claude/`、`~/.claude/` 下的 rules、skills、commands、subagents、output styles）。
  - 局部审计：传路径参数如 `/doctor prompt-audit .claude/skills/deploy`。
- **常用 `@import` 与跨 Worktree 配置案例**：
  - 引入项目概览与脚本：`See @README for project overview and @package.json for available npm commands for this project.` + `- git workflow @docs/git-instructions.md`。
  - 跨多 git worktree 共享个人指令（替代单 worktree 的 `CLAUDE.local.md`）：在项目中写 `- @~/.claude/my-project-instructions.md`（会触发一次外部导入审批）。
  - 附加目录联调：`CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1 claude --add-dir ../shared-config`（或写入 `~/.claude/settings.json` 的 `env` 块持久化）。
- **`.claude/rules/` 目录组织与路径规则案例**：
  - 目录树：`.claude/CLAUDE.md` + `.claude/rules/{code-style.md, testing.md, security.md}`（可建 `frontend/`、`backend/` 子目录）。
  - API 路径规则示例：frontmatter 写 `paths: ["src/api/**/*.ts"]`，正文写“所有端点须做输入校验、用标准错误格式、附 OpenAPI 注释”。
  - 五种 Glob 模式对照：`*.md`（基准目录下任意层级）vs `/*.md`（仅基准目录根层，不含子文件夹）；`src/components/*.tsx`（仅直接子文件）；多扩展花括号展开 `src/**/*.{ts,tsx}`、`{a,b}/{c,d}/*.{ts,tsx}`（展开为 8 条）。
  - 软链共享：`ln -s ~/shared-claude-rules .claude/rules/shared` 与 `ln -s ~/company-standards/security.md .claude/rules/security.md`。
- **组织级管控与 Monorepo 排除案例**：
  - 硬管控归 Managed settings：`permissions.deny`（禁工具/命令/路径）、`sandbox.enabled`（沙箱隔离）、`env`（环境变量与 API 路由）、`forceLoginMethod` / `forceLoginOrgUUID`（登录与组织限制）。
  - 软指引归 Managed `CLAUDE.md`（或 `managed-settings.json` 的 `claudeMd` 字段，如 `"Always run make lint before committing.\nNever push directly to main."`）：代码风格、数据处理合规提醒、行为指引。
  - Monorepo 本地排除：在 `.claude/settings.local.json` 中配置 `claudeMdExcludes: ["**/monorepo/CLAUDE.md", "/home/user/monorepo/other-team/.claude/rules/**"]`。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **用块级 HTML 注释 `<!-- ... -->` 卸载 `CLAUDE.md` 的历史出处噪音**：实查仓库 `CLAUDE.md`（36 行），虽然强行压在 80 行以内，但几乎每一行都是 200–400 字的超长压缩段落，夹杂大量历史溯源（如“亮圳原话：……出处 李白转 msg_d0e590ac17f8，2026-11-25 20:24；细则 docs/gemini/collab-eval-1125.md 4.5 节”）。本章明确指出**块级 HTML 注释会在注入上下文前自动剥离，零 Token 成本**，同时维护者直接阅读可见！把溯源、日期、消息号放进 `<!-- ... -->` 或删去冗余溯源，能立刻提升指令信噪比与遵循度，且完全属于“删和修”。
  - **立即核清“多份规矩打架与死引用”——借鉴 `/doctor prompt-audit` 思路**：实查仓库发现：
    1. `CLAUDE.md` 第 8 行宣称 `docs/派活卡头规矩.md（<=50 行）`，而该文件实际长达 **126 行**；
    2. `docs/派活卡头规矩.md` 第 5 行仍在引用 `docs/新底子方案-v0.md :131`，第 46–50 行仍保留“五.1 四层门禁”，与亮圳 2026-11-29“只许删和修，不新增门禁或审查层”及 `SLIM-1B` 瘦身方向存在语义冲突；
    3. `CLAUDE.md` 第 18 行仍写“主会话：只调度不写码”，而项目痛点明确指出“主会话曾一刀切禁止碰代码导致设计脱离实现手感”（**此条款是否修改须标「产品拍板」/亮圳拍板**）；
    4. `CLAUDE.md` 与 `AGENTS.md` 均重复写了“不准硬编码红线”和“安全与原创”三条。
    按本章一致性原则，跨文件矛盾会让模型随机择一，优先修剪删并现有冲突条款比写任何新文档都有效。
  - **理解 `@import` 不省上下文的真相**：不要误以为把大段规矩拆成多个 `@docs/...` 就能给启动上下文减负；反过来，也不要在 `CLAUDE.md` 里 `@` 导入几十卷设计书（`docs/统一底层设计/` 共 5.4 万行）。
- **可复用**：
  - **校验命令与自检动作**：在本机用 Claude Code 开会话时，直接用 `/context all` 核查 **Memory files** 实际载入清单，用 `/doctor prompt-audit` 对现有 `CLAUDE.md`、`AGENTS.md` 做只读体检，找出过期路径、死命令与矛盾句（属于直接复用工具自查，不新增任何仓库脚本或门禁）。
  - **若未来确需拆分按域约束（当前非急迫）**：仓库根目录目前无 `.claude/` 目录；待 `SLIM-1B` 完成瘦身后，若 `server-plugin/kernel/`（L0 ≤15 文件零领域语义）与 `world/`（数据表规范）的专属约束确实频繁被 AI 忘掉，可把相关几行从全局文档挪进 `.claude/rules/` 的路径限定规则（如 `paths: ["server-plugin/kernel/**"]`），做到**只减全局上下文、按文件按需注入**，且必须按“通用架构层”而非单个物品/单张卡来写，严守不准硬编码红线。
- **不适用/需警惕及理由**：
  - **警惕 `CLAUDE.md` 与 `AGENTS.md` 当前的循环 `@` 导入 bug（实查已存在！）**：经核查当前仓库，`CLAUDE.md` 第 1 行写 `@AGENTS.md`，同时 `AGENTS.md` 第 1 行写 `@CLAUDE.md`！虽然 Claude Code 递归导入有 4 跳上限，但这种互指毫无必要且在其他读取 `AGENTS.md` 的代理工具里极易导致重复注入甚至解析异常，应直接删去其中一侧的循环引用（详见第 3 章）。
  - **不适用大团队 MDM / Managed policy / `claudeMdExcludes` 体系**：《无限原野》是单项目小团队 + 多 AI 协作仓库，不是多部门共享的巨型公司 Monorepo，不需要组织级 `managed-settings.json` 或 MDM 分发。
  - **严禁借 `.claude/rules/` 变相重建“门禁与文档官僚层”**：按亮圳“只许删和修，不新增门禁或审查层”红线，绝不能把 `docs/审查/现行有效裁定.json`（126 条）或 `docs/派活卡头规矩.md` 拆成几十个 `.claude/rules/*.md` 塞进上下文——那只会重演治理文档膨胀、稀释注意力、拖垮遵循率的旧病。
  - **警惕 Windows 环境下软链共享规则不可用**：本项目工作区在 Windows（`F:\dnd-worktrees\dnd\antigravity`），跨项目软链和网络 UNC 路径均受限，不应采用软链方案。

---

## 第 3 章：AGENTS.md 原生兼容、加载策略与跨工具协作（AGENTS.md）

### 1. 本章具体在讲什么
本章详述了 Claude Code（自 v2.1.277 起）对多编码代理通用约定文件 `AGENTS.md` 的原生读取机制，覆盖八个子主题：
1. **默认读取矩阵**（开篇表格）：说明仓库同时存在或单独存在 `AGENTS.md`、`CLAUDE.md`、`CLAUDE.local.md` 及 `@AGENTS.md` 导入时，Claude 默认读谁。
2. **原生读取判定条件与可见范围**（`When Claude Code reads AGENTS.md`）：细数哪些文件会压制 `AGENTS.md` 的自动读取，哪些不压制，启动与子目录按需读取表现，以及明确不支持的文件名。
3. **四种加载模式切换**（`Choose which instruction files load`）：通过 `/config` 或 `settings.json` 中的 `pluginConfigs` 在四种策略间切换，含版本插件 ID 变更兼容。
4. **不可用场景**（`When AGENTS.md support is unavailable`）：列出版本过旧、插件被关、升级后首会话及旧版 Bedrock/关遥测等无法直接读 `AGENTS.md` 的情形。
5. **原生读 `AGENTS.md` 与读 `CLAUDE.md` 的三处行为差异**（`Where AGENTS.md differs from CLAUDE.md`）。
6. **清理旧版变通方案**（`Remove an earlier AGENTS.md workaround`）：针对四类历史兼容写法给出保留/删除指南。
7. **与其他编码工具共享单一指令文件**（`Share one file with other coding tools`）：对比 `@AGENTS.md` 导入法与 `ln -s` 软链法，重点点出编辑限制与 Windows Git 致命坑。
8. **从其他 AI 编码工具迁移指令**（`Migrate instructions from other tools`）：`/init` 与 `/import` 对 Cursor、Copilot、Devin、Windsurf、Cline 等配置的支持。

### 2. 核心观点、原则与原话要点（附页码）
- **默认回退原则（无 `CLAUDE.md` 才自动读 `AGENTS.md`）** `[网页 u01 · AGENTS.md]`：
  - 只有 `AGENTS.md` 且当前目录及上级无 `CLAUDE.md` / `CLAUDE.local.md` → 读 `AGENTS.md`。
  - 同时有 `AGENTS.md` 和（当前或上级目录的）`CLAUDE.md` / `CLAUDE.local.md` → **默认只读 `CLAUDE.md` 文件，忽略 `AGENTS.md`**。
  - `CLAUDE.md` 里写了 `@AGENTS.md` → 读 `CLAUDE.md` 并通过导入带入 `AGENTS.md`。
  - 原生直读 `AGENTS.md` 要求 **Claude Code v2.1.277+**。
- **压制判定清单与 `CLAUDE.local.md` 暗坑** `[网页 u01 · AGENTS.md > When Claude Code reads AGENTS.md]`：
  - **会压制 `AGENTS.md` 的文件**：工作目录或任意上级目录中的 `CLAUDE.md`、`.claude/CLAUDE.md`、`CLAUDE.local.md`。
  - **不会压制、与 `AGENTS.md` 并行加载的文件**：`~/.claude/CLAUDE.md`、组织级 managed `CLAUDE.md`、`.claude/rules/`。
  - **常见暗坑（NOTE）**：在依赖 `AGENTS.md` 的项目里，只要你建了一个未提交的个人 `CLAUDE.local.md`，就会导致 Claude **突然停止读取 `AGENTS.md`**！解法是把 **Project instructions** 改成 `claude-md-and-agents-md`。
  - **加载反馈与子目录行为**：启动时读当前目录及所有上级的 `AGENTS.md` 和 `.claude/AGENTS.md`，交互会话会打印 `no CLAUDE.md found; AGENTS.md loaded: <path>`；子目录的 `AGENTS.md` 在 Read 工具打开该目录文件且该子目录没有三种 `CLAUDE.md` 时按需加载。
  - **`AGENTS.md` 内支持与不支持项**：支持展开 `@path` 导入、受 `claudeMdExcludes` 过滤、遵循子代理无项目指令启动规则；**明确不读取** `AGENTS.local.md`、`AGENTS.override.md` 或 `.agents/` 目录下的任何文件。
- **四种 `Project instructions` 加载模式** `[网页 u01 · AGENTS.md > Choose which instruction files load]`：
  1. `claude-md-or-agents-md`（默认）：有 `CLAUDE.md`/`CLAUDE.local.md` 就只读它们，否则读 `AGENTS.md`。
  2. `claude-md-and-agents-md`：同时读两者（每层先 `CLAUDE.md` 后 `AGENTS.md`）；**自带去重**，已通过 `@` 导入或软链加载过的 `AGENTS.md` 不会重复读两次。
  3. `claude-md`：只读 `CLAUDE.md`。
  4. `managed-only`：启动时仅加载组织级 managed `CLAUDE.md` 和 Auto memory（排除项目/本地/用户 `CLAUDE.md`、`.claude/rules/` 和所有 `AGENTS.md`；但**子目录的 `CLAUDE.md`/`.claude/rules/` 及路径限定规则仍会按需加载**）。
  - **配置作用域限制**：`pluginConfigs` 下的 `cc-plugin-agents-md@builtin` 仅在 `~/.claude/settings.json`、`--settings` 文件或 managed settings 中生效，**写在项目/本地 settings 中会被忽略**！v2.1.285 之前插件 ID 为 `agents-md@builtin`（v2.1.285+ 同时兼容两个 ID）。修改从下一条消息及所有新会话立即生效。
- **原生读取 `AGENTS.md` 不可用的边界条件** `[网页 u01 · AGENTS.md > When AGENTS.md support is unavailable]`：
  - 版本低于 v2.1.277；用 `/plugin` 禁用了内置 `AGENTS.md` 插件；从 ≤v2.1.276 升级后的首次会话（部分情况需下一会话生效）；v2.1.281 之前的 Amazon Bedrock 或关闭遥测的会话。
- **原生 `AGENTS.md` 与 `CLAUDE.md` 的三处关键差异** `[网页 u01 · AGENTS.md > Where AGENTS.md differs from CLAUDE.md]`：
  1. **`InstructionsLoaded` hook**：原生直接读 `AGENTS.md` **不触发**该 hook（但经 `CLAUDE.md` 导入或软链的 `AGENTS.md` 会正常触发）。
  2. **`--add-dir` + `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD`**：只加载附加目录的 `CLAUDE.md`，**不加载其 `AGENTS.md`**。
  3. **外部 `@path` 导入**：`AGENTS.md` 里的外部导入**不会弹窗请求审批**，仅当你已为该项目审批过外部导入时才加载。
- **Windows 下严禁用符号链接共享 `AGENTS.md` 与 `CLAUDE.md`** `[网页 u01 · AGENTS.md > Share one file with other coding tools]`：
  - 原话：*"if you or anyone who clones the repository works on Windows, use the `@AGENTS.md` import instead. Creating a symlink there needs Administrator privileges or Developer Mode, and Git checks a committed symlink out as a plain text file unless `core.symlinks` is enabled, which leaves that clone with a one-line `CLAUDE.md` in place of your instructions"*
  - 另有一条跨平台限制：Edit/Write 工具拒绝通过软链写入 `CLAUDE.md`，报错并引导 Claude 去改目标 `AGENTS.md`。

### 3. 书里给的具体做法、步骤与案例
- **通过 `settings.json` 启用双读配置示例**：
  ```json
  {
    "pluginConfigs": {
      "cc-plugin-agents-md@builtin": {
        "options": { "instructionFiles": "claude-md-and-agents-md" }
      }
    }
  }
  ```
- **清理四类历史变通方案的具体操作**：
  1. `CLAUDE.md` 含 `@AGENTS.md` → **可保留**（无论哪种模式都绝不会读两次）；若无其他内容可直接删 `CLAUDE.md`，若存在不支持直读的旧会话则保留。
  2. `CLAUDE.md` 用自然语言写“请去读 `AGENTS.md`” → **高危反例**（Claude 只有自己决定去打开时才看得到），必须删掉 `CLAUDE.md` 或把那句话改成 `@AGENTS.md`。
  3. `CLAUDE.md` 软链指向 `AGENTS.md` → 留删皆可，只读一次。
  4. `SessionStart` hook 打印 `AGENTS.md` → **必须删除**，否则原生读取启用后会在上下文塞入两份副本。
- **跨工具共享单源的标准模板**（用 `AGENTS.md` 做全工具共享底板，`CLAUDE.md` 只做导入 + Claude 专属追加）：
  ```markdown
  @AGENTS.md

  ## Claude Code

  Use plan mode for changes under `src/billing/`.
  ```
  完成后在新会话跑 `/context all`，确认 `CLAUDE.md` 出现在 **Memory files** 下。
- **从其他工具迁移指令**：
  - 跑 `/init` 自动吸纳 `.cursor/rules/`、`.cursorrules`、`.github/copilot-instructions.md`；开启 `CLAUDE_CODE_NEW_INIT=1` 时额外吸纳 `AGENTS.md`、`.devin/rules/`、`.windsurf/rules/`、`.windsurfrules`、`.clinerules`。
  - 跑 `/import` 一次性把其他受支持编码代理的配置（含 `AGENTS.md`、MCP servers、commands、subagents、skills）迁入 Claude Code。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **“单一共享源 + 工具专属薄壳”模式极契合《无限原野》的多代理现实**：本项目同时使用 Claude（Sonnet/Opus/Haiku）、Gemini、DeepSeek 以及 Antigravity/Orca 环境，必须兼顾读 `AGENTS.md` 的代理和读 `CLAUDE.md` 的代理。本章给出最干净的单一真相方案：把全模型通用规矩只放在 `AGENTS.md`，`CLAUDE.md` 顶部写 `@AGENTS.md` 并只在下方补少量 Claude Code 专属说明（或反过来单向引用，绝不双向循环、绝不两边各抄一份红线！）。
- **可复用**：
  - **直接修正当前仓库的双文件循环互指与重复内容（纯删修，零新增）**：
    - 现状实查：`CLAUDE.md` 第 1 行 `@AGENTS.md` ↔ `AGENTS.md` 第 1 行 `@CLAUDE.md`，构成**双向循环导入**；且两份文件里都重复写了“不准硬编码红线”和“安全与原创（`secrets.json`、《再生勇士》屏蔽表、未成年 NPC）”。
    - 具体修法：确认以 `AGENTS.md` 为全代理共享底板（放所有模型必须遵守的北极星、不准硬编码红线、安全与原创、核心真相源清单），删除 `AGENTS.md` 第 1 行的 `@CLAUDE.md` 循环导入；`CLAUDE.md` 保留第 1 行 `@AGENTS.md`，删掉与 `AGENTS.md` 重复的红线/安全条款，只留 Claude Code 侧工作流说明——这样无论 Claude Code（任何 `Project instructions` 模式、任何版本，包括旧会话）还是 Antigravity/Codex/Gemini，都只读一份清晰无冗余、无循环的指令，且完全兼容 Windows（不用软链）。
- **不适用/需警惕及理由**：
  - **严禁在《无限原野》用 `ln -s AGENTS.md CLAUDE.md` 软链**：本项目主力开发环境正是 Windows（`F:\dnd-worktrees\dnd\antigravity`），按本章警告，Git 在 Windows 未开 `core.symlinks` 时会把软链签出为单行纯文本，直接毁掉项目指令。
  - **警惕 `CLAUDE.local.md` 暗坑与 `pluginConfigs` 放错位置**：如果未来有人想删 `CLAUDE.md` 只留 `AGENTS.md`，一旦某台机器上建了个人 `CLAUDE.local.md`，Claude Code 就会悄悄不再读 `AGENTS.md`；且 `pluginConfigs` 写在项目 `.claude/settings.json` 里是无效的（会被静默忽略）。因此本项目保留薄壳 `CLAUDE.md`（首行 `@AGENTS.md`）比纯靠自动回退更稳妥、兼容性更强。
  - **不适用 `/import` 迁移**：本项目没有需要迁入的 Cursor/Windsurf/Cline 规则资产。

---

## 第 4 章：Auto Memory 自动记忆机制与 `/memory` 管理界面（Auto memory & View and edit with /memory）

### 1. 本章具体在讲什么
本章详细拆解了 Claude Code 自动记忆系统的内部运作机理与人工管理入口：
1. **记忆分类与过滤原则**（`Auto memory` 开篇）：定义 Claude 自动保存的 4 种 frontmatter `type` 类型，明确什么内容不存、以及并非每次会话都存的选择性策略。
2. **开关与受限会话规则**（`Enable or disable auto memory`）：默认开关在本地 vs 自托管环境下的区别、用户级/项目级/环境变量三种关闭方式，以及后台会话与嵌套会话“只能关不能开”的限制。
3. **存储路径、多工作树共享与安全策略**（`Storage location`）：默认目录结构（`MEMORY.md` 索引 + 主题文件）、自定义路径 `autoMemoryDirectory` 与 `CLAUDE_CODE_PROJECT_DIR_NAME`、工作区信任规则与只读沙箱保护、以及免受会话日志定时清理（`cleanupPeriodDays`）波及的持久性保障。
4. **加载截断、写后校验、子代理隔离与时间戳**（`How it works`）：200 行 / 25KB 启动读取硬上限、超限后的写入提醒与重写报错机制、与 `CLAUDE.md` 4 MiB 上限的对照、主题文件按需读取、子代理继承边界、UI 反馈提示与自动 `modified` 时间戳。
5. **人工浏览、编辑与对话指令入口**（`Audit and edit your memory` & `View and edit with /memory`）：`/memory` 命令的完整功能、GUI 与终端编辑器交互差异，以及“让 Claude 记住某事”分别落入 Auto memory 还是 `CLAUDE.md` 的触发句式差异。

### 2. 核心观点、原则与原话要点（附页码）
- **Auto memory 只存四类无法从代码推导的元知识** `[网页 u01 · Auto memory]`：
  - `user`：你的角色、专长与工作偏好。
  - `feedback`：你给 Claude 的纠偏以及你确认认可的做法。
  - `project`：正在推进的工作、截止日期、以及**无法从代码或 git 历史推导出的决策**。
  - `reference`：项目外部信息入口（如 issue tracker、监控面板地址）。
  - **明确不存的内容（极重要原则）**：*"Claude skips anything it can derive from the codebase, such as architecture, file paths, or debugging fixes. It also skips anything your CLAUDE.md files already say."*（凡能从代码库推出的架构、文件路径、调试修法，或 `CLAUDE.md` 已经写明的，一律不存入 Auto memory。）
  - **非每轮必存**：Claude 仅在判断信息对未来会话有用时才保存。
- **默认开关与后台/嵌套会话安全限制** `[网页 u01 · Auto memory > Enable or disable auto memory]`：
  - 本地会话默认开启；自托管环境（Claude Tag 会话之外）默认关闭。
  - 在**后台会话**或**由另一个 Claude Code 会话通过 Bash 启动的嵌套会话**中，`/memory` 开关**只能关闭、不能重新打开**（显示 `off · can't be turned on here; use a session started outside Claude Code`），必须回到终端直接启动 `claude` 开启。
- **跨工作树共享与本机隔离** `[网页 u01 · Auto memory > Storage location]`：
  - 默认路径 `~/.claude/projects/<project>/memory/`，`<project>` 由 git 仓库推导——**同一 git 仓库下的所有 worktrees 与子目录共享同一个 auto memory 目录**（非 git 仓库则用项目根目录）。
  - **本机私有**：仅存本地机器，**不跨机器也不跨云环境共享**。
  - **免于自动清理**：Claude Code 按 `cleanupPeriodDays` 清理旧会话记录时，会排除 memory 目录；记忆文件一直留存直到人或 Claude 手动改删。
  - **仓库指定目录的安全红线**：在项目 `.claude/settings.json` 或 `.claude/settings.local.json` 里设 `autoMemoryDirectory` 受与 hooks 相同的 workspace trust 规则约束；当开启 `permissions.blockReadsOutsideWorkingDirectories` 时，Claude Code 既不从仓库配置文件指定的路径读取、也不向其写入任何 auto memory（无论该目录位于何处）。
- **`MEMORY.md` 索引模式与双阈值硬截断** `[网页 u01 · Auto memory > How it works]`：
  - 启动时仅加载 `MEMORY.md` 的**前 200 行或前 25KB**（先到者为准）；各主题文件（如 `user_role.md`、`feedback_testing.md`）启动时不加载，需要时由 Claude 用标准文件工具按需读取。
  - **写后自动巡检**：Claude 每次写 `MEMORY.md` 后，系统自动测量行数与字节数；接近上限时提醒精简（每条一行、细节拆进主题文件、合并或删除过时条目）；**超过上限时写入虽成功，但立刻返回错误要求 Claude 重写索引**，因为超限部分下次加载会被丢弃。
  - **对照注记（NOTE）**：200 行/25KB 仅限 `MEMORY.md`；启动时加载的 `CLAUDE.md` 只要 **≤ 4 MiB** 就全文加载，**超过 4 MiB 则整份跳过、一字不加载**；路径限定规则和子目录 `CLAUDE.md` 另有更小的按需单文件上限（见第 5 章）。
- **子代理记忆隔离规则** `[网页 u01 · Auto memory > How it works]`：
  - 主会话的 Auto memory **不会**自动加载进子代理（subagents），**唯一例外是 `fork`**（继承父会话与 system prompt）。子代理通过自身 `memory` 字段开启的 Auto memory 存在独立目录。
- **自动时效标记** `[网页 u01 · Auto memory > How it works]`：
  - Claude 写入以 YAML frontmatter 开头的记忆文件时，Claude Code 自动在 frontmatter 中写入 ISO 8601 格式的 `modified` 时间戳，供人和 Claude 判断事实是否陈旧。
- **自然语言触发分流** `[网页 u01 · View and edit with /memory]`：
  - 说“记住 X（remember ... / always use pnpm）” → 存入 **Auto memory**。
  - 明确说“把这条加进 `CLAUDE.md`（add this to CLAUDE.md）” → 才改 **`CLAUDE.md`**。

### 3. 书里给的具体做法、步骤与案例
- **关闭 Auto memory 的三种精确方式**：
  1. 用户全局：会话内 `/memory` 切开关（写入 `~/.claude/settings.json` 的 `autoMemoryEnabled`）。
  2. 单项目关闭：在项目配置中写入 `{"autoMemoryEnabled": false}`。
  3. 环境变量临时/脚本关闭：`CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`。
- **自定义存储位置**：
  - 使用 `autoMemoryDirectory`（支持所有 settings 作用域，值须为绝对路径或 `~/` 开头），如 `{"autoMemoryDirectory": "~/my-custom-memory-dir"}`。
  - 使用 `CLAUDE_CODE_PROJECT_DIR_NAME` 配合 `CLAUDE_CONFIG_DIR`（v2.1.234+）：把该名称作为 `<config dir>/projects/` 下的 `<project>` 目录名，使共用该配置目录的多个仓库共享同一 auto memory 目录。
- **索引 + 主题文件标准目录示例**：
  ```text
  ~/.claude/projects/<project>/memory/
  ├── MEMORY.md           # 索引，每条一行，启动加载
  ├── user_role.md        # 单条主题记忆
  ├── feedback_testing.md # 单条主题记忆
  └── ...
  ```
- **日常审阅与编辑流程**：
  - 在会话中运行 `/memory`：列出用户级与项目级的所有 `CLAUDE.md`、`CLAUDE.local.md` 及其他记忆文件（包括尚未创建的文件，选中即自动创建并打开），可一键开关 Auto memory 或打开 Auto memory 目录。
  - 编辑器表现：VS Code 等 GUI 编辑器另开窗口不阻塞会话；Vim 等终端编辑器接管终端直至退出。
  - 观察 UI 提示：看到 `"Saved 2 memories"` 或 `"Recalled 2 memories"` 即代表 Claude 正在实时读写记忆目录；所有文件均为纯 Markdown，随时可人工修改或直接删除。

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **借鉴“索引 + 按需主题文件 + 绝不存可从代码推导的事实”的认知减负设计**：Auto memory 的 `MEMORY.md` 强制控在 200 行/25KB，且明确拒绝记录架构、文件路径、调试修法等“代码本身已说明或易过时”的内容，只记 `feedback`（纠偏）与 `project`（非代码可推导决策），并附 `modified` 时间戳防过期。反观《无限原野》：`docs/统一底层设计/`（5.4 万行）和 `docs/审查/现行有效裁定.json`（126 条）与真实代码大量脱节（例如设计 64 个规则模块而 `world/actions/core.json` 一度只接 2 个动作）。这启示我们在修剪项目文档时，**不要把代码里一眼能查到的目录树、导出列表、实现细节重复抄进项目记忆文档**，而是把唯一真相留给代码与数据表，文档只记意图、红线与非代码可推导的产品裁定。
  - **确认主会话换班与 `state.json` 落盘的不可替代性**：Auto memory 是**本机私有、非确定性触发、不跨云机/跨机器、也不自动进子代理**的软笔记，因此完全不能替代项目现有的 `docs/卡档案/<卡>/state.json` 与 `docs/状态快照.generated.md` 作为换班与多代理交接状态；反而说明本项目的 `state.json` 覆盖写设计在工程上是对路的。
- **可复用**：
  - **在派发给自动化脚本或独立子会话时按需关闭 Auto memory**：经 `tools/dispatch/dispatch.mjs` 调起的批量写码/审卡/出题会话，若不想它们往亮圳本机的共享 `~/.claude/projects/<project>/memory/` 里乱写杂乱笔记或互相串味（例如出题代理读到写码代理留下的笔记、破坏三方隔离），可在受控派发环境变量里显式传入 `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`（属于修现有派发隔离漏洞，不新增门禁层）。
  - **主会话人工审计本机记忆**：亮圳与主会话可定期在本地交互会话跑 `/memory`，打开本机 `~/.claude/projects/<project>/memory/` 清理掉已经过期（比如旧门禁时期、已废止的“单项超 5 元停线”或旧测试口径）的自动记忆条目，防止旧记忆在后台悄悄把主会话拉回官僚旧习惯。
- **不适用/需警惕及理由**：
  - **高度警惕“同仓库多工作树共享 Auto memory”对三方隔离与换班的隐形污染**：《无限原野》在本地用 Orca 同时开多个 worktree（如写码 `feat/<card>`、出题 `test/<card>`、审卡、主会话），因为它们同属一个 git 仓库，**默认全部共享同一个 `~/.claude/projects/<project>/memory/`**！这意味着写码会话若存了一条 `project` 或 `feedback` 记忆，审卡或出题会话启动时可能顺手读到，既可能污染三方独立判断，也可能让换班后的新主会话被过时的历史偏好带偏。对非主会话的独立角色会话禁用 Auto memory（`CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`）或定期清理，是非常现实的防污染举措（若决定在团队范围默认关闭本项目 `autoMemoryEnabled: false`，则需标「产品拍板」/技术管理拍板）。
  - **切勿依赖 Auto memory 给腾讯云 `dnd-runner` 或 CI 传知识**：Auto memory 不跨机器、不跨云环境，任何需要云机与 CI 依赖的契约必须留在仓库版本控制中。

---

## 第 5 章：记忆与指令故障排查及延伸资源（Troubleshoot memory issues & Related resources）

### 1. 本章具体在讲什么
本章针对真实工程中最常踩的 **6 类记忆与指令失效故障**，给出底层机制揭秘与按步骤定位清单，并在文末提供 4 篇延伸官方文档索引：
1. **Claude 不遵守我的 `CLAUDE.md`**（`Claude isn't following my CLAUDE.md`）：揭示 `CLAUDE.md` 并非系统提示词而是**系统提示词之后的用户消息**这一核心实现细节，给出 7 项排查步骤、内置 Git 指令冲突的关闭开关、Hook 与 `--append-system-prompt` 升级手段，以及 `InstructionsLoaded` 调试 hook。
2. **我的 `AGENTS.md` 没加载**（`My AGENTS.md isn't loading`）：3 步按序排错清单与 `/memory` 验证（含 v2.1.280 之前不可见的版本差异）。
3. **不知道 Auto memory 存了什么**（`I don't know what auto memory saved`）：通过 `/memory` 直达纯 Markdown 目录。
4. **我的 `CLAUDE.md` 太大了**（`My CLAUDE.md is too large`）：单文件与启动总和告警机制、4 MiB 整文件跳过阈值，以及 `/doctor` 体检的删减启发式原则。
5. **Claude 忽略了子目录 `CLAUDE.md` 的后半段**（`Claude ignores the end of my subdirectory CLAUDE.md`）：披露 v2.1.309 起新增的**按需加载文件单文件字符截断上限**（按 200K / 1M 上下文窗口与模型版本分档）及 `wc -m` 测量修复步骤。
6. **`/compact` 压缩后指令似乎丢了**（`Instructions seem lost after /compact`）：说明哪些指令能自动穿越压缩、哪些按需重载、哪些会永久丢失。
7. **延伸资源**（`Related resources`）：指向配置排障、Skills、Settings、Subagent memory 四篇关联文档。

### 2. 核心观点、原则与原话要点（附页码）
- **`CLAUDE.md` 的真实注入位置（最关键的底层真相）** `[网页 u01 · Troubleshoot memory issues > Claude isn't following my CLAUDE.md]`：
  - 原话：*"CLAUDE.md content is delivered as a user message after the system prompt, not as part of the system prompt itself. Claude reads it and tries to follow it, but there's no guarantee of strict compliance, especially for vague or conflicting instructions."*
  - 阐释：这从根本上解释了为什么“往 `CLAUDE.md` 里写更多严厉措辞”依然无法达到 100% 强约束——它在消息层级上只是一条紧跟系统提示词之后的 user message。
- **隐藏冲突源：与 Claude Code 内置 Git 指令打架** `[网页 u01 · Troubleshoot memory issues > Claude isn't following my CLAUDE.md]`：
  - 若你的 `CLAUDE.md` 定义了自定义 commit 或 PR 规范，可能与 Claude Code 自带的内置 Git 指导直接冲突！必须通过设置 `includeGitInstructions` 关掉内置 Git 指令，并用 `attribution` 设置署名文本。
- **三个强度阶梯** `[网页 u01 · Troubleshoot memory issues > Claude isn't following my CLAUDE.md]`：
  - 常规软规范 → `CLAUDE.md`（user message 层）。
  - 脚本/自动化需要系统提示词级权威 → 启动参数 `--append-system-prompt`（适合脚本与自动化，而非日常交互；恢复会话行为另见 CLI 文档）。
  - 固定生命周期必执行动作（如每次提交前、每次编辑后）→ Hook（脱离模型决策的 shell 执行）。
- **子目录 `CLAUDE.md` 的测试陷阱** `[网页 u01 · Troubleshoot memory issues > Claude isn't following my CLAUDE.md]`：
  - 子目录 `CLAUDE.md` 不会出现在启动时的 `/context all` **Memory files** 列表中；加载时终端会出现一行 `Loaded <path>`。
  - **测试技巧**：测新建子目录 `CLAUDE.md` 时，**要从 shell 里自己创建，不要让 Claude 去写**，然后再让 Claude 读该子目录里的某个文件（否则因 Claude 刚写过上下文里已有内容，无法真实检验按需加载是否触发）。
- **`CLAUDE.md` 体积告警与 `/doctor` 裁剪黄金法则** `[网页 u01 · Troubleshoot memory issues > My CLAUDE.md is too large]`：
  - 超 200 行降遵循度；超 **4 MiB 整份跳过不加载**。
  - 单文件超推荐长度，或**所有启动加载文件（每个 `CLAUDE.md`、rules 文件、`@path` 导入各自计为一个文件）加总超过综合上限**时，启动和 `/status` 都会报警。
  - **`/doctor` 删减铁律（含金量极高）**：*"it cuts content Claude can derive from the codebase, such as directory layouts, dependency lists, and architecture overviews, and keeps pitfalls, rationale, and conventions that differ from tool defaults."*——**删掉 Claude 能从代码库自行推导的目录布局、依赖清单、架构总览；只保留踩坑点（pitfalls）、设计理由（rationale）、以及与工具默认行为不同的约定（non-default conventions）！**
- **按需加载文件的字符截断硬上限（v2.1.309+ 新增）** `[网页 u01 · Troubleshoot memory issues > Claude ignores the end of my subdirectory CLAUDE.md]`：
  - **适用范围（三类按需文件）**：① 启动目录之下的子目录中的 `CLAUDE.md` / `CLAUDE.local.md` 及其 `@path` 导入文件；② 子目录 `.claude/rules/` 下的规则文件；③ 项目 `.claude/rules/` 或 `~/.claude/rules/` 中的路径限定规则。
  - **超限后果**：Claude 只收到文件开头一段，末尾附注提示“请用 Read 工具读完剩余部分”；在 Claude 主动决定 Read 之前，后半段指令**完全不在上下文中**。
  - **分档字符上限**：
    - **200K 上下文窗口**：**40,000 字符**。
    - **1M 上下文窗口**：Claude Opus 4.6 与 Claude Sonnet 4.6 为 **200,000 字符**；后续更新模型为 **150,000 字符**。
  - v2.1.309 之前不对按需加载文件施加此限制。
- **`/compact` 压缩后的记忆存活分级** `[网页 u01 · Troubleshoot memory issues > Instructions seem lost after /compact]`：
  - **自动存活**：项目根目录 `CLAUDE.md` 会在 `/compact` 后**自动从磁盘重读并重新注入**。
  - **按需复活**：子目录嵌套 `CLAUDE.md` 与带 `paths:` 的路径规则在压缩后先卸载，待再次读写匹配文件时重新加载。
  - **彻底丢失**：仅在对话中口头交代过的指令在压缩后可能消失，必须写入 `CLAUDE.md` 才能持久存活。

### 3. 书里给的具体做法、步骤与案例
- **排查“不遵守 `CLAUDE.md`”的 7 步清单**：
  1. 跑 `/context all` 查 **Memory files**，确认文件是否真的在启动时加载了（缺失即模型看不见，用 `/memory` 编辑）。
  2. 留意是否出现 `Instruction file not loaded` 提示并按错误文档处置。
  3. 对子目录 `CLAUDE.md`，用 shell 创建后让 Claude 读同目录文件，观察终端是否打印 `Loaded <path>`。
  4. 核查文件路径是否在当前会话加载位置集合内。
  5. 把模糊语句改成具体可验证指令。
  6. 排查跨 `CLAUDE.md` 文件的冲突指令。
  7. 检查是否与内置 Git 指令冲突（配 `includeGitInstructions` 与 `attribution`）。
  - 进阶调试：挂载 `InstructionsLoaded` hook 记录具体加载了哪些 `CLAUDE.md`/rules、何时加载、为何加载。
- **排查“`AGENTS.md` 不加载”的 3 步清单**：
  1. 沿工作目录向上排查是否存在任何 `CLAUDE.md`、`.claude/CLAUDE.md` 或 `CLAUDE.local.md`（不含 `~/.claude/CLAUDE.md`）。
  2. 跑 `claude --version` 确认 ≥ v2.1.277（Bedrock 或禁遥测环境需 ≥ v2.1.281）。
  3. 跑 `/config` 确认 **Project instructions** 未被设为 `claude-md` 或 `managed-only`；再用 `/memory` 查列表确认路径（注：v2.1.280 之前 `/memory` 和 `/context` 不列出直读的 `AGENTS.md`，需直接问 Claude 它看到的项目指令是什么）。
- **排查并修复“子目录 `CLAUDE.md` 后半段被忽略”的 4 步流程**：
  1. 确认该文件属于上述三类按需加载文件。
  2. 对照会话上下文窗口（200K → 40,000 字符；1M → 200,000 或 150,000 字符）查出限额。
  3. 运行 `wc -m path/to/CLAUDE.md` 测量精确字符数。
  4. 超限则精简内容，或拆成多个独立 rules 文件（每个 rules 文件单独计算限额）；未超限则转回“不遵守 `CLAUDE.md`”清单继续排查。
- **延伸资源 4 篇**：
  - `debug-your-config.md`（配置生效诊断）
  - `skills.md`（按需加载的可复用工作流）
  - `settings.md`（配置 Claude Code 行为）
  - `sub-agents.md#enable-persistent-memory`（子代理自动记忆）

### 4. 与本项目（《无限原野》infinite-world）的关系
- **可借鉴**：
  - **用 `/doctor` 裁剪法则直接指导《无限原野》`CLAUDE.md` 与 `docs/派活卡头规矩.md` 的瘦身**：
    - 黄金法则“删掉可从代码库推导的布局/清单/总览，只留踩坑点、理由、与工具默认不同的约定”正中本项目要害。
    - 例如 `CLAUDE.md` 当前写了大量关于目录归属、CI 流程步骤枚举、历史消息号出处、旧零件搬入 6 闸等长段文字，且 `CLAUDE.md` 第 6 行要求“每次启动、**压缩**或换班后，只读 3 份文件：`docs/产品原则.md`、`CLAUDE.md`、`docs/状态快照.generated.md`”——但按本章 `/compact` 机制，**根目录 `CLAUDE.md` 压缩后本来就会自动从磁盘重读并重新注入**，要求 AI 压缩后再手动 Read 一遍 `CLAUDE.md` 本身就是冗余重复操作！只需在压缩后关注变动中的 `docs/状态快照.generated.md` 和在途 `state.json` 即可。
  - **排查内置 Git 指令与本项目提交规范的潜在冲突**：《无限原野》在 `docs/派活卡头规矩.md` 与 `CLAUDE.md` 中对 commit 说明格式（如 `卡分支：`、`角色：`、`标识：`、禁止 `--no-verify`、禁止 force-push）有强约定，且 Claude Code 默认自带 Git commit/PR 内置提示与 Co-Authored-By 署名规则。若本机 Claude Code 写码会话反复把 commit 写成默认格式或漏写项目约定字段，优先检查是否与内置 Git 指令打架，可在用户配置里用 `includeGitInstructions` / `attribution` 消除冲突，而不是往 `CLAUDE.md` 里再加十行警告。
  - **把“系统提示词级指令（`--append-system-prompt`）”留给 `tools/dispatch/dispatch.mjs` 自动化派卡场景**：当 `dispatch.mjs` 自动化拉起 Claude CLI 跑单卡任务时，与其在卡头重复贴 126 行的 `docs/派活卡头规矩.md` 稀释上下文，不如把精简后的几条刚性契约通过 `--append-system-prompt`（或精简卡头）精准送入，减少单卡 Token 消耗和跑偏（前提是只修现有 `dispatch.mjs` 传参，不新增额外门禁层；且不触碰正在运行的 `SLIM-1B`）。
- **可复用**：
  - **立刻可用的零成本排障动作**：
    - 遇到子会话无视 `CLAUDE.md` 或 `AGENTS.md` 时，先按本章清单跑 `/context all` + `/memory` + `claude --version`（确认 ≥v2.1.277 / v2.1.281），不再靠猜。
    - 跑 `/doctor` 检查 `CLAUDE.md` 字符与启动综合体量警告，防止启动加载总和超限导致尾部指令被弱化或静默截断。
- **不适用/需警惕及理由**：
  - **严禁借排障名义新增 `InstructionsLoaded` hook 或提交前本地 hook 门禁**：本章推荐用 hook 保障必执行动作或用 `InstructionsLoaded` 做日志追踪，但《无限原野》当前有 `.githooks/` 与 CI 门禁臃肿的前车之鉴，且亮圳已立下 2026-11-29 硬规矩（**只许删和修，不新增门禁或审查层**）。日常排查用交互式 `/context all` 与 `/memory` 已完全够用，绝不要在仓库里新增任何常驻 hook 配置。
  - **警惕对 `CLAUDE.md` 产生“硬约束幻觉”**：本章一再强调 `CLAUDE.md` 只是 `user message`，没有严格合规保证。对《无限原野》而言，防止 AI 写假绿、写孤岛导出、硬编码特例，不能靠不断加厚 `CLAUDE.md` 或 `docs/派活卡头规矩.md`（那已经被历史证明失败，导致 67% 提交在改治理/文档）；真正的正途是：① **删瘦修准** `CLAUDE.md` / `AGENTS.md` 到高信噪比核心红线；② 靠真实可玩的竖切片与端到端游玩验收（`tests/e2e/vertical-slice-smoke.test.mjs` 与真实跑局）暴露真实问题；③ 涉及“主会话是否解除一刀切禁写代码”“是否把 `docs/派活卡头规矩.md` 的四层门禁条款大幅删并”等制度性改动，明确列项提交「产品拍板」/亮圳拍板，不私自越权修改硬规则。

---

<!-- unit:u02 pages:3-4 -->

# 《Claude Code Best Practices & Architecture Docs》逐页精读：u02（序号 3–4）

> **来源与完整性说明**：本单元对应 Anthropic 官方文档两篇完整抓取的 Markdown 原文——序号 3 `Common workflows`（`https://code.claude.com/docs/en/common-workflows.md`）与序号 4 `How Claude Code works`（`https://code.claude.com/docs/en/how-claude-code-works.md`）。原文为官方网页直出，无 OCR 错字或截断；文中两张架构示意图以 Markdown 图片链接及完整 `alt` 文本呈现，部分展开主题通过超链接指向其他子页（如 `sessions.md`、`worktrees.md`、`headless.md`、`memory.md`、`checkpointing.md` 等），本精读严格据原文记录，不臆测外链子页未在本文出现的内容。

---

## 第一章（序号 3）：Common Workflows（常见工作流）

### 1. 本章具体在讲什么

本章是 Claude Code 面向日常研发任务的**分步操作食谱（step-by-step recipes）**，定位上与高层策略指南 `Best practices` 互补，专注于把日常高频开发动作拆解为可直接照搬的提示词与命令行工作流。开头提示可通过 `https://code.claude.com/docs/llms.txt` 获取完整文档索引以发现全部页面。

全章共分 **6 个主板块 + 1 个延伸导航（Next steps）**，完整脉络如下：

1. **Prompt recipes（日常提示词食谱，共 10 类任务）**：覆盖“不熟悉代码库探索（全局概览 + 定位相关代码）”、“高效修 Bug”、“代码重构”、“编写与补全测试”、“创建与关联 PR”、“补充和校验文档”、“在笔记与非代码目录中工作”、“图像分析与视觉转代码”、“使用 `@` 引用文件/目录/MCP 资源（含大文件限制与 Hook 安全旁路警告）”、“定时调度运行 Claude（4 种调度形态对比）”、“向 Claude 询问自身能力与文档”。
2. **Resume previous conversations（续接历史会话）**：解决跨时段、跨多次坐班的连续工作，避免反复重讲上下文。
3. **Run parallel sessions with worktrees（用 Git Worktree 并行跑多个会话）**：解决同一仓库多任务并发修改互相踩踏文件的问题。
4. **Plan before editing（先规划再落盘修改）**：通过只读规划模式在真正改动磁盘前先审阅修改方案。
5. **Delegate research to subagents（将调研任务委派给子代理）**：防止探索大型代码库时大量文件读取撑爆主会话上下文窗口。
6. **Pipe Claude into scripts（将 Claude 通过管道接入脚本）**：以非交互模式嵌入 CI、pre-commit hook 或批处理流水线。
7. **Next steps（延伸阅读卡片）**：指引至 `Best practices`、`Manage sessions`、`Worktrees`、`Extend Claude Code`。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **由粗到细探索未知代码库，并索要领域术语表** `[序号 3 / Common Workflows > Understand new codebases]`
   - 原话要点：*"Start with broad questions, then narrow down to specific areas"* / *"Request a glossary of project-specific terms"*。先问全局概览，再深入架构模式、核心数据模型与具体子系统（如认证），并主动询问编码约定与项目专有术语表。
2. **用领域语言定位代码，并借代码智能插件实现精确跳转** `[序号 3 / Common Workflows > Find relevant code]`
   - 原话要点：*"Use domain language from the project"* / *"Install a code intelligence plugin for your language to give Claude precise 'go to definition' and 'find references' navigation"*。定位代码遵循“找文件 → 问协作关系 → 追端到端执行链路（从前端到数据库）”三段式，配合语言级代码智能插件提升定义跳转与引用查找精度。
3. **修 Bug 必须给足复现命令、堆栈与稳定性特征** `[序号 3 / Common Workflows > Fix bugs efficiently]`
   - 原话要点：*"Tell Claude the command to reproduce the issue and get a stack trace"* / *"Let Claude know if the error is intermittent or consistent"*。先给报错与复现方式，再让 Claude 给出多种修复方案对比，最后选定一种落手修改，避免盲改。
4. **重构必须小步、可测、行为等价** `[序号 3 / Common Workflows > Refactor code]`
   - 原话要点：*"Do refactoring in small, testable increments"* / *"while maintaining the same behavior"*。重构前先问清现代写法的收益与向后兼容需求，每次只做可独立测试的小步增量重构，并立即跑测试验证。
5. **测试生成要指明要验证的“行为”，并主动挖边界条件** `[序号 3 / Common Workflows > Work with tests]`
   - 原话要点：*"When asking for tests, be specific about what behavior you want to verify. Claude examines your existing test files to match the style, frameworks, and assertion patterns already in use."* 强调不要只泛泛要测试，而要说明具体待验行为，并专门要求 Claude 分析代码路径去挖遗漏的错误条件、边界值与异常输入（error conditions, boundary values, and unexpected inputs）。
6. **PR 必须经人复核风险，并可与会话双向关联回溯** `[序号 3 / Common Workflows > Create pull requests]`
   - 原话要点：*"Review Claude's generated PR before submitting and ask Claude to highlight potential risks or considerations."* 通过 `gh pr create` / `glab mr create` 创建或在既有 PR 上作业时，Claude Code 会自动把会话关联到 PR，后续可直接按 PR 号或 URL 找回上下文会话。
7. **文档应聚焦公共 API、接口与复杂逻辑，并附示例与规范校验** `[序号 3 / Common Workflows > Handle documentation]`
   - 原话要点：*"Request documentation for public APIs, interfaces, and complex logic"*。明确指定文档格式（如 JSDoc、docstrings），要求带示例，并在生成后对照项目规范自检。
8. **非代码目录同样适用，且文件按次实时重读不缓存冲突** `[序号 3 / Common Workflows > Work in notes and non-code folders]`
   - 原话要点：*"The `.claude/` directory and `CLAUDE.md` sit alongside other tools' config directories without conflict. Claude reads files fresh on each tool call, so it sees edits you make in another application the next time it reads that file."* 说明 Claude Code 可直接管笔记库与 Markdown 文档库，且外部编辑器的修改会在下次工具调用读取时立即可见。
9. **文字难以说清的场景优先直接给图** `[序号 3 / Common Workflows > Work with images]`
   - 原话要点：*"Use images when text descriptions would be unclear or cumbersome"*。适用于报错截图、UI 设计稿、架构图/数据库 ER 图，并支持单轮对话同时分析多张图片。
10. **`@` 文件引用的隐式加载规则与体积上限** `[序号 3 / Common Workflows > Reference files and directories]`
    - 原话要点：*"This includes the content of the file in the conversation when it fits the Read tool's token limit, 25,000 tokens by default. A text file larger than 256KB isn't included."* / *"@ file references add `CLAUDE.md` in the file's directory and parent directories to context"* / *"Directory references show file listings, not contents"*。
    - 规则细节：单文件默认 ≤25,000 tokens 且文本 ≤256KB 才会内联内容；目录引用只展文件列表不展内容；`@` 引用文件时会自动顺带把该文件所在目录及其所有父目录里的 `CLAUDE.md` 注入上下文。
11. **安全红旗：`@` 引用会绕过 `PreToolUse` Hook！** `[序号 3 / Common Workflows > Reference files and directories]`
    - 原话要点：*"Your `PreToolUse` hooks don't run when Claude Code includes a file you reference with `@`, because it makes no tool call."*
    - 警示与防御原则：如果团队依赖 `PreToolUse` hook 管控 Claude 能读哪些敏感文件，直接 `@` 会直接绕过 hook。必须二选一防堵：① 配 `Read` deny 规则（命中路径时 `@` 不会内联）；② 设 `CLAUDE_CODE_DISABLE_FILE_MENTIONS=1`（需 Claude Code v2.1.299+，仅在 shell、user settings 或 managed settings 生效，**在 project 和 local settings 中会被故意忽略**，防止恶意仓库覆写），强制 Claude 改走 `Read` 工具从而触发 hook。
12. **无人值守定时任务的提示词必须写死“成功标准”与“结果去向”** `[序号 3 / Common Workflows > Run Claude on a schedule]`
    - 原话要点：*"When writing prompts for scheduled tasks, be explicit about what success looks like and what to do with results. The task runs autonomously, so it can't ask clarifying questions."* 自主运行无法反问人类，提示词必须端到端闭合。
13. **自身能力问答查的是最新在线文档，而非滞后于本地版本** `[序号 3 / Common Workflows > Ask Claude about its capabilities]`
    - 原话要点：*"It looks up the answers in the current Claude Code documentation, so they aren't limited to the version you're running."* 需要动手交互教程时可用 `/powerup`。
14. **上下文隔离与并发防冲突三大工程原语：Worktree、Plan Mode、Subagent** `[序号 3 / Common Workflows > Run parallel sessions with worktrees / Plan before editing / Delegate research to subagents]`
    - Worktree：每个并行会话有独立分支与独立检出目录，避免编辑互撞（前提：仓库至少已有 1 次提交）。
    - Plan Mode：先读后拟方案，未获人类批准绝不改盘（状态栏显示 `⏸ plan mode on`）。
    - Subagent：*"Exploring a large codebase fills your context with file reads. Delegate the exploration so only the findings come back."* 把大范围读盘调研隔离在子代理独立上下文中，主会话只收摘要结论。

---

### 3. 书里给的具体做法、步骤与案例

1. **代码库探索四步 + 追踪三步**
   - 全局概览：`cd /path/to/project` → `claude` → `"give me an overview of this codebase"` → 追问 `"explain the main architecture patterns used here"` / `"what are the key data models?"` / `"how is authentication handled?"`。
   - 定位追踪：`"find the files that handle user authentication"` → `"how do these authentication files work together?"` → `"trace the login process from front-end to database"`。
2. **修 Bug、重构、测补、文档四套标准三/四步循环**
   - 修 Bug 案例：`"I'm seeing an error when I run npm test"` → `"suggest a few ways to fix the @ts-ignore in user.ts"` → `"update user.ts to add the null check you suggested"`。
   - 重构案例：`"find deprecated API usage in our codebase"` → `"suggest how to refactor utils.js to use modern JavaScript features"` → `"refactor utils.js to use ES2024 features while maintaining the same behavior"` → `"run tests for the refactored code"`（文中同时链接 Anthropic 博客的大规模 AI 代码迁移实践）。
   - 补测试案例（Swift）：找 `NotificationsService.swift` 未覆盖函数 → 生成测试脚手架 → 补边界条件用例 → 跑新测试并修失败项。
   - 补文档案例：找 `auth` 模块缺 JSDoc 的函数 → 给 `auth.js` 补 JSDoc → 增强上下文与示例 → 校验是否符合项目文档规范。
3. **PR 生命周期与会话回溯命令**
   - 直接一句 `"create a pr for my changes"`，或分步：总结改动 → `"create a pr"` → 补充安全改进说明。
   - 会话回溯：`claude --from-pr 1234`（打开按该 PR 过滤的会话选择器），或在 `/resume` 选择器搜索栏粘贴 PR URL。
4. **图像输入与交互操作**
   - 三种导入方式：① 拖拽进窗口；② 复制粘贴（`Ctrl+V`，Windows 与 WSL 下用 `Alt+V`）；③ 直接给路径（`"Analyze this image: /path/to/your/image.png"`）。
   - 四类典型案例：分析报错截图找根因、看数据库 Schema 图提新功能改表建议、看设计稿生成 CSS、看组件稿还原 HTML 结构。
   - 点击回看：对 Claude 引用的 `[Image #1]` 按 `Cmd+Click`（Mac）或 `Ctrl+Click`（Windows/Linux）用系统默认查看器打开。
5. **`@` 引用语法与禁用配置**
   - 单文件：`@src/utils/auth.js`；目录：`@src/components`；MCP 资源：`@github:repos/owner/repo/issues`；多文件：`@file1.js and @file2.js`。
   - 交互快捷键：输入 `@` 弹路径建议菜单，`Enter` 或 `Tab` 选中，再按 `Enter` 发送。
   - 安全禁用：在 shell 或 user/managed settings 的 `env` 中设 `CLAUDE_CODE_DISABLE_FILE_MENTIONS=1`（v2.1.299+），或配置 `Read` deny 规则。
6. **四种定时调度方案选型表**
   | 方案 | 运行位置 | 适用场景 |
   | :--- | :--- | :--- |
   | **Cloud scheduled tasks**（`claude.ai/code/routines`） | 云端（默认 Anthropic 托管） | 电脑关机仍需跑的任务；除定时外还支持 API 调用或 GitHub 事件触发 |
   | **Desktop scheduled tasks** | 本机（通过桌面端） | 需要直接访问本地文件、本地工具或未提交改动的任务 |
   | **GitHub Actions** | CI 流水线 | 与仓库事件（如新开 PR）绑定，或 cron 应与工作流配置放一起的任务 |
   | **`/loop`** | 当前 CLI 会话 | 会话开启期间的快速轮询 |
   - 正例提示词：*"Review open PRs labeled `needs-review`, leave inline comments on any issues, and post a summary in the `#eng-reviews` Slack channel."*（明确对象、动作、产出与投递目标）。
7. **能力查询与互动教学**
   - 6 类典型自问：能否建 PR、权限怎么管、有哪些 skills、怎么用 MCP、怎么配 Amazon Bedrock、Claude Code 的局限是什么；运行 `/powerup` 开启带动画演示的交互课程。
8. **五大高频工作流命令速查**
   - 续接会话：`claude --continue`（无历史时打印 `No conversation found to continue` 并退出）、`claude --resume`、会话内 `/resume`。
   - Worktree 并行：`claude --worktree feature-auth`（另开终端换名启动第二个隔离会话；另有 `.worktreeinclude` 及 `agent-view` 单屏监控多个后台代理）。
   - 规划模式：`claude --permission-mode plan`，或会话中按 `Shift+Tab` 切到 `⏸ plan mode on`。
   - 子代理调研：`"use a subagent to investigate how our auth system handles token refresh"`。
   - 管道非交互脚本：`git log --oneline -20 | claude -p "summarize these recent commits"`。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **用子代理做只读代码库与文档调研，治本解决主会话上下文爆炸**：本项目有 35 卷 5.4 万行 `docs/统一底层设计/`、64 个 `server-plugin/rules/` 模块与 700+ 测试文件。主会话每次统筹拆卡前，借鉴 *"Delegate research to subagents"* 原则，把“跨卷查依赖、找 0 生产调用孤岛、追 `server-plugin/index.mjs` → `rules/` → `world/` 真实执行链路”全部委派给只读子代理，只回收结构化发现，减少主会话频繁触发自动压缩和被迫换班。
2. **用“行为 + 边界条件”导向的测试提示词，替换脆弱的“按 bug 反算断言”习惯**：针对本项目“近 35 次合并有 17 次被迫改旧验收测试、甚至按 bug 误差反算断言假绿”的痛点，借鉴 `Work with tests` 的核心原则——写测试时先明说要验证的**世界规则行为**（例如 754 人多日运行不渴死、双分录账本钱物守恒、`saveDigest` 重放逐字节一致），再让 AI 围绕真实 E2E 入口 `tests/e2e/vertical-slice-smoke.test.mjs` 找边界条件，而不是对着内部实现凑单测。
3. **用图像工作流辅助 Web 前端与真实游玩体验验收**：项目已有极简 Web 前端 `client/`（473 行）和本地宿主 `tools/host/serve.mjs`。后续补实玩界面或排查前端布局/渲染问题时，可直接贴真实游玩截图，用 `Work with images` 快速定位 UI 与交互阻塞，贴合亮圳“以真实游玩验收为准”的要求。
4. **用非代码目录工作流配合现有文档瘦身**：`CLAUDE.md` 与 `docs/统一底层设计/`、`docs/审查/现行有效裁定.json` 本身就是纯 Markdown/JSON 知识库，Claude 每次工具调用都实时重读磁盘，不会与外部编辑器冲突，适合在清理/合并重复规矩文档时直接协作。

#### 可复用
1. **原生 `Read` deny 规则堵住 `SillyTavern/data/*/secrets.json` 的 `@` 旁路风险**：本项目安全红线明确“严禁读取、输出、提交 `SillyTavern/data/*/secrets.json`”。本文指出 `@` 文件引用会绕过 `PreToolUse` hook，但会遵守 `Read` deny 规则。这属于**修复既有安全配置漏洞而非新增治理审查层**——只需在用户/本机 Claude 设置里确认对 `SillyTavern/data/*/secrets.json` 有原生 `Read` deny 规则（并可按需配 `CLAUDE_CODE_DISABLE_FILE_MENTIONS=1`），零代码、零新增脚本。
2. **Plan Mode（`Shift+Tab` / `--permission-mode plan`）作为“改前先对齐”的轻量替代**：在修改核心规则层（如 `server-plugin/rules/body/`、`economy/`、`sim/sim-tiers.mjs` 或接通 `world/actions/core.json` 新原语动作）前，直接用原生 Plan Mode 让写码会话先出只读方案、核对是否违反“不准硬编码”红线以及是否接通 `server-plugin/index.mjs` 真实入口，再落盘修改，避免写出一堆 0 消费者的孤岛桩和 `E-ACT-WRITER-NOT-READY`。
3. **Git Worktree 隔离并发 + `--from-pr` 会话回溯**：本项目已在使用多 worktree 并行（含 Orca 管理），可直接复用 `claude --from-pr <PR号>` 与 `/resume` 机制在 PR 返修时零成本找回原上下文，减少重新灌上下文的 token 浪费。
4. **管道模式 `claude -p` 用于轻量一次性诊断**：例如排查近 20 次提交里 67% 未碰游戏代码的问题、或总结 `git log` / 单次 E2E 失败日志，无需写任何新工具脚本。

#### 不适用/需警惕及理由
1. **严禁把 `Run Claude on a schedule`（Cloud Routines / Desktop Scheduled Tasks / GitHub Actions 定时 AI 巡检 / `/loop`）拿来叠新门禁或新审查层**：本项目当前最大病灶之一就是治理官僚化（游戏本体 1.4 万行 vs 治理验收工具曾达 6.2 万行，且 `SLIM-1B` 正在瘦身清理），叠加亮圳 2026-11-29 硬规矩**“只许删和修，不新增门禁或审查层”**与“不干预 `SLIM-1B`”，绝不能看到定时自动化就给仓库再加定时 AI 审查流或 CI 门禁。若未来要把某项现有手工/云端例行工作**替换**为更轻的调度（且涉及放宽/改动现行流程），须**「产品拍板」**（报亮圳同意）。
2. **警惕 `Refactor code` 脱离真实入口的“纯内部美化”陷阱**：本章重构案例以单个 `utils.js` 现代化为例，但本项目痛点是“横向 64 个模块齐全却只有 2 个真实玩家动作、754 人跑 6 天全渴死”。绝不能拿着重构食谱去对 0 生产调用的孤岛模块做精致重写，所有修改必须围绕接通真实可玩切片和修真 bug（且落在规则层/原语层，不硬编码特例）。
3. **注意 `CLAUDE_CODE_DISABLE_FILE_MENTIONS=1` 的作用域限制**：原文明确该环境变量在 project/local settings 中会被忽略，只认 shell / user / managed settings；不要误把它写进仓库项目配置里以为全局生效。
4. **注意 `@` 引用会自动拉入沿途父目录 `CLAUDE.md`**：如果仓库子目录曾遗留过期规矩文件，被 `@` 引用时会悄悄灌进上下文造成多份规矩打架（项目历史痛点之一），因此更要坚持 `CLAUDE.md` 单一真相源原则，只删不叠。

---

## 第二章（序号 4）：How Claude Code Works（Claude Code 的工作原理）

### 1. 本章具体在讲什么

本章从**系统架构与运行机制**视角拆解 Claude Code 究竟如何工作，帮助用户从“把它当聊天框”升级为“理解并驾驭一个终端 Agentic Harness”。全章共分 **6 个主板块 + 1 个延伸导航（What's next）**，层层递进：

1. **The agentic loop（代理循环）**：揭示核心三阶段闭环（收集上下文 → 采取行动 → 验证结果）、人类随时介入机制，以及 **Agentic Harness = 模型（推理） + 工具（行动） + 上下文管理层** 的架构定义；分述 **Models**（Sonnet vs Opus 选型与切换）与 **Tools**（五大类内置工具、编排工具、6 步修测试实操轨迹，以及 Skills/MCP/Hooks/Subagents 四大扩展层）。
2. **What Claude can access（Claude 的访问边界）**：列出 Claude 在目录启动后可见的 6 类资源（项目文件、终端命令、Git 状态、`CLAUDE.md`/`AGENTS.md`、Auto memory、各类扩展含 Claude in Chrome），点明其与“只看当前文件的行内补全助手”的本质区别。
3. **Environments and interfaces（执行环境与交互界面）**：区分“核心循环不变”与“执行地/界面可变”，对比 Local / Cloud / Remote Control 三种执行环境，并列举 6 种交互界面。
4. **Work with sessions（会话与上下文窗口机制）**：深入底层落盘格式（`~/.claude/projects/` 明文 JSONL + 文件快照）、会话独立性、跨 Git 分支行为、Resume（同 ID 续写）与 Fork（新 ID 分叉）的区别；并详述**上下文窗口**的构成、Claude Code 自动注入的系统提醒/归属行控制、自动压缩机制与防抖动（thrashing）熔断、MCP 工具延迟搜索，以及用 Skills/Subagents 精细控上下文。
5. **Stay safe with checkpoints and permissions（检查点与权限双保险）**：阐明“事后回滚（Checkpoints，含严格局限性）”与“事前门控（4 种 Permission modes + `.claude/settings.json` 白名单）”如何配合保障安全。
6. **Work effectively with Claude Code（高效协作心法）**：总结四条实操心法——直接问 Claude 用法（附 `/init`、`/doctor`）、把协作当多轮对话迭代、用 `Esc` 急停或回车排队纠偏实现“打断与转向”、以及“委派目标而非微操指令（Delegate, don't dictate）”。
7. **What's next（延伸阅读卡片）**：指向 `Extend with features` 与 `Common workflows`。

---

### 2. 核心观点、原则与原话要点（附页码）

1. **代理循环三阶段动态融合，且人是循环的原生一环** `[序号 4 / How Claude Code works > The agentic loop]`
   - 原话要点：*"When you give Claude a task, it works through three phases: **gather context**, **take action**, and **verify results**. These phases blend together."* / *"You're part of this loop too. You can interrupt at any point to steer Claude in a different direction, provide additional context, or ask it to try a different approach."*
   - 示意图要点（`agentic-loop.svg` alt 文本）：用户提示驱动“收集上下文 → 采取行动 → 验证结果”不断循环直至完成，用户可在任意节点打断。
   - 任务自适应：单纯提问可能只需收集上下文；修 Bug 会多轮循环全部三阶段；重构则需要大量验证。
2. **Agentic Harness 的精确定义** `[序号 4 / How Claude Code works > The agentic loop]`
   - 原话要点：*"The agentic loop is powered by two components: models that reason and tools that act. Claude Code is the layer around the model that provides the tools and manages the context the model sees. This surrounding layer is what the term agentic harness refers to."*
   - 点透本质：模型负责推理决策（文档中所谓“Claude chooses/decides”均指模型推理），Claude Code 本身是围绕模型的“工具提供层 + 上下文管理层”（即 harness）。
3. **模型分层权衡：Sonnet 扛日常编码，Opus 扛复杂架构决策** `[序号 4 / How Claude Code works > Models]`
   - 原话要点：*"Sonnet handles most coding tasks well. Opus provides stronger reasoning for complex architectural decisions."* 可按任务复杂度用 `/model` 或 `claude --model <name>` 动态切换。
4. **工具赋予代理性，反馈驱动下一步决策** `[序号 4 / How Claude Code works > Tools]`
   - 原话要点：*"Tools are what make Claude Code agentic. Without tools, Claude can only respond with text. With tools, Claude can act... Each tool use returns information that feeds back into the loop, informing Claude's next decision."*
   - 扩展层叠在核心循环之上：Skills（知识与流程）、MCP（外部服务）、Hooks（自动化）、Subagents（卸载任务）。
5. **全项目可见性是与行内补全助手的根本分水岭** `[序号 4 / How Claude Code works > What Claude can access]`
   - 原话要点：*"Because Claude sees your whole project, it can work across it... This is different from inline code assistants that only see the current file."*
   - 同时确认兼容性：仓库若已有供其他编码代理用的 `AGENTS.md`，Claude 可替代 `CLAUDE.md` 读取；开启 Auto memory 时，启动自动加载 `MEMORY.md` 的**前 200 行或 25KB（以先达到者为准）**。
6. **核心架构与界面/执行地解耦** `[序号 4 / How Claude Code works > Environments and interfaces]`
   - 原话要点：*"The agentic loop, tools, and capabilities are the same everywhere you use Claude Code. What changes is where the code executes and how you interact with it."*
7. **会话相互独立，跨会话记忆只能靠 `CLAUDE.md` 与 Auto memory** `[序号 4 / How Claude Code works > Work with sessions]`
   - 原话要点：*"Sessions are independent. Each new session starts with a fresh context window, without the conversation history from previous sessions."*
   - 底层事实：每条消息、工具调用及结果均以明文 JSONL 落盘在 `~/.claude/projects/`，同时对 Claude 编辑过的文件做快照。
8. **会话绑定目录而非分支；切分支会换文件但保留原对话历史** `[序号 4 / How Claude Code works > Work across branches]`
   - 原话要点：*"Each Claude Code conversation is a session tied to your current directory."* / *"When you switch branches, Claude sees the new branch's files, but your conversation history stays the same."*
   - 推论：因为会话绑目录，用 `git worktree` 给每个分支建独立目录是跑并行会话的天然底座。
9. **Resume 与 Fork 的本质差异** `[序号 4 / How Claude Code works > Resume or fork sessions]`
   - 原话要点（含 `session-continuity.svg` alt 文本）：Resume（`--continue` / `--resume`）在**同一个 session ID** 上续写追加消息；Fork（`--fork-session` / `/branch`）把历史复制到**新的 session ID**，原会话完整不受影响。
10. **自动压缩会丢失早期细则，持久规则必须写进 `CLAUDE.md` 并可用 `Compact Instructions` 控压缩** `[序号 4 / How Claude Code works > The context window / When context fills up]`
    - 原话要点：*"Claude compacts automatically, but instructions from early in the conversation can get lost. Put persistent rules in CLAUDE.md, and run `/context` to see what's using space."*
    - 原话要点：*"To control what's preserved during compaction, add a 'Compact Instructions' section to CLAUDE.md or run `/compact` with a focus (like `/compact focus on the API changes`)."*
11. **压缩抖动（Thrashing）熔断机制** `[序号 4 / How Claude Code works > When context fills up]`
    - 原话要点：*"If a single file or tool output is so large that context refills immediately after each summary, Claude Code stops auto-compacting after a few attempts and shows an error instead of looping."* 防止超大单文件/巨量日志把自动压缩打入死循环。
12. **系统会悄悄注入“系统提醒（System reminders）”，可显式开关** `[序号 4 / How Claude Code works > Context Claude Code adds on its own]`
    - 原话要点：*"If Claude follows a rule you didn't write, such as adding a `Co-Authored-By` trailer to a commit, the rule may have come from a system reminder."*
    - Claude Code 自动追加 4 类上下文：① `CLAUDE.md` 文件；② output style 指令；③ “Claude 之前改过的文件在磁盘上又被改动了”的提示；④ commit/PR 归属行。可通过 `attribution` 与 `includeGitInstructions: false`（及 Agent SDK 对应开关）定制或关闭。
13. **按需加载是控制上下文成本的核心手段（MCP 延迟搜索 + Skills 按需 + Subagents 隔离）** `[序号 4 / How Claude Code works > When context fills up / Manage context with skills and subagents]`
    - MCP：工具定义默认延迟加载，经 `tool search` 按需载入，平常只占工具名与 server 说明的少量空间。
    - Skills：启动只见描述，调用才载全文；纯手动触发的 skill 可设 `disable-model-invocation: true`（他人写的 skill 可用配置项 `skillOverrides`），连描述都不占上下文。
    - Subagents：默认在全新上下文窗口运行（若为 `fork` 则复制当前对话副本），无论哪种，子代理的所有工具调用都不污染主上下文，结束只回摘要。
14. **Checkpoints 只管本地普通文件，管不了符号链接/硬链接，更管不了外部副作用** `[序号 4 / How Claude Code works > Undo changes with checkpoints]`
    - 原话要点：*"Checkpoints are separate from git and remain available when you resume a conversation. They only cover file changes, and a restore skips symlinked and hard-linked files. Actions that affect remote systems (databases, APIs, deployments) can't be checkpointed. You control those with your permission mode and permission rules."*
    - 架构原则：本地可逆文件修改靠 Checkpoint 兜底，不可逆外部动作（数据库、API、部署）必须靠 Permission modes/rules 事前拦住。
15. **权限模式演进：Auto 分类器模式已成新版默认起点** `[序号 4 / How Claude Code works > Control what Claude can do]`
    - 原话要点：*"Auto: a classifier reviews most actions in the background and blocks the risky ones instead of asking you. With Claude Code v2.1.283 or later, it's the built-in starting permission mode for interactive terminal and VS Code sessions. On earlier versions, it's the built-in starting permission mode only on Pro, Max, Ultra, and Team plans."*
16. **对话式迭代与“随时打断转向”优于推倒重来** `[序号 4 / How Claude Code works > It's a conversation / Interrupt and steer]`
    - 原话要点：*"When the first attempt isn't right, you don't start over. You iterate."* 支持两种转向：`Esc` 立即终止当前工具调用，或不中止直接输入纠偏按 `Enter` 排队，当前工具调用一结束就在同一轮内吸收调整。
17. **委派目标，不要微操步骤** `[序号 4 / How Claude Code works > Delegate, don't dictate]`
    - 原话要点：*"Think of delegating to a capable colleague. Give context and direction, then trust Claude to figure out the details... You don't need to specify which files to read or what commands to run. Claude figures that out."*

---

### 3. 书里给的具体做法、步骤与案例

1. **五大类内置工具能力矩阵**
   | 工具类别 | Claude 能做什么 |
   | :--- | :--- |
   | **File operations（文件操作）** | 读文件、改代码、建新文件、重命名与重组 |
   | **Search（搜索）** | 按模式找文件、正则搜内容、探索代码库 |
   | **Execution（执行）** | 跑 shell 命令、启服务、跑测试、用 git |
   | **Web（网络）** | 搜网页、抓文档、查报错信息 |
   | **Code intelligence（代码智能）** | 编辑后实时看类型错误/警告、跳定义、找引用（需装代码智能插件） |
   - 另含编排类工具：派生子代理、向用户提问等。
2. **代理循环实操轨迹案例（“修失败测试”6 步闭环）**
   - 用户输入 `"fix the failing tests"` → ① 跑测试套件看哪挂了 → ② 读错误输出 → ③ 搜索相关源码文件 → ④ 读文件理解逻辑 → ⑤ 编辑文件修复 → ⑥ 重跑测试验证。每步工具输出都反馈进循环决定下一步。
3. **三种执行环境与六种交互界面对比**
   | 执行环境 | 代码运行地 | 典型用途 |
   | :--- | :--- | :--- |
   | **Local** | 用户本机 | 默认项；完整访问本地文件、工具与环境 |
   | **Cloud** | Anthropic 托管 VM 或组织自托管环境 | 卸载任务、操作本地未检出的仓库 |
   | **Remote Control** | 用户本机，但由浏览器远程控制 | 享受 Web UI 同时让代码执行与文件留在本地 |
   - 六种交互界面：Terminal、Desktop App、IDE 扩展（VS Code）、`claude.ai/code`、Remote Control、CI/CD 流水线（GitHub Actions）。
4. **会话与上下文控制具体命令/配置**
   - 切模型：会话中 `/model`，启动时 `claude --model <name>`。
   - 查上下文占用：`/context`。
   - 控压缩：在 `CLAUDE.md` 中新增 `Compact Instructions` 章节，或手动 `/compact focus on the API changes`。
   - 续接与分叉：`claude --continue` / `claude --resume`（同 ID）；`--fork-session` / `/branch`（新 ID，保留原分支历史）。
   - 关闭/定制内置系统注入：配 `attribution` 改或去掉 `Co-Authored-By` 等归属行；配 `includeGitInstructions: false` 去掉内置 git/PR 指令。
   - 隐藏手动 skill 描述：在 skill 配置设 `disable-model-invocation: true`，或对第三方 skill 在 settings 中设 `skillOverrides`。
5. **检查点回滚与四种权限模式切换**
   - 回滚：连续按两次 `Esc` 倒带至先前文件快照，或口头让 Claude 撤销。
   - 切换权限模式：按 `Shift+Tab` 在四种模式间循环：
     1. **Auto**：后台分类器自动审大部分动作并拦截高危操作（v2.1.283+ 终端/VS Code 默认起点）。
     2. **Manual**：文件编辑与 shell 命令前均询问。
     3. **Accept edits**：文件编辑与常见文件系统命令（如 `mkdir`、`mv`）免问放行，其余命令仍询问。
     4. **Plan**：只探索并提出计划，不修改源码文件。
   - 信任命令白名单：在 `.claude/settings.json` 中放行 `npm test`、`git status` 等受信任命令，支持从组织级策略到个人偏好的层级作用域。
6. **高效协作实操示例**
   - 自助诊断命令：`/init` 生成项目初始 `CLAUDE.md`；`/doctor` 诊断并修复安装与配置问题。
   - 多轮对话纠偏正例：`"Fix the login bug"` →（Claude 先试了一次）→ `"That's not quite right. The issue is in the session handling."` →（Claude 调整方向，不必重开）。
   - 两种中途转向操作：按 `Esc` 立刻砍掉正在跑的工具调用；或直接打字按 `Enter` 让纠偏消息排队，等当前工具调用返回后在同轮内即时纠偏。
   - “委派而非微操”正例：`"The checkout flow is broken for users with expired cards. The relevant code is in src/payments/. Can you investigate and fix it?"`（给症状、范围与目标，不替它手写“先读哪个文件再跑哪条命令”）。

---

### 4. 与本项目（《无限原野》infinite-world）的关系

#### 可借鉴
1. **在 `CLAUDE.md` 中善用原生 `Compact Instructions`，直接减轻“压缩失忆与被迫频繁换班”的痛点**：本项目 `CLAUDE.md` 规定“自动压缩两次以上就得换新主会话接班”，且每次启动/压缩后要求重读 3 份文件。按照本章原理，自动压缩会丢掉对话早期细则，但 `CLAUDE.md` 支持写一个精炼的 `Compact Instructions` 小节（在不违背 `CLAUDE.md <= 80 行` 约束下，直接替换或整合现有压缩条款，不新增文件），明确压缩时必保字段（当前在途卡号、phase、blocker、未落盘边界、不准硬编码红线与真实可玩入口目标），能显著提升单会话存活质量。
2. **用“先查 `/context` + 防大日志 Thrashing”优化长测与验收排错**：本项目单测 700+ 文件、曾经云上全量耗时 50–90 分钟、`tools/accept/` 曾达 5.9 万行。一旦单条测试/扫描输出刷屏塞满上下文，就会触发本章点出的 **Auto-compaction thrashing error**。借鉴此机制：本机调试始终只跑小范围精准单测或单个 E2E 切片（`tests/e2e/vertical-slice-smoke.test.mjs`），限制工具输出噪音，并常用 `/context` 查谁吃掉了 token（比如无用大文件或未延迟加载的说明）。
3. **用“Delegate, don't dictate（委派结果而非微操步骤）”反思过度琐碎的派卡与主会话脱手问题**：本章强调把代理当能干的同事——给清上下文、症状、目标与约束，让它自行查代码与验证，而不是一步步发号施令。对照本项目痛点：“35 卷先期大设计 + 极厚的派活卡规矩 + 主会话一刀切禁碰代码导致脱离实现手感”，派活应聚焦“可玩切片的端到端行为结果”（例如：打通某个玩家真实动作从 `world/actions/core.json` → `server-plugin/index.mjs` → `rules/` → `saveDigest` 闭环，或修掉 754 人第 6 天全城渴死的 `material` + `sim-tiers.mjs` 规则层缺陷），而非替写码模型逐行设计浅模块。注：若要调整 `CLAUDE.md` 中“主会话只调度不写码”或三方模型分离的现行硬条款，因涉及放宽/修改硬规则，须标明**「产品拍板」**（按 `CLAUDE.md §5` 报亮圳同意）。
4. **善用 Fork（`/branch` / `--fork-session`）做高风险架构方案试探**：面对如“把 `sim-tiers.mjs` 接入主循环提速 754 人模拟”这类可能走岔路的技术探索，可在收集完上下文后 Fork 一个新会话试跑方案，不对主会话历史造成污染。

#### 可复用
1. **模型分层策略与本项目现行配档高度吻合，可直接用原生 `/model` 与子代理配合降本增效**：原文“Sonnet 扛日常编码、Opus 扛复杂架构推理”与本项目 `CLAUDE.md §3` 的“常态档 Sonnet 写、Opus 审”完全一致；同时可把大规模只读调研交给独立上下文的子代理，避免把 5.4 万行设计稿和 64 个规则模块全灌进主会话。
2. **`AGENTS.md` 与 `CLAUDE.md` 原生互认机制**：本章确认 Claude Code 原生支持 `AGENTS.md` 与 `CLAUDE.md` 协同。本项目当前 `CLAUDE.md` 第一行已 `@AGENTS.md`，可直接维持这一精简单一入口，避免再多造第三份规矩文件。
3. **Checkpoint（双击 `Esc`）与“打断/排队纠偏（`Esc` / `Enter`）”用于日常开发即时止损**：发现写码会话开始往硬编码特例分支、改测试降门槛或新建孤岛桩的方向偏航时，不必等它跑完一整轮再返工，直接回车排队纠偏或 `Esc` 急停，在同轮内把方向拉回规则层/原语层。
4. **`attribution` / `includeGitInstructions` 配置与 `.claude/settings.json` 白名单**：如团队不需要 Claude 自动附加 `Co-Authored-By` 等系统归属行，可直接用原生 `attribution` 配置关闭；在 `.claude/settings.json` 中只白名单放行本机秒级只读/测试命令（如 `git status`、单文件 `node --test`），减少无谓人工确认。

#### 不适用/需警惕及理由
1. **切勿误把 Checkpoints 当成云端测试机/远端操作的保险丝**：原文明确警告 Checkpoints **只管本地普通文件改动**，跳过符号链接/硬链接，更无法回滚远程系统（API、云机、部署）。本项目涉及腾讯云 `dnd-runner`（`tools/cloud/` 自动开关机）、GitHub PR/分支操作与收费 API 调用，这些都属于不可 Checkpoint 的外部副作用，必须继续严格遵守 `CLAUDE.md §5` 的安全与审批边界。
2. **切勿忽视“切 Git 分支不清空会话历史”的架构漂移隐患**：原文指出在同一个目录下切分支后，Claude 看到新分支文件但**对话历史仍是旧分支的**。在本项目多卡并发与频繁切分支开发下，这极易导致 AI 拿旧分支的缓存记忆去改新分支代码，引发架构漂移和错改。必须坚持“一卡一独立 Worktree（独立目录）”，绝不在同一目录里边聊边切分支。
3. **警惕 `Auto memory`（`MEMORY.md` 自动加载前 200 行/25KB）演变成新的“影子规矩层”**：本项目曾因“多份规矩互抄打架”吃过大亏，且亮圳已明确“只许删和修，不新增门禁或审查层”。Auto memory 是按个人机器自动累积的偏好笔记，绝不能让它在不知不觉中沉淀成与 `CLAUDE.md`、`docs/产品原则.md`、`docs/审查/现行有效裁定.json` 冲突的隐形规则源；团队共同规则必须只落在单一真相源里，发现漂移即删。
4. **切勿借“Code Intelligence / Hooks / MCP / 权限分类器”名义再往仓库里堆新审查层**：本章介绍的 Hooks 与扩展能力是通用底座，但对《无限原野》当下而言，当务之急是瘦身（且**不干预正在跑的 `SLIM-1B`**）与补齐真实可玩切片（把 `world/actions/core.json` 动作、食饮 `material`、`sim-tiers.mjs` 等真规则接通跑顺），严禁借机再新增任何静态扫描、前置门禁或自动化审卡脚本。若未来计划引入需要改动仓库治理流程或权限策略的原生特性（例如调整 `Auto` 权限模式或放宽现行 CI/审卡门槛），均需标明**「产品拍板」**后再动。

---

