# 单县 Rust 引擎

宿主在未设置 `IF_ENGINE` 时沿用 JS。选择 `IF_ENGINE=rust` 后，`tools/host/serve.mjs` 只挂载网页资源、协议校验和 `bridge.mjs`。桥接层启动一个 `engine-rs/target/release/county` 子进程，Windows 上使用对应的 `.exe`。宿主按 `ready` 给出的地址提供原网页。

## 构建与创世

独立的 [County Rust 工作流](../.github/workflows/county-rust.yml) 从同一次检出安装仓库依赖。它在本目录执行 `node offline/day0.mjs`，再用 `cargo build --release --locked` 构建常驻进程。离线生成器调用冻结的 JS 创世器，读取真实居民、账户和规则表，输出 `target/day0/manifest.json` 与 `state.json`。生成物和二进制一起部署，须与同次检出的 `world/` 配套。路径和内容均按字节计算摘要，世界数据或换行格式变化后需要重新生成。

桥接层按行传输 JSON-RPC 2.0，每次只发一帧，依请求编号核对响应。子进程的三个位置参数依次是世界目录、创世快照目录和存档根目录。`createSession` 读取并核对版本、种子和摘要。`snapshot` 读取界面，`act` 提交菜单操作或存取档请求，`step` 按分钟推进。后三者均由 Rust 独立处理。标准输出只写响应，诊断写入标准错误。管道关闭或进程结束会拒绝未完成的请求，以免重复提交已经生效的动作。

## 存档与验收

存档写到 `IF_SAVE_ROOT` 下的 `county/` 子目录。普通档从开局按序复演输入并核对完整编码。异常推进时保留当刻已经结清的结果，记录停机快照。读档核对该快照的角色、调度和账目约束，随后只复演停机之后的输入。摘要用于检测损坏，不能证明文件来自可信发布者。

`tests/protocol.mjs` 在开局和首次界面响应完成之后开始计时，到单次整日 `step` 的响应返回时结束。计时包含桥接和进程通信，不含创世、编译、截图或存读。人日耗时取总微秒数除以开局居民与受控角色总数。按分钟对账、冻结 JS 规则对照和网页 HTTP 操作各自独立于计时。

## 创世核查记录

Actions 50435404271 在 `offline/county.mjs:140` 把没有足迹的地下储量单元交给了 `zone.mjs:139`。导出器现在按烘焙的区域和建筑足迹判断可落点，储量仍经设施的 accessStock 引用。

Actions 50435522789 在 `offline/county.mjs:166` 预先计算全部物品模板的盛装能力，触发 `resource-field.mjs:596` 对未持有容器缺少承重数据的拒绝。导出器保留显式 unknown，取用时依持有人的真实容器检查该项。
