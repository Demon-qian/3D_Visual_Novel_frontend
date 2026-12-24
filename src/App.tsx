import { lazy, Suspense, useEffect, useRef } from 'react';
import { fetchHealth } from './api/client';
import { AuthPanel } from './components/AuthPanel';
import { EndingPanel } from './components/EndingPanel';
import { ErrorBanner } from './components/ErrorBanner';
import { LobbyPanel } from './components/LobbyPanel';
import { audioManager } from './audio/audio-manager';
import { audioSceneForLocation } from './store/settings';
import { useAppStore, type BackendStatus } from './store/useAppStore';
import { useGameStore } from './store/useGameStore';
import { DialoguePanel } from './vn/DialoguePanel';

// 漫游层依赖 Three.js，只在进入 roaming 模式时按需加载，保持首屏轻量。
const RoamingPanel = lazy(() =>
  import('./components/RoamingPanel').then((module) => ({
    default: module.RoamingPanel,
  })),
);

const PreviewRoamingStage = lazy(() =>
  import('./components/PreviewRoamingStage').then((module) => ({
    default: module.PreviewRoamingStage,
  })),
);

const STATUS_LABEL: Record<BackendStatus, string> = {
  idle: '尚未检查',
  checking: '检查中…',
  ok: '后端已连接',
  error: '后端连接失败',
};

const MODE_LABEL = {
  lobby: '大厅',
  roaming: '漫游',
  dialogue: '对话',
  ending: '结局',
} as const;

