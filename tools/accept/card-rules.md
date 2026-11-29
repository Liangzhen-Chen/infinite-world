## 五、卡档案与三方键值（键值行，每行一条；读者见各段说明）
- 档案目录：docs/卡档案/

目录名取分支名，其中 / 换成 -（例：分支 ds/x 的档案在 docs/卡档案/ds-x/）。

### 五.1 三方模型族（tools/accept/lib/model-family.mjs 读，dispatch.mjs 派前 --role 核用）
- 三方小节：派卡.md/三方标识
- 三方角色：写码、出题、审卡
- 三方角色字段：角色
- 三方模型字段：模型
- 三方标识字段：标识

### 五.2 交接文件 state.json（CLAUDE.md §1 主会话交接用，人读）
- 交接文件：state.json
- 交接文件必填键：card、phase、updatedAt、branches、parties、ci、failCount、blocker、nextAction
- 交接文件阶段取值：design、dispatched、review_r1、review_r2、review_r3、pr、merged
- 交接文件角色键：写码=code、出题=test、审卡=review
