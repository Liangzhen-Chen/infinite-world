## 机读键（每行「- 键：值」；规矩正文只在 CLAUDE.md）

### 三方模型族（tools/accept/lib/model-family.mjs 读，dispatch.mjs 派前 --role 核用）
- 三方小节：派卡.md/三方标识
- 三方角色：写码、出题、审卡
- 三方角色字段：角色
- 三方模型字段：模型
- 三方标识字段：标识

### 交接文件 docs/卡档案/<卡>/state.json（CLAUDE.md 四节，主会话交接用）
- 交接文件：state.json
- 交接文件必填键：card、phase、updatedAt、branches、parties、ci、failCount、blocker、nextAction
- 交接文件阶段取值：design、dispatched、review_r1、review_r2、review_r3、pr、merged
- 交接文件角色键：写码=code、出题=test、审卡=review
