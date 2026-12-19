import { useGameStore } from '../store/useGameStore';

export function RoamingPanel() {
  const playthrough = useGameStore((state) => state.playthrough);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const enterLocation = useGameStore((state) => state.enterLocation);
  const interactTrigger = useGameStore((state) => state.interactTrigger);
  const busy = loading || pendingChoice !== null;

  if (!playthrough) {
    return null;
  }

  return (
    <section aria-label="漫游" className="mt-6 rounded-lg border border-slate-800 p-4">
      <p className="text-sm font-semibold text-slate-200">
        {playthrough.location.name} · {playthrough.location.id}
      </p>
      <p className="mt-2 text-xs text-slate-400">
        布局版本 {playthrough.layout.layoutVersion} · version {playthrough.version}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void enterLocation(playthrough.location.id);
          }}
          className="rounded bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-60"
        >
          进入地点
        </button>
        {playthrough.layout.triggerZones.map((zone) => (
          <button
            key={zone.id}
            type="button"
            disabled={busy}
            onClick={() => {
              void interactTrigger(zone.id);
            }}
            className="rounded bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 disabled:opacity-60"
          >
            {zone.prompt}
          </button>
        ))}
      </div>
    </section>
  );
}
