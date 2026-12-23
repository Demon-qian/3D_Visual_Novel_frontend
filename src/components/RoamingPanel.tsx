import { useEffect, useRef, useState } from 'react';
import {
  checkLayoutSupport,
  layoutFingerprint,
  type Portal,
  type SceneLayout,
  type TriggerZone,
} from '../three/layout';
import { RoamingController, type RendererFactory } from '../three/roaming-controller';
import { useGameStore } from '../store/useGameStore';
import { fetchLocations, type LocationSummary } from '../api/locations';

export interface RoamingPanelProps {
  /** 仅测试注入使用；默认创建 WebGLRenderer。 */
  createRenderer?: RendererFactory;
}

interface RoamingStageProps {
  layout: SceneLayout;
  layoutKey: string;
  busy: boolean;
  onInteract: (triggerId: string) => void;
  onActivePortalChange?: (portal: Portal | null) => void;
  onPortalInteract?: (portal: Portal) => void;
  createRenderer?: RendererFactory;
}

export function RoamingStage({
  layout,
  layoutKey,
  busy,
  onInteract,
  onActivePortalChange,
  onPortalInteract,
  createRenderer,
}: RoamingStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const layoutRef = useRef(layout);
  const liveRef = useRef({ busy, onInteract, onActivePortalChange, onPortalInteract });
  const [activeZone, setActiveZone] = useState<TriggerZone | null>(null);
  const [activePortal, setActivePortal] = useState<Portal | null>(null);
  const [locked, setLocked] = useState(false);
  const [sceneError, setSceneError] = useState<string | null>(null);

  useEffect(() => {
    layoutRef.current = layout;
    liveRef.current = { busy, onInteract, onActivePortalChange, onPortalInteract };
  });

  useEffect(() => {
    const container = containerRef.current;
    const currentLayout = layoutRef.current;
    if (!container || !currentLayout) {
      return;
    }
    let disposed = false;
    const reportError = (message: string): void => {
      queueMicrotask(() => {
        if (!disposed) {
          setSceneError(message);
        }
      });
    };
    // 每次挂载使用全新 canvas：dispose 时会 forceContextLoss，lost 的上下文不可复用
    // （StrictMode 双挂载会复用同一个 React canvas 节点）。
    const canvas = container.ownerDocument.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);
    let controller: RoamingController | null = null;
    try {
      controller = new RoamingController({
        canvas,
        layout: currentLayout,
        handlers: {
          isPaused: () => liveRef.current.busy,
          onActiveZoneChange: (zone) => {
            if (!disposed) {
              setActiveZone(zone);
            }
          },
          onInteract: (triggerId) => {
            if (!disposed) {
              liveRef.current.onInteract(triggerId);
            }
          },
          onActivePortalChange: (portal) => {
            if (!disposed) {
              setActivePortal(portal);
              liveRef.current.onActivePortalChange?.(portal);
            }
          },
          onPortalInteract: (portal) => {
            if (!disposed) {
              liveRef.current.onPortalInteract?.(portal);
            }
          },
          onLockChange: (isLocked) => {
            if (!disposed) {
              setLocked(isLocked);
              if (isLocked) {
                setSceneError(null);
              }
            }
          },
          onError: reportError,
        },
        ...(createRenderer ? { createRenderer } : {}),
      });
    } catch (error) {
      canvas.remove();
      reportError(error instanceof Error ? error.message : '漫游层初始化失败');
    }
    return () => {
      disposed = true;
      controller?.dispose();
      canvas.remove();
    };
  }, [layoutKey, createRenderer]);

  return (
    <div className="relative mt-4 h-[420px] w-full overflow-hidden rounded border border-slate-800 bg-slate-950">
      <div ref={containerRef} data-testid="roaming-canvas" className="block h-full w-full" />
      <p className="pointer-events-none absolute left-3 top-3 text-xs text-slate-300">
        WASD 移动 · 鼠标转向 · E 交互
      </p>
      {locked && activePortal ? (
        <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded bg-slate-900/80 px-3 py-1 text-xs font-semibold text-amber-300">
          按 E 或点击：{activePortal.prompt}
        </p>
      ) : locked && activeZone ? (
        <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded bg-slate-900/80 px-3 py-1 text-xs font-semibold text-cyan-300">
          按 E 或点击：{activeZone.prompt}
        </p>
      ) : null}
      {!locked && !sceneError ? (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/70 text-xs text-slate-200">
          点击画面锁定视角后开始漫游
        </p>
      ) : null}
      {sceneError ? (
        <p
          role="alert"
          className="pointer-events-none absolute inset-x-3 bottom-3 rounded bg-rose-950/80 px-3 py-2 text-xs text-rose-200"
        >
          {sceneError}
        </p>
      ) : null}
    </div>
  );
}

export function RoamingPanel({ createRenderer }: RoamingPanelProps) {
  const playthrough = useGameStore((state) => state.playthrough);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const enterLocation = useGameStore((state) => state.enterLocation);
  const interactTrigger = useGameStore((state) => state.interactTrigger);
  const returnToLobby = useGameStore((state) => state.returnToLobby);
  const busy = loading || pendingChoice !== null;
  const [locations, setLocations] = useState<LocationSummary[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchLocations(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setLocations(list);
        }
      })
      .catch(() => {
        // 地点列表加载失败只隐藏切换入口，不阻塞漫游
      });
    return () => controller.abort();
  }, []);

  if (!playthrough) {
    return null;
  }

  const layout = playthrough.layout;
  const layoutKey = `${layout.id}:${layout.layoutVersion}:${layout.schemaVersion}:${layoutFingerprint(layout)}`;
  const layoutError = checkLayoutSupport(layout);

  return (
    <section aria-label="漫游" className="mt-6 rounded-lg border border-slate-800 p-4">
      <p className="text-sm font-semibold text-slate-200">
        {playthrough.location.name} · {playthrough.location.id}
      </p>
      <p className="mt-2 text-xs text-slate-400">
        布局版本 {layout.layoutVersion} · version {playthrough.version}
      </p>
      {layoutError ? (
        <p role="alert" className="mt-4 text-xs text-rose-300">
          {layoutError}
        </p>
      ) : (
        <RoamingStage
          key={layoutKey}
          layout={layout}
          layoutKey={layoutKey}
          busy={busy}
          createRenderer={createRenderer}
          onInteract={(triggerId) => {
            void interactTrigger(triggerId);
          }}
          onPortalInteract={(portal) => {
            void enterLocation(portal.targetLocationId);
          }}
        />
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void enterLocation(playthrough.location.id);
          }}
          className="rounded bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-60"
        >
          进入地点
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={returnToLobby}
          className="rounded bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 disabled:opacity-60"
        >
          返回大厅
        </button>
      </div>
      {locations && locations.some((loc) => loc.id !== playthrough.location.id) ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">前往：</span>
          {locations
            .filter((loc) => loc.id !== playthrough.location.id)
            .map((loc) => (
              <button
                key={loc.id}
                type="button"
                disabled={busy}
                onClick={() => {
                  void enterLocation(loc.id);
                }}
                className="rounded bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-100 disabled:opacity-60"
              >
                {loc.name}
              </button>
            ))}
        </div>
      ) : null}
    </section>
  );
}
