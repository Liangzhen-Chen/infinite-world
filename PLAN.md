# 做工练艺 v1（feat/play1-work-skill-v1）

李白 12-02 拍板：Q1 甲（设施自带工具）、Q2 新增 craft 原语、Q3 乙（不接代谢）、Q4 不接打水、Q5 曲线 design_spec 无日上限。

- [x] 1. 只读摸底并提报方案（msg_18b9fbcd077f），李白已拍板。
- [x] 2. 零冲突部分：facility_type.tools 列与共用灶房石臼；recipe.json 舂燕麦全麦粉一行；crafting.json masteryTimeCurve、skillYieldCurve；skill.json practiceCurve；skill.mjs 练习写入口 + rules/skill/learn.mjs 写者；rules/item/craft.mjs 写者；纯引擎单测。结果：数据与 skill.mjs 写入口、learn.mjs、craft.mjs、skill 域 manifest 已写，typecheck 与 guard 过；learn 单测待 primitives.json 修 difficulty 参数后才能跑（内核不认对象型参数规格）。
- [ ] 3. 等 PR #99 合入，merge origin/master。
- [ ] 4. 共享表：primitives.json 加 craft；_vocab（src/sink/verb、lsrc_practice.gapCurve）；_effects eff_craft；core.json act_craft 与 skillGain 接线；state-owners 分片登记写者；菜单测试补独立推算。
- [ ] 5. 本机检查（typecheck、本域单测、no-escape、快照 --check），推分支开 PR。
