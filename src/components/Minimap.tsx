import { useMemo } from 'react';
import type { SceneLayout } from '../three/layout';
import {
  buildMinimapModel,
  minimapPlayerPoints,
  projectBounds,
  projectToMinimap,
} from '../three/minimap';

export interface MinimapProps {
  layout: SceneLayout;
  player: { x: number; z: number; yaw: number } | null;
  size?: number;
}

/**
 * 左上圆形小地图：建筑/门户/触发区全部由后端布局投影生成，不手写第二套坐标。
 * 玩家位置与朝向由 RoamingStage 的 onPlayerUpdate 回调提供。
 */
export function Minimap({ layout, player, size = 120 }: MinimapProps) {
  const model = useMemo(() => buildMinimapModel(layout), [layout]);
  const { extent } = model;
  const spawnPoint = projectToMinimap(extent, model.spawn.x, model.spawn.z, size);
  const playerPoint = player
    ? projectToMinimap(extent, player.x, player.z, size)
    : spawnPoint;
  const playerPoints = minimapPlayerPoints(
    extent,
    player ?? { x: model.spawn.x, z: model.spawn.z, yaw: layout.spawn.yaw },
    size,
  );
  return (
    <div
      data-testid="minimap"
      aria-label="小地图"
      className="relative h-[120px] w-[120px] overflow-hidden rounded-full border border-[var(--vn-color-line-strong)] bg-[rgba(10,11,13,0.55)] backdrop-blur-md"
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="block h-full w-full" role="img" aria-label="校园小地图">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={size / 2 - 1}
          fill="var(--vn-color-ink-950)"
          fillOpacity="0.5"
          stroke="var(--vn-color-line-strong)"
        />
        {model.buildings.map((building) => {
          const rect = projectBounds(extent, building.bounds, size);
          return (
            <rect
              key={building.id}
              x={rect.x}
              y={rect.y}
              width={rect.width}
              height={rect.height}
              fill="var(--vn-color-text-strong)"
              fillOpacity="0.16"
            />
          );
        })}
        {model.triggerZones.map((zone) => {
          const rect = projectBounds(extent, zone.bounds, size);
          return (
            <rect
              key={zone.id}
              x={rect.x}
              y={rect.y}
              width={rect.width}
              height={rect.height}
              fill="none"
              stroke="var(--vn-color-zone)"
              strokeOpacity="0.7"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          );
        })}
        {model.portals.map((portal) => {
          const point = projectToMinimap(extent, (portal.bounds.minX + portal.bounds.maxX) / 2, (portal.bounds.minZ + portal.bounds.maxZ) / 2, size);
          return (
            <circle
              key={portal.id}
              cx={point.x}
              cy={point.y}
              r="2.2"
              fill="var(--vn-color-accent)"
            />
          );
        })}
        <polygon points={playerPoints} fill="var(--vn-color-text-strong)" />
        <text
          x={size / 2}
          y={13}
          textAnchor="middle"
          fontSize="8"
          fill="var(--vn-color-text-muted)"
          fontFamily="Didot, serif"
        >
          N
        </text>
      </svg>
      <span className="sr-only">
        玩家位置 {playerPoint.x.toFixed(1)}, {playerPoint.y.toFixed(1)}
      </span>
    </div>
  );
}
