import { useMemo } from 'react';
import type { PlaythroughProgress } from '../api/progress';
import type { SceneLayout } from '../three/layout';
import { buildMinimapModel, buildingLabel } from '../three/minimap';

export interface MapOverlayProps {
  layout: SceneLayout;
  locationName: string;
  locationId: string;
  player: { x: number; z: number; yaw: number } | null;
  progress: PlaythroughProgress | null;
  /** 校园总览布局（当前不在校园时由只读接口懒加载；不可用时仅展示当前平面）。 */
  campusLayout?: SceneLayout | null;
  onClose: () => void;
}

function PlanSvg({
  layout,
  player,
  completedZoneIds,
  width = 520,
  height = 380,
  highlightLocation,
  highlightPortalId,
}: {
  layout: SceneLayout;
  player: { x: number; z: number; yaw: number } | null;
  completedZoneIds: ReadonlySet<string>;
  width?: number;
  height?: number;
  highlightLocation?: string;
  /** 校园总览中高亮“当前所在室内对应的校园入口门户”。 */
  highlightPortalId?: string;
}) {
  const model = useMemo(() => buildMinimapModel(layout, 4), [layout]);
  const { extent } = model;
  const scaleX = (width - 40) / (extent.maxX - extent.minX);
  const scaleZ = (height - 40) / (extent.maxZ - extent.minZ);
  const scale = Math.min(scaleX, scaleZ);
  const offsetX = (width - (extent.maxX - extent.minX) * scale) / 2;
  const offsetY = (height - (extent.maxZ - extent.minZ) * scale) / 2;
  const ox = offsetX - extent.minX * scale;
  const oy = offsetY - extent.minZ * scale;
  const px = (x: number): number => ox + x * scale;
  const py = (z: number): number => oy + z * scale;
  const pxPlayer = px(player?.x ?? layout.spawn.x);
  const pyPlayer = py(player?.z ?? layout.spawn.z);
  const yaw = player?.yaw ?? layout.spawn.yaw;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = -fz;
  const rz = fx;
  const arrowSize = Math.max(scale * 0.9, 4);
  const arrowPoints = [
    `${(pxPlayer + fx * arrowSize).toFixed(2)},${(pyPlayer + fz * arrowSize).toFixed(2)}`,
    `${(pxPlayer - fx * arrowSize * 0.6 - rx * arrowSize * 0.5).toFixed(2)},${(pyPlayer - fz * arrowSize * 0.6 - rz * arrowSize * 0.5).toFixed(2)}`,
    `${(pxPlayer - fx * arrowSize * 0.6 + rx * arrowSize * 0.5).toFixed(2)},${(pyPlayer - fz * arrowSize * 0.6 + rz * arrowSize * 0.5).toFixed(2)}`,
  ].join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="block h-auto w-full rounded-[2px] border border-[var(--vn-color-paper-line)] bg-[rgba(255,252,244,0.35)]"
      role="img"
      aria-label={`${highlightLocation ?? '当前'}平面图`}
    >
      {highlightLocation ? (
        <text
          x={width - 12}
          y={20}
          textAnchor="end"
          fontSize="11"
          style={{ fill: 'var(--vn-color-accent-paper)' }}
        >
          {highlightLocation}
        </text>
      ) : null}
      {model.buildings.map((building) => {
        const x = px(building.bounds.minX);
        const y = py(building.bounds.minZ);
        const w = Math.max((building.bounds.maxX - building.bounds.minX) * scale, 2);
        const h = Math.max((building.bounds.maxZ - building.bounds.minZ) * scale, 2);
        return (
          <g key={building.id}>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              style={{
                fill: 'var(--vn-color-paper-line)',
                stroke: 'var(--vn-color-paper-line-strong)',
              }}
              strokeWidth="1"
            />
            <title>{buildingLabel(building.id)}</title>
            {w > 40 && h > 16 ? (
              <text
                x={x + w / 2}
                y={y + h / 2 + 3.5}
                textAnchor="middle"
                fontSize="9"
                style={{ fill: 'var(--vn-color-paper-ink)' }}
                pointerEvents="none"
              >
                {buildingLabel(building.id)}
              </text>
            ) : null}
          </g>
        );
      })}
      {model.triggerZones.map((zone) => {
        const x = px(zone.bounds.minX);
        const y = py(zone.bounds.minZ);
        const w = Math.max((zone.bounds.maxX - zone.bounds.minX) * scale, 2);
        const h = Math.max((zone.bounds.maxZ - zone.bounds.minZ) * scale, 2);
        const done = completedZoneIds.has(zone.id);
        return (
          <g key={zone.id}>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              style={{
                fill: done ? 'var(--vn-color-accent-soft)' : 'none',
                stroke: done ? 'var(--vn-color-accent-paper)' : 'var(--vn-color-zone)',
              }}
              strokeWidth="1"
              strokeDasharray="3 2"
            />
            <title>{`${zone.prompt}（${done ? '已探索' : '未探索'}）`}</title>
          </g>
        );
      })}
      {model.portals.map((portal) => {
        const cx = px((portal.bounds.minX + portal.bounds.maxX) / 2);
        const cy = py((portal.bounds.minZ + portal.bounds.maxZ) / 2);
        const highlighted = portal.id === highlightPortalId;
        return (
          <g
            key={portal.id}
            data-portal-id={portal.id}
            data-highlighted={highlighted ? 'true' : 'false'}
          >
            {highlighted ? (
              <circle
                cx={cx}
                cy={cy}
                r="9"
                fill="none"
                strokeWidth="1.5"
                strokeDasharray="3 2"
                style={{ stroke: 'var(--vn-color-accent-paper)' }}
              />
            ) : null}
            <circle
              cx={cx}
              cy={cy}
              r={highlighted ? '6' : '4.5'}
              style={{ fill: 'var(--vn-color-accent)' }}
            />
            <text
              x={cx + 8}
              y={cy + 3.5}
              fontSize="9"
              fontWeight={highlighted ? 700 : 400}
              style={{ fill: 'var(--vn-color-paper-ink)' }}
            >
              {portal.prompt}
              {highlighted ? '（当前所在）' : ''}
            </text>
            <title>{`${portal.prompt} → ${portal.targetLocationId}`}</title>
          </g>
        );
      })}
      <polygon points={arrowPoints} style={{ fill: 'var(--vn-color-paper-ink)' }} />
      {player ? (
        <text
          x={pxPlayer}
          y={pyPlayer - 10}
          textAnchor="middle"
          fontSize="9"
          style={{ fill: 'var(--vn-color-paper-ink)' }}
        >
          你在这里
        </text>
      ) : null}
      <text
        x={12}
        y={height - 10}
        fontSize="9"
        style={{ fill: 'var(--vn-color-paper-ink-soft)' }}
      >
        N ↑ · 只做标记与指路，不做点击传送/寻路
      </text>
    </svg>
  );
}

