import type { SceneLayout } from './layout';
import { QUALITY_BUDGETS, type DetailLevel, type QualityTier } from '../store/settings';

/**
 * 阶段六视觉注册表（P1-3）：按 locationId / 布局 key 映射视觉资产。
 * 当前阶段所有地点仍回退程序化 box（未引入外部 GLB 文件）；
 * 字段为后续低模 GLB 增量预留：资源 key、缩放、偏移、出生点对齐与许可记录。
 */

export interface VisualAssetEntry {
  /** 稳定资源 key（如 `campus_lowpoly_v1`）；无 GLB 时为 null，回退程序化 box。 */
  assetKey: string | null;
  /** 可选的懒加载 URL；assetKey 非空但加载失败时回退程序化 box 并给出可读提示。 */
  url?: string;
  /** 与 spawn.yaw 对齐：模型朝向修正（弧度）。 */
  yawOffset: number;
  scale: number;
  offset: { x: number; y: number; z: number };
  /** 许可/来源记录（外部 GLB 必须填写，用于阶段六资产清单）。 */
  license: string | null;
  source: string | null;
}

export interface VisualRegistryEntry extends VisualAssetEntry {
  /** 注册表内的稳定布局 key，例如 `layout_campus_v1`。 */
  layoutKey: string;
  locationId: string;
}

const PROCEDURAL_ENTRY: VisualAssetEntry = {
  assetKey: null,
  yawOffset: 0,
  scale: 1,
  offset: { x: 0, y: 0, z: 0 },
  license: null,
  source: null,
};

/**
 * 各地点注册表条目：目前全部为 programmatic box（assetKey=null）。
 * 后续低模 GLB 接入时只需填 assetKey/url/scale/offset/yawOffset/license/source，
 * 替换模型不影响剧情、存档、接口与碰撞/触发数据。
 */
export const VISUAL_REGISTRY: Readonly<Record<string, VisualRegistryEntry>> = {
  layout_campus_v1: {
    layoutKey: 'layout_campus_v1',
    locationId: 'loc_campus',
    ...PROCEDURAL_ENTRY,
  },
  layout_library_v4: {
    layoutKey: 'layout_library_v4',
    locationId: 'loc_library',
    ...PROCEDURAL_ENTRY,
  },
  layout_loc_old_building_v3: {
    layoutKey: 'layout_loc_old_building_v3',
    locationId: 'loc_old_building',
    ...PROCEDURAL_ENTRY,
  },
  layout_loc_rooftop_v3: {
    layoutKey: 'layout_loc_rooftop_v3',
    locationId: 'loc_rooftop',
    ...PROCEDURAL_ENTRY,
  },
};

export function defaultVisualEntry(layout: SceneLayout): VisualRegistryEntry {
  return {
    layoutKey: `${layout.id}@v${layout.layoutVersion}`,
    locationId: layout.locationId,
    ...PROCEDURAL_ENTRY,
  };
}

/** 按布局 key 查注册表；未注册或旧布局回退程序化 box 条目（不阻塞渲染）。 */
export function resolveVisualEntry(layout: SceneLayout): VisualRegistryEntry {
  return (
    VISUAL_REGISTRY[layout.id] ??
    VISUAL_REGISTRY[`${layout.id}@v${layout.layoutVersion}`] ??
    defaultVisualEntry(layout)
  );
}

/** 是否应尝试加载 GLB（当前阶段全部 false，回退程序化 box）。 */
export function shouldLoadGlb(entry: VisualAssetEntry): boolean {
  return entry.assetKey !== null;
}

export interface QualityProfile {
  tier: QualityTier;
  maxPixelRatio: number;
  shadows: boolean;
  fog: boolean;
  detailLevel: DetailLevel;
}

/** 画质档位 → 渲染预算（默认 medium；pixelRatio 仍受设备 DPR 约束）。 */
export function qualityProfile(tier: QualityTier): QualityProfile {
  const budget = QUALITY_BUDGETS[tier] ?? QUALITY_BUDGETS.medium;
  return { tier, ...budget };
}

/** 计算最终像素比：min(设备 DPR, 画质档位上限)。 */
export function resolvePixelRatio(tier: QualityTier, devicePixelRatio: number): number {
  const profile = qualityProfile(tier);
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(dpr, profile.maxPixelRatio);
}
