import type { LayoutBounds, Portal, SceneLayout, TriggerZone } from './layout';

export interface MinimapExtent {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MinimapModel {
  /** 正方形范围（带留白），保证圆形小地图不变形。 */
  extent: MinimapExtent;
  buildings: { id: string; bounds: LayoutBounds }[];
  portals: Portal[];
  triggerZones: TriggerZone[];
  spawn: { x: number; z: number };
}

function includeBounds(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  bounds: LayoutBounds,
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  return {
    minX: Math.min(minX, bounds.minX),
    maxX: Math.max(maxX, bounds.maxX),
    minZ: Math.min(minZ, bounds.minZ),
    maxZ: Math.max(maxZ, bounds.maxZ),
  };
}

/**
 * 由后端布局生成小地图数据：不手写第二套坐标，范围取出生点、建筑、碰撞体、
 * 触发区与门户的并集并裁成正方形（含留白）。
 */
export function buildMinimapModel(layout: SceneLayout, margin = 4): MinimapModel {
  let minX = layout.spawn.x;
  let maxX = layout.spawn.x;
  let minZ = layout.spawn.z;
  let maxZ = layout.spawn.z;
  for (const box of [...layout.geometry.buildings, ...layout.geometry.colliders]) {
    ({ minX, maxX, minZ, maxZ } = includeBounds(minX, maxX, minZ, maxZ, box.bounds));
  }
  for (const zone of layout.triggerZones) {
    ({ minX, maxX, minZ, maxZ } = includeBounds(minX, maxX, minZ, maxZ, zone.bounds));
  }
  for (const portal of layout.portals ?? []) {
    ({ minX, maxX, minZ, maxZ } = includeBounds(minX, maxX, minZ, maxZ, portal.bounds));
  }
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  const half = Math.max(maxX - minX, maxZ - minZ) / 2 + margin;
  return {
    extent: {
      minX: centerX - half,
      maxX: centerX + half,
      minZ: centerZ - half,
      maxZ: centerZ + half,
    },
    buildings: layout.geometry.buildings.map((box) => ({
      id: box.id,
      bounds: box.bounds,
    })),
    portals: layout.portals ?? [],
    triggerZones: layout.triggerZones,
    spawn: { x: layout.spawn.x, z: layout.spawn.z },
  };
}

/** 将世界 XZ 投影到正方形 SVG 坐标（输出 [0, size]）。 */
export function projectToMinimap(
  extent: MinimapExtent,
  x: number,
  z: number,
  size = 120,
): { x: number; y: number } {
  const width = Math.max(extent.maxX - extent.minX, 0.0001);
  const height = Math.max(extent.maxZ - extent.minZ, 0.0001);
  return {
    x: ((x - extent.minX) / width) * size,
    y: ((z - extent.minZ) / height) * size,
  };
}

export interface MinimapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function projectBounds(
  extent: MinimapExtent,
  bounds: LayoutBounds,
  size = 120,
): MinimapRect {
  const topLeft = projectToMinimap(extent, bounds.minX, bounds.minZ, size);
  const bottomRight = projectToMinimap(extent, bounds.maxX, bounds.maxZ, size);
  return {
    x: topLeft.x,
    y: topLeft.y,
    width: Math.max(bottomRight.x - topLeft.x, 0.5),
    height: Math.max(bottomRight.y - topLeft.y, 0.5),
  };
}

/** 玩家箭头顶点（XZ 朝向 = 相机前进方向 (-sin yaw, -cos yaw)）。 */
export function minimapPlayerPoints(
  extent: MinimapExtent,
  player: { x: number; z: number; yaw: number },
  size = 120,
): string {
  const point = projectToMinimap(extent, player.x, player.z, size);
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  const rx = -fz;
  const rz = fx;
  const tip = { x: point.x + fx * 7, y: point.y + fz * 7 };
  const baseLeft = { x: point.x - fx * 4 - rx * 3.6, y: point.y - fz * 4 - rz * 3.6 };
  const baseRight = { x: point.x - fx * 4 + rx * 3.6, y: point.y - fz * 4 + rz * 3.6 };
  return [tip, baseLeft, baseRight]
    .map((item) => `${item.x.toFixed(2)},${item.y.toFixed(2)}`)
    .join(' ');
}

/** 建筑可读名称（按布局 id 映射）；未知 id 回退为原 id。 */
const BUILDING_LABELS: Record<string, string> = {
  bld_campus_library: '图书馆楼',
  bld_campus_old_building: '旧教学楼',
  bld_campus_rooftop_wing: '天台翼楼',
  bld_campus_notice_board: '校园公告栏',
  lib_shelf_west: '西侧书架',
  lib_shelf_east: '东侧书架',
  lib_reading_table: '阅览桌',
  lib_counter: '借阅台',
  lib_notice_board: '公告栏',
  bld_blackboard_wall: '黑板墙',
  bld_podium: '讲台',
  bld_lockers: '储物柜',
  bld_desk_row_west: '课桌（西）',
  bld_desk_row_east: '课桌（东）',
  roof_water_tank: '水箱',
  roof_parapet_west: '西侧围栏',
  roof_parapet_east: '东侧围栏',
  roof_parapet_north: '北侧围栏',
  roof_fence: '围栏缺口',
  roof_vent: '通风口',
};

export function buildingLabel(id: string): string {
  return BUILDING_LABELS[id] ?? id;
}
