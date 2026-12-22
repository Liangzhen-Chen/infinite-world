# 新骨架排期（阶段 0 → 阶段 1）

旧骨架排期见 git 标签 pre-rewrite-1124 的 docs/PLAN.md。

## 家户备料与过境商路

一户在日界只用一次灶。留在家里的人从该户当地实物扣料，需热量按季节温暖度、炊事耗热与灶效率计算。缺料时先按已知地点找柴，买回或采回后交给家户。穿戴按穿用日结算，农具和随身加工器具按实际完成的作业和批次结算。物品表的 `wearPerUse` 决定单次磨损，`householdUse` 对应穿戴或作业方式。开局旧物沿用陶罐逐件种子，新货按全耐久入账。共用灶房的固定工具仍由设施提供，未单独生成器物批次。

商路按总纲 §1.3.3 演进。`externalMarkets` 提供旅途时长、口岸和外埠仓户，参考价按钱数与货量之比计算。每个行商在县外走完行程后赶下一集。入境从外仓提取行粮、货样和收购金，经县内道路负重行走，到市集用公开报价做买卖，也可把钱或一包随队货物先锁入普通约定作为运脚报酬。托管批次不再当作可售库存。离境须走回口岸，把随身实物交还外仓。离县者保留身份和个人经历，停排县内活动，再入境时沿用原人。外埠仓现为有限库存，九省三十一郡展开后，由相邻县郡的实仓和行程接替，县内交易和约定入口保持原状。

仓户和居民同在一张账上。入境与离境都有转出方和接收方，走 `Ledger::post`，不会增加生产量或消耗量。按货种核对外仓余额加累计入境量再减累计出境量等于开仓量。县内另以制陶投入和家用燃料的成功记录逐笔核对消耗。原有居民与玩家席位按开局名册计数，来客身份另按商路和到达时刻核对。

## 纯 Rust 迁移后的验证欠项

PR #163 退场时留下四项。恢复 19 种行动与 6 类处境交叉的玩家常识矩阵，补网页端主动打断和跨过致死线的端到端验证。创世还要覆盖多个种子，Rust 规则层还要补轻量的硬编码标识符检查。现有单种子长跑和街景冒烟只覆盖其中部分路径。

## 阶段 0：整理工作区与顾问复审（硬门闩）

