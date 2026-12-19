import { useGameStore } from '../store/useGameStore';

export function DialoguePanel() {
  const playthrough = useGameStore((state) => state.playthrough);
  const completedNotice = useGameStore((state) => state.completedNotice);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const submitChoice = useGameStore((state) => state.submitChoice);
  const dismissCompletedNotice = useGameStore(
    (state) => state.dismissCompletedNotice,
  );
  const busy = loading || pendingChoice !== null;

  if (!playthrough) {
    return null;
  }

  if (completedNotice) {
    return (
      <section aria-label="对话" className="mt-6 rounded-lg border border-slate-800 p-4">
        <p className="text-sm text-slate-200">{completedNotice.text}</p>
        <button
          type="button"
          disabled={busy}
          onClick={dismissCompletedNotice}
          className="mt-4 rounded bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 disabled:opacity-60"
        >
          返回漫游
        </button>
      </section>
    );
  }

  const node = playthrough.visibleNode;
  const nodeId = playthrough.currentNodeId ?? node?.id ?? null;

  return (
    <section aria-label="对话" className="mt-6 rounded-lg border border-slate-800 p-4">
      {node?.speaker ? (
        <p className="text-xs font-semibold text-cyan-300">{node.speaker}</p>
      ) : null}
      <p className="mt-2 text-sm text-slate-200">{node?.text ?? '正在读取剧情…'}</p>
      <div className="mt-4 flex flex-col gap-2">
        {playthrough.visibleChoices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            disabled={busy || !nodeId}
            onClick={() => {
              if (nodeId) {
                void submitChoice(nodeId, choice.id);
              }
            }}
            className="rounded bg-slate-700 px-3 py-2 text-left text-xs font-semibold text-slate-100 disabled:opacity-60"
          >
            {choice.text}
          </button>
        ))}
      </div>
      {playthrough.fragments.length > 0 ? (
        <p className="mt-4 text-xs text-amber-300">
          已获得碎片：{playthrough.fragments.map((fragment) => fragment.name).join('、')}
        </p>
      ) : null}
      {playthrough.newFragmentIds.length > 0 ? (
        <p className="mt-2 text-xs text-amber-300">
          新碎片：{playthrough.newFragmentIds.join('、')}
        </p>
      ) : null}
    </section>
  );
}
