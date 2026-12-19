import { useEffect, useState } from 'react';
import { ApiError, fetchHealth } from './api/client';
import {
  bootstrapSession,
  type SessionBootstrapResult,
} from './api/session-bootstrap';
import { useAppStore, type BackendStatus } from './store/useAppStore';

const STATUS_LABEL: Record<BackendStatus, string> = {
  idle: '尚未检查',
  checking: '检查中…',
  ok: '后端已连接',
  error: '后端连接失败',
};

type BootstrapState =
  | { status: 'loading'; result: null; error: null }
  | { status: 'ready'; result: SessionBootstrapResult; error: null }
  | { status: 'error'; result: null; error: string };

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    return `${error.code}: ${error.message}`;
  }
  return error instanceof Error ? error.message : '未知错误';
}

function describePlaythrough(result: SessionBootstrapResult): string {
  const playthrough = result.currentPlaythrough?.playthrough;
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
  const [bootstrap, setBootstrap] = useState<BootstrapState>({
    status: 'loading',
    result: null,
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    void bootstrapSession(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setBootstrap({ status: 'ready', result, error: null });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setBootstrap({ status: 'error', result: null, error: describeError(error) });
        }
      });
    return () => controller.abort();
  }, []);

  const handleCheckHealth = async (): Promise<void> => {
    setBackendStatus('checking');
    try {
      const health = await fetchHealth();
      setBackendStatus('ok', `${health.status} · ${health.service}`);
    } catch (error) {
      setBackendStatus('error', error instanceof Error ? error.message : '未知错误');
    }
  };

  const session = bootstrap.result?.session;
  const sessionLabel =
    bootstrap.status === 'loading'
      ? '恢复中…'
      : bootstrap.status === 'error'
        ? '恢复失败'
        : session?.authenticated
          ? `已登录：${session.user?.username ?? '未知用户'}`
          : '未登录';

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <section className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-2xl">
        <p className="text-xs font-semibold tracking-[0.3em] text-cyan-400">PROJECT BASELINE</p>
        <h1 className="mt-3 text-3xl font-bold text-slate-50">3D 视觉小说</h1>
        <p className="mt-2 text-sm text-slate-400">工程底座已就绪</p>

        <section aria-label="会话恢复" className="mt-6 rounded-lg border border-slate-800 p-4">
          <p className="text-sm font-semibold text-slate-200">会话恢复：{sessionLabel}</p>
          {bootstrap.status === 'ready' && session?.authenticated ? (
            <p className="mt-2 text-xs text-slate-400">
              当前进度：{describePlaythrough(bootstrap.result)}
            </p>
          ) : null}
          {bootstrap.status === 'error' ? (
            <p className="mt-2 text-xs text-rose-300">会话恢复失败：{bootstrap.error}</p>
          ) : null}
        </section>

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