- 阶段 0A 工作区整理（Step 0–Step 5）：冻结旧队列、打 `pre-rewrite-1124` 标签、落地 `.github/workflows/ci.yml` + `tsc` + 新门禁与 `dispatch.mjs`、建立六份单一真相源、归档旧文件、获亮圳点头后执行 816 MB 删除清单、清出新 `server-plugin/` 骨架空仓与红灯 E2E 烟测桩。验收：第三章 Step 0–Step 5 命令全通过，整理 PR 在 GitHub CI 绿灯。
- 阶段 0A 落地清单（照 Gemini 开工文件 09de055ac:docs/gemini/kickoff-1125.md 第八章 L-01–L-20，origin/antigravity d16c0ecde；做完一步标 [x] 并写一句结果）：
  - [x] L-01 清理分支合入 master：395986f01（快进，补 1 提交把清理记录挪出 docs 顶层），全量 2239/2239。
  - [x] L-02 旧工作树 new-session-8e4637：git 记录已 prune，Orca 已受理移除；空目录仍被 Orca 自身占用，按李白裁定跳过（分支保留）。P5 deepseek 工作树与分支本已不存在。
  - [~] L-03 Orca setup 钩子改 npm ci（李白批 P2）：该设置存于 Orca 应用的仓库设置，CLI 无法修改，需在 Orca 界面改一处（已报李白）；改好前派卡建树一律 `--setup skip` 后手跑 `npm ci`。结果（S2-GOV2 核）：仓库与交接里未找到改好的记录，11-27 交接仍写建树后手跑 npm ci，保持未完成。
  - 拍板记录：P1/P2/P4/P5 李白批（纯技术）；P3 亮圳 11-25 01:59 拍板（交最小可玩版，5 处卷文按 literature/design_spec 分级）；交付期限待定——亮圳 11-25 20:01 定原 11-30 往后推，新日期等 S1-1 写出看清速度后由李白报亮圳再定（K1125-DATE）。L-13 写入现行有效裁定。
  - [x] L-06/L-08/L-10 收编 chore/step1-tooling：DeepSeek 写四轮（第二轮照验收题造 write 档、删空卡文防线被打回；第三轮进程挂住由主会话代提交）、Haiku 出题含一轮改题、Opus API 审第一轮必须改 3 条、Sonnet API 第二轮复核可合，合入 master。已定 DeepSeek 不加 --max-budget-usd（估价失真）。遗留：clearDeepseek 补 CLAUDE_CODE_OAUTH_TOKEN（本机未设该变量，随 L-07 卡补）；A12-4.5、S12-2、S12-3 为主线既有非必过项。
  - [x] P1 工具与 CI：L-04 typescript+typecheck 脚本；L-05 .github/workflows/ci.yml；L-06 dispatch.mjs（收编 chore/step1-tooling）；L-07 派活卡头规矩 ≤50 行、删自查表；L-08 archive_ref 检测器；L-09 检测器六项加固；L-10 tools/cloud、tools/notify 收编去写死。结果：L-04/L-05 见 9427791c3，L-06/L-08/L-10 见 chore/step1-tooling 行，L-09 见 72074c6cd，L-07 删自查表见 2dcbf3e0d、卡头压到 45 行见 4d56bfab4。
  - [x] L-12 跨卷契约表：Gemini 规格 09de055ac:docs/gemini/contracts-spec-1125.md 已入 master；卡 chore/contracts 写 DeepSeek、出题 Haiku（20 条）、审 Opus 可合（契约表与规格逐字节一致，V1–V14 全实现），34 条全绿，分支 ds/contracts 已推远端。卡住同 L-11：09de055ac:docs/卡档案/chore-contracts/出题.md 14 条依据无卷文行，等亮圳拍板出题依据口径。结果：出题依据认设计文件行（K1125-EVID）后合入，见 3de13872e。
  - [x] L-13 现行有效裁定.json 写入 K1125-P1～P5 与 K1125-ESC（附原话出处）；Q-14/Q-15（亮圳的留档、门禁规矩）与 B7（世界方向）不由主会话改，附理由/备选/代价报李白，Q-14/Q-15 转亮圳，B7 标「产品拍板」。
  - [x] L-14 docs/卡档案/_template/state.json 模板（照开工文件 5.3 节字段）。
  - [x] P4 main-session/.claude/settings.local.json 禁用 Agent（不入库；至 11-26 会员额度重置前，重置后按亮圳 13:31 改用会员额度并撤此限）。
  - [x] L-11 状态快照脚本：卡 chore/status-snapshot 写 DeepSeek 两轮（第二轮补定接通率向下取整）、出题 Haiku、审 Sonnet 可合，33 条全绿，分支 ds/status-snapshot 已审未合。卡住：09de055ac:docs/卡档案/chore-status-snapshot/出题.md 17 条依据出自 Gemini 开工文件、29 卷无对应行，合并门禁拒推；放宽「照设计原文（卷:行）出题」属亮圳规矩，已报李白转亮圳（推荐允许 docs/gemini 文件行）。已定：生成基准与最近提交两段不受 --check 比对（提交快照本身会改 HEAD），入口接通、门禁基线、在途卡三段受检。结果：K1125-EVID 放行后合入，见 09e73bc1b。
  - [x] L-15/L-16 新骨架空仓：Gemini 裁定 msg_82485b7f7ab7——kernel 只留 6 零件的 14 文件 import 闭包、≤15 不放宽；gate/output-gate/textcore 一并归档，S1-3 随真实入口迁回（依赖文件收各自目录，不回 kernel）；tools/accept 自用旧 kernel 读表辅助收进 tools/accept/lib/。结果：见下方 L-15/L-16/L-17 行（chore/new-skeleton 已合入）。
    - 卡 chore/new-skeleton 写码第一轮完成并暂存（工作树 new-skel，352 文件，内核 14 文件，测试全绿），但门禁数据（state-owners、items 必过条目、criteria 指纹）仍指旧文件，pre_commit 报错提交不了——L-17 拆到下一轮是拆卡错误。
    - 本轮 DeepSeek 疑超单项 5 元（约 6～7 元），已停报李白，第二轮做法（推荐同卡做完 L-17 再提交）待李白回复。出题 Haiku 题已暂存。
    - 11-25 12:0x 李白令清工作树：两棵树的暂存成果已存为补丁（本机临时目录 staged-1125 下 new-skeleton-r1.patch、ts-new-skeleton.patch，已验证在 ea7812793 上可干净 git apply --index），工作树已删、分支保留；拍板后新建树从 ea7812793 起 apply 恢复再做第二轮。
  - [x] L-15/L-16/L-17 新骨架空仓、旧测试归档、门禁数据去旧绑定与基线全行锁定：chore/new-skeleton 写三轮、Opus 审→Sonnet 复核可合，已合入 master（205+54 全绿）。已知缺口：cross_write 缺 must_pass、4 条 E-ACC-ITEM-FORM；基线 locked 字段尚无读者（后续门禁卡让 le_baseline 读）。
  - [x] L-04/L-05/L-18：chore/ci-typecheck 合入。tsc 类型检查 0 错（typescript 7.0.2 + @types/node，无忽略注释）；.github/workflows/ci.yml 主 job（npm ci→typecheck→pre_commit→快照 --check→test:all）首次远端全绿 run 45634788525；e2e-observe 红灯桩按设计红（停在第 1/6 步开局）。
  - [x] L-19 master 分支保护：历史已改写抹 IP/邮箱（亮圳 13:58 授权，备份 pre-scrub-1125.bundle），亮圳 15:22 拍板公开；仓库已公开，保护已开（必过检查 main、strict、要求 PR、enforce_admins、禁强推禁删）。此后合入一律走 PR。
  - [x] 门禁补齐卡（每日审核 A3）：PR #8 合入 f5a06ac26——派前核 needs 闭包（卷二:764 行键）与三方模型族、派卡收据、合并提交要查、state.json 校验、CI 逐提交档案检查、CLAUDE.md 一致性测试。
  - [x] L-09 检测器加固 + L-08 扩项：PR #10 合入 72074c6cd。现仓既有命中登只降不升基线待清：c_module_state 4（kernel named-structs/rx 顶层 Map、validate/types 两处 idIndex.get）、c_big_md 3（三份 >500KB 设计卷）。
  - [~] 余项：L-07 删九项自查表（亮圳 11-25 20:01 拍板，PR #19 合入中；派活卡头规矩压到 ≤50 行另议）；L-03（李白在 Orca 界面处理）；tools/cloud 长测（李白裁定等 S1-2 后）；tools/notify/ 已删（B1），联络统一用 bot:李白；c_module_state 4 处并入 S1-1 验收；c_big_md 已豁免（PR #13）；断链行号与 docLimits 已修（PR #12）；CI 里 tsc 跑两遍保持（见 L-05 规格）；state.json 强制落盘接进档案门禁（K1125-HANDOVER，另卡）。结果（S2-GOV2 核）：L-07 见 2dcbf3e0d 与 4d56bfab4，c_module_state 4→0 见 S1-1a 行，state.json 强制见门禁封口 A 行；L-03 与 tools/cloud 长测仍未完成（S1-3b 行记云机长测未跑）。
  - 写审分工：靠实时额度派活，照 CLAUDE.md 第 3 节（亮圳 11-25 18:19，PR #15 合入 1cbad9a12）；合入一律走 PR（master 已保护）。
  - 主会话总台邮箱：Orca 持久 run `run_ff745853fb21`（11-25 21:0x 建）。接班会话启动后先 `orca orchestration run-use --id run_ff745853fb21 --json` 接管，子会话回报发 `--to run:run_ff745853fb21`（CLAUDE.md 第 1 节换班条）。
  - S1-1 拆三张串行卡（主会话 11-25，Sonnet API 勘察 $0.22 + Opus API 接口草案 $0.41；旧内核约 4100 行，超单卡 150–800 行）：
    - [x] S1-1a 底座与黑户（feat/s1-1a）：运行期实体认定 kindOfEntity、顶层键切片 memo、storage/dimensions、rules/load/registry.mjs 登记构造、事务模块最小写入层（writeScope/txSet，整笔撤销，李白 11-25 23:20 裁定选 1）、dim/modified 返回 Fact、零件合并后内核 12 文件、c_module_state 4→0、基线 current 258→233；storage.mjs 两类门禁只读段例外（卷二:535，李白 11-26 00:35 裁定 A）。写 DeepSeek 1–3 轮→Sonnet API 4–7 轮，出题 Haiku API，审 Opus API 两轮（第二轮干净复核可合）。PR 见卡档案 state.json。
    - [x] S1-1p 插入卡（李白 11-26 02:47 选备选 1）：路径句柄 P（kernel/handles.mjs#makePathHandles）与 readPath/writePath/createEntity 签名对齐卷二:535，init 返回 {engine, state}。**教训：卡 A 设计时漏核卷二:535 签名，以后设计接口卡先逐条对照卷文签名。**
    - [x] S1-1b（B1）事务与推进（feat/s1-1b）：submitProposal（效果原语 time/create/fact.set，先记输入条目、单事务执行、拒写整笔回滚）、scheduler.advance 按 rules.host.heartbeatStepMinutes 分步推进 clock、create 的 template 落地（dim 回落模板实体行，卷二:131）、装配迁 rules/load/mount.mjs。连败 4 轮后经 antigravity 三份独立诊断收口（1 段路径配 2 段写者、created.props 写者位置、改动被门禁 import 的 validate/types.mjs 致 41 条指纹漂移、js-state.mjs 词法器误判 const state=）。
    - [x] S1-1b2（B2）存档与重放：save/saveDigest/replay_apply，engineRulesDigest/dataPacksDigest 作清单字段（卷二十七:534）；**日志簿移出 state**（卷二十七:542 存档五部分日志与状态并列）并改追加接口。 
      - 待 Gemini 全库审核核：B2 提前把 textcore/digest.mjs 迁回（推翻 Gemini msg_82485b7f7ab7「S1-3 再迁回」，只此一个文件，李白 11-26 10:0x 同意）。 
      - 结果：常态档 Orca 会员会话（Opus 草案→Sonnet 写两轮→Haiku 出题含改 B1 验收取值路径与骨架验收放开 textcore→Opus 审第一轮可合），全量 378/378；日志簿 logBook 出 state、外来输入统一走 processInput（修 B1 提交后推进重复记账）、kernel/save.mjs+load/save.mjs（kernel 15/15）、canonical 在 storage.mjs、勘误 1126b2。
      - e2e 冒烟仍红在第 2/6 步（L-18 红灯桩，ci.yml e2e-observe 允许红）；李白 11-26 11:2x 裁定按现行规定合入、不算放宽：冒烟第 6 步（存档/读档/重放）待 S1-3 首次全绿时一并兑现。
    - 门禁封口卡加一项：修 tools/accept/lib/js-state.mjs:128–:153 stateChains 未排除 const/let/var 声明的误判（修后 rules/load/mount.mjs 的局部名 built 可改回）。；另加一项：tests/accept/temp-root.mjs 补登记的临时根删除助手（gatefac 登记、过 S12-2 call_edge），B2 出题因 S12-2 改为覆写式篡改、临时根不删（主会话 11-26）。
    - [x] S1-1c 挂载与启动强断言：mountKernel 缺 saveEnv/unitOfPath/modifierSource 即抛；加载器移入 server-plugin/rules/load/（并入 registry.mjs，不另写第二份）；inputsOf 替换手传 inputs；engine.modifierSources 缺省改为强断言（审卡提示）；B2 审卡余项并入本卡：replay_apply 返回值绑 submitProposal/advance/save 使读档后可继续玩、index.mjs 三个存读档入口登 entry-registry。 
      - 结果：常态档 Orca 会员会话（Opus 草案七问取 A→Sonnet 写一轮→Haiku 出题 12 条→Opus 审第一轮可合），全量 397/397；assertCaps 一表核齐 caps、registry.json 全部表进 doc_data、inputsOf/closeInputs 由声明推依赖、读档后可续玩（mountKernel 第三参）、勘误 1126c1。
      - 后续（不阻合）：unitOfPath 未被消费（mount.mjs:52，待 part_by_unit 卡）；closeInputs 返回 Map 可变（memo.mjs:139）；state-owners.json:72 残留 declareInputs 预登；index.mjs:39 仍点名 digest-exclude.json（未登 registry.json，需新表结构，李白 11-26 同意记后续）。
  - 下一张（亮圳 11-26 12:06 放开并行）：S1-2a 开局与烘焙层（11-26 收尾：Sonnet 写一轮、Haiku 出题 8 条、Opus 审第一轮可合；开局约 214 ms、509 地点入树、勘误 1126k1；后续：openWorld 丢弃 runOpening 的 gaps 宜 S1-3 暴露、openRX 定值时补求值与 created 写者、entry-registry runOpening needs 缺 KernelError、验收 :251 重复断言与 :232 树字段名查 doc_state 易误报；审卡称 ref 写入写码单测 :185 已覆盖，S1-3 前置项待核）、
    - S1-2b 物种身体尸体与 null 键（11-26 收尾：Sonnet 写一轮、Haiku 出题 8 条、Opus 审第一轮可合；家鸡 species_chicken/body_avian/tissue_feather/mat_feather，数值逐个有文献、拼数标暂定·待试玩标定；null 键修在 presentEntries 一处；后续：speciesView 不存在 id 抛错偏卷二:488 交统一入口卡、个体尸体质量待 life 卡、B-5 limitedBy 未建）（Opus 草案，§9 十问取 A，第 10 问家鸡李白同意）并行；
    - 门禁封口卡已拆 A 档案门禁封口（11-26 收尾：Sonnet 写三轮、Haiku 出题 35 条、Opus 审第一轮必须改 2 条 → Opus API 第二轮必须改 1 条 → Opus API 第三轮可合；封合并提交差集、合并角色只认真合并且自身改动按角色核、新「主会话」角色、借档核对、state.json 与三方凭证强制、通知号证据、派前自检 --stage/--only；已知局限：commit-msg 阶段合并自身改动按文件粗算会误报，宜改按块 combined diff；不阻合：state.json 字段名与 orca 子键、ISO 正则写在 card-archive.mjs 代码里宜进规矩、docs/卡档案 无角色约束）、
    - B 检测器误判与临时根删除助手（11-26 收尾：Sonnet 写两轮、Haiku 出题含迁 15 处老验收、Opus 审第一轮必须改 3 条、Opus API 干净复核第二轮可合；S12-2 49→1；，Opus 草案；B 卡 call_edge 口径改认 assertedWriters+writerAsserts+requiredTests 设施，技术口径报李白可否决）、
    - C S12-2 收尾与 S12-3 部分登记（11-26 收尾：Sonnet 写两轮、Haiku 出题含迁 snapshot.test.mjs 一处、Opus 审第一轮必须改 1 条〔目录链接绕出临时根〕→ Opus API 第二轮可合；S12-2 1→0 升 in_core，新设施 test-temp-repo-fixture，temp-root 加 assertRealUnder 两写入口共用；S12-3 106→56 不升，余项交 S12-3 全卷登记卡）；
    - 「S12-3 全卷登记」卡（11-26 收尾：Sonnet 写、Haiku 出题、Opus 审第一轮可合；新登 9 卷与 kickoff1125 的 S/A 族共 456 行 registered、doc_struct 扩定义处语法为数据键、改挂 13 行 localNo，S12-3 56→32 仍不升必过——余孤儿 5、未登 20〔含 S12-8/9/10 须卷十二补对照表〕、COUNT 7；K5-24/K6-24 改挂 S3 依据偏弱已记；VA-4.1-S、P-1、P-9 复合断言待实现卡拆 a/b）
    - 原排期：48 条孤儿中 39 条来自未登卷 vol3/5/6/9/10/17/18/20、9 条 L-08.x/L-09.x；5 条卷文无类别 A27-6.1、S12-8、S12-9、S12-10、S12-15；3 条 COUNT 由孤儿致；全登约新增 430 条、items.json 约 +6000 行，宜降级档数据卡；只对已登卷判孤儿属缩小扫描范围不取）；
    - 门禁封口 B 审卡提示：call_edge 新口径宜写进现行有效裁定、gen-det-tables.mjs:422/:442 同路径两份、解构赋值与无声明 for-of 旧漏报另立小卡；另立修门禁卡清 V-2.b（anyType 非必过旧账）。
    - 原文：其后门禁封口卡（pre-push.mjs 加 -m、触发目录扩项、收据/state.json 强制校验、S12 登记历史问题，Gemini 11-25 审核 P1，李白 23:35 定排卡 A 之后）。
  - B2 审卡余项（不阻合，登记后续）：卷二十七:557 快照应为四部分分片集合（现只存 doc_state，S1 等价）；分片方式宜做成 kernel/save.mjs 实现表（现 rules/load/mount.mjs SUPPORTED_PARTITION）；卷二十七:740 分歧未报原语序号、事件不带原语列表。
  - 已定（主会话 11-25）：archive_ref 扫描范围排除 tests/acceptance/。理由：验收题职责就是断言旧路径已归位，必须写出归档目录字样；逐文件豁免要写码方知道验收题文件名，破坏三方分离且每卡重复。archive_ref 出自 Gemini 重写指南 Step 1，非亮圳硬规则，属技术口径修正；已报李白可否决。由 chore/new-skeleton 写码第二轮落数据。
  - 11-25 每日全库审核（Gemini，origin/antigravity a11ed4d45 09de055ac:docs/gemini/daily/2026-11-25-audit.md）A 类整改排期：① L-11/L-12 合入；② L-04/L-05 tsc+CI（新骨架合入后）；③ dispatch.mjs 补 needs 闭包核/派前模型族核/收据、clearDeepseek 补 OAuth 令牌、dispatch-consistency 测试、archive_ref 扩项、派活卡头规矩关「合并提交免查」、使用说明.md 更正、notify 三种 JSON、state.json 接 card-archive——合成一张「门禁补齐」卡；④ 新骨架 L-15～L-17 收尾后接 L-18 E2E 桩与 L-09 检测器加固；⑤ L-02/L-03 环境收尾。B 类（L-19 分支保护 403 需升 Pro/公开/替代、Q-14/Q-15、B7、交付日是否顺延）转李白→亮圳。
  - [x] L-07 派活卡头规矩 ≤50 行、删 9 项自查表：等亮圳拍板 Q-14（自我反思是否保留）。结果：亮圳 11-25 20:01「自查表删掉」，删表见 2dcbf3e0d，卡头 45 行见 4d56bfab4，09de055ac:docs/卡档案/chore-drop-selfcheck/反思.md 当时保留。
  - [x] P4 治理：L-19 已完成（见上）；L-20 李白 Routine A/B 上线演练（李白侧）。结果：例程已在跑，Gemini 每日全库审核见 09de055ac:docs/gemini/daily/2026-11-25-audit.md （见 0dd2f4e88），11-27 审核见 09de055ac:docs/卡档案/chore-s2-gov2/派卡.md 拆分理由。
  - [x] ~~全部自验后交 antigravity 复核~~ 作废（亮圳 11-25 09:47）：Gemini 只做李白每日例程发起的全库审核，不另交。
- 阶段 0B Gemini 复审（硬门闩）：独立顾问逐条核验复审勾选清单，给出明确「复审通过」→ 整理 PR 合入 `master` → 开 `master` 分支保护 → 门闩解锁，允许开工 S1-1。

## 阶段 1：最小闭环竖切片（4 张强衔接卡，串行优先）

