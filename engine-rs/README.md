# 单县 Rust 引擎

宿主未设置 `IF_ENGINE` 时默认启动 Rust。显式设置 `IF_ENGINE=js` 可回到原有 JS 宿主和菜单页面。启动 Rust 时，`tools/host/serve.mjs` 只挂载网页资源、协议校验和 `bridge.mjs`。桥接层启动一个 `engine-rs/target/release/county` 子进程，Windows 上使用对应的 `.exe`。宿主按 `ready` 给出的地址提供桌面街景。首次启动前需要下述同版创世数据和可执行文件。

## 构建与创世

独立的 [County Rust 工作流](../.github/workflows/county-rust.yml) 从同一次检出安装仓库依赖。它在本目录执行 `node offline/day0.mjs`，再用 `cargo build --release --locked` 构建常驻进程。离线生成器调用冻结的 JS 创世器，读取真实居民、账户和规则表，输出 `target/day0/manifest.json` 与 `state.json`。生成物和二进制一起部署，须与同次检出的 `world/` 配套。路径和内容均按字节计算摘要，世界数据或换行格式变化后需要重新生成。

桥接层按行传输 JSON-RPC 2.0，每次只发一帧，依请求编号核对响应。子进程的三个位置参数依次是世界目录、创世快照目录和存档根目录。`createSession` 读取并核对版本、种子和摘要。`snapshot` 读取界面，`act` 提交菜单操作或存取档请求，`step` 按分钟推进。后三者均由 Rust 独立处理。标准输出只写响应，诊断写入标准错误。管道关闭或进程结束会拒绝未完成的请求，以免重复提交已经生效的动作。

## 地图与移动

网页依照 `visual` 启用桌面。普通查看只返回当前可见场景和已知地理，请求 `panel=county` 时另附县域静态地表。途中不显示出发地的居民、地面库存或报价。街景点地在同一条行走动作上提交 `cell`，每次沿可通行格走到目标或下一整分钟。短步即时落位，已走的不足一分钟部分按距离与当时步速的比值留在角色存档中。转向、松键和读档保留零头，换步速时按新步速折算。按地点赶路时，`leg` 只限制本次推进量，下一段继续原活动，`stop` 复用途中落脚规则。读档后由同一个活动恢复进度。

PR 的 County Rust 复用已构建的宿主，自动验证默认开局、连续步行、三层地图、交易与读档。手动勾选 `capture_browser` 可另起无引擎覆盖的真实宿主。Chrome 沿网页操作并把画面、动作回执和控制台错误收在 `street-play` 工件。

## 存档与验收

存档写到 `IF_SAVE_ROOT` 下的 `county/` 子目录。读档直接解析当刻状态。先检查版本、摘要、受控席位、角色属性与调度约束，按出身清单核对库存去向，再从角色和批次重建地点、唤醒与地面索引。普通档和停机档共用这一条路径。存档保留一个世界日的逐分钟输入条数另加一次建人输入，异常事件最多保留一个世界日的分钟数。窗口滚动不重置 stateSeq。摘要用于检测损坏，不能证明文件来自可信发布者。

`tests/protocol.mjs` 在开局和首次界面响应完成之后开始计时，到单次整日 `step` 的响应返回时结束。计时包含桥接和进程通信，不含创世、编译、截图或存读。人日耗时取总微秒数除以开局居民与受控角色总数。按分钟对账、冻结 JS 规则对照和网页 HTTP 操作各自独立于计时。

## 创世核查记录

Actions 50435404271 在 `offline/county.mjs:140` 把没有足迹的地下储量单元交给了 `zone.mjs:139`。导出器现在按烘焙的区域和建筑足迹判断可落点，储量仍经设施的 accessStock 引用。

Actions 50435522789 在 `offline/county.mjs:166` 预先计算全部物品模板的盛装能力，触发 `resource-field.mjs:596` 对未持有容器缺少承重数据的拒绝。导出器保留显式 unknown，取用时依持有人的真实容器检查该项。

## 裁定与退场条件

按总纲 1.3.3 和 12 月 19 日裁定，当前单县创世依赖冻结 JS。每个合法出身和住处在离线阶段先解析持有边与真实落点，再用 provisionHome 发放物资。首组 templates 和 avatar 仅供原离线检查使用，运行时由完整选择查 births。等原生创世实现并逐项通过开局对照后撤掉离线依赖及兼容字段。开局菜单不变，宿主可用 IF_RESIDENT 指定普通居民。stdio 的 createSession 也接受非空且无重复的 seats 列表，多席位的 snapshot、act 在外层参数指定 seat。席位无自主唤醒，step 共用同一时钟。宿主负责绑定主体，网页不能提交席位参数。待前端有多主体选择与授权协议，再退掉宿主绑定方式。

本人存放物按冻结 holdingsKnown，脚下逐批实见，异地按资源和用途合计，只用仍记得的数与当时的时间。居民暂时失去住处时，按 #152 R3 用当前合法落脚处定位工作聚落。创世尚不为无住处的人建心智，待流浪居民接入后用实际生成入口覆盖该边界。

推进中规则返回的预期错误按 #152 隔离处理，保留其他人在同一分钟已落账的成果和后续唤醒。只有推进确实停机才返回 `E-WIRE-REPLY`。查看时发生 panic 可以重试。写入期间一旦发生 panic，哪怕出错的是居民，后台也会销毁本局可变状态并返回 `E-ENGINE-FAULT`。此时整局停机，只有通过校验的旧存档能恢复进度。

常驻进程失联后，桥接层拒绝未确认请求并保持关闭，查看和写入都返回 `E-ENGINE-LOST`。刷新网页不会重建世界，也不会重放请求。请明确读取旧存档。没有存档时，关闭游戏后台再启动，重新开局。桥接层也接受从开局界面明确提交的新建角色请求。

## 云机复现

由李白在 Linux 云机从冻结检出执行。先在根目录安装依赖，再在本目录运行下列命令。常规 Actions 不运行长跑或破坏构建。

```sh
npm ci --prefix ..
node offline/day0.mjs
cargo build --release --locked
IF_ENGINE=rust node offline/cloud.mjs --through-day 10 2>&1
IF_ENGINE=rust node offline/cloud.mjs --days 30 2>&1
node offline/order.mjs
cargo test --locked --release --lib session::review -- --show-output
node offline/panic-cloud.mjs
node offline/recovery.mjs
node offline/birth.mjs
node offline/play.mjs
node offline/market.mjs
```

日历口径单列第 0 日，再计第 1 至 10 日，覆盖第 5 和第 10 日的开市时刻。30 日口径自开局累计 30 个整日。标准错误中 COUNTY 各段按 from 和 to 对应计时行，work、craft 在开工时计数，post、counter 和 accept 在挂单、还价及双腿成交成功时计数。没有发生就报零。读档计时包括读取、核验、重建和往返通信。panic-cloud 在新临时目录编译仅首次菜单抛错的版本。review 测试分别覆盖背满后的固体采集、同户在制作期间吃掉原料、普通居民席位和接单制造。定向触发的场景与自然推进分开报告。
