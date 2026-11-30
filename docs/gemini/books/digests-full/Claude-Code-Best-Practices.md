# 《Claude Code Best Practices & Architecture Docs》全书压缩要点（digest-full）

> **版本与完整性**：Anthropic 2026 官方在线核心文档 4 篇完整抓取（`best-practices.md`、`memory.md`、`common-workflows.md`、`how-claude-code-works.md`，约 14.6 万字符；`anthropic.com/engineering/claude-code-best-practices` 已 301 重定向至 `code.claude.com/docs/en/best-practices`）。笔记共 3 个单元（u00–u02），完整无删节。注：4 份文档均为官方网页 Markdown，**无印刷页码**（本稿按文档与小节名精确标引，绝不编造页码）；2026 版原文提及的模型代号为 Claude Opus 5.5、Sonnet 5.5、Haiku 5.5 与 Claude Fable 5.2（仅在 `memory.md` 按需截断对比条保留了对早期 Opus 4.6 / Sonnet 4.6 的版本注记）。
> **来源**：`docs/gemini/books/Claude-Code-Best-Practices.md` 全文（L1–L1220，全本直读，未分块）。

## 核心原则

1. **三句话总纲与零配置起步**（`best-practices` §Overview）：Claude Code 默认开箱即用（`auto` 权限模式、自动委派子代理、自动压缩）。只有存在**单靠读代码看不出**的信息、校验或预算时才需配置：告诉它看不到的信息、给它一个能自检的校验、强制执行不能有例外的规则。
2. **指令控制面的二分法：非确定性 vs. 确定性**（`best-practices` §Deterministic and non-deterministic instructions）：
   - **非确定性**：prompt、`CLAUDE.md`、Claude 自触发的 skill、Auto memory——模型会读，但**没有任何严格遵守的保证**；`CLAUDE.md` 在底层只是紧跟系统提示词之后的 `user message`（`memory` §Troubleshoot memory issues）。
   - **确定性**：`command`/`http`/`mcp_tool` Hooks、`deny` 规则、managed settings、`Stop` hook、CI 与分支保护——由宿主（Agentic Harness）每次必执行，不以模型意志为转移。
   - **黄金取舍**：绝大多数时候让 Claude 面对真实代码自行权衡；只把**零例外**的硬规则放进确定性层。反复加粗仍漏掉的规矩说明它属于 Hook/deny；只是偏好的 Hook 则应直接删掉（§Deterministic and non-deterministic instructions TIP）。
3. **40 条强制规则警戒线**（`best-practices` §Choose who a rule applies to）：每条 Hook 和 `deny` 规则都会偶发误伤且需要人维护；一旦膨胀到 40 条，绝大多数其实都是可以交给模型自行权衡的偏好。
4. **“两问过滤”与 `CLAUDE.md` 注意力税**（`best-practices` §Tell Claude what it can't see & §Keep CLAUDE.md short；`memory` §CLAUDE.md files）：写任何文档前先问“读代码能找到吗？它真的会去看吗？”双“是”就删。`CLAUDE.md` 每次会话加载，每一行都在向所有无关任务征注意力税，目标控制在 **200 行以内**；`IMPORTANT`/全大写强调救不了过长或矛盾的文件。
5. **自闭环校验优先于口头汇报**（`best-practices` §Give Claude a check to run）：没有可运行 `pass/fail` 校验时，人类就被降级成了人工测试套件。给它可运行的测试/构建/脚本，并**索要真实命令与输出证据**；最后跑端到端运行检查（`/verify`）抓单测与 `tsc` 漏网的真问题；审阅规范必须加 **`skip style`**，否则永远挑刺的审阅者会逼出多余抽象与无意义测试。
6. **两纠不改即 `/clear` 铁律**（`best-practices` §Steer the session）：盯紧前 1 分钟，偏航即按 `Esc`；同一问题连续纠偏两次仍错，立刻 `/clear` 重写提示词，绝不做第三次（第三次只会让“被两次失败污染的上下文”越滚越大）。
7. **人类不可移交的三项职责**（`best-practices` §Let Claude run without you）：启动任务、定义这一次的“完成”、最后审批合并。
8. **Agentic Harness 与“委派而非微操”**（`how-claude-code-works` §The agentic loop & §Work effectively with Claude Code）：Claude Code 本身是围绕推理模型的“工具层 + 上下文管理层”，驱动“收集上下文 → 采取行动 → 验证结果”闭环（人类随时可 `Esc` 或排队消息打断）。会看全仓库，会话**绑定目录而非 Git 分支**；给出上下文和目标即可，别手把手微操每一步读哪个文件。
9. **反教条元原则**（`best-practices` §What you can stop doing）：一旦任何指南或规矩开始像“形式主义瞎忙活（busywork）”，就是它该被淘汰的信号。