1. **S1-1 新 L0 核心底座与启动强断言**：`kernel/` ≤15 文件，解除 `state.created`、memo 切片失活、`postCommit.advanceMinutes` 三死锁，补启动完整性强断言。验收：`tsc` 0 错；`kernel/files.json` ≤15 且基线违例 0；新建实体 `ref` 可写可读；缺 `saveEnv`/`modifierSource`/`unitOfPath` 启动必抛；时间推进后 `saveDigest` 逐字节一致。
2. **S1-2 真实开局 + 最小领域包 + `submitProposal`/`time` 闭环**：接通真实开局落盘、最小可玩规则集、第二物种 `null` 键修复、可重建烘焙层雏形。验收：真实开局 <3 s；第二物种走通 bodyView 与 carcassOf（原「第二物种走通 `body`/`death`」；死亡 die/settleBody/终止协议移至阶段 2 首卡，亮圳 11-26 12:35 拍板）；`submitProposal` 动作落盘 + 日志 + 时钟推进 30 分钟；CI 绿且入口可达图无孤岛。
3. **（S1-3a 11-26 收尾：动作目录 act_choose_origin/act_wait 全数据、通用执行器零 id 字面量、54 条来历模板照设计册 14 §4.7/§6.5、world.act/world.menu、意图级拒收进日志；起始物与钱登背景行待 S2-H/S2-L 揣上身；化身认定靠模板 origin 派生待 S2-H 席位边替换；Sonnet 写两轮、Haiku 出题、Opus 审必须改 4 → Opus API 第二轮可合。亮圳 11-26 19:33 定 MVP 改为阶段 2 收尾，阶段 2 卡单见主会话临时目录 draft-stage2-plan.md 待审。）
   - （S1-3b 11-27 收尾：宿主路由 init(router, opts)、菜单入口与存档四路；E2E 烟测六步首次全绿，test:e2e 与拔线门禁 11 行并入 CI main 必过、删 e2e-observe；Sonnet 写、Haiku 出题、Opus 审必须改 4 → API 第二轮可合 → 合 3a 后测试口径对齐 3a 合同、API 第三轮可合。云机 real-world-load 长测未跑，挂后续。）** S1-3 最小菜单动作表 + 真实入口 + 存档四路路由 + 零 mock E2E 转绿**：菜单动作接 `submitProposal`，存档路由接通，E2E 烟测首次全绿并锁死为后续底线。
   - 验收：`node --test tests/e2e/vertical-slice-smoke.test.mjs` 全绿（必须含第 6 步存槽→读档→replay_apply 验 saveDigest 逐字节一致，兑现 B2 合入时李白 11-26 11:2x 的条件）；拔掉任一接线烟测必红；腾讯云跑一次 `real-world-load` 长测。
4. **S1-4 极简无 AI 浏览器菜单前端**：复用 `assets/`，新建 `client/` 由 `index.mjs` 托管静态路由，可点开真玩一局。验收：Playwright 无头冒烟 0 控制台报错；`npm start` 后 10 秒内可亲自试玩。

阶段 2 首卡（已定，亮圳 11-26 12:35）：**S2-0 终止协议与 NPC 死亡**（die/settleBody/requestRevive），依赖 S1-2b 的 bodyView/carcassOf 与最小 status 写者；终止协议落规则层 rules/、卷二:633 记勘误（技术口径）；排在伤害、医疗、屠宰之前，可与 S1-3 并行开写。（后续见待办登记）
- （11-27 收尾：S2-0a 终止协议骨架 + S2-0b 死亡与 destroy 玩家入口、尸体走 carcassOf、去留表与覆盖核对；验收 7 例前提改为真实 create 建人，11b 改为「去日志簿后世界状态逐位相同 + 日志只多推进输入与事件」；Opus 审两卡必须改 3/1 → API 第二轮可合，S2-0b 二轮后变更 API 第三轮可合。第 3、4 步与复生归 S2-0c1/c2。
- 前置插卡 **S1-3c 开局化身建档派生**：create 建 person 同事务经 instantiatePerson 补齐 species/adultMassKg/birthMinute 等，新建确定性采样公共部件 rules/gen/sample.mjs（种子键唯一出处，门禁遗留例外路径等数替换），开局年龄取成年下界派生；Opus 审第一轮可合。
- 亮圳 11-27 拍板「玩家自己挑种族」，设计册 14 §4.7 加步 0；来历行 species 暂为开局缺省，**下一张 S1-3d 开局选种族**：菜单种族槽、删缺省列、文化与种族解耦放开 27 条非人文化来历、S2-0b 验收改 facts 给 species。三卡一个 PR，头 feat/s1-3c。）

## 阶段 2（计划第四版，李白 11-27 认可；11-28 按 Gemini 11-27 审核重估：对外收尾日期按中位 12-07，区间 12-05/12-07/12-08）
- 11-28 口径收敛（Gemini 11-27 审核采纳，主会话临时目录 draft-stage2-plan.md §3.3、§5）：重估理由是 E2E 进 CI 后单趟中位 11.4→17.2 分、亮圳 11-27 23:28 定本机禁跑全量改云上、MVP 缩范围加 TP1/TP2/T1b 不在关键路径。M03 收到 MVP 范围：镇内换屋、沿路网在白石镇与下辖村之间走、坐法阵去有阵的邻村（持有组织定价付费，最远 30 km，超距村村经镇中转两跳，砾泉无阵）；剧本甲「前往邻镇」改为「走路去下辖村赶集，再坐法阵回镇或去另一有阵村」。S2-R1 升为 S2-TP2 前置；S2-D+S2-0c1 不被 TP1 拖晚（0c1 已写完；S2-D 不再与 0c1 同 PR：复生拆进挂起的 0c2 后 schedule 在 0c1 无生产调用者，改随第 2 批首个登记到期项的卡同 PR，主会话8 提议、李白 11-27 23:16 同意，计划稿 §3.2 的 D+0c1 合卡依赖随之作废）。
- [x] chore/s2-gov2 规矩清尾（非玩法卡；Gemini 11-27 审核 8 处中的 7 处，第 ④ 产品原则死链属产品拍板）：卡头自检改提交前核盘（写码、出题 --stage 提交，审卡 --stage 推送）；CLAUDE.md 与卡头补登记分片目录；CLAUDE.md 删文件闸门对齐 K1126-WTDEL；裁定表删 K1125-P4/DATE、P3 注明部分取代、Q-14/15 转 active、补录 12 条、106 处归档目录出处改写为归档提交号；PLAN 0A 勾 6 条；card-rules 删过期代拷写法（李白 11-22 f4fb0a84 ②）、改生效线说明；V-2.b 李白 11-28 裁甲：经登记器升必过、基线 c_escape_hatch 锁 7（全在 rules/load/mount.mjs，清零小卡排 TP1 后），同次只降不升下调 T2 遗留两条旧分量，出题补反向验证题。Sonnet 写、Haiku 出题、Opus 审一轮可合，API 干净复核第二轮可合（0.57 美元；该会话提交被权限拦，09de055ac:docs/卡档案/chore-s2-gov2/审查.md 由主会话代提交、内容未改）。
  - s2-gov2 不阻合：K1127-TPDEFAULTS 开放范围 11→5 村为主会话更正待李白确认、09de055ac:docs/卡档案/chore-s2-gov2/出题.md card-rules 四条行号偏 7 行、rulings 题不查 quoteSource、card-rules 永久钉 4d56bfab4 日后精简会打红；写基线时顺带新增 8 条锁 0 的 c_write_* 分量提交说明未提。

- 全文为主会话计划稿第四版（不入库：稿内列 archive 旧零件复用清单；Gemini 11-26 审核五项已改：S2-D/0c1/N1 死锁、拆大卡、登记分片、实测重估日期、规矩清理卡））；MVP 52 张 + 非玩法 2 张（S2-SH 登记分片、S2-GOV 规矩清理），生产代码+数据约 3.1 万行。实测：CI 成功运行中位 11.4 分钟、返工率 58%（7/12）。
- 产品拍板（亮圳 11-27 02:54 原话）：N2a「修仙先只做前3个境界，行善积德和道门授箓留到阶段3」（S2-X1b2 缩为出神加天劫约 250 行，不足 150 行并回 X1b1）；N2b「第一批法术做火、风雷、水三类」（S2-SP1 元素技能类数据）。此前 P1–P4（11-26 20:02）、N1（11-26 20:12，玩家死后整体挂长生种之后）已拍板。
- 第 1 批合入顺序：S2-SH → S2-L（带 R0）→ S2-H → S2-P → S2-T → S1-4 → S2-GOV → S2-D + S2-0c1（同一 PR）。S2-SH 合入后新登记一律写本域分片，不改主登记文件。
  - （11-28 改：S2-D 不随 0c1——复生拆进挂起的 0c2 后 schedule 在 0c1 无生产调用者，过不了硬门槛 1；S2-D 改与第 2 批首个登记到期项的卡（S2-S 租约，或 N1 起草时核实）同一 PR，李白 11-27 23:16 同意。）
- [x] S2-0c1 终止协议第 3、4 步（NPC 侧）：账户余额按资源行 onTerminate 一笔 post 转到残骸（item 加 ledgerHolder 维度、createWreck 写真，卷六:103 勘误），事由专用动词 verb_estate_settled；持有者侧边按种类行终止格经 holderEnded 处置，subjectEndCleanup sortKey 1→3；两域清理函数自核零残留（卷二:558）；尸体本卡无位置，inherit 落位与 registerSuccessionOrder 移出。Sonnet 写、Haiku 出题（E2E 另起零 mock 一例）、Opus 审一轮可合；云上全量（cloud-test 首用，运行 46093780357）红在 S2-SH E-2 写死冒烟通过数 1，出题方改为 ≥1 且 fail 0，API 干净复核第二轮可合（0.54 美元）。
  - S2-0c1 不阻合：terminate.mjs:26/:265 按名读 economyLedger 表（宜改 rules.terminate 登记或 economy 钩子）、tr_restricted/tr_bound 资源令终止整笔回滚、gone=ho_estate 转 item 残骸会拒（随家户卡）、org 账户分流未做、卷六:103 卷文待勘误、档案不变量行号卷二:558 实为 :559。
- [x] S2-TP1 镇村掌管与法阵设施（MVP 一镇数村；李白 11-28 放行）：govern.mjs#setGovernor/governorOf/runOpeningGovern（卷八:773 R8-5.1、:1267 R8-18.9 ③），org-endow.mjs 组织开局公库，circle.mjs 按本地规矩 buildRX 派生法阵（新持有种类 hk_circle，规矩条目在 circle_rule 词表族），开局三步拆为 runOpeningPolity 接在 runOpening 后同一笔事务；结果白石镇、河湾、榆坡、苇汀、桑坂 5 座，砾泉太穷无阵；六处怪物社会各一条自治组织行；落脚处须与出生地同属一个掌管组织；here 带 circle；rx 编译抽 rules/load/rx-compile.mjs。
  - TP1 过程：Sonnet 写、Haiku 出题、Opus 审第一轮必须改 1 条（出题 opening-bake 第 6 条深层烘焙键写死，口径是主会话给错），API 干净复核第二轮可合（0.59 美元）；按授权改 10 个旧单测与 7 个旧卡验收文件（夹具合并分片、全世界只有化身的计数改数据推算、落脚处按归属配对），云上全量 46122043320 全绿。主会话改裁定：怪物社会由「不建组织行」改为建自治组织行（事后报李白）。
  - TP1 不阻合：siteView 每个聚落组织遍历全部地点调 governorOf，九省规模约 1e8 次，扩规模前须建统治归属索引；setGovernor 的开局原因未限第 0 日；fixtures.test.mjs:36 绑定当前户数分布；规矩 issuer 无读者；怪物社会开局资金取 0（factions.json 有 treasuryCopper，币种换算待定）；ckind_circle_accord 未登；未发统治者变更事件；opening-bake:245 旧注释。
- [x] chore/s2-any0 清零运行时 any（非玩法小卡；李白 11-28 裁定 V-2.b 选甲）：mount.mjs 7 处与出题扫出的 registry.mjs:148、:159、sample.mjs:23 三处 any 换成真实类型（泛型 WorldDoc、签名推导、unknown 加运行期收窄，无断言），tests/kernel 4 个文件 8 处补收窄；基线 c_escape_hatch 经 pre_merge --write 7→0，此后全仓新增 any 即拦（卷二:910 第 4a 条）。Sonnet 写、Haiku 出题、Opus 审第一轮可合，云上全量 46134138237 全绿。
  - any0 不阻合：检测器 typed_pos.mjs:255 ANY_TYPE 把多行 typedef 续行行首星号误判为 any（写码方改单行规避），又漏认对象类型字面量里的 any，须另立门禁小卡修；内核（kernel/）里的 any 仍在，resume、submitProposal、state 类型经签名落回内核 any，内核 any 清零另开卡。
