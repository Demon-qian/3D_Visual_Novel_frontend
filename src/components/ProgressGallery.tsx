import type { PlaythroughProgress } from '../api/progress';

export function FragmentGallery({ progress }: { progress: PlaythroughProgress }) {
  return (
    <div className="mt-4">
      <p className="text-xs font-semibold tracking-[0.08em] text-[var(--vn-color-paper-ink)]">
        碎片图鉴（{progress.collectedFragmentCount} / {progress.totalFragmentCount}）
      </p>
      <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {progress.fragments.map((fragment, index) => (
          <li
            key={fragment.id}
            className={`rounded-[2px] border px-3 py-2 text-xs ${
              fragment.collected
                ? 'border-[rgba(156,74,39,0.34)] bg-[var(--vn-color-paper-50)] text-[var(--vn-color-paper-ink)]'
                : 'border-dashed border-[var(--vn-color-paper-line)] bg-[rgba(38,33,26,0.025)] text-[var(--vn-color-paper-ink-soft)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">
                {fragment.collected ? fragment.name : '未收集'}
              </p>
              <span
                className={`font-[var(--vn-font-display)] text-[10px] tracking-[0.12em] ${
                  fragment.collected ? 'text-[#9c4a27]' : ''
                }`}
              >
                {String(index + 1).padStart(2, '0')}
              </span>
            </div>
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

/**
 * 地点探索卡：按已确认静态稿只显示“触发区 x / y”进度数字与细进度条，不列 prompt，
 * 避免泄露未到访地点的触发区提示。
 */
export function LocationProgress({ progress }: { progress: PlaythroughProgress }) {
  return (
    <div className="mt-4">
      <p className="text-xs font-semibold tracking-[0.08em] text-[var(--vn-color-paper-ink)]">
        地点探索
      </p>
      <ul className="mt-2 space-y-2">
        {progress.locations.map((location) => {
          const percent =
            location.totalZones > 0
              ? Math.min(
                  100,
                  Math.round((location.completedZones / location.totalZones) * 100),
                )
              : 0;
          return (
            <li
              key={location.id}
              data-testid={`location-progress-${location.id}`}
              className="border-t-2 border-[var(--vn-color-paper-ink)] bg-[rgba(255,252,244,0.3)] px-3 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-[var(--vn-font-serif)] font-semibold tracking-[0.06em] text-[var(--vn-color-paper-ink)]">
                  {location.name}
                </span>
                <span className="text-[10px] text-[var(--vn-color-paper-ink-soft)]">
                  {location.visited ? '已到访' : '未到访'}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2 text-[10px] text-[var(--vn-color-paper-ink-soft)]">
                <span>触发区</span>
                <div className="relative h-[2px] flex-1 bg-[var(--vn-color-paper-line)]">
                  <i
                    className="absolute inset-y-0 left-0 bg-[var(--vn-color-accent)]"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <b className="font-[var(--vn-font-display)] text-[11px] font-normal text-[var(--vn-color-paper-ink)]">
                  {location.completedZones} / {location.totalZones}
                </b>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