## 具体做法

**一、精简 `CLAUDE.md`、`AGENTS.md` 与记忆体系（`best-practices` §Tell Claude what it can't see；`memory` 全篇）**
- **`CLAUDE.md` 只留 4 类不可推导信息**（建议 <200 行）：验证命令（全篇公认最值钱的一行）、误导性代码/旧目录陷阱、仓库外团队决策、已被纠正两次的坑；用 `/init`、`CLAUDE_CODE_NEW_INIT=1` 起草后主要靠删行；用 `/doctor`（只留 pitfalls、rationale、non-default conventions，砍掉目录布局、依赖清单、架构总览）和 `/doctor prompt-audit`（v2.1.283+，查死链、旧模型指令与矛盾条款）；用 `/context all` 查实际加载项。
- **HTML 块注释 zero-token 技巧**（`memory` §How CLAUDE.md files load）：在 `CLAUDE.md` 中写块级 `<!-- 维护者注释 -->`，在注入 Claude 上下文前会被自动剥离（代码块内除外），维护者可见但零 Token 税。
- **`@path` 导入与 `.claude/rules/` 机制**（`memory` §CLAUDE.md files）：`@path` 相对包含它的文件解析，递归上限 **4 跳**，空格用 `\` 转义、勿加引号，跳过代码块；**关键真相**：`@import` 只改善组织，**不节省任何上下文**（会随主文件一起加载）；超 **4 MiB** 则整份 `CLAUDE.md` 被跳过不加载。真正省上下文用 `.claude/rules/*.md` + YAML frontmatter `paths:`（支持 glob 与 `{ts,tsx}` 展开，共享 1,000 条/4 MiB 展开预算）或按需子目录 `CLAUDE.md`；但自 v2.1.309 起，按需加载文件超字符上限（200K 窗口 40K 字符，1M 窗口 150K/200K 字符）会截断后半段。
- **跨代理单源 `AGENTS.md`（Windows 安全做法）**（`memory` §AGENTS.md）：Claude Code v2.1.277+ 原生支持 `AGENTS.md`（默认仅在无 `CLAUDE.md` / `.claude/CLAUDE.md` / `CLAUDE.local.md` 时加载；可用 `cc-plugin-agents-md@builtin` 配 `claude-md-and-agents-md` 双读且自动去重，但该配置仅在 `~/.claude/settings.json` 等处生效，项目级 settings 无效）。**Windows 下严禁软链 `ln -s`**（需管理员权限且 Git 未开 `core.symlinks` 时签出为单行文本），跨工具共享单源的推荐模式是：`AGENTS.md` 放通用规范，`CLAUDE.md` 首行单向 `@AGENTS.md` 再附 Claude 专属说明；不要双向互指，也不要依赖 `CLAUDE.local.md` 破坏自动回退。
- **Auto memory 边界**（`memory` §Auto memory）：存 `user`/`feedback`/`project`/`reference` 四类元知识，**自动跳过可从代码库推导的事实和 `CLAUDE.md` 已有内容**；仅存本地 `~/.claude/projects/<project>/memory/`，**同一 Git 仓库的所有 worktrees 共享**，启动只载 `MEMORY.md` 前 200 行或 25KB（超限写后报错逼其精简）；子代理不继承主会话 Auto memory（`fork` 除外）。自动化/隔离场景可用 `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` 或 `/memory` 管理。
- **压缩与系统提醒**（`how-claude-code-works` §Work with sessions）：`/compact` 后根目录 `CLAUDE.md` 会从磁盘重读注入，子目录/路径规则先卸载后按需重载，对话口头指令会丢；可在 `CLAUDE.md` 设 `Compact Instructions` 章节或 `/compact focus on ...`。内置 Git 指令冲突时用 `includeGitInstructions: false` 和 `attribution` 控制。

**二、提示、Spec、验收与会话操控（`best-practices` §3, §4, §7；`common-workflows`）**
- **具体提示与 Spec 访谈**：给足症状、目录、复现命令、参照范式，或用 `@path`（上限 25K tokens / 256KB）、直接粘截图、`cat log | claude -p`；用 `be ambitious` 扩大范围预期（补齐空态、错态、端到端接线而非只画骨架）。需求不清时先让 Claude 用选择题访谈写出 `SPEC.md`，再**开全新会话**照 Spec 施工，最后用无历史上下文的子代理对照 `SPEC.md` 审查（`check every requirement... report gaps that affect correctness and skip style`）。
- **四级校验阶梯与常用操作**：① 提示要求跑特定测试；② `/goal` 监督（独立模型查会话是否真达标，防中途汇报收工）；③ `Stop` hook（退出码 `2` + `1>&2` 重定向至 stderr，连续 8 次无工具调用强行退出防死循环）；④ `/code-review` 干净子代理审 diff（或人肉双会话互审）。平时用 `/btw` 旁路提问不脏上下文；`/rewind`（双击 `Esc`）回滚文件或会话，但**仅覆盖主会话 Claude 文件工具改过的普通文件，不覆盖 Bash 命令改动、软/硬链或远端副作用**。

**三、模型、成本、权限与无人值守（`best-practices` §5, §6, §8；`how-claude-code-works`）**
- **Effort 与模型**：日常默认 `medium`（Sonnet 扛常规编码，Opus 扛复杂架构，Haiku 跑只读简单子代理如 `.claude/agents/reviewer.md` 配 `tools: Read, Grep, Glob`）。仅在别人代码深查 bug、flaky test 或全仓 schema 迁移时开 `high`/`xhigh`；普通任务开 `max` 易过度思考浪费额度；单轮深思在提示写 `ultrathink`。
- **Prompt Cache 与 1M 窗口陷阱**（`best-practices` §Keep cost and context down）：同一会话串 4 个无关任务时，每轮都在重发前 3 个历史；订阅制缓存寿命 **1 小时**（超 200K 空闲会在过期前自动压缩），而 **API Key、云厂商与子代理默认缓存只有 5 分钟**——一旦超时全价重算！切任务就 `/clear`（可命名 `/clear oauth-migration`），常看 `/usage` 抓占比 >10% 的 cache miss / 长历史。不用的 MCP 用 `/mcp` 关掉（工具名与 server 说明仍占初始上下文，定义经延迟搜索按需加载）。
- **Hooks 与安全边界**：强制拦截只能用 `command`/`http`/`mcp_tool` hook（`prompt`/`agent` hook 仍是非确定性）加 `onFailure: "block"`。**关键安全漏洞**：`@path` 引用直接内联文件不走 `Read` 工具，**会绕过 `PreToolUse` Hook**（`common-workflows` §Reference files），必须配 `permissions.deny`（如 `Read(./secrets/**)`）或 `CLAUDE_CODE_DISABLE_FILE_MENTIONS=1`（仅在 shell/user/managed settings 生效，防恶意仓库覆写）。配置 `autoMode` 只能放 `~/.claude/settings.json` 且列表必须保留 `"$defaults"`。`/sandbox` 仅支持 macOS/Linux/WSL2（不支持原生 Windows）。
- **无头、Worktree 与并行**（`best-practices` §8；`common-workflows`）：脚本用 `claude --bare -p ... --allowedTools ... --permission-mode dontAsk --max-turns 20 --output-format json`（注意 `--bare` 会跳过一切 hooks/skills/MCP/`CLAUDE.md` 且不走订阅登录；`-p --permission-mode auto` 连续拦截不暂停）；批量任务先拿 3 个文件试跑。Worktree 并行用 `claude -w`（`.worktreeinclude` 只列 `.env` 等极小文件，大目录如 `node_modules` 用 `worktree.symlinkDirectories`；无头 worktree 不会自动清理）；用 `/batch` 拆 5–30 单元重构；PR 回溯用 `claude --from-pr <号>`；分叉探路用 `--fork-session` / `/branch`（Resume 续写同 ID，Fork 复制新 ID）。

## 反模式

以下是官方文档明确淘汰的 **7 条过时旧做法**（`best-practices` §What you can stop doing）及其他高频坑：
1. **“上下文窗口是头号瓶颈，必须激进管理”** → 1M 窗口下极少用光，跨任务 `/clear` 是为了聚焦与省钱而非怕爆窗。
2. **“在 `CLAUDE.md` 加 `IMPORTANT` / 全大写咆哮强调”** → 现代模型吃软指引，堆强调词只会导致过度套用规则；真无例外改 Hook/deny，被淹没就删短文件。
3. **“用子代理保护主会话上下文”** → 子代理不比主会话聪明，且要重新收集上下文、耗时耗额度，还受 5 分钟缓存限制；只用于真正并行、隔离长日志输出或干净独立审阅。
4. **“把同一任务扔给子代理以求更好答案”** → 换汤不换药；真正有效的是“没看过编写推理过程的干净审阅者”。
5. **“提示词写 `think hard` / `be thorough` 提智商”** → 不能突破 Effort 档位上限，单轮提档只认 `ultrathink`。
6. **“反复叮嘱别偷懒、循环到做完”** → 容易诱发过度干活（over-work）；应改为给可运行检查（`continue` 或 `/goal`）。
7. **“在 `CLAUDE.md` 详述项目架构和目录结构”** → 模型自己会读仓库，**只写仓库里没有的东西**。
8. **其他官方反模式**：
   - 把 `CLAUDE.md` 当硬安全锁、在 Hook 堆满 40+ 条偏好规则；
   - 两纠失败后继续做第 3 次纠偏（滚雪球上下文污染）；
   - 审阅提示词漏掉 `skip style`（制造多余抽象层与无意义测试）；
   - 以“All tests pass”口头汇报替代原始命令输出与 `/verify` 实跑；
   - `@` 互指循环或用自然语言“请去读 `AGENTS.md`”；Windows 下建符号链接；把 `node_modules` 放进 `.worktreeinclude`；
   - 依赖 `/rewind` 恢复 Bash 改过的文件或远端操作；在同一目录下切换 Git 分支继续用旧会话历史改新分支代码。

## 出处

4 份官方在线文档均**无印刷页码**（笔记已明确声明绝不编造页码），按笔记单元与小节精准溯源如下：
- **u00 — `best-practices.md`（L14–L561）**：Overview；Deterministic and non-deterministic instructions（含五维控制表与双向纠偏法则）；Tell Claude what it can't see（两问过滤、`be ambitious`、SPEC 访谈、`CLAUDE.md` 200 行与 `/doctor prompt-audit`、`.claude/rules/`、skills、CLI/MCP）；Give Claude a check to run（5 类检查、4 级严格度、`/verify`、`skip style`、`Stop` hook 退出码 2 与 8 次上限）；Enforce the rules that can't have exceptions（Hooks、权限只匹配工具不匹配意图、40 条警戒线）；Change a default（Auto 3/20 次拦截回退、`~/.claude/settings.json` 与 `$defaults`、Effort 与 `ultrathink`、子代理成本、1h vs 5m 缓存、`/usage`/`/clear`/`/compact`）；Steer the session（两纠 `/clear`、`/rewind` 局限、`/btw`）；Let Claude run without you（5 问清单、`--bare`、3 文件试点、`.worktreeinclude`、`/batch`）；What you can stop doing（7 条淘汰表与 busywork 元原则）；Related resources。
- **u01 — `memory.md`（L564–L961）**：Ch.1 CLAUDE.md vs auto memory 5 维对照与非强制本质；Ch.2 CLAUDE.md 四级加载、200 行上限、`@path`（4 跳/不省上下文/4 MiB 整份跳过）、块级 HTML 注释剥离、`.claude/rules/` `paths:` 与 1,000 条/4 MiB 预算、`claudeMdExcludes`；Ch.3 `AGENTS.md` 原生支持（v2.1.277+、`CLAUDE.local.md` 压制、4 模式、Windows 禁软链、`@AGENTS.md` 单源模板）；Ch.4 Auto memory（4 类元知识、worktree 共享、200 行/25KB 上限、`CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`）；Ch.5 排障（`CLAUDE.md` 是 user message、内置 Git 冲突开关 `/doctor` 裁剪法则、v2.1.309+ 按需文件截断上限、`/compact` 存活分级）。
- **u02 Ch.1 — `common-workflows.md`（L964–L1086）**：10 类提示词食谱、`@` 引用限制（25K tokens/256KB）与**绕过 `PreToolUse` Hook** 安全警告、`CLAUDE_CODE_DISABLE_FILE_MENTIONS=1`、4 类定时任务、Worktree / Plan Mode / Subagent / `claude -p` / `--from-pr`。
- **u02 Ch.2 — `how-claude-code-works.md`（L1089–L1220）**：Agentic loop 三阶段与 Agentic Harness、Sonnet vs Opus、5 类内置工具、Local/Cloud/Remote Control、会话按目录绑定、Resume vs Fork、Thrashing 熔断、System reminders、`Checkpoints` 局限与 4 种权限模式、Delegate don't dictate。

## 与本项目可能相关的要点

1. **“40 条警戒线”与淘汰 busywork 直击治理过载**：`tools/accept/` 曾达 5.9 万行、`现行有效裁定.json` 有 126 条、67% 提交未碰游戏，对照官方文档“攒到 40 条强制规则就说明大多数是偏好，应删掉让模型自己判断”，直接支持“只许删和修，不新增门禁或审查层”及 `SLIM-1B` 瘦身。
2. **修正仓库已存在的 `CLAUDE.md` ↔ `AGENTS.md` 循环导入与互抄**：实查 `CLAUDE.md` L1 `@AGENTS.md` 与 `AGENTS.md` L1 `@CLAUDE.md` 互指且重复红线，`派活卡头规矩.md` 应 ≤50 行实为 126 行且含过时引用。可按“单源 `AGENTS.md` + `CLAUDE.md` 单向 `@AGENTS.md` + 块级 `<!-- ... -->` 剥离历史消息号噪音 + `/doctor` 只留踩坑/理由/验证命令”瘦身。根目录 `CLAUDE.md` 在 `/compact` 后会自动重读注入，不必在规矩里要求“压缩后再 Read 一遍 `CLAUDE.md`”。
3. **验证与审卡纠偏（不加新层）**：用 `/verify`（跑真实 `index.mjs`、`serve.mjs` + `client/`、`vertical-slice-smoke.test.mjs`、多日存活/耗时与 `saveDigest` 输出证据）抓单测抓不到的真问题（如 754 人 10.5s/天、第 6 天渴死）；现有审卡提示加入 `skip style` 防止挑刺逼出更多浅模块与无用单测。
4. **防范多 Worktree 共享 Auto memory 与 API 5 分钟缓存损耗**：同仓库所有 worktree 共享一份本机 `memory/`，写码/出题/审卡混跑可能污染三方隔离；对自动化 `dispatch.mjs` 子会话宜考虑 `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`。同时 API 与子代理缓存仅 5 分钟，等待超 5 分钟即全价重算；同一 worktree 绝不切分支复用旧历史；两轮修不好即重开干净会话。
5. **`@` 绕过 Hook 与 Windows 限制**：Windows 原生不支持 `/sandbox` 与软链；`@` 引用会绕过 `PreToolUse` Hook 但受原生 `Read` deny 约束，保护 `SillyTavern/data/*/secrets.json` 应依赖原生 `Read` deny 与物理隔离。
6. **需「产品拍板」**：`CLAUDE.md` 中“主会话一刀切只调度不写码”的现行条款是否放宽、以及“两纠清空/换班频次”与团队工作流调整，须报亮圳拍板。