- [x] S2-SH 登记分片（第 1 批首卡）：state-owners/entry-registry 按域分片（state-owners.d/、entry-registry.d/），合并纯函数 rules/load/registry-shards.mjs 一处，门禁经 read.mjs#readDecl 与 lib/registry-files.mjs 读合并结果；mount 按域登记表经 domains.mjs + body/manifest.mjs 收齐，装配期核对按名直调（裁定丁）；可追加数组按冻结行键表判重、表外数组分片即拒（审卡必须改 1，李白 11-27 同意改判草案 §2.1）；80 类判据经 register.mjs 升版。Sonnet 写两轮、Haiku 出题、Opus Orca 审第一轮必须改 1 → API 第二轮可合（$0.64）→ 合 master 后 E-4 补 species 槽 API 第三轮可合（$0.51）。不阻合：state_pattern:218 直读盘、gen-status-snapshot 吞分片冲突、DOMAINS 等数据常量「有代码无生产调用」（工具不建模值引用边，另立门禁小卡）。
- [x] S2-L 最小账本（第 1 批第二张，含 R0）：rules/economy/ledger.mjs#post/transfer/openAccount/balance/accountsOf（卷六:289–:291 守恒规则 2–13），ledger-check.mjs 守恒核对与加载期表核，endow.mjs 开局选来历同一事务经 src_genesis 入起始钱（出身条目 startingCoin，无本地钱文化暂用 res_coin_civic 标「暂定·待 S2-O」），R0 rules/load/primitive-writers.mjs + transaction.mjs resolve 回落，instantiate 多系统按 sortKey；登记全走 economy 分片。
  - 门禁：js-state 认空串键整键写者（李白同意，27 类升 rev）；扩公共部件 storage#readPathIn 按段取值（不加例外，李白同意）；27 处新增 anyType 清零。Sonnet 写、Haiku 出题、Opus 审第一轮可合。
  - 不阻合：ROW_SETS/FLOW_LEGS 映射重复、卷二:535/:626–:628 与卷六:289/:308 待勘误、主文件 14 行旧 kernel/ledger.mjs kernelApi 留 S2-GOV 清、res_coin_wrap 未对应文化圈。
- [x] S2-H 最小持有（第 1 批第三张）：rules/social/holdings.mjs 持有写者开/关/转（卷二:550 三步、卷十八:521 exclusive/incompatible/holderMax/capacityKey、协议甲 ho_close 与 ho_estate、持有变化事件），边存 holdings.<持有者>.<边id>（卷二:721），反查派生索引不进 saveDigest；control.mjs 化身认定改读玩家席位边（替换 S1-3a 模板 origin 派生）；outfit.mjs 开局起始物逐件建实例入账 lot_i_ 并穿戴/装包、散货入账，与起始钱同一事务；transaction.mjs 通用本事务产物引用 {produced:k}；包与挎包挂容器+穿戴（容积限重归卷三乙容器卡）；登记全走 social 分片。
  - 门禁：holdingsReaders 改指新落点（李白同意）；卷二 §1.5 勘误同提交。
  - Sonnet 写、Haiku 出题（旧验收按 Q5 甲只数 person 等 11 处）、Opus 审必须改 1（加载期 holderMax 取值、exclusive 离任格两条）→ Opus API 第二轮可合（$0.50）。
  - 不阻合：卷二 kernelApi 路径与 :722、卷九 R9-2.9、卷十八 E-HK-NO-PLACEMENT 待勘误；chore-s2-sh mount N-1 改从 DOMAINS 推期望近同义反复；writer.test.mjs:36 注释过时；capacityKey 读不到实例组件门控维度；subjectEnded 挂终止清理致化身终止即关席位边（化身死后重开归 S2-0c2）。
- [x] S2-P 位置写者（第 1 批第四张）：rules/place 建筑足迹（外包盒×层、卷十九规则 7 旋转，兄弟重叠 0）、zoneAt/landCell/bearingView；rules/travel/position.mjs placeSubject 与 move 写者经 R0（pos/facing 唯一写入口，卷十七:288–:308）；开局选来历新增必填槽「落脚处」，候选为开放地点子树里的建筑（私宅按 accessClass.needsGrant 筛，读不到的待 S2-R2），同一提案落代表格；view 回复加 here。
  - 加载器 buildRegistry 按卷二:169 通用叠 generated 节；fact.set 对单项登记名单（卷二:828）里有专属写者的维度拒收（Q8 改判乙，内核守卫）；蓝图旋转步数进 facility.json，折档用公共取整。
  - 产品口径 Q1 自选落脚、Q4 只到屋子、Q9 不开前往（李白转亮圳）。Sonnet 写、Haiku 出题（旧验收 22 处补 lodge 槽、N-3 补 primitiveWriters）、Opus 审第一轮可合。
  - 不阻合：mount 直调 installDetTables 未走 installDetNumeric 总入口；*.props.facing 对所有种类生效待收窄；lodgeable 每候选重建开放集合；卷五规则 11、卷九:639、卷十七单项名单待勘误。
- [x] S2-T1 历法、季节、节气、菜单「此刻」（第 1 批第五张前半；S2-T 拆 T1/T2/数据卡 S2-T-D）：rules/time_env/{calendar,season,env}.mjs 全部纯派生不落状态（卷二十:462），view 回复加 now；年月日与时辰机制走本人 culture → 文化行 calendar，文化表归 S2-O，之前为 null+gaps（不设默认历法）；_vocab 新族 solar_term 24 行按半球归一太阳相位、历法行加 dayParts（卷二十勘误）；门禁 pp_envat_import、pp_year_minutes 只换路径；旧日历按 6 闸取子集重写。产品口径（年月日按文化历法、节气按半球）李白转亮圳。Sonnet 写、Haiku 出题、Opus 审第一轮可合。不阻合：W-DIM-GAP 未逐次 report 待 S2-GOV 修 errorCodeOf 主表 file；exceptFiles 预留 weather.mjs 待 T2 核；astro thermalLagPhase/minutesPerMeterEast 仍指 kernel/climate.mjs；卷二十 dayParts、solar_term、日历模块路径待勘误；节气时辰显示名未进语言包。
- [x] S2-T1b 地区节律（亮圳 11-27 19:11「各个地方……可以有不一样的季节……节气」、19:38 第 5 问按推荐共用一个世界年；李白转）：季节与节气不再按纬度分半球，改按天气单元本地方案——本地相位 = 世界相位 + 单元 phaseOffset（BigInt 有理数），节气按单元 termScheme 过滤（新族 term_scheme、tsch_24），季节仍按 seasonScheme；删 latitudeOf，astro 两纬度键改登未建（留给日照）；加地区只加数据行。Sonnet 写、Haiku 出题、Opus 审第一轮可合。不阻合：seasonScheme 仍 required never 待改 byClass 并进 requires；kernel 第 5 例标题仍写归一相位；验收 support 用浮点相位；无足迹区域地点黑盒验收待 S2-R1（现由 tests/kernel 第 7 例覆盖）；卷二十 :222、:304、:334、:401、:689–:692 勘误待补；feat-s1-4 host-route 10 秒起服与 feat-s1-3b wire-cuts 在本机双全量并发时有计时抖动（CI 未见）。
- [x] S1-4 极简无 AI 浏览器菜单前端（第 1 批第六张，PLAN:50）：npm start → tools/host/serve.mjs（node:http 最小宿主，只听 127.0.0.1，PORT/IF_SAVE_ROOT，ready 行），index.mjs 装配 mountClient（rules/transport/client-route.mjs，白名单 world/display/client-route.json，读能力 readRepoFile 由装配层交入）；
  - client/ 原生 ES 模块，画面由 layout.json 数据定（此刻/我在哪/身上/菜单/存档 3 槽/记录），JS 零中文零 id；view 回复加 self（accountsOf、holdingsOf）；wire-v1 补 menu/here/now/self；_vocab ui_token 族（uitok_）、labels.zh 补 151 条；e2e-wire-cut 每行可指定测试与 total。
  - 主会话定草案 Q1–Q11 全推荐，Q7–Q9 界面默认值事后报。Sonnet 写、Haiku 出题、Opus 审必须改 1（readRepoFile 读盘异常回 404）→ API 第二轮可合（0.575 美元）。
  - 偏离：客户端直读语言包违背卷二十九:225（U1 删）；R29-7.10 frontend_kind 无合适值；holdings template 一律 null。
- [x] S2-T2 天气单元与当日天气（约 325 行，前置 T1）：亮圳 11-27 17:16 答「按设定文字挑站、做完给我看」，已解阻；站点对照草稿 主会话临时目录 s2t-stations.md 交李白核、待亮圳看（纬度带窄、覆灯湾极夜、雾杉文化圈三问）；不读纬度，按 T1b 本地相位；只做垄渠单元，其余 30 郡 null+gap，S2-T-D 推 MVP 后。
  - （11-28 结果：weather.mjs 纯派生天气，锚段递推，相位调 T1b localPhase，垄渠单元有天气、其余 30 郡 null+gap；抽取点代号改合文法 weather_*；Opus 审一轮可合；PR #47 CI 红在 T1 扫描题 7b（mount.mjs 直接 import weather.mjs），修改轮一改由 env.mjs 转出 compileWeather，API 干净复核第二轮可合（0.57 美元；收据由主会话据 dispatch 输出补写，派时漏 --archive）。不阻合待办：09de055ac:docs/卡档案/feat-s2-t2/开发.md 与 09de055ac:docs/卡档案/feat-s2-t2/反思.md 引 env.mjs:90 nowOf 实为 :93；weightRX 运行期未绑单元维度（卷二十:276）、缺 E-WX-WEIGHT-CYCLE 闭包检查、rx 编译脚手架与 catalog.mjs 重复、缺坏 weightRX 开局即拒用例、baseline 4 条 draw_sites 与 2 条 envat 旧行待 pre_merge --write 删、卷二十勘误（本地相位、抽取点拼写）待落。）
- [x] S2-G4a 区域足迹与离线烘焙（R1 Q1 甲新立前置）：rules/place/region-plan.mjs 多源同步生长（卷五:490）、region-bake.mjs 读产物核输入摘要，产物 world/bake/grid-w0.json（约 1.5 MB、开局增量约 63 ms）随仓库提交、不进 saveDigest，tools/bake/build-grid.mjs 一键重建与 --check；caps.bakes.grid 必填（李白 12:45 裁甲，4 个旧验收补 caps）；zoneAt 区域回落；同父兄弟相交加载即拒、生长避让同父建筑所占格；两站点 coord 与两村面积 1→2 格改数据（李白认可）。Sonnet 写、Haiku 出题、Opus 审第一轮必须改 2 → API 第二轮可合（0.65 美元）。
  - G4a 不阻合：grid-w0.json 无 eol=lf，Windows 检出 build-grid --check 必失配；CI 不跑 build-grid --check、算法代码不进输入摘要；单格空间限制；离线峰值 907 MB；锚点在父足迹校验与区域落格、placeGeomOf 随 G4b；主登记 23 行 kernel/place.mjs 过期登记与 4 处引用待 GOV 类卡；出题 region 1e 近恒等式、zone 不区分区域回落记进 G4b 出题。
- [x] S2-G4b1 高度场、区格地形与区域落格：rules/place/heightfield.mjs 控制点插值加多级起伏、河床、地形类（卷五:659–:670），区域行 terrain 加载期必填（loc_world 取 terrain_plain 暂定待亮圳），建筑落层改派生（锚点列地表层+groundOffsetStoreys，18 栋贴地）；A1 origin 第 2 条按落位能力从数据推缺口（李白 22:05 裁甲）；两轮审卡，API 复核 0.64+0.18 美元（拆单违 0.65 上限，Gemini 纠偏，此后一轮一单）
  - G4b1 不阻合：大区域 landRegion 逐格 hash（R1b 前解决）；heightfieldDigest 未摘 terrain/upstream/ordered；anchor.z 语义与种子来源卷五/卷十九勘误；checkWorldSeed 使开局种子只能等于 rules.gen.worldSeed，菜单选种子卡须改按种子重建足迹；居民 zoneAt 落在住处子树内无公开读口暂不测；grid-w0.json 仍无 eol=lf；G4b2 路网栅格化 routeView 草案 draft-s2-g4.md §4.2–4.3
