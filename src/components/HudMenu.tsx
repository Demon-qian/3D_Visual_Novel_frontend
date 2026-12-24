import { useEffect, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { fetchLocations, type LocationSummary } from '../api/locations';
import { FragmentGallery, LocationProgress } from './ProgressGallery';
import { useAppStore } from '../store/useAppStore';
import { audioManager } from '../audio/audio-manager';
import { QUALITY_LABELS, type QualityTier } from '../store/settings';

export interface HudMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 预览态（无 active 存档）：继续游戏禁用、开始新游戏为主入口。 */
  preview: boolean;
  currentLocationId: string;
  currentLocationName: string;
  onSelectLocation?: (locationId: string) => void;
  /** 从 HUD 图鉴快捷按钮打开菜单时，直接展开图鉴折叠区。 */
  defaultGalleryOpen?: boolean;
}

/**
 * 右上菜单（档案目录抽屉）：新游戏/继续/图鉴/地图/设置/退出收进此菜单；
 * 兜底“快捷切换（备用）”折叠为低对比小号链接。
 */
export function HudMenu({
  open,
  onOpenChange,
  preview,
  currentLocationId,
  currentLocationName,
  onSelectLocation,
  defaultGalleryOpen = false,
}: HudMenuProps) {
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
  const settings = useAppStore((state) => state.settings);
  const setMuted = useAppStore((state) => state.setMuted);
  const setVolume = useAppStore((state) => state.setVolume);
  const setQuality = useAppStore((state) => state.setQuality);
  const setCameraMode = useAppStore((state) => state.setCameraMode);
  const busy = loading || pendingChoice !== null;
  const [locations, setLocations] = useState<LocationSummary[] | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(defaultGalleryOpen);

  useEffect(() => {
    if (!open) {
      return;
    }
    const controller = new AbortController();
    fetchLocations(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setLocations(list);
        }
      })
      .catch(() => {
        // 地点列表加载失败只隐藏兜底切换入口
      });
    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    if (open && progressStatus === 'idle') {
      void loadProgress();
    }
  }, [open, progressStatus, loadProgress]);

  if (!open) {
    return null;
  }

  const otherLocations = (locations ?? []).filter(
    (location) => location.id !== currentLocationId,
  );

  return (
    <aside
      aria-label="右上菜单"
      className="absolute right-16 top-16 z-20 flex max-h-[calc(100%-5rem)] w-[min(460px,calc(100%-5rem))] flex-col overflow-auto border border-[var(--vn-color-paper-line)] bg-[var(--vn-color-paper-100)] p-6 text-[var(--vn-color-paper-ink)] shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
      style={{
        clipPath: 'polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%)',
        backgroundImage:
          'radial-gradient(120% 80% at 8% 0%, rgba(255,255,255,0.4), transparent 58%), radial-gradient(90% 70% at 100% 100%, rgba(120,92,54,0.16), transparent 60%)',
      }}
    >
      <div className="flex items-start justify-between gap-3 border-b border-[var(--vn-color-paper-line)] pb-3">
        <div>
          <p className="font-[var(--vn-font-display)] text-[11px] tracking-[0.28em] text-[#9c4a27]">
            Archive Index
          </p>
          <h2 className="mt-1 font-[var(--vn-font-serif)] text-2xl font-semibold tracking-[0.1em]">
            档案目录
          </h2>
        </div>
        <button
          type="button"
          aria-label="关闭菜单"
          onClick={() => onOpenChange(false)}
          className="px-1 text-base text-[var(--vn-color-paper-ink-soft)]"
        >
          ×
        </button>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-[var(--vn-color-paper-ink-soft)]">
        <span>
          档案员 <b>{session?.user?.username ?? '玩家'}</b>
        </span>
        <span>v1.0.0 · 内容 2.3.0</span>
      </div>
      <div className="mt-2 border-l-2 border-[var(--vn-color-accent)] bg-[rgba(194,101,60,0.09)] px-2.5 py-2 text-[11px] leading-relaxed text-[var(--vn-color-paper-ink-soft)]">
        {preview ? (
          <span>
            预览模式 · <b>尚未开局</b>
            <br />
            可自由走校园，不写存档；开始新游戏后可探索。
          </span>
        ) : (
          <span>
            进行中 · <b>{currentLocationName}</b>
            <br />
            当前无待处理对话，可继续漫游。
          </span>
        )}
      </div>

      <nav aria-label="主菜单" className="mt-3 flex flex-col">
        <button
          type="button"
          disabled={busy || preview}
          onClick={() => {
            void refreshCurrent();
            onOpenChange(false);
          }}
          className="flex items-center gap-3 border-b border-[var(--vn-color-paper-line)] px-1 py-2.5 text-left text-[13px] tracking-[0.08em] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="w-[18px] font-[var(--vn-font-display)] text-[10px] text-[var(--vn-color-paper-ink-soft)]">01</span>
          继续游戏
          <span className="ml-auto font-[var(--vn-font-display)] text-[10px] text-[var(--vn-color-paper-ink-soft)]">CONTINUE</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void startNew();
            onOpenChange(false);
          }}
          className="flex items-center gap-3 border-b border-[var(--vn-color-paper-line)] px-1 py-2.5 text-left text-[13px] font-semibold tracking-[0.08em] text-[#8d3f1f] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="w-[18px] font-[var(--vn-font-display)] text-[10px] text-[var(--vn-color-accent)]">02</span>
          开始新游戏
          <span className="ml-auto font-[var(--vn-font-display)] text-[10px] text-[var(--vn-color-paper-ink-soft)]">NEW</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setGalleryOpen((value) => !value)}
          className="flex items-center gap-3 border-b border-[var(--vn-color-paper-line)] px-1 py-2.5 text-left text-[13px] tracking-[0.08em] disabled:opacity-40"
        >
          <span className="w-[18px] font-[var(--vn-font-display)] text-[10px] text-[var(--vn-color-paper-ink-soft)]">03</span>
          图鉴 · 回忆碎片
          <span className="ml-auto font-[var(--vn-font-display)] text-[10px] text-[var(--vn-color-paper-ink-soft)]">
            {progress ? `${progress.collectedFragmentCount} / ${progress.totalFragmentCount}` : '—'}
          </span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void logout();
            onOpenChange(false);
          }}
          className="flex items-center gap-3 border-b border-[var(--vn-color-paper-line)] px-1 py-2.5 text-left text-[13px] tracking-[0.08em] disabled:opacity-40"
        >
          <span className="w-[18px] font-[var(--vn-font-display)] text-[10px] text-[var(--vn-color-paper-ink-soft)]">06</span>
          退出登录
          <span className="ml-auto font-[var(--vn-font-display)] text-[10px] text-[var(--vn-color-paper-ink-soft)]">LOGOUT</span>
        </button>
      </nav>

      <div className="mt-3 border-t border-[var(--vn-color-paper-line)] pt-3 text-[11px] text-[var(--vn-color-paper-ink-soft)]">
        <p className="text-[10px] tracking-[0.16em] text-[var(--vn-color-paper-ink)]">设置 · SETTINGS</p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span>静音</span>
          <button
            type="button"
            aria-pressed={settings.muted}
            onClick={() => {
              const nextMuted = !settings.muted;
              setMuted(nextMuted);
              // 先同步音频管理器，避免取消静音的首个点击提示被旧 muted 状态吞掉
              audioManager.setMuted(nextMuted);
              audioManager.playCue('ui_click');
            }}
            className="border border-[var(--vn-color-paper-line)] px-2.5 py-1 text-[10px] tracking-[0.06em]"
          >
            {settings.muted ? '已静音' : '音效开'}
          </button>
        </div>
        <label className="mt-2 flex items-center justify-between gap-2">
          <span>音量</span>
          <input
            type="range"
            aria-label="音量"
            min="0"
            max="100"
            step="5"
            value={Math.round(settings.volume * 100)}
            onChange={(event) => {
              setVolume(Number(event.target.value) / 100);
            }}
            className="w-[120px] accent-[var(--vn-color-accent)]"
          />
        </label>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span>画质</span>
          <div className="flex gap-1" role="group" aria-label="画质档位">
            {(['high', 'medium', 'low'] as const).map((tier: QualityTier) => (
              <button
                key={tier}
                type="button"
                aria-pressed={settings.quality === tier}
                onClick={() => setQuality(tier)}
                className={`border px-2 py-1 text-[10px] tracking-[0.06em] ${
                  settings.quality === tier
                    ? 'border-[var(--vn-color-accent)] bg-[var(--vn-color-accent-soft)] text-[var(--vn-color-paper-ink)]'
                    : 'border-[var(--vn-color-paper-line)]'
                }`}
              >
                {QUALITY_LABELS[tier]}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span>视角</span>
          <button
            type="button"
            disabled
            title="第三人称视角开发中"
            aria-label="视角切换"
            onClick={() => {
              setCameraMode('first');
            }}
            className="border border-[var(--vn-color-paper-line)] px-2.5 py-1 text-[10px] tracking-[0.06em] opacity-60"
          >
            第三人称开发中
          </button>
        </div>
      </div>

      {galleryOpen ? (
        <div className="mt-3 border-t border-[var(--vn-color-paper-line)] pt-3 text-[11px]">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void loadProgress();
            }}
            className="border border-[var(--vn-color-paper-line)] px-2.5 py-1 text-[10px] tracking-[0.06em] disabled:opacity-40"
          >
            刷新图鉴
          </button>
          {progressStatus === 'error' && progressError ? (
            <div role="alert" className="mt-2 border border-rose-700/60 bg-rose-50/60 px-2.5 py-2 text-rose-900">
              <p>图鉴加载失败：{progressError.message}</p>
              <p className="mt-1 text-[10px] opacity-80">
                错误码 {progressError.code}
                {progressError.requestId ? ` · 请求 ${progressError.requestId}` : ''}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  void loadProgress();
                }}
                className="mt-1.5 border border-rose-800 px-2 py-0.5 text-[10px]"
              >
                重新加载图鉴
              </button>
            </div>
          ) : progressStatus === 'ready' && progress ? (
            <div className="mt-2">
              <FragmentGallery progress={progress} />
              <LocationProgress progress={progress} />
            </div>
          ) : (
            <p className="mt-2 text-[10px] opacity-70">图鉴加载中…</p>
          )}
        </div>
      ) : null}

      {otherLocations.length > 0 && onSelectLocation ? (
        <details className="mt-4 border-t border-[var(--vn-color-paper-line)] pt-3">
          <summary className="cursor-pointer text-[10px] tracking-[0.14em] text-[var(--vn-color-paper-ink-soft)]">
            快捷切换（备用）
          </summary>
          <p className="mt-2 text-[10px] leading-relaxed text-[var(--vn-color-paper-ink-soft)] opacity-85">
            无鼠标或视角异常时使用；主要入口仍是走到门口按 E。
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {otherLocations.map((location) => (
              <button
                key={location.id}
                type="button"
                disabled={busy || preview}
                onClick={() => {
                  onSelectLocation(location.id);
                  onOpenChange(false);
                }}
                className="border border-[var(--vn-color-paper-line)] px-2 py-1 text-[10px] tracking-[0.06em] text-[var(--vn-color-paper-ink-soft)] disabled:opacity-40"
              >
                {location.name}
              </button>
            ))}
          </div>
        </details>
      ) : null}

      <div className="mt-3 flex items-center justify-between font-[var(--vn-font-display)] text-[9px] tracking-[0.16em] text-[var(--vn-color-paper-ink-soft)] opacity-70">
        <span>NIGHT ARCHIVE</span>
        <span>ESC 关闭</span>
      </div>
    </aside>
  );
}
