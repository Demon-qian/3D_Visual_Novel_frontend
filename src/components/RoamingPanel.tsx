import { useCallback, useEffect, useRef, useState } from 'react';
import {
  checkLayoutSupport,
  layoutFingerprint,
  type Portal,
  type SceneLayout,
  type TriggerZone,
} from '../three/layout';
import { RoamingController, type RendererFactory } from '../three/roaming-controller';
import { useGameStore } from '../store/useGameStore';
import { fetchLocationLayout } from '../api/locations';
import { MapOverlay } from './MapOverlay';
import { Minimap } from './Minimap';
import { HudMenu } from './HudMenu';

const PLAYER_UPDATE_INTERVAL_MS = 100;
const PLAYER_UPDATE_DISTANCE = 0.05;
const PLAYER_UPDATE_YAW = 0.01;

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
  /** 阶段六：只读预览态，仍可移动但禁用门户/触发区交互。 */
  preview?: boolean;
  /** 阶段六：小地图 HUD（默认显示；测试或嵌入可关闭）。 */
  showHud?: boolean;
}

export function RoamingStage({
  layout,
  layoutKey,
  busy,
  onInteract,
  onActivePortalChange,
  onPortalInteract,
  createRenderer,
  preview = false,
  showHud = true,
}: RoamingStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const layoutRef = useRef(layout);
  const liveRef = useRef({ busy, preview, onInteract, onActivePortalChange, onPortalInteract });
  const [activeZone, setActiveZone] = useState<TriggerZone | null>(null);
  const [activePortal, setActivePortal] = useState<Portal | null>(null);
  const [locked, setLocked] = useState(false);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const [player, setPlayer] = useState<{ x: number; z: number; yaw: number } | null>(null);
  const lastPlayerUpdateRef = useRef<{
    at: number;
    x: number;
    z: number;
    yaw: number;
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [campusLayout, setCampusLayout] = useState<SceneLayout | null>(null);
  const playthrough = useGameStore((state) => state.playthrough);
  const progress = useGameStore((state) => state.progress);
  const progressStatus = useGameStore((state) => state.progressStatus);
  const session = useGameStore((state) => state.session);
  const loadProgress = useGameStore((state) => state.loadProgress);

  useEffect(() => {
    layoutRef.current = layout;
    liveRef.current = { busy, preview, onInteract, onActivePortalChange, onPortalInteract };
  });

  useEffect(() => {
    if (!showHud) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.code === 'KeyM') {
        // M 键仅在漫游/预览的漫游舞台响应；输入框等不拦截
        const target = event.target as HTMLElement | null;
        if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) {
          return;
        }
        setMapOpen((value) => !value);
        return;
      }
      if (event.code === 'Escape') {
        setMenuOpen(false);
        setMapOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showHud]);

  useEffect(() => {
    if (
      showHud &&
      session?.authenticated === true &&
      progressStatus === 'idle'
    ) {
      void loadProgress();
    }
  }, [showHud, session?.authenticated, progressStatus, loadProgress]);

  useEffect(() => {
    // 室内打开全屏地图时懒加载校园总览（只读布局接口，不写状态）
    if (!mapOpen || layout.locationId === 'loc_campus' || campusLayout) {
      return;
    }
    const controller = new AbortController();
    fetchLocationLayout('loc_campus', controller.signal)
      .then((fetched) => {
        if (!controller.signal.aborted) {
          setCampusLayout(fetched);
        }
      })
      .catch(() => {
        // 校园总览加载失败只隐藏总览，不影响当前平面
      });
    return () => controller.abort();
  }, [mapOpen, layout.locationId, campusLayout]);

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
          isInteractable: () => !liveRef.current.preview,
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
          onPlayerUpdate: (state) => {
            if (disposed) {
              return;
            }
            const now = Date.now();
            const previous = lastPlayerUpdateRef.current;
            if (
              previous &&
              now - previous.at < PLAYER_UPDATE_INTERVAL_MS &&
              Math.abs(state.x - previous.x) < PLAYER_UPDATE_DISTANCE &&
              Math.abs(state.z - previous.z) < PLAYER_UPDATE_DISTANCE &&
              Math.abs(state.yaw - previous.yaw) < PLAYER_UPDATE_YAW
            ) {
              return;
            }
            lastPlayerUpdateRef.current = {
              at: now,
              x: state.x,
              z: state.z,
              yaw: state.yaw,
            };
            setPlayer(state);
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

  const openMenu = useCallback(() => setMenuOpen(true), []);

  return (
    <div
      data-testid="roaming-stage"
      className="relative mt-4 h-[420px] w-full overflow-hidden rounded border border-[var(--vn-color-line)] bg-[var(--vn-color-ink-950)]"
    >
      <div ref={containerRef} data-testid="roaming-canvas" className="block h-full w-full" />
      {showHud ? (
        <>
          <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-start gap-3">
            <Minimap layout={layout} player={player} />
            <div className="pt-3 text-shadow-[0_1px_8px_rgba(0,0,0,0.7)]">
              <strong className="block font-[var(--vn-font-serif)] text-[17px] font-medium tracking-[0.12em] text-[var(--vn-color-text-strong)]">
                {preview ? '校园' : playthrough?.location.name ?? '校园'}
              </strong>
              <span className="mt-0.5 block text-[10px] tracking-[0.18em] text-[var(--vn-color-text-muted)]">
                {preview
                  ? '预览模式 · 开始新游戏后可探索'
                  : progress
                    ? `${playthrough?.location.id ?? 'loc_campus'} · 已探索 ${progress.locations.filter((item) => item.visited).length} / ${progress.locations.length}`
                    : (playthrough?.location.id ?? 'loc_campus')}
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="菜单"
            onClick={openMenu}
            className="absolute right-3 top-3 z-10 flex h-[34px] w-[34px] items-center justify-center rounded-full border border-[var(--vn-color-line-strong)] bg-[rgba(10,11,13,0.42)] text-[13px] text-[var(--vn-color-text)] backdrop-blur-md"
          >
            ≡
          </button>
          <HudMenu
            open={menuOpen}
            onOpenChange={setMenuOpen}
            preview={preview}
            currentLocationId={preview ? 'loc_campus' : playthrough?.location.id ?? 'loc_campus'}
            currentLocationName={preview ? '校园' : playthrough?.location.name ?? '校园'}
            onSelectLocation={
              preview
                ? undefined
                : (locationId) => {
                    void useGameStore.getState().enterLocation(locationId);
                  }
            }
          />
        </>
      ) : (
        <p className="pointer-events-none absolute left-3 top-3 text-xs text-[var(--vn-color-text)]">
          WASD 移动 · 鼠标转向 · E 交互
        </p>
      )}
      {preview && !sceneError ? (
        <p className="pointer-events-none absolute bottom-12 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[var(--vn-color-line)] bg-[rgba(10,11,13,0.62)] px-4 py-1.5 text-xs tracking-[0.08em] text-[var(--vn-color-text-muted)] backdrop-blur-md">
          预览模式 · 交互已禁用
        </p>
      ) : !busy && locked && activePortal ? (
        <p className="pointer-events-none absolute bottom-12 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[var(--vn-color-line-strong)] bg-[rgba(10,11,13,0.62)] px-4 py-1.5 text-xs tracking-[0.08em] text-[var(--vn-color-text)] backdrop-blur-md">
          <kbd className="mr-1.5 rounded-[2px] border border-[rgba(194,101,60,0.6)] px-1.5 py-0.5 font-[var(--vn-font-display)] text-[11px] text-[var(--vn-color-accent-strong)]">
            E
          </kbd>
          {activePortal.prompt}
        </p>
      ) : !busy && locked && activeZone ? (
        <p className="pointer-events-none absolute bottom-12 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[var(--vn-color-line-strong)] bg-[rgba(10,11,13,0.62)] px-4 py-1.5 text-xs tracking-[0.08em] text-[var(--vn-color-text)] backdrop-blur-md">
          <kbd className="mr-1.5 rounded-[2px] border border-[rgba(194,101,60,0.6)] px-1.5 py-0.5 font-[var(--vn-font-display)] text-[11px] text-[var(--vn-color-accent-strong)]">
            E
          </kbd>
          {activeZone.prompt}
        </p>
      ) : null}
      {showHud ? (
        <>
          <p className="pointer-events-none absolute bottom-4 left-3 z-10 text-[10px] tracking-[0.12em] text-[var(--vn-color-text-muted)] text-shadow-[0_1px_6px_rgba(0,0,0,0.7)]">
            <b className="font-medium text-[var(--vn-color-text)]">WASD</b> 移动 ·{' '}
            <b className="font-medium text-[var(--vn-color-text)]">Shift</b> 奔跑 ·{' '}
            <b className="font-medium text-[var(--vn-color-text)]">E</b> 交互 ·{' '}
            <b className="font-medium text-[var(--vn-color-text)]">M</b> 地图 ·{' '}
            <b className="font-medium text-[var(--vn-color-text)]">V</b> 视角（预留）
          </p>
          <span className="pointer-events-none absolute bottom-4 right-3 z-10 rounded-full border border-[var(--vn-color-line)] bg-[rgba(10,11,13,0.45)] px-3 py-1.5 text-[11px] tracking-[0.08em] text-[var(--vn-color-text-muted)] backdrop-blur-md">
            图鉴{' '}
            {progress ? `${progress.collectedFragmentCount} / ${progress.totalFragmentCount}` : '—'}
          </span>
        </>
      ) : null}
      {!locked && !sceneError ? (
        <p className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center bg-[rgba(10,11,13,0.7)] text-xs text-[var(--vn-color-text)]">
          点击画面锁定视角后开始漫游
        </p>
      ) : null}
      {mapOpen && showHud ? (
        <MapOverlay
          layout={layout}
          locationName={preview ? '校园' : playthrough?.location.name ?? '校园'}
          locationId={preview ? 'loc_campus' : playthrough?.location.id ?? 'loc_campus'}
          player={player}
          progress={progress}
          campusLayout={campusLayout}
          onClose={() => setMapOpen(false)}
        />
      ) : null}
      {sceneError ? (
        <p
          role="alert"
          className="pointer-events-none absolute inset-x-3 bottom-3 z-20 rounded bg-[rgba(60,20,18,0.85)] px-3 py-2 text-xs text-[#f3c9c4]"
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
  const interactTrigger = useGameStore((state) => state.interactTrigger);
  const enterLocation = useGameStore((state) => state.enterLocation);
  const busy = loading || pendingChoice !== null;

  if (!playthrough) {
    return null;
  }

  const layout = playthrough.layout;
  const layoutKey = `${layout.id}:${layout.layoutVersion}:${layout.schemaVersion}:${layoutFingerprint(layout)}`;
  const layoutError = checkLayoutSupport(layout);

  return (
    <section aria-label="漫游" className="mt-6 rounded-lg border border-[var(--vn-color-line)] p-4">
      <p className="text-sm font-semibold text-[var(--vn-color-text-strong)]">
        {playthrough.location.name} · {playthrough.location.id}
      </p>
      <p className="mt-2 text-xs text-[var(--vn-color-text-muted)]">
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
    </section>
  );
}