- [ ] 第 2 批（11-28 主会话10 开）：Sonnet 只读接口稿 R1、A1、N1+D、K1、G4、M1、I1、U1。R1 拆 R1a+R1b，R1 Q1 甲新立前置 G4a（区域足迹）、G4b（高度场与路网栅格化），序 G4a→G4b→R1b→TP2；N1 不用到期项，S2-D 改随 S2-S；K1 拆 K1a/K1b（K1b 与 W2 同日先后合）；新立 S2-A0p 开局人口（亮圳问「一个郡只有750人吗」待答）。亮圳 11-28 13:15 答 5 问均按推荐。
- [x] S2-R1a 负重与日照读数（R1 拆出）：rules/body/load.mjs#loadOf（卷四 M-1～M-3，所负之重按人名下全部账户、实例件不重复计，依据卷五:503、卷六:358）；season.mjs#daylightAt（卷二十:692 定点球面式，纬度为天气单元数据 latitudeDeg，极区上限 89 度暂定）；envAt 加 env.daylightMinutes，nowOf 加 daylightMinutes、loadRatio、speedFactor。moveSpeedOf、typicalSpeedOf 与 gait 字段移 R1b（硬门槛 1）。Sonnet 写、Haiku 出题、Opus 审第一轮可合，云上全量 46153106034 绿。
  - R1a 不阻合：polarLatitudeCapDeg 登闭区间而卷文开区间（取 90 会除零）；arccos 宜进 det-math；daylightAt needs 漏 sinTurns/cosTurns；capacitySource.dim 应为 ref；carriedKg 读模板质量不是实例质量；家鸡 carryMult 无文献走缺口；卷四:734、:749，卷二十:334，卷二:191 曲线形状待勘误。
- [x] S2-M1a 估值与价格路由（M1 拆出）：rules/economy/valuation.mjs#valuation/registerValuer（卷三乙 V-1～V-6）、price.mjs#priceFor 四角色路由一张表（卷六:1195，成交含稀缺项乘一次）、公共部件 rules/item/aggregate.mjs 材料聚合；账本批次 costBasis（入账、合并、拆分、终止随余额转，lotCostBasis），开局起始物入账写 costBasis，估不出不写键照常入账（Q8 甲暂定待亮圳）。Sonnet 写、Haiku 出题、Opus 审第一轮可合，云上全量 46162611944 绿。M1b 市场投影与询价前置 M1a、A1、数据卡 M1d。
  - M1a 不阻合：现有起始物几乎都无 material，开局成本几乎全未知，待 M1d；成色适用分支无黑盒前提（0 件物品带 comp_durable），待物品耐久写者卡；det-math kernelApi 调用者登记过时待清；aggregate.mjs:55 required 缺省宜拒收；includesScarcity 在 priceFor 侧乘与卷六:1200 字面不同待勘误；outfit needs 缺 fixedScale；终止带成本缺单测；visibleToMarket 留 M1b；卷三乙:1721 与卷六:421 稀缺项口径勘误。
- [x] S2-A1 NPC 物化与名册：tools/convert-people.mjs 把 754 名手写居民转为 person 作者行、210 户家户行（--check 锁定；剔 19 个题集人物与 72 个缺物种怪物）；rules/sim/sim-tiers.mjs 分层、rules/gen/materialize.mjs#requireMaterialized/onPlaced 懒物化（开局不建人，选来历落位那笔物化所在郡）、rules/gen/residents.mjs 居民阶段走 instantiateEntity/placeSubject/openHolding；views.residentsOf、residentGapsOf 只读。亮圳 11-28 14:22 批准删旧转换器与 opening-roster-hw.json。Sonnet 写、Haiku 出题、Opus 审第一轮可合，云上全量 46157541784 绿。
  - A1 不阻合：onPlaced→sitesOf 每次落位遍历全世界聚落组织（宜按单元分组并对已物化单元早退）；6 名住处非建筑居民无 pos 待 G4b；门②无生产调用者；转换器丢未成年标记——亲密类卡须从 birthMinute 派生年龄（红线）；出题幂等两条未真正再请求物化、扩展条只比 props、layers 7b 不核码与 2b 恒真；选来历一笔 3.0→4.4 s；P-A1-1 九省其余人口（S2-A0p）待亮圳答。
- [x] S2-K1a 技能表、读数链与依赖图（K1 拆出）：rules/skill/{skill,prereq,table}.mjs，skillValue 唯一读法（卷十四:740 六步：生锈、同类折算、前置封顶、身体折算），seedSkills 只在 instantiatePerson 内（卷十四:502），开局按出身 startingSkills 建档（亮圳 11-28 13:15：先填白石镇本地 3 来历，取 culture_river 三条各 60），菜单 self.skills 与只读 views.skillValueOf；rules/body/work.mjs 卷四 C-7。技能记录去留 rcls_skill_record {hold, keep}。Sonnet 写、Haiku 出题、Opus 审第一轮可合，云上全量 46161351298 绿。
  - K1a 不阻合：技能行缺 attrWeights 等 always 列，K1b 卡文须补（审卡判卷文 :144 必填属分卡未建）；qualifies、skillView 无生产读者未导出随 K1b；seedSkills 空 seed 再调不报错；bodyFloor 验收无用例；forge 文化来历不在开局候选待查；bodyFloor 0.25、capabilityWeights、sband 下界暂定；出题合并为线性单父。
- 派活须知：见 CLAUDE.md 第 3 节。
- [x] S2-GOV 规矩一致性清理（非玩法卡）：卡头规矩压到 45 行、第五节原样迁 tools/accept/card-rules.md（readRulesAt 先新后旧、远端优先）；合并提交不免查；产品原则三.6 改指针句；裁定表删 2 加 6；PLAN 拆行；快照 git 派生已合卡（生成含 HEAD、--check 取父提交）；isolated-repo 进程被杀后残留清理。Sonnet 写、Haiku 出题、Opus 审必须改 1（反思不属实）→ API 第二轮可合 → 测试一次性对比钉到 e5cb05269 → API 第三轮可合（两轮共 1.22 美元）。
- [x] S1-3d 开局选种族（亮圳 11-27 01:16「玩家自己挑种族」）：选来历菜单加步 0 种族槽，候选为挂 rules.chargen.playableClass（comp_playable）的物种行，槽值写 create.facts.species；删来历行 species 列与 origin.ready，54 条来历全开；旧验收 9 文件前提改写。Sonnet 写一轮、Haiku 出题、Opus 审第一轮可合（旧验收逐条核只改前提）。不阻合：person.mjs:54 注释残留 origin.ready、origin-avatar 第 1 条标题过期。PR 头 feat/s1-3d。

- [ ] 第 0 阶段止血（亮圳 11-29 01:59 拍板：新业务卡全停，先打完 FIX-0A/0B/0C 与后续瘦身卡再恢复；亮圳 02:32「止血只许删和修，不许新增流程/门禁脚本，凡加必等量删」；02:33/02:34 测试全上云；本机门槛现按亮圳 12-02 22:39 批：空闲内存须留 ≥6GB，低于 3GB 停最新那个）
  - [x] FIX-0C 开局性能：合入 ff64d1769（PR #62），开局云上 6847ms→1945ms；不阻合：世界数据未深冻结，记忆缓存靠约定只读；catalog passes 缺读数仍靠 evaluateRX 抛错
  - [x] FIX-0B 内核写守卫/推进事件/维度继承：PR #63；F1：modifiable 暂兼作 fact.set 可写判据（李白未回按甲），随后改用 state-owners 写者锁锁身份维度；底层 writePath 直写仍未拦（Gemini 实测），并入瘦身卡；已合 PR #63
  - [x] FIX-0A CI 双跑、cloud-test 假绿、写码树隔离判据、快照移出库（亮圳 02:00 批）；合入说明三行防漏靠手写自查（02:32 禁新增脚本，merge-pr.mjs 已删）；已合 PR #64
  - [x] SLIM-1A 内核写口收口与宿主、测试残留（只删和修）：writePath 一处拦派生维度偏离值（卷二:349）与写者表 rewrite:null 身份维度（有效值已在即拒，判据同 dimOrNull），删 transaction.mjs 的 modifiable 判据（F1 还债）；删 systems.mjs、registerSystems 死登记；docData 深冻结；client 防连点；测试临时根退出清理；本机放行只看内存。跳过：中文正则（卷二:1256 五列封闭，待卷二勘误）、宿主串行（实测不崩）。Sonnet 写、Haiku 出题、Opus 审必须改 2（首写绕过、三条无据锁）→ API 第二轮可合（0.44 美元）。待办：create props 与 deleteMatch 不过写锁；origin 经 setEntityProp 写合法码报 E-DIM-REF-MISSING；write-guard 验收 frozen 未断言非空
  - [x] SLIM-1B-A 门禁瘦身（亮圳 11:32 放行）：删卡档案文书审查机（card-archive、check-push-archive、pre-push、commit-msg/pre-push 钩子、CI 卡档案步，−2098 行），三方模型族判据原样抽到 tools/accept/lib/model-family.mjs；废双分支树级判据；CI 分 main（PR 快测：tsc、pre_commit、e2e、拔线、accept/kernel 去慢测、本卡验收）与 full（合后与每日定时全量，红即当天修，李白 11:55）；快照认「合入 PR #」。Sonnet 写、Haiku 出题、Opus 审必须改 2（出题删多了保留规矩的用例）→ API 第二轮可合（0.42 美元）；PR CI 计时并发误红两次，李白裁甲改计时串行、慢测留 full，API 第三轮可合（0.37 美元）。交 C：CLAUDE.md:21-22、§4 第 3 条、派活卡头规矩.md:38-41 陈旧；merge-base 核对等三项无测试
  - [x] SLIM-1B-B 登记清理与 rx 结构化：items.json 删 609 条空壳与 S12-3（698→88，留下逐字未改），删 doc_struct 检测器、16 个死类别及用例夹具、1 条孤儿基线分量（原属空壳，只删不改其余 current）；卷十二勘误 1129b2 作废 S12-3；rxNamespaces 加 args/setFields 两列，handles.mjs 中文正则删净，卷二勘误 1129b1 改七列。Sonnet 写、Haiku 出题、Opus 审必须改 2（卷十二未勘误、出题依据行错）→ API 第二轮可合（0.48 美元）。待办：卷十二:225、:685、:1116 仍提 doc_struct；errors.mjs 孤码留着
  - [x] SLIM-1B-C 规矩合并：CLAUDE.md 合成 51 行唯一一份（并入 AGENTS.md 红线与派活卡头规矩，AGENTS.md 留一行指针，docs/派活卡头规矩.md 删，拼卡头改读 CLAUDE.md）；裁定表删 44 条流程类（126→82，只留领域/产品，V13 两条保留）；card-rules.md 只留机读键；ci.yml SLOW_TESTS 补全 >90 s 慢测（只改数据）。舍弃 Z-6「两名非实现者审同一哈希」与 K1125-PUBLIC（待李白确认）。Sonnet 写、Haiku 出题、Opus 审第一轮可合；补计时名单 tests/timing-tests.txt（main、full、cloud-test 共读，先串行），API 第二轮可合（0.37 美元）。不阻合：card-rules 交接键只测试读；bottom-lines 部分关键词偏松
- 亮圳 11-29 拍板待落卡（止血后）：R1a 日照弃地球球面纬度，改与 K1127-REGION 一致的地区自定义方案；HH2 coverDays、G1a 取水工时按文献暂定附出处；阶段 2 工期接受 12-12~12-16 不砍范围；改门禁/加豁免/涨基线/降断言只许亮圳本人批（写进规矩并机械可查）
- 亮圳 11-29 02:06 世界设定：长生力量挂卷十五一条律作物种/个体轴存量（不写专项规则，李白 02:07）；常规身死传送最近复活点（优先神祇地点）重塑；转世只留记忆、物种默认随机；可玩出身默认长生；人口 750 手写+约 5.9 万程序生成须显宏大；世界尺寸中大档之间步行横穿约 100 天（MVP 后）；六处怪物自治组织保留
- N1 冻结（李白 11-29 01:15）：PR #59 不合，等 simTierOf 分层与 HH1/HH2/G1a 30 天闸门；N1 旧写码提交在出题树内，解冻须迁到不含验收目录分支；N2 必补验收 5 条见 ts-n1 出题.md（未提交）；HH1 的 RX 逐步截断改为根治 kernel/rx.mjs 精度
- 勘误：e306d5d61（合入 PR #61）合入说明漏「角色：合并/标识」，master CI 46202735298 红；ff64d1769 起合入说明带全三行

