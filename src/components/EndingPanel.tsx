import { useGameStore } from '../store/useGameStore';

export function EndingPanel() {
  const playthrough = useGameStore((state) => state.playthrough);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const startNew = useGameStore((state) => state.startNew);
  const returnToLobby = useGameStore((state) => state.returnToLobby);
  const busy = loading || pendingChoice !== null;

  return (
    <section aria-label="结局" className="mt-6 rounded-lg border border-slate-800 p-4">
      <p className="text-sm font-semibold text-cyan-300">
        结局 · {playthrough?.endingType ?? '未知'}
      </p>
      <p className="mt-3 text-sm text-slate-200">
        {playthrough?.visibleNode?.text ?? '剧情已结束'}
      </p>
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
          onClick={returnToLobby}
          className="rounded bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 disabled:opacity-60"
        >
          返回大厅
        </button>
      </div>
    </section>
  );
}
