import { useGameStore } from '../store/useGameStore';

export function ErrorBanner() {
  const error = useGameStore((state) => state.error);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const loading = useGameStore((state) => state.loading);
  const retryPendingChoice = useGameStore((state) => state.retryPendingChoice);
  const clearError = useGameStore((state) => state.clearError);

  if (!error) {
    return null;
  }

  return (
    <section
      aria-label="错误提示"
      className="mt-4 rounded-lg border border-rose-900 bg-rose-950/40 p-3"
    >
      <p className="text-xs text-rose-200">
        {error.code}: {error.message}
        {error.requestId ? ` · ${error.requestId}` : ''}
      </p>
      <div className="mt-2 flex gap-3">
        {pendingChoice ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              void retryPendingChoice();
            }}
            className="rounded bg-rose-300 px-3 py-1 text-xs font-semibold text-slate-950 disabled:opacity-60"
          >
            重试上次选项
          </button>
        ) : null}
        <button
          type="button"
          onClick={clearError}
          className="rounded bg-slate-800 px-3 py-1 text-xs text-slate-200"
        >
          关闭
        </button>
      </div>
    </section>
  );
}
