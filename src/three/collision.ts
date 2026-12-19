import { PLAYER_HEIGHT, type LayoutBounds, type Solid } from './layout';

export interface Point2 {
  x: number;
  z: number;
}

/** 单次子步长上限；小于玩家半径，避免高速或卡顿后穿过薄墙。 */
export const MAX_SUBSTEP = 0.15;
const RESOLVE_ITERATIONS = 4;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** 实体在高度上是否与玩家身体区间相交；不相交则不参与碰撞。 */
export function overlapsPlayerHeight(
  bounds: LayoutBounds,
  feetY: number,
  height: number = PLAYER_HEIGHT,
): boolean {
  return bounds.minY < feetY + height && bounds.maxY > feetY;
}

function circleOverlapsBounds(
  x: number,
  z: number,
  radius: number,
  bounds: LayoutBounds,
): boolean {
  const closestX = clamp(x, bounds.minX, bounds.maxX);
  const closestZ = clamp(z, bounds.minZ, bounds.maxZ);
  const diffX = x - closestX;
  const diffZ = z - closestZ;
  return diffX * diffX + diffZ * diffZ < radius * radius;
}

/** 圆（玩家脚印）是否与任一实体相交。 */
export function isBlocked(
  point: Point2,
  radius: number,
  solids: readonly Solid[],
  feetY: number,
  height: number = PLAYER_HEIGHT,
): boolean {
  return solids.some(
    (solid) =>
      overlapsPlayerHeight(solid.bounds, feetY, height) &&
      circleOverlapsBounds(point.x, point.z, radius, solid.bounds),
  );
}

/**
 * 把圆推出所有相交实体；沿最近点法线推出可自然产生贴墙滑动。
 * 圆心落在实体内部时沿穿透最浅的轴推出。
 */
export function resolveCircleSolids(
  point: Point2,
  radius: number,
  solids: readonly Solid[],
  feetY: number,
  height: number = PLAYER_HEIGHT,
): Point2 {
  let x = point.x;
  let z = point.z;
  for (let iteration = 0; iteration < RESOLVE_ITERATIONS; iteration += 1) {
    let moved = false;
    for (const solid of solids) {
      const bounds = solid.bounds;
      if (!overlapsPlayerHeight(bounds, feetY, height)) {
        continue;
      }
      const closestX = clamp(x, bounds.minX, bounds.maxX);
      const closestZ = clamp(z, bounds.minZ, bounds.maxZ);
      const diffX = x - closestX;
      const diffZ = z - closestZ;
      const distanceSquared = diffX * diffX + diffZ * diffZ;
      if (distanceSquared >= radius * radius) {
        continue;
      }
      if (distanceSquared > 0) {
        const distance = Math.sqrt(distanceSquared);
        const push = radius - distance;
        x += (diffX / distance) * push;
        z += (diffZ / distance) * push;
      } else {
        const toMinX = x - bounds.minX;
        const toMaxX = bounds.maxX - x;
        const toMinZ = z - bounds.minZ;
        const toMaxZ = bounds.maxZ - z;
        const shallowest = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);
        if (shallowest === toMinX) {
          x = bounds.minX - radius;
        } else if (shallowest === toMaxX) {
          x = bounds.maxX + radius;
        } else if (shallowest === toMinZ) {
          z = bounds.minZ - radius;
        } else {
          z = bounds.maxZ + radius;
        }
      }
      moved = true;
    }
    if (!moved) {
      break;
    }
  }
  return { x, z };
}

/**
 * 带碰撞的位移：按 MAX_SUBSTEP 拆分后逐步推出，异常位移（非有限值）直接忽略。
 */
export function moveWithCollision(
  start: Point2,
  delta: { dx: number; dz: number },
  solids: readonly Solid[],
  feetY: number,
  radius: number,
  height: number = PLAYER_HEIGHT,
): Point2 {
  const total = Math.hypot(delta.dx, delta.dz);
  if (!Number.isFinite(total) || total <= 0) {
    return { x: start.x, z: start.z };
  }
  const steps = Math.max(1, Math.ceil(total / MAX_SUBSTEP));
  let point: Point2 = { x: start.x, z: start.z };
  for (let step = 0; step < steps; step += 1) {
    const candidate: Point2 = {
      x: point.x + delta.dx / steps,
      z: point.z + delta.dz / steps,
    };
    point = resolveCircleSolids(candidate, radius, solids, feetY, height);
  }
  return point;
}