export default function App() {
  const backendStatus = useAppStore((state) => state.backendStatus);
  const backendMessage = useAppStore((state) => state.backendMessage);
  const setBackendStatus = useAppStore((state) => state.setBackendStatus);
  const mode = useGameStore((state) => state.mode);
  const session = useGameStore((state) => state.session);
  const playthrough = useGameStore((state) => state.playthrough);
  const error = useGameStore((state) => state.error);
  const loading = useGameStore((state) => state.loading);
  const bootstrap = useGameStore((state) => state.bootstrap);
  const loadPreview = useGameStore((state) => state.loadPreview);
  const preview = useGameStore((state) => state.preview);
  const previewStatus = useGameStore((state) => state.previewStatus);
  const previewError = useGameStore((state) => state.previewError);
  const healthController = useRef<AbortController | null>(null);
  const settingsMuted = useAppStore((state) => state.settings.muted);
  const settingsVolume = useAppStore((state) => state.settings.volume);
  // 未开局（无 active 存档且无 ended 存档）时加载只读校园预览；
  // ended 存档先在结局页展示（开始新游戏 / 返回大厅），返回大厅后进入预览。
  const needsPreview =
    session?.authenticated === true &&
    mode === 'lobby' &&
    playthrough === null;

  // 阶段六音频：静音/音量随设置即时同步到全局音频管理器（不创建 AudioContext）
  useEffect(() => {
    audioManager.setMuted(settingsMuted);
  }, [settingsMuted]);

  useEffect(() => {
    audioManager.setVolume(settingsVolume);
  }, [settingsVolume]);

  // 阶段六音频：按模式/地点切换场景（campus/library/old_building/rooftop/dialogue/ending）
  const audioScene =
    mode === 'dialogue'
      ? 'dialogue'
      : mode === 'ending'
        ? 'ending'
        : audioSceneForLocation(playthrough?.location.id ?? 'loc_campus');

  useEffect(() => {
    // 仅在已解锁（首次交互后）时切换场景；未解锁时 setScene 只记下目标场景，解锁后自动启动；
    // 未认证（登录页/退出后）清空场景，避免登录页首次解锁时播放上一场景环境音。
    audioManager.setScene(session?.authenticated === true ? audioScene : null);
  }, [session?.authenticated, audioScene]);

  // 阶段六音频：用户交互解锁；监听常驻（解锁失败/退出登录 close 后下一次交互可重试，不会永久静默）
  useEffect(() => {
    const unlockOnGesture = (): void => {
      // 以真实上下文运行态判断：context 被外部/系统关闭时 isUnlocked 仍可能为 true，仍需重走 unlock 重建
      if (audioManager.getContextState() === 'running') {
        return;
      }
      audioManager.unlock();
    };
    window.addEventListener('pointerdown', unlockOnGesture);
    window.addEventListener('keydown', unlockOnGesture);
    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };
  }, []);

  useEffect(() => {
    if (session?.authenticated === false && mode === 'lobby') {
      audioManager.close();
    }
  }, [session?.authenticated, mode]);

  useEffect(() => {
    const handleVisibility = (): void => {
      if (document.hidden) {
        audioManager.suspend();
      } else {
        audioManager.resume();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      audioManager.close();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void bootstrap(controller.signal);
    return () => controller.abort();
  }, [bootstrap]);

  useEffect(() => {
    if (!needsPreview) {
      return;
    }
    const controller = new AbortController();
    void loadPreview(controller.signal);
    return () => controller.abort();
  }, [needsPreview, loadPreview]);

  useEffect(
    () => () => {
      healthController.current?.abort();
    },
    [],
  );

  const handleCheckHealth = async (): Promise<void> => {
    healthController.current?.abort();
    const controller = new AbortController();
    healthController.current = controller;
    setBackendStatus('checking');
    try {
      const health = await fetchHealth(controller.signal);
      setBackendStatus('ok', `${health.status} · ${health.service}`);
    } catch (healthError) {
      if (!controller.signal.aborted) {
        setBackendStatus(
          'error',
          healthError instanceof Error ? healthError.message : '未知错误',
        );
      }
    }
  };

  const sessionLabel = loading
    ? '恢复中…'
    : error && !session
      ? '恢复失败'
      : session?.authenticated
        ? `已登录：${session.user?.username ?? '未知用户'}`
        : '未登录';

  const authFooter = (
    <div className="mt-5 space-y-1.5 text-[11px] leading-relaxed text-[var(--vn-color-text-muted)]">
      <h1 className="font-[var(--vn-font-serif)] text-[13px] font-semibold tracking-[0.14em] text-[var(--vn-color-text)]">
        3D 视觉小说
      </h1>
      <p>工程底座已就绪</p>
      <p>{`会话恢复：${sessionLabel}`}</p>
      <p>{`当前模式：${MODE_LABEL[mode]}`}</p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            void handleCheckHealth();
          }}
          disabled={backendStatus === 'checking'}
          className="rounded-[2px] border border-[var(--vn-color-line-strong)] bg-transparent px-3 py-1.5 text-[11px] text-[var(--vn-color-text)] transition-colors hover:border-[var(--vn-color-accent-strong)] hover:text-[var(--vn-color-text-strong)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          检查后端连接
        </button>
        <span>{STATUS_LABEL[backendStatus]}</span>
      </div>
      {backendMessage ? <p className="text-[10px] opacity-80">{backendMessage}</p> : null}
    </div>
  );

  if (!session?.authenticated) {
    return <AuthPanel footer={authFooter} />;
  }

  const stageFallback = (
    <p
      role="status"
      className="flex min-h-screen items-center justify-center text-xs text-[var(--vn-color-text-muted)]"
    >
      正在加载 3D 场景…
    </p>
  );

  // 3D 舞台与只读预览为全视口沉浸式布局：不套页面卡片、不留白，HUD 悬浮在场景上。
  if (
    mode === 'roaming' ||
    (mode === 'lobby' && previewStatus === 'ready' && preview !== null)
  ) {
    return (
      <main
        aria-label="游戏主界面"
        className="relative h-screen w-screen overflow-hidden bg-[var(--vn-color-ink-950)] text-[var(--vn-color-text)]"
      >
        {mode === 'roaming' ? (
          <Suspense fallback={stageFallback}>
            <RoamingPanel />
          </Suspense>
        ) : preview ? (
          <Suspense fallback={stageFallback}>
            <PreviewRoamingStage
              layout={preview.layout}
              locationId={preview.locationId}
              locationName="校园"
            />
          </Suspense>
        ) : null}
        <div className="pointer-events-none absolute inset-x-4 top-4 z-30 flex justify-center">
          <div className="pointer-events-auto">
            <ErrorBanner />
          </div>
        </div>
      </main>
    );
  }

  // 所有非 3D 主页面（对话/结局/图鉴回退）共用全视口外壳：不再套居中窄容器。
  return (
    <main
      aria-label="游戏主界面"
      className="relative min-h-screen w-screen overflow-x-hidden bg-[var(--vn-color-ink-950)] text-[var(--vn-color-text)]"
    >
      <div className="pointer-events-none absolute inset-x-4 top-4 z-30 flex justify-center">
        <div className="pointer-events-auto w-full max-w-[min(760px,100%)]">
          <ErrorBanner />
        </div>
      </div>

      {mode === 'lobby' ? (
        <div className="relative min-h-screen w-full">
          <LobbyPanel />
          {previewStatus === 'error' && previewError ? (
            <section
              aria-label="校园预览"
              className="absolute inset-x-0 bottom-8 z-20 mx-auto w-[min(720px,calc(100%-2rem))] rounded-lg border border-[rgba(192,90,80,0.6)] bg-[rgba(40,18,18,0.94)] p-5 text-sm text-[#f3c9c4] shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
            >
              <p role="alert">
                校园预览加载失败：{previewError.message}（{previewError.code}）
              </p>
              <button
                type="button"
                onClick={() => {
                  void loadPreview();
                }}
                className="mt-3 rounded bg-[var(--vn-color-danger)] px-4 py-2 text-xs font-semibold text-[var(--vn-color-accent-ink)]"
              >
                重新加载预览
              </button>
            </section>
          ) : needsPreview ? (
            <p
              role="status"
              className="pointer-events-none absolute bottom-8 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[var(--vn-color-line-strong)] bg-[rgba(10,11,13,0.82)] px-4 py-1.5 text-xs tracking-[0.08em] text-[var(--vn-color-text)] backdrop-blur-md"
            >
              正在加载校园预览…
            </p>
          ) : null}
        </div>
      ) : mode === 'dialogue' ? (
        <DialoguePanel />
      ) : (
        <EndingPanel />
      )}
    </main>
  );
}
