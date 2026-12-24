import {
  checkLayoutSupport,
  layoutFingerprint,
  type SceneLayout,
} from '../three/layout';
import type { RendererFactory } from '../three/roaming-controller';
import { RoamingStage } from './RoamingPanel';

export interface PreviewRoamingStageProps {
  layout: SceneLayout;
  locationId: string;
  locationName: string;
  createRenderer?: RendererFactory;
}

/**
 * 阶段六：未开局只读预览校园（方案 A）。
 * 与正常漫游共用同一渲染层与 HUD，但门户/触发区交互全部禁用，不写后端状态、不写 checkpoint。
 */
export function PreviewRoamingStage({
  layout,
  locationId,
  locationName,
  createRenderer,
}: PreviewRoamingStageProps) {
  const layoutKey = `preview:${layout.id}:${layout.layoutVersion}:${layout.schemaVersion}:${layoutFingerprint(layout)}`;
  const layoutError = checkLayoutSupport(layout);
  return (
    <section aria-label="校园预览" className="mt-6 rounded-lg border border-[var(--vn-color-line)] p-4">
      <p className="text-sm font-semibold text-[var(--vn-color-text-strong)]">
        {locationName} · {locationId}
      </p>
      <p className="mt-2 text-xs text-[var(--vn-color-accent-strong)]">
        预览模式 · 交互已禁用；开始新游戏后可探索
      </p>
      {layoutError ? (
        <p role="alert" className="mt-4 text-xs text-[var(--vn-color-danger)]">
          {layoutError}
        </p>
      ) : (
        <RoamingStage
          key={layoutKey}
          layout={layout}
          layoutKey={layoutKey}
          busy={false}
          preview
          createRenderer={createRenderer}
          onInteract={() => undefined}
        />
      )}
    </section>
  );
}