- [x] B1 工作流换代（亮圳 2026-11-30 08:10 批准方案甲；分支 feat/b1-workflow-replace）
  - [x] 换新 CLAUDE.md；删 cloud-test.yml、tools/notify/、tools/dispatch/；活文档改指 bot:李白。
  - [x] 只清强绑定的流程自检与登记，保留仍有效的断言；逐条清单写在 PR 说明里。
  - [x] 本机验证：类型检查通过，受影响快测 172 项、门禁类慢测 19 个文件 106 项全过，提交前检查通过；经 PR 交审，未自行合并。

- [ ] B2+B3 旧检查工具瘦身与测试、CI 减负（亮圳 2026-11-30 07:50 批准；分支 feat/refactor-b2-b3-guard-slim）
  - [x] 旧门禁换成 tools/guard 的零豁免检查（先做 4 条，第 5 条见下）；tests/accept 里不是纯门禁自检的 6 个文件迁入 tests/kernel，临时根等公共部件迁入 tests/support。
  - [x] 内核 4 文件循环拆开（李白 12-01 准许，只含内核的独立提交）；函数体未改，另把搬移函数的类型写准，any 不增加。
  - [x] tests/acceptance 删 35 个、拆 4 个（亮圳 2026-12-01 09:51 批准，李白转；清单附在 PR 描述）。
  - [x] 加第 5 条密钥与公网 IP 检查（含腾讯云 AKID），放行脚本 precommit 预估由 1.8 GB 调为 0.2 GB（亮圳 2026-12-01 09:51 批准，李白转）。
  - [ ] PR #73 已追平 master（含 PR #72），等 CI 全绿和异族增量复审，由李白安排合并。
  - 后续：在途分支合入后删 tests/accept/temp-root.mjs 转出；清 world 的失效引用；mergeEntries 已无生产调用者，待清。
- [ ] B5 仓库大扫除第一批（亮圳 2026-11-30 07:50 批准移除归档目录，李白转；派单会话 12-01 定方案 B；分支 feat/b5-repo-cleanup）
  - [x] 核对封存：归档目录 2529 个文件中，2523 个的内容在标签 pre-rewrite-1124（33154f952）里逐字节都有，已移除；另外 6 个没有，原样保留，留待亮圳批复。
  - [x] 方案 A 撤销前，备份标签 pre-b5-cleanup-1201 已推到远端，派单会话定保留不动，事后报亮圳。
  - [x] 修正文档里指向已移除文件的链接；卡档案目录加冻结说明，397 个旧文件没动。统一底层设计是现行卷文，不标冻结；裁定表 82 条没有能证明整条废止的，没改。
  - [x] 本机验证：5 条检查、类型检查、烘焙和人物数据核对、快照核对全过，相关测试 42 项全过。
  - [ ] 推送并开 PR（不合并），等 CI 和异族审查。
- [ ] ALIVE-1 PR-A 水井、河湾取水点与通用取用原语 take（分支 feat/alive1-survival；依据：亮圳 11-30 09:28、09:41、09:50、11:05 批复，李白 11-30 快审放行 P1–P14 与 Q1–Q3；本 PR 不接饥渴和家户结算）
  - [x] 第 0 步 只读核查和小参数快批：没触发停报条件；接口定稿。
  - [x] 第 1 步 W0 数据与开户：5 个含水层、5 口井（3×3 格）、河湾取水点，6 处水源开局装满；落脚处要求形制有顶（亮圳 12:06、14:33 批，批准的旧测试改动逐条写进 PR）。五口井都在原来就算已占用的区格里，烘焙摘要没变，没有重建；埋深欠着。
  - [x] 第 2 步 账本取用入口：postStockTake、stockTakeAvailable；余数记在 stockRemainders，每处水源的累计用账本 outflowTotals，跨资源核对不设容差。首版因单位混用和账外多存一份累计被退回，改成专用账目单位 stock_m3 后，S6-14 变绿，没有动门禁或豁免。
  - [x] 第 3 步 take 写者、通用取用效果族与玩家取水动作：容器、步速、聚落内往返、化身器具。三班已逐行审阅并修正：补清醒判断；动作归劳作类 acls_work（480 分钟），投入加往返按总时间限；随身携带边 hk_carrying 代替穿戴兜底；删 3 条占位种类；固定取用点的落点不随人和时刻变。按亮圳 16:05 批复，改准菜单类和开局物品类旧测试；s2-h-holdings 第 10 项第一段按亮圳 19:56 批复（方案甲）改准。
  - [x] 第 4 步 验收测试和各卷勘误：新增 alive1-accept 7 项，13 处故意改坏都让测试变红；十卷各加一条勘误 1130a1。
  - [x] 第 5 步 typecheck、相关测试、提交前检查，推送并开 PR（不合并）：PR #71。
  - [x] 修复轮 1（Gemini 审查，李白核实两项阻塞）：错误码改按卷九（不清醒或能力不够用 E-ACT-CAPACITY，装不下用 E-ACT-PRECONDITION）；已转走的容器不再算盛水容量，补了回归测试；顺手收紧三处边界、清醒判断的原因代号和过时的批准说明。复审待李白安排，不自行合并。
- [ ] ALIVE-1 PR-B0 通用住处存放（分支 feat/alive1-prb0-stow；依据：亮圳 11-30 21:14 选丙，李白裁定 E2 甲、E3、E5 甲；不含节拍切步、ingest、饥渴与口粮，不改 kernel/ 与旧测试，撞红先停报）
  - [x] 步1 只读核清：hk_lodges 的 rate 只是允许的键、不必填，不写；accounts 首段键是实体，不能走 recordKind，目录加通用账户候选来源；zoneAt 取最深一层，镇级住处只认镇里没有建筑的格；内核不收必填的 enum 参数，direction 改用 ref 指向词表族。
  - [x] 步2 账本批次 spot（已实现，主会话已读 diff）：post 的拆批写法带 spot，整批挪动在同一账户里净零两腿，落点不同不合并，transfer 拒绝有落点的批次。
  - [x] 步3（已实现，主会话已读 diff）第 22 条原语 stow 的规则层写者、效果族与放下/拿起动作；负重、步速、容器只算落点为空的批次；化身落脚时开 hk_lodges。
  - [x] 步4 真入口测试、变异反证与卷文勘误：主会话读完新测试，补测空账户、非实物、散货容器，步速改成全等比较；新测试 11/11，变异 18/18 变红；提交前检查拒了一次，改用公共部件 matchStruct、canonical 后通过，没动基线；重构后重跑 5 项变异，落点形状那项没变红，补测后变红。旧测试 s1-3a-act 的菜单推算不认账户候选，第 3、6、10 条变红，停报后李白按亮圳 19:56 授权批准补推法（不删断言、不降门槛），改后 12/12。欠账：放下的东西仍列在“身上”，留给 PLAY-1 界面卡。
  - [ ] 步5 主会话读 diff、本机定向验证、推送并开 PR（不合并）；由不同模型族审查。PR #72 已开；首轮审查退回，CI 拔线锚点也红了。
  - [ ] 修复轮 1（4 项阻塞加 3 项顺手）：拆出份改按入账腿记；账户里有货才合并属性；出账总量超过出账前余额即拒；拔线锚点收窄（李白按亮圳 19:56 授权批准）；托管分区不能存取；“拿起”的筛选加实物条件，s1-3a-act 同步改一个键（同一授权）；六个反例都写成回归测试。等二轮复审和 CI。

- [ ] ALIVE-1 代谢与吃喝底座拆分、通用动作拆锁（分支 feat/alive1-metabolism-base；依据：亮圳 2026-12-01 11:07、11:21、11:46；旧分支 feat/alive1-prb-survival 停在 68532871b，只作参考）
  - 坏消息：居民还不会自己打水。实测只合这一版，753 人第 6 天死 732 人，第 7 天全部死亡。不加豁免；要和下一张卡「最小版 NPC 内在行为系统」一起合入，或由亮圳明批。
  - [x] 步1 从 68532871b 迁移代谢、饥渴、摄入、节拍、状态档修正、户主继承和组织解散。没带零点家户结算、planFetch、开局发粮、缺量事件；只有它们用的代码也删了（按将来年龄推算、多人合批摄入、take.holder、燕麦开局入账窗口）。
  - [x] 步2 拆掉一次吃喝 60 分钟的上限；饮水速率标明是待标定的设计值。胃容量与胃排空没有数据，欠着。
  - [x] 步3 五个通用动作的前提从 actor.isAvatar 改为 actor.present（在世且有位置），创角仍是玩家专属，菜单仍只给玩家看；新测试证明居民经同一条管线打水、喝水、放下、拿起、等待。
  - [x] 步4 迁入 1B、HH1 的底座测试，旧测试按亮圳 11-30 A1–A3、D8 批复改准（mount ⑤ 补回空来源检查）；改坏 13 处全部变红。
  - [ ] 步5 推送并开 PR（不合并），等 CI 和不同模型族审查。
  - 遗留：正式玩法里还没有能吃的东西（随身口粮没登记材料构成）；居民经 act 行动会推进全局时钟，要等活动记录；卷文勘误未写。

