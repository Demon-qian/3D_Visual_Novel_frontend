import { PLAYER_HEIGHT, type TriggerZone } from './layout';

export interface PlayerPosition {
  x: number;
  y: number;
  z: number;
}

/** 玩家脚印中心是否落在触发区内（XZ 包含边界，Y 与身体区间相交）。 */
export function isInsideZone(
  zone: TriggerZone,
  position: PlayerPosition,
  height: number = PLAYER_HEIGHT,
): boolean {
  const bounds = zone.bounds;
  return (
    position.x >= bounds.minX &&
    position.x <= bounds.maxX &&
    position.z >= bounds.minZ &&
    position.z <= bounds.maxZ &&
    position.y < bounds.maxY &&
    position.y + height > bounds.minY
  );
}

/** 返回玩家当前所在触发区；不在任何区内返回 null。 */
export function findActiveZone(
  zones: readonly TriggerZone[],
  position: PlayerPosition,
  height: number = PLAYER_HEIGHT,
): TriggerZone | null {
  for (const zone of zones) {
    if (isInsideZone(zone, position, height)) {
      return zone;
    }
  }
  return null;
}
