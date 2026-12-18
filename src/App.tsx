import { fetchHealth } from './api/client';
import { useAppStore, type BackendStatus } from './store/useAppStore';

const STATUS_LABEL: Record<BackendStatus, string> = {
  idle: '尚未检查',
  checking: '检查中…',
  ok: '后端已连接',
  error: '后端连接失败',
};

export default function App() {
  const backendStatus = useAppStore((state) => state.backendStatus);
  const backendMessage = useAppStore((state) => state.backendMessage);
  const setBackendStatus = useAppStore((state) => state.setBackendStatus);

  const handleCheckHealth = async (): Promise<void> => {
    setBackendStatus('checking');
    try {
      const health = await fetchHealth();
      setBackendStatus('ok', `${health.status} · ${health.service}`);
    } catch (error) {
      setBackendStatus('error', error instanceof Error ? error.message : '未知错误');
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <section className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/70 p-8 shadow-2xl">
        <p className="text-xs font-semibold tracking-[0.3em] text-cyan-400">PROJECT BASELINE</p>
        <h1 className="mt-3 text-3xl font-bold text-slate-50">3D 视觉小说</h1>
        <p className="mt-2 text-sm text-slate-400">工程底座已就绪</p>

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
