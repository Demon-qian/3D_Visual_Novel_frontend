import type { PlaythroughProgress } from '../api/progress';

export function FragmentGallery({ progress }: { progress: PlaythroughProgress }) {
  return (
    <div className="mt-4">
      <p className="text-xs font-semibold text-slate-300">
        碎片图鉴（{progress.collectedFragmentCount} / {progress.totalFragmentCount}）
      </p>
      <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {progress.fragments.map((fragment) => (
          <li
            key={fragment.id}
            className={`rounded border px-3 py-2 text-xs ${
              fragment.collected
                ? 'border-cyan-700 bg-cyan-950/40 text-slate-100'
                : 'border-slate-800 bg-slate-900/40 text-slate-500'
            }`}
          >
            <p className="font-semibold">
              {fragment.collected ? fragment.name : '未收集'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed">
              {fragment.collected
                ? (fragment.description ?? '')
                : '继续探索校园以解锁这段回忆。'}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LocationProgress({ progress }: { progress: PlaythroughProgress }) {
  return (
    <div className="mt-4">
      <p className="text-xs font-semibold text-slate-300">地点探索</p>
      <ul className="mt-2 space-y-2">
        {progress.locations.map((location) => (
          <li
            key={location.id}
            className="rounded border border-slate-800 px-3 py-2 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-100">{location.name}</span>
              <span className="text-slate-400">
                {location.visited ? '已到访' : '未到访'} · 触发区{' '}
                {location.completedZones}/{location.totalZones}
              </span>
            </div>
            {location.zones.length > 0 ? (
              <p className="mt-1 text-[11px] text-slate-400">
                {location.zones
                  .map((zone) => `${zone.completed ? '✓' : '○'} ${zone.prompt}`)
                  .join(' · ')}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
