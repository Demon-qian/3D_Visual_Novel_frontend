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
import { useAppStore } from '../store/useAppStore';
import type { CameraMode, QualityTier } from '../store/settings';
import { audioManager } from '../audio/audio-manager';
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
  const controllerRef = useRef<RoamingController | null>(null);
  const layoutRef = useRef(layout);
  const [activeZone, setActiveZone] = useState<TriggerZone | null>(null);
  const [activePortal, setActivePortal] = useState<Portal | null>(null);
  const [locked, setLocked] = useState(false);
  const [sceneError, setSceneError] = useState<string | null>(null);
  const [visualNotice, setVisualNotice] = useState<string | null>(null);
  const [player, setPlayer] = useState<{ x: number; z: number; yaw: number } | null>(null);
  const lastPlayerUpdateRef = useRef<{
    at: number;
    x: number;
    z: number;
    yaw: number;
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuGallery, setMenuGallery] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [campusLayout, setCampusLayout] = useState<SceneLayout | null>(null);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const quality = useAppStore((state) => state.settings.quality);
  const cameraMode = useAppStore((state) => state.settings.cameraMode);
  const qualityRef = useRef<QualityTier>(quality);
  const cameraNoticeTimerRef = useRef<number | null>(null);
  const playthrough = useGameStore((state) => state.playthrough);
  const progress = useGameStore((state) => state.progress);
  const progressStatus = useGameStore((state) => state.progressStatus);
  const session = useGameStore((state) => state.session);
  const loadProgress = useGameStore((state) => state.loadProgress);
  const liveRef = useRef({
    busy,
    preview,
    mapOpen,
    onInteract,
    onActivePortalChange,
    onPortalInteract,
  });
  const mapOpenRef = useRef(mapOpen);

  /** 统一的地图开合入口：同步 ref/暂停标记，打开时释放指针锁定（M 键/快捷按钮/关闭按钮共用）。 */
  const applyMapOpen = useCallback((next: boolean) => {
    mapOpenRef.current = next;
    liveRef.current = { ...liveRef.current, mapOpen: next };
    if (next) {
      // Pointer Lock 下鼠标无法点击遮罩/关闭按钮，打开地图前先释放指针锁定。
      controllerRef.current?.releasePointerLock();
    }
    setMapOpen(next);
  }, []);

  useEffect(() => {
    layoutRef.current = layout;
    liveRef.current = {
      busy,
      preview,
      mapOpen,
      onInteract,
      onActivePortalChange,
      onPortalInteract,
    };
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
        applyMapOpen(!mapOpenRef.current);
        return;
      }
      if (event.code === 'Escape') {
        setMenuOpen(false);
        applyMapOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showHud, applyMapOpen]);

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
    qualityRef.current = quality;
  }, [quality]);

  const clearCameraNoticeTimer = useCallback(() => {
    if (cameraNoticeTimerRef.current !== null) {
      window.clearTimeout(cameraNoticeTimerRef.current);
      cameraNoticeTimerRef.current = null;
    }
  }, []);

  const showCameraNotice = useCallback(() => {
    setCameraNotice('第三人称视角开发中 · 当前为第一人称');
    clearCameraNoticeTimer();
    cameraNoticeTimerRef.current = window.setTimeout(() => {
      cameraNoticeTimerRef.current = null;
      setCameraNotice(null);
    }, 2600);
  }, [clearCameraNoticeTimer]);

  const toggleCameraMode = useCallback(() => {
    // 只读预览态交互禁用：按钮/回调均不得修改视角状态或持久化
    if (liveRef.current.preview) {
      return;
    }
    const current = useAppStore.getState().settings.cameraMode;
    const next: CameraMode = current === 'first' ? 'third' : 'first';
    useAppStore.getState().setCameraMode(next);
    // 只有进入 third（开发中占位）才弹提示；切回 first 不弹
    if (next === 'third') {
      showCameraNotice();
    } else {
      clearCameraNoticeTimer();
      setCameraNotice(null);
    }
  }, [clearCameraNoticeTimer, showCameraNotice]);

  useEffect(
    () => () => {
      clearCameraNoticeTimer();
    },
    [clearCameraNoticeTimer],
  );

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
          isPaused: () => liveRef.current.busy || liveRef.current.mapOpen,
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
            if (previous) {
              if (now - previous.at < PLAYER_UPDATE_INTERVAL_MS) {
                // 时间门控为主：持续移动/冲刺时 HUD 刷新频率上限约 10Hz
                return;
              }
              if (
                Math.abs(state.x - previous.x) < PLAYER_UPDATE_DISTANCE &&
                Math.abs(state.z - previous.z) < PLAYER_UPDATE_DISTANCE &&
                Math.abs(state.yaw - previous.yaw) < PLAYER_UPDATE_YAW
              ) {
                return;
              }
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
                audioManager.unlock();
              }
            }
          },
          onError: reportError,
          onCameraModeToggle: () => {
            if (!disposed) {
              toggleCameraMode();
            }
          },
          onVisualNotice: (notice) => {
            if (!disposed) {
              setVisualNotice(notice);
            }
          },
          onAudioCue: (cue) => {
            audioManager.playCue(cue);
          },
        },
        // 初始画质只取挂载瞬间的值；后续切换走 setQuality，不重建控制器（保留玩家位置/输入/相机）
        quality: qualityRef.current,
        ...(createRenderer ? { createRenderer } : {}),
      });
      controllerRef.current = controller;
    } catch (error) {
      canvas.remove();
      reportError(error instanceof Error ? error.message : '漫游层初始化失败');
    }
    return () => {
      disposed = true;
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
      controller?.dispose();
      canvas.remove();
    };
  }, [layoutKey, createRenderer, toggleCameraMode]);

  useEffect(() => {
    // 画质切换：只更新渲染器像素比与场景细节/雾/阴影，不 dispose/重建 WebGL
    const controller = controllerRef.current as
      | { setQuality?: (tier: QualityTier) => void }
      | null;
    controller?.setQuality?.(quality);
  }, [quality]);

  useEffect(() => {
    // 视角模式（V 键预留）：store 为唯一状态源，控制器只同步状态位
    const controller = controllerRef.current as
      | { setCameraMode?: (mode: CameraMode) => void }
      | null;
    controller?.setCameraMode?.(cameraMode);
  }, [cameraMode]);

  const openMenu = useCallback((gallery = false) => {
    setMenuGallery(gallery);
    setMenuOpen(true);
  }, []);

  const locationId = preview ? 'loc_campus' : playthrough?.location.id ?? 'loc_campus';
  const locationName = preview ? '校园' : playthrough?.location.name ?? '校园';
  const locationSubtitle = preview
    ? '预览模式 · 交互已禁用；开始新游戏后可探索'
    : progress
      ? `已探索 ${progress.locations.filter((item) => item.visited).length} / ${progress.locations.length}`
      : '已探索 —';

  return (
    <div
      data-testid="roaming-stage"
      className="fixed inset-0 z-0 h-screen w-screen overflow-hidden bg-[var(--vn-color-ink-950)]"
    >
      <div ref={containerRef} data-testid="roaming-canvas" className="block h-full w-full" />
      {showHud ? (
        <>
          <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-start gap-3">
            <Minimap layout={layout} player={player} />
            <div className="max-w-[min(52vw,420px)] pt-2 text-shadow-[0_1px_8px_rgba(0,0,0,0.75)]">
              <strong className="block font-[var(--vn-font-serif)] text-[18px] font-medium tracking-[0.12em] text-[var(--vn-color-text-strong)]">
                {`${locationName} · ${locationId}`}
              </strong>
              <span className="mt-0.5 block text-[10px] tracking-[0.16em] text-[var(--vn-color-text)] opacity-80">
                {locationSubtitle}
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="菜单"
            onClick={() => openMenu(false)}
            className="absolute right-4 top-4 z-10 flex h-[38px] w-[38px] items-center justify-center rounded-full border border-[var(--vn-color-line-strong)] bg-[rgba(10,11,13,0.52)] text-[15px] text-[var(--vn-color-text-strong)] shadow-[0_6px_20px_rgba(0,0,0,0.35)] backdrop-blur-md transition-colors hover:border-[var(--vn-color-accent-strong)] hover:text-[var(--vn-color-text-strong)]"
          >
            ≡
          </button>
          <div className="absolute right-4 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-2">
            <button
              type="button"
              aria-label="地图"
              title="地图（M）"
              aria-pressed={mapOpen}
              onClick={() => applyMapOpen(!mapOpenRef.current)}
              className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[var(--vn-color-line)] bg-[rgba(10,11,13,0.52)] text-[10px] tracking-[0.06em] text-[var(--vn-color-text)] shadow-[0_6px_20px_rgba(0,0,0,0.35)] backdrop-blur-md transition-colors hover:border-[var(--vn-color-line-strong)] hover:text-[var(--vn-color-text-strong)]"
            >
              地图
            </button>
            <button
              type="button"
              aria-label="图鉴"
              title="图鉴"
              onClick={() => openMenu(true)}
              className="flex h-[40px] w-[40px] items-center justify-center rounded-full border border-[var(--vn-color-line)] bg-[rgba(10,11,13,0.52)] text-[10px] tracking-[0.06em] text-[var(--vn-color-text)] shadow-[0_6px_20px_rgba(0,0,0,0.35)] backdrop-blur-md transition-colors hover:border-[var(--vn-color-line-strong)] hover:text-[var(--vn-color-text-strong)]"
            >
              图鉴
            </button>
          </div>
          <HudMenu
            key={menuGallery ? 'menu-gallery' : 'menu-main'}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            preview={preview}
            defaultGalleryOpen={menuGallery}
            currentLocationId={locationId}
            currentLocationName={locationName}
            onSelectLocation={
              preview
                ? undefined
                : (selectedLocationId) => {
                    void useGameStore.getState().enterLocation(selectedLocationId);
                  }
            }
          />
        </>
      ) : (
        <p className="pointer-events-none absolute left-4 top-4 text-xs text-[var(--vn-color-text)]">
          WASD 移动 · 鼠标转向 · E 交互
        </p>
      )}
      {cameraNotice ? (
        <p
          role="status"
          className="pointer-events-none absolute bottom-20 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[var(--vn-color-line)] bg-[rgba(10,11,13,0.68)] px-4 py-1.5 text-xs tracking-[0.08em] text-[var(--vn-color-text)] backdrop-blur-md"
        >
          {cameraNotice}
        </p>
      ) : null}
      {visualNotice ? (
        <p
          role="status"
          data-testid="glb-fallback-notice"
          className="pointer-events-none absolute left-1/2 top-16 z-10 max-w-[min(80vw,560px)] -translate-x-1/2 rounded-full border border-[rgba(194,101,60,0.55)] bg-[rgba(10,11,13,0.72)] px-4 py-1.5 text-center text-[11px] tracking-[0.06em] text-[var(--vn-color-text)] backdrop-blur-md"
        >
          {visualNotice}
        </p>
      ) : null}
      {preview && !sceneError ? (
        <p className="pointer-events-none absolute bottom-14 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[var(--vn-color-line)] bg-[rgba(10,11,13,0.62)] px-4 py-1.5 text-xs tracking-[0.08em] text-[var(--vn-color-text-muted)] backdrop-blur-md">
          预览模式 · 交互已禁用
        </p>
      ) : !busy && locked && activePortal ? (
        <p className="pointer-events-none absolute bottom-14 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[var(--vn-color-line-strong)] bg-[rgba(10,11,13,0.62)] px-4 py-1.5 text-xs tracking-[0.08em] text-[var(--vn-color-text)] backdrop-blur-md">
          <kbd className="mr-1.5 rounded-[2px] border border-[rgba(194,101,60,0.6)] px-1.5 py-0.5 font-[var(--vn-font-display)] text-[11px] text-[var(--vn-color-accent-strong)]">
            E
          </kbd>
          {activePortal.prompt}
        </p>
      ) : !busy && locked && activeZone ? (
        <p className="pointer-events-none absolute bottom-14 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[var(--vn-color-line-strong)] bg-[rgba(10,11,13,0.62)] px-4 py-1.5 text-xs tracking-[0.08em] text-[var(--vn-color-text)] backdrop-blur-md">
          <kbd className="mr-1.5 rounded-[2px] border border-[rgba(194,101,60,0.6)] px-1.5 py-0.5 font-[var(--vn-font-display)] text-[11px] text-[var(--vn-color-accent-strong)]">
            E
          </kbd>
          {activeZone.prompt}
        </p>
      ) : null}
      {showHud ? (
        <>
          <p className="pointer-events-none absolute bottom-4 left-4 z-10 rounded-full border border-[var(--vn-color-line)] bg-[rgba(10,11,13,0.48)] px-3 py-1.5 text-[10px] tracking-[0.12em] text-[var(--vn-color-text-muted)] backdrop-blur-md">
            <b className="font-medium text-[var(--vn-color-text)]">WASD</b> 移动 ·{' '}
            <b className="font-medium text-[var(--vn-color-text)]">Shift</b> 奔跑 ·{' '}
            <b className="font-medium text-[var(--vn-color-text)]">E</b> 交互 ·{' '}
            <b className="font-medium text-[var(--vn-color-text)]">M</b> 地图 ·{' '}
            <button
              type="button"
              title="第三人称视角开发中"
              onClick={toggleCameraMode}
              className="pointer-events-auto cursor-pointer font-[inherit] text-[10px] tracking-[inherit] text-[var(--vn-color-text-muted)] underline decoration-dotted underline-offset-2 hover:text-[var(--vn-color-text)]"
            >
              <b className="font-medium text-[var(--vn-color-text)]">V</b> 视角（预留/开发中）
            </button>
          </p>
          <span className="pointer-events-none absolute bottom-4 right-4 z-10 rounded-full border border-[var(--vn-color-line)] bg-[rgba(10,11,13,0.48)] px-3 py-1.5 text-[11px] tracking-[0.08em] text-[var(--vn-color-text-muted)] backdrop-blur-md">
            图鉴{' '}
            {progress ? `${progress.collectedFragmentCount} / ${progress.totalFragmentCount}` : '—'}
          </span>
        </>
      ) : null}
      {!locked && !sceneError ? (
        <div className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center">
          <p className="rounded-full border border-[var(--vn-color-line-strong)] bg-[rgba(10,11,13,0.6)] px-5 py-2 text-xs tracking-[0.08em] text-[var(--vn-color-text)] shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md">
            点击画面锁定视角后开始漫游
          </p>
        </div>
      ) : null}
      {mapOpen && showHud ? (
        <MapOverlay
          layout={layout}
          locationName={preview ? '校园' : playthrough?.location.name ?? '校园'}
          locationId={preview ? 'loc_campus' : playthrough?.location.id ?? 'loc_campus'}
          player={player}
          progress={progress}
          campusLayout={campusLayout}
          onClose={() => applyMapOpen(false)}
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
    <section aria-label="漫游" className="fixed inset-0 h-screen w-screen overflow-hidden">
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
