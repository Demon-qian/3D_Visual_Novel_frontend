import { PLAYER_HEIGHT, type Portal } from './layout';
import type { PlayerPosition } from './trigger';

/** 玩家脚印中心是否落在门户内（XZ 包含边界，Y 与身体区间相交），与触发区判定一致。 */
export function isInsidePortal(
  portal: Portal,
  position: PlayerPosition,
  height: number = PLAYER_HEIGHT,
): boolean {
  const bounds = portal.bounds;
  return (
    position.x >= bounds.minX &&
    position.x <= bounds.maxX &&
    position.z >= bounds.minZ &&
    position.z <= bounds.maxZ &&
    position.y < bounds.maxY &&
    position.y + height > bounds.minY
  );
}

/** 返回玩家当前所在门户；不在任何门户内返回 null（多个重叠时按布局顺序取第一个）。 */
export function findActivePortal(
  portals: readonly Portal[],
  position: PlayerPosition,
  height: number = PLAYER_HEIGHT,
): Portal | null {
  for (const portal of portals) {
    if (isInsidePortal(portal, position, height)) {
      return portal;
    }
  }
  return null;
}
