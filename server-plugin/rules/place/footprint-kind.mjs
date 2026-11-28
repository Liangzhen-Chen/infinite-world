// 足迹种类的判据（卷五 §4.1 规则 2 :461；旧零件 legacy-server 的 kernel/footprint-kind.mjs 改后搬入，S2-G4a 草案 §4.4）。
// 唯一一处：区域划分（region-plan.mjs）从这里取，不各写一遍。只看组件类，不看 id、不看显示名；
// 组件类代号不写在代码里，由调用方经规则表句柄 rules.gen.roleFacility、roleZone、roleVolume 交入（同 footprint.mjs 读 roleFacility 的做法）。
// 层根（开格空间的行）按格空间表 gridSpaces 的 root 认，不在这里判。

// 值不带前缀：region、building、room、volume，依次是区域、建筑、房间、体积足迹（卷二 §1.9 代码内封闭枚举 footprint_kind）。
export const FOOTPRINT_KIND = Object.freeze({ region: 'region', building: 'building', room: 'room', volume: 'volume' });

/** @typedef {{facility: string, zone: string, volume: string}} FootprintRoles 三种非区域足迹所认的组件类代号（规则表句柄的值） */

/**
 * 足迹种类（卷五 §4.1 规则 2，次序固定）：挂建筑组件类的是建筑；挂房间组件类且有挂建筑组件类的祖先的是房间；挂体积组件类的是体积；其余各行是区域足迹。
 * @param {ReadonlySet<string>} classes 本行组件类全集 @param {Iterable<ReadonlySet<string>>} ancestorClassSets 各祖先的组件类全集 @param {FootprintRoles} roles
 * @returns {string} FOOTPRINT_KIND 之一
 */
export function footprintKindOf(classes, ancestorClassSets, roles) {
  if (classes.has(roles.facility)) return FOOTPRINT_KIND.building;
  if (classes.has(roles.zone)) {
    for (const a of ancestorClassSets) if (a.has(roles.facility)) return FOOTPRINT_KIND.room;
  }
  if (classes.has(roles.volume)) return FOOTPRINT_KIND.volume;
  return FOOTPRINT_KIND.region;
}

/**
 * 本行是不是区域足迹（卷五 §4.1 规则 2 的末项「其余各行」）：区域划分只给这样的子行划格。足迹种类的比较只在本文件。
 * @param {ReadonlySet<string>} classes @param {Iterable<ReadonlySet<string>>} ancestorClassSets @param {FootprintRoles} roles @returns {boolean}
 */
export const isRegionFootprint = (classes, ancestorClassSets, roles) => footprintKindOf(classes, ancestorClassSets, roles) === FOOTPRINT_KIND.region;
