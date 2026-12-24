import type { SceneLayout } from './layout';
import { QUALITY_BUDGETS, type DetailLevel, type QualityTier } from '../store/settings';

/**
 * 阶段六视觉注册表：按 locationId / 布局 key 映射低模 GLB 道具（CC0）与程序化回退。
 * 玩法数据仍以布局数据为唯一事实来源：GLB 只负责视觉表现，不参与碰撞/触发/门户/剧情。
 * 资产清单与许可见 `public/assets/models/CREDITS.md`。
 */

/** 语义锚点：装饰摆放只引用布局对象 ID / 出生点，不另存一套玩法坐标。 */
export type GlbAnchorKind = 'building' | 'trigger' | 'portal' | 'spawn';

export interface GlbPlacement {
  anchor: GlbAnchorKind;
  /** building / trigger / portal 的布局业务 ID；spawn 无需提供。 */
  id?: string;
  /** 相对锚点（包围盒中心 X/Z、地面 minY）或出生点的装饰偏移（米）。 */
  offset?: { x?: number; y?: number; z?: number };
  /** 从锚点起重复摆放（如一排书架/围栏）。 */
  repeat?: { count: number; stepX?: number; stepZ?: number };
  /** 绕 Y 轴朝向（弧度）。 */
  yaw?: number;
  /** 单条摆放覆盖缩放。 */
  scale?: number;
}

export interface MaterialTintRule {
  /** 材质名包含该子串（忽略大小写）时命中；`*` 匹配全部材质。 */
  match: string;
  color?: string;
  emissive?: string;
  emissiveIntensity?: number;
  roughness?: number;
}

export interface VisualPropSpec {
  /** 稳定资产 key（与文件名及资产清单对应）。 */
  assetKey: string;
  /** 懒加载 URL（`public/` 下静态资源）。 */
  url: string;
  license: string;
  source: string;
  /** 默认缩放（摆放可覆盖）。 */
  scale?: number;
  /** 默认绕 Y 轴修正（弧度，摆放可覆盖）。 */
  yawOffset?: number;
  /** 是否投影（默认 true；室内小道具可关以降低阴影 pass draw call）。 */
  castShadow?: boolean;
  /** 运行时按材质名重着色（无贴图低模适配夜间/室内场景）。 */
  materialTints?: readonly MaterialTintRule[];
  placements: readonly GlbPlacement[];
}

