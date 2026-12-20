import { useEffect } from 'react';
import { useGameStore } from '../store/useGameStore';
import type { PlaythroughProgress } from '../api/progress';

function FragmentGallery({ progress }: { progress: PlaythroughProgress }) {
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

function LocationProgress({ progress }: { progress: PlaythroughProgress }) {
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

export function LobbyPanel() {
  const session = useGameStore((state) => state.session);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const progress = useGameStore((state) => state.progress);
  const progressStatus = useGameStore((state) => state.progressStatus);
  const progressError = useGameStore((state) => state.progressError);
  const startNew = useGameStore((state) => state.startNew);
  const refreshCurrent = useGameStore((state) => state.refreshCurrent);
  const loadProgress = useGameStore((state) => state.loadProgress);
  const logout = useGameStore((state) => state.logout);
  const busy = loading || pendingChoice !== null;
  const authenticated = session?.authenticated === true;

  useEffect(() => {
    if (authenticated && progressStatus === 'idle') {
      void loadProgress();
    }
  }, [authenticated, progressStatus, loadProgress]);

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
            void loadProgress();
          }}
          className="rounded bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 disabled:opacity-60"
        >
          刷新图鉴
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
      {progressStatus === 'error' && progressError ? (
        <div className="mt-4 rounded border border-rose-800 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
          <p role="alert">图鉴加载失败：{progressError.message}</p>
          <p className="mt-1 text-[11px] text-rose-300/80">
            错误码 {progressError.code}
            {progressError.requestId ? ` · 请求 ${progressError.requestId}` : ''}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void loadProgress();
            }}
            className="mt-2 rounded bg-rose-700 px-3 py-1.5 text-xs font-semibold text-slate-50 disabled:opacity-60"
          >
            重新加载图鉴
          </button>
        </div>
      ) : progressStatus === 'ready' && progress ? (
        <>
          <FragmentGallery progress={progress} />
          <LocationProgress progress={progress} />
        </>
      ) : progressStatus === 'error' ? (
        <div className="mt-4 rounded border border-rose-800 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
          <p role="alert">图鉴加载失败</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void loadProgress();
            }}
            className="mt-2 rounded bg-rose-700 px-3 py-1.5 text-xs font-semibold text-slate-50 disabled:opacity-60"
          >
            重新加载图鉴
          </button>
        </div>
      ) : (
        <p className="mt-4 text-xs text-slate-500">图鉴加载中…</p>
      )}
    </section>
  );
}