- [ ] ALIVE-1 居民内在行为 v1（分支 feat/alive1-npc-intrinsic-v1，从 4313dbe50 切出；方案 msg_1e232da545f1，李白 12-01 批复 Q1–Q5、L1–L3；只开 PR 不合并）
  - 坏消息：按体脂推算，753 人里只有 1 人不吃东西会在 30 天内饿死（中位 45.8 天），只看“活过 30 天”证明不了吃过饭；验收另加进食、饮水、睡眠事件、储备对照，以及不发粮推进超过 60 天的反例。
  - 批准出处：李白称 L1–L3 都在亮圳 11-30 11:05 与 19:56 的授权内，事后汇总报备。L1 按新规则改准 alive1-ingest 第 1、2、6 条和 s1-3a-act 菜单推算，不删断言、不放宽容差，另加超胃容量拒收断言；撞到别的测试先停报。
  - 待亮圳合入前核对：L3d（同处放下的货谁都能拿；新增同聚落步行 act_walk）是玩法改动，仓库里没找到授权先例，依据是李白这次的批复。
  - 不做：主动照护（另开卡）、装水容器放在家里（L2）、昼夜节律、烹饪。开局没有 4 岁以下的人，婴儿喂养未验证。
  - [x] 步1 活动底座：开始时试写再撤回，到期按当时状态落账；多人并行，同分钟按五段抽取键排序。新测试 6 项，相关旧测试 129 项全过，没改旧测试；改坏 4 处全部变红。活动存成 activities 的三条标量路径（不另加命名结构，按总纲 2.7 第 1 条只存权威状态差分）。
  - [x] 步2a 亏空结算到当刻、胃容量与排空：只有 alive1-ingest 第 1、2、6 条变红（L1 已批），按新规则改准，断言没删、1e-4 容差没动；新增 1b、2b。改坏 4 处全部变红（重复计那处一开始没测出来，补了 1b）。Boeckxstaens 原文只查到题录，毫升数标转引；水的排空改用 Mudie 三点折线，不用批复里的指数式。
  - [x] 步2b 睡眠与响应倾向：睡 1 小时还 1 小时，睡着时债照常累加，稳态成人每天睡 7 小时（有测试）；叫醒只看登记的档与致死点（李白 R2）；倾向区间 [0.3, 1]，下界是换算不是实测。death-scan 12a 名单加 sleep.mjs 并加严（李白 R1，称已核对 19:56 授权原文，待亮圳报备）。改坏 6 处全部变红，相关测试 84 项全过。睡眠恢复按总纲 4.1 第 3、4 条。
  - [x] 步3 步行、同处可取、当面移交、第 0 日口粮器具：235 处住处发燕麦 30806 件，另给居民住处 234 锅 468 罐。新测试 7 项（含带落点、不带落点的家户解散，§6.1 没复现，没改账本分流），改坏 10 处全部变红；相关测试 281 项，280 过，跳过 1 项是原有的。
  - 步3 改准的旧测试共 14 条，另有 L1 内 s1-3a-act 第 3、6、10 条（李白 12-01 逐条批，称均在亮圳 11-30 19:56 授权内，待报备）：vertical-slice-smoke 烟测；alive1-accept 2、alive1-ingest 1、alive1-stow 1、2、10、alive1-take 10、12、s2-h-holdings 2；feat-s2-l 3、7、9a；s2-l-ledger 2、10。没删断言，没放宽容差。
  - 人数口径：“753 人”= 已落地居民 752 人 + 化身；人物表另有 2 人住在还没落地的 loc_far_huancheng，不计。
  - [x] 步4 居民决策：按身体信号，从需要倒推下一步，按整套耗时算好处，成败记进本人记忆；只看随身的和自己家户放在住处的，与玩家共用 startActivity 和写者（不走菜单选槽，李白认可）。新增就地饮用 ingest.stock（C1 甲案，玩法改动，待报备）：每户 3 件容器，4 口之家的第 4 人曾全部渴死，79 户 79 人。新测试 7 项，改坏 10 处最终全部变红。
  - 步4 出过的错，都已修：向上取整平均浪费 55.5% 的粮，30 天口粮约 12 天吃光；去别处只算走路的时间，人在家和井之间来回空跑（第 15 天单日 363 秒）；村民吃掉码头那家的粮；入睡时的死亡被撤回；睡着、醒来没记事件。第一版修复也错过一次（每天 130–150 秒）。
  - 性能：每天约 50 秒降到约 12.6 秒，约 4 倍，没达到快一个量级的要求；玩家等一天也要这么久，会推进多天的测试都变慢，CI 时长待实测。再快要重构内核缓存，没做。§6.3 没有提速（单拍修前 114–117 毫秒、修后 119 毫秒）；created 仍按整体失效，因为状态行也可能有偏离值。
  - [ ] 步5 验收与 PR：PR #84（目标分支 feat/alive1-metabolism-base）。753 人 30 天 0 死亡，人人反复吃喝睡，每天守恒；水账容差由 2% 收紧：体重没变的 0.001%、变了的 0.05%（实测最大 0.00006%、0.025%，主因是未成年人长身体）。不发粮 63 天居民全部饿死；白石断水 7 天当地全部渴死。§6.2 已改；§6.1 没复现，只补回归。等 CI main 全绿（含端到端与 wire-cut）。
  - CI：首跑开局约 3.1 秒，超过亮圳定的 2.5 秒，已降到约 2.2 秒，验收线没动。第二次核心测试 498 项过 495、红 3，用时约 37 分钟。T1 alive1-actor-unlock 1、T2 alive1-ingest 1、T3 s2-n1-need 整拍对齐已按李白 12-01 批准改准（称在亮圳 11-30 19:56 授权内，待报备），没删断言，没放宽；本机逐条跑过。
  - 合入：李白定 #81、#84 暂不合入 master，另开性能卡（合并 master、压低单日耗时、main 回到 3–5 分钟），三卡达标一起合入。新写的旧卷引用已改指新总纲；5 行改动前就有的出处原样保留（李白批甲案），以后统一清理。总纲 2.5 十族原语、4.1 盈余转体脂与体重两处不一致已进后续路线，本卡不动。
  - 欠着：主动照护、家里存水、昼夜节律、烹饪、途中逐段位置、活动中断按进度结算、个体倾向的漂移；多吃的能量超出储备就不记（过量行未建）；儿童胃容量与若干文献只有转引或摘要；睡眠恢复的实现要与总纲 4.1 第 3、4 条逐条对齐。

- [ ] ALIVE-1 性能专项（分支 feat/alive1-perf-due-queue，从 d882c1378 切出；PR 指向 feat/alive1-npc-intrinsic-v1，不合并；目标单日 ≤ 2 秒）
  - 基线（南京云机，李白代跑，d882c1378）：第 1 天 14.4 秒、第 2 天 11.8 秒；状态摘要 99ebe5eb89a57c0c、d19afac196265575，改后须逐字相同。
  - [x] 步1 内核：缓存代号不重复、撤回后恢复原样；增量索引 stateIndex；到期队列（活动、决策时刻同用）。身体与状态缓存只随读到的实体作废。
  - [x] 步2 剖析另查出的：缓存键改按段查找；持有边索引改用 stateIndex（试写撤回曾让它反复整表重建）；静态读数经 worldMemo 只算一次；同一刻反复问的读数按整份状态代号复用；开始活动的试写并进同一笔事务（校验不减）。det-math 仍只按文本与整数换算。
  - [x] 步3 #84 两处瑕疵：stomach 说明与 PLAN 新增的旧卷引用改指总纲；到期当刻死亡报 E-ACT-CAPACITY，alive1-perf 第 5、5b 条回归。no-escape-scan 本机 4/4 过。
  - 结果（南京云机）：单日 14.4/11.8 秒 → 3.8/3.5 秒（约快 3.7 倍），两天状态与日志摘要逐字相同。30 天长测 1 分 58 秒，63 天不发粮 2 分 23 秒。没到 2 秒：剩余耗时分散，李白选乙，就此收口；修正来源声明依赖、成年体重与阶段有效时间窗另开卡。
  - [ ] 步4 开 PR（目标 feat/alive1-npc-intrinsic-v1，不合并），等 main 绿。

- [ ] PR #81 同步 origin/master（d94529509，含 #83/#85/#86/#87）合流卡（分支 feat/alive1-metabolism-base；李白 12-02 批甲：住处器具口粮走未物化储备、31 县补 ledgerHolder、6 处测试改准）
  - [x] 步1 合并 origin/master：文本冲突只有 s2-h-holdings 测试 2，取 master 版后按住处储备改准。
  - [x] 步2 住处口粮器具改从未物化储备划拨，不再在物化时铸新：第 0 日按物种三率客观上界（bodyMassKg 分布上端 × 生长曲线最大值 → 代谢曲线 × 最大阶段因子）存进县份额与外来者份额，物化时按真实身体实发，不够即走来源被窗口拒；31 个县级行补 ledgerHolder；代谢数据读不到的可扮演物种不预存落脚口粮。
  - [ ] 步3 本机核验、推送更新 PR #81，等 CI 结果报李白。

- [ ] FIX-AUDIT-6 盲审坐实的 6 处底层缺陷（分支 feat/fix-audit-6-bugs；依据：亮圳 11-30 23:52 批准、李白逐行复核清单）
  - [x] 第 1 步 内核三项（Sonnet）：装配 vocabIndex；复合值写入深校验；dim 缓存按实体失效、缓存格数有上界（memoMaxCells 65536，实测最多 11563 格）。rx 在写入口没有可读维度的作用域，仍只核是字符串。
  - [x] 第 2 步 传输三项（Sonnet）：下行协议对齐并启用回复校验；读档后存档路由读新局；读请求体按字节限长。
  - [x] 第 3 步 主会话读完 diff 并改了四处（外形错误码、rx 换写只走一遍、kindOf 只吞查不到、没设上限不数字节）；补跑时查出新建实体误拒可空 ref 的 null（path-handles 变红），已改规则并补测试；index.mjs 传旧 world 没变红，公开入口看不出，只能靠审查。
  - [x] 第 4 步 第一次提交被旧门禁拒了 4 项，改代码并登记 installMemoConstants 后通过，没动基线。合入 9746ef179（含 #72、#73）：memo.mjs 的 txTouch 自动合并后还是旧写法，已手工改成记 {top, sub}。
  - [x] 第 5 步 李白裁定 utf8Length 的调用者只加 router-caps.mjs；亮圳 2026-12-01 09:51 回「ok」，同意 s1-1a-kernel 补一行 color 词表数据，断言没动。
  - [x] 第 6 步 合并后 typecheck、5 条底线检查和相关测试都通过（83 个文件、562 条）；改坏 19 处，18 处变红，没变红的仍是 index.mjs 传旧 world。
  - [ ] 第 7 步 推送、开 PR，等不同模型族审查和 CI；不自行合并。
  - 遗留：kernel/save.mjs 在 #73 后直接用 utf8Length、base64ToBytes、utf8ToText，登记还只写 kernel/load/save.mjs，本卡没改。

- [ ] PLAY-1 无 AI 极简网页端第一阶段（分支 feat/play1-web-ui；只改前端、显示名与 ui_token 行标题）
  - [x] 步1 实查：天气、日照、地形、海拔、负重、步速早已随 view 下行，只是页面没画；拒绝的具体原因在 reportError 只留错误码时丢掉
  - [x] 步2 页面加环境读数、操作反馈、错误码中文提示、填写保留；没有显示名的持有按种类计数，不露 id
  - [x] 步3 _vocab.json 分区并行：李白裁定 C（msg_564e5658836e），只在 ui_token 族加 6 个 uitok_* 行标题，后合入的一方同步 master
  - [x] 步4 新增真浏览器测试 tests/e2e/play1-web-ui.test.mjs；逐项换开局选项开 89 局，57 局开成且无缺名，32 局因住处与出生地对不上被拒
  - [ ] 步5 本机验证、推送并开 PR（不合并），等不同模型族审查与 CI
  - 待后端补齐（PR #75 已合入；按裁定 C 本卡仍不碰 wire 与 rules）：拒绝的具体原因代号；账户落点（分清随身与住处存放）；持有物的模板与名字；体力与饥渴读数；住处候选按所选地点筛；存取与取用候选按位置筛；移动、买卖、做工练艺、休息的动作

