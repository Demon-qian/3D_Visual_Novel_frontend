import { useEffect } from 'react';
import { useGameStore } from '../store/useGameStore';
import { FragmentGallery, LocationProgress } from './ProgressGallery';

/**
 * 图鉴面板（阶段六静态稿：旧纸张卷宗）。
 * 登录后不再有独立大厅页；此面板在无 active 存档且预览不可用时作为档案册入口与图鉴展示，
 * 新游戏/继续/退出等主入口收在右上菜单与结局页。
 * 布局：全视口纸页，不再套居中窄容器；图鉴区随屏幕宽度自适应多列。
 */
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

  const visitedCount = progress
    ? progress.locations.filter((location) => location.visited).length
    : 0;
  const zoneCompleted = progress
    ? progress.locations.reduce((sum, location) => sum + location.completedZones, 0)
    : 0;
  const zoneTotal = progress
    ? progress.locations.reduce((sum, location) => sum + location.totalZones, 0)
    : 0;

  return (
    <section aria-label="大厅" className="vn-page flex flex-col overflow-hidden">
      <div className="vn-scene pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
      <div className="vn-paper vn-cut-tr relative flex min-h-screen w-full flex-1 flex-col p-[clamp(20px,4vw,56px)]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--vn-color-paper-line)] pb-4">
          <div>
            <span className="vn-eyebrow">Fragment Dossier</span>
            <h2 className="mt-1 font-[var(--vn-font-serif)] text-[clamp(26px,3.2vw,44px)] font-semibold tracking-[0.08em]">
              回忆碎片图鉴
            </h2>
            <p className="mt-2 text-xs text-[var(--vn-color-paper-ink-soft)] sm:text-sm">
              档案员 {session?.user?.username ?? '玩家'} · 从首地点开始，或恢复最近进度。
            </p>
          </div>
          <div className="flex flex-wrap items-baseline justify-end gap-x-5 gap-y-1 text-[11px] tracking-[0.08em] text-[var(--vn-color-paper-ink-soft)] sm:text-sm">
            <span>
              已收集
              <b className="ml-1.5 font-[var(--vn-font-display)] text-lg font-normal text-[#9c4a27] sm:text-2xl">
                {progress ? `${progress.collectedFragmentCount} / ${progress.totalFragmentCount}` : '—'}
              </b>
            </span>
            <span>
              到访
              <b className="ml-1.5 font-[var(--vn-font-display)] text-lg font-normal text-[var(--vn-color-paper-ink)] sm:text-2xl">
                {progress ? `${visitedCount} / ${progress.locations.length}` : '—'}
              </b>
            </span>
            <span>
              触发区
              <b className="ml-1.5 font-[var(--vn-font-display)] text-lg font-normal text-[var(--vn-color-paper-ink)] sm:text-2xl">
                {progress ? `${zoneCompleted} / ${zoneTotal}` : '—'}
              </b>
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void startNew();
            }}
            className="vn-btn-archive vn-btn-archive-primary vn-cut-tr"
          >
            开始新游戏
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void refreshCurrent();
            }}
            className="vn-btn-archive"
          >
            继续游戏
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void loadProgress();
            }}
            className="vn-btn-archive"
          >
            刷新图鉴
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void logout();
            }}
            className="vn-btn-archive vn-btn-archive-ghost"
          >
            退出登录
          </button>
        </div>

        {progressStatus === 'error' && progressError ? (
          <div
            role="alert"
            className="mt-4 border border-[rgba(156,74,39,0.4)] bg-[rgba(194,101,60,0.1)] px-3 py-2 text-xs text-[var(--vn-color-paper-ink)]"
          >
            <p>图鉴加载失败：{progressError.message}</p>
            <p className="mt-1 text-[11px] text-[var(--vn-color-paper-ink-soft)]">
              错误码 {progressError.code}
              {progressError.requestId ? ` · 请求 ${progressError.requestId}` : ''}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void loadProgress();
              }}
              className="vn-btn-archive mt-2 px-3 py-1.5 text-xs"
            >
              重新加载图鉴
            </button>
          </div>
        ) : progressStatus === 'ready' && progress ? (
          <>
            <FragmentGallery progress={progress} variant="page" />
            <LocationProgress progress={progress} variant="page" />
          </>
        ) : progressStatus === 'error' ? (
          <div
            role="alert"
            className="mt-4 border border-[rgba(156,74,39,0.4)] bg-[rgba(194,101,60,0.1)] px-3 py-2 text-xs text-[var(--vn-color-paper-ink)]"
          >
            <p>图鉴加载失败</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                void loadProgress();
              }}
              className="vn-btn-archive mt-2 px-3 py-1.5 text-xs"
            >
              重新加载图鉴
            </button>
          </div>
        ) : (
          <p className="mt-4 text-xs text-[var(--vn-color-paper-ink-soft)]">图鉴加载中…</p>
        )}
      </div>
    </section>
  );
}
