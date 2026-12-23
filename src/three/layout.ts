import type { components } from '../api/schema';

export type SceneLayout = components['schemas']['SceneLayoutDto'];
export type LayoutBounds = components['schemas']['BoundsDto'];
export type LayoutBox = components['schemas']['GeometryBoxDto'];
export type TriggerZone = components['schemas']['TriggerZoneDto'];
export type Portal = components['schemas']['PortalDto'];

/** 前端当前只实现布局 schema v1（box 几何）；其他版本必须显式拒绝而不是猜测渲染。 */
export const SUPPORTED_LAYOUT_SCHEMA_VERSION = 1;

export const PLAYER_RADIUS = 0.35;
export const PLAYER_HEIGHT = 1.7;
export const EYE_HEIGHT = 1.6;

export interface Solid {
  id: string;
  bounds: LayoutBounds;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isBoundsLike(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }
  const { minX, minY, minZ, maxX, maxY, maxZ } = value;
  if (
    !isFiniteNumber(minX) ||
    !isFiniteNumber(minY) ||
    !isFiniteNumber(minZ) ||
    !isFiniteNumber(maxX) ||
    !isFiniteNumber(maxY) ||
    !isFiniteNumber(maxZ)
  ) {
    return false;
  }
  return minX < maxX && minY < maxY && minZ < maxZ;
}

export function collectSolids(layout: SceneLayout): Solid[] {
  return [...layout.geometry.buildings, ...layout.geometry.colliders].map((box) => ({
    id: box.id,
    bounds: box.bounds,
  }));
}

/**
 * 返回不支持原因；支持时返回 null。布局由后端下发，前端不猜测未知 schema；
 * 即使绕过 guard 直接传入残缺布局也只返回错误字符串，不抛异常。
 */
export function checkLayoutSupport(layout: SceneLayout): string | null {
  const raw: unknown = layout;
  if (!isRecord(raw)) {
    return '布局数据缺失';
  }
  if (raw.schemaVersion !== SUPPORTED_LAYOUT_SCHEMA_VERSION) {
    return `暂不支持的布局 schemaVersion：${String(raw.schemaVersion)}`;
  }
  const spawn = raw.spawn;
  if (
    !isRecord(spawn) ||
    !isFiniteNumber(spawn.x) ||
    !isFiniteNumber(spawn.y) ||
    !isFiniteNumber(spawn.z) ||
    !isFiniteNumber(spawn.yaw)
  ) {
    return '布局缺少有效的出生点数据';
  }
  const geometry = raw.geometry;
  if (!isRecord(geometry)) {
    return '布局缺少有效的 geometry 数据';
  }
  const buildings = geometry.buildings;
  const colliders = geometry.colliders;
  if (!Array.isArray(buildings) || !Array.isArray(colliders)) {
    return '布局缺少有效的 geometry 数据';
  }
  const knownBuildings = buildings as unknown[];
  const knownColliders = colliders as unknown[];
  const boxes: unknown[] = [...knownBuildings, ...knownColliders];
  for (const box of boxes) {
    if (!isRecord(box)) {
      return '布局几何条目非法';
    }
    if (box.type !== 'box') {
      return `暂不支持的几何类型：${String(box.type)}（${String(box.id)}）`;
    }
    if (typeof box.id !== 'string' || !isBoundsLike(box.bounds)) {
      return `布局几何 bounds 非法：${String(box.id)}`;
    }
  }
  const triggerZones = raw.triggerZones;
  if (!Array.isArray(triggerZones)) {
    return '布局缺少有效的 triggerZones 数据';
  }
  for (const zone of triggerZones) {
    if (
      !isRecord(zone) ||
      typeof zone.id !== 'string' ||
      typeof zone.prompt !== 'string' ||
      !isBoundsLike(zone.bounds)
    ) {
      return '布局触发区数据非法';
    }
  }
  if (raw.portals !== undefined) {
    if (!Array.isArray(raw.portals)) {
      return '布局缺少有效的 portals 数据';
    }
    for (const portal of raw.portals) {
      if (
        !isRecord(portal) ||
        typeof portal.id !== 'string' ||
        typeof portal.prompt !== 'string' ||
        typeof portal.targetLocationId !== 'string' ||
        !isBoundsLike(portal.bounds)
      ) {
        return '布局门户数据非法';
      }
    }
  }
  return null;
}

/** 旧布局行没有 portals 字段，按空数组处理；新布局门户由后端下发。 */
export function collectPortals(layout: SceneLayout): Portal[] {
  return Array.isArray(layout.portals) ? layout.portals : [];
}

function serializeLayout(layout: SceneLayout): string {
  try {
    return JSON.stringify(layout) ?? '';
  } catch {
    return '';
  }
}

/**
 * 布局内容指纹：即使 id / layoutVersion 相同，后端内容变化也会让漫游场景重建，
 * 避免控制器沿用旧的 solids / zones。
 */
export function layoutFingerprint(layout: SceneLayout): string {
  const serialized = serializeLayout(layout);
  let hash = 0x811c9dc5;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
