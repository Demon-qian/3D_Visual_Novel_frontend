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
    <section
      aria-label={`${locationName}预览`}
      data-location-id={locationId}
      className="fixed inset-0 h-screen w-screen overflow-hidden"
    >
      {layoutError ? (
        <p
          role="alert"
          className="absolute inset-x-4 top-4 z-20 rounded bg-[rgba(60,20,18,0.85)] px-3 py-2 text-xs text-[#f3c9c4]"
        >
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
