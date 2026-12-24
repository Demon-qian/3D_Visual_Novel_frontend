/**
 * 阶段六设置：音频/画质档位/视角占位，全部持久化到 localStorage（仅存设置，不存会话）。
 * 默认值：画质 `medium`、静音 `false`、音量 0.6、视角 `first`。
 */
export type QualityTier = 'high' | 'medium' | 'low';
export type CameraMode = 'first' | 'third';

export interface GameSettings {
  muted: boolean;
  volume: number;
  quality: QualityTier;
  cameraMode: CameraMode;
}

export const SETTINGS_STORAGE_KEY = 'vn_stage6_settings';

export const DEFAULT_SETTINGS: GameSettings = {
  muted: false,
  volume: 0.6,
  quality: 'medium',
  cameraMode: 'first',
};

export const QUALITY_LABELS: Record<QualityTier, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

/** 程序化细节密度档位：0 低（关闭小细节）/ 1 中 / 2 高。 */
export type DetailLevel = 0 | 1 | 2;

export interface QualityBudget {
  /** 渲染器像素比上限（同时受设备 DPR 限制）；高 2 / 中 1.5 / 低 1。 */
  maxPixelRatio: number;
  /** 是否启用主方向光阴影（scene.ts 中 sun.castShadow + 建筑投影）。 */
  shadows: boolean;
  /** 是否启用场景雾。 */
  fog: boolean;
  /** 程序化细节密度：窗格/纸片/书脊/植被/顶灯等小细节数量。 */
  detailLevel: DetailLevel;
}

/** 画质档位 → 渲染预算；默认 `medium`（见阶段六方案性能预算）。 */
export const QUALITY_BUDGETS: Record<QualityTier, QualityBudget> = {
  high: { maxPixelRatio: 2, shadows: true, fog: true, detailLevel: 2 },
  medium: { maxPixelRatio: 1.5, shadows: false, fog: true, detailLevel: 1 },
  low: { maxPixelRatio: 1, shadows: false, fog: false, detailLevel: 0 },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeSettings(raw: unknown): GameSettings {
  if (!isRecord(raw)) {
    return { ...DEFAULT_SETTINGS };
  }
  const muted = typeof raw.muted === 'boolean' ? raw.muted : DEFAULT_SETTINGS.muted;
  const volumeRaw = raw.volume;
  const volume =
    typeof volumeRaw === 'number' && Number.isFinite(volumeRaw)
      ? Math.min(1, Math.max(0, volumeRaw))
      : DEFAULT_SETTINGS.volume;
  const quality =
    raw.quality === 'high' || raw.quality === 'medium' || raw.quality === 'low'
      ? raw.quality
      : DEFAULT_SETTINGS.quality;
  const cameraMode =
    raw.cameraMode === 'first' || raw.cameraMode === 'third'
      ? raw.cameraMode
      : DEFAULT_SETTINGS.cameraMode;
  return { muted, volume, quality, cameraMode };
}

export function loadSettings(): GameSettings {
  try {
    if (typeof localStorage === 'undefined') {
      return { ...DEFAULT_SETTINGS };
    }
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }
    return normalizeSettings(JSON.parse(raw) as unknown);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // 存储不可用（隐私模式/配额）时仅在内存中生效，不影响运行
  }
}

/** 场景 key：地点 → 音频场景（campus/library/old_building/rooftop）与 dialogue/ending。 */
export type AudioSceneKey =
  | 'campus'
  | 'library'
  | 'old_building'
  | 'rooftop'
  | 'dialogue'
  | 'ending';

const LOCATION_SCENE_PREFIX: Record<string, AudioSceneKey> = {
  loc_campus: 'campus',
  loc_library: 'library',
  loc_old_building: 'old_building',
  loc_rooftop: 'rooftop',
};

export function audioSceneForLocation(locationId: string | null | undefined): AudioSceneKey {
  if (!locationId) {
    return 'campus';
  }
  return LOCATION_SCENE_PREFIX[locationId] ?? 'campus';
}