export interface VisualAssetEntry {
  /** 稳定资源 key（如 `campus_lowpoly_v1`）；无 GLB 时为 null，回退程序化 box。 */
  assetKey: string | null;
  /** 可选的单模型 URL；多道具场景使用 `props`。 */
  url?: string;
  /** 阶段六第 6 步：按语义锚点摆放的 GLB 道具清单（空/缺省时按单模型或回退处理）。 */
  props?: readonly VisualPropSpec[];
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
  /** 注册条目绑定的布局版本；同 id 提升 layoutVersion 后旧条目不再误命中。 */
  layoutVersion: number;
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

const CC0 = 'CC0-1.0';

const MODEL_SOURCE = {
  simpleNature: 'Quaternius · Simple Nature Pack (https://quaternius.com/packs/simplenature.html)',
  streets: 'Quaternius · Modular Streets Pack (https://quaternius.com/packs/modularstreets.html)',
  furniture: 'Quaternius · Furniture Pack (https://quaternius.com/packs/furniture.html)',
  platformer:
    'Quaternius · Modular Platformer Pack (https://quaternius.com/packs/modularplatformer.html)',
  dungeon:
    'Quaternius · Medieval Dungeon Pack (https://quaternius.com/packs/medievaldungeon.html)',
  survival: 'Quaternius · Survival Pack (https://quaternius.com/packs/survival.html)',
  farm: 'Quaternius · Farm Buildings Pack (https://quaternius.com/packs/farmbuildings.html)',
  cyberpunk:
    'Quaternius · Cyberpunk Game Kit (https://quaternius.com/packs/cyberpunkgamekit.html)',
} as const;

const CAMPUS_PROPS: readonly VisualPropSpec[] = [
  {
    assetKey: 'campus_tree_a_v1',
    url: '/assets/models/tree_a.glb',
    license: CC0,
    source: MODEL_SOURCE.simpleNature,
    scale: 0.8,
    materialTints: [
      { match: 'Leaves', color: '#93b56a', roughness: 0.9 },
      { match: 'Tree', color: '#7b5c40', roughness: 0.85 },
    ],
    placements: [
      { anchor: 'building', id: 'bld_campus_library', offset: { x: -6, z: -6 }, yaw: 0.35 },
      { anchor: 'building', id: 'bld_campus_rooftop_wing', offset: { x: 6, z: -5.5 }, yaw: 1.8 },
    ],
  },
  {
    assetKey: 'campus_tree_b_v1',
    url: '/assets/models/tree_b.glb',
    license: CC0,
    source: MODEL_SOURCE.simpleNature,
    scale: 0.62,
    materialTints: [
      { match: 'Leaves', color: '#8aad63', roughness: 0.9 },
      { match: 'Tree', color: '#7b5c40', roughness: 0.85 },
    ],
    placements: [
      { anchor: 'building', id: 'bld_campus_library', offset: { x: 6, z: -6 }, yaw: 2.4 },
      { anchor: 'building', id: 'bld_campus_old_building', offset: { x: 6, z: -6 }, yaw: 4.1 },
    ],
  },
  {
    assetKey: 'campus_tree_c_v1',
    url: '/assets/models/tree_c.glb',
    license: CC0,
    source: MODEL_SOURCE.simpleNature,
    scale: 0.78,
    materialTints: [
      { match: 'Leaves', color: '#9cbd70', roughness: 0.9 },
      { match: 'Tree', color: '#7b5c40', roughness: 0.85 },
    ],
    placements: [
      { anchor: 'building', id: 'bld_campus_old_building', offset: { x: -6, z: -6 }, yaw: 5.2 },
      { anchor: 'building', id: 'bld_campus_rooftop_wing', offset: { x: -6, z: -5.5 }, yaw: 3.0 },
    ],
  },
  {
    assetKey: 'campus_streetlight_v1',
    url: '/assets/models/streetlight.glb',
    license: CC0,
    source: MODEL_SOURCE.streets,
    scale: 3.2,
    materialTints: [
      { match: 'Green', color: '#46584f', roughness: 0.6 },
      {
        match: 'Glass',
        color: '#f6d8a3',
        emissive: '#ffbb63',
        emissiveIntensity: 1.3,
        roughness: 0.35,
      },
    ],
    placements: [
      { anchor: 'spawn', offset: { x: -3.0, z: 5.2 }, yaw: 0.4 },
      { anchor: 'spawn', offset: { x: 2.8, z: 5.6 }, yaw: 2.0 },
      { anchor: 'spawn', offset: { x: -3.5, z: 16.5 }, yaw: 1.1 },
      { anchor: 'spawn', offset: { x: 3.5, z: 16.5 }, yaw: 4.0 },
    ],
  },
];

const LIBRARY_PROPS: readonly VisualPropSpec[] = [
  {
    assetKey: 'library_bookcase_v1',
    url: '/assets/models/bookcase.glb',
    license: CC0,
    source: MODEL_SOURCE.furniture,
    scale: 1.6,
    castShadow: false,
    materialTints: [{ match: 'Sofa', color: '#8f6a47', roughness: 0.82 }],
    placements: [
      {
        anchor: 'building',
        id: 'lib_shelf_west',
        offset: { x: 1.36, z: -4.5 },
        repeat: { count: 4, stepZ: 2.9 },
      },
      {
        anchor: 'building',
        id: 'lib_shelf_east',
        offset: { x: -1.36, z: -4.2 },
        repeat: { count: 3, stepZ: 2.75 },
        yaw: Math.PI,
      },
    ],
  },
  {
    assetKey: 'library_chair_v1',
    url: '/assets/models/chair.glb',
    license: CC0,
    source: MODEL_SOURCE.furniture,
    scale: 1.05,
    castShadow: false,
    materialTints: [{ match: 'DarkWood', color: '#5a3f2c', roughness: 0.8 }],
    placements: [
      { anchor: 'building', id: 'lib_reading_table', offset: { x: 1.45, z: -0.8 }, yaw: -Math.PI / 2 },
      { anchor: 'building', id: 'lib_reading_table', offset: { x: 1.45, z: 0.8 }, yaw: -Math.PI / 2 },
    ],
  },
  {
    assetKey: 'library_plant_v1',
    url: '/assets/models/plant.glb',
    license: CC0,
    source: MODEL_SOURCE.furniture,
    scale: 2.8,
    castShadow: false,
    materialTints: [{ match: 'DarkBrown', color: '#5c7a4a', roughness: 0.85 }],
    placements: [
      { anchor: 'trigger', id: 'zone_library_notice', offset: { x: -3.6, z: 1.2 }, yaw: 0.4 },
      { anchor: 'trigger', id: 'zone_library_notice', offset: { x: 3.6, z: 1.2 }, yaw: 2.1 },
    ],
  },
  {
    assetKey: 'library_floor_lamp_v1',
    url: '/assets/models/floor_lamp.glb',
    license: CC0,
    source: MODEL_SOURCE.furniture,
    scale: 1.6,
    castShadow: false,
    materialTints: [
      {
        match: 'Metal',
        color: '#c9a66b',
        emissive: '#3a250e',
        emissiveIntensity: 0.35,
        roughness: 0.55,
      },
    ],
    placements: [
      { anchor: 'building', id: 'lib_reading_table', offset: { x: 1.35, z: 2.4 } },
    ],
  },
];

const OLD_BUILDING_PROPS: readonly VisualPropSpec[] = [
  {
    assetKey: 'old_building_chair_v1',
    url: '/assets/models/chair.glb',
    license: CC0,
    source: MODEL_SOURCE.furniture,
    scale: 1.05,
    materialTints: [{ match: 'DarkWood', color: '#5a3f2c', roughness: 0.8 }],
    placements: [
      { anchor: 'building', id: 'bld_desk_row_west', offset: { x: 0.95, z: -2.5 }, yaw: -Math.PI / 2 },
      { anchor: 'building', id: 'bld_desk_row_west', offset: { x: 0.95, z: 1.2 }, yaw: -Math.PI / 2 },
      { anchor: 'building', id: 'bld_desk_row_east', offset: { x: -0.95, z: -2.2 }, yaw: Math.PI / 2 },
      { anchor: 'building', id: 'bld_desk_row_east', offset: { x: -0.95, z: 1.0 }, yaw: Math.PI / 2 },
    ],
  },
  {
    assetKey: 'old_building_crate_v1',
    url: '/assets/models/crate.glb',
    license: CC0,
    source: MODEL_SOURCE.platformer,
    materialTints: [
      { match: 'Brown', color: '#8a6748', roughness: 0.85 },
      { match: 'DarkBrown', color: '#5a3f2c', roughness: 0.85 },
    ],
    placements: [
      {
        anchor: 'building',
        id: 'bld_blackboard_wall',
        offset: { x: -2.65, z: -0.95 },
        scale: 0.65,
        yaw: 0.35,
      },
      {
        anchor: 'building',
        id: 'bld_blackboard_wall',
        offset: { x: -3.0, z: -0.5 },
        scale: 0.48,
        yaw: -0.5,
      },
      { anchor: 'building', id: 'bld_lockers', offset: { x: -1.9, z: 1.2 }, scale: 0.6, yaw: 0.45 },
      { anchor: 'building', id: 'bld_lockers', offset: { x: -1.3, z: 1.55 }, scale: 0.46, yaw: -0.3 },
    ],
  },
  {
    assetKey: 'old_building_barrel_v1',
    url: '/assets/models/barrel.glb',
    license: CC0,
    source: MODEL_SOURCE.dungeon,
    materialTints: [
      { match: 'Wood', color: '#7a5636', roughness: 0.85 },
      { match: 'Steel', color: '#8a8f96', roughness: 0.5 },
    ],
    placements: [
      {
        anchor: 'building',
        id: 'bld_blackboard_wall',
        offset: { x: 2.65, z: -1.05 },
        scale: 0.85,
        yaw: 0.6,
      },
      { anchor: 'building', id: 'bld_lockers', offset: { x: -1.55, z: -0.1 }, scale: 0.78, yaw: 1.1 },
    ],
  },
  {
    assetKey: 'old_building_trashcan_v1',
    url: '/assets/models/trashcan.glb',
    license: CC0,
    source: MODEL_SOURCE.survival,
    scale: 0.16,
    placements: [{ anchor: 'spawn', offset: { x: -2.7, z: 1.2 }, yaw: 0.3 }],
  },
];

const ROOFTOP_PROPS: readonly VisualPropSpec[] = [
  {
    assetKey: 'rooftop_water_tower_v1',
    url: '/assets/models/water_tower.glb',
    license: CC0,
    source: MODEL_SOURCE.farm,
    scale: 0.4,
    materialTints: [
      { match: 'Brown', color: '#8a684a', roughness: 0.85 },
      { match: 'Grey', color: '#9aa4ad', roughness: 0.6 },
    ],
    placements: [
      { anchor: 'building', id: 'roof_water_tank', offset: { y: 3 } },
    ],
  },
  {
    assetKey: 'rooftop_crate_v1',
    url: '/assets/models/crate.glb',
    license: CC0,
    source: MODEL_SOURCE.platformer,
    materialTints: [
      { match: 'Brown', color: '#8a6748', roughness: 0.85 },
      { match: 'DarkBrown', color: '#5a3f2c', roughness: 0.85 },
    ],
    placements: [
      { anchor: 'building', id: 'roof_water_tank', offset: { x: 1.65, z: -1.1 }, scale: 0.62, yaw: 0.35 },
      { anchor: 'building', id: 'roof_water_tank', offset: { x: 1.55, z: 0.85 }, scale: 0.5, yaw: -0.4 },
      { anchor: 'building', id: 'roof_vent', offset: { x: 1.6, z: -0.9 }, scale: 0.55, yaw: 0.75 },
      { anchor: 'building', id: 'roof_vent', offset: { x: 1.45, z: 1.0 }, scale: 0.45, yaw: -0.15 },
    ],
  },
  {
    assetKey: 'rooftop_barrel_v1',
    url: '/assets/models/barrel.glb',
    license: CC0,
    source: MODEL_SOURCE.dungeon,
    materialTints: [
      { match: 'Wood', color: '#7a5636', roughness: 0.85 },
      { match: 'Steel', color: '#8a8f96', roughness: 0.5 },
    ],
    placements: [
      { anchor: 'building', id: 'roof_vent', offset: { x: 2.35, z: -0.2 }, scale: 0.82, yaw: 0.5 },
    ],
  },
  {
    assetKey: 'rooftop_metal_fence_v1',
    url: '/assets/models/metal_fence.glb',
    license: CC0,
    source: MODEL_SOURCE.cyberpunk,
    scale: 0.95,
    materialTints: [
      { match: 'Grey', color: '#64707e', roughness: 0.55 },
      { match: 'DarkGrey', color: '#343c46', roughness: 0.55 },
    ],
    placements: [
      {
        anchor: 'building',
        id: 'roof_fence',
        offset: { x: -1.6, z: -0.75 },
        repeat: { count: 6, stepX: 0.64 },
      },
    ],
  },
];

/**
 * 各地点注册表条目：外部低模 GLB 只按布局 key 注册，通过语义锚点摆放；
 * 替换模型不影响剧情、存档、接口与碰撞/触发数据。
 */
export const VISUAL_REGISTRY: Readonly<Record<string, VisualRegistryEntry>> = {
  layout_campus_v1: {
    layoutKey: 'layout_campus_v1',
    layoutVersion: 1,
    locationId: 'loc_campus',
    ...PROCEDURAL_ENTRY,
    assetKey: 'campus_lowpoly_v1',
    props: CAMPUS_PROPS,
    license: CC0,
    source: 'Quaternius · Simple Nature Pack / Modular Streets Pack',
  },
  layout_library_v4: {
    layoutKey: 'layout_library_v4',
    layoutVersion: 4,
    locationId: 'loc_library',
    ...PROCEDURAL_ENTRY,
    assetKey: 'library_lowpoly_v1',
    props: LIBRARY_PROPS,
    license: CC0,
    source: 'Quaternius · Furniture Pack',
  },
  layout_loc_old_building_v3: {
    layoutKey: 'layout_loc_old_building_v3',
    layoutVersion: 3,
    locationId: 'loc_old_building',
    ...PROCEDURAL_ENTRY,
    assetKey: 'old_building_lowpoly_v1',
    props: OLD_BUILDING_PROPS,
    license: CC0,
    source: 'Quaternius · Furniture / Modular Platformer / Medieval Dungeon / Survival Packs',
  },
  layout_loc_rooftop_v3: {
    layoutKey: 'layout_loc_rooftop_v3',
    layoutVersion: 3,
    locationId: 'loc_rooftop',
    ...PROCEDURAL_ENTRY,
    assetKey: 'rooftop_lowpoly_v1',
    props: ROOFTOP_PROPS,
    license: CC0,
    source: 'Quaternius · Farm Buildings / Modular Platformer / Medieval Dungeon / Cyberpunk Game Kit',
  },
};

export function defaultVisualEntry(layout: SceneLayout): VisualRegistryEntry {
  return {
    layoutKey: `${layout.id}@v${layout.layoutVersion}`,
    layoutVersion: layout.layoutVersion,
    locationId: layout.locationId,
    ...PROCEDURAL_ENTRY,
  };
}

/** 按布局 key + 版本查注册表；先查显式版本 key，再查同 id 且版本一致的条目，否则回退程序化条目。 */
export function resolveVisualEntry(layout: SceneLayout): VisualRegistryEntry {
  const versionedKey = `${layout.id}@v${layout.layoutVersion}`;
  const versioned = VISUAL_REGISTRY[versionedKey];
  if (versioned && versioned.layoutVersion === layout.layoutVersion) {
    return versioned;
  }
  const direct = VISUAL_REGISTRY[layout.id];
  if (
    direct &&
    direct.layoutKey === layout.id &&
    direct.layoutVersion === layout.layoutVersion &&
    direct.locationId === layout.locationId
  ) {
    return direct;
  }
  return defaultVisualEntry(layout);
}

/** 是否应尝试加载 GLB（已注册 assetKey 且提供了单模型 url 或道具清单）。 */
export function shouldLoadGlb(entry: VisualAssetEntry): boolean {
  return entry.assetKey !== null && (entry.url !== undefined || (entry.props?.length ?? 0) > 0);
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
