import { useGameStore } from '../store/useGameStore';

export function LobbyPanel() {
  const session = useGameStore((state) => state.session);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const startNew = useGameStore((state) => state.startNew);
  const refreshCurrent = useGameStore((state) => state.refreshCurrent);
  const logout = useGameStore((state) => state.logout);
  const busy = loading || pendingChoice !== null;

  return (
    <section aria-label="大厅" className="mt-6 rounded-lg border border-slate-800 p-4">
      <p className="text-sm font-semibold text-slate-200">
        大厅 · {session?.user?.username ?? '玩家'}
      </p>
      <p className="mt-2 text-xs text-slate-400">从首地点开始，或恢复最近进度。</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void startNew();
          }}
          className="rounded bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-60"
        >
          开始新游戏
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void refreshCurrent();
          }}
          className="rounded bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 disabled:opacity-60"
        >
          继续游戏
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void logout();
          }}
          className="rounded bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 disabled:opacity-60"
        >
          退出登录
        </button>
      </div>
    </section>
  );
}
