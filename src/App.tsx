import { lazy, Suspense, useEffect, useRef } from 'react';
import { fetchHealth } from './api/client';
import type { PlaythroughState } from './api/playthrough';
import { AuthPanel } from './components/AuthPanel';
import { EndingPanel } from './components/EndingPanel';
import { ErrorBanner } from './components/ErrorBanner';
import { LobbyPanel } from './components/LobbyPanel';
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

function describePlaythrough(playthrough: PlaythroughState | null): string {
  if (!playthrough) {
    return '暂无进行中游戏';
  }
  const nodeId =
    playthrough.visibleNode?.id ?? playthrough.currentNodeId ?? playthrough.endingNodeId;
  const status = playthrough.status === 'ended' ? '已结束' : '进行中';
  return `${status} · ${playthrough.location.id} · version ${playthrough.version}${
    nodeId ? ` · 节点 ${nodeId}` : ''
  }`;
}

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
  // 未开局（无 active 存档且无 ended 存档）时加载只读校园预览；
  // ended 存档先在结局页展示（开始新游戏 / 返回大厅），返回大厅后进入预览。
  const needsPreview =
    session?.authenticated === true &&
    mode === 'lobby' &&
    playthrough === null;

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

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <section className="w-full max-w-5xl rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-2xl">
        <p className="text-xs font-semibold tracking-[0.3em] text-cyan-400">PROJECT BASELINE</p>
        <h1 className="mt-3 text-3xl font-bold text-slate-50">3D 视觉小说</h1>
        <p className="mt-2 text-sm text-slate-400">工程底座已就绪</p>

        <section aria-label="会话恢复" className="mt-6 rounded-lg border border-slate-800 p-4">
          <p className="text-sm font-semibold text-slate-200">会话恢复：{sessionLabel}</p>
          <p className="mt-2 text-xs text-slate-400">当前模式：{MODE_LABEL[mode]}</p>
          {session?.authenticated ? (
            <p className="mt-2 text-xs text-slate-400">
              当前进度：{describePlaythrough(playthrough)}
            </p>
          ) : null}
        </section>

        <ErrorBanner />

        {mode === 'lobby' ? (
          previewStatus === 'ready' && preview ? (
            <Suspense
              fallback={
                <p role="status" className="mt-6 text-xs text-slate-400">
                  正在加载 3D 场景…
                </p>
              }
            >
              <PreviewRoamingStage
                layout={preview.layout}
                locationId={preview.locationId}
                locationName="校园"
              />
            </Suspense>
          ) : (
            <>
              {previewStatus === 'error' && previewError ? (
                <section
                  aria-label="校园预览"
                  className="mt-6 rounded-lg border border-rose-800 p-4 text-xs text-rose-200"
                >
                  <p role="alert">
                    校园预览加载失败：{previewError.message}（{previewError.code}）
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void loadPreview();
                    }}
                    className="mt-2 rounded bg-rose-700 px-3 py-1.5 text-xs font-semibold text-slate-50"
                  >
                    重新加载预览
                  </button>
                </section>
              ) : needsPreview ? (
                <p role="status" className="mt-6 text-xs text-slate-400">
                  正在加载校园预览…
                </p>
              ) : null}
              <LobbyPanel />
            </>
          )
        ) : mode === 'roaming' ? (
          <Suspense
            fallback={
              <p role="status" className="mt-6 text-xs text-slate-400">
                正在加载 3D 场景…
              </p>
            }
          >
            <RoamingPanel />
          </Suspense>
        ) : mode === 'dialogue' ? (
          <DialoguePanel />
        ) : (
          <EndingPanel />
        )}

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              void handleCheckHealth();
            }}
            disabled={backendStatus === 'checking'}
            className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            检查后端连接
          </button>
          <span className="text-sm text-slate-300">{STATUS_LABEL[backendStatus]}</span>
        </div>

        {backendMessage ? <p className="mt-3 text-xs text-slate-400">{backendMessage}</p> : null}
      </section>
    </main>
  );
}
