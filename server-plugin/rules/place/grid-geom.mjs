// 格子几何的唯一出处（卷五 :492 四邻划分；旧零件 legacy-server 的 kernel/grid-geom.mjs 搬入，S2-G4a 草案 §4.4）。
// 本卡只搬区域划分要用的四邻方向表；八邻、距离平方、两组区格相接随用到它们的卡（G4b 路网栅格化）再搬，不留无人用的导出。
// 纯常量，不读引擎与状态，不 import 别的模块。

/** 四邻接方向（东、西、北、南，次序固定；各处遍历次序与确定性相关，不得各自重排）。 */
export const NEIGHBORS_4 = Object.freeze([Object.freeze([1, 0]), Object.freeze([-1, 0]), Object.freeze([0, 1]), Object.freeze([0, -1])]);
