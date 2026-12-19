import type { components } from '../api/schema';

export type SceneLayout = components['schemas']['SceneLayoutDto'];
export type LayoutBounds = components['schemas']['BoundsDto'];
export type LayoutBox = components['schemas']['GeometryBoxDto'];
export type TriggerZone = components['schemas']['TriggerZoneDto'];

/** 前端当前只实现布局 schema v1（box 几何）；其他版本必须显式拒绝而不是猜测渲染。 */
export const SUPPORTED_LAYOUT_SCHEMA_VERSION = 1;

export const PLAYER_RADIUS = 0.35;
export const PLAYER_HEIGHT = 1.7;
export const EYE_HEIGHT = 1.6;

export interface Solid {
  id: string;
  bounds: LayoutBounds;
}

export function collectSolids(layout: SceneLayout): Solid[] {
  return [...layout.geometry.buildings, ...layout.geometry.colliders].map((box) => ({
    id: box.id,
    bounds: box.bounds,
  }));
}

/**
 * 返回不支持原因；支持时返回 null。布局由后端下发，前端不猜测未知 schema。
 */
export function checkLayoutSupport(layout: SceneLayout): string | null {
  if (layout.schemaVersion !== SUPPORTED_LAYOUT_SCHEMA_VERSION) {
    return `暂不支持的布局 schemaVersion：${layout.schemaVersion}`;
  }
  const boxes = [...layout.geometry.buildings, ...layout.geometry.colliders];
  for (const box of boxes) {
    if (box.type !== 'box') {
      return `暂不支持的几何类型：${box.type}（${box.id}）`;
    }
  }
  return null;
}