### 待办登记（11-27 主会话5 并入，不阻当前卡）
- S2-GOV 不阻合：同步 master 的合并提交生成快照时只算第一父，合并后要多补一次快照提交（生成应含 MERGE_HEAD）；isolated-repo 两套重试参数（RM 与 REMOVE_RETRY）、退出钩子吞错；已合卡记账分支上回列在途；卷十二:544 引用旧第五节待勘误；产品原则 :28 tests/overfit-guard 已不存在、:31「更正」所指不清（待报亮圳）；K1126 出处只落在09de055ac:docs/卡档案/chore-s2-gov/开发.md。
- [x] chore/cloud-test 全量测试上云（非玩法卡；亮圳 11-27 23:28「立刻掐掉，让主会话以后全量都去云上跑」）：新 .github/workflows/cloud-test.yml 只手动触发、只读、只报告（推卡头到 ci-run/<卡>-<n> 后 gh workflow run cloud-test.yml -f ref=…），ci.yml 推送忽略 ci-run/**、PR 闸门不动；CLAUDE.md §5 运行位置改写；顺带修 master G-1 红（运行 46079982717：同一 HEAD 先生成后检查在真合并提交处必不同，G-1 改为恢复已提交快照再检查，生成器不改）。Sonnet 写、Haiku 出题、Opus 审一轮可合。不阻合：出题未断言 inputs.ref 不进 run 块、未反向断言 npm ci 不带 continue-on-error、cloud-test.test.mjs:3 注释称无 YAML 库与 package.json:28 不符；提交钩子 pre_commit 是否上云待亮圳拍板（李白 11-28 报）。
- 长生种设想（亮圳 11-26 12:27）改动稿与独立审查已出（主会话临时目录 longevity-*.md），待 Gemini 审与亮圳拍板 P1–P7。
- docs/问题.md 11-24 起停更，仍有效两条挪此：world/meta 未归档，见 docs/问题.md:4；卷文出处待判 5 处，见 docs/问题.md:25–:30。
- S1-4 不阻合：holdings 模板 id 无公共读入口（kernel/dimensions.mjs rowId 私有），待开公共 templateOf 后补 self.holdings.template 与显示名；client/ CJK 字面量门禁 S29-1 未落（item_ledger 未登卷二十九），卷二十九转录卡启用；bootstrap 唯一碰宿主全局仅审卡人工核；self.accounts 去批次键后同资源多行无法区分；envelopeDropped/stale 两条提示未用；数字框非整数由服务端拒收；卷二十九 停报项记 :225 过渡。
- 兽裔开关（李白 11-27 认可 S1-3d Q3）：allowBeastkin 与 9 条兽裔/远族来历 gate 未挪；第一个兽裔物种行入表的卡同时做「9 条 gate 置空 + 种族侧组件词条 gate 由 catalog 通用读」。
- S1-3d 审卡核旧验收 9 个文件「只改前提、不降门槛」，逐条写明（李白 11-27）。
- S1-3d 可扮演判据直读物种数据表行，运行期新建物种行（state 内）读不到，待运行期建物种的卡改经公共读入口。
- S1-3c 不阻合：卷二:346 drawByKey 签名与落点 rules/gen 勘误；state-owners kernelApi 三行与 scanclasses 四处仍引旧树 kernel/sample.mjs、kernel/handles/keys.mjs 一次清理；kernel-constants.json prngHexDigits 补 basis；person.mjs attributes 部分键不补齐口径待定。
- S2-0a/0b 不阻合：terminate.mjs 直读 state.terminated 与卷二:585 读者限定冲突需勘误；markDayField 待提公共部件；relMaturity 负值；mind/beast 与 sapient 类别未互核。
- S1-3a 不阻合：化身靠模板行 origin 派生会误算用来历模板建的 NPC，待 S2-H 席位边；bg_beast_exile 出生地限制未做；§4.7 派生项（语言/熟人/传闻）未做。
- 门禁：V-2.b（anyType 9 条）另立修门禁卡；S12-3 全卷登记卡（48 条孤儿、5 条无类别、卷十二 §2.4 对照表补 S12-8/9/10）后 S12-3 升必过；门禁封口 A 合并自身改动按文件粗算致合并角色同步 master 被拒，后续改按块 combined diff；card-archive.mjs 字段名与正则宜进规矩键值行；call_edge 豁免面宜进现行有效裁定.json。
- S1-1c 后续：index.mjs 点名 digest-exclude.json（未登 registry.json）；closeInputs 返回 Map 宜冻结；state-owners.json declareInputs 预登残留；part_by_unit 未消费 unitOfPath。


### 勘误（主会话 11-26）
- PR #26–#31 六个合入提交（7585a06ac、edaf4d8b1、db0d3935a、24e7e3a4e、5b9e113f8、f2b51314e）的合入说明误复用 PR #25 正文，末尾「卡分支：feat/s1-1b2」错标，应分别为 feat/s1-1c、chore/gate-seal-b、feat/s1-2a、feat/s1-2b、chore/gate-seal-a、chore/gate-seal-c；f2b51314e 因门禁封口 A 新规则在 master CI 卡档案检查红（run 45858782673）。历史不改写，此后每张 PR 现写合入说明（李白 11-26 同意）。

## 长局热路径提速（分支 feat/perf-long-run-hotpath，李白 12-03 选 A；零行为改变；每步实测净提速不到 3–5% 即撤）

- [x] 步0 改前基线（693c92763）：35 天 134.8 秒、await 28.75 天 104.8 秒、30 天带化身 66.3 秒；逐日 state/事件流/saveDigest 指纹已录。
- [x] 步1 静态读数直查：35 天 134.8→126.5 秒（-6.2%），await 104.8→100.6 秒（-4.0%），指纹逐字一致。
- [x] 步2 ratesOf 精确失效（来源 token + 整数年龄窗）：35 天 126.5→118.9 秒（-6.0%），await 100.6→91.8 秒（-8.8%），指纹一致。
- [x] 步3 状态派生同值沿用：只快 1.4–1.9%，低于门槛，已撤。
- [x] 步4 账户串解析缓存：交替两遍均值约 -3%、在噪声边缘且缓存随长局无限增长，已撤。
- [ ] 步5 指纹复核一致（35 天 116.5 秒 -13.6%，await 90.9 秒 -13.2%，30 天化身 58.5 秒 -11.8%）；开 PR、盯 CI main 绿。

## 城镇日常生计与初级资源再生（分支 feat/town-livelihood-regen，李白 12-06 线 2 裁定）

- 机制：① 野生存量（薪柴）逻辑斯蒂再生，逐日按 season 的 growth 曲线折（一年之和 = rules.growth.wild 的年增长率），承载量 = 开局装满量，存量取到 0 后永不再生（总纲 G-09）；② 农田作物按 growth 折的日积温累积，达成熟积温当日整季入账，成熟后才能收割，入冬休眠、次年再播，账上最多一季产量；开局按开局季节定初始进度；③ 零技能直取：work-mind 的备货赶集在本聚落堆上直接取成品（柴、陶土、熟粮），工钱仍是买主出价，不设工价；④ 来源 src_regrow、事由 verb_grow，守恒照核；生长记录 growth.<地点> 进 saveDigest。代码：rules/place/regrowth.mjs；参数：world/rules/tables/growth.json（暂定·待试玩标定，出处待核）。
- 阶段性简化（总纲 1.3.3）：① 粮田与林野暂作无主公地，退场里程碑 = 地权落地（持有关系接上地块）；② 不扣土壤肥力、不模拟播种与田间管理，退场里程碑 = 总纲 4.4 立体格肥力账落地；③ 作物发育与野生再生只读 season.growth（出处 _vocab.json season 词表，太原 1991–2020，growth 已含 ≥5℃ 积温；warmth 同源不叠加，wetness 无土壤水分账本），退场条件 = envTemp 与土壤含水量账本建成（总纲 4.4 第 1 条）；④ 开局回溯在 at>=0 截断（春分开局进度 0 客观正确），退场条件 = 开局历史预跑（总纲 8.3 historyYears>0）或 time_env 支持负分钟；⑤ 没熟或收光的田居民按真值看得见、不去，退场条件 = state.knowing 主观知情库与 observer 投影落地（总纲 6.1、阶段三、G-08）。
- 已知后果（实跑数据待补）：开局即春分，首季粮约第 4 个月才熟；开局 30 天口粮之后到成熟前的缺口，由其他野生食源（鱼、野菜；未接入）补，本单不凑参数。白石镇与 wt 无粮田，要向有田的村子买粮（城乡分工，不造田）。

## 长局与扩图基础设施加固（分支 feat/longrun-infra，PR #128，12-06 盲审 Q2-1、Q2-7，李白裁定甲）

- 机制：Q2-7 区域划分生长堆改双数组 (d², 次序号) 字典序、区域烘焙按格空间 w 分派；Q2-1 输入永久保留、派生事件按段封存加链式摘要、按 rules.saveLayout.logWindowEntries 裁去旧段正文、存档摘要改各片摘要的摘要。
- 阶段性简化（总纲 1.3.3）：① 地表格空间暂取号最小的那个（rules/place/heightfield.mjs#bakeHeightfield 的 regions.spaces[0]），高度场只建它，其余格空间（地下、室内）的地表高、层号、地类一律 null；原因 = 当前只有单一地表格空间；退场条件 = 阶段 4a 立体格、多空间立卡时改由 gridSpaces 数据显式声明地表空间并拆掉 spaces[0]，按格空间各建地形；② 超限导出包仍 gzip（kernel/save.mjs#packExport），退场条件 = 分片流式导出导入落地，或实测整包稳定小于 rules.host.saveImportMaxBytes。
- 后续小收口（PR #128 第 1 轮审查建议，李白裁定不在本单做）：① 「地表 = 号最小的格空间」改由 world/ontology/dimensions/place.json 的 gridSpaces 行声明（冲突敏感文件，串行改）；② caps.bakes.grid 统一只收数组（需改约 28 个测试的 caps 写法，含 4 个验收目录，按 CLAUDE.md §4.2 须审批；李白裁定维持现状），现由 rules/load/mount.mjs 入口规整成数组、bakeRegions 只收数组。

## 居民回家放下锅罐与盛水容器（分支 fix/home-stow-vessels，李白线 11 裁定）

- 机制：装载按「持有人 + 随身或某地点」算（方案 A，不加状态）；stow 放下、拿起容器时同一事务带走它盛的水（拿起容器只带装载次序分给它的那份水）；单拿地上的水须随身装得下；赶路前身上的水撑得到回来就直接走，否则先提家里盛着水的容器（李白线 11 修复裁定，依云机 15 天与 90 天对照）；居民在自己住处、定下去睡或没事可做时放下随身容器，有家户的归家户。
- 阶段性简化（总纲 1.3.3）：内容物与容器没有固定绑定，哪件盛着什么由装载次序现算；原因：卷三乙 K-2 装载边未建；退场条件：K-2 容器与内容物的显式装载边落地。居民放下这一步即时记账（同归户 bringHome），没事可做的另占 rules.social.stow.minutes × 件数；退场条件：归户与放下并成一个计时活动。
- [x] 步1 摸底与裁定；[x] 步2 实现与单测；[x] 步3 受影响测试与门禁：本机停跑改走 CI，旧用例按裁定改前提，CI main 绿；[x] 步4 PR #132、云机 90 天 11/11、陶罐前 45 天日均 1.11、水成交 0、破坏补丁 7 个全红；[x] 步5 第 1 轮盲审退修（类型强转、同屋的人正伸手拿的账户让开、碰面前提收紧）；[ ] 步6 第 2 轮送审与云机复测。

## 交易与长活动完整性专修（分支 fix/trade-activity-integrity，李白 12-08 裁定，12-07 盲审 Q1-2/3/4）

- 机制：「能不能当面交出手」只在 trade.mjs#requireHandOver 一处判（没放下、单件不挂持有边、容器没装着取来的东西），成交、挂单、续期、应单预判同用；居民拿主意时提交的事务事件由内核 collectEvents 按提交次序收齐落簿；取用的出门时限只在开工时查。
- 阶段性简化（总纲 1.3.3）：挂着持有边的逐件物暂不能挂单转手；原因：持有边随成交一并转手的机制未建；退场条件：该机制落地。
- 另案：做工到期少料按现有料做得出的最多批数结算，并入线 9 收口阶段；步行逐段位置另案。
- 备注：线 6 合入后清掉 mind.mjs、trade-mind.mjs 里调度已不读的 events 手传数组与 decide 返回值。
- [x] 步1 摸底与裁定；[x] 步2 实现与单测（本机不跑，走 CI）；[ ] 步3 CI main 绿；[ ] 步4 云机复测与破坏补丁；[ ] 步5 盲审。

## 主观知情库 state.knowing 最小闭环（分支 feat/knowing-min-loop，李白 12-07 线 6 裁定，亮圳 a 方案一）

- [x] 步1 offers.mjs 收「open 且未到期」为一个共用函数，trade-mind / work-mind 各处改调；行为不变。
- [x] 步2 rules/social/knowing.mjs 唯一写者 + knowing.json 遗忘参数 + state-owners 分片；落位即记（placed）、拿主意补记、读时惰性遗忘、睡下清扫。
- [x] 步3 minds.known/demand/supply/orders/stall 全量迁入 knowing 后删除；拆 isCropPlot / drawnVisible / drawnHidden 直读旁路。
- [x] 步4 拆同户 8 处心灵感应：家户视图 = 本人自知 + 同在家时当面可见 + 知情库里家人碰面转述与离家前所见。
- [x] 步5 转述（同住家人在家碰面、当面成交双方，原样）；jobStands 远读改知情；玩家开局先验与菜单可见集、要约候选、目的地改经知情库；priceBeliefs 读口。
- [ ] 步6 改旧测试、补破坏用例与 G-08 孪生世界反证；耗时对照与 90 天长跑；开 PR 盯 CI。

## 历史出处索引

历史资料按清理前提交 09de055ac 查原文，目录为[旧卷和须知](https://github.com/Liangzhen-Chen/infinite-world/tree/09de055ac4899b2f16cc7300d28baf07afaa8c49/docs/%E7%BB%9F%E4%B8%80%E5%BA%95%E5%B1%82%E8%AE%BE%E8%AE%A1)、[旧卡文和收据](https://github.com/Liangzhen-Chen/infinite-world/tree/09de055ac4899b2f16cc7300d28baf07afaa8c49/docs/%E5%8D%A1%E6%A1%A3%E6%A1%88)、[Gemini 旧稿](https://github.com/Liangzhen-Chen/infinite-world/tree/09de055ac4899b2f16cc7300d28baf07afaa8c49/docs/gemini)、[旧审查登记](https://github.com/Liangzhen-Chen/infinite-world/tree/09de055ac4899b2f16cc7300d28baf07afaa8c49/docs/%E5%AE%A1%E6%9F%A5)。冻结卷中的卷号和须知按该版本目录解析。旧卡状态中的收据路径也在该版本解析，状态快照仍读取现有的 state.json。
