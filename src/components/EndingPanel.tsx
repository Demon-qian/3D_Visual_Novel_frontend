import { useGameStore } from '../store/useGameStore';

/**
 * 结局面板（阶段六静态稿：档案册页 + 淡入轻对话框语言）。
 * 保留现有结束态与“开始新游戏/返回大厅”入口；结束后返回大厅进入只读预览校园。
 * 布局：全视口场景底 + 宽幅结局区（宽屏左标题 / 右正文分栏），不再套居中窄卡片。
 */
export function EndingPanel() {
  const playthrough = useGameStore((state) => state.playthrough);
  const loading = useGameStore((state) => state.loading);
  const pendingChoice = useGameStore((state) => state.pendingChoice);
  const startNew = useGameStore((state) => state.startNew);
  const returnToLobby = useGameStore((state) => state.returnToLobby);
  const busy = loading || pendingChoice !== null;
  const endingLabel =
    playthrough?.endingType === 'true'
      ? '真结局'
      : playthrough?.endingType === 'normal'
        ? '普通结局'
        : `结局 · ${playthrough?.endingType ?? '未知'}`;

  return (
    <section
      aria-label="结局"
      className="vn-scene vn-page flex flex-col overflow-hidden"
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(6,8,10,0.5)_0%,transparent_22%,transparent_45%,rgba(6,8,10,0.9)_100%)]"
        aria-hidden="true"
      />
      <div className="vn-page-pad relative flex flex-1 flex-col justify-center gap-[clamp(20px,4vh,48px)]">
        <div className="grid w-full gap-6 lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,2.2fr)] lg:items-end lg:gap-12">
          <div>
            <span className="vn-eyebrow">Ending · Archive Closed</span>
            <h2 className="mt-2 font-[var(--vn-font-serif)] text-[clamp(30px,3.6vw,52px)] font-semibold leading-[1.15] tracking-[0.08em] text-[var(--vn-color-text-strong)]">
              {endingLabel}
            </h2>
            {playthrough ? (
              <p className="mt-2 text-xs tracking-[0.14em] text-[var(--vn-color-text-muted)]">
                {playthrough.location.name} · {playthrough.endingNodeId ?? playthrough.endingType}
              </p>
            ) : null}
          </div>
          <div className="vn-dialogue-in relative w-full border border-[rgba(241,233,216,0.16)] bg-[linear-gradient(180deg,rgba(10,11,13,0.46),rgba(10,11,13,0.68))] px-[clamp(22px,3vw,52px)] py-[clamp(24px,4vh,48px)] backdrop-blur-[3px]">
            <span
              className="absolute inset-y-0 left-0 w-[2px] bg-[var(--vn-color-accent)] opacity-70"
              aria-hidden="true"
            />
            <p className="w-full text-[clamp(17px,1.8vw,26px)] leading-[1.85] tracking-[0.02em] text-[var(--vn-color-text-strong)]">
              {playthrough?.visibleNode?.text ?? '剧情已结束'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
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
            onClick={returnToLobby}
            className="vn-btn-archive border-[var(--vn-color-line-strong)] text-[var(--vn-color-text)] hover:border-[var(--vn-color-accent-strong)] hover:text-[var(--vn-color-text-strong)]"
          >
            返回大厅
          </button>
        </div>
      </div>
    </section>
  );
}
