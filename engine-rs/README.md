# 单县常驻进程

GitHub Actions 先运行 `offline/day0.mjs`，再构建 Rust 程序。宿主通过 `IF_ENGINE=rust` 选择新进程，未指定时继续使用原有引擎。快照依赖当前检出的全套世界文件，文件名和内容按字节计入摘要。换世界数据或切换换行格式后都要重新生成。

## 创世核查记录

Actions 50435404271 在 `offline/county.mjs:140` 把没有足迹的地下储量单元交给了 `zone.mjs:139`。导出器现在按烘焙的区域和建筑足迹判断可落点，储量仍经设施的 accessStock 引用。

Actions 50435522789 在 `offline/county.mjs:166` 预先计算全部物品模板的盛装能力，触发 `resource-field.mjs:596` 对未持有容器缺少承重数据的拒绝。导出器保留显式 unknown，取用时依持有人的真实容器检查该项。