/**
 * M 键全屏地图（只读）：当前室内/校园平面 + 校园总览 + 4 地点到访与探索状态。
 * 坐标全部由后端布局投影生成；不做点击传送/寻路。
 */
export function MapOverlay({
  layout,
  locationName,
  locationId,
  player,
  progress,
  campusLayout: campusLayoutProp,
  onClose,
}: MapOverlayProps) {
  const campusLayout =
    campusLayoutProp ?? (layout.locationId === 'loc_campus' ? layout : null);
  const currentProgress = progress?.locations.find(
    (location) => location.id === locationId,
  );
  const completedZoneIds = new Set(
    (currentProgress?.zones ?? [])
      .filter((zone) => zone.completed)
      .map((zone) => zone.id),
  );
  const campusProgress = progress?.locations.find(
    (location) => location.id === 'loc_campus',
  );
  const campusCompletedZones = new Set(
    (campusProgress?.zones ?? [])
      .filter((zone) => zone.completed)
      .map((zone) => zone.id),
  );
  // 室内时在校园总览上标出“当前地点对应的校园入口门户”
  const currentEntryPortalId =
    layout.locationId === 'loc_campus'
      ? undefined
      : campusLayout?.portals?.find((portal) => portal.targetLocationId === locationId)?.id;

  return (
    <div
      role="dialog"
      aria-label="全屏地图"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(6,8,10,0.78)] p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="vn-paper vn-cut-tr relative flex max-h-full w-full max-w-[min(1440px,100%)] flex-col overflow-auto p-[clamp(16px,2.4vw,36px)]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--vn-color-paper-line)] pb-3">
          <div>
            <span className="vn-eyebrow">Full Map</span>
            <h2 className="mt-1 font-[var(--vn-font-serif)] text-[24px] font-semibold tracking-[0.08em]">
              全屏地图 · {locationName}
            </h2>
            <p className="mt-1 text-[11px] text-[var(--vn-color-paper-ink-soft)]">
              M / Esc 关闭 · 只做标记与指路（当前位置、门户、触发区、到访与探索状态）
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭地图"
            onClick={onClose}
            className="vn-btn-archive px-3 py-1.5 text-xs"
          >
            关闭
          </button>
        </div>

        <div className="mt-4 grid flex-1 gap-4 lg:grid-cols-[1.45fr_1fr] xl:gap-6">
          <div>
            <div className="flex items-center justify-between text-[11px] tracking-[0.08em] text-[var(--vn-color-paper-ink-soft)]">
              <span className="font-semibold tracking-[0.12em] text-[var(--vn-color-paper-ink)]">
                当前平面 · {locationName}
              </span>
              <span>{locationId}</span>
            </div>
            <div className="mt-2">
              <PlanSvg
                layout={layout}
                player={player}
                completedZoneIds={completedZoneIds}
              />
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {layout.locationId === 'loc_campus' ? (
              <p className="text-[11px] leading-relaxed text-[var(--vn-color-paper-ink-soft)]">
                当前平面即校园总览；进入图书馆 / 旧教学楼 / 天台后，这里会显示校园总览以便对照。
              </p>
            ) : campusLayout ? (
              <div>
                <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--vn-color-paper-ink)]">
                  校园总览
                </p>
                <div className="mt-2">
                  <PlanSvg
                    layout={campusLayout}
                    player={null}
                    completedZoneIds={campusCompletedZones}
                    width={520}
                    height={300}
                    highlightLocation={`当前位置：${locationName}`}
                    highlightPortalId={currentEntryPortalId}
                  />
                </div>
              </div>
            ) : (
              <p className="text-[11px] leading-relaxed text-[var(--vn-color-paper-ink-soft)]">
                校园总览尚未加载（当前位于室内）；可关闭地图后回到校园查看总览。
              </p>
            )}

            {progress ? (
              <div>
                <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--vn-color-paper-ink)]">
                  地点探索
                </p>
                <ul className="mt-2 space-y-1.5">
                  {progress.locations.map((location) => (
                    <li
                      key={location.id}
                      className="flex items-center justify-between gap-2 border-b border-[var(--vn-color-paper-line)] pb-1.5 text-[11px]"
                    >
                      <span className="font-[var(--vn-font-serif)] font-semibold text-[var(--vn-color-paper-ink)]">
                        {location.name}
                        {location.id === locationId ? '（当前）' : ''}
                      </span>
                      <span className="text-[var(--vn-color-paper-ink-soft)]">
                        {location.visited ? '已到访' : '未到访'} · 触发区{' '}
                        {location.completedZones} / {location.totalZones}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
